import fs from 'node:fs'
import {TorrentEngine} from './core/src/download/engine.js'
import {Volume,Hold,limits,requireThat,persist,describe} from './storage.mjs'

export const readable=e=>e instanceof Hold?e.message:'Storage unavailable. Check access and reconnect the selected volume.'
const statePath='/state/library.json'
const onlyId=id=>requireThat(/^[a-f0-9]{40}$/.test(id),'Invalid transfer.')
export class Library {
  constructor(volumeId,label,isolated=false){
    this.volumeId=volumeId
    this.label=label
    this.isolated=isolated
    this.state=fs.existsSync(statePath)?JSON.parse(fs.readFileSync(statePath,'utf8')):{volumes:{},jobs:[],...limits(25,10)}
    this.state.jobs.forEach(j=>{
      onlyId(j.id)
      if(['Seeding','Checking','Downloading','Queued'].includes(j.status))j.status='Paused'
      j.until=null
      j.seed=0
    })
    this.active=null
    this.storeState()
    try{
      this.volume=new Volume(this.state.volumes[volumeId],undefined,volumeId==='internal')
      if(this.volume.freshRestore){
        for(const j of this.local()){
          j.status='Paused'; j.downloaded=0; j.seed=0; j.until=null
          j.problem='Media excluded from backup. Resume to download again.'
        }
      }
      this.state.volumes[volumeId]=this.volume.identity
      this.storeState()
    }catch(e){this.problem=readable(e);this.volume=null}
  }
  storeState(){persist(statePath,this.state)}
  local(){return this.state.jobs.filter(j=>j.vol===this.volumeId)}
  check(extra=0){
    requireThat(this.volume,this.problem)
    const total=this.state.jobs.reduce((n,j)=>n+j.size,0)
    requireThat(total+extra<=this.state.quota,'Raise your total quota or move completed files out and release their space.')
    return this.volume.budget(this.local(),this.state,extra)
  }
  configure(q,r){
    const next=limits(q,r)
    requireThat(this.state.jobs.reduce((n,j)=>n+j.size,0)<=next.quota,'The quota cannot be lower than existing commitments.')
    Object.assign(this.state,next)
    this.storeState()
    this.poll()
  }
  async preview(input){
    requireThat(!this.pendingLookup,'A lookup is already in progress.')
    this.check()
    let bytes
    if(typeof input.magnet==='string'&&input.magnet.trim()){
      requireThat(input.confirm===true,'Confirm public peer discovery first.')
      const value=input.magnet.trim()
      const match=/^(?:magnet:\?xt=urn:btih:)?([0-9a-f]{40})(?:&[^\s]*)?$/i.exec(value)
      requireThat(match,'Use a public v1 magnet with a 40-character hash.')
      const id=match[1].toLowerCase()
      bytes=await this.lookup(id)
      const job=await describe(bytes)
      requireThat(job.id===id,'Metadata did not match the magnet.')
      return job
    }
    requireThat(typeof input.file==='string','Choose a torrent file or paste its magnet.')
    return describe(Buffer.from(input.file,'base64'))
  }
  lookup(id){
    return new Promise((resolve,reject)=>{
      const engine=new TorrentEngine({policy:{isolated:this.isolated,lookupOnly:true}})
      const finish=bytes=>{
        if(this.pendingLookup!==finish)return
        clearTimeout(timer);this.pendingLookup=null
        engine.destroy()
        if(bytes?.length)resolve(bytes)
        else reject(new Hold('No metadata received. Check for public peers or use a .torrent file.'))
      }
      this.pendingLookup=finish
      const timer=setTimeout(finish,45000)
      try{engine.add(id,'magnet:?xt=urn:btih:'+id,'/media/torlink',{onMetadata:m=>finish(m.torrentFile),onError:()=>finish()})}
      catch{finish()}
    })
  }
  add(job,seed){
    requireThat([0,15,60].includes(seed),'Choose how long to share.')
    requireThat(this.state.jobs.length<64,'Library full. Move an old transfer out first.')
    requireThat(!this.state.jobs.some(t=>t.id===job.id),'Already in your library.')
    this.check(job.size)
    const j={...job,seed,vol:this.volumeId,status:'Paused',downloaded:0,added:Date.now()}
    this.state.jobs.push(j)
    this.storeState()
    if(!this.active)this.start(j)
    else {j.status='Queued';this.storeState()}
  }
  start(j){
    requireThat(!this.active,'Pause the current download before resuming another.')
    requireThat(j.vol===this.volumeId,'Select its original volume in StartOS.')
    this.check()
    // New client for each transfer. No IP discovery or upload while idle.
    const session={job:j}
    const active=()=>this.active===session
    const fail=e=>{if(active())this.stop('Paused',readable(e))}
    const store=this.volume.store(j,this.state,fail,active)
    const engine=new TorrentEngine({policy:{store,isolated:this.isolated},onNetwork:s=>{
      if(s.error&&active())this.stop('Paused','Peer connection unavailable.')
    }})
    this.active=Object.assign(session,{engine})
    j.status='Checking';j.problem='';j.until=null
    this.storeState()
    try{
      engine.add(j.id,Buffer.from(j.metadata,'base64'),'/media/torlink/'+j.id,{
        onReady:()=>{if(active()&&j.status==='Checking')j.status='Downloading'},
        onDone:()=>{
          if(!active())return
          j.downloaded=j.size
          if(!j.seed){this.stop('Complete');return}
          j.status='Seeding'; j.until=Date.now()+j.seed*60000
          session.timer=setTimeout(()=>{if(active())this.stop('Complete')},j.seed*60000)
          engine.share(j.id,true)
          this.storeState()
        },
        onError:()=>{if(active())this.stop('Paused','Transfer interrupted. Check storage and connectivity.')}
      })
    }catch{this.stop('Paused','Cannot start this transfer.')}
  }
  stop(status='Paused',problem=''){
    const a=this.active
    if(!a)return
    this.active=null
    clearTimeout(a.timer)
    a.engine.share(a.job.id,false)
    a.engine.destroy()
    Object.assign(a.job,{status,problem,until:null})
    if(status==='Complete')a.job.finished=Date.now()
    this.storeState()
    if(status==='Complete')queueMicrotask(()=>{
      const j=this.local().find(t=>t.status==='Queued')
      if(j&&!this.active&&!this.closing){
        try{this.start(j)}catch(e){j.status='Paused';j.problem=readable(e);this.storeState()}
      }
    })
  }
  poll(){
    if(!this.active)return
    try{this.check()}catch(e){this.stop('Paused',readable(e));return}
    const a=this.active,s=a.engine.stats(a.job.id)
    if(s){a.job.downloaded=Math.min(a.job.size,s.downloaded);a.stats=s}
    if(a.job.until&&Date.now()>=a.job.until)this.stop('Complete')
  }
  close(){this.closing=true;this.pendingLookup?.();this.stop()}
  control({id,action,seed}){
    onlyId(id)
    const j=this.local().find(t=>t.id===id)
    requireThat(j,'Select its original storage in StartOS.')
    if(action==='pause'){
      if(j===this.active?.job)this.stop(j.status==='Seeding'?'Complete':'Paused')
      else if(j.status==='Queued')j.status='Paused'
    }else if(action==='resume'){
      requireThat([0,15,60].includes(seed),'Choose how long to share.')
      requireThat(!this.active,'Pause the current transfer first.')
      j.seed=seed
      this.start(j)
    }else if(action==='release'){
      requireThat(j!==this.active?.job&&j.status!=='Queued','Pause this transfer first.')
      requireThat(this.volume,this.problem);this.volume.check()
      requireThat(!fs.readdirSync(this.volume.path).includes(j.id),'Move this folder off the volume first. Torlink never removes media.')
      this.state.jobs=this.state.jobs.filter(t=>t!==j)
    }else throw new Hold('Unknown action.')
    this.storeState()
  }
  snapshot(){
    let space={},problem=this.problem
    try{if(this.volume){space=this.volume.inspect(this.local());this.check()}}catch(e){problem=readable(e)}
    const a=this.active, {jobs,quota,reserve}=this.state
    return {label:this.label,...space,quota,reserve,committed:jobs.reduce((s,j)=>s+j.size,0),problem,
      jobs:jobs.map(j=>({id:j.id,name:j.name,size:j.size,status:j.status,seed:j.seed,until:j.until,
        downloaded:j.downloaded,problem:j.problem,local:j.vol===this.volumeId,files:j.files.map(f=>({name:f.name,length:f.length})),
        completedAt:j.finished,uploaded:j===a?.job?a.stats?.uploaded||0:0,uploadSpeed:j===a?.job?a.stats?.uploadSpeed||0:0,
        speed:j===a?.job?a.stats?.speed||0:0,peers:j===a?.job?a.stats?.peers||0:0}))}
  }
  file(id,index){
    onlyId(id)
    const j=this.local().find(t=>t.id===id)
    requireThat(j&&['Complete','Seeding'].includes(j.status)&&j.files[index]&&this.volume,'File unavailable.')
    this.volume.check()
    const f=j.files[index],F=fs.constants
    const dir=fs.openSync(this.volume.path+'/'+id,F.O_DIRECTORY|F.O_NOFOLLOW|F.O_RDONLY)
    let fd
    try{
      const d=fs.fstatSync(dir)
      requireThat(d.uid===process.getuid()&&!(d.mode&0o077)&&/^\d{3}-[^/]+$/.test(f.disk),'Folder changed.')
      fd=fs.openSync('/proc/self/fd/'+dir+'/'+f.disk,F.O_RDONLY|F.O_NONBLOCK|F.O_NOFOLLOW)
      const s=fs.fstatSync(fd)
      requireThat(s.uid===process.getuid()&&!(s.mode&0o077)&&s.nlink===1&&s.isFile()&&s.size===f.length,'File has changed.')
      return {fd,length:f.length,name:f.disk.slice(4)}
    }catch(e){if(fd!==undefined)fs.closeSync(fd);throw e}finally{fs.closeSync(dir)}
  }
}

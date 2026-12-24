import fs from 'node:fs'
import {randomUUID} from 'node:crypto'
import bencode from 'bencode'
import parse from 'parse-torrent'

export const GiB=1024**3, MiB=1024**2
const F=fs.constants, dir=F.O_DIRECTORY|F.O_NOFOLLOW|F.O_RDONLY
export class Hold extends Error {}
export const requireThat=(ok,reason)=>{if(!ok)throw new Hold(reason)}
const safeInt=n=>Number.isSafeInteger(n)&&n>0
export function limits(q,r){
  requireThat(safeInt(q)&&safeInt(r)&&q<=65536&&r<=65536,'Use whole GiB between 1 and 65,536.')
  return {quota:q*GiB,reserve:r*GiB}
}
const decode=x=>new TextDecoder('utf-8',{fatal:true}).decode(x)
function part(b){
  const p=decode(b)
  requireThat(b.length>0&&b.length<=180&&p.normalize('NFC')===p&&!/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069/\\:]/u.test(p)&&!/^\.|^\s|[.\s]$/.test(p),'Unsupported file name.')
  return p
}
// Only validated v1 metadata goes to the engine. Discard all external URLs and tracker lists.
export async function describe(bytes){
  try{
    requireThat(bytes.length>0&&bytes.length<=512*1024,'Select a .torrent file up to 512 KiB.')
    const doc=bencode.decode(bytes),i=doc.info
    requireThat(i&&bencode.encode(doc).length===bytes.length&&Buffer.from(bencode.encode(doc)).equals(Buffer.from(bytes)),'Use a canonical v1 torrent.')
    requireThat(!i.private&&!i['meta version']&&!i['name.utf-8']&&!i.attr&&!i['symlink path'],'Only public v1 torrents with ordinary files are supported.')
    const name=part(i.name)
    const clean=Buffer.from(bencode.encode({info:i}))
    const list=i.files||[{length:i.length,path:[i.name]}]
    requireThat(Array.isArray(list)&&list.length>0&&list.length<=256&&!(i.files&&i.length!==undefined),'Select a torrent with 1 to 256 files.')
    let size=0
    const seen=new Set()
    const files=list.map((file,index)=>{
      requireThat(safeInt(file.length)&&!file.attr&&!file['symlink path']&&!file['path.utf-8']&&Array.isArray(file.path)&&file.path.length>0&&file.path.length<=12,'Unsupported file entry.')
      const path=file.path.map(part),key=path.join('/').toLowerCase()
      requireThat(!seen.has(key),'Duplicate file path.')
      seen.add(key)
      const out={name:path.join('/'),disk:String(index+1).padStart(3,'0')+'-'+path.at(-1),offset:size,length:file.length}
      size+=file.length
      return out
    })
    const chunk=i['piece length']
    requireThat(safeInt(size)&&size<=65536*GiB&&safeInt(chunk)&&chunk>=16384&&chunk<=8*MiB&&(chunk&(chunk-1))===0&&i.pieces.length===20*Math.ceil(size/chunk),'Invalid data size or unsupported piece size.')
    const parsed=await parse(clean)
    requireThat(/^[0-9a-f]{40}$/.test(parsed.infoHash)&&parsed.length===size&&parsed.files.length===files.length&&parsed.files.every((v,k)=>v.length===files[k].length&&v.offset===files[k].offset),'Metadata mismatch.')
    return {id:parsed.infoHash,name,size,chunk,files,metadata:clean.toString('base64')}
  }catch(e){if(e instanceof Hold)throw e;throw new Hold('Cannot read this torrent. Choose a public v1 .torrent file.')}
}
export function persist(p,record){
  const tmp=p+'.new'
  const fd=fs.openSync(tmp,F.O_CREAT|F.O_WRONLY|F.O_NOFOLLOW|F.O_TRUNC,0o600)
  try{fs.writeFileSync(fd,JSON.stringify(record));fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
  fs.renameSync(tmp,p)
  const parent=fs.openSync('/state',dir)
  try{fs.fsyncSync(parent)}finally{fs.closeSync(parent)}
}
export const freeBytes=path=>{const f=fs.statfsSync(path);return f.bavail*f.bsize}
const fdpath=fd=>'/proc/self/fd/'+fd
const regular=s=>requireThat(s.isFile()&&s.nlink===1,'Unsafe file. Check storage.')
const same=(a,b)=>a.dev===b.dev&&a.ino===b.ino
function mounted(){
  return fs.readFileSync('/proc/self/mountinfo','utf8').split('\n').some(line=>line.split(' ')[4]==='/media')
}
// Bind to the selected mount, then to a unique, private directory. Never create /media.
export class Volume{
  constructor(identity,readFree=freeBytes,internal=false){
    this.free=readFree
    requireThat(mounted(),'Reconnect the selected volume and restart Torlink.')
    this.mount=fs.lstatSync('/media')
    requireThat(this.mount.isDirectory(),'Missing storage.')
    const path='/media/torlink'
    // StartOS deliberately restores the private internal media volume empty.
    // Never adopt a different shared drive or a populated, unmarked folder.
    this.freshRestore=Boolean(internal&&identity&&fs.lstatSync(path).isDirectory()&&fs.readdirSync(path).length===0)
    if(!identity||this.freshRestore){
      try{fs.mkdirSync(path,{mode:0o700})}catch(e){if(e.code!=='EEXIST')throw e}
      const d=fs.lstatSync(path)
      requireThat(d.isDirectory()&&d.uid===process.getuid()&&!(d.mode&0o077)&&fs.readdirSync(path).length===0,'Choose an empty, private Torlink folder.')
      identity=randomUUID()
      fs.writeFileSync(path+'/.volume',identity,{flag:'wx',mode:0o600})
    }
    this.identity=identity
    this.fd=fs.openSync(path,dir)
    this.path=fdpath(this.fd)
    this.check()
  }
  check(){
    const d=fs.fstatSync(this.fd)
    requireThat(mounted()&&same(this.mount,fs.lstatSync('/media'))&&same(d,fs.lstatSync('/media/torlink'))&&d.uid===process.getuid()&&!(d.mode&0o077),'Storage disconnected. Reconnect the same volume.')
    const file=fs.openSync(this.path+'/.volume',F.O_RDONLY|F.O_NOFOLLOW|F.O_NONBLOCK)
    try{
      const s=fs.fstatSync(file);regular(s)
      requireThat(s.size===36&&fs.readFileSync(file,'utf8')===this.identity,'Wrong storage. Reconnect the original volume.')
    }finally{fs.closeSync(file)}
    const n=this.free(this.path)
    requireThat(Number.isSafeInteger(n)&&n>=0,'Storage capacity unavailable.')
    return n
  }
  inspect(jobs){
    const free=this.check()
    let used=0,held=0
    const known=new Map(jobs.map(t=>[t.id,t]))
    for(const name of fs.readdirSync(this.path)){
      if(name==='.volume')continue
      const t=known.get(name)
      requireThat(t&&/^[a-f0-9]{40}$/.test(name),'Unrecognized media. Check the Torlink folder.')
      const base=this.path+'/'+name
      const d=fs.lstatSync(base)
      requireThat(d.isDirectory()&&d.uid===process.getuid()&&!(d.mode&0o077),'Unsafe directory.')
      const expected=new Map(t.files.map(f=>[f.disk,f.length]))
      let allocated=0
      for(const file of fs.readdirSync(base)){
        const stat=fs.lstatSync(base+'/'+file);regular(stat)
        requireThat(expected.has(file)&&stat.size<=expected.get(file)&&stat.uid===process.getuid(),'Unexpected file in download folder.')
        allocated+=Math.min(expected.get(file),stat.blocks*512)
      }
      used+=allocated
    }
    for(const t of jobs)held+=t.size
    return {free,used,held}
  }
  budget(jobs,settings,extra=0){
    const {free,held,used}=this.inspect(jobs)
    requireThat(held+extra<=settings.quota,'Quota reached. Raise your limit or move finished files out.')
    requireThat(free>=settings.reserve+(held-used)+extra+64*MiB,'Low space. The reserved space must stay free.')
    requireThat(this.free('/state')>=256*MiB,'Free more space on the system drive.')
    return {free,held,used}
  }
  // The engine can request only numeric piece offsets. Paths never come from HTTP or peers.
  store(job,settings,stop,active){
    const root=this, base=this.path+'/'+job.id
    requireThat(/^[a-f0-9]{40}$/.test(job.id),'Bad job identifier.')
    try{fs.mkdirSync(base,{mode:0o700})}catch(e){if(e.code!=='EEXIST')throw e}
    return class Chunks{
      constructor(chunk,opts){
        requireThat(chunk===job.chunk&&opts.length===job.size,'Piece metadata changed.')
        this.chunkLength=chunk;this.length=opts.length
        this.fd=fs.openSync(base,dir)
        const d=fs.fstatSync(this.fd)
        requireThat(d.uid===process.getuid()&&!(d.mode&0o077),'Not a private directory.')
      }
      io(writing,index,buffer,offset,cb){
        let error
        try{
          requireThat(this.fd!=null&&active(),'Transfer paused.')
          const free=root.check()
          requireThat(same(fs.fstatSync(this.fd),fs.lstatSync(base)),'Folder no longer available.')
          const pos=index*job.chunk+offset, end=pos+buffer.length
          requireThat(Number.isSafeInteger(index)&&index>=0&&Number.isSafeInteger(offset)&&offset>=0&&end<=job.size&&offset+buffer.length<=job.chunk,'Invalid piece range.')
          if(writing)requireThat(free>=settings.reserve+buffer.length+64*MiB,'Paused to protect reserved space.')
          for(const f of job.files){
            const start=Math.max(f.offset,pos),limit=Math.min(end,f.offset+f.length)
            if(start>=limit)continue
            requireThat(/^\d{3}-[^/]+$/.test(f.disk),'Bad filename.')
            const file=fs.openSync(fdpath(this.fd)+'/'+f.disk,F.O_NOFOLLOW|F.O_NONBLOCK|(writing?F.O_WRONLY|F.O_CREAT:F.O_RDONLY),0o600)
            try{
              const s=fs.fstatSync(file);regular(s)
              requireThat(s.uid===process.getuid()&&s.size<=f.length&&!(s.mode&0o077),'File is not private.')
              let current=start
              while(current<limit){
                const n=(writing?fs.writeSync:fs.readSync)(file,buffer,current-pos,limit-current,current-f.offset)
                if(!n)throw Object.assign(new Error('Incomplete piece'),{code:'ENODATA'})
                current+=n
              }
              if(writing)fs.fdatasyncSync(file)
            }finally{fs.closeSync(file)}
          }
        }catch(e){
          error=e
          if(this.fd!=null&&active()&&(writing||!['ENOENT','ENODATA'].includes(e.code)))stop(e)
        }
        queueMicrotask(()=>cb(error,error?undefined:buffer))
      }
      get(i,opts,cb){
        if(typeof opts==='function'){cb=opts;opts={}}
        const offset=opts?.offset||0,length=opts?.length??Math.min(this.chunkLength,this.length-i*this.chunkLength)-offset
        if(!Number.isSafeInteger(length)||length<=0||length>this.chunkLength)return cb(new Error('Bad read'))
        this.io(false,i,Buffer.alloc(length),offset,cb)
      }
      put(i,b,cb){this.io(true,i,b,0,cb||(()=>{}))}
      close(cb){if(this.fd!=null){fs.closeSync(this.fd);this.fd=null}queueMicrotask(()=>cb?.())}
      destroy(cb){this.close(cb)}
    }
  }
}

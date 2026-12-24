'use strict'
const $=id=>document.getElementById(id),modal=$('modal'),tabs=[...document.querySelectorAll('nav button')]
let token='', state,filter=0, selected='', preview, pending=false,request=0, applied=0
const GiB=1024**3
const fmt=n=>{if(!Number.isFinite(n))return '—';let i=0;while(n>=1024&&i<4){n/=1024;i++}return +n.toFixed(2)+' '+['B','KiB','MiB','GiB','TiB'][i]}
const element=(tag,text,cl='')=>{const e=document.createElement(tag);e.textContent=text;e.className=cl;return e}
const write=(id,text)=>{$(id).textContent=text||''}
const alertAt=(id,text)=>{write(id,text);$(id).hidden=!text}
function signOut(){
 applied=++request;token='';state=preview=null;selected='';window.display?.reset()
 modal.close();$('rows').replaceChildren();$('list').replaceChildren()
 $('login').hidden=false;$('library').hidden=$('logout').hidden=true
 $('source').reset();$('review').reset()
 for(const id of ['name','item','location','summary','drive','note','spoken','free','used','reserve','quota','committed','room','problem','fault','warning','message'])write(id,'')
 $('storage').reset()
 write('connection','Private library');$('secret').focus()
}
async function run(fn){
 if(pending)return
 pending=true;alertAt('message','');alertAt('warning','')
 const buttons=[...document.querySelectorAll('form button')]
 buttons.forEach(b=>b.disabled=true)
 try{await fn()}catch(e){alertAt(modal.open?'warning':'message',e.message)}
 finally{buttons.forEach(b=>b.disabled=false);pending=false}
}
async function api(path,data={}){
 const issued=token
 const headers={'X-Torlink':'1','Content-Type':'application/json'}
 if(token)headers.Authorization='Bearer '+token
 let r
 try{r=await fetch('/'+path,{method:'POST',headers,body:JSON.stringify(data),signal:AbortSignal.timeout(55000)})}
 catch{throw Error('Connection interrupted. Refresh the library before retrying.')}
 if(r.status===401&&issued===token)signOut()
 const v=await r.json()
 if(!r.ok)throw Error(v.error||'Action failed. Check StartOS.')
 return v
}
const views=[()=>true,j=>['Checking','Downloading','Seeding','Queued'].includes(j.status),j=>j.status==='Paused',j=>['Complete','Seeding'].includes(j.status)]
const items=()=>state.jobs.filter(views[filter])
function show(title,panel){
 alertAt('warning','')
 for(const id of ['source','review','details','storage'])$(id).hidden=id!==panel
 write('title',title)
 if(!modal.open)modal.showModal()
 $(panel).querySelector('input,select,a,button')?.focus()
}
function details(j){
 write('item',j.name)
 write('location',j.local?state.label+' / torlink / '+j.id:'Reopen the original volume in StartOS.')
 const complete=['Seeding','Complete'].includes(j.status)&&j.local
 const list=$('list');list.replaceChildren()
 j.files.forEach((f,i)=>{
  const a=element(complete?'a':'span',f.name+' · '+fmt(f.length))
  if(complete)a.href='/file/'+j.id+'/'+i
  list.append(a)
 })
 write('note',j.problem||'Release quota only after moving the entire folder off this drive. Files are never deleted by Torlink.')
 $('release').hidden=!j.local||!['Complete','Paused'].includes(j.status)
 $('release').onclick=()=>run(async()=>{await refresh('control',{id:j.id,action:'release'});modal.close()})
 show('Transfer details','details')
}
function review(j){
 preview=j
 $('review').reset();write('name',j.name)
 write('summary',fmt(j.size)+' · '+(j.count||j.files.length)+' file(s) · '+state.label)
 write('start',j.id?'Resume transfer':state.jobs.some(k=>['Checking','Downloading','Seeding'].includes(k.status))?'Add to queue':'Start transfer')
 show('Review transfer','review')
}
function toggle(j){
 if(j.status==='Complete')return details(j)
 if(j.status==='Paused')return review(j)
 run(()=>refresh('control',{id:j.id,action:'pause'}))
}
function select(id){
 selected=id
 for(const row of $('rows').children)row.classList.toggle('selected',row.dataset.id===id)
}
function render(){
 $('login').hidden=true;$('library').hidden=$('logout').hidden=false
 write('connection','Connected');write('drive',state.label)
 for(const k of ['quota','reserve','free','used'])write(k,fmt(state[k]))
 $('meter').value=state.committed/state.quota*100
 write('committed',fmt(state.committed)+' committed')
 write('room','Quota left '+fmt(state.quota-state.committed))
 alertAt('problem',state.problem)
 tabs.forEach((t,i)=>t.setAttribute('aria-pressed',String(i===filter)))
 const show=items(), rows=$('rows')
 $('empty').hidden=!!show.length
 $('empty').querySelector('h2').textContent=filter?'No matching transfers':'No transfers yet'
 $('empty').querySelector('p').hidden=!!filter
 const old=new Map([...rows.children].map(e=>[e.dataset.id,e]))
 for(const j of show){
  let row=old.get(j.id)
  if(!row){
   row=element('article','','row'); row.dataset.id=j.id
   row.onfocusin=()=>select(j.id);row.onclick=()=>select(j.id)
   const title=element('div',''),progress=element('div','')
   title.append(element('button',j.name,'title'),element('span','','status sub'))
   progress.append(element('progress',''),element('span','','sub'))
   row.append(title,progress,element('div','','rate sub'),element('button',''))
   rows.append(row)
  }
  old.delete(j.id)
  row.dataset.state=j.status
  row.querySelector('.title').onclick=()=>details(j)
  row.querySelector('.status').textContent=!j.local?'Other volume':j.problem||j.status+(j.until?' · '+Math.max(0,Math.ceil((j.until-Date.now())/60000))+'m left':'')
  const bar=row.querySelector('progress')
  bar.max=j.size;bar.value=j.downloaded;bar.setAttribute('aria-label',j.name)
  bar.nextSibling.textContent=Math.floor(100*j.downloaded/j.size)+'% · '+fmt(j.size)
  row.querySelector('.rate').textContent=j.status==='Downloading'?fmt(j.speed)+'/s · '+j.peers+' peers':j.status==='Seeding'?j.peers+' peers':'—'
  const b=row.lastChild
  b.textContent=j.status==='Complete'?'Files':j.status==='Paused'?'Resume':j.status==='Seeding'?'Stop':'Pause'
  b.disabled=!j.local;b.onclick=()=>toggle(j)
 }
 window.display?.update()
 old.forEach(e=>e.remove());select(show.some(j=>j.id===selected)?selected:show[0]?.id)
}
async function refresh(path='downloads',data={}){
 const i=++request, v=await api(path,data)
 if(!token||i<applied)return
 applied=i;state=v;render()
}
$('logout').onclick=()=>run(async()=>{try{await api('logout')}finally{signOut()}})
$('login').onsubmit=e=>{e.preventDefault();run(async()=>{
 const password=$('secret').value.trim();$('secret').value=''
 token=(await api('login',{password})).token;await refresh()
})}
$('manage').onclick=()=>{$('max').value=state.quota/GiB;$('min').value=state.reserve/GiB;show('Storage limits','storage')}
$('storage').onsubmit=e=>{e.preventDefault();run(async()=>{
 await refresh('limits',{quota:Number($('max').value),reserve:Number($('min').value)});modal.close()
})}
$('close').onclick=()=>modal.close()
$('add').onclick=()=>{$('source').reset();show('Add torrent','source')}
$('magnet').oninput=()=>{$('lookupLabel').hidden=!$('magnet').value.trim()}
$('source').onreset=()=>{$('lookupLabel').hidden=true}
$('source').onsubmit=e=>{e.preventDefault();run(async()=>{
 const file=$('file').files[0],magnet=$('magnet').value.trim()
 if(Boolean(file)===Boolean(magnet))throw Error('Choose either a torrent file or a magnet.')
 if(file&&(!file.size||file.size>524288))throw Error('Choose a torrent file up to 512 KiB.')
 if(magnet&&!$('lookup').checked)throw Error('Allow public peer discovery for magnet lookup.')
 const body={magnet,confirm:$('lookup').checked}
 if(file)body.file=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.onerror=()=>no(Error('Could not read this file.'));r.readAsDataURL(file)})
 const button=$('source').querySelector('button')
 button.textContent=magnet?'Finding metadata…':'Checking…'
 try{const info=await api('preview',body);if(modal.open)review(info)}
 finally{button.textContent='Check size →'}
})}
$('review').onsubmit=e=>{e.preventDefault();run(async()=>{
 const data={confirm:true,seed:Number($('sharing').value)}
 if(preview.id)await refresh('control',{...data,id:preview.id,action:'resume'})
 else await refresh('add',{...data,key:preview.key})
 modal.close();filter=0;render()
})}
tabs.forEach((t,i)=>t.onclick=()=>{filter=i;render()})
document.addEventListener('keydown',e=>{
 if(window.display?.active()||!state||modal.open||e.ctrlKey||e.altKey||e.metaKey||e.repeat)return
 if(e.key.toLowerCase()==='a')return $('add').click()
 if(e.key.toLowerCase()==='s')return $('manage').click()
 const list=items(),i=list.findIndex(j=>j.id===selected)
 if(i<0)return
 if(['ArrowUp','ArrowDown'].includes(e.key)){
  e.preventDefault();select(list[Math.max(0,Math.min(list.length-1,i+(e.key==='ArrowDown'?1:-1)))].id)
  document.querySelector('.selected .title')?.focus()
 }
 if(e.key===' '&&(e.target===document.body||e.target.matches('.title'))&&list[i].local){e.preventDefault();toggle(list[i])}
 if(e.key==='Enter'&&e.target===document.body)details(list[i])
})
run(async()=>{
 const r=await fetch('/session',{headers:{'X-Torlink':'1'}})
 if(!r.ok)return signOut()
 token=(await r.json()).token;await refresh()
}).then(()=>{if(!state)signOut()})
setInterval(async()=>{
 if(!token||pending||document.hidden||modal.open)return
 try{await refresh()}catch{if(token)write('connection','Reconnecting…')}
},3000)

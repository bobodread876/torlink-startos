'use strict'
// No PTY, remote input stream, shell, or commands supplied by the browser.
// Keyboard and touch share the same actions and confirmations as List.
window.display=(()=>{
 const menu=['add','storage','help','downloads','seeding']
 let mode=true, channel, timer, revision=0, size, focus, loading=false, wait, current, nextAction
 const active=()=>mode&&!!state
 function initial(){
  focus={section:'downloads',cursor:0,rail:false}
  size=current=nextAction=null
  revision++
 }
 initial()
 function dispose(){
  clearTimeout(wait);clearTimeout(timer);timer=null;channel?.close();channel=null
  $('terminal').replaceChildren();write('spoken','')
  initial()
 }
 function setMode(value){
  mode=value
  if(!mode)dispose()
  update()
 }
 function reset(){
  mode=true;dispose()
  document.body.classList.remove('terminalView')
  $('consoleUi').hidden=true
 }
 function fallback(){
  if(!active())return
  setMode(false)
  alertAt('message','Terminal unavailable. Your transfers are available in List.')
 }
 function mount(){
  const iframe=document.createElement('iframe')
  iframe.setAttribute('sandbox','allow-scripts')
  iframe.setAttribute('aria-hidden','true')
  iframe.title='Torlink screen'
  iframe.tabIndex=-1
  iframe.onload=()=>{
   if(!active()||!iframe.isConnected)return
   const c=new MessageChannel()
   channel=c.port1
   channel.onmessage=({data:{cols,rows}})=>{
    if(channel!==c.port1||!Number.isInteger(cols)||!Number.isInteger(rows))return
    clearTimeout(wait)
    size={cols,rows}
    if(cols<96)focus.rail=false
    schedule()
   }
   // The sandbox has an opaque origin. Only this private channel can reply.
   iframe.contentWindow.postMessage('torlink-display','*',[c.port2])
  }
  iframe.src='/screen.html'
  wait=setTimeout(fallback,8500)
  $('terminal').append(iframe)
 }
 function update(){
  document.body.classList.toggle('terminalView',mode)
  $('consoleView').setAttribute('aria-pressed',String(mode))
  $('listView').setAttribute('aria-pressed',String(!mode))
  $('consoleUi').hidden=!mode
  $('listUi').hidden=mode
  if(!active())return
  alertAt('fault',state.problem)
  if(!$('terminal').firstChild)mount()
  else {
   if(current?.revision===revision&&current.id)focus.anchor=current.id
   schedule()
  }
 }
 function schedule(){
  if(!active()||!size)return
  revision++
  if(!timer&&!loading)timer=setTimeout(draw,45)
 }
 async function draw(){
  timer=null
  if(!active()||!size||loading)return
  loading=true
  const last=revision
  try{
   const result=await api('frame',{...size,...focus})
   if(!active()||last!==revision)return
   channel.postMessage({...size,text:result.text})
   focus.cursor=result.index
   current={...result,revision:last}
   const j=selectedJob()
   for(const id of ['downloads','seeding','help'])$(id).setAttribute('aria-pressed',String(focus.section===id))
   for(const id of ['prev','next'])$(id).disabled=!focus.rail&&!result.count
   $('open').disabled=!j&&['downloads','seeding'].includes(focus.section)&&!focus.rail
   $('toggle').disabled=!j?.local||j.status==='Complete'
   write('open',j?'Files':'Open')
   write('toggle',j?.status==='Paused'?'Resume':j?.status==='Seeding'?'Stop':'Pause')
   const spoken=j?j.name+' · '+j.status:focus.section
   if($('spoken').textContent!==spoken)write('spoken',spoken)
   const fn=nextAction
   nextAction=null
   if(fn)fn()
  }catch{if(active()&&last===revision)fallback()}
  finally{loading=false;if(active()&&last!==revision)schedule()}
 }
 function selectedJob(){return focus.rail?null:state.jobs.find(j=>j.id===current?.id)}
 function selectMenu(section,rail=false){
  focus={section,cursor:0,rail}
  nextAction=null
  schedule()
 }
 function move(n){
  if(focus.rail)return selectMenu(menu[(menu.indexOf(focus.section)+n+menu.length)%menu.length],true)
  nextAction=null
  delete focus.anchor
  focus.cursor=Math.max(0,Math.min(10000,focus.cursor+n))
  schedule()
 }
 function open(action){
  if(!active()||pending||modal.open)return
  if(!current||current.revision!==revision){
   const anchor=focus.anchor
   nextAction=()=>{if(!anchor||anchor===current.id)open(action)}
   return
  }
  if(action==='open'){
   if(focus.section==='add')return $('add').click()
   if(focus.section==='storage')return $('manage').click()
   if(focus.rail)return selectMenu(focus.section)
   if(focus.section==='help')return selectMenu('downloads')
  }
  const j=selectedJob()
  if(!j)return
  if(action==='open')details(j)
  else if(j.local&&j.status!=='Complete')toggle(j)
 }
 $('consoleView').onclick=()=>{setMode(true);$('terminal').focus()}
 $('listView').onclick=()=>setMode(false)
 $('limits').onclick=()=>$('manage').click()
 $('plus').onclick=()=>$('add').click()
 for(const id of ['downloads','seeding','help'])$(id).onclick=()=>{selectMenu(id);$('terminal').focus({preventScroll:true})}
 $('prev').onclick=()=>move(-1)
 $('next').onclick=()=>move(1)
 $('open').onclick=()=>open('open')
 $('toggle').onclick=()=>open('toggle')
 modal.addEventListener('close',()=>{if(active())$('terminal').focus({preventScroll:true})})
 document.addEventListener('keydown',e=>{
  if(!active()||!size||modal.open||e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return
  if(e.target.closest('button')&&[' ','Enter'].includes(e.key))return
  const key=e.key.toLowerCase()
  const map={a:()=>$('add').click(),s:()=>$('manage').click(),d:()=>selectMenu('downloads'),g:()=>selectMenu('seeding'),
   '?':()=>selectMenu('help'),escape:()=>selectMenu('downloads'),enter:()=>open('open'),
   p:()=>open('toggle'),' ':()=>open('toggle'),arrowup:()=>move(-1),arrowdown:()=>move(1),
   arrowleft:()=>selectMenu(focus.section,size.cols>=96),arrowright:()=>selectMenu(focus.section)}
  const fn=map[({j:'arrowdown',k:'arrowup',h:'arrowleft',l:'arrowright'})[key]||key]
  if(!fn||e.repeat&&!['arrowup','arrowdown','j','k'].includes(key))return
  e.preventDefault()
  $('terminal').focus({preventScroll:true})
  fn()
 })
 if(state)update()
 return {active,reset,update}
})()

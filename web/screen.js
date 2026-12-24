'use strict'
// The parent owns all controls. The renderer has no access to cookies, the
// parent's DOM or transfer operations. It gets only display frames.
window.addEventListener('message',function connect(event){
 if(event.source!==parent||parent===window||event.data!=='torlink-display'||event.ports.length!==1)return
 window.removeEventListener('message',connect)
 const channel=event.ports[0],screen=document.getElementById('screen')
 const term=new Terminal({cols:40,rows:20,disableStdin:true,scrollback:0,allowProposedApi:false,
   convertEol:true,fontFamily:'Menlo, Consolas, "Liberation Mono", monospace',lineHeight:1.18,
   fontSize:14,theme:{background:'#0c0b11',foreground:'#f1ebfb'},minimumContrastRatio:4.5})
 term.open(screen)
 function resize(){
  term.options.fontSize=innerWidth<330?11:innerWidth<520?12:innerWidth<900?13:15
  const {width,height}=term.element.querySelector('.xterm-screen').getBoundingClientRect()
  if(!width||!height)return
  const cols=Math.max(34,Math.min(160,Math.floor(innerWidth*term.cols/width)))
  const rows=Math.max(19,Math.min(55,Math.floor(innerHeight*term.rows/height)))
  if(term.cols!==cols||term.rows!==rows)term.resize(cols,rows)
  channel.postMessage({cols,rows})
 }
 channel.onmessage=({data})=>{
  if(data.cols!==term.cols||data.rows!==term.rows||typeof data.text!=='string'||data.text.length>96000)return
  if(/[\x00-\x09\x0b-\x1f\x7f-\x9f]/.test(data.text.replace(/\x1b\[[0-9;:]*m/g,'')))return
  term.write('\x1b[?25l\x1b[H\x1b[2J'+data.text)
 }
 window.addEventListener('resize',resize)
 resize()
})

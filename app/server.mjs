import {frame} from './terminal/entry.js'
import fs from 'node:fs'
import {createServer} from 'node:http'
import {pipeline} from 'node:stream'
import {randomBytes,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {Library,readable} from './queue.mjs'
import {Hold,requireThat} from './storage.mjs'
import {isAuthorized} from './core/src/daemon/auth.js'

process.umask(0o077)
if(process.getuid()!==10001||!process.env.TORLINK_VOLUME)throw Error('StartOS configuration required')
const secret=fs.readFileSync('/state/access')
if(secret.length!==48)throw Error('Reset the password in StartOS.')
const lib=new Library(process.env.TORLINK_VOLUME,process.env.TORLINK_LABEL)
const sessions=new Map(), random=()=>randomBytes(32).toString('hex')
const staticFiles=new Map([['/logo.svg',['logo.svg','image/svg+xml']],['/',['index.html','text/html']],['/terminal.js',['terminal.js','text/javascript']],['/app.js',['app.js','text/javascript']],['/style.css',['style.css','text/css']]])
const screenFiles=['screen.html','screen.css','screen.js','xterm.js','xterm.css']
for(const file of screenFiles)staticFiles.set('/'+file,[file,file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html'])
const failures=[]
let busy=false
function send(res,code,payload){
  res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'})
  res.end(JSON.stringify(payload))
}
async function body(req){
  const chunks=[];let size=0
  for await(const c of req){size+=c.length;requireThat(size<=740000,'Upload too large.');chunks.push(c)}
  let p
  try{p=JSON.parse(Buffer.concat(chunks))}catch{}
  requireThat(p&&typeof p==='object'&&!Array.isArray(p),'Invalid request.')
  return p
}
function current(req){
  const cookie=(req.headers.cookie||'').match(/(?:^|; )__Host-tl=([a-f0-9]{64})(?:;|$)/)?.[1]
  const s=sessions.get(cookie)
  return s&&s.expires>Date.now()&&s.host===req.headers.host?s:null
}
async function login(req,res){
  const now=Date.now()
  while(failures.length&&failures[0]<now-60000)failures.shift()
  if(busy||failures.length>=8)return send(res,429,{error:'Please wait a minute before signing in again.'})
  const {password}=await body(req)
  if(busy||failures.length>=8)return send(res,429,{error:'Sign-in busy. Please wait.'})
  busy=true
  try{
    if(typeof password!=='string'||!/^[a-zA-Z0-9]{32}$/.test(password)||!timingSafeEqual(secret.subarray(16),await promisify(scrypt)(password,secret.subarray(0,16),32))){
      failures.push(Date.now());return send(res,401,{error:'Check the password from StartOS.'})
    }
    if(sessions.size>=6)sessions.delete(sessions.keys().next().value)
    const id=random(),token=random()
    sessions.set(id,{id,token,expires:now+4*3600000,host:req.headers.host})
    res.setHeader('Set-Cookie','__Host-tl='+id+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=14400')
    send(res,200,{token})
  }finally{busy=false}
}
const server=createServer({requestTimeout:15000,headersTimeout:10000,maxHeaderSize:12288},async(req,res)=>{
  const url=req.url
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'none'; img-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Cross-Origin-Resource-Policy','same-origin')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('X-Frame-Options','DENY')
  try{
    if(req.method==='GET'&&staticFiles.has(url)){
      const [name,type]=staticFiles.get(url)
      res.setHeader('Content-Type',type+'; charset=utf-8')
      // xterm builds its own style sheet. Confine that permission to a
      // credentialless, output-only document with no API or network access.
      if(name==='screen.html'){
        res.setHeader('X-Frame-Options','SAMEORIGIN')
        res.setHeader('Content-Security-Policy',"sandbox allow-scripts; default-src 'none'; frame-ancestors 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'none'")
      }else if(screenFiles.includes(name)){
        res.setHeader('Cross-Origin-Resource-Policy','cross-origin')
      }
      return res.end(fs.readFileSync('/app/web/'+name))
    }
    if(req.method==='GET'&&url==='/health'){
      try{lib.volume.check();return send(res,200,{ready:true})}catch{return send(res,503,{ready:false})}
    }
    const session=current(req)
    if(req.method==='GET'&&url==='/session'&&req.headers['x-torlink']==='1')return session?send(res,200,{token:session.token}):send(res,401,{})
    const download=/^\/file\/([a-f0-9]{40})\/(\d{1,3})$/.exec(url)
    if(req.method==='GET'&&session&&download){
      const {fd,name,length}=lib.file(download[1],Number(download[2]))
      res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16)),'Content-Length':length})
      return pipeline(fs.createReadStream(null,{fd,end:length-1}),res,()=>{})
    }
    if(req.method!=='POST'||req.headers['content-type']!=='application/json'||req.headers['x-torlink']!=='1'||!req.headers.host||
       req.headers.origin!=='https://'+req.headers.host||!['same-origin',undefined].includes(req.headers['sec-fetch-site'])){
      return send(res,403,{error:'Use the HTTPS address in StartOS.'})
    }
    if(url==='/login')return await login(req,res)
    if(!session||!isAuthorized(session.token,req.headers.authorization))return send(res,401,{error:'Sign in again.'})
    const data=await body(req)
    switch(url){
      case '/frame':{
        const now=Date.now()
        if(!session.windowEnd||now>=session.windowEnd){session.windowEnd=now+1000;session.frames=0}
        if(++session.frames>25)return send(res,429,{error:'Slow down for a moment.'})
        try{
          // Key repeats must never cause a filesystem walk for each key.
          if(!session.screen||session.screenTime+2500<now){
            session.screen=lib.snapshot()
            session.screenTime=now
          }
          return send(res,200,frame(session.screen,data))
        }
        catch{return send(res,400,{error:'Cannot display this terminal. Use the list view.'})}
      }
      case '/downloads':break
      case '/limits':lib.configure(data.quota,data.reserve);break
      case '/preview':{
        session.preview=null
        const job=await lib.preview(data)
        lib.check(job.size)
        const key=random()
        session.preview={job,key}
        return send(res,200,{key,name:job.name,size:job.size,count:job.files.length})
      }
      case '/add':
        requireThat(data.confirm===true&&session.preview&&data.key===session.preview.key,'Review this transfer first.')
        lib.add(session.preview.job,data.seed);session.preview=null;break
      case '/control':lib.control(data);break
      case '/logout':
        sessions.delete(session.id)
        res.setHeader('Set-Cookie','__Host-tl=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0')
        return send(res,200,{})
      default:return send(res,404,{error:'Unknown action.'})
    }
    const snapshot=lib.snapshot()
    session.screen=snapshot
    session.screenTime=Date.now()
    return send(res,200,snapshot)
  }catch(e){
    if(res.headersSent)return res.destroy()
    send(res,e instanceof Hold?400:503,{error:readable(e)})
  }
})
server.maxConnections=32
setInterval(()=>{lib.poll();for(const [id,s] of sessions)if(s.expires<=Date.now())sessions.delete(id)},1500).unref()
server.listen(9161,'0.0.0.0')
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{
  lib.close();server.close();server.closeAllConnections()
  setTimeout(()=>process.exit(0),1200)
})

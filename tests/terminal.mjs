import assert from 'node:assert/strict'
import {frame} from './terminal/entry.js'
import fs from 'node:fs'
import {randomBytes,scryptSync} from 'node:crypto'
const jobs=['Downloading','Queued','Paused','Complete','Seeding'].map((status,i)=>({status,local:true,size:300000,downloaded:175000,speed:4200,uploadSpeed:4200,uploaded:12341,peers:5,id:String(i),name:'Open data set '+i+' (synthetic)'}))
const state={label:"Media",used:15424659,free:30000000000,quota:20000000000,reserve:10000000000,committed:1900000000,jobs}
const defaults={cols:99,rows:28,section:'downloads',rail:false,cursor:0}
for(const cols of [34,39,60,79,95,96,130,160]){
 for(const section of ['downloads','seeding','storage','help','add']){
  const r=frame(state,{...defaults,cols,section})
  assert.ok(r.text.includes('\x1b['))
  assert.ok(r.text.split('\n').length<=defaults.rows,section+' '+cols)
  assert.equal(r.id,section==='downloads'?'0':section==='seeding'?'4':null)
  assert.ok(!r.text.includes('undefined'))
 }
}
jobs[0].name='demo\x1b]52;c;AAAA\x07\n\u202egif'
const r=frame(state,defaults)
assert.doesNotMatch(r.text.replace(/\x1b\[[0-9;:]*m/g,''),/[\x00-\x09\x0b-\x1f\x7f-\x9f\u202e]/)
for(const invalid of [{rows:60},{cursor:-1},{cols:1000},{rail:'false'},{section:'other'}])assert.throws(()=>frame(state,{...defaults,...invalid}))
console.log('Terminal fits 40 layouts. Literal names and invalid views checked.')
assert(!fs.existsSync('/state/access')&&!fs.existsSync('/state/library.json'))
const salt=randomBytes(16),password=randomBytes(16).toString('hex')
fs.writeFileSync('/state/access',Buffer.concat([salt,scryptSync(password,salt,32)]),{flag:'wx',mode:0o600})
await import('./server.mjs')
const host='127.0.0.1:9161', base='http://'+host, headers={'content-type':'application/json','x-torlink':'1',origin:'https://'+host}
const post=(path,data,h={})=>fetch(base+path,{headers:{...headers,...h},method:'POST',body:JSON.stringify(data)})
assert.equal((await post('/frame',defaults)).status,401)
const login=await post('/login',{password})
assert.equal(login.status,200)
headers.cookie=login.headers.get('set-cookie').split(';')[0]
assert.equal((await post('/frame',defaults)).status,401)
headers.authorization='Bearer '+(await login.json()).token
assert.equal((await post('/frame',defaults,{origin:'https://example.invalid'})).status,403)
assert.equal((await post('/frame',{...defaults,cols:9999})).status,400)
const frameReply=await post('/frame',defaults)
assert.equal(frameReply.status,200)
assert.match((await frameReply.json()).text,/No transfers yet/)
assert.match((await fetch(base+'/screen.html')).headers.get('content-security-policy'),/sandbox allow-scripts;/)
assert.match((await fetch(base+'/')).headers.get('content-security-policy'),/frame-ancestors 'none'/)
for(const path of ['xterm.js','xterm.css','terminal.js','screen.js','screen.css'])assert.equal((await fetch(base+'/'+path)).status,200)
assert.equal((await post('/logout',{})).status,200)
assert.equal((await post('/frame',defaults)).status,401)
console.log('Private terminal session, origin, authorization, bounds, CSP, local assets and logout OK.')
process.exit(0)

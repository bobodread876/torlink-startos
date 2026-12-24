import assert from 'node:assert/strict'
import fs from 'node:fs'
import crypto from 'node:crypto'
import net from 'node:net'
import {setTimeout as sleep} from 'node:timers/promises'
import bencode from 'bencode'
import Wire from 'bittorrent-protocol'
import {Library} from './queue.mjs'
import {GiB,describe,limits} from './storage.mjs'
import {publicPeer} from './peers.cjs'
const fixture=Buffer.from('StartOS disposable test data '.repeat(500))
const torrent=Buffer.from(bencode.encode({info:{name:'Atoll sample.txt',length:fixture.length,'piece length':16384,pieces:crypto.createHash('sha1').update(fixture).digest()}}))
const meta=await describe(torrent)
assert.equal(meta.size,fixture.length)
assert(!publicPeer('127.0.0.1:7777')&&!publicPeer('10.2.2.2:8080')&&!publicPeer('example.com:8080'))
assert(publicPeer('8.8.8.8:8080'))
assert.throws(()=>limits(1,0))
await assert.rejects(describe(bencode.encode({info:{...bencode.decode(torrent).info,name:'../file'}})))
const lib=new Library('test','Lab',true)
console.log('start',lib.snapshot().problem||'good')
assert(lib.volume)
const actual=lib.volume.free
lib.volume.free=()=>64*GiB
lib.configure(1,2)
// Test peer provides only public synthetic metadata. No tracker or Internet.
import utMetadata from 'ut_metadata'
import {TorrentEngine} from './core/src/download/engine.js'
let engine
const add=TorrentEngine.prototype.add
TorrentEngine.prototype.add=function(...args){engine=this;return add.apply(this,args)}
const lookup=lib.preview({magnet:'magnet:?xt=urn:btih:'+meta.id,confirm:true})
const waitForPort=async()=>{for(let i=0;i<100;i++){if(engine?.listenPort())return engine.listenPort();await sleep(30)}throw Error('No test listener')}
const port=await waitForPort()
const peer=net.connect(port,'127.0.0.1'),w=new Wire()
w.use(utMetadata(torrent))
peer.pipe(w).pipe(peer)
w.on('error',()=>{});peer.on('error',()=>{})
w.handshake(meta.id,crypto.randomBytes(20),{extended:true})
const found=await lookup
assert.equal(found.size,fixture.length)
assert.equal(found.id,meta.id)
assert(!fs.readdirSync('/media/torlink').includes(meta.id))
peer.destroy();w.destroy();TorrentEngine.prototype.add=add
console.log('magnet metadata lookup without file allocation OK')
assert.throws(()=>lib.check(2*GiB),/quota/i)
lib.volume.free=()=>2*GiB
assert.throws(()=>lib.add(meta,0),/space/i)
assert.equal(lib.state.jobs.length,0)
lib.volume.free=()=>64*GiB
lib.add(meta,0)
const job=lib.local()[0]
const wait=async test=>{for(let i=0;i<250;i++){if(test())return;await sleep(20)}throw Error(JSON.stringify(lib.snapshot()))}
await wait(()=>job.status==='Downloading')
console.log('preflight, quota and low space admission OK')
lib.volume.free=()=>GiB
lib.poll()
assert.equal(job.status,'Paused')
assert(!lib.active)
lib.volume.free=()=>64*GiB
lib.start(job)
await wait(()=>job.status==='Downloading')
fs.renameSync('/media/torlink','/media/offline')
lib.poll()
assert.equal(job.status,'Paused')
assert(!fs.existsSync('/media/torlink'))
fs.renameSync('/media/offline','/media/torlink')
lib.start(job)
await wait(()=>job.status==='Downloading')
const address=lib.active.engine.listenPort()
assert(address)
const socket=net.connect(address,'127.0.0.1')
const wire=new Wire()
socket.pipe(wire).pipe(socket)
wire.on('error',()=>{});socket.on('error',()=>{})
wire.on('handshake',()=>{wire.bitfield(Buffer.from([128]));wire.unchoke()})
wire.on('request',(i,o,n,cb)=>cb(null,fixture.subarray(o,o+n)))
wire.handshake(meta.id,crypto.randomBytes(20))
await wait(()=>job.status==='Complete')
wire.destroy();socket.destroy()
assert(!lib.active)
const f=lib.file(meta.id,0)
assert(fs.readFileSync(f.fd).equals(fixture))
fs.closeSync(f.fd)
console.log('reconnect, actual loopback BitTorrent download, hash and stop OK')
lib.close()
const restored=new Library('test','Lab',true)
assert.equal(restored.state.quota,GiB)
assert.equal(restored.local()[0].status,'Complete')
restored.volume.free=()=>64*GiB
const again=restored.local()[0]
restored.control({id:meta.id,action:'resume',seed:15})
await wait(()=>again.status==='Seeding')
again.until=Date.now()-1
restored.poll()
assert(!restored.active)
assert.equal(again.status,'Complete')
const loc='/media/torlink/'+meta.id+'/'+meta.files[0].disk
fs.renameSync(loc,loc+'.old')
fs.symlinkSync('/state/library.json',loc)
assert.throws(()=>restored.file(meta.id,0))
assert.throws(()=>restored.check())
console.log('restart, explicit seed, expiry and file containment OK')
restored.close()
const pathModule = await import('node:path')
const nodeModule = await import('node:module')
assert.throws(() => pathModule.matchesGlob('ok', '*'), /Disabled in Torlink: glob/)
assert.throws(() => nodeModule.stripTypeScriptTypes('const n:number=0'), /Disabled in Torlink: typescript/)
console.log('Unused embedded glob and TS loaders unavailable')
process.exit(0)

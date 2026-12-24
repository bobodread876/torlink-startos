"""Rebuild the runtime from fixed checksums. Never execute a package's installation scripts."""
import hashlib, base64, io, json, os, pathlib, re, shutil, tarfile, urllib.request, zlib
from pathlib import Path
if not __debug__: raise SystemExit('Never skip integrity verification')
os.umask(0o022)
assert Path('build-inputs.json').is_file()
pins=json.loads(Path('build-inputs.json').read_text())
out=Path('.stage')
if out.exists():
    if not (out/'generated').is_file(): raise SystemExit('Refusing to replace unrecognized staging area')
    shutil.rmtree(out)
out.mkdir()
(out/'generated').touch()
def get(url,sha):
    assert re.fullmatch(r'[a-f0-9]{64}',sha)
    if 'TORLINK_INPUTS' in os.environ:
        b=(Path(os.environ['TORLINK_INPUTS'])/sha).read_bytes()
    else:
        class Strict(urllib.request.HTTPRedirectHandler):
            def redirect_request(self,*args): return None
        with urllib.request.build_opener(Strict).open(url,timeout=60) as response:
            assert response.status==200 and response.geturl()==url
            b=response.read(50000001)
    assert 0<len(b)<=50000000 and hashlib.sha256(b).hexdigest()==sha
    return b
def write(p,b,mode=0o644):
    p.parent.mkdir(parents=True,exist_ok=True)
    with p.open('xb') as f:f.write(b)
    p.chmod(mode)
def valid(name):
    return bool(name) and not name.startswith('/') and '\\' not in name and not set(name.split('/'))&{'','.','..'}
common=out/'common'
entries=json.loads(Path('app/package-lock.json').read_text())['packages']
assert set(entries)-{''}==set(pins['modules'])
for key,h in pins['modules'].items():
    v=entries[key];n=key.split('node_modules/')[-1]
    url='https://registry.npmjs.org/'+n+'/-/'+n.split('/')[-1]+'-'+v['version']+'.tgz'
    assert valid(key) and url==v['resolved']
    raw=get(url,h)
    assert 'sha512-'+base64.b64encode(hashlib.sha512(raw).digest()).decode()==v['integrity']
    with tarfile.open(fileobj=io.BytesIO(raw),mode='r:gz') as t:
        for m in t:
            if m.isdir(): continue
            name=m.name[8:]
            assert m.isfile() and m.name.startswith('package/') and valid(name) and m.size<10000000
            if name.split('/')[0].lower() in {'example','examples','test','tests','benchmark','.github','__tests__'} or name.endswith(('.test.js','.spec.js')): continue
            assert not name.endswith(('.node','.wasm','.dll','.so'))
            # The browser distributions bundle a second dependency graph. Only Node is used.
            if key=='node_modules/webtorrent' and name.startswith('dist/'):continue
            write(common/key/name,t.extractfile(m).read())
# These optional facilities are deliberately absent. Never replace a library with a fake version.
def edit(path,old,new,count=1):
    p=common/'node_modules'/path
    s=p.read_text()
    assert s.count(old)==count,(path,old)
    p.write_text(s.replace(old,new))
# No remote URL loads, including third-party fetch fallbacks and browser polyfills.
for path in ('parse-torrent/index.js','webtorrent/lib/webconn.js','webtorrent/lib/torrent.js','load-ip-set/index.js'):
    edit(path,"import fetch from 'cross-fetch-ponyfill'", "const fetch = async () => { throw new Error('HTTP sources disabled') }")
edit('ut_metadata/index.js','const MAX_METADATA_SIZE = 1E7 // 10 MB','const MAX_METADATA_SIZE = 512 * 1024')
edit('webtorrent/index.js',"import Peer from '@thaunknown/simple-peer/lite.js'","const Peer = { WEBRTC_SUPPORT: false }")
edit('webtorrent/index.js',"import NatAPI from '@silentbot1/nat-api'","const NatAPI = null")
edit('torrent-discovery/index.js',"import { Client as Tracker } from 'bittorrent-tracker'","const Tracker = null")
edit('torrent-discovery/index.js',"import LSD from 'bittorrent-lsd'","const LSD = null")
edit('webtorrent/lib/torrent.js',"import FSChunkStore from 'fs-chunk-store'","const FSChunkStore = null")
(common/'node_modules/webtorrent/lib/utp.cjs').write_text('module.exports = {}\n')
edit('webtorrent/lib/torrent.js',"wire.on('request', (index, offset, length, cb) => {","wire.on('request', (index, offset, length, cb) => {\n      if (!this.allowUpload) return cb(new Error('Sharing is off'))")
edit('webtorrent/lib/torrent.js','wire.unchoke()','if (this.allowUpload) wire.unchoke()',2)
edit('webtorrent/lib/torrent.js','newOptimisticPeer.unchoke()','if (this.allowUpload) newOptimisticPeer.unchoke()')
# Do not allow redirects, arbitrary URLs, private LAN peer targets, or WebRTC.
edit('webtorrent/lib/torrent.js',"import Peer from './peer.js'","import Peer from './peer.js'\nimport { publicPeer } from '../../../peers.cjs'")
edit('webtorrent/lib/torrent.js',"  addPeer (peer, source) {","  addPeer (peer, source) {\n    if (!publicPeer(peer)) return false")
edit('k-rpc-socket/index.js',"  this.socket.send(buf,", "  if (!require('../../peers.cjs').publicPeer((peer.address || peer.host) + ':' + peer.port)) return (cb || noop)(new Error('Nonpublic DHT address'))\n  this.socket.send(buf,")
edit('webtorrent/lib/torrent.js','this._store = opts.store || FALLBACK_STORE','this.lookupOnly = opts.lookupOnly === true; this._store = opts.store || FALLBACK_STORE')
edit('webtorrent/lib/torrent.js','this.metadata = this.torrentFile',"this.metadata = this.torrentFile\n    if (this.lookupOnly) { this.emit('metadata'); return }")
for cpu,arch in [('x86_64','amd64'),('aarch64','arm64')]:
    root=out/arch
    db=[]
    links=[]
    for key,h in pins['system'].items():
        if '/'+cpu+'/' not in key:continue
        assert re.fullmatch('main/'+cpu+'/[0-9a-z.+_-]+',key)
        raw=get('https://dl-cdn.alpinelinux.org/alpine/v3.24/'+key+'.apk',h)
        chunks=[]
        while raw:
            z=zlib.decompressobj(31);b=z.decompress(raw,100000000)
            assert z.eof
            chunks.append((raw[:len(raw)-len(z.unused_data)],b));raw=z.unused_data
        assert len(chunks)==3
        with tarfile.open(fileobj=io.BytesIO(chunks[1][1]),mode='r:') as ar:
            info=dict(v.split(' = ',1) for v in ar.extractfile('.PKGINFO').read().decode().splitlines() if ' = ' in v)
        assert info['arch'] in [cpu,'noarch'] and hashlib.sha256(chunks[2][0]).hexdigest()==info['datahash']
        assert key.split('/')[-1]==info['pkgname']+'-'+info['pkgver']
        row='C:Q1'+base64.b64encode(hashlib.sha1(chunks[1][0]).digest()).decode()+'\n'
        for tag,field in [('P','pkgname'),('V','pkgver'),('A','arch'),('o','origin'),('L','license'),('I','size'),('T','pkgdesc'),('U','url')]:
            row+=tag+':'+info[field]+'\n'
        db.append(row)
        with tarfile.open(fileobj=io.BytesIO(chunks[2][1]),mode='r:') as ar:
            for m in ar:
                if m.isdir():continue
                assert valid(m.name)
                if m.issym():
                    assert valid(m.linkname)
                    links.append((root/m.name,m.linkname))
                else:
                    assert m.isfile(),m.name
                    write(root/m.name,ar.extractfile(m).read(),0o755 if m.mode&0o111 else 0o644)
    for p,target in links:
        p.parent.mkdir(parents=True,exist_ok=True)
        p.symlink_to(target)
    assert len(db)==17
    write(root/'lib/apk/db/installed',('\n'.join(db)+'\n').encode())
    write(root/'etc/os-release',b'NAME="Alpine Linux"\nID=alpine\nVERSION_ID=3.24\n')
    write(root/'etc/alpine-release',b'3.24.0\n')
    write(root/'etc/passwd',b'root:x:0:0:root:/root:/sbin/nologin\ntorlink:x:10001:10001:Torlink:/state:/sbin/nologin\n')
    write(root/'etc/group',b'root:x:0:\ntorlink:x:10001:\n')
    for name in ['state','media','tmp']:(root/name).mkdir(exist_ok=True)
    print('Staged',cpu,len(db),'system packages and',len(entries)-1,'JS packages')
    # Disable unused optional builtins by replacing only their exact JS resources.
    # All offsets, ELF layout and V8 string lengths stay fixed. Never match by version.
    runtime=json.loads(Path('tools/runtime.json').read_text())
    executable=root/'usr/bin/node'
    b=executable.read_bytes()
    check=runtime['cpu'][cpu]
    if hashlib.sha256(b).hexdigest()!=check['original']: raise ValueError(cpu)
    for name,drop in runtime['drop'].items():
        anchor=drop['anchor'].encode('ascii')
        if b.count(anchor)!=1: raise ValueError('resource ambiguity')
        i=b.index(anchor)
        end=i+drop['length']
        if hashlib.sha256(b[i:end]).hexdigest()!=drop['sha']: raise ValueError('resource mismatch')
        replacement=('throw new Error("Disabled in Torlink: '+name+'");\n').encode('ascii')
        b=b[:i]+replacement.ljust(end-i,b' ')+b[end:]
    if hashlib.sha256(b).hexdigest()!=check['minimal']: raise ValueError('unexpected minimal build')
    executable.write_bytes(b)
import subprocess
subprocess.run(['node','tools/compile-core.cjs'],check=True)
# Isolate Ink's graph from the torrent engine. Only the two static xterm
# resources are sent to the browser. No Node installation scripts run.
assert __debug__, 'staging requires integrity checks'
screen=json.loads(Path('terminal/package-lock.json').read_text())['packages']
checks=json.loads(Path('terminal/checksums.json').read_text())
assert set(screen)-{''}==set(checks)
for key,h in checks.items():
    v=screen[key]
    n=key.split('node_modules/')[-1]
    assert valid(key) and key.startswith('node_modules/')
    url='https://registry.npmjs.org/'+n+'/-/'+n.split('/')[-1]+'-'+v['version']+'.tgz'
    assert url==v['resolved']
    raw=get(url,h)
    assert 'sha512-'+base64.b64encode(hashlib.sha512(raw).digest()).decode()==v['integrity']
    with tarfile.open(fileobj=io.BytesIO(raw),mode='r:gz') as t:
        for m in t:
            if m.isdir():continue
            name=m.name[8:]
            assert m.isfile() and m.name.startswith('package/') and valid(name) and m.size<10000000
            if n=='@xterm/xterm':
                if name in ('lib/xterm.js','css/xterm.css'):
                    write(common/'web'/Path(name).name,t.extractfile(m).read())
                continue
            if name.split('/')[0].lower() in {'example','examples','test','tests','benchmark','.github','__tests__'}:continue
            if name.endswith(('.test.js','.spec.js','.map','.d.ts','.md')):continue
            assert not name.endswith(('.node','.dll','.so'))
            write(common/'terminal'/key/name,t.extractfile(m).read())
assert all((common/'web'/f).is_file() for f in ('xterm.js','xterm.css'))
subprocess.run(['node','tools/compile-terminal.cjs'],check=True)

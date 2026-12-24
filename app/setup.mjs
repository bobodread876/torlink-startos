// This short-lived initializer imports no third-party code and never follows a symlink.
import fs from 'node:fs'
import crypto from 'node:crypto'
process.umask(0o077)
const uid=10001
for(const mount of process.argv[2]==='password'?['/state']:['/media','/state']){
  if(!fs.readFileSync('/proc/self/mountinfo','utf8').split('\n').some(l=>l.split(' ')[4]===mount))throw Error('Required mount missing')
}
const own=(p,first)=>{
  const fd=fs.openSync(p,fs.constants.O_NOFOLLOW|fs.constants.O_DIRECTORY|fs.constants.O_RDONLY)
  try{
    const d=fs.fstatSync(fd)
    if(!first&&d.uid!==uid)throw Error('Choose a dedicated empty folder')
    if(first){fs.fchmodSync(fd,0o700);fs.fchownSync(fd,uid,uid)}
  }finally{fs.closeSync(fd)}
}
own('/state',true)
if(process.argv[2]!=='password') {
let fresh=false
try{fs.mkdirSync('/media/torlink',{mode:0o700});fresh=true}catch(e){if(e.code!=='EEXIST')throw e}
own('/media/torlink',fresh)
}
if(process.argv[2]==='password'){
  const secret=fs.readFileSync(0,'utf8').trim()
  if(!/^[a-zA-Z0-9]{32}$/.test(secret))throw Error('Invalid credential')
  const p='/state/access.new',salt=crypto.randomBytes(16)
  const hash=crypto.scryptSync(secret,salt,32)
  const file=fs.openSync(p,fs.constants.O_CREAT|fs.constants.O_WRONLY|fs.constants.O_TRUNC|fs.constants.O_NOFOLLOW,0o600)
  fs.writeFileSync(file,Buffer.concat([salt,hash]));fs.fchownSync(file,uid,uid);fs.fsyncSync(file);fs.closeSync(file)
  fs.renameSync(p,'/state/access')
}

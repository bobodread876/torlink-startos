'use strict'
const {isIPv4,BlockList}=require('node:net')
const denied=new BlockList()
for(const range of ['0.0.0.0/8','10.0.0.0/8','100.64.0.0/10','127.0.0.0/8','169.254.0.0/16','172.16.0.0/12','192.0.0.0/24','192.0.2.0/24','192.88.99.0/24','192.168.0.0/16','198.18.0.0/15','198.51.100.0/24','203.0.113.0/24','224.0.0.0/3']){
  const [base,prefix]=range.split('/')
  denied.addSubnet(base,Number(prefix))
}
exports.publicPeer=addr=>{
  if(typeof addr!=='string')return false
  const [ip,port,...rest]=addr.split(':')
  return !rest.length && isIPv4(ip) && !denied.check(ip) && /^[1-9]\d{0,4}$/.test(port) && +port>=1024 && +port<65536
}

'use strict'
const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path'),os=require('node:os')
const {digest,verify,name,numbers}=require('../app/updater.cjs')
const publicPath=path.join(__dirname,'../app/update-public.pem')
const folder=path.join(process.env.LOCALAPPDATA||os.homedir(),'StudySidekick-Publisher')
const keyPath=path.join(folder,'release-private.pem')
async function run(){
 const [command,version,input]=process.argv.slice(2)
 if(command==='init'){
  if(!fs.existsSync(keyPath)){
   if(fs.existsSync(publicPath))throw Error('Restore your original release-private.pem. Never replace the update key.')
   const key=crypto.generateKeyPairSync('ed25519')
   fs.mkdirSync(folder,{recursive:true,mode:0o700})
   fs.writeFileSync(keyPath,key.privateKey.export({type:'pkcs8',format:'pem'}),{flag:'wx',mode:0o600})
  }
  const pub=crypto.createPublicKey(fs.readFileSync(keyPath)).export({type:'spki',format:'pem'})
  if(fs.existsSync(publicPath)&&fs.readFileSync(publicPath,'utf8').replaceAll('\r','')!==pub)throw Error('Update key mismatch')
  fs.writeFileSync(publicPath,pub)
  console.log('Back up this private file securely outside Git and never share it:',keyPath)
  return
 }
 if(command!=='sign'||!input)throw Error('Usage: node tools/release.cjs sign 1.2.0 path-to-setup')
 numbers(version)
 if(version!==require('../app/package.json').version)throw Error('Use the source checkout matching the Windows build.')
 const file=path.resolve(input)
 if(path.basename(file)!==name)throw Error('Select '+name)
 const size=fs.statSync(file).size,sha256=await digest(file),product='study-sidekick-win-x64'
 const signature=crypto.sign(null,Buffer.from([product,version,size,sha256].join('\n')),fs.readFileSync(keyPath)).toString('base64')
 const meta=verify({product,version,size,sha256,signature},fs.readFileSync(publicPath))
 const out=path.join(path.dirname(file),'sidekick-update.json')
 fs.writeFileSync(out,JSON.stringify(meta,null,2)+'\n')
 console.log('Publish both files on the stable GitHub release v'+version,file,out,'SHA256',sha256)
}
run().catch(err=>{console.error(err.message);process.exitCode=1})

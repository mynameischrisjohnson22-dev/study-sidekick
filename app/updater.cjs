'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {pipeline}=require('node:stream/promises')
const {Transform}=require('node:stream')
const {spawn}=require('node:child_process')
const root='https://github.com/mynameischrisjohnson22-dev/study-sidekick/releases'
const name='Study-Sidekick-Setup.exe'
const limit=512*1024*1024
function numbers(s){
 if(typeof s!=='string'||!/^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/.test(s))throw Error('Invalid version')
 return s.split('.').map(Number)
}
function newer(a,b){
 const v=numbers(a),old=numbers(b)
 for(let i=0;i<3;i++)if(v[i]!==old[i])return v[i]>old[i]
 return false
}
function verify(m,pub){
 numbers(m.version)
 if(m.product!=='study-sidekick-win-x64'||!Number.isSafeInteger(m.size)||m.size<1||m.size>limit||typeof m.sha256!=='string'||!/^[0-9a-f]{64}$/.test(m.sha256))throw Error('Invalid metadata')
 const msg=[m.product,m.version,m.size,m.sha256].join('\n')
 if(!crypto.verify(null,Buffer.from(msg),pub,Buffer.from(m.signature,'base64')))throw Error('Signature mismatch')
 return m
}
async function get(url,timeout,fetcher){
 const signal=AbortSignal.timeout(timeout)
 for(let i=0;i<6;i++){
  const u=new URL(url)
  if(u.protocol!=='https:'||u.username||u.password||u.port||!['github.com','release-assets.githubusercontent.com','objects.githubusercontent.com'].includes(u.hostname))throw Error('Blocked redirect')
  const response=await fetcher(u,{signal,redirect:'manual',headers:{'User-Agent':'StudySidekick-Windows'}})
  if([301,302,303,307,308].includes(response.status)){
   await response.body?.cancel()
   const next=response.headers.get('location')
   if(!next)throw Error('Missing redirect')
   url=new URL(next,u);continue
  }
  if(response.status!==200)throw Error('HTTP '+response.status)
  return response
 }
 throw Error('Too many redirects')
}
async function digest(file){
 const hash=crypto.createHash('sha256')
 for await(const part of fs.createReadStream(file))hash.update(part)
 return hash.digest('hex')
}
async function valid(file,m){
 try{const st=await fs.promises.lstat(file);return st.isFile()&&st.size===m.size&&await digest(file)===m.sha256}catch{return false}
}
async function check({current,pub,dir,fetcher=fetch,progress=()=>{}}){
 const meta=await get(root+'/latest/download/sidekick-update.json',20000,fetcher)
 let buf=Buffer.alloc(0)
 for await(const chunk of meta.body){
  if(buf.length+chunk.length>4096)throw Error('Oversized metadata')
  buf=Buffer.concat([buf,chunk])
 }
 const m=verify(JSON.parse(buf.toString()),pub)
 if(!newer(m.version,current))return null
 fs.mkdirSync(dir,{recursive:true,mode:0o700})
 const file=path.join(dir,m.sha256+'.exe')
 if(await valid(file,m))return {file,m}
 const res=await get(root+'/download/v'+m.version+'/'+name,600000,fetcher)
 const tmp=file+'.'+crypto.randomUUID()+'.part'
 let count=0,last=-1
 try{
  await pipeline(res.body,new Transform({transform(chunk,_,cb){
   count+=chunk.length
   if(count>m.size)return cb(Error('Oversized installer'))
   const pct=Math.floor(count*100/m.size)
   if(pct!==last){progress(pct);last=pct}
   cb(null,chunk)
  }}),fs.createWriteStream(tmp,{flags:'wx',mode:0o600}))
  if(!await valid(tmp,m))throw Error('Installer mismatch')
  await fs.promises.rename(tmp,file)
  return {file,m}
 }finally{fs.rmSync(tmp,{force:true})}
}
function attach(app,win,ipcMain){
 const enabled=app.isPackaged&&process.platform==='win32'&&process.arch==='x64'
 const pub=enabled?fs.readFileSync(path.join(__dirname,'update-public.pem')):null
 const dir=path.join(app.getPath('userData'),'verified-updates')
 const current=app.getVersion()
 let ready=null,checking=false,leaving=false,installing=false,state={current,status:'idle'}
 function notify(status,extra={}){
  state={current,status,...extra}
  if(!win.isDestroyed()&&!win.webContents.isDestroyed())win.webContents.send('update-state',state)
 }
 async function poll(){
  if(!enabled)return notify('development')
  if(checking||ready||leaving)return
  checking=true
  notify('checking')
  try{
   const item=await check({current,pub,dir,progress:percent=>notify('downloading',{percent})})
   if(item){ready=item;notify('ready',{version:item.m.version})}else notify('current')
  }catch(e){notify(e.message==='HTTP 404'?'unpublished':'error')}
  finally{checking=false}
 }
 async function install(restart){
  if(!ready||installing||leaving)return
  installing=true
  try{
   if(!newer(verify(ready.m,pub).version,current)||!await valid(ready.file,ready.m))throw Error('Invalid package')
   const child=spawn(ready.file,['--sidekick-update',String(process.pid),path.dirname(process.execPath),restart?'restart':'exit'],{detached:true,stdio:'ignore',cwd:dir,windowsHide:true})
   await new Promise((ok,no)=>{child.once('error',no);child.once('spawn',ok)})
   child.unref();leaving=true;app.quit()
  }catch{
   ready=null;installing=false;notify('error')
   if(!restart){leaving=true;app.quit()}
  }
 }
 win.on('close',e=>{if(ready&&!leaving){e.preventDefault();void install(false)}})
 ipcMain.handle('updates',async(e,action)=>{
  if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame)throw Error('Invalid sender')
  if(action==='check')void poll()
  if(action==='restart')void install(true)
  return state
 })
 if(enabled){
  try{
   for(const f of fs.readdirSync(dir)){
    const full=path.join(dir,f)
    if(/^[a-f0-9]{64}(?:\.exe|\.exe\.[a-f0-9-]+\.part)$/.test(f)&&Date.now()-fs.statSync(full).mtimeMs>86400000)fs.rmSync(full,{force:true})
   }
  }catch{}
  win.webContents.once('did-finish-load',()=>{setTimeout(poll,4000).unref();setInterval(poll,6*3600000).unref()})
 }
}
module.exports={attach,verify,check,valid,newer,digest,numbers,name}

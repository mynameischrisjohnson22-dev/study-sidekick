const {app,BrowserWindow,ipcMain,desktopCapturer,session}=require('electron')
const path=require('node:path')
const fs=require('node:fs')
const {safeStorage}=require('electron')
const engine=require('./engine')
app.setAppUserModelId('StudySidekick.Desktop')
let panel, chosen
app.whenReady().then(()=>{
  panel=new BrowserWindow({width:385,height:665,minWidth:315,minHeight:430,
    frame:false,alwaysOnTop:true,backgroundColor:'#10121d',title:'Study Sidekick',
    webPreferences:{preload:path.join(__dirname,'bridge.js'),sandbox:true,contextIsolation:true,nodeIntegration:false}})
  const web=panel.webContents
  web.setWindowOpenHandler(()=>({action:'deny'}))
  web.on('will-navigate',e=>e.preventDefault())
  session.defaultSession.setDisplayMediaRequestHandler((req,cb)=>{
    const source=chosen
    chosen=null
    if(!source || req.frame!==web.mainFrame || !req.videoRequested || req.audioRequested)return cb({})
    cb({video:source})
  })
  let choices=[]
  ipcMain.handle('list',async()=>{
    chosen=null
    choices=(await desktopCapturer.getSources({types:['screen','window'],thumbnailSize:{width:0,height:0}}))
      .filter(s=>s.id!==panel.getMediaSourceId?.())
    return choices.map(s=>s.name)
  })
  ipcMain.on('choose',(e,index)=>{
    chosen=choices[index]
    choices=[]
    e.returnValue=!!chosen
  })
  ipcMain.on('minimize',()=>panel.minimize())
  ipcMain.on('close',()=>panel.close())
  const file=path.join(app.getPath('userData'),'key.dat')
  ipcMain.handle('key',(_,value)=>{
    if(value==='') fs.rmSync(file,{force:true})
    else if(value){
      if(!safeStorage.isEncryptionAvailable())throw Error('Windows encryption unavailable.')
      fs.writeFileSync(file,safeStorage.encryptString(value))
    }
    return fs.existsSync(file)
  })
  ipcMain.handle('api',async(_,name,body)=>{
    if(name==='ocr')return engine.read(body.image)
    if(name==='explain')return engine.ask(fs.existsSync(file)?safeStorage.decryptString(fs.readFileSync(file)):process.env.OPENAI_API_KEY,body)
  })
  panel.loadFile('panel.html')
})
app.on('window-all-closed',()=>app.quit())

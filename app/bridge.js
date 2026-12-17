const {contextBridge,ipcRenderer:ipc}=require('electron')
contextBridge.exposeInMainWorld('sidekick',{
  key:value=>ipc.invoke('key',value),
  list:()=>ipc.invoke('list'),choose:i=>ipc.sendSync('choose',i),
  minimize:()=>ipc.send('minimize'),close:()=>ipc.send('close'),
  read:image=>ipc.invoke('api','ocr',{image}),
  ask:(content,mode)=>ipc.invoke('api','explain',{content,mode})
})

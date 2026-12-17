const api=window.sidekick, $=id=>document.getElementById(id)
const video=document.querySelector('video'),picker=document.querySelector('dialog'),notes=$('notes')
const say=t=>$('status').textContent=t
let busy=false
function update(){
  const live=!!video.srcObject
  $('live').textContent=live?'● Sharing':'Screen preview'
  $('live').classList.toggle('on',live)
  video.hidden=$('stop').hidden=!live
  $('share').textContent=live?'Change':'Share screen'
  $('read').disabled=busy||!live||video.readyState<2
  $('ask').disabled=$('share').disabled=busy
}
function stop(){
  video.srcObject?.getTracks().forEach(t=>t.stop())
  video.srcObject=null
  say('Sharing stopped.')
  update()
}
async function run(action){
  if(busy)return
  busy=true
  update()
  try{await action()}catch(e){say(e.message.split('Error: ').pop())}
  finally{busy=false;update()}
}
$('mini').onclick=api.minimize
$('exit').onclick=api.close
$('stop').onclick=stop
$('cancel').onclick=()=>picker.close()
video.onloadeddata=update
$('share').onclick=()=>run(async()=>{
  const names=await api.list()
  if(!names.length)throw Error('No shareable windows found.')
  $('sources').replaceChildren()
  names.forEach((name,i)=>{
    const item=document.createElement('button')
    item.textContent=name
    item.onclick=()=>run(async()=>{
      picker.close()
      if(!api.choose(i))throw Error('Choose a source again.')
      const stream=await navigator.mediaDevices.getDisplayMedia({video:true,audio:false})
      stop()
      video.srcObject=stream
      stream.getVideoTracks()[0].onended=()=>{if(video.srcObject===stream)stop()}
      try{await video.play()}catch(e){stop();throw e}
      say('Sharing '+name+'. Read a frame when ready.')
    })
    $('sources').append(item)
  })
  picker.showModal()
})
$('read').onclick=()=>run(async()=>{
  if(!video.videoWidth||video.readyState<2)throw Error('Wait for the preview.')
  const c=document.createElement('canvas')
  const scale=Math.min(1,1920/video.videoWidth)
  c.width=Math.round(video.videoWidth*scale)
  c.height=Math.round(video.videoHeight*scale)
  c.getContext('2d').drawImage(video,0,0,c.width,c.height)
  say('Reading frame locally…')
  const text=(await api.read(c.toDataURL('image/jpeg',.9)))?.trim()
  if(!text)throw Error('No readable text found. Try a clearer frame.')
  const next=notes.value?notes.value+'\n\n'+text:text
  if(next.length>18000)throw Error('Notes would exceed 18,000 characters. Shorten them first.')
  notes.value=next
  notes.scrollTop=notes.scrollHeight
  say('Text added. Review your notes, then ask.')
})
$('clear').onclick=()=>{notes.value='';notes.focus()}
$('ask').onclick=()=>run(async()=>{
  const text=notes.value.trim()
  if(!text)throw Error('Add notes first.')
  say('Asking Sidekick…')
  const result=await api.ask(text,$('mode').value)
  if(!result)throw Error('No explanation returned.')
  $('answer').textContent=result
  $('answer').scrollTop=0
  $('copy').disabled=false
  say('Answer ready.')
  $('answer').scrollIntoView({block:'nearest'})
})
$('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText($('answer').textContent);say('Copied.')}
  catch{say('Select the answer and press Ctrl+C.')}
}
notes.onkeydown=e=>{if(e.ctrlKey&&e.key==='Enter')$('ask').click()}
update()
$('settings').onclick=async()=>{
  $('saved').textContent=await api.key()?'Saved on this Windows account.':'No saved key.'
  $('prefs').showModal()
}
$('back').onclick=()=>$('prefs').close()
$('prefs').onclose=()=>{$('secret').value=''}
$('save').onclick=async()=>{
  const value=$('secret').value.trim()
  if(!value.startsWith('sk-'))return $('saved').textContent='Enter a valid API key.'
  try{await api.key(value);$('prefs').close();say('Key saved securely on this PC.')}
  catch{$('saved').textContent='Could not save key.'}
}
$('forget').onclick=async()=>{await api.key('');$('prefs').close();say('Saved key removed.')}

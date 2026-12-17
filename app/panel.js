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
  if(next.length>6000)throw Error('Notes would exceed 6,000 characters. Shorten them first.')
  clearAnswer();notes.value=next
  notes.scrollTop=notes.scrollHeight
  say('Text added. Review your notes, then ask.')
})
$('clear').onclick=()=>{notes.value='';clearAnswer();notes.focus()}
function formatChoice(raw){
  if(typeof raw!=='string')return {}
  const value=raw.trim().toUpperCase()
  return /^[A-Z]$/.test(value)?{label:value}:{}
}
let copied='',revision=0
const answer=$('answer')
function clearAnswer(){
  revision++
  copied=''
  answer.textContent='Your answer will appear here.'
  answer.classList.remove('choice-result')
  $('copy').disabled=true
}
notes.addEventListener('input',clearAnswer)
$('mode').addEventListener('change',clearAnswer)
$('ask').onclick=()=>run(async()=>{
  const text=notes.value.trim(),mode=$('mode').value
  clearAnswer()
  const request=revision
  if(!text)throw Error('Add notes first.')
  say('Asking Sidekick…')
  const result=await api.ask(text,mode)
  if(request!==revision)return say('Notes or mode changed. Ask again.')
  if(!result&&mode!=='multiple_choice')throw Error('No explanation returned.')
  const choice=mode==='multiple_choice'?formatChoice(result):{text:result}
  if(mode==='multiple_choice'&&!choice.label){
    answer.textContent=''
    return say('No single choice identified. Capture the full question and all options.')
  }
  answer.replaceChildren()
  if(choice.label){
    const badge=document.createElement('strong')
    badge.className='choice-badge'
    badge.textContent=choice.label
    if(choice.label.length>1)badge.setAttribute("data-wide","")
    badge.setAttribute('aria-label','Answer '+choice.label)
    answer.classList.add('choice-result')
    answer.append(badge)
  }
  if(choice.text){
    const detail=document.createElement('div')
    detail.textContent=choice.text
    answer.append(detail)
  }
  copied=[choice.label,choice.text].filter(Boolean).join('\n')
  answer.scrollTop=0
  $('copy').disabled=false
  say('Answer ready.')
  answer.scrollIntoView({block:'nearest'})
})
$('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(copied);say('Copied.')}
  catch{say('Select the answer and press Ctrl+C.')}
}
notes.onkeydown=e=>{if(e.ctrlKey&&e.key==='Enter')$('ask').click()}
$('mode').value='multiple_choice'
update()
$('settings').onclick=()=>$('prefs').showModal()
$('back').onclick=()=>$('prefs').close()
$('forget').onclick=async()=>{await api.forget();$('prefs').close();say('Old personal key removed from this app.')}

if(api.updates){
  const showUpdate=s=>{
    const status={idle:'Checks automatically on startup and every six hours.',checking:'Checking for updates…',current:'Up to date.',unpublished:'No update feed published yet.',error:'Update could not be verified or downloaded. Try again later.',development:'Updates require the installed Windows app.',downloading:'Downloading update '+s.percent+'%',ready:'Version '+s.version+' is ready. Installs on exit.'}
    $('releaseState').textContent='Study Sidekick '+s.current+' · '+status[s.status]
    $('checkUpdate').disabled=['checking','downloading','ready'].includes(s.status)
    $('upgrade').hidden=s.status!=='ready'
    $('releaseMessage').textContent=status[s.status]
  }
  api.onUpdate(showUpdate)
  api.updates('status').then(showUpdate)
  $('checkUpdate').onclick=()=>api.updates('check').then(showUpdate)
  $('restartUpdate').onclick=()=>{
    if(busy)return say('Finish the current request before restarting.')
    if((notes.value.trim()||video.srcObject||copied)&&!confirm('Restart Sidekick? Screen sharing will stop and unsaved notes and answers will close.'))return
    api.updates('restart').then(showUpdate)
  }
}

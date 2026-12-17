'use strict'
;(()=>{
 const el=id=>document.getElementById(id)
 const notes=el('notes'),trigger=el('mode'),menu=el('modes'),title=el('modeTitle')
 const choices=[
  ['explain','Explain simply','M3 5h7l2 2 2-2h7v14h-7l-2 2-2-2H3zM12 7v14'],
  ['hints','Give hints','M9 18h6M10 22h4M9 15c0-3-4-3-4-7a7 7 0 0 1 14 0c0 4-4 4-4 7z'],
  ['steps','Step by step','M3 19h6v-5h6V9h6M14 3h7v7'],
  ['quiz','Practice questions','M7 4H4v18h16V4h-3M8 2h8v5H8zM9 13a3 3 0 1 1 5 2l-2 1M12 19h.1'],
  ['multiple_choice','Multiple choice','M9 5h12M9 12h12M9 19h12M3 5h1M2 12l1.5 1.5L6 10M3 19h1']
 ]
 function icon(path){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path')
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true')
  p.setAttribute('d',path);svg.append(p);return svg
 }
 const items=choices.map(([key,name,path],i)=>{
  const row=document.createElement('div')
  row.id='mode-'+key;row.setAttribute('role','option')
  row.append(icon(path),document.createTextNode(name),icon('M4 12l5 5L20 6'))
  row.addEventListener('click',()=>select(i))
  row.addEventListener('pointermove',()=>highlight(i,false))
  menu.append(row);return row
 })
 let active=0
 const current=()=>choices.findIndex(([v])=>v===trigger.value)
 function refresh(){
  const i=current()
  title.replaceChildren(icon(choices[i][2]),document.createTextNode(choices[i][1]))
  trigger.setAttribute('aria-label','Study mode, '+choices[i][1])
  items.forEach((row,j)=>row.setAttribute('aria-selected',String(i===j)))
 }
 function highlight(i,scroll=true){
  active=(i+items.length)%items.length
  items.forEach((row,j)=>row.classList.toggle('active',active===j))
  trigger.setAttribute('aria-activedescendant',items[active].id)
  if(scroll)items[active].scrollIntoView({block:'nearest'})
 }
 function close(){
  menu.hidden=true;trigger.setAttribute('aria-expanded','false');trigger.removeAttribute('aria-activedescendant')
 }
 function select(i){
  const old=trigger.value;trigger.value=choices[i][0];refresh();close();trigger.focus({preventScroll:true})
  if(old!==trigger.value)trigger.dispatchEvent(new Event('change',{bubbles:true}))
 }
 function place(){
  if(menu.hidden)return
  const r=trigger.getBoundingClientRect(),below=innerHeight-r.bottom-14,above=r.top-14
  const flip=below<224&&above>below
  Object.assign(menu.style,{left:r.left+'px',width:r.width+'px',top:flip?'auto':r.bottom+6+'px',bottom:flip?innerHeight-r.top+6+'px':'auto',maxHeight:Math.max(60,flip?above:below)+'px'})
 }
 function open(){
  trigger.scrollIntoView({block:'nearest'});menu.hidden=false
  trigger.setAttribute('aria-expanded','true');place();highlight(current())
 }
 trigger.onclick=()=>menu.hidden?open():close()
 trigger.onkeydown=e=>{
  const k=e.key
  if(k==='Tab'||k==='Escape'){close();return}
  if(!['ArrowDown','ArrowUp','Home','End','Enter',' '].includes(k))return
  e.preventDefault()
  if(k==='Enter'||k===' '){menu.hidden?open():select(active);return}
  if(menu.hidden)open()
  highlight(k==='Home'?0:k==='End'?items.length-1:active+(k==='ArrowDown'?1:-1))
 }
 document.addEventListener('pointerdown',e=>{if(!trigger.contains(e.target)&&!menu.contains(e.target))close()})
 window.addEventListener('blur',close)
 window.addEventListener('resize',place)
 document.querySelector('main').addEventListener('scroll',place)
 function count(){
  el('counter').textContent=notes.value.length.toLocaleString('en-US')+' / 6,000'
  el('clear').disabled=!notes.value
 }
 notes.addEventListener('input',count);count();refresh()
})()

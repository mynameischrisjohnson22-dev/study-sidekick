'use strict'
;(()=>{
 const key='sidekick.appearance'
 const root=document.documentElement
 let theme='dark'
 try{if(localStorage.getItem(key)==='light')theme='light'}catch{}
 root.dataset.theme=theme
 document.addEventListener('DOMContentLoaded',()=>{
  const buttons=[...document.querySelectorAll('[data-appearance]')]
  function apply(value){
   root.dataset.theme=value
   for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.appearance===value))
  }
  for(const button of buttons)button.addEventListener('click',()=>{
   const value=button.dataset.appearance
   apply(value)
   try{localStorage.setItem(key,value)}catch{document.getElementById('themeWarning').hidden=false}
  })
  apply(theme)
 })
})()

const fs=require('node:fs'),vm=require('node:vm'),test=require('node:test'),assert=require('node:assert/strict')
test('Light and dark persist, including fallback when storage is disabled',()=>{
 const page=fs.readFileSync('app/panel.html','utf8')
 assert(page.includes('panel.theme.js'))
 assert(require('./app/package.json').build.files.includes('panel.*'))
 let saved,blocked=false
 function open(){
  const buttons=['light','dark'].map(appearance=>({dataset:{appearance},setAttribute(k,v){this[k]=v},addEventListener(k,v){this[k]=v}}))
  const root={dataset:{}},warning={hidden:true}
  vm.runInNewContext(fs.readFileSync('app/panel.theme.js','utf8'),{document:{documentElement:root,addEventListener(k,fn){fn()},querySelectorAll(){return buttons},getElementById(){return warning}},localStorage:{getItem(){if(blocked)throw Error();return saved},setItem(k,v){if(blocked)throw Error();saved=v}}})
  return {buttons,root,warning}
 }
 let a=open();assert.equal(a.root.dataset.theme,'dark')
 a.buttons[0].click();assert.equal(a.root.dataset.theme,'light')
 a=open();assert.equal(a.root.dataset.theme,'light');assert.equal(a.buttons[0]['aria-pressed'],'true')
 a.buttons[1].click();assert.equal(open().root.dataset.theme,'dark')
 blocked=true;a=open();a.buttons[0].click();assert.equal(a.warning.hidden,false);assert.equal(a.root.dataset.theme,'light')
})

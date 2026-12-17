const fs=require('node:fs'),test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm')
test('Default mode, answer badge, copying, clearing and hints',async()=>{
 const html=fs.readFileSync('app/panel.html','utf8')
 assert.match(html,/id="mode" value="multiple_choice" role="combobox"/)
 const nodes={}
 function el(){return {value:'',textContent:'',classList:{toggle(){},add(){},remove(){}},addEventListener(k,f){this[k]=f},setAttribute(){},replaceChildren(){this.children=[]},append(x){this.children.push(x)},scrollIntoView(){},focus(){}}}
 const getElementById=id=>nodes[id]??=el()
 let response,copy
 vm.runInNewContext(fs.readFileSync('app/panel.js','utf8'),{window:{sidekick:{ask:async()=>response}},document:{getElementById,createElement:el,querySelector:el},navigator:{clipboard:{writeText:t=>copy=t}}})
 nodes.notes.value='Review question'
 assert.equal(nodes.mode.value,'multiple_choice')
 for(const label of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'){
  response=label
  await nodes.ask.onclick()
  assert.equal(nodes.answer.children.length,1)
  assert.equal(nodes.answer.children[0].textContent,label)
  await nodes.copy.onclick()
  assert.equal(copy,label)
 }
 for(const invalid of ['','1','B and C','Let us analyze the question','Answer: D. explanation']){
  response=invalid
  await nodes.ask.onclick()
  assert.equal(nodes.answer.textContent,'')
  assert(nodes.copy.disabled)
 }
 nodes.mode.value='hints';response='1. Hint'
 await nodes.ask.onclick()
 assert.equal(nodes.answer.children.length,1)
 assert.equal(nodes.answer.children[0].textContent,response)
})

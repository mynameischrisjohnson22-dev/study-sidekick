const fs=require('node:fs'),test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm')
test('Default mode, answer badge, copying, clearing and hints',async()=>{
 const html=fs.readFileSync('app/panel.html','utf8')
 assert.match(html,/value="multiple_choice" selected/)
 const nodes={}
 function el(){return {value:'',textContent:'',classList:{toggle(){},add(){},remove(){}},addEventListener(k,f){this[k]=f},setAttribute(){},replaceChildren(){this.children=[]},append(x){this.children.push(x)},scrollIntoView(){},focus(){}}}
 const getElementById=id=>nodes[id]??=el()
 let response,copy
 vm.runInNewContext(fs.readFileSync('app/panel.js','utf8'),{window:{sidekick:{ask:async()=>response}},document:{getElementById,createElement:el,querySelector:el},navigator:{clipboard:{writeText:t=>copy=t}}})
 nodes.notes.value='Review question'
 nodes.mode.value='multiple_choice'
 for(const label of [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ','1','10','42']){
  response='**Best supported choice: '+label+'** - Example'
  await nodes.ask.onclick()
  assert.equal(nodes.answer.children[0].textContent,label)
  await nodes.copy.onclick()
  assert.equal(copy,label+'\nExample')
 }
 response='The correct answer is **B. 4**.\n\n**Why:** 2 + 2 = 4.'
 await nodes.ask.onclick()
 assert.equal(nodes.answer.children[0].textContent,'B')
 nodes.notes.input()
 assert(nodes.copy.disabled)
 response={text:'Please supply labels.'}
 await nodes.ask.onclick()
 assert.equal(nodes.answer.children.length,1)
 nodes.mode.value='hints';response='1. Hint'
 await nodes.ask.onclick()
 assert.equal(nodes.answer.children.length,1)
 assert.equal(nodes.answer.children[0].textContent,response)
})

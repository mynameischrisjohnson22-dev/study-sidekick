const assert=require('node:assert/strict')
const create=require('./server.cjs')
process.env.ADMIN_TOKEN='a'.repeat(64)
process.env.ANALYTICS_KEY='b'.repeat(64)
let last,mode
async function send(_,opts){
 last=JSON.parse(opts.body)
 const text=mode==='multiple_choice'?JSON.stringify({label:'C'}):'Short study response.'
 return Response.json({output:[{content:[{text}]}]})
}
async function check(fast){
 const app=create({key:'mock',dbPath:':memory:',day:100,device:100,send,fast})
 await new Promise(r=>app.listen(0,'127.0.0.1',r))
 try{
  const base='http://127.0.0.1:'+app.address().port
  for(const [m,effort,tokens] of [['multiple_choice','none',96],['hints','none',220],['explain','none',420],['steps','low',800],['quiz','low',800]]){
   mode=m
   const res=await fetch(base+'/v1/ask',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({installation:crypto.randomUUID(),mode,content:'Choose an answer from A through D.'})})
   assert.equal(res.status,200)
   const out=await res.json()
   assert.equal(last.model,'gpt-5.4-mini')
   assert.equal(last.reasoning.effort,fast?effort:'low')
   assert.equal(last.max_output_tokens,fast?tokens:800)
   assert.equal(last.store,false)
   if(mode==='multiple_choice'){
    assert.deepEqual(out,{answer:'C',choiceLabel:'C'})
    assert(last.text.format.strict)
    assert(last.text.format.schema.properties.label.enum.includes(''))
   }else assert.equal(out.answer,'Short study response.')
  }
 }finally{await new Promise(r=>app.close(r))}
}
;(async()=>{await check(true);await check(false);console.log('PASS: fast profile and rollback for all five study modes, unchanged response schema')})().catch(e=>{console.error(e);process.exitCode=1})

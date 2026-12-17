const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {ask,origin}=require('./app/hosted.cjs'),create=require('./server.cjs')
test('Hosted request, privacy, guardrails and persistence',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sidekick-'))
 let calls=0
 const options={key:'server-only',dbPath:path.join(dir,'test.db'),day:2,device:1,send:async(url,o)=>{
  calls++
  const b=JSON.parse(o.body)
  assert.equal(o.headers.Authorization,'Bearer server-only');assert.equal(b.store,false);assert.equal(b.input,'study');assert.equal(b.installation,undefined)
  return Response.json({output:[{content:[{text:b.text?JSON.stringify({label:'Z',detail:'Example'}):'Answer'}]}]})
 }}
 let server,base
 async function start(){server=create(options);await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port}
 await start()
 t.after(()=>{server.close(()=>fs.rmSync(dir,{recursive:true,force:true}))})
 const post=(url,o)=>{assert.equal(url,'https://test.example/v1/ask');assert(!o.body.includes('server-only'));return fetch(base+'/v1/ask',o)}
 const run=(mode='explain')=>ask('https://test.example',dir,{content:'study',mode},post)
 assert.throws(()=>origin('http://test.example'))
 assert.equal((await fetch(base+'/health')).status,200)
 await assert.rejects(run('bad'));assert.equal(calls,0)
 assert.equal(await run(),'Answer')
 await new Promise(r=>server.close(r));await start()
 await assert.rejects(run(),/limit/)
 fs.unlinkSync(path.join(dir,'installation.txt'));assert.equal(await run('multiple_choice'),'Z. Example')
 fs.unlinkSync(path.join(dir,'installation.txt'));await assert.rejects(run(),/limit/);assert.equal(calls,2)
})

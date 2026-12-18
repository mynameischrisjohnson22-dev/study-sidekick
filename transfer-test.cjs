const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'live-'))
const settings={key:'test',dbPath:path.join(dir,'test.db')}
process.env.ADMIN_TOKEN=crypto.randomUUID()+crypto.randomUUID()
process.env.ANALYTICS_KEY=crypto.randomUUID()+crypto.randomUUID()
process.env.LIVE_DOWNLOADS_PER_DAY='3'
const local=fetch
let stream,count=0,server,url
global.fetch=async address=>{
 assert.equal(address,'https://github.com/mynameischrisjohnson22-dev/study-sidekick/releases/latest/download/Xeneran-Setup.exe')
 if(++count===3)return new Response('error',{status:502})
 return new Response(new ReadableStream({start(x){stream=x;x.enqueue(Buffer.from('abc'))}}),{headers:{'Content-Length':6}})
}
const start=async()=>{server=require('./server.cjs')(settings);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));url='http://127.0.0.1:'+server.address().port}
const stop=()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections()})
const headers={origin:'https://xeneran.com',authorization:'Bearer '+process.env.ADMIN_TOKEN}
const snapshot=async()=>{let r=await local(url+'/admin/live',{headers});assert.equal(r.headers.get('access-control-allow-origin'),headers.origin);return r.json()}
const get=(opts={})=>local(url+'/download/windows',{redirect:'manual',...opts})
;(async()=>{
try{
 await start()
 assert.equal((await local(url+'/admin/live')).status,401)
 assert.equal((await local(url+'/admin/live',{method:'OPTIONS',headers:{origin:headers.origin}})).status,204)
 assert.equal((await get({method:'HEAD'})).status,302)
 assert.equal((await get({headers:{Range:'bytes=2-'}})).status,302)
 let file=await get(),d=await snapshot()
 assert.equal(d.done,0);assert.equal(d.active[0].sent,3)
 stream.enqueue(Buffer.from('def'));stream.close()
 assert.equal(await file.text(),'abcdef')
 d=await snapshot();assert.equal(d.done,1);assert(d.recent[0].ended>=d.recent[0].started)
 let ac=new AbortController();file=await get({signal:ac.signal});ac.abort()
 for(let j=0;j<40&&(await snapshot()).active.length;j++)await new Promise(r=>setTimeout(r,25))
 d=await snapshot();assert.equal(d.done,1);assert.equal(d.recent[0].status,'interrupted')
 assert.equal((await get()).status,302)
 assert.equal((await get()).status,302)
 assert.equal(count,3)
 await stop();await start();d=await snapshot();assert.equal(d.done,1);assert.equal(d.used,3)
 assert.equal((await get()).status,302)
 console.log('PASS: authenticated live tracking, bytes, timestamps, completion, cancellation, fallback, cap and restart')
}finally{await stop();fs.rmSync(dir,{recursive:true,force:true})}
})()

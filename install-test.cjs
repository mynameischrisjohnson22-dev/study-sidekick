const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
process.env.ADMIN_TOKEN='a'.repeat(64);process.env.ANALYTICS_KEY='b'.repeat(64);process.env.LIVE_DOWNLOADS_PER_DAY='0'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'xeneran-install-'))
let server,base
const start=async()=>{server=require('./server.cjs')({key:'test',dbPath:path.join(dir,'test.db')});await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port}
const stop=async()=>{if(server?.listening)await new Promise(r=>{server.close(r);server.closeAllConnections()})}
const snapshot=async()=>(await (await fetch(base+'/admin/live',{headers:{Authorization:'Bearer '+process.env.ADMIN_TOKEN}})).json()).installs
const publicCount=async()=>{
 const response=await fetch(base+'/v1/download-count',{headers:{origin:'https://xeneran.com'}})
 assert.equal(response.status,200);assert.equal(response.headers.get('access-control-allow-origin'),'*')
 const data=await response.json();assert.deepEqual(Object.keys(data),['total']);return data.total
}
const post=(data,headers={})=>fetch(base+'/v1/install',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(data)})
;(async()=>{try{
 await start()
 assert.equal((await snapshot()).total,0)
 assert.equal(await publicCount(),0)
 assert.equal((await fetch(base+'/download/windows',{redirect:'manual'})).status,302)
 assert.equal((await snapshot()).total,0)
 assert.equal(await publicCount(),0)
 const event={id:crypto.randomUUID(),version:'1.2.4',phase:'start'}
 assert.equal((await post({...event,phase:'complete'})).status,409)
 assert.equal((await post(event,{origin:'https://xeneran.com'})).status,403)
 assert.equal((await post({...event,id:'bad'})).status,400)
 assert.equal((await post(event)).status,200)
 assert.equal((await post(event)).status,200)
 assert.deepEqual(await snapshot(),{total:1,today:1,week:1,month:1,completed:0})
 assert.equal(await publicCount(),1)
 assert.equal((await post({...event,phase:'complete'})).status,200)
 assert.equal((await post({...event,phase:'complete'})).status,200)
 assert.equal((await snapshot()).completed,1)
 assert.equal(await publicCount(),1)
 assert.equal((await fetch(base+'/admin/live')).status,401)
 await stop();await start()
 assert.deepEqual(await snapshot(),{total:1,today:1,week:1,month:1,completed:1})
 assert.equal(await publicCount(),1)
 assert.equal((await post(event)).status,200)
 assert.equal((await snapshot()).total,1)
 console.log('PASS: installs independent of download requests, validation, deduplication, completion, persistence and auth')
}finally{await stop();fs.rmSync(dir,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1})

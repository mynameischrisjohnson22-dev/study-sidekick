const assert=require('node:assert/strict')
process.env.ADMIN_TOKEN='a'.repeat(64);process.env.ANALYTICS_KEY='b'.repeat(64)
const request=fetch
global.fetch=async()=>Response.json([{assets:[{name:'Xeneran-Setup.exe',id:1,download_count:42}]}])
const fs=require('node:fs'),path=require('node:path')
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'xa-'))
const config={key:'demo',dbPath:path.join(dir,'test.db'),send:async(_,opts)=>JSON.parse(opts.body).input==='fault'?new Response('',{status:500}):Response.json({output:[{content:[{text:'ok'}]}]})}
const srv=require('./server.cjs')(config)
srv.listen(0,'127.0.0.1',async()=>{
try{
const base='http://127.0.0.1:'+srv.address().port
const call=(p,data,auth=true)=>request(base+p,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:auth?'Bearer '+process.env.ADMIN_TOKEN:''},body:JSON.stringify(data)})
let report='/admin/report?days=7',body={installation:crypto.randomUUID(),content:'private test',mode:'steps'}
assert.equal((await call(report,undefined,false)).status,401)
for(let x of [body,body,{...body,installation:crypto.randomUUID()}])assert.equal((await call('/v1/ask',x)).status,200)
assert.equal((await call('/v1/ask',{...body,content:'fault'})).status,502)
assert.equal((await call('/v1/ask',{...body,content:''})).status,400)
assert.equal((await call('/admin/limits',{day:101,device:1})).status,400)
assert.equal((await call('/admin/limits',{day:0,device:1})).status,200)
assert.equal((await call('/v1/ask',body)).status,429)
let r=await (await call(report)).json()
assert.deepEqual(r.summary,{active:2,ok:3,blocked:1,failed:1});assert.equal(r.gh.total,42)
assert(!JSON.stringify(r).includes('private test'))
assert(r.start&&r.gh.asOf)
assert(!JSON.stringify(r).includes(body.installation))
await new Promise(resolve=>srv.close(resolve))
const second=require('./server.cjs')(config)
await new Promise(resolve=>second.listen(0,'127.0.0.1',resolve))
try{
const x=await request('http://127.0.0.1:'+second.address().port+'/admin/report?days=90',{headers:{Authorization:'Bearer '+process.env.ADMIN_TOKEN}})
const persisted=await x.json()
assert.deepEqual(persisted.summary,r.summary)
assert.equal(persisted.limits.day,0)
console.log('PASS: auth, distinct IDs, responses, failures, quota, GitHub mock and SQLite restart')
}finally{await new Promise(resolve=>second.close(resolve))}
}finally{if(srv.listening)srv.close();fs.rmSync(dir,{recursive:true,force:true})}
})

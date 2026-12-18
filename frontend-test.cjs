const assert=require('node:assert/strict')
const fs=require('node:fs')
const html=fs.readFileSync('public/admin/index.html','utf8')
assert(html.includes('https://study-sidekick-production.up.railway.app/admin/'))
assert(fs.readFileSync('public/index.html','utf8').includes('href="/admin/"'))
new Function(html.split('<script>')[1].split('</script>')[0])
process.env.ADMIN_TOKEN=crypto.randomUUID()+crypto.randomUUID()
process.env.ANALYTICS_KEY=crypto.randomUUID()+crypto.randomUUID()
const client=fetch
global.fetch=async()=>Response.json([{assets:[{id:12,name:'Xeneran-Setup.exe',download_count:3}]}])
const app=require('./server.cjs')({key:'mock',dbPath:':memory:'})
app.listen(0,'127.0.0.1',async()=>{
 try{
 const base='http://127.0.0.1:'+app.address().port+'/admin/'
 for(const origin of ['https://xeneran.com','https://www.xeneran.com','https://study-sidekick-production.up.railway.app']){
 for(const [url,method] of [['report?days=30','GET'],['limits','POST']]){
 const pre=await client(base+url,{method:'OPTIONS',headers:{origin,'Access-Control-Request-Method':method,'Access-Control-Request-Headers':'authorization,content-type'}})
 assert.equal(pre.status,204)
 assert.equal(pre.headers.get('access-control-allow-origin'),origin)
 assert.equal(pre.headers.get('access-control-allow-methods'),method)
 const opts={method,headers:{origin,'Content-Type':'application/json'},body:method==='POST'?JSON.stringify({day:75,device:3}):undefined}
 assert.equal((await client(base+url,opts)).status,401)
 opts.headers.Authorization='Bearer '+process.env.ADMIN_TOKEN
 assert.equal((await client(base+url,opts)).status,200)
 opts.headers.origin='https://xeneran.com.invalid'
 assert.equal((await client(base+url,opts)).status,403)
 }}
 console.log('PASS: frontend links, script syntax, origin checks, authentication, reports and controls')
 }finally{app.close()}
})

const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const html=fs.readFileSync('public/index.html','utf8')
const positions=[...html.matchAll(/data-download-position="(\w+)"/g)].map(x=>x[1])
assert.deepEqual(positions,['header','main','bottom'])
const origin='https://xeneran.com',handlers={},sent=[]
vm.runInNewContext(html.split('<script id="web-click-tracking">')[1].split('</script>')[0],{crypto,location:{origin},document:{addEventListener:(k,v)=>handlers[k]=v},fetch:async(url,opts)=>sent.push([new URL(url).pathname,opts])})
for(const position of positions) handlers.click({isTrusted:true,type:'click',button:0,target:{closest:()=>({dataset:{downloadPosition:position}})}})
assert.equal(sent.length,3)
process.env.ADMIN_TOKEN=crypto.randomUUID()+crypto.randomUUID()
process.env.ANALYTICS_KEY=crypto.randomUUID()+crypto.randomUUID()
process.env.LIVE_DOWNLOADS_PER_DAY='0'
const server=require('./server.cjs')({key:'test',dbPath:':memory:'})
server.listen(0,'127.0.0.1',async()=>{
try{
 const base='http://127.0.0.1:'+server.address().port
 for(const [path,opts] of [...sent,sent[0]])assert.equal((await fetch(base+path,{...opts,headers:{origin}})).status,200)
 assert.equal((await fetch(base+sent[0][0],{method:'POST',headers:{origin:'https://github.com'}})).status,403)
 assert.equal((await fetch(base+'/download/windows',{redirect:'manual'})).status,302)
 const report=await (await fetch(base+'/admin/live',{headers:{origin,authorization:'Bearer '+process.env.ADMIN_TOKEN}})).json()
 assert.equal(report.website.total,3);assert.equal(report.website.recent.length,3)
 for(const key of positions)assert.equal(report.website[key],1)
 assert.equal(report.done,0)
 console.log('PASS: 3 website positions, retry deduplication, origin checks and independent click tracking with streaming off')
}finally{server.close()}
})

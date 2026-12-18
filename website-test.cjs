const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const html=fs.readFileSync('public/index.html','utf8')
const positions=[...html.matchAll(/data-download-position="(\w+)"/g)].map(x=>x[1])
assert.deepEqual(positions,['header','main','bottom','bottom'])
const counterScript=html.split('<script id="public-download-counter">')[1].split('</script>')[0]
assert(html.includes('have downloaded.')&&html.includes('Join our other happy users.'))
assert(!html.includes('Three steps to understanding.'))
async function testCounter(){
 const number={textContent:'—'},note={textContent:''}
 let poll,total=6,fail=false
 vm.runInNewContext(counterScript,{Intl,AbortSignal,matchMedia:()=>({matches:true}),document:{hidden:false,getElementById:id=>id==='publicDownloadCount'?number:note,addEventListener(){}},setInterval:fn=>poll=fn,fetch:async url=>{
  assert(url.endsWith('/v1/download-count'))
  return {ok:!fail,json:async()=>({total})}
 }})
 await new Promise(setImmediate)
 assert.equal(number.textContent,'6')
 total=7;await poll();assert.equal(number.textContent,'7')
 fail=true;await poll();assert.equal(number.textContent,'7');assert(note.textContent.includes('last available'))
}
const origin='https://xeneran.com',handlers={},sent=[]
vm.runInNewContext(html.split('<script id="web-click-tracking">')[1].split('</script>')[0],{crypto,location:{origin},document:{addEventListener:(k,v)=>handlers[k]=v},fetch:async(url,opts)=>sent.push([new URL(url).pathname,opts])})
for(const position of positions) handlers.click({isTrusted:true,type:'click',button:0,target:{closest:()=>({dataset:{downloadPosition:position}})}})
assert.equal(sent.length,4)
process.env.ADMIN_TOKEN=crypto.randomUUID()+crypto.randomUUID()
process.env.ANALYTICS_KEY=crypto.randomUUID()+crypto.randomUUID()
process.env.LIVE_DOWNLOADS_PER_DAY='0'
const server=require('./server.cjs')({key:'test',dbPath:':memory:'})
server.listen(0,'127.0.0.1',async()=>{
try{
 await testCounter()
 const base='http://127.0.0.1:'+server.address().port
 for(const [path,opts] of [...sent,sent[0]])assert.equal((await fetch(base+path,{...opts,headers:{origin}})).status,200)
 assert.equal((await fetch(base+sent[0][0],{method:'POST',headers:{origin:'https://github.com'}})).status,403)
 assert.equal((await fetch(base+'/download/windows',{redirect:'manual'})).status,302)
 const report=await (await fetch(base+'/admin/live',{headers:{origin,authorization:'Bearer '+process.env.ADMIN_TOKEN}})).json()
 assert.equal(report.website.total,4);assert.equal(report.website.recent.length,4)
 for(const key of new Set(positions))assert.equal(report.website[key],positions.filter(p=>p===key).length)
 assert.equal(report.done,0)
 console.log('PASS: 4 website buttons, retry deduplication, origin checks and independent click tracking with streaming off')
}finally{server.close()}
})

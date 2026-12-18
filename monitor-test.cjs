const assert=require('node:assert/strict')
const token=process.env.ADMIN_TOKEN=crypto.randomUUID()+crypto.randomUUID()
process.env.ANALYTICS_KEY=crypto.randomUUID()+crypto.randomUUID()
const secret=process.env.PADDLE_WEBHOOK_SECRET=crypto.randomUUID()
const server=require('./server.cjs')({key:'mock',send:async()=>Response.json({output:[{content:[{text:'ok'}]}]}),dbPath:':memory:'})
server.listen(0,'127.0.0.1',async()=>{
 try{
 const url='http://127.0.0.1:'+server.address().port
 const auth={Authorization:'Bearer '+token,Origin:'https://xeneran.com'}
 async function request(path,data,headers={},status=200){
 const res=await fetch(url+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(data)})
 assert.equal(res.status,status,path)
 return res.json()
 }
 const page={lead:'Hi',accent:'There',description:'Test',title:'Hello',subtitle:'World',banner:'Welcome!',video:'https://example.com/file.mp4'}
 await request('/admin/site',page,{},401)
 await request('/admin/site',{...page,video:'javascript:alert(1)'},auth,400)
 await request('/admin/site',page,auth)
 assert.deepEqual(await request('/v1/site'),page)
 await request('/admin/notice',{message:'Hello ✦',hours:1},auth)
 const p={id:crypto.randomUUID(),zone:'America/New_York'}
 for(let i=0;i<2;i++)assert.equal((await request('/v1/presence',p)).notice.message,'Hello ✦')
 const sub={event_type:'subscription.activated',event_id:'evt_test'}
 const ts=Math.floor(Date.now()/1000)
 const sig=require('crypto').createHmac('sha256',secret).update(ts+':'+JSON.stringify(sub)).digest('hex')
 await request('/hooks/paddle',sub,{},401)
 for(let i=0;i<2;i++)await request('/hooks/paddle',sub,{'Paddle-Signature':'ts='+ts+';h1='+sig})
 const live=async()=>(await request('/admin/live',undefined,auth)).monitor
 await request('/v1/ask',{installation:p.id,mode:'steps',content:'test'})
 const click=url+'/website-click/main/'+crypto.randomUUID()+'?zone=America%2FNew_York'
 assert.equal((await fetch(click,{method:'POST',headers:{Origin:auth.Origin}})).status,200)
 const m=await live()
 assert.equal(m.modes[0].m,'steps');assert.equal(m.modes[0].n,1)
 assert.equal(m.feed.find(e=>e.kind==='click').x,m.pins[0][0])
 assert.equal(m.online,1);assert.equal(m.pins.length,1)
 for(const kind of ['subscription','first'])assert.equal(m.feed.filter(e=>e.kind===kind).length,1)
 await request('/v1/presence',{...p,leave:true})
 assert.equal((await live()).online,0)
 await request('/admin/notice',{message:'',hours:1},auth)
 assert.equal((await request('/v1/bulletin')).notice,null)
 console.log('PASS: site publishing, authentication, notices, presence, pins, signed subscription events and deduplication')
 }finally{server.close()}
})

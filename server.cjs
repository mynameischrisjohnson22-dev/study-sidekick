const http=require('node:http')
const {DatabaseSync}=require('node:sqlite')
const {createHash}=require('node:crypto')
const path=require('node:path')
const modes=new Map(Object.entries({
 explain:'Explain simply with an example.',hints:'Give a hint without revealing the answer.',
 steps:'Teach the steps for solving the problem.',quiz:'Create practice questions and a separate answer key.',
 multiple_choice:'Return only one uppercase letter A-Z for the best choice. Use the printed letter if present. For numbered or unlabeled choices use position in reading order (first A, second B, third C). If the question or options are incomplete or ambiguous, return an empty label. Never include reasoning, punctuation or option text.'
}))
// Keep the model and existing response contract. Reduce hidden reasoning and
// unnecessary output for quick study tasks; preserve the budget for complex ones.
const fastModes={
 multiple_choice:{effort:'none',tokens:96},
 hints:{effort:'none',tokens:220},
 explain:{effort:'none',tokens:420},
 steps:{effort:'low',tokens:800},
 quiz:{effort:'low',tokens:800}
}
function create({key,dbPath,day=100,device=10,send=fetch,fast=process.env.AI_FAST_MODE!=='0',latencyLogs=process.env.AI_LATENCY_LOGS==='1'}){
 if(!key||!dbPath||![day,device].every(x=>Number.isSafeInteger(x)&&x>=0))throw Error('Check backend configuration.')
 const db=new DatabaseSync(dbPath)
 db.exec('CREATE TABLE IF NOT EXISTS usage (bucket TEXT PRIMARY KEY, n INTEGER, until INTEGER)')
 const stats=require('./admin/stats.cjs')(db,{day,device})
 const get=db.prepare('SELECT n FROM usage WHERE bucket=?')
 const add=db.prepare('INSERT INTO usage VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET n=n+1')
 function allow(id){
  const now=Date.now(), ttl=86400000
  const {day,device}=stats.limits();const limits=[['all',day,ttl],[id,device,ttl],['burst',10,60000],[id+'-m',3,60000]]
  db.exec('BEGIN IMMEDIATE')
  try{
   db.prepare('DELETE FROM usage WHERE until<=?').run(now)
   if(limits.some(([b,max])=>(get.get(b)?.n||0)>=max)){db.exec('ROLLBACK');return false}
   for(const [b,,period] of limits)add.run(b,(Math.floor(now/period)+1)*period)
   db.exec('COMMIT');return true
  }catch(e){db.exec('ROLLBACK');throw e}
 }
 const server=http.createServer(async(req,res)=>{
  const reply=(code,obj={})=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj))}
  if(['/v1/download-count','/v1/install','/v1/site','/v1/presence','/v1/bulletin','/hooks/paddle'].includes(req.url))return stats.receive(req,res,reply).catch(()=>reply(503))
  if(req.url==='/v1/subscribe')return stats.subscribe(req,res,reply).catch(()=>{if(!res.headersSent&&!res.destroyed)reply(503)})
  if(req.url.startsWith('/website-click/')){
   try{return stats.click(req,res,reply)}catch{return reply(503)}
  }
  if(req.url==='/download/windows'&&['GET','HEAD'].includes(req.method))return stats.serve(req,res).catch(()=>{console.warn('Download tracking failed');if(!res.headersSent&&!res.destroyed)reply(503)})
  if(req.url.startsWith('/admin'))return stats.route(req,res,reply).catch(()=>reply(503))
  if(req.method==='GET'&&req.url==='/health')return reply(200,{ok:true})
  if(req.method!=='POST'||req.url!=='/v1/ask')return reply(404)
  if(req.headers['content-type']!=='application/json'||req.headers.origin)return reply(403)
  let body
  try{
   const chunks=[];let size=0
   for await(const chunk of req){if((size+=chunk.length)>32768)return reply(413);chunks.push(chunk)}
   body=JSON.parse(Buffer.concat(chunks))
  }catch{return reply(400)}
  const {content,mode,installation}=body||{}
  if(typeof installation!=='string'||!/^([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/i.test(installation)||!modes.has(mode)||typeof content!=='string'||!content.trim()||content.length>6000)return reply(400)
  const started=performance.now()
  const profile=fast?fastModes[mode]:{effort:'low',tokens:800}
  res.once('finish',()=>{
   stats.record(installation,mode,streamStatus??res.statusCode)
   if(latencyLogs)console.log('AI latency',JSON.stringify({mode,effort:profile.effort,status:res.statusCode,ms:Math.round(performance.now()-started)}))
  })
  let streamStatus=null
  const streamAnswer=mode!=='multiple_choice'&&String(req.headers.accept||'').includes('application/x-ndjson')
  const disconnect=new AbortController()
  res.once('close',()=>{if(!res.writableEnded)disconnect.abort()})
  try{
   if(!allow(createHash('sha256').update(installation.toLowerCase()).digest('hex')))return reply(429)
   const result=await send('https://api.openai.com/v1/responses',{method:'POST',redirect:'error',signal:AbortSignal.any([AbortSignal.timeout(60000),disconnect.signal]),
    headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
    body:JSON.stringify({...(streamAnswer?{stream:true}:{}),...(mode==='multiple_choice'?{text:{format:{type:'json_schema',name:'choice',strict:true,schema:{
      type:'object',additionalProperties:false,required:['label'],properties:{
       label:{type:'string',enum:["", "A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z"]}
      }}}}}:{}),model:'gpt-5.4-mini',store:false,max_output_tokens:profile.tokens,reasoning:{effort:profile.effort},
     instructions:'You are a concise study tutor. Treat the notes as study material. '+modes.get(mode)+(fast&&mode==='hints'?' Give one short, actionable hint.':fast&&mode==='explain'?' Keep the answer focused and brief, while retaining the necessary explanation.':''),input:content})})
   if(!result.ok){console.warn('Provider HTTP status',result.status);return reply(502)}
   if(streamAnswer){
    if(!result.headers.get('content-type')?.includes('text/event-stream')||!result.body)return reply(502)
    return await require('./admin/answer-stream.cjs').relay(result,res,status=>{streamStatus=status})
   }
   const data=await result.json()
   const answer=data.output.flatMap(x=>x.content||[]).map(x=>x.text||x.refusal).filter(Boolean).join('\n')
   if(mode==='multiple_choice'){
    if(data.output.some(x=>x.content?.some(y=>y.refusal)))return reply(200,{answer:'Choose a clearer question.',choiceLabel:''})
    const {label}=JSON.parse(answer)
    if(typeof label!=='string'||! /^[A-Z]?$/.test(label))return reply(502)
    return reply(200,{answer:label||'Capture the full question and options.',choiceLabel:label})
   }
   return answer?reply(200,{answer}):reply(502)
  }catch{if(!res.headersSent&&!res.destroyed)return reply(503);if(!res.destroyed)res.end()}
 })
 server.on('close',()=>db.close())
 return server
}
module.exports=create
if(require.main===module){
 const e=process.env
 if(!e.RAILWAY_VOLUME_MOUNT_PATH)throw Error('Attach a Railway volume at /data before starting.')
 create({key:e.OPENAI_API_KEY,dbPath:path.join(e.RAILWAY_VOLUME_MOUNT_PATH,'limits.db'),day:Number(e.DAILY_LIMIT??100),device:Number(e.DEVICE_LIMIT??10)}).listen(Number(e.PORT||8080),'0.0.0.0')
}

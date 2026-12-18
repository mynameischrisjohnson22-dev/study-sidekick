const {createHmac,timingSafeEqual,randomUUID}=require('node:crypto')
const zones=require('./zones.json')
module.exports=(db,enabled,key)=>{
 const secret=process.env.PADDLE_WEBHOOK_SECRET
 const tag=value=>createHmac('sha256',key).update(value).digest('hex')
 const online=new Map()
 db.exec("CREATE TABLE IF NOT EXISTS install_attempts(id TEXT PRIMARY KEY, version TEXT NOT NULL, day TEXT NOT NULL, completed INTEGER NOT NULL DEFAULT 0); CREATE INDEX IF NOT EXISTS install_attempts_day ON install_attempts(day)")
 const installSummary=()=>db.prepare("SELECT count(*) total,coalesce(sum(day=date('now')),0) today,coalesce(sum(day>=date('now','-6 days')),0) week,coalesce(sum(day>=date('now','start of month')),0) month,coalesce(sum(completed),0) completed FROM install_attempts").get()
 
 db.exec(`CREATE TABLE IF NOT EXISTS monitor_event(id INTEGER PRIMARY KEY AUTOINCREMENT,ts INTEGER,kind TEXT,detail TEXT,x INTEGER,y INTEGER);
 CREATE TABLE IF NOT EXISTS monitor_seen(k TEXT PRIMARY KEY,ts INTEGER);
 CREATE TABLE IF NOT EXISTS bulletin(k INTEGER PRIMARY KEY,id TEXT,message TEXT,expires INTEGER);`)
 db.exec('CREATE TABLE IF NOT EXISTS homepage(k INTEGER PRIMARY KEY,json TEXT)')
 const site=()=>JSON.parse(db.prepare('SELECT json FROM homepage WHERE k=1').get()?.json||'{}')
 const seen=db.prepare('INSERT OR IGNORE INTO monitor_seen VALUES(?,?)')
 const recent=db.prepare('SELECT * FROM monitor_event ORDER BY id DESC LIMIT 60')
 const note=db.prepare('SELECT id,message,expires FROM bulletin WHERE expires>?')
 let cleanup=0,second=0,hits=0
 function sweep(t){
  if(t<cleanup)return
  cleanup=t+60000
  db.prepare('DELETE FROM monitor_seen WHERE ts<?').run(t-90*86400000)
  db.prepare('DELETE FROM monitor_event WHERE id <= (SELECT max(id)-5000 FROM monitor_event) OR ts<?').run(t-7*86400000)
  db.prepare('DELETE FROM bulletin WHERE expires<=?').run(t)
 }
 function emit(kind,detail='',zone=''){
  if(!enabled)return
  const now=Date.now()
  try{
   sweep(now)
   const [x,y]=Object.hasOwn(zones,zone)?zones[zone]:[null,null]
   db.prepare('INSERT INTO monitor_event(ts,kind,detail,x,y) VALUES(?,?,?,?,?)').run(now,kind,detail,x,y)
  }catch{console.warn('Monitor event unavailable')}
 }
 function snapshot(){
  const t=Date.now()
  sweep(t)
  const pins=[]
  for(const [k,v] of online){if(t-v.at>=75000)online.delete(k);else if(v.xy&&pins.length<300)pins.push(v.xy)}
  return {site:site(),time:t,online:online.size,pins,feed:recent.all(),notice:note.get(t)||null,paddle:!!secret,
   modes:db.prepare("SELECT m,sum(n) n FROM xa WHERE d=date('now') AND s=200 GROUP BY m ORDER BY n DESC").all()}
 }
 async function receive(req,res,reply){
  if(!enabled)return reply(404)
  const now=Date.now()
  if(req.url==='/v1/download-count'){
   if(req.method!=='GET')return reply(405)
   res.setHeader('Access-Control-Allow-Origin','*')
   return reply(200,{total:db.prepare('SELECT count(*) n FROM install_attempts').get().n})
  }
  if(req.url==='/v1/site'&&req.method==='GET'){
   res.setHeader('Access-Control-Allow-Origin','*')
   return reply(200,site())
  }
  if(req.url==='/v1/bulletin'&&req.method==='GET')return reply(200,{notice:note.get(now)||null})
  if(req.method!=='POST'||req.headers.origin)return reply(403)
  const paddle=req.url==='/hooks/paddle'
  if(paddle&&!secret)return reply(404)
  if(!paddle){
   if(now-second>=1000){second=now;hits=0}
   if(++hits>150)return reply(429)
  }
  const chunks=[];let size=0
  for await(const c of req){if((size+=c.length)>(paddle?262144:512))return reply(413);chunks.push(c)}
  const raw=Buffer.concat(chunks)
  if(paddle){
   const parts=(req.headers['paddle-signature']||'').split(';').map(x=>x.trim())
   const ts=parts.find(x=>/^ts=\d+$/.test(x))?.slice(3)
   if(!ts||Math.abs(now/1000-Number(ts))>30)return reply(401)
   const h=createHmac('sha256',secret).update(ts+':').update(raw).digest()
   if(!parts.some(s=>/^h1=[a-f0-9]{64}$/i.test(s)&&timingSafeEqual(h,Buffer.from(s.slice(3),'hex'))))return reply(401)
  }
  let body;try{body=JSON.parse(raw)}catch{return reply(400)}
  if(req.url==='/v1/install'){
   if(req.headers['content-type']!=='application/json')return reply(415)
   if(typeof body?.id!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(body.id)||typeof body.version!=='string'||!/^[0-9]{1,6}\.[0-9]{1,6}\.[0-9]{1,6}$/.test(body.version)||!['start','complete'].includes(body.phase))return reply(400)
   const id=body.id.toLowerCase()
   if(body.phase==='start'){
    if(db.prepare("INSERT OR IGNORE INTO install_attempts(id,version,day) VALUES(?,?,date('now'))").run(id,body.version).changes)emit('install',body.version)
   }else{
    if(!db.prepare("SELECT 1 ok FROM install_attempts WHERE id=? AND version=?").get(id,body.version))return reply(409)
    if(db.prepare("UPDATE install_attempts SET completed=1 WHERE id=? AND version=? AND completed=0").run(id,body.version).changes)emit('installed',body.version)
   }
   return reply(200,{ok:true})
  }
  if(paddle){
   if(!['subscription.created','subscription.activated','subscription.canceled','subscription.paused','subscription.resumed'].includes(body?.event_type))return reply(200)
   if(typeof body.event_id!=='string'||!body.event_id)return reply(400)
   if(seen.run(tag('p:'+body.event_id),now).changes)emit('subscription',body.event_type.split('.')[1])
   return reply(200)
  }
  if(typeof body?.id!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(body.id))return reply(400)
  const id=tag('app:'+body.id.toLowerCase()),zone=typeof body.zone==='string'?body.zone:''
  if(body.leave){online.delete(id);return reply(200)}
  if(!online.has(id)&&online.size>=20000)return reply(429)
  sweep(now)
  online.set(id,{at:now,xy:Object.hasOwn(zones,zone)?zones[zone]:null})
  if(seen.run(id,now).changes)emit('first','',zone)
  return reply(200,{notice:note.get(now)||null})
 }
 async function publish(req,reply){
  req.setEncoding('utf8');let s='';for await(const c of req){s+=c;if(s.length>4096)return reply(413)}
  let b;try{b=JSON.parse(s)}catch{return reply(400)}
  if(req.url==='/admin/site'){
   const out={}
   for(const [k,max] of Object.entries({lead:48,accent:48,description:300,title:80,subtitle:200,video:1000,banner:180})){
    if(typeof b?.[k]!=='string'||b[k].length>max)return reply(400)
    out[k]=b[k].trim()
   }
   if(out.video){
    let u;try{u=new URL(out.video)}catch{return reply(400)}
    if(u.protocol!=='https:'||u.username||u.password||!u.pathname.toLowerCase().endsWith('.mp4'))return reply(400)
   }
   db.prepare('INSERT OR REPLACE INTO homepage VALUES(1,?)').run(JSON.stringify(out))
   return reply(200,{ok:true})
  }
  if(typeof b?.message!=='string'||b.message.length>220||![1,24,72].includes(b.hours))return reply(400)
  if(b.message.trim())db.prepare('INSERT OR REPLACE INTO bulletin VALUES(1,?,?,?)').run(randomUUID(),b.message.trim(),Date.now()+b.hours*3600000)
  else db.exec('DELETE FROM bulletin')
  emit('notice',b.message.trim()?'published':'withdrawn')
  return reply(200,{ok:true})
 }
 return {emit,snapshot,receive,publish,installSummary}
}

const {createHmac,timingSafeEqual}=require('node:crypto')
const html=require('node:fs').readFileSync(__dirname+'/index.html')
module.exports=(db,defaults)=>{
 const token=process.env.ADMIN_TOKEN||'',salt=process.env.ANALYTICS_KEY||''
 const enabled=token.length>=40&&salt.length>=40&&token!==salt
 db.exec(`CREATE TABLE IF NOT EXISTS xa(d TEXT,i TEXT,m TEXT,s INTEGER,n INTEGER,PRIMARY KEY(d,i,m,s));
 CREATE TABLE IF NOT EXISTS xl(k INTEGER PRIMARY KEY,day INTEGER,device INTEGER);
 CREATE TABLE IF NOT EXISTS xd(id INTEGER PRIMARY KEY,n INTEGER,name TEXT);`)
 const monitor=require('./monitor.cjs')(db,enabled,salt)
 const web=require("./clicks.cjs")(db,enabled,monitor.emit)
 const downloads=require("./transfers.cjs")(db,enabled,fetch,monitor.emit)
 const subscribers=require('./subscribers.cjs')(db,enabled)
 const limits=()=>{const x=db.prepare('SELECT day,device FROM xl WHERE k=1').get()||defaults;return {day:Math.min(x.day,defaults.day),device:Math.min(x.device,defaults.device)}}
 db.exec("CREATE TABLE IF NOT EXISTS xmeta(k TEXT PRIMARY KEY,v TEXT)")
 const meta=k=>db.prepare("SELECT v FROM xmeta WHERE k=?").get(k)?.v
 if(enabled)db.prepare("INSERT OR IGNORE INTO xmeta VALUES('start',?)").run(new Date().toISOString())
 let last=0,err=false,cleanup='',pending,missed=0
 db.exec("DELETE FROM xa WHERE d<date('now','-89 days')")
 async function sync(){
 if(Date.now()-last>300000){
 last=Date.now()
 try{
 let rows=[],more=true
 for(let p=1;more&&p<=10;p++){
 let r=await fetch('https://api.github.com/repos/mynameischrisjohnson22-dev/study-sidekick/releases?per_page=100&page='+p,{signal:AbortSignal.timeout(5000)})
 if(!r.ok)throw Error()
 let data=await r.json()
 for(let v of data)for(let a of v.assets)if(/^(Xeneran)-Setup\.exe$/i.test(a.name))rows.push([a.id,a.download_count,a.name])
 more=data.length===100
 }
 if(!rows.length||more)throw Error()
 db.exec('BEGIN IMMEDIATE')
 try{
 db.exec("DELETE FROM xd")
 for(let row of rows)db.prepare('INSERT OR REPLACE INTO xd VALUES(?,?,?)').run(...row)
 db.prepare("INSERT OR REPLACE INTO xmeta VALUES('sync',?)").run(new Date().toISOString())
 db.exec('COMMIT')
 }catch(e){db.exec('ROLLBACK');throw e}
 err=false
 }catch{err=true}
 }
 return {total:db.prepare("SELECT sum(n) n FROM xd WHERE lower(name)='xeneran-setup.exe'").get().n,stale:err,asOf:meta("sync")}
 }
 return {subscribe:subscribers.receive,receive:monitor.receive,click:web.click,serve:downloads.serve,limits,record(id,m,s){
 if(!enabled)return
 try{
 monitor.emit(s===200?'ai':s===429?'limited':'error',m)
 const d=new Date().toISOString().slice(0,10)
 if(d!==cleanup){db.exec("DELETE FROM xa WHERE d<date('now','-89 days')");cleanup=d}
 const i=s===200?createHmac('sha256',salt).update(id.toLowerCase()).digest('hex'):'-'
 db.prepare('INSERT INTO xa VALUES(?,?,?,?,1) ON CONFLICT(d,i,m,s) DO UPDATE SET n=n+1').run(d,i,m,s)
 }catch{missed++;console.warn('Analytics write failed')}
 },async route(req,res,reply){
 if(!enabled)return reply(404)
 const origin=req.headers.origin
 const subscriberPage=req.url.match(/^\/admin\/subscribers\?offset=(0|[1-9]\d{0,8})$/)
 const endpoint=!!subscriberPage||req.url==='/admin/subscribers/remove'||req.url==='/admin/site'||req.url==='/admin/notice'||req.url==='/admin/live'||req.url==='/admin/limits'||/^\/admin\/report\?days=(7|30|90)$/.test(req.url)
 if(endpoint&&origin){
   res.setHeader('Vary','Origin')
   res.setHeader('Cache-Control','no-store')
   if(!['https://xeneran.com','https://www.xeneran.com','https://study-sidekick-production.up.railway.app'].includes(origin))return reply(403)
   res.setHeader('Access-Control-Allow-Origin',origin)
   if(req.method==='OPTIONS'){
     res.setHeader('Access-Control-Allow-Methods',['/admin/site','/admin/limits','/admin/notice','/admin/subscribers/remove'].includes(req.url)?'POST':'GET')
     res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type')
     res.writeHead(204);res.end();return
   }
 }
 if(req.url==='/admin'&&req.method==='GET'){
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex','Content-Security-Policy':"default-src 'none'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"});return res.end(html)}
 const a=Buffer.from(req.headers.authorization||''),b=Buffer.from('Bearer '+token)
 if(a.length!==b.length||!timingSafeEqual(a,b))return reply(401)
 if(req.method==='GET'&&subscriberPage)return subscribers.list(Number(subscriberPage[1]),reply)
 if(req.method==='POST'&&req.url==='/admin/subscribers/remove')return subscribers.remove(req,reply)
 if(req.method==='GET'&&req.url==='/admin/live')return reply(200,{...downloads.snapshot(),website:web.snapshot(),installs:monitor.installSummary(),monitor:monitor.snapshot()})
 if(req.method==='POST'&&req.url==='/admin/site')return monitor.publish(req,reply)
 if(req.method==='POST'&&req.url==='/admin/notice')return monitor.publish(req,reply)
 if(req.method==='POST'&&req.url==='/admin/limits'){
 if(req.headers['content-type']!=='application/json')return reply(415)
 let raw='';for await(let c of req){raw+=c;if(raw.length>160)return reply(413)}
 let v;try{v=JSON.parse(raw)}catch{return reply(400)}
 if(!['day','device'].every(k=>Number.isSafeInteger(v?.[k])&&v[k]>=0&&v[k]<=defaults[k]))return reply(400)
 db.prepare('INSERT OR REPLACE INTO xl VALUES(1,?,?)').run(v.day,v.device);return reply(200,limits())
 }
 const match=req.url.match(/^\/admin\/report\?days=(7|30|90)$/)
 if(!match||req.method!=='GET')return reply(404)
 const since='-'+(Number(match[1])-1)+' days'
 const metrics="count(distinct case when s=200 then i end) active, coalesce(sum(case when s=200 then n else 0 end),0) ok, coalesce(sum(case when s=429 then n else 0 end),0) blocked, coalesce(sum(case when s>=500 then n else 0 end),0) failed"
 const from=" FROM xa WHERE d>=date('now',?)"
 if(!pending)pending=sync().finally(()=>{pending=null})
 const gh=await pending
 reply(200,{gh,missed,start:meta("start"),limits:limits(),defaults,today:new Date().toISOString().slice(0,10),summary:db.prepare('SELECT '+metrics+from).get(since),daily:db.prepare('SELECT d,'+metrics+from+' GROUP BY d ORDER BY d').all(since),modes:db.prepare('SELECT m,sum(n) n'+from+' AND s=200 GROUP BY m ORDER BY n DESC').all(since)})
 }}
}

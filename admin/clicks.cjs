module.exports=(db,enabled,emit)=>{
 db.exec(`CREATE TABLE IF NOT EXISTS web_event(id TEXT PRIMARY KEY,at INTEGER,button TEXT);
 CREATE INDEX IF NOT EXISTS web_time ON web_event(at);
 CREATE TABLE IF NOT EXISTS web_totals(button TEXT PRIMARY KEY,n INTEGER);`)
 const add=db.prepare('INSERT OR IGNORE INTO web_event VALUES(?,?,?)')
 const increment=db.prepare('INSERT INTO web_totals VALUES(?,1) ON CONFLICT(button) DO UPDATE SET n=n+1')
 let nextPurge=0,windowStart=0,received=0
 function clean(t){
  if(t>=nextPurge){db.prepare('DELETE FROM web_event WHERE at<?').run(t-90*86400000);nextPurge=t+3600000}
 }
 function click(req,res,reply){
  if(!enabled||req.method!=='POST')return reply(404)
  const origin=req.headers.origin
  if(!['https://xeneran.com','https://www.xeneran.com'].includes(origin))return reply(403)
  res.setHeader('Access-Control-Allow-Origin',origin)
  res.setHeader('Vary','Origin')
  const u=new URL(req.url,'https://xeneran.com')
  const m=u.pathname.match(/^\/website-click\/(header|main|bottom)\/([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/)
  if(!m||req.headers['transfer-encoding']||Number(req.headers['content-length']||0)!==0)return reply(400)
  const t=Date.now()
  if(t-windowStart>=1000){windowStart=t;received=0}
  if(++received>100)return reply(429)
  clean(t)
  db.exec('BEGIN IMMEDIATE')
  try{
   if(add.run(m[2],t,m[1]).changes){increment.run(m[1]);emit('click',m[1],u.searchParams.get('zone')||'')}
   db.exec('COMMIT')
  }catch(e){db.exec('ROLLBACK');throw e}
  return reply(200,{ok:true})
 }
 function snapshot(){
  clean(Date.now())
  const counts={header:0,main:0,bottom:0}
  for(const x of db.prepare('SELECT * FROM web_totals').all())counts[x.button]=x.n
  return {...counts,total:counts.header+counts.main+counts.bottom,recent:db.prepare('SELECT at,button FROM web_event ORDER BY at DESC,rowid DESC LIMIT 20').all()}
 }
 return {click,snapshot}
}

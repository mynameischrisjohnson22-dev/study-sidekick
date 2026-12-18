const origins=new Set(['https://xeneran.com','https://www.xeneran.com','https://study-sidekick-production.up.railway.app'])
const normalize=value=>{
 if(typeof value!=='string')return null
 const email=value.trim().toLowerCase()
 return email.length<=254&&/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/i.test(email)&&email.split('@')[0].length<=64&&!email.includes('..')?email:null
}
async function read(req){
 if(req.headers['content-type']?.split(';')[0].trim()!=='application/json')return {status:415}
 try{
  const chunks=[];let size=0
  for await(const c of req){size+=c.length;if(size>1024)return {status:413};chunks.push(c)}
  const body=JSON.parse(Buffer.concat(chunks))
  const email=normalize(body?.email)
  return email?{email}:{status:400}
 }catch{return {status:400}}
}
module.exports=(db,enabled)=>{
 db.exec('CREATE TABLE IF NOT EXISTS email_subscribers (email TEXT PRIMARY KEY COLLATE NOCASE, created_at INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS email_subscribers_recent ON email_subscribers(created_at DESC,email)')
 const insert=db.prepare('INSERT OR IGNORE INTO email_subscribers(email,created_at) VALUES(?,?)')
 const total=db.prepare('SELECT count(*) n FROM email_subscribers')
 const page=db.prepare('SELECT email,created_at FROM email_subscribers ORDER BY created_at DESC,email LIMIT 50 OFFSET ?')
 const remove=db.prepare('DELETE FROM email_subscribers WHERE email=?')
 let window=0,requests=0
 return {
  async receive(req,res,reply){
   if(!enabled)return reply(503)
   const origin=req.headers.origin
   res.setHeader('Vary','Origin')
   if(!origins.has(origin))return reply(403)
   res.setHeader('Access-Control-Allow-Origin',origin)
   if(req.method==='OPTIONS'){
    res.setHeader('Access-Control-Allow-Methods','POST')
    res.setHeader('Access-Control-Allow-Headers','Content-Type')
    res.writeHead(204);return res.end()
   }
   if(req.method!=='POST')return reply(405)
   const now=Date.now(),bucket=Math.floor(now/60000)
   if(window!==bucket){window=bucket;requests=0}
   if(++requests>60){res.setHeader('Retry-After',String(60-Math.floor(now/1000)%60));return reply(429)}
   const {email,status}=await read(req)
   if(status)return reply(status)
   insert.run(email,now)
   return reply(200,{ok:true})
  },
  list(offset,reply){return reply(200,{total:total.get().n,offset,subscribers:page.all(offset)})},
  async remove(req,reply){
   const {email,status}=await read(req)
   if(status)return reply(status)
   remove.run(email)
   return reply(200,{ok:true})
  }
 }
}

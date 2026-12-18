const {Readable,Transform}=require('node:stream')
const {pipeline}=require('node:stream/promises')
const asset='https://github.com/mynameischrisjohnson22-dev/study-sidekick/releases/latest/download/Xeneran-Setup.exe'
module.exports=(db,enabled,request=fetch,emit=()=>{})=>{
 const cap=enabled?Number(process.env.LIVE_DOWNLOADS_PER_DAY||0):0
 const limit=Number.isSafeInteger(cap)&&cap>0?cap:0
 const active=new Map()
 db.exec(`CREATE TABLE IF NOT EXISTS transfers(id INTEGER PRIMARY KEY AUTOINCREMENT,started INTEGER,ended INTEGER,status TEXT,size INTEGER,sent INTEGER);
 CREATE INDEX IF NOT EXISTS transfers_time ON transfers(started);
 CREATE TABLE IF NOT EXISTS download_counts(k INTEGER PRIMARY KEY,done INTEGER);
 INSERT OR IGNORE INTO download_counts VALUES(1,0);
  CREATE TABLE IF NOT EXISTS website_download_requests(
    day TEXT PRIMARY KEY,
    n INTEGER NOT NULL DEFAULT 0
  );
 UPDATE transfers SET status='interrupted' WHERE status='sending';`)
 const today=()=>Math.floor(Date.now()/86400000)*86400000
 const used=()=>db.prepare('SELECT count(*) n FROM transfers WHERE started>=?').get(today()).n
 let cleaning
 function purge(){
  if(cleaning!==today()){db.prepare('DELETE FROM transfers WHERE started<?').run(today()-89*86400000);cleaning=today()}
 }
 purge()
 function snapshot(){
  purge()
  return {
   websiteDownloads:{
    total:db.prepare("SELECT coalesce(sum(n),0) n FROM website_download_requests").get().n,
    today:db.prepare("SELECT coalesce(sum(n),0) n FROM website_download_requests WHERE day=date('now')").get().n,
    week:db.prepare("SELECT coalesce(sum(n),0) n FROM website_download_requests WHERE day>=date('now','-6 days')").get().n,
    month:db.prepare("SELECT coalesce(sum(n),0) n FROM website_download_requests WHERE day>=date('now','start of month')").get().n
   },
   limit,used:used(),done:db.prepare('SELECT done FROM download_counts WHERE k=1').get().done,
   active:[...active.values()],recent:db.prepare("SELECT * FROM transfers WHERE status!='sending' ORDER BY coalesce(ended,started) DESC,id DESC LIMIT 20").all()}
 }
 async function serve(req,res){
   if(enabled && req.method==='GET' && !req.headers.range){
    try {
     db.prepare(
      "INSERT INTO website_download_requests VALUES(date('now'),1) ON CONFLICT(day) DO UPDATE SET n=n+1"
     ).run();
    } catch(e) {
     console.warn('Download counter write failed');
    }
   }
  const fallback=()=>{if(res.destroyed)return;if(res.headersSent)return res.destroy();res.writeHead(302,{Location:asset,'Cache-Control':'no-store'});res.end()}
  if(!limit||req.method!=='GET'||req.headers.range||active.size>=8||used()>=limit)return fallback()
  const abort=new AbortController()
  res.once('close',()=>abort.abort())
  let row,source,completed=false
  try{
   purge()
   const started=Date.now()
   const id=Number(db.prepare("INSERT INTO transfers(started,status,size,sent) VALUES(?,'sending',0,0)").run(started).lastInsertRowid)
   row={id,started,size:0,sent:0};active.set(id,row)
   source=await request(asset,{signal:AbortSignal.any([abort.signal,AbortSignal.timeout(900000)]),headers:{'Accept-Encoding':'identity'}})
   const size=Number(source.headers.get('content-length'))
   if(source.status!==200||!source.body||!Number.isSafeInteger(size)||size<1||size>268435456||/text|html|json/i.test(source.headers.get('content-type')||''))throw Error('Unavailable asset')
   row.size=size;emit('start')
   res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="Xeneran-Setup.exe"','Content-Length':size,'Cache-Control':'private, no-store, no-transform','X-Content-Type-Options':'nosniff','Accept-Ranges':'none'})
   await pipeline(Readable.fromWeb(source.body),new Transform({transform(chunk,enc,cb){
    row.sent+=chunk.length
    if(row.sent>size)return cb(Error('Length mismatch'))
    cb(null,chunk)
   }}),res)
   completed=res.writableFinished&&row.sent===size
  }catch{abort.abort();fallback()}
  finally{
   if(row){
    active.delete(row.id)
    db.exec('BEGIN IMMEDIATE')
    try{
     db.prepare('UPDATE transfers SET ended=?,status=?,size=?,sent=? WHERE id=?').run(Date.now(),completed?'sent':row.size?'interrupted':'unavailable',row.size,row.sent,row.id)
     if(completed)db.exec('UPDATE download_counts SET done=done+1 WHERE k=1')
     db.exec('COMMIT');emit(completed?'sent':row.size?'interrupted':'fallback')
    }catch(e){db.exec('ROLLBACK');throw e}
   }
  }
 }
 return {serve,snapshot}
}

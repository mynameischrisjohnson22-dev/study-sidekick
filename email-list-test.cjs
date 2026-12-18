const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm')
const source=fs.readFileSync('public/index.html','utf8').split('<script id="email-list-signup">')[1].split('</script>')[0]
for(const file of ['admin/index.html','public/admin/index.html']){
 const html=fs.readFileSync(file,'utf8')
 assert(html.includes('id=emailListPanel'))
 new Function(html.split('<script>')[1].split('</script>')[0])
}
const stores=()=>{const m=new Map();return {getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)}}
function modal(localStorage=stores(),sessionStorage=stores(),success=true){
 const timers=[],elements={}
 for(const id of ['emailSignup','emailSignupForm','emailSignupStatus','emailSubmit','signupEmail','emailLater','emailNever']){
  elements[id]={value:'test@example.com',textContent:'',addEventListener(k,fn){this[k]=fn},showModal(){this.open=true},close(){this.open=false}}
 }
 vm.runInNewContext(source,{window:{localStorage,sessionStorage},document:{getElementById:id=>elements[id],querySelector:()=>null,hidden:false},setTimeout:fn=>timers.push(fn),AbortSignal,fetch:async(url,opts)=>{
  assert(url.endsWith('/v1/subscribe'));assert.equal(JSON.parse(opts.body).email,'test@example.com')
  return {ok:success,json:async()=>({ok:true})}
 }})
 return {timers,elements,localStorage,sessionStorage}
}
async function checkModal(){
 const a=modal();a.timers[0]();assert(a.elements.emailSignup.open)
 a.elements.emailLater.onclick();assert(!a.elements.emailSignup.open)
 assert.equal(modal(a.localStorage,a.sessionStorage).timers.length,0)
 const b=modal(a.localStorage);b.timers[0]();b.elements.emailNever.onclick()
 assert.equal(modal(b.localStorage).timers.length,0)
 const c=modal();c.timers[0]();await c.elements.emailSignupForm.submit({preventDefault(){}})
 assert(c.elements.emailSignupStatus.textContent.includes('Thank you'))
 assert.equal(modal(c.localStorage).timers.length,0)
 const d=modal(stores(),stores(),false);d.timers[0]();await d.elements.emailSignupForm.submit({preventDefault(){}})
 assert(d.elements.emailSignupStatus.textContent.includes('try again'))
 assert.equal(d.elements.emailSubmit.disabled,false)
 assert.equal(modal(d.localStorage).timers.length,1)
}
const create=require('./server.cjs')
process.env.ADMIN_TOKEN=crypto.randomUUID()+crypto.randomUUID()
process.env.ANALYTICS_KEY=crypto.randomUUID()+crypto.randomUUID()
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'xeneran-subs-')),dbPath=path.join(dir,'db.sqlite')
const origin='https://xeneran.com',auth={origin,authorization:'Bearer '+process.env.ADMIN_TOKEN}
let server
async function start(){
 server=create({key:'mock',dbPath})
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 return 'http://127.0.0.1:'+server.address().port
}
const stop=()=>new Promise(resolve=>server.close(resolve))
async function check(){
 await checkModal()
 let base=await start()
 const post=(email,site=origin)=>fetch(base+'/v1/subscribe',{method:'POST',headers:{origin:site,'Content-Type':'application/json'},body:JSON.stringify({email})})
 const list=()=>fetch(base+'/admin/subscribers?offset=0',{headers:auth}).then(r=>r.json())
 let pre=await fetch(base+'/v1/subscribe',{method:'OPTIONS',headers:{origin}})
 assert.equal(pre.status,204);assert.equal(pre.headers.get('access-control-allow-origin'),origin)
 assert.equal((await post('bad@example.com','https://evil.example')).status,403)
 assert.equal((await post('invalid')).status,400)
 assert.equal((await post(' Test@example.com ')).status,200)
 assert.deepEqual(await (await post('test@EXAMPLE.COM')).json(),{ok:true})
 assert.equal((await fetch(base+'/admin/subscribers?offset=0')).status,401)
 assert.equal((await fetch(base+'/admin/subscribers?offset=0',{headers:{...auth,origin:'https://evil.example'}})).status,403)
 assert.equal((await list()).total,1)
 assert.equal((await list()).subscribers[0].email,'test@example.com')
 for(let i=0;i<51;i++)assert.equal((await post('user'+i+'@example.com')).status,200)
 assert.equal((await list()).subscribers.length,50)
 const remaining=await fetch(base+'/admin/subscribers?offset=50',{headers:auth}).then(r=>r.json())
 assert.equal(remaining.total,52);assert.equal(remaining.subscribers.length,2)
 await stop();server=null;base=await start()
 assert.equal((await list()).total,52)
 const remove={method:'POST',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({email:'test@example.com'})}
 assert.equal((await fetch(base+'/admin/subscribers/remove',{...remove,headers:{origin,'Content-Type':'application/json'}})).status,401)
 assert.equal((await fetch(base+'/admin/subscribers/remove',remove)).status,200)
 assert.equal((await list()).total,51)
 console.log('PASS: signup modal logic, origin checks, duplicate prevention, private admin list, pagination, persistence and removal')
}
check().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(server)await stop();fs.rmSync(dir,{recursive:true,force:true})})

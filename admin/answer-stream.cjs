'use strict'
// Translate OpenAI's SSE events to a small NDJSON protocol for the desktop.
async function relay(result,res,outcome){
 res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store, no-transform','X-Accel-Buffering':'no'})
 res.flushHeaders()
 let buffer='',text='',terminal=false
 const decoder=new TextDecoder()
 const write=value=>{if(!res.destroyed)res.write(JSON.stringify(value)+'\n')}
 const end=(ok)=>{
  if(terminal)return
  terminal=true
  outcome(ok?200:502)
  if(!res.destroyed){
   write(ok?{type:'done'}:{type:'error',message:'Answer interrupted. Please try again.'})
   res.end()
  }
 }
 function event(block){
  const data=block.split(/\r?\n/).filter(l=>l.startsWith('data:')).map(l=>l.slice(5).trimStart()).join('\n')
  if(!data||data==='[DONE]')return
  const e=JSON.parse(data)
  if(e.type==='response.output_text.delta'||e.type==='response.refusal.delta'){
   if(typeof e.delta!=='string')throw Error('Invalid delta')
   text+=e.delta
   if(text.length>64000)throw Error('Answer too large')
   if(e.delta)write({type:'delta',text:e.delta})
  }else if(e.type==='response.completed')end(!!text.trim())
  else if(['response.incomplete','response.failed','error'].includes(e.type))end(false)
 }
 try{
  for await(const chunk of result.body){
   if(res.destroyed){outcome(499);return}
   buffer+=decoder.decode(chunk,{stream:true})
   if(buffer.length>1024*1024)throw Error('Event too large')
   let m
   while((m=/\r?\n\r?\n/.exec(buffer))){
    const block=buffer.slice(0,m.index);buffer=buffer.slice(m.index+m[0].length)
    event(block)
    if(terminal)return
   }
  }
  buffer+=decoder.decode()
  if(buffer.trim())event(buffer)
  if(!terminal)end(false)
 }catch{end(false)}
}
module.exports={relay}

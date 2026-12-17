const fs=require('node:fs'),path=require('node:path')
const {randomUUID}=require('node:crypto')
function origin(url){
 const u=new URL(url)
 if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/')throw Error('Use the HTTPS service origin only.')
 return u.origin
}
async function ask(base,dir,{content,mode},send=fetch){
 if(!content?.trim()||content.length>6000)throw Error('Review Notes and keep them under 6,001 characters.')
 const file=path.join(dir,'installation.txt')
 if(!fs.existsSync(file))fs.writeFileSync(file,randomUUID(),{flag:'wx'})
 const installation=fs.readFileSync(file,'utf8')
 const res=await send(origin(base)+'/v1/ask',{method:'POST',redirect:'error',signal:AbortSignal.timeout(68000),headers:{'Content-Type':'application/json'},body:JSON.stringify({installation,content,mode})}).catch(()=>{throw Error('Cannot reach Sidekick. Check your connection and try again.')})
 if(res.status===429)throw Error('Usage limit reached. Try again later. Daily limits reset at midnight UTC.')
 if(!res.ok)throw Error('Sidekick is temporarily unavailable. Please try again later.')
 const data=await res.json()
 if(!data.answer)throw Error('No answer received.')
 if(mode==='multiple_choice' && data.choiceLabel==='')return {text:data.answer}
 return data.answer
}
module.exports={origin,ask}

const {createWorker}=require('tesseract.js')
const {langPath}=require('@tesseract.js-data/eng')
let ready
async function read(image){
  ready??=createWorker('eng',1,{langPath,cacheMethod:'none'}).catch(e=>{ready=null;throw e})
  const worker=await ready
  return (await worker.recognize(Buffer.from(image.split(',')[1],'base64'))).data.text
}
async function ask(key,{content,mode}){
  if(!key)throw Error('Open Settings and add your OpenAI API key first.')
  const instructions={explain:'Explain simply with an example.',steps:'Teach the steps for solving this problem.',quiz:'Write practice questions with a separate answer key.',hints:'Give hints without revealing the answer.',multiple_choice:'Explain the choices and identify the best supported one.'}
  const res=await fetch('https://api.openai.com/v1/responses',{method:'POST',redirect:'error',signal:AbortSignal.timeout(90000),
    headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
    body:JSON.stringify({model:'gpt-4.1-mini',store:false,instructions:'You are a concise study tutor. '+(instructions[mode]||instructions.explain),input:content})})
  if(!res.ok)throw Error(res.status===401?'Check your API key in Settings.':res.status===429?'Check your API credit or rate limit.':'AI request failed ('+res.status+').')
  const data=await res.json()
  return data.output.flatMap(o=>o.content||[]).map(p=>p.text||p.refusal).filter(Boolean).join('\n')
}
module.exports={read,ask}

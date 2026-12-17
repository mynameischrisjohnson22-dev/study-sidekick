const {createWorker}=require('tesseract.js')
const {langPath}=require('@tesseract.js-data/eng')
let ready
async function read(image){
  ready??=createWorker('eng',1,{langPath,cacheMethod:'none'}).catch(e=>{ready=null;throw e})
  const worker=await ready
  return (await worker.recognize(Buffer.from(image.split(',')[1],'base64'))).data.text
}
module.exports={read}

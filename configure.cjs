const {origin}=require('./hosted.cjs')
const url=origin(process.env.SIDEKICK_API_URL||process.argv[2])
require('node:fs').writeFileSync('service.json',JSON.stringify({url}))

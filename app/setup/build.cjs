const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process')
const root=path.resolve(__dirname,'..'),dist=path.join(root,'dist')
process.chdir(root)
const framework=path.join(process.env.WINDIR||'C:\\Windows','Microsoft.NET','Framework64','v4.0.30319')
const csc=path.join(framework,'csc.exe')
if(!fs.existsSync(csc))throw Error('Run on Windows x64 with .NET Framework 4.8 installed.')
const run=(file,args)=>execFileSync(file,args,{stdio:'inherit'})
const output=path.join(dist,'Study-Sidekick-Setup.exe')
const core=path.join(dist,'sidekick-core.exe')
const refs=['PresentationCore','PresentationFramework','WindowsBase'].map(n=>'/reference:'+path.join(framework,'WPF',n+'.dll'))
function compile(out,payload){
run(csc,[payload==='icon.ico'?'/define:PREVIEW':'/define:RELEASE','/nologo','/target:winexe','/platform:x64','/optimize+','/win32icon:icon.ico','/reference:System.Xaml.dll','/reference:System.Windows.Forms.dll',...refs,'/resource:'+path.join(__dirname,'window.xaml')+',ui','/resource:'+payload+',core','/out:'+out,path.join(__dirname,'Setup.cs')])
}
fs.mkdirSync(dist,{recursive:true})
const test=path.join(dist,'preview.exe')
compile(test,'icon.ico')
if(process.argv.includes('--preview')){run(test,[]);process.exit()}
fs.unlinkSync(test)
run(process.execPath,[path.join(root,'node_modules','electron-builder','cli.js'),'--win','nsis','--x64','--publish','never'])
if(!fs.existsSync(core))throw Error('Missing installer payload')
compile(output,core)
fs.unlinkSync(core)
console.log('Custom setup ready:',output)


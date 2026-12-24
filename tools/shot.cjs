// node tools/shot.cjs <out-prefix> <script.js>  : drives the real build in headless Chrome on the GPU
// needs puppeteer-core (npm install, or its folder in PUPPETEER) and Chrome (its path in CHROME); URL tests another address
const p=require(process.env.PUPPETEER||'puppeteer-core');const page=process.env.URL||require('url').pathToFileURL(require('path').join(__dirname,'..','Until Morning.html')).href;
(async()=>{const [,,out,scr,w='1600',h='900',dpr='1']=process.argv;const b=await p.launch({executablePath:process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist','--force_high_performance_gpu','--autoplay-policy=no-user-gesture-required',...(process.env.VS?[]:['--disable-frame-rate-limit','--disable-gpu-vsync'])]});
try{const g=await b.newPage();await g.setViewport({width:+w,height:+h,deviceScaleFactor:+dpr});const errs=[];g.on('console',m=>{if(['error','warn','warning'].includes(m.type()))errs.push(m.type()+': '+m.text().slice(0,900))});g.on('pageerror',e=>errs.push('PAGEERR '+(e.stack||e.message).slice(0,700)));
await g.evaluateOnNewDocument(()=>{Object.defineProperty(navigator,'language',{get:()=>window.name==='tr'?'tr-TR':'en-US'})});
await g.goto(page);await g.waitForFunction('window.__um',{timeout:30000}).catch(()=>errs.push('no __um'));
const shot=async n=>{await g.screenshot({path:out+n+'.png'})};const ff=(s)=>g.evaluate(s=>{const u=__um;for(let i=0;i<s*60;i++)u.tick(1/60);u.last=performance.now()},s);const wait=ms=>new Promise(r=>setTimeout(r,ms));
if(!errs.length||true)await require(require('path').resolve(scr))({g,shot,wait,ff,log:console.log});
console.log(errs.length?[...new Set(errs)].slice(0,12).join('\n'):'no console errors')}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});

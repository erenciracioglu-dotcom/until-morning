import { Sim, STEP } from '../src/sim.js'; import { Bot } from '../src/bot.js';
const N=+process.argv[2]||12, skill=+process.argv[3]||1, level=process.argv[4]||'night', mode=process.argv[5]||'night';
const agg={}; let wins=0,nights=[],real=[],fails=0; const t0=performance.now();
const off=+process.argv[6]||0;for(let k=0;k<N;k++){const s=new Sim({seed:off+k+1,level,mode}),b=new Bot(s,skill);let log=[];let n=0;while(s.phase!=='done'&&n<120*1500){b.step(STEP);s.step(STEP);n++;for(const e of s.events)if(e.t==='wake')log.push(e.beast+' '+e.time.toFixed(0));s.events.length=0;if(!isFinite(s.p.x)){console.log('NaN!',k,s.phase);break}}
 if(s.win)wins++; if(n>=120*1500)fails++; nights.push(s.night);real.push(n/120);console.log(k,s.win?'WIN':'dawn',s.phase,'stage',s.stage,'night',s.night.toFixed(0),'real',(n/120).toFixed(0)+'s','score',s.score,JSON.stringify(Object.fromEntries(Object.entries(s.stats).map(([a,b])=>[a,Math.round(b)]))),'flow',s.bestFlow|0,s.boss?'hp'+s.boss.hp:'',log.join(' | '))}
console.log('wins',wins,'/',N,'avg night',(nights.reduce((a,b)=>a+b)/N).toFixed(0),'avg real',(real.reduce((a,b)=>a+b)/N).toFixed(0),'stuck',fails,(performance.now()-t0|0)+'ms');

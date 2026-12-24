// M=wake|boss|dawn|land, I=land index. Fast-forwards the game clock, so it is quick and repeatable.
module.exports=async({g,shot,ff,log})=>{const M=process.env.M,i=+(process.env.I||0);
await new Promise(r=>setTimeout(r,1300));await g.evaluate(i=>{const u=__um;u.save.tut=true;u.play('begin',i);u.bot=new u.Bot(u.sim,1);u.state='play'},i);
const ev=f=>g.evaluate(f);
if(M==='land'){await ff(5);await shot('land'+i+'a');await ff(5);await shot('land'+i+'b')}
if(M==='wake'){await ff(2);await ev(()=>{const s=__um.sim;for(const h of s.reg.hearts){h.cocoon=0;s.light(h)}});await ff(2.6);await shot('w'+i+'a');await ff(3.4);await shot('w'+i+'b');await ev(()=>{__um.bot=null});await ff(2.5);await shot('w'+i+'c');await ev(()=>{__um.gift(0);__um.bot=new __um.Bot(__um.sim,1)});await ff(6);await shot('w'+i+'d')}
if(M==='boss'){await ff(7);await shot('b0');await ev(()=>{const s=__um.sim;for(const h of s.reg.hearts){h.cocoon=0;s.light(h)}});await ff(1.6);await shot('b1');await ff(1.6);await shot('b2');await ev(()=>{const s=__um.sim;s.boss.hp=1;s.boss.open=5;s.tether=null;s.p.copy(s.reg.center);s.p.y+=9});await ff(1);await shot('b3');await ff(3);await shot('b4');await ff(4);await shot('b5');await ff(5);await shot('b6');await ff(4);await shot('b7')}
if(M==='dawn'){await ev(()=>{__um.sim.night=539.5});await ff(4);await shot('d0');await ff(6);await shot('d1')}
log(M,i,await ev(()=>__um.sim.phase+' '+__um.state))};

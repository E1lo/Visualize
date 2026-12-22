// випадкові дії над колом: NaN, баланс струмів, неможливі напруги
const {Circuit}=require('../engine.js'),L=require('../levels.js');let seed=+process.argv[2]||1;const R=()=>(seed=(seed*16807)%2147483647)/2147483647,pick=a=>a[Math.floor(R()*a.length)];
const boards=[...L.LEVELS.map(l=>[l.id,l.board]),...L.SHIFT.map((s,i)=>['S'+i,s.board]),['free',L.boardFree]];const bad={};const note=(k,d)=>{bad[k]=bad[k]||{n:0,d};bad[k].n++};
const t0=Date.now();let runs=0;while(Date.now()-t0<8000){const[id,b]=pick(boards),c=new Circuit(b());runs++;const pins=Object.values(c.comps).flatMap(k=>Object.keys(k.P).map(p=>k.id+'.'+p));const log=[];
for(let a=0;a<14;a++){const x=R(),w=pick(Object.values(c.wires)),k=pick(Object.values(c.comps));
if(x<.4){const p=pick(pins),q=pick(pins);if(p!==q){c.wire(p,q,{mm:pick([.35,.75,1.5,2.5,6,25])});log.push(p+'>'+q)}}else if(x<.5&&w){w[pick(['a','b'])]=null;log.push('off '+w.id)}else if(x<.6){k.on=!k.on;log.push('sw '+k.id)}else if(x<.7){k.off=!k.off;log.push('plug '+k.id)}else if(x<.8&&k.type==='fuse'){k.st=pick(['ok','out','test']);k.A=pick([5,10,30]);if(k.st==='test')k.tl={W:55,T:293,b:0};log.push('fuse '+k.id+k.st)}else{c.meter.r=pick(pins);c.meter.b=pick(pins);c.meter.mode=pick(['V','A','ohm','dio','clamp','off']);c.meter.jack=pick(['V','A']);log.push('meter '+JSON.stringify(c.meter))}
for(let i=0;i<30;i++){if(i%5==0)c.bus();c.step(.004)}const r=c.read();
const D=()=>id+' '+log.join('; ');for(const n in c.V){if(!Number.isFinite(c.V[n])){note('NaN',D());break}}
const base=Object.values(c.comps).filter(k=>k.type==='battery');if(base.length===1&&Object.values(c.comps).every(k=>k.type!=='alternator')){const f=c.isl;const vs=Object.keys(c.V).filter(n=>!n.startsWith('~'));const byI={};for(const n of vs){const i=f(n);(byI[i]=byI[i]||[]).push(c.V[n])}for(const i in byI){const sp=Math.max(...byI[i])-Math.min(...byI[i]);if(sp>14.5){note('розмах>14.5',sp.toFixed(1)+' '+D());break}}}
for(const w of Object.values(c.wires))if(!Number.isFinite(w.T)||w.T>1500||w.T<20)note('T проводу',w.T+' '+D());
const sum={};for(const e of c.E){const I=e.g*(c.V[e.a]-c.V[e.b])-e.i;sum[e.a]=(sum[e.a]||0)+I;sum[e.b]=(sum[e.b]||0)-I}for(const n in sum)if(Math.abs(sum[n])>.05){note('Кірхгоф',n+' '+sum[n]+' '+D());break}
if(r.v!==undefined&&!Number.isFinite(r.v))note('read NaN',D());if(r.u==='Ω'&&r.v<-0.01)note('від’ємний опір',r.v+D());
}}console.log('runs',runs,JSON.stringify(bad,null,1).slice(0,3500));

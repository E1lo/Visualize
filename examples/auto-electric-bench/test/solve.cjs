// Прохід кожного завдання «правильним» шляхом + кілька перевірок помилок
const {chromium}=require('playwright'),fs=require('fs'),http=require('http'),path=require('path'),L=(process.env.THREE_DIR||'node_modules/three')+'/';
const SOL={
volt:"P('A.p','A.n');P('B.n','B.p')",
ohm:"M('ohm');P('L1.a','L1.b');P('L2.a','L2.b');P('~d1.a','~d1.b');P('~d2.a','~d2.b')",
amp:"J('A');M('A');sim.detach('w3','b');P('~w3.b','bat.n');sim.probe(null,null);J('V');sim.link('~w3.b','bat.n');T(2)",
lamp:"sim.link('bat.p','F1.a');sim.link('F1.b','EL.a');sim.link('EL.b','bat.n');T(1);P('EL.a','EL.b')",
short:"sim.link('F1.b','bat.n');T(1);sim.link('bat.p','bat.n');T(1)",
heat:"G(2.5);sim.act('F1','fuse','25');sim.link('bat.p','F1.a');sim.link('F1.b','H.a');sim.link('H.b','bat.n');T(1)",
relay:"G(2.5);sim.link('b30.5','F1.a');sim.link('F1.b','K1.30');sim.link('K1.87','X1.1');sim.link('X1.2','EL.a');sim.link('X1.3','ER.a');G(.75);sim.link('b30.3','F2.a');sim.link('F2.b','SW.1');sim.link('SW.2','K1.86');sim.link('K1.85','G1.m');sim.act('SW','toggle');T(2)",
dead:"P('X1.3','GR.m');P('ER.a','GR.m');sim.fixw('w10');T(1)",
dim:"P('EL.b','bat.n');sim.act('GL','clean');T(1)",
blow:"sim.act('F1','test');T(1);sim.detach('w10','a');T(1.5);sim.fixw('w10');sim.link('~w10.a','X1.3');sim.act('F1','fuse','15');T(1)",
noclick:"P('K1.86','G1.m');P('K1.85','G1.m');sim.fixw('w7');T(1)",
leak:"J('A');M('A');sim.detach('w0','a');P('bat.n','~w0.a');sim.act('FA','pull');T(1);sim.act('FA','back');sim.act('FC','pull');T(1);sim.probe(null,null);sim.link('~w0.a','bat.n');T(1)",
crank:"const K=sim.c.comps.K;K.on=true;P('bat.p','S.30');P('S.31','bat.n');K.on=false;sim.fixw('w4');K.on=true;T(3);K.on=false",
charge:"P('GEN.B','GEN.31');P('bat.p','bat.n');sim.fixw('w1');T(1)",
series:"sim.link('F1.b','L1.a');sim.link('L1.b','L2.a');sim.link('L2.b','bat.n');T(2);P('L1.a','L1.b');for(const w of Object.values(sim.c.wires).filter(w=>w.b==='L2.a'))sim.detach(w.id,'b');sim.link('L1.b','X2.1');sim.link('X2.2','bat.n');sim.link('F1.b','L2.a');T(1);M('clamp');sim.c.meter.clamp='w1';T(1)",
change:"sim.link('b30.5','F1.a');sim.link('F1.b','K1.30');sim.link('K1.87a','DR.a');sim.link('K1.87','EL.a');sim.link('DR.b','G2.m');sim.link('EL.b','G2.m');sim.link('b30.3','F2.a');sim.link('F2.b','SW.1');sim.link('SW.2','K1.86');sim.link('K1.85','G1.m');T(1);sim.act('SW','toggle');T(1.5)",
reldio:"sim.act('F2','test');T(1);sim.detach('w6','b');sim.detach('w7','a');sim.link('~w6.b','K1.86');sim.link('~w7.a','K1.85');T(1);sim.act('F2','fuse','5');T(1.5)",
both:"P('EL.a','EL.b');P('F1.a','F1.b');P('F1.b','K1.30');sim.fixw('w3');T(1)",
twin:"sim.act('F1','test');T(1);sim.detach('w9','a');T(1.5);sim.fixw('w9');sim.link('~w9.a','X1.2');sim.act('F1','fuse','15');T(1);P('ER.b','bat.n');sim.fixw('w12');T(1)",
solen:"P('S.30','S.31');sim.probe('S.50','S.31');sim.c.comps.K.on=true;T(1);P('K.2','S.50');sim.c.comps.K.on=false;sim.fixw('w3');sim.c.comps.K.on=true;T(2);sim.c.comps.K.on=false",
find:"P('K1.87','bat.n');P('SW.2','bat.n');sim.act('F2','pull');T(1);M('ohm');P('K1.86','K1.85');sim.act('F2','back');T(1)",
wrong:"sim.detach('w8','a');sim.link('~w8.a','K1.87');sim.act('F1','fuse','15');T(1);sim.act('SW','toggle');T(1)",
fan:"G(.75);sim.link('b30.3','F4.a');sim.link('F4.b','S1.1');sim.link('S1.2','K2.86');sim.link('K2.85','G1.m');G(2.5);sim.link('b30.5','F3.a');sim.link('F3.b','K2.30');sim.link('K2.87','V7.a');sim.link('V7.b','G2.m');sim.act('F3','fuse','20');sim.act('F4','fuse','5');sim.act('S1','toggle');T(3);sim.act('S1','toggle');T(3)",
dio:"M('dio');P('D1.A','D1.K');P('D1.K','D1.A');P('D2.A','D2.K');P('D3.A','D3.K')",
led:"sim.link('bat.p','R3.a');sim.link('R3.b','D.A');sim.link('D.K','bat.n');T(1);P('D.A','D.K');P('R3.a','R3.b')",
divid:"M('ohm');P('R2.a','R2.b');M('V');sim.link('bat.p','R2.a');sim.link('R2.b','X1.1');sim.link('X1.2','R1.a');sim.link('R1.b','bat.n');P('X1.1','bat.n');P('R2.a','R2.b')",
ntc:"P('T1.1','G1.m');P('T1.2','G1.m');sim.fixw('w5');T(1);P('T1.1','G1.m')",
five:"P('X5.1','G1.m');sim.act('PB','plug');T(1);sim.act('PB','part');T(1)",
mos:"G(1.5);sim.link('b30.5','F1.a');sim.link('F1.b','L.a');sim.link('L.b','Q1.D');sim.link('Q1.S','G1.m');G(.35);sim.link('b30.3','SW.1');sim.link('SW.2','R1.a');sim.link('R1.b','X1.1');sim.link('X1.2','Q1.G');sim.act('SW','toggle');P('Q1.G','G1.m');sim.act('SW','toggle');T(1.5);window.stay=sim.c.comps.L.b;sim.link('X1.3','R2.a');sim.link('R2.b','G1.m');T(1)",
power:"P('M17.30','G2.m');P('M17.31','G2.m');sim.fixw('g3');T(1)",
can60:"M('ohm');sim.detach('w0','a');T(.5);P('CH.1','CL.1');sim.fixw('h4');T(1);sim.probe(null,null);sim.link('~w0.a','bat.n');T(1)",
candead:"M('ohm');sim.detach('w0','a');T(.5);P('CH.1','CL.1');sim.act('M09','plug');T(1);sim.act('M09','part');sim.probe(null,null);sim.link('~w0.a','bat.n');T(1)",
bcmout:"P('M09.30','M09.31');sim.c.comps.M09.outOn=true;P('M09.BR','G1.m');sim.c.comps.M09.outOn=false;M('ohm');T(1);sim.act('M09','part');sim.c.comps.M09.outOn=true;T(1)",
};
(async()=>{const srv=http.createServer((q,r)=>{const f=path.join(__dirname,'..',q.url==='/'?'index.html':q.url.split('?')[0]);if(!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':f.endsWith('js')?'text/javascript':'text/html'});r.end(fs.readFileSync(f))}).listen(+process.env.PORT||(+process.env.PORT||8124));
const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:900,height:600},ignoreHTTPSErrors:true});p.on('pageerror',e=>console.log('ERR',e.stack));p.on('console',m=>m.type()==='warning'&&!/GPU|GL/.test(m.text())&&console.log('W',m.text()));
await p.route('https://cdn.jsdelivr.net/npm/three@0.147.0/**',r=>r.fulfill({path:L+r.request().url().split('0.147.0/')[1],contentType:'text/javascript'}));await p.route('https://fonts.*/**',r=>r.abort());
await p.goto('http://localhost:'+(process.env.PORT||(+process.env.PORT||8124))+'/');await p.waitForFunction(()=>window.sim&&sim.ready,{timeout:60000});await p.evaluate(()=>{sim.stop=true;window.T=s=>{for(let i=0;i<s/.02;i++)sim.tick(.02)};window.M=m=>sim.setMode(m);window.J=j=>sim.setJack(j);window.P=(a,b)=>{sim.probe(a,b);T(.8)};window.G=g=>{const e=document.getElementById('mm');e.value=g;e.onchange({target:e})};
window.Z=ms=>new Promise(r=>setTimeout(r,ms))});
for(const id of process.argv[2]?process.argv[2].split(',').filter(x=>SOL[x]):Object.keys(SOL)){const r=await p.evaluate(async([id,s])=>{sim.setMode('V');sim.setJack('V');sim.load(id);document.querySelectorAll('dialog[open]').forEach(d=>d.close());T(.3);await (0,eval)('(async()=>{'+s+'})()');return{g:sim.goals().map(g=>g.d?1:0).join(''),p:sim.pens(),s:sim.score()}},[id,SOL[id]]);console.log(id.padEnd(8),r.g,r.s,JSON.stringify(r.p),/0/.test(r.g)?'<<<<<':'')}
if(process.argv[3]==='x'){await b.close();srv.close();return}
const sh=await p.evaluate(()=>{const o=[];for(let i=0;i<SHIFT.length;i++){sim.shift(i);T(.5);const c=sim.c;if(c.comps.K)c.comps.K.on=true;T(1);const pre=sim.goals()[0].d;for(const w of Object.values(c.wires))if(w.fault)sim.fixw(w.id);for(const k of Object.values(c.comps))if(k.fault)sim.act(k.id,k.fault==='rust'?'clean':'part');T(.5);for(const k of Object.values(c.comps))if(k.st==='blown')sim.act(k.id,'fuse',''+k.A);T(2);document.querySelectorAll('dialog[open]').forEach(d=>d.close());o.push([i,pre,sim.goals()[0].d,sim.score()].join())}return o});console.log('зміна',sh.length,'не так:',sh.filter(x=>!/,false,true,100$/.test(x)));
// навмисні промахи, проба посеред заліку, історія, відновлення після перезавантаження
console.log(JSON.stringify(await p.evaluate(async()=>{const o={};sim.load('dead');M('A');J('A');P('bat.p','bat.n');o.exam=sim.pens();J('V');M('V');
sim.load('dead');sim.act('ER','part');o.part=sim.score();P('X1.3','GR.m');const before=[sim.goals().map(g=>+g.d).join(''),Object.keys(sim.c.wires).length];sim.setTry('проба');sim.link('bat.p','bat.n');T(3);sim.act('EL','part');o.inTry=[sim.score(),Object.values(sim.c.wires).some(w=>w.st!=='ok')];sim.setTry('залік');o.back=[before,sim.goals().map(g=>+g.d).join(''),Object.keys(sim.c.wires).length,sim.score()];const a=sim.hist.cur;o.att={m:a.mistakes.map(x=>x.what),e:a.experiments.map(x=>x.what),n:a.steps.length,last:a.steps.slice(-3).map(x=>x.what)};
sim.load('blow','проба');sim.act('F1','fuse','30');T(2);o.pro=[sim.score(),sim.hist.cur.experiments.map(x=>x.code)];
sim.load('led');sim.link('bat.p','R1.a');sim.link('R1.b','D.A');sim.link('D.K','bat.n');T(1);o.led=sim.pens();
sim.load('heat');G(.35);sim.link('bat.p','F1.a');sim.act('F1','fuse','30');sim.link('F1.b','H.a');sim.link('H.b','bat.n');T(40);o.heat=sim.pens().map(x=>x.t);
sim.load('dim');P('EL.b','bat.n');T(.5);sim.writeState();sim.hist.flush();o.weak=sim.hist.summary().weakTopics;return o}),null,1));
await p.reload();await p.waitForFunction(()=>window.sim&&sim.ready);console.log('після перезавантаження',await p.evaluate(()=>[sim.l.id,sim.goals().map(g=>+g.d).join(''),sim.c.meter.r,sim.score(),document.querySelector('[data-a=continue]')?.textContent,sim.hist.list.length,sim.hist.report(3).slice(0,1500)].join(' | ')));
await b.close();srv.close()})();

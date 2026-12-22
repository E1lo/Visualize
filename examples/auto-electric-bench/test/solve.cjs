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
power:"SC('auto');P('M17.30','G2.m');P('M17.31','G2.m');sim.fixw('g3');T(1);SC('auto');T(1)",
dtc:"sim.blink();T(3);SC('auto','save','back');T(.5);sim.fixw('b1');T(.5);sim.blink();T(3);SC('select');MD('M09');SC('codes','clear');T(.5);sim.blink();T(3);SC('back','back','back','auto');T(1)",
can60:"M('ohm');sim.detach('w0','a');T(.5);P('CH.1','CL.1');sim.fixw('h4');T(1);sim.probe(null,null);sim.link('~w0.a','bat.n');T(1);SC('auto');T(1)",
candead:"sim.act('M17','plug');T(1);sim.act('M17','plug');sim.act('M09','plug');T(1);sim.act('bat','charger');sim.act('M09','module');sim.put('СТЕНД-09-B');T(1);SC('old','oldnote');SC('back','select');MD('M09');SC('coding','paste','doC');await WW();T(1);SC('back','back','back','back','auto');T(1)",
blink:"sim.act('bat','charger');T(1);SC('auto','save','back','select');MD('M09');SC('sec');document.getElementById('sec').value='31347';SC('dosec','adapt','noteA');document.getElementById('ad').value='5';SC('doA');await WW();T(1);sim.blink();T(5);SC('back','back','back','back','auto');T(1)",
needle:"sim.act('bat','charger');T(1);SC('auto','save','back','select');MD('M17');SC('coding','noteC','help');document.querySelector('[data-a=by][data-k=\"1\"]').click();document.getElementById('bit0').click();SC('exit','doC');await WW();T(1);sim.act('ign','toggle');T(1);sim.act('ign','toggle');T(.2);await Z(700);T(1);SC('back','paste','doC');await WW();T(1);SC('back','back','back','back','auto');T(1)",
};
(async()=>{const srv=http.createServer((q,r)=>{const f=path.join(path.join(__dirname,'..'),q.url==='/'?'index.html':q.url.split('?')[0]);if(!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':f.endsWith('js')?'text/javascript':'text/html'});r.end(fs.readFileSync(f))}).listen(+process.env.PORT||8124);
const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:900,height:600},ignoreHTTPSErrors:true});p.on('pageerror',e=>console.log('ERR',e.stack));p.on('console',m=>m.type()==='warning'&&!/GPU|GL/.test(m.text())&&console.log('W',m.text()));
await p.route('https://cdn.jsdelivr.net/npm/three@0.147.0/**',r=>r.fulfill({path:L+r.request().url().split('0.147.0/')[1],contentType:'text/javascript'}));await p.route('https://fonts.*/**',r=>r.abort());
await p.goto('http://localhost:'+(process.env.PORT||8124)+'/');await p.waitForFunction('window.sim&&sim.ready',{timeout:60000});await p.evaluate(()=>{sim.stop=true;window.T=s=>{for(let i=0;i<s/.02;i++)sim.tick(.02)};window.M=m=>sim.setMode(m);window.J=j=>sim.setJack(j);window.P=(a,b)=>{sim.probe(a,b);T(.8)};window.G=g=>{const e=document.getElementById('mm');e.value=g;e.onchange({target:e})};
window.SC=(...a)=>{if(!sim.scanner.open)sim.scanner.show('main');for(const x of a){const e=document.querySelector(`#pc [data-a=${x}]`);if(!e||e.disabled){console.warn('no button '+x+' in '+sim.scanner.view);continue}e.click()}};window.MD=m=>document.querySelector(`#pc [data-m=${m}]`).click();window.Z=ms=>new Promise(r=>setTimeout(r,ms));window.WW=async()=>{while(sim.scanner.view==='write'){T(.1);await Z(30)}};});
for(const id of process.argv[2]?process.argv[2].split(',').filter(x=>SOL[x]):Object.keys(SOL)){const r=await p.evaluate(async([id,s])=>{sim.setMode('V');sim.setJack('V');sim.load(id);if(document.querySelector('#pc').open)document.querySelector('#pc').close();T(.3);await (0,eval)('(async()=>{'+s+'})()');return{g:sim.goals().map(g=>g.d?1:0).join(''),p:sim.pens(),s:sim.score()}},[id,SOL[id]]);console.log(id.padEnd(8),r.g,r.s,JSON.stringify(r.p),/0/.test(r.g)?'<<<<<':'')}
if(process.argv[3]==='x'){await b.close();srv.close();return}
const sh=await p.evaluate(()=>{const o=[];for(let i=0;i<SHIFT.length;i++){sim.shift(i);T(.5);const c=sim.c,pre=sim.goals()[0].d;for(const w of Object.values(c.wires))if(w.fault)sim.fixw(w.id);for(const k of Object.values(c.comps)){if(k.fault==='rust')sim.act(k.id,'clean');else if(k.type==='module'&&k.fault){sim.act(k.id,'module');sim.put('СТЕНД-'+k.addr+'-B')}else if(k.fault)sim.act(k.id,k.type)}T(.5);for(const k of Object.values(c.comps))if(k.st==='blown')sim.act(k.id,'fuse',''+k.A);T(1);if(SHIFT[i].scan){if(sim.scanner.open)document.querySelector('#pc').close();SC('auto')}T(1);document.querySelectorAll('dialog').forEach(d=>d.close());o.push([i,pre,sim.goals()[0].d,sim.score()].join())}return o});console.log(sh.join(' | '));
// помилки: амперметр на АКБ, запис без зарядного, форумний біт
console.log(await p.evaluate(async()=>{const o=[];sim.load('dead');sim.setMode('A');sim.setJack('A');P('bat.p','bat.n');o.push(sim.pens().map(x=>x.t));sim.setJack('V');sim.load('blink');T(.5);SC('select');MD('M09');SC('sec');document.getElementById('sec').value='31347';SC('dosec','adapt');document.getElementById('ad').value='5';SC('doA');await WW();o.push(sim.pens().map(x=>x.t),sim.scanner.res.t);document.querySelector('#pc').close();sim.load('heat');G(.35);sim.link('bat.p','F1.a');sim.act('F1','fuse','30');sim.link('F1.b','H.a');sim.link('H.b','bat.n');T(40);o.push(sim.pens().map(x=>x.t),Object.values(sim.c.wires).map(w=>w.T|0));return JSON.stringify(o,null,1)}));
await b.close();srv.close()})();

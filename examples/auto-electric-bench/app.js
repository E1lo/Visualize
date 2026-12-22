{
const $ = id => document.getElementById(id), num = (v, d) => v.toFixed(d).replace('.', ','), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const GA = [.35, .75, 1.5, 2.5, 6, 25], WC = { .35: '#7a4bb0', .75: '#2457c5', 1.5: '#1f8f4e', 2.5: '#c8102e', 6: '#c8102e', 25: '#22252a' };
const key = 'auto-stand-1'; let save = { best: {}, shift: { cars: 0, money: 0 }, last: 'volt' }, remote = null;
try { save = { ...save, ...JSON.parse(localStorage.getItem(key) || '{}') }; } catch { }
const persist = () => { try { localStorage.setItem(key, JSON.stringify(save)); } catch { } if (remote) remote(); };

// ---------- звук ----------
let ac, sound = true, sizz, motor, beepO;
const audio = () => { if (!ac && window.AudioContext) { try { ac = new AudioContext(); const n = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; ac.nb = n; const loop = (f, q) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = n; s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(ac.destination); s.start(); return g; }; sizz = loop(4200, .7); motor = loop(160, 3); const o = ac.createOscillator(); beepO = ac.createGain(); beepO.gain.value = 0; o.frequency.value = 2300; o.connect(beepO).connect(ac.destination); o.start(); } catch { ac = null; } } ac?.resume?.(); };
for (const t of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(t, audio, true); // iPhone вмикає звук лише після відпускання пальця
const tone = (f, t, v = .12, type = 'sine') => { if (!ac || !sound) return; const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, ac.currentTime); g.gain.exponentialRampToValueAtTime(.0001, ac.currentTime + t); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + t); };
const noise = (f, t, v) => { if (!ac || !sound) return; const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = ac.nb; b.type = 'lowpass'; b.frequency.value = f; g.gain.setValueAtTime(v, ac.currentTime); g.gain.exponentialRampToValueAtTime(.0001, ac.currentTime + t); s.connect(b).connect(g).connect(ac.destination); s.start(0, Math.random() * .5); s.stop(ac.currentTime + t); };
const SND = { click: () => { noise(2600, .035, .5); tone(1500, .02, .1, 'square'); }, pop: () => { noise(5200, .22, .9); tone(120, .18, .3); }, plug: () => noise(1400, .05, .35), ok: () => { tone(660, .14); setTimeout(() => tone(990, .2), 110); }, bad: () => tone(170, .4, .2, 'sawtooth'), goal: () => tone(880, .16) };

// ---------- стан ----------
const app = window.sim = { c: null, l: null, logs: {}, ended: false };
let bench, scanner, tool = 'wire', gauge = 1.5, xray = false, pend = null, sel = null, goals = [], pens = [], hint = 0, hist = [], m = { v: 0 }, mFrame = 0, probeHeld = 0, blinkQ = 0, blinkT = 0, blinkN = 0, clock = 0, started = 0, holding = null, paused = false;
const S = {
  get c() { return app.c; }, get m() { return m; }, get mode() { return app.c.meter.mode; }, get jack() { return app.c.meter.jack; },
  same: (a, b) => app.c.same(a, b), lo: (a, b) => app.c.same(a, b), done: i => !!goals[i]?.d, ev: t => !!app.logs['ev:' + t], log: k => !!app.logs[k], after: (k, i) => goals[i]?.d && app.logs[k] > goals[i].at,
  P: () => [app.c.meter.r, app.c.meter.b], both: () => app.c.meter.r && app.c.meter.b && app.c.meter.r !== app.c.meter.b,
  exact: (a, b) => { const [r, k] = S.P(); return r === a && k === b || r === b && k === a; }, at: n => S.P().some(p => p && S.same(p, n)), gnd: () => S.P().some(p => p && (S.same(p, 'GND') || app.c.comps.bat && S.same(p, 'bat.n'))),
  V: (lo, hi, f) => { const [r, b] = S.P(); return S.mode === 'V' && S.jack === 'V' && S.both() && Math.abs(m.v) >= lo && Math.abs(m.v) <= hi && f(new Set([r, b]), r, b); },
  ohm: (lo, hi) => S.mode === 'ohm' && S.jack === 'V' && S.both() && m.v >= lo && m.v <= hi, pair: (a, b, k) => S.mode === k && S.jack === 'V' && !m.live && S.exact(a, b),
  lit: (id, th = .3) => app.c.comps[id].b > th, good: id => app.c.comps[id].b > .7, on: id => !!app.c.on?.[id], meterIn: () => S.both() && S.jack === 'A', wires: f => Object.values(app.c.wires).filter(f),
  hot: w => { const k = w.I * w.I * RHO / w.mm; return T0 + k / Math.max(1e-6, LOSS[w.mm] - k * .0039); },
};
app.S = S; app.now = () => clock; app.log = k => { app.logs[k] = clock + 1e-3; }; app.snd = k => SND[k]?.();
app.pen = (n, t) => { if (app.ended || app.l.free || app.l.id === 'free') return; const p = pens.find(p => p.t === t); if (p) p.k++; else pens.push({ n, t, k: 1 }); toast('−' + n + ' балів', t, 'bad'); };
app.penOrder = md => { if (app.l.id === 'free') return; if (!app.c.comps.bat.charger) app.pen(15, 'Писав у блок без зарядного на акумуляторі'); if (!app.logs.savescan && app.l.code) app.pen(10, 'Не зберіг автоскан до змін'); if (!app.logs['backup:' + md.id]) app.pen(15, 'Не записав старе значення перед зміною'); };
const score = () => Math.max(0, 100 - pens.reduce((s, p) => s + p.n * p.k, 0));
const toast = app.toast = (h, t, k = '') => { const d = document.createElement('div'); d.className = k; d.innerHTML = `<b>${esc(h)}</b>${esc(t)}`; $('toast').append(d); while ($('toast').children.length > 2) $('toast').firstChild.remove(); setTimeout(() => d.remove(), 4000 + t.length * 45); };

// ---------- завантаження завдання ----------
function load(l) {
  const d = l.board(); app.l = l; app.logs = {}; app.ended = false; pens = []; hint = 0; hist = []; pend = null; blinkQ = 0; clock = 0; started = Date.now(); holding = null; m = { v: 0, idle: 1 };
  app.c = new Circuit(d); for (const k of Object.values(app.c.comps)) if (k.fault || k.st === 'blown') k.was = 1;
  goals = l.goals.map(g => ({ ...g, h: 0, d: false })); gauge = d.gauge || 1.5; $('mm').value = gauge; bench.load(app.c, d); app.setMode('V'); app.setJack('V'); placeProbe('r', null); placeProbe('b', null); scanner.reset(l); setTool('wire'); inspect(null); $('toast').innerHTML = '';
  for (let i = 0; i < 120; i++) { if (i % 6 === 0) app.c.bus(); app.c.step(.004); } app.c.events = []; for (const c of Object.values(app.c.comps)) if (c.type === 'fuse') c.peak = 0; scanner.watch();
  $('bScan').hidden = !l.scan; app.sch = d.sch; $('bSch').hidden = !d.sch; $('acts').innerHTML = (l.acts || []).map((a, i) => `<button data-i="${i}">${a.t}</button>`).join(''); setX(!!l.learn); quizDone = false; quizPick = null; paint(); if (l.id !== 'shift') { save.last = l.id; persist(); }
}
const setX = v => { xray = v; $('bX').setAttribute('aria-pressed', v); };
const icon = d => d ? '<svg viewBox="0 0 22 22" aria-label="виконано"><circle cx="11" cy="11" r="10" fill="var(--ok)"/><path d="M6 11.5l3.4 3.4L16 8" fill="none" stroke="var(--bg)" stroke-width="2.4"/></svg>' : '<svg viewBox="0 0 22 22" aria-label="не виконано"><circle cx="11" cy="11" r="9" fill="none" stroke="var(--dim)" stroke-width="2"/></svg>';
let quizDone = false, quizPick = null, qOrder = [];
function paint() {
  const l = app.l, all = goals.every(g => g.d); let h = `<h2>${esc(l.t)}</h2>${l.en ? `<span class="en">${esc(l.en)}</span>` : ''}<p>${esc(l.story)}</p>${l.how ? `<p class="how">${esc(l.how)}</p>` : ''}`;
  if (goals.length) h += `<ol class="g">${goals.map(g => `<li class="${g.d ? 'd' : ''}">${icon(g.d)}<span>${esc(g.t)}</span></li>`).join('')}</ol>`;
  if (!all && l.hints) { h += l.hints.slice(0, hint).map(t => `<div class="hint">${esc(t)}</div>`).join(''); if (hint < l.hints.length) h += `<button data-a="hint">Підказка${l.learn ? '' : ' (−5 балів)'}</button>`; }
  if (all && l.quiz && !quizDone) h += `<h3>Останнє питання</h3><p>${esc(l.quiz.q)}</p><div class="qa">${qOrder.map(i => `<button data-q="${i}">${esc(l.quiz.a[i])}</button>`).join('')}</div>`;
  if (goals.length && all && (quizDone || !l.quiz)) h += `<button class="go" data-a="result">Результат: ${score()} зі 100</button>`;
  $('task').innerHTML = h; const nx = goals.find(g => !g.d); $('goal').textContent = nx ? 'Далі: ' + nx.t : goals.length ? 'Усе зроблено, результат нижче' : ''; $('goal').hidden = !goals.length;
}
function complete() { SND.ok(); if (app.l.id === 'shift') return shiftDone(); qOrder = app.l.quiz ? app.l.quiz.a.map((_, i) => i).sort(() => Math.random() - .5) : []; paint(); if (innerWidth > 1000) $('task').scrollIntoView({ block: 'nearest' }); toast('Роботу зроблено', 'Лишилося одне питання в картці завдання.', 'good'); }
function result() {
  app.ended = true; const l = app.l, sc = score(); save.best[l.id] = Math.max(save.best[l.id] || 0, sc); persist(); const nx = LEVELS[LEVELS.indexOf(l) + 1];
  dlg(l.t, `<p class="score">${sc} / 100</p><p>${sc >= 95 ? 'Чисто. Так і працюй на СТО.' : sc >= 70 ? 'Зроблено, але є за що зачепитися. Пройди ще раз без цих помилок:' : 'Машина їде, та ціна зависока. Подивись, де втратив бали:'}</p>${pens.length ? `<ul class="pen">${pens.map(p => `<li><b>−${p.n * p.k}</b><span>${esc(p.t)}${p.k > 1 ? ` (${p.k} рази)` : ''}</span></li>`).join('')}</ul>` : ''}${l.quiz ? `<p class="how">${esc(l.quiz.why)}</p>` : ''}<div class="row">${nx ? `<button class="go" data-l="${nx.id}">Далі: ${esc(nx.t)}</button>` : '<button class="go" data-a="shift">Почати зміну на СТО</button>'}<button data-l="${l.id}">Ще раз</button><button data-a="map">Усі завдання</button></div>`);
}
const dlg = (t, b) => { $('dlg').innerHTML = `<div class="dh"><h2>${esc(t)}</h2><button data-a="close">Закрити</button></div><div class="db">${b}</div>`; if (!$('dlg').open) $('dlg').showModal(); $('dlg').scrollTop = 0; };
function map() {
  const n = LEVELS.filter(l => save.best[l.id] != null).length;
  dlg('Завдання', `<div class="big"><button data-a="shift">Зміна на СТО<small>Випадкові несправності, скарга клієнта і жодних підказок. Машин: ${save.shift.cars}, зароблено ${save.shift.money} грн</small></button><button data-a="free">Вільний стенд<small>Усі деталі без умов: збирай що хочеш і пали що хочеш</small></button></div><p>Пройдено ${n} з ${LEVELS.length}. Поруч із назвою найкращий бал.</p>` + CHAPTERS.map((c, i) => `<h3 class="ch">${c}</h3><div class="lv">${LEVELS.filter(l => l.ch === i).map(l => `<button data-l="${l.id}"><span>${esc(l.t)}</span><small>${esc(l.en)}</small><span class="sc">${save.best[l.id] ?? ''}</span></button>`).join('')}</div>`).join(''));
}
let lastShift = -1;
function shift() { let i; do i = Math.floor(Math.random() * SHIFT.length); while (i === lastShift); lastShift = i; const s = SHIFT[i]; load({ id: 'shift', t: 'Зміна на СТО', en: `Машина ${save.shift.cars + 1}`, story: s.story + ' Акумулятор 12,6 В, двигун стоїть, ' + (s.scan ? 'запалювання увімкнене.' : 'перемикач світла увімкнений.'), how: 'Робота коштує 1000 грн. Зайві деталі, спалені запобіжники й дроти відраховуються.', scan: s.scan, board: s.board, goals: [{ t: s.goal, ok: s.ok }] }); }
function shiftDone() { app.ended = true; const g = Math.max(0, score() * 10), t = Math.round((Date.now() - started) / 1000); save.shift.cars++; save.shift.money += g; persist(); paint(); dlg('Машину здано', `<p class="score">+${g} грн</p><p>Час: ${Math.floor(t / 60)} хв ${t % 60} с. Усього машин: ${save.shift.cars}, зароблено ${save.shift.money} грн.</p>${pens.length ? `<ul class="pen">${pens.map(p => `<li><b>−${p.n * p.k * 10}</b><span>${esc(p.t)}</span></li>`).join('')}</ul>` : '<p>Без жодної зайвої деталі.</p>'}<div class="row"><button class="go" data-a="shift">Наступна машина</button><button data-a="map">Усі завдання</button></div>`); }
const free = () => load({ id: 'free', t: 'Вільний стенд', en: 'Sandbox', story: 'Акумулятор 12,6 В і набір деталей. Балів немає, ламати можна все.', how: 'Ідеї: дві лампи послідовно; вентилятор через реле; фара дротом 0,35 мм²; сигналка на контакті 87a.', learn: 1, board: boardFree, goals: [] });

// ---------- дроти й деталі ----------
const nodeName = n => { if (n === null) return ''; if (n[0] === '~') { const w = app.c.wires[n.slice(1).split('.')[0]]; return 'вільний кінець: ' + wireName(w); } const [id, p] = n.split('.'), c = app.c.comps[id], lab = c.P[p][3]; return c.name + (c.type === 'fuse' ? p === 'a' ? ', верхній контакт' : ', нижній контакт' : lab ? ', ' + lab : ''); };
const wireName = w => w.name || `дріт ${String(w.mm).replace('.', ',')} мм²`;
const redraw = w => bench.drawWire(w);
function link(a, b) {
  if (a === b) return; SND.plug(); let w = null, e;
  for (const [n, o] of [[a, b], [b, a]]) if (n[0] === '~' && o[0] !== '~') { [, e] = n.slice(1).split('.'); w = app.c.wires[n.slice(1).split('.')[0]]; if (w[e === 'a' ? 'b' : 'a'] === o) return; w[e] = o; fixProbe(n, o); redraw(w); hist.push(() => detach(w, e)); app.log('link'); return after(w); }
  if (a[0] === '~' && b[0] === '~') return toast('Не так', 'З’єднай вільний кінець з клемою деталі.');
  if (Object.values(app.c.wires).some(x => x.a === a && x.b === b || x.a === b && x.b === a)) return;
  const P = [a, b]; let col = WC[gauge]; if (P.some(n => /^(bat|b30)\.(p|\d)/.test(n))) col = '#c8102e'; if (P.some(n => app.c.comps[n.split('.')[0]].type === 'gnd' || /\.(n|31)$/.test(n))) col = '#6b4226';
  w = app.c.wire(a, b, { mm: gauge, c: col, len: 1 + Math.random() * .3 }); redraw(w); hist.push(() => remove(w)); app.log('wire'); after(w);
}
const after = () => inspect(null);
const fixProbe = (o, n) => { for (const k of ['r', 'b']) if (app.c.meter[k] === o) placeProbe(k, n); };
function detach(w, e) { if (!w[e]) return; const old = w[e], i = bench.pinInfo(old), D = { u: [0, -46], d: [0, 46], l: [-46, 0], r: [46, 0] }[i.dir], jit = (Math.random() - .5) * 30; w['l' + e] = [i.pos.x * 100 + 600 + D[0] + (D[0] ? 0 : jit + 22), i.pos.z * 100 + 360 + D[1] + (D[1] ? 0 : jit + 14)]; w[e] = null; redraw(w); SND.plug(); app.log('detach'); inspect({ wire: w }); hist.push(() => { if (!w[e]) { w[e] = old; redraw(w); } }); }
function remove(w) { for (const e of ['a', 'b']) fixProbe(`~${w.id}.${e}`, null); delete app.c.wires[w.id]; bench.dropWire(w.id); if (app.c.meter.clamp === w.id) app.c.meter.clamp = null; inspect(null); }
function newWire(w) { if (!w.fault && w.st === 'ok') app.pen(10, 'Замінив справний дріт'); else SND.ok(); Object.assign(w, { fault: null, st: 'ok', T: T0, smoked: 0 }); redraw(w); app.log('repair'); inspect({ wire: w }); }
function placeProbe(k, n) { app.c.meter[k] = n; bench.setProbe(k, n); mFrame = 0; if (n) SND.plug(); }
function setTool(t) { tool = t; pend = null; bench.pend(null); document.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t)); }
const spareWire = w => w.h ? `<button data-w="new">Замінити дріт</button>` : `<button data-w="del">Прибрати дріт</button>`;
function inspect(o) {
  sel = o; bench.sel(o); const el = $('insp'); if (!o) { el.innerHTML = ''; return; } let h = '', B = [];
  if (o.wire) {
    const w = o.wire; if (app.c.meter.mode === 'clamp') app.c.meter.clamp = w.id; h = `<h3>${esc(wireName(w)[0].toUpperCase() + wireName(w).slice(1))}</h3><p>${w.st === 'burnt' ? 'Перегорів.' : w.st === 'melt' ? 'Ізоляція розплавилась.' : `${['a', 'b'].map(e => w[e] ? esc(nodeName(w[e])) : 'вільний кінець').join(' → ')}`}</p>`;
    for (const e of ['a', 'b']) if (w[e]) B.push(`<button data-w="off" data-e="${e}">Від’єднати від: ${esc(nodeName(w[e]))}</button>`); B.push(spareWire(w)); if (B.length && (!w.a || !w.b)) h += '<p>Щоб підключити, потягни вільний кінець до клеми.</p>';
  } else if (o.comp) {
    const c = o.comp; h = `<h3>${esc(c.name)}</h3>`; const T = { battery: '12,6 В у спокої. ' + (c.charger ? 'Зарядний підключений, тримає напругу.' : 'Зарядний не підключений.'), fuse: c.st === 'ok' ? `${String(c.A).replace('.', ',')} А, ${(FUSE_COL[c.A] || [])[1] || ''}. Перемичка ціла.` : c.st === 'blown' ? 'Перемичка перегоріла.' : c.st === 'test' ? 'Замість запобіжника контрольна лампа 55 Вт. Яскраво: коротке. Тьмяно: струм іде через справне навантаження.' : 'Гніздо порожнє.', gnd: c.fault === 'rust' ? 'Під болтом рудий наліт.' : 'Болт чистий, затягнутий.', relay: c.off ? 'Реле вийняте з гнізда.' : 'Котушка 85–86, контакт 30–87. 87a замкнений, коли реле вимкнене.', lamp: `12 В, ${c.W} Вт.`, module: `${c.pn ? 'Номер деталі: ' + c.pn + '. ' : ''}${c.off ? 'Роз’єм знято.' : 'Роз’єм на місці.'}`, switch: c.on ? 'Увімкнено.' : 'Вимкнено.', heater: `${c.W} Вт.`, starter: '30 силовий плюс, 50 команда, 31 маса через корпус.', alternator: 'Двигун працює.' }; if (c.type === 'battery') T.battery = c.charger ? 'Зарядний підключений і тримає напругу.' : 'Свинцевий, 12 В. Напругу покаже тільки мультиметр.'; h += `<p>${T[c.type] || 'Усі клеми з’єднані між собою.'}</p>`;
    const b = (k, t) => B.push(`<button data-c="${k}">${t}</button>`);
    if (c.type === 'battery' && app.l.scan) b('charger', c.charger ? 'Відключити зарядний' : 'Підключити зарядний'); if (c.type === 'switch') b('toggle', c.on ? 'Вимкнути' : 'Увімкнути');
    if (c.type === 'fuse') { if (c.st !== 'out') b('pull', c.st === 'test' ? 'Прибрати контрольну лампу' : 'Вийняти'); if (c.st === 'out' && c.kept) b('back', `Повернути ${c.A} А`); B.push(`<select data-c="fuse" aria-label="Поставити новий запобіжник"><option value="">Поставити новий…</option>${Object.entries(FUSE_COL).sort((a, b) => a[0] - b[0]).map(([a, x]) => `<option value="${a}">${a.replace('.', ',')} А, ${x[1]}</option>`).join('')}</select>`); if (c.st !== 'test') b('test', 'Контрольна лампа'); }
    if (c.type === 'gnd') b('clean', 'Зачистити й затягнути'); if (c.type === 'lamp') b('lamp', 'Замінити лампу'); if (c.type === 'relay') { b('plug', c.off ? 'Вставити реле' : 'Вийняти реле'); b('relay', 'Замінити реле'); } if (c.type === 'module') { b('plug', c.off ? 'Надіти роз’єм' : 'Зняти роз’єм'); if (app.l.scan) b('module', 'Замінити блок'); }
  }
  el.innerHTML = `${h}<div class="row">${B.join('')}</div><button class="x" aria-label="Закрити">×</button>`;
}
function act(k, v) {
  const c = sel.comp; let good = null;
  if (k === 'charger') { c.charger = !c.charger; SND.plug(); } if (k === 'toggle') { c.on = !c.on; SND.click(); if (c.key && c.on) sweep(); }
  if (k === 'pull') { c.kept = c.st === 'ok'; c.st = 'out'; SND.plug(); } if (k === 'back') { c.st = 'ok'; SND.plug(); }
  if (k === 'fuse') { if (!v) return; c.A = +v; c.st = 'ok'; c.h = 0; c.peak = 0; c.kept = 1; SND.plug(); if (c.was !== undefined || Object.values(app.c.wires).some(w => w.h)) if (c.A > c.A0 && app.l.id !== 'heat') { app.pen(10, `Поставив ${String(v).replace('.', ',')} А замість ${String(c.A0).replace('.', ',')} А`); toast('Номінал завеликий', 'Тепер першим може загорітися дріт, а не запобіжник.', 'bad'); } } if (k === 'test') { c.st = 'test'; c.tl = { W: 55, T: 293, b: 0 }; app.log('testlamp'); SND.plug(); }
  if (k === 'clean') { c.fault = null; SND.plug(); toast('Маса зачищена', 'Метал до блиску, болт затягнутий.', 'good'); }
  if (k === 'plug') { c.off = !c.off; SND.plug(); }
  if (k === 'lamp' || k === 'relay') { good = c.fault; c.fault = null; c.T = 293; c.off = false; SND.plug(); if (!good) app.pen(15, `Замінив справну деталь: ${c.name.toLowerCase()}`); else toast('Деталь замінено', 'Стара справді була мертва.', 'good'); }
  if (k === 'module') return dlg('Який блок поставити?', `<p>На наклейці старого блока: <b>${c.pn}</b>. Номер нового має збігатися.</p><div class="menu">${['A', 'B', 'C'].map(x => `<button data-pn="СТЕНД-${c.addr}-${x}">СТЕНД-${c.addr}-${x}</button>`).join('')}</div>`);
  bench.sel(sel); inspect(sel);
}
function putModule(pn) { const c = sel?.comp; if (!c) return; $('dlg').close(); const real = 'СТЕНД-' + c.addr + '-B'; if (!c.fault) app.pen(25, `Замінив справний блок ${c.addr}`); if (pn !== real) app.pen(20, 'Поставив блок з іншим номером деталі'); Object.assign(c, { fault: null, off: false, pn, wrong: pn !== real, outTrip: null, openLoad: false }); if (app.l.id !== 'shift') c.coding = '0'.repeat(c.coding.length || 6); app.log('replace:' + c.id); toast('Блок замінено', app.l.id === 'shift' ? 'Прийшов уже закодований.' : 'Він порожній: ще потрібне кодування.', ''); inspect(sel); }
function sweep() { setTimeout(() => { const c = app.c.comps.M17; if (c && c.alive && app.c.on?.M17 && app.c.comps.M19.ign && parseInt(c.coding.slice(2, 4), 16) & 1) { bench.items.M17.sweep = 1; app.log('sweep'); setTimeout(() => { if (bench.items.M17) bench.items.M17.sweep = 0; }, 1100); } }, 500); }

// ---------- події фізики ----------
function events() {
  for (const e of app.c.events.splice(0)) {
    app.logs['ev:' + e.type] = clock + 1e-3; const f = app.l.free || app.l.id === 'free';
    if (e.type === 'relay') SND.click();
    if (e.type === 'fuse') { SND.pop(); const p = bench.items[e.c.id].g.position.clone(); p.x += .32; p.y = .5; p.z += .4; bench.spark(p, 14); bench.puff(p); toast(`Запобіжник ${e.c.A} А згорів`, `Пройшло ${Math.round(e.I)} А. Він згорів замість дроту, це його робота. Шукай, звідки такий струм.`, 'bad'); if (!f) app.pen(5, `Спалив запобіжник ${e.c.id}`); }
    if (e.type === 'smoke') { const o = bench.wires[e.w.id]; if (o) bench.spark(o.cv.getPoint(0), 30); noise(6000, .3, .7); toast('Дріт димить!', `${Math.round(e.I)} А через ${String(e.w.mm).replace('.', ',')} мм², уже понад 150 °C. Розривай коло!`, 'bad'); }
    if (e.type === 'melt') app.pen(15, 'Розплавив ізоляцію дроту'); if (e.type === 'burnt') { const o = bench.wires[e.w.id]; if (o) bench.spark(o.cv.getPoint(.5), 40); SND.pop(); toast('Мідь перегоріла', 'Дріт розірвало посередині. На машині до цього моменту вже горіла б сусідня проводка.', 'bad'); }
    if (e.type === 'meterfuse') { SND.pop(); const p = bench.pr.r.position; bench.spark(p, 18); toast('Згорів запобіжник мультиметра', 'У гнізді 10A прилад має майже нульовий опір. Ти зробив ним коротке.', 'bad'); app.pen(10, 'Зробив коротке мультиметром у гнізді 10A'); }
    if (e.type === 'lampdead') { SND.pop(); toast('Лампа перегоріла', 'Завелика напруга.', 'bad'); } if (e.type === 'trip') toast('Блок захистився', `Вихід вимкнено: ${Math.round(e.I)} А. У пам’яті буде «коротке на масу».`, 'bad');
    if (sel) inspect(sel);
  }
}
function blinker(dt) {
  const b = app.c.comps.M09, L = app.c.comps.BR; if (!b?.adapt) return; if (blinkQ > 0) { blinkT += dt; const on = blinkT % .7 < .38; if (on !== b.outOn) { b.outOn = on; SND.click(); if (on) blinkN = blinkN || 0; else if (L.b > .4 || blinkSeen) { blinkN++; } blinkSeen = false; } if (on && L.b > .4) blinkSeen = true; if (blinkT >= blinkQ * .7) { b.outOn = false; if (blinkN > 1) app.log('blinked'); if (blinkN === 5) app.log('blinks5'); if (blinkN) toast(`Блимнув ${blinkN} ${blinkN > 4 ? 'разів' : 'рази'}`, 'Стільки, скільки записано в адаптації.'); else toast('Лампа не блимає', 'Реле в салоні клацає, а світла немає.'); blinkQ = 0; } } else b.outOn = false;
}
let blinkSeen = false;
const blink = () => { const b = app.c.comps.M09; if (blinkQ > 0) return; if (!b.alive || !app.c.comps.M19.ign) return toast('Нічого не сталося', 'Блок 09 не працює.'); blinkQ = b.adapt.blink; blinkT = 0; blinkN = 0; blinkSeen = false; app.log('blink'); };

// ---------- мультиметр ----------
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abfgcd', '-': 'g', O: 'abcdef', L: 'fed', F: 'aefg', U: 'bcdef', S: 'afgcd', E: 'adefg', I: 'bc', V: 'bcdef', ' ': '' };
const SP = { a: 'M5 3h22l-4 5h-14z', b: 'M29 5v22l-5-4v-13z', c: 'M29 31v22l-5-5v-13z', d: 'M5 55h22l-4-5h-14z', e: 'M3 31v22l5-5v-13z', f: 'M3 5v22l5-4v-13z', g: 'M6 29l4-3h12l4 3-4 3h-12z' };
const seg = t => { let x = 0, h = ''; for (const c of t) { if (c === ',') { h += `<circle cx="${x + 1}" cy="54" r="3.2"/>`; x += 6; continue; } h += `<g transform="translate(${x} 0)">${[...(SEG[c] || '')].map(s => `<path d="${SP[s]}"/>`).join('')}</g>`; x += 37; } return `<svg viewBox="0 -1 ${Math.max(60, x)} 60" fill="#141a12" role="img" aria-label="${t}"><g transform="skewX(-4) translate(4 0)">${h}</g></svg>`; };
const MODES = [['V', 'V⎓', 'Напруга'], ['ohm', 'Ω', 'Опір'], ['A', 'A', 'Струм'], ['clamp', 'Кліщі', 'Кліщі'], ['off', 'Вимк.', 'Вимкнено']];
$('md').innerHTML = MODES.map(([k, t, n]) => `<button data-m="${k}" title="${n}" aria-pressed="${k === 'V'}">${t}</button>`).join('');
let shown = '', avg = 0;
function meterUI() {
  const M = app.c.meter, r = m; let t, u = { V: 'V', A: 'A', ohm: 'Ω', 'Ω': 'Ω' }[r.u] || '', n = '';
  if (r.t !== undefined) t = r.t; else if (r.u === 'Ω') { t = r.v >= 1e6 ? num(r.v / 1e6, 2) : r.v >= 1e3 ? num(r.v / 1e3, 2) : num(Math.max(0, r.v), r.v < 100 ? 1 : 0); u = r.v >= 1e6 ? 'MΩ' : r.v >= 1e3 ? 'kΩ' : 'Ω'; } else { t = num(r.v, r.u === 'A' && Math.abs(r.v) < 1 ? 3 : 2); if (/^-0,0+$/.test(t)) t = t.slice(1); }
  if (M.mode === 'off') n = 'Прилад вимкнений.'; else if (!M.fuse && (M.jack === 'A')) n = 'Запобіжник приладу згорів, струм не йде.'; else if (r.jack) n = M.jack === 'A' ? 'Червоний провід у гнізді 10A. Для V і Ω переставити у VΩ, інакше буде коротке!' : 'Для струму перестав червоний провід у гніздо 10A.'; else if (r.live !== undefined) n = 'LIVE: на щупах є напруга. Опір міряють тільки без живлення.'; else if (M.mode === 'clamp') n = M.clamp ? 'Кліщі на вибраному дроті. Показ: ' + wireName(app.c.wires[M.clamp] || {}) : 'Натисни на дріт, щоб обхопити його кліщами.';
  else if (!M.r || !M.b) n = 'Постав обидва щупи на клеми.'; else n = `Червоний: ${nodeName(M.r)}. Чорний: ${nodeName(M.b)}.${M.mode === 'ohm' ? r.t === 'OL' ? ' Обрив.' : r.v < 30 ? ' Є контакт, пищить.' : '' : ''}`;
  const k = t + u + n; if (k !== shown) { shown = k; $('seg').innerHTML = seg(t); $('un').textContent = u; $('mnote').textContent = n; $('li').textContent = MODES.find(x => x[0] === M.mode)[2]; }
  if (ac) beepO.gain.setTargetAtTime(sound && M.mode === 'ohm' && r.v < 30 && r.t === undefined && M.r && M.b ? .05 : 0, ac.currentTime, .01);
}

// ---------- цикл ----------
let busK = 0, prev = 0;
function tick(dt) {
  const c = app.c, n = Math.max(1, Math.min(10, Math.round(dt / .004))); clock += dt;
  if (busK++ % 5 === 0) { c.bus(); scanner.watch(); const g = c.comps.M19; for (const k of Object.values(c.comps)) if (k.type === 'module') k.ignBus = c.on?.[k.id] && g?.ign; } bench.busOn = c.on;
  for (let i = 0; i < n; i++) c.step(dt / n); blinker(dt); events();
  if (mFrame-- <= 0) { mFrame = 8; const r = c.read(); m = r.t !== undefined ? { ...r, v: r.t === 'OL' ? Infinity : NaN } : r; meterUI(); }
  let ch = false; for (const g of goals) if (!g.d) { let ok = false; try { ok = !!g.ok(S); } catch (e) { console.warn(app.l.id, g.t, e); } g.h = ok ? g.h + dt : 0; if (g.h > .35) { g.d = true; g.at = clock; ch = true; } }
  if (ch) { SND.goal(); if (goals.every(g => g.d)) complete(); else paint(); }
  if (ac) { const h = Object.values(c.wires).some(w => w.T > 140 && w.st !== 'burnt'), s = Object.values(c.comps).reduce((a, k) => a + (k.rpm || 0) + (k.type === 'fan' ? k.w * .3 : 0), 0); sizz.gain.setTargetAtTime(sound && h ? .09 : 0, ac.currentTime, .05); motor.gain.setTargetAtTime(sound ? Math.min(.6, s * .7) : 0, ac.currentTime, .05); }
}
app.tick = tick; app.load = id => { const l = LEVELS.find(l => l.id === id); if (l) load(l); }; app.link = link; app.act = (id, k, v) => { inspect({ comp: app.c.comps[id] }); act(k, v); }; app.put = pn => putModule(pn); app.probe = (r, b) => { placeProbe('r', r); placeProbe('b', b); }; app.detach = (w, e) => detach(app.c.wires[w], e); app.fixw = w => newWire(app.c.wires[w]); app.blink = blink; app.shift = i => { lastShift = -1; const r = Math.random; Math.random = () => (i + .5) / SHIFT.length; shift(); Math.random = r; }; app.goals = () => goals; app.pens = () => pens; app.score = score; app.free = free;
function loop(t) { requestAnimationFrame(loop); if (paused || app.stop) return; const dt = Math.min(.04, (t - prev) / 1000 || .016); prev = t; tick(dt); bench.frame(dt, xray); }

// ---------- керування ----------
$('mm').innerHTML = GA.map(g => `<option value="${g}">${String(g).replace('.', ',')} мм²</option>`).join(''); $('mm').onchange = e => { gauge = +e.target.value; bench.color = WC[gauge]; };
document.querySelectorAll('[data-t]').forEach(b => b.onclick = () => setTool(b.dataset.t));
$('bUndo').onclick = () => { const f = hist.pop(); if (f) { const n = hist.length; f(); hist.length = n; } }; $('bFit').onclick = () => bench.fit(); const QN = ['Графіка: легка', 'Графіка: середня', 'Графіка: гарна'], qText = () => { $('bQ').textContent = QN[bench.q]; }; app.initQ = () => { let q = null; try { q = localStorage.getItem(key + '-q'); } catch { } if (q !== null && QN[+q]) { bench.auto = false; bench.quality(+q); } qText(); const old = bench.quality.bind(bench); bench.quality = k => { old(k); qText(); }; }; $('bQ').onclick = () => { bench.auto = false; bench.quality((bench.q + 1) % 3); try { localStorage.setItem(key + '-q', bench.q); } catch { } }; $('bIn').onclick = () => bench.zoom(.7); $('bOut').onclick = () => bench.zoom(1.4); $('bSch').onclick = () => dlg('Схема', drawScheme(app.sch));
$('bX').onclick = () => { if (!xray && !app.l.learn && !app.logs.xray) { app.log('xray'); app.pen(10, 'Дивився на струм замість вимірів'); } setX(!xray); };
$('bSnd').onclick = e => { sound = !sound; e.currentTarget.setAttribute('aria-pressed', sound); }; $('bRe').onclick = () => { load(app.l); }; $('bMap').onclick = map; $('goal').onclick = () => $('task').scrollIntoView({ behavior: 'smooth' }); $('bScan').onclick = () => scanner.show('main');
$('md').onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; app.setMode(b.dataset.m); };
app.setMode = k => { app.c.meter.mode = k; if (k === 'clamp') app.c.meter.clamp = sel?.wire?.id || null; document.querySelectorAll('[data-m]').forEach(x => x.setAttribute('aria-pressed', x.dataset.m === k)); mFrame = 0; SND.click(); };
app.setJack = j => { app.c.meter.jack = j; document.querySelectorAll('[data-j]').forEach(x => x.setAttribute('aria-pressed', x.dataset.j === j)); mFrame = 0; SND.plug(); };
document.querySelectorAll('[data-j]').forEach(b => b.onclick = () => { if (b.dataset.j === 'A' && !app.c.meter.fuse) { app.c.meter.fuse = true; toast('Запобіжник приладу замінено', 'Тепер обережніше.'); } app.setJack(b.dataset.j); });
$('mnote').onclick = () => { if (!app.c.meter.fuse) { app.c.meter.fuse = true; mFrame = 0; } };
$('insp').onclick = e => { if (performance.now() - bench.tapAt < 400) return; const b = e.target.closest('button'); if (!b) return; if (b.classList.contains('x')) return inspect(null); if (b.dataset.n) { $('insp').innerHTML = ''; return onPin(b.dataset.n); } const w = sel.wire; if (b.dataset.w === 'off') detach(w, b.dataset.e); if (b.dataset.w === 'del') remove(w); if (b.dataset.w === 'new') newWire(w); if (b.dataset.c) act(b.dataset.c); };
$('insp').onchange = e => { if (e.target.dataset.c === 'fuse') act('fuse', e.target.value); };
$('acts').addEventListener('pointerdown', e => { const b = e.target.closest('button'), a = b && app.l.acts[b.dataset.i]; if (!a) return; if (a.act === 'blink') return blink(); holding = a; b.setPointerCapture(e.pointerId); a.down(S); }); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { holding?.up(S); holding = null; });
$('acts').addEventListener('contextmenu', e => e.preventDefault()); $('acts').addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { const a = app.l.acts[e.target.dataset.i]; if (a?.act === 'blink') blink(); else if (a) { a.down(S); holding = a; } } }); addEventListener('keyup', () => { holding?.up(S); holding = null; });
$('task').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.a === 'hint') { hint++; if (!app.l.learn) app.pen(5, 'Узяв підказку'); paint(); } if (b.dataset.a === 'result') result(); if (b.dataset.q) { const ok = +b.dataset.q === app.l.quiz.r; b.parentElement.querySelectorAll('button').forEach(x => { x.disabled = true; if (+x.dataset.q === app.l.quiz.r) x.className = 'y'; else if (x === b) x.className = 'n'; }); if (!ok) app.pen(10, 'Неправильна відповідь на питання'); else SND.ok(); quizDone = true; b.parentElement.insertAdjacentHTML('afterend', `<p class="how">${esc(app.l.quiz.why)}</p><button class="go" data-a="result">Результат: ${score()} зі 100</button>`); } };
$('dlg').onclick = e => { const g = e.target.closest('g[data-id]'); if (g) { $('dlg').close(); return inspect({ comp: app.c.comps[g.dataset.id] }); } const b = e.target.closest('button'); if (!b) return; const { a, l, pn } = b.dataset; if (pn) return putModule(pn); if (a === 'map') return map(); $('dlg').close(); if (l) load(LEVELS.find(x => x.id === l)); if (a === 'shift') shift(); if (a === 'free') free(); };
addEventListener('keydown', e => { if (document.querySelector('dialog[open]') || /INPUT|SELECT/.test(e.target.tagName)) return; if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); $('bUndo').click(); } if ((e.key === 'Delete' || e.key === 'Backspace') && sel?.wire && !sel.wire.h) remove(sel.wire); if (e.key === 'Escape') { setTool('wire'); inspect(null); } });

let onPin;
async function boot() {
  try { await Promise.race([Promise.all([document.fonts.load('700 20px "Fira Sans Condensed"', 'Маса A'), document.fonts.load('800 20px "Fira Sans Condensed"', 'Маса A')]), new Promise(r => setTimeout(r, 2500))]); } catch { }
  try {
    bench = app.bench = new Bench($('bench'), {
      link, probe: (k, n) => placeProbe(k, n), pin: onPin = n => { if (tool === 'r' || tool === 'b') { placeProbe(tool, n); if (!app.c.meter[tool === 'r' ? 'b' : 'r']) setTool(tool === 'r' ? 'b' : 'r'); return; } if (pend && pend !== n) { const p = pend; pend = null; bench.pend(null); link(p, n); } else { pend = pend === n ? null : n; bench.pend(pend); if (pend) { sel = null; bench.sel(null); $('insp').innerHTML = `<h3>${esc(nodeName(pend))}</h3><p>Торкнись другої клеми, і ляже дріт. Ще раз сюди: скасувати.</p>`; } } },
      choose: L => { inspect(null); $('insp').innerHTML = `<h3>Яка саме клема?</h3><div class="row">${L.map(n => `<button data-n="${esc(n)}">${esc(nodeName(n))}</button>`).join('')}</div><button class="x" aria-label="Закрити">×</button>`; },
      pick: h => { if (pend) { pend = null; bench.pend(null); } if (h?.comp?.type === 'switch') { inspect(h); if (!h.comp.hold) act('toggle'); return; } inspect(h); },
    });
  } catch (e) { console.error(e); $('load').textContent = 'Браузер не зміг запустити 3D (WebGL). Онови сторінку або відкрий її в іншому браузері.'; return; }
  $('load').remove(); app.initQ(); scanner = app.scanner = new Scanner(app); const h = window.claude?.hot; h?.snapshot?.(() => ({ id: app.l?.id }));
  load(LEVELS.find(l => l.id === (h?.data?.id || save.last)) || LEVELS[0]); requestAnimationFrame(loop); app.ready = true;
  try { // прогрес між пристроями
    const db = await window.claude?.use?.('db'), user = await window.claude?.use?.('user'), id = user && await user.id(); if (!db || !id) return; const doc = db.collection('data/users/' + id).doc('progress'), s = await doc.get(); if (s.exists) { const d = s.data(); for (const k in d.best || {}) save.best[k] = Math.max(save.best[k] || 0, d.best[k]); if ((d.shift?.cars || 0) > save.shift.cars) save.shift = { ...d.shift }; } else if (s.metadata?.fromCache) return;
    let busy = false, again = false; remote = async () => { if (busy) { again = true; return; } busy = true; try { await doc.set({ best: { ...save.best }, shift: { ...save.shift } }); } catch { } busy = false; if (again) { again = false; remote(); } }; persist();
  } catch (e) { console.warn('progress', e); }
}
boot();
}

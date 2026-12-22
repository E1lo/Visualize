{
const $ = id => document.getElementById(id), num = (v, d) => v.toFixed(d).replace('.', ','), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), plain = o => JSON.parse(JSON.stringify(o));
const GA = [.35, .75, 1.5, 2.5, 6, 25], WC = { .35: '#7a4bb0', .75: '#2457c5', 1.5: '#1f8f4e', 2.5: '#c8102e', 6: '#c8102e', 25: '#22252a' };
const key = 'auto-stand-1'; let save = { best: {}, tried: {}, shift: { cars: 0, money: 0 }, last: 'volt', mode: 'проба' }, remote = null, stateDoc = null;
try { save = { ...save, ...JSON.parse(localStorage.getItem(key) || '{}') }; } catch { }
const persist = () => { try { localStorage.setItem(key, JSON.stringify(save)); } catch { } if (remote) remote(); };
const hist3 = new History(key);

// ---------- звук ----------
let ac, sound = true, sizz, motor, beepO;
const audio = () => { if (!ac && window.AudioContext) { try { ac = new AudioContext(); const n = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; ac.nb = n; const loop = (f, q) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = n; s.loop = true; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(ac.destination); s.start(); return g; }; sizz = loop(4200, .7); motor = loop(160, 3); const o = ac.createOscillator(); beepO = ac.createGain(); beepO.gain.value = 0; o.frequency.value = 2300; o.connect(beepO).connect(ac.destination); o.start(); } catch { ac = null; } } ac?.resume?.(); };
for (const t of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(t, audio, true); // iPhone вмикає звук лише після відпускання пальця
const tone = (f, t, v = .12, type = 'sine') => { if (!ac || !sound) return; const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, ac.currentTime); g.gain.exponentialRampToValueAtTime(.0001, ac.currentTime + t); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + t); };
const noise = (f, t, v) => { if (!ac || !sound) return; const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = ac.nb; b.type = 'lowpass'; b.frequency.value = f; g.gain.setValueAtTime(v, ac.currentTime); g.gain.exponentialRampToValueAtTime(.0001, ac.currentTime + t); s.connect(b).connect(g).connect(ac.destination); s.start(0, Math.random() * .5); s.stop(ac.currentTime + t); };
const SND = { click: () => { noise(2600, .035, .5); tone(1500, .02, .1, 'square'); }, pop: () => { noise(5200, .22, .9); tone(120, .18, .3); }, plug: () => noise(1400, .05, .35), ok: () => { tone(660, .14); setTimeout(() => tone(990, .2), 110); }, bad: () => tone(170, .4, .2, 'sawtooth'), goal: () => tone(880, .16) };

// ---------- стан ----------
const app = window.sim = { c: null, l: null, logs: {}, ended: false, hist: hist3 };
let bench, tool = 'mouse', gauge = 1.5, xray = false, pend = null, sel = null, goals = [], pens = [], hint = 0, hist = [], m = { v: 0 }, mFrame = 0, clock = 0, started = 0, holding = null, paused = false, mode = 'проба', outer = null, shiftI = 0;
const S = {
  get c() { return app.c; }, get m() { return m; }, get mode() { return app.c.meter.mode; }, get jack() { return app.c.meter.jack; },
  same: (a, b) => app.c.same(a, b), lo: (a, b) => app.c.same(a, b), done: i => !!goals[i]?.d, ev: t => !!app.logs['ev:' + t], log: k => !!app.logs[k],
  P: () => [app.c.meter.r, app.c.meter.b], both: () => app.c.meter.r && app.c.meter.b && app.c.meter.r !== app.c.meter.b,
  exact: (a, b) => { const [r, k] = S.P(); return r === a && k === b || r === b && k === a; }, at: n => S.P().some(p => p && S.same(p, n)), gnd: () => S.P().some(p => p && (S.same(p, 'GND') || app.c.comps.bat && S.same(p, 'bat.n'))),
  V: (lo, hi, f) => { const [r, b] = S.P(); return S.mode === 'V' && S.jack === 'V' && S.both() && Math.abs(m.v) >= lo && Math.abs(m.v) <= hi && f(new Set([r, b]), r, b); },
  ohm: (lo, hi) => S.mode === 'ohm' && S.jack === 'V' && S.both() && m.v >= lo && m.v <= hi, pair: (a, b, k) => S.mode === k && S.jack === 'V' && !m.live && S.exact(a, b), dio: (r, b) => S.mode === 'dio' && S.jack === 'V' && !m.live && app.c.meter.r === r && app.c.meter.b === b,
  lit: (id, th = .3) => app.c.comps[id].b > th, good: id => app.c.comps[id].b > .7, half: id => { const v = app.c.v(id + '.a', id + '.b'); return v > 5 && v < 7.6 && Math.abs(app.c.comps[id].I) > .5; },
  on: id => !!app.c.on?.[id], all: () => Object.values(app.c.comps).every(c => c.type !== 'module' || !c.off && app.c.on?.[c.id] && c.alive), temp: () => { const e = app.c.comps.ECU; return e.alive && Math.abs(ntcT(2200 * e.vs / (5 - e.vs)) - 85) < 4; },
  meterIn: () => S.both() && S.jack === 'A', wires: f => Object.values(app.c.wires).filter(f), hot: w => { const k = w.I * w.I * RHO / w.mm; return T0 + k / Math.max(1e-6, LOSS[w.mm] - k * .0039); },
};
app.S = S; app.now = () => clock; app.log = k => { app.logs[k] = clock + 1e-3; };
const scored = () => mode === 'залік' && !outer, probing = () => !!outer;
const goalNow = () => goals.find(g => !g.d)?.t || '';
const step = what => hist3.step(what, probing());
// промах: у заліку знімає бали, у пробі лише пояснює
app.pen = (n, t, code, more = '') => {
  if (app.ended || app.l.free || app.l.id === 'free') return; const real = scored();
  if (real) { const p = pens.find(p => p.t === t); if (p) p.k++; else pens.push({ n, t, k: 1 }); }
  hist3.miss({ code, what: t, goal: goalNow(), ...(real ? { points: n } : {}) }, probing()); saveState();
  toast(real ? `Помилка: −${n} балів` : 'Проба: бали не знято', t + '. ' + more, 'bad'); if (code !== 'hint' && code !== 'quiz') mentor.auto(t);
};
const score = () => Math.max(0, 100 - pens.reduce((s, p) => s + p.n * p.k, 0));
// повідомлення: помилка висить довго, її можна закрити; наведення миші зупиняє час
const toast = app.toast = (h, t, k = '') => {
  const old = [...$('toast').children].find(d => d.dataset.k === h + t), d = old || document.createElement('div'); d.dataset.k = h + t; d.className = k; if (!old) { d.innerHTML = `<button aria-label="Закрити повідомлення">×</button><b>${esc(h)}</b>${esc(t)}`; $('toast').append(d); }
  while ($('toast').children.length > 3) $('toast').firstChild.remove(); const life = k === 'bad' ? 14000 + t.length * 70 : 7000 + t.length * 60, arm = () => { clearTimeout(d.tm); d.tm = setTimeout(() => d.remove(), life); };
  arm(); d.onmouseenter = () => clearTimeout(d.tm); d.onmouseleave = arm; d.firstChild.onclick = () => d.remove(); app.news = [{ h, t, k, at: clock }, ...(app.news || [])].slice(0, 30);
};

// ---------- завантаження завдання ----------
const chapterOf = l => l.id === 'shift' ? 'Зміна на СТО' : l.id === 'free' ? 'Вільний стенд' : `Розділ ${l.ch + 1}. ${CHAPTERS[l.ch]}`;
function reset(l) { app.l = l; app.ended = false; pend = null; holding = null; hist = []; m = { v: 0, idle: 1 }; hold = null; mm = null; quizPick = null; $('toast').innerHTML = ''; }
function afterBoard(l, d) {
  gauge = d.gauge || 1.5; $('mm').value = gauge; bench.color = WC[gauge]; bench.load(app.c, d); app.setMode(app.c.meter.mode, 1); app.setJack(app.c.meter.jack, 1); for (const k of ['r', 'b']) bench.setProbe(k, app.c.meter[k]); inspect(null);
  setTool(Object.values(app.c.wires).length > 2 || !l.goals.length || l.ch === 0 && l.id !== 'lamp' && l.id !== 'series' && l.id !== 'short' || l.id === 'dio' ? 'mouse' : 'wire');
  app.sch = d.sch; $('bSch').hidden = !d.sch; $('acts').innerHTML = (l.acts || []).map((a, i) => `<button data-i="${i}" aria-pressed="false">${a.t}</button>`).join(''); paint();
}
function load(l, md = mode) {
  outer = null; mode = l.id === 'free' ? 'проба' : md; const d = l.board(); reset(l); app.logs = {}; pens = []; hint = 0; clock = 0; started = Date.now(); quizDone = false;
  app.c = new Circuit(d); for (const k of Object.values(app.c.comps)) if (k.fault || k.st === 'blown') k.was = 1;
  goals = l.goals.map(g => ({ ...g, h: 0, d: false }));
  for (let i = 0; i < 120; i++) { if (i % 6 === 0) app.c.bus(); app.c.step(.004); } app.c.events = []; for (const c of Object.values(app.c.comps)) if (c.type === 'fuse') c.peak = 0;
  hist3.open(l, mode, chapterOf(l)); setX(l.learn === 1 && l.ch === 0 || l.id === 'free'); afterBoard(l, d); if (l.id !== 'shift') save.last = l.id; save.mode = mode; persist(); saveState();
}
// знімок стану: для автозбереження і для паузи «проба» посеред заліку
const snap = () => ({ v: 2, lid: app.l.id, shiftI, mode, comps: plain(app.c.comps), wires: plain(app.c.wires), meter: plain(app.c.meter), goals: goals.map(g => [g.d ? 1 : 0, g.at || 0]), pens: plain(pens), logs: { ...app.logs }, hint, clock, quizDone, ended: app.ended, att: hist3.cur?.id, at: Date.now(), title: app.l.t });
function restore(s) {
  const l = s.lid === 'shift' ? shiftLevel(s.shiftI) : s.lid === 'free' ? freeLevel : LEVELS.find(l => l.id === s.lid); if (!l || l.goals.length !== s.goals.length) return false;
  const d = l.board(); reset(l); shiftI = s.shiftI; mode = s.mode; app.c = new Circuit({}); app.c.comps = plain(s.comps); app.c.wires = plain(s.wires); app.c.meter = plain(s.meter); app.logs = { ...s.logs }; pens = plain(s.pens); hint = s.hint; clock = s.clock; quizDone = s.quizDone; app.ended = s.ended; started = Date.now() - clock * 1000;
  goals = l.goals.map((g, i) => ({ ...g, h: 0, d: !!s.goals[i][0], at: s.goals[i][1] })); app.c.bus(); app.c.step(.004); app.c.events = []; afterBoard(l, d); return true;
}
let stTm; const stateNow = () => outer || snap();
function saveState() { clearTimeout(stTm); stTm = setTimeout(writeState, 1200); }
function writeState() { if (!app.c || app.stop === 2) return; const s = stateNow(); app.saved = s; try { localStorage.setItem(key + '-state', JSON.stringify(s)); } catch { } if (stateDoc) stateDoc(s); }
addEventListener('pagehide', writeState); addEventListener('visibilitychange', () => { if (document.hidden) writeState(); });
function resume(s) {
  if (!s || !restore(s)) return false; outer = null; if (!hist3.resume(s.att)) hist3.open(app.l, mode, chapterOf(app.l)); if (app.ended && hist3.cur) hist3.cur.status = 'завершено'; setX(false); paint(); return true;
}
function setMode(md) { // перемикач Проба / Залік
  if (app.l.id === 'free' || md === (outer ? 'проба' : mode)) return;
  if (outer) { const s = outer; outer = null; const id = s.att; restore(s); if (hist3.cur?.id !== id) hist3.resume(id); step('Повернувся до заліку, стіл відновлено'); toast('Залік триває', 'Стіл такий, як був до проби.'); paint(); saveState(); return; }
  if (md === 'залік') { load(app.l, 'залік'); toast('Залік почався', 'Стіл зібрано заново. Помилки рахуються, їх побачить наставник.'); return; }
  if (app.ended) return load(app.l, 'проба'); step('Пауза заліку: пішов у пробу'); outer = snap(); toast('Проба посеред заліку', 'Клацай що хочеш. Натисни «Залік», і стіл повернеться до цього місця.'); paint();
}
const setX = v => { xray = v; $('bX').setAttribute('aria-pressed', v); };
const icon = d => d ? '<svg viewBox="0 0 22 22" aria-label="виконано"><circle cx="11" cy="11" r="10" fill="var(--ok)"/><path d="M6 11.5l3.4 3.4L16 8" fill="none" stroke="var(--bg)" stroke-width="2.4"/></svg>' : '<svg viewBox="0 0 22 22" aria-label="не виконано"><circle cx="11" cy="11" r="9" fill="none" stroke="var(--dim)" stroke-width="2"/></svg>';
let quizDone = false, quizPick = null, qOrder = [];
function paint() {
  const l = app.l, all = goals.every(g => g.d), seen = new Set(), tx = t => terms(esc(t), seen), ex = mode === 'залік' && !outer; let h = `<span class="en">${esc(chapterOf(l))}</span><h2>${esc(l.t)}</h2>${l.en ? `<span class="en">${esc(l.en)}</span>` : ''}`;
  if (l.id !== 'free') h += `<div class="seg" role="group" aria-label="Режим"><button data-md="проба" aria-pressed="${!ex}">Проба</button><button data-md="залік" aria-pressed="${ex}">Залік${pens.length || ex ? ': ' + score() : ''}</button></div><p class="en">${ex ? 'Спроба на оцінку. Помилки знімають бали й потрапляють в історію.' : outer ? 'Залік на паузі. Натисни «Залік», щоб повернутися на те саме місце.' : 'Клацай і перевіряй вільно, помилки не рахуються.'}</p>`;
  h += `<p>${tx(l.story)}</p>${l.how ? `<p class="how">${tx(l.how)}</p>` : ''}`;
  if (goals.length) h += `<ol class="g">${goals.map(g => `<li class="${g.d ? 'd' : ''}">${icon(g.d)}<span>${esc(g.t)}</span></li>`).join('')}</ol>`;
  if (!all && l.hints) { h += l.hints.slice(0, hint).map(t => `<div class="hint">${tx(t)}</div>`).join(''); if (hint < l.hints.length) h += `<button data-a="hint">Підказка${ex && !l.learn ? ' (−5 балів)' : ''}</button>`; }
  if (all && !outer && l.quiz && !quizDone) { if (qOrder.length !== l.quiz.a.length) qOrder = l.quiz.a.map((_, i) => i).sort(() => Math.random() - .5); h += `<h3>Останнє питання</h3><p>${esc(l.quiz.q)}</p><div class="qa">${qOrder.map(i => `<button data-q="${i}">${esc(l.quiz.a[i])}</button>`).join('')}</div>`; }
  if (goals.length && all && !outer && (quizDone || !l.quiz)) h += `<button class="go" data-a="result">${ex ? `Результат: ${score()} зі 100` : 'Підсумок проби'}</button>`;
  $('task').innerHTML = h; const nx = goals.find(g => !g.d); $('goal').textContent = (outer ? 'Проба (залік на паузі)' : l.id === 'free' ? '' : ex ? 'Залік' : 'Проба') + (nx ? '. Далі: ' + nx.t : goals.length ? '. Усе зроблено, результат нижче' : ''); $('goal').hidden = !goals.length; $('bMode').textContent = ex ? 'Залік' : 'Проба'; $('bMode').setAttribute('aria-pressed', ex); $('bMode').hidden = l.id === 'free';
}
function complete() { SND.ok(); if (outer) { toast('У пробі вийшло', 'Тепер натисни «Залік» і повтори те саме на чистому місці.', 'good'); return paint(); } if (app.l.id === 'shift') return shiftDone(); qOrder = []; paint(); if (innerWidth > 1000) $('task').scrollIntoView({ block: 'nearest' }); toast('Роботу зроблено', 'Лишилося одне питання в картці завдання.', 'good'); }
const penList = f => pens.length ? `<ul class="pen">${pens.map(p => `<li><b>−${f(p)}</b><span>${esc(p.t)}${p.k > 1 ? ` (${p.k} рази)` : ''}</span></li>`).join('')}</ul>` : '';
function result() {
  const l = app.l, sc = score(), ex = mode === 'залік', first = !app.ended; app.ended = true; if (first) { if (ex) save.best[l.id] = Math.max(save.best[l.id] || 0, sc); else save.tried[l.id] = 1; persist(); hist3.finish(sc); saveState(); } const nx = LEVELS[LEVELS.indexOf(l) + 1];
  dlg(l.t, `${ex ? `<p class="score">${sc} / 100</p><p>${sc >= 95 ? 'Чисто. Так і працюй на СТО.' : sc >= 70 ? 'Зроблено, але є за що зачепитися. Пройди ще раз без цих помилок:' : 'Машина їде, та ціна зависока. Подивись, де втратив бали:'}</p>${penList(p => p.n * p.k)}` : '<p>Проба вдалася. Тепер зроби те саме на залік: стіл збереться заново, і результат побачить наставник.</p>'}${l.quiz ? `<p class="how">${esc(l.quiz.why)}</p>` : ''}<div class="mt" data-mentor></div><div class="row">${ex ? '' : `<button class="go" data-l="${l.id}" data-md="залік">Здати на залік</button>`}${nx ? `<button class="${ex ? 'go' : ''}" data-brief="${nx.id}">Далі: ${esc(nx.t)}</button>` : '<button data-a="shift">Почати зміну на СТО</button>'}<button data-l="${l.id}" data-md="${mode}">Ще раз</button><button data-a="map">Усі рівні</button></div>`); if (ex && first) mentor.finish(sc);
}
const dlg = (t, b) => { $('dlg').innerHTML = `<div class="dh"><h2>${esc(t)}</h2><button data-a="close">Закрити</button></div><div class="db">${b}</div>`; if (!$('dlg').open) $('dlg').showModal(); $('dlg').scrollTop = 0; mentor.show(); };

// ---------- меню ----------
const passed = i => LEVELS.filter(l => l.ch === i && save.best[l.id] != null).length, total = i => LEVELS.filter(l => l.ch === i).length;
function menu() {
  const s = app.saved, n = LEVELS.filter(l => save.best[l.id] != null).length, note = app.note;
  dlg('Стенд автоелектрика', `${note?.text ? `<div class="note"><b>Від наставника</b><p>${esc(note.text)}</p>${(note.levels || []).map(id => LEVELS.find(l => l.id === id)).filter(Boolean).map(l => `<button data-brief="${l.id}">${esc(l.t)}</button>`).join(' ')}</div>` : ''}<div class="big">${s ? `<button data-a="continue">Продовжити<small>${esc(s.title)}, ${s.mode}${s.ended ? ', завершено' : `, цілей ${s.goals.filter(g => g[0]).length} з ${s.goals.length}`}</small></button>` : ''}<button data-a="map" class="${s ? 'sec' : ''}">Вибрати рівень<small>Здано ${n} з ${LEVELS.length}</small></button></div><div class="menu"><button data-a="shift">Зміна на СТО<small>Випадкова машина без підказок. Здано машин: ${save.shift.cars}</small></button><button data-a="free">Вільний стенд<small>Усі деталі без умов, нічого не рахується</small></button><button data-a="history">Історія й помилки<small>Усі спроби, звіт для наставника</small></button><button data-a="dict">Словник<small>${TERMS.length} термінів простими словами</small></button></div><p class="en">Гра зберігається сама. ${app.linked ? 'Прогрес спільний для телефона й комп’ютера.' : 'Тут прогрес лише в цьому браузері.'}${app.boot ? ` Запуск: ${String(app.boot.sec).replace('.', ',')} с, графіка: ${esc(app.boot.gpu)}${app.boot.safe ? ', спрощений режим' : ''}.` : ''}</p>`);
}
function map() {
  dlg('Вибір рівня', `<p>Число праворуч це найкращий залік. Можна брати будь-який рівень, але розділи йдуть від простого до складного.</p>` + CHAPTERS.map((c, i) => `<h3 class="ch">Розділ ${i + 1}. ${c} <small>${passed(i)} з ${total(i)}</small></h3><div class="lv">${LEVELS.filter(l => l.ch === i).map((l, j) => `<button data-brief="${l.id}"><span>${i + 1}.${j + 1} ${esc(l.t)}</span><small>${esc(l.en)}</small><span class="sc">${save.best[l.id] ?? (save.tried[l.id] ? '<i>проба</i>' : '')}</span></button>`).join('')}</div>`).join('') + `<div class="row" style="margin-top:18px"><button data-a="menu">Меню</button></div>`);
}
function brief(l) { dlg(l.t, `<p class="en">${esc(chapterOf(l))}. ${esc(l.en)}</p><p>${esc(l.story)}</p><div class="big"><button data-l="${l.id}" data-md="проба" class="sec">Проба<small>Клацай і перевіряй. Помилки не рахуються, підказки безкоштовні.</small></button><button data-l="${l.id}" data-md="залік">Залік<small>На оцінку. Помилки побачить наставник. Посеред заліку можна піти в пробу й повернутися.</small></button></div><div class="row"><button data-a="map">Інші рівні</button></div>`); }
function history(open) {
  const L = hist3.list, W = hist3.summary().weakTopics, D = t => new Date(t).toLocaleString('uk-UA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  dlg('Історія й помилки', `<p>${app.linked ? hist3.err ? 'База зараз недоступна, історія збережена в браузері й відправиться пізніше.' : 'Історія пишеться в базу гри за кілька секунд після кожної дії. Звідти її може читати наставник.' : 'Це окремий файл, він не з’єднаний з базою. Скопіюй звіт і встав його наставнику в чат.'}</p><div class="row"><button class="go" data-a="copy">Скопіювати звіт для наставника</button><button data-a="menu">Меню</button></div><h3>Де найчастіше помилка</h3>${W.length ? `<ul class="pen">${W.map(w => `<li><b>${w.count}</b><span>${esc(w.topic)}<small class="u">${esc(w.levels.join('; '))}</small></span></li>`).join('')}</ul>` : '<p>У заліках помилок ще немає.</p>'}<h3>Спроби</h3>${L.length ? L.slice(0, 40).map(a => `<details ${a.id === open ? 'open' : ''}><summary><b>${esc(a.title)}</b> <span>${D(a.start)}. ${a.mode === 'залік' ? 'Залік' : 'Проба'}, ${esc(a.status)}${a.score != null ? `, ${+a.score} зі 100` : ''}${a.mistakes.length ? `, помилок: ${a.mistakes.length}` : ''}</span></summary>${a.mistakes.map(x => `<p class="warn">На ${+x.sec} с: ${esc(x.what)}</p>`).join('')}<ol class="steps">${a.steps.map(s => `<li>${+s.sec} с. ${esc(s.what)}${s.probe ? ' (проба)' : ''}</li>`).join('')}</ol>${(a.mentor || []).map(q => `<p class="how">${esc(q.a)}</p>`).join('')}</details>`).join('') : '<p>Поки порожньо. Пройди перший рівень.</p>'}`);
}
async function copyReport() { const t = hist3.report(); let ok = false; try { await navigator.clipboard.writeText(t); ok = true; } catch { } dlg('Звіт для наставника', `<p>${ok ? 'Скопійовано. Встав у чат проєкту навчання.' : 'Виділи текст і скопіюй його.'}</p><textarea readonly rows="16">${esc(t)}</textarea><div class="row"><button data-a="history">Назад</button></div>`); const a = $('dlg').querySelector('textarea'); a.focus(); a.select(); if (!ok) try { document.execCommand('copy'); } catch { } }
const dict = () => dlg('Словник', `<dl class="dict">${TERMS.map(t => `<dt>${esc(t[0])}</dt><dd>${esc(t[2])}</dd>`).join('')}</dl><div class="row"><button data-a="menu">Меню</button></div>`);
const shiftLevel = i => { const s = SHIFT[i]; return { id: 'shift', t: 'Зміна на СТО', en: `Машина ${save.shift.cars + 1}`, story: s.story + ' ' + s.note, how: 'Робота коштує 1000 грн. Зайві деталі, спалені запобіжники й дроти відраховуються.', acts: s.acts, board: s.board, goals: [{ t: s.goal, ok: s.ok }] }; };
function shift(i) { if (i == null) do i = Math.floor(Math.random() * SHIFT.length); while (i === shiftI); shiftI = i; load(shiftLevel(i), 'залік'); }
function shiftDone() { app.ended = true; const g = Math.max(0, score() * 10), t = Math.round(clock); save.shift.cars++; save.shift.money += g; persist(); hist3.finish(score()); saveState(); paint(); dlg('Машину здано', `<p class="score">+${g} грн</p><p>Час: ${Math.floor(t / 60)} хв ${t % 60} с. Усього машин: ${save.shift.cars}, зароблено ${save.shift.money} грн.</p>${penList(p => p.n * p.k * 10) || '<p>Без жодної зайвої деталі.</p>'}<div class="mt" data-mentor></div><div class="row"><button class="go" data-a="shift">Наступна машина</button><button data-a="menu">Меню</button></div>`); mentor.finish(score()); }
const freeLevel = { id: 'free', t: 'Вільний стенд', en: 'Sandbox', story: 'Акумулятор 12,6 В і набір деталей. Балів немає, ламати можна все.', how: 'Ідеї: дві лампи послідовно; вентилятор через реле; фара дротом 0,35 мм²; поворотник на контакті 87a; світлодіод через резистор.', learn: 1, board: boardFree, goals: [] }, free = () => load(freeLevel);

// ---------- наставник усередині гри ----------
const mentor = app.mentor = {
  api: null, on: false, busy: false, text: '', last: 0, state: '',
  async init() { try { this.api = await window.claude?.use?.('sample'); } catch { } try { this.on = localStorage.getItem(key + '-mentor') === '1'; } catch { } this.draw(); },
  draw() { const el = $('mentor'); el.hidden = !this.api; if (!this.api) return; el.innerHTML = `<div class="row"><h3>Наставник</h3><label><input type="checkbox" id="mAuto" ${this.on ? 'checked' : ''}> сам коментує помилки</label></div><p class="mt" data-mentor></p><form class="row" id="mForm"><input id="mAsk" maxlength="300" placeholder="Спитай про це завдання" aria-label="Питання наставнику"><button>Спитати</button></form>`; this.show(); $('mAuto').onchange = e => { this.on = e.target.checked; try { localStorage.setItem(key + '-mentor', this.on ? '1' : '0'); } catch { } if (this.on) this.ask('Коротко скажи, з чого почати це завдання, не розкриваючи відповідь.'); }; $('mForm').onsubmit = e => { e.preventDefault(); const q = $('mAsk').value.trim(); $('mAsk').value = ''; this.ask(q || 'Я застряг. Дай наступний крок.'); }; },
  show() { document.querySelectorAll('[data-mentor]').forEach(e => { e.textContent = this.text || (e.id || e.tagName === 'P' ? 'Бачить твої дії в цьому завданні. Спитай, або нехай сам коментує помилки.' : ''); }); },
  context() { const a = hist3.cur, c = app.c; return JSON.stringify({ завдання: app.l.t, умова: app.l.story, підказка_теорія: app.l.how, режим: outer ? 'проба посеред заліку' : mode, цілі: goals.map(g => ({ t: g.t, виконано: g.d })), помилки: a?.mistakes.map(m => m.what), промахи_в_пробі: a?.experiments.map(m => m.what), останні_дії: a?.steps.slice(-22).map(s => s.what), прилад: { режим: c.meter.mode, гніздо: c.meter.jack === 'A' ? '10A' : 'VΩ', червоний: c.meter.r && nodeName(c.meter.r), чорний: c.meter.b && nodeName(c.meter.b), показ: $('seg').querySelector('svg')?.getAttribute('aria-label') + ' ' + $('un').textContent }, слабкі_теми: hist3.summary().weakTopics.slice(0, 4).map(w => w.topic + ' × ' + w.count) }); },
  auto(t) { if (this.on && Date.now() - this.last > 20000) this.ask(`Щойно сталося: «${t}». Поясни, чому це трапилось фізично і як робити правильно.`, 1); },
  finish(sc) { this.text = ''; this.show(); if (this.on && hist3.cur?.mistakes.length) this.ask(`Залік завершено, ${sc} зі 100. Розбери помилки: що спільного і що потренувати.`, 1); },
  async ask(q, auto) {
    if (!this.api || this.busy) return; this.busy = true; this.last = Date.now(); this.text = 'Думаю…'; this.show(); const att = hist3.cur, put = t => { this.text = t; this.show(); };
    try {
      const r = await this.api(`Ти наставник з автоелектрики для початківця. Він грає в 3D-стенд, де прокладає дроти й міряє мультиметром. Пиши українською, на «ти», звичайним текстом без розмітки, не більше 70 слів, нормальними термінами й простою мовою, одне нове поняття за раз. Хвали лише за справді правильне. Якщо режим «залік», не називай несправну деталь і готову відповідь, а підкажи наступний вимір. Якщо «проба», можна пояснювати прямо. Не вигадуй того, чого немає в даних.\n\nДані гри: ${this.context()}\n\nПитання: ${q}`, { onText: ({ text }) => put(text), cache: false });
      put(r.text); if (att) { (att.mentor = att.mentor || []).push({ sec: Math.round(att.sec), q: auto ? 'сам' : q, a: r.text.slice(0, 900) }); att.mentor = att.mentor.slice(-12); hist3.touch(att); }
    } catch (e) { put(e?.code === 'rate_limited' ? 'Забагато питань поспіль. Спробуй за хвилину.' : e?.code === 'not_granted' ? 'Доступ до Claude не дозволено, тому я мовчу. Історія все одно пишеться.' : 'Не вийшло відповісти. Спробуй ще раз.'); if (e?.code === 'not_granted') this.on = false; }
    this.busy = false;
  },
};

// ---------- дроти й деталі ----------
const nodeName = n => { if (n === null) return ''; if (n[0] === '~') { const w = app.c.wires[n.slice(1).split('.')[0]]; return 'вільний кінець: ' + wireName(w || {}); } const [id, p] = n.split('.'), c = app.c.comps[id], lab = c.P[p][3]; return c.name + (c.type === 'fuse' ? p === 'a' ? ', верхній контакт' : ', нижній контакт' : c.type === 'res' ? p === 'a' ? ', лівий кінець' : ', правий кінець' : lab ? ', ' + lab : ''); };
const wireName = w => w.name || `дріт ${String(w.mm).replace('.', ',')} мм²`, wireLong = w => `${wireName(w)} (${['a', 'b'].map(e => w[e] ? nodeName(w[e]) : 'вільний кінець').join(' → ')})`, cap = s => s[0].toUpperCase() + s.slice(1);
const redraw = w => { bench.drawWire(w); saveState(); };
function link(a, b) {
  if (a === b) return; SND.plug(); let w = null, e;
  for (const [n, o] of [[a, b], [b, a]]) if (n[0] === '~' && o[0] !== '~') { [, e] = n.slice(1).split('.'); w = app.c.wires[n.slice(1).split('.')[0]]; if (w[e === 'a' ? 'b' : 'a'] === o) return; w[e] = o; fixProbe(n, o); redraw(w); hist.push(() => detach(w, e)); app.log('link'); step(`Під’єднав ${wireLong(w)}`); return inspect(null); }
  if (a[0] === '~' && b[0] === '~') return toast('Не так', 'З’єднай вільний кінець з клемою деталі, а не з іншим вільним кінцем.');
  if (Object.values(app.c.wires).some(x => x.a === a && x.b === b || x.a === b && x.b === a)) return;
  const P = [a, b]; let col = WC[gauge]; if (P.some(n => /^(bat|b30)\.(p|\d)/.test(n))) col = '#c8102e'; if (P.some(n => app.c.comps[n.split('.')[0]].type === 'gnd' || /\.(n|31)$/.test(n))) col = '#6b4226';
  w = app.c.wire(a, b, { mm: gauge, c: col, len: 1 + Math.random() * .3 }); redraw(w); hist.push(() => remove(w)); app.log('wire'); step(`Проклав ${wireLong(w)}`); inspect(null);
}
const fixProbe = (o, n) => { for (const k of ['r', 'b']) if (app.c.meter[k] === o) placeProbe(k, n); };
function detach(w, e) { if (!w[e]) return; const old = w[e], i = bench.pinInfo(old), D = { u: [0, -46], d: [0, 46], l: [-46, 0], r: [46, 0] }[i.dir], jit = (Math.random() - .5) * 30; w['l' + e] = [i.pos.x * 100 + 600 + D[0] + (D[0] ? 0 : jit + 22), i.pos.z * 100 + 360 + D[1] + (D[1] ? 0 : jit + 14)]; w[e] = null; redraw(w); SND.plug(); app.log('detach'); step(`Від’єднав ${wireName(w)} від: ${nodeName(old)}`); inspect({ wire: w }); hist.push(() => { if (!w[e]) { w[e] = old; redraw(w); step('Скасував від’єднання'); } }); }
function remove(w) { if (!app.c.wires[w.id]) return; for (const e of ['a', 'b']) fixProbe(`~${w.id}.${e}`, null); step(`Прибрав ${wireLong(w)}`); delete app.c.wires[w.id]; bench.dropWire(w.id); if (app.c.meter.clamp === w.id) app.c.meter.clamp = null; saveState(); inspect(null); }
function newWire(w) { step(`Замінив ${wireLong(w)}`); if (!w.fault && w.st === 'ok') app.pen(10, `Замінив справний ${wireName(w)}`, 'goodwire', 'Спершу доведи виміром, що дріт несправний: напруга є на початку, а на кінці немає.'); else { SND.ok(); toast('Дріт замінено', 'Старий справді був поганий.', 'good'); } Object.assign(w, { fault: null, st: 'ok', T: T0, smoked: 0 }); redraw(w); app.log('repair'); inspect({ wire: w }); }
function placeProbe(k, n) { app.c.meter[k] = n; bench.setProbe(k, n); mFrame = 0; if (n) SND.plug(); saveState(); }
function setTool(t) { tool = t; bench.tool = t; pend = null; bench.pend(null); document.querySelectorAll('[data-t]').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t)); $('tools').dataset.tool = t; if (sel) inspect(sel); else if (!sel) $('insp').innerHTML = ''; }
const spareWire = w => w.h ? `<button data-w="new" data-id="${w.id}">Замінити дріт</button>` : `<button data-w="del" data-id="${w.id}">Прибрати дріт</button>`;
function onPin(n) {
  if (tool === 'mouse') return inspect({ pin: n });
  if (tool === 'r' || tool === 'b') { placeProbe(tool, n); const o = tool === 'r' ? 'b' : 'r'; inspect(null); setTool(app.c.meter[o] ? 'mouse' : o); return; }
  if (pend && pend !== n) { const p = pend; pend = null; bench.pend(null); return link(p, n); }
  pend = pend === n ? null : n; sel = null; bench.sel(null); bench.pend(pend); $('insp').innerHTML = pend ? `<h3>${esc(nodeName(pend))}</h3><p>Натисни другу клему, і ляже дріт. Ще раз сюди: скасувати.</p>` : '';
}
const INFO = {
  battery: c => c.charger ? 'Зарядний підключений і тримає напругу.' : 'Свинцевий, 12 В. Напругу покаже тільки мультиметр.', fuse: c => c.st === 'ok' ? `${String(c.A).replace('.', ',')} А, ${(FUSE_COL[c.A] || [])[1] || ''}. Перемичка ціла.` : c.st === 'blown' ? 'Перемичка перегоріла.' : c.st === 'test' ? 'Замість запобіжника контрольна лампа 55 Вт. Яскраво: коротке. Тьмяно: струм іде через справне навантаження.' : 'Гніздо порожнє.',
  gnd: c => c.fault === 'rust' ? 'Під болтом рудий наліт.' : 'Болт чистий, затягнутий.', relay: c => c.off ? 'Реле вийняте з гнізда.' : `Котушка 85–86, контакт 30–87. 87a замкнений, коли реле вимкнене.${c.diode ? ' Усередині діод: катод на 86, анод на 85.' : ''}`, lamp: c => `12 В, ${c.W} Вт.${c.b > .02 ? ' Світиться.' : ''}`, module: c => `${c.off ? 'Роз’єм знято.' : 'Роз’єм на місці.'} ${app.c.on?.[c.id] ? 'Індикатор зелений: на зв’язку.' : c.alive ? 'Індикатор червоний: живлення є, зв’язку немає.' : 'Індикатор темний: блок не працює.'}`.replace(/ Індик.*/, s => c.plain ? '' : s),
  switch: c => c.on ? 'Увімкнено.' : 'Вимкнено.', heater: c => `${c.W} Вт.`, starter: () => '30 силовий плюс, 50 команда, 31 маса через корпус.', alternator: () => 'Двигун працює.', fan: () => 'Мотор вентилятора, 12 В.', res: c => `Опір ${c.R >= 1000 ? String(c.R / 1000).replace('.', ',') + ' кОм' : c.R + ' Ω'}. Полярності не має.`, diode: () => 'A анод, K катод (смужка).', led: () => 'A анод (плюс), K катод (мінус). Боїться струму понад 45 мА.', ntc: c => c.off ? 'Роз’єм знято.' : 'Опір падає, коли гріється. Двигун зараз 85 °C.', pot: c => c.off ? 'Роз’єм знято.' : '5V живлення, S сигнал, GND маса датчика.', mos: () => 'G затвор, D стік (до навантаження), S витік (до маси).', ecu: c => c.off ? 'Роз’єм знято.' : app.c.see(c),
};
const PARTS = ['lamp', 'relay', 'led', 'diode', 'res', 'ntc', 'pot', 'mos', 'starter', 'alternator', 'fan', 'heater'];
function inspect(o) {
  if (o?.wire && !app.c.wires[o.wire.id]) o = null; sel = o; bench.sel(o?.pin ? null : o); bench.pend(o?.pin || null); const el = $('insp'); if (!o) { el.innerHTML = ''; return; } let h = '', B = [];
  if (o.pin) {
    const n = o.pin, W = Object.values(app.c.wires).filter(w => w.a === n || w.b === n); h = `<h3>${esc(cap(nodeName(n)))}</h3><p>${W.length ? 'Дротів на клемі: ' + W.length : 'Дротів на клемі немає.'}</p>`;
    for (const w of W) { const e = w.a === n ? 'a' : 'b', q = w[e === 'a' ? 'b' : 'a']; h += `<div class="pw"><span>${esc(cap(wireName(w)))} → ${esc(q ? nodeName(q) : 'вільний кінець')}</span><button data-w="off" data-e="${e}" data-id="${w.id}">Від’єднати</button>${spareWire(w)}</div>`; }
    B.push('<button data-p="wire">Дріт звідси</button><button data-p="r">Червоний щуп</button><button data-p="b">Чорний щуп</button>');
  } else if (o.wire) {
    const w = o.wire; if (app.c.meter.mode === 'clamp') app.c.meter.clamp = w.id; h = `<h3>${esc(cap(wireName(w)))}</h3><p>${w.st === 'burnt' ? 'Перегорів.' : w.st === 'melt' ? 'Ізоляція розплавилась.' : `${['a', 'b'].map(e => w[e] ? esc(nodeName(w[e])) : 'вільний кінець').join(' → ')}`}</p>`;
    for (const e of ['a', 'b']) if (w[e]) B.push(`<button data-w="off" data-e="${e}" data-id="${w.id}">Від’єднати від: ${esc(nodeName(w[e]))}</button>`); B.push(spareWire(w)); if (!w.a || !w.b) h += '<p>Щоб підключити, перетягни вільний кінець на клему.</p>';
  } else if (o.comp) {
    const c = o.comp; h = `<h3>${esc(c.name)}</h3><p id="info">${esc((INFO[c.type] || (() => 'Усі клеми з’єднані між собою.'))(c))}</p>`; if (app.logs) app.log('look:' + c.id);
    const b = (k, t) => B.push(`<button data-c="${k}">${t}</button>`);
    if (c.type === 'switch') b('toggle', c.on ? 'Вимкнути' : 'Увімкнути');
    if (c.type === 'fuse') { if (c.st !== 'out') b('pull', c.st === 'test' ? 'Прибрати контрольну лампу' : 'Вийняти'); if (c.st === 'out' && c.kept) b('back', `Повернути ${c.A} А`); B.push(`<select data-c="fuse" aria-label="Поставити новий запобіжник"><option value="">Поставити новий…</option>${Object.entries(FUSE_COL).sort((a, b) => a[0] - b[0]).map(([a, x]) => `<option value="${a}">${a.replace('.', ',')} А, ${x[1]}</option>`).join('')}</select>`); if (c.st !== 'test') b('test', 'Контрольна лампа'); }
    if (c.type === 'gnd') b('clean', 'Зачистити й затягнути'); if (c.type === 'relay') b('plug', c.off ? 'Вставити реле' : 'Вийняти реле'); if (['module', 'ntc', 'pot', 'ecu'].includes(c.type)) b('plug', c.off ? 'Надіти роз’єм' : 'Зняти роз’єм');
    if (PARTS.includes(c.type)) b('part', 'Замінити на нове'); if (c.type === 'module' && !c.plain || c.type === 'ecu') b('part', 'Замінити блок');
  }
  el.innerHTML = `${h}<div class="row">${B.join('')}</div><button class="x" aria-label="Закрити">×</button>`;
}
function act(k, v) {
  const c = sel?.comp; if (!c) return; const nm = c.name;
  if (k === 'toggle') { c.on = !c.on; SND.click(); step(`${c.on ? 'Увімкнув' : 'Вимкнув'}: ${nm}`); }
  if (k === 'pull') { step(c.st === 'test' ? `Прибрав контрольну лампу з ${nm}` : `Вийняв запобіжник ${nm}`); c.kept = c.st === 'ok'; c.st = 'out'; SND.plug(); } if (k === 'back') { c.st = 'ok'; SND.plug(); step(`Повернув запобіжник ${nm}`); }
  if (k === 'fuse') { if (!v) return; c.A = +v; c.st = 'ok'; c.h = 0; c.peak = 0; c.kept = 1; SND.plug(); step(`Поставив у ${nm} запобіжник ${String(v).replace('.', ',')} А`); if (c.A > c.A0 && !['heat', 'fan'].includes(app.l.id) && (c.was !== undefined || Object.values(app.c.wires).some(w => w.h))) app.pen(10, `Поставив ${String(v).replace('.', ',')} А замість ${String(c.A0).replace('.', ',')} А`, 'fusebig', 'Тепер першим може загорітися дріт, а не запобіжник.'); }
  if (k === 'test') { c.st = 'test'; c.tl = { W: 55, T: 293, b: 0 }; app.log('testlamp'); SND.plug(); step(`Вставив контрольну лампу замість ${nm}`); }
  if (k === 'clean') { step(`Зачистив: ${nm}`); const bad = c.fault; c.fault = null; SND.plug(); toast(bad ? 'Маса зачищена' : 'Маса й так була чиста', bad ? 'Метал до блиску, болт затягнутий.' : 'Балів не знято: зачистити масу ніколи не шкодить.', bad ? 'good' : ''); }
  if (k === 'plug') { c.off = !c.off; SND.plug(); step(`${c.off ? 'Зняв роз’єм' : 'Надів роз’єм'}: ${nm}`); }
  if (k === 'part') { const good = c.fault; step(`Замінив деталь: ${nm}`); Object.assign(c, { fault: null, off: false, outTrip: null, hot: 0 }); if (c.type === 'lamp') c.T = 293; SND.plug(); if (!good) app.pen(c.type === 'module' || c.type === 'ecu' ? 25 : 15, `Замінив справну деталь: ${nm}`, 'goodpart', 'Клієнт заплатив, а машина не поїхала. Спершу доведи, що деталь винна.'); else toast('Деталь замінено', 'Стара справді була несправна.', 'good'); }
  saveState(); bench.sel(sel); inspect(sel);
}

// ---------- події фізики ----------
function oops(h, t, n, what, code) { if (app.l.free || app.l.id === 'free' || app.ended) { step(h); toast(h, t, 'bad'); } else app.pen(n, what, code, t); }
function events() {
  for (const e of app.c.events.splice(0)) {
    app.logs['ev:' + e.type] = clock + 1e-3;
    if (e.type === 'relay') SND.click();
    if (e.type === 'fuse') { SND.pop(); const p = bench.items[e.c.id].g.position.clone(); p.x += .32; p.y = .5; p.z += .4; bench.spark(p, 14); bench.puff(p); oops(`Запобіжник ${e.c.A} А згорів`, `Пройшло ${Math.round(e.I)} А. Він згорів замість дроту, це його робота. Шукай, звідки такий струм.`, 5, `Спалив запобіжник ${e.c.name}, ${e.c.A} А`, 'fuseblow'); }
    if (e.type === 'smoke') { const o = bench.wires[e.w.id]; if (o) bench.spark(o.cv.getPoint(0), 30); noise(6000, .3, .7); step(`Дріт задимів: ${wireLong(e.w)}, ${Math.round(e.I)} А`); toast('Дріт димить!', `${Math.round(e.I)} А через ${String(e.w.mm).replace('.', ',')} мм², уже понад 150 °C. Розривай коло!`, 'bad'); }
    if (e.type === 'melt') oops('Ізоляція розплавилась', 'Дріт перегрівся: струм завеликий для такої товщини.', 15, `Розплавив ізоляцію: ${wireLong(e.w)}`, 'melt'); if (e.type === 'burnt') { const o = bench.wires[e.w.id]; if (o) bench.spark(o.cv.getPoint(.5), 40); SND.pop(); step('Мідь дроту перегоріла'); toast('Мідь перегоріла', 'Дріт розірвало посередині. На машині до цього моменту вже горіла б сусідня проводка.', 'bad'); }
    if (e.type === 'meterfuse') { SND.pop(); bench.spark(bench.pr.r.position, 18); oops('Згорів запобіжник мультиметра', `У гнізді 10A прилад має майже нульовий опір, і крізь нього пішло ${Math.round(e.I)} А. Щоб замінити запобіжник, натисни на гніздо 10A.`, 10, 'Зробив коротке мультиметром у гнізді 10A', 'meter10a'); }
    if (e.type === 'leddead') { SND.pop(); bench.puff(bench.items[e.c.id].g.position.clone().add(new THREE.Vector3(.45, .5, .4))); oops('Світлодіод згорів', `Пройшло ${Math.round(e.I * 1000)} мА. Резистор замалий або його немає. Заміни світлодіод і порахуй опір.`, 10, 'Спалив світлодіод завеликим струмом', 'leddead'); }
    if (e.type === 'lampdead') { SND.pop(); step('Лампа перегоріла'); toast('Лампа перегоріла', 'Завелика напруга.', 'bad'); } if (e.type === 'trip') { step('Вихід блока захистився від короткого'); toast('Блок захистився', `Вихід вимкнено: ${Math.round(e.I)} А. Десь на цьому виході коротке.`, 'bad'); }
    if (sel) inspect(sel); saveState();
  }
}

// ---------- мультиметр ----------
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abfgcd', '-': 'g', O: 'abcdef', L: 'fed', F: 'aefg', U: 'bcdef', S: 'afgcd', E: 'adefg', I: 'bc', V: 'bcdef', ' ': '' };
const SP = { a: 'M5 3h22l-4 5h-14z', b: 'M29 5v22l-5-4v-13z', c: 'M29 31v22l-5-5v-13z', d: 'M5 55h22l-4-5h-14z', e: 'M3 31v22l5-5v-13z', f: 'M3 5v22l5-4v-13z', g: 'M6 29l4-3h12l4 3-4 3h-12z' };
const seg = t => { let x = 0, h = ''; for (const c of t) { if (c === ',') { h += `<circle cx="${x + 1}" cy="54" r="3.2"/>`; x += 6; continue; } h += `<g transform="translate(${x} 0)">${[...(SEG[c] || '')].map(s => `<path d="${SP[s]}"/>`).join('')}</g>`; x += 37; } return `<svg viewBox="0 -1 ${Math.max(60, x)} 60" fill="#141a12" role="img" aria-label="${t}"><g transform="skewX(-4) translate(4 0)">${h}</g></svg>`; };
const MODES = [['off', 'OFF', 'Вимкнено', -124], ['V', 'V⎓', 'Напруга, постійна', -76], ['ohm', 'Ω', 'Опір', -28], ['dio', '<svg viewBox="0 0 30 20" width="30"><path d="M2 10h7M21 10h7M9 3v14l11-7zM21 3v14" stroke="currentColor" stroke-width="2.4" fill="none"/></svg>', 'Діод і продзвонка', 28], ['A', 'A⎓', 'Струм через щупи', 76], ['clamp', 'Кліщі', 'Струм кліщами', 124]];
$('dial').innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48" fill="#11151a"/><g id="knob"><circle cx="50" cy="50" r="42" fill="#2f3741"/><rect x="39" y="6" width="22" height="88" rx="10" fill="#47515d"/><path d="M50 10v20" stroke="#fff" stroke-width="5" stroke-linecap="round"/></g></svg>' + MODES.map(([k, t, n, a]) => `<button data-m="${k}" title="${n}" aria-label="${n}" aria-pressed="false" style="left:${50 + Math.sin(a * Math.PI / 180) * 39}%;top:${50 - Math.cos(a * Math.PI / 180) * 38}%">${t}</button>`).join('');
let shown = '', hold = null, mm = null, soft = null, lcdT = 0, measKey = '', measT = 0;
function fmt(r) { // текст екрана й одиниця
  if (r.t !== undefined) return [r.t === '----' ? '----' : r.t, { V: 'V', A: 'A', 'Ω': 'Ω' }[r.u] || '']; const u = { V: 'V', dio: 'V', A: 'A', clamp: 'A', ohm: 'Ω', 'Ω': 'Ω' }[r.u] || '', a = Math.abs(r.v);
  if (u === 'Ω') return r.v >= 1e6 ? [num(r.v / 1e6, 2), 'MΩ'] : r.v >= 1e3 ? [num(r.v / 1e3, 2), 'kΩ'] : [num(Math.max(0, r.v), a < 100 ? 1 : 0), 'Ω'];
  let t = num(r.v, u === 'A' ? a < 6 ? 3 : 2 : a < 6 ? 3 : 2); if (/^-0,0+$/.test(t)) t = t.slice(1); return [t, u];
}
function meterUI() {
  const M = app.c.meter, r = m; let n = '';
  if (M.mode === 'off') n = 'Прилад вимкнений. Поверни ручку.'; else if (!M.fuse && M.jack === 'A') n = 'Запобіжник приладу згорів, струм не йде. Натисни на гніздо 10A, щоб замінити.'; else if (r.jack) n = M.jack === 'A' ? 'Червоний провід у гнізді 10A. Для вольтів і омів переставити у VΩ, інакше буде коротке!' : 'Для струму перестав червоний провід у гніздо 10A.'; else if (r.live !== undefined) n = 'LIVE: на щупах є напруга. Опір міряють тільки без живлення.'; else if (M.mode === 'clamp') n = M.clamp ? 'Кліщі на дроті: ' + wireName(app.c.wires[M.clamp] || {}) : 'Натисни на дріт, щоб обхопити його кліщами.';
  else if (!M.r || !M.b) n = 'Постав обидва щупи на клеми.'; else n = `Червоний: ${nodeName(M.r)}. Чорний: ${nodeName(M.b)}.${M.mode === 'ohm' ? r.t === 'OL' ? ' Дороги немає: обрив.' : '' : M.mode === 'dio' ? r.t === 'OL' ? ' Струм не проходить.' : r.v < .05 ? ' Пищить: майже нуль опору.' : ' Діод відкритий.' : ''}`;
  let q = r; if (r.t === undefined && !r.idle && M.mode !== 'off') { // справжній прилад «доходить» до цифри й мерехтить останнім знаком
    if (soft === null || Math.abs(soft - r.v) < Math.abs(r.v) * .01 + .005) soft = r.v; else soft += (r.v - soft) * .65; const lsb = r.u === 'Ω' ? 0 : Math.abs(r.v) < 6 ? .001 : .01; q = { ...r, v: soft + (r.v && Math.abs(r.v) > .02 && Math.random() < .35 ? (Math.random() < .5 ? lsb : -lsb) : 0) };
    if (mm) { mm.hi = Math.max(mm.hi, r.v); mm.lo = Math.min(mm.lo, r.v); q = { ...r, v: mm.s === 'MAX' ? mm.hi : mm.lo }; }
  } else soft = null;
  let [t, u] = fmt(q); if (hold) [t, u] = hold; app.lcd = [t, u]; const top = M.mode === 'off' ? '' : [{ V: 'DC', A: 'DC', clamp: 'DC кліщі', ohm: '', dio: 'діод' }[M.mode], 'AUTO', hold && 'HOLD', mm && mm.s].filter(Boolean).join('  '), k = t + u + n + top; if (k !== shown) { shown = k; $('seg').innerHTML = seg(t); $('un').textContent = u; $('mnote').textContent = n; $('li').textContent = top; }
  if (ac) beepO.gain.setTargetAtTime(sound && M.mode === 'dio' && M.jack === 'V' && r.v < .05 && r.t === undefined && M.r && M.b && M.r !== M.b ? .05 : 0, ac.currentTime, .01);
}
function measured(dt) { // записуємо завершений вимір в історію
  const M = app.c.meter, k = [M.mode, M.jack, M.mode === 'clamp' ? M.clamp : M.r + '|' + M.b].join(); if (k !== measKey) { measKey = k; measT = 0; soft = null; if (mm) mm = { hi: -1e9, lo: 1e9, s: mm.s }; return; }
  if (measT < 0) return; measT += dt; if (measT < .9) return; measT = -1; if (M.mode === 'off' || (M.mode === 'clamp' ? !M.clamp : !M.r || !M.b || M.r === M.b)) return; const [t, u] = fmt(m);
  step(`Виміряв (${MODES.find(x => x[0] === M.mode)[2].toLowerCase()}): ${t} ${u}${M.mode === 'clamp' ? `, кліщі на ${wireLong(app.c.wires[M.clamp] || {})}` : `, червоний на ${nodeName(M.r)}, чорний на ${nodeName(M.b)}`}${m.jack ? `. Провід не в тому гнізді (${M.jack === 'A' ? '10A' : 'VΩ'})` : ''}`);
}

// ---------- цикл ----------
let busK = 0, prev = 0;
function tick(dt) {
  const c = app.c, n = Math.max(1, Math.min(10, Math.round(dt / .004))); clock += dt; if (hist3.cur) hist3.cur.sec += dt;
  if (busK++ % 5 === 0) { c.bus(); const g = c.comps.M19; for (const k of Object.values(c.comps)) if (k.type === 'module') k.ignBus = c.on?.[k.id] && g?.ign; if (sel?.comp && busK % 15 === 1) { const e = $('info'), t = e && INFO[sel.comp.type]?.(sel.comp); if (t && e.textContent !== t) e.textContent = t; } } bench.busOn = c.on;
  for (let i = 0; i < n; i++) c.step(dt / n); events(); measured(dt);
  if (mFrame-- <= 0) { mFrame = 8; const r = c.read(); m = r.t !== undefined ? { ...r, v: r.t === 'OL' ? Infinity : NaN } : r; meterUI(); }
  let ch = false; goals.forEach((g, i) => { if (g.d) return; let ok = false; try { ok = !!g.ok(S); } catch (e) { console.warn(app.l.id, g.t, e); } g.h = ok ? g.h + dt : 0; if (g.h > .35) { g.d = true; g.at = clock; ch = true; if (!outer) hist3.goal(i); } });
  if (ch) { SND.goal(); saveState(); if (goals.every(g => g.d)) complete(); else paint(); }
  if (ac) { const h = Object.values(c.wires).some(w => w.T > 140 && w.st !== 'burnt'), s = Object.values(c.comps).reduce((a, k) => a + (k.rpm || 0) + (k.type === 'fan' ? k.w * .3 : 0), 0); sizz.gain.setTargetAtTime(sound && h ? .09 : 0, ac.currentTime, .05); motor.gain.setTargetAtTime(sound ? Math.min(.6, s * .7) : 0, ac.currentTime, .05); }
}
app.tick = tick; app.load = (id, md) => { const l = LEVELS.find(l => l.id === id); if (l) load(l, md || 'залік'); }; app.link = link; app.act = (id, k, v) => { inspect({ comp: app.c.comps[id] }); act(k, v); }; app.probe = (r, b) => { placeProbe('r', r); placeProbe('b', b); }; app.detach = (w, e) => detach(app.c.wires[w], e); app.fixw = w => newWire(app.c.wires[w]); app.shift = shift; app.goals = () => goals; app.pens = () => pens; app.score = score; app.free = free; app.setTry = setMode; app.pin = n => onPin(n); app.tool = () => tool; app.menu = menu; app.result = result; app.writeState = writeState;
function loop(t) { requestAnimationFrame(loop); if (paused || app.stop) return; const dt = Math.min(.04, (t - prev) / 1000 || .016); prev = t; if ($('dlg').open) return void bench.frame(dt, xray); tick(dt); bench.frame(dt, xray); }

// ---------- керування ----------
$('mm').innerHTML = GA.map(g => `<option value="${g}">${String(g).replace('.', ',')} мм²</option>`).join(''); $('mm').onchange = e => { gauge = +e.target.value; bench.color = WC[gauge]; };
document.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { inspect(null); setTool(b.dataset.t); });
$('bUndo').onclick = () => { const f = hist.pop(); if (f) { const n = hist.length; f(); hist.length = n; } }; $('bFit').onclick = () => bench.fit(); const QN = ['Графіка: легка', 'Графіка: середня', 'Графіка: гарна'], qText = () => { $('bQ').textContent = QN[bench.q]; }; app.initQ = () => { let q = null; try { q = localStorage.getItem(key + '-q'); } catch { } if (q !== null && QN[+q]) { bench.auto = false; bench.quality(+q); } qText(); const old = bench.quality.bind(bench); bench.quality = k => { old(k); qText(); }; }; $('bQ').onclick = () => { bench.auto = false; bench.quality((bench.q + 1) % 3); try { localStorage.setItem(key + '-q', bench.q); } catch { } }; $('bIn').onclick = () => bench.zoom(.7); $('bOut').onclick = () => bench.zoom(1.4); $('bSch').onclick = () => { step('Відкрив схему'); dlg('Схема', drawScheme(app.sch)); };
$('bX').onclick = () => { if (!xray && !app.l.learn && !app.logs.xray) { app.log('xray'); app.pen(10, 'Дивився на струм замість вимірів', 'xray', 'На справжній машині струму не видно, тому шукай його приладом.'); } setX(!xray); };
$('bSnd').onclick = e => { sound = !sound; e.currentTarget.setAttribute('aria-pressed', sound); }; $('bRe').onclick = () => { if (outer) outer = null; app.l.id === 'shift' ? load(shiftLevel(shiftI), 'залік') : load(app.l, mode); }; $('bMap').onclick = () => { writeState(); menu(); }; $('goal').onclick = () => $('task').scrollIntoView({ behavior: 'smooth' }); $('bMode').onclick = () => setMode(mode === 'залік' && !outer ? 'проба' : 'залік');
$('dial').onclick = e => { const b = e.target.closest('[data-m]'); if (b) app.setMode(b.dataset.m); };
app.setMode = (k, quiet) => { app.c.meter.mode = k; hold = null; mm = null; if (k === 'clamp' && !quiet) app.c.meter.clamp = sel?.wire?.id || null; document.querySelectorAll('[data-m]').forEach(x => x.setAttribute('aria-pressed', x.dataset.m === k)); $('knob').setAttribute('transform', `rotate(${MODES.find(x => x[0] === k)[3]} 50 50)`); mBtn(); mFrame = 0; if (!quiet) SND.click(); };
app.setJack = (j, quiet) => { app.c.meter.jack = j; document.querySelectorAll('[data-j]').forEach(x => x.setAttribute('aria-pressed', x.dataset.j === j)); mFrame = 0; if (!quiet) { SND.plug(); step(`Червоний провід приладу в гніздо ${j === 'A' ? '10A' : 'VΩ'}`); } };
const mBtn = () => { $('bHold').setAttribute('aria-pressed', !!hold); $('bMM').setAttribute('aria-pressed', !!mm); mFrame = 0; };
$('bHold').onclick = () => { hold = hold ? null : app.lcd; SND.click(); mBtn(); }; $('bMM').onclick = () => { mm = !mm ? { hi: -1e9, lo: 1e9, s: 'MAX' } : mm.s === 'MAX' ? { ...mm, s: 'MIN' } : null; SND.click(); mBtn(); }; $('bLit').onclick = e => { e.currentTarget.setAttribute('aria-pressed', $('lcd').classList.toggle('lit')); SND.click(); };
document.querySelectorAll('[data-j]').forEach(b => b.onclick = () => { if (b.dataset.j === 'A' && !app.c.meter.fuse) { app.c.meter.fuse = true; step('Замінив запобіжник мультиметра'); toast('Запобіжник приладу замінено', 'Тепер обережніше: у 10A щупи став тільки в розрив.'); } app.setJack(b.dataset.j); });
$('insp').onclick = e => { if (performance.now() - bench.tapAt < 400) return; const b = e.target.closest('button'); if (!b) return; const D = b.dataset; if (b.classList.contains('x')) { if (pend) { pend = null; } return inspect(null); } if (D.n) { $('insp').innerHTML = ''; return onPin(D.n); } if (D.p) { const n = sel.pin; if (D.p === 'wire') { inspect(null); setTool('wire'); return onPin(n); } placeProbe(D.p, n); return inspect(null); } const w = D.id ? app.c.wires[D.id] : sel?.wire; if (D.w && !w) return inspect(null); if (D.w === 'off') detach(w, D.e); if (D.w === 'del') remove(w); if (D.w === 'new') newWire(w); if (D.c) act(D.c); };
$('insp').onchange = e => { if (e.target.dataset.c === 'fuse') act('fuse', e.target.value); };
const holdOn = (a, b) => { holding = [a, b]; a.down(S); step(`Натиснув: ${a.t}`); b.setAttribute('aria-pressed', true); }, holdOff = () => { if (!holding) return; holding[0].up(S); holding[1].setAttribute('aria-pressed', false); holding = null; }, tog = (a, b) => { const v = a.tog(S); SND.click(); if (!v) app.c.comps.M09.outTrip = null; b.setAttribute('aria-pressed', !!v); step(`${a.t}: ${v ? 'увімкнув' : 'вимкнув'}`); };
$('acts').addEventListener('pointerdown', e => { const b = e.target.closest('button'), a = b && app.l.acts[b.dataset.i]; if (!a) return; if (a.tog) return tog(a, b); b.setPointerCapture(e.pointerId); holdOn(a, b); }); for (const t of ['pointerup', 'pointercancel', 'keyup', 'blur']) addEventListener(t, holdOff);
$('acts').addEventListener('contextmenu', e => e.preventDefault()); $('acts').addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { const a = app.l.acts[e.target.dataset.i]; if (!a) return; e.preventDefault(); a.tog ? tog(a, e.target) : holdOn(a, e.target); } });
const termShow = i => { const t = TERMS[i]; $('term').innerHTML = `<div class="dh"><h2>${esc(t[0])}</h2><button>Зрозуміло</button></div><div class="db"><p>${esc(t[2])}</p></div>`; $('term').showModal(); }; $('term').onclick = e => { if (e.target === $('term') || e.target.closest('button')) $('term').close(); };
$('task').onclick = e => { const b = e.target.closest('button'); if (!b) return; const D = b.dataset; if (D.term) return termShow(D.term); if (D.md) return setMode(D.md); if (D.a === 'hint') { hint++; if (hist3.cur) hist3.cur.hints++; if (!app.l.learn && scored()) app.pen(5, 'Узяв підказку', 'hint', app.l.hints[hint - 1]); else step('Відкрив підказку'); paint(); saveState(); } if (D.a === 'result') result(); if (D.q) { const ok = +D.q === app.l.quiz.r; b.parentElement.querySelectorAll('button').forEach(x => { x.disabled = true; if (+x.dataset.q === app.l.quiz.r) x.className = 'y'; else if (x === b) x.className = 'n'; }); if (hist3.cur) hist3.cur.quiz = { q: app.l.quiz.q, answered: app.l.quiz.a[+D.q], correct: ok }; step(`Відповів на питання: «${app.l.quiz.a[+D.q]}», ${ok ? 'правильно' : 'неправильно'}`); quizDone = true; if (!ok) app.pen(10, `Неправильна відповідь: «${app.l.quiz.a[+D.q]}»`, 'quiz', app.l.quiz.why); else SND.ok(); saveState(); b.parentElement.insertAdjacentHTML('afterend', `<p class="how">${esc(app.l.quiz.why)}</p><button class="go" data-a="result">${mode === 'залік' ? `Результат: ${score()} зі 100` : 'Підсумок проби'}</button>`); } };
$('dlg').onclick = e => { const g = e.target.closest('g[data-id]'); if (g) { $('dlg').close(); return app.c.comps[g.dataset.id] && inspect({ comp: app.c.comps[g.dataset.id] }); } const b = e.target.closest('button'); if (!b) return; const { a, l, md, brief: br } = b.dataset, V = { map, menu, history, dict, copy: copyReport }; if (br) return brief(LEVELS.find(x => x.id === br)); if (V[a]) return V[a](); $('dlg').close(); const go = () => { if (l) load(LEVELS.find(x => x.id === l), md); if (a === 'shift') shift(); if (a === 'free') free(); if (a === 'continue' && app.saved && (app.saved.att !== hist3.cur?.id || !app.c)) resume(app.saved); }; app.ready ? go() : app.todo = go; };
addEventListener('keydown', e => { if (!app.ready || document.querySelector('dialog[open]') || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); $('bUndo').click(); } if (!e.ctrlKey && !e.metaKey && { 1: 1, 2: 1, 3: 1, 4: 1 }[e.key]) { inspect(null); setTool(['mouse', 'wire', 'r', 'b'][e.key - 1]); } if ((e.key === 'Delete' || e.key === 'Backspace') && sel?.wire && !sel.wire.h) remove(sel.wire); if (e.key === 'Escape') { inspect(null); setTool('mouse'); } });

const css = u => new Promise(r => { if (!u) return r(); const l = document.createElement('link'); l.rel = 'stylesheet'; l.onload = l.onerror = r; l.href = u; document.head.append(l); });
const wait = ms => new Promise(r => setTimeout(r, ms)), lsGet = k => { try { return localStorage.getItem(key + k); } catch { return null; } }, lsSet = (k, x) => { try { x === null ? localStorage.removeItem(key + k) : localStorage.setItem(key + k, x); } catch { } };
const loadText = t => { let p = $('load'); if (!p) { p = document.createElement('p'); p.id = 'load'; $('bench').append(p); } p.textContent = t; };
const GPU_HELP = 'Спробуй відкрити стенд у Chrome. Якщо ти вже в Chrome: Налаштування → Система, увімкни «Використовувати графічне прискорення» й перезапусти браузер.';
async function boot() {
  // меню видно одразу, стенд збирається за ним
  const ui = [...$('app').children].filter(x => x.id !== 'bench'), t0 = performance.now(); ui.push($('zoom')); ui.forEach(x => x.inert = true);
  let s = null; try { s = JSON.parse(lsGet('-state') || 'null'); } catch { } if (!s?.goals || !s.title) s = null; app.saved = s; menu();
  await Promise.race([css(document.documentElement.dataset.fonts).then(() => Promise.all([700, 800].map(w => document.fonts.load(w + ' 20px "Fira Sans Condensed"', 'Маса A')))).catch(() => { }), wait(1200)]);
  await new Promise(r => { requestAnimationFrame(() => setTimeout(r, 30)); setTimeout(r, 300); });
  const q = lsGet('-q'), crashed = lsGet('-boot') === '1'; lsSet('-boot', '1'); // минулий запуск не завершився: тепер найпростіша графіка
  try {
    bench = app.bench = new Bench($('bench'), {
      link, probe: (k, n) => placeProbe(k, n), pin: onPin,
      choose: L => { inspect(null); $('insp').innerHTML = `<h3>Яка саме клема?</h3><div class="row">${L.map(n => `<button data-n="${esc(n)}">${esc(nodeName(n))}</button>`).join('')}</div><button class="x" aria-label="Закрити">×</button>`; },
      pick: h => { if (pend) { pend = null; bench.pend(null); } if (h?.comp?.type === 'switch') { inspect(h); if (!h.comp.hold) act('toggle'); return; } if (tool === 'r' || tool === 'b') setTool('mouse'); inspect(h); },
      lost: () => loadText('Відеокарта перервала малювання. Зачекай кілька секунд, а якщо стіл не повернеться, онови сторінку. Гра збережена.'), back: () => $('load')?.remove(),
    }, { safe: crashed, q: q !== null && [0, 1, 2].includes(+q) ? +q : undefined });
    app.initQ(); if (!(s && resume(s))) { load(LEVELS.find(l => l.id === save.last) || LEVELS[0], 'проба'); app.saved = null; clearTimeout(stTm); } else app.saved = s;
    await bench.prepare((i, n) => loadText(`Збираю стенд: ${i} з ${n}`));
  } catch (e) { console.error(e); lsSet('-boot', null); $('dlg').close(); loadText(`Не вдалося запустити 3D. ${GPU_HELP} Причина: ${String(e.message || e).slice(0, 160)}`); app.failed = true; return; }
  if (!bench.lost) $('load')?.remove(); lsSet('-boot', null); ui.forEach(x => x.inert = false);
  app.boot = { sec: Math.round((performance.now() - t0) / 100) / 10, gpu: bench.gpu, safe: crashed }; requestAnimationFrame(loop); app.ready = true;
  if (app.todo) { const f = app.todo; app.todo = null; f(); } else if ($('dlg').open && $('dlg').querySelector('[data-a=dict]')) menu(); mentor.init();
  if (/swiftshader|llvmpipe|software|basic render/i.test(bench.gpu)) toast('Браузер малює без відеокарти', 'Через це стенд повільний. ' + GPU_HELP);
  try { // прогрес, історія і стан столу між пристроями
    const db = await window.claude?.use?.('db'), user = await window.claude?.use?.('user'), id = user && await user.id(); if (!db || !id) return; const path = 'data/users/' + id, col = db.collection(path), doc = col.doc('progress'), s = await doc.get(); if (s.exists) { const d = s.data(); for (const k in d.best || {}) save.best[k] = Math.max(save.best[k] || 0, d.best[k]); for (const k in d.tried || {}) save.tried[k] = 1; if ((d.shift?.cars || 0) > save.shift.cars) save.shift = { ...d.shift }; } else if (s.metadata?.fromCache) return;
    const writer = (dc, pick) => { let busy = false, next = null; return async v => { next = v || 1; if (busy) return; busy = true; while (next) { const x = next; next = null; try { await dc.set(plain(pick(x))); } catch { } } busy = false; }; };
    remote = writer(doc, () => ({ best: save.best, tried: save.tried, shift: save.shift })); persist(); app.linked = true;
    const sd = col.doc('state'), far = await sd.get(), F = far.exists && far.data(), fresh = !hist3.cur?.steps.length || $('dlg').open; if (F?.json && (!app.saved || F.at > app.saved.at) && fresh) { try { app.saved = JSON.parse(F.json); } catch { } }
    await hist3.connect(db, path); let wait = 0; const put = writer(sd, x => ({ at: x.at, title: x.title, mode: x.mode, json: JSON.stringify(x) })); stateDoc = x => { clearTimeout(wait); wait = setTimeout(() => put(x), 2500); };
    col.doc('note').onSnapshot(n => { if (!n.exists) return; const d = n.data(); app.note = { text: String(d.text || '').slice(0, 1500), levels: Array.isArray(d.levels) ? d.levels : [] }; if ($('dlg').open && $('dlg').querySelector('[data-a=dict]')) menu(); else if (d.at && d.at !== save.noteAt) toast('Нова порада від наставника', 'Відкрий меню, щоб прочитати.'); save.noteAt = d.at; });
    if ($('dlg').open && $('dlg').querySelector('[data-a=dict]')) menu();
  } catch (e) { console.warn('progress', e); }
}
boot();
}

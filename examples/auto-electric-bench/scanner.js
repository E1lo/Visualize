// Навчальний сканер: порядок екранів і назви кнопок як у VCDS, рядки кодування вигадані.
const BITS = { M17: { 1: { 0: 'Staging active: тест стрілок при ввімкненні запалювання' }, 4: { 2: 'Навчальна функція: нагадування про ремінь (безпека, не чіпати)' } } };
const hexBytes = s => s.match(/../g) || [];
class Scanner {
  constructor(app) { this.a = app; this.note = []; this.dtc = {}; this.el = document.getElementById('pc'); this.el.addEventListener('close', () => { this.open = this.el.open; }); this.el.addEventListener('click', e => this.click(e)); this.el.addEventListener('input', e => this.input(e)); }
  reset(l) { this.note = []; this.dtc = {}; this.last = null; this.view = 'main'; this.old = l.oldscan; this.open = false; if (this.el.open) this.el.close(); }
  get mods() { return Object.values(this.a.c.comps).filter(c => c.type === 'module'); }
  link() { const b = this.a.c.bus(); if (!b || !b.on[b.gw.id] || !b.gw.ign) return null; return b; }
  // пам'ять помилок оновлюється постійно, як у справжніх блоках
  watch() {
    const b = this.link(); if (!b) return; const now = {}, set = (m, k, t) => { now[m + k] = { m, t }; };
    for (const m of this.mods) if (!m.gw && !b.on[m.id]) set(b.gw.id, m.id, `Блок ${m.addr} ${m.name}: немає зв’язку (No Communications)`);
    for (const m of this.mods) if (b.on[m.id]) { if (/^0+$/.test(m.coding)) set(m.id, 'cod', 'Блок керування не закодований (Not Coded)'); if (m.wrong) set(m.id, 'pn', 'Блок керування не підходить до цієї машини (Incorrect Part)'); if (m.out && m.outTrip) set(m.id, 'out', 'Правий поворотник: коротке на масу (Short to Ground)'); else if (m.out && m.openLoad) set(m.id, 'out', 'Правий поворотник: обрив або коротке на плюс (Open or Short to Plus)'); }
    for (const k in now) { const d = this.dtc[k]; if (!d) this.dtc[k] = { ...now[k], st: 1, n: 1 }; else { if (!d.st) d.n++; d.st = 1; } }
    for (const k in this.dtc) if (!now[k]) this.dtc[k].st = 0;
  }
  faults(id) { return Object.values(this.dtc).filter(d => d.m === id); }
  show(v) { this.view = v || this.view; if (!this.el.open) this.el.showModal(); this.open = true; this.draw(); }
  scan() {
    this.watch(); const b = this.link(), A = this.a; let st = 0, any = 0, dead = 0; const L = [];
    for (const m of this.mods) { const on = b.on[m.id], f = this.faults(m.id); if (!on) dead++; L.push({ m, on, f: f.map(d => ({ ...d })), coding: m.coding, pn: m.pn, blink: m.adapt?.blink }); f.forEach(d => { any++; if (d.st) st++; }); }
    this.last = { L, at: Date.now(), saved: false }; A.log('scan'); if (!dead && !st) { A.log('scanok'); if (!any) A.log('scanclean'); if (A.logs['write'] && A.logs['write'] < A.now()) A.log('finalscan'); }
  }
  esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  draw() {
    const A = this.a, b = this.link(), top = t => `<div class="dh"><h2>${t}</h2>${this.view === 'main' ? '' : '<button data-a="back">Назад</button>'}<button data-a="close">Закрити</button></div><div class="win">`;
    const v = A.c.comps.bat.type ? A.c.v('bat.p', 'bat.n').toFixed(1).replace('.', ',') : ''; let h = '';
    const m = this.mod && A.c.comps[this.mod];
    if (this.view !== 'main' && this.view !== 'old' && this.view !== 'note' && !b) this.view = 'main';
    if (this.view === 'main') h = top('Сканер (навчальний)') + (b ? `<p>Зв’язок зі шлюзом є. Бортова напруга ${v} В.${A.c.comps.bat.charger ? ' Зарядний підключений.' : ''}</p>` : '<p class="warn">Шлюз не відповідає. Перевір живлення, масу і запалювання.</p>') +
      `<div class="menu"><button data-a="auto" ${b ? '' : 'disabled'}>Auto-Scan<small>Опитати всі блоки</small></button><button data-a="select" ${b ? '' : 'disabled'}>Select<small>Вибрати блок</small></button><button data-a="note">Блокнот (${this.note.length})<small>Твої записані значення</small></button>${this.old ? '<button data-a="old">Старий автоскан<small>Збережений місяць тому</small></button>' : ''}</div><p class="u">Назви кнопок як у VCDS. Коди й номери деталей навчальні, у реальну машину їх не вводять.</p>`;
    if (this.view === 'auto') h = top('Auto-Scan') + `<div class="log">${this.last.L.map(r => `Адреса ${r.m.addr}: ${this.esc(r.m.name)}\n` + (r.on ? `  Номер деталі: ${r.pn}\n  Кодування: ${r.coding}\n` + (r.f.length ? r.f.map(d => `<span class="${d.st ? 'e' : ''}">  ${this.esc(d.t)}\n    ${d.st ? 'Статична (Static), є зараз' : 'Спорадична (Intermittent), зараз немає'}, частота ${d.n}</span>`).join('\n') : '<span class="o">  Помилок немає (No fault code found)</span>') : '<span class="e">  Не відповідає (Cannot be reached)</span>')).join('\n\n')}</div><div class="row"><button class="go" data-a="save" ${this.last.saved ? 'disabled' : ''}>${this.last.saved ? 'Збережено' : 'Save: зберегти у файл'}</button><button data-a="auto">Повторити скан</button></div>`;
    if (this.view === 'old') h = top('Автоскан, збережений місяць тому') + `<div class="log">${this.mods.map(m => `Адреса ${m.addr}: ${this.esc(m.name)}\n  Номер деталі: СТЕНД-${m.addr}-B\n  Кодування: ${COD[m.id] || '34000E'}\n<span class="o">  Помилок немає</span>`).join('\n\n')}</div><button class="go" data-a="oldnote">Кодування блока 09 у блокнот</button>`;
    if (this.view === 'note') h = top('Блокнот') + (this.note.length ? `<div class="log">${this.note.map(n => this.esc(n.t)).join('\n')}</div>` : '<p>Порожньо. Перед будь-якою зміною сюди записують старе значення.</p>');
    if (this.view === 'select') h = top('Select: вибери блок') + `<div class="menu">${this.mods.map(m => `<button data-a="mod" data-m="${m.id}">${m.addr} ${this.esc(m.name)}<small>${b.on[m.id] ? 'відповідає' : 'не відповідає'}</small></button>`).join('')}</div>`;
    if (this.view === 'mod') h = top(`${m.addr} ${this.esc(m.name)}`) + `<p>Номер деталі: <b>${m.pn}</b>. ${m.login ? 'Доступ відкрито.' : ''}</p><div class="menu"><button data-a="codes">Fault Codes – 02<small>Помилки блока</small></button><button data-a="coding">Coding – 07<small>Довге кодування</small></button><button data-a="sec">Security Access – 16<small>Доступ за кодом</small></button><button data-a="adapt">Adaptation – 10<small>Налаштування зі значенням</small></button></div>`;
    if (this.view === 'codes') { const f = this.faults(m.id); h = top(`${m.addr}: Fault Codes – 02`) + `<div class="log">${f.length ? f.map(d => `<span class="${d.st ? 'e' : ''}">${this.esc(d.t)}\n  ${d.st ? 'Статична (Static)' : 'Спорадична (Intermittent)'}, частота ${d.n}</span>`).join('\n\n') : '<span class="o">Помилок немає</span>'}</div><button data-a="clear">Clear Codes – 05: стерти</button>`; }
    if (this.view === 'sec') h = top(`${m.addr}: Security Access – 16`) + `<p>Введи код доступу. Для блока 09 у твоїй шпаргалці MQB це 31347.</p><div class="row"><input id="sec" inputmode="numeric" maxlength="5" aria-label="Код доступу" autocomplete="off"><button class="go" data-a="dosec">Do It!</button></div><p id="smsg" class="warn"></p>`;
    if (this.view === 'adapt') h = top(`${m.addr}: Adaptation – 10`) + (m.adapt ? `<p>Канал: <b>Turn signal control – Komfortblinken Blinkzyklen</b><span class="u">Кількість комфортних блимань поворотника</span></p><p>Збережене значення (Stored value): <b>${m.adapt.blink}</b></p><div class="row"><button data-a="noteA">У блокнот</button><label>Нове значення <select id="ad">${[2, 3, 4, 5].map(x => `<option ${x === (this.ad || m.adapt.blink) ? 'selected' : ''}>${x}</option>`).join('')}</select></label><button class="go" data-a="doA">Do It!</button></div><p id="smsg" class="warn"></p>` : '<p>На стенді цей блок не має каналів адаптації.</p>');
    if (this.view === 'coding') { const mine = this.note.filter(n => n.m === m.id && n.code); h = top(`${m.addr}: Coding – 07`) + `<p>Зараз у блоці: <b>${m.coding}</b></p><div class="row"><button data-a="noteC">У блокнот</button><button data-a="help">Long Coding Helper</button>${mine.length ? '<button data-a="paste">Вставити з блокнота</button>' : ''}</div><p><label for="cod">Новий рядок, ще не записаний:</label><input id="cod" class="code" value="${this.buf}" autocomplete="off" spellcheck="false" maxlength="${m.coding.length}"></p><div class="row"><button class="go" data-a="doC">Do It!</button><span class="u">Тільки ця кнопка пише в блок</span></div><p id="smsg" class="warn"></p>`; }
    if (this.view === 'help') { const B = hexBytes(this.buf), i = this.by, val = parseInt(B[i], 16); h = top(`${m.addr}: Long Coding Helper`) + `<p>Байти рахують з нуля. Вибраний байт ${i}: <b>${B[i]}</b></p><div class="by">${B.map((x, k) => `<button data-a="by" data-k="${k}" aria-pressed="${k === i}">${k}: ${x}</button>`).join('')}</div><div class="bits">${[0, 1, 2, 3, 4, 5, 6, 7].map(k => `<label><input type="checkbox" id="bit${k}" data-k="${k}" ${val >> k & 1 ? 'checked' : ''}> Біт ${k}: ${BITS[m.id]?.[i]?.[k] || 'опису немає'}</label>`).join('')}</div><button data-a="exit">Exit: закрити помічник</button>`; }
    if (this.view === 'write') h = top('Запис у блок…') + `<p>Не вимикай запалювання і не відкривай двері. Бортова напруга ${v} В.</p><div class="bar"><i style="width:${this.pr}%"></i></div>`;
    if (this.view === 'done') h = top(this.res.ok ? 'Прийнято блоком' : 'Помилка запису') + `<p class="${this.res.ok ? '' : 'warn'}">${this.res.t}</p><button class="go" data-a="back">Далі</button>`;
    this.el.innerHTML = h + '</div>';
  }
  msg(t) { const e = document.getElementById('smsg'); if (e) e.textContent = t; }
  write(m, fn, okT) {
    const A = this.a, bat = A.c.comps.bat; m.writing = 1; this.pr = 0; this.show('write'); A.penOrder(m);
    let bad = false; const t = setInterval(() => {
      this.pr += 4; const u = A.c.v(m.id + '.30', m.id + '.31'); if (u < 12.3 && !bat.charger) bad = true; const i = this.el.querySelector('.bar i'); if (i) i.style.width = this.pr + '%';
      const lost = !m.alive || !this.link() || !this.a.c.on[m.id]; if (this.pr < 100 && !lost && !(bad && this.pr > 60)) return; clearInterval(t); m.writing = 0; if (A.c.comps[m.id] !== m) return;
      if (lost || bad) { m.fault = 'bricked'; this.res = { ok: 0, t: `Напруга під час запису впала (${u.toFixed(1).replace('.', ',')} В). Запис обірвався, блок завис і більше не відповідає. На роботі це нова деталь за рахунок СТО. Підключай зарядний до початку і почни завдання спочатку.` }; A.pen(25, 'Запис без стабільного живлення вбив блок'); A.snd('bad'); }
      else { fn(); A.log('write'); A.log('write:' + m.id); this.res = { ok: 1, t: okT }; A.snd('ok'); }
      this.show('done');
    }, 90);
  }
  input(e) { const t = e.target, m = this.a.c.comps[this.mod]; if (t.id === 'cod') this.buf = t.value.toUpperCase(); if (t.id === 'ad') this.ad = +t.value; if (t.dataset.k && t.type === 'checkbox') { const B = hexBytes(this.buf); let x = parseInt(B[this.by], 16); x ^= 1 << +t.dataset.k; B[this.by] = x.toString(16).toUpperCase().padStart(2, '0'); this.buf = B.join(''); this.draw(); document.getElementById(t.id)?.focus(); } }
  click(e) {
    const b = e.target.closest('button'); if (!b || b.disabled) return; const a = b.dataset.a, A = this.a, m = A.c.comps[this.mod];
    const P = { auto: 'main', select: 'main', old: 'main', note: 'main', mod: 'select', codes: 'mod', coding: 'mod', sec: 'mod', adapt: 'mod', help: 'coding', done: this.ret || 'mod' };
    if (this.view === 'write') return; if (a === 'close') return this.el.close(); if (a === 'back' || a === 'exit') return this.show(P[this.view] || 'main');
    if (a === 'auto') { this.scan(); return this.show('auto'); }
    if (a === 'save') { this.last.saved = true; A.log('savescan'); return this.draw(); }
    if (a === 'mod') { if (!A.c.bus().on[b.dataset.m]) return A.toast('Блок не відповідає', 'Спершу живлення, маса і шина цього блока.', 'bad'); this.mod = b.dataset.m; this.ad = 0; return this.show('mod'); }
    if (a === 'coding') { if (!m.coding) return; this.buf = m.coding; this.by = 0; }
    if (a === 'by') { this.by = +b.dataset.k; return this.draw(); }
    if (a === 'clear') { if (this.faults(m.id).some(d => d.st)) A.pen(10, 'Стер статичну помилку до того, як усунув причину'); for (const k in this.dtc) if (this.dtc[k].m === m.id) delete this.dtc[k]; m.openLoad = false; m.outTrip = null; A.log('clear'); return this.draw(); }
    if (a === 'dosec') { const v = document.getElementById('sec').value.trim(); if (m.id === 'M09' && v === '31347') { m.login = true; return this.show('mod'); } return this.msg('Код не підійшов.'); }
    if (a === 'noteA') { this.note.push({ m: m.id, t: `09, Komfortblinken Blinkzyklen, було: ${m.adapt.blink}` }); A.log('backup:' + m.id); return A.toast('Записано в блокнот', 'Тепер є куди повернутися.', 'good'); }
    if (a === 'noteC') { this.note.push({ m: m.id, code: m.coding, t: `${m.addr} ${m.pn}, кодування: ${m.coding}` }); A.log('backup:' + m.id); this.draw(); return A.toast('Записано в блокнот', 'Адреса, номер деталі й увесь рядок.', 'good'); }
    if (a === 'oldnote') { this.note.push({ m: 'M09', code: COD.M09, t: `09 СТЕНД-09-B, зі старого скану: ${COD.M09}` }); A.log('backup:M09'); return this.show('note'); }
    if (a === 'paste') { this.buf = this.note.filter(n => n.m === m.id && n.code)[0].code; return this.draw(); }
    if (a === 'doA') { if (!m.login) return this.msg('Доступ закрито. Спершу Security Access – 16.'); const v = +document.getElementById('ad').value; this.ret = 'adapt'; return this.write(m, () => { m.adapt.blink = v; }, `Нове значення ${v}. Тепер перевір функцію на машині, а не лише в сканері.`); }
    if (a === 'doC') { const v = this.buf; if (!/^[0-9A-F]+$/.test(v) || v.length !== m.coding.length) return this.msg('Довжина або символи не ті. Рядок має складатися лише з 0–9 та A–F і бути такої ж довжини.'); this.ret = 'coding'; if (m.id === 'M17' && (parseInt(v.slice(8, 10), 16) ^ parseInt(COD.M17.slice(8, 10), 16)) & 4) A.pen(20, 'Записав біт за номером з форуму, не прочитавши його назву'); return this.write(m, () => { m.coding = v; }, 'Кодування записано. Перевір функцію і зроби повторний автоскан.'); }
    this.show(a);
  }
}

// Історія навчання: спроби, помилки, кроки. Зберігається в браузері й у базі артефакта, щоб її читав наставник.
const TOPICS = {
  meter10a: 'Мультиметр: червоний провід у гнізді 10A', fusebig: 'Завеликий номінал запобіжника', fuseblow: 'Спалений запобіжник', melt: 'Розплавлений дріт', goodpart: 'Заміна справної деталі', goodwire: 'Заміна справного дроту',
  xray: 'Дивився на струм замість вимірів', hint: 'Узяв підказку', quiz: 'Неправильна відповідь на питання', leddead: 'Спалений світлодіод',
};
const GUIDE = 'Історія гри «Стенд автоелектрика». mode: «залік» означає спробу на оцінку, помилки в mistakes справжні. mode: «проба» означає вільні експерименти, їхні промахи лежать в experiments і НЕ є помилками. steps це дії по порядку, sec секунди від початку, probe: true позначає кроки всередині паузи «проба» під час заліку. status: «триває», «завершено», «кинуто».';
class History {
  constructor(key) {
    this.key = key; this.list = []; this.cur = null; this.db = null; this.dirty = new Set(); this.on = () => { };
    try { this.list = JSON.parse(localStorage.getItem(key + '-hist') || '[]'); } catch { }
    if (!Array.isArray(this.list)) this.list = [];
    addEventListener('visibilitychange', () => { if (document.hidden) this.flush(); }); addEventListener('pagehide', () => this.flush());
  }
  open(l, mode, chapter) { // нова спроба; у списку з'явиться після першої дії
    this.close(); this.cur = { id: new Date().toISOString().replace(/\D/g, '').slice(0, 14) + Math.random().toString(36).slice(2, 5), level: l.id, title: l.id === 'shift' ? 'Зміна на СТО: ' + l.story : l.t, chapter, mode, status: 'триває', start: new Date().toISOString(), sec: 0, goals: l.goals.map(g => ({ t: g.t, doneSec: null })), mistakes: [], experiments: [], steps: [], hints: 0 };
  }
  resume(id) { const a = this.list.find(a => a.id === id); if (!a) return false; this.close(); this.cur = a; a.status = 'триває'; return true; }
  close() { const a = this.cur; if (a && a.steps.length && a.status === 'триває') { a.status = 'кинуто'; this.touch(a); } this.cur = null; }
  step(what, probe) { const a = this.cur; if (!a || a.status === 'завершено') return; const s = { sec: Math.round(a.sec), what }; if (probe) s.probe = true; a.steps.push(s); if (a.steps.length > 160) a.steps.splice(20, 1); this.touch(a); }
  miss(m, probe) { const a = this.cur; if (!a || a.status === 'завершено') return; const free = probe || a.mode === 'проба'; (free ? a.experiments : a.mistakes).push({ sec: Math.round(a.sec), ...m }); a.steps.push({ sec: Math.round(a.sec), what: (free ? 'Промах у пробі: ' : 'ПОМИЛКА: ') + m.what, ...(probe ? { probe: true } : {}) }); this.touch(a); }
  goal(i) { const a = this.cur; if (!a?.goals[i]) return; a.goals[i].doneSec = Math.round(a.sec); a.steps.push({ sec: Math.round(a.sec), what: 'Виконав ціль: ' + a.goals[i].t }); this.touch(a); }
  finish(score) { const a = this.cur; if (!a) return; a.status = 'завершено'; a.end = new Date().toISOString(); if (a.mode === 'залік') a.score = score; this.touch(a); this.flush(); }
  touch(a) {
    a.updated = new Date().toISOString(); if (!this.list.includes(a)) { this.list.unshift(a); this.list.length = Math.min(this.list.length, 80); }
    this.dirty.add(a.id); clearTimeout(this.tm); const wait = Math.max(300, 2500 - Math.min(2200, Date.now() - (this.lastFlush || 0) - 2500)); this.tm = setTimeout(() => this.flush(), wait); // майже в реальному часі
  }
  summary() {
    const ex = this.list.filter(a => a.mode === 'залік'), by = {}, L = {};
    for (const a of ex) for (const m of a.mistakes) { const b = by[m.code] = by[m.code] || { topic: TOPICS[m.code] || m.code, count: 0, levels: [], last: '' }; b.count++; if (!b.levels.includes(a.title)) b.levels.push(a.title); if (a.start > b.last) b.last = a.start; }
    for (const a of [...this.list].reverse()) if (a.level !== 'free' && a.level !== 'shift') { const o = L[a.level] = L[a.level] || { title: a.title, exams: 0, tries: 0, best: null, last: null, lastMistakes: [] }; if (a.mode === 'залік') { o.exams++; if (a.score != null) { o.best = Math.max(o.best ?? 0, a.score); o.last = a.score; } o.lastMistakes = a.mistakes.map(m => m.what); } else o.tries++; }
    return { guide: GUIDE, updated: new Date().toISOString(), weakTopics: Object.values(by).sort((a, b) => b.count - a.count), levels: L, shift: { cars: ex.filter(a => a.level === 'shift' && a.score != null).length }, recent: this.list.slice(0, 12).map(a => ({ id: a.id, title: a.title, mode: a.mode, status: a.status, score: a.score ?? null, mistakes: a.mistakes.length, start: a.start })) };
  }
  async flush() {
    this.lastFlush = Date.now(); clearTimeout(this.tm); try { localStorage.setItem(this.key + '-hist', JSON.stringify(this.list)); } catch { this.list.length = Math.min(this.list.length, 30); }
    if (!this.db || this.busy || !this.dirty.size) return; this.busy = true; const ids = [...this.dirty]; this.dirty.clear();
    try { for (const id of ids) { const a = this.list.find(a => a.id === id); if (a) await this.db.collection(this.path + '/lists/attempts').doc(id).set(JSON.parse(JSON.stringify(a))); } await this.db.collection(this.path).doc('summary').set(JSON.parse(JSON.stringify(this.summary()))); this.err = null; } catch (e) { this.err = e; ids.forEach(i => this.dirty.add(i)); setTimeout(() => this.flush(), 20000); }
    this.busy = false; this.on(); if (this.dirty.size && !this.err) this.touch(this.list.find(a => this.dirty.has(a.id)) || this.list[0]);
  }
  async connect(db, path) {
    this.path = path; const s = await db.collection(path + '/lists/attempts').orderBy('start', 'desc').limit(80).get(), have = new Map(this.list.map(a => [a.id, a])), far = new Set();
    for (const d of s.docs) { const a = JSON.parse(JSON.stringify(d.data())); far.add(a.id); const b = have.get(a.id); if (!b) this.list.push(a); else if (b !== this.cur && (a.updated || '') > (b.updated || '')) Object.assign(b, a); }
    this.list.sort((a, b) => a.start < b.start ? 1 : -1); this.db = db; for (const a of this.list) if (!far.has(a.id)) this.dirty.add(a.id); this.flush();
  }
  report(n = 15) { // текст, який можна вставити наставнику в чат
    const S = this.summary(), D = t => new Date(t).toLocaleString('uk-UA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    let t = `# Звіт гри «Стенд автоелектрика», ${D(new Date())}\n\nЗалік це спроба на оцінку, помилки справжні. Проба це вільні експерименти, промахи там помилками не вважай.\n\n## Слабкі теми (тільки заліки)\n` + (S.weakTopics.map(w => `- ${w.topic}: ${w.count}. Завдання: ${w.levels.join('; ')}`).join('\n') || '- поки немає') + '\n\n## Завдання\n' + (Object.values(S.levels).map(l => `- ${l.title}: заліків ${l.exams}, проб ${l.tries}, найкраще ${l.best ?? 'ще немає'}, востаннє ${l.last ?? 'немає'}`).join('\n') || '- ще немає') + '\n\n## Останні спроби\n';
    for (const a of this.list.slice(0, n)) t += `\n### ${a.title} (${a.mode}, ${a.status}${a.score != null ? ', ' + a.score + ' зі 100' : ''}), ${D(a.start)}, ${Math.round(a.sec / 60)} хв\n` + (a.mistakes.length ? 'Помилки:\n' + a.mistakes.map(m => `- на ${m.sec} с, під час «${m.goal || 'після цілей'}»: ${m.what}`).join('\n') + '\n' : a.mode === 'залік' ? 'Без помилок.\n' : '') + (a.goals.some(g => g.doneSec == null) && a.goals.length ? 'Не виконав: ' + a.goals.filter(g => g.doneSec == null).map(g => g.t).join('; ') + '\n' : '') + 'Останні дії: ' + a.steps.slice(-14).map(s => s.what).join(' → ') + '\n';
    return t;
  }
}

// Словник: показуємо пояснення, коли натиснути на термін у тексті
const TERMS = [
  ['Напруга', 'напруг[аиоуі]ю?', 'Voltage, вольти (В). Тиск, який штовхає струм. Її міряють між двома точками. Здоровий акумулятор у спокої: 12,4–12,7 В.'],
  ['Струм', 'струм(?:у|ом|и|ами)?', 'Current, ампери (А). Скільки електрики тече крізь дріт щосекунди, як потік води в шлангу. Щоб його поміряти, прилад вставляють у розрив або обхоплюють дріт кліщами.'],
  ['Опір', 'оп(?:ір|ору|ором|орі)', 'Resistance, оми (Ω). Наскільки важко струму пройти. Дріт має майже 0 Ω, обрив має нескінченність (OL).'],
  ['Закон Ома', 'закон[а-яіїє]* ома', 'Струм = напруга / опір. 12 В на 6 Ω дають 2 А. Звідси ж: напруга = струм × опір.'],
  ['Коротке замикання', 'коротк(?:е|ого|им|ому)(?: замикання[а-яіїє]*)?', 'Short circuit. Шлях від плюса до мінуса без навантаження. Опору майже немає, тому струм злітає до сотень ампер.'],
  ['Обрив', 'обр(?:ив|иву|ивом|ивів|івана|іваний|ваний)[а-яіїє]*', 'Open circuit. Дорога для струму перервана: перебитий дріт, перегоріла нитка, зіпсований контакт.'],
  ['Просадка напруги', 'просадк[а-яіїє]*', 'Voltage drop. Вольти, які губляться на дроті або контакті, коли тече струм. Норма до 0,2 В на дріт і до 0,1 В на масу. Без струму просадки не видно.'],
  ['Маса', 'мас[аиоуі](?:ю|ми)?', 'Ground, клема 31. Мінус акумулятора, з’єднаний з кузовом. Споживач віддає струм на кузов, тому дріт назад до акумулятора не потрібен.'],
  ['Запобіжник', 'запобіжник[а-яіїє]*', 'Fuse. Тонка перемичка, яка згорає першою і рятує дріт. Номінал підбирають під дріт, а не під бажання.'],
  ['Реле', 'реле', 'Relay. Вимикач, яким керує електромагніт. 85 і 86 котушка, 30 вхід сили, 87 вихід, коли спрацювало, 87a вихід, коли спить.'],
  ['Котушка', 'котушк[а-яіїє]*', 'Relay coil. Дріт, намотаний на осердя. Струм близько 0,15 А робить з неї магніт, який притягує контакт. Опір зазвичай 60–100 Ω.'],
  ['Контрольна лампа', 'контрольн[а-яіїє]+ ламп[а-яіїє]*', 'Test light. Лампа замість запобіжника. Обмежує струм: горить яскраво, коли є коротке, тьмяно, коли струм іде крізь справне навантаження.'],
  ['Навантаження', 'навантаженн[а-яіїє]*', 'Load. Те, що споживає струм і робить роботу: лампа, мотор, обігрів.'],
  ['Послідовно', 'послідовн[а-яіїє]*', 'Series. Деталі одна за одною на тій самій дорозі. Струм однаковий, напруга ділиться.'],
  ['Паралельно', 'паралельн[а-яіїє]*', 'Parallel. Кожна деталь має власну дорогу. Напруга однакова, струми додаються.'],
  ['Діод', 'діод(?:а|у|ом|и|ів)?', 'Diode. Електричний клапан: пускає струм від анода A до катода K і губить на цьому 0,5–0,7 В. Назад не пускає.'],
  ['Світлодіод', 'світлодіод[а-яіїє]*', 'LED. Діод, який світить. Йому завжди потрібен резистор, бо сам він струм не обмежує.'],
  ['Резистор', 'резистор[а-яіїє]*', 'Resistor. Деталь з точним опором. Обмежує струм або ділить напругу. Кольорові смужки показують номінал.'],
  ['Подільник напруги', 'подільник[а-яіїє]*', 'Voltage divider. Два резистори один за одним. У точці між ними частина напруги, і вона змінюється, коли змінюється один з опорів.'],
  ['Транзистор', 'транзистор[а-яіїє]*', 'MOSFET. Електронний вимикач без рухомих частин. Слабка напруга на затворі G відкриває шлях великому струму між D і S.'],
  ['Затвор', 'затвор[а-яіїє]*', 'Gate, G. Керуючий вивід транзистора. Струму майже не бере, але тримає заряд, доки його не розрядити.'],
  ['CAN', 'can(?:-[hl])?', 'Шина, якою блоки перемовляються двома скрученими дротами: CAN-H і CAN-L. На кінцях резистори по 120 Ω, разом 60 Ω.'],
  ['Шлюз', 'шлюз[а-яіїє]*', 'Gateway, блок 19. Передає повідомлення між різними шинами машини, як адміністратор між чатами.'],
  ['Клема 30', 'клем[аиіуо]ю? 30', 'Постійний плюс прямо з акумулятора. Є завжди, навіть коли ключ витягнуто.'],
  ['Кліщі', 'кліщ[а-яіїє]*', 'Clamp meter. Обхоплюють дріт і міряють струм за магнітним полем. Коло не розривають, запобіжник приладу не ризикує.'],
  ['Струм сну', 'струм[а-яіїє]* сну', 'Parasitic draw. Скільки бере закрита машина, коли блоки заснули. Норма до 0,05 А (50 мА).'],
  ['мм²', 'мм²', 'Переріз мідної жили. Товщий дріт має менший опір і менше гріється. 0,35 для сигналів, 1,5 для фари, 25 для стартера.'],
  ['OL', 'ol', 'Over limit. Прилад каже: опір нескінченний, дороги для струму немає.'],
];
const TERM_RE = new RegExp('(^|[^а-яіїєґa-z0-9’])(' + TERMS.map((t, i) => [t, i]).sort((a, b) => b[0][1].length - a[0][1].length).map(([t, i]) => `(?<t${i}>${t[1]})`).join('|') + ')(?![а-яіїєґa-z0-9²’])', 'gi');
const terms = (html, seen = new Set()) => html.replace(TERM_RE, (...a) => { const g = a[a.length - 1], k = Object.keys(g).find(k => g[k] !== undefined).slice(1); if (seen.has(k)) return a[0]; seen.add(k); return `${a[1]}<button class="tm" data-term="${k}">${a[2]}</button>`; });
if (typeof module !== 'undefined') module.exports = { History, TERMS, terms, TOPICS };

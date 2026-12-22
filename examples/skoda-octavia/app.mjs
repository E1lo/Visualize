// Page logic: tabs, lists, guided playback with narration.
import { ASSEMBLIES, BUSES, SCENARIOS, TOUR, UNITS } from "./data.mjs";
import { COLORS, mount } from "./scene.mjs";
import VOICE from "./voice.json";

const $ = (id) => document.getElementById(id), panel = $("panel"), root = document.documentElement;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const isDark = () => root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const unit = (id) => UNITS.find((u) => u.id === id);
let car, mode = "out", busSet = new Set(Object.keys(BUSES)), color = "Синій", query = "";
const user = { low: false };

/* ---------- narration ---------- */
const audio = new Audio(); let sound = true, run = null, timer = 0, drill = null;
function halt() { clearTimeout(timer); audio.onended = audio.onerror = null; audio.pause(); }
function speak(id, cap, done) {
  halt(); const clip = VOICE[id], ms = Math.max((clip?.sec ?? 0) * 1000, cap.length * 58) + 500; let fired = false;
  const end = () => { if (!fired) { fired = true; clearTimeout(timer); done(); } };
  if (sound && clip) { audio.src = `data:audio/mpeg;base64,${clip.mp3}`; audio.onended = () => { clearTimeout(timer); timer = setTimeout(end, 650); }; audio.onerror = () => { clearTimeout(timer); timer = setTimeout(end, ms); }; timer = setTimeout(end, ms + 4000); audio.play().catch(() => { clearTimeout(timer); timer = setTimeout(end, ms); }); }
  else timer = setTimeout(end, ms);
}
function start(name, steps, id, tail) { endDrill(); $("tip").hidden = true; run = { name, steps, id, i: 0, playing: true, tail }; show(); }
function show() {
  const r = run, s = r.steps[r.i]; car.S.pick = s.pick ?? null; car.S.step = s.w ? s : null; car.S.fx = s.fx ?? {}; car.S.dims = !!s.dims || user.dims;
  if (s.explode !== undefined) { car.S.explode = s.explode; const x = $("ex"); if (x) x.value = s.explode * 100; }
  if (s.cam) car.camera(s.cam);
  $("cap").hidden = false; $("captext").textContent = s.cap; $("count").textContent = `${r.i + 1} з ${r.steps.length}`; $("prev").disabled = r.i === 0; $("next").textContent = r.i === r.steps.length - 1 ? "Готово" : "Далі"; $("play").textContent = r.playing ? "Пауза" : "Грати";
  mark(); if (r.playing) speak(s.voice, s.cap, () => { if (run === r && r.playing) { if (r.i < r.steps.length - 1) { r.i++; show(); } else { r.playing = false; $("play").textContent = "Ще раз"; } } }); else halt();
}
function close() { if (!run) return; halt(); run = null; $("cap").hidden = true; Object.assign(car.S, { step: null, fx: {}, pick: null, dims: !!user.dims }); draw(); }
$("play").onclick = () => { if (!run) return; if ($("play").textContent === "Ще раз") { run.i = 0; run.playing = true; } else run.playing = !run.playing; show(); };
$("next").onclick = () => { if (!run) return; if (run.i < run.steps.length - 1) { run.i++; show(); } else close(); };
$("prev").onclick = () => { if (run && run.i) { run.i--; show(); } };
$("stop").onclick = close;
$("sound").onclick = (e) => { sound = !sound; e.currentTarget.setAttribute("aria-pressed", sound); if (run?.playing) show(); else halt(); };
$("reset").onclick = () => car.camera(mode === "parts" && car.S.explode > 0.2 ? "exploded" : mode === "elec" ? "left" : "hero");

/* ---------- drill: find the unit, its bus, its address ---------- */
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const ROUND = 10, best = { get: () => { try { return Number(localStorage.getItem("octavia-drill")) || 0; } catch { return 0; } }, set: (v) => { try { localStorage.setItem("octavia-drill", v); } catch { /* private mode */ } } };
const CANS = ["pwr", "run", "das", "con", "inf"];
function questions() {
  const known = shuffle(UNITS.filter((u) => u.addr && !u.est)), find = known.slice(0, 5), onBus = known.slice(5).filter((u) => CANS.includes(u.bus?.[0])).slice(0, 2), left = known.filter((u) => !find.includes(u) && !onBus.includes(u)).slice(0, 3), addrs = known.map((u) => u.addr);
  return shuffle([
    ...find.map((u) => ({ u, kind: "find", ask: `Знайди на машині ${u.code}`, sub: `${u.name}. Натисни на нього в 3D.` })),
    ...onBus.map((u) => ({ u, kind: "bus", ask: `На якій шині ${u.code}?`, sub: u.name, right: u.bus[0], opts: shuffle([u.bus[0], ...shuffle(CANS.filter((b) => b !== u.bus[0])).slice(0, 3)]) })),
    ...left.map((u) => ({ u, kind: "addr", ask: `Яка адреса в ${u.code}?`, sub: `${u.name}. Цю адресу ти бачиш у VCDS та ODIS.`, right: u.addr, opts: shuffle([u.addr, ...shuffle(addrs.filter((a) => a !== u.addr)).slice(0, 3)]) })),
  ]);
}
function startDrill() { close(); halt(); busSet = new Set(Object.keys(BUSES)); car.S.buses = busSet; drill = { q: questions(), i: 0, ok: 0, got: null }; ask(); }
function ask() { drill.got = null; const q = drill.q[drill.i]; car.S.pick = null; car.S.quiz = q ? q.u.id : null; $("tip").hidden = true; if (!q && drill.ok > best.get()) best.set(drill.ok); draw(); panel.scrollTop = 0; if (q) car.camera("left"); }
function answer(v) {
  const d = drill, q = d.q[d.i]; if (!q || d.got || !v) return;
  const ok = v === (q.kind === "find" ? q.u.id : q.right); if (ok) d.ok++; d.got = { v, ok }; car.S.quiz = null; car.S.pick = q.u.id; mark(); $("nextq")?.focus({ preventScroll: true });
}
function endDrill() { if (!drill) return; drill = null; car.S.quiz = null; car.S.pick = null; draw(); }
const label = (q, o) => (q.kind === "bus" ? BUSES[o].name : o);
function drillCard() {
  const d = drill, q = d.q[d.i], g = d.got;
  if (!q) return `<div class="card"><h2>${d.ok} з ${ROUND}</h2><p>${d.ok === ROUND ? "Усе правильно." : d.ok >= 7 ? "Добре. Ще один підхід закріпить решту." : "Подивись сценарії нижче, а тоді спробуй ще раз."} Найкращий результат: ${best.get()} з ${ROUND}.</p><div class="row" style="margin:0"><button class="go" data-drill="again">Ще раз</button><button data-drill="end">Закрити</button></div></div>`;
  const said = g && !g.ok ? (q.kind === "find" ? `Це ${unit(g.v).code}, ${unit(g.v).name}. Потрібний блок тепер підсвічено.` : `Правильно: ${label(q, q.right)}.`) : "";
  return `<div class="card"><p class="m">Питання ${d.i + 1} з ${ROUND}, правильних ${d.ok}</p><h2>${q.ask}</h2><p>${q.sub}</p>
    ${q.opts ? `<div class="opts">${q.opts.map((o) => `<button data-opt="${o}" ${g ? "disabled" : ""} class="${g ? (o === q.right ? "yes" : o === g.v ? "no" : "") : ""}">${label(q, o)}</button>`).join("")}</div>` : ""}
    ${g ? `<p aria-live="polite"><strong>${g.ok ? "Так!" : "Ні."}</strong> ${said} ${q.u.does}</p>` : ""}
    <div class="row" style="margin:0">${g ? `<button class="go" id="nextq" data-drill="next">${d.i === ROUND - 1 ? "Результат" : "Далі"}</button>` : ""}<button data-drill="end">Закінчити</button></div></div>`;
}

/* ---------- panels ---------- */
const TOGGLES = [["doors", "Двері"], ["bonnet", "Капот"], ["gate", "Багажник"], ["dims", "Розміри"]], LAMPS = [["drl", "Денні вогні"], ["low", "Ближнє світло"], ["hazard", "Аварійка"], ["brake", "Стоп-сигнали"], ["reverse", "Задній хід"]];
const btns = (list) => list.map(([k, t]) => `<button data-fx="${k}" aria-pressed="${!!user[k]}">${t}</button>`).join("");
const VIEWS = {
  out: () => `<p>Škoda Octavia четвертого покоління, кузов NX, від 2020 року. Крути машину, наближай, відкривай.</p>
    <div class="row"><button class="go" id="tour">Екскурсія з озвучкою</button></div>
    <h2>Відкрити й виміряти</h2><div class="row">${btns(TOGGLES)}</div>
    <h2>Світло</h2><div class="row">${btns(LAMPS)}</div>
    <h2>Колір</h2><div class="row">${Object.entries(COLORS).map(([n, c]) => `<button class="sw" style="--c:#${c.toString(16).padStart(6, "0")}" data-color="${n}" aria-label="${n}" title="${n}" aria-pressed="${n === color}"></button>`).join("")}</div>
    <details><summary>Наскільки це точно</summary><ul><li>Розміри та обриси зняті з офіційного креслення Škoda. Довжина 4689, ширина 1829, висота 1470, база 2686 мм.</li><li>Це модель, побудована кодом. Дрібні деталі, салон і агрегати спрощені, тому до міліметра вона не збігається.</li></ul></details>`,
  parts: () => `<p>Потягни повзунок, і машина розійдеться на вузли. Натисни вузол, щоб дізнатися, що в ньому є для електрика.</p>
    <label for="ex"><strong>Розібрати</strong></label><input type="range" id="ex" min="0" max="100" value="${car.S.explode * 100}">
    <div class="row"><button class="go" id="walk">Розповісти про кожен вузол</button></div><div id="info"></div>
    <div class="list">${ASSEMBLIES.map((a) => `<button data-asm="${a.id}" aria-pressed="false">${a.name}</button>`).join("")}</div>`,
  elec: () => `<div id="info"></div>${drill ? "" : `<div class="row"><button class="go" data-drill="start">Вправа: знайди блок</button></div>`}<h2>Подивись, як це працює</h2><p class="m">Білі кульки показують, куди йде сигнал або струм.</p>
    <div class="list">${SCENARIOS.map((s) => `<button data-sc="${s.id}" aria-pressed="false">${s.name}</button>`).join("")}</div>
    <h2>Шини</h2><p class="m">Натисни, щоб сховати чи показати дроти.</p>
    <div class="list">${Object.entries(BUSES).map(([k, b]) => `<button data-bus="${k}" class="${busSet.has(k) ? "" : "off"}" aria-pressed="${busSet.has(k)}" style="background:none;color:inherit"><i class="bus" style="--c:${b.color}"></i><span>${b.name}${b.speed ? `, ${b.speed}` : ""}<br><span class="m">${b.text}</span></span></button>`).join("")}</div>
    <h2>Блоки</h2><input type="search" id="q" placeholder="Назва, J-код або адреса" aria-label="Пошук блока" value="${esc(query)}"><div class="list" id="units"></div>
    <details><summary>Звідки дані та що перевіряти</summary><ul><li>Шини, швидкості, місця і клеми: навчальна програма VW 717 про Caddy 2021 на тій самій платформі MQB Evo.</li><li>Адреси 01–5F: автоскан Octavia попереднього покоління. Решта адрес: загальна практика VAG.</li><li>SFD: довідка Ross-Tech.</li><li>Розташування блоків показане приблизно, а набір залежить від комплектації. Перед роботою з дротами бери схему з ELSA для свого VIN.</li></ul></details>`,
};
function draw() { panel.innerHTML = VIEWS[mode](); if (mode === "elec") list(); info(); mark(); }
function list() {
  const q = query.trim().toLowerCase(), rows = UNITS.filter((u) => !q || `${u.code} ${u.addr ?? ""} ${u.name}`.toLowerCase().includes(q));
  $("units").innerHTML = rows.map((u) => `<button data-unit="${u.id}" aria-pressed="${car.S.pick === u.id}"><span class="code">${u.code}</span><span>${u.name}</span>${u.addr ? `<span class="addr">адреса ${u.addr}</span>` : ""}</button>`).join("") || `<p class="m" style="padding:10px 0">Нічого не знайдено. Спробуй код, наприклад J519.</p>`;
}
function info() {
  const box = $("info"); if (!box) return; const p = car.S.pick;
  if (mode === "parts") { const a = ASSEMBLIES.find((x) => x.id === p); box.innerHTML = a ? `<div class="card"><h2>${a.name}</h2><p>${a.text}</p></div>` : ""; return; }
  if (drill) { box.innerHTML = drillCard(); return; }
  if (run?.id) { const s = SCENARIOS.find((x) => x.id === run.id); box.innerHTML = `<div class="card"><h2>${s.name}</h2><ul>${s.steps.map((t, i) => `<li${i === run.i ? ' style="font-weight:600"' : ""}>${esc(t.cap)}</li>`).join("")}</ul></div><div class="card warn"><h2>Коли зламалося</h2><p>${s.fail}</p></div>`; return; }
  const u = unit(p); if (!u) { box.innerHTML = ""; return; }
  const buses = (u.bus ?? []).map((b) => BUSES[b].name).join(", ");
  box.innerHTML = `<div class="card"><h2>${u.name}</h2><p>${u.does}</p><dl><dt>Код</dt><dd>${u.code}</dd>${u.addr ? `<dt>Адреса</dt><dd>${u.addr}</dd>` : ""}${buses ? `<dt>Шина</dt><dd>${buses}</dd>` : ""}${u.sfd ? `<dt>Захист SFD</dt><dd>${u.sfd}</dd>` : ""}</dl></div><div class="card warn"><h2>Коли зламалося</h2><p>${u.fail}</p>${u.est ? `<p class="m">Під'єднання показане за загальною практикою MQB. Звір зі схемою.</p>` : ""}</div>`;
}
function mark() {
  for (const b of panel.querySelectorAll("[data-asm]")) b.setAttribute("aria-pressed", b.dataset.asm === car.S.pick);
  for (const b of panel.querySelectorAll("[data-unit]")) b.setAttribute("aria-pressed", b.dataset.unit === car.S.pick);
  for (const b of panel.querySelectorAll("[data-sc]")) b.setAttribute("aria-pressed", b.dataset.sc === run?.id);
  info();
}
function setMode(m) {
  close(); halt(); drill = null; car.S.quiz = null; $("tip").hidden = true; mode = m; car.S.mode = m; car.S.pick = null; car.S.user = m === "out" ? user : {}; car.S.dims = m === "out" && !!user.dims; if (m === "parts") car.S.explode = 0.75;
  for (const b of document.querySelectorAll("[data-m]")) b.setAttribute("aria-selected", b.dataset.m === m);
  car.camera(m === "parts" ? "exploded" : m === "elec" ? "left" : "hero"); draw(); panel.scrollTop = 0;
}
function pick(id) { if (drill && drill.i < ROUND) { answer(id); return; } endDrill(); if (run) close(); car.S.pick = car.S.pick === id ? null : id; mark(); if (car.S.pick) { panel.scrollTop = 0; if (mode === "parts") { const a = ASSEMBLIES.find((x) => x.id === id); if (sound) speak(`part-${id}`, a.text, () => {}); } } else halt(); }

document.querySelector(".tabs").onclick = (e) => { const b = e.target.closest("[data-m]"); if (b) setMode(b.dataset.m); };
panel.onclick = (e) => {
  const b = e.target.closest("button"); if (!b) return; const d = b.dataset;
  if (d.fx) { user[d.fx] = !user[d.fx]; b.setAttribute("aria-pressed", user[d.fx]); if (d.fx === "dims") car.S.dims = user.dims; if (user[d.fx]) { const c = { bonnet: "engineBay", gate: "rear", brake: "rear", reverse: "rear", low: "front", drl: "front", dims: "side" }[d.fx]; if (c) car.camera(c); } }
  else if (d.color) { color = d.color; car.paint(COLORS[color]); for (const x of panel.querySelectorAll("[data-color]")) x.setAttribute("aria-pressed", x === b); }
  else if (b.id === "tour") start("tour", TOUR.map((s, i) => ({ ...s, voice: `tour${i}` })));
  else if (b.id === "walk") start("walk", ASSEMBLIES.map((a) => ({ cam: "exploded", explode: 0.85, pick: a.id, cap: `${a.name}. ${a.text}`, voice: `part-${a.id}` })));
  else if (d.drill) ({ start: startDrill, again: startDrill, end: endDrill, next: () => { drill.i++; ask(); } })[d.drill]();
  else if (d.opt) answer(d.opt);
  else if (d.asm) pick(d.asm);
  else if (d.unit) { endDrill(); pick(d.unit); }
  else if (d.sc) { const s = SCENARIOS.find((x) => x.id === d.sc); start(s.name, s.steps.map((t, i) => ({ ...t, voice: s.id + i })), s.id); panel.scrollTop = 0; }
  else if (d.bus) { endDrill(); if (busSet.has(d.bus)) busSet.delete(d.bus); else busSet.add(d.bus); if (run) close(); car.S.pick = null; car.S.buses = busSet; const y = panel.scrollTop; draw(); panel.scrollTop = y; }
};
panel.oninput = (e) => { if (e.target.id === "ex") { if (run) close(); car.S.explode = e.target.value / 100; const x = $("ex"); if (x) x.value = car.S.explode * 100; } if (e.target.id === "q") { query = e.target.value; list(); } };
document.addEventListener("keydown", (e) => { if (e.key !== "Escape") return; if (run) close(); else endDrill(); });

/* ---------- boot ---------- */
async function boot() {
  try {
    car = mount($("gl"), { dark: isDark(), onPick: (id) => { if (drill) { if (id) pick(id); return; } if (id || car.S.pick) id ? pick(id) : pick(car.S.pick); }, onHover: (id, ev) => {
      const t = $("tip"), name = id && !car.S.quiz && (mode === "elec" ? `${unit(id).code} · ${unit(id).name}` : ASSEMBLIES.find((a) => a.id === id)?.name); t.hidden = !name; $("gl").style.cursor = name ? "pointer" : "";
      if (name) { const r = $("view").getBoundingClientRect(); t.textContent = name; t.style.left = `${Math.min(ev.clientX - r.left + 14, r.width - t.offsetWidth - 8)}px`; t.style.top = `${ev.clientY - r.top + 16}px`; } } });
  } catch (err) { $("load").textContent = "Не вдалося запустити 3D. Увімкни апаратне прискорення в налаштуваннях браузера й онови сторінку."; console.error(err); return; }
  await car.warm().catch(() => {}); // a failed warm-up only means the first frames compile as they go
  $("load").hidden = true; $("load").style.display = "none"; setMode("out");
  const retheme = () => car.theme(isDark());
  new MutationObserver(retheme).observe(root, { attributes: true, attributeFilter: ["data-theme"] }); matchMedia("(prefers-color-scheme: dark)").addEventListener("change", retheme);
  new ResizeObserver(() => { car.resize(); }).observe($("view"));
  let last = performance.now(), tick = 0, drew = false;
  const frame = (dt) => {
    if (!car.update(calm.matches ? Math.min(dt * 1, 0.05) : dt)) return false; const tags = car.tags(), box = $("tags");
    while (box.children.length < tags.length) box.append(document.createElement("span")); while (box.children.length > tags.length) box.lastChild.remove();
    // Nudge overlapping tags apart so every code stays readable.
    const put = []; tags.sort((a, b) => a.y - b.y).forEach((t, i) => { const el = box.children[i]; if (el.textContent !== t.t) el.textContent = t.t; el.className = t.hot ? "hot" : ""; const w = el.offsetWidth || 50; let y = t.y - 26; for (const p of put) if (Math.abs(p.x - t.x) < (p.w + w) / 2 + 4 && y < p.y + 27) y = p.y + 27; put.push({ x: t.x, y, w }); el.style.transform = `translate(${Math.round(t.x - w / 2)}px,${Math.round(y)}px)`; el.style.visibility = t.on ? "" : "hidden"; });
    return true;
  };
  const loop = (t) => { const ms = t - last, dt = Math.min(0.05, ms / 1000); last = t; if (!window.__hold && !document.hidden) { if (drew && ms < 1000) car.pace(ms); drew = frame(dt); } tick = requestAnimationFrame(loop); };
  tick = requestAnimationFrame(loop); window.__car = { car, frame, setMode, get run() { return run; }, tick: () => tick };
}
requestAnimationFrame(() => setTimeout(boot, 30));

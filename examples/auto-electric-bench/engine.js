// Фізика стенда: вузловий аналіз кола + нагрів проводів, запобіжників і ниток ламп.
// Усі джерела задані як струм + провідність (еквівалент Нортона), тож матриця симетрична.
const T0 = 25, RHO = 0.0178; // °C; Ом·мм²/м для міді
const LOSS = { 0.35: .0725, 0.75: .103, 1.5: .105, 2.5: .124, 6: .134, 25: .3 }; // тепловіддача, Вт/(м·К)
const SMOKE = 150, MELT = 185, COPPER = 1085;
const FUSE_R = { 5: .01785, 7.5: .01091, 10: .0077, 15: .0048, 20: .00338, 25: .00252, 30: .00197, 40: .00144 };
const FUSE_TAU = 2.2; // підібрано під криву час-струм ножових запобіжників ATO (135/200/350/600 %)

const PINS = {
  battery: { p: [42, 26, 'u', '+'], n: [148, 26, 'u', '−'] },
  gnd: { m: [30, 0, 'u', ''] },
  lamp: { a: [-4, 34, 'l', '+'], b: [-4, 78, 'l', '31'] },
  heater: { a: [-4, 28, 'l', '+'], b: [-4, 72, 'l', '31'] },
  fan: { a: [-4, 34, 'l', '+'], b: [-4, 78, 'l', '31'] },
  switch: { 1: [-4, 40, 'l', '1'], 2: [114, 40, 'r', '2'] },
  fuse: { a: [32, -4, 'u', ''], b: [32, 92, 'd', ''] },
  relay: { 86: [-4, 36, 'l', '86'], 85: [-4, 92, 'l', '85'], 30: [124, 24, 'r', '30'], 87: [124, 64, 'r', '87'], '87a': [124, 104, 'r', '87a'] },
  starter: { 50: [34, -4, 'u', '50'], 30: [84, -4, 'u', '30'], 31: [146, -4, 'u', '31'] },
  alternator: { B: [36, -4, 'u', 'B+'], 31: [98, -4, 'u', '31'] },
  bar: { 1: [22, 34, 'd', ''], 2: [62, 34, 'd', ''], 3: [102, 34, 'd', ''], 4: [142, 34, 'd', ''], 5: [182, 34, 'd', ''] },
  splice: { 1: [0, 26, 'l', ''], 2: [54, 12, 'r', ''], 3: [54, 42, 'r', ''] },
  res: { a: [-6, 22, 'l', ''], b: [126, 22, 'r', ''] },
  diode: { A: [-6, 22, 'l', 'A'], K: [126, 22, 'r', 'K'] },
  led: { A: [-6, 40, 'l', 'A'], K: [96, 40, 'r', 'K'] },
  ntc: { 1: [-6, 24, 'l', '1'], 2: [-6, 72, 'l', '2'] },
  pot: { 1: [-6, 10, 'l', '5V'], 2: [-6, 50, 'l', 'S'], 3: [-6, 90, 'l', 'GND'] },
  mos: { G: [-6, 50, 'l', 'G'], D: [106, 14, 'r', 'D'], S: [106, 86, 'r', 'S'] },
  ecu: { 30: [24, 128, 'd', '30'], 31: [60, 128, 'd', '31'], '5V': [96, 128, 'd', '5V'], S: [132, 128, 'd', 'S'], GS: [168, 128, 'd', 'GND'] },
  module: { 30: [24, 128, 'd', '30'], 15: [56, 128, 'd', '15'], 31: [88, 128, 'd', '31'], H: [120, 128, 'd', 'H'], L: [152, 128, 'd', 'L'] },
};
const pinsOf = c => {
  let p = PINS[c.type];
  if (c.plain) return { 30: p[30], 31: p[31] };
  if (c.type === 'ecu' && c.two) p = { ...p, S: [132, 128, 'd', 'S1'], S2: [168, 128, 'd', 'S2'], GS: [204, 128, 'd', 'GND'] };
  if (c.type === 'module' && c.out) p = { ...p, [c.out]: [178, 128, 'd', c.out] };
  if (c.type === 'bar' && c.up) p = Object.fromEntries(Object.entries(p).map(([k, v]) => [k, [v[0], 0, 'u', v[3]]]));
  return p;
};
// Термодатчик NTC: 2,5 кОм при 25 °C, гарячий має менший опір
const ntcR = t => 2500 * Math.exp(3500 * (1 / (t + 273) - 1 / 298)), ntcT = r => 1 / (Math.log(r / 2500) / 3500 + 1 / 298) - 273;
const fuseR = a => FUSE_R[a] || .077 / a;

class Circuit {
  constructor(def) {
    this.comps = {}; this.wires = {}; this.t = 0; this.events = []; this.V = {}; this.n = 0;
    this.meter = { mode: 'V', r: null, b: null, jack: 'V', fuse: true, h: 0, clamp: null };
    for (const c of def.comps || []) this.add({ ...c });
    for (const w of def.wires || []) this.wire(w.a, w.b, { ...w });
  }
  add(c) {
    if (c.type === 'lamp') { c.W = c.W || 55; c.T = 293; }
    if (c.type === 'fan') c.w = 0;
    if (c.type === 'fuse') { c.A = c.A || 10; c.A0 = c.A; c.st = c.st || 'ok'; c.h = 0; c.peak = 0; }
    if (c.type === 'battery') c.E = c.E || 12.65;
    if (c.type === 'module') { c.outOn = false; }
    if (c.type === 'diode') c.vf = .65; if (c.type === 'led') c.vf = 2; if (c.type === 'relay' && c.diode) c.fd = { vf: .7 }; if (c.type === 'mos') c.vg = 0;
    c.P = pinsOf(c); this.comps[c.id] = c; return c;
  }
  wire(a, b, o = {}) {
    const id = o.id || 'u' + (++this.n + Math.random().toString(36).slice(2, 5));
    return this.wires[id] = { mm: 1.5, c: '#c8102e', len: 1.5, T: T0, I: 0, st: 'ok', ...o, id, a, b };
  }
  node(w, e) { return w[e] ? w[e] : `~${w.id}.${e}`; } // від'єднаний кінець є окремим вузлом
  emit(type, d) { this.events.push({ type, t: this.t, ...d }); }

  // Список елементів {a,b,g,i,o}: струм a→b = g(Va−Vb) − i
  elements() {
    const D = (a, b, d, r, o) => E.push(d.don ? { a, b, g: 1 / r, i: d.vf / r, o, d } : { a, b, g: 1e-7, i: 0, o, d }); // діод: поріг vf і малий опір, коли відкритий
    const E = [], R = (a, b, r, o) => E.push({ a, b, g: 1 / r, i: 0, o }), S = (p, n, v, r, o) => E.push({ a: p, b: n, g: 1 / r, i: v / r, o });
    for (const w of Object.values(this.wires)) {
      const a = this.node(w, 'a'), b = this.node(w, 'b');
      if (w.st === 'burnt' || w.fault === 'open') continue;
      const r = RHO * w.len / w.mm * (1 + .0039 * (w.T - T0)) + .0004;
      w.R = r;
      if (w.fault === 'short') { const m = '~' + w.id + '.m'; R(a, m, r / 2, w); R(m, b, r / 2, { half: w }); R(m, 'GND', .015); }
      else R(a, b, r + (w.fault === 'res' ? w.res || 1.5 : 0), w);
    }
    for (const c of Object.values(this.comps)) {
      const p = k => c.id + '.' + k;
      if (c.off) continue; // роз'єм знято
      switch (c.type) {
        case 'battery': S(p('p'), p('n'), c.E, this.v(p('p'), p('n')) > c.E ? .1 : .008, c); if (c.charger) S(p('p'), p('n'), 13.6, .02, { chg: c }); break;
        case 'gnd': R(p('m'), 'GND', c.fault === 'rust' ? c.res || .9 : .0008, c); break;
        case 'lamp': if (c.fault !== 'dead') R(p('a'), p('b'), this.lampR(c), c); break;
        case 'heater': R(p('a'), p('b'), 12.8 * 12.8 / c.W, c); break;
        case 'fan': R(p('a'), p('b'), .35 + 2.6 * c.w, c); break;
        case 'switch': if (c.on && c.fault !== 'dead') R(p('1'), p('2'), .004, c); break;
        case 'fuse': if (c.st === 'ok') R(p('a'), p('b'), fuseR(c.A), c); else if (c.st === 'test') R(p('a'), p('b'), this.lampR(c.tl), c); break;
        case 'relay':
          if (c.fault !== 'coil') R(p('86'), p('85'), 85, c); if (c.fd) D(p('85'), p('86'), c.fd, .02);
          if (c.pull) { if (c.fault !== 'contact') R(p('30'), p('87'), .003, { con: c }); } else R(p('30'), p('87a'), .003, { con: c });
          break;
        case 'starter': R(p('50'), p('31'), 1.2, { sol: c }); if (c.run) R(p('30'), p('31'), .062, c); break;
        case 'alternator': if (c.run) S(p('B'), p('31'), 14.4, .01, c); break;
        case 'bar': for (const k in c.P) R(p(k), c.id + '.hub', .0004); break;
        case 'splice': for (const k in c.P) R(p(k), c.id + '.hub', .0004); break;
        case 'res': if (c.fault !== 'dead') R(p('a'), p('b'), c.R, c); break;
        case 'diode': if (c.fault === 'short') R(p('A'), p('K'), .3, c); else if (c.fault !== 'dead') D(p('A'), p('K'), c, .03, c); break;
        case 'led': if (c.fault !== 'dead') D(p('A'), p('K'), c, 8, c); break;
        case 'ntc': if (c.fault === 'short') R(p('1'), p('2'), 1, c); else if (c.fault !== 'dead') R(p('1'), p('2'), ntcR(c.tC), c); break;
        case 'pot': if (c.fault === 'short') R(p('1'), p('3'), .5, c); else R(p('1'), p('3'), 5000, c); R(p('1'), p('2'), 60 + 5000 * (1 - c.pos)); R(p('2'), p('3'), 60 + 5000 * c.pos); break;
        case 'mos': S(p('G'), p('S'), c.vg, 1e7); if (c.vg > 2.5) R(p('D'), p('S'), .03, c); break; // затвор тримає заряд, доки його не розрядять
        case 'ecu': R(p('30'), p('31'), 150, c); R(p('GS'), p('31'), .05); R(p('S'), p('31'), 2e5); if (c.two) R(p('S2'), p('31'), 2e5); if (c.alive) { S(p('5V'), p('31'), 5, 12); if (!c.two) R(p('5V'), p('S'), 2200); } break;
        case 'module': {
          R(p('30'), p('31'), c.leak ? 12.6 / c.leak : c.writing ? 3 : c.alive ? 70 : 2500, c);
          R(p('15'), p('31'), 3000);
          if (c.term) R(p('H'), p('L'), 120);
          if (c.fault === 'canshort') R(p('H'), p('L'), .4);
          if (c.fault === 'cangnd') R(p('H'), p('31'), .4);
          if (c.alive) {
            S(p('H'), p('31'), 2.5, 25e3); S(p('L'), p('31'), 2.5, 25e3);
            if (!this.busDead && this.talkers > 1 && this.on && this.on[c.id]) E.push({ a: p('H'), b: p('L'), g: .0025 / this.talkers, i: .0058 / this.talkers }); // передавач не дає понад ~2 В
          }
          if (c.out && c.outOn && c.alive && !c.outTrip && c.fault !== 'out') R(p('30'), p(c.out), .012, { fet: c });
        }
      }
    }
    return E;
  }
  lampR(c) { const hot = 12.8 * 12.8 / c.W; return hot * Math.max(.07, Math.pow(c.T / 2800, 1.2)); }

  solve(E) {
    const ix = new Map(), up = [], f = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    const id = s => { let i = ix.get(s); if (i === undefined) { i = up.length; ix.set(s, i); up.push(i); } return i; };
    id('GND');
    for (const e of E) { e.x = id(e.a); e.y = id(e.b); const p = f(e.x), q = f(e.y); if (p !== q) up[Math.max(p, q)] = Math.min(p, q); }
    const N = up.length, A = Array.from({ length: N }, () => new Float64Array(N + 1));
    for (const { x, y, g, i } of E) { if (x === y) continue; A[x][x] += g; A[y][y] += g; A[x][y] -= g; A[y][x] -= g; A[x][N] += i; A[y][N] -= i; }
    // кожен окремий «острівець» прив'язуємо до нуля в одному вузлі
    for (let k = 0; k < N; k++) if (f(k) === k) { for (let j = 0; j < N; j++) A[k][j] = A[j][k] = 0; A[k][k] = 1; A[k][N] = 0; }
    for (let k = N - 1; k >= 0; k--) {
      const P = A[k], d = P[k]; if (!d) continue;
      for (let r = 0; r < k; r++) { const m = A[r][k] / d; if (m) { const Q = A[r]; for (let j = 0; j < k; j++) Q[j] -= m * P[j]; Q[N] -= m * P[N]; } }
    }
    const v = new Float64Array(N);
    for (let k = 0; k < N; k++) { let s = A[k][N]; for (let j = 0; j < k; j++) s -= A[k][j] * v[j]; v[k] = A[k][k] ? s / A[k][k] : 0; }
    const V = {}; for (const [s, i] of ix) V[s] = v[i];
    this.isl = s => ix.has(s) ? f(ix.get(s)) : -1;
    return V;
  }
  // діоди вмикаються й вимикаються, доки їхній стан не зійдеться з напругою
  settle(edit) {
    let E, V; for (let k = 0; k < 10; k++) {
      E = this.elements(); edit?.(E); V = this.solve(E); let ch = false;
      for (const e of E) if (e.d) { const u = V[e.a] - V[e.b], on = e.d.don ? e.g * u - e.i > -1e-9 : u > e.d.vf + 1e-6; if (on !== !!e.d.don) { e.d.don = on; ch = true; } }
      if (!ch) break;
    } return [E, V];
  }
  // група вузлів, з'єднаних майже накоротко (для перевірки шини)
  reach(E, s) {
    const seen = new Set([s]); let grow = true;
    while (grow) { grow = false; for (const e of E) if (e.g > .5) { const a = seen.has(e.a), b = seen.has(e.b); if (a !== b) { seen.add(a ? e.b : e.a); grow = true; } } }
    return seen;
  }
  // чи це електрично одна точка: лише дроти, цілі запобіжники, замкнені контакти, болти
  same(a, b) {
    if (a === b) return true; const seen = new Set([a]); let grow = true;
    const E = (this.E || this.elements()).filter(e => e.g > 5 && !e.i && !(e.o && ['starter', 'heater', 'fan', 'lamp', 'module', 'battery'].includes(e.o.type)) && !(e.o && e.o.meter));
    while (grow) { grow = false; for (const e of E) { const p = seen.has(e.a), q = seen.has(e.b); if (p !== q) { seen.add(p ? e.b : e.a); grow = true; } } }
    return seen.has(b);
  }
  v(a, b) { return (this.V[a] || 0) - (b ? this.V[b] || 0 : 0); }

  step(dt) {
    this.t += dt; const m = this.meter;
    const [E, V] = this.settle(E => {
    if (m.r && m.b && m.r !== m.b) {
      if (m.mode === 'V' && m.jack === 'V') E.push({ a: m.r, b: m.b, g: 1e-7, i: 0 });
      // червоний провід у гнізді 10A: між щупами шунт, хоч би що показував перемикач
      if (m.jack === 'A' && m.fuse) E.push({ a: m.r, b: m.b, g: 1 / .012, i: 0, o: { meter: 1 } });
    }
    }); this.V = V; m.I = 0;
    for (const w of Object.values(this.wires)) w.I = 0;
    for (const c of Object.values(this.comps)) c.I = 0;
    for (const e of E) {
      const o = e.o; if (!o) continue; const I = e.g * (V[e.a] - V[e.b]) - e.i;
      if (o.meter) { m.I = I; m.h += ((I / 10) ** 2 / 1.44 - m.h) * dt / FUSE_TAU; if (m.h > 1) { m.fuse = false; m.h = 0; this.emit('meterfuse', { I: Math.abs(I) }); } }
      else if (o.half) o.half.I2 = I;
      else if (o.con) o.con.Ic = I;
      else if (o.fet) { o.fet.Io = I; if (I > 25) { o.fet.outTrip = 'short'; this.emit('trip', { c: o.fet, I }); } }
      else if (o.sol || o.chg) { if (o.sol) o.sol.Is = I; } else o.I = I;
    }
    for (const w of Object.values(this.wires)) {
      if (w.st === 'burnt') { w.T += (T0 - w.T) * dt / 3; continue; }
      const I = Math.max(Math.abs(w.I), w.fault === 'short' ? Math.abs(w.I2 || 0) : 0), q = I * I * RHO / w.mm * (1 + .0039 * (w.T - T0));
      w.T += (q - LOSS[w.mm] * (w.T - T0)) / (3.45 * w.mm) * dt;
      if (w.T > SMOKE && !w.smoked) { w.smoked = 1; this.emit('smoke', { w, I }); }
      if (w.T > MELT && w.st === 'ok') { w.st = 'melt'; this.emit('melt', { w, I }); }
      if (w.T > COPPER) { w.st = 'burnt'; this.emit('burnt', { w, I }); }
    }
    const heat = (c, vv) => { const P = vv * vv / this.lampR(c), Pr = c.W * (c.T ** 4 - 293 ** 4) / 2800 ** 4; c.T = Math.max(293, c.T + (P - Pr) / (c.W * 3.6e-5) * dt); if (c.T > 3500 && c.fault !== 'dead') { c.fault = 'dead'; this.emit('lampdead', { c }); } c.b = Math.min(1.4, (Pr / c.W) ** 1.7); };
    let talk = 0;
    for (const c of Object.values(this.comps)) {
      const p = k => c.id + '.' + k;
      if (c.type === 'lamp') heat(c, c.off || c.fault === 'dead' ? 0 : this.v(p('a'), p('b')));
      if (c.type === 'fan') { const u = Math.max(0, this.v(p('a'), p('b'))); c.w += ((u > 3 ? u / 12.8 : 0) - c.w) * dt * 2; }
      if (c.type === 'fuse') {
        if (c.st === 'test') heat(c.tl, this.v(p('a'), p('b')));
        if (c.st === 'ok') { const I = Math.abs(c.I); c.peak = Math.max(c.peak * .98, I); c.h += ((I / c.A) ** 2 / 1.44 - c.h) * dt / FUSE_TAU; if (c.h > 1) { c.st = 'blown'; c.h = 0; this.emit('fuse', { c, I: c.peak }); } }
      }
      if (c.type === 'relay') { const u = c.off || c.fault === 'coil' ? 0 : Math.abs(this.v(p('86'), p('85'))), was = c.pull; c.pull = was ? u > 3.5 : u > 7.5; if (was !== c.pull && !!was !== !!c.pull) this.emit('relay', { c }); }
      if (c.type === 'led') { const i = c.fault === 'dead' ? 0 : Math.max(0, c.I); c.b = Math.min(1.4, i / .018); c.hot = i > .045 ? (c.hot || 0) + dt : 0; if (c.hot > .12) { c.fault = 'dead'; c.hot = 0; this.emit('leddead', { c, I: i }); } }
      if (c.type === 'mos') c.vg = c.off ? 0 : Math.max(-15, Math.min(15, this.v(p('G'), p('S'))));
      if (c.type === 'ecu') { c.alive = !c.off && this.v(p('30'), p('31')) > 7; c.vs = this.v(p('S'), p('31')); if (c.two) c.vs2 = this.v(p('S2'), p('31')); }
      if (c.type === 'starter') { const u = this.v(p('50'), p('31')), was = c.run; c.run = was ? u > 4 : u > 7; c.rpm = (c.rpm || 0) + ((c.run ? Math.max(0, this.v(p('30'), p('31')) - 3.2) / 6.6 : 0) - (c.rpm || 0)) * dt * 5; if (!!was !== !!c.run) this.emit('starter', { c }); }
      if (c.type === 'module') {
        const u = c.off ? 0 : this.v(p('30'), p('31')); c.u = u; const was = c.alive; c.alive = c.fault !== 'bricked' && u > (was ? 7.5 : 9);
        c.ign = !c.off && this.v(p('15'), p('31')) > 7;
        if (c.alive) talk++;
        if (!c.alive) c.login = false;
        if (c.outOn && c.alive && !c.outTrip && c.out) { c.tOn = (c.tOn || 0) + dt; if (c.tOn > .15) c.openLoad = Math.abs(c.Io || 0) < .2; } else c.tOn = 0;
        c.Io = 0;
      }
    }
    this.talkers = talk; this.E = E;
  }
  // Стан шини CAN відносно блока-шлюза: які блоки йому відповідають
  bus() {
    const E = this.elements(), g = Object.values(this.comps).find(c => c.gw); if (!g) return null;
    const H = this.reach(E, g.id + '.H'), L = this.reach(E, g.id + '.L'), bad = s => s.has('GND') || Object.values(this.comps).some(c => c.type === 'battery' && (s.has(c.id + '.p') || s.has(c.id + '.n')));
    const dead = H.has(g.id + '.L') || bad(H) || bad(L); this.busDead = dead;
    const on = {}; for (const c of Object.values(this.comps)) if (c.type === 'module') on[c.id] = !!c.alive && !c.off && (c.gw || !dead && H.has(c.id + '.H') && L.has(c.id + '.L'));
    this.on = on; return { dead, on, gw: g };
  }
  see(c) { // що блок керування думає про датчики
    if (!c.alive) return 'Блок без живлення.'; const f = v => v.toFixed(2).replace('.', ',') + ' В';
    if (c.two) return [['Педаль', c.vs], ['Тиск', c.vs2]].map(([n, v]) => `${n}: ${f(v)}, ${v < .25 ? 'немає сигналу' : v > 4.8 ? 'завелика напруга' : 'сигнал є'}`).join('. ') + '.';
    const v = c.vs; return `На вході ${f(v)}. Блок думає: ${v > 4.85 ? '−40 °C (схоже на обрив)' : v < .12 ? 'понад 140 °C (схоже на коротке)' : Math.round(ntcT(2200 * v / (5 - v))) + ' °C'}.`;
  }
  read() { // показ мультиметра
    const m = this.meter;
    if (m.mode === 'off') return { t: '' };
    if (m.mode === 'clamp') { const w = this.wires[m.clamp]; return w ? { v: Math.abs(w.I), u: 'A' } : { t: '----', u: 'A' }; }
    if (m.mode === 'A' ? m.jack !== 'A' : m.jack === 'A') return m.mode === 'ohm' || m.mode === 'dio' ? { t: 'OL', u: m.mode === 'ohm' ? 'Ω' : 'V', jack: 1 } : { v: 0, u: m.mode, jack: 1 };
    if (!m.r || !m.b) return m.mode === 'ohm' || m.mode === 'dio' ? { t: 'OL', u: m.mode === 'ohm' ? 'Ω' : 'V' } : { v: 0, u: m.mode, idle: 1 };
    if (m.mode === 'V') return { v: this.v(m.r, m.b), u: 'V' };
    if (m.mode === 'A') return m.fuse ? { v: m.I, u: 'A' } : { t: 'FUSE', u: 'A' };
    if (m.r === m.b) return { v: 0, u: m.mode === 'dio' ? 'V' : 'Ω' };
    const E = this.elements(), V0 = this.solve(E), u0 = this.isl(m.r) === this.isl(m.b) && this.isl(m.r) >= 0 ? V0[m.r] - V0[m.b] : 0;
    if (Math.abs(u0) > .03) return { t: 'LIVE', u: m.mode === 'dio' ? 'V' : 'Ω', live: u0 };
    if (m.mode === 'dio') return this.dio();
    for (const e of E) { e.i = 0; if (e.d) e.g = 1e-9; } E.push({ a: m.r, b: m.b, g: 1e-8, i: 1e-3 });
    const V = this.solve(E), r = (V[m.r] - V[m.b]) / 1e-3;
    return r > 4e7 ? { t: 'OL', u: 'Ω' } : { v: r, u: 'Ω' };
  }
  dio() { // перевірка діода: прилад подає 3 В через 2 кОм і показує падіння напруги
    const m = this.meter, L = this.elements().filter(e => e.d).map(e => [e.d, e.d.don]); L.forEach(x => { x[0].don = false; });
    const [, V] = this.settle(E => { for (const e of E) if (!e.d) e.i = 0; E.push({ a: m.r, b: m.b, g: 1 / 2000, i: 3 / 2000 }); }); L.forEach(([d, o]) => { d.don = o; });
    const v = V[m.r] - V[m.b]; return v > 2.7 ? { t: 'OL', u: 'V' } : { v, u: 'V' };
  }
}
if (typeof module !== 'undefined') module.exports = { Circuit, ntcR, ntcT, PINS, pinsOf, fuseR };

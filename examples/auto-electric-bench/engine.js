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
  module: { 30: [24, 128, 'd', '30'], 15: [56, 128, 'd', '15'], 31: [88, 128, 'd', '31'], H: [120, 128, 'd', 'H'], L: [152, 128, 'd', 'L'] },
};
const pinsOf = c => {
  let p = PINS[c.type];
  if (c.plain) return { 30: p[30], 31: p[31] };
  if (c.type === 'module' && c.out) p = { ...p, [c.out]: [178, 128, 'd', c.out] };
  if (c.type === 'bar' && c.up) p = Object.fromEntries(Object.entries(p).map(([k, v]) => [k, [v[0], 0, 'u', v[3]]]));
  return p;
};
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
          if (c.fault !== 'coil') R(p('86'), p('85'), 85, c);
          if (c.pull) { if (c.fault !== 'contact') R(p('30'), p('87'), .003, { con: c }); } else R(p('30'), p('87a'), .003, { con: c });
          break;
        case 'starter': R(p('50'), p('31'), 1.2, { sol: c }); if (c.run) R(p('30'), p('31'), .062, c); break;
        case 'alternator': if (c.run) S(p('B'), p('31'), 14.4, .01, c); break;
        case 'bar': for (const k in c.P) R(p(k), c.id + '.hub', .0004); break;
        case 'splice': for (const k in c.P) R(p(k), c.id + '.hub', .0004); break;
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
          if (c.out && c.outOn && c.alive && !c.outTrip) R(p('30'), p(c.out), .012, { fet: c });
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
    this.t += dt; const m = this.meter, E = this.elements();
    if (m.r && m.b && m.r !== m.b) {
      if (m.mode === 'V' && m.jack === 'V') E.push({ a: m.r, b: m.b, g: 1e-7, i: 0 });
      // червоний провід у гнізді 10A: між щупами шунт, хоч би що показував перемикач
      if (m.jack === 'A' && m.fuse) E.push({ a: m.r, b: m.b, g: 1 / .012, i: 0, o: { meter: 1 } });
    }
    const V = this.V = this.solve(E); m.I = 0;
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
  read() { // показ мультиметра
    const m = this.meter;
    if (m.mode === 'off') return { t: '' };
    if (m.mode === 'clamp') { const w = this.wires[m.clamp]; return w ? { v: Math.abs(w.I), u: 'A' } : { t: '----', u: 'A' }; }
    if (m.mode === 'A' ? m.jack !== 'A' : m.jack === 'A') return m.mode === 'ohm' ? { t: 'OL', u: 'Ω', jack: 1 } : { v: 0, u: m.mode, jack: 1 };
    if (!m.r || !m.b) return m.mode === 'ohm' ? { t: 'OL', u: 'Ω' } : { v: 0, u: m.mode, idle: 1 };
    if (m.mode === 'V') return { v: this.v(m.r, m.b), u: 'V' };
    if (m.mode === 'A') return m.fuse ? { v: m.I, u: 'A' } : { t: 'FUSE', u: 'A' };
    if (m.r === m.b) return { v: 0, u: 'Ω' };
    const E = this.elements(), V0 = this.solve(E), u0 = this.isl(m.r) === this.isl(m.b) && this.isl(m.r) >= 0 ? V0[m.r] - V0[m.b] : 0;
    if (Math.abs(u0) > .03) return { t: 'LIVE', u: 'Ω', live: u0 };
    for (const e of E) e.i = 0; E.push({ a: m.r, b: m.b, g: 1e-8, i: 1e-3 });
    const V = this.solve(E), r = (V[m.r] - V[m.b]) / 1e-3;
    return r > 4e7 ? { t: 'OL', u: 'Ω' } : { v: r, u: 'Ω' };
  }
}
if (typeof module !== 'undefined') module.exports = { Circuit, PINS, pinsOf, fuseR };

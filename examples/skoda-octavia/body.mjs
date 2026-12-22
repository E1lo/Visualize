// Skoda Octavia A8 (NX, 2020) liftback: the exterior, surfaced from curves.
//
// Every curve below was read off Skoda's own four-view dimension drawing
// (skoda-storyboard.com, OCTAVIA_EN_Dimensios_SKODA_OCTAVIA.jpg), in metres:
// length 4.689, width 1.829, height 1.470, wheelbase 2.686, front overhang
// 0.910, rear overhang 1.094, tracks 1.543 / 1.535, 2.003 over the mirrors.
// X runs from the front bumper to the rear one, y is up, +z is the car's left.
import * as THREE from "three";
import { curve, cut, empty, grid, lerp, orient, poly, smooth, sym, toGeometry } from "./surface.mjs";

export const DIM = { L: 4.689, W: 1.829, H: 1.47, WB: 2.686, FO: 0.91, RO: 1.094, TF: 1.543, TR: 1.535, WM: 2.003 };
export const AXLE_F = DIM.FO, AXLE_R = DIM.FO + DIM.WB, WHEEL_Y = 0.325, ARCH_R = 0.366;

/* ---------- plan outline, front centre to rear centre ---------- */
const PLAN = [[0, 0], [0.006, 0.15], [0.02, 0.28], [0.054, 0.452], [0.106, 0.567], [0.22, 0.71], [0.363, 0.812], [0.507, 0.865], [0.707, 0.889], [0.95, 0.893], [1.365, 0.888], [2.4, 0.89], [3.2, 0.893], [3.6, 0.893], [3.865, 0.883], [4.151, 0.859], [4.38, 0.804], [4.523, 0.71], [4.623, 0.567], [4.666, 0.395], [4.684, 0.2], [4.689, 0]];
// Extend past both centre points with their mirror images: the nose and tail stay smooth across z = 0.
const mirrorEnds = (p) => [[p[1][0], -p[1][1]], ...p, [p.at(-2)[0], -p.at(-2)[1]]];
const planCurve = new THREE.CatmullRomCurve3(mirrorEnds(PLAN).map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal");
planCurve.arcLengthDivisions = 1500;
const PLAN_ALL = planCurve.getLength(), PLAN_0 = (() => { const L = planCurve.getLengths(); let i = 1; while (planCurve.getPoint(i / (L.length - 1)).z < 0) i++; const a = planCurve.getPoint((i - 1) / (L.length - 1)).z, b = planCurve.getPoint(i / (L.length - 1)).z; return L[i - 1] + (L[i] - L[i - 1]) * (-a / (b - a)); })();
export const PLAN_LEN = PLAN_ALL - 2 * PLAN_0 - (planCurve.getLength() - PLAN_ALL);
function plan(q) {
  const u = Math.min(1, Math.max(0, q / PLAN_LEN)), k = (PLAN_0 + u * PLAN_LEN) / PLAN_ALL, p = planCurve.getPointAt(k), t = planCurve.getTangentAt(k);
  if (u < 0.0005) return { x: p.x, z: 0, nx: -1, nz: 0 };
  if (u > 0.9995) return { x: p.x, z: 0, nx: 1, nz: 0 };
  return { x: p.x, z: Math.max(0, p.z), nx: -t.z, nz: t.x };
}

/* ---------- how far the skin sits inside the outline at each height ---------- */
const dFront = curve([[0.19, 0.12], [0.207, 0.1], [0.236, 0.07], [0.288, 0.014], [0.36, 0.002], [0.445, 0], [0.52, 0.008], [0.602, 0.03], [0.7, 0.064], [0.745, 0.088], [0.765, 0.115], [0.85, 0.15]]);
const dRear = curve([[0.2, 0.32], [0.25, 0.26], [0.316, 0.12], [0.36, 0.05], [0.4, 0.016], [0.459, 0], [0.574, 0.01], [0.645, 0.028], [0.675, 0.05], [0.72, 0.088], [0.83, 0.106], [0.923, 0.086], [1.0, 0.07], [1.05, 0.058], [1.08, 0.056]]);
const dSideLow = curve([[0.19, 0.09], [0.21, 0.07], [0.24, 0.036], [0.29, 0.02], [0.35, 0.026], [0.445, 0.013], [0.55, 0.005], [0.66, 0], [0.78, 0.008], [0.86, 0.022], [1.1, 0.04]]);
export const creaseY = curve([[0.45, 0.76], [0.86, 0.862], [1.4, 0.889], [2.4, 0.915], [3.366, 0.942], [4.14, 0.972], [4.7, 0.99]]);
function dSide(x, y) {
  const c = creaseY(x), k = smooth(0.55, 1.1, x);
  const low = dSideLow(y) - 0.007 * k * Math.exp(-(((y - c) / 0.022) ** 2));
  if (y <= c) return low;
  const a = y - c;
  return dSideLow(c) - 0.007 * k + a * 0.5 + a * a * 3.6;
}
/** Wheel-arch lips stand slightly proud of the doors. */
const flare = (x, y) => [AXLE_F, AXLE_R].reduce((s, a) => s + 0.011 * Math.exp(-(((Math.hypot(x - a, y - WHEEL_Y) - ARCH_R - 0.012) / 0.034) ** 2)), 0);

const yTop = curve([[0, 0.752], [0.11, 0.757], [0.2, 0.778], [0.36, 0.802], [0.55, 0.838], [0.7, 0.872], [0.86, 0.905], [1.2, 0.958], [1.45, 0.99], [2.4, 1.003], [3.3, 1.016], [3.6, 1.026], [4.0, 1.043], [4.4, 1.052], [4.63, 1.058], [4.7, 1.058]]);
const yBot = curve([[0, 0.207], [0.5, 0.215], [0.9, 0.222], [3.6, 0.23], [3.97, 0.25], [4.28, 0.284], [4.55, 0.31], [4.69, 0.325]]);

function skin(q, y) {
  const c = plan(q), f = c.nx < 0 ? c.nx * c.nx : 0, r = c.nx > 0 ? c.nx * c.nx : 0, s = c.nz * c.nz;
  const d = f * dFront(y) + r * dRear(y) + s * (dSide(c.x, y) - flare(c.x, y));
  return [c.x - c.nx * d, y, Math.max(0, c.z - c.nz * d)];
}

// Sample density: finer where the outline turns.
const qMap = (() => {
  const N = 4000, w = [0];
  for (let i = 1; i <= N; i++) { const p = plan((i / N) * PLAN_LEN); w.push(w[i - 1] + 1 + 3.0 * p.nx * p.nx + 1.6 * Math.exp(-(((p.x - AXLE_F) / 0.4) ** 2)) + 1.6 * Math.exp(-(((p.x - AXLE_R) / 0.4) ** 2))); }
  return (u) => { const t = u * w[N]; let lo = 0, hi = N; while (hi - lo > 1) { const k = (lo + hi) >> 1; if (w[k] <= t) lo = k; else hi = k; } return ((lo + (t - w[lo]) / (w[hi] - w[lo])) / N) * PLAN_LEN; };
})();

const NU = 340, NV = 84;
const shell = orient(grid(NU, NV, (u, v) => {
  const q = qMap(u), x = plan(q).x, y = lerp(yBot(x), yTop(x), v);
  return { p: skin(q, y), q, r: PLAN_LEN - q };
}), ({ q }) => { const c = plan(q); return [c.nx, 0, c.nz]; });

/* ---------- bonnet, shoulders and boot deck ---------- */
const rim = shell.cells.map((row) => row[NV].p);
const rimZ = (x) => {
  if (x <= rim[0][0]) return 0;
  for (let i = 1; i < rim.length; i++) if (rim[i][0] >= x) { const a = rim[i - 1], b = rim[i]; return lerp(a[2], b[2], (x - a[0]) / (b[0] - a[0] || 1)); }
  return 0;
};
const yDeck = curve([[0, 0.752], [0.11, 0.758], [0.145, 0.8], [0.2, 0.838], [0.26, 0.866], [0.43, 0.921], [0.6, 0.959], [0.86, 0.989], [1.0, 1.0], [1.19, 1.004], [1.6, 1.01], [3.4, 1.05], [3.8, 1.085], [4.1, 1.106], [4.32, 1.113], [4.396, 1.093], [4.568, 1.079], [4.64, 1.066]]);
export function deckY(x, z) {
  const zt = Math.max(rimZ(x), 1e-3), t = Math.min(1, z / zt), h = yDeck(x), e = Math.min(yTop(x), h);
  let y = h - (h - e) * t ** 2.7;
  if (x < 1.4) {
    const k = smooth(0.14, 0.4, x) * (1 - t ** 8), zi = lerp(0.135, 0.195, x), zo = lerp(0.5, 0.67, smooth(0.2, 1.25, x));
    y += k * (0.007 * (1 - smooth(zi - 0.012, zi + 0.02, z)) + 0.01 * smooth(zo - 0.1, zo, z) * (1 - smooth(zo, zo + 0.035, z)));
  }
  return y;
}
const deck = orient(grid(NU, 64, (u, v, i) => {
  const [x, , zt] = rim[i], z = zt * (1 - (1 - v) ** 1.35);
  return { p: [x, v === 1 ? rim[i][1] : deckY(x, z), z] };
}), () => [0, 1, 0]);

/* ---------- glasshouse: a ring between the deck and the roof edge ---------- */
const BASE = [[1.12, 0], [1.14, 0.3], [1.22, 0.55], [1.335, 0.708], [1.5, 0.772], [1.9, 0.792], [2.4, 0.796], [2.9, 0.793], [3.3, 0.776], [3.6, 0.742], [3.88, 0.69], [4.08, 0.642], [4.215, 0.585], [4.295, 0.34], [4.323, 0]];
const ROOF = [[1.9, 0], [1.912, 0.25], [1.95, 0.44], [2.01, 0.525], [2.12, 0.557], [2.35, 0.572], [2.62, 0.577], [2.9, 0.572], [3.12, 0.562], [3.28, 0.55], [3.38, 0.54], [3.44, 0.528], [3.485, 0.495], [3.52, 0.28], [3.53, 0]];
const roofMid = curve([[1.9, 1.376], [2.033, 1.412], [2.205, 1.444], [2.434, 1.464], [2.606, 1.47], [2.863, 1.47], [3.079, 1.461], [3.251, 1.442], [3.423, 1.412], [3.53, 1.385]]);
const roofEdge = curve([[1.9, 1.374], [2.01, 1.372], [2.12, 1.386], [2.35, 1.408], [2.62, 1.418], [2.9, 1.414], [3.12, 1.4], [3.28, 1.383], [3.44, 1.36], [3.53, 1.383]]);
const ring = (pts) => { const c = new THREE.CatmullRomCurve3(mirrorEnds(pts).map(([x, z]) => new THREE.Vector3(x, 0, z)), false, "centripetal"), n = pts.length; return (u) => { const p = c.getPoint((1 + u * (n - 1)) / (n + 1)); return [p.x, Math.max(0, p.z)]; }; };
const base = ring(BASE), roof = ring(ROOF);
const RU = 300, RV = 60;
const house = orient(grid(RU, RV, (u, v) => {
  const [bx, bz] = base(u), [rx, rz] = roof(u), by = deckY(bx, bz) - 0.006, ry = roofEdge(rx);
  const e = 1e-3, a = base(Math.max(0, u - e)), b = base(Math.min(1, u + e)), tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz) || 1;
  const nx = -tz / l, nz = tx / l, bulge = 4 * v * (1 - v) * (nx < 0 ? lerp(0.022, 0.03, nx * nx) : lerp(0.022, 0.014, nx * nx));
  return { p: [lerp(bx, rx, v) + nx * bulge, lerp(by, ry, v) + bulge * 0.5, Math.max(0, lerp(bz, rz, v) + nz * bulge)], u, v, o: [nx, 0.4, nz] };
}), (c) => c.o);
const roofGrid = orient(grid(RU, 40, (u, v) => {
  const [x, zt] = roof(u), t = v, h = roofMid(x), e = roofEdge(x);
  return { p: [x, h - (h - e) * t ** 2.3, zt * t] };
}), () => [0, 1, 0]);

/* ---------- panel outlines ---------- */
// q: distance along the outline from the front centre; r: from the rear centre.
// Daylight opening of the side windows.
const DLO = [[1.53, 0.95], [3.47, 0.95], [3.47, 1.03], [3.545, 1.065], [3.6, 1.138], [3.566, 1.155], [3.423, 1.212], [3.222, 1.28], [2.936, 1.33], [2.68, 1.343], [2.46, 1.34], [2.262, 1.33], [2.033, 1.31], [1.862, 1.267], [1.69, 1.165], [1.53, 1.004]];
export const P = {
  headlight: poly([[0.462, 0.724], [0.418, 0.692], [0.51, 0.643], [0.8, 0.65], [1.02, 0.664], [1.138, 0.776], [0.8, 0.766]]),
  grille: sym([[0, 0.671], [0.05, 0.677], [0.184, 0.697], [0.42, 0.703], [0.46, 0.697], [0.51, 0.605], [0.4, 0.486], [0, 0.481]]),
  intake: sym([[0, 0.39], [0.262, 0.392], [0.6, 0.452], [0.9, 0.492], [1.0, 0.5], [1.035, 0.31], [0.98, 0.29], [0, 0.286]]),
  fog: poly([[0.65, 0.413], [0.92, 0.421], [0.945, 0.35], [0.9, 0.333], [0.56, 0.325]]),
  frontDoor: poly([[1.369, 1.2], [1.369, 0.946], [1.392, 0.8], [1.404, 0.55], [1.405, 0.35], [1.425, 0.318], [2.463, 0.318], [2.463, 0.6], [2.5, 0.8], [2.545, 1.2]]),
  rearDoor: poly([[2.463, 0.318], [2.98, 0.318], [3.07, 0.335], [3.19, 0.375], [3.2, 0.44], [3.245, 0.54], [3.32, 0.63], [3.43, 0.8], [3.55, 0.98], [3.62, 1.2], [2.545, 1.2], [2.5, 0.8], [2.463, 0.6]]),
  fender: poly([[0.5, 0.672], [0.62, 0.6], [0.62, 0.1], [1.31, 0.1], [1.31, 0.318], [1.405, 0.318], [1.404, 0.55], [1.392, 0.8], [1.369, 0.946], [1.369, 1.2], [0.2, 1.2], [0.1, 0.735]]),
  rearBumper: poly([[3.93, 0.5], [3.99, 0.59], [4.12, 0.645], [4.3, 0.664], [4.8, 0.673], [4.8, 0], [3.9, 0]]),
  tail: poly([[0.35, 0.936], [0.62, 0.984], [0.9, 0.985], [1.16, 0.968], [1.02, 0.803], [0.87, 0.857], [0.62, 0.873], [0.456, 0.88]]),
  gate: sym([[0, 1.5], [0.632, 1.5], [0.632, 0.98], [0.618, 0.87], [0.578, 0.715], [0.515, 0.676], [0, 0.676]]),
  reflector: poly([[0.56, 0.503], [0.98, 0.5], [0.95, 0.458], [0.56, 0.455]]),
  diffuser: sym([[0, 0.392], [0.652, 0.388], [0.74, 0.32], [0.79, 0.15], [0, 0.15]]),
  bonnet: sym([[0, 0.02], [0.4, 0.02], [0.7, 0.3], [0.765, 0.6], [0.775, 0.9], [0.752, 1.235], [0.7, 1.262], [0.5, 1.135], [0.25, 1.075], [0, 1.062]]),
  glassPlan: sym([...BASE.map(([x, z]) => [Math.max(0, z - 0.012), x])]),
  gateDeck: sym([[0, 3.9], [0.55, 3.9], [0.6, 4.2], [0.625, 4.4], [0.632, 4.8], [0, 4.8]]),
  dlo: poly(DLO),
  screen: sym([[0, 0.98], [0.695, 0.98], [0.69, 1.02], [0.572, 1.352], [0.4, 1.366], [0, 1.37]]),
  rearGlass: sym([[0, 1.122], [0.572, 1.122], [0.586, 1.14], [0.5, 1.352], [0.4, 1.37], [0, 1.376]]),
};
const arch = (c) => ARCH_R - Math.min(Math.hypot(c.p[0] - AXLE_F, c.p[1] - WHEEL_Y), Math.hypot(c.p[0] - AXLE_R, c.p[1] - WHEEL_Y));
const front = (f) => (c) => (c.q < 1.6 ? f(c.q, c.p[1]) : -1);
const rear = (f) => (c) => (c.r < 1.6 ? f(c.r, c.p[1]) : -1);
const side = (f) => (c) => f(c.p[0], c.p[1]);

/** Resolve overlapping outlines by priority and leave a shut line between them. */
function partition(g, list, gap, target, holes) {
  const memo = new Map();
  const val = (c, i) => { let m = memo.get(c); if (!m) memo.set(c, (m = [])); return (m[i] ??= list[i].f(c)); };
  list.forEach((item, i) => {
    if (item.skip) return;
    cut(target(item.name), g, (c) => { let d = holes ? -holes(c) : 1; for (let k = 0; k < i; k++) { d = Math.min(d, -val(c, k)); if (d < -0.03) return d; } return Math.min(d, val(c, i)) - (item.gap ?? gap); }, item.opt);
  });
}

export function buildPanels() {
  const out = {};
  const T = (n) => (out[n] ??= empty());
  const sheet = { depth: 0.016 }, door = { depth: 0.05 }, all = () => 1;
  const tail = rear(P.tail), gate = rear(P.gate), grille = front(P.grille);
  partition(shell, [
    { name: "headlightLens", f: front(P.headlight), gap: 0.001, opt: { depth: 0.03 } },
    { name: "grilleFrame", f: (c) => { const d = grille(c); return Math.min(d, 0.026 - d); }, gap: 0, opt: { depth: 0.03, offset: 0.007 } },
    { name: "grilleHole", f: grille, skip: true },
    { name: "fogLens", f: front(P.fog), gap: 0.002, opt: { depth: 0.02, offset: -0.012 } },
    { name: "intake", f: front(P.intake), gap: 0, opt: { depth: 0, offset: -0.03 } },
    { name: "tailInner", f: (c) => Math.min(tail(c), gate(c)), gap: 0.0016, opt: { depth: 0.02, offset: 0.004 } },
    { name: "tailOuter", f: tail, gap: 0.0016, opt: { depth: 0.02, offset: 0.004 } },
    { name: "gate", f: gate, opt: sheet },
    { name: "reflector", f: rear(P.reflector), gap: 0.001, opt: { depth: 0.01, offset: 0.002 } },
    { name: "diffuser", f: rear(P.diffuser), gap: 0, opt: { depth: 0, offset: -0.012 } },
    { name: "rearBumper", f: side(P.rearBumper), opt: sheet },
    { name: "frontDoor", f: side(P.frontDoor), opt: door },
    { name: "rearDoor", f: side(P.rearDoor), opt: door },
    { name: "fender", f: side(P.fender), opt: sheet },
    { name: "frontBumper", f: (c) => 0.68 - c.p[0], opt: sheet },
    { name: "sideBody", f: all, opt: sheet },
  ], 0.0022, T, arch);
  const D = (f) => (c) => f(c.p[2], c.p[0]);
  partition(deck, [
    { name: "hole", f: D(P.glassPlan), skip: true },
    { name: "bonnet", f: D(P.bonnet), opt: sheet },
    { name: "cowl", f: (c) => Math.min(1.32 - c.p[0], 0.735 - c.p[2], c.p[0] - 0.9), gap: 0.001, opt: { depth: 0, offset: -0.012 } },
    { name: "gate", f: D(P.gateDeck), opt: sheet },
    { name: "fender", f: (c) => 1.369 - c.p[0], opt: { depth: 0 } },
    { name: "doorTop", f: (c) => 3.58 - c.p[0], skip: true },
    { name: "sideBody", f: all, opt: { depth: 0 } },
  ], 0.0022, T);
  const S = side(P.dlo), dlo = (c) => (c.p[2] > 0.45 ? S(c) : -1), X = (a, b) => (c) => Math.min(c.p[0] - a, b - c.p[0]);
  const pane = (a, b) => (c) => Math.min(dlo(c) - 0.02, X(a, b)(c));
  const both = (f, g) => (c) => Math.min(f(c), g(c));
  partition(house, [
    { name: "windscreen", f: (c) => (c.p[0] < 2.2 ? P.screen(c.p[2], c.p[1]) : -1), gap: 0.001, opt: { depth: 0 } },
    { name: "rearGlass", f: (c) => (c.p[0] > 3.3 ? P.rearGlass(c.p[2], c.p[1]) : -1), gap: 0.001, opt: { depth: 0 } },
    { name: "gate", f: (c) => (c.p[0] > 3.3 ? P.gate(c.p[2] + (c.p[1] > 1.12 ? 0.16 * (c.p[1] - 1.12) : 0), 1) : -1), opt: sheet },
    { name: "glassFront", f: pane(1.4, 2.476), gap: 0, opt: { depth: 0 } },
    { name: "glassRear", f: pane(2.664, 3.224), gap: 0, opt: { depth: 0 } },
    { name: "glassQuarter", f: pane(3.246, 3.7), gap: 0, opt: { depth: 0 } },
    { name: "pillarFront", f: both(dlo, X(1, 2.542)), gap: 0.001, opt: { depth: 0.02 } },
    { name: "pillarRear", f: dlo, gap: 0.001, opt: { depth: 0.02 } },
    { name: "sideBody", f: all, opt: { depth: 0.02 } },
  ], 0.0018, T);
  cut(T("headlightBack"), shell, (c) => front(P.headlight)(c) - 0.001, { depth: 0, offset: -0.03 });
  cut(T("fogBack"), shell, (c) => front(P.fog)(c) + 0.004, { depth: 0, offset: -0.04 });
  // A dark layer behind the shut lines, open where the doors are.
  const doorway = (c) => Math.max(side(P.frontDoor)(c), side(P.rearDoor)(c));
  cut(T("under"), shell, (c) => Math.min(-arch(c) - 0.004, -doorway(c) - 0.012, -grille(c), -front(P.headlight)(c) - 0.002, -front(P.fog)(c), -tail(c) - 0.002, c.p[1] - 0.215), { depth: 0, offset: -0.017 });
  cut(T("grilleBack"), shell, (c) => grille(c) - 0.01, { depth: 0, offset: -0.045 });
  cut(T("tailBackInner"), shell, (c) => Math.min(tail(c), gate(c)) - 0.002, { depth: 0, offset: -0.016 });
  cut(T("tailBackOuter"), shell, (c) => Math.min(tail(c), -gate(c)) - 0.002, { depth: 0, offset: -0.016 });
  partition(roofGrid, [{ name: "roof", f: all, opt: { depth: 0 } }], 0, T);
  return out;
}

/* ---------- bright trim and seals: outlines traced onto the glasshouse ---------- */
/** Where a side-view (x, y) or front-view (z, y) point lands on the glasshouse. */
function onHouse(a, b, axis, keep) {
  let best = null, bd = Infinity;
  for (const row of house.cells) for (const c of row) { if (!keep(c.p)) continue; const d = (c.p[axis] - a) ** 2 + (c.p[1] - b) ** 2; if (d < bd) { bd = d; best = c; } }
  // Slide from the nearest vertex along its tangent plane to the exact point.
  const { p, n } = best, o = axis === 0 ? 2 : 0, q = [0, b, 0]; q[axis] = a;
  q[o] = p[o] - (n[axis] * (a - p[axis]) + n[1] * (b - p[1])) / (n[o] || 1e-6);
  return { p: q, n };
}
function trace(pts, axis, keep, lift, step = 0.02, open = false) {
  const out = [], n = pts.length;
  for (let i = 0; i < (open ? n - 1 : n); i++) { const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % n], k = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / step)); for (let j = 0; j < k; j++) out.push([lerp(ax, bx, j / k), lerp(ay, by, j / k)]); }
  if (open) out.push(pts.at(-1));
  return out.map(([a, b]) => { const h = onHouse(a, b, axis, keep); return new THREE.Vector3(...h.p.map((v, i) => v + h.n[i] * lift)); });
}
const sideOnly = (p) => p[2] > 0.45 && p[0] > 1.36 && p[0] < 3.75;
export function trims() {
  const top = DLO.slice(3), low = [[1.545, 1.0], [2.0, 1.006], [2.54, 1.012]], low2 = [[2.548, 1.012], [3.0, 1.02], [3.47, 1.032]];
  const split = top.findIndex(([x]) => x < 2.545), at = [2.545, 1.341];
  const T = (p) => trace(p, 0, sideOnly, 0.003, 0.03, true);
  const half = (pts, back) => trace(pts, 2, (p) => (back ? p[0] > 3.3 : p[0] < 2.2), 0.001, 0.03, true);
  return {
    front: [T([at, ...top.slice(split), low[0]]), T(low)], rear: [T([low2.at(-1), ...top.slice(0, split), at]), T(low2)],
    screen: half([[0.001, 0.985], [0.69, 0.985], [0.69, 1.02], [0.572, 1.352], [0.4, 1.366], [0.001, 1.37]], false),
    rearGlass: half([[0.001, 1.122], [0.572, 1.122], [0.586, 1.14], [0.5, 1.352], [0.4, 1.368], [0.001, 1.374]], true),
  };
}

/* ---------- placing small parts on the skin ---------- */
/** Point and outward normal on the nose: z across, y up. */
export const onFront = (z, y, lift = 0) => onEnd(z, y, lift, false);
export const onRear = (z, y, lift = 0) => onEnd(z, y, lift, true);
function onEnd(z, y, lift, back) {
  const a = Math.abs(z), f = (d) => skin(back ? PLAN_LEN - d : d, y);
  let lo = 0, hi = 1.6;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (f(m)[2] < a) lo = m; else hi = m; }
  return place(f, lo, y, (d, yy) => skin(back ? PLAN_LEN - d : d, yy), lift, z < 0, back);
}
/** Point and normal at distance d along the outline from the front (or rear) centre. */
export const alongFront = (d, y, lift = 0, right = false) => place(null, d, y, (k, yy) => skin(k, yy), lift, right, false);
export const alongRear = (d, y, lift = 0, right = false) => place(null, d, y, (k, yy) => skin(PLAN_LEN - k, yy), lift, right, true);
export function onSide(x, y, lift = 0, right = false) {
  let lo = 0.6, hi = PLAN_LEN - 0.6;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (skin(m, y)[0] < x) lo = m; else hi = m; }
  return place(null, lo, y, (k, yy) => skin(k, yy), lift, right, false);
}
function place(_f, d, y, at, lift, right) {
  const e = 0.004, p = at(d, y), a = at(Math.max(0, d - e), y), b = at(d + e, y), c = at(d, y - e), g = at(d, y + e);
  const u = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), v = new THREE.Vector3(g[0] - c[0], g[1] - c[1], g[2] - c[2]);
  const n = u.cross(v).normalize();
  if (n.x * (p[0] - 2.34) * 0.35 + n.z * p[2] < 0) n.negate();
  if (d < 0.02) { n.z = 0; n.normalize(); }
  const pos = new THREE.Vector3(...p).addScaledVector(n, lift);
  if (right) { pos.z *= -1; n.z *= -1; }
  return { pos, n };
}
export { toGeometry };

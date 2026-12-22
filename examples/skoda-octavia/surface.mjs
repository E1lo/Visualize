// Panel surfacing toolkit: smooth curves, dense analytic grids, and panels cut
// out of one shared surface by signed distance. Because every panel is a cut
// of the same surface, neighbouring panels always match and highlights run
// across the shut lines the way they do on a real body.
import * as THREE from "three";

/** Monotone cubic through [[x, y], ...]: smooth, and never overshoots the data. */
export function curve(pts) {
  const n = pts.length, xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) { m[i] = 0; continue; }
    const h0 = xs[i] - xs[i - 1], h1 = xs[i + 1] - xs[i], w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
    m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const k = (lo + hi) >> 1; if (xs[k] <= x) lo = k; else hi = k; }
    const h = xs[hi] - xs[lo], t = (x - xs[lo]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[lo] + (t3 - 2 * t2 + t) * h * m[lo] + (3 * t2 - 2 * t3) * ys[hi] + (t3 - t2) * h * m[hi];
  };
}

export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;

/** Signed distance to a closed polygon, positive inside. */
export function poly(pts) {
  const n = pts.length;
  return (x, y) => {
    let best = Infinity, inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[j];
      const ex = bx - ax, ey = by - ay, px = x - ax, py = y - ay;
      const t = Math.min(1, Math.max(0, (px * ex + py * ey) / (ex * ex + ey * ey || 1e-12)));
      const dx = px - ex * t, dy = py - ey * t;
      best = Math.min(best, dx * dx + dy * dy);
      if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
    return inside ? Math.sqrt(best) : -Math.sqrt(best);
  };
}

/** Mirror a half outline (first coordinate >= 0) so its centre line is not an edge. */
export const sym = (pts) => poly([...pts, ...pts.slice().reverse().map(([a, b]) => [-a - 1e-6, b])]);

/** Evaluate f(i, j) -> {p: [x, y, z], ...context} on a grid with smooth normals. */
export function grid(nu, nv, f) {
  const cells = [];
  for (let i = 0; i <= nu; i++) { const row = []; for (let j = 0; j <= nv; j++) row.push(f(i / nu, j / nv, i, j)); cells.push(row); }
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = sub(cells[Math.min(nu, i + 1)][j].p, cells[Math.max(0, i - 1)][j].p);
    const v = sub(cells[i][Math.min(nv, j + 1)].p, cells[i][Math.max(0, j - 1)].p);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n);
    cells[i][j].n = l > 1e-12 ? n.map((c) => c / l) : null;
  }
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) if (!cells[i][j].n) {
    const near = [cells[i][Math.max(0, j - 1)], cells[i][Math.min(nv, j + 1)], cells[Math.min(nu, i + 1)][j], cells[Math.max(0, i - 1)][j]].find((c) => c.n);
    cells[i][j].n = near ? near.n.slice() : [0, 1, 0];
  }
  // The car is mirrored about z = 0, so a normal on the centre line has no z.
  for (const row of cells) for (const c of row) if (Math.abs(c.p[2]) < 1e-6) { const l = Math.hypot(c.n[0], c.n[1]) || 1; c.n = [c.n[0] / l, c.n[1] / l, 0]; }
  return { nu, nv, cells };
}

/** Make every normal agree with an outward direction out(cell) -> [x, y, z]. */
export function orient(g, out) {
  for (const row of g.cells) for (const c of row) {
    const o = out(c);
    if (c.n[0] * o[0] + c.n[1] * o[1] + c.n[2] * o[2] < 0) c.n = c.n.map((v) => -v);
  }
  return g;
}

/**
 * Cut one panel out of a grid where sdf(cell) >= 0.
 * depth > 0 folds the cut edge inward, which gives the sheet a visible return
 * flange; offset pushes the whole panel along its normal.
 */
export function cut(target, g, sdf, { depth = 0.014, offset = 0 } = {}) {
  const val = g.cells.map((row) => row.map(sdf));
  const at = (c, o) => [c.p[0] + c.n[0] * o, c.p[1] + c.n[1] * o, c.p[2] + c.n[2] * o];
  const mix = (a, b, t) => {
    const n = [0, 1, 2].map((k) => lerp(a.n[k], b.n[k], t)), l = Math.hypot(...n) || 1;
    return { p: [0, 1, 2].map((k) => lerp(a.p[k], b.p[k], t)), n: n.map((v) => v / l), edge: true };
  };
  const tri = (a, b, c) => {
    // Wind each triangle so its face normal agrees with the surface normal.
    const e1 = [0, 1, 2].map((k) => b.p[k] - a.p[k]), e2 = [0, 1, 2].map((k) => c.p[k] - a.p[k]);
    const f = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const flip = f[0] * a.n[0] + f[1] * a.n[1] + f[2] * a.n[2] < 0;
    for (const v of flip ? [a, c, b] : [a, b, c]) { target.pos.push(...at(v, offset)); target.nor.push(...v.n); }
  };
  const wall = (a, b) => {
    const d = [0, 1, 2].map((k) => b.p[k] - a.p[k]);
    const s = [d[1] * a.n[2] - d[2] * a.n[1], d[2] * a.n[0] - d[0] * a.n[2], d[0] * a.n[1] - d[1] * a.n[0]];
    const l = Math.hypot(...s) || 1, n = s.map((v) => v / l);
    const q = [at(a, offset), at(b, offset), at(b, offset - depth), at(a, offset - depth)];
    for (const k of [0, 1, 2, 0, 2, 3]) { target.edge.pos.push(...q[k]); target.edge.nor.push(...n); }
  };
  for (let i = 0; i < g.nu; i++) for (let j = 0; j < g.nv; j++) {
    const ids = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
    if (ids.every(([a, b]) => val[a][b] < 0)) continue;
    for (const t of [[0, 1, 2], [0, 2, 3]]) {
      const v = t.map((k) => ({ c: g.cells[ids[k][0]][ids[k][1]], d: val[ids[k][0]][ids[k][1]] }));
      const out = [];
      for (let k = 0; k < 3; k++) {
        const a = v[k], b = v[(k + 1) % 3];
        if (a.d >= 0) out.push(a.c);
        if ((a.d >= 0) !== (b.d >= 0)) out.push(mix(a.c, b.c, a.d / (a.d - b.d)));
      }
      for (let k = 1; k + 1 < out.length; k++) tri(out[0], out[k], out[k + 1]);
      if (depth) { const e = out.filter((c) => c.edge); if (e.length === 2) wall(e[0], e[1]); }
    }
  }
  return target;
}

export const empty = () => ({ pos: [], nor: [], edge: { pos: [], nor: [] } });

/** Buffer geometry from a cut; both = true adds the mirrored right-hand side. */
export function toGeometry({ pos, nor }, both = false, mirror = false) {
  const P = [], N = [];
  const add = (s) => {
    for (let i = 0; i < pos.length; i += 9) for (const k of s < 0 ? [0, 2, 1] : [0, 1, 2]) {
      P.push(pos[i + k * 3], pos[i + k * 3 + 1], s * pos[i + k * 3 + 2]);
      N.push(nor[i + k * 3], nor[i + k * 3 + 1], s * nor[i + k * 3 + 2]);
    }
  };
  if (both || !mirror) add(1);
  if (both || mirror) add(-1);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  return g;
}

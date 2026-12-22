// Everything that is not sheet metal: lamps, trim, wheels, cabin and running gear.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { AXLE_F, AXLE_R, DIM, P, WHEEL_Y, alongFront, alongRear, buildPanels, onFront, onRear, onSide, toGeometry, trims } from "./body.mjs";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, side: THREE.DoubleSide, ...o });
const phys = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, side: THREE.DoubleSide, ...o });
const glow = (color, off = 0x15181b) => { const m = std(off, { emissive: color, emissiveIntensity: 0, roughness: 0.3 }); m.userData.glow = true; return m; };

export function materials() {
  return {
    paint: phys(0x1f78ad, { metalness: 0.35, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.04 }),
    edge: std(0x0c1a24, { roughness: 0.9 }),
    glass: phys(0x1a2329, { metalness: 0.2, roughness: 0.04, transparent: true, opacity: 0.46, clearcoat: 1 }),
    lens: phys(0xcfdde6, { roughness: 0.03, transparent: true, opacity: 0.2, clearcoat: 1 }),
    redLens: phys(0xb30d14, { roughness: 0.08, transparent: true, opacity: 0.72, clearcoat: 1 }),
    chrome: std(0xe4e8ea, { metalness: 0.95, roughness: 0.16 }),
    gloss: phys(0x07090a, { roughness: 0.3, clearcoat: 0.45, clearcoatRoughness: 0.12 }),
    black: std(0x101214, { roughness: 0.75 }),
    lampBack: std(0x24292d, { metalness: 0.7, roughness: 0.35 }),
    rubber: std(0x17191b, { roughness: 0.88 }),
    alloy: std(0xbfc5c9, { metalness: 0.8, roughness: 0.3 }),
    alloyDark: std(0x3b4146, { metalness: 0.7, roughness: 0.42 }),
    cast: std(0x9aa0a3, { metalness: 0.55, roughness: 0.52 }),
    steel: std(0x6e757a, { metalness: 0.75, roughness: 0.4 }),
    copper: std(0xb4673a, { metalness: 0.7, roughness: 0.4 }),
    plastic: std(0x24282b, { roughness: 0.66 }),
    trim: std(0x2d3235, { roughness: 0.82 }),
    cloth: std(0x4a5157, { roughness: 0.95 }),
    beige: std(0xb9b2a3, { roughness: 0.92 }),
    carpet: std(0x1d2022, { roughness: 1 }),
    screen: glow(0x2f8fd0, 0x0a0f13),
    drl: glow(0xf4f8ff, 0xaab2b8), low: glow(0xffffff, 0x79838a), turn: glow(0xff9a1a, 0x8d8272),
    tail: glow(0xff1a1a, 0x5a0c0f), brake: glow(0xff2a20, 0x6a0f12), reverse: glow(0xffffff, 0xb9bec2),
  };
}

const mesh = (g, m, p, r) => { const o = new THREE.Mesh(g, m); if (p) o.position.set(...p); if (r) o.rotation.set(...r); o.castShadow = !m.transparent; o.receiveShadow = true; return o; };
export const rbox = (w, h, d, m, p, r, k = 0.02) => mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(k, w / 2.01, h / 2.01, d / 2.01)), m, p, r);
export const cyl = (r, h, m, p, axis = "y", r2 = r, seg = 32) => { const g = new THREE.CylinderGeometry(r2, r, h, seg); if (axis === "x") g.rotateZ(-Math.PI / 2); if (axis === "z") g.rotateX(Math.PI / 2); return mesh(g, m, p); };
export const tube = (pts, r, m, seg = 48, k = 8) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : V(...p))), false, "centripetal"), seg, r, k), m);
const group = (...c) => { const g = new THREE.Group(); g.add(...c.flat()); return g; };
const mirrored = (make) => group(make(1), make(-1));

function label(text, w, h, { bg = null, fg = "#fff", font = 700, size = 0.62, spacing = 0 } = {}) {
  const c = document.createElement("canvas"); c.width = 1024; c.height = Math.round((1024 * h) / w);
  const x = c.getContext("2d");
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); x.strokeStyle = "#8a9095"; x.lineWidth = 10; x.strokeRect(5, 5, c.width - 10, c.height - 10); }
  x.fillStyle = fg; x.font = `${font} ${Math.round(c.height * size)}px Arial, sans-serif`; x.textAlign = "center"; x.textBaseline = "middle";
  try { x.letterSpacing = `${spacing}px`; } catch { /* older engines draw it unspaced */ }
  x.fillText(text, c.width / 2 + spacing / 2, c.height / 2 + c.height * 0.03);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), std(0xffffff, { map: t, transparent: !bg, roughness: 0.4, side: THREE.FrontSide }));
}
const face = (o, { pos, n }) => { o.position.copy(pos); o.lookAt(pos.clone().add(n)); return o; };
const strip = (at, pts, lift, r, m, right) => {
  const dense = [];
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 8; k++) dense.push([0, 1].map((j) => pts[i][j] + ((pts[i + 1][j] - pts[i][j]) * k) / 8));
  dense.push(pts.at(-1));
  return tube(dense.map(([d, y]) => at(d, y, lift, right).pos), r, m, dense.length * 2, 6);
};

function wheel(M, side) {
  const g = new THREE.Group(), spin = new THREE.Group(), R = WHEEL_Y, w = 0.112, r = 0.232;
  const lathe = (pts, m) => mesh(new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), 72).rotateX(Math.PI / 2), m);
  spin.add(lathe([[r, -w * 0.9], [r + 0.02, -w], [R - 0.022, -w * 0.98], [R - 0.004, -w * 0.82], [R, -w * 0.5], [R, w * 0.5], [R - 0.004, w * 0.82], [R - 0.022, w * 0.98], [r + 0.02, w], [r, w * 0.9]], M.rubber));
  for (const z of [-0.045, -0.015, 0.015, 0.045]) spin.add(mesh(new THREE.TorusGeometry(R - 0.001, 0.003, 4, 72), M.black, [0, 0, z]));
  spin.add(lathe([[r + 0.004, w * 0.92], [r - 0.008, w * 0.95], [r - 0.016, w * 0.8], [r - 0.024, w * 0.3], [r - 0.028, -w * 0.88], [r, -w * 0.9]], M.alloy));
  // Ten swept blades, each a tapering plate leaning into the direction of travel.
  const s = new THREE.Shape(); s.moveTo(0.04, -0.017); s.bezierCurveTo(0.1, -0.02, 0.16, -0.004, 0.217, 0.022); s.lineTo(0.21, 0.066); s.bezierCurveTo(0.15, 0.03, 0.1, 0.012, 0.04, 0.012);
  const blade = new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 10 });
  const pa = blade.attributes.position; for (let i = 0; i < pa.count; i++) pa.setZ(i, pa.getZ(i) + 0.05 + 0.045 * (Math.hypot(pa.getX(i), pa.getY(i)) / 0.22) ** 2); blade.computeVertexNormals();
  for (let i = 0; i < 10; i++) { const b = mesh(blade, M.alloy); b.rotation.z = (i * Math.PI) / 5; spin.add(b); }
  spin.add(cyl(0.058, 0.03, M.alloy, [0, 0, 0.055], "z", 0.05), cyl(0.028, 0.006, M.chrome, [0, 0, 0.073], "z"));
  for (let i = 0; i < 5; i++) { const a = (i * Math.PI * 2) / 5; spin.add(cyl(0.008, 0.012, M.steel, [Math.cos(a) * 0.043, Math.sin(a) * 0.043, 0.068], "z", 0.008, 6)); }
  const disc = cyl(0.158, 0.022, M.steel, [0, 0, -0.012], "z", 0.158, 56); spin.add(disc, cyl(0.08, 0.05, M.alloyDark, [0, 0, 0.01], "z"));
  g.add(spin, rbox(0.07, 0.15, 0.07, M.alloyDark, [0.13, 0.02, -0.01], [0, 0, -0.1]));
  if (side < 0) g.rotation.y = Math.PI;
  return { g, spin };
}

function seat(M, x, z) {
  const g = group(
    rbox(0.52, 0.13, 0.5, M.cloth, [0, 0.42, 0], [0, 0, 0.1], 0.05),
    rbox(0.5, 0.1, 0.1, M.trim, [0, 0.45, 0.225], [0, 0, 0.1], 0.045), rbox(0.5, 0.1, 0.1, M.trim, [0, 0.45, -0.225], [0, 0, 0.1], 0.045),
    rbox(0.13, 0.62, 0.46, M.cloth, [0.315, 0.74, 0], [0, 0, -0.33], 0.06),
    rbox(0.15, 0.52, 0.09, M.trim, [0.29, 0.71, 0.215], [0, 0, -0.33], 0.045), rbox(0.15, 0.52, 0.09, M.trim, [0.29, 0.71, -0.215], [0, 0, -0.33], 0.045),
    rbox(0.09, 0.19, 0.26, M.cloth, [0.445, 1.13, 0], [0, 0, -0.18], 0.045),
    rbox(0.48, 0.1, 0.4, M.black, [0, 0.31, 0], null, 0.03));
  g.position.set(x, 0, z); return g;
}

export function buildCar(M) {
  const G = {}, node = (n) => (G[n] ??= new THREE.Group());
  const S = buildPanels(), put = (n, k, m, o) => { const e = new THREE.Mesh(toGeometry(S[k], o === undefined, o < 0), m); e.castShadow = !m.transparent; e.receiveShadow = true; e.name = k; node(n).add(e); if (S[k].edge.pos.length) { const w = new THREE.Mesh(toGeometry(S[k].edge, o === undefined, o < 0), m === M.chrome || m === M.redLens ? m : M.edge); w.name = `${k}-edge`; node(n).add(w); } return e; };
  const doors = {}, windows = {}, trim = trims(), flip = (p, s) => p.map((v) => V(v.x, v.y, v.z * s));
  const seal = (n, half, m, r) => node(n).add(tube([...flip(half, -1).reverse(), ...half], r, m, half.length * 3, 6));

  /* sheet metal and glass */
  put("bonnet", "bonnet", M.paint); put("body", "fender", M.paint); put("body", "sideBody", M.paint); put("body", "roof", M.paint);
  put("body", "cowl", M.black); put("body", "under", M.black); put("body", "windscreen", M.glass);
  put("tailgate", "gate", M.paint); put("tailgate", "rearGlass", M.glass);
  put("frontBumper", "frontBumper", M.paint); put("frontBumper", "intake", M.gloss); put("frontBumper", "grilleFrame", M.chrome); put("frontBumper", "grilleBack", M.black);
  put("rearBumper", "rearBumper", M.paint); put("rearBumper", "diffuser", M.black); put("rearBumper", "reflector", M.redLens);
  put("lights", "headlightLens", M.lens); put("lights", "headlightBack", M.lampBack); put("lights", "fogLens", M.lens); put("lights", "fogBack", M.lampBack);
  put("lights", "tailOuter", M.redLens); put("lights", "tailBackOuter", M.lampBack);
  put("tailgate", "tailInner", M.redLens); put("tailgate", "tailBackInner", M.lampBack);
  for (const [s, k] of [[1, "L"], [-1, "R"]]) {
    for (const [d, list, px] of [["F", ["frontDoor", "pillarFront", "glassFront"], 1.4], ["R", ["rearDoor", "pillarRear", "glassRear", "glassQuarter"], 2.5]]) {
      const name = `door${d}${k}`, h = node(name);
      for (const n of list) {
        const e = put(name, n, n.startsWith("glass") ? M.glass : n.startsWith("pillar") ? M.gloss : M.paint, s);
        if (n === "glassFront" || n === "glassRear") windows[d + k] = e;
      }
      for (const p of trim[d === "F" ? "front" : "rear"]) h.add(tube(flip(p, s), 0.0062, M.chrome, p.length * 2, 6));
      // Door card, armrest and speaker sit just behind the outer skin.
      const cx = d === "F" ? 1.93 : 2.86, w = d === "F" ? 0.96 : 0.62;
      h.add(rbox(w, 0.5, 0.035, M.trim, [cx, 0.71, s * 0.775], null, 0.017), rbox(w * 0.62, 0.05, 0.075, M.plastic, [cx + 0.05, 0.72, s * 0.735], null, 0.02), cyl(0.075, 0.012, M.black, [cx - w * 0.34, 0.54, s * 0.755], "z"));
      const hx = d === "F" ? 2.33 : 3.29, a = onSide(hx, 0.862, 0.026, s < 0);
      const grip = rbox(0.175, 0.024, 0.017, M.paint, null, null, 0.008); grip.position.copy(a.pos); grip.rotation.set(0, d === "R" ? 0 : 0, 0.02);
      const cup = mesh(new THREE.SphereGeometry(1, 24, 12), M.black); cup.scale.set(0.06, 0.026, 0.006); cup.position.copy(onSide(hx, 0.856, 0.001, s < 0).pos);
      h.add(grip, cup, cyl(0.007, 0.028, M.paint, [hx - 0.075, a.pos.y, a.pos.z - s * 0.012], "z"), cyl(0.007, 0.028, M.paint, [hx + 0.075, a.pos.y, a.pos.z - s * 0.012], "z"));
      doors[d + k] = { h, hinge: V(px, 0.7, s * 0.845), s };
    }
    /* mirror: rides on the front door */
    const m = new THREE.Group(), top = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.6), low = new THREE.SphereGeometry(1, 40, 14, 0, Math.PI * 2, Math.PI * 0.6, Math.PI * 0.4);
    const shape = (g) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const q = (v, e) => Math.sign(v) * Math.abs(v) ** e; x = q(x, 0.72); y = q(y, 0.8); z = q(z, 0.72); if (x > 0.45) x = 0.45 + (x - 0.45) * 0.25; p.setXYZ(i, x * 0.115 + 0.06 * Math.max(0, z), y * 0.071 * (1 - 0.18 * Math.max(0, z)), z * 0.11); } g.computeVertexNormals(); return g; };
    m.add(mesh(shape(top), M.paint), mesh(shape(low), M.gloss), rbox(0.012, 0.098, 0.165, M.chrome, [0.066, 0.004, 0.0], [0, -0.28, 0], 0.005), rbox(0.075, 0.03, 0.15, M.gloss, [-0.01, -0.07, -0.105], [0.35, 0, 0], 0.013));
    m.add(tube([[-0.103, 0.0, -0.05], [-0.108, 0.004, 0.02], [-0.07, 0.006, 0.075], [-0.01, 0.006, 0.1]], 0.006, M[k === "L" ? "turnL" : "turnR"] ?? M.turn, 24, 6));
    m.position.set(1.655, 1.047, 0.892); if (s < 0) { m.scale.z = -1; m.position.z *= -1; } node(`doorF${k}`).add(m);
  }

  seal("body", trim.screen, M.black, 0.006); seal("tailgate", trim.rearGlass, M.black, 0.006);

  /* nose */
  const nose = node("frontBumper");
  for (let i = -10; i <= 10; i++) {
    const z = i * 0.0452; let lo = null, hi = null;
    for (let y = 0.47; y < 0.72; y += 0.003) if (P.grille(Math.abs(z) * 1.01, y) > 0.024) { lo ??= y; hi = y; }
    if (lo === null || hi - lo < 0.02) continue;
    const a = onFront(z, lo, -0.012).pos, b = onFront(z, hi, -0.012).pos, d = b.clone().sub(a), s = rbox(0.034, d.length(), 0.013, M.gloss, null, null, 0.005);
    s.position.copy(a).add(b).multiplyScalar(0.5); s.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); nose.add(s);
  }
  // Radar-transparent insert in the middle of the grille keeps the same ribbed look.
  nose.add(face(group([-2, -1, 0, 1, 2].map((i) => rbox(0.019, 0.095, 0.016, M.gloss, [i * 0.0275, 0, 0], null, 0.004)), rbox(0.142, 0.1, 0.006, M.black, [0, 0, -0.006], null, 0.003)), onFront(0, 0.578, 0.004)));
  nose.add(face(group(rbox(0.545, 0.13, 0.016, M.black, [0, 0, -0.012], null, 0.006), label("OCTAVIA", 0.52, 0.112, { bg: "#0b0d0f" })), onFront(0, 0.398, 0.028)));
  nose.add(tube(Array.from({ length: 25 }, (_, i) => { const d = (i - 12) / 12; return alongFront(Math.abs(d) * 0.93, 0.302, -0.008, d < 0).pos; }), 0.006, M.chrome, 80, 6));
  const badge = group(cyl(0.043, 0.008, M.chrome, null, "z", 0.043, 48), cyl(0.034, 0.01, M.gloss, null, "z", 0.034, 48)); badge.position.set(0.112, 0.787, 0); badge.lookAt(-1, 1.32, 0); node("bonnet").add(badge);

  /* lamps */
  const L = node("lights"), TG = node("tailgate");
  for (const r of [false, true]) {
    const turn = r ? M.turnR ?? M.turn : M.turnL ?? M.turn;
    for (const [d, y] of [[0.6, 0.686], [0.83, 0.705]]) L.add(face(group(rbox(0.1, 0.05, 0.02, M.gloss, null, null, 0.008), rbox(0.034, 0.03, 0.026, M.low, [-0.022, 0, 0.003], null, 0.008), rbox(0.034, 0.03, 0.026, M.low, [0.022, 0, 0.003], null, 0.008)), alongFront(d, y, -0.018, r)));
    L.add(strip(alongFront, [[0.545, 0.654], [0.7, 0.659], [0.745, 0.735]], -0.008, 0.0045, M.drl, r), strip(alongFront, [[0.78, 0.661], [0.99, 0.675], [1.05, 0.748]], -0.008, 0.0045, M.drl, r));
    L.add(strip(alongFront, [[0.52, 0.72], [0.72, 0.744]], -0.012, 0.004, turn, r), strip(alongFront, [[0.775, 0.747], [1.03, 0.758]], -0.012, 0.004, turn, r));
    L.add(strip(alongFront, [[0.64, 0.372], [0.9, 0.38]], -0.022, 0.012, M.low, r));
    L.add(strip(alongRear, [[0.66, 0.972], [0.9, 0.972], [1.11, 0.957], [1.0, 0.828], [0.9, 0.868]], -0.004, 0.0055, M.tail, r), strip(alongRear, [[0.68, 0.945], [1.05, 0.937]], -0.004, 0.0065, M.brake, r), strip(alongRear, [[0.68, 0.915], [1.02, 0.905]], -0.004, 0.0065, turn, r));
    TG.add(strip(alongRear, [[0.38, 0.934], [0.6, 0.971]], -0.004, 0.0055, M.tail, r), strip(alongRear, [[0.44, 0.925], [0.6, 0.945]], -0.004, 0.0065, M.brake, r), strip(alongRear, [[0.47, 0.897], [0.6, 0.896]], -0.004, 0.009, M.reverse, r));
  }
  const stop3 = rbox(0.02, 0.012, 0.3, M.brake, [3.552, 1.366, 0], [0, 0, -0.4], 0.005); TG.add(stop3);

  /* tail */
  TG.add(face(group(rbox(0.545, 0.13, 0.016, M.black, [0, 0, -0.012], null, 0.006), label("OCTAVIA", 0.52, 0.112, { bg: "#0b0d0f" })), onRear(0, 0.842, 0.026)));
  TG.add(face(label("ŠKODA", 0.6, 0.05, { fg: "#e3e7ea", size: 0.82, spacing: 120 }), onRear(0, 0.985, 0.006)));
  node("body").add(mesh(new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [0.13, -0.022], [0.11, 0.05], [0.085, 0.05]].map((p) => new THREE.Vector2(...p))), { depth: 0.012, bevelSize: 0.014, bevelThickness: 0.012, bevelSegments: 4 }), M.gloss, [3.33, 1.427, -0.006]));
  for (const z of [0.42, -0.25]) node("body").add(tube([[1.2, 1.015, z], [1.21, 1.03, z - 0.25], [1.25, 1.035, z - 0.52 > -0.6 ? z - 0.5 : -0.6]], 0.008, M.black, 24, 6));
  /* wheel-arch liners, floor and firewall close the shell off */
  for (const x of [AXLE_F, AXLE_R]) for (const s of [1, -1]) { const g = new THREE.CylinderGeometry(0.375, 0.375, 0.34, 48, 1, true, Math.PI * 0.45, Math.PI * 1.1).rotateX(Math.PI / 2); node("floor").add(mesh(g, M.black, [x, WHEEL_Y, s * 0.69])); }
  node("floor").add(rbox(2.0, 0.03, 1.5, M.carpet, [2.28, 0.235, 0], null, 0.01), rbox(0.95, 0.03, 0.98, M.carpet, [3.7, 0.41, 0], null, 0.01), rbox(0.03, 0.62, 1.42, M.black, [1.31, 0.6, 0], null, 0.01), rbox(1.75, 0.13, 0.26, M.carpet, [2.2, 0.29, 0], null, 0.05), rbox(2.0, 0.11, 0.1, M.black, [2.26, 0.27, 0.76], null, 0.02), rbox(2.0, 0.11, 0.1, M.black, [2.26, 0.27, -0.76], null, 0.02));

  /* wheels */
  const spins = [], wheels = {};
  for (const [k, x, t] of [["F", AXLE_F, DIM.TF], ["R", AXLE_R, DIM.TR]]) for (const [n, s] of [["L", 1], ["R", -1]]) { const w = wheel(M, s); w.g.position.set(x, WHEEL_Y, (s * t) / 2); node(`wheel${k}${n}`).add(w.g); spins.push([w.spin, s]); wheels[k + n] = w.g; }

  /* cabin */
  const C = node("cabin");
  C.add(seat(M, 2.02, 0.37), seat(M, 2.02, -0.37));
  C.add(rbox(0.5, 0.16, 1.3, M.cloth, [2.98, 0.43, 0], [0, 0, 0.1], 0.06), rbox(0.14, 0.6, 1.28, M.cloth, [3.33, 0.75, 0], [0, 0, -0.42], 0.06));
  for (const z of [0.42, 0, -0.42]) C.add(rbox(0.09, 0.15, 0.25, M.cloth, [3.49, 1.08, z], [0, 0, -0.3], 0.04));
  C.add(rbox(0.42, 0.13, 1.44, M.plastic, [1.5, 0.915, 0], [0, 0, 0.05], 0.05), rbox(0.24, 0.3, 1.42, M.trim, [1.56, 0.74, 0], [0, 0, -0.12], 0.07), rbox(0.06, 0.05, 1.42, M.beige, [1.69, 0.845, 0], null, 0.02));
  C.add(rbox(0.018, 0.165, 0.27, M.gloss, [1.715, 0.965, 0], [0, 0, -0.12], 0.008), rbox(0.004, 0.145, 0.25, M.screen, [1.727, 0.965, 0], [0, 0, -0.12], 0.002));
  C.add(rbox(0.12, 0.13, 0.3, M.gloss, [1.6, 0.985, 0.37], [0, 0, -0.2], 0.03), rbox(0.004, 0.105, 0.25, M.screen, [1.664, 0.985, 0.37], [0, 0, -0.2], 0.002));
  const wheelS = group(mesh(new THREE.TorusGeometry(0.18, 0.015, 14, 56), M.trim), rbox(0.15, 0.1, 0.045, M.plastic, null, null, 0.022), rbox(0.34, 0.028, 0.02, M.plastic, null, null, 0.01), rbox(0.03, 0.17, 0.02, M.plastic, [0, -0.09, 0], null, 0.01)); wheelS.rotation.set(0, Math.PI / 2, 0); const col = group(wheelS, cyl(0.03, 0.26, M.plastic, [-0.14, 0, 0], "x"), tube([[-0.05, 0.01, 0.03], [-0.045, 0.03, 0.12], [-0.04, 0.045, 0.2]], 0.009, M.plastic, 16, 6)); col.position.set(1.835, 0.9, 0.37); col.rotation.z = -0.38; C.add(col);
  C.add(rbox(0.85, 0.2, 0.2, M.plastic, [2.08, 0.42, 0], null, 0.05), rbox(0.3, 0.05, 0.17, M.gloss, [1.83, 0.525, 0], null, 0.02), rbox(0.05, 0.03, 0.04, M.chrome, [1.86, 0.56, 0], null, 0.012), rbox(0.3, 0.07, 0.17, M.cloth, [2.32, 0.55, 0], null, 0.03));
  for (const [z, w] of [[0.42, 0.05], [0.3, 0.08]]) C.add(rbox(0.02, 0.09, w, M.alloyDark, [1.44, 0.44, z], [0, 0, 0.5], 0.008));
  C.add(rbox(0.02, 0.07, 0.24, M.gloss, [1.98, 1.29, 0], [0, 0, -0.1], 0.02));

  /* running gear */
  const E = node("engine");
  E.add(rbox(0.33, 0.33, 0.44, M.cast, [0.75, 0.5, -0.24], [0, 0, 0.12], 0.03), rbox(0.29, 0.13, 0.42, M.alloy, [0.77, 0.71, -0.24], [0, 0, 0.12], 0.03), rbox(0.3, 0.09, 0.4, M.plastic, [0.78, 0.8, -0.24], [0, 0, 0.12], 0.035), rbox(0.3, 0.12, 0.38, M.alloyDark, [0.74, 0.29, -0.24], null, 0.03));
  for (let i = 0; i < 4; i++) E.add(rbox(0.055, 0.05, 0.045, M.black, [0.8, 0.855, -0.39 + i * 0.1], null, 0.012), tube([[0.9, 0.7, -0.39 + i * 0.1], [0.97, 0.69, -0.36 + i * 0.08], [1.0, 0.62, -0.3 + i * 0.05]], 0.02, M.cast, 16));
  E.add(tube([[0.62, 0.72, -0.38], [0.53, 0.72, -0.36], [0.5, 0.66, -0.2], [0.52, 0.62, 0.0]], 0.035, M.plastic, 24), rbox(0.11, 0.1, 0.38, M.plastic, [0.56, 0.68, -0.24], null, 0.04));
  E.add(cyl(0.065, 0.06, M.cast, [1.02, 0.58, -0.17], "z"), cyl(0.055, 0.06, M.alloy, [1.02, 0.58, -0.1], "z"), cyl(0.075, 0.03, M.black, [0.75, 0.38, -0.485], "z"), cyl(0.04, 0.03, M.black, [0.68, 0.62, -0.485], "z"));
  E.add(mesh(new THREE.TorusGeometry(0.135, 0.008, 6, 40).scale(0.62, 1.2, 1), M.black, [0.7, 0.5, -0.49]), rbox(0.3, 0.1, 0.28, M.plastic, [0.76, 0.86, 0.28], null, 0.04), tube([[0.76, 0.86, 0.14], [0.8, 0.84, 0.05], [0.98, 0.74, -0.02], [1.03, 0.62, -0.1]], 0.032, M.black, 24));
  node("underBonnet").add(rbox(0.19, 0.19, 0.28, M.black, [1.0, 0.74, 0.52], null, 0.012), rbox(0.2, 0.03, 0.29, M.trim, [1.0, 0.845, 0.52], null, 0.01), cyl(0.012, 0.025, M.steel, [0.95, 0.87, 0.61]), rbox(0.05, 0.03, 0.05, new THREE.MeshStandardMaterial({ color: 0xc22a22, roughness: 0.5 }), [0.95, 0.87, 0.43], null, 0.01), rbox(0.13, 0.11, 0.19, M.black, [1.19, 0.78, 0.56], null, 0.015), rbox(0.1, 0.1, 0.12, M.alloy, [1.08, 0.66, -0.52], null, 0.01), cyl(0.06, 0.12, M.beige, [1.1, 0.8, -0.35]), cyl(0.03, 0.02, M.black, [1.1, 0.87, -0.35]));
  const T = node("gearbox");
  T.add(cyl(0.18, 0.1, M.cast, [0.77, 0.47, 0.04], "z", 0.15), rbox(0.3, 0.29, 0.24, M.cast, [0.8, 0.46, 0.2], null, 0.06), cyl(0.09, 0.09, M.alloy, [0.75, 0.52, 0.34], "z"), rbox(0.17, 0.13, 0.06, M.plastic, [0.68, 0.55, 0.32], null, 0.02), cyl(0.085, 0.16, M.cast, [0.91, 0.36, 0.12], "z"));
  for (const s of [1, -1]) T.add(tube([[0.91, 0.36, s > 0 ? 0.2 : 0.03], [0.91, 0.335, s * 0.5], [0.91, 0.325, s * 0.66]], 0.016, M.steel, 20), cyl(0.04, 0.09, M.rubber, [0.91, 0.357, s > 0 ? 0.25 : -0.52], "z", 0.028), cyl(0.045, 0.08, M.rubber, [0.91, 0.326, s * 0.64], "z", 0.03));
  const K = node("cooling");
  K.add(rbox(0.04, 0.42, 0.68, M.alloyDark, [0.33, 0.47, 0], [0, 0, 0.06], 0.012), rbox(0.02, 0.38, 0.62, M.steel, [0.29, 0.47, 0], [0, 0, 0.06], 0.006), rbox(0.05, 0.42, 0.66, M.black, [0.39, 0.47, 0], [0, 0, 0.06], 0.02), cyl(0.17, 0.02, M.plastic, [0.42, 0.47, 0.1], "x"), cyl(0.05, 0.05, M.steel, [0.44, 0.47, 0.1], "x"));
  for (let i = 0; i < 7; i++) { const a = (i * Math.PI * 2) / 7, b = rbox(0.008, 0.11, 0.045, M.trim, [0.435, 0.47 + Math.cos(a) * 0.1, 0.1 + Math.sin(a) * 0.1], [a, 0.3, 0], 0.003); K.add(b); }
  K.add(tube([[0.38, 0.64, -0.28], [0.48, 0.66, -0.32], [0.62, 0.64, -0.34]], 0.02, M.rubber), tube([[0.38, 0.3, 0.28], [0.5, 0.3, 0.2], [0.66, 0.36, 0.05]], 0.02, M.rubber));
  const X = node("exhaust");
  X.add(tube([[1.03, 0.52, -0.16], [1.1, 0.36, -0.14], [1.3, 0.22, -0.06], [1.8, 0.2, 0.0], [2.8, 0.2, 0.0], [3.1, 0.24, -0.05], [3.35, 0.32, -0.2], [3.6, 0.36, -0.3]], 0.026, M.steel, 120, 10), cyl(0.062, 0.26, M.alloy, [1.12, 0.36, -0.14], "y"), cyl(0.055, 0.42, M.steel, [2.2, 0.2, 0], "x"), rbox(0.24, 0.15, 0.62, M.steel, [4.18, 0.33, 0.06], null, 0.07), tube([[3.6, 0.36, -0.3], [3.8, 0.36, -0.3], [3.98, 0.34, -0.2], [4.08, 0.33, -0.12]], 0.026, M.steel));
  const F = node("fuel");
  F.add(rbox(0.5, 0.2, 1.02, M.plastic, [3.08, 0.31, 0], null, 0.07), cyl(0.07, 0.03, M.black, [3.0, 0.425, -0.24]), tube([[3.15, 0.38, -0.48], [3.4, 0.5, -0.66], [3.62, 0.8, -0.76]], 0.024, M.black), tube([[2.9, 0.26, 0.2], [2.2, 0.21, 0.2], [1.4, 0.24, 0.2], [1.1, 0.5, 0.05]], 0.006, M.copper, 60, 6));
  const spring = (x, y, z, h, r, n) => tube(Array.from({ length: n * 10 + 1 }, (_, i) => [x + Math.cos((i * Math.PI) / 5) * r, y + (h * i) / (n * 10), z + Math.sin((i * Math.PI) / 5) * r]), 0.0075, M.steel, n * 16, 6);
  const FS = node("frontAxle"), RS = node("rearAxle");
  FS.add(rbox(0.3, 0.05, 0.74, M.alloyDark, [1.0, 0.24, 0], null, 0.02), cyl(0.024, 0.86, M.steel, [1.08, 0.32, 0], "z"), cyl(0.045, 0.24, M.alloy, [1.1, 0.33, -0.16], "z"), tube([[1.08, 0.36, 0.3], [1.3, 0.5, 0.35], [1.5, 0.74, 0.37], [1.72, 0.86, 0.37]], 0.014, M.steel));
  for (const s of [1, -1]) {
    FS.add(tube([[0.92, 0.25, s * 0.68], [1.0, 0.24, s * 0.42], [1.12, 0.24, s * 0.36]], 0.02, M.cast), tube([[1.08, 0.32, s * 0.42], [1.06, 0.31, s * 0.66]], 0.01, M.steel), cyl(0.027, 0.36, M.alloyDark, [0.95, 0.56, s * 0.585], "y"), cyl(0.013, 0.2, M.chrome, [0.95, 0.8, s * 0.575], "y"), spring(0.95, 0.6, s * 0.58, 0.22, 0.068, 5), cyl(0.075, 0.02, M.black, [0.95, 0.845, s * 0.575], "y"), rbox(0.08, 0.2, 0.06, M.cast, [0.92, 0.34, s * 0.65], null, 0.02));
    RS.add(tube([[3.62, 0.27, s * 0.66], [3.64, 0.27, s * 0.3]], 0.02, M.cast), tube([[3.2, 0.33, s * 0.6], [3.45, 0.32, s * 0.63], [3.6, 0.32, s * 0.66]], 0.022, M.alloyDark), tube([[3.52, 0.42, s * 0.66], [3.55, 0.42, s * 0.34]], 0.014, M.cast), spring(3.66, 0.3, s * 0.47, 0.22, 0.055, 4), cyl(0.024, 0.32, M.alloyDark, [3.76, 0.5, s * 0.62], "y"), cyl(0.011, 0.2, M.chrome, [3.76, 0.72, s * 0.62], "y"), rbox(0.09, 0.2, 0.05, M.cast, [3.6, 0.33, s * 0.655], null, 0.02));
  }
  RS.add(rbox(0.26, 0.06, 0.66, M.alloyDark, [3.6, 0.31, 0], null, 0.02));
  return { G, doors, windows, spins, wheels };
}

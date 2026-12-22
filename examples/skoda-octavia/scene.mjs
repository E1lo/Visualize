// The live 3D scene: Visualize's Engine A stage, the car, the harness and effects.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { createStudioStage } from "../../src/studio/engine-a.ts";
import { DIM } from "./body.mjs";
import { buildCar, cyl, materials, rbox } from "./parts.mjs";
import { ASSEMBLIES, BUSES, EDGES, LINKS, NODES, UNITS } from "./data.mjs";

const OFF = -DIM.L / 2, V3 = (a) => new THREE.Vector3(...a);
export const CAMS = {
  hero: [[-4.55, 1.5, 4.3], [0.1, 0.6, 0]], side: [[0, 1.0, 7.6], [0, 0.6, 0]], front: [[-5.9, 1.05, 2.1], [-0.6, 0.6, 0]], rear: [[5.4, 1.5, 3.1], [0.5, 0.65, 0]],
  left: [[-2.9, 2.0, 5.1], [-0.1, 0.62, 0]], right: [[-2.9, 1.9, -6.0], [-0.3, 0.6, -0.2]], top: [[-1.2, 8.6, 0.9], [-0.1, 0.4, 0]],
  engineBay: [[-4.6, 2.9, 2.5], [-1.15, 0.62, 0.05]], dash: [[-2.9, 2.1, 3.3], [-0.75, 0.7, 0.3]], exploded: [[-6.2, 3.3, 6.0], [0.05, 0.8, 0]],
};
const PAINTS = { "Синій": 0x1f78ad, "Білий": 0xe9ecec, "Сірий": 0x6d757b, "Чорний": 0x0d1114, "Червоний": 0xa31420 };
export const COLORS = PAINTS;

/** Shortest harness route between two nodes. */
function route(a, b) {
  const D = { [a]: 0 }, from = {}, todo = new Set(Object.keys(NODES)), near = {};
  for (const [p, q] of EDGES) { const d = V3(NODES[p]).distanceTo(V3(NODES[q])); (near[p] ??= []).push([q, d]); (near[q] ??= []).push([p, d]); }
  while (todo.size) {
    let k = null; for (const n of todo) if (D[n] !== undefined && (k === null || D[n] < D[k])) k = n;
    if (k === null || k === b) break; todo.delete(k);
    for (const [n, d] of near[k] ?? []) if (D[n] === undefined || D[k] + d < D[n]) { D[n] = D[k] + d; from[n] = k; }
  }
  const out = [b]; while (out[0] !== a) { if (!from[out[0]]) return [a, b]; out.unshift(from[out[0]]); } return out;
}

/** Join meshes that share a material and never move apart: hundreds of draw calls become dozens. */
function weld(top, movers) {
  top.updateWorldMatrix(true, true);
  const sets = new Map(), gone = [];
  top.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material) || !o.visible) return;
    let home = o.parent; while (home !== top && !movers.has(home)) home = home.parent;
    if (movers.has(o)) return;
    const k = [home.id, o.material.id, o.castShadow, o.receiveShadow, o.renderOrder].join(); if (!sets.has(k)) sets.set(k, { home, o, list: [] });
    const m = home.matrixWorld.clone().invert().multiply(o.matrixWorld), g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const n of Object.keys(g.attributes)) if (n !== "position" && n !== "normal" && !(n === "uv" && o.material.map)) g.deleteAttribute(n);
    g.morphAttributes = {}; g.clearGroups(); g.applyMatrix4(m);
    if (m.determinant() < 0) for (const a of Object.values(g.attributes)) for (let i = 0; i < a.count; i += 3) for (let c = 0; c < a.itemSize; c++) { const t = a.getComponent(i + 1, c); a.setComponent(i + 1, c, a.getComponent(i + 2, c)); a.setComponent(i + 2, c, t); }
    sets.get(k).list.push(g); gone.push(o);
  });
  for (const o of gone) { o.removeFromParent(); o.geometry.dispose(); }
  for (const { home, o, list } of sets.values()) { const g = mergeGeometries(list), n = new THREE.Mesh(g, o.material); n.castShadow = o.castShadow; n.receiveShadow = o.receiveShadow; n.renderOrder = o.renderOrder; home.add(n); for (const x of list) x.dispose(); }
}

export function mount(canvas, { dark, onPick, onHover }) {
  const presets = Object.fromEntries(Object.entries(CAMS).map(([k, [position, target]]) => [k, { position, target, zoom: 1 }]));
  const stage = createStudioStage(canvas, { theme: "light", cameraMode: "telephoto", fov: 30, cameraPresets: presets, initialCamera: "hero", gtao: false, pixelRatioCap: 1.6 });
  const { renderer } = stage; renderer.shadowMap.autoUpdate = false;
  // The stage moves the camera; this module decides when a new picture is worth drawing.
  canvas.__studioSkipDraw = true;
  // Older laptops with built-in Intel graphics get smaller shadows from the start.
  const gl = renderer.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info"), weak = /intel/i.test(String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ""));
  if (weak) stage.scene.traverse((o) => { if (o.isDirectionalLight && o.castShadow) o.shadow.mapSize.set(1024, 1024); });
  // The skin is one thin sheet: push the shadow lookup off it, or it shades itself in stripes.
  stage.scene.traverse((o) => { if (o.isDirectionalLight && o.castShadow) { o.shadow.normalBias = 0.035; o.shadow.bias = -0.0004; } });
  const M = materials(); M.turnL = M.turn.clone(); M.turnR = M.turn.clone();
  const car = buildCar(M), root = new THREE.Group(); root.position.x = OFF; stage.root.add(root);
  const groupOf = {};
  for (const a of ASSEMBLIES) for (const [g, d] of Object.entries(a.g)) groupOf[g] = { a: a.id, d: V3(d) };
  for (const [k, g] of Object.entries(car.G)) { root.add(g); g.userData.asm = groupOf[k]?.a ?? "cabin"; }
  groupOf.underBonnet = { a: "engine", d: V3([-0.35, 0.95, 0.2]) }; car.G.underBonnet.userData.asm = "engine";
  groupOf.floor = { a: "body", d: new THREE.Vector3() };

  // Each assembly owns its materials, so it can fade or light up on its own.
  const own = {}; // asm -> Map(base material -> clone)
  const shared = new Set([M.turnL, M.turnR, M.drl, M.low, M.tail, M.brake, M.reverse, M.screen, M.paint]);
  const mats = {};
  for (const [k, g] of Object.entries(car.G)) {
    const asm = k === "floor" ? "floor" : g.userData.asm, map = (own[asm] ??= new Map());
    g.traverse((o) => { if (!o.isMesh) return; const b = o.material; if (!map.has(b)) { const c = b.clone(); c.userData = { ...b.userData, base: b, op: b.opacity, tr: b.transparent }; map.set(b, c); (mats[asm] ??= []).push(c); } o.material = map.get(b); });
  }
  const movers = new Set([...Object.values(car.doors).map((d) => d.h), ...Object.values(car.windows)]);
  for (const g of Object.values(car.G)) weld(g, movers);
  const each = (base, f) => { for (const m of Object.values(own)) { const c = m.get(base); if (c) f(c); } };

  /* ground */
  const shade = document.createElement("canvas"); shade.width = shade.height = 256;
  const sx = shade.getContext("2d"), gr = sx.createRadialGradient(128, 128, 20, 128, 128, 126); gr.addColorStop(0, "rgba(0,0,0,.62)"); gr.addColorStop(0.62, "rgba(0,0,0,.34)"); gr.addColorStop(1, "rgba(0,0,0,0)"); sx.fillStyle = gr; sx.fillRect(0, 0, 256, 256);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(5.9, 2.9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shade), transparent: true, depthWrite: false })); ground.position.y = 0.002; ground.renderOrder = -1; stage.root.add(ground);

  // Name tags for the exploded view sit at the middle of each assembly.
  const middle = {}; root.updateMatrixWorld(true);
  for (const a of ASSEMBLIES) { const k = Object.keys(a.g)[0], b = new THREE.Box3().setFromObject(car.G[k]), c = b.getCenter(new THREE.Vector3()); c.x -= OFF; if (a.id === "body") c.y = 1.42; middle[a.id] = { k, c, name: a.name }; }

  /* dimensions */
  const dims = new THREE.Group(); root.add(dims);
  const dimLine = (a, b, t) => { const A = V3(a), B = V3(b), d = B.clone().sub(A).normalize(), n = V3(t).multiplyScalar(0.07), p = [A, B, A.clone().add(n), A.clone().sub(n), B.clone().add(n), B.clone().sub(n)]; dims.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(p), new THREE.LineBasicMaterial({ color: 0xe0482a }))); void d; };
  dimLine([0, 0.02, 1.25], [DIM.L, 0.02, 1.25], [0, 0, 1]); dimLine([DIM.FO, 0.02, 1.08], [DIM.FO + DIM.WB, 0.02, 1.08], [0, 0, 1]); dimLine([DIM.L + 0.3, 0, 0], [DIM.L + 0.3, DIM.H, 0], [0, 0, 1]); dimLine([-0.25, 0.02, -DIM.W / 2], [-0.25, 0.02, DIM.W / 2], [1, 0, 0]);
  const DIMTAGS = [[[DIM.L * 0.3, 0.02, 1.25], "4689 мм"], [[DIM.L * 0.62, 0.02, 1.08], "база 2686 мм"], [[DIM.L + 0.3, 0.9, 0], "1470 мм"], [[-0.25, 0.02, 0.2], "1829 мм"]];

  /* control units */
  const elec = new THREE.Group(); elec.visible = false; root.add(elec);
  const units = {};
  for (const u of UNITS) {
    const col = u.hub ? 0xffffff : u.kind === "power" ? 0xc9302c : u.kind === "lamp" ? 0xf2b84b : u.kind === "small" ? 0x9fb0ba : u.kind === "round" ? 0xb9c2c7 : new THREE.Color(BUSES[(u.bus ?? [])[0]]?.color ?? "#9fb0ba").lerp(new THREE.Color(0x20282d), 0.25).getHex();
    const m = new THREE.MeshStandardMaterial({ transparent: true, color: col, roughness: 0.42, metalness: 0.15, emissive: col, emissiveIntensity: 0.12 });
    const [w, h, d] = u.size, g = new THREE.Group(); g.position.set(...u.pos);
    if (u.kind === "round") { const lenZ = d >= w; g.add(lenZ ? cyl(Math.min(w, h) / 2, d, m, null, "z") : cyl(Math.min(h, d) / 2, w, m, null, "x")); }
    else { g.add(rbox(w, h, d, m, null, null, 0.012)); if (!["small", "lamp", "power"].includes(u.kind)) g.add(rbox(w * 0.5, 0.025, d * 0.7, M.black, [0, -h / 2 - 0.01, 0], null, 0.005)); }
    const hit = new THREE.Mesh(new THREE.BoxGeometry(Math.max(w, 0.09), Math.max(h, 0.09), Math.max(d, 0.09)), new THREE.MeshBasicMaterial({ visible: false })); g.add(hit);
    g.traverse((o) => { o.userData.unit = u.id; }); elec.add(g); units[u.id] = { u, g, m, base: 0.12, pos: V3(u.pos) };
  }

  /* wires: real loom routes, with each network offset so a bundle stays legible */
  const lane = Object.fromEntries(Object.keys(BUSES).map((k, i) => { const a = (i * Math.PI * 2) / 11; return [k, [Math.cos(a) * 0.022, Math.sin(a) * 0.022]]; }));
  const wires = new Map(), key = (a, b, k) => [a, b].sort().join("|") + k;
  function wire(a, b, bus) {
    const id = key(a, b, bus); if (wires.has(id)) return wires.get(id);
    const A = units[a], B = units[b], [oy, oz] = lane[bus], close = A.pos.distanceTo(B.pos) < 0.42 || A.u.node === B.u.node;
    const mid = close ? [A.pos.clone().lerp(B.pos, 0.5).add(new THREE.Vector3(0.03, -0.05, 0))] : route(A.u.node, B.u.node).map((n) => V3(NODES[n]));
    const raw = [A.pos.clone(), ...mid.map((p) => p.add(new THREE.Vector3(oz * 0.5, oy, oz))), B.pos.clone()];
    // Straight runs with rounded corners, like a taped loom.
    const path = new THREE.CurvePath(); let last = raw[0];
    for (let i = 1; i < raw.length - 1; i++) { const p = raw[i], r = Math.min(0.09, last.distanceTo(p) * 0.45, p.distanceTo(raw[i + 1]) * 0.45), s = p.clone().add(last.clone().sub(p).setLength(r)), e = p.clone().add(raw[i + 1].clone().sub(p).setLength(r)); path.add(new THREE.LineCurve3(last, s)); path.add(new THREE.QuadraticBezierCurve3(s, p, e)); last = e; }
    path.add(new THREE.LineCurve3(last, raw.at(-1)));
    const pts = path.getSpacedPoints(Math.max(12, Math.round(path.getLength() * 34))), curve = new THREE.CatmullRomCurve3(pts), c = new THREE.Color(BUSES[bus].color);
    const m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.55, roughness: 0.5, transparent: true });
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, pts.length, bus === "v12" ? 0.011 : 0.0078, 6), m); elec.add(mesh);
    const w = { mesh, m, curve, bus, a, len: path.getLength(), want: 0 }; wires.set(id, w); return w;
  }
  for (const l of LINKS) wire(...l);
  const dots = Array.from({ length: 48 }, () => { const d = new THREE.Mesh(new THREE.SphereGeometry(0.02, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffffff })); d.visible = false; elec.add(d); return d; });

  /* parking sensor echoes */
  const echoes = [-0.5, -0.18, 0.18, 0.5].flatMap((z) => [0, 1, 2].map((i) => { const e = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 32, 1.5).rotateZ(-0.75).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x12b5a6, transparent: true })); e.position.set(4.66 - Math.abs(z) * 0.12, 0.55, z); e.userData.k = i / 3; e.visible = false; root.add(e); return e; }));

  /* state */
  let seen = "", posed = "", stale = true, scale = 1, slow = 0;
  const S = { mode: "out", explode: 0, pick: null, buses: new Set(Object.keys(BUSES)), step: null, fx: {}, user: {}, dims: false, dark, t: 0 };
  const now = { explode: 0, ghost: 0, doors: 0, bonnet: 0, gate: 0, window: 0 };
  const palette = () => (S.mode === "elec" ? "#0b1216" : S.dark ? "#15191b" : "#dedbd3");
  const bg = new THREE.Color(palette());
  function theme(d) { S.dark = d; stage.setTheme("light"); stage.scene.background = bg; ground.material.opacity = d ? 0.95 : 0.8; stale = true; }
  theme(dark);
  // One pass per see-through surface: two would make Three.js rebuild its materials on every frame.
  stage.scene.traverse((o) => { if (o.material) o.material.forceSinglePass = true; });
  const pivot = (g, h, axis, a) => { g.position.set(0, 0, 0); g.quaternion.setFromAxisAngle(axis, a); g.position.copy(h).sub(h.clone().applyQuaternion(g.quaternion)); };
  const UP = new THREE.Vector3(0, 1, 0), ZZ = new THREE.Vector3(0, 0, 1), HB = V3([1.2, 0.98, 0]), HG = V3([3.5, 1.4, 0]);
  const near = (k, to, dt, s = 4) => { now[k] += (to - now[k]) * (1 - Math.exp(-dt * s)); if (Math.abs(to - now[k]) < 1e-4) now[k] = to; return now[k]; };

  function update(dt) {
    S.t += dt; const fx = { ...S.user, ...S.fx }, e = near("explode", S.mode === "parts" ? S.explode : 0, dt, 5), ghost = near("ghost", S.mode === "elec" ? 1 : 0, dt, 5);
    bg.lerp(new THREE.Color(palette()), 1 - Math.exp(-dt * 6));
    near("doors", fx.doors ? 1 : 0, dt); near("bonnet", fx.bonnet ? 1 : 0, dt); near("gate", fx.gate ? 1 : 0, dt); near("window", fx.window ? 1 : 0, dt, 1.4);
    for (const { h, hinge, s } of Object.values(car.doors)) pivot(h, hinge, UP, -s * now.doors * 1.05);
    pivot(car.G.bonnet, HB, ZZ, -now.bonnet * 0.95); pivot(car.G.tailgate, HG, ZZ, now.gate * 1.15);
    for (const [k, g] of Object.entries(car.G)) { if (!/^(door|bonnet|tailgate)/.test(k)) g.position.set(0, 0, 0); if (groupOf[k]) g.position.addScaledVector(groupOf[k].d, e * 1.5); }
    car.G.underBonnet.visible = S.mode !== "elec";
    car.windows.FR.position.set(0, -0.37 * now.window, 0.025 * now.window);
    ground.visible = S.mode !== "elec";

    // Fade: electrics ghosts the car; picking an assembly dims the others.
    for (const [asm, list] of Object.entries(mats)) {
      const outer = ["body", "bonnet", "doors", "tailgate", "bumpers"].includes(asm);
      let k = 1 - ghost * (outer ? 0.83 : asm === "floor" ? 0.92 : asm === "lights" ? 0.45 : asm === "wheels" ? 0.62 : asm === "cabin" ? 0.86 : 0.78);
      if (S.mode === "parts" && S.pick && S.pick !== asm) k *= 0.13;
      for (const m of list) {
        const goal = m.userData.op * (m.userData.glow && S.mode === "elec" ? 1 : k), o = (m.opacity += (goal - m.opacity) * (1 - Math.exp(-dt * 7)));
        const tr = m.userData.tr || o < 0.985; if (tr !== m.transparent) { m.transparent = tr; m.needsUpdate = true; } m.depthWrite = !m.userData.tr && o > 0.6;
      }
    }
    const blink = S.t % 0.72 < 0.38 ? 1 : 0, lit = (b, v) => each(b, (c) => { c.emissiveIntensity += (v - c.emissiveIntensity) * Math.min(1, dt * 22); });
    lit(M.drl, fx.drl || fx.low ? 2.6 : 0); lit(M.low, fx.low ? 3.4 : 0); lit(M.tail, fx.low || fx.tail ? 1.5 : 0); lit(M.brake, fx.brake ? 3.6 : 0); lit(M.reverse, fx.reverse ? 2.6 : 0);
    lit(M.turnL, (fx.turnL || fx.hazard) && blink ? 3.4 : 0); lit(M.turnR, (fx.turnR || fx.hazard) && blink ? 3.4 : 0); lit(M.screen, fx.screen || fx.low || S.mode === "out" ? 0.8 : 0);
    car.G.engine.position.y += fx.engine ? Math.sin(S.t * 60) * 0.0012 : 0;
    echoes.forEach((o) => { o.visible = !!fx.waves; const k = (S.t * 0.7 + o.userData.k) % 1; o.scale.setScalar(0.06 + k * 0.62); o.material.opacity = (1 - k) * 0.85; });
    dims.visible = !!S.dims && S.mode === "out";

    /* electrics */
    elec.visible = ghost > 0.02;
    if (elec.visible) {
      const st = S.step, act = st ? new Set(st.w.map((w) => key(...w))) : null, on = st ? new Set(st.u) : null;
      for (const [id, w] of wires) {
        const pickHit = S.pick && id.split(/[|]/).some((p, i) => (i ? p.startsWith(S.pick) && BUSES[p.slice(S.pick.length)] : p === S.pick));
        const goal = st ? (act.has(id) ? 1 : 0.05) : S.pick ? (pickHit ? 1 : 0.07) : S.buses.has(w.bus) ? 0.85 : 0;
        w.m.opacity += (goal * ghost - w.m.opacity) * (1 - Math.exp(-dt * 9)); w.mesh.visible = w.m.opacity > 0.01; w.m.emissiveIntensity = st && act.has(id) ? 1.1 : 0.55;
      }
      for (const u of Object.values(units)) { const hot = st ? on.has(u.u.id) : S.pick === u.u.id; const goal = hot ? 0.75 + 0.35 * Math.sin(S.t * 6) : 0.1; u.m.emissiveIntensity += (goal - u.m.emissiveIntensity) * Math.min(1, dt * 10); const dim = (st || S.pick) && !hot ? 0.2 : 1; u.m.opacity += (dim - u.m.opacity) * Math.min(1, dt * 9); u.m.depthWrite = u.m.opacity > 0.6; const s = hot ? 1.18 : 1; u.g.scale.lerp(new THREE.Vector3(s, s, s), Math.min(1, dt * 9)); }
      let n = 0;
      if (st) for (const [a, b, bus] of st.w) { const w = wire(a, b, bus), count = Math.min(8, Math.max(2, Math.round(w.len * 2.4))); for (let i = 0; i < count && n < dots.length; i++) { let k = (S.t * (0.95 / Math.max(0.5, w.len)) + i / count) % 1; if (st.lock) k = Math.min(k, 0.96); const d = dots[n++]; w.curve.getPointAt(w.a === a ? k : 1 - k, d.position); d.visible = true; d.material.color.set(st.lock ? "#ff5a4a" : "#ffffff"); } }
      while (n < dots.length) dots[n++].visible = false;
    }
    stage.render(dt); return draw(fx);
  }

  /* Draw only when the picture changed, and redo shadows only when a part moved. */
  const r3 = (v) => Math.round(v * 1000);
  function draw(fx) {
    const c = stage.camera, pose = [now.explode, now.doors, now.bonnet, now.gate, now.window].map(r3).join();
    let glow = 0, fade = 0; for (const l of Object.values(mats)) for (const m of l) { fade += m.opacity; glow += m.emissiveIntensity ?? 0; }
    if (elec.visible) { for (const w of wires.values()) fade += w.m.opacity; for (const u of Object.values(units)) { fade += u.m.opacity; glow += u.m.emissiveIntensity; } }
    const moving = S.step || fx.waves || fx.engine ? S.t : 0;
    const sig = [pose, r3(now.ghost), r3(fade), r3(glow), r3(moving), r3(bg.r + bg.g * 3 + bg.b * 7), S.mode, S.pick, dims.visible, ...c.position.toArray().map(r3), ...c.quaternion.toArray().map((v) => Math.round(v * 1e4)), r3(c.zoom), r3(c.fov ?? 0)].join();
    if (sig === seen && !stale) return false;
    if (pose !== posed || stale) renderer.shadowMap.needsUpdate = true;
    seen = sig; posed = pose; stale = false; renderer.render(stage.scene, c); return true;
  }
  const fit = () => { stage.resize(); if (scale < 1) { renderer.setPixelRatio(renderer.getPixelRatio() * scale); renderer.setSize(canvas.clientWidth, canvas.clientHeight, false); } stale = true; };
  /** Told how long each drawn frame took; lowers the resolution when the machine cannot keep up. */
  function pace(ms) {
    slow = Math.max(0, slow + (ms > 36 ? 1 : -0.5)); if (slow < 8 || scale <= 0.5) return;
    slow = 0; scale = scale > 0.8 ? 0.7 : 0.5; if (scale === 0.5) renderer.shadowMap.enabled = false; fit();
  }
  /** Compile both the solid and the faded version of every material up front, off the main thread where the browser can. */
  async function warm() {
    const all = Object.values(mats).flat(), solid = all.filter((m) => !m.transparent), shown = elec.visible;
    elec.visible = true;
    try {
      const a = renderer.compileAsync(stage.scene, stage.camera); await a;
      for (const m of solid) { m.transparent = true; m.needsUpdate = true; } await renderer.compileAsync(stage.scene, stage.camera);
    } finally { for (const m of solid) { m.transparent = false; m.needsUpdate = true; } elec.visible = shown; stale = true; }
  }

  /* pointer: a click that did not drag picks what is under it */
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(); let down = null;
  const under = (ev) => {
    const r = canvas.getBoundingClientRect(); ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ptr, stage.camera);
    if (S.mode === "elec") {
      const hits = ray.intersectObject(elec, true).filter((h) => h.object.userData.unit); if (!hits.length) return null;
      // Neighbours overlap from some angles: in the drill, a tap that passes through the target counts.
      const near = S.quiz && hits.find((h) => h.object.userData.unit === S.quiz && h.distance - hits[0].distance < 1);
      return (near || hits[0]).object.userData.unit;
    }
    if (S.mode === "parts") { let o = ray.intersectObjects(Object.values(car.G), true).find((h) => h.object.material.opacity > 0.3)?.object; while (o && !o.userData.asm) o = o.parent; return o?.userData.asm ?? null; }
    return null;
  };
  canvas.addEventListener("pointerdown", (ev) => { down = [ev.clientX, ev.clientY]; });
  canvas.addEventListener("pointerup", (ev) => { if (down && Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) < 6 && S.mode !== "out") onPick(under(ev)); down = null; });
  canvas.addEventListener("pointercancel", () => { down = null; });
  canvas.addEventListener("pointerleave", (ev) => onHover(null, ev));
  let hoverAt = 0; canvas.addEventListener("pointermove", (ev) => { if (ev.pointerType === "touch" || ev.buttons || performance.now() - hoverAt < 60) return; hoverAt = performance.now(); onHover(under(ev), ev); });

  const project = (p) => { const v = p.clone(); v.x += OFF; v.project(stage.camera); return { x: (v.x * 0.5 + 0.5) * canvas.clientWidth, y: (-v.y * 0.5 + 0.5) * canvas.clientHeight, on: v.z < 1 }; };
  return {
    S, update, theme, resize: fit, pace, warm, redraw: () => { stale = true; }, stage, units, wires,
    camera(k) { // Step back on narrow screens so the whole car still fits.
      const c = CAMS[k]; if (!c) return; const asp = canvas.clientWidth / Math.max(1, canvas.clientHeight), f = Math.max(1, 1.5 / asp), t = V3(c[1]), p = V3(c[0]).sub(t).multiplyScalar(f).add(t);
      stage.setCameraPreset(k, { position: p.toArray(), target: c[1], zoom: 1 }); stage.goToCamera(k, 1);
    },
    paint(hex) { each(M.paint, (c) => { c.color.set(hex); c.metalness = hex === 0xe9ecec ? 0.05 : 0.35; }); stale = true; },
    tags() {
      if (S.mode === "out") return S.dims ? DIMTAGS.map(([p, t]) => ({ t, ...project(V3(p)) })) : [];
      if (S.mode === "parts") return (S.pick ? [S.pick] : canvas.clientWidth < 520 || S.explode < 0.45 ? [] : ASSEMBLIES.map((a) => a.id)).map((id) => ({ t: middle[id].name, hot: id === S.pick, ...project(middle[id].c.clone().add(car.G[middle[id].k].position)) }));
      if (S.mode !== "elec" || now.ghost < 0.6 || S.quiz) return [];
      return (S.step ? S.step.u : S.pick ? [S.pick] : canvas.clientWidth < 520 ? ["J519", "J623", "R242", "TL"] : ["J533", "J519", "J623", "J104", "R242", "J285", "bat", "TL", "J769"]).map((id) => ({ t: units[id].u.code, hot: true, ...project(units[id].pos.clone().add(new THREE.Vector3(0, units[id].u.size[1] / 2 + 0.05, 0))) }));
    },
  };
}

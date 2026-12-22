// 3D-вигляд стенда на Three.js. Нічого не знає про завдання: показує коло й повідомляє про дотики.
THREE.ColorManagement.legacyMode = false;
class Bench {
  constructor(host, on, opt = {}) {
    this.host = host; this.on = on; this.ls = innerWidth < 700 ? 1.35 : 1; this.items = {}; this.wires = {}; this.parts = []; this.anim = 0; this.tapAt = -1e4;
    const r = this.r = new THREE.WebGLRenderer({ antialias: !opt.safe, preserveDrawingBuffer: false }); r.debug.checkShaderErrors = false;
    const g = this.guess(), q = opt.q ?? g; this.safe = !!opt.safe; this.lite = this.safe || q === 0; // легкі матеріали: прості шейдери, які стара графіка збирає швидко
    r.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = true; on.lost?.(); }); r.domElement.addEventListener('webglcontextrestored', () => { this.lost = false; this.touch(); on.back?.(); });
    r.outputEncoding = THREE.sRGBEncoding; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = .95;
    r.shadowMap.enabled = true; r.shadowMap.autoUpdate = false; r.shadowMap.type = THREE.PCFSoftShadowMap; 
    host.prepend(r.domElement); r.domElement.setAttribute('aria-label', '3D-стенд'); r.domElement.style.touchAction = 'none';
    const s = this.s = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(36, 1, .1, 120);
    if (!this.lite) { const pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(new THREE.RoomEnvironment(), .04).texture; pm.dispose(); }
    this.sun = new THREE.DirectionalLight('#fff4e2', 1.9); this.sun.position.set(-5, 11, 4); this.sun.castShadow = true; this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -8, right: 8, top: 6, bottom: -6, near: 1, far: 26 }); this.sun.shadow.bias = -.0006; this.sun.shadow.normalBias = .02;
    s.add(this.sun, this.amb = new THREE.HemisphereLight('#dbeaff', '#39506b', this.lite ? .75 : .25));
    this.ctl = new THREE.OrbitControls(this.cam, r.domElement);
    Object.assign(this.ctl, { minPolarAngle: .05, maxPolarAngle: 1.3, minAzimuthAngle: -1.2, maxAzimuthAngle: 1.2, minDistance: 3, maxDistance: 34, enableDamping: true, screenSpacePanning: false, touches: { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE } });
    this.ray = new THREE.Raycaster(); this.world = new THREE.Group(); s.add(this.world);
    this.dirty = 1; this.quality(this.safe ? 0 : q); this.table(); this.fx(); this.probes(); this.bind();
    new ResizeObserver(() => this.size()).observe(host); this.size();
  }
  // Якість: 2 гарна, 1 середня, 0 легка. Слабкі відеокарти починають з легкої, далі автомат знижує сам.
  guess() {
    const gl = this.r.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'), n = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    this.gpu = n.replace(/^ANGLE \((.*)\)$/, '$1').slice(0, 70); const touch = matchMedia('(pointer: coarse)').matches;
    if (/intel|swiftshader|llvmpipe|software|basic render/i.test(n)) return 0; if (touch) return 2;
    if ((navigator.hardwareConcurrency || 4) <= 4 || /apple gpu/i.test(n)) return 0; // Safari на Mac ховає назву: «Apple GPU» буває й на Intel
    return /apple m\d|nvidia|geforce|radeon|amd/i.test(n) ? 2 : 1;
  }
  // Перший показ частинами: кожен вид матеріалу окремим кадром, щоб сторінка не застигала, поки відеокарта збирає шейдери
  async prepare(step) {
    this.hold = true; const M = [], seen = new Set(), one = []; this.s.updateMatrixWorld(true); this.ctl.update();
    this.s.traverseVisible(o => { if (!o.material || o.material.visible === false) return; M.push(o); const m = o.material, k = [m.type, !!m.map, m.transparent, m.toneMapped, m.side, m.flatShading, !!o.isInstancedMesh, o.receiveShadow, m.vertexColors].join(); if (!seen.has(k)) { seen.add(k); one.push(o); } });
    const mask = M.map(o => o.layers.mask); M.forEach(o => o.layers.set(1));
    try { for (let i = 0; i < one.length && !this.lost; i++) { step?.(i + 1, one.length); await new Promise(r => setTimeout(r, 16)); one[i].layers.set(0); this.r.render(this.s, this.cam); this.r.getContext().getError(); one[i].layers.set(1); } }
    finally { M.forEach((o, i) => o.layers.mask = mask[i]); this.hold = false; this.touch(); }
  }
  quality(q) {
    this.q = q; this.slow = 0; this.r.setPixelRatio(Math.min(devicePixelRatio, [this.safe ? .75 : 1, 1.25, innerWidth < 700 ? 1.75 : 2][q])); const sh = q > 0;
    if (this.sun.castShadow !== sh) { this.sun.castShadow = sh; this.s.traverse(o => { if (o.material) o.material.needsUpdate = true; }); } this.touch(); this.size();
  }
  touch() { this.dirty = 1; this.shade = 1; } // щось змінилось: перемалювати стіл і тіні
  P(x, y, h = 0) { return new THREE.Vector3((x - 600) / 100, h, (y - 360) / 100); }
  mat(c, rough = .6, metal = 0, o) {
    if (this.lite) return new THREE.MeshPhongMaterial({ color: c, specular: metal > .5 ? '#8d9298' : '#26292c', shininess: 8 + (1 - rough) * 70, ...o });
    return new THREE.MeshStandardMaterial({ envMapIntensity: metal > .5 ? .8 : .42, color: c, roughness: rough, metalness: metal, ...o });
  }
  mesh(g, m, x = 0, y = 0, z = 0, sh = true) { const k = new THREE.Mesh(g, m); k.position.set(x, y, z); k.castShadow = k.receiveShadow = sh; return k; }
  // скруглена коробка
  box(w, h, d, m, r = .06) {
    r = Math.min(r, w / 2.1, d / 2.1); const s = new THREE.Shape(), a = w / 2 - r, b = d / 2 - r;
    s.absarc(a, b, r, 0, Math.PI / 2); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.absarc(-a, -b, r, Math.PI, 1.5 * Math.PI); s.absarc(a, -b, r, 1.5 * Math.PI, 2 * Math.PI);
    const v = Math.min(.025, h / 4), g = new THREE.ExtrudeGeometry(s, { depth: h - 2 * v, bevelEnabled: true, bevelSize: v, bevelThickness: v, bevelOffset: -v, bevelSegments: 2, curveSegments: 5 }); g.rotateX(-Math.PI / 2); g.translate(0, v, 0);
    return this.mesh(g, m);
  }
  cyl(r, h, m, r2 = r, seg = 28) { return this.mesh(new THREE.CylinderGeometry(r2, r, h, seg), m); }
  tex(w, h, draw, scale = 160) {
    const c = document.createElement('canvas'); c.width = w * scale; c.height = h * scale; const g = c.getContext('2d'); g.scale(scale, scale); draw(g, w, h);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t;
  }
  plane(w, h, t, o = {}) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, ...o })); m.rotation.x = -Math.PI / 2; return m; }
  text(s, size, col = '#fff', wt = 700, maxW = 9) {
    size *= this.ls;
    const F = `${wt} ${size}px "Fira Sans Condensed","Arial Narrow",sans-serif`, c = document.createElement('canvas').getContext('2d'); c.font = `${wt} 100px "Fira Sans Condensed","Arial Narrow",sans-serif`;
    const wd = t => c.measureText(t).width * size / 100, L = ['']; for (const w of s.split(' ')) { const n = (L[L.length - 1] + ' ' + w).trim(); if (wd(n) > maxW && L[L.length - 1]) L.push(w); else L[L.length - 1] = n; }
    const w = Math.max(...L.map(wd)) + size * .3, h = L.length * size * 1.12 + size * .1;
    const p = this.plane(w, h, this.tex(w, h, g => { g.font = F; g.fillStyle = col; g.textBaseline = 'middle'; L.forEach((t, i) => g.fillText(t, size * .15, size * (.62 + i * 1.12))); }, 200)); p.geometry.translate(w / 2, -h / 2, 0); p.w = w; p.h = h; return p;
  }
  table() {
    const g = this.deco = new THREE.Group(); this.s.add(g);
    const wood = this.mesh(new THREE.BoxGeometry(120, .5, 90), new THREE.MeshLambertMaterial({ color: '#fff' }), 0, -.36, 0); this.wood = wood;
    wood.material.map = this.tex(8, 8, (c, w, h) => { c.fillStyle = '#c69467'; c.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${70 + Math.random() * 60},35,10,${Math.random() * .13})`; c.fillRect(0, Math.random() * h, w, Math.random() * .06); } c.fillStyle = 'rgba(40,20,5,.55)'; for (let y = 0; y < 8; y += 2) c.fillRect(0, y, w, .02); }, 96);
    wood.material.map.wrapS = wood.material.map.wrapT = THREE.RepeatWrapping; wood.material.map.repeat.set(16, 11); wood.material.color.set('#fff'); g.add(wood);
    this.matTop = this.box(13.3, .1, 8.5, new THREE.MeshLambertMaterial({ color: '#2a6db3' }), .25); this.matTop.position.y = -.1; g.add(this.matTop);
    this.print = this.plane(12.9, 8.1, null, { toneMapped: true }); this.print.position.y = .004; this.print.material = new THREE.MeshLambertMaterial({ color: '#fff', transparent: true, depthWrite: false }); this.print.receiveShadow = true; g.add(this.print);
  }
  printMat(car) {
    this.print.material.map?.dispose(); this.print.material.map = this.tex(12.9, 8.1, (c, w, h) => {
      c.strokeStyle = 'rgba(255,255,255,.13)'; c.lineWidth = .012; for (let x = .45; x < w; x += .5) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (let y = .05; y < h; y += .5) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
      c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = .02; c.strokeRect(.12, .12, w - .24, h - .24);
      if (car) { // вид зверху: перед машини праворуч
        c.strokeStyle = 'rgba(255,255,255,.34)'; c.lineWidth = .05; c.beginPath(); c.moveTo(.3, .9); c.lineTo(9.6, .62); c.bezierCurveTo(12, .6, 12.55, 1.6, 12.55, 4.05); c.bezierCurveTo(12.55, 6.5, 12, 7.5, 9.6, 7.48); c.lineTo(.3, 7.2); c.stroke();
        c.lineWidth = .03; c.beginPath(); c.moveTo(5.2, 1.1); c.quadraticCurveTo(6.6, 4.05, 5.2, 7); c.moveTo(6.5, .95); c.quadraticCurveTo(8, 4.05, 6.5, 7.15); c.stroke();
      }
    }, 110); this.print.material.needsUpdate = true;
  }
  metal(c = '#c9ced4', r = .28) { return this.mat(c, r, .95); }

  build(c) {
    const g = new THREE.Group(), px = v => v / 100, M = this, add = (...a) => { g.add(...a); return a[0]; }; g.position.copy(this.P(c.x, c.y)); g.userData.c = c;
    const PH = { battery: 1.12, gnd: .24, lamp: .2, heater: .16, fan: .2, switch: .2, fuse: .16, relay: .2, starter: 1, alternator: .95, bar: .2, splice: .16, module: .16, res: .16, diode: .16, led: .16, ntc: .16, pot: .16, mos: .16, ecu: .16 };
    const it = { g, c, up: () => { } }; let label = [.0, 1], lw = 2.2, nameY = null, nm = c.name;
    const pinH = PH[c.type]; it.pins = {};
    for (const [k, p] of Object.entries(c.P)) {
      const post = add(M.cyl(.075, pinH > .5 ? .2 : pinH, M.metal(p[3] === '+' || p[3] === 'B+' || p[3] === '30' ? '#e4a08e' : '#d8dce1'), .06)); post.position.set(px(p[0]), pinH > .5 ? pinH - .1 : pinH / 2, px(p[1]));
      it.pins[k] = { pos: g.position.clone().add(new THREE.Vector3(px(p[0]), pinH, px(p[1]))), dir: p[2] };
      if (p[3] && c.type !== 'battery') { const mod = c.type === 'module' || c.type === 'ecu', t = add(M.text(p[3], mod ? .19 : .25, '#fff', 800)); const off = { l: [-t.w - .1, -.36], r: [.1, -.36], u: [-t.w / 2, -.36], d: [-t.w / 2, .1] }[p[2]]; if (mod) { t.position.set(px(p[0]) - t.w / 2, .215, 1.0); it.tags = [...it.tags || [], t]; } else if (pinH > .5) t.position.set(px(p[0]) - t.w / 2, .01, -.4); else t.position.set(px(p[0]) + off[0], .012, px(p[1]) + off[1]); }
    }
    switch (c.type) {
      case 'battery': {
        const b = add(M.box(1.9, .82, 1.3, M.mat('#23272c', .55))); b.position.set(.95, 0, .65); const l = add(M.box(1.94, .16, 1.34, M.mat('#3a4048', .5))); l.position.set(.95, .8, .65);
        for (let i = 0; i < 6; i++) { const k = add(M.cyl(.07, .03, M.mat('#15181b'))); k.position.set(.35 + i * .24, .97, .82); }
        for (const [x, col] of [[.42, '#c8102e'], [1.48, '#30363d']]) { const k = add(M.cyl(.17, .05, M.mat(col, .5))); k.position.set(x, .98, .26); }
        const st = add(M.plane(1.5, .34, M.tex(1.5, .34, (x, w, h) => { x.fillStyle = '#f2b705'; x.fillRect(0, 0, w, h); x.fillStyle = '#15181b'; x.font = '800 .21px "Fira Sans Condensed",sans-serif'; x.textBaseline = 'middle'; x.fillText('12 V   70 Ah', .1, h / 2 + .01); x.fillStyle = '#c8102e'; x.fillText('+', 1.28, h / 2); }), { toneMapped: true })); st.position.set(.95, .972, 1.1);
        const ch = it.ch = new THREE.Group(); const bx = M.box(.9, .4, .55, M.mat('#e4572e', .5)); ch.add(bx); bx.position.set(2.5, 0, .9); const led = M.mesh(new THREE.SphereGeometry(.05), M.mat('#3f3', .4, 0, { emissive: '#2f6', emissiveIntensity: 1.5 }), 2.5, .43, .9); ch.add(led);
        for (const [x, col] of [[.42, '#c8102e'], [1.48, '#22252a']]) { const cv = new THREE.CubicBezierCurve3(new THREE.Vector3(2.4, .3, .7), new THREE.Vector3(2.3, 1.7, .5), new THREE.Vector3(x + .3, 2, .4), new THREE.Vector3(x, 1.12, .3)); ch.add(M.mesh(new THREE.TubeGeometry(cv, 24, .035, 6), M.mat(col))); const cl = M.box(.14, .2, .34, M.mat(col)); cl.position.set(x, 1.04, .4); ch.add(cl); }
        add(ch); it.up = () => { ch.visible = !!c.charger; }; nameY = 1.36; break;
      }
      case 'gnd': {
        const pl = add(M.box(.6, .07, .6, M.metal('#aab1b8', .4))); pl.position.set(.3, 0, .28); const hx = add(M.cyl(.17, .14, M.metal('#d7dbe0', .3), .17, 6)); hx.position.set(.3, .13, .02); g.children[0].position.y = .2;
        const rm = M.mat('#8d4a22', 1); const rust = add(M.cyl(.25, .03, rm, .22, 9)); rust.position.set(.3, .085, .02); it.up = () => { rust.visible = c.fault === 'rust'; }; nameY = .64; lw = 1.7; break;
      }
      case 'lamp': {
        const R = c.amber ? .42 : .56, h = new THREE.Group(); h.position.set(.66, .52, .56); h.rotation.x = .75; h.rotation.y = -.12; add(h);
        const pr = []; for (let i = 0; i <= 12; i++) { const a = i / 12; pr.push(new THREE.Vector2(.06 + (R - .06) * Math.sqrt(a), a * .5 - .3)); }
        const sh = M.mesh(new THREE.LatheGeometry(pr, 40), M.metal('#eef1f4', .12)); sh.material.side = THREE.DoubleSide; h.add(sh); const bk = M.mesh(new THREE.LatheGeometry(pr.map(p => new THREE.Vector2(p.x + .035, p.y - .03)), 40), M.mat('#2a2f35', .6)); bk.material.side = THREE.DoubleSide; h.add(bk);
        const rim = M.mesh(new THREE.TorusGeometry(R + .02, .045, 10, 44), M.mat('#1b1e22', .4)); rim.rotation.x = Math.PI / 2; rim.position.y = .2; h.add(rim);
        const bm = M.mat(c.amber ? '#f0a03a' : '#f7f3e8', .25, 0, { emissive: c.amber ? '#ff8a00' : '#fff0c9', emissiveIntensity: 0, transparent: true, opacity: .92 }); const bulb = M.mesh(new THREE.CapsuleGeometry(.075, .16, 6, 14), bm); bulb.position.y = -.02; h.add(bulb);
        const gl = M.mesh(new THREE.SphereGeometry(R * 1.6, 28, 8, 0, 7, 0, .66), M.mat(c.amber ? '#ffbe6b' : '#fff', .05, 0, { transparent: true, opacity: .16 }), 0, -R * 1.6 * .79 + .2, 0, false); h.add(gl);
        const ft = add(M.box(.7, .12, .6, M.mat('#2a2f35'))); ft.position.set(.66, 0, .56);
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: M.glow, color: c.amber ? '#ff9a1f' : '#fff1cf', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, toneMapped: false })); halo.position.set(.66, .72, .74); add(halo);
        const pl = add(M.plane(4.4, 4.4, M.glow, { color: c.amber ? '#ff8c1a' : '#ffdf9e', blending: THREE.AdditiveBlending, opacity: 0 })); pl.position.set(.66, .02, .9);
        it.up = () => { const b = c.b || 0; bm.emissiveIntensity = b * 3; sh.material.emissive.set(c.amber ? '#ff8a00' : b < .55 ? '#ffb45a' : '#fff0d0'); sh.material.emissiveIntensity = b * .9; halo.material.opacity = Math.min(1, b * .95); halo.material.color.set(c.amber ? '#ff9a1f' : b < .55 ? '#ffb765' : '#fff1cf'); halo.scale.setScalar(.6 + b * 2.4); pl.material.opacity = Math.min(.5, b * .42); pl.visible = halo.visible = b > .01; bm.color.set(c.fault === 'dead' && c.seen ? '#4a4038' : c.amber ? '#f0a03a' : '#f7f3e8'); };
        nameY = 1.18; break;
      }
      case 'heater': {
        const f = add(M.box(1.5, .1, 1, M.mat('#39424c', .15, .1, { transparent: true, opacity: .85 }))); f.position.set(.82, 0, .5); const lm = M.mat('#b5651d', .4, .3, { emissive: '#ff4a00', emissiveIntensity: 0 });
        for (let i = 0; i < 6; i++) { const b = add(M.mesh(new THREE.BoxGeometry(1.3, .02, .03), lm, .82, .11, .14 + i * .145)); } it.up = () => { lm.emissiveIntensity = Math.min(2.2, Math.abs(c.I || 0) / 9); }; nameY = 1.06; break;
      }
      case 'fan': {
        const h = new THREE.Group(); h.position.set(.66, .5, .56); h.rotation.x = .55; add(h); const ring = M.mesh(new THREE.TorusGeometry(.5, .06, 12, 44), M.mat('#22272c')); h.add(ring); const bl = new THREE.Group(); h.add(bl); bl.add(M.mesh(new THREE.SphereGeometry(.12, 16, 12), M.mat('#4a525b')));
        for (let i = 0; i < 7; i++) { const b = M.mesh(new THREE.BoxGeometry(.16, .4, .02), M.mat('#59636e', .5)); const p = new THREE.Group(); b.position.y = .26; b.rotation.y = .6; p.add(b); p.rotation.z = i * Math.PI * 2 / 7; bl.add(p); } it.up = dt => { bl.rotation.z -= c.w * dt * 26; }; nameY = 1.14; break;
      }
      case 'switch': {
        const b = add(M.box(1, .2, .8, M.mat('#20242a', .5))); b.position.set(.55, 0, .4); const led = add(M.mesh(new THREE.SphereGeometry(.045, 12, 8), M.mat('#222', .4, 0, { emissive: '#35ff6a', emissiveIntensity: 0 }), .55, .21, .7));
        let k; if (c.key) { const cy = add(M.cyl(.24, .12, M.metal())); cy.position.set(.55, .25, .34); k = new THREE.Group(); k.position.set(.55, .32, .34); k.add(M.mesh(new THREE.BoxGeometry(.05, .2, .3), M.metal(), 0, .1, 0)); const hd = M.box(.12, .26, .36, M.mat('#15181b')); hd.position.y = .18; k.add(hd); add(k); it.up = () => { k.rotation.y += ((c.on ? -.9 : 0) - k.rotation.y) * .25; led.material.emissiveIntensity = c.on ? 2 : 0; }; }
        else if (c.hold) { k = add(M.cyl(.24, .16, M.mat('#c8102e', .4), .22)); k.position.set(.55, .27, .34); it.up = () => { k.position.y = c.on ? .21 : .27; led.material.emissiveIntensity = c.on ? 2 : 0; }; }
        else { k = add(M.box(.44, .16, .44, M.mat('#4c555f', .4))); k.position.set(.55, .16, .33); it.up = () => { k.rotation.z = c.on ? -.22 : .22; led.material.emissiveIntensity = c.on ? 2 : 0; }; }
        nameY = .88; break;
      }
      case 'fuse': {
        const b = add(M.box(.5, .12, .84, M.mat('#1d2126', .6))); b.position.set(.32, 0, .44); const [col] = FUSE_COL[c.A] || ['#999']; const bod = new THREE.Group(); bod.position.set(.32, .12, .44); add(bod);
        const mt = M.mat(col, .25, 0, { transparent: true, opacity: .88 }); const top = M.box(.24, .34, .56, mt, .05); bod.add(top); for (const z of [-.2, .2]) bod.add(M.mesh(new THREE.BoxGeometry(.03, .16, .14), M.metal(), 0, .0, z)); const link = M.mesh(new THREE.TorusGeometry(.09, .016, 6, 14, Math.PI), M.metal('#e8e8e8')); link.rotation.y = Math.PI / 2; link.position.y = .16; bod.add(link);
        let lab; const tb = M.mat('#fff', .2, 0, { emissive: '#ffdf9a', emissiveIntensity: 0, transparent: true, opacity: .9 }), t = new THREE.Group(); t.position.copy(bod.position); t.add(M.cyl(.13, .2, M.metal('#c9a24a', .35))); const tbm = M.mesh(new THREE.SphereGeometry(.2, 20, 14), tb, 0, .28, 0); t.add(tbm); const th = new THREE.Sprite(new THREE.SpriteMaterial({ map: M.glow, color: '#ffe0a0', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); th.position.y = .3; t.add(th); add(t);
        it.up = () => { bod.visible = c.st === 'ok' || c.st === 'blown'; t.visible = c.st === 'test'; if (lab?.A !== c.A) { if (lab) { bod.remove(lab); M.free(lab); } lab = M.text(String(c.A).replace('.', ','), .2, ['25', '20', '5'].includes(String(c.A)) ? '#15181b' : '#fff', 800); lab.A = c.A; lab.position.set(-lab.w / 2 + .0, .352, -.11); bod.add(lab); } mt.color.set(c.st === 'blown' && c.seen !== 0 ? new THREE.Color((FUSE_COL[c.A] || ['#999'])[0]).lerp(new THREE.Color('#1a1512'), .55) : (FUSE_COL[c.A] || ['#999'])[0]); link.visible = c.st === 'ok'; if (c.st === 'test') { const q = c.tl.b || 0; tb.emissiveIntensity = q * 2.5; th.material.opacity = Math.min(1, q); th.scale.setScalar(.4 + q * 1.5); } };
        nameY = 'r'; lw = 1.35; break;
      }
      case 'relay': {
        const bs = add(M.box(1.2, .14, 1.28, M.mat('#1d2126'))); bs.position.set(.6, 0, .64); const cv = add(M.box(1.1, .8, 1.18, M.mat('#2b3037', .18, 0, { transparent: true, opacity: .62 }))); cv.position.set(.6, .13, .64);
        const coil = add(M.cyl(.2, .5, M.metal('#c0702f', .35))); coil.position.set(.4, .4, .64); const arm = add(M.mesh(new THREE.BoxGeometry(.62, .05, .3), M.metal('#d9c27a', .3), .62, .72, .64)); const led = add(M.mesh(new THREE.SphereGeometry(.05), M.mat('#222', .4, 0, { emissive: '#35ff6a', emissiveIntensity: 0 }), .95, .96, .18));
        const st = add(M.plane(.84, .84, M.tex(.84, .84, x => { x.strokeStyle = x.fillStyle = '#fff'; x.lineWidth = .02; x.font = '700 .13px "Fira Sans Condensed",sans-serif'; x.strokeRect(.12, .3, .2, .26); x.beginPath(); x.moveTo(.12, .56); x.lineTo(.32, .3); x.moveTo(.22, .3); x.lineTo(.22, .16); x.moveTo(.22, .56); x.lineTo(.22, .7); x.moveTo(.6, .7); x.lineTo(.6, .55); x.lineTo(.5, .33); x.moveTo(.6, .3); x.lineTo(.6, .16); x.stroke(); x.fillText('86', .15, .13); x.fillText('85', .15, .82); x.fillText('87', .53, .13); x.fillText('30', .53, .82); x.setLineDash([.03, .03]); x.beginPath(); x.moveTo(.32, .43); x.lineTo(.54, .43); x.stroke(); }))); st.position.set(.58, .935, .66);
        it.up = () => { arm.rotation.z += ((c.pull ? .1 : -.05) - arm.rotation.z) * .5; led.material.emissiveIntensity = c.pull ? 2.4 : 0; cv.visible = coil.visible = arm.visible = !c.off; }; nameY = 1.34; break;
      }
      case 'starter': {
        const m = M.metal('#6d757e', .45), a = add(M.cyl(.42, 1.7, m)); a.rotation.z = Math.PI / 2; a.position.set(.9, .44, .8); const b = add(M.cyl(.24, 1.05, M.metal('#8a929b', .4))); b.rotation.z = Math.PI / 2; b.position.set(.72, .82, .2); const p = add(M.cyl(.2, .4, M.metal('#c9a24a', .35), .2, 12)); p.rotation.z = Math.PI / 2; p.position.set(1.95, .44, .8); it.up = dt => { p.rotation.x += (c.rpm || 0) * dt * 22; }; nameY = 1.3; break;
      }
      case 'alternator': {
        const a = add(M.cyl(.6, .75, M.metal('#a9b1b9', .4))); a.rotation.x = Math.PI / 2; a.position.set(.66, .6, .6); for (let i = 0; i < 14; i++) { const f = add(M.mesh(new THREE.BoxGeometry(.05, .16, .5), M.metal('#7e868e'))); const q = i / 14 * 6.283; f.position.set(.66 + Math.cos(q) * .62, .62 + Math.sin(q) * .56, .6); f.rotation.z = q + Math.PI / 2; } const p = add(M.cyl(.26, .2, M.mat('#23272c', .5), .26, 9)); p.rotation.x = Math.PI / 2; p.position.set(.66, .6, 1.1); it.up = dt => { if (c.run) p.rotation.y += dt * 14; }; nameY = 1.34; break;
      }
      case 'bar': { const b = add(M.box(2.04, .1, .3, M.metal('#d08a55', .3))); b.position.set(1.02, .02, .17); const q = add(M.box(2.2, .05, .4, M.mat('#1d2126'))); q.position.set(1.02, 0, .17); nameY = c.up ? .46 : -.36; lw = 4; break; }
      case 'splice': { const b = add(M.box(.5, .16, .5, M.mat('#2a2f35', .5))); b.position.set(.27, 0, .27); nameY = .62; break; }
      case 'res': case 'diode': {
        const b = add(M.box(1, .06, .44, M.mat('#1d2126'))); b.position.set(.6, 0, .22); const dk = c.type === 'diode', k = add(M.cyl(.13, .62, M.mat(dk ? '#23272c' : '#d9b98a', .45), .13, 20)); k.rotation.z = Math.PI / 2; k.position.set(.6, .24, .22);
        const wr = add(M.cyl(.025, 1.2, M.metal(), .025, 8)); wr.rotation.z = Math.PI / 2; wr.position.set(.6, .2, .22);
        const D = ['#15181b', '#7b4a2b', '#c8102e', '#ec6a16', '#f3c40f', '#2f9e55', '#2a63d4', '#7a4bb0', '#8b939c', '#ffffff'], s = String(c.R || 0), B = dk ? [['#e8ecef', .82]] : [[D[+s[0]], .42], [D[+s[1] || 0], .52], [D[Math.max(0, s.length - 2)], .62], ['#c9a24a', .8]];
        for (const [col, x] of B) { const q = add(M.cyl(.137, dk ? .08 : .05, M.mat(col, .4), .137, 20)); q.rotation.z = Math.PI / 2; q.position.set(x, .24, .22); } nameY = .56; lw = 2.6; break;
      }
      case 'led': {
        const b = add(M.box(.7, .1, .6, M.mat('#1d2126'))); b.position.set(.45, 0, .4); const m = M.mat('#d3202f', .2, 0, { emissive: '#ff2414', emissiveIntensity: 0, transparent: true, opacity: .85 }), d = add(M.mesh(new THREE.CapsuleGeometry(.17, .2, 6, 18), m, .45, .34, .4));
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: M.glow, color: '#ff4a36', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, toneMapped: false })); halo.position.set(.45, .5, .4); add(halo);
        it.up = () => { const q = c.fault === 'dead' ? 0 : c.b || 0; m.color.set(c.fault === 'dead' ? '#3a2522' : '#d3202f'); m.emissiveIntensity = q * 3; halo.material.opacity = Math.min(1, q); halo.scale.setScalar(.4 + q * 1.4); halo.visible = q > .01; }; nameY = .86; break;
      }
      case 'ntc': {
        const b = add(M.box(.7, .34, .8, M.mat('#2a2f35', .5))); b.position.set(.4, 0, .48); const h = add(M.cyl(.26, .2, M.metal('#c9a24a', .35), .26, 6)); h.rotation.z = Math.PI / 2; h.position.set(.86, .24, .48); const t = add(M.cyl(.13, .6, M.metal('#d8b765', .3), .1)); t.rotation.z = -Math.PI / 2; t.position.set(1.24, .24, .48); it.up = () => { b.position.x = c.off ? .16 : .4; }; nameY = 1.06; break;
      }
      case 'pot': {
        const b = add(M.box(1.1, .3, 1.16, M.mat('#2a2f35', .5), .14)); b.position.set(.62, 0, .5); const k = add(M.cyl(.3, .14, M.metal('#aab1b8', .35))); k.position.set(.62, .37, .5); const a = add(M.box(.12, .08, .5, M.mat('#f2b705', .4))); a.position.set(.62, .44, .5); a.rotation.y = 1.2 - (c.pos || 0) * 2.4; const p = add(M.box(.2, .22, 1.1, M.mat('#15181b'))); it.up = () => { p.position.set(c.off ? -.2 : .06, 0, .5); }; nameY = 1.24; break;
      }
      case 'mos': {
        const b = add(M.box(.9, .06, 1.1, M.mat('#1d2126'))); b.position.set(.5, 0, .5); const k = add(M.box(.62, .22, .5, M.mat('#15181b', .35))); k.position.set(.5, .1, .56); const t = add(M.box(.62, .06, .4, M.metal('#cfd4d9', .3))); t.position.set(.5, .1, .2); const h = add(M.cyl(.08, .01, M.mat('#1d2126'))); h.position.set(.5, .165, .16);
        const led = add(M.mesh(new THREE.SphereGeometry(.045), M.mat('#222', .4, 0, { emissive: '#35ff6a', emissiveIntensity: 0 }), .72, .33, .7)); it.up = () => { led.material.emissiveIntensity = c.vg > 2.5 ? 2.2 : 0; }; nameY = 1.12; break;
      }
      case 'ecu': {
        const wd = c.two ? 2.3 : 1.95, b = add(M.box(wd, .34, 1, M.metal('#8f98a1', .42))); b.position.set(wd / 2, 0, .48); for (let i = 0; i < 7; i++) { const f = add(M.mesh(new THREE.BoxGeometry(wd - .3, .05, .05), M.metal('#a9b1b9'), wd / 2, .36, .1 + i * .06)); } const cn = add(M.box(wd - .06, .2, .26, M.mat('#15181b'))); cn.position.set(wd / 2, 0, 1.12);
        const st = add(M.text(c.name, .24, '#fff', 800)); st.position.set(.12, .37, .6); const led = add(M.mesh(new THREE.SphereGeometry(.055), M.mat('#333', .4, 0, { emissive: '#35ff6a', emissiveIntensity: 0 }), wd - .2, .36, .8)); it.up = () => { led.material.emissiveIntensity = c.alive ? 2.2 : 0; cn.position.z = c.off ? 1.36 : 1.12; it.tags.forEach(t => { t.position.z = c.off ? 1.24 : 1.0; }); }; nm = ''; break;
      }
      case 'module': {
        const wd = c.out ? 2.1 : 1.76, b = add(M.box(wd, .3, 1, M.metal('#aeb6be', .42))); b.position.set(wd / 2, 0, .48); const cn = add(M.box(wd - .06, .2, .26, M.mat('#15181b'))); cn.position.set(wd / 2, 0, 1.12); it.w = wd;
        const st = add(M.plane(wd - .2, .92, M.tex(wd - .2, .92, (x, w, h) => { x.fillStyle = '#f5f6f7'; x.fillRect(0, 0, w, h); x.fillStyle = '#15181b'; let y = .2; if (c.addr) { x.font = '800 .42px "Fira Sans Condensed",sans-serif'; x.fillText(c.addr, .08, .4); y = .56; } x.font = '700 .165px "Fira Sans Condensed",sans-serif'; let L = ''; for (const q of (c.name).split(' ')) { if (x.measureText(L + q).width > w - .2) { x.fillText(L, .08, y); y += .18; L = ''; } L += q + ' '; } x.fillText(L, .08, y); }), { toneMapped: true, transparent: false, color: '#dfe3e6' })); st.position.set(wd / 2, .306, .47); nm = '';
        const led = add(M.mesh(new THREE.SphereGeometry(.055), M.mat('#333', .4, 0, { emissive: '#35ff6a', emissiveIntensity: 0 }), wd - .22, .32, .2));
        if (c.gauge) { const pg = new THREE.Group(); pg.position.set(wd / 2, .3, .3); pg.rotation.x = .5; add(pg); st.visible = false; const hs = M.box(1.7, .16, .95, M.mat('#15181b', .4), .3); pg.add(hs); const nd = []; for (const x of [-.4, .4]) { const f = M.plane(.72, .72, M.tex(.72, .72, k => { k.fillStyle = '#0c0f12'; k.beginPath(); k.arc(.36, .36, .35, 0, 7); k.fill(); k.strokeStyle = '#fff'; k.lineWidth = .014; for (let i = 0; i <= 12; i++) { const a = 2.36 + i * 4.71 / 12; k.beginPath(); k.moveTo(.36 + Math.cos(a) * .32, .36 + Math.sin(a) * .32); k.lineTo(.36 + Math.cos(a) * .26, .36 + Math.sin(a) * .26); k.stroke(); } })); f.position.set(x, .165, 0); pg.add(f); it['face' + (x > 0 ? 1 : 0)] = f; const n = new THREE.Group(); n.position.set(x, .185, 0); n.add(M.mesh(new THREE.BoxGeometry(.3, .015, .025), M.mat('#ff3b2f', .4, 0, { emissive: '#ff2010', emissiveIntensity: .8 }), .13, 0, 0, false)); pg.add(n); nd.push(n); } it.nd = nd; const lb = add(M.text('17 Панель приладів', .19, '#fff', 700)); lb.position.set(0, .012, -.42); it.sweep = 0; }
        it.up = () => { const ok = c.alive && !c.off; led.material.emissive.set(c.plain || M.busOn?.[c.id] ? '#35ff6a' : '#ff3020'); led.material.emissiveIntensity = ok ? 2.2 : 0; cn.position.z = c.off ? 1.36 : 1.12; it.tags.forEach(t => { t.position.z = c.off ? 1.24 : 1.0; }); if (it.nd) { const on = ok && c.ignBus, t = on ? it.sweep > 0 ? 1 : .0 : 0; it.nd.forEach(n => { n.rotation.y += ((-2.36 - 0 - t * 4.71) - n.rotation.y) * .12; }); for (const f of [it.face0, it.face1]) f.material.color.set(on ? '#fff' : '#4a4f55'); } }; break;
      }
    }
    if (nm) { const t = add(M.text(nm, .235, '#fff', 600, lw)); if (nameY === 'r') t.position.set(.66, .012, .2); else t.position.set(0, .012, nameY < 0 ? nameY : nameY); }
    this.world.add(g); this.items[c.id] = it; it.up(0); return it;
  }
  pinInfo(node, w) { // положення й напрям вузла
    if (node[0] === '~') { const [id, e] = node.slice(1).split('.'), wr = (w && w.id === id ? w : this.c.wires[id]); const l = wr && wr['l' + e]; return l && { pos: this.P(l[0], l[1], .12), dir: 'n' }; }
    const i = node.lastIndexOf('.'), it = this.items[node.slice(0, i)]; return it && it.pins[node.slice(i + 1)];
  }
  curve(a, b, seed = 0) {
    const D = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0], n: [0, 0] }, L = a.pos.distanceTo(b.pos), k = Math.min(1.1, .25 + L * .22), h = .22 + L * .07 + seed * .22;
    const q = p => new THREE.Vector3(p.pos.x + D[p.dir][0] * k, p.pos.y + h, p.pos.z + D[p.dir][1] * k); return new THREE.CubicBezierCurve3(a.pos, q(a), q(b), b.pos);
  }
  drawWire(w) {
    this.dropWire(w.id); const a = this.pinInfo(this.c.node(w, 'a'), w), b = this.pinInfo(this.c.node(w, 'b'), w); if (!a || !b) return;
    let s = 0; for (const ch of w.id) s = (s * 31 + ch.charCodeAt(0)) % 97; const cv = this.curve(a, b, s / 97), r = .024 + .0125 * Math.sqrt(w.mm), g = new THREE.Group(), m = this.mat(w.c, .42, 0, { emissive: '#ff3a00', emissiveIntensity: 0 });
    const t = this.mesh(new THREE.TubeGeometry(cv, 40, r, 8), m); g.add(t); const hit = new THREE.Mesh(new THREE.TubeGeometry(cv, 20, Math.max(.1, r * 1.8), 5), new THREE.MeshBasicMaterial({ visible: false })); hit.userData.w = w; g.add(hit);
    for (const [e, p] of [['a', a], ['b', b]]) { const lug = this.mesh(new THREE.TorusGeometry(.08 + r * .3, .025, 8, 18), this.metal('#d9b56a', .3)); lug.rotation.x = Math.PI / 2; lug.position.copy(p.pos); lug.position.y += .015; g.add(lug); if (p.dir === 'n') { const tip = this.mesh(new THREE.SphereGeometry(.07, 12, 10), this.metal('#e0b070', .3)); tip.position.copy(p.pos); g.add(tip); } }
    this.touch(); this.world.add(g); this.wires[w.id] = { g, m, hit, cv, w, base: new THREE.Color(w.c), ph: 0 };
  }
  dropWire(id) { const o = this.wires[id]; if (o) { this.world.remove(o.g); this.free(o.g); delete this.wires[id]; this.touch(); } }
  free(g) { g.traverse(o => { if (!o.isSprite) o.geometry?.dispose(); const m = o.material; if (m) { if (m.map && m.map !== this.glow) m.map.dispose(); m.dispose(); } }); }
  load(c, def) {
    for (const id in this.wires) this.dropWire(id); for (const id in this.items) { const g = this.items[id].g; this.world.remove(g); this.free(g); } this.items = {}; this.c = c; this.smokes.forEach(s => { s.l = 0; s.sp.visible = false; });
    this.printMat(def.car); for (const k of Object.values(c.comps)) this.build(k); for (const w of Object.values(c.wires)) this.drawWire(w);
    const B = this.bb = new THREE.Box3(); for (const it of Object.values(this.items)) B.expandByObject(it.g); for (const o of Object.values(this.wires)) B.expandByObject(o.g); if (!def.keepCam) this.fit(); this.sel(null); this.touch(); this.hn = null;
  }
  zoom(k) { const c = this.cam.position, t = this.ctl.target, d = c.distanceTo(t), n = Math.max(3.2, Math.min(34, d * k)); c.sub(t).multiplyScalar(n / d).add(t); }
  zoomAt(x, y) { const p = this.onPlane(x, y, 0), o = this.cam.position.clone().sub(this.ctl.target); if (o.length() < 9) return this.fit(); this.ctl.target.set(p.x, 0, p.z); this.cam.position.copy(this.ctl.target).add(o.setLength(6.5)); }
  fit() {
    if (!this.bb) return; const B = this.bb, c = B.getCenter(new THREE.Vector3()), s = B.getSize(new THREE.Vector3()), t = Math.tan(this.cam.fov * Math.PI / 360), w = Math.max(8, s.x + .6), h = Math.max(5, s.z + (this.pp.r && this.pp.b ? .8 : 1.9) + Math.max(0, s.y - 1.6) * .9), el = this.cam.aspect < 1.15 ? 1.22 : 1.02;
    const d = Math.max(w / 2 / t / this.cam.aspect + h * .22, (h * Math.sin(el) + 1) / 2 / t + .6); const z0 = c.z + .35 - Math.max(0, s.y - 1.6) * .45; this.ctl.target.set(c.x, 0, z0); this.cam.position.set(c.x, Math.sin(el) * d, z0 + Math.cos(el) * d); this.ctl.update();
  }
  size() { const w = this.host.clientWidth, h = this.host.clientHeight; if (!w || !h) return; const f = Math.abs((this.cam.aspect || 1) - w / h) > .15; this.r.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.dirty = 1; if (f) this.fit(); }

  // щупи
  probes() {
    const mk = col => { const g = new THREE.Group(), m = this.mat(col, .4); const n = this.cyl(.008, .3, this.metal(), .028, 10); n.position.y = .15; const h = this.cyl(.055, .8, m, .085, 16); h.position.y = .7; const k = this.cyl(.11, .05, m); k.position.y = .36; g.add(n, h, k); g.rotation.set(-.5, 0, col === '#d3202f' ? .45 : -.45); this.s.add(g); return g; };
    this.pr = { r: mk('#d3202f'), b: mk('#17191c') }; this.pw = {}; this.pp = { r: null, b: null };
  }
  parkPos(k) { const B = this.bb; return new THREE.Vector3((B ? (B.min.x + B.max.x) / 2 : 0) + (k === 'r' ? -.35 : .35), .06, Math.min(4.5, (B ? B.max.z : 3) + 1.15)); }
  setProbe(k, node, pos) {
    this.pp[k] = node; const g = this.pr[k], i = node && this.pinInfo(node), p = pos || (i ? i.pos.clone() : this.parkPos(k)); g.position.copy(p); const cp = this.pw[k]; this.touch(); if (cp) { this.s.remove(cp); this.free(cp); }
    const top = new THREE.Vector3(0, 1.1, 0).applyEuler(g.rotation).add(p), z = Math.max(4.6, p.z + 1.5), end = new THREE.Vector3((k === 'r' ? 1.5 : 2) + this.ctl.target.x, .05, z);
    const cv = new THREE.CubicBezierCurve3(top, top.clone().add(new THREE.Vector3(0, .9, .3)), end.clone().add(new THREE.Vector3(-.3, 1, -1.2)), end); this.pw[k] = this.mesh(new THREE.TubeGeometry(cv, 30, .03, 6), this.mat(k === 'r' ? '#c8102e' : '#1b1d20', .5)); this.s.add(this.pw[k]);
  }

  // дотики
  bind() {
    const el = this.r.domElement; let d = null; const xy = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const near = (x, y, lim, skip) => { let best = null, bd = lim; for (const [n, p] of this.nodes()) { if (n === skip) continue; const q = this.scr(p), t = Math.hypot(q[0] - x, q[1] - y); if (t < bd) { bd = t; best = n; } } return best; };
    el.addEventListener('pointerdown', e => {
      if (d) { if (d.kind !== 'bg') this.cancel(d); d = null; this.ctl.enabled = true; return; } if (e.button) return; const [x, y] = xy(e), lim = e.pointerType === 'mouse' ? 17 : 26; d = { x, y, kind: 'bg', id: e.pointerId, lim };
      for (const k of ['r', 'b']) { const g = this.pr[k], a = this.scr(new THREE.Vector3(0, .75, 0).applyEuler(g.rotation).add(g.position)); if (Math.hypot(a[0] - x, a[1] - y) < lim) { d.kind = 'probe'; d.k = k; } }
      if (d.kind === 'bg') { const n = near(x, y, lim); if (n) { d.kind = 'pin'; d.n = n; } } d.sel = this.tool === 'mouse' && d.kind === 'pin' && d.n[0] !== '~'; // мишею клему вибирають, а не тягнуть
      if (d.kind !== 'bg' && !d.sel) { this.ctl.enabled = false; el.setPointerCapture(e.pointerId); }
    }, true);
    el.addEventListener('pointermove', e => {
      const [x, y] = xy(e); if (!d) { if (e.pointerType === 'mouse') { const n = near(x, y, 17); this.hover(n); el.style.cursor = n ? this.tool === 'mouse' ? 'pointer' : 'crosshair' : ''; } return; } if (e.pointerId !== d.id) return;
      if (!d.mv && Math.hypot(x - d.x, y - d.y) > 7) d.mv = true; if (!d.mv || d.kind === 'bg' || d.sel) return;
      const n = near(x, y, d.lim * 1.3, d.n); this.hover(n); d.to = n; const p = n ? this.pinInfo(n).pos : this.onPlane(x, y, d.kind === 'probe' ? .05 : .3);
      if (d.kind === 'probe') this.setProbe(d.k, null, p.clone()); else { const a = this.pinInfo(d.n); this.ghost(a, { pos: p, dir: n ? this.pinInfo(n).dir : 'n' }); }
    });
    const up = e => {
      if (!d || e.pointerId !== d.id) return; const q = d; d = null; if (e.pointerType !== 'mouse') this.tapAt = performance.now(); this.ctl.enabled = true; this.ghost(null); this.hover(null);
      if (q.kind === 'probe') { if (q.mv) { this.on.probe(q.k, q.to || null); return; } const n = near(q.x, q.y, q.lim); q.kind = n ? 'pin' : 'bg'; q.n = n; } if (q.mv) { if (q.kind === 'pin' && !q.sel) q.to && this.on.link(q.n, q.to); return; }
      if (e.type === 'pointercancel') return; if (q.kind === 'pin') { const L = q.lim > 20 ? this.nodes().map(([n, p]) => { const s = this.scr(p); return [n, Math.hypot(s[0] - q.x, s[1] - q.y)]; }).filter(a => a[1] < 27).sort((a, b) => a[1] - b[1]) : []; if (L.length > 1 && L[1][1] - L[0][1] < 11) return this.on.choose(L.slice(0, 6).map(a => a[0])); return this.on.pin(q.n); } const h = this.hit(q.x, q.y), now = performance.now(); if (!h && this.lt && now - this.lt < 350) { this.lt = 0; this.zoomAt(q.x, q.y); return; } this.lt = h ? 0 : now; this.on.pick(h);
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }
  cancel(d) { this.ghost(null); if (d.kind === 'probe') this.on.probe(d.k, null); }
  nodes() { const L = []; for (const it of Object.values(this.items)) for (const k in it.pins) L.push([it.c.id + '.' + k, it.pins[k].pos]); for (const w of Object.values(this.c.wires)) for (const e of ['a', 'b']) if (!w[e]) { const n = `~${w.id}.${e}`, p = this.pinInfo(n); if (p) L.push([n, p.pos]); } return L; }
  scr(p) { const v = p.clone().project(this.cam); return [(v.x + 1) / 2 * this.host.clientWidth, (1 - v.y) / 2 * this.host.clientHeight]; }
  aim(x, y) { this.ray.setFromCamera({ x: x / this.host.clientWidth * 2 - 1, y: 1 - y / this.host.clientHeight * 2 }, this.cam); }
  onPlane(x, y, h) { this.aim(x, y); return this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -h), new THREE.Vector3()) || new THREE.Vector3(); }
  hit(x, y) {
    this.aim(x, y); const W = this.ray.intersectObjects(Object.values(this.wires).map(o => o.hit), false)[0], C = this.ray.intersectObjects(Object.values(this.items).map(i => i.g), true).find(h => h.object.type === 'Mesh' && !(h.object.material.depthWrite === false));
    if (W && (!C || W.distance < C.distance + .35)) return { wire: W.object.userData.w }; if (C) { let o = C.object; while (!o.userData.c) o = o.parent; return { comp: o.userData.c }; } return null;
  }
  ghost(a, b) { this.dirty = 1; if (this.gh) { this.s.remove(this.gh); this.free(this.gh); this.gh = null; } if (a) { this.gh = this.mesh(new THREE.TubeGeometry(this.curve(a, b, .3), 30, .045, 6), this.mat(this.color || '#c8102e', .4, 0, { transparent: true, opacity: .75 })); this.s.add(this.gh); } }
  ring(k, pos, col) { this.dirty = 1; let r = this['ring' + k]; if (!r) { r = this['ring' + k] = new THREE.Mesh(new THREE.TorusGeometry(.17, .025, 8, 30), new THREE.MeshBasicMaterial({ depthTest: false, transparent: true, toneMapped: false })); r.rotation.x = Math.PI / 2; r.renderOrder = 9; this.s.add(r); } r.visible = !!pos; if (pos) { r.position.copy(pos); r.material.color.set(col); } }
  hover(n) { this.ring('h', n && this.pinInfo(n)?.pos, '#ffffff'); if (n !== this.hn) { this.hn = n; this.on.hover?.(n); } }
  pend(n) { this.ring('p', n && this.pinInfo(n)?.pos, '#ffd400'); }
  sel(o) { this.dirty = 1; this.so = o; if (this.bh) { this.s.remove(this.bh); this.free(this.bh); this.bh = null; } if (o?.comp && this.items[o.comp.id]) { const it = this.items[o.comp.id], P = Object.values(o.comp.P), b = new THREE.Box3(); it.g.children.forEach(k => { if (k.type === 'Mesh' && k.material.depthWrite !== false && k.visible) b.expandByObject(k); }); this.bh = new THREE.Box3Helper(b.expandByScalar(.04), '#ffd400'); this.s.add(this.bh); } }

  // дим, іскри, потік струму
  fx() {
    const rad = (a, b) => this.tex(1, 1, c => { const g = c.createRadialGradient(.5, .5, 0, .5, .5, .5); g.addColorStop(0, a); g.addColorStop(.35, b); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 1, 1); }, 128);
    this.glow = rad('rgba(255,255,255,1)', 'rgba(255,255,255,.32)'); const st = rad('rgba(255,255,255,.55)', 'rgba(255,255,255,.22)');
    this.smokes = Array.from({ length: 70 }, () => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: st, color: '#5b5f64', transparent: true, depthWrite: false, opacity: 0 })); sp.visible = false; this.s.add(sp); return { sp, l: 0, v: new THREE.Vector3() }; });
    this.sparks = Array.from({ length: 60 }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(.022, 5, 4), new THREE.MeshBasicMaterial({ color: '#ffd27a', toneMapped: false })); m.visible = false; this.s.add(m); return { m, l: 0, v: new THREE.Vector3() }; });
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: '#bcd4ff', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, toneMapped: false })); this.flash.scale.setScalar(5); this.flash.visible = false; this.s.add(this.flash);
    this.fl = new THREE.InstancedMesh(new THREE.SphereGeometry(.05, 12, 9), new THREE.MeshBasicMaterial({ color: '#fff36b', toneMapped: false }), 600); this.fl.frustumCulled = false; this.fl.count = 0; this.s.add(this.fl);
  }
  puff(p, dark) { const s = this.smokes.find(s => s.l <= 0); if (!s) return; s.l = 1; s.sp.visible = true; s.sp.material.color.set(dark ? '#33363a' : '#8d9298'); s.sp.position.copy(p); s.v.set((Math.random() - .5) * .3, .8 + Math.random() * .5, (Math.random() - .5) * .3); }
  spark(p, n = 24) { let k = 0; for (const s of this.sparks) if (s.l <= 0 && k++ < n) { s.l = .5 + Math.random() * .5; s.m.visible = true; s.m.position.copy(p); s.v.set((Math.random() - .5) * 4, 1 + Math.random() * 3.4, (Math.random() - .5) * 4); } this.flash.position.copy(p).add(new THREE.Vector3(0, .5, 0)); this.flash.material.opacity = 1; this.flash.visible = true; }
  // підпис видимого стану: коли він той самий, кадр не малюємо
  sign() {
    let s = '', live = 0; const c = this.c;
    for (const k of Object.values(c.comps)) { s += (k.on ? 1 : 0) + (k.off ? 2 : 0) + (k.pull ? 4 : 0) + (k.charger ? 8 : 0) + (k.fault || '') + (k.st || '') + (k.A || '') + (k.alive ? 'a' : '') + (k.ignBus ? 'i' : '') + (this.busOn?.[k.id] ? 'n' : ''); if (k.type === 'lamp') s += Math.round(k.b * 25); if (k.tl) s += Math.round((k.tl.b || 0) * 25); if (k.type === 'led') s += Math.round((k.b || 0) * 25); if (k.type === 'mos') s += k.vg > 2.5 ? 'g' : ''; if (k.type === 'heater') s += Math.round(k.I || 0); if (k.rpm > .02 || k.type === 'fan' && k.w > .02 || k.type === 'alternator' && k.run) live = 1; }
    for (const w of Object.values(c.wires)) { if (w.T > 90) live = 1; s += w.st[0]; } return [s, live];
  }
  frame(dt, xray, force) {
    if (this.hold || this.lost) return false;
    const now = performance.now(), gap = now - (this.last || 0), [sg, live] = this.sign(); if (sg !== this.sg) { this.sg = sg; this.until = now + 700; this.shade = 1; }
    const moved = this.ctl.update(), q = this.ctl.target; q.x = Math.max(-7, Math.min(7, q.x)); q.z = Math.max(-4.5, Math.min(4.5, q.z));
    const flow = xray && Object.values(this.c.wires).some(w => Math.abs(w.I) > .003), fx = this.flash.visible || this.smokes.some(s => s.l > 0) || this.sparks.some(s => s.l > 0), busy = live || flow || fx || xray !== this.xr || now < (this.until || 0) || Object.values(this.items).some(i => i.sweep);
    if (!force) { if (!moved && !this.dirty && !busy) { this.last = 0; return false; } if (gap < (moved || this.dirty ? [30, 14, 0][this.q] : 31)) return false; }
    if (this.last && gap < 400) dt = gap / 1000; // повільна відеокарта: якщо кадри довгі, знижуємо якість
    if (this.last && gap < 1000) { this.slow = gap > 48 ? this.slow + 1 : Math.max(0, this.slow - .5); if (this.slow > 14 && this.auto !== false && this.q > 0) this.quality(this.q - 1); }
    this.last = now; this.dirty = 0; this.xr = xray; if (this.shade && this.sun.castShadow && now - (this.shAt || 0) > 140) { this.r.shadowMap.needsUpdate = true; this.shade = 0; this.shAt = now; } else if (this.shade && this.sun.castShadow) this.dirty = 1;
    const c = this.c; for (const it of Object.values(this.items)) it.up(dt);
    const M4 = new THREE.Matrix4(); let n = 0;
    for (const o of Object.values(this.wires)) {
      const w = o.w, T = w.T, sel = this.so?.wire === w; o.m.color.copy(o.base); if (w.st !== 'ok') o.m.color.lerp(new THREE.Color('#15120f'), .82); else if (T > 90) o.m.color.lerp(new THREE.Color('#3a2a20'), Math.min(.7, (T - 90) / 120));
      const hot = Math.max(0, (T - 420) / 600); o.m.emissive.set(hot > 0 ? '#ff3a00' : '#ffd400'); o.m.emissiveIntensity = hot > 0 ? Math.min(3, hot * 3) : sel ? .55 : 0;
      if (T > 140 && Math.random() < Math.min(.7, T / 700)) this.puff(o.cv.getPoint(Math.random()), T > 250);
      if (xray && Math.abs(w.I) > .003) { const L = o.cv.getLength(), k = Math.max(2, Math.round(L / .42)); o.ph = (o.ph + Math.sign(w.I) * Math.min(5, .25 + Math.pow(Math.abs(w.I), .55) * .42) * dt / L + 1) % 1; for (let i = 0; i < k && n < 600; i++) { const p = o.cv.getPoint((o.ph + i / k) % 1); const z = .8 + Math.min(.6, Math.abs(w.I) / 30); M4.makeScale(z, z, z).setPosition(p.x, p.y + .05, p.z); this.fl.setMatrixAt(n++, M4); } }
    }
    this.fl.count = n; this.fl.instanceMatrix.needsUpdate = true;
    for (const s of this.smokes) if (s.l > 0) { s.l -= dt * .55; s.sp.position.addScaledVector(s.v, dt); s.sp.scale.setScalar(.35 + (1 - s.l) * 1.5); s.sp.material.opacity = Math.max(0, s.l) * .75; if (s.l <= 0) s.sp.visible = false; }
    for (const s of this.sparks) if (s.l > 0) { s.l -= dt; s.v.y -= 9 * dt; s.m.position.addScaledVector(s.v, dt); if (s.m.position.y < .02) { s.m.position.y = .02; s.v.y *= -.4; } if (s.l <= 0) s.m.visible = false; }
    if (this.flash.visible) { this.flash.material.opacity *= Math.pow(.0005, dt); if (this.flash.material.opacity < .01) this.flash.visible = false; }
    this.r.render(this.s, this.cam); return true;
  }
}

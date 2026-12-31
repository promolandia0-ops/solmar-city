// ============================================================================
// SOLMAR CITY — vehicles.js (owner: lead)
// All cars are drawn with InstancedMesh (body / glass / lights / wheels → 4 draw
// calls for every car in the world). Arcade physics with multi-circle collision,
// impulses and spin. Dense traffic pooled around the player: smooth bezier turns,
// obeys traffic lights, brakes for cars/people ahead. Parked cars recycled along
// curbs near the player. Jet skis on the sea.
// ============================================================================
(function () {
  const G = window.G, T = G.T, list = [];
  const MAXC = 178, NTRAF = 34, NPARK = 40, NWORLD = 14;
  let IB, IG, IL, IW, IH, CG, RM = null, INFO = null;
  // class numbers: 0 sedan 1 SUV 2 hatch 3 supercar 4 GT 5 muscle 6 jeep 7 pickup 8 lowrider 9 van 10 taxi 11 old sedan
  const MIX = { //  sed suv hat sup  gt mus jeep pick low van taxi old
    centro:     [22, 12, 15, 1.4, 5, 5, 2, 5, 1, 8, 9, 4],
    rich:       [10, 20, 7, 4, 14, 6, 5, 4, 0, 2, 3, 0],
    quebrada:   [9, 4, 12, 0, 0, 5, 1, 7, 17, 8, 2, 30],
    popular:    [18, 6, 20, 0, 0.5, 4, 2, 9, 5, 10, 4, 20],
    bairro:     [18, 22, 22, 0.4, 2, 4, 4, 10, 1, 6, 4, 6],
    industrial: [6, 3, 6, 0, 0, 1, 4, 30, 1, 40, 1, 8],
    roca:       [12, 10, 10, 0.5, 2, 4, 12, 24, 1, 9, 2, 14],
    golf:       [6, 14, 5, 1.5, 10, 3, 34, 9, 0, 3, 2, 1],
    military:   [3, 8, 0, 0, 0, 0, 50, 25, 0, 14, 0, 0],
    airport:    [16, 14, 10, 0.5, 3, 2, 1, 4, 0, 16, 34, 1],
    mansion:    [2, 14, 1, 14, 34, 14, 12, 3, 2, 0, 0, 0],
    downtown:   [21, 12, 17, 1, 4, 5, 3, 5, 2, 7, 8, 5],
  };
  MIX.nobre = MIX.rich; MIX.city = MIX.centro; MIX.park = MIX.golf; MIX.farms = MIX.roca; MIX.favela = MIX.quebrada;
  function mixAt(x, z) { if (x > -700 && x < 430 && Math.abs(z) < 712) return MIX.downtown; const q = G.World && G.World.zoneAt && G.World.zoneAt(x, z); return (q && MIX[q.kind]) || MIX.roca; }
  function pickType(w, r) { let s = 0; for (const q of w) s += q; r *= s; for (let i = 0; i < w.length; i++) if ((r -= w[i]) < 0) return i; return 0; }
  // everything the rest of the game needs to know about a class goes on the vehicle: size, wheels, mass, lamps
  function setType(v, t, color) {
    if (v.det && G.Veh.semMalha) G.Veh.semMalha(v); const I = INFO[t], D = G.Drive && G.Drive.CARS[t]; v.type = t; v.sc = [1, 1, 1]; v.info = null; G.CarGeo.aType.setX(v.k, t);
    v.hl = I.hl; v.hw = I.hw; v.bbox = [-I.hw, 0.2, -I.hl, I.hw, I.H, I.hl, I.belt]; v.cr = Math.min(1.02, I.hw + 0.06); const o = I.hl - v.cr + 0.06; v.circ = o > 1.7 ? [-o, -o * 0.34, o * 0.34, o] : [-o, 0, o];
    v.crF = v.crB = 0; v.dents = null; v.mass = D ? D.m / 1400 : 1; v.wb = I.ax[0] - I.ax[1]; v.hood = I.hood; v.muz = [I.hw + 0.06, I.belt + 0.24, (I.door.z0 + I.door.z1) / 2];
    v.ov = [I.hw / 0.925, I.H / 1.45, I.hl / 2.35]; // overlays made for the sedan (police bars, liveries)
    v.lb = [I.lampR[0] / 0.54, I.lampR[1] / 0.81, (Math.abs(I.lampR[2]) + 0.035) / 2.42]; v.ls = [(I.lampF[0] + I.lampR[0]) / 1.2, (I.lampF[1] + I.lampR[1]) / 1.46, (I.lampF[2] - I.lampR[2]) / 4.86];
    if (v.drv) v.drv = null; if (color !== null) recol(v, color || G.pick(I.colors)); return v;
  }
  const _rc = new T.Color(); function recol(v, hex) { IB.setColorAt(v.k, _rc.set(hex)); IB.instanceColor.needsUpdate = true; }
  // a car that was just re-placed out of sight becomes whatever drives / parks in that district
  function retype(v, w) {
    if (v.kind !== 'car' || v.cop || v.service || v.keep || v === G.lastCar) return; if (v.hp != null && (v.burnt || v.hp < v.hpMax || v.det || v.dents) && G.Veh.repair) G.Veh.repair(v);
    v.origCol = null; v.prevColor = null; v.tuned = 0; if (G.Garagem) G.Garagem.limpa(v); v.acc = undefined; v.acc0 = undefined; setType(v, pickType(w || mixAt(v.x, v.z), Math.random()));
  }

  function buildGeo() {
    const { body, glass, lights, wheel, low, lowL } = G.CarGeo.build(); CG = { body, glass, lights, wheel };
    const paint = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.36, metalness: 0.45, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.35 });
    const aType = new T.InstancedBufferAttribute(new Float32Array(MAXC), 1); G.CarGeo.aType = aType; G.CarGeo.hook(paint, body, true); INFO = G.CarGeo.info;
    IB = new T.InstancedMesh(body, paint, MAXC); 
    IG = new T.InstancedMesh(glass, G.CarGeo.hook(new T.MeshStandardMaterial({ color: 0x0b1117, roughness: 0.05, metalness: 0.62, envMapIntensity: 1.5 }), glass), MAXC);
    G.carLightMat = new T.MeshBasicMaterial({ toneMapped: false, color: 0xaaaaaa }); G.CarGeo.hook(G.carLightMat, lights); const farLight = G.CarGeo.hook(new T.MeshBasicMaterial({ toneMapped: false }), lowL); farLight.color = G.carLightMat.color;
    IL = new T.InstancedMesh(lights, G.carLightMat, MAXC);
    IW = new T.InstancedMesh(wheel, G.CarGeo.hook(new T.MeshStandardMaterial({ roughness: 0.5, metalness: 0.4 }), wheel, true), MAXC * 4);
    let glow; { // light glow halos (visible at night)
      const c = G.cv(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.1, 'rgba(255,255,255,.6)'); gr.addColorStop(0.3, 'rgba(255,255,255,.16)'); gr.addColorStop(0.6, 'rgba(255,255,255,.04)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      const q = (x, y, z, sz, col, back) => { const p = new T.PlaneGeometry(sz, sz); if (back) p.rotateY(Math.PI); p.translate(x, y, z); return G.colorize(p, col); };
      glow = G.merge([q(0.6, 0.7, 2.42, 1.1, '#fff3d6'), q(-0.6, 0.7, 2.42, 1.1, '#fff3d6'), q(0.6, 0.76, -2.48, 0.8, '#ff2a1a', 1), q(-0.6, 0.76, -2.48, 0.8, '#ff2a1a', 1)]);
      G.carGlowMat = new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: 0, toneMapped: false });
      IH = new T.InstancedMesh(glow, G.carGlowMat, MAXC);
    }
    paint.shadowSide = T.DoubleSide;
    // IB/IG/IL/IW/IH hold one slot per car (v.k; other modules read, tint and hide cars there) and are never drawn.
    // Before each render G.Veh.compact() copies the visible cars, packed, into the meshes below: full model near, ~260-triangle model far.
    const own = (src, mat, cap, shadow, typed) => { const g = new T.BufferGeometry(); for (const n in src.attributes) if (n !== 'aType') g.setAttribute(n, src.attributes[n]); g.setIndex(src.index); g.userData = src.userData;
      const m = new T.InstancedMesh(g, mat, cap); m.instanceMatrix.setUsage(T.DynamicDrawUsage); if (typed) g.setAttribute('aType', (m.aT = new T.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(T.DynamicDrawUsage)));
      m.count = 0; m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = shadow && typed; m.userData.noCull = true; G.scene.add(m); return m; };
    const lowM = G.CarGeo.hook(new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.28, metalness: 0.4, envMapIntensity: 1.4 }), low, true); lowM.shadowSide = IW.material.shadowSide = T.DoubleSide;
    const tint = (m) => { m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(MAXC * 3), 3).setUsage(T.DynamicDrawUsage); return m; };
    RM = { nb: tint(own(body, paint, 60, true, true)), ng: own(glass, IG.material, 60, false, true), nl: own(lights, G.carLightMat, 60, false, true), nw: own(wheel, IW.material, 240, true, true), fb: tint(own(low, lowM, MAXC, true, true)), fl: own(lowL, farLight, MAXC, false, true), gl: own(glow, G.carGlowMat, MAXC, false, false) };
    { // soft contact shadow under every car (1 draw call): keeps them planted on the road
      const c = G.cv(64, 128), g = c.getContext('2d'), im = g.createImageData(64, 128); for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) { const u = Math.abs(x - 31.5) / 32, w = Math.abs(y - 63.5) / 64, d = Math.hypot(Math.max(0, u - 0.5) / 0.5, Math.max(0, w - 0.72) / 0.28); im.data[(y * 64 + x) * 4 + 3] = 215 * Math.pow(Math.max(0, 1 - d), 1.5); } g.putImageData(im, 0, 0);
      const pg = new T.PlaneGeometry(2.5, 2.3).rotateX(-Math.PI / 2); RM.ao = own(pg, new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -4 }), MAXC, false, false); RM.ao.renderOrder = 1; }
    RM.fb.userData.ns = 0; G.shadowSets.add(RM.fb); RM.nw.receiveShadow = false; RM.nb.customDepthMaterial = G.CarGeo.depth(body); RM.nw.customDepthMaterial = G.CarGeo.depth(wheel); RM.fb.customDepthMaterial = G.CarGeo.depth(low);
    if (G.Veh) G.Veh.inst = { IB, IG, IL, IW, IH };
  }
  let nCars = 0;
  const contactCars=[];
  const contactMatrix=new T.Matrix4(),contactRotation=new T.Quaternion();
  const contactEuler=new T.Euler(),contactPos=new T.Vector3(),contactScale=new T.Vector3();
  function contact(inst,v,info){
    if(!v || v.float || G.isDeepWater(v.x,v.z,.6))return;
    const ground=G.ground(v.x,v.z);
    const support=v.mode==='traffic'?Math.min(v.y,ground+.22):
      Number.isFinite(v.pf)&&Math.abs(v.y-v.pf)<2?Math.max(ground,v.pf):ground;
    if(v.y-support>2.4)return;
    contactEuler.set(v.slopeP||0,v.h,v.slopeR||0,'YXZ');
    contactRotation.setFromEuler(contactEuler);
    contactMatrix.compose(contactPos.set(v.x,support+.055,v.z),contactRotation,
      contactScale.set(info.hw*v.sc[0],1,info.hl*v.sc[2]));
    inst.setMatrixAt(inst.n++,contactMatrix);
  }
  const RT = new Int8Array(MAXC).fill(-1); // wheels bought at the workshop (another class's wheel, scaled)
  const near = new Uint8Array(MAXC), NEARD = 38 * 38, FARD = 43 * 43;
  function compact() {
    if (!RM) return; const c = G.camera.position, mB = IB.instanceMatrix.array, mG = IG.instanceMatrix.array, mL = IL.instanceMatrix.array, mH = IH.instanceMatrix.array, mW = IW.instanceMatrix.array, col = IB.instanceColor.array, ty = G.CarGeo.aType.array;
    const { nb, ng, nl, nw, fb, fl, gl, ao } = RM; for (const n in RM) RM[n].n = 0;
    const on = (a, o) => a[o + 5] !== 0 || a[o + 4] !== 0 || a[o + 6] !== 0;
    const put = (m, a, o, t) => { const n = m.n++, D = m.instanceMatrix.array, q = n * 16; for (let i = 0; i < 16; i++) D[q + i] = a[o + i]; if (m.aT) m.aT.array[n] = t; return n; };
    const tnt = (m, n, k) => { const C = m.instanceColor.array; C[n * 3] = col[k * 3]; C[n * 3 + 1] = col[k * 3 + 1]; C[n * 3 + 2] = col[k * 3 + 2]; };
    const night = G.carGlowMat.opacity > 0.01;
    for (let pass = 0; pass < 2; pass++) { // pass 0: cars close enough to cast a shadow come first (userData.ns)
      for (let k = 0; k < nCars; k++) {
        const o = k * 16, b = on(mB, o), g = on(mG, o), dm = G.Veh.detM[k]; if (!b && !g && !dm && !on(mL, o)) continue; // detM: a dented car draws its own body, wheels and shadow still come from here
        const s = b ? mB : g ? mG : dm || mL, so = !b && !g && dm ? 0 : o, dx = s[so + 12] - c.x, dy = s[so + 13] - c.y, dz = s[so + 14] - c.z, d2 = dx * dx + dy * dy + dz * dz;
        if (pass === 0) near[k] = d2 < (dm ? 2600 : near[k] ? FARD : NEARD) && nb.n < 60 ? 1 : 0;
        if (near[k] && pass) continue; if (near[k]) { const t = ty[k]; if (b) tnt(nb, put(nb, mB, o, t), k); if (g && ng.n < 60) put(ng, mG, o, t); if (on(mL, o) && nl.n < 60) put(nl, mL, o, t);
          for (let w = 0; w < 4; w++) if (on(mW, (k * 4 + w) * 16) && nw.n < 240) put(nw, mW, (k * 4 + w) * 16, RT[k] >= 0 ? RT[k] : t); }
        else if ((d2 < 9000) === (pass === 0) && b) { tnt(fb, put(fb, mB, o, ty[k]), k); if (on(mL, o)) put(fl, mL, o, ty[k]); }
        if (night && pass === 0 && on(mH, o)) put(gl, mH, o, 0);
        if (pass === 0 && d2 < 14400) contact(ao,contactCars[k],INFO[ty[k]]);
      }
      if (!pass) fb.userData.ns = fb.n;
    }
    for (const n in RM) { const m = RM[n]; m.count = m.n; m.visible = m.n > 0; for (const a of [m.instanceMatrix, m.instanceColor, m.aT]) if (a && m.n) { a.updateRange.offset = 0; a.updateRange.count = m.n * a.itemSize; a.needsUpdate = true; } }
  }
  function makeCar(x, z, h, mode, color) {
    const k = nCars++; const r = G.R();
    const v = { kind: 'car', k, type: 0, sc: [1, 1, 1], x, z, y: G.ground(x, z), h, vx: 0, vz: 0, vy: 0, vf: 0, steer: 0, spin: 0, wrot: 0, mode, nitro: 1, pg: G.smoothGround(x, z), air: 0, seg: null, stun: 0, pitch: 0, roll: 0, hidden: false };
    setType(v, pickType(mixAt(x, z), r), color); list.push(v); return v;
  }
  function makeJet(x, z, h) {
    const g = new T.Group(), s = new T.Shape(); s.moveTo(-1.5, 0); s.lineTo(1.4, 0); s.lineTo(1.75, 0.45); s.lineTo(-1.5, 0.58);
    const hull = new T.ExtrudeGeometry(s, { depth: 0.95, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 3 }); hull.translate(0, 0, -0.475); hull.rotateY(-Math.PI / 2);
    const m = new T.Mesh(hull, new T.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.25, metalness: 0.2 })); m.castShadow = true;
    const stripe = new T.Mesh(new T.BoxGeometry(1.08, 0.12, 2.6), new T.MeshStandardMaterial({ color: 0xff4d2e, roughness: 0.4 })); stripe.position.set(0, 0.38, 0);
    const seat = new T.Mesh(new T.BoxGeometry(0.5, 0.2, 1.2), new T.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 })); seat.position.set(0, 0.72, -0.3);
    const bar = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.9, 6), new T.MeshStandardMaterial({ color: 0x222, metalness: 0.8, roughness: 0.3 })); bar.rotation.z = Math.PI / 2; bar.position.set(0, 1.0, 0.45);
    g.add(m, stripe, seat, bar); G.scene.add(g);
    const v = { kind: 'jet', g, x, z, y: G.WL, h, vx: 0, vz: 0, vy: 0, vf: 0, steer: 0, spin: 0, mode: 'parked', nitro: 1, air: 0 }; list.push(v); return v;
  }

  // ---------------------------------------------------------------- traffic paths
  const LANE = 4, STOP = 10;
  const node = (i, j) => [G.X0 + i * G.S, G.Z0 + j * G.S];
  const okNode = (i, j) => i >= 0 && i < G.NX && j >= 0 && j < G.NZ;
  function dirs(i, j, prev) { return [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => okNode(i + a, j + b) && !(prev && a === -prev[0] && b === -prev[1])); }
  function straight(v, i, j, d) {
    const [ax, az] = node(i, j), r = [-d[1], d[0]];
    v.seg = { type: 'S', i, j, d, p0: [ax + d[0] * STOP + r[0] * LANE, az + d[1] * STOP + r[1] * LANE], p2: [ax + d[0] * (G.S - STOP) + r[0] * LANE, az + d[1] * (G.S - STOP) + r[1] * LANE], len: G.S - 2 * STOP, s: 0 };
  }
  function curve(v) {
    const sg = v.seg, ni = sg.i + sg.d[0], nj = sg.j + sg.d[1], d = sg.d;
    const opts = dirs(ni, nj, d); const pick = opts.find((o) => o[0] === d[0] && o[1] === d[1]) && G.R() < 0.55 ? d : G.pick(opts);
    const [bx, bz] = node(ni, nj), r = [-d[1], d[0]], r2 = [-pick[1], pick[0]];
    const p0 = sg.p2, p2 = [bx + pick[0] * STOP + r2[0] * LANE, bz + pick[1] * STOP + r2[1] * LANE];
    const p1 = pick === d ? [(p0[0] + p2[0]) / 2, (p0[1] + p2[1]) / 2] : [bx + r[0] * LANE + r2[0] * LANE, bz + r[1] * LANE + r2[1] * LANE];
    const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    v.seg = { type: 'C', i: ni, j: nj, d: pick, from: d, p0, p1, p2, len: len * 0.88, s: 0 };
  }
  let roadCurve = null;
  function serraSeg(v, dir, s0) { if (!roadCurve) { roadCurve = new T.CatmullRomCurve3(G.ROAD.map(([x, z]) => new T.Vector3(x, 0, z)), false, 'centripetal'); } v.seg = { type: 'R', dir, len: roadCurve.getLength(), s: s0 || 0 }; v.serra = true; }
  // ---- traffic on the island's highways/roads (G.World.roads: polylines sampled every 12 m with a grade g[])
  function wcum(r) { if (!r.cum) { r.cum = [0]; for (let i = 1; i < r.P.length; i++) r.cum.push(r.cum[i - 1] + Math.hypot(r.P[i][0] - r.P[i - 1][0], r.P[i][1] - r.P[i - 1][1])); } return r.cum; }
  function worldSeg(v, r, dir, s0) { const c = wcum(r); v.seg = { type: 'W', r, dir, len: c[c.length - 1], s: s0 || 0 }; v.serra = false; v.wroad = true; }
  function wAt(r, sAbs) { const c = r.cum; let lo = 0, hi = c.length - 1; sAbs = G.clamp(sAbs, 0, c[hi]); while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= sAbs) lo = m; else hi = m; } const t = (sAbs - c[lo]) / Math.max(1e-6, c[hi] - c[lo]), a = r.P[lo], b = r.P[hi]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, r.g[lo] + (r.g[hi] - r.g[lo]) * t, b[0] - a[0], b[1] - a[1]]; }
  function placeWorld(v, near) { // put a car on a random island road, preferably 150–550 m from the player
    if (G.Traffic && G.Traffic.place) return hookPlace(), G.Traffic.place(v, near); // [TRANSITO] traffic2.js owns traffic placement
    const W = G.World && G.World.roads; if (!W || !W.length) return false; const P = G.Player || { x: 416, z: 40 };
    for (let k = 0; k < 30; k++) {
      const r = W[(Math.random() * W.length) | 0]; if (r.type === 'dirt' && Math.random() < 0.6) continue; const c = wcum(r), sAbs = Math.random() * c[c.length - 1], [x, z] = wAt(r, sAbs), d = Math.hypot(x - P.x, z - P.z);
      if (near && (d < 150 || d > 550) && k < 25) continue;
      const dir = Math.random() < 0.5 ? 1 : -1; worldSeg(v, r, dir, dir > 0 ? sAbs : c[c.length - 1] - sAbs); v.mode = 'traffic'; v.hidden = false; v.vf = r.type === 'hwy' ? 22 : 14; v.vx = v.vz = v.spin = 0;
      const [px, pz, h] = segPos(v.seg); v.x = px; v.z = pz; v.h = h; return true;
    }
    return false;
  }
  function segPos(sg) {
    if (sg.type === 'W') {
      const sAbs = sg.dir > 0 ? sg.s : sg.len - sg.s, [x, z, y, dx, dz] = wAt(sg.r, sAbs), fx = dx * sg.dir, fz = dz * sg.dir, l = Math.hypot(fx, fz) || 1, rx = -fz / l, rz = fx / l, lane = sg.r.type === 'hwy' ? 3.6 : sg.r.type === 'dirt' ? 1.4 : 2.6;
      sg.y = y; return [x + rx * lane, z + rz * lane, Math.atan2(fx, fz)];
    }
    if (sg.type === 'R') {
      const t = G.clamp(sg.s / sg.len, 0, 1), u = sg.dir > 0 ? t : 1 - t, p = roadCurve.getPointAt(u), d = roadCurve.getTangentAt(u);
      const fx = d.x * sg.dir, fz = d.z * sg.dir, l = Math.hypot(fx, fz) || 1, rx = -fz / l, rz = fx / l;
      return [p.x + rx * 3, p.z + rz * 3, Math.atan2(fx, fz)];
    }
    const t = G.clamp(sg.s / sg.len, 0, 1);
    if (sg.type === 'S') return [sg.p0[0] + (sg.p2[0] - sg.p0[0]) * t, sg.p0[1] + (sg.p2[1] - sg.p0[1]) * t, Math.atan2(sg.d[0], sg.d[1])];
    const u = 1 - t, x = u * u * sg.p0[0] + 2 * u * t * sg.p1[0] + t * t * sg.p2[0], z = u * u * sg.p0[1] + 2 * u * t * sg.p1[1] + t * t * sg.p2[1];
    const dx = 2 * u * (sg.p1[0] - sg.p0[0]) + 2 * t * (sg.p2[0] - sg.p1[0]), dz = 2 * u * (sg.p1[1] - sg.p0[1]) + 2 * t * (sg.p2[1] - sg.p1[1]);
    return [x, z, Math.atan2(dx, dz)];
  }
  // traffic light state for an approach axis: 'g' | 'y' | 'r'. Period 20 s, z-axis green first.
  G.lightState = (axisZ, t) => { const p = (t + 1000) % 20; if (axisZ) return p < 8 ? 'g' : p < 10 ? 'y' : 'r'; return p >= 10 && p < 18 ? 'g' : p >= 18 ? 'y' : 'r'; };
  function placeTraffic(v, near) {
    if (G.Traffic && G.Traffic.place) return hookPlace(), G.Traffic.place(v, near); // [TRANSITO]
    v.wroad = false;
    // pick a road segment 90-320 m from the player, preferably out of view
    const P = G.player, cam = G.camera, fx = -Math.sin(G.cam ? G.cam.yaw + Math.PI : 0), fz = -Math.cos(G.cam ? G.cam.yaw + Math.PI : 0);
    for (let tries = 0; tries < 40; tries++) {
      const i = (G.R() * G.NX) | 0, j = (G.R() * G.NZ) | 0, d = G.pick(dirs(i, j));
      if (!d) continue;
      straight(v, i, j, d); v.seg.s = G.R() * v.seg.len;
      const [x, z, h] = segPos(v.seg), dx = x - P.x, dz = z - P.z, dist = Math.hypot(dx, dz);
      if (near ? dist > 260 : (dist < 110 || dist > 330)) continue;
      if (!near && (dx * fx + dz * fz) / dist > 0.35 && dist < 220) continue; // in front of camera: spawn farther
      if (list.some((o) => o !== v && o.kind === 'car' && !o.hidden && Math.hypot(o.x - x, o.z - z) < 14)) continue;
      v.x = x; v.z = z; v.h = h; v.y = 0; v.vf = 9 + G.R() * 4; v.mode = 'traffic'; v.hidden = false; v.stun = 0; v.spin = 0; v.vx = v.vz = 0;
      return true;
    }
    v.hidden = true; return false;
  }
  function hookPlace() { const TR = G.Traffic; if (TR.place.fleet) return; const base = TR.place; TR.place = (v, near) => { const ok = base(v, near); if (ok && !v.hidden) retype(v); return ok; }; TR.place.fleet = true; }
  // ---- parked cars of the new districts: G.World.parkSpots [x, z, heading, flag] (1 kerb, 2 mansion driveway), hashed in 120 m cells
  let SPOTS = null; const _fr = new T.Frustum(), _pm = new T.Matrix4(), _sp = new T.Sphere(new T.Vector3(), 3);
  const inSolmar = (P) => P.x > -700 && P.x < 430 && Math.abs(P.z) < 700;
  function spotsNear(x, z, r) { const PS = G.World && G.World.parkSpots; if (!PS || !PS.length) return []; if (!SPOTS || SPOTS.n !== PS.length) { SPOTS = { n: PS.length, m: new Map() }; for (const s of PS) { const k = Math.floor(s[0] / 120) + ',' + Math.floor(s[1] / 120); let L = SPOTS.m.get(k); if (!L) SPOTS.m.set(k, (L = [])); L.push(s); } }
    const o = []; for (let i = Math.floor((x - r) / 120); i <= Math.floor((x + r) / 120); i++) for (let j = Math.floor((z - r) / 120); j <= Math.floor((z + r) / 120); j++) { const L = SPOTS.m.get(i + ',' + j); if (L) o.push(...L); } return o; }
  function placeSpot(v, near) {
    const P = G.player, L = spotsNear(P.x, P.z, 260); if (!L.length) return false; const cam = G.camera; _pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _fr.setFromProjectionMatrix(_pm);
    for (let n = 0; n < 24; n++) { const s = L[(Math.random() * L.length) | 0], x = s[0], z = s[1], d = Math.hypot(x - P.x, z - P.z); if (d < (near ? 14 : 60) || d > 260) continue; const y = G.ground(x, z);
      if (!near && d < 190) { _sp.center.set(x, y + 1, z); if (_fr.intersectsSphere(_sp)) continue; }
      if (list.some((o) => o !== v && !o.hidden && Math.abs(o.x - x) < 12 && Math.abs(o.z - z) < 12 && Math.hypot(o.x - x, o.z - z) < 3.2 + (o.hl || 2.3))) continue;
      const f = Math.sin(s[2]), c = Math.cos(s[2]); let bad = false; for (const o of [-1.5, 0, 1.5]) if (G.pushOut({ x: x + f * o, z: z + c * o }, 0.85, y + 0.3)) { bad = true; break; } if (bad) continue;
      v.x = x; v.z = z; v.h = s[2]; retype(v, s[3] === 2 ? MIX.mansion : null); settle(v); return true; }
    return false;
  }
  // a free, fairly flat spot of ground near (cx, cz) for something `r` metres in radius
  function freeGround(cx, cz, r, R0 = 0) { for (let k = 0; k < 90; k++) { const a = k * 2.4, d = R0 + 3 * Math.sqrt(k) * 2.2, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, y = G.ground(x, z); if (G.isDeepWater(x, z, 0.2) || y < 0.05) continue; const rd = G.roadAt && G.roadAt(x, z); if (rd && rd.d < rd.o.w / 2 + r + 0.5) continue; if (Math.max(...[[r, 0], [-r, 0], [0, r], [0, -r]].map(([p, q]) => Math.abs(G.smoothGround(x + p, z + q) - y))) > 0.35 * r) continue; if (G.pushOut({ x, z }, r, y + 0.4) || list.some((o) => !o.hidden && Math.hypot(o.x - x, o.z - z) < r + (o.hl || 2.4) + 0.5)) continue; return [x, z]; } return null; }
  // cars with a fixed home, waiting to be found: supercars at mansions, jeeps at the golf club / park / base
  function heroes() {
    const W = G.World; if (!W) return; const put = (t, x, z, h, c) => { const v = makeCar(x, z, h, 'parked'); setType(v, t, c); v.home = [x, z, h]; v.keep = true; settle(v); };
    const PS = (W.parkSpots || []).filter((s) => s[3] === 2), used = []; [3, 4, 3, 5, 3].forEach((t, i) => { const s = PS.find((q, n) => (n * 7 + i * 13) % 5 === 0 && used.every((u) => Math.hypot(u[0] - q[0], u[1] - q[1]) > 220)); if (s) { used.push(s); put(t, s[0], s[1], s[2], ['#f2b800', '#14233f', '#58b51e', '#c8102e', '#0f58c8'][i]); } });
    for (const id of ['golfe', 'parque', 'base']) { const q = W.zone && W.zone[id]; if (!q) continue; let p = null; for (const [a, b] of [[0.5, 0.5], [0.12, 0.12], [0.88, 0.15], [0.15, 0.85], [0.85, 0.88], [0.5, 0.06]]) if ((p = freeGround(q.x0 + (q.x1 - q.x0) * a, q.z0 + (q.z1 - q.z0) * b, 2.6))) break; if (p) put(6, p[0], p[1], 0.6, id === 'base' ? '#4b5434' : undefined); }
    IB.instanceColor.needsUpdate = true; IB.count = IG.count = IL.count = IH.count = nCars; IW.count = nCars * 4;
  }
  function settle(v) { const x = v.x, z = v.z, f = Math.sin(v.h), c = Math.cos(v.h), g = G.smoothGround; v.y = G.ground(x, z); v.pg = g(x, z); v.vx = v.vz = v.vf = v.vy = 0; v.spin = 0; v.air = 0; v.steer = 0; v.serra = false; v.mode = 'parked'; v.hidden = false; v.touched = false; v.slopeP = v.pitch = G.clamp(-Math.atan2(g(x + f * 1.4, z + c * 1.4) - g(x - f * 1.4, z - c * 1.4), 2.8), -0.3, 0.3); v.slopeR = v.roll = G.clamp(Math.atan2(g(x + c * 0.8, z - f * 0.8) - g(x - c * 0.8, z + f * 0.8), 1.6), -0.3, 0.3); if (G.apoio) { v.apx = null; const a = G.apoio(v, 1); if (a) { v.y = a; v.pitch = v.slopeP; v.roll = v.slopeR; } } }
  function placeParked(v, near) {
    if (G.player && !inSolmar(G.player)) { v.wroad = false; v.drv = null; if (placeSpot(v, near)) return true; if (G.player.x < -1000 || Math.abs(G.player.z) > 1000) { v.hidden = true; return false; } }
    v.wroad = false; v.slopeP = v.slopeR = 0; v.drv = null;
    const P = G.player;
    for (let tries = 0; tries < 40; tries++) {
      const vertical = G.R() < 0.5;
      let x, z, h;
      if (vertical) { const i = (G.R() * G.NX) | 0, side = G.R() < 0.5 ? 1 : -1; x = G.X0 + i * G.S + side * 6.6; z = G.Z0 + 18 + G.R() * (G.ZMAX - G.Z0 - 36); h = side > 0 ? Math.PI : 0; if (Math.abs(((z - G.Z0) % G.S) - G.S / 2) > 32) continue; }
      else { const j = (G.R() * G.NZ) | 0, side = G.R() < 0.5 ? 1 : -1; z = G.Z0 + j * G.S + side * 6.6; x = G.X0 + 18 + G.R() * (G.XMAX - G.X0 - 36); h = side > 0 ? Math.PI / 2 : -Math.PI / 2; if (Math.abs(((x - G.X0) % G.S) - G.S / 2) > 32) continue; }
      const dist = Math.hypot(x - P.x, z - P.z);
      if (near ? dist > 240 : (dist < 140 || dist > 300)) continue;
      if (list.some((o) => o !== v && o.kind === 'car' && !o.hidden && Math.hypot(o.x - x, o.z - z) < 7)) continue;
      v.x = x; v.z = z; v.h = h; v.y = G.ground(x, z); v.pg = G.smoothGround(x, z); v.vx = v.vz = v.vf = v.vy = 0; v.spin = 0; v.serra = false; v.mode = 'parked'; v.hidden = false; v.touched = false; v.steer = 0; retype(v); return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- physics
  const CIRC = [-1.45, 0, 1.45], CR = 1.0;
  const circles = (v) => { const fx = Math.sin(v.h), fz = Math.cos(v.h), L = v.sc ? v.sc[2] : 1; return (v.circ || CIRC).map((o) => [v.x + fx * o * L, v.z + fz * o * L]); };
  const isSolid = (o) => o.kind === 'car' || o.solid; // [Veículos] motos / buses / trucks collide like cars
  const massOf = (v) => v.mass || (v.kind === 'car' && G.Drive ? G.Drive.CARS[v.type || 0].m / 1450 : 1); // 1 = a sedan
  function collideCars(v) {
    for (const o of list) {
      const reach = 7 + (v.reach || 0) + (o.reach || 0);
      if (o === v || !isSolid(o) || o.hidden || o.dmgParent === v || v.dmgParent === o || Math.abs((o.y || 0) - (v.y || 0)) > 2.6 || (v.esmaga && o.kind === 'car' && Math.abs(v.vf) > 0.4) || (o.esmaga && v.amassado) /* [frota] other floor; tanks roll over cars */ || Math.abs(o.x - v.x) > reach || Math.abs(o.z - v.z) > reach) continue;
      const A = circles(v), B = circles(o), RR = (v.cr || CR) + (o.cr || CR); let best = null;
      for (const a of A) for (const b of B) { const dx = a[0] - b[0], dz = a[1] - b[1], d = Math.hypot(dx, dz); if (d < RR && (!best || d < best.d)) best = { d, dx, dz, ax: a[0], az: a[1], bx: b[0], bz: b[1] }; }
      if (!best) continue;
      const d = best.d || 0.01, nx = best.dx / d, nz = best.dz / d, pen = RR - d;
      const wv = (o.mass || 1) / ((v.mass || 1) + (o.mass || 1)), wo = 1 - wv; v.x += nx * pen * wv; v.z += nz * pen * wv; o.x -= nx * pen * wo; o.z -= nz * pen * wo; // the light one gives way
      if (o.mode === 'traffic') { o.vx = Math.sin(o.h) * o.vf; o.vz = Math.cos(o.h) * o.vf; }
      const approach = -(v.vx * nx + v.vz * nz);
      const vn = (v.vx - o.vx) * nx + (v.vz - o.vz) * nz;
      if (vn < 0) {
        if (G.Veh.onImpact && -vn > 3) { G.Veh.onImpact(v, -vn, best.ax - nx * (v.cr || CR), best.az - nz * (v.cr || CR), o); G.Veh.onImpact(o, -vn, best.ax - nx * (v.cr || CR), best.az - nz * (v.cr || CR), v); }
        // impulse at the point of contact: masses and yaw inertia (k² = L²/12) share it, so an off-centre hit spins the car the right way round
        const mv = massOf(v), mo = massOf(o), kv = 2.1 * Math.pow((v.hl || 2.3) / 2.3, 2), ko = 2.1 * Math.pow((o.hl || 2.3) / 2.3, 2), px = best.ax - nx * (v.cr || CR), pz = best.az - nz * (v.cr || CR);
        const cv = (pz - v.z) * nx - (px - v.x) * nz, co = (pz - o.z) * nx - (px - o.x) * nz, j = -1.22 * vn / (1 / mv + 1 / mo + cv * cv / (mv * kv) + co * co / (mo * ko));
        v.vx += j * nx / mv; v.vz += j * nz / mv; o.vx -= j * nx / mo; o.vz -= j * nz / mo;
        v.spin = G.clamp((v.spin || 0) + cv * j / (mv * kv) * 0.7, -4, 4); o.spin = G.clamp((o.spin || 0) - co * j / (mo * ko) * 0.7, -5, 5); if (v.drv && -vn > 3) v.drv.hit = Math.min(0.9, -vn * 0.05);
        if (o.mode === 'traffic' && -vn > 2.5) { o.loco = Math.min(1.8, 0.5 - vn * 0.07); o.locS = Math.random() < 0.5 ? -1 : 1; }
        if (o.mode === 'traffic' && -vn > 2.5) { o.mode = 'parked'; o.touched = true; o.air = 0; o.pg = G.smoothGround(o.x, o.z); o.y = Math.max(o.y, 0); }
        o.touched = true;
        if (v.mode === 'player' && -vn > 3) { G.sfx.play('crash', Math.min(1, -vn / 20)); G.shake(Math.min(0.8, -vn / 25)); if (-vn >= 9 && approach >= 7 && G.crime && !o.corrida && !(G.raceOn && o.mode !== 'police' && !o.cop)) G.crime(o.mode === 'police' || o.cop ? 1 : 0.34, o.mode === 'police' || o.cop ? 'ramcop' : 'crash'); }
      }
    }
  }
  const GLAT = { moto: 1.22, bike: 0.75, bus: 0.44, truck: 0.42, tractor: 0.45 }, SF0 = [1, 1, 0]; const sup = (v, dt) => { if ((v.sfT = (v.sfT || 0) - dt) < 0 && G.Drive) { v.sfT = 0.12; v.sf = G.Drive.surface(v.x, v.z); const w = G.WK ? G.WK.wet || 0 : 0; if (w) { v.sf = v.sf.slice(); v.sf[0] *= 1 - 0.2 * w; } } return v.sf || SF0; };
  const spd0 = (v) => Math.abs(v.vf) > 0.5;
  function physics(v, dt, thr, st, hb, nitro) { if (!G.NITRO) nitro = false; if (v.seco && v.mode === 'player' && !(thr < 0 && v.vx * Math.sin(v.h) + v.vz * Math.cos(v.h) > 0.6)) thr = 0; // empty tank: only the brakes answer
    // sub-steps at speed so fast cars can't tunnel through other cars or thin walls (≤0.5 m per step)
    if (!v._sub) { const sp = Math.hypot(v.vx || 0, v.vz || 0), n = Math.min(5, Math.ceil(sp * dt / 0.5)); if (n > 1) { v._sub = 1; for (let i = 0; i < n; i++) physics(v, dt / n, thr, st, hb, nitro); v._sub = 0; return; } }
    const fx = Math.sin(v.h), fz = Math.cos(v.h); let vf = v.vx * fx + v.vz * fz, vr = v.vx * -fz + v.vz * fx;
    const tyres = v.kind === 'car' && (v.mode === 'player' || v.pilot) && G.Drive; // the player's car: real tyre model (drive.js)
    const jet = v.kind === 'jet', MAX = nitro && v.nitro > 0 ? (v.maxN || 64) : jet ? (v.maxV || 33) : (v.maxV || (v.cop ? 58 : 47)), ACC = v.acc || 1;
    if (tyres) { /* nitro handled by drive.js */ } else if (nitro && v.nitro > 0 && (thr > 0 || (jet && thr > -0.05 && (thr = 1)))) { if (!v.nitroOn) G.sfx.play('nitro'); v.nitro = Math.max(0, v.nitro - dt * 0.22); v.nitroOn = true; } else { v.nitro = Math.min(1, v.nitro + dt * 0.06); v.nitroOn = false; }
    const grounded = v.air <= 0.05;
    if (grounded && tyres) [vf, vr] = G.Drive.step(v, dt, thr, st, hb, nitro);
    else if (grounded) {
      if (thr > 0.05) vf += vf < -0.5 ? 32 * thr * dt : (v.nitroOn ? 28 : 16) * ACC * thr * (1 - Math.max(0, vf) / MAX) * dt;
      else if (thr < -0.05) vf += vf > 0.5 ? -34 * (v.brk || 1) * -thr * dt : -9 * -thr * (1 - Math.max(0, -vf) / 14) * dt;
      else vf -= Math.sign(vf) * Math.min(Math.abs(vf), (1.4 + 0.014 * vf * vf) * dt);
      if (hb) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 8 * dt);
      const tgt = st * (0.6 - Math.min(0.42, Math.abs(vf) * 0.009)); v.steer += (tgt - v.steer) * Math.min(1, dt * 7);
      { let w = vf * Math.tan(v.steer) / (v.wb || 2.7) * (hb ? 1.7 : 1); const kl = GLAT[v.kind]; // bikes and heavy vehicles turn as tight as their tyres allow, not as the handlebar asks
        if (kl && v.mode === 'player') { const sf = sup(v, dt), m = kl * 9.81 * sf[0] * (hb ? 1.15 : 1) / Math.max(5, Math.abs(vf)); w = m * Math.tanh(w / m); if (sf[2] && thr > 0) vf -= vf * dt * 0.045 * sf[1]; v.latA = (v.latA || 0) + (w * vf - (v.latA || 0)) * Math.min(1, dt * 5); } v.h -= w * dt; }
      vr *= Math.exp(-(jet ? 2.0 : hb ? 1.3 : 9) * dt);
    } else v.steer *= 0.98;
    const nx = Math.sin(v.h), nz = Math.cos(v.h); v.vx = nx * vf - nz * vr; v.vz = nz * vf + nx * vr; v.vf = vf; v.vr = vr;
    const ox = v.x, oz = v.z; v.x += v.vx * dt; v.z += v.vz * dt;
    if (jet) {
      G.baixoY = G.WL; const fundo = G.isDeepWater(v.x, v.z, 0.5); G.baixoY = null; /* boats pass under bridges */ if (!fundo) { v.x = ox; v.z = oz; v.vx *= -0.3; v.vz *= -0.3; }
      if (G.Nautica && G.Nautica.flutua(v, dt)) return; const tw = G.U.time.value, wh = G.waveHeight ? G.waveHeight : () => G.WL; v.y = wh(v.x, v.z, tw) + 0.08; const fx2 = Math.sin(v.h) * 1.4, fz2 = Math.cos(v.h) * 1.4; v.pitch = -Math.atan2(wh(v.x + fx2, v.z + fz2, tw) - wh(v.x - fx2, v.z - fz2, tw), 2.8) - Math.min(0.15, Math.abs(vf) * 0.005); v.roll = G.clamp(v.steer * vf * 0.02, -0.35, 0.35); return;
    }
    const cfx = Math.sin(v.h), cfz = Math.cos(v.h);
    for (const off of (v.circ || CIRC)) {
      const cx = v.x + cfx * off, cz = v.z + cfz * off, o = { x: cx, z: cz }, hit = G.pushOut(o, v.cr || CR, v.y + (G.apoio ? 0.42 : 0.2)); // [frota] low slabs are climbed
      if (!hit) continue;
      v.x += o.x - cx; v.z += o.z - cz;
      const into = v.vx * hit.x + v.vz * hit.z;
      if (into < 0) { if (G.Veh.onImpact && into < -3) G.Veh.onImpact(v, -into, cx - hit.x * (v.cr || CR), cz - hit.z * (v.cr || CR), null); const gz = -into / (Math.hypot(v.vx, v.vz) || 1), rb = 1 + (gz < 0.45 ? 0.04 : 0.22) / Math.max(1, v.mass || 1); v.vx -= hit.x * into * rb; v.vz -= hit.z * into * rb;
        { const tq = off * (hit.x * cfz - hit.z * cfx) * -into; if (v.kind === 'car') { v.spin = G.clamp((v.spin || 0) + tq * (gz < 0.45 ? 0.16 : 0.09), -2.6, 2.6); if (v.drv && into < -5 && gz >= 0.45) v.drv.hit = 0.5; } else v.spin += tq * 0.03; } // the wall turns the nose away from it (scraping loses little)

        if (into < -6 && v.mode === 'player') { G.sfx.play('crash', Math.min(1, -into / 25)); G.shake(Math.min(1, -into / 20)); } }
    }
    collideCars(v);
    const sg = G.smoothGround(v.x, v.z), ap = G.apoio && G.apoio(v), floor = ap != null && ap !== false ? ap : Math.max(sg, G.isSidewalk(v.x, v.z) ? G.CURB : -99); // [frota] wheels on kerbs, slabs, ramps
    v.vy -= 25 * dt; let ny = v.y + v.vy * dt;
    if (ny <= floor) {
      if (v.air > 0.6 && v.mode === 'player') { G.sfx.play('land'); G.shake(0.5); if (v.air > 1.3) G.addMoney(500, 'SALTO INSANO! +$500'); }
      ny = floor - v.y > 0.04 && floor - v.y < 0.75 ? Math.min(floor, v.y + (2.2 + Math.hypot(v.vx, v.vz) * 0.35) * dt) : floor; { // take-off speed comes from the slope of the last metres; a kerb or slab edge is absorbed by the suspension
        const run = Math.hypot(v.vx, v.vz) * dt, dh = floor - (v.pf == null ? floor : v.pf), sl = run > 0.004 ? dh / run : 0; if (Math.abs(dh) > 0.05 && Math.abs(sl) > 0.42) v.rmp = (v.rmp || 0) * 0.5; else v.rmp = (v.rmp || 0) + (G.clamp(sl, -0.5, 0.5) - (v.rmp || 0)) * Math.min(1, run / 1.6);
        v.vy = v.rmp > 0.09 ? Math.min(14, v.rmp * Math.hypot(v.vx, v.vz) * 0.95) : 0; } v.air = 0;
    } else if (v.air < 0.03 && v.vy < 1.2 && ny - floor < 0.24) { ny = Math.max(floor, v.y - 3.2 * dt); v.vy = 0; v.air = 0; v.rmp = 0; } // wheels follow a small drop
    else v.air += dt;
    v.y = ny; v.pg = sg; v.pf = floor;
    if (v.spin) { v.h += v.spin * dt; v.spin *= Math.exp(-3 * dt); if (Math.abs(v.spin) < 0.01) v.spin = 0; }
    // body motion: pitch from accel / air, roll from lateral load
    if (tyres) G.Drive.body(v, dt); else {
    const sP = (v.mode === 'parked' || ap) && v.slopeP || 0, sR = (v.mode === 'parked' || ap) && v.slopeR || 0;
    const tp = v.air > 0 ? G.clamp(-v.vy * 0.02, -0.3, 0.3) : G.clamp(-(thr || 0) * 0.02 + (hb && spd0(v) ? 0.02 : 0), -0.05, 0.05) + sP;
    v.pitch += (tp - v.pitch) * Math.min(1, dt * 6); const gr = v.mode === 'player' && (v.kind === 'bus' || v.kind === 'truck'); v.roll += ((gr ? G.clamp((v.latA || 0) * 0.017, -0.085, 0.085) : G.clamp(vr * 0.012 + v.steer * vf * 0.004, -0.09, 0.09)) + sR - v.roll) * Math.min(1, dt * (gr ? 2.6 : 6)); }
    if (sg < G.WL - 1.1 && v.mode === 'player') { G.sfx.play('splash'); G.toast('Caiu no mar!'); const a = exit(v); G.Player.exitVehicle({ ...a, swim: true }); placeParked(v, true); }
    else if (sg < G.WL - 1.1) placeParked(v, false);
    const spd = Math.hypot(v.vx, v.vz);
    if (spd > 4) {
      for (const p of G.peds) if (Math.abs(p.x - v.x) < 3 && Math.abs(p.z - v.z) < 3 && Math.hypot(p.x - v.x, p.z - v.z) < 2.3) { if (v.mode === 'player' && G.crime && !(p.fall || p.down)) G.crime(1, 'runover'); p.hit && p.hit(v.vx, v.vz); }
      const P = G.Player; if (P && !P.vehicle && P.hit && Math.abs(P.y - v.y) < 2 && Math.hypot(P.x - v.x, P.z - v.z) < 2.3) P.hit(v.vx, v.vz);
    }
  }
  function exit(v) { v.mode = 'parked'; v.drv = null; v.susY = v.droop = 0; v.touched = true; { const a = v.saida && v.saida(v); if (a) return a; } /* [frota] boats: step onto the pier */ const fx = Math.sin(v.h), fz = Math.cos(v.h), k = v.exitD || 2.4; return { x: v.x + fz * k, z: v.z - fx * k, h: v.h, swim: v.kind === 'jet' }; }
  function pushOutOf(o, r) {
    let hitV = null;
    for (const v of list) {
      if (v.hidden || v.mode === 'player' && G.Player && G.Player.vehicle === v || o.y !== undefined && Math.abs(o.y - v.y) > 3.2) continue;
      const dx = o.x - v.x, dz = o.z - v.z; if (dx * dx + dz * dz > (v.hl ? (v.hl + 1) * (v.hl + 1) : 20)) continue;
      const fx = Math.sin(v.h), fz = Math.cos(v.h), lf = dx * fx + dz * fz, lr = -dx * fz + dz * fx;
      const L = v.sc ? v.sc[2] : 1, W = v.sc ? v.sc[0] : 1;
      const hl = (v.hl || (v.kind === 'jet' ? 1.6 : 2.35 * L)) + r - ((lf > 0 ? v.crF : v.crB) || 0), hw = (v.hw || (v.kind === 'jet' ? 0.6 : 0.95 * W)) + r;
      if (Math.abs(lf) >= hl || Math.abs(lr) >= hw) continue;
      const pf = hl - Math.abs(lf), pr = hw - Math.abs(lr);
      if (pf < pr) { const k = Math.sign(lf) * pf; o.x += fx * k; o.z += fz * k; } else { const k = Math.sign(lr) * pr; o.x += -fz * k; o.z += fx * k; }
      hitV = v;
    }
    return hitV;
  }
  G.Veh = {
    _jet: makeJet, inst: null, detM: {}, compact, rm: () => RM || {},
    list, pushOut: pushOutOf, exit,
    _make: (x, z, h, mode, color) => { if (nCars >= MAXC) return null; const v = makeCar(x, z, h, mode, color); IB.instanceColor.needsUpdate = true; IB.count = IG.count = IL.count = IH.count = nCars; IW.count = nCars * 4; return v; },
    _placeTraffic: (v, near) => placeTraffic(v, near), _placeParked: (v, near) => placeParked(v, near),
    _physics: (v, dt, thr, st, hb, nitro) => physics(v, dt, thr, st, hb, nitro), // [Veículos] used by vfleet.js (motos, bikes, buses, trucks)
    _seg: { straight, segPos, dirs, node, wcum, wAt, LANE, STOP },
    onImpact: null, // [Veículos] set by vdamage.js: (v, speed, x, z, other)
    recolor: (v, hex) => { recol(v, hex); if (hex !== '#1b1a19' && !v.burnt) { if (v.origCol) v.origCol = hex; if (v.det) v.det.body.material.color.set(hex); } },
    setType: (v, t, color) => { setType(v, t, color === undefined ? null : color); G.CarGeo.aType.needsUpdate = true; }, freeGround, info: (v) => INFO && INFO[v.type], mixAt, settle,
    label: (v) => { const D = v.kind === 'car' && G.Drive.CARS[v.type]; return D ? INFO[v.type].name + ' • ' + D.top + ' km/h' : v.vname || ''; },
    nearest(x, z, r) { let b = null, bd = r; for (const v of list) { if (v.hidden || v.noEnter || v.burnt) continue; { const P = G.Player; if (P && !P.vehicle && Math.abs((v.y || 0) - (P.y || 0)) > (v.kind === 'car' ? 1.6 : v.kind === 'jet' ? 4.2 : 2.6)) continue; /* [frota] another floor; piers stand well above the boats at low tide */ } const d = Math.hypot(v.x - x, v.z - z) - (v.hl > 2.5 ? v.hl - 2.5 : 0); /* [Veículos] long vehicles: distance to the body */ if (d < bd) { bd = d; b = v; } } return b; },
    enter(v) {
      G.lastCar = v.kind === 'car' ? v : G.lastCar;
      if (v.mode === 'traffic' && G.crime) G.crime(0.6, 'carjack'); // carjacking
      if (v.alarm && !v.alarmDone) { v.alarmDone = true; G.alarmCar && G.alarmCar(v); } if (v.mode === 'traffic') { v.vx = Math.sin(v.h) * v.vf; v.vz = Math.cos(v.h) * v.vf; v.y = Math.max(v.y, 0); v.pg = G.smoothGround(v.x, v.z); } v.mode = 'player'; v.touched = true; v.air = 0; v.drv = null;
      const nm = G.Veh.label(v); if (nm && !v.cop) G.toast(nm, 2.2); },
  };

  // ---------------------------------------------------------------- render (instances)
  const M = new T.Matrix4(), Mw = new T.Matrix4(), MBase = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), Sv = new T.Vector3(), ZERO = new T.Matrix4().makeScale(0, 0, 0);
  function draw(v, dt) {
    if (v.kind === 'jet') { v.g.position.set(v.x, v.y, v.z); v.g.rotation.set(v.pitch || 0, v.h, v.roll || 0, 'YXZ'); return; }
    const k = v.k; contactCars[k]=v; let far = false, off = v.hidden;
    if (!off && v.mode !== 'player') { const c = G.camera.position, e = G.camera.matrixWorld.elements, dx = v.x - c.x, dz = v.z - c.z, d2 = dx * dx + dz * dz; far = d2 > 2600; off = (d2 > 230000 || (d2 > 900 && dx * -e[8] + dz * -e[10] < 0)) && !(G.Traffic && G.Traffic.visivel(v.x, v.y || 0, v.z)); } // far or behind the camera: nothing to draw
    if (off) { IB.setMatrixAt(k, ZERO); IG.setMatrixAt(k, ZERO); IL.setMatrixAt(k, ZERO); IH.setMatrixAt(k, ZERO); for (let w = 0; w < 4; w++) IW.setMatrixAt(k * 4 + w, ZERO); return; }
    E.set(v.pitch || 0, v.h, v.roll || 0, 'YXZ'); Q.setFromEuler(E);
    const by = v.y + (v.susY || 0) + (v.alt || 0); M.compose(V.set(v.x, by, v.z), Q, Sv.set(v.sc[0], v.sc[1], v.sc[2]));
    IB.setMatrixAt(k, M); IG.setMatrixAt(k, M); IL.setMatrixAt(k, M); if (v.ls && G.carGlowMat.opacity > 0.01) { M.compose(V, Q, Sv.set(v.ls[0] * v.sc[0], v.ls[1] * v.sc[1], v.ls[2] * v.sc[2])); IH.setMatrixAt(k, M); }
    const I = INFO[v.type], gy = v.sc[1]; v.wrot += v.vf * dt / I.rw;
    if (v.mode === 'traffic') E.set(0, v.h, 0, 'YXZ'); else E.set(v.slopeP || 0, v.h, v.slopeR || 0, 'YXZ'); Q.setFromEuler(E); const base = MBase.compose(V.set(v.x, v.y - (v.droop || 0), v.z), Q, Sv.set(1, 1, 1));
    for (let w = 0; w < 4; w++) {
      if (far) { IW.setMatrixAt(k * 4 + w, ZERO); continue; } if (!w) RT[k] = v.rodaT >= 0 ? v.rodaT : -1;
      const rt = w & 1; E.set(rt ? -v.wrot : v.wrot, (w < 2 ? ((v.mode === 'police' || v.mode === 'npc') && !v.pilot ? -v.steer : v.steer) : 0) + (rt ? Math.PI : 0), 0, 'YXZ'); Q.setFromEuler(E);
      Mw.compose(V.set((rt ? -1 : 1) * (w < 2 ? I.wx : I.wxr) * v.sc[0], I.rw * gy, I.ax[w >> 1] * v.sc[2]), Q, v.rodaT >= 0 ? Sv.set(1, I.rw / INFO[v.rodaT].rw * gy, I.rw / INFO[v.rodaT].rw * gy) : Sv.set(1, gy, gy));
      IW.setMatrixAt(k * 4 + w, M.multiplyMatrices(base, Mw));
    }
  }

  G.register({
    name: 'vehicles', label: 'Botando o trânsito na rua…',
    async init() {
      buildGeo();
      // hero cars on the beach avenue next to the spawn
      for (const [z, t, c] of [[52, 3, '#d10f1f'], [72, 5, '#ff5a00'], [92, 6, '#c79a5a']]) setType(makeCar(393.4, z, 0, 'parked'), t, c);
      for (let n = 0; n < NPARK; n++) { const v = makeCar(0, 0, 0, 'parked'); if (!placeParked(v, true)) v.hidden = true; }
      for (let n = 0; n < NTRAF; n++) { const v = makeCar(0, 0, 0, 'traffic'); placeTraffic(v, true); }
      IB.instanceColor.needsUpdate = true; IB.count = IG.count = IL.count = IH.count = nCars; IW.count = nCars * 4;
      if (G.ROAD) for (let n = 0; n < 8; n++) { const v = makeCar(0, 0, 0, 'traffic'); serraSeg(v, n % 2 ? 1 : -1, (n / 8) * 1100); const [x, z, h] = segPos(v.seg); v.x = x; v.z = z; v.h = h; v.y = G.terrain(x, z) + 0.12; v.vf = 14; }
      IB.instanceColor.needsUpdate = true; IB.count = IG.count = IL.count = IH.count = nCars; IW.count = nCars * 4;
      for (let n = 0; n < NWORLD; n++) { const v = makeCar(0, 0, 0, 'traffic'); if (!placeWorld(v, false)) v.hidden = true; }
      IB.instanceColor.needsUpdate = true; IB.count = IG.count = IL.count = IH.count = nCars; IW.count = nCars * 4;
      heroes();
      // jet skis: mar.js
      G.noReflect = G.noReflect || [];
      G.noReflect.push(RM.nw, RM.nl, RM.fl, RM.gl, RM.ao);
    },
    update(dt, t) {
      const inp = G.inp, P = G.player;
      this._recycle = (this._recycle || 0) + dt;
      const recycle = this._recycle > 0.5; if (recycle) this._recycle = 0;
      for (const v of list) {
        if (v.ext) { v.ext(v, dt, t, recycle); continue; } // [Veículos] motos / bikes / buses / trucks run their own update + draw (vfleet.js)
        if (v.mode === 'player') {
          physics(v, dt, inp.thr, inp.steer, inp.hb, inp.nitro); G.sfx.horn(inp.horn);
          const sp = Math.abs(v.vf), gear = Math.min(5, Math.floor(sp / 11)), rpm = v.drv ? v.drv.rpm / 6800 : v.kind === 'jet' ? Math.min(1, sp / 27) : (sp - gear * 11) / 11 * 0.75 + gear * 0.05;
          G.sfx.engine(true, rpm, v.drv ? (v.drv.shift > 0 ? 0 : Math.abs(inp.thr)) : Math.max(0, inp.thr), v.drv ? 'v4' : v.kind);
        } else if (v.mode === 'npc') {
          const c = v.ai ? v.ai(v, dt) : [0, 0, true, false]; physics(v, dt, c[0], c[1], c[2], c[3]);
        } else if (v.mode === 'police') {
          const c = G.policeDrive ? G.policeDrive(v, dt) : [0, 0, false, false]; physics(v, dt, c[0], c[1], c[2], c[3]);
        } else if (v.mode === 'traffic') {
          const cf = Math.max(0.6, (G.CFG ? G.CFG.cars : 1) * (G.perfLevel >= 2 ? 0.65 : G.perfLevel === 1 ? 0.82 : 1)) * (G.raceOn ? 0.4 : 1); if (cf < 1) { if ((v.k * 7) % 20 >= cf * 20) { v.hidden = v.cfgOff = true; draw(v, dt); continue; } } if (v.cfgOff) { v.cfgOff = false; v.hidden = false; }
          if (G.Traffic && G.Traffic.step) { G.Traffic.step(v, dt, t, recycle); draw(v, dt); continue; } // [TRANSITO] traffic AI lives in traffic2.js
          const sg = v.seg; v.stun = Math.max(0, v.stun - dt);
          let want = v.stun > 0 ? 0 : sg.type === 'C' ? 7.5 : sg.type === 'R' ? 16 : sg.type === 'W' ? (sg.r.type === 'hwy' ? 25 : sg.r.type === 'dirt' ? 9 : 16) : 13.5;
          const fx = Math.sin(v.h), fz = Math.cos(v.h);
          // stop at red/yellow lights at the end of a straight
          if (sg.type === 'S') { const left = sg.len - sg.s; if (left < 22) { const st = G.lightState(sg.d[1] !== 0, t); if (st === 'r' || (st === 'y' && left > 6)) want = Math.min(want, Math.max(0, (left - 1.5) * 0.9)); } }
          for (const o of list) { if (o === v || o.hidden || !isSolid(o)) continue; const dx = o.x - v.x, dz = o.z - v.z, rr = 16 + (o.hl || 0); if (Math.abs(dx) > rr || Math.abs(dz) > rr) continue; const d = Math.hypot(dx, dz) - (o.hl ? o.hl - 2.3 : 0); if (d < 16 && (dx * fx + dz * fz) / (Math.hypot(dx, dz) || 1) > 0.88) want = Math.min(want, Math.max(0, (d - 7) * 1.1)); }
          const Pl = G.Player; if (Pl && !Pl.vehicle) { const dx = Pl.x - v.x, dz = Pl.z - v.z, d = Math.hypot(dx, dz); if (d < 12 && (dx * fx + dz * fz) / (d || 1) > 0.8) want = 0; }
          for (const p of G.peds) { if (p.hidden) continue; const dx = p.x - v.x, dz = p.z - v.z; if (Math.abs(dx) > 10 || Math.abs(dz) > 10) continue; const d = Math.hypot(dx, dz); if (d < 9 && (dx * fx + dz * fz) / (d || 1) > 0.9) want = Math.min(want, 0); }
          v.vf += G.clamp(want - v.vf, -16 * dt, 5 * dt);
          sg.s += v.vf * dt;
          if (sg.s >= sg.len) { const over = sg.s - sg.len; if (sg.type === 'R' || sg.type === 'W') { sg.dir *= -1; sg.s = 0; } else { if (sg.type === 'S') curve(v); else straight(v, sg.i, sg.j, sg.d); v.seg.s = over; } }
          const [x, z, h] = segPos(v.seg); v.x = x; v.z = z; v.h = h; v.y = v.wroad ? v.seg.y + 0.14 : v.serra ? G.terrain(x, z) + 0.12 : 0; v.steer = G.clamp(G.angD(v.h, h) * 4, -0.5, 0.5);
          if (v.wroad) { const sg2 = v.seg, y0 = sg2.y; segPos({ ...sg2, s: Math.min(sg2.len, sg2.s + 3), y: 0 }); const q = { ...sg2, s: Math.min(sg2.len, sg2.s + 3) }; segPos(q); sg2.y = y0; v.pitch = -Math.atan2(q.y - y0, 3); v.roll *= 0.9; }
          else if (v.serra) { const fx2 = Math.sin(h) * 2.2, fz2 = Math.cos(h) * 2.2; v.pitch = -Math.atan2(G.terrain(x + fx2, z + fz2) - G.terrain(x - fx2, z - fz2), 4.4); v.roll *= 0.9; } else { v.pitch *= 0.9; v.roll *= 0.9; }
          if (recycle && v.wroad) { if (Math.hypot(v.x - P.x, v.z - P.z) > 800) placeWorld(v, true); }
          else if (recycle && !v.serra && Math.hypot(v.x - P.x, v.z - P.z) > 340) placeTraffic(v, false);
        } else {
          if (v.loco > 0) { v.loco -= dt; physics(v, dt, v.loco > 0.8 ? 0.25 : v.vf > 1 ? -0.5 : 0, v.locS * Math.sin(v.loco * 5) * 0.9, true, false); } // just been hit: the driver fights the wheel, then brakes
          else if (Math.abs(v.vx) + Math.abs(v.vz) > 0.05 || v.air > 0 || v.spin) physics(v, dt, 0, 0, true, false);
          if (recycle && v.kind === 'car' && (v.hidden || !G.Traffic || !G.Traffic.visivel(v.x, v.y || 0, v.z))) {
            const d = Math.hypot(v.x - P.x, v.z - P.z);
            if (v.frota || v.meu || v.codigo) { /* frota.js / garagem.js keep it */ } else if (v.home) { if (d > 360 && (v.touched || v.hidden)) { v.x = v.home[0]; v.z = v.home[1]; v.h = v.home[2]; if (G.Veh.repair && (v.burnt || v.hp < v.hpMax || v.dents)) G.Veh.repair(v); settle(v); } }
            else if (v.hidden || d > 360) {
              // keep the street busy: far parked cars become new traffic or new parked cars near the player
              const nT = list.filter((o) => o.mode === 'traffic').length;
              if (nT < NTRAF) placeTraffic(v, false); else placeParked(v, false);
            }
          }
        }
        draw(v, dt);
      }
      G.CarGeo.aType.needsUpdate = true; IB.instanceMatrix.needsUpdate = IG.instanceMatrix.needsUpdate = IL.instanceMatrix.needsUpdate = IW.instanceMatrix.needsUpdate = IH.instanceMatrix.needsUpdate = true;
    },
    onTime(p) { if (G.carLightMat) G.carLightMat.color.setScalar(0.65 + p.night * 1.8); if (G.carGlowMat) G.carGlowMat.opacity = Math.max(0, p.night - 0.1) * 0.9; },
  });
})();

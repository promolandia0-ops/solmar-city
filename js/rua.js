// ============================================================================
// SOLMAR CITY — rua.js (owner: lead)
// Street furniture along every road of the island: lamp posts (light head, pool of light on
// the ground at night), wooden power poles with drooping wires in the old neighbourhoods,
// bus stops, benches, bins, hydrants. Streamed around the camera in a handful of draw calls.
// ============================================================================
(function () {
  const G = window.G, T = G.T, W = G.World, O = G.Obra, PI = Math.PI, RU = (G.Rua = {}); /* near(), refresh(), KINDS are used by fisica.js */ let sd = 31337; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  const CS = 96, tiles = new Map(), items = [], KINDS = {}, add = (k, x, y, z, h, s = 1) => { if (KINDS[k] && KINDS[k].L && (G.World.semGrama || []).some((q) => x > q[0] - 1 && x < q[1] + 1 && z > q[2] - 1 && z < q[3] + 1)) return { k, x, y, z, h, s, gone: 1 }; const key = Math.floor(x / CS) * 4096 + Math.floor(z / CS); let t = tiles.get(key); if (!t) tiles.set(key, (t = { x: (Math.floor(x / CS) + 0.5) * CS, z: (Math.floor(z / CS) + 0.5) * CS, l: [] })); const it = { k, x, y, z, h, s }; t.l.push(it); items.push(it); return it; };
  RU.wires = []; RU.items = items;
  // Fixed structures from the districts/alleys: the pole remains solid after an impact,
  // unlike breakaway street furniture. Store spatially, separately from street instances.
  const fixedTiles = new Map(); RU.fixed = [];
  RU.registerFixedLamp = (it) => {
    it.off = false;
    const key = Math.floor(it.x / CS) * 4096 + Math.floor(it.z / CS);
    let list = fixedTiles.get(key); if (!list) fixedTiles.set(key, list = []);
    list.push(it); RU.fixed.push(it);
    if (it.light) (W.luzes = W.luzes || []).push(it.light);
    return it;
  };
  RU.fixedNear = (x, z, radius) => {
    const out = []; if (!RU.fixed.length) return out;
    for (let i = Math.floor((x - radius) / CS); i <= Math.floor((x + radius) / CS); i++) for (let j = Math.floor((z - radius) / CS); j <= Math.floor((z + radius) / CS); j++) {
      const t = fixedTiles.get(i * 4096 + j);
      if (t) for (const it of t) if (!it.off && Math.abs(it.x - x) < radius && Math.abs(it.z - z) < radius) out.push(it);
    }
    return out;
  };
  RU.extinguish = (it) => {
    if (it.off) return false;
    it.off = true; if (it.light) it.light.off = true;
    if (it.onOff) it.onOff();
    RU.refresh();
    return true;
  };
  // Bounds from the meshes in geos() (base / barrel / fixture, metres).
  const bounds = { poste: [0.20, 0.20, 0, 6.44], poste2: [0.26, 0.26, 0, 9.05], madeira: [0.17, 0.17, -0.4, 8.60], lixeira: [0.26, 0.31, 0, 1.15], hidrante: [0.21, 0.16, 0, 0.71] };
  function solid(it) { const b = bounds[it.k]; if (!b || it.gone) return; it.col = G.addBox(it.x, it.z, b[0], b[1], it.h, it.y + b[3], false, it.y + b[2]); }
  function plan() {
    const ends = []; for (const r of W.roads) ends.push([r.P[0][0], r.P[0][1], r], [r.P[r.P.length - 1][0], r.P[r.P.length - 1][1], r]); const nearEnd = (x, z, d) => ends.some((e) => Math.abs(e[0] - x) < d && Math.abs(e[1] - z) < d);
    const inRoad = (x, z, r) => { if (W.culs.some((c) => Math.hypot(c.x - x, c.z - z) < c.R + 3)) return true; if (W.chao && W.chao.tipo(x, z) === 3) return true; /* car parks have their own lamps */ const q = W.roadAt(x, z, r), p = W.roadAt(x, z); return q && !q.wet && q.d < q.o.w / 2 + 0.35 || p && !p.wet && p.d < p.o.w / 2 + 0.1; }; // never on the asphalt of a crossing street
    for (const r of W.roads) { let acc = 9, side = 1, last = null, n = 0; const big = r.k === 'rod' || r.k === 'pon' || r.k === 'av', step = r.k === 'rod' ? 38 : r.k === 'pon' ? 30 : r.k === 'beco' ? 30 : 27;
      for (let i = 1; i < r.P.length; i++) { const [ax, az] = r.P[i - 1], [bx, bz] = r.P[i], L = Math.hypot(bx - ax, bz - az) || 1, dx = (bx - ax) / L, dz = (bz - az) / L; let s = 0; while (acc < L - s) { s += acc; acc = step; n++; const x = ax + dx * s, z = az + dz * s, q = W.zoneAt(x, z), kd = q ? q.kind : '', wood = !big && (kd === 'quebrada' || (kd === 'bairro' && r.k === 'rua') || r.name === 'Rua das Palmeiras' || r.name === 'Estrada da Fazenda'); if (!wood && r.k !== 'rod') side = -side; const o = side * (r.w / 2 + (r.sw > 1 ? 0.45 : 0.9)), px = x - dz * o, pz = z + dx * o; if (nearEnd(px, pz, 8.5) || inRoad(px, pz, r)) { last = null; continue; } const y = r.g[i - 1] + (r.g[i] - r.g[i - 1]) * s / L + (r.wet ? 0 : 0.18), h = Math.atan2(dz * side, -dx * side);
          const it = add(wood ? 'madeira' : big ? 'poste2' : 'poste', px, y - 0.1, pz, h); solid(it); if (wood && !it.gone) { if (last) RU.wires.push([last[0], last[1], last[2], px, y, pz, h, last[3], it]); last = [px, y, pz, it]; } else last = null;
          if (r.sw >= 2.5 && r.k !== 'pon' && n % 3 === 1) { const s2 = -side, o2 = s2 * (r.w / 2 + 0.7), qx = x - dz * o2, qz = z + dx * o2; if (!nearEnd(qx, qz, 9) && !inRoad(qx, qz, r)) { const kk = n % 6 === 1 ? 'lixeira' : 'hidrante', oo = kk === 'ponto' ? s2 * (r.w / 2 + 2.2) : o2; solid(add(kk, x - dz * oo, y - 0.02, z + dx * oo, Math.atan2(dz * s2, -dx * s2))); if (kk === 'ponto') { const X = x - dz * oo, Z = z + dx * oo; G.addBox(X, Z, 1.7, 0.25, Math.atan2(dz * s2, -dx * s2), y + 2.6, false, y - 1); } } } }
        acc -= L - s; } }
  }
  function geos() {
    const { Kit, M } = O, mk = (f) => { const k = new Kit(); f(k); const q = O.geoI(k); q.userData.solid = k; return q; }; RU.KINDS = KINDS; // local: +z looks to the street
    KINDS.poste = { g: mk((k) => { k.cyl(0, 0, 0, 0.11, 0.07, 6.4, 7, '#3d4348', 6, 0, false); k.cyl(0, 0, 0, 0.2, 0.16, 0.5, 7, '#33383c', 6); k.box(0, 6.35, 0.75, 0.09, 0.09, 1.6, '#3d4348', 6); k.box(0, 6.26, 1.5, 0.3, 0.1, 0.66, '#33383c', 6); k.box(0, 6.21, 1.5, 0.24, 0.05, 0.56, '#ffe2ae', M.neon, 0, 0, true); }), L: [0, 1.5, 6.2, 6.2], R: 170 };
    KINDS.poste2 = { g: mk((k) => { k.cyl(0, 0, 0, 0.15, 0.09, 9, 7, '#8f979c', 6, 0, false); k.cyl(0, 0, 0, 0.26, 0.22, 0.6, 7, '#7d858a', 6); k.box(0, 8.95, 1.1, 0.1, 0.1, 2.4, '#8f979c', 6); k.box(0, 8.86, 2.2, 0.36, 0.12, 0.8, '#6d757a', 6); k.box(0, 8.8, 2.2, 0.3, 0.06, 0.7, '#fff0cf', M.neon, 0, 0, true); }), L: [0, 2.2, 8.8, 9], R: 230 };
    KINDS.madeira = { g: mk((k) => { k.cyl(0, -0.4, 0, 0.17, 0.12, 9, 7, '#7d7468', 5, 0, false); k.box(0, 7.9, 0, 0.12, 0.14, 2.2, '#6b5a48', 4); k.box(0, 7.1, 0, 0.1, 0.12, 1.5, '#6b5a48', 4); for (const z of [-0.95, 0, 0.95]) k.cyl(0, 8.04, z, 0.05, 0.05, 0.16, 5, '#d9dcd6'); k.cyl(0.32, 5.9, 0, 0.26, 0.26, 0.85, 8, '#9aa1a5', 6); k.box(0, 6.05, 0.7, 0.07, 0.07, 1.4, '#8f979c', 6); k.box(0, 5.98, 1.35, 0.26, 0.1, 0.5, '#6d757a', 6); k.box(0, 5.93, 1.35, 0.2, 0.05, 0.42, '#ffdca0', M.neon, 0, 0, true); }), L: [0, 1.35, 5.9, 5.6], R: 170 };
    KINDS.ponto = { g: mk((k) => { for (const x of [-1.7, 1.7]) k.box(x, 0, -0.3, 0.1, 2.5, 0.1, '#33383c', 6); k.box(0, 2.45, 0.2, 3.9, 0.1, 1.7, '#e8a51f', 6); k.box(0, 0.3, -0.36, 3.3, 1.9, 0.04, '#a9c9d2', M.win); k.box(0, 0.45, 0, 2.6, 0.07, 0.42, '#8a5f3a', 4); for (const x of [-1, 1]) k.box(x, 0, 0, 0.08, 0.45, 0.36, '#33383c', 6); k.box(1.72, 0.5, 0.45, 0.08, 1.6, 1, '#1f6fb0', M.neon); }), R: 130 };
    KINDS.lixeira = { g: mk((k) => { k.cyl(0, 0, 0, 0.04, 0.04, 1, 5, '#33383c', 6); k.cyl(0, 0.45, 0.05, 0.19, 0.24, 0.62, 9, '#e0701f'); k.cyl(0, 1.07, 0.05, 0.26, 0.2, 0.08, 9, '#33383c'); }), R: 60 };
    KINDS.hidrante = { g: mk((k) => { k.cyl(0, 0, 0, 0.13, 0.12, 0.55, 8, '#c8281e', 6); k.cyl(0, 0.55, 0, 0.16, 0.05, 0.16, 8, '#c8281e', 6); k.box(0, 0.32, 0, 0.42, 0.12, 0.12, '#e0b84a', 6); }), R: 50 };
  }
  let lT = 0, pool = null, glow = null, wire = null, lx = 1e9, lz = 1e9; const M4 = new T.Matrix4(), Q = new T.Quaternion(), V = new T.Vector3(), S = new T.Vector3(1, 1, 1), UP = new T.Vector3(0, 1, 0), E = new T.Euler();
  function refresh(cx, cz) {
    for (const k in KINDS) KINDS[k].n = 0; let np = 0; const D = G.CFG ? G.clamp(G.CFG.dist, 0.7, 1.2) : 1;
    for (const t of tiles.values()) { if (Math.abs(t.x - cx) > 300 || Math.abs(t.z - cz) > 300) continue; for (const it of t.l) { if (it.gone) continue; const K = KINDS[it.k], d = Math.hypot(it.x - cx, it.z - cz); if (d > K.R * D) continue; const im = K.im; if (K.n < im.instanceMatrix.count) { M4.compose(V.set(it.x, it.y, it.z), Q.setFromAxisAngle(UP, it.h), S.set(1, 1, 1)); im.setMatrixAt(K.n++, M4); }
      if (K.L && d < 150 * D && np < pool.instanceMatrix.count) { const s = Math.sin(it.h), c = Math.cos(it.h), px = it.x + s * K.L[1] * 1.3, pz = it.z + c * K.L[1] * 1.3, r = K.L[3], h0 = G.smoothGround(px, pz), gx = (G.smoothGround(px + 3, pz) - G.smoothGround(px - 3, pz)) / 6, gz = (G.smoothGround(px, pz + 3) - G.smoothGround(px, pz - 3)) / 6; Q.setFromUnitVectors(UP, V.set(-gx, 1, -gz).normalize()); M4.compose(V.set(px, h0 + 0.1, pz), Q, S.set(r, 1, r)); pool.setMatrixAt(np, M4); M4.makeTranslation(it.x + s * K.L[1], it.y + K.L[2], it.z + c * K.L[1]); glow.geometry.attributes.position.setXYZ(np, it.x + s * K.L[1], it.y + K.L[2] - 0.05, it.z + c * K.L[1]); np++; } } }
    for (const k in KINDS) { const im = KINDS[k].im; im.count = KINDS[k].n; im.visible = im.count > 0; im.instanceMatrix.needsUpdate = true; } pool.count = np; pool.instanceMatrix.needsUpdate = true; glow.geometry.setDrawRange(0, np); glow.geometry.attributes.position.needsUpdate = true;
    const a = wire.geometry.attributes.position; let n = 0; for (const w of RU.wires) { if (w[7]?.gone || w[8]?.gone) continue; if (Math.abs(w[0] - cx) > 130 || Math.abs(w[2] - cz) > 130) continue; const s = Math.sin(w[6]), c = Math.cos(w[6]); for (const [o, h, sag] of [[-0.95, 8.2, 0.5], [0, 8.2, 0.55], [0.95, 8.2, 0.5], [0.5, 7.2, 0.85], [-0.5, 7.2, 0.95]]) for (let i = 0; i < 5; i++) { if (n + 2 > a.count) break; for (const t of [i / 5, (i + 1) / 5]) a.setXYZ(n++, w[0] + (w[3] - w[0]) * t + s * o, w[1] + (w[4] - w[1]) * t + h - sag * 4 * t * (1 - t), w[2] + (w[5] - w[2]) * t + c * o); } } wire.geometry.setDrawRange(0, n); a.needsUpdate = true;
  }
  RU.refresh = () => { lx = 1e9; lT = -1; }; const nr = []; RU.near = (x, z, r) => { nr.length = 0; for (let i = Math.floor((x - r) / CS); i <= Math.floor((x + r) / CS); i++) for (let j = Math.floor((z - r) / CS); j <= Math.floor((z + r) / CS); j++) { const t = tiles.get(i * 4096 + j); if (t) for (const it of t.l) if (Math.abs(it.x - x) < r && Math.abs(it.z - z) < r) nr.push(it); } return nr; };
  // the lamps closest to the camera are REAL lights (visuals.js adds them to every material); their painted pool fades out

  function lights() { const LP = G.LAMPS, c = G.camera.position, f = G.focus || c, n = G.U.night.value; const L = []; if (n > 0.1) for (const it of RU.near(f.x, f.z, 70)) { const K = KINDS[it.k]; if (!K.L || it.gone) continue; const s = Math.sin(it.h), q = Math.cos(it.h); L.push([Math.hypot(it.x - f.x, it.z - f.z), it.x + s * K.L[1], it.y + K.L[2] - 0.1, it.z + q * K.L[1], it]); } if (n > 0.1) for (const w of G.World.luzes || []) { if (w.off) continue; const d = Math.hypot(w.x - f.x, w.z - f.z); if (d < 68) L.push([d, w.x, w.y, w.z, w]); } L.sort((a, b) => a[0] - b[0]); for (const o of real) o.real = 0; real.length = 0; for (let i = 0; i < LP.length; i++) { const v = LP[i], l = L[i]; if (l) { v.x = l[1]; v.y = l[2]; v.z = l[3]; v.w = n * (1 - G.smooth(48, 68, l[0])); l[4].real = v.w > 0.05 ? 1 : 0; real.push(l[4]); } else v.w = 0; } }
  const real = [];
  G.register({ name: 'rua', label: 'Ligando os postes…', init() {
    plan(); geos(); for (const k in KINDS) KINDS[k].solid = O.solid(KINDS[k].g.userData.solid); const cnt = {}; for (const i of items) cnt[i.k] = (cnt[i.k] || 0) + 1; RU.count = cnt; const mt = O.mats.i;
    for (const k in KINDS) { const im = (KINDS[k].im = new T.InstancedMesh(KINDS[k].g, mt, Math.min(cnt[k] || 1, 160))); im.count = 0; im.frustumCulled = false; im.castShadow = true; im.receiveShadow = true; im.name = 'rua_' + k; im.userData.noCull = 1; G.scene.add(im); G.noReflect.push(im); }
    const c = G.cv(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.55)'); gr.addColorStop(0.7, 'rgba(255,255,255,.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const tx = new T.CanvasTexture(c), pg = new T.PlaneGeometry(2, 2).rotateX(-PI / 2);
    pool = new T.InstancedMesh(pg, new T.MeshBasicMaterial({ map: tx, color: '#ffc980', transparent: true, blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, toneMapped: true }), 260); pool.frustumCulled = false; pool.renderOrder = 3; pool.name = 'luzChao'; pool.userData.noCull = 1; G.scene.add(pool); G.noReflect.push(pool);
    const gg = new T.BufferGeometry(); gg.setAttribute('position', new T.BufferAttribute(new Float32Array(260 * 3), 3)); glow = new T.Points(gg, new T.PointsMaterial({ map: tx, color: '#ffd9a0', size: 2.4, transparent: true, blending: T.AdditiveBlending, depthWrite: false, sizeAttenuation: true })); glow.frustumCulled = false; glow.name = 'luzPoste'; G.scene.add(glow); G.noReflect.push(glow);
    const wg = new T.BufferGeometry(); wg.setAttribute('position', new T.BufferAttribute(new Float32Array(9000 * 3), 3)); wire = new T.LineSegments(wg, new T.LineBasicMaterial({ color: '#17181a' })); wire.frustumCulled = false; wire.name = 'fios'; G.scene.add(wire); G.noReflect.push(wire);
  }, update() { const c = G.camera.position, n = G.U.night.value; pool.visible = glow.visible = n > 0.12; pool.material.color.setRGB(1, 0.72, 0.42).multiplyScalar(0.3 * n); glow.material.opacity = 0.75 * n; { const v = G.Player && G.Player.vehicle, H = G.HLP; if (v && v.kind === 'car' && !v.cj && G.U.night.value > 0.15 && !v.burnt) { const f = Math.sin(v.h), g = Math.cos(v.h); H.x = v.x + f * 1.9; H.y = v.y + 0.75; H.z = v.z + g * 1.9; H.w = G.U.night.value; const D = G.HLD, dy = -0.07 - Math.sin(v.pitch || 0), l = Math.hypot(1, dy); D.x = f / l; D.y = dy / l; D.z = g / l; } else H.w = 0; } if ((lT -= 1) < 0) { lT = 6; lights(); } if (Math.hypot(c.x - lx, c.z - lz) > 12) { lx = c.x; lz = c.z; refresh(c.x, c.z); } } });
  void E;
})();

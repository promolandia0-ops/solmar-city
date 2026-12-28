// ============================================================================
// SOLMAR CITY — pedlife.js (owner: Agente Trânsito)
// Daily-life pedestrians around the player:
//  * bus stops (pontos de ônibus: shelter, bench, sign) on Solmar sidewalks and
//    on the island roads near towns; people waiting there (some sitting, some on
//    the phone), glancing up the road for the bus
//  * people sitting on the park benches, people by the facades on the phone or
//    smoking
//  * crowd extension for people.js: block-ring walkers on the sidewalks of the
//    new districts (pads captured from G.Dist.pad) and roadside walkers /
//    joggers on the roads near towns and Vila da Serra (modes 'pad' / 'road')
// A small pool of skinned bodies (G.People.makeChar) is bound to the nearest
// occupied spots only (≤ 80 m); far spots cost nothing.
// ============================================================================
(function () {
  const G = window.G, T = G.T;
  const PL = (G.PedLife = { pads: [], stops: [], benches: [] });

  // ---------------------------------------------------------------- capture district sidewalk pads (DS.pad) whatever the load order
  function hookDist(D) {
    if (!D || D._plHook || !D.pad) return; D._plHook = 1; const op = D.pad;
    D.pad = function (x, z, w, d, ry, top) { if (w > 40 && d > 40 && w < 140 && d < 140) PL.pads.push({ x, z, hw: w / 2, hd: d / 2, c: Math.cos(ry || 0), s: Math.sin(ry || 0), top }); return op.apply(this, arguments); };
  }
  if (G.Dist) { if (G.Dist.pad) hookDist(G.Dist); else Promise.resolve().then(() => hookDist(G.Dist)); }
  else { let _d; Object.defineProperty(G, 'Dist', { configurable: true, enumerable: true, get() { return _d; }, set(v) { _d = v; Promise.resolve().then(() => hookDist(v)); } }); }
  const padPt = (p, u, v) => [p.x + u * p.c + v * p.s, p.z - u * p.s + v * p.c];

  // ---------------------------------------------------------------- crowd modes for people.js ('pad', 'road')
  let roadWalkers = 0; const ROAD_MAX = 12;
  const settleG = new Map(); // same samples in 80 m cells
  const settle = []; // road samples near settlements: {r, s, x, z}
  function buildSettle() {
    const TR = G.Traffic; if (!TR || !TR.roads) return;
    const Z = ((G.World && G.World.zones) || []).filter((q) => q.kind !== 'airport' && q.kind !== 'military');
    for (const r of TR.roads) {
      if (r.name === 'Rodovia das Ilhas') continue; // nobody walks on the bridge road
      for (let s = 10; s < r.len - 10; s += 25) {
        const [x, z] = TR.wAt(r, s);
        const near = Z.some((q) => x > q.x0 - 220 && x < q.x1 + 220 && z > q.z0 - 220 && z < q.z1 + 220) || (r.serra && s > r.len - 420);
        if (near) { settle.push({ r, s, x, z }); const k = Math.floor(x / 80) * 4096 + Math.floor(z / 80); let l = settleG.get(k); if (!l) settleG.set(k, (l = [])); l.push(settle[settle.length - 1]); }
      }
    }
  }
  PL.place = (p, cx, cz, rMin, rMax, avoidView) => {
    // 1) district sidewalks (block rings)
    const cand = [];
    for (const pd of PL.pads) { const d = Math.hypot(pd.x - cx, pd.z - cz); if (d < rMax + pd.hw && d > rMin - pd.hw) cand.push(pd); }
    if (cand.length > 3 && Math.random() < 0.6) {
      for (let k = 0; k < 6; k++) {
        const pd = cand[(Math.random() * cand.length) | 0], off = 1.6 + Math.random() * 2.2, side = (Math.random() * 4) | 0, t = Math.random() * 2 - 1;
        const u = side === 0 ? (pd.hw - off) : side === 2 ? -(pd.hw - off) : t * (pd.hw - off), v = side === 1 ? (pd.hd - off) : side === 3 ? -(pd.hd - off) : t * (pd.hd - off);
        const [x, z] = padPt(pd, u, v), d = Math.hypot(x - cx, z - cz); if (d < rMin || d > rMax) continue;
        if (avoidView && d < 70 && PL.inView(x, z)) continue;
        p.mode = 'pad'; p.pad = pd; p.off = off; p.dir = Math.random() < 0.5 ? 1 : -1; p.x = x; p.z = z;
        p.pk = u >= 0 ? (v >= 0 ? 1 : 0) : (v >= 0 ? 2 : 3);
        p.sp = p.c && Math.random() < 0.06 ? 2.8 + Math.random() * 0.5 : 0.9 + Math.random() * 0.7; PL.next(p); p.h = Math.atan2(p.tx - p.x, p.tz - p.z); return true;
      }
    }
    // 2) roadside walkers / joggers near towns and Vila da Serra
    if (!settle.length) return false;
    if ((G.clock || 0) - (PL._cnt || -9) > 2) { PL._cnt = G.clock || 0; const D = G.peopleDebug; roadWalkers = D ? D.crowd.agents.filter((q) => q.mode === 'road').length + D.peds.filter((q) => q.mode === 'road').length : 0; }
    if (roadWalkers >= ROAD_MAX) return false;
    const TR = G.Traffic, near = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = settleG.get((Math.floor(cx / 80) + a) * 4096 + Math.floor(cz / 80) + b); if (l) near.push(...l); }
    if (!near.length) return false;
    for (let k = 0; k < 10; k++) {
      const q = near[(Math.random() * near.length) | 0], d = Math.hypot(q.x - cx, q.z - cz); if (d < rMin || d > Math.min(rMax, 160)) continue;
      const side = Math.random() < 0.5 ? 1 : -1, roff = side * (TR.roadW(q.r) / 2 + 1.4 + Math.random() * 0.8), [x, z, , dx, dz] = TR.wAt(q.r, q.s), l = Math.hypot(dx, dz) || 1;
      const px = x - (dz / l) * roff, pz = z + (dx / l) * roff; if (avoidView && d < 70 && PL.inView(px, pz)) continue;
      p.mode = 'road'; p.road = q.r; p.rs = q.s; p.rdir = Math.random() < 0.5 ? 1 : -1; p.roff = roff; p.x = px; p.z = pz; roadWalkers++;
      p.sp = Math.random() < 0.3 ? 2.7 + Math.random() * 0.5 : 1.0 + Math.random() * 0.5;
      PL.next(p); p.h = Math.atan2(p.tx - p.x, p.tz - p.z); return true;
    }
    return false;
  };
  PL.next = (p) => {
    if (p.mode === 'pad') {
      const pd = p.pad; p.pk = (p.pk + (p.dir > 0 ? 1 : 3)) % 4; const a = pd.hw - p.off, b = pd.hd - p.off;
      const [u, v] = [[a, -b], [a, b], [-a, b], [-a, -b]][p.pk]; const [x, z] = padPt(pd, u, v); p.tx = x; p.tz = z; p.crossing = false; return;
    }
    if (p.mode === 'road') {
      const TR = G.Traffic, r = p.road; p.rs += p.rdir * (12 + Math.random() * 14);
      if (p.rs < 5 || p.rs > r.len - 5) { p.rdir = -p.rdir; p.rs = G.clamp(p.rs, 5, r.len - 5); }
      const [x, z, , dx, dz] = TR.wAt(r, p.rs), l = Math.hypot(dx, dz) || 1; p.tx = x - (dz / l) * p.roff; p.tz = z + (dx / l) * p.roff;
    }
  };
  PL.release = (p) => { if (p.mode === 'road') roadWalkers = Math.max(0, roadWalkers - 1); };

  // ---------------------------------------------------------------- bus stops (1 draw call) + bench list
  PL.pontos = () => { buildStops(); buildSpots(); };
  function buildStops() {
    const parts = [], box = (w, h, d, x, y, z, c) => { const g = new T.BoxGeometry(w, h, d); g.translate(x, y, z); parts.push(G.colorize(g, c)); };
    // local frame: +z = road side; shelter 3.8 m wide
    for (const sx of [-1.7, 1.7]) box(0.08, 2.5, 0.08, sx, 1.25, -0.55, '#9aa1a8');
    box(3.8, 0.08, 1.7, 0, 2.52, -0.1, '#d8dde2'); box(3.6, 1.7, 0.04, 0, 1.25, -0.65, '#a9c4d6');      // roof + back glass
    box(2.6, 0.06, 0.42, 0, 0.48, -0.38, '#6e7378'); for (const sx of [-1.1, 1.1]) box(0.06, 0.45, 0.3, sx, 0.24, -0.4, '#55595d'); // bench
    box(0.07, 3.0, 0.07, 2.05, 1.5, 0.3, '#5c6166'); box(0.62, 0.62, 0.05, 2.05, 2.75, 0.3, '#1b5fa8'); box(0.5, 0.18, 0.06, 2.05, 2.75, 0.33, '#ffffff'); // "ponto" sign
    box(0.9, 1.4, 0.06, -1.25, 1.25, -0.6, '#f2c230'); // ad panel
    const geo = G.merge(parts), M = new T.Matrix4(), list = PL.stops;
    const TR = G.Traffic; let acc = 0, last = null;
    for (const q of settle) {
      if (last !== q.r) { last = q.r; acc = 0; } acc += 25; if (acc < 350 || q.r.type === 'dirt') continue; acc = 0;
      // the first free piece of pavement near here, on either side: off every street, level, clear of gates, poles and walls
      const CI = G.Cidade, livre = (d, sd) => { const [x, z, , dx, dz] = TR.wAt(q.r, q.s + d), l = Math.hypot(dx, dz) || 1, off = TR.roadW(q.r) / 2 + 1.9, nx = -dz / l * sd, nz = dx / l * sd, px = x + nx * off, pz = z + nz * off, ry = Math.atan2(-nx, -nz), c = Math.cos(ry), k = Math.sin(ry), y = G.ground(px, pz); let lo = 1e9, hi = -1e9;
        for (const u of [-1.8, -0.9, 0, 0.9, 1.8, 2.1]) for (const v of [-0.65, 0, 0.75]) { const X = px + u * c + v * k, Z = pz - u * k + v * c, r = G.roadAt(X, Z); if (!r || r.wet || r.o.k === 'pon' || r.d < r.o.w / 2 + 0.2) return null; const g = G.ground(X, Z); lo = Math.min(lo, g); hi = Math.max(hi, g); if (CI && CI.naPorta && CI.naPorta(X, Z, 0.4)) return null; const o = { x: X, z: Z }; if (G.pushOut(o, 0.3, g + 0.35)) return null; }
        return hi - lo > 0.24 ? null : { x: px, z: pz, ry, y: (lo + hi) / 2, road: true }; };
      let st = null; for (let d = 0; d <= 80 && !st; d += 5) for (const sd of [1, -1]) if ((st = livre(d, sd) || (d && livre(-d, sd)))) break;
      if (st && !list.some((o) => Math.hypot(o.x - st.x, o.z - st.z) < 90)) list.push(st);
    }
    const im = new T.InstancedMesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 }), Math.max(1, list.length));
    list.forEach((s, n) => { M.makeRotationY(s.ry).setPosition(s.x, s.y, s.z); im.setMatrixAt(n, M);
      const c = Math.cos(s.ry), sn = Math.sin(s.ry), cx = (u, v, hw, hd, h) => G.addBox(s.x + u * c + v * sn, s.z - u * sn + v * c, hw, hd, s.ry, s.y + h, false, s.y - 0.1); cx(0, -0.65, 1.85, 0.07, 2.5); cx(0, -0.4, 1.3, 0.2, 0.51); cx(2.05, 0.3, 0.06, 0.06, 3); });
    im.count = list.length; im.castShadow = true; im.receiveShadow = true; G.scene.add(im); (G.noReflect = G.noReflect || []).push(im);
    if (G.parkSet) for (const key of G.parkSet) { if (G.pitch === key) continue; const [i, j] = key.split(',').map(Number), [bx, bz] = G.blockCenter(i, j); for (const k of [-1, 1]) PL.benches.push({ x: bx + k * 20, z: bz - 37.5, h: 0 }, { x: bx + k * 20, z: bz + 37.5, h: Math.PI }); }
  }

  // ---------------------------------------------------------------- spots → roles for a small pool of skinned bodies
  const spots = [];
  function buildSpots() {
    for (const s of PL.stops) { const c = Math.cos(s.ry), sn = Math.sin(s.ry); for (let k = 0; k < 3; k++) { const lx = -1.2 + k * 1.2 + (Math.random() - 0.5) * 0.3, lz = k === 1 ? -0.3 : 0.2, sit = k === 1 && Math.random() < 0.6;
      spots.push({ type: sit ? 'bussit' : 'bus', x: s.x + lx * c + lz * sn, z: s.z - lx * sn + lz * c, y: s.y, h: s.ry + (sit ? 0 : (k ? 1 : -1) * (0.7 + Math.random() * 0.5)), seatY: s.y + 0.51, p: 0.7 }); } }
    for (const b of PL.benches) for (const dx of [-0.45, 0.45]) spots.push({ type: 'bench', x: b.x + dx, z: b.z + (b.h ? -0.08 : 0.08), y: G.CURB, h: b.h, seatY: G.CURB + 0.49, p: 0.5 });
    for (let i = 0; i < G.NX - 1; i++) for (let j = 0; j < G.NZ - 1; j++) {
      if ((i * 3 + j * 11) % 3 || (G.parkSet && G.parkSet.has(i + ',' + j))) continue;
      const [bx, bz] = G.blockCenter(i, j), t = ((i * 7 + j * 5) % 7 - 3) * 8, side = (i * 3 + j) % 4;
      const [x, z, h] = side === 0 ? [bx + t, bz - 36.7, Math.PI] : side === 1 ? [bx + 36.7, bz + t, Math.PI / 2] : side === 2 ? [bx + t, bz + 36.7, 0] : [bx - 36.7, bz + t, -Math.PI / 2];
      spots.push({ type: 'wall', x, z, y: G.CURB, h, p: 0.6 });
    }
    for (const s of spots) { s.roll = -1; s.on = false; s.phone = Math.random() < (s.type === 'wall' ? 0.7 : 0.35); s.smoke = s.type === 'wall' && !s.phone; }
  }
  const pool = []; const NPOOL = 6; let PP = null;
  const _v1 = new T.Vector3(), _v2 = new T.Vector3(), _q1 = new T.Quaternion(), _q2 = new T.Quaternion(), _q3 = new T.Quaternion(), _qi = new T.Quaternion();
  function aimBone(b, c, dir, w = 1) {
    if (!b || !c || w <= 0.001) return;
    b.getWorldPosition(_v1); c.getWorldPosition(_v2); _v2.sub(_v1); if (_v2.lengthSq() < 1e-10) return;
    _v2.normalize(); _q1.setFromUnitVectors(_v2, dir); if (w < 1) _q1.slerp(_qi.identity(), 1 - w);
    b.getWorldQuaternion(_q3); _q3.premultiply(_q1); b.parent.getWorldQuaternion(_q2); b.quaternion.copy(_q2.invert().multiply(_q3)); b.updateMatrixWorld(true);
  }
  const _bd = new T.Vector3();
  function bodyDir(h, lx, ly, lz) { const c = Math.cos(h), s = Math.sin(h); return _bd.set(lx * c + lz * s, ly, -lx * s + lz * c).normalize(); }
  const hipY = { man: 0.95, woman: 0.95 };
  function hit(vx, vz) { if (this.fall || this.mode === 'off') return; PP.startFall(this, vx, vz); this.flee = 4; }
  function buildPool() {
    PP = G.People; if (!PP) return;
    const phoneGeo = new T.BoxGeometry(0.075, 0.15, 0.012), phoneMat = new T.MeshStandardMaterial({ color: 0x111316, roughness: 0.3, metalness: 0.6 });
    const cigGeo = new T.CylinderGeometry(0.005, 0.005, 0.08, 4); cigGeo.rotateX(Math.PI / 2); const cigMat = new T.MeshBasicMaterial({ color: 0xf2efe6 });
    for (let i = 0; i < NPOOL; i++) {
      const kind = i % 2 ? 'woman' : 'man', c = PP.makeChar(kind, i * 5 + 3, { clean: i % 3 === 0 }); c.root.visible = false; c.mix.update(0.01);
      const bm = PP.boneMap(c.model);
      const phone = new T.Mesh(phoneGeo, phoneMat); phone.position.set(0.02, 0.09, 0.03); phone.visible = false; if (bm.RightHand) bm.RightHand.add(phone);
      const cig = new T.Mesh(cigGeo, cigMat); cig.position.set(0, 0.08, 0.04); cig.visible = false; if (bm.RightHand) bm.RightHand.add(cig);
      const o = { c, bm, phone, cig, kind, x: 1e6, y: 0, z: 1e6, h: 0, mode: 'off', spot: null, hit, hidden: true, sc: 0.98, pedlife: true };
      pool.push(o); G.peds.push(o);
    }
    for (const kind of ['man', 'woman']) { const o = pool.find((p) => p.kind === kind); if (!o || !o.bm.Hips) continue; o.c.root.position.set(0, 0, 0); o.c.root.scale.setScalar(1); o.c.root.updateMatrixWorld(true); o.bm.Hips.getWorldPosition(_v1); hipY[kind] = _v1.y; }
  }
  function bind(o, s) {
    o.spot = s; s.body = o; o.mode = 'life'; o.hidden = false; o.fall = null; o.x = s.x; o.z = s.z; o.h = s.h; o.t = Math.random() * 10;
    const c = o.c; PP.dress(c, G.Bodies.pick(o.kind, (Math.random() * 97) | 0));
    c.root.scale.setScalar(o.sc); c.root.rotation.x = 0; c.w = { idle: 1 }; for (const n in c.A) c.A[n].setEffectiveWeight(n === 'idle' ? 1 : 0); c.acc = 1; c.root.visible = true;
    o.phone.visible = s.phone; o.cig.visible = !!s.smoke;
  }
  function unbind(o) { if (o.spot) o.spot.body = null; o.spot = null; o.mode = 'off'; o.hidden = true; o.x = o.z = 1e6; o.fall = null; o.c.root.visible = false; o.c.root.rotation.x = 0; }
  const frustum = new T.Frustum(), pm = new T.Matrix4(), sph = new T.Sphere(new T.Vector3(), 1.3);
  PL.inView = (x, z) => { sph.center.set(x, 1, z); return frustum.intersectsSphere(sph); };
  let frame = 0, scanT = 0;
  function update(dt) {
    frame++; const cam = G.camera; if (cam) { pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(pm); }
    const P = G.Player; if (!P || !pool.length) return;
    const cx = P.vehicle ? P.vehicle.x : P.x, cz = P.vehicle ? P.vehicle.z : P.z, R = 80;
    scanT -= dt;
    if (scanT < 0) {
      scanT = 0.5;
      for (const o of pool) if (o.mode !== 'off' && !o.fall && Math.hypot(o.x - cx, o.z - cz) > R + 15) unbind(o);
      const near = [];
      for (const s of spots) {
        if (Math.abs(s.x - cx) > R + 30 || Math.abs(s.z - cz) > R + 30) { s.roll = -1; continue; }
        const d = Math.hypot(s.x - cx, s.z - cz); if (d > R + 30) { s.roll = -1; continue; }
        if (s.roll < 0) { s.on = Math.random() < s.p; s.roll = 1; } // occupancy decided once when the spot comes in range
        if (s.on && !s.body && d < R && (d > 40 || !PL.inView(s.x, s.z))) near.push([d, s]);
      }
      near.sort((a, b) => a[0] - b[0]);
      for (const [, s] of near) { const o = pool.find((q) => q.mode === 'off'); if (!o) break; bind(o, s); }
    }
    for (let n = 0; n < pool.length; n++) {
      const o = pool[n]; if (o.mode === 'off') continue; const c = o.c, s = o.spot;
      if (o.fall) { PP.updateFall(o, c, dt); c.root.position.set(o.x, o.y, o.z); c.mix.update(dt); if (o.fall && o.fall.t > 6) { s.on = false; unbind(o); } continue; }
      o.t += dt;
      const sit = s.type === 'bench' || s.type === 'bussit';
      const th = s.type === 'bus' ? s.h + Math.sin(o.t * 0.25 + n) * 0.8 : s.h;
      o.h += G.angD(o.h, th) * Math.min(1, dt * 1.5);
      o.y = sit ? s.seatY : G.ground(o.x, o.z);
      const d = Math.hypot(o.x - cx, o.z - cz);
      sph.center.set(o.x, o.y + 0.9, o.z); const vis = frustum.intersectsSphere(sph); c.root.visible = vis; c.acc += dt;
      if (!vis) continue;
      const every = d < 25 ? 1 : d < 50 ? 2 : 3; if ((frame + n) % every !== 0 && c.acc < 0.3) continue;
      const adt = c.acc; c.acc = 0;
      PP.playPose(c, s.type === 'wall' && s.phone && Math.sin(o.t * 0.3 + n) > 0.75 ? 'agree' : 'idle', adt, 1);
      c.root.position.set(o.x, sit ? s.seatY + 0.43 - hipY[o.kind] * o.sc + 0.03 : o.y, o.z); c.root.rotation.y = o.h; c.mix.update(adt);
      c.root.updateMatrixWorld(true);
      const bm = o.bm, h = o.h;
      if (sit) for (const sd of [1, -1]) {
        const L = sd > 0 ? 'Left' : 'Right';
        aimBone(bm[L + 'UpLeg'], bm[L + 'Leg'], bodyDir(h, 0.14 * sd, -0.12, 1)); aimBone(bm[L + 'Leg'], bm[L + 'Foot'], bodyDir(h, 0.06 * sd, -1, 0.18)); aimBone(bm[L + 'Foot'], bm[L + 'ToeBase'], bodyDir(h, 0.05 * sd, -0.3, 1));
        if (!s.phone || sd > 0) { aimBone(bm[L + 'Arm'], bm[L + 'ForeArm'], bodyDir(h, 0.12 * sd, -0.85, 0.45)); aimBone(bm[L + 'ForeArm'], bm[L + 'Hand'], bodyDir(h, 0.05 * sd, -0.4, 0.95)); }
      }
      if (s.phone) { // phone at the ear, or reading the screen with both hands
        if (Math.sin(o.t * 0.11 + n * 1.7) > -0.2) { aimBone(bm.RightArm, bm.RightForeArm, bodyDir(h, -0.35, -0.6, 0.35)); aimBone(bm.RightForeArm, bm.RightHand, bodyDir(h, 0.25, 0.95, 0.05)); }
        else { aimBone(bm.RightArm, bm.RightForeArm, bodyDir(h, -0.15, -0.95, 0.15)); aimBone(bm.RightForeArm, bm.RightHand, bodyDir(h, 0.25, 0.35, 0.9)); aimBone(bm.LeftArm, bm.LeftForeArm, bodyDir(h, 0.15, -0.95, 0.15)); aimBone(bm.LeftForeArm, bm.LeftHand, bodyDir(h, -0.25, 0.35, 0.9)); }
      } else if (s.smoke) { const puff = (o.t % 7) < 1.6; aimBone(bm.RightArm, bm.RightForeArm, bodyDir(h, -0.2, puff ? -0.65 : -0.9, 0.3)); aimBone(bm.RightForeArm, bm.RightHand, bodyDir(h, puff ? 0.15 : -0.05, puff ? 0.85 : 0.2, puff ? 0.45 : 0.95)); }
    }
  }

  G.register({
    name: 'pedlife', label: 'Gente no ponto de ônibus…',
    async init() { buildSettle(); buildPool(); }, /* shelters: PL.pontos(), after the gates exist (solido2.js) */
    update(dt) { try { update(dt); } catch (e) { if (!PL._err) { PL._err = 1; console.error('[pedlife]', e); } } },
  });
})();

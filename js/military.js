// ============================================================================
// SOLMAR CITY — military.js (owner: Agente Força)
// 5-star response of the Exército, on top of police.js (PM / Civil / PRF / GTS / soldiers):
//  * up to 2 battle tanks: chase along the street grid, can pivot, crush and shove cars,
//    the player's car (and the player) cannot push them; the turret tracks slowly,
//    the cannon fires a real shell (projectile, lead, gravity) → G.Combat.explode.
//    1000 HP: bullets barely scratch (×0.3), explosions hurt (×3). Destroyed → triple
//    explosion, the turret is blown off, the hull burns for a while.
//  * up to 2 military helicopters (UH-60 style, camo, "EXÉRCITO"): circle the player
//    above the roofs, the door gunner fires M60 bursts, rocket pods fire pairs of
//    rockets with smoke trails. 650 HP; when destroyed they spin down and crash.
//  * 4 stars: one police helicopter (same airframe, dark blue, gunner only). In the air the
//    player gets guided missiles: they lock, warn, turn 1 rad/s and can be shaken off.
//  * spawn off-screen, despawn off-screen when the wanted level drops below 5.
// Hit tests: entries in G.Combat.extraTargets with r/hh (capsule size) — see the tiny
// patch in combat.js trace(). Test: ?miltest=tank|heli|both (puts them next to the player).
// ============================================================================
(function () {
  const G = window.G, T = G.T;
  const QS = new URLSearchParams(location.search), MTEST = QS.get('miltest');
  const MAXT = 2, MAXH = 2;
  const tanks = [], helis = [], shots = [];
  const V3 = () => new T.Vector3();
  const _a = V3(), _b = V3(), _c = V3(), _d = V3(), UP = new T.Vector3(0, 1, 0);
  let polMat = null, camoMat = null, darkMat = null, discMat = null, shellMat = null, TG = null, HG = null;
  let warm = 0, warmG = null;
  let polT = 6, spawnT = 5, hSpawnT = 9, frustum = new T.Frustum(), _pm = new T.Matrix4();
  const wanted = () => (G.wantedLevel ? G.wantedLevel() : G.wanted || 0);

  // ------------------------------------------------------------------ materials
  function camoTex() {
    const S = 256, c = G.cv(S, S), g = c.getContext('2d');
    g.fillStyle = '#6b7148'; g.fillRect(0, 0, S, S);
    let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (const col of ['#4f5634', '#3a3f27', '#7d7a55', '#2c2c22']) { g.fillStyle = col; for (let i = 0; i < 22; i++) { const x = r() * S, y = r() * S, w = 14 + r() * 34; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.beginPath(); g.ellipse(x + ox, y + oy, w, w * (0.45 + r() * 0.5), r() * 3, 0, 7); g.fill(); } } }
    const im = g.getImageData(0, 0, S, S), d = im.data; for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 14; d[i] += n; d[i + 1] += n; d[i + 2] += n; } g.putImageData(im, 0, 0);
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t;
  }
  function discTex() { // blurred rotor blades
    const S = 256, c = G.cv(S, S), g = c.getContext('2d'), h = S / 2;
    for (let b = 0; b < 4; b++) { const a0 = (b / 4) * Math.PI * 2; for (let k = 0; k < 14; k++) { const a = a0 - k * 0.035; g.strokeStyle = `rgba(20,20,20,${0.55 * (1 - k / 14)})`; g.lineWidth = 7; g.beginPath(); g.moveTo(h, h); g.lineTo(h + Math.cos(a) * h, h + Math.sin(a) * h); g.stroke(); } }
    const gr = g.createRadialGradient(h, h, 0, h, h, h); gr.addColorStop(0, 'rgba(30,30,30,.25)'); gr.addColorStop(0.9, 'rgba(30,30,30,.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S);
    return new T.CanvasTexture(c);
  }
  // box-projected UVs in metres (camo density independent of the primitive)
  function boxUV(geo, k = 0.22) {
    geo = geo.index ? geo.toNonIndexed() : geo; geo.computeVertexNormals();
    const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); let u, v; if (ax >= ay && ax >= az) { u = p.getZ(i); v = p.getY(i); } else if (ay >= az) { u = p.getX(i); v = p.getZ(i); } else { u = p.getX(i); v = p.getY(i); } uv[i * 2] = u * k; uv[i * 2 + 1] = v * k; }
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); return geo;
  }
  function col(geo, c) { geo = geo.index ? geo.toNonIndexed() : geo; return G.colorize(geo, c); }
  const mergeAll = (L) => T.BufferGeometryUtils.mergeBufferGeometries(L.map((g) => { g = boxUV(g); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); return g; }), false);
  const box = (w, h, d, x, y, z, c, rx = 0, ry = 0) => { const g = new T.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); g.translate(x, y, z); return col(g, c); };
  const cylZ = (r, len, x, y, z, c, seg = 12, r2 = r) => { const g = new T.CylinderGeometry(r2, r, len, seg); g.rotateX(Math.PI / 2); g.translate(x, y, z); return col(g, c); };
  const cylX = (r, len, x, y, z, c, seg = 12) => { const g = new T.CylinderGeometry(r, r, len, seg); g.rotateZ(Math.PI / 2); g.translate(x, y, z); return col(g, c); };
  const ext = (pts, depth, c) => { const s = new T.Shape(); s.moveTo(...pts[0]); pts.slice(1).forEach((p) => s.lineTo(...p)); const g = new T.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 }); g.translate(0, 0, -depth / 2); g.rotateY(-Math.PI / 2); return col(g, c); };

  // ------------------------------------------------------------------ tank geometry (front +z, origin on the ground)
  function buildTankGeo() {
    const W = '#ffffff', TR = '#3a3a33', DK = '#555a44';
    const hull = [
      ext([[-3.45, 0.55], [3.2, 0.55], [3.65, 1.05], [3.15, 1.55], [-3.3, 1.55], [-3.55, 1.15]], 2.5, W),
      box(3.5, 0.12, 6.5, 0, 1.52, -0.05, W),                                     // fenders / deck
      box(0.1, 0.5, 6.4, 1.8, 1.2, 0, W), box(0.1, 0.5, 6.4, -1.8, 1.2, 0, W),    // side skirts
      box(1.6, 0.35, 1.4, 0, 1.68, -2.6, DK), box(1.4, 0.06, 1.2, 0, 1.87, -2.6, '#2a2a24'), // engine deck grille
      box(0.35, 0.22, 0.12, 1.25, 1.35, 3.25, '#e8e2b0'), box(0.35, 0.22, 0.12, -1.25, 1.35, 3.25, '#e8e2b0'), // headlights
      box(0.5, 0.5, 0.6, 1.4, 1.75, -3.1, DK), box(0.5, 0.5, 0.6, -1.4, 1.75, -3.1, DK), // jerrycans/boxes
    ];
    for (const s of [1, -1]) {
      hull.push(box(0.62, 0.95, 7.0, s * 1.5, 0.52, 0, TR));                      // track band
      for (let i = 0; i < 6; i++) hull.push(cylX(0.38, 0.66, s * 1.5, 0.42, -2.6 + i * 1.04, '#2e2e28', 14));
      hull.push(cylX(0.36, 0.66, s * 1.5, 0.85, 3.25, '#2e2e28', 12), cylX(0.36, 0.66, s * 1.5, 0.85, -3.35, '#2e2e28', 12));
    }
    const tur = [
      ext([[-1.7, 0], [1.4, 0], [2.05, 0.22], [1.6, 0.78], [-1.6, 0.8], [-2.1, 0.45]], 2.45, W), // turret shell (pivot at y 0)
      box(2.0, 0.12, 1.2, 0, 0.82, -0.6, W),
      cylZ(0.42, 0.25, 0.55, 0.92, -0.4, W, 14).rotateX(Math.PI / 2).translate(0, 0, 0), // cupola (vertical)
      box(0.9, 0.7, 1.1, 0, 0.45, -2.2, DK),                                     // bustle rack
      cylZ(0.03, 1.6, -0.9, 1.6, -1.6, '#222', 5).rotateX(Math.PI / 2),         // antenna (fixed below)
      box(0.32, 0.18, 0.55, 0.55, 1.12, -0.1, '#2a2a26'),                         // roof MG
      cylZ(0.035, 0.8, 0.55, 1.16, 0.4, '#1d1d1d', 6),
      box(0.5, 0.35, 0.35, -0.95, 0.65, 1.2, '#2a2d24'),                         // sight
    ];
    // the two vertical cylinders above were rotated around the origin: rebuild them properly
    tur[2] = (() => { const g = new T.CylinderGeometry(0.42, 0.46, 0.28, 14); g.translate(0.55, 0.94, -0.4); return col(g, W); })();
    tur[4] = (() => { const g = new T.CylinderGeometry(0.015, 0.025, 2.2, 5); g.translate(-0.9, 1.9, -1.6); return col(g, '#222'); })();
    const bar = [
      box(0.9, 0.55, 0.6, 0, 0, 0.25, W),                                         // mantlet (pivot at trunnion)
      cylZ(0.13, 5.0, 0, 0, 2.9, '#5b6045', 12, 0.15),
      cylZ(0.2, 1.1, 0, 0, 3.0, '#4b5034', 12),                                   // fume extractor
      cylZ(0.17, 0.45, 0, 0, 5.35, '#3a3d2c', 10),                                // muzzle
    ];
    return { hull: mergeAll(hull), tur: mergeAll(tur), bar: mergeAll(bar) };
  }
  // ------------------------------------------------------------------ helicopter geometry (front +z)
  function buildHeliGeo() {
    const W = '#ffffff', GL = '#141c24', BK = '#1c1d1a';
    const zs = [-3.6, -3.0, -2.0, -1.0, 0, 1.0, 2.0, 2.8, 3.4, 3.8, 4.1];
    const rr = (z) => (z > 2.0 ? 1.15 * Math.sqrt(Math.max(0.02, 1 - Math.pow((z - 2.0) / 2.15, 2))) : z > -2.2 ? 1.15 : 0.55 + 0.6 * ((z + 3.6) / 1.4));
    const prof = [new T.Vector2(0.001, -3.62)]; zs.forEach((z) => prof.push(new T.Vector2(Math.max(0.01, rr(z)), z))); prof.push(new T.Vector2(0.001, 4.15));
    const body = new T.LatheGeometry(prof, 14); body.rotateX(Math.PI / 2);
    { const p = body.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x * 1.02, y * (y > 0 ? 1.12 : 0.82) + 0.1, z); } }
    let bodyC = col(body, W);
    { const c = bodyC.attributes.color, p = bodyC.attributes.position; for (let i = 0; i < c.count; i++) { const y = p.getY(i), z = p.getZ(i), x = p.getX(i); if (z > 2.3 && y > -0.2) c.setXYZ(i, 0.03, 0.05, 0.07); else if (z < 1.6 && z > -1.4 && y > -0.5 && y < 0.85 && Math.abs(x) > 0.6) c.setXYZ(i, 0.04, 0.04, 0.035); } } // cockpit glass + open cabin doors
    const P = [bodyC,
      box(1.5, 0.6, 3.2, 0, 1.45, -0.2, W),                                       // engine cowling
      cylZ(0.5, 6.6, 0, 0.75, -6.7, W, 10, 0.24),                                 // tail boom (tapered)
      ext([[-9.6, 0.6], [-10.3, 3.0], [-10.9, 3.0], [-10.6, 0.3], [-9.9, 0.2]], 0.16, W), // fin
      box(3.2, 0.07, 0.75, 0, 0.75, -9.4, W),                                     // stabilator
      cylZ(0.11, 0.5, 0, 2.0, 0, '#222', 8).rotateX(Math.PI / 2),                 // mast (vertical, rebuilt below)
      box(3.6, 0.1, 0.7, 0, -0.1, 0.3, W),                                        // stub wings
      cylZ(0.24, 1.7, 1.9, -0.45, 0.5, '#2b2d25', 10), cylZ(0.24, 1.7, -1.9, -0.45, 0.5, '#2b2d25', 10), // rocket pods
      box(0.06, 0.7, 2.4, 1.16, 0.2, -0.1, BK), box(0.06, 0.7, 2.4, -1.16, 0.2, -0.1, BK), // door openings
      cylX(0.22, 0.18, 1.0, -1.25, 2.4, '#111', 10), cylX(0.22, 0.18, -1.0, -1.25, 2.4, '#111', 10), cylX(0.18, 0.15, 0, -0.5, -9.0, '#111', 8), // wheels
      box(0.06, 0.6, 0.06, 1.0, -0.95, 2.4, '#222'), box(0.06, 0.6, 0.06, -1.0, -0.95, 2.4, '#222'),
      // door gunner (left door = local +x) with M60
      box(0.36, 0.5, 0.28, 0.85, 0.15, 0.4, '#4a5236'), (() => { const g = new T.SphereGeometry(0.15, 8, 6); g.translate(0.85, 0.58, 0.42); return col(g, '#3e4530'); })(),
      box(0.07, 0.07, 1.0, 1.25, 0.25, 0.55, '#151515', 0, 1.25),
    ];
    P[5] = (() => { const g = new T.CylinderGeometry(0.11, 0.14, 0.7, 8); g.translate(0, 2.05, -0.2); return col(g, '#222'); })();
    const hub = (() => { const g = new T.CylinderGeometry(0.35, 0.35, 0.2, 10); g.translate(0, 2.42, -0.2); return col(g, '#1f1f1f'); })();
    P.push(hub);
    // EXÉRCITO lettering is in the camo-free stripe: a light band on the boom
    P.push(box(0.02, 0.32, 1.8, 0.52, 0.75, -5.2, '#d8d4b8'), box(0.02, 0.32, 1.8, -0.52, 0.75, -5.2, '#d8d4b8'));
    return mergeAll(P);
  }
  const lets = {};
  function letteringMesh(txt = 'EXÉRCITO') { if (lets[txt]) return new T.Mesh(lets[txt].geometry, lets[txt].material); return (lets[txt] = letteringNew(txt)); }
  function letteringNew(txt) { // on both sides of the tail boom
    const c = G.cv(256, 48), g = c.getContext('2d'); g.fillStyle = '#d8d4b8'; g.fillRect(0, 0, 256, 48); g.fillStyle = '#1e2215'; g.font = 'bold 34px Anton, "Arial Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 128, 26);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding;
    const a = new T.PlaneGeometry(1.75, 0.3); a.rotateY(Math.PI / 2); a.translate(0.535, 0.75, -5.2);
    const b = new T.PlaneGeometry(1.75, 0.3); b.rotateY(-Math.PI / 2); b.translate(-0.535, 0.75, -5.2);
    return new T.Mesh(T.BufferGeometryUtils.mergeBufferGeometries([a, b]), new T.MeshStandardMaterial({ map: t, roughness: 0.7 }));
  }

  // ------------------------------------------------------------------ shared helpers
  const P_ = () => G.Player, tgtObj = () => { const P = P_(); return P.vehicle || P; };
  function onScreen(x, y, z, r) { _a.set(x, y, z); return frustum.intersectsSphere(new T.Sphere(_a, r)); }
  function roofAt(x, z) { let h = 0; for (const dx of [-10, 0, 10]) for (const dz of [-10, 0, 10]) for (const c of G.colsNear(x + dx, z + dz)) if (x + dx > c.x0 - 6 && x + dx < c.x1 + 6 && z + dz > c.z0 - 6 && z + dz < c.z1 + 6 && c.h < 400) h = Math.max(h, c.h); return h; }
  const inCity = (x, z) => x > G.X0 - 20 && x < G.XMAX + 20 && z > G.Z0 - 20 && z < G.ZMAX + 20;
  function target(dmgMul) { return dmgMul; }
  void target;
  // hit-test entry for G.Combat (capsule r/hh)
  function hitEntry(owner, kind, r, hh, threat) {
    const e = { kind, x: 0, y: 0, z: 0, r, hh, threat, dead: false, mil: true, owner };
    e.damage = (dmg, dir, src, head, boom) => owner.hurt(dmg, dir, src, boom);
    if (G.Combat) G.Combat.extraTargets.push(e);
    return e;
  }
  function dropEntry(e) { e.dead = true; const L = G.Combat && G.Combat.extraTargets, i = L ? L.indexOf(e) : -1; if (i >= 0) L.splice(i, 1); }

  // ------------------------------------------------------------------ projectiles (tank shells, rockets)
  const shotMeshes = [];
  function shotMesh() {
    let m = shotMeshes.find((x) => !x.visible);
    if (!m) { const g = new T.CylinderGeometry(0.09, 0.09, 1.6, 6); g.rotateX(Math.PI / 2); m = new T.Mesh(g, shellMat); m.frustumCulled = false; G.scene.add(m); G.noReflect.push(m); shotMeshes.push(m); }
    m.visible = true; return m;
  }
  function fire(owner, p, v, kind) { shots.push({ owner, p: p.clone(), v: v.clone(), t: 0, kind, m: shotMesh(), trail: 0 }); }
  G.MisIni = shots; // [voo] flares: a shot with .isca follows the flare instead
  function updateShots(dt) {
    const P = P_(), po = tgtObj();
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i]; s.t += dt;
      if (s.kind === 'missil') { // guided: turns at most 1 rad/s towards the target, burns out after 6 s
        if (s.isca && s.isca.t > 3.4) s.isca = null; const al = s.isca || po, L = s.v.length() || 1, tx = al.x - s.p.x, ty = (al.y || 0) + 1 - s.p.y, tz = al.z - s.p.z, D = Math.hypot(tx, ty, tz) || 1; _c.set(tx / D, ty / D, tz / D); _d.copy(s.v).multiplyScalar(1 / L); const an = Math.acos(G.clamp(_c.dot(_d), -1, 1));
        if (an < 1.5) _d.lerp(_c, Math.min(1, (1.0 * dt) / Math.max(an, 1e-3))).normalize(); s.v.copy(_d).multiplyScalar(Math.min(95, L + 40 * dt)); s.trail -= dt; if (s.trail <= 0) { s.trail = 0.04; G.Combat.puff(s.p, '#e6e3dc', 1.2, 1.6, 0.2); }
      } else if (s.kind === 'rocket') { s.v.addScaledVector(s.v.clone().normalize(), 30 * dt); s.trail -= dt; if (s.trail <= 0) { s.trail = 0.04; G.Combat.puff(s.p, '#c9c6c0', 1.1, 1.4, 0.3); } }
      else s.v.y -= 4 * dt; // flat trajectory, a little drop
      _a.copy(s.p); _b.copy(s.p).addScaledVector(s.v, dt);
      let hit = null;
      // walls
      const f = G.rayCols(_a.x, _a.y, _a.z, _b.x, _b.y, _b.z); if (f < 1) hit = _c.copy(_a).lerp(_b, Math.max(0, f - 0.02));
      // ground / water
      if (!hit && _b.y < Math.max(G.ground(_b.x, _b.z), G.WL)) hit = _c.copy(_b).setY(Math.max(G.ground(_b.x, _b.z), G.WL) + 0.2);
      // close to the player / his car / any car / officers → proximity fuse
      if (!hit) {
        const near = (x, y, z, r) => { _d.set(x, y, z).sub(_a); const L = _b.distanceTo(_a) || 1e-6; const t = G.clamp(_d.dot(_c.copy(_b).sub(_a)) / (L * L), 0, 1); const qx = _a.x + (_b.x - _a.x) * t, qy = _a.y + (_b.y - _a.y) * t, qz = _a.z + (_b.z - _a.z) * t; return Math.hypot(qx - x, qy - y, qz - z) < r ? new T.Vector3(qx, qy, qz) : null; };
        hit = near(po.x, (po.y || 0) + 1, po.z, P.vehicle ? Math.max(2.4, s.kind === 'missil' ? (P.vehicle.hl || 2) * 0.8 + 1 : 0) : 1.3);
        if (!hit && s.isca) hit = near(s.isca.x, s.isca.y, s.isca.z, 3);
        if (!hit && G.Veh) for (const v of G.Veh.list) { if (v.hidden || v.kind !== 'car' || Math.abs(v.x - _b.x) > 6 || Math.abs(v.z - _b.z) > 6) continue; hit = near(v.x, v.y + 0.8, v.z, 2.0); if (hit) break; }
      }
      if (hit || s.t > (s.kind === 'missil' ? 6 : 4)) {
        if (hit) G.Combat.explode(hit.clone(), s.owner);
        s.m.visible = false; shots.splice(i, 1); continue;
      }
      s.p.copy(_b); s.m.position.copy(s.p); s.m.lookAt(_d.copy(s.p).add(s.v));
    }
  }

  // ------------------------------------------------------------------ TANKS
  const HL = 3.65, HW = 1.95; // hull half length / width (crash box)
  function makeTank() {
    const g = new T.Group(), mat = camoMat.clone();
    const hull = new T.Mesh(TG.hull, mat), tur = new T.Mesh(TG.tur, mat), bar = new T.Mesh(TG.bar, mat);
    hull.castShadow = tur.castShadow = bar.castShadow = true; hull.receiveShadow = true;
    const turG = new T.Group(); turG.position.set(0, 1.58, -0.35); turG.add(tur);
    const barG = new T.Group(); barG.position.set(0, 0.48, 1.85); barG.add(bar); turG.add(barG);
    g.add(hull, turG); G.scene.add(g); G.noReflect.push(g);
    g.traverse((o) => (o.frustumCulled = false));
    const t = { mil: true, g, mat, turG, barG, x: 0, y: 0, z: 0, h: 0, vf: 0, ty: 0, tp: 0, hp: 1000, alive: true, dead: false, deadT: 0, cd: 4, wp: null, stuckT: 0, backT: 0, recoil: 0, warned: false, aimT: 0, lostT: 0, pitch: 0, roll: 0, smokeT: 0, turV: null };
    t.e = hitEntry(t, 'tank', 2.3, 2.7, 3);
    t.hurt = (dmg, dir, src, boom) => {
      if (!t.alive || (src && src.mil)) return;
      if (!boom) { G.Combat.sparks(_a.set(t.x - dir.x * 1.8, t.y + 1.4, t.z - dir.z * 1.8), 5, _b.set(-dir.x, 0.4, -dir.z), '#ffd080', 3); G.Combat.sound('metal', t.x, t.y + 1, t.z, 0.9); }
      t.hp -= dmg * (boom ? 0.24 : 0.02); /* five rockets; rifles only scratch the paint */
      if (src === 'player' && G.crime) G.crime(0.5, 'explosion');
      if (t.hp <= 0) killTank(t, src);
    };
    tanks.push(t); return t;
  }
  function placeTank(t) {
    // a grid intersection 170-260 m away, preferably behind the camera
    const o = tgtObj(), za = G.Forca && G.Forca.tanques(); let best = null, bs = -1e9; // on a road, or out of the motor pool when he is inside a base
    for (let k = 0; k < 40; k++) {
      let x, z; if (za) { const q = za[k % za.length]; x = q[0]; z = q[1]; } else { const a = Math.random() * 6.283, R = 140 + Math.random() * 130, r = G.roadAt(o.x + Math.sin(a) * R, o.z + Math.cos(a) * R); if (!r || r.wet || r.d > 60 || r.o.w < 7) continue; const A = r.o.P[r.i - 1], B = r.o.P[r.i]; x = A[0] + (B[0] - A[0]) * r.t; z = A[1] + (B[1] - A[1]) * r.t; }
      const d = Math.hypot(x - o.x, z - o.z); if (d < (za ? 45 : 110) || d > 320) continue;
      if (G.pushOut({ x, z }, 2.3, G.smoothGround(x, z) + 0.6) || (za || d < 190) && onScreen(x, G.smoothGround(x, z) + 1.5, z, 5) && G.rayCols(G.camera.position.x, G.camera.position.y, G.camera.position.z, x, G.smoothGround(x, z) + 1.5, z) > 0.97) continue;
      const sc = (onScreen(x, 2, z, 6) ? -200 : 0) - Math.abs(d - 210) - (tanks.some((q) => q !== t && q.alive && Math.hypot(q.x - x, q.z - z) < 60) ? 300 : 0);
      if (sc > bs) { bs = sc; best = [x, z]; }
    }
    if (!best) return false;
    t.x = best[0]; t.z = best[1]; t.y = G.smoothGround(t.x, t.z); t.h = Math.atan2(o.x - t.x, o.z - t.z); t.vf = 0; t.wp = null;
    return true;
  }
  function killTank(t, src) {
    t.alive = false; t.dead = true; t.deadT = 0; t.vf = 0; dropEntry(t.e);
    const p = new T.Vector3(t.x, t.y + 1.5, t.z);
    G.Combat.explode(p.clone(), t);
    setTimeout(() => G.Combat.explode(p.clone().add(_a.set(1.2, 0.5, -1.5)), t), 260);
    setTimeout(() => G.Combat.explode(p.clone().add(_a.set(-1, 1.2, 1)), t), 560);
    t.mat.color.set('#3a3430'); // charred (keeps the same shader: no recompile hitch)
    t.turV = new T.Vector3((Math.random() - 0.5) * 4, 11 + Math.random() * 4, (Math.random() - 0.5) * 4); t.turSpin = (Math.random() - 0.5) * 5;
    G.shake(0.9);
    if (src === 'player') G.toast('TANQUE DESTRUÍDO!', 2.2);
  }
  function removeTank(t) { dropEntry(t.e); G.scene.remove(t.g); tanks.splice(tanks.indexOf(t), 1); }
  function tankDrive(t, dt) {
    const o = tgtObj(), active = wanted() >= 5;
    let tx = o.x, tz = o.z;
    if (!active) { tx = t.x + Math.sin(t.h) * 100; tz = t.z + Math.cos(t.h) * 100; } // leaving: just keep going
    const dP = Math.hypot(o.x - t.x, o.z - t.z);
    const rz = active && G.Forca ? G.Forca.rota(t) : null; if (rz) { tx = rz.x; tz = rz.z; } const nav = active && !(rz && rz.reto) && dP > 45 && G.World && G.World.nova ? G.navNext(t, tx, tz) : null;
    if (nav) { tx = nav[0]; tz = nav[1]; t.wp = null; } else if (!(G.World && G.World.nova) && inCity(t.x, t.z) && Math.hypot(tx - t.x, tz - t.z) > 45) { // street grid: intersection to intersection
      const ni = (x) => G.clamp(Math.round((x - G.X0) / G.S), 0, G.NX - 1), nj = (z) => G.clamp(Math.round((z - G.Z0) / G.S), 0, G.NZ - 1);
      if (!t.wp || Math.hypot(t.wp[0] - t.x, t.wp[1] - t.z) < 8) {
        const ci = ni(t.x), cj = nj(t.z), cx = G.X0 + ci * G.S, cz = G.Z0 + cj * G.S, pi = ni(tx), pj = nj(tz);
        if (Math.hypot(cx - t.x, cz - t.z) > 9) t.wp = [cx, cz];
        else { let a = ci, b = cj; if (Math.abs(pi - ci) >= Math.abs(pj - cj) && pi !== ci) a += Math.sign(pi - ci); else if (pj !== cj) b += Math.sign(pj - cj); t.wp = [G.X0 + a * G.S, G.Z0 + b * G.S]; }
      }
      tx = t.wp[0]; tz = t.wp[1];
    } else t.wp = null;
    const diff = G.angD(t.h, Math.atan2(tx - t.x, tz - t.z));
    let want = active ? (dP < 28 && (!rz || rz.fim) ? 0 : dP < 60 ? 5 : 12) : 10;
    if (Math.abs(diff) > 0.7) want = Math.min(want, 2.5);
    if (t.backT > 0) { t.backT -= dt; want = -4; }
    t.h += G.clamp(diff, -1, 1) * 0.75 * dt * (t.backT > 0 ? -1 : 1);
    t.vf += G.clamp(want - t.vf, -6 * dt, 2.6 * dt);
    const fx = Math.sin(t.h), fz = Math.cos(t.h);
    t.x += fx * t.vf * dt; t.z += fz * t.vf * dt;
    // buildings: three circles along the hull
    let blocked = false;
    for (const off of [-2.2, 0, 2.2]) { const c = { x: t.x + fx * off, z: t.z + fz * off }, hit = G.pushOut(c, 1.9, t.y + 0.6); if (hit) { t.x += c.x - (t.x + fx * off); t.z += c.z - (t.z + fz * off); blocked = true; } }
    t.stuckT = blocked && Math.abs(want) > 1 ? t.stuckT + dt : 0;
    if (t.stuckT > 1.2) { t.backT = 1.6; t.stuckT = 0; }
  }
  // cars / player / peds against the hull: the tank never moves, they do
  function tankContacts(t, dt) {
    const c = Math.cos(t.h), s = Math.sin(t.h), P = P_();
    const local = (x, z) => { const dx = x - t.x, dz = z - t.z; return [dx * c - dz * s, dx * s + dz * c]; }; // [lateral, forward]
    const world = (lx, lz) => [t.x + lx * c + lz * s, t.z - lx * s + lz * c];
    const push = (o, r) => { // circle vs box → pushes o out, returns normal or null
      const [lx, lz] = local(o.x, o.z), hw = HW + r, hl = HL + r;
      if (Math.abs(lx) >= hw || Math.abs(lz) >= hl) return null;
      const px = hw - Math.abs(lx), pz = hl - Math.abs(lz); let nx = 0, nz = 0;
      if (px < pz) nx = Math.sign(lx) || 1; else nz = Math.sign(lz) || 1;
      const [wx, wz] = world(nx ? Math.sign(lx) * hw : lx, nz ? Math.sign(lz) * hl : lz); o.x = wx; o.z = wz;
      return [nx * c + nz * s, -nx * s + nz * c];
    };
    if (G.Veh) for (const v of G.Veh.list) {
      if (v.hidden || v.kind !== 'car' || Math.abs(v.x - t.x) > 8 || Math.abs(v.z - t.z) > 8) continue;
      const fx = Math.sin(v.h), fz = Math.cos(v.h), L = v.sc ? v.sc[2] : 1;
      for (const off of [-1.45, 0, 1.45]) {
        const cc = { x: v.x + fx * off * L, z: v.z + fz * off * L }, n = push(cc, 1.0); if (!n) continue;
        v.x += cc.x - (v.x + fx * off * L); v.z += cc.z - (v.z + fz * off * L);
        const into = (v.vx || 0) * n[0] + (v.vz || 0) * n[1], tv = t.vf * (Math.sin(t.h) * n[0] + Math.cos(t.h) * n[1]);
        if (into < tv) { const j = tv - into; v.vx += n[0] * j * 1.1; v.vz += n[1] * j * 1.1; v.vf = (v.vx * fx + v.vz * fz); }
        const hard = Math.abs(into - tv);
        if (v.mode === 'traffic') { v.mode = 'parked'; v.touched = true; v.air = 0; v.pg = G.smoothGround(v.x, v.z); v.vx = n[0] * Math.max(1, t.vf); v.vz = n[1] * Math.max(1, t.vf); }
        if (Math.abs(t.vf) > 2) { v.shotDmg = (v.shotDmg || 0) + 220 * dt * Math.abs(t.vf); if (!v.crushSnd || G.clock - v.crushSnd > 0.6) { v.crushSnd = G.clock; G.Combat.sound('metal', v.x, v.y + 0.8, v.z, 1); G.sfx.play('crash', 0.6); } }
        if (v.mode === 'player' && hard > 3) { G.sfx.play('crash', Math.min(1, hard / 20)); G.shake(Math.min(0.8, hard / 20)); if (G.Health) G.Health.damage(Math.min(25, hard * 0.8), 'batida'); }
        if (v.shotDmg > 1500 && !v.burnt && !v.cop) { v.burnt = true; G.Veh.recolor(v, '#1b1a19'); G.Combat.explode(new T.Vector3(v.x, v.y + 0.8, v.z), t); }
        break;
      }
    }
    if (!P.vehicle && !(G.Health && G.Health.dead)) {
      const n = push(P, 0.4);
      if (n && Math.abs(t.vf) > 2.5 && !P.fall && P.hit) { P.hit(n[0] * 6, n[1] * 6); if (G.Health) G.Health.damage(30, 'tanque'); }
    }
    if (Math.abs(t.vf) > 2) for (const p of G.peds) { if (p.mode === 'off' || p.dead || Math.abs(p.x - t.x) > 5 || Math.abs(p.z - t.z) > 5) continue; const n = push(p, 0.3); if (n && !p.fall) G.Combat.damagePed(p, 120, new T.Vector3(n[0], 0, n[1]), t, false); }
  }
  function tankGun(t, dt) {
    const P = P_(), o = tgtObj(), active = wanted() >= 5 && !(G.Health && G.Health.dead);
    const dx = o.x - t.x, dz = o.z - t.z, d = Math.hypot(dx, dz);
    // lead: aim where the target will be when the shell arrives (velocity 150 m/s)
    const vx = P.vehicle ? P.vehicle.vx || 0 : P.vx || 0, vz = P.vehicle ? P.vehicle.vz || 0 : P.vz || 0, tf = d / 150;
    const ax = o.x + vx * tf, az = o.z + vz * tf, ay = (o.y || 0) + (P.vehicle ? 0.9 : 1.0);
    const yawW = active ? Math.atan2(ax - t.x, az - t.z) : t.h;
    const wantY = G.angD(t.h, yawW);
    t.ty += G.clamp(G.angD(t.ty, wantY), -0.5 * dt, 0.5 * dt); // slow turret traverse
    const muzY = t.y + 2.06, el = active ? Math.atan2(ay - muzY, Math.hypot(ax - t.x, az - t.z)) : 0;
    t.tp += G.clamp(el - t.tp, -0.3 * dt, 0.3 * dt); t.tp = G.clamp(t.tp, -0.15, 0.35);
    t.turG.rotation.y = t.ty; t.barG.rotation.x = -t.tp;
    t.recoil = Math.max(0, t.recoil - dt * 1.6); t.barG.children[0].position.z = -t.recoil * 0.9;
    t.cd -= dt;
    if (!active) return;
    const err = Math.abs(G.angD(t.h + t.ty, yawW));
    if (d < 180 && d > 14 && err < 0.06) {
      t.barG.updateMatrixWorld(true);
      const mz = t.barG.localToWorld(_a.set(0, 0, 5.6)).clone(), dir = t.barG.localToWorld(_b.set(0, 0, 6.6)).sub(mz).normalize();
      const clear = G.rayCols(mz.x, mz.y, mz.z, ax, ay, az) > 0.97;
      if (clear) { t.aimT += dt; if (!t.warned) { t.warned = true; G.toast('CUIDADO: TANQUE MIRANDO EM VOCÊ!', 2); } }
      if (clear && t.cd <= 0 && t.aimT > 1.2) {
        t.cd = 6 + Math.random() * 3; t.aimT = 0;
        const sp = 0.012 + Math.min(0.03, Math.hypot(vx, vz) * 0.0015); dir.x += (Math.random() - 0.5) * sp * 2; dir.y += (Math.random() - 0.5) * sp; dir.z += (Math.random() - 0.5) * sp * 2; dir.normalize();
        fire(t, mz, dir.multiplyScalar(150), 'shell');
        G.Combat.muzzleFlash(mz, dir.clone().normalize(), 4.5);
        for (let k = 0; k < 4; k++) G.Combat.puff(_c.copy(mz).addScaledVector(dir.clone().normalize(), k * 0.8), '#d8d2c4', 2.2 + k * 0.6, 1.6, 0.4);
        G.Combat.puff(_c.set(t.x, t.y + 0.4, t.z), '#bfae8e', 4, 1.4, 0.3);
        G.Combat.sound('boom', mz.x, mz.y, mz.z, 0.85); G.shake(G.clamp(1 - d / 120, 0.15, 0.6));
        t.recoil = 1; t.vf -= 0.6;
      }
    } else t.aimT = Math.max(0, t.aimT - dt);
  }
  function updateTank(t, dt) {
    if (t.alive) { if (MTEST !== 'tank' && MTEST !== 'both') tankDrive(t, dt); tankGun(t, dt); }
    else {
      t.deadT += dt;
      if (t.turV) { t.turG.position.addScaledVector(t.turV, dt); t.turV.y -= 9.8 * dt; t.turG.rotation.x += t.turSpin * dt; t.turG.rotation.z += t.turSpin * 0.6 * dt; if (t.turG.position.y < 0.6 && t.turV.y < 0) { t.turG.position.y = 0.6; t.turV = null; G.Combat.sound('punch', t.x, t.y, t.z, 1.2); } }
      t.smokeT -= dt; if (t.smokeT <= 0 && t.deadT < 40) { t.smokeT = 0.12; G.Combat.puff(_a.set(t.x + (Math.random() - 0.5), t.y + 1.9, t.z + (Math.random() - 0.5)), Math.random() < 0.3 ? '#ff8a2a' : '#2b2724', 2.5 + Math.random() * 2, 2.2, 2.2); }
    }
    if (t.alive && t.hp < 500) { t.smokeT -= dt; if (t.smokeT <= 0) { t.smokeT = t.hp < 250 ? 0.1 : 0.25; G.Combat.puff(_a.set(t.x - Math.sin(t.h) * 2.6, t.y + 1.9, t.z - Math.cos(t.h) * 2.6), t.hp < 250 ? '#1f1c1a' : '#55514c', 1.6, 1.8, 1.8); } }
    t.y = G.smoothGround(t.x, t.z);
    const fx = Math.sin(t.h), fz = Math.cos(t.h), rx = -fz, rz = fx;
    const pt = -Math.atan2(G.smoothGround(t.x + fx * 3, t.z + fz * 3) - G.smoothGround(t.x - fx * 3, t.z - fz * 3), 6), rl = Math.atan2(G.smoothGround(t.x + rx * 1.6, t.z + rz * 1.6) - G.smoothGround(t.x - rx * 1.6, t.z - rz * 1.6), 3.2);
    t.pitch += (pt - t.pitch) * Math.min(1, dt * 5); t.roll += (rl - t.roll) * Math.min(1, dt * 5);
    t.g.position.set(t.x, t.y, t.z); t.g.rotation.set(t.pitch, t.h, t.roll, 'YXZ');
    if (t.e) { t.e.x = t.x; t.e.y = t.y; t.e.z = t.z; }
    tankContacts(t, dt);
  }

  // ------------------------------------------------------------------ HELICOPTERS
  function makeHeli(pol) {
    const g = new T.Group(); g.rotation.order = 'YXZ';
    const mat = (pol ? polMat : camoMat).clone(), body = new T.Mesh(HG, mat); body.castShadow = true; g.add(body);
    g.add(letteringMesh(pol ? 'POLÍCIA' : 'EXÉRCITO'));
    const rotor = new T.Mesh(new T.CircleGeometry(8.2, 36).rotateX(-Math.PI / 2), discMat); rotor.position.set(0, 2.55, -0.2); g.add(rotor);
    const tr = new T.Mesh(new T.CircleGeometry(1.3, 18).rotateY(Math.PI / 2), discMat); tr.position.set(-0.25, 2.1, -10.45); g.add(tr);
    g.traverse((o) => (o.frustumCulled = false)); G.scene.add(g); G.noReflect.push(g);
    const h = { mil: true, pol: !!pol, avisoT: 0, g, mat, rotor, tr, pos: g.position, vel: V3(), h: 0, bank: 0, pitch: 0, hp: 650, alive: true, dead: false, st: 'in', ang: Math.random() * 6.28, dir: Math.random() < 0.5 ? 1 : -1, gunCd: 3, burst: 0, rocketCd: 7 + Math.random() * 4, salvo: 0, spinV: 0, deadT: 0, smokeT: 0, leaveT: 0 };
    h.e = hitEntry(h, 'heli', 2.2, 3.2, 3);
    h.hurt = (dmg, dir, src, boom) => {
      if (!h.alive || (src && src.mil)) return;
      if (!boom) { G.Combat.sparks(_a.copy(h.pos), 4, _b.set(-dir.x, 0.2, -dir.z), '#ffd080', 3); G.Combat.sound('metal', h.pos.x, h.pos.y, h.pos.z, 0.7); }
      h.hp -= dmg * (boom ? (h.pol ? 0.55 : 0.36) : h.pol ? 0.26 : 0.13);
      if (src === 'player' && G.crime) G.crime(0.4, 'shootcop');
      if (h.hp <= 0) { h.alive = false; h.st = 'down'; h.spinV = 2.5; dropEntry(h.e); G.Combat.explode(h.pos.clone(), h); if (src === 'player') G.toast(h.pol ? 'HELICÓPTERO DA POLÍCIA ABATIDO!' : 'HELICÓPTERO DO EXÉRCITO ABATIDO!', 2.4); }
    };
    helis.push(h); return h;
  }
  function placeHeli(h) {
    const o = tgtObj(), a = (G.cam ? G.cam.yaw : 0) + Math.PI + (Math.random() - 0.5) * 1.6; // from behind the camera
    h.pos.set(o.x + Math.sin(a) * 380, 130, o.z + Math.cos(a) * 380); h.h = Math.atan2(o.x - h.pos.x, o.z - h.pos.z); h.vel.set(0, 0, 0); h.st = 'in';
  }
  const noAr = () => { const v = P_().vehicle; return !!v && v.y - Math.max(G.smoothGround(v.x, v.z), G.WL) > 9; };
  function heliWeapons(h, dt, d) {
    const P = P_(), o = tgtObj(); if (G.Health && G.Health.dead) return;
    const ay = (o.y || 0) + (P.vehicle ? 0.9 : 1.1);
    // door gunner (left door, local +x)
    const lx = Math.cos(h.h), lz = -Math.sin(h.h);
    const gx = h.pos.x + lx * 1.9 + Math.sin(h.h) * 0.6, gy = h.pos.y + 0.2, gz = h.pos.z + lz * 1.9 + Math.cos(h.h) * 0.6;
    const side = ((o.x - h.pos.x) * lx + (o.z - h.pos.z) * lz) / (d || 1);
    h.gunCd -= dt;
    if (h.gunCd <= 0 && d < 110 && side > 0.2) {
      if (h.burst <= 0) { h.burst = 6 + ((Math.random() * 6) | 0); h.gunCd = 0.1; }
      else {
        if (G.rayCols(gx, gy, gz, o.x, ay, o.z) > 0.97) G.Combat.npcFire(h, new T.Vector3(gx, gy, gz), 'm60', new T.Vector3(o.x, ay, o.z), 1.0 + d * 0.022, { dmgMul: 0.32 });
        h.burst--; h.gunCd = h.burst > 0 ? 0.11 : 2 + Math.random() * 1.5;
      }
    }
    // rocket pods: pairs every ~10 s
    h.rocketCd -= dt; if (h.pol) return;
    if (noAr()) { // player in the air: guided missile, with a lock warning first
      if (h.rocketCd <= 0 && d > 40 && d < 260 && G.rayCols(h.pos.x, h.pos.y - 0.6, h.pos.z, o.x, ay, o.z) > 0.97) {
        if (!h.avisoT) { h.avisoT = 2.2; G.misAviso = G.clock + 2.4; G.toast('MÍSSIL TRAVANDO EM VOCÊ! CURVA FECHADA!', 2); if (G.sfx.play) G.sfx.play('beep', 0.8); }
        else if ((h.avisoT -= dt) <= 0) { h.avisoT = 0; h.rocketCd = 11 + Math.random() * 5; const m = new T.Vector3(h.pos.x + Math.sin(h.h) * 1.4, h.pos.y - 0.7, h.pos.z + Math.cos(h.h) * 1.4), dir = new T.Vector3(o.x - m.x, ay - m.y, o.z - m.z).normalize(); m.addScaledVector(dir, 2.5); fire(h, m, dir.multiplyScalar(55), 'missil'); G.Combat.gunSound({ snd: [700, 420, 55, 2.4, 1.0] }, m.x, m.y, m.z, false); G.toast('MÍSSIL TELEGUIADO!', 1.6); }
      } else if (h.avisoT) h.avisoT = Math.max(0, h.avisoT - dt * 0.5);
      return;
    }
    if (h.rocketCd <= 0 && d > 35 && d < 130) {
      const s = h.salvo % 2 ? 1 : -1, px = h.pos.x + Math.cos(h.h) * 1.9 * s + Math.sin(h.h) * 1.4, py = h.pos.y - 0.45, pz = h.pos.z - Math.sin(h.h) * 1.9 * s + Math.cos(h.h) * 1.4;
      if (G.rayCols(px, py, pz, o.x, ay, o.z) > 0.97) {
        const vx = P.vehicle ? P.vehicle.vx || 0 : P.vx || 0, vz = P.vehicle ? P.vehicle.vz || 0 : P.vz || 0, tf = d / 85;
        const dir = new T.Vector3(o.x + vx * tf + (Math.random() - 0.5) * 5 - px, ay - 0.6 - py, o.z + vz * tf + (Math.random() - 0.5) * 5 - pz).normalize();
        fire(h, new T.Vector3(px, py, pz), dir.multiplyScalar(70), 'rocket');
        G.Combat.gunSound({ snd: [700, 420, 55, 2.4, 1.0] }, px, py, pz, false); G.Combat.muzzleFlash(_a.set(px, py, pz), dir.clone().normalize().negate(), 1.4);
        h.salvo++; h.rocketCd = h.salvo % 2 ? 0.35 : 9 + Math.random() * 5;
      } else h.rocketCd = 1;
    }
  }
  const _des = V3(), _acc = V3();
  function updateHeli(h, dt) {
    const o = tgtObj(), active = h.pol ? wanted() === 4 : wanted() >= 5, ar = noAr(), vp = P_().vehicle, tv = vp ? Math.hypot(vp.vx || 0, vp.vz || 0) || Math.abs(vp.vf || 0) : 0;
    const d = Math.hypot(o.x - h.pos.x, o.z - h.pos.z);
    if (h.st === 'down') {
      h.vel.y -= 9.8 * dt * 0.8; h.vel.x *= 1 - dt * 0.3; h.vel.z *= 1 - dt * 0.3; h.pos.addScaledVector(h.vel, dt); h.h += h.spinV * dt; h.spinV = Math.min(6, h.spinV + dt * 2);
      h.smokeT -= dt; if (h.smokeT <= 0) { h.smokeT = 0.06; G.Combat.puff(_a.copy(h.pos).add(_b.set(0, 1.5, 0)), Math.random() < 0.35 ? '#ff7a22' : '#222', 2.5, 1.8, 1.2); }
      const gnd = Math.max(G.ground(h.pos.x, h.pos.z), G.WL), wall = G.pushOut({ x: h.pos.x, z: h.pos.z }, 2, h.pos.y);
      if (h.pos.y < gnd + 1.4 || wall) {
        h.pos.y = Math.max(h.pos.y, gnd + 1.0); G.Combat.explode(h.pos.clone(), h); setTimeout(() => G.Combat.explode(h.pos.clone().add(_a.set(2, 1, -3)), h), 300);
        h.st = 'dead'; h.deadT = 0; h.rotor.visible = h.tr.visible = false; h.mat.color.set('#3a3430'); h.pitch = 0.15; h.bank = 0.5;
      }
    } else if (h.st === 'dead') {
      h.deadT += dt; h.smokeT -= dt; if (h.smokeT <= 0 && h.deadT < 30) { h.smokeT = 0.15; G.Combat.puff(_a.copy(h.pos).add(_b.set(0, 1, 0)), Math.random() < 0.3 ? '#ff8a2a' : '#2b2724', 2.4, 2.2, 2.0); }
    } else {
      if (!active && h.st !== 'leave') { h.st = 'leave'; h.leaveA = Math.atan2(h.pos.x - o.x, h.pos.z - o.z); }
      if (h.st === 'in' && d < 110) h.st = 'orbit';
      let speed = G.clamp(tv + 12, 32, 78);
      if (h.st === 'leave') { _des.set(h.pos.x + Math.sin(h.leaveA) * 200, 160, h.pos.z + Math.cos(h.leaveA) * 200); speed = 40; }
      else {
        h.ang += h.dir * dt * (h.st === 'orbit' ? 0.2 : 0); if (h.st === 'in') h.ang = Math.atan2(h.pos.x - o.x, h.pos.z - o.z);
        const R = h.st === 'orbit' ? 58 : 60, x = o.x + Math.sin(h.ang) * R, z = o.z + Math.cos(h.ang) * R;
        const alt = Math.max(G.ground(x, z) + 34, roofAt(x, z) + 14, roofAt(h.pos.x, h.pos.z) + 12, G.WL + 30, ar ? Math.min(o.y + 5, 320) : 0);
        _des.set(x, alt, z);
      }
      _acc.subVectors(_des, h.pos); const L = _acc.length();
      const want = _acc.multiplyScalar(Math.min(speed, L * 0.6) / (L || 1));
      const prevV = h.vel.clone(); h.vel.lerp(want, Math.min(1, dt * (ar ? 1.6 : 0.9))); h.pos.addScaledVector(h.vel, dt);
      // face: orbit → tangent (player on the left door), otherwise along the velocity
      const fwdH = h.st === 'orbit' ? Math.atan2(o.x - h.pos.x, o.z - h.pos.z) - Math.PI / 2 * (h.dir > 0 ? -1 : 1) * -1 : Math.atan2(h.vel.x, h.vel.z);
      const faceH = h.st === 'orbit' ? Math.atan2(o.x - h.pos.x, o.z - h.pos.z) - Math.PI / 2 : fwdH;
      if (h.vel.lengthSq() > 4 || h.st === 'orbit') h.h += G.angD(h.h, faceH) * Math.min(1, dt * 1.2);
      // tilt from acceleration (local frame)
      const ax = (h.vel.x - prevV.x) / dt, az = (h.vel.z - prevV.z) / dt, fx = Math.sin(h.h), fz = Math.cos(h.h);
      const vf = h.vel.x * fx + h.vel.z * fz, vr = h.vel.x * -fz + h.vel.z * fx;
      h.pitch += (G.clamp(vf * 0.012 + (ax * fx + az * fz) * 0.02, -0.3, 0.3) - h.pitch) * Math.min(1, dt * 2);
      h.bank += (G.clamp(-vr * 0.014 - (ax * -fz + az * fx) * 0.02, -0.4, 0.4) - h.bank) * Math.min(1, dt * 2);
      if (h.st === 'orbit') heliWeapons(h, dt, Math.hypot(d, h.pos.y - (o.y || 0)));
      if (h.hp < 330) { h.smokeT -= dt; if (h.smokeT <= 0) { h.smokeT = 0.15; G.Combat.puff(_a.copy(h.pos).add(_b.set(0, 1.6, 0)), '#3a3633', 1.8, 1.6, 0.5); } }
    }
    h.g.rotation.set(h.pitch, h.h, h.bank, 'YXZ');
    if (h.rotor.visible) { h.rotor.rotation.y += dt * 25; h.tr.rotation.x += dt * 40; }
    if (h.e) { h.e.x = h.pos.x; h.e.y = h.pos.y - 1.6; h.e.z = h.pos.z; }
  }

  // ------------------------------------------------------------------ audio (one rotor loop + one track rumble, nearest unit)
  let AU = null;
  function audio() {
    if (AU || !G.AC || !G.sfxOut) return AU;
    const ac = G.AC, nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const mk = (f, type, q) => { const s = ac.createBufferSource(); s.buffer = nb; s.loop = true; const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ac.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(G.sfxOut); s.start(); return { s, fl, g }; };
    const rotor = mk(160, 'bandpass', 0.9), lfo = ac.createOscillator(), lg = ac.createGain(); lfo.type = 'square'; lfo.frequency.value = 17; lg.gain.value = 0; lfo.connect(lg); lg.connect(rotor.g.gain); lfo.start();
    const track = mk(90, 'lowpass', 0.5), eng = ac.createOscillator(), eg = ac.createGain(); eng.type = 'sawtooth'; eng.frequency.value = 38; eg.gain.value = 0; const ef = ac.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 160; eng.connect(ef); ef.connect(eg); eg.connect(G.sfxOut); eng.start();
    AU = { rotor, lg, track, eg, eng }; return AU;
  }
  function updateAudio() {
    const a = audio(); if (!a) return; const cp = G.camera.position, now = G.AC.currentTime;
    let hd = 1e9; for (const h of helis) if (h.st !== 'dead') hd = Math.min(hd, h.pos.distanceTo(cp));
    let td = 1e9, tv = 0; for (const t of tanks) if (t.alive) { const d = Math.hypot(t.x - cp.x, t.z - cp.z); if (d < td) { td = d; tv = Math.abs(t.vf); } }
    const hv = hd < 1e8 ? G.clamp(1.4 / (1 + hd / 25), 0, 0.5) : 0, tvv = td < 1e8 ? G.clamp(1.2 / (1 + td / 15), 0, 0.45) : 0;
    a.rotor.g.gain.setTargetAtTime(hv * 0.5, now, 0.2); a.lg.gain.setTargetAtTime(hv * 0.5, now, 0.2);
    a.track.g.gain.setTargetAtTime(tvv * (0.25 + tv / 20), now, 0.2); a.eg.gain.setTargetAtTime(tvv * 0.5, now, 0.2); a.eng.frequency.setTargetAtTime(34 + tv * 2.5, now, 0.3);
  }

  // ------------------------------------------------------------------ module
  G.Military = { tanks, helis, shots, camo: () => camoMat }; // camo: frota.js
  G.register({
    name: 'military', label: 'Mobilizando o Exército…',
    init() {
      camoMat = new T.MeshStandardMaterial({ map: camoTex(), vertexColors: true, roughness: 0.82, metalness: 0.15, envMapIntensity: 0.6 });
      discMat = new T.MeshBasicMaterial({ map: discTex(), transparent: true, depthWrite: false, side: T.DoubleSide, color: 0x2a2a2a });
      shellMat = new T.MeshBasicMaterial({ color: 0xffc070, toneMapped: false });
      polMat = new T.MeshStandardMaterial({ color: '#3a4966', vertexColors: true, roughness: 0.45, metalness: 0.35, envMapIntensity: 0.8 });
      TG = buildTankGeo(); HG = buildHeliGeo();
      if (MTEST) {
        const P = G.Player;
        if (MTEST === 'tank' || MTEST === 'both') { const t = makeTank(); t.x = 396; t.z = 30; t.h = 0.5; t.y = G.smoothGround(t.x, t.z); t.ty = -0.9; }
        if (MTEST === 'heli' || MTEST === 'both') { const h = makeHeli(); h.pos.set(390, 14, 44); h.h = 2.3; h.st = 'show'; h.pitch = 0.05; h.bank = 0.12; }
      }
    },
    update(dt) {
      if (!G.Player || !G.Combat || !G.camera) return;
      // shader pre-warm: show tiny copies right in front of the camera for two frames (no hitch at 5 stars)
      if (warm < 3) {
        if (!warmG) { warmG = new T.Group(); warmG.add(new T.Mesh(TG.hull, camoMat), new T.Mesh(TG.bar, polMat), new T.Mesh(HG, camoMat), new T.Mesh(new T.PlaneGeometry(1, 1), discMat), new T.Mesh(new T.BoxGeometry(1, 1, 1), shellMat), letteringMesh()); warmG.traverse((o) => (o.frustumCulled = false)); G.scene.add(warmG); }
        warmG.position.copy(G.camera.position).add(_a.set(0, 0, -3).applyQuaternion(G.camera.quaternion)); warmG.scale.setScalar(0.002);
        if (++warm === 3) { G.scene.remove(warmG); warmG = null; }
      }
      G.camera.updateMatrixWorld(); _pm.multiplyMatrices(G.camera.projectionMatrix, G.camera.matrixWorldInverse); frustum.setFromProjectionMatrix(_pm);
      const o = tgtObj(), active = wanted() >= 5 && !(G.Health && G.Health.dead), test = !!MTEST, vivos = (p) => { let n = 0; for (const h of helis) if (h.st !== 'dead' && h.st !== 'leave' && h.st !== 'down' && h.pol === p) n++; return n; };
      if (!test && wanted() === 4 && !(G.Health && G.Health.dead)) { polT -= dt; if (polT <= 0 && !vivos(true)) { polT = 45; const h = makeHeli(true); placeHeli(h); G.toast('HELICÓPTERO DA POLÍCIA NA ÁREA!', 2.2); } } else polT = Math.max(polT, 6);
      // spawning (out of view)
      if (active && !test) {
        spawnT -= dt; hSpawnT -= dt;
        if (spawnT <= 0 && tanks.filter((t) => t.alive).length < MAXT && !(P_().swim) && !noAr()) {
          spawnT = 14; let t = tanks.find((q) => q.dead && q.deadT > 8 && !onScreen(q.x, 2, q.z, 6));
          if (t) removeTank(t);
          t = makeTank(); if (!placeTank(t)) { removeTank(t); spawnT = 3; } else G.toast(tanks.filter((q) => q.alive).length > 1 ? 'MAIS UM TANQUE A CAMINHO!' : 'O EXÉRCITO MANDOU UM TANQUE!', 2.2);
        }
        if (hSpawnT <= 0 && vivos(false) < MAXH) {
          hSpawnT = 18; const old = helis.find((h) => h.st === 'dead' && h.deadT > 8); if (old) { dropEntry(old.e); G.scene.remove(old.g); helis.splice(helis.indexOf(old), 1); }
          if (helis.length < MAXH + 2) { const h = makeHeli(); placeHeli(h); G.toast('HELICÓPTERO MILITAR NA ÁREA!', 2.2); }
        }
      } else if (!active) { spawnT = Math.max(spawnT, 5); hSpawnT = Math.max(hSpawnT, 9); }
      for (const t of tanks.slice()) {
        updateTank(t, dt);
        const d = Math.hypot(t.x - o.x, t.z - o.z);
        if (!test && ((!active && (d > 160 || (d > 70 && !onScreen(t.x, 2, t.z, 6)))) || (t.dead && t.deadT > 60 && !onScreen(t.x, 2, t.z, 6)) || d > 420)) removeTank(t);
      }
      for (const h of helis.slice()) {
        if (h.st !== 'show') updateHeli(h, dt); else { h.rotor.rotation.y += dt * 25; h.tr.rotation.x += dt * 40; h.g.rotation.set(h.pitch, h.h, h.bank, 'YXZ'); h.e.x = h.pos.x; h.e.y = h.pos.y - 1.6; h.e.z = h.pos.z; }
        const d = h.pos.distanceTo(_a.set(o.x, o.y || 0, o.z));
        if ((h.st === 'leave' && d > 420) || (h.st === 'dead' && h.deadT > 45 && !onScreen(h.pos.x, h.pos.y, h.pos.z, 8))) { dropEntry(h.e); G.scene.remove(h.g); helis.splice(helis.indexOf(h), 1); }
      }
      updateShots(dt);
      updateAudio();
    },
  });
})();

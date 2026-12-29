// ============================================================================
// SOLMAR CITY — vdamage.js (Agente Veículos)
// Vehicle damage for every vehicle in G.Veh.list:
//   * health per vehicle (cars 1000, motos 420, bikes 120, trucks 2000, buses 2600)
//   * G.Veh.damage(v, amount, point, {glass, src, n, bullet, blast}) ← combat.js
//     bullets / explosions; G.Veh.onImpact(v, speed, x, z, other) ← vehicles.js
//     collisions (walls + other vehicles)
//   * dents: a damaged instanced car near the player is swapped for its own mesh
//     clone (≤ 8 at a time); vertices around the impact are pushed in and the
//     crumpled triangles get faceted normals; glass cracks (texture) or shatters
//   * smoke from the hood (grey → black), then fire, then explosion (fireball +
//     G.Combat.explode area damage / scorch), the car is left as a burnt wreck
//   * one Points system for all smoke and one for all fire (2 draw calls)
// Drive-by: while driving (car / moto / bike / bus / truck) the ATIRAR button
// fires the best owned pistol / Uzi out of the side window at the best target
// (cops, armed peds, peds, police cars) with a soft auto-aim.
// ============================================================================
(function () {
  const G = window.G, T = G.T, QS = new URLSearchParams(location.search);
  const clamp = G.clamp;
  const HPDEF = { car: 1000, moto: 420, bike: 120, truck: 2000, bus: 2600, trailer: 2200, tractor: 1500, jet: 400 };

  // ---------------------------------------------------------------- particles (smoke + fire, 1 draw call each)
  function makeSystem(N, additive) {
    const g = new T.BufferGeometry(), pos = new Float32Array(N * 3).fill(-9999), siz = new Float32Array(N), colr = new Float32Array(N * 3), alp = new Float32Array(N);
    g.setAttribute('position', new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('aSize', new T.BufferAttribute(siz, 1).setUsage(T.DynamicDrawUsage));
    g.setAttribute('aCol', new T.BufferAttribute(colr, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('aAlpha', new T.BufferAttribute(alp, 1).setUsage(T.DynamicDrawUsage));
    const m = new T.ShaderMaterial({
      uniforms: { uScale: { value: 400 } }, transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending,
      vertexShader: 'attribute float aSize; attribute vec3 aCol; attribute float aAlpha; uniform float uScale; varying vec3 vC; varying float vA; varying float vS;\n' +
        'void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; gl_PointSize = min(512.0, aSize * uScale / max(0.5, -mv.z)); vC = aCol; vA = aAlpha; vS = fract(position.x*1.7+position.z*2.3); }',
      fragmentShader: 'varying vec3 vC; varying float vA; varying float vS;\n' +
        'void main(){ vec2 p = gl_PointCoord - 0.5; float d = length(p) * 2.0; if (d > 1.0) discard;\n' +
        ' float n = 0.75 + 0.25 * sin(atan(p.y, p.x) * 5.0 + vS * 20.0) * d; float a = vA * pow(1.0 - d, ' + (additive ? '1.6' : '1.1') + ') * n;\n' +
        ' gl_FragColor = vec4(vC * ' + (additive ? '(1.05 - d * 0.35)' : '1.0') + ', a); }',
    });
    const pts = new T.Points(g, m); pts.frustumCulled = false; pts.renderOrder = additive ? 6 : 5; G.scene.add(pts);
    (G.noReflect = G.noReflect || []).push(pts);
    return { N, g, m, pts, pos, siz, colr, alp, P: [], i: 0, vel: new Float32Array(N * 3), life: new Float32Array(N), age: new Float32Array(N), s0: new Float32Array(N), s1: new Float32Array(N), a0: new Float32Array(N), c0: new Float32Array(N * 3), c1: new Float32Array(N * 3), live: 0 };
  }
  let SMOKE = null, FIRE = null;
  function emit(S, x, y, z, vx, vy, vz, life, s0, s1, a0, c0, c1) {
    const i = S.i; S.i = (S.i + 1) % S.N;
    S.pos[i * 3] = x; S.pos[i * 3 + 1] = y; S.pos[i * 3 + 2] = z; S.vel[i * 3] = vx; S.vel[i * 3 + 1] = vy; S.vel[i * 3 + 2] = vz;
    S.life[i] = life; S.age[i] = 0; S.s0[i] = s0; S.s1[i] = s1; S.a0[i] = a0;
    S.c0[i * 3] = c0.r; S.c0[i * 3 + 1] = c0.g; S.c0[i * 3 + 2] = c0.b; S.c1[i * 3] = c1.r; S.c1[i * 3 + 1] = c1.g; S.c1[i * 3 + 2] = c1.b;
    S.live = 2;
  }
  function stepSystem(S, dt, rise, drag) {
    if (S.live <= 0) return; let any = false;
    const wx = (G.wind && G.wind.x) || 0.6, wz = (G.wind && G.wind.z) || 0.3;
    for (let i = 0; i < S.N; i++) {
      if (S.life[i] <= 0) continue;
      S.age[i] += dt; const k = S.age[i] / S.life[i];
      if (k >= 1) { S.life[i] = 0; S.alp[i] = 0; S.siz[i] = 0; S.pos[i * 3 + 1] = -9999; continue; }
      any = true;
      S.vel[i * 3 + 1] += rise * dt; const dk = Math.exp(-drag * dt); S.vel[i * 3] = S.vel[i * 3] * dk + wx * (1 - dk); S.vel[i * 3 + 2] = S.vel[i * 3 + 2] * dk + wz * (1 - dk); S.vel[i * 3 + 1] *= dk;
      S.pos[i * 3] += S.vel[i * 3] * dt; S.pos[i * 3 + 1] += S.vel[i * 3 + 1] * dt; S.pos[i * 3 + 2] += S.vel[i * 3 + 2] * dt;
      S.siz[i] = S.s0[i] + (S.s1[i] - S.s0[i]) * Math.sqrt(k);
      S.alp[i] = S.a0[i] * (k < 0.12 ? k / 0.12 : 1 - (k - 0.12) / 0.88);
      for (let c = 0; c < 3; c++) S.colr[i * 3 + c] = S.c0[i * 3 + c] + (S.c1[i * 3 + c] - S.c0[i * 3 + c]) * k;
    }
    const a = S.g.attributes; a.position.needsUpdate = a.aSize.needsUpdate = a.aCol.needsUpdate = a.aAlpha.needsUpdate = true;
    if (!any) S.live -= dt;
  }
  const C = (h) => new T.Color(h);
  const CS = { grey: C('#c9c6c0'), grey2: C('#8a8682'), dark: C('#2a2826'), black: C('#121110'), f0: C('#fff1b0'), f1: C('#ff7a1a'), f2: C('#b8240a'), ember: C('#ff5a10') };
  function smokePuff(x, y, z, dark, big = 1) { emit(SMOKE, x + (Math.random() - 0.5) * 0.3, y, z + (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.6, 1.2 + Math.random() * 0.8, (Math.random() - 0.5) * 0.6, 2.6 + Math.random() * 1.6 * big, 0.5 * big, (dark ? 4.2 : 3.2) * big, dark ? 0.75 : 0.5, dark ? CS.dark : CS.grey, dark ? CS.black : CS.grey2); }
  function flame(x, y, z, sz = 1) { const hot = Math.random() < 0.35; emit(FIRE, x + (Math.random() - 0.5) * 1.3 * sz, y + Math.random() * 0.2, z + (Math.random() - 0.5) * 1.3 * sz, (Math.random() - 0.5) * 0.6, 2.2 + Math.random() * 2.4, (Math.random() - 0.5) * 0.6, 0.55 + Math.random() * 0.5, (hot ? 0.9 : 1.4) * sz, 0.35 * sz, hot ? 0.95 : 0.75, hot ? CS.f0 : CS.f1, CS.f2); }
  function fireball(x, y, z, s = 1) {
    for (let k = 0; k < 36 * s; k++) { const a = Math.random() * 6.28, b = Math.random() * 1.2, sp = (3 + Math.random() * 6) * s; emit(FIRE, x, y + 0.5, z, Math.cos(a) * Math.cos(b) * sp, Math.sin(b) * sp + 2, Math.sin(a) * Math.cos(b) * sp, 0.5 + Math.random() * 0.6, 2.5 * s, 4.5 * s, 1, CS.f0, CS.f2); }
    for (let k = 0; k < 22 * s; k++) { const a = Math.random() * 6.28, sp = (1 + Math.random() * 3) * s; emit(SMOKE, x, y + 1, z, Math.cos(a) * sp, 2 + Math.random() * 3, Math.sin(a) * sp, 3 + Math.random() * 3, 2 * s, 8 * s, 0.85, CS.dark, CS.black); }
  }

  // ---------------------------------------------------------------- detached (deformable) car meshes
  const DET = [], MAXDET = 6, M4 = new T.Matrix4(), MI = new T.Matrix4(), ZERO = new T.Matrix4().makeScale(0, 0, 0), _c = new T.Color(), _p = new T.Vector3(), _d = new T.Vector3(), _a = new T.Vector3(), _b = new T.Vector3(), _n = new T.Vector3(), _q = new T.Quaternion(), _s = new T.Vector3();
  // CarGeo window overlays have no UVs. Cache a projected UV geometry for each
  // vehicle class, preserving the original window outline and all original normals.
  const GLASS_GEO = new Map(), GLASS_ONLY = new Map();
  let crackMat = null, brokenMat = null;
  function glassGeometry(type) {
    if (GLASS_GEO.has(type)) return GLASS_GEO.get(type);
    const geo = G.CarGeo.of(type, 'glass').clone(), p = geo.attributes.position.array, n = geo.attributes.normal.array;
    const uv = new Float32Array(p.length / 3 * 2), grp = new Uint8Array(p.length / 9), bounds = Array.from({length: 4}, () => [Infinity, Infinity, -Infinity, -Infinity]);
    // Front/top = laminated windshield; back and both sides = shattered panes.
    const xy = (q, k) => k < 2 ? [p[q], p[q + 1]] : [p[q + 2], p[q + 1]];
    for (let at = 0; at < p.length; at += 9) {
      const nx = n[at] + n[at + 3] + n[at + 6], nz = n[at + 2] + n[at + 5] + n[at + 8];
      const k = grp[at / 9] = Math.abs(nx) > Math.abs(nz) ? (nx > 0 ? 2 : 3) : (nz >= 0 ? 0 : 1), b = bounds[k];
      for (let j = at; j < at + 9; j += 3) { const [u, v] = xy(j, k); b[0] = Math.min(b[0], u); b[1] = Math.min(b[1], v); b[2] = Math.max(b[2], u); b[3] = Math.max(b[3], v); }
    }
    for (let at = 0; at < p.length; at += 9) {
      const k = grp[at / 9], b = bounds[k], tile = k === 0 ? 0 : 0.5;
      for (let j = at; j < at + 9; j += 3) { const [u, v] = xy(j, k), q = j / 3 * 2; uv[q] = tile + 0.01 + 0.48 * (u - b[0]) / Math.max(0.001, b[2] - b[0]); uv[q + 1] = 0.02 + 0.96 * (v - b[1]) / Math.max(0.001, b[3] - b[1]); }
    }
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); geo.computeBoundingSphere();
    GLASS_GEO.set(type, geo); return geo;
  }
  function crackMaterial(shattered = false) {
    if (shattered ? brokenMat : crackMat) return shattered ? brokenMat : crackMat;
    const c = G.cv(512, 256), g = c.getContext('2d'); let seed = 80627;
    const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (let tile = 0; tile < 2; tile++) {
      g.save(); g.translate(tile * 256, 0); g.beginPath(); g.rect(0, 0, 256, 256); g.clip();
      const gone = shattered && tile === 1; g.fillStyle = gone ? '#080d12' : '#283b49'; g.fillRect(0, 0, 256, 256);
      if (gone) {
        // Dark cabin approximation over the opaque shell; tiny remnants on the window edge.
        g.fillStyle = '#131d24'; g.fillRect(0, 0, 256, 30);
        for (let i = 0; i < 330; i++) {
          const x = r() * 256, y = r() < 0.8 ? 225 + r() * 31 : r() * 256;
          if (y < 225 && x > 14 && x < 242) continue;
          g.fillStyle = r() > 0.65 ? '#b5d7db' : '#46646c';
          const a = 1 + r() * 4; g.fillRect(x, y, a, a * (0.4 + r()));
        }
      } else {
        // Spider-web fractures remain on laminated glass. Procedural art only.
        g.strokeStyle = 'rgba(220,243,250,.88)'; g.lineWidth = 1.15;
        for (let k = 0; k < (shattered ? 5 : 3); k++) {
          const cx = 30 + r() * 196, cy = 24 + r() * 206, rays = 12;
          for (let i = 0; i < rays; i++) {
            let x = cx, y = cy, a = i / rays * 6.283 + r() * 0.25; g.beginPath(); g.moveTo(x, y);
            for (let j = 0; j < 7; j++) { a += (r() - 0.5) * 0.38; x += Math.cos(a) * 17; y += Math.sin(a) * 17; g.lineTo(x, y); } g.stroke();
          }
          for (let j = 1; j < 5; j++) { g.beginPath(); for (let i = 0; i <= rays; i++) { const a = i / rays * 6.283, rr = j * 12 * (0.7 + r() * 0.6); const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath(); g.stroke(); }
          g.fillStyle = '#b5cdd5'; g.fillRect(cx - 2, cy - 2, 4, 4);
        }
      }
      g.restore();
    }
    const t = new T.CanvasTexture(c);
    const mat = new T.MeshStandardMaterial({ color: 0xffffff, map: t, roughness: shattered ? 0.84 : 0.35, metalness: shattered ? 0.02 : 0.18, envMapIntensity: shattered ? 0.25 : 0.7 });
    if (shattered) brokenMat = mat; else crackMat = mat;
    return mat;
  }
  function showGlass(mesh, v) {
    const own = v.det && v.det.glass === mesh; // a dented car keeps its own bent panes
    if (!own) mesh.geometry = v.glassBroken ? glassGeometry(v.type) : G.CarGeo.of(v.type, 'glass');
    mesh.material = v.glassBroken ? crackMaterial(v.glassBroken === 2) : plainGlass;
    mesh.visible = !v.burnt;
  }
  const _ve = new T.Euler(), _vq = new T.Quaternion(), _vp = new T.Vector3(), _vs = new T.Vector3();
  function vehicleMatrix(v, m) {
    m.compose(_vp.set(v.x, v.y, v.z), _vq.setFromEuler(_ve.set(v.pitch || 0, v.h, v.roll || 0, 'YXZ')), _vs.fromArray(v.sc || [1, 1, 1]));
    return m;
  }
  const nonzero = m => m.elements[0] !== 0 || m.elements[1] !== 0 || m.elements[2] !== 0;
  let plainGlass = null;
  function detach(v) {
    if (v.det) return v.det; if (v.malha) return null; // [forca] own model
    const I = G.Veh.inst; if (!I || v.k == null) return null;
    const P = G.player; if (Math.hypot(v.x - P.x, v.z - P.z) > 110) return null;
    if (DET.length >= MAXDET) { let far = DET[0], fd = -1; for (const d of DET) { const dd = Math.hypot(d.v.x - P.x, d.v.z - P.z); if (dd > fd) { fd = dd; far = d; } } attach(far.v); }
    // body, glass and lamps are bent by the same field, so nothing is left hanging where the car used to be
    const own = (src) => { const g = src.clone(); g.attributes.position = src.attributes.position.clone(); g.attributes.normal = src.attributes.normal.clone(); return { g, o: src.attributes.position.array }; };
    const pb = own(G.CarGeo.of(v.type, 'body')), pg = own(glassGeometry(v.type)), pl = own(G.CarGeo.of(v.type, 'lights')); pl.g.setAttribute('color', pl.g.attributes.aCC.clone()); pl.luz = true;
    const mat = G.CarGeo.solo(I.IB.material.clone()); I.IB.getColorAt(v.k, _c); mat.color.copy(_c); if (!v.origCol) v.origCol = '#' + _c.getHexString();
    if (v.burnt) { mat.color.set(0x1b1a19); mat.roughness = 1; mat.metalness = 0.1; mat.clearcoat = 0; }
    if (!lampMat) { lampMat = new T.MeshBasicMaterial({ toneMapped: false, vertexColors: true }); lampMat.color = G.carLightMat.color; }
    const body = new T.Mesh(pb.g, mat), glass = new T.Mesh(pg.g, plainGlass || (plainGlass = I.IG.material.clone())), lights = new T.Mesh(pl.g, lampMat);
    for (const m of [body, glass, lights]) { m.matrixAutoUpdate = false; m.castShadow = m !== lights; m.name = 'amassado'; G.scene.add(m); }
    const d = { v, body, glass, lights, parts: [pb, pg, pl], br: [0, 0, 0, 0], side: 0 }; DET.push(d); v.det = d;
    if (v.dents) { for (const q of v.dents) bend(d, q); wrap(d); }
    showGlass(glass, v); return d;
  }
  function attach(v) {
    const d = v.det; if (!d) return;
    for (const m of [d.body, d.glass, d.lights]) { G.scene.remove(m); m.geometry.dispose(); } semHalo(d); d.body.material.dispose();
    DET.splice(DET.indexOf(d), 1); v.det = null; G.Veh.detM[v.k] = null;
  }
  const semHalo = (d) => { if (!d.halo) return; G.scene.remove(d.halo); d.halo.geometry.dispose(); const i = G.noReflect.indexOf(d.halo); if (i >= 0) G.noReflect.splice(i, 1); d.halo = null; };
  let lampMat = null;
  let rigGlass = null, rigDamage = -1;
  function syncRigGlass(v) {
    if (!rigGlass) {
      const rig = G.scene.getObjectByName('carjackRig');
      if (!rig) return;
      rigGlass = []; rig.traverse(m => { if (m.isMesh && m.material.customProgramCacheKey() === 'carjack-glass') rigGlass.push({m, color:m.material.color.clone(), rough:m.material.roughness, metal:m.material.metalness, map:m.material.map}); });
    }
    const state = v && v.glassBroken || 0;
    for (const r of rigGlass) {
      if (v && v.det) r.m.geometry = v.det.glass.geometry; else if (state) r.m.geometry = glassGeometry(v.type);
      if (state !== rigDamage) {
        const m = r.m.material, style = state ? crackMaterial(state === 2) : null;
        m.map = style ? style.map : r.map; m.color.copy(style ? style.color : r.color); m.roughness = style ? style.roughness : r.rough; m.metalness = style ? style.metalness : r.metal; m.needsUpdate = true;
      }
    }
    if (v && !state && !v.det) for (const r of rigGlass) r.m.geometry = G.CarGeo.of(v.type, 'glass');
    rigDamage = state;
  }
  function syncDet() {
    const I = G.Veh.inst; if (!I) return;
    const rigV = G.carjack && G.carjack.rigV ? G.carjack.rigV() : null;
    syncRigGlass(rigV);
    for (let n = DET.length - 1; n >= 0; n--) {
      const d = DET[n], v = d.v, P = G.player;
      if (v.hidden || Math.hypot(v.x - P.x, v.z - P.z) > 140 || v.kind !== 'car') { attach(v); continue; }
      // The lamp slot still holds this frame's matrix (the door rig only clears body and glass); all three are cleared below.
      I.IL.getMatrixAt(v.k, M4);
      if (!nonzero(M4)) { d.body.visible = d.glass.visible = d.lights.visible = false; if (d.halo) d.halo.visible = false; G.Veh.detM[v.k] = null; continue; }
      G.Veh.detM[v.k] = d.body.matrix.elements; const rig = rigV === v; d.body.visible = !rig; showGlass(d.glass, v); if (rig) d.glass.visible = false; d.lights.visible = !v.burnt;
      for (const m of [d.body, d.glass, d.lights]) { m.matrix.copy(M4); m.matrixWorldNeedsUpdate = true; }
      I.IB.setMatrixAt(v.k, ZERO); I.IG.setMatrixAt(v.k, ZERO); I.IL.setMatrixAt(v.k, ZERO); I.IH.setMatrixAt(v.k, ZERO);
      const night = G.carGlowMat.opacity > 0.01 && !v.burnt; if (night && !d.halo) halo(d); if (d.halo) { d.halo.visible = night; if (night) { d.halo.matrix.copy(M4); d.halo.matrixWorldNeedsUpdate = true; } }
    }
    // The dent mesh pool is capped at eight. A damaged window must not heal when
    // its dent mesh is evicted or it returns from beyond the draw distance.
    const camera = G.camera.position, live = new Set();
    for (const v of tracked) {
      if (v.kind !== 'car' || v.k == null || v.hidden || v.det) continue;
      if (v.dents && DET.length < MAXDET && Math.hypot(v.x - camera.x, v.z - camera.z) < 90) { detach(v); continue; } // comes back as bent as it was left
      if (rigV === v || (!v.glassBroken && !v.burnt)) continue;
      I.IG.setMatrixAt(v.k, ZERO);
      if (v.burnt || Math.hypot(v.x - camera.x, v.z - camera.z) > 45) continue;
      I.IL.getMatrixAt(v.k, M4); if (!nonzero(M4)) continue;
      let mesh = GLASS_ONLY.get(v);
      if (!mesh) { mesh = new T.Mesh(glassGeometry(v.type), crackMaterial(v.glassBroken === 2)); mesh.name = 'vidroDanificado'; mesh.matrixAutoUpdate = false; G.scene.add(mesh); GLASS_ONLY.set(v, mesh); }
      showGlass(mesh, v); mesh.matrix.copy(M4); mesh.matrixWorldNeedsUpdate = true; live.add(v);
    }
    for (const [v, mesh] of GLASS_ONLY) if (!live.has(v)) { G.scene.remove(mesh); GLASS_ONLY.delete(v); }
    I.IB.instanceMatrix.needsUpdate = I.IG.instanceMatrix.needsUpdate = I.IL.instanceMatrix.needsUpdate = I.IH.instanceMatrix.needsUpdate = true;
  }
  // push vertices in around a world-space impact point. The dent is stored on the car (v.dents, local space) and
  // replayed whenever its own mesh is rebuilt; it also shortens the collision circles and the box people bump into.
  function dent(v, wx, wy, wz, dirx, dirz, depth, radius) {
    if (v.malha) return;
    vehicleMatrix(v, M4);
    MI.copy(M4).invert(); _p.set(wx, wy, wz).applyMatrix4(MI);
    M4.decompose(_a, _q, _s); _d.set(dirx, 0, dirz).applyQuaternion(_q.invert()); _d.x /= _s.x; _d.z /= _s.z; _d.y = -0.25; _d.normalize();
    const q = [_p.x, _p.y, _p.z, _d.x, _d.y, _d.z, depth, radius], L = v.dents || (v.dents = []), I = G.Veh.info && G.Veh.info(v);
    const d = v.det || detach(v); L.push(q); if (L.length > 14) { let m = 0; for (let i = 1; i < 13; i++) if (L[i][6] < L[m][6]) m = i; L.splice(m, 1); }
    if (I) { // how much shorter the nose / tail became
      const k = depth * 0.8 * (Math.abs(q[0]) < 0.6 ? 1 : 0.7); if (q[2] > I.hl * 0.55 && q[5] < -0.5) v.crF = Math.min(0.42, (v.crF || 0) + k); else if (q[2] < -I.hl * 0.55 && q[5] > 0.5) v.crB = Math.min(0.42, (v.crB || 0) + k); crush(v);
    }
    if (d) { bend(d, q); wrap(d); }
  }
  function crush(v) { // circles along the car: the first / last follow the bent sheet metal
    const I = G.Veh.info && G.Veh.info(v); if (!I || v.kind !== 'car' || v.malha) return; const o = I.hl - v.cr + 0.06, f = o - (v.crF || 0), b = -o + (v.crB || 0); v.circ = o > 1.7 ? [b, -o * 0.34, o * 0.34, f] : [b, 0, f];
  }
  function bend(d, q) {
    const [px, py, pz, dx0, dy0, dz0, depth, radius] = q, R2 = radius * radius, cap = 0.55;
    for (const P of d.parts) {
      const pa = P.g.attributes.position, p = pa.array, o = P.o, nn = p.length / 3, body = P === d.parts[0], touched = P.t || (P.t = new Uint8Array(nn)); P.any = P.any || false;
      for (let i = 0; i < nn; i++) {
        const j = i * 3, dx = p[j] - px, dy = (p[j + 1] - py) * 1.3, dz = p[j + 2] - pz, r2 = dx * dx + dy * dy + dz * dz; if (r2 > R2) continue;
        const ax = o[j], ay = o[j + 1], az = o[j + 2], k = 1 - Math.sqrt(r2) / radius, w = 0.92 + 0.2 * Math.sin(ax * 11 + ay * 7 + px * 9) * Math.sin(az * 9 - ay * 8 + 1.7), m = depth * k * (0.45 + 0.55 * k) * w; // a smooth ripple: shared vertices stay together, no torn sheet metal
        let x = p[j] + dx0 * m, y = p[j + 1] + dy0 * m + 0.05 * m * Math.sin(ax * 17 + 2), z = p[j + 2] + dz0 * m;
        const ox = x - ax, oy = y - ay, oz = z - az, ol = Math.hypot(ox, oy, oz);
        if (ol > cap) { x = ax + ox / ol * cap; y = ay + oy / ol * cap; z = az + oz / ol * cap; }
        p[j] = x; p[j + 1] = y; p[j + 2] = z; touched[i] = 1; P.any = true; if (body && Math.abs(dx0) > 0.6) d.side = Math.max(d.side, Math.abs(x - ax));
      }
    }
  }
  function wrap(d) { // after a batch of dents: faceted normals on crumpled triangles, dead lamps
    for (const P of d.parts) {
      if (!P.any) continue; const p = P.g.attributes.position.array, na = P.g.attributes.normal, nn = p.length / 3, t = P.t; P.g.attributes.position.needsUpdate = true;
      if (P.luz) { // a lamp pushed in far enough is smashed: it goes dark (left/right, front/rear)
        const c = P.g.attributes.color, sum = [0, 0, 0, 0], cnt = [0, 0, 0, 0], grp = (i) => (P.o[i * 3 + 1] > 1.3 ? -1 : (P.o[i * 3 + 2] > 0 ? 0 : 2) + (P.o[i * 3] > 0 ? 0 : 1));
        for (let i = 0; i < nn; i++) { const g = grp(i); if (g < 0) continue; sum[g] += Math.hypot(p[i * 3] - P.o[i * 3], p[i * 3 + 1] - P.o[i * 3 + 1], p[i * 3 + 2] - P.o[i * 3 + 2]); cnt[g]++; }
        for (let g = 0; g < 4; g++) if (!d.br[g] && cnt[g] && sum[g] / cnt[g] > 0.17) { d.br[g] = 1; for (let i = 0; i < nn; i++) if (grp(i) === g) c.setXYZ(i, 0.045, 0.045, 0.05); c.needsUpdate = true; }
        d.vz = [0, 1, 2, 3].map((g) => (cnt[g] ? sum[g] / cnt[g] : 0)); semHalo(d);
      } else {
        for (let i = 0; i < nn; i += 3) {
          if (!t[i] && !t[i + 1] && !t[i + 2]) continue;
          _a.fromArray(p, i * 3); _b.fromArray(p, i * 3 + 3); _n.fromArray(p, i * 3 + 6);
          _b.sub(_a); _n.sub(_a); _b.cross(_n); if (_b.lengthSq() < 1e-12) continue; _b.normalize();
          for (let k = 0; k < 3; k++) na.setXYZ(i + k, _b.x, _b.y, _b.z);
        }
        na.needsUpdate = true;
      }
      P.t = null; P.any = false;
    }
  }
  function halo(d) { // night glow of the lamps that still work, where they are now
    const I = G.Veh.info(d.v), L = [], q = (l, sx, s, back, g, c) => { if (d.br[g]) return; const m = d.vz ? d.vz[g] : 0, p = new T.PlaneGeometry(s, s); if (back) p.rotateY(Math.PI); p.translate(sx * l[0], l[1], l[2] + (back ? m - 0.06 : 0.06 - m)); L.push(G.colorize(p, c)); };
    q(I.lampF, 1, 1.1, 0, 0, '#fff3d6'); q(I.lampF, -1, 1.1, 0, 1, '#fff3d6'); q(I.lampR, 1, 0.8, 1, 2, '#ff2a1a'); q(I.lampR, -1, 0.8, 1, 3, '#ff2a1a');
    d.halo = new T.Mesh(L.length ? G.merge(L) : new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(9), 3)), G.carGlowMat); d.halo.matrixAutoUpdate = false; d.halo.frustumCulled = false; G.scene.add(d.halo); (G.noReflect = G.noReflect || []).push(d.halo);
  }

  // ---------------------------------------------------------------- damage model
  const tracked = new Set();
  function init(v) { if (v.hpMax == null) { v.hpMax = HPDEF[v.kind] || 1000; } if (v.hp == null) v.hp = v.hpMax; tracked.add(v); v._lx = v.x; v._lz = v.z; }
  // armour: how much of a bullet / a blast / a knock gets through [bullet, blast, knock]; glass: 1 = the windows hold
  const ARM = { tanque: [0.012, 0.42, 0.12, 1], blindado: [0.05, 0.4, 0.3, 1], caminhaoEB: [0.2, 0.55, 0.4], bombeiro: [0.5, 0.7, 0.5], ataque: [0.16, 0.42, 0.55], caca: [0.4, 0.6, 1], transporte: [0.4, 0.6, 1], swat: [0.05, 0.36, 0.3, 1], army: [0.18, 0.5, 0.4], tat: [0.16, 0.45, 0.45, 1], pol: [0.38, 0.62, 0.5] };
  const blinda = (v) => (v.blindagem !== undefined ? v.blindagem : v.cop ? ARM[v.force] || ARM.pol : (v.blindagem = ARM[v.tipo] || (v.malha === 'blindado' ? ARM.swat : v.malha === 'caminhao' ? ARM.army : v.malha ? ARM.pol : null)));
  const quanto = (v) => (v.cop ? ARM[v.force] || ARM.pol : blinda(v)); let tilT = 0;
  function damage(v, amount, point, o = {}) {
    if (!v || v.fake || v.cj) return; const bl = quanto(v);
    if (bl && amount > 0) { amount *= o.blast ? bl[1] : o.bullet ? bl[0] : o.src ? bl[1] : bl[2]; if (bl[3] && o.glass && (v.hp == null || v.hp > (v.hpMax || 1000) * 0.45)) o = { ...o, glass: false }; if (o.bullet && point && bl[0] < 0.3 && G.Combat && G.clock > tilT) { tilT = G.clock + 0.07; G.Combat.sound('metal', point.x, point.y, point.z, 0.7); G.Combat.sparks(point, 4, new T.Vector3(point.x - v.x, 0.5, point.z - v.z).normalize(), '#ffd9a0', 3); } }
    if (v.dmgParent) { damage(v.dmgParent, amount * 0.8, point, o); return; }
    init(v); if (v.burnt) return;
    if (o.src) v.lastHitBy = o.src;
    v.hp -= amount;
    const P = G.player, near = Math.hypot(v.x - P.x, v.z - P.z) < 110;
    if (o.glass && v.kind === 'car' && !v.glassBroken) { v.glassBroken = 1; if (near) { const d = detach(v); if (d) showGlass(d.glass, v); } }
    if (o.blast && v.kind === 'car' && near && point) { const dx = v.x - point.x, dz = v.z - point.z, l = Math.hypot(dx, dz) || 1; dent(v, v.x - dx / l * 1.0, v.y + 0.8, v.z - dz / l * 1.0, dx / l, dz / l, 0.35, 1.6); if (amount > 300) { v.glassBroken = 2; if (v.det) showGlass(v.det.glass, v); } }
    if (v.hp <= 0 && !v.onFire) ignite(v, o.blast && v.hp < -350 ? 0.35 + Math.random() * 0.5 : 0);
  }
  function ignite(v, fuse) {
    if (v._maxV0 === undefined) v._maxV0 = v.maxV === undefined ? null : v.maxV;
    v.onFire = fuse || (v.kind === 'bike' ? 0 : 4 + Math.random() * 3.5); v.fireT = 0; v.maxV = 5;
    if (v.kind === 'bike') { v.hp = 0; v.onFire = 0; v.burnt = true; if (v.wreck) v.wreck(); return; } // a bicycle just breaks
    const P = G.Player;
    if (P && P.vehicle === v && !fuse) G.toast('O veículo está pegando fogo! SAI AGORA!', 2.5);
    if (v.mode === 'traffic' || v.mode === 'drive') { // the driver bails out and runs
      v.mode = 'parked'; v.touched = true; v.pg = G.smoothGround(v.x, v.z); v.vx = Math.sin(v.h) * (v.vf || 0) * 0.6; v.vz = Math.cos(v.h) * (v.vf || 0) * 0.6;
      if (v.rider) v.rider.visible = false; v.fs = null; v.hs = null;
      if (G.carjack && G.carjack.throwDriver && Math.hypot(v.x - G.player.x, v.z - G.player.z) < 90) { const lx = Math.cos(v.h), lz = -Math.sin(v.h); G.carjack.throwDriver(v.x + lx * 1.8, v.y + 0.2, v.z + lz * 1.8, lx * 3, lz * 3, null, 0.6); }
    }
    if (v.cop) v.ps = 'stopped';
  }
  function explodeV(v) {
    if (v.burnt) return;
    v.burnt = true; v.onFire = 0; v.wreckT = 0; v.hp = Math.min(v.hp, 0);
    const P = G.Player, x = v.x, y = v.y, z = v.z;
    if (P && P.vehicle === v) { // thrown out by the blast
      G.Veh.exit(v); P.exitVehicle({ x: x + Math.cos(v.h) * 2.2, z: z - Math.sin(v.h) * 2.2, h: v.h, swim: false });
      if (G.People && G.People.startFall) { G.People.startFall(P, Math.cos(v.h) * 8, -Math.sin(v.h) * 8); P.fall.vy = 6; P.fall.lie = 3; }
      G.sfx.engine(false);
    }
    if (v.kind === 'car' && v.k != null) { if (!v.origCol && G.Veh.inst) { G.Veh.inst.IB.getColorAt(v.k, _c); v.origCol = '#' + _c.getHexString(); } G.Veh.recolor(v, '#1b1a19'); v.glassBroken = 2; if (v.det) { const m = v.det.body.material; m.color.set(0x1b1a19); m.roughness = 1; m.metalness = 0.1; if ('clearcoat' in m) m.clearcoat = 0; v.det.glass.visible = v.det.lights.visible = false; } }
    if (v.wreck) v.wreck();
    if (v.trailer && v.trailer.wreck) v.trailer.wreck();
    if (v.cop) v.ps = 'stopped';
    v.mode = 'parked'; v.touched = true; v.pg = G.smoothGround(x, z);
    const s = v.kind === 'bus' || v.kind === 'truck' ? 1.5 : v.kind === 'moto' ? 0.6 : 1;
    fireball(x, y + 0.6, z, s);
    if (G.Combat && G.Combat.explode) G.Combat.explode(new T.Vector3(x, y + 0.8, z), v.lastHitBy === 'player' ? 'player' : v.lastHitBy || null);
    else { G.sfx.play('crash', 1); G.shake(0.8); }
    // a wreck the size of the vehicle is lighter now; give it a hop
    v.vy = Math.max(v.vy || 0, v.kind === 'bus' || v.kind === 'truck' ? 2.5 : 5.5); v.air = 0.05; v.spin = (v.spin || 0) + (Math.random() - 0.5) * 2;
  }
  function repair(v) {
    v.hp = v.hpMax; v.onFire = 0; v.burnt = false; v.glassBroken = 0;
    if (v._maxV0 !== undefined) { if (v._maxV0 === null) delete v.maxV; else v.maxV = v._maxV0; v._maxV0 = undefined; } else if (v.kind === 'car') delete v.maxV;
    if (v.det) attach(v); if (v.dents) { v.dents = null; v.crF = v.crB = 0; crush(v); }
    if (v.kind === 'car' && v.origCol && !v.cop) G.Veh.recolor(v, v.origCol);
    v.origCol = null; v.wreckT = 0;
  }
  // loose parts: a bumper bar in the car's colour and a few dark plastic bits; 14 meshes at most, one shared geometry each
  const DEB = []; let debG = null, debM = null, debI = 0;
  function debris(v, x, z, nx, nz, sp) {
    if (!debG) {
      // the bumper is one bent skin (hollow behind, torn at one end); the bits are splinters
      const g = new T.PlaneGeometry(1.6, 0.34, 18, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), e = Math.abs(x) / 0.8; p.setXYZ(i, x * (1 - 0.06 * e * e), y * (x > 0.62 ? 0.75 + Math.sin(y * 40) * 0.2 : 1) - 0.03 * e * e, -0.3 * Math.pow(e, 2.6) - 0.12 * Math.pow(Math.abs(y) / 0.17, 2.4)); } g.computeVertexNormals();
      const h = new T.IcosahedronGeometry(0.15, 0), q = h.attributes.position; for (let i = 0; i < q.count; i++) q.setXYZ(i, q.getX(i) * 1.25, q.getY(i) * 0.16, q.getZ(i) * (0.55 + q.getX(i) * 2)); h.computeVertexNormals(); debG = [g, h]; debM = new T.MeshStandardMaterial({ color: 0x17181a, roughness: 0.8 }); }
    const near = DEB.some((d) => d.t < 4 && d.v === v && d.big), n = sp > 16 ? 4 : 2; if (G.Veh.inst && v.k != null) G.Veh.inst.IB.getColorAt(v.k, _c); else _c.set(0x888888);
    for (let i = near ? 1 : 0; i < n; i++) {
      const big = i === 0; let d = DEB.find((q) => q.t >= 9 && q.big === big); if (!d) { if (DEB.length < 14) { d = { m: new T.Mesh(debG[big ? 0 : 1], big ? new T.MeshStandardMaterial({ roughness: 0.4, metalness: 0.25, side: T.DoubleSide }) : debM), big, t: 9 }; d.m.castShadow = true; G.scene.add(d.m); DEB.push(d); } else d = DEB.filter((q) => q.big === big).sort((p, q) => q.t - p.t)[0]; } if (!d) continue;
      if (big) d.m.material.color.copy(_c); d.v = v; d.t = 0; d.r = 0; d.m.visible = true; d.m.scale.setScalar(1); d.m.position.set(x + nx * 0.2, v.y + 0.45, z + nz * 0.2); d.m.rotation.set(0, v.h, 0);
      const k = 1.5 + Math.random() * 2.5; d.vx = (v.vx || 0) * 0.45 + nz * (Math.random() - 0.5) * 5 + nx * k * 0.4; d.vz = (v.vz || 0) * 0.45 - nx * (Math.random() - 0.5) * 5 + nz * k * 0.4; d.vy = 2 + Math.random() * 2.5; d.w = (Math.random() - 0.5) * 12; d.w2 = (Math.random() - 0.5) * 10;
    }
  }
  function stepDebris(dt) {
    for (const d of DEB) {
      if (d.t >= 9) continue; d.t += dt; const m = d.m, p = m.position; if (d.t >= 9) { m.visible = false; continue; } if (d.t > 8.4) m.scale.setScalar((9 - d.t) / 0.6 + 0.01); if (d.r) continue;
      d.vy -= 16 * dt; p.x += d.vx * dt; p.y += d.vy * dt; p.z += d.vz * dt; m.rotation.y += d.w * dt; m.rotation.x += d.w2 * dt; const g = G.ground(p.x, p.z) + (d.big ? 0.09 : 0.03);
      if (p.y < g) { p.y = g; d.vy = d.vy < -1.5 ? -d.vy * 0.35 : 0; d.vx *= 0.6; d.vz *= 0.6; d.w *= 0.5; d.w2 *= 0.4; if (Math.hypot(d.vx, d.vz) < 0.25 && !d.vy) { d.r = 1; m.rotation.x = d.big ? Math.PI / 2 : 0; } }
    }
  }
  // impacts from vehicles.js physics (substeps: keep the strongest hit of a short window)
  function onImpact(v, sp, x, z, other) {
    if (!v || v.fake || v.cj || v.kind === 'jet') return;
    init(v); const t = G.clock || 0;
    if (t - (v._impT || -9) < 0.2 && sp < (v._impS || 0) * 1.3) return;
    v._impT = t; v._impS = sp;
    if (v.onHit) v.onHit(sp, other);
    if (sp < 4.5) return;
    const m = v.mass || 1, om = other ? other.mass || 1 : 1.5, k = Math.min(2, om / m) * (v.kind === 'moto' || v.kind === 'bike' ? 2 : 1);
    // crashes wear the car down little by little: dents, glass, smoke; only bullets, fire and bombs can blow it up
    const mine = v.mode === 'player', two = v.kind === 'moto' || v.kind === 'bike', dmg = Math.min(Math.pow(Math.max(0, sp - 6), 1.35) * (mine ? 2.1 : 0.7) * k, Math.max(0, (v.hp || 1000) - (two ? 60 : 130)));
    if (v.kind === 'car') {
      const P = G.player, near = Math.hypot(v.x - P.x, v.z - P.z) < 110;
      if (near) { const dx = v.x - x, dz = v.z - z, l = Math.hypot(dx, dz) || 1; dent(v, x, v.y + 0.62 * (v.sc ? v.sc[1] : 1), z, dx / l, dz / l, Math.min(0.5, (sp - 3) * 0.034), 0.55 + Math.min(0.75, sp * 0.036)); if (sp > 9) debris(v, x, z, dx / l, dz / l, sp); }
      if (sp > 9.5 && !v.glassBroken) { v.glassBroken = 1; if (v.det) showGlass(v.det.glass, v); if (near && G.Combat) G.Combat.sparks(_p.set(v.x, v.y + 1.1, v.z), 14, _n.set(0, 1, 0), '#cfe8ff', 2.5); }
      if (sp > 17 && v.glassBroken === 1) { v.glassBroken = 2; if (v.det) showGlass(v.det.glass, v); }
    }
    if (sp > 9 && G.Combat && G.Combat.sparks && Math.hypot(v.x - G.player.x, v.z - G.player.z) < 60) G.Combat.sparks(_p.set(x, v.y + 0.5, z), Math.min(24, sp | 0), _n.set(0, 0.6, 0), '#ffcf70', 3 + sp * 0.1);
    damage(v, dmg, _p.set(x, v.y + 0.6, z), { src: v.mode === 'player' || (other && other.mode === 'player') ? 'player' : null });
  }
  // engine / smoke positions in vehicle-local coordinates
  const HOOD = { car: [0, 0.95, 1.75], moto: [0, 0.6, 0.1], bike: [0, 0.6, 0], bus: [0, 2.0, -5.6], tractor: [0, 1.3, 1.1], truck: [0, 1.9, 3.1], trailer: [0, 2, 0] };
  function local(v, lx, ly, lz) { const s = v.sc || [1, 1, 1], c = Math.cos(v.h), sn = Math.sin(v.h), a = lx * s[0], b = lz * s[2]; return _p.set(v.x + a * c + b * sn, v.y + ly * s[1], v.z - a * sn + b * c); }
  function updateDamage(dt) {
    const P = G.player;
    for (const v of G.Veh.list) { if (v.hp != null && !tracked.has(v)) init(v); }
    for (const v of tracked) {
      // teleported (recycled to a new spot / new traffic car) → fresh vehicle
      if (Math.abs(v.x - v._lx) + Math.abs(v.z - v._lz) > 30 && (v.hp < v.hpMax || v.burnt || v.det || v.dents) && !(G.Player && G.Player.vehicle === v && !v.burnt && !v.onFire)) repair(v);
      v._lx = v.x; v._lz = v.z;
      if (v.hidden) continue;
      const d = Math.abs(v.x - P.x) + Math.abs(v.z - P.z), vis = d < 260, H = v.hood || HOOD[v.kind] || HOOD.car;
      if (v.onFire > 0) {
        v.fireT += dt; v.onFire -= dt;
        if (vis) { const p = local(v, H[0], H[1], H[2]), sz = v.kind === 'bus' || v.kind === 'truck' ? 1.8 : v.kind === 'moto' ? 0.6 : 1.1; const nf = dt * 70 * sz; for (let k = 0; k < (nf | 0) + (Math.random() < nf % 1 ? 1 : 0); k++) flame(p.x, p.y, p.z, sz); if (Math.random() < dt * 12) smokePuff(p.x, p.y + 1.6, p.z, true, sz * 1.2); }
        if (G.Player && G.Player.vehicle === v && Math.random() < dt * 0.8) G.toast('SAI DO VEÍCULO! Vai explodir!', 1.2);
        if (v.onFire <= 0) explodeV(v);
        continue;
      }
      if (v.burnt) { // smouldering wreck
        v.wreckT = (v.wreckT || 0) + dt;
        if (vis && v.wreckT < 45) { const p = local(v, H[0], H[1] * 0.8, H[2] * 0.5); if (v.wreckT < 14 && Math.random() < dt * 22) flame(p.x, p.y, p.z, 0.9 * (1 - v.wreckT / 14)); if (Math.random() < dt * (v.wreckT < 14 ? 7 : 3)) smokePuff(p.x, p.y + 0.6, p.z, true, 1.2); }
        continue;
      }
      const f = v.hp / v.hpMax;
      if (f < 0.45 && vis) { const p = local(v, H[0], H[1], H[2]), rate = f < 0.2 ? 9 : 4; if (Math.random() < dt * rate) smokePuff(p.x, p.y, p.z, f < 0.2, v.kind === 'bus' || v.kind === 'truck' ? 1.4 : 1); }
      if (v.kind === 'car' && f < 0.45 && v.mode === 'player') v.maxV = (G.Drive ? G.Drive.CARS[v.type || 0].top / 3.6 : 47) * (0.55 + f); else if (v.kind === 'car' && v.maxV && !v.onFire) delete v.maxV;
    }
  }

  // ---------------------------------------------------------------- drive-by
  const DB = { cd: 0, reload: 0, toastT: 0, HIT: null, on: false };
  const WPREF = ['uzi', 'taurus', 'glock'];
  function driveByOK() {
    const P = G.Player, v = P && P.vehicle;
    return !!(v && v.mode === 'player' && !v.fake && !v.cj && v.kind !== 'jet' && G.Combat && !(G.carjack && G.carjack.busy()) && !(G.Health && G.Health.dead) && G.Veh.list.includes(v));
  }
  const MUZ = { car: [0.98, 1.18, 0.1], moto: [0.38, 1.35, 0.15], bike: [0.38, 1.4, 0.1], bus: [1.38, 2.3, 5.0], truck: [1.3, 2.2, 2.7] };
  function updateDriveBy(dt) {
    const ok = driveByOK(); if (ok !== DB.on) { DB.on = ok; document.body.classList.toggle('vdb', ok); }
    DB.cd -= dt; DB.toastT -= dt;
    if (!ok) return;
    if (G.Player.vehicle.tiro) return G.Player.vehicle.tiro(dt, G.Combat.state.fireHeld); // [frota] vehicles with their own gun
    const S = G.Combat.state, W = G.Combat.W, own = G.Combat.owned(), P = G.Player, v = P.vehicle;
    if (DB.reload > 0) { DB.reload -= dt; if (DB.reload <= 0) { const a = own[DB.wid]; if (a) { const n = Math.min(W[DB.wid].mag - a.mag, a.res); a.mag += n; a.res -= n; } } return; }
    if (!S.fireHeld || DB.cd > 0) return;
    const wid = WPREF.find((id) => own[id] && (own[id].mag > 0 || own[id].res > 0));
    if (!wid) { if (DB.toastT <= 0) { G.toast('Sem munição — passe na Loja de Armas', 1.4); DB.toastT = 2; G.Combat.sound && G.Combat.sound('click'); } DB.cd = 0.3; return; }
    const w = W[wid], a = own[wid]; DB.wid = wid;
    if (a.mag <= 0) { DB.reload = w.reload * 1.25; G.toast('Recarregando…', 1); return; }
    // target: soft auto-aim in the half-space the camera looks at
    const yaw = G.cam.yaw, c = Math.cos(v.h), sn = Math.sin(v.h);
    let best = null, bs = 1e9;
    const consider = (o, x, y, z, threat) => {
      const dx = x - v.x, dz = z - v.z, d = Math.hypot(dx, dz); if (d > Math.min(w.range, 55) || d < 1.5) return;
      const an = Math.abs(G.angD(yaw, Math.atan2(dx, dz))); if (an > 1.75) return;
      const sc = d + an * 14 - threat * 12; if (sc < bs && G.rayCols(v.x, v.y + 1.3, v.z, x, y, z) > 0.97) { bs = sc; best = { o, x, y, z }; }
    };
    const TL = G.Combat.targetsList ? G.Combat.targetsList() : [];
    for (const t of TL) consider(t.o, t.x, t.y, t.z, t.threat || 0);
    for (const o of G.Veh.list) if (o.cop && !o.hidden && !o.burnt && o !== v) consider(o, o.x, o.y + 1.1, o.z, G.wanted ? 1.5 : 0);
    // muzzle on the side of the target (driver window by default)
    let side = 1, aim;
    if (best) { const lx = (best.x - v.x) * c - (best.z - v.z) * sn; side = lx >= 0 ? 1 : -1; aim = _a.set(best.x, best.y, best.z); }
    else { const lx = Math.sin(yaw) * c - Math.cos(yaw) * sn; side = lx >= 0 ? 1 : -1; aim = _a.set(v.x + Math.sin(yaw) * 30, v.y + 1.2, v.z + Math.cos(yaw) * 30); }
    const M = v.muz || MUZ[v.kind] || MUZ.car, mz = local(v, side * M[0], M[1], M[2]).clone();
    const dir = _d.subVectors(aim, mz).normalize(), spr = w.spread * 2.2 + Math.min(0.03, Math.abs(v.vf || 0) * 0.0012);
    dir.x += (Math.random() - 0.5) * 2 * spr; dir.y += (Math.random() - 0.5) * 2 * spr; dir.z += (Math.random() - 0.5) * 2 * spr; dir.normalize();
    G.Combat.shot(mz, dir.clone(), w, 'player', { tracer: 0.6 });
    const HIT = DB.HIT; if (HIT && (HIT.kind === 'ped' || HIT.kind === 'cop' || HIT.kind === 'extra') && G.Combat.hitMarker) G.Combat.hitMarker(HIT.obj && HIT.obj.dead);
    G.Combat.muzzleFlash(mz, dir, 0.42); G.Combat.gunSound(w, mz.x, mz.y, mz.z, true);
    a.mag--; DB.cd = 1 / w.rate * (w.auto ? 1 : 1.25); G.shake(0.06);
    if (G.crime) G.crime(0.2, 'shoot', { x: v.x, z: v.z, wit: G.Combat.witnesses ? G.Combat.witnesses(v.x, v.z, 45) : 1 });
    if (G.Police && G.Police.provoke) G.Police.provoke(v.x, v.z);
    if (G.Combat.panic) G.Combat.panic(v.x, v.z, 50, 'player');
    if (a.mag === 0 && a.res > 0) DB.reload = w.reload * 1.25;
  }

  // ---------------------------------------------------------------- module
  G.register({
    name: 'vdamage', label: 'Enchendo os tanques…',
    init() {
      SMOKE = makeSystem(360, false); FIRE = makeSystem(320, true);
      G.Veh.ARM = ARM; G.Veh.blindagem = quanto; G.Veh.damage = damage; G.Veh.onImpact = onImpact; G.Veh.ignite = ignite; G.Veh.explodeV = explodeV; G.Veh.repair = repair; G.Veh.semMalha = attach; G.Veh.fx = { smokePuff, flame, fireball };
      G.driveByOK = driveByOK;
      G.Veh.fxStep = (dt, n) => { for (let k = 0; k < n; k++) { updateDamage(dt); stepSystem(SMOKE, dt, 0.25, 0.9); stepSystem(FIRE, dt, 2.2, 1.4); } };
      if (G.Combat && G.Combat.trace) { DB.HIT = G.Combat.trace(new T.Vector3(0, -500, 0), new T.Vector3(0, -1, 0), 0.01, 'player'); }
      const st = document.createElement('style');
      st.textContent = 'body.vdb #cbFire{right:112px;bottom:196px;width:76px;height:76px}@media (max-height:560px){body.vdb #cbFire{right:134px;bottom:62px;width:56px;height:56px}}body.vdb #cbAim,body.vdb #cbWhl{display:none!important}';
      document.head.appendChild(st);
      // harness tests: ?vdmg=dent|fire|boom (nearest parked car to the camera target)
      const t = QS.get('vdmg');
      if (t) G.vdmgTest = t;
    },
    update(dt) {
      if (!SMOKE) return;
      if (G.vdmgTest && (G.clock || 0) > 0.05 && !G.vdmgDone) runTest();
      updateDamage(dt); syncDet(); stepDebris(dt); updateDriveBy(dt);
      const r = G.renderer; if (r) { const H = r.domElement.height; SMOKE.m.uniforms.uScale.value = FIRE.m.uniforms.uScale.value = H * 0.5 / Math.tan(G.camera.fov * Math.PI / 360); }
      stepSystem(SMOKE, dt, 0.25, 0.9); stepSystem(FIRE, dt, 2.2, 1.4);
    },
  });
  function runTest() {
    G.vdmgDone = true; const s = (QS.get('shot') || '').split(',').map(Number), tx = s[3] || G.player.x, tz = s[5] || G.player.z;
    const L = G.Veh.list.filter((v) => v.kind === (QS.get('vkind') || 'car') && !v.hidden).sort((a, b) => Math.hypot(a.x - tx, a.z - tz) - Math.hypot(b.x - tx, b.z - tz));
    const v = L[0]; if (!v) return; G.vdmgV = v;
    if (v.mode === 'traffic' || v.mode === 'drive') { v.mode = 'parked'; v.vf = 0; v.vx = v.vz = 0; v.fs = null; v.hs = null; }
    const c = Math.cos(v.h), sn = Math.sin(v.h), at = (lx, lz) => [v.x + lx * c + lz * sn, v.z - lx * sn + lz * c];
    if (G.vdmgTest === 'dent' || G.vdmgTest === 'smoke') { const [x1, z1] = at(0.3, 2.35), [x2, z2] = at(0.95, -0.6); onImpact(v, 18, x1, z1, null); v._impT = -9; onImpact(v, 13, x2, z2, null); damage(v, 0, null, { glass: true }); if (G.vdmgTest === 'smoke') { damage(v, v.hpMax * 0.7); for (let k = 0; k < 60; k++) { updateDamage(1 / 30); stepSystem(SMOKE, 1 / 30, 0.25, 0.9); } } }
    if (G.vdmgTest === 'fire') { damage(v, v.hp + 10); v.onFire = 99; for (let k = 0; k < 40; k++) { updateDamage(1 / 30); stepSystem(SMOKE, 1 / 30, 0.25, 0.9); stepSystem(FIRE, 1 / 30, 2.2, 1.4); } }
    if (G.vdmgTest === 'boom') { damage(v, v.hp + 10); v.onFire = 0.01; updateDamage(0.02); for (let k = 0; k < 10; k++) { stepSystem(SMOKE, 1 / 30, 0.25, 0.9); stepSystem(FIRE, 1 / 30, 2.2, 1.4); } }
    if (G.vdmgTest === 'wreck') { damage(v, v.hp + 10); v.onFire = 0.01; updateDamage(0.02); for (let k = 0; k < 200; k++) { updateDamage(1 / 30); stepSystem(SMOKE, 1 / 30, 0.25, 0.9); stepSystem(FIRE, 1 / 30, 2.2, 1.4); } v.vy = 0; v.y = G.ground(v.x, v.z); v.spin = 0; }
  }
})();

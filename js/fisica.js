// ============================================================================
// SOLMAR CITY — fisica.js (owner: lead)
//  * ragdoll: hits, shots, explosions and falls move a real 14-joint body (verlet) that
//    collides with ground, walls, stairs and cars; the living blend into a get-up.
//  * rigid bodies: lamp posts, bins and hydrants break off when a car hits them and tumble;
//    footballs, crates and cones can be kicked, shot, blown up.
//  * standing on things: walls, car roofs, crates (G.standY).
// ============================================================================
(function () {
  const G = window.G, T = G.T, F = (G.Fis = {}), V = () => new T.Vector3(), QN = () => new T.Quaternion(), cl = G.clamp;
  const _a = V(), _b = V(), _c = V(), _d = V(), _q = QN(), _q2 = QN(), _m = new T.Matrix4();
  const inside = (c, x, z, m = 0) => { if (c.rot) { const q = c.rot, rx = x - q.cx, rz = z - q.cz; return Math.abs(rx * q.c - rz * q.s) < q.hw + m && Math.abs(rx * q.s + rz * q.c) < q.hd + m; } return x > c.x0 - m && x < c.x1 + m && z > c.z0 - m && z < c.z1 + m; };
  F.inside = inside;
  // highest surface under (x, z) that can be reached from height y (ground, wall tops, low roofs, cars)
  G.standY = (x, z, y, step = 0.38) => {
    let h = G.ground(x, z);
    for (const c of G.colsNear(x, z)) {
      // Valid fine colliders come from real packed mesh parts, including towers
      // higher than 60 m. Keep the old height guard for coarse/sentinel boxes.
      const fineReal = c.fino && Number.isFinite(c.h) && Number.isFinite(c.y0) && c.h >= c.y0;
      if (c.h <= y + step && c.h > h && (c.h - c.y0 < 60 || fineReal) && inside(c, x, z, 0.04)) h = c.h;
    }
    if (G.Veh) for (const v of G.Veh.list) { if (v.hidden || v.kind !== 'car' || Math.abs(v.x - x) > 3.4 || Math.abs(v.z - z) > 3.4 || (G.Player && G.Player.vehicle === v)) continue; const dx = x - v.x, dz = z - v.z, s = Math.sin(v.h), c = Math.cos(v.h), lf = dx * s + dz * c, lr = dx * c - dz * s; if (Math.abs(lf) < (v.hl || 2.3) && Math.abs(lr) < (v.hw || 0.95)) { const t = v.y + (Math.abs(lf) < (v.hl || 2.3) * 0.45 ? 1.42 : 0.95) * ((v.sc && v.sc[1]) || 1); if (t <= y + step && t > h) h = t; } }
    return h;
  };

  // ================================================================ ragdoll
  // joints
  const J = ['Head', 'Neck', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot'];
  const RAD = [0.11, 0.09, 0.09, 0.09, 0.055, 0.055, 0.05, 0.05, 0.11, 0.11, 0.07, 0.07, 0.06, 0.06];
  // [i, j, kind] kind 0 rigid, 1 = minimum distance only (factor of the rest length)
  const LINK = [[2, 3], [8, 9], [2, 8], [3, 9], [2, 9], [3, 8], [1, 2], [1, 3], [1, 8], [1, 9], [0, 1], [2, 4], [3, 5], [4, 6], [5, 7], [8, 10], [9, 11], [10, 12], [11, 13]];
  const MINL = [[0, 2, 0.82], [0, 3, 0.82], [0, 8, 0.86], [0, 9, 0.86], [2, 6, 0.42], [3, 7, 0.42], [8, 12, 0.5], [9, 13, 0.5], [10, 11, 0.6], [12, 13, 0.5], [4, 8, 0.55], [5, 9, 0.55], [1, 10, 0.62], [1, 11, 0.62]];
  const rags = (F.rags = []);
  const basis = (r, out) => { const p = r.p; _a.set((p[6] + p[9]) / 2 - (p[24] + p[27]) / 2, (p[7] + p[10]) / 2 - (p[25] + p[28]) / 2, (p[8] + p[11]) / 2 - (p[26] + p[29]) / 2).normalize(); _b.set(p[24] - p[27] + (p[6] - p[9]) * 0.5, p[25] - p[28] + (p[7] - p[10]) * 0.5, p[26] - p[29] + (p[8] - p[11]) * 0.5); _b.addScaledVector(_a, -_b.dot(_a)).normalize(); _c.crossVectors(_b, _a).normalize(); _m.makeBasis(_b, _a, _c); return out.setFromRotationMatrix(_m); };
  function make(o, c, ix, iy, iz) {
    const bm = G.People.boneMap(c.model); for (const k of J) if (!bm[k]) return null; if (!bm.Hips) return null;
    c.root.updateMatrixWorld(true); const r = { o, c, bm, p: new Float64Array(42), q: new Float64Array(42), len: [], min: [], t: 0, still: 0, sleep: false, w: 1, st: 'on', y: o.y || 0 };
    J.forEach((k, i) => { bm[k].getWorldPosition(_a); if (i === 0) _a.y += 0.1; r.p[i * 3] = _a.x; r.p[i * 3 + 1] = _a.y; r.p[i * 3 + 2] = _a.z; });
    const D = (i, j) => Math.hypot(r.p[i * 3] - r.p[j * 3], r.p[i * 3 + 1] - r.p[j * 3 + 1], r.p[i * 3 + 2] - r.p[j * 3 + 2]); for (const [i, j] of LINK) r.len.push(D(i, j)); r.full = {}; r.full.arm = r.len[11] + r.len[13]; r.full.leg = r.len[15] + r.len[17];
    MINL.forEach(([i, j, k]) => { let L = D(i, j); if (i === 2 || i === 3) L = j > 5 ? r.full.arm : L; if (i === 8 || i === 9) L = r.full.leg; if (i > 9) L = 0.16; r.min.push(i > 9 ? L * k * 1.4 : L * k); });
    const dt = 1 / 60, top = (r.p[1] - o.y) || 1.7; for (let i = 0; i < 14; i++) { const hk = 0.55 + 0.75 * cl((r.p[i * 3 + 1] - o.y) / top, 0, 1), jx = (Math.random() - 0.5) * 0.7, jz = (Math.random() - 0.5) * 0.7; r.q[i * 3] = r.p[i * 3] - (ix * hk + jx) * dt; r.q[i * 3 + 1] = r.p[i * 3 + 1] - iy * (0.8 + 0.3 * Math.random()) * dt; r.q[i * 3 + 2] = r.p[i * 3 + 2] - (iz * hk + jz) * dt; }
    // rest references: world rotation of every driven bone against its joint direction
    r.b0 = basis(r, QN()).invert(); r.hq = bm.Hips.getWorldQuaternion(QN()); const mid = _d.set((r.p[24] + r.p[27]) / 2, (r.p[25] + r.p[28]) / 2, (r.p[26] + r.p[29]) / 2); bm.Hips.getWorldPosition(_a); r.ho = _a.clone().sub(mid).applyQuaternion(r.b0);
    r.lim = [['LeftArm', 2, 4], ['LeftForeArm', 4, 6], ['RightArm', 3, 5], ['RightForeArm', 5, 7], ['LeftUpLeg', 8, 10], ['LeftLeg', 10, 12], ['RightUpLeg', 9, 11], ['RightLeg', 11, 13], ['Neck', 1, 0]].map(([n, i, j]) => ({ b: bm[n], i, j, q0: bm[n].getWorldQuaternion(QN()), d0: new T.Vector3(r.p[j * 3] - r.p[i * 3], r.p[j * 3 + 1] - r.p[i * 3 + 1], r.p[j * 3 + 2] - r.p[i * 3 + 2]).normalize().applyQuaternion(r.b0) }));
    // the pose is written after whatever the caller's mixer does
    r.up = c.mix.update; c.mix.update = function (dt) { return after(r, dt); }; c.rag = r; rags.push(r); return r;
  }
  function release(r) { r.c.mix.update = r.up; r.c.rag = null; const i = rags.indexOf(r); if (i >= 0) rags.splice(i, 1); }
  function after(r, dt) {
    if (r.st === 'on') { if (!r.o.fall) { release(r); return r.c.mix.update(dt); } write(r); return; }
    // getting up: run the clip, blend out of the last ragdoll pose
    r.up.call(r.c.mix, dt); r.w -= dt / 0.5; if (r.w <= 0 || !r.snap) { if (!r.o.fall) release(r); return; } const k = r.w * r.w * (3 - 2 * r.w); for (const s of r.snap) { s.b.quaternion.slerp(s.q, k); } const hb = r.bm.Hips; hb.position.lerp(r.hp, k);
  }
  const PT = { x: 0, z: 0 };
  function step(r, dt) {
    const p = r.p, q = r.q, wy = G.waterY(r.o.x, r.o.z); r.t += dt; let mv = 0;
    for (let i = 0; i < 14; i++) { const a = i * 3, inW = p[a + 1] < wy, dr = inW ? 0.94 : 0.996; const vx = (p[a] - q[a]) * dr, vy = (p[a + 1] - q[a + 1]) * dr, vz = (p[a + 2] - q[a + 2]) * dr; q[a] = p[a]; q[a + 1] = p[a + 1]; q[a + 2] = p[a + 2]; p[a] += cl(vx, -0.4, 0.4); p[a + 1] += cl(vy, -0.5, 0.4) - (inW ? -1.2 : 13) * dt * dt; p[a + 2] += cl(vz, -0.4, 0.4); mv += Math.abs(vx) + Math.abs(vy) + Math.abs(vz); }
    for (let it = 0; it < 7; it++) {
      for (let k = 0; k < LINK.length; k++) { const a = LINK[k][0] * 3, b = LINK[k][1] * 3, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5, f = (d - r.len[k]) / d * 0.5; p[a] += dx * f; p[a + 1] += dy * f; p[a + 2] += dz * f; p[b] -= dx * f; p[b + 1] -= dy * f; p[b + 2] -= dz * f; }
      for (let k = 0; k < MINL.length; k++) { const a = MINL[k][0] * 3, b = MINL[k][1] * 3, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5; if (d >= r.min[k]) continue; const f = (d - r.min[k]) / d * 0.35; p[a] += dx * f; p[a + 1] += dy * f; p[a + 2] += dz * f; p[b] -= dx * f; p[b + 1] -= dy * f; p[b + 2] -= dz * f; }
      if (it % 3 === 0) hinges(r);
      // ground + walls
      for (let i = 0; i < 14; i++) { const a = i * 3, g = r.gy[i] + RAD[i]; if (p[a + 1] < g) { const pen = g - p[a + 1]; p[a + 1] = g; const fr = Math.min(1, 0.22 + pen * 6); q[a] += (p[a] - q[a]) * fr; q[a + 2] += (p[a + 2] - q[a + 2]) * fr; if (q[a + 1] < p[a + 1] - 0.03) q[a + 1] = p[a + 1] - 0.0; } }
    }
    for (const i of [0, 2, 3, 8, 9, 10, 11, 6, 7]) { const a = i * 3; PT.x = p[a]; PT.z = p[a + 2]; if (G.pushOut(PT, RAD[i] + 0.03, p[a + 1] - 0.05)) { q[a] = p[a] = PT.x; q[a + 2] = p[a + 2] = PT.z; } }
    r.still = mv < 0.05 ? r.still + dt : 0; if (r.still > 0.5 && r.t > 1) r.sleep = true;
  }
  // knees only bend back, elbows only forward
  function hinges(r) { const p = r.p; _a.set((p[6] + p[9]) / 2 - (p[24] + p[27]) / 2, (p[7] + p[10]) / 2 - (p[25] + p[28]) / 2, (p[8] + p[11]) / 2 - (p[26] + p[29]) / 2); _b.set(p[24] - p[27], p[25] - p[28], p[26] - p[29]); _c.crossVectors(_b, _a).normalize(); for (const [h, k, f] of [[8, 10, 12], [9, 11, 13]]) { const a = h * 3, b = k * 3, c = f * 3, mx = (p[a] + p[c]) / 2, my = (p[a + 1] + p[c + 1]) / 2, mz = (p[a + 2] + p[c + 2]) / 2, s = (p[b] - mx) * _c.x + (p[b + 1] - my) * _c.y + (p[b + 2] - mz) * _c.z; if (s < 0.02) { const e = (0.02 - s) * 0.4; p[b] += _c.x * e; p[b + 1] += _c.y * e; p[b + 2] += _c.z * e; p[c] -= _c.x * e * 0.5; p[c + 1] -= _c.y * e * 0.5; p[c + 2] -= _c.z * e * 0.5; } } }
  const setW = (b, qw) => { b.parent.getWorldQuaternion(_q2); b.quaternion.copy(_q2.invert().multiply(qw)); b.updateMatrixWorld(true); }, B = QN(), W = QN(), R = QN();
  function write(r) {
    const { bm, p, c } = r; c.root.updateMatrixWorld(true); basis(r, B); // hips + torso
    _d.set((p[24] + p[27]) / 2, (p[25] + p[28]) / 2, (p[26] + p[29]) / 2).add(_a.copy(r.ho).applyQuaternion(B)); bm.Hips.parent.worldToLocal(_d); bm.Hips.position.copy(_d); W.copy(B).multiply(r.b0).multiply(r.hq); setW(bm.Hips, W);
    for (const l of r.lim) { _a.copy(l.d0).applyQuaternion(B); _b.set(p[l.j * 3] - p[l.i * 3], p[l.j * 3 + 1] - p[l.i * 3 + 1], p[l.j * 3 + 2] - p[l.i * 3 + 2]).normalize(); R.setFromUnitVectors(_a, _b); W.copy(R).multiply(B).multiply(r.b0).multiply(l.q0); setW(l.b, W); }
  }
  // called instead of the old fall; returns undefined when this body is not simulated
  F.fall = (o, c, dt) => {
    const f = o.fall; if (!f) return undefined; let r = c.rag; if (r && r.st === 'up') return upd(o, c, r, dt);
    if (!r) { if (f.noRag) return undefined; const cam = G.camera.position, d = Math.hypot(o.x - cam.x, o.z - cam.z); if (d > 60 || !c.root.visible) { f.noRag = 1; return undefined; } if (rags.length > 9) { const old = rags.filter((q) => q.sleep && q.o.dead).sort((a, b) => b.t - a.t)[0]; if (old) old.o.fall && (old.o.fall.noRag = 1), release(old); else { f.noRag = 1; return undefined; } }
      c.root.rotation.x = 0; c.root.rotation.z = 0; c.root.position.set(o.x, o.y || G.ground(o.x, o.z), o.z); c.root.rotation.y = o.h; r = make(o, c, f.vx || 0, (f.vy || 1) * 0.75 + 0.6, f.vz || 0); if (!r) { f.noRag = 1; return undefined; } f.ang = -1.57; r.gy = new Float64Array(14); }
    f.t += dt; const p = r.p;
    if (!r.sleep) { for (let i = 0; i < 14; i++) r.gy[i] = G.standY(p[i * 3], p[i * 3 + 2], p[i * 3 + 1], 0.12); r.acc = Math.min(0.05, (r.acc || 0) + dt); while (r.acc >= 1 / 60) { step(r, 1 / 60); r.acc -= 1 / 60; } if (Math.abs(p[25] - (r.ly || p[25])) > 1.2 / 60 * 60) void 0; }
    const hx = (p[24] + p[27]) / 2, hz = (p[26] + p[29]) / 2; o.x = hx; o.z = hz; o.y = Math.min(G.standY(hx, hz, (p[25] + p[28]) / 2, 0.1), (p[25] + p[28]) / 2); if (f.vx != null) f.vx = f.vz = 0;
    if (f.lie < 1e8 && f.t > f.lie && (r.sleep || r.still > 0.12 || f.t > f.lie + (o === G.Player ? 0.7 : 1.1))) { // face up or down?
      basis(r, B); _c.set(0, 0, 1).applyQuaternion(B); const back = _c.y > -0.15, hd = Math.atan2(p[0] - hx, p[2] - hz); write(r); o.h = back ? hd + Math.PI : hd; c.root.position.set(o.x, o.y, o.z); c.root.rotation.set(0, o.h, 0); c.root.updateMatrixWorld(true); write(r);
      r.snap = []; c.model.traverse((b) => { if (b.isBone) r.snap.push({ b, q: b.quaternion.clone() }); }); r.hp = r.bm.Hips.position.clone(); r.st = 'up'; r.ut = 0; r.w = 1; return upd(o, c, r, dt); }
    return false;
  };
  function upd(o, c, r, dt) { const U = c.A.getup.getClip().duration; r.ut = (r.ut || 0) + dt * (o === G.Player ? 1.9 : 1.6); for (const q in c.A) { const t = q === 'getup' ? 1 : 0; c.w[q] = t; c.A[q].setEffectiveWeight(t); if (q !== 'idle') c.A[q].timeScale = 0; } c.A.getup.time = cl(r.ut, 0, U - 0.01); o.y += (G.standY(o.x, o.z, o.y + 0.2) - o.y) * Math.min(1, dt * 10); c.root.rotation.x = 0; if (r.ut >= U) { o.fall = null; return true; } return false; }
  // shot while already falling / explosions
  F.push = (o, x, y, z) => { const r = o.c && o.c.rag; if (!r || r.st !== 'on') return false; for (let i = 0; i < 14; i++) { r.q[i * 3] -= x / 60; r.q[i * 3 + 1] -= y / 60; r.q[i * 3 + 2] -= z / 60; } r.sleep = false; r.still = 0; return true; };

  // ================================================================ rigid bodies
  const bodies = (F.bodies = []), MAXB = 26;
  // half = [x, y, z], com = centre of mass above the mesh origin; ball = radius
  F.add = (mesh, o) => { if (bodies.length >= MAXB) { const i = bodies.findIndex((b) => !b.keep); if (i < 0) return null; kill(bodies[i]); } const b = Object.assign({ mesh, p: V(), q: QN(), v: V(), w: V(), half: [0.3, 0.3, 0.3], com: 0.3, m: 10, e: 0.25, fr: 0.6, life: 1e9, t: 0, still: 0 }, o); if (b.ball) { b.I = 0.4 * b.m * b.ball * b.ball; } else { const [x, y, z] = b.half; b.I = b.m * (x * x + y * y + z * z) / 3 * 0.9; } mesh.castShadow = true; mesh.matrixAutoUpdate = true; G.scene.add(mesh); bodies.push(b); return b; };
  function kill(b) { const i = bodies.indexOf(b); if (i >= 0) bodies.splice(i, 1); G.scene.remove(b.mesh); if (b.onKill) b.onKill(); }
  const N = V(), r0 = V(), vc = V(), im = V(), COR = [[-1, -1, -1], [1, -1, -1], [-1, 1, -1], [1, 1, -1], [-1, -1, 1], [1, -1, 1], [-1, 1, 1], [1, 1, 1]];
  function contact(b, n, pen, r) { vc.crossVectors(b.w, r).add(b.v); const vn = vc.dot(n); b.p.addScaledVector(n, Math.max(0, pen - 0.005) * 0.5); if (vn >= 0) return; _a.crossVectors(r, n); const k = 1 / b.m + _a.lengthSq() / b.I, j = -(1 + (vn < -1.2 ? b.e : 0)) * vn / k; im.copy(n).multiplyScalar(j); _b.copy(vc).addScaledVector(n, -vn); const vt = _b.length(); if (vt > 1e-3) { _b.multiplyScalar(1 / vt); _a.crossVectors(r, _b); const kt = 1 / b.m + _a.lengthSq() / b.I; im.addScaledVector(_b, -Math.min(vt / kt, j * b.fr)); } b.v.addScaledVector(im, 1 / b.m); _a.crossVectors(r, im); b.w.addScaledVector(_a, 1 / b.I); if (vn < -2.2 && b.snd && (b.sT || 0) < G.clock) { b.sT = G.clock + 0.18; G.Combat && G.Combat.sound && G.Combat.sound(b.snd, b.p.x, b.p.y, b.p.z, Math.min(1, -vn / 9)); } }
  F.hit = (b, x, y, z, px, py, pz) => { b.sleep = false; b.still = 0; b.v.x += x / b.m; b.v.y += y / b.m; b.v.z += z / b.m; if (px != null) { r0.set(px - b.p.x, py - b.p.y, pz - b.p.z); b.w.add(_a.crossVectors(r0, _b.set(x, y, z)).multiplyScalar(1 / b.I)); } };
  function stepB(b, dt) {
    const wy = G.waterY(b.p.x, b.p.z), wet = b.p.y < wy; b.v.y -= (wet ? (b.float ? -7 : 5) : 15) * dt; const dr = wet ? 2.4 : b.ball ? 0.25 : 0.12; b.v.multiplyScalar(Math.exp(-dr * dt)); b.w.multiplyScalar(Math.exp(-(wet ? 3 : 0.7) * dt)); b.p.addScaledVector(b.v, dt); const wl = b.w.length(); if (wl > 1e-4) { if (wl > 22) b.w.multiplyScalar(22 / wl); _q.setFromAxisAngle(_a.copy(b.w).normalize(), b.w.length() * dt); b.q.premultiply(_q).normalize(); }
    if (b.ball) { const g = G.standY(b.p.x, b.p.z, b.p.y, 0.05), pen = g + b.ball - b.p.y; if (pen > 0) { const e = 0.8; N.set(G.ground(b.p.x - e, b.p.z) - G.ground(b.p.x + e, b.p.z), 2 * e, G.ground(b.p.x, b.p.z - e) - G.ground(b.p.x, b.p.z + e)).normalize(); r0.copy(N).multiplyScalar(-b.ball); contact(b, N, pen, r0); b.v.x *= Math.exp(-0.45 * dt); b.v.z *= Math.exp(-0.45 * dt); }
      PT.x = b.p.x; PT.z = b.p.z; const h = G.pushOut(PT, b.ball, b.p.y); if (h) { b.p.x = PT.x; b.p.z = PT.z; const vn = b.v.x * h.x + b.v.z * h.z; if (vn < 0) { b.v.x -= 1.65 * vn * h.x; b.v.z -= 1.65 * vn * h.z; } } }
    else { for (const c of COR) { r0.set(c[0] * b.half[0], c[1] * b.half[1], c[2] * b.half[2]).applyQuaternion(b.q); const x = b.p.x + r0.x, y = b.p.y + r0.y, z = b.p.z + r0.z, g = G.ground(x, z), pen = g - y; if (pen > 0) contact(b, N.set(0, 1, 0), pen, r0.clone()); }
      PT.x = b.p.x; PT.z = b.p.z; const h = G.pushOut(PT, Math.min(b.half[0], b.half[2]) + 0.05, b.p.y); if (h) { b.p.x = PT.x; b.p.z = PT.z; const vn = b.v.x * h.x + b.v.z * h.z; if (vn < 0) { b.v.x -= 1.3 * vn * h.x; b.v.z -= 1.3 * vn * h.z; } } }
    const e = b.v.lengthSq() + b.w.lengthSq() * 0.2; b.still = e < 0.03 ? b.still + dt : 0; if (b.still > 0.6) { b.sleep = true; b.v.set(0, 0, 0); b.w.set(0, 0, 0); }
  }
  F.blast = (p, R) => { for (const b of bodies) { const d = b.p.distanceTo(p); if (d > R * 1.3) continue; const k = (1 - d / (R * 1.3)) * 15 * b.m; _d.subVectors(b.p, p).normalize(); F.hit(b, _d.x * k, (0.5 + Math.abs(_d.y)) * k, _d.z * k, b.p.x + 0.2, b.p.y - 0.2, b.p.z); } for (const r of rags) { const x = r.p[24] - p.x, z = r.p[26] - p.z, d = Math.hypot(x, z) || 1; if (d < R) { const k = (1 - d / R) * 11; F.push(r.o, x / d * k, k * 0.8, z / d * k); } } if (G.Rua) for (const it of G.Rua.near(p.x, p.z, R * 0.5)) if (Math.hypot(it.x - p.x, it.z - p.z) < R * 0.45) F.breakItem(it, (it.x - p.x) * 3, 4, (it.z - p.z) * 3); };

  // ---------------------------------------------------------------- street furniture that breaks off
  const SPEC = { poste: { m: 70, half: [0.12, 3.2, 0.12], com: 3.1, cost: 0.16 }, poste2: { m: 110, half: [0.15, 4.5, 0.15], com: 4.3, cost: 0.24 }, madeira: { m: 150, half: [0.17, 4.3, 0.17], com: 4.2, cost: 0.34 }, lixeira: { m: 9, half: [0.22, 0.55, 0.22], com: 0.6, cost: 0.02 }, hidrante: { m: 30, half: [0.16, 0.34, 0.16], com: 0.35, cost: 0.07 } };
  F.breakItem = (it, vx, vy, vz) => {
    const S = SPEC[it.k]; if (!S || it.gone) return 0;
    it.gone = 1; if (it.col) { it.colH = it.col.h; it.col.h = -999; } G.Rua.refresh();
    // The visual leak is independent of whether a loose rigid-body slot is available.
    if (it.k === 'hidrante') F.jets.push({ x: it.x, y: it.y, z: it.z, t: 16 });
    const K = G.Rua.KINDS[it.k];
    // Keep the intact lamp material untouched; the detached geometry has no emissive lamp face.
    if (K.L && !K.broken) {
      K.broken = K.solid.clone(); const m = K.broken.attributes.aM, c = K.broken.attributes.aCol;
      for (let i = 0; i < m.count; i++) if (m.array[i * 2] === G.Obra.M.neon) { m.array[i * 2] = G.Obra.M.flat; c.array[i * 3] = 66; c.array[i * 3 + 1] = 66; c.array[i * 3 + 2] = 62; }
      m.needsUpdate = c.needsUpdate = true;
    }
    const queueBack = () => { it.back = G.clock + 20; F.back.push(it); };
    const mesh = new T.Mesh(K.broken || K.solid, G.Obra.mats.s);
    const b = F.add(mesh, { m: S.m, half: S.half, com: S.com, snd: 'metal', life: 70, it, onKill: queueBack });
    { const w = G.Player && G.Player.vehicle, meu = w && Math.hypot(w.x - it.x, w.z - it.z) < 9; if (meu && G.sfx) G.sfx.play('crash', it.k === 'lixeira' ? 0.22 : Math.min(0.75, 0.25 + Math.hypot(vx, vz) * 0.02)); else G.Combat && G.Combat.sound && G.Combat.sound('metal', it.x, it.y + 1, it.z, 1); }
    if (!b) { queueBack(); return S.cost; }
    b.q.setFromAxisAngle(_a.set(0, 1, 0), it.h); b.p.set(it.x, it.y + S.com + 0.05, it.z); const sp = Math.hypot(vx, vz), mk = it.k === 'lixeira' || it.k === 'hidrante' ? 0.95 : 0.5; b.v.set(vx * mk, vy + Math.min(4, sp * 0.14), vz * mk); b.w.set(vz, 0, -vx).multiplyScalar(-0.16 * (S.com > 2 ? 0.55 : 1.6)); return S.cost; };
  F.back = []; F.jets = [];
  // Fixed district poles do not break away. Detect contact using the same vehicle
  // circle centres/radius as vehicles.js, swept over the next simulation step.
  // The actual collider remains installed and vehicle physics supplies the impact.
  F.fixedLampContact = (v, it, dt) => {
    if (it.off || !it.col || v.y + 1.5 < it.col.y0 || v.y > it.col.h) return false;
    const fx = Math.sin(v.h), fz = Math.cos(v.h), vx = v.vx || 0, vz = v.vz || 0, vv = vx*vx + vz*vz;
    if (vv < 5.5*5.5) return false;
    const r = (v.cr || 1) + it.r;
    for (const off of v.circ || [-1.45,0,1.45]) {
      const dx = it.x - (v.x + fx * off), dz = it.z - (v.z + fz * off), dot = dx*vx + dz*vz;
      if (dot <= 0) continue;
      const t = G.clamp(dot/vv, 0, dt);
      if (Math.hypot(dx-vx*t,dz-vz*t) <= r) return true;
    }
    return false;
  };
  // ---------------------------------------------------------------- loose toys of the world
  const toys = []; // {k, x, z, b}
  const TOY = {}; function toyDefs() { const { Kit, M } = G.Obra, sld = (f) => { const k = new Kit(); f(k); return G.Obra.solid(k); };
    TOY.caixa = { mesh: () => new T.Mesh(TOY._c || (TOY._c = sld((k) => { k.box(0, -0.35, 0, 0.7, 0.7, 0.7, '#a87a48', M.wood, 0, 0, true); for (const y of [-0.36, 0.28]) k.box(0, y, 0, 0.74, 0.08, 0.74, '#8a5f36', M.wood, 0, 0, true); })), G.Obra.mats.s), o: { m: 14, half: [0.35, 0.35, 0.35], com: 0, float: 1, snd: 'wood' } };
    TOY.cone = { mesh: () => new T.Mesh(TOY._o || (TOY._o = sld((k) => { k.cyl(0, -0.3, 0, 0.17, 0.03, 0.62, 10, '#f0641e'); k.cyl(0, -0.08, 0, 0.115, 0.085, 0.14, 10, '#f4f4f0'); k.box(0, -0.34, 0, 0.42, 0.05, 0.42, '#2a2a2a'); })), G.Obra.mats.s), o: { m: 2, half: [0.2, 0.33, 0.2], com: 0, float: 1 } };
    const c = G.cv(128, 64), g = c.getContext('2d'); g.fillStyle = '#f6f6f2'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#1b1d22'; for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2) { g.beginPath(); g.arc(x * 16 + 8, y * 16 + 8, 5.4, 0, 7); g.fill(); } const bg = new T.SphereGeometry(0.13, 18, 12), bm = new T.MeshStandardMaterial({ map: G.tex(c), roughness: 0.5 }); TOY.bola = { mesh: () => new T.Mesh(bg, bm), o: { m: 0.5, ball: 0.13, e: 0.68, fr: 0.5, com: 0, float: 1 } };
    const c2 = G.cv(96, 32), h = c2.getContext('2d'); ['#e8433a', '#ffffff', '#2f8fd0', '#ffffff', '#f2c230', '#ffffff'].forEach((q, i) => { h.fillStyle = q; h.fillRect(i * 16, 0, 16, 32); }); const bg2 = new T.SphereGeometry(0.24, 20, 12), bm2 = new T.MeshStandardMaterial({ map: G.tex(c2), roughness: 0.45 }); TOY.praia = { mesh: () => new T.Mesh(bg2, bm2), o: { m: 0.3, ball: 0.24, e: 0.72, fr: 0.4, com: 0, float: 1 } }; }
  F.toy = (k, x, z) => toys.push({ k, x, z });
  function place() { const L = (id) => G.Obra.lots.filter((l) => l.m.id === id), at = (l, u, v) => [l.x + u * Math.cos(l.a) + v * Math.sin(l.a), l.z - u * Math.sin(l.a) + v * Math.cos(l.a)]; for (const id of ['quadraAzul', 'quadraVerde']) for (const l of L(id)) F.toy('bola', ...at(l, 1, -11)); for (const l of L('volei')) F.toy('praia', ...at(l, 3, -10)); for (const l of L('estadio')) F.toy('bola', ...at(l, 0, -105)); let n = 0; for (const l of G.Obra.lots) { if (l.kind === 'quebrada' && !l.row && ++n % 14 === 0) F.toy(n % 28 ? 'bola' : 'caixa', ...at(l, 1.5, 1.2)); if (/galpao/.test(l.m.id)) for (let i = 0; i < 4; i++) F.toy('caixa', ...at(l, -6 + i * 1.1, -1.2 + (i % 2) * 0.9)); if (l.m.id === 'conteineres') for (let i = 0; i < 5; i++) F.toy('cone', ...at(l, -12 + i * 5, 1.5)); } for (const l of L('quadrinha')) { F.toy('bola', ...at(l, 1.5, -7)); F.toy('bola', ...at(l, -3, -4)); } if (G.Sites.prom) for (let i = 20; i < G.Sites.prom.length; i += 37) { const q = G.Sites.prom[i]; F.toy('praia', q[0], q[1] + 14); } F.toys = toys; }
  // ---------------------------------------------------------------- particles for the hydrant come from agua.js (G.Agua.drop)
  let tT = 0; const lastV = V();
  G.register({ name: 'fisica', label: 'Ligando a física…', init() { toyDefs(); place(); }, update(dt) {
    dt = Math.min(dt, 0.05); const c = G.camera.position, P = G.Player, U = P.vehicle || P;
    tT -= dt; if (tT < 0) { tT = 0.4; for (const t of toys) { const d = Math.hypot(t.x - U.x, t.z - U.z); if (!t.b && d < 55) { const D = TOY[t.k]; t.b = F.add(D.mesh(), { ...D.o, keep: 1, half: D.o.half || [0.13, 0.13, 0.13] }); if (t.b) t.b.p.set(t.x, G.standY(t.x, t.z, G.ground(t.x, t.z) + 0.5) + (D.o.ball || D.o.half[1]) + 0.02, t.z), (t.b.toy = t); } else if (t.b && Math.hypot(t.b.p.x - U.x, t.b.p.z - U.z) > 75) { t.x = t.b.p.x; t.z = t.b.p.z; if (G.ground(t.x, t.z) < G.waterY(t.x, t.z)) t.x = t.b.p.x; kill(t.b); t.b = null; } } for (let i = F.back.length - 1; i >= 0; i--) { const it = F.back[i]; if (G.clock > it.back && Math.hypot(it.x - c.x, it.z - c.z) > 90) { it.gone = 0; if (it.col) it.col.h = it.colH; F.back.splice(i, 1); G.Rua.refresh(); } } }
    // cars against street furniture (looks a little ahead, so the post gives way instead of stopping the car dead)
    if (G.Veh && G.Rua) for (const v of G.Veh.list) { if (v.hidden || v.fake || v.kind === 'jet') continue; const s = Math.hypot(v.vx || 0, v.vz || 0) || Math.abs(v.vf || 0); if (s < 5.5 || Math.abs(v.x - c.x) > 90 || Math.abs(v.z - c.z) > 90 || v.mode === 'traffic' && !v.cop && s < 9) continue; const f = Math.sin(v.h), g = Math.cos(v.h), hl = (v.hl || 2.3) + 0.5 + s * 0.06, hw = (v.hw || 0.95) + 0.3; for (const it of G.Rua.near(v.x, v.z, 6)) { if (it.gone || !SPEC[it.k] || v.y + 1.5 < it.y || v.y > (it.col ? it.col.h : it.y + SPEC[it.k].com * 2)) continue; const dx = it.x - v.x, dz = it.z - v.z, lf = dx * f + dz * g, lr = dx * g - dz * f; if (Math.abs(lf) > hl || Math.abs(lr) > hw || lf * (v.vf || 1) < 0) continue; if (!v.cop) if (it.k === 'madeira' && s < 13 || it.k === 'poste2' && s < 9) continue; const k = 1 - F.breakItem(it, v.vx || f * v.vf, 0.5, v.vz || g * v.vf); v.vx *= k; v.vz *= k; v.vf *= k; if (v.mode === 'player') { G.shake(0.25 + (1 - k)); if (G.Veh.onImpact) G.Veh.onImpact(v, 5 + s * (1 - k), it.x, it.z, null); } } }
    if (G.Veh && G.Rua && G.Rua.fixed.length) for (const v of G.Veh.list) {
      if (v.hidden || v.fake || v.kind === 'jet' || Math.hypot(v.vx || 0, v.vz || 0) < 5.5 || Math.abs(v.x-c.x)>90 || Math.abs(v.z-c.z)>90) continue;
      for (const it of G.Rua.fixedNear(v.x,v.z,8)) if (F.fixedLampContact(v,it,dt)) G.Rua.extinguish(it);
    }
    for (let i = bodies.length - 1; i >= 0; i--) { const b = bodies[i]; b.t += dt; if (b.life < 1e8 && (b.t > b.life && Math.hypot(b.p.x - c.x, b.p.z - c.z) > 40 || Math.hypot(b.p.x - c.x, b.p.z - c.z) > 160)) { kill(b); continue; }
      // people and cars push things around
      const push = (x, y, z, r, vx, vz, k) => { const dx = b.p.x - x, dz = b.p.z - z, R = r + (b.ball || Math.min(b.half[0], b.half[2]) + 0.05), d = Math.hypot(dx, dz); if (d > R || b.half[1] > 1.5 || Math.abs(b.p.y - y) > 1.3) return; const s = Math.hypot(vx, vz); if (s < 0.3) { if (b.ball) { b.p.x = x + dx / (d || 1) * R; b.p.z = z + dz / (d || 1) * R; } return; } const nx = dx / (d || 1), nz = dz / (d || 1), rel = (vx - b.v.x) * nx + (vz - b.v.z) * nz; if (rel <= 0) return; b.sleep = false; b.still = 0; const q = Math.min(1, k / b.m) * rel; b.v.x += (nx * 0.55 + vx / s * 0.6) * q * (b.ball ? 1.75 : 1.1); b.v.z += (nz * 0.55 + vz / s * 0.6) * q * (b.ball ? 1.75 : 1.1); b.v.y += b.ball ? Math.min(3.4, s * 0.34) : Math.min(1.6, s * 0.12) * Math.min(1, k / b.m); b.w.add(_a.set(b.v.z, 0, -b.v.x).multiplyScalar(b.ball ? 1 / b.ball * 0.4 : 0.8 * Math.random())); b.p.x = Math.max(-1e6, x + nx * R); b.p.z = z + nz * R; if (b.ball && s > 2 && (b.kT || 0) < G.clock) { b.kT = G.clock + 0.3; G.sfx.play('step', 1.6); } };
      if (!P.vehicle && !P.fall) push(P.x, P.y + 0.3, P.z, 0.36, P.vx || 0, P.vz || 0, 9); if (G.Veh) for (const v of G.Veh.list) { if (v.hidden || Math.abs(v.vf || 0) < 1 || Math.abs(v.x - b.p.x) > 4 || Math.abs(v.z - b.p.z) > 4) continue; const f = Math.sin(v.h), g = Math.cos(v.h), dx = b.p.x - v.x, dz = b.p.z - v.z, lf = cl(dx * f + dz * g, -(v.hl || 2.3) + 0.9, (v.hl || 2.3) - 0.9); push(v.x + f * lf, v.y + 0.5, v.z + g * lf, (v.hw || 0.95) + 0.05, f * v.vf, g * v.vf, 900); } if (!b.ball || !b.sleep) for (const q of G.peds) if (q.curSp > 0.4 && !q.hidden && Math.abs(q.x - b.p.x) < 1 && Math.abs(q.z - b.p.z) < 1) push(q.x, (q.y || 0) + 0.3, q.z, 0.3, Math.sin(q.h) * q.curSp, Math.cos(q.h) * q.curSp, 5);
      if (!b.sleep) { const n = Math.max(1, Math.ceil(dt / 0.0125)); for (let k = 0; k < n; k++) stepB(b, dt / n); }
      b.mesh.quaternion.copy(b.q); b.mesh.position.copy(b.p); if (b.com) b.mesh.position.sub(_a.set(0, b.com, 0).applyQuaternion(b.q)); b.mesh.visible = Math.hypot(b.p.x - c.x, b.p.z - c.z) < 170; }
    for (let i = F.jets.length - 1; i >= 0; i--) { const j = F.jets[i]; j.t -= dt; if (j.t < 0) { F.jets.splice(i, 1); continue; } const k = Math.min(1, j.t / 2); if (G.Agua && Math.hypot(j.x - c.x, j.z - c.z) < 90) for (let n = 0; n < 5; n++) G.Agua.drop(j.x, j.y + 0.3, j.z, (Math.random() - 0.5) * 1.6, (8 + Math.random() * 2.5) * k, (Math.random() - 0.5) * 1.6, 1.5, 0.13); }
    void lastV;
  } });
})();

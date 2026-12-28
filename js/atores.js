// ============================================================================
// SOLMAR CITY — atores.js (owner: lead)
// Skinned people run by small "brain" functions (passengers, vendors, dockers, soldiers, shoppers).
//   G.Ator.roles([{k:'man'|'woman', set|dress, v, x, z, h, y?, brain(a, dt)}], dt) every frame while the place is alive
//   G.Ator.dispensar(list) gives the bodies back · bone / dirL pose helpers
//   G.Ator.corpo(player, list, {r, fixo}) solid bodies: pushes the player out of everybody in the list and they step
//     aside (fixo: only the player moves). Items need x, y, z. Returns how many he is touching.
// ============================================================================
(function () {
  const G = window.G, T = G.T, rnd = Math.random, V = (x, y, z) => new T.Vector3(x, y, z), AT = (G.Ator = { frame: 0, dt: 0.016 });
  const pool = [], LIM = { man: 20, woman: 14 }, _a = V(), _b = V(), _c = V(), _d = V(), fr = new T.Frustum(), pmx = new T.Matrix4(), sph = new T.Sphere(V(), 1.4), _q1 = new T.Quaternion(), _q2 = new T.Quaternion(), _q3 = new T.Quaternion(), IQ = new T.Quaternion(); let made = -1;
  AT.pool = pool;
  function getActor(r) {
    let a = pool.find((p) => !p.role && p.kind === r.k);
    if (!a) { if (made === AT.frame || !G.People || pool.filter((p) => p.kind === r.k).length >= LIM[r.k]) return null; made = AT.frame; const c = G.People.makeChar(r.k, pool.length, {}); a = { kind: r.k, c, x: 0, y: 0, z: 0, h: 0, sp: 0, sc: 1, role: null, kindTag: 1 }; a.bm = G.People.boneMap(c.model); a.damage = (dmg, dir, src, head) => hurt(a, dmg, dir, src, head); a.hit = (vx, vz) => { if (!a.fall && a.role) G.People.startFall(a, vx, vz); }; pool.push(a); }
    a.role = r; r.a = a; Object.assign(a, { x: r.x, z: r.z, h: r.h || 0, sp: 0, hp: r.hp || 100, dead: false, fall: null, act: 'idle', lift: 0, after: null, tatico: false, mira: false, low: false, flinch: 0, burst: 0, cd: 1, arma: null, tac: null, mode: 'seg', t: rnd() * 9, fy: r.y });
    a.y = r.y == null ? G.ground(r.x, r.z) : r.y; G.People.dress(a.c, r.dress || G.Bodies.pick(r.set || r.k, r.v || 0)); a.c.w = { idle: 1 }; a.c.root.rotation.x = 0; a.c.acc = 0; a.kindT = 'seg'; a.e = { get x() { return a.x; }, get y() { return a.y; }, get z() { return a.z; }, get dead() { return a.dead || !!a.fall; }, kind: 'seg', damage: a.damage, threat: 0, a };
    if (G.Combat && G.Combat.extraTargets) G.Combat.extraTargets.push(a.e); return a;
  }
  function freeActor(a) { const E = G.Combat && G.Combat.extraTargets, i = E ? E.indexOf(a.e) : -1; if (i >= 0) E.splice(i, 1); if (a.role) a.role.a = null; a.role = null; a.c.root.visible = false; a.c.root.rotation.x = 0; a.fall = null; a.tatico = a.mira = a.low = false; if (a.arma) { a.arma.visible = false; } if (a.tac && G.Tat) G.Tat.done(a); }
  function hurt(a, dmg, dir, src, head) {
    if (a.dead || !a.role || a.role.lei && AT.lei(src)) return; if (head) dmg *= 2.2; a.hp -= dmg; const C = G.Combat; if (C && C.puff) C.puff(_a.set(a.x, a.y + 1.2, a.z), '#7f4a4a', 0.24, 0.3, 0.1); if (a.role.onHurt) a.role.onHurt(a, src);
    if (a.hp <= 0) { a.dead = true; a.role.morto = true; G.People.startFall(a, dir.x * 3, dir.z * 3); a.fall.lie = 1e9; a.fall.vy = 1; if (a.role.onMorte) a.role.onMorte(a, src, dir); else if (src === 'player' && G.crime) G.crime(0.5, 'kill'); } else if (dmg >= 45 && !a.fall) { G.People.startFall(a, dir.x * 2.5, dir.z * 2.5); a.fall.lie = 1.2; }
  }
  // soldiers and police do not hurt each other (src = whoever fired)
  AT.lei = (s) => !!s && typeof s === 'object' && !!(s.mil || s.cop || s.force || s.a && s.a.role && s.a.role.lei);
  AT.toca = (P, a, r, fixo) => {
    if (!a || a === P || a.dead || a.fall) return 0; const dx = P.x - a.x, dz = P.z - a.z; if (dx > r || dx < -r || dz > r || dz < -r) return 0; const dy = P.y - (a.y || 0); if (dy > 1.55 || dy < -1.55) return 0;
    const d = Math.hypot(dx, dz); if (d >= r) return 0; const s = Math.sin(P.h), c = Math.cos(P.h), nx = d > 0.01 ? dx / d : -s, nz = d > 0.01 ? dz / d : -c; let k = r - d;
    if (!fixo) { const quieto = Math.hypot(P.vx || 0, P.vz || 0) < 0.2, t = G.clock || 0; a.ovT = t - (a.ovU || -9) < 0.15 ? (a.ovT || 0) + AT.dt : 0; a.ovU = t;
      // he stands still: they walk round him (he is only moved when somebody cannot give way) · he walks: they step aside
      if (quieto && a.ovT < 0.5) { const e = nx * Math.cos(a.h || 0) - nz * Math.sin(a.h || 0) >= 0 ? -1 : 1, m = Math.min(1.6 * AT.dt, 0.05); a.x += -nx * k + Math.cos(a.h || 0) * e * m; a.z += -nz * k - Math.sin(a.h || 0) * e * m; G.pushOut(a, 0.25, (a.y || 0) + 0.3); k = Math.max(0, r - Math.hypot(P.x - a.x, P.z - a.z)); if (k < 0.004) return 1; }
      else { const e = -dx * c + dz * s >= 0 ? 1 : -1, m = Math.min(2.7 * AT.dt, k); a.x += c * e * m - nx * m * 0.5; a.z += -s * e * m - nz * m * 0.5; G.pushOut(a, 0.25, (a.y || 0) + 0.3); } }
    P.x += nx * k; P.z += nz * k;
    const v = (P.vx || 0) * nx + (P.vz || 0) * nz; if (v < 0) { P.vx -= nx * v; P.vz -= nz * v; } return 1;
  };
  AT.corpo = (P, L, o) => { if (!P || P.vehicle || P.fall || !L) return 0; const r = o && o.r || 0.58, x = P.x, z = P.z; let n = 0; for (const a of L) n += AT.toca(P, a, r, o && o.fixo); if (n) AT.assenta(P, x, z); return n; };
  AT.assenta = (P, x, z) => { if (P.x === x && P.z === z) return false; const w = !!G.pushOut(P, 0.32, P.y + 0.3); if (P.c) { P.c.root.position.x += P.x - x; P.c.root.position.z += P.z - z; } return w; };
  AT.roles = (L, dt) => { if (!L.length) return;
    for (const r of L) { if (!r.a) { if (r.morto || !getActor(r)) continue; } const a = r.a; a.t += dt;
      const v = G.Player.vehicle; if (v && !v.fake && !a.dead && !a.fall && Math.abs(v.vf || 0) > 5 && Math.abs(a.y - v.y) < 2) { const c = Math.cos(v.h), s = Math.sin(v.h), dx = a.x - v.x, dz = a.z - v.z, lx = dx * c - dz * s, lz = dx * s + dz * c; if (Math.abs(lx) < 1.25 && Math.abs(lz) < 2.7) { hurt(a, Math.abs(v.vf) * 4, _d.set(Math.sin(v.h), 0, Math.cos(v.h)), 'car'); if (!a.fall) G.People.startFall(a, v.vx, v.vz); } }
      if (a.fall) { G.People.updateFall(a, a.c, dt); a.c.root.visible = true; a.c.root.position.set(a.x, a.y, a.z); a.c.root.rotation.y = a.h; a.c.mix.update(dt); continue; }
      if (r.brain) r.brain(a, dt); if (a.role) step(a, dt); }
  };
  AT.dispensar = (L) => { for (const r of L) if (r.a) freeActor(r.a); };
  function step(a, dt) {
    const c = a.c; if (a.fy == null) a.y = G.ground(a.x, a.z); sph.center.set(a.x, a.y + 0.9, a.z); const cp = G.camera.position, d = Math.hypot(a.x - cp.x, a.z - cp.z), vis = d < 130 && fr.intersectsSphere(sph); c.root.visible = vis; if (a.arma) a.arma.visible = vis && !!a.after; if (!vis) return;
    c.acc += dt; const ev = d < 30 || a.tatico && d < 70 ? 1 : d < 60 ? 2 : 4; a.n = (a.n || 0) + 1; c.root.rotation.x = 0; c.root.rotation.y = a.h + (a.mira ? -0.45 : 0); c.root.position.set(a.x, a.y + (a.lift || 0), a.z); if (a.n % ev && !a.lift) return; const q = c.acc; c.acc = 0; const sh = d < 24; if (sh !== c.shadow) { c.shadow = sh; for (const m of c.meshes) m.castShadow = sh; }
    if (a.tatico) G.Tat.anim(c, a.sp, a.low, q); else if (a.sp > 0.05) G.People.locomote(c, a.sp, q, false); else G.People.playPose(c, a.act || 'idle', q, 1); c.mix.update(q); c.root.updateMatrixWorld(true); if (a.after) a.after(a, q);
  }
  AT.bone = (b, c, dir, w = 1) => { if (!b || !c) return; b.getWorldPosition(_a); c.getWorldPosition(_b); _b.sub(_a).normalize(); _q1.setFromUnitVectors(_b, _c.copy(dir).normalize()); if (w < 1) _q1.slerp(IQ, 1 - w); b.getWorldQuaternion(_q3).premultiply(_q1); b.parent.getWorldQuaternion(_q2); b.quaternion.copy(_q2.invert().multiply(_q3)); b.updateMatrixWorld(true); };
  const _dir = V(); AT.dirL = (h, l, u, f) => _dir.set(Math.cos(h) * l + Math.sin(h) * f, u, -Math.sin(h) * l + Math.cos(h) * f);
  G.register({ name: 'atores', update(dt) { AT.frame++; AT.dt = Math.min(dt || 0.016, 0.05); const c = G.camera; pmx.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); fr.setFromProjectionMatrix(pmx); } });
})();

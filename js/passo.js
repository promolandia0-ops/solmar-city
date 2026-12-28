// ============================================================================
// SOLMAR CITY — passo.js (owner: lead / corrida)
// How the player moves on foot.
//  * velocity follows the body (he runs where he faces, in arcs), turn rate drops with speed
//  * three gaits: walk, run (one captured human stride, both sides averaged) and sprint, which is
//    computed from the joint-angle curves of sprinters (thigh, knee, foot, upper arm, elbow) over the
//    captured stride. Stride length and cadence follow the real speed.
//  * feet: the part of the sole that touches the ground (heel, then ball) is pinned to the world while it
//    carries weight, the leg is solved to reach it. No sliding, also on stairs, slopes and in turns.
//  * stopping: the last strides get shorter, he sits back against the speed, then the trailing foot
//    steps in and the weight settles. Turning on the spot also steps.
//  * standing: weight goes from one leg to the other, breathing (deep after a sprint)
// NPCs keep the light `locomote` of people.js with the same captured run.
// ============================================================================
(function () {
  const G = window.G, T = G.T, PS = (G.Passo = { on: false }), cl = G.clamp, ex = (r, dt) => 1 - Math.exp(-r * dt), D2R = Math.PI / 180, TAU = Math.PI * 2;
  const TUNE = (PS.T = { j0: 0.3, walk: 1.65, jog: 4.3, sprint: 8.2, accW: 6, accJ: 9, accS: 8.5, brkJ: 7.6, brkS: 10.5, turn: [[0, 10], [1.7, 8], [4.3, 5.2], [8.2, 3.2]] });
  const lut1 = (L, v) => { let i = 1; while (i < L.length - 1 && L[i][0] < v) i++; const a = L[i - 1], b = L[i]; return a[1] + (b[1] - a[1]) * cl((v - a[0]) / (b[0] - a[0]), 0, 1); };
  // speed → metres per stride (two steps). Cadence = 120 v / L: 96 spm strolling, 170 running, 215 sprinting
  const STRIDE = [[0, 0.75], [0.7, 1.02], [1.5, 1.5], [2.5, 1.98], [3.6, 2.5], [4.3, 2.84], [5.5, 3.4], [7, 4.08], [8.2, 4.55], [11, 5.4]];
  // speed → share of the stride a foot stays on the ground
  const DUTY = [[0, 0.66], [1.5, 0.62], [2.1, 0.55], [2.8, 0.42], [3.6, 0.325], [4.3, 0.278], [5.5, 0.235], [8.2, 0.186], [11, 0.16]];
  const NM = ['walk', 'corre', 'sprint'];

  // ---------------------------------------------------------------- building the running strides
  // key curves over the stride of the LEFT leg, 0 = touchdown. Degrees: thigh from the vertical (+ forward), knee flexion,
  // sole pitch (+ toes down), upper arm (+ forward), elbow flexion (the left arm works with the right leg)
  const CUR = {
    th: [[0, 33], [0.06, 23], [0.12, 5], [0.18, -15], [0.225, -29], [0.29, -31], [0.37, -18], [0.45, 4], [0.53, 28], [0.61, 48], [0.69, 60], [0.77, 62], [0.85, 55], [0.93, 43]],
    kn: [[0, 23], [0.06, 36], [0.12, 38], [0.18, 27], [0.225, 17], [0.29, 42], [0.37, 84], [0.45, 114], [0.53, 124], [0.61, 119], [0.69, 104], [0.77, 82], [0.85, 54], [0.93, 28]],
    ft: [[0, -4], [0.05, 0], [0.12, 17], [0.16, 34], [0.2, 54], [0.235, 66], [0.29, 82], [0.37, 104], [0.45, 112], [0.53, 98], [0.61, 66], [0.69, 32], [0.77, 8], [0.85, -7], [0.93, -11]],
    ua: [[0, -42], [0.12, -6], [0.25, 28], [0.33, 33], [0.42, 22], [0.55, -14], [0.68, -52], [0.8, -68], [0.9, -62]],
    el: [[0, 84], [0.12, 86], [0.25, 104], [0.33, 110], [0.42, 106], [0.55, 88], [0.68, 78], [0.8, 82], [0.9, 86]],
  };
  const curve = (K, p) => { p = ((p % 1) + 1) % 1; const n = K.length, at = (i) => { const w = Math.floor(i / n), k = K[((i % n) + n) % n]; return [k[0] + w, k[1]]; }; let i = 0; while (i < n - 1 && K[i + 1][0] <= p) i++; if (p < K[0][0]) i = -1; const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), h = c[0] - b[0], t = (p - b[0]) / h, m0 = (c[1] - a[1]) / (c[0] - a[0]) * h, m1 = (d[1] - b[1]) / (d[0] - b[0]) * h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * b[1] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * c[1] + (t3 - t2) * m1; };
  const X = new T.Vector3(1, 0, 0), UPV = new T.Vector3(0, 1, 0), rx = (q, deg) => q.premultiply(new T.Quaternion().setFromAxisAngle(X, deg * D2R));
  // world rotation of every body part at frame i of the captured stride (relative to a T pose)
  function captured() { const C = window.CMU, bin = atob(C.q), u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i); const a = new Int16Array(u.buffer), nj = C.J.length; return (i) => { const o = {}; C.J.forEach((n, j) => { const k = (i * nj + j) * 4; o[n] = new T.Quaternion(a[k] / 32767, a[k + 1] / 32767, a[k + 2] / 32767, a[k + 3] / 32767).normalize(); }); return o; }; }
  const sag = (q, d) => { const v = new T.Vector3().fromArray(d).applyQuaternion(q); return Math.atan2(v.z, -v.y) / D2R; }, pitchOf = (q) => { const v = new T.Vector3(0, 0, 1).applyQuaternion(q); return Math.atan2(-v.y, v.z) / D2R; };
  function strides(k) { // k 0 = run, 1 = sprint → frames [{bone: world delta}], hip offsets (m, leg length 1)
    const C = window.CMU, get = captured(), F = [], P = [];
    for (let i = 0; i < C.n; i++) {
      const o = get(i), ph = i / C.n, t = k ? 5 : -5; for (const n of ['Spine', 'Spine1', 'Neck1', 'Head']) rx(o[n], n === 'Head' ? 13 + 3 * k : n === 'Neck1' ? t * 0.6 + 3 : t); if (k) { rx(o.Hips, 4); const cw = Math.cos(TAU * (ph - 0.86)), ry = (q, deg) => q.premultiply(new T.Quaternion().setFromAxisAngle(UPV, deg * D2R)); ry(o.Hips, -4.5 * cw); ry(o.Spine, 1.5 * cw); for (const n of ['Spine1', 'LeftShoulder', 'RightShoulder']) ry(o[n], 6 * cw); }
      for (const s of ['Left', 'Right']) {
        const p = s === 'Left' ? ph : ph + 0.5, U = o[s + 'UpLeg'], L = o[s + 'Leg'], S = o[s + 'Foot'];
        if (k) { const th = curve(CUR.th, p), sh = th - curve(CUR.kn, p); rx(U, -(th - sag(U, C.dir[s + 'UpLeg']))); rx(L, -(sh - sag(L, C.dir[s + 'Leg']))); let d = curve(CUR.ft, p) - pitchOf(S); d = ((d + 540) % 360) - 180; rx(S, d);
          const A = o[s + 'Arm'], E = o[s + 'ForeArm'], H = o[s + 'Hand'], ua = curve(CUR.ua, p), da = ua - sag(A, C.dir[s + 'Arm']); rx(A, -da); const de = ua + curve(CUR.el, p) - sag(E, C.dir[s + 'ForeArm']); rx(E, -de); rx(H, -de); }
        const fp = pitchOf(S), tq = S.clone(); rx(tq, -Math.max(0, fp) * (p % 1 < 0.45 ? 1 : 0.35)); o[s + 'ToeBase'] = tq;
      }
      F.push(o); const q = C.pos[i]; P.push(k ? [q[0] * 0.7, -0.012 - 0.026 * Math.cos(2 * TAU * (ph - 0.115)), 0] : q);
    }
    return { F, P };
  }
  const MAP = { Spine2: 'Spine1', Neck: 'Neck1' };
  function cycleClip(name, base, S) {
    const C = window.CMU, m = T.SkeletonUtils.clone(base), order = [], ref = new Map(), loc = new Map(), key = G.People_keyOf || ((n) => n.replace(/^mixamorig:?/, '')); m.updateMatrixWorld(true); const bm = {}; m.traverse((b) => { if (b.isBone) { order.push(b); bm[key(b.name)] = b; } });
    const a = new T.Vector3(), b = new T.Vector3(), q = new T.Quaternion(), w = new T.Quaternion(), hip = bm.Hips.getWorldPosition(new T.Vector3()).y;
    for (const o of order) { const k = key(o.name), d = C.dir[k]; loc.set(o, o.quaternion.clone()); if (!d) continue; const c = bm[{ Arm: 'ForeArm', ForeArm: 'Hand', UpLeg: 'Leg', Leg: 'Foot' }[k.replace(/Left|Right/, '')].replace(/^/, k.startsWith('L') ? 'Left' : 'Right')]; o.getWorldPosition(a); c.getWorldPosition(b); q.setFromUnitVectors(b.sub(a).normalize(), a.fromArray(d).normalize()); o.getWorldQuaternion(w).premultiply(q); o.parent.getWorldQuaternion(q); o.quaternion.copy(q.invert().multiply(w)); o.updateMatrixWorld(true); }
    // feet keep the direction of the shoe on the floor
    for (const s of ['Left', 'Right']) { const f = bm[s + 'Foot'], r = f.getWorldQuaternion(new T.Quaternion()); const o = base.getObjectByName(f.name); if (o) { o.getWorldQuaternion(q); f.parent.getWorldQuaternion(w); f.quaternion.copy(w.invert().multiply(q)); f.updateMatrixWorld(true); } }
    for (const o of order) ref.set(o, o.getWorldQuaternion(new T.Quaternion()));
    const n = C.n + 1, times = Float32Array.from({ length: n }, (_, i) => i / C.n), V = order.map(() => new Float32Array(n * 4)), pv = new Float32Array(n * 3), des = new Map(), cu = new T.Quaternion(), hp = bm.Hips.position, par = bm.Hips.parent.getWorldQuaternion(new T.Quaternion()).invert();
    for (let i = 0; i < n; i++) { const f = S.F[i % C.n], p = S.P[i % C.n]; des.clear();
      order.forEach((o, j) => { const k = key(o.name), d = f[MAP[k] || k], pw = des.get(o.parent) || o.parent.getWorldQuaternion(new T.Quaternion()); let W; if (d) W = d.clone().multiply(ref.get(o)); else { W = pw.clone().multiply(loc.get(o)); const fm = /^(Left|Right)Hand(Index|Middle|Ring|Pinky|Thumb)(\d)$/.exec(k); if (fm) { const z = curl(o, base, fm); W = pw.clone().multiply(cu.copy(loc.get(o)).multiply(z)); } } des.set(o, W); const L = pw.clone().invert().multiply(W); if (i && L.x * V[j][i * 4 - 4] + L.y * V[j][i * 4 - 3] + L.z * V[j][i * 4 - 2] + L.w * V[j][i * 4 - 1] < 0) L.set(-L.x, -L.y, -L.z, -L.w); V[j].set([L.x, L.y, L.z, L.w], i * 4); });
      a.set(p[0], p[1], p[2]).multiplyScalar(hip / C.hip).applyQuaternion(par).add(hp); pv.set([a.x, a.y, a.z], i * 3); }
    const tr = order.map((o, j) => new T.QuaternionKeyframeTrack(o.name + '.quaternion', times, V[j])); tr.push(new T.VectorKeyframeTrack(bm.Hips.name + '.position', times, pv)); return new T.AnimationClip(name, 1, tr);
  }
  // half-closed relaxed fist: every finger joint bends around the axis across the knuckles
  const CURL = { Index: [38, 52, 30], Middle: [44, 56, 32], Ring: [48, 58, 34], Pinky: [50, 58, 34], Thumb: [8, 16, 18] }, _cc = new Map();
  function curl(o, base, m) { const id = o.name; let q = _cc.get(id); if (q) return q; const get = (n) => { let r = null; base.traverse((b) => { if (b.isBone && b.name.replace(/^mixamorig:?/, '') === n) r = b; }); return r; }, s = m[1], I = get(s + 'HandIndex1'), K = get(s + 'HandPinky1'), b = get(m[1] + 'Hand' + m[2] + m[3]), a = new T.Vector3(), c = new T.Vector3(); I.getWorldPosition(a); K.getWorldPosition(c); a.sub(c).normalize(); if (s === 'Left') a.negate(); a.applyQuaternion(b.getWorldQuaternion(new T.Quaternion()).invert()).normalize(); q = new T.Quaternion().setFromAxisAngle(a, CURL[m[2]][m[3] - 1] * D2R * PS.curlSign); _cc.set(id, q); return q; }
  PS.curlSign = 1;
  PS.bake = async (bake, manBase, womanBase, CLIPS) => {
    const U = await G.loadGLB('models/ual.glb'), get = (n) => U.animations.find((a) => a.name === n), step = () => new Promise((r) => setTimeout(r, 0)); CLIPS.hero = CLIPS.hero || {}; manBase.updateMatrixWorld(true); womanBase.updateMatrixWorld(true);
    // Shared humanoid catalog: the same source clip is retargeted once per base rig.
    // Existing aliases are retained so the game's pose and locomotion calls keep working.
    const bank = [
      ['air','Jump_Loop'], ['land','Jump_Land',1], ['nada','Swim_Fwd_Loop'], ['boia','Swim_Idle_Loop'],
      ['escala','ClimbUp_1m',1], ['agacha','Crouch_Idle_Loop'], ['agachaAnda','Crouch_Fwd_Loop'],
      ['mira','Pistol_Aim_Neutral'], ['jump','Jump_Start',1], ['knock','Hit_Knockback',1],
      ['getup','LayToIdle',1], ['die','Death01',1], ['jog','Jog_Fwd_Loop'],
      ['ualIdle','Idle_Loop'], ['ualWalk','Walk_Loop'], ['ualSprint','Sprint_Loop'],
      ['talk','Idle_Talking_Loop'], ['foldArms','Idle_FoldArms_Loop'], ['phoneIdle','Idle_TalkingPhone_Loop'],
      ['hit','Hit_Chest',1], ['punchJab','Punch_Jab',1], ['punchCross','Punch_Cross',1],
      ['roll','Roll',1], ['sitEnter','Sitting_Enter',1], ['sitExit','Sitting_Exit',1],
      ['ninjaJumpStart','NinjaJump_Start',1], ['ninjaJumpLand','NinjaJump_Land',1], ['throw','OverhandThrow',1],
      ['pistolAimDown','Pistol_Aim_Down'], ['pistolAimUp','Pistol_Aim_Up'], ['pistolIdle','Pistol_Idle_Loop'],
      ['pistolReload','Pistol_Reload',1], ['pistolShoot','Pistol_Shoot',1], ['pickupTable','PickUp_Table',1],
      ['hitHead','Hit_Head',1], ['sitIdle','Sitting_Idle_Loop'], ['driveIdle','Driving_Loop'],
      ['interact','Interact',1], ['walkFormal','Walk_Formal_Loop'],
      ['carry','Walk_Carry_Loop'], ['meleeHook','Melee_Hook',1], ['meleeHookRecovery','Melee_Hook_Rec',1],
      ['ninjaAir','NinjaJump_Idle_Loop'], ['slideStart','Slide_Start',1], ['slide','Slide_Loop'], ['slideExit','Slide_Exit',1]
    ];
    for (const [k, n, shot] of bank) {
      const c = get(n); if (!c) continue;
      const opts = { oneShot: !!shot, inPlace: ['jog','ualWalk','ualSprint','agachaAnda','walkFormal','carry','slide'].includes(k) };
      const b = bake(U.scene, manBase, c, 30, opts);
      CLIPS.hero[k] = CLIPS.man[k] = b;
      CLIPS.woman[k] = bake(U.scene, womanBase, c, 30, opts);
      await step();
    }
    const run = strides(0); CLIPS.hero.corre = cycleClip('corre', manBase, run); await step(); CLIPS.hero.sprint = cycleClip('sprint', manBase, strides(1)); await step();
    CLIPS.hero = { ...CLIPS.man, ...CLIPS.hero }; CLIPS.hero.run = CLIPS.hero.corre.clone(); PS.study(manBase, CLIPS.hero); for (const n of ['corre', 'sprint']) { const c = CLIPS.hero[n], t = c.tracks[c.tracks.length - 1].values, d = PS.info[n].land; if (n === 'corre') PS.sink = d; for (let i = 1; i < t.length; i += 3) t[i] -= d; } PS.fine = 1; PS.study(manBase, CLIPS.hero); PS.on = true;
    { const sh = (c, d) => { const t = c.tracks[c.tracks.length - 1].values; for (let i = 1; i < t.length; i += 3) t[i] += d; return c; }; CLIPS.man.run = sh(CLIPS.hero.corre.clone(), 0.02); CLIPS.man.run.name = 'run'; CLIPS.man.corre = CLIPS.man.run.clone(); CLIPS.man.corre.name = 'corre'; CLIPS.man.sprint = sh(CLIPS.hero.sprint.clone(), 0.02); CLIPS.man.sprint.name = 'sprint'; _cc.clear(); CLIPS.woman.run = sh(cycleClip('run', womanBase, run), 0.02 - PS.sink); CLIPS.woman.corre = CLIPS.woman.run.clone(); CLIPS.woman.corre.name = 'corre'; CLIPS.woman.sprint = sh(cycleClip('sprint', womanBase, strides(1)), 0.02 - PS.info.sprint.land); _cc.clear(); PS.npcRun = 0.614; } // street people run with the same stride
  };
  // measures a clip on the body: when the left foot lands / leaves, how far the sole travels under the hips
  const SO = (PS.sole = {}); // sole points in foot-bone space
  PS.study = (base, clips) => {
    const m = T.SkeletonUtils.clone(base); m.updateMatrixWorld(true); const bm = {}; m.traverse((b) => { if (b.isBone) bm[b.name.replace(/^mixamorig:?/, '')] = b; }); const a = new T.Vector3(), t = new T.Vector3();
    for (const s of ['Left', 'Right']) { const F = bm[s + 'Foot']; F.getWorldPosition(a); bm[s + 'ToeBase'].getWorldPosition(t); SO[s] = { heel: F.worldToLocal(new T.Vector3(a.x - (t.x - a.x) * 0.38, 0, a.z - (t.z - a.z) * 0.38)), ball: F.worldToLocal(new T.Vector3(t.x, 0, t.z)) }; }
    PS.info = {}; for (const n of [...NM, 'idle']) { const c = clips[n]; if (!c) continue; const mx = new T.AnimationMixer(m), A = mx.clipAction(c); A.play(); const N = 96, H = [], Z = []; for (let i = 0; i < N; i++) { A.time = i / N * c.duration; mx.update(0); m.updateMatrixWorld(true); const F = bm.LeftFoot; a.copy(SO.Left.heel).applyMatrix4(F.matrixWorld); t.copy(SO.Left.ball).applyMatrix4(F.matrixWorld); H.push(Math.min(a.y, t.y)); Z.push(a.y < t.y ? a.z : t.z); }
      if (n === 'idle') { const o = (PS.info.idle = {}); for (const s of ['Left', 'Right']) { const F = bm[s + 'Foot']; F.getWorldPosition(a); const q = F.getWorldQuaternion(new T.Quaternion()); o[s] = { x: a.x, z: a.z, y: a.y, q }; } } else { const lo = Math.min(...H), th = lo + (n === 'walk' ? 0.018 : 0.022); let td = 0, best = 0; for (let i = 0; i < N; i++) if (H[i] <= th && H[(i + N - 1) % N] > th) { let k = 0; while (k < N && H[(i + k) % N] <= th) k++; if (k > best) { best = k; td = i; } } if (n !== 'walk') { td = n === 'corre' ? Math.round(N * 0.955) : 0; best = Math.round(N * (n === 'corre' ? 0.34 : 0.225)); } const duty = best / N; let sw = 0; for (let k = 1; k < best; k++) { const d = Z[(td + k - 1) % N] - Z[(td + k) % N]; if (Math.abs(d) < 0.09) sw += d; } if (PS.fine && n !== 'walk') { const z0 = td; for (let k = -8; k < 14; k++) if (H[(z0 + k + N) % N] > 0.004 && H[(z0 + k + 1 + N) % N] <= 0.004) { td = z0 + k + 1; break; } } PS.info[n] = { td: td / N, duty, sweep: sw, L0: sw / duty, lo, land: [0, 1, 2, 3].reduce((q, k) => q + H[(td + Math.round(k * best * 0.12)) % N] / 4, 0) }; }
      mx.stopAllAction(); mx.uncacheRoot(m); }
  };
  PS.measure = () => {};

  // ---------------------------------------------------------------- movement (called by people.js instead of the old velocity code)
  const M = (PS.M = { v: 0, w: 0, stop: null, plant: null, as: 0, roll: 0, pitch: 0, acc: 0, tw: 0, look: 0, lookP: 0, hold: 0, stand: true, drop: 0, puff: 0, ry: 0, sx: 0, on: false });
  PS.reset = () => { M.v = M.w = M.as = M.roll = M.pitch = M.acc = 0; M.stop = M.plant = null; };
  // something under him moved him since the last frame (train, escalator, lift): the planted feet travel along
  function carry(P) { if (M.ex == null) return; const x = P.x - M.ex, y = P.y - M.ey, z = P.z - M.ez, d = Math.abs(x) + Math.abs(z) + Math.abs(y); M.ex = null; if (d < 1e-5 || d > 3) return; for (const s of SD) { const f = FT[s]; f.x += x; f.px += x; f.fx += x; f.z += z; f.pz += z; f.fz += z; f.y += y; if (f.fy != null) f.fy += y; if (f.gb != null) f.gb += y; } if (M.ry0 != null) M.ry0 += y; }
  // mag 0..1, want = heading of the stick in the world, run = sprint button
  PS.move = (P, dt, mag, want, run) => {
    carry(P);
    const fx = Math.sin(P.h), fz = Math.cos(P.h); let v = P.vx * fx + P.vz * fz, lat = P.vx * fz - P.vz * fx; lat *= Math.exp(-14 * dt); if (v < 0) v *= Math.exp(-10 * dt); const v0 = v, on = mag > 0.08, d = on ? G.angD(P.h, want) : 0, ad = Math.abs(d);
    let sp = 0; if (on) sp = run ? TUNE.sprint * (G.runMul || 1) : mag < 0.62 ? 0.7 + (TUNE.walk - 0.7) * (mag / 0.62) : TUNE.walk + ((mag - 0.62) / 0.38) * (TUNE.jog - TUNE.walk);
    if (M.plant) { // brake against the planted foot, swing the body around, push off
      const p = M.plant; p.t += dt; if (!on) M.plant = null; else { v = Math.max(0, v - 15 * dt); const k = v < 1.2 ? 11 : v < 3 ? 6 : 1.5; p.w += (k - p.w) * ex(16, dt); const st = cl(d, -p.w * dt, p.w * dt); P.h += st; M.w += (st / Math.max(dt, 1e-4) - M.w) * ex(20, dt); if (ad < 0.6 && v < 3) { M.plant = null; v = Math.max(v, 1.2); } else if (p.t > 1.2) M.plant = null; } }
    else if (on) {
      if (ad > 2.1 && v > 3) M.plant = { t: 0, w: 0 };
      const wm = lut1(TUNE.turn, Math.max(0, v)), tgt = cl(d * (v < 1 ? 11 : 7.5), -wm, wm); M.w += (tgt - M.w) * ex(v < 1 ? 22 : 15, dt); P.h += Math.abs(M.w * dt) > ad ? d : M.w * dt;
      const slow = v < 1.2 && ad > 1 ? 0.25 : Math.max(0.42, Math.cos(Math.min(ad * 0.85, 1.4))), t = sp * slow, a = t > v ? (v < 2 ? TUNE.accJ : run ? TUNE.accS * (1.25 - 0.6 * v / TUNE.sprint) : TUNE.accW + 2) : 9; v += cl(t - v, -a * dt, a * dt);
    } else { M.w *= Math.exp(-12 * dt); P.h += M.w * dt * 0.5; if (!M.stop) M.stop = { b: v > 5 ? TUNE.brkS : v > 2.3 ? TUNE.brkJ : 5.5 }; const b = M.stop.b * (v < 1.6 ? 0.55 + 0.28 * v : 1); v = Math.max(0, v - b * dt); if (v < 0.04) v = 0; }
    if (on) M.stop = null;
    M.acc += ((v - v0) / Math.max(dt, 1e-4) - M.acc) * ex(v === 0 && v0 === 0 ? 5 : 11, dt); M.v = v; M.want = on ? want : null; M.on = on;
    const f = Math.sin(P.h), g = Math.cos(P.h); P.vx = f * v + g * lat; P.vz = g * v - f * lat;
  };
  // ---------------------------------------------------------------- animation
  const setW = (c, tgt, k) => { for (const n in c.A) { const t = tgt[n] || 0, w = c.w[n] || 0; c.w[n] = Math.abs(t - w) < 0.002 ? t : w + (t - w) * k; c.A[n].setEffectiveWeight(c.w[n]); } };
  const freeze = (c) => { for (const n in c.A) if (n !== 'idle') c.A[n].timeScale = 0; c.A.idle.timeScale = 1; };
  const tgt = {}, W3 = [0, 0, 0];
  PS.animate = (P, c, s, dt, free, air) => {
    freeze(c); M.as += (s - M.as) * ex(26, dt); const v = M.as, prev = c.ph; for (const n in tgt) tgt[n] = 0;
    const r = G.smooth(1.75, 3.3, v), q = G.smooth(4.3, 7.4, v); W3[0] = 1 - r; W3[1] = r * (1 - q); W3[2] = r * q;
    if (M.landT > 0) M.landT -= dt; M.free = free; M.air = air; M.puff = cl(M.puff + (v > 5.5 ? dt / 9 : -dt / 14), 0, 1);
    if (air) {
      c.A.air.timeScale = 1; const fast = M.v > 2.5 && !(G.Combat && G.Combat.isAiming());
      if (fast) { // leap: he opens the stride, hangs in the split and brings the front foot down for the landing
        if (!M.airT) { M.ah = Math.floor(c.ph * 2) / 2; M.aq = c.ph - M.ah; if (M.aq > 0.36) { M.ah += 0.5; M.aq -= 0.5; } }
        M.aq = M.aq < 0.2 ? M.aq + dt * 1.25 : Math.min(0.47, M.aq + dt * (0.08 + 0.95 * G.smooth(0.26, 0.5, M.airT || 0))); c.ph = (M.ah + M.aq + 1) % 1; const k = 0.18 + 0.6 * G.smooth(0.55, 1, M.airT || 0); tgt.air = k;
        for (let i = 1; i < 3; i++) { const n = NM[i], a = c.A[n]; tgt[n] = (1 - k) * (i > 1 ? 0.7 : 0.3); a.time = (((c.ph + PS.info[n].td) % 1) + 1) % 1 * a.getClip().duration; }
      } else { const k = c.A.jump ? 1 - G.smooth(0.12, 0.34, M.airT || 0) : 0; tgt.jump = k; if (k) c.A.jump.time = Math.min(c.A.jump.getClip().duration - 0.01, PS.T.j0 + (M.airT || 0)); tgt.air = (1 - k) * 0.8; tgt.idle = (1 - k) * 0.2; }
      M.airT = (M.airT || 0) + dt; setW(c, tgt, ex(16, dt)); }
    else {
      if (M.airT > 0.38 && c.A.land) { M.landT = v > 2 ? 0.16 : 0.42; M.lik = 1; } if (M.airT > 0.1 && v > 2.5 && M.aq != null) { c.ph = (M.ah + 0.985 - 0.5) % 1; M.lik = 1; } M.airT = 0; M.aq = null;
      if (free) M.stand = false; else if (M.stand) { if (M.on && v > 0.45 && !(M.plant && v < 1.4)) { M.stand = false; startStride(P, c, v); } } else if (((M.low = v < 0.3 ? (M.low || 0) + dt : 0) > 0.12) || (v < 1.25 && !M.on) || (M.plant && v < 1.4)) { M.stand = true; }
      let rest = 1; const mv = free ? G.smooth(0.1, 0.75, v) : M.stand ? 0 : 1;
      if (!M.stand) c.ph = (c.ph + v * dt / lut1(STRIDE, v)) % 1;
      if (M.landT > 0) { const k = 0.75 * Math.min(1, M.landT / 0.14); tgt.land = k * rest; c.A.land.time = 0.12 + (0.42 - M.landT) * 0.8; rest *= 1 - k; }
      tgt.idle = rest * (1 - mv); for (let i = 0; i < 3; i++) { const n = NM[i], a = c.A[n]; tgt[n] = rest * mv * W3[i]; if (a) a.time = (((c.ph + PS.info[n].td) % 1) + 1) % 1 * a.getClip().duration; } setW(c, tgt, ex(M.stand ? 7.5 : v < 1.5 ? 12 : 18, dt));
      if (free && v > 0.4 && c.onStep) for (const x of [0, 0.5]) if (prev <= c.ph ? prev < x && c.ph >= x : prev < x || c.ph >= x) c.onStep(v);
    }
    // the whole body leans around the feet: into the turn, forward when it pushes, back when it brakes
    const aim = free ? 0 : 1, rl = cl(-M.w * v * 0.0118, -0.3, 0.3) * aim, pt = cl(M.acc * (M.acc < 0 ? 0.021 : 0.016), -0.24, 0.17) * aim * (M.acc < 0 ? G.smooth(0.2, 2.6, v) : 1); M.roll += (rl - M.roll) * ex(9, dt); M.pitch += (pt - M.pitch) * ex(M.acc < 0 ? 12 : 9, dt); c.root.rotation.z = M.roll; c.root.rotation.x = M.pitch;
    // the trunk follows late and swings past once before it settles
    { const h = Math.min(dt, 0.034), k = 2; for (let i = 0; i < k; i++) { M.swv = (M.swv || 0) + ((M.pitch - (M.sw || 0)) * 62 - (M.swv || 0) * 6.6) * h / k; M.sw = (M.sw || 0) + M.swv * h / k; } }
  };
  // first stride: the foot that is behind leaves the ground
  function startStride(P, c, v) { const s = Math.sin(P.h), k = Math.cos(P.h), a = FT.Left, b = FT.Right, d = (a.x - b.x) * s + (a.z - b.z) * k, left = a.st > 0 || (!(b.st > 0) && d < -0.02), to = lut1(DUTY, v); c.ph = left ? to - 0.02 : (to + 0.48) % 1; }

  // ---------------------------------------------------------------- feet
  const V3 = () => new T.Vector3(), foot0 = () => ({ on: false, x: 0, y: 0, z: 0, px: 0, pz: 0, heel: false, yaw: 0, ox: 0, oy: 0, oz: 0, oyaw: 0, q: new T.Quaternion(), st: 0, sd: 0.3, fx: 0, fz: 0, fh: 0, gy: 0, h: 0, t: 0, roll: 0, vx: 0, vz: 0 });
  const FT = (PS.FT = { Left: foot0(), Right: foot0() }), SD = ['Left', 'Right'];
  const H = V3(), K = V3(), A = V3(), Tt = V3(), v1 = V3(), v2 = V3(), v3 = V3(), pole = V3(), qH = new T.Quaternion(), qU = new T.Quaternion(), qL = new T.Quaternion(), qF = new T.Quaternion(), qa = new T.Quaternion(), qb = new T.Quaternion(), ax = V3(), off = V3(), wt = V3(), sc = V3();
  const yawOf = (q) => { v3.set(0, 0, 1).applyQuaternion(q); return Math.atan2(v3.x, v3.z); };
  const solY = (P, x, z) => G.standY(x, z, P.y + 0.12);
  // two-bone solve: thigh + shank reach `Tt`, the knee keeps the plane of the animation; the foot ends with world rotation qF
  function solve(m, s, lat) {
    const U = m[s + 'UpLeg'], L = m[s + 'Leg'], F = m[s + 'Foot']; U.matrixWorld.decompose(H, qU, sc); L.matrixWorld.decompose(K, qL, sc); A.setFromMatrixPosition(F.matrixWorld);
    const a = v1.subVectors(K, H).length(), b = v2.subVectors(A, K).length(); v3.subVectors(Tt, H); let d = v3.length(); const D = cl(d, Math.abs(a - b) + 0.05, (a + b) * 0.9985); v3.divideScalar(d || 1); if (d > D) Tt.copy(H).addScaledVector(v3, D); d = D;
    pole.crossVectors(lat, v3).negate(); /* forward */ v1.divideScalar(a); const pd = v1.dot(v3); ax.copy(v1).addScaledVector(v3, -pd); const pl = ax.length(); pole.multiplyScalar(Math.max(0.12, 0.14 - pole.dot(ax))).add(ax); pole.addScaledVector(v3, -pole.dot(v3)).normalize();
    const ca = cl((a * a + d * d - b * b) / (2 * a * d), -1, 1), sa = Math.sqrt(1 - ca * ca); ax.copy(v3).multiplyScalar(ca).addScaledVector(pole, sa); // new thigh direction
    qa.setFromUnitVectors(v1, ax); qb.setFromRotationMatrix(U.parent.matrixWorld); qU.premultiply(qa); U.quaternion.copy(qb.invert()).multiply(qU);
    v2.divideScalar(b).applyQuaternion(qa); K.copy(H).addScaledVector(ax, a); v1.subVectors(Tt, K).normalize(); qb.setFromUnitVectors(v2, v1); qL.premultiply(qa).premultiply(qb); L.quaternion.copy(qa.copy(qU).invert()).multiply(qL); F.quaternion.copy(qa.copy(qL).invert()).multiply(qF);
    return pl;
  }
  const lat = V3(), info = { reach: 0 };
  function feet(P, c, dt, m) {
    const sh = Math.sin(P.h), ch = Math.cos(P.h), v = M.as, duty = lut1(DUTY, v), I = PS.info, L = lut1(STRIDE, v); lat.set(ch, 0, -sh);
    const wr = W3[1] + W3[2], warp = M.stand ? 1 : cl(W3[0] * L / I.walk.L0 + (wr > 0 ? wr * wr * L * duty / (W3[1] * I.corre.sweep + W3[2] * I.sprint.sweep) : 0), 0.55, 1.35), IK = (M.ik = Math.min(1, (M.lik ? Math.max(0.5, M.ik || 0) : M.ik || 0) + dt * 12)); M.lik = 0; let need = 0, over = -9, dip = 0;
    for (let n = 0; n < 2; n++) {
      const s = SD[n], f = FT[s], F = m[s + 'Foot'], S = SO[s]; F.matrixWorld.decompose(A, qF, sc); H.setFromMatrixPosition(m[s + 'UpLeg'].matrixWorld);
      if (!f.init || Math.hypot(f.x - P.x, f.z - P.z) > 2.2) { f.init = 1; f.on = false; f.st = 0; f.ox = f.oy = f.oz = f.oyaw = 0; f.gy = f.vx = f.vz = 0; f.early = f.off = false; f.x = A.x; f.y = A.y; f.z = A.z; }
      let ph = (c.ph + (n ? 0.5 : 0)) % 1, con;
      if (M.stand) { f.early = false;
        const id = I.idle[s], iy = P.h + (f.easy ? (n ? -0.13 : 0.13) : 0) + (M.plant && M.want != null ? cl(G.angD(P.h, M.want), -1.3, 1.3) * 0.6 : 0), cs = Math.cos(iy), sn = Math.sin(iy), ease = !M.plant && M.as < 0.4 && f.easy ? 1 : 0, idx = id.x * (0.78 + 0.16 * ease), idz = id.z + 0.085 * ease, ix = P.x + idx * cs + idz * sn, iz = P.z - idx * sn + idz * cs, o = FT[SD[1 - n]]; qa.setFromAxisAngle(UPV, iy); qb.copy(qa).multiply(id.q); con = true;
        if (!f.on && !(f.st > 0) && M.landT > 0) { off.copy(S.ball).applyQuaternion(qF); wt.copy(S.heel).applyQuaternion(qF); if (A.y + Math.min(off.y, wt.y) < P.y + 0.07) { f.on = true; f.heel = false; f.t = 1; f.x = A.x; f.y = A.y; f.z = A.z; f.q.copy(qF); f.h = P.h; f.gb = f.yb = null; f.px = f.x + off.x; f.pz = f.z + off.z; } }
        if (!f.on && !(f.st > 0)) { f.st = 1e-3; f.sd = 0.24; f.fx = f.x; f.fz = f.z; f.fy = f.y; f.fh = f.h; f.free = 1; f.q0 = f.q0 || new T.Quaternion(); f.q0.copy(f.q); }
        if (!(f.st > 0) && !(o.st > 0)) { const ex0 = f.x - ix, ez0 = f.z - iz, el = ex0 * ch - ez0 * sh, ef = ex0 * sh + ez0 * ch, ey = Math.abs(G.angD(f.h, iy)), e = Math.max(Math.abs(ef) / (ef > 0 ? 0.13 : 0.1), Math.abs(el) / 0.07, ey / 0.55), eo = o.err || 0; f.err = e; if (f.go) { f.easy = true; o.easy = false; } if (f.go || (e > 1 && e >= eo - 0.01)) { f.go = false; f.st = 1e-3; f.sd = M.plant || Math.abs(M.w) > 2.5 ? 0.17 : 0.3; f.fx = f.x; f.fz = f.z; f.fy = f.y; f.fh = f.h; f.free = 0; f.q0 = f.q0 || new T.Quaternion(); f.q0.copy(f.q); f.on = false; } } else if (!(f.st > 0)) f.err = 0;
        if (f.st > 0) { f.st += dt / f.sd; const k = Math.min(1, f.st), e = k * k * (3 - 2 * k); const hm = f.free ? f.sd * k * (1 - k) * (1 - k) * 0.8 : 0; Tt.set(f.fx + (ix - f.fx) * e + (hm && f.vx * hm), 0, f.fz + (iz - f.fz) * e + (hm && f.vz * hm)); const g = solY(P, Tt.x, Tt.z), l = Math.min(0.075, 0.03 + Math.hypot(ix - f.fx, iz - f.fz) * 0.22) * (f.free ? Math.max(0, 1 - k) * k * 4 * 0.6 : Math.sin(Math.PI * Math.pow(k, 0.8))); Tt.y = f.fy + (g + id.y - f.fy) * e + l; qF.copy(f.q0).slerp(qb, e); if (!f.free) { ax.copy(lat); qa.setFromAxisAngle(ax, Math.sin(Math.PI * Math.min(1, k * 1.25)) * 0.35 * (k < 0.8 ? 1 : 0)); qF.premultiply(qa); }
          f.h = f.fh + G.angD(f.fh, iy) * e; f.x = Tt.x; f.y = Tt.y; f.z = Tt.z; f.q.copy(qF); if (k >= 1) { f.st = 0; f.on = true; f.heel = false; f.err = 0; off.copy(S.ball).applyQuaternion(qF); f.px = f.x + off.x; f.pz = f.z + off.z; f.gb = null; if (c.onStep && !f.free) c.onStep(0.4); f.free = 0; } }
        else { // carries weight: the sole comes down flat where it stands
          slope(P, f, Math.sin(f.h), Math.cos(f.h)); qa.setFromAxisAngle(UPV, f.h); qb.copy(qa).multiply(id.q); if (f.tilt) { ax.set(Math.cos(f.h), 0, -Math.sin(f.h)); qa.setFromAxisAngle(ax, f.tilt); qb.premultiply(qa); } qF.copy(f.q).slerp(qb, ex(13, dt)); f.q.copy(qF); plant(P, f, S, dt); }
      } else {
        f.easy = f.go = false; if (ph < 0.5) f.early = false; else if (f.early) ph = 0; /* the sole met the ground before its time */ con = ph < duty && !f.off; if (ph >= duty) f.off = false; if (f.st > 0) { f.st = 0; f.on = false; f.ox = f.x - A.x; f.oy = f.y - A.y; f.oz = f.z - A.z; f.oyaw = 0; }
        // stride warp: longer / shorter steps than the clip
        const wk = ph < duty ? 1 : 0.3 + 0.7 * Math.pow(Math.abs(2 * (ph - duty) / (1 - duty) - 1), 2), fw = ((A.x - H.x) * sh + (A.z - H.z) * ch) * (warp - 1) * wk; A.x += sh * fw; A.z += ch * fw; const ah = P.h;
        if (con) {
          if (!f.on) { f.on = true; f.t = 0; f.h = ah + f.oyaw; f.dy = 0; f.gb = null; qa.setFromAxisAngle(UPV, f.oyaw); qb.copy(qa).multiply(qF); off.copy(S.heel).applyQuaternion(qb); wt.copy(S.ball).applyQuaternion(qb); f.heel = off.y < wt.y - 0.004; const o = f.heel ? off : wt; { const x0 = f.x, z0 = f.z; f.x = A.x + f.ox; f.z = A.z + f.oz; const ex1 = f.x - x0, ez1 = f.z - z0, el = Math.hypot(ex1, ez1), lm = (v > 2.8 ? 1.2 : 0.6) * dt; if (el > lm && el < 0.5) { f.x = x0 + ex1 * lm / el; f.z = z0 + ez1 * lm / el; } } f.y = solY(P, f.x + o.x, f.z + o.z) - o.y; near(f); f.px = f.x + o.x; f.pz = f.z + o.z; f.yb = null; if (c.onStep && v > 0.4) c.onStep(v); }
          f.t += dt; const dy = G.angD(ah, f.h); qa.setFromAxisAngle(UPV, dy); qF.premultiply(qa);
          slope(P, f, sh, ch); if (f.tilt) { ax.copy(lat); qa.setFromAxisAngle(ax, f.tilt); qF.premultiply(qa); }
          f.q.copy(qF); plant(P, f, S, dt); f.gy = f.gb - P.y; f.ox = f.x - A.x; f.oy = f.y - A.y - f.gy; f.oz = f.z - A.z; f.oyaw = dy;
          // the leg is too short for the push-off: the heel comes up around the ball of the foot
          let e = reach1(f), up = 0; if (e > 0 && ph >= duty * 0.4) { const p0 = pit(f.q); qS.copy(f.q); let lo = 0, hi = 0; f.heel = false; const lift = (r) => { qa.setFromAxisAngle(lat, r); f.q.copy(qS).premultiply(qa); plant(P, f, S, 0); return reach1(f); }; while (e > 0 && p0 + hi < 1.35) { lo = hi; hi += 0.15; e = lift(hi); } if (e <= 0) { for (let k = 0; k < 5; k++) { const c1 = (lo + hi) / 2; if (lift(c1) > 0) lo = c1; else hi = c1; } e = lift(hi); } up = hi; } f.rx = up + (f.tilt || 0); if (e > (v > 5 && up > 0.2 ? -0.02 : 0.002) && ph > duty * (v > 2.8 ? 0.45 : 0.8)) f.off = true; // toe-off
        } else {
          if (f.on) { f.on = false; f.t = 0; } f.t += dt; const k = Math.exp(-(6 + v * 1.1) * dt); f.ox *= k; f.oy *= k; f.oz *= k; f.oyaw *= k; qa.setFromAxisAngle(UPV, f.oyaw); qF.premultiply(qa); if (f.rx) { f.rx *= Math.exp(-(5 + v * 1.6) * dt); if (Math.abs(f.rx) < 0.004) f.rx = 0; qa.setFromAxisAngle(lat, f.rx); qF.premultiply(qa); } f.h = ah + f.oyaw;
          const x1 = f.x, z1 = f.z; f.x = A.x + f.ox; f.z = A.z + f.oz; off.copy(S.heel).applyQuaternion(qF); wt.copy(S.ball).applyQuaternion(qF);
          // ground under the heel and under the ball: rises with it, turns with the slope before landing
          const g1 = solY(P, f.x + off.x, f.z + off.z), g2 = solY(P, f.x + wt.x, f.z + wt.z), sl = Math.atan2(g1 - g2, 0.2), g = (g1 + g2) / 2 - P.y; f.gy += (g - f.gy) * ex(g > f.gy ? 26 : 12, dt); const s1 = Math.abs(sl) < 0.46 ? sl * G.smooth(0.7, 0.95, ph) : 0; f.sl = (f.sl || 0) + (s1 - (f.sl || 0)) * ex(20, dt);
          if (Math.abs(f.sl) > 0.003) { qa.setFromAxisAngle(lat, f.sl); qF.premultiply(qa); off.applyQuaternion(qa); wt.applyQuaternion(qa); }
          f.y = A.y + f.gy + f.oy; const c0 = Math.min(f.y + off.y - g1, f.y + wt.y - g2), dn = v > 2.8 ? G.smooth(0.945, 1, ph) : G.smooth(0.88, 1, ph); if (dn > 0) f.y -= Math.max(0, c0) * dn; const cl0 = Math.min(0.018, f.t * 0.5) * (1 - dn); if (c0 < cl0) f.y += cl0 - c0; if (ph > 0.88 && Math.abs(sl) < 0.46 && c0 * (1 - dn) < 0.0025) f.early = true; { const xf = f.x, zf = f.z; near(f, ph < 0.75); if (Math.abs(sl) < 0.46) f.y += Math.max(0, ((xf - f.x) * sh + (zf - f.z) * ch) * Math.tan(sl)); } f.q.copy(qF); if (dt > 0) { f.vx = cl((f.x - x1) / dt, -5, 5); f.vz = cl((f.z - z1) / dt, -5, 5); } if (ph > (v < 2.8 ? 0.55 : 0.7) && v < 5) dip = Math.max(dip, Math.min(0.12, -f.gy * 0.7));
        }
      }
      const dd = Math.hypot(f.x - H.x, f.z - H.z), vy = H.y - f.y, mx = Math.sqrt(Math.max(0.01, info.len * info.len - dd * dd)); if (con && f.on && !f.off) over = Math.max(over, vy - mx);
    }
    // hips come down when a loaded leg cannot reach (steps, slopes, braking)
    const crouch = M.plant ? 0.075 : M.stand ? 0 : cl(-M.acc - 3, 0, 8) * 0.009 * G.smooth(0.5, 3, v); need = cl(M.drop + Math.max(over, -0.5) + (M.stand ? 0.0015 : 0), M.stand && over > -9 ? -0.022 : 0, 0.3); if (over > 0.003) { const e = Math.min(over, 0.14, 0.3 - M.drop) * (IK < 1 ? IK : 1); if (e > 0) { M.drop += e; m.Hips.position.y -= e; m.Hips.updateMatrixWorld(true); } } M.drop += (Math.max(need, Math.max(crouch, dip) || -1) - M.drop) * ex(need > M.drop ? 38 : 8, dt); if (Math.abs(M.drop) < 1e-4) M.drop = 0;
    for (let n = 0; n < 2; n++) { const s = SD[n], f = FT[s], F = m[s + 'Foot']; F.matrixWorld.decompose(A, qF, sc); if (IK < 1) { Tt.set(A.x + (f.x - A.x) * IK, A.y + (f.y - A.y) * IK, A.z + (f.z - A.z) * IK); qF.slerp(f.q, IK); } else { Tt.set(f.x, f.y, f.z); qF.copy(f.q); } solve(m, s, lat);
      // toes stay flat on the floor while the heel rises
      if (f.on || (M.stand && f.st > 0)) { const Tq = m[s + 'ToeBase'], p = pit(qF); if (raw.toe[n]) { qa.setFromAxisAngle(lat, -cl(p - (f.tilt || 0), 0, 0.95)); Tq.parent && qb.copy(qF).multiply(raw.toe[n]); qb.premultiply(qa); Tq.quaternion.copy(qa.copy(qF).invert()).multiply(qb); } } }
  }
  const qS = new T.Quaternion(), reach1 = (f) => Math.hypot(f.x - H.x, f.y - H.y, f.z - H.z) - info.len;
  // the sole lies on the slope it stands on (not on the edge of a step)
  function slope(P, f, sh, ch) { if (f.gb != null) return; f.gb = solY(P, f.px, f.pz); const s0 = Math.atan2(solY(P, f.px - sh * 0.1, f.pz - ch * 0.1) - solY(P, f.px + sh * 0.1, f.pz + ch * 0.1), 0.2); f.tilt = Math.abs(s0) < 0.46 ? s0 : 0; if (!f.tilt) { const d = f.heel ? 0.18 : -0.16, g = solY(P, f.px + sh * d, f.pz + ch * d); if (g > f.gb + 0.02) f.gb = g; } }
  // a foot in the air never goes farther than the leg reaches
  const near = (f, up) => { if (up) { const d3 = Math.hypot(f.x - H.x, f.y - H.y, f.z - H.z), r3 = info.len * (0.9985 - 0.0135 * Math.min(1, f.t / 0.12)); if (d3 > r3) { const k = r3 / d3; f.x = H.x + (f.x - H.x) * k; f.y = H.y + (f.y - H.y) * k; f.z = H.z + (f.z - H.z) * k; } return; } const y = H.y - f.y, r = info.len * (f.on ? 0.985 : 0.9985 - 0.0135 * Math.min(1, f.t / 0.12)), m = Math.sqrt(Math.max(0.01, r * r - y * y)), x = f.x - H.x, z = f.z - H.z, d = Math.hypot(x, z); if (d > m) { f.x = H.x + x * m / d; f.z = H.z + z * m / d; } };
  const pit = (q) => { v3.set(0, 0, 1).applyQuaternion(qb.copy(q).multiply(info.footInv)); return Math.asin(cl(-v3.y, -1, 1)); };
  function plant(P, f, S, dt) { // sole point on the ground: heel first, then the ball
    off.copy(S.heel).applyQuaternion(f.q); wt.copy(S.ball).applyQuaternion(f.q); const hl = off.y - (f.tilt ? Math.tan(f.tilt) * 0.2 : 0) < wt.y - 0.004; if (hl !== f.heel && f.t !== 0) { const n = hl ? off : wt; f.heel = hl; f.px = f.x + n.x; f.pz = f.z + n.z; if (f.tilt) f.gb = solY(P, f.px, f.pz); } const o = f.heel ? off : wt; if (f.gb == null) f.gb = solY(P, f.px, f.pz); f.x = f.px - o.x; f.z = f.pz - o.z; const y = f.gb - o.y; if (f.yb != null && Math.abs(y - f.yb) > 0.002) { f.yb += (y - f.yb) * ex(42, dt); f.y = f.yb; } else { f.yb = null; f.y = y; } }

  // additive layer: torso leads the turn, head looks where the camera / stick points, breathing, weight. Raw pose is restored before the next mix
  const raw = {}, ADD = ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head'], LEG = ['Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase', 'LeftShoulder', 'RightShoulder'];
  PS.before = (c) => {
    if (raw.c !== c) { raw.c = c; const m = G.People.boneMap(c.model); raw.b = ADD.concat(LEG).map((k) => m[k]).filter(Boolean); raw.q = raw.b.map((b) => b.quaternion.clone()); raw.p = m.Hips.position.clone(); raw.has = false; raw.m = m; raw.toe = SD.map((s) => m[s + 'ToeBase'].quaternion.clone()); FT.Left.init = FT.Right.init = 0; const b = G.People.manBase, q = new T.Quaternion(), p = new T.Vector3(), r = new T.Vector3(), u = new T.Vector3(), bm = G.People.boneMap(b); b.updateMatrixWorld(true); bm.LeftUpLeg.getWorldPosition(p); bm.LeftLeg.getWorldPosition(r); bm.LeftFoot.getWorldPosition(u); info.len = (p.distanceTo(r) + r.distanceTo(u)) * 0.9985; info.footInv = bm.LeftFoot.getWorldQuaternion(q).clone().invert(); raw.toe = SD.map((s) => bm[s + 'ToeBase'].quaternion.clone()); }
    if (raw.has) { for (let i = 0; i < raw.b.length; i++) raw.b[i].quaternion.copy(raw.q[i]); raw.m.Hips.position.copy(raw.p); }
  };
  PS.after = (P, c, dt, free) => {
    if (free && P.ground && !P.swim && !P.busy && !P.climb && M.landT > 0 && !(G.Combat && G.Combat.isAiming())) free = false; // the feet take the landing at once
    const m = raw.m, B = raw.b; for (let i = 0; i < B.length; i++) raw.q[i].copy(B[i].quaternion); raw.p.copy(m.Hips.position); raw.has = true;
    const lead = free ? 0 : cl(M.want != null ? G.angD(P.h, M.want) : 0, -0.9, 0.9) * 0.42 + cl(M.w * 0.05, -0.2, 0.2) * (free ? 0 : 1); M.tw += (lead - M.tw) * ex(10, dt);
    const cy = G.angD(P.h, G.cam.yaw), lk = free || M.stop && M.v > 0.5 ? 0 : Math.abs(cy) < 2 ? cl(cy, -1.05, 1.05) * (M.v > 3 ? 0.35 : 0.75) : 0; M.look += (lk - M.look) * ex(5, dt); const lp = free ? 0 : cl((G.cam.pitch - 0.15) * 0.5, -0.3, 0.3); M.lookP += (lp - M.lookP) * ex(5, dt);
    const tw = M.tw, still = free ? 0 : 1 - G.smooth(0.2, 1.4, M.as), pf = M.puff; M.br = (M.br || 0) + dt * (1.5 + pf * 3.1); const br = Math.sin(M.br), ba = (0.011 + pf * 0.05) * (0.35 + 0.65 * still);
    // standing: the weight rests on one leg and changes side now and then; while a foot steps it goes to the other one
    if (still > 0.02) { M.wt = (M.wt || 5) - dt; if (M.wt < 0) { M.wt = 5 + Math.random() * 6; M.side = M.side > 0 ? -1 : 1; if (M.stand && M.as < 0.05) FT[M.side > 0 ? 'Right' : 'Left'].go = true; } } const step = M.stand ? (FT.Left.st > 0 ? -1 : FT.Right.st > 0 ? 1 : 0) : 0, sxT = still * (step ? step * 0.03 : (M.side || 1) * 0.04 * G.smooth(0, 1, M.as < 0.1 ? 1 : 0)); M.sx += (sxT - M.sx) * ex(step ? 9 : 1.9, dt); const hr = M.sx / 0.03;
    if (!free) { const HB = m.Hips; HB.position.x += M.sx; HB.position.y -= Math.abs(M.sx) * 0.22 + M.drop + pf * still * 0.012; HB.rotateZ(hr * 0.04); HB.rotateY(hr * 0.03); }
    for (let i = 0; i < 3; i++) { const b = B[i]; b.rotateY(tw / 3); b.rotateZ(-c.root.rotation.z * -0.22 - hr * 0.017 * (free ? 0 : 1)); b.rotateX((i ? -1 : 0.6) * br * ba * 0.5 + pf * still * 0.055 + still * 0.014 - (M.pitch < 0 && !free ? M.pitch * -0.1 : 0) + (free ? 0 : cl((M.sw || 0) - M.pitch, -0.12, 0.16) * 0.28)); }
    for (let i = 3; i < 5; i++) { const b = B[i]; b.rotateY((M.look - tw * 0.3) * 0.5); b.rotateX(M.lookP * 0.5 + br * ba * 0.35 - pf * still * 0.05 - M.pitch * 0.45); }
    if (!free && ba > 0.012) { m.LeftShoulder.rotateZ(br * ba * 0.35); m.RightShoulder.rotateZ(-br * ba * 0.35); }
    if (!free && P.ground && !M.air && PS.info) {
      // steps: the body rises smoothly, the feet take each step
      if (M.ry0 == null || Math.abs(P.y - M.ry0) > 0.75) M.ry0 = P.y; const a0 = FT.Left, b0 = FT.Right, up = M.stand && a0.on && b0.on && a0.gb != null && b0.gb != null ? cl(Math.min(a0.gb, b0.gb) - P.y, 0, 0.35) : 0; M.ry0 += (P.y + up - M.ry0) * ex(M.as > 0.3 ? 15 : 22, dt); c.root.position.y = M.ry0; c.root.updateMatrixWorld(true); feet(P, c, dt, m); M.ex = P.x; M.ey = P.y; M.ez = P.z;
    } else { M.ik = 0; M.ex = null; M.drop *= Math.exp(-9 * dt); M.ry0 = null; FT.Left.init = FT.Right.init = 0; }
  };
  // ---------------------------------------------------------------- vaulting low walls and pulling up on high ones
  PS.tryClimb = (P, h, air) => {
    if (!PS.on || P.busy || P.climb || !G.Fis) return false; const fx = Math.sin(h), fz = Math.cos(h), py = P.y;
    // every collider the line in front of the body crosses, as [enter, leave] along it: a 3 cm pane of glass counts as much as a brick wall
    const L = [], seen = new Set(); for (let d = 0; d <= 4.2; d += 1.4) for (const [sx, sz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) for (const c of G.colsNear(P.x + fx * d + sx, P.z + fz * d + sz)) {
      if (seen.has(c)) continue; seen.add(c); if (c.h < py + 0.1 || c.y0 > py + 4.6) continue; const q = c.rot; let ox, oz, ux, uz, hw, hd;
      if (q) { const rx = P.x - q.cx, rz = P.z - q.cz; ox = rx * q.c - rz * q.s; oz = rx * q.s + rz * q.c; ux = fx * q.c - fz * q.s; uz = fx * q.s + fz * q.c; hw = q.hw; hd = q.hd; } else { ox = P.x - (c.x0 + c.x1) / 2; oz = P.z - (c.z0 + c.z1) / 2; ux = fx; uz = fz; hw = (c.x1 - c.x0) / 2; hd = (c.z1 - c.z0) / 2; }
      let a = -1, b = 4.2; for (const [o, u, w] of [[ox, ux, hw + 0.03], [oz, uz, hd + 0.03]]) { if (Math.abs(u) < 1e-6) { if (Math.abs(o) > w) { b = -9; break; } continue; } const t1 = (-w - o) / u, t2 = (w - o) / u; a = Math.max(a, Math.min(t1, t2)); b = Math.min(b, Math.max(t1, t2)); } if (b > a && b > 0.12) L.push({ a, b, y0: c.y0, h: c.h }); }
    const reach = air ? 0.75 : 0.95 + Math.min(0.6, M.v * 0.12); let c0 = null; for (const c of L) if (c.a <= reach && c.y0 < py + 1.7 && c.h > py + (air ? 0.15 : 0.42) && (!c0 || c.a < c0.a)) c0 = c;
    let top, d0 = 0, d1, carT = false; if (!c0) { for (let d = 0.35; d <= 1.1; d += 0.12) { const y = G.standY(P.x + fx * d, P.z + fz * d, py + 1.55, 0); if (y > py + 0.6 && y > G.ground(P.x + fx * d, P.z + fz * d) + 0.3) { top = y; d0 = d; carT = true; break; } } if (!carT) return false; }
    else { // the wall is everything stacked there (kerb + glass + rail); a gap a body cannot go through is part of it too
      d0 = Math.max(0.2, c0.a); top = c0.h; for (let n = 0, more = true; more && n < 12; n++) { more = false; for (const c of L) if (c.h > top + 0.01 && c.y0 < top + 1.25 && c.a < d0 + 0.4 && c.b > d0 - 0.1) { top = c.h; more = true; } } }
    const rise = top - py; if (rise > 2.75 || rise < 0.2) return false; // how thick is it, and what is behind?
    if (carT) { for (d1 = d0; d1 < d0 + 2.4; d1 += 0.09) if (G.standY(P.x + fx * d1, P.z + fz * d1, top + 0.1, 0.1) < top - 0.5) break; } else { d1 = d0; for (let n = 0, more = true; more && n < 20; n++) { more = false; for (const c of L) if (c.h > top - 0.35 && c.y0 < top && c.a <= d1 + 0.06 && c.b > d1 + 0.001) { d1 = c.b; more = true; } } d1 = Math.min(d1, d0 + 2.4); }
    const thick = d1 - d0, over = thick < 0.75, dE = over ? d1 + 0.42 : d0 + 0.42; for (const c of L) if (c.h > top + 0.05 && c.y0 < top + 1.25 && c.a < dE + 0.15 && c.b > d0 - 0.15) return false; // something else in the way up there
    let ex = P.x + fx * dE, ez = P.z + fz * dE, ey = over ? G.standY(ex, ez, top, 0.05) : top; const o = { x: ex, z: ez }; if (G.pushOut(o, 0.26, (over ? Math.max(ey, top - 0.9) : ey) + 0.35)) { if (Math.hypot(o.x - ex, o.z - ez) > 0.3) { if (!over) return false; ex = P.x + fx * (d0 + thick / 2); ez = P.z + fz * (d0 + thick / 2); ey = top; const q = { x: ex, z: ez }; if (G.pushOut(q, 0.12, ey + 0.35)) return false; } else { ex = o.x; ez = o.z; } }
    const low = rise < 1.3, fall = Math.max(0, top - ey), mid = d0 + thick / 2; P.climb = { t: 0, up: low ? 0.24 : 0.34 + rise * 0.17, go: low ? 0.3 : 0.42, x: P.x, y: P.y, z: P.z, ex, ez, ey, top, h, low, over, fall, mx: P.x + fx * mid, mz: P.z + fz * mid, wx: P.x + fx * Math.max(0, d0 - 0.3), wz: P.z + fz * Math.max(0, d0 - 0.3), v: M.v, over2: over && fall > 0.3 }; P.vy = 0; M.stop = M.plant = null; M.w = 0; M.stand = false; G.sfx.play('step', 1.3); return true;
  };
  const eas = (k) => k * k * (3 - 2 * k);
  PS.climbStep = (P, c, dt) => {
    const C = P.climb; C.t += dt; P.h += G.angD(P.h, C.h) * Math.min(1, dt * 16); let clip; const hang = C.top - (C.low ? 0.95 : 1.55);
    if (C.t < C.up) { const k = C.t / C.up, e = eas(k); if (C.low) { P.x = C.x + (C.wx - C.x) * e; P.z = C.z + (C.wz - C.z) * e; P.y = C.y + Math.max(0, C.top - 0.62 - C.y) * e; clip = 0.12 + 0.2 * k; } else { P.x = C.x + (C.wx - C.x) * Math.min(1, e * 1.6); P.z = C.z + (C.wz - C.z) * Math.min(1, e * 1.6); const j = Math.min(1, k * 2.2); P.y = k < 0.45 ? C.y + Math.max(0, hang - C.y) * eas(j) : Math.max(hang, C.y) + (C.top - 0.75 - Math.max(hang, C.y)) * eas((k - 0.45) / 0.55); clip = k < 0.45 ? 0.02 : 0.02 + 0.26 * (k - 0.45) / 0.55; } C.py = P.y; }
    else if (C.t < C.up + C.go) { const k = (C.t - C.up) / C.go, e = eas(k); const tx = C.over ? C.mx + (C.ex - C.mx) * 0.55 : C.ex, tz = C.over ? C.mz + (C.ez - C.mz) * 0.55 : C.ez; P.x = C.wx + (tx - C.wx) * e; P.z = C.wz + (tz - C.wz) * e; const lift = C.over ? C.top - 0.3 : C.top; P.y = C.py + (lift - C.py) * Math.min(1, k * 1.7); clip = 0.3 + 0.3 * k; }
    else { P.x = C.over ? P.x + (C.ex - P.x) * Math.min(1, dt * 12) : C.ex; P.z = C.over ? P.z + (C.ez - P.z) * Math.min(1, dt * 12) : C.ez; P.climb = null; if (C.over) { P.vy = -0.6; P.ground = false; P.y = Math.max(P.y, C.ey); } else { P.y = C.top; P.ground = true; P.vy = 0; } const v = Math.min(3.4, Math.max(1.4, C.v * 0.75)); P.vx = Math.sin(P.h) * v; P.vz = Math.cos(P.h) * v; M.v = M.as = v; G.sfx.play('land', 0.35); clip = 0.62; }
    const tgt = { escala: 1 }; for (const n in c.A) { const t = tgt[n] || 0, w = c.w[n] || 0; c.w[n] = w + (t - w) * Math.min(1, dt * 18); c.A[n].setEffectiveWeight(c.w[n]); c.A[n].timeScale = 0; } if (c.A.escala) c.A.escala.time = Math.min(0.66, clip);
    c.root.rotation.x = 0; c.root.rotation.z = 0; c.root.position.set(P.x, P.y, P.z); c.root.rotation.y = P.h; PS.before(c); c.mix.update(dt); if (!C.low && C.t < C.up * 0.6) { const m = raw.m, a = Math.min(1, C.t / 0.12); for (const s of ['Left', 'Right']) { reach(m[s + 'Arm'], m[s + 'ForeArm'], P, s === 'Left' ? 1 : -1, C, a); } } PS.after(P, c, dt, true);
  };
  const _v = new T.Vector3(), _w = new T.Vector3(), _qa = new T.Quaternion(), _qb = new T.Quaternion();
  function reach(arm, fore, P, sd, C, a) { arm.updateWorldMatrix(true, false); arm.getWorldPosition(_v); fore.getWorldPosition(_w).sub(_v).normalize(); const t = new T.Vector3(C.wx + Math.sin(C.h) * 0.36 + Math.cos(C.h) * 0.22 * sd, C.top, C.wz + Math.cos(C.h) * 0.36 - Math.sin(C.h) * 0.22 * sd).sub(_v).normalize(); _qa.setFromUnitVectors(_w, t); arm.getWorldQuaternion(_qb); _qa.multiply(_qb); arm.parent.getWorldQuaternion(_qb); _qb.invert().multiply(_qa); arm.quaternion.slerp(_qb, a); arm.updateMatrixWorld(true); fore.quaternion.slerp(_qa.identity(), a * 0.7); }
})();

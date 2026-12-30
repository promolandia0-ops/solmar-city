// ============================================================================
// SOLMAR CITY — people.js  (owner: Agent 1)
// Player + pedestrians with real skinned humans.
//  * Models: readyplayer.me.glb (man), Michelle.glb (woman).
//  * Animations: Xbot.glb clips (idle/walk/run/agree/headShake) RETARGETED at load
//    time (world-space delta retarget against a T-pose-aligned reference, baked to
//    new clips per skeleton). Michelle keeps her own SambaDance (beach dancers).
//  * Three tiers:
//     - player: full RPM model (all sub-meshes, morphs), speed-matched locomotion;
//     - near peds (≈24, < ~60 m): skinned, 1 draw call each (RPM sub-meshes merged
//       with a runtime texture atlas), animation LOD + frustum culling;
//     - crowd (≈200-280, 35–240 m): pre-skinned, decimated pose meshes (6 walk frames
//       + idle) drawn with InstancedMesh → 14 draw calls for the whole crowd, per-
//       instance shirt / pants / skin colours via a tiny shader patch.
//    Crowd agents that come close are handed over to free near peds (seamless).
// ============================================================================
(function () {
  const G = window.G, T = G.T;
  const QS = new URLSearchParams(location.search);
  const TAU = Math.PI * 2;
  G.noReflect = G.noReflect || [];

  // ------------------------------------------------------------------ retarget
  const comp = (a, i, c) => (c === 0 ? a.getX(i) : c === 1 ? a.getY(i) : c === 2 ? a.getZ(i) : a.getW(i));
  const keyOf = (n) => n.replace(/^mixamorig:?/, '');
  function boneMap(root) { const m = {}; root.traverse((b) => { if (b.isBone && !m[keyOf(b.name)]) m[keyOf(b.name)] = b; }); return m; }
  const PREF = ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'HeadTop_End', 'LeftHandMiddle1', 'RightHandMiddle1', 'LeftToeBase', 'RightToeBase', 'LeftArm', 'RightArm', 'LeftLeg', 'RightLeg', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'];
  function mainChild(b, ok) {
    let best = null;
    for (const c of b.children) if (c.isBone && ok(keyOf(c.name))) { if (PREF.includes(keyOf(c.name))) return c; if (!best) best = c; }
    return best;
  }
  const _v1 = new T.Vector3(), _v2 = new T.Vector3(), _v3 = new T.Vector3(), _v4 = new T.Vector3();
  const _q1 = new T.Quaternion(), _q2 = new T.Quaternion(), _q3 = new T.Quaternion();
  // Rotate every target bone so its direction to its main child matches the source rest pose
  // (turns the RPM A-pose into the Xbot T-pose) → both references are the same pose.
  function alignToSource(tgtRoot, srcMap) {
    tgtRoot.updateMatrixWorld(true);
    const order = []; tgtRoot.traverse((b) => { if (b.isBone) order.push(b); });
    for (const b of order) {
      const k = keyOf(b.name); if (!srcMap[k] || k === 'Hips') continue;
      const c = mainChild(b, (kk) => !!srcMap[kk]); if (!c) continue;
      const sb = srcMap[k], sc = srcMap[keyOf(c.name)];
      b.getWorldPosition(_v1); c.getWorldPosition(_v2); _v2.sub(_v1);
      sb.getWorldPosition(_v3); sc.getWorldPosition(_v4); _v4.sub(_v3);
      if (_v2.lengthSq() < 1e-10 || _v4.lengthSq() < 1e-10) continue;
      _q1.setFromUnitVectors(_v2.normalize(), _v4.normalize());
      b.getWorldQuaternion(_q2); _q2.premultiply(_q1);
      b.parent.getWorldQuaternion(_q3); b.quaternion.copy(_q3.invert().multiply(_q2));
      b.updateMatrixWorld(true);
    }
  }
  function bakeRetarget(srcBase, tgtBase, clip, fps = 30, opts = {}) {
    const src = T.SkeletonUtils.clone(srcBase), tgt = T.SkeletonUtils.clone(tgtBase);
    src.updateMatrixWorld(true);
    const sMap = boneMap(src), tMap = boneMap(tgt);
    const srcRefQ = {}, srcHipsRef = new T.Vector3();
    for (const k in sMap) srcRefQ[k] = sMap[k].getWorldQuaternion(new T.Quaternion());
    sMap.Hips.getWorldPosition(srcHipsRef);
    alignToSource(tgt, sMap);
    const order = []; tgt.traverse((b) => { if (b.isBone) order.push(b); });
    const refW = new Map(), refLocal = new Map();
    for (const b of order) { refW.set(b, b.getWorldQuaternion(new T.Quaternion())); refLocal.set(b, b.quaternion.clone()); }
    const tHips = tMap.Hips, tHipsRef = tHips.getWorldPosition(new T.Vector3());
    const hipsParentInv = new T.Matrix4().copy(tHips.parent.matrixWorld).invert();
    const hipsScale = tHipsRef.y / srcHipsRef.y;
    const mix = new T.AnimationMixer(src), action = mix.clipAction(clip); if (opts.oneShot) { action.setLoop(T.LoopOnce, 1); action.clampWhenFinished = true; } action.play();
    const n = Math.max(2, Math.round(clip.duration * fps) + 1), times = new Float32Array(n);
    const qv = order.map(() => new Float32Array(n * 4)), pv = new Float32Array(n * 3);
    const des = new Map(), tmp = new T.Quaternion(), inv = new T.Quaternion();
    for (let f = 0; f < n; f++) {
      const t = (clip.duration * f) / (n - 1); times[f] = t;
      mix.setTime(t); src.updateMatrixWorld(true);
      order.forEach((b, i) => {
        const k = keyOf(b.name), sb = sMap[k];
        const pW = des.get(b.parent) || b.parent.getWorldQuaternion(new T.Quaternion());
        let W;
        if (sb) { sb.getWorldQuaternion(tmp); W = tmp.clone().multiply(inv.copy(srcRefQ[k]).invert()).multiply(refW.get(b)); }
        else W = pW.clone().multiply(refLocal.get(b));
        des.set(b, W);
        const L = pW.clone().invert().multiply(W);
        qv[i][f * 4] = L.x; qv[i][f * 4 + 1] = L.y; qv[i][f * 4 + 2] = L.z; qv[i][f * 4 + 3] = L.w;
      });
      sMap.Hips.getWorldPosition(_v1); _v1.sub(srcHipsRef).multiplyScalar(hipsScale);
      if (opts.inPlace) { _v1.x = 0; _v1.z = 0; }
      _v1.add(tHipsRef).applyMatrix4(hipsParentInv);
      pv[f * 3] = _v1.x; pv[f * 3 + 1] = _v1.y; pv[f * 3 + 2] = _v1.z;
      des.clear();
    }
    for (const a of qv) for (let f = 1; f < n; f++) { const o = (f - 1) * 4, p = f * 4; if (a[o] * a[p] + a[o + 1] * a[p + 1] + a[o + 2] * a[p + 2] + a[o + 3] * a[p + 3] < 0) for (let c = 0; c < 4; c++) a[p + c] = -a[p + c]; }
    const tracks = order.map((b, i) => new T.QuaternionKeyframeTrack(b.name + '.quaternion', times, qv[i]));
    tracks.push(new T.VectorKeyframeTrack(tHips.name + '.position', times, pv));
    mix.stopAllAction(); mix.uncacheRoot(src);
    return new T.AnimationClip(clip.name, clip.duration, tracks);
  }

  // ------------------------------------------------------------------ assets
  let XB = null; const RB = G.Bodies;
  const CLIPS = { man: {}, woman: {} };
  const SRC_CLIPS = ['idle', 'walk', 'run', 'agree', 'headShake'];
  // stride (m per cycle) and phase alignment measured on the Xbot clips (see report)
  const WALK_L = 1.42, RUN_L = 2.45, RUN_OFF = 0.05, STEP_PH = [0.3, 0.8];
  let manBase = null, womanBase = null;

  // vertex clustering decimation (keeps atlas cells apart so UVs stay inside their texture)
  function decimate(P, uv, index, cs) {
    const n = P.length / 3, rep = new Int32Array(n), map = new Map(), keep = [];
    for (let i = 0; i < n; i++) {
      const cell = uv ? Math.floor(uv.getX(i) * 3) + Math.floor(uv.getY(i) * 3) * 3 : 0;
      const k = Math.floor(P[i * 3] / cs) + ',' + Math.floor(P[i * 3 + 1] / cs) + ',' + Math.floor(P[i * 3 + 2] / cs) + ',' + cell;
      let r = map.get(k); if (r === undefined) { r = keep.length; map.set(k, r); keep.push(i); } rep[i] = r;
    }
    const idx = index ? index.array : null, tri = idx ? idx.length : n, I = [];
    for (let t = 0; t < tri; t += 3) {
      const a = rep[idx ? idx[t] : t], b = rep[idx ? idx[t + 1] : t + 1], c = rep[idx ? idx[t + 2] : t + 2];
      if (a !== b && b !== c && a !== c) I.push(a, b, c);
    }
    const geo = new T.BufferGeometry(), np = new Float32Array(keep.length * 3), nu = new Float32Array(keep.length * 2);
    keep.forEach((i, k) => { np[k * 3] = P[i * 3]; np[k * 3 + 1] = P[i * 3 + 1]; np[k * 3 + 2] = P[i * 3 + 2]; if (uv) { nu[k * 2] = uv.getX(i); nu[k * 2 + 1] = uv.getY(i); } });
    geo.setAttribute('position', new T.BufferAttribute(np, 3)); geo.setAttribute('uv', new T.BufferAttribute(nu, 2));
    geo.setIndex(I); geo.computeVertexNormals();
    return geo;
  }

  // Contextual upper-body layer. The source UAL poses must not replace the hips,
  // legs or pelvis translation: benches/cockpits have their own contact IK, and
  // the walking controller has measured stride phases and planted-foot IK.
  // Sample quaternion tracks on demand; no additional AnimationActions per NPC.
  const torso = new Set(['Spine', 'Spine1', 'Spine2', 'Neck', 'Head']);
  const upper = (k) => torso.has(k) || /^(Left|Right)(Shoulder|Arm|ForeArm|Hand.*)$/.test(k);
  const poseCache = new WeakMap(), roleCache = new WeakMap(), poseQ = new T.Quaternion();
  let actorPool = null, distPool = null, actorN = -1, distN = -1;
  function roleOf(c) {
    const a = G.Ator && G.Ator.pool, d = G.Dist && G.Dist._pool;
    if (a && (a !== actorPool || a.length !== actorN)) { actorPool = a; actorN = a.length; for (const o of a) roleCache.set(o.c, o); }
    if (d && (d !== distPool || d.length !== distN)) { distPool = d; distN = d.length; for (const o of d) roleCache.set(o.c, o); }
    return roleCache.get(c)?.role;
  }
  function queueVisual(c, name, strength, phase = null) {
    if (name && c.A[name]) c._visualNext = { name, strength, phase };
  }
  function contextVisual(c, name, speed = 0, air = false) {
    const P = G.Player;
    if (P && c === P.c) {
      if (P.fall || P.swim || air || P.climb) return;
      if (name === 'idle' && P.vehicle && !P.vehicle.fake && P.vehicle.kind !== 'paraq') return queueVisual(c, 'driveIdle', 0.65);
      if (name === 'idle' && P.sentado && !P.vehicle) return queueVisual(c, 'sitIdle', 0.7);
      if (P.vehicle || P.sentado || (G.Combat && G.Combat.isAiming())) return;
      if (G.Carga && G.Carga.k) return queueVisual(c, 'carry', 0.7, speed > 0.1 ? c.ph : 0.2);
      if (P.pega > 0 && speed < 0.5) return queueVisual(c, 'interact', 0.7, G.clamp(1 - P.pega / 0.5, 0, 0.99));
      return;
    }
    const r = roleOf(c);
    if (name === 'idle' && r && !r.fleeing && (r.sit || r.type === 'sit' || r.type === 'ground')) return queueVisual(c, 'sitIdle', 0.7);
    if (r && r.carry && !r.reach && !r.fleeing) return queueVisual(c, 'carry', 0.7, speed > 0.1 ? c.ph : 0.2);
    if (name === 'walk' && speed >= 0.45 && speed < 1.9 && /^(terno2|ternof)$/.test(c.body || '')) return queueVisual(c, 'walkFormal', 0.75, c.ph);
  }
  function applyVisual(c, dt) {
    const next = c._visualNext; c._visualNext = null; let layer = c._visual;
    if (!next && !layer) return;
    if (next && (!layer || layer.name !== next.name)) layer = c._visual = { name: next.name, w: 0, phase: 0 };
    const a = c.A[layer.name]; if (!a) { c._visual = null; return; }
    const k = 1 - Math.exp(-Math.min(0.1, Math.max(0, dt)) * 12);
    layer.w += ((next ? next.strength : 0) - layer.w) * k;
    if (layer.w < 0.002 && !next) { c._visual = null; return; }
    if (next && next.phase != null) layer.phase = next.phase;
    else layer.phase = (layer.phase + Math.max(0, dt) / Math.max(0.1, a.getClip().duration)) % 1;
    if (!c._visualBones) c._visualBones = boneMap(c.model);
    const clip = a.getClip(), limited = layer.name === 'sitIdle' || layer.name === 'driveIdle'; let cache = poseCache.get(clip);
    if (!cache) {
      const tracks = [];
      for (const t of clip.tracks) if (t.name.endsWith('.quaternion')) {
        const bone = keyOf(t.name.slice(0, -11));
        if (upper(bone)) tracks.push({ bone, sample: t.createInterpolant(new Float32Array(4)) });
      }
      poseCache.set(clip, cache = tracks);
    }
    layer.n = 0;
    for (const t of cache) {
      if (limited && !torso.has(t.bone)) continue;
      const b = c._visualBones[t.bone]; if (!b) continue;
      const q = t.sample.evaluate(layer.phase * clip.duration);
      b.quaternion.slerp(poseQ.fromArray(q).normalize(), layer.w); layer.n++;
    }
    // Downstream hand/seat IK and object attachments read matrixWorld this frame.
    c.root.updateMatrixWorld(true);
  }

  // Detail pass for existing grip/interaction IK. Only the terminal Head bone
  // is changed: neck, shoulders, hands, hips, position and gameplay pose are not
  // touched. The original full clips remain available in the common bank.
  const headDetailCache = new WeakMap();
  function visualHead(c, name, phase, strength = 0.55) {
    const clip = c?.A?.[name]?.getClip(); if (!clip) return false;
    let track = headDetailCache.get(clip);
    if (track === undefined) {
      const t = clip.tracks.find(t => t.name.endsWith('.quaternion') && keyOf(t.name.slice(0, -11)) === 'Head');
      headDetailCache.set(clip, track = t ? t.createInterpolant(new Float32Array(4)) : null);
    }
    if (!track) return false;
    const b = (c._visualBones || (c._visualBones = boneMap(c.model))).Head;
    if (!b) return false;
    phase = G.clamp(phase, 0, 1);
    b.quaternion.slerp(poseQ.fromArray(track.evaluate(phase * clip.duration)).normalize(), G.clamp(strength, 0, 1));
    b.updateMatrixWorld(true);
    c._headVisual = { name, phase, strength };
    return true;
  }

  // ------------------------------------------------------------------ character instance
  function makeChar(kind, variant, opts = {}) {
    // kind: 'player' | 'man' | 'woman'; opts.body = body key, opts.set = body set (see bodies.js)
    const model = T.SkeletonUtils.clone(kind === 'player' ? RB.cache['hero_' + RB.hero].scene : kind === 'woman' ? womanBase : manBase);
    if (kind === 'player' && window.Personagem) window.Personagem.umEsqueleto(model);
    const root = new T.Group(); root.add(model); root.rotation.order = 'YXZ';
    G.scene.add(root); G.noReflect.push(root);
    const clips = CLIPS[kind === 'player' && CLIPS.hero ? 'hero' : kind === 'woman' ? 'woman' : 'man'];
    const mix = new T.AnimationMixer(model), A = {};
    for (const n in clips) { A[n] = mix.clipAction(clips[n]); A[n].play(); A[n].setEffectiveWeight(n === 'idle' ? 1 : 0); }
    const meshes = []; model.traverse((m) => { if (m.isMesh) meshes.push(m); });
    const c = { root, model, mix, A, meshes, kind, w: { idle: 1 }, ph: Math.random(), acc: 0, shadow: true };
    const mixUpdate = mix.update.bind(mix);
    mix.update = (dt) => { const result = mixUpdate(dt); applyVisual(c, dt); return result; };
    if (kind !== 'player') RB.chars.push(c); if (kind !== 'player') RB.dress(c, opts.body || RB.pick(opts.set || kind, variant));
    return c;
  }
  // idle / walk / run blend; walk+run phase-synchronised and driven by distance travelled (no foot sliding)
  function locomote(c, speed, dt, swimMode) {
    const A = c.A, wRun = G.smooth(1.9, 3.8, speed), wMove = G.smooth(0.08, 0.55, speed);
    const PR = G.Passo && G.Passo.npcRun, L = WALK_L + ((PR ? 2.4 + G.clamp(speed - 3.6, -0.4, 5) * 0.42 : RUN_L) - WALK_L) * wRun, prev = c.ph;
    c.ph = (c.ph + ((speed * dt) / L) * (swimMode ? 0.55 : 1)) % 1;
    const wSprint = A.sprint ? G.smooth(5.5, 7.5, speed) : 0, k = Math.min(1, dt * 8), tgt = { idle: 1 - wMove, walk: wMove * (1 - wRun), run: wMove * wRun * (1 - wSprint), sprint: wMove * wRun * wSprint };
    for (const n in A) { const t = tgt[n] || 0; c.w[n] = (c.w[n] || 0) + (t - (c.w[n] || 0)) * k; A[n].setEffectiveWeight(c.w[n]); }
    A.idle.timeScale = 1; A.walk.timeScale = 0; A.run.timeScale = 0;
    A.walk.time = c.ph * A.walk.getClip().duration;
    A.run.time = ((c.ph + (PR || RUN_OFF)) % 1) * A.run.getClip().duration;
    if (A.sprint) { A.sprint.timeScale = 0; A.sprint.time = ((c.ph + (G.Passo?.info?.sprint?.td || 0)) % 1) * A.sprint.getClip().duration; }
    if (!swimMode) contextVisual(c, 'walk', speed);
    if (speed > 0.3 && !swimMode && c.onStep) for (const s of STEP_PH) { const crossed = prev <= c.ph ? prev < s && c.ph >= s : prev < s || c.ph >= s; if (crossed) c.onStep(speed); }
  }
  function playPose(c, name, dt, ts = 1) {
    if (!c.A[name]) name = 'idle';
    const k = Math.min(1, dt * 4);
    for (const n in c.A) { const t = n === name ? 1 : 0; c.w[n] = (c.w[n] || 0) + (t - (c.w[n] || 0)) * k; c.A[n].setEffectiveWeight(c.w[n]); }
    c.A[name].timeScale = ts;
    contextVisual(c, name);
  }

  // ------------------------------------------------------------------ vehicle collision
  function carPush(o, r) {
    if (o === G.Player && G.Metro && G.Metro.ride) return null; // aboard the train
    if (G.Veh && G.Veh.pushOut) return G.Veh.pushOut(o, r);
    if (!G.Veh) return null;
    let hitV = null;
    for (const v of G.Veh.list) {
      const dx = o.x - v.x, dz = o.z - v.z; if (dx * dx + dz * dz > 30) continue;
      if (G.Player && G.Player.vehicle === v) continue;
      const fx = Math.sin(v.h), fz = Math.cos(v.h);
      const hw = (v.kind === 'jet' ? 0.6 : v.hw || 0.98) + r, hl = (v.kind === 'jet' ? 1.75 : v.hl || 2.38) + r;
      const lf = dx * fx + dz * fz, lr = dx * -fz + dz * fx;
      if (Math.abs(lf) >= hl || Math.abs(lr) >= hw) continue;
      const pf = hl - Math.abs(lf), pr = hw - Math.abs(lr);
      if (pf < pr) { const d = pf * (Math.sign(lf) || 1); o.x += fx * d; o.z += fz * d; }
      else { const d = pr * (Math.sign(lr) || 1); o.x += -fz * d; o.z += fx * d; }
      hitV = v;
    }
    return hitV;
  }

  // ------------------------------------------------------------------ knockdown
  function startFall(o, vx, vz) { carPush(o, 0.4);
    const s = Math.hypot(vx, vz) || 1, k = Math.min(9, 2 + s * 0.35);
    o.fall = { t: 0, vx: (vx / s) * k, vz: (vz / s) * k, vy: Math.min(6, 1.5 + s * 0.12), ang: 0, lie: 1.7 + Math.random() * 1.5 };
    if (!G.Fis) o.h = Math.atan2(-vx, -vz); // face the car, fall backwards away from it
    { const f = G.focus || G.Player, d = o === G.Player ? 0 : Math.hypot(o.x - f.x, o.z - f.z); if (d < 60) setTimeout(() => G.sfx.play('corpo', 1 / (1 + Math.pow(d / 11, 1.4))), 330); }
  }
  function updateFall(o, c, dt) {
    if (G.Fis && !o.fall.noRag) { const q = G.Fis.fall(o, c, dt); if (q !== undefined) return q; }
    const f = o.fall; f.t += dt;
    const g = G.ground(o.x, o.z);
    if (f.vy !== 0 || o.y > g + 0.01) { f.vy -= 20 * dt; o.y += f.vy * dt; if (o.y <= g) { o.y = g; f.vy = 0; } }
    o.x += f.vx * dt; o.z += f.vz * dt; f.vx *= Math.exp(-2.8 * dt); f.vz *= Math.exp(-2.8 * dt);
    G.pushOut(o, 0.35, o.y + 0.2);
    const down = f.t < f.lie, target = down ? -Math.PI / 2 : 0;
    f.ang += (target - f.ang) * Math.min(1, dt * (down ? 7 : 3.2));
    if (c.A.knock) { // captured fall → lies → gets up
      const D = c.A.knock.getClip().duration, U = c.A.getup.getClip().duration; if (f.pre == null) f.pre = f.t < 0.1 && f.ang < -1.2 ? 1 : 0; const up = f.t - f.lie, n = f.lie > 1e8 && c.A.die ? 'die' : up > 0 ? 'getup' : 'knock', k = Math.min(1, dt * (n === 'getup' ? 14 : 16)); c.root.rotation.x = 0;
      for (const q in c.A) { const t = q === n ? 1 : 0; c.w[q] = (c.w[q] || 0) + (t - (c.w[q] || 0)) * k; c.A[q].setEffectiveWeight(c.w[q]); if (q !== 'idle') c.A[q].timeScale = 0; }
      c.A.knock.time = Math.min(D - 0.01, f.pre ? D : f.t * 1.1); c.A.getup.time = G.clamp(up * 1.05, 0, U - 0.01); if (n === 'die') c.A.die.time = Math.min(c.A.die.getClip().duration - 0.01, f.t);
      if (up * 1.05 >= U) { o.fall = null; c.w = { getup: 1 }; for (const q in c.A) if (q !== 'getup') c.w[q] = 0; return true; } return false; }
    c.root.rotation.x = f.ang;
    playPose(c, 'idle', dt * 3, down ? 0.05 : 1);
    if (!down && Math.abs(f.ang) < 0.03) { c.root.rotation.x = 0; o.fall = null; return true; }
    return false;
  }

  // ------------------------------------------------------------------ player
  const P = (G.Player = {
    x: 416, y: 0, z: 40, h: -Math.PI / 2, vx: 0, vz: 0, vy: 0, swim: false, vehicle: null, ground: true, fall: null, c: null, obj: null,
    enterVehicle(v) { this.vehicle = v; this.fall = null; if (this.c) this.c.root.visible = false; },
    exitVehicle(a) {
      this.vehicle = null; this.x = a.x; this.z = a.z; this.h = a.h; this.vx = this.vz = this.vy = 0;
      this.y = a.swim ? G.WL - 1.3 : G.ground(a.x, a.z); this.swim = !!a.swim; this.ground = !a.swim;
      if (this.c) { this.c.root.visible = true; this.c.root.rotation.x = 0; }
    },
    hit(vx, vz) { if ((G.Metro && G.Metro.ride) || this.vehicle || this.fall || this.swim) return; startFall(this, vx, vz); G.shake(0.5); },
  });
  let wasSwim = false, jumpHeld = false, airT = 0;
  function updatePlayer(dt) {
    if (G.Samu && G.Samu.controlsPatient()) return;
    const c = P.c;
    if (P.vehicle) { const v = P.vehicle; P.x = v.x; P.y = v.y; P.z = v.z; P.h = v.h; c.root.visible = false; return; }
    c.root.visible = !G.noPeopleTest;
    if (P.sentado && G.Bancos.passo(P, c, dt)) return;
    if (P.fall) { if (G.Passo && G.Passo.on) G.Passo.reset(); c.root.rotation.z = 0; if (updateFall(P, c, dt)) P.vx = P.vz = 0; c.root.position.set(P.x, P.y, P.z); c.root.rotation.y = P.h; c.mix.update(dt); return; }
    // real displacement since last frame (catches every push-back: walls, cars, ledges)
    if (P._px !== undefined && P._pdt > 0) { const sv = Math.hypot(P.vx, P.vz) || 1; P._mv = Math.max(0, ((P.x - P._px) * P.vx + (P.z - P._pz) * P.vz) / sv / P._pdt); }
    P._px = P.x; P._pz = P.z; P._pdt = dt;
    const inp = G.inp; let mx = inp.mx, my = inp.my;
    const aw = QS.get('autowalk'); if (aw) { my = 1; mx = 0; } // test hook (harness only)
    const yaw = G.cam.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw);
    const dx = fx * my - fz * mx, dz = fz * my + fx * mx, mag = Math.min(1, Math.hypot(mx, my));
    const run = (inp.run || aw === 'run') && G.canRun !== false;
    if (P.climb) { G.Passo.climbStep(P, c, dt); return; }
    const wl = G.waterY(P.x, P.z), deep = G.isDeepWater(P.x, P.z, wasSwim ? 1.15 : 1.4) && P.y < wl + (wasSwim ? 2.5 : -0.9);
    if (deep) { wasSwim = true; P.swim = true; if (G.Passo) G.Passo.reset(); G.Agua.swim(P, c, dt, inp, dx, dz, mag, run); c.root.position.set(P.x, P.y, P.z); c.root.rotation.y = P.h; G.Passo.before(c); c.mix.update(dt); return; }
    if (wasSwim) { G.Agua.leave(P); P.y = Math.max(G.ground(P.x, P.z), P.y - 1.2); }
    P.dive = 0;
    P.swim = deep; wasSwim = deep;
    let sp = 0;
    if (mag > 0.08) {
      if (deep) sp = run ? 2.6 : 1.5 * Math.min(1, mag / 0.8);
      else sp = run ? 5.6 * (G.runMul || 1) : mag < 0.75 ? 1.5 * (mag / 0.75) : 1.5 + ((mag - 0.75) / 0.25) * 1.6;
    }
    const PS = G.Passo, body = PS && PS.on && P.ground && !deep && !(G.Combat && G.Combat.isAiming()); // body-driven movement
    if (body) PS.move(P, dt, mag, Math.atan2(dx, dz), run);
    else {
    if (PS && PS.on) { PS.M.stop = PS.M.plant = null; PS.M.w *= 0.9; if (!deep && mag > 0.08) sp = Math.min(3.4, 0.8 + mag * 2.6); }
    const l = Math.hypot(dx, dz) || 1, tx = (dx / l) * sp, tz = (dz / l) * sp;
    const cur = Math.hypot(P.vx, P.vz), acc = (sp > cur ? (deep ? 3 : 8) : deep ? 3 : 13) * dt;
    let ex = tx - P.vx, ez = tz - P.vz; const el = Math.hypot(ex, ez);
    if (P.ground || deep) { if (el > acc) { ex *= acc / el; ez *= acc / el; } P.vx += ex; P.vz += ez; }
    // turn to face the movement direction (smooth, rate-limited) — model front is +Z, so rotation.y = h
    if (mag > 0.08) { const d = G.angD(P.h, Math.atan2(dx, dz)); P.h += G.clamp(d * Math.min(1, dt * 10), -dt * 11, dt * 11); }
    }
    // move mostly along the facing direction while turning (no sideways moonwalk)
    const ox = P.x, oz = P.z;
    P.x += P.vx * dt; P.z += P.vz * dt;
    G.empurra(P, 0.35, P.y + 0.3, ox, oz);
    if (P.y < G.standY(P.x, P.z, P.y) + 0.5 && !(P.y > G.ground(P.x, P.z) + 0.7)) carPush(P, 0.35);
    // the side of a tall pavement or terrace is a wall for the whole body, not only for its centre: no leg goes into it
    if (!deep && P.ground && P.y - G.ground(P.x, P.z) < 0.4) { let qx = 0, qz = 0; for (let i = 0; i < 8; i++) { const a = i * 0.7854, sx = Math.sin(a), sz = Math.cos(a), h = G.ground(P.x + sx * 0.28, P.z + sz * 0.28) - P.y; if (h > 0.55 && h < 3) { qx -= sx; qz -= sz; } } const q = Math.hypot(qx, qz); if (q > 0.1) { const s = Math.min(0.12, 2.4 * dt) / q, nx = P.x + qx * s, nz = P.z + qz * s; if (Math.abs(G.ground(nx, nz) - P.y) < 0.55) { P.x = nx; P.z = nz; } } }
    let g = G.standY(P.x, P.z, P.y);
    if (!deep && g > P.y + 0.55) { // ledge/wall: slide along the free axis
      if (G.ground(ox, P.z) <= P.y + 0.55) P.x = ox; else if (G.ground(P.x, oz) <= P.y + 0.55) P.z = oz; else { P.x = ox; P.z = oz; }
      g = G.standY(P.x, P.z, P.y);
    }
    { const sv = Math.hypot(P.vx, P.vz); if (sv > 0.01) { const along = ((P.x - ox) * P.vx + (P.z - oz) * P.vz) / sv / Math.max(dt, 1e-4); if (along < sv * 0.6) { const k = Math.max(0, along) / sv; P.vx *= k; P.vz *= k; } } } // blocked → lose speed
    if (deep) {
      const moving = Math.min(1, Math.hypot(P.vx, P.vz) / 1.2);
      // diving: hold MERGULHAR to go down, SUBIR (or let go) to come back up — floor-limited
      const floorY = G.smoothGround(P.x, P.z) + 0.7, maxD = Math.max(0, G.WL - 1.45 - floorY);
      if (inp.dive) P.dive = Math.min(maxD, (P.dive || 0) + 2.4 * dt);
      else if (inp.jump) P.dive = Math.max(0, (P.dive || 0) - 3.2 * dt);
      else P.dive = Math.max(0, (P.dive || 0) - 0.5 * dt);
      P.dive = Math.min(P.dive, maxD);
      const ty = G.WL - 1.45 + (P.dive > 0.2 ? -P.dive : moving * 1.25 + Math.sin(G.clock * 2.2) * 0.04);
      P.y += (ty - P.y) * Math.min(1, dt * 3); P.vy = 0; P.ground = false;
    } else {
      const jump = inp.jump && !jumpHeld; jumpHeld = inp.jump;
      if (jump && !P.fall && G.Passo && G.Passo.tryClimb(P, mag > 0.08 ? Math.atan2(dx, dz) : P.h)) return;
      if (!P.ground && airT > 0.08 && mag > 0.3 && G.Passo && G.Passo.tryClimb(P, Math.atan2(dx, dz), true)) return;
      if (P.ground && P.y - g > 3.2) airT = 0; if (P.vy < -12.5 && P.y <= g + 0.3) { const k = -P.vy; P.y = g; startFall(P, P.vx * 0.6, P.vz * 0.6); P.fall.lie = 1.3; if (G.Health) G.Health.damage(Math.min(95, (k - 12) * 9), 'queda'); P.vy = 0; return; }
      if (P.ground && jump) { P.vy = 5.2; P.ground = false; airT = 0; }
      P.vy -= 18 * dt; P.y += P.vy * dt;
      if (P.y <= g) { if (!P.ground && airT > 0.35) G.sfx.play('land', 0.5); P.y = g; P.vy = 0; P.ground = true; airT = 0; }
      else if (P.ground && P.y - g < 0.6 && P.vy <= 0) { P.y = g; P.vy = 0; } // the body and the lens ease over the step (passo.js, cam.fy)
      else { P.ground = false; airT += dt; }
    }
    // knocked over: contact with the body of a moving car; what counts is how fast the two close in
    if (G.Veh && !P.fall && !P.climb) for (const v of G.Veh.list) {
      if (v.hidden || v.kind === 'jet' || v.kind === 'bike') continue; const dx = P.x - v.x, dz = P.z - v.z; if (Math.abs(dx) > 7 || Math.abs(dz) > 7 || Math.abs(v.y - P.y) > 1.4) continue;
      const a = Math.sin(v.h), b = Math.cos(v.h), tr = v.mode === 'traffic', cvx = tr ? a * v.vf : v.vx || 0, cvz = tr ? b * v.vf : v.vz || 0, sp = Math.hypot(cvx, cvz); if (sp < 1.6) continue;
      const lf = dx * a + dz * b, lr = dx * b - dz * a, hl = (v.hl || 2.35) + 0.5, hw = (v.hw || 0.95) + 0.42; if (Math.abs(lf) > hl || Math.abs(lr) > hw) continue;
      const d = Math.hypot(dx, dz) || 1, nx = Math.abs(lf) / hl > Math.abs(lr) / hw ? a * Math.sign(lf) : b * Math.sign(lr), nz = Math.abs(lf) / hl > Math.abs(lr) / hw ? b * Math.sign(lf) : -a * Math.sign(lr);
      const close = (cvx - P.vx) * nx + (cvz - P.vz) * nz; if ((cvx * nx + cvz * nz) < 1.2 || close < 2.6) continue; void d;
      const k = Math.max(sp, 3.2) / sp; P.hit(cvx * k + nx * 1.2, cvz * k + nz * 1.2); if (P.fall && sp < 6) P.fall.lie = 0.9; if (tr) { v.vf *= 0.55; v.stun = Math.max(v.stun || 0, 2.2); } break;
    }
    // animate with the speed actually achieved (pressing against a wall/car → no running in place)
    const s = Math.min(Math.hypot(P.vx, P.vz), (P._mv ?? 9) + 0.1);
    if (deep) {
      const moving = Math.min(1, s / 1.2);
      const pitchT = P.dive > 0.2 ? (inp.dive ? 1.9 : inp.jump ? 0.7 : 1.4) : moving * 1.3 + (1 - moving) * 0.35;
      c.root.rotation.x += (pitchT - c.root.rotation.x) * Math.min(1, dt * 4);
      P.swimPh = (P.swimPh || 0) + dt * (0.55 + moving * 0.75 + (inp.dive || inp.jump ? 0.4 : 0)); P.swimMove = moving;
      locomote(c, Math.max(1.0, s * 1.5), dt, true);
      if (moving < 0.5) { c.A.walk.setEffectiveWeight(c.w.walk + c.w.idle); c.A.idle.setEffectiveWeight(0); }
    } else {
      if (PS && PS.on) PS.animate(P, c, s, dt, !body, !P.ground && airT > 0.06); else c.root.rotation.x += (0 - c.root.rotation.x) * Math.min(1, dt * 8);
      if (!(PS && PS.on)) locomote(c, P.ground ? s : Math.max(0.5, s) * 0.5, dt, false);
    }
    c.root.position.set(P.x, P.y, P.z); c.root.rotation.y = P.h; if (deep) c.root.rotation.z = 0;
    if (PS && PS.on) { contextVisual(c, 'walk', s, !P.ground); PS.before(c); c.mix.update(dt); PS.after(P, c, dt, !body || deep || !!P.busy); } else c.mix.update(dt); if (P.comer) G.Bancos.comer(P, c, dt);
  }

  // ------------------------------------------------------------------ walking logic (shared by near peds + crowd)
  const RING = 39.2;
  const inCity = (i, j) => i >= 0 && i < G.NX - 1 && j >= 0 && j < G.NZ - 1;
  const blockOf = (x, z) => [Math.floor((x - G.X0) / G.S), Math.floor((z - G.Z0) / G.S)];
  function corner(i, j, k, off) { const [bx, bz] = G.blockCenter(i, j), a = RING + off; return [bx + (k === 1 || k === 2 ? a : -a), bz + (k >= 2 ? a : -a)]; }
  function nearestCorner(p) {
    const [bx, bz] = G.blockCenter(p.bi, p.bj), lx = p.x - bx, lz = p.z - bz;
    if (Math.abs(lz) > Math.abs(lx)) return lz < 0 ? (p.dir > 0 ? 1 : 0) : p.dir > 0 ? 3 : 2;
    return lx > 0 ? (p.dir > 0 ? 2 : 1) : p.dir > 0 ? 0 : 3;
  }
  function carNear(x, z) {
    if (!G.Veh) return false;
    for (const v of G.Veh.list) { if (Math.abs(v.vf || 0) < 0.5) continue; if (Math.abs(v.x - x) < 30 && Math.abs(v.z - z) < 30) return true; }
    return false;
  }
  // [TRANSITO] crossing at the zebra: wait on the corner tip for the pedestrian phase (cars of the crossed street
  // red for ≥5 s), cross on the stripes as a group, hurry when the light is about to change. While on the
  // crosswalk the ped marks it in G.Xwalk so turning cars yield.
  function planCross(p, ni, nj, nk) {
    const k = p.atCorner, nI = p.bi + (k === 1 || k === 2 ? 1 : 0), nJ = p.bj + (k >= 2 ? 1 : 0), nx = G.X0 + nI * G.S, nz = G.Z0 + nJ * G.S;
    const alongX = ni !== p.bi, sx = Math.sign(p.x - nx) || 1, sz = Math.sign(p.z - nz) || 1, r1 = Math.random(), r2 = Math.random(), ln = 5.3 + Math.random() * 2.3;
    const [fx, fz] = corner(ni, nj, nk, p.off);
    let W, A, B, W2, arm;
    if (alongX) { W = [nx + sx * (8.5 + r1 * 1.5), nz + sz * (8.4 + r2 * 1.4)]; A = [nx + sx * 7.7, nz + sz * ln]; B = [nx - sx * 7.7, nz + sz * ln]; W2 = [nx - sx * (8.7 + r1), nz + sz * (8.6 + r2)]; arm = [0, sz]; }
    else { W = [nx + sx * (8.4 + r2 * 1.4), nz + sz * (8.5 + r1 * 1.5)]; A = [nx + sx * ln, nz + sz * 7.7]; B = [nx + sx * ln, nz - sz * 7.7]; W2 = [nx + sx * (8.6 + r2), nz - sz * (8.7 + r1)]; arm = [sx, 0]; }
    p.xc = { nI, nJ, axisZ: alongX, arm, ni, nj, nk, q: [A, B, W2, [fx, fz]], n: -1, look: Math.atan2(B[0] - A[0], B[1] - A[1]), pat: 4.2 + Math.random() * 1.6 };
    p.xs = 1; p.tx = W[0]; p.tz = W[1]; p.crossing = false;
  }
  const pedRed = (c) => (G.lightRed ? G.lightRed(c.axisZ, G.clock, c.nI, c.nJ) : 9);
  function nextTarget(p) {
    if (p.mode === 'prom') { p.tz = p.z + p.dir * (15 + Math.random() * 45); p.lane = G.clamp(p.lane + (Math.random() - 0.5) * 3, G.PROM.x0 + 1.2, G.PROM.x1 - 1.2); if (Math.abs(p.tz) > 880) { p.dir = -p.dir; p.tz = p.z + p.dir * 50; } p.tx = p.lane; p.crossing = false; return; }
    if ((p.mode === 'pad' || p.mode === 'road') && G.PedLife) { G.PedLife.next(p); return; } // [TRANSITO]
    if (p.xs && p.xc) {
      const c = p.xc;
      if (p.xs === 1) { // on the corner, waiting for the bonequinho verde
        if (pedRed(c) < c.pat) { p.wait = 0.3 + Math.random() * 0.35; p.lookH = c.look + (Math.random() - 0.5) * 0.5; p.tx = p.x; p.tz = p.z; return; }
        p.xs = 3; c.n = 0; c.go = G.clock + Math.random() * 0.6; p.lookH = null;
      } else c.n++;
      if (c.n === 2) { p.xs = 4; p.crossing = false; }
      if (c.n >= c.q.length) { p.xs = 0; p.bi = c.ni; p.bj = c.nj; p.atCorner = c.nk; p.xc = null; p.crossing = false; }
      else { p.tx = c.q[c.n][0]; p.tz = c.q[c.n][1]; if (p.xs === 3) p.crossing = true; return; }
    }
    p.crossing = false;
    if (p.atCorner != null && Math.random() < 0.4) {
      const k = p.atCorner, sx = k === 1 || k === 2 ? 1 : -1, sz = k >= 2 ? 1 : -1, opts = [];
      if (inCity(p.bi + sx, p.bj)) opts.push([p.bi + sx, p.bj, k === 1 ? 0 : k === 2 ? 3 : k === 0 ? 1 : 2]);
      if (inCity(p.bi, p.bj + sz)) opts.push([p.bi, p.bj + sz, k === 2 ? 1 : k === 3 ? 0 : k === 1 ? 2 : 3]);
      if (opts.length) { const [ni, nj, nk] = opts[(Math.random() * opts.length) | 0]; planCross(p, ni, nj, nk); return; }
    }
    const k = p.atCorner != null ? (p.atCorner + (p.dir > 0 ? 1 : 3)) % 4 : nearestCorner(p);
    const [x, z] = corner(p.bi, p.bj, k, p.off); p.tx = x; p.tz = z; p.atCorner = k;
  }
  function repickOutfit(p) { // never two identical people near each other
    const used = new Set(); for (const q of peds) if (q !== p && q.mode !== 'off') used.add(q.c.body);
    const l = RB.keys(p.kind).filter((k) => !used.has(k)); RB.dress(p.c, l.length ? l[(Math.random() * l.length) | 0] : RB.pick(p.kind, (Math.random() * 99) | 0));
    p.c._rh = null;
  }
  // place agent p on a valid spot at distance [rMin,rMax] from (cx,cz). Returns false if none found.
  function spawnAgent(p, cx, cz, rMin, rMax, avoidView) {
    for (let tries = 0; tries < 16; tries++) {
      const a = Math.random() * TAU, r = rMin + Math.random() * (rMax - rMin);
      let x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
      if (avoidView && r < 70) { sph.center.set(x, 1, z); if (frustum.intersectsSphere(sph)) continue; }
      if (G.PedLife && p.mode === 'road') G.PedLife.release(p);
      p.fall = null; p.crossing = false; p.atCorner = null; p.flee = 0; p.wait = 0; p.lookH = null; p.xs = 0; p.xc = null; // [TRANSITO] xs/xc = crosswalk state
      if (tries === 0) repickOutfit(p);
      if (x > G.PROM.x0 + 1 && x < G.PROM.x1 - 1 && Math.abs(z) < 880) {
        p.mode = 'prom'; p.lane = G.PROM.x0 + 1.5 + Math.random() * (G.PROM.x1 - G.PROM.x0 - 3); p.x = p.lane; p.z = z;
        p.dir = Math.random() < 0.5 ? 1 : -1; p.h = p.dir > 0 ? 0 : Math.PI; p.sp = p.kind === 'man' && Math.random() < 0.12 ? (RB.dress(p.c, 'mcorre'), 2.7 + Math.random() * 0.5) : 0.95 + Math.random() * 0.45; nextTarget(p); return true;
      }
      const cxz = G.coastX(z);
      if (x > G.PROM.x1 + 5 && x < cxz - 8 && Math.abs(z) > G.PIER.hw + 4 && Math.abs(z) < 900) {
        p.mode = 'beach'; p.x = x; p.z = z; p.h = Math.random() * TAU; p.sp = 0;
        const r2 = Math.random(); RB.dress(p.c, RB.pick('beach' + p.kind, (Math.random() * 99) | 0));
        if (p.kind === 'woman' && r2 < 0.3) p.act = 'samba';
        else if (r2 < 0.5) { p.act = 'lie'; p.h = Math.PI / 2 + (Math.random() - 0.5) * 0.8; }
        else p.act = ['idle', 'agree', 'headShake', 'idle'][(Math.random() * 4) | 0];
        p.actT = 3 + Math.random() * 6; return true;
      }
      const [i, j] = blockOf(x, z);
      if (inCity(i, j)) {
        const [bx, bz] = G.blockCenter(i, j), lx = x - bx, lz = z - bz;
        if (Math.max(Math.abs(lx), Math.abs(lz)) > 46) continue;
        p.mode = 'ring'; p.bi = i; p.bj = j; p.off = Math.random() * 2.7 - 1.8; /* [TRANSITO] keeps the curb free for bus stops */ p.dir = Math.random() < 0.5 ? 1 : -1;
        const a2 = RING + p.off;
        if (Math.abs(lx) > Math.abs(lz)) { p.x = bx + Math.sign(lx) * a2; p.z = bz + G.clamp(lz, -a2, a2); } else { p.z = bz + Math.sign(lz) * a2; p.x = bx + G.clamp(lx, -a2, a2); }
        p.sp = 0.95 + Math.random() * 0.5; nextTarget(p); p.h = Math.atan2(p.tx - p.x, p.tz - p.z); return true;
      }
    }
    if (G.PedLife && G.PedLife.place(p, cx, cz, rMin, rMax, avoidView)) return true; // [TRANSITO] district sidewalks + roadside walkers
    p.mode = 'off'; return false;
  }
  const _fv = new T.Vector3();
  // advance a walking agent; returns speed
  // a pedestrian that asks to walk and does not advance looks for a way round; if there is none, he picks another way
  const livre = (p, a) => { for (const d of [0.55, 1.1, 1.8]) { const o = { x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d }, x = o.x, z = o.z; G.pushOut(o, 0.3, (p.y || 0) + 0.2); if (Math.hypot(o.x - x, o.z - z) > 0.04 || Math.abs(G.ground(x, z) - p.y) > 0.6) return d === 1.8 ? 1 : 0; } return 2; };
  function barrado(p, dt, want, got) { if (want < 0.4 || p.lead) { p.trv = 0; return; } if (got > want * 0.35) { p.trv = Math.max(0, (p.trv || 0) - dt * 2); p.trT = Math.max(0, (p.trT || 0) - dt * 0.5); return; } p.trv = (p.trv || 0) + dt; p.trT = (p.trT || 0) + dt; if (p.trv < 0.25) return; p.trv = 0;
    const a0 = Math.atan2(p.tx - p.x, p.tz - p.z), sd = p.dvS || (p.dvS = Math.random() < 0.5 ? 1 : -1); if (p.trT < 3) for (const d of [0.7, 1.2, 1.6, 2.1]) for (const s of [sd, -sd]) if (livre(p, a0 + d * s)) { p.dv = d * s; p.dvS = s; p.dvT = 0.5 + d * 0.5; return; }
    p.trT = 0; p.dvS = 0; p.dv = 0; if (p.xs || p.crossing) { p.dv = Math.PI; p.dvT = 0.8; } else { p.dir = -(p.dir || 1); p.rdir = p.rdir ? -p.rdir : p.rdir; nextTarget(p); p.h = Math.atan2(p.tx - p.x, p.tz - p.z); } }
  function walkAgent(p, dt) {
    if (p.mode === 'beach' || p.mode === 'off') return 0;
    if (p.wait > 0) { p.wait -= dt; if (p.lookH != null) p.h += G.angD(p.h, p.lookH) * Math.min(1, dt * 3); return 0; }
    const tx = p.tx - p.x, tz = p.tz - p.z, dl = Math.hypot(tx, tz);
    if (dl < 0.7) { nextTarget(p); if (!p.crossing && !p.xs && p.sp < 2 && Math.random() < 0.2) { p.wait = 2 + Math.random() * 6; p.lookH = p.mode === 'prom' && Math.random() < 0.6 ? Math.PI / 2 : null; } return 0; }
    let speed = p.sp * (p.flee > 0 ? 3.0 : 1);
    if (p.xs === 3 && p.xc) { // [TRANSITO] on the crosswalk: brisk, hurry when the cars are about to get green
      const c = p.xc; if (c.go && G.clock < c.go) return 0;
      if (G.Xwalk) G.Xwalk.mark(c.nI, c.nJ, c.arm[0], c.arm[1]);
      if (p.sp < 2) speed *= pedRed(c) < 3.5 ? 2.1 : 1.15;
    }
    if (p.flee > 0) p.flee -= dt;
    if (p.dvT > 0) p.dvT -= dt; else p.dv = 0; // walking round something that was in the way
    p.h += G.angD(p.h, Math.atan2(tx, tz) + (p.dv || 0)) * Math.min(1, dt * (p.dv ? 9 : 5));
    p.x += Math.sin(p.h) * speed * dt; p.z += Math.cos(p.h) * speed * dt;
    return speed;
  }

  // ------------------------------------------------------------------ groups: alone, alone with a dog, couples, trios
  const NAV = ['mode', 'bi', 'bj', 'off', 'dir', 'tx', 'tz', 'atCorner', 'lane', 'crossing', 'xs', 'xc', 'pad', 'pk', 'road', 'rs', 'rdir', 'roff'], dogs = [];
  function detach(p) { const L = p.lead; if (!L) return; for (const k of NAV) p[k] = L[k]; p.lead = null; p.sp = 1 + Math.random() * 0.5; }
  function dropGroup(p) { p.lead = null; if (p.dog) { RB.dogOff(p.dog); p.dog = null; } for (const q of peds) if (q.lead === p) detach(q); }
  function makeGroup(L) {
    if (L.dog) { RB.dogOff(L.dog); L.dog = null; }
    if (L.mode === 'beach' || L.sp > 2) return; const r = Math.random(), free = peds.filter((q, i) => i < NPED && q !== L && q.mode === 'off');
    if (r < 0.26) { const d = dogs.find((x) => !x.own); if (d) { d.own = L; d.x = L.x; d.z = L.z; d.h = L.h; L.dog = d; L.sp = Math.min(L.sp, 1.15); } return; }
    const n = r < 0.62 ? 0 : r < 0.9 ? 1 : 2;
    for (let i = 0; i < n && i < free.length; i++) { const q = free[i]; repickOutfit(q); q.lead = L; q.side = i ? -0.85 : 0.85; q.mode = L.mode; q.fall = null; q.flee = 0; q.wait = 0; q.ever = true; q.h = L.h; q.x = L.x + Math.cos(L.h) * q.side; q.z = L.z - Math.sin(L.h) * q.side; q.fsp = 0; q.c.acc = 1; q.c.w = { idle: 1 }; q.c.root.rotation.x = 0; }
    if (n) L.sp = 0.9 + Math.random() * 0.3;
  }
  function followLead(p, dt) {
    const L = p.lead; if (L.mode === 'off' || L.fall || L.flee > 0 || p.flee > 0 || L.lead) { if (L.mode === 'off') { p.mode = 'off'; p.lead = null; } else { detach(p); if (L.fall) p.flee = 3; } return 0; }
    const tx = L.x + Math.cos(L.h) * p.side - Math.sin(L.h) * 0.12, tz = L.z - Math.sin(L.h) * p.side - Math.cos(L.h) * 0.12, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    const want = d < 0.15 ? 0 : Math.min(d > 3 ? 2.6 : 1.9, (L.curSp || 0) + (d - 0.25) * 1.2); p.fsp = Math.max(0, (p.fsp || 0) + (want - (p.fsp || 0)) * Math.min(1, dt * 4));
    const hw = p.fsp > 0.3 && d > 0.2 ? Math.atan2(dx + Math.sin(L.h) * 0.8, dz + Math.cos(L.h) * 0.8) : Math.atan2(L.x - p.x, L.z - p.z); p.h += G.angD(p.h, hw) * Math.min(1, dt * 5);
    if (d > 1e-3) { const k = Math.min(1, (p.fsp * dt) / d); p.x += dx * k; p.z += dz * k; }
    return p.fsp;
  }

  // ------------------------------------------------------------------ near pedestrians
  const peds = [];
  const towels = { im: null, max: 140, n: 0 };
  function pedHit(vx, vz) { if (this.fall || this.mode === 'off') return; startFall(this, vx, vz); this.flee = 5; }
  let NPED = 14, frameNo = 0;
  const frustum = new T.Frustum(), pm = new T.Matrix4(), sph = new T.Sphere(new T.Vector3(), 1.3);
  const NEAR_R = 72;
  function updatePeds(dt, cx, cz) {
    const lvl = G.perfLevel || 0, shadowD = lvl >= 2 ? 0 : lvl === 1 ? 16 : 30;
    for (let n = 0; n < peds.length; n++) {
      const p = peds[n], c = p.c;
      if (n >= NPED) { if (p.mode !== 'off') { dropGroup(p); p.mode = 'off'; c.root.visible = false; } continue; }
      let d = Math.hypot(p.x - cx, p.z - cz);
      if (p.mode === 'off' || d > NEAR_R + 8) {
        if (p.mode !== 'off') dropGroup(p); p.mode = 'off'; c.root.visible = false;
        if ((frameNo + n * 7) % 24 === 0) { if (spawnAgent(p, cx, cz, p.ever ? 38 : 7, NEAR_R - 4, p.ever)) makeGroup(p); p.ever = true; c.acc = 1; c.root.rotation.x = 0; c.w = { idle: 1 }; }
        if (p.mode === 'off') continue;
        d = Math.hypot(p.x - cx, p.z - cz);
      }
      let speed = 0;
      if (p.fall) updateFall(p, c, dt);
      else if (p.armed) continue; // combat.js moves, animates and poses whoever is shooting
      else if (p.fear && G.Tat.fear(p, c, dt)) { p.curSp = 0; if (!frustum.intersectsSphere(sph.set(_fv.set(p.x, p.y + 0.9, p.z), 1.4))) { c.root.visible = false; continue; } c.root.visible = true; c.root.position.set(p.x, p.y, p.z); c.root.rotation.set(0, p.h, 0); G.Tat.fearPose(p, c, dt); continue; }
      else if (p.mode === 'beach') { p.actT -= dt; if (p.actT < 0) { p.actT = 4 + Math.random() * 6; if (p.act !== 'lie' && p.act !== 'samba') p.act = ['idle', 'agree', 'headShake', 'idle'][(Math.random() * 4) | 0]; } }
      else {
        // step aside for the player
        if (!P.vehicle) { const ax = P.x - p.x, az = P.z - p.z, ad = Math.hypot(ax, az); if (ad < 2.4 && (ax * Math.sin(p.h) + az * Math.cos(p.h)) / (ad || 1) > 0.6) p.h -= dt * 2.4; }
        const px0 = p.x, pz0 = p.z; speed = p.lead ? followLead(p, dt) : walkAgent(p, dt); if (p.mode === 'off') { c.root.visible = false; continue; } p.curSp = speed; if (p.dog && p.flee > 0) { RB.dogOff(p.dog); p.dog = null; } p._wx = px0; p._wz = pz0;
      }
      if (!p.fall) {
        // any moving car (traffic, rolling, player-driven) that overlaps the ped's circle knocks him down
        if (G.Veh) for (const v of G.Veh.list) {
          if (v.kind !== 'car' || Math.abs(v.vf || 0) < 4) continue;
          const dx = p.x - v.x, dz = p.z - v.z; if (dx * dx + dz * dz > 16) continue;
          const fx = Math.sin(v.h), fz = Math.cos(v.h), lf = dx * fx + dz * fz, lr = -dx * fz + dz * fx;
          if (Math.abs(lf) < 2.85 && Math.abs(lr) < 1.35) { p.hit(fx * v.vf, fz * v.vf); break; }
        }
      }
      if (!p.fall) {
        if (p.mode !== 'beach') G.pushOut(p, 0.3, (p.y || 0) + 0.2);
        carPush(p, 0.3);
        if (!P.vehicle) { const ax = p.x - P.x, az = p.z - P.z, ad = Math.hypot(ax, az); if (ad < 0.7 && ad > 1e-4) { const k = (0.7 - ad) / ad; p.x += ax * k; p.z += az * k; } }
        p.y = G.ground(p.x, p.z);
        if (p._wx !== undefined && dt > 0) { const act = Math.hypot(p.x - p._wx, p.z - p._wz) / dt; barrado(p, dt, speed, act); if (act < speed) speed = act < 0.3 ? 0 : act; p._wx = undefined; }
      }
      sph.center.set(p.x, p.y + 0.9, p.z);
      const vis = frustum.intersectsSphere(sph);
      c.root.visible = vis; if (p.dog) { if (p.fall) { RB.dogOff(p.dog); p.dog = null; } else RB.dogUpdate(p.dog, dt, vis); }
      const lie = p.mode === 'beach' && p.act === 'lie' && !p.fall;
      if (lie && towels.im && towels.n < towels.max) towels.set(towels.n++, p);
      c.acc += dt;
      if (!vis) continue;
      const sh = d < shadowD; if (sh !== c.shadow) { c.shadow = sh; for (const m of c.meshes) m.castShadow = sh; }
      const every = d < 25 ? 1 : d < 45 ? 2 : 3;
      if ((frameNo + n) % every !== 0 && c.acc < 0.3) continue;
      const adt = c.acc; c.acc = 0;
      if (!p.fall) {
        if (p.mode === 'beach') {
          c.root.rotation.x = lie ? -Math.PI / 2 : 0;
          playPose(c, lie ? 'idle' : p.act, adt, lie ? 0.2 : 1);
        } else { c.root.rotation.x = 0; locomote(c, speed, adt, false); }
      }
      c.root.position.set(p.x, p.y + (lie ? 0.13 : 0), p.z); c.root.rotation.y = p.h; c.root.scale.setScalar(p.sc);
      c.mix.update(adt);
    }
  }
  function buildTowels() {
    const geo = new T.PlaneGeometry(0.95, 1.95); geo.rotateX(-Math.PI / 2);
    const c = G.cv(64, 128), g = c.getContext('2d'), cols = ['#e63946', '#f1faee', '#ffb703', '#219ebc', '#ff7aa2'];
    for (let i = 0; i < 8; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect(0, i * 16, 64, 16); }
    const im = new T.InstancedMesh(geo, new T.MeshStandardMaterial({ map: G.tex(c), roughness: 0.95 }), towels.max);
    im.receiveShadow = true; im.count = 0; im.frustumCulled = false; G.scene.add(im); G.noReflect.push(im);
    const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), S = new T.Vector3(1, 1, 1);
    towels.im = im;
    towels.set = (i, p) => { const fx = Math.sin(p.h), fz = Math.cos(p.h); V.set(p.x - fx * 0.8 * p.sc, p.y + 0.03, p.z - fz * 0.8 * p.sc); E.set(0, p.h, 0); Q.setFromEuler(E); M.compose(V, Q, S); im.setMatrixAt(i, M); };
  }

  // ------------------------------------------------------------------ module
  G.register({
    name: 'people', label: 'Chamando os pedestres…',
    async init(progress) {
      [XB] = await Promise.all([G.loadGLB('models/Xbot.glb'), RB.loadStreet(), RB.loadDogs()]);
      manBase = RB.cache.ped_m01.scene; womanBase = RB.cache.ped_f03.scene;
      progress && progress(0.25, 'Ensinando a cidade a andar…');
      for (const n of SRC_CLIPS) {
        const clip = XB.animations.find((a) => a.name === n); if (!clip) continue;
        const inPlace = n === 'walk' || n === 'run';
        CLIPS.man[n] = bakeRetarget(XB.scene, manBase, clip, 30, { inPlace });
        CLIPS.woman[n] = bakeRetarget(XB.scene, womanBase, clip, 30, { inPlace });
        await new Promise((r) => setTimeout(r, 0));
      }
      if (G.Passo) try { await G.Passo.bake(bakeRetarget, manBase, womanBase, CLIPS); } catch (e) { console.error('passo', e.stack || e); }
      progress && progress(0.55, 'Vestindo os cariocas…');
      // player
      P.c = makeChar('player', 0); P.obj = P.c.root;
      P.c.onStep = (spd) => G.sfx.play('step', Math.min(1.6, 0.6 + spd * 0.2));
      if (G.spawnAt && G.spawnAt.x != null) { P.x = G.spawnAt.x; P.z = G.spawnAt.z; }
      if (QS.get('px')) { P.x = +QS.get('px'); P.z = +QS.get('pz'); } // test hooks
      if (QS.get('ph') && Number.isFinite(+QS.get('ph'))) P.h = +QS.get('ph');
      if (QS.get('pushcar') && G.Veh) { const v = G.Veh.list.find((v) => v.kind === 'car' && v.mode === 'parked') || G.Veh.list[0]; if (v) { P.x = v.x - 2.3; P.z = v.z; P.h = Math.PI / 2; G.testCar = v; } }
      P.y = G.ground(P.x, P.z);
      P.c.root.position.set(P.x, P.y, P.z); P.c.root.rotation.y = P.h; P.c.mix.update(0.01);
      // near pedestrians
      const N = 24;
      for (let n = 0; n < N; n++) {
        const woman = n % 2 === 1, kind = woman ? 'woman' : 'man';
        const c = makeChar(kind, n, { clean: n % 3 === 0, hat: n % 8 === 2 }); c.root.visible = false; c.mix.update(0.01);
        const p = { c, kind, x: 0, y: 0, z: 0, h: 0, sp: 1.2, mode: 'off', dir: 1, sc: 0.95 + G.R() * 0.08, hit: pedHit };
        peds.push(p); G.peds.push(p);
      }
      for (let i = 0; i < 3; i++) dogs.push(RB.makeDog(i));
      NPED = 16;
      buildTowels();
      progress && progress(0.8, 'Lotando as calçadas…');
      if (QS.get('pedtest')) { // test hook: line peds up next to the player
        peds.slice(0, 6).forEach((p, i) => { p.mode = 'prom'; p.lane = P.x + 2.5 + (i % 3) * 1.6; p.x = p.lane; p.z = P.z + 1 + i * 1.4; p.dir = 1; p.h = 0; p.sp = 1.3; p.tx = p.lane; p.tz = p.z + 300; p.ever = true; });
      }
      if (QS.get('hittest') && G.Veh) { // test hook: a rolling car runs into a pedestrian (hittest=up → shows him getting up)
        const v = G.Veh.list.find((v) => v.kind === 'car' && v.mode === 'parked'); const p = peds[0];
        if (v && p) { p.mode = 'prom'; p.ever = true; p.x = v.x + Math.sin(v.h) * 6.5; p.z = v.z + Math.cos(v.h) * 6.5; p.lane = p.x; p.tx = p.x - Math.cos(v.h) * 50; p.tz = p.z + Math.sin(v.h) * 50; p.h = v.h - Math.PI / 2; p.sp = 1.2; p.y = G.ground(p.x, p.z);
          v.vf = 15; v.vx = Math.sin(v.h) * 15; v.vz = Math.cos(v.h) * 15; G.testCar = v; G.testPed = p;
          if (QS.get('hittest') === 'up') { p.hit(v.vx, v.vz); v.vx = v.vz = v.vf = 0; p.fall.t = p.fall.lie - 0.25; p.fall.ang = -Math.PI / 2; } } }
      // shared with other modules (beachlife.js: vendors, customers, chat groups, surfers)
      G.People = { makeChar, peds, CLIPS, locomote, playPose, visualHead, startFall, updateFall, carPush, decimate, boneMap, keyOf, WALK_L,
        manBase, womanBase, dress: RB.dress }; if (G.Passo && G.Passo.on) G.Passo.measure(manBase, CLIPS);
      if (QS.get('nopeople')) { NPED = 0; P.c.root.visible = false; G.noPeopleTest = true; }
      G.crowdInfo = () => ({ near: peds.filter((p) => p.mode !== 'off').length, groups: peds.filter((p) => p.lead).length, dogs: dogs.filter((d) => d.own).length });
    },
    update(dt) {
      if (!P.c) return;
      frameNo++;
      const cam = G.camera; cam.updateMatrixWorld(); pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(pm);
      G.subQ = 1; G.baixoY = P.vehicle ? null : P.y; try { updatePlayer(dt); } finally { G.subQ = 0; G.baixoY = null; } if (frameNo % 8 === 0) RB.lodAll();
      const lvl = G.perfLevel || 0;
      NPED = G.noPeopleTest ? 0 : Math.min(peds.length, G.CFG ? Math.max(10, G.CFG.peds) : 16, lvl >= 2 ? 9 : lvl === 1 ? 12 : 99);
      const cx = P.vehicle ? P.vehicle.x : P.x, cz = P.vehicle ? P.vehicle.z : P.z;
      towels.n = 0;
      updatePeds(dt, cx, cz);
      if (towels.im) { towels.im.count = towels.n; towels.im.instanceMatrix.needsUpdate = true; }
    },
  });
  // swap the player's body (start screen)
  G.setHero = async (key) => { await RB.load(key, true).p; RB.hero = key; try { localStorage.setItem('solmar_hero', key); } catch (e) {}
    const old = P.c; P.c = makeChar('player', 0); P.obj = P.c.root; P.c.onStep = old.onStep; P.c.root.position.copy(old.root.position); P.c.root.rotation.copy(old.root.rotation); P.c.mix.update(0.01);
    G.scene.remove(old.root); const i = G.noReflect.indexOf(old.root); if (i >= 0) G.noReflect.splice(i, 1); };
  G.peopleDebug = { bakeRetarget, peds, crowd: { agents: [] }, P, dogs };
})();

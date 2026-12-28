// ============================================================================
// SOLMAR CITY — drive.js (owner: lead)
// How the player's car drives. Tyre model per axle (slip angle → grip curve that peaks
// and then falls, friction circle shared with engine/brake force), weight transfer,
// 5-speed automatic with a torque curve, RWD/FWD/AWD per body, surface grip (asphalt,
// wet asphalt, grass/sand), slopes, handbrake drifts, body roll/pitch on springs.
// Driving aids (G.CFG.aid): 0 Fácil (stability + counter-steer), 1 Normal, 2 Realista.
// vehicles.js calls G.Drive.step() for the player's car and keeps collisions/jumps.
// Also here: skid marks (1 draw call), tyre smoke, tyre squeal.
// ============================================================================
(function () {
  const G = window.G, cl = G.clamp;
  const g0 = 9.81, RED = 6800; // the HUD and the engine sound use a 0–6800 scale for every class
  // m kg, T peak torque Nm, rear = share of drive on the rear axle, cg height, mu tyre grip, roll, top km/h, n gears, v1 = speed (m/s) at the end of 1st,
  // cd = ½ρCdA, rw wheel radius, br brake strength, lg / ld grip and drag multipliers off the road, jz yaw inertia
  const CARS = [
    { n0: 'sedan', m: 1420, T: 315, rear: 0, cg: 0.52, mu: 1.04, roll: 0.06, top: 210, n: 6, v1: 15, cd: 0.4, rw: 0.335, br: 0.95, lg: 1, ld: 1 },
    { n0: 'SUV', m: 1980, T: 285, rear: 0.5, cg: 0.7, mu: 0.98, roll: 0.09, top: 200, n: 6, v1: 14.5, cd: 0.55, rw: 0.385, br: 0.92, lg: 1.18, ld: 0.6 },
    { n0: 'hatch', m: 1240, T: 420, rear: 0, cg: 0.5, mu: 1.14, roll: 0.05, top: 230, n: 6, v1: 16.5, cd: 0.38, rw: 0.325, br: 1, lg: 0.95, ld: 1.05 },
    { n0: 'super', m: 1480, T: 640, rear: 0.68, cg: 0.42, mu: 1.42, roll: 0.026, top: 330, n: 7, v1: 23, cd: 0.36, rw: 0.345, br: 1.05, lg: 0.62, ld: 3.2, df: 0.00006 },
    { n0: 'gt', m: 1680, T: 610, rear: 0.85, cg: 0.46, mu: 1.24, roll: 0.036, top: 300, n: 7, v1: 21, cd: 0.4, rw: 0.35, br: 1, lg: 0.7, ld: 2.4 },
    { n0: 'muscle', m: 1720, T: 620, rear: 1, cg: 0.54, mu: 1.03, roll: 0.07, top: 260, n: 5, v1: 20, cd: 0.48, rw: 0.35, br: 0.9, lg: 0.88, ld: 1.1, tail: 0.9 },
    { n0: 'jeep', m: 1720, T: 205, rear: 0.5, cg: 0.76, mu: 0.94, roll: 0.1, top: 160, n: 5, v1: 10.5, cd: 0.72, rw: 0.41, br: 0.9, lg: 1.42, ld: 0.3 },
    { n0: 'pickup', m: 2150, T: 245, rear: 0.6, cg: 0.74, mu: 0.95, roll: 0.09, top: 175, n: 6, v1: 12, cd: 0.64, rw: 0.4, br: 0.88, lg: 1.28, ld: 0.45 },
    { n0: 'lowrider', m: 1850, T: 290, rear: 1, cg: 0.5, mu: 0.94, roll: 0.1, top: 170, n: 4, v1: 17, cd: 0.52, rw: 0.31, br: 0.8, lg: 0.8, ld: 1.6 },
    { n0: 'van', m: 2350, T: 220, rear: 1, cg: 0.85, mu: 0.9, roll: 0.1, top: 150, n: 5, v1: 11.5, cd: 0.95, rw: 0.36, br: 0.85, lg: 0.9, ld: 1.2 },
    { n0: 'taxi', m: 1480, T: 245, rear: 0, cg: 0.53, mu: 1, roll: 0.068, top: 185, n: 5, v1: 14.5, cd: 0.42, rw: 0.335, br: 0.92, lg: 1, ld: 1 },
    { n0: 'velho', m: 1180, T: 118, rear: 1, cg: 0.54, mu: 0.88, roll: 0.09, top: 155, n: 4, v1: 14, cd: 0.45, rw: 0.31, br: 0.74, lg: 0.95, ld: 1 },
  ];
  const TW0 = 9.549; // rad/s → rpm
  for (const K of CARS) { // overall ratios (gear × final) spaced from 1st to a top gear that reaches top speed near the red line
    const g1 = RED * 0.97 / TW0 * K.rw / K.v1, gn = RED * 0.94 / TW0 * K.rw / (K.top / 3.6); K.g = []; for (let i = 0; i < K.n; i++) K.g.push(g1 * Math.pow(gn / g1, Math.pow(i / (K.n - 1), 0.86)));
  }
  const torque = (rpm) => { const x = rpm / RED; return cl(0.55 + 1.35 * x - 1.05 * x * x, 0.2, 1) * (rpm > RED ? 0 : 1); };
  // normalised lateral force vs slip: rises to 1 near 0.12 rad (7°), then slides down to ~0.78
  const B = 11.5, C = 1.45, tyre = (a) => Math.sin(C * Math.atan(B * a)) * (Math.abs(a) > 0.13 ? 1 - 0.2 * Math.min(1, (Math.abs(a) - 0.13) / 0.5) : 1);
  const D = (G.Drive = { CARS });
  D.surface = (x, z) => { // [grip, drag, loose]
    if (x > G.X0 - 12 && x < 409 && Math.abs(z) < G.ZMAX + 12) return [1, 1, 0];
    if (x >= 409 && x < 425 && Math.abs(z) < 1150) return [0.95, 1, 0];
    const r = G.roadAt && G.roadAt(x, z); if (r && r.d < r.o.w / 2 + 1) return r.o.type === 'dirt' ? [0.72, 2, 1] : [1, 1, 0];
    if (G.roadInfo && x < G.X0 && G.roadInfo(x, z).d < 8) return [1, 1, 0];
    if (G.PadAt && G.PadAt(x, z)) return [1, 1, 0];
    const zn = G.World && G.World.zones.find((q) => q.kind !== 'farms' && q.kind !== 'favela' && q.kind !== 'park' && q.kind !== 'golf' && x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1); if (zn) return [1, 1, 0];
    return x > 425 && Math.abs(z) < 1150 ? [0.6, 7, 1] : [0.66, 4, 1];
  };
  D.enter = (v) => { v.drv = { r: 0, gear: 0, rpm: 900, shift: 0, d: 0, ax: 0, ay: 0, p: v.pitch || 0, pv: 0, q: v.roll || 0, qv: 0, slipR: 0, slipF: 0, sp: 0, sr: 0, surf: [1, 1, 0], sT: 0 }; return v.drv; };
  // advances forward/lateral speed and heading. Lateral + is LEFT here. Returns [vf, vr] (vr: right, as vehicles.js uses)
  D.step = (v, dt, thr, st, hb, nitro) => {
    const n = Math.max(1, Math.ceil(dt / 0.0045)); let o;
    for (let i = 0; i < n; i++) { o = one(v, dt / n, thr, st, hb, nitro); const x = Math.sin(v.h), z = Math.cos(v.h); v.vx = x * o[0] - z * o[1]; v.vz = z * o[0] + x * o[1]; }
    return o;
  };
  const one = (v, dt, thr, st, hb, nitro) => {
    const s = v.drv || D.enter(v), K = CARS[v.type || 0], S = G.CFG || {}, aid = S.aid === undefined ? 1 : S.aid, L = (v.wb || 2.76) * (v.sc ? v.sc[2] : 1), RW = K.rw, loose = s.surf[2], a = L * 0.5, b = L * 0.5;
    const fx = Math.sin(v.h), fz = Math.cos(v.h); let vx = v.vx * fx + v.vz * fz, vy = -(v.vx * -fz + v.vz * fx);
    if (v.spin) { s.r += v.spin * 0.5; v.spin *= 0.4; }
    if ((s.sT -= dt) < 0) { s.sT = 0.08; s.surf = D.surface(v.x, v.z); }
    const wet = G.WK ? G.WK.wet || 0 : 0, mu = K.mu * (1 + (K.df || 0) * (v.vx * v.vx + v.vz * v.vz)) * s.surf[0] * (loose ? K.lg : 1) * (1 - 0.2 * wet) * (aid === 0 ? 1.12 : 1), sp = Math.abs(vx);
    // ---- steering: speed-limited angle, quick return, assist steers into a slide
    const sens = S.steer || 1, inS = Math.sign(st) * Math.pow(Math.abs(st), 1.35), vmaxA = Math.atan(L * mu * g0 / Math.max(9, sp * sp)) + (aid === 2 ? 0.16 : 0.1);
    const beta = sp > 4 ? Math.atan2(vy, sp) : 0; let tgt = -inS * Math.min(0.6, vmaxA) * Math.min(1.25, 0.75 + 0.25 * sens);
    if (vx > 5) tgt += cl(beta, -0.55, 0.55) * (aid === 0 ? 0.85 : aid === 1 ? 0.78 : 0.2);
    tgt = cl(tgt, -0.62, 0.62); const rate = (Math.abs(tgt) < Math.abs(s.d) ? 5.2 : 3.1) * sens; s.d += cl(tgt - s.d, -rate * dt, rate * dt);
    // ---- engine + gearbox
    const back = thr < -0.05 && vx < 0.6, brake = thr < -0.05 && !back ? -thr : thr > 0.05 && vx < -0.6 ? thr : 0, gas = back ? -thr : brake ? 0 : Math.max(0, thr);
    if (nitro && v.nitro > 0 && gas > 0) { if (!v.nitroOn) G.sfx.play('nitro'); v.nitro = Math.max(0, v.nitro - dt * 0.2); v.nitroOn = true; } else { v.nitro = Math.min(1, v.nitro + dt * 0.05); v.nitroOn = false; }
    const ratio = back ? K.g[0] : K.g[Math.min(s.gear, K.n - 1)], wr = (sp / RW) * ratio * TW0, topV = K.top / 3.6 * (1 + 0.2 * ((v.acc || 1) - 1)); s.shift = Math.max(0, s.shift - dt);
    const slipRev = gas * cl(1 - sp / 9, 0, 1) * 2600; s.rpm += (cl(Math.max(900 + gas * 900, wr + slipRev), 850, RED + 250) - s.rpm) * Math.min(1, dt * 14);
    if (!back && s.shift <= 0) { if (wr > RED * (0.62 + 0.33 * gas) && s.gear < K.n - 1) { s.gear++; s.shift = K.n > 6 ? 0.07 : 0.15; } else if (s.gear > 0 && (sp / RW) * K.g[s.gear - 1] * TW0 < RED * (0.42 + 0.3 * gas)) { s.gear--; s.shift = 0.1; } }
    if (back) s.gear = 0;
    let drive = gas * K.T * torque(Math.max(wr, 1800)) * ratio * 0.88 / RW * (s.shift > 0 ? 0.25 : 1); if (v.nitroOn) drive += K.m * 6.5; drive *= v.acc || 1; drive *= cl((topV * (v.nitroOn ? 1.12 : 1) + 1.4 - sp) / 2.5, 0, 1); if (v.maxV) drive *= cl((v.maxV - sp) / 5, 0, 1); if (back) drive = -drive * cl(1 - sp / 13, 0, 1);
    // ---- loads (weight moves back when accelerating, forward when braking)
    const W = K.m * g0, tr = K.m * s.ax * K.cg / L, Nf = cl(W * 0.5 - tr, W * 0.12, W * 0.88), Nr = W - Nf;
    let Fr = drive * K.rear, Ff = drive * (1 - K.rear); const capR = mu * Nr, capF = mu * Nf, tc = aid === 2 ? 1.25 : aid === 1 ? 0.93 : 0.8; // traction control
    Fr = cl(Fr, -capR * tc, capR * tc); Ff = cl(Ff, -capF * tc, capF * tc);
    const dir = Math.sign(vx) || 1, bf = brake * K.br * mu * W * (aid === 2 ? 1 : 0.94); if (brake) { Ff -= dir * bf * 0.6; Fr -= dir * bf * 0.4; }
    if (hb) Fr = cl(Fr * 0.5 - dir * capR * 0.55, -capR, capR);
    // ---- lateral tyre forces with the friction circle
    const den = Math.max(3, sp), af = Math.atan2(vy + a * s.r, den) - s.d * dir, ar = Math.atan2(vy - b * s.r, den);
    const latF = capF * Math.sqrt(Math.max(0.12, 1 - Math.pow(Math.min(1, Ff / capF), 2))), latR = capR * Math.sqrt(Math.max(0.1, 1 - Math.pow(Math.min(1, Math.abs(Fr) / capR), 2))) * (hb ? 0.42 : aid === 0 ? 1.1 : 1.03) * (K.tail && gas > 0.7 && aid ? K.tail : 1); // tail: loves to step out under power
    const lo = cl(1 - (Math.abs(vx) - 1.2) / 3, 0, 1); const Fyf = -latF * tyre(af) * (1 - lo), Fyr = -latR * tyre(ar) * (1 - lo);
    const cd = Math.cos(s.d), sd = Math.sin(s.d), slope = s.sp; // slope pitch: + nose down
    let ax = (Ff * cd - Fyf * sd + Fr - K.cd * vx * sp - (0.0085 * W + 3 * sp) * (loose ? 1 + (s.surf[1] - 1) * K.ld : 1) * Math.min(1, sp) * dir) / K.m + g0 * Math.sin(slope), ay = (Fyf * cd + Ff * sd + Fyr) / K.m - g0 * Math.sin(s.sr) * 0.7;
    if (!gas && !brake) ax -= Math.min(sp, 1) * dir * (0.55 + (s.gear < 2 ? 0.5 : 0.2)); // engine braking
    const ar2 = (a * (Fyf * cd + Ff * sd) - b * Fyr) / (K.m * L * L * 0.2);
    vx += (ax + s.r * vy) * dt; vy += (ay - s.r * vx) * dt; s.r += ar2 * dt;
    if (brake && Math.sign(vx) !== dir) vx = 0; if (!gas && !brake && Math.abs(vx) < 0.35 && Math.abs(slope) < 0.12) vx *= Math.exp(-10 * dt);
    if ((hb || brake) && Math.abs(vx) < 0.4) vx = 0;
    // stability aid: pulls the yaw rate toward what the wheel asks for
    if (aid < 2 && sp > 5 && !hb) { const want = cl(vx * Math.tan(s.d) / (L * (1 + 0.0024 * vx * vx)), -mu * g0 / sp, mu * g0 / sp); s.r += (want - s.r) * Math.min(1, dt * (aid === 0 ? 4 : 2)); }
    // parking speeds: pure geometry
    if (lo > 0) { const kr = vx * Math.tan(s.d) / L; s.r += (kr - s.r) * lo * Math.min(1, dt * 22); vy += (b * kr * 0.3 - vy) * lo * Math.min(1, dt * 22); }
    s.r = cl(s.r, -3.2, 3.2); v.h += s.r * dt;
    s.ax += (ax - s.ax) * Math.min(1, dt * 9); s.ay += (ay - s.ay) * Math.min(1, dt * 10); s.slipR = Math.abs(ar) * cl(sp / 6, 0, 1); s.slipF = Math.abs(af) * cl(sp / 6, 0, 1);
    s.spinW = gas > 0.6 && Math.abs(drive) > (capR * K.rear + capF * (1 - K.rear)) * 1.02 && sp < 14 ? 1 : 0; s.lock = brake > 0.85 && sp > 9 && aid === 2 ? 1 : 0; s.hb = hb && sp > 4 ? 1 : 0;
    v.steer = s.d; return [vx, -vy];
  };
  // body on springs, called once per physics step after the ground is known
  D.body = (v, dt) => {
    const s = v.drv, K = CARS[v.type || 0]; if (!s) return;
    if (v.air <= 0.05) { const f = Math.sin(v.h), c = Math.cos(v.h), gr = G.apoioY || G.smoothGround; let p = -Math.atan2(gr(v.x + f * 1.4, v.z + c * 1.4) - gr(v.x - f * 1.4, v.z - c * 1.4), 2.8), q = Math.atan2(gr(v.x + c * 0.8, v.z - f * 0.8) - gr(v.x - c * 0.8, v.z + f * 0.8), 1.6);
      if (Math.abs(p) > 0.6) p = s.sp; if (Math.abs(q) > 0.6) q = s.sr; const k = Math.min(1, dt * 10); s.sp += (p - s.sp) * k; s.sr += (q - s.sr) * k; }
    else s.sp += (cl(-v.vy * 0.02, -0.3, 0.3) - s.sp) * Math.min(1, dt * 3);
    const tp = cl(-s.ax * 0.0052, -0.05, 0.062), tq = cl(s.ay / g0 * K.roll, -0.1, 0.1);
    s.pv += ((tp - s.p) * 120 - s.pv * 13) * dt; s.p += s.pv * dt; s.qv += ((tq - s.q) * 95 - s.qv * 11) * dt; s.q += s.qv * dt;
    v.pitch = s.sp + s.p; v.roll = s.sr + s.q; v.slopeP = s.sp; v.slopeR = s.sr;
  };

  // ---------------------------------------------------------------- skid marks, smoke, squeal
  if (!G.T || !G.register) return; const T = G.T;
  const NQ = 700; let mk, mp, ma, qi = 0, last = {}, smoke, SM = [], sk = null;
  function build() {
    const geo = new T.BufferGeometry(); mp = new Float32Array(NQ * 12); ma = new Float32Array(NQ * 4); const ix = []; for (let i = 0; i < NQ; i++) { const k = i * 4; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    geo.setAttribute('position', new T.BufferAttribute(mp, 3).setUsage(T.DynamicDrawUsage)); geo.setAttribute('aA', new T.BufferAttribute(ma, 1).setUsage(T.DynamicDrawUsage)); geo.setIndex(ix);
    const m = new T.MeshBasicMaterial({ color: 0x0a0a0a, transparent: true, opacity: 0.55, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -6 });
    m.onBeforeCompile = (h) => { h.vertexShader = 'attribute float aA; varying float vA;\n' + h.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvA = aA;'); h.fragmentShader = 'varying float vA;\n' + h.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vA;'); };
    mk = new T.Mesh(geo, m); mk.frustumCulled = false; mk.renderOrder = 1; G.scene.add(mk); G.noReflect.push(mk);
    const c = G.cv(64, 64), x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(235,235,238,.75)'); gr.addColorStop(1, 'rgba(235,235,238,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const tx = new T.CanvasTexture(c); for (let i = 0; i < 22; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, opacity: 0 })); s.visible = false; G.scene.add(s); G.noReflect.push(s); SM.push({ s, t: 9 }); }
  }
  function mark(id, x, y, z, rx, rz, a) {
    const p = last[id], w = 0.11; if (a <= 0.02) { last[id] = null; return; }
    if (p && Math.hypot(p.x - x, p.z - z) < 0.22) return; const q = { x, y, z, rx, rz, a }; last[id] = q; if (!p || Math.hypot(p.x - x, p.z - z) > 4) return;
    const o = qi * 12, put = (k, e, s) => { mp[o + k * 3] = e.x + e.rx * w * s; mp[o + k * 3 + 1] = e.y + 0.025; mp[o + k * 3 + 2] = e.z + e.rz * w * s; ma[qi * 4 + k] = e.a; }; put(0, p, -1); put(1, p, 1); put(2, q, -1); put(3, q, 1);
    qi = (qi + 1) % NQ; mk.geometry.attributes.position.needsUpdate = mk.geometry.attributes.aA.needsUpdate = true;
  }
  function puff(x, y, z, a, sand) { const p = SM.reduce((m, q) => (q.t > m.t ? q : m)); p.t = 0; p.a = a; p.s.position.set(x, y + 0.25, z); p.s.material.color.set(sand ? '#c9b48c' : '#ffffff'); p.s.visible = true; p.vx = (Math.random() - 0.5) * 0.8; p.vz = (Math.random() - 0.5) * 0.8; }
  function squeal(vol, f) {
    const AC = G.AC; if (!AC || !G.sfxOut) return;
    if (!sk) { const n = AC.createBuffer(1, AC.sampleRate, AC.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = AC.createBufferSource(); s.buffer = n; s.loop = true; const b1 = AC.createBiquadFilter(); b1.type = 'bandpass'; b1.Q.value = 9; const b2 = AC.createBiquadFilter(); b2.type = 'bandpass'; b2.Q.value = 5; const g = AC.createGain(); g.gain.value = 0; s.connect(b1); s.connect(b2); b1.connect(g); b2.connect(g); g.connect(G.sfxOut); s.start(); sk = { b1, b2, g }; }
    const t = AC.currentTime; sk.g.gain.setTargetAtTime(vol, t, 0.06); sk.b1.frequency.setTargetAtTime(f, t, 0.08); sk.b2.frequency.setTargetAtTime(f * 1.7, t, 0.08);
  }
  let pT = 0;
  G.register({ name: 'drive', label: 'Calibrando os pneus…', init: build, update(dt) {
    for (const p of SM) if (p.t < 1.3) { p.t += dt; const k = p.t / 1.3; p.s.scale.setScalar(0.6 + k * 2.6); p.s.position.x += p.vx * dt; p.s.position.z += p.vz * dt; p.s.position.y += dt * 0.55; p.s.material.opacity = p.a * (1 - k); if (k >= 1) p.s.visible = false; }
    const v = G.Player && G.Player.vehicle; if (!v || v.kind !== 'car' || !v.drv || v.mode !== 'player' || v.air > 0.08) { squeal(0, 900); last = {}; if (v && v.air > 0.08) return; return; }
    const s = v.drv, sp = Math.hypot(v.vx, v.vz), R = Math.max(s.hb * 0.9, s.spinW * 0.7, s.lock * 0.8, cl((s.slipR - 0.15) * 4, 0, 1)), F = Math.max(s.lock * 0.8, cl((s.slipF - 0.17) * 3.5, 0, 0.9)), loose = s.surf[2];
    const f = Math.sin(v.h), c = Math.cos(v.h), I = G.Veh.info && G.Veh.info(v) || { wx: 0.795, wxr: 0.795, ax: [1.38, -1.38] }, W = [[I.wx, I.ax[0], F], [-I.wx, I.ax[0], F], [I.wxr, I.ax[1], R], [-I.wxr, I.ax[1], R]]; pT -= dt;
    W.forEach(([lx, lz, a], i) => { const x = v.x + c * lx + f * lz, z = v.z - f * lx + c * lz; mark(i, x, G.ground(x, z), z, c, -f, loose ? a * 0.35 : a); if (pT < 0 && (a > 0.45 || (loose && sp > 7 && i > 1)) && (i & 1) === ((Math.random() * 2) | 0)) puff(x, v.y, z, loose ? 0.3 : a * 0.42, loose); }); if (pT < 0) pT = 0.06;
    squeal(loose ? 0 : Math.max(R, F) * cl(sp / 8, s.spinW ? 0.5 : 0, 1) * 0.16, 780 + sp * 9);
  } });
})();

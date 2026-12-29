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
  D.surface = (x, z) => { // [grip, drag, loose, 0 asphalt 1 dirt 2 grass 3 sand]
    if (x > G.X0 - 12 && x < 409 && Math.abs(z) < G.ZMAX + 12) return [1, 1, 0];
    if (x >= 409 && x < 425 && Math.abs(z) < 1150) return [0.95, 1, 0];
    const r = G.roadAt && G.roadAt(x, z); if (r && r.d < r.o.w / 2 + 1) return r.o.type === 'dirt' ? [0.72, 2, 1, 1] : [1, 1, 0];
    if (G.roadInfo && x < G.X0 && G.roadInfo(x, z).d < 8) return [1, 1, 0];
    if (G.PadAt && G.PadAt(x, z)) return [1, 1, 0];
    const zn = G.World && G.World.zones.find((q) => q.kind !== 'farms' && q.kind !== 'favela' && q.kind !== 'park' && q.kind !== 'golf' && x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1); if (zn) return [1, 1, 0];
    return (x > 425 && Math.abs(z) < 1150) || (G.World && G.World.sandK && G.World.landSD && G.World.landSD(x, z) < 70 && G.World.sandK(x, z) > 0.5) ? [0.6, 7, 1, 3] : [0.66, 4, 1, 2];
  };
  D.enter = (v) => { v.drv = { r: 0, gear: 0, rpm: 900, shift: 0, d: 0, ax: 0, ay: 0, p: v.pitch || 0, pv: 0, q: v.roll || 0, qv: 0, slipR: 0, slipF: 0, sp: v.slopeP || 0, sr: v.slopeR || 0, by: v.y, bv: 0, ly: v.y, vac: 0, surf: [1, 1, 0], sT: 0 }; return v.drv; };
  // advances forward/lateral speed and heading. Lateral + is LEFT here. Returns [vf, vr] (vr: right, as vehicles.js uses)
  D.step = (v, dt, thr, st, hb, nitro) => {
    const n = Math.max(1, Math.ceil(dt / 0.0045)); let o;
    for (let i = 0; i < n; i++) { o = one(v, dt / n, thr, st, hb, nitro); const x = Math.sin(v.h), z = Math.cos(v.h); v.vx = x * o[0] - z * o[1]; v.vz = z * o[0] + x * o[1]; }
    return o;
  };
  const one = (v, dt, thr, st, hb, nitro) => {
    const s = v.drv || D.enter(v), K = CARS[v.type || 0], S = G.CFG || {}, aid = v.pilot ? 0 : S.aid === undefined ? 1 : S.aid, L = (v.wb || 2.76) * (v.sc ? v.sc[2] : 1), RW = K.rw, loose = s.surf[2], a = L * 0.5, b = L * 0.5;
    const fx = Math.sin(v.h), fz = Math.cos(v.h); let vx = v.vx * fx + v.vz * fz, vy = -(v.vx * -fz + v.vz * fx);
    if (v.spin) { s.r += v.spin * 0.5; v.spin *= 0.4; }
    if ((s.sT -= dt) < 0) { s.sT = 0.08; s.surf = D.surface(v.x, v.z); }
    const wet = G.WK ? G.WK.wet || 0 : 0, mu = K.mu * (1 + (K.df || 0) * (v.vx * v.vx + v.vz * v.vz)) * s.surf[0] * (loose ? K.lg * (1 + (v.alt || 0) * 1.6) : 1 - (v.alt || 0) * 0.35) * (1 - (loose ? 0.3 : 0.2) * wet) * (v.grip || 1) * (s.ld > 0 ? 0.8 : 1) * (aid === 0 ? 1.36 : aid === 1 ? 1.26 : 1), sp = Math.abs(vx); // the aids also give racing-game grip
    // ---- steering: speed-limited angle, quick return, assist steers into a slide
    // the wheel is wound on progressively (thumb buttons are 0/1): quick in town, calmer at speed, quicker still to straighten or counter-steer
    const sens = v.pilot ? 1.4 : S.steer || 1; s.ld = Math.max(0, (s.ld || 0) - dt); { const e = st - (s.st || 0), rel = Math.abs(st) < Math.abs(s.st || 0) || st * (s.st || 0) < 0, q = (rel ? 8.5 : 7 - 3.6 * Math.min(1, sp / 42)) * sens * dt; s.st = (s.st || 0) + cl(e, -q, q); }
    const inS = Math.sign(s.st) * Math.pow(Math.abs(s.st), 1.35), vmaxA = Math.atan(L * mu * g0 / Math.max(9, sp * sp)) + (aid === 2 ? 0.16 : 0.115);
    const beta = sp > 4 ? Math.atan2(vy, sp) : 0; let tgt = -inS * Math.min(0.6, vmaxA) * Math.min(1.25, 0.75 + 0.25 * sens);
    if (vx > 5) tgt += cl(beta, -0.55, 0.55) * (aid === 0 ? 0.85 : aid === 1 ? 0.78 : 0.2);
    tgt = cl(tgt, -0.62, 0.62); const rate = (Math.abs(tgt) < Math.abs(s.d) ? 5.2 : 3.1) * sens; s.d += cl(tgt - s.d, -rate * dt, rate * dt);
    // ---- engine + gearbox
    const back = thr < -0.05 && vx < 0.6, brake = thr < -0.05 && !back ? -thr : thr > 0.05 && vx < -0.6 ? thr : 0, brk = (s.bk = brake ? Math.min(1, (s.bk || 0) + dt * 5) : 0) * 0.55 + 0.45;
    // nitro: one thumb is enough (it holds the throttle by itself); works until empty, then needs a little charge to light again
    const nit = G.NITRO && nitro && !v.noNitro && !brake && !back && !v.onFire && v.nitro > (v.nitroOn ? 0 : s.nl ? 0.25 : 0.05); if (!nitro) s.nl = 0; else if (v.nitro <= 0) s.nl = 1; if (nit && !v.nitroOn && !v.pilot) G.sfx.play('nitro'); v.nitroOn = !!nit;
    v.nitro = nit ? Math.max(0, v.nitro - dt * 0.22 / (v.nitroK || 1)) : Math.min(1, v.nitro + dt * (0.035 + 0.05 * Math.min(1, sp / 45) + (s.dr > 0.5 ? 0.2 : 0)));
    const gas = nit ? 1 : back ? -thr : brake ? 0 : Math.max(0, thr);
    const ratio = back ? K.g[0] : K.g[Math.min(s.gear, K.n - 1)], wr = (sp / RW) * ratio * TW0, topV = K.top / 3.6 * (1 + 0.2 * ((v.acc || 1) - 1)); s.shift = Math.max(0, s.shift - dt);
    const slipRev = gas * cl(1 - sp / 9, 0, 1) * 2600; s.rpm += (cl(Math.max(900 + gas * 900, wr + slipRev), 850, RED + 250) - s.rpm) * Math.min(1, dt * 14);
    if (!back && s.shift <= 0) { if (wr > RED * (0.62 + 0.33 * gas) && s.gear < K.n - 1) { s.gear++; s.shift = K.n > 6 ? 0.07 : 0.15; } else if (s.gear > 0 && (sp / RW) * K.g[s.gear - 1] * TW0 < RED * (0.42 + 0.3 * gas)) { s.gear--; s.shift = 0.1; } }
    if (back) s.gear = 0;
    let drive = gas * K.T * torque(Math.max(wr, 1800)) * ratio * 0.88 / RW * (s.shift > 0 ? 0.25 : 1); drive *= (v.acc || 1) * (aid === 2 ? 1 : 1.16 + 0.1 * cl(1 - sp / 16, 0, 1)); drive *= cl((topV + 1.4 - sp) / 2.5, 0, 1); if (v.maxV) drive *= cl((v.maxV - sp) / 5, 0, 1); if (back) drive = -drive * cl(1 - sp / 13, 0, 1);
    // pushes on the body, not through the tyres (grip used to swallow the nitro): nitro, and the kick out of a drift
    s.bo = Math.max(0, (s.bo || 0) - dt); const topN = topV * 1.2; let push = nit ? (0.6 + 0.32 * K.T * K.g[0] * 0.88 / RW / K.m) * cl((topN + 1 - sp) / (topN * 0.16), 0, 1) * (0.9 + 0.1 * (v.nitroK || 1)) + K.cd * sp * sp / K.m * (sp > topV * 0.8 ? 0.85 : 0) : 0; if (s.bo > 0 && gas > 0.3) push += 4.2 * cl((topN - sp) / 8, 0, 1); const cdr = K.cd * (1 - 0.45 * s.vac); if (s.vac > 0.05 && gas > 0.3) push += 1.3 * s.vac * cl((topN - sp) / 10, 0, 1); /* slipstream */ if (v.maxV) push *= cl((v.maxV - sp) / 5, 0, 1);
    // ---- loads (weight moves back when accelerating, forward when braking)
    const W = K.m * g0, tr = K.m * s.ax * K.cg / L, Nf = cl(W * 0.5 - tr, W * 0.12, W * 0.88), Nr = W - Nf;
    let Fr = drive * K.rear, Ff = drive * (1 - K.rear); const capR = mu * Nr, capF = mu * Nf, tc = aid === 2 ? 1.25 : aid === 1 ? 0.93 : 0.8; // traction control
    Fr = cl(Fr, -capR * tc, capR * tc); Ff = cl(Ff, -capF * tc, capF * tc);
    const dir = Math.sign(vx) || 1, bf = brake * brk * K.br * (v.freio || 1) * mu * W * (aid === 2 ? 1 : 0.94); if (brake) { Ff -= dir * bf * 0.6; Fr -= dir * bf * 0.4; }
    if (hb) Fr = cl(Fr * 0.5 - dir * capR * 0.55, -capR, capR);
    // ---- lateral tyre forces with the friction circle
    const den = Math.max(3, sp), af = Math.atan2(vy + a * s.r, den) - s.d * dir, ar = Math.atan2(vy - b * s.r, den);
    const latF = capF * Math.sqrt(Math.max(0.12, 1 - Math.pow(Math.min(1, Ff / capF), 2))), latR = capR * Math.sqrt(Math.max(0.1, 1 - Math.pow(Math.min(1, Math.abs(Fr) / capR), 2))) * (hb ? 0.42 : aid === 0 ? 1.1 : 1.03) * (K.tail && gas > 0.7 && aid ? K.tail : 1); // tail: loves to step out under power
    const lo = cl(1 - (Math.abs(vx) - 1.2) / 3, 0, 1); const Fyf = -latF * tyre(af) * (1 - lo), Fyr = -latR * tyre(ar) * (1 - lo);
    const cd = Math.cos(s.d), sd = Math.sin(s.d), slope = s.sp; // slope pitch: + nose down
    let ax = push + (Ff * cd - Fyf * sd + Fr - cdr * vx * sp - (0.0085 * W + 3 * sp) * (loose ? 1 + (s.surf[1] - 1) * K.ld : 1) * Math.min(1, sp) * dir) / K.m + g0 * Math.sin(slope), ay = (Fyf * cd + Ff * sd + Fyr) / K.m - g0 * Math.sin(s.sr) * 0.7;
    // ---- arcade drift (aids on): the car holds a slide angle chosen with the wheel while the path keeps bending; never spins
    s.gz = (s.gz || 0) + (gas - (s.gz || 0)) * Math.min(1, dt * 3.5); s.hit = Math.max(0, (s.hit || 0) - dt); let dT = 0, dM = 0;
    if (aid < 2) {
      const u0 = -s.st, spd = Math.hypot(vx, vy);
      if (!s.dr0 && vx > 8.5 && s.hit <= 0 && Math.abs(u0) > 0.3 && (hb || (!v.pilot && vx > 15 && !gas && !brake && s.gz > 0.35 && Math.abs(u0) > 0.75 && Math.abs(s.ay) > 0.62 * mu * g0))) { s.dr0 = Math.sign(u0); s.dt = 0; s.ou = 0; s.dA = Math.max(0, -beta * s.dr0); }
      if (s.dr0) {
        const D0 = s.dr0, u = u0 * D0, A0 = -beta * D0; s.dt += dt; s.ou = u < 0.12 && !hb ? s.ou + dt : 0; const out = s.ou > 0.16 || u < -0.2 || brake > 0.5 || s.of; if (out) s.of = 1;
        const want = out ? 0 : cl((hb ? 0.52 : 0.4) + 0.24 * u, 0.12, 0.8) * (0.86 + 0.28 * K.rear); s.dA += cl(want - s.dA, -dt * 2, dt * 2.4);
        const path = out ? cl(u, 0, 0.5) : 0.85 + 0.35 * cl(u, -0.5, 1); dM = D0 * path * mu * g0; s.dr = Math.min(1, (s.dr || 0) + dt * 7);
        dT = cl(drive / K.m, 0, mu * g0 * 0.42) * 0.9 - Math.sin(Math.min(1.2, Math.abs(beta))) * mu * g0 * (hb ? 0.5 : gas > 0.3 ? 0.42 : 0.6) - brake * mu * g0 * 0.8 - cdr * spd * spd / K.m + push;
        const wr0 = dM / Math.max(5, spd) + D0 * (s.dA - A0) * 5.5; s.r += (wr0 - s.r) * Math.min(1, dt * 11);
        if (out && (A0 < 0.07 || s.ou > 1.1) || vx < 5.5 || s.hit > 0) { if (s.dt > 0.55 && vx > 7 && s.hit <= 0 && !brake) s.bo = Math.min(1, 0.4 + s.dt * 0.22); s.r *= 0.4; s.dr0 = 0; s.of = 0; }
      } else s.dr = Math.max(0, (s.dr || 0) - dt * 9);
      if (s.dr0 && s.dr > 0) { const cb = Math.cos(beta), sb = Math.sin(beta), k = s.dr; ax += (dT * cb - dM * sb + g0 * Math.sin(slope) - ax) * k; ay += (dT * sb + dM * cb - ay) * k; }
    } else s.dr = s.dr0 = 0;
    if (!gas && !brake && !s.dr0) ax -= Math.min(sp, 1) * dir * (0.55 + (s.gear < 2 ? 0.5 : 0.2)); // engine braking
    const ar2 = (a * (Fyf * cd + Ff * sd) - b * Fyr) / (K.m * L * L * 0.2);
    vx += (ax + s.r * vy) * dt; vy += (ay - s.r * vx) * dt; if (!s.dr0) s.r += ar2 * dt;
    if (brake && Math.sign(vx) !== dir) vx = 0; if (!gas && !brake && Math.abs(vx) < 0.35 && Math.abs(slope) < 0.12) vx *= Math.exp(-10 * dt);
    if ((hb || brake) && Math.abs(vx) < 0.4) vx = 0;
    // stability aid: pulls the yaw rate toward what the wheel asks for
    if (aid < 2 && sp > 5 && !hb && !s.dr0) { const want = cl(vx * Math.tan(s.d) / (L * (1 + 0.0024 * vx * vx)), -mu * g0 / sp, mu * g0 / sp); s.r += (want - s.r) * Math.min(1, dt * (aid === 0 ? 6 : 4) * (s.hit > 0 ? 0.15 : 1)); }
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
    const mole = K.roll * (v.mola || 1), tp = cl(-s.ax * (0.0046 + mole * 0.026), -0.066, 0.08), tq = cl(s.ay / g0 * mole * 1.12, -0.115, 0.115), am = 0.72 - Math.min(0.3, mole * 2.8);
    s.pv += ((tp - s.p) * 120 - s.pv * 21.9 * am) * dt; s.p += s.pv * dt; s.qv += ((tq - s.q) * 95 - s.qv * 19.5 * am) * dt; s.q += s.qv * dt;
    // the body rides on its springs: kerbs, speed bumps, crests and landings move it while the wheels stay on the ground
    const vg = cl((v.y - s.ly) / Math.max(dt, 1e-4), -4, 4), lo0 = -0.045 - mole * 0.5, w2 = 215 - Math.min(125, mole * 1250), wn = Math.sqrt(w2); s.ly = v.y;
    if (v.air > 0.05) { s.av = v.vy; s.at = v.air; s.by += (v.y + 0.05 - s.by) * Math.min(1, dt * 9); s.bv = v.vy; v.droop = 0.055; }
    else {
      if (s.at > 0.12) { const k = cl(-(s.av || 0), 0, 9); s.bv = vg - k * 0.32; s.pv += k * 0.045 * (s.sp > 0.02 ? -1 : 1); if (k > 3.5) s.ld = 0.12 + k * 0.035; D.pouso = [v, k]; } s.at = 0; v.droop = 0; // touchdown: springs go down with what is left of the fall
      s.bv += ((v.y - s.by) * w2 - (s.bv - vg) * 2 * am * 0.72 * wn) * dt; s.by += s.bv * dt; if (s.by - v.y < lo0) { s.by = v.y + lo0; s.bv = Math.max(vg, s.bv); } else if (s.by - v.y > 0.1) { s.by = v.y + 0.1; s.bv = Math.min(vg, s.bv); }
    }
    v.susY = s.by - v.y; v.pitch = s.sp + s.p; v.roll = s.sr + s.q; v.slopeP = s.sp; v.slopeR = s.sr;
  };

  // ---------------------------------------------------------------- skid marks, smoke, squeal
  if (!G.T || !G.register) return; const T = G.T;
  const PO = ['#c9b48c', '#b08a62', '#8f8a62', '#dcc79a'];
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
  function puff(x, y, z, a, sand) { const p = SM.reduce((m, q) => (q.t > m.t ? q : m)); p.t = 0; p.a = a; p.s.position.set(x, y + 0.25, z); p.s.material.color.set(typeof sand === 'string' ? sand : sand ? '#c9b48c' : '#ffffff'); p.s.visible = true; p.vx = (Math.random() - 0.5) * 0.8; p.vz = (Math.random() - 0.5) * 0.8; }
  function squeal(vol, f) {
    const AC = G.AC; if (!AC || !G.sfxOut || G.Som) return; // tyres are heard through som.js
    if (!sk) { const n = AC.createBuffer(1, AC.sampleRate, AC.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = AC.createBufferSource(); s.buffer = n; s.loop = true; const b1 = AC.createBiquadFilter(); b1.type = 'bandpass'; b1.Q.value = 9; const b2 = AC.createBiquadFilter(); b2.type = 'bandpass'; b2.Q.value = 5; const g = AC.createGain(); g.gain.value = 0; s.connect(b1); s.connect(b2); b1.connect(g); b2.connect(g); g.connect(G.sfxOut); s.start(); sk = { b1, b2, g }; }
    const t = AC.currentTime; sk.g.gain.setTargetAtTime(vol, t, 0.06); sk.b1.frequency.setTargetAtTime(f, t, 0.08); sk.b2.frequency.setTargetAtTime(f * 1.7, t, 0.08);
  }
  // nitro: two flames at the tail (one shared additive material) + a steady hiss; speed streaks: one LineSegments in camera space
  let FL = [], flM, ST, sP, hs = null, spA = 0; const NS = 46;
  function buildFx() {
    flM = new T.MeshBasicMaterial({ color: 0x6fc4ff, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, vertexColors: true });
    const g = new T.ConeGeometry(0.13, 1, 8, 3, true); g.rotateX(-Math.PI / 2); g.translate(0, 0, -0.5); const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = cl(-p.getZ(i), 0, 1), w = 1 - k; c.set([w * w + 0.5 * k * w, w * 0.9 + 0.1 * k * w, w * 1.6], i * 3); } g.setAttribute('color', new T.BufferAttribute(c, 3));
    for (let i = 0; i < 2; i++) { const m = new T.Mesh(g, flM); m.visible = false; m.frustumCulled = false; m.renderOrder = 6; m.rotation.order = 'YXZ'; m.matrixAutoUpdate = false; m.onBeforeRender = () => { if (m.lug) { m.lug(); m.updateMatrix(); m.matrixWorld.copy(m.matrix); } }; /* placed at draw time, when the car has already moved this frame */ G.scene.add(m); G.noReflect.push(m); FL.push(m); }
    const sg = new T.BufferGeometry(), a = new Float32Array(NS * 6), ca = new Float32Array(NS * 6); sP = []; for (let i = 0; i < NS; i++) { const an = Math.random() * 6.283; sP.push({ a: an, r: 1.5 + Math.random() * 2, z: Math.random() * 26 }); ca.set([0.9, 0.95, 1, 0, 0, 0], i * 6); }
    sg.setAttribute('position', new T.BufferAttribute(a, 3).setUsage(T.DynamicDrawUsage)); sg.setAttribute('color', new T.BufferAttribute(ca, 3));
    ST = new T.LineSegments(sg, new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, depthTest: false, fog: false })); ST.frustumCulled = false; ST.visible = false; ST.renderOrder = 7; ST.matrixAutoUpdate = false; ST.onBeforeRender = (r, sc, cam) => ST.matrixWorld.copy(cam.matrixWorld); G.scene.add(ST); G.noReflect.push(ST);
  }
  function hiss(vol) {
    const AC = G.AC; if (!AC || !G.sfxOut || (!hs && !vol)) return;
    if (!hs) { const n = AC.createBuffer(1, AC.sampleRate, AC.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = AC.createBufferSource(); s.buffer = n; s.loop = true; const b = AC.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = 1500; b.Q.value = 0.7; const l = AC.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 170; const lg = AC.createGain(); lg.gain.value = 1.8; const g = AC.createGain(); g.gain.value = 0; s.connect(b); b.connect(g); s.connect(l); l.connect(lg); lg.connect(g); g.connect(G.sfxOut); s.start(); hs = g; }
    if (hs.v !== vol) { hs.v = vol; hs.gain.setTargetAtTime(vol, AC.currentTime, vol ? 0.05 : 0.15); }
  }
  function fx(v, dt) {
    const car = v && v.kind === 'car' && v.drv && v.mode === 'player', on = !!(car && v.nitroOn); hiss(on ? 0.3 : 0);
    if (on) { const I = G.Veh.info && G.Veh.info(v) || { hl: 2.3 }, hl = I.hl * (v.sc ? v.sc[2] : 1) - 0.04; for (let i = 0; i < 2; i++) { const lx = i ? -0.48 : 0.48, y = 0.34, m = FL[i], l = 0.9 + Math.random() * 0.7; m.lug = () => { const f = Math.sin(v.h), c = Math.cos(v.h); m.position.set(v.x + c * lx - f * hl, v.y + y + Math.sin(v.pitch || 0) * hl, v.z - f * lx - c * hl); m.rotation.set(v.pitch || 0, v.h, 0); }; m.scale.set(1 + Math.random() * 0.35, 1 + Math.random() * 0.35, l); } flM.opacity = 0.75 + Math.random() * 0.25; }
    for (const m of FL) m.visible = on;
    const sp = car ? Math.hypot(v.vx, v.vz) : 0, t = car && G.camMode !== 1 ? cl((sp - 31) / 40, 0, 0.42) + (on ? 0.3 : 0) : 0; spA += (t - spA) * Math.min(1, dt * 4); ST.visible = spA > 0.02; if (!ST.visible) return;
    const a = ST.geometry.attributes.position.array, L = 0.8 + sp * 0.035; for (let i = 0; i < NS; i++) { const p = sP[i]; p.z -= dt * (sp * 0.9 + 12); if (p.z < 1.2) { p.z = 20 + Math.random() * 6; p.a = Math.random() * 6.283; } const x = Math.cos(p.a) * p.r * 1.5, y = Math.sin(p.a) * p.r, o = i * 6; a[o] = x; a[o + 1] = y; a[o + 2] = -p.z; a[o + 3] = x; a[o + 4] = y; a[o + 5] = -p.z - L; }
    ST.geometry.attributes.position.needsUpdate = true; ST.material.opacity = spA;
  }
  // slipstream, near misses and a quiet drift counter for the player's car
  let hud = null, hT = 0, eT = 0; const E = (D.extra = { drift: 0, pts: 0, rec: 0, tri: 0, triT: 0, combo: 1 }); try { E.rec = +localStorage.getItem('solmar_drift') || 0; } catch (e) {}
  const diz = (t, c, dur) => { if (!hud) { hud = document.createElement('div'); hud.id = 'drvX'; hud.style.cssText = 'position:absolute;left:50%;bottom:118px;transform:translateX(-50%);font:600 19px Barlow Condensed,sans-serif;letter-spacing:.04em;color:#fff;text-shadow:0 1px 4px #000a;opacity:0;transition:opacity .25s;pointer-events:none;white-space:nowrap'; (document.getElementById('hud') || document.body).appendChild(hud); } if (hud._t !== t) hud.textContent = hud._t = t; if (hud._c !== c) hud.style.color = hud._c = c; if (hud._o !== 1) hud.style.opacity = hud._o = 1; hT = dur; };
  function extras(v, dt) {
    const s = v.drv, sp = Math.hypot(v.vx, v.vz), f = Math.sin(v.h), c = Math.cos(v.h); eT -= dt; E.triT -= dt;
    if (eT <= 0) { eT = 0.1; let best = 0; const hw = v.hw || 0.95;
      if (sp > 12) for (const o of G.Veh.list) {
        if (o === v || o.hidden || o.kind === 'jet' || Math.abs(o.x - v.x) > 34 || Math.abs(o.z - v.z) > 34 || Math.abs((o.y || 0) - v.y) > 3) continue;
        const dx = o.x - v.x, dz = o.z - v.z, lf = dx * f + dz * c, lr = Math.abs(dx * c - dz * f), of = o.mode === 'traffic' || o.mode === 'drive' ? o.vf || 0 : 0, ox = of ? Math.sin(o.h) * of : o.vx || 0, oz = of ? Math.cos(o.h) * of : o.vz || 0, os = ox * f + oz * c;
        const gap = lf - (v.hl || 2.3) - (o.hl || 2.3); if (gap > 0.5 && gap < 26 && lr < 1.5 && os > 13 && sp > 17) best = Math.max(best, (1 - Math.max(0, gap - 9) / 17) * (1 - lr / 2.2) * Math.min(1, (o.hw || 0.95) * (o.H || 1.5) / 1.6));
        const lat = lr - hw - (o.hw || 0.95), rel = Math.hypot(v.vx - ox, v.vz - oz); if (Math.abs(lf) < (o.hl || 2.3) + 0.8 && lat > 0.02 && lat < 0.85 && rel > 13 && os !== 0 && (o.mode === 'traffic' || o.mode === 'drive' || o.mode === 'police') && !(s.hit > 0) && !(G.clock - (o._tri || -9) < 4)) { o._tri = G.clock; E.combo = E.triT > 0 ? Math.min(5, E.combo + 1) : 1; E.triT = 5; E.tri++; v.nitro = Math.min(1, v.nitro + 0.05 + 0.02 * E.combo); diz('POR UM TRIZ' + (E.combo > 1 ? ' x' + E.combo : ''), '#9fe8ff', 1.1); }
      }
      s.vacT = best > 0.25 ? best : 0; }
    s.vac += ((s.vacT || 0) - s.vac) * Math.min(1, dt * (s.vacT ? 1.6 : 2.4)); if (s.vac > 0.35 && s.vacT && hT <= 0.2) diz('VÁCUO', '#cfe0ff', 0.35);
    const b = Math.abs(Math.atan2(v.vr || 0, Math.max(3, v.vf))), on = v.air < 0.1 && sp > 9 && v.vf > 4 && b > 0.2;
    if (s.hit > 0 && E.pts > 0) { E.pts = 0; E.drift = 0; diz('DRIFT PERDIDO', '#ff9a8a', 0.9); }
    if (on) { E.drift = 0.7; E.pts += dt * sp * b * 14; if (E.pts > 60) diz('DRIFT ' + Math.round(E.pts), '#ffd27a', 0.5); }
    else if (E.pts > 0 && (E.drift -= dt) <= 0) { const p = Math.round(E.pts); E.pts = 0; if (p > 150) { v.nitro = Math.min(1, v.nitro + Math.min(0.35, p / 3500)); const rec = p > E.rec; if (rec) { E.rec = p; try { localStorage.setItem('solmar_drift', p); } catch (e) {} } diz('DRIFT ' + p + (rec ? '  RECORDE' : ''), rec ? '#7dff9a' : '#ffd27a', 1.6); } }
  }
  let pT = 0;
  G.register({ name: 'drive', label: 'Calibrando os pneus…', init() { build(); buildFx(); }, update(dt) {
    fx(G.Player && G.Player.vehicle, dt); if (hT > 0 && (hT -= dt) <= 0 && hud) hud.style.opacity = hud._o = 0;
    if (D.pouso) { const [q, k] = D.pouso; D.pouso = null; if (q.mode === 'player' && k > 2.2) { for (let i = 0; i < 4; i++) puff(q.x + (i & 1 ? 0.8 : -0.8) * Math.cos(q.h), q.y, q.z - (i & 1 ? 0.8 : -0.8) * Math.sin(q.h), Math.min(0.5, k * 0.07), q.drv && q.drv.surf[2]); G.shake(Math.min(0.45, k * 0.05)); } }
    { const q = G.Player && G.Player.vehicle; if (q && q.kind === 'car' && q.drv && q.mode === 'player') extras(q, dt); else if (E.pts) E.pts = 0; }
    for (const p of SM) if (p.t < 1.3) { p.t += dt; const k = p.t / 1.3; p.s.scale.setScalar(0.6 + k * 2.6); p.s.position.x += p.vx * dt; p.s.position.z += p.vz * dt; p.s.position.y += dt * 0.55; p.s.material.opacity = p.a * (1 - k); if (k >= 1) p.s.visible = false; }
    const v = G.Player && G.Player.vehicle; if (!v || v.kind !== 'car' || !v.drv || v.mode !== 'player' || v.air > 0.08) { squeal(0, 900); last = {}; if (v && v.air > 0.08) return; return; }
    const s = v.drv, sp = Math.hypot(v.vx, v.vz), R = Math.max(s.hb * 0.9, s.spinW * 0.7, s.lock * 0.8, cl((s.slipR - 0.15) * 4, 0, 1)), F = Math.max(s.lock * 0.8, cl((s.slipF - 0.17) * 3.5, 0, 0.9)), loose = s.surf[2];
    const f = Math.sin(v.h), c = Math.cos(v.h), I = G.Veh.info && G.Veh.info(v) || { wx: 0.795, wxr: 0.795, ax: [1.38, -1.38] }, W = [[I.wx, I.ax[0], F], [-I.wx, I.ax[0], F], [I.wxr, I.ax[1], R], [-I.wxr, I.ax[1], R]]; pT -= dt;
    const molhado = G.WK ? G.WK.wet || 0 : 0; W.forEach(([lx, lz, a], i) => { const x = v.x + c * lx + f * lz, z = v.z - f * lx + c * lz; mark(i, x, G.ground(x, z), z, c, -f, loose ? a * 0.35 : a); if (pT < 0 && (a > 0.45 || (loose && sp > 7 && i > 1)) && (i & 1) === ((Math.random() * 2) | 0)) puff(x, v.y, z, loose ? (s.surf[3] === 2 ? 0.14 : 0.3) : a * 0.42, loose ? PO[s.surf[3]] : 0); else if (pT < 0 && !loose && molhado > 0.4 && sp > 13 && i > 1 && (Math.random() < 0.6)) puff(x, v.y - 0.1, z, 0.16 * Math.min(1, sp / 30), '#dfe8ee'); }); if (pT < 0) pT = 0.06;
    squeal(loose ? 0 : Math.max(R, F) * cl(sp / 8, s.spinW ? 0.5 : 0, 1) * 0.16, 780 + sp * 9);
  } });
})();

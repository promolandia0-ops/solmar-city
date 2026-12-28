// ============================================================================
// SOLMAR CITY — traffic2.js (owner: Agente Trânsito)
// Traffic AI for every road of the island (vehicles.js keeps rendering, physics
// and damage; it hands every car in mode 'traffic' to G.Traffic.step()).
//  * Solmar grid: lanes (right-hand traffic), IDM car-following (proper gaps,
//    queues), stop line before the zebra, all-red clearance, per-intersection
//    light offsets, left turns yield to oncoming traffic, turning cars yield to
//    pedestrians on the crosswalk (G.Xwalk registry filled by people.js),
//    gridlock guard (don't enter the box if the exit is blocked).
//  * Island roads ('W'): 2 lanes per direction on highways with overtaking,
//    junctions (minor road yields, cars turn off/on), U-turns at dead ends
//    hidden from the camera, roads that start at the Solmar grid edge are joined
//    to the grid (cars drive in and out of the city), the serra road included.
//  * Reacts to the player: brakes, honks when blocked, swerves to the curb when
//    the player comes head-on, goes around stalled / crashed cars.
//  * Brake lights + blinkers (1 instanced draw call), traffic signals with
//    pedestrian heads (bonequinho verde/vermelho) on every intersection
//    (poles + one instanced quad mesh whose lamp colours are computed on the
//    GPU from the clock → zero CPU per frame).
//  * Spawn/despawn around the player only; far cars update at a lower rate.
// ============================================================================
(function () {
  const G = window.G, T = G.T;
  const TR = (G.Traffic = {});
  const LANE = 4, STOP = 10, HL = 2.35; // grid lane offset, stop-line distance from node, half car length
  const TAU = Math.PI * 2;

  // ======================================================================= lights
  // cycle 26 s: Z green 0–10, yellow 10–12.5, all red 12.5–13, X green 13–23, yellow 23–25.5, all red 25.5–26
  const CYC = 26;
  const lOff = (i, j) => (i == null ? 0 : ((i * 7 + j * 11) % 13) * 2);
  const phase = (t, i, j) => { const p = (t + 1000 - lOff(i, j)) % CYC; return p < 0 ? p + CYC : p; };
  G.lightState = (axisZ, t, i, j) => { const p = phase(t, i, j); if (axisZ) return p < 10 ? 'g' : p < 12.5 ? 'y' : 'r'; return p >= 13 && p < 23 ? 'g' : p >= 23 && p < 25.5 ? 'y' : 'r'; };
  // seconds of red left for the cars of an axis (0 when not red) → pedestrian phase timing
  G.lightRed = (axisZ, t, i, j) => { const p = phase(t, i, j); if (axisZ) return p >= 12.5 ? CYC - p : 0; return p >= 25.5 ? CYC - p + 13 : p < 13 ? 13 - p : 0; };
  G.LIGHT_CYC = CYC;

  // ======================================================================= crosswalk registry
  // key = node i, j and arm (ax, az): a pedestrian on that zebra marks it every frame
  const XW = new Map();
  const xk = (i, j, ax, az) => (i * 64 + j) * 16 + (ax + 1) * 4 + (az + 1);
  G.Xwalk = {
    mark(i, j, ax, az) { XW.set(xk(i, j, ax, az), G.clock || 0); },
    busy(i, j, ax, az) { const t = XW.get(xk(i, j, ax, az)); return t !== undefined && (G.clock || 0) - t < 0.35; },
  };

  // ======================================================================= helpers
  const node = (i, j) => [G.X0 + i * G.S, G.Z0 + j * G.S];
  const okNode = (i, j) => i >= 0 && i < G.NX && j >= 0 && j < G.NZ;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const nodeDeg = (i, j) => DIRS.reduce((n, [a, b]) => n + (okNode(i + a, j + b) ? 1 : 0), 0);
  function bez(p0, p1, p2) { let L = 0, px = p0[0], pz = p0[1]; for (let k = 1; k <= 8; k++) { const t = k / 8, u = 1 - t, x = u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], z = u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]; L += Math.hypot(x - px, z - pz); px = x; pz = z; } return L; }
  const P = () => G.Player || { x: 416, z: 40 };
  const frustum = new T.Frustum(), pmat = new T.Matrix4(), sph = new T.Sphere(new T.Vector3(), 3);
  const visible = (x, y, z) => { sph.center.set(x, y + 1, z); return frustum.intersectsSphere(sph); };

  // ======================================================================= road network (island)
  let ROADS = [], SAMPLES = [], netReady = false;
  function cum(r) { r.cum = [0]; for (let i = 1; i < r.P.length; i++) r.cum.push(r.cum[i - 1] + Math.hypot(r.P[i][0] - r.P[i - 1][0], r.P[i][1] - r.P[i - 1][1])); r.len = r.cum[r.cum.length - 1]; }
  function wAt(r, sAbs) {
    const c = r.cum; let lo = 0, hi = c.length - 1; sAbs = sAbs < 0 ? 0 : sAbs > c[hi] ? c[hi] : sAbs;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= sAbs) lo = m; else hi = m; }
    const t = (sAbs - c[lo]) / Math.max(1e-6, c[hi] - c[lo]), a = r.P[lo], b = r.P[hi];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, r.g[lo] + (r.g[hi] - r.g[lo]) * t, b[0] - a[0], b[1] - a[1]];
  }
  function nearestOn(r, x, z) { // → [dist, sAbs]
    let bd = 1e9, bs = 0;
    for (let i = 1; i < r.P.length; i++) { const a = r.P[i - 1], b = r.P[i], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, t = G.clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1), px = a[0] + dx * t, pz = a[1] + dz * t, d = Math.hypot(x - px, z - pz); if (d < bd) { bd = d; bs = r.cum[i - 1] + Math.sqrt(l2) * t; } }
    return [bd, bs];
  }
  const laneOff = (r, lane) => r.type === 'hwy' ? (lane ? 1.9 : 5.0) : r.type === 'dirt' ? 1.4 : r.serra ? 3 : 2.6;
  function buildNet() {
    if (netReady) return; netReady = true;
    const W = (G.World && G.World.roads) || [];
    ROADS = W.filter((r) => r.P && r.P.length > 1 && r.g).map((r) => { const o = { P: r.P, g: r.g, type: r.type, name: r.name, src: r }; cum(o); return o; });
    if (G.ROAD) { // the serra road (Solmar → Vila da Serra) as a terrain-following road
      const c = new T.CatmullRomCurve3(G.ROAD.map(([x, z]) => new T.Vector3(x, 0, z)), false, 'centripetal'), n = Math.ceil(c.getLength() / 12);
      const Pp = c.getSpacedPoints(n).map((v) => [v.x, v.z]); const o = { P: Pp, g: Pp.map(([x, z]) => G.terrain(x, z)), type: 'road', name: 'Estrada da Serra', serra: true, terr: true }; cum(o); ROADS.push(o);
    }
    for (const r of ROADS) { r.taps = []; r.ends = [null, null]; }
    for (const r of ROADS) for (let e = 0; e < 2; e++) {
      const E = e ? r.P[r.P.length - 1] : r.P[0];
      // joined to the Solmar grid?
      const gi = Math.round((E[0] - G.X0) / G.S), gj = Math.round((E[1] - G.Z0) / G.S);
      if (okNode(gi, gj)) { const [nx, nz] = node(gi, gj); if (Math.hypot(E[0] - nx, E[1] - nz) < 26) {
        const out = [Math.sign(Math.round((e ? r.P[r.P.length - 2][0] - nx : r.P[1][0] - nx) / 6)), Math.sign(Math.round((e ? r.P[r.P.length - 2][1] - nz : r.P[1][1] - nz) / 6))];
        let ax = 0, az = 0; const ox = (e ? r.P[Math.max(0, r.P.length - 4)][0] : r.P[Math.min(r.P.length - 1, 3)][0]) - nx, oz = (e ? r.P[Math.max(0, r.P.length - 4)][1] : r.P[Math.min(r.P.length - 1, 3)][1]) - nz;
        if (Math.abs(ox) > Math.abs(oz)) ax = Math.sign(ox); else az = Math.sign(oz);
        void out;
        if (!okNode(gi + ax, gj + az)) { r.ends[e] = { kind: 'G', i: gi, j: gj, arm: [ax, az] }; (gridExits[gi + ',' + gj] = gridExits[gi + ',' + gj] || []).push({ r, e, arm: [ax, az] }); continue; }
      } }
      let best = null;
      for (const o of ROADS) { if (o === r) continue; const [d, s] = nearestOn(o, E[0], E[1]); if (d < 34 && (!best || d < best.d)) best = { d, o, s }; }
      if (best) { r.ends[e] = { kind: 'J', o: best.o, s: best.s }; best.o.taps.push({ s: best.s, r, e }); }
    }
    // spawn samples every 40 m (weighted later by distance + city proximity)
    const Z = (G.World && G.World.zones) || [];
    for (const r of ROADS) for (let s = 20; s < r.len - 20; s += 40) { const [x, z] = wAt(r, s); const city = Z.some((q) => (q.kind !== 'park' && q.kind !== 'golf' && q.kind !== 'airport' && q.kind !== 'military') && x > q.x0 - 300 && x < q.x1 + 300 && z > q.z0 - 300 && z < q.z1 + 300); SAMPLES.push({ r, s, x, z, w: city ? 1 : r.type === 'hwy' ? 0.7 : r.type === 'dirt' ? 0.2 : 0.45 }); }
    TR.roads = ROADS;
  }
  const gridExits = {};
  TR.gridExits = gridExits;

  // ======================================================================= segments
  // grid straight (between stop lines) + the manoeuvre at its end decided up-front (blinkers, yielding)
  function straight(v, i, j, d) {
    const [ax, az] = node(i, j), r = [-d[1], d[0]];
    v.seg = { type: 'S', i, j, d, p0: [ax + d[0] * STOP + r[0] * LANE, az + d[1] * STOP + r[1] * LANE], p2: [ax + d[0] * (G.S - STOP) + r[0] * LANE, az + d[1] * (G.S - STOP) + r[1] * LANE], len: G.S - 2 * STOP, s: 0 };
    decide(v);
  }
  function decide(v) {
    const sg = v.seg, ni = sg.i + sg.d[0], nj = sg.j + sg.d[1], d = sg.d;
    const opts = DIRS.filter(([a, b]) => okNode(ni + a, nj + b) && !(a === -d[0] && b === -d[1]));
    const ex = gridExits[ni + ',' + nj];
    let pick = null, exit = null;
    if (ex && ex.length && Math.random() < (opts.length ? 0.35 : 1)) exit = ex[(Math.random() * ex.length) | 0];
    if (exit) pick = exit.arm;
    else if (opts.some((o) => o[0] === d[0] && o[1] === d[1]) && Math.random() < 0.55) pick = d;
    else pick = opts.length ? opts[(Math.random() * opts.length) | 0] : [-d[0], -d[1]];
    sg.nx = pick; sg.exit = exit;
    const cr = d[0] * pick[1] - d[1] * pick[0]; // cross(d, pick): +1 → turning to -right … see below
    // right of d is (-d1, d0); turning right means pick == right
    sg.turn = pick[0] === d[0] && pick[1] === d[1] ? 0 : (pick[0] === -d[1] && pick[1] === d[0]) ? 1 : (pick[0] === -d[0] && pick[1] === -d[1]) ? 2 : -1;
    void cr;
  }
  function curve(v) {
    const sg = v.seg, ni = sg.i + sg.d[0], nj = sg.j + sg.d[1], d = sg.d, pick = sg.nx;
    const [bx, bz] = node(ni, nj), r = [-d[1], d[0]], r2 = [-pick[1], pick[0]], p0 = sg.p2;
    if (sg.exit) { // leave the grid onto an island road
      const ro = sg.exit.r, e = sg.exit.e, dir = e === 0 ? 1 : -1, sAbs = e === 0 ? 14 : ro.len - 14, lane = 0;
      const [x, z, , dx, dz] = wAt(ro, sAbs), l = Math.hypot(dx, dz) || 1, fx = dx * dir / l, fz = dz * dir / l, off = laneOff(ro, lane);
      const p2 = [x - fz * off, z + fx * off], p1 = [bx + r[0] * LANE * 0.5 + d[0] * 2, bz + r[1] * LANE * 0.5 + d[1] * 2];
      v.seg = { type: 'C', p0, p1, p2, len: bez(p0, p1, p2), s: 0, then: () => worldSeg(v, ro, dir, e === 0 ? 14 : 14, lane) };
      return;
    }
    if (sg.turn === 2) { // dead end U-turn at the grid edge
      const p2 = [bx - d[0] * STOP - r[0] * LANE, bz - d[1] * STOP - r[1] * LANE], p1 = [bx + d[0] * 2, bz + d[1] * 2];
      v.seg = { type: 'C', i: ni, j: nj, d: pick, from: d, p0, p1, p2, len: bez(p0, p1, p2), s: 0, then: () => straight(v, ni, nj, pick), legs: [] };
      return;
    }
    const p2 = [bx + pick[0] * STOP + r2[0] * LANE, bz + pick[1] * STOP + r2[1] * LANE];
    const p1 = sg.turn === 0 ? [(p0[0] + p2[0]) / 2, (p0[1] + p2[1]) / 2] : [bx + r[0] * LANE + r2[0] * LANE, bz + r[1] * LANE + r2[1] * LANE];
    v.seg = { type: 'C', i: ni, j: nj, d: pick, from: d, turn: sg.turn, p0, p1, p2, len: bez(p0, p1, p2), s: 0, then: () => straight(v, ni, nj, pick) };
  }
  function worldSeg(v, r, dir, s0, lane) {
    v.seg = { type: 'W', r, dir, len: r.len, s: s0 || 0, lane: lane || 0 }; v.wroad = true; v.serra = false; v.lat = v.lat == null ? 0 : v.lat; v.taps = null; v.wnext = null;
  }
  function segPos(v, sg, ahead) {
    const s = sg.s + (ahead || 0);
    if (sg.type === 'W') {
      const r = sg.r, sAbs = sg.dir > 0 ? s : r.len - s, w = wAt(r, sAbs), fx0 = w[3] * sg.dir, fz0 = w[4] * sg.dir, l = Math.hypot(fx0, fz0) || 1, fx = fx0 / l, fz = fz0 / l;
      const off = laneOff(r, sg.lane) + (ahead ? 0 : (v.lat || 0)), x = w[0] - fz * off, z = w[1] + fx * off;
      return [x, z, Math.atan2(fx, fz), r.terr ? G.terrain(x, z) + 0.12 : w[2] + 0.14];
    }
    const t = G.clamp(s / sg.len, 0, 1);
    if (sg.type === 'S') { const fx = sg.d[0], fz = sg.d[1], off = ahead ? 0 : (v.lat || 0); return [sg.p0[0] + (sg.p2[0] - sg.p0[0]) * t - fz * off, sg.p0[1] + (sg.p2[1] - sg.p0[1]) * t + fx * off, Math.atan2(fx, fz), 0]; }
    const u = 1 - t, x = u * u * sg.p0[0] + 2 * u * t * sg.p1[0] + t * t * sg.p2[0], z = u * u * sg.p0[1] + 2 * u * t * sg.p1[1] + t * t * sg.p2[1];
    const dx = 2 * u * (sg.p1[0] - sg.p0[0]) + 2 * t * (sg.p2[0] - sg.p1[0]), dz = 2 * u * (sg.p1[1] - sg.p0[1]) + 2 * t * (sg.p2[1] - sg.p1[1]);
    return [x, z, Math.atan2(dx, dz), sg.y0 != null ? sg.y0 + (sg.y1 - sg.y0) * t : (G.World ? Math.max(0, G.smoothGround(x, z)) : 0)];
  }
  TR.segPos = (v) => segPos(v, v.seg);

  // ======================================================================= placement (spawn around the player)
  function inGridArea(x, z, m) { return x > G.X0 - m && x < G.XMAX + m && z > G.Z0 - m && z < G.ZMAX + m; }
  function freeSpot(v, x, z, r) { for (const o of G.Veh.list) if (o !== v && o.kind === 'car' && !o.hidden && Math.abs(o.x - x) < r && Math.abs(o.z - z) < r && Math.hypot(o.x - x, o.z - z) < r) return false; return true; }
  function resetCar(v) { v.mode = 'traffic'; v.hidden = false; v.stun = 0; v.spin = 0; v.vx = v.vz = 0; v.lat = 0; v.latT = 0; v.jx = v.jz = 0; v.blocked = 0; v.pass = 0; v.horn = 0; v.stuck = 0; v.ovt = 0; v.air = 0; v.pitch = 0; v.roll = 0; }
  function placeGrid(v, near) {
    const p = P(), fx = Math.sin(G.cam ? G.cam.yaw : 0), fz = Math.cos(G.cam ? G.cam.yaw : 0);
    for (let tries = 0; tries < 40; tries++) {
      const i = (Math.random() * G.NX) | 0, j = (Math.random() * G.NZ) | 0, ds = DIRS.filter(([a, b]) => okNode(i + a, j + b)); if (!ds.length) continue;
      const d = ds[(Math.random() * ds.length) | 0];
      straight(v, i, j, d); v.seg.s = Math.random() * v.seg.len;
      const [x, z, h] = segPos(v, v.seg), dx = x - p.x, dz = z - p.z, dist = Math.hypot(dx, dz);
      if (near ? dist > 260 : (dist < 110 || dist > 330)) continue;
      if (!near && dist < 230 && (dx * fx + dz * fz) / dist > 0.3) continue; // in front of the camera: spawn farther
      if (!near && visible(x, 0, z) && dist < 200) continue;
      if (!freeSpot(v, x, z, 14)) continue;
      resetCar(v); v.x = x; v.z = z; v.h = h; v.y = 0; v.vf = 8 + Math.random() * 4; v.wroad = false; v.serra = false;
      return true;
    }
    v.hidden = true; return false;
  }
  function placeWorld(v, near) {
    buildNet(); if (!SAMPLES.length) return false;
    const p = P(), rMin = near ? 24 : 95, rMax = G.World.nova ? 250 : 340, cand = [];
    for (const q of SAMPLES) { const dx = q.x - p.x, dz = q.z - p.z; if (Math.abs(dx) > rMax || Math.abs(dz) > rMax) continue; const d = Math.hypot(dx, dz); if (d < rMin || d > rMax) continue; if (inGridArea(q.x, q.z, 10)) continue; cand.push(q); }
    for (let tries = 0; tries < 24 && cand.length; tries++) {
      const q = cand[(Math.random() * cand.length) | 0]; if (Math.random() > (G.World.nova ? ({ rod: 1, av: 1, cen: 1, rua: 0.42, beco: 0.12, pon: 0.5 }[q.r.k] || 0.4) : q.w)) continue;
      const dir = Math.random() < 0.5 ? 1 : -1, s0 = dir > 0 ? q.s : q.r.len - q.s, lane = q.r.type === 'hwy' && Math.random() < 0.3 ? 1 : 0;
      worldSeg(v, q.r, dir, s0 + (Math.random() - 0.5) * 30, lane); v.lat = 0;
      const [x, z, h, y] = segPos(v, v.seg), d = Math.hypot(x - p.x, z - p.z);
      if (!near && d < 190 && visible(x, y, z)) continue;
      if (!freeSpot(v, x, z, 18)) continue;
      resetCar(v); v.x = x; v.z = z; v.h = h; v.y = y; v.vf = q.r.type === 'hwy' ? 20 : q.r.type === 'dirt' ? 8 : 13;
      return true;
    }
    return false;
  }
  // decides grid vs island roads by where the player is
  TR.place = (v, near) => {
    const p = P(), inCity = inGridArea(p.x, p.z, 200);
    if (inCity && (!netReady || Math.random() < 0.85 || !inGridArea(p.x, p.z, -150) === false)) { if (placeGrid(v, near)) return true; }
    if (placeWorld(v, near)) return true;
    if (inGridArea(p.x, p.z, 400)) return placeGrid(v, near);
    v.hidden = true; return false;
  };

  // ======================================================================= horns (positional one-shots)
  function honk(v, len) {
    const AC = G.AC; if (!AC || !G.sfxOut) return; const p = P(), d = Math.hypot(v.x - p.x, v.z - p.z); if (d > 70) return;
    const vol = 0.09 * Math.max(0, 1 - d / 70), t = AC.currentTime, f = v.hornF || (v.hornF = 330 + ((v.k * 37) % 9) * 22);
    const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.setValueAtTime(vol, t + len); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.06);
    const fl = AC.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 1500; fl.connect(g); g.connect(G.sfxOut);
    for (const m of [1, 1.26]) { const o = AC.createOscillator(); o.type = 'square'; o.frequency.value = f * m; o.connect(fl); o.start(t); o.stop(t + len + 0.1); }
  }

  // ======================================================================= car-following / conflicts
  // IDM acceleration toward desired speed v0 with an obstacle at gap s moving at vl
  const IA = 1.35, IB = 2.2, IT = 1.5, IS0 = 2.4;
  function idm(v, v0, s, vl) {
    const sp = Math.max(0, v), ss = IS0 + sp * IT + (sp * (sp - vl)) / (2 * Math.sqrt(IA * IB));
    const free = 1 - Math.pow(sp / Math.max(0.1, v0), 4);
    if (s === Infinity) return IA * free;
    return IA * (free - Math.pow(Math.max(ss, 0) / Math.max(0.3, s), 2));
  }
  let CARS = [];
  // nearest obstacle ahead in the car's own frame: returns [gap, speedAlong, obstacle]
  function leader(v, fx, fz, range) {
    let best = Infinity, bv = 0, bo = null; const rx = -fz, rz = fx;
    for (let n = 0; n < CARS.length; n++) {
      const o = CARS[n]; if (o === v) continue;
      const dx = o.x - v.x, dz = o.z - v.z; if (dx > range || dx < -range || dz > range || dz < -range) continue;
      const f = dx * fx + dz * fz; if (f <= 0 || f > range) continue;
      const lat = dx * rx + dz * rz, ofx = Math.sin(o.h), ofz = Math.cos(o.h), c = Math.abs(ofx * fx + ofz * fz), s = Math.sqrt(Math.max(0, 1 - c * c));
      const L = o.sc ? o.sc[2] : 1, ext = (c * HL * L + s * 1.0), wid = (c * 1.0 + s * HL * L);
      if (Math.abs(lat) > 1.05 + wid) continue;
      const gap = f - HL - ext; if (gap < best) { best = gap; bo = o; const ovx = o.mode === 'traffic' ? ofx * o.vf : o.vx || 0, ovz = o.mode === 'traffic' ? ofz * o.vf : o.vz || 0; bv = ovx * fx + ovz * fz; }
    }
    return [best, bv, bo];
  }
  function pedAhead(v, fx, fz, range) {
    const rx = -fz, rz = fx; let best = Infinity;
    for (const p of G.peds) { if (p.hidden || p.mode === 'off' || p.down) continue; const dx = p.x - v.x, dz = p.z - v.z; if (Math.abs(dx) > range || Math.abs(dz) > range) continue; const f = dx * fx + dz * fz; if (f <= 0 || f > range) continue; if (Math.abs(dx * rx + dz * rz) > 1.6) continue; best = Math.min(best, f - HL - 0.6); }
    const pl = G.Player; if (pl && !pl.vehicle) { const dx = pl.x - v.x, dz = pl.z - v.z, f = dx * fx + dz * fz; if (f > 0 && f < range && Math.abs(dx * rx + dz * rz) < 1.7) { best = Math.min(best, f - HL - 0.8); v._plBlock = true; } }
    return best;
  }
  // is a car coming toward this grid intersection from the opposite approach (for left turns)?
  function oncoming(v, sg, movingOnly) {
    const ni = sg.i + sg.d[0], nj = sg.j + sg.d[1];
    for (const o of CARS) {
      if (o === v || o.mode !== 'traffic' || !o.seg) continue; const q = o.seg;
      if (q.type === 'S' && q.d[0] === -sg.d[0] && q.d[1] === -sg.d[1] && q.i + q.d[0] === ni && q.j + q.d[1] === nj && q.len - q.s < 28 && q.turn !== -1 && (o.vf > 1.5 || (!movingOnly && q.len - q.s < 4))) return true;
      if (q.type === 'C' && q.from && q.from[0] === -sg.d[0] && q.from[1] === -sg.d[1] && q.i === ni && q.j === nj && q.turn !== -1 && q.s < q.len * 0.7) return true;
    }
    return false;
  }
  function exitBlocked(v, sg) { // gridlock guard: is the first stretch after the box jammed?
    const ni = sg.i + sg.d[0], nj = sg.j + sg.d[1], pk = sg.nx, [bx, bz] = node(ni, nj), r2 = [-pk[1], pk[0]];
    for (const e of [STOP + 2.5, STOP + 7.5]) { // only cars sitting in that lane (parked cars at the curb don't count)
      const x = bx + pk[0] * e + r2[0] * LANE, z = bz + pk[1] * e + r2[1] * LANE;
      for (const o of CARS) { if (o === v) continue; if (Math.abs(o.x - x) < 2.3 && Math.abs(o.z - z) < 2.3 && Math.abs(o.vf || 0) < 1.5) return true; }
    }
    return false;
  }

  // ======================================================================= step (called by vehicles.js for every traffic car)
  let tNow = 0;
  TR.step = (v, dt, t, recycle) => {
    const sg = v.seg; if (!sg) { TR.place(v, false); return; }
    const p = P(), dPl = Math.hypot(v.x - p.x, v.z - p.z);
    // far cars: lower update rate (positions still advance smoothly in big steps)
    if (dPl > 260) { v._acc = (v._acc || 0) + dt; if (((v.k + frame) & 3) !== 0) { if (recycle) recycleCheck(v, dPl); return; } dt = v._acc; } v._acc = 0;
    v.stun = Math.max(0, (v.stun || 0) - dt);
    const fx = Math.sin(v.h), fz = Math.cos(v.h);
    let v0 = sg.type === 'C' ? (sg.turn === 0 ? 8 : 4.6) : sg.type === 'W' ? (sg.r.type === 'hwy' ? 17 + (v.k % 5) : sg.r.type === 'dirt' ? 6 : sg.r.serra ? 11 : 11.5 + (v.k % 3)) : 7.8 + (v.k % 5) * 0.55; // m/s: 28–36 km/h in town, 60–75 on the highway
    if (v.stun > 0) v0 = 0;
    let acc = idm(v.vf, v0, Infinity, 0);
    let stopGap = Infinity; v._plBlock = false; v.blink = 0;
    // ---- grid: lights, left-turn yield, crosswalks, gridlock
    if (sg.type === 'S') {
      const left = sg.len - sg.s, ni = sg.i + sg.d[0], nj = sg.j + sg.d[1], axisZ = sg.d[1] !== 0;
      if (left < 40 && sg.turn) v.blink = sg.turn === 1 ? 1 : -1;
      if (left < 30 && nodeDeg(ni, nj) > 2) {
        const st = G.lightState(axisZ, t, ni, nj), line = left + 0.4; // stop line ≈ 1.4 m before the zebra
        let stop = st === 'r' || (st === 'y' && line > v.vf * v.vf / 7 + 1.5); v._why = stop ? 'light' : '';
        // a left-turner that waited at the line during the green clears the box on yellow/all-red once oncoming stops
        if (stop && sg.lw && line < 4 && (st === 'y' || G.lightRed(axisZ, t, ni, nj) > 12.6) && !oncoming(v, sg, true)) { stop = false; v._why = ''; }
        if (!stop && sg.turn === -1 && oncoming(v, sg, st !== 'g')) { stop = true; v._why = 'left'; if (line < 4) sg.lw = true; }
        if (!stop && (G.Xwalk.busy(ni, nj, -sg.d[0], -sg.d[1]) || (sg.turn !== 0 && sg.nx && G.Xwalk.busy(ni, nj, sg.nx[0], sg.nx[1])))) { stop = true; v._why = 'xw'; }
        if (!stop && left < 12 && exitBlocked(v, sg)) { stop = true; v._why = 'exit'; }
        if (stop) stopGap = Math.min(stopGap, line - 0.4);
      }
    } else if (sg.type === 'C' && sg.i != null) {
      if (sg.turn) v.blink = sg.turn === 1 ? 1 : -1;
      if (sg.turn && sg.d && sg.s < sg.len * 0.55 && G.Xwalk.busy(sg.i, sg.j, sg.d[0], sg.d[1])) stopGap = Math.min(stopGap, sg.len * 0.55 - sg.s - 0.5);
    } else if (sg.type === 'W') worldLogic(v, sg, (g) => { stopGap = Math.min(stopGap, g); });
    if (stopGap < Infinity) acc = Math.min(acc, idm(v.vf, v0, Math.max(0.05, stopGap), 0));
    // ---- cars ahead (any mode: traffic, player, police, wrecks) + pedestrians + player on foot
    const range = 14 + v.vf * 2.2;
    const [gap, vl, lo] = leader(v, fx, fz, range); v._lo = lo ? lo.k + ':' + lo.mode + ':' + gap.toFixed(1) : '';
    if (gap < Infinity) acc = Math.min(acc, idm(v.vf, v0, Math.max(0.05, gap), vl));
    const pg = pedAhead(v, fx, fz, 10 + v.vf * 1.2);
    if (pg < Infinity) acc = Math.min(acc, idm(v.vf, v0, Math.max(0.05, pg), 0));
    // ---- the player: head-on → swerve to the curb + brake; blocking → honk, then go around
    const pv = p.vehicle;
    let latT = 0;
    if (pv && pv.kind === 'car') {
      const dx = pv.x - v.x, dz = pv.z - v.z, f = dx * fx + dz * fz, lat = dx * -fz + dz * fx, close = v.vf - ((pv.vx || 0) * fx + (pv.vz || 0) * fz);
      if (f > 0 && f < 34 && Math.abs(lat) < 3.2 && close > 11) { latT = lat > 0.4 ? -1.6 : 1.9; acc = Math.min(acc, -7); v.swerve = 1.2; }
    }
    if (v.swerve > 0) { v.swerve -= dt; if (!latT) latT = v.latT; }
    const blockedByStatic = (lo && lo.mode !== 'traffic' && Math.hypot((lo.vx || 0), (lo.vz || 0)) < 0.6 && gap < 9) || (v._plBlock && pg < 8);
    if (blockedByStatic && v.vf < 0.6 && stopGap === Infinity) v.blocked += dt; else if (!v.pass) v.blocked = Math.max(0, v.blocked - dt * 2);
    if ((lo && lo.mode === 'player' && gap < 8 && v.vf < 0.5) || (v._plBlock && pg < 6 && v.vf < 0.5)) { v.horn -= dt; if (v.horn < 0) { honk(v, 0.25 + Math.random() * 0.5); if (Math.random() < 0.4) setTimeout(() => honk(v, 0.18), 340); v.horn = 1.6 + Math.random() * 2.5; } } else v.horn = Math.min(v.horn, 0.8);
    // go around a stalled obstacle through the opposite lane when it is clear
    if (v.blocked > 2.5 && !v.pass && (sg.type === 'S' || sg.type === 'W')) { const side = sg.type === 'W' && sg.r.type === 'hwy' && sg.lane === 0 ? -3.1 : -(sg.type === 'W' ? 2 * laneOff(sg.r, sg.lane) : 2 * LANE); if (laneClear(v, fx, fz, side)) { v.pass = side; v.passT = 0; } }
    if (v.pass) { latT = v.pass; v.passT += dt; const [g2, , o2] = leader(v, fx, fz, 30); void g2; if ((v.passT > 2 && !blockedNear(v, fx, fz)) || v.passT > 12) { v.pass = 0; v.blocked = 0; } if (o2 && o2.mode === 'traffic' && Math.abs(G.angD(o2.h, v.h)) > 2.5) { v.pass = 0; } acc = Math.max(acc, v.passT > 0.6 ? 0.8 : 0.2); if (sg.type === 'S' && sg.len - sg.s < 14) v.pass = 0; }
    // ---- deadlock guard: stuck behind something that never moves → creep through
    // only a true cycle (A waits for B … waits for A) counts; a queue behind a red light never creeps
    v._lead = lo && lo.mode === 'traffic' && gap < 4 ? lo : null; v._hold = stopGap < Infinity || pg < Infinity;
    let cyc = false; if (v._lead && v.vf < 0.2 && !v._hold) { let q = v._lead; for (let n = 0; n < 14 && q; n++) { if (q === v) { cyc = true; break; } if (q._hold) break; q = q._lead; } }
    if (cyc) { v.stuck += dt; if (v.stuck > 4) acc = 1.2; } else v.stuck = Math.max(0, v.stuck - dt);
    // ---- integrate
    acc = G.clamp(acc, -8, 1.8); v.brk = acc < -0.6 || v.vf < 0.3;
    v.vf = Math.max(0, v.vf + acc * dt); if (v.stuck > 4 && v.vf < 1.2) v.vf = 1.2;
    sg.s += v.vf * dt;
    v.latT = latT; v.lat = (v.lat || 0) + G.clamp(latT - (v.lat || 0), -dt * 1.6, dt * 1.6);
    if (sg.s >= sg.len) advance(v);
    // ---- pose
    const ox = v.x, oz = v.z, [x, z, h, y] = segPos(v, v.seg);
    if (v.jumpFix) { v.jx = ox - x; v.jz = oz - z; v.jumpFix = false; if (Math.hypot(v.jx, v.jz) > 6) v.jx = v.jz = 0; }
    v.jx = (v.jx || 0) * Math.exp(-dt * 4); v.jz = (v.jz || 0) * Math.exp(-dt * 4);
    const nx = x + v.jx, nz = z + v.jz;
    const hTarget = h + G.clamp((v.lat - (v._latPrev ?? v.lat)) / Math.max(dt, 1e-3) / Math.max(4, v.vf) * -1, -0.35, 0.35); v._latPrev = v.lat;
    v.steer = G.clamp(G.angD(v.h, hTarget) * 3, -0.5, 0.5);
    v.h = v.h + G.angD(v.h, hTarget) * Math.min(1, dt * 10);
    v.x = nx; v.z = nz;
    const ty = v.seg.type === 'S' ? 0 : y; v.y = v.y == null || Math.abs(v.y - ty) > 3 ? ty : v.y + (ty - v.y) * Math.min(1, dt * 8);
    if (v.seg.type === 'W') { const q = segPos(v, v.seg, 3); v.pitch = (v.pitch || 0) + (-Math.atan2(q[3] - ty, 3) - (v.pitch || 0)) * Math.min(1, dt * 5); } else v.pitch = (v.pitch || 0) * 0.9;
    v.roll = (v.roll || 0) * 0.9 + G.clamp(-v.steer * v.vf * 0.004, -0.05, 0.05) * 0.1;
    if (recycle) recycleCheck(v, dPl);
  };
  function laneClear(v, fx, fz, side) {
    const rx = -fz, rz = fx;
    for (const o of CARS) { if (o === v) continue; const dx = o.x - v.x, dz = o.z - v.z; if (Math.abs(dx) > 70 || Math.abs(dz) > 70) continue; const f = dx * fx + dz * fz, lat = dx * rx + dz * rz; if (Math.abs(lat - side) < 2.4 && f > -8 && f < (o.vf > 2 ? 60 : 25)) return false; }
    return true;
  }
  function blockedNear(v, fx, fz) { // is the obstacle we are passing still beside / ahead of us?
    const rx = -fz, rz = fx;
    for (const o of CARS) { if (o === v || (o.mode === 'traffic' && o.vf > 2)) continue; const dx = o.x - v.x, dz = o.z - v.z; if (Math.abs(dx) > 20 || Math.abs(dz) > 20) continue; const f = dx * fx + dz * fz, lat = dx * rx + dz * rz; if (f > -6 && f < 12 && Math.abs(lat - (v.lat || 0) + (v.pass || 0)) < 2.6 && Math.abs(lat) < 6) return true; }
    const pl = G.Player; if (pl && !pl.vehicle) { const dx = pl.x - v.x, dz = pl.z - v.z, f = dx * fx + dz * fz; if (f > -4 && f < 10 && Math.abs(dx * rx + dz * rz) < 5) return true; }
    return false;
  }
  function recycleCheck(v, d) {
    const nv = G.World.nova, far = nv ? 235 : v.wroad ? 430 : 360;
    if (d > far && (d > (nv ? 330 : 650) || !visible(v.x, v.y || 0, v.z))) { TR.place(v, false); v.jx = v.jz = 0; }
  }
  // end of a segment → next one
  function advance(v) {
    const sg = v.seg, over = sg.s - sg.len;
    if (sg.type === 'S') { curve(v); v.seg.s = over; }
    else if (sg.type === 'C') { sg.then(); v.seg.s += over; }
    else if (sg.type === 'W') worldEnd(v, sg, over);
  }

  // ======================================================================= island roads logic
  function worldLogic(v, sg, stopAt) {
    const r = sg.r, left = sg.len - sg.s;
    // end of road: decide what comes next once
    if (left < 60 && !v.wnext) {
      const e = sg.dir > 0 ? 1 : 0, end = r.ends[e];
      if (end && end.kind === 'J') { const dirB = Math.random() < 0.5 ? 1 : -1; v.wnext = { kind: 'J', o: end.o, s: end.s, dir: dirB }; }
      else if (end && end.kind === 'G') v.wnext = { kind: 'G', end };
      else v.wnext = { kind: 'U' };
    }
    if (v.wnext && v.wnext.kind === 'J' && left < 40) { // yield to the road we join
      const n = v.wnext; v.blink = n.dir > 0 ? 1 : -1;
      if (left < 30 && majorBusy(v, n.o, n.s)) stopAt(left - 6);
    }
    if (v.wnext && v.wnext.kind === 'U' && left < 30) { stopAt(left - 2); }
    // turning off into a side road at a tap (junction in the middle of this road)
    if (r.taps.length && !v.wnext) {
      const sAbs = sg.dir > 0 ? sg.s : r.len - sg.s;
      for (const tp of r.taps) {
        const ahead = (tp.s - sAbs) * sg.dir;
        if (ahead > 8 && ahead < 40 && v.tapSeen !== tp) { v.tapSeen = tp; v.tapGo = Math.random() < 0.3 ? tp : null; }
        if (v.tapGo === tp) { v.blink = 1; if (ahead < 9 && ahead > 0) { turnOff(v, tp); return; } }
      }
    }
    // highway overtaking: leave the slow lane behind slower traffic, come back when clear
    if (r.type === 'hwy') {
      const fx = Math.sin(v.h), fz = Math.cos(v.h);
      if (sg.lane === 0 && v.vf > 8) { const [g, vl] = leader(v, fx, fz, 40); if (g < 32 && vl < v.vf - 1 && laneClearW(v, fx, fz, -3.1, 45)) { switchLane(v, sg, 1); } }
      else if (sg.lane === 1 && Math.random() < 0.02) { if (laneClearW(v, fx, fz, 3.1, 30)) switchLane(v, sg, 0); }
    }
  }
  function switchLane(v, sg, lane) { const d = laneOff(sg.r, sg.lane) - laneOff(sg.r, lane); sg.lane = lane; v.lat = (v.lat || 0) + d; v.blink = lane ? -1 : 1; }
  function laneClearW(v, fx, fz, side, ahead) {
    const rx = -fz, rz = fx;
    for (const o of CARS) { if (o === v) continue; const dx = o.x - v.x, dz = o.z - v.z; if (Math.abs(dx) > 60 || Math.abs(dz) > 60) continue; const f = dx * fx + dz * fz, lat = dx * rx + dz * rz; if (Math.abs(lat - side) < 1.8 && f > -18 && f < ahead) return false; }
    return true;
  }
  function majorBusy(v, o, sB) {
    for (const c of CARS) {
      if (c === v || !c.seg || c.seg.type !== 'W' || c.seg.r !== o) continue;
      const sAbs = c.seg.dir > 0 ? c.seg.s : o.len - c.seg.s, rel = (sB - sAbs) * c.seg.dir; // >0: approaching the junction
      if (rel > -8 && rel < 14 + c.vf * 3) return true;
    }
    return false;
  }
  function bezTo(v, p2, y1, then) {
    const p0 = [v.x - (v.jx || 0), v.z - (v.jz || 0)], fx = Math.sin(v.h), fz = Math.cos(v.h), d = Math.hypot(p2[0] - p0[0], p2[1] - p0[1]);
    const p1 = [p0[0] + fx * d * 0.5, p0[1] + fz * d * 0.5];
    v.seg = { type: 'C', p0, p1, p2, len: bez(p0, p1, p2), s: 0, then, y0: v.y || 0, y1 };
  }
  function turnOff(v, tp) {
    const A = tp.r, dir = tp.e === 0 ? 1 : -1, s0 = 16, sAbs = dir > 0 ? s0 : A.len - s0;
    const [x, z, y, dx, dz] = wAt(A, sAbs), l = Math.hypot(dx, dz) || 1, fx = dx * dir / l, fz = dz * dir / l, off = laneOff(A, 0);
    v.tapGo = null; v.wnext = null; v.lat = 0;
    bezTo(v, [x - fz * off, z + fx * off], A.terr ? G.terrain(x, z) + 0.12 : y + 0.14, () => worldSeg(v, A, dir, s0, 0));
  }
  function worldEnd(v, sg, over) {
    const n = v.wnext || { kind: 'U' }; v.wnext = null; v.lat = 0;
    if (n.kind === 'J') {
      const o = n.o, s0 = n.dir > 0 ? n.s + 14 : n.s - 14; if (s0 < 5 || s0 > o.len - 5) { n.kind = 'U'; }
      else {
        const [x, z, y, dx, dz] = wAt(o, s0), l = Math.hypot(dx, dz) || 1, fx = dx * n.dir / l, fz = dz * n.dir / l, off = laneOff(o, 0);
        bezTo(v, [x - fz * off, z + fx * off], o.terr ? G.terrain(x, z) + 0.12 : y + 0.14, () => worldSeg(v, o, n.dir, n.dir > 0 ? s0 : o.len - s0, 0));
        return;
      }
    }
    if (n.kind === 'G') { // drive into the Solmar grid
      const { i, j, arm } = n.end, d = [-arm[0], -arm[1]];
      const ds = DIRS.filter(([a, b]) => okNode(i + a, j + b) && !(a === arm[0] && b === arm[1]));
      const pick = ds.find((q) => q[0] === d[0] && q[1] === d[1]) && Math.random() < 0.6 ? d : ds[(Math.random() * ds.length) | 0];
      if (pick) {
        const [bx, bz] = node(i, j), r2 = [-pick[1], pick[0]], p2 = [bx + pick[0] * STOP + r2[0] * LANE, bz + pick[1] * STOP + r2[1] * LANE];
        bezTo(v, p2, 0, () => straight(v, i, j, pick)); v.seg.i = i; v.seg.j = j; v.seg.d = pick; v.seg.turn = 0;
        return;
      }
    }
    // dead end: U-turn (an arc into the other lane)
    const r = sg.r, dir = -sg.dir, s0 = Math.max(0, over), sAbs = dir > 0 ? s0 + 4 : r.len - s0 - 4;
    const [x, z, y, dx, dz] = wAt(r, sAbs), l = Math.hypot(dx, dz) || 1, fx = dx * dir / l, fz = dz * dir / l, off = laneOff(r, 0);
    const p2 = [x - fz * off, z + fx * off], p0 = [v.x, v.z], hf = [Math.sin(v.h), Math.cos(v.h)], wdt = Math.hypot(p2[0] - p0[0], p2[1] - p0[1]);
    const p1 = [(p0[0] + p2[0]) / 2 + hf[0] * (wdt * 0.9 + 3), (p0[1] + p2[1]) / 2 + hf[1] * (wdt * 0.9 + 3)];
    v.seg = { type: 'C', p0, p1, p2, len: bez(p0, p1, p2), s: 0, y0: v.y || 0, y1: r.terr ? G.terrain(x, z) + 0.12 : y + 0.14, then: () => worldSeg(v, r, dir, 4, 0) };
  }
  TR.worldSeg = worldSeg;
  TR.wAt = (r, s) => wAt(r, s); TR.roadW = (r) => (r.src && r.src.w) || (r.serra ? 9 : r.type === 'hwy' ? 14 : r.type === 'dirt' ? 6 : 10);

  // ======================================================================= brake lights + blinkers (1 draw call)
  let IBL = null; const BMAX = 160;
  function buildCarLamps() {
    const parts = [], aPart = [];
    const quad = (x, y, z, w, h, back, part) => { const g = new T.PlaneGeometry(w, h); if (back) g.rotateY(Math.PI); g.translate(x, y, z); parts.push(g); for (let i = 0; i < g.attributes.position.count; i++) aPart.push(part); };
    quad(0.54, 0.81, -2.425, 0.28, 0.1, true, 0); quad(-0.54, 0.81, -2.425, 0.28, 0.1, true, 0); // brake + 3rd brake light
    quad(-0.71, 0.58, 2.39, 0.1, 0.09, false, 1); quad(-0.735, 0.81, -2.385, 0.1, 0.1, true, 1); // right side (local −x)
    quad(0.71, 0.58, 2.39, 0.1, 0.09, false, 2); quad(0.735, 0.81, -2.385, 0.1, 0.1, true, 2);    // left side (local +x)
    const geo = G.merge(parts); geo.setAttribute('aPart', new T.Float32BufferAttribute(aPart, 1));
    const mask = new T.InstancedBufferAttribute(new Float32Array(BMAX * 3), 3); mask.setUsage(T.DynamicDrawUsage); geo.setAttribute('aMask', mask);
    const mat = new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aPart; attribute vec3 aMask; varying vec3 vLC;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float on = aPart < 0.5 ? aMask.x : aPart < 1.5 ? aMask.y : aMask.z;
          transformed *= step(0.5, on);
          vLC = aPart < 0.5 ? vec3(3.2, 0.12, 0.08) : vec3(3.0, 1.35, 0.1);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLC;').replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( vLC, opacity );');
    };
    IBL = new T.InstancedMesh(geo, mat, BMAX); IBL.frustumCulled = false; IBL.count = 0; IBL.instanceMatrix.setUsage(T.DynamicDrawUsage);
    G.scene.add(IBL); (G.noReflect = G.noReflect || []).push(IBL);
  }
  const _M = new T.Matrix4(), _Q = new T.Quaternion(), _E = new T.Euler(), _V = new T.Vector3(), _S = new T.Vector3();
  function updateCarLamps(t) {
    if (!IBL) return; const p = P(); let n = 0; const mask = IBL.geometry.attributes.aMask, blinkOn = (t * 1.6) % 1 < 0.55;
    for (const v of G.Veh.list) {
      if (v.kind !== 'car' || v.hidden || n >= BMAX) continue;
      const dx = v.x - p.x, dz = v.z - p.z; if (dx * dx + dz * dz > 160 * 160) continue;
      let brk = 0, bl = 0;
      if (v.mode === 'traffic') { brk = v.brk ? 1 : 0; bl = blinkOn ? v.blink || 0 : 0; if (v.pass && blinkOn) bl = -1; }
      else if (v.mode === 'player') { const inp = G.inp; brk = inp && (inp.thr < -0.05 && v.vf > 0.3 || inp.hb) ? 1 : 0; }
      else if (v.mode === 'police' || v.mode === 'npc') brk = (v.vf || 0) < 0.3 ? 0 : 0;
      if (!brk && !bl && !v.hazard) continue;
      if (v.hazard && blinkOn) { mask.setXYZ(n, brk, 1, 1); } else mask.setXYZ(n, brk, bl > 0 ? 1 : 0, bl < 0 ? 1 : 0);
      _E.set(v.pitch || 0, v.h, v.roll || 0, 'YXZ'); _Q.setFromEuler(_E); _M.compose(_V.set(v.x, v.y, v.z), _Q, v.lb ? _S.set(v.sc[0] * v.lb[0], v.sc[1] * v.lb[1], v.sc[2] * v.lb[2]) : _S.set(v.sc[0], v.sc[1], v.sc[2])); IBL.setMatrixAt(n, _M); n++;
    }
    IBL.count = n; IBL.instanceMatrix.needsUpdate = true; mask.needsUpdate = true;
  }

  // ======================================================================= traffic signals (poles + GPU-driven lamps)
  const SIG = { poles: [], pm: null, lm: null };
  function buildSignals() {
    const parts = [], col = (g, c) => G.colorize(g, c);
    const box = (w, h, d, x, y, z, c) => { const g = new T.BoxGeometry(w, h, d); g.translate(x, y, z); parts.push(col(g, c)); };
    const cyl = (r0, r1, h, x, y, z, c, rz) => { const g = new T.CylinderGeometry(r0, r1, h, 6); if (rz) g.rotateZ(Math.PI / 2); g.translate(x, y, z); parts.push(col(g, c)); };
    // local frame: +z faces the approaching cars, +x points away from the road (arm goes to −x)
    cyl(0.1, 0.13, 6.0, 0, 3.0, 0, '#3b3f44'); cyl(0.06, 0.07, 5.0, -2.5, 5.85, 0, '#3b3f44', true);
    box(0.44, 1.2, 0.32, -4.8, 5.45, 0, '#16181a'); box(0.62, 1.4, 0.04, -4.8, 5.45, -0.17, '#f2c230'); // main head + yellow backplate
    for (let k = 0; k < 3; k++) box(0.3, 0.05, 0.16, -4.8, 5.45 + 0.35 - k * 0.35 + 0.15, 0.22, '#0d0d0d'); // visors
    box(0.36, 1.02, 0.26, 0, 3.25, 0.25, '#16181a'); // repeater at eye level
    box(0.26, 0.66, 0.34, -0.27, 2.55, 0, '#16181a'); box(0.34, 0.66, 0.26, 0, 2.55, -0.27, '#16181a'); // pedestrian heads
    box(0.5, 0.36, 0.08, 0.18, 1.15, 0.12, '#d9d9d9'); // push-button box (botoeira)
    const geo = G.merge(parts);
    // lamp atlas: 0 = round lamp, 1 = standing man, 2 = walking man (white mask on a black lens)
    const c = G.cv(192, 64), g = c.getContext('2d');
    g.fillStyle = '#000'; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(32 + k * 64, 32, 30, 0, TAU); g.fill(); }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 32, 24, 0, TAU); g.fill();
    const man = (ox, walk) => { g.beginPath(); g.arc(ox + 32, 13, 5, 0, TAU); g.fill(); g.lineCap = 'round'; g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); g.moveTo(ox + 32, 21); g.lineTo(ox + 32, 38); g.stroke(); g.lineWidth = 5; g.beginPath();
      if (walk) { g.moveTo(ox + 32, 38); g.lineTo(ox + 23, 54); g.moveTo(ox + 32, 38); g.lineTo(ox + 41, 53); g.moveTo(ox + 32, 24); g.lineTo(ox + 22, 33); g.moveTo(ox + 32, 24); g.lineTo(ox + 41, 32); }
      else { g.moveTo(ox + 29, 38); g.lineTo(ox + 29, 55); g.moveTo(ox + 35, 38); g.lineTo(ox + 35, 55); g.moveTo(ox + 27, 23); g.lineTo(ox + 25, 38); g.moveTo(ox + 37, 23); g.lineTo(ox + 39, 38); }
      g.stroke(); };
    man(64, false); man(128, true);
    const tex = new T.CanvasTexture(c); tex.encoding = T.sRGBEncoding;
    const lg = new T.PlaneGeometry(0.27, 0.27);
    const lmat = new T.MeshBasicMaterial({ map: tex, alphaTest: 0.5, toneMapped: false });
    SIG.uT = { value: 0 };
    lmat.onBeforeCompile = (sh) => {
      sh.uniforms.uT = SIG.uT;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSig; uniform float uT; varying vec3 vCol;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>
          vUv = vec2((vUv.x + aSig.w) / 3.0, vUv.y);
          float p = mod(uT + 1000.0 - aSig.z, 26.0);
          float g, y, r, rem;
          if (aSig.x > 0.5) { g = step(p, 10.0); y = step(10.0, p) * step(p, 12.5); r = step(12.5, p); rem = 26.0 - p; }
          else { g = step(13.0, p) * step(p, 23.0); y = step(23.0, p) * step(p, 25.5); r = 1.0 - g - y; rem = p >= 25.5 ? 39.0 - p : 13.0 - p; }
          float pedGo = r * step(5.0, rem), blink = step(0.5, fract(uT * 1.1));
          float k = aSig.y, on; vec3 c;
          if (k < 0.5) { on = r; c = vec3(3.0, 0.12, 0.06); }
          else if (k < 1.5) { on = y; c = vec3(3.0, 1.5, 0.05); }
          else if (k < 2.5) { on = g; c = vec3(0.15, 3.0, 1.1); }
          else if (k < 3.5) { on = (1.0 - pedGo) * ((r > 0.5) ? blink : 1.0); c = vec3(2.8, 0.35, 0.12); }
          else { on = pedGo; c = vec3(0.3, 2.8, 1.2); }
          vCol = mix(c * 0.055 + vec3(0.012), c, on);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCol;')
        .replace('#include <map_fragment>', 'vec4 tx = texture2D(map, vUv); diffuseColor.rgb = mix(vec3(0.015), vCol, tx.r); diffuseColor.a = tx.a;');
    };
    // pole list: every approach arm of every grid node gets a pole on its near-right corner
    for (let i = 0; i < G.NX; i++) for (let j = 0; j < G.NZ; j++) {
      const deg = DIRS.filter(([a, b]) => okNode(i + a, j + b)).length; if (deg < 3) continue;
      const [nx, nz] = node(i, j);
      for (const d of DIRS) {
        if (!okNode(i - d[0], j - d[1])) continue; // no road arriving from that side
        const r = [-d[1], d[0]], cx = nx + (-d[0] + r[0]) * 9.25, cz = nz + (-d[1] + r[1]) * 9.25;
        SIG.poles.push({ x: cx, z: cz, ry: Math.atan2(-d[0], -d[1]), axZ: d[1] !== 0 ? 1 : 0, off: lOff(i, j) });
        G.addCol(cx - 0.16, cx + 0.16, cz - 0.16, cz + 0.16, 6, false);
      }
    }
    const NP = SIG.poles.length;
    SIG.pm = new T.InstancedMesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.5 }), NP); SIG.pm.castShadow = true; SIG.pm.count = 0; SIG.pm.frustumCulled = false;
    const NL = NP * 10, sig = new T.InstancedBufferAttribute(new Float32Array(NL * 4), 4); lg.setAttribute('aSig', sig);
    SIG.lm = new T.InstancedMesh(lg, lmat, NL); SIG.lm.count = 0; SIG.lm.frustumCulled = false;
    G.scene.add(SIG.pm, SIG.lm); G.noReflect.push(SIG.pm, SIG.lm);
    // hide the old decorative city.js signals (same corners, replaced by these)
    const L = G.trafficLights; if (L && L.mesh) { L.mesh.visible = false; G.scene.traverse((o) => { if (o.isInstancedMesh && o !== L.mesh && o.count === L.n) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox; if (bb.max.y > 5 && bb.max.y < 5.4 && bb.max.x < 0.4) o.visible = false; } }); }
    SIG.last = null;
  }
  // lamps in pole-local coordinates: [x, y, z, facing(0 +z, 1 −x, 2 −z), kind, axis(0 = pole's own approach axis, 1 = cross axis), cell]
  const LAMPS = [[-4.8, 5.8, 0.17, 0, 0, 0, 0], [-4.8, 5.45, 0.17, 0, 1, 0, 0], [-4.8, 5.1, 0.17, 0, 2, 0, 0],
    [0, 3.57, 0.39, 0, 0, 0, 0], [0, 3.25, 0.39, 0, 1, 0, 0], [0, 2.93, 0.39, 0, 2, 0, 0],
    [-0.41, 2.71, 0, 1, 3, 0, 1], [-0.41, 2.39, 0, 1, 4, 0, 2], [0, 2.71, -0.41, 2, 3, 1, 1], [0, 2.39, -0.41, 2, 4, 1, 2]];
  function refreshSignals(cx, cz) {
    if (!SIG.pm) return; const R2 = 480 * 480; let n = 0, m = 0; const sig = SIG.lm.geometry.attributes.aSig;
    for (const p of SIG.poles) {
      const dx = p.x - cx, dz = p.z - cz; if (dx * dx + dz * dz > R2) continue;
      _M.makeRotationY(p.ry).setPosition(p.x, G.CURB, p.z); SIG.pm.setMatrixAt(n++, _M);
      const c = Math.cos(p.ry), s = Math.sin(p.ry);
      for (const L of LAMPS) {
        const wx = p.x + L[0] * c + L[2] * s, wz = p.z - L[0] * s + L[2] * c, ry = p.ry + (L[3] === 1 ? -Math.PI / 2 : L[3] === 2 ? Math.PI : 0);
        _Q.setFromAxisAngle(_V.set(0, 1, 0), ry); _M.compose(_V.set(wx, G.CURB + L[1], wz), _Q, _S.set(1, 1, 1)); SIG.lm.setMatrixAt(m, _M);
        sig.setXYZW(m, L[5] ? 1 - p.axZ : p.axZ, L[4], p.off, L[6]); m++;
      }
    }
    SIG.pm.count = n; SIG.lm.count = m; SIG.pm.instanceMatrix.needsUpdate = SIG.lm.instanceMatrix.needsUpdate = true; sig.needsUpdate = true;
  }

  // ======================================================================= module
  let frame = 0, sigT = 9;
  G.register({
    name: 'traffic2', label: 'Sincronizando os semáforos…',
    async init() {
      buildNet(); buildSignals(); buildCarLamps();
      // cars already placed by vehicles.js before this module existed → re-place them with the new logic
      if (G.Veh) for (const v of G.Veh.list) if (v.kind === 'car' && v.mode === 'traffic' && (!v.seg || v.seg.type === 'R' || !v.seg.then && v.seg.type === 'C' || v.seg.type === 'W' && !v.seg.r.cum)) TR.place(v, true);
      if (G.Veh) for (const v of G.Veh.list) if (v.kind === 'car' && v.mode === 'traffic' && v.seg && v.seg.type === 'S' && v.seg.turn === undefined) decide(v);
    },
    update(dt, t) {
      frame++; tNow = t; SIG.uT.value = t;
      const cam = G.camera; if (cam) { pmat.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(pmat); }
      // the active car list for this frame (vehicles.js steps cars right after this module… or before; both fine)
      CARS = G.Veh ? G.Veh.list.filter((o) => (o.kind === 'car' || o.solid) && !o.hidden) : []; // [Veículos] motos, buses, trucks + trailers are obstacles too
      sigT += dt; if (sigT > 1) { sigT = 0; const p = P(); refreshSignals(p.vehicle ? p.vehicle.x : p.x, p.vehicle ? p.vehicle.z : p.z); }
      updateCarLamps(t);
    },
  });
  TR.debug = () => { const L = G.Veh.list.filter((v) => v.mode === 'traffic' && !v.hidden); const by = {}; for (const v of L) by[v.seg.type] = (by[v.seg.type] || 0) + 1; return { n: L.length, by, stopped: L.filter((v) => v.vf < 0.3).length }; };
})();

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
  function cum(r) { r.cum = [0]; for (let i = 1; i < r.P.length; i++) r.cum.push(r.cum[i - 1] + Math.hypot(r.P[i][0] - r.P[i - 1][0], r.P[i][1] - r.P[i - 1][1])); r.len = r.cum[r.cum.length - 1];
    r.tx = []; const n = r.P.length; for (let i = 0; i < n; i++) { const a = r.P[Math.max(0, i - 1)], b = r.P[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; r.tx.push([(b[0] - a[0]) / l, (b[1] - a[1]) / l]); } } // smooth tangents: the lane has no steps at the bends
  function wAt(r, sAbs) {
    const c = r.cum; let lo = 0, hi = c.length - 1; sAbs = sAbs < 0 ? 0 : sAbs > c[hi] ? c[hi] : sAbs;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= sAbs) lo = m; else hi = m; }
    const t = (sAbs - c[lo]) / Math.max(1e-6, c[hi] - c[lo]), a = r.P[lo], b = r.P[hi], u = r.tx[lo], q = r.tx[hi], l = c[hi] - c[lo];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, r.g[lo] + (r.g[hi] - r.g[lo]) * t, (u[0] + (q[0] - u[0]) * t) * l, (u[1] + (q[1] - u[1]) * t) * l];
  }
  function nearestOn(r, x, z) { // → [dist, sAbs]
    let bd = 1e9, bs = 0;
    for (let i = 1; i < r.P.length; i++) { const a = r.P[i - 1], b = r.P[i], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, t = G.clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1), px = a[0] + dx * t, pz = a[1] + dz * t, d = Math.hypot(x - px, z - pz); if (d < bd) { bd = d; bs = r.cum[i - 1] + Math.sqrt(l2) * t; } }
    return [bd, bs];
  }
  const roadW = (r) => (r.src && r.src.w) || (r.serra ? 9 : r.type === 'hwy' ? 14 : r.type === 'dirt' ? 6 : 10);
  const laneOff = (r, lane) => r.type === 'hwy' ? (lane ? 1.88 : Math.min(5.0, roadW(r) / 2 - 1.35)) : r.type === 'dirt' ? 1.4 : r.serra ? 3 : 2.6;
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
    buildNodes();
    // spawn samples every 40 m (weighted later by distance + city proximity)
    const Z = (G.World && G.World.zones) || [];
    for (const r of ROADS) for (let s = 20; s < r.len - 20; s += 40) { const [x, z] = wAt(r, s); const city = Z.some((q) => (q.kind !== 'park' && q.kind !== 'golf' && q.kind !== 'airport' && q.kind !== 'military') && x > q.x0 - 300 && x < q.x1 + 300 && z > q.z0 - 300 && z < q.z1 + 300); SAMPLES.push({ r, s, x, z, w: city ? 1 : r.type === 'hwy' ? 0.7 : r.type === 'dirt' ? 0.2 : 0.45 }); }
    TR.roads = ROADS;
  }
  const gridExits = {};

  // ======================================================================= junctions (no lights: right of way + reservation)
  // every road end on another road and every crossing becomes a node; r.nodes = where each road meets it.
  // Din/Dout = distance along the road from the node to where its lane is clear of the other streets' asphalt.
  let NODES = [];
  const RANK = { rod: 4, av: 3, pon: 3, cen: 2, rua: 1, beco: 0 };
  function buildNodes() {
    const pts = [], bb = ROADS.map((r) => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const [x, z] of r.P) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, z); d = Math.max(d, z); } return [a, b, c, d]; });
    ROADS.forEach((r) => { r.nodes = []; r.rank = RANK[r.src && r.src.k] ?? (r.type === 'hwy' ? 3 : 1); });
    ROADS.forEach((r, a) => { for (let e = 0; e < 2; e++) { const q = r.ends[e]; if (q && q.kind === 'J') { const w = wAt(q.o, q.s); pts.push({ x: w[0], z: w[1], on: [[r, e ? r.len : 0], [q.o, q.s]] }); } }
      for (let b = a + 1; b < ROADS.length; b++) { const o = ROADS[b], A = bb[a], B = bb[b]; if (A[0] > B[1] || A[1] < B[0] || A[2] > B[3] || A[3] < B[2]) continue;
        for (let i = 1; i < r.P.length; i++) { const p = r.P[i - 1], q = r.P[i]; if (Math.max(p[0], q[0]) < B[0] || Math.min(p[0], q[0]) > B[1] || Math.max(p[1], q[1]) < B[2] || Math.min(p[1], q[1]) > B[3]) continue;
          for (let j = 1; j < o.P.length; j++) { const u = o.P[j - 1], w = o.P[j], d = (q[0] - p[0]) * (w[1] - u[1]) - (q[1] - p[1]) * (w[0] - u[0]); if (Math.abs(d) < 1e-6) continue;
            const t = ((u[0] - p[0]) * (w[1] - u[1]) - (u[1] - p[1]) * (w[0] - u[0])) / d, k = ((u[0] - p[0]) * (q[1] - p[1]) - (u[1] - p[1]) * (q[0] - p[0])) / d; if (t < 0 || t > 1 || k < 0 || k > 1) continue;
            if (Math.abs(r.g[i - 1] + (r.g[i] - r.g[i - 1]) * t - o.g[j - 1] - (o.g[j] - o.g[j - 1]) * k) > 3) continue; // one passes over the other
            pts.push({ x: p[0] + (q[0] - p[0]) * t, z: p[1] + (q[1] - p[1]) * t, on: [[r, r.cum[i - 1] + (r.cum[i] - r.cum[i - 1]) * t], [o, o.cum[j - 1] + (o.cum[j] - o.cum[j - 1]) * k]] }); } } } });
    NODES = [];
    for (const p of pts) { // cluster
      let n = NODES.find((q) => q.pts.some((u) => Math.hypot(u.x - p.x, u.z - p.z) < 24)); if (!n) NODES.push((n = { pts: [], legs: [], claims: [], wait: new Map(), trk: [] })); n.pts.push(p);
    }
    for (const n of NODES) {
      n.x = n.pts.reduce((a, p) => a + p.x, 0) / n.pts.length; n.z = n.pts.reduce((a, p) => a + p.z, 0) / n.pts.length;
      const by = new Map(); for (const p of n.pts) for (const [r, s] of p.on) { let L = by.get(r); if (!L) by.set(r, (L = [])); let g = L.find((q) => Math.abs(q.a - s) < 60); if (!g) L.push((g = { a: s, l: [] })); g.l.push(s); }
      const E = []; for (const [r, L] of by) for (const g of L) { if (r.len < 26 && by.size > 2) continue; E.push({ n, r, s: g.l.reduce((a, b) => a + b, 0) / g.l.length }); }
      for (const e of E) for (const sd of [-1, 1]) { // walk outwards until the whole cross-section is off the other streets
        const hw = roadW(e.r) / 2, room = sd > 0 ? e.r.len - e.s : e.s; let D = 3;
        for (let d = 3; d <= 58 && d <= room; d += 1) { const w = wAt(e.r, e.s + sd * d), l = Math.hypot(w[3], w[4]) || 1, ux = -w[4] / l, uz = w[3] / l; let hit = false;
          for (const o of E) { if (o === e || hit) continue; for (const k of [-hw, 0, hw]) if (nearLocal(o.r, o.s, w[0] + ux * k, w[1] + uz * k) < roadW(o.r) / 2 + 0.2) { hit = true; break; } } if (hit) D = d + 1; }
        const maj = E.reduce((m, o) => (o !== e && o.r.type === 'hwy' ? Math.max(m, roadW(o.r)) : m), 0);
        if (sd > 0) { e.Dp = D; e.Lp = Math.max(D, maj && e.s < 8 ? maj / 2 + 4.9 : 0); e.hp = room > D + 8; } else { e.Dm = D; e.Lm = Math.max(D, maj && e.r.len - e.s < 8 ? maj / 2 + 4.9 : 0); e.hm = room > D + 8; } // L = stop line (before the zebra of a side street)
      }
      n.legs = E; for (const e of E) e.r.nodes.push(e);
      // stop lines far enough back that nobody's turn sweeps over the waiting car
      const mv = []; for (const e of E) for (const d of [1, -1]) { if (d > 0 ? e.s < 6 : e.r.len - e.s < 6) continue; for (const o of E) for (const d2 of [1, -1]) if ((d2 > 0 ? o.hp : o.hm) && !(o === e && d2 === -d)) mv.push(movement(e, d, laneOff(e.r, 0), { e: o, dir: d2 })); }
      const two = (r) => r.type === 'hwy' && roadW(r) > 12.9;
      for (const e of E) for (const d of [1, -1]) { const room = d > 0 ? e.s : e.r.len - e.s; if (room < 6) continue; const k = d > 0 ? 'Lm' : 'Lp', L0 = e[k];
        let bL = L0, bC = -1; for (let L = L0; L <= L0 + 16 && L < room - 6; L += 1) { const t = (d > 0 ? e.s : e.r.len - e.s) - L - HL - 0.5, c = []; for (const ln of two(e.r) ? [0, 1] : [0]) for (const q of [-1.5, 0, 1.6]) c.push(laneAt(e.r, t + q, d, laneOff(e.r, ln)));
          let cl = 99; for (const m of mv) { if (m.e === e && m.dir === d) continue; for (let i = 0; i < m.pts.length; i += 2) for (const q of c) { const dx = m.pts[i] - q.x, dz = m.pts[i + 1] - q.z, dd = dx * dx + dz * dz; if (dd < cl) cl = dd; } }
          if (cl > bC + 0.2) { bC = cl; bL = L; } if (cl > 5.3) break; }
        e[k] = bL; e[k + 'c'] = bC; }
    }
    for (const r of ROADS) r.nodes.sort((a, b) => a.s - b.s);
    TR.nodes = NODES;
  }
  function nearLocal(r, s, x, z) { let bd = 1e9; for (let i = 1; i < r.P.length; i++) { if (r.cum[i] < s - 85) continue; if (r.cum[i - 1] > s + 85) break; const a = r.P[i - 1], b = r.P[i], dx = b[0] - a[0], dz = b[1] - a[1], t = G.clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); if (d < bd) bd = d; } return bd; }
  const nextNode = (r, sAbs, dir) => { const L = r.nodes; if (dir > 0) { for (let i = 0; i < L.length; i++) if (L[i].s > sAbs + 0.5) return L[i]; } else for (let i = L.length - 1; i >= 0; i--) if (L[i].s < sAbs - 0.5) return L[i]; return null; };
  const wrap = (a) => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };
  const laneAt = (r, s, dir, off) => { const w = wAt(r, dir > 0 ? s : r.len - s), l = Math.hypot(w[3], w[4]) || 1, fx = w[3] * dir / l, fz = w[4] * dir / l; return { x: w[0] - fz * off, z: w[1] + fx * off, y: r.terr ? G.terrain(w[0], w[1]) + 0.12 : w[2] + 0.14, fx, fz }; };
  // movement through node entry e coming along (r, dir) in a lane at offset off; ex = exit leg {e, dir}
  function movement(e, dir, off, ex, lane) {
    const r = e.r, tC = dir > 0 ? e.s : r.len - e.s, Din = dir > 0 ? e.Dm : e.Dp, Lin = dir > 0 ? e.Lm : e.Lp, o = ex.e, d2 = ex.dir, t2 = d2 > 0 ? o.s : o.r.len - o.s, Dout = d2 > 0 ? o.Dp : o.Dm;
    const m = { n: e.n, e, dir, ex, thru: o === e && d2 === dir, line: tC - Lin - HL - 0.5, sIn: tC - Din + 0.5, turn: 0, ok: false, t0: 0 };
    if (m.thru) { m.L = Din + Dout + HL + 0.5; m.pts = []; for (let d = 0; d <= Din + Dout + 1; d += 1.5) { const q = laneAt(r, m.sIn + d, dir, off); m.pts.push(q.x, q.z); } return m; }
    const lane2 = 0, off2 = laneOff(o.r, lane2); m.sOut = t2 + Dout + 2;
    const a = laneAt(r, m.sIn, dir, off), b = laneAt(o.r, m.sOut, d2, off2), dx = b.x - a.x, dz = b.z - a.z, dist = Math.hypot(dx, dz) || 1, cr = a.fx * b.fz - a.fz * b.fx, ang = wrap(Math.atan2(b.fx, b.fz) - Math.atan2(a.fx, a.fz));
    m.turn = Math.abs(ang) < 0.5 ? 0 : ang > 0 ? -1 : 1; // -1 left, 1 right
    let p1 = [a.x + a.fx * dist * 0.5, a.z + a.fz * dist * 0.5];
    if (Math.abs(cr) > 0.35) { const u = (dx * b.fz - dz * b.fx) / cr, w = (a.fx * dz - a.fz * dx) / cr; if (u > 1 && u < dist * 1.6 && w > 1 && w < dist * 1.6) p1 = [a.x + a.fx * u, a.z + a.fz * u]; }
    const p0 = [a.x, a.z], p2 = [b.x, b.z]; m.C = { p0, p1, p2, len: bez(p0, p1, p2), y0: a.y, y1: b.y }; m.L = m.C.len; m.lane2 = lane2; m.pts = [];
    const N = Math.max(4, Math.ceil(m.L / 1.5)); for (let i = 0; i <= N; i++) { const t = i / N, u = 1 - t; m.pts.push(u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]); }
    return m;
  }
  function planNode(v, sg, e) { // picks the way out once, so blinkers / yielding know it
    const h0 = laneAt(sg.r, Math.max(0, (sg.dir > 0 ? e.s - e.Dm : e.r.len - e.s - e.Dp)), sg.dir, 0), hi = Math.atan2(h0.fx, h0.fz), opt = []; let W = 0;
    for (const o of e.n.legs) for (const d of [1, -1]) {
      if (d > 0 ? !o.hp : !o.hm) continue; if (o === e && d === -sg.dir) continue;
      const own = o === e; if (!own && sg.lane && (sg.dir > 0 ? e.hp : e.hm)) continue; // the inner lane goes straight on
      const q = laneAt(o.r, (d > 0 ? o.s + o.Dp : o.r.len - o.s + o.Dm), d, 0), a = Math.abs(wrap(Math.atan2(q.fx, q.fz) - hi)), w = own ? 3.2 : a < 0.5 ? 2 : a < 2.2 ? 0.75 * (1 + o.r.rank * 0.2) : 0.02;
      opt.push([o, d, w]); W += w;
    }
    if (!opt.length) return null; let k = Math.random() * W, pick = opt[0]; for (const o of opt) { k -= o[2]; if (k <= 0) { pick = o; break; } }
    return movement(e, sg.dir, laneOff(sg.r, sg.lane), { e: pick[0], dir: pick[1] }, sg.lane);
  }
  // metres already driven inside the junction (<0 = not in yet)
  const prog = (v, m) => { const q = v.seg; if (!q) return 1e9; if (q.type === 'C') return m.thru ? -1 : q.mv === m ? q.s : 1e9; return q.s - m.sIn; };
  function conflict(a, b, pa, pb) { // do the two paths still touch? (pa / pb = progress along each)
    if (a.e === b.e && a.dir === b.dir && (a.off === b.off || a.off === 3.6 || b.off === 3.6)) return false; // same approach: car-following does it
    const A = a.pts, B = b.pts, sa = a.L / (A.length / 2 - 1), sb = b.L / (B.length / 2 - 1), i0 = Math.max(0, Math.floor((pa - 3.4) / sa)), j0 = Math.max(0, Math.floor((pb - 3.4) / sb));
    for (let i = i0; i * 2 < A.length; i++) for (let j = j0; j * 2 < B.length; j++) { const dx = A[i * 2] - B[j * 2], dz = A[i * 2 + 1] - B[j * 2 + 1]; if (dx * dx + dz * dz < 6.0) return true; }
    return false;
  }
  function exitFree(v, m) { // room for the whole car after the junction, counting who is already going there
    let need = 5.6; for (const c of m.n.claims) if (c !== v && c.mv && c.mv.ex.e === m.ex.e && c.mv.ex.dir === m.ex.dir && prog(c, c.mv) < c.mv.L) need += 6.6;
    const o = m.ex.e, d = m.ex.dir, t = (d > 0 ? o.s + o.Dp : o.r.len - o.s + o.Dm), off = laneOff(o.r, m.thru ? v.seg.lane : 0);
    for (let k = 1; k < need + 2; k += 3.5) { const q = laneAt(o.r, t + k, d, off); for (const c of CARS) { if (c === v || Math.abs(c.vf || 0) > 2) continue; const dx = c.x - q.x, dz = c.z - q.z; if (dx * dx + dz * dz < 4.4 && (c.mode === 'traffic' || c.mode === 'player')) return false; } }
    return true;
  }
  const score = (v, m, now) => m.e.r.rank * 3.5 - (m.thru ? 0 : m.turn < 0 ? 3 : 1.5) + (m.t0 ? (now - m.t0) * 1.3 : 0) + (v.k % 16) * 0.01;
  function ask(v, m, dist) { // may v enter the junction now?
    const n = m.n, now = tNow; n.claims = n.claims.filter((c) => c.mv && c.mv.ok && c.mv.n === n && c.mode === 'traffic' && !c.hidden);
    if (v.vf < 0.4 && dist < 5 && !m.t0) m.t0 = now;
    let w = n.wait.get(v); if (!w) n.wait.set(v, (w = {})); w.m = m; w.at = now; w.sc = score(v, m, now); w.go = w.free = false;
    if (!exitFree(v, m)) { v._why = 'saida'; return false; }
    w.free = true;
    const velho = m.t0 && now - m.t0 > 14; // waited long enough: whoever holds the junction but is standing still no longer counts (what is really in the way is checked below)
    for (const c of n.claims) if (c !== v && !(velho && (c.vf || 0) < 0.25) && conflict(m, c.mv, -1, prog(c, c.mv))) { v._why = 'ocupado'; v._by = c; return false; }
    for (const c of CARS) { if (c === v || c.vf > 0.5 || c.mode !== 'traffic' || c.mv && c.mv.ok && c.mv.n === n || Math.abs(c.x - n.x) > 45 || Math.abs(c.z - n.z) > 45) continue; const A = m.pts; for (let i = 0; i < A.length; i += 4) { let dx = A[i] - c.x, dz = A[i + 1] - c.z; if (dx * dx + dz * dz > 20) continue; const u = Math.sin(c.h), w = Math.cos(c.h), f = G.clamp(dx * u + dz * w, -1.5, 1.5); dx -= u * f; dz -= w * f; if (dx * dx + dz * dz < 3.6) { v._why = 'carro no caminho'; v._by = c; return false; } } }
    for (const k of n.trk) if (!(velho && (k.o.vf || 0) < 0.25) && conflict(m, k.m, -1, k.p)) { v._why = 'caminhao'; return false; }
    for (const e of EMG) if (Math.abs(e.x - n.x) < 45 && Math.abs(e.z - n.z) < 45 && Math.abs(e.vf || 0) > 2) { v._why = 'sirene'; return false; }
    w.go = true;
    for (const [c, q] of n.wait) { if (c === v) continue; if (now - q.at > 0.5 || c.mv !== q.m || q.m.ok) { n.wait.delete(c); continue; } if ((q.go || q.free && q.m.t0 && now - q.m.t0 > 6) && q.sc > w.sc && conflict(m, q.m, -1, -1)) { v._why = 'vez'; return false; } }
    n.wait.delete(v); n.claims.push(v); m.ok = true; v._why = ''; return true;
  }
  let EMG = [], TRUCKS = [];
  function truckClaims(dt) { // highway trucks (vfleet.js) do not negotiate: cars give way to them
    for (const n of trkN) n.trk.length = 0; trkN.length = 0;
    for (const o of TRUCKS) { const hs = o.hs, r = ROADS.find((q) => q.src === hs.r); if (!r) continue; truckBrake(o, r, dt); const ab = hs.dir > 0 ? hs.s : r.len - hs.s;
      for (const e of r.nodes) { const d = (e.s - ab) * hs.dir; if (d > 12 + o.vf * 3.5 || d < -34) continue; const key = hs.dir > 0 ? 'tp' : 'tm'; if (hs.dir > 0 ? !e.hp : !e.hm) continue; const m = e[key] || (e[key] = movement(e, hs.dir, 3.6, { e, dir: hs.dir })); m.off = 3.6; const p = hs.s - m.sIn - (o.trailer ? 11 : 1); if (p > m.L) continue; e.n.trk.push({ m, p, o }); trkN.push(e.n); } }
  }
  const trkN = [];
  // …and they brake in time for what stands in front of them (their own look-ahead is shorter than their braking distance)
  function truckBrake(o, r, dt) {
    const hs = o.hs, R = 8 + o.vf * o.vf / 9 + o.vf; let gap = Infinity; if (hs.r.k === 'av') o.vf = Math.min(o.vf, Math.max(13.5, o.vf - 3 * dt));
    for (const c of CARS) { if (c === o || c === o.trailer || Math.abs(c.x - o.x) > R + 6 || Math.abs(c.z - o.z) > R + 6 || Math.abs((c.y || 0) - o.y) > 3) continue; const dx = c.x - o.x, dz = c.z - o.z; if (dx * Math.sin(o.h) + dz * Math.cos(o.h) < 1) continue; dims(c); const L = DL, W = DW;
      for (let d = o.hl; d < R + 3; d += 3) { const q = laneAt(r, Math.min(hs.len, hs.s + d), hs.dir, 3.6), a = Math.sin(c.h), b = Math.cos(c.h), ex = q.x - c.x, ez = q.z - c.z; if (Math.abs(ex * a + ez * b) < L + 1.35 && Math.abs(ex * b - ez * a) < W + 1.35) { const cv = Math.max(0, (a * q.fx + b * q.fz) * spd(c)); gap = Math.min(gap, Math.max(0, d - o.hl - 2.5) + cv * cv / 8); break; } } }
    if (gap < Infinity) { const m = Math.sqrt(9 * gap); if (o.vf > m) o.vf = Math.max(m, o.vf - 9 * dt); if (gap < 0.3) o.vf = 0; }
  }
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
    v.seg = { type: 'W', r, dir, len: r.len, s: s0 || 0, lane: lane || 0 }; v.wroad = true; v.serra = false; v.lat = v.lat == null ? 0 : v.lat; v.mv = null; v.wnext = null;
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
    const cl = Math.hypot(dx, dz) || 1, lo = ahead || !sg.mv ? 0 : (v.lat || 0);
    return [x - dz / cl * lo, z + dx / cl * lo, Math.atan2(dx, dz), sg.y0 != null ? sg.y0 + (sg.y1 - sg.y0) * t : (G.World ? Math.max(0, G.smoothGround(x, z)) : 0)];
  }
  TR.segPos = (v) => segPos(v, v.seg);

  // ======================================================================= placement (spawn around the player)
  function inGridArea(x, z, m) { return x > G.X0 - m && x < G.XMAX + m && z > G.Z0 - m && z < G.ZMAX + m; }
  function freeSpot(v, x, z, r) { for (const o of G.Veh.list) if (o !== v && o.kind === 'car' && !o.hidden && Math.abs(o.x - x) < r && Math.abs(o.z - z) < r && Math.hypot(o.x - x, o.z - z) < r) return false; return true; }
  function resetCar(v) { v.mode = 'traffic'; v.hidden = false; v.stun = 0; v.spin = 0; v.vx = v.vz = 0; v.lat = 0; v.latT = 0; v.jx = v.jz = 0; v.blocked = 0; v.pass = 0; v.horn = 0; v.stuck = 0; v.ovt = 0; v.air = 0; v.pitch = 0; v.roll = 0; v.mv = null; v.knot = 0; v.rev = 0; v.give = 0; v.obsT = v.obW = v.pedT = v.emgT = 0; v._latPrev = 0; }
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
      if (q.r.nodes.some((e) => Math.abs(e.s - q.s) < 24 + (e.s > q.s ? e.Lm : e.Lp))) continue; // never appear inside / at the mouth of a junction
      resetCar(v); v.x = x; v.z = z; v.h = h; v.y = y; v.vf = q.r.type === 'hwy' ? (q.r.rank === 4 ? 14 : 10) : q.r.type === 'dirt' ? 8 : 13;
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
  // half length / half width of anything on the road
  function dims(o) { if (o.hl) { DL = o.hl; DW = o.hw || 0.95; } else { const I = G.Veh.info && o.kind === 'car' ? G.Veh.info(o) : null; DL = I ? I.hl : HL; DW = I ? I.hw : 0.95; } }
  let DL = 0, DW = 0;
  // the car's own path ahead (lane centre → junction curve → next street), sampled every ~3 m
  const PX = new Float64Array(40), PZ = new Float64Array(40), PD = new Float64Array(40); let PN = 0;
  const push = (x, z) => { if (PN >= 40) return; if (PN) { const d = Math.hypot(x - PX[PN - 1], z - PZ[PN - 1]); if (d < 0.05) return; PD[PN] = PD[PN - 1] + d; } else PD[0] = 0; PX[PN] = x; PZ[PN++] = z; };
  function pushW(r, dir, s, end, off, range) { for (; ;) { const w = wAt(r, dir > 0 ? s : r.len - s), l = Math.hypot(w[3], w[4]) || 1; push(w[0] - (w[4] * dir / l) * off, w[1] + (w[3] * dir / l) * off); if (s >= end || PD[PN - 1] > range || PN >= 40) return; s = Math.min(end, s + 3); } }
  function pushC(C, s, range) { const n = Math.max(1, Math.ceil((C.len - s) / 2)); for (let i = 0; i <= n; i++) { const t = Math.min(1, (s + (C.len - s) * i / n) / C.len), u = 1 - t; push(u * u * C.p0[0] + 2 * u * t * C.p1[0] + t * t * C.p2[0], u * u * C.p0[1] + 2 * u * t * C.p1[1] + t * t * C.p2[1]); if (PN && PD[PN - 1] > range) return; } }
  function buildPath(v, range) {
    const sg = v.seg, m = v.mv; PN = 0;
    if (sg.type === 'W') { const turn = m && !m.thru; pushW(sg.r, sg.dir, sg.s, turn ? Math.max(sg.s, m.sIn) : sg.len, laneOff(sg.r, sg.lane), range); if (turn && PD[PN - 1] < range) { pushC(m.C, 0, range); if (PD[PN - 1] < range) pushW(m.ex.e.r, m.ex.dir, m.sOut, m.ex.e.r.len, laneOff(m.ex.e.r, 0), range); } }
    else if (sg.type === 'C') { pushC(sg, Math.min(sg.s, sg.len), range); if (sg.mv && PD[PN - 1] < range) pushW(sg.mv.ex.e.r, sg.mv.ex.dir, sg.mv.sOut, sg.mv.ex.e.r.len, laneOff(sg.mv.ex.e.r, 0), range); }
    else { push(v.x, v.z); push(v.x + Math.sin(v.h) * range, v.z + Math.cos(v.h) * range); }
    if (PN < 2) push(v.x + Math.sin(v.h) * 3, v.z + Math.cos(v.h) * 3);
  }
  // nearest point of the path → HA = metres ahead, HB = signed side (+ right)
  let HA = 0, HB = 0, HI = 0;
  function onPath(x, z) { let bd = 1e9; HA = -1; for (let i = 1; i < PN; i++) { const ax = PX[i - 1], az = PZ[i - 1], dx = PX[i] - ax, dz = PZ[i] - az, L = PD[i] - PD[i - 1]; let t = ((x - ax) * dx + (z - az) * dz) / (L * L); if (i === 1 && t < 0 || i === PN - 1 && t > 1) { if (i === 1) continue; } t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = x - ax - dx * t, ez = z - az - dz * t, d = ex * ex + ez * ez; if (d < bd) { bd = d; HA = PD[i - 1] + L * t; HB = (-ex * dz + ez * dx) / L; HI = i; if (Math.abs(HB) < Math.sqrt(d) - 0.3) HB = Math.sign(HB || 1) * Math.sqrt(d); } } return HA >= 0; }
  function coast(v, sg, dt) {
    const s0 = sg.s, l0 = v.lat || 0, lr = Math.min(1.7, v.vf * 0.4) * dt; if (v.vf < 0.02) return; sg.s += v.vf * dt; v.lat = l0 + G.clamp((v.latT || 0) - l0, -lr, lr); v.jx *= Math.exp(-dt * 4); v.jz *= Math.exp(-dt * 4);
    const [x, z, h, y] = segPos(v, sg), nx = x + v.jx, nz = z + v.jz, nh = v.h + G.angD(v.h, h) * Math.min(1, dt * 10);
    if (v._nb && v._nb.length) { dims(v); const l = DL, w = DW; for (const o of v._nb) if (hitsBox(nx, nz, nh, l, w, o)) { sg.s = s0; v.lat = l0; return; } }
    v._latPrev = v.lat; v.x = nx; v.z = nz; v.h = nh; v.y += (y - v.y) * Math.min(1, dt * 8);
  }
  const spd = (o) => (o.mode === 'traffic' ? Math.abs(o.vf || 0) : Math.hypot(o.vx || 0, o.vz || 0) || Math.abs(o.vf || 0) * (o.mode === 'drive' ? 1 : 0));
  const NEAR = [], NONE = [];
  // who is on my path? result in LG (gap), LV (its speed along the path), LO (who); OB = first still thing worth driving around
  let LG = Infinity, LV = 0, LO = null, OBA = 0, OBR = 0, OBL = 0, OBO = null, HON = false;
  function look(v, range, lat, plan) {
    LG = Infinity; LV = 0; LO = null; OBO = null; OBA = Infinity; NEAR.length = 0; HON = false; const fx = Math.sin(v.h), fz = Math.cos(v.h); let built = false; dims(v); const ml = DL, mw = DW, sr = Math.min(0.37, 1.55 / Math.max(3, v.vf));
    for (let n = 0; n < CARS.length; n++) {
      const o = CARS[n]; if (o === v) continue; const dx = o.x - v.x, dz = o.z - v.z, R = range + (o.hl || 2.4); if (dx > R || dx < -R || dz > R || dz < -R || Math.abs((o.y || 0) - (v.y || 0)) > 2.6 + range * 0.1) continue;
      if (dx * dx + dz * dz < 144) NEAR.push(o); if (dx * fx + dz * fz < -(o.hl || 1)) { if (v.seg.type !== 'C') continue; }
      if (!built) { built = true; buildPath(v, range); }
      dims(o); const hl = DL, hw = DW, ofx = Math.sin(o.h), ofz = Math.cos(o.h), k = hl > 4 ? 2 : 1, e = hl - hw * 0.8, still = (o.mode !== 'traffic' || o.stun > 2) && spd(o) < 0.6; let a = Infinity, r0 = 1e9, r1 = -1e9, hit = false, ii = 1;
      for (let c = -k; c <= k; c++) { const cx = o.x + ofx * e * c / k, cz = o.z + ofz * e * c / k; if (!onPath(cx, cz) || HA > range || HA < ml * 0.75 || Math.abs(HB) > 8) continue; r0 = Math.min(r0, HB - hw); r1 = Math.max(r1, HB + hw); const mx = Math.max(0, HA - ml - hw) * sr, la = lat + G.clamp(plan - lat, -mx, mx); if (Math.abs(HB - la) < mw + hw + 0.14) { hit = true; if (HA < a) { a = HA; ii = HI; } } else if (still && Math.abs(HB) < mw + hw + 0.14 && HA < a) { a = HA; ii = HI; } }
      if (a === Infinity) continue; const gap = a - ml - hw * 0.8;
      if (still && gap < OBA) { OBA = gap; OBR = r1; OBL = r0; OBO = o; }
      if (hit && gap < LG) { LG = gap; LO = o; const L = PD[ii] - PD[ii - 1] || 1, tx = (PX[ii] - PX[ii - 1]) / L, tz = (PZ[ii] - PZ[ii - 1]) / L, tr = o.mode === 'traffic' || o.mode === 'drive'; LV = tr ? (ofx * tx + ofz * tz) * o.vf : (o.vx || 0) * tx + (o.vz || 0) * tz; HON = ofx * tx + ofz * tz < -0.5; }
    }
    return built;
  }
  // people on the path → gap to the nearest one
  let PO = null;
  function pedAhead(v, built, range, lat) {
    let best = Infinity; PO = null; const fx = Math.sin(v.h), fz = Math.cos(v.h);
    const test = (p, me) => { const dx = p.x - v.x, dz = p.z - v.z; if (dx > range || dx < -range || dz > range || dz < -range) return; const f = dx * fx + dz * fz; if (f < 0.5) return; if (p.y != null && Math.abs(p.y - v.y) > 2.5) return; if (!built) { if (v.seg.type === 'W' && !v.mv && Math.abs(dx * fz - dz * fx) > 6) return; built = true; buildPath(v, range); }
      if (!onPath(p.x, p.z) || HA < 1.5 || HA > range || Math.abs(HB - lat) > 1.45) return; const g = HA - HL - 0.7; if (me) v._plBlock = true; if (g < best) { best = g; PO = p; OBS[0] = HB; } };
    for (const p of G.peds) { if (p.hidden || p.mode === 'off' || p.down) continue; test(p, false); }
    const pl = G.Player; if (pl && !pl.vehicle) test(pl, true);
    return best;
  }
  const OBS = [0];
  // oriented boxes (a small skin is allowed)
  function hitsBox(x, z, h, l, w, o) {
    dims(o); const L2 = DL - 0.04, W2 = DW - 0.04; l -= 0.04; w -= 0.04; const dx = o.x - x, dz = o.z - z, q = l + w + L2 + W2; if (dx > q || dx < -q || dz > q || dz < -q) return false;
    const s = Math.sin(h), c = Math.cos(h), os = Math.sin(o.h), oc = Math.cos(o.h), C = Math.abs(s * os + c * oc), S = Math.abs(s * oc - c * os);
    return Math.abs(dx * s + dz * c) < l + L2 * C + W2 * S && Math.abs(dx * c - dz * s) < w + L2 * S + W2 * C && Math.abs(dx * os + dz * oc) < L2 + l * C + w * S && Math.abs(dx * oc - dz * os) < W2 + l * S + w * C;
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
    if (v.vf < 0.02 && dPl > 12 && !v.rev && sg.type === 'W') { v._z = (v._z || 0) + dt; if ((v.k + frame) & 3) { if (recycle) recycleCheck(v, dPl); return; } dt = Math.min(v._z, 0.2); } v._z = 0; // standing still: looks around 1 frame in 4
    // half of the frames only roll on at the same speed (the driver decides on the other half)
    if (sg.type === 'W' && dPl > 30 && ((v.k + frame) & 1) && !v.rev && !v.swerve && v.jumpFix !== true && sg.s < sg.len - 9 && !(v.mv && !v.mv.thru && sg.s > v.mv.sIn - 1.2)) { coast(v, sg, dt); if (recycle) recycleCheck(v, dPl); return; }
    const fx = Math.sin(v.h), fz = Math.cos(v.h);
    let v0 = sg.type === 'C' ? (sg.turn === 0 ? 8 : 4.6) : sg.type === 'W' ? (sg.r.type === 'hwy' ? (sg.r.rank === 4 || !sg.r.src || !sg.r.src.k ? 17 : 12.5) + (v.k % 5) * (sg.r.rank === 4 ? 1 : 0.6) : sg.r.type === 'dirt' ? 6 : sg.r.serra ? 11 : 11.5 + (v.k % 3)) : 7.8 + (v.k % 5) * 0.55; // m/s: 28–36 km/h in town, 60–75 on the highway
    if (v.stun > 0 || v.give > 0) v0 = 0; if (v.give > 0) v.give -= dt;
    let stopGap = Infinity; v._plBlock = false; v.blink = 0; v._why = '';
    if (sg.type === 'W') { const vm = worldLogic(v, sg, (g) => { stopGap = Math.min(stopGap, g + 1.9); }); if (vm < v0) v0 = vm; }
    // ---- siren behind me or coming at me: to the kerb and stop (never inside a junction)
    let emg = null; if (EMG.length && sg.type === 'W' && !(v.mv && v.mv.ok && sg.s > v.mv.line)) for (const e of EMG) { const dx = e.x - v.x, dz = e.z - v.z; if (Math.abs(dx) > 55 || Math.abs(dz) > 55) continue; const f = dx * fx + dz * fz, l = dx * -fz + dz * fx, al = Math.sin(e.h) * fx + Math.cos(e.h) * fz; if (Math.abs(l) < 9 && (al > 0.4 ? f < 4 && f > -50 : al < -0.4 ? f > -6 && f < 50 : Math.hypot(dx, dz) < 16)) { emg = e; break; } }
    if (emg && !(v.emgT > 25)) { v.emgT = (v.emgT || 0) + dt; } else if (emg) emg = null; else v.emgT = Math.max(0, (v.emgT || 0) - dt * 2);
    const kerb = sg.type === 'W' ? roadW(sg.r) / 2 - 1.02 - laneOff(sg.r, sg.lane) : 0.4;
    if (emg) { v.blink = 1; v._why = 'sirene'; v0 = (v.lat || 0) > kerb - 0.25 ? 0 : Math.min(v0, 4.5); }
    let acc = idm(v.vf, Math.max(0.1, v0), Infinity, 0); if (v0 === 0) acc = -4;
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
    }
    if (stopGap < Infinity) acc = Math.min(acc, idm(v.vf, v0, Math.max(0.05, stopGap), 0));
    // ---- cars ahead along my own path (any mode: traffic, player, police, wrecks) + pedestrians + player on foot
    const range = 13 + v.vf * 2.1, lat0 = v.lat || 0;
    let latT = emg ? kerb : 0; const plan = v.pass || 0;
    const built = look(v, range, lat0, emg ? kerb : plan), gap = LG, vl = LV, lo = LO, NB = v._nb = NEAR.length ? NEAR.slice() : NONE; v._lo = lo ? lo.k + ':' + lo.mode + ':' + gap.toFixed(1) : '';
    const pg = pedAhead(v, built, 9 + v.vf * 1.3, lat0);
    // ---- something still in the way (parked car, wreck, the player's car, someone standing): drive around it
    let obA = OBA, obL = OBL, obR = OBR, ob = OBO; if (ob && (ob.mode === 'player' && !(v.obsT > 2.5))) { if (gap < 12) v.obsT = (v.obsT || 0) + dt; ob = null; } else if (!ob) v.obsT = Math.max(0, (v.obsT || 0) - dt);
    let waitOb = false;
    if (pg < 9 && v.vf < 0.6) { v.pedT = (v.pedT || 0) + dt; if (v.pedT > 4 && pg < obA) { ob = PO; obA = pg; obL = OBS[0] - 0.45; obR = OBS[0] + 0.45; } } else if (pg === Infinity) v.pedT = 0;
    const onR = sg.type === 'W' ? sg : sg.mv ? { r: sg.mv.ex.e.r, dir: sg.mv.ex.dir, lane: 0, s: 0 } : null; if (v.pass) v.passD -= v.vf * dt;
    if (!emg && onR && ob && obA < 26) {
      const own = laneOff(onR.r, onR.lane), L1 = obL - 1.2, R1 = obR + 1.2; let go = 0;
      if (R1 < kerb + 0.15 && R1 > 0) go = R1; else if (L1 < 0) { if (own + L1 > 1.0) go = L1; else if (own + L1 > -own - 0.6 && (Math.abs(v.pass || 0) > 0.05 || oppClear(v, onR, L1))) go = L1; }
      if (go) { v.pass = v.pass && v.passO === ob && v.pass * go > 0 && Math.abs(v.pass) > Math.abs(go) ? v.pass : go; v.passO = ob; v.passD = obA + 5 + 2 * HL; } else if (!v.pass) { waitOb = true; stopGap = Math.min(stopGap, obA - Math.max(2.6, Math.abs(L1) * 2.8 - 1.4)); } // wait with room to steer out
    }
    if (v.pass) { if (!onR || v.passD < 0) v.pass = 0; else latT = v.pass; }
    if (stopGap < Infinity) acc = Math.min(acc, idm(v.vf, v0, Math.max(0.05, stopGap), 0));
    if (gap < Infinity) acc = Math.min(acc, idm(v.vf, v0, Math.max(0.05, gap), Math.max(vl, HON ? -4 : 0)));
    if (pg < Infinity) acc = Math.min(acc, idm(v.vf, v0, Math.max(0.05, pg), 0));
    if (Math.abs(latT - lat0) > 0.4 && v0 > 4) acc = Math.min(acc, idm(v.vf, 5.5, Infinity, 0));
    // ---- the player head-on → swerve to the curb + brake; blocking → honk
    const pv = p.vehicle;
    if (pv && pv.kind === 'car') {
      const dx = pv.x - v.x, dz = pv.z - v.z, f = dx * fx + dz * fz, lat = dx * -fz + dz * fx, close = v.vf - ((pv.vx || 0) * fx + (pv.vz || 0) * fz);
      if (f > 0 && f < 34 && Math.abs(lat) < 3.2 && close > 11) { latT = Math.min(1.9, kerb + 0.4); acc = Math.min(acc, -7); v.swerve = 1.2; }
    }
    if (v.swerve > 0) { v.swerve -= dt; if (!latT) latT = v.latT; }
    if ((lo && lo.mode === 'player' && gap < 8 && v.vf < 0.5) || (v._plBlock && pg < 6 && v.vf < 0.5)) { v.horn -= dt; if (v.horn < 0) { honk(v, 0.25 + Math.random() * 0.5); if (Math.random() < 0.4) setTimeout(() => honk(v, 0.18), 340); v.horn = 1.6 + Math.random() * 2.5; } } else v.horn = Math.min(v.horn, 0.8);
    // ---- knot: standing still without a right reason → one backs off a few metres, the other goes
    if (waitOb && v.vf < 0.3) v.obW = (v.obW || 0) + dt; else if (!waitOb) v.obW = 0;
    v._hold = (stopGap < 12 && !(v.obW > 9)) || (pg < 6 && !(v.pedT > 15)) || !!emg || v.stun > 0 || v.give > 0; v._lead = lo && gap < 5 ? lo : null; v._lead2 = lo && lo.mode === 'traffic' && !HON && gap > 7 && gap < 32 && vl > 1 && vl < v.vf - 1;
    if (v.vf < 0.2 && !v.rev) v.knot = v._hold || waitsFair(v) ? Math.max(0, (v.knot || 0) - dt) : (v.knot || 0) + dt; else if (v.vf > 1) v.knot = 0;
    const bk = lo && gap < 5 ? lo : v._tch && tNow - v._tch < 0.5 ? v._tb : null; if (bk && !v._lead) v._lead = bk;
    const im = sg.mv || (v.mv && v.mv.ok && sg.type === 'W' && sg.s > v.mv.line + 1 ? v.mv : null);
    if (im && v.vf < 0.2 && bk && bk.mode === 'traffic' && bk.mv && !bk.mv.ok && bk.mv.n === im.n) { v.boxT = (v.boxT || 0) + dt; if (v.boxT > 2.5 && !bk.rev) { bk.mv.t0 = 0; if (backChain(bk, 0)) v.boxT = 1; else if (v.boxT > 5) v.knot = Math.max(v.knot, 6.1); } } else v.boxT = 0;
    if (v.knot > 6 && !v.rev && v.vf < 0.2 && ((v.k * 7 + (tNow / 3 | 0)) % 3 !== 0) && backFree(v, NB)) {
      v.rev = 3 + (v.k % 3); v.pass = 0;
      if (sg.mv && sg.s < 5) { const m = sg.mv; worldSeg(v, m.e.r, m.dir, Math.min(m.e.r.len, m.sIn + sg.s), 0); v.jumpFix = true; v.vf = 0; return; } // back out into the street it came from
    }
    else if (v.knot > 7 && !v.rev && v.vf < 0.2 && (v.knotT = (v.knotT || 0) + dt) > 1.5) { v.knotT = 0; backChain(v, 0); } // no room behind: the last of the queue starts backing
    if (v.knot > 11 && dPl > 45 && !visible(v.x, v.y || 0, v.z)) { TR.place(v, false); v.jx = v.jz = 0; return; }
    // ---- integrate
    acc = G.clamp(acc, -8, 1.8); v.brk = acc < -0.6 || v.vf < 0.3;
    const s0 = sg.s, mv0 = v.mv, okLat = lat0;
    if (v.rev > 0) { // reverse gear
      const d = Math.min(1.3 * dt, v.rev, Math.max(0, sg.s - 0.2)); if (d <= 0.001 || !backFree(v, NB)) { v.rev = 0; v.knot = 0; v.give = 2.5; } else { v.rev -= d; sg.s -= d; if (v.rev <= 0.01) { v.rev = 0; v.knot = 0; v.give = 3; } } v.vf = 0; latT = lat0;
    } else { v.vf = Math.max(0, v.vf + acc * dt); sg.s += v.vf * dt; }
    v.latT = latT; const lr = Math.min(1.7, v.vf * 0.4) * dt; v.lat = lat0 + G.clamp(latT - lat0, -lr, lr);
    if (sg.s >= sg.len || (v.mv && !v.mv.thru && sg.type === 'W' && sg.s >= v.mv.sIn) || (!v.mv && sg.type === 'W' && sg.len - sg.s < 7)) advance(v);
    // ---- pose
    const ox = v.x, oz = v.z, [x, z, h, y] = segPos(v, v.seg);
    if (v.jumpFix) { v.jx = ox - x; v.jz = oz - z; v.jumpFix = false; if (Math.hypot(v.jx, v.jz) > 6) v.jx = v.jz = 0; }
    v.jx = (v.jx || 0) * Math.exp(-dt * 4); v.jz = (v.jz || 0) * Math.exp(-dt * 4);
    const nx = x + v.jx, nz = z + v.jz;
    const hTarget = h + G.clamp((v.lat - (v._latPrev ?? v.lat)) / Math.max(dt, 1e-3) / Math.max(4, v.vf) * -1, -0.35, 0.35);
    { // cars never go through each other: a step that would overlap another body is not taken
      dims(v); const l = DL, w = DW, nh = v.h + G.angD(v.h, hTarget) * Math.min(1, dt * 10); let bad = false;
      for (const o of NB) { if (!hitsBox(nx, nz, nh, l, w, o)) continue; if (hitsBox(ox, oz, v.h, l, w, o) && Math.hypot(o.x - nx, o.z - nz) >= Math.hypot(o.x - ox, o.z - oz) - 1e-4) continue; bad = true; v._tb = o; if ((o.kind === 'bike' || o.kind === 'moto') && o.mode === 'parked' && v._mt !== undefined && tNow - v._mt > 5) { const ex = o.x - nx, ez = o.z - nz, l2 = Math.hypot(ex, ez) || 1; o.x += ex / l2 * dt * 0.7; o.z += ez / l2 * dt * 0.7; } /* a bike left in the lane is pushed aside slowly */ break; }
      if (bad) { v.seg = sg; sg.s = s0; v.mv = mv0; v.lat = okLat; v.vf = 0; v.steer *= 0.9; v._tch = tNow; if (v.rev) { v.rev = 0; v.give = 2; } if (recycle) recycleCheck(v, dPl); return; }
    }
    v._latPrev = v.lat;
    v.steer = G.clamp(G.angD(v.h, hTarget) * 3, -0.5, 0.5);
    v.h = v.h + G.angD(v.h, hTarget) * Math.min(1, dt * 10);
    v.x = nx; v.z = nz;
    const ty = v.seg.type === 'S' ? 0 : y; v.y = v.y == null || Math.abs(v.y - ty) > 3 ? ty : v.y + (ty - v.y) * Math.min(1, dt * 8);
    if (v.seg.type === 'W') { const q = segPos(v, v.seg, 3); v.pitch = (v.pitch || 0) + (-Math.atan2(q[3] - ty, 3) - (v.pitch || 0)) * Math.min(1, dt * 5); } else v.pitch = (v.pitch || 0) * 0.9;
    v.roll = (v.roll || 0) * 0.9 + G.clamp(-v.steer * v.vf * 0.004, -0.05, 0.05) * 0.1;
    if (recycle) recycleCheck(v, dPl);
  };
  // is the oncoming half free long enough to go around something?
  function oppClear(v, sg, L1) {
    const own = laneOff(sg.r, sg.lane), need = 26 + v.vf * 3;
    if (sg.r.type === 'hwy' && sg.lane === 0 && own + L1 > 0.9) { const fx = Math.sin(v.h), fz = Math.cos(v.h); return laneClearW(v, fx, fz, L1, 12); }
    if (v.seg === sg && v.mv && !v.mv.ok && sg.s + 14 > v.mv.line) return false;
    for (const o of CARS) { if (o === v || spd(o) < 0.3 && o.mode !== 'traffic') continue; const dx = o.x - v.x, dz = o.z - v.z; if (Math.abs(dx) > 80 || Math.abs(dz) > 80) continue; const q = o.seg, opp = Math.sin(v.h) * Math.sin(o.h) + Math.cos(v.h) * Math.cos(o.h) < -0.3; if (!opp) { if (q && q.r === sg.r && q.dir === sg.dir && Math.abs(o.pass || 0) > 0.05 && Math.hypot(dx, dz) < 14) return false; continue; } const f = dx * Math.sin(v.h) + dz * Math.cos(v.h), l = dx * -Math.cos(v.h) + dz * Math.sin(v.h); if (spd(o) < 0.4) { if (f > 0 && f < 20 && Math.abs(l - L1) < 2.3) return false; continue; } if (f > -5 && f < need + spd(o) * 4 && Math.abs(l) < 12) return false; }
    return true;
  }
  // waiting behind somebody who waits for a good reason (queue at a junction, siren, people)? follow the chain
  function waitsFair(v) { let q = v._lead; for (let n = 0; n < 12 && q; n++) { if (q === v) return false; if (q.mode !== 'traffic') return q.mode === 'player' || q.mode === 'police' || q.mode === 'drive' || !!q.emg; if (q._hold || q.vf > 0.3 || q.give > 0 || q.rev) return true; q = q._lead; } return false; }
  function backChain(q, n) { if (q.rev) return true; if (backFree(q, q._nb || NONE)) { q.rev = 4; q.pass = 0; return true; } if (n < 7) for (const c of CARS) if (c._lead === q && c !== q && c.mode === 'traffic' && c.vf < 0.3 && backChain(c, n + 1)) return true; return false; }
  function backFree(v, L) { const fx = Math.sin(v.h), fz = Math.cos(v.h); if (v.seg.s < 1.5 && !v.seg.mv) return false; const t = (x, z, r) => { const dx = x - v.x, dz = z - v.z, f = dx * fx + dz * fz; return f < 0 && f > -(HL + 2.2 + r) && Math.abs(dx * fz - dz * fx) < 1 + Math.min(r, 1.2); }; for (const o of L) { dims(o); if (t(o.x, o.z, DL)) return false; } const pl = G.Player; if (pl && !pl.vehicle && t(pl.x, pl.z, 0.4)) return false; for (const q of G.peds) if (!q.hidden && q.mode !== 'off' && t(q.x, q.z, 0.4)) return false; return true; }
  TR.visivel = visible;
  function recycleCheck(v, d) {
    const nv = G.World.nova, far = nv ? 235 : v.wroad ? 430 : 360;
    // stuck for good (a knot nobody can undo): leaves the street while nobody looks
    if (v._mx === undefined || Math.abs(v.x - v._mx) + Math.abs(v.z - v._mz) > 1.2) { v._mx = v.x; v._mz = v.z; v._mt = tNow; } else if (tNow - v._mt > 34 && d > 26 && v.mode === 'traffic' && (!visible(v.x, v.y || 0, v.z) || (d > 90 && tNow - v._mt > 60))) { v._mx = undefined; v.knot = 0; TR.place(v, false); v.jx = v.jz = 0; return; }
    if (d > far && (d > (nv ? 330 : 650) || !visible(v.x, v.y || 0, v.z))) { TR.place(v, false); v.jx = v.jz = 0; }
  }
  // end of a segment → next one
  function advance(v) {
    const sg = v.seg, over = sg.s - sg.len;
    if (sg.type === 'S') { curve(v); v.seg.s = over; }
    else if (sg.type === 'C') { sg.then(); v.seg.s += over; }
    else if (sg.type === 'W') {
      const m = v.mv;
      if (m && !m.thru && sg.s >= m.sIn) { v.seg = { type: 'C', mv: m, p0: m.C.p0, p1: m.C.p1, p2: m.C.p2, y0: m.C.y0, y1: m.C.y1, len: m.C.len, turn: m.turn, s: sg.s - m.sIn, then: () => worldSeg(v, m.ex.e.r, m.ex.dir, m.sOut, 0) }; v.jumpFix = true; }
      else worldEnd(v, sg, over);
    }
  }

  // ======================================================================= island roads logic
  function worldLogic(v, sg, stopAt) { // → speed limit
    const r = sg.r, sAbs = sg.dir > 0 ? sg.s : r.len - sg.s; let vm = 99, m = v.mv;
    if (m && (m.e.r !== r || m.dir !== sg.dir)) m = v.mv = null;
    if (m && m.thru && sg.s > m.sIn + m.L) m = v.mv = null; // tail out of the junction
    if (!m) { const e = nextNode(r, sAbs, sg.dir); if (e && (e.s - sAbs) * sg.dir < 62 + (sg.dir > 0 ? e.Lm : e.Lp)) { m = planNode(v, sg, e); if (m) { m.off = laneOff(r, sg.lane); v.mv = m; if (sg.s > m.line + 1.5) { m.ok = true; m.n.claims.push(v); } } } }
    if (m) {
      const d = m.line - sg.s; if (m.turn && d < 38) v.blink = m.turn;
      if (m.thru && m.l2 === undefined) { const q = nextNode(r, m.e.s, sg.dir); m.l2 = q ? (sg.dir > 0 ? q.s - q.Lm : r.len - q.s - q.Lp) - HL - 0.5 : 1e9; }
      if (m.thru) vm = Math.sqrt(12 + 5 * Math.max(0, m.l2 - sg.s)); // the next junction is close: arrive able to stop
      if (!m.thru) vm = Math.sqrt((m.turn ? 22 : 64) + 3.4 * Math.max(0, m.sIn - sg.s));
      if (!m.ok && d < 7 + v.vf * v.vf / 5) { const q = v._lead; if (q && q.mode === 'traffic' && q.mv && !q.mv.ok && q.mv.n === m.n && q.seg.r === r || !ask(v, m, d)) { stopAt(d); if (d < -1.2 && v.vf < 0.1 && !v.rev && backChain(v, 0) && v.rev) v.rev = Math.min(8, 0.5 - d); } }
      else if (!m.ok) { /* still far */ } else if (d > 1 && v.vf < 0.2) { m.idle = (m.idle || 0) + 1; if (m.idle > 120) { m.ok = false; m.idle = 0; m.t0 = 0; } } // held up before the line: give the turn back
    } else { const left = sg.len - sg.s; v.wnext = { kind: 'U' }; if (left < 40) { vm = Math.sqrt(9 + 3 * Math.max(0, left - 8)); } }
    // highway overtaking: leave the slow lane behind slower traffic, come back when clear
    if (r.type === 'hwy' && roadW(r) > 12.9 && !v.mv && !v.pass && Math.abs(v.lat || 0) < 0.2) {
      const fx = Math.sin(v.h), fz = Math.cos(v.h);
      if (sg.lane === 0 && v.vf > 8) { if (v._lead2 && laneClearW(v, fx, fz, -3.1, 45)) { switchLane(v, sg, 1); } }
      else if (sg.lane === 1 && Math.random() < 0.02) { if (laneClearW(v, fx, fz, 3.1, 30)) switchLane(v, sg, 0); }
    }
    return vm;
  }
  function switchLane(v, sg, lane) { const d = laneOff(sg.r, sg.lane) - laneOff(sg.r, lane); sg.lane = lane; v.lat = (v.lat || 0) + d; v.blink = lane ? -1 : 1; }
  function laneClearW(v, fx, fz, side, ahead) {
    const rx = -fz, rz = fx;
    for (const o of CARS) { if (o === v) continue; const dx = o.x - v.x, dz = o.z - v.z; if (Math.abs(dx) > 60 || Math.abs(dz) > 60) continue; const f = dx * fx + dz * fz, lat = dx * rx + dz * rz; if (Math.abs(lat - side) < 1.8 && f > -18 && f < ahead) return false; }
    return true;
  }
  function bezTo(v, p2, y1, then) {
    const p0 = [v.x - (v.jx || 0), v.z - (v.jz || 0)], fx = Math.sin(v.h), fz = Math.cos(v.h), d = Math.hypot(p2[0] - p0[0], p2[1] - p0[1]);
    const p1 = [p0[0] + fx * d * 0.5, p0[1] + fz * d * 0.5];
    v.seg = { type: 'C', p0, p1, p2, len: bez(p0, p1, p2), s: 0, then, y0: v.y || 0, y1 };
  }
  function worldEnd(v, sg, over) {
    const n = v.wnext || { kind: 'U' }; v.wnext = null; v.lat = 0;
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
    const r = sg.r, dir = -sg.dir, s0 = Math.max(4, sg.len - sg.s), sAbs = dir > 0 ? s0 : r.len - s0; void over; v.pass = 0; v.jumpFix = true;
    const [x, z, y, dx, dz] = wAt(r, sAbs), l = Math.hypot(dx, dz) || 1, fx = dx * dir / l, fz = dz * dir / l, off = laneOff(r, 0);
    const p2 = [x - fz * off, z + fx * off], p0 = [v.x - (v.jx || 0), v.z - (v.jz || 0)], hf = [Math.sin(v.h), Math.cos(v.h)], wdt = Math.hypot(p2[0] - p0[0], p2[1] - p0[1]);
    const p1 = [(p0[0] + p2[0]) / 2 + hf[0] * (wdt * 0.9 + 3), (p0[1] + p2[1]) / 2 + hf[1] * (wdt * 0.9 + 3)];
    v.seg = { type: 'C', p0, p1, p2, len: bez(p0, p1, p2), s: 0, y0: v.y || 0, y1: r.terr ? G.terrain(x, z) + 0.12 : y + 0.14, then: () => worldSeg(v, r, dir, s0, 0) };
  }
  TR.worldSeg = worldSeg;
  TR.wAt = (r, s) => wAt(r, s); TR.roadW = roadW; TR.boxHit = hitsBox; TR.dims = (o) => { dims(o); return [DL, DW]; };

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
      if (brk && v.det && v.det.br[2] && v.det.br[3]) brk = 0; // both tail lamps smashed
      if (!brk && !bl && !v.hazard) continue; const dz1 = v.det && v.det.vz ? 1 - Math.max(v.det.vz[2], v.det.vz[3]) / 2.42 : 1;
      if (v.hazard && blinkOn) { mask.setXYZ(n, brk, 1, 1); } else mask.setXYZ(n, brk, bl > 0 ? 1 : 0, bl < 0 ? 1 : 0);
      _E.set(v.pitch || 0, v.h, v.roll || 0, 'YXZ'); _Q.setFromEuler(_E); _M.compose(_V.set(v.x, v.y + (v.susY || 0) + (v.alt || 0), v.z), _Q, v.lb ? _S.set(v.sc[0] * v.lb[0], v.sc[1] * v.lb[1], v.sc[2] * v.lb[2] * dz1) : _S.set(v.sc[0], v.sc[1], v.sc[2])); IBL.setMatrixAt(n, _M); n++;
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
      CARS.length = EMG.length = TRUCKS.length = 0;
      if (G.Veh) for (const o of G.Veh.list) { if (o.hidden || !(o.kind === 'car' || o.solid)) continue; CARS.push(o); if (o.emg || o.mode === 'police' && G.wanted > 0) EMG.push(o); if (o.hs && o.mode === 'drive') TRUCKS.push(o); }
      if (TRUCKS.length || trkN.length) truckClaims(dt); // [Veículos] motos, buses, trucks + trailers are obstacles too
      sigT += dt; if (sigT > 1) { sigT = 0; const p = P(); refreshSignals(p.vehicle ? p.vehicle.x : p.x, p.vehicle ? p.vehicle.z : p.z); }
      updateCarLamps(t);
    },
  });
  TR.debug = () => { const L = G.Veh.list.filter((v) => v.mode === 'traffic' && !v.hidden); const by = {}; for (const v of L) by[v.seg.type] = (by[v.seg.type] || 0) + 1; return { n: L.length, by, stopped: L.filter((v) => v.vf < 0.3).length }; };
})();

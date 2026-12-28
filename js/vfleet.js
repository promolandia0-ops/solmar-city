// ============================================================================
// SOLMAR CITY — vfleet.js (Agente Veículos)
// Motorcycles (150cc "Fan/Titan" commuter + sport bike), bicycles, city buses
// with bus stops, box trucks and semi-trailers on the island highways.
// Every vehicle lives in G.Veh.list (so ENTRAR / carjack / police / combat see
// it) with v.ext = its own update+draw (vehicles.js skips them). Physics for the
// player reuses vehicles.js (G.Veh._physics) with per-vehicle tuning
// (maxV, maxN, acc, wb, circ, cr, mass). NPC driving is kinematic on paths:
//   motoboys weave through the city grid (lane-split, some run red lights),
//   buses run fixed right-turn loops and stop at the shelters, trucks run the
//   'hwy' polylines of G.World.roads (semis tow an articulated trailer).
// Draw budget: moto 5 calls, bike 4, bus 3, truck 3-4 (+ shelters 1 in total).
// Test hooks: ?vtest=moto|sport|bike|bus|truck|semi puts the player on it.
// ============================================================================
(function () {
  const G = window.G, T = G.T, QS = new URLSearchParams(location.search);
  const clamp = G.clamp, lerp = G.lerp;
  const F = (G.Fleet = { tractors: [], motos: [], bikes: [], buses: [], trucks: [], stops: [], all: [] });
  const NMOTO_T = 4, NMOTO_P = 2, NBUS = 3, NBIKE = 5, NTRUCK = 6;

  // ---------------------------------------------------------------- geometry helpers
  const _q = new T.Quaternion(), _v = new T.Vector3(), _v2 = new T.Vector3(), _e = new T.Euler(), UPV = new T.Vector3(0, 1, 0);
  function xf(g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) { g.scale(sx, sy, sz); if (rx || ry || rz) { _e.set(rx, ry, rz, 'XYZ'); g.applyQuaternion(_q.setFromEuler(_e)); } g.translate(x, y, z); return g; }
  const col = (g, c) => G.colorize(g.index ? g.toNonIndexed() : g, c);
  const box = (w, h, d, x, y, z, c, rx, ry, rz) => col(xf(new T.BoxGeometry(w, h, d), x, y, z, rx, ry, rz), c);
  const cylZ = (r0, r1, len, seg, x, y, z, c) => col(xf(new T.CylinderGeometry(r0, r1, len, seg), x, y, z, Math.PI / 2, 0, 0), c); // axis along z
  const cylX = (r0, r1, len, seg, x, y, z, c) => col(xf(new T.CylinderGeometry(r0, r1, len, seg), x, y, z, 0, 0, Math.PI / 2), c); // axis along x
  const ball = (sx, sy, sz, x, y, z, c, ws = 10, hs = 8) => col(xf(new T.SphereGeometry(1, ws, hs), x, y, z, 0, 0, 0, sx, sy, sz), c);
  function limb(a, b, w, d, c) { // box from point a to point b
    const dir = _v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = dir.length(); dir.normalize();
    const g = new T.BoxGeometry(w, len, d); g.applyQuaternion(_q.setFromUnitVectors(UPV, dir)); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return col(g, c);
  }
  function tube(a, b, r, c, seg = 6) { const dir = _v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = dir.length(); dir.normalize(); const g = new T.CylinderGeometry(r, r, len, seg, 1, true); g.applyQuaternion(_q.setFromUnitVectors(UPV, dir)); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return col(g, c); }
  // planar UV atlas by face normal (non-indexed geometry, no vertex colours): fn(nx,ny,nz,cx,cy,cz) → [region, (x,y,z)=>[u,v]]
  function uvMap(geo, W, H, fn) {
    geo = geo.index ? geo.toNonIndexed() : geo; geo.deleteAttribute('color');
    const p = geo.attributes.position.array, n = p.length / 3, uv = new Float32Array(n * 2), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), nn = new T.Vector3(), t = new T.Vector3();
    for (let i = 0; i < n; i += 3) {
      a.fromArray(p, i * 3); b.fromArray(p, i * 3 + 3); c.fromArray(p, i * 3 + 6);
      nn.subVectors(b, a).cross(t.subVectors(c, a)).normalize();
      const [R, f] = fn(nn.x, nn.y, nn.z, (a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, (a.z + b.z + c.z) / 3);
      for (let k = 0; k < 3; k++) {
        const j = i + k, [u, v] = f ? f(p[j * 3], p[j * 3 + 1], p[j * 3 + 2]) : [0.5, 0.5];
        uv[j * 2] = (R[0] + clamp(u, 0.002, 0.998) * R[2]) / W; uv[j * 2 + 1] = 1 - (R[1] + (1 - clamp(v, 0.002, 0.998)) * R[3]) / H;
      }
    }
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); return geo;
  }
  const solidUV = (geo, W, H, R) => uvMap(geo, W, H, () => [R, null]);
  const merge = (a) => G.merge(a);

  // ---------------------------------------------------------------- shared materials
  let MAT = null;
  function mats() {
    if (MAT) return MAT;
    MAT = {
      vc: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.35, envMapIntensity: 1.2 }),
      wheel: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.35 }),
      burnt: new T.MeshStandardMaterial({ color: 0x1b1916, roughness: 1, metalness: 0.15 }),
    };
    return MAT;
  }

  // ---------------------------------------------------------------- wheels
  const WG = {};
  function wheelGeo(kind) {
    if (WG[kind]) return WG[kind];
    let g;
    if (kind === 'moto' || kind === 'sport' || kind === 'bike' || kind === 'bmx') {
      const R = kind === 'bike' ? 0.335 : kind === 'bmx' ? 0.255 : 0.3, tube0 = kind === 'bmx' ? 0.028 : kind === 'sport' ? 0.075 : kind === 'bike' ? 0.022 : 0.052;
      const tire = col(xf(new T.TorusGeometry(R - tube0, tube0, 6, kind === 'bike' ? 20 : 18), 0, 0, 0, 0, Math.PI / 2, 0), '#151515');
      const parts = [tire];
      if (kind === 'sport') { const rim = cylX(R - tube0 * 1.6, R - tube0 * 1.6, 0.06, 14, 0, 0, 0, '#202226'); parts.push(rim); for (let k = 0; k < 3; k++) parts.push(box(0.05, R * 1.7, 0.05, 0, 0, 0, '#d4a020', k * 2.094, 0, 0)); parts.push(cylX(0.16, 0.16, 0.08, 12, 0, 0, 0, '#9aa0a8')); }
      else {
        parts.push(col(xf(new T.TorusGeometry(R - tube0 * 2.2, 0.012, 4, 18), 0, 0, 0, 0, Math.PI / 2, 0), '#c8ccd0'));
        const ns = kind === 'bike' ? 12 : 8; if (kind === 'bmx') parts.push(cylX(0.022, 0.022, 0.24, 8, 0, 0, 0, '#c9ccd2')); /* pegs */ for (let k = 0; k < ns; k++) parts.push(box(0.008, (R - tube0 * 2) * 2, 0.008, 0, 0, 0, '#b8bcc2', k * Math.PI / ns, 0, 0));
        parts.push(cylX(0.05, 0.05, 0.14, 8, 0, 0, 0, '#8a8e94'));
      }
      g = merge(parts);
    } else { // truck / bus wheel (tire + rim + hub), axis x
      const tire = cylX(0.5, 0.5, 0.32, 18, 0, 0, 0, '#141414'), rim = cylX(0.31, 0.31, 0.335, 10, 0, 0, 0, '#c7cad0'), hub = cylX(0.1, 0.1, 0.36, 8, 0, 0, 0, '#5d6066');
      g = merge([tire, rim, hub]);
    }
    return (WG[kind] = g);
  }
  // pair of wheels on one axle (track = distance between centres)
  function axleGeo(kind, track, dual) {
    const k = kind + track + (dual ? 'd' : ''); if (WG[k]) return WG[k];
    const w = wheelGeo(kind), parts = [];
    for (const s of [1, -1]) { parts.push(w.clone().translate(s * track / 2, 0, 0)); if (dual) parts.push(w.clone().translate(s * (track / 2 - 0.34), 0, 0)); }
    return (WG[k] = merge(parts));
  }

  // ---------------------------------------------------------------- motorbike + bicycle models (front +z, ground y=0)
  const HEAD = { fan: [0.45, 1.0], sport: [0.5, 0.98], bike: [0.42, 1.02], bmx: [0.37, 0.72] }; // steering head z,y
  const AXF = { fan: 0.68, sport: 0.72, bike: 0.55, bmx: 0.5 }, AXR = { fan: -0.66, sport: -0.7, bike: -0.52, bmx: -0.44 }, WR = { fan: 0.3, sport: 0.3, bike: 0.335, bmx: 0.255 };
  function motoBody(sub, paint, extra) {
    const P = paint, K = '#151515', D = '#3a3c40', C = '#c9ccd2', p = [];
    const zr = AXR[sub], r = WR[sub];
    if (sub === 'bmx') {
      const bb = [0, 0.28, 0], st = [0, 0.56, -0.18], hd = [0, 0.7, 0.35], hl = [0, 0.6, 0.37], rr = [0, r, zr];
      p.push(tube(bb, st, 0.018, P), tube(bb, hl, 0.024, P), tube(st, hd, 0.021, P), tube([0, 0.58, 0.375], [0, 0.73, 0.345], 0.028, P)); void rr;
      for (const s of [0.055, -0.055]) p.push(tube([s, r, zr], [s * 0.6, 0.28, 0], 0.011, P), tube([s, r, zr], [s * 0.5, 0.54, -0.17], 0.01, P));
      p.push(tube(st, [0, 0.68, -0.22], 0.014, C), box(0.11, 0.05, 0.23, 0, 0.71, -0.22, K, -0.12)); p.push(cylX(0.075, 0.075, 0.015, 12, 0.045, 0.28, 0, D), box(0.025, 0.16, 0.025, 0.07, 0.28, 0, C, 1.2), box(0.025, 0.16, 0.025, -0.07, 0.28, 0, C, 1.2 + Math.PI), box(0.1, 0.02, 0.09, 0.13, 0.31, 0.09, K), box(0.1, 0.02, 0.09, -0.13, 0.25, -0.09, K));
      return merge(p);
    }
    if (sub === 'bike') {
      const bb = [0, 0.32, -0.02], st = [0, 0.92, -0.2], hd = [0, 0.95, 0.38], rr = [0, r, zr];
      p.push(tube(bb, st, 0.02, P), tube(bb, hd, 0.024, P), tube(st, hd, 0.02, P), tube(rr, bb, 0.014, P), tube(rr, st, 0.013, P));
      p.push(tube([0.06, r, zr], [0.06, 0.32, -0.02], 0.01, P), tube([-0.06, r, zr], [-0.06, 0.32, -0.02], 0.01, P));
      p.push(tube([0, 0.92, -0.2], [0, 1.02, -0.24], 0.014, C), box(0.13, 0.05, 0.24, 0, 1.05, -0.26, K)); // seat post + saddle
      p.push(cylX(0.09, 0.09, 0.02, 12, 0.05, 0.32, -0.02, D), box(0.03, 0.17, 0.03, 0.08, 0.32, -0.02, D), box(0.03, 0.17, 0.03, -0.08, 0.32, -0.02, D, Math.PI)); // crank
      p.push(box(0.1, 0.02, 0.05, 0.13, 0.24, -0.02, K), box(0.1, 0.02, 0.05, -0.13, 0.4, -0.02, K)); // pedals
      p.push(box(0.14, 0.02, 0.36, 0, 0.62, zr + 0.06, D)); // rack
      if (extra) p.push(box(0.3, 0.2, 0.26, 0, 0.75, zr + 0.06, extra)); // basket / box
      return merge(p);
    }
    const sport = sub === 'sport';
    // engine + frame
    p.push(box(0.26, 0.28, 0.38, 0, 0.47, 0.04, D), box(0.29, 0.05, 0.3, 0, 0.63, 0.06, '#4a4c50'), box(0.29, 0.05, 0.3, 0, 0.69, 0.06, '#4a4c50'));
    p.push(limb([0, 0.98, HEAD[sub][0] - 0.02], [0, 0.6, -0.1], 0.07, 0.07, sport ? '#202226' : D));
    p.push(limb([0.1, 0.36, -0.05], [0.1, r, zr], 0.045, 0.06, D), limb([-0.1, 0.36, -0.05], [-0.1, r, zr], 0.045, 0.06, D)); // swingarm
    p.push(box(0.5, 0.025, 0.04, 0, 0.33, -0.08, D)); // footpegs
    if (!sport) {
      p.push(ball(0.17, 0.12, 0.27, 0, 0.9, 0.17, P, 12, 8)); // tank
      p.push(ball(0.06, 0.02, 0.08, 0, 1.015, 0.16, '#0c0c0c')); // fuel cap
      p.push(box(0.3, 0.17, 0.24, 0, 0.7, -0.2, P)); // side covers
      p.push(box(0.27, 0.1, 0.64, 0, 0.93, -0.32, K)); // seat
      p.push(box(0.2, 0.08, 0.34, 0, 0.86, -0.72, P), box(0.13, 0.06, 0.05, 0, 0.88, -0.9, '#ff2418'), box(0.17, 0.11, 0.012, 0, 0.74, -0.92, '#e8e6dc')); // tail + light + plate
      p.push(box(0.14, 0.025, 0.42, 0, 0.62, -0.8, K, 0.35)); // rear fender
      p.push(tube([0.13, 0.36, zr + 0.08], [0.12, 0.86, -0.5], 0.03, C), tube([-0.13, 0.36, zr + 0.08], [-0.12, 0.86, -0.5], 0.03, C)); // shocks
      p.push(tube([0.12, 0.38, 0.12], [0.17, 0.35, -0.35], 0.04, C, 8), cylZ(0.065, 0.055, 0.42, 10, 0.18, 0.4, -0.58, C)); // exhaust
      p.push(box(0.18, 0.06, 0.4, 0, 0.88, -0.75, '#2a2a2a')); // grab rail / rack
      if (extra) { p.push(box(0.46, 0.42, 0.44, 0, 1.13, -0.84, extra), box(0.47, 0.04, 0.45, 0, 1.33, -0.84, '#f2f2f2'), box(0.3, 0.1, 0.005, 0, 1.12, -1.065, '#ffffff')); } // delivery box
    } else {
      // fairing: side profile extruded across
      const s = new T.Shape(); s.moveTo(0.82, 0.62); s.quadraticCurveTo(0.86, 0.9, 0.66, 1.12); s.lineTo(0.42, 1.16); s.lineTo(0.2, 0.94); s.lineTo(0.05, 0.62); s.quadraticCurveTo(0.3, 0.42, 0.82, 0.62);
      const fr = new T.ExtrudeGeometry(s, { depth: 0.34, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 6 }); fr.translate(0, 0, -0.17); fr.rotateY(-Math.PI / 2);
      { const a = fr.attributes.position; for (let i = 0; i < a.count; i++) { const y = a.getY(i), z = a.getZ(i), k = clamp((z - 0.3) / 0.55, 0, 1), t = clamp((y - 0.9) / 0.28, 0, 1), b = clamp((0.72 - y) / 0.25, 0, 1); a.setX(i, a.getX(i) * (1 - 0.52 * k * k) * (1 - 0.42 * t) * (1 - 0.35 * b)); } fr.computeVertexNormals(); p.push(col(fr, P)); } // pointed nose, slim top and belly
      p.push(limb([0, 1.1, 0.68], [0, 1.27, 0.44], 0.2, 0.012, '#10161c')); // screen
      for (const s2 of [1, -1]) { p.push(ball(0.045, 0.026, 0.05, s2 * 0.052, 0.965, 0.79, '#fff6d8', 8, 6)); p.push(box(0.012, 0.13, 0.22, s2 * 0.166, 0.7, 0.32, '#0d0e10', 0.5), box(0.012, 0.035, 0.34, s2 * 0.158, 0.86, 0.42, '#f4f4f4', 0.35)); p.push(tube([s2 * 0.1, 1.12, 0.58], [s2 * 0.24, 1.19, 0.52], 0.008, K), box(0.09, 0.055, 0.03, s2 * 0.27, 1.2, 0.51, P)); } // lamps, vents, stripes, mirrors
      p.push(ball(0.2, 0.13, 0.3, 0, 0.98, 0.1, P, 12, 8)); // tank
      const tl = new T.Shape(); tl.moveTo(-0.05, 0.86); tl.lineTo(-0.95, 1.04); tl.lineTo(-1.0, 0.98); tl.lineTo(-0.45, 0.7); tl.lineTo(-0.05, 0.72);
      const tg = new T.ExtrudeGeometry(tl, { depth: 0.24, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2 }); tg.translate(0, 0, -0.12); tg.rotateY(-Math.PI / 2); p.push(col(tg, P));
      p.push(box(0.25, 0.07, 0.42, 0, 0.98, -0.32, K, 0.12), box(0.12, 0.04, 0.05, 0, 1.0, -0.99, '#ff2418'));
      p.push(box(0.16, 0.1, 0.012, 0, 0.68, -0.98, '#e8e6dc', 0.4), box(0.04, 0.24, 0.04, 0, 0.72, -0.9, K, 0.6));
      p.push(cylZ(0.07, 0.06, 0.5, 10, 0.16, 0.6, -0.6, '#2a2c30'), cylZ(0.072, 0.072, 0.06, 10, 0.16, 0.63, -0.86, C)); // exhaust
      p.push(tube([0, 0.4, zr + 0.2], [0, 0.82, -0.25], 0.035, '#c08030')); // mono shock
      p.push(box(0.34, 0.12, 0.5, 0, 0.32, 0.15, '#1c1c1e')); // belly pan
    }
    return merge(p);
  }
  function motoFront(sub, paint) { // in steering-axis space: origin at the head, axis = +y, wheel axle at (0,-L,0)
    const [hz, hy] = HEAD[sub], L = Math.hypot(hz - AXF[sub], hy - WR[sub]), C = '#c9ccd2', K = '#151515', p = [];
    if (sub === 'bmx') { // high four-piece bar with crossbar
      p.push(tube([0.055, 0.0, 0], [0.055, -L, 0], 0.014, paint), tube([-0.055, 0.0, 0], [-0.055, -L, 0], 0.014, paint), tube([0, 0, 0], [0, 0.08, 0.02], 0.018, C), tube([-0.12, 0.1, 0.02], [0.12, 0.1, 0.02], 0.012, C), tube([-0.24, 0.23, 0], [0.24, 0.23, 0], 0.008, C));
      for (const s of [1, -1]) p.push(tube([s * 0.12, 0.1, 0.02], [s * 0.26, 0.29, 0], 0.012, C), tube([s * 0.26, 0.29, 0], [s * 0.38, 0.3, -0.05], 0.012, C), box(0.12, 0.036, 0.036, s * 0.34, 0.297, -0.035, K));
      return merge(p);
    }
    if (sub === 'bike') {
      p.push(tube([0.05, 0.02, 0], [0.05, -L, 0], 0.012, paint), tube([-0.05, 0.02, 0], [-0.05, -L, 0], 0.012, paint), tube([0, 0, 0], [0, 0.14, -0.02], 0.016, C));
      p.push(tube([-0.3, 0.16, -0.06], [0.3, 0.16, -0.06], 0.014, '#2c2c2c'), box(0.1, 0.035, 0.035, 0.27, 0.16, -0.06, K), box(0.1, 0.035, 0.035, -0.27, 0.16, -0.06, K));
      return merge(p);
    }
    const sport = sub === 'sport';
    p.push(tube([0.09, 0.04, 0], [0.09, -L + 0.05, 0], sport ? 0.03 : 0.026, sport ? '#c8a030' : C), tube([-0.09, 0.04, 0], [-0.09, -L + 0.05, 0], sport ? 0.03 : 0.026, sport ? '#c8a030' : C));
    p.push(box(0.26, 0.05, 0.08, 0, 0.0, 0.0, '#2a2a2a'), box(0.26, 0.04, 0.08, 0, -0.22, 0.02, '#2a2a2a'));
    if (!sport) {
      p.push(tube([-0.36, 0.13, -0.08], [0.36, 0.13, -0.08], 0.013, C), box(0.12, 0.045, 0.045, 0.32, 0.13, -0.08, K), box(0.12, 0.045, 0.045, -0.32, 0.13, -0.08, K)); // bar + grips
      p.push(tube([0.2, 0.13, -0.06], [0.24, 0.36, -0.05], 0.007, '#222'), tube([-0.2, 0.13, -0.06], [-0.24, 0.36, -0.05], 0.007, '#222'), box(0.09, 0.06, 0.02, 0.24, 0.38, -0.05, '#111'), box(0.09, 0.06, 0.02, -0.24, 0.38, -0.05, '#111')); // mirrors
      p.push(cylZ(0.095, 0.085, 0.12, 12, 0, -0.07, 0.13, '#1a1a1a'), cylZ(0.08, 0.08, 0.01, 12, 0, -0.07, 0.195, '#fff8dc'), box(0.16, 0.08, 0.1, 0, 0.08, 0.02, '#202020')); // headlight + cluster
      p.push(box(0.12, 0.03, 0.38, 0, -L + WR[sub] + 0.06, 0.02, paint, 0.05)); // front fender
    } else {
      p.push(box(0.08, 0.04, 0.04, 0.17, -0.02, -0.06, K), box(0.08, 0.04, 0.04, -0.17, -0.02, -0.06, K), tube([0.1, -0.02, -0.06], [0.2, -0.02, -0.06], 0.012, C), tube([-0.1, -0.02, -0.06], [-0.2, -0.02, -0.06], 0.012, C)); // clip-ons
      p.push(box(0.12, 0.025, 0.32, 0, -L + WR[sub] + 0.08, 0.02, paint, 0.1));
    }
    return merge(p);
  }
  // NPC rider (static low-poly: jacket, jeans, helmet), seated; seatY / seatZ = hip point
  function riderGeo(jacket, helmet, skin, pants, sport, bike) {
    const sy = bike ? 1.08 : 1.0, sz = sport ? -0.3 : bike ? -0.28 : -0.24, lean = sport ? 0.85 : bike ? 0.45 : 0.3, p = [];
    const hip = [0, sy, sz];
    const sh = [0, sy + Math.cos(lean) * 0.52, sz + Math.sin(lean) * 0.52];
    const head = [0, sh[1] + Math.cos(lean * 0.6) * 0.2, sh[2] + Math.sin(lean * 0.6) * 0.2];
    const bar = bike ? [0.27, 1.18, 0.38] : sport ? [0.17, 0.97, 0.5] : [0.32, 1.13, 0.4];
    const peg = bike ? [0.13, 0.3, -0.02] : sport ? [0.17, 0.42, -0.18] : [0.2, 0.34, -0.06];
    p.push(limb(hip, sh, 0.36, 0.24, jacket)); // torso
    p.push(box(0.37, 0.12, 0.25, hip[0], hip[1] + 0.02, hip[2], pants));
    for (const s of [1, -1]) {
      const knee = [s * 0.17, sy + (sport ? 0.02 : -0.05), sz + (sport ? 0.32 : 0.4)];
      p.push(limb([s * 0.11, sy, sz], knee, 0.15, 0.16, pants), limb(knee, [s * peg[0], peg[1], peg[2]], 0.12, 0.13, pants), box(0.11, 0.09, 0.24, s * peg[0], peg[1] - 0.02, peg[2] + 0.06, '#1a1a1a'));
      const shp = [s * 0.2, sh[1] - 0.04, sh[2]], hand = [s * bar[0], bar[1], bar[2]], elb = [s * 0.27, (shp[1] + hand[1]) / 2 - 0.06, (shp[2] + hand[2]) / 2 - 0.02];
      p.push(limb(shp, elb, 0.11, 0.11, jacket), limb(elb, hand, 0.09, 0.09, jacket), box(0.08, 0.08, 0.1, hand[0], hand[1], hand[2], bike ? skin : '#1a1a1a'));
    }
    p.push(box(0.1, 0.08, 0.1, 0, sh[1] + 0.06, sh[2], skin)); // neck
    if (helmet) { p.push(ball(0.15, 0.16, 0.17, head[0], head[1], head[2], helmet, 12, 9)); p.push(ball(0.12, 0.06, 0.06, 0, head[1] - 0.005, head[2] + 0.12, '#0b0d10', 10, 6)); }
    else { p.push(ball(0.1, 0.12, 0.11, head[0], head[1], head[2], skin, 10, 8), ball(0.105, 0.06, 0.11, head[0], head[1] + 0.06, head[2] - 0.01, '#2a1d14', 10, 6)); }
    return merge(p);
  }
  const PAINT_FAN = ['#c8102e', '#111317', '#1b4fa0', '#e9e9e9', '#8d1018', '#3a3d42', '#0f6e5a'], PAINT_SPORT = ['#f2c230', '#1b4fa0', '#c8102e', '#111317', '#16a34a', '#ff6a1a'];
  const JACKETS = ['#1d1f24', '#283b5c', '#5a1d1d', '#2f4a2a', '#704214', '#0f4c81', '#3b3b3b', '#d35400', '#6b2d5c'];
  const SKINS = ['#e0b08a', '#c68c5e', '#9a6640', '#6e4426', '#4a2c18', '#f0c8a8'], PANTS = ['#1f2a44', '#2b3f66', '#1b1b1b', '#3d3528', '#4a5568'];
  const HELMETS = ['#f2f2f2', '#111', '#c8102e', '#1b4fa0', '#f2c230', '#2a2a2a', '#e46b1a'], BOXES = ['#d7261e', '#d7261e', '#e8b20e', '#1aa04a', '#e8e8e8', '#ff6a00'];

  function makeMoto(sub, x, z, h, mode) {
    const M = mats(), R = Math.random, pick = (a) => a[(R() * a.length) | 0];
    const cyc = sub === 'bike' || sub === 'bmx', paint = sub === 'bmx' ? pick(['#d9dde1', '#111317', '#c8102e', '#f2c230', '#6a1fa8']) : sub === 'bike' ? pick(['#ff6a00', '#ff6a00', '#1b4fa0', '#16a34a', '#c8102e']) : pick(sub === 'sport' ? PAINT_SPORT : PAINT_FAN);
    const g = new T.Group(), body = new T.Mesh(motoBody(sub, paint, sub === 'bike' ? null : mode === 'drive' && sub === 'fan' && R() < 0.7 ? pick(BOXES) : null), M.vc);
    body.castShadow = true; g.add(body);
    const [hz, hy] = HEAD[sub], L = Math.hypot(hz - AXF[sub], hy - WR[sub]), rake = Math.atan2(AXF[sub] - hz, hy - WR[sub]);
    const piv = new T.Object3D(); piv.position.set(0, hy, hz); piv.rotation.x = -rake; g.add(piv);
    const steer = new T.Mesh(motoFront(sub, paint), M.vc); piv.add(steer);
    const fw = new T.Mesh(wheelGeo(sub === 'fan' ? 'moto' : sub), M.wheel); fw.position.set(0, -L, 0); steer.add(fw);
    const rw = new T.Mesh(wheelGeo(sub === 'fan' ? 'moto' : sub), M.wheel); rw.position.set(0, WR[sub], AXR[sub]); g.add(rw);
    const rider = new T.Mesh(riderGeo(pick(JACKETS), cyc ? null : pick(HELMETS), pick(SKINS), pick(PANTS), sub === 'sport', cyc), M.vc);
    rider.castShadow = true; rider.visible = false; g.add(rider);
    G.scene.add(g);
    const bike = cyc, sport = sub === 'sport';
    const v = {
      kind: bike ? 'bike' : 'moto', sub, cjType: sub, g, body, steerM: steer, fw, rw, rider, x, z, y: G.ground(x, z), h, vx: 0, vz: 0, vy: 0, vf: 0, steer: 0, spin: 0, wrot: 0, mode: mode || 'parked', nitro: 1,
      pg: G.smoothGround(x, z), air: 0, pitch: 0, roll: 0, hidden: false, solid: true, ext: updMoto,
      circ: [-0.5, 0.5], cr: bike ? 0.34 : 0.42, hl: bike ? 0.9 : 1.05, hw: bike ? 0.3 : 0.4, mass: bike ? 0.15 : 0.35, reach: 0, exitD: 0.95, wb: bike ? 1.9 : 2.0,
      bbox: [-0.36, 0.2, -1.05, 0.36, 1.25, 1.0, 0], maxV: sub === 'bmx' ? 8.6 : bike ? 9.8 : sport ? 74 : 33.5, maxN: sub === 'bmx' ? 8.6 : bike ? 9.8 : sport ? 74 : 33.5, acc: sub === 'bmx' ? 0.17 : bike ? 0.13 : sport ? 0.72 : 0.3, brk: bike ? 0.14 : sport ? 0.28 : 0.24,
      vname: sub === 'bmx' ? 'BMX CROMADA • 31 km/h' : bike ? 'BIKE DA ORLA • 35 km/h' : sport ? 'MOTO RELÂMPAGO 1000 • 265 km/h' : 'MOTO CARTEIRO 150 • 120 km/h', whv: 0,
      hpMax: bike ? 120 : 420, hp: bike ? 120 : 420, lean: 0, wh: 0, lastH: h, fallen: 0, rebel: R() < 0.22, fs: null, paint, noNitro: false,
    };
    v.onCarjack = () => onMotoJack(v); v.onBail = () => { v.fallen = 1; }; v.onHit = (sp) => motoHit(v, sp); v.wreck = () => wreckMeshes(v);
    G.Veh.list.push(v); F.all.push(v); (bike ? F.bikes : F.motos).push(v); return v;
  }
  function onMotoJack(v) {
    if (v.mode === 'drive' && v.rider.visible) {
      v.rider.visible = false; v.fs = null; v.mode = 'parked'; v.vx = Math.sin(v.h) * v.vf * 0.3; v.vz = Math.cos(v.h) * v.vf * 0.3; v.vf = 0; v.pg = G.smoothGround(v.x, v.z);
      if (G.carjack && G.carjack.throwDriver) { const P = G.Player, dx = v.x - P.x, dz = v.z - P.z, l = Math.hypot(dx, dz) || 1; G.carjack.throwDriver(v.x + dx / l * 0.6, v.y + 0.3, v.z + dz / l * 0.6, dx / l * 5, dz / l * 5, v); }
      if (G.crime) G.crime(0.6, 'carjack'); G.sfx.play('thud', 0.7);
    }
  }
  function motoHit(v, sp) { // hard crash: rider (player or NPC) flies off, the bike falls over
    if (sp < (v.kind === 'bike' ? 6 : 9)) return;
    const P = G.Player;
    if (v.mode === 'player' && P.vehicle === v) {
      const vx = v.vx, vz = v.vz; G.Veh.exit(v);
      P.exitVehicle({ x: v.x, z: v.z, h: v.h, swim: false }); P.y = v.y + 0.9;
      G.People.startFall(P, vx * 0.9 + Math.sin(v.h) * sp * 0.4, vz * 0.9 + Math.cos(v.h) * sp * 0.4); P.fall.vy = 3 + sp * 0.12; P.fall.lie = 2.4;
      if (G.Health) G.Health.damage(Math.min(70, sp * 2.2), 'moto'); G.shake(0.9); G.sfx.engine(false); G.toast('Caiu da moto!', 1.4);
      v.fallen = 1;
    } else if (v.rider.visible && (v.mode === 'drive' || v.mode === 'parked')) {
      v.rider.visible = false; v.fs = null; v.fallen = 1;
      if (G.carjack && G.carjack.throwDriver) G.carjack.throwDriver(v.x, v.y + 0.8, v.z, Math.sin(v.h) * sp * 0.7, Math.cos(v.h) * sp * 0.7, null, 2.5);
      v.mode = 'parked'; v.pg = G.smoothGround(v.x, v.z);
    }
  }

  // ---------------------------------------------------------------- bus + truck textures
  function canvasPaint(W, H, fn) { const c = G.cv(W, H), g = c.getContext('2d'); fn(g, W, H); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = Math.min(8, G.maxAniso || 4); return t; }
  function glassRect(g, x, y, w, h, dark = '#0e1620') {
    const gr = g.createLinearGradient(x, y, x + w * 0.6, y + h); gr.addColorStop(0, '#3b4b5c'); gr.addColorStop(0.35, dark); gr.addColorStop(0.75, '#1a2632'); gr.addColorStop(1, '#0a0f14');
    g.fillStyle = gr; g.fillRect(x, y, w, h);
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.globalAlpha = 0.18; g.fillStyle = '#cfe6ff'; g.beginPath(); g.moveTo(x + w * 0.15, y); g.lineTo(x + w * 0.45, y); g.lineTo(x + w * 0.15, y + h); g.lineTo(x - w * 0.15, y + h); g.fill(); g.restore();
  }
  function txt(g, s, x, y, size, color, font = 'Anton, Impact, sans-serif', align = 'center') { g.font = size + 'px ' + font; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(s, x, y); }
  const BUS_R = { L: [0, 0, 1024, 240], R: [0, 250, 1024, 240], F: [0, 500, 300, 300], B: [310, 500, 300, 300], roof: [620, 500, 400, 300], dark: [10, 830, 40, 40], chrome: [70, 830, 40, 40], light: [130, 830, 40, 40], red: [190, 830, 40, 40], arch: [250, 830, 40, 40] };
  function busTexture(L) { // L: {main, top, stripe, route, dest}
    return canvasPaint(1024, 1024, (g) => {
      const R = BUS_R;
      const side = (r, front) => { // front: true = front on the left of the image
        const [x0, y0, w, h] = r, V = (v) => y0 + h * (1 - v), U = (u) => x0 + w * (front ? u : 1 - u);
        g.fillStyle = L.top; g.fillRect(x0, y0, w, h);
        g.fillStyle = L.main; g.fillRect(x0, V(0.43), w, V(0) - V(0.43));
        g.fillStyle = L.stripe; g.fillRect(x0, V(0.47), w, V(0.43) - V(0.47)); g.fillRect(x0, V(0.12), w, V(0.09) - V(0.12));
        g.fillStyle = '#2b2d31'; g.fillRect(x0, V(0.05), w, V(0) - V(0.05));
        // windows (pillars every 1.35 m)
        g.fillStyle = '#16191d'; g.fillRect(x0 + 6, V(0.9), w - 12, V(0.5) - V(0.9));
        for (let k = 0; k < 9; k++) { const u0 = 0.035 + k * 0.105, u1 = u0 + 0.095; const a = U(front ? u0 : u1), b = U(front ? u1 : u0); glassRect(g, Math.min(a, b), V(0.885), Math.abs(b - a), V(0.515) - V(0.885)); }
        // texts
        const cx = front ? U(0.42) : x0 + w * 0.36; txt(g, 'SOLMAR', cx + 4, V(0.3), 46, L.logo || '#0d2a4a', undefined, 'right'); txt(g, 'BUS', cx + 10, V(0.3), 46, L.stripe, undefined, 'left');
        txt(g, L.route, front ? U(0.1) : x0 + w * 0.82, V(0.3), 40, L.logo || '#0d2a4a'); txt(g, '10.' + (200 + (L.route.charCodeAt(0) % 90)), U(0.86), V(0.17), 18, '#222', 'Arial, sans-serif');
      };
      side(R.L, true); side(R.R, false);
      { // doors on the right side (image: rear on the left)
        const [x0, y0, w, h] = R.R, V = (v) => y0 + h * (1 - v);
        for (const [u0, u1] of [[0.915, 0.985], [0.47, 0.565]]) { g.fillStyle = '#222'; g.fillRect(x0 + w * u0 - 3, V(0.9), w * (u1 - u0) + 6, V(0.06) - V(0.9)); glassRect(g, x0 + w * u0, V(0.88), w * (u1 - u0) / 2 - 2, V(0.08) - V(0.88)); glassRect(g, x0 + w * (u0 + u1) / 2 + 2, V(0.88), w * (u1 - u0) / 2 - 2, V(0.08) - V(0.88)); }
        g.fillStyle = '#ffffff'; g.fillRect(x0 + w * 0.6, V(0.36), 26, 26); g.fillStyle = '#1b4fa0'; g.fillRect(x0 + w * 0.6 + 3, V(0.36) + 3, 20, 20); txt(g, '♿', x0 + w * 0.6 + 13, V(0.36) + 14, 18, '#fff', 'Arial');
      }
      { // front
        const [x0, y0, w, h] = R.F, V = (v) => y0 + h * (1 - v);
        g.fillStyle = L.main; g.fillRect(x0, y0, w, h); g.fillStyle = L.top; g.fillRect(x0, y0, w, V(0.3) - y0);
        glassRect(g, x0 + 8, V(0.88), w - 16, V(0.33) - V(0.88)); g.fillStyle = '#111'; g.fillRect(x0 + w / 2 - 2, V(0.88), 4, V(0.33) - V(0.88));
        g.fillStyle = '#050505'; g.fillRect(x0 + 10, V(0.975), w - 20, V(0.895) - V(0.975)); txt(g, L.route + '  ' + L.dest, x0 + w / 2, V(0.935), 26, '#ffb000', 'Arial Black, Arial, sans-serif');
        g.fillStyle = '#fff6d8'; g.fillRect(x0 + 18, V(0.2), 58, V(0.12) - V(0.2)); g.fillRect(x0 + w - 76, V(0.2), 58, V(0.12) - V(0.2));
        g.fillStyle = '#ff9a1a'; g.fillRect(x0 + 18, V(0.23), 30, V(0.2) - V(0.23)); g.fillRect(x0 + w - 48, V(0.23), 30, V(0.2) - V(0.23));
        g.fillStyle = '#1b1b1b'; g.fillRect(x0 + 100, V(0.22), w - 200, V(0.1) - V(0.22)); g.fillRect(x0, V(0.07), w, V(0) - V(0.07));
        txt(g, 'SOLMAR', x0 + w / 2, V(0.27), 24, L.stripe);
      }
      { // back
        const [x0, y0, w, h] = R.B, V = (v) => y0 + h * (1 - v);
        g.fillStyle = L.main; g.fillRect(x0, y0, w, h); g.fillStyle = L.top; g.fillRect(x0, y0, w, V(0.5) - y0);
        glassRect(g, x0 + 30, V(0.88), w - 60, V(0.56) - V(0.88)); g.fillStyle = '#050505'; g.fillRect(x0 + 90, V(0.97), w - 180, V(0.9) - V(0.97)); txt(g, L.route, x0 + w / 2, V(0.935), 22, '#ffb000', 'Arial Black, Arial');
        g.fillStyle = '#d0140c'; g.fillRect(x0 + 10, V(0.45), 26, V(0.1) - V(0.45)); g.fillRect(x0 + w - 36, V(0.45), 26, V(0.1) - V(0.45));
        g.fillStyle = '#ffb000'; g.fillRect(x0 + 10, V(0.5), 26, V(0.45) - V(0.5)); g.fillRect(x0 + w - 36, V(0.5), 26, V(0.45) - V(0.5));
        g.fillStyle = '#222'; for (let k = 0; k < 7; k++) g.fillRect(x0 + 70, V(0.42) + k * 12, w - 140, 6);
        g.fillStyle = '#1b1b1b'; g.fillRect(x0, V(0.07), w, V(0) - V(0.07)); g.fillStyle = '#e8e6dc'; g.fillRect(x0 + w / 2 - 34, V(0.14), 68, 20);
      }
      { const [x0, y0, w, h] = R.roof; g.fillStyle = '#d9dadc'; g.fillRect(x0, y0, w, h); g.fillStyle = '#b9bbbf'; g.fillRect(x0 + w * 0.2, y0 + h * 0.25, w * 0.6, h * 0.22); }
      const sw = (r, c) => { g.fillStyle = c; g.fillRect(r[0], r[1], r[2], r[3]); };
      sw(R.dark, '#16171a'); sw(R.chrome, '#c9ccd2'); sw(R.light, '#fff6d8'); sw(R.red, '#d0140c'); sw(R.arch, '#0b0b0b');
    });
  }
  // bus body: 12 m, arches, sloped windshield; everything in one geometry with an atlas
  function busGeo() {
    const s = new T.Shape(), y0 = 0.42;
    s.moveTo(-6, y0); s.lineTo(-3.72, y0); s.absarc(-3.1, 0.5, 0.62, Math.PI, 0, true); s.lineTo(3.08, y0); s.absarc(3.7, 0.5, 0.62, Math.PI, 0, true); s.lineTo(6.0, y0);
    s.lineTo(6.04, 1.15); s.lineTo(5.93, 3.08); s.quadraticCurveTo(5.9, 3.25, 5.7, 3.27); s.lineTo(-5.85, 3.27); s.quadraticCurveTo(-6.0, 3.25, -6.02, 3.08); s.lineTo(-6, y0);
    const eg = new T.ExtrudeGeometry(s, { depth: 2.5, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2, curveSegments: 10 }); eg.translate(0, 0, -1.25); eg.rotateY(-Math.PI / 2);
    const R = BUS_R, W = 1024, H = 1024, yA = 0.38, yB = 3.31, Lh = 6.05, Wh = 1.3;
    const body = uvMap(eg, W, H, (nx, ny, nz, cx, cy, cz) => {
      if (nx > 0.6) return [R.L, (x, y, z) => [(Lh - z) / (2 * Lh), (y - yA) / (yB - yA)]];
      if (nx < -0.6) return [R.R, (x, y, z) => [(z + Lh) / (2 * Lh), (y - yA) / (yB - yA)]];
      if (cy < 1.15 && ny < 0.6 && Math.abs(cz) < 4.5) return [R.arch, null];
      if (nz > 0.5) return [R.F, (x, y) => [(x + Wh) / (2 * Wh), (y - yA) / (yB - yA)]];
      if (nz < -0.5) return [R.B, (x, y) => [(Wh - x) / (2 * Wh), (y - yA) / (yB - yA)]];
      return [R.roof, (x, y, z) => [(x + Wh) / (2 * Wh), (z + Lh) / (2 * Lh)]];
    });
    const parts = [body];
    parts.push(solidUV(xf(new T.BoxGeometry(2.56, 0.3, 0.16), 0, 0.55, 6.06), W, H, R.dark), solidUV(xf(new T.BoxGeometry(2.56, 0.3, 0.16), 0, 0.55, -6.06), W, H, R.dark));
    parts.push(solidUV(xf(new T.BoxGeometry(1.6, 0.32, 2.4), 0, 3.42, -1.0), W, H, R.roof)); // AC unit
    for (const sx of [1, -1]) { parts.push(solidUV(limbGeo([sx * 1.27, 2.9, 5.85], [sx * 1.5, 2.75, 6.25], 0.05), W, H, R.dark), solidUV(xf(new T.BoxGeometry(0.08, 0.45, 0.22), sx * 1.52, 2.45, 6.25), W, H, R.dark)); }
    return merge(parts);
  }
  function limbGeo(a, b, r) { const dir = _v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = dir.length(); dir.normalize(); const g = new T.BoxGeometry(r, len, r); g.applyQuaternion(_q.setFromUnitVectors(UPV, dir)); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return g; }

  // trucks: cab profile + cargo box, atlas texture per livery
  const TR_R = { cabL: [0, 0, 300, 260], cabR: [310, 0, 300, 260], cabF: [620, 0, 260, 260], boxL: [0, 270, 1024, 230], boxR: [0, 510, 1024, 230], boxB: [0, 750, 260, 250], boxF: [270, 750, 260, 250], roof: [540, 750, 200, 120], dark: [760, 760, 40, 40], chrome: [820, 760, 40, 40], light: [880, 760, 40, 40], red: [940, 760, 40, 40], grey: [760, 820, 40, 40] };
  function truckTexture(o) { // o: {cab, box, logo, sub, text1, text2, color}
    return canvasPaint(1024, 1024, (g) => {
      const R = TR_R;
      const cabSide = (r, front) => {
        const [x0, y0, w, h] = r, V = (v) => y0 + h * (1 - v), U = (u) => x0 + w * (front ? u : 1 - u);
        g.fillStyle = o.cab; g.fillRect(x0, y0, w, h); g.fillStyle = '#26282c'; g.fillRect(x0, V(0.12), w, V(0) - V(0.12));
        const a = U(0.12), b = U(0.62); glassRect(g, Math.min(a, b), V(0.92), Math.abs(b - a), V(0.55) - V(0.92));
        g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 3; const dl = U(front ? 0.08 : 0.68), dr = U(front ? 0.68 : 0.08); g.strokeRect(Math.min(dl, dr), V(0.95), Math.abs(dr - dl), V(0.14) - V(0.95));
        g.fillStyle = '#16171a'; g.fillRect(U(0.3) - 12, V(0.5), 24, 8);
        txt(g, o.logo, U(0.35), V(0.32), 26, o.color || '#fff');
      };
      cabSide(R.cabL, true); cabSide(R.cabR, false);
      { const [x0, y0, w, h] = R.cabF, V = (v) => y0 + h * (1 - v); g.fillStyle = o.cab; g.fillRect(x0, y0, w, h); glassRect(g, x0 + 8, V(0.94), w - 16, V(0.56) - V(0.94));
        g.fillStyle = '#1b1b1b'; g.fillRect(x0 + 40, V(0.42), w - 80, V(0.2) - V(0.42)); g.fillStyle = '#8a8d92'; for (let k = 0; k < 5; k++) g.fillRect(x0 + 46, V(0.4) + k * 10, w - 92, 3);
        g.fillStyle = '#fff6d8'; g.fillRect(x0 + 6, V(0.4), 30, V(0.26) - V(0.4)); g.fillRect(x0 + w - 36, V(0.4), 30, V(0.26) - V(0.4)); g.fillStyle = '#1b1b1b'; g.fillRect(x0, V(0.1), w, V(0) - V(0.1)); txt(g, o.logo, x0 + w / 2, V(0.48), 18, o.color || '#fff'); }
      const boxSide = (r, front) => {
        const [x0, y0, w, h] = r, V = (v) => y0 + h * (1 - v), U = (u) => x0 + w * (front ? u : 1 - u);
        g.fillStyle = o.box; g.fillRect(x0, y0, w, h);
        g.fillStyle = 'rgba(0,0,0,.07)'; for (let k = 0; k < 24; k++) g.fillRect(x0 + k * w / 24, y0, 2, h);
        g.fillStyle = o.stripe || o.color; g.fillRect(x0, V(0.12), w, 14); g.fillRect(x0, V(0.95), w, 8);
        txt(g, o.text1, U(0.5), V(0.6), 86, o.color || '#c8102e'); txt(g, o.text2, U(0.5), V(0.32), 34, '#2a2a2a', 'Arial Black, Arial, sans-serif');
        g.fillStyle = '#2b2d31'; g.fillRect(x0, V(0.02), w, V(0) - V(0.02));
      };
      boxSide(R.boxL, true); boxSide(R.boxR, false);
      { const [x0, y0, w, h] = R.boxB, V = (v) => y0 + h * (1 - v); g.fillStyle = o.box; g.fillRect(x0, y0, w, h); g.strokeStyle = '#6b6e73'; g.lineWidth = 4; g.strokeRect(x0 + 8, y0 + 8, w - 16, h - 16); g.beginPath(); g.moveTo(x0 + w / 2, y0 + 8); g.lineTo(x0 + w / 2, y0 + h - 8); g.stroke();
        g.fillStyle = '#8a8d92'; for (const xx of [0.3, 0.7]) g.fillRect(x0 + w * xx - 3, y0 + 14, 6, h - 28); g.fillStyle = '#d0140c'; g.fillRect(x0 + 10, V(0.12), 30, 14); g.fillRect(x0 + w - 40, V(0.12), 30, 14);
        g.fillStyle = '#ffb000'; g.fillRect(x0 + 14, V(0.97), w - 28, 6); txt(g, o.logo, x0 + w / 2, V(0.85), 20, '#333'); }
      { const [x0, y0, w, h] = R.boxF; g.fillStyle = o.box; g.fillRect(x0, y0, w, h); }
      { const [x0, y0, w, h] = R.roof; g.fillStyle = '#d9dadc'; g.fillRect(x0, y0, w, h); }
      const sw = (r, c) => { g.fillStyle = c; g.fillRect(r[0], r[1], r[2], r[3]); };
      sw(R.dark, '#18191c'); sw(R.chrome, '#c9ccd2'); sw(R.light, '#fff6d8'); sw(R.red, '#d0140c'); sw(R.grey, '#5d6066');
    });
  }
  // cab profile (shape x = local z), front at zf, cab length lc, height hc, wheel arch at za
  function cabGeo(zf, lc, hc, za, cabover) {
    const s = new T.Shape(), zb = zf - lc, y0 = 0.62;
    s.moveTo(zb, y0); s.lineTo(za - 0.58, y0); s.absarc(za, 0.55, 0.58, Math.PI, 0, true); s.lineTo(zf - 0.05, y0);
    if (cabover) { s.lineTo(zf, 1.3); s.lineTo(zf - 0.08, hc - 0.2); s.quadraticCurveTo(zf - 0.1, hc, zf - 0.4, hc); }
    else { s.lineTo(zf, 1.3); s.lineTo(zf - 0.12, 1.55); s.lineTo(zf - 0.55, 1.62); s.lineTo(zf - 0.95, hc - 0.12); s.quadraticCurveTo(zf - 1.05, hc, zf - 1.25, hc); }
    s.lineTo(zb + 0.05, hc); s.lineTo(zb, hc - 0.05); s.lineTo(zb, y0);
    const eg = new T.ExtrudeGeometry(s, { depth: 2.3, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2, curveSegments: 8 }); eg.translate(0, 0, -1.15); eg.rotateY(-Math.PI / 2);
    const R = TR_R, yA = y0 - 0.06, yB = hc + 0.06, z0 = zb - 0.06, z1 = zf + 0.06, Wh = 1.21;
    return uvMap(eg, 1024, 1024, (nx, ny, nz, cx, cy, cz) => {
      if (nx > 0.6) return [R.cabL, (x, y, z) => [(z1 - z) / (z1 - z0), (y - yA) / (yB - yA)]];
      if (nx < -0.6) return [R.cabR, (x, y, z) => [(z - z0) / (z1 - z0), (y - yA) / (yB - yA)]];
      if (cy < 1.15 && Math.abs(cz - za) < 0.7 && ny < 0.5) return [R.dark, null];
      if (nz > 0.45) return [R.cabF, (x, y) => [(x + Wh) / (2 * Wh), (y - yA) / (yB - yA)]];
      if (nz < -0.5) return [R.grey, null];
      return [R.roof, (x, y, z) => [(x + Wh) / (2 * Wh), (z - z0) / (z1 - z0)]];
    });
  }
  function cargoGeo(z0, z1, y0, y1, w) {
    const g = xf(new T.BoxGeometry(w, y1 - y0, z1 - z0), 0, (y0 + y1) / 2, (z0 + z1) / 2), R = TR_R, Wh = w / 2;
    return uvMap(g, 1024, 1024, (nx, ny, nz) => {
      if (nx > 0.6) return [R.boxL, (x, y, z) => [(z1 - z) / (z1 - z0), (y - y0) / (y1 - y0)]];
      if (nx < -0.6) return [R.boxR, (x, y, z) => [(z - z0) / (z1 - z0), (y - y0) / (y1 - y0)]];
      if (nz < -0.6) return [R.boxB, (x, y) => [(Wh - x) / w, (y - y0) / (y1 - y0)]];
      if (nz > 0.6) return [R.boxF, (x, y) => [(x + Wh) / w, (y - y0) / (y1 - y0)]];
      return [ny > 0 ? R.roof : R.dark, (x, y, z) => [(x + Wh) / w, (z - z0) / (z1 - z0)]];
    });
  }
  const dk = (g) => solidUV(g, 1024, 1024, TR_R.dark), ch = (g) => solidUV(g, 1024, 1024, TR_R.chrome);
  const LIVERIES = [
    { cab: '#f2f2f2', box: '#f4f4f2', logo: 'TRANSOLMAR', text1: 'TRANSOLMAR', text2: 'ENTREGAS EM TODA A ILHA', color: '#c8102e', stripe: '#c8102e' },
    { cab: '#1b4fa0', box: '#eef1f4', logo: 'FRIGOMAR', text1: 'FRIGOMAR', text2: 'CARNES • FRIOS • LATICÍNIOS', color: '#1b4fa0', stripe: '#1b4fa0' },
    { cab: '#c8102e', box: '#f2c230', logo: 'BOA SAFRA', text1: 'BOA SAFRA', text2: 'HORTIFRUTI DO LITORAL', color: '#0f6e5a', stripe: '#0f6e5a' },
    { cab: '#111317', box: '#e9e4d6', logo: 'SOLMAR LOG', text1: 'SOLMAR LOGÍSTICA', text2: 'CARGA SECA • MUDANÇAS', color: '#ff6a1a', stripe: '#ff6a1a' },
    { cab: '#e8a516', box: '#d98f12', logo: 'PEDREIRA', text1: 'PEDREIRA', text2: 'AREIA E BRITA', color: '#1b1b1b', stripe: '#1b1b1b' },
  ];
  const TEXC = {};
  function truckTex(i) { return TEXC['t' + i] || (TEXC['t' + i] = truckTexture(LIVERIES[i % LIVERIES.length])); }
  function boxTruckGeo() {
    const p = [cabGeo(3.85, 2.15, 2.75, 2.9, false), cargoGeo(-3.85, 1.6, 0.95, 3.55, 2.45)];
    p.push(dk(xf(new T.BoxGeometry(0.9, 0.3, 6.6), 0, 0.72, -0.4)), dk(xf(new T.BoxGeometry(2.4, 0.28, 0.14), 0, 0.5, 3.9)), dk(xf(new T.BoxGeometry(2.4, 0.2, 0.12), 0, 0.62, -3.92)));
    p.push(ch(xf(new T.CylinderGeometry(0.25, 0.25, 0.9, 10), -0.9, 0.78, 0.4, 0, 0, Math.PI / 2)).translate(0, 0, 0)); // fuel tank
    for (const sx of [1, -1]) p.push(dk(limbGeo([sx * 1.18, 2.1, 3.0], [sx * 1.4, 2.0, 3.2], 0.05)), dk(xf(new T.BoxGeometry(0.06, 0.36, 0.2), sx * 1.42, 1.85, 3.2)));
    p.push(dk(xf(new T.BoxGeometry(2.3, 0.5, 0.05), 0, 0.95, -3.0)), dk(xf(new T.BoxGeometry(0.08, 0.7, 1.4), 1.2, 0.85, -1.8)), dk(xf(new T.BoxGeometry(0.08, 0.7, 1.4), -1.2, 0.85, -1.8)));
    return merge(p);
  }
  function dumpGeo() {
    const p = [cabGeo(3.75, 1.95, 2.8, 2.7, true)], flat = (r) => (q) => solidUV(q, 1024, 1024, TR_R[r]), Y = flat('boxF'), GR = flat('grey');
    // tub: sloped sides, ribs, rounded floor, canopy over the cab, tailgate
    const pr = (pts, z0, z1, F2) => { const s = new T.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); const e = new T.ExtrudeGeometry(s, { depth: z1 - z0, bevelEnabled: false }); e.translate(0, 0, z0); return F2(e); };
    for (const sx of [1, -1]) { p.push(pr([[sx * 0.85, 1.1], [sx * 1.2, 1.45], [sx * 1.26, 2.55], [sx * 1.18, 2.55], [sx * 1.12, 1.5], [sx * 0.82, 1.2]].slice()[sx > 0 ? 'slice' : 'reverse'](), -3.75, 1.5, Y)); for (let k = 0; k < 6; k++) p.push(Y(xf(new T.BoxGeometry(0.07, 1.15, 0.1), sx * 1.26, 1.98, -3.6 + k * 0.99, 0, 0, sx * -0.05))); p.push(Y(xf(new T.BoxGeometry(0.12, 0.1, 5.3), sx * 1.24, 2.56, -1.12))); }
    p.push(Y(xf(new T.BoxGeometry(1.75, 0.1, 5.25), 0, 1.15, -1.12)), Y(xf(new T.BoxGeometry(2.44, 1.6, 0.09), 0, 1.95, 1.5, 0.05)), Y(xf(new T.BoxGeometry(2.4, 0.08, 1.35), 0, 2.88, 2.1, -0.06)), Y(xf(new T.BoxGeometry(2.4, 1.35, 0.09), 0, 1.86, -3.78, -0.08)), dk(xf(new T.BoxGeometry(0.1, 1.2, 0.05), 0.6, 1.86, -3.85)), dk(xf(new T.BoxGeometry(0.1, 1.2, 0.05), -0.6, 1.86, -3.85)));
    { const m = new T.PlaneGeometry(2.36, 5.2, 7, 12); m.rotateX(-Math.PI / 2); const a = m.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), z = a.getZ(i); a.setY(i, 0.62 * Math.max(0, 1 - Math.pow(Math.abs(z) / 2.7, 2)) * (1 - Math.pow(x / 1.25, 2) * 0.8) + 0.06 * Math.sin(x * 7 + z * 5) * Math.cos(z * 6)); } m.translate(0, 2.32, -1.12); m.computeVertexNormals(); p.push(GR(m)); }
    p.push(dk(xf(new T.BoxGeometry(0.9, 0.34, 6.9), 0, 0.8, -0.4)), dk(xf(new T.BoxGeometry(2.4, 0.34, 0.16), 0, 0.56, 3.8)), dk(xf(new T.BoxGeometry(2.35, 0.16, 0.12), 0, 0.72, -3.85)), solidUV(xf(new T.BoxGeometry(0.22, 0.12, 0.04), 0.95, 0.74, -3.92), 1024, 1024, TR_R.red), solidUV(xf(new T.BoxGeometry(0.22, 0.12, 0.04), -0.95, 0.74, -3.92), 1024, 1024, TR_R.red));
    for (const sx of [1, -1]) { p.push(dk(limbGeo([sx * 1.18, 2.2, 3.3], [sx * 1.42, 2.1, 3.55], 0.05)), dk(xf(new T.BoxGeometry(0.06, 0.42, 0.22), sx * 1.43, 1.95, 3.55)), dk(xf(new T.BoxGeometry(0.62, 0.06, 2.3), sx * 0.9, 1.08, -1.9))); } p.push(ch(xf(new T.CylinderGeometry(0.27, 0.27, 0.9, 12), -0.95, 0.8, 0.7, Math.PI / 2)), ch(xf(new T.CylinderGeometry(0.07, 0.07, 1.7, 8), 0.95, 2.1, 1.72)));
    return merge(p);
  }
  // farm tractor: narrow bonnet, small steered front wheels, big lugged rears, canopy on a roll frame
  function tractorWheels(R, W, track, rim, lugs) { const P = []; for (const s of [1, -1]) { const x = s * track / 2; P.push(cylX(R - 0.035, R - 0.035, W, 22, x, 0, 0, '#141414'), cylX(R * 0.55, R * 0.55, W + 0.01, 16, x, 0, 0, '#0c0c0c'), cylX(R * 0.52, R * 0.44, 0.03, 16, x + s * (W / 2 - 0.02), 0, 0, rim), cylX(R * 0.17, R * 0.17, 0.1, 10, x + s * W / 2, 0, 0, rim)); for (let i = 0; i < lugs; i++) for (const o of [1, -1]) { const a = ((i + (o > 0 ? 0.5 : 0)) / lugs) * Math.PI * 2, g = new T.BoxGeometry(W * 0.56, 0.05, 0.055); g.rotateY(o * 0.6); g.translate(x + o * W * 0.23, R - 0.03, 0); g.rotateX(a); P.push(col(g, '#1a1a1a')); } } return merge(P); }
  function tractorBody(paint) {
    const K = '#17181a', C = '#c9ccd2', p = [], cream = '#ece6d2';
    const s = new T.Shape(); s.moveTo(-0.15, 0.72); s.lineTo(1.72, 0.76); s.quadraticCurveTo(1.86, 0.95, 1.8, 1.2); s.quadraticCurveTo(1.72, 1.36, 1.5, 1.4); s.lineTo(-0.15, 1.47); s.lineTo(-0.15, 0.72);
    const h = new T.ExtrudeGeometry(s, { depth: 0.46, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 3, curveSegments: 8 }); h.translate(0, 0, -0.23); h.rotateY(-Math.PI / 2); p.push(col(h, paint));
    p.push(box(0.42, 0.44, 0.03, 0, 1.03, 1.87, K)); for (let i = 0; i < 6; i++) p.push(box(0.38, 0.014, 0.035, 0, 0.87 + i * 0.065, 1.875, C)); for (const x of [0.2, -0.2]) p.push(cylZ(0.075, 0.075, 0.05, 12, x, 1.33, 1.76, '#fff6d8')); for (const x of [0.297, -0.297]) for (let i = 0; i < 4; i++) p.push(box(0.012, 0.05, 0.34, x, 0.92 + i * 0.09, 1.2, K)); p.push(box(0.006, 0.06, 1.2, 0.296, 1.33, 0.55, cream), box(0.006, 0.06, 1.2, -0.296, 1.33, 0.55, cream));
    p.push(box(0.4, 0.34, 2.5, 0, 0.62, 0.35, '#2b2d30'), box(0.55, 0.5, 0.9, 0, 0.78, -0.75, '#2b2d30'), box(1.3, 0.14, 0.16, 0, 0.45, 1.28, '#2b2d30'), box(0.6, 0.16, 0.22, 0, 0.72, 1.86, K));
    p.push(tube([0.2, 1.4, 0.95], [0.2, 2.25, 0.95], 0.035, '#4a4c50', 8), tube([0.2, 2.25, 0.95], [0.2, 2.34, 0.88], 0.035, '#4a4c50', 8), cylX(0.001, 0.001, 0.001, 3, 0, 0, 0, K), col(xf(new T.CylinderGeometry(0.06, 0.06, 0.4, 10), 0.2, 1.72, 0.95), '#4a4c50'));
    p.push(box(1.0, 0.06, 1.0, 0, 0.86, -0.28, K), box(0.46, 0.34, 0.1, 0, 1.45, -0.14, K), tube([0, 1.42, -0.18], [0, 1.6, -0.3], 0.022, K)); p.push(col(xf(new T.TorusGeometry(0.19, 0.02, 6, 18), 0, 1.62, -0.31, -1.0), K));
    p.push(box(0.46, 0.1, 0.44, 0, 1.4, -0.82, '#22242a'), box(0.44, 0.36, 0.09, 0, 1.6, -1.04, '#22242a', -0.15), box(0.2, 0.42, 0.24, 0, 1.15, -0.82, K));
    for (const sx of [1, -1]) { // fenders wrap the rear wheels
      for (let i = 0; i < 7; i++) { const a = 0.35 + i * 0.34, r = 0.93; p.push(box(0.46, 0.035, 0.35, sx * 0.78, 0.82 + r * Math.sin(a), -0.85 + r * Math.cos(a), paint, Math.PI / 2 - a)); } p.push(box(0.03, 0.5, 1.1, sx * 0.55, 1.4, -0.85, paint)); p.push(box(0.12, 0.09, 0.05, sx * 0.88, 1.72, -0.05, '#fff6d8'), box(0.12, 0.09, 0.05, sx * 0.88, 1.42, -1.7, '#d0140c'), box(0.4, 0.05, 0.3, sx * 0.62, 0.5, 0.2, K));
      p.push(tube([sx * 0.5, 0.95, -1.3], [sx * 0.52, 2.45, -1.25], 0.034, K), tube([sx * 0.52, 2.45, -1.25], [sx * 0.52, 2.47, 0.1], 0.026, K)); }
    p.push(box(1.24, 0.06, 1.6, 0, 2.52, -0.6, cream), box(1.14, 0.04, 1.5, 0, 2.56, -0.6, cream), box(0.1, 0.08, 0.5, 0, 0.5, -1.55, K), box(0.7, 0.05, 0.05, 0, 0.62, -1.62, K), tube([0.32, 0.62, -1.62], [0.25, 1.0, -1.25], 0.02, C), tube([-0.32, 0.62, -1.62], [-0.25, 1.0, -1.25], 0.02, C));
    return merge(p);
  }
  function makeTractor(x, z, h, paint) {
    const M = mats(), g = new T.Group(), body = new T.Mesh(tractorBody(paint), M.vc), a1 = new T.Mesh(tractorWheels(0.42, 0.24, 1.36, '#ece6d2', 12), M.wheel), a2 = new T.Mesh(tractorWheels(0.82, 0.44, 1.56, '#ece6d2', 14), M.wheel); a1.position.set(0, 0.42, 1.28); a2.position.set(0, 0.82, -0.85); a1.rotation.order = 'YXZ'; a1.kr = 0.5 / 0.42; a2.kr = 0.5 / 0.82; for (const m of [body, a2]) m.castShadow = true; g.add(body, a1, a2); G.scene.add(g);
    const v = { kind: 'tractor', sub: 'tractor', cjType: 'tractor', g, body, axles: [a1, a2], x, z, y: 0, h, vx: 0, vz: 0, vy: 0, vf: 0, steer: 0, spin: 0, wrot: 0, mode: 'parked', nitro: 1, pg: 0, air: 0, pitch: 0, roll: 0, hidden: false, solid: true, noNitro: true, lastH: h, circ: [-0.9, 0.9], cr: 1.0, hl: 1.95, hw: 1.0, mass: 2.9, reach: 1, wb: 2.13, brk: 0.2, exitD: 1.7,
      bbox: [-1, 0.2, -1.9, 1, 2.55, 1.95, 99], maxV: 12.6, maxN: 12.6, acc: 0.16, hpMax: 1500, hp: 1500, vname: 'TRATOR ROCEIRO • 45 km/h', home: [x, z, h] };
    v.wreck = () => wreckMeshes(v); v.ext = updTractor; G.Veh.list.push(v); F.all.push(v); F.tractors.push(v); G.Veh.settle(v); return v;
  }
  function updTractor(v, dt, t, recycle) {
    if (v.mode === 'player') playerDrive(v, dt); else if (Math.abs(v.vx) + Math.abs(v.vz) > 0.05 || v.air > 0 || v.spin) G.Veh._physics(v, dt, 0, 0, true, false);
    drawVeh(v, dt); if (v.mode === 'player' && v.g.visible) v.g.position.y += Math.min(1, Math.abs(v.vf) / 6) * 0.012 * Math.sin((G.clock || t) * 34);
    if (recycle && v.mode !== 'player' && (v.touched || v.burnt)) { const P = G.player; if (Math.hypot(v.x - P.x, v.z - P.z) > 420) { v.x = v.home[0]; v.z = v.home[1]; v.h = v.lastH = v.home[2]; v.hp = v.hpMax; v.burnt = false; v.onFire = 0; restoreMeshes(v); G.Veh.settle(v); } }
  }
  function semiCabGeo() {
    const p = [cabGeo(3.1, 2.25, 3.25, 2.25, true)];
    p.push(solidUV(xf(new T.BoxGeometry(2.3, 0.55, 1.9), 0, 3.5, 1.85, -0.12), 1024, 1024, TR_R.roof)); // roof fairing
    p.push(dk(xf(new T.BoxGeometry(1.0, 0.35, 5.6), 0, 0.85, -0.3)), dk(xf(new T.BoxGeometry(2.45, 0.32, 0.16), 0, 0.6, 3.15)), ch(xf(new T.CylinderGeometry(0.7, 0.7, 0.12, 14), 0, 1.08, -1.6)));
    for (const sx of [1, -1]) { p.push(ch(xf(new T.CylinderGeometry(0.28, 0.28, 1.1, 12), sx * 0.95, 0.85, 0.35, Math.PI / 2, 0, 0))); p.push(ch(xf(new T.CylinderGeometry(0.08, 0.08, 2.2, 8), sx * 1.05, 2.6, 0.75))); p.push(dk(xf(new T.BoxGeometry(0.6, 0.12, 1.4), sx * 0.85, 1.25, -1.95))); p.push(dk(xf(new T.BoxGeometry(0.06, 0.4, 0.22), sx * 1.4, 2.2, 2.85))); }
    return merge(p);
  }
  function trailerGeo() { // trailer-local: kingpin at z=+5.4, length 12.6 (z -6.9 .. 5.7)
    const p = [cargoGeo(-6.9, 5.7, 1.3, 4.05, 2.55)];
    p.push(dk(xf(new T.BoxGeometry(1.1, 0.25, 12.2), 0, 1.15, -0.6)), dk(xf(new T.BoxGeometry(2.4, 0.5, 0.1), 0, 1.0, -6.95)));
    for (const sx of [1, -1]) p.push(dk(xf(new T.BoxGeometry(0.1, 1.05, 0.1), sx * 0.8, 0.6, 3.2)), dk(xf(new T.BoxGeometry(0.06, 0.55, 2.4), sx * 1.22, 1.05, -5.0)));
    return merge(p);
  }

  // ---------------------------------------------------------------- big vehicles
  const ROUTES = [ // right-turn loops on the city grid (node indices), bus livery
    { i0: 3, j0: 3, i1: 8, j1: 9, L: { main: '#f2c230', top: '#f7f7f2', stripe: '#0f6e5a', route: '321', dest: 'CENTRO', logo: '#0d2a4a' } },
    { i0: 8, j0: 2, i1: 11, j1: 12, L: { main: '#f2c230', top: '#f7f7f2', stripe: '#c8102e', route: '505', dest: 'ORLA', logo: '#0d2a4a' } },
    { i0: 1, j0: 5, i1: 6, j1: 13, L: { main: '#f4f4f0', top: '#f4f4f0', stripe: '#1b4fa0', route: '118', dest: 'RODOVIÁRIA', logo: '#1b4fa0' } },
  ];
  function makeBig(sub, idx) {
    const M = mats(), g = new T.Group(); let body, tex, v;
    const common = { x: 0, z: 0, y: 0, h: 0, vx: 0, vz: 0, vy: 0, vf: 0, steer: 0, spin: 0, wrot: 0, mode: 'drive', nitro: 1, pg: 0, air: 0, pitch: 0, roll: 0, hidden: true, solid: true, noNitro: true, lastH: 0 };
    if (sub === 'bus') {
      tex = busTexture(ROUTES[idx].L);
      body = new T.Mesh(busGeo(), new T.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.2, envMapIntensity: 1.1 }));
      const a1 = new T.Mesh(axleGeo('truck', 2.08), M.wheel), a2 = new T.Mesh(axleGeo('truck', 2.08, true), M.wheel); a1.position.set(0, 0.5, 3.7); a2.position.set(0, 0.5, -3.1);
      g.add(body, a1, a2);
      v = Object.assign(common, { kind: 'bus', sub, cjType: 'bus', g, body, axles: [a1, a2], route: ROUTES[idx], circ: [-4.6, -1.55, 1.55, 4.6], cr: 1.3, hl: 6.05, hw: 1.3, mass: 8.5, reach: 6, wb: 6.8, brk: 0.16, vname: 'ÔNIBUS SOLMAR • 100 km/h', exitD: 2.2, bbox: [-1.3, 0.4, -6.05, 1.3, 3.3, 6.05, 1.75], maxV: 28.4, maxN: 28.4, acc: 0.15, hpMax: 2600, hp: 2600 });
    } else if (sub === 'box') {
      tex = truckTex(idx);
      body = new T.Mesh(boxTruckGeo(), new T.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.2 }));
      const a1 = new T.Mesh(axleGeo('truck', 1.98), M.wheel), a2 = new T.Mesh(axleGeo('truck', 1.98, true), M.wheel); a1.position.set(0, 0.5, 2.9); a2.position.set(0, 0.5, -1.8);
      g.add(body, a1, a2);
      v = Object.assign(common, { kind: 'truck', sub, cjType: 'box', g, body, axles: [a1, a2], circ: [-2.6, 0, 2.6], cr: 1.3, hl: 3.9, hw: 1.25, mass: 6.4, reach: 3, wb: 4.7, brk: 0.14, vname: 'CAMINHÃO BAÚ • 110 km/h', exitD: 2.2, bbox: [-1.25, 0.5, -3.9, 1.25, 3.55, 3.9, 1.95], maxV: 31.2, maxN: 31.2, acc: 0.14, hpMax: 2000, hp: 2000 });
    } else if (sub === 'dump') { // loaded tipper: short cab, steel tub full of gravel, two rear axles
      tex = truckTex(4);
      body = new T.Mesh(dumpGeo(), new T.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.25 }));
      const a1 = new T.Mesh(axleGeo('truck', 1.98), M.wheel), a2 = new T.Mesh(axleGeo('truck', 1.98, true), M.wheel), a3 = new T.Mesh(a2.geometry, M.wheel); a1.position.set(0, 0.5, 2.7); a2.position.set(0, 0.5, -1.35); a3.position.set(0, 0.5, -2.45);
      g.add(body, a1, a2, a3);
      v = Object.assign(common, { kind: 'truck', sub, cjType: 'box', g, body, axles: [a1, a2, a3], circ: [-2.6, 0, 2.6], cr: 1.32, hl: 3.9, hw: 1.27, mass: 11, reach: 3, wb: 4.6, brk: 0.12, exitD: 2.2, vname: 'BASCULANTE CARREGADO • 105 km/h', bbox: [-1.27, 0.5, -3.9, 1.27, 2.9, 3.9, 1.95], maxV: 29.6, maxN: 29.6, acc: 0.12, hpMax: 2600, hp: 2600 });
    } else { // semi tractor + trailer
      tex = truckTex(idx);
      const mat = new T.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.25 });
      body = new T.Mesh(semiCabGeo(), mat);
      const a1 = new T.Mesh(axleGeo('truck', 2.0), M.wheel), a2 = new T.Mesh(axleGeo('truck', 2.0, true), M.wheel); a1.position.set(0, 0.5, 2.25); a2.position.set(0, 0.5, -1.9);
      g.add(body, a1, a2);
      const tg = new T.Group(), tb = new T.Mesh(trailerGeo(), mat), ta = new T.Mesh(axleGeo('truck', 2.0, true), M.wheel), tb2 = new T.Mesh(axleGeo('truck', 2.0, true), M.wheel);
      ta.position.set(0, 0.5, -4.6); tb2.position.set(0, 0.5, -5.85); tb.castShadow = true; tg.add(tb, ta, tb2); G.scene.add(tg);
      v = Object.assign(common, { kind: 'truck', sub, cjType: 'semi', g, body, axles: [a1, a2], circ: [-1.6, 1.6], cr: 1.3, hl: 3.2, hw: 1.25, mass: 14, reach: 3, wb: 4.2, brk: 0.1, vname: 'CARRETA • 110 km/h', exitD: 2.2, bbox: [-1.25, 0.5, -3.2, 1.25, 3.7, 3.2, 1.95], maxV: 31, maxN: 31, acc: 0.1, hpMax: 2200, hp: 2200 });
      const tr = { kind: 'trailer', sub: 'trailer', g: tg, body: tb, axles: [ta, tb2], x: 0, z: 0, y: 0, h: 0, vx: 0, vz: 0, vy: 0, vf: 0, spin: 0, wrot: 0, mode: 'parked', hidden: true, solid: true, noEnter: true,
        circ: [-5.2, -2.6, 0, 2.6, 4.6], cr: 1.3, hl: 6.4, hw: 1.3, mass: 14, reach: 7, bbox: [-1.3, 0.4, -6.9, 1.3, 4.05, 5.7, 99], hpMax: 2200, hp: 2200, dmgParent: v, ext: updTrailer, cab: v };
      v.trailer = tr; G.Veh.list.push(tr); F.all.push(tr);
    }
    body.castShadow = true; body.receiveShadow = true; G.scene.add(g); g.visible = false;
    v.ext = sub === 'bus' ? updBus : updTruck; v.onCarjack = () => onBigJack(v); v.wreck = () => wreckMeshes(v);
    G.Veh.list.push(v); F.all.push(v); (sub === 'bus' ? F.buses : F.trucks).push(v); return v;
  }
  function onBigJack(v) {
    v.fs = null; v.hs = null;
    if (v.mode !== 'drive') return;
    v.mode = 'parked'; v.vx = v.vz = 0; v.vf = 0; v.pg = G.smoothGround(v.x, v.z); v.air = 0;
    const D = G.carjackTypes[v.cjType].door, c = Math.cos(v.h), s = Math.sin(v.h), lx = D[0] + Math.sign(D[0]) * 1.2, lz = D[1], x = v.x + lx * c + lz * s, z = v.z - lx * s + lz * c;
    if (G.carjack && G.carjack.throwDriver) G.carjack.throwDriver(x, v.y + 0.6, z, Math.sign(D[0]) * c * 4, -Math.sign(D[0]) * s * 4, v);
    if (G.crime) G.crime(0.7, 'carjack'); G.sfx.play('door', 0.9);
  }
  function wreckMeshes(v) {
    const M = mats();
    v.g.traverse((m) => { if (m.isMesh) m.material = M.burnt; });
    if (v.trailer) v.trailer.g.traverse((m) => { if (m.isMesh) m.material = M.burnt; });
    if (v.rider) v.rider.visible = false;
  }

  // ---------------------------------------------------------------- city-grid path follower (motos + buses)
  const LANE = 4, STOPD = 10;
  const node = (i, j) => [G.X0 + i * G.S, G.Z0 + j * G.S];
  const okN = (i, j) => i >= 0 && i < G.NX && j >= 0 && j < G.NZ;
  const dirsAt = (i, j, prev) => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => okN(i + a, j + b) && !(prev && a === -prev[0] && b === -prev[1]));
  function gS(i, j, d) { const [ax, az] = node(i, j); return { t: 'S', i, j, d, ax, az, len: G.S - 2 * STOPD }; }
  function gC(sg, pick) {
    const d = sg.d, ni = sg.i + d[0], nj = sg.j + d[1], [bx, bz] = node(ni, nj), r = [-d[1], d[0]], r2 = [-pick[1], pick[0]];
    const p0 = [bx - d[0] * STOPD + r[0] * LANE, bz - d[1] * STOPD + r[1] * LANE], p2 = [bx + pick[0] * STOPD + r2[0] * LANE, bz + pick[1] * STOPD + r2[1] * LANE];
    const same = pick[0] === d[0] && pick[1] === d[1], p1 = same ? [(p0[0] + p2[0]) / 2, (p0[1] + p2[1]) / 2] : [bx + r[0] * LANE + r2[0] * LANE, bz + r[1] * LANE + r2[1] * LANE];
    const len = (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + Math.hypot(p2[0] - p1[0], p2[1] - p1[1])) * (same ? 1 : 0.88);
    return { t: 'C', i: ni, j: nj, d: pick, from: d, p0, p1, p2, len, turn: same ? 0 : (d[0] * pick[1] - d[1] * pick[0]) };
  }
  function gPos(sg, s, lat) { // → [x, z, h]
    if (sg.t === 'S') { const d = sg.d, r = [-d[1], d[0]], k = STOPD + s; return [sg.ax + d[0] * k + r[0] * lat, sg.az + d[1] * k + r[1] * lat, Math.atan2(d[0], d[1])]; }
    const t = clamp(s / sg.len, 0, 1), u = 1 - t;
    const x = u * u * sg.p0[0] + 2 * u * t * sg.p1[0] + t * t * sg.p2[0], z = u * u * sg.p0[1] + 2 * u * t * sg.p1[1] + t * t * sg.p2[1];
    const dx = 2 * u * (sg.p1[0] - sg.p0[0]) + 2 * t * (sg.p2[0] - sg.p1[0]), dz = 2 * u * (sg.p1[1] - sg.p0[1]) + 2 * t * (sg.p2[1] - sg.p1[1]);
    return [x, z, Math.atan2(dx, dz)];
  }
  // advance a follower {sg, s}; chooser(i,j,d) → next direction at the node
  function gAdvance(f, ds, chooser) {
    f.s += ds;
    while (f.s >= f.sg.len) {
      const over = f.s - f.sg.len;
      if (f.sg.t === 'S') { const ni = f.sg.i + f.sg.d[0], nj = f.sg.j + f.sg.d[1]; f.sg = gC(f.sg, chooser(ni, nj, f.sg.d)); }
      else f.sg = gS(f.sg.i, f.sg.j, f.sg.d);
      f.s = over; f.stopDone = false;
    }
  }
  const randomChooser = (i, j, d) => { const o = dirsAt(i, j, d); const st = o.find((q) => q[0] === d[0] && q[1] === d[1]); return st && Math.random() < 0.55 ? st : o[(Math.random() * o.length) | 0] || [-d[0], -d[1]]; };
  // what is ahead of v within dist along its heading, in a corridor of half-width tol (offset side metres to the right)
  function aheadDist(v, dist, tol, side = 0) {
    const fx = Math.sin(v.h), fz = Math.cos(v.h), rx = -fz, rz = fx; let best = dist;
    const test = (ox, oz, hl, hw, skip) => {
      if (skip) return; const dx = ox - v.x, dz = oz - v.z; if (Math.abs(dx) > dist + 8 || Math.abs(dz) > dist + 8) return;
      const f = dx * fx + dz * fz - (hl || 0) - (v.hl || 1); if (f < -0.5 || f > best) return;
      const sd = dx * rx + dz * rz - side; if (Math.abs(sd) > tol + (hw || 0.9)) return; best = Math.max(0, f);
    };
    for (const o of G.Veh.list) { if (o === v || o === v.trailer || o.hidden || (!o.solid && o.kind !== 'car')) continue; test(o.x, o.z, o.hl || 2.3, o.hw || 0.95, false); }
    const P = G.Player; if (P && !P.vehicle) test(P.x, P.z, 0.3, 0.3, false);
    for (const p of G.peds) { if (p.mode === 'off' || p.hidden || p.dead) continue; test(p.x, p.z, 0.3, 0.3, false); }
    return best;
  }

  // ---------------------------------------------------------------- placement
  function camFwd() { const y = G.cam ? G.cam.yaw : 0; return [Math.sin(y), Math.cos(y)]; }
  function farFromOthers(x, z, r) { for (const o of G.Veh.list) if (!o.hidden && Math.abs(o.x - x) < r && Math.abs(o.z - z) < r) return false; return true; }
  function placeMotoTraffic(v, near) {
    const P = G.player, [fx, fz] = camFwd();
    for (let k = 0; k < 40; k++) {
      const i = (Math.random() * G.NX) | 0, j = (Math.random() * G.NZ) | 0, ds = dirsAt(i, j); if (!ds.length) continue;
      const sg = gS(i, j, ds[(Math.random() * ds.length) | 0]), s = Math.random() * sg.len, [x, z, h] = gPos(sg, s, LANE), dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz);
      if (near ? d > 240 || d < 25 : d < 110 || d > 320) continue;
      if (!near && (dx * fx + dz * fz) / d > 0.35 && d < 220) continue;
      if (!farFromOthers(x, z, 9)) continue;
      v.fs = { sg, s, lat: LANE, latT: LANE, pass: 0 }; v.x = x; v.z = z; v.h = v.lastH = h; v.y = G.ground(x, z); v.mode = 'drive'; v.hidden = false; v.fallen = 0; v.vf = 12 + Math.random() * 4; v.vx = v.vz = v.vy = 0; v.spin = 0; v.air = 0;
      v.rider.visible = true; v.g.visible = true; v.hp = v.hpMax; v.burnt = false; v.onFire = 0; restoreMeshes(v); return true;
    }
    v.hidden = true; v.g.visible = false; return false;
  }
  function placeMotoParked(v) { // at a curb near the player
    const P = G.player;
    for (let k = 0; k < 40; k++) {
      const vert = Math.random() < 0.5; let x, z, h;
      if (vert) { const i = (Math.random() * G.NX) | 0, sd = Math.random() < 0.5 ? 1 : -1; x = G.X0 + i * G.S + sd * 7.2; z = G.Z0 + 18 + Math.random() * (G.ZMAX - G.Z0 - 36); h = sd > 0 ? Math.PI * 0.75 : -Math.PI * 0.25; if (Math.abs(((z - G.Z0) % G.S) - G.S / 2) > 30) continue; }
      else { const j = (Math.random() * G.NZ) | 0, sd = Math.random() < 0.5 ? 1 : -1; z = G.Z0 + j * G.S + sd * 7.2; x = G.X0 + 18 + Math.random() * (G.XMAX - G.X0 - 36); h = sd > 0 ? Math.PI * 0.25 : -Math.PI * 0.75; if (Math.abs(((x - G.X0) % G.S) - G.S / 2) > 30) continue; }
      const d = Math.hypot(x - P.x, z - P.z); if (d < 120 || d > 300 || !farFromOthers(x, z, 5) || G.pushOut({ x, z }, 0.6, 0.5)) continue;
      parkAt(v, x, z, h); return true;
    }
    return false;
  }
  function parkAt(v, x, z, h) { v.x = x; v.z = z; v.h = v.lastH = h; v.y = G.ground(x, z); v.pg = G.smoothGround(x, z); v.mode = 'parked'; v.hidden = false; v.fs = null; v.vf = v.vx = v.vz = v.vy = 0; v.spin = 0; v.air = 0; v.fallen = 0; if (v.rider) v.rider.visible = false; v.g.visible = true; v.hp = v.hpMax; v.burnt = false; v.onFire = 0; restoreMeshes(v); }
  function restoreMeshes(v) { if (!v._mats) return; let i = 0; v.g.traverse((m) => { if (m.isMesh) m.material = v._mats[i++]; }); if (v.trailer && v.trailer._mats) { let k = 0; v.trailer.g.traverse((m) => { if (m.isMesh) m.material = v.trailer._mats[k++]; }); } }
  function saveMats(v) { v._mats = []; v.g.traverse((m) => { if (m.isMesh) v._mats.push(m.material); }); }

  // bus: put it on its loop, at a perimeter straight far from the player
  function busLoopDir(R, i, j, d) {
    if (j === R.j0 && i < R.i1 && i >= R.i0) return [1, 0];
    if (i === R.i1 && j < R.j1 && j >= R.j0) return [0, 1];
    if (j === R.j1 && i > R.i0 && i <= R.i1) return [-1, 0];
    if (i === R.i0 && j > R.j0 && j <= R.j1) return [0, -1];
    // off the loop: head back toward it
    const o = dirsAt(i, j, d); let best = o[0], bs = 1e9;
    for (const q of o) { const ni = i + q[0], nj = j + q[1], dd = Math.min(Math.abs(ni - R.i0), Math.abs(ni - R.i1)) + Math.min(Math.abs(nj - R.j0), Math.abs(nj - R.j1)) + (ni < R.i0 || ni > R.i1 || nj < R.j0 || nj > R.j1 ? 4 : 0); if (dd < bs) { bs = dd; best = q; } }
    return best || [-d[0], -d[1]];
  }
  function loopEdges(R) { const E = []; for (let i = R.i0; i < R.i1; i++) E.push([i, R.j0, [1, 0]]); for (let j = R.j0; j < R.j1; j++) E.push([R.i1, j, [0, 1]]); for (let i = R.i1; i > R.i0; i--) E.push([i, R.j1, [-1, 0]]); for (let j = R.j1; j > R.j0; j--) E.push([R.i0, j, [0, -1]]); return E; }
  function placeBus(v, far) {
    const R = v.route, E = loopEdges(R), P = G.player;
    for (let k = 0; k < 30; k++) {
      const [i, j, d] = E[(Math.random() * E.length) | 0], sg = gS(i, j, d), s = Math.random() * sg.len * 0.3, [x, z, h] = gPos(sg, s, LANE), dd = Math.hypot(x - P.x, z - P.z);
      if (far && dd < 160 && k < 25) continue; if (!farFromOthers(x, z, 12) && k < 25) continue;
      v.fs = { sg, s, lat: LANE, latT: LANE, dwell: 0, stopDone: false }; v.x = x; v.z = z; v.h = v.lastH = h; v.y = G.ground(x, z); v.mode = 'drive'; v.hidden = false; v.vf = 8; v.vx = v.vz = v.vy = 0; v.spin = 0; v.air = 0; v.hp = v.hpMax; v.burnt = false; v.onFire = 0; restoreMeshes(v); return true;
    }
    return false;
  }
  // stops: middle of every 2nd perimeter block of each loop (shared shelters when loops overlap)
  const stopKey = (i, j, d) => i + ',' + j + ',' + d[0] + ',' + d[1];
  const STOPS = new Map();
  function buildStops() {
    for (const R of ROUTES) loopEdges(R).forEach(([i, j, d], n) => { if (n % 2) return; const k = stopKey(i, j, d); if (STOPS.has(k)) return; const sg = gS(i, j, d), s = sg.len * 0.55, [x, z, h] = gPos(sg, s, 10.9); STOPS.set(k, { i, j, d, s, x, z, h }); });
    F.stops = [...STOPS.values()]; G.busStops = F.stops; // [{x,z,h}] h = heading of the road lane; shelter opens to the road (left of h)
    // shelters merged into one mesh (one draw call) with a small atlas
    const tex = canvasPaint(512, 256, (g) => {
      g.fillStyle = '#3c4147'; g.fillRect(0, 0, 64, 64); g.fillStyle = 'rgba(190,215,230,.6)'; g.fillRect(64, 0, 64, 64); g.fillStyle = '#7a5a3a'; g.fillRect(128, 0, 64, 64); g.fillStyle = '#e8e8e8'; g.fillRect(192, 0, 64, 64);
      // sign "PONTO DE ÔNIBUS"
      g.fillStyle = '#1b4fa0'; g.fillRect(256, 0, 256, 128); g.fillStyle = '#fff'; g.fillRect(266, 10, 70, 70); txt(g, '🚌', 301, 47, 50, '#1b4fa0', 'Arial'); txt(g, 'PONTO', 420, 40, 40, '#fff'); txt(g, 'DE ÔNIBUS', 420, 88, 30, '#fff'); txt(g, '321 • 505 • 118', 384, 116, 18, '#f2c230', 'Arial Black, Arial');
      // ad panel
      const gr = g.createLinearGradient(0, 128, 256, 256); gr.addColorStop(0, '#ff7a3d'); gr.addColorStop(1, '#c2185b'); g.fillStyle = gr; g.fillRect(0, 128, 256, 128); txt(g, 'GUARANÁ', 128, 170, 40, '#fff'); txt(g, 'SOLMAR', 128, 214, 40, '#ffd27a'); txt(g, 'gelado é outra coisa', 128, 244, 14, '#fff', 'Arial');
      g.fillStyle = '#111'; g.fillRect(256, 128, 256, 128); txt(g, 'BEM-VINDO', 384, 175, 36, '#7dff9a'); txt(g, 'A SOLMAR CITY', 384, 215, 30, '#fff');
    });
    const RG = { metal: [0, 0, 64, 64], glass: [64, 0, 64, 64], wood: [128, 0, 64, 64], white: [192, 0, 64, 64], sign: [256, 0, 256, 128], ad: [0, 128, 256, 128], ad2: [256, 128, 256, 128] };
    const S2 = (g, r) => solidUV(g, 512, 256, r), face = (g, r, axis) => uvMap(g, 512, 256, (nx, ny, nz) => (Math.abs(nz) > 0.6 ? [r, (x, y) => [nz > 0 ? (x + 2.0) / 3.2 : (1.2 - x) / 3.2, (y - 0.4) / 1.6]] : [RG.metal, null]));
    const parts = [];
    for (const st of F.stops) {
      // shelter-local: x along the curb, z toward the road (+z opens to the road), y up
      const L = [];
      L.push(S2(xf(new T.BoxGeometry(4.2, 0.08, 1.9), 0, 2.55, 0.1, 0.06), 512, 256, RG.metal));
      for (const sx of [-1.9, 1.9]) L.push(S2(xf(new T.BoxGeometry(0.08, 2.5, 0.08), sx, 1.25, -0.7), RG.metal), S2(xf(new T.BoxGeometry(0.08, 2.5, 0.08), sx, 1.25, 0.8), RG.metal));
      L.push(face(xf(new T.BoxGeometry(3.2, 1.6, 0.04), -0.4, 1.2, -0.72), RG.ad), S2(xf(new T.BoxGeometry(0.04, 1.6, 1.4), 1.9, 1.2, 0.05), RG.glass));
      L.push(S2(xf(new T.BoxGeometry(2.6, 0.08, 0.42), -0.3, 0.5, -0.45), RG.wood), S2(xf(new T.BoxGeometry(0.08, 0.5, 0.3), -1.4, 0.25, -0.45), RG.metal), S2(xf(new T.BoxGeometry(0.08, 0.5, 0.3), 0.8, 0.25, -0.45), RG.metal));
      // sign pole at the curb
      L.push(S2(xf(new T.CylinderGeometry(0.04, 0.04, 2.9, 6), 2.6, 1.45, 1.2), RG.metal));
      L.push(uvMap(xf(new T.BoxGeometry(0.05, 0.55, 1.1), 2.6, 2.6, 1.2), 512, 256, (nx) => (Math.abs(nx) > 0.6 ? [RG.sign, (x, y, z) => [nx > 0 ? (1.75 - z) / 1.1 : (z - 0.65) / 1.1, (y - 2.325) / 0.55]] : [RG.metal, null])));
      const g = merge(L), y = G.ground(st.x, st.z);
      // world: shelter +z points to the road = -right of the lane heading → rotate so local +z = (-rx,-rz) where r = right of h
      const rx = -Math.cos(st.h), rz = Math.sin(st.h), yaw = Math.atan2(-rx, -rz);
      g.rotateY(yaw); g.translate(st.x, y, st.z); parts.push(g);
      const c = Math.cos(yaw), s = Math.sin(yaw); void c; void s;
      G.addCol(st.x - 0.6, st.x + 0.6, st.z - 0.6, st.z + 0.6, 3, false); // small: the back panel area
    }
    if (parts.length) { const m = new T.Mesh(merge(parts), new T.MeshStandardMaterial({ map: tex, roughness: 0.5, metalness: 0.3 })); m.castShadow = true; m.receiveShadow = true; G.scene.add(m); F.shelterMesh = m; }
  }

  // truck on a highway polyline
  function hwyRoads() { return (G.World && G.World.roads || []).filter((r) => r.type === 'hwy' && r.P && r.P.length > 2); }
  function placeTruck(v) {
    const W = hwyRoads(), P = G.player, S = G.Veh._seg; if (!W.length || !S) return false;
    for (let k = 0; k < 40; k++) {
      const r = W[(Math.random() * W.length) | 0], c = S.wcum(r), L = c[c.length - 1], sAbs = 60 + Math.random() * (L - 120), [x, z] = S.wAt(r, sAbs), d = Math.hypot(x - P.x, z - P.z);
      if ((d < 160 || d > 900) && k < 36) continue;
      const dir = Math.random() < 0.5 ? 1 : -1;
      v.hs = { r, dir, s: dir > 0 ? sAbs : L - sAbs, len: L }; v.mode = 'drive'; v.hidden = false; v.vf = 19 + Math.random() * 3; v.vx = v.vz = v.vy = 0; v.spin = 0; v.air = 0; v.hp = v.hpMax; v.burnt = false; v.onFire = 0; restoreMeshes(v);
      hwyPose(v); v.lastH = v.h; if (v.trailer) { v.trailer.hidden = false; v.trailer.hp = v.trailer.hpMax; v.trailer.burnt = false; } return true;
    }
    return false;
  }
  function placeTruckParked(v) { // at the kerb of the industrial district when the player is around
    const P = G.player, W = G.World, q = W && W.zone && W.zone.industrial; if (!q || v.trailer || P.x < q.x0 - 200 || P.x > q.x1 + 200 || P.z < q.z0 - 200 || P.z > q.z1 + 200) return false; const S = G.Veh._seg;
    for (let k = 0; k < 40; k++) {
      const r = W.roads[(Math.random() * W.roads.length) | 0]; if (r.type === 'hwy' || !r.P || r.P.length < 2) continue; const m = r.P[r.P.length >> 1]; if (m[0] < q.x0 - 60 || m[0] > q.x1 + 60 || m[1] < q.z0 - 60 || m[1] > q.z1 + 60) continue;
      const c = S.wcum(r), L = c[c.length - 1]; if (L < 40) continue; const [x0, z0, , dx, dz] = S.wAt(r, 15 + Math.random() * (L - 30)), l = Math.hypot(dx, dz) || 1, fx = dx / l, fz = dz / l, off = (r.w || 8) / 2 - 1.35, x = x0 - fz * off, z = z0 + fx * off, d = Math.hypot(x - P.x, z - P.z); if (d < 70 || d > 380 || !farFromOthers(x, z, 9)) continue;
      if ([-3.2, -1.6, 0, 1.6, 3.2].some((o) => G.pushOut({ x: x + fx * o, z: z + fz * o }, 1.25, G.ground(x, z) + 0.4))) continue;
      v.x = x; v.z = z; v.h = v.lastH = Math.atan2(fx, fz); v.hs = null; v.hp = v.hpMax; v.burnt = false; v.onFire = 0; restoreMeshes(v); G.Veh.settle(v); v.y = G.smoothGround(x, z); return true;
    }
    return false;
  }
  function hwyAt(hs, s, lane) { // → [x, y, z, h]
    const S = G.Veh._seg, sAbs = hs.dir > 0 ? s : hs.len - s, [x, z, y, dx, dz] = S.wAt(hs.r, clamp(sAbs, 0, hs.len)), fx = dx * hs.dir, fz = dz * hs.dir, l = Math.hypot(fx, fz) || 1;
    return [x - fz / l * lane, y, z + fx / l * lane, Math.atan2(fx, fz)];
  }
  function hwyPose(v) {
    const [x, y, z, h] = hwyAt(v.hs, v.hs.s, 3.6), [, y2] = hwyAt(v.hs, v.hs.s + 3, 3.6);
    v.x = x; v.y = y + 0.12; v.z = z; v.h = h; v.pitch = -Math.atan2(y2 - y, 3); v.pg = v.y;
    if (v.trailer) { const t = v.trailer, [kx, ky, kz] = hwyAt(v.hs, v.hs.s - 1.6, 3.6), [cx, cy, cz] = hwyAt(v.hs, v.hs.s - 7.0, 3.6), th = Math.atan2(kx - cx, kz - cz); t.h = th; t.x = kx - Math.sin(th) * 5.4; t.z = kz - Math.cos(th) * 5.4; t.y = (ky + cy) / 2 + 0.12; t.pitch = -Math.atan2(ky - cy, 5.4); }
  }

  // ---------------------------------------------------------------- updates
  const inViewDist = (v, d) => { const P = G.player; return Math.abs(v.x - P.x) < d && Math.abs(v.z - P.z) < d; };
  function drawVeh(v, dt) {
    const yawRate = G.angD(v.lastH, v.h) / Math.max(dt, 1e-3); v.lastH = v.h;
    const vis = !v.hidden && inViewDist(v, v.kind === 'moto' || v.kind === 'bike' ? 260 : 520); v.g.visible = vis;
    v.wrot += (v.vf || 0) * dt / (WR[v.sub] || 0.5);
    if (!vis) return;
    if (v.kind === 'moto' || v.kind === 'bike') {
      let leanT = clamp(-(v.vf || 0) * yawRate / 9.8, -0.8, 0.8); if (Math.abs(v.vf || 0) < 1.5 && v.mode !== 'drive') leanT = v.mode === 'player' ? 0.08 : -0.13; // kickstand
      if (v.fallen) leanT = 1.42 * Math.sign(v.lean || 1);
      v.lean += (leanT - v.lean) * Math.min(1, dt * (v.fallen ? 4 : 5));
      const zr = AXR[v.sub], a = -v.wh, s = Math.sin(a), c = Math.cos(a), oy = zr * s, oz = zr * (1 - c);
      v.g.position.set(v.x + Math.sin(v.h) * oz, v.y + oy + (v.fallen ? 0.12 : 0), v.z + Math.cos(v.h) * oz);
      v.g.rotation.set(a + (v.pitch || 0) * 0.5, v.h, v.lean, 'YXZ');
      v.rw.rotation.x = v.wrot; v.fw.rotation.x = v.wrot; v.steerM.rotation.y = v.fallen ? 0.5 : -clamp(v.steer || 0, -0.6, 0.6) * (v.mode === 'player' ? 1 : 0.6);
    } else {
      v.g.position.set(v.x, v.y, v.z); v.g.rotation.set(v.pitch || 0, v.h, v.roll || 0, 'YXZ');
      for (const a of v.axles) a.rotation.x = v.wrot * (a.kr || 1); if (v.kind === 'tractor') v.axles[0].rotation.y = v.mode === 'player' ? v.steer || 0 : 0;
    }
  }
  function playerDrive(v, dt) {
    const inp = G.inp; if (G.vtestThr) { inp.thr = G.vtestThr; inp.nitro = !!QS.get('vnitro'); inp.steer = +(QS.get('vsteer') || 0); }
    const two = v.kind === 'moto' || v.kind === 'bike', nitro = !v.noNitro && !two && inp.nitro; if (two && inp.my < -0.4 && (inp.b.a || inp.nitro)) inp.thr = 1; if (two && v.wh > 0.05) inp.steer *= 1 - Math.min(0.6, v.wh * 0.7);
    if (v.onFire) { G.Veh._physics(v, dt, 0, inp.steer, inp.hb, false); return; }
    G.Veh._physics(v, dt, inp.thr, inp.steer, inp.hb, nitro); G.sfx.horn(inp.horn && v.kind !== 'bike');
    if (v.kind === 'bike') { G.sfx.engine(false); return; }
    const sp = Math.abs(v.vf), big = v.kind === 'bus' || v.kind === 'truck' || v.kind === 'tractor', top = big ? (v.maxV || 26) : 40, rpm = v.kind === 'moto' ? Math.min(1, ((sp % 14) / 14) * 0.7 + 0.3) : Math.min(1, sp / top);
    G.sfx.engine(true, big ? rpm * 0.5 : rpm, Math.max(0, inp.thr), 'car');
  }
  // Wheelie: EMPINAR button, or pull the stick back while on the gas. The front lifts, floats near the balance point,
  // comes down when you let go (or brake), and slaps the ground. In "Realista" there is no safety net: past the balance point you loop out.
  function wheelie(v, dt) {
    const I = G.inp, aid = G.CFG && G.CFG.aid !== undefined ? G.CFG.aid : 1, sp = v.vf, gas = Math.max(0, I.thr), n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n, power = v.sub === 'sport' ? 1.15 : v.sub === 'fan' ? 0.9 : 0.95, BAL = 1.0; // rad
    const ask = v.air > 0.3 ? 0 : (I.nitro ? 1 : I.my < -0.4 && gas > 0.5 ? Math.min(1, (-I.my - 0.4) / 0.45) : 0) * clamp((sp - 0.8) / 2.5, 0, 1), was = v.wh;
    for (let i = 0; i < n; i++) {
      // with the aid on, the front rises to ~47° and hovers there; without it you balance on the throttle yourself
      const held = aid < 2 && ask > 0, pull = held ? Math.max(0, 0.82 * ask * power - v.wh) * 13 + 5.6 * clamp(1 - v.wh / BAL, 0.12, 1) - v.whv * 3.4 : ask * power * 8.2 * (0.55 + 0.45 * gas), grav = 5.6 * clamp(1 - v.wh / BAL, aid < 2 ? 0.12 : -0.8, 1); v.whv += (pull - grav - (I.thr < -0.1 || I.hb ? 11 : 0) - (I.my > 0.5 ? 5 : 0) - v.whv * 3) * h; v.wh += v.whv * h;
      if (v.wh <= 0) { if (v.whv < -1.1 && was > 0.25) { G.sfx.play('land', Math.min(1, -v.whv * 0.3)); G.shake(Math.min(0.35, -v.whv * 0.1)); } v.wh = 0; v.whv = Math.max(0, v.whv); }
    }
    if (v.wh > 0.25 && sp > 2) { v.whD = (v.whD || 0) + sp * dt; v.whT = (v.whT || 0) + dt; }
    else if (v.wh < 0.08) { if (v.whT > 1.8 && v.whD > 12) { const m = Math.round(v.whD); G.addMoney(Math.min(600, m * 3), 'EMPINOU ' + m + ' m! +$' + Math.min(600, m * 3)); } v.whD = v.whT = 0; }
    if (v.wh > 1.4) { v.wh = 0; v.whv = 0; v.whD = v.whT = 0; v.vx *= 0.4; v.vz *= 0.4; motoHit(v, 11); } // over the back
  }
  function updMoto(v, dt, t, recycle) {
    const P = G.player;
    if (v.hidden) { v.g.visible = false; if (recycle) respawnMoto(v); return; }
    if (v.mode === 'player') {
      playerDrive(v, dt);
      wheelie(v, dt); if (v.mode !== 'player') { drawVeh(v, dt); return; }
      v.fallen = 0;
    } else if (v.mode === 'drive' && v.fs) {
      npcMoto(v, dt, t);
    } else {
      // free physics (parked / knocked over); motos stay put unless pushed
      if (Math.abs(v.vx) + Math.abs(v.vz) > 0.05 || v.air > 0 || v.spin) G.Veh._physics(v, dt, 0, 0, true, false);
      v.wh *= 0.9; if (v.rider.visible && v.mode !== 'player') motoHit(v, 99);
      if (v.mode === 'npc' || v.mode === 'police') v.mode = 'parked';
    }
    drawVeh(v, dt);
    if (recycle && v.mode !== 'player' && !(G.Player && G.Player.vehicle === v)) {
      const d = Math.hypot(v.x - P.x, v.z - P.z);
      if (d > (v.kind === 'bike' ? 520 : 360) && G.lastCar !== v) respawnMoto(v);
    }
  }
  function respawnMoto(v) {
    if (v.kind === 'bike') { parkBikeHome(v); return; }
    const nT = F.motos.filter((o) => o.mode === 'drive' && !o.hidden).length;
    if (nT < NMOTO_T) placeMotoTraffic(v, false); else if (!placeMotoParked(v)) { v.hidden = true; v.g.visible = false; }
  }
  function npcMoto(v, dt, t) {
    const f = v.fs, sg = f.sg;
    let want = sg.t === 'C' ? (sg.turn ? 8 : 15) : v.sub === 'sport' ? 19 : 15.5;
    // traffic lights at the end of a straight (rebels run the red)
    if (sg.t === 'S') {
      const left = sg.len - f.s; f.latT = left < 14 ? LANE : f.latT;
      if (left < 24 && !v.rebel) { const st = G.lightState(sg.d[1] !== 0, t, sg.i + sg.d[0], sg.j + sg.d[1]); if (st === 'r' || (st === 'y' && left > 7)) want = Math.min(want, Math.max(0, (left - 1.2) * 0.9)); }
      // weave: something slow in our lane → slip into the corridor next to the centre line
      const inLane = aheadDist(v, 22, 0.45, LANE - f.lat);
      if (inLane < 20 && left > 18) { const cor = aheadDist(v, 26, 0.35, 1.55 - f.lat); if (cor > 22) { f.latT = 1.55; f.pass = 2.5; } }
      if (f.pass > 0) { f.pass -= dt; if (f.pass <= 0 && aheadDist(v, 10, 0.5, LANE - f.lat) > 9) f.latT = LANE; else if (f.pass <= 0) f.pass = 0.5; }
    } else f.latT = LANE;
    const blk = aheadDist(v, 16, 0.38, 0); if (blk < 16) want = Math.min(want, Math.max(0, (blk - 2.5) * 1.3));
    v.stun = Math.max(0, (v.stun || 0) - dt); if (v.stun > 0) want = 0;
    v.vf += clamp(want - v.vf, -14 * dt, 4.5 * dt);
    f.lat += clamp(f.latT - f.lat, -2.2 * dt, 2.2 * dt);
    gAdvance(f, v.vf * dt, randomChooser);
    const lat = f.sg.t === 'S' ? f.lat : LANE, [x, z, h] = gPos(f.sg, f.s, lat);
    v.steer = clamp(G.angD(v.h, h) * 6, -0.5, 0.5);
    v.x = x; v.z = z; v.h = h + (f.latT !== f.lat && f.sg.t === 'S' ? Math.sign(f.latT - f.lat) * -0.12 : 0); v.y = G.ground(x, z);
    v.vx = Math.sin(v.h) * v.vf; v.vz = Math.cos(v.h) * v.vf; v.wh = 0;
    // run over peds / knock the player
    if (v.vf > 4) { for (const p of G.peds) if (Math.abs(p.x - v.x) < 1.4 && Math.abs(p.z - v.z) < 1.4 && !(p.fall || p.dead) && p.hit) p.hit(v.vx, v.vz); }
  }
  // buses run the real avenues, right lane, and pull in at the shelters of pedlife.js
  let BR = null; const pontos = new Map();
  function busRoads() { if (BR) return BR; const S = G.Veh._seg; if (!S || !G.World) return []; BR = G.World.roads.filter((r) => r.P && r.P.length > 6 && !r.local && r.w >= 9 && S.wcum(r)[r.P.length - 1] > 320); return BR; }
  function stopsOf(r) { let L = pontos.get(r); if (L) return L; L = []; pontos.set(r, L); const c = G.Veh._seg.wcum(r); for (const st of (G.PedLife && G.PedLife.stops) || []) { let b = null, bd = r.w / 2 + 8; for (let i = 1; i < r.P.length; i++) { const A = r.P[i - 1], B = r.P[i], dx = B[0] - A[0], dz = B[1] - A[1], l2 = dx * dx + dz * dz || 1, f = clamp(((st.x - A[0]) * dx + (st.z - A[1]) * dz) / l2, 0, 1), d = Math.hypot(A[0] + dx * f - st.x, A[1] + dz * f - st.z); if (d < bd) { bd = d; const l = Math.sqrt(l2), side = ((st.x - A[0]) * -dz + (st.z - A[1]) * dx) / l; b = { s: c[i - 1] + l * f, side: Math.sign(side) }; } } if (b) L.push(b); } return L; }
  function placeBusReal(v) {
    const W = busRoads(), P = G.player, S = G.Veh._seg; if (!W.length) return false;
    for (let k = 0; k < 60; k++) { const r = W[(Math.random() * W.length) | 0], c = S.wcum(r), L = c[c.length - 1], a = 40 + Math.random() * (L - 80), [x, z] = S.wAt(r, a), d = Math.hypot(x - P.x, z - P.z); if (d < 170 || (d > 750 && k < 45) || !farFromOthers(x, z, 14)) continue; const dir = Math.random() < 0.5 ? 1 : -1;
      v.hs = { r, dir, s: dir > 0 ? a : L - a, len: L, dwell: 0, feito: null }; v.fs = null; v.mode = 'drive'; v.hidden = false; v.vf = 9; v.vx = v.vz = v.vy = 0; v.spin = 0; v.air = 0; v.hp = v.hpMax; v.burnt = false; v.onFire = 0; restoreMeshes(v); hwyPose(v); v.lastH = v.h; return true; }
    return false;
  }
  function npcBusReal(v, dt) { const hs = v.hs; let want = 12.5;
    if (hs.dwell > 0) { hs.dwell -= dt; want = 0; if (hs.dwell <= 0 && inViewDist(v, 60)) G.sfx.play('door', 0.4); }
    else for (const st of stopsOf(hs.r)) { if (st === hs.feito || st.side !== hs.dir) continue; const to = (hs.dir > 0 ? st.s : hs.len - st.s) - hs.s; if (to > -1 && to < 34) { want = Math.min(want, Math.max(0.7, to * 0.42)); if (to < 0.8) { hs.dwell = 5 + Math.random() * 4; hs.feito = st; want = 0; if (inViewDist(v, 60)) G.sfx.play('door', 0.4); } } }
    const blk = aheadDist(v, 26, 0.7, 0); if (blk < 26) want = Math.min(want, Math.max(0, (blk - 3) * 0.8));
    v.vf = Math.max(0, v.vf + clamp(want - v.vf, -6 * dt, 1.7 * dt)); hs.s += v.vf * dt;
    if (hs.s > hs.len - 22) { const P = G.player; if (Math.hypot(v.x - P.x, v.z - P.z) > 130) { if (!placeBusReal(v)) v.hidden = true; return; } hs.s = hs.len - 22; v.vf = 0; } // end of the line: waits there while someone is looking
    hwyPose(v); v.vx = Math.sin(v.h) * v.vf; v.vz = Math.cos(v.h) * v.vf; if (v.vf > 3) for (const p of G.peds) if (Math.abs(p.x - v.x) < 3 && Math.abs(p.z - v.z) < 3 && !(p.fall || p.dead) && p.hit && Math.hypot(p.x - v.x, p.z - v.z) < 2.4) p.hit(v.vx, v.vz);
  }
  function updBus(v, dt, t, recycle) {
    if (v.hidden) { if (recycle) placeBusReal(v); v.g.visible = false; return; }
    if (v.mode === 'player') playerDrive(v, dt);
    else if (v.mode === 'drive' && v.hs) npcBusReal(v, dt);
    else { if (Math.abs(v.vx) + Math.abs(v.vz) > 0.05 || v.air > 0 || v.spin) G.Veh._physics(v, dt, 0, 0, true, false); resume(v, dt); }
    drawVeh(v, dt);
    if (recycle && v.mode === 'parked' && !v.burnt && !(G.Player && G.Player.vehicle === v)) { const P = G.player; if (Math.hypot(v.x - P.x, v.z - P.z) > 380) placeBusReal(v); }
    if (recycle && v.mode === 'drive' && Math.hypot(v.x - G.player.x, v.z - G.player.z) > 900) placeBusReal(v);
    if (v.mode === 'drive' && v.hs) { v.semSair = v.vf < 0.15 && !(v.hs.dwell > 0) ? (v.semSair || 0) + dt : 0; const d = Math.hypot(v.x - G.player.x, v.z - G.player.z), vs = G.Traffic && G.Traffic.visivel; if (v.semSair > 26 && d > 45 && (d > 110 || !vs || !vs(v.x, v.y, v.z))) { v.semSair = 0; placeBusReal(v); } }
    if (recycle && v.burnt) { const P = G.player; if (Math.hypot(v.x - P.x, v.z - P.z) > 450) placeBusReal(v); }
  }
  function npcBus(v, dt, t) {
    const f = v.fs, sg = f.sg, R = v.route;
    let want = sg.t === 'C' ? (sg.turn ? 5.5 : 11) : 12, latT = LANE;
    if (f.dwell > 0) { f.dwell -= dt; want = 0; latT = 5.4; if (f.dwell <= 0) { f.stopDone = true; G.sfx.play && inViewDist(v, 60) && G.sfx.play('door', 0.4); } }
    else if (sg.t === 'S') {
      const st = STOPS.get(stopKey(sg.i, sg.j, sg.d));
      if (st && !f.stopDone) { const to = st.s - f.s; if (to < 30 && to > -2) { latT = 5.4; want = Math.min(want, Math.max(0.6, to * 0.45)); if (to < 0.7) { f.dwell = 6 + Math.random() * 3; want = 0; if (inViewDist(v, 60)) G.sfx.play('door', 0.4); } } }
      else if (st && f.stopDone && f.s - st.s < 18) latT = lerp(5.4, LANE, clamp((f.s - st.s) / 18, 0, 1));
      const left = sg.len - f.s; if (left < 26) { const ls = G.lightState(sg.d[1] !== 0, t, sg.i + sg.d[0], sg.j + sg.d[1]); if (ls === 'r' || (ls === 'y' && left > 9)) want = Math.min(want, Math.max(0, (left - 1.5) * 0.6)); }
    }
    const blk = aheadDist(v, 22, 0.6, 0); if (blk < 22) want = Math.min(want, Math.max(0, (blk - 3) * 0.9));
    v.vf += clamp(want - v.vf, -7 * dt, 2.2 * dt); if (want === 0 && v.vf < 0.3) v.vf = Math.max(0, v.vf - dt);
    f.lat += clamp(latT - f.lat, -0.9 * dt, 0.9 * dt);
    gAdvance(f, v.vf * dt, (i, j, d) => busLoopDir(R, i, j, d));
    const lat = f.sg.t === 'S' ? f.lat : LANE, [x, z, h] = gPos(f.sg, f.s, lat);
    v.x = x; v.z = z; v.h = h; v.y = G.smoothGround(x, z); v.vx = Math.sin(h) * v.vf; v.vz = Math.cos(h) * v.vf; v.pitch *= 0.9;
    if (v.vf > 3) for (const p of G.peds) if (Math.abs(p.x - v.x) < 3 && Math.abs(p.z - v.z) < 3 && !(p.fall || p.dead) && p.hit && Math.hypot(p.x - v.x, p.z - v.z) < 2.4) p.hit(v.vx, v.vz);
  }
  function updTruck(v, dt, t, recycle) {
    const P = G.player;
    if (v.hidden) { v.g.visible = false; if (v.trailer) v.trailer.g.visible = false; if (recycle && Math.random() < 0.25) { if (!placeTruckParked(v) && !placeTruck(v)) v.hidden = true; } return; }
    if (v.mode === 'player') { playerDrive(v, dt); trailerFollow(v); }
    else if (v.mode === 'drive' && v.hs) {
      const hs = v.hs; let want = 21;
      const blk = aheadDist(v, 34, 0.8, 0); if (blk < 34) want = Math.min(want, Math.max(0, (blk - 4) * 0.8));
      v.vf += clamp(want - v.vf, -6 * dt, 1.6 * dt); hs.s += v.vf * dt;
      if (hs.s > hs.len - 30) { if (!placeTruck(v)) { v.hidden = true; return; } }
      hwyPose(v); v.vx = Math.sin(v.h) * v.vf; v.vz = Math.cos(v.h) * v.vf;
      if (v.trailer) { const tr = v.trailer; tr.vx = Math.sin(tr.h) * v.vf; tr.vz = Math.cos(tr.h) * v.vf; tr.vf = v.vf; }
      if (v.vf > 3) for (const p of G.peds) if (Math.abs(p.x - v.x) < 3 && Math.abs(p.z - v.z) < 3 && !(p.fall || p.dead) && p.hit) p.hit(v.vx, v.vz);
    } else { if (Math.abs(v.vx) + Math.abs(v.vz) > 0.05 || v.air > 0 || v.spin) G.Veh._physics(v, dt, 0, 0, true, false); trailerFollow(v); resume(v, dt); }
    drawVeh(v, dt);
    if (v.trailer) { const tr = v.trailer; tr.wrot = v.wrot; tr.g.visible = v.g.visible; if (tr.g.visible) { tr.g.position.set(tr.x, tr.y, tr.z); tr.g.rotation.set(tr.pitch || 0, tr.h, 0, 'YXZ'); for (const a of tr.axles) a.rotation.x = v.wrot; } }
    if (recycle && v.mode !== 'player' && !(G.Player && G.Player.vehicle === v) && Math.hypot(v.x - P.x, v.z - P.z) > (v.hs ? 1000 : 480)) { if (placeTruckParked(v)) return; if (!placeTruck(v)) { v.hidden = true; if (v.trailer) v.trailer.hidden = true; } }
  }
  function trailerFollow(v) { // articulated: the trailer pivots on the fifth wheel (1.6 m behind the tractor centre)
    const tr = v.trailer; if (!tr) return;
    const hx = v.x - Math.sin(v.h) * 1.6, hz = v.z - Math.cos(v.h) * 1.6;
    tr.h = Math.atan2(hx - tr.x, hz - tr.z); tr.x = hx - Math.sin(tr.h) * 5.4; tr.z = hz - Math.cos(tr.h) * 5.4;
    tr.y = G.smoothGround(tr.x, tr.z) * 0.5 + v.y * 0.5; tr.pitch = 0; tr.vx = v.vx; tr.vz = v.vz; tr.vf = v.vf;
  }
  function resume(v, dt) { // bumped NPC bus / truck: the driver carries on after a moment (unless jacked / burning)
    if (v.mode !== 'parked' || (!v.fs && !v.hs) || v.onFire || v.burnt) { v.bumpT = 0; return; }
    v.bumpT = (v.bumpT || 0) + dt; if (v.bumpT > 3 && Math.hypot(v.vx, v.vz) < 1) { v.mode = 'drive'; v.vf = 0; v.bumpT = 0; }
  }
  function updTrailer(tr) { /* positioned by its tractor (updTruck) */ if (tr.cab && tr.cab.hidden) tr.hidden = true; }

  // bikes: rental station on the calçadão
  const BIKE_HOME = [];
  function parkBikeHome(v) { const i = F.bikes.indexOf(v), hpos = BIKE_HOME[i] || BIKE_HOME[0]; if (!hpos) return; parkAt(v, hpos[0], hpos[1], hpos[2]); }

  // ---------------------------------------------------------------- HUD label + camera for big vehicles
  const LABEL = { moto: 'SUBIR NA MOTO', bike: 'PEGAR A BIKE', tractor: 'SUBIR NO TRATOR', bus: 'DIRIGIR O ÔNIBUS', truck: 'DIRIGIR O CAMINHÃO' };
  function hudLabel() {
    const P = G.Player; if (!P || P.vehicle || G.actLabel) return;
    const v = G.Veh.nearest(P.x, P.z, 5.5); if (!v || !LABEL[v.kind]) return;
    G.actLabel = LABEL[v.kind];
  }
  // camera: pull back for long vehicles (game.js frames cars at 8.5 m)
  let camK = 1;
  function camFix() {
    const P = G.Player, v = P && P.vehicle, want = v && v.camK ? v.camK : v && (v.kind === 'bus' || v.kind === 'truck') ? (v.trailer ? 2.05 : v.kind === 'bus' ? 1.7 : 1.4) : 1;
    camK += (want - camK) * 0.08; if (Math.abs(camK - 1) < 0.01 || QS.get('shot')) return;
    const c = G.camera, tgt = _v2.set(v ? v.x : P.x, (v ? v.y : P.y) + 1.9 + (camK - 1) * 1.6, v ? v.z : P.z);
    c.position.sub(tgt).multiplyScalar(camK).add(tgt); c.position.y += (camK - 1) * 1.4; c.lookAt(tgt);
  }

  // ---------------------------------------------------------------- module
  G.register({
    name: 'vfleet', label: 'Chamando os motoboys e os ônibus…',
    init() {
      if (!G.Veh || !G.Veh._physics) { console.warn('vfleet: vehicles.js hooks missing'); return; }
      mats();
      // parked hero motos next to the spawn + bike station on the calçadão
      const m1 = makeMoto('fan', 393.9, 23, 0, 'parked'), m2 = makeMoto('sport', 393.9, 28.5, 0, 'parked'); [m1, m2].forEach((v) => parkAt(v, v.x, v.z, Math.PI * 0.08));
      for (let k = 0; k < NMOTO_T; k++) { const v = makeMoto(k === 3 ? 'sport' : 'fan', 0, 0, 0, 'drive'); placeMotoTraffic(v, true); }
      for (let k = 0; k < NBIKE; k++) { BIKE_HOME.push([421.2, -30 + k * 1.1, Math.PI / 2 + 0.25]); const v = makeMoto(k > 2 ? 'bmx' : 'bike', 0, 0, 0, 'parked'); parkBikeHome(v); }
      F.stops = []; // the old shelters stood on a grid that no longer exists; pedlife.js owns the real ones
      for (let k = 0; k < NBUS; k++) { const v = makeBig('bus', k); if (!placeBus(v, false)) v.hidden = true; }
      for (let k = 0; k < NTRUCK; k++) { const v = makeBig(['box', 'semi', 'dump', 'semi', 'box', 'dump'][k], k % 4); if (!placeTruck(v)) v.hidden = true; }
      { // tractors: golf course, central park, a farm track
        const W = G.World, at = []; for (const id of ['golfe', 'parque']) { const q = W && W.zone && W.zone[id]; if (q) at.push([(q.x0 * 2 + q.x1) / 3, (q.z0 + q.z1 * 2) / 3]); } const dr = W && W.roads && W.roads.find((q) => q.type === 'dirt' && q.P.length > 6); if (dr) at.push(dr.P[dr.P.length >> 1]); const roc = W && (W.zones || []).find((q) => q.kind === 'farms' || q.kind === 'favela'); if (!dr) at.push(roc ? [(roc.x0 + roc.x1) / 2, (roc.z0 + roc.z1) / 2] : [-2300, 1000]);
        at.forEach(([x, z], i) => { const p = G.Veh.freeGround(x, z, 2.4, i > 1 ? 8 : 0); if (p) makeTractor(p[0], p[1], 0.8 + i * 1.7, ['#d9531e', '#2f6fb0', '#b3261e'][i]); }); }
      for (const v of F.all) saveMats(v);
      G.noReflect = G.noReflect || []; for (const v of F.all) G.noReflect.push(v.g);
      // render wrapper: camera pull-back for buses / trucks
      const base = G.render; G.render = () => { camFix(); if (base) base(); else G.renderer.render(G.scene, G.camera); };
      // test hook
      const vt = QS.get('vtest');
      if (vt) {
        const P = G.Player, v = vt === 'bus' ? F.buses[0] : vt === 'truck' ? F.trucks.find((q) => q.sub === 'box') : vt === 'semi' ? F.trucks.find((q) => q.sub === 'semi') : vt === 'tractor' ? F.tractors[0] : vt === 'dump' ? F.trucks.find((q) => q.sub === 'dump') : vt === 'bmx' ? F.bikes[3] : vt === 'bike' ? F.bikes[0] : F.motos.find((q) => q.sub === (vt === 'sport' ? 'sport' : 'fan'));
        if (v) { if (v.hidden) { v.hidden = false; if (v.trailer) v.trailer.hidden = false; } if (v.mode === 'drive') v.mode = 'parked'; v.x = P.x - 4; v.z = P.z + 4; if (v.kind === 'bus' || v.kind === 'truck') { v.x = 393; v.z = 140; v.h = Math.PI; if (v.trailer) { v.trailer.x = v.x; v.trailer.z = v.z + 7; trailerFollow(v); } } v.y = G.ground(v.x, v.z); v.pg = G.smoothGround(v.x, v.z); G.Veh.enter(v); P.enterVehicle(v); G.vtestV = v; if (QS.get('vthr')) G.vtestThr = +QS.get('vthr'); }
      }
    },
    update(dt, t) {
      if (!G.Veh || !G.Veh._physics) return;
      hudLabel();
    },
  });
  F.kit = { xf, col, box, cylZ, cylX, ball, limb, tube, merge, mats, wheelGeo, saveMats, restoreMeshes, wreckMeshes }; F.makeTractor = makeTractor; // [frota]
  F.makeMoto = makeMoto; F.makeBig = makeBig; F.placeTruck = placeTruck; F.placeBus = placeBus;
})();

// ============================================================================
// SOLMAR CITY — bairros.js (owner: lead)
// Fills the generated streets of world.js with buildings, lot by lot along every
// street, in the style of each district:
//   quebrada   small wooden houses with porch, yard, chain-link fence, garage; dead
//              ends, gang corners, court, sneakers on the wires (gang territory)
//   popular    row houses, bars, water tanks      bairro   houses with garden + garage
//   centro     mid/high rises with shops          industrial  warehouses, yards, tanks
// plus Parque Central (lake, paths, playground, court) and the golf course.
// Buildings and roofs of a district = 2–3 draw calls visible from afar; small things
// (fences, porches, plants…) live in 220 m chunks that only exist near the camera.
// ============================================================================
(function () {
  const G = window.G, T = G.T, DS = G.Dist, W = G.World;
  const R = () => DS.R(), pick = (a) => DS.pick(a), rr = (a, b) => DS.rr(a, b);
  const Y = 0.25; // sidewalk / lot level
  const WOOD = ['#8fb5a8', '#d9c9a0', '#a9b98a', '#9fb0c4', '#d8a58c', '#c9c2b2', '#b7a3b8', '#e3d9c0', '#7f9a78', '#c98f6a', '#93a8b0', '#dcc37a'];
  const PAINT = ['#e8d36a', '#7fb3d5', '#e59866', '#f5b7b1', '#82e0aa', '#f4f4f0', '#f0b27a', '#bb8fce', '#73c6b6', '#f7dc6f', '#e6b0aa', '#aed6f1', '#d9774a', '#c0504d', '#5d9bd1', '#f2f2e8'];
  const WARM = ['#f2e2c4', '#efd9a8', '#f4f0e6', '#cfe3e0', '#f3c9b8', '#e9e4da', '#b9d4c4', '#f6e7cf', '#e8dcc8', '#dfe6e8', '#f4d58d'];
  const CITY = ['#e8e2d6', '#d9d0bd', '#efe6cf', '#c9d3d6', '#e3d3b4', '#d2dcd8', '#f2ede2', '#e6d2b0', '#bcc8cc', '#ecdcc0', '#d8d2c6', '#c8d8e0', '#f0c8a8', '#b98d6d', '#a9b4b8'];
  const ROOF = ['#9e4b2c', '#a8472a', '#b5532d', '#8a5a3c', '#7b4a34'], SHING = ['#4c4a48', '#5d534b', '#6b5a4c', '#3f4a52', '#6a4038', '#52594a'];
  const CARC = ['#c0392b', '#2c3e50', '#ecf0f1', '#1f6f8b', '#7d7d7d', '#e0b03a', '#2f6b3a', '#141414'];
  const chunks = new Map();
  const chunk = (x, z, hide = 330) => { const C = 260, i = Math.floor(x / C), j = Math.floor(z / C), k = i + '_' + j + '_' + hide; let d = chunks.get(k); if (!d) chunks.set(k, (d = DS.district('q' + k, { x0: i * C, x1: (i + 1) * C, z0: j * C, z1: (j + 1) * C, hide }))); return d; };
  const far = {}; // district buildings
const farOf = (q, x, z) => { const mx = (q.x0 + q.x1) / 2, big = (q.x1 - q.x0) * (q.z1 - q.z0) > 420000, e = big && x > mx, k = q.id + (e ? '_l' : ''); return far[k] || (far[k] = DS.district(k, { x0: e ? mx : q.x0, x1: big && !e ? mx : q.x1, z0: q.z0, z1: q.z1, far: true, farD: 2800, hide: 620 })); };

  // lot-local frame: u along the street, v away from it (0 = back edge of the sidewalk)
  const frame = (x, z, ry) => { const c = Math.cos(ry), s = Math.sin(ry); return (u, v) => [x + u * c - v * s, z - u * s - v * c]; }; // ry = facing the street
  // is this rectangle free: dry, inside the same district, clear of every street, the metro pillars and other lots
  function lotFree(P, w, d, q) {
    for (let u = -w / 2; u <= w / 2 + 0.01; u += w / 4) for (let v = 0.4; v <= d + 0.01; v += d / 4) {
      const [x, z] = P(u, v); if (q && !(x > q.x0 - 2 && x < q.x1 + 2 && z > q.z0 - 2 && z < q.z1 + 2)) return false;
      if (W.blocked(x, z, -14)) return false; const r = G.roadAt(x, z); if (r && r.d < r.o.w / 2 + (r.o.sw || 0) - 0.1) return false;
      const t = G.railAt(x, z); if (t && t.d < 5) return false; for (const c of W.culs) if (Math.abs(c.x - x) < 13 && Math.abs(c.z - z) < 13 && Math.hypot(c.x - x, c.z - z) < 12.7) return false;
      if (z > 1040 && x > -740 && x < 0 && Math.abs(G.terrain(x, z)) > 0.35) return false;
      const o = W.zoneAt(x, z); if (o && o.own) return false; }
    const c = P(0, d / 2), a = P(0, 0), ry = Math.atan2(a[0] - c[0], a[1] - c[1]); return DS.occFree(c[0], c[1], w - 0.6, d - 0.6, ry);
  }
  DS.frame = frame; DS.lotFree = lotFree;
  const mark = DS.lotMark = (P, w, d) => { const c = P(0, d / 2), a = P(0, 0), ry = Math.atan2(a[0] - c[0], a[1] - c[1]); DS.occMark(c[0], c[1], w - 0.4, d - 0.4, ry); };

  // ---------------------------------------------------------------- small parts
  function fence(d, a, b, h, y = 0) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.6) return; const g = new T.PlaneGeometry(L, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * L / 1.6, uv.getY(i) * h / 1.6); DS.xf(g, (a[0] + b[0]) / 2, y + h / 2, (a[1] + b[1]) / 2, Math.atan2(-(b[1] - a[1]), b[0] - a[0])); d.fence.push(g); fcol(a, b, y + h); }
  function fcol(a, b, h) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.abs(a[0] - b[0]) < 0.5 || Math.abs(a[1] - b[1]) < 0.5 ? 1 : Math.max(1, Math.ceil(L / 3)); for (let k = 0; k < n; k++) { const x0 = a[0] + (b[0] - a[0]) * k / n, x1 = a[0] + (b[0] - a[0]) * (k + 1) / n, z0 = a[1] + (b[1] - a[1]) * k / n, z1 = a[1] + (b[1] - a[1]) * (k + 1) / n; G.addCol(Math.min(x0, x1) - 0.08, Math.max(x0, x1) + 0.08, Math.min(z0, z1) - 0.08, Math.max(z0, z1) + 0.08, h, false); } }
  function wall(d, a, b, h, col, t = 0.18) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.5) return; DS.box(d.vc, L, h, t, (a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, Math.atan2(-(b[1] - a[1]), b[0] - a[0]), col); fcol(a, b, h); }
  const slab = (d, P, u, v, w, dd, ry, col, h = 0.03, base = Y) => { const [x, z] = P(u, v); DS.box(d.vc, w, h + base, dd, x, 0, z, ry, col); DS.pad(x, z, w, dd, ry, base + h); };
  function car(d, x, z, ry, y = Y) { const c = pick(CARC); DS.box(d.vc, 1.8, 0.62, 4.3, x, y + 0.32, z, ry, c); DS.box(d.vc, 1.55, 0.55, 2.2, x - Math.sin(ry) * 0.2, y + 0.94, z - Math.cos(ry) * 0.2, ry, '#1a2228'); DS.box(d.vc, 1.5, 0.06, 1.9, x - Math.sin(ry) * 0.2, y + 1.49, z - Math.cos(ry) * 0.2, ry, c); for (const [u, v] of [[-0.8, 1.35], [0.8, 1.35], [-0.8, -1.35], [0.8, -1.35]]) DS.cyl(d.vc, 0.33, 0.33, 0.22, 8, x + u * Math.cos(ry) + v * Math.sin(ry), y + 0.33, z - u * Math.sin(ry) + v * Math.cos(ry), '#161616', 0, Math.PI / 2, ry); DS.col(x, z, 1.8, 4.3, ry, y + 1.4, -1); }
  const parkSpots = (W.parkSpots = []);

  // ---------------------------------------------------------------- houses
  // wooden house of the quebrada: gable towards the street, porch, steps, yard, fence, sometimes a garage
  function quebHouse(q, x, z, ry, lw, ld) {
    const P = frame(x, z, ry), d = chunk(x, z), F = farOf(q, x, z), hw = Math.min(lw - 4.4, rr(7.6, 9.6)), hd = rr(8.5, 11), sb = rr(5.2, 7), side = R() < 0.5 ? -1 : 1, off = side * (lw - hw - 1.4) / 2, col = pick(WOOD), trim = R() < 0.7 ? '#f0ede4' : '#5a4a3c', y0 = 0.55, h = 3.05;
    const [bx, bz] = P(off, sb + 2.2 + hd / 2); const wreck = R() < 0.16; DS.bld(F, bx, 0, bz, hw, hd, h + y0, ry, wreck ? '#6b6258' : col, 7, R()); const rh = rr(1.7, 2.3), rc = pick(SHING); F.roofs.push({ x: bx, y: y0 + h - 0.05, z: bz, w: hw + 1.0, h: rh, d: hd + 0.9, ry, col: rc });
    { const g = GAB.clone().scale(hw, rh * 0.94, 1); const [gx, gz] = P(off, sb + 2.15); DS.xf(g, gx, y0 + h - 0.05, gz, ry); d.vc.push(tint(g, col)); } // gable in the wall colour
    // porch: deck, roof, posts, steps, rail
    { const pw = hw * rr(0.6, 1), pu = off + side * -(hw - pw) / 2 * (R() < 0.5 ? 1 : 0), [px, pz] = P(pu, sb + 1.05); DS.box(d.vc, pw, y0, 2.3, px, 0, pz, ry, '#8a7a66'); DS.pad(px, pz, pw, 2.3, ry, y0); const g = DS.colz(new T.BoxGeometry(pw + 0.5, 0.1, 2.9).rotateX(0.2), '#fff'); DS.xf(g, px, y0 + 2.75, pz, ry); d.vc.push(tint(g, rc));
      for (const s of [-1, -0.33, 0.33, 1]) { if (Math.abs(s) < 0.5 && pw < 7) continue; const [cx, cz] = P(pu + s * (pw / 2 - 0.12), sb + 0.1); DS.box(d.vc, 0.13, 2.65, 0.13, cx, y0, cz, ry, trim); }
      const st = R() < 0.5 ? 0 : side * (pw / 2 - 1.2), [sx, sz] = P(pu + st, sb - 0.45); DS.box(d.vc, 1.3, 0.28, 0.6, sx, 0, sz, ry, '#9a9386'); DS.pad(sx, sz, 1.3, 0.7, ry, 0.3);
      for (const [a, b] of [[-pw / 2, st - 0.7], [st + 0.7, pw / 2]]) if (b - a > 0.8) { const [rx, rz] = P(pu + (a + b) / 2, sb - 0.02); DS.box(d.vc, b - a, 0.07, 0.07, rx, y0 + 0.85, rz, ry, trim); for (let k = a + 0.3; k < b; k += 0.6) { const [kx, kz] = P(pu + k, sb - 0.02); DS.box(d.vc, 0.05, 0.85, 0.05, kx, y0, kz, ry, trim); } }
      if (R() < 0.4) { const [cx, cz] = P(pu + pw * 0.28, sb + 1.3); DS.box(d.vc, 1.7, 0.42, 0.75, cx, y0, cz, ry, pick(['#7a4a2c', '#4a5a6a', '#6b2f2a'])); DS.box(d.vc, 1.7, 0.45, 0.2, ...((p) => [p[0], y0 + 0.4, p[1]])(P(pu + pw * 0.28, sb + 1.6)), ry, '#5a3a26'); } } // old sofa
    // path + driveway + car or garage at the free side
    slabG(d, P, off, sb / 2 - 0.5, 1.1, sb - 0.7, ry, '#a8a294'); const du = -side * (lw / 2 - 1.9); slabG(d, P, du, (sb + 7) / 2, 2.5, sb + 7, ry, '#8f8a80');
    if (R() < 0.32) { const [gx, gz] = P(du, sb + 10); DS.bld(F, gx, 0, gz, 3.4, 5.4, 2.7, ry, col, 6, R()); F.roofs.push({ x: gx, y: 2.65, z: gz, w: 3.8, h: 0.9, d: 5.8, ry, col: rc }); const [fx, fz] = P(du, sb + 7.25); DS.box(d.vc, 2.7, 2.15, 0.08, fx, 0, fz, ry, '#d8d5cc'); for (let k = 1; k < 4; k++) DS.box(d.vc, 2.7, 0.04, 0.1, fx, k * 0.52, fz, ry, '#a5a298'); }
    { const [cx, cz] = P(du, sb + rr(0, 3)); if (R() < 0.45) parkSpots.push([cx, cz, ry + (R() < 0.5 ? 0 : Math.PI)]); }
    // fence: chain link in front with a gap for path and driveway, boards at the sides
    if (R() < 0.62) { const gA = off - 0.8, gB = off + 0.8, dA = du - 1.5, dB = du + 1.5, segs = [[-lw / 2, Math.min(gA, dA)], side < 0 ? [gB, dA] : [dB, gA], [Math.max(gB, dB), lw / 2]]; for (const [a, b] of segs) if (b - a > 0.5) fence(d, P(a, 0.15), P(b, 0.15), 1.15); }
    if (R() < 0.75) wall(d, P(-lw / 2, sb), P(-lw / 2, ld), 1.7, pick(['#8b7355', '#9a8468', '#7a6a58', '#a39a88']), 0.08);
    if (R() < 0.5) wall(d, P(-lw / 2, ld), P(lw / 2, ld), 1.7, '#8b7355', 0.08);
    junk(d, P, lw, sb, hd, ld, ry); trash(d, P, lw, sb, ld, ry, wreck);
  }
  let GAB = null; const tint = (g, col) => { const c = new T.Color(col), a = g.attributes.color.array; for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } return g; };
  const slabG = (d, P, u, v, w, dd, ry, col) => { const [x, z] = P(u, v); DS.box(d.vc, w, 0.05, dd, x, 0, z, ry, col); };
  function junk(d, P, lw, sb, hd, ld, ry) { const [bx, bz] = P(-lw / 2 + 0.8, sb - 1.2);
    if (R() < 0.5) { DS.cyl(d.vc, 0.28, 0.24, 0.85, 8, bx, 0, bz, pick(['#2f6b3a', '#3a3f44', '#1f4e79'])); }
    if (R() < 0.3) { const [x, z] = P(rr(-lw / 3, lw / 3), sb * 0.5); DS.tree(4, x, z, rr(0.4, 0.8), '#6f8a45', 0); }
    if (R() < 0.3) { const [x, z] = P(rr(-lw / 3, lw / 3), ld - 3); DS.tree(R() < 0.6 ? 0 : 1, x, z, rr(0.7, 1), '#7f9a55', 0); }
    if (R() < 0.18) { const [x, z] = P(0, ld - 4); for (const s of [-1.6, 1.6]) { const [px, pz] = P(s, ld - 4); DS.box(d.vc, 0.08, 1.9, 0.08, px, 0, pz, ry, '#8a8a8a'); } DS.box(d.vc, 3.2, 0.03, 0.03, x, 1.8, z, ry, '#ddd'); for (let k = 0; k < 4; k++) { const [cx, cz] = P(-1.2 + k * 0.8, ld - 4); DS.box(d.vc, 0.55, 0.75, 0.03, cx, 1.05, cz, ry, pick(['#f4f4f4', '#c0392b', '#3a6ea5', '#e8c547'])); } } }

  // rubbish, tyres, mattresses, car shells on blocks
  let BAG = null;
  function trash(d, P, lw, sb, ld, ry, wreck) {
    BAG = BAG || (() => { const g = new T.IcosahedronGeometry(0.42, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.85 + 0.3 * G.noise(p.getX(i) * 4 + 9, p.getZ(i) * 4 + p.getY(i) * 3); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.8 + 0.28, p.getZ(i) * k); } g.computeVertexNormals(); return DS.colz(g, '#17181a'); })();
    const n = wreck ? 6 : R() < 0.5 ? 2 + ((R() * 3) | 0) : 0, u0 = rr(-lw / 2 + 1, lw / 2 - 1), v0 = R() < 0.5 ? -0.6 : rr(1, 3); for (let k = 0; k < n; k++) { const [x, z] = P(u0 + rr(-0.9, 0.9), v0 + rr(-0.4, 0.5)); d.vc.push(DS.xf(tint(BAG.clone(), pick(['#17181a', '#1d1f22', '#2a3b52', '#e4e2da'])), x, v0 < 0 ? Y : 0, z, R() * 6)); }
    if (R() < 0.3) { const [x, z] = P(rr(-lw / 3, lw / 3), rr(1.5, sb - 1)); for (let k = 0; k < 1 + R() * 3; k++) DS.cyl(d.vc, 0.36, 0.36, 0.2, 10, x + rr(-0.1, 0.1), k * 0.2, z + rr(-0.1, 0.1), '#1b1b1b'); }
    if (R() < 0.14) { const [x, z] = P(rr(-lw / 3, lw / 3), rr(1.5, sb - 1)); DS.box(d.vc, 1.4, 0.22, 1.9, x, 0.02, z, R() * 3, '#c9bfa6'); DS.box(d.vc, 1.1, 0.02, 1.2, x, 0.24, z, R() * 3, '#8f7f60'); }
    if (R() < 0.12) { const [x, z] = P(-lw / 2 + 2.2, ld - 7), c = pick(['#7a4a33', '#5d6a70', '#6d6a52']); DS.box(d.vc, 1.75, 0.6, 4.2, x, 0.38, z, ry, c); DS.box(d.vc, 1.45, 0.5, 2, x, 0.96, z, ry, '#3a332c'); DS.box(d.vc, 1.5, 0.05, 1.8, x, 1.46, z, ry, c); for (const [a, b] of [[-0.6, 1.3], [0.6, 1.3], [-0.6, -1.3], [0.6, -1.3]]) DS.box(d.vc, 0.35, 0.38, 0.25, x + a * Math.cos(ry) + b * Math.sin(ry), 0, z - a * Math.sin(ry) + b * Math.cos(ry), ry, '#8a8a84'); DS.col(x, z, 1.8, 4.2, ry, 1.4, -1); }
    { const [x, z] = P(rr(-lw / 2 + 2, lw / 2 - 2), rr(1.5, ld - 5)); if (R() < 0.6) { const g = DS.colz(new T.CircleGeometry(rr(1.2, 2.6), 9).rotateX(-Math.PI / 2), pick(['#5b442f', '#6b5237', '#4a3a2a'])); DS.xf(g, x, 0.03, z, R() * 6); d.vc.push(g); } }
  }

  // mansion: wide lot, hedge or wall with gate, drive with turning area, 2–3 volumes, glass, pool, palms
  function mansion(q, x, z, ry, lw, ld) {
    const P = frame(x, z, ry), d = chunk(x, z, 420), F = farOf(q, x, z), sb = rr(9, 12), W0 = lw - rr(9, 12), side = R() < 0.5 ? -1 : 1, modern = R() < 0.6, base = modern ? pick(['#f6f4ee', '#eceae4', '#ddd8cc', '#f2f2f0']) : pick(['#f3e6cf', '#f1dcc4', '#efe9dc', '#e6cfa8']), h1 = 3.7, hd = rr(12, 15), off = side * rr(0, 2.5), [bx, bz] = P(off, sb + hd / 2);
    if (modern) { DS.bld(F, bx, 0, bz, W0, hd, h1, ry, base, 1, R(), { par: 0.5 }); const w2 = W0 * rr(0.55, 0.75), [cx, cz] = P(off - side * (W0 - w2) / 2 * 0.9, sb + hd / 2 - 1.4); DS.bld(F, cx, h1, cz, w2, hd * 0.9, 3.5, ry, pick(['#ffffff', '#e9e4da', '#b9a284', '#5c5a57']), R() < 0.5 ? 6 : 1, R(), { par: 0.5, noCol: true }); DS.box(d.vc, w2 + 1.4, 0.3, 3.4, ...((p) => [p[0], h1 + 3.5, p[1]])(P(off - side * (W0 - w2) / 2 * 0.9, sb - 2.2)), ry, '#f8f8f6'); { const [px, pz] = P(off + side * (W0 / 2 - 2.4), sb - 0.12); DS.box(d.vc, 4.2, h1, 0.25, px, 0, pz, ry, pick(['#8b6b4a', '#6d5138', '#7f7f7c'])); } }
    else { DS.bld(F, bx, 0, bz, W0, hd, 6.8, ry, base, 5, R()); F.roofs.push({ x: bx, y: 6.75, z: bz, w: hd + 1.6, h: 3.2, d: W0 + 1.6, ry: ry + Math.PI / 2, col: pick(['#a8472a', '#8a4a30', '#5a5f66']) }); const [cx, cz] = P(off, sb - 1.6); DS.box(d.vc, 7.4, 0.35, 3.4, cx, 5.4, cz, ry, '#f4f0e6'); for (const s of [-3.2, -1.1, 1.1, 3.2]) { const [px, pz] = P(off + s, sb - 3); DS.cyl(d.vc, 0.24, 0.28, 5.4, 10, px, 0, pz, '#f7f5ee'); } DS.prism(d.vc, 7.6, 1.5, 3.4, cx, 5.75, cz, ry, '#f4f0e6'); }
    // garage wing + drive + gate
    const gu = -side * (lw / 2 - 4.4), [gx, gz] = P(gu, sb + 5); DS.bld(F, gx, 0, gz, 6.6, 7, 3.2, ry, base, 6, R(), { par: 0.4 }); for (const s of [-1.55, 1.55]) { const [px, pz] = P(gu + s, sb + 1.42); DS.box(d.vc, 2.7, 2.4, 0.1, px, 0, pz, ry, '#b9b6ae'); for (let k = 1; k < 5; k++) DS.box(d.vc, 2.7, 0.03, 0.12, px, k * 0.48, pz, ry, '#8e8b84'); }
    slabG(d, P, gu, (sb + 1.4) / 2, 6, sb + 1.4, ry, '#cfc6b4'); slabG(d, P, off, sb / 2, 2, sb, ry, '#d8d0c0'); parkSpots.push([...P(gu + (R() < 0.5 ? 1.5 : -1.5), sb - 2.6), ry, 2]);
    const wc = pick(['#f2efe6', '#e2dbcb', '#cfc4ae']), hedge = R() < 0.55, front = (a, b) => { if (b - a < 0.6) return; if (hedge) { const [x2, z2] = P((a + b) / 2, 0.5); DS.box(d.vc, b - a, 1.35, 0.8, x2, 0, z2, ry, '#2f5a26'); fcol(P(a, 0.5), P(b, 0.5), 1.4); } else { wall(d, P(a, 0.14), P(b, 0.14), 0.8, wc, 0.3); const [x2, z2] = P((a + b) / 2, 0.14); DS.box(d.metal, b - a, 0.06, 0.06, x2, 1.9, z2, ry, '#26282b'); for (let k = a + 0.2; k < b; k += 0.45) { const [kx, kz] = P(k, 0.14); DS.box(d.metal, 0.04, 1.15, 0.04, kx, 0.8, kz, ry, '#26282b'); } } };
    const g0 = gu - 3.2, g1 = gu + 3.2, p0 = off - 1.1, p1 = off + 1.1; if (gu < off) { front(-lw / 2, g0); front(g1, p0); front(p1, lw / 2); } else { front(-lw / 2, p0); front(p1, g0); front(g1, lw / 2); }
    for (const u of [g0, g1]) { const [px, pz] = P(u, 0.2); DS.box(d.vc, 0.55, 2.3, 0.55, px, 0, pz, ry, wc); DS.box(d.neon, 0.3, 0.3, 0.3, px, 2.3, pz, ry, '#ffe6b0'); }
    wall(d, P(-lw / 2, 0.3), P(-lw / 2, ld), 2.2, wc, 0.25); wall(d, P(lw / 2, 0.3), P(lw / 2, ld), 2.2, wc, 0.25); wall(d, P(-lw / 2, ld), P(lw / 2, ld), 2.2, wc, 0.25);
    if (ld - sb - hd > 7) { const v = ld - (ld - sb - hd) / 2, [px, pz] = P(side * 2, v); DS.box(d.vc, 15, 0.1, 7, px, 0, pz, ry, '#e6dfce'); DS.box(d.water, 11, 0.13, 4.4, px, 0.01, pz, ry, '#fff'); for (let k = 0; k < 3; k++) { const [cx, cz] = P(side * 2 - 4 + k * 1.7, v + 2.9); DS.box(d.vc, 0.7, 0.3, 1.8, cx, 0.1, cz, ry, '#ffffff'); } }
    for (let k = 0; k < 4; k++) { const u = pick([-1, 1]) * rr(lw / 2 - 3, lw / 2 - 1.2), v = rr(2, sb - 2); const [tx, tz] = P(u, v); if (Math.abs(u - gu) < 4) continue; DS.tree(R() < 0.7 ? 1 : 0, tx, tz, rr(0.7, 0.95), '#6f9a4a', 0); } for (let k = 0; k < 5; k++) { const [tx, tz] = P(off + (k - 2) * 2.1, sb - 0.9); if (Math.abs(k - 2) < 1) continue; DS.tree(4, tx, tz, 0.5, pick(['#7fa84a', '#b0506a', '#c98a3a']), 0); }
  }
  // things that are not houses, so a district never becomes a row of the same: square, pitch, church, school, corner building, market, car park
  function special(q, x, z, ry, lw, ld, kind) {
    const P = frame(x, z, ry), d = chunk(x, z), F = farOf(q, x, z), C = P(0, ld / 2), poor = q.kind === 'popular' || q.kind === 'quebrada';
    if (kind === 'praca') { DS.box(d.walk, lw, 0.2, ld, C[0], 0, C[1], ry, '#fff'); DS.pad(C[0], C[1], lw, ld, ry, 0.2); const [gx, gz] = P(0, ld / 2); DS.cyl(d.vc, 5, 5, 0.35, 16, gx, 0, gz, '#4f8a35'); DS.tree(0, gx, gz, 1.5, '#5f8c3e', 0.3); for (const [u, v] of [[-lw / 3, 4], [lw / 3, 4], [-lw / 3, ld - 4], [lw / 3, ld - 4]]) { DS.tree(R() < 0.5 ? 1 : 0, ...P(u, v), 0.9, null, 0.2); const [bx, bz] = P(u * 0.5, v); DS.box(d.vc, 1.8, 0.45, 0.5, bx, 0.2, bz, ry, '#8a5a34'); } DS.picnic(d, ...P(lw / 4, ld / 2 + 2), 0.25, ry); DS.lamp(d, ...P(0, 2), ry, 0.2); }
    else if (kind === 'campo') { DS.box(d.vc, lw - 1, 0.05, ld - 1, C[0], 0, C[1], ry, poor ? '#8a6a45' : '#4a8f3a'); for (const s of [-1, 1]) { for (const e of [-1.8, 1.8]) DS.cyl(d.vc, 0.06, 0.06, 2.1, 6, ...((p) => [p[0], 0, p[1]])(P(e, ld / 2 + s * (ld / 2 - 2))), '#f4f4f4'); const a = P(-1.8, ld / 2 + s * (ld / 2 - 2)), b = P(1.8, ld / 2 + s * (ld / 2 - 2)); DS.beam(d.vc, a[0], 2.1, a[1], b[0], 2.1, b[1], 0.1, '#f4f4f4', true); } for (const [a, b] of [[[-lw / 2, 0.2], [-lw / 2, ld]], [[lw / 2, 0.2], [lw / 2, ld]], [[-lw / 2, ld], [lw / 2, ld]]]) fence(d, P(...a), P(...b), 3); if (poor) DS.life.push({ type: 'gang', x: P(lw / 2 - 2, 3)[0], z: P(lw / 2 - 2, 3)[1], n: 3 }); }
    else if (kind === 'igreja') { const [bx, bz] = P(0, 6 + (ld - 8) / 2), hd = ld - 9, col = pick(['#f6f3ea', '#f2dfc0', '#dfe8ee']); DS.bld(F, bx, 0, bz, lw * 0.62, hd, 7.5, ry, col, 6, 0.4); F.roofs.push({ x: bx, y: 7.45, z: bz, w: lw * 0.62 + 1, h: 3.6, d: hd + 0.8, ry, col: '#a8472a' }); const [tx, tz] = P(lw * 0.2, 5.6); DS.bld(F, tx, 0, tz, 4, 4, 14, ry, col, 6, 0.5); DS.cyl(F.vcFar, 0, 3, 4, 4, tx, 14, tz, '#a8472a', 0, 0, ry + Math.PI / 4); DS.box(F.vcFar, 0.2, 1.8, 0.2, tx, 18, tz, ry, '#d4af37'); DS.box(F.vcFar, 1, 0.2, 0.2, tx, 19, tz, ry, '#d4af37'); const [px, pz] = P(-lw * 0.06, 5.9); DS.box(d.vc, 2.4, 3.4, 0.2, px, 0, pz, ry, '#5a3a22'); DS.box(d.walk, lw, 0.2, 5, ...((p) => [p[0], 0, p[1]])(P(0, 2.6)), ry, '#fff'); }
    else if (kind === 'escola') { const [bx, bz] = P(0, ld - 7); DS.bld(F, bx, 0, bz, lw - 3, 11, 7, ry, pick(['#f0e2b8', '#cfe0ea', '#f2f0e8']), 2, R(), { par: 0.8 }); const [sx, sz] = P(0, (ld - 13) / 2); DS.box(d.vc, lw - 2, 0.05, ld - 14, sx, 0, sz, ry, '#5f7f9a'); wall(d, P(-lw / 2, 0.2), P(-3, 0.2), 2, '#e9e2d0'); wall(d, P(3, 0.2), P(lw / 2, 0.2), 2, '#e9e2d0'); DS.sign(d, 'ESCOLA MUNICIPAL', { bg: '#1d4e9e', fg: '#ffffff', bd: '#ffffff' }, ...((p) => [p[0], 5.6, p[1]])(P(0, ld - 12.6)), ry, 8, 2); const [fx, fz] = P(5, 3); DS.cyl(d.metal, 0.05, 0.07, 7, 6, fx, 0, fz, '#ddd'); DS.flag(d, fx + 1, 6.3, fz, ry, 1.8); }
    else if (kind === 'predio') { const n = 3 + ((R() * 3) | 0), [bx, bz] = P(0, 3 + (ld - 5) / 2); DS.bld(F, bx, 0, bz, lw - 3, ld - 6, n * 3.2 + 1, ry, pick(CITY), R() < 0.6 ? 2 : 0, R(), { par: true }); F.tanks.push({ x: bx, y: n * 3.2 + 1, z: bz, s: 1.2 }); (faces[q.id] = faces[q.id] || []).push({ x: P(0, 3)[0], z: P(0, 3)[1], ry, top: 0.05, lw: lw - 3, h: 12 }); }
    else if (kind === 'mercado') { const [bx, bz] = P(0, ld * 0.66); DS.bld(F, bx, 0, bz, lw - 1, ld * 0.6, 5.4, ry, '#f2efe6', 6, 0.5, { par: 1 }); const [sx, sz] = P(0, ld * 0.18); DS.box(d.vc, lw, 0.05, ld * 0.36, sx, 0, sz, ry, '#6a6a6c'); for (let k = -2; k <= 2; k++) parkSpots.push([...P(k * 3, ld * 0.2), ry]); const f = P(0, ld * 0.36 - 0.1); DS.shop(d, 'conv', pick(['SUPERMERCADO ONDA', 'MERCADÃO SOLMAR', 'ATACADO DO POVO']), f[0], f[1], 0.05, ry, { w: 8, groundY: 0.05 }); }
    else { DS.box(d.vc, lw - 0.6, 0.04, ld - 0.6, C[0], 0, C[1], ry, '#5f5f61'); for (let k = 0; k < Math.floor(lw / 3) - 1; k++) for (const v of [4, ld - 4]) { const [lx, lz] = P(-lw / 2 + 2.2 + k * 3 + 1.5, v); DS.box(d.vc, 0.1, 0.05, 4.6, lx, 0, lz, ry, '#e6e4dc'); if (R() < 0.4) parkSpots.push([...P(-lw / 2 + 2.2 + k * 3, v), ry]); } }
  }

  // suburban house with garden
  function house(q, x, z, ry, lw, ld) {
    const P = frame(x, z, ry), d = chunk(x, z), F = farOf(q, x, z), rich = R() < 0.18, hw = Math.min(lw - 5, rr(8.5, 11.5)), hd = rr(9, 12), sb = rr(4.5, 6.5), side = R() < 0.5 ? -1 : 1, off = side * (lw - hw - 1.6) / 2, col = pick(WARM), fl = R() < (rich ? 0.6 : 0.3) ? 2 : 1, h = fl * 3.1 + 0.3, modern = rich && R() < 0.45;
    const [bx, bz] = P(off, sb + hd / 2); DS.bld(F, bx, 0, bz, hw, hd, h, ry, col, modern ? 1.0 * (fl > 1) || 6 : 5, R(), { par: modern ? 0.6 : false });
    if (!modern) { const turn = R() < 0.5; F.roofs.push({ x: bx, y: h - 0.03, z: bz, w: (turn ? hd : hw) + 1, h: rr(1.7, 2.4), d: (turn ? hw : hd) + 1, ry: ry + (turn ? Math.PI / 2 : 0), col: pick(ROOF) }); }
    const du = -side * (lw / 2 - 2.1); slabG(d, P, du, (sb + 5) / 2, 3, sb + 5, ry, '#b5afa2'); { const [cx, cz] = P(du, sb + 1.5); if (R() < 0.4) parkSpots.push([cx, cz, ry]); }
    { const [cx, cz] = P(du + side * -0.1, sb + 2.8); DS.box(d.vc, 3.6, 0.14, 5.6, cx, 2.55, cz, ry, modern ? '#e8e6e0' : '#c9bda6'); for (const s of [-1.65, 1.65]) { const [px, pz] = P(du + s, sb + 0.3); DS.box(d.vc, 0.16, 2.55, 0.16, px, 0, pz, ry, '#efece4'); } } // carport
    slabG(d, P, off, sb / 2, 1.3, sb, ry, '#c2bcae');
    { const wc = pick(['#e9e4d6', '#d8cfbf', '#c9b79c', '#f2efe6']), hh = rr(0.8, 1.5); for (const [a, b] of [[-lw / 2, Math.min(off - 0.9, du - 1.7)], side < 0 ? [off + 0.9, du - 1.7] : [du + 1.7, off - 0.9], [Math.max(off + 0.9, du + 1.7), lw / 2]]) if (b - a > 0.6) wall(d, P(a, 0.12), P(b, 0.12), hh, wc); wall(d, P(-lw / 2, 0.12), P(-lw / 2, ld), 1.9, wc); if (R() < 0.6) wall(d, P(-lw / 2, ld), P(lw / 2, ld), 1.9, wc); }
    if (R() < 0.7) { const [tx, tz] = P(rr(-lw / 3, lw / 3), sb * 0.45); DS.tree(R() < 0.35 ? 1 : R() < 0.5 ? 0 : 4, tx, tz, rr(0.55, 0.85), '#7fa86a', 0); }
    if (R() < 0.6) { const [tx, tz] = P(rr(-lw / 3, lw / 3), ld - 2.6); DS.tree(0, tx, tz, rr(0.7, 1), '#6f9a50', 0); }
    if (rich && R() < 0.5 && ld - sb - hd > 6) { const [px, pz] = P(0, ld - 4.4); DS.box(d.vc, 8, 0.12, 4.6, px, 0, pz, ry, '#e9e6dc'); DS.box(d.water, 7, 0.14, 3.6, px, 0.02, pz, ry, '#fff'); }
    if (R() < 0.35) F.tanks.push({ x: bx, y: h + (modern ? 0 : 1.2), z: bz, s: 0.7 });
  }
  // row houses / small shops
  const faces = {};
  function row(q, x, z, ry, lw, ld) {
    const P = frame(x, z, ry), F = farOf(q, x, z), hd = rr(9, 12), fl = R() < 0.5 ? 1 : R() < 0.85 ? 2 : 3, brick = R() < 0.22, h = fl * 2.95 + 0.3 + Y, [bx, bz] = P(0, hd / 2 + 0.1), st = R() < 0.4 ? 5 : 3;
    DS.bld(F, bx, 0, bz, lw - 0.1, hd, h, ry, brick ? '#ffffff' : pick(PAINT), brick ? 3 : st, brick ? R() * 0.55 : 0.56 + R() * 0.44, { par: R() < 0.6 ? 0.7 : false });
    if (R() < 0.35) F.roofs.push({ x: bx, y: h, z: bz, w: lw, h: rr(1, 1.6), d: hd + 0.3, ry, col: R() < 0.3 ? '#9c9c94' : pick(ROOF) }); else if (R() < 0.75) F.tanks.push({ x: bx, y: h, z: bz, s: 0.8, col: R() < 0.8 ? '#2f6fb0' : '#8d8d86' });
    if (fl < 3 && R() < 0.2) { const w2 = lw * rr(0.5, 0.7), d2 = hd * rr(0.4, 0.6); DS.bld(F, bx, h, bz, w2, d2, 2.8, ry, brick ? '#ffffff' : pick(PAINT), 3, R(), { noCol: true }); }
    const [fx, fz] = P(0, 0.1); (faces[q.id] = faces[q.id] || []).push({ x: fx, z: fz, ry, top: Y, lw, h });
    if (R() < 0.25) { const d = chunk(x, z); DS.box(d.vc, lw * 0.7, 0.1, 1.2, ...((p) => [p[0], 2.75, p[1]])(P(0, -0.5)), ry, pick(['#c0392b', '#2f6b9a', '#8a8a84', '#2f7d3a'])); }
  }
  // mid and high rises
  function tower(q, x, z, ry, lw, ld) {
    const P = frame(x, z, ry), F = farOf(q, x, z), d = chunk(x, z), k = Math.exp(-Math.pow(Math.hypot(x - q.core[0], z - q.core[1]) / 190, 2)), beach = G.landSD(x, z) < 190, w = lw - 0.6, dd = ld - 2;
    const top = Y, [bx, bz] = P(0, dd / 2 + 0.3); { const [sx, sz] = P(0, ld / 2); DS.box(d.walk, lw, Y, ld, sx, 0, sz, ry, '#fff'); DS.pad(sx, sz, lw, ld, ry, Y); }
    let h = 9 + R() * 12 + k * (18 + R() * 85) + (beach ? 14 + R() * 26 : 0); const col = pick(CITY), style = beach ? (R() < 0.7 ? 2 : 1) : R() < 0.1 + k * 0.35 ? 1 : R() < 0.3 ? 2 : 0;
    if (h > 48) { DS.bld(F, bx, top, bz, w, dd, rr(7, 11), ry, pick(CITY), 0, R(), { par: true }); const tw = w * rr(0.62, 0.8), td = dd * rr(0.62, 0.8); DS.bld(F, bx, top, bz, tw, td, h, ry, col, style, R(), { noCol: true, par: 1.4 }); if (h > 85) DS.cyl(F.metalFar, 0.25, 0.4, 12, 6, bx, top + h, bz, '#999'); F.acs.push({ x: bx, y: top + h, z: bz, ry }); }
    else { DS.bld(F, bx, top, bz, w, dd, h, ry, col, style, R(), { par: true }); if (R() < 0.6) F.tanks.push({ x: bx + 2, y: top + h, z: bz, s: 1.3 }); if (R() < 0.7) F.acs.push({ x: bx - 3, y: top + h, z: bz, ry }); }
    const [fx, fz] = P(0, 0.3); if (h < 60) (faces[q.id] = faces[q.id] || []).push({ x: fx, z: fz, ry, top: Y, lw: w, h });
    if (R() < 0.55) { const aw = pick(['#c0392b', '#1f6f8b', '#2f6b3a', '#e0a030', '#444']); for (let u = -w / 2 + 3; u < w / 2 - 2; u += 6) { if (R() < 0.35) continue; const g = DS.colz(new T.BoxGeometry(4.6, 0.07, 1.5).rotateX(0.32), aw); const [ax, az] = P(u, -0.35); DS.xf(g, ax, 3.6 + Y, az, ry); d.vc.push(g); } }
  }
  function factory(q, x, z, ry, lw, ld) {
    const P = frame(x, z, ry), F = farOf(q, x, z), d = chunk(x, z), h = rr(7.5, 13), hw = lw - rr(8, 14), hd = ld - 13, side = R() < 0.5 ? -1 : 1, off = side * (lw - hw - 1.5) / 2, [bx, bz] = P(off, 10 + hd / 2), col = pick(['#8fa3ad', '#c9c2b2', '#a4552a', '#d5d5d0', '#6f8f8a', '#b8b09a', '#7d8a96', '#9a4a3a']);
    { const [sx, sz] = P(0, ld / 2); DS.box(d.vc, lw, 0.06, ld, sx, 0, sz, ry, '#86837c'); } DS.bld(F, bx, 0, bz, hw, hd, h, ry, col, 4, R(), { par: R() < 0.4 ? 0.8 : false }); if (R() < 0.5) F.roofs.push({ x: bx, y: h, z: bz, w: hw, h: rr(1.4, 2.6), d: hd, ry, col: '#a7aaa8' });
    const gu = -side * (lw / 2 - 5); fence(d, P(-lw / 2, 0.2), P(gu - 4, 0.2), 2.4); fence(d, P(gu + 4, 0.2), P(lw / 2, 0.2), 2.4); fence(d, P(-lw / 2, 0.2), P(-lw / 2, ld), 2.4);
    const u = -side * (lw / 2 - 5), n = R();
    if (n < 0.35) for (let k = 0; k < 3; k++) { const [tx, tz] = P(u, 16 + k * 7.5); if (16 + k * 7.5 > ld - 3) break; DS.cyl(F.metalFar, 2.8, 2.8, 9, 14, tx, 0, tz, '#c9ced3'); DS.cyl(F.metalFar, 0.4, 2.9, 1.4, 14, tx, 9, tz, '#b8bdc2'); G.addCol(tx - 2.6, tx + 2.6, tz - 2.6, tz + 2.6, 10, true); }
    else if (n < 0.75) for (let k = 0; k < 3; k++) { const [tx, tz] = P(u, 14 + k * 3.4), hh = 1 + ((R() * 2.6) | 0); for (let s = 0; s < hh; s++) d.cont.push({ x: tx, y: 0.05 + s * 2.6, z: tz, ry, l: 7.5, col: pick(['#1d5fa8', '#b8282d', '#2f7d3a', '#d9822b', '#7d7f7c']) }); DS.col(tx, tz, 7.5, 2.5, ry, hh * 2.6, -1); }
    if (R() < 0.3) { const [cx, cz] = P(off + hw * 0.3, 10 + hd * 0.7); DS.cyl(F.vcFar, 0.9, 1.4, h + rr(14, 24), 10, cx, 0, cz, '#b9604a'); }
    for (let k = 0; k < 2; k++) if (R() < 0.6) { const [cx, cz] = P(off + (k - 0.5) * 9, 5.4); parkSpots.push([cx, cz, ry + Math.PI / 2]); }
    if (R() < 0.6) { const [lx, lz] = P(off, 9.8); DS.sign(d, pick(['METALÚRGICA ABC', 'TRANSPORTES SOLMAR', 'DEPÓSITO CENTRAL', 'FRIGORÍFICO ONDA', 'TÊXTIL SÃO JORGE', 'AUTOPEÇAS BRASIL']), { bg: '#f4f2ea', fg: '#1d4e9e', bd: '#1d4e9e' }, lx, h * 0.72, lz, ry, 9, 2.25); }
  }

  const STYLE = {
    quebrada: { fn: quebHouse, w: [13, 16], d: 28, gap: 0 }, bairro: { fn: house, w: [15, 19], d: 27, gap: 0 }, popular: { fn: row, w: [6, 9.5], d: 14, gap: 0 },
    nobre: { fn: mansion, w: [26, 33], d: 40, gap: 0 },
    centro: { fn: tower, w: [20, 34], d: 29, gap: 0.5 }, industrial: { fn: factory, w: [42, 64], d: 46, gap: 2 },
  };
  const gab = () => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0, 1, 0], 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Array(6).fill(0), 2)); g.computeVertexNormals(); return DS.colz(g, '#fff'); };
  const KEYV = () => W.roads.length + ':' + Math.round(W.roads.reduce((a, r) => a + r.L, 0));
  function fill() {
    const D0 = window.LOTES, REC = (W.lotRec = []); // [road, side, s, w, d, special]
    if (D0 && D0.key === KEYV()) { const RD = W.roads; let n = 0; GAB = gab(); for (const [ri, sd, s, lw, ld, kd] of D0.lots) { const r = RD[ri], off = r.w / 2 + r.sw + 0.15, c = r.at(s + lw / 2), x = c.x + c.ux * sd * off, z = c.z + c.uz * sd * off, ry = Math.atan2(-c.ux * sd, -c.uz * sd), q = W.zoneAt(c.x + c.ux * sd * (off + 6), c.z + c.uz * sd * (off + 6)); if (!q || !STYLE[q.kind]) continue; if (kd) special(q, x, z, ry, lw, ld, kd); else STYLE[q.kind].fn(q, x, z, ry, lw, ld); n++; } W.lots = n; streetLife(); return; }
GAB = gab();
    let n = 0; const cnt = {}; const order = W.roads.filter((r) => r.sw && r.at && r.name !== 'Rodovia das Ilhas').sort((a, b) => (a.local ? 1 : 0) - (b.local ? 1 : 0) || b.L - a.L);
    for (const r of order) for (const sd of [-1, 1]) {
      const off = r.w / 2 + r.sw + 0.15; let s = 3;
      while (s < r.LL - 3) {
        const m = r.at(s); if (Math.abs(m.y) > 0.02) { s += 6; continue; } const px = m.x + m.ux * sd * (off + 6), pz = m.z + m.uz * sd * (off + 6), q = W.zoneAt(px, pz), S = q && STYLE[q.kind]; if (!S || W.blocked(px, pz, -14)) { s += 6; continue; }
        const lw0 = rr(S.w[0], S.w[1]); let ok = false;
        for (const lw of [lw0, S.w[0], ...(q.kind === 'centro' ? [15] : [])]) { const c = r.at(s + lw / 2); if (s + lw > r.LL) continue; const x = c.x + c.ux * sd * off, z = c.z + c.uz * sd * off, ry = Math.atan2(-c.ux * sd, -c.uz * sd), P = frame(x, z, ry); let ld = S.d; if (!lotFree(P, lw, ld, q)) { ld = S.d * 0.7; if (q.kind === 'popular' || q.kind === 'quebrada' || q.kind === 'bairro' && ld < 18 || !lotFree(P, lw, ld, q)) continue; }
          let lwU = lw; // every few lots: something else than one more house
          if (q.kind === 'bairro' || q.kind === 'popular' || q.kind === 'quebrada') { cnt[q.id] = (cnt[q.id] || 0) + 1; const every = q.kind === 'popular' ? 15 : q.kind === 'bairro' ? 7 : 11; if (cnt[q.id] % every === 0) { const kinds = q.kind === 'quebrada' ? ['campo', 'predio', 'patio', 'igreja'] : q.kind === 'popular' ? ['predio', 'praca', 'campo', 'igreja', 'mercado', 'patio', 'escola'] : ['praca', 'predio', 'mercado', 'escola', 'igreja', 'campo', 'patio'], kd = kinds[(cnt[q.id] / every - 1) % kinds.length], w2 = kd === 'predio' ? 17 : 27, d2 = Math.max(S.d, 26), c2 = r.at(s + w2 / 2), P2 = frame(c2.x + c2.ux * sd * off, c2.z + c2.uz * sd * off, Math.atan2(-c2.ux * sd, -c2.uz * sd)); if (s + w2 < r.LL && lotFree(P2, w2, d2, q)) { REC.push([W.roads.indexOf(r), sd, +s.toFixed(1), w2, d2, kd]); mark(P2, w2, d2); special(q, c2.x + c2.ux * sd * off, c2.z + c2.uz * sd * off, Math.atan2(-c2.ux * sd, -c2.uz * sd), w2, d2, kd); s += w2; ok = true; n++; break; } } }
          void lwU; REC.push([W.roads.indexOf(r), sd, +s.toFixed(1), +lw.toFixed(1), +ld.toFixed(1)]); mark(P, lw, ld); S.fn(q, x, z, ry, lw, ld); n++; s += lw + S.gap; ok = true; break; }
        if (!ok) s += 2.5;
      }
    }
    W.lots = n; streetLife();
  }
  function streetLife() {
    for (const r of W.roads.filter((r) => r.sw && r.at && r.name !== 'Rodovia das Ilhas')) for (const sd of [-1, 1]) {
      // street lamps + street trees + wires
      const urban = r.type === 'hwy' || (r.zone && ['centro', 'popular'].includes((W.zone[r.zone] || {}).kind)), st = r.type === 'hwy' ? 34 : 38;
      for (let t = (sd > 0 ? 14 : 14 + st / 2); t < r.LL - 8; t += st) { const m = r.at(t), x = m.x + m.ux * sd * (r.w / 2 + 0.5), z = m.z + m.uz * sd * (r.w / 2 + 0.5), o = G.roadAt(x, z, r); if (o && o.d < o.o.w / 2 + 1.5 || DS.solmar(x, z) || Math.abs(m.y) > 0.02) continue; if (r.type !== 'hwy' && sd < 0 && t % 2 < 1) { /* one side only on narrow streets */ }
        const d = chunk(x, z, r.type === 'hwy' ? 520 : 330); DS.lamp(d, x, z, Math.atan2(-m.ux * sd, -m.uz * sd), Y); G.addCol(x - 0.14, x + 0.14, z - 0.14, z + 0.14, 8, false);
        if (r.type === 'hwy' || (urban && R() < 0.5)) { const tt = t + st / 2, m2 = r.at(tt), x2 = m2.x + m2.ux * sd * (r.w / 2 + 0.9), z2 = m2.z + m2.uz * sd * (r.w / 2 + 0.9), o2 = G.roadAt(x2, z2, r); if (tt < r.LL - 8 && Math.abs(m2.y) < 0.02 && !(o2 && o2.d < o2.o.w / 2 + 2)) DS.tree(r.name.includes('Beira') || r.name.includes('Palmeiras') ? 1 : R() < 0.75 ? 0 : 1, x2, z2, rr(0.62, 0.85), null, 0.1); } }
      if (r.local && r.LL > 60) { const nP = Math.floor(r.LL / 46); for (let k = 0; k < nP; k++) if (R() < 0.4) { const m = r.at(20 + k * 46 + R() * 10); parkSpots.push([m.x + m.ux * sd * (r.w / 2 - 1.15), m.z + m.uz * sd * (r.w / 2 - 1.15), Math.atan2(m.dx, m.dz) + (sd > 0 ? 0 : Math.PI), 1]); } }
    }
  }
  DS.builders.push({ name: 'bairros', label: 'Construindo os bairros, casa por casa…', fn: fill });

  // ---------------------------------------------------------------- Vila Quebrada: gang corners, court, mural, wires
  DS.builders.unshift({ name: 'quebradaPraca', label: 'Pintando os muros da quebrada…', fn() {
    const q = W.zone.quebrada, d = chunk(-1240, -540, 420);
    // court + campinho on a free block
    const court = (x, z, ry, w, l, col) => { DS.box(d.vc, w, 0.1, l, x, 0, z, ry, col); DS.occMark(x, z, w + 3, l + 3, ry); const P = (u, v) => [x + u * Math.cos(ry) + v * Math.sin(ry), z - u * Math.sin(ry) + v * Math.cos(ry)]; const ln = (u, v, a, b) => { const [px, pz] = P(u, v); DS.box(d.vc, a, 0.115, b, px, 0, pz, ry, '#e9e4d2'); }; for (const s of [-1, 1]) { ln(s * (w / 2 - 0.5), 0, 0.12, l - 1); ln(0, s * (l / 2 - 0.5), w - 1, 0.12); } ln(0, 0, w - 1, 0.12);
      for (const s of [-1, 1]) { const [px, pz] = P(0, s * (l / 2 - 0.9)); DS.cyl(d.metal, 0.09, 0.11, 3.6, 8, px, 0, pz, '#555'); const [bx, bz] = P(0, s * (l / 2 - 1.6)); DS.box(d.vc, 1.8, 1.1, 0.08, bx, 2.9, bz, ry, '#f4f4f0'); DS.cyl(d.vc, 0.24, 0.24, 0.04, 12, ...((p) => [p[0], 3.05, p[1]])(P(0, s * (l / 2 - 1.95))), '#e0561f'); G.addCol(px - 0.2, px + 0.2, pz - 0.2, pz + 0.2, 3.6, false); }
      const C = [[-w / 2 - 1, -l / 2 - 1], [w / 2 + 1, -l / 2 - 1], [w / 2 + 1, l / 2 + 1], [-w / 2 - 1, l / 2 + 1]].map((c) => P(...c)); fence(d, C[0], C[1], 3); fence(d, C[1], C[2], 3); fence(d, C[2], C[3], 3); };
    court(-1243, -545, 0, 15, 28, '#5f7f6a'); DS.life.push({ type: 'gang', x: -1243, z: -545, n: 5 });
    const mural = (x, z, ry, w, h, bg, t, sub, fg) => { const D = chunk(x, z, 420); DS.box(D.vc, w, h, 0.25, x, 0, z, ry, '#b9b2a4'); DS.col(x, z, w, 0.3, ry, h); DS.sign(D, t, { bg, fg, bd: fg, sub }, x + Math.sin(ry) * 0.2, h * 0.52, z + Math.cos(ry) * 0.2, ry, w * 0.9, h * 0.8); };
    mural(-1289, -430, Math.PI / 2, 11, 3.2, '#1f5a34', 'VILA QUEBRADA', 'AQUI É NÓIS • RESPEITA A FAMÍLIA', '#ffe14d'); mural(-716, -418, -Math.PI / 2, 11, 3.2, '#5a1f6b', 'QUEBRADA', 'LADO OESTE • SOLMAR', '#7dff9a');
    // signs at the dead ends + a crew at the end of each
    const own = W.culs.filter((c) => c.r.zone === 'quebrada'); own.forEach((c, i) => { const P = c.r.P, a = P[0], b = P[1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = -(b[1] - a[1]) / l, uz = (b[0] - a[0]) / l, x = a[0] + (b[0] - a[0]) / l * 15 + ux * 6.2, z = a[1] + (b[1] - a[1]) / l * 15 + uz * 6.2, D = chunk(x, z);
      DS.cyl(D.metal, 0.05, 0.05, 2.7, 6, x, 0, z, '#888'); DS.sign(D, 'RUA SEM SAÍDA', { bg: '#f2c200', fg: '#111111', bd: '#111111' }, x, 2.6, z, Math.atan2(a[0] - b[0], a[1] - b[1]), 1.5, 0.45);
      if (i % 2 === 0) DS.life.push({ type: 'gang', x: c.x + 3, z: c.z + 2, n: 3 + (i % 3) }); });
    // trainers hanging from the wires over the streets
    for (const r of W.roads.filter((o) => o.zone === 'quebrada' && !o.art)) { const n = r.P.length; for (let k = 3; k < n - 2; k += 6) { const a = r.P[k], b = r.P[k + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = -(b[1] - a[1]) / l * 6.4, uz = (b[0] - a[0]) / l * 6.4, D = chunk(a[0], a[1]); for (const s of [-1, 1]) DS.cyl(D.vc, 0.12, 0.16, 8, 6, a[0] + ux * s, 0, a[1] + uz * s, '#6b5a48'); for (let w = 0; w < 2; w++) { DS.beam(D.vc, a[0] - ux, 7.5 - w * 0.4, a[1] - uz, a[0], 6.7 - w * 0.4, a[1], 0.04, '#151515'); DS.beam(D.vc, a[0], 6.7 - w * 0.4, a[1], a[0] + ux, 7.5 - w * 0.4, a[1] + uz, 0.04, '#151515'); }
      if (k % 4 < 2) for (const s of [-0.12, 0.12]) { DS.box(D.vc, 0.1, 0.12, 0.28, a[0] + s, 5.7 + s, a[1], 0.4, '#f4f4f0'); DS.box(D.vc, 0.02, 0.6, 0.02, a[0] + s, 5.8, a[1], 0, '#eee'); } } }
    // rival crew: Vila Vermelha
    mural(-2010, -1180, Math.PI / 2, 11, 3.2, '#7a1414', 'VILA VERMELHA', 'QUEM É DE FORA NÃO ENTRA', '#ffffff');
    { const rs = W.roads.filter((r) => r.zone === 'vilavermelha' && r.L > 90); rs.slice(0, 5).forEach((r, i) => { const P = r.P[Math.floor(r.P.length * 0.4)], n = r.P[Math.floor(r.P.length * 0.4) + 1], l = Math.hypot(n[0] - P[0], n[1] - P[1]); DS.life.push({ type: 'gang', x: P[0] - (n[1] - P[1]) / l * 5.9, z: P[1] + (n[0] - P[0]) / l * 5.9, n: 3 + (i % 3) }); }); }
    void q;
  } });
  // marina with jetties and boats (north-east beach) + skate park (south-east promenade)
  DS.builders.push({ name: 'marina', label: 'Atracando os barcos da marina…', fn() {
    { const z0 = 905, cx = G.coastX(z0), d = DS.district('marina', { x0: cx - 60, x1: cx + 170, z0: z0 - 80, z1: z0 + 80, hide: 900 }), y = 0.7; // deck level
      const deck = (x0, x1, za, zb) => { DS.box(d.vc, x1 - x0, 0.25, zb - za, (x0 + x1) / 2, y - 0.25, (za + zb) / 2, 0, '#a58560'); DS.pad((x0 + x1) / 2, (za + zb) / 2, x1 - x0, zb - za, 0, y); for (let x = x0 + 2; x < x1; x += 9) for (const z of [za + 0.4, zb - 0.4]) DS.cyl(d.vc, 0.16, 0.16, 4.6, 6, x, y - 4.2, z, '#5f4a35'); };
      deck(cx - 34, cx + 150, z0 - 2.4, z0 + 2.4); { const [a] = [cx - 34]; const g = DS.colz(new T.BoxGeometry(6, 0.2, 4.8).rotateZ(0.16), '#a58560'); DS.xf(g, a - 2.9, y - 0.5, z0, 0); d.vc.push(g); }
      const boat = (x, z, ry, k) => { const L = d.vc, hull = pick(['#f4f6f8', '#1d3f6e', '#f4f6f8', '#8a1f1f', '#f0ede2']), w = 3 * k, l = 9 * k; const g = DS.colz(new T.CylinderGeometry(1, 0.62, 1.5 * k, 4, 1).rotateY(Math.PI / 4), hull); g.scale(w * 0.72, 1, l * 0.62); DS.xf(g, x, 0, z, ry); L.push(g); DS.box(L, w * 0.8, 0.1, l * 0.7, x, 0.72 * k, z, ry, '#c9a878'); DS.box(L, w * 0.62, 1.1 * k, l * 0.3, x, 0.8 * k, z, ry, '#ffffff'); DS.box(d.glass, w * 0.64, 0.4 * k, l * 0.31, x, 1.25 * k, z, ry, '#1d2a33'); if (R() < 0.35) { DS.cyl(L, 0.06, 0.08, 9 * k, 6, x, 0.8, z, '#eee'); } DS.col(x, z, w, l * 0.85, ry, 2.2 * k, -3); };
      for (const f of [30, 66, 102, 138]) { deck(cx + f - 1.3, cx + f + 1.3, z0 - 40, z0 - 2.4); deck(cx + f - 1.3, cx + f + 1.3, z0 + 2.4, z0 + 40); for (const s of [-1, 1]) for (let k = 0; k < 4; k++) for (const e of [-1, 1]) if (R() < 0.72) boat(cx + f + e * 6.6, z0 + s * (9 + k * 8.4), Math.PI / 2, rr(0.8, 1.15)); }
      DS.sign(d, 'MARINA SOLMAR', { bg: '#0f3d6e', fg: '#ffffff', bd: '#ffffff', sub: 'IATE CLUBE' }, cx - 36, 4.4, z0 + 4, -Math.PI / 2, 7, 1.75); for (const s of [-3, 3]) DS.cyl(d.metal, 0.08, 0.08, 4.6, 6, cx - 36, -0.2, z0 + 4 + s, '#888'); W.marina = [cx - 45, z0]; }
    { const x = 455, z = 760, d = DS.district('skate', { x0: x - 30, x1: x + 30, z0: z - 25, z1: z + 25, hide: 600 }), y = 0.3, C = '#b9b6ae'; DS.box(d.vc, 50, 1.4, 34, x, y - 1.4, z, 0, C); DS.pad(x, z, 50, 34, 0, y); DS.occMark(x, z, 54, 38);
      const steps = (cx2, cz2, w, l, h, dir, n = 7) => { for (let k = 0; k < n; k++) { const t = k / n, hh = h * Math.pow((k + 1) / n, 2), a = (l / n) * (k + 0.5) - l / 2, px = cx2 + (dir === 'x' ? a : dir === '-x' ? -a : 0), pz = cz2 + (dir === 'z' ? a : dir === '-z' ? -a : 0), al = dir.includes('x'); DS.box(d.vc, al ? l / n : w, hh, al ? w : l / n, px, y, pz, 0, k % 2 ? '#aaa79f' : C); DS.pad(px, pz, al ? l / n : w, al ? w : l / n, 0, y + hh); void t; } };
      steps(x - 21, z, 26, 6, 2.2, '-x'); steps(x + 21, z, 26, 6, 2.2, 'x'); steps(x - 3, z - 4, 6, 3.4, 0.9, 'x', 5); steps(x + 3, z - 4, 6, 3.4, 0.9, '-x', 5); DS.box(d.vc, 2.7, 0.9, 6, x, y, z - 4, 0, C); DS.pad(x, z - 4, 2.7, 6, 0, y + 0.9);
      for (const [a, b, l] of [[-8, 9, 7], [8, 9, 7]]) { DS.beam(d.metal, x + a - l / 2, y + 0.45, z + b, x + a + l / 2, y + 0.45, z + b, 0.08, '#e0b03a', true); for (const s of [-1, 1]) DS.box(d.metal, 0.07, 0.45, 0.07, x + a + s * (l / 2 - 0.3), y, z + b, 0, '#888'); }
      DS.sign(d, 'SKATE PARK', { bg: '#141414', fg: '#7dff9a', bd: '#7dff9a', neon: true }, x, y + 3.6, z - 17, 0, 8, 2); for (const s of [-3.6, 3.6]) DS.cyl(d.metal, 0.08, 0.08, 3.6, 6, x + s, y, z - 17.1, '#777'); for (const s of [-24, 24]) DS.lamp(d, x + s, z + 16, Math.PI, y); }
  } });

  // ---------------------------------------------------------------- shops on the ground floors
  DS.builders.push({ name: 'comercio', label: 'Abrindo as portas do comércio…', fn() {
    const want = { quebrada: [], popular: 0 }; void want;
    const LIST = {
      centrobravo: [['gun', 'ARMAS DO PORTO'], ['bar', 'BOTECO DO MARUJO'], ['conv', 'MERCADINHO DO CAIS'], ['bar', 'BAR SEREIA DO PORTO'], ['lanche', 'CAFÉ DO CAIS']], luzoeste: [['bar', 'BOTECO SOL A SOL'], ['conv', 'MERCEARIA DA LUZ']],
      baixada: [['bar', 'BAR DA DONA CIDA'], ['conv', 'MERCEARIA SÃO JOSÉ'], ['lanche', 'PASTELARIA DA VILA'], ['oficina', 'BORRACHARIA DO TIÃO']], vilaoperaria: [['bar', 'BOTECO DO PELÉ'], ['gun', 'ARMAS DA VILA'], ['conv', 'EMPÓRIO OPERÁRIO'], ['bar', 'BAR DO CAMINHONEIRO'], ['oficina', 'OFICINA DO ZÉ']],
      santoandre: [['bar', 'BAR DA PRAÇA'], ['lanche', 'LANCHONETE SANTO ANDRÉ'], ['conv', 'MERCADINHO BOA VISTA'], ['bar', 'BAR DO MORRO']], zonanorte: [['bar', 'BOTECO ZONA NORTE'], ['gun', 'ARMAS & CIA'], ['conv', 'MERCADO DO POVO'], ['lanche', 'PADARIA PÃO QUENTE'], ['bar', 'BAR DO ZECA']],
      novasolmar: [['conv', 'EXPRESS 24H'], ['lanche', 'CAFÉ NOVA SOLMAR'], ['bar', 'CHOPERIA CENTRAL']], zonasul: [['bar', 'CHOPERIA BEIRA-MAR'], ['conv', 'EMPÓRIO ZONA SUL'], ['lanche', 'AÇAÍ DA PRAIA'], ['bar', 'BAR DO SURFISTA']], altodamare: [['bar', 'BAR MARÉ ALTA'], ['conv', 'CONVENIÊNCIA MARÉ'], ['lanche', 'TAPIOCARIA DO PORTO']] };
    for (const id in LIST) { const used = [], F = (faces[id] || []).slice().sort(() => R() - 0.5); for (const [type, name] of LIST[id]) { const f = F.find((c) => c.lw >= 5.6 && !used.some((u) => Math.hypot(u.x - c.x, u.z - c.z) < 90) && !used.includes(c)); if (!f) continue; used.push(f); DS.shop(chunk(f.x, f.z), type, name, f.x, f.z, f.top, f.ry, { w: Math.min(6.4, f.lw - 0.4), groundY: Y, tables: 3 }); } }
  } });
  // the quebrada's own corner shops (reserved before the houses)
  DS.builders.splice(1, 0, { name: 'quebradaLojas', label: 'Abrindo a mercearia da esquina…', fn() {
    for (const [x, z, ry, type, name] of [[-1283, -468, 0, 'bar', 'BAR DO MIRO'], [-725, -386, Math.PI, 'conv', 'MERCEARIA DA QUEBRADA'], [-1283, -276, 0, 'gun', 'ARMAS DO BECO'], [-724, -618, 0, 'oficina', 'LAVA-JATO LOWRIDER']]) {
      const P = frame(x, z, ry), F = farOf(W.zone.quebrada, x, z), [bx, bz] = P(0, 6); if (!lotFree(P, 11, 13, null)) { console.warn('loja sem espaço', name); continue; } mark(P, 13, 15); DS.bld(F, bx, 0, bz, 11, 11.6, 5, ry, pick(['#d8a58c', '#c9c2b2', '#8fb5a8']), 6, R(), { par: 0.8 }); const [fx, fz] = P(0, 0.2); DS.shop(chunk(x, z), type, name, fx, fz, Y, ry, { w: 6.4, groundY: Y, tables: 3 }); }
  } });

  // ---------------------------------------------------------------- Parque Central + golf
  DS.builders.push({ name: 'parque', label: 'Plantando o Parque Central…', fn() {
    const K = W.park, L = W.lake, d = DS.district('parque', { hide: 620 }), mx = L.x, mz = L.z;
    const path = (pts, w) => { for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(l / 8)); const g = new T.PlaneGeometry(w, l + 0.6, 1, n).rotateX(-Math.PI / 2).rotateY(Math.atan2(bx - ax, bz - az)), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k) + (ax + bx) / 2, z = p.getZ(k) + (az + bz) / 2; p.setXYZ(k, x, G.terrain(x, z) + 0.07, z); } g.computeVertexNormals(); d.plain.push(DS.colz(g, '#fff')); for (let t = 0; t <= l; t += 4) DS.occMark(ax + (bx - ax) * t / l, az + (bz - az) * t / l, w + 2, w + 2); } };
    const ring = []; for (let k = 0; k <= 40; k++) { const a = (k / 40) * Math.PI * 2; let r = 1.62; ring.push([mx + Math.cos(a) * L.rx * r, mz + Math.sin(a) * L.rz * r]); } path(ring, 4);
    const at = (a) => [mx + Math.cos(a) * L.rx * 1.62, mz + Math.sin(a) * L.rz * 1.62];
    path([[K.x0 + 4, K.z0 + 4], [-1200, 20], at(3.8)], 4); path([[K.x1 - 4, K.z0 + 4], [-840, 0], at(5.6)], 4); path([[K.x0 + 4, K.z1 - 4], [-1190, 380], at(2.4)], 4); path([[K.x1 - 4, K.z1 - 4], [-830, 390], at(0.8)], 4); path([[-1010, K.z0], [-1015, -30], at(4.71)], 5); path([[-1010, K.z1], [-1005, 400], at(1.57)], 5); path([[K.x1, 190], [-790, 195], at(0)], 5); path([[K.x0, 200], [-1250, 200], at(Math.PI)], 5);
    // playground, court, bandstand, food carts, benches
    const flat = (x, z, w, dd, col) => { const [lo, hi] = DS.footH(x, z, w, dd); DS.box(d.vc, w, hi - lo + 0.5, dd, x, lo - 0.4, z, 0, col); DS.pad(x, z, w, dd, 0, hi + 0.1); DS.occMark(x, z, w + 3, dd + 3); return hi + 0.1; };
    { const x = -1190, z = 110, y = flat(x, z, 34, 26, '#d9c79a'); const S = (a, b, c, e, f, g, col) => DS.box(d.vc, a, b, c, x + e, y + f, z + g, 0, col);
      for (const s of [-3, 3]) { DS.beam(d.vc, x - 10 + s, y, z - 2, x - 10 + s, y + 2.6, z, 0.12, '#d62d20'); DS.beam(d.vc, x - 10 + s, y, z + 2, x - 10 + s, y + 2.6, z, 0.12, '#d62d20'); } S(6, 0.1, 0.1, -10, 2.55, 0, '#f2c200'); for (const s of [-1.5, 1.5]) { S(0.05, 1.9, 0.05, -10 + s - 0.25, 0.65, 0, '#555'); S(0.05, 1.9, 0.05, -10 + s + 0.25, 0.65, 0, '#555'); S(0.6, 0.06, 0.3, -10 + s, 0.6, 0, '#1d4e9e'); }
      S(1.8, 0.1, 1.8, 6, 1.8, -2, '#1d8a5a'); for (const [a, b] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) S(0.1, 2.9, 0.1, 6 + a, 0, -2 + b, '#f2c200'); DS.beam(d.vc, x + 6, y + 1.8, z - 1, x + 6, y + 0.2, z + 3, 0.7, '#e0561f'); DS.cyl(d.vc, 2, 2, 0.15, 16, x - 1, y + 0.3, z + 7, '#7b3fa0'); DS.box(d.vc, 4, 0.12, 0.3, x + 10, y + 0.6, z + 6, 0.3, '#d62d20'); }
    { const x = -850, z = 330, y = flat(x, z, 30, 17, '#3f7f9a'); for (const [w, l, u, v] of [[28, 0.12, 0, 7.6], [28, 0.12, 0, -7.6], [0.12, 15.2, 13.9, 0], [0.12, 15.2, -13.9, 0], [0.12, 15.2, 0, 0]]) DS.box(d.vc, w, 0.02, l, x + u, y, z + v, 0, '#f4f4f0'); for (const s of [-1, 1]) { DS.box(d.vc, 0.12, 2.1, 0.12, x + s * 13.6, y, z - 1.5, 0, '#fff'); DS.box(d.vc, 0.12, 2.1, 0.12, x + s * 13.6, y, z + 1.5, 0, '#fff'); DS.box(d.vc, 0.12, 0.12, 3.1, x + s * 13.6, y + 2.1, z, 0, '#fff'); } }
    { const x = -1010, z = 5, y = flat(x, z, 12, 12, '#d8d2c4'); DS.cyl(d.vc, 4.2, 4.6, 0.8, 8, x, y, z, '#efe9dc'); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; DS.cyl(d.vc, 0.13, 0.13, 3, 6, x + Math.sin(a) * 3.8, y + 0.8, z + Math.cos(a) * 3.8, '#fff'); } DS.cyl(d.vc, 0.2, 5, 2, 8, x, y + 3.8, z, '#a8472a'); G.addCol(x - 4, x + 4, z - 4, z + 4, y + 0.8, false); }
    for (const [x, z, n, t, ry] of [[-880, 262, 'ÁGUA DE COCO', 'lanche', -2.2], [-1150, 300, 'PIPOCA & CHURROS', 'lanche', 2.4]]) { const y = flat(x, z, 5, 4, '#cfc9bb'); DS.box(d.vc, 3, 2.3, 2, x, y, z, 0, pick(['#e0561f', '#1d8a5a'])); DS.box(d.vc, 3.8, 0.1, 3, x, y + 2.5, z, 0, '#f4f4f0'); G.addCol(x - 1.5, x + 1.5, z - 1, z + 1, y + 2.4, true); DS.sign(d, n, { bg: '#0a7d3b', fg: '#ffffff', bd: '#ffd200' }, x, y + 3, z + 1.1, 0, 3, 0.75); DS.shopList.push({ type: t, name: n, x, z: z + 2.4, district: 'parque' }); G.World.drinkSpots.push({ x, z: z + 2, y }); void ry; }
    for (let k = 0; k < 40; k += 2) { const a = (k + 0.5) / 40 * 6.283, x = mx + Math.cos(a) * L.rx * 1.76, z = mz + Math.sin(a) * L.rz * 1.76, y = G.terrain(x, z), ry = Math.atan2(mx - x, mz - z); if (k % 4) { DS.lamp(d, x, z, ry, y); continue; } if (!DS.occFree(x, z, 2, 1)) continue; DS.box(d.vc, 1.8, 0.08, 0.5, x, y + 0.42, z, ry, '#8a5a34'); DS.box(d.vc, 1.8, 0.45, 0.08, x - Math.sin(ry) * 0.28, y + 0.5, z - Math.cos(ry) * 0.28, ry, '#8a5a34'); for (const s of [-0.7, 0.7]) DS.box(d.vc, 0.08, 0.44, 0.45, x + Math.cos(ry) * s, y, z - Math.sin(ry) * s, ry, '#333'); DS.occMark(x, z, 2.4, 1.6, ry); }
    for (const [x, z] of [[-1090, 90], [-900, 100], [-1140, 385], [-930, 400], [-1220, 250], [-810, 250], [-1080, -20], [-890, -30]]) if (!DS.nearRoad(x, z, 3)) { DS.picnic(d, x, z, G.terrain(x, z) + 0.06, R() * 6); DS.occMark(x, z, 6, 6); }
    for (let k = 0; k < 900; k++) { const x = rr(K.x0 + 5, K.x1 - 5), z = rr(K.z0 + 5, K.z1 - 5), l = W.lakeR(x, z); if (l < 1.34 || !DS.occFree(x, z, 3, 3) || DS.nearRoad(x, z, 5)) continue; if (G.noise(x * 0.02, z * 0.02) < 0.42 && R() < 0.8) continue; DS.tree(R() < 0.72 ? 0 : R() < 0.5 ? 1 : 4, x, z, rr(0.8, 1.35), new T.Color().setHSL(0.24 + R() * 0.08, 0.42, 0.42 + R() * 0.14).getHex()); DS.occMark(x, z, 3, 3); }
    // iron railing + gates around the park
    // golf: flags, greens, club house, trees
    const g = W.golf, dg = DS.district('golfe', { hide: 700 }); for (let k = 0; k < 7; k++) { const x = rr(g.x0 + 40, g.x1 - 40), z = rr(g.z0 + 35, g.z1 - 35), y = G.terrain(x, z); DS.drape(dg.plain, x, z, 16, 13, R() * 3, 0.06, 4, '#7fcf5a'); DS.cyl(dg.vc, 0.03, 0.03, 2.4, 5, x, y, z, '#fff'); DS.box(dg.vc, 0.7, 0.45, 0.03, x + 0.38, y + 1.9, z, 0, '#d62d20'); }
    for (let k = 0; k < 160; k++) { const x = rr(g.x0 + 4, g.x1 - 4), z = rr(g.z0 + 4, g.z1 - 4); if (G.noise(x * 0.018 + 5, z * 0.018) > 0.42 && R() < 0.85) continue; DS.tree(R() < 0.7 ? 0 : 1, x, z, rr(0.8, 1.2), '#5f8c3e'); }
  } });
})();

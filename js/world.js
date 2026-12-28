// ============================================================================
// SOLMAR CITY — world.js (owner: lead)
// The island: one huge city (~12 km²), beaches all around, parks and a river inside, one mountain.
//  * Solmar (the existing city, beach, pier, serra) stays exactly where it is,
//    on the east coast; the rest of the island is generated around it.
//  * Geography: Serra Grande (one big mountain), rolling countryside, the
//    sertão (dry south-west), two rivers, a harbour bay in the north-west.
//  * Highways / country roads / dirt roads as polylines with a smoothed,
//    slope-limited grade; terrain is cut and filled to meet them; where a road
//    crosses water it becomes a bridge (deck, piers, rails; towers + cables on
//    long spans).
//  * Terrain is streamed in 500 m tiles with 3 levels of detail and skirts.
//  * Shore distance field texture so the ocean foams on every coast.
// Data for other modules: G.World = { bounds, zones, roads, rivers, labels }.
// ============================================================================
(function () {
  const G = window.G, T = G.T;
  const WL = G.WL;
  const B = { x0: -2700, x1: 2800, z0: -1950, z1: 2050 }; // terrain extent (sea beyond)
  const MP = window.MAPA; // coast, streets and districts traced from the approved map picture (js/mapa.js)

  // ---------------------------------------------------------------- layout
  // Gentle relief everywhere (streets go up and down), flat plates for the airport, the base and the port.
  const TT0 = performance.now(), TT = [];
  const RIVERS = [], RAILS = [], CULS = [], KEYS = [], swampW = () => 0;
  const inPoly = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const KIND = { nobre: 'nobre', familiar: 'bairro', vermelha: 'campo', zonasul: 'orla', jardins: 'bairro', centro: 'centro', leste2: 'bairro', noturna: 'lazer', jardimsol: 'bairro', leste: 'campo', praia: 'praia', porto: 'industrial', aeroporto: 'airport', base: 'military', parque: 'park' };
  const ZONES = MP.zonas.map(([id, name, poly]) => { const X = poly.map((q) => q[0]), Z = poly.map((q) => q[1]); return { id, name, poly, kind: KIND[id], x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z), noFlatten: true }; });
  const zoneById = Object.fromEntries(ZONES.map((z) => [z.id, z]));
  const ZG = 8, ZNX = Math.ceil((B.x1 - B.x0) / ZG), ZNZ = Math.ceil((B.z1 - B.z0) / ZG), zGrid = new Uint8Array(ZNX * ZNZ);
  ZONES.forEach((q, n) => { for (let j = Math.max(0, ((q.z0 - B.z0) / ZG) | 0); j <= Math.min(ZNZ - 1, (q.z1 - B.z0) / ZG); j++) for (let i = Math.max(0, ((q.x0 - B.x0) / ZG) | 0); i <= Math.min(ZNX - 1, (q.x1 - B.x0) / ZG); i++) if (!zGrid[j * ZNX + i] && inPoly(q.poly, B.x0 + (i + 0.5) * ZG, B.z0 + (j + 0.5) * ZG)) zGrid[j * ZNX + i] = n + 1; });
  const zoneAt = (x, z) => { const i = Math.floor((x - B.x0) / ZG), j = Math.floor((z - B.z0) / ZG); return i < 0 || j < 0 || i >= ZNX || j >= ZNZ ? null : ZONES[zGrid[j * ZNX + i] - 1] || null; };
  // flatness of a district (0 = plate, 1 = hilly), blurred so plates run out softly
  const FL = { airport: 0, military: 0, industrial: 0.05, centro: 0.5, noturna: 0.35, praia: 0.25, orla: 0.6, park: 0.8, quebrada: 0.8, nobre: 1.2, bairro: 1, campo: 0.75, lazer: 0.35 };
  const FG = new Float32Array(ZNX * ZNZ); for (let k = 0; k < FG.length; k++) { const q = ZONES[zGrid[k] - 1]; FG[k] = q ? FL[q.kind] : 0.7; }
  for (let it = 0; it < 3; it++) for (const [d, n, m] of [[1, ZNX, ZNZ], [ZNX, ZNZ, ZNX]]) { const w = 7, t = new Float32Array(n); for (let a = 0; a < m; a++) { const o = d === 1 ? a * ZNX : a; let u = 0; for (let k = -w; k <= w; k++) u += FG[o + G.clamp(k, 0, n - 1) * d]; for (let k = 0; k < n; k++) { t[k] = u / (2 * w + 1); u += FG[o + G.clamp(k + w + 1, 0, n - 1) * d] - FG[o + G.clamp(k - w, 0, n - 1) * d]; } for (let k = 0; k < n; k++) FG[o + k * d] = t[k]; } }
  const bil = (A, NX, NZ, u, v) => { u = G.clamp(u, 0, NX - 1.001); v = G.clamp(v, 0, NZ - 1.001); const i = u | 0, j = v | 0, fu = u - i, fv = v - j, k = j * NX + i; return (A[k] * (1 - fu) + A[k + 1] * fu) * (1 - fv) + (A[k + NX] * (1 - fu) + A[k + NX + 1] * fu) * fv; };
  const flatK = (x, z) => bil(FG, ZNX, ZNZ, (x - B.x0) / ZG - 0.5, (z - B.z0) / ZG - 0.5);
  // coast: signed distance grid (16 m)
  const GS = 16, GX0 = B.x0 - 640, GZ0 = B.z0 - 640, GNX = Math.ceil((B.x1 - B.x0 + 1280) / GS) + 1, GNZ = Math.ceil((B.z1 - B.z0 + 1280) / GS) + 1, SDG = new Float32Array(GNX * GNZ);
  { const E = []; for (const c of MP.costa) for (let a = 0, b = c.length - 1; a < c.length; b = a++) E.push(c[a][0], c[a][1], c[b][0], c[b][1]); const F = new Float64Array(E), n = F.length;
    for (let j = 0; j < GNZ; j++) for (let i = 0; i < GNX; i++) { const x = GX0 + i * GS, z = GZ0 + j * GS; let d2 = 1e12, ins = false;
      for (let q = 0; q < n; q += 4) { const ax = F[q], az = F[q + 1], bx = F[q + 2], bz = F[q + 3], dx = bx - ax, dz = bz - az; if ((az > z) !== (bz > z) && x < (dx * (z - az)) / dz + ax) ins = !ins; let t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz); t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = x - ax - dx * t, ez = z - az - dz * t, e = ex * ex + ez * ez; if (e < d2) d2 = e; }
      SDG[j * GNX + i] = Math.sqrt(d2) * (ins ? 1 : -1) + 9 * (G.noise(x * 0.012, z * 0.012) - 0.5); } }
  function landSD(x, z) { return bil(SDG, GNX, GNZ, (x - GX0) / GS, (z - GZ0) / GS); }
  const LAGO = MP.lago, lakeC = [LAGO.reduce((a, q) => a + q[0], 0) / LAGO.length, LAGO.reduce((a, q) => a + q[1], 0) / LAGO.length];
  function lakeD(x, z) { let d2 = 1e12, ins = false; for (let a = 0, b = LAGO.length - 1; a < LAGO.length; b = a++) { const [ax, az] = LAGO[a], [bx, bz] = LAGO[b], dx = bx - ax, dz = bz - az; if ((az > z) !== (bz > z) && x < (dx * (z - az)) / dz + ax) ins = !ins; const t = G.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), ex = x - ax - dx * t, ez = z - az - dz * t; d2 = Math.min(d2, ex * ex + ez * ez); } return Math.sqrt(d2) * (ins ? -1 : 1); }
  const PARK = zoneById.parque, LAKE = { x: lakeC[0], z: lakeC[1], rx: 110, rz: 160 }, MOUNT = { x: 0, z: 9e5, rx: 1, rz: 1, h: 0 }, GOLF = { x0: 9e5, x1: 9e5 + 1, z0: 9e5, z1: 9e5 + 1 }, HILL = { x: 9e5, z: 9e5, r: 1, h: 0 }, AIR = zoneById.aeroporto;
  const nearLake = (x, z) => Math.abs(x - LAKE.x) < 260 && Math.abs(z - LAKE.z) < 300;
  const riverD = () => 1e9, mountR = () => 9, lakeR = (x, z) => (nearLake(x, z) ? Math.max(0, 1 + lakeD(x, z) / 90) : 9);
  const inAir = (x, z) => { const q = zoneAt(x, z); return !!q && q.kind === 'airport'; };
  function segDist(px, pz, pts) { let best = 1e9, bi = 0, bt = 0; for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], dx = bx - ax, dz = bz - az, t = G.clamp(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(px - ax - dx * t, pz - az - dz * t); if (d < best) { best = d; bi = i; bt = t; } } return [best, bi, bt]; }
  // rocky stretches of coast (cliffs with boulders) alternate with sand
  const SANDY = [[-420, 1010, 620], [470, 1010, 420], [1050, 1080, 260], [-1900, -60, 520], [-1420, 700, 230], [2050, 420, 380], [1130, -560, 330], [-1200, -520, 420], [-760, -900, 330], [640, -1100, 300]];
  const sandK = (x, z) => { let k = 0; for (const [a, b, r] of SANDY) k = Math.max(k, 1 - G.smooth(r * 0.72, r, Math.hypot(x - a, z - b))); return k; };

  // ---------------------------------------------------------------- natural terrain
  const FLATS = (MP.planos || []).map(([x, z, hw, hd, b, rx, rz]) => ({ x, z, hw, hd, b, rx, rz, y: null }));
  function naturalTerrain(x, z) { let h = rawTerrain(x, z); for (const f of FLATS) { const dx = Math.abs(x - f.x) - f.hw, dz = Math.abs(z - f.z) - f.hd; if (dx > f.b || dz > f.b) continue; if (f.y === null) f.y = rawTerrain(f.rx, f.rz); const d = Math.hypot(Math.max(0, dx), Math.max(0, dz)); if (d < f.b) h = G.lerp(f.y, h, G.smooth(0, f.b, d)); } return h; }
  function rawTerrain(x, z) {
    const sd = landSD(x, z); if (sd < 0) { const q = -sd; return WL - 0.2 - Math.min(24, q * 0.06 + 0.16 * Math.max(0, q - 9)) + 1.1 * (G.noise(x * 0.03, z * 0.03) - 0.5) * G.smooth(20, 60, q); }
    const fk = flatK(x, z), sk = sandK(x, z);
    const beach = (WL + 0.08) * (1 - G.smooth(0, 34, sd)) + 2.2 * G.smooth(8, 46, sd), cliff = WL + 3.4 * G.smooth(0, 9, sd) + 0.2; let h = G.lerp(cliff, beach, sk);
    const rl = 21 * G.noise(x / 300 + 11.3, z / 300 + 4.1) + 6.5 * G.noise(x / 125 + 3.7, z / 125 + 8.2);
    h += rl * fk * G.smooth(40, 210, sd) * 0.82 + (1 - Math.min(1, fk)) * 1.2 * G.smooth(20, 90, sd);
    if (nearLake(x, z)) { const l = lakeD(x, z); h = l < 0 ? 3.2 - Math.min(7.5, -l * 0.17) + 0.7 * (G.noise(x * 0.06, z * 0.06) - 0.5) * G.smooth(6, 20, -l) : G.lerp(4.4, h, G.smooth(4, 90, l)); }
    return h;
  }
  G.LAKEY = 3.55;
  const roadsRef = MP.vias.map(([name, k, w, pts, ex]) => ({ name, k, w, pts, R: (ex && ex.R) || 10, type: k === 'rod' || k === 'av' || k === 'pon' ? 'hwy' : 'road', local: k === 'rua' || k === 'beco' || k === 'cen', sw: k === 'rod' ? 2.6 : k === 'pon' ? 0 : k === 'beco' ? 1.5 : k === 'cen' || k === 'av' ? 4 : 2.6 }));
  const CELL = 60, rhash = new Map(), uhash = rhash, rhash2 = new Map(), rails = [];
  const addHash = (H, o, i, m) => { const [ax, az] = o.P[i - 1], [bx, bz] = o.P[i]; for (let cx = Math.floor((Math.min(ax, bx) - m) / CELL); cx <= Math.floor((Math.max(ax, bx) + m) / CELL); cx++) for (let cz = Math.floor((Math.min(az, bz) - m) / CELL); cz <= Math.floor((Math.max(az, bz) + m) / CELL); cz++) { const k = cx * 8192 + cz; let l = H.get(k); if (!l) H.set(k, (l = [])); l.push([o, i]); } };
  const roads = [];
  function makeRoad(r) {
    const straight = r.pts.length === 2; let L, P;
    if (straight) { const [a, b] = r.pts; L = Math.hypot(b[0] - a[0], b[1] - a[1]); const n = Math.max(2, Math.ceil(L / 12)); P = []; for (let i = 0; i <= n; i++) P.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); }
    else { const curve = new T.CatmullRomCurve3(r.pts.map(([x, z]) => new T.Vector3(x, 0, z)), false, 'centripetal'); L = curve.getLength(); P = curve.getSpacedPoints(Math.max(2, Math.ceil(L / 12))).map((v) => [v.x, v.z]); }
    const nat = P.map(([x, z]) => naturalTerrain(x, z)); let g = nat.slice(), wet = nat.map((h) => h < WL + 0.12);
    if (wet.some((w) => w)) {
      const keys = false; g = g.map((h, i) => (wet[i] ? WL + (keys ? 7 : 5) : h));
      for (let it = 0; it < 6; it++) g = g.map((h, i) => (i === 0 || i === g.length - 1 ? h : (g[i - 1] + h * 2 + g[i + 1]) / 4));
      for (let i = 1; i < g.length; i++) g[i] = Math.max(g[i], g[i - 1] - 12 * 0.075); for (let i = g.length - 2; i >= 0; i--) g[i] = Math.max(g[i], g[i + 1] - 12 * 0.075);
      const lim = 12 * 0.09; for (let i = 1; i < g.length && i < 12; i++) g[i] = Math.min(g[i], nat[0] + i * lim); for (let k = 1; k < 12 && k < g.length; k++) { const i = g.length - 1 - k; g[i] = Math.min(g[i], nat[g.length - 1] + k * lim); }
      wet = g.map((h, i) => wet[i] || h - nat[i] > 1.1);
    }
    const o = { ...r, P, g, wet, w: r.w, sw: r.sw, L, flat: false, joints: [] };
    if (r.dead0 || r.dead1) for (const e of [0, 1]) if (r['dead' + e]) CULS.push({ x: P[e ? P.length - 1 : 0][0], z: P[e ? P.length - 1 : 0][1], y: g[e ? P.length - 1 : 0], r: o, e, R: r.R || 10 });
    for (let i = 1; i < P.length; i++) addHash(rhash, o, i, 40);
    roads.push(o); return o;
  }
  function hashAt(H, x, z, skip) {
    const l = H.get(Math.floor(x / CELL) * 8192 + Math.floor(z / CELL)); if (!l) return null;
    let bd = 1e9, bo = null, bi = 0, bt = 0;
    for (let q = 0; q < l.length; q++) {
      const o = l[q][0], i = l[q][1]; if (o === skip) continue; const a = o.P[i - 1], b = o.P[i], dx = b[0] - a[0], dz = b[1] - a[1];
      let t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1); t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = x - a[0] - dx * t, ez = z - a[1] - dz * t, d = ex * ex + ez * ez;
      if (d < bd) { bd = d; bo = o; bi = i; bt = t; }
    }
    return bo ? { o: bo, i: bi, t: bt, d: Math.sqrt(bd), h: bo.g[bi - 1] + (bo.g[bi] - bo.g[bi - 1]) * bt, wet: bo.wet[bi - 1] || bo.wet[bi] } : null;
  }
  const roadAt = (x, z, skip) => hashAt(rhash, x, z, skip);
  const LOOSE = (p) => !roadsRef.some((o) => o.pts !== p.pts && segDist(p.q[0], p.q[1], o.pts)[0] < 6);
  for (const r of roadsRef) { if (r.name === 'Ponte do Mirante') continue; /* the islet is reached by swimming or by boat */ if (r.k !== 'pon') { r.dead0 = LOOSE({ pts: r.pts, q: r.pts[0] }); r.dead1 = LOOSE({ pts: r.pts, q: r.pts[r.pts.length - 1] }); } makeRoad(r); }
  // where several streets overlap (corners): lowest grade (terrain stays under every slab) and the highest drawn surface (what you stand on)
  const CV = { n: 0, lo: 0, road: 0, walk: 0 }, cvO = [], cvD = [], cvH = [], cvW = [];
  function cover(H, x, z) {
    CV.n = 0; CV.lo = 1e9; CV.road = CV.walk = -1e9; const l = H.get(Math.floor(x / CELL) * 8192 + Math.floor(z / CELL)); if (!l) return CV; let n = 0;
    for (let q = 0; q < l.length; q++) { const o = l[q][0], i = l[q][1], a = o.P[i - 1], b = o.P[i], dx = b[0] - a[0], dz = b[1] - a[1]; let t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1); t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = x - a[0] - dx * t, ez = z - a[1] - dz * t, d = ex * ex + ez * ez, R2 = o.w / 2 + o.sw + 0.8; if (d > R2 * R2) continue; let k = 0; for (; k < n; k++) if (cvO[k] === o) break; if (k === n) { n++; cvO[k] = o; cvD[k] = 1e9; } if (d < cvD[k]) { cvD[k] = d; cvH[k] = o.g[i - 1] + (o.g[i] - o.g[i - 1]) * t; cvW[k] = o.wet[i - 1] || o.wet[i]; } }
    for (let k = 0; k < n; k++) { const o = cvO[k], d = Math.sqrt(cvD[k]), e = d - o.w / 2; if (!cvW[k]) { CV.n++; if (cvH[k] < CV.lo) CV.lo = cvH[k]; } if (e < (cvW[k] ? 0.9 : 0.2)) CV.road = Math.max(CV.road, cvH[k] + 0.12); else if (e < o.sw) CV.walk = Math.max(CV.walk, cvH[k] + G.CURB); }
    return CV;
  }
  const railAt = () => null; G.railAt = railAt; G.roadAt = roadAt;
  // where two streets share the ground the smaller one takes the height of the bigger one (over the whole crossing) and
  // returns to its own grade along the next 70 m: without this the asphalt had a hidden step at the crossing and cars jumped
  { const peso = (r, i) => ({ pon: 5, rod: 4, av: 3, cen: 2, rua: 1, beco: 0 }[r.k] || 0) * 1e6 + r.w * 1e4 - i, W0 = new Map(roads.map((r, i) => [r, peso(r, i)])); let nj = 0;
    for (const r of roads.slice().sort((a, b) => W0.get(b) - W0.get(a))) { const n = r.P.length, at = [0], fix = []; for (let i = 1; i < n; i++) at.push(at[i - 1] + Math.hypot(r.P[i][0] - r.P[i - 1][0], r.P[i][1] - r.P[i - 1][1]));
      for (let i = 0; i < n; i++) { if (r.wet[i]) continue; const [x, z] = r.P[i], l = rhash.get(Math.floor(x / CELL) * 8192 + Math.floor(z / CELL)); if (!l) continue; let bs = 0, bh = 0; for (const [o, j] of l) { if (o === r || W0.get(o) < W0.get(r) || o.wet[j] || o.wet[j - 1]) continue; const a = o.P[j - 1], b = o.P[j], dx = b[0] - a[0], dz = b[1] - a[1], t = G.clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), R = o.w / 2 + o.sw + 9; if (d > R) continue; const h = o.g[j - 1] + (o.g[j] - o.g[j - 1]) * t; if (Math.abs(h - r.g[i]) > 3) continue; const k = 1 / (0.5 + d) ** 4; bs += k; bh += k * h; } if (bs) fix.push([at[i], bh / bs - r.g[i], i]); }
      if (!fix.length) continue; nj += fix.length; const g = r.g.slice(); let q = 0; for (let i = 0; i < n; i++) { if (r.wet[i]) continue; while (q < fix.length && fix[q][0] < at[i] - 1e-6) q++; const B2 = fix[q], A2 = fix[q - 1]; if (B2 && B2[2] === i) { g[i] = r.g[i] + B2[1]; continue; } const f = (F) => (F ? 1 - G.smooth(0, 70, Math.abs(F[0] - at[i])) : 0); if (A2 && B2) { const L = B2[0] - A2[0], t = (at[i] - A2[0]) / L; g[i] = r.g[i] + (L < 140 ? A2[1] + (B2[1] - A2[1]) * t * t * (3 - 2 * t) : A2[1] * f(A2) + B2[1] * f(B2)); } else { const F = A2 || B2; g[i] = r.g[i] + F[1] * f(F); } } for (let i = 0; i < n; i++) r.g[i] = g[i]; }
    for (const c of CULS) if (c.r) c.y = c.r.g[c.e ? c.r.g.length - 1 : 0]; W0.clear(); void nj; }
  const blocked = (x, z, m = 0) => landSD(x, z) < 40 + m || (nearLake(x, z) && lakeD(x, z) < 8 + m);
  TT.push(performance.now() - TT0);
  // junctions: every road end that sits on another road
  for (const r of roads) { r.ends = [null, null]; for (let e = 0; e < 2; e++) { const E = e ? r.P[r.P.length - 1] : r.P[0], n = roadAt(E[0], E[1], r); if (!n || n.d > 9) continue; let s = 0; for (let i = 1; i < n.i; i++) s += Math.hypot(n.o.P[i][0] - n.o.P[i - 1][0], n.o.P[i][1] - n.o.P[i - 1][1]); const a = n.o.P[n.i - 1], b = n.o.P[n.i]; s += Math.hypot(b[0] - a[0], b[1] - a[1]) * n.t; const RL = n.o.P.reduce((u, q, i) => u + (i ? Math.hypot(q[0] - n.o.P[i - 1][0], q[1] - n.o.P[i - 1][1]) : 0), 0);
    const F = e ? r.P[Math.max(0, r.P.length - 3)] : r.P[Math.min(r.P.length - 1, 2)], side = Math.sign((b[0] - a[0]) * (F[1] - a[1]) - (b[1] - a[1]) * (F[0] - a[0])) || 1; // + = right-hand side (+uz) of o
    const D = [E[0] - F[0], E[1] - F[1]], cs = (D[0] * (b[0] - a[0]) + D[1] * (b[1] - a[1])) / (Math.hypot(...D) * Math.hypot(b[0] - a[0], b[1] - a[1]) || 1); if ((s < 4 || s > RL - 4) && Math.abs(cs) > 0.8) { r.ends[e] = null; r['cont' + e] = n.o; continue; } r.ends[e] = { o: n.o, s, cs }; { const dl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, fx = F[0] - E[0], fz = F[1] - E[1]; n.o.joints.push({ s, side, hw: r.w / 2, r, e, cs, dr: Math.sign(fx * (b[0] - a[0]) / dl + fz * (b[1] - a[1]) / dl) * Math.sign(cs || 1) }); } } }

  // ---------------------------------------------------------------- final terrain
  G.terrain = (x, z) => {
    let h = naturalTerrain(x, z);
    const r = hashAt(rhash, x, z); if (r && !r.wet) { const half = r.o.w / 2 + r.o.sw + 0.7; if (r.d < half + 13) h = G.lerp(r.h, h, G.smooth(half, half + 13, r.d)); if (r.d < half) { const c = cover(rhash, x, z); if (c.n > 1 && c.lo < h) h = c.lo; } }
    for (const c of CULS) { const dx = c.x - x, dz = c.z - z; const q = c.R + 16; if (dx < q && dx > -q && dz < q && dz > -q) { const d = Math.hypot(dx, dz); if (d < q) h = G.lerp(c.y, h, G.smooth(c.R + 3.5, q, d)); } }
    return h;
  };
  G.baseTerrain = naturalTerrain;
  // bridge decks and paved surfaces of graded roads (drawn 12 cm above the terrain)
  G.heightFns.push((x, z) => { for (const c of CULS) if (Math.abs(c.x - x) < c.R + 2.6 && Math.abs(c.z - z) < c.R + 2.6) { const d = Math.hypot(c.x - x, c.z - z); if (d < c.R) return c.y + 0.12; } const c = cover(uhash, x, z); return c.road > -1e8 ? c.road : -Infinity; });
  // on foot: asphalt inside a crossing wins over the pavement of the other street
  G.ground = (x, z) => { const h = G.smoothGround(x, z), c = cover(uhash, x, z); if (c.road > -1e8 || c.walk < -1e8) return h; for (const q of CULS) if (Math.abs(q.x - x) < q.R + 2.6 && Math.abs(q.z - z) < q.R + 2.6) { const d = Math.hypot(q.x - x, q.z - z); if (d < q.R + 0.1) return h; if (d < q.R + 2.6 && c.road < -1e8) return Math.max(h, q.y + G.CURB); } return Math.max(h, c.walk); };
  G.cityWalk = (x, z) => { const r = roadAt(x, z); if (!r || !r.o.sw || r.wet) return false; const e = r.d - r.o.w / 2; if (e <= 0 || e >= r.o.sw) return false; for (const c of CULS) if (Math.abs(c.x - x) < 24 && Math.abs(c.z - z) < 24 && Math.hypot(c.x - x, c.z - z) < c.R + 1) return false; return true; };
  G.landSD = landSD;
  TT.push(performance.now() - TT0);
  G.World = { nova: true,  landSD, sandK, lakeD, nearLake, flatK, inPoly, roadAt, ms: TT, keys: KEYS, swamp: { x: 0, z: 1e6, r: 1 }, swampW, bounds: B, zones: ZONES, zone: zoneById, zoneAt, blocked, riverD, lakeR, mountR, roads, rails, rivers: RIVERS, mountain: MOUNT, park: PARK, lake: LAKE, golf: GOLF, hill: HILL, air: AIR, culs: CULS };

  // ---------------------------------------------------------------- terrain tiles (streamed, 3 LODs, skirts)
  const TILE = 500, NTX = Math.ceil((B.x1 - B.x0) / TILE), NTZ = Math.ceil((B.z1 - B.z0) / TILE);
  const LODSEG = [100, 40, 14], LODDIST = [650, 1500, 1e9];
  const tiles = [];
  const C = { sand: new T.Color('#e6cf9b'), sandWet: new T.Color('#b0966a'), dune: new T.Color('#d9b27a'), sertao: new T.Color('#c49a63'), seaBed: new T.Color('#2f6b6e'), deep: new T.Color('#173c4a'),
    grass: new T.Color('#5a7d34'), grass2: new T.Color('#7a9140'), dry: new T.Color('#9b8f52'), rock: new T.Color('#7b7064'), rock2: new T.Color('#8c8378'), city: new T.Color('#5d5d5a'), dirt: new T.Color('#7a5a3a'), forest: new T.Color('#3f6128') };
  for (const k in C) C[k].convertSRGBToLinear();
  const tc = new T.Color(), tc2 = new T.Color();
  const K = { centro: new T.Color('#8f8d87'), popular: new T.Color('#8d8068'), bairro: new T.Color('#5f8f3c'), quebrada: new T.Color('#7d8442'), quebrada2: new T.Color('#9a7d50'), industrial: new T.Color('#77736b'), lush: new T.Color('#4f8c34'), fair: new T.Color('#66a83f'), dirt: new T.Color('#6e5238') };
  for (const k in K) K[k].convertSRGBToLinear();
  function colorAt(x, z, h, slope) { const c = colorAt0(x, z, h, slope); if (c.g > c.r && c.g > c.b * 1.3) { const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11; c.r += (l * 1.02 - c.r) * 0.5; c.g += (l * 1.12 - c.g) * 0.5; c.b += (l * 0.5 - c.b) * 0.5; c.multiplyScalar(0.42); } return c; }
  G.World.corChao = colorAt; // flora.js paints the tufts with the colour of the ground they stand on
  // beach blocks between the middle street and the avenue are paved, like downtown
  const viaZ = (n) => { const v = MP.vias.find((q) => q[0] === n), P = v ? v[3] : null; return (x) => { if (!P) return null; for (let i = 1; i < P.length; i++) if (P[i][0] >= x && P[i - 1][0] <= x) return P[i - 1][1] + (P[i][1] - P[i - 1][1]) * (x - P[i - 1][0]) / (P[i][0] - P[i - 1][0] || 1); return null; }; }, zAv = viaZ('Avenida da Praia'), zMe = viaZ('Rua das Ondas');
  const piso = (G.World.piso = (x, z) => { if (x < -1040 || x > 562 || z < 780 || z > 1310) return false; const a = zAv(x), m = zMe(x); return a !== null && m !== null && z < a + 4 && z > m - 52; });
  function colorAt0(x, z, h, slope) {
    const n = G.fbm(x * 0.02, z * 0.02);
    if (h < WL - 0.05) return tc.copy(C.sandWet).lerp(C.seaBed, G.smooth(0, 3, WL - h)).lerp(C.deep, G.smooth(3, 14, WL - h));
    const sd = landSD(x, z), sk = sandK(x, z), q = zoneAt(x, z), kd = q ? q.kind : '';
    if (sd < 48) { const w = G.smooth(48, 34, sd + n * 14); if (sk > 0.02 && w > 0) { tc.copy(C.sand).lerp(C.sandWet, G.smooth(9, 1, sd)).multiplyScalar(0.92 + n * 0.16); tc2.copy(C.grass).lerp(C.grass2, n); tc.lerp(tc2, 1 - w * sk); if (sk < 0.6 && sd < 16) tc.lerp(C.rock, (0.6 - sk) * 1.5); return tc; } if (sd < 15 + n * 10) return tc.copy(C.rock).lerp(C.rock2, G.noise(x * 0.3, z * 0.3)).multiplyScalar(0.75 + 0.5 * G.noise(x * 0.7, z * 0.7)); }
    if (nearLake(x, z)) { const l = lakeD(x, z); if (l < 5) return tc.copy(C.sandWet).lerp(C.dirt, 0.4); }
    if (kd === 'airport' || kd === 'military') return tc.copy(K.bairro).lerp(C.grass2, 0.45).multiplyScalar(0.84 + n * 0.14);
    if (piso(x, z)) return tc.copy(K.centro).multiplyScalar(0.92 + n * 0.22);
    if (kd === 'quebrada') return tc.copy(K.quebrada2).lerp(K.quebrada, G.smooth(0.42, 0.62, n)).lerp(K.dirt, G.smooth(0.45, 0.75, G.noise(x * 0.09, z * 0.09)) * 0.7).multiplyScalar(0.8 + 0.3 * G.noise(x * 0.3, z * 0.3));
    if (kd === 'centro' || kd === 'industrial' || kd === 'noturna') return tc.copy(kd === 'industrial' ? K.industrial : K.centro).multiplyScalar(0.82 + n * 0.22);
    { const m = G.noise(x * 0.045, z * 0.045), d = G.noise(x * 0.011 + 7, z * 0.011); tc.copy(kd === 'nobre' || kd === 'park' ? K.fair : K.bairro).lerp(C.grass2, m * 0.35).lerp(C.dry, G.smooth(0.66, 0.9, d) * 0.25).lerp(C.forest, G.smooth(0.6, 0.85, G.noise(x * 0.02 + 3, z * 0.02 + 9)) * 0.35); return tc.multiplyScalar(0.86 + 0.16 * m); }
    return tc.copy(C.grass).lerp(C.grass2, n);
  }
  // swimming pools are holes in the ground: the terrain is not drawn inside the nearest basins
  const FURO = (G.World.furo = { n: { value: 0 }, a: { value: Array.from({ length: 6 }, () => new T.Vector4()) }, b: { value: Array.from({ length: 6 }, () => new T.Vector4()) } });
  function furo(m) { if (!m || m.userData.furo) return; m.userData.furo = 1; const old = m.onBeforeCompile, ok = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : null; m.onBeforeCompile = function (sh, r) { if (old) old.call(this, sh, r); sh.uniforms.uFn = FURO.n; sh.uniforms.uFa = FURO.a; sh.uniforms.uFb = FURO.b;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFuro;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFuro = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFuro; uniform int uFn; uniform vec4 uFa[6]; uniform vec4 uFb[6];').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfor (int i = 0; i < 6; i++) { if (i >= uFn) break; vec2 d = vFuro - uFa[i].xy; if (uFb[i].z > 0.0) { if (dot(d, d) < uFb[i].z * uFb[i].z) discard; } else if (abs(d.x * uFa[i].z - d.y * uFa[i].w) < uFb[i].x && abs(d.x * uFa[i].w + d.y * uFa[i].z) < uFb[i].y) discard; }'); };
    m.customProgramCacheKey = () => (ok ? ok() : '') + (old ? old.toString().length : 0) + 'furo'; m.needsUpdate = true; }
  let mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }); furo(mat);
  const group = new T.Group(); group.name = 'terrainTiles';
  // a tile build is split into steps (height rows, then colour rows) so streaming never stalls a frame
  const flatTile = new Map();
  function isFlat(tx, tz) { const k = tx * 64 + tz; let v = flatTile.get(k); if (v === undefined) { v = true; for (let a = 0; a <= 20 && v; a++) for (let b = 0; b <= 20; b++) if (Math.abs(G.terrain(B.x0 + tx * TILE + a * 25, B.z0 + tz * TILE + b * 25)) > 0.02) { v = false; break; } flatTile.set(k, v); } return v; }
  // the ground triangles are bigger than a kerb: push down the corners of any triangle that would poke through the asphalt or the pavement
  let RS = null;
  function roadSamples() { RS = new Map(); for (const r of roads) for (let i = 1; i < r.P.length; i++) { if (r.wet[i] || r.wet[i - 1]) continue; const a = r.P[i - 1], b = r.P[i], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, m = Math.max(1, Math.round(l / 2.6)), W = r.w / 2 + r.sw * 0.8; for (let k = 0; k < m; k++) { const t = (k + 0.5) / m, y = r.g[i - 1] + (r.g[i] - r.g[i - 1]) * t + 0.09; for (const q of [-1, -0.62, 0, 0.62, 1]) { const x = a[0] + dx * t - dz / l * W * q, z = a[1] + dz * t + dx / l * W * q, tx = Math.floor((x - B.x0) / TILE), tz = Math.floor((z - B.z0) / TILE), fx = x - B.x0 - tx * TILE, fz = z - B.z0 - tz * TILE; for (let u = fx < 14 ? -1 : 0; u <= (fx > TILE - 14 ? 1 : 0); u++) for (let v = fz < 14 ? -1 : 0; v <= (fz > TILE - 14 ? 1 : 0); v++) { const key = (tx + u) * 64 + tz + v; let L = RS.get(key); if (!L) RS.set(key, (L = [])); L.push(x, y, z); } } } } }
  function sinkUnderRoads(H, n, x0, z0, step, tx, tz) {
    if (!RS) roadSamples(); const L = RS.get(tx * 64 + tz); if (!L) return; const N = n + 3;
    // only the corners that stand above the street come down, and never below it: nothing pokes through and no pit opens beside the pavement
    const V3 = [0, 0, 0], W3 = [0, 0, 0]; for (let it = 0; it < 4; it++) { let hit = 0; for (let q = 0; q < L.length; q += 3) { const u = (L[q] - x0) / step + 1, v = (L[q + 2] - z0) / step + 1, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= N - 1 || j >= N - 1) continue; const f = u - i, g = v - j, k = j * N + i, y = L[q + 1]; V3[1] = k + 1; V3[2] = k + N; if (f + g < 1) { V3[0] = k; W3[0] = 1 - f - g; W3[1] = f; W3[2] = g; } else { V3[0] = k + N + 1; W3[0] = f + g - 1; W3[1] = 1 - g; W3[2] = 1 - f; }
      let up = 0, lo = 0; for (let m = 0; m < 3; m++) { const e = (H[V3[m]] - y) * W3[m]; if (e > 0) up += e; else lo -= e; } if (up - lo < 1e-4) continue; hit = 1; const r = lo / up; for (let m = 0; m < 3; m++) { const e = H[V3[m]] - y; if (e > 0) H[V3[m]] = y + e * r; } } if (!hit) break; } }
  function* tileJob(tx, tz, lod) {
    const n = isFlat(tx, tz) ? [50, 25, 10][lod] : LODSEG[lod], x0 = B.x0 + tx * TILE, z0 = B.z0 + tz * TILE, step = TILE / n, N = n + 3;
    const pos = new Float32Array(N * N * 3), col = new Float32Array(N * N * 3), nor = new Float32Array(N * N * 3), H = new Float32Array((n + 3) * (n + 3));
    // heights with a 1-sample border so edge normals match the neighbour tile (no seams)
    for (let j = -1; j <= n + 1; j++) { for (let i = -1; i <= n + 1; i++) H[(j + 1) * (n + 3) + i + 1] = G.terrain(x0 + i * step, z0 + j * step); yield; }
    sinkUnderRoads(H, n, x0, z0, step, tx, tz);
    const hAt = (i, j) => H[(G.clamp(j, -1, n + 1) + 1) * (n + 3) + G.clamp(i, -1, n + 1) + 1];
    for (let J = 0; J < N; J++) {
      for (let I = 0; I < N; I++) {
        const i = G.clamp(I - 1, 0, n), j = G.clamp(J - 1, 0, n), skirt = I === 0 || J === 0 || I === N - 1 || J === N - 1;
        const x = x0 + i * step, z = z0 + j * step, h = hAt(i, j) - (skirt ? 8 + step * 0.3 : 0), k = (J * N + I) * 3;
        pos[k] = x; pos[k + 1] = h; pos[k + 2] = z;
        const slope = Math.min(1, Math.hypot(hAt(i + 1, j) - hAt(i - 1, j), hAt(i, j + 1) - hAt(i, j - 1)) / (2 * step));
        const c = colorAt(x, z, hAt(i, j), slope); col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b;
        const nx = hAt(i - 1, j) - hAt(i + 1, j), nz = hAt(i, j - 1) - hAt(i, j + 1), ny = 2 * step, nl = Math.hypot(nx, ny, nz); nor[k] = nx / nl; nor[k + 1] = ny / nl; nor[k + 2] = nz / nl;
      }
      yield;
    }
    const idx = new (N * N > 65535 ? Uint32Array : Uint16Array)((N - 1) * (N - 1) * 6); let q = 0; const BU = lod === 0 ? (G.World.buracos || []).filter((r) => r[1] > x0 && r[0] < x0 + TILE && r[3] > z0 && r[2] < z0 + TILE) : [], bur = (k) => BU.some((r) => pos[k * 3] > r[0] && pos[k * 3] < r[1] && pos[k * 3 + 2] > r[2] && pos[k * 3 + 2] < r[3]);
    for (let J = 0; J < N - 1; J++) for (let I = 0; I < N - 1; I++) { const a = J * N + I, b = a + 1, c = a + N, d = c + 1; if (BU.length && (bur(a) || bur(b) || bur(c) || bur(d))) { q += 6; continue; } // open pit (car park of the mall)
      idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setIndex(new T.BufferAttribute(idx, 1)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.computeBoundingSphere();
    return g;
  }
  const buildNow = (tx, tz, lod) => { const it = tileJob(tx, tz, lod); let r; do r = it.next(); while (!r.done); return r.value; };
  function lodFor(t, cx, cz) {
    const dx = Math.max(Math.abs(cx - t.cx) - TILE / 2, 0), dz = Math.max(Math.abs(cz - t.cz) - TILE / 2, 0), d = Math.hypot(dx, dz);
    const k = G.CFG ? G.CFG.dist : 1; return d < LODDIST[0] * k ? 0 : d < LODDIST[1] * k ? 1 : 2;
  }
  function initTiles() {
    const P0 = G.P || { x: 416, z: 40 };
    for (let tz = 0; tz < NTZ; tz++) for (let tx = 0; tx < NTX; tx++) {
      const cx = B.x0 + (tx + 0.5) * TILE, cz = B.z0 + (tz + 0.5) * TILE;
      let land = false; for (let a = 0; a <= 4 && !land; a++) for (let b = 0; b <= 4 && !land; b++) if (landSD(cx - TILE / 2 + a * TILE / 4, cz - TILE / 2 + b * TILE / 4) > -250) land = true;
      if (!land) continue;
      const t = { tx, tz, cx, cz };
      t.lod = Math.max(1, lodFor(t, P0.x, P0.z)); // near tiles start at LOD1, refined to LOD0 by streaming
      const m = new T.Mesh(buildNow(tx, tz, t.lod), mat); m.receiveShadow = true; group.add(m);
      t.mesh = m; tiles.push(t);
    }
    G.scene.add(group); G.groundMesh = group; G.World.tiles = tiles;
  }
  let tAcc = 0, job = null;
  function streamTiles(dt) {
    if (job) { // ~3 ms of work per frame
      const t0 = performance.now(); let r;
      do r = job.it.next(); while (!r.done && performance.now() - t0 < 3);
      if (r.done) { const t = job.t; t.mesh.geometry.dispose(); t.mesh.geometry = r.value; t.lod = job.lod; job = null; }
      return;
    }
    tAcc += dt; if (tAcc < 0.2) return; tAcc = 0;
    const c = G.camera.position; let best = null, bd = 1e9;
    for (const t of tiles) { const want = lodFor(t, c.x, c.z); if (want !== t.lod) { const d = Math.hypot(t.cx - c.x, t.cz - c.z) + (want > t.lod ? 3000 : 0); if (d < bd) { bd = d; best = [t, want]; } } }
    if (best) job = { t: best[0], lod: best[1], it: tileJob(best[0].tx, best[0].tz, best[1]) };
  }
  // build full detail around (x,z) ahead of time (sky-cam travel). Returns true when the area is ready.
  G.World.prefetch = (x, z) => {
    const t0 = performance.now();
    for (const t of tiles) { const w = lodFor(t, x, z); if (w < t.lod && w === 0) { if (performance.now() - t0 > 6) return false; if (job && job.t === t) job = null; t.mesh.geometry.dispose(); t.mesh.geometry = buildNow(t.tx, t.tz, 0); t.lod = 0; } }
    return true;
  };
  G.World.setGroundMaterial = (m) => { furo(m); mat = m; for (const t of tiles) t.mesh.material = m; };
  G.World.refineAll = () => { const c = G.camera.position; for (const t of tiles) { const w = lodFor(t, c.x, c.z); if (w !== t.lod) { t.mesh.geometry.dispose(); t.mesh.geometry = buildNow(t.tx, t.tz, w); t.lod = w; } } };
  G.World.tiles = tiles;

  // ---------------------------------------------------------------- streets: asphalt, sidewalks, zebra crossings, turning circles, bridges
  // all streets share 4 materials and are merged in 500 m chunks (few draw calls, frustum culled)
  function roadTextures() {
    // drawn at 256 x 1024 with a height map of its own (tar seams, patches, manholes, oil, wheel tracks)
    const bump = (c, k) => { const w = c.width, h = c.height, s = c.getContext('2d').getImageData(0, 0, w, h).data, o = new Uint8Array(w * h * 4), L = (x, y) => s[(((y + h) % h) * w + ((x + w) % w)) * 4]; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const dx = (L(x + 1, y) - L(x - 1, y)) * k, dy = (L(x, y + 1) - L(x, y - 1)) * k, i = (y * w + x) * 4; o[i] = G.clamp(128 - dx, 0, 255); o[i + 1] = G.clamp(128 + dy, 0, 255); o[i + 2] = 255; o[i + 3] = 255; } const t = new T.DataTexture(o, w, h, T.RGBAFormat); t.flipY = true; t.wrapS = t.wrapT = T.RepeatWrapping; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t; };
    const mk = (type) => {
      const S = 2, W = 128 * S, H = 512 * S, c = G.cv(W, H), g = c.getContext('2d'), img = g.createImageData(W, H), rn = Math.random;
      for (let i = 0; i < img.data.length; i += 4) { const p = i / 4, x = p % W, y = (p / W) | 0, n = (rn() - 0.5) * 30 + (G.noise(x * 0.03, y * 0.03) - 0.5) * 16 + (rn() < 0.05 ? 24 : 0), b = type === 'local' ? 74 : 62; img.data[i] = b + n; img.data[i + 1] = b + n; img.data[i + 2] = b + 3 + n; img.data[i + 3] = 255; } g.putImageData(img, 0, 0);
      for (const x of type === 'hwy' ? [14, 40, 80, 106] : [22, 90]) { const gr = g.createLinearGradient(x * S - 8, 0, (x + 12) * S + 8, 0); gr.addColorStop(0, 'rgba(18,18,20,0)'); gr.addColorStop(0.5, 'rgba(18,18,20,.3)'); gr.addColorStop(1, 'rgba(18,18,20,0)'); g.fillStyle = gr; g.fillRect(x * S - 8, 0, 12 * S + 16, H); }
      for (let k = 0; k < 2; k++) { const x = W * (0.12 + rn() * 0.5), y = H * (0.08 + k * 0.5 + rn() * 0.2), w = 30 + rn() * 34, h = 50 + rn() * 90; g.fillStyle = `rgba(34,34,37,${0.12 + rn() * 0.1})`; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(20,20,21,.28)'; g.lineWidth = 2; g.strokeRect(x, y, w, h); } // two faint repairs: the sheet repeats, strong ones made every street look like a chessboard
      for (let k = 0; k < 16; k++) { const x = rn() * W, y = rn() * H, r = 5 + rn() * 16, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(12,12,13,.26)'); gr.addColorStop(1, 'rgba(12,12,13,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
      g.strokeStyle = 'rgba(20,20,21,.34)'; g.lineWidth = 1.2; for (let k = 0; k < 4; k++) { g.beginPath(); let x = rn() * W, y = rn() * H; g.moveTo(x, y); for (let j = 0; j < 14; j++) { x += (rn() - 0.5) * 34; y += 14; g.lineTo(x, y); } g.stroke(); }
      if (type !== 'beco') for (const [x, y] of [[W * 0.3, H * 0.28], [W * 0.71, H * 0.8]]) { g.save(); g.translate(x, y); g.scale(1, type === 'local' ? 2 : 1.5); g.fillStyle = '#1d1d1f'; g.beginPath(); g.arc(0, 0, 13, 0, 7); g.fill(); g.fillStyle = '#57575a'; g.beginPath(); g.arc(0, 0, 11, 0, 7); g.fill(); g.strokeStyle = '#2c2c2e'; g.lineWidth = 2; for (let a = -8; a <= 8; a += 4) { g.beginPath(); g.moveTo(a, -8); g.lineTo(a, 8); g.moveTo(-8, a); g.lineTo(8, a); g.stroke(); } g.restore(); }
      const nm = bump(c, 0.7); g.save(); g.scale(S, S); const H2 = 512, wear = () => { for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(62,62,65,${0.35 + rn() * 0.5})`; g.fillRect(rn() * 128, rn() * 512, 0.5 + rn(), 0.5 + rn() * 2.5); } };
      if (type === 'hwy') { g.fillStyle = '#efede4'; g.fillRect(4, 0, 2, H2); g.fillRect(122, 0, 2, H2); g.fillStyle = '#f0b51e'; g.fillRect(61, 0, 2.2, H2); g.fillRect(65, 0, 2.2, H2); g.fillStyle = '#efede4'; for (let y = 0; y < H2; y += 128) { g.fillRect(32, y, 2, 56); g.fillRect(94, y, 2, 56); } wear(); }
      else if (type === 'rod') { g.fillStyle = '#efede4'; g.fillRect(5, 0, 1.6, H2); g.fillRect(121.4, 0, 1.6, H2); g.fillStyle = '#f0b51e'; g.fillRect(60.6, 0, 1.6, H2); g.fillRect(65.8, 0, 1.6, H2); g.fillStyle = '#e4e2da'; for (let y = 0; y < H2; y += 128) { g.fillRect(33, y, 1.5, 50); g.fillRect(93.5, y, 1.5, 50); } wear(); }
      else if (type === 'beco') { for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(${120 + rn() * 40},${95 + rn() * 25},60,${0.18 + rn() * 0.3})`; g.beginPath(); g.ellipse(rn() < 0.5 ? rn() * 26 : 128 - rn() * 26, rn() * H2, 6 + rn() * 14, 10 + rn() * 40, 0, 0, 7); g.fill(); } }
      else if (type === 'road') { g.fillStyle = '#efede4'; g.fillRect(4, 0, 2.2, H2); g.fillRect(121, 0, 2.2, H2); g.fillStyle = '#f0b51e'; for (let y = 0; y < H2; y += 128) g.fillRect(62.5, y, 2.8, 64); wear(); }
      g.restore();
      const t = G.tex(c); return new T.MeshStandardMaterial({ map: t, normalMap: nm, normalScale: new T.Vector2(0.7, 0.7), roughness: 0.86, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    };
    // pavements: one sheet with a column per district (4 m of pavement each) and a plain concrete kerb
    // 0 seafront waves · 1 downtown grey hand-cut stone · 2 cement slabs with joints · 3 light granite · kerb
    const pedra = (g, X, W2, H, nx, cor) => { const q = W2 / nx, ny = Math.round(H / q), qy = H / ny; for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { g.fillStyle = cor((x + 0.5) / nx, (y + 0.5) / ny); g.save(); g.translate(X + (x + 0.5) * q, (y + 0.5) * qy); g.rotate((Math.random() - 0.5) * 0.2); g.fillRect(-q * 0.44, -qy * 0.44, q * 0.88, qy * 0.88); g.restore(); } }, gz = (b, t = 0) => `rgb(${b + t | 0},${b | 0},${b - t | 0})`;
    const ondas = (u, v) => { const dk = ((v + Math.sin(u * 6.2832) * 0.14) * 2 + 4) % 1 < 0.36, b = dk ? 78 + Math.random() * 26 : 186 + Math.random() * 40; return dk ? gz(b, -2) : gz(b, 5); };
    const passeio = (c, k) => new T.MeshStandardMaterial({ map: G.tex(c), normalMap: bump(c, k), normalScale: new T.Vector2(0.5, 0.5), roughness: 0.84 });
    const onda = (() => { const c = G.cv(256, 256), g = c.getContext('2d'); g.fillStyle = '#77726a'; g.fillRect(0, 0, 256, 256); pedra(g, 0, 256, 256, 36, ondas); return passeio(c, 0.22); })(); // promenade ribbon (cidade.js)
    const walk = (() => { const c = G.cv(1024, 256), g = c.getContext('2d'), rn = Math.random; g.fillStyle = '#77726a'; g.fillRect(0, 0, 240, 256); pedra(g, 0, 240, 256, 34, ondas);
      g.fillStyle = '#83807a'; g.fillRect(240, 0, 240, 256); pedra(g, 240, 240, 256, 30, () => gz(150 + rn() * 26, 2));
      const placa = (X, n, b, dv, junta, t) => { const q = 240 / n, m = Math.round(256 / q), qy = 256 / m; for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) { g.fillStyle = gz(b + (rn() - 0.5) * dv, t); g.fillRect(X + x * q, y * qy, q, qy); } g.fillStyle = junta; for (let x = 0; x < n; x++) g.fillRect(X + x * q, 0, 1.6, 256); for (let y = 0; y < m; y++) g.fillRect(X, y * qy, 240, 1.6); };
      placa(480, 3, 160, 12, 'rgba(92,88,80,.8)', 3); placa(720, 6, 196, 16, 'rgba(136,132,126,.75)', 3);
      for (let i = 0; i < 5200; i++) { g.fillStyle = rn() < 0.5 ? 'rgba(0,0,0,.055)' : 'rgba(255,255,255,.07)'; g.fillRect(240 + rn() * 720, rn() * 256, 1 + rn() * 2, 1 + rn() * 2); }
      g.fillStyle = '#a9a69f'; g.fillRect(960, 0, 64, 256); for (let i = 0; i < 700; i++) { g.fillStyle = rn() < 0.5 ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.07)'; g.fillRect(960 + rn() * 64, rn() * 256, 1 + rn() * 2, 1 + rn() * 3); } g.fillStyle = 'rgba(70,68,64,.7)'; for (const y of [0, 64, 128, 192]) g.fillRect(960, y, 64, 1.6);
      return passeio(c, 0.2); })();
    const zeb = (() => { const c = G.cv(128, 32), g = c.getContext('2d'); g.clearRect(0, 0, 128, 32); g.fillStyle = 'rgba(232,230,222,.92)'; for (let x = 4; x < 128; x += 16) g.fillRect(x, 0, 9, 32); const m = new T.MeshStandardMaterial({ map: G.tex(c), roughness: 0.9, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }); m.map.wrapS = m.map.wrapT = T.ClampToEdgeWrapping; return m; })();
    return { rod: mk('rod'), hwy: mk('hwy'), road: mk('road'), local: mk('local'), beco: mk('beco'), walk, onda, zeb };
  }
  function buildRoads() {
    const M = roadTextures(), chunks = new Map(); G.roadMats = M;
    // which pavement: waves only by the sea
    const tipo = (x, z) => { const q = zoneAt(x, z), k = q ? q.kind : ''; return (k === 'orla' || k === 'praia' || piso(x, z)) && landSD(x, z) < 330 ? 0 : k === 'centro' || k === 'noturna' || k === 'lazer' ? 1 : k === 'nobre' ? 3 : 2; }, UW = (t, m) => (t * 240 + 4 + G.clamp(m / 4, 0, 1) * 232) / 1024, UK = (m) => (966 + G.clamp(m, 0, 1) * 52) / 1024, GU = 0.17;
    const buf = (x, z, mat) => { const k = Math.floor(x / 500) + ',' + Math.floor(z / 500) + ',' + mat; let b = chunks.get(k); if (!b) chunks.set(k, (b = { mat, p: [], u: [], n: [], i: [] })); return b; };
    const quad = (b, A, Bq, Cq, D, ua, ub, uc, ud, nx = 0, ny = 1, nz = 0) => { const k = b.p.length / 3; b.p.push(...A, ...Bq, ...Cq, ...D); b.u.push(...ua, ...ub, ...uc, ...ud); for (let q = 0; q < 4; q++) b.n.push(nx, ny, nz);
      // wind so that the face normal agrees with n
      const ux = Bq[0] - A[0], uy = Bq[1] - A[1], uz = Bq[2] - A[2], vx = Cq[0] - A[0], vy = Cq[1] - A[1], vz = Cq[2] - A[2], cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      if (cx * nx + cy * ny + cz * nz > 0) b.i.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); else b.i.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); };
    const deckM = new T.MeshStandardMaterial({ color: 0x9a9893, roughness: 0.85 }), steel = new T.MeshStandardMaterial({ color: 0xc9ced3, roughness: 0.35, metalness: 0.8 }), towerM = new T.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.6, metalness: 0.3 });
    const deckG = [], pierG = [], railG = [], towerG = [], cableG = [], LF = (y) => y + Math.min(0.12, 0.02 + Math.abs(y));
    const NOS = new Set();
    for (const r of roads) {
      const P = r.P, N = P.length, w = r.w, cum = [0]; for (let i = 1; i < N; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const L = cum[N - 1]; r.LL = L;
      const at = (s) => { s = G.clamp(s, 0, L); let i = 1; while (i < N - 1 && cum[i] < s) i++; const t = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1), a = P[i - 1], b = P[i], a0 = P[Math.max(0, i - 2)], b1 = P[Math.min(N - 1, i + 1)];
        let dx = (b[0] - a0[0]) * (1 - t) + (b1[0] - a[0]) * t, dz = (b[1] - a0[1]) * (1 - t) + (b1[1] - a[1]) * t; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, y: r.g[i - 1] + (r.g[i] - r.g[i - 1]) * t, dx, dz, ux: -dz, uz: dx }; };
      r.at = at;
      const mat = r.k === 'rod' ? 'rod' : r.k === 'beco' ? 'beco' : r.k === 'cen' ? 'road' : r.local ? 'local' : r.type === 'hwy' ? 'hwy' : 'road', tl = r.k === 'rod' ? 62 : r.type === 'hwy' ? 48 : 36;
      const trim = (e) => { const j = r.ends[e]; if (!j) return 0; { const V = r.P[e ? N - 1 : 0], F = [0, j.o.P.length - 1].find((k) => Math.hypot(j.o.P[k][0] - V[0], j.o.P[k][1] - V[1]) < 3); if (F !== undefined) { // streets that meet end to end: nobody is cut back, a patch of asphalt closes the corner
        const k0 = Math.round(V[0]) + ',' + Math.round(V[1]), y = LF(r.g[e ? N - 1 : 0]) - 0.03, R = Math.max(r.w, j.o.w) / 2; if (!NOS.has(k0)) { NOS.add(k0); const b = buf(V[0], V[1], mat), q = (a, m = 1) => [V[0] + Math.sin(a) * R * m, y, V[1] + Math.cos(a) * R * m], uv = (c) => [0.5 + (c[0] - V[0]) / (2 * R) * 0.6, (c[2] - V[1]) / tl]; for (let i = 0; i < 12; i++) { const A = [V[0], y, V[1]], p1 = q((i + 1) / 12 * 6.2832), p0 = q(i / 12 * 6.2832), pm = q((i + 0.5) / 12 * 6.2832); quad(b, A, p1, p0, pm, uv(A), uv(p1), uv(p0), uv(pm)); } } return 0; } } return Math.max(0, j.o.w / 2 - 1.2 - (r.w / 2) * Math.abs(j.cs) / Math.sqrt(Math.max(0.12, 1 - j.cs * j.cs))); }, low = r.k === 'rod' ? 0.012 : r.type === 'hwy' ? 0 : r.k === 'beco' ? -0.024 : -0.012;
      const s0 = trim(0), s1 = L - trim(1); if (s1 - s0 < 4) continue;
      const nS = Math.max(1, Math.round((s1 - s0) / 7));
      let a = at(s0), sa = s0;
      for (let k = 1; k <= nS; k++) { const sb = s0 + (s1 - s0) * k / nS, b = at(sb); quad(buf(a.x, a.z, mat), [a.x - a.ux * w / 2, LF(a.y) + low, a.z - a.uz * w / 2], [a.x + a.ux * w / 2, LF(a.y) + low, a.z + a.uz * w / 2], [b.x - b.ux * w / 2, LF(b.y) + low, b.z - b.uz * w / 2], [b.x + b.ux * w / 2, LF(b.y) + low, b.z + b.uz * w / 2], [0, sa / tl], [1, sa / tl], [0, sb / tl], [1, sb / tl]); a = b; sa = sb; }
      // sidewalks with openings at the junctions; corners start where the crossing road's sidewalk ends
      if (r.sw) for (const sd of [-1, 1]) {
        const cut = r.joints.filter((j) => j.side === sd).map((j) => { const sn = Math.sqrt(Math.max(0.12, 1 - j.cs * j.cs)), h = (j.hw + 0.4) / sn, sh = (r.w / 2 + r.sw / 2) * j.cs / sn * j.dr; return [j.s - h - 0.05 + sh, j.s + h + 0.05 + sh]; }); if (!r.flat) { let c0 = null; for (let i = 0; i < N; i++) { const up = r.wet[i]; if (up && c0 === null) c0 = cum[Math.max(0, i - 1)]; if ((!up || i === N - 1) && c0 !== null) { cut.push([c0, up ? L : cum[i]]); c0 = null; } } } cut.sort((p, q) => p[0] - q[0]); const e0 = r.ends[0], e1 = r.ends[1], c0 = CULS.find((c) => c.r === r && c.e === 0), c1 = CULS.find((c) => c.r === r && c.e === 1);
        let s = e0 ? e0.o.w / 2 + e0.o.sw - 0.05 : c0 ? c0.R : Math.max(0, s0 + 8 * (s0 === 0.5)), end = e1 ? L - e1.o.w / 2 - e1.o.sw + 0.05 : c1 ? L - c1.R : s1 === L - 0.5 ? L - 8 : L; const runs = []; for (const [x0, x1] of cut) { if (x0 > s) runs.push([s, Math.min(x0, end)]); s = Math.max(s, x1); } if (s < end) runs.push([s, end]);
        const i0 = w / 2, i1 = w / 2 + r.sw, Y = G.CURB;
        // oblique junctions: whatever stretch still falls on the asphalt of ANOTHER street is removed (no kerb across the lanes)
        { const inRd = (s) => { const q = at(s); for (const o of [i0 + 0.05, (i0 + i1) / 2, i1 - 0.05]) { const x = q.x + q.ux * sd * o, z = q.z + q.uz * sd * o, h = hashAt(rhash, x, z, r); if (h && !h.wet && h.d < h.o.w / 2 + 0.12 && Math.abs(h.h - q.y) < 1.6) return true; } return false; };
          const cl2 = []; for (const [a0, b0] of runs) { let st = null; const n = Math.max(1, Math.ceil((b0 - a0) / 0.4)); for (let i = 0; i <= n; i++) { const s = a0 + (b0 - a0) * i / n, bad = inRd(s); if (!bad && st === null) st = s; if ((bad || i === n) && st !== null) { const e = bad ? s - (b0 - a0) / n : s; if (e - st > 1.2) cl2.push([st, e]); st = null; } } } runs.length = 0; runs.push(...cl2); }
        for (const [u0, u1] of runs) { if (u1 - u0 < 0.6) continue; const n0 = Math.max(1, Math.round((u1 - u0) / 7)), st = []; for (let k = 0; k < n0; k++) { const a = u0 + (u1 - u0) * k / n0, b = u0 + (u1 - u0) * (k + 1) / n0; let vira = 0, d = at(a); for (let m = 1; m <= 5; m++) { const e = at(a + (b - a) * m / 5); vira += Math.abs(d.dx * e.dz - d.dz * e.dx); d = e; } const m = Math.min(9, Math.max(1, Math.ceil(vira / 0.05))); for (let h = 1; h <= m; h++) st.push(a + (b - a) * h / m); } const n = st.length; let p = at(u0), sp = u0; // short pieces on bends: the kerb follows the asphalt
          // inside of a sharp bend: the offset line falls short of the real edge of the asphalt, so the kerb steps back to it
          const folga = (q) => { if (q.fg === undefined) { q.fg = 0; for (let k = 0; k < 3; k++) { const o = i0 + q.fg, h = hashAt(rhash, q.x + q.ux * sd * o, q.z + q.uz * sd * o); const e = h ? h.o.w / 2 - h.d : 0; if (e < -0.03 || e > 1.4 || Math.abs(h.h - q.y) > 1.6) break; q.fg = Math.min(r.sw - 0.5, q.fg + e * 1.05 + 0.035); } } return q.fg; };
          const F = (q, o, y) => { if (o < i1 - 0.1) o += folga(q); return [q.x + q.ux * sd * o, q.y + y, q.z + q.uz * sd * o]; };
          for (let k = 1; k <= n; k++) { const sq = st[k - 1], q = at(sq), b = buf(p.x, p.z, 'walk');
            const t = tipo(p.x + p.ux * sd * i1, p.z + p.uz * sd * i1), ug = UW(t, GU), u9 = UW(t, r.sw), v0 = sp / 4, v1 = sq / 4; quad(b, F(p, i0, Y), F(p, i0 + GU, Y), F(q, i0, Y), F(q, i0 + GU, Y), [UK(0), v0], [UK(1), v0], [UK(0), v1], [UK(1), v1]); quad(b, F(p, i0 + GU, Y), F(p, i1, Y), F(q, i0 + GU, Y), F(q, i1, Y), [ug, v0], [u9, v0], [ug, v1], [u9, v1]);
            quad(b, F(p, i0, -0.25), F(p, i0, Y), F(q, i0, -0.25), F(q, i0, Y), [UK(0), v0], [UK(1), v0], [UK(0), v1], [UK(1), v1], -p.ux * sd, 0, -p.uz * sd);
            quad(b, F(p, i1, -0.25), F(p, i1, Y), F(q, i1, -0.25), F(q, i1, Y), [UK(0), v0], [UK(1), v0], [UK(0), v1], [UK(1), v1], p.ux * sd, 0, p.uz * sd); p = q; sp = sq; }
          for (const [e, sg] of [[u0, -1], [u1, 1]]) { const q = at(e); quad(buf(q.x, q.z, 'walk'), F(q, i0, -0.25), F(q, i1, -0.25), F(q, i0, Y), F(q, i1, Y), [UK(0), 0], [UK(0), r.sw / 4], [UK(1), 0], [UK(1), r.sw / 4], q.dx * sg, 0, q.dz * sg); } }
      }
      // zebra crossing on the side street at each junction with an avenue
      for (const e of [0, 1]) { const j = r.ends[e]; if (!j || j.o.type !== 'hwy' ) continue; const s = e ? L - j.o.w / 2 - 4.6 : j.o.w / 2 + 1.6, p = at(s), q = at(s + 3); quad(buf(p.x, p.z, 'zeb'), [p.x - p.ux * w / 2, p.y + 0.135, p.z - p.uz * w / 2], [p.x + p.ux * w / 2, p.y + 0.135, p.z + p.uz * w / 2], [q.x - q.ux * w / 2, q.y + 0.135, q.z - q.uz * w / 2], [q.x + q.ux * w / 2, q.y + 0.135, q.z + q.uz * w / 2], [0, 0], [1, 0], [0, 1], [1, 1]); }
      // bridge pieces
      for (let i = 0; i < N; i++) if (r.wet[i] || (i && r.wet[i - 1])) {
        const y = r.g[i] + 0.12;
        if (i < N - 1) { const ax = P[i][0], az = P[i][1], bx = P[i + 1][0], bz = P[i + 1][1], Ls = Math.hypot(bx - ax, bz - az), ang = Math.atan2(bx - ax, bz - az), y2 = r.g[i + 1] + 0.12, pitch = Math.atan2(y2 - y, Ls);
          const seg = new T.BoxGeometry(w + 1.6, 1.2, Ls + 0.4); seg.translate(0, -0.72, 0); seg.rotateX(-pitch); seg.rotateY(ang); seg.translate((ax + bx) / 2, (y + y2) / 2, (az + bz) / 2); deckG.push(seg);
          for (const s of [-1, 1]) { const rl = new T.BoxGeometry(0.3, 1.0, Ls + 0.4); rl.translate(s * (w / 2 + 0.55), 0.5, 0); rl.rotateX(-pitch); rl.rotateY(ang); rl.translate((ax + bx) / 2, (y + y2) / 2, (az + bz) / 2); railG.push(rl); { const m = Math.max(1, Math.ceil(Math.abs(y2 - y) / 0.35)), o = s * (w / 2 + 0.55), cx = Math.cos(ang) * o, cz = -Math.sin(ang) * o; for (let q = 0; q < m; q++) { const t = (q + 0.5) / m, yy = y + (y2 - y) * t; G.addBox(ax + (bx - ax) * t + cx, az + (bz - az) * t + cz, 0.17, Ls / m / 2 + 0.1, ang, yy + 1.05, false, yy - 0.6); } } } } // the parapet holds people and cars
        if (i % 3 === 0) { const ground = G.baseTerrain(P[i][0], P[i][1]), hh = y - 1.3 - ground + 2; if (hh > 3) { const pr = new T.CylinderGeometry(1.1, 1.4, hh, 10); pr.translate(P[i][0], ground - 2 + hh / 2, P[i][1]); pierG.push(pr); } }
      }
      let s = -1; // long spans get towers + stay cables
      for (let i = 0; i <= N; i++) { const wet = i < N && r.wet[i]; if (wet && s < 0) s = i;
        if (!wet && s >= 0) { const span = (i - s) * 12;
          if (span > 110 && r.type === 'hwy') { const towers = span > 220 ? [s + Math.floor((i - s) * 0.28), s + Math.floor((i - s) * 0.72)] : [Math.floor((s + i) / 2)];
            for (const ti of towers) { const [tx, tz] = P[ti], a = P[Math.max(0, ti - 1)], b = P[Math.min(N - 1, ti + 1)], ang = Math.atan2(b[0] - a[0], b[1] - a[1]), y = r.g[ti], H2 = r.name === 'Rodovia das Ilhas' ? 38 : 26;
              for (const sd of [-1, 1]) { const t = new T.BoxGeometry(1.6, H2, 1.6); t.translate(sd * (w / 2 + 1.6), y + H2 / 2 - 1, 0); t.rotateY(ang); t.translate(tx, 0, tz); towerG.push(t); }
              const beam = new T.BoxGeometry(w + 4.8, 1.4, 1.6); beam.translate(0, y + H2 - 3, 0); beam.rotateY(ang); beam.translate(tx, 0, tz); towerG.push(beam);
              for (let k = -5; k <= 5; k++) { if (!k) continue; const j = G.clamp(ti + k, 0, N - 1); for (const sd of [-1, 1]) {
                const top = new T.Vector3(tx + Math.cos(ang) * sd * (w / 2 + 1.6), y + H2 - 4, tz - Math.sin(ang) * sd * (w / 2 + 1.6)), bot = new T.Vector3(P[j][0] + Math.cos(ang) * sd * (w / 2 + 0.6), r.g[j] + 0.4, P[j][1] - Math.sin(ang) * sd * (w / 2 + 0.6));
                const len = top.distanceTo(bot), c = new T.CylinderGeometry(0.06, 0.06, len, 4); c.translate(0, len / 2, 0); c.applyMatrix4(new T.Matrix4().lookAt(bot, top, new T.Vector3(0, 1, 0)).multiply(new T.Matrix4().makeRotationX(Math.PI / 2))); c.translate(bot.x, bot.y, bot.z); cableG.push(c); } } } }
          s = -1; } }
    }
    // turning circles at dead ends: asphalt disc + sidewalk ring
    for (const c of CULS) { const E = c.r.P, n = E.length, q = c.e ? E[n - 2] : E[1], ang = Math.atan2(q[0] - c.x, q[1] - c.z), b = buf(c.x, c.z, 'local'), bw = buf(c.x, c.z, 'walk'), R1 = c.R, R2 = c.R + 2.6, K2 = 28, Y = c.y + G.CURB, Y0 = c.y + 0.125, YB = c.y - 0.2;
      for (let k = 0; k < K2; k++) { const a0 = (k / K2) * Math.PI * 2, a1 = ((k + 1) / K2) * Math.PI * 2, p0 = [c.x + Math.sin(a0) * R1, Y0, c.z + Math.cos(a0) * R1], p1 = [c.x + Math.sin(a1) * R1, Y0, c.z + Math.cos(a1) * R1]; const q0 = [c.x + Math.sin(a0) * 0.05, Y0, c.z + Math.cos(a0) * 0.05], q1 = [c.x + Math.sin(a1) * 0.05, Y0, c.z + Math.cos(a1) * 0.05]; quad(b, q0, p0, q1, p1, [0.45, 0.4], [0.45 + Math.sin(a0) * R1 / 9, 0.4 + Math.cos(a0) * R1 / 26], [0.45, 0.4], [0.45 + Math.sin(a1) * R1 / 9, 0.4 + Math.cos(a1) * R1 / 26]);
      }
      // the pavement ring opens exactly at the edges of the street that arrives
      const ab = Math.asin(Math.min(0.95, (c.r.w / 2 + 0.03) / (R1 + 0.02)));
      for (let k = 0; k < K2; k++) { const a0 = ang + ab + (k / K2) * 2 * (Math.PI - ab), a1 = ang + ab + ((k + 1) / K2) * 2 * (Math.PI - ab), p0 = [c.x + Math.sin(a0) * R1, Y0, c.z + Math.cos(a0) * R1], p1 = [c.x + Math.sin(a1) * R1, Y0, c.z + Math.cos(a1) * R1], mid = (a0 + a1) / 2; const o0 = [c.x + Math.sin(a0) * R2, Y, c.z + Math.cos(a0) * R2], o1 = [c.x + Math.sin(a1) * R2, Y, c.z + Math.cos(a1) * R2], i0 = [p0[0], Y, p0[2]], i1 = [p1[0], Y, p1[2]];
        const tp = tipo(c.x, c.z), g0 = [c.x + Math.sin(a0) * (R1 + GU), Y, c.z + Math.cos(a0) * (R1 + GU)], g1 = [c.x + Math.sin(a1) * (R1 + GU), Y, c.z + Math.cos(a1) * (R1 + GU)]; quad(bw, i0, g0, i1, g1, [UK(0), k / 2], [UK(1), k / 2], [UK(0), k / 2 + 0.5], [UK(1), k / 2 + 0.5]); quad(bw, g0, o0, g1, o1, [UW(tp, GU), k / 2], [UW(tp, 2.6), k / 2], [UW(tp, GU), k / 2 + 0.5], [UW(tp, 2.6), k / 2 + 0.5]); quad(bw, [p0[0], YB, p0[2]], i0, [p1[0], YB, p1[2]], i1, [UK(0), k / 2], [UK(1), k / 2], [UK(0), k / 2 + 0.5], [UK(1), k / 2 + 0.5], -Math.sin(mid), 0, -Math.cos(mid)); quad(bw, [o0[0], YB, o0[2]], o0, [o1[0], YB, o1[2]], o1, [UK(0), k / 2], [UK(1), k / 2], [UK(0), k / 2 + 0.5], [UK(1), k / 2 + 0.5], Math.sin(mid), 0, Math.cos(mid)); } }
    let tris = 0;
    for (const b of chunks.values()) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(b.u, 2)); g.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3)); g.setIndex(b.i); g.computeBoundingSphere(); const m = new T.Mesh(g, M[b.mat]); m.receiveShadow = true; m.name = 'rua_' + b.mat; m.matrixAutoUpdate = false; if (b.mat === 'zeb') m.renderOrder = 1; G.scene.add(m); G.noReflect.push(m); tris += b.i.length / 3; }
    G.World.roadTris = tris;
    const add = (geos, m, shadow) => { if (!geos.length) return; const mesh = new T.Mesh(G.merge(geos), m); mesh.castShadow = shadow; mesh.receiveShadow = true; G.scene.add(mesh); return mesh; };
    add(deckG, deckM, true); add(pierG, deckM, true); const rl = add(railG, steel, false); add(towerG, towerM, true); const cab = add(cableG, steel, false);
    if (rl) G.noReflect.push(rl); if (cab) G.noReflect.push(cab);
  }

  // ---------------------------------------------------------------- shore distance field for the ocean (all coasts + rivers)
  function buildShoreField() {
    const N = 512, X0 = B.x0 - 400, Z0 = B.z0 - 400, SZ = Math.max(B.x1 - B.x0, B.z1 - B.z0) + 800, px = SZ / N;
    const land = new Uint8Array(N * N), dist = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = X0 + (i + 0.5) * px, z = Z0 + (j + 0.5) * px; land[j * N + i] = naturalTerrain(x, z) > WL ? 1 : 0; }
    for (let k = 0; k < N * N; k++) dist[k] = land[k] ? 0 : 1e9;
    const pass = (j0, j1, dj, i0, i1, di) => { for (let j = j0; j !== j1; j += dj) for (let i = i0; i !== i1; i += di) { const k = j * N + i; let d = dist[k]; if (i - di >= 0 && i - di < N) d = Math.min(d, dist[k - di] + 1); if (j - dj >= 0 && j - dj < N) d = Math.min(d, dist[k - dj * N] + 1); if (i - di >= 0 && i - di < N && j - dj >= 0 && j - dj < N) d = Math.min(d, dist[k - dj * N - di] + 1.414); dist[k] = d; } };
    pass(0, N, 1, 0, N, 1); pass(N - 1, -1, -1, N - 1, -1, -1); pass(0, N, 1, N - 1, -1, -1); pass(N - 1, -1, -1, 0, N, 1);
    const data = new Uint8Array(N * N * 4);
    for (let k = 0; k < N * N; k++) { const m = Math.min(255, dist[k] * px); data[k * 4] = m; data[k * 4 + 3] = 255; }
    // G channel: calm inland water (rivers) → no ocean swell or surf there
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = X0 + (i + 0.5) * px, z = Z0 + (j + 0.5) * px; let c = 0;
      if (swampW(x, z) > 0.2) c = swampW(x, z);
      if (landSD(x, z) > 0) for (const r of RIVERS) { const [d] = segDist(x, z, r.pts); if (d < r.w + 60) c = Math.max(c, 1 - G.smooth(r.w + 10, r.w + 60, d)); }
      data[(j * N + i) * 4 + 1] = c * 255; }
    const tex = new T.DataTexture(data, N, N, T.RGBAFormat); tex.magFilter = T.LinearFilter; tex.minFilter = T.LinearFilter; tex.needsUpdate = true;
    G.shoreField = { tex, x0: X0, z0: Z0, size: SZ };
    G.shoreDistAt = (x, z) => { const i = G.clamp(Math.floor((x - X0) / px), 0, N - 1), j = G.clamp(Math.floor((z - Z0) / px), 0, N - 1); return land[j * N + i] ? 0 : dist[j * N + i] * px; };
  }

  // ---------------------------------------------------------------- module
  G.buildGround = () => { initTiles(); }; // replaces core's single ground mesh (called first in boot)
  G.register({
    name: 'world', label: 'Desenhando a ilha…',
    init() { buildRoads(); buildShoreField(); },
    update(dt) { streamTiles(dt); },
  });
})();

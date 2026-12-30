// ============================================================================
// SOLMAR CITY — lugares.js (owner: lead)
// Buildings you can walk into: hospital (reception, triage, consulting rooms, ward,
// theatre; 3 doctors with a routine), convenience stores (clerk, shelves, till you can
// rob), workshops you drive into (repair, paint, tune-up) and houses for sale (phone app
// "Imóveis": buy, sleep, save, heal, stash, garage).
// Interiors are lit by themselves (baked face shading on an unlit material), so they
// look the same by day and night and cost 1–2 draw calls; they only exist nearby.
// ============================================================================
(function () {
  const G = window.G, T = G.T, DS = G.Dist, W = G.World, F0 = 0.27, H = 3.5; // floor, ceiling height
  const R = () => DS.R(), pick = (a) => DS.pick(a), rr = (a, b) => DS.rr(a, b);
  const PL = (G.Places = { hospital: null, stores: [], shops: [], houses: [], spots: [] });
  let LIT = null;
  const shade = (g) => { const n = g.attributes.normal.array, c = g.attributes.color.array; for (let i = 0; i < n.length; i += 3) { const k = n[i + 1] > 0.5 ? 1 : n[i + 1] < -0.5 ? 0.62 : 0.74 + 0.14 * Math.abs(n[i]) + 0.05 * n[i + 2]; c[i] *= k; c[i + 1] *= k; c[i + 2] *= k; } return g; };

  // ---------------------------------------------------------------- room kit: local frame u (along the front) / v (into the building)
  let KY = 0; // height of the lot the current building stands on
  function kit(id, x, z, ry, w, d, hide = 170) { const Y = KY;
    const D = DS.district(id, { x0: x - 30, x1: x + 30, z0: z - 30, z1: z + 30, hide, far: true, farD: 2200 }), c = Math.round(Math.cos(ry)), s = Math.round(Math.sin(ry)), P = (u, v) => [x + u * c - v * s, z - u * s - v * c], L = [], K = { D, P, L, x, z, ry, w, d };
    const m = P(0, d / 2); D.cx = m[0]; D.cz = m[1]; K.Y = Y; D.g.position.y = Y; if (D.gf) D.gf.position.y = Y;
    const sz = (a, b) => (s ? [b, a] : [a, b]);
    // lit box in local coordinates (centre u,v; bottom y)
    K.box = (u, v, bw, bd, y, h, col, r = 0) => { const [X, Z] = P(u, v); DS.box(L, bw, h, bd, X, y, Z, ry + r, col); };
    K.cyl = (u, v, r1, r2, h, y, col, n = 10) => { const [X, Z] = P(u, v); DS.cyl(L, r1, r2, h, n, X, y, Z, col); };
    K.out = (u, v, bw, bd, y, h, col) => { const [X, Z] = P(u, v); DS.box(D.vc, bw, h, bd, X, y, Z, ry, col); };
    K.col = (u, v, bw, bd, h, y0 = -1, cam = false) => { const [X, Z] = P(u, v), [a, b] = sz(bw, bd); return G.addCol(X - a / 2, X + a / 2, Z - b / 2, Z + b / 2, h + Y, cam, y0 + Y - (y0 === -1 ? 2 : 0)); };
    K.solid = (u, v, bw, bd, y, h, col) => { K.box(u, v, bw, bd, y, h, col); K.col(u, v, bw, bd, y + h); };
    // wall from (u0,v0) to (u1,v1) with door gaps [centre offset along the wall, width]
    K.wall = (u0, v0, u1, v1, col, doors = [], o = {}) => { const al = u0 !== u1, len = Math.abs(al ? u1 - u0 : v1 - v0), a0 = Math.min(al ? u0 : v0, al ? u1 : v1), th = o.th || 0.16, hh = o.h || H; let t = a0; const seg = (a, b, y, h, cm) => { if (b - a < 0.02) return; const m2 = (a + b) / 2, u = al ? m2 : u0, v = al ? v0 : m2, bw = al ? b - a : th, bd = al ? th : b - a; K.box(u, v, bw, bd, y, h, col); if (o.outer) K.outSkin(u, v, bw, bd, y, h, o.outer, o.side); if (cm) K.col(u, v, bw, bd, y + h, y - 0.5, true); };
      for (const [p, wd] of doors.slice().sort((a, b) => a[0] - b[0])) { seg(t, p - wd / 2, F0, hh, true); seg(p - wd / 2, p + wd / 2, F0 + 2.3, hh - 2.3, false); for (const e of [-1, 1]) K.box(al ? p + e * wd / 2 : u0, al ? v0 : p + e * wd / 2, al ? 0.08 : th + 0.08, al ? th + 0.08 : 0.08, F0, 2.32, '#8f8a80'); t = p + wd / 2; } seg(t, a0 + len, F0, hh, true); };
    K.outSkin = (u, v, bw, bd, y, h, col, side) => { const al = bw > bd, e = 0.03; K.out(al ? u : u + side * (bw / 2 + e), al ? v + side * (bd / 2 + e) : v, al ? bw : 0.06, al ? 0.06 : bd, y, h, col); };
    K.floor = (u0, u1, v0, v1, col, y = F0) => { K.box((u0 + u1) / 2, (v0 + v1) / 2, u1 - u0, v1 - v0, y - 0.02, 0.02, col); };
    K.tiles = (u0, u1, v0, v1, a, b, st = 1.2) => { for (let u = u0, i = 0; u < u1 - 0.01; u += st, i++) for (let v = v0, j = 0; v < v1 - 0.01; v += st, j++) { const uu = Math.min(st, u1 - u), vv = Math.min(st, v1 - v), [X, Z] = P(u + uu / 2, v + vv / 2); const g = DS.colz(new T.PlaneGeometry(uu, vv).rotateX(-Math.PI / 2), (i + j) % 2 ? a : b); DS.xf(g, X, F0, Z, ry); L.push(g); } };
    K.pad = () => { const q = P(0, d / 2); DS.pad(q[0], q[1], w, d, ry, F0 + Y); K.out(0, d / 2, w, d, -3, 3 + F0 - 0.04, '#a39f95'); };
    K.ceil = (u0, u1, v0, v1, lights = 3.2) => { K.box((u0 + u1) / 2, (v0 + v1) / 2, u1 - u0, v1 - v0, F0 + H, 0.12, '#f2f2ee'); K.col((u0 + u1) / 2, (v0 + v1) / 2, u1 - u0, v1 - v0, F0 + H + 0.4, F0 + H, true); for (let u = u0 + lights / 2; u < u1; u += lights) for (let v = v0 + lights / 2; v < v1; v += lights) { const [X, Z] = P(u, v); DS.box(D.neon, 1.2, 0.05, 0.35, X, F0 + H - 0.05, Z, ry, '#ffffff'); } };
    K.sign = (text, st, u, v, y, sw, sh, back) => { const [X, Z] = P(u, v); DS.sign(D, text, st, X, y, Z, ry + (back ? Math.PI : 0), sw, sh); };
    K.glass = (u0, u1, v, y0, y1) => { const [X, Z] = P((u0 + u1) / 2, v), g = new T.PlaneGeometry(u1 - u0, y1 - y0); DS.xf(g, X, (y0 + y1) / 2, Z, ry); (K.gl = K.gl || []).push(g); K.col((u0 + u1) / 2, v, u1 - u0, 0.12, y1, -1, false); K.box((u0 + u1) / 2, v, u1 - u0, 0.1, F0, y0 - F0, '#d9dde0'); for (let u = u0; u <= u1 + 0.01; u += (u1 - u0) / Math.max(1, Math.round((u1 - u0) / 2.4))) K.out(u, v, 0.08, 0.12, F0, y1 - F0, '#c5cacf'); };
    K.done = () => { if (!LIT) { LIT = new T.MeshBasicMaterial({ vertexColors: true }); LIT.color.setScalar(1.34); K0.glass = new T.MeshStandardMaterial({ color: 0x9fc4d4, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.6, depthWrite: false, side: T.DoubleSide }); }
      const im = DS.mesh(D.g, L.map(shade), LIT, { receive: false, noReflect: true, passo: 0.006 }); if (K.gl) { const g = DS.mesh(D.g, K.gl.map((q) => DS.colz(q, '#fff')), K0.glass, { receive: false, noReflect: true }); g.renderOrder = 3; } return im; };
    K.seat = (u, v, hdg) => { const q = P(u, v); return { x: q[0], z: q[1], y: Y + F0 + 0.46, h: ry + hdg }; }; // heading 0 = facing the street
    K.pt = (u, v, o = {}) => { const q = P(u, v); return { x: q[0], z: q[1], ...o, h: o.h != null ? ry + o.h : null }; };
    return K;
  }
  const K0 = {};
  // furniture
  const desk = (K, u, v, r = 0, w = 1.6) => { const c = Math.cos(r), s = Math.sin(r); K.box(u, v, w, 0.75, F0 + 0.7, 0.05, '#caa77a', r); for (const e of [-1, 1]) K.box(u + e * (w / 2 - 0.05) * c, v + e * (w / 2 - 0.05) * s, 0.05, 0.7, F0, 0.7, '#e8e8e4', r); K.col(u, v, Math.abs(c) > 0.5 ? w : 0.75, Math.abs(c) > 0.5 ? 0.75 : w, F0 + 0.8); K.box(u, v, 0.55, 0.05, F0 + 0.95, 0.36, '#1b1e22', r); K.box(u, v, 0.5, 0.055, F0 + 0.98, 0.3, '#6fb7e8', r); K.box(u, v, 0.18, 0.18, F0 + 0.75, 0.2, '#2b2f34', r); };
  const chair = (K, u, v, r, col = '#2f6f9f') => { const s = Math.sin(r), c = Math.cos(r); K.box(u, v, 0.46, 0.46, F0 + 0.42, 0.06, col, r); K.box(u + s * 0.21, v + c * 0.21, 0.46, 0.05, F0 + 0.5, 0.45, col, r); for (const [a, b] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) K.box(u + a, v + b, 0.035, 0.035, F0, 0.42, '#8a8f94'); };
  const bed = (K, u, v, r = 0, col = '#dfeaf0') => { const al = Math.abs(Math.cos(r)) > 0.5; K.box(u, v, 0.95, 2.05, F0 + 0.45, 0.1, '#c5cacf', r); K.box(u, v, 0.88, 1.95, F0 + 0.55, 0.16, '#ffffff', r); K.box(u, v - 0.0, 0.9, 1.2, F0 + 0.6, 0.13, col, r); K.box(u + Math.sin(r) * 0.75, v + Math.cos(r) * 0.75, 0.6, 0.35, F0 + 0.7, 0.1, '#f6f8fa', r); for (const [a, b] of [[-0.42, -0.95], [0.42, -0.95], [-0.42, 0.95], [0.42, 0.95]]) K.box(u + (al ? a : b), v + (al ? b : a), 0.05, 0.05, F0, 0.5, '#9aa0a5'); K.col(u, v, al ? 0.95 : 2.05, al ? 2.05 : 0.95, F0 + 0.75); };
  const plant = (K, u, v) => { K.cyl(u, v, 0.22, 0.17, 0.4, F0, '#b5532d', 8); for (let k = 0; k < 6; k++) { const a = k * 1.05; K.box(u + Math.sin(a) * 0.14, v + Math.cos(a) * 0.14, 0.09, 0.32, F0 + 0.4, 0.75 + (k % 3) * 0.15, k % 2 ? '#3f8a3a' : '#2f6f2e', a); } K.col(u, v, 0.4, 0.4, F0 + 1); };

  // ---------------------------------------------------------------- where: first free frontage on the given streets
  function findLot(key) { const a = G.Sites.at[key]; if (!a) return null; KY = a[3]; return [a[0], a[1], a[2]]; }

  // ======================================================================= HOSPITAL
  Object.assign(PL, { kit, findLot, LATE: null, fur: null });
  DS.builders.unshift({ name: 'hospital', label: 'Abrindo o hospital…', fn() {
    const at = findLot('hospital'); if (!at) return; const K = kit('hospital', at[0], at[1], at[2], 48, 42, 230), { D, P } = K, WC = '#eef3f2', V0 = 6, V1 = 40, U = 23;
    K.pad(); K.out(0, 3, 48, 6, 0, F0, '#c9c6be'); K.out(0, 21, 48, 42, 0, F0 - 0.03, '#b9b6ae');
    // shell + upper floors
    const OUT = '#f1f3f1', TEAL = '#1f8a86';
    K.wall(-U, V0, U, V0, WC, [[0, 4.4], [16.5, 1.4]], { th: 0.3, outer: OUT, side: -1 }); K.wall(-U, V1, U, V1, WC, [], { th: 0.3, outer: OUT, side: 1 }); K.wall(-U, V0, -U, V1, WC, [], { th: 0.3, outer: OUT, side: -1 }); K.wall(U, V0, U, V1, WC, [], { th: 0.3, outer: OUT, side: 1 });
    for (const [a, b] of [[-20, -12.5], [-9, -3.4], [3.4, 9], [18.6, 21.6]]) K.out((a + b) / 2, V0 - 0.2, b - a, 0.06, F0 + 0.9, 1.7, '#7fa9bd'); K.out(0, V0 - 0.22, 46.6, 0.08, F0 + H - 0.35, 0.35, TEAL);
    { const [X, Z] = P(0, (V0 + V1) / 2); DS.bld(D, X, F0 + H + 0.12, Z, 46.4, 34.4, 10.4, K.ry, OUT, 2, 0.4, { par: true, noCol: true }); K.col(0, (V0 + V1) / 2, 46.4, 34.4, 15, F0 + H, true); D.acs.push({ x: X, y: 14.3, z: Z, ry: K.ry }); }
    for (const e of [-1, 1]) K.sign('HOSPITAL SOLMAR', { bg: '#1f8a86', fg: '#ffffff', bd: '#ffffff', sub: 'PRONTO-SOCORRO 24H' }, e * 0.0001, V0 - 0.35, 6.6, 15, 3.75); { const [X, Z] = P(-13.5, V0 - 0.3); DS.box(D.neon, 3.2, 1, 0.3, X, 8.2, Z, K.ry, '#ff3b30'); DS.box(D.neon, 1, 3.2, 0.3, X, 7.1, Z, K.ry, '#ff3b30'); }
    K.out(0, 2.6, 11, 6.4, F0 + 3.0, 0.3, '#ffffff'); for (const u of [-4.8, 4.8]) { K.out(u, 0.4, 0.3, 0.3, F0, 3, '#dfe3e3'); K.col(u, 0.4, 0.4, 0.4, 3.3); } // canopy
    // floors + ceiling
    K.tiles(-U, U, V0, V1, '#dfe7e6', '#cfdad8', 1.5); K.ceil(-U, U, V0, V1, 4.2); K.floor(-10, 10, 17.8, 18.1, '#1f8a86', F0 + 0.012); K.floor(-10, U, 20.5, 20.8, '#1f8a86', F0 + 0.012);
    // walls: consulting rooms left, triage right, ward + theatre at the back
    K.wall(-10, V0, -10, V1, WC, [[11, 1.2], [20.2, 1.2], [32, 1.2]]); K.wall(-U, 15.5, -10, 15.5, WC); K.wall(-U, 25.5, -10, 25.5, WC);
    K.wall(10, V0, 10, 17.5, WC, [[12, 1.4]]); K.wall(10, 17.5, U, 17.5, WC, [[13.4, 1.4]]); K.wall(-10, 22.5, U, 22.5, WC, [[-4, 1.6], [12, 2]]); K.wall(3, 22.5, 3, V1, WC);
    for (const v of [15.5, 25.5]) K.box(-16.5, v, 13, 0.19, F0 + 0.95, 0.12, TEAL); for (const [u0, u1, v] of [[-10, U, 22.5]]) K.box((u0 + u1) / 2, v - 0.06, 0.02, 0.02, F0, 0.01, TEAL);
    for (const [u, v, w2, d2] of [[-U + 0.18, 23, 0.03, 33.6], [U - 0.18, 12, 0.03, 11], [U - 0.18, 31, 0.03, 17], [-9.9, 8, 0.03, 4], [-9.9, 15.6, 0.03, 7.6], [9.9, 8.4, 0.03, 4.6], [9.9, 15.2, 0.03, 4.4], [-7.5, 22.4, 4.9, 0.03], [3.9, 22.4, 14, 0.03], [18, 22.4, 9.8, 0.03], [13, V1 - 0.18, 20, 0.03], [-3.5, V1 - 0.18, 12.6, 0.03]]) { K.box(u, v, w2, d2, F0, 1.15, '#a9d3cf'); K.box(u, v, w2 + 0.02, d2 + 0.02, F0 + 1.15, 0.07, TEAL); }
    for (const [u, v, side, t, s2] of [[9.86, 8.2, 1, 'LAVE AS MÃOS', '#2f6fb0'], [-9.86, 8.2, -1, 'VACINE-SE', '#e08a2e'], [-7.4, 22.36, 0, 'SILÊNCIO', '#1f8a86'], [5, 22.36, 0, 'DOE SANGUE', '#c62828']]) { const [X, Z] = P(u, v); DS.sign(D, t, { bg: s2, fg: '#ffffff', bd: '#ffffff' }, X, F0 + 1.95, Z, K.ry + side * Math.PI / 2, 1.7, 0.95); }
    for (const v of [19]) for (const u of [16, 18.2, 20.4]) { chair(K, u, 21.6, 0, '#e08a2e'); void v; } K.solid(14, 21.7, 0.5, 0.5, F0, 1.1, '#e8f4fb'); K.cyl(14, 21.7, 0.17, 0.17, 0.42, F0 + 1.1, '#8fd0f0', 10); for (let k = 0; k < 4; k++) K.cyl(14.32, 21.6 + k * 0.001, 0.045 , 0.035, 0.11 + k * 0.03, F0 + 0.7, '#ffffff', 8);
    const door = (t, u, v, back, bg = '#1f8a86') => K.sign(t, { bg, fg: '#ffffff' }, u, v, F0 + 2.75, 2.2, 0.55, back);
    // lobby: desk, waiting chairs, TV, vending machine, plants
    K.solid(0, 14.6, 7, 0.7, F0, 1.05, '#f7f7f4'); K.box(0, 14.23, 7.05, 0.05, F0 + 0.1, 0.8, TEAL); K.box(0, 14.55, 7.3, 0.95, F0 + 1.05, 0.05, '#caa77a'); for (const u of [-2, 1.6]) { K.box(u, 14.7, 0.5, 0.05, F0 + 1.25, 0.34, '#1b1e22'); K.box(u, 14.72, 0.45, 0.05, F0 + 1.28, 0.28, '#6fb7e8'); } for (const u of [-3.5, 3.5]) K.solid(u, 16, 0.6, 2.2, F0, 1.05, '#f7f7f4');
    K.box(0, 17.0, 6.4, 0.1, F0, 2.2, '#dfe9e8'); K.col(0, 17.0, 6.4, 0.2, F0 + 2.2, -1, false); K.sign('RECEPÇÃO', { bg: '#1f8a86', fg: '#ffffff' }, 0, 16.9, F0 + 2.75, 4, 1);
    const wait = []; for (let row = 0; row < 2; row++) for (let k = 0; k < 4; k++) { const u = -8.4 + k * 0.62 + (row ? 14.2 : 0), v = 9.6; chair(K, u, v, Math.PI, row ? '#e08a2e' : '#2f6f9f'); wait.push([u, v]); } K.box(-9.86, 12.9, 0.08, 1.9, F0 + 1.6, 1.05, '#101418'); K.box(-9.8, 12.9, 0.04, 1.75, F0 + 1.67, 0.92, '#3aa0d8');
    K.solid(9.2, 16.4, 0.9, 1, F0, 1.95, '#c62828'); K.box(8.72, 16.4, 0.04, 0.8, F0 + 0.7, 1.1, '#bfe3ff'); plant(K, -9.2, 7); plant(K, 9.2, 7); plant(K, -9.2, 16.8); G.World.drinkSpots.push((() => { const q = P(8.1, 16.2); return { x: q[0], z: q[1], y: F0 + K.Y }; })());
    // triage: two booths, desk, scale, monitor, stretcher, colour-coded priority board (red, orange, yellow, green, blue)
    door('TRIAGEM', 9.9, 12, 0); { const [X, Z] = P(9.88, 12); DS.sign(D, 'TRIAGEM', { bg: '#1f8a86', fg: '#ffffff' }, X, F0 + 2.75, Z, K.ry + Math.PI / 2, 2.2, 0.55); } K.wall(16.5, 11.6, U, 11.6, WC, []); desk(K, 13.4, 8.4); chair(K, 13.4, 7.2, Math.PI, '#444'); chair(K, 13.4, 9.7, 0); chair(K, 11.8, 9.7, 0); desk(K, 20.4, 13.6); chair(K, 20.4, 12.5, Math.PI, '#444'); chair(K, 20.4, 14.9, 0);
    ['#d62d20', '#f07c1e', '#f2c81f', '#3fa34a', '#2f6fb0'].forEach((c, i) => { K.box(U - 0.2, 9.8 - i * 0.62, 0.05, 0.56, F0 + 1.4, 0.95, c); }); K.box(U - 0.19, 8.56, 0.04, 3.4, F0 + 2.4, 0.3, '#ffffff'); K.box(11.2, 15.6, 0.45, 0.45, F0, 0.08, '#3a3f44'); K.box(11.2, 15.8, 0.05, 0.05, F0, 1.5, '#9aa0a5'); K.box(11.2, 15.74, 0.32, 0.06, F0 + 1.45, 0.2, '#eee'); K.cyl(15.2, 8.2, 0.03, 0.2, 1.4, F0, '#9aa0a5', 6); K.box(15.2, 8.2, 0.34, 0.2, F0 + 1.35, 0.28, '#dfe3e6'); K.box(15.2, 8.08, 0.28, 0.02, F0 + 1.39, 0.2, '#2fd08a'); bed(K, 21.6, 7.8);
    // consulting rooms 1 and 2 + X-ray
    [['CONSULTÓRIO 1', 11, 6.4], ['CONSULTÓRIO 2', 20.2, 16.4], ['RAIO-X', 32, 26.4]].forEach(([t, dv, v0], i) => { const [X, Z] = P(-9.88, dv); DS.sign(D, t, { bg: '#1f8a86', fg: '#ffffff' }, X, F0 + 2.75, Z, K.ry + Math.PI * 1.5, 2.2, 0.55);
      if (i < 2) { desk(K, -17, v0 + 3.6, Math.PI); chair(K, -17, v0 + 4.9, 0, '#333'); chair(K, -17.8, v0 + 2.2, Math.PI); chair(K, -16.2, v0 + 2.2, Math.PI); bed(K, -21.8, v0 + 5.4, 0, '#bfe0e6'); K.box(-22.8, v0 + 1.6, 0.04, 1, F0 + 1.3, 1.2, '#ffffff'); for (let k = 0; k < 5; k++) K.box(-22.77, v0 + 1.6, 0.03, 0.7 - k * 0.12, F0 + 2.3 - k * 0.2, 0.1 - k * 0.012, '#222'); K.solid(-12, v0 + 8.2, 1.2, 0.5, F0, 0.85, '#f2f2f0'); K.box(-12, v0 + 8.2, 0.6, 0.35, F0 + 0.86, 0.06, '#c5cacf'); K.solid(-22.3, v0 + 0.8, 0.9, 0.5, F0, 1.9, '#d9e4e6'); }
      else { bed(K, -17, 32, Math.PI / 2, '#2f6f9f'); K.box(-17, 34.4, 0.4, 0.4, F0, 2.6, '#dfe3e6'); K.box(-17, 33.4, 0.35, 2.2, F0 + 2.4, 0.25, '#dfe3e6'); K.box(-17, 32.4, 0.6, 0.6, F0 + 1.9, 0.5, '#b9c0c6'); K.solid(-12, 37.4, 2.4, 0.6, F0, 1.1, '#e8ecec'); for (let k = 0; k < 3; k++) K.box(-20 + k * 1.3, 39.8, 1.1, 0.04, F0 + 1.3, 1.4, '#12324a'); } });
    // operating theatre
    door('CENTRO CIRÚRGICO', -4, 22.38, 0); K.solid(-3.5, 31, 0.8, 2, F0, 0.95, '#3a8f8a'); K.box(-3.5, 31, 0.84, 2.04, F0 + 0.95, 0.06, '#5fb8b2'); K.cyl(-3.5, 31, 0.06, 0.06, 0.9, F0 + 2.6, '#ddd', 6); K.cyl(-3.5, 31, 0.75, 0.6, 0.14, F0 + 2.45, '#f4f6f6', 14); { const [X, Z] = P(-3.5, 31); DS.cyl(D.neon, 0.5, 0.5, 0.03, 12, X, F0 + 2.42, Z, '#ffffff'); } K.solid(-1.6, 30, 0.6, 1, F0, 0.9, '#c5cacf'); for (let k = 0; k < 6; k++) K.box(-1.75 + (k % 3) * 0.14, 29.8 + ((k / 3) | 0) * 0.3, 0.04, 0.2, F0 + 0.9, 0.02, '#f2f4f5'); K.solid(-6, 29.6, 0.6, 0.6, F0, 1.5, '#e8ecec'); K.box(-6, 29.28, 0.45, 0.03, F0 + 1.05, 0.34, '#15303a'); K.box(-6, 29.26, 0.4, 0.02, F0 + 1.2, 0.03, '#2fd08a'); K.solid(-9.4, 36, 0.7, 5, F0, 1.9, '#d9e4e6');
    // ward: 6 beds with curtains, drips, monitors
    door('ENFERMARIA', 12, 22.38, 0); const beds = []; for (let k = 0; k < 6; k++) { const u = 5.4 + k * 3.1; bed(K, u, 37.6, 0, k % 2 ? '#bfe0e6' : '#cfe8cf'); beds.push([u, 37.6]); K.cyl(u + 0.85, 38.6, 0.025, 0.025, 1.9, F0, '#aab0b5', 6); K.box(u + 0.85, 38.6, 0.16, 0.06, F0 + 1.6, 0.26, '#e4f2ff'); K.box(u - 0.95, 39.3, 0.5, 0.4, F0, 0.75, '#e8ecec'); K.box(u - 0.95, 39.3, 0.34, 0.1, F0 + 1.3, 0.26, '#1b2a30'); K.box(u - 0.95, 39.24, 0.28, 0.02, F0 + 1.4, 0.03, '#2fd08a'); if (k) K.box(u - 1.55, 38.2, 0.05, 3, F0 + 0.4, 1.9, '#7fc4c0'); }
    desk(K, 19.5, 26); chair(K, 19.5, 27.2, 0, '#333'); K.solid(5, 25, 1.6, 0.6, F0, 1.2, '#f2f2f0');
    // people ------------------------------------------------------------
    const p = (u, v, o) => K.pt(u, v, o), staff = (dress, way, o = {}) => DS.life.push({ type: 'staff', dress, way, ...o });
    staff('medica', [p(-1.8, 15.9, { wait: 1e9, h: 0, talk: 1 })], { kind: 'woman' }); // receptionist
    // doctor 1: consulting room 1 (sits) → desk → triage → back
    staff('medico', [p(-17, 11.6, { wait: 45, sit: K.seat(-17, 11.3, 0) }), p(-13, 11.6), p(-13, 11), p(-10, 11), p(-7.5, 12.4), p(-5, 13.4, { wait: 9, h: -Math.PI, talk: 1 }), p(3, 12.4), p(8.6, 12), p(11.4, 12), p(14.8, 10.6, { wait: 14, h: 0.6, talk: 1 }), p(11.4, 12), p(8.6, 12), p(0, 11.8), p(-10, 11), p(-13, 11), p(-13, 11.6)], { kind: 'man', doc: 1 });
    // doctor 2: consulting room 2 → ward round → theatre
    staff('medico', [p(-17, 21.6, { wait: 40, sit: K.seat(-17, 21.3, 0) }), p(-13, 21.4), p(-13, 20.2), p(-10, 20.2), p(0, 20), p(12, 20.4), p(12, 24), ...beds.map(([u]) => p(u, 35.6, { wait: 6, h: Math.PI, talk: 1 })), p(12, 24), p(12, 20.4), p(-4, 20.2), p(-4, 24), p(-4.6, 29, { wait: 12, h: Math.PI }), p(-4, 24), p(-4, 20.2), p(-10, 20.2), p(-13, 20.2), p(-13, 21.4)], { kind: 'man', doc: 1 });
    // nurse in triage
    staff('medica', [p(13.4, 7.3, { wait: 30, sit: K.seat(13.4, 7.1, Math.PI) }), p(15.6, 7), p(15.8, 10.8), p(20.5, 10.4), p(20.6, 9.6, { wait: 10, h: 0 }), p(15.8, 10.8), p(15.6, 7)], { kind: 'woman', doc: 1 });
    // patients
    for (const [u, v] of [wait[0], wait[2], wait[5]]) DS.life.push({ type: 'staff', way: [{ ...p(u, v), wait: 1e9, sit: K.seat(u, v, 0) }], patient: 1 }); DS.life.push({ type: 'staff', way: [{ ...p(-17.8, 8.6), wait: 1e9, sit: K.seat(-17.8, 8.6, Math.PI) }], patient: 1 });
    K.after = () => K.done(); LATE.push(K);
    const q = P(0, 2.2), r = P(0, 12.6); PL.hospital = { x: q[0], z: q[1] }; PL.hk = K; G.HOSPITAL.x = q[0]; G.HOSPITAL.z = q[1]; PL.spots.push({ x: r[0], z: r[1], r: 1.9, label: 'SE CONSULTAR ($50)', act: consult, icon: ['#e53935', '+', q[0], q[1]], name: 'Hospital Solmar' });
  } });
  const LATE = []; PL.LATE = LATE; PL.fur = { desk, chair, bed, plant, pick, rr }; PL.F0 = F0; PL.H = H; PL.spots = [];
  function consult() { const HP = G.Health; if (HP && HP.hp >= 99) return G.toast('Médica: você está ótimo! Pode ir.', 2.2); if ((G.money || 0) < 50) return G.toast('Recepção: precisa de $50 pra consulta', 2); G.addMoney(-50); G.toast('Triagem feita: pulseira verde. Aguarde…', 2); setTimeout(() => { HP && HP.heal(100); G.toast('Você foi atendido. Vida cheia!', 2.2); }, 2200); }

  // ======================================================================= CONVENIENCE STORES
  const STORES = [[['Avenida das Nações'], [-1300, -300], 'POSTO & CIA 24H', '#0b5394', '#ffd23f'], [['Avenida Zona Sul', 'Avenida Sul'], [-200, 900], 'ONDA EXPRESS', '#d2451e', '#ffffff'], [['Avenida Norte', 'Avenida do Contorno'], [-300, -1000], 'NORTE CONVENIÊNCIA', '#1d7a3e', '#ffffff'], [['Marginal do Rio', 'Avenida Operária'], [-2020, -500], 'MERCADINHO 24H', '#7a1f8a', '#ffe14d'], [['Marginal do Rio', 'Avenida dos Pracinhas'], [-2020, 1300], 'LUZ EXPRESS', '#c8102e', '#ffffff']];
  function store(i, at, name, c1, c2) {
    const K = kit('loja' + i, at[0], at[1], at[2], 17, 15), { D, P } = K, U = 7.8, V0 = 2.4, V1 = 14; K.pad(); K.out(0, 7.5, 17, 15, 0, F0 - 0.03, '#a9a69e'); K.out(0, 1.2, 17, 2.4, 0, F0, '#c2bfb6');
    K.wall(-U, V1, U, V1, '#f0ede2', [], { th: 0.25, outer: '#e9e4d6', side: 1 }); K.wall(-U, V0, -U, V1, '#f0ede2', [], { th: 0.25, outer: '#e9e4d6', side: -1 }); K.wall(U, V0, U, V1, '#f0ede2', [], { th: 0.25, outer: '#e9e4d6', side: 1 });
    K.glass(-U, -1.1, V0, F0 + 0.5, F0 + 2.7); K.glass(1.1, U, V0, F0 + 0.5, F0 + 2.7); K.out(0, V0, 2 * U + 0.25, 0.3, F0 + 2.7, 1.3, c1); K.out(0, V0 - 0.02, 2 * U + 0.3, 0.32, F0 + 2.75, 0.14, c2); K.ceil(-U, U, V0, V1, 3.4); K.out(0, (V0 + V1) / 2, 2 * U + 0.3, V1 - V0 + 0.3, F0 + H + 0.12, 0.5, '#d8d4c8');
    K.sign(name, { bg: c1, fg: c2, neon: false, sub: 'ABERTO 24 HORAS' }, 0, V0 - 0.18, F0 + 3.4, 6.4, 1.6); { const [X, Z] = P(0, V0 - 1.0); DS.box(D.vc, 2 * U + 0.6, 0.12, 2, X, F0 + 2.75, Z, K.ry, c1); }
    K.tiles(-U, U, V0, V1, '#e9e6da', '#d5d1c2', 0.9);
    // shelves with products, fridges at the back, counter with till
    const PROD = ['#d62d20', '#f2c81f', '#2f6fb0', '#3fa34a', '#e0561f', '#8e44ad', '#ffffff', '#f48fb1', '#6d4c2f'];
    const SL = G.Lojas.store({ name, y: F0 + K.Y, rect: G.Lojas.rect(K, -U, U, V0, V1), K }), va = i % 2; // products are real objects (lojas.js)
    if (va) { for (const u of [-5.2, -2.2, 0.8]) G.Lojas.gondola(K, SL, u, 7.4, 5.4, F0, [['salgadinho', 'biscoito', 'chocolate'], ['pao', 'biscoito', 'banana', 'maca'], ['cigarro', 'chocolate', 'salgadinho']][(u + 5.2) / 3 | 0], { ax: 1, col: c1 }); } else { G.Lojas.gondola(K, SL, -2, 6, 6.8, F0, ['salgadinho', 'biscoito', 'chocolate', 'pao'], { col: c1 }); G.Lojas.gondola(K, SL, -2, 9, 6.8, F0, ['banana', 'maca', 'chocolate', 'cigarro', 'biscoito'], { col: c1 }); }
    G.Lojas.fridge(K, SL, -2.6, V1 - 0.6, 9.8, F0, va ? ['cerveja', 'refri', 'agua', 'raio', 'turbo', 'suco', 'leite', 'iogurte'] : ['agua', 'refri', 'suco', 'cerveja', 'cerveja', 'raio', 'isotonico', 'leite'], { glow: c2 });
    K.solid(5.6, 7.4, 0.75, 4.4, F0, 1.0, c1); K.box(5.6, 7.4, 0.95, 4.6, F0 + 1, 0.05, '#dcd8cc'); K.solid(5.6, 9.4, 0.0001, 0.0001, F0, 0.001, '#fff'); K.box(5.62, 6.7, 0.42, 0.46, F0 + 1.05, 0.2, '#2d3136'); K.box(5.75, 6.7, 0.05, 0.4, F0 + 1.25, 0.3, '#15181b'); K.box(5.72, 6.7, 0.02, 0.32, F0 + 1.3, 0.22, '#58d08a'); for (let k = 0; k < 7; k++) K.box(5.25, 7.9 + k * 0.2, 0.2, 0.13, F0 + 1.05, 0.16, pick(PROD)); for (let l = 0; l < 4; l++) { K.box(7.55, 7.4, 0.3, 4.2, F0 + 1 + l * 0.45, 0.03, '#8b6b4a'); for (let v = 5.5; v < 9.4; v += 0.2) K.cyl(7.52, v, 0.05, 0.06, rr(0.22, 0.32), F0 + 1.03 + l * 0.45, pick(['#2f6b3a', '#7a4a1f', '#c9a227', '#8a1f1f', '#dfe6ea']), 6); }
    K.solid(-6.9, 4.6, 0.9, 1.6, F0, 0.95, '#c9cdd1'); K.box(-6.9, 4.3, 0.5, 0.5, F0 + 0.95, 0.5, '#2b2f34'); K.cyl(-6.7, 5, 0.06, 0.05, 0.13, F0 + 0.95, '#ffffff', 8); K.cyl(-6.95, 5.15, 0.06, 0.05, 0.13, F0 + 0.95, '#ffffff', 8); // coffee corner with cups
    K.sign('CAIXA', { bg: c1, fg: c2 }, 5.6, 5.1, F0 + 2.8, 1.8, 0.45);
    K.after = () => K.done(); LATE.push(K); const clerk = { type: 'staff', dress: null, kind: i % 2 ? 'woman' : 'man', way: [{ ...K.pt(6.65, 7, { h: Math.PI / 2 }), wait: 1e9, talk: 1 }], clerk: 1 }; DS.life.push(clerk);
    const e = P(0, 1), c = P(4.5, 6.9); SL.till = c; SL.clerk = clerk; const S = { K, name, clerk, x: c[0], z: c[1], door: e, cash: 0, t: -1e9, scare: 0 }; PL.stores.push(S); PL.spots.push({ x: c[0], z: c[1], r: 0, label: '', act() {}, icon: ['#3fb5ff', 'C', e[0], e[1]], name });
  }
  PL.lojaNova = (key, i, at, ...a) => store(i, at, ...a);
  // robbery: point a gun at the clerk (or shoot near the till) → hands up, empties the till, silent alarm
  const CASHV = 0; void CASHV;
  function robbery(dt) {
    const P = G.Player, C = G.Combat; if (!P || !C || P.vehicle) return; const now = G.clock || 0;
    for (const S of PL.stores) {
      const dx = S.x - P.x, dz = S.z - P.z, near = dx * dx + dz * dz < 64, r = S.clerk.role, o = r && r.body;
      if (S.scare > 0) { S.scare -= dt; if (r) r.hands = S.scare > 0 ? 1 : 0; if (S.bag && near && Math.hypot(dx, dz) < 3.2) { S.p = (S.p || 0) + dt / 3.2; bar(S.p); if (S.p >= 1) { S.bag = false; bar(-1); const v = 180 + ((Math.random() * 620) | 0); G.addMoney(v, 'Caixa: +$' + v); G.sfx.play('coin'); G.toast('Pegou a grana! Vaza daqui!', 2.2); G.crime(2, 'shoot'); } } else if (S.p) { S.p = 0; bar(-1); } continue; }
      if (!near || !o || o.dead) continue;
      const armed = C.isAiming() && C.playerArmed(), f = Math.atan2(o.x - P.x, o.z - P.z); if (armed && Math.abs(G.angD(G.cam.yaw, f)) < 0.35) { if (now - S.t < 360) { if (!S.warn || now - S.warn > 6) { S.warn = now; G.toast('Atendente: já levaram tudo, moço!', 1.8); } r.hands = 1; S.scare = 5; continue; }
        S.t = now; S.scare = 26; S.bag = true; S.p = 0; r.hands = 1; G.toast('ASSALTO! Fique perto do caixa enquanto ele enche a sacola', 3); if (Math.random() < 0.5) setTimeout(() => G.crime(1, 'carjack'), 5000); }
    }
  }
  let barE = null; function bar(k) { if (!barE) { barE = document.createElement('div'); barE.style.cssText = 'position:fixed;left:50%;top:30%;transform:translateX(-50%);width:220px;height:14px;border-radius:9px;background:rgba(0,0,0,.6);border:2px solid #fff;z-index:14;display:none;overflow:hidden'; barE.innerHTML = '<i style="display:block;height:100%;width:0;background:#7dff9a"></i>'; document.body.appendChild(barE); } barE.style.display = k >= 0 ? 'block' : 'none'; barE.firstChild.style.width = Math.min(100, k * 100) + '%'; }

  // ======================================================================= WORKSHOPS (drive in)
  const SHOPS = [[['Avenida Central', 'Marginal do Rio'], [-2100, -110], 'OFICINA DO TONHO'], [['Avenida das Palmeiras', 'Avenida Sul'], [-740, 1200], 'SOLMAR CUSTOMS'], [['Avenida Norte', 'Avenida do Contorno'], [-740, -1250], 'MECÂNICA NORTE']];
  function shop(i, at, name) {
    const K = kit('oficina' + i, at[0], at[1], at[2], 22, 18, 190), { D, P } = K, U = 10, V0 = 3, V1 = 17, C1 = ['#e0a030', '#1f6f8b', '#c0392b'][i % 3]; K.pad(); K.out(0, 9, 22, 18, 0, F0 - 0.03, '#8d8a84'); K.out(0, 1.5, 22, 3, 0, F0, '#a5a29a');
    K.wall(-U, V1, U, V1, '#cfcabd', [], { th: 0.25, outer: '#d8d2c2', side: 1, h: 4.6 }); K.wall(-U, V0, -U, V1, '#cfcabd', [], { th: 0.25, outer: '#d8d2c2', side: -1, h: 4.6 }); K.wall(U, V0, U, V1, '#cfcabd', [], { th: 0.25, outer: '#d8d2c2', side: 1, h: 4.6 });
    for (const [a, b] of [[-U, -8.6], [-1.2, 1.2], [8.6, U]]) { K.solid((a + b) / 2, V0, b - a, 0.4, F0, 4.6, '#cfcabd'); K.outSkin((a + b) / 2, V0, b - a, 0.3999, F0, 4.6, C1, -1); K.col((a + b) / 2, V0, b - a, 0.4, 5, -1, true); } K.out(0, V0, 2 * U + 0.3, 0.6, F0 + 3.7, 1.5, C1); K.box(0, (V0 + V1) / 2, 2 * U, V1 - V0, F0 + 4.6, 0.12, '#8f949a'); K.col(0, (V0 + V1) / 2, 2 * U, V1 - V0, F0 + 5, F0 + 4.6, true); K.out(0, (V0 + V1) / 2, 2 * U + 0.4, V1 - V0 + 0.4, F0 + 4.72, 0.4, '#7d8288');
    for (const u of [-5, 5]) for (const v of [7, 13]) { const [X, Z] = P(u, v); DS.box(D.neon, 2.6, 0.06, 0.3, X, F0 + 4.5, Z, K.ry, '#ffffff'); } K.sign(name, { bg: C1, fg: '#ffffff', bd: '#ffffff', sub: 'CONSERTO • PINTURA • TURBO' }, 0, V0 - 0.36, F0 + 4.45, 8, 2); for (const u of [-4.9, 4.9]) K.box(u, V0 + 0.35, 7.2, 0.35, F0 + 3.35, 0.35, '#a9aeb3');
    K.floor(-U, U, V0, V1, '#6f6d69'); for (const u of [-4.9, 4.9]) for (const e of [-1.7, 1.7]) K.floor(u + e - 0.07, u + e + 0.07, V0 + 0.4, 12.5, '#f2c200', F0 + 0.012); for (let k = 0; k < 7; k++) { const g = DS.colz(new T.CircleGeometry(rr(0.2, 0.6), 9).rotateX(-Math.PI / 2), '#3b3936'), q = P(rr(-8, 8), rr(5, 13)); DS.xf(g, q[0], F0 + 0.006, q[1], 0); K.L.push(g); }
    // lift with a car body on it, tool walls, benches, tyres, compressor, fridge + cup on the bench
    for (const e of [-1.35, 1.35]) K.solid(4.9 + e, 9.6, 0.32, 0.4, F0, 3.1, '#c0392b'); K.box(4.9, 9.6, 3, 0.2, F0 + 3, 0.16, '#c0392b'); for (const v of [8.6, 10.6]) K.box(4.9, v, 2.5, 0.12, F0 + 1.72, 0.1, '#e0b03a'); 
    for (const [u, w2] of [[-5.5, 6], [3.4, 5]]) { K.solid(u, 16.4, w2, 0.7, F0, 0.9, '#5b636b'); K.box(u, 16.4, w2 + 0.1, 0.8, F0 + 0.9, 0.05, '#a8794a'); K.box(u, 16.8, w2, 0.05, F0 + 1.3, 1.4, '#39424a'); for (let k = 0; k < w2 * 3; k++) K.box(u - w2 / 2 + 0.2 + k * 0.33, 16.74, 0.05, 0.05, F0 + 1.5 + (k % 3) * 0.35, 0.28, pick(['#c9ced3', '#e0561f', '#f2c81f', '#c9ced3'])); K.box(u - 1, 16.4, 0.5, 0.35, F0 + 0.95, 0.28, '#d62d20'); K.cyl(u + 1, 16.3, 0.05, 0.045, 0.12, F0 + 0.95, '#f4f4f4', 8); } for (let k = 0; k < 4; k++) for (let j = 0; j < 4; j++) { const [X, Z] = P(8.9, 5 + k * 0.85); DS.cyl(K.L, 0.36, 0.36, 0.22, 12, X, F0 + j * 0.23, Z, j % 2 ? '#1c1d1f' : '#242628'); } K.col(8.9, 6.3, 0.8, 3.4, F0 + 1); K.solid(-9.2, 14.6, 0.8, 1.4, F0, 1, '#2f6fb0'); K.cyl(-9.2, 13.2, 0.3, 0.3, 0.9, F0, '#e0561f', 10); K.solid(-9.3, 5.2, 0.7, 0.7, F0, 1.7, '#c8102e');
    K.after = () => K.done(); LATE.push(K); DS.life.push({ type: 'staff', dress: 'obra2', kind: 'man', way: [{ ...K.pt(2.6, 11.4, { h: 0.9 }), wait: 16, talk: 1 }, K.pt(1.4, 14), { ...K.pt(-3.6, 15.4, { h: Math.PI }), wait: 14 }, K.pt(1.4, 14)] });
    const q = P(-4.9, 9.6), e = P(0, 1); PL.shops.push({ K, name, x: q[0], z: q[1], h: K.ry }); PL.spots.push({ x: q[0], z: q[1], r: 4.2, car: 1, label: 'OFICINA', act: () => openShop(name), icon: ['#c8c8c8', 'O', e[0], e[1]], name });
  }

  // ======================================================================= HOUSES FOR SALE
  const HOUSES = [
    { id: 'kitnet', name: 'Casinha do Bairro Familiar', price: 1500, names: ['Avenida das Nações', 'Avenida Central'], near: [-1200, -110], style: 0, d: 'Simples, mas é sua. Cama, fogão e TV.' },
    { id: 'casapraia', name: 'Casa da Zona Sul', price: 9000, names: ['Avenida Zona Sul', 'Avenida Sul'], near: [-200, 760], style: 1, d: 'Sala, cozinha e garagem pertinho da praia.' },
    { id: 'sobrado', name: 'Sobrado do Bairro Familiar', price: 16000, names: ['Avenida das Nações', 'Avenida Sul'], near: [-1300, 1300], style: 1, d: 'Bairro tranquilo, quintal e vaga pra carro.' },
    { id: 'loft', name: 'Loft do Parque', price: 28000, names: ['Marginal do Rio', 'Avenida Operária'], near: [-2020, -950], style: 2, d: 'Moderno, com bar e videogame.' },
    { id: 'mansao', name: 'Mansão do Bairro Nobre', price: 75000, names: ['Avenida Sul', 'Avenida das Nações'], near: [-1500, 1100], style: 3, d: 'Alto padrão: sofá gigante, bar, sala de troféus.' },
    { id: 'palmeiras', name: 'Casa da Rua das Palmeiras', price: 0, style: 1, free: 1, pobre: 1, key: 'casa5', d: 'A casa dos irmãos. No fim da rua sem saída, com quadra e garagem.' },
  ];
  const OK = 'solmar_casas'; let owned = {}; try { owned = JSON.parse(localStorage.getItem(OK) || '{}'); } catch (e) {} const saveH = () => { try { localStorage.setItem(OK, JSON.stringify(owned)); } catch (e) {} };
  if (!owned.palmeiras) { owned.palmeiras = { t: 1 }; if (!owned.main) owned.main = 'palmeiras'; saveH(); }
  function house(h, at) {
    const K = kit('casa_' + h.id, at[0], at[1], at[2], 20, 19, 190), { D, P } = K, st = h.style, pb = h.pobre, U0 = -9, U1 = 3, V0 = 5, V1 = 16, W1 = ['#d8cfb8', '#e9e2d0', '#e4e8ea', '#f4f1ea'][st], O1 = pb ? '#8a8781' : ['#8fb5a8', '#f0c9a0', '#4a5058', '#ffffff'][st], ac = ['#7a5a3a', '#2f6f9f', '#111418', '#b08d3f'][st];
    { const q = P((U0 + U1) / 2, (V0 + V1) / 2); DS.pad(q[0], q[1], U1 - U0 + 0.4, V1 - V0 + 0.4, K.ry, F0 + K.Y); K.out((U0 + U1) / 2, (V0 + V1) / 2, U1 - U0 + 0.4, V1 - V0 + 0.4, -3, 3 + F0 - 0.04, pb ? '#7f7667' : '#a39f95'); } K.out((U0 + U1) / 2, V0 - 0.9, 3, 1.8, 0, F0, pb ? '#85594a' : '#b5afa2'); { const q = P((U0 + U1) / 2, V0 - 0.9); DS.pad(q[0], q[1], 3, 1.8, K.ry, F0 + K.Y); } K.out(-3, 2.2, 1.6, 4.4, 0, 0.06, pb ? '#8f887a' : '#c2bcae'); K.out(6.6, 8, 4.6, 16, 0, 0.06, pb ? '#8d877b' : '#b5afa2'); if (!pb) K.out(0, 9.5, 20, 19, 0, 0.03, st === 0 ? '#8a7a4a' : '#5f9a3f');
    if (st > 1) for (const u of [-6.6, 0.6]) { K.out(u, V0 - 0.2, 2.1, 0.1, F0 + 0.85, 0.08, '#ffffff'); K.out(u, V0 - 0.2, 2.1, 0.1, F0 + 2.32, 0.08, '#ffffff'); }
    { for (const u of [-5.4, -0.6]) K.out(u, V0 - 1.9, pb ? 0.12 : 0.16, pb ? 0.12 : 0.16, 0, F0 + 2.75, pb ? '#75644c' : '#f4f0e6'); K.out(-3, V0 - 1.05, 5.4, 2.1, F0 + 2.75, pb ? 0.07 : 0.14, pb ? '#85837b' : st < 2 ? '#8a4a34' : '#33383e'); K.out(-3, V0 - 0.95, 5, 1.95, 0, F0 - 0.02, pb ? '#8c5a47' : '#b5795a'); if (!pb) for (const u of [-4.7, -1.3]) { K.out(u, V0 - 1.88, 1.3, 0.06, F0 + 0.75, 0.06, '#f4f0e6'); for (let q = -2; q <= 2; q++) K.out(u + q * 0.28, V0 - 1.88, 0.05, 0.05, 0, F0 + 0.75, '#f4f0e6'); } } // porch
    if (st < 2) { const q = P((U0 + U1) / 2, (V0 + V1) / 2); D.roofs.push({ x: q[0], y: F0 + H + 0.1, z: q[1], w: V1 - V0 + 1, h: 2.2, d: U1 - U0 + 1, ry: K.ry + Math.PI / 2, col: pb ? '#7d5342' : st ? '#a8472a' : '#5d534b' }); } else { K.out((U0 + U1) / 2, (V0 + V1) / 2, U1 - U0 + 0.8, V1 - V0 + 0.8, F0 + H + 0.12, 0.45, st === 3 ? '#efeae0' : '#33383e'); const q = P(-4.6, 11); DS.bld(D, q[0], F0 + H + 0.5, q[1], 7.6, 8, 3.4, K.ry, O1, 1, 0.3, { par: 0.6, noCol: true }); }
    G.Int.casa(h, K, st); // rooms, furniture, doors: interiores.js
    // garage slab + for-sale sign
    if (st) { K.out(6.6, 12, 5, 7, 2.75, pb ? 0.05 : 0.18, O1); if (pb) for (const v of [8.7, 12, 15.3]) K.out(6.6, v, 4.8, 0.08, 2.63, 0.12, '#6b5a42'); for (const [a, b] of [[4.3, 8.7], [8.9, 8.7], [4.3, 15.3], [8.9, 15.3]]) { K.out(a, b, pb ? 0.13 : 0.2, pb ? 0.13 : 0.2, 0, 2.75, pb ? '#75644c' : '#e4e0d6'); K.col(a, b, 0.25, 0.25, 2.8); } }
    { const [X, Z] = P(1.4, 1.2); h.sale = DS.district('placa_' + h.id, { x0: X - 5, x1: X + 5, z0: Z - 5, z1: Z + 5, hide: owned[h.id] ? 0 : 260 }); DS.box(h.sale.vc, 0.09, 2, 0.09, X, 0, Z, K.ry, '#eee'); DS.sign(h.sale, 'VENDE-SE', { bg: '#c8102e', fg: '#ffffff', bd: '#ffffff', sub: 'APP IMÓVEIS' }, X, 1.9, Z, K.ry, 1.7, 0.45); }
    h.door = { hide: 0 }; h.col = G.addCol(1e6, 1e6 + 1, 1e6, 1e6 + 1, 0, false); h.doorN = P(-3, V0 + 0.05); h.at = K.at; h.K = K; h.x = P(-3, 2.4)[0]; h.z = P(-3, 2.4)[1]; h.gar = P(6.6, 9); h.gh = K.ry;
    K.after = () => K.done(); LATE.push(K); PL.houses.push(h); const icon = ['#7dff9a', '⌂', h.x, h.z];
    morada(h, icon);
  }
  const morada = (h, icon) => {
    PL.spots.push({ x: h.bed[0], z: h.bed[1], r: h.portas ? 0.95 : 1.7, label: 'DORMIR E SALVAR', on: () => owned[h.id], act: () => sleep(h), icon, name: h.name });
    PL.spots.push({ x: h.x, z: h.z, r: 1.8, label: 'VER IMÓVEL', on: () => !owned[h.id], act: () => { G.toast(h.name + ' · $' + h.price.toLocaleString('pt-BR') + ' · compre no app Imóveis', 3); }, name: h.name });
  };
  PL.addHouse = (h) => { h.sale = h.door = { hide: 0 }; h.col = G.addCol(1e6, 1e6 + 1, 1e6, 1e6 + 1, 0, false); h.doorN = h.in; h.gar = [h.x + 4, h.z]; h.gh = 0; PL.houses.push(h); morada(h, ['#7dff9a', '⌂', h.x, h.z]); };
  function sleep(h) { const f = document.getElementById('fade'); f.style.opacity = 1; G.paused = false; setTimeout(() => { if (G.setHour) G.setHour(((G.hour || 12) + 8) % 24); if (G.Health) G.Health.heal(100); if (G.clearWanted) G.clearWanted(); G.saveGame && G.saveGame(); f.style.opacity = 0; G.toast('Dormiu 8 horas em ' + h.name + '. Jogo salvo!', 2.6); }, 900); }
  function buy(h) { if (owned[h.id]) return; if ((G.money || 0) < h.price) { G.toast('Falta grana: custa $' + h.price.toLocaleString('pt-BR'), 2); return; } G.addMoney(-h.price); owned[h.id] = { t: Date.now() }; if (Object.keys(owned).length === 1) owned.main = h.id; saveH(); h.col.h = -9; h.sale.hide = h.door.hide = 0; for (const d of h.portas || []) if (d.rua) d.trancada = false; G.toast('A casa é sua! ' + h.name, 3); G.sfx.play('stunt'); if (G.onHouseBought) G.onHouseBought(h.id); }
  G.Homes = { list: HOUSES, owned: () => Object.keys(owned).filter((k) => k !== 'main'), buy, isMain: (id) => owned.main === id, setMain: (id) => { owned.main = id; saveH(); }, main: () => HOUSES.find((h) => h.id === owned.main) };

  DS.builders.splice(1, 0, { name: 'lugares', label: 'Montando as lojas por dentro…', fn() {
    HOUSES.forEach((h, i) => { const at = findLot(h.key || 'casa' + i); if (at) house(h, at); });
    STORES.forEach(([n, near, name, a, b], i) => { const at = findLot('loja' + i); if (at) store(i, at, name, a, b); });
    SHOPS.forEach(([n, near, name], i) => { const at = findLot('oficina' + i); if (at) shop(i, at, name); }); { const at = findLot('oficina3'); if (at) shop(3, at, 'OFICINA DO LESTE'); }
  } });

  // ---------------------------------------------------------------- workshop menu + phone app
  const css = document.createElement('style'); css.textContent = '#ofM{position:fixed;inset:0;z-index:42;display:none;place-items:center;background:rgba(0,0,0,.5)}#ofM.on{display:grid}#ofM .bx{background:#14181f;border-radius:16px;padding:14px 16px;width:min(560px,92vw);max-height:88vh;overflow:auto;color:#fff;font-family:Barlow Condensed,sans-serif;touch-action:pan-y}#ofM h3{font:24px Anton,sans-serif;color:#ffd27a;margin:0 0 8px}#ofM .g{display:grid;grid-template-columns:1fr 1fr;gap:8px}#ofM button{background:rgba(255,255,255,.1);border:0;border-radius:11px;color:#fff;font:600 17px Barlow Condensed,sans-serif;min-height:48px;padding:6px 12px;text-align:left}#ofM button b{float:right;color:#7dff9a}#ofM .c{display:flex;gap:7px;margin:10px 0;flex-wrap:wrap}#ofM .c button{width:42px;min-height:42px;border-radius:50%;padding:0;border:2px solid rgba(255,255,255,.4)}#ofM .x{width:100%;text-align:center;margin-top:10px;background:#ffd27a;color:#2a1300}'; document.head.appendChild(css);
  let of = null;
  function openShop(name) {
    if (G.Garagem) return G.Garagem.abre(name); // garagem.js sells the parts; the short menu below is only a fallback
    const v = G.Player.vehicle; if (!v) return G.toast('Traga um carro pra dentro da oficina', 1.8); if (Math.abs(v.vf || 0) > 2) return G.toast('Pare o carro primeiro', 1.4);
    if (!of) { of = document.createElement('div'); of.id = 'ofM'; document.body.appendChild(of); of.addEventListener('pointerdown', (e) => e.stopPropagation()); }
    const pay = (n, f) => { if ((G.money || 0) < n) return G.toast('Sem grana ($' + n + ')', 1.4); G.addMoney(-n); f(); G.sfx.play('door'); draw(); }, tun = v.tuned || 0;
    const draw = () => { const wanted = G.wantedLevel ? G.wantedLevel() : 0, t = v.tuned || 0; of.innerHTML = `<div class="bx"><h3>${name}</h3><div class="g"><button data-a="rep">Consertar tudo<b>$150</b></button><button data-a="tun" ${t >= 3 ? 'disabled style="opacity:.5"' : ''}>Turbinar motor (nível ${t}/3)<b>${t >= 3 ? 'MÁX' : '$' + 600 * (t + 1)}</b></button><button data-a="nit">Encher nitro<b>$80</b></button><button data-a="pla" ${wanted ? '' : 'disabled style="opacity:.5"'}>Trocar placa (some a polícia)<b>$${400 * Math.max(1, wanted)}</b></button></div><div class="c">${['#c8102e', '#f2c200', '#0b57d0', '#1f7a3a', '#f4f4f4', '#141414', '#e0561f', '#7b1fa2', '#19b5c9', '#ff5a8a'].map((c) => `<button data-c="${c}" style="background:${c}" aria-label="Pintar"></button>`).join('')}</div><div style="opacity:.75">Pintura: $120 · toque na cor</div><button data-a="out" style="width:100%;text-align:center;margin-top:10px">DESCER DO CARRO</button><button class="x">FECHAR</button></div>`; };
    void tun; draw(); of.classList.add('on');
    of.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.classList.contains('x')) return of.classList.remove('on'); if (b.dataset.c) return pay(120, () => { if (v.kind === 'car') G.Veh.recolor(v, b.dataset.c); G.toast('Pintura nova!', 1.4); }); const a = b.dataset.a; if (a === 'out') { of.classList.remove('on'); let n = 0; const go = () => { if (!G.Player.vehicle || G.Player.vehicle !== v || n++ > 6) return; PL.skip = true; G.inp.act = 1; setTimeout(go, 700); }; go(); } else if (a === 'rep') pay(150, () => { G.Veh.repair && G.Veh.repair(v); G.toast('Carro zerado', 1.4); }); else if (a === 'tun' && (v.tuned || 0) < 3) pay(600 * ((v.tuned || 0) + 1), () => { v.tuned = (v.tuned || 0) + 1; if (v.acc0 === undefined) v.acc0 = v.acc || 1; v.acc = v.acc0 * (1 + v.tuned * 0.14); G.toast('Motor turbinado: nível ' + v.tuned, 1.6); }); else if (a === 'nit') pay(80, () => { v.nitro = 1; G.toast('Nitro cheio', 1.2); }); else if (a === 'pla' && G.wantedLevel && G.wantedLevel()) pay(400 * G.wantedLevel(), () => { G.clearWanted(); G.toast('Placa trocada. Você sumiu do radar!', 2); }); };
  }
  PL.homesPage = (page, money) => { // phone app "Imóveis"
    const s = page(`<h3>Imóveis</h3><p>Compre uma casa pra dormir, salvar o jogo e recuperar a vida. Algumas missões começam nelas.</p>` + PL.houses.map((h, i) => `<div style="background:rgba(127,127,127,.16);border-radius:12px;padding:9px 11px;margin:8px 0"><b>${h.name}</b><p style="margin:3px 0">${h.d}</p><div class="row"><span>${owned[h.id] ? (owned.main === h.id ? 'Sua casa principal' : 'Sua') : '$' + h.price.toLocaleString('pt-BR')}</span>${owned[h.id] ? '' : `<button class="btn" style="width:auto;margin:0;padding:6px 14px" data-b="${i}">Comprar</button>`}</div><button class="btn alt" data-g="${i}">Marcar no GPS</button></div>`).join('') + `<p>Carteira: ${money()}</p>`);
    s.querySelectorAll('[data-b]').forEach((b) => b.addEventListener('click', () => { buy(PL.houses[+b.dataset.b]); PL.homesPage(page, money); })); s.querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', () => { const h = PL.houses[+b.dataset.g]; if (G.GPS) G.GPS.set(h.x, h.z); G.toast('Rota marcada: ' + h.name, 1.8); }));
  };

  // ---------------------------------------------------------------- prompts
  let cur = null, prev = null;
  G.register({
    name: 'lugares', label: 'Acendendo as luzes das lojas…',
    init() {
      for (const K of LATE) K.after(); LATE.length = 0;
      G.mapHooks && G.mapHooks.push((g, X, Z) => { for (const s of PL.spots) { if (!s.icon) continue; const [c, t, x, z] = s.icon; g.fillStyle = '#111'; g.beginPath(); g.arc(X(x), Z(z), 9, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(X(x), Z(z), 7.5, 0, 7); g.fill(); g.fillStyle = '#111'; g.font = 'bold 11px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, X(x), Z(z) + 0.5); } });
      prev = G.onAct; G.onAct = (...a) => { if (PL.skip) PL.skip = false; else if (cur && !document.querySelector('#ofM.on')) { cur.act(); return true; } return prev ? prev(...a) : false; };
      const m = G.Homes.main(); if (m && G.spawnHome) G.spawnHome(m.x, m.z);
    },
    update(dt) {
      const P = G.Player; if (!P) return; const o = P.vehicle || P; cur = null; let bd = 1e9;
      for (const s of PL.spots) { const dx = s.x - o.x, dz = s.z - o.z; if (dx * dx + dz * dz > s.r * s.r || (s.car ? !P.vehicle : P.vehicle) || (s.on && !s.on()) || Math.abs((o.y || 0) - (s.y != null ? s.y : (s.y0 = s.y0 == null ? G.ground(s.x, s.z) : s.y0))) > 1.6) continue; const d = (s.d != null ? s.d : Math.sqrt(dx * dx + dz * dz)) - (s.pri || 0); if (d < bd) { bd = d; cur = s; } }
      if (cur) G.actLabel = cur.label; // the closest thing wins
      robbery(dt);
    },
  });
})();

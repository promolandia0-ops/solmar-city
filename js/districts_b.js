// ============================================================================
// SOLMAR CITY — districts_b.js (owner: Agente Mapa)
// Builders: Vila Operária, Morro do Pavão (favela on the hillside), Jardim
// Esmeralda (villas with pools), Boa Vista (small town on the highway),
// Fazendas do Vale (farms, silos, crop fields, pastures), roadside gas stations
// and countryside picnic spots.
// ============================================================================
(function () {
  const G = window.G, T = G.T, DS = G.Dist;
  const R = () => DS.R(), pick = (a) => DS.pick(a), rr = (a, b) => DS.rr(a, b);
  const ter = (x, z) => G.terrain(x, z);
  const PAINT = ['#e8d36a', '#7fb3d5', '#e59866', '#f5b7b1', '#82e0aa', '#f4f4f0', '#f0b27a', '#bb8fce', '#73c6b6', '#f7dc6f', '#e6b0aa', '#aed6f1', '#d9774a', '#c0504d', '#5d9bd1', '#f2f2e8', '#9fd18b', '#ffd166'];
  const WARM = ['#f2e2c4', '#efd9a8', '#e8c07a', '#f4f0e6', '#cfe3e0', '#f3c9b8', '#d7c2d8', '#b9d4c4', '#f6e7cf', '#e6a57e', '#9cc5e0', '#f4d58d'];
  const TERRA = ['#b5532d', '#a8472a', '#c0643a', '#9e4b2c'];

  // axis-aligned street grid: X[], Z[] lines, present blocks [[i,j]]
  function gridStreets(d, X, Z, RW, blocks, o = {}) {
    const segs = new Set(), xs = new Set();
    for (const [i, j] of blocks) {
      const sides = [[X[i], Z[j], X[i + 1], Z[j], 'h' + i + ',' + j], [X[i], Z[j + 1], X[i + 1], Z[j + 1], 'h' + i + ',' + (j + 1)], [X[i], Z[j], X[i], Z[j + 1], 'v' + i + ',' + j], [X[i + 1], Z[j], X[i + 1], Z[j + 1], 'v' + (i + 1) + ',' + j]];
      for (const [ax, az, bx, bz, key] of sides) { if (segs.has(key)) continue; segs.add(key); const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L; DS.street(d, ax + ux * RW / 2, az + uz * RW / 2, bx - ux * RW / 2, bz - uz * RW / 2, RW, o); }
      for (const [x, z] of [[X[i], Z[j]], [X[i + 1], Z[j]], [X[i], Z[j + 1]], [X[i + 1], Z[j + 1]]]) { const k = x + ',' + z; if (xs.has(k)) continue; xs.add(k); DS.street(d, x, z - RW / 2, x, z + RW / 2, RW, { ...o, cross: true, step: 16 }); }
    }
  }
  DS.gridStreets = gridStreets;
  // row houses around the inside of a block (b: {cx,cz,w,d}); returns facade list
  function rowHouses(d, b, top, o) {
    const faces = [], SW = o.sw;
    for (const [sx, sz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const along = sx ? b.d : b.w, inset = sx ? SW + o.dep[1] + 0.5 : SW; let t = -along / 2 + inset;
      while (t < along / 2 - inset - 3) {
        const lw = Math.min(along / 2 - inset - t, rr(o.wid[0], o.wid[1])), ld = rr(o.dep[0], o.dep[1]);
        const cx = sx ? b.cx + sx * (b.w / 2 - ld / 2 - SW) : b.cx + t + lw / 2, cz = sx ? b.cz + t + lw / 2 : b.cz + sz * (b.d / 2 - ld / 2 - SW);
        const fl = o.floors(), fh = o.style === 3 ? 2.9 : 3.1, h = fl * fh + 0.3, brick = R() < o.brick;
        const bw = sx ? ld : lw - 0.12, bd = sx ? lw - 0.12 : ld;
        DS.bld(d, cx, top, cz, bw, bd, h, 0, brick ? '#ffffff' : pick(o.pal), o.style, o.style === 3 ? (brick ? R() * 0.55 : 0.56 + R() * 0.44) : R(), { par: R() < 0.6 ? 0.55 : false });
        if (R() < o.tank) d.tanks.push({ x: cx + (R() - 0.5) * bw * 0.5, y: top + h, z: cz + (R() - 0.5) * bd * 0.5, s: 0.9, col: R() < 0.8 ? '#2f6fb0' : '#8d8d86' });
        if (fl < 3 && R() < 0.22) { const w2 = bw * rr(0.45, 0.7), d2 = bd * rr(0.45, 0.7); DS.bld(d, cx + (R() - 0.5) * (bw - w2), top + h, cz + (R() - 0.5) * (bd - d2), w2, d2, 2.9, 0, brick || R() < 0.5 ? '#ffffff' : pick(o.pal), 3, R() * 0.55, { noCol: true }); }
        else if (o.roofs && R() < o.roofs) d.roofs.push({ x: cx, y: top + h, z: cz, w: bw, h: 1.2, d: bd, ry: 0, col: R() < 0.5 ? '#9c9c94' : pick(TERRA) });
        faces.push({ x: sx ? b.cx + sx * (b.w / 2 - SW) : cx, z: sx ? cz : b.cz + sz * (b.d / 2 - SW), ry: Math.atan2(sx, sz), top, lw, h });
        t += lw;
      }
    }
    return faces;
  }
  function placeShops(d, faces, want, minD) {
    const used = [], go = (f) => { const [type, name] = want.shift(); DS.shop(d, type, name, f.x, f.z, f.top, f.ry, { w: Math.min(6.4, f.lw - 0.4), groundY: f.gy }); used.push(f); };
    for (const f of faces.slice().sort(() => R() - 0.5)) { if (!want.length) break; if (f.lw < 5.5 || used.some((u) => Math.hypot(u.x - f.x, u.z - f.z) < minD)) continue; go(f); }
    for (const f of faces) { if (!want.length) break; if (!used.includes(f) && f.lw >= 4.5) go(f); }
    return used;
  }

  // ======================================================================= VILA OPERÁRIA
  DS.builders.push({ name: 'vilaoperaria', off: true, label: 'Levantando a Vila Operária…', fn() {
    const d = DS.district('vilaoperaria'), X = [-2470, -2400, -2330, -2260, -2190], Z = [-1010, -940, -870, -800, -730], RW = 8;
    const blocks = [];
    for (let i = 0; i < X.length - 1; i++) for (let j = 0; j < Z.length - 1; j++) {
      const cx = (X[i] + X[i + 1]) / 2, cz = (Z[j] + Z[j + 1]) / 2; let bad = false;
      for (const [x, z] of [[X[i], Z[j]], [X[i + 1], Z[j]], [X[i], Z[j + 1]], [X[i + 1], Z[j + 1]], [cx, cz]]) if (DS.nearRoad(x, z, 9)) bad = true;
      const [lo, hi] = DS.footH(cx, cz, 60, 60); if (hi - lo > 4) bad = true;
      if (!bad) blocks.push([i, j]);
    }
    gridStreets(d, X, Z, RW, blocks, {});
    const faces = []; let campo = false, k = 0;
    for (const [i, j] of blocks) {
      const b = { cx: (X[i] + X[i + 1]) / 2, cz: (Z[j] + Z[j + 1]) / 2, w: 70 - RW, d: 70 - RW }, y = ter(b.cx, b.cz), top = y + 0.2;
      DS.box(d.walk, b.w, 0.3, b.d, b.cx, y - 0.1, b.cz, 0, '#fff'); DS.pad(b.cx, b.cz, b.w, b.d, 0, top); DS.occMark(b.cx, b.cz, b.w + 4, b.d + 4);
      DS.lamp(d, b.cx, b.cz + b.d / 2 - 1, 0, top); DS.lamp(d, b.cx, b.cz - b.d / 2 + 1, Math.PI, top);
      k++;
      if (!campo && k >= 3) { // campinho de terra
        campo = true; DS.box(d.vc, b.w - 4, 0.12, b.d - 14, b.cx, top - 0.05, b.cz, 0, '#8a6a45');
        for (const s of [-1, 1]) { const gx = b.cx + s * (b.w / 2 - 4); for (const dz of [-2.5, 2.5]) DS.cyl(d.vc, 0.06, 0.06, 2, 6, gx, top, b.cz + dz, '#eee'); DS.beam(d.vc, gx, top + 2, b.cz - 2.5, gx, top + 2, b.cz + 2.5, 0.12, '#eee', true); }
        DS.life.push({ type: 'gang', x: b.cx + b.w / 2 - 2, z: b.cz + b.d / 2 - 2, n: 4 });
        DS.picnic(d, b.cx - 20, b.cz + b.d / 2 - 4, top + 0.05, Math.PI);
        continue;
      }
      faces.push(...rowHouses(d, b, top, { sw: 2.4, wid: [5, 8], dep: [9, 12], floors: () => (R() < 0.55 ? 1 : R() < 0.8 ? 2 : 3), style: 3, brick: 0.38, pal: PAINT, tank: 0.75, roofs: 0.15 }));
      if (R() < 0.5) DS.tree(0, b.cx + rr(-10, 10), b.cz + rr(-10, 10), 0.9, null, top);
    }
    placeShops(d, faces, [['bar', 'BAR DA DONA CIDA'], ['conv', 'MERCEARIA SÃO JOSÉ'], ['gun', 'ARMAS DA VILA'], ['oficina', 'BORRACHARIA DO TIÃO'], ['bar', 'BOTECO DO PELÉ'], ['lanche', 'PASTELARIA DA VILA']], 60);
    const f = faces[(faces.length / 2) | 0]; if (f) DS.sign(d, 'IGREJA EVANGÉLICA', { bg: '#f4f4f0', fg: '#1d4e9e', bd: '#1d4e9e', sub: 'CULTO TODA NOITE • 19H' }, f.x + Math.sin(f.ry) * 0.3, f.top + 4.4, f.z + Math.cos(f.ry) * 0.3, f.ry, 5, 1.25);
    for (const [i, j] of blocks.filter((_, n) => n % 4 === 1).slice(0, 3)) DS.life.push({ type: 'gang', x: X[i] + RW / 2 + 1.2, z: Z[j] + RW / 2 + 1.2, n: 3 + ((R() * 3) | 0) });
  } });

  // ======================================================================= MORRO DO PAVÃO (favela)
  DS.builders.push({ name: 'favela', off: true, label: 'Subindo o Morro do Pavão…', fn() {
    const d = DS.district('favela', { far: true, farD: 3200 }), zn = d.zn;
    const houses = [], t0 = performance.now();
    const edge = (x, z) => Math.min(x - zn.x0, zn.x1 - x, z - zn.z0, zn.z1 - z) - 25 * G.noise(x * 0.02 + 4, z * 0.02 + 1);
    for (let a = 0; a < 9000 && performance.now() - t0 < 1200; a++) {
      const x = rr(zn.x0, zn.x1), z = rr(zn.z0, zn.z1); if (edge(x, z) < 4) continue;
      const w = rr(4.2, 7.5), dd = rr(4.8, 8.5);
      const gx = ter(x + 3, z) - ter(x - 3, z), gz = ter(x, z + 3) - ter(x, z - 3);
      const ry = Math.round(Math.atan2(gx, gz) / (Math.PI / 2)) * (Math.PI / 2) + (R() - 0.5) * 0.18;
      if (DS.nearRoad(x, z, 3 + Math.max(w, dd) / 2)) continue;
      if (!DS.occFree(x, z, w, dd, ry, 0.8)) continue;
      const [lo, hi] = DS.footH(x, z, w, dd, ry); if (hi - lo > 6) continue;
      DS.occMark(x, z, w, dd, ry);
      const fl = R() < 0.3 ? 1 : R() < 0.75 ? 2 : 3, brick = R() < 0.5, base = lo - 0.6, h = hi - base + fl * 2.9;
      DS.bld(d, x, base, z, w, dd, h, ry, brick ? '#ffffff' : pick(PAINT), 3, brick ? R() * 0.55 : 0.56 + R() * 0.44, { par: R() < 0.35 ? 0.5 : false });
      const top = base + h;
      if (R() < 0.72) d.tanks.push({ x: x + (R() - 0.5) * w * 0.4, y: top, z: z + (R() - 0.5) * dd * 0.4, s: 0.85, col: R() < 0.85 ? '#2f6fb0' : '#8d8d86' });
      if (fl < 3 && R() < 0.28) { const w2 = w * rr(0.5, 0.8), d2 = dd * rr(0.5, 0.8); DS.bld(d, x + (R() - 0.5) * (w - w2), top, z + (R() - 0.5) * (dd - d2), w2, d2, 2.8, ry, R() < 0.6 ? '#ffffff' : pick(PAINT), 3, R() * 0.55, { noCol: true }); }
      else if (R() < 0.22) d.roofs.push({ x, y: top, z, w, h: 0.7, d: dd, ry, col: '#9c9c94' });
      houses.push({ x, z, w, dd, ry, top, lo, base });
    }
    const road = G.World.roads.find((r) => r.name === 'Subida do Morro'), poles = [];
    if (road) for (let i = 2; i < road.P.length; i += 3) { const [px, pz] = road.P[i], [qx, qz] = road.P[Math.min(road.P.length - 1, i + 1)], l = Math.hypot(qx - px, qz - pz) || 1, x = px + (-(qz - pz) / l) * 5.5, z = pz + ((qx - px) / l) * 5.5, y = ter(x, z); DS.cyl(d.vc, 0.13, 0.17, 9, 6, x, y, z, '#6b5a48'); DS.box(d.vc, 1.6, 0.12, 0.12, x, y + 8.4, z, Math.atan2(qx - px, qz - pz) + Math.PI / 2, '#555'); poles.push([x, y + 8.3, z]); G.addCol(x - 0.2, x + 0.2, z - 0.2, z + 0.2, y + 9, false); }
    for (let i = 1; i < poles.length; i++) for (let k = 0; k < 3; k++) { const [ax, ay, az] = poles[i - 1], [bx, by, bz] = poles[i], s = (k - 1) * 0.5, my = Math.min(ay, by) - 0.8 - k * 0.2; DS.beam(d.vc, ax + s, ay - k * 0.15, az, (ax + bx) / 2 + s, my, (az + bz) / 2, 0.035, '#151515'); DS.beam(d.vc, (ax + bx) / 2 + s, my, (az + bz) / 2, bx + s, by - k * 0.15, bz, 0.035, '#151515'); }
    for (const p of poles) { const near = houses.filter((h) => Math.hypot(h.x - p[0], h.z - p[2]) < 18).slice(0, 2); for (const h of near) DS.beam(d.vc, p[0], p[1], p[2], h.x, h.top - 0.3, h.z, 0.03, '#151515'); }
    if (road && houses.length) {
      const faceTo = (hb, mx, mz) => { let best = null, bd = 1e9; for (const [u, v, ang] of [[0, 1, 0], [0, -1, Math.PI], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2]]) { const c = Math.cos(hb.ry), s = Math.sin(hb.ry), fx = hb.x + (u * hb.w / 2) * c + (v * hb.dd / 2) * s, fz = hb.z - (u * hb.w / 2) * s + (v * hb.dd / 2) * c, dd2 = Math.hypot(fx - mx, fz - mz); if (dd2 < bd) { bd = dd2; best = [fx, fz, hb.ry + ang, (u ? hb.dd : hb.w)]; } } return best; };
      const byDist = (m) => houses.slice().sort((a, b) => Math.hypot(a.x - m[0], a.z - m[1]) - Math.hypot(b.x - m[0], b.z - m[1]));
      for (const [frac, type, name] of [[0.6, 'bar', 'BAR DO MORRO'], [0.35, 'lanche', 'LANCHONETE DO PAVÃO'], [0.8, 'conv', 'MERCADINHO DO MORRO']]) {
        const m = road.P[Math.floor(road.P.length * frac)], hb = byDist(m)[0]; if (!hb) continue; const f = faceTo(hb, m[0], m[1]);
        const gy = ter(f[0] + Math.sin(f[2]) * 2, f[1] + Math.cos(f[2]) * 2); DS.shop(d, type, name, f[0], f[1], Math.max(gy, hb.lo), f[2], { w: Math.min(6, f[3] - 0.6), tables: 3, groundY: gy });
      }
      for (let i = 0; i < 4; i++) { const p = road.P[Math.floor(road.P.length * (0.25 + i * 0.2))]; if (p) DS.life.push({ type: 'gang', x: p[0] + 7, z: p[1] + 3, n: 3 + (i % 3) }); }
    }
    G.World.zone.favela.houses = houses.length;
  } });

  // ======================================================================= JARDIM ESMERALDA (villas)
  DS.builders.push({ name: 'jardim', label: 'Enchendo as piscinas do Jardim Esmeralda…', fn() {
    const d = DS.district('jardim'), L = 46;
    DS.street(d, -1250, 940, -965, 940, 9, { step: 8 }); DS.street(d, -1110, 812, -1110, 1072, 9, { step: 8 });
    for (const lx of [-1215, -1163, -1057, -1005]) for (const lz of [868, 914, 966, 1014]) {
      const cx = lx, cz = lz; let bad = false;
      for (const [x, z] of [[cx - L / 2, cz - L / 2], [cx + L / 2, cz - L / 2], [cx - L / 2, cz + L / 2], [cx + L / 2, cz + L / 2], [cx, cz]]) if (DS.nearRoad(x, z, 3)) bad = true;
      if (bad || !DS.occFree(cx, cz, L - 6, L - 8)) continue;
      const W = L - 6, D = L - 8, [lo, hi] = DS.footH(cx, cz, W, D), top = hi + 0.3;
      DS.box6(d.vc, W, top - lo + 1.5, D, cx, lo - 1.5, cz, 0, ['#b8ad96', '#b8ad96', '#5d8a3a', '#b8ad96', '#b8ad96', '#b8ad96']);
      DS.pad(cx, cz, W, D, 0, top); DS.occMark(cx, cz, W, D);
      if (top - lo > 1.3) G.addCol(cx - W / 2, cx + W / 2, cz - D / 2, cz + D / 2, top - 1.2, true, lo - 3);
      const toStreetZ = Math.abs(cz - 940) < Math.abs(cx + 1110) ? Math.sign(940 - cz) : 0, toStreetX = toStreetZ ? 0 : Math.sign(-1110 - cx);
      const wallC = pick(['#f2efe6', '#e7e1d3', '#d9d4c8']);
      for (const [sx, sz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const len = sx ? D : W, gate = sx === toStreetX && sz === toStreetZ;
        const segs = gate ? [[-len / 2, -4], [4, len / 2]] : [[-len / 2, len / 2]];
        for (const [a, b] of segs) { const m = (a + b) / 2, l = b - a, x = sx ? cx + sx * (W / 2 - 0.2) : cx + m, z = sx ? cz + m : cz + sz * (D / 2 - 0.2); DS.box(d.vc, sx ? 0.3 : l, 2.1, sx ? l : 0.3, x, top, z, 0, wallC); G.addCol(x - (sx ? 0.2 : l / 2), x + (sx ? 0.2 : l / 2), z - (sx ? l / 2 : 0.2), z + (sx ? l / 2 : 0.2), top + 2.1, true, top - 4); }
      }
      const hw = rr(16, 21), hd = rr(10, 13), hx = cx - toStreetX * 4 + rr(-2, 2), hz = cz - toStreetZ * 4 + rr(-2, 2);
      DS.bld(d, hx, top, hz, hw, hd, 3.6, 0, '#dfe6e8', 1, R(), { par: 0.4 });
      DS.bld(d, hx + rr(-3, 3), top + 3.6, hz + rr(-2, 2), hw * rr(0.7, 0.95), hd * rr(0.85, 1.1), 3.5, 0, pick(['#f6f4ee', '#efe9dc', '#e9e4da', '#d2b48c']), 6, R(), { par: 0.6, noCol: true });
      if (R() < 0.5) DS.box(d.vc, 4, 6.8, 0.6, hx + hw / 2 - 2, top, hz + hd / 2 + 0.2, 0, '#8b6b4a');
      const px = cx + toStreetX * 9 + (toStreetX ? 0 : rr(-6, 6)), pz = cz + toStreetZ * 11 + (toStreetZ ? 0 : rr(-5, 5));
      DS.box(d.vc, 12, 0.08, 6.2, px, top, pz, 0, '#f4f4f0'); DS.box(d.water, 10.6, 0.1, 4.8, px, top + 0.02, pz, 0, '#ffffff');
      DS.box(d.vc, 6, 0.1, 3, px + 9, top, pz, 0, '#8b6b4a'); for (let k = 0; k < 2; k++) DS.box(d.vc, 0.7, 0.35, 1.9, px + 7.5 + k * 1.6, top + 0.1, pz, 0, '#ffffff');
      for (let k = 0; k < 3; k++) DS.tree(1, cx + rr(-W / 2 + 3, W / 2 - 3), cz + (toStreetZ ? toStreetZ * (D / 2 - 3) : rr(-D / 2 + 3, D / 2 - 3)), 0.8 + R() * 0.3, null, top);
      DS.tree(0, cx - toStreetX * (W / 2 - 4) + rr(-3, 3), cz - toStreetZ * (D / 2 - 4) + rr(-3, 3), 0.8, '#7fa86a', top);
      if (R() < 0.35) DS.picnic(d, px - 7, pz + (R() < 0.5 ? 6 : -6), top + 0.05, R() * 6);
    }
    for (let x = -1240; x < -970; x += 32) for (const z of [934, 946]) DS.lamp(d, x, z, z < 940 ? 0 : Math.PI);
  } });

  // ======================================================================= BOA VISTA
  DS.builders.push({ name: 'boavista', off: true, label: 'Tocando o sino da igreja de Boa Vista…', fn() {
    const d = DS.district('boavista'), zn = d.zn, road = G.World.roads.find((r) => r.name === 'Rodovia Sul');
    if (!road) return;
    const P = road.P, idx = []; for (let i = 0; i < P.length; i++) if (P[i][0] > zn.x0 - 20 && P[i][0] < zn.x1 + 20) idx.push(i);
    const at = (i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return { x: P[i][0], z: P[i][1], tx: dx / l, tz: dz / l, nx: -dz / l, nz: dx / l, h: road.g[i] }; };
    const M = at(idx[(idx.length / 2) | 0]), RYr = Math.atan2(M.tx, M.tz);
    { // praça + coreto + church
      const pc = { x: M.x + M.nx * 34, z: M.z + M.nz * 34 }, py = ter(pc.x, pc.z), ry = RYr;
      DS.box(d.walk, 44, 0.3, 36, pc.x, py - 0.1, pc.z, ry, '#fff'); DS.pad(pc.x, pc.z, 44, 36, ry, py + 0.2); DS.occMark(pc.x, pc.z, 46, 38, ry);
      for (const [u, v] of [[-14, -10], [14, -10], [-14, 10], [14, 10], [-6, 12], [6, -12]]) { const x = pc.x + u * Math.cos(ry) + v * Math.sin(ry), z = pc.z - u * Math.sin(ry) + v * Math.cos(ry); DS.tree(0, x, z, 1.05, '#6f9a50', py + 0.2); DS.box(d.vc, 1.8, 0.45, 0.5, x + 2, py + 0.2, z, ry, '#7a5636'); }
      DS.cyl(d.vc, 4.2, 4.4, 0.9, 8, pc.x, py + 0.2, pc.z, '#e9e4d6'); for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; DS.cyl(d.vc, 0.12, 0.12, 3, 6, pc.x + Math.sin(a) * 3.8, py + 1.1, pc.z + Math.cos(a) * 3.8, '#f4f4f0'); } DS.cyl(d.vc, 0, 4.8, 1.8, 8, pc.x, py + 4.1, pc.z, '#a8472a');
      G.addCol(pc.x - 4.2, pc.x + 4.2, pc.z - 4.2, pc.z + 4.2, py + 1.1, false);
      DS.picnic(d, pc.x + 12 * Math.cos(ry) + 4 * Math.sin(ry), pc.z - 12 * Math.sin(ry) + 4 * Math.cos(ry), py + 0.25, ry + 1);
      const cx = M.x + M.nx * 72, cz = M.z + M.nz * 72, cr = Math.atan2(-M.nx, -M.nz), [lo, hi] = DS.footH(cx, cz, 16, 34, cr), cy = lo - 0.5, ch = hi - cy + 10;
      DS.bld(d, cx, cy, cz, 15, 30, ch, cr, '#f6f3ea', 6, 0.4);
      d.roofs.push({ x: cx, y: cy + ch, z: cz, w: 16, h: 5, d: 31, ry: cr, col: '#a8472a' });
      const tx2 = cx - M.nx * 16, tz2 = cz - M.nz * 16; DS.bld(d, tx2, cy, tz2, 7, 7, ch + 12, cr, '#f6f3ea', 6, 0.5);
      DS.cyl(d.vcFar, 0, 4.6, 6, 4, tx2, cy + ch + 12, tz2, '#a8472a', 0, 0, cr + Math.PI / 4);
      DS.box(d.vcFar, 0.3, 2.6, 0.3, tx2, cy + ch + 18, tz2, cr, '#d4af37'); DS.box(d.vcFar, 1.5, 0.3, 0.3, tx2, cy + ch + 19.4, tz2, cr, '#d4af37');
      DS.box(d.vc, 2.4, 4, 0.3, tx2 - M.nx * 3.6, hi, tz2 - M.nz * 3.6, cr, '#5a3a22');
      DS.box(d.neon, 1.2, 1.2, 0.2, tx2 - M.nx * 3.6, cy + ch + 7, tz2 - M.nz * 3.6, cr, '#ffd27a');
      DS.occMark(cx, cz, 18, 48, cr);
    }
    const faces = [];
    for (const s of [-1, 1]) {
      let acc = 99;
      for (const i of idx) {
        const A = at(i); acc += 12; if (acc < rr(9, 13)) continue; acc = 0;
        const w = rr(8, 12), dd = rr(10, 14), off = road.w / 2 + 4.5 + dd / 2, x = A.x + A.nx * s * off, z = A.z + A.nz * s * off, ry = Math.atan2(A.nx * s, A.nz * s);
        if (!DS.occFree(x, z, w, dd, ry, 0.3) || DS.nearRoad(x, z, Math.max(w, dd) / 2 - 1)) continue;
        const [lo, hi] = DS.footH(x, z, w, dd, ry), base = lo - 0.4, fl = R() < 0.75 ? 1 : 2, h = hi - base + fl * 3.1;
        DS.bld(d, x, base, z, w - 0.2, dd, h, ry, pick(WARM), 5, R(), { par: R() < 0.4 ? 1.1 : false });
        if (R() < 0.7) d.roofs.push({ x, y: base + h, z, w: dd + 0.6, h: 2.2, d: w + 0.4, ry: ry + Math.PI / 2, col: pick(TERRA) });
        DS.occMark(x, z, w, dd, ry);
        const gx = x - A.nx * s * (dd / 2 + 2), gz = z - A.nz * s * (dd / 2 + 2);
        faces.push({ x: x - A.nx * s * dd / 2, z: z - A.nz * s * dd / 2, ry: ry + Math.PI, top: Math.max(hi, ter(gx, gz)), lw: w - 0.2, gy: ter(gx, gz) });
        if (R() < 0.3) DS.lamp(d, A.x + A.nx * s * (road.w / 2 + 1.5), A.z + A.nz * s * (road.w / 2 + 1.5), Math.atan2(-A.nx * s, -A.nz * s));
      }
    }
    for (const [frac, s] of [[0.22, 1], [0.78, -1], [0.62, 1]]) {
      const A = at(idx[Math.floor(idx.length * frac)]), x0 = A.x + A.nx * s * (road.w / 2), z0 = A.z + A.nz * s * (road.w / 2), x1 = x0 + A.nx * s * 120, z1 = z0 + A.nz * s * 120;
      DS.street(d, x0, z0, x1, z1, 8, { step: 8 });
      for (let t = 18; t < 116; t += rr(10, 13)) for (const side of [-1, 1]) {
        const w = rr(8, 11), dd = rr(9, 12), cx = x0 + A.nx * s * t + A.tx * side * (6 + dd / 2), cz = z0 + A.nz * s * t + A.tz * side * (6 + dd / 2), ry = Math.atan2(A.tx * side, A.tz * side);
        if (!DS.occFree(cx, cz, w, dd, ry, 0.3) || DS.nearRoad(cx, cz, Math.max(w, dd) / 2)) continue;
        const [lo, hi] = DS.footH(cx, cz, w, dd, ry), base = lo - 0.4, h = hi - base + 3.1 * (R() < 0.8 ? 1 : 2);
        DS.bld(d, cx, base, cz, w - 0.2, dd, h, ry, pick(WARM), 5, R(), { par: R() < 0.5 ? 1 : false });
        if (R() < 0.75) d.roofs.push({ x: cx, y: base + h, z: cz, w: dd + 0.6, h: 2.1, d: w + 0.4, ry: ry + Math.PI / 2, col: pick(TERRA) });
        DS.occMark(cx, cz, w, dd, ry);
        faces.push({ x: cx - A.tx * side * dd / 2, z: cz - A.tz * side * dd / 2, ry: ry + Math.PI, top: hi, lw: w - 0.2 });
        if (R() < 0.4) DS.tree(0, cx + A.tx * side * (dd / 2 + 4), cz + A.tz * side * (dd / 2 + 4), 0.9);
      }
    }
    placeShops(d, faces, [['bar', 'BAR DA PRAÇA'], ['conv', 'EMPÓRIO BOA VISTA'], ['gun', 'ARMAS BOA VISTA'], ['oficina', 'OFICINA DO ZÉ'], ['lanche', 'LANCHONETE BOA VISTA']], 50);
  } });

  // ======================================================================= FAZENDAS DO VALE
  function fenceLine(d, ax, az, bx, bz, col, step) { // wooden posts + 2 wires (+ collider)
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / step)); let px = ax, pz = az, py = ter(ax, az);
    for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n, y = ter(x, z); DS.box(d.vc, 0.14, 1.3, 0.14, x, y - 0.1, z, 0, col); if (k) { DS.beam(d.vc, px, py + 0.6, pz, x, y + 0.6, z, 0.03, '#8a8a8a'); DS.beam(d.vc, px, py + 1.05, pz, x, y + 1.05, z, 0.03, '#8a8a8a'); const mx0 = Math.min(px, x), mx1 = Math.max(px, x), mz0 = Math.min(pz, z), mz1 = Math.max(pz, z); if (Math.abs(x - px) < 0.8 || Math.abs(z - pz) < 0.8) G.addCol(mx0 - 0.1, mx1 + 0.1, mz0 - 0.1, mz1 + 0.1, Math.max(py, y) + 1.2, false); } px = x; pz = z; py = y; }
  }
  DS.fenceLine = fenceLine;
  DS.builders.push({ name: 'fazendas', off: true, label: 'Arando as Fazendas do Vale…', fn() {
    const d = DS.district('fazendas', { hide: 2200 }), zn = d.zn, road = G.World.roads.find((r) => r.name === 'Estrada das Fazendas');
    const farms = [];
    if (road) for (const [frac, s, name] of [[0.2, 1, 'FAZENDA BOA ESPERANÇA'], [0.45, -1, 'SÍTIO SÃO JOÃO'], [0.68, 1, 'FAZENDA DO VALE']]) {
      const i = Math.floor(road.P.length * frac), a = road.P[i - 1], b = road.P[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
      const fx = road.P[i][0] + nx * s * 55, fz = road.P[i][1] + nz * s * 55; if (!DS.inZone(fx, fz, 60)) continue;
      farms.push({ x: fx, z: fz, ry: Math.atan2(-nx * s, -nz * s), name, rx: road.P[i][0] + nx * s * 6, rz: road.P[i][1] + nz * s * 6 });
    }
    DS.farms = farms;
    for (const f of farms) {
      const c = Math.cos(f.ry), s = Math.sin(f.ry), at = (u, v) => [f.x + u * c + v * s, f.z - u * s + v * c];
      DS.occMark(f.x, f.z, 90, 80, f.ry);
      { const g = new T.PlaneGeometry(80, 70, 16, 14).rotateX(-Math.PI / 2); g.rotateY(f.ry); const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k) + f.x, z = p.getZ(k) + f.z; p.setXYZ(k, x, ter(x, z) + 0.2, z); } g.computeVertexNormals(); d.vc.push(DS.colz(g, '#8a6a45')); }
      { const [x, z] = at(0, 0), [lo, hi] = DS.footH(x, z, 16, 11, f.ry), base = lo - 0.5, h = hi - base + 3.4; DS.bld(d, x, base, z, 16, 11, h, f.ry, '#f4f1e8', 5, 0.85); d.roofs.push({ x, y: base + h, z, w: 15, h: 3, d: 20, ry: f.ry + Math.PI / 2, col: '#a8472a' }); const [vx, vz] = at(0, 7.5); for (let k = -3; k <= 3; k++) { const [px, pz] = at(k * 2.6, 9.6); DS.cyl(d.vc, 0.12, 0.12, 3, 6, px, ter(px, pz), pz, '#f4f4f0'); } DS.box(d.vc, 18, 0.25, 4.6, vx, hi + 3, vz, f.ry, '#a8472a'); }
      const barn = at(-28, -18); f.barn = barn;
      { const [x, z] = barn, [lo, hi] = DS.footH(x, z, 18, 26, f.ry), base = lo - 0.5, h = hi - base + 6; DS.bld(d, x, base, z, 18, 26, h, f.ry, '#8e2b20', 6, 0.3); d.roofs.push({ x, y: base + h, z, w: 19, h: 4.5, d: 27, ry: f.ry, col: '#4a4a48' }); const [dx2, dz2] = at(-28, -4.9); DS.box(d.vc, 6, 5, 0.3, dx2, hi, dz2, f.ry, '#f4f1e8'); }
      for (let k = 0; k < 3; k++) { const [x, z] = at(26 + k * 9.5, -22), y = ter(x, z) - 0.3; DS.cyl(d.metalFar, 4, 4, 15, 16, x, y, z, '#c9ced3'); DS.cyl(d.metalFar, 0.6, 4.1, 3, 16, x, y + 15, z, '#b8bdc2'); G.addCol(x - 3.8, x + 3.8, z - 3.8, z + 3.8, y + 18, true); }
      { const [x, z] = at(14, 14), y = ter(x, z); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) DS.beam(d.vc, x + a * 1.4, y, z + b * 1.4, x + a * 1.1, y + 7, z + b * 1.1, 0.25, '#6b5a48'); DS.cyl(d.vc, 1.8, 1.8, 2.4, 10, x, y + 7, z, '#2f6fb0'); G.addCol(x - 1.6, x + 1.6, z - 1.6, z + 1.6, y + 9.4, false); }
      // pig pen (sty) + horse corral next to the barn
      const pen = [[-30, 12], [-12, 12], [-12, 28], [-30, 28], [-30, 12]]; for (let k = 1; k < pen.length; k++) fenceLine(d, ...at(...pen[k - 1]), ...at(...pen[k]), '#6b5a48', 3);
      f.pen = { c: at(-21, 20), ry: f.ry, w: 16, d: 14 };
      const cor = [[-44, -36], [-8, -36], [-8, -50], [-44, -50], [-44, -36]]; for (let k = 1; k < cor.length; k++) fenceLine(d, ...at(...cor[k - 1]), ...at(...cor[k]), '#6b5a48', 3.5);
      f.corral = { c: at(-26, -43), ry: f.ry, w: 32, d: 11 };
      f.yard = { c: at(6, 18), ry: f.ry, w: 16, d: 8 };
      DS.sign(d, f.name, { bg: '#6b4a2a', fg: '#f4e4c0', bd: '#f4e4c0' }, f.rx, ter(f.rx, f.rz) + 3.2, f.rz, f.ry + Math.PI, 7, 1.75);
      for (const px of [-2.9, 2.9]) { const x = f.rx + px * c, z = f.rz - px * s; DS.cyl(d.vc, 0.12, 0.12, 4, 6, x, ter(x, z), z, '#6b5a48'); }
      DS.street(d, f.rx, f.rz, ...at(0, 30), 5, { step: 8, lift: 0.14, skipRoads: false });
      for (let k = 0; k < 7; k++) { const [x, z] = at(rr(-38, 38), rr(20, 34)); DS.tree(0, x, z, 1.1 + R() * 0.4, '#4f7a35'); }
      DS.picnic(d, ...at(18, 30), ter(...at(18, 30)) + 0.08, f.ry + 0.5);
    }
    // crop fields + pastures (pastures get cows)
    const CROPS = ['#6f9a3a', '#8ab04a', '#c9b24a', '#d9c36a', '#4f7d2e', '#7a5a3a', '#9ab85a', '#5c8a34'];
    DS.pastures = [];
    for (let fx = zn.x0 + 20; fx < zn.x1 - 60; fx += 115) for (let fz = zn.z0 + 20; fz < zn.z1 - 50; fz += 95) {
      const w = rr(80, 105), dd = rr(65, 85), cx = fx + w / 2 + rr(-6, 6), cz = fz + dd / 2 + rr(-6, 6), ry = rr(-0.08, 0.08);
      if (!DS.occFree(cx, cz, w, dd, ry, 4)) continue; let bad = false;
      for (const [u, v] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [0, 0], [0, 0.5], [0, -0.5], [0.5, 0], [-0.5, 0]]) { const x = cx + u * w * Math.cos(ry) + v * dd * Math.sin(ry), z = cz - u * w * Math.sin(ry) + v * dd * Math.cos(ry); if (DS.nearRoad(x, z, 6) || ter(x, z) < G.WL + 1.5) bad = true; }
      const [lo, hi] = DS.footH(cx, cz, w, dd, ry); if (bad || hi - lo > 30) continue;
      DS.occMark(cx, cz, w, dd, ry);
      const pasture = DS.pastures.length < 4 && R() < 0.4, corners = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5], [-0.5, -0.5]].map(([u, v]) => [cx + u * w * Math.cos(ry) + v * dd * Math.sin(ry), cz - u * w * Math.sin(ry) + v * dd * Math.cos(ry)]);
      if (pasture) { DS.pastures.push({ c: [cx, cz], ry, w: w - 8, d: dd - 8 }); for (let k = 1; k < corners.length; k++) fenceLine(d, ...corners[k - 1], ...corners[k], '#7a6a55', 5); DS.tree(0, cx + rr(-20, 20), cz + rr(-15, 15), 1.4, '#4f7a35'); continue; }
      const col = new T.Color(pick(CROPS)), g = new T.PlaneGeometry(w, dd, Math.ceil(w / 7), Math.ceil(dd / 7)).rotateX(-Math.PI / 2), rowRot = R() < 0.5;
      const uv = g.attributes.uv, p = g.attributes.position; for (let k = 0; k < p.count; k++) { const u = p.getX(k), v = p.getZ(k); uv.setXY(k, (rowRot ? v : u) / 5, (rowRot ? u : v) / 5); }
      g.rotateY(ry); for (let k = 0; k < p.count; k++) { const x = p.getX(k) + cx, z = p.getZ(k) + cz; p.setXYZ(k, x, ter(x, z) + 0.25, z); } g.computeVertexNormals();
      d.field.push(DS.colz(g, '#' + col.getHexString()));
      if (R() < 0.5) for (let k = 1; k < corners.length; k++) fenceLine(d, ...corners[k - 1], ...corners[k], '#7a6a55', 6);
      if (R() < 0.3) for (let k = 0; k < 3; k++) DS.tree(0, cx + rr(-w / 2, w / 2), cz + (R() < 0.5 ? -1 : 1) * (dd / 2 + 3), 1.1, '#4f7a35');
    }
  } });

  // ======================================================================= GAS STATIONS (roadside)
  DS.builders.push({ name: 'postos', label: 'Abrindo os postos de gasolina…', fn() {
    const SPOTS = [['Avenida Beira-Mar Norte', -900, -1790, 'POSTO SERRA GRANDE', false], ['Avenida Beira-Mar Norte', -2990, 330, 'POSTO DO TREVO', true], ['Avenida Beira-Mar Norte', 150, 1500, 'POSTO BEIRA-MAR', false], ['Avenida Central', -1050, -110, 'AUTO POSTO SOLMAR', true], ['Avenida do Parque', -2500, 480, 'AUTO POSTO SERTANEJO', true]];
    SPOTS.forEach(([rn, tx, tz, name, oficina], n) => {
      const road = G.World.roads.find((r) => r.name === rn); if (!road) return;
      let bi = 1, bd = 1e9; for (let i = 2; i < road.P.length - 2; i++) { const dd = Math.hypot(road.P[i][0] - tx, road.P[i][1] - tz); if (dd < bd && !road.wet[i]) { bd = dd; bi = i; } }
      const a = road.P[bi - 1], b = road.P[bi + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
      let s = 1; { const p1 = G.landSD(road.P[bi][0] - uz * 30, road.P[bi][1] + ux * 30), p2 = G.landSD(road.P[bi][0] + uz * 30, road.P[bi][1] - ux * 30); if (p2 > p1) s = -1; }
      const nx = -uz * s, nz = ux * s, off = road.w / 2 + 17, cx = road.P[bi][0] + nx * off, cz = road.P[bi][1] + nz * off;
      const ry = Math.atan2(nx, nz); // local +z = away from the road, local x = along it
      const d = DS.district('posto' + n, { x0: cx - 40, x1: cx + 40, z0: cz - 40, z1: cz + 40, hide: 1300 });
      const at = (v, u) => [cx + u * Math.cos(ry) + v * Math.sin(ry), cz - u * Math.sin(ry) + v * Math.cos(ry)]; // v = away from the road, u = along it
      const W = 46, D = 30, [lo, hi] = DS.footH(cx, cz, W, D, ry), top = Math.max(hi, road.g[bi]) + 0.12, front = ry + Math.PI;
      DS.box(d.walk, W, top - lo + 2, D, cx, lo - 2, cz, ry, '#fff'); DS.pad(cx, cz, W, D, ry, top); DS.occMark(cx, cz, W + 10, D + 10, ry);
      const [kx, kz] = at(-3, 0); DS.box(d.vc, 26, 1.1, 13, kx, top + 5.4, kz, ry, '#f4f4f2'); DS.box(d.neon, 26.2, 0.25, 13.2, kx, top + 5.35, kz, ry, '#21c55d'); DS.box(d.vc, 26.3, 0.5, 13.3, kx, top + 6.1, kz, ry, '#0a7d3b');
      for (const [v, u] of [[-5, -10], [-5, 10], [-1, -10], [-1, 10]]) { const [x, z] = at(v, u); DS.box(d.vc, 0.5, 5.4, 0.5, x, top, z, ry, '#dcdcdc'); G.addCol(x - 0.3, x + 0.3, z - 0.3, z + 0.3, top + 5.4, false); }
      for (const u of [-7, 0, 7]) { const [x, z] = at(-3, u); DS.box(d.vc, 4.5, 0.25, 1.2, x, top, z, ry, '#bdbdbd'); for (const uu of [-1.2, 1.2]) { const [px, pz] = at(-3, u + uu); DS.box(d.vc, 0.5, 1.8, 0.7, px, top + 0.25, pz, ry, '#e8e8e8'); DS.box(d.vc, 0.52, 0.4, 0.72, px, top + 1.6, pz, ry, '#0a7d3b'); } G.addCol(x - 2, x + 2, z - 2, z + 2, top + 1.9, false); }
      const [sx, sz] = at(9.5, 4); DS.bld(d, sx, top, sz, 18, 9, 4.2, ry, '#f4f4f2', 0, 0.9, { par: 0.8 });
      const [fx2, fz2] = at(5, 4); DS.shop(d, 'conv', 'CONVENIÊNCIA', fx2, fz2, top, front, { w: 6 });
      const [px, pz] = at(-13, -20); DS.box(d.vc, 0.8, 9, 0.8, px, top, pz, ry, '#333'); for (const sd of [0, Math.PI]) DS.sign(d, name, { bg: '#0a7d3b', fg: '#ffffff', bd: '#ffd200', sub: 'GASOLINA 5,89 • ETANOL 3,99' }, px - Math.sin(ry + Math.PI / 2 + sd) * 0.1, top + 10, pz - Math.cos(ry + Math.PI / 2 + sd) * 0.1, ry + Math.PI / 2 + sd, 8, 2); G.addCol(px - 0.5, px + 0.5, pz - 0.5, pz + 0.5, top + 11, false);
      DS.shopList.push({ type: 'gas', name, x: +cx.toFixed(1), z: +cz.toFixed(1), district: d.id });
      if (oficina) { const [ox, oz] = at(10, -15); DS.bld(d, ox, top, oz, 11, 10, 5, ry, '#d9d4c8', 4, 0.4); const [ofx, ofz] = at(5, -15); DS.shop(d, 'oficina', n % 2 ? 'BORRACHARIA 24H' : 'MECÂNICA DO TONHO', ofx, ofz, top, front, { w: 6 }); }
      if (n % 2 === 0) { const [bx3, bz3] = at(10, 17); DS.bld(d, bx3, top, bz3, 8, 7, 3.6, ry, pick(WARM), 5, R(), { par: 0.6 }); const [bfx, bfz] = at(6.5, 17); DS.shop(d, n === 2 ? 'lanche' : 'bar', n === 0 ? 'BAR DO CAMINHONEIRO' : n === 2 ? 'PASTEL DA ESTRADA' : 'BAR DA ESTRADA', bfx, bfz, top, front, { w: 6, tables: 3 }); }
      for (let k = 0; k < 3; k++) DS.lamp(d, ...at(-14, -14 + k * 14), front, top);
    });
  } });

  // ======================================================================= COUNTRYSIDE PICNIC SPOTS
  DS.builders.push({ name: 'picnics', off: true, label: 'Estendendo as toalhas de piquenique…', fn() {
    const d = DS.district('campo', { x0: -2400, x1: -1700, z0: -400, z1: 1400, hide: 2600 });
    const riv = G.World.rivers[0]; let n = 0;
    for (let i = 1; i < riv.pts.length - 1 && n < 5; i++) for (const s of [-1, 1]) {
      const [x0, z0] = riv.pts[i], x = x0 + s * 75 + rr(-10, 10), z = z0 + rr(-20, 20);
      if (DS.inZone(x, z, 20) || DS.nearRoad(x, z, 12) || DS.solmar(x, z) || G.landSD(x, z) < 20) continue;
      const [lo, hi] = DS.footH(x, z, 12, 12); if (hi - lo > 1.8 || lo < G.WL + 1) continue;
      DS.picnic(d, x, z, ter(x, z) + 0.06, R() * 6); DS.tree(0, x + 7, z + 4, 1.3, '#5f8c3e'); DS.occMark(x, z, 10, 10); n++; if (n >= 5) break;
    }
  } });
})();

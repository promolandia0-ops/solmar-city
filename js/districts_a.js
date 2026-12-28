// ============================================================================
// SOLMAR CITY — districts_a.js (owner: Agente Mapa)
// Builders: Porto Bravo (port city), Santa Luz (sertão casino city),
// Aeroporto Internacional, Base Militar. Uses the toolkit in districts.js.
// ============================================================================
(function () {
  const G = window.G, T = G.T, DS = G.Dist;
  const R = () => DS.R(), pick = (a) => DS.pick(a), rr = (a, b) => DS.rr(a, b);
  const ter = (x, z) => G.terrain(x, z);
  // ---- airport: flat platform around the diagonal runway (terrain wrapped at load time, before the tiles are built)
  const RWY = { ax: -4225, az: -330, bx: -3175, bz: -330, w: 45 };
  DS.runway = RWY;
  {
    const L = Math.hypot(RWY.bx - RWY.ax, RWY.bz - RWY.az), DX = (RWY.bx - RWY.ax) / L, DZ = (RWY.bz - RWY.az) / L, NX = -DZ, NZ = DX;
    const T0 = -90, T1 = L + 90, O0 = -235, O1 = 320, BL = 150, LEVEL = (G.World.zone.aeroporto && G.World.zone.aeroporto.h) ?? 0, orig = G.terrain;
    G.terrain = (x, z) => {
      const h = orig(x, z), vx = x - RWY.ax, vz = z - RWY.az, t = vx * DX + vz * DZ, o = vx * NX + vz * NZ;
      const dd = Math.hypot(Math.max(T0 - t, 0, t - T1), Math.max(O0 - o, 0, o - O1)); if (dd >= BL) return h;
      let f = 1 - G.smooth(0, BL, dd);
      const r = G.roadAt(x, z); if (r && !r.wet && Math.abs(r.h - LEVEL) > 1) { const half = r.o.w / 2 + 3; f *= G.smooth(half, half + 45, r.d); }
      const q = G.railAt && G.railAt(x, z); if (q && q.d < 45) f *= G.smooth(6, 45, q.d);
      return h + (LEVEL - h) * f;
    };
  }
  const rot = (cx, cz, ry, u, v) => [cx + u * Math.cos(ry) + v * Math.sin(ry), cz - u * Math.sin(ry) + v * Math.cos(ry)];

  // ======================================================================= PORTO BRAVO
  DS.builders.push({ name: 'portobravo', label: 'Erguendo Porto Bravo…', fn() {
    const d = DS.district('portobravo', { far: true, farD: 4000 }), H = 3;
    const QZ0 = -2600, QZ1 = -2512, QX0 = -3330, QX1 = -2770, QTOP = 3.15;
    // ---------------- quay (concrete deck over the water) + crane rails + fenders + bollards
    DS.box(d.vcFar, QX1 - QX0, QTOP + 10, QZ1 - QZ0, (QX0 + QX1) / 2, -10, (QZ0 + QZ1) / 2, 0, '#9a978f');
    DS.pad((QX0 + QX1) / 2, (QZ0 + QZ1) / 2, QX1 - QX0, QZ1 - QZ0, 0, QTOP);
    DS.occMark((QX0 + QX1) / 2, (QZ0 + QZ1) / 2 + 40, QX1 - QX0, QZ1 - QZ0 + 90);
    for (const rz of [-2588, -2558]) DS.box(d.metal, QX1 - QX0 - 10, 0.12, 0.5, (QX0 + QX1) / 2, QTOP, rz, 0, '#3a3a3a');
    DS.box(d.vc, QX1 - QX0, 0.25, 0.4, (QX0 + QX1) / 2, QTOP, QZ0 + 0.4, 0, '#d9b300'); // yellow edge
    for (let x = QX0 + 10; x < QX1; x += 16) { DS.cyl(d.metal, 0.28, 0.35, 0.7, 8, x, QTOP, QZ0 + 1.6, '#2b2b2b'); DS.box(d.vc, 2.2, 2.6, 0.7, x + 8, QTOP - 3.2, QZ0 - 0.35, 0, '#151515'); }
    G.addCol(QX0, QX1, QZ0 - 0.2, QZ0 + 0.2, QTOP + 0.6, false, -12);
    // concrete yard apron
    DS.plane(d.plain, QX1 - QX0 + 40, 230, (QX0 + QX1) / 2, H + 0.07, -2395, 0, '#fff');
    // ---------------- gantry cranes (STS)
    const CR = '#c8402c', WH = '#e8e6e0';
    for (const x of [-3195, -3045, -2895]) {
      const L = d.metalFar, y0 = QTOP, top = y0 + 38, zA = -2588, zB = -2558;
      for (const sx of [-9, 9]) for (const zz of [zA, zB]) { DS.box(L, 1.6, 38, 1.6, x + sx, y0, zz, 0, CR); DS.box(L, 3.2, 1.2, 4, x + sx, y0, zz, 0, '#333'); G.addCol(x + sx - 1, x + sx + 1, zz - 2, zz + 2, top, true, 0); }
      for (const sx of [-9, 9]) { DS.box(L, 1.2, 1.4, zB - zA, x + sx, y0 + 13, (zA + zB) / 2, 0, CR); DS.box(L, 1.4, 2, zB - zA + 2, x + sx, top - 2, (zA + zB) / 2, 0, CR); DS.beam(L, x + sx, y0 + 14, zA, x + sx, top - 2, zB, 0.6, CR); }
      for (const zz of [zA, zB]) { DS.box(L, 20, 1.8, 1.4, x, top - 2, zz, 0, CR); DS.box(L, 20, 1.2, 1.2, x, y0 + 13, zz, 0, CR); }
      // boom (outreach over the water) + backreach
      for (const sx of [-4, 4]) DS.box(L, 1.4, 2.6, 135, x + sx, top + 6, -2597, 0, CR);
      for (let z = -2660; z < -2530; z += 10) DS.box(L, 8, 0.4, 0.4, x, top + 6.2, z, 0, CR);
      DS.box(L, 12, 5, 16, x, top + 8.6, -2540, 0, WH); // machinery house
      DS.box(L, 4.5, 3.2, 4.5, x - 6, top + 1.8, -2582, 0, WH); // operator cab
      // A-frame + stays
      for (const sx of [-6, 6]) { DS.beam(L, x + sx, top, -2586, x + sx * 0.4, top + 30, -2574, 1.1, CR); DS.beam(L, x + sx, top, -2560, x + sx * 0.4, top + 30, -2574, 1.1, CR); }
      DS.box(L, 6, 1.2, 1.2, x, top + 29.5, -2574, 0, CR);
      for (const sx of [-2.4, 2.4]) { DS.beam(L, x + sx, top + 30, -2574, x + sx * 1.6, top + 8, -2664, 0.25, '#ddd', true); DS.beam(L, x + sx, top + 30, -2574, x + sx * 1.6, top + 8, -2532, 0.25, '#ddd', true); DS.beam(L, x + sx, top + 30, -2574, x + sx * 1.6, top + 8, -2620, 0.18, '#ddd', true); }
      // trolley + spreader + hanging container
      const tz = -2610 - R() * 30; DS.box(L, 9, 2.2, 6, x, top + 3.4, tz, 0, '#e0a400');
      for (const sx of [-1.5, 1.5]) DS.beam(L, x + sx, top + 3.4, tz, x + sx, top - 18, tz, 0.08, '#222', true);
      DS.box(L, 12.6, 0.8, 2.6, x, top - 18.8, tz, Math.PI / 2, '#e0a400');
      d.cont.push({ x, y: top - 21.4, z: tz, ry: Math.PI / 2, l: 12.19, col: pick(['#1d5fa8', '#b8282d', '#2f7d3a']) });
    }
    // ---------------- container ship moored at the quay
    { const zc = -2618, B = 28, x0 = -3135, x1 = -2985, L = d.vcFar;
      DS.box(L, x1 - x0, 9, B, (x0 + x1) / 2, -9, zc, 0, '#7a1f1a');
      DS.box(L, x1 - x0, 7.5, B, (x0 + x1) / 2, 0, zc, 0, '#1b2a3a');
      const bow = DS.colz(new T.CylinderGeometry(1, 1, 16.5, 3).translate(0, 8.25 - 9, 0), '#1b2a3a'); bow.scale(B / 1.732, 1, 30 / 1.5); bow.rotateY(Math.PI / 2); bow.translate(x1 + 10, 0, zc); L.push(bow);
      DS.box(L, x1 - x0 - 4, 0.3, B - 2, (x0 + x1) / 2, 7.5, zc, 0, '#5a5f55');
      DS.box(L, 16, 20, B - 4, x0 + 12, 7.5, zc, 0, '#f2f0ea'); DS.box(L, 18, 1.4, B + 2, x0 + 12, 24.5, zc, 0, '#f2f0ea');
      DS.box(d.glass, 16.3, 1.6, B - 3.6, x0 + 12, 22.2, zc, 0, '#334455');
      DS.box(L, 6, 9, 6, x0 + 4, 27, zc, 0, '#c8402c');
      for (let x = x0 + 26; x < x1 - 6; x += 12.6) { const nStack = 2 + ((R() * 4) | 0); for (let k = -5; k <= 5; k++) { const hgt = Math.max(1, nStack - (Math.abs(k) > 4 ? 1 : 0) - (R() < 0.2 ? 1 : 0)); for (let s = 0; s < hgt; s++) d.cont.push({ x, y: 7.8 + s * 2.6, z: zc + k * 2.5, ry: 0, l: 12.19, col: pick(['#1d5fa8', '#b8282d', '#2f7d3a', '#d9822b', '#7d7f7c', '#e6e2d6', '#c9a227', '#6b3e26', '#0f7c8c']) }); } }
      G.addCol(x0, x1 + 25, zc - B / 2, zc + B / 2, 30, true, -10);
      for (const xx of [x0 + 6, x1 - 6]) DS.beam(d.metal, xx, 7.6, zc + B / 2, xx + (xx < -3050 ? -8 : 8), QTOP + 0.6, QZ0 + 1.6, 0.12, '#ddd', true); // mooring lines
    }
    // ---------------- container yard (blocks of 6 rows x 8 bays, stacked 1–4)
    const CC = ['#1d5fa8', '#b8282d', '#2f7d3a', '#d9822b', '#7d7f7c', '#e6e2d6', '#c9a227', '#6b3e26', '#0f7c8c', '#8a2a5c', '#1d5fa8', '#b8282d'];
    for (let bx = 0; bx < 4; bx++) for (let bz = 0; bz < 6; bz++) {
      const x0 = -3305 + bx * 118, z0 = -2492 + bz * 31; if (bx === 3 && bz > 3) continue;
      let maxS = 0;
      for (let row = 0; row < 6; row++) for (let bay = 0; bay < 8; bay++) {
        if (R() < 0.08) continue; const n = 1 + ((R() * (bz < 2 ? 4 : 3.4)) | 0); maxS = Math.max(maxS, n);
        const col = pick(CC); for (let s = 0; s < n; s++) d.cont.push({ x: x0 + bay * 12.6 + 6.3, y: H + 0.08 + s * 2.6, z: z0 + row * 2.6 + 1.3, ry: 0, l: 12.19, col: s && R() < 0.3 ? pick(CC) : col });
      }
      G.addCol(x0, x0 + 8 * 12.6, z0, z0 + 6 * 2.6, H + maxS * 2.6, true, -5);
    }
    // reach stackers / trucks with containers along the lanes (simple)
    for (let k = 0; k < 6; k++) { const x = -3290 + k * 90, z = -2510 + 4; DS.box(d.vc, 2.5, 2.8, 6, x, H, z, Math.PI / 2, '#e8b000'); DS.box(d.vc, 2.5, 1.2, 13, x - 9, H, z, Math.PI / 2, '#444'); d.cont.push({ x: x - 9, y: H + 1.2, z, ry: 0, l: 12.19, col: pick(CC) }); }
    // ---------------- port road + warehouses
    DS.street(d, -2600, -2450, -2690, -2300, 12); DS.street(d, -2690, -2290, -3480, -2290, 12, { cross: false });
    DS.street(d, -3050, -2283, -3050, -2190, 12);
    const WHC = ['#8fa3ad', '#c9c2b2', '#a4552a', '#e5e5e0', '#6f8f8a', '#b8b09a', '#d6d0c4'];
    let whI = 0;
    for (const x of [-3420, -3300, -3180, -2940, -2820]) { const w = 96, dd = 44, h = 11 + R() * 5; DS.bld(d, x, H, -2246, w, dd, h, 0, WHC[whI++ % WHC.length], 4); DS.occMark(x, -2246, w, dd); }
    DS.shop(d, 'oficina', 'AUTO MECÂNICA SÃO JORGE', -2820, -2246 + 22, H, 0, { w: 7 });
    // ---------------- downtown: street grid rotated 20°
    const ROT = 0.349, CX = -3060, CZ = -1870, S = 112, RW = 16, half = S / 2;
    const inside = () => false; // downtown is generated by bairros.js now (Centro Bravo)
    const blocks = new Map();
    for (let i = -6; i <= 6; i++) for (let j = -5; j <= 5; j++) {
      let ok = true;
      for (const [u, v] of [[-half, -half], [half, -half], [-half, half], [half, half], [0, 0]]) { const [x, z] = rot(CX, CZ, ROT, i * S + u, j * S + v); if (!inside(x, z)) { ok = false; break; } const q = G.railAt(x, z); if (q && q.d < 24) { ok = false; break; } if (DS.nearRoad(x, z, 10)) { ok = false; break; } }
      if (ok) blocks.set(i + ',' + j, [i, j]);
    }
    const segs = new Set(), xs = new Set();
    const PAL = ['#e8e2d6', '#d9d0bd', '#efe6cf', '#c9d3d6', '#e3d3b4', '#d2dcd8', '#f2ede2', '#e6d2b0', '#bcc8cc', '#ecdcc0', '#f4ecdc', '#d8d2c6', '#e9d9c1', '#c8d8e0', '#f0c8a8', '#d6e4c8'];
    const shopsWanted = [['gun', 'ARMAS & CIA'], ['bar', 'BOTECO DO MARUJO'], ['conv', 'MERCADINHO DO CAIS'], ['bar', 'BAR SEREIA DO PORTO']];
    const blockList = [...blocks.values()]; let siteDone = false; const shopCand = [];
    const parkPick = new Set(blockList.filter(() => R() < 0.12).map(([i, j]) => i + ',' + j));
    for (const [i, j] of blockList) {
      const [bx, bz] = rot(CX, CZ, ROT, i * S, j * S), gy = ter(bx, bz), top = gy + 0.22;
      // sidewalk plate
      DS.box(d.walk, S - RW, 0.3, S - RW, bx, gy - 0.08, bz, ROT, '#fff'); DS.pad(bx, bz, S - RW, S - RW, ROT, top);
      DS.occMark(bx, bz, S - RW + 4, S - RW + 4, ROT);
      // streets around the block (dedup) + intersections
      for (const [di, dj, horiz] of [[0, -0.5, true], [0, 0.5, true], [-0.5, 0, false], [0.5, 0, false]]) {
        const key = (i + di) + ',' + (j + dj); if (segs.has(key)) continue; segs.add(key);
        const u = (i + di) * S, v = (j + dj) * S;
        const [ax, az] = horiz ? rot(CX, CZ, ROT, u - half + RW / 2, v) : rot(CX, CZ, ROT, u, v - half + RW / 2), [ex, ez] = horiz ? rot(CX, CZ, ROT, u + half - RW / 2, v) : rot(CX, CZ, ROT, u, v + half - RW / 2);
        DS.street(d, ax, az, ex, ez, RW);
      }
      for (const [ci, cj] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) { const key = (i + ci) + ',' + (j + cj); if (xs.has(key)) continue; xs.add(key); const [ax, az] = rot(CX, CZ, ROT, (i + ci) * S, (j + cj) * S - RW / 2), [ex, ez] = rot(CX, CZ, ROT, (i + ci) * S, (j + cj) * S + RW / 2); DS.street(d, ax, az, ex, ez, RW, { cross: true, step: 16 }); }
      // lamps
      for (const [u, v, f] of [[-25, half - RW / 2 - 1.5, 0], [25, half - RW / 2 - 1.5, 0], [-25, -half + RW / 2 + 1.5, Math.PI], [25, -half + RW / 2 + 1.5, Math.PI], [half - RW / 2 - 1.5, 0, Math.PI / 2], [-half + RW / 2 + 1.5, 0, -Math.PI / 2]]) { const [x, z] = rot(bx, bz, ROT, u, v); DS.lamp(d, x, z, ROT + f, top); G.addCol(x - 0.15, x + 0.15, z - 0.15, z + 0.15, top + 8, false); }
      if (parkPick.has(i + ',' + j)) { // praça
        DS.box(d.vc, S - RW - 6, 0.1, S - RW - 6, bx, top, bz, ROT, '#4f7a37');
        for (let k = 0; k < 22; k++) { const [x, z] = rot(bx, bz, ROT, rr(-38, 38), rr(-38, 38)); if (Math.hypot(x - bx, z - bz) < 14) continue; DS.tree(R() < 0.3 ? 1 : 0, x, z, 0.8 + R() * 0.4, null, top); }
        DS.picnic(d, ...rot(bx, bz, ROT, -6, 4), top + 0.1, ROT + R()); DS.picnic(d, ...rot(bx, bz, ROT, 7, -5), top + 0.1, ROT + 2 + R());
        continue;
      }
      // lots
      const dist = Math.hypot(bx - (-3040), bz - (-1900)), tall = Math.exp(-(dist * dist) / (2 * 260 * 260));
      const r = R(); let lots;
      if (tall > 0.55 && r < 0.5) lots = [[0, 0, 80, 80]];
      else if (r < 0.55) lots = R() < 0.5 ? [[-20, 0, 40, 80], [20, 0, 40, 80]] : [[0, -20, 80, 40], [0, 20, 80, 40]];
      else lots = [[-20, -20, 40, 40], [20, -20, 40, 40], [-20, 20, 40, 40], [20, 20, 40, 40]];
      for (const [lx, lz, lw, ld] of lots) {
        const seed = R(); let w = lw - 3 - R() * 5, dd = ld - 3 - R() * 5;
        const [cx, cz] = rot(bx, bz, ROT, lx, lz);
        if (!siteDone && lw === 40 && ld === 40 && tall < 0.6 && DS.site) { siteDone = true; DS.site(d, cx, cz, ROT, 26, 24, 7, top, { name: 'CONSTRUTORA PORTO BRAVO', crane: true }); continue; }
        let h = 9 + R() * 14 + tall * (25 + R() * 120), style = R() < 0.08 + tall * 0.3 ? 1 : R() < 0.3 ? 2 : 0, col = pick(PAL);
        if (h > 70 && lw >= 40) {
          DS.bld(d, cx, top, cz, lw - 3, ld - 3, 8 + R() * 4, ROT, pick(PAL), 0, seed, { par: true });
          const tw = w * (0.6 + R() * 0.15), td = dd * (0.6 + R() * 0.15);
          DS.bld(d, cx, top, cz, tw, td, h * 0.75, ROT, col, style, seed, { noCol: true });
          DS.bld(d, cx, top, cz, tw * 0.8, td * 0.8, h, ROT, col, style, seed, { noCol: true, par: 1.4 });
          if (h > 100) DS.cyl(d.metalFar, 0.3, 0.5, 14, 6, cx, top + h, cz, '#888');
        } else {
          DS.bld(d, cx, top, cz, w, dd, h, ROT, col, style, seed, { par: true });
          if (h < 40 && R() < 0.7) d.tanks.push({ x: cx + (R() - 0.5) * w * 0.4, y: top + h, z: cz + (R() - 0.5) * dd * 0.4, s: 1.4 });
          for (let a = 0; a < (R() * 3) | 0; a++) d.acs.push({ x: cx + (R() - 0.5) * w * 0.6, y: top + h, z: cz + (R() - 0.5) * dd * 0.6, ry: ROT });
          // shop at the street side of a low building
          if (h < 45 && lw === 40 && Math.abs(lz) > 1) { const sgn = Math.sign(lz), [fx, fz] = rot(cx, cz, ROT, 0, sgn * dd / 2); shopCand.push({ fx, fz, top, ry: ROT + (sgn > 0 ? 0 : Math.PI) }); }
        }
      }
    }
    // urban ground everywhere in the grid + parking lots where a block could not be built (railway, roads)
    for (let i = -6; i <= 6; i++) for (let j = -5; j <= 5; j++) {
      const [x, z] = rot(CX, CZ, ROT, i * S, j * S); if (!inside(x, z)) continue;
      DS.drape(d.plain, x, z, S + 2, S + 2, ROT, 0.04, 14);
      if (blocks.has(i + ',' + j)) continue;
      const q = G.railAt(x, z); if ((q && q.d < 22) || DS.nearRoad(x, z, 12)) continue;
      const gy = ter(x, z);
      for (let a = -3; a <= 3; a++) for (let b = -1; b <= 1; b += 2) { if (R() < 0.35) continue; const [cx2, cz2] = rot(x, z, ROT, a * 11, b * 14); if (DS.nearRoad(cx2, cz2, 4) || (G.railAt(cx2, cz2) || { d: 99 }).d < 14) continue; DS.box(d.vc, 1.9, 1.45, 4.4, cx2, ter(cx2, cz2) + 0.05, cz2, ROT, pick(['#c0c0c0', '#1a1a1a', '#f2f2f2', '#8b1a1a', '#1f3f7a', '#5a5a5a', '#d9b300'])); }
      for (let k = 0; k < 6; k++) { const [tx, tz] = rot(x, z, ROT, rr(-48, 48), (R() < 0.5 ? -1 : 1) * 47); DS.tree(0, tx, tz, 0.9, null, ter(tx, tz)); }
      DS.occMark(x, z, S, S, ROT); void gy;
    }
    DS.drape(d.plain, -3080, -2238, 900, 96, 0, 0.04, 20);
    for (const f of shopCand.sort(() => R() - 0.5)) { if (!shopsWanted.length) break; if (f.used || shopCand.some((u) => u.used && Math.hypot(u.fx - f.fx, u.fz - f.fz) < 150)) continue; const [type, name] = shopsWanted.shift(); DS.shop(d, type, name, f.fx, f.fz, f.top, f.ry); f.used = true; }
    G.World.zone.portobravo.blocks = blockList.length;
  } });

  // ======================================================================= SANTA LUZ
  DS.builders.push({ name: 'santaluz', label: 'Acendendo os cassinos de Santa Luz…', fn() {
    const d = DS.district('santaluz', { far: true, farD: 3200 });
    const XL = [-3400, -3300, -3200, -3100, -3000, -2900, -2800, -2700], ZL = [1360, 1460, 1560, 1660, 1760, 1860, 1960, 2060], BZ = 1560;
    const RW = 14, BW = 30;
    const stadium = (i, j) => i <= 1 && j >= 5;
    const railBad = (x, z, m) => { const q = G.railAt(x, z); return q && q.d < m; };
    const WARM = ['#e8c07a', '#d98e4a', '#f2e2c4', '#c96a3b', '#efd9a8', '#e6a57e', '#f4f0e6', '#b5c99a', '#9cc5c9', '#e3b5a4', '#f1c84b', '#d1735a', '#f6e7cf', '#a8cfc0'];
    const faces = [];
    const blocks = [];
    for (let i = 0; i < XL.length - 1; i++) for (let j = 0; j < ZL.length - 1; j++) {
      const x0 = XL[i], x1 = XL[i + 1], z0 = ZL[j], z1 = ZL[j + 1];
      const hz0 = z0 === BZ ? BW / 2 : RW / 2, hz1 = z1 === BZ ? BW / 2 : RW / 2;
      const b = { i, j, x0: x0 + RW / 2, x1: x1 - RW / 2, z0: z0 + hz0, z1: z1 - hz1 };
      b.cx = (b.x0 + b.x1) / 2; b.cz = (b.z0 + b.z1) / 2; b.w = b.x1 - b.x0; b.d = b.z1 - b.z0;
      if (stadium(i, j)) continue;
      let bad = false; for (const [x, z] of [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1], [b.cx, b.cz]]) if (railBad(x, z, 26) || DS.nearRoad(x, z, 4)) bad = true;
      if (bad) continue;
      blocks.push(b);
    }
    // streets: full grid lines, skipping inside the stadium; boulevard wider
    for (const x of XL) { let z0 = x === -3200 ? 1250 : ZL[0]; for (const z1 of [...ZL.slice(1), ...(x === -2900 ? [2150] : [])]) { const mid = (z0 + z1) / 2; if (!(x > XL[0] && x < XL[2] && mid > ZL[5])) DS.street(d, x, z0 + RW / 2 + (z0 === BZ ? BW / 2 - RW / 2 : 0), x, z1 - RW / 2 - (z1 === BZ ? BW / 2 - RW / 2 : 0), RW); z0 = z1; } }
    for (const z of ZL) { const w = z === BZ ? BW : RW; let x0 = XL[0]; for (const x1 of [...XL.slice(1), ...(z === BZ ? [XL[XL.length - 1] + 50] : [])]) { const mid = (x0 + x1) / 2; if (!(z > ZL[5] && z < ZL[7] && mid < XL[2])) DS.street(d, x0 + RW / 2, z, x1 - RW / 2, z, w); x0 = x1; } }
    for (const x of XL) for (const z of ZL) { if (x > XL[0] && x < XL[2] && z > ZL[5] && z < ZL[7]) continue; const w = z === BZ ? BW : RW; DS.street(d, x - RW / 2, z, x + RW / 2, z, w, { cross: true, step: 16 }); }
    // boulevard median with palms
    for (let x = XL[0] - 40; x < XL[XL.length - 1] + 40; x += 20) { if (DS.nearRoad(x, BZ, 3)) continue; const y = ter(x, BZ); DS.box(d.vc, 20, 0.3, 4, x + 10, y, BZ, 0, '#8a8a84'); DS.box(d.vc, 19.4, 0.34, 3.4, x + 10, y, BZ, 0, '#5b7d3a'); DS.tree(1, x + 10, BZ, 0.9 + R() * 0.25, null, y + 0.3); }
    // ---- blocks
    const CAS = [['CASSINO ESTRELA', '#ffd23f'], ['OÁSIS DO SERTÃO', '#3dd9ff'], ['LUCKY 7', '#ff3d7f'], ['FLAMINGO', '#ff6ec7'], ['PALÁCIO DO SOL', '#ff8a3d'], ['MANDACARU', '#7dff6a'], ['GOLDEN JEGUE', '#ffe14d'], ['LUA CHEIA', '#c77dff'], ['SERTÃO ROYALE', '#4dffd2'], ['DIAMANTE', '#4da3ff']];
    let casI = 0;
    const neonCol = (hex) => { const c = new T.Color(hex); return '#' + c.getHexString(); };
    for (const b of blocks) {
      const y = ter(b.cx, b.cz), top = y + 0.22;
      DS.box(d.walk, b.w, 0.3, b.d, b.cx, y - 0.08, b.cz, 0, '#fff'); DS.pad(b.cx, b.cz, b.w, b.d, 0, top); DS.occMark(b.cx, b.cz, b.w + 4, b.d + 4);
      for (const [x, z, f] of [[b.cx - 20, b.z1 - 1.5, 0], [b.cx + 20, b.z0 + 1.5, Math.PI], [b.x1 - 1.5, b.cz, Math.PI / 2], [b.x0 + 1.5, b.cz, -Math.PI / 2]]) { DS.lamp(d, x, z, f, top); G.addCol(x - 0.15, x + 0.15, z - 0.15, z + 0.15, top + 8, false); }
      const onBlvd = (b.z1 + BW / 2 === BZ || b.z0 - BW / 2 === BZ) && b.i >= 2;
      if (onBlvd && casI < CAS.length) { // ------- casino
        const [name, nc] = CAS[casI++], face = b.z1 + BW / 2 === BZ ? 1 : -1, ry = face > 0 ? 0 : Math.PI;
        const w = b.w - 10, dd = b.d - 18, h = 16 + R() * 14, col = pick(['#f4e9d0', '#e8d5a8', '#f2f2f2', '#d9c7a0', '#efe3cf']);
        const cz = b.cz - face * 4;
        DS.bld(d, b.cx, top, cz, w, dd, h, 0, col, R() < 0.5 ? 6 : 1, R(), { par: true });
        if (R() < 0.55) { DS.bld(d, b.cx + rr(-10, 10), top, cz - face * 8, w * 0.45, dd * 0.45, h + 25 + R() * 35, 0, col, 2, R(), { par: true, noCol: true }); }
        const fz = cz + face * (dd / 2 + 0.3);
        DS.sign(d, name, { bg: '#0b0b12', fg: nc, neon: true, sub: '24 HORAS • SLOTS • ROLETA' }, b.cx, top + h - 7, fz, ry, 26, 6.5);
        // neon outlines
        const nn = neonCol(nc), n2 = neonCol(pick(['#ffffff', '#ffd23f', '#ff3d7f', '#3dd9ff']));
        DS.box(d.neon, w + 0.6, 0.35, 0.35, b.cx, top + h - 0.2, fz, 0, nn); DS.box(d.neon, w + 0.6, 0.3, 0.3, b.cx, top + 5.2, fz + face * 0.1, 0, n2);
        for (const sx of [-1, 1]) DS.box(d.neon, 0.35, h, 0.35, b.cx + sx * (w / 2 + 0.2), top, fz, 0, nn);
        for (let k = -2; k <= 2; k++) DS.box(d.neon, 0.25, h - 9, 0.25, b.cx + k * w / 6, top + 1, fz + face * 0.05, 0, k % 2 ? n2 : nn);
        // entrance canopy
        DS.box(d.vc, 20, 0.8, 8, b.cx, top + 4.4, fz + face * 4, 0, '#d4af37'); DS.box(d.neon, 20.2, 0.2, 8.2, b.cx, top + 4.3, fz + face * 4, 0, n2);
        for (const sx of [-9, 9]) DS.cyl(d.metal, 0.25, 0.25, 4.4, 8, b.cx + sx, top, fz + face * 7.5, '#d4af37');
        // pylon sign by the boulevard
        const px = b.cx + (casI % 2 ? -w / 2 + 6 : w / 2 - 6), pz = BZ - face * (BW / 2 + 2.5);
        DS.box(d.vc, 1.2, 20.5, 1.2, px, top, pz, 0, '#2a2a2a'); G.addCol(px - 0.7, px + 0.7, pz - 0.7, pz + 0.7, top + 20, false);
        DS.sign(d, name, { bg: '#0b0b12', fg: nc, neon: true, sub: 'CASSINO • HOTEL' }, px, top + 22, pz + face * 0.2, ry, 12, 3);
        DS.sign(d, name, { bg: '#0b0b12', fg: nc, neon: true, sub: 'CASSINO • HOTEL' }, px, top + 22, pz - face * 0.2, ry + Math.PI, 12, 3);
        DS.box(d.neon, 12.4, 0.25, 0.6, px, top + 23.55, pz, 0, nn); DS.box(d.neon, 12.4, 0.25, 0.6, px, top + 20.25, pz, 0, nn);
        DS.tree(1, b.cx - w / 2 + 3, fz + face * 7, 1); DS.tree(1, b.cx + w / 2 - 3, fz + face * 7, 1.05);
        continue;
      }
      if (b.i === 4 && b.j === 4 && DS.site) { DS.site(d, b.cx, b.cz, 0, 44, 30, 5, top, { name: 'CONSTRUTORA SERTÃO' }); continue; }
      if (b.i === 6 && b.j === 5) { // elevated water tower + square
        DS.picnic(d, b.cx + 18, b.cz + 14, top + 0.1, R() * 6); DS.picnic(d, b.cx - 20, b.cz - 16, top + 0.1, R() * 6);
        DS.box(d.vc, b.w - 6, 0.1, b.d - 6, b.cx, top, b.cz, 0, '#7d8a4a');
        for (const [sx, sz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) DS.beam(d.metalFar, b.cx + sx, top, b.cz + sz, b.cx + sx * 0.7, top + 26, b.cz + sz * 0.7, 0.6, '#ddd');
        DS.cyl(d.metalFar, 6, 6, 8, 16, b.cx, top + 26, b.cz, '#e9e9e4'); DS.cyl(d.metalFar, 0.5, 6.2, 2.5, 16, b.cx, top + 34, b.cz, '#c43b2b');
        G.addCol(b.cx - 5, b.cx + 5, b.cz - 5, b.cz + 5, top + 37, true);
        for (let k = 0; k < 10; k++) DS.tree(R() < 0.5 ? 1 : 0, b.cx + rr(-34, 34), b.cz + rr(-34, 34), 0.9, null, top);
        continue;
      }
      // ------- perimeter rows of low houses (platibanda facades)
      const tallish = Math.exp(-Math.pow(Math.hypot(b.cx + 3000, b.cz - 1610) / 320, 2));
      const sides = [[0, 1], [0, -1], [1, 0], [-1, 0]];
      for (const [sx, sz] of sides) {
        const SW = 4, along = sx ? b.d : b.w, inset = sx ? SW + 19.5 : SW, depth0 = 14;
        let t = -along / 2 + inset;
        while (t < along / 2 - inset - 5) {
          const lw = Math.min(along / 2 - inset - t, 7 + R() * 6), ld = depth0 + R() * 4;
          const fy = 1, ry = Math.atan2(sx, sz);
          const cxL = sx ? b.cx + sx * (b.w / 2 - ld / 2 - SW) : b.cx + t + lw / 2, czL = sx ? b.cz + t + lw / 2 : b.cz + sz * (b.d / 2 - ld / 2 - SW);
          const floors = R() < 0.15 + tallish * 0.4 ? 2 + ((R() * (1 + tallish * 4)) | 0) : 1 + (R() < 0.35 ? 1 : 0);
          const h = floors * 3.3 + 0.6, col = pick(WARM);
          DS.bld(d, cxL, top, czL, sx ? ld : lw - 0.15, sx ? lw - 0.15 : ld, h, 0, col, 5, R(), { par: 1.3 });
          if (R() < 0.25) d.roofs.push({ x: cxL, y: top + h, z: czL, w: sx ? ld : lw, h: 1.6, d: sx ? lw : ld, ry: 0, col: pick(['#b5532d', '#a8472a', '#c0643a']) });
          else if (R() < 0.5) d.tanks.push({ x: cxL, y: top + h, z: czL, s: 0.9 });
          faces.push({ x: sx ? b.cx + sx * (b.w / 2 - SW) : cxL, z: sx ? czL : b.cz + sz * (b.d / 2 - SW), ry, top, h, lw });
          t += lw;
        }
      }
      if (R() < 0.5) DS.tree(R() < 0.4 ? 1 : 0, b.cx + rr(-8, 8), b.cz + rr(-8, 8), 0.9, '#a3b06a', top);
    }
    // shops on facades (spread over the town)
    const want = [['gun', 'ARMAS DO SERTÃO'], ['bar', 'BAR DO CANGACEIRO'], ['conv', 'CONVENIÊNCIA SANTA LUZ'], ['oficina', 'AUTO CENTER SERTÃO'], ['bar', 'BOTECO SOL A SOL']];
    const used = [];
    for (const f of faces.sort(() => R() - 0.5)) { if (!want.length) break; if (f.lw < 6.5 || used.some((u) => Math.hypot(u.x - f.x, u.z - f.z) < 160)) continue; const [type, name] = want.shift(); DS.shop(d, type, name, f.x, f.z, f.top, f.ry); used.push(f); }
    // ---- stadium (Estádio do Sertão)
    { const sx = (XL[0] + XL[2]) / 2, sz = (ZL[5] + ZL[7]) / 2, y = ter(sx, sz) + 0.05, PL = 105, PW = 68;
      const c2 = G.cv(256, 384), g = c2.getContext('2d'); for (let k = 0; k < 384; k += 32) { g.fillStyle = (k / 32) % 2 ? '#3f8a35' : '#4a9a3e'; g.fillRect(0, k, 256, 32); }
      g.strokeStyle = '#f4f4f0'; g.lineWidth = 3; g.strokeRect(8, 8, 240, 368); g.beginPath(); g.moveTo(8, 192); g.lineTo(248, 192); g.stroke(); g.beginPath(); g.arc(128, 192, 34, 0, 7); g.stroke(); g.strokeRect(68, 8, 120, 55); g.strokeRect(68, 321, 120, 55);
      const pm = new T.Mesh(new T.PlaneGeometry(PW + 8, PL + 8).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), new T.MeshStandardMaterial({ map: G.tex(c2), roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 })); pm.position.set(sx, y + 0.06, sz); pm.receiveShadow = true; d.g.add(pm);
      DS.occMark(sx, sz, 200, 200);
      const tiers = 9, cA = '#e5e2da', cB = '#1d4e9e', cC = '#f2c200';
      for (const [ax, az, len, ry] of [[0, PW / 2 + 8, PL + 16, 0], [0, -PW / 2 - 8, PL + 16, Math.PI], [PL / 2 + 8, 0, PW + 16, Math.PI / 2], [-PL / 2 - 8, 0, PW + 16, -Math.PI / 2]]) {
        const nx = Math.sin(ry), nz = Math.cos(ry);
        for (let k = 0; k < tiers; k++) DS.box(d.vcFar, len, 1.1 + k * 1.05, 1.9, sx + ax + nx * k * 1.9, y, sz + az + nz * k * 1.9, ry, k === tiers - 1 ? cA : (k % 3 === 0 ? cC : cB));
        DS.box(d.vcFar, len, 2.5 + tiers * 1.05, 1.0, sx + ax + nx * (tiers * 1.9 + 0.5), y, sz + az + nz * (tiers * 1.9 + 0.5), ry, '#cfc8ba');
        const cx2 = sx + ax + nx * tiers * 0.95, cz2 = sz + az + nz * tiers * 0.95; DS.col(cx2, cz2, len, tiers * 1.9 + 1.5, ry, y + 12, y - 2);
      }
      DS.box(d.vcFar, PL + 20, 0.6, 14, sx, y + 17, sz + PW / 2 + 15, 0, '#f2f2f2');
      for (let k = -3; k <= 3; k++) DS.cyl(d.metal, 0.3, 0.3, 17, 8, sx + k * 18, y, sz + PW / 2 + 22, '#bbb');
      for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const x = sx + px * (PL / 2 + 28), z = sz + pz * (PW / 2 + 28); DS.cyl(d.metalFar, 0.45, 0.8, 36, 8, x, y, z, '#9a9a9a'); DS.box(d.metalFar, 6, 3.5, 1, x, y + 34, z, Math.atan2(-px, -pz), '#444'); DS.box(d.neon, 5.6, 3, 0.2, x - px * 0.4, y + 34.25, z - pz * 0.4, Math.atan2(-px, -pz), '#fffbe8'); G.addCol(x - 0.9, x + 0.9, z - 0.9, z + 0.9, y + 36, true); }
      for (const gz of [-1, 1]) { const zz = sz, xx = sx + gz * (PL / 2 + 0.5); for (const dz of [-3.66, 3.66]) DS.cyl(d.vc, 0.07, 0.07, 2.44, 6, xx, y, zz + dz, '#fff'); DS.beam(d.vc, xx, y + 2.44, zz - 3.66, xx, y + 2.44, zz + 3.66, 0.14, '#fff', true); }
      DS.sign(d, 'ESTÁDIO DO SERTÃO', { bg: '#1d4e9e', fg: '#f2c200', bd: '#f2c200' }, sx, y + 8.5, sz + PW / 2 + 8 + tiers * 1.9 + 1.1, 0, 22, 5.5);
    }
  } });

  // ======================================================================= AEROPORTO
  // diagonal runway (1.55 km) so it fits between the coast, the railway and the highways
  DS.builders.push({ name: 'aeroporto', label: 'Pintando a pista do aeroporto…', fn() {
    const d = DS.district('aeroporto', { far: true, farD: 3500, hide: 2200 });
    const L = Math.hypot(RWY.bx - RWY.ax, RWY.bz - RWY.az), DX = (RWY.bx - RWY.ax) / L, DZ = (RWY.bz - RWY.az) / L, NX = -DZ, NZ = DX, RY = Math.atan2(DX, DZ);
    d.cx = RWY.ax + DX * L / 2; d.cz = RWY.az + DZ * L / 2;
    const P = (t, o) => [RWY.ax + DX * t + NX * o, RWY.az + DZ * t + NZ * o];
    // runway texture: [0..0.25] threshold A, [0.25..0.75] 60 m body, [0.75..1] threshold B
    const cv = G.cv(256, 1024), g = cv.getContext('2d'), img = g.createImageData(256, 1024);
    for (let i = 0; i < img.data.length; i += 4) { const n = (Math.random() - 0.5) * 22; img.data[i] = img.data[i + 1] = 66 + n; img.data[i + 2] = 69 + n; img.data[i + 3] = 255; }
    g.putImageData(img, 0, 0); g.fillStyle = '#f0efe8';
    g.fillRect(6, 0, 4, 1024); g.fillRect(246, 0, 4, 1024);
    for (let y = 300; y < 740; y += 110) g.fillRect(124, y, 8, 60);
    for (const [y0, num, flip] of [[0, '05', false], [768, '23', true]]) {
      g.save(); g.translate(128, y0 + 128); if (flip) g.rotate(Math.PI);
      for (let k = 0; k < 8; k++) { const x = -110 + k * 28 + (k >= 4 ? 12 : 0); g.fillRect(x, -120, 14, 110); }
      g.font = '900 90px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(num, 0, 60); g.restore();
    }
    const rwMat = new T.MeshStandardMaterial({ map: G.tex(cv), roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const piece = (t0, t1, v0, v1, w, o = 0, list) => { // draped quad strip from t0..t1 along the runway
      const n = Math.max(1, Math.ceil((t1 - t0) / 15)), pos = [], uv = [];
      for (let i = 0; i < n; i++) {
        const ta = t0 + (t1 - t0) * i / n, tb = t0 + (t1 - t0) * (i + 1) / n, va = v0 + (v1 - v0) * i / n, vb = v0 + (v1 - v0) * (i + 1) / n;
        const q = [[ta, -w / 2, 0, va], [ta, w / 2, 1, va], [tb, -w / 2, 0, vb], [tb, w / 2, 1, vb]].map(([t, oo, u, v]) => { const [x, z] = P(t, o + oo); return [x, ter(x, z) + 0.14, z, u, v]; });
        for (const k of [0, 1, 2, 1, 3, 2]) { pos.push(q[k][0], q[k][1], q[k][2]); uv.push(q[k][3], q[k][4]); }
      }
      const gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); gg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); gg.computeVertexNormals();
      list.push(gg);
    };
    const rw = []; piece(0, 60, 0, 0.25, RWY.w, 0, rw); for (let t = 60; t < L - 60; t += 60) piece(t, Math.min(t + 60, L - 60), 0.25, 0.25 + 0.5 * Math.min(1, (L - 60 - t) / 60), RWY.w, 0, rw); piece(L - 60, L, 0.75, 1, RWY.w, 0, rw);
    const rwm = new T.Mesh(G.merge(rw), rwMat); rwm.receiveShadow = true; d.gf.add(rwm);
    DS.occMark(d.cx, d.cz, RWY.w + 30, L + 20, RY);
    // shoulders + taxiway + apron (plain concrete)
    const conc = []; piece(0, L, 0, 1, 8, RWY.w / 2 + 4, conc); piece(0, L, 0, 1, 8, -RWY.w / 2 - 4, conc);
    piece(80, L - 80, 0, 1, 23, 95, conc); for (const t of [120, 560, 1000, L - 120]) { const tt = Math.min(t, L - 100); const mid = []; const [x0, z0] = P(tt, RWY.w / 2), [x1, z1] = P(tt, 84); DS.street(d, x0, z0, x1, z1, 22, { lift: 0.13, skipRoads: false }); }
    for (const gg of conc) { const p = gg.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - 0.02); const uv = gg.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 16, p.getZ(i) / 16); }
    const apron = []; piece(640, 1080, 0, 1, 110, 160, apron); for (const gg of apron) { const uv = gg.attributes.uv, p = gg.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 16, p.getZ(i) / 16); }
    for (const gg of [...conc, ...apron]) d.plain.push(DS.colz(gg, '#fff'));
    DS.occMark(...P(860, 160), 120, 460, RY); DS.occMark(...P(L / 2, 95), 40, L, RY);
    // taxiway yellow centreline + runway edge lights
    for (let t = 90; t < L - 90; t += 6) { const [x, z] = P(t, 95); DS.box(d.vc, 0.3, 0.02, 3, x, ter(x, z) + 0.16, z, RY, '#f2c230'); }
    for (let t = 0; t <= L; t += 50) for (const s of [-1, 1]) { const [x, z] = P(t, s * (RWY.w / 2 + 1)); DS.box(d.neon, 0.4, 0.35, 0.4, x, ter(x, z) + 0.1, z, 0, t < 20 || t > L - 20 ? '#ff3b30' : '#fff4d6'); }
    for (let k = 1; k <= 6; k++) for (const end of [-1, 1]) { const t = end < 0 ? -k * 30 : L + k * 30; for (let s = -2; s <= 2; s++) { const [x, z] = P(t, s * 3); DS.box(d.neon, 0.5, 0.5, 0.5, x, ter(x, z) + 0.8, z, 0, '#ffd27a'); } }
    // ---------------- terminal (landside faces +N)
    const tT = 860, oT = 232, [tx, tz] = P(tT, oT), ty = ter(tx, tz);
    DS.bld(d, tx, ty, tz, 250, 36, 15, RY + Math.PI / 2, '#dfe3e6', 1, 0.5, { par: 1.2 });
    DS.box(d.vcFar, 262, 0.8, 48, tx, ty + 15, tz, RY + Math.PI / 2, '#f4f4f2');
    for (let k = -4; k <= 4; k++) { const [x, z] = P(tT + k * 26, oT + 26); DS.cyl(d.vc, 0.4, 0.4, 15, 8, x, ter(x, z), z, '#eee'); }
    for (const k of [-90, -30, 30, 90]) { const [x0, z0] = P(tT + k, oT - 18), [x1, z1] = P(tT + k, oT - 48); const y = ter(x0, z0) + 4.2; DS.beam(d.vc, x0, y + 1.5, z0, x1, y + 1.5, z1, 3.2, '#cfd3d6'); DS.cyl(d.vc, 0.5, 0.5, 4.2, 8, x1, y - 4.2, z1, '#888'); }
    DS.sign(d, 'AEROPORTO INTERNACIONAL', { bg: '#0f3d6e', fg: '#ffffff', bd: '#ffffff', sub: 'SOLMAR • PORTO BRAVO • SANTA LUZ' }, ...((p) => [p[0], ty + 17.8, p[1]])(P(tT, oT + 24.5)), Math.atan2(NX, NZ), 34, 8.5);
    // parking lot + landside road
    { const [px, pz] = P(1010, 232); const py = ter(px, pz); const gg = []; piece(950, 1080, 0, 1, 70, 232, gg); for (const q of gg) { const uv = q.attributes.uv, p = q.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 16, p.getZ(i) / 16); d.plain.push(DS.colz(q, '#fff')); }
      for (let t = 960; t < 1075; t += 3) for (const o of [205, 222, 242, 259]) { if (R() < 0.45) continue; const [x, z] = P(t, o); DS.box(d.vc, 1.8, 1.4, 4.4, x, ter(x, z) + 0.1, z, RY + Math.PI / 2, pick(['#c0c0c0', '#1a1a1a', '#f2f2f2', '#8b1a1a', '#1f3f7a', '#5a5a5a'])); }
      const [ax, az] = P(860, 275), [bx, bz] = P(1080, 275); DS.street(d, ax, az, bx, bz, 12, { skipRoads: false }); }
    // ---------------- control tower + hangars (−N side, where Rodovia Oeste arrives)
    { const [x, z] = P(1000, -95), y = ter(x, z); DS.cyl(d.vcFar, 3.2, 4.2, 42, 12, x, y, z, '#e9e7e2'); DS.cyl(d.vcFar, 5.8, 4.6, 1.5, 12, x, y + 42, z, '#d8d6d0'); DS.cyl(d.glass, 6.2, 5.8, 4.6, 12, x, y + 43.5, z, '#3c5a6e'); DS.cyl(d.vcFar, 6.6, 6.6, 0.8, 12, x, y + 48.1, z, '#f2f2f2'); DS.cyl(d.metalFar, 0.15, 0.15, 6, 4, x, y + 48.9, z, '#999'); DS.box(d.neon, 0.5, 0.5, 0.5, x, y + 54.9, z, 0, '#ff2a2a'); G.addCol(x - 4.2, x + 4.2, z - 4.2, z + 4.2, y + 49, true); DS.occMark(x, z, 14, 14); }
    for (const [t, o, r, len, col] of [[350, -140, 18, 60, '#a9b1b6'], [440, -140, 18, 60, '#a9b1b6'], [545, -150, 22, 70, '#d5d8da'], [640, -118, 10, 36, '#c4c9cc']]) {
      const [x, z] = P(t, o), y = ter(x, z), ry = RY - Math.PI / 2;
      const cyl = DS.colz(new T.CylinderGeometry(r, r, len, 18, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), col); DS.xf(cyl, x, y, z, ry); d.metalFar.push(cyl);
      for (const e of [-1, 1]) { const wall = DS.colz(new T.CircleGeometry(r, 18, 0, Math.PI), e > 0 ? '#6d7479' : col); if (e < 0) wall.rotateY(Math.PI); wall.translate(0, 0, e * len / 2); DS.xf(wall, x, y, z, ry); d.metal.push(wall); }
      DS.box(d.vc, r * 1.6, r * 0.75, 0.3, ...((p) => [p[0], y, p[1]])(P(t, o + len / 2 + 0.2)), ry, '#3b3f42');
      DS.col(x, z, r * 2, len, ry, y + r, y - 2); DS.occMark(x, z, r * 2 + 8, len + 8, ry);
    }
    // ---------------- parked planes
    const plane = (L2, x, z, ry, big, tail) => {
      const y = ter(x, z), S = big ? 1 : 0.32, parts = [], W = '#f4f5f6';
      const f = DS.colz(new T.CylinderGeometry(2 * S, 2 * S, 30 * S, 12).rotateX(Math.PI / 2).translate(0, 3.6 * S + 1.2, 0), W); parts.push(f);
      parts.push(DS.colz(new T.SphereGeometry(2 * S, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 1.8).translate(0, 3.6 * S + 1.2, 15 * S), W));
      parts.push(DS.colz(new T.CylinderGeometry(2 * S, 0.45 * S, 9 * S, 12).rotateX(Math.PI / 2).translate(0, 3.6 * S + 1.2 + 0.6 * S, -19.5 * S), W));
      for (const s of [-1, 1]) {
        parts.push(DS.colz(new T.BoxGeometry(17 * S, 0.5 * S, 5.5 * S).translate(s * 8.5 * S, 0, 0).rotateY(s * 0.42).translate(s * 1.5 * S, 2.6 * S + 1.2, -1 * S), W));
        if (big) parts.push(DS.colz(new T.CylinderGeometry(1.1, 1.0, 4.2, 10).rotateX(Math.PI / 2).translate(s * 6, 1.9, 1.5), '#b9bcc0'));
        parts.push(DS.colz(new T.BoxGeometry(6 * S, 0.3 * S, 2.6 * S).translate(s * 3 * S, 0, 0).rotateY(s * 0.4).translate(s * 0.5 * S, 3.9 * S + 1.2, -21.5 * S), W));
      }
      parts.push(DS.colz(new T.BoxGeometry(0.4 * S, 6.5 * S, 5 * S).translate(0, 3.25 * S, 0).rotateX(-0.45).translate(0, 4.6 * S + 1.2, -21 * S), tail));
      parts.push(DS.colz(new T.BoxGeometry(0.3 * S, 0.9 * S, 30 * S).translate(2 * S + 0.02, 3.9 * S + 1.2, 0), '#22323f'));
      parts.push(DS.colz(new T.BoxGeometry(0.3 * S, 0.9 * S, 30 * S).translate(-2 * S - 0.02, 3.9 * S + 1.2, 0), '#22323f'));
      for (const [gx, gz] of [[0, 11], [-2.6, -2], [2.6, -2]]) parts.push(DS.colz(new T.CylinderGeometry(0.12 * S + 0.08, 0.12 * S + 0.08, 1.4 + 1.6 * S, 6).translate(gx * S, (1.4 + 1.6 * S) / 2, gz * S), '#333'));
      for (const p of parts) { DS.xf(p, x, y, z, ry); L2.push(p); }
      DS.col(x, z, 6 * S + 1, 40 * S, ry, y + 6 * S + 2, y - 1); DS.col(x, z, 34 * S, 6 * S, ry, y + 4 * S + 1.5, y);
    };
    for (const [t, o, c] of [[770, 115, '#1d4e9e'], [890, 115, '#0a7d3b'], [1010, 120, '#c8102e']]) { const [x, z] = P(t, o + 52); plane(d.vcFar, x, z, RY + Math.PI / 2 + Math.PI, true, c); }
    for (const [t, o] of [[700, -110], [690, -95]]) { const [x, z] = P(t, o); plane(d.vc, x, z, RY + 0.4, false, '#e07a1f'); }
    // fence along the airside boundary (sparse)
    for (let t = 0; t < L; t += 60) for (const s of [-1, 1]) { const o = s < 0 ? -205 : 290, [x, z] = P(t, o); if (DS.nearRoad(x, z, 6)) continue; const y = ter(x, z), [x2, z2] = P(t + 60, o), y2 = ter(x2, z2); const fg = new T.PlaneGeometry(60, 2.6), uv = fg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 20, uv.getY(i)); fg.translate(30, 1.3, 0); const pp = fg.attributes.position; for (let i = 0; i < pp.count; i++) pp.setY(i, pp.getY(i) + (pp.getX(i) / 60) * (y2 - y)); fg.rotateY(RY - Math.PI / 2); fg.translate(x, y, z); d.fence.push(fg); }
    DS.shop(d, 'conv', 'CONVENIÊNCIA AEROPORTO', ...((p) => [p[0], p[1]])(P(tT + 110, oT + 18.2)), ty, Math.atan2(NX, NZ));
  } });

  // ======================================================================= BASE MILITAR
  DS.builders.push({ name: 'base', label: 'Montando a base militar…', fn() {
    const d = DS.district('base'), zn = d.zn, y = ter(d.cx, d.cz);
    const OL = '#55603a', OL2 = '#6b7446', SAND = '#c9b98a';
    const fx0 = zn.x0 + 10, fx1 = zn.x1 - 10, fz0 = zn.z0 + 10, fz1 = zn.z1 - 10, GX = -2750, GH = 16;
    const fence = (ax, az, bx, bz) => { const L = Math.hypot(bx - ax, bz - az); if (L < 1) return; const fg = new T.PlaneGeometry(L, 3.4), uv = fg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * L / 3, uv.getY(i)); fg.translate(L / 2, 1.7, 0); fg.rotateY(-Math.atan2(bz - az, bx - ax)); fg.translate(ax, ter(ax, az), az); d.fence.push(fg);
      for (let t = 0; t <= L; t += 6) { const x = ax + (bx - ax) * t / L, z = az + (bz - az) * t / L; DS.box(d.metal, 0.12, 3.8, 0.12, x, ter(x, z), z, 0, '#777'); }
      G.addCol(Math.min(ax, bx) - 0.2, Math.max(ax, bx) + 0.2, Math.min(az, bz) - 0.2, Math.max(az, bz) + 0.2, y + 3.6, false); };
    fence(fx0, fz0, GX - GH, fz0); fence(GX + GH, fz0, fx1, fz0); fence(fx1, fz0, fx1, fz1); fence(fx1, fz1, fx0, fz1); fence(fx0, fz1, fx0, fz0);
    DS.occMark(d.cx, d.cz, zn.x1 - zn.x0, zn.z1 - zn.z0);
    // gate: booth + boom barrier + sign
    DS.bld(d, GX - GH - 4, y, fz0 + 4, 4, 4, 3, 0, '#e9e4d4', 5, 0.3, { par: true });
    DS.box(d.vc, GH * 1.6, 0.18, 0.18, GX - 2, y + 1.1, fz0 - 1, 0, '#d62d20'); for (let k = 0; k < 6; k++) DS.box(d.vc, 1.2, 0.2, 0.2, GX - GH + 2 + k * 4.4, y + 1.1, fz0 - 1, 0, '#f4f4f4');
    for (const s of [-1, 1]) DS.box(d.vc, 1.5, 4.5, 1.5, GX + s * GH, y, fz0, 0, SAND);
    DS.sign(d, 'BASE MILITAR', { bg: '#2f3b1f', fg: '#f2c200', bd: '#f2c200', sub: 'ÁREA RESTRITA • PROIBIDA A ENTRADA' }, GX, y + 6.5, fz0 - 0.8, Math.PI, 12, 3);
    DS.box(d.vc, 13, 1, 0.4, GX, y + 4.5, fz0 - 0.5, 0, '#444');
    // watchtowers
    const tower = (x, z) => { const ty = ter(x, z); for (const [sx, sz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) DS.beam(d.vc, x + sx, ty, z + sz, x + sx * 0.8, ty + 8, z + sz * 0.8, 0.3, '#6a5a44'); DS.box(d.vc, 3.6, 2.4, 3.6, x, ty + 8, z, 0, OL2); DS.box(d.glass, 3.7, 0.9, 3.7, x, ty + 9.1, z, 0, '#223'); DS.box(d.vc, 4.4, 0.3, 4.4, x, ty + 10.6, z, 0, OL); G.addCol(x - 2, x + 2, z - 2, z + 2, ty + 11, true); };
    tower(fx0 + 3, fz0 + 3); tower(fx1 - 3, fz0 + 3); tower(fx0 + 3, fz1 - 3); tower(fx1 - 3, fz1 - 3); tower(GX + GH + 5, fz0 + 6); tower((fx0 + fx1) / 2 + 60, fz1 - 3);
    // internal roads
    DS.street(d, GX, fz0 - 6, GX, fz1 - 40, 10, { skipRoads: false }); DS.street(d, fx0 + 30, 2600, fx1 - 30, 2600, 10, { skipRoads: false });
    // barracks
    for (let k = 0; k < 6; k++) { const x = -2905 + (k % 3) * 48, z = 2650 + ((k / 3) | 0) * 40; DS.bld(d, x, y, z, 40, 12, 4.5, 0, SAND, 5, R()); d.roofs.push({ x, y: y + 4.5, z, w: 13, h: 2, d: 41, ry: Math.PI / 2, col: '#4f5a35' }); }
    DS.bld(d, -2905 + 48, y, 2560, 60, 18, 8, 0, '#d8cfae', 0, 0.5, { par: true }); // HQ
    DS.sign(d, 'COMANDO', { bg: '#2f3b1f', fg: '#ffffff' }, -2905 + 48, y + 5.5, 2560 + 9.2, 0, 8, 2);
    // hangars (olive)
    for (const [x, z] of [[-2580, 2500], [-2580, 2580]]) { const r = 15, len = 55, ry = Math.PI / 2;
      const cyl = DS.colz(new T.CylinderGeometry(r, r, len, 18, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), OL); DS.xf(cyl, x, y, z, ry); d.metal.push(cyl);
      for (const e of [-1, 1]) { const wall = DS.colz(new T.CircleGeometry(r, 18, 0, Math.PI), e > 0 ? '#3f472a' : OL); if (e < 0) wall.rotateY(Math.PI); wall.translate(0, 0, e * len / 2); DS.xf(wall, x, y, z, ry); d.metal.push(wall); }
      DS.col(x, z, r * 2, len, ry, y + r, y - 2); }
    // helipad + helicopter
    { const hx = -2540, hz = 2700; DS.cyl(d.vc, 13, 13, 0.25, 24, hx, y, hz, '#5d5d5a'); DS.cyl(d.vc, 11, 11, 0.27, 24, hx, y, hz, '#f2c200'); DS.cyl(d.vc, 10.4, 10.4, 0.29, 24, hx, y, hz, '#5d5d5a');
      DS.box(d.vc, 1.2, 0.05, 8, hx - 2.6, y + 0.29, hz, 0, '#fff'); DS.box(d.vc, 1.2, 0.05, 8, hx + 2.6, y + 0.29, hz, 0, '#fff'); DS.box(d.vc, 4, 0.05, 1.2, hx, y + 0.29, hz, 0, '#fff');
      const H2 = d.vc, hy = y + 0.3, hx2 = hx + 22; const body = DS.colz(new T.SphereGeometry(1.6, 10, 8).scale(1, 0.95, 2.1).translate(0, 1.9, 0), OL); DS.xf(body, hx2, hy, hz, 0.3); H2.push(body);
      DS.beam(H2, hx2 - Math.sin(0.3) * 2.5, hy + 2.2, hz - Math.cos(0.3) * 2.5, hx2 - Math.sin(0.3) * 9, hy + 2.6, hz - Math.cos(0.3) * 9, 0.5, OL);
      for (const a of [0.3, 0.3 + Math.PI / 2]) DS.beam(H2, hx2 - Math.sin(a) * 6, hy + 3.6, hz - Math.cos(a) * 6, hx2 + Math.sin(a) * 6, hy + 3.6, hz + Math.cos(a) * 6, 0.25, '#222');
      for (const s of [-1, 1]) DS.box(H2, 0.15, 0.15, 3.6, hx2 + Math.cos(0.3) * s * 1.1, hy, hz - Math.sin(0.3) * s * 1.1, 0.3, '#222');
      G.addCol(hx2 - 2, hx2 + 2, hz - 3, hz + 3, hy + 3, false); }
    // vehicles: trucks + tanks
    const truck = (x, z, ry) => { const ty = ter(x, z); DS.box(d.vc, 2.5, 2.6, 2.4, x + Math.sin(ry) * 3, ty + 0.6, z + Math.cos(ry) * 3, ry, OL); DS.box(d.vc, 2.6, 2.4, 5.2, x - Math.sin(ry) * 1.2, ty + 1.0, z - Math.cos(ry) * 1.2, ry, OL2); for (const [u, v] of [[-1.2, 3], [1.2, 3], [-1.2, -0.5], [1.2, -0.5], [-1.2, -2.6], [1.2, -2.6]]) DS.cyl(d.vc, 0.55, 0.55, 0.4, 10, x + Math.cos(ry) * u + Math.sin(ry) * v, ty + 0.55, z - Math.sin(ry) * u + Math.cos(ry) * v, '#1c1c1c', 0, Math.PI / 2, ry); DS.col(x, z, 2.6, 8, ry, ty + 3.5, ty - 1); };
    const tank = (x, z, ry) => { const ty = ter(x, z); DS.box(d.vc, 3.4, 1.4, 7, x, ty + 0.4, z, ry, OL); DS.box(d.vc, 3.6, 0.9, 6.6, x, ty, z, ry, '#2a2a22'); DS.box(d.vc, 2.4, 0.9, 3, x, ty + 1.8, z, ry, OL2); DS.beam(d.vc, x, ty + 2.2, z, x + Math.sin(ry) * 6.5, ty + 2.3, z + Math.cos(ry) * 6.5, 0.22, '#3a3f2a', true); DS.col(x, z, 3.6, 7, ry, ty + 2.8, ty - 1); };
    for (let k = 0; k < 5; k++) truck(-2780 + k * 7, 2520, Math.PI); tank(-2690, 2700, 0.2); tank(-2680, 2730, -0.3); tank(-2660, 2690, 1.2);
    // flag
    { const fxp = -2857, fzp = 2600 + 14; DS.cyl(d.metal, 0.12, 0.16, 14, 8, fxp, y, fzp, '#ddd'); DS.flag(d, fxp + 2.1, y + 12.2, fzp, 0, 4); }
    DS.box(d.vc, 26, 0.06, 26, -2857, y + 0.05, 2580, 0, '#5d5d5a');
  } });
})();

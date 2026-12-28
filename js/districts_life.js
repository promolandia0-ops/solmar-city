// ============================================================================
// SOLMAR CITY — districts_life.js (owner: Agente Mapa)
// Life in the new districts (everything spawns only near the player, GTA style):
//  * construction sites (DS.site): concrete frame, scaffolding, tower crane with a
//    slowly turning jib, caçambas, wood/brick piles, tapume fence + sign, and pairs
//    of pedreiros (hard hat + orange vest) carrying planks into the building in a loop
//  * botecos: people sitting at the plastic tables drinking beer, some smoking
//    (glowing tip + smoke puffs)
//  * picnics (DS.picnic): blanket + basket, parents sitting, kids running around
//  * gangs in the favela / Vila Operária: groups hanging at corners; they pull guns
//    (G.Combat.armPed) when the player aims at / shoots near / hurts them
//  * farm animals: cows (Holstein / Nelore), horses, pigs, chickens with procedural
//    leg swing + grazing in a vertex shader, shown only within ~400 m
// Bodies come from a small pool of G.People characters (created after people.js).
// ============================================================================
(function () {
  const G = window.G, T = G.T, DS = G.Dist;
  const R = () => DS.R(), pick = (a) => DS.pick(a), rr = (a, b) => DS.rr(a, b);
  const ter = (x, z) => G.terrain(x, z);
  const rnd = Math.random;
  DS.cranes = [];

  // ======================================================================= CONSTRUCTION SITE
  // (cx,cz) centre of the building frame, ry rotation, w×dd frame footprint, floors, y = ground level
  DS.site = (d, cx, cz, ry, w, dd, floors, y, o = {}) => {
    const c = Math.cos(ry), s = Math.sin(ry), at = (u, v) => [cx + u * c + v * s, cz - u * s + v * c];
    const FW = w + 16, FD = dd + 20, fc = at(0, 1), [lo, hi] = DS.footH(fc[0], fc[1], FW, FD, ry), top = Math.max(y, hi + 0.05);
    DS.box(d.walk, FW, top - lo + 1.5, FD, fc[0], lo - 1.5, fc[1], ry, '#fff'); DS.pad(fc[0], fc[1], FW, FD, ry, top); DS.occMark(fc[0], fc[1], FW + 2, FD + 2, ry);
    const CONC = '#b9b4a9', CONC2 = '#a8a397';
    // frame: ground slab, columns, floor slabs, rebar on the top floor
    DS.box(d.vc, w + 1, 0.3, dd + 1, cx, top, cz, ry, CONC2);
    const nu = Math.max(2, Math.round(w / 5.5)), nv = Math.max(2, Math.round(dd / 5.5)), FH = 3.2;
    const colU = [...Array(nu + 1).keys()].map((k) => -w / 2 + 0.3 + k * (w - 0.6) / nu), colV = [...Array(nv + 1).keys()].map((k) => -dd / 2 + 0.3 + k * (dd - 0.6) / nv);
    for (const u of colU) for (const v of colV) {
      const [x, z] = at(u, v), fl = (u === colU[colU.length - 1] && v < 0) ? floors - 1 : floors;
      DS.box(d.vcFar, 0.5, fl * FH, 0.5, x, top + 0.3, z, ry, CONC); G.addCol(x - 0.32, x + 0.32, z - 0.32, z + 0.32, top + fl * FH, true, top - 1);
      DS.box(d.metal, 0.05, 1.2, 0.05, x + 0.1, top + 0.3 + fl * FH, z, ry, '#5a3d2b'); DS.box(d.metal, 0.05, 1.0, 0.05, x - 0.1, top + 0.3 + fl * FH, z + 0.1, ry, '#5a3d2b');
    }
    for (let f = 1; f <= floors; f++) { const part = f === floors ? 0.65 : 1; const [x, z] = at(0, -dd * (1 - part) / 2); DS.box(d.vcFar, w + 0.6, 0.3, dd * part + 0.6, x, top + 0.3 + f * FH - 0.3, z, ry, f % 2 ? CONC : CONC2); }
    // a few brick infill walls on the lower floors
    for (let f = 0; f < Math.min(2, floors - 1); f++) for (const u of [colU[0], colU[colU.length - 1]]) { const [x, z] = at(u, 0); DS.box(d.vc, 0.2, FH - 0.3, dd - 0.8, x, top + 0.3 + f * FH, z, ry, '#b5532d'); }
    // scaffolding on the -v face (street side opposite the gate) with green safety net
    for (let k = 0; k <= Math.round(w / 2); k++) { const u = -w / 2 + k * 2; for (const off of [1.1, 2.3]) { const [x, z] = at(u, -dd / 2 - off); DS.box(d.metal, 0.06, floors * FH + 1, 0.06, x, top, z, ry, '#9aa0a6'); } }
    for (let f = 1; f <= floors; f++) { for (const off of [1.1, 2.3]) { const [ax, az] = at(-w / 2, -dd / 2 - off), [bx, bz] = at(w / 2, -dd / 2 - off); DS.beam(d.metal, ax, top + f * FH, az, bx, top + f * FH, bz, 0.06, '#9aa0a6'); } const [px, pz] = at(0, -dd / 2 - 1.7); DS.box(d.vc, w, 0.05, 1.2, px, top + f * FH - 0.05, pz, ry, '#a07a4a'); }
    { const [nx, nz] = at(0, -dd / 2 - 2.45); DS.box(d.vc, w, floors * FH * 0.55, 0.03, nx, top + floors * FH * 0.45, nz, ry, '#2f6b3a'); }
    // tapume fence with gate (+v side) and sign
    const fence = [[-FW / 2, -FD / 2 + 1, FW / 2, -FD / 2 + 1], [FW / 2, -FD / 2 + 1, FW / 2, FD / 2 + 1], [-FW / 2, FD / 2 + 1, -FW / 2, -FD / 2 + 1], [-FW / 2, FD / 2 + 1, -4, FD / 2 + 1], [4, FD / 2 + 1, FW / 2, FD / 2 + 1]];
    for (const [u0, v0, u1, v1] of fence) { const [ax, az] = at(u0, v0), [bx, bz] = at(u1, v1), L = Math.hypot(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2, r2 = ry + (Math.abs(u1 - u0) > 0.1 ? 0 : Math.PI / 2); DS.box(d.vc, L, 2.2, 0.08, mx, top, mz, r2, '#2c5d8a'); DS.box(d.vc, L, 0.25, 0.09, mx, top + 1.5, mz, r2, '#f2f2f2'); DS.col(mx, mz, L, 0.3, r2, top + 2.2, top - 2); }
    { const [sx, sz] = at(-FW / 2 + 9, FD / 2 + 1.06); DS.sign(d, o.name || 'CONSTRUTORA SOLMAR', { bg: '#f2b705', fg: '#111111', bd: '#111111', sub: 'OBRA • USO OBRIGATÓRIO DE EPI' }, sx, top + 1.25, sz, ry, 6, 1.5); }
    // caçambas (open dumpsters) with rubble
    for (const [u, v, col] of [[w / 2 + 4, dd / 2 + 6, '#e07a1f'], [w / 2 + 4, dd / 2 + 1.5, '#d9b300']]) {
      const [x, z] = at(u, v), L = d.vc, r2 = ry + Math.PI / 2;
      DS.box(L, 3.6, 0.15, 1.7, x, top, z, r2, col);
      for (const sd of [-1, 1]) { const [px, pz] = [x + Math.cos(r2) * 0 + Math.sin(r2) * sd * 0.82, z + Math.cos(r2) * sd * 0.82]; DS.box(L, 3.6, 1.1, 0.08, px, top + 0.1, pz, r2, col); }
      for (const sd of [-1, 1]) { const px = x + Math.cos(r2) * sd * 1.8, pz = z - Math.sin(r2) * sd * 1.8; DS.box(L, 0.08, 1.1, 1.7, px, top + 0.1, pz, r2, col); }
      DS.box(L, 3.2, 0.7, 1.4, x, top + 0.2, z, r2, '#7a6650'); DS.box(L, 1.2, 0.3, 0.9, x + 0.5, top + 0.85, z, r2 + 0.4, '#9a8a74');
      DS.col(x, z, 1.8, 3.7, ry, top + 1.2, top - 1);
    }
    // wood pile (planks the workers carry), bricks, sand, betoneira
    const pileUV = [-w / 2 + 3, dd / 2 + 6], [pX, pZ] = at(...pileUV);
    for (let l = 0; l < 4; l++) for (let k = 0; k < 6; k++) { const [x, z] = at(pileUV[0] - 1.25 + k * 0.5, pileUV[1]); DS.box(d.vc, 0.22, 0.06, 2.6, x, top + l * 0.07, z, ry, k % 2 ? '#b98b5a' : '#a77a4a'); }
    G.addCol(pX - 1.3, pX + 1.3, pZ - 1.3, pZ + 1.3, top + 0.3, false);
    for (let k = 0; k < 3; k++) { const [x, z] = at(-w / 2 + 7 + k * 1.3, dd / 2 + 7.5); DS.box(d.vc, 1.1, 0.12, 1.1, x, top, z, ry, '#8a6a45'); DS.box(d.vc, 1.0, 0.8, 1.0, x, top + 0.12, z, ry, '#b5532d'); G.addCol(x - 0.55, x + 0.55, z - 0.55, z + 0.55, top + 0.9, false); }
    { const [x, z] = at(w / 2 - 2, dd / 2 + 7); DS.cyl(d.vc, 0, 1.8, 1.3, 9, x, top, z, '#d9c38a'); }
    { const [x, z] = at(2, dd / 2 + 7); DS.cyl(d.vc, 0.45, 0.6, 1.0, 10, x, top + 0.8, z, '#e07a1f', 0.6, 0, ry); DS.box(d.vc, 0.9, 0.8, 0.12, x, top, z, ry, '#333'); G.addCol(x - 0.7, x + 0.7, z - 0.7, z + 0.7, top + 1.6, false); }
    // tower crane (mast static, jib turning slowly)
    if (o.crane !== false) {
      const [mx, mz] = at(w / 2 + 5, -dd / 2 - 5), H = floors * FH + 16, YC = '#f2c200';
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) DS.box(d.metalFar, 0.2, H, 0.2, mx + a * 0.9, top, mz + b * 0.9, 0, YC);
      for (let hh = 2; hh < H; hh += 2.5) { for (const [a0, b0, a1, b1] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) DS.beam(d.metalFar, mx + a0 * 0.9, top + hh, mz + b0 * 0.9, mx + a1 * 0.9, top + hh + 2.5, mz + b1 * 0.9, 0.08, YC); }
      DS.box(d.vc, 4, 1, 4, mx, top, mz, 0, '#777'); G.addCol(mx - 1.2, mx + 1.2, mz - 1.2, mz + 1.2, top + H, true, top - 1);
      const jl = []; // jib assembly, local coordinates around the slewing ring
      DS.box(jl, 2.2, 2.4, 2.4, 0, 0, 0.4, 0, '#e8e6e0'); DS.box(jl, 1.4, 1.4, 1.4, 1.2, 0.5, 1.6, 0, '#2b3a4a');
      DS.beam(jl, -0.6, 1.4, 0, -0.6, 1.4, 34, 0.25, YC); DS.beam(jl, 0.6, 1.4, 0, 0.6, 1.4, 34, 0.25, YC); DS.beam(jl, 0, 2.6, 0, 0, 2.6, 34, 0.2, YC);
      for (let z = 0; z < 34; z += 2) { DS.beam(jl, -0.6, 1.4, z, 0, 2.6, z + 1, 0.06, YC); DS.beam(jl, 0.6, 1.4, z, 0, 2.6, z + 1, 0.06, YC); }
      DS.box(jl, 1.4, 0.5, 11, 0, 1.2, -6, 0, YC); DS.box(jl, 1.8, 1.8, 2.4, 0, 0.3, -10.5, 0, '#8a8a84');
      DS.box(jl, 0.3, 6, 0.3, 0, 1.4, 0, 0, YC); DS.beam(jl, 0, 7.4, 0, 0, 2.6, 26, 0.05, '#ccc', true); DS.beam(jl, 0, 7.4, 0, 0, 1.6, -11, 0.05, '#ccc', true);
      DS.box(jl, 1.2, 0.6, 1.6, 0, 0.9, 20, 0, '#555'); DS.beam(jl, 0, 0.9, 20, 0, -H + 8, 20, 0.03, '#222', true); DS.box(jl, 0.6, 0.5, 0.6, 0, -H + 7.5, 20, 0, '#d62d20');
      const jm = DS.mesh(d.g, [], null); void jm;
      const gj = G.merge(jl); const mesh = new T.Mesh(gj, DS.mat.metal || new T.MeshStandardMaterial({ vertexColors: true })); mesh.castShadow = true; mesh.position.set(mx, top + H, mz); mesh.rotation.y = rnd() * 6.28; (d.gf || d.g).add(mesh);
      DS.cranes.push({ mesh, sp: (0.05 + rnd() * 0.05) * (rnd() < 0.5 ? -1 : 1), t: rnd() * 10 });
    }
    // worker route (pile → bay entrance → inside → back)
    const bay = colU[0] + (colU[1] - colU[0]) / 2, door = at(bay, dd / 2 + 1.0), drop = at(bay + 1, dd / 2 - 4), back = at(bay, dd / 2 - 1.5);
    const pickSpot = at(pileUV[0], pileUV[1] - 1.8), dir = Math.atan2(door[0] - pickSpot[0], door[1] - pickSpot[1]);
    DS.life.push({ type: 'site', pile: pickSpot, door, inside: back, drop, y: top, perp: [Math.cos(dir), -Math.sin(dir)], x: cx, z: cz, ry });
    DS.box(d.vc, 2.6, 0.06, 0.6, drop[0], top + 0.3, drop[1], ry, '#a77a4a'); // planks already dropped inside
  };

  // ======================================================================= PICNIC
  DS.picnic = (d, x, z, y0, ry) => {
    const c = Math.cos(ry), s = Math.sin(ry), [lo, hi] = DS.footH(x, z, 3.6, 3.2, ry), y = Math.max(hi + 0.06, y0 + 0.02);
    DS.box(d.vc, 3.6, y - lo + 0.5, 3.2, x, lo - 0.5, z, ry, '#8b6b4a'); DS.pad(x, z, 3.6, 3.2, ry, y); // wooden deck
    for (let k = -1; k <= 1; k++) DS.box(d.vc, 3.62, 0.01, 0.04, x + s * k * 1.05, y, z + c * k * 1.05, ry, '#6b4f34');
    DS.box(d.vc, 2.4, 0.02, 2.0, x, y, z, ry, '#d62d20');
    for (let k = -2; k <= 2; k += 2) DS.box(d.vc, 0.32, 0.025, 2.0, x + c * k * 0.4, y, z - s * k * 0.4, ry, '#f4f4f0');
    for (let k = -1; k <= 1; k += 2) DS.box(d.vc, 2.4, 0.026, 0.3, x + s * k * 0.45, y, z + c * k * 0.45, ry, '#f4f4f0');
    DS.box(d.vc, 0.5, 0.3, 0.34, x + c * 0.8, y, z - s * 0.8, ry, '#9a6a3a'); DS.beam(d.vc, x + c * 0.6, y + 0.3, z - s * 0.6, x + c * 1.0, y + 0.3, z - s * 1.0, 0.03, '#6b4a2a');
    DS.cyl(d.vc, 0.05, 0.05, 0.25, 8, x - c * 0.3, y, z + s * 0.3, '#2e8b57'); DS.cyl(d.vc, 0.14, 0.12, 0.05, 10, x + s * 0.2, y, z + c * 0.2, '#f2c200');
    DS.life.push({ type: 'picnic', x, z, y, h: ry });
  };

  // ======================================================================= SOLMAR OUTSKIRTS (construction site + roadside bar)
  DS.builders.push({ name: 'solmarout', label: 'Abrindo obras na saída de Solmar…', fn() {
    const cands = [];
    for (const rn of ['Rodovia Sul', 'Rodovia Norte']) {
      const road = G.World.roads.find((r) => r.name === rn); if (!road) continue;
      for (let i = 4; i < Math.min(45, road.P.length - 2); i++) for (const s of [-1, 1]) {
        const a = road.P[i - 1], b = road.P[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l * s, nz = (b[0] - a[0]) / l * s;
        const x = road.P[i][0] + nx * (road.w / 2 + 28), z = road.P[i][1] + nz * (road.w / 2 + 28);
        if (DS.solmar(x, z) || x > 330 || Math.abs(z) < 790 && x > -800 || G.landSD(x, z) < 60 || DS.inZone(x, z, 40) || DS.nearRoad(x, z, 22)) continue;
        const [lo, hi] = DS.footH(x, z, 44, 46); cands.push({ rn, x, z, ry: Math.atan2(-nx, -nz), flat: hi - lo, i });
      }
    }
    cands.sort((a, b) => a.flat - b.flat);
    const site = cands[0]; if (!site) return;
    const d = DS.district('solmarout', { x0: site.x - 60, x1: site.x + 60, z0: site.z - 60, z1: site.z + 60, hide: 1600 });
    // gate side (+v) faces the road
    const [lo, hi] = DS.footH(site.x, site.z, 44, 46, site.ry);
    DS.site(d, site.x, site.z, site.ry, 24, 18, 6, hi + 0.1, { name: 'CONSTRUTORA SOLMAR' });
    // roadside strip on another flat spot: boteco + conveniência + lanchonete
    const bar = cands.find((c) => c.rn !== site.rn && c.flat < 6) || cands.find((c) => Math.hypot(c.x - site.x, c.z - site.z) > 150);
    if (!bar) return;
    const d2 = DS.district('solmarbar', { x0: bar.x - 50, x1: bar.x + 50, z0: bar.z - 50, z1: bar.z + 50, hide: 1500 });
    const c = Math.cos(bar.ry), s = Math.sin(bar.ry), at = (u, v) => [bar.x + u * c + v * s, bar.z - u * s + v * c];
    const [l2, h2] = DS.footH(bar.x, bar.z, 40, 26, bar.ry), top = h2 + 0.15;
    DS.box(d2.walk, 40, top - l2 + 1.5, 26, bar.x, l2 - 1.5, bar.z, bar.ry, '#fff'); DS.pad(bar.x, bar.z, 40, 26, bar.ry, top); DS.occMark(bar.x, bar.z, 42, 28, bar.ry);
    const shops = [['bar', 'BAR DO GAÚCHO', '#f2e2c4'], ['conv', 'CONVENIÊNCIA SAÍDA SUL', '#f4f4f2'], ['lanche', 'LANCHONETE DA DONA ROSA', '#f3c9b8'], ['bar', 'BOTECO DO JUCA', '#cfe3e0']];
    shops.forEach(([type, name, col], k) => {
      const [x, z] = at(-15 + k * 10, -4); DS.bld(d2, x, top, z, 9, 10, 3.9 + (k % 2) * 3.1, bar.ry, col, 5, R(), { par: 1 });
      const [fx, fz] = at(-15 + k * 10, 1); DS.shop(d2, type, name, fx, fz, top, bar.ry, { w: 6, tables: type === 'bar' ? 5 : 2 });
    });
    for (let k = 0; k < 3; k++) DS.lamp(d2, ...at(-14 + k * 14, 11.5), bar.ry, top);
    DS.tree(0, ...at(-19, 9), 1.1); DS.tree(1, ...at(19, 9), 1);
    DS.life.push({ type: 'gang', x: at(19, 4)[0], z: at(19, 4)[1], n: 3, chill: true });
  } });

  // ======================================================================= PEOPLE RUNTIME
  let PP = null, built = false, building = false;
  const pool = [], roles = [], NPOOL = 26;
  const hipOff = { man: 0.95, woman: 0.95 };
  const V1 = new T.Vector3(), V2 = new T.Vector3(), V3 = new T.Vector3(), Q1 = new T.Quaternion(), Q2 = new T.Quaternion(), Q3 = new T.Quaternion(), QI = new T.Quaternion(), UPV = new T.Vector3(0, 1, 0);
  function aimBone(b, c, dir, w = 1) {
    if (!b || !c || w <= 0.001) return;
    b.getWorldPosition(V1); c.getWorldPosition(V2); V2.sub(V1); if (V2.lengthSq() < 1e-10) return;
    V2.normalize(); Q1.setFromUnitVectors(V2, dir); if (w < 1) Q1.slerp(QI.identity(), 1 - w);
    b.getWorldQuaternion(Q3); Q3.premultiply(Q1); b.parent.getWorldQuaternion(Q2); b.quaternion.copy(Q2.invert().multiply(Q3)); b.updateMatrixWorld(true);
  }
  function yawBone(b, ang) { if (!b || Math.abs(ang) < 1e-3) return; Q1.setFromAxisAngle(UPV, ang); b.getWorldQuaternion(Q3); Q3.premultiply(Q1); b.parent.getWorldQuaternion(Q2); b.quaternion.copy(Q2.invert().multiply(Q3)); b.updateMatrixWorld(true); }
  const BD = new T.Vector3();
  const bodyDir = (h, lx, ly, lz) => { const c = Math.cos(h), s = Math.sin(h); return BD.set(lx * c + lz * s, ly, -lx * s + lz * c).normalize(); };
  const clamp = G.clamp;

  // props
  let G_PROPS = null;
  function propGeos() {
    const wood = new T.MeshStandardMaterial({ color: 0xb98b5a, roughness: 0.9 }), glass = new T.MeshStandardMaterial({ color: 0x5a3010, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.9 });
    const helmet = G.merge([new T.SphereGeometry(0.13, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.85, 1.12), new T.CylinderGeometry(0.15, 0.15, 0.015, 12).scale(1, 1, 1.15).translate(0, 0.005, 0.02)]);
    G_PROPS = {
      plank: [new T.BoxGeometry(0.2, 0.05, 2.6), wood], bottle: [G.merge([new T.CylinderGeometry(0.032, 0.034, 0.17, 8).translate(0, 0.085, 0), new T.CylinderGeometry(0.012, 0.03, 0.08, 8).translate(0, 0.21, 0)]), glass],
      cig: [new T.CylinderGeometry(0.005, 0.005, 0.08, 5).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ color: 0xf4f0e8 })], tip: [new T.SphereGeometry(0.008, 6, 4), new T.MeshBasicMaterial({ color: new T.Color(3, 0.9, 0.2), toneMapped: false })],
      helmet: [helmet, new T.MeshStandardMaterial({ color: 0xf2c200, roughness: 0.35 })], food: [new T.BoxGeometry(0.12, 0.05, 0.08), new T.MeshStandardMaterial({ color: 0xe0b060 })],
    };
  }
  const mk = (k) => { const m = new T.Mesh(G_PROPS[k][0], G_PROPS[k][1]); m.visible = false; m.castShadow = k === 'plank'; G.scene.add(m); G.noReflect.push(m); return m; };
  // smoke puffs (one Points object)
  const SMK = { n: 60, i: 0, p: null, pos: null, life: null, vel: null };
  function buildSmoke() {
    const g = new T.BufferGeometry(); SMK.pos = new Float32Array(SMK.n * 3).fill(-1e4); SMK.life = new Float32Array(SMK.n); SMK.vel = new Float32Array(SMK.n * 3);
    g.setAttribute('position', new T.BufferAttribute(SMK.pos, 3)); g.boundingSphere = new T.Sphere(new T.Vector3(), 1e5);
    const c = G.cv(32, 32), x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(220,220,220,.8)'); gr.addColorStop(1, 'rgba(220,220,220,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    SMK.p = new T.Points(g, new T.PointsMaterial({ size: 0.22, map: new T.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.5, color: 0xdddddd }));
    SMK.p.frustumCulled = false; G.scene.add(SMK.p); G.noReflect.push(SMK.p);
  }
  function puff(x, y, z) { for (let k = 0; k < 3; k++) { const i = SMK.i = (SMK.i + 1) % SMK.n; SMK.pos[i * 3] = x; SMK.pos[i * 3 + 1] = y; SMK.pos[i * 3 + 2] = z; SMK.vel[i * 3] = (rnd() - 0.5) * 0.15; SMK.vel[i * 3 + 1] = 0.25 + rnd() * 0.2; SMK.vel[i * 3 + 2] = (rnd() - 0.5) * 0.15; SMK.life[i] = 2 + rnd(); } }
  function updSmoke(dt) { if (!SMK.p) return; let any = false; for (let i = 0; i < SMK.n; i++) { if (SMK.life[i] <= 0) continue; any = true; SMK.life[i] -= dt; for (let k = 0; k < 3; k++) SMK.pos[i * 3 + k] += SMK.vel[i * 3 + k] * dt; if (SMK.life[i] <= 0) SMK.pos[i * 3 + 1] = -1e4; } if (any) SMK.p.geometry.attributes.position.needsUpdate = true; }

  // special atlases (workers: orange vest; gangs: varied)
  const mats = { worker: [], gang: [] };
  function buildMats() {
    const SK = PP.SKINS || ['#f3d2b8', '#c48c66', '#6e452c'];
  }
  function pedHit(vx, vz) { if (this.fall || !this.role) return; PP.startFall(this, vx, vz); this.role.sp = 0; }
  function buildPoolStep() { // a couple of bodies per frame
    if (!G_PROPS) { propGeos(); buildSmoke(); buildMats(); }
    for (let n = 0; n < 8 && pool.length < NPOOL; n++) {
      const i = pool.length, kind = i % 3 === 2 ? 'woman' : 'man', c = PP.makeChar(kind, i + 3, {}); c.root.visible = false; c.mix.update(0.01);
      const o = { c, bm: PP.boneMap(c.model), kind, x: 1e6, y: 0, z: 1e6, h: 0, mode: 'off', role: null, hit: pedHit, hidden: true, sc: 1, hp: 100, districtLife: true,
        plank: mk('plank'), bottle: mk('bottle'), cig: mk('cig'), tip: mk('tip'), helmet: mk('helmet'), food: mk('food') };
      pool.push(o); G.peds.push(o);
    }
    if (pool.length >= NPOOL) {
      for (const kind of ['man', 'woman']) { const o = pool.find((p) => p.kind === kind); if (!o) continue; o.c.root.position.set(0, 0, 0); o.c.root.scale.setScalar(1); o.c.root.rotation.set(0, 0, 0); o.c.mix.update(0.02); o.c.root.updateMatrixWorld(true); if (o.bm.Hips) { o.bm.Hips.getWorldPosition(V1); hipOff[kind] = V1.y; } }
      built = true;
    }
  }
  // roles from the spots
  function makeRole(type, kind, o = {}) { const r = Object.assign({ type, kind, x: 0, z: 0, h: 0, sp: 0, act: 'idle', body: null, t: rnd() * 4, st: 'init', sc: 0.95 + rnd() * 0.08, mat: (rnd() * 12) | 0, gest: 0, gw: 0, sipw: 0, hy: 0, flee: 0 }, o); roles.push(r); return r; }
  function buildRoles() {
    for (const s of DS.life) {
      if (s.type === 'site') { const pair = []; for (let k = 0; k < (s.solo ? 1 : 2); k++) { const r = makeRole('worker', 'man', { spot: s, side: k ? 1 : -1, pair, dress: s.dress, x: s.pile[0] + s.perp[0] * (k ? 0.8 : -0.8), z: s.pile[1] + s.perp[1] * (k ? 0.8 : -0.8), st: 'toPile', wm: k }); pair.push(r); } }
      else if (s.type === 'staff') { const w0 = s.way[0], r = makeRole('staff', s.kind || (rnd() < 0.5 ? 'man' : 'woman'), { way: s.way, wi: 0, wt: (w0.wait || 0) * rnd(), x: w0.x, z: w0.z, h: w0.h != null ? w0.h : 0, dress: s.dress, sit: null, patient: s.patient, fy: s.fy, home: { x: w0.x, z: w0.z, h: w0.h || 0 } }); if (w0.sit) { r.sit = r.seat = w0.sit; r.x = w0.sit.x; r.z = w0.sit.z; r.h = w0.sit.h; } s.role = r; }
      else if (s.type === 'bar') for (const seat of s.seats) makeRole('sit', rnd() < 0.7 ? 'man' : 'woman', { seat, x: seat.x, z: seat.z, h: seat.h, smoke: seat.smoke, home: seat });
      else if (s.type === 'picnic') {
        const c = Math.cos(s.h), sn = Math.sin(s.h);
        makeRole('ground', 'man', { x: s.x + sn * -0.55, z: s.z + c * -0.55, h: s.h, gy: s.y, home: { x: s.x + sn * -0.55, z: s.z + c * -0.55, h: s.h } });
        makeRole('ground', 'woman', { x: s.x + c * 0.5 + sn * 0.5, z: s.z - sn * 0.5 + c * 0.5, h: s.h + Math.PI * 0.8, gy: s.y, home: { x: s.x + c * 0.5 + sn * 0.5, z: s.z - sn * 0.5 + c * 0.5, h: s.h + Math.PI * 0.8 } });
        for (let k = 0; k < (rnd() < 0.5 ? 2 : 1); k++) makeRole('kid', rnd() < 0.5 ? 'man' : 'woman', { cx: s.x, cz: s.z, ang: rnd() * 6.28, rad: 3 + rnd() * 3, x: s.x + 4, z: s.z, sc: 0.58 + rnd() * 0.08, dirA: rnd() < 0.5 ? 1 : -1 });
      } else if (s.type === 'gang') {
        const g = { members: [], hostile: 0, x: s.x, z: s.z, chill: s.chill };
        for (let k = 0; k < s.n; k++) { const a = (k / s.n) * Math.PI * 2 + rnd() * 0.4, x = s.x + Math.sin(a) * 1.4, z = s.z + Math.cos(a) * 1.4; g.members.push(makeRole('gang', 'man', { gang: g, x, z, h: a + Math.PI, home: { x, z, h: a + Math.PI }, mat: (rnd() * 6) | 0, smoke: rnd() < 0.3, hold: rnd() < 0.4 })); }
      }
    }
  }
  function bind(o, r) {
    o.role = r; r.body = o; o.mode = 'life'; o.hidden = false; o.fall = null; o.dead = false; o.hp = 100; o.armed = null; o.armedTried = false; o.flee = 0;
    o.x = r.x; o.z = r.z; o.h = r.h; o.fy = r.fy; o.y = r.fy != null ? r.fy : ter(r.x, r.z); if (!o.pk0) o.pk0 = [o.plank.geometry, o.plank.material]; { const q = r.spot && r.spot.carga; o.plank.geometry = q ? q[0] : o.pk0[0]; o.plank.material = q ? q[1] : o.pk0[1]; }
    const c = o.c;
    if (r.dress) PP.dress(c, r.dress); else PP.dress(c, G.Bodies.pick(r.type === 'worker' ? 'worker' : r.type === 'gang' ? 'gang' : r.kind, r.mat));
    c.root.scale.setScalar(r.sc); c.root.rotation.x = 0; c.w = { idle: 1 }; for (const n in c.A) c.A[n].setEffectiveWeight(n === 'idle' ? 1 : 0); c.acc = 1; c.ph = rnd();
    c.root.visible = true; o.sc = r.sc;
  }
  function unbind(o) { if (o.role) o.role.body = null; o.role = null; o.mode = 'off'; o.hidden = true; o.x = o.z = 1e6; o.fall = null; o.dead = false; o.armed = null; o.c.root.visible = false; o.c.root.rotation.x = 0; for (const k of ['plank', 'bottle', 'cig', 'tip', 'helmet', 'food']) o[k].visible = false; }
  function rebind(fx, fz) {
    const lvl = G.perfLevel || 0, cap = Math.min(pool.length, lvl >= 2 ? 10 : lvl === 1 ? 16 : NPOOL);
    const cand = []; for (const r of roles) { const d = Math.hypot(r.x - fx, r.z - fz) - (r.body ? 15 : 0); if (d < 150) cand.push([d, r]); }
    cand.sort((a, b) => a[0] - b[0]);
    const want = new Set(), left = { man: 0, woman: 0 }; for (const o of pool.slice(0, cap)) left[o.kind]++;
    for (const [, r] of cand) { let k = r.kind; if (left[k] <= 0 && r.type !== 'worker' && r.type !== 'gang') k = k === 'man' ? 'woman' : 'man'; if (left[k] > 0) { left[k]--; r.kind = k; want.add(r); } }
    pool.forEach((o, i) => { if (o.role && (!want.has(o.role) || i >= cap || o.kind !== o.role.kind)) { if (!(o.armed && o.role)) unbind(o); } });
    for (const r of want) if (!r.body) { const o = pool.find((p, i) => i < cap && !p.role && p.kind === r.kind); if (o) bind(o, r); }
  }
  function walkTo(r, tx, tz, speed, dt, tol = 0.35) {
    const dx = tx - r.x, dz = tz - r.z, d = Math.hypot(dx, dz); if (d < tol) { r.sp = 0; return true; }
    const s = Math.min(speed, d * 2.2 + 0.3); r.h += clamp(G.angD(r.h, Math.atan2(dx, dz)), -dt * 4.5, dt * 4.5);
    const ox = r.x, oz = r.z; r.x += Math.sin(r.h) * s * dt; r.z += Math.cos(r.h) * s * dt;
    G.pushOut(r, 0.3, (r.fy != null ? r.fy : G.ground(r.x, r.z)) + 0.2);
    const P = G.Player; if (P && !P.vehicle && Math.abs(P.y - (r.fy != null ? r.fy : P.y)) < 2) { const ax = r.x - P.x, az = r.z - P.z, ad = Math.hypot(ax, az); if (ad < 0.65 && ad > 1e-4) { r.x += (ax / ad) * (0.65 - ad); r.z += (az / ad) * (0.65 - ad); } }
    r.sp = Math.min(s, Math.hypot(r.x - ox, r.z - oz) / Math.max(dt, 1e-4)); return false;
  }
  const faceTo = (r, h, dt, k = 4) => { r.h += G.angD(r.h, h) * Math.min(1, dt * k); };
  const clock = () => G.U.time.value;

  // ---- behaviours
  function workerUpd(r, dt) {
    const s = r.spot, mate = r.pair.find((m) => m !== r), off = (pt) => [pt[0] + s.perp[0] * r.side * 0.8, pt[1] + s.perp[1] * r.side * 0.8];
    const sync = (st) => !mate || mate.st === st || mate.st === 'wait_' + st;
    r.t -= dt;
    switch (r.st) {
      case 'toPile': r.carry = false; if (walkTo(r, ...off(s.pile), 1.25, dt)) { r.st = 'wait_pick'; } break;
      case 'wait_pick': r.sp = 0; faceTo(r, Math.atan2(s.pile[0] - s.door[0], s.pile[1] - s.door[1]) + Math.PI, dt); if (sync('pick') || !mate || mate.st === 'pick') { r.st = 'pick'; r.t = 1.6; } break;
      case 'pick': r.sp = 0; r.reach = 1; if (r.t < 0.7) r.carry = true; if (r.t < 0) { r.reach = 0; r.st = 'wait_go'; } break;
      case 'wait_go': r.sp = 0; if (sync('go') || (mate && (mate.st === 'go' || mate.st === 'in'))) { r.st = 'go'; } break;
      case 'go': if (walkTo(r, ...off(s.door), 1.05, dt)) r.st = 'in'; break;
      case 'in': if (walkTo(r, ...off(s.drop), 0.95, dt)) { r.st = 'drop'; r.t = 1.3; } break;
      case 'drop': r.sp = 0; r.reach = 1; if (r.t < 0.6) r.carry = false; if (r.t < 0) { r.reach = 0; r.st = 'out'; } break;
      case 'out': if (walkTo(r, ...off(s.inside), 1.2, dt)) r.st = 'out2'; break;
      case 'out2': if (walkTo(r, ...off(s.door), 1.2, dt)) r.st = 'toPile'; break;
      default: r.st = 'toPile';
    }
    r.act = 'idle';
  }
  // hospital / shop staff: loop over waypoints; stand, talk or sit at some of them; hands up when robbed
  function staffUpd(r, dt) {
    const w = r.way[r.wi]; r.t -= dt; if (r.hands) { r.sp = 0; r.gest = 0; r.act = 'idle'; const P = G.Player; if (P) faceTo(r, Math.atan2(P.x - r.x, P.z - r.z), dt, 6); return; }
    if (r.wt > 0) { r.wt -= dt; r.sp = 0; if (w.sit) { r.sit = r.seat = w.sit; r.x = w.sit.x; r.z = w.sit.z; r.h = w.sit.h; } else if (w.h != null) faceTo(r, w.h, dt, 5); if (r.t < 0) { r.t = 2 + rnd() * 4; r.talk = rnd() < (w.talk ? 0.6 : 0.15); r.act = r.talk ? pick(['agree', 'headShake', 'idle']) : 'idle'; } r.gest = r.talk ? 0.6 : 0; if (r.wt <= 0) { r.sit = null; r.wi = (r.wi + 1) % r.way.length; } return; }
    r.sit = null; r.gest = 0; if (walkTo(r, w.x, w.z, 1.25, dt, 0.25)) { if (w.wait) { r.wt = w.wait * (0.7 + rnd() * 0.6); } else r.wi = (r.wi + 1) % r.way.length; }
  }
  function sitUpd(r, dt) {
    const s = r.seat; r.x = s.x; r.z = s.z; r.sp = 0; faceTo(r, s.h, dt, 6); r.t -= dt;
    if (r.t < 0) { r.t = 2 + rnd() * 4; r.talk = rnd() < 0.45; r.act = r.talk ? pick(['agree', 'headShake', 'idle']) : 'idle'; }
    r.gest = r.talk ? 0.6 : 0;
    const cyc = (clock() + r.mat * 1.7) % 9; r.sip = !r.talk && cyc < 1.5 ? 1 : 0; r.puffing = r.smoke && cyc > 4.5 && cyc < 5.8;
  }
  function groundUpd(r, dt) { r.sp = 0; faceTo(r, r.home.h, dt, 3); r.t -= dt; if (r.t < 0) { r.t = 3 + rnd() * 4; r.talk = rnd() < 0.5; r.act = r.talk ? 'agree' : 'idle'; } r.gest = r.talk ? 0.5 : 0; r.eat = ((clock() + r.mat) % 7) < 1.3; }
  function kidUpd(r, dt) {
    r.t -= dt; if (r.st === 'init') r.st = 'run';
    if (r.st === 'run') { r.ang += r.dirA * dt * 0.75; const tx = r.cx + Math.sin(r.ang) * r.rad, tz = r.cz + Math.cos(r.ang) * r.rad; walkTo(r, tx, tz, 3.0, dt, 0.1); if (r.t < 0) { r.st = 'stop'; r.t = 1.5 + rnd() * 2.5; } }
    else { r.sp = 0; r.act = rnd() < 0.01 ? 'agree' : r.act; if (r.t < 0) { r.st = 'run'; r.t = 5 + rnd() * 6; if (rnd() < 0.3) r.dirA *= -1; r.rad = 2.5 + rnd() * 4; } }
  }
  function gangUpd(r, dt) {
    const g = r.gang, P = G.Player, o = r.body;
    if (o && o.armed) { r.x = o.x; r.z = o.z; r.h = o.h; r.sp = 0; return; }
    if (g.hostile > 0 && P) { faceTo(r, Math.atan2(P.x - r.x, P.z - r.z), dt, 5); r.sp = 0; r.act = (clock() + r.mat) % 2 < 1 ? 'headShake' : 'agree'; r.gest = 0.9; return; }
    if (!walkTo(r, r.home.x, r.home.z, 1.2, dt, 0.25)) return;
    faceTo(r, r.home.h, dt, 2); r.t -= dt;
    if (r.t < 0) { r.t = 2 + rnd() * 3; r.talk = rnd() < 0.5; r.act = r.talk ? pick(['agree', 'headShake', 'idle', 'idle']) : 'idle'; }
    r.gest = r.talk ? 0.8 : 0; r.sip = r.hold && ((clock() + r.mat * 2.3) % 10) < 1.4 ? 1 : 0; r.puffing = r.smoke && ((clock() + r.mat) % 8) > 5 && ((clock() + r.mat) % 8) < 6.2;
  }
  // gang reaction: aiming at them, gunfire around them, or hurting one → up to 3 pull guns
  function gangCheck(dt) {
    const P = G.Player, C = G.Combat; if (!P) return;
    const seen = new Set();
    for (const r of roles) {
      if (r.type !== 'gang' || seen.has(r.gang)) continue; const g = r.gang; seen.add(g);
      if (g.hostile > 0) { g.hostile -= dt; continue; }
      const d = Math.hypot(P.x - g.x, P.z - g.z); if (d > 26 || g.chill && d > 16) continue; const gy = G.ground(g.x, g.z) + 1.4, sees = G.rayCols(g.x, gy, g.z, P.x, (P.y || 0) + 1.4, P.z) > 0.96; if (!sees) continue; const mine = C && C.state && C.state.cd > -3.5;
      let trig = false;
      for (const m of g.members) { const o = m.body; if (!o) continue; if ((o.fall || o.dead || (o.flee > 0 && !o.armed)) && (mine || (P.vehicle && d < 12))) trig = true; }
      if (!trig && C && C.isAiming && C.isAiming() && C.playerArmed && C.playerArmed() && d < 32) {
        const cam = G.camera, fw = V3.set(0, 0, -1).applyQuaternion(cam.quaternion); const dx = g.x - cam.position.x, dz = g.z - cam.position.z, l = Math.hypot(dx, dz) || 1;
        if ((fw.x * dx + fw.z * dz) / (Math.hypot(fw.x, fw.z) * l) > 0.97) trig = true;
      }
      if (!trig) continue;
      g.hostile = 25; let armed = 0;
      for (const m of g.members) { const o = m.body; if (!o || o.dead) continue; o.flee = 0; if (armed < 3 && !o.fall && C && C.armPed) { o.armedTried = true; C.armPed(o); if (o.armed) { o.armed.t = 18 + rnd() * 8; armed++; } } }
      if (G.toast && armed) G.toast('A gangue não gostou nada disso!', 1.8);
    }
  }
  // ---- body update + procedural layers
  const frustum = new T.Frustum(), pmx = new T.Matrix4(), sph = new T.Sphere(new T.Vector3(), 1.4);
  let frameNo = 0;
  function updateBodies(dt, fx, fz) {
    const lvl = G.perfLevel || 0, shadowD = lvl >= 2 ? 0 : lvl === 1 ? 14 : 26;
    pool.forEach((o, n) => {
      const r = o.role; if (!r) return; const c = o.c;
      if (o.fall) {
        PP.updateFall(o, c, dt); r.x = o.x; r.z = o.z; r.h = o.h; c.root.position.set(o.x, o.y, o.z); c.root.rotation.y = o.h; c.mix.update(dt);
        for (const k of ['plank', 'bottle', 'cig', 'tip', 'food']) o[k].visible = false; if (r.type === 'worker') r.carry = false;
        if (!o.fall && r.seat) r.flee = 0; placeHelmet(o, r); return;
      }
      if (o.dead) return;
      if (o.armed) { r.x = o.x; r.z = o.z; r.h = o.h; }
      // panic from gunfire (set by combat.panic): civilians run, then walk back
      if (o.armed) void 0; else if (o.flee > 0 && !(o.fear && o.fear.m === 'duck') && r.type !== 'gang') { o.flee -= dt; r.fleeing = true; walkTo(r, o.tx != null ? o.tx : r.x + 10, o.tz != null ? o.tz : r.z + 10, 3.6, dt, 1); r.carry = false; }
      else {
        if (r.fleeing && r.type !== 'gang') { const hx = r.seat ? r.seat.x : r.home ? r.home.x : r.spot ? r.spot.pile[0] : r.cx, hz = r.seat ? r.seat.z : r.home ? r.home.z : r.spot ? r.spot.pile[1] : r.cz; if (walkTo(r, hx, hz, 1.3, dt, 0.5)) { r.fleeing = false; if (r.type === 'worker') r.st = 'toPile'; } }
        else switch (r.type) { case 'worker': workerUpd(r, dt); break; case 'sit': sitUpd(r, dt); break; case 'staff': staffUpd(r, dt); break; case 'ground': groundUpd(r, dt); break; case 'kid': kidUpd(r, dt); break; case 'gang': gangUpd(r, dt); break; }
      }
      if (o.armed) { r.x = o.x; r.z = o.z; r.h = o.h; for (const k of ['plank', 'bottle', 'cig', 'tip', 'food']) o[k].visible = false; return; }
      if (o.fear && r.type !== 'gang' && G.Tat.fear(o, c, dt)) { o.x = r.x; o.z = r.z; o.h = r.h; o.y = o.fy != null ? o.fy : G.ground(o.x, o.z); c.root.visible = true; c.root.position.set(o.x, o.y, o.z); c.root.rotation.set(0, o.h, 0); G.Tat.fearPose(o, c, dt); return; } // combat.js poses + aims
      o.x = r.x; o.z = r.z; o.h = r.h;
      const sitting = !r.fleeing && (r.type === 'sit' || r.type === 'ground' || (r.type === 'staff' && !!r.sit));
      const gy = (r.type === 'sit' || r.type === 'staff') && sitting ? r.seat.y - hipOff[r.kind] * r.sc + 0.07 : r.type === 'ground' && sitting ? r.gy + 0.12 - hipOff[r.kind] * r.sc : r.fy != null ? r.fy : G.ground(r.x, r.z);
      o.y = sitting ? gy + hipOff[r.kind] * r.sc * 0 : gy;
      const d = Math.hypot(r.x - fx, r.z - fz);
      sph.center.set(r.x, gy + 0.9, r.z);
      const vis = frustum.intersectsSphere(sph) && d < 140; c.root.visible = vis; c.acc += dt;
      if (!vis) { for (const k of ['plank', 'bottle', 'cig', 'tip', 'helmet', 'food']) o[k].visible = false; return; }
      const sh = d < shadowD; if (sh !== c.shadow) { c.shadow = sh; for (const m of c.meshes) m.castShadow = sh; }
      const every = d < 25 ? 1 : d < 50 ? 2 : d < 90 ? 3 : 5;
      if ((frameNo + n) % every !== 0 && c.acc < 0.35) return;
      const adt = c.acc; c.acc = 0;
      if (r.sp > 0.05) PP.locomote(c, r.sp, adt, false); else PP.playPose(c, r.act || 'idle', adt, 1);
      c.root.position.set(r.x, gy, r.z); c.root.rotation.y = r.h; c.mix.update(adt);
      tweak(o, r, adt, d, sitting);
    });
  }
  function placeHelmet(o, r) {
    if (r.type !== 'worker' || !o.bm.Head || !o.c.root.visible) { o.helmet.visible = false; return; }
    o.bm.Head.getWorldPosition(V1); o.bm.Head.getWorldQuaternion(Q1); o.helmet.position.copy(V1).add(V2.set(0, 0.13 * o.sc, 0.012).applyQuaternion(Q1)); o.helmet.quaternion.copy(Q1); o.helmet.scale.setScalar(o.sc); o.helmet.visible = true;
  }
  function tweak(o, r, dt, d, sitting) {
    const bm = o.bm, h = r.h, k = Math.min(1, dt * 5), walking = r.sp > 0.05; o.c.root.updateMatrixWorld(true);
    const t = clock() + r.mat * 1.3;
    r.gw = (r.gw || 0) + ((walking ? 0 : r.gest || 0) - (r.gw || 0)) * k;
    if (sitting) for (const sd of [1, -1]) {
      const L = sd > 0 ? 'Left' : 'Right';
      if (r.type !== 'ground') aimBone(bm[L + 'UpLeg'], bm[L + 'Leg'], bodyDir(h, 0.14 * sd, -0.12, 1)); else aimBone(bm[L + 'UpLeg'], bm[L + 'Leg'], bodyDir(h, 0.2 * sd, -0.08, 1));
      { // shin angle so that the sole rests on the floor at the knee's own x,z (no sinking)
        const kn = bm[L + 'Leg'], ft = bm[L + 'Foot'];
        if (kn && ft) { kn.getWorldPosition(V3); ft.getWorldPosition(V1); const len = V3.distanceTo(V1) || 0.45, gF = G.ground(V3.x, V3.z) + 0.085; const vy = clamp((V3.y - gF) / len, -0.5, 1); aimBone(kn, ft, bodyDir(h, 0.06 * sd, -vy, Math.sqrt(1 - vy * vy) + 0.02)); }
      }
      aimBone(bm[L + 'Foot'], bm[L + 'ToeBase'], bodyDir(h, 0.05 * sd, -0.3, 1));
      if (sd > 0 && r.gw < 0.05) { aimBone(bm.LeftArm, bm.LeftForeArm, bodyDir(h, 0.15, -0.85, r.type === 'ground' ? -0.4 : 0.45)); aimBone(bm.LeftForeArm, bm.LeftHand, bodyDir(h, 0.05, -0.5, r.type === 'ground' ? -0.5 : 0.9)); }
    }
    if (r.gw > 0.03) { const w = r.gw; aimBone(bm.LeftArm, bm.LeftForeArm, bodyDir(h, 0.3, -0.8, 0.35 + 0.15 * Math.sin(t * 1.7)), w * 0.8); aimBone(bm.LeftForeArm, bm.LeftHand, bodyDir(h, 0.2 + 0.25 * Math.sin(t * 2.3), 0.15 + 0.35 * Math.sin(t * 3.1 + 1), 0.95), w); }
    { const wk = !walking && r.way && r.wt > 0 && r.way[r.wi] && r.way[r.wi].work; if (wk) { const f = t * (wk === 'solda' ? 0.4 : wk === 'prancheta' ? 0.6 : 2.6); // a job for the hands: line | enxada | solda | prancheta | rega | motor
      if (wk === 'enxada') { const a = Math.max(0, Math.sin(f)); aimBone(bm.Spine1, bm.Spine2, bodyDir(h, 0, 0.8, 0.5 - a * 0.4)); for (const sd of [1, -1]) { const L = sd > 0 ? 'Left' : 'Right'; aimBone(bm[L + 'Arm'], bm[L + 'ForeArm'], bodyDir(h, 0.15 * sd, -0.7 + a * 1.1, 0.7)); aimBone(bm[L + 'ForeArm'], bm[L + 'Hand'], bodyDir(h, -0.15 * sd, -0.4 + a * 0.9, 0.9)); } }
      else if (wk === 'prancheta') { aimBone(bm.LeftArm, bm.LeftForeArm, bodyDir(h, 0.25, -0.8, 0.35)); aimBone(bm.LeftForeArm, bm.LeftHand, bodyDir(h, -0.35, 0.25, 0.9)); aimBone(bm.RightArm, bm.RightForeArm, bodyDir(h, -0.25, -0.75, 0.45)); aimBone(bm.RightForeArm, bm.RightHand, bodyDir(h, 0.45 + 0.08 * Math.sin(t * 7), 0.3, 0.85)); }
      else if (wk === 'solda' || wk === 'rega' || wk === 'motor') { aimBone(bm.Spine1, bm.Spine2, bodyDir(h, 0, 0.88, wk === 'rega' ? 0.05 : 0.5)); const q = Math.sin(f * 2.2) * 0.12; aimBone(bm.RightArm, bm.RightForeArm, bodyDir(h, -0.15 + q, -0.6, 0.75)); aimBone(bm.RightForeArm, bm.RightHand, bodyDir(h, 0.1 + q, -0.35, 0.95)); if (wk !== 'rega') { aimBone(bm.LeftArm, bm.LeftForeArm, bodyDir(h, 0.2, -0.6, 0.75)); aimBone(bm.LeftForeArm, bm.LeftHand, bodyDir(h, -0.15, -0.3, 0.95)); } }
      else for (const sd of [1, -1]) { const L = sd > 0 ? 'Left' : 'Right', q = Math.sin(f + (sd > 0 ? 0 : 2.2)); aimBone(bm[L + 'Arm'], bm[L + 'ForeArm'], bodyDir(h, 0.18 * sd, -0.7, 0.55 + 0.25 * q)); aimBone(bm[L + 'ForeArm'], bm[L + 'Hand'], bodyDir(h, (0.05 - 0.28 * q) * sd, -0.1 + 0.18 * q, 0.95)); } } }
    if (r.hands) for (const sd of [1, -1]) { const L = sd > 0 ? 'Left' : 'Right', sh = Math.sin(t * 9) * 0.03; aimBone(bm[L + 'Arm'], bm[L + 'ForeArm'], bodyDir(h, 0.75 * sd, 0.35 + sh, 0.25)); aimBone(bm[L + 'ForeArm'], bm[L + 'Hand'], bodyDir(h, 0.12 * sd, 1, 0.15 + sh)); }
    // ---- worker: reach down at the pile / drop point, carry the plank at chest height
    if (r.type === 'worker') {
      r.rw = (r.rw || 0) + ((r.reach ? 1 : 0) - (r.rw || 0)) * Math.min(1, dt * 4); r.cw = (r.cw || 0) + ((r.carry ? 1 : 0) - (r.cw || 0)) * Math.min(1, dt * 6);
      if (r.rw > 0.03) { aimBone(bm.Spine1, bm.Spine2, bodyDir(h, 0, 0.6, 0.8), r.rw * 0.8); for (const sd of [1, -1]) { const L = sd > 0 ? 'Left' : 'Right'; aimBone(bm[L + 'Arm'], bm[L + 'ForeArm'], bodyDir(h, 0.15 * sd, -0.9, 0.45), r.rw); aimBone(bm[L + 'ForeArm'], bm[L + 'Hand'], bodyDir(h, 0.05 * sd, -0.8, 0.6), r.rw); } }
      if (r.cw > 0.03 && r.rw < 0.5) for (const sd of [1, -1]) { const L = sd > 0 ? 'Left' : 'Right'; aimBone(bm[L + 'Arm'], bm[L + 'ForeArm'], bodyDir(h, (sd > 0 ? 0.05 : -0.35), -0.75, 0.6), r.cw); aimBone(bm[L + 'ForeArm'], bm[L + 'Hand'], bodyDir(h, sd > 0 ? -0.5 : -0.25, 0.25, 0.85), r.cw); }
      if (r.carry && bm.LeftHand && bm.RightHand) { bm.LeftHand.getWorldPosition(V1); bm.RightHand.getWorldPosition(V2); V1.add(V2).multiplyScalar(0.5); o.plank.position.set(V1.x, V1.y + 0.05, V1.z); o.plank.rotation.set(-0.08, h, 0); o.plank.visible = true; }
      else o.plank.visible = false;
      placeHelmet(o, r);
    } else { o.plank.visible = false; o.helmet.visible = false; }
    // ---- beer bottle in the right hand, sip to the mouth
    const holds = r.type === 'sit' || (r.type === 'gang' && r.hold);
    if (holds && r.gw < 0.5) {
      r.sipw += ((r.sip ? 1 : 0) - r.sipw) * k;
      aimBone(bm.RightArm, bm.RightForeArm, bodyDir(h, -0.18 + r.sipw * 0.05, -0.92 + r.sipw * 0.3, 0.3 + r.sipw * 0.3));
      aimBone(bm.RightForeArm, bm.RightHand, bodyDir(h, 0.1 + r.sipw * 0.25, 0.3 + r.sipw * 0.8, 0.95 - r.sipw * 0.5));
      if (bm.RightHandMiddle1) { bm.RightHandMiddle1.getWorldPosition(V1); o.bottle.position.set(V1.x, V1.y - 0.09, V1.z); o.bottle.rotation.set(-r.sipw * 1.6 * Math.cos(h) * 0, h, 0); o.bottle.rotateX(-r.sipw * 1.9); o.bottle.visible = true; }
    } else o.bottle.visible = false;
    // ---- cigarette in the left hand (glowing tip, puffs of smoke)
    if (r.smoke && !walking && r.gw < 0.3) {
      const up = r.puffing ? 1 : 0; r.smw = (r.smw || 0) + (up - (r.smw || 0)) * Math.min(1, dt * 3);
      aimBone(bm.LeftArm, bm.LeftForeArm, bodyDir(h, 0.2, -0.85 + r.smw * 0.35, 0.25 + r.smw * 0.35)); aimBone(bm.LeftForeArm, bm.LeftHand, bodyDir(h, -0.1 - r.smw * 0.35, 0.2 + r.smw * 0.75, 0.9 - r.smw * 0.4));
      if (bm.LeftHandIndex1 || bm.LeftHandMiddle1) { (bm.LeftHandIndex1 || bm.LeftHandMiddle1).getWorldPosition(V1); o.cig.position.copy(V1); o.cig.rotation.set(0, h - 0.6, 0); o.cig.visible = true; V2.set(Math.sin(h - 0.6) * 0.04, 0, Math.cos(h - 0.6) * 0.04); o.tip.position.copy(V1).add(V2); o.tip.visible = true; o.tip.scale.setScalar(r.smw > 0.6 ? 1.6 : 1); }
      if (r.smw > 0.8 && !r._puffed && d < 40) { r._puffed = true; } if (r._puffed && r.smw < 0.3) { r._puffed = false; if (bm.Head) { bm.Head.getWorldPosition(V1); puff(V1.x + Math.sin(h) * 0.15, V1.y - 0.02, V1.z + Math.cos(h) * 0.15); } }
      if (rnd() < dt * 0.6 && o.tip.visible && d < 40) puff(o.tip.position.x, o.tip.position.y, o.tip.position.z);
    } else { o.cig.visible = false; o.tip.visible = false; }
    // ---- picnic snack
    if (r.type === 'ground' && r.eat && bm.RightHandMiddle1) { aimBone(bm.RightArm, bm.RightForeArm, bodyDir(h, -0.15, -0.5, 0.6)); aimBone(bm.RightForeArm, bm.RightHand, bodyDir(h, 0.3, 0.8, 0.4)); bm.RightHandMiddle1.getWorldPosition(V1); o.food.position.copy(V1); o.food.rotation.set(0, h, 0); o.food.visible = true; } else o.food.visible = false;
    // head looks at the player when he is close
    const P = G.Player; let want = 0;
    if (P && d < 8 && !walking) { const lx = P.x - r.x, lz = P.z - r.z; want = clamp(G.angD(h, Math.atan2(lx, lz)), -1.1, 1.1); }
    r.hy += (want - r.hy) * Math.min(1, dt * 3); if (Math.abs(r.hy) > 0.01) { yawBone(bm.Neck, r.hy * 0.4); yawBone(bm.Head, r.hy * 0.5); }
  }

  // ======================================================================= FARM ANIMALS
  const AN = { list: [], meshes: {}, areas: [] };
  function animalGeo(kind) {
    // parts carry aPart = (type, pivotY, pivotZ): type 0 body, 1/2 legs (opposite phases), 3 head
    const parts = [];
    const add = (g, col, type, py = 0, pz = 0) => { g = DS.colz(g, col); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = type; a[i * 3 + 1] = py; a[i * 3 + 2] = pz; } g.setAttribute('aPart', new T.BufferAttribute(a, 3)); parts.push(g); return g; };
    const ell = (rx, ry, rz, x, y, z, det = 1) => new T.IcosahedronGeometry(1, det).scale(rx, ry, rz).translate(x, y, z);
    const patches = (g, base, spot, f) => { const p = g.attributes.position, c = g.attributes.color, A = new T.Color(base), B = new T.Color(spot); for (let i = 0; i < p.count; i++) { const v = G.noise(p.getX(i) * f + 3.3, p.getZ(i) * f + p.getY(i) * f * 0.7 + 1.1) > 0.55 ? B : A; c.setXYZ(i, v.r, v.g, v.b); } };
    if (kind === 'cowH' || kind === 'cowN') {
      const H = kind === 'cowH', B = H ? '#f4f4f0' : '#d8d4cc', S = H ? '#1a1a1a' : '#b8b2a8', legH = 0.8;
      const body = add(ell(0.42, 0.42, 0.95, 0, 1.18, 0), B, 0); patches(body, B, S, 2.2);
      if (!H) add(ell(0.2, 0.18, 0.25, 0, 1.62, 0.45), '#cfcac0', 0); // Nelore hump
      add(ell(0.16, 0.2, 0.18, 0, 1.3, 0.95, 0), B, 3, 1.3, 0.8);
      const head = add(ell(0.15, 0.17, 0.3, 0, 1.18, 1.22), H ? '#f4f4f0' : '#e8e4dc', 3, 1.3, 0.8); if (H) patches(head, '#f4f4f0', '#1a1a1a', 3);
      add(new T.BoxGeometry(0.2, 0.14, 0.12).translate(0, 1.07, 1.47), '#d9a3a0', 3, 1.3, 0.8);
      for (const s of [-1, 1]) { add(new T.CylinderGeometry(0.02, 0.035, 0.18, 5).rotateZ(s * 1.2).translate(s * 0.15, 1.38, 1.12), '#e8e0c8', 3, 1.3, 0.8); add(ell(0.1, 0.03, 0.05, s * 0.2, 1.3, 1.08, 0), B, 3, 1.3, 0.8); }
      for (const [x, z, ph] of [[-0.24, 0.62, 1], [0.24, 0.62, 2], [-0.24, -0.6, 2], [0.24, -0.6, 1]]) add(new T.CylinderGeometry(0.07, 0.06, legH, 6).translate(x, legH / 2, z), H ? '#f0f0ea' : '#d0ccc4', ph, legH + 0.05, z), add(new T.CylinderGeometry(0.065, 0.07, 0.1, 6).translate(x, 0.05, z), '#2a2420', ph, legH + 0.05, z);
      if (H) add(ell(0.13, 0.08, 0.14, 0, 0.82, -0.3, 0), '#e8a8a4', 0);
      add(new T.CylinderGeometry(0.02, 0.02, 0.7, 4).translate(0, 1.0, -0.98), B, 0); add(ell(0.05, 0.1, 0.05, 0, 0.62, -0.98, 0), '#222', 0);
    } else if (kind === 'horse') {
      const legH = 0.95;
      add(ell(0.33, 0.38, 0.85, 0, 1.35, 0), '#ffffff', 0);
      add(new T.CylinderGeometry(0.14, 0.22, 0.8, 7).rotateX(-0.75).translate(0, 1.72, 0.85), '#ffffff', 3, 1.5, 0.7);
      add(ell(0.12, 0.14, 0.32, 0, 2.0, 1.22), '#ffffff', 3, 1.5, 0.7);
      add(new T.BoxGeometry(0.05, 0.12, 0.75).rotateX(-0.75).translate(0, 1.88, 0.78), '#2a1d14', 3, 1.5, 0.7);
      for (const s of [-1, 1]) add(new T.ConeGeometry(0.035, 0.12, 4).translate(s * 0.07, 2.14, 1.05), '#ffffff', 3, 1.5, 0.7);
      for (const [x, z, ph] of [[-0.19, 0.55, 1], [0.19, 0.55, 2], [-0.19, -0.55, 2], [0.19, -0.55, 1]]) add(new T.CylinderGeometry(0.055, 0.045, legH, 6).translate(x, legH / 2, z), '#ffffff', ph, legH + 0.05, z), add(new T.CylinderGeometry(0.06, 0.065, 0.08, 6).translate(x, 0.04, z), '#222', ph, legH + 0.05, z);
      add(new T.CylinderGeometry(0.06, 0.02, 0.7, 5).rotateX(0.5).translate(0, 1.15, -0.95), '#2a1d14', 0);
    } else if (kind === 'pig') {
      const legH = 0.3;
      add(ell(0.3, 0.27, 0.55, 0, 0.55, 0), '#f2b8b0', 0);
      add(ell(0.2, 0.19, 0.2, 0, 0.58, 0.55, 1), '#f2b8b0', 3, 0.6, 0.4); add(new T.CylinderGeometry(0.08, 0.09, 0.08, 8).rotateX(Math.PI / 2).translate(0, 0.54, 0.75), '#e89a92', 3, 0.6, 0.4);
      for (const s of [-1, 1]) add(new T.ConeGeometry(0.06, 0.12, 4).rotateX(0.6).translate(s * 0.11, 0.76, 0.52), '#e8a8a0', 3, 0.6, 0.4);
      for (const [x, z, ph] of [[-0.15, 0.3, 1], [0.15, 0.3, 2], [-0.15, -0.3, 2], [0.15, -0.3, 1]]) add(new T.CylinderGeometry(0.05, 0.045, legH + 0.05, 5).translate(x, legH / 2, z), '#eaa8a0', ph, legH + 0.08, z);
    } else { // chicken
      add(ell(0.13, 0.12, 0.17, 0, 0.3, 0), '#ffffff', 0); add(ell(0.07, 0.08, 0.07, 0, 0.45, 0.12, 0), '#ffffff', 3, 0.38, 0.08);
      add(new T.ConeGeometry(0.025, 0.06, 4).rotateX(Math.PI / 2).translate(0, 0.44, 0.21), '#e8a800', 3, 0.38, 0.08); add(new T.BoxGeometry(0.02, 0.05, 0.06).translate(0, 0.53, 0.12), '#d62d20', 3, 0.38, 0.08);
      add(new T.BoxGeometry(0.04, 0.1, 0.1).translate(0, 0.36, -0.17), '#f0f0ea', 0);
      for (const [x, ph] of [[-0.05, 1], [0.05, 2]]) add(new T.CylinderGeometry(0.012, 0.012, 0.2, 4).translate(x, 0.1, 0), '#e8a800', ph, 0.2, 0);
    }
    return G.merge(parts);
  }
  function animalMat(freq, amp, gAmp) {
    const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = G.U.time;
      sh.vertexShader = 'uniform float uTime;attribute vec3 aPart;attribute vec3 aAnim;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float ty = aPart.x;
        if (ty > 0.5 && ty < 2.5) { float a = sin(uTime * ${freq.toFixed(2)} * (0.6 + aAnim.x * 0.4) + aAnim.y + (ty > 1.5 ? 3.1416 : 0.0)) * ${amp.toFixed(2)} * aAnim.x;
          vec2 q = vec2(transformed.y - aPart.y, transformed.z - aPart.z); float c = cos(a), s = sin(a); transformed.y = aPart.y + q.x * c - q.y * s; transformed.z = aPart.z + q.x * s + q.y * c; }
        else if (ty > 2.5) { float a = aAnim.z * ${gAmp.toFixed(2)} + sin(uTime * 1.3 + aAnim.y) * 0.05;
          vec2 q = vec2(transformed.y - aPart.y, transformed.z - aPart.z); float c = cos(a), s = sin(a); transformed.y = aPart.y + q.x * c - q.y * s; transformed.z = aPart.z + q.x * s + q.y * c; }`);
    };
    m.customProgramCacheKey = () => 'animal' + freq + amp + gAmp;
    return m;
  }
  const SPECIES = { cowH: { sp: 0.55, f: 4, a: 0.4, g: 0.95 }, cowN: { sp: 0.55, f: 4, a: 0.4, g: 0.95 }, horse: { sp: 0.9, f: 5, a: 0.45, g: 1.1 }, pig: { sp: 0.5, f: 8, a: 0.5, g: 0.5 }, chicken: { sp: 0.7, f: 14, a: 0.6, g: 1.2 } };
  function buildAnimals() {
    const areas = [];
    for (const f of DS.farms || []) { if (f.pen) areas.push({ ...f.pen, kinds: ['pig'], n: f.n ? 9 : 5 }); if (f.corral) areas.push({ ...f.corral, kinds: ['horse'], n: f.n ? 6 : 3 }); if (f.yard) areas.push({ ...f.yard, kinds: ['chicken'], n: f.n ? 14 : 7 }); }
    for (const p of DS.pastures || []) areas.push({ ...p, kinds: ['cowH', 'cowN'], n: p.n || 7 });
    // open-range cattle on the grassy countryside
    let extra = 0;
    for (let k = 0; k < 120 && extra < 4; k++) {
      const x = rr(-2600, -1000), z = rr(-1300, 2400); if (DS.inZone(x, z, 60) || DS.solmar(x, z) || DS.nearRoad(x, z, 30) || G.landSD(x, z) < 80) continue;
      const des = G.smooth(-2200, -2700, x) * G.smooth(450, 950, z); if (des > 0.3) continue;
      const [lo, hi] = DS.footH(x, z, 60, 60); if (hi - lo > 8 || lo < G.WL + 2 || lo > 120) continue;
      areas.push({ c: [x, z], ry: R() * 3, w: 60, d: 50, kinds: [extra % 2 ? 'cowN' : 'cowH'], n: 6 }); extra++;
    }
    const byKind = {};
    for (const a of areas) for (let i = 0; i < a.n; i++) {
      const kind = pick(a.kinds), u = rr(-a.w / 2, a.w / 2), v = rr(-a.d / 2, a.d / 2), c = Math.cos(a.ry), s = Math.sin(a.ry);
      const an = { kind, area: a, x: a.c[0] + u * c + v * s, z: a.c[1] - u * s + v * c, h: R() * 6.28, st: 'graze', t: rnd() * 6, walk: 0, graze: 1, ph: rnd() * 6.28, sc: kind === 'chicken' ? 0.9 + rnd() * 0.2 : 0.9 + rnd() * 0.2, col: kind === 'horse' ? pick(['#6b4226', '#8b5a2b', '#3a2416', '#f2ede4', '#a0522d']) : kind === 'chicken' ? pick(['#ffffff', '#c8642a', '#f2e6d0']) : '#ffffff' };
      AN.list.push(an); (byKind[kind] = byKind[kind] || []).push(an);
    }
    for (const k in byKind) {
      const sp = SPECIES[k], geo = animalGeo(k), n = byKind[k].length;
      geo.setAttribute('aAnim', new T.InstancedBufferAttribute(new Float32Array(n * 3), 3));
      const im = new T.InstancedMesh(geo, animalMat(sp.f, sp.a, sp.g), n); im.frustumCulled = false; im.castShadow = true; im.receiveShadow = true; im.userData.noCull = true; im.instanceMatrix.setUsage(T.DynamicDrawUsage);
      byKind[k].forEach((an, i) => { an.mesh = im; an.i = i; im.setColorAt(i, new T.Color(an.col)); });
      G.scene.add(im); G.noReflect.push(im); AN.meshes[k] = im;
    }
    AN.areas = areas;
  }
  const AM = new T.Matrix4(), AQ = new T.Quaternion(), AV = new T.Vector3(), AS = new T.Vector3();
  function updateAnimals(dt) {
    if (!AN.list.length) return; const cp = G.camera.position;
    const near = {}; for (const k in AN.meshes) near[k] = false;
    for (const an of AN.list) {
      const d = Math.hypot(an.x - cp.x, an.z - cp.z); if (d > 420) continue; near[an.kind] = true;
      const sp = SPECIES[an.kind], a = an.area; an.t -= dt;
      if (an.st === 'walk') {
        const dx = an.tx - an.x, dz = an.tz - an.z, l = Math.hypot(dx, dz);
        an.h += clamp(G.angD(an.h, Math.atan2(dx, dz)), -dt * 1.5, dt * 1.5); if (an.fast > 0) an.fast -= dt; const v = sp.sp * an.walk * (an.fast > 0 ? (an.kind === 'horse' ? 7 : 5) : 1);
        an.x += Math.sin(an.h) * v * dt; an.z += Math.cos(an.h) * v * dt; an.walk = Math.min(1, an.walk + dt); an.graze = Math.max(0, an.graze - dt * 2);
        if (l < 0.6 || an.t < 0) { an.st = rnd() < 0.7 ? 'graze' : 'idle'; an.t = 4 + rnd() * 8; }
      } else if (an.hold > 0) { an.hold -= dt; an.walk = Math.max(0, an.walk - dt * 3); an.graze = Math.max(0, an.graze - dt); an.t = 2;
      } else {
        an.walk = Math.max(0, an.walk - dt * 2); an.graze += ((an.st === 'graze' ? 1 : 0) - an.graze) * Math.min(1, dt * 1.5);
        if (an.kind === 'chicken' && an.st === 'graze') an.graze = 0.5 + 0.5 * Math.sin(clock() * 6 + an.ph);
        if (an.t < 0) { const u = rr(-a.w / 2, a.w / 2), v = rr(-a.d / 2, a.d / 2), c = Math.cos(a.ry), s = Math.sin(a.ry); an.tx = a.c[0] + u * c + v * s; an.tz = a.c[1] - u * s + v * c; an.st = 'walk'; an.t = 25; }
      }
      // player pushes animals a bit (and is pushed): keep them solid-ish
      const P = G.Player; if (P && !P.vehicle) { const rad = an.kind === 'chicken' ? 0.3 : an.kind === 'pig' ? 0.55 : 1.0, ax = P.x - an.x, az = P.z - an.z, ad = Math.hypot(ax, az); if (ad < rad + 0.35 && ad > 1e-4) { const push = rad + 0.35 - ad; P.x += (ax / ad) * push * 0.7; P.z += (az / ad) * push * 0.7; an.x -= (ax / ad) * push * 0.3; an.z -= (az / ad) * push * 0.3; if (an.kind === 'chicken' && an.st !== 'walk') { an.tx = an.x - ax * 3; an.tz = an.z - az * 3; an.st = 'walk'; an.t = 3; } } }
      const y = ter(an.x, an.z);
      AQ.setFromAxisAngle(UPV, an.h); AM.compose(AV.set(an.x, y, an.z), AQ, AS.setScalar(an.sc)); an.mesh.setMatrixAt(an.i, AM);
      const aa = an.mesh.geometry.attributes.aAnim; aa.setXYZ(an.i, an.walk, an.ph, an.graze);
    }
    for (const k in AN.meshes) { const m = AN.meshes[k]; m.visible = near[k]; if (near[k]) { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.aAnim.needsUpdate = true; } }
  }

  // ======================================================================= MODULE
  let bindT = 0;
  G.register({
    name: 'districtLife', label: 'Dando vida aos bairros…',
    init() { if (DS.off) return; buildRoles(); try { buildAnimals(); } catch (e) { console.error('animals', e); } G.World.lifeSpots = DS.life.length; },
    update(dt) {
      if (DS.off) return;
      for (const c of DS.cranes) if (c.mesh.parent && c.mesh.parent.visible) { c.t += dt; c.mesh.rotation.y += c.sp * dt * (0.5 + 0.5 * Math.sin(c.t * 0.07)); }
      updateAnimals(dt); updSmoke(dt);
      if (!built) { PP = G.People; if (PP && PP.manBase && PP.CLIPS && PP.CLIPS.man.walk && G.Player && G.Player.c) buildPoolStep(); return; }
      frameNo++;
      try {
      const P = G.Player, fx = P ? P.x : G.camera.position.x, fz = P ? P.z : G.camera.position.z;
      const nowT = performance.now(); if (nowT - bindT > 500) { bindT = nowT; rebind(fx, fz); }
      const cam = G.camera; cam.updateMatrixWorld(); pmx.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(pmx);
      gangCheck(dt);
      updateBodies(Math.min(dt, 0.05), fx, fz);
      } catch (e) { if (!DS._lastErr) console.error('districtLife', e); DS._lastErr = String(e && e.stack || e).slice(0, 400); }
    },
  });
  DS._roles = roles; DS._pool = pool; DS._AN = AN; DS._rebind = (x, z) => rebind(x, z); DS._dbg = () => ({ built, n: pool.length, cap: G.perfLevel, err: DS._lastErr });
  DS.lifeInfo = () => ({ pool: pool.length, roles: roles.length, bound: pool.filter((o) => o.role).length, animals: AN.list.length, areas: AN.areas.length });
})();

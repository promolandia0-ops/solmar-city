// ============================================================================
// SOLMAR CITY — props.js  (owner: Agent 2 — landmarks + beach life)
// Pier (planks, piles, railings, lamps), Ferris wheel (rims, spokes, A-frame,
// 24 upright gondolas, ~530 chasing LED bulbs), lighthouse (striped tower,
// lantern, rotating night beam), Copacabana calçadão, palms (curved trunks,
// drooping fronds swaying), umbrellas/towels/chairs, lifeguard towers, kiosks,
// volleyball nets, boats bobbing at sea, flamingo + stork flocks, stunt ramps.
// Everything repeated is instanced or merged.
// ============================================================================
(function () {
  const G = window.G, T = G.T, V3 = T.Vector3;
  const R = () => G.R();
  const X_AX = new T.Vector3(1, 0, 0), M = new T.Matrix4(), Q = new T.Quaternion(), S = new V3(), P = new V3(), E = new T.Euler(), UP = new V3(0, 1, 0);
  const col = (g, hex) => G.colorize(g, hex);
  const box = (w, h, d, x, y, z, hex) => { const g = new T.BoxGeometry(w, h, d); g.translate(x, y, z); return hex ? col(g, hex) : g; };
  function cylBetween(a, b, r0, r1, seg = 8, hex) {
    const d = new V3().subVectors(b, a), L = d.length();
    const g = new T.CylinderGeometry(r1, r0, L, seg, 1); g.translate(0, L / 2, 0);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(UP, d.normalize())); g.translate(a.x, a.y, a.z);
    return hex ? col(g, hex) : g;
  }
  // world-space planar UVs (top faces use xz, sides use the horizontal axis + y)
  function worldUV(g, k) {
    g = g.index ? g.toNonIndexed() : g;
    const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i));
      if (ay > 0.5) { uv[i * 2] = p.getX(i) * k; uv[i * 2 + 1] = p.getZ(i) * k; }
      else if (ax > 0.5) { uv[i * 2] = p.getZ(i) * k; uv[i * 2 + 1] = p.getY(i) * k; }
      else { uv[i * 2] = p.getX(i) * k; uv[i * 2 + 1] = p.getY(i) * k; }
    }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2)); return g;
  }
  const inst = (geo, mat, list, fn, shadow = true) => {
    const m = new T.InstancedMesh(geo, mat, Math.max(1, list.length));
    list.forEach((it, i) => { fn(it, i, M); m.setMatrixAt(i, M); });
    m.count = list.length; m.castShadow = shadow; m.receiveShadow = true; G.scene.add(m); return m;
  };
  const night = G.U.night;
  const NR = (o) => { (G.noReflect = G.noReflect || []).push(o); return o; }; // near-only things skip the water reflection pass
  const glowMats = []; // MeshBasic materials whose color follows night: [mat, dayRGB, nightRGB]
  const glow = (day, nightC) => { const m = new T.MeshBasicMaterial({ color: day.clone(), toneMapped: false }); glowMats.push([m, day, nightC]); return m; };

  // ---------------------------------------------------------------- textures
  function woodTex() {
    const W = 256, H = 256, c = G.cv(W, H), g = c.getContext('2d');
    const plank = 256 / 8; // 8 planks per tile (tile = 2.4 m → 30 cm planks)
    for (let i = 0; i < 8; i++) {
      const base = 120 + Math.random() * 40;
      for (let y = i * plank; y < (i + 1) * plank; y++) for (let x = 0; x < W; x += 2) {
        const n = (G.noise(x * 0.03 + i * 7, y * 0.6) - 0.5) * 40 + (Math.random() - 0.5) * 14;
        const v = base + n; g.fillStyle = `rgb(${v * 0.78 | 0},${v * 0.6 | 0},${v * 0.42 | 0})`; g.fillRect(x, y, 2, 1);
      }
      g.fillStyle = 'rgba(25,15,8,.85)'; g.fillRect(0, i * plank, W, 2);
      const off = Math.random() * W; g.fillRect(off, i * plank, 2, plank); // butt joint
      g.fillStyle = 'rgba(40,30,20,.6)'; for (const sx of [off + 6, off - 8]) { g.fillRect((sx + W) % W, i * plank + 6, 2, 2); g.fillRect((sx + W) % W, (i + 1) * plank - 8, 2, 2); }
    }
    return G.tex(c);
  }
  function calcadaoTex() {
    // Copacabana: black and white Portuguese stone waves running along the beach
    const N = 512, c = G.cv(N, N), g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N;                 // u across (16 m), v along (16 m)
      const w = u * 7 + 0.5 * Math.sin(v * Math.PI * 2 * 4) + 0.12 * Math.sin(v * Math.PI * 2 * 8 + 1);
      const f = w - Math.floor(w), black = f < 0.5;
      const edge = Math.min(Math.abs(f - 0.5), f, 1 - f);
      // stone cobbles: tiny grid with mortar
      const sx = (x % 6), sy = (y % 6) + ((x / 6 | 0) % 2) * 3;
      const mortar = sx === 0 || (sy % 6) === 0 ? 0.65 : 1;
      let base = black ? 40 + Math.random() * 16 : 214 + Math.random() * 22;
      if (edge < 0.02) base = black ? base + 30 : base - 30;
      const v2 = base * mortar, i = (y * N + x) * 4;
      d[i] = v2; d[i + 1] = v2 * (black ? 1 : 0.965); d[i + 2] = v2 * (black ? 1 : 0.9); d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return G.tex(c);
  }
  function frondTex() {
    const W = 512, H = 128, c = G.cv(W, H), g = c.getContext('2d');
    g.clearRect(0, 0, W, H);
    // rachis along x at the middle, leaflets drooping to both sides, shorter at the tip
    g.strokeStyle = '#9aa048'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, H / 2); g.lineTo(W, H / 2); g.stroke();
    for (let x = 6; x < W - 4; x += 5) {
      const t = x / W, len = (H / 2 - 4) * Math.sin(Math.min(1, t * 1.3 + 0.1) * Math.PI * 0.95) * (0.85 + Math.random() * 0.15);
      for (const s of [-1, 1]) {
        const gr = 70 + Math.random() * 50;
        g.strokeStyle = `rgb(${90 + Math.random() * 40 | 0},${gr + 70 | 0},${35 + Math.random() * 20 | 0})`;
        g.lineWidth = 3.2; g.beginPath(); g.moveTo(x, H / 2); g.quadraticCurveTo(x + 10, H / 2 + s * len * 0.5, x + 22, H / 2 + s * len); g.stroke();
      }
    }
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = G.maxAniso; return t;
  }
  function stripeTex(a, b, n = 8) {
    const c = G.cv(64, 256), g = c.getContext('2d');
    for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(0, (i * 256) / n, 64, 256 / n); }
    return G.tex(c);
  }
  function chevronTex() {
    const c = G.cv(128, 256), g = c.getContext('2d'); g.fillStyle = '#1b1b1b'; g.fillRect(0, 0, 128, 256);
    g.fillStyle = '#ffc61a';
    for (let y = -64; y < 320; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(64, y - 40); g.lineTo(128, y); g.lineTo(128, y + 26); g.lineTo(64, y - 14); g.lineTo(0, y + 26); g.fill(); }
    return G.tex(c);
  }

  // ---------------------------------------------------------------- state for update()
  let wheel = null, gondolas = null, beam = null, lhGlow = null, palmsMat = null, boats = [], boatMeshes = [], birds = [], bulbU = null, lampGlowMat = null;
  const FW = G.FERRIS, PIER = G.PIER, D = PIER.deck;

  // ================================================================== PIER
  function buildPier(scene) {
    const wood = woodTex();
    const deckMat = new T.MeshStandardMaterial({ map: wood, roughness: 0.82, metalness: 0 });
    const pl = PIER.plat, hw = PIER.hw, rx = PIER.x0 + PIER.ramp; // 446
    const groundAt = (z) => Math.max(G.terrain(PIER.x0, z), 0) + 0.02;
    const g0 = groundAt(0);
    // deck slabs (top at D)
    const deck = [
      worldUV(box(pl.x0 - rx, 0.45, hw * 2, (rx + pl.x0) / 2, D - 0.225, 0), 1 / 2.4),
      worldUV(box(pl.x1 - pl.x0, 0.45, pl.z1 - pl.z0, (pl.x0 + pl.x1) / 2, D - 0.225, (pl.z0 + pl.z1) / 2), 1 / 2.4),
    ];
    // ramp slab
    { const L = rx - PIER.x0, rise = D - g0, g = new T.BoxGeometry(Math.hypot(L, rise), 0.45, hw * 2);
      g.rotateZ(Math.atan2(rise, L)); g.translate((PIER.x0 + rx) / 2, (g0 + D) / 2 - 0.225, 0); deck.push(worldUV(g, 1 / 2.4)); }
    const deckMesh = new T.Mesh(G.merge(deck), deckMat); deckMesh.receiveShadow = deckMesh.castShadow = true; scene.add(deckMesh);
    // stringers / cross beams under the deck (dark wet wood)
    const under = [];
    for (const z of [-hw + 0.6, -3.3, 3.3, hw - 0.6]) under.push(box(pl.x0 - rx, 0.6, 0.35, (rx + pl.x0) / 2, D - 0.75, z));
    for (let x = rx + 3; x < pl.x0; x += 6) under.push(box(0.35, 0.5, hw * 2 + 0.6, x, D - 1.0, 0));
    for (let z = pl.z0 + 3; z < pl.z1; z += 7) under.push(box(pl.x1 - pl.x0, 0.6, 0.35, (pl.x0 + pl.x1) / 2, D - 0.75, z));
    // fascia boards along the deck edge (clean silhouette)
    under.push(box(pl.x0 - rx, 0.5, 0.12, (rx + pl.x0) / 2, D - 0.3, hw + 0.06), box(pl.x0 - rx, 0.5, 0.12, (rx + pl.x0) / 2, D - 0.3, -hw - 0.06));
    for (const z of [pl.z0 - 0.06, pl.z1 + 0.06]) under.push(box(pl.x1 - pl.x0, 0.5, 0.12, (pl.x0 + pl.x1) / 2, D - 0.3, z));
    under.push(box(0.12, 0.5, pl.z1 - pl.z0, pl.x1 + 0.06, D - 0.3, 0));
    const darkWood = new T.MeshStandardMaterial({ color: 0x4a3626, roughness: 0.9 });
    const um = new T.Mesh(G.merge(under), darkWood); um.castShadow = true; scene.add(um);
    // piles (instanced) with barnacle-dark bottoms via vertex color
    const piles = [];
    for (let x = rx + 3; x < pl.x0; x += 6) for (const z of [-hw + 0.6, 0, hw - 0.6]) piles.push([x, z]);
    for (let x = pl.x0 + 3; x <= pl.x1 - 1; x += 7) for (let z = pl.z0 + 1; z <= pl.z1 - 1; z += 7) piles.push([x, z]);
    const pileGeo = new T.CylinderGeometry(0.32, 0.38, 1, 10); pileGeo.translate(0, 0.5, 0);
    { const p = pileGeo.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = y < 0.55 ? 0.35 : 1; c[i * 3] = 0.42 * k; c[i * 3 + 1] = 0.33 * k; c[i * 3 + 2] = 0.25 * k; } pileGeo.setAttribute('color', new T.BufferAttribute(c, 3)); }
    const pileMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    inst(pileGeo, pileMat, piles, ([x, z], i, m) => { const b = Math.min(G.terrain(x, z), G.WL) - 2; m.compose(P.set(x, b, z), Q.identity(), S.set(1, D - 0.5 - b, 1)); });

    // railings: posts + two rails, white painted wood. Runs are [x0,y0,z0,x1,y1,z1]
    const runs = [
      [PIER.x0, g0, -hw, rx, D, -hw], [PIER.x0, g0, hw, rx, D, hw],
      [rx, D, -hw, pl.x0, D, -hw], [rx, D, hw, pl.x0, D, hw],
      [pl.x0, D, pl.z0, pl.x0, D, -hw], [pl.x0, D, hw, pl.x0, D, pl.z1],
      [pl.x0, D, pl.z0, pl.x1, D, pl.z0], [pl.x0, D, pl.z1, pl.x1, D, pl.z1],
    ]; // the far end (x = pl.x1) stays open on purpose
    const rails = [], posts = [];
    for (const [x0, y0, z0, x1, y1, z1] of runs) {
      const a = new V3(x0, y0, z0), b = new V3(x1, y1, z1), L = a.distanceTo(b);
      for (const hgt of [1.08, 0.58]) rails.push(cylBetween(a.clone().setY(y0 + hgt), b.clone().setY(y1 + hgt), 0.06, 0.06, 6));
      rails.push(cylBetween(a.clone().setY(y0 + 1.1), b.clone().setY(y1 + 1.1), 0.1, 0.1, 4)); // hand rail
      const n = Math.max(1, Math.round(L / 2.4));
      for (let k = 0; k <= n; k++) posts.push(new V3().lerpVectors(a, b, k / n));
      const cy0 = Math.min(y0, y1) - 0.4;
      G.addCol(Math.min(x0, x1) - 0.25, Math.max(x0, x1) + 0.25, Math.min(z0, z1) - 0.25, Math.max(z0, z1) + 0.25, Math.max(y0, y1) + 1.2, false, cy0);
    }
    const white = new T.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.55 });
    const rm = new T.Mesh(G.merge(rails), white); rm.castShadow = true; scene.add(rm);
    const postGeo = new T.BoxGeometry(0.16, 1.2, 0.16); postGeo.translate(0, 0.6, 0);
    NR(inst(postGeo, white, posts, (p, i, m) => m.makeTranslation(p.x, p.y, p.z)));

    // lamps: cast-iron posts with double globes every 20 m on both rails + platform
    const lamps = [];
    for (let x = rx + 10; x < pl.x0; x += 20) lamps.push([x, -hw + 0.3], [x, hw - 0.3]);
    for (let x = pl.x0 + 10; x < pl.x1; x += 22) lamps.push([x, pl.z0 + 0.3], [x, pl.z1 - 0.3]);
    const lpGeo = G.merge([
      (() => { const g = new T.CylinderGeometry(0.09, 0.16, 4.6, 8); g.translate(0, 2.3, 0); return g; })(),
      (() => { const g = new T.CylinderGeometry(0.25, 0.3, 0.5, 8); g.translate(0, 0.25, 0); return g; })(),
      (() => { const g = new T.TorusGeometry(0.45, 0.05, 5, 12, Math.PI); g.translate(0, 4.4, 0); return g; })(),
    ]);
    const iron = new T.MeshStandardMaterial({ color: 0x1d2328, roughness: 0.4, metalness: 0.6 });
    inst(lpGeo, iron, lamps, ([x, z], i, m) => m.makeTranslation(x, D, z));
    const globeGeo = G.merge([(() => { const g = new T.SphereGeometry(0.22, 12, 8); g.translate(-0.45, 4.4, 0); return g; })(), (() => { const g = new T.SphereGeometry(0.22, 12, 8); g.translate(0.45, 4.4, 0); return g; })(), (() => { const g = new T.SphereGeometry(0.26, 12, 8); g.translate(0, 4.9, 0); return g; })()]);
    lampGlowMat = glow(new T.Color(0.42, 0.4, 0.36), new T.Color(6, 4.2, 2.2));
    inst(globeGeo, lampGlowMat, lamps, ([x, z], i, m) => m.makeTranslation(x, D, z), false);
    for (const [x, z] of lamps) G.addCol(x - 0.2, x + 0.2, z - 0.2, z + 0.2, D + 4.5, false, D - 0.5);
    // light pools on the deck at night
    const pool = (() => { const c = G.cv(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,190,120,1)'); gr.addColorStop(1, 'rgba(255,150,60,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); })();
    const poolMat = new T.MeshBasicMaterial({ map: pool, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
    const poolGeo = new T.PlaneGeometry(7, 7); poolGeo.rotateX(-Math.PI / 2);
    NR(inst(poolGeo, poolMat, lamps, ([x, z], i, m) => m.makeTranslation(x, D + 0.03, z * 0.8), false));
    G.pierPoolMat = poolMat;

    // benches + a few stalls on the platform
    const bench = G.merge([box(1.8, 0.08, 0.5, 0, 0.45, 0), box(1.8, 0.4, 0.06, 0, 0.72, -0.24), box(0.08, 0.45, 0.45, -0.8, 0.22, 0), box(0.08, 0.45, 0.45, 0.8, 0.22, 0)]);
    const benches = [];
    for (let x = rx + 20; x < pl.x0; x += 20) benches.push([x, -hw + 1.0, 0], [x, hw - 1.0, Math.PI]);
    NR(inst(bench, new T.MeshStandardMaterial({ color: 0x8a5a36, roughness: 0.7 }), benches, ([x, z, r], i, m) => m.makeRotationY(r).setPosition(x, D, z)));

    // walkable surfaces
    const L = rx - PIER.x0;
    G.heightFns.push((x, z) => {
      if (x < PIER.x0 || x > pl.x1) return -Infinity;
      if (Math.abs(z) <= hw && x < rx) return g0 + (D - g0) * ((x - PIER.x0) / L);
      if (Math.abs(z) <= hw && x <= pl.x0) return D;
      if (x >= pl.x0 && z >= pl.z0 && z <= pl.z1) return D;
      return -Infinity;
    });
  }

  // ================================================================== FERRIS WHEEL
  function buildFerris(scene) {
    const WX = FW.x, WZ = FW.z, cx = 0, cz = 0, hubY = D + FW.hub, r = FW.r, half = 3.2;
    const steel = new T.MeshStandardMaterial({ color: 0xf4f4f6, roughness: 0.3, metalness: 0.75 });
    // ---- static: A-frame legs, axle, base platform, booth
    const st = [];
    for (const s of [-1, 1]) {
      const zf = cz + s * (half + 3.2), za = cz + s * (half + 0.6);
      const top = new V3(cx, hubY, za);
      st.push(cylBetween(new V3(cx - 17, D, zf + s * 3), top, 0.55, 0.38, 10), cylBetween(new V3(cx + 17, D, zf + s * 3), top, 0.55, 0.38, 10));
      st.push(cylBetween(new V3(cx - 11, D + 12, zf + s * 2.1), new V3(cx + 11, D + 12, zf + s * 2.1), 0.22, 0.22, 6));
      st.push(cylBetween(new V3(cx - 5.4, D + 26, zf + s * 1.0), new V3(cx + 5.4, D + 26, zf + s * 1.0), 0.18, 0.18, 6));
      st.push(cylBetween(new V3(cx - 17, D, zf + s * 3), new V3(cx + 5.4, D + 26, zf + s * 1.0), 0.14, 0.14, 6));
      st.push(cylBetween(new V3(cx + 17, D, zf + s * 3), new V3(cx - 5.4, D + 26, zf + s * 1.0), 0.14, 0.14, 6));
      for (const fx of [-17, 17]) st.push(box(2.6, 0.8, 2.6, cx + fx, D + 0.4, zf + s * 3));
    }
    st.push(cylBetween(new V3(cx, hubY, cz - half - 1.2), new V3(cx, hubY, cz + half + 1.2), 0.7, 0.7, 16));
    const sm = new T.Mesh(G.merge(st), steel); sm.castShadow = true; sm.rotation.y = Math.PI / 2; sm.position.set(WX, 0, WZ); scene.add(sm);
    // local (lx, lz) → world after the 90° yaw: wheel plane faces the beach (y-z plane)
    const W = (lx, lz) => [WX + lz, WZ - lx];
    const colL = (lx0, lx1, lz0, lz1, h, cam, y0) => { const [ax, az] = W(lx0, lz0), [bx, bz] = W(lx1, lz1); G.addCol(Math.min(ax, bx), Math.max(ax, bx), Math.min(az, bz), Math.max(az, bz), h, cam, y0); };
    const baseMat = new T.MeshStandardMaterial({ color: 0x2b2f3a, roughness: 0.6, metalness: 0.3 });
    const base = G.merge([box(14, 0.5, 8, cx, D + 0.25, cz), box(3.2, 2.6, 2.4, cx + 9, D + 1.3, cz + 6), box(3.6, 0.2, 2.8, cx + 9, D + 2.7, cz + 6)]);
    const bm = new T.Mesh(base, baseMat); bm.castShadow = bm.receiveShadow = true; bm.rotation.y = Math.PI / 2; bm.position.set(WX, 0, WZ); scene.add(bm);
    G.heightFns.push((x, z) => (Math.abs(x - WX) < 4 && Math.abs(z - WZ) < 7 ? D + 0.5 : -Infinity));
    for (const s of [-1, 1]) for (const fx of [-17, 17]) { const zf = cz + s * (half + 6.4); colL(cx + fx - 1.4, cx + fx + 1.4, zf - 1.4, zf + 1.4, D + 30, true, D - 1); }
    colL(cx + 7.4, cx + 10.6, cz + 4.8, cz + 7.2, D + 2.8, false, D - 1);

    // ---- rotating wheel (plane x-y, axis z)
    const yaw = new T.Group(); yaw.position.set(WX, hubY, WZ); yaw.rotation.y = Math.PI / 2; scene.add(yaw);
    wheel = new T.Group(); yaw.add(wheel);
    const wg = [];
    for (const s of [-1, 1]) {
      const z = s * half;
      const outer = new T.TorusGeometry(r, 0.32, 6, 120); outer.translate(0, 0, z); wg.push(outer);
      const inner = new T.TorusGeometry(r - 3.2, 0.22, 6, 120); inner.translate(0, 0, z); wg.push(inner);
      const hubR = new T.TorusGeometry(2.4, 0.3, 6, 24); hubR.translate(0, 0, z); wg.push(hubR);
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2, a2 = ((k + 0.5) / 24) * Math.PI * 2;
        // tangent-offset spokes (like a bicycle wheel)
        wg.push(cylBetween(new V3(Math.cos(a + 0.5) * 2.4, Math.sin(a + 0.5) * 2.4, z * 0.6), new V3(Math.cos(a) * r, Math.sin(a) * r, z), 0.07, 0.07, 4));
        // truss between inner and outer rim
        wg.push(cylBetween(new V3(Math.cos(a) * (r - 3.2), Math.sin(a) * (r - 3.2), z), new V3(Math.cos(a2) * r, Math.sin(a2) * r, z), 0.06, 0.06, 4));
        wg.push(cylBetween(new V3(Math.cos(a2) * (r - 3.2), Math.sin(a2) * (r - 3.2), z), new V3(Math.cos(a) * r, Math.sin(a) * r, z), 0.06, 0.06, 4));
      }
    }
    for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; wg.push(cylBetween(new V3(Math.cos(a) * r, Math.sin(a) * r, -half), new V3(Math.cos(a) * r, Math.sin(a) * r, half), 0.12, 0.12, 6)); }
    const wm = new T.Mesh(G.merge(wg), steel); wm.castShadow = true; wheel.add(wm);

    // ---- LED bulbs (one instanced mesh, chasing pattern in the shader)
    const bulbs = [];
    for (const s of [-1, 1]) {
      for (let k = 0; k < 96; k++) { const a = (k / 96) * Math.PI * 2; bulbs.push([Math.cos(a) * (r + 0.35), Math.sin(a) * (r + 0.35), s * half, k / 96, 1]); }
      for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; for (let j = 1; j <= 7; j++) { const f = j / 8, rr = 2.4 + (r - 2.4) * f; bulbs.push([Math.cos(a + 0.5 * (1 - f)) * rr, Math.sin(a + 0.5 * (1 - f)) * rr, s * half * (0.6 + 0.4 * f) + s * 0.12, k / 24, f]); } }
    }
    const bGeo = new T.SphereGeometry(0.2, 6, 4);
    const aK = new Float32Array(bulbs.length * 2); bulbs.forEach((b, i) => { aK[i * 2] = b[3]; aK[i * 2 + 1] = b[4]; });
    bGeo.setAttribute('aK', new T.InstancedBufferAttribute(aK, 2));
    bulbU = { uTime: G.U.time, uNight: night };
    const bMat = new T.ShaderMaterial({
      uniforms: bulbU, toneMapped: false,
      vertexShader: `attribute vec2 aK; varying vec2 vK; varying vec3 vC;
        void main(){ vK = aK; vC = instanceColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uTime; uniform float uNight; varying vec2 vK; varying vec3 vC;
        void main(){
          float mode = mod(floor(uTime / 8.0), 3.0);
          float chase = 0.5 + 0.5 * sin(vK.x * 6.2831 * 12.0 - uTime * 5.0);
          float radial = 0.5 + 0.5 * sin(vK.y * 18.0 - uTime * 6.0);
          float sparkle = step(0.5, fract(sin(dot(vK, vec2(91.7, 17.3)) + floor(uTime * 6.0)) * 43758.5));
          float p = mode < 0.5 ? chase : (mode < 1.5 ? radial : mix(0.35, 1.0, sparkle));
          float lit = mix(0.35, 0.25 + 3.4 * p, uNight);
          gl_FragColor = vec4(vC * lit + vec3(0.05), 1.0);
        }`,
    });
    const bm2 = new T.InstancedMesh(bGeo, bMat, bulbs.length);
    const pal = [new T.Color(1, 0.2, 0.55), new T.Color(0.2, 0.75, 1), new T.Color(1, 0.8, 0.25), new T.Color(0.6, 0.3, 1), new T.Color(0.3, 1, 0.6)];
    bulbs.forEach((b, i) => { M.makeTranslation(b[0], b[1], b[2]); bm2.setMatrixAt(i, M); bm2.setColorAt(i, b[4] === 1 ? pal[(i >> 3) % pal.length] : pal[(Math.floor(b[3] * 24) + 1) % pal.length]); });
    wheel.add(bm2);
    G.ferrisBulbs = bulbs.length;

    // ---- gondolas (stay upright): body + window band + roof + hanger
    const body = new T.CylinderGeometry(1.25, 1.1, 1.0, 10); body.translate(0, -2.9, 0); col(body, '#ffffff');
    const win = new T.CylinderGeometry(1.27, 1.25, 0.9, 10, 1, true); win.translate(0, -1.95, 0); col(win, '#1a2430');
    const roof = new T.ConeGeometry(1.45, 0.7, 10); roof.translate(0, -1.15, 0); col(roof, '#ffffff');
    const hang = new T.CylinderGeometry(0.06, 0.06, 0.9, 4); hang.translate(0, -0.45, 0); col(hang, '#cfd3d8');
    const floor = new T.CylinderGeometry(1.1, 0.9, 0.25, 10); floor.translate(0, -3.5, 0); col(floor, '#30343a');
    const gMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.2 });
    gondolas = new T.InstancedMesh(G.merge([body, win, roof, hang, floor]), gMat, 24);
    const gc = ['#e6384f', '#f2a81d', '#2a9df4', '#3fc27a', '#b04ce0', '#ff6f3c'];
    for (let k = 0; k < 24; k++) gondolas.setColorAt(k, new T.Color(gc[k % gc.length]));
    gondolas.castShadow = true; gondolas.frustumCulled = false; scene.add(gondolas);
  }

  // ================================================================== LIGHTHOUSE
  function buildLighthouse(scene) {
    const { x, z } = G.LIGHTHOUSE; let gy = 1e9;
    for (let a = 0; a < 6.28; a += 0.8) gy = Math.min(gy, G.terrain(x + Math.cos(a) * 5, z + Math.sin(a) * 5));
    const H = 26;
    const tower = new T.CylinderGeometry(2.2, 3.3, H, 28, 1, true); tower.translate(0, H / 2, 0);
    const tMat = new T.MeshStandardMaterial({ map: stripeTex('#f4f1ea', '#c8282e', 6), roughness: 0.5 });
    tMat.map.wrapS = T.ClampToEdgeWrapping;
    const tm = new T.Mesh(tower, tMat); tm.position.set(x, gy - 0.5, z); tm.castShadow = true; scene.add(tm);
    const parts = [];
    const base = new T.CylinderGeometry(4.2, 4.6, 2.2, 20); base.translate(0, 1.1 - 0.5, 0); parts.push(col(base, '#8e8a82'));
    const gal = new T.CylinderGeometry(3.4, 2.6, 0.5, 24); gal.translate(0, H + 0.25 - 0.5, 0); parts.push(col(gal, '#2a2d31'));
    for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; parts.push(box(0.08, 1.0, 0.08, Math.cos(a) * 3.25, H + 1.0 - 0.5, Math.sin(a) * 3.25, '#2a2d31')); }
    const rail = new T.TorusGeometry(3.25, 0.06, 4, 32); rail.rotateX(Math.PI / 2); rail.translate(0, H + 1.5 - 0.5, 0); parts.push(col(rail, '#2a2d31'));
    const lbase = new T.CylinderGeometry(1.8, 1.8, 0.6, 16); lbase.translate(0, H + 0.8 - 0.5, 0); parts.push(col(lbase, '#c8282e'));
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; parts.push(box(0.1, 2.4, 0.1, Math.cos(a) * 1.6, H + 2.3 - 0.5, Math.sin(a) * 1.6, '#202326')); }
    const cap = new T.ConeGeometry(2.1, 1.6, 16); cap.translate(0, H + 4.3 - 0.5, 0); parts.push(col(cap, '#c8282e'));
    const ball = new T.SphereGeometry(0.3, 8, 6); ball.translate(0, H + 5.3 - 0.5, 0); parts.push(col(ball, '#202326'));
    // keeper's house
    parts.push(box(8, 4, 6, 9, 2 - 0.5, 4, '#efe9dc'), (() => { const g = new T.ConeGeometry(6.2, 2.6, 4); g.rotateY(Math.PI / 4); g.scale(1, 1, 0.78); g.translate(9, 5.3 - 0.5, 4); return col(g, '#a8442c'); })());
    const pm = new T.Mesh(G.merge(parts), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })); pm.position.set(x, gy, z); pm.castShadow = pm.receiveShadow = true; scene.add(pm);
    // lantern glass (glows at night)
    const lantern = new T.Mesh(new T.CylinderGeometry(1.5, 1.5, 2.2, 16), glow(new T.Color(0.6, 0.65, 0.6), new T.Color(3.2, 2.8, 1.8)));
    lantern.position.set(x, gy + H + 2.3 - 0.5, z); scene.add(lantern);
    G.addCol(x - 3.4, x + 3.4, z - 3.4, z + 3.4, gy + H + 5);
    G.addCol(x + 5, x + 13, z + 1, z + 7, gy + 6);
    // rotating beam: two long additive cones
    const bGeo = new T.CylinderGeometry(0.4, 14, 260, 20, 1, true); bGeo.translate(0, 130, 0); bGeo.rotateZ(-Math.PI / 2);
    const bMat = new T.ShaderMaterial({
      uniforms: { uOp: { value: 0 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, toneMapped: false,
      vertexShader: 'varying float vD; varying vec3 vN; varying vec3 vV; varying vec3 vA; void main(){ vA = normalize(mat3(modelViewMatrix) * vec3(1.0, 0.0, 0.0)); vD = position.x / 260.0; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float uOp; varying float vD; varying vec3 vN; varying vec3 vV; varying vec3 vA; void main(){ float f = pow(1.0 - clamp(vD, 0.0, 1.0), 2.2); float e = pow(abs(dot(vN, vV)), 1.5) * (1.0 - smoothstep(0.6, 0.9, abs(dot(vA, vV)))); gl_FragColor = vec4(vec3(1.0, 0.92, 0.7) * f * e * uOp, 1.0); }',
    });
    beam = new T.Group(); beam.position.copy(lantern.position);
    const b1 = new T.Mesh(bGeo, bMat), b2 = new T.Mesh(bGeo, bMat); b2.rotation.y = Math.PI; beam.add(b1, b2); beam.visible = false; scene.add(beam);
    beam.userData.mat = bMat;
    // glow sprite
    const c = G.cv(128, 128), g = c.getContext('2d'), gi = g.createImageData(128, 128);
    for (let py = 0; py < 128; py++) for (let px = 0; px < 128; px++) { const d = Math.hypot(px - 63.5, py - 63.5) / 64, a = d >= 1 ? 0 : Math.exp(-d * d * 9) * (1 - d) * (1 - d), q = (py * 128 + px) * 4; gi.data[q] = 255; gi.data[q + 1] = 232; gi.data[q + 2] = 190; gi.data[q + 3] = a * 255; }
    g.putImageData(gi, 0, 0);
    lhGlow = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), blending: T.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, opacity: 0 }));
    lhGlow.scale.setScalar(22); lhGlow.position.copy(lantern.position); scene.add(lhGlow);
    // rocks around the base (instanced, irregular)
    const rockGeo = new T.IcosahedronGeometry(1, 1); { const p = rockGeo.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.75 + G.noise(p.getX(i) * 3 + 2, p.getZ(i) * 3 + p.getY(i) * 2) * 0.5; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.7, p.getZ(i) * k); } rockGeo.computeVertexNormals(); }
    const rocks = [];
    for (let k = 0; k < 260; k++) { const a = R() * Math.PI * 2, d = 60 + R() * 60, rx = x + Math.cos(a) * d, rz = z + Math.sin(a) * d; const th = G.terrain(rx, rz); if (th > 6 || th < G.WL - 4) continue; rocks.push([rx, rz, (0.8 + R() * 3.5) * (th < G.WL ? 1.3 : 1), a]); }
    // cliff faces: big tall boulders ringing the headland where it drops into the sea
    for (let k = 0; k < 46; k++) { const a = (k / 46) * Math.PI * 2 + R() * 0.1, d = 92 + R() * 10, rx = x + Math.cos(a) * d, rz = z + Math.sin(a) * d; if (rx < G.coastX(rz) - 20) continue; rocks.push([rx, rz, 5 + R() * 5, a]); }
    const rk = inst(rockGeo, new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }), rocks, ([rx, rz, s, a], i, m) => m.compose(P.set(rx, Math.max(G.terrain(rx, rz), G.WL - 1.5) - s * 0.2, rz), Q.setFromEuler(E.set(R() * 0.6, a, R() * 0.5)), S.set(s * (0.8 + R() * 0.5), s * (s > 5 ? 1.6 : 0.8 + R() * 0.6), s * (0.8 + R() * 0.5))));
    rocks.forEach((r, i) => rk.setColorAt(i, new T.Color().setHSL(0.07 + R() * 0.04, 0.08 + R() * 0.1, 0.22 + R() * 0.16)));
  }

  // ================================================================== CALÇADÃO + BEACH
  function buildBeach(scene) {
    const PR = G.PROM, Z0 = -1000, Z1 = 1000;
    // promenade mosaic (split around the pier ramp so it stays visible)
    const cm = new T.MeshStandardMaterial({ map: calcadaoTex(), roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    cm.map.repeat.set(1, 1);
    const pg = new T.PlaneGeometry(PR.x1 - PR.x0, Z1 - Z0); pg.rotateX(-Math.PI / 2);
    { const uv = pg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i) * (Z1 - Z0) / 16); }
    const pm = new T.Mesh(pg, cm); pm.position.set((PR.x0 + PR.x1) / 2, 0.06, (Z0 + Z1) / 2); pm.receiveShadow = true; scene.add(pm);
    // curb toward the avenue + low wall to the sand
    const curb = G.merge([box(0.4, 0.3, Z1 - Z0, PR.x0 - 0.2, 0.15, (Z0 + Z1) / 2), box(0.5, 0.45, Z1 - Z0, PR.x1 + 0.25, 0.22, (Z0 + Z1) / 2)]);
    const cmesh = new T.Mesh(curb, new T.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.8 })); cmesh.receiveShadow = true; scene.add(cmesh);

    // ---------------- palms
    const H = 9;
    const trunk = new T.CylinderGeometry(0.14, 0.23, H, 7, 18, true); trunk.translate(0, H / 2, 0);
    { const p = trunk.attributes.position, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) { const y = p.getY(i), t = y / H, ring = 0.8 + 0.2 * Math.abs(Math.sin(y * 9)); p.setX(i, p.getX(i) * (1 + 0.15 * Math.abs(Math.sin(y * 9))) + 1.6 * t * t); const k = ring * (0.85 + t * 0.2); c[i * 3] = 0.42 * k; c[i * 3 + 1] = 0.34 * k; c[i * 3 + 2] = 0.25 * k; }
      trunk.setAttribute('color', new T.BufferAttribute(c, 3)); trunk.computeVertexNormals(); }
    const topX = 1.6, topY = H;
    const fronds = [], frondsL = [];
    const NF = 11;
    for (let k = 0; k < NF; k++) {
      const len = 4.2 + R() * 1.4, g = new T.PlaneGeometry(len, 1.3, 8, 2);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const u = Math.max(0, (p.getX(i) + len / 2) / len), v = p.getY(i); p.setXYZ(i, u * len, -Math.pow(u, 1.8) * (1.8 + R() * 0.2) + Math.abs(v) * 0.35, v); }
      g.computeVertexNormals();
      const up = k < 3 ? 0.55 : 0.05; // some fronds point upward (young leaves)
      g.rotateZ(up); g.rotateY((k / NF) * Math.PI * 2 + R() * 0.3); g.translate(topX, topY, 0);
      fronds.push(g);
      { // 6-triangle frond for palms in the distance, read from the detailed one
        const l = new T.PlaneGeometry(1, 1, 4, 1), q = l.attributes.position; for (let i = 0; i < 5; i++) { const s = i * 2; for (const [row, src] of [[0, 0], [1, 2]]) q.setXYZ(row * 5 + i, p.getX(src * 9 + s), p.getY(src * 9 + s), p.getZ(src * 9 + s)); } l.computeVertexNormals(); frondsL.push(l); }
    }
    const nuts = []; for (let k = 0; k < 4; k++) { const g = new T.SphereGeometry(0.17, 6, 4); const a = k * 1.6; g.translate(topX + Math.cos(a) * 0.25, topY - 0.35, Math.sin(a) * 0.25); nuts.push(col(g, '#5a4220')); }
    const crownGeo = G.merge(fronds);
    const fmat = new T.MeshStandardMaterial({ map: frondTex(), alphaTest: 0.45, side: T.DoubleSide, roughness: 0.7, color: 0xffffff, emissive: 0x2a3410, emissiveIntensity: 1 });
    fmat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = G.U.time;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float ph = instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.07;
        #else
          float ph = 0.0;
        #endif
        float reach = max(length(transformed.xz - vec2(${topX.toFixed(2)}, 0.0)) - 0.3, 0.0);
        transformed.y += sin(uTime * 1.7 + ph + reach * 0.6) * 0.045 * reach;
        transformed.x += sin(uTime * 1.1 + ph) * 0.03 * reach;`);
    };
    fmat.customProgramCacheKey = () => 'palmfrond';
    palmsMat = fmat;
    const palms = [];
    for (let z = -700; z <= 700; z += 15) { if (Math.abs(z) < 16) continue; palms.push([PR.x1 + 2.5 + R() * 0.8, z + (R() - 0.5) * 3]); }
    for (let k = 0; k < 70; k++) { const z = (R() * 2 - 1) * 980, x = PR.x1 + 8 + R() * 50; if (Math.abs(z) < 20) continue; palms.push([x, z]); }
    for (let z = -980; z <= 980; z += 26) if (Math.abs(z) > 708) palms.push([PR.x1 + 2.5, z]);
    for (let k = 0; k < 14; k++) { const a = R() * 6.28, d = 30 + R() * 50; const x = G.LIGHTHOUSE.x - 40 + Math.cos(a) * d, z = G.LIGHTHOUSE.z + 60 + Math.sin(a) * d; if (G.terrain(x, z) > 0.2) palms.push([x, z]); }
    const pr = palms.map(([x, z]) => [x, z, R() * Math.PI * 2, 0.8 + R() * 0.45, G.ground(x, z)]);
    const tm = inst(trunk, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), pr, ([x, z, r, s, y], i, m) => m.compose(P.set(x, y - 0.1, z), Q.setFromAxisAngle(UP, r), S.set(s, s, s)));
    const nm = inst(G.merge(nuts), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), pr, ([x, z, r, s, y], i, m) => m.compose(P.set(x, y - 0.1, z), Q.setFromAxisAngle(UP, r), S.set(s, s, s)), false);
    const cr = inst(crownGeo, fmat, pr, ([x, z, r, s, y], i, m) => m.compose(P.set(x, y - 0.1, z), Q.setFromAxisAngle(UP, r), S.set(s, s, s)));
    const tc = new T.Color(); pr.forEach((p, i) => cr.setColorAt(i, tc.setHSL(0.2 + R() * 0.06, 0.4 + R() * 0.2, 0.55 + R() * 0.15)));
    // custom depth material so frond shadows are leaf-shaped
    cr.customDepthMaterial = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: fmat.map, alphaTest: 0.45 });
    for (const [x, z, , s] of pr) G.addCol(x - 0.3 * s, x + 0.3 * s, z - 0.3 * s, z + 0.3 * s, 9, false);
    G.palms = pr.length; { const lt = new T.CylinderGeometry(0.15, 0.24, H, 4, 4, true); lt.translate(0, H / 2, 0); const p = lt.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) / H; p.setX(i, p.getX(i) + 1.6 * t * t); } lt.computeVertexNormals(); col(lt, '#63503b'); tm.userData.low = { geo: lt, d: 65 }; cr.userData.low = { geo: G.merge(frondsL), d: 65 }; }

    // ---------------- benches on the calçadão, facing the sea
    const bench = G.merge([box(0.5, 0.08, 1.9, 0, 0.45, 0), box(0.06, 0.42, 1.9, -0.24, 0.72, 0), box(0.45, 0.45, 0.08, 0, 0.22, -0.85), box(0.45, 0.45, 0.08, 0, 0.22, 0.85)]);
    const bl = []; for (let z = -690; z <= 690; z += 30) if (Math.abs(z) > 18) bl.push([PR.x1 - 1.6, z + 7]);
    NR(inst(bench, new T.MeshStandardMaterial({ color: 0x6e4a2e, roughness: 0.7 }), bl, ([x, z], i, m) => m.makeTranslation(x, 0.06, z)));

    // ---------------- kiosks (green Rio style, straw roof, counter)
    const kiosk = G.merge([
      col((() => { const g = new T.CylinderGeometry(2.0, 2.0, 2.4, 8); g.translate(0, 1.2, 0); return g; })(), '#1f8a4c'),
      col((() => { const g = new T.CylinderGeometry(2.25, 2.25, 0.18, 8); g.translate(0, 1.15, 0); return g; })(), '#efe6d2'),
      col((() => { const g = new T.CylinderGeometry(2.02, 2.02, 0.9, 8, 1, true); g.translate(0, 1.95, 0); return g; })(), '#20262c'),
      col((() => { const g = new T.ConeGeometry(3.6, 1.6, 8); g.translate(0, 3.2, 0); return g; })(), '#c7a463'),
      col((() => { const g = new T.CylinderGeometry(0.1, 0.1, 1.2, 6); g.translate(0, 4.4, 0); return g; })(), '#efe6d2'),
    ]);
    const kl = []; for (let z = -660; z <= 660; z += 110) if (Math.abs(z) > 30) kl.push([PR.x1 + 9, z + 20]);
    inst(kiosk, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), kl, ([x, z], i, m) => m.makeTranslation(x, G.ground(x, z), z));
    for (const [x, z] of kl) G.addCol(x - 2.1, x + 2.1, z - 2.1, z + 2.1, 4, false);
    // kiosk tables with umbrellas next to them become part of the umbrella set below

    // ---------------- umbrellas, towels, chairs
    const ups = [], towels = [], chairs = [];
    const uc = ['#e63946', '#f4a261', '#2a9d8f', '#ffd166', '#118ab2', '#ef476f', '#06d6a0', '#ffffff', '#ff7f11', '#7b2cbf'];
    for (let k = 0; k < 85; k++) {
      const z = (R() * 2 - 1) * 900; if (Math.abs(z) < 22) continue;
      const cx = G.coastX(z), x = PR.x1 + 25 + R() * Math.max(20, cx - PR.x1 - 70);
      const n = 1 + (R() * 3) | 0;
      for (let j = 0; j < n; j++) {
        const ux = x + (R() - 0.5) * 12, uz = z + (R() - 0.5) * 12, y = G.ground(ux, uz);
        if (y < G.WL + 0.1) continue;
        ups.push([ux, uz, y, G.pick(uc), R() * 0.25]);
        const ta = R() * 6.28; towels.push([ux + Math.cos(ta) * 1.6, uz + Math.sin(ta) * 1.6, y, G.pick(uc), ta]);
        if (R() < 0.6) chairs.push([ux - 1.2, uz + (R() - 0.5) * 2, y, G.pick(['#ffffff', '#1d6fa3', '#e9c46a', '#e76f51']), Math.PI / 2 + (R() - 0.5) * 0.5]);
      }
    }
    // canopy: 8 panels, scalloped edge, alternating shade
    const can = new T.ConeGeometry(1.5, 0.55, 16, 1, true); can.translate(0, 2.45, 0);
    { const p = can.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = Math.floor(((a + Math.PI) / (Math.PI * 2)) * 8) % 2 ? 1 : 0.82; c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = k; } can.setAttribute('color', new T.BufferAttribute(c, 3)); }
    const pole = col((() => { const g = new T.CylinderGeometry(0.03, 0.03, 2.6, 5); g.translate(0, 1.3, 0); return g; })(), '#e8e8e8');
    const umbMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: T.DoubleSide });
    const um = inst(G.merge([can, pole]), umbMat, ups, ([x, z, y, c, t], i, m) => m.compose(P.set(x, y - 0.2, z), Q.setFromEuler(E.set(t * 0.4, R() * 6, t * 0.3)), S.set(1, 1, 1)));
    ups.forEach((u, i) => um.setColorAt(i, new T.Color(u[3])));
    const tg = new T.PlaneGeometry(1.8, 0.9); tg.rotateX(-Math.PI / 2); tg.translate(0, 0.03, 0);
    const twm = inst(tg, new T.MeshStandardMaterial({ roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }), towels, ([x, z, y, c, a], i, m) => m.makeRotationY(a).setPosition(x, G.ground(x, z), z), false);
    towels.forEach((t, i) => twm.setColorAt(i, new T.Color(t[3]))); NR(twm);
    const chair = G.merge([box(0.6, 0.06, 1.3, 0, 0.3, 0.2), (() => { const g = new T.BoxGeometry(0.6, 0.06, 0.8); g.rotateX(-1.0); g.translate(0, 0.58, -0.62); return g; })(), box(0.04, 0.3, 0.04, -0.27, 0.15, 0.75), box(0.04, 0.3, 0.04, 0.27, 0.15, 0.75), box(0.04, 0.3, 0.04, -0.27, 0.15, -0.3), box(0.04, 0.3, 0.04, 0.27, 0.15, -0.3)]);
    const chm = inst(chair, new T.MeshStandardMaterial({ roughness: 0.6 }), chairs, ([x, z, y, c, a], i, m) => m.makeRotationY(a).setPosition(x, y, z));
    chairs.forEach((t, i) => chm.setColorAt(i, new T.Color(t[3]))); NR(chm); NR(nm); NR(pm);

    // ---------------- lifeguard towers
    const lg = G.merge([
      box(3.0, 2.2, 2.6, 0, 3.6, 0, '#f2f2ee'), box(3.0, 0.7, 2.62, 0, 4.2, 0, '#1c2e3e'),
      box(3.6, 0.2, 3.2, 0, 2.45, 0, '#d93a2b'), (() => { const g = new T.ConeGeometry(2.6, 1.0, 4); g.rotateY(Math.PI / 4); g.translate(0, 5.2, 0); return col(g, '#d93a2b'); })(),
      ...[[-1.3, -1.1], [1.3, -1.1], [-1.3, 1.1], [1.3, 1.1]].map(([a, b]) => box(0.18, 2.5, 0.18, a, 1.25, b, '#eaeaea')),
      (() => { const g = new T.BoxGeometry(1.0, 0.1, 3.6); g.rotateX(0.75); g.translate(-0.5, 1.25, -2.6); return col(g, '#c9c3b5'); })(),
      box(0.06, 2.2, 0.06, 1.7, 6.2, 0, '#dddddd'), box(0.9, 0.5, 0.02, 2.15, 7.0, 0, '#ff3b30'),
    ]);
    const towers = []; for (let z = -800; z <= 800; z += 200) { const zz = z + 60; towers.push([G.coastX(zz) - 55, zz]); }
    inst(lg, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), towers, ([x, z], i, m) => m.makeRotationY(Math.PI / 2).setPosition(x, G.ground(x, z), z));
    for (const [x, z] of towers) G.addCol(x - 1.8, x + 1.8, z - 1.8, z + 1.8, 6, false);

    // ---------------- volleyball nets
    const nets = [[505, 150], [520, -260], [495, 420]];
    const ng = [];
    const netC = G.cv(128, 32), nx = netC.getContext('2d'); nx.clearRect(0, 0, 128, 32); nx.strokeStyle = '#f5f5f5'; nx.lineWidth = 1.5;
    for (let i = 0; i <= 128; i += 6) { nx.beginPath(); nx.moveTo(i, 0); nx.lineTo(i, 32); nx.stroke(); } for (let j = 0; j <= 32; j += 6) { nx.beginPath(); nx.moveTo(0, j); nx.lineTo(128, j); nx.stroke(); }
    nx.fillStyle = '#ffffff'; nx.fillRect(0, 0, 128, 4);
    const netTex = new T.CanvasTexture(netC); netTex.wrapS = T.RepeatWrapping;
    for (const [x, z] of nets) {
      const y = G.ground(x, z);
      ng.push(box(0.1, 2.6, 0.1, x, y + 1.3, z - 4.8, '#e9e9e9'), box(0.1, 2.6, 0.1, x, y + 1.3, z + 4.8, '#e9e9e9'));
      // court lines (thin ropes)
      for (const [w, d, ox, oz] of [[16, 0.06, 0, -4], [16, 0.06, 0, 4], [0.06, 8, -8, 0], [0.06, 8, 8, 0]]) ng.push(box(w, 0.03, d, x + ox, y + 0.03, z + oz, '#2b6cb0'));
      G.addCol(x - 0.15, x + 0.15, z - 4.95, z - 4.65, 3, false); G.addCol(x - 0.15, x + 0.15, z + 4.65, z + 4.95, 3, false);
    }
    const nm2 = new T.Mesh(G.merge(ng), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })); nm2.castShadow = true; scene.add(nm2); NR(nm2);
    const netGeos = nets.map(([x, z]) => { const g = new T.PlaneGeometry(9.6, 1.0); g.rotateY(Math.PI / 2); g.translate(x, G.ground(x, z) + 2.0, z); return g; });
    scene.add(NR(new T.Mesh(G.merge(netGeos), new T.MeshBasicMaterial({ map: netTex, transparent: true, alphaTest: 0.3, side: T.DoubleSide }))));
  }

  // ================================================================== BOATS
  function buildBoats(scene) {
    // sailboat (+z = bow)
    const hull = new T.BoxGeometry(2.4, 1.0, 8, 1, 1, 4);
    { const p = hull.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), y = p.getY(i); const t = G.clamp((z - 1) / 3, 0, 1); p.setX(i, p.getX(i) * (1 - t * 0.92) * (y < 0 ? 0.7 : 1)); if (y < 0) p.setY(i, y - 0.2 * (1 - t)); } hull.computeVertexNormals(); }
    col(hull, '#f7f7f4'); hull.translate(0, 0.3, 0);
    const stripe = box(2.45, 0.12, 6.0, 0, 0.55, -0.6, '#1d3f72');
    const mast = col((() => { const g = new T.CylinderGeometry(0.06, 0.08, 11, 5); g.translate(0, 6.3, 0.6); return g; })(), '#d9d9d9');
    const sailG = (pts, hex) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(pts), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(6), 2)); g.computeVertexNormals(); return col(g, hex); };
    const main = sailG([0, 1.4, 0.7, 0, 11.4, 0.7, 0, 1.4, -3.6], '#fbfaf5');
    const jib = sailG([0, 1.2, 0.9, 0, 9.8, 0.75, 0, 1.2, 4.0], '#f3efe6');
    const sail = G.merge([hull, stripe, mast, main, jib]);
    // yacht
    const yh = new T.BoxGeometry(4.2, 1.8, 16, 1, 1, 6);
    { const p = yh.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), y = p.getY(i); const t = G.clamp((z - 2) / 6, 0, 1); p.setX(i, p.getX(i) * (1 - t * t * 0.9) * (y < 0 ? 0.75 : 1)); if (y > 0) p.setY(i, y + t * 0.5); } yh.computeVertexNormals(); }
    col(yh, '#fbfbfb'); yh.translate(0, 0.5, 0);
    const yacht = G.merge([yh, box(3.4, 1.4, 7, 0, 2.1, -2, '#f4f4f4'), box(3.45, 0.55, 6.6, 0, 2.2, -2, '#16202b'), box(2.6, 1.0, 4, 0, 3.3, -2.6, '#f4f4f4'), box(2.65, 0.4, 3.6, 0, 3.35, -2.6, '#16202b'), box(4.25, 0.15, 14, 0, 0.0, -0.5, '#0f3d5c')]);
    const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.05, side: T.DoubleSide });
    const list = [];
    const ok = (x, z) => G.isDeepWater(x, z, 3) && !(Math.abs(z) < 60 && x < 940);
    for (let k = 0; k < 40 && list.length < 16; k++) { const x = 860 + R() * 700, z = (R() * 2 - 1) * 1100; if (ok(x, z)) list.push({ x, z, h: R() * 6.28, kind: list.length % 3 === 2 ? 1 : 0, ph: R() * 6, sp: 0.6 + R() * 1.2 }); }
    boats = list;
    boatMeshes = [sail, yacht].map((g, kind) => { const m = new T.InstancedMesh(g, mat, Math.max(1, list.filter((b) => b.kind === kind).length)); m.castShadow = true; m.frustumCulled = false; scene.add(m); return m; });
    for (const b of list) G.addCol(b.x - 3, b.x + 3, b.z - 3, b.z + 3, 3, false, -5);
  }

  // ================================================================== STUNT RAMPS
  function buildRamps(scene) {
    const ramps = [
      { x: 470, z: 210, h: Math.PI / 2, L: 13, W: 6, H: 3.4 },   // on the sand, toward the sea
      { x: 520, z: -330, h: Math.PI / 2 + 0.25, L: 13, W: 6, H: 3.6 },
      { x: 862, z: 22, h: Math.PI / 2, L: 12, W: 6, H: 2.6, base: D }, // pier platform → launch off the open end into the sea
    ];
    const geos = [];
    for (const r of ramps) {
      const base = r.base ?? Math.max(G.terrain(r.x, r.z), G.WL), w = r.W / 2;
      r.y = base;
      // wedge in local coords (+z forward), slope from z=0 (h 0) to z=L (h H)
      const v = [[-w, 0, 0], [w, 0, 0], [w, r.H, r.L], [-w, r.H, r.L], [-w, 0, r.L], [w, 0, r.L]];
      const tri = [[0, 1, 2], [0, 2, 3], [4, 3, 2], [4, 2, 5], [0, 3, 4], [1, 5, 2], [0, 4, 5], [0, 5, 1]];
      const pos = [], uv = [];
      for (const [a, b, c] of tri) for (const i of [a, b, c]) { pos.push(...v[i]); uv.push((v[i][0] + w) / r.W, v[i][2] / r.L * 2); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv), 2));
      g.computeVertexNormals(); g.rotateY(r.h); g.translate(r.x, base, r.z); geos.push(g);
      const sh = Math.sin(r.h), ch = Math.cos(r.h);
      G.heightFns.push((x, z) => {
        const dx = x - r.x, dz = z - r.z, f = dx * sh + dz * ch, s = -dx * ch + dz * sh;
        if (f < 0 || f > r.L || Math.abs(s) > w) return -Infinity;
        return base + r.H * (f / r.L);
      });
    }
    const m = new T.Mesh(G.merge(geos), new T.MeshStandardMaterial({ map: chevronTex(), roughness: 0.6, metalness: 0.2, side: T.DoubleSide }));
    m.castShadow = m.receiveShadow = true; scene.add(m);
    G.stuntRamps = ramps;
  }

  // ================================================================== BIRDS
  async function buildBirds(scene) {
    const kinds = [['models/Flamingo.glb', 9, 2.4, 60, 1], ['models/Stork.glb', 7, 1.6, 34, 0]];
    for (const [url, n, span, alt, overSea] of kinds) {
      let gl; try { gl = await G.loadGLB(url); } catch (e) { console.warn('bird model', url, e); continue; }
      const src = gl.scene; const bb = new T.Box3().setFromObject(src), sz = new V3(); bb.getSize(sz);
      const k = span / Math.max(sz.x, sz.z, 1e-3);
      const cx = overSea ? 1050 : 560, cz = overSea ? -150 : 120, rad = overSea ? 260 : 180;
      for (let i = 0; i < n; i++) {
        const o = src.clone(true); o.scale.setScalar(k);
        o.traverse((c) => { if (c.isMesh) { c.castShadow = false; c.frustumCulled = false; } });
        scene.add(o); NR(o);
        const mix = new T.AnimationMixer(o); if (gl.animations[0]) { const a = mix.clipAction(gl.animations[0]); a.play(); a.time = Math.random() * a.getClip().duration; a.timeScale = 0.9 + Math.random() * 0.3; }
        // V formation offsets
        const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
        birds.push({ o, mix, cx, cz, rad, alt: alt + R() * 6, w: (overSea ? 0.045 : -0.06) * (0.9 + R() * 0.2), off: -row * 0.02, lat: side * row * 3.2, ph: R() * 6 });
      }
    }
  }

  // ================================================================== module
  G.register({
    name: 'props', label: 'Montando o píer e a roda-gigante…',
    async init(progress) {
      const scene = G.scene;
      buildPier(scene); progress(0.2, 'Pregando as tábuas do píer…');
      buildFerris(scene); progress(0.4, 'Acendendo a roda-gigante…');
      buildLighthouse(scene); progress(0.5, 'Subindo o farol…');
      buildBeach(scene); progress(0.75, 'Plantando coqueiros…');
      buildBoats(scene); buildRamps(scene); progress(0.85, 'Soltando os flamingos…');
      try { await buildBirds(scene); } catch (e) { console.warn(e); }
      progress(1, 'Praia pronta');
    },
    update(dt, t) {
      // Ferris wheel: slow rotation, gondolas stay upright
      if (wheel) {
        const rot = t * 0.045; wheel.rotation.z = rot;
        const cx = FW.x, cy = D + FW.hub, cz = FW.z;
        for (let k = 0; k < 24; k++) {
          const a = (k / 24) * Math.PI * 2 + rot, sw = Math.sin(t * 0.9 + k) * 0.025;
          M.compose(P.set(cx, cy + Math.sin(a) * FW.r, cz - Math.cos(a) * FW.r), Q.setFromAxisAngle(X_AX, sw), S.set(1, 1, 1));
          gondolas.setMatrixAt(k, M);
        }
        gondolas.instanceMatrix.needsUpdate = true;
      }
      if (beam && beam.visible) beam.rotation.y = t * 0.9;
      // boats bobbing
      if (boatMeshes.length) {
        const cnt = [0, 0];
        for (const b of boats) {
          const y = G.WL + Math.sin(t * b.sp + b.ph) * 0.18;
          E.set(Math.sin(t * b.sp * 0.8 + b.ph) * 0.04, b.h + Math.sin(t * 0.05 + b.ph) * 0.2, Math.sin(t * b.sp + b.ph * 1.3) * 0.07);
          M.compose(P.set(b.x, y, b.z), Q.setFromEuler(E), S.set(1, 1, 1));
          boatMeshes[b.kind].setMatrixAt(cnt[b.kind]++, M);
        }
        for (const m of boatMeshes) m.instanceMatrix.needsUpdate = true;
      }
      // birds
      for (const b of birds) {
        b.mix.update(dt);
        const a = t * b.w + b.ph * 0 + b.off, r = b.rad + b.lat;
        const x = b.cx + Math.cos(a) * r, z = b.cz + Math.sin(a) * r, y = b.alt + Math.sin(t * 0.4 + b.ph) * 2;
        b.o.position.set(x, y, z);
        const dx = -Math.sin(a) * Math.sign(b.w), dz = Math.cos(a) * Math.sign(b.w);
        b.o.rotation.set(0, Math.atan2(dx, dz), -Math.sign(b.w) * 0.18);
      }
    },
    onTime(p) {
      const n = p.night;
      for (const [m, d, nc] of glowMats) m.color.copy(d).lerp(nc, n);
      if (G.pierPoolMat) G.pierPoolMat.opacity = n * 0.3;
      if (beam) { beam.visible = n > 0.5; beam.userData.mat.uniforms.uOp.value = n * 0.55; }
      if (lhGlow) lhGlow.material.opacity = n;
    },
  });
})();

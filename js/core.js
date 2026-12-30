// ============================================================================
// SOLMAR CITY — core.js
// Shared engine: renderer, scene, camera, world layout, terrain, colliders,
// sky + water + environment, module registry. Every other file uses window.G.
// ============================================================================
(function () {
  const T = THREE;
  // The browser's own Math.hypot gives another last digit once the code is hot, and one digit is enough to deal the whole city differently.
  // This one is always the same (and faster).
  Math.hypot = function (a, b, c) { const n = arguments.length; if (n === 2) return Math.sqrt(a * a + b * b); if (n === 3) return Math.sqrt(a * a + b * b + c * c); let s = 0; for (let i = 0; i < n; i++) s += arguments[i] * arguments[i]; return Math.sqrt(s); };
  const G = (window.G = {});
  G.T = T;
  G.isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  G.mods = [];            // {name, init: async (progress)=>{}, update(dt,t), onTime(preset)}
  G.register = (m) => G.mods.push(m);
  G.U = { night: { value: 0 }, time: { value: 0 } }; // shared shader uniforms

  // ---------------------------------------------------------------- helpers
  let seed = 20261221;
  G.R = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  G.pick = (a) => a[(G.R() * a.length) | 0];
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  G.noise = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
  G.fbm = (x, y) => G.noise(x, y) * 0.5 + G.noise(x * 2.1 + 3.1, y * 2.1 + 1.7) * 0.25 + G.noise(x * 4.3 + 7.7, y * 4.3 + 2.9) * 0.125 + G.noise(x * 8.9, y * 8.9) * 0.0625;
  G.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  G.lerp = (a, b, t) => a + (b - a) * t;
  G.smooth = (a, b, x) => { const t = G.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  G.angD = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
  G.cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  G.merge = (geos) => T.BufferGeometryUtils.mergeBufferGeometries(geos.map((g) => (g.index ? g.toNonIndexed() : g)), false);
  // Faces of one model that lie in the same plane fight for the same pixels and flicker. Every shared builder (districts, shops,
  // houses, furniture, metro) sends its geometry through here once: of two overlapping faces the smaller one comes `passo` metres
  // out; when they were already a hair apart, the outer one stays the outer one. Positions change in place, nothing is hidden.
  // p0: where the vertices stood before an earlier pass; the order in depth is always the original one (a sign in front of its panel
  // stays in front, however far the panel had to come out).
  G.desempata = (g, passo = 0.02, perto = 0.0115, p0 = null) => {
    const pa = g.attributes.position; if (!pa || pa.isInterleavedBufferAttribute) return 0; const p = pa.array, ix = g.index ? g.index.array : null, n = ((ix ? ix.length : p.length / 3) / 3) | 0; if (n < 4 || n > 1e6) return 0;
    const vi = (t, k) => (ix ? ix[t * 3 + k] : t * 3 + k), by = new Map(), NX = new Float32Array(n * 3), DD = new Float64Array(n), D1 = p0 ? new Float64Array(n) : null, AR = new Float32Array(n), up = new Float32Array(n), fc = new Int32Array(n).fill(-1);
    for (let t = 0; t < n; t++) {
      const a = vi(t, 0) * 3, b = vi(t, 1) * 3, c = vi(t, 2) * 3, ax = p[b] - p[a], ay = p[b + 1] - p[a + 1], az = p[b + 2] - p[a + 2], bx = p[c] - p[a], by2 = p[c + 1] - p[a + 1], bz = p[c + 2] - p[a + 2];
      let x = ay * bz - az * by2, y = az * bx - ax * bz, z = ax * by2 - ay * bx; const l = Math.sqrt(x * x + y * y + z * z); if (l < 0.0012) continue; x /= l; y /= l; z /= l; AR[t] = l / 2; NX[t * 3] = x; NX[t * 3 + 1] = y; NX[t * 3 + 2] = z; DD[t] = x * p[a] + y * p[a + 1] + z * p[a + 2]; if (p0) { D1[t] = DD[t]; DD[t] = x * p0[a] + y * p0[a + 1] + z * p0[a + 2]; }
      const k = (Math.round(x * 60) + 64) * 16384 + (Math.round(y * 60) + 64) * 128 + Math.round(z * 60) + 64; let q = by.get(k); if (!q) by.set(k, (q = [])); q.push(t);
    }
    const T3 = (t, ax, ay, o) => { for (let k = 0; k < 3; k++) { const i = vi(t, k) * 3; o[k * 2] = p[i + ax]; o[k * 2 + 1] = p[i + ay]; } if ((o[2] - o[0]) * (o[5] - o[1]) - (o[3] - o[1]) * (o[4] - o[0]) < 0) { const u = o[2], v = o[3]; o[2] = o[4]; o[3] = o[5]; o[4] = u; o[5] = v; } return o; };
    const A6 = new Float64Array(6), B6 = new Float64Array(6), R = [new Float64Array(24), new Float64Array(24)];
    const comum = (s, t, ax, ay) => { // overlapping area of two triangles
      T3(s, ax, ay, A6); T3(t, ax, ay, B6); let P = R[0], Q = R[1], m = 3; for (let i = 0; i < 6; i++) P[i] = A6[i];
      for (let i = 0; i < 3 && m; i++) { const x0 = B6[i * 2], y0 = B6[i * 2 + 1], j = (i + 1) % 3, ex = B6[j * 2] - x0, ey = B6[j * 2 + 1] - y0; let w = 0; for (let k = 0; k < m; k++) { const k2 = (k + 1) % m, px = P[k * 2], py = P[k * 2 + 1], qx = P[k2 * 2], qy = P[k2 * 2 + 1], f = ex * (py - y0) - ey * (px - x0), h = ex * (qy - y0) - ey * (qx - x0); if (f >= 0) { Q[w * 2] = px; Q[w * 2 + 1] = py; w++; } if (f * h < 0) { const u = f / (f - h); Q[w * 2] = px + (qx - px) * u; Q[w * 2 + 1] = py + (qy - py) * u; w++; } } m = w; const z = P; P = Q; Q = z; }
      let S = 0; for (let k = 0; k < m; k++) { const k2 = (k + 1) % m; S += P[k * 2] * P[k2 * 2 + 1] - P[k2 * 2] * P[k * 2 + 1]; } return Math.abs(S) / 2; };
    const jan = p0 ? 0.08 : passo * 2.6; let mudou = 0; const FA = [], FD = [], FU = [], F0 = []; // faces: two triangles of one quad move together
    for (const L of by.values()) {
      if (L.length < 2) continue; const e = L[0] * 3, ax = Math.abs(NX[e]) > 0.6 ? 2 : 0, ay = Math.abs(NX[e + 1]) > 0.6 ? 2 : 1;
      const S = new Float64Array(L.length); for (let i = 0; i < L.length; i++) S[i] = Math.round((DD[L[i]] + 9000) * 1e4) * 1048576 + L[i]; S.sort(); const D = Array.from(S, (q) => q % 1048576);
      for (const t of L) { const u = t - 1; let f = -1; if (u >= 0 && fc[u] >= 0 && Math.abs(DD[t] - DD[u]) < 1e-3 && NX[t * 3] * NX[u * 3] + NX[t * 3 + 1] * NX[u * 3 + 1] + NX[t * 3 + 2] * NX[u * 3 + 2] > 0.9999) { let m = 0; for (let k = 0; k < 3; k++) for (let h = 0; h < 3; h++) { const a = vi(t, k) * 3, b = vi(u, h) * 3; if (Math.abs(p[a] - p[b]) + Math.abs(p[a + 1] - p[b + 1]) + Math.abs(p[a + 2] - p[b + 2]) < 1e-4) { m++; break; } } if (m > 1) f = fc[u]; } if (f < 0) { f = FA.length; FA.push(0); FD.push(DD[t]); F0.push(p0 ? D1[t] - DD[t] : 0); FU.push(F0[f]); } FA[f] += AR[t]; fc[t] = f; }
      let i0 = 0; while (i0 < D.length) { let i1 = i0 + 1; while (i1 < D.length && DD[D[i1]] - DD[D[i1 - 1]] < jan) i1++; if (i1 - i0 > 1) {
        const C = []; for (let i = i0; i < i1; i++) { const t = D[i]; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let k = 0; k < 3; k++) { const j = vi(t, k) * 3, u = p[j + ax], v = p[j + ay]; if (u < a0) a0 = u; if (u > a1) a1 = u; if (v < b0) b0 = v; if (v > b1) b1 = v; } C.push({ t, a0, a1, b0, b1 }); } C.sort((q, w) => q.a0 - w.a0);
        const PR = []; for (let i = 0; i < C.length; i++) { const q = C[i]; for (let j = i + 1; j < C.length && C[j].a0 < q.a1 - 0.004; j++) { const w = C[j]; if (w.b0 >= q.b1 - 0.004 || q.b0 >= w.b1 - 0.004) continue; const f = fc[q.t], h = fc[w.t]; if (f === h || Math.abs(FD[f] - FD[h]) >= jan) continue; if (comum(q.t, w.t, ax, ay) < 0.0012) continue; PR.push(f, h); } }
        for (let ps = 0, m = PR.length; ps < 9 && m; ps++) { m = 0; for (let i = 0; i < PR.length; i += 2) { const f = PR[i], h = PR[i + 1], d0 = FD[f] - FD[h], c = Math.abs(d0) > 0.0008 ? d0 > 0 : FA[f] !== FA[h] ? FA[f] < FA[h] : f > h; if ((c ? 1 : -1) * (d0 + FU[f] - FU[h]) >= perto) continue; const cima = c ? f : h, baixo = c ? h : f, alvo = FD[baixo] + FU[baixo] + passo - FD[cima]; if (FU[cima] < alvo - 1e-5) { FU[cima] = alvo; m = 1; mudou++; } } }
      } i0 = i1; }
      for (const t of L) up[t] = FU[fc[t]] - F0[fc[t]];
    }
    if (!mudou) return 0; const ja = new Uint8Array(p.length / 3);
    for (let t = 0; t < n; t++) if (up[t]) for (let k = 0; k < 3; k++) { const i = vi(t, k); if (ja[i]) continue; ja[i] = 1; for (let q = 0; q < 3; q++) p[i * 3 + q] += NX[t * 3 + q] * up[t]; }
    pa.needsUpdate = true; return mudou;
  };
  // the same between models of one building that stand in different draw calls (shell, signs, lamps, interior)
  G.desempataJuntos = (L, passo = 0.012, perto = 0.0036) => {
    L = L.filter((m) => m && m.isMesh && !m.isInstancedMesh && m.geometry.attributes.position && !m.geometry.attributes.position.isInterleavedBufferAttribute && !m.rotation.x && !m.rotation.y && !m.rotation.z); if (L.length < 2) return 0;
    let nv = 0, ni = 0; for (const m of L) { nv += m.geometry.attributes.position.count; ni += m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count; } const p = new Float32Array(nv * 3), po = new Float32Array(nv * 3), ix = new Uint32Array(ni); let v0 = 0, i0 = 0; const at = [];
    for (const m of L) { const a = m.geometry.attributes.position.array, b = m.geometry.userData.p0 || a, nn = m.userData.cima && m.geometry.attributes.normal ? m.geometry.attributes.normal.array : null, c = a.length / 3, x = m.geometry.index, o = m.position; for (let i = 0; i < c; i++) { po[(v0 + i) * 3] = b[i * 3] + o.x; po[(v0 + i) * 3 + 1] = b[i * 3 + 1] + o.y; po[(v0 + i) * 3 + 2] = b[i * 3 + 2] + o.z; if (nn) for (let q = 0; q < 3; q++) po[(v0 + i) * 3 + q] += nn[i * 3 + q] * 0.002; /* in a tie the sign wins */ p[(v0 + i) * 3] = a[i * 3] + o.x; p[(v0 + i) * 3 + 1] = a[i * 3 + 1] + o.y; p[(v0 + i) * 3 + 2] = a[i * 3 + 2] + o.z; } const n = x ? x.count : c; for (let i = 0; i < n; i++) ix[i0 + i] = v0 + (x ? x.array[i] : i); at.push([v0, c]); v0 += c; i0 += n; }
    const g0 = p.slice(), g = { attributes: { position: { array: p } }, index: { array: ix } }, r = G.desempata(g, passo, perto, po); for (const m of L) delete m.geometry.userData.p0; if (!r) return 0;
    L.forEach((m, k) => { const [o, c] = at[k], q = m.geometry.attributes.position, a = q.array; let mu = 0; for (let i = 0; i < c * 3; i++) { const d = p[o * 3 + i] - g0[o * 3 + i]; if (d) { a[i] += d; mu = 1; } } if (mu) q.needsUpdate = true; }); return r;
  };
  G.colorize = (geo, hex) => { const c = new T.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } geo.setAttribute('color', new T.BufferAttribute(a, 3)); return geo; };

  // ---------------------------------------------------------------- renderer
  const canvas = document.getElementById('c');
  const renderer = (G.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false }));
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.5;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  G.maxAniso = renderer.capabilities.getMaxAnisotropy();
  G.tex = (c, rx = 1, ry = 1, srgb = true) => { const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = G.maxAniso; if (srgb) t.encoding = T.sRGBEncoding; return t; };

  const scene = (G.scene = new T.Scene());
  scene.fog = new T.Fog(0xe8b48a, 400, 2600);
  const camera = (G.camera = new T.PerspectiveCamera(62, innerWidth / innerHeight, 0.4, 6000));
  camera.position.set(400, 6, 40);

  // ---------------------------------------------------------------- layout
  // City grid: vertical roads (constant x) at X0+i*S, horizontal (constant z) at Z0+j*S.
  Object.assign(G, { S: 100, RW: 16, NX: 12, NZ: 15, X0: 60000, Z0: 60000 });
  G.XMAX = G.X0 + (G.NX - 1) * G.S; // 400 = beach avenue
  G.ZMAX = G.Z0 + (G.NZ - 1) * G.S; // 700
  G.WL = -0.6;                       // sea level
  G.PROM = { x0: 60000, x1: 60016 };     // calçadão (wave-pattern promenade) east of beach avenue
  G.coastX = (z) => 70000 + 45 * Math.sin(z / 170) + 20 * Math.sin(z / 53 + 1);
  // Pier along z=0 from the promenade into the sea, with a wide platform at the end.
  G.PIER = { x0: 60424, x1: 60900, hw: 10, deck: 1.4, ramp: 22, plat: { x0: 60720, x1: 60900, z0: -42, z1: 42 } };
  G.FERRIS = { x: 60820, z: -24, r: 30, hub: 34 };     // hub height above deck
  G.LIGHTHOUSE = { x: 398, z: -1500 };
  G.blockCenter = (i, j) => [G.X0 + G.S / 2 + i * G.S, G.Z0 + G.S / 2 + j * G.S];

  // ---------------------------------------------------------------- terrain
  const terrain0 = (x, z) => {
    const cx = G.coastX(z);
    let h = 0;
    if (x > cx) h = G.WL - 0.06 - Math.min(16, (x - cx) * 0.055) - 0.55 * G.smooth(0, 8, x - cx);
    else if (x > G.PROM.x1) { const t = (x - G.PROM.x1) / (cx - G.PROM.x1); h = (G.WL + 0.1) * Math.pow(t, 1.6) + 0.35 * Math.sin(t * Math.PI) * (1 - t) + 0.12 * (G.noise(x * 0.08, z * 0.08) - 0.5) * (1 - t); }
    // rocky headland with the lighthouse
    const dl = Math.hypot(x - G.LIGHTHOUSE.x, z - G.LIGHTHOUSE.z);
    if (dl < 110) h = Math.max(h, 20 * (1 - G.smooth(25, 110, dl)) + 3 * G.fbm(x * 0.05, z * 0.05) - 1);
    return h;
  };
  G.ROAD = null; G.VILLAGE = { x: 9e5, z: 9e5, r: 1 }; G.roadInfo = () => ({ d: 1e9, h: 0, i: 1, t: 0 }); G.villageH = 0;
  G.terrain = (x, z) => {
    let h = terrain0(x, z);
    return h;
  };

  // Extra height providers (pier deck, ramps…): fn(x,z) -> height or -Infinity. Smooth surfaces only.
  G.heightFns = [];
  G.smoothGround = (x, z) => { let h = G.terrain(x, z); for (const f of G.heightFns) { const v = f(x, z); if (v > h) h = v; } return h; };
  G.isSidewalk = (x, z) => {
    if (G.cityWalk && G.cityWalk(x, z)) return true;
    if (x <= G.X0 || x >= G.XMAX || z <= G.Z0 || z >= G.ZMAX) return false;
    const lx = (((x - G.X0) % G.S) + G.S) % G.S, lz = (((z - G.Z0) % G.S) + G.S) % G.S, r = G.RW / 2;
    return lx > r && lx < G.S - r && lz > r && lz < G.S - r;
  };
  G.CURB = 0.25;
  G.ground = (x, z) => { const h = G.smoothGround(x, z); return G.isSidewalk(x, z) ? h + G.CURB : h; };
  G.isDeepWater = (x, z, depth = 1.3) => G.smoothGround(x, z) < G.WL - depth;

  // ---------------------------------------------------------------- colliders
  // Axis-aligned boxes in a spatial hash. o = {x,z} is pushed out of boxes.
  const CELL = 10, cells = new Map(), EMPTY = [];
  G.colliders = []; let stamp = 0;
  G.addCol = (x0, x1, z0, z1, h = 1e3, cam = true, y0) => {
    if (y0 === undefined) y0 = G.terrain ? Math.min(h - 4, G.terrain((x0 + x1) / 2, (z0 + z1) / 2) - 4) : -50; // nothing on the street reaches down into the tunnels
    const c = { x0, x1, z0, z1, h, cam, y0 };
    if (!G.solOn) G.colliders.push(c);
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++)
      for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
        const k = cx * 4096 + cz; let l = cells.get(k); if (!l) cells.set(k, (l = [])); l.push(c);
      }
    return c;
  };
  // rotated box (houses on curved streets): stored with its axis-aligned bounds + the real rotation
  G.addBox = (cx, cz, hw, hd, a, h = 1e3, cam = true, y0) => { const co = Math.abs(Math.cos(a)), si = Math.abs(Math.sin(a)), ex = hw * co + hd * si, ez = hw * si + hd * co, c = G.addCol(cx - ex, cx + ex, cz - ez, cz + ez, h, cam, y0); if (si > 0.02 && co > 0.02) c.rot = { cx, cz, c: Math.cos(a), s: Math.sin(a), hw, hd }; return c; };
  // Move a registered box in place (doors). Update the spatial hash when its swept
  // AABB crosses a cell boundary; preserve identity, height and camera flags.
  G.moveBox = (c, cx, cz, hw, hd, a) => {
    const co = Math.cos(a), si = Math.sin(a), ex = hw * Math.abs(co) + hd * Math.abs(si), ez = hw * Math.abs(si) + hd * Math.abs(co);
    const x0 = cx - ex, x1 = cx + ex, z0 = cz - ez, z1 = cz + ez;
    const ax0 = Math.floor(c.x0 / CELL), ax1 = Math.floor(c.x1 / CELL), az0 = Math.floor(c.z0 / CELL), az1 = Math.floor(c.z1 / CELL);
    const bx0 = Math.floor(x0 / CELL), bx1 = Math.floor(x1 / CELL), bz0 = Math.floor(z0 / CELL), bz1 = Math.floor(z1 / CELL);
    if (ax0 !== bx0 || ax1 !== bx1 || az0 !== bz0 || az1 !== bz1) {
      for (let x = ax0; x <= ax1; x++) for (let z = az0; z <= az1; z++) {
        if (x >= bx0 && x <= bx1 && z >= bz0 && z <= bz1) continue;
        const key = x * 4096 + z, l = cells.get(key), i = l ? l.indexOf(c) : -1;
        if (i !== -1) l.splice(i, 1);
        if (l && !l.length) cells.delete(key);
      }
      for (let x = bx0; x <= bx1; x++) for (let z = bz0; z <= bz1; z++) {
        if (x >= ax0 && x <= ax1 && z >= az0 && z <= az1) continue;
        const key = x * 4096 + z; let l = cells.get(key); if (!l) cells.set(key, l = []); l.push(c);
      }
    }
    Object.assign(c, { x0, x1, z0, z1 });
    Object.assign(c.rot || (c.rot = {}), { cx, cz, c: co, s: si, hw, hd });
    return c;
  };
  // colliders that come and go with the player (solido.js); L = cell keys touched
  G.delCols = (list) => { const K = new Set(); for (const c of list) { c.dead = 1; for (let cx = Math.floor(c.x0 / CELL); cx <= Math.floor(c.x1 / CELL); cx++) for (let cz = Math.floor(c.z0 / CELL); cz <= Math.floor(c.z1 / CELL); cz++) K.add(cx * 4096 + cz); } for (const k of K) { const l = cells.get(k); if (!l) continue; let n = 0; for (const c of l) if (!c.dead) l[n++] = c; l.length = n; } };
  G.colsNear = (x, z) => cells.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)) || EMPTY;
  // returns hit normal {x,z} or null. y = bottom of the object (to fly over low boxes)
  G.pushOut = (o, r, y = 0) => {
    let hit = null;
    const ax0 = Math.floor((o.x - r) / CELL), ax1 = Math.floor((o.x + r) / CELL), az0 = Math.floor((o.z - r) / CELL), az1 = Math.floor((o.z + r) / CELL);
    for (let cx = ax0; cx <= ax1; cx++) for (let cz = az0; cz <= az1; cz++) {
      const l = cells.get(cx * 4096 + cz); if (!l) continue;
      for (const c of l) {
        if (y > c.h || y + 1.5 < c.y0) continue;
        if (c.rot) { const q = c.rot, rx = o.x - q.cx, rz = o.z - q.cz, lx = rx * q.c - rz * q.s, lz = rx * q.s + rz * q.c, qx = G.clamp(lx, -q.hw, q.hw), qz = G.clamp(lz, -q.hd, q.hd); let nx = lx - qx, nz = lz - qz; const e2 = nx * nx + nz * nz; if (e2 >= r * r) continue; let k;
          if (e2 < 1e-8) { const a = q.hw - Math.abs(lx), b = q.hd - Math.abs(lz); if (a < b) { nx = Math.sign(lx) || 1; nz = 0; k = a + r; } else { nx = 0; nz = Math.sign(lz) || 1; k = b + r; } } else { const e = Math.sqrt(e2); nx /= e; nz /= e; k = r - e; }
          const wx = nx * q.c + nz * q.s, wz = -nx * q.s + nz * q.c; o.x += wx * k; o.z += wz * k; hit = { x: wx, z: wz }; continue; }
        const px = G.clamp(o.x, c.x0, c.x1), pz = G.clamp(o.z, c.z0, c.z1);
        let dx = o.x - px, dz = o.z - pz; const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 < 1e-8) {
          const l1 = o.x - c.x0, r1 = c.x1 - o.x, t1 = o.z - c.z0, b1 = c.z1 - o.z, m = Math.min(l1, r1, t1, b1);
          if (m === l1) { o.x = c.x0 - r; hit = { x: -1, z: 0 }; } else if (m === r1) { o.x = c.x1 + r; hit = { x: 1, z: 0 }; }
          else if (m === t1) { o.z = c.z0 - r; hit = { x: 0, z: -1 }; } else { o.z = c.z1 + r; hit = { x: 0, z: 1 }; }
        } else { const d = Math.sqrt(d2), k = (r - d) / d; o.x += dx * k; o.z += dz * k; hit = { x: dx / d, z: dz / d }; }
      }
    }
    return hit;
  };
  // people: walls push at most a hand's width per frame. If the body ended up inside something, it stays where it was
  // and eases out through the nearest free side instead of being thrown across it.
  G.empurra = (o, r, y, ox, oz) => {
    // a slow phone moves the body half a metre in one frame: walk it there in short steps, so a thin wall cannot be skipped
    const mx = o.x - ox, mz = o.z - oz, ml = Math.hypot(mx, mz); let hs = null; if (ml > 0.22 && ml < 3) { const n = Math.ceil(ml / 0.2); o.x = ox; o.z = oz; for (let i = 0; i < n; i++) { o.x += mx / n; o.z += mz / n; if (i < n - 1) hs = G.pushOut(o, r, y) || hs; } }
    const x = o.x, z = o.z, h = G.pushOut(o, r, y) || hs, d = Math.hypot(o.x - x, o.z - z); if (d < 0.42) { o.preso = 0; return h; }
    const q = { x: ox, z: oz }; G.pushOut(q, r * 0.9, y); const e = Math.hypot(q.x - ox, q.z - oz);
    if (e < 0.12) { o.x = q.x; o.z = q.z; o.preso = 0; return h; }
    o.preso = (o.preso || 0) + 1; let bx = 0, bz = 0, bd = 1e9; for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, s = Math.sin(a), c = Math.cos(a); for (let m = 0.3; m < bd && m < 4; m += 0.3) { const t = { x: ox + s * m, z: oz + c * m }; if (!G.pushOut(t, r * 0.8, y)) { bd = m; bx = s; bz = c; break; } } }
    const st = Math.min(0.09, bd); o.x = ox + bx * st; o.z = oz + bz * st; return h;
  };
  // segment a->b against camera-blocking boxes; returns fraction t in [0,1]
  G.rayCols = (ax, ay, az, bx, by, bz) => {
    let best = 1; const seen = ++stamp;
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    // walk the cells the segment crosses, near to far
    let cx = Math.floor(ax / CELL), cz = Math.floor(az / CELL); const ex = Math.floor(bx / CELL), ez = Math.floor(bz / CELL), sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, ix = dx ? CELL / Math.abs(dx) : 1e9, iz = dz ? CELL / Math.abs(dz) : 1e9;
    let tx = dx ? ((sx > 0 ? (cx + 1) * CELL - ax : ax - cx * CELL) / Math.abs(dx)) : 1e9, tz = dz ? ((sz > 0 ? (cz + 1) * CELL - az : az - cz * CELL) / Math.abs(dz)) : 1e9;
    for (let n = Math.abs(ex - cx) + Math.abs(ez - cz), t0 = 0; n >= 0 && t0 <= best; n--) {
      const l = cells.get(cx * 4096 + cz); if (tx < tz) { t0 = tx; tx += ix; cx += sx; } else { t0 = tz; tz += iz; cz += sz; } if (!l) continue;
      for (const c of l) {
        if (!c.cam || c.st === seen) continue; c.st = seen;
        let tmin = 0, tmax = 1, ok = true; const q = c.rot, S = q ? [[(ax - q.cx) * q.c - (az - q.cz) * q.s, dx * q.c - dz * q.s, -q.hw, q.hw], [ay, dy, c.y0, c.h], [(ax - q.cx) * q.s + (az - q.cz) * q.c, dx * q.s + dz * q.c, -q.hd, q.hd]] : [[ax, dx, c.x0, c.x1], [ay, dy, c.y0, c.h], [az, dz, c.z0, c.z1]];
        for (const [o, d, lo, hi] of S) {
          if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { ok = false; break; } continue; }
          let t1 = (lo - o) / d, t2 = (hi - o) / d; if (t1 > t2) [t1, t2] = [t2, t1];
          tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) { ok = false; break; }
        }
        if (ok && tmin < best) best = tmin;
      }
    }
    return best;
  };

  // ---------------------------------------------------------------- lights
  const hemi = (G.hemi = new T.HemisphereLight(0xbfd8ff, 0x8a7a5a, 0.7));
  scene.add(hemi);
  const sun = (G.sun = new T.DirectionalLight(0xffffff, 2));
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = -90; sc.right = 90; sc.top = 90; sc.bottom = -90; sc.near = 1; sc.far = 900;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.6;
  scene.add(sun, sun.target);
  { // shadow pass draws only the first userData.ns instances of a set (the ones that can throw a shadow into view)
    const sm = renderer.shadowMap, r0 = sm.render, SS = (G.shadowSets = new Set());
    sm.render = function (l, s, c) { if (!sm.enabled || (!sm.autoUpdate && !sm.needsUpdate)) return r0.call(sm, l, s, c); for (const m of SS) { m._cnt = m.count; m.count = m.userData.ns; } try { r0.call(sm, l, s, c); } finally { for (const m of SS) m.count = m._cnt; } }; }
  G.sunDir = new T.Vector3(1, 0.3, 0).normalize(); // direction TO the sun (sky)
  G.lightDir = G.sunDir.clone();                   // direction TO the main light (sun or moon)

  // ---------------------------------------------------------------- sky
  const sky = (G.sky = new T.Sky());
  sky.scale.setScalar(5000);
  scene.add(sky);
  const pmrem = new T.PMREMGenerator(renderer);
  let envRT = null;
  const envScene = new T.Scene();
  G.updateEnv = () => {
    const p = sky.position.clone(); sky.position.set(0, 0, 0);
    envScene.add(sky);
    const rt = pmrem.fromScene(envScene, 0.02);
    scene.add(sky); sky.position.copy(p);
    if (envRT) envRT.dispose();
    envRT = rt; scene.environment = rt.texture;
  };

  // ---------------------------------------------------------------- water
  function waterNormals() {
    const N = 512, c = G.cv(N, N), g = c.getContext('2d'), img = g.createImageData(N, N), H = new Float32Array(N * N);
    const waves = [];
    for (let i = 0; i < 40; i++) { let kx = ((G.R() * 2 - 1) * 14) | 0, ky = ((G.R() * 2 - 1) * 14) | 0; if (!kx && !ky) kx = 1; const k = Math.hypot(kx, ky); waves.push([kx, ky, 1 / Math.pow(k, 1.2), G.R() * 6.28]); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let h = 0; for (const [kx, ky, a, p] of waves) h += a * Math.sin(((kx * x + ky * y) / N) * 6.2831853 + p); H[y * N + x] = h; }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = H[y * N + ((x + 1) % N)] - H[y * N + ((x - 1 + N) % N)], dy = H[((y + 1) % N) * N + x] - H[((y - 1 + N) % N) * N + x];
      let nx = -dx * 3, ny = -dy * 3, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const i = (y * N + x) * 4; img.data[i] = (nx * 0.5 + 0.5) * 255; img.data[i + 1] = (ny * 0.5 + 0.5) * 255; img.data[i + 2] = (nz * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = G.maxAniso; return t;
  }
  const water = (G.water = new T.Water(new T.PlaneGeometry(14000, 14000), {
    textureWidth: 1024, textureHeight: 1024, waterNormals: waterNormals(),
    sunDirection: G.sunDir.clone(), sunColor: 0xffffff, waterColor: 0x0a4a5c, distortionScale: 2.4, fog: true, alpha: 1,
  }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(1500, G.WL, 0);
  water.material.uniforms.size.value = 1.4;
  scene.add(water);
  G.reflectEvery = 1; G.noReflect = G.noReflect || []; let wf = 0;
  const wOrig = water.onBeforeRender;
  water.onBeforeRender = function (r, s, c) {
    if (wf++ % Math.max(G.reflectEvery, G.reflectFar || 1) !== 0) return;
    const a = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; // don't re-render shadows for the mirror
    const hid = G.noReflect || [], was = hid.map((o) => o.visible); for (const o of hid) o.visible = false; // small/near things skip the mirror pass
    wOrig.call(this, r, s, c); r.shadowMap.autoUpdate = a;
    hid.forEach((o, i) => (o.visible = was[i]));
  };

  // ---------------------------------------------------------------- ground mesh
  G.buildGround = () => {
    const geo = new T.PlaneGeometry(7000, 7000, 300, 300); geo.rotateX(-Math.PI / 2);
    // concentrate vertices where the game happens: 75% of the rows/columns inside ±1150 m (~11 m spacing)
    const warp = (c) => { const u = c / 3500, a = Math.abs(u), sg = Math.sign(u); return a < 0.78 ? sg * (a / 0.78) * 1750 : sg * (1750 + ((a - 0.78) / 0.22) * 1750); };
    { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, warp(p.getX(i)), 0, warp(p.getZ(i))); }
    const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new T.Color(), c2 = new T.Color();
    const sandDry = new T.Color('#ead7a4'), sandWet = new T.Color('#b39a6c'), seaBed = new T.Color('#2f6b6e'), deep = new T.Color('#173c4a');
    const grass = new T.Color('#587a34'), grass2 = new T.Color('#7a8f3e'), rock = new T.Color('#7b7064'), city = new T.Color('#5d5d5a');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), h = G.terrain(x, z), cx = G.coastX(z); pos.setY(i, h);
      const n = G.fbm(x * 0.02, z * 0.02);
      if (h < G.WL - 0.02) { c.copy(sandWet).lerp(seaBed, G.smooth(0, 3, G.WL - h)).lerp(deep, G.smooth(3, 14, G.WL - h)); }
      else if (x > G.PROM.x1 - 2 && x < cx + 20 && h < 3) { c.copy(sandDry).lerp(sandWet, G.smooth(cx - 25, cx - 2, x)); c.multiplyScalar(0.94 + n * 0.12); }
      else if (h > 1.5 || Math.hypot(x - G.LIGHTHOUSE.x, z - G.LIGHTHOUSE.z) < 110) { c.copy(grass).lerp(grass2, n); c2.copy(rock); c.lerp(c2, G.smooth(0.55, 0.75, G.fbm(x * 0.01 + 4, z * 0.01)) * 0.8 + G.smooth(90, 170, h) * 0.6); }
      else c.copy(city).multiplyScalar(0.9 + n * 0.2);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new T.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const m = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
    m.receiveShadow = true; scene.add(m); G.groundMesh = m;
  };

  // ---------------------------------------------------------------- time of day
  // Presets are applied by visuals.js (G.applyTime). Default implementation here so the game works without it.
  G.PRESETS = [
    { n: 'Dia', elev: 55, az: 140, turb: 2.5, ray: 1.2, mie: 0.005, g: 0.8, exp: 0.55, lc: '#fff4e0', li: 2.6, hs: '#bcd8ff', hg: '#8a7a5a', hi: 0.75, fog: '#b9cfe0', water: '#0a4a5c', night: 0 },
    { n: 'Pôr do sol', elev: 6, az: 92, turb: 6, ray: 2.6, mie: 0.008, g: 0.93, exp: 0.5, lc: '#ffa860', li: 2.2, hs: '#f2b48c', hg: '#6a5040', hi: 0.55, fog: '#e5ad86', water: '#0b3d4e', night: 0.15 },
    { n: 'Noite', elev: -5, az: 92, turb: 10, ray: 0.5, mie: 0.002, g: 0.7, exp: 0.5, lc: '#9fb4ff', li: 0.35, hs: '#304266', hg: '#151520', hi: 0.35, fog: '#0f1828', water: '#06202c', night: 1, moon: { elev: 40, az: 230 } },
  ];
  G.timeIdx = 1;
  G.applyTime = (k) => {
    G.timeIdx = k; const p = G.PRESETS[k], su = sky.material.uniforms;
    su.turbidity.value = p.turb; su.rayleigh.value = p.ray; su.mieCoefficient.value = p.mie; su.mieDirectionalG.value = p.g;
    G.sunDir.setFromSphericalCoords(1, T.MathUtils.degToRad(90 - p.elev), T.MathUtils.degToRad(p.az));
    su.sunPosition.value.copy(G.sunDir);
    if (p.moon) G.lightDir.setFromSphericalCoords(1, T.MathUtils.degToRad(90 - p.moon.elev), T.MathUtils.degToRad(p.moon.az));
    else G.lightDir.copy(G.sunDir);
    if (G.lightDir.y < 0.12) { G.lightDir.y = 0.12; G.lightDir.normalize(); }
    sun.color.set(p.lc); sun.intensity = p.li;
    hemi.color.set(p.hs); hemi.groundColor.set(p.hg); hemi.intensity = p.hi;
    scene.fog.color.set(p.fog);
    renderer.toneMappingExposure = p.exp;
    G.U.night.value = p.night;
    const wu = water.material.uniforms;
    wu.sunDirection.value.copy(p.moon ? G.lightDir : G.sunDir);
    wu.sunColor.value.set(p.moon ? '#7f93c9' : p.lc);
    wu.waterColor.value.set(p.water);
    G.updateEnv();
    for (const m of G.mods) m.onTime && m.onTime(p);
  };

  // ---------------------------------------------------------------- per-frame core update
  G.player = { x: 416, y: 0, z: 40 }; // updated by people.js (focus point for shadows/LOD)
  G.focus = new T.Vector3(416, 0, 40);
  const sol = new T.Vector3(0, 1, 0);
  G.coreUpdate = (dt, t) => {
    G.U.time.value = t;
    water.material.uniforms.time.value = t * 0.6;
    sky.position.copy(camera.position);
    // shadow camera follows the focus, snapped to texels to avoid shimmering
    const f = G.focus, ext = sc.right - sc.left, tex = ext / sun.shadow.mapSize.x, L = sol;
    // The sun moves a hair every frame. Turning the shadow grid with it (and measuring it from the centre of the world, a kilometre away) made it
    // land on other texels each time: every shadow edge trembled, even standing still. The direction goes in quarter-degree steps and the grid is measured from a point nearby.
    if (L.dot(G.lightDir) < 0.9999905) L.copy(G.lightDir); const X0 = Math.round(f.x / 128) * 128, Y0 = Math.round(f.y / 32) * 32, Z0 = Math.round(f.z / 128) * 128;
    // light-space axes (same as the shadow camera's): right = up × L, top = L × right
    let rx = L.z, rz = -L.x; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl; const ux = L.y * rz, uy = L.z * rx - L.x * rz, uz = -L.y * rx;
    const qx = f.x - X0, qy = f.y - Y0, qz = f.z - Z0, a = qx * rx + qz * rz, b = qx * ux + qy * uy + qz * uz, da = Math.round(a / tex) * tex - a, db = Math.round(b / tex) * tex - b;
    const fx = f.x + rx * da + ux * db, fy = f.y + uy * db, fz = f.z + rz * da + uz * db;
    sun.target.position.set(fx, fy, fz);
    sun.position.set(fx + L.x * 400, fy + L.y * 400, fz + L.z * 400);
  };

  // ---------------------------------------------------------------- GLB loader
  const gltfLoader = new T.GLTFLoader();
  const glbCache = {};
  G.loadGLB = (url) => glbCache[url] || (glbCache[url] = new Promise((res, rej) => {
    // GLB files are shipped as base64 inside "<name>.glb.js" (the host only serves web file types)
    const parse = () => { const d = window.GLB_DATA[url]; const bin = atob(d), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); delete window.GLB_DATA[url]; gltfLoader.parse(u.buffer, '', res, rej); };
    window.GLB_DATA = window.GLB_DATA || {};
    if (window.GLB_DATA[url]) return parse();
    const sc = document.createElement('script'); sc.src = url + '.js'; sc.onload = parse; sc.onerror = () => rej(new Error('model ' + url)); document.head.appendChild(sc);
  }));

  // ---------------------------------------------------------------- resize
  G.resize = () => {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  addEventListener('resize', G.resize);
  G.resize();

  // ---------------------------------------------------------------- hooks other modules may fill
  G.sfx = { play() {}, engine() {} };          // game.js
  G.toast = () => {};                           // game.js
  G.addMoney = () => {};                        // game.js
  G.vehicles = [];                              // vehicles.js fills
  G.peds = [];                                  // people.js fills
})();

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
  G.coreUpdate = (dt, t) => {
    G.U.time.value = t;
    water.material.uniforms.time.value = t * 0.6;
    sky.position.copy(camera.position);
    // shadow camera follows the focus, snapped to texels to avoid shimmering
    const f = G.focus, ext = sc.right - sc.left, tex = ext / sun.shadow.mapSize.x, L = G.lightDir;
    // light-space axes (same as the shadow camera's): right = up × L, top = L × right
    let rx = L.z, rz = -L.x; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl; const ux = L.y * rz, uy = L.z * rx - L.x * rz, uz = -L.y * rx;
    const a = f.x * rx + f.z * rz, b = f.x * ux + f.y * uy + f.z * uz, da = Math.round(a / tex) * tex - a, db = Math.round(b / tex) * tex - b;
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

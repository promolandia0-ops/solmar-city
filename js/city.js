// ============================================================================
// SOLMAR CITY — city.js  (owner: lead)
// Roads, crosswalks, sidewalks, buildings (procedural window shader with
// reflective glass + lit windows at night), rooftop details, neon signs,
// street lamps with light pools, traffic lights, parks, a football pitch.
// ============================================================================
(function () {
  const G = window.G, T = G.T;
  const { S, RW, NX, NZ, X0, Z0, XMAX, ZMAX } = G;
  const R = G.R;

  function asphalt(g, w, h, base = 58) {
    const img = g.getImageData(0, 0, w, h), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 26 + (G.noise((i / 4) % w * 0.05, ((i / 4) / w) * 0.05) - 0.5) * 18; d[i] = d[i + 1] = base + n; d[i + 2] = base + 3 + n; d[i + 3] = 255; }
    g.putImageData(img, 0, 0);
  }
  function roadTexture() {
    const W = 256, H = 1024, c = G.cv(W, H), g = c.getContext('2d');
    asphalt(g, W, H);
    // tyre wear darkening in lanes
    g.fillStyle = 'rgba(20,20,22,.18)'; for (const x of [44, 84, 172, 212]) g.fillRect(x - 10, 0, 20, H);
    g.fillStyle = '#e9e6dc'; g.fillRect(10, 0, 6, H); g.fillRect(W - 16, 0, 6, H);
    g.fillStyle = '#f2c230'; g.fillRect(W / 2 - 7, 0, 4, H); g.fillRect(W / 2 + 3, 0, 4, H); // double yellow
    // cracks/patches
    for (let i = 0; i < 18; i++) { g.fillStyle = `rgba(30,30,32,${0.15 + Math.random() * 0.2})`; g.fillRect(Math.random() * W, Math.random() * H, 10 + Math.random() * 40, 6 + Math.random() * 60); }
    return c;
  }
  function crossTexture() {
    const W = 256, c = G.cv(W, W), g = c.getContext('2d');
    asphalt(g, W, W, 55);
    g.fillStyle = '#ecebe4';
    const band = 44, m = 26; // zebra bands near each edge (16 m = 256 px)
    for (let x = m; x < W - m; x += 22) { g.fillRect(x, 4, 12, band); g.fillRect(x, W - 4 - band, 12, band); }
    for (let y = m; y < W - m; y += 22) { g.fillRect(4, y, band, 12); g.fillRect(W - 4 - band, y, band, 12); }
    return c;
  }
  function concreteTexture() {
    const W = 512, c = G.cv(W, W), g = c.getContext('2d'), img = g.createImageData(W, W), d = img.data;
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, n = (Math.random() - 0.5) * 16 + (G.fbm(x * 0.03, y * 0.03) - 0.5) * 30;
      const seam = (x % 64 < 2 || y % 64 < 2) ? -38 : 0;
      d[i] = 186 + n + seam; d[i + 1] = 181 + n + seam; d[i + 2] = 172 + n + seam; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0); return c;
  }
  function grassTexture() {
    const W = 512, c = G.cv(W, W), g = c.getContext('2d'), img = g.createImageData(W, W), d = img.data;
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, n = (Math.random() - 0.5) * 30, f = G.fbm(x * 0.02, y * 0.02);
      d[i] = 70 + f * 40 + n * 0.6; d[i + 1] = 112 + f * 35 + n; d[i + 2] = 44 + n * 0.4; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0); return c;
  }

  // ---------------------------------------------------------------- building material
  function buildingMaterial() {
    const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.02, envMapIntensity: 1.0 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uNight = G.U.night;
      sh.vertexShader = 'attribute float aStyle;attribute float aSeed;varying vec3 vWP;varying vec3 vWN;varying float vStyle;varying float vSeed;\n' +
        sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wpB = modelMatrix * instanceMatrix * vec4(transformed,1.0); vWP = wpB.xyz;
        vWN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal); vStyle = aStyle; vSeed = aSeed;`);
      sh.fragmentShader = 'uniform float uNight;varying vec3 vWP;varying vec3 vWN;varying float vStyle;varying float vSeed;\nfloat hh(vec2 p){p=floor(p*64.0+0.5)/64.0;return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}\n' +
        sh.fragmentShader
          .replace('#include <color_fragment>', `#include <color_fragment>
          float gm = 0.0, lit = 0.0, hs = 0.0, shop = 0.0;
          vec3 an = abs(vWN);
          if (an.y < 0.5) {
            float hor = an.x > 0.5 ? vWP.z : vWP.x;
            float fh = vStyle > 1.5 ? 3.2 : 3.6;
            float cw = vStyle < 0.5 ? 2.8 : (vStyle < 1.5 ? 1.5 : 4.0);
            vec2 cell = vec2(hor / cw, (vWP.y - 0.2) / fh);
            vec2 f = fract(cell), id = floor(cell);
            float wx, wy, ox, oy;
            if (vStyle < 0.5) {      // punched windows with white frames, mullion + transom
              ox = smoothstep(.13,.15,f.x) * (1. - smoothstep(.85,.87,f.x)); oy = smoothstep(.22,.24,f.y) * (1. - smoothstep(.88,.9,f.y));
              wx = smoothstep(.17,.19,f.x) * (1. - smoothstep(.81,.83,f.x)); wy = smoothstep(.26,.28,f.y) * (1. - smoothstep(.84,.86,f.y));
              wx *= 1. - (smoothstep(.485,.495,f.x) * (1. - smoothstep(.505,.515,f.x)));
              wy *= 1. - (smoothstep(.69,.70,f.y) * (1. - smoothstep(.71,.72,f.y)));
            } else if (vStyle < 1.5) { // curtain wall
              ox = 1.0; oy = 1.0; wx = smoothstep(.035,.06,f.x); wy = smoothstep(.04,.08,f.y) * (1. - smoothstep(.95,.97,f.y));
            } else {                 // beach hotel: balcony slabs + ribbon glass + railings
              ox = 1.0; oy = smoothstep(.30,.32,f.y) * (1. - smoothstep(.93,.95,f.y));
              wx = 1. - smoothstep(.0,.02,abs(fract(hor / 3.2) - .5) - .47); wy = smoothstep(.36,.38,f.y) * (1. - smoothstep(.9,.92,f.y));
              float rail = smoothstep(.30,.31,f.y) * (1. - smoothstep(.46,.47,f.y)) * step(.5, fract(hor * 2.0));
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.85,.87,.88), rail * .35);
            }
            float frame = clamp(ox * oy - wx * wy, 0., 1.);
            gm = wx * wy;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.9,.9,.88), frame * .85);
            if (vWP.y < 4.6) { // street-level shop fronts
              vec2 sc = vec2(hor / 6.0, 0.0); float sf = fract(sc.x);
              shop = smoothstep(.05,.08,sf) * (1. - smoothstep(.92,.95,sf)) * smoothstep(.55,.7,vWP.y) * (1. - smoothstep(3.5,3.7,vWP.y));
              gm = shop; id = vec2(floor(sc.x), -1.0);
              diffuseColor.rgb *= 0.82; // darker base band
            }
            float fw = max(fwidth(cell.x), fwidth(cell.y));
            float aa = clamp(1.0 - (fw - 0.25) * 2.5, 0.0, 1.0);
            gm = mix(vStyle > 0.5 && vStyle < 1.5 ? 0.86 : 0.45, gm, aa);
            hs = hh(id + vec2(vSeed * 17.0, an.x * 31.0));
            lit = mix(0.55, step(0.45, hs), aa) + shop;
            hs = mix(0.5, hs, aa); // far away: average window, no per-window sparkle
            vec3 glass = vStyle > 0.5 && vStyle < 1.5 ? mix(vec3(.05,.11,.14), vec3(.06,.12,.15), hs) : mix(vec3(.035,.045,.055), vec3(.09,.10,.11), hs);
            // curtains / blinds variation in punched windows
            glass = mix(glass, vec3(.32,.28,.22), step(.88, hs) * (1.0 - shop) * step(vStyle, 0.5) * .5);
            if (shop > 0.5) { // window displays: shelves with goods in front of a light back wall
              vec2 sc = vec2(hor / 0.34, vWP.y / 0.52), sf = fract(sc); float sw = clamp(1.3 - max(fwidth(sc.x), fwidth(sc.y)) * 2.0, 0.0, 1.0), sh2 = hh(floor(sc) + vSeed * 31.0), sg = hh(vec2(floor(hor / 6.0), vSeed * 53.0));
              vec3 wall = mix(vec3(.62,.58,.5), vec3(.5,.56,.6), sg), good = mix(vec3(.62,.2,.14), mix(vec3(.16,.34,.55), vec3(.7,.56,.2), step(.6, sh2)), step(.33, sh2));
              float it = step(.14, sf.x) * step(sf.x, .86) * step(.12, sf.y) * step(sf.y, .5 + .35 * sh2) * step(vWP.y, 2.3) * step(.2, sh2);
              vec3 inn = mix(wall, good, it * .85); inn *= 1.0 - .55 * (1.0 - step(.07, sf.y)) * step(vWP.y, 2.4); glass = mix(wall * .8, inn, sw) * .62;
            }
            diffuseColor.rgb = mix(diffuseColor.rgb, glass, gm);
            diffuseColor.rgb *= 1.0 - 0.12 * (1.0 - gm) * smoothstep(.9,.96,f.y) * aa; // floor slabs
            diffuseColor.rgb *= mix(0.7, 1.0, smoothstep(0.0, 7.0, vWP.y)); // ground grime
            diffuseColor.rgb *= 0.93 + 0.07 * hh(floor(vWP.xz * 0.5) + floor(vWP.y * 0.5)); // weathering
            if (vStyle < 0.5 && vSeed < 0.22) { // exposed brick
              vec2 bc = vec2(hor / 0.24, vWP.y / 0.075); bc.x += step(1.0, mod(floor(bc.y), 2.0)) * 0.5;
              vec2 bf = fract(bc); float mortar = 1.0 - smoothstep(.04,.1,bf.y) * (1.0 - smoothstep(.9,.96,bf.y)) * smoothstep(.02,.05,bf.x) * (1.0 - smoothstep(.95,.98,bf.x));
              float bfw = clamp(1.0 - max(fwidth(bc.x), fwidth(bc.y)) * 1.5, 0.0, 1.0);
              vec3 brick = mix(vec3(.55,.24,.16), vec3(.68,.33,.22), hh(floor(bc))) ;
              vec3 brickAvg = vec3(.58,.3,.21);
              diffuseColor.rgb = mix(diffuseColor.rgb, mix(brickAvg, mix(brick, vec3(.72,.68,.62), mortar), bfw), 1.0 - gm);
            } else if (vStyle < 0.5 && vSeed > 0.8) { // precast concrete panels
              vec2 pc = vec2(hor / 3.6, vWP.y / 3.6); vec2 pf = fract(pc);
              float joint = (1.0 - smoothstep(.0,.015,pf.x) * (1.0 - smoothstep(.985,1.,pf.x)) * smoothstep(.0,.015,pf.y) * (1.0 - smoothstep(.985,1.,pf.y))) * clamp(1.0 - fwidth(pc.x) * 6.0, 0.0, 1.0);
              diffuseColor.rgb = mix(diffuseColor.rgb * (0.9 + 0.1 * hh(floor(pc))), diffuseColor.rgb * 0.6, joint * (1.0 - gm));
            }
          } else {
            diffuseColor.rgb = vec3(.33,.32,.31) * (0.85 + 0.25 * hh(floor(vWP.xz / 2.5)));
          }`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          float cwall = step(0.5, vStyle) * step(vStyle, 1.5);
          roughnessFactor = mix(roughnessFactor, mix(0.04 + hs * 0.12, 0.02 + hs * 0.025, cwall), gm);`)
          .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
          metalnessFactor = mix(metalnessFactor, mix(0.72 + hs * 0.18, 0.88, cwall), gm * (1.0 - shop * 0.6));`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          vec3 wc = mix(vec3(1.0,.72,.42), vec3(.75,.88,1.0), step(.82, hs));
          totalEmissiveRadiance += gm * lit * uNight * mix(wc, vec3(1.0,.8,.55), shop) * (1.1 - shop * 0.45) * (0.7 + 0.6 * hs);`);
    };
    m.customProgramCacheKey = () => 'bld1';
    return m;
  }

  // ---------------------------------------------------------------- build
  G.register({
    name: 'city', label: 'Levantando os prédios…',
    async init(progress) {
      const scene = G.scene;
      const roadC = roadTexture();
      const roadMat = new T.MeshStandardMaterial({ map: G.tex(roadC, 1, (ZMAX - Z0 + RW) / 64), roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
      const roadMatH = roadMat.clone(); roadMatH.map = G.tex(roadC, 1, (XMAX - X0 + RW) / 64);
      const crossMat = new T.MeshStandardMaterial({ map: G.tex(crossTexture()), roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });

      // roads (merged per direction)
      const lenV = ZMAX - Z0 + RW, lenH = XMAX - X0 + RW;
      const vg = [], hg = [], ig = [];
      for (let i = 0; i < NX; i++) { const g = new T.PlaneGeometry(RW, lenV); g.rotateX(-Math.PI / 2); g.translate(X0 + i * S, 0.02, (Z0 + ZMAX) / 2); vg.push(g); }
      for (let j = 0; j < NZ; j++) { const g = new T.PlaneGeometry(RW, lenH); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI / 2); g.translate((X0 + XMAX) / 2, 0.021, Z0 + j * S); hg.push(g); }
      for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) { const g = new T.PlaneGeometry(RW, RW); g.rotateX(-Math.PI / 2); g.translate(X0 + i * S, 0.03, Z0 + j * S); ig.push(g); }
      for (const [geos, mat] of [[vg, roadMat], [hg, roadMatH], [ig, crossMat]]) { const m = new T.Mesh(G.merge(geos), mat); m.receiveShadow = true; scene.add(m); }
      progress(0.15, 'Asfaltando as ruas…');

      // sidewalks + parks
      const blocks = [];
      for (let i = 0; i < NX - 1; i++) for (let j = 0; j < NZ - 1; j++) blocks.push([i, j]);
      const parkSet = (G.parkSet = new Set());
      const forcedParks = ['3,7', '4,7', '7,3', '1,11', '8,10', '5,2', '9,12'];
      for (const k of forcedParks) parkSet.add(k);
      for (const [i, j] of blocks) if (R() < 0.05) parkSet.add(i + ',' + j);
      G.pitch = '4,7'; // football pitch block
      const swMat = new T.MeshStandardMaterial({ map: G.tex(concreteTexture(), 84 / 8, 84 / 8), roughness: 0.92 });
      const sw = new T.InstancedMesh(new T.BoxGeometry(84, G.CURB, 84), swMat, blocks.length);
      const M = new T.Matrix4();
      blocks.forEach(([i, j], n) => { const [x, z] = G.blockCenter(i, j); M.makeTranslation(x, G.CURB / 2, z); sw.setMatrixAt(n, M); });
      sw.receiveShadow = true; scene.add(sw);
      const grassMat = new T.MeshStandardMaterial({ map: G.tex(grassTexture(), 8, 8), roughness: 1 });
      const parks = [...parkSet].map((k) => k.split(',').map(Number));
      const gm = new T.InstancedMesh(new T.BoxGeometry(72, 0.1, 72), grassMat, parks.length);
      parks.forEach(([i, j], n) => { const [x, z] = G.blockCenter(i, j); M.makeTranslation(x, G.CURB + 0.05, z); gm.setMatrixAt(n, M); });
      gm.receiveShadow = true; scene.add(gm);
      progress(0.25, 'Levantando os prédios…');

      // ------------------------------------------------ buildings
      const B = [];
      const pal = ['#f4d9b0', '#e8c3a6', '#cfe3e0', '#f1e1b5', '#d7c2d8', '#b9d4c4', '#f3c9b8', '#c3d3e6', '#ece6d8', '#d9ccb4', '#c8d1d5', '#f2e8d2', '#b7c3c8', '#e9d3c4', '#a7b6bd', '#dde4e6', '#f3dcc0', '#c9bba7', '#e7e2da', '#d4c6b0', '#f0d6d0', '#cfe0dc', '#ece0a8', '#9aa7ad'];
      const palLow = ['#f2c6a0', '#e8a87c', '#f6e3a1', '#a9d3c7', '#f2b5b5', '#c9e4a5', '#f5f0e6', '#9cc5e0', '#f4d58d', '#e6b7d8'];
      const add = (x, z, w, d, h, col, style, seed) => B.push({ x, z, w, d, h, col, style, seed });
      const antennas = [], tanks = [], acs = [], signs = [];
      for (const [i, j] of blocks) {
        if (parkSet.has(i + ',' + j)) continue;
        const [bx, bz] = G.blockCenter(i, j);
        const dx = bx + 150, dz = bz - 50, tall = Math.exp(-(dx * dx + dz * dz) / (2 * 240 * 240));
        const beach = i === NX - 2, outer = tall < 0.12 && !beach;
        const r = R();
        let lots;
        if ((tall > 0.5 && r < 0.45) || (beach && r < 0.5)) lots = [[0, 0, 72, 72]];
        else if (r < 0.6) lots = R() < 0.5 ? [[-18, 0, 36, 72], [18, 0, 36, 72]] : [[0, -18, 72, 36], [0, 18, 72, 36]];
        else lots = [[-18, -18, 36, 36], [18, -18, 36, 36], [-18, 18, 36, 36], [18, 18, 36, 36]];
        for (const [lx, lz, lw, ld] of lots) {
          const seed = R();
          let w = lw - 3 - R() * 5, d = ld - 3 - R() * 5;
          const cx = bx + lx, cz = bz + lz;
          let h = 10 + R() * 14 + tall * (30 + R() * 175);
          let col = G.pick(pal), style = R() < 0.25 + tall * 0.5 ? 1 : 0;
          if (beach) { h = 30 + R() * 70; style = 2; col = G.pick(['#f4efe6', '#eadfcb', '#e2ecee', '#f6e6d6']); }
          if (outer && R() < 0.65) { h = 6 + R() * 10; col = G.pick(palLow); style = 0; w = lw - 6; d = ld - 6; }
          let colW = w, colD = d;
          if (h > 75 && lw >= 36) {
            add(cx, cz, lw - 3, ld - 3, 9 + R() * 4, G.pick(pal), 0, seed); colW = lw - 3; colD = ld - 3;
            const tw = w * (0.62 + R() * 0.15), td = d * (0.62 + R() * 0.15);
            add(cx, cz, tw, td, h * 0.72, col, style, seed);
            add(cx, cz, tw * 0.82, td * 0.82, h * 0.9, col, style, seed);
            add(cx, cz, tw * 0.6, td * 0.6, h, col, style, seed);
            if (h > 110) antennas.push([cx, h, cz, 6 + R() * 14]);
          } else add(cx, cz, w, d, h, col, style, seed);
          G.addCol(cx - colW / 2, cx + colW / 2, cz - colD / 2, cz + colD / 2, h, true, -5);
          // roof clutter
          if (h < 40 && R() < 0.75) tanks.push([cx + (R() - 0.5) * w * 0.5, h, cz + (R() - 0.5) * d * 0.5]);
          const nAc = h > 75 ? 0 : (R() * 4) | 0;
          for (let a = 0; a < nAc; a++) acs.push([cx + (R() - 0.5) * w * 0.7, h, cz + (R() - 0.5) * d * 0.7, R() * Math.PI]);
          // neon sign on the street-facing side
          if (R() < 0.42) {
            const side = (R() * 4) | 0; const nx = side === 0 ? 1 : side === 1 ? -1 : 0, nz = side === 2 ? 1 : side === 3 ? -1 : 0;
            const fx = cx + nx * (colW / 2 + 0.15), fz = cz + nz * (colD / 2 + 0.15);
            signs.push([fx, 5.4 + R() * 1.5, fz, Math.atan2(nx, nz)]);
          }
        }
      }
      // landmark tower downtown
      { const [bx, bz] = G.blockCenter(5, 7); const k = B.findIndex((b) => Math.abs(b.x - bx) < 40 && Math.abs(b.z - bz) < 40); if (k < 0) { add(bx, bz, 66, 66, 12, '#d9d4cc', 0, 0.3); add(bx, bz, 40, 40, 200, '#9fb6c2', 1, 0.7); add(bx, bz, 30, 30, 250, '#9fb6c2', 1, 0.7); add(bx, bz, 18, 18, 285, '#9fb6c2', 1, 0.7); antennas.push([bx, 285, bz, 40]); G.addCol(bx - 33, bx + 33, bz - 33, bz + 33, 285); } }

      const bGeo = new T.BoxGeometry(1, 1, 1); bGeo.translate(0, 0.5, 0);
      const st = new Float32Array(B.length), sd = new Float32Array(B.length);
      B.forEach((b, n) => { st[n] = b.style; sd[n] = b.seed; });
      bGeo.setAttribute('aStyle', new T.InstancedBufferAttribute(st, 1));
      bGeo.setAttribute('aSeed', new T.InstancedBufferAttribute(sd, 1));
      const bm = new T.InstancedMesh(bGeo, buildingMaterial(), B.length);
      const c = new T.Color(), q = new T.Quaternion(), v = new T.Vector3(), s = new T.Vector3();
      B.forEach((b, n) => { M.compose(v.set(b.x, 0, b.z), q, s.set(b.w, b.h, b.d)); bm.setMatrixAt(n, M); bm.setColorAt(n, c.set(b.col)); });
      bm.castShadow = bm.receiveShadow = true; scene.add(bm);
      G.buildings = B;
      // awnings (toldos) over street-level shops on street-facing sides
      { const aw = [], cols = ['#b3261e', '#1f6f4a', '#1c3f78', '#e07a1f', '#127a7a', '#d9a400', '#7b2d6b', '#3d3d3d'];
        for (const b of B) {
          if (b.style === 1 && b.h > 60) continue;
          const bi = Math.floor((b.x - G.X0) / G.S), bj = Math.floor((b.z - G.Z0) / G.S); const [bx, bz] = G.blockCenter(bi, bj);
          const faces = [[1, 0, b.x + b.w / 2, b.z, b.d], [-1, 0, b.x - b.w / 2, b.z, b.d], [0, 1, b.x, b.z + b.d / 2, b.w], [0, -1, b.x, b.z - b.d / 2, b.w]];
          for (const [nx, nz, fx, fz, len] of faces) {
            const edge = nx ? Math.abs(fx - bx) : Math.abs(fz - bz); if (edge < 28) continue; // only sides near the street
            const lo = (nx ? fz : fx) - len / 2 + 1, hi = (nx ? fz : fx) + len / 2 - 1;
            for (let c = Math.ceil(lo / 6) * 6 + 3; c < hi - 2; c += 6) {
              if (R() < 0.45) continue;
              aw.push([nx ? fx : c, nx ? c : fz, Math.atan2(nx, nz), G.pick(cols)]);
            }
          }
        }
        const ag = new T.BoxGeometry(4.8, 0.07, 1.7); ag.rotateX(0.32); ag.translate(0, 3.95, 0.8);
        const am2 = new T.InstancedMesh(ag, new T.MeshStandardMaterial({ roughness: 0.85 }), aw.length), cc = new T.Color();
        aw.forEach(([x, z, r, c], n) => { M.makeRotationY(r).setPosition(x, 0, z); am2.setMatrixAt(n, M); am2.setColorAt(n, cc.set(c)); });
        am2.castShadow = true; scene.add(am2); G.noReflect.push(am2); }
      // roof parapets (every building top) and balcony slabs with glass rails on beach hotels
      { const unit = 0.5, t = 0.012, ph = 1.0, pg = [];
        for (const [w, d, x, z] of [[1, t, 0, unit - t / 2], [1, t, 0, -unit + t / 2], [t, 1, unit - t / 2, 0], [t, 1, -unit + t / 2, 0]]) { const g = new T.BoxGeometry(w, ph, d); g.translate(x, ph / 2, z); pg.push(g); }
        const par = new T.InstancedMesh(G.merge(pg), new T.MeshStandardMaterial({ roughness: 0.9 }), B.length), cc = new T.Color();
        B.forEach((b, n) => { M.compose(v.set(b.x, b.h, b.z), q.identity(), s.set(b.w, 1, b.d)); par.setMatrixAt(n, M); par.setColorAt(n, cc.set(b.col).multiplyScalar(0.85)); });
        par.castShadow = true; scene.add(par);
        const slabs = [];
        for (const b of B) { if (b.style !== 2) continue; for (let y = 3.2 * 2 + 0.2; y < b.h - 2; y += 3.2) { slabs.push([b.x + b.w / 2 + 0.7, y, b.z, 1.4, b.d + 1.4, 1, 0], [b.x - b.w / 2 - 0.7, y, b.z, 1.4, b.d + 1.4, -1, 0], [b.x, y, b.z + b.d / 2 + 0.7, b.w, 1.4, 0, 1], [b.x, y, b.z - b.d / 2 - 0.7, b.w, 1.4, 0, -1]); } }
        const sg2 = new T.BoxGeometry(1, 0.18, 1);
        const sl = new T.InstancedMesh(sg2, new T.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.7 }), slabs.length);
        const rg = new T.BoxGeometry(1, 1.0, 1); rg.translate(0, 0.59, 0);
        const rails = new T.InstancedMesh(rg, new T.MeshStandardMaterial({ color: 0x9fc4cc, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.35, depthWrite: false }), slabs.length);
        slabs.forEach(([x, y, z, w, d, ox, oz], n) => {
          M.compose(v.set(x, y, z), q.identity(), s.set(w, 1, d)); sl.setMatrixAt(n, M);
          M.compose(v.set(x + ox * 0.66, y, z + oz * 0.66), q.identity(), s.set(ox ? 0.05 : w, 1, oz ? 0.05 : d)); rails.setMatrixAt(n, M);
        });
        sl.userData.maxD = 420; rails.userData.maxD = 300; sl.castShadow = true; scene.add(sl, rails); G.noReflect.push(rails);
      }
      progress(0.55, 'Colocando caixas d’água…');

      // roof details: water tanks, AC units, antennas with red beacons
      const rough = new T.MeshStandardMaterial({ color: 0x9a9690, roughness: 0.8, metalness: 0.2 });
      const tankGeo = new T.CylinderGeometry(1.1, 1.1, 1.6, 14); tankGeo.translate(0, 0.8, 0);
      const tankMat = new T.MeshStandardMaterial({ color: 0x2f6fb0, roughness: 0.55 });
      const tm = new T.InstancedMesh(tankGeo, tankMat, tanks.length); tanks.forEach(([x, y, z], n) => { M.makeTranslation(x, y, z); tm.setMatrixAt(n, M); }); tm.castShadow = true; scene.add(tm);
      const acGeo = new T.BoxGeometry(2.2, 1.2, 1.4); acGeo.translate(0, 0.6, 0);
      const am = new T.InstancedMesh(acGeo, rough, acs.length); acs.forEach(([x, y, z, r], n) => { M.makeRotationY(r).setPosition(x, y, z); am.setMatrixAt(n, M); }); am.castShadow = true; scene.add(am);
      const antGeo = new T.CylinderGeometry(0.15, 0.35, 1, 6); antGeo.translate(0, 0.5, 0);
      const an = new T.InstancedMesh(antGeo, rough, antennas.length); antennas.forEach(([x, y, z, h], n) => { M.compose(v.set(x, y, z), q, s.set(1, h, 1)); an.setMatrixAt(n, M); }); scene.add(an);
      const beaconMat = new T.MeshBasicMaterial({ color: 0xff2a2a, toneMapped: false });
      const bc = new T.InstancedMesh(new T.SphereGeometry(0.6, 8, 6), beaconMat, antennas.length); antennas.forEach(([x, y, z, h], n) => { M.makeTranslation(x, y + h, z); bc.setMatrixAt(n, M); }); scene.add(bc);
      G.beaconMat = beaconMat;

      // ------------------------------------------------ neon signs (atlas)
      const names = ['HOTEL SOLMAR', 'BAR DO ZÉ', 'FARMÁCIA', 'PADARIA', 'AÇAÍ', 'PIZZARIA', 'CINEMA', 'LANCHONETE', 'BOTECO', 'SORVETES', 'MERCADO', 'ACADEMIA', 'SUSHI', 'CHURRASCO', 'POUSADA', 'BANCA'];
      const colors = ['#ff3d7f', '#3dd9ff', '#ffe14d', '#7dff6a', '#ff8a3d', '#c77dff', '#ff4d4d', '#4dffd2'];
      const AW = 1024, AH = 1024, cols = 2, rows = 8, cw = AW / cols, ch = AH / rows;
      const ac = G.cv(AW, AH), ag = ac.getContext('2d'); ag.fillStyle = '#000'; ag.fillRect(0, 0, AW, AH);
      names.forEach((nm, k) => {
        const x = (k % cols) * cw, y = ((k / cols) | 0) * ch, col = colors[k % colors.length];
        ag.fillStyle = '#0b0b10'; ag.fillRect(x + 4, y + 4, cw - 8, ch - 8);
        ag.font = `bold ${Math.min(80, (cw * 1.55) / nm.length)}px "Barlow Condensed", Arial Narrow, sans-serif`; ag.textAlign = 'center'; ag.textBaseline = 'middle';
        ag.shadowColor = col; ag.shadowBlur = 22; ag.fillStyle = col; ag.fillText(nm, x + cw / 2, y + ch / 2 + 4);
        ag.shadowBlur = 0; ag.fillStyle = '#fff'; ag.globalAlpha = 0.7; ag.fillText(nm, x + cw / 2, y + ch / 2 + 4); ag.globalAlpha = 1;
        ag.strokeStyle = col; ag.lineWidth = 4; ag.strokeRect(x + 10, y + 10, cw - 20, ch - 20);
      });
      const atlas = G.tex(ac); atlas.wrapS = atlas.wrapT = T.ClampToEdgeWrapping;
      const sg = [];
      signs.forEach(([x, y, z, r], n) => {
        const k = n % names.length, u0 = (k % cols) / cols, v0 = 1 - (((k / cols) | 0) + 1) / rows;
        const g = new T.PlaneGeometry(7, 1.75); const uv = g.attributes.uv;
        for (let a = 0; a < uv.count; a++) uv.setXY(a, u0 + uv.getX(a) / cols, v0 + uv.getY(a) / rows);
        g.rotateY(r); g.translate(x, y, z); sg.push(g);
      });
      const signMat = new T.MeshBasicMaterial({ map: atlas, toneMapped: false, color: 0x555555 });
      if (sg.length) scene.add(new T.Mesh(G.merge(sg), signMat));
      G.signMat = signMat;
      progress(0.7, 'Ligando os postes…');

      // ------------------------------------------------ street lamps + light pools + traffic lights
      const lamps = [];
      for (let i = 0; i < NX; i++) for (let j = 0; j < NZ - 1; j++) { const side = (i + j) % 2 ? 1 : -1; lamps.push([X0 + i * S + side * 9.3, Z0 + j * S + 50, side > 0 ? -Math.PI / 2 : Math.PI / 2]); }
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX - 1; i++) { const side = (i + j) % 2 ? 1 : -1; lamps.push([X0 + i * S + 50, Z0 + j * S + side * 9.3, side > 0 ? Math.PI : 0]); }
      const pole = new T.CylinderGeometry(0.09, 0.14, 8, 8); pole.translate(0, 4, 0);
      const arm = new T.CylinderGeometry(0.06, 0.06, 2.6, 6); arm.rotateX(Math.PI / 2); arm.translate(0, 7.85, 1.2);
      const head = new T.BoxGeometry(0.5, 0.16, 0.9); head.translate(0, 7.8, 2.4);
      const poleMat = new T.MeshStandardMaterial({ color: 0x3b3f44, roughness: 0.45, metalness: 0.7 });
      const lp = new T.InstancedMesh(G.merge([pole, arm]), poleMat, lamps.length);
      const headMat = new T.MeshBasicMaterial({ color: 0x777777, toneMapped: false });
      const lh = new T.InstancedMesh(head, headMat, lamps.length);
      const poolTex = (() => { const c = G.cv(128, 128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,200,130,1)'); gr.addColorStop(0.5, 'rgba(255,170,90,.35)'); gr.addColorStop(1, 'rgba(255,150,60,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })();
      const poolMat = new T.MeshBasicMaterial({ map: poolTex, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
      const poolGeo = new T.PlaneGeometry(16, 16); poolGeo.rotateX(-Math.PI / 2); poolGeo.translate(0, 0.06, 2.4);
      const pools = new T.InstancedMesh(poolGeo, poolMat, lamps.length);
      lamps.forEach(([x, z, r], n) => { M.makeRotationY(r).setPosition(x, G.CURB, z); lp.setMatrixAt(n, M); lh.setMatrixAt(n, M); M.makeRotationY(r).setPosition(x, 0, z); pools.setMatrixAt(n, M); G.addCol(x - 0.15, x + 0.15, z - 0.15, z + 0.15, 8, false); });
      lp.castShadow = true; scene.add(lp, lh, pools); G.noReflect = G.noReflect || []; G.noReflect.push(lp, lh, pools);
      G.lampMats = { head: headMat, pool: poolMat };

      // traffic lights on intersection corners (decorative, cycling)
      const tls = [];
      for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) if ((i + j) % 2 === 0 && i > 0 && j > 0) { const x = X0 + i * S, z = Z0 + j * S; tls.push([x - 9.2, z - 9.2, Math.PI / 4], [x + 9.2, z + 9.2, -3 * Math.PI / 4]); }
      const tpole = new T.CylinderGeometry(0.1, 0.12, 5.2, 8); tpole.translate(0, 2.6, 0);
      const tbox = new T.BoxGeometry(0.42, 1.2, 0.35); tbox.translate(0, 4.6, 0.25);
      const tlm = new T.InstancedMesh(G.merge([tpole, tbox]), poleMat, tls.length);
      const tlLights = new T.InstancedMesh(new T.SphereGeometry(0.13, 8, 6), new T.MeshBasicMaterial({ toneMapped: false }), tls.length * 3);
      const lc = [new T.Color(3, 0.2, 0.15), new T.Color(3, 2.1, 0.2), new T.Color(0.2, 3, 0.8)];
      tls.forEach(([x, z, r], n) => { M.makeRotationY(r).setPosition(x, G.CURB, z); tlm.setMatrixAt(n, M); for (let k = 0; k < 3; k++) { const ox = Math.sin(r) * 0.43, oz = Math.cos(r) * 0.43; M.makeTranslation(x + ox, G.CURB + 4.98 - k * 0.38, z + oz); tlLights.setMatrixAt(n * 3 + k, M); tlLights.setColorAt(n * 3 + k, new T.Color(0.08, 0.08, 0.08)); } G.addCol(x - 0.15, x + 0.15, z - 0.15, z + 0.15, 5, false); });
      tlLights.userData.noCull = true; scene.add(tlm, tlLights); G.noReflect.push(tlm, tlLights);
      G.trafficLights = { mesh: tlLights, n: tls.length, lc };
      progress(0.85, 'Plantando árvores…');

      // ------------------------------------------------ park trees, benches, football pitch
      const trees = [];
      for (const [i, j] of parks) {
        const [bx, bz] = G.blockCenter(i, j), isPitch = i + ',' + j === G.pitch;
        const n = isPitch ? 14 : 26 + ((R() * 10) | 0);
        for (let k = 0; k < n; k++) {
          let x, z;
          if (isPitch) { const t = R(); x = bx + (k % 2 ? -1 : 1) * 33; z = bz - 30 + t * 60; }
          else { x = bx + (R() - 0.5) * 64; z = bz + (R() - 0.5) * 64; if (Math.abs(x - bx) < 3 || Math.abs(z - bz) < 3) continue; }
          trees.push([x, z, 0.8 + R() * 0.6]);
        }
      }
      const trunkGeo = new T.CylinderGeometry(0.18, 0.32, 4, 7); trunkGeo.translate(0, 2, 0);
      const crown = new T.IcosahedronGeometry(1, 2); { const p = crown.attributes.position; for (let a = 0; a < p.count; a++) { const x = p.getX(a), y = p.getY(a), z = p.getZ(a), k = 1 + (G.noise(x * 2 + 5, z * 2 + y * 3) - 0.5) * 0.45; p.setXYZ(a, x * k * 2.6, y * k * 2.1 + 5.2, z * k * 2.6); } crown.computeVertexNormals(); }
      const crown2 = crown.clone(); crown2.scale(0.7, 0.7, 0.7); crown2.translate(1.2, 1.3, 0.6);
      const crownGeo = G.merge([crown, crown2]);
      const trunk = new T.InstancedMesh(trunkGeo, new T.MeshStandardMaterial({ color: 0x5a4330, roughness: 0.95 }), trees.length);
      const leaves = new T.InstancedMesh(crownGeo, new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), trees.length);
      const tc = new T.Color();
      trees.forEach(([x, z, sc], n) => { M.compose(v.set(x, G.CURB, z), q.setFromEuler(new T.Euler(0, R() * 6.28, 0)), s.set(sc, sc, sc)); trunk.setMatrixAt(n, M); leaves.setMatrixAt(n, M); leaves.setColorAt(n, tc.setHSL(0.24 + R() * 0.08, 0.45 + R() * 0.2, 0.22 + R() * 0.1)); G.addCol(x - 0.3 * sc, x + 0.3 * sc, z - 0.3 * sc, z + 0.3 * sc, 4, false); });
      { // simple tree for the distance (same outline)
        const b = (d, s, x, y, z) => { const g = new T.IcosahedronGeometry(1, d), p = g.attributes.position; for (let a = 0; a < p.count; a++) { const X = p.getX(a), Y = p.getY(a), Z = p.getZ(a), k = 1.02 + (G.noise(X * 2 + 5, Z * 2 + Y * 3) - 0.5) * 0.45; p.setXYZ(a, (X * k * 2.6) * s + x, (Y * k * 2.1 + 5.2) * s + y, (Z * k * 2.6) * s + z); } g.computeVertexNormals(); return g; };
        const lt = new T.CylinderGeometry(0.2, 0.3, 4, 4, 1, true); lt.translate(0, 2, 0); leaves.userData.low = { geo: G.merge([b(1, 1, 0, 0, 0), b(0, 0.7, 1.2, 1.3, 0.6)]), d: 60 }; trunk.userData.low = { geo: lt, d: 60 }; }
      trunk.castShadow = leaves.castShadow = true; leaves.receiveShadow = true; scene.add(trunk, leaves); G.noReflect.push(trunk);
      // pitch: lines + goals
      { const [bx, bz] = G.blockCenter(...G.pitch.split(',').map(Number));
        const c2 = G.cv(512, 768), g = c2.getContext('2d'); for (let y = 0; y < 768; y += 64) { g.fillStyle = (y / 64) % 2 ? '#3f8a35' : '#4a9a3e'; g.fillRect(0, y, 512, 64); }
        g.strokeStyle = '#f4f4f0'; g.lineWidth = 6; g.strokeRect(16, 16, 480, 736); g.beginPath(); g.moveTo(16, 384); g.lineTo(496, 384); g.stroke(); g.beginPath(); g.arc(256, 384, 70, 0, 7); g.stroke(); g.strokeRect(136, 16, 240, 110); g.strokeRect(136, 642, 240, 110);
        const pg = new T.PlaneGeometry(48, 72); pg.rotateX(-Math.PI / 2); const pm = new T.Mesh(pg, new T.MeshStandardMaterial({ map: G.tex(c2), roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 })); pm.position.set(bx, G.CURB + 0.11, bz); pm.receiveShadow = true; scene.add(pm);
        const white = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }), gg = [];
        for (const sz of [-1, 1]) { const zz = bz + sz * 35.5; for (const sx of [-3.6, 3.6]) { const p = new T.CylinderGeometry(0.06, 0.06, 2.4, 6); p.translate(bx + sx, G.CURB + 1.2, zz); gg.push(p); } const cb = new T.CylinderGeometry(0.06, 0.06, 7.2, 6); cb.rotateZ(Math.PI / 2); cb.translate(bx, G.CURB + 2.4, zz); gg.push(cb); }
        const goals = new T.Mesh(G.merge(gg), white); goals.castShadow = true; scene.add(goals); }
      // benches along park edges
      const bench = G.merge([(() => { const g = new T.BoxGeometry(1.8, 0.08, 0.5); g.translate(0, 0.45, 0); return g; })(), (() => { const g = new T.BoxGeometry(1.8, 0.45, 0.06); g.translate(0, 0.72, -0.24); return g; })(), (() => { const g = new T.BoxGeometry(0.08, 0.45, 0.45); g.translate(-0.8, 0.22, 0); return g; })(), (() => { const g = new T.BoxGeometry(0.08, 0.45, 0.45); g.translate(0.8, 0.22, 0); return g; })()]);
      const bpos = []; for (const [i, j] of parks) { const [bx, bz] = G.blockCenter(i, j); for (let k = -1; k <= 1; k += 2) { bpos.push([bx + k * 20, bz - 37.5, 0], [bx + k * 20, bz + 37.5, Math.PI]); } }
      const bi = new T.InstancedMesh(bench, new T.MeshStandardMaterial({ color: 0x7a5636, roughness: 0.7 }), bpos.length);
      bpos.forEach(([x, z, r], n) => { M.makeRotationY(r).setPosition(x, G.CURB, z); bi.setMatrixAt(n, M); }); bi.castShadow = true; scene.add(bi); G.noReflect.push(bi);
      progress(1, 'Cidade pronta');
    },
    update(dt, t) {
      // traffic light cycle (12 s period, offsets per corner)
      const L = G.trafficLights; if (!L) return;
      this._acc = (this._acc || 0) + dt; if (this._acc < 0.25) return; this._acc = 0;
      const off = new T.Color(0.06, 0.06, 0.06);
      for (let n = 0; n < L.n; n++) {
        const ls = G.lightState ? G.lightState(n % 2 === 0, t) : 'g', st = ls === 'g' ? 2 : ls === 'y' ? 1 : 0;
        for (let k = 0; k < 3; k++) L.mesh.setColorAt(n * 3 + k, k === 2 - st ? L.lc[st] : off);
      }
      L.mesh.instanceColor.needsUpdate = true;
      if (G.beaconMat) G.beaconMat.color.setScalar(0).setRGB(Math.sin(t * 3) > 0.3 ? 4 : 0.3, 0.1, 0.1);
    },
    onTime(p) {
      const n = p.night;
      if (G.lampMats) { G.lampMats.head.color.setRGB(0.45 + n * 3.5, 0.45 + n * 2.6, 0.45 + n * 1.6); G.lampMats.pool.opacity = n * 0.55; }
      if (G.signMat) G.signMat.color.setScalar(0.35 + n * 1.6);
    },
  });
})();

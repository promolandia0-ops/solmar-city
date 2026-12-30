// ============================================================================
// SOLMAR CITY — districts.js (owner: Agente Mapa)
// Toolkit + module for the new districts of the island (see districts_a.js and
// districts_b.js for the builders) and the countryside vegetation.
//  * one shared building material (procedural windows, brick, corrugated metal,
//    shutters… in instance-local coordinates so rotated grids work)
//  * per district: a T.Group (hidden beyond ~1800 m) + an optional far group
//    (skyline, visible to 4 km). Static geometry is merged per material or
//    instanced; each district costs ~10–15 draw calls when visible.
//  * walkable pads (G.heightFns, spatial hash), rotated-box colliders
//  * canvas sign atlas (shop names, casinos, ARMAS…), G.World.shops
//  * vegetation: 6 species, 3 distance tiers (shadow / near / far blobs)
// ============================================================================
(function () {
  const G = window.G, T = G.T;
  const DS = (G.Dist = { builders: [], list: [] });
  // own deterministic RNG (doesn't disturb G.R used by other modules)
  let seed = 7771;
  const R = (DS.R = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; });
  const pick = (DS.pick = (a) => a[(R() * a.length) | 0]);
  const rr = (DS.rr = (a, b) => a + (b - a) * R());
  const M4 = new T.Matrix4(), Q = new T.Quaternion(), V = new T.Vector3(), S3 = new T.Vector3(), E = new T.Euler(), C = new T.Color(), UP = new T.Vector3(0, 1, 0);

  // ---------------------------------------------------------------- materials
  function buildingMaterial() {
    const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.02 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uNight = G.U.night;
      sh.vertexShader = 'attribute float aStyle;attribute float aSeed;varying vec3 vLP;varying vec3 vLN;varying vec3 vSz;varying float vStyle;varying float vSeed;\n' +
        sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vec3 isc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vLP = position * isc; vLN = normal; vSz = isc; vStyle = aStyle; vSeed = aSeed;`);
      sh.fragmentShader = 'uniform float uNight;varying vec3 vLP;varying vec3 vLN;varying vec3 vSz;varying float vStyle;varying float vSeed;\nfloat hh(vec2 p){p=floor(p*64.0+0.5)/64.0;return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}\n' +
        sh.fragmentShader
          .replace('#include <color_fragment>', `#include <color_fragment>
          float gm = 0.0, lit = 0.0, hs = 0.5, shop = 0.0, metal = 0.0;
          vec3 an = abs(vLN); float st = vStyle;
          if (an.y < 0.5) {
            float W = an.x > 0.5 ? vSz.z : vSz.x;
            float hor = (an.x > 0.5 ? vLP.z : vLP.x) + W * 0.5;
            float y = vLP.y;
            float fh = 3.5, cw = 2.8;
            if (st > 0.5 && st < 1.5) { fh = 3.6; cw = 1.6; }
            else if (st > 1.5 && st < 2.5) { fh = 3.2; cw = 3.2; }
            else if (st > 2.5 && st < 3.5) { fh = 2.9; cw = 3.3; }
            else if (st > 3.5 && st < 4.5) { fh = 1000.0; cw = 12.0; }
            else if (st > 4.5 && st < 5.5 || st > 6.5) { fh = 3.1; cw = 3.8; }
            float nC = max(1.0, floor(W / cw + 0.3)); float cwA = W / nC;
            vec2 cell = vec2(hor / cwA, y / fh); vec2 f = fract(cell), id = floor(cell);
            float fw = max(fwidth(cell.x), fwidth(cell.y) * (fh > 100.0 ? 0.0 : 1.0));
            float aa = clamp(1.0 - (fw - 0.25) * 2.5, 0.0, 1.0);
            hs = hh(id + vec2(vSeed * 17.0, an.x * 31.0));
            if (st < 2.5) { // ---- city towers: copy of city.js look
              float wx, wy, ox, oy;
              if (st < 0.5) {
                ox = smoothstep(.13,.15,f.x) * (1. - smoothstep(.85,.87,f.x)); oy = smoothstep(.22,.24,f.y) * (1. - smoothstep(.88,.9,f.y));
                wx = smoothstep(.17,.19,f.x) * (1. - smoothstep(.81,.83,f.x)); wy = smoothstep(.26,.28,f.y) * (1. - smoothstep(.84,.86,f.y));
                wx *= 1. - (smoothstep(.485,.495,f.x) * (1. - smoothstep(.505,.515,f.x)));
              } else if (st < 1.5) {
                ox = 1.0; oy = 1.0; wx = smoothstep(.035,.06,f.x); wy = smoothstep(.04,.08,f.y) * (1. - smoothstep(.95,.97,f.y));
              } else {
                ox = 1.0; oy = smoothstep(.30,.32,f.y) * (1. - smoothstep(.93,.95,f.y));
                wx = smoothstep(.06,.08,f.x) * (1. - smoothstep(.92,.94,f.x)); wy = smoothstep(.36,.38,f.y) * (1. - smoothstep(.9,.92,f.y));
                float rail = smoothstep(.30,.31,f.y) * (1. - smoothstep(.46,.47,f.y)) * step(.5, fract(hor * 2.0));
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.85,.87,.88), rail * .35);
              }
              float frame = clamp(ox * oy - wx * wy, 0., 1.);
              gm = wx * wy;
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.9,.9,.88), frame * .85);
              if (y < 4.6) {
                float sf = fract(hor / 6.0);
                shop = smoothstep(.05,.08,sf) * (1. - smoothstep(.92,.95,sf)) * smoothstep(.55,.7,y) * (1. - smoothstep(3.5,3.7,y));
                gm = shop; id = vec2(floor(hor / 6.0), -1.0); diffuseColor.rgb *= 0.82;
              }
              gm = mix(st > 0.5 && st < 1.5 ? 0.86 : 0.45, gm, aa);
              hs = hh(id + vec2(vSeed * 17.0, an.x * 31.0));
              lit = mix(0.55, step(0.45, hs), aa) + shop;
              hs = mix(0.5, hs, aa);
              if (shop > 0.5) hs = 0.35 + hs * 0.5;
              vec3 glass = shop > 0.5 ? mix(vec3(.10,.13,.15), vec3(.24,.23,.20), hs) * (0.8 + 0.5 * step(0.5, fract(hor * 0.9)) * step(1.3, y)) : st > 0.5 && st < 1.5 ? mix(vec3(.13,.24,.31), vec3(.17,.29,.36), hs) : mix(vec3(.035,.045,.055), vec3(.09,.10,.11), hs);
              glass = mix(glass, vec3(.32,.28,.22), step(.88, hs) * (1.0 - shop) * step(st, 0.5) * .5);
              diffuseColor.rgb = mix(diffuseColor.rgb, glass, gm);
              diffuseColor.rgb *= 1.0 - 0.12 * (1.0 - gm) * smoothstep(.9,.96,f.y) * aa;
              if (st < 0.5 && vSeed < 0.2) { // exposed brick
                vec2 bc = vec2(hor / 0.24, y / 0.075); bc.x += step(1.0, mod(floor(bc.y), 2.0)) * 0.5;
                vec2 bf = fract(bc); float mortar = 1.0 - smoothstep(.04,.1,bf.y) * (1.0 - smoothstep(.9,.96,bf.y)) * smoothstep(.02,.05,bf.x) * (1.0 - smoothstep(.95,.98,bf.x));
                float bfw = clamp(1.0 - max(fwidth(bc.x), fwidth(bc.y)) * 1.5, 0.0, 1.0);
                vec3 brick = mix(vec3(.55,.24,.16), vec3(.68,.33,.22), hh(floor(bc)));
                diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.58,.3,.21), mix(brick, vec3(.72,.68,.62), mortar), bfw), 1.0 - gm);
              }
            } else if (st < 3.5) { // ---- favela / vila house: raw brick or painted plaster, small windows, door, concrete frame
              float has = step(0.32, hs);
              float wx = smoothstep(.30,.32,f.x) * (1. - smoothstep(.70,.72,f.x)), wy = smoothstep(.38,.40,f.y) * (1. - smoothstep(.78,.80,f.y));
              float door = step(id.y, 0.5) * step(hh(vec2(id.x, vSeed * 9.0)), 0.34) * smoothstep(.33,.35,f.x) * (1. - smoothstep(.67,.69,f.x)) * (1. - smoothstep(.74,.76,f.y));
              gm = wx * wy * has * (1.0 - door);
              float conc = 0.0;
              if (vSeed < 0.55) {
                vec2 bc = vec2(hor / 0.3, y / 0.2); bc.x += step(1.0, mod(floor(bc.y), 2.0)) * 0.5;
                vec2 bf = fract(bc); float mortar = 1.0 - smoothstep(.05,.12,bf.y) * (1.0 - smoothstep(.88,.95,bf.y)) * smoothstep(.03,.07,bf.x) * (1.0 - smoothstep(.93,.97,bf.x));
                float bfw = clamp(1.0 - max(fwidth(bc.x), fwidth(bc.y)) * 1.5, 0.0, 1.0);
                vec3 brick = mix(vec3(.62,.30,.18), vec3(.74,.40,.24), hh(floor(bc) + vSeed));
                vec3 bcol = mix(vec3(.66,.36,.22), mix(brick, vec3(.62,.58,.52), mortar * 0.8), bfw) * (0.85 + 0.3 * vSeed);
                conc = max(step(f.y, 0.07) * step(0.5, id.y), max(step(hor, 0.22), step(W - 0.22, hor)));
                diffuseColor.rgb = mix(bcol, vec3(.55,.54,.5), conc);
              } else {
                float streak = (G_N(vec2(hor * 1.7, y * 0.25 + vSeed * 13.0)) - 0.5);
                diffuseColor.rgb *= 0.92 + 0.12 * streak;
                diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(0.0, 1.2, y));
              }
              vec3 glass = mix(vec3(.11,.13,.15), vec3(.19,.21,.23), hs);
              diffuseColor.rgb = mix(diffuseColor.rgb, glass, gm);
              diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.25,.18,.12), vec3(.30,.33,.36), step(.5, hs)), door);
              float fr = (smoothstep(.27,.29,f.x) * (1. - smoothstep(.73,.75,f.x)) * smoothstep(.35,.37,f.y) * (1. - smoothstep(.81,.83,f.y)) - wx * wy) * has * (1.0 - door);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5,.5,.48), clamp(fr, 0., 1.) * 0.7);
              gm *= aa; lit = step(0.55, hh(id + 3.1 + vSeed));
            } else if (st < 4.5) { // ---- warehouse / hangar: corrugated metal, roll-up doors, clerestory
              float H = vSz.y;
              float rib = 0.5 + 0.5 * sin(hor * 18.0);
              float rfw = clamp(1.0 - fwidth(hor * 3.0) * 1.2, 0.0, 1.0);
              diffuseColor.rgb *= mix(1.0, 0.86 + 0.14 * rib, rfw);
              float dr = smoothstep(.22,.24,f.x) * (1. - smoothstep(.76,.78,f.x)) * (1. - smoothstep(min(5.5, H * 0.6), min(5.5, H * 0.6) + 0.1, y)) * step(0.4, hh(vec2(id.x, vSeed * 5.0)));
              float drib = 0.88 + 0.12 * step(0.5, fract(y * 3.0));
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42,.44,.46) * drib, dr);
              float cl = smoothstep(H - 3.0, H - 2.9, y) * (1. - smoothstep(H - 1.4, H - 1.3, y)) * smoothstep(.06,.08,fract(hor / 2.0)) * (1. - smoothstep(.92,.94,fract(hor / 2.0)));
              gm = cl * 0.9; lit = 1.0;
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55,.62,.62), cl * 0.8);
              diffuseColor.rgb *= mix(0.75, 1.0, smoothstep(0.0, 1.5, y));
              metal = 0.35;
            } else if (st < 5.5 || st > 6.5) { // ---- painted house: shuttered windows, door, darker base band
              float wx = smoothstep(.32,.34,f.x) * (1. - smoothstep(.66,.68,f.x)), wy = smoothstep(.32,.34,f.y) * (1. - smoothstep(.80,.82,f.y));
              float sh = (smoothstep(.20,.21,f.x) * (1. - smoothstep(.32,.33,f.x)) + smoothstep(.67,.68,f.x) * (1. - smoothstep(.79,.80,f.x))) * wy;
              float door = step(id.y, 0.5) * step(hh(vec2(id.x, vSeed * 7.0)), 0.3) * smoothstep(.34,.36,f.x) * (1. - smoothstep(.64,.66,f.x)) * (1. - smoothstep(.72,.74,f.y));
              vec3 shc = mix(vec3(.18,.36,.28), vec3(.45,.28,.15), step(.5, vSeed)); shc = mix(shc, vec3(.2,.32,.55), step(.8, vSeed));
              diffuseColor.rgb = mix(diffuseColor.rgb, shc, sh * aa * (1.0 - door));
              gm = wx * wy * (1.0 - door);
              diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.12,.14,.16), vec3(.2,.21,.22), hs), gm);
              if (st > 6.5) { // run-down: boards, broken panes, peeling paint, dirt streaks
                float bh = hh(id + vec2(vSeed * 23.0, an.x * 7.0)), bd2 = step(0.45, bh) * step(bh, 0.72), brk = step(0.72, bh);
                float win = smoothstep(.29,.30,f.x) * (1. - smoothstep(.69,.70,f.x)) * smoothstep(.29,.30,f.y) * (1. - smoothstep(.82,.83,f.y)) * (1.0 - door);
                float pl = f.y * 7.0 + (f.x - .5) * (bh - .58) * 9.0, plank = step(0.12, fract(pl));
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36,.27,.18) * (0.75 + 0.4 * hh(vec2(floor(pl), bh))) * (0.55 + 0.45 * plank), win * bd2 * aa);
                vec2 q2 = (f - vec2(.5,.56)) * vec2(1.9, 1.5); float an2 = atan(q2.y, q2.x), jag = 0.2 + 0.13 * sin(an2 * 5.0 + bh * 40.0) + 0.07 * sin(an2 * 11.0 + bh * 90.0);
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.015,.015,.02), gm * brk * (1.0 - smoothstep(jag, jag + .02, length(q2))));
                float peel = smoothstep(.60,.66, G_N(vec2(hor * 1.3 + vSeed * 31.0, y * 1.1)) * .75 + G_N(vec2(hor * 6.0, y * 5.0)) * .25);
                float lap = 0.86 + 0.14 * smoothstep(0.0, 0.25, fract(y * 5.0)); float wl = (1.0 - gm) * (1.0 - win * bd2) * (1.0 - door);
                diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, vec3(.42,.36,.29), peel * .85) * lap, wl * aa);
                diffuseColor.rgb *= mix(1.0, 0.62 + 0.38 * G_N(vec2(hor * 2.2, y * 0.35 + vSeed * 9.0)), 0.75) * mix(0.55, 1.0, smoothstep(0.0, 1.1, y));
                gm *= 1.0 - bd2; hs *= 1.0 - brk;
              }
              diffuseColor.rgb = mix(diffuseColor.rgb, shc * 0.8, door);
              diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(0.85, 0.9, y));
              gm *= aa; lit = step(0.5, hs) * (st > 6.5 ? step(0.5, vSeed) : 1.0);
            } else { // ---- plain walls / concrete
              diffuseColor.rgb *= 0.9 + 0.1 * hh(floor(vec2(hor, y) * 0.5) + vSeed);
              diffuseColor.rgb *= mix(0.8, 1.0, smoothstep(0.0, 1.0, y));
            }
            diffuseColor.rgb *= 0.94 + 0.06 * hh(floor(vec2(hor, y) * 0.5) + floor(vSeed * 40.0));
          } else {
            if (st > 3.5 && st < 4.5) { diffuseColor.rgb = vec3(.62,.64,.64) * (0.9 + 0.1 * sin((an.x > 0.5 ? vLP.z : vLP.x) * 18.0)); metal = 0.5; }
            else if (st > 5.5) diffuseColor.rgb *= 0.8;
            else diffuseColor.rgb = vec3(.36,.35,.33) * (0.8 + 0.3 * hh(floor(vLP.xz / 2.5) + vSeed));
          }`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          float cwall = step(0.5, vStyle) * step(vStyle, 1.5);
          roughnessFactor = mix(roughnessFactor - metal * 0.35, mix((vStyle > 2.5 ? 0.3 : 0.08) + hs * 0.12, 0.02 + hs * 0.025, cwall), gm);`)
          .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
          metalnessFactor = mix(metalnessFactor + metal, mix(vStyle > 2.5 ? 0.15 : 0.6 + hs * 0.2, 0.88, cwall), gm * (1.0 - shop * 0.6));`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          vec3 wc = mix(vec3(1.0,.72,.42), vec3(.75,.88,1.0), step(.82, hs));
          totalEmissiveRadiance += gm * lit * uNight * mix(wc, vec3(1.0,.8,.55), shop) * (1.1 - shop * 0.45) * (0.7 + 0.6 * hs);`);
      sh.fragmentShader = sh.fragmentShader.replace('float hh(vec2 p)', 'float G_N(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float a=fract(sin(dot(i,vec2(12.9898,78.233)))*43758.5453),b=fract(sin(dot(i+vec2(1,0),vec2(12.9898,78.233)))*43758.5453),c=fract(sin(dot(i+vec2(0,1),vec2(12.9898,78.233)))*43758.5453),d=fract(sin(dot(i+vec2(1,1),vec2(12.9898,78.233)))*43758.5453);return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}\nfloat hh(vec2 p)');
    };
    m.customProgramCacheKey = () => 'bldD2';
    return m;
  }

  function concreteCanvas(base = [176, 172, 164], seam = 64) {
    const W = 256, c = G.cv(W, W), g = c.getContext('2d'), img = g.createImageData(W, W), d = img.data;
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, n = (Math.random() - 0.5) * 16 + (G.fbm(x * 0.05, y * 0.05) - 0.5) * 26, s = x % seam < 2 || y % seam < 2 ? -34 : 0;
      d[i] = base[0] + n + s; d[i + 1] = base[1] + n + s; d[i + 2] = base[2] + n + s; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0); return c;
  }
  function streetCanvas() { // 512x256: left = road segment (lanes along v), right = intersection with zebras
    const c = G.cv(512, 256), g = c.getContext('2d'), img = g.createImageData(512, 256), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const p = i / 4, x = p % 512, y = (p / 512) | 0, n = (Math.random() - 0.5) * 24 + (G.noise(x * 0.05, y * 0.05) - 0.5) * 16; d[i] = d[i + 1] = 58 + n; d[i + 2] = 61 + n; d[i + 3] = 255; }
    g.putImageData(img, 0, 0);
    g.fillStyle = 'rgba(20,20,22,.18)'; for (const x of [50, 90, 166, 206]) g.fillRect(x - 10, 0, 20, 256);
    g.fillStyle = '#e9e6dc'; g.fillRect(12, 0, 5, 256); g.fillRect(239, 0, 5, 256);
    g.fillStyle = '#f2c230'; g.fillRect(122, 0, 4, 256); g.fillRect(130, 0, 4, 256);
    for (let i = 0; i < 10; i++) { g.fillStyle = `rgba(30,30,32,${0.15 + Math.random() * 0.2})`; g.fillRect(Math.random() * 240, Math.random() * 256, 8 + Math.random() * 30, 6 + Math.random() * 40); }
    g.fillStyle = '#ecebe4';
    for (let x = 256 + 30; x < 512 - 30; x += 22) { g.fillRect(x, 4, 12, 40); g.fillRect(x, 212, 12, 40); }
    for (let y = 30; y < 256 - 30; y += 22) { g.fillRect(260, y, 40, 12); g.fillRect(468, y, 40, 12); }
    return c;
  }
  const mats = (DS.mat = {});
  function initMats() {
    mats.bld = buildingMaterial();
    mats.vc = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.02 });
    mats.metal = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.65 });
    mats.glass = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.05, metalness: 0.85 });
    mats.neon = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    mats.roof = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
    mats.prop = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
    mats.water = new T.MeshStandardMaterial({ color: 0x3fd0d8, roughness: 0.05, metalness: 0.1, emissive: 0x0a4a55, emissiveIntensity: 0.6 });
    const st = G.tex(streetCanvas()); st.wrapS = T.ClampToEdgeWrapping; st.repeat.set(1, 1);
    mats.street = new T.MeshStandardMaterial({ map: st, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    mats.walk = new T.MeshStandardMaterial({ map: G.tex(concreteCanvas()), roughness: 0.92 });
    mats.walk.map.repeat.set(1, 1);
    mats.plain = new T.MeshStandardMaterial({ map: G.tex(concreteCanvas([150, 150, 146], 256)), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    // containers: corrugated ribs, tinted per instance
    { const c = G.cv(256, 64), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 64);
      for (let x = 0; x < 256; x += 6) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x, 0, 2, 64); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x + 3, 0, 1, 64); }
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, 256, 3); g.fillRect(0, 61, 256, 3); g.fillRect(0, 0, 3, 64); g.fillRect(253, 0, 3, 64);
      for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(90,50,20,${Math.random() * 0.15})`; g.fillRect(Math.random() * 256, Math.random() * 64, 3 + Math.random() * 12, 2 + Math.random() * 20); }
      mats.cont = new T.MeshStandardMaterial({ map: G.tex(c), roughness: 0.6, metalness: 0.3 }); }
    // chain-link fence with barbed top
    { const c = G.cv(128, 128), g = c.getContext('2d'); g.clearRect(0, 0, 128, 128); g.strokeStyle = 'rgba(190,195,198,1)'; g.lineWidth = 1.6;
      for (let k = -128; k < 256; k += 12) { g.beginPath(); g.moveTo(k, 128); g.lineTo(k + 128, 0); g.stroke(); g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 128, 128); g.stroke(); }
      g.fillStyle = '#9aa0a4'; g.fillRect(0, 0, 128, 4); g.fillRect(0, 124, 128, 4);
      const t = G.tex(c); mats.fence = new T.MeshStandardMaterial({ map: t, alphaTest: 0.45, transparent: false, side: T.DoubleSide, roughness: 0.5, metalness: 0.6 }); }
    // crop rows
    { const c = G.cv(64, 64), g = c.getContext('2d'); for (let x = 0; x < 64; x++) { const v = 150 + 90 * Math.sin((x / 64) * Math.PI * 8) ** 2 + (Math.random() - 0.5) * 30; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, 1, 64); }
      for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; g.fillRect(Math.random() * 64, Math.random() * 64, 2, 2); }
      mats.field = new T.MeshStandardMaterial({ map: G.tex(c), vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3 }); }
    mats.pole = new T.MeshStandardMaterial({ color: 0x858b90, roughness: 0.6, metalness: 0.25 });
    mats.lampHead = (G.lampMats && G.lampMats.head) || new T.MeshBasicMaterial({ color: 0x777777, toneMapped: false });
    mats.pool = G.lampMats && G.lampMats.pool;
  }

  // ---------------------------------------------------------------- unit geometries
  const GEO = (DS.geo = {});
  function prismGeo() { // ridge along z, base width 1 (x), height 1, depth 1, bottom at y=0
    const p = [-0.5, 0, 0.5, 0.5, 0, 0.5, 0, 1, 0.5, 0.5, 0, -0.5, -0.5, 0, -0.5, 0, 1, -0.5,
      -0.5, 0, -0.5, -0.5, 0, 0.5, 0, 1, 0.5, -0.5, 0, -0.5, 0, 1, 0.5, 0, 1, -0.5,
      0.5, 0, 0.5, 0.5, 0, -0.5, 0, 1, -0.5, 0.5, 0, 0.5, 0, 1, -0.5, 0, 1, 0.5];
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Array((p.length / 3) * 2).fill(0), 2)); g.computeVertexNormals(); return g;
  }
  function initGeos() {
    GEO.box = new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    GEO.prism = prismGeo();
    { const unit = 0.5, t = 0.02, ph = 1.0, pg = []; for (const [w, d, x, z] of [[1, t, 0, unit - t / 2], [1, t, 0, -unit + t / 2], [t, 1, unit - t / 2, 0], [t, 1, -unit + t / 2, 0]]) { const g = new T.BoxGeometry(w, ph, d); g.translate(x, ph / 2, z); pg.push(g); } GEO.parapet = G.merge(pg); }
    GEO.tank = new T.CylinderGeometry(0.78, 0.62, 0.95, 8).translate(0, 0.47, 0);
    { const lid = new T.CylinderGeometry(0.5, 0.8, 0.22, 8).translate(0, 1.05, 0); GEO.tank = G.merge([GEO.tank, lid]); }
    GEO.ac = new T.BoxGeometry(1.6, 1.0, 1.1).translate(0, 0.5, 0);
    { const pole = new T.CylinderGeometry(0.09, 0.14, 8, 6).translate(0, 4, 0), arm = new T.CylinderGeometry(0.06, 0.06, 2.6, 5).rotateX(Math.PI / 2).translate(0, 7.85, 1.2); GEO.lamp = G.merge([pole, arm]); GEO.lampHead = new T.BoxGeometry(0.5, 0.16, 0.9).translate(0, 7.8, 2.4); }
    { const pg = new T.PlaneGeometry(16, 16); pg.rotateX(-Math.PI / 2); pg.translate(0, 0.08, 2.4); GEO.pool = pg; }
    { // boteco table set: square plastic table + 4 chairs (colour from instance)
      const parts = []; const top = new T.BoxGeometry(0.8, 0.04, 0.8).translate(0, 0.72, 0); parts.push(top);
      for (const [x, z] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) parts.push(new T.BoxGeometry(0.04, 0.72, 0.04).translate(x, 0.36, z));
      for (const [x, z, r] of [[0, -0.75, 0], [0, 0.75, Math.PI], [-0.75, 0, Math.PI / 2], [0.75, 0, -Math.PI / 2]]) {
        const seat = new T.BoxGeometry(0.42, 0.04, 0.42).translate(0, 0.44, 0), back = new T.BoxGeometry(0.42, 0.42, 0.04).translate(0, 0.66, -0.2);
        const l1 = new T.BoxGeometry(0.035, 0.44, 0.035).translate(-0.18, 0.22, 0.18), l2 = l1.clone().translate(0.36, 0, 0), l3 = l1.clone().translate(0, 0, -0.36), l4 = l1.clone().translate(0.36, 0, -0.36);
        for (const g of [seat, back, l1, l2, l3, l4]) { g.rotateY(r); g.translate(x, 0, z); parts.push(g); }
      }
      GEO.table = G.merge(parts);
    }
  }

  // ---------------------------------------------------------------- geometry helpers (colored, non-indexed)
  const tmpC = new T.Color();
  function colz(g, col) {
    if (g.index) g = g.toNonIndexed();
    if (!g.attributes.uv) g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    tmpC.set(col); const n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = tmpC.r; a[i * 3 + 1] = tmpC.g; a[i * 3 + 2] = tmpC.b; }
    g.setAttribute('color', new T.BufferAttribute(a, 3)); return g;
  }
  DS.colz = colz;
  const xf = (g, x, y, z, ry = 0, rx = 0, rz = 0) => { if (rx || ry || rz) g.applyMatrix4(M4.makeRotationFromEuler(E.set(rx, ry, rz, 'YXZ'))); g.translate(x, y, z); return g; };
  // box with bottom-centre at (x,y,z)
  DS.box = (L, w, h, d, x, y, z, ry, col, rx = 0, rz = 0) => { const g = colz(new T.BoxGeometry(w, h, d).translate(0, h / 2, 0), col); if (!rx && !rz) G.Sol.box((g.userData.sol = []), x, y, z, w, h, d, ry); L.push(xf(g, x, y, z, ry, rx, rz)); return g; };
  // box with face colours [+x,-x,+y,-y,+z,-z]
  DS.box6 = (L, w, h, d, x, y, z, ry, cols) => { const g = colz(new T.BoxGeometry(w, h, d).translate(0, h / 2, 0), '#fff'), a = g.attributes.color.array; for (let f = 0; f < 6; f++) { tmpC.set(cols[f]); for (let k = 0; k < 6; k++) { const i = (f * 6 + k) * 3; a[i] = tmpC.r; a[i + 1] = tmpC.g; a[i + 2] = tmpC.b; } } G.Sol.box((g.userData.sol = []), x, y, z, w, h, d, ry); L.push(xf(g, x, y, z, ry)); return g; };
  DS.cyl = (L, rt, rb, h, seg, x, y, z, col, rx = 0, rz = 0, ry = 0, open = false) => { const g = colz(new T.CylinderGeometry(rt, rb, h, seg, 1, open).translate(0, h / 2, 0), col); if (!rx && !rz) G.Sol.cyl((g.userData.sol = []), x, y, z, rb, rt, h); L.push(xf(g, x, y, z, ry, rx, rz)); return g; };
  DS.prism = (L, w, h, d, x, y, z, ry, col) => { const g = colz(GEO.prism.clone().scale(w, h, d), col); L.push(xf(g, x, y, z, ry)); return g; };
  DS.plane = (L, w, d, x, y, z, ry, col) => { const g = colz(new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), col); L.push(xf(g, x, y, z, ry)); return g; };
  const _a = new T.Vector3(), _b = new T.Vector3(), _up = new T.Vector3();
  DS.beam = (L, ax, ay, az, bx, by, bz, t, col, round = false) => {
    _a.set(ax, ay, az); _b.set(bx, by, bz); const len = _a.distanceTo(_b); if (len < 1e-3) return;
    const g = colz(round ? new T.CylinderGeometry(t / 2, t / 2, len, 6).rotateX(Math.PI / 2).translate(0, 0, -len / 2) : new T.BoxGeometry(t, t, len).translate(0, 0, -len / 2), col);
    const dy = Math.abs(by - ay) / len; _up.set(dy > 0.99 ? 1 : 0, dy > 0.99 ? 0 : 1, 0);
    g.applyMatrix4(M4.lookAt(_a, _b, _up)); g.translate(ax, ay, az); L.push(g); return g;
  };
  DS.xf = xf;

  // ---------------------------------------------------------------- ground helpers
  // Moved districts: while a builder runs with an offset (DS.ox, DS.oz) it keeps its original coordinates; world queries,
  // colliders, pads, trees and life spots are shifted here, and its mesh groups are translated.
  DS.ox = 0; DS.oz = 0;
  DS.shifted = (ox, oz, fn) => {
    const keep = {}, names = ['terrain', 'roadAt', 'railAt', 'landSD', 'baseTerrain', 'addCol']; for (const n of names) keep[n] = G[n];
    const lists = [DS.life, DS.shopList, G.World.drinkSpots], len = lists.map((l) => l.length), nd = DS.list.length;
    for (const n of names.slice(0, 5)) { const f = keep[n]; G[n] = (x, z, a) => f(x + ox, z + oz, a); }
    G.addCol = (x0, x1, z0, z1, h, cam, y0) => keep.addCol(x0 + ox, x1 + ox, z0 + oz, z1 + oz, h, cam, y0); DS.ox = ox; DS.oz = oz;
    try { fn(); } finally {
      for (const n of names) G[n] = keep[n]; DS.ox = DS.oz = 0;
      const mv = (o) => { if (!o || typeof o !== 'object') return; if (typeof o.x === 'number') o.x += ox; if (typeof o.z === 'number') o.z += oz; if (typeof o.cx === 'number') { o.cx += ox; o.cz += oz; } for (const k of ['pile', 'drop', 'door', 'inside', 'a', 'b', 'c', 'site', 'to', 'from']) if (Array.isArray(o[k]) && o[k].length === 2 && typeof o[k][0] === 'number') { o[k][0] += ox; o[k][1] += oz; } for (const k of ['seats', 'spots']) if (Array.isArray(o[k])) o[k].forEach(mv); };
      lists.forEach((l, i) => { for (let k = len[i]; k < l.length; k++) mv(l[k]); });
      for (let k = nd; k < DS.list.length; k++) { const d = DS.list[k]; d.cx += ox; d.cz += oz; d.g.position.set(ox, 0, oz); if (d.gf) d.gf.position.set(ox, 0, oz); }
    }
  };
  const ter = (DS.ter = (x, z) => G.terrain(x, z));
  DS.footH = (x, z, w, d, ry = 0) => { // min/max terrain over a rotated footprint
    const c = Math.cos(ry), s = Math.sin(ry); let lo = 1e9, hi = -1e9;
    for (const [u, v] of [[0, 0], [-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [0, 0.5], [0, -0.5], [0.5, 0], [-0.5, 0]]) { const lx = u * w, lz = v * d, h = ter(x + lx * c + lz * s, z - lx * s + lz * c); if (h < lo) lo = h; if (h > hi) hi = h; }
    return [lo, hi];
  };
  DS.inZone = (x, z, m = 0) => { x += DS.ox; z += DS.oz; for (const zn of G.World.zones) if (x > zn.x0 - m && x < zn.x1 + m && z > zn.z0 - m && z < zn.z1 + m) return zn; return null; };
  DS.nearRoad = (x, z, extra = 3) => { const r = G.roadAt(x, z); if (r && r.d < r.o.w / 2 + extra) return true; const q = G.railAt && G.railAt(x, z); return !!(q && !q.tun && q.d < 6 + extra); };
  // draped grid (follows the terrain) for ground fills; list gets a coloured non-indexed geometry
  DS.drape = (L, cx, cz, w, d, ry, lift = 0.05, seg = 12, col = '#fff') => {
    const g = new T.PlaneGeometry(w, d, Math.max(1, Math.ceil(w / seg)), Math.max(1, Math.ceil(d / seg))).rotateX(-Math.PI / 2); g.rotateY(ry);
    const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k) + cx, z = p.getZ(k) + cz; p.setXYZ(k, x, G.terrain(x, z) + lift, z); }
    g.computeVertexNormals(); L.push(colz(g, col)); return g;
  };
  DS.solmar = (x, z) => x > -720 && x < 424 && Math.abs(z) < 720;

  // occupancy grid (2 m) to avoid overlapping placements
  const OCC = new Set(), OC = 2;
  DS.occFree = (x, z, w, d, ry = 0, pad = 0) => { x += DS.ox; z += DS.oz; const c = Math.cos(ry), s = Math.sin(ry), W = w / 2 + pad, D = d / 2 + pad;
    for (let u = -W; u <= W + 0.01; u += OC) for (let v = -D; v <= D + 0.01; v += OC) { const px = x + u * c + v * s, pz = z - u * s + v * c; if (OCC.has(Math.floor(px / OC) * 100003 + Math.floor(pz / OC))) return false; }
    return true; };
  DS.occMark = (x, z, w, d, ry = 0) => { x += DS.ox; z += DS.oz; const c = Math.cos(ry), s = Math.sin(ry);
    for (let u = -w / 2; u <= w / 2 + 0.01; u += OC * 0.7) for (let v = -d / 2; v <= d / 2 + 0.01; v += OC * 0.7) { const px = x + u * c + v * s, pz = z - u * s + v * c; OCC.add(Math.floor(px / OC) * 100003 + Math.floor(pz / OC)); } };
  DS.occHas = (x, z) => (x += DS.ox, z += DS.oz, 0) || OCC.has(Math.floor(x / OC) * 100003 + Math.floor(z / OC));

  // Explicit solid building footprints use the same oriented rectangle as the mesh.
  // The old perimeter-only AABBs left gaps at corners and no floor under the roof centre.
  // Keep the spatial hash broad phase and use the exact local-space narrow phase.
  DS.col = (x, z, w, d, ry, h, y0 = -50, cam = true) => {
    const c = G.addBox(x, z, w / 2, d / 2, ry, h, cam, y0);
    const co = Math.cos(ry), si = Math.sin(ry);
    // DS.shifted translates the addCol bounds, not G.addBox's local rotation centre.
    // Preserve the absolute centre (including near-axis rotations) for pushOut, rayCols and standY.
    if (Math.abs(co * si) > 1e-9) c.rot = { cx: x + DS.ox, cz: z + DS.oz, c: co, s: si, hw: w / 2, hd: d / 2 };
    return c;
  };

  // walkable pads (quays, sidewalks, gas-station aprons, villa terraces)
  const PADS = new Map(), PC = 64;
  DS.pad = (x, z, w, d, ry, top) => { x += DS.ox; z += DS.oz;
    const c = Math.cos(ry), s = Math.sin(ry), r = Math.hypot(w, d) / 2, p = { x, z, c, s, hw: w / 2, hd: d / 2, top };
    for (let cx = Math.floor((x - r) / PC); cx <= Math.floor((x + r) / PC); cx++) for (let cz = Math.floor((z - r) / PC); cz <= Math.floor((z + r) / PC); cz++) { const k = cx * 4096 + cz; let l = PADS.get(k); if (!l) PADS.set(k, (l = [])); l.push(p); }
  };
  const padFn = (x, z) => {
    const l = PADS.get(Math.floor(x / PC) * 4096 + Math.floor(z / PC)); if (!l) return -Infinity; let h = -Infinity;
    for (const p of l) { const dx = x - p.x, dz = z - p.z, u = dx * p.c - dz * p.s, v = dx * p.s + dz * p.c; if (Math.abs(u) <= p.hw && Math.abs(v) <= p.hd && p.top > h) h = p.top; }
    return h;
  };

  // ---------------------------------------------------------------- signs (canvas atlas)
  const SIGNS = [], SCOLS = 4, SROWS = 32;
  DS.signCell = (text, style = {}) => { let k = SIGNS.findIndex((s) => s.text === text && s.bg === (style.bg || '#b3261e')); if (k >= 0) return k; if (SIGNS.length >= SCOLS * SROWS) return 0; SIGNS.push({ text, bg: style.bg || '#b3261e', fg: style.fg || '#ffffff', bd: style.bd || null, neon: !!style.neon, sub: style.sub || '', flag: !!style.flag }); return SIGNS.length - 1; };
  DS.sign = (d, text, style, x, y, z, ry, w, h) => {
    const k = DS.signCell(text, style), u0 = (k % SCOLS) / SCOLS, v0 = 1 - (((k / SCOLS) | 0) + 1) / SROWS;
    const g = new T.PlaneGeometry(w, h), uv = g.attributes.uv; for (let a = 0; a < uv.count; a++) uv.setXY(a, u0 + uv.getX(a) / SCOLS, v0 + uv.getY(a) / SROWS);
    xf(g, x, y, z, ry); d.signs.push(g);
    DS.box(d.vc, w + 0.2, h + 0.2, 0.12, x - Math.sin(ry) * 0.07, y - h / 2 - 0.1, z - Math.cos(ry) * 0.07, ry, '#2a2a2c');
  };
  DS.flag = (d, x, y, z, ry, w) => { // Brazilian flag (both sides)
    const k = DS.signCell('__FLAG_BR', { bg: '#009c3b', flag: true }), u0 = (k % SCOLS) / SCOLS, v0 = 1 - (((k / SCOLS) | 0) + 1) / SROWS;
    for (const side of [0, Math.PI]) { const g = new T.PlaneGeometry(w, w * 0.7), uv = g.attributes.uv; for (let a = 0; a < uv.count; a++) uv.setXY(a, u0 + (side ? 1 - uv.getX(a) : uv.getX(a)) * (90 / 256) / SCOLS, v0 + uv.getY(a) / SROWS); xf(g, 0, 0, 0, side); g.translate(0, 0, side ? -0.01 : 0.01); xf(g, x, y, z, ry); d.signs.push(g); }
  };
  function drawAtlas() {
    const CW = 256, CH = 64, c = G.cv(CW * SCOLS, CH * SROWS), g = c.getContext('2d');
    g.fillStyle = '#222'; g.fillRect(0, 0, c.width, c.height);
    SIGNS.forEach((s, k) => {
      const x = (k % SCOLS) * CW, y = ((k / SCOLS) | 0) * CH;
      g.save(); g.beginPath(); g.rect(x, y, CW, CH); g.clip();
      g.fillStyle = s.bg; g.fillRect(x, y, CW, CH);
      if (s.flag) { g.fillStyle = '#009c3b'; g.fillRect(x, y, 90, CH); g.fillStyle = '#ffdf00'; g.beginPath(); g.moveTo(x + 6, y + 32); g.lineTo(x + 45, y + 5); g.lineTo(x + 84, y + 32); g.lineTo(x + 45, y + 59); g.fill(); g.fillStyle = '#002776'; g.beginPath(); g.arc(x + 45, y + 32, 15, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(x + 52, y + 46, 20, -2.6, -1.25); g.stroke(); g.restore(); return; }
      if (!s.neon) { const gr = g.createLinearGradient(0, y, 0, y + CH); gr.addColorStop(0, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(0,0,0,.25)'); g.fillStyle = gr; g.fillRect(x, y, CW, CH); }
      if (s.bd) { g.strokeStyle = s.bd; g.lineWidth = 5; g.strokeRect(x + 4, y + 4, CW - 8, CH - 8); }
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const main = s.text, sub = s.sub, fs = Math.min(sub ? 34 : 44, (CW * 1.6) / Math.max(4, main.length));
      g.font = `900 ${fs}px "Arial Black", "Barlow Condensed", Arial, sans-serif`;
      const ty = y + (sub ? CH * 0.4 : CH / 2 + 2);
      if (s.neon) { g.shadowColor = s.fg; g.shadowBlur = 16; g.fillStyle = s.fg; g.fillText(main, x + CW / 2, ty); g.shadowBlur = 0; g.fillStyle = '#fff'; g.globalAlpha = 0.75; g.fillText(main, x + CW / 2, ty); g.globalAlpha = 1; }
      else { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillText(main, x + CW / 2 + 2, ty + 2); g.fillStyle = s.fg; g.fillText(main, x + CW / 2, ty); }
      if (sub) { g.font = `bold 15px Arial, sans-serif`; g.fillStyle = s.neon ? '#fff' : s.fg; g.fillText(sub, x + CW / 2, y + CH * 0.8); }
      g.restore();
    });
    const t = G.tex(c); t.wrapS = t.wrapT = T.ClampToEdgeWrapping; t.anisotropy = Math.min(8, G.maxAniso || 1);
    mats.sign = new T.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.15, roughness: 0.5 });
  }
  G.World.shops = G.World.shops || [];
  G.World.drinkSpots = G.World.drinkSpots || [];
  DS.life = []; // spots for districts_life.js: {type:'site'|'bar'|'picnic'|'gang', ...}
  // energy-drink cooler (red fridge with a glass door); registers a pickup spot in front of it
  DS.cooler = (d, x, z, y, ry) => {
    DS.box(d.vc, 0.8, 1.7, 0.7, x, y, z, ry, '#c8102e'); DS.box(d.glass, 0.62, 1.2, 0.04, x + Math.sin(ry) * 0.36, y + 0.3, z + Math.cos(ry) * 0.36, ry, '#88ccee');
    DS.box(d.neon, 0.7, 0.18, 0.05, x + Math.sin(ry) * 0.37, y + 1.5, z + Math.cos(ry) * 0.37, ry, '#39ff14');
    G.addCol(x - 0.45, x + 0.45, z - 0.45, z + 0.45, y + 1.7, false);
    G.World.drinkSpots.push({ x: +(x + Math.sin(ry) * 1.1).toFixed(2), z: +(z + Math.cos(ry) * 1.1).toFixed(2), y: +y.toFixed(2) });
  };
  DS.shopList = G.World.shops;

  // ---------------------------------------------------------------- district object
  DS.district = (id, opt = {}) => {
    const zn = G.World.zone[id] || { x0: opt.x0, x1: opt.x1, z0: opt.z0, z1: opt.z1, name: id };
    const zq = DS.ox || DS.oz ? { ...zn, x0: zn.x0 - DS.ox, x1: zn.x1 - DS.ox, z0: zn.z0 - DS.oz, z1: zn.z1 - DS.oz } : zn, cx = (zq.x0 + zq.x1) / 2, cz = (zq.z0 + zq.z1) / 2;
    const d = { id, zn: zq, cx, cz, hide: opt.hide || 1800, farD: opt.farD || 4000, g: new T.Group(), gf: opt.far ? new T.Group() : null,
      B: [], roofs: [], tanks: [], acs: [], lamps: [], tables: [], cont: [], vc: [], vcFar: [], metal: [], metalFar: [], neon: [], glass: [], signs: [], street: [], walk: [], plain: [], fence: [], field: [], water: [] };
    d.g.name = 'district_' + id; G.scene.add(d.g); if (d.gf) { d.gf.name = 'districtFar_' + id; G.scene.add(d.gf); }
    DS.list.push(d); return d;
  };
  // building: bottom-centre x,y,z, size w (local x) d (local z) h, rotation ry, colour, style, seed
  DS.bld = (d, x, y, z, w, dd, h, ry, col, style, seedv, o = {}) => {
    const b = { x, y, z, w, d: dd, h, ry, col, st: style, seed: seedv == null ? R() : seedv, par: o.par };
    d.B.push(b); if (!o.noCol) DS.col(x, z, w, dd, ry, y + h, o.y0 != null ? o.y0 : y - 6, true);
    return b;
  };
  function fitSphere(im, extra = 0) { // world-space bounding sphere of all instances (InstancedMesh at identity)
    const a = im.instanceMatrix.array, n = im.count; if (!n) return; let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9, sm = 0;
    for (let i = 0; i < n; i++) { const o = i * 16, x = a[o + 12], y = a[o + 13], z = a[o + 14]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); sm = Math.max(sm, Math.hypot(a[o], a[o + 1], a[o + 2]), Math.hypot(a[o + 4], a[o + 5], a[o + 6]), Math.hypot(a[o + 8], a[o + 9], a[o + 10])); }
    if (!im.geometry.boundingSphere) im.geometry.computeBoundingSphere();
    const r0 = im.geometry.boundingSphere.radius + Math.hypot(im.geometry.boundingSphere.center.x, im.geometry.boundingSphere.center.y, im.geometry.boundingSphere.center.z);
    im.geometry.boundingSphere = new T.Sphere(new T.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + r0 * sm + extra);
  }
  DS.fitSphere = fitSphere;
  // generic instancer: items = [{x,y,z,ry,sx,sy,sz,col}]
  DS.instance = (parent, geo, mat, items, o = {}) => {
    if (!items.length) return null;
    const g = geo.clone(), im = new T.InstancedMesh(g, mat, items.length);
    items.forEach((it, n) => { Q.setFromAxisAngle(UP, it.ry || 0); M4.compose(V.set(it.x, it.y, it.z), Q, S3.set(it.sx || 1, it.sy || it.sx || 1, it.sz || it.sx || 1)); im.setMatrixAt(n, M4); if (it.col != null) im.setColorAt(n, C.set(it.col)); });
    if (o.colors === false && im.instanceColor) im.instanceColor = null;
    fitSphere(im); im.castShadow = !!o.shadow; im.receiveShadow = o.receive !== false; im.userData.noCull = true;
    parent.add(im); if (o.noReflect) G.noReflect.push(im); return im;
  };
  DS.mesh = (parent, geos, mat, o = {}) => {
    if (!geos.length) return null; const g = G.merge(geos); if (!g) { console.error('districts: merge failed', geos.length); return null; }
    if (o.uvWorld) { const p = g.attributes.position, uv = g.attributes.uv, nn = g.attributes.normal; for (let i = 0; i < p.count; i++) { const ny = Math.abs(nn.getY(i)); uv.setXY(i, ny > 0.5 ? p.getX(i) / o.uvWorld : (p.getX(i) + p.getZ(i)) / o.uvWorld, ny > 0.5 ? p.getZ(i) / o.uvWorld : p.getY(i) / o.uvWorld); } }
    if (!o.uvWorld && !mat.transparent) { const p0 = g.attributes.position.array.slice(); if (G.desempata(g, o.passo, o.passo && o.passo * 0.6) && o.junta) g.userData.p0 = p0; }
    g.computeBoundingSphere(); const sl = []; for (const q of geos) if (q.userData.sol) sl.push(...q.userData.sol);
    const m = new T.Mesh(g, mat); if (sl.length && !o.nosol) G.Sol.mesh(m, sl); m.castShadow = !!o.shadow; m.receiveShadow = o.receive !== false; parent.add(m); if (o.noReflect) G.noReflect.push(m); return m;
  };
  // District lamps: intact and dark heads have separate instance lists, so a
  // damaged fixture stops glowing without removing its solid fixed support.
  const LAMPS = (DS.lamps = []); let LM = null;
  function lampsUpdate(force) {
    if (!LAMPS.length) return; const c = G.camera.position;
    if (!LM) {
      const mk = (g, m, name) => { const im = new T.InstancedMesh(g, m, 700); im.count = 0; im.frustumCulled = false; im.userData.noCull = true; im.instanceMatrix.setUsage(T.DynamicDrawUsage); im.name = name; G.scene.add(im); G.noReflect.push(im); return im; };
      // city.js is not active in the new map, so its legacy lamp pool can be absent.
      if (!mats.pool) {
        const cv = G.cv(64, 64), ctx = cv.getContext('2d'), gr = ctx.createRadialGradient(32,32,0,32,32,32);
        gr.addColorStop(0,'rgba(255,245,210,.8)'); gr.addColorStop(.4,'rgba(255,233,190,.4)'); gr.addColorStop(1,'rgba(255,220,160,0)');
        ctx.fillStyle = gr; ctx.fillRect(0,0,64,64);
        mats.pool = new T.MeshBasicMaterial({ map: new T.CanvasTexture(cv), color: 0xffcb94, transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1 });
      }
      LM = { a: mk(GEO.lamp, mats.pole, 'postesDistrito'), b: mk(GEO.lampHead, mats.lampHead, 'luzDistrito'), off: mk(GEO.lampHead, new T.MeshStandardMaterial({ color:0x363a3c, roughness:.72, metalness:.12 }), 'luzDistritoApagada'), c: mk(GEO.pool, mats.pool.clone(), 'luzChaoDistrito') };
      LM.c.renderOrder = 2; LM.c.material.polygonOffsetFactor = LM.c.material.polygonOffsetUnits = -1;
      DS.lampInstances = LM;
    }
    const night = G.U.night.value;
    if (!G.lampMats) { mats.lampHead.color.setRGB(.45 + night * 3.5,.45 + night * 2.6,.45 + night * 1.6); mats.pool.opacity = night * .55; }
    LM.c.material.opacity = mats.pool.opacity * .55;
    if (!force && Math.hypot(c.x - LM.x, c.z - LM.z) < 25) return;
    LM.x = c.x; LM.z = c.z; let n = 0, lit = 0, dark = 0;
    for (const l of LAMPS) {
      if (n >= 700) break; const dx = l.x - c.x, dz = l.z - c.z; if (dx * dx + dz * dz > 122500) continue;
      Q.setFromAxisAngle(UP, l.ry || 0); M4.compose(V.set(l.x, l.y, l.z), Q, S3.set(1, 1, 1)); LM.a.setMatrixAt(n++, M4);
      if (l.off) LM.off.setMatrixAt(dark++, M4);
      else { LM.b.setMatrixAt(lit, M4); M4.compose(V.set(l.x, l.y - 0.02, l.z), Q, S3.set(1.5, 1, 1.5)); LM.c.setMatrixAt(lit++, M4); }
    }
    LM.a.count = n; LM.b.count = LM.c.count = lit; LM.off.count = dark;
    for (const im of [LM.a, LM.b, LM.c, LM.off]) im.instanceMatrix.needsUpdate = true;
  }
  DS.registerLamp = (x, y, z, ry = 0) => {
    const col = DS.col(x, z, 0.28, 0.28, ry, y + 8, y, false);
    const it = G.Rua.registerFixedLamp({ x, y, z, ry, col, r: .14, source: 'district', light: { x: x + Math.sin(ry) * 2.4, y: y + 7.72, z: z + Math.cos(ry) * 2.4 }, onOff: () => lampsUpdate(true) });
    LAMPS.push(it); return it;
  };
  // Instanced structural furniture/roof objects don't pass through Sol.mesh.
  // Register only known solid parts, in their owning visible group's coordinates.
  function finishProps(d, P, F) {
    const put = (g, x, y, z, w, h, dep, a = 0, cam = false) => {
      const p = g.position;
      return DS.col(x + p.x, z + p.z, w, dep, a, y + p.y + h, y + p.y, cam);
    };
    const local = (g, b, u, v, w, h, dep, y, a = 0) => {
      const r = b.ry || 0, co = Math.cos(r), si = Math.sin(r);
      return put(g, b.x + u * co + v * si, b.y + y, b.z - u * si + v * co, w, h, dep, r + a);
    };
    // Four narrow parapet walls, never a full box across the roof terrace.
    for (const b of d.B) if (b.par) {
      const h = b.par === true ? 1 : b.par, wx = b.w * 0.02, wz = b.d * 0.02;
      local(P, b, 0, (b.d - wz) / 2, b.w, h, wz, b.h);
      local(P, b, 0, -(b.d - wz) / 2, b.w, h, wz, b.h);
      local(P, b, (b.w - wx) / 2, 0, wx, h, b.d, b.h);
      local(P, b, -(b.w - wx) / 2, 0, wx, h, b.d, b.h);
    }
    // A low stepped convex approximation of the pitched roof (not a tall bounding cuboid).
    for (const r of d.roofs) {
      const n = Math.max(3, Math.min(12, Math.ceil(r.h / 0.3)));
      for (let i = 0; i < n; i++) {
        const step = r.h / n;
        put(F, r.x, r.y + i * step, r.z, r.w * (1 - (i + 0.5) / n), step, r.d, r.ry);
      }
    }
    for (const t of d.tanks) {
      const s = t.s || 1;
      // An octagonal tank approximated by two wide crossed boxes and the middle.
      for (const a of [0, Math.PI / 2]) put(P, t.x, t.y, t.z, 1.45 * s, 1.16 * s, 0.63 * s, a);
      put(P, t.x, t.y, t.z, 1.1 * s, 1.16 * s, 1.1 * s);
    }
    for (const t of d.acs) put(P, t.x, t.y, t.z, 1.6, 1, 1.1, t.ry);
    for (const t of d.cont) put(F, t.x, t.y, t.z, t.l, 2.59, 2.44, t.ry, true);
    for (const t of d.tables) {
      put(P, t.x, t.y, t.z, 0.8, 0.76, 0.8, t.ry);
      for (const [u, v, a] of [[0, -0.75, 0], [0, 0.75, Math.PI], [-0.75, 0, Math.PI / 2], [0.75, 0, -Math.PI / 2]]) {
        local(P, t, u, v, 0.42, 0.46, 0.42, 0, a);
      }
    }
  }
  function finish(d) {
    if (d.id[0] === 'q' && d.id !== 'quebrada') { d.vc.push(...d.metal, ...d.glass); d.metal = []; d.glass = []; }
    if (d.lamps.length) {
      const { x: ox, y: oy, z: oz } = d.g.position;
      for (const l of d.lamps) {
        const x = l.x + ox, y = l.y + oy, z = l.z + oz;
        DS.registerLamp(x, y, z, l.ry || 0);
      }
      d.lamps = [];
    }
    const P = d.g, F = d.gf || d.g;
    finishProps(d, P, F);
    if (d.B.length) {
      const geo = GEO.box.clone(), n = d.B.length, st = new Float32Array(n), sd = new Float32Array(n);
      d.B.forEach((b, i) => { st[i] = b.st; sd[i] = b.seed; });
      geo.setAttribute('aStyle', new T.InstancedBufferAttribute(st, 1)); geo.setAttribute('aSeed', new T.InstancedBufferAttribute(sd, 1));
      const im = new T.InstancedMesh(geo, mats.bld, n);
      d.B.forEach((b, i) => { Q.setFromAxisAngle(UP, b.ry); M4.compose(V.set(b.x, b.y, b.z), Q, S3.set(b.w, b.h, b.d)); im.setMatrixAt(i, M4); im.setColorAt(i, C.set(b.col)); });
      fitSphere(im); im.castShadow = im.receiveShadow = true; F.add(im); d.bldMesh = im;
      const pars = d.B.filter((b) => b.par);
      DS.instance(P, GEO.parapet, mats.prop, pars.map((b) => ({ x: b.x, y: b.y + b.h, z: b.z, ry: b.ry, sx: b.w, sy: b.par === true ? 1 : b.par, sz: b.d, col: C.set(b.col).multiplyScalar(0.82).getHex() })), { shadow: true });
    }
    DS.instance(F, GEO.prism, mats.roof, d.roofs.map((r) => ({ x: r.x, y: r.y, z: r.z, ry: r.ry, sx: r.w, sy: r.h, sz: r.d, col: r.col })), { shadow: true });
    DS.instance(P, GEO.tank, mats.prop, d.tanks.map((t) => ({ x: t.x, y: t.y, z: t.z, ry: 0, sx: t.s || 1, col: t.col || '#2f6fb0' })), { noReflect: true });
    DS.instance(P, GEO.ac, mats.prop, d.acs.map((t) => ({ x: t.x, y: t.y, z: t.z, ry: t.ry, sx: 1, col: '#9a9690' })), { noReflect: true });
    DS.instance(P, GEO.table, mats.prop, d.tables.map((t) => ({ x: t.x, y: t.y, z: t.z, ry: t.ry, sx: 1, col: t.col })), { noReflect: true });
    DS.instance(F, GEO.box, mats.cont, d.cont.map((t) => ({ x: t.x, y: t.y, z: t.z, ry: t.ry, sx: t.l, sy: 2.59, sz: 2.44, col: t.col })), { shadow: true });
    if (d.lamps.length) {
      DS.instance(P, GEO.lamp, mats.pole, d.lamps, { noReflect: true, colors: false });
      DS.instance(P, GEO.lampHead, mats.lampHead, d.lamps, { noReflect: true, colors: false });
    }
    DS.mesh(P, d.street, mats.street, {});
    DS.mesh(P, d.walk, mats.walk, { uvWorld: 4 });
    DS.mesh(P, d.plain, mats.plain, { uvWorld: 16 });
    DS.mesh(P, d.vc, mats.vc, { shadow: true, junta: 1 });
    DS.mesh(F, d.vcFar, mats.vc, { shadow: true, junta: 1 });
    DS.mesh(P, d.metal, mats.metal, { shadow: true, junta: 1 });
    DS.mesh(F, d.metalFar, mats.metal, { shadow: true, junta: 1 });
    DS.mesh(P, d.glass, mats.glass, { junta: 1 });
    DS.mesh(P, d.neon, mats.neon, { noReflect: false, junta: 1 });
    DS.mesh(P, d.fence, mats.fence, { noReflect: true, junta: 1 });
    DS.mesh(P, d.field, mats.field, {});
    DS.mesh(P, d.water, mats.water, {});
    if (d.signs.length) DS.mesh(P, d.signs, mats.sign, { noReflect: true, junta: 1 }).userData.cima = 1;
    { const J = P.children.concat(F && F !== P ? F.children : []).filter((m) => m.isMesh && !m.isInstancedMesh && m.material && !m.material.transparent && !m.material.polygonOffset && (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) < 180000); G.desempataJuntos(J); }
  }

  // ---------------------------------------------------------------- shared district features
  // shop front: sign over the door, awning, tables for bars; registers on the map list
  const SHOP_STYLE = { bar: { bg: '#c8102e', fg: '#fff8e0', bd: '#ffd23f' }, conv: { bg: '#0b5394', fg: '#ffffff', bd: '#ffffff' }, gun: { bg: '#1c1c1c', fg: '#ff3b30', bd: '#ff3b30' }, oficina: { bg: '#f2b705', fg: '#1a1a1a', bd: '#1a1a1a' }, gas: { bg: '#0a7d3b', fg: '#ffffff', bd: '#ffd200' }, lanche: { bg: '#e8701a', fg: '#ffffff', bd: '#fff3c4' } };
  DS.shopStyle = SHOP_STYLE;
  // (x,z) = middle of the facade at ground, ry = facing (outward normal = (sin ry, cos ry)), y = floor height
  DS.shop = (d, type, name, x, z, y, ry, o = {}) => {
    const nx = Math.sin(ry), nz = Math.cos(ry), st = SHOP_STYLE[type];
    // flat concrete slab in front of the shop (tables, cooler, counter) with a skirt down to the terrain
    if (type === 'bar') { let rows = Math.ceil((o.tables || 4) / 3); while (rows > 1 && DS.nearRoad(x + nx * (2.4 + 1.9 * rows), z + nz * (2.4 + 1.9 * rows), 0.5)) rows--; o.tables = Math.min(o.tables || 4, rows * 3); }
    { const gIn = o.groundY != null ? o.groundY : y, depth = type === 'bar' ? 1.9 + 1.9 * Math.ceil((o.tables || 4) / 3) : 2.6, sw = (o.w || 6.4) + 3.4, scx = x + nx * depth / 2, scz = z + nz * depth / 2;
      const [lo, hi] = DS.footH(scx, scz, sw, depth, ry), top = Math.max(hi + 0.05, gIn + 0.02);
      DS.box(d.walk, sw, top - lo + 0.8, depth, scx, lo - 0.8, scz, ry, '#fff'); DS.pad(scx, scz, sw, depth, ry, top);
      if (top - lo > 0.7) DS.col(scx, scz, sw, depth, ry, top - 0.55, lo - 3, false);
      o.groundY = top; }
    const sub = o.sub || { bar: 'CERVEJA GELADA • PETISCOS', conv: 'ABERTO 24 HORAS', gun: 'CAÇA • TIRO • MUNIÇÃO', oficina: 'MECÂNICA • FUNILARIA • PNEUS', gas: 'GASOLINA • ÁLCOOL • DIESEL', lanche: 'SALGADOS • PASTEL • SUCO' }[type];
    DS.sign(d, name, { ...st, sub }, x + nx * 0.25, y + 4.1, z + nz * 0.25, ry, o.w || 6.4, (o.w || 6.4) / 4);
    // awning
    const aw = colz(new T.BoxGeometry(o.w || 6.4, 0.08, 1.8).rotateX(0.3).translate(0, 3.0, 0.9), o.awn || ({ bar: '#c8102e', conv: '#0b5394', gun: '#333333', oficina: '#f2b705', gas: '#0a7d3b', lanche: '#e8701a' }[type]));
    d.vc.push(xf(aw, x, y, z, ry));
    if (type === 'bar') { // plastic tables on the sidewalk
      const tx = Math.cos(ry), tz = -Math.sin(ry), col = pick(['#d81e05', '#f2c200', '#f2c200', '#e9e9e4']), gy = o.groundY;
      const spot = { type: 'bar', seats: [], x, z };
      for (let k = 0; k < (o.tables || 4); k++) {
        const off = -2.8 + (k % 3) * 2.4 + (R() - 0.5) * 0.3, dep = 1.6 + ((k / 3) | 0) * 1.9, px = x + tx * off + nx * dep, pz = z + tz * off + nz * dep, tr = ry + (R() - 0.5) * 0.3;
        d.tables.push({ x: px, y: gy, z: pz, ry: tr, col });
        const chairs = [[0, -0.75, 0], [0, 0.75, Math.PI], [-0.75, 0, Math.PI / 2], [0.75, 0, -Math.PI / 2]].sort(() => R() - 0.5).slice(0, 2 + (R() < 0.5 ? 1 : 0));
        for (const [cx, cz, cr] of chairs) spot.seats.push({ x: px + cx * Math.cos(tr) + cz * Math.sin(tr), z: pz - cx * Math.sin(tr) + cz * Math.cos(tr), y: gy + 0.44, h: tr + cr, smoke: R() < 0.35 });
        G.addCol(px - 0.42, px + 0.42, pz - 0.42, pz + 0.42, gy + 0.75, false);
      }
      DS.life.push(spot);
      DS.cooler(d, x + tx * 3.8 + nx * 0.8, z + tz * 3.8 + nz * 0.8, gy, ry);
    }
    if (type === 'conv' || type === 'lanche') DS.cooler(d, x - Math.cos(ry) * 3.6 + nx * 0.8, z + Math.sin(ry) * 3.6 + nz * 0.8, o.groundY, ry);
    if (type === 'gun') { // barred door + bars on the window
      for (let k = -3; k <= 3; k++) DS.box(d.metal, 0.05, 2.4, 0.05, x + Math.cos(ry) * k * 0.35 + nx * 0.12, y + 0.2, z - Math.sin(ry) * k * 0.35 + nz * 0.12, ry, '#202020');
    }
    if (type === 'oficina') { // tyres stacked outside
      for (let k = 0; k < 4; k++) DS.cyl(d.vc, 0.36, 0.36, 0.26, 10, x + Math.cos(ry) * (2.8 + (k % 2) * 0.8) + nx * 1.5, o.groundY + ((k / 2) | 0) * 0.27, z - Math.sin(ry) * (2.8 + (k % 2) * 0.8) + nz * 1.5, '#1a1a1a');
    }
    DS.shopList.push({ type, name, x: +(x + nx * 3).toFixed(1), z: +(z + nz * 3).toFixed(1), district: d.id });
  };
  DS.lamp = (d, x, z, ry, y) => d.lamps.push({ x, y: y == null ? ter(x, z) : y, z, ry });
  // street segment (draped ribbon) from a to b, width w; kind 'seg' uses lane UVs, 'x' uses the intersection patch
  DS.street = (d, ax, az, bx, bz, w, o = {}) => {
    const L = Math.hypot(bx - ax, bz - az); if (L < 0.5) return; const n = Math.max(1, Math.ceil(L / (o.step || 10))), ux = (bx - ax) / L, uz = (bz - az) / L, px = -uz, pz = ux;
    const pos = [], uv = [], idx = []; let keep = 0;
    for (let i = 0; i <= n; i++) {
      const t = i / n, cx = ax + (bx - ax) * t, cz = az + (bz - az) * t;
      for (const s of [-1, 1]) { const x = cx + px * s * w / 2, z = cz + pz * s * w / 2; pos.push(x, (o.y != null ? o.y : ter(x, z)) + (o.lift || 0.1), z); uv.push(o.cross ? (s < 0 ? 0.5 : 1) : (s < 0 ? 0 : 0.5), o.cross ? t : (t * L) / 16); }
      if (i < n) { const mx = cx + ux * L / n / 2, mz = cz + uz * L / n / 2; if (o.skipRoads === false || !DS.nearRoad(mx, mz, 2)) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); keep++; } }
    }
    if (!keep) return;
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    if (g.attributes.normal.getY(idx[0]) < 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
    d.street.push(g.toNonIndexed());
  };

  // ---------------------------------------------------------------- vegetation
  // kinds: 0 broadleaf, 1 palm, 2 pine, 3 cactus, 4 shrub, 5 rock
  const VEG = { x: [], z: [], y: [], s: [], r: [], k: [], c: [] };
  DS.tree = (kind, x, z, s = 1, col = null, y = null) => { VEG.x.push(x + DS.ox); VEG.z.push(z + DS.oz); VEG.y.push(y == null ? ter(x, z) - 0.15 : y); VEG.s.push(s); VEG.r.push(R() * 6.283); VEG.k.push(kind); VEG.c.push(col == null ? -1 : new T.Color(col).getHex()); };
  function vcolor(g, fn) { g = colz(g, '#fff'); const p = g.attributes.position, a = g.attributes.color.array; for (let i = 0; i < p.count; i++) { fn(p.getX(i), p.getY(i), p.getZ(i), tmpC); a[i * 3] = tmpC.r; a[i * 3 + 1] = tmpC.g; a[i * 3 + 2] = tmpC.b; } return g; }
  function blob(det, sx, sy, sz, y, jit, seedo) { const g = new T.IcosahedronGeometry(1, det), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), yy = p.getY(i), z = p.getZ(i), k = 1 + (G.noise(x * 2.1 + seedo, z * 2.1 + yy * 3) - 0.5) * jit; p.setXYZ(i, x * k * sx, yy * k * sy + y, z * k * sz); } return g; }
  function vegGeos() {
    const trunkC = (c) => c.set('#5a4330');
    const broad = G.merge([
      vcolor(new T.CylinderGeometry(0.17, 0.3, 4.4, 5, 1, true).translate(0, 2.2, 0), (x, y, z, c) => trunkC(c)),
      vcolor(blob(1, 2.7, 2.1, 2.7, 5.4, 0.5, 1), (x, y, z, c) => c.setRGB(0.16, 0.3, 0.1).multiplyScalar(0.75 + 0.5 * G.clamp((y - 3.8) / 3.5, 0, 1))),
      vcolor(blob(0, 1.7, 1.4, 1.7, 0, 0.4, 7).translate(1.3, 6.6, 0.7), (x, y, z, c) => c.setRGB(0.2, 0.36, 0.12)),
    ]);
    const pine = G.merge([
      vcolor(new T.CylinderGeometry(0.14, 0.27, 3.2, 5, 1, true).translate(0, 1.6, 0), (x, y, z, c) => trunkC(c)),
      vcolor(new T.CylinderGeometry(0, 2.3, 4.2, 7, 1, true).translate(0, 4.1, 0), (x, y, z, c) => c.setRGB(0.08, 0.2, 0.1).multiplyScalar(0.7 + 0.12 * y / 3)),
      vcolor(new T.CylinderGeometry(0, 1.75, 3.7, 7, 1, true).translate(0, 6.3, 0), (x, y, z, c) => c.setRGB(0.09, 0.22, 0.11).multiplyScalar(0.7 + 0.1 * y / 3)),
      vcolor(new T.CylinderGeometry(0, 1.15, 3.1, 7, 1, true).translate(0, 8.4, 0), (x, y, z, c) => c.setRGB(0.1, 0.25, 0.12)),
    ]);
    // palm: bent trunk + 8 drooping fronds
    const tr = new T.CylinderGeometry(0.15, 0.25, 9, 5, 4, true).translate(0, 4.5, 0); { const p = tr.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + 0.018 * y * y); } }
    const fr = []; for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + (k % 2) * 0.2, L = 4.2 + (k % 3) * 0.4, pos = [], segs = 3;
      for (let s = 0; s <= segs; s++) { const t = s / segs, r = t * L, y = 9 + 0.9 * t - 2.6 * t * t, wdt = 0.75 * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.08)); pos.push([r, y, wdt]); }
      const verts = []; for (let s = 0; s < segs; s++) { const [r0, y0, w0] = pos[s], [r1, y1, w1] = pos[s + 1]; verts.push(r0, y0, -w0, r1, y1, -w1, r0, y0, w0, r0, y0, w0, r1, y1, -w1, r1, y1, w1); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(verts, 3)); g.computeVertexNormals(); g.rotateY(a); g.translate(0.018 * 81, 0, 0); fr.push(vcolor(g, (x, y, z, c) => c.setRGB(0.17, 0.32, 0.1).multiplyScalar(0.8 + 0.25 * G.clamp((y - 7) / 3, 0, 1))));
    }
    const palm = G.merge([vcolor(tr, (x, y, z, c) => c.set('#7d6a52').multiplyScalar(0.85 + 0.15 * Math.sin(y * 6))), ...fr]);
    const cactus = G.merge([
      vcolor(new T.CylinderGeometry(0.26, 0.32, 4.6, 6).translate(0, 2.3, 0), (x, y, z, c) => c.setRGB(0.22, 0.34, 0.2)),
      vcolor(new T.CylinderGeometry(0.17, 0.17, 1.0, 6).rotateZ(Math.PI / 2).translate(0.6, 2.0, 0), (x, y, z, c) => c.setRGB(0.22, 0.34, 0.2)),
      vcolor(new T.CylinderGeometry(0.16, 0.18, 1.9, 6).translate(1.05, 2.9, 0), (x, y, z, c) => c.setRGB(0.24, 0.36, 0.21)),
      vcolor(new T.CylinderGeometry(0.15, 0.15, 0.8, 6).rotateZ(Math.PI / 2).translate(-0.5, 2.8, 0), (x, y, z, c) => c.setRGB(0.22, 0.34, 0.2)),
      vcolor(new T.CylinderGeometry(0.14, 0.16, 1.4, 6).translate(-0.85, 3.4, 0), (x, y, z, c) => c.setRGB(0.24, 0.36, 0.21)),
    ]);
    const shrub = vcolor(blob(1, 1.3, 0.85, 1.3, 0.55, 0.6, 3), (x, y, z, c) => c.setRGB(0.18, 0.3, 0.11).multiplyScalar(0.7 + 0.35 * y));
    const rock = vcolor((() => { const g = new T.DodecahedronGeometry(1, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.75 + 0.5 * G.noise(p.getX(i) * 3 + 1, p.getZ(i) * 3 + p.getY(i)); p.setXYZ(i, p.getX(i) * k * 1.4, p.getY(i) * k * 0.8 + 0.25, p.getZ(i) * k * 1.1); } return g; })(), (x, y, z, c) => c.setRGB(0.42, 0.4, 0.37).multiplyScalar(0.8 + 0.2 * y));
    const far = new T.OctahedronGeometry(1, 0);
    return [broad, palm, pine, cactus, shrub, rock, far];
  }
  // wind sway: displacement grows with height above the trunk base, phase from the instance position
  function windify(m, amt, palm) {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = G.U.time;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #else
        vec3 ip = vec3(0.0);
        #endif
        float hgt = max(position.y - 1.2, 0.0);
        float ph = uTime * 1.25 + ip.x * 0.071 + ip.z * 0.053;
        float gust = 0.6 + 0.4 * sin(uTime * 0.31 + ip.x * 0.004);
        float sw = hgt * hgt * 0.0042 * ${amt.toFixed(2)} * gust;
        transformed.x += sw * (sin(ph) + 0.35 * sin(ph * 2.3 + 1.0));
        transformed.z += sw * 0.6 * cos(ph * 0.83 + 0.5);
        ${palm ? 'float fr = smoothstep(7.5, 9.5, position.y) * length(position.xz); transformed.y += fr * 0.05 * sin(uTime * 2.6 + ip.x + position.x * 1.7) * gust; transformed.x += fr * 0.03 * sin(uTime * 2.1 + ip.z + position.z);' : ''}
        `);
    };
    m.customProgramCacheKey = () => 'wind' + amt + (palm ? 'p' : '');
    return m;
  }
  function scatter() { // trees: the Serra, river banks, islands, palms along the beaches (parks and gardens plant their own)
    const B = G.World.bounds, W = G.World, STEP = 13, t0 = performance.now();
    for (let z = B.z0; z < B.z1; z += STEP) for (let x = -3200; x < B.x1; x += STEP) {
      const px = x + (R() - 0.5) * STEP * 0.9, pz = z + (R() - 0.5) * STEP * 0.9, sd = G.landSD(px, pz); if (sd < 26) continue;
      if (px > 380 && Math.abs(pz) < 1010 || DS.solmar(px, pz) || Math.hypot(px - G.LIGHTHOUSE.x, pz - G.LIGHTHOUSE.z) < 160) continue;
      const mr = W.mountR(px, pz), rd = W.riverD(px, pz), key = px > 640; let kind = -1, u = R(), s = 1, col = null;
      if (mr < 1.05) { if (R() > 0.42 || G.roadInfo(px, pz).d < 11 || Math.hypot(px - G.VILLAGE.x, pz - G.VILLAGE.z) < G.VILLAGE.r + 6) continue; kind = mr < 0.5 ? (u < 0.62 ? 2 : u < 0.85 ? 0 : 5) : u < 0.3 ? 2 : u < 0.8 ? 0 : u < 0.93 ? 4 : 5; }
      else if (rd < 60 && rd > 46) { if (R() > 0.5) continue; kind = u < 0.6 ? 0 : u < 0.8 ? 1 : 4; }
      else if (key) { if (R() > 0.22) continue; kind = u < 0.7 ? 1 : 4; }
      else if (sd > 88 && sd < 112) { if (R() > 0.16) continue; kind = 1; }
      else continue;
      if (DS.nearRoad(px, pz, 3.5) || DS.occHas(px, pz)) continue; const h = ter(px, pz); if (h < G.WL + 0.35) continue;
      if (kind === 0) col = C.setHSL(0.22 + R() * 0.1, 0.35 + R() * 0.25, 0.42 + R() * 0.16).getHex(); else if (kind === 4) col = C.setHSL(0.24 + R() * 0.08, 0.4, 0.45 + R() * 0.15).getHex();
      s = kind === 5 ? 0.5 + R() * 1.2 : kind === 4 ? 0.6 + R() * 0.7 : 0.75 + R() * 0.55; DS.tree(kind, px, pz, s, col, kind === 5 ? h - 0.4 : h - 0.15);
    }
    DS.vegBuildMs = performance.now() - t0;
  }
  const VS = { meshes: [], cap: [], lastX: 1e9, lastZ: 1e9, lastFX: 1e9, lastFZ: 1e9, t: 0 };
  function buildVeg() {
    const n = VEG.x.length, geos = vegGeos();
    // collider for trunks (not shrubs / small rocks)
    for (let i = 0; i < n; i++) { const k = VEG.k[i], s = VEG.s[i]; if (k <= 3) { const r = (k === 3 ? 0.35 : 0.3) * s; G.addCol(VEG.x[i] - r, VEG.x[i] + r, VEG.z[i] - r, VEG.z[i] + r, VEG.y[i] + 4, false); } else if (k === 5 && s > 1.2) { const r = 1.1 * s; G.addCol(VEG.x[i] - r, VEG.x[i] + r, VEG.z[i] - r * 0.8, VEG.z[i] + r * 0.8, VEG.y[i] + 0.8 * s, false); } }
    // per-item matrices
    const mat = new Float32Array(n * 16), far = new Float32Array(n * 16), col = new Float32Array(n * 3);
    const defCol = [0xffffff, 0xffffff, 0xffffff, 0xffffff, 0xffffff, 0xbfb6aa];
    const farCol = [[0.16, 0.27, 0.1], [0.2, 0.3, 0.12], [0.08, 0.18, 0.09], [0.2, 0.3, 0.18], [0.2, 0.3, 0.12], [0.4, 0.38, 0.35]];
    const farCol2 = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const s = VEG.s[i], k = VEG.k[i];
      Q.setFromAxisAngle(UP, VEG.r[i]); M4.compose(V.set(VEG.x[i], VEG.y[i], VEG.z[i]), Q, S3.set(s, s * (k === 5 ? 1 : 0.9 + ((i * 7919) % 100) / 400), s)); M4.toArray(mat, i * 16);
      // far blob: crown only
      const fs = k === 0 ? [2.9, 2.5, 2.9, 5.6] : k === 1 ? [3.2, 1.2, 3.2, 8.6] : k === 2 ? [1.9, 4.6, 1.9, 5.2] : k === 3 ? [0.5, 2.3, 0.5, 2.3] : [1.2, 0.7, 1.2, 0.5];
      far.set([fs[0] * s, 0, 0, 0, 0, fs[1] * s, 0, 0, 0, 0, fs[2] * s, 0, VEG.x[i], VEG.y[i] + fs[3] * s, VEG.z[i], 1], i * 16);
      C.setHex(VEG.c[i] >= 0 ? VEG.c[i] : defCol[k]); col[i * 3] = C.r; col[i * 3 + 1] = C.g; col[i * 3 + 2] = C.b;
      const fc = farCol[k], tint = VEG.c[i] >= 0 ? C : null; farCol2[i * 3] = fc[0] * (tint ? tint.r * 1.6 : 1); farCol2[i * 3 + 1] = fc[1] * (tint ? tint.g * 1.4 : 1); farCol2[i * 3 + 2] = fc[2] * (tint ? tint.b * 1.6 : 1);
    }
    // spatial grid (200 m cells)
    const CS = 200, grid = new Map();
    for (let i = 0; i < n; i++) { const key = Math.floor(VEG.x[i] / CS) * 4096 + Math.floor(VEG.z[i] / CS); let l = grid.get(key); if (!l) grid.set(key, (l = [])); l.push(i); }
    const vm = windify(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }), 1, false), vmD = windify(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: T.DoubleSide }), 1, true);
    const farM = windify(new T.MeshStandardMaterial({ roughness: 1, flatShading: true }), 0.5, false);
    const mk = (geo, m, cap, shadow) => { const im = new T.InstancedMesh(geo, m, cap); im.count = 0; im.frustumCulled = false; im.instanceMatrix.setUsage(T.DynamicDrawUsage); im.setColorAt(0, C.set(0xffffff)); im.instanceColor.setUsage(T.DynamicDrawUsage); im.castShadow = shadow; im.receiveShadow = true; im.userData.noCull = true; G.scene.add(im); return im; };
    const counts = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < n; i++) counts[VEG.k[i]]++;
    const tiers = [];
    for (let k = 0; k < 6; k++) {
      const m = k === 1 ? vmD : vm;
      const shadowT = k <= 3 ? mk(geos[k], m, Math.min(counts[k], 700) || 1, true) : null;
      const nearT = mk(geos[k], m, Math.min(counts[k], 9000) || 1, false);
      tiers.push({ k, shadowT, nearT });
      G.noReflect.push(nearT);
    }
    const farT = mk(geos[6], farM, Math.min(n, 30000) || 1, false); G.noReflect.push(farT);
    Object.assign(VS, { n, mat, far, col, farCol2, grid, CS, tiers, farT });
    DS.vegCount = n; DS.vegCounts = counts;
  }
  const R_SH = 110, R_NEAR = [620, 560, 640, 420, 300, 260], R_FAR = 2700;
  function updateVeg(force) {
    if (!VS.n) return; const cp = G.camera.position, cx = cp.x, cz = cp.z;
    const movedNear = Math.hypot(cx - VS.lastX, cz - VS.lastZ) > 18, movedFar = Math.hypot(cx - VS.lastFX, cz - VS.lastFZ) > 90;
    if (!force && !movedNear && !movedFar) return;
    const { grid, CS, mat, far, col, farCol2, tiers, farT } = VS;
    const cnt = tiers.map(() => [0, 0]); let fc = 0;
    const rMax = movedFar || force ? R_FAR : 660, c0x = Math.floor((cx - rMax) / CS), c1x = Math.floor((cx + rMax) / CS), c0z = Math.floor((cz - rMax) / CS), c1z = Math.floor((cz + rMax) / CS);
    const doFar = movedFar || force;
    const fA = farT.instanceMatrix.array, fC = farT.instanceColor.array, farCap = farT.instanceMatrix.count;
    for (let gx = c0x; gx <= c1x; gx++) for (let gz = c0z; gz <= c1z; gz++) {
      const l = grid.get(gx * 4096 + gz); if (!l) continue;
      for (const i of l) {
        const k = VEG.k[i], dx = VEG.x[i] - cx, dz = VEG.z[i] - cz, d2 = dx * dx + dz * dz, rn = R_NEAR[k];
        if (d2 < rn * rn) {
          const t = tiers[k], sh = t.shadowT && d2 < R_SH * R_SH, im = sh ? t.shadowT : t.nearT, c = cnt[k], ci = sh ? 0 : 1;
          if (c[ci] < im.instanceMatrix.count) { im.instanceMatrix.array.set(mat.subarray(i * 16, i * 16 + 16), c[ci] * 16); im.instanceColor.array.set(col.subarray(i * 3, i * 3 + 3), c[ci] * 3); c[ci]++; }
        } else if (doFar && k <= 3 && d2 < R_FAR * R_FAR && fc < farCap) { fA.set(far.subarray(i * 16, i * 16 + 16), fc * 16); fC.set(farCol2.subarray(i * 3, i * 3 + 3), fc * 3); fc++; }
      }
    }
    tiers.forEach((t, k) => { for (const [im, c] of [[t.shadowT, cnt[k][0]], [t.nearT, cnt[k][1]]]) { if (!im) continue; im.count = c; im.visible = c > 0; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; } });
    VS.lastX = cx; VS.lastZ = cz;
    if (doFar) { farT.count = fc; farT.visible = fc > 0; farT.instanceMatrix.needsUpdate = true; farT.instanceColor.needsUpdate = true; VS.lastFX = cx; VS.lastFZ = cz; }
  }
  DS.updateVeg = updateVeg;

  // ---------------------------------------------------------------- module
  G.register({
    name: 'districts', label: 'Construindo as outras cidades…',
    async init(progress) {
      if (new URLSearchParams(location.search).get('nodistricts')) { DS.off = true; return; }
      initMats(); initGeos();
      G.heightFns.push(padFn);
      const step = () => new Promise((r) => setTimeout(r, 0));
      const t0 = performance.now(); DS.times = {};
      for (let i = 0; i < DS.builders.length; i++) {
        const b = DS.builders[i], t1 = performance.now();
        try { const q = G.World.zone[b.name]; if (b.off) continue; if (q && q.ox != null) DS.shifted(q.ox, q.oz, b.fn); else b.fn(); } catch (e) { console.error('districts: builder ' + b.name + ' failed', e); }
        DS.times[b.name] = Math.round(performance.now() - t1);
        if (progress) progress((i + 1) / (DS.builders.length + 2), b.label || 'Construindo…');
        await step();
      }
      const t2 = performance.now(); if (!G.World.nova) scatter(); DS.times.scatter = Math.round(performance.now() - t2);
      drawAtlas();
      for (const d of DS.list) { try { finish(d); } catch (e) { console.error('districts: finish ' + d.id, e); } }
      buildVeg(); updateVeg(true);
      DS.times.total = Math.round(performance.now() - t0);
      this._t = 0;
    },
    update(dt) {
      if (DS.off) return;
      updateVeg(false); lampsUpdate();
      this._t = (this._t || 0) - dt; if (this._t > 0) return; this._t = 0.25;
      const c = G.camera.position;
      for (const d of DS.list) {
        const dist = Math.hypot(c.x - d.cx, c.z - d.cz);
        d.g.visible = dist < d.hide; if (d.gf) d.gf.visible = dist < d.farD;
      }
    },
    onTime(p) {
      const n = p.night;
      if (mats.sign) mats.sign.emissiveIntensity = 0.12 + n * 1.1;
      if (mats.neon) mats.neon.color.setScalar(0.45 + n * 1.5);
      if (mats.water) mats.water.emissiveIntensity = 0.3 + n * 1.2;
    },
  });
})();

// ============================================================================
// SOLMAR CITY — skytraffic.js (owner: Agente Céu)
// Air traffic over the city:
//  * 3 twin-engine airliners (A320-class, canvas-atlas liveries, 1 draw call each):
//    - 2 on high crossing routes with twin contrails (camera-facing ribbons that
//      spread, drift with the wind and fade),
//    - 1 on the approach / departure line of "Aeroporto da Serra" (west, behind
//      the hills): gear down, landing lights + light beam at night, low over the city.
//  * Piper-style banner tow plane along the beach with a waving Portuguese ad banner.
//  * 2 AS350 "Esquilo" helicopters: Polícia Militar "ÁGUIA" (searchlight at night,
//    circles the player when wanted: reads G.wanted) and TV SOLMAR news heli (pier/beach).
//  * Nav lights (red/green/white), double-flash strobes, red beacons — one Points
//    draw call per aircraft, sized in pixels so they read at any distance at night.
//  * Web Audio (lazy, needs G.AC): jet roar + whine, prop buzz, rotor chop; distance
//    attenuation, air absorption (lowpass), stereo pan, speed-of-sound delay + doppler.
// Test: ?planetest=jet|gear|prop|heli|news&planed=60&planeh=90 puts that aircraft in
// front of the fixed camera (harness only, harmless).
// ============================================================================
(function () {
  const G = window.G, T = G.T;
  const QS = new URLSearchParams(location.search);
  const TEST = QS.get('planetest');
  const TD = +(QS.get('planed') || 60), TH = (+(QS.get('planeh') || 90) * Math.PI) / 180;
  const D2R = Math.PI / 180, TAU = Math.PI * 2;
  const R = Math.random;
  const V = () => new T.Vector3();
  const camPos = V(), tA = V(), tB = V(), tC = V();
  const SH = { uTime: { value: 0 }, uDay: { value: 1 }, uPx: { value: 1000 } }; // shared light uniforms
  let night = 0, nightK = 0; // nightK = how much "lights" matter (sunset counts a bit)
  const AIR = []; // every aircraft {g, pos, vel, snd, ...}

  // ------------------------------------------------------------------ helpers
  function setUV(g, u, v) { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, u, v); return g; }
  function mapUV(g, fn) { const p = g.attributes.position, a = g.attributes.uv; for (let i = 0; i < a.count; i++) { const r = fn(p.getX(i), p.getY(i), p.getZ(i), a.getX(i), a.getY(i)); a.setXY(i, r[0], r[1]); } return g; }
  function editPos(g, fn) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const r = fn(p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, r[0], r[1], r[2]); } g.computeVertexNormals(); return g; }
  function prep(g) { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); return g; }
  function mirrorX(g) {
    g = prep(g.clone()); g.scale(-1, 1, 1);
    for (const k of Object.keys(g.attributes)) { const a = g.attributes[k], s = a.itemSize, arr = a.array;
      for (let i = 0; i < a.count; i += 3) for (let c = 0; c < s; c++) { const p = (i + 1) * s + c, q = (i + 2) * s + c, t = arr[p]; arr[p] = arr[q]; arr[q] = t; } }
    return g;
  }
  function merge(list) { return T.BufferGeometryUtils.mergeBufferGeometries(list.map(prep), false); }
  // planform slab: pts [[x,z]] in the x-z plane, extruded downward (y from -depth to 0)
  function slab(pts, depth) { const g = new T.ExtrudeGeometry(new T.Shape(pts.map(([x, z]) => new T.Vector2(x, z))), { depth, bevelEnabled: false }); g.rotateX(Math.PI / 2); return g; }
  // vertical fin: pts [[z,y]] in the z-y plane, thickness centered on x=0
  function fin(pts, depth) { const g = new T.ExtrudeGeometry(new T.Shape(pts.map(([z, y]) => new T.Vector2(z, y))), { depth, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(depth / 2, 0, 0); return g; }
  function strut(a, b, r, seg = 6) { const d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); const g = new T.CylinderGeometry(r, r, L, seg, 1, true);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return g; }
  function vcol(g, fn) { const p = g.attributes.position, n = p.count, a = new Float32Array(n * 3), c = new T.Color();
    for (let i = 0; i < n; i++) { c.set(fn(p.getX(i), p.getY(i), p.getZ(i))); c.convertSRGBToLinear(); a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new T.BufferAttribute(a, 3)); return g; }
  const ensureUV = (g) => { if (!g.attributes.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; };
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // ------------------------------------------------------------------ light points (nav / strobe / beacon / landing)
  // kind: 0 steady nav, 1 strobe (double flash), 2 red beacon, 3 landing (directional, uLand)
  function makeLights(list) {
    const n = list.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), inf = new Float32Array(n * 3);
    list.forEach(([x, y, z, hex, kind, size, ph], i) => { pos.set([x, y, z], i * 3); const c = new T.Color(hex); col.set([c.r, c.g, c.b], i * 3); inf.set([kind, size, ph || 0], i * 3); });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aCol', new T.BufferAttribute(col, 3)); g.setAttribute('aInfo', new T.BufferAttribute(inf, 3));
    const m = new T.ShaderMaterial({
      uniforms: { uTime: SH.uTime, uDay: SH.uDay, uPx: SH.uPx, uLand: { value: 0 }, uFwd: { value: new T.Vector3(0, 0, 1) } },
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false,
      vertexShader: `attribute vec3 aCol; attribute vec3 aInfo; uniform float uTime, uDay, uPx, uLand; uniform vec3 uFwd; varying vec3 vC; varying float vI;
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); float k = aInfo.x, I = 1.0;
          if (k < 0.5) I = mix(1.0, 0.16, uDay);
          else if (k < 1.5) { float c = mod(uTime + aInfo.z, 1.3); I = (step(c, 0.05) + step(0.17, c) * step(c, 0.22)) * mix(1.7, 1.15, uDay); }
          else if (k < 2.5) { float c = mod(uTime + aInfo.z, 1.05); I = smoothstep(0.0, 0.03, c) * (1.0 - smoothstep(0.07, 0.16, c)) * mix(1.3, 0.45, uDay); }
          else { vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz; float f = max(dot(uFwd, normalize(cameraPosition - wp)), 0.0); I = uLand * (0.35 + 3.0 * pow(f, 8.0)) * mix(1.0, 0.6, uDay); }
          vI = I; vC = aCol;
          float px = aInfo.y * uPx / max(-mv.z, 1.0);
          gl_PointSize = I < 0.01 ? 0.0 : clamp(px * (0.75 + 0.25 * min(I, 2.0)), 2.2, 110.0);
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC; varying float vI;
        void main(){ if (vI < 0.01) discard; float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard;
          float a = pow(1.0 - r, 2.2), core = smoothstep(0.32, 0.0, r);
          gl_FragColor = vec4(vC * (a * 0.9 + core * 1.8) * min(vI, 3.0), 1.0); }`,
    });
    const p = new T.Points(g, m); p.frustumCulled = false; p.renderOrder = 5; return p;
  }

  // ------------------------------------------------------------------ AIRLINER (A320-class)
  const FL = 37.6, FR = 1.98, ZN = 18.8;
  const fr = (z) => z > 13.3 ? FR * Math.pow(Math.max(0, 1 - Math.pow(1 - (ZN - z) / 5.5, 2)), 0.55) : z < -7 ? 0.25 + (FR - 0.25) * (1 - Math.pow(1 - (z + ZN) / 11.8, 1.6)) : FR;
  const fy = (z) => { const r = fr(z); return z < -7 ? (FR - r) * 0.78 : z > 13.3 ? -(FR - r) * 0.32 : 0; };
  const SW = (k) => [(k * 128 + 64) / 1024, 0.125]; // swatch uv
  const LIVERIES = [
    { name: 'SOLMAR AIR', c1: '#0b3d7a', c2: '#ff8a1e', belly: '#0b3d7a' },
    { name: 'TUCANO', c1: '#0f7a55', c2: '#ffd21f', belly: '#d9dcdf' },
    { name: 'BRISA', c1: '#c8102e', c2: '#ffffff', belly: '#c8102e' },
  ];
  // fuselage canvas: x = along length (tail 0 → nose 1024), y = angle phi*384 (0 belly, .25 left side, .5 top, .75 right side)
  function phiY(yr, side) { const a = Math.asin(G.clamp(yr, -1, 1)) / TAU; return (side > 0 ? 0.25 + a : 0.75 - a) * 384; } // yr = height/radius
  const tx = (z) => ((z + ZN) / FL) * 1024;
  function paintAtlas(L, emissive) {
    const c = G.cv(1024, 512), g = c.getContext('2d');
    g.fillStyle = emissive ? '#000' : '#f4f5f6'; g.fillRect(0, 0, 1024, 512);
    if (!emissive) {
      // belly + cheatlines
      for (const s of [1, -1]) {
        const y0 = phiY(-1, s), yB = phiY(-0.5, s), yC0 = phiY(-0.34, s), yC1 = phiY(-0.18, s), yC2 = phiY(-0.08, s);
        g.fillStyle = L.belly; g.fillRect(0, Math.min(y0, yB), 1024, Math.abs(yB - y0));
        g.fillStyle = L.c1; g.fillRect(0, Math.min(yC0, yC1), 1024, Math.abs(yC1 - yC0));
        g.fillStyle = L.c2; g.fillRect(0, Math.min(yC1, yC2), 1024, Math.abs(yC2 - yC1));
      }
      // phi 0 and 1 are both the belly
      g.fillStyle = L.belly; g.fillRect(0, 0, 1024, phiY(-0.5, 1)); g.fillRect(0, phiY(-0.5, -1), 1024, 384 - phiY(-0.5, -1));
      // titles (left side drawn rotated 180° so both sides read correctly)
      for (const s of [1, -1]) {
        const y = phiY(0.6, s); g.save(); g.translate(tx(1.5), y); if (s > 0) g.rotate(Math.PI);
        g.font = 'italic 900 30px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = L.c1; g.fillText(L.name, 0, 0); g.restore();
      }
      // doors
      g.strokeStyle = 'rgba(60,64,70,.7)'; g.lineWidth = 1.5;
      for (const s of [1, -1]) for (const [z, w] of [[14.0, 0.85], [-12.9, 0.85], [-0.4, 0.55], [0.6, 0.55]]) {
        const ya = phiY(-0.32, s), yb = phiY(0.62, s); g.strokeRect(tx(z) - w * 13.6, Math.min(ya, yb), w * 27.2, Math.abs(yb - ya));
      }
      // nose radome + cockpit
      g.fillStyle = '#d8dadc'; g.fillRect(tx(18.2), 0, 1024 - tx(18.2), 384);
    }
    // windows
    g.fillStyle = emissive ? '#ffcf8a' : '#1c232c';
    for (const s of [1, -1]) {
      const ya = phiY(0.14, s), yb = phiY(0.38, s), y0 = Math.min(ya, yb), h = Math.abs(yb - ya);
      for (let z = -12.0; z < 13.2; z += 0.53) { if (Math.abs(z - 0.1) < 0.75 || z > 13.3) continue; g.fillRect(tx(z) - 3.5, y0, 7, h); }
      // cockpit side windows
      g.fillStyle = emissive ? '#55606a' : '#11161c';
      const ca = phiY(0.32, s), cb = phiY(0.72, s);
      g.beginPath(); g.moveTo(tx(15.6), Math.min(ca, cb)); g.lineTo(tx(16.7), Math.min(ca, cb)); g.lineTo(tx(16.95), Math.max(ca, cb)); g.lineTo(tx(15.6), Math.max(ca, cb)); g.fill();
      g.fillStyle = emissive ? '#ffcf8a' : '#1c232c';
    }
    g.fillStyle = emissive ? '#55606a' : '#11161c';
    g.fillRect(tx(16.95), phiY(0.62, 1), tx(17.5) - tx(16.95), phiY(0.62, -1) - phiY(0.62, 1)); // windscreen over the top
    if (!emissive) {
      // swatches: 0 white, 1 wing grey, 2 dark, 3 c1, 4 c2, 5 metal
      const sw = ['#f4f5f6', '#c3c7cc', '#202328', L.c1, L.c2, '#9aa0a6'];
      sw.forEach((col, k) => { g.fillStyle = col; g.fillRect(k * 128, 384, 128, 128); });
      // tail art region x 640..1023 (z -18.8..-7.6), y 384..511 (fin y 1.5..8.7)
      const X0 = 640, W = 384, Y0 = 384, H = 128;
      const grd = g.createLinearGradient(X0, Y0 + H, X0 + W, Y0); grd.addColorStop(0, L.c1); grd.addColorStop(1, shade(L.c1, -0.25)); g.fillStyle = grd; g.fillRect(X0, Y0, W, H);
      // sun logo (ellipse to undo the region squash: 34 px/m in x, 17.6 px/m in y)
      const cxz = -15.0, cy = 5.4, fx = (z) => X0 + ((z + 18.8) / 11.2) * W, fyv = (y) => Y0 + H - ((y - 1.5) / 7.2) * H;
      g.fillStyle = L.c2; g.beginPath(); g.ellipse(fx(cxz), fyv(cy), 1.5 * 34.3, 1.5 * 17.8, 0, 0, TAU); g.fill();
      g.strokeStyle = L.c2; g.lineWidth = 5;
      for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; g.beginPath(); g.moveTo(fx(cxz + Math.cos(a) * 1.9), fyv(cy + Math.sin(a) * 1.9)); g.lineTo(fx(cxz + Math.cos(a) * 2.6), fyv(cy + Math.sin(a) * 2.6)); g.stroke(); }
      g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.moveTo(fx(-10.5), fyv(1.5)); g.quadraticCurveTo(fx(-14), fyv(3.0), fx(-18.8), fyv(2.2)); g.lineTo(fx(-18.8), fyv(1.5)); g.fill();
    }
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = G.maxAniso || 4; return t;
  }
  function shade(hex, k) { const c = new T.Color(hex); c.offsetHSL(0, 0, k); return '#' + c.getHexString(); }

  function buildAirlinerGeos() {
    // fuselage (lathe, tail → nose)
    const zs = []; for (let z = -18.8; z < -7; z += 0.8) zs.push(z); for (let z = -7; z < 13.3; z += 1.6) zs.push(z); for (let z = 13.3; z < 18.8; z += 0.3) zs.push(z);
    const prof = [new T.Vector2(0.001, -18.85)]; for (const z of zs) prof.push(new T.Vector2(Math.max(0.001, fr(z)), z)); prof.push(new T.Vector2(0.001, 18.8));
    let fus = new T.LatheGeometry(prof, 28); fus.rotateX(Math.PI / 2);
    { const p = fus.attributes.position, uv = fus.attributes.uv;
      for (let i = 0; i < p.count; i++) { const z = p.getZ(i), phi = uv.getX(i); p.setY(i, p.getY(i) + fy(z)); uv.setXY(i, G.clamp((z + ZN) / FL, 0.001, 0.999), 1 - phi * 0.75); }
      fus.computeVertexNormals(); }
    // wings
    const wingPts = [[1.5, 3.2], [17, -4.9], [17.05, -6.4], [6.4, -3.9], [1.5, -3.7]];
    let wing = slab(wingPts, 0.55);
    editPos(wing, (x, y, z) => { const k = 1 - 0.65 * G.clamp((x - 1.5) / 15.5, 0, 1); return [x, y * k + (y < -0.01 ? 0 : 0) - 1.0 + (x - 1.5) * Math.tan(5.5 * D2R), z]; });
    setUV(wing, ...SW(1));
    const sharklet = setUV(fin([[-4.55, 0], [-5.9, 2.3], [-6.35, 2.35], [-6.45, 0]], 0.14), ...SW(3)); sharklet.translate(17.0, 0.42, 0);
    // horizontal stabiliser
    const stab = setUV(slab([[0.3, -13.4], [6.3, -16.6], [6.35, -18.0], [0.3, -17.6]], 0.3), ...SW(0));
    editPos(stab, (x, y, z) => [x, y * (1 - 0.5 * (x - 0.3) / 6) + 1.0 + (x - 0.3) * Math.tan(6 * D2R), z]);
    // vertical fin
    const vfin = fin([[-7.6, 1.5], [-10.6, 2.7], [-16.2, 8.7], [-18.1, 8.7], [-18.6, 1.5]], 0.38);
    editPos(vfin, (x, y, z) => [x * (1 - 0.5 * G.clamp((y - 1.5) / 7.2, 0, 1)), y, z]);
    mapUV(vfin, (x, y, z) => [(640 + G.clamp((z + 18.8) / 11.2, 0, 1) * 383) / 1024, 1 - (384 + 127 - G.clamp((y - 1.5) / 7.2, 0, 1) * 127) / 512]);
    // engines (lathe nacelle with fan face + exhaust plug)
    const ep = [[0.001, -1.3], [0.3, -1.1], [0.55, -0.7], [0.62, -0.1], [0.82, 0.1], [0.98, 1.2], [1.04, 2.6], [1.03, 3.4], [0.96, 3.62], [0.88, 3.55], [0.85, 3.15], [0.35, 3.0], [0.001, 3.12]].map(([r, h]) => new T.Vector2(r, h));
    const eng = new T.LatheGeometry(ep, 22); eng.rotateX(Math.PI / 2);
    mapUV(eng, (x, y, z) => { const r = Math.hypot(x, y); return z > 2.95 && r < 0.9 ? SW(2) : z > 3.45 ? SW(5) : z < 0.12 ? SW(5) : SW(3); });
    const pylon = setUV(new T.BoxGeometry(0.32, 1.1, 3.6), ...SW(0)); pylon.translate(0, 1.0, 0.6);
    const engAll = merge([eng, pylon]); engAll.translate(5.7, -2.0, 0);
    // belly fairing
    const fair = setUV(new T.SphereGeometry(1, 16, 8), ...SW(0)); fair.scale(2.25, 0.9, 6.5); fair.translate(0, -1.45, -0.8);
    const half = merge([wing, sharklet, stab, engAll]);
    const clean = merge([fus, vfin, fair, half, mirrorX(half)]);
    // landing gear
    const gear = [];
    const mg = (s) => { const x = 2.7 * s;
      gear.push(setUV(strut([x, -1.2, -1.6], [x, -3.45, -1.6], 0.14), ...SW(5)));
      for (const o of [-0.26, 0.26]) { const w = new T.CylinderGeometry(0.57, 0.57, 0.36, 14); w.rotateZ(Math.PI / 2); w.translate(x + o, -3.45, -1.6); gear.push(setUV(w, ...SW(2))); } };
    mg(1); mg(-1);
    gear.push(setUV(strut([0, -1.7, 12.6], [0, -3.64, 12.6], 0.1), ...SW(5)));
    for (const o of [-0.2, 0.2]) { const w = new T.CylinderGeometry(0.38, 0.38, 0.22, 12); w.rotateZ(Math.PI / 2); w.translate(o, -3.64, 12.6); gear.push(setUV(w, ...SW(2))); }
    const withGear = merge([clean, ...gear]);
    return { clean, withGear };
  }
  let AG = null, winTex = null; const airMats = [];
  const JET_LIGHTS = () => makeLights([
    [17.15, 0.47, -5.5, '#ff2a1a', 0, 1.1], [-17.15, 0.47, -5.5, '#20ff60', 0, 1.1],
    [17.2, 0.47, -5.9, '#ffffff', 1, 2.6, 0], [-17.2, 0.47, -5.9, '#ffffff', 1, 2.6, 0], [0, 1.5, -18.95, '#ffffff', 1, 2.0, 0.02],
    [0, 1.45, -18.95, '#ffffff', 0, 0.9],
    [0, 2.05, -2, '#ff1a10', 2, 1.6, 0], [0, -2.15, 1.5, '#ff1a10', 2, 1.6, 0.5],
    [2.6, -1.25, 3.0, '#fff6e6', 3, 4.5], [-2.6, -1.25, 3.0, '#fff6e6', 3, 4.5], [0, -2.9, 12.9, '#fff6e6', 3, 3.5],
  ]);
  function makeBeam(len, rad) {
    const g = new T.ConeGeometry(rad, len, 18, 1, true); g.translate(0, -len / 2, 0); g.rotateX(-Math.PI / 2);
    const m = new T.ShaderMaterial({
      uniforms: { uA: { value: 0 }, uLen: { value: len } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false,
      vertexShader: 'uniform float uLen; varying float vT; varying float vF; void main(){ vT = clamp(position.z / uLen, 0.0, 1.0); vec4 mv = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal); vF = abs(dot(n, normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float uA; varying float vT; varying float vF; void main(){ gl_FragColor = vec4(vec3(1.0, 0.95, 0.85) * uA * pow(1.0 - vT, 2.0) * vF * vF, 1.0); }',
    });
    const b = new T.Mesh(g, m); b.frustumCulled = false; b.renderOrder = 6; return b;
  }
  function makeAirliner(li) {
    const g = new T.Group(); g.rotation.order = 'YXZ';
    const mesh = new T.Mesh(AG.clean, airMats[li]); mesh.castShadow = false; g.add(mesh);
    const lights = JET_LIGHTS(); g.add(lights);
    const beam = makeBeam(130, 16); beam.position.set(0, -2.2, 6); beam.visible = false; g.add(beam);
    G.scene.add(g); G.noReflect.push(lights, beam);
    const a = { type: 'jet', g, mesh, lights, beam, pos: g.position, vel: V(), h: 0, live: false, next: 0, snd: null, li };
    AIR.push(a); return a;
  }

  // ------------------------------------------------------------------ CONTRAILS (2 ribbons per plane, analytic positions)
  const TN = 64, TDS = 0.5, WIND = new T.Vector3(2.2, -0.15, 1.4);
  let trailMat = null;
  function makeTrail() {
    const nv = 2 * TN * 2, pos = new Float32Array(nv * 3), col = new Float32Array(nv * 4), uv = new Float32Array(nv * 2), idx = [];
    for (let r = 0; r < 2; r++) for (let i = 0; i < TN; i++) { const b = (r * TN + i) * 2; uv.set([i / (TN - 1), 0, i / (TN - 1), 1], b * 2); if (i < TN - 1) idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('color', new T.BufferAttribute(col, 4).setUsage(T.DynamicDrawUsage)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new T.Mesh(g, trailMat); m.frustumCulled = false; m.renderOrder = 3; m.visible = false; G.scene.add(m); G.noReflect.push(m); return m;
  }
  function updateTrail(a, t) {
    const m = a.trail, P = m.geometry.attributes.position.array, C = m.geometry.attributes.color.array, D = a.dir;
    const rx = D.z, rz = -D.x; // right-ish horizontal perpendicular (either sign; both engines are used)
    const tq = Math.floor(t / TDS) * TDS, dayA = 0.85 - 0.55 * night;
    for (let r = 0; r < 2; r++) {
      const s = r ? 5.7 : -5.7;
      for (let i = 0; i < TN; i++) {
        const ti = i === 0 ? t : tq - (i - 1) * TDS, age = t - ti, dt = Math.max(ti, a.t0) - a.t0;
        const px = a.A.x + D.x * a.v * dt + rx * s + WIND.x * age, py = a.A.y - 2.0 + WIND.y * age, pz = a.A.z + D.z * a.v * dt + rz * s + WIND.z * age;
        // camera-facing side vector = normalize(D × (cam - p))
        const vx = camPos.x - px, vy = camPos.y - py, vz = camPos.z - pz;
        let sx = D.y * vz - D.z * vy, sy = D.z * vx - D.x * vz, sz = D.x * vy - D.y * vx; const sl = Math.hypot(sx, sy, sz) || 1;
        const w = (2.2 + age * 0.9) * 0.5 / sl; sx *= w; sy *= w; sz *= w;
        const al = ti < a.t0 ? 0 : sm(0.04, 0.45, age) * (1 - sm(9, 32, age)) * dayA;
        const b = (r * TN + i) * 2;
        P[b * 3] = px - sx; P[b * 3 + 1] = py - sy; P[b * 3 + 2] = pz - sz; P[b * 3 + 3] = px + sx; P[b * 3 + 4] = py + sy; P[b * 3 + 5] = pz + sz;
        C[b * 4] = C[b * 4 + 1] = C[b * 4 + 2] = C[b * 4 + 4] = C[b * 4 + 5] = C[b * 4 + 6] = 1; C[b * 4 + 3] = C[b * 4 + 7] = al;
      }
    }
    m.geometry.attributes.position.needsUpdate = true; m.geometry.attributes.color.needsUpdate = true;
  }

  // ------------------------------------------------------------------ routes
  const CITY = new T.Vector3(-120, 0, 0);
  const XR = -3900, ZR = 260, SL = 0.055; let Y0 = 150; // fictional "Aeroporto da Serra" beyond the western hills
  function spawnCruise(a, t, phase) {
    const ang = R() * TAU, D = new T.Vector3(Math.sin(ang), 0, Math.cos(ang)), perp = new T.Vector3(Math.cos(ang), 0, -Math.sin(ang));
    const off = phase && phase < 40 ? 300 : (R() * 2 - 1) * 1300, alt = 760 + R() * 260;
    a.dir = D; a.v = phase ? 165 : 150 + R() * 35; a.h = ang; a.t0 = t - (phase || 0);
    a.A = CITY.clone().addScaledVector(perp, off).addScaledVector(D, -7000); a.A.y = alt;
    a.dur = (14000 + 32 * a.v) / a.v; a.live = true; a.pitch = 0; a.bank = 0; a.mesh.geometry = AG.clean; a.land = 0;
  }
  function spawnApproach(a, t, phase, forceArr) {
    const arr = forceArr || R() < 0.6; a.role = arr ? 'arr' : 'dep'; a.t0 = t - (phase || 0); a.live = true;
    a.v = arr ? 72 : 88; a.z = ZR + (R() - 0.5) * 60; a.dur = (arr ? 7000 + 3600 : 7000 + 3600) / a.v;
    a.mesh.geometry = arr ? AG.withGear : AG.clean; a.h = arr ? -Math.PI / 2 : Math.PI / 2; a.pitch = arr ? 2.5 * D2R : 11 * D2R; a.bank = 0;
  }
  const appY = (x) => Y0 + (x - XR) * SL, depY = (x) => Math.min(1050, Y0 + 25 + (x - XR) * 0.11);
  function placeApproach(a, t) {
    const s = (t - a.t0) * a.v;
    const x = a.role === 'arr' ? 7000 - s : -3600 + s;
    a.pos.set(x, a.role === 'arr' ? appY(x) : depY(x), a.z);
    a.land = a.role === 'arr' ? 1 : x < 1800 ? 1 : 0;
    a.vel.set(a.role === 'arr' ? -a.v : a.v, 0, 0);
  }

  // ------------------------------------------------------------------ BANNER PLANE (Piper-style, high wing)
  const BAN = ['SOLMAR CITY  •  VERÃO 2027', 'AÇAÍ DO ZÉ  •  O MELHOR DA ORLA', 'PROMOÇÃO! CAIPIRINHA 2x1 NO QUIOSQUE 7', 'PASTEL DA TIA CIDA  •  PÍER DE SOLMAR', 'RÁDIO SOLMAR FM 98,7  •  SÓ SUCESSO', 'ACADEMIA PRAIA FIT  •  1º MÊS GRÁTIS'];
  const BCOL = [['#d81e1e', '#0b3d7a'], ['#5b1a7a', '#1c8a3a'], ['#e0101e', '#e0101e'], ['#c2185b', '#0d47a1'], ['#0d47a1', '#e65100'], ['#1b5e20', '#c62828']];
  function bannerTex(i) {
    const c = G.cv(2048, 320), g = c.getContext('2d');
    g.fillStyle = '#fbfbf6'; g.fillRect(0, 0, 2048, 320);
    g.fillStyle = 'rgba(0,0,0,.06)'; for (let x = 0; x < 2048; x += 64) g.fillRect(x, 0, 3, 320); // sewn panels
    const [a, b] = BCOL[i % BCOL.length], txt = BAN[i % BAN.length];
    g.font = '900 210px Anton, Impact, Arial Black, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'center';
    let w = g.measureText(txt).width; const sc = Math.min(1, 1920 / w);
    g.save(); g.translate(1024, 166); g.scale(sc, 1);
    // two-colour lettering (first word in colour a, rest in b)
    const sp = txt.indexOf(' '); const t1 = sp > 0 ? txt.slice(0, sp) : txt, t2 = sp > 0 ? txt.slice(sp) : '';
    const w1 = g.measureText(t1).width; w = g.measureText(txt).width; g.textAlign = 'left';
    g.fillStyle = a; g.fillText(t1, -w / 2, 0); g.fillStyle = b; g.fillText(t2, -w / 2 + w1, 0); g.restore();
    g.strokeStyle = a; g.lineWidth = 14; g.strokeRect(7, 7, 2034, 306);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = G.maxAniso || 4; return t;
  }
  function buildProp() {
    const Y = '#f2c230', RED = '#c62828', GL = '#1b2732', DK = '#2a2d31';
    const zs = [-4.0, -3.4, -2.6, -1.8, -1.0, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4, 1.6, 1.8, 2.2, 2.6, 2.9];
    const rr = (z) => z > 1.8 ? 0.6 - (z - 1.8) * 0.15 : z > -0.5 ? 0.62 : 0.12 + 0.5 * Math.pow((z + 4.0) / 3.5, 0.9);
    const prof = [new T.Vector2(0.001, -4.02)]; zs.forEach((z) => prof.push(new T.Vector2(rr(z), z))); prof.push(new T.Vector2(0.001, 2.92));
    const fus = new T.LatheGeometry(prof, 14); fus.rotateX(Math.PI / 2);
    editPos(fus, (x, y, z) => [x * 0.85, y + (z < -0.5 ? (0.62 - rr(z)) * 0.55 : 0), z]);
    vcol(fus, (x, y, z) => (z > -0.45 && z < 1.45 && y > 0.08 ? GL : z > 1.9 ? DK : y > -0.22 && y < -0.08 ? RED : Y));
    const wing = vcol(new T.BoxGeometry(10.7, 0.15, 1.6, 8, 1, 1), (x) => (Math.abs(x) > 4.9 ? RED : Y)); wing.translate(0, 0.86, 0.5);
    const parts = [fus, wing];
    for (const s of [1, -1]) {
      parts.push(vcol(strut([0.45 * s, -0.35, 0.9], [3.0 * s, 0.8, 0.9], 0.04), () => DK), vcol(strut([0.45 * s, -0.35, 0.6], [3.0 * s, 0.8, 0.0], 0.04), () => DK));
      parts.push(vcol(strut([0.3 * s, -0.45, 1.2], [0.95 * s, -1.2, 1.3], 0.05), () => DK));
      const w = new T.CylinderGeometry(0.33, 0.33, 0.18, 12); w.rotateZ(Math.PI / 2); w.translate(1.0 * s, -1.22, 1.3); parts.push(vcol(w, () => '#111'));
    }
    const hs = vcol(new T.BoxGeometry(3.2, 0.07, 0.75), () => Y); hs.translate(0, 0.2, -3.55); parts.push(hs);
    parts.push(vcol(fin([[-3.2, 0.25], [-3.9, 1.45], [-4.35, 1.45], [-4.3, 0.1]], 0.07), (x, y) => (y > 1.0 ? RED : Y)));
    const sp = new T.ConeGeometry(0.17, 0.35, 10); sp.rotateX(Math.PI / 2); sp.translate(0, 0, 3.05); parts.push(vcol(sp, () => RED));
    const geo = merge(parts.map(ensureUV));
    const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.1 });
    return { geo, mat };
  }
  function discTex(blades, rings) {
    const N = 256, c = G.cv(N, N), g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = (x - N / 2) / (N / 2), dy = (y - N / 2) / (N / 2), r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      let al = 0; if (r < 1 && r > 0.06) { const b = Math.pow(Math.max(0, Math.cos(a * blades)), 24); al = 0.07 + 0.32 * b * (0.4 + 0.6 * r); if (rings && r > 0.93) al += 0.12; al *= sm(1.0, 0.94, r); }
      const i = (y * N + x) * 4; d[i] = d[i + 1] = d[i + 2] = 30; d[i + 3] = al * 255;
    }
    g.putImageData(img, 0, 0); const t = new T.CanvasTexture(c); return t;
  }
  let PR = null; const P0 = { xa: 585, xb: 930, z0: -1000, z1: 1000 };
  const PRr = (P0.xb - P0.xa) / 2, PRc = (P0.xa + P0.xb) / 2, PLeg = P0.z1 - P0.z0, PArc = Math.PI * PRr, PLen = 2 * PLeg + 2 * PArc;
  function propAt(s, out) {
    s = ((s % PLen) + PLen) % PLen;
    if (s < PLeg) { out.x = P0.xa; out.z = P0.z0 + s; out.h = 0; out.seg = 0; }
    else if ((s -= PLeg) < PArc) { const f = s / PRr; out.x = PRc - PRr * Math.cos(f); out.z = P0.z1 + PRr * Math.sin(f); out.h = f; out.seg = 1; }
    else if ((s -= PArc) < PLeg) { out.x = P0.xb; out.z = P0.z1 - s; out.h = Math.PI; out.seg = 2; }
    else { s -= PLeg; const f = s / PRr; out.x = PRc + PRr * Math.cos(f); out.z = P0.z0 - PRr * Math.sin(f); out.h = Math.PI + f; out.seg = 3; }
    return out;
  }
  function makeProp() {
    const g = new T.Group(); g.rotation.order = 'YXZ';
    const body = new T.Mesh(PR.geo, PR.mat); g.add(body);
    const disc = new T.Mesh(new T.CircleGeometry(1.0, 24), new T.MeshBasicMaterial({ map: discTex(2, false), transparent: true, depthWrite: false, side: T.DoubleSide, color: 0x222222 }));
    disc.position.set(0, 0, 3.02); g.add(disc);
    const lights = makeLights([[5.4, 0.86, 0.5, '#ff2a1a', 0, 0.6], [-5.4, 0.86, 0.5, '#20ff60', 0, 0.6], [5.45, 0.86, 0.3, '#ffffff', 1, 1.4, 0.4], [-5.45, 0.86, 0.3, '#ffffff', 1, 1.4, 0.4], [0, 1.5, -4.3, '#ff1a10', 2, 0.9, 0.2]]);
    g.add(lights);
    // banner: 25x2 grid updated on the CPU, follows the path behind the plane
    const NB = 24, bg = new T.PlaneGeometry(1, 1, NB, 1);
    { const uv = bg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); } // u=1 at the towed (leading) end
    bg.attributes.position.setUsage(T.DynamicDrawUsage);
    const banner = new T.Mesh(bg, new T.MeshStandardMaterial({ map: bannerTex(0), side: T.DoubleSide, roughness: 0.85, metalness: 0 })); banner.frustumCulled = false;
    const rope = new T.LineSegments(new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(new Float32Array(12), 3)), new T.LineBasicMaterial({ color: 0x303030 })); rope.frustumCulled = false;
    G.scene.add(g, banner, rope); G.noReflect.push(g, banner, rope);
    const a = { type: 'prop', g, disc, lights, banner, rope, NB, pos: g.position, vel: V(), h: 0, s: QS.get('props') != null ? +QS.get('props') : R() * PLen, v: 36, alt: 72, msg: 0, lastSeg: -1, bank: 0, live: true, tex: banner.material.map };
    AIR.push(a); return a;
  }
  const pa = { x: 0, z: 0, h: 0, seg: 0 }, pb = { x: 0, z: 0, h: 0, seg: 0 };
  function updateProp(a, dt, t) {
    if (QS.get('props') == null) a.s += a.v * dt;
    propAt(a.s, pa); propAt(a.s + 3, pb);
    const y = a.alt + Math.sin(t * 0.21) * 2.5;
    a.pos.set(pa.x, y, pa.z); a.h = pa.h;
    const turn = pa.seg === 1 || pa.seg === 3; const tb = turn ? -Math.atan((a.v * a.v) / (PRr * 9.81)) : 0;
    a.bank += (tb - a.bank) * Math.min(1, dt * 1.5);
    a.g.rotation.set(-2 * D2R, a.h, a.bank + Math.sin(t * 0.7) * 0.03); a.vel.set(Math.sin(a.h) * a.v, 0, Math.cos(a.h) * a.v);
    a.disc.rotation.z = t * 17.0;
    // new banner text each lap, swapped while far out over the sea
    if (pa.seg === 2 && a.lastSeg !== 2 && a.lastSeg >= 0) { a.msg++; const old = a.banner.material.map; a.banner.material.map = bannerTex(a.msg); a.banner.material.needsUpdate = true; old.dispose(); }
    a.lastSeg = pa.seg;
    // banner nodes along the flown path
    const P = a.banner.geometry.attributes.position, NB = a.NB, ROPE = 40, BL = 28, BH = 4.4;
    const tail = tA.set(0, -0.2, -4.1); a.g.updateMatrixWorld(); tail.applyMatrix4(a.g.matrixWorld);
    let fx = 0, fy = 0, fz = 0;
    for (let j = 0; j <= NB; j++) {
      const ss = a.s - ROPE - (j / NB) * BL; propAt(ss, pb);
      const k = j / NB, nx = Math.cos(pb.h), nz = -Math.sin(pb.h);
      const wave = Math.sin(t * 7.5 - j * 0.85) * (0.15 + 0.65 * k) + Math.sin(t * 13 - j * 1.7) * 0.12 * k;
      const top = y - 9 - k * 0.8 + Math.sin(t * 5 - j * 0.6) * 0.15 * k;
      const px = pb.x + nx * wave, pz = pb.z + nz * wave;
      P.setXYZ(j, px, top, pz); P.setXYZ(j + NB + 1, px + nx * 0.25 * k, top - BH, pz + nz * 0.25 * k);
      if (j === 0) { fx = px; fy = top; fz = pz; }
    }
    P.needsUpdate = true; a.banner.geometry.computeVertexNormals(); a.banner.geometry.computeBoundingSphere();
    const rp = a.rope.geometry.attributes.position; rp.setXYZ(0, tail.x, tail.y, tail.z); rp.setXYZ(1, fx, fy, fz); rp.setXYZ(2, tail.x, tail.y, tail.z); rp.setXYZ(3, fx, fy - BH, fz); rp.needsUpdate = true;
  }

  // ------------------------------------------------------------------ HELICOPTERS (AS350 Esquilo)
  function buildHeli(top, low, stripe) {
    const GL = '#16212c';
    const zs = [-2.4, -2.0, -1.6, -1.2, -0.8, -0.4, 0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8, 2.1, 2.3, 2.45];
    const rr = (z) => z > 0.6 ? 0.95 * Math.sqrt(Math.max(0, 1 - Math.pow((z - 0.6) / 1.9, 2))) : z > -0.8 ? 0.95 : 0.3 + 0.65 * Math.pow((z + 2.4) / 1.6, 0.8);
    const prof = [new T.Vector2(0.001, -2.42)]; zs.forEach((z) => prof.push(new T.Vector2(Math.max(0.001, rr(z)), z))); prof.push(new T.Vector2(0.001, 2.5));
    const body = new T.LatheGeometry(prof, 16); body.rotateX(Math.PI / 2);
    editPos(body, (x, y, z) => [x * 0.82, y * (y < 0 ? 0.85 : 1.08) + (z < -0.8 ? (0.95 - rr(z)) * 0.5 : 0), z]);
    vcol(body, (x, y, z) => (z > 0.55 && y > -0.35 ? GL : z > -0.7 && z < 0.55 && y > 0.05 && y < 0.7 ? GL : y < -0.25 ? low : y < -0.08 ? stripe : top));
    const boom = new T.CylinderGeometry(0.15, 0.27, 4.4, 10, 1, true); boom.rotateX(Math.PI / 2); boom.translate(0, 0.42, -4.3); vcol(boom, () => top);
    const cowl = new T.BoxGeometry(0.9, 0.5, 1.9); cowl.translate(0, 1.05, -0.65); vcol(cowl, () => top);
    const mast = new T.CylinderGeometry(0.09, 0.12, 0.55, 8); mast.translate(0, 1.5, 0.05); vcol(mast, () => '#333');
    const vf = fin([[-5.7, 0.4], [-6.35, 1.55], [-6.8, 1.55], [-6.65, -0.6], [-6.25, -0.6], [-6.0, 0.3]], 0.06); vcol(vf, () => stripe);
    const hst = new T.BoxGeometry(1.9, 0.05, 0.42); hst.translate(0, 0.42, -5.3); vcol(hst, () => top);
    const parts = [body, boom, cowl, mast, vf, hst];
    for (const s of [1, -1]) {
      const sk = new T.CylinderGeometry(0.05, 0.05, 3.2, 6); sk.rotateX(Math.PI / 2); sk.translate(0.85 * s, -1.38, 0.1); parts.push(vcol(sk, () => '#2a2a2a'));
      parts.push(vcol(strut([0.45 * s, -0.75, 0.9], [0.85 * s, -1.38, 0.9], 0.045), () => '#2a2a2a'), vcol(strut([0.45 * s, -0.75, -0.6], [0.85 * s, -1.38, -0.6], 0.045), () => '#2a2a2a'));
    }
    const geo = merge(parts.map(ensureUV));
    return geo;
  }
  let heliDisc = null, heliMat = null;
  function makeHeli(kind) {
    const geo = kind === 'police' ? buildHeli('#f1f2f3', '#14171c', '#c62828') : buildHeli('#f4f6f8', '#1f5fbf', '#ff8a1e');
    const g = new T.Group(); g.rotation.order = 'YXZ';
    const body = new T.Mesh(geo, heliMat); g.add(body);
    const rotor = new T.Mesh(new T.CircleGeometry(5.35, 40).rotateX(-Math.PI / 2), heliDisc); rotor.position.set(0, 1.8, 0.05); g.add(rotor);
    const tr = new T.Mesh(new T.CircleGeometry(0.65, 20).rotateY(Math.PI / 2), heliDisc); tr.position.set(0.14, 0.9, -6.45); g.add(tr);
    const lights = makeLights([[0.0, 1.35, -0.9, '#ff1a10', 2, 1.0, 0.3], [0.0, -0.95, 0.2, '#ff1a10', 2, 0.9, 0.8], [0.95, 0.4, -5.3, '#ff2a1a', 0, 0.5], [-0.95, 0.4, -5.3, '#20ff60', 0, 0.5], [0, 1.55, -6.8, '#ffffff', 1, 1.1, 0.6], [0, -0.85, 1.6, '#fff6e6', 3, 2.0]]);
    g.add(lights);
    G.scene.add(g); G.noReflect.push(g);
    const a = { type: 'heli', kind, g, rotor, tr, lights, pos: g.position, vel: V(), h: 0, live: true, ang: R() * TAU, c: V(), cT: 0, yawOff: kind === 'news' ? 0.45 : 0.15, pitch: 0, bank: 0, lastV: V() };
    if (kind === 'police') {
      // searchlight: volumetric cone + ground pool
      const cg = new T.ConeGeometry(1, 1, 20, 1, true); cg.translate(0, -0.5, 0);
      const cm = new T.ShaderMaterial({ uniforms: { uA: { value: 0 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false,
        vertexShader: 'varying float vT; varying float vF; void main(){ vT = -position.y; vec4 mv = modelViewMatrix * vec4(position,1.0); vec3 n = normalize(normalMatrix * normal); vF = abs(dot(n, normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
        fragmentShader: 'uniform float uA; varying float vT; varying float vF; void main(){ gl_FragColor = vec4(vec3(0.95,0.97,1.0) * uA * (1.0 - 0.55 * vT) * pow(vF, 2.5) * smoothstep(0.0, 0.08, vT), 1.0); }' });
      a.cone = new T.Mesh(cg, cm); a.cone.frustumCulled = false; a.cone.renderOrder = 6;
      const pg = new T.CircleGeometry(1, 28); pg.rotateX(-Math.PI / 2);
      const pm = new T.ShaderMaterial({ uniforms: { uA: { value: 0 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
        vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform float uA; varying vec2 vP; void main(){ float r = length(vP); gl_FragColor = vec4(vec3(1.0,0.97,0.9) * uA * pow(1.0 - smoothstep(0.35, 1.0, r), 1.5), 1.0); }' });
      a.pool = new T.Mesh(pg, pm); a.pool.frustumCulled = false; a.pool.renderOrder = 4;
      a.cone.visible = a.pool.visible = false; G.scene.add(a.cone, a.pool); G.noReflect.push(a.cone, a.pool);
      a.tgt = V();
      { const mk = (L) => T.BufferGeometryUtils.mergeBufferGeometries(L.map((q) => { const n = q.index ? q.toNonIndexed() : q; n.deleteAttribute('uv'); return n; })), man = (x, y, z) => [vcol(new T.CapsuleGeometry(0.2, 0.42, 3, 8).translate(x, y + 0.36, z), () => '#1c2430'), vcol(new T.SphereGeometry(0.17, 10, 8).translate(x, y + 0.95, z), () => '#23282e'), vcol(new T.BoxGeometry(0.24, 0.1, 0.06).translate(x, y + 0.95, z + 0.15), () => '#0c0f12'), vcol(new T.BoxGeometry(0.34, 0.16, 0.55).translate(x, y + 0.08, z + 0.24), () => '#2a3240')];
        const sp = mk([...man(0, 0, 0), vcol(new T.CylinderGeometry(0.05, 0.05, 0.55, 6).rotateX(1.2).translate(0.2, 0.5, 0.38), () => '#1c2430'), vcol(new T.CylinderGeometry(0.17, 0.13, 0.34, 12).rotateX(Math.PI / 2).translate(0.12, 0.45, 0.72), () => '#d9dcdf')]); a.crew = new T.Mesh(sp, heliMat); a.crew.position.set(0.72, -0.55, 0.15); g.add(a.crew); g.add(new T.Mesh(mk(man(-0.32, -0.45, 1.15)), heliMat)); }
    }
    a.pos.set(kind === 'news' ? 820 : -200, 180, kind === 'news' ? 200 : 0); a.c.copy(a.pos); a.c.y = 0;
    AIR.push(a); return a;
  }
  const tall = (x, z) => { const dx = x + 150, dz = z - 50; return 230 * Math.exp(-(dx * dx + dz * dz) / (2 * 260 * 260)); };
  const desired = V(), acc = V();
  // the man at the searchlight: sees with a delay, swings the lamp by hand, overshoots, loses you behind walls and searches
  function spotter(a, P, wanted, dt, t) {
    const S = a.sp || (a.sp = { hist: [], aim: V(), v: V(), seen: V(), lost: 9, chk: 0, los: false, err: V(), eT: 0, ph: R() * 9 }), o = P && (P.vehicle || P); if (!wanted) { S.on = false; return; }
    if (!S.on) { S.on = true; S.hist.length = 0; S.lost = 4; const h = R() * TAU; a.pos.set(o.x + Math.cos(h) * 620, 110, o.z + Math.sin(h) * 620); a.ang = h; a.c.set(o.x, 0, o.z); a.vel.set(0, 0, 0); S.seen.set(o.x + (R() - 0.5) * 90, 0, o.z + (R() - 0.5) * 90); S.aim.copy(S.seen); }
    S.hist.push([t, o.x, (o.y || 0) + 0.2, o.z]); while (S.hist.length > 2 && S.hist[1][0] < t - 0.85) S.hist.shift();
    S.chk -= dt; if (S.chk < 0) { S.chk = 0.35; const dd = Math.hypot(a.pos.x - o.x, a.pos.z - o.z); S.los = dd < 190 && G.rayCols(a.pos.x, a.pos.y, a.pos.z, o.x, (o.y || 0) + 1.2, o.z) > 0.97 && !(G.Player.swim && G.Player.dive > 0.5); }
    const lit = Math.hypot(S.aim.x - o.x, S.aim.z - o.z) < 9; if (S.los && (lit || S.lost < 2 || R() < dt * 0.22)) S.lost = Math.max(0, S.lost - dt * 3); else S.lost += dt;
    S.eT -= dt; if (S.eT < 0) { S.eT = 0.6 + R() * 1.1; const e = 1.2 + Math.hypot(P.vehicle ? P.vehicle.vf || 0 : 0, 0) * 0.16; S.err.set((R() - 0.5) * 2 * e, 0, (R() - 0.5) * 2 * e); }
    let gx, gz; if (S.lost < 2) { const h = S.hist[0]; S.seen.set(h[1], h[2], h[3]); gx = h[1] + S.err.x; gz = h[3] + S.err.z; } else { const r = 10 + Math.min(34, S.lost * 3); gx = S.seen.x + Math.sin(t * 0.55 + S.ph) * r; gz = S.seen.z + Math.sin(t * 0.83) * r; if (S.lost > 14) { S.lost = 6; S.seen.x += (o.x - S.seen.x) * 0.5 + (R() - 0.5) * 50; S.seen.z += (o.z - S.seen.z) * 0.5 + (R() - 0.5) * 50; } }
    // under-damped hand: spring with limited strength
    const ax = (gx - S.aim.x) * 7 - S.v.x * 3.6, az = (gz - S.aim.z) * 7 - S.v.z * 3.6, al = Math.hypot(ax, az), k = al > 46 ? 46 / al : 1; S.v.x += ax * k * dt; S.v.z += az * k * dt; S.aim.x += S.v.x * dt; S.aim.z += S.v.z * dt; const gy = G.ground(S.aim.x, S.aim.z); S.aim.y += (gy - S.aim.y) * Math.min(1, dt * 6);
    if (a.crew) { const h = Math.atan2(S.aim.x - a.pos.x, S.aim.z - a.pos.z) - a.h; a.crew.rotation.y = G.clamp(G.angD(0, h), -1.3, 1.3) * 0.6; }
  }
  function updateHeli(a, dt, t) {
    a.rotor.rotation.y = -t * 13.0; a.tr.rotation.x = t * 21;
    if (TEST === 'heli' || TEST === 'news') return;
    const P = G.Player, wanted = a.kind === 'police' && P && (typeof G.wanted === 'number' ? G.wanted : 0) >= 3; if (a.kind === 'police') spotter(a, P, wanted, dt, t);
    let rad, alt, w;
    if (wanted) { const S = a.sp; a.c.lerp(tA.set(S.seen.x, 0, S.seen.z), Math.min(1, dt * 0.45)); rad = S.lost > 3 ? 70 : 46; alt = 52; w = S.lost > 3 ? 0.2 : 0.13; }
    else {
      a.cT -= dt;
      if (a.cT <= 0) { a.cT = 35 + R() * 30;
        if (a.kind === 'news') { const pts = [[820, 0], [600, -400], [600, 420], [700, -850], [520, 0]]; const p = pts[(R() * pts.length) | 0]; a.cN = new T.Vector3(p[0], 0, p[1]); }
        else a.cN = new T.Vector3(-650 + R() * 1000, 0, -650 + R() * 1300); }
      if (a.cN) a.c.lerp(a.cN, Math.min(1, dt * 0.05));
      rad = a.kind === 'news' ? 230 : 300; alt = a.kind === 'news' ? 150 : 170; w = a.kind === 'news' ? 0.11 : 0.09;
    }
    a.ang += w * dt;
    desired.set(a.c.x + Math.cos(a.ang) * rad, 0, a.c.z + Math.sin(a.ang) * rad);
    desired.y = Math.max(alt + tall(desired.x, desired.z), G.terrain(desired.x, desired.z) + 70) + Math.sin(t * 0.37) * 5;
    // critically-damped follow
    acc.subVectors(desired, a.pos).multiplyScalar(0.5).addScaledVector(a.vel, -1.3);
    a.vel.addScaledVector(acc, dt); a.pos.addScaledVector(a.vel, dt);
    const sp = Math.hypot(a.vel.x, a.vel.z);
    // nose along the velocity, turned a bit toward the orbit centre (camera-ship look); faces centre when slow
    const hv = Math.atan2(a.vel.x, a.vel.z), hc = Math.atan2(a.c.x - a.pos.x, a.c.z - a.pos.z);
    const target = sp > 4 ? hv + G.angD(hv, hc) * a.yawOff : hc;
    a.h += G.angD(a.h, target) * Math.min(1, dt * 1.2);
    // attitude from acceleration (local frame)
    const ax = acc.x, az = acc.z, f = Math.sin(a.h), c = Math.cos(a.h);
    const aFwd = ax * f + az * c, aRight = ax * -c + az * f;
    a.pitch += (G.clamp(sp * 0.004 + aFwd * 0.05, -0.25, 0.3) - a.pitch) * Math.min(1, dt * 2);
    a.bank += (G.clamp(aRight * 0.09, -0.45, 0.45) - a.bank) * Math.min(1, dt * 2);
    a.g.rotation.set(a.pitch, a.h, a.bank);
    if (a.cone) {
      const on = nightK > 0.5; a.cone.visible = a.pool.visible = on;
      if (on) {
        if (wanted) a.tgt.copy(a.sp.aim);
        else { tB.set(a.pos.x + Math.sin(t * 0.31) * 60 - a.vel.x * 0.2, 0, a.pos.z + Math.cos(t * 0.23) * 60 - a.vel.z * 0.2); tB.y = G.ground(tB.x, tB.z); a.tgt.lerp(tB, Math.min(1, dt * 1.5)); }
        const src = tC.set(0, -0.85, 1.6).applyMatrix4(a.g.matrixWorld);
        const d = tA.subVectors(a.tgt, src), L = d.length(); d.divideScalar(L);
        const rr = L * Math.tan(3.6 * D2R);
        a.cone.position.copy(src); a.cone.quaternion.setFromUnitVectors(tB.set(0, -1, 0), d); a.cone.scale.set(rr, L, rr);
        tB.subVectors(camPos, src); const al = G.clamp(tB.dot(d), 0, L), off = tB.addScaledVector(d, -al).length() / Math.max(1, rr * al / L); a.cone.material.uniforms.uA.value = 0.11 * nightK * G.smooth(0.9, 2.6, off); // never blinds the camera
        a.pool.position.set(a.tgt.x, a.tgt.y + 0.15, a.tgt.z); a.pool.scale.setScalar(rr * 1.25); a.pool.material.uniforms.uA.value = 0.34 * nightK;
      }
    }
  }

  // ------------------------------------------------------------------ AUDIO
  let A = null;
  function initAudio() {
    const AC = G.AC; if (!AC || !G.sfxOut) return;
    const nb = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate), d = nb.getChannelData(0); let b = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = 0.97 * b + 0.03 * w; d[i] = w * 0.6 + b * 3; } // white + rumbly brown
    const bus = AC.createGain(); bus.gain.value = 1; bus.connect(G.sfxOut);
    A = { AC, nb, bus };
    for (const a of AIR) a.snd = makeVoice(a.type);
  }
  function noiseSrc(rate) { const s = A.AC.createBufferSource(); s.buffer = A.nb; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random() * 1.9); return s; }
  function makeVoice(type) {
    const AC = A.AC, out = AC.createGain(); out.gain.value = 0;
    const air = AC.createBiquadFilter(); air.type = 'lowpass'; air.frequency.value = 4000; air.Q.value = 0.5;
    const pan = AC.createStereoPanner ? AC.createStereoPanner() : null;
    air.connect(out); if (pan) { out.connect(pan); pan.connect(A.bus); } else out.connect(A.bus);
    const v = { out, air, pan, srcs: [], oscs: [], hist: new Float32Array(96 * 3), hi: 0, hn: 0, ht: 0, lastD: -1 };
    if (type === 'jet') {
      const n1 = noiseSrc(1), lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320; const g1 = AC.createGain(); g1.gain.value = 1.0; n1.connect(lp); lp.connect(g1); g1.connect(air);
      const n2 = noiseSrc(1), bp = AC.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.9; const g2 = AC.createGain(); g2.gain.value = 0.45; n2.connect(bp); bp.connect(g2); g2.connect(air);
      const o = AC.createOscillator(); o.type = 'sine'; o.frequency.value = 2900; const g3 = AC.createGain(); g3.gain.value = 0.025; o.connect(g3); g3.connect(air); o.start();
      v.srcs.push(n1, n2); v.oscs.push([o, 2900]); v.ref = 260; v.max = 0.55;
    } else if (type === 'prop') {
      const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 84; const o2 = AC.createOscillator(); o2.type = 'square'; o2.frequency.value = 42;
      const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 2; const g = AC.createGain(); g.gain.value = 0.35; const g2 = AC.createGain(); g2.gain.value = 0.18;
      o.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(air); o.start(); o2.start();
      const n = noiseSrc(1), bp = AC.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 600; const gn = AC.createGain(); gn.gain.value = 0.25; n.connect(bp); bp.connect(gn); gn.connect(air);
      v.srcs.push(n); v.oscs.push([o, 84], [o2, 42]); v.ref = 90; v.max = 0.32;
    } else {
      // rotor chop: noise amplitude-modulated at blade-pass (~3 blades x 6.4 Hz) + turbine whine
      const n = noiseSrc(0.8), lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; const am = AC.createGain(); am.gain.value = 0.35;
      const lfo = AC.createOscillator(); lfo.type = 'sawtooth'; lfo.frequency.value = 19; const depth = AC.createGain(); depth.gain.value = 0.55; lfo.connect(depth); depth.connect(am.gain); lfo.start();
      n.connect(lp); lp.connect(am); am.connect(air);
      const o = AC.createOscillator(); o.type = 'triangle'; o.frequency.value = 1450; const g = AC.createGain(); g.gain.value = 0.02; o.connect(g); g.connect(air); o.start();
      v.srcs.push(n); v.oscs.push([o, 1450], [lfo, 19]); v.ref = 110; v.max = 0.5;
    }
    return v;
  }
  const right = V(), fwdV = V();
  function updateVoice(a, dt) {
    const v = a.snd; if (!v) return; const AC = A.AC, now = AC.currentTime;
    // position history (for the speed-of-sound delay)
    v.ht += dt; if (v.ht >= 0.08 || v.hn === 0) { v.ht = 0; v.hi = (v.hi + 1) % 96; v.hist.set([a.pos.x, a.pos.y, a.pos.z], v.hi * 3); v.hn = Math.min(96, v.hn + 1); }
    const live = a.live && a.g.visible;
    let d = a.pos.distanceTo(camPos);
    const back = Math.min(v.hn - 1, Math.floor(d / 343 / 0.08)); const k = ((v.hi - back) % 96 + 96) % 96;
    tA.set(v.hist[k * 3], v.hist[k * 3 + 1], v.hist[k * 3 + 2]); d = tA.distanceTo(camPos);
    const vr = v.lastD < 0 ? 0 : G.clamp((d - v.lastD) / Math.max(dt, 1e-3), -150, 150); v.lastD = d;
    v.vr = v.vr == null ? vr : v.vr + (vr - v.vr) * Math.min(1, dt * 3);
    const dop = 343 / (343 + v.vr);
    let gain = live && d < 5000 ? (v.max * v.ref * v.ref) / (v.ref * v.ref + d * d) : 0;
    if (G.Player && G.Player.vehicle) gain *= 0.7;
    v.out.gain.setTargetAtTime(gain, now, 0.25);
    v.air.frequency.setTargetAtTime(Math.max(250, 9000 * Math.exp(-d / 700)), now, 0.3);
    for (const s of v.srcs) s.playbackRate.setTargetAtTime(dop * (s === v.srcs[0] && a.type === 'heli' ? 0.8 : 1), now, 0.2);
    for (const [o, f] of v.oscs) o.frequency.setTargetAtTime(f * dop, now, 0.2);
    if (v.pan) { G.camera.getWorldDirection(fwdV); right.crossVectors(fwdV, G.camera.up).normalize(); tB.subVectors(tA, camPos).normalize(); v.pan.pan.setTargetAtTime(G.clamp(tB.dot(right), -1, 1) * 0.8, now, 0.1); }
  }

  // ------------------------------------------------------------------ module
  let jets = [], appr = null, prop = null, helis = [];
  G.register({
    name: 'skytraffic', label: 'Liberando o espaço aéreo…',
    async init() {
      G.noReflect = G.noReflect || [];
      AG = buildAirlinerGeos();
      winTex = paintAtlas(LIVERIES[0], true);
      LIVERIES.forEach((L) => airMats.push(new T.MeshStandardMaterial({ map: paintAtlas(L, false), emissiveMap: winTex, emissive: 0xffffff, emissiveIntensity: 0, metalness: 0.3, roughness: 0.34 })));
      // contrail material (soft edges via alphaMap across the ribbon)
      { const c = G.cv(4, 64), g = c.getContext('2d'); for (let y = 0; y < 64; y++) { const v = Math.exp(-Math.pow((y / 63 - 0.5) * 3.6, 2)) * 255 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, 4, 1); }
        trailMat = new T.MeshBasicMaterial({ color: 0xffffff, alphaMap: new T.CanvasTexture(c), vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, fog: true }); }
      // approach line clears the western hills by 95 m
      Y0 = 60; for (let x = XR + 300; x < 1500; x += 25) for (const dz of [-40, 0, 40]) Y0 = Math.max(Y0, G.terrain(x, ZR + dz) + 95 - (x - XR) * SL, tall(x, ZR) + 90 - (x - XR) * SL);
      for (let i = 0; i < 2; i++) { const a = makeAirliner(i); a.trail = makeTrail(); spawnCruise(a, 0, i ? 75 : 5200 / 165); jets.push(a); }
      appr = makeAirliner(2); spawnApproach(appr, 0, 80, true);
      PR = buildProp(); prop = makeProp();
      heliMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.25 });
      heliDisc = new T.MeshBasicMaterial({ map: discTex(3, true), transparent: true, depthWrite: false, side: T.DoubleSide, color: 0x1a1a1a });
      helis.push(makeHeli('police'), makeHeli('news'));
      G.sky = G.sky; G.air = { jets, appr, prop, helis }; // debug handle
    },
    onTime(p) {
      night = p.night || 0; nightK = G.clamp((night - 0.08) / 0.5, 0, 1);
      SH.uDay.value = 1 - G.clamp(night * 1.6, 0, 1);
      for (const m of airMats) m.emissiveIntensity = 0.15 + 1.6 * nightK;
      if (trailMat) { const n = p.n || ''; trailMat.color.set(night > 0.5 ? '#5d6b86' : /Pôr/.test(n) ? '#ffc0a0' : /Aman/.test(n) ? '#ffd9cc' : '#ffffff'); }
    },
    update(dt, t) {
      camPos.copy(G.camera.position); SH.uTime.value = t;
      SH.uPx.value = G.renderer.domElement.height / (2 * Math.tan((G.camera.fov * D2R) / 2));
      if (!A && G.AC && G.AC.state !== 'closed') initAudio();
      // cruise jets
      for (const a of jets) {
        if (!a.live) { if (t > a.next) spawnCruise(a, t, 0); else { a.g.visible = a.trail.visible = false; continue; } }
        const s = (t - a.t0) * a.v; a.pos.copy(a.A).addScaledVector(a.dir, s); a.vel.copy(a.dir).multiplyScalar(a.v);
        a.g.rotation.set(0, a.h, 0); a.g.visible = a.trail.visible = true;
        updateTrail(a, t);
        if (t - a.t0 > a.dur) { a.live = false; a.next = t + 5 + R() * 25; }
        a.lights.material.uniforms.uLand.value = 0;
      }
      // approach / departure
      { const a = appr;
        if (!a.live && t > a.next) spawnApproach(a, t, 0);
        a.g.visible = a.live;
        if (a.live) { placeApproach(a, t); a.g.rotation.set(-a.pitch, a.h, 0); if (t - a.t0 > a.dur) { a.live = false; a.next = t + 15 + R() * 40; } }
        a.lights.material.uniforms.uLand.value = a.land; a.lights.material.uniforms.uFwd.value.set(Math.sin(a.h), 0, Math.cos(a.h));
        a.beam.visible = a.live && a.land > 0 && nightK > 0.3; a.beam.material.uniforms.uA.value = 0.16 * nightK; }
      updateProp(prop, dt, t);
      for (const h of helis) { updateHeli(h, dt, t); h.lights.material.uniforms.uFwd.value.set(Math.sin(h.h), 0, Math.cos(h.h)); h.lights.material.uniforms.uLand.value = nightK > 0.5 ? 1 : 0; }
      if (TEST) placeTest(t);
      if (A) for (const a of AIR) updateVoice(a, dt);
    },
  });

  // ------------------------------------------------------------------ harness test placement (only with ?planetest=)
  function placeTest(t) {
    const cam = G.camera; cam.getWorldDirection(fwdV); const base = tA.copy(cam.position).addScaledVector(fwdV, TD);
    const yaw = Math.atan2(fwdV.x, fwdV.z) + TH;
    if (TEST === 'jet' || TEST === 'trail') { const a = jets[0]; a.live = true; a.dir.set(Math.sin(yaw), 0, Math.cos(yaw)); a.h = yaw; a.A.copy(base).addScaledVector(a.dir, -a.v * (t - a.t0)); a.dur = 1e9;
      a.pos.copy(base); a.g.rotation.set(0, yaw, 0); updateTrail(a, t); jets[1].g.visible = jets[1].trail.visible = false; appr.g.visible = false; }
    if (TEST === 'gear') { const a = appr; a.live = true; a.dur = 1e9; a.role = 'arr'; a.land = 1; a.mesh.geometry = AG.withGear; a.pos.copy(base); a.h = yaw; a.g.rotation.set(-2.5 * D2R, yaw, 0); a.g.visible = true;
      a.lights.material.uniforms.uLand.value = 1; a.lights.material.uniforms.uFwd.value.set(Math.sin(yaw), 0, Math.cos(yaw)); a.beam.visible = nightK > 0.3; a.beam.material.uniforms.uA.value = 0.16 * nightK; for (const j of jets) j.g.visible = j.trail.visible = false; }
    if (TEST === 'heli' || TEST === 'news') { const a = helis[TEST === 'heli' ? 0 : 1]; a.pos.copy(base); a.h = yaw; a.g.rotation.set(0.06, yaw, 0.08); a.g.updateMatrixWorld();
      if (a.cone && nightK > 0.5) { a.cone.visible = a.pool.visible = true; const src = tC.set(0, -0.85, 1.6).applyMatrix4(a.g.matrixWorld); a.tgt.set(base.x + 30, G.ground(base.x + 30, base.z), base.z); const d = tB.subVectors(a.tgt, src), L = d.length(); d.divideScalar(L); const rr = L * Math.tan(5.5 * D2R);
        a.cone.position.copy(src); a.cone.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), d); a.cone.scale.set(rr, L, rr); a.cone.material.uniforms.uA.value = 0.32 * nightK; a.pool.position.set(a.tgt.x, a.tgt.y + 0.15, a.tgt.z); a.pool.scale.setScalar(rr * 1.25); a.pool.material.uniforms.uA.value = 0.9 * nightK; } }
  }
})();

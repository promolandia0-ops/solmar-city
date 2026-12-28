// ============================================================================
// SOLMAR CITY — beachlife.js  (owner: Agente Praia Viva)
// Life on the sand:
//  * barracas: feira rows next to the calçadão + bars/surf schools near the water
//    (água de coco, açaí, caipirinha, surf rental, cadeira/guarda-sol, churrasquinho
//    with smoke, canga racks). Canvas sign atlas in Portuguese, string lights at
//    night. Merged per cluster (≈4 draw calls per cluster) + colliders.
//  * people (skinned, reuse people.js models + clips, pool of ≤24 bodies bound to
//    the nearest "roles"): vendors, customers queueing/buying/walking off with a
//    coconut, chat circles (talker gestures, listeners turn their heads, pointing
//    at the sea), couples walking side by side, friends meeting, people sitting
//    at the bar tables, watchers on the shore, a beach-volleyball rally.
//  * surf: surfers on shaped boards (instanced, baked poses) waiting, paddling,
//    popping up and riding the faces of the breaking waves, wipe-outs with spray;
//    swimmers bobbing in the shallows. Big surf needs the ocean.js surf-zone patch
//    (G.surfPatched); without it they ride the small shore break.
//  * sound: crowd murmur near the stalls, grill sizzle, wave crashes.
// ============================================================================
(function () {
  const G = window.G, T = G.T;
  const QS = new URLSearchParams(location.search);
  const TAU = Math.PI * 2, R = G.R, rnd = Math.random;
  const sm = G.smooth, clamp = G.clamp, lerp = G.lerp;
  G.noReflect = G.noReflect || [];
  const NR = (o) => { G.noReflect.push(o); return o; };
  const fract = (x) => x - Math.floor(x);

  // ================================================================== SURF ZONE MATH
  // Same formulas as the ocean.js patch (keep in sync): big plunging sets in z∈[250,600].
  const SURF = (G.SURF = { z0: 250, z1: 600, amp: 2.2 });
  const zoneW = (z) => sm(SURF.z0 - 60, SURF.z0, z) * (1 - sm(SURF.z1, SURF.z1 + 60, z));
  const shoreOf = (x, z) => Math.min(x - G.coastX(z), Math.hypot(x - G.LIGHTHOUSE.x, z - G.LIGHTHOUSE.z) - 98);
  const bigPh = (shore, x, z, t) => shore * 0.12 + t * 0.75 + Math.sin(z * 0.013) * 1.2 + G.noise(x * 0.01, z * 0.01);
  const smallPh = (shore, x, z, t) => shore * 0.21 + t * 1.7 + Math.sin(z * 0.021) * 1.6 + G.noise(x * 0.02, z * 0.02) * 2;
  const prof = (q) => Math.min(1, Math.pow(1 - q, 2.2) * sm(0, 0.12, q) * 1.315);
  const bigEnv = (shore, z, t) => sm(4, 30, shore) * (1 - sm(90, 170, shore)) * lerp(1, 0.55, sm(30, 150, shore)) * (0.75 + 0.25 * Math.sin(t * 0.11 + z * 0.004));
  G.surfHeight = (x, z, t) => {
    const shore = shoreOf(x, z);
    const sA = 0.55 * sm(4, 22, shore) * (1 - sm(55, 120, shore));
    const base = sA > 0 ? Math.pow(0.5 + 0.5 * Math.sin(smallPh(shore, x, z, t)), 4) * sA : 0;
    const zn = G.surfPatched ? zoneW(z) : 0;
    if (zn <= 0) return base;
    const big = SURF.amp * bigEnv(shore, z, t) * (prof(fract(bigPh(shore, x, z, t) / TAU)) - 0.34);
    return lerp(base, big, zn);
  };
  const seaY = (G.seaY = (x, z, t) => (G.waveHeight ? G.waveHeight(x, z, t) : G.WL) + G.surfHeight(x, z, t));

  // ================================================================== GEOMETRY HELPERS
  const lin = (hex) => new T.Color(hex);
  const colz = (g, hex) => G.colorize(g, hex);
  const B = (w, h, d, x, y, z, c) => { const g = new T.BoxGeometry(w, h, d); g.translate(x, y, z); return colz(g, c); };
  const Cy = (rt, rb, h, seg, x, y, z, c, open = false) => { const g = new T.CylinderGeometry(rt, rb, h, seg, 1, open); g.translate(x, y, z); return colz(g, c); };
  const Sp = (r, x, y, z, c, det = 1) => { const g = new T.IcosahedronGeometry(r, det); g.translate(x, y, z); return colz(g, c); };
  const ATL = 2048;
  // plane mapped onto a pixel rectangle of the sign atlas
  function atlasPlane(w, h, px0, py0, px1, py1, flip = false) {
    const g = new T.PlaneGeometry(w, h), uv = g.attributes.uv;
    const u0 = px0 / ATL, u1 = px1 / ATL, vT = 1 - py0 / ATL, vB = 1 - py1 / ATL;
    for (let i = 0; i < uv.count; i++) { let u = uv.getX(i); if (flip) u = 1 - u; uv.setXY(i, u0 + u * (u1 - u0), vB + uv.getY(i) * (vT - vB)); }
    return g;
  }
  const withAw = (g, aw) => { g = g.index ? g.toNonIndexed() : g; g.setAttribute('aw', new T.BufferAttribute(new Float32Array(g.attributes.position.count).fill(aw), 1)); return g; };
  const glowSp = (r, x, y, z, c, aw = 0) => withAw(Sp(r, x, y, z, c, 0), aw);
  const glowBox = (w, h, d, x, y, z, c, aw = 1) => withAw(B(w, h, d, x, y, z, c), aw);

  // ================================================================== SIGN ATLAS
  const STALL = {
    coco: { col: '#2e9e4f', banner: 0, menu: 0, counter: '#e9e2cf' },
    acai: { col: '#5b2a86', banner: 1, menu: 1, counter: '#f2ede4' },
    bar: { col: '#c1121f', banner: 2, menu: 2, counter: '#7a5230' },
    surf: { col: '#1d6fa3', banner: 3, menu: -1, counter: '#e7e2d6' },
    cadeira: { col: '#f4b400', banner: 4, menu: -1, counter: '#f2ede4' },
    churras: { col: '#e76f51', banner: 5, menu: 3, counter: '#5c4433' },
  };
  const BANNERS = [
    ['ÁGUA DE COCO GELADA', '#2e9e4f', '#ffffff'], ['AÇAÍ NA TIGELA • SUCOS', '#5b2a86', '#ffffff'], ['CAIPIRINHA • CERVEJA GELADA', '#c1121f', '#ffffff'],
    ['ALUGUEL DE PRANCHAS • AULAS DE SURF', '#1d6fa3', '#ffffff'], ['CADEIRA + GUARDA-SOL  R$ 15', '#f4b400', '#1b1b1b'], ['CHURRASQUINHO • QUEIJO COALHO', '#e76f51', '#ffffff'],
    ['BARRACA DO JAIME • DRINKS & PETISCOS', '#0f766e', '#ffffff'], ['CANGAS • CHAPÉUS • ÓCULOS', '#ff7aa2', '#ffffff'],
  ];
  const MENUS = [
    ['ÁGUA DE COCO', ['Coco gelado  R$ 8', 'Coco c/ canudo  R$ 9', 'Mate limão  R$ 7', 'Biscoito Globo  R$ 5', 'Picolé  R$ 6']],
    ['AÇAÍ', ['300 ml  R$ 15', '500 ml  R$ 22', '+ granola  R$ 2', '+ banana  R$ 2', 'Tapioca  R$ 12']],
    ['DRINKS', ['Caipirinha  R$ 18', 'Caipiroska  R$ 20', 'Cerveja lata  R$ 8', 'Água  R$ 4', 'Refri  R$ 6']],
    ['ESPETINHOS', ['Carne  R$ 10', 'Frango  R$ 9', 'Queijo coalho  R$ 10', 'Linguiça  R$ 9', 'Kafta  R$ 11']],
  ];
  const BAN_H = 160, MENU_Y = 1280, MENU_W = 340, CANGA_X = 1360, CANGA_W = 344, CANGA_H = 384;
  function buildAtlas() {
    const c = G.cv(ATL, ATL), g = c.getContext('2d');
    const font = (s, w = 800) => `${w} ${s}px "Barlow Condensed", "Arial Narrow", Impact, Arial, sans-serif`;
    BANNERS.forEach(([txt, bg, fg], i) => {
      const y = i * BAN_H;
      g.fillStyle = bg; g.fillRect(0, y, ATL, BAN_H);
      // subtle fabric shading + white piping
      const gr = g.createLinearGradient(0, y, 0, y + BAN_H); gr.addColorStop(0, 'rgba(255,255,255,0.18)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.22)');
      g.fillStyle = gr; g.fillRect(0, y, ATL, BAN_H);
      g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(0, y + 6, ATL, 5); g.fillRect(0, y + BAN_H - 11, ATL, 5);
      // scallops at the bottom
      g.fillStyle = 'rgba(0,0,0,0.25)'; for (let x = 0; x < ATL; x += 64) { g.beginPath(); g.arc(x + 32, y + BAN_H - 2, 26, Math.PI, 0); g.fill(); }
      let s = 112; g.font = font(s); while (g.measureText(txt).width > 1780 && s > 40) { s -= 4; g.font = font(s); }
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillText(txt, ATL / 2 + 4, y + BAN_H / 2 + 4);
      g.fillStyle = fg; g.fillText(txt, ATL / 2, y + BAN_H / 2);
      // emblems at both ends (sun / coconut / star)
      for (const ex of [90, ATL - 90]) {
        g.fillStyle = fg; g.beginPath(); g.arc(ex, y + BAN_H / 2, 42, 0, TAU); g.fill();
        g.fillStyle = bg; g.beginPath(); g.arc(ex, y + BAN_H / 2, 30, 0, TAU); g.fill();
        g.fillStyle = '#ffd166'; g.beginPath(); g.arc(ex, y + BAN_H / 2, 18, 0, TAU); g.fill();
      }
    });
    // chalk menus
    MENUS.forEach(([title, lines], i) => {
      const x = i * MENU_W, y = MENU_Y, w = MENU_W, h = ATL - MENU_Y;
      g.fillStyle = '#6b4a2b'; g.fillRect(x, y, w, h);
      g.fillStyle = '#1f2b24'; g.fillRect(x + 16, y + 16, w - 32, h - 32);
      for (let k = 0; k < 400; k++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.04})`; g.fillRect(x + 16 + Math.random() * (w - 32), y + 16 + Math.random() * (h - 32), 3, 3); }
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#ffd166'; g.font = font(64); g.fillText(title, x + w / 2, y + 90);
      g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x + 40, y + 140); g.lineTo(x + w - 40, y + 140); g.stroke();
      g.font = font(40, 600);
      lines.forEach((l, k) => { g.fillStyle = k % 2 ? '#f1faee' : '#ffffff'; g.fillText(l, x + w / 2, y + 205 + k * 98); });
      g.fillStyle = '#ff7aa2'; g.font = font(36, 700); g.fillText('PIX • CARTÃO', x + w / 2, y + h - 60);
    });
    // cangas (beach sarongs)
    const cangas = [
      (x, y, w, h) => { g.fillStyle = '#009c3b'; g.fillRect(x, y, w, h); g.fillStyle = '#ffdf00'; g.beginPath(); g.moveTo(x + w / 2, y + 30); g.lineTo(x + w - 20, y + h / 2); g.lineTo(x + w / 2, y + h - 30); g.lineTo(x + 20, y + h / 2); g.fill(); g.fillStyle = '#002776'; g.beginPath(); g.arc(x + w / 2, y + h / 2, w * 0.24, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); g.arc(x + w / 2, y + h / 2 + 50, w * 0.32, -2.3, -0.85); g.stroke(); },
      (x, y, w, h) => { const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#ff7b00'); gr.addColorStop(0.5, '#ff006e'); gr.addColorStop(1, '#3a0ca3'); g.fillStyle = gr; g.fillRect(x, y, w, h); g.fillStyle = '#ffd166'; g.beginPath(); g.arc(x + w / 2, y + h * 0.45, 60, 0, TAU); g.fill(); g.fillStyle = '#240046'; for (let k = 0; k < 5; k++) g.fillRect(x, y + h * 0.62 + k * 22, w, 9); },
      (x, y, w, h) => { g.fillStyle = '#0b6e4f'; g.fillRect(x, y, w, h); for (let k = 0; k < 14; k++) { g.save(); g.translate(x + Math.random() * w, y + Math.random() * h); g.rotate(Math.random() * TAU); g.fillStyle = k % 3 ? '#38b000' : '#9ef01a'; g.beginPath(); g.ellipse(0, 0, 70, 20, 0, 0, TAU); g.fill(); g.restore(); } for (let k = 0; k < 6; k++) { g.fillStyle = '#ff5d8f'; g.beginPath(); g.arc(x + Math.random() * w, y + Math.random() * h, 16, 0, TAU); g.fill(); } },
      (x, y, w, h) => { g.fillStyle = '#ffbe0b'; g.fillRect(x, y, w, h); const cx = x + w / 2, cy = y + h / 2; for (let r = 150; r > 10; r -= 22) { g.strokeStyle = ['#fb5607', '#8338ec', '#3a86ff', '#ff006e'][(r / 22) % 4 | 0]; g.lineWidth = 9; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke(); } },
    ];
    cangas.forEach((f, i) => { const x = CANGA_X + (i % 2) * CANGA_W, y = MENU_Y + ((i / 2) | 0) * CANGA_H; g.save(); g.beginPath(); g.rect(x, y, CANGA_W, CANGA_H); g.clip(); f(x, y, CANGA_W, CANGA_H); g.fillStyle = 'rgba(255,255,255,0.8)'; for (let k = 0; k < CANGA_W; k += 12) g.fillRect(x + k, y + CANGA_H - 14, 5, 14); g.restore(); });
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = G.maxAniso || 4; t.generateMipmaps = true;
    return t;
  }
  function fabricTex() {
    const c = G.cv(128, 32), g = c.getContext('2d');
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#e3e3e3'; g.fillRect(i * 16, 0, 16, 32); }
    for (let k = 0; k < 600; k++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`; g.fillRect(Math.random() * 128, Math.random() * 32, 1, 1); }
    return G.tex(c, 1, 1);
  }

  // ================================================================== SURFBOARD
  function makeBoard() {
    const NU = 30, NV = 10, L = 2.1, W = 0.54, TH = 0.07, pos = [], col = [], idx = [];
    const half = (u) => (W / 2) * Math.pow(Math.sin(Math.PI * Math.min(1, 0.075 + u * 0.925)), 0.55);
    const rock = (u) => (u > 0.5 ? 0.17 * Math.pow((u - 0.5) / 0.5, 2.3) : 0.05 * Math.pow((0.5 - u) / 0.5, 2));
    const thick = (u) => TH * Math.pow(Math.sin(Math.PI * (0.04 + u * 0.92)), 0.5);
    for (const side of [1, -1]) {
      const o = pos.length / 3;
      for (let i = 0; i <= NU; i++) {
        const u = i / NU;
        for (let j = 0; j <= NV; j++) {
          const v = -1 + (2 * j) / NV;
          const y = rock(u) + side * thick(u) * 0.5 * (side > 0 ? Math.sqrt(Math.max(0, 1 - v * v * v * v)) : Math.pow(Math.max(0, 1 - v * v), 0.35));
          pos.push(v * half(u), y, (u - 0.5) * L);
          const str = side > 0 && Math.abs(v) < 0.05 && u > 0.02 && u < 0.97;
          if (str) col.push(0.45, 0.33, 0.22); else if (side > 0 && Math.abs(v) > 0.82) col.push(0.8, 0.8, 0.8); else col.push(side > 0 ? 1 : 0.9, side > 0 ? 1 : 0.9, side > 0 ? 1 : 0.9);
        }
      }
      for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
        const a = o + i * (NV + 1) + j, b = a + 1, c = a + NV + 1, d = c + 1;
        if (side > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
      }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    // thruster fins
    const fins = [];
    for (const [fx, fz, s, toe] of [[0, -0.98, 1, 0], [0.15, -0.86, 0.85, 0.08], [-0.15, -0.86, 0.85, -0.08]]) {
      const f = new T.BufferGeometry(), y0 = rock(0.06) - 0.02;
      f.setAttribute('position', new T.Float32BufferAttribute([0, y0, 0.07 * s, 0, y0, -0.06 * s, 0, y0 - 0.12 * s, -0.09 * s, 0, y0, -0.06 * s, 0, y0, 0.07 * s, 0, y0 - 0.12 * s, -0.09 * s], 3));
      f.rotateY(toe); f.translate(fx, 0, fz); fins.push(colz(f, '#1a1a1a'));
    }
    fins.forEach((f) => f.computeVertexNormals());
    return T.BufferGeometryUtils.mergeBufferGeometries([g.toNonIndexed(), ...fins], false);
  }

  // ================================================================== STALLS
  const clusters = [];
  const stallsAll = [], grills = [], boardsStatic = [], seats = [];
  // local frame: front = +Z (customers side), counter across X. rotY(h) + translate.
  function stallParts(type, opt, P) {
    const S = STALL[type], fab = S.col, ban = opt.banner != null ? opt.banner : S.banner;
    // tent: poles, pyramid roof, valances, front banner
    for (const sx of [-1.45, 1.45]) for (const sz of [-1.45, 1.45]) P.solid.push(Cy(0.03, 0.03, 2.55, 6, sx, 1.075, sz, '#d9d9d9'));
    const roof = new T.ConeGeometry(2.12, 0.72, 4, 1, true); roof.rotateY(Math.PI / 4); roof.translate(0, 2.35 + 0.36, 0); P.fabric.push(colz(roof, fab));
    P.fabric.push(B(3.0, 0.32, 0.02, 0, 2.19, -1.5, fab), B(0.02, 0.32, 3.0, -1.5, 2.19, 0, fab), B(0.02, 0.32, 3.0, 1.5, 2.19, 0, fab), B(3.0, 0.32, 0.015, 0, 2.19, 1.49, fab));
    const bp = atlasPlane(3.0, 0.32, 0, ban * BAN_H, ATL, ban * BAN_H + BAN_H); bp.translate(0, 2.19, 1.502); P.sign.push(bp);
    const bb = atlasPlane(3.0, 0.32, 0, ban * BAN_H, ATL, ban * BAN_H + BAN_H, true); bb.rotateY(Math.PI); bb.translate(0, 2.19, -1.512); P.sign.push(bb);
    // string lights along the front + sides (warm bulbs, bright at night)
    for (let k = 0; k <= 10; k++) { const u = k / 10; P.glow.push(glowSp(0.035, -1.45 + u * 2.9, 2.0 - 0.09 * Math.sin(Math.PI * u), 1.52, k % 3 === 0 ? '#ffb347' : '#ffe2a8')); }
    for (const sx of [-1.52, 1.52]) for (let k = 1; k < 6; k++) { const u = k / 6; P.glow.push(glowSp(0.03, sx, 2.0 - 0.07 * Math.sin(Math.PI * u), 1.45 - u * 2.9, '#ffe2a8')); }
    if (type !== 'churras') {
      // counter with branded front, back table
      P.solid.push(B(2.7, 0.95, 0.62, 0, 0.475, 0.92, S.counter), B(2.86, 0.05, 0.76, 0, 0.975, 0.92, '#f6f1e6'));
      const fp = atlasPlane(2.5, 0.27, 0, ban * BAN_H, ATL, ban * BAN_H + BAN_H); fp.translate(0, 0.72, 1.236); P.sign.push(fp);
    }
    P.solid.push(B(2.6, 0.06, 0.55, 0, 0.78, -1.1, '#a57a4c'), B(0.06, 0.78, 0.06, -1.25, 0.39, -1.3, '#7a5a3a'), B(0.06, 0.78, 0.06, 1.25, 0.39, -1.3, '#7a5a3a'), B(0.06, 0.78, 0.06, -1.25, 0.39, -0.9, '#7a5a3a'), B(0.06, 0.78, 0.06, 1.25, 0.39, -0.9, '#7a5a3a'));
    const cooler = (x, z, c1, c2, r = 0) => { const a = B(0.72, 0.42, 0.44, 0, 0.21, 0, c1), b = B(0.75, 0.07, 0.47, 0, 0.45, 0, c2), h = B(0.3, 0.04, 0.05, 0, 0.5, 0, '#222'); for (const g of [a, b, h]) { g.rotateY(r); g.translate(x, 0, z); P.solid.push(g); } };
    const menu = () => { if (S.menu < 0) return; const mx = S.menu * MENU_W; const fr = []; const pl = atlasPlane(0.62, 0.86, mx, MENU_Y, mx + MENU_W, ATL); pl.translate(0, 0.43, 0.02); pl.rotateX(-0.2); pl.translate(0, 0.08, 0); pl.rotateY(-0.35); pl.translate(1.95, 0, 1.85); P.sign.push(pl);
      fr.push(B(0.66, 0.92, 0.035, 0, 0.46, 0, '#6b4a2b')); const b2 = B(0.66, 0.92, 0.035, 0, 0.46, 0, '#6b4a2b'); b2.translate(0, 0, -0.06); b2.rotateX(0.2); b2.translate(0, 0, -0.18); fr.push(b2);
      for (const f of fr) { f.rotateX(-0.2); f.translate(0, 0.08, -0.005); f.rotateY(-0.35); f.translate(1.95, 0, 1.85); P.solid.push(f); } };
    const cocoC = ['#4f8a2b', '#5c9a33', '#6aa33a', '#86a83f', '#3f7a25'];
    if (type === 'coco') {
      for (let k = 0; k < 9; k++) { const x = -1.0 + (k % 5) * 0.24 + (k >= 5 ? 0.12 : 0), y = k >= 5 ? 1.26 : 1.1, z = 0.85 + (k >= 5 ? 0 : (k % 2) * 0.05); P.solid.push(Sp(0.11, x, y, z, cocoC[k % 5])); }
      for (let k = 0; k < 3; k++) { P.solid.push(Sp(0.11, 0.6 + k * 0.25, 1.1, 0.9, cocoC[(k + 2) % 5]), Cy(0.05, 0.05, 0.02, 8, 0.6 + k * 0.25, 1.215, 0.9, '#f3f0d8'), Cy(0.006, 0.006, 0.22, 4, 0.62 + k * 0.25, 1.3, 0.9, k % 2 ? '#ff4d6d' : '#4cc9f0')); }
      // big heap on the sand next to the stall
      for (let k = 0; k < 22; k++) { const a = R() * TAU, r = Math.sqrt(R()) * 0.55, hgt = 0.1 + (0.55 - r) * 0.55 * R(); P.solid.push(Sp(0.115, 2.05 + Math.cos(a) * r, hgt, 0.4 + Math.sin(a) * r, cocoC[k % 5])); }
      cooler(-0.85, -0.45, '#f4f4f4', '#e8e8e8'); cooler(0.2, -0.5, '#1d4e89', '#f4f4f4');
      // hanging bunch of coconuts from the roof edge
      for (let k = 0; k < 4; k++) P.solid.push(Sp(0.1, -1.25 + (k % 2) * 0.12, 1.75 - k * 0.09, 1.42, cocoC[k]));
      menu();
    } else if (type === 'acai') {
      P.solid.push(Cy(0.2, 0.18, 0.34, 12, -0.8, 1.17, 0.85, '#f2f2f2'), Cy(0.19, 0.19, 0.02, 12, -0.8, 1.345, 0.85, '#3d1450'));
      for (let k = 0; k < 6; k++) P.solid.push(Cy(0.055, 0.04, 0.12, 8, -0.3 + k * 0.17, 1.06, 1.05, '#f7f7f7'), Cy(0.05, 0.05, 0.02, 8, -0.3 + k * 0.17, 1.12, 1.05, '#4a1460'));
      for (let k = 0; k < 4; k++) P.solid.push(Cy(0.05, 0.04, 0.3 + k * 0.0, 8, 0.6 + (k % 2) * 0.11, 1.15, 0.7 + ((k / 2) | 0) * 0.11, '#f7f7f7'));
      for (let k = 0; k < 5; k++) { const g = new T.TorusGeometry(0.09, 0.025, 5, 10, 2.2); g.rotateZ(1.9); g.translate(0.2 + k * 0.05, 1.13, 0.72); P.solid.push(colz(g, '#f5d000')); }
      for (let k = 0; k < 10; k++) P.solid.push(Sp(0.025, 0.95 + (k % 4) * 0.05, 1.03, 0.65 + ((k / 4) | 0) * 0.05, '#d00000', 0));
      cooler(-0.9, -0.45, '#f4f4f4', '#e8e8e8'); cooler(0.9, -0.5, '#6a1b9a', '#f4f4f4');
      menu();
    } else if (type === 'bar') {
      const bc = ['#1b5e20', '#6d3b07', '#cfd8dc', '#2e7d32', '#8d6e63'];
      for (let k = 0; k < 10; k++) { const x = -1.15 + k * 0.13, c = bc[k % 5]; P.solid.push(Cy(0.035, 0.035, 0.2, 8, x, 1.1, 0.68, c), Cy(0.012, 0.03, 0.09, 6, x, 1.245, 0.68, c)); }
      for (let k = 0; k < 14; k++) P.solid.push(Sp(0.03, 0.5 + (k % 5) * 0.06, 1.03 + ((k / 5) | 0) * 0.035, 1.05 - ((k / 5) | 0) * 0.03, k % 3 ? '#76c043' : '#9bd35a', 0));
      for (let k = 0; k < 4; k++) P.solid.push(Cy(0.04, 0.032, 0.11, 8, 0.05 + k * 0.11, 1.055, 1.12, '#dfe9ea'));
      // bottles on the back shelf
      for (let k = 0; k < 12; k++) { const x = -1.1 + k * 0.2, c = bc[(k + 2) % 5]; P.solid.push(Cy(0.04, 0.04, 0.26, 8, x, 0.94, -1.1, c), Cy(0.014, 0.035, 0.1, 6, x, 1.12, -1.1, c)); }
      cooler(-0.8, -0.4, '#1565c0', '#f4f4f4'); cooler(0.25, -0.45, '#c62828', '#f4f4f4'); cooler(2.0, 1.0, '#1565c0', '#f4f4f4', 0.4);
      menu();
    } else if (type === 'surf') {
      P.solid.push(B(0.5, 0.18, 0.12, -0.7, 1.09, 0.85, '#f2f2f2'), B(0.12, 0.06, 0.08, 0.1, 1.03, 0.9, '#ffd166'), B(0.12, 0.06, 0.08, 0.3, 1.03, 0.85, '#90e0ef'));
      for (let k = 0; k < 3; k++) { const g = new T.TorusGeometry(0.12, 0.012, 4, 14); g.rotateX(Math.PI / 2); g.translate(0.7 + k * 0.08, 1.02, 0.9); P.solid.push(colz(g, '#111')); }
      // board rack beside the tent (boards are instances of the shared surfboard mesh)
      P.solid.push(B(0.08, 1.3, 0.08, 2.0, 0.65, -1.2, '#8a6a43'), B(0.08, 1.3, 0.08, 2.0, 0.65, 1.2, '#8a6a43'), B(0.08, 0.08, 2.5, 2.0, 1.25, 0, '#8a6a43'), B(0.6, 0.08, 2.5, 2.0, 0.12, 0, '#8a6a43'));
      const bcol = ['#ffffff', '#ffd166', '#06d6a0', '#ef476f', '#118ab2', '#f4a261', '#ffffff'];
      for (let k = 0; k < 7; k++) P.boards.push({ x: 1.82 + (k % 2) * 0.36, y: 1.1, z: -1.05 + k * 0.35, rx: -Math.PI / 2 + (k % 2 ? 0.28 : -0.28), ry: Math.PI / 2, rz: 0, s: k % 3 === 0 ? 1.3 : 1, c: bcol[k] });
      cooler(-0.8, -0.45, '#f4f4f4', '#e8e8e8');
    } else if (type === 'cadeira') {
      // stacks of folding beach chairs + closed umbrellas in a bucket
      const cc = ['#1d6fa3', '#f4b400', '#e63946', '#2a9d8f'];
      for (let s = 0; s < 2; s++) for (let k = 0; k < 6; k++) { const g = B(0.55, 0.04, 1.1, 0, 0, 0, cc[(k + s) % 4]); g.rotateX(-1.25); g.translate(1.85 + s * 0.65, 0.55, -0.5 + k * 0.06); P.solid.push(g); }
      P.solid.push(Cy(0.22, 0.18, 0.4, 10, -2.0, 0.2, 0.9, '#3a3a3a'));
      for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU, x = -2.0 + Math.cos(a) * 0.09, z = 0.9 + Math.sin(a) * 0.09, c = ['#e63946', '#ffd166', '#06d6a0', '#118ab2', '#ff7f11', '#ffffff'][k];
        const g = Cy(0.02, 0.02, 2.2, 4, 0, 1.1, 0, '#e8e8e8'), u = Cy(0.11, 0.03, 1.1, 8, 0, 1.6, 0, c); for (const q of [g, u]) { q.rotateZ(Math.cos(a) * 0.08); q.rotateX(Math.sin(a) * 0.08); q.translate(x, 0, z); P.solid.push(q); } }
      cooler(-0.8, -0.45, '#f4f4f4', '#e8e8e8');
    } else if (type === 'churras') {
      // charcoal grill on legs + side table, skewers on the coals
      P.solid.push(B(1.35, 0.24, 0.42, 0, 0.86, 1.0, '#2b2b2b'), B(1.4, 0.03, 0.47, 0, 0.99, 1.0, '#444'));
      for (const sx of [-0.62, 0.62]) for (const sz of [0.82, 1.18]) P.solid.push(Cy(0.02, 0.02, 0.76, 5, sx, 0.38, sz, '#333'));
      P.glow.push(glowBox(1.25, 0.03, 0.34, 0, 0.985, 1.0, '#ff5a1f', 1));
      for (let k = 0; k < 9; k++) { const x = -0.5 + k * 0.125; P.solid.push(B(0.008, 0.008, 0.62, x, 1.03, 1.0, '#d9c7a1')); for (let m = 0; m < 4; m++) P.solid.push(B(0.05, 0.045, 0.05, x, 1.04, 0.86 + m * 0.07, k % 3 === 2 ? '#f0d58c' : k % 3 === 1 ? '#b5651d' : '#7b3f00')); }
      P.solid.push(B(0.9, 0.05, 0.6, -0.4, 0.8, 0.0, '#d9cbb0'), B(0.05, 0.8, 0.05, -0.8, 0.4, -0.25, '#777'), B(0.05, 0.8, 0.05, 0.0, 0.4, -0.25, '#777'), B(0.05, 0.8, 0.05, -0.8, 0.4, 0.25, '#777'), B(0.05, 0.8, 0.05, 0.0, 0.4, 0.25, '#777'));
      P.solid.push(Cy(0.11, 0.11, 0.2, 10, -0.6, 0.93, 0.0, '#f6e9c9'), Cy(0.06, 0.06, 0.14, 8, -0.25, 0.9, 0.05, '#c1121f'));
      cooler(1.0, -0.5, '#f4f4f4', '#e8e8e8');
      P.smoke = [0, 1.1, 1.0];
      menu();
    }
  }
  function cangaRack(P) {
    P.solid.push(Cy(0.03, 0.03, 2.3, 6, -1.1, 1.15, 0, '#8a6a43'), Cy(0.03, 0.03, 2.3, 6, 1.1, 1.15, 0, '#8a6a43'), Cy(0.025, 0.025, 2.3, 6, 0, 2.2, 0, '#8a6a43'));
    P.solid[P.solid.length - 1].rotateZ(0); { const g = P.solid.pop(); g.translate(0, -2.2, 0); g.rotateZ(Math.PI / 2); g.translate(0, 2.2, 0); P.solid.push(g); }
    for (let k = 0; k < 4; k++) {
      const x = CANGA_X + (k % 2) * CANGA_W, y = MENU_Y + ((k / 2) | 0) * CANGA_H;
      const f = atlasPlane(0.5, 1.15, x, y, x + CANGA_W, y + CANGA_H), b = atlasPlane(0.5, 1.15, x, y, x + CANGA_W, y + CANGA_H, true); b.rotateY(Math.PI);
      for (const g of [f, b]) { g.translate(0, -0.575, 0); g.rotateX(0.05 * (k % 2 ? 1 : -1)); g.translate(-0.8 + k * 0.53, 2.18, 0); P.sign.push(g); }
    }
    const bp = atlasPlane(2.3, 0.25, 0, 7 * BAN_H, ATL, 8 * BAN_H); bp.translate(0, 2.45, 0.02); P.sign.push(bp);
    const bb = atlasPlane(2.3, 0.25, 0, 7 * BAN_H, ATL, 8 * BAN_H, true); bb.rotateY(Math.PI); bb.translate(0, 2.45, -0.02); P.sign.push(bb);
    P.solid.push(B(2.4, 0.3, 0.03, 0, 2.45, 0, '#ff7aa2'));
    // straw hats + sunglasses on a little table
    P.solid.push(B(0.8, 0.05, 0.5, 0, 0.75, 0.7, '#d9cbb0'), B(0.05, 0.75, 0.05, -0.35, 0.37, 0.7, '#777'), B(0.05, 0.75, 0.05, 0.35, 0.37, 0.7, '#777'));
    for (let k = 0; k < 3; k++) { P.solid.push(Cy(0.17, 0.17, 0.015, 12, -0.25 + k * 0.25, 0.79 + k * 0.0, 0.7, '#e9c46a'), Cy(0.08, 0.09, 0.09, 10, -0.25 + k * 0.25, 0.84, 0.7, '#e9c46a'), Cy(0.081, 0.081, 0.025, 10, -0.25 + k * 0.25, 0.82, 0.7, ['#e63946', '#1d3557', '#2a9d8f'][k])); }
  }
  // white plastic table + chairs (the classic Brazilian beach bar set)
  function plasticSet(P, cx, cz, nChairs, outSeats) {
    P.solid.push(Cy(0.45, 0.45, 0.03, 16, cx, 0.72, cz, '#f4f4f2'), Cy(0.03, 0.03, 0.72, 6, cx, 0.36, cz, '#e8e8e6'), Cy(0.25, 0.3, 0.04, 10, cx, 0.02, cz, '#e8e8e6'));
    P.solid.push(Cy(0.035, 0.035, 0.2, 8, cx + 0.12, 0.84, cz, '#6d3b07'), Cy(0.04, 0.032, 0.11, 8, cx - 0.1, 0.79, cz + 0.1, '#dfe9ea'));
    // big umbrella over the table
    const um = new T.ConeGeometry(1.6, 0.5, 16, 1, true); um.translate(cx, 2.45, cz); P.fabric.push(colz(um, '#0f766e'));
    P.solid.push(Cy(0.025, 0.025, 2.4, 5, cx, 1.2, cz, '#e8e8e8'));
    for (let k = 0; k < nChairs; k++) {
      const a = (k / nChairs) * TAU + 0.4, x = cx + Math.sin(a) * 0.78, z = cz + Math.cos(a) * 0.78, h = a + Math.PI; // chair faces the table
      const parts = [B(0.44, 0.04, 0.42, 0, 0.42, 0, '#f4f4f2'), B(0.44, 0.42, 0.04, 0, 0.64, -0.21, '#f4f4f2'), B(0.035, 0.42, 0.035, -0.19, 0.21, 0.18, '#ebebea'), B(0.035, 0.42, 0.035, 0.19, 0.21, 0.18, '#ebebea'), B(0.035, 0.42, 0.035, -0.19, 0.21, -0.18, '#ebebea'), B(0.035, 0.42, 0.035, 0.19, 0.21, -0.18, '#ebebea'), B(0.04, 0.2, 0.38, -0.22, 0.56, 0, '#f4f4f2'), B(0.04, 0.2, 0.38, 0.22, 0.56, 0, '#f4f4f2')];
      for (const g of parts) { g.rotateY(h); g.translate(x, 0, z); P.solid.push(g); }
      outSeats.push({ lx: x, lz: z, lh: h });
    }
  }

  // collider overlap test (palms, kiosks, towers, earlier stalls)
  function overlaps(x0, x1, z0, z1) {
    for (let cx = Math.floor(x0 / 50); cx <= Math.floor(x1 / 50); cx++) for (let cz = Math.floor(z0 / 50); cz <= Math.floor(z1 / 50); cz++)
      for (const c of G.colsNear(cx * 50 + 1, cz * 50 + 1)) if (c.x1 > x0 && c.x0 < x1 && c.z1 > z0 && c.z0 < z1) return true;
    return false;
  }
  const _M = new T.Matrix4();
  function placeStall(cl, type, x, z, h, opt = {}) {
    // AABB of the footprint (h is a multiple of PI/2)
    const fx = Math.round(Math.sin(h)), fz = Math.round(Math.cos(h));
    const ext = opt.wide || 1.75;
    if (overlaps(x - ext, x + ext, z - ext, z + ext)) return null;
    const P = { solid: [], fabric: [], sign: [], glow: [], boards: [], smoke: null };
    if (type === 'canga') cangaRack(P); else stallParts(type, opt, P);
    const st = { type, x, z, h, y: G.ground(x, z), cl, busy: null, vendor: null, served: 0 };
    if (opt.tables) { st.seats = []; for (const [tx, tz] of opt.tables) plasticSet(P, tx, tz, 2 + (R() < 0.5 ? 1 : 0), st.seats); }
    _M.makeRotationY(h).setPosition(x, st.y - 0.02, z);
    for (const k of ['solid', 'fabric', 'sign', 'glow']) for (const g of P[k]) { g.applyMatrix4(_M); cl.geo[k].push(g); }
    for (const b of P.boards) { const v = new T.Vector3(b.x, b.y, b.z).applyMatrix4(_M); boardsStatic.push({ x: v.x, y: v.y, z: v.z, rx: b.rx, ry: b.ry + h, rz: b.rz, s: b.s, c: b.c }); }
    if (P.smoke) { const v = new T.Vector3(...P.smoke).applyMatrix4(_M); grills.push({ x: v.x, y: v.y, z: v.z, acc: 0 }); }
    // colliders: tent body (vendor area stays inside), counter front, racks
    const loc = (lx, lz) => [x + lx * Math.cos(h) + lz * Math.sin(h), z - lx * Math.sin(h) + lz * Math.cos(h)];
    const box = (ax0, ax1, az0, az1, hh) => { const [p0x, p0z] = loc(ax0, az0), [p1x, p1z] = loc(ax1, az1); G.addCol(Math.min(p0x, p1x), Math.max(p0x, p1x), Math.min(p0z, p1z), Math.max(p0z, p1z), st.y + hh, false); };
    if (type === 'canga') box(-1.2, 1.2, -0.15, 1.0, 2.4);
    else {
      box(-1.5, 1.5, -1.5, 1.25, 2.5);
      if (type === 'surf') box(1.6, 2.4, -1.3, 1.3, 1.4);
      if (type === 'cadeira') { box(1.5, 2.6, -0.8, 0.0, 1.2); box(-2.3, -1.7, 0.6, 1.2, 2.2); }
      if (type === 'coco') box(1.5, 2.65, -0.2, 1.0, 0.5);
      if (type === 'bar' && !opt.tables) box(1.6, 2.4, 0.6, 1.4, 0.6);
      if (S_HAS_MENU(type)) box(1.6, 2.3, 1.55, 2.15, 1.0);
      for (const s of st.seats || []) { const [sx, sz] = loc(s.lx, s.lz); s.x = sx; s.z = sz; s.h = s.lh + h; s.y = G.ground(sx, sz); }
      if (opt.tables) for (const [tx, tz] of opt.tables) { const [wx, wz] = loc(tx, tz); G.addCol(wx - 0.45, wx + 0.45, wz - 0.45, wz + 0.45, st.y + 0.8, false); }
    }
    // where the vendor stands and where a customer orders
    const [vx, vz] = loc(0, -0.25), [cx2, cz2] = loc(0, 2.0);
    st.vx = vx; st.vz = vz; st.cx = cx2; st.cz = cz2; st.fx = fx; st.fz = fz;
    cl.stalls.push(st); stallsAll.push(st);
    return st;
  }
  const S_HAS_MENU = (t) => STALL[t] && STALL[t].menu >= 0;

  let atlasTex = null, mats = null;
  function buildClusters() {
    atlasTex = buildAtlas();
    mats = {
      solid: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.02, envMapIntensity: 0.7 }),
      fabric: new T.MeshStandardMaterial({ vertexColors: true, map: fabricTex(), roughness: 0.88, side: T.DoubleSide, envMapIntensity: 0.6 }),
      sign: new T.MeshStandardMaterial({ map: atlasTex, roughness: 0.7, envMapIntensity: 0.6, side: T.DoubleSide }),
      glow: new T.MeshBasicMaterial({ vertexColors: true }),
    };
    mats.glow.onBeforeCompile = (sh) => {
      sh.uniforms.uNight = G.U.night;
      sh.vertexShader = 'attribute float aw; varying float vAw;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAw = aw;');
      sh.fragmentShader = 'uniform float uNight; varying float vAw;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(mix(0.6, 3.0, uNight), 2.4 + sin(vAw * 40.0) * 0.0, vAw);');
    };
    mats.glow.customProgramCacheKey = () => 'beachglow';
    const types = ['coco', 'acai', 'bar', 'surf', 'cadeira', 'churras'];
    const ZC = [85, -165, 335, -425, 545];
    ZC.forEach((zc, ci) => {
      const cl = { i: ci, zc, xa: 440, xb: 453, geo: { solid: [], fabric: [], sign: [], glow: [] }, stalls: [], roles: [], meshes: [] };
      clusters.push(cl);
      // feira: two rows facing each other across a sand aisle
      let ti = ci * 2;
      for (const [row, x, h] of [[0, cl.xa, Math.PI / 2], [1, cl.xb, -Math.PI / 2]]) {
        let n = 0;
        for (let k = 0; k < 7 && n < 4; k++) {
          const z = zc - 8 + k * 4.4 + row * 1.1;
          const t = types[ti % types.length];
          if (placeStall(cl, t, x, z, h)) { n++; ti++; }
        }
      }
      // canga rack at the north end of the aisle
      placeStall(cl, 'canga', (cl.xa + cl.xb) / 2, zc + 17, 0, { wide: 1.4 });
      // near the water: beach bar (with tables) + surf school / chair rental, facing the sea
      const sx = G.coastX(zc) - 44;
      placeStall(cl, 'bar', sx, zc - 5, Math.PI / 2, { banner: 6, tables: [[-1.4, 3.6], [1.6, 4.2]], wide: 3.2 });
      placeStall(cl, ci === 2 || ci === 4 ? 'surf' : 'cadeira', sx + 1, zc + 7, Math.PI / 2);
      if (ci === 2) placeStall(cl, 'surf', G.coastX(zc + 60) - 40, zc + 60, Math.PI / 2);
      // merge
      for (const k of ['solid', 'fabric', 'sign', 'glow']) {
        if (!cl.geo[k].length) continue;
        const g = G.merge(cl.geo[k]); g.computeBoundingSphere();
        const m = new T.Mesh(g, mats[k]); m.castShadow = k !== 'glow' && k !== 'sign'; m.receiveShadow = k !== 'glow';
        if (k === 'fabric' || k === 'sign') m.castShadow = k === 'fabric';
        G.scene.add(m); if (k !== 'fabric') NR(m); cl.meshes.push(m);
      }
      cl.geo = null;
      let sx0 = 0, sz0 = 0; for (const s of cl.stalls) { sx0 += s.x; sz0 += s.z; } cl.cx = sx0 / cl.stalls.length; cl.cz = sz0 / cl.stalls.length;
    });
    G.beachStalls = stallsAll.length;
  }

  // ================================================================== PEOPLE: pool of skinned bodies bound to roles
  let PP = null; // G.People
  const roles = [], pool = [], volley = { players: [] };
  let NPOOL = 14, hipOff = { man: 0.95, woman: 0.95 };
  const _v1 = new T.Vector3(), _v2 = new T.Vector3(), _v3 = new T.Vector3(), _q1 = new T.Quaternion(), _q2 = new T.Quaternion(), _q3 = new T.Quaternion(), _qi = new T.Quaternion(), UP = new T.Vector3(0, 1, 0);
  // rotate bone b (world space) so that its direction to child c points along dir (unit), blended by w
  function aimBone(b, c, dir, w = 1) {
    if (!b || !c || w <= 0.001) return;
    b.getWorldPosition(_v1); c.getWorldPosition(_v2); _v2.sub(_v1); if (_v2.lengthSq() < 1e-10) return;
    _v2.normalize(); _q1.setFromUnitVectors(_v2, dir); if (w < 1) _q1.slerp(_qi.identity(), 1 - w);
    b.getWorldQuaternion(_q3); _q3.premultiply(_q1);
    b.parent.getWorldQuaternion(_q2); b.quaternion.copy(_q2.invert().multiply(_q3)); b.updateMatrixWorld(true);
  }
  function yawBone(b, ang) {
    if (!b || Math.abs(ang) < 1e-3) return;
    _q1.setFromAxisAngle(UP, ang); b.getWorldQuaternion(_q3); _q3.premultiply(_q1);
    b.parent.getWorldQuaternion(_q2); b.quaternion.copy(_q2.invert().multiply(_q3)); b.updateMatrixWorld(true);
  }
  // body frame (front +Z, left +X) → world direction
  const _bd = new T.Vector3();
  function bodyDir(h, lx, ly, lz, out = _bd) { const c = Math.cos(h), s = Math.sin(h); out.set(lx * c + lz * s, ly, -lx * s + lz * c).normalize(); return out; }
  const D = (h, lx, ly, lz) => bodyDir(h, lx, ly, lz, new T.Vector3());

  function makeRole(type, kind, o = {}) {
    const r = Object.assign({ type, kind, x: 0, z: 0, h: 0, sp: 0, act: 'idle', ts: 1, look: null, hy: 0, point: null, pw: 0, gest: 0, gw: 0, hold: 0, hw: 0, sip: 0, sit: null, armsUp: 0, hop: 0,
      body: null, t: rnd() * 5, st: 'init', sc: 0.95 + rnd() * 0.08, mat: (rnd() * 12) | 0, geo: rnd() < 0.5 ? 'noHat' : 'clean', annoy: 0, bump: 0 }, o);
    roles.push(r); return r;
  }
  // walk toward a point with simple steering + collider sliding; returns true when arrived
  function walkTo(r, tx, tz, speed, dt, tol = 0.35) {
    const dx = tx - r.x, dz = tz - r.z, d = Math.hypot(dx, dz);
    if (d < tol) { r.sp = 0; return true; }
    const s = Math.min(speed, d * 2.2 + 0.3);
    r.h += clamp(G.angD(r.h, Math.atan2(dx, dz)), -dt * 4.5, dt * 4.5);
    const ox = r.x, oz = r.z;
    r.x += Math.sin(r.h) * s * dt; r.z += Math.cos(r.h) * s * dt;
    G.pushOut(r, 0.3, (G.ground(r.x, r.z) || 0) + 0.2);
    // player is solid for walkers
    const P = G.Player; if (P && !P.vehicle) { const ax = r.x - P.x, az = r.z - P.z, ad = Math.hypot(ax, az); if (ad < 0.65 && ad > 1e-4) { r.x += (ax / ad) * (0.65 - ad); r.z += (az / ad) * (0.65 - ad); } }
    const moved = Math.hypot(r.x - ox, r.z - oz) / Math.max(dt, 1e-4);
    r.sp = moved < 0.15 ? 0 : Math.min(s, moved);
    r.stuck = moved < s * 0.3 ? (r.stuck || 0) + dt : 0;
    return false;
  }
  const faceTo = (r, h, dt, k = 4) => { r.h += G.angD(r.h, h) * Math.min(1, dt * k); };
  const hTo = (r, x, z) => Math.atan2(x - r.x, z - r.z);
  function freeSpot(x, z) { const o = { x, z }; return !G.pushOut(o, 0.55, G.ground(x, z) + 0.2) && x < G.coastX(z) - 4 && x > G.PROM.x1 + 2; }
  function randSpot(cl, wide) {
    for (let k = 0; k < 12; k++) {
      const x = wide ? 432 + rnd() * (G.coastX(cl.zc) - 450) : cl.xa + 2 + rnd() * (cl.xb - cl.xa - 4), z = cl.zc + (rnd() * 2 - 1) * (wide ? 40 : 11);
      if (freeSpot(x, z)) return [x, z];
    }
    return [(cl.xa + cl.xb) / 2, cl.zc];
  }
  const talkActs = ['agree', 'headShake', 'idle', 'agree'];

  // ---------------- behaviours
  function vendorUpd(r, dt) {
    const s = r.stall;
    if (Math.hypot(r.x - s.vx, r.z - s.vz) > 0.3) { walkTo(r, s.vx, s.vz, 1.1, dt, 0.2); return; }
    r.sp = 0; r.t -= dt;
    const c = s.busy;
    if (c && c.st === 'buy') {
      if (r.prep > 0) { r.prep -= dt; faceTo(r, s.h + Math.PI, dt, 5); r.act = 'idle'; r.gest = 0; r.look = null; }
      else { faceTo(r, hTo(r, c.x, c.z), dt, 5); r.look = c; r.gest = c.buyT > 2.5 ? 0.6 : 0; r.act = r.t < 0 ? (r.t = 1.5 + rnd() * 2, rnd() < 0.6 ? 'agree' : 'idle') : r.act; r.hold = c.buyT < 2.5 && c.buyT > 0.8 ? 1 : 0; }
      return;
    }
    r.hold = 0; r.gest = 0; r.item = s.type === 'coco' ? 'coco' : s.type === 'churras' ? 'stick' : 'cup';
    faceTo(r, s.h + (r.turn || 0), dt, 3);
    if (r.t < 0) { r.t = 2 + rnd() * 5; r.act = rnd() < 0.2 ? 'agree' : 'idle'; r.turn = rnd() < 0.25 ? (rnd() - 0.5) * 1.6 : 0; }
    // looks at the player / passers-by in front of the stall, and calls him over
    const P = G.Player; r.look = null;
    if (P && !P.vehicle) { const dx = P.x - r.x, dz = P.z - r.z, d = Math.hypot(dx, dz); if (d < 7 && (dx * s.fx + dz * s.fz) > 0) { r.look = P; if (d < 4.5) callOut(r); } }
  }
  const CALLS = {
    coco: ['Olha a água de coco geladinha!', 'Coco gelado, patrão! Oito reais!', 'Vai um coquinho aí?'],
    acai: ['Açaí cremoso, chega mais!', 'Olha o açaí com granola!'], bar: ['Caipirinha no capricho, irmão!', 'Cerveja estupidamente gelada!', 'Senta aí, a mesa tá livre!'],
    surf: ['Aluga prancha! As ondas tão bombando hoje!', 'Aula de surf, primeira onda garantida!'], cadeira: ['Cadeira e guarda-sol, quinze reais!', 'Vai querer cadeira, chefe?'],
    churras: ['Olha o churrasquinho! Queijo coalho no ponto!', 'Espetinho na brasa, dez reais!'],
  };
  let callCd = 0, subEl = null, subT = 0;
  function callOut(r) {
    if (callCd > 0 || G.clock < 2) return; callCd = 9 + rnd() * 5; r.act = 'agree'; r.t = 2;
    const l = CALLS[r.stall.type]; if (!l) return; const txt = l[(rnd() * l.length) | 0];
    subEl = subEl || document.getElementById('sub');
    if (subEl) { subEl.textContent = '“' + txt + '”'; subEl.style.opacity = 1; subT = 3; } else if (G.toast) G.toast(txt, 2.5);
  }
  function customerUpd(r, dt) {
    const cl = r.cl; r.t -= dt;
    switch (r.st) {
      case 'init': { const [x, z] = randSpot(cl, false); r.x = x; r.z = z; r.h = rnd() * TAU; r.st = 'linger'; r.t = rnd() * 4; break; }
      case 'linger': r.sp = 0; r.act = r.hold && r.t % 4 < 1.2 ? 'idle' : 'idle'; r.sip = r.hold && (r.t % 5) < 1.3 ? 1 : 0; r.gest = 0;
        if (r.t < 0) {
          if (r.group && r.hold) { r.st = 'back'; break; }
          const free = cl.stalls.filter((s) => s.type !== 'canga' && !s.busy && s.vendor && Math.hypot(s.cx - r.x, s.cz - r.z) < 40);
          if (free.length && (rnd() < 0.75 || r.group)) { const s = free[(rnd() * free.length) | 0]; r.stallT = s; s.busy = r; r.st = 'go'; r.hold = 0; }
          else { const [x, z] = randSpot(cl, rnd() < 0.3); r.tx = x; r.tz = z; r.st = 'stroll'; }
        } break;
      case 'stroll': if (walkTo(r, r.tx, r.tz, r.speed || 1.2, dt) || r.stuck > 1.5) { r.st = 'linger'; r.t = 3 + rnd() * 7; } break;
      case 'go': { const s = r.stallT; if (walkTo(r, s.cx, s.cz, r.speed || 1.25, dt, 0.3) || (r.stuck > 2 && Math.hypot(s.cx - r.x, s.cz - r.z) < 1.2)) { r.st = 'buy'; r.buyT = 6 + rnd() * 5; if (s.vendor) s.vendor.prep = 0; r.t = 0; }
        else if (r.stuck > 4) { s.busy = null; r.st = 'linger'; r.t = 1; } break; }
      case 'buy': { const s = r.stallT; r.sp = 0; faceTo(r, s.h + Math.PI, dt, 4); r.buyT -= dt; r.look = s.vendor;
        if (r.t < 0) { r.t = 1.2 + rnd() * 2; r.act = talkActs[(rnd() * 4) | 0]; }
        r.gest = r.buyT > 4 ? 0.8 : 0.2;
        if (r.buyT < 4 && !r.paid) { r.paid = 1; if (s.vendor) s.vendor.prep = 1.8; }
        if (r.buyT < 0.8) r.hold = 1;
        if (r.buyT <= 0) { s.busy = null; s.served++; r.paid = 0; r.look = null; r.gest = 0; r.act = 'idle';
          r.item = s.type === 'acai' ? 'cup' : s.type === 'bar' ? 'cup' : s.type === 'churras' ? 'stick' : 'coco'; r.hold = s.type === 'surf' || s.type === 'cadeira' ? 0 : 1;
          if (r.group) { r.st = 'back'; } else { const [x, z] = randSpot(cl, rnd() < 0.4); r.tx = x; r.tz = z; r.st = 'stroll'; }
        } break; }
      case 'back': { const g = r.group; const [hx, hz] = g.spot(r); if (walkTo(r, hx, hz, 1.15, dt, 0.25) || r.stuck > 3) { r.st = 'member'; r.type = 'chat'; } break; }
    }
  }
  function chatUpd(r, dt) {
    const g = r.group;
    if (r.st !== 'member') { customerUpd(r, dt); return; }
    const [hx, hz] = g.spot(r);
    if (Math.hypot(hx - r.x, hz - r.z) > 0.35) { walkTo(r, hx, hz, 1.1, dt, 0.25); r.look = null; return; }
    r.sp = 0;
    const tk = g.members[g.talker];
    if (r.annoy > 0) { r.annoy -= dt; faceTo(r, hTo(r, G.Player.x, G.Player.z), dt, 6); r.act = 'headShake'; r.look = G.Player; r.gest = 0.8; return; }
    const ch = hTo(r, g.x, g.z);
    if (tk === r) {
      faceTo(r, ch, dt, 2);
      r.gest = 0.9; r.look = g.pointing ? null : g.members[(g.talker + 1) % g.members.length];
      r.t -= dt; if (r.t < 0) { r.t = 1 + rnd() * 1.8; r.act = talkActs[(rnd() * 4) | 0]; }
      r.point = g.pointing ? g.pointAt : null;
    } else {
      faceTo(r, lerp(0, G.angD(0, ch), 1) + G.angD(ch, hTo(r, tk.x, tk.z)) * 0.3, dt, 2);
      r.point = null; r.gest = 0.1; r.look = g.pointing ? { x: g.pointAt.x, z: g.pointAt.z } : tk;
      r.t -= dt; if (r.t < 0) { r.t = 1.5 + rnd() * 3; r.act = rnd() < 0.3 ? 'agree' : 'idle'; }
    }
    r.sip = r.hold && ((G.clock + r.mat) % 7) < 1.2 ? 1 : 0;
  }
  function groupUpd(g, dt) {
    g.t -= dt;
    if (g.t < 0) { g.t = 2.5 + rnd() * 3.5; g.talker = (g.talker + 1 + ((rnd() * (g.members.length - 1)) | 0)) % g.members.length; g.pointing = rnd() < 0.15; if (g.pointing) g.pointAt = { x: G.coastX(g.z) + 80, y: 1.5, z: g.z + (rnd() - 0.5) * 120 }; }
    // now and then somebody goes to buy something and comes back
    g.away -= dt;
    if (g.away < 0 && g.cl) { g.away = 35 + rnd() * 50; const m = g.members[(rnd() * g.members.length) | 0]; if (m.st === 'member' && !m.body?.fall) { m.type = 'chatAway'; m.st = 'linger'; m.t = 0; m.hold = 0; } }
  }
  function makeGroup(cl, x, z, n, faceSea) {
    const g = { x, z, cl, members: [], talker: 0, t: 0, away: 20 + rnd() * 40, pointing: false, rad: 0.75 + n * 0.08 };
    g.spot = (r) => { const i = g.members.indexOf(r), a = g.a0 + (i / g.members.length) * TAU; return [g.x + Math.sin(a) * g.rad, g.z + Math.cos(a) * g.rad]; };
    g.a0 = faceSea ? Math.PI / 2 : rnd() * TAU;
    for (let i = 0; i < n; i++) { const r = makeRole('chat', rnd() < 0.5 ? 'man' : 'woman', { group: g, cl, st: 'member' }); g.members.push(r); const [sx, sz] = g.spot(r); r.x = sx; r.z = sz; r.h = hTo(r, x, z); }
    groups.push(g); return g;
  }
  const groups = [];
  function coupleUpd(r, dt) {
    if (!r.lead) return; // follower handled by leader
    const f = r.mate, cl = r.cl; r.t -= dt;
    if (r.st === 'init') { const [x, z] = randSpot(cl, true); r.x = x; r.z = z; r.st = 'pick'; }
    if (r.st === 'pick') { const [x, z] = randSpot(cl, true); r.tx = x; r.tz = z; r.st = 'walk'; }
    if (r.st === 'walk') {
      const arrived = walkTo(r, r.tx, r.tz, 1.05, dt, 0.6);
      if (arrived || r.stuck > 2) { const k = rnd(); r.st = k < 0.4 ? 'talk' : k < 0.75 ? 'sea' : 'pick'; r.t = 6 + rnd() * 8; }
      // follower: side by side on the right
      const rx = -Math.cos(r.h), rz = Math.sin(r.h);
      const tx = r.x + rx * 0.62 - Math.sin(r.h) * 0.1, tz = r.z + rz * 0.62 - Math.cos(r.h) * 0.1;
      const d = Math.hypot(tx - f.x, tz - f.z);
      walkTo(f, tx, tz, r.sp > 0 ? clamp(r.sp + (d - 0.1) * 1.5, 0.3, 2.2) : 1.0, dt, 0.12); if (r.sp > 0.2 && d < 0.6) f.h += G.angD(f.h, r.h) * Math.min(1, dt * 3);
      r.look = rnd() < 0.002 ? f : r.look; f.look = r.sp > 0 && Math.sin(G.clock * 0.4 + r.mat) > 0.6 ? r : null; r.gest = f.gest = 0; r.point = f.point = null;
      if (Math.sin(G.clock * 0.3 + r.mat) > 0.7) { r.look = f; r.gest = 0.5; } else r.look = null;
    } else {
      r.sp = f.sp = 0;
      if (Math.hypot(f.x - r.x, f.z - r.z) > 1.4) { walkTo(f, r.x - Math.cos(r.h) * 0.62, r.z + Math.sin(r.h) * 0.62, 1.2, dt, 0.2); }
      if (r.st === 'talk') { faceTo(r, hTo(r, f.x, f.z), dt, 3); faceTo(f, hTo(f, r.x, r.z), dt, 3); r.look = f; f.look = r;
        const tk = Math.sin(G.clock * 0.7 + r.mat) > 0 ? r : f, ls = tk === r ? f : r; tk.gest = 0.9; ls.gest = 0.1;
        if (((G.clock * 2) | 0) % 3 === 0 && rnd() < 0.02) { tk.act = talkActs[(rnd() * 4) | 0]; ls.act = rnd() < 0.5 ? 'agree' : 'idle'; } }
      else { // looking at the sea, one points at the surfers / a plane
        const seaH = Math.PI / 2; faceTo(r, seaH + 0.15, dt, 2); faceTo(f, seaH - 0.15, dt, 2);
        if (!r.pa) r.pa = { x: G.coastX(r.z) + 60 + rnd() * 80, y: 2 + rnd() * 6, z: r.z + (rnd() - 0.5) * 100 };
        const pt = r.t % 6 > 3.2; r.point = pt ? r.pa : null; r.look = r.pa; f.look = pt ? r.pa : r; r.gest = f.gest = 0; f.act = pt && rnd() < 0.01 ? 'agree' : f.act;
      }
      if (r.t < 0) { r.st = 'pick'; r.point = null; r.pa = null; r.act = f.act = 'idle'; }
    }
  }
  function meetUpd(r, dt) {
    if (!r.lead) return;
    const f = r.mate, cl = r.cl; r.t -= dt;
    if (r.st === 'init') { const [x, z] = randSpot(cl, true); r.x = x; r.z = z - 18; f.x = x + 1; f.z = z + 18; r.st = 'plan'; }
    if (r.st === 'plan') { const [mx, mz] = randSpot(cl, true); r.mx = mx; r.mz = mz; r.st = 'approach'; }
    if (r.st === 'approach') {
      const d = Math.hypot(r.x - f.x, r.z - f.z);
      const ux = (f.x - r.x) / (d || 1), uz = (f.z - r.z) / (d || 1);
      if (d > 1.5) { walkTo(r, r.mx - ux * 0.6, r.mz - uz * 0.6, 1.25, dt, 0.3); walkTo(f, r.mx + ux * 0.6, r.mz + uz * 0.6, 1.15, dt, 0.3); r.look = d < 10 ? f : null; f.look = d < 10 ? r : null; r.act = f.act = 'idle';
        if (d < 8 && !r.waved) { r.waved = 1; r.act = 'agree'; f.act = 'agree'; } if (r.stuck > 3 && f.stuck > 3) r.st = 'plan'; }
      else { r.st = 'greet'; r.t = 1.6; r.waved = 0; r.sp = f.sp = 0; }
    } else if (r.st === 'greet' || r.st === 'chat' || r.st === 'bye') {
      r.sp = f.sp = 0; faceTo(r, hTo(r, f.x, f.z), dt, 4); faceTo(f, hTo(f, r.x, r.z), dt, 4); r.look = f; f.look = r;
      if (r.st === 'greet') { r.act = f.act = 'agree'; r.armsUp = f.armsUp = 0; r.gest = f.gest = 0.4; if (r.t < 0) { r.st = 'chat'; r.t = 9 + rnd() * 10; r.tt = 0; } }
      else if (r.st === 'chat') { r.tt -= dt; if (r.tt < 0) { r.tt = 2 + rnd() * 3; const a = rnd() < 0.5; r.gest = a ? 0.9 : 0.1; f.gest = a ? 0.1 : 0.9; r.act = a ? talkActs[(rnd() * 4) | 0] : 'idle'; f.act = a ? (rnd() < 0.4 ? 'agree' : 'idle') : talkActs[(rnd() * 4) | 0]; } if (r.t < 0) { r.st = 'bye'; r.t = 1.4; } }
      else { r.act = f.act = 'agree'; if (r.t < 0) { r.st = 'leave'; r.t = 12 + rnd() * 8; const [ax, az] = randSpot(cl, true), [bx, bz] = randSpot(cl, true); r.tx = ax; r.tz = az; f.tx = bx; f.tz = bz; r.gest = f.gest = 0; r.look = f.look = null; } }
    } else if (r.st === 'leave') {
      r.act = f.act = 'idle';
      const a = walkTo(r, r.tx, r.tz, 1.2, dt, 0.5), b = walkTo(f, f.tx, f.tz, 1.1, dt, 0.5);
      if ((a && b) || r.t < 0) { r.st = 'plan'; }
    }
  }
  function sitUpd(r, dt) {
    const s = r.seat; r.sit = s; r.x = s.x; r.z = s.z; r.sp = 0; faceTo(r, s.h, dt, 6);
    r.t -= dt; const mates = r.table;
    if (r.t < 0) { r.t = 2 + rnd() * 4; r.talk = rnd() < 0.5; r.act = r.talk ? talkActs[(rnd() * 4) | 0] : 'idle'; }
    r.gest = r.talk ? 0.7 : 0; r.hold = 1; r.item = 'cup'; r.sip = !r.talk && ((G.clock + r.mat * 1.7) % 8) < 1.4 ? 1 : 0;
    const o = mates.find((m) => m !== r); r.look = o || null;
  }
  function watchUpd(r, dt) {
    if (!r.lead) return;
    const f = r.mate; r.t -= dt; r.sp = f.sp = 0;
    if (r.st === 'init') { r.x = r.hx; r.z = r.hz; f.x = r.hx - 0.3; f.z = r.hz + 0.75; r.st = 'w'; }
    faceTo(r, Math.PI / 2 + 0.1, dt, 2); faceTo(f, Math.PI / 2 - 0.1, dt, 2);
    const target = nearestSurfer(r.x, r.z) || { x: r.x + 80, y: 1, z: r.z };
    const tt = (G.clock + r.mat) % 9, pt = tt > 5.5; r.point = pt ? target : null; r.look = target; f.look = pt ? target : (tt > 2 ? r : target);
    f.gest = pt ? 0 : 0.6; r.gest = 0;
    f.act = !pt && ((G.clock | 0) % 5 === 0) ? 'agree' : 'idle';
  }
  // ---------------- beach volleyball (4 players + ball)
  function volleyInit() {
    const [cx, cz] = [505, 150]; volley.x = cx; volley.z = cz; volley.y = G.ground(cx, cz);
    const ball = new T.Mesh(new T.SphereGeometry(0.11, 14, 10), new T.MeshStandardMaterial({ map: (() => { const c = G.cv(64, 32), g = c.getContext('2d'); for (let i = 0; i < 6; i++) { g.fillStyle = ['#ffd60a', '#0353a4', '#ffffff'][i % 3]; g.fillRect(i * 11, 0, 11, 32); } return G.tex(c); })(), roughness: 0.5 }));
    ball.castShadow = true; G.scene.add(ball); NR(ball); volley.ball = ball;
    for (let i = 0; i < 4; i++) {
      const side = i < 2 ? -1 : 1, r = makeRole('volley', i % 2 ? 'woman' : 'man', { side, slot: i % 2, geo: 'clean' });
      r.hx = cx + side * 4.2; r.hz = cz + (i % 2 ? 2.0 : -2.0); r.x = r.hx; r.z = r.hz; r.h = side > 0 ? -Math.PI / 2 : Math.PI / 2; r.tx = r.hx; r.tz = r.hz;
      volley.players.push(r);
    }
    volley.st = 'serve'; volley.t = 1.5; volley.holder = volley.players[0]; volley.touches = 0;
  }
  function volleyHit(from, to, apex, dur) {
    const V = volley; V.from = { x: from.x + Math.sin(from.h) * 0.3, y: G.ground(from.x, from.z) + 2.2, z: from.z + Math.cos(from.h) * 0.3 };
    V.recv = to; V.dur = dur; V.u = 0; V.apex = apex; V.st = 'fly';
    V.miss = rnd() < 0.1;
    // landing spot near the receiver's zone
    const lx = to.hx + (rnd() - 0.5) * 3, lz = to.hz + (rnd() - 0.5) * 3;
    V.to = { x: V.miss ? lx + (rnd() - 0.5) * 6 : lx, y: G.ground(lx, lz) + (V.miss ? 0.11 : 2.2), z: V.miss ? lz + (rnd() - 0.5) * 6 : lz };
    to.tx = lx - Math.sin(to.h) * 0.25; to.tz = lz;
    from.armsUp = 1; from.hopT = 0.45;
  }
  function volleyUpd(dt) {
    const V = volley; if (!V.ball) return;
    for (const p of V.players) {
      if (p.hopT > 0) p.hopT -= dt; p.armsUp = Math.max(0, p.armsUp - dt * 2.2); p.hop = p.hopT > 0 ? Math.sin((1 - p.hopT / 0.45) * Math.PI) * 0.35 : 0;
      const run = V.st === 'fly' && p === V.recv ? 3.4 : 1.6;
      if (p.body && p.body.fall) continue;
      if (walkTo(p, p.tx, p.tz, run, dt, 0.2)) { p.sp = 0; faceTo(p, p.side > 0 ? -Math.PI / 2 : Math.PI / 2, dt, 5); }
      p.look = { x: V.ball.position.x, z: V.ball.position.z }; p.act = 'idle';
    }
    if (V.st === 'serve') {
      const s = V.holder; s.tx = V.x + s.side * 8.3; s.tz = s.hz; V.ball.position.set(s.x + Math.sin(s.h) * 0.35, G.ground(s.x, s.z) + 1.1, s.z + Math.cos(s.h) * 0.35);
      V.t -= dt; if (V.t < 0 && Math.hypot(s.x - s.tx, s.z - s.tz) < 0.5) { const opp = V.players.filter((q) => q.side !== s.side); V.touches = 0; volleyHit(s, opp[(rnd() * 2) | 0], 6, 1.9); }
    } else if (V.st === 'fly') {
      V.u += dt / V.dur; const u = Math.min(1, V.u);
      V.ball.position.set(lerp(V.from.x, V.to.x, u), lerp(V.from.y, V.to.y, u) + 4 * V.apex * u * (1 - u), lerp(V.from.z, V.to.z, u));
      V.ball.rotation.x += dt * 8;
      if (u >= 1) {
        const r = V.recv;
        if (V.miss) { V.st = 'dead'; V.t = 3; V.bv = { x: (V.to.x - V.from.x) * 0.15, z: (V.to.z - V.from.z) * 0.15 }; r.act = 'headShake'; for (const p of V.players) { p.tx = p.hx; p.tz = p.hz; } }
        else {
          V.touches = V.from && Math.sign(V.from.x - V.x) === r.side ? V.touches + 1 : 1;
          const mate = V.players.find((q) => q.side === r.side && q !== r), opp = V.players.filter((q) => q.side !== r.side);
          if (V.touches < 3 && rnd() < 0.85) volleyHit(r, mate, V.touches === 1 ? 4.2 : 3.2, 1.2); else { V.touches = 0; volleyHit(r, opp[(rnd() * 2) | 0], 4.5, 1.5); }
        }
      }
    } else if (V.st === 'dead') {
      V.t -= dt; const b = V.ball.position; b.x += V.bv.x * dt; b.z += V.bv.z * dt; V.bv.x *= 1 - dt * 1.5; V.bv.z *= 1 - dt * 1.5; b.y = G.ground(b.x, b.z) + 0.11;
      if (V.t < 0) { V.holder = V.players[(rnd() * 4) | 0]; V.st = 'serve'; V.t = 2; for (const p of V.players) if (p !== V.holder) { p.tx = p.hx; p.tz = p.hz; } }
    }
  }

  // ---------------- roles per cluster
  function buildRoles() {
    for (const cl of clusters) {
      for (const s of cl.stalls) {
        if (s.type === 'canga') { const r = makeRole('vendor', rnd() < 0.7 ? 'woman' : 'man', { stall: s, cl }); s.vendor = r; s.vx = s.x - 0.2; s.vz = s.z + 1.6; s.cx = s.x + 0.2; s.cz = s.z + 2.9; s.fx = 0; s.fz = 1; s.h = 0; r.x = s.vx; r.z = s.vz; r.h = 0; continue; }
        const r = makeRole('vendor', rnd() < 0.62 ? 'man' : 'woman', { stall: s, cl, geo: rnd() < 0.5 ? 'beard' : 'noHat' });
        s.vendor = r; r.x = s.vx; r.z = s.vz; r.h = s.h;
        if (s.seats && s.seats.length) { const table = []; for (const seat of s.seats.slice(0, 3)) { const q = makeRole('sit', rnd() < 0.5 ? 'man' : 'woman', { seat, table, cl }); q.x = seat.x; q.z = seat.z; q.h = seat.h; table.push(q); } }
      }
      for (let k = 0; k < 5; k++) makeRole('customer', rnd() < 0.5 ? 'man' : 'woman', { cl, speed: 1.05 + rnd() * 0.35 });
      makeGroup(cl, (cl.xa + cl.xb) / 2 + 0.5, cl.zc - 15, 3, false);
      const sx = G.coastX(cl.zc) - 30; makeGroup(cl, sx, cl.zc + 18, 2 + ((rnd() * 3) | 0), true);
      { const a = makeRole('couple', 'man', { cl, lead: true }), b = makeRole('couple', 'woman', { cl }); a.mate = b; b.lead = false; b.leader = a; }
      { const a = makeRole('meet', rnd() < 0.5 ? 'man' : 'woman', { cl, lead: true }), b = makeRole('meet', rnd() < 0.5 ? 'man' : 'woman', { cl }); a.mate = b; b.leader = a; }
      { const a = makeRole('watch', 'man', { cl, lead: true, hx: G.coastX(cl.zc + 30) - 9, hz: cl.zc + 30 }), b = makeRole('watch', 'woman', { cl }); a.mate = b; b.leader = a; }
    }
    volleyInit();
  }
  function roleUpd(r, dt) {
    if (r.body && r.body.fall) return;
    switch (r.type) {
      case 'vendor': vendorUpd(r, dt); break;
      case 'customer': customerUpd(r, dt); break;
      case 'chat': chatUpd(r, dt); break;
      case 'chatAway': customerUpd(r, dt); if (r.st === 'member') r.type = 'chat'; break;
      case 'couple': coupleUpd(r, dt); break;
      case 'meet': meetUpd(r, dt); break;
      case 'sit': sitUpd(r, dt); break;
      case 'watch': watchUpd(r, dt); break;
    }
  }

  // ---------------- pool bodies
  let heldGeo = null, heldMat = null;
  function buildHeld() {
    const coco = G.merge([Sp(0.1, 0, 0, 0, '#5c9a33'), Cy(0.045, 0.045, 0.02, 8, 0, 0.09, 0, '#f3f0d8'), Cy(0.005, 0.005, 0.2, 4, 0.02, 0.17, 0, '#ff4d6d')]);
    const cup = G.merge([Cy(0.045, 0.035, 0.13, 10, 0, 0, 0, '#f2f2f2'), Cy(0.043, 0.043, 0.015, 10, 0, 0.06, 0, '#4a1460')]);
    const stick = G.merge([B(0.008, 0.3, 0.008, 0, 0.05, 0, '#d9c7a1'), B(0.04, 0.04, 0.04, 0, 0.08, 0, '#7b3f00'), B(0.04, 0.04, 0.04, 0, 0.13, 0, '#b5651d'), B(0.04, 0.04, 0.04, 0, 0.18, 0, '#7b3f00')]);
    heldGeo = { coco, cup, stick }; heldMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  }
  function pedHit(vx, vz) { if (this.fall || !this.role) return; PP.startFall(this, vx, vz); this.role.sp = 0; }
  function buildPool() {
    const n = +(QS.get('beachpool') || 14);
    for (let i = 0; i < n; i++) {
      const kind = i % 2 ? 'woman' : 'man';
      const c = PP.makeChar(kind, i, { set: 'beach' + kind }); c.root.visible = false; c.mix.update(0.01);
      const bm = PP.boneMap(c.model);
      const held = new T.Mesh(heldGeo.coco, heldMat); held.visible = false; held.castShadow = false; G.scene.add(held); NR(held);
      const o = { c, bm, held, kind, x: 1e6, y: 0, z: 1e6, h: 0, mode: 'off', role: null, hit: pedHit, hidden: true, beachlife: true, sc: 1 };
      pool.push(o); G.peds.push(o);
    }
    // measure hip height (idle) for sitting
    for (const kind of ['man', 'woman']) { const o = pool.find((p) => p.kind === kind); if (!o) continue; o.c.root.position.set(0, 0, 0); o.c.root.scale.setScalar(1); o.c.root.updateMatrixWorld(true); o.bm.Hips.getWorldPosition(_v1); hipOff[kind] = _v1.y; }
  }
  function bind(o, r) {
    o.role = r; r.body = o; o.mode = 'beach'; o.hidden = false; o.fall = null;
    o.x = r.x; o.z = r.z; o.h = r.h; o.y = G.ground(r.x, r.z);
    const c = o.c; PP.dress(c, G.Bodies.pick('beach' + r.kind, r.mat));
    c.root.scale.setScalar(r.sc); c.root.rotation.x = 0; c.w = { idle: 1 }; for (const n in c.A) c.A[n].setEffectiveWeight(n === 'idle' ? 1 : 0); c.acc = 1; c.ph = rnd();
    c.root.visible = true;
  }
  function unbind(o) { if (o.role) o.role.body = null; o.role = null; o.mode = 'off'; o.hidden = true; o.x = o.z = 1e6; o.fall = null; o.c.root.visible = false; o.held.visible = false; o.c.root.rotation.x = 0; }
  let bindT = 0;
  function rebind(fx, fz) {
    const lvl = G.perfLevel || 0, cap = Math.min(pool.length, lvl >= 2 ? 6 : lvl === 1 ? 10 : NPOOL);
    const cand = [];
    for (const r of roles) { const d = Math.hypot(r.x - fx, r.z - fz) - (r.body ? 12 : 0); if (d < 118) cand.push([d, r]); }
    cand.sort((a, b) => a[0] - b[0]);
    const want = new Set(), left = { man: 0, woman: 0 };
    for (const o of pool.slice(0, cap)) left[o.kind]++;
    for (const [, r] of cand) if (left[r.kind] > 0) { left[r.kind]--; want.add(r); }
    pool.forEach((o, i) => { if (o.role && (!want.has(o.role) || i >= cap)) unbind(o); });
    for (const r of want) if (!r.body) { const o = pool.find((p, i) => i < cap && !p.role && p.kind === r.kind); if (o) bind(o, r); }
  }
  const frustum = new T.Frustum(), pmx = new T.Matrix4(), sph = new T.Sphere(new T.Vector3(), 1.4);
  let frameNo = 0;
  function updateBodies(dt, fx, fz) {
    const lvl = G.perfLevel || 0, shadowD = lvl >= 2 ? 0 : lvl === 1 ? 14 : 28;
    const P = G.Player;
    pool.forEach((o, n) => {
      const r = o.role; if (!r) return;
      const c = o.c;
      if (o.fall) { PP.updateFall(o, c, dt); r.x = o.x; r.z = o.z; r.h = o.h; if (!o.fall) r.annoy = 3; c.root.position.set(o.x, o.y, o.z); c.root.rotation.y = o.h; c.mix.update(dt); o.held.visible = false; return; }
      // bump reactions: player walking into a standing person
      if (P && !P.vehicle) {
        const ax = P.x - r.x, az = P.z - r.z, ad = Math.hypot(ax, az);
        if (ad < 0.62 && ad > 1e-4 && r.sp < 0.1) { P.x = r.x + (ax / ad) * 0.62; P.z = r.z + (az / ad) * 0.62; if (Math.hypot(P.vx || 0, P.vz || 0) > 0.6) { r.annoy = 2.5; r.bump = 0.6; } }
      }
      if (r.annoy > 0 && r.type !== 'chat') { r.annoy -= dt; faceTo(r, hTo(r, P.x, P.z), dt, 5); r.act = 'headShake'; r.look = P; }
      o.x = r.x; o.z = r.z; o.h = r.h;
      const d = Math.hypot(r.x - fx, r.z - fz);
      const sitting = !!r.sit && r.type === 'sit';
      const gy = sitting ? r.sit.y + 0.43 - hipOff[r.kind] * r.sc + 0.03 : G.ground(r.x, r.z) + (r.hop || 0);
      o.y = gy;
      sph.center.set(r.x, gy + 0.9, r.z);
      const vis = frustum.intersectsSphere(sph) && d < 125;
      c.root.visible = vis; c.acc += dt;
      if (!vis) { o.held.visible = false; return; }
      const sh = d < shadowD; if (sh !== c.shadow) { c.shadow = sh; for (const m of c.meshes) m.castShadow = sh; }
      const every = d < 22 ? 1 : d < 45 ? 2 : d < 80 ? 3 : 5;
      if ((frameNo + n) % every !== 0 && c.acc < 0.35) return;
      const adt = c.acc; c.acc = 0;
      if (r.sp > 0.05) PP.locomote(c, r.sp, adt, false); else PP.playPose(c, r.act || 'idle', adt, r.ts || 1);
      c.root.position.set(r.x, gy, r.z); c.root.rotation.y = r.h;
      c.mix.update(adt);
      tweak(o, r, adt, d);
    });
  }
  // procedural layers on top of the clips: sitting legs, talking hands, holding a drink, pointing, head turns, arms up
  function tweak(o, r, dt, d) {
    const bm = o.bm, h = r.h, k = Math.min(1, dt * 5), walking = r.sp > 0.05;
    r.gw += ((walking ? 0 : r.gest) - r.gw) * k;
    r.hw += ((r.hold ? 1 : 0) - r.hw) * k;
    r.pw += ((r.point && !walking ? 1 : 0) - r.pw) * Math.min(1, dt * 3);
    const sit = r.type === 'sit' && r.sit;
    const need = sit || r.gw > 0.03 || r.hw > 0.03 || r.pw > 0.03 || r.look || r.armsUp > 0.02;
    if (r.hold && r.item) o.held.geometry = heldGeo[r.item] || heldGeo.coco;
    if (!need) { o.held.visible = false; return; }
    o.c.root.updateMatrixWorld(true);
    const t = G.clock + r.mat * 1.3;
    if (sit) {
      for (const sd of [1, -1]) {
        const L = sd > 0 ? 'Left' : 'Right';
        aimBone(bm[L + 'UpLeg'], bm[L + 'Leg'], bodyDir(h, 0.14 * sd, -0.12, 1));
        aimBone(bm[L + 'Leg'], bm[L + 'Foot'], bodyDir(h, 0.06 * sd, -1, 0.18));
        aimBone(bm[L + 'Foot'], bm[L + 'ToeBase'], bodyDir(h, 0.05 * sd, -0.3, 1));
        if (!(sd < 0 && (r.hw > 0.03 || r.gw > 0.03))) { aimBone(bm[L + 'Arm'], bm[L + 'ForeArm'], bodyDir(h, 0.12 * sd, -0.85, 0.45)); aimBone(bm[L + 'ForeArm'], bm[L + 'Hand'], bodyDir(h, 0.05 * sd, -0.4, 0.95)); }
      }
    }
    if (r.armsUp > 0.02) for (const sd of [1, -1]) { const L = sd > 0 ? 'Left' : 'Right'; aimBone(bm[L + 'Arm'], bm[L + 'ForeArm'], bodyDir(h, 0.25 * sd, 0.85, 0.45), r.armsUp); aimBone(bm[L + 'ForeArm'], bm[L + 'Hand'], bodyDir(h, 0.12 * sd, 0.9, 0.4), r.armsUp); }
    // talking with the hands (left arm always, right arm unless it holds something / points)
    if (r.gw > 0.03) {
      const w = r.gw;
      aimBone(bm.LeftArm, bm.LeftForeArm, bodyDir(h, 0.3, -0.8, 0.35 + 0.15 * Math.sin(t * 1.7)), w * 0.8);
      aimBone(bm.LeftForeArm, bm.LeftHand, bodyDir(h, 0.2 + 0.25 * Math.sin(t * 2.3), 0.15 + 0.35 * Math.sin(t * 3.1 + 1), 0.95), w);
      if (r.hw < 0.5 && r.pw < 0.3) {
        aimBone(bm.RightArm, bm.RightForeArm, bodyDir(h, -0.3, -0.8, 0.35 + 0.15 * Math.sin(t * 1.3 + 2)), w * 0.7);
        aimBone(bm.RightForeArm, bm.RightHand, bodyDir(h, -0.2 - 0.25 * Math.sin(t * 2.7 + 0.5), 0.1 + 0.3 * Math.sin(t * 2.1), 0.95), w * 0.85);
      }
    }
    if (r.hw > 0.03 && r.pw < 0.5) {
      const sip = r.sip ? 1 : 0; r.sipw = (r.sipw || 0) + (sip - (r.sipw || 0)) * k;
      aimBone(bm.RightArm, bm.RightForeArm, bodyDir(h, -0.18 + r.sipw * 0.05, -0.92 + r.sipw * 0.3, 0.3 + r.sipw * 0.3), r.hw);
      aimBone(bm.RightForeArm, bm.RightHand, bodyDir(h, 0.1 + r.sipw * 0.2, 0.3 + r.sipw * 0.75, 0.95 - r.sipw * 0.5), r.hw);
    }
    if (r.pw > 0.03 && r.point) {
      bm.RightArm.getWorldPosition(_v3); const p = r.point;
      const dir = new T.Vector3(p.x - _v3.x, (p.y != null ? p.y : 1.5) - _v3.y, p.z - _v3.z).normalize();
      aimBone(bm.RightArm, bm.RightForeArm, dir, r.pw); aimBone(bm.RightForeArm, bm.RightHand, dir, r.pw);
      if (bm.RightHandIndex1 && bm.RightHandIndex2) aimBone(bm.RightHandIndex1, bm.RightHandIndex2, dir, r.pw);
    }
    // head turns toward whoever they look at
    let want = 0;
    if (r.look) { const lx = r.look.x - r.x, lz = r.look.z - r.z; if (lx * lx + lz * lz > 0.04) want = clamp(G.angD(h, Math.atan2(lx, lz)), -1.25, 1.25); }
    r.hy += (want - r.hy) * Math.min(1, dt * 4);
    if (Math.abs(r.hy) > 0.01 && d < 60) { yawBone(bm.Spine2, r.hy * 0.2); yawBone(bm.Neck, r.hy * 0.3); yawBone(bm.Head, r.hy * 0.45); }
    // drink / food in the right hand
    if (r.hw > 0.5 && bm.RightHandMiddle1) { bm.RightHandMiddle1.getWorldPosition(_v1); bm.RightHand.getWorldPosition(_v2); o.held.position.copy(_v1); o.held.position.y -= 0.02; o.held.rotation.set(0, h, 0); o.held.visible = true; }
    else o.held.visible = false;
  }

  // ================================================================== SURFERS + SWIMMERS (instanced baked poses)
  const POSES = ['stand', 'crouch', 'padA', 'padB', 'sit', 'wipe', 'swim'];
  const surfers = [], swimmers = [];
  let poseIM = null, boardIM = null, NB = 0, poseMats = null;
  function bakePose(kind, fn) {
    const base = kind === 'man' ? PP.manBase : PP.womanBase;
    const root = T.SkeletonUtils.clone(base); let skm = null; root.traverse((o) => { if (o.isSkinnedMesh) skm = o; });
    { const e = G.Bodies.cache[kind === 'man' ? 'ped_mpraia' : 'ped_fpraia']; skm.geometry = e.geo; }
    const mix = new T.AnimationMixer(root); mix.clipAction(PP.CLIPS[kind].idle).play(); mix.setTime(0.4);
    root.updateMatrixWorld(true);
    const bm = PP.boneMap(root);
    fn(bm); root.updateMatrixWorld(true);
    const info = {}; for (const k of ['Hips', 'Spine1', 'Head', 'LeftFoot', 'RightFoot']) info[k] = bm[k].getWorldPosition(new T.Vector3());
    const g = skm.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = pos.count;
    const S = skm.skeleton, M = S.bones.map((b, i) => new T.Matrix4().multiplyMatrices(b.matrixWorld, S.boneInverses[i]));
    const toModel = new T.Matrix4().copy(skm.matrixWorld).multiply(skm.bindMatrixInverse), bind = skm.bindMatrix;
    const Pa = new Float32Array(n * 3), v = new T.Vector3(), acc = new T.Vector3(), b0 = new T.Vector3();
    const comp = (a, i, c) => (c === 0 ? a.getX(i) : c === 1 ? a.getY(i) : c === 2 ? a.getZ(i) : a.getW(i));
    for (let i = 0; i < n; i++) {
      b0.fromBufferAttribute(pos, i).applyMatrix4(bind); acc.set(0, 0, 0);
      for (let c = 0; c < 4; c++) { const w = comp(sw, i, c); if (w > 0) acc.addScaledVector(v.copy(b0).applyMatrix4(M[comp(si, i, c)]), w); }
      acc.applyMatrix4(toModel); Pa[i * 3] = acc.x; Pa[i * 3 + 1] = acc.y; Pa[i * 3 + 2] = acc.z;
    }
    mix.stopAllAction(); mix.uncacheRoot(root);
    const geo = PP.decimate(Pa, g.attributes.uv, g.index, 0.022);
    return { geo, info };
  }
  function bakeAll(kind) {
    const out = {};
    const A = (bm, b, c, x, y, z) => aimBone(bm[b], bm[c], new T.Vector3(x, y, z).normalize());
    const legs = (bm, th, sh, ft) => { for (const sd of [1, -1]) { const L = sd > 0 ? 'Left' : 'Right'; A(bm, L + 'UpLeg', L + 'Leg', th[0] * sd, th[1], th[2]); A(bm, L + 'Leg', L + 'Foot', sh[0] * sd, sh[1], sh[2]); if (ft) A(bm, L + 'Foot', L + 'ToeBase', ft[0] * sd, ft[1], ft[2]); } };
    const arm = (bm, L, up, fo) => { A(bm, L + 'Arm', L + 'ForeArm', ...up); A(bm, L + 'ForeArm', L + 'Hand', ...fo); };
    // surf stance: board nose = rider's left (+X)
    const stance = (crouch) => (bm) => {
      A(bm, 'Spine', 'Spine1', 0.12, 1, crouch ? 0.45 : 0.22); A(bm, 'Spine1', 'Spine2', 0.12, 1, crouch ? 0.5 : 0.25); A(bm, 'Spine2', 'Neck', 0.2, 1, crouch ? 0.35 : 0.15);
      yawBone(bm.Spine2, 0.35); yawBone(bm.Neck, 0.4); yawBone(bm.Head, 0.6);
      A(bm, 'LeftUpLeg', 'LeftLeg', 0.5, -0.8, crouch ? 0.45 : 0.2); A(bm, 'LeftLeg', 'LeftFoot', 0.15, -0.95, crouch ? -0.35 : -0.15); A(bm, 'LeftFoot', 'LeftToeBase', 0.25, -0.35, 0.9);
      A(bm, 'RightUpLeg', 'RightLeg', -0.5, -0.8, crouch ? 0.45 : 0.2); A(bm, 'RightLeg', 'RightFoot', -0.15, -0.95, crouch ? -0.35 : -0.15); A(bm, 'RightFoot', 'RightToeBase', -0.25, -0.35, 0.9);
      arm(bm, 'Left', [0.9, crouch ? -0.05 : -0.2, 0.4], [0.85, crouch ? 0.05 : -0.25, 0.5]);
      arm(bm, 'Right', [-0.75, crouch ? -0.2 : -0.45, 0.45], [-0.45, -0.5, 0.75]);
    };
    // prone paddling (baked upright, then rotated face-down): final = (x, -z, y) of upright dir
    const paddle = (sideA) => (bm) => {
      A(bm, 'Spine2', 'Neck', 0, 1, -0.3); A(bm, 'Neck', 'Head', 0, 0.75, -0.65);
      legs(bm, [0.06, -1, 0.02], [0.04, -1, -0.05], [0, -1, 0.1]);
      const fwd = [0.15, 0.8, 0.6], back = [0.25, -0.55, 0.8];
      for (const [L, sd, f] of [['Left', 1, sideA], ['Right', -1, !sideA]]) { const v = f ? fwd : back; arm(bm, L, [v[0] * sd, v[1], v[2]], [v[0] * sd * 0.6, v[1], v[2]]); }
    };
    const sitB = (bm) => {
      A(bm, 'Spine', 'Spine1', 0, 1, 0.12);
      legs(bm, [0.55, -0.45, 0.7], [0.18, -1, 0.1], [0.1, -0.6, 0.8]);
      arm(bm, 'Left', [0.25, -0.85, 0.45], [0.1, -0.55, 0.85]); arm(bm, 'Right', [-0.25, -0.85, 0.45], [-0.1, -0.55, 0.85]);
    };
    const wipeB = (bm) => { legs(bm, [0.45, -0.75, -0.45], [0.2, -0.6, -0.8]); arm(bm, 'Left', [0.75, 0.6, 0.25], [0.5, 0.85, 0.2]); arm(bm, 'Right', [-0.7, 0.65, -0.2], [-0.3, 0.95, 0.1]); A(bm, 'Neck', 'Head', 0, 0.8, -0.5); };
    const swimB = (bm) => { legs(bm, [0.15, -0.9, 0.35], [0.05, -0.8, -0.6]); arm(bm, 'Left', [0.85, -0.35, 0.45], [0.7, -0.3, 0.65]); arm(bm, 'Right', [-0.85, -0.35, 0.45], [-0.7, -0.3, 0.65]); };
    const fns = { stand: stance(false), crouch: stance(true), padA: paddle(true), padB: paddle(false), sit: sitB, wipe: wipeB, swim: swimB };
    for (const p of POSES) {
      const { geo, info } = bakePose(kind, fns[p]);
      const H = info.Hips, Sp1 = info.Spine1, Hd = info.Head;
      if (p === 'stand' || p === 'crouch') { geo.rotateY(-Math.PI / 2); geo.computeBoundingBox(); geo.translate(H.z, -geo.boundingBox.min.y, -H.x - 0.12); }
      else if (p === 'padA' || p === 'padB') { geo.rotateX(Math.PI / 2); geo.translate(-Sp1.x, Sp1.z + 0.12, -H.y - 0.15); }
      else if (p === 'sit') geo.translate(-H.x, -H.y + 0.1, -H.z - 0.2);
      else if (p === 'wipe') geo.translate(-H.x, -H.y, -H.z);
      else if (p === 'swim') geo.translate(-Hd.x, -Hd.y, -Hd.z);
      geo.computeVertexNormals(); geo.computeBoundingSphere();
      out[p] = geo;
    }
    return out;
  }
  function buildSurf() {
    const t0 = performance.now();
    const geos = { man: bakeAll('man'), woman: bakeAll('woman') };
    // wetsuits / trunks / swimsuits
    poseMats = { man: [G.Bodies.cache.ped_mpraia.mat], woman: [G.Bodies.cache.ped_fpraia.mat] };
    poseIM = {};
    for (const kind of ['man', 'woman']) {
      poseIM[kind] = poseMats[kind].map((mat) => {
        const o = {};
        for (const p of POSES) { const im = new T.InstancedMesh(geos[kind][p], mat, 12); im.count = 0; im.userData.hi = geos[kind][p]; im.userData.lo = G.Bodies.decimate(geos[kind][p], 0.034); im.visible = false; im.frustumCulled = false; im.instanceMatrix.setUsage(T.DynamicDrawUsage); im.castShadow = false; im.userData.noCull = true; G.scene.add(im); NR(im); o[p] = im; }
        return o;
      });
    }
    // surfboards (instances: static rental racks first, then surfers)
    const bg = makeBoard();
    NB = 0; const nS = boardsStatic.length, rackIM = new T.InstancedMesh(bg, null, nS || 1);
    boardIM = new T.InstancedMesh(bg, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0, envMapIntensity: 1 }), 40); rackIM.material = boardIM.material; rackIM.castShadow = true; rackIM.receiveShadow = boardIM.receiveShadow; rackIM.frustumCulled = false; rackIM.userData.low = { geo: G.Bodies.decimate(bg, 0.13), d: 22 };
    boardIM.instanceMatrix.setUsage(T.DynamicDrawUsage); boardIM.frustumCulled = false; boardIM.castShadow = true; boardIM.userData.noCull = true;
    const E = new T.Euler(), Q = new T.Quaternion(), Pv = new T.Vector3(), Sv = new T.Vector3();
    boardsStatic.forEach((b, i) => { E.set(b.rx, b.ry, b.rz, 'YXZ'); Q.setFromEuler(E); rackIM.setMatrixAt(i, _M.compose(Pv.set(b.x, b.y, b.z), Q, Sv.set(1, 1, b.s))); rackIM.setColorAt(i, new T.Color(b.c)); });
    G.scene.add(boardIM, rackIM); NR(rackIM); NR(boardIM);
    // surfers in the surf zone
    const bcol = ['#ffffff', '#fefae0', '#ffd166', '#90e0ef', '#ef476f', '#06d6a0', '#ffffff', '#f4a261', '#caf0f8', '#ffffff'];
    const NS = +(QS.get('surfers') || 16);
    for (let i = 0; i < NS; i++) {
      const kind = i % 4 === 3 ? 'woman' : 'man', mat = kind === 'man' ? (i % 3 === 2 ? 2 : i % 2) : (i % 2);
      const z = SURF.z0 + 25 + ((i + 0.5) / NS) * (SURF.z1 - SURF.z0 - 50) + (rnd() - 0.5) * 15;
      const s = { kind, mat, z, shore: 60 + rnd() * 60, h: Math.PI / 2, st: rnd() < 0.5 ? 'wait' : 'paddleOut', t: rnd() * 10, roll: 0, pitch: 0, ph: rnd(), long: i % 5 === 0 ? 1.35 : 1, bi: NB + i, side: rnd() < 0.5 ? 1 : -1, by: 0 };
      s.x = G.coastX(z) + s.shore; boardIM.setColorAt(NB + i, new T.Color(bcol[i % bcol.length])); surfers.push(s);
    }
    // swimmers bobbing in the shallows (in front of the clusters, out of the big surf)
    for (const cl of clusters) for (let k = 0; k < 4; k++) {
      const z = cl.zc + (rnd() - 0.5) * 70; if (zoneW(z) > 0.2 && G.surfPatched) continue;
      const kind = rnd() < 0.5 ? 'man' : 'woman';
      swimmers.push({ kind, mat: kind === 'man' ? 2 + (k % 2) : 1 + (k % 2), z, shore: 7 + rnd() * 16, h: rnd() * TAU, t: rnd() * 10, dive: 0 });
    }
    boardIM.instanceColor.needsUpdate = true;
    G.beachSurf = { surfers: surfers.length, swimmers: swimmers.length, bakeMs: Math.round(performance.now() - t0), tris: geos.man.stand.index.count / 3 };
  }
  const SP = () => (G.surfPatched ? { ph: bigPh, k: 0.12, w: 0.75, phiT: 0.33, wait: [96, 128], end: 20, ride: [3.2, 2.2] } : { ph: smallPh, k: 0.21, w: 1.7, phiT: Math.PI / 2 - 0.55, wait: [52, 66], end: 9, ride: [2.4, 1.5] });
  const modT = (a) => ((a % TAU) + TAU) % TAU;
  function surfUpd(s, dt, t, sp) {
    s.t -= dt; const coast = G.coastX(s.z);
    switch (s.st) {
      case 'wait': {
        s.pose = 'sit'; s.h += G.angD(s.h, s.faceH ?? Math.PI / 2) * Math.min(1, dt * 0.6);
        s.shore += (rnd() - 0.5) * dt * 0.3;
        if (s.t < 0) { s.st = 'catch'; s.t = 14; s.h0 = -Math.PI / 2 + s.side * (0.35 + rnd() * 0.3); s.skip = rnd() < 0.35; s.lastP = modT(sp.ph(s.shore, coast + s.shore, s.z, t) - sp.phiT); }
        break;
      }
      case 'catch': case 'paddleOut': {
        const out = s.st === 'paddleOut';
        s.h += G.angD(s.h, out ? Math.PI / 2 + s.side * 0.15 : s.h0) * Math.min(1, dt * 1.4);
        const v = out ? 1.25 : 1.7; s.shore += Math.sin(s.h) * v * dt; s.z += Math.cos(s.h) * v * dt;
        s.ph += dt * (out ? 0.9 : 1.3); s.pose = s.ph % 1 < 0.5 ? 'padA' : 'padB';
        if (out) { if (s.shore > s.waitAt) { s.st = 'wait'; s.t = 4 + rnd() * 16; s.faceH = Math.PI / 2 + (rnd() - 0.5) * 2.2; } }
        else {
          const p = modT(sp.ph(s.shore, coast + s.shore, s.z, t) - sp.phiT);
          if (p < s.lastP - 3) { // the face just reached the surfer
            if (s.skip) { s.skip = false; } else { s.st = 'ride'; s.Phi = sp.ph(s.shore, coast + s.shore, s.z, t) - p; s.rt = 0; s.side = Math.cos(s.h0) > 0 ? 1 : -1; s.pose = 'crouch'; s.wipeAt = rnd() < 0.3 ? 2.5 + rnd() * 5 : 1e9; splash(coast + s.shore, G.WL + 0.3, s.z, 6, 1.2); }
          }
          s.lastP = p;
          if (s.t < 0 && s.st === 'catch') { s.st = 'paddleOut'; s.waitAt = sp.wait[0] + rnd() * (sp.wait[1] - sp.wait[0]); }
        }
        break;
      }
      case 'ride': {
        s.rt += dt;
        const osc = 0.16 * Math.sin(s.rt * 1.25 + s.ph * 6);
        let sh = s.shore; for (let k = 0; k < 3; k++) sh += (s.Phi + osc - sp.ph(sh, coast + sh, s.z, t)) / sp.k;
        const vz = s.side * (sp.ride[0] + sp.ride[1] * Math.sin(s.rt * 1.1 + s.ph * 4));
        const ox = coast + s.shore, oz = s.z;
        s.shore = sh; s.z += vz * dt;
        const nx = G.coastX(s.z) + s.shore, hn = Math.atan2(nx - ox, s.z - oz);
        const dh = G.angD(s.h, hn); s.h += dh * Math.min(1, dt * 5);
        s.roll += (clamp(-dh * 4, -0.55, 0.55) - s.roll) * Math.min(1, dt * 4);
        s.pose = s.rt < 0.5 ? 'crouch' : Math.abs(s.roll) > 0.3 || osc < -0.08 ? 'crouch' : 'stand';
        if (rnd() < dt * 18) spray(nx - Math.sin(s.h) * 0.9, seaY(nx, s.z, t) + 0.1, s.z - Math.cos(s.h) * 0.9, s.h, s.roll);
        const out = s.z < SURF.z0 + 5 || s.z > SURF.z1 - 5;
        if (s.rt > s.wipeAt) { s.st = 'wipe'; s.t = 2.8; s.wv = 4.5; s.wr = 0; splash(nx, seaY(nx, s.z, t) + 0.3, s.z, 26, 2.4); }
        else if (s.shore < sp.end || out) { s.st = 'kick'; s.t = 1.1; }
        break;
      }
      case 'kick': s.pose = 'sit'; s.roll *= 1 - dt * 3; s.h += G.angD(s.h, Math.PI / 2) * Math.min(1, dt * 2.5); if (s.t < 0) { s.st = 'paddleOut'; s.waitAt = sp.wait[0] + rnd() * (sp.wait[1] - sp.wait[0]); } break;
      case 'wipe': {
        s.pose = 'wipe'; s.wv *= 1 - dt * 1.2; s.shore -= s.wv * dt; s.wr += dt * (s.t > 1.8 ? 7 : 1.5); s.roll = s.wr;
        if (s.t < 0) { s.st = 'paddleOut'; s.roll = 0; s.waitAt = sp.wait[0] + rnd() * (sp.wait[1] - sp.wait[0]); s.h = Math.PI / 2; splash(G.coastX(s.z) + s.shore, G.WL + 0.2, s.z, 8, 0.8); }
        break;
      }
    }
    s.shore = clamp(s.shore, 3, 150);
    s.z = clamp(s.z, SURF.z0 - 40, SURF.z1 + 40);
    s.x = G.coastX(s.z) + s.shore;
  }
  const _E = new T.Euler(), _Q = new T.Quaternion(), _P = new T.Vector3(), _S = new T.Vector3(), _M2 = new T.Matrix4(), _M3 = new T.Matrix4();
  function updateSurf(dt, t, fx, fz) {
    if (!poseIM) return;
    const far = Math.hypot(fx - 700, fz - 420) > 1500;
    for (const k of ['man', 'woman']) for (const set of poseIM[k]) for (const p of POSES) set[p].count = 0;
    const sp = SP();
    const put = (kind, mat, pose, m) => { const im = poseIM[kind][mat % poseIM[kind].length][pose]; if (im.count >= 12) return; im.setMatrixAt(im.count++, m); };
    for (const s of surfers) {
      surfUpd(s, dt, t, sp);
      if (far) continue;
      const y = seaY(s.x, s.z, t), fxh = Math.sin(s.h), fzh = Math.cos(s.h);
      const yf = seaY(s.x + fxh * 0.9, s.z + fzh * 0.9, t), yb = seaY(s.x - fxh * 0.9, s.z - fzh * 0.9, t);
      let pitch = -Math.atan2(yf - yb, 1.8), by = y + 0.01;
      if (s.pose === 'sit') { pitch -= 0.22; by = y - 0.05; }
      if (s.st === 'wipe') { // board tumbles away from the rider
        const tb = 2.8 - s.t; by = y + 0.15 + Math.max(0, Math.sin(tb * 3)) * 0.6 * Math.max(0, 1 - tb / 1.5);
        _E.set(pitch - tb * 2.5 * (tb < 1.2 ? 1 : 0), s.h + tb * 1.5, s.wr * 1.3, 'YXZ'); _Q.setFromEuler(_E);
        boardIM.setMatrixAt(s.bi, _M2.compose(_P.set(s.x - fxh * 1.6, by, s.z - fzh * 1.6), _Q, _S.set(1, 1, s.long)));
        _E.set(-0.6 - tb * 0.8, s.h, s.wr, 'YXZ'); _Q.setFromEuler(_E);
        const sink = clamp((tb - 0.5) * 0.9, 0, 1.6);
        if (tb < 2.4) put(s.kind, s.mat, 'wipe', _M3.compose(_P.set(s.x, y + 0.6 - sink, s.z), _Q, _S.set(1, 1, 1)));
        continue;
      }
      _E.set(pitch, s.h, s.roll, 'YXZ'); _Q.setFromEuler(_E);
      _M2.compose(_P.set(s.x, by, s.z), _Q, _S.set(1, 1, s.long)); boardIM.setMatrixAt(s.bi, _M2);
      _M3.compose(_P.set(s.x, by + 0.035, s.z), _Q, _S.set(1, 1, 1));
      put(s.kind, s.mat, s.pose, _M3);
    }
    for (const w of swimmers) {
      w.t -= dt; if (w.t < 0) { w.t = 4 + rnd() * 8; w.vh = rnd() * TAU; w.v = rnd() < 0.5 ? 0 : 0.35; if (rnd() < 0.12) w.dive = 2.2; }
      if (w.vh != null) { w.shore = clamp(w.shore + Math.sin(w.vh) * w.v * dt, 6, 26); w.z += Math.cos(w.vh) * w.v * dt; w.h += G.angD(w.h, w.v > 0 ? w.vh : Math.PI / 2 + Math.PI) * Math.min(1, dt); }
      if (w.dive > 0) { w.dive -= dt; if (w.dive < 0.05 && w.dive > 0) splash(G.coastX(w.z) + w.shore, G.WL + 0.1, w.z, 4, 0.5); }
      if (far) continue;
      const x = G.coastX(w.z) + w.shore, y = seaY(x, w.z, t);
      const dive = w.dive > 0 ? Math.sin(Math.min(1, (2.2 - w.dive) / 0.4) * Math.PI / 2) * 1.2 * Math.min(1, w.dive / 0.4) : 0;
      _E.set(0.15 * Math.sin(t * 1.3 + w.z), w.h, 0.08 * Math.sin(t * 1.1 + w.shore), 'YXZ'); _Q.setFromEuler(_E);
      put(w.kind, w.mat, 'swim', _M3.compose(_P.set(x, y + 0.1 - dive, w.z), _Q, _S.set(1, 1, 1)));
    }
    const cq = G.camera.position; let near = false; for (const s of surfers) if ((s.x - cq.x) ** 2 + (s.z - cq.z) ** 2 < 500) near = true; for (const s of swimmers) if ((G.coastX(s.z) + s.shore - cq.x) ** 2 + (s.z - cq.z) ** 2 < 500) near = true;
    boardIM.count = NB + surfers.length; boardIM.instanceMatrix.needsUpdate = true;
    for (const k of ['man', 'woman']) for (const set of poseIM[k]) for (const p of POSES) { const im = set[p]; im.visible = im.count > 0; im.geometry = near ? im.userData.hi : im.userData.lo; if (im.count) im.instanceMatrix.needsUpdate = true; }
  }
  function nearestSurfer(x, z) { let b = null, bd = 1e9; for (const s of surfers) { if (s.st !== 'ride') continue; const d = Math.hypot(s.x - x, s.z - z); if (d < bd) { bd = d; b = s; } } return b ? { x: b.x, y: G.WL + 1.2, z: b.z } : null; }

  // ================================================================== PARTICLES (grill smoke, splashes, spray)
  const PN = 700;
  const part = { n: 0, head: 0 };
  function buildParticles() {
    const g = new T.BufferGeometry();
    part.pos = new Float32Array(PN * 3); part.vel = new Float32Array(PN * 3); part.col = new Float32Array(PN * 4); part.size = new Float32Array(PN);
    part.life = new Float32Array(PN); part.max = new Float32Array(PN); part.s0 = new Float32Array(PN); part.s1 = new Float32Array(PN); part.a0 = new Float32Array(PN); part.kind = new Uint8Array(PN);
    g.setAttribute('position', new T.BufferAttribute(part.pos, 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('col', new T.BufferAttribute(part.col, 4).setUsage(T.DynamicDrawUsage));
    g.setAttribute('size', new T.BufferAttribute(part.size, 1).setUsage(T.DynamicDrawUsage));
    g.boundingSphere = new T.Sphere(new T.Vector3(), 1e7);
    const c = G.cv(64, 64), x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const tex = new T.CanvasTexture(c);
    const uniforms = T.UniformsUtils.merge([T.UniformsLib.fog]);
    Object.assign(uniforms, { map: { value: tex }, uScale: { value: 500 }, uNight: G.U.night });
    const mat = new T.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, fog: true,
      vertexShader: `attribute float size; attribute vec4 col; varying vec4 vC; uniform float uScale;
        #include <fog_pars_vertex>
        void main(){ vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_PointSize = clamp(size * uScale / -mvPosition.z, 0.0, 220.0); gl_Position = projectionMatrix * mvPosition; vC = col;
        #include <fog_vertex>
        }`,
      fragmentShader: `uniform sampler2D map; uniform float uNight; varying vec4 vC;
        #include <fog_pars_fragment>
        void main(){ vec4 t = texture2D(map, gl_PointCoord); if (vC.a * t.a < 0.004) discard; gl_FragColor = vec4(vC.rgb * (1.0 - uNight * 0.7), vC.a * t.a);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
        #include <fog_fragment>
        }` });
    part.pts = new T.Points(g, mat); part.pts.frustumCulled = false; part.pts.renderOrder = 5; G.scene.add(part.pts); NR(part.pts);
  }
  function emit(x, y, z, vx, vy, vz, life, s0, s1, a0, r, g2, b, kind) {
    const i = part.head; part.head = (part.head + 1) % PN; part.n = Math.max(part.n, i + 1);
    part.pos.set([x, y, z], i * 3); part.vel.set([vx, vy, vz], i * 3); part.life[i] = life; part.max[i] = life; part.s0[i] = s0; part.s1[i] = s1; part.a0[i] = a0; part.kind[i] = kind;
    part.col[i * 4] = r; part.col[i * 4 + 1] = g2; part.col[i * 4 + 2] = b;
  }
  function splash(x, y, z, n, k) { for (let i = 0; i < n; i++) { const a = rnd() * TAU, s = rnd() * 2.2 * k; emit(x, y, z, Math.cos(a) * s, 2 + rnd() * 3.5 * k, Math.sin(a) * s, 0.8 + rnd() * 0.8, 0.5 * k, 1.6 * k, 0.75, 0.95, 0.97, 1, 1); } }
  function spray(x, y, z, h, roll) { const sx = -Math.cos(h) * Math.sign(roll || 1), sz = Math.sin(h) * Math.sign(roll || 1); emit(x, y, z, sx * (1 + rnd() * 2) - Math.sin(h) * 1.5, 1.5 + rnd() * 2, sz * (1 + rnd() * 2) - Math.cos(h) * 1.5, 0.6 + rnd() * 0.5, 0.35, 1.3, 0.6, 0.95, 0.97, 1, 1); }
  function updateParticles(dt, fx, fz) {
    if (!part.pts) return;
    // grill smoke near the player
    for (const g of grills) {
      if (Math.abs(g.x - fx) > 110 || Math.abs(g.z - fz) > 110) continue;
      g.acc += dt * 7;
      while (g.acc > 1) { g.acc--; emit(g.x + (rnd() - 0.5) * 0.9, g.y, g.z + (rnd() - 0.5) * 0.25, -0.25 + (rnd() - 0.5) * 0.2, 0.55 + rnd() * 0.35, (rnd() - 0.5) * 0.2, 3.2 + rnd() * 1.5, 0.35, 2.4, 0.32, 0.78, 0.77, 0.75, 0); }
    }
    const cam = G.camera; part.pts.material.uniforms.uScale.value = G.renderer.domElement.height / (2 * Math.tan((cam.fov * Math.PI) / 360));
    let alive = 0;
    for (let i = 0; i < part.n; i++) {
      if (part.life[i] <= 0) { part.col[i * 4 + 3] = 0; part.size[i] = 0; continue; }
      part.life[i] -= dt; const u = 1 - Math.max(0, part.life[i]) / part.max[i];
      const v = part.vel;
      if (part.kind[i] === 1) { v[i * 3 + 1] -= 9.8 * dt; v[i * 3] *= 1 - dt * 0.8; v[i * 3 + 2] *= 1 - dt * 0.8; }
      else { v[i * 3] += -0.15 * dt; v[i * 3 + 1] *= 1 - dt * 0.15; }
      part.pos[i * 3] += v[i * 3] * dt; part.pos[i * 3 + 1] += v[i * 3 + 1] * dt; part.pos[i * 3 + 2] += v[i * 3 + 2] * dt;
      part.size[i] = lerp(part.s0[i], part.s1[i], Math.sqrt(u));
      part.col[i * 4 + 3] = part.a0[i] * (part.kind[i] === 1 ? 1 - u * u : Math.min(1, u * 6) * (1 - u));
      alive++;
    }
    const ga = part.pts.geometry.attributes; ga.position.needsUpdate = ga.col.needsUpdate = ga.size.needsUpdate = true;
    part.pts.geometry.setDrawRange(0, part.n);
    part.pts.visible = alive > 0;
  }

  // ================================================================== SOUND (crowd murmur, grill sizzle, wave crashes)
  const snd = { ok: false };
  function initSound() {
    const AC = G.AC; if (!AC || snd.ok) return; snd.ok = true;
    const out = G.sfxOut || AC.destination;
    const nb = AC.createBuffer(1, AC.sampleRate * 3, AC.sampleRate), d = nb.getChannelData(0);
    let b0 = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b0 = 0.97 * b0 + 0.03 * w; d[i] = w * 0.6 + b0 * 3; }
    snd.nb = nb;
    // murmur: 3 formant-ish bands with syllable-rate random gain
    snd.mur = AC.createGain(); snd.mur.gain.value = 0; snd.mur.connect(out); snd.bands = [];
    for (const [f, q] of [[320, 2.5], [780, 3], [1650, 4], [2500, 5]]) {
      const s = AC.createBufferSource(); s.buffer = nb; s.loop = true; s.playbackRate.value = 0.9 + Math.random() * 0.2;
      const bp = AC.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      const g = AC.createGain(); g.gain.value = 0; s.connect(bp); bp.connect(g); g.connect(snd.mur); s.start(0, Math.random() * 2);
      snd.bands.push({ g, bp, f });
    }
    // grill sizzle
    { const s = AC.createBufferSource(); s.buffer = nb; s.loop = true; const hp = AC.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3200; snd.siz = AC.createGain(); snd.siz.gain.value = 0; s.connect(hp); hp.connect(snd.siz); snd.siz.connect(out); s.start(); }
    snd.t = 0; snd.lastQ = 0;
  }
  function crash(vol) {
    const AC = G.AC; if (!AC || !snd.ok) return;
    const s = AC.createBufferSource(); s.buffer = snd.nb; const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; const g = AC.createGain(); const t = AC.currentTime;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2); lp.frequency.setValueAtTime(1400, t); lp.frequency.exponentialRampToValueAtTime(300, t + 3);
    s.connect(lp); lp.connect(g); g.connect(G.sfxOut || AC.destination); s.start(t, Math.random()); s.stop(t + 3.4);
  }
  function updateSound(dt, fx, fz) {
    if (!G.AC) return; if (!snd.ok) initSound();
    const AC = G.AC, now = AC.currentTime;
    let dc = 1e9; for (const s of stallsAll) { const d = Math.hypot(s.x - fx, s.z - fz); if (d < dc) dc = d; }
    let busy = 0; for (const o of pool) if (o.role && Math.hypot(o.x - fx, o.z - fz) < 25) busy++;
    const mv = (1 - sm(8, 55, dc)) * Math.min(1, 0.35 + busy * 0.08) * 0.32;
    snd.mur.gain.setTargetAtTime(mv, now, 0.4);
    snd.t -= dt;
    if (snd.t < 0) { snd.t = 0.09 + Math.random() * 0.12; for (const b of snd.bands) { b.g.gain.setTargetAtTime(Math.random() < 0.45 ? 0 : 0.25 + Math.random() * 0.75, now, 0.04); b.bp.frequency.setTargetAtTime(b.f * (0.8 + Math.random() * 0.45), now, 0.05); } }
    let dg = 1e9; for (const g of grills) { const d = Math.hypot(g.x - fx, g.z - fz); if (d < dg) dg = d; }
    snd.siz.gain.setTargetAtTime((1 - sm(2, 14, dg)) * 0.05 * (0.7 + Math.random() * 0.6), now, 0.05);
    // big waves breaking in the surf zone near the listener
    if (G.surfPatched) {
      const zc = clamp(fz, SURF.z0, SURF.z1), sx = G.coastX(zc) + 45, q = fract(bigPh(45, sx, zc, G.U.time.value) / TAU);
      if (q < 0.2 && snd.lastQ > 0.8) { const d = Math.hypot(sx - fx, zc - fz); if (d < 420) crash(Math.max(0.02, 0.5 * zoneW(fz) * (1 - d / 420))); }
      snd.lastQ = q;
    }
  }

  // ================================================================== MODULE
  G.register({
    name: 'beachlife', label: 'Montando as barracas…',
    async init(progress) {
      PP = G.People;
      G.surfPatched = !!(G.surfPatched || (G.ocean && G.ocean.material && /surfZone/.test(G.ocean.material.vertexShader)));
      buildClusters();
      if (!PP) { console.warn('beachlife: G.People missing (people.js not exposing it) — stalls only'); return; }
      progress && progress(0.3, 'Chamando os ambulantes…');
      buildHeld(); buildPool(); buildRoles();
      progress && progress(0.6, 'Encerando as pranchas…');
      await new Promise((r) => setTimeout(r, 0));
      buildSurf(); buildParticles();
      if (QS.get('surftest')) { // test hook: surfer 0 (+1 paddling, +2 waiting) right in front of x=735,z=420
        const sp = SP(), s0 = surfers[0], coast = G.coastX(420); s0.z = 420; s0.shore = 52; const ph = sp.ph(52, coast + 52, 420, 0);
        Object.assign(s0, { st: 'ride', Phi: ph - modT(ph - sp.phiT) + TAU, rt: 1, side: 1, h: -Math.PI / 2 + 0.5, wipeAt: 1e9, pose: 'stand', kind: QS.get('surftest') === 'w' ? 'woman' : s0.kind });
        Object.assign(surfers[1], { z: 428, shore: 70, st: 'paddleOut', waitAt: 120, h: Math.PI / 2 }); Object.assign(surfers[2], { z: 412, shore: 64, st: 'wait', t: 30, faceH: Math.PI });
      }
      if (QS.get('beachdbg')) console.warn('beachlife', JSON.stringify({ stalls: stallsAll.length, roles: roles.length, pool: pool.length, surf: G.beachSurf, patched: G.surfPatched }));
    },
    update(dt, t) {
      if (!PP || !pool.length) return;
      if (G.camera.position.x < 120 || Math.abs(G.camera.position.z) > 1400) { this._sk = (this._sk || 0) + dt; if ((this._f = (this._f || 0) + 1) % 4) return; dt = this._sk; this._sk = 0; } // far from the beach: quarter rate
      frameNo++;
      const cam = G.camera, P = G.Player;
      cam.updateMatrixWorld(); pmx.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(pmx);
      const fx = cam.position.x, fz = cam.position.z;
      callCd -= dt; if (subT > 0) { subT -= dt; if (subT <= 0 && subEl) subEl.style.opacity = 0; }
      // simulate roles near the player at full rate, the rest at a low rate
      for (const g of groups) groupUpd(g, dt);
      const slow = frameNo % 4;
      for (let i = 0; i < roles.length; i++) {
        const r = roles[i];
        if (r.body || Math.abs(r.x - fx) + Math.abs(r.z - fz) < 260) roleUpd(r, dt);
        else if (i % 4 === slow) roleUpd(r, dt * 4);
      }
      volleyUpd(dt);
      bindT -= dt; if (bindT < 0) { bindT = 0.5; rebind(fx, fz); }
      updateBodies(dt, fx, fz);
      updateSurf(dt, G.U.time.value, fx, fz);
      updateParticles(dt, fx, fz);
      updateSound(dt, P ? P.x : fx, P ? P.z : fz);
    },
  });
})();

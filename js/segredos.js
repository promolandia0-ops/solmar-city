// ============================================================================
// SOLMAR CITY — segredos.js (owner: Agente Atividades)
// Part 1: G.Seg, a small kit shared with atividades.js — sites that only live near
//   the player, act button, 3D markers + map icons, HUD panel, subtitles, signs,
//   local-frame builder, pooled actors (guards, dancers…), smoke, synth.
// Part 2: the secrets
//   ZONA 31 (1310,2330)  military research base: guards warn, then shoot; hangar with
//     an alien craft, lab tanks and the X-31 jetpack to steal
//   Centro de Lançamento (1290,2150)  bunker button → countdown, launch; the rocket is
//     back on the pad the next game day
//   Crashed UFO (-1550,-1670)  touch it → 60 s of moon gravity
//   20 golden ETs with prizes at 5 / 10 / 20, orelhões that ring and give hints,
//   the giant duck of Parque Central, the Lady of the lighthouse
// Saved in localStorage 'solmar_segredos'.
// ============================================================================
(function () {
  const G = window.G, T = G.T, DS = G.Dist, W = G.World, rnd = Math.random, clamp = G.clamp, KEY = 'solmar_segredos';
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const SG = (G.Seg = { INT: 1.1, sites: [], marks: [], icons: [], antes: [], mat: {}, frame: 0 });
  const st = (SG.st = Object.assign({ dia: 1, ets: [], mapa: {}, jet: 0, jetOn: 1, fogDia: -9, fogN: 0, pato: [0, 0], dama: -1, ufo: 0 }, (() => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } })()));
  SG.save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} };
  const Pl = () => G.Player, obj = () => (G.Player.vehicle && !G.Player.vehicle.fake ? G.Player.vehicle : G.Player);
  SG.obj = obj; SG.free = () => { const P = G.Player; return !P.vehicle && !P.fall && !P.swim && !SG.busy && !(G.Health && G.Health.dead); };
  SG.din = (n) => '$' + Math.round(n).toLocaleString('pt-BR');

  // ---------------------------------------------------------------- act button: SG.act(label, fn) every frame while it applies
  let cur = null;
  SG.act = (label, fn, pr = 1) => { if (cur && cur.f === SG.frame && cur.pr > pr) return; cur = { label, fn, pr, f: SG.frame }; };
  function hookAct() { const prev = G.onAct; G.onAct = (...a) => { if (cur && SG.frame - cur.f < 2 && !G.travelling && !(G.Health && G.Health.dead)) { const f = cur.fn; cur = null; f(); return true; } return prev ? prev(...a) : false; }; }

  // ---------------------------------------------------------------- HUD panel (left, under the health bar) + subtitles
  const css = document.createElement('style');
  css.textContent = `#sgP{position:absolute;left:calc(max(16px,env(safe-area-inset-left)) + 76px);top:150px;min-width:168px;max-width:250px;display:none;background:rgba(10,12,20,.62);border-left:4px solid var(--c,#ffd27a);padding:7px 12px 8px;border-radius:0 8px 8px 0;font-family:'Barlow Condensed',sans-serif;pointer-events:none}
  #sgP b{display:block;font:15px/1.1 Anton,sans-serif;letter-spacing:.4px;color:var(--c,#ffd27a)}#sgP i{display:block;font:normal 26px/1.1 Anton,sans-serif;color:#fff}#sgP span{display:block;font-weight:600;font-size:15px;line-height:1.15;opacity:.92}
  #sgP u{display:block;height:5px;background:rgba(255,255,255,.2);border-radius:3px;margin-top:5px;overflow:hidden}#sgP u s{display:block;height:100%;width:0;background:var(--c,#ffd27a)}
  #sgX{position:absolute;left:100%;top:0;margin-left:6px;min-width:44px;height:44px;border-radius:22px;background:rgba(10,12,20,.62);border:1.5px solid rgba(255,255,255,.5);font:700 18px 'Barlow Condensed',sans-serif;pointer-events:auto;display:none}
  #sgS{position:fixed;left:50%;bottom:112px;transform:translateX(-50%);z-index:13;pointer-events:none;font:700 20px 'Barlow Condensed',sans-serif;color:#fff;background:rgba(10,8,20,.76);border-left:4px solid #7dff9a;padding:7px 14px;border-radius:8px;opacity:0;transition:opacity .2s;max-width:62vw;text-align:center}
  #sgJ{position:absolute;left:calc(max(16px,env(safe-area-inset-left)) + 76px);top:250px;height:44px;padding:0 14px 0 12px;border-radius:22px;background:rgba(10,12,20,.55);border:1.5px solid rgba(255,255,255,.5);font:700 15px 'Barlow Condensed',sans-serif;pointer-events:auto;display:none;overflow:hidden}#sgJ s{position:absolute;left:0;bottom:0;height:4px;width:100%;background:#ff9a3a}#sgJ.off{opacity:.6}
  @media (max-height:560px){#sgP{left:calc(max(16px,env(safe-area-inset-left)) + 42px);top:74px;padding:5px 10px 6px;min-width:140px}#sgP b{font-size:13px}#sgP i{font-size:21px}#sgP span{font-size:13px}#sgS{font-size:16px;bottom:58px}#sgJ{top:176px;height:40px;font-size:13px}}`;
  document.head.appendChild(css);
  const pn = document.createElement('div'); pn.id = 'sgP'; pn.innerHTML = '<b></b><i></i><span></span><u><s></s></u><button id="sgX" aria-label="Desistir">✕</button>';
  const sub = document.createElement('div'); sub.id = 'sgS'; const jb = document.createElement('button'); jb.id = 'sgJ'; jb.innerHTML = '<em style="font-style:normal"></em><s></s>';
  { const h = document.getElementById('hud'); h.append(pn, jb); document.body.append(sub); }
  let pan = null, panF = -9, subT = 0; const PN = pn.children, pc = {};
  const setT = (i, v) => { v = v || ''; if (pc[i] !== v) { pc[i] = v; PN[i].textContent = v; PN[i].style.display = v ? 'block' : 'none'; } };
  SG.panel = (o) => { pan = o; panF = SG.frame; };          // call every frame: {t,v,s,k,c,x:cancelFn}
  function drawPanel() {
    const on = pan && SG.frame - panF < 2; if (pc.on !== on) { pc.on = on; pn.style.display = on ? 'block' : 'none'; } if (!on) { pan = null; return; }
    setT(0, pan.t); setT(1, pan.v); setT(2, pan.s); const k = pan.k == null ? -1 : Math.round(clamp(pan.k, 0, 1) * 100); if (pc.k !== k) { pc.k = k; PN[3].style.display = k < 0 ? 'none' : 'block'; PN[3].firstChild.style.width = k + '%'; }
    const c = pan.c || '#ffd27a'; if (pc.c !== c) { pc.c = c; pn.style.setProperty('--c', c); } const x = !!pan.x; if (pc.x !== x) { pc.x = x; PN[4].style.display = x ? 'block' : 'none'; }
  }
  PN[4].addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (pan && pan.x) pan.x(); });
  SG.fala = (txt, dur = 4, col = '#7dff9a') => { sub.textContent = txt; sub.style.borderColor = col; sub.style.opacity = 1; subT = dur; };

  // ---------------------------------------------------------------- synth
  let nb = null;
  const vol = (x, z, r = 40) => { if (x == null) return 1; const c = G.camera.position; return clamp(1.15 - Math.hypot(c.x - x, c.z - z) / r, 0, 1); };
  SG.tone = (f, t0 = 0, dur = 0.2, v = 0.2, type = 'sine', f2 = 0, out = null) => { const ac = G.AC; if (!ac || v < 0.002) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + t0; o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(out || G.sfxOut); o.start(t); o.stop(t + dur + 0.05); };
  SG.nbuf = () => { const ac = G.AC; if (!nb && ac) { nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1; } return nb; };
  SG.noise = (t0, dur, type, f, v, out = null) => { const ac = G.AC; if (!ac || v < 0.002) return; const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + t0; s.buffer = SG.nbuf(); s.loop = true; fl.type = type; fl.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(fl); fl.connect(g); g.connect(out || G.sfxOut); s.start(t, rnd() * 0.8); s.stop(t + dur + 0.02); };
  // a continuous sound whose volume is set every frame; returns {set(v, f)}
  SG.loop = (type, f, q, osc) => { let n = null; return { set(v, fr) { const ac = G.AC; if (!ac) return; if (!n) { if (v < 0.003) return; const g = ac.createGain(), fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q || 0.7; let s; if (osc) { s = ac.createOscillator(); s.type = osc; s.frequency.value = f; } else { s = ac.createBufferSource(); s.buffer = SG.nbuf(); s.loop = true; } g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(G.sfxOut); s.start(); n = { g, fl, s }; } n.g.gain.setTargetAtTime(v, ac.currentTime, 0.08); if (fr) (osc ? n.s.frequency : n.fl.frequency).setTargetAtTime(fr, ac.currentTime, 0.1); } }; };
  SG.vol = vol;
  SG.win = () => { for (const [f, t] of [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.36]]) SG.tone(f, t, 0.35, 0.16, 'square'); };

  // ---------------------------------------------------------------- glyphs (map icons and marker sprites): drawn in a 100×100 box, no emoji fonts needed
  const GL = {
    bandeira(g) { g.fillRect(30, 20, 6, 62); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2 === 0) g.fillRect(36 + i * 11, 22 + j * 11, 11, 11); g.strokeRect(36, 22, 44, 33); },
    rampa(g) { g.beginPath(); g.moveTo(16, 76); g.lineTo(84, 76); g.lineTo(84, 34); g.fill(); g.beginPath(); g.moveTo(34, 30); g.lineTo(58, 18); g.lineTo(54, 34); g.fill(); g.lineWidth = 6; g.beginPath(); g.moveTo(18, 46); g.quadraticCurveTo(34, 26, 52, 25); g.stroke(); },
    pizza(g) { g.beginPath(); g.moveTo(50, 84); g.lineTo(20, 30); g.quadraticCurveTo(50, 10, 80, 30); g.fill(); g.globalCompositeOperation = 'destination-out'; for (const [x, y] of [[42, 38], [58, 42], [50, 58]]) { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); } g.globalCompositeOperation = 'source-over'; },
    chave(g) { g.lineWidth = 13; g.beginPath(); g.moveTo(30, 74); g.lineTo(60, 42); g.stroke(); g.lineWidth = 10; g.beginPath(); g.arc(68, 32, 15, 0.1, 4.6); g.stroke(); },
    tirolesa(g) { g.lineWidth = 6; g.beginPath(); g.moveTo(14, 22); g.lineTo(86, 44); g.stroke(); g.beginPath(); g.moveTo(50, 33); g.lineTo(50, 52); g.stroke(); g.beginPath(); g.arc(50, 56, 7, 0, 7); g.fill(); g.lineWidth = 9; g.beginPath(); g.moveTo(50, 62); g.lineTo(48, 76); g.lineTo(58, 86); g.stroke(); },
    banco(g) { g.beginPath(); g.moveTo(50, 14); g.lineTo(86, 36); g.lineTo(14, 36); g.fill(); for (const x of [22, 38, 54, 70]) g.fillRect(x, 42, 9, 26); g.fillRect(15, 73, 70, 9); },
    alvo(g) { g.lineWidth = 7; for (const r of [32, 18]) { g.beginPath(); g.arc(50, 50, r, 0, 7); g.stroke(); } g.beginPath(); g.arc(50, 50, 6, 0, 7); g.fill(); },
    nota(g) { g.fillRect(38, 20, 7, 48); g.fillRect(70, 14, 7, 46); g.beginPath(); g.moveTo(38, 20); g.lineTo(77, 12); g.lineTo(77, 28); g.lineTo(38, 36); g.fill(); for (const [x, y] of [[32, 70], [64, 62]]) { g.beginPath(); g.ellipse(x, y, 13, 9, -0.3, 0, 7); g.fill(); } },
    peso(g) { g.fillRect(28, 46, 44, 8); for (const x of [16, 74]) g.fillRect(x, 34, 10, 32); for (const x of [26, 64]) g.fillRect(x, 26, 10, 48); },
    peixe(g) { g.beginPath(); g.ellipse(44, 50, 28, 17, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(66, 50); g.lineTo(88, 32); g.lineTo(88, 68); g.fill(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(30, 46, 4, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over'; },
    ovni(g) { g.beginPath(); g.ellipse(50, 56, 38, 12, 0, 0, 7); g.fill(); g.beginPath(); g.arc(50, 50, 18, Math.PI, 0); g.fill(); },
    foguete(g) { g.beginPath(); g.moveTo(50, 10); g.quadraticCurveTo(68, 30, 64, 66); g.lineTo(36, 66); g.quadraticCurveTo(32, 30, 50, 10); g.fill(); g.beginPath(); g.moveTo(36, 48); g.lineTo(22, 74); g.lineTo(78, 74); g.lineTo(64, 48); g.fill(); g.beginPath(); g.moveTo(42, 78); g.lineTo(50, 94); g.lineTo(58, 78); g.fill(); },
    et(g) { g.beginPath(); g.moveTo(50, 88); g.quadraticCurveTo(12, 56, 20, 32); g.quadraticCurveTo(50, 2, 80, 32); g.quadraticCurveTo(88, 56, 50, 88); g.fill(); g.globalCompositeOperation = 'destination-out'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(50 + s * 15, 46, 7, 13, s * 0.5, 0, 7); g.fill(); } g.globalCompositeOperation = 'source-over'; },
  };
  const glyphCv = {};
  function glyph(n, col, size = 100) { const k = n + col + size; if (glyphCv[k]) return glyphCv[k]; const c = G.cv(size, size), g = c.getContext('2d'); g.scale(size / 100, size / 100); g.fillStyle = g.strokeStyle = col; g.lineCap = g.lineJoin = 'round'; g.lineWidth = 6; GL[n](g); return (glyphCv[k] = c); }
  // map icons: SG.icon({x,z,g,c,key}); key = only shown once SG.descobrir(key) was called
  let mctx = null;
  const drawIcon = (i) => { if (!mctx) return; const [g, X, Z] = mctx, x = X(i.x), y = Z(i.z), r = i.r || 9; g.fillStyle = '#101318'; g.beginPath(); g.arc(x, y, r + 1.6, 0, 7); g.fill(); g.fillStyle = i.c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.drawImage(glyph(i.g, '#101318', 64), x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6); };
  SG.icon = (i) => { SG.icons.push(i); if (!i.key || st.mapa[i.key]) drawIcon(i); };
  SG.descobrir = (key, nome) => { if (st.mapa[key]) return; st.mapa[key] = 1; SG.save(); for (const i of SG.icons) if (i.key === key) drawIcon(i); G.toast('LUGAR SECRETO: ' + nome, 3.2); SG.win(); };
  G.mapHooks = G.mapHooks || []; G.mapHooks.push((g, X, Z) => { mctx = [g, X, Z]; for (const i of SG.icons) if (!i.key || st.mapa[i.key]) drawIcon(i); });

  // ---------------------------------------------------------------- 3D markers: ring of light + floating sign
  // {x,z,y?,g,c,r,hide,on()} → m.d = distance of the player (car or on foot), m.in = inside the ring
  const MAXR = 14; let ring = null; const _M = new T.Matrix4(), _C = new T.Color(), _Q = new T.Quaternion();
  SG.marker = (o) => { const m = Object.assign({ r: 1.6, hide: 170, d: 1e9, c: '#ffd23f', h: 3.1, s: 1.5 }, o); SG.marks.push(m); return m; };
  function buildRing() {
    const g = new T.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = g.attributes.position.getY(i) > 0.5 ? 0 : 1; a[i * 3] = a[i * 3 + 1] = a[i * 3 + 2] = k; } g.setAttribute('color', new T.BufferAttribute(a, 3));
    ring = new T.InstancedMesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false, fog: false }), MAXR); ring.setColorAt(0, _C.set('#fff')); ring.count = 0; ring.frustumCulled = false; ring.userData.noCull = true; ring.instanceMatrix.setUsage(T.DynamicDrawUsage); G.scene.add(ring); G.noReflect.push(ring);
  }
  const MSP = {};
  function markSprite(m) { const k = m.g + m.c; const mt = MSP[k] || (MSP[k] = (() => { const c = G.cv(128, 128), g = c.getContext('2d'); g.fillStyle = 'rgba(16,19,24,.92)'; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill(); g.strokeStyle = m.c; g.lineWidth = 7; g.beginPath(); g.arc(64, 64, 56, 0, 7); g.stroke(); g.drawImage(glyph(m.g, m.c, 100), 22, 22, 84, 84); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, fog: false }); })()); const s = new T.Sprite(mt); s.scale.setScalar(m.s); G.scene.add(s); G.noReflect.push(s); return s; }
  function updMarks(t) {
    const o = obj(), py = o.y || 0; let n = 0;
    for (const m of SG.marks) {
      const dx = m.x - o.x, dz = m.z - o.z, d = Math.abs(dx) > 260 || Math.abs(dz) > 260 ? 1e9 : Math.hypot(dx, dz), on = d < 260 && (!m.on || m.on()); m.d = on ? d : 1e9;
      if (m.y == null && d < 260) m.y = G.ground(m.x, m.z); m.in = on && d < m.r && Math.abs(py - m.y) < 3; const vis = on && d < m.hide && n < MAXR;
      if (m.sp) m.sp.visible = vis; if (!vis) continue; if (!m.sp) m.sp = markSprite(m);
      m.sp.position.set(m.x, m.y + m.h + Math.sin(t * 2.2 + m.x) * 0.14, m.z); const k = 1 + 0.06 * Math.sin(t * 3 + m.z);
      _M.makeScale(m.r * k, 0.9 + 0.25 * Math.sin(t * 2.6), m.r * k).setPosition(m.x, m.y + 0.06, m.z); ring.setMatrixAt(n, _M); ring.setColorAt(n, _C.set(m.c).multiplyScalar(0.8)); n++;
    }
    ring.count = n; ring.visible = n > 0; if (n) { ring.instanceMatrix.needsUpdate = true; ring.instanceColor.needsUpdate = true; }
  }

  // ---------------------------------------------------------------- signs (own atlas: the one of districts.js is nearly full)
  const SIGN = [], COLS = 4, ROWS = 24, signOf = new Map();
  SG.sign = (d, text, s, x, y, z, ry, w, h, back = true) => {
    const id = text + '|' + (s.bg || '') + (s.sub || ''); let k = SIGN.findIndex((q) => q.id === id); if (k < 0) { SIGN.push({ id, text, ...s }); k = SIGN.length - 1; }
    const g = new T.PlaneGeometry(w, h), uv = g.attributes.uv, u0 = (k % COLS) / COLS, v0 = 1 - (((k / COLS) | 0) + 1) / ROWS; for (let a = 0; a < 4; a++) uv.setXY(a, u0 + (0.004 + uv.getX(a) * 0.992) / COLS, v0 + (0.01 + uv.getY(a) * 0.98) / ROWS);
    DS.xf(g, x, y, z, ry); let L = signOf.get(d); if (!L) signOf.set(d, (L = [])); L.push(g);
    if (back) DS.box(d.vc, w + 0.14, h + 0.14, 0.08, x - Math.sin(ry) * 0.06, y - h / 2 - 0.07, z - Math.cos(ry) * 0.06, ry, '#26262a');
  };
  const intOf = []; // interiors: unlit material with face shading baked in, same look by day and night
  function buildInt() { SG.mat.int = new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(SG.INT, SG.INT, SG.INT) }); for (const d of intOf) { for (const g of d.int) { const n = g.attributes.normal.array, c = g.attributes.color.array; for (let i = 0; i < n.length; i += 3) { const k = n[i + 1] > 0.5 ? 1 : n[i + 1] < -0.5 ? 0.6 : 0.72 + 0.15 * Math.abs(n[i]) + 0.05 * n[i + 2]; c[i] *= k; c[i + 1] *= k; c[i + 2] *= k; } } if (d.int.length) DS.mesh(d.g, d.int, SG.mat.int, { noReflect: true, receive: false }); } }
  function buildSigns() {
    const c = G.cv(1024, 1536), g = c.getContext('2d'), CW = 256, CH = 64; g.textAlign = 'center'; g.textBaseline = 'middle';
    SIGN.forEach((s, k) => { const x = (k % COLS) * CW, y = ((k / COLS) | 0) * CH; g.save(); g.beginPath(); g.rect(x, y, CW, CH); g.clip(); g.fillStyle = s.bg || '#111'; g.fillRect(x, y, CW, CH);
      if (s.haz) { g.fillStyle = '#f2c200'; g.fillRect(x, y, CW, CH); g.fillStyle = '#111'; for (let i = -2; i < 20; i++) { for (const yy of [0, CH - 9]) { g.beginPath(); g.moveTo(x + i * 18, y + yy + 9); g.lineTo(x + i * 18 + 9, y + yy); g.lineTo(x + i * 18 + 18, y + yy); g.lineTo(x + i * 18 + 9, y + yy + 9); g.fill(); } } g.fillStyle = s.bg; g.fillRect(x, y + 9, CW, CH - 18); }
      if (s.bd) { g.strokeStyle = s.bd; g.lineWidth = 4; g.strokeRect(x + 4, y + 4, CW - 8, CH - 8); }
      let fs = s.sub ? 33 : 42; const F = () => (g.font = `${fs}px Anton,"Arial Black",sans-serif`); F(); while (g.measureText(s.text).width > CW - 22 && fs > 10) { fs -= 2; F(); } const ty = y + (s.sub ? 25 : 34);
      g.fillStyle = s.fg || '#fff'; if (s.neon) { g.shadowColor = s.fg; g.shadowBlur = 14; g.fillText(s.text, x + 128, ty); } g.fillText(s.text, x + 128, ty); g.shadowBlur = 0;
      if (s.sub) { let f2 = 15; const F2 = () => (g.font = `700 ${f2}px "Barlow Condensed",Arial,sans-serif`); F2(); while (g.measureText(s.sub).width > CW - 24 && f2 > 8) { f2--; F2(); } g.fillText(s.sub, x + 128, y + 49); } g.restore(); });
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = Math.min(8, G.maxAniso || 1); SG.mat.sign = new T.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.55 });
    for (const [d, L] of signOf) DS.mesh(d.g, L, SG.mat.sign, { noReflect: true });
  }

  // ---------------------------------------------------------------- local-frame builder: u = right, v = forward (ry = where it faces), y absolute
  SG.kit = (d, x, z, ry = 0, y0 = 0) => {
    if (!d.int) { d.int = []; intOf.push(d); } const c = Math.cos(ry), s = Math.sin(ry), P = (u, v) => [x + u * c + v * s, z - u * s + v * c];
    const K = { d, x, z, ry, y0, P,
      box: (L, w, h, dd, u, y, v, col, ra = 0, rx = 0, rz = 0) => { const p = P(u, v); return DS.box(d[L], w, h, dd, p[0], y0 + y, p[1], ry + ra, col, rx, rz); },
      cyl: (L, rt, rb, h, seg, u, y, v, col, rx = 0, rz = 0, ra = 0) => { const p = P(u, v); return DS.cyl(d[L], rt, rb, h, seg, p[0], y0 + y, p[1], col, rx, rz, ry + ra); },
      beam: (L, u0, a, v0, u1, b, v1, t, col, round) => { const p = P(u0, v0), q = P(u1, v1); return DS.beam(d[L], p[0], y0 + a, p[1], q[0], y0 + b, q[1], t, col, round); },
      geo: (L, g, u, y, v, col, ra = 0, rx = 0, rz = 0) => { const p = P(u, v); g = col ? DS.colz(g, col) : g; d[L].push(DS.xf(g, p[0], y0 + y, p[1], ry + ra, rx, rz)); return g; },
      col: (u, v, w, dd, top, bot = -5, cam = true) => { const p = P(u, v); DS.col(p[0], p[1], w, dd, ry, y0 + top, y0 + bot, cam); },
      pad: (u, v, w, dd, top) => { const p = P(u, v); DS.pad(p[0], p[1], w, dd, ry, y0 + top); },
      bld: (u, y, v, w, dd, h, col, style, seed = 0.7, o = {}) => { const p = P(u, v); return DS.bld(d, p[0], y0 + y, p[1], w, dd, h, ry, col, style, seed, { noCol: true, ...o }); },
      sign: (text, sty, u, y, v, ra, w, h, back) => { const p = P(u, v); SG.sign(d, text, sty, p[0], y0 + y, p[1], ry + ra, w, h, back); },
      fence: (u0, v0, u1, v1, h) => { const a = P(u0, v0), b = P(u1, v1), L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 12)); for (let i = 0; i < n; i++) { const q = (k) => [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], A = q(i), B = q(i + 1), l = L / n, g = new T.PlaneGeometry(l, h), uv = g.attributes.uv; for (let e = 0; e < 4; e++) uv.setXY(e, uv.getX(e) * l / 1.6, uv.getY(e) * h / 1.6); const y = G.terrain((A[0] + B[0]) / 2, (A[1] + B[1]) / 2); DS.xf(g, (A[0] + B[0]) / 2, y + h / 2, (A[1] + B[1]) / 2, Math.atan2(-(B[1] - A[1]), B[0] - A[0])); d.fence.push(g); DS.cyl(d.metal, 0.06, 0.06, h + 0.5, 5, A[0], y, A[1], '#8d9296'); G.addCol(Math.min(A[0], B[0]) - 0.1, Math.max(A[0], B[0]) + 0.1, Math.min(A[1], B[1]) - 0.1, Math.max(A[1], B[1]) + 0.1, y + h, false, -6); } },
      // four walls (outside = building material `st`, inside = lining) with door holes {s:'f'|'b'|'l'|'r', c, w, h}
      room: (u0, v0, u1, v1, h, out, inn, doors = [], o = {}) => { const t = 0.3, Y = o.y || 0;
        for (const sd of ['f', 'b', 'l', 'r']) { const al = sd === 'f' || sd === 'b', a = al ? u0 : v0, b = al ? u1 : v1, fix = sd === 'f' ? v1 : sd === 'b' ? v0 : sd === 'l' ? u0 : u1, inw = sd === 'f' || sd === 'r' ? -1 : 1;
          const seg = (p, q, y, hh, bottom) => { if (q - p < 0.05 || hh < 0.05) return; const m = (p + q) / 2, w = q - p, U = al ? m : fix, Vv = al ? fix : m; K.bld(U, y, Vv, al ? w : t, al ? t : w, hh, out, o.st == null ? 6 : o.st, o.seed || 0.7); K.box('int', al ? w : 0.05, hh, al ? 0.05 : w, U + (al ? 0 : inw * (t / 2 + 0.03)), y, Vv + (al ? inw * (t / 2 + 0.03) : 0), inn); K.col(U, Vv, al ? w : t, al ? t : w, y + hh, bottom, o.cam !== false); };
          let p = a; for (const q of doors.filter((e) => e.s === sd).sort((e, f) => e.c - f.c)) { seg(p, q.c - q.w / 2, Y, h, Y - 5); seg(q.c - q.w / 2, q.c + q.w / 2, Y + q.h, h - q.h, Y + q.h); if (q.sill) seg(q.c - q.w / 2, q.c + q.w / 2, Y, q.sill, Y - 5); p = q.c + q.w / 2; } seg(p, b, Y, h, Y - 5); } },
      roof: (u0, v0, u1, v1, y, col, th = 0.35, over = 0.3, o = {}) => { const w = u1 - u0 + over * 2, dd = v1 - v0 + over * 2, u = (u0 + u1) / 2, v = (v0 + v1) / 2; K.box('vc', w, th, dd, u, y, v, col); K.box('int', w - 0.8, 0.04, dd - 0.8, u, y - 0.05, v, o.teto || '#d9d6cc'); K.col(u, v, w, dd, y + th, y); },
    }; return K;
  };
  // additive light shapes: vertex colour fades to black
  SG.fade = (g, fn, col) => { g = DS.colz(g, '#fff'); const p = g.attributes.position, a = g.attributes.color, c = new T.Color(col); for (let i = 0; i < p.count; i++) { const k = fn(p.getX(i), p.getY(i), p.getZ(i)); a.setXYZ(i, c.r * k, c.g * k, c.b * k); } return g; };
  SG.cone = (r0, r1, h, col, k = 0.5) => SG.fade(new T.CylinderGeometry(r0, r1, h, 18, 1, true).translate(0, -h / 2, 0), (x, y) => (y > -h / 2 ? k : 0), col);
  SG.disc = (r, col, k = 1) => SG.fade(new T.CircleGeometry(r, 24).rotateX(-Math.PI / 2), (x, y, z) => (x * x + z * z < 0.01 ? k : 0), col);
  SG.mesh = (parent, geos, mat, o = {}) => { const m = new T.Mesh(geos.length > 1 ? G.merge(geos) : geos[0], mat); m.castShadow = !!o.shadow; m.receiveShadow = !!o.recv; parent.add(m); return m; };
  function mats() {
    SG.mat.luz = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false, fog: false });
    SG.mat.vidro = new T.MeshStandardMaterial({ color: 0xbfffd8, transparent: true, opacity: 0.26, roughness: 0.05, metalness: 0.1, emissive: 0x1d8a4a, emissiveIntensity: 0.25, depthWrite: false });
    SG.mat.ouro = new T.MeshStandardMaterial({ color: 0xffc227, roughness: 0.22, metalness: 0.9, emissive: 0x7a4a00, emissiveIntensity: 0.55 });
    SG.mat.vc = DS.mat.vc || new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }); SG.mat.metal = DS.mat.metal || new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.65 }); SG.mat.neon = DS.mat.neon || new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    SG.mat.brilho = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }); // lit all day (screens, flames, lamps)
  }
  // a little grey: 1 m tall, facing +z
  SG.alien = (skin, eye = '#0a0a10') => { const s = (rx, ry, rz, x, y, z, c, seg = 12) => DS.colz(new T.SphereGeometry(1, seg, 9).scale(rx, ry, rz).translate(x, y, z), c), L = [s(0.17, 0.2, 0.17, 0, 0.8, 0.01, skin), s(0.1, 0.16, 0.08, 0, 0.45, 0, skin)]; L.push(s(0.1, 0.1, 0.1, 0, 0.66, 0.05, skin, 8)); for (const e of [-1, 1]) { L.push(DS.colz(new T.SphereGeometry(1, 9, 7).scale(0.05, 0.075, 0.03).rotateZ(e * -0.55).translate(e * 0.075, 0.79, 0.15), eye)); L.push(DS.colz(new T.CylinderGeometry(0.024, 0.02, 0.36, 6).rotateZ(e * 0.35).translate(e * 0.15, 0.4, 0), skin)); L.push(DS.colz(new T.CylinderGeometry(0.034, 0.026, 0.32, 6).translate(e * 0.05, 0.16, 0), skin)); L.push(s(0.045, 0.025, 0.075, e * 0.05, 0.02, 0.02, skin, 7)); } L.push(DS.colz(new T.CylinderGeometry(0.035, 0.05, 0.1, 7).translate(0, 0.61, 0), skin)); return G.merge(L); };
  // flying saucer r = 1 → [metal, lights, dome]
  SG.saucer = (r) => { const pt = [[0.02, -0.2], [0.34, -0.19], [0.62, -0.1], [0.97, 0.0], [1, 0.03], [0.97, 0.06], [0.62, 0.14], [0.36, 0.2], [0.34, 0.23]].map(([a, b]) => new T.Vector2(a * r, b * r)), g = DS.colz(new T.LatheGeometry(pt, 40), '#aeb6bd'), p = g.attributes.position, a = g.attributes.color; for (let i = 0; i < p.count; i += 3) { const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3, q = Math.floor((Math.atan2(z, x) + Math.PI) / 6.2832 * 20) % 2 ? 0.86 : 1.05; for (let k = 0; k < 3; k++) a.setXYZ(i + k, a.getX(i + k) * q, a.getY(i + k) * q, a.getZ(i + k) * q); }
    const li = []; for (let k = 0; k < 16; k++) { const an = k / 16 * 6.2832; li.push(DS.colz(new T.SphereGeometry(0.035 * r, 7, 5).translate(Math.cos(an) * 0.8 * r, 0.095 * r, Math.sin(an) * 0.8 * r), k % 2 ? '#7dff9a' : '#39e0ff')); } li.push(DS.colz(new T.TorusGeometry(0.36 * r, 0.018 * r, 6, 30).rotateX(Math.PI / 2).translate(0, -0.185 * r, 0), '#7dff9a'));
    return [g, G.merge(li), DS.colz(new T.SphereGeometry(0.33 * r, 20, 10, 0, 6.2832, 0, 1.45).scale(1, 0.9, 1).translate(0, 0.2 * r, 0), '#16343c')]; };

  // ---------------------------------------------------------------- smoke / dust (one Points object)
  const SMN = 320; let sm = null;
  function buildSmoke() {
    const g = new T.BufferGeometry(); for (const [n, k] of [['position', 3], ['aC', 4], ['aS', 1]]) g.setAttribute(n, new T.BufferAttribute(new Float32Array(SMN * k), k).setUsage(T.DynamicDrawUsage));
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH: { value: 400 } }, vertexShader: 'attribute vec4 aC;attribute float aS;uniform float uH;varying vec4 vC;void main(){vC=aC;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=aS>0.?min(700.,aS*uH*projectionMatrix[1][1]/max(.1,-p.z)):0.;}',
      fragmentShader: 'varying vec4 vC;void main(){vec2 q=gl_PointCoord-.5;float d=length(q)*2.;float a=smoothstep(1.,.15,d)*vC.a;if(a<.01)discard;gl_FragColor=vec4(vC.rgb*(.82+.36*(-q.y+.2)),a);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}' });
    const p = new T.Points(g, m); p.frustumCulled = false; p.visible = false; G.scene.add(p); G.noReflect.push(p); sm = { p, g, L: [], i: 0 }; for (let i = 0; i < SMN; i++) sm.L.push({ t: 0 });
  }
  SG.puff = (x, y, z, o = {}) => { const s = sm.L[sm.i = (sm.i + 1) % SMN]; s.x = x; s.y = y; s.z = z; s.vx = o.vx || 0; s.vy = o.vy == null ? 1 : o.vy; s.vz = o.vz || 0; s.s0 = o.s0 || 0.5; s.s1 = o.s1 || 3; s.T = s.t = o.t || 2; s.a = o.a || 0.5; s.c = _C.set(o.c || '#cfcac2').toArray(s.c || []); s.fl = !!o.fl; s.dr = o.dr || 0.6; };
  function updSmoke(dt) {
    let any = false; const A = sm.g.attributes, P = A.position.array, C = A.aC.array, S = A.aS.array, lum = 1 - 0.8 * (G.U.night.value || 0);
    for (let i = 0; i < SMN; i++) { const s = sm.L[i]; if (s.t <= 0) { S[i] = 0; continue; } any = true; s.t -= dt; const k = 1 - s.t / s.T, d = Math.exp(-s.dr * dt); s.vx *= d; s.vz *= d; s.vy *= d; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; P[i * 3] = s.x; P[i * 3 + 1] = s.y; P[i * 3 + 2] = s.z; S[i] = s.t > 0 ? s.s0 + (s.s1 - s.s0) * Math.sqrt(Math.max(0, k)) : 0; const l = s.fl ? 2.2 : lum; C[i * 4] = s.c[0] * l; C[i * 4 + 1] = s.c[1] * l; C[i * 4 + 2] = s.c[2] * l; C[i * 4 + 3] = s.a * Math.min(1, k * 12) * (1 - k); }
    sm.p.visible = any; if (any) { sm.p.material.uniforms.uH.value = G.renderer.domElement.height * 0.5; A.position.needsUpdate = A.aC.needsUpdate = A.aS.needsUpdate = true; }
  }

  // ---------------------------------------------------------------- actors: skinned people borrowed by one site at a time
  const pool = [], LIM = { man: 13, woman: 11 }, _a = V(), _b = V(), _c = V(), _d = V(), fr = new T.Frustum(), pmx = new T.Matrix4(), sph = new T.Sphere(V(), 1.4), _q1 = new T.Quaternion(), _q2 = new T.Quaternion(), _q3 = new T.Quaternion(), IQ = new T.Quaternion();
  let made = -1;
  function getActor(r) {
    let a = pool.find((p) => !p.role && p.kind === r.k);
    if (!a) { if (made === SG.frame || !G.People || pool.filter((p) => p.kind === r.k).length >= LIM[r.k]) return null; made = SG.frame; const c = G.People.makeChar(r.k, pool.length, {}); a = { kind: r.k, c, guns: {}, x: 0, y: 0, z: 0, h: 0, sp: 0, sc: 1, role: null, kindTag: 1 }; a.bm = G.People.boneMap(c.model); a.damage = (dmg, dir, src, head) => hurt(a, dmg, dir, src, head); a.hit = (vx, vz) => { if (!a.fall && a.role) G.People.startFall(a, vx, vz); }; pool.push(a); }
    a.role = r; r.a = a; Object.assign(a, { x: r.x, z: r.z, h: r.h || 0, sp: 0, hp: r.hp || 100, dead: false, fall: null, act: 'idle', cd: 0.5 + rnd(), burst: 0, flinch: 0, seenT: 0, mode: 'seg', t: rnd() * 9, fy: r.y });
    a.y = r.y == null ? G.ground(r.x, r.z) : r.y; G.People.dress(a.c, G.Bodies.pick(r.set || r.k, r.v || 0)); a.c.w = { idle: 1 }; a.c.root.rotation.x = 0; a.c.acc = 0; a.c.root.scale.setScalar(1); a.kindT = 'seg'; a.e = { get x() { return a.x; }, get y() { return a.y; }, get z() { return a.z; }, get dead() { return a.dead || !!a.fall; }, kind: 'seg', damage: a.damage, threat: 0, a };
    if (G.Combat && !r.intangivel) G.Combat.extraTargets.push(a.e); return a;
  }
  function freeActor(a) { const E = G.Combat && G.Combat.extraTargets, i = E ? E.indexOf(a.e) : -1; if (i >= 0) E.splice(i, 1); if (a.role) a.role.a = null; a.role = null; a.c.root.visible = false; a.c.root.rotation.x = 0; for (const k in a.guns) a.guns[k].visible = false; a.fall = null; }
  function hurt(a, dmg, dir, src, head) {
    if (a.dead || !a.role) return; if (head) dmg *= 2.2; a.hp -= dmg; a.flinch = 0.25; const C = G.Combat; C.puff(_a.set(a.x, a.y + 1.2, a.z), '#7f4a4a', 0.24, 0.3, 0.1); C.sound('punch', a.x, a.y + 1, a.z, 0.6);
    if (a.role.onHurt) a.role.onHurt(a, src);
    if (a.hp <= 0) { a.dead = true; a.role.morto = true; G.People.startFall(a, dir.x * 3, dir.z * 3); a.fall.lie = 1e9; a.fall.vy = 1; for (const k in a.guns) a.guns[k].visible = false; if (a.role.gun) C.dropGun(a.role.gun, a.x + dir.x * 0.8, a.z + dir.z * 0.8); if (src === 'player' && !a.role.gun && G.crime) G.crime(0.5, 'kill'); }
    else if (dmg >= 45 && !a.fall) { G.People.startFall(a, dir.x * 2.5, dir.z * 2.5); a.fall.lie = 1.2; }
  }
  // roles: [{k:'man'|'woman', set, v, x, z, h, y?, gun?, brain(a, dt)}]
  SG.roles = (L, dt) => {
    for (const r of L) { if (r.off && r.off()) { if (r.a) freeActor(r.a); continue; } if (!r.a) { if (r.morto) continue; if (!getActor(r)) continue; } const a = r.a; a.t += dt;
      const v = G.Player.vehicle; if (v && !v.fake && !a.dead && !a.fall && Math.abs(v.vf || 0) > 5 && Math.abs(a.y - v.y) < 2) { const c = Math.cos(v.h), s = Math.sin(v.h), dx = a.x - v.x, dz = a.z - v.z, lx = dx * c - dz * s, lz = dx * s + dz * c; if (Math.abs(lx) < 1.25 && Math.abs(lz) < 2.7) { hurt(a, Math.abs(v.vf) * 4, _d.set(Math.sin(v.h), 0, Math.cos(v.h)), 'car'); if (!a.fall) G.People.startFall(a, v.vx, v.vz); } }
      if (a.fall) { G.People.updateFall(a, a.c, dt); a.c.root.visible = true; a.c.root.position.set(a.x, a.y, a.z); a.c.root.rotation.y = a.h; a.c.mix.update(dt); for (const k in a.guns) a.guns[k].visible = false; continue; }
      if (r.brain) r.brain(a, dt); if (a.role) step(a, dt); }
  };
  SG.dispensar = (L) => { for (const r of L) { if (r.a) freeActor(r.a); } };
  function step(a, dt) {
    const c = a.c; if (a.fy == null) a.y = G.ground(a.x, a.z); sph.center.set(a.x, a.y + 0.9, a.z); const vis = fr.intersectsSphere(sph); c.root.visible = vis; if (!vis && !a.aim) { for (const k in a.guns) a.guns[k].visible = false; return; }
    c.root.visible = true; if (a.sp > 0.05) G.People.locomote(c, a.sp, dt, false); else G.People.playPose(c, a.act || 'idle', dt, a.ts || 1); c.root.rotation.x = 0; c.root.rotation.y = a.h + (a.aim ? -0.4 : 0); c.root.position.set(a.x, a.y + (a.lift || 0), a.z); c.mix.update(dt); c.root.updateMatrixWorld(true);
    if (a.after) a.after(a, dt);
  }
  // rotate bone b so that it points (towards its child c) along dir
  const bone = (SG.bone = (b, c, dir, w = 1) => { if (!b || !c) return; b.getWorldPosition(_a); c.getWorldPosition(_b); _b.sub(_a).normalize(); _q1.setFromUnitVectors(_b, _c.copy(dir).normalize()); if (w < 1) _q1.slerp(IQ, 1 - w); b.getWorldQuaternion(_q3).premultiply(_q1); b.parent.getWorldQuaternion(_q2); b.quaternion.copy(_q2.invert().multiply(_q3)); b.updateMatrixWorld(true); });
  const yaw = (b, an, ax = 1) => { if (!b) return; _q1.setFromAxisAngle(ax === 1 ? _c.set(0, 1, 0) : ax, an); b.getWorldQuaternion(_q3).premultiply(_q1); b.parent.getWorldQuaternion(_q2); b.quaternion.copy(_q2.invert().multiply(_q3)); b.updateMatrixWorld(true); };
  const _dir = V(); const dirL = (SG.dirL = (h, l, u, f) => _dir.set(Math.cos(h) * l + Math.sin(h) * f, u, -Math.sin(h) * l + Math.cos(h) * f)); // body space: left, up, forward
  // procedural dance on top of the idle pose (style 0..3), b = beat phase in beats
  SG.dance = (root, bm, h, b, style, amp = 1) => {
    const s = Math.sin(b * Math.PI), s2 = Math.sin(b * Math.PI * 2), c2 = Math.abs(s2), H = bm.Hips; if (!H) return;
    yaw(bm.Hips, s * 0.22 * amp); yaw(bm.Spine1, -s * 0.3 * amp); yaw(bm.Hips, s * 0.1 * amp, _d.set(Math.sin(h), 0, Math.cos(h))); yaw(bm.Neck, s2 * 0.1);
    for (const e of [1, -1]) { const L = e > 0 ? 'Left' : 'Right', k = e * s, up = style === 0 ? 0.9 + 0.3 * k : style === 1 ? 0.1 + 0.9 * Math.max(0, k) : style === 2 ? -0.35 + 0.25 * s2 * e : e > 0 ? 1 + 0.2 * s2 : -0.4;
      bone(bm[L + 'Arm'], bm[L + 'ForeArm'], dirL(h, e * (0.75 - 0.2 * up), up * 0.7 - 0.1, 0.35)); bone(bm[L + 'ForeArm'], bm[L + 'Hand'], dirL(h, e * (0.05 + 0.25 * s), style === 2 ? 0.35 + 0.3 * k : 0.7 + 0.35 * s2 * e, 0.55));
      const lift = Math.max(0, k) * 0.42 * amp; bone(bm[L + 'UpLeg'], bm[L + 'Leg'], dirL(h, e * 0.13, -1, 0.16 + lift)); bone(bm[L + 'Leg'], bm[L + 'Foot'], dirL(h, e * 0.03, -1, -0.12 - lift * 1.1)); bone(bm[L + 'Foot'], bm[L + 'ToeBase'], dirL(h, e * 0.15, -0.35, 1)); }
    root.position.y -= 0.03 + 0.035 * c2; root.updateMatrixWorld(true);
  };
  // armed guard: ctl = {hostil, alcance}; r.x/r.z = post
  const los = (ax, ay, az, bx, by, bz) => G.rayCols(ax, ay, az, bx, by, bz) > 0.97, _m = V(), _aim = V(), _dr = V();
  SG.guarda = (a, dt, ctl) => {
    const r = a.role, P = G.Player, o = obj(), dx = o.x - a.x, dz = o.z - a.z, d = Math.hypot(dx, dz), C = G.Combat, id = r.gun; let g = a.guns[id]; if (!g) g = a.guns[id] = C.makeGun(id); a.flinch = Math.max(0, a.flinch - dt); a.e.threat = ctl.hostil ? 3 : 0; a.aim = false; a.sp = 0;
    if (ctl.hostil && !(G.Health && G.Health.dead)) {
      a.t2 = (a.t2 || 0) - dt; if (a.t2 <= 0) { a.t2 = 0.25; a.ve = d < 75 && los(a.x, a.y + 1.5, a.z, o.x, (o.y || 0) + 1.2, o.z); } a.h += G.angD(a.h, Math.atan2(dx, dz)) * Math.min(1, dt * 8);
      if (a.ve) { a.aim = true; a.cd -= dt; } else if (d > 6 && Math.hypot(a.x - r.x, a.z - r.z) < (ctl.alcance || 26)) { const s = 3.4; a.sp = s; const q = { x: a.x + Math.sin(a.h) * s * dt, z: a.z + Math.cos(a.h) * s * dt }; G.pushOut(q, 0.35, a.y + 0.2); a.x = q.x; a.z = q.z; }
    } else { a.ve = false; const px = r.x - a.x, pz = r.z - a.z, pd = Math.hypot(px, pz); if (pd > 0.6) { a.h += G.angD(a.h, Math.atan2(px, pz)) * Math.min(1, dt * 6); a.sp = 1.4; a.x += Math.sin(a.h) * 1.4 * dt; a.z += Math.cos(a.h) * 1.4 * dt; } else a.h += G.angD(a.h, ctl.olha && d < 60 ? Math.atan2(dx, dz) : r.h || 0) * Math.min(1, dt * 3); }
    a.after = () => { g.visible = true; const rifle = C.W[id].hold === 'rifle'; if (a.aim) _dr.set(o.x - a.x, (o.y || 0) + (P.vehicle ? 1 : 1.25) - (a.y + 1.45), o.z - a.z).normalize(); else _dr.set(Math.sin(a.h), 0, Math.cos(a.h)); if (a.flinch > 0) _dr.y += a.flinch; C.pose(a.c, { mode: a.aim ? 'aim' : 'low', dir: _dr, gun: g, hold: rifle ? 'rifle' : 'pistol' });
      if (a.aim && a.cd <= 0) { if (a.burst <= 0) { a.burst = rifle ? 3 + ((rnd() * 3) | 0) : 2; a.cd = 0.12; } else { g.updateMatrixWorld(true); g.localToWorld(_m.set(0, 0.04, C.W[id].muzzle)); _aim.set(o.x, (o.y || 0) + (P.vehicle ? 1 : 1.2), o.z); C.npcFire(a.e, _m.clone(), id, _aim.clone(), 0.38 + d * 0.028 + Math.hypot(o.vx || 0, o.vz || 0) * 0.06, { dmgMul: 0.42 }); a.burst--; a.cd = a.burst > 0 ? (rifle ? 0.12 : 0.28) : 1 + rnd() * 1.2; } } };
  };

  // ---------------------------------------------------------------- game day counter
  let lastH = null; SG.dia = () => st.dia;
  function updDay() { const h = G.hour; if (lastH != null && h < lastH - 1) { st.dia++; SG.save(); } lastH = h; }

  // ==================================================================== MOVEMENT POWERS: moon gravity + jetpack
  const JT = { fuel: 1, thr: 0, mesh: null, air: 0, was: true }; SG.leve = 0; let roofOn = false; const jl = SG.loop('bandpass', 700, 0.6);
  G.heightFns.push((x, z) => { if (!roofOn) return -Infinity; const P = G.Player; if (Math.abs(x - P.x) > 2 || Math.abs(z - P.z) > 2) return -Infinity; let h = -Infinity; for (const c of G.colsNear(x, z)) if (c.h < 300 && c.h > h && c.h <= P.y + 0.7 && x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1 && c.x1 - c.x0 > 1.6 && c.z1 - c.z0 > 1.6) h = c.h; return h > 1 ? h : -Infinity; });
  function jetMesh(ouro) { const L = [], b = (w, h, d, x, y, z, c) => L.push(DS.colz(new T.BoxGeometry(w, h, d).translate(x, y, z), c)), c1 = ouro ? '#ffc227' : '#d9dee2'; b(0.2, 0.34, 0.12, 0, 0, 0, '#2a2f36'); for (const e of [-1, 1]) { L.push(DS.colz(new T.CylinderGeometry(0.085, 0.085, 0.42, 12).translate(e * 0.13, 0, -0.05), c1)); L.push(DS.colz(new T.SphereGeometry(0.085, 12, 6).translate(e * 0.13, 0.21, -0.05), ouro ? '#fff0b0' : '#ff7a1a')); L.push(DS.colz(new T.CylinderGeometry(0.045, 0.085, 0.12, 10).translate(e * 0.13, -0.27, -0.05), '#33383d')); b(0.035, 0.36, 0.03, e * 0.1, 0.02, 0.09, '#1a1d22'); } b(0.08, 0.05, 0.02, 0, 0.09, -0.065, '#7dff9a'); return SG.mesh(G.scene, [G.merge(L)], SG.mat.metal, { shadow: true }); }
  SG.jetMesh = jetMesh;
  jb.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); st.jetOn = st.jetOn ? 0 : 1; SG.save(); G.toast(st.jetOn ? 'Mochila X-31 ligada: segure PULAR no ar' : 'Mochila X-31 desligada', 1.6); });
  function jetBody() { const P = G.Player, inf = st.jet === 2, jet = st.jet && st.jetOn; if (!P || !P.c) return; if (jet && !JT.mesh) JT.mesh = jetMesh(inf); if (JT.mesh) { const v = !!jet && !P.vehicle && P.c && P.c.root.visible; JT.mesh.visible = v; if (v) { const r = P.c.root; JT.bm = JT.bmOf === P.c ? JT.bm : (JT.bmOf = P.c, G.People.boneMap(P.c.model)); const b = JT.bm.Spine2 || JT.bm.Spine1; if (b) { r.updateMatrixWorld(true); b.getWorldPosition(_a); } else _a.set(P.x, P.y + 1.25, P.z); JT.mesh.position.set(_a.x - Math.sin(P.h) * 0.2, _a.y + 0.02, _a.z - Math.cos(P.h) * 0.2); JT.mesh.rotation.set(P.swim ? 1.3 : 0, P.h, 0, 'YXZ'); } } }
  SG.power = () => ({ leve: SG.leve, jet: st.jet, fuel: JT.fuel, roofOn });
  function updPowers(dt) {
    const P = G.Player, foot = !P.vehicle && !P.swim && !P.fall && !SG.busy, inp = G.inp, jet = st.jet && st.jetOn, inf = st.jet === 2;
    const show = st.jet && !P.vehicle && !G.travelling; if (JT.show !== show) { JT.show = show; jb.style.display = show ? 'block' : 'none'; }
    if (show) { const tx = st.jetOn ? 'MOCHILA X-31' : 'X-31 OFF', w = Math.round(JT.fuel * 100); if (JT.tx !== tx) { JT.tx = tx; jb.firstChild.textContent = tx; jb.classList.toggle('off', !st.jetOn); } if (JT.w !== w) { JT.w = w; jb.lastChild.style.width = w + '%'; } }
    if (SG.leve > 0) { SG.leve -= dt; SG.panel({ t: 'GRAVIDADE LUNAR', v: Math.ceil(SG.leve) + ' s', s: 'Pule bem alto!', k: SG.leve / 60, c: '#7dff9a' }); if (SG.leve <= 0) G.toast('A gravidade voltou ao normal', 1.8); }
    
    if (!foot) { roofOn = roofOn && !P.vehicle && !P.swim; JT.air = 0; JT.was = false; jl.set(0); JT.thr = 0; return; }
    roofOn = !!(jet || SG.leve > 0) || (roofOn && P.y > G.terrain(P.x, P.z) + 1.2);
    const low = SG.leve > 0; if (low && JT.was && !P.ground && P.vy > 3) { P.vy = 14.5; SG.tone(220, 0, 0.5, 0.18, 'sine', 880); } JT.was = P.ground;
    if (P.ground) { JT.air = 0; JT.fuel = Math.min(1, JT.fuel + dt / 3.5); } else JT.air += dt;
    let th = false; if (jet && !P.ground && JT.air > 0.22 && inp.jump && JT.fuel > 0) { th = true; if (!inf) JT.fuel = Math.max(0, JT.fuel - dt / 9); P.vy = Math.min(P.vy + 38 * dt, P.y > G.smoothGround(P.x, P.z) + 110 ? 0 : 8.5); }
    if (!P.ground && low) P.vy += 10.5 * dt;
    if (!P.ground && (jet || low)) { const y = G.cam.yaw, fx = Math.sin(y), fz = Math.cos(y), mx = inp.mx, my = inp.my, sp = th || JT.thr > 0.1 ? 14 : 7.5, tx = (fx * my - fz * mx) * sp, tz = (fz * my + fx * mx) * sp, k = Math.min(1, dt * (th ? 1.8 : 0.9)); if (Math.hypot(mx, my) > 0.1 || th) { P.vx += (tx - P.vx) * k; P.vz += (tz - P.vz) * k; } }
    JT.thr += ((th ? 1 : 0) - JT.thr) * Math.min(1, dt * 8); jl.set(JT.thr * 0.35, 600 + JT.thr * 500);
    if (th) for (const e of [-1, 1]) { const x = P.x - Math.sin(P.h) * 0.25 + Math.cos(P.h) * e * 0.13, z = P.z - Math.cos(P.h) * 0.25 - Math.sin(P.h) * e * 0.13; SG.puff(x, P.y + 0.95, z, { vy: -7, vx: P.vx, vz: P.vz, s0: 0.22, s1: 0.1, t: 0.16, a: 0.95, c: '#ff9a3a', fl: 1 }); if (rnd() < 0.5) SG.puff(x, P.y + 0.5, z, { vy: -3, vx: P.vx * 0.4, vz: P.vz * 0.4, s0: 0.2, s1: 1, t: 0.8, a: 0.3, c: '#d8d8d8' }); }
  }

  // ==================================================================== ZONA 31
  const Z = { x: 1310, z: 2330, hostil: false, aviso: 0, calma: 0, alarmeT: 0, craft: null, roles: [], K: null };
  DS.builders.push({ name: 'zona31', label: 'Escondendo provas…', fn() {
    const d = DS.district('zona31', { x0: Z.x - 60, x1: Z.x + 60, z0: Z.z - 60, z1: Z.z + 60, hide: 850 }), K = (Z.K = SG.kit(d, Z.x, Z.z, 0, -0.08)); DS.occMark(Z.x, Z.z, 116, 112);
    DS.drape(d.plain, Z.x, Z.z, 100, 96, 0, 0.15, 7);
    // double fence, razor wire, gates towards the road
    const f = (a, b, g0, g1, h) => { K.fence(-a, -b, g0, -b, h); K.fence(g1, -b, a, -b, h); K.fence(a, -b, a, b, h); K.fence(a, b, -a, b, h); K.fence(-a, b, -a, -b, h); }; f(50, 48, -29, -17, 3); f(42, 40, -25, -13, 3.6);
    for (const [a, b, h] of [[50, 48, 3.1], [42, 40, 3.7]]) for (const [u0, v0, u1, v1] of [[a, -b, a, b], [a, b, -a, b], [-a, b, -a, -b], [-a, -b, -29, -b], [-13, -b, a, -b]]) for (const e of [-0.12, 0.12]) K.beam('metal', u0 + e, h, v0 + e, u1 + e, h + 0.12, v1 + e, 0.05, '#c9ced2');
    const AV = { haz: 1, bg: '#c8102e', fg: '#ffffff', sub: 'USO DE FORÇA LETAL AUTORIZADO' }; for (const [u, v, r] of [[-36, -48.2, Math.PI], [2, -48.2, Math.PI], [30, -48.2, Math.PI], [50.2, -20, Math.PI / 2], [50.2, 20, Math.PI / 2], [-50.2, -20, -Math.PI / 2], [-50.2, 20, -Math.PI / 2], [-20, 48.2, 0], [20, 48.2, 0]]) K.sign('ÁREA RESTRITA', AV, u, 1.9, v, r, 4.4, 1.1);
    K.sign('ZONA 31', { bg: '#1c2418', fg: '#e8e2b0', bd: '#e8e2b0', sub: 'ESTAÇÃO METEOROLÓGICA (SÓ ISSO MESMO)' }, -36, 4.6, -52, Math.PI, 7.2, 1.8); for (const u of [-39.2, -32.8]) K.cyl('metal', 0.09, 0.09, 4.6, 6, u, 0, -52, '#777');
    // gate booth with raised barrier
    K.box('vc', 3, 1.1, 3, -32, 0, -44, '#5b6248'); K.box('glass', 2.9, 1.1, 2.9, -32, 1.1, -44, '#1d2a33'); K.box('vc', 3.5, 0.25, 3.5, -32, 2.2, -44, '#4a5038'); K.col(-32, -44, 3, 3, 2.6); K.box('vc', 0.4, 1.1, 0.4, -29, 0, -46.5, '#e8e8e8'); for (let i = 0; i < 6; i++) K.beam('vc', -29 + i * 0.5, 1 + i * 0.9, -46.5, -28.5 + i * 0.5, 1.9 + i * 0.9, -46.5, 0.14, i % 2 ? '#c8102e' : '#f4f4f4');
    // hangar
    const H0 = [-10, 2, 28, 33], hh = 10; K.room(H0[0], H0[1], H0[2], H0[3], hh, '#8d968c', '#aab2ae', [{ s: 'b', c: 9, w: 15, h: 7.6 }], { st: 4, seed: 0.31 }); K.roof(H0[0], H0[1], H0[2], H0[3], hh, '#6d756c', 0.4, 0.6, { teto: '#5d6668' });
    { const p = K.P(9, 17.5); d.roofs.push({ x: p[0], y: hh + 0.3, z: p[1], w: 39.4, h: 3.4, d: 32.4, ry: 0, col: '#7d867c' }); DS.drape(d.int, p[0], p[1], 37.6, 30.6, 0, 0.22, 5, '#7f8a8c'); }
    for (const e of [-1, 1]) K.box('metal', 7.4, 7.6, 0.25, 9 + e * 11.4, 0, 1.6, '#59625a'); K.sign('HANGAR 18', { bg: '#59625a', fg: '#f2f2e8', sub: 'NÃO TEM NADA AQUI DENTRO' }, 9, 9.1, 1.72, Math.PI, 6.4, 1.6);
    for (let v = 7; v < 32; v += 6) { for (const u of [-9.6, 27.6]) K.box('metal', 0.35, 10, 0.35, u, 0, v, '#59625a'); K.box('metal', 37, 0.35, 0.3, 9, 9.4, v, '#59625a'); K.box('neon', 6, 0.08, 0.35, 0, 9.3, v, '#dff6ff'); K.box('neon', 6, 0.08, 0.35, 18, 9.3, v, '#dff6ff'); }
    // containment ring under the floating craft
    K.cyl('metal', 6.4, 6.8, 0.35, 32, 9, 0.05, 17, '#4b535b'); K.cyl('neon', 5.2, 5.2, 0.4, 32, 9, 0.05, 17, '#2aff8a'); K.cyl('metal', 4.7, 4.7, 0.45, 32, 9, 0.05, 17, '#23282e'); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.78, u = 9 + Math.cos(a) * 7.6, v = 17 + Math.sin(a) * 7.6; K.box('metal', 0.9, 4.6, 0.9, u, 0, v, '#6b747c', a); K.box('neon', 0.95, 0.25, 0.95, u, 3.9, v, '#39e0ff', a); K.col(u, v, 0.9, 0.9, 4.6); }
    // lab: tanks on the right, consoles on the left
    Z.tank = [8, 13, 18, 23].map((v) => K.P(24.6, v)); for (const v of [8, 13, 18, 23]) { K.cyl('metal', 1.15, 1.3, 0.55, 20, 24.6, 0.1, v, '#59626b'); K.cyl('metal', 1.15, 1.05, 0.5, 20, 24.6, 3.5, v, '#59626b'); K.cyl('neon', 1.0, 1.0, 0.08, 20, 24.6, 0.64, v, '#2aff8a'); K.col(24.6, v, 2.1, 2.1, 4); K.box('vc', 0.7, 1, 0.5, 22.8, 0, v + 1.6, '#e4e8ea'); K.box('neon', 0.5, 0.35, 0.05, 22.8, 1.05, v + 1.4, '#2aff8a', 0, -0.3); }
    for (const v of [7, 11.5, 16, 20.5]) { K.box('int', 1.2, 0.95, 3.4, -8.6, 0.05, v, '#d9dee0'); K.box('metal', 0.12, 1.1, 3.1, -9.1, 1.1, v, '#2a2f36'); K.box('neon', 0.06, 0.8, 1.3, -9, 1.25, v - 0.75, '#39e0ff'); K.box('neon', 0.06, 0.8, 1.3, -9, 1.25, v + 0.75, v > 15 ? '#ff5a4a' : '#7dff9a'); K.box('int', 0.5, 0.5, 0.5, -7.2, 0.05, v, '#3a4148'); K.col(-8.7, v, 1.3, 3.4, 2); }
    Z.ped = K.P(-3, 28); K.cyl('metal', 0.9, 1.1, 0.9, 20, -3, 0.05, 28, '#3a4148'); K.cyl('neon', 0.8, 0.8, 0.93, 20, -3, 0.05, 28, '#ff9a3a'); K.sign('PROTÓTIPO X-31', { haz: 1, bg: '#14161a', fg: '#ffd23f', sub: 'MOCHILA A JATO • NÃO TOCAR • SÉRIO' }, -3, 3.4, 32.6, Math.PI, 5, 1.25, false); K.col(-3, 28, 1.6, 1.6, 0.95);
    for (const [u, v] of [[2, 30], [4.2, 30.4], [18, 30], [20, 30.6], [19, 28.4]]) { K.box('int', 1.7, 1.2, 1.2, u, 0.05, v, '#5b6248', u); K.box('int', 1.72, 0.12, 0.25, u, 0.6, v, '#e8e2b0', u); K.col(u, v, 1.6, 1.4, 1.2, -5, false); }
    // barracks with radar, water tank, helipad, watch towers
    K.bld(-29, 0, 20, 14, 18, 4, '#7d8468', 6, 0.4); K.roof(-36, 11, -22, 29, 4, '#4a5038', 0.3); K.col(-29, 20, 14, 18, 4); K.sign('DORMITÓRIO', { bg: '#4a5038', fg: '#e8e2b0' }, -21.9, 3, 16, Math.PI / 2, 3.6, 0.9); for (const v of [14, 19, 24]) K.box('glass', 0.06, 1.1, 1.7, -21.97, 1.4, v, '#1d2a33');
    K.cyl('metal', 0.5, 0.8, 3, 10, -29, 4.3, 24, '#8a9198'); Z.radar = K.P(-29, 24);
    K.geo('vc', new T.CylinderGeometry(8, 8, 0.05, 32), -26, 0.3, -12, '#3c4044'); K.geo('vc', new T.TorusGeometry(6.6, 0.22, 4, 36).rotateX(Math.PI / 2).scale(1, 0.15, 1), -26, 0.34, -12, '#f2c200'); for (const e of [-1.3, 1.3]) K.box('vc', 0.6, 0.03, 4, -26 + e, 0.33, -12, '#f4f4f4'); K.box('vc', 2.2, 0.03, 0.6, -26, 0.33, -12, '#f4f4f4');
    Z.torre = [[36, -34], [-36, 34]].map(([u, v]) => { for (const a of [-1.3, 1.3]) for (const b of [-1.3, 1.3]) K.beam('metal', u + a * 1.3, 0, v + b * 1.3, u + a, 8, v + b, 0.18, '#5d655a'); for (const y of [2.5, 5.2]) for (const e of [-1, 1]) { K.beam('metal', u - 1.5, y, v + e * 1.5, u + 1.5, y + 2.2, v + e * 1.5, 0.09, '#5d655a'); K.beam('metal', u + e * 1.5, y, v - 1.5, u + e * 1.5, y + 2.2, v + 1.5, 0.09, '#5d655a'); } K.box('vc', 3.6, 0.2, 3.6, u, 8, v, '#4a5038'); for (const [a, b, w, dd] of [[0, 1.7, 3.6, 0.1], [0, -1.7, 3.6, 0.1], [1.7, 0, 0.1, 3.6], [-1.7, 0, 0.1, 3.6]]) K.box('vc', w, 1, dd, u + a, 8.2, v + b, '#5b6248'); for (const a of [-1.6, 1.6]) for (const b of [-1.6, 1.6]) K.box('metal', 0.1, 2.4, 0.1, u + a, 8.2, v + b, '#444'); K.box('vc', 4.2, 0.2, 4.2, u, 10.6, v, '#3a4030'); K.col(u, v, 3, 3, 8.2, -5, false); return K.P(u, v); });
    for (const [u, v, ry, c] of [[34, -8, 0, '#4a5038'], [34, -4.9, 0, '#5b6248'], [34, -8, 0, '#6b7148']]) { const p = K.P(u, v); d.cont.push({ x: p[0], y: c === '#6b7148' ? 2.55 : 0, z: p[1], ry, l: 6.1, col: c }); } K.col(34, -6.5, 6.1, 5.6, 5.1);
    for (const [u, v] of [[-10, -34], [30, -24], [-40, 6], [38, 24]]) { const p = K.P(u, v); DS.lamp(d, p[0], p[1], rnd() * 6, -0.1); }
  } });
  function z31Init() {
    const g = (Z.g = new T.Group()); G.scene.add(g); G.noReflect.push(g); g.visible = false;
    const cg = (Z.craft = new T.Group()), S = SG.saucer(5); SG.mesh(cg, [S[0]], SG.mat.metal, { shadow: true }); SG.mesh(cg, [S[1]], SG.mat.brilho); SG.mesh(cg, [S[2]], DS.mat.glass || SG.mat.metal); { const p = Z.K.P(9, 17); cg.position.set(p[0], 3.8, p[1]); } g.add(cg);
    SG.mesh(g, [SG.cone(4.4, 5.1, 3.2, '#2aff8a', 0.05).rotateX(Math.PI).translate(cg.position.x, 0.4, cg.position.z)], SG.mat.luz);
    SG.mesh(g, Z.tank.map(([x, z]) => new T.CylinderGeometry(1, 1, 3, 20, 1, true).translate(x, 2.1, z)), SG.mat.vidro);
    Z.et = new T.InstancedMesh(SG.alien('#8fae9a'), SG.mat.vc, 4); Z.et.frustumCulled = false; Z.et.userData.noCull = true; g.add(Z.et);
    Z.dish = SG.mesh(g, [DS.colz(new T.SphereGeometry(2.6, 18, 6, 0, 6.2832, 0, 0.9).rotateX(-Math.PI / 2 - 0.35).scale(1, 0.7, 0.7).translate(0, 1.1, 1.6), '#c9ced2'), DS.colz(new T.CylinderGeometry(0.05, 0.05, 2, 5).rotateX(Math.PI / 2 - 0.35).translate(0, 1.2, 0.2), '#777'), DS.colz(new T.BoxGeometry(0.5, 1.4, 0.5).translate(0, 0.5, 0), '#666')], new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.3, side: T.DoubleSide }), { shadow: true }); Z.dish.position.set(Z.radar[0], 7.3, Z.radar[1]);
    Z.farol = Z.torre.map(([x, z]) => { const m = SG.mesh(g, [SG.cone(0.3, 4.5, 38, '#fff2c8', 0.22)], SG.mat.luz); m.position.set(x, 10.1, z); m.rotation.order = 'YXZ'; m.rotation.x = -1.28; return m; });
    if (!st.jet) { Z.jet = jetMesh(false); Z.jet.scale.setScalar(1.7); G.scene.remove(Z.jet); g.add(Z.jet); Z.vit = SG.mesh(g, [new T.CylinderGeometry(0.75, 0.75, 1.7, 20, 1, true).translate(Z.ped[0], 1.75, Z.ped[1])], SG.mat.vidro); }
    const K = Z.K, R = (u, v, h, i) => { const p = K.P(u, v); return { k: 'man', set: 'army', v: i, x: p[0], z: p[1], h, gun: i % 3 ? 'parafal' : 'carabina', hp: 110, onHurt: () => { zHostil(); }, brain: (a, dt) => SG.guarda(a, dt, { hostil: Z.hostil, olha: Z.aviso > 0, alcance: 30 }) }; };
    Z.roles = [R(-28, -42, Math.PI, 0), R(-11, -37, Math.PI, 1), R(0, -2, Math.PI, 2), R(18, -2, Math.PI, 3), R(-19, 6, Math.PI, 4), R(1, 9, Math.PI, 5), R(17, 26, Math.PI, 6), R(30, -14, Math.PI, 7)];
  }
  function zHostil() { if (Z.hostil) { Z.calma = 0; return; } Z.hostil = true; Z.calma = 0; Z.aviso = 0; G.toast('ALARME NA ZONA 31!', 2.4); }
  SG.sites.push({ id: 'zona31', x: Z.x, z: Z.z, r: 230,
    on() { Z.g.visible = true; }, off() { Z.g.visible = false; SG.dispensar(Z.roles); for (const r of Z.roles) r.morto = false; Z.hostil = false; Z.aviso = 0; },
    upd(dt, d, t) {
      const o = obj(), u = o.x - Z.x, v = o.z - Z.z, out = Math.abs(u) < 50 && Math.abs(v) < 48, inn = Math.abs(u) < 42 && Math.abs(v) < 40, alive = !(G.Health && G.Health.dead), alto = (o.y || 0) > 40;
      if (d < 75) SG.descobrir('zona31', 'ZONA 31');
      if (alive && !Z.hostil && out && !alto) { if (!Z.aviso) { Z.aviso = 0.01; SG.fala('SOLDADO: Área militar! Dê meia-volta agora ou vamos atirar!', 4.5, '#ff5a4a'); G.sfx.play('stunt', 0.4); } Z.aviso += dt; const l = 8 - Z.aviso; SG.panel({ t: 'ZONA 31 — SAIA DAQUI!', v: Math.ceil(l) + ' s', s: 'Os guardas vão atirar', k: l / 8, c: '#ff5a4a' }); if (l <= 0 || inn) zHostil(); } else if (!out) Z.aviso = 0;
      if (Z.hostil) { Z.calma = out && alive ? 0 : Z.calma + dt; if (Z.calma > (alive ? 14 : 3)) { Z.hostil = false; if (alive) G.toast('Os guardas perderam você de vista', 2); } Z.alarmeT -= dt; if (Z.alarmeT <= 0) { Z.alarmeT = 1.1; const vv = 0.12 * vol(Z.x, Z.z, 130); SG.tone(620, 0, 0.5, vv, 'square', 880); SG.tone(880, 0.52, 0.5, vv, 'square', 620); } }
      if (d < 130) SG.roles(Z.roles, dt); else SG.dispensar(Z.roles);
      // living things of the hangar
      Z.craft.position.y = 3.9 + Math.sin(t * 0.9) * 0.25; Z.craft.rotation.set(Math.sin(t * 0.7) * 0.04, t * 0.25, Math.cos(t * 0.6) * 0.04); Z.dish.rotation.y = t * 0.6; const nt = G.U.night.value; Z.farol.forEach((m, i) => { m.visible = nt > 0.3; m.rotation.y = (i ? 1 : -1) * t * 0.35 + i * 3; });
      if (d < 80) { for (let i = 0; i < 4; i++) { const [x, z] = Z.tank[i]; _M.compose(_a.set(x, 0.95 + Math.sin(t * 0.8 + i * 2) * 0.12, z), _Q.setFromAxisAngle(_b.set(0, 1, 0), -Math.PI / 2 + Math.sin(t * 0.3 + i) * 0.7), _c.setScalar(1.75)); Z.et.setMatrixAt(i, _M); } Z.et.instanceMatrix.needsUpdate = true; }
      if (Z.jet) { Z.jet.position.set(Z.ped[0], 1.75 + Math.sin(t * 1.6) * 0.06, Z.ped[1]); Z.jet.rotation.y = t * 0.8; if (SG.free() && Math.hypot(u + 3, v - 28) < 3.4) SG.act('PEGAR A MOCHILA X-31', () => { st.jet = 1; st.jetOn = 1; SG.save(); Z.g.remove(Z.jet, Z.vit); Z.jet = null; G.Combat.sound('glass', Z.ped[0], 1.5, Z.ped[1], 1); SG.win(); G.toast('MOCHILA A JATO X-31!', 3); SG.fala('Pule e segure PULAR no ar para voar. O tanque recarrega no chão.', 7); zHostil(); if (G.Police && G.Police._setHeat) G.Police._setHeat(Math.max(G.wantedLevel(), 3) + 0.2); }, 3); }
    } });
  SG.icon({ x: Z.x, z: Z.z, g: 'et', c: '#7dff9a', key: 'zona31', r: 11 });

  // ==================================================================== ROCKET LAUNCH SITE
  const F = { x: 1290, z: 2150, bx: 1200, bz: 2196, t: null, y: 0, v: 0 };
  DS.builders.push({ name: 'foguete', label: 'Abastecendo o foguete…', fn() {
    const d = DS.district('foguete', { x0: 1190, x1: 1310, z0: 2110, z1: 2210, hide: 1300 }), K = SG.kit(d, F.x, F.z, 0, -0.1); DS.occMark(F.x, F.z, 66, 66); DS.occMark(F.bx, F.bz, 22, 20);
    DS.drape(d.plain, F.x, F.z, 50, 50, 0, 0.14, 7); DS.drape(d.plain, 1246, 2160, 50, 9, 0.22, 0.12, 6);
    // launch mount over the flame trench
    K.box('vc', 12, 0.05, 30, 0, 0.3, 4, '#17181a'); for (const [a, b] of [[-3.6, -3.6], [3.6, -3.6], [-3.6, 3.6], [3.6, 3.6]]) K.box('vc', 1.6, 2.7, 1.6, a, 0, b, '#8d8a82'); for (const e of [-1, 1]) { K.box('vc', 8.8, 0.7, 1.8, 0, 2.4, e * 3.5, '#9a968c'); K.box('vc', 1.8, 0.7, 5.4, e * 3.5, 2.4, 0, '#9a968c'); K.box('metal', 8.6, 0.1, 0.1, 0, 3.6, e * 4.3, '#f2c200'); K.box('metal', 0.1, 0.1, 8.6, e * 4.3, 3.6, 0, '#f2c200'); } K.col(0, 0, 8.8, 8.8, 3.1);
    // service tower
    const U = 10, S2 = 2.4, HT = 42; for (const a of [-S2, S2]) for (const b of [-S2, S2]) K.box('metal', 0.4, HT, 0.4, U + a, 0, b, '#b5452b'); for (let y = 0; y < HT - 1; y += 6) { for (const e of [-S2, S2]) { K.beam('metal', U - S2, y, e, U + S2, y + 6, e, 0.2, '#b5452b'); K.beam('metal', U + e, y, -S2, U + e, y + 6, S2, 0.2, '#b5452b'); K.beam('metal', U - S2, y + 6, e, U + S2, y + 6, e, 0.22, '#d8d8d4'); K.beam('metal', U + e, y + 6, -S2, U + e, y + 6, S2, 0.22, '#d8d8d4'); } K.box('metal', 4.6, 0.1, 4.6, U, y + 6, 0, '#6d7378'); }
    K.box('vc', 1.5, HT, 1.5, U + 0.9, 0, -0.9, '#d8d8d4'); K.cyl('metal', 0.08, 0.2, 9, 6, U, HT, 0, '#d8d8d4'); K.box('neon', 0.5, 0.5, 0.5, U, HT + 9, 0, '#ff2a1a'); K.col(U, 0, 5.4, 5.4, HT);
    // fuel farm, floodlights, water tower, fence, signs
    for (const [a, b, c] of [[-20, -18, '#f4f4f0'], [-20, -9, '#f4f4f0']]) { K.geo('vc', new T.SphereGeometry(3.2, 20, 12), a, 4.2, b, c); for (let k = 0; k < 5; k++) { const q = k / 5 * 6.283; K.cyl('metal', 0.14, 0.14, 4, 6, a + Math.cos(q) * 2.6, 0, b + Math.sin(q) * 2.6, '#8a9198'); } K.col(a, b, 5.6, 5.6, 7.4); K.sign(b < -12 ? 'OXIGÊNIO LÍQUIDO' : 'QUEROSENE', { bg: '#f4f4f0', fg: '#1d4e9e' }, a, 2.2, b + 3.2, 0, 3, 0.75); K.beam('metal', a + 3, 0.7, b, 4, 0.7, b / 3, 0.3, '#c9ced2', true); }
    for (const [a, b] of [[-20, 20], [20, 20], [20, -20]]) { K.beam('metal', a, 0, b, a, 13, b, 0.5, '#8a9198'); K.box('vc', 3, 1.6, 0.5, a, 13, b, '#2a2d30', Math.atan2(-a, -b)); K.box('neon', 2.7, 1.3, 0.1, a - Math.sign(a) * 0.25, 13.15, b - Math.sign(b) * 0.25, '#fff6dc', Math.atan2(-a, -b)); K.col(a, b, 0.6, 0.6, 13, -5, false); }
    K.fence(-25, -25, 25, -25, 2.6); K.fence(25, -25, 25, 25, 2.6); K.fence(25, 25, -25, 25, 2.6); K.fence(-25, 25, -25, 16, 2.6); K.fence(-25, 4, -25, -25, 2.6);
    K.sign('PERIGO', { haz: 1, bg: '#c8102e', fg: '#fff', sub: 'FIQUE LONGE DURANTE O LANÇAMENTO' }, -25.2, 2, 0, -Math.PI / 2, 4, 1);
    { const p = [1228, 2146]; SG.sign(d, 'CENTRO DE LANÇAMENTO', { bg: '#0d2a55', fg: '#ffffff', bd: '#ffd23f', sub: 'AGÊNCIA ESPACIAL DE SOLMAR • BUNKER DE CONTROLE →' }, p[0], 5, p[1], -Math.PI * 0.86, 9, 2.25); for (const e of [-3.8, 3.8]) DS.cyl(d.metal, 0.12, 0.12, 5, 6, p[0] + e * Math.cos(-Math.PI * 0.86), -0.3, p[1] - e * Math.sin(-Math.PI * 0.86), '#888'); }
    // control bunker: window and door look at the pad
    const B = (F.K = SG.kit(d, F.bx, F.bz, Math.PI / 2, -0.12)); DS.drape(d.int, F.bx, F.bz, 9.6, 11.6, 0, 0.16, 4, '#8a9092'); DS.drape(d.plain, 1222, 2200, 30, 6, 0, 0.12, 6);
    B.room(-6, -5, 6, 5, 3.6, '#a7a398', '#c9cdc8', [{ s: 'f', c: 1.6, w: 7, h: 2.5, sill: 1.05 }, { s: 'f', c: -4, w: 1.9, h: 2.4 }], { seed: 0.2 }); B.roof(-6, -5, 6, 5, 3.6, '#96928a', 0.6, 0.8);
    B.geo('vc', new T.CylinderGeometry(7, 11, 2.6, 8, 1).rotateY(0.39).scale(1, 1, 0.75), 0, 4.9, -1.6, '#5f7a3e'); B.box('vc', 13.6, 4.4, 5, 0, 0, -7.6, '#5f7a3e', 0, 0.32); B.box('metal', 0.1, 4, 0.1, 4.5, 6, -2, '#ddd'); B.box('neon', 0.3, 0.3, 0.3, 4.5, 10, -2, '#ff2a1a'); B.beam('metal', 4.5, 8.4, -2, 3, 9.2, -2, 0.06, '#ddd');
    B.sign('BUNKER DE CONTROLE', { bg: '#0d2a55', fg: '#ffffff', bd: '#ffd23f' }, 1.6, 3.1, 5.2, 0, 4.4, 1.1);
    B.box('int', 6.6, 0.95, 1, 1.6, 0.1, 3.9, '#3c444c'); B.box('metal', 6.6, 0.08, 1.1, 1.6, 1.0, 3.85, '#7d868e'); B.col(1.6, 3.9, 6.6, 1, 1.1, -5, false); for (const [u, c] of [[-1, '#39e0ff'], [0.4, '#7dff9a'], [3, '#ffd23f'], [4.3, '#39e0ff']]) B.box('neon', 1, 0.05, 0.5, u, 1.09, 3.7, c, 0, 0.12);
    B.cyl('vc', 0.3, 0.34, 0.14, 16, 1.7, 1.08, 3.6, '#f2c200'); F.btn = B.P(1.7, 3.6); for (const u of [-4.6, -1.5, 1.6, 4.6]) { B.box('metal', 2.6, 1.7, 0.12, u, 1.2, -4.7, '#22272c'); B.box('neon', 2.4, 1.5, 0.05, u, 1.3, -4.6, u < 0 ? '#1f5f8a' : '#1f7a4a'); } B.box('neon', 6, 0.06, 0.3, 0, 3.5, 0, '#dff6ff'); for (const u of [0, 3.4]) { B.box('vc', 0.6, 0.08, 0.6, u, 0.5, 2.3, '#c8102e'); B.box('vc', 0.6, 0.7, 0.08, u, 0.55, 2.0, '#c8102e'); B.cyl('metal', 0.05, 0.05, 0.5, 6, u, 0, 2.3, '#555'); }
  } });
  function fogInit() {
    const r = (F.g = new T.Group()), L = [], c = (rt, rb, h, y, col, x = 0, z = 0, seg = 26) => L.push(DS.colz(new T.CylinderGeometry(rt, rb, h, seg).translate(x, y + h / 2, z), col)); r.rotation.order = 'YXZ'; G.scene.add(r); F.home = [F.x, 2.9, F.z];
    c(1.7, 1.7, 15, 1.4, '#f4f4f0'); c(1.72, 1.72, 0.5, 6, '#1a1c20'); c(1.72, 1.72, 1.6, 12, '#0a7d3b'); c(1.72, 1.72, 0.5, 13.6, '#ffd23f'); c(1.35, 1.7, 1.3, 16.4, '#1a1c20'); c(1.35, 1.35, 9, 17.7, '#f4f4f0'); c(1.37, 1.37, 0.5, 24, '#ff7a1a'); c(1.6, 1.35, 0.8, 26.7, '#e6e6e0'); c(1.6, 1.6, 3, 27.5, '#f4f4f0'); c(0.12, 1.6, 4.4, 30.5, '#ff7a1a'); c(0.05, 0.08, 1.6, 34.9, '#888'); c(1.0, 1.5, 1.4, 0, '#33373b');
    for (const e of [-1, 1]) { c(0.85, 0.85, 11, 1.2, '#f4f4f0', e * 2.5); c(0.05, 0.85, 2.2, 12.2, '#ff7a1a', e * 2.5); c(0.5, 0.8, 0.9, 0.3, '#33373b', e * 2.5); L.push(DS.colz(new T.BoxGeometry(1.2, 0.3, 0.3).translate(e * 1.7, 10, 0), '#888'), DS.colz(new T.BoxGeometry(1.2, 0.3, 0.3).translate(e * 1.7, 3, 0), '#888')); }
    for (let k = 0; k < 4; k++) { const s = new T.Shape(); s.moveTo(0, 0); s.lineTo(1.9, -0.9); s.lineTo(1.9, 1); s.lineTo(0, 3.6); const g = new T.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false }).translate(1.6, 1.4, -0.06).rotateY(k * Math.PI / 2 + Math.PI / 4); L.push(DS.colz(g, '#ff7a1a')); }
    SG.mesh(r, L, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.15 }), { shadow: true, recv: true });
    { const cv = G.cv(64, 512), g = cv.getContext('2d'); g.save(); g.translate(32, 256); g.rotate(-Math.PI / 2); g.fillStyle = '#0d2a55'; g.font = '58px Anton,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SOLMAR', 0, 3, 480); g.restore(); const tx = new T.CanvasTexture(cv); tx.encoding = T.sRGBEncoding; const m = new T.MeshStandardMaterial({ map: tx, transparent: true, alphaTest: 0.3, roughness: 0.5 }); for (const a of [-Math.PI / 2, Math.PI / 2, 0, Math.PI]) { const p = new T.Mesh(new T.CylinderGeometry(1.4, 1.4, 6, 8, 1, true, -0.4, 0.8), m); p.position.y = 21; p.rotation.y = a; r.add(p); } }
    F.fl = SG.mesh(r, [SG.fade(new T.CylinderGeometry(0.9, 0.25, 1, 16, 1, true).translate(0, -0.5, 0), (x, y) => (y > -0.5 ? 1 : 0.1), '#ffd79a'), SG.fade(new T.CylinderGeometry(1.7, 0.5, 1.5, 16, 1, true).translate(0, -0.7, 0), (x, y) => (y > -0.5 ? 0.5 : 0), '#ff7a2a'), ...[-1, 1].map((e) => SG.fade(new T.CylinderGeometry(0.7, 0.2, 1, 12, 1, true).translate(e * 2.5, -0.5, 0), (x, y) => (y > -0.5 ? 0.9 : 0), '#ffb45a'))], SG.mat.luz); F.fl.visible = false; F.fl.frustumCulled = false;
    F.arm = SG.mesh(G.scene, [12, 22, 29].map((y) => DS.colz(new T.BoxGeometry(6, 0.9, 1.1).translate(-5.2, y, 0), '#d8d8d4')).concat([12, 22, 29].map((y) => DS.colz(new T.BoxGeometry(0.5, 1.5, 2.2).translate(-8.1, y, 0), '#2a2d30'))), SG.mat.metal, { shadow: true }); F.arm.position.set(F.x + 10, 2.4, F.z); G.noReflect.push(F.arm);
    F.btnM = SG.mesh(G.scene, [DS.colz(new T.CylinderGeometry(0.2, 0.22, 0.16, 18), '#ff2414')], SG.mat.brilho); F.btnM.position.set(F.btn[0], 1.18, F.btn[1]); F.lo = SG.loop('lowpass', 180, 0.5); F.hi = SG.loop('bandpass', 900, 0.4); volta(); r.visible = F.arm.visible = F.btnM.visible = false; F.ok = true;
  }
  function volta() { F.g.position.set(...F.home); F.g.rotation.set(0, 0, 0); F.y = 0; F.v = 0; F.t = null; F.fl.visible = false; F.arm.rotation.y = 0; }
  const temFoguete = () => st.fogDia !== st.dia;
  SG.lancar = () => { if (F.t != null || !temFoguete()) return; F.t = -10; F.bip = 11; F.cine = 0; SG.fala('CONTROLE: Contagem iniciada. Todos para longe da plataforma!', 4, '#ffd23f'); };
  function fogSeq(dt) {
    const o = obj(), dp = Math.hypot(o.x - F.x, o.z - F.z), g = F.g, P = G.Player; F.t += dt; const t = F.t, dc = G.camera.position.distanceTo(g.position);
    if (t < 0) { const n = Math.ceil(-t); if (n < F.bip) { F.bip = n; const v = 0.22; SG.tone(n <= 3 ? 990 : 660, 0, 0.18, v, 'square'); } SG.panel({ t: 'LANÇAMENTO', v: 'T-' + n, s: dp < 45 ? 'SAIA DA PLATAFORMA!' : 'Olhe para o foguete', k: -t / 10, c: dp < 45 ? '#ff5a4a' : '#ffd23f' }); F.arm.rotation.y = -G.smooth(-7, -3.5, t) * 1.5; }
    const ig = G.smooth(-3, -0.5, t), far = clamp(1 - dc / 900, 0, 1); F.fl.visible = t > -3; if (t > -3) { const s = 1 + rnd() * 0.25, up = G.smooth(0, 4, t); F.fl.scale.set(1.1 * s * ig, (3 + up * 11) * ig * s, 1.1 * s * ig); G.shake((ig * 0.55 + 0.25) * clamp(1 - dc / 420, 0, 1)); }
    F.lo.set(ig * 0.9 * far, 140 + 120 * ig); F.hi.set(ig * 0.4 * far * far);
    const gx = g.position.x, gy = g.position.y, gz = g.position.z;
    if (t > -3 && t < 5) for (let k = 0; k < 3; k++) { const a = rnd() * 6.283, s = 8 + rnd() * 14; SG.puff(F.x + Math.cos(a) * 2, 1, F.z + Math.sin(a) * 2, { vx: Math.cos(a) * s, vz: Math.sin(a) * s * 1.3, vy: 1.5 + rnd() * 2.5, s0: 4, s1: 15 + rnd() * 9, t: 4 + rnd() * 3.5, a: 0.62, c: rnd() < 0.3 ? '#e8d2b0' : '#e9e6e0', dr: 0.7 }); }
    if (t > 0) { F.v += (3.2 + t * 1.7) * dt; F.y += F.v * dt; g.position.y = F.home[1] + F.y; const k = G.smooth(4, 13, t); g.rotation.z = -k * 0.5; g.position.x = F.home[0] + k * k * F.y * 0.28; for (let q = 0; q < 2; q++) SG.puff(gx + (rnd() - 0.5) * 2, gy - 2 - rnd() * F.v * dt * 2, gz + (rnd() - 0.5) * 2, { vy: -10, vx: rnd() * 2 - 1, vz: rnd() * 2 - 1, s0: 2.6, s1: 9 + rnd() * 6, t: 4.5, a: 0.5, c: '#efece6', dr: 1.2 }); }
    if (t > -2.5 && t < 5 && dp < 24 && Math.abs((o.y || 0) - gy) < 40 && G.Health) G.Health.damage(45 * dt, 'foguete');
    if (F.dentro && t > -3.4 && !F.cine && !G.camOverride) { F.cine = 1; const cx = 1238, cz = 2196, L = V(); G.camOverride = () => { const c = G.camera, q = G.cam.shake || 0; G.cam.shake = Math.max(0, q - 0.03); c.position.set(cx + (rnd() - 0.5) * q * 0.25, 2.2 + (rnd() - 0.5) * q * 0.25, cz); L.set(F.g.position.x, F.g.position.y + 14 + Math.min(F.y, 10) * 0.2, F.g.position.z); c.lookAt(L); const fv = G.lerp(58, 34, G.smooth(1, 9, F.t)); if (Math.abs(c.fov - fv) > 0.05) { c.fov = fv; c.updateProjectionMatrix(); } if (F.cine !== 1) { G.camOverride = null; G.cam.fov = c.fov; return false; } return true; }; }
    if (F.cine === 1) { SG.act('VOLTAR', () => { F.cine = 2; }, 5); if (t > 10.5) F.cine = 2; }
    if (t > 17) { st.fogDia = st.dia; st.fogN++; SG.save(); volta(); F.g.visible = false; F.lo.set(0); F.hi.set(0); F.cine = 2; const p = st.fogN === 1 ? 10000 : 2500; G.addMoney(p); SG.win(); G.toast('FOGUETE EM ÓRBITA! +' + SG.din(p), 3); }
  }
  SG.sites.push({ id: 'foguete', x: 1245, z: 2172, r: 1100, on() {}, off() { if (F.t == null) F.g.visible = F.arm.visible = F.btnM.visible = false; },
    upd(dt, d) {
      F.g.visible = temFoguete(); F.arm.visible = d < 900; F.btnM.visible = d < 200; if (F.t == null) F.g.position.y = F.home[1];
      if (d < 85) SG.descobrir('foguete', 'CENTRO DE LANÇAMENTO'); const P = G.Player, lx = P.x - F.bx, lz = P.z - F.bz; F.dentro = !P.vehicle && Math.abs(lx) < 5 && Math.abs(lz) < 6;
      F.btnM.position.y = F.t != null ? 1.12 : 1.18; if (F.dentro && SG.free() && Math.hypot(P.x - F.btn[0], P.z - F.btn[1]) < 2.6 && F.t == null) { if (temFoguete()) SG.act('INICIAR LANÇAMENTO', SG.lancar, 3); else SG.panel({ t: 'PLATAFORMA VAZIA', s: 'O próximo foguete chega amanhã', c: '#ffd23f' }); }
    }, sempre(dt) { if (F.ok && F.t != null) { F.g.visible = true; fogSeq(dt); } } });
  SG.icon({ x: F.x, z: F.z, g: 'foguete', c: '#ffd23f', key: 'foguete', r: 11 });

  // ==================================================================== CRASHED UFO
  const U = { x: -1550, z: -1670, dx: -0.77, dz: 0.64, cd: 0 };
  DS.builders.push({ name: 'ovni', label: 'Abafando o caso…', fn() {
    const d = DS.district('ovni', { x0: U.x - 40, x1: U.x + 40, z0: U.z - 40, z1: U.z + 40, hide: 420 }), L = d.vc, ter = G.terrain, len = 62, nx = -U.dz, nz = U.dx; let s = 77; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    DS.occMark(U.x, U.z, 26, 26); DS.occMark(U.x + U.dx * 34, U.z + U.dz * 34, 14, len + 8, Math.atan2(U.dx, U.dz)); U.y = ter(U.x, U.z);
    // furrow with thrown-up earth on both sides
    { const pos = [], col = [], N = 26, prof = [[-5.4, 0.05, '#4a5a2c'], [-3.6, 1.0, '#5b442f'], [-2.2, 0.12, '#3a2a1c'], [0, 0.1, '#241a12'], [2.2, 0.12, '#3a2a1c'], [3.6, 1.0, '#5b442f'], [5.4, 0.05, '#4a5a2c']], C = new T.Color(), at = (i, j) => { const t = i / N, w = 0.35 + 0.75 * (1 - t), k = prof[j], u = k[0] * w * (0.92 + 0.16 * G.noise(i * 0.9, j)), x = U.x + U.dx * (4 + t * len) + nx * u, z = U.z + U.dz * (4 + t * len) + nz * u; return [x, ter(x, z) + k[1] * (1 - t * 0.8) * (0.6 + 0.8 * G.noise(i * 0.7 + 5, j * 3)) + 0.05, z, k[2]]; };
      for (let i = 0; i < N; i++) for (let j = 0; j < 6; j++) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) { const p = at(i + a, j + b); pos.push(p[0], p[1], p[2]); C.set(p[3]); col.push(C.r, C.g, C.b); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { const p = g.attributes.position.array, c = g.attributes.color.array; for (const A of [p, c]) for (let i = 0; i < A.length; i += 9) for (let k = 0; k < 3; k++) { const q = A[i + 3 + k]; A[i + 3 + k] = A[i + 6 + k]; A[i + 6 + k] = q; } g.computeVertexNormals(); } L.push(g); }
    // crater rim
    { const g = new T.TorusGeometry(8.4, 1.5, 7, 30).rotateX(Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), toT = Math.cos(a - Math.atan2(U.dz, U.dx)), k = toT > 0.75 ? 0.15 : 0.75 + 0.5 * G.noise(x * 0.6, z * 0.6 + 9); p.setXYZ(i, U.x + x, ter(U.x + x, U.z + z) + p.getY(i) * k, U.z + z); } g.computeVertexNormals(); L.push(DS.colz(g, '#5b442f')); const c = new T.CircleGeometry(8, 24).rotateX(-Math.PI / 2), q = c.attributes.position; for (let i = 0; i < q.count; i++) q.setXYZ(i, U.x + q.getX(i), ter(U.x + q.getX(i), U.z + q.getZ(i)) + 0.16, U.z + q.getZ(i)); L.push(DS.colz(c, '#231a13')); }
    for (let k = 0; k < 46; k++) { const t = r() * len, e = r() < 0.5 ? -1 : 1, w = 3 + r() * 5, x = U.x + U.dx * t + nx * e * w, z = U.z + U.dz * t + nz * e * w, z0 = 0.15 + r() * 0.5; L.push(DS.xf(DS.colz(new T.IcosahedronGeometry(z0, 0), r() < 0.8 ? '#5b442f' : '#6d675e'), x, ter(x, z) + z0 * 0.3, z, r() * 6, r() * 3)); }
    for (let k = 0; k < 9; k++) { const t = 12 + k * 6, e = k % 2 ? 1 : -1, x = U.x + U.dx * t + nx * e * (6 + r() * 2), z = U.z + U.dz * t + nz * e * (6 + r() * 2), y = ter(x, z); DS.cyl(L, 0.2, 0.3, 0.9, 7, x, y - 0.1, z, '#4a3626'); DS.cyl(L, 0.05, 0.22, 5.5, 6, x + 0.4, y + 0.35, z, '#5a4330', 0, 0, 0); const g = L.pop(); g.translate(-(x + 0.4), -(y + 0.35), -z); DS.xf(g, x + 0.3, y + 0.5, z, r() * 6.283, 1.35); L.push(g); }
    for (let k = 0; k < 14; k++) { const a = r() * 6.283, q = 7 + r() * 14, x = U.x + Math.cos(a) * q, z = U.z + Math.sin(a) * q; DS.box(d.metal, 0.3 + r() * 1.1, 0.06, 0.2 + r() * 0.8, x, ter(x, z) + 0.1 + r() * 0.2, z, r() * 6, '#9aa4ab', r() - 0.5, r() - 0.5); }
    G.addCol(U.x - 4.4, U.x + 4.4, U.z - 4.4, U.z + 4.4, U.y + 3.4, true); // half-buried hull
  } });
  function ovniInit() {
    const g = (U.g = new T.Group()), S = SG.saucer(7.2), h = new T.Group(); G.scene.add(g); G.noReflect.push(g); g.visible = false; SG.mesh(h, [S[0]], SG.mat.metal, { shadow: true, recv: true }); U.li = SG.mesh(h, [S[1]], new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })); SG.mesh(h, [S[2]], DS.mat.glass || SG.mat.metal);
    h.position.set(U.x, U.y + 0.55, U.z); h.rotation.order = 'YXZ'; h.rotation.set(0.42, Math.atan2(U.dx, U.dz) + Math.PI, 0.1); g.add(h);
    const a = SG.disc(22, '#2aff7a', 0.2), p = a.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, U.x + p.getX(i), G.terrain(U.x + p.getX(i), U.z + p.getZ(i)) + 0.5, U.z + p.getZ(i)); U.luz = SG.mesh(g, [a, SG.cone(1.6, 4.5, 60, '#2aff7a', 0.02).rotateX(Math.PI).translate(U.x, U.y + 1, U.z), SG.fade(new T.CylinderGeometry(5, 1.8, 46, 18, 1, true).translate(U.x, U.y + 24, U.z), (x, y) => (y < U.y + 10 ? 0.2 : 0), '#2aff7a')], SG.mat.luz.clone()); U.hum = SG.loop('lowpass', 74, 1, 'sawtooth');
  }
  SG.sites.push({ id: 'ovni', x: U.x, z: U.z, r: 400, on() { U.g.visible = true; }, off() { U.g.visible = false; U.hum.set(0); },
    upd(dt, d, t) {
      const n = G.U.night.value, pu = 0.6 + 0.4 * Math.sin(t * 1.7); U.li.material.color.setScalar((0.35 + 1.4 * n) * (0.5 + 0.7 * pu)); U.luz.material.color.setScalar((0.12 + 0.95 * n) * pu); U.luz.visible = d < 380; U.hum.set(0.09 * vol(U.x, U.z, 55), 68 + 14 * pu); U.cd = Math.max(0, U.cd - dt);
      if (d < 260 && rnd() < dt * 2.5) SG.puff(U.x + (rnd() - 0.5) * 4, U.y + 2.6, U.z + (rnd() - 0.5) * 4, { vy: 1.4, vx: 0.4, s0: 0.8, s1: 4.5, t: 5, a: 0.28, c: n > 0.5 ? '#3f7a55' : '#5a5a58' });
      if (d < 32) SG.descobrir('ovni', 'O OVNI DA SERRA'); if (d < 8.5 && SG.free() && SG.leve <= 0) { if (U.cd > 0) SG.panel({ t: 'NAVE SEM ENERGIA', s: 'Recarrega em ' + Math.ceil(U.cd) + ' s', c: '#7dff9a' }); else SG.act('TOCAR NA NAVE', () => { SG.leve = 60; U.cd = 150; for (let k = 0; k < 5; k++) SG.tone(180 * (k + 1), k * 0.09, 0.8, 0.12, 'sine', 420 * (k + 1)); G.shake(0.5); for (let k = 0; k < 30; k++) { const a = rnd() * 6.283; SG.puff(U.x + Math.cos(a) * 6, U.y + 1.5, U.z + Math.sin(a) * 6, { vx: Math.cos(a) * 9, vz: Math.sin(a) * 9, vy: 2, s0: 0.5, s1: 1.8, t: 1.2, a: 0.8, c: '#2aff7a', fl: 1 }); } st.ufo++; SG.save(); SG.fala('Uma energia estranha tomou conta de você… a gravidade sumiu!', 5); }, 3); }
    } });
  SG.icon({ x: U.x, z: U.z, g: 'ovni', c: '#7dff9a', key: 'ovni', r: 11 });

  // ==================================================================== 20 GOLDEN ETs
  const ETS = [[798, -871], [893, 36], [-1301, -1372], [1346, 2372], [1312, 2134], [-1604, -1626], [-1010, 12.5], [-1000, 1640], [-1236, -533], [-410, 1322], [-3090, -560], [-2252, -1222], [752, 903.6], [476, 772], [-2700, 60], [882, 1452], [470, -960], [-1795, 1640], [-2520, -1010], [-760, 640]]; SG.ETS = ETS;
  const E = { im: null, near: [], t: 0, ping: 0 };
  function etInit() { ETS.forEach((e, i) => { const q = { x: e[0], z: e[1] }; for (let k = 0; k < 8; k++) { G.pushOut(q, 0.8, G.ground(q.x, q.z) + 0.3); } e[0] = q.x; e[1] = q.z; e[2] = null; e[3] = i; }); E.im = new T.InstancedMesh(SG.alien('#ffffff', '#3a2600'), new T.MeshStandardMaterial({ vertexColors: true, color: 0xffc227, roughness: 0.2, metalness: 0.92, emissive: 0x8a5200, emissiveIntensity: 0.7 }), 4); E.im.count = 0; E.im.frustumCulled = false; E.im.userData.noCull = true; E.im.castShadow = true; G.scene.add(E.im); G.noReflect.push(E.im); }
  const PREM = { 5: ['$5.000 + COLETE', () => { G.addMoney(5000); G.Health.giveArmor(100); }], 10: ['$10.000 + LANÇA-FOGUETES', () => { G.addMoney(10000); G.Combat.give('lanca', 6); }], 20: ['$50.000 + MOCHILA DE OURO INFINITA', () => { G.addMoney(50000); st.jet = 2; st.jetOn = 1; if (JT.mesh) { G.scene.remove(JT.mesh); JT.mesh = null; } if (Z.jet) { Z.g.remove(Z.jet, Z.vit); Z.jet = null; } }] };
  SG.pegarET = (i) => { if (st.ets.includes(i)) return; st.ets.push(i); const n = st.ets.length, p = PREM[n], e = ETS[i]; for (let k = 0; k < 14; k++) SG.puff(e[0], (e[2] || 0) + 0.8, e[1], { vx: (rnd() - 0.5) * 7, vz: (rnd() - 0.5) * 7, vy: 3 + rnd() * 4, s0: 0.3, s1: 0.1, t: 0.9, a: 1, c: '#ffc227', fl: 1, dr: 1.5 }); if (p) { p[1](); SG.win(); G.toast(n + ' ETs DE OURO! ' + p[0], 4); } else { G.addMoney(500); G.toast('ET DE OURO ' + n + '/20  +$500', 2.6); } SG.save(); if (!p) { const nx = n < 5 ? 5 : n < 10 ? 10 : 20; SG.fala('Faltam ' + (nx - n) + ' para o próximo prêmio. Os orelhões dão dicas!', 4, '#ffc227'); } };
  function updETs(dt, t) {
    const o = obj(); E.t -= dt; if (E.t <= 0) { E.t = 0.4; E.near = ETS.filter((e) => Math.abs(e[0] - o.x) < 120 && Math.abs(e[1] - o.z) < 120 && !st.ets.includes(e[3])).slice(0, 4); for (const e of E.near) if (e[2] == null) e[2] = G.ground(e[0], e[1]); }
    let n = 0; E.ping -= dt; for (const e of E.near) { const d = Math.hypot(e[0] - o.x, e[1] - o.z); if (d < (G.Player.vehicle ? 3.4 : 1.7) && Math.abs(e[2] - (o.y || 0)) < 3) { E.near.splice(E.near.indexOf(e), 1); SG.pegarET(e[3]); break; } _M.compose(_a.set(e[0], e[2] + 0.35 + Math.sin(t * 2 + e[3]) * 0.12, e[1]), _Q.setFromAxisAngle(_b.set(0, 1, 0), t * 1.4 + e[3]), _c.setScalar(0.95)); E.im.setMatrixAt(n++, _M); if (d < 28 && E.ping <= 0) { E.ping = 1.5; const v = 0.09 * (1.1 - d / 28); SG.tone(1568, 0, 0.25, v); SG.tone(2093, 0.12, 0.4, v); } }
    E.im.count = n; E.im.visible = n > 0; if (n) E.im.instanceMatrix.needsUpdate = true;
  }

  // ==================================================================== EASTER EGGS
  // orelhões: ring when somebody passes by; an unknown voice tells where the nearest golden ET is
  const OR = [[411.2, -72, Math.PI / 2], [-1021, 447, 0], [-1232, -1372, -Math.PI / 2], [-2036, 806, Math.PI / 2]].map(([x, z, h]) => ({ x, z, h, cd: 0, r: 0 }));
  DS.builders.push({ name: 'orelhoes', label: 'Instalando os orelhões…', fn() { for (const o of OR) { const d = DS.district('orelhao' + Math.round(o.x), { x0: o.x - 3, x1: o.x + 3, z0: o.z - 3, z1: o.z + 3, hide: 160 }), K = SG.kit(d, o.x, o.z, o.h, G.ground(o.x, o.z)); K.cyl('vc', 0.06, 0.07, 2.1, 8, 0, 0, -0.25, '#2a5fa8'); const g = new T.SphereGeometry(0.62, 18, 10, 0, 6.2832, 0, 1.75), p = g.attributes.position, C = []; for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0.25) p.setZ(i, 0.25 + (p.getZ(i) - 0.25) * 0.25); const g2 = g.clone(); g2.index && g2.setIndex([...g2.index.array].reverse()); g2.scale(0.94, 0.94, 0.94); void C; K.geo('vc', g, 0, 1.75, 0, '#1f8fe0'); g2.computeVertexNormals(); K.geo('vc', g2, 0, 1.75, 0, '#f2c200'); K.box('vc', 0.24, 0.4, 0.16, 0, 1.35, -0.18, '#2a2d30'); K.box('metal', 0.12, 0.14, 0.03, 0.02, 1.55, -0.08, '#c9ced2'); K.box('vc', 0.06, 0.26, 0.08, -0.17, 1.42, -0.12, '#e0561f'); DS.occMark(o.x, o.z, 3, 3); G.addCol(o.x - 0.3, o.x + 0.3, o.z - 0.3, o.z + 0.3, G.ground(o.x, o.z) + 2.3, false); } } });
  const RUMO = ['leste', 'sudeste', 'sul', 'sudoeste', 'oeste', 'noroeste', 'norte', 'nordeste'];
  SG.dica = (x, z) => { let b = null, bd = 1e9; ETS.forEach((e, i) => { if (st.ets.includes(i)) return; const d = Math.hypot(e[0] - x, e[1] - z); if (d < bd) { bd = d; b = e; } }); if (!b) return 'Vocês acharam todos… a nave-mãe agradece. *clique*'; const r = RUMO[(Math.round(Math.atan2(b[1] - z, b[0] - x) / (Math.PI / 4)) + 8) % 8], zn = G.zoneName ? G.zoneName(b[0], b[1]) : ''; return `VOZ: Um dos nossos está a ${bd < 1000 ? Math.round(bd / 10) * 10 + ' m' : (bd / 1000).toFixed(1).replace('.', ',') + ' km'}, a ${r} daqui… ${zn}. *clique*`; };
  for (const o of OR) SG.sites.push({ id: 'orelhao', x: o.x, z: o.z, r: 45, on() {}, off() {}, upd(dt, d) { o.cd = Math.max(0, o.cd - dt); if (o.cd > 0) return; o.r -= dt; if (o.r <= 0) { o.r = 4.2; const v = 0.13 * vol(o.x, o.z, 42); for (const b of [0, 0.45]) for (let k = 0; k < 7; k++) SG.tone(k % 2 ? 1180 : 940, b + k * 0.045, 0.05, v, 'square'); } if (d < 2.2 && SG.free()) SG.act('ATENDER ORELHÃO', () => { o.cd = 90; G.sfx.play('door', 0.4); SG.fala(SG.dica(o.x, o.z), 9, '#39e0ff'); }, 2); } });
  // the giant duck of the park lake: shoot it (or swim to it) and it quacks out coins
  const DK = { h: 0, q: 0, hits: 0, e: null };
  const quack = (x, z) => { const v = 0.3 * vol(x, z, 130); for (const [t, f] of [[0, 520], [0.24, 470]]) { SG.tone(f, t, 0.18, v, 'sawtooth', f * 0.62); SG.noise(t, 0.12, 'bandpass', 1300, v * 0.5); } };
  function patoInit() { const s = (rx, ry, rz, x, y, z, c) => DS.colz(new T.SphereGeometry(1, 18, 12).scale(rx, ry, rz).translate(x, y, z), c), Y = '#ffcf1a', L = [s(2.1, 1.35, 2.7, 0, 1, 0, Y), s(1.25, 1.2, 1.25, 0, 3, 1.35, Y), DS.colz(new T.ConeGeometry(0.9, 1.9, 10).rotateX(-1.1).translate(0, 1.9, -2.5), Y), s(0.62, 0.16, 0.65, 0, 2.95, 2.65, '#ff7a1a'), s(0.55, 0.12, 0.5, 0, 2.72, 2.55, '#e85f0a')]; for (const e of [-1, 1]) L.push(s(0.42, 0.85, 1.5, e * 1.95, 1.3, -0.2, '#f5bd00'), s(0.17, 0.24, 0.12, e * 0.52, 3.35, 2.38, '#121212'), s(0.06, 0.08, 0.05, e * 0.55, 3.44, 2.49, '#fff')); DK.m = SG.mesh(G.scene, L, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0 }), { shadow: true }); DK.m.rotation.order = 'YXZ'; DK.m.visible = false; const p = DK.m.position; DK.e = { get x() { return p.x; }, get y() { return p.y; }, get z() { return p.z; }, dead: false, r: 2.1, hh: 4, kind: 'pato', damage: () => patoHit() }; }
  function patoHit() { if (DK.q > 0.35) return; DK.q = 0.7; const p = DK.m.position; quack(p.x, p.z); if (st.pato[0] !== st.dia) st.pato = [st.dia, 0]; if (++DK.hits % 4 === 0) { if (st.pato[1] < 5) { st.pato[1]++; const v = st.pato[1] === 5 ? 2000 : 300; G.addMoney(v); G.toast(v > 300 ? 'O PATO TE RESPEITA! +$2.000' : 'QUÁ! +$300', 2); for (let k = 0; k < 10; k++) SG.puff(p.x, 4, p.z, { vx: rnd() * 8 - 4, vz: rnd() * 8 - 4, vy: 5 + rnd() * 3, s0: 0.35, s1: 0.2, t: 1.1, a: 1, c: '#7dff9a', fl: 1 }); } else G.toast('Quá? (volte amanhã)', 1.5); SG.save(); } else G.toast('QUÁ!', 0.8); }
  SG.sites.push({ id: 'pato', x: W.lake.x, z: W.lake.z, r: 260, on() { DK.m.visible = true; if (G.Combat) G.Combat.extraTargets.push(DK.e); }, off() { DK.m.visible = false; const E2 = G.Combat && G.Combat.extraTargets, i = E2 ? E2.indexOf(DK.e) : -1; if (i >= 0) E2.splice(i, 1); },
    upd(dt, d, t) { const a = t * 0.045, m = DK.m, k = DK.q; DK.q = Math.max(0, DK.q - dt); m.position.set(W.lake.x + Math.cos(a) * 48, G.WL - 0.25 + Math.sin(t * 1.3) * 0.12, W.lake.z + Math.sin(a) * 30); m.rotation.set(Math.sin(t * 1.1) * 0.05, Math.atan2(-Math.sin(a) * 48, Math.cos(a) * 30), Math.sin(t * 0.8) * 0.06); m.scale.set(1 + Math.sin(k * 22) * k * 0.12, 1 - Math.sin(k * 22) * k * 0.16, 1); const P = G.Player; if (!P.vehicle && Math.hypot(P.x - m.position.x, P.z - m.position.z) < 5.5 && k <= 0) SG.act('APERTAR O PATO', patoHit, 2); } });
  // the Lady of the lighthouse: midnight to 4:30, vanishes when touched; three times = blessing
  const LD = { a: 0, n: 0, hid: 0 };
  function damaInit() { const pt = [[0.02, 1.35], [0.13, 1.3], [0.2, 1.05], [0.15, 0.85], [0.3, 0.4], [0.5, 0], [0.42, -0.12]].map(([a, b]) => new T.Vector2(a, b)), b = SG.fade(new T.LatheGeometry(pt, 16), (x, y) => 0.12 + 0.5 * clamp(y, 0, 1), '#a8d8ff'), h = SG.fade(new T.SphereGeometry(0.13, 12, 9).scale(1, 1.2, 1).translate(0, 1.5, 0), () => 0.75, '#d8eeff'), c = SG.fade(new T.SphereGeometry(0.17, 12, 9).scale(1, 1.5, 0.8).translate(0, 1.42, -0.07), () => 0.25, '#7fb4ff'); LD.m = SG.mesh(G.scene, [b, h, c, SG.disc(1.8, '#6fa8ff', 0.35)], SG.mat.luz.clone()); LD.m.visible = false; G.noReflect.push(LD.m); }
  SG.sites.push({ id: 'dama', x: G.LIGHTHOUSE.x, z: G.LIGHTHOUSE.z, r: 190, on() {}, off() { LD.m.visible = false; LD.n = 0; },
    upd(dt, d, t) { const on = G.hour < 4.5 && st.dama !== st.dia; LD.hid = Math.max(0, LD.hid - dt); const vis = on && LD.hid <= 0; LD.m.visible = vis; if (!vis) return; LD.a += dt * 0.16; const x = G.LIGHTHOUSE.x + Math.cos(LD.a) * 13, z = G.LIGHTHOUSE.z + Math.sin(LD.a) * 13; LD.m.position.set(x, G.ground(x, z) + 0.45 + Math.sin(t * 1.4) * 0.15, z); LD.m.rotation.y = Math.atan2(G.camera.position.x - x, G.camera.position.z - z); LD.m.material.color.setScalar(0.75 + 0.25 * Math.sin(t * 5) * Math.sin(t * 1.7)); const P = G.Player; if (rnd() < dt * 0.25) SG.tone(700 + rnd() * 200, 0, 1.6, 0.05 * vol(x, z, 60), 'sine', 420);
      if (Math.hypot(P.x - x, P.z - z) < 2.2) { LD.n++; LD.a += Math.PI * (0.7 + rnd() * 0.6); LD.hid = 2.5; for (let k = 0; k < 5; k++) SG.tone(900 - k * 90, k * 0.13, 0.12, 0.1, 'triangle', 760 - k * 80); for (let k = 0; k < 16; k++) SG.puff(x, P.y + 0.5 + rnd(), z, { vx: rnd() * 4 - 2, vz: rnd() * 4 - 2, vy: 1, s0: 0.5, s1: 1.6, t: 1.4, a: 0.5, c: '#a8d8ff', fl: 1 }); if (LD.n >= 3) { st.dama = st.dia; LD.n = 0; SG.save(); G.addMoney(3131); G.Health.heal(100); G.Health.giveArmor(100); SG.win(); G.toast('A DAMA DO FAROL TE ABENÇOOU! +$3.131', 3.5); } else SG.fala('DAMA DO FAROL: ' + (LD.n === 1 ? 'Me procure… do outro lado…' : 'Só mais uma vez… se tiver coragem…'), 4, '#a8d8ff'); } } });

  // ==================================================================== module
  G.register({
    name: 'segredos', label: 'Guardando segredos…',
    init() { if (!DS.mat.vc) return (SG.off = true); mats(); buildRing(); buildSmoke(); buildInt(); buildSigns(); hookAct(); for (const f of [z31Init, fogInit, ovniInit, etInit, patoInit, damaInit]) { try { f(); } catch (e) { console.error('[segredos]', e); } } G.mods.push({ name: 'segredosFim', update() { if (cur && SG.frame - cur.f < 1 && !G.travelling) G.actLabel = cur.label; drawPanel(); jetBody(); } }); },
    update(dt, t) {
      if (SG.off || !G.Player || !G.Player.c) return; SG.frame++; const o = obj(), c = G.camera; { const q = G.inp; SG.pulo = q.jump; SG.mov = Math.hypot(q.mx, q.my); if (SG.busy) { q.jump = q.run = false; q.mx = q.my = 0; } for (const f of SG.antes) f(dt); } updDay(); if (subT > 0) { subT -= dt; if (subT <= 0) sub.style.opacity = 0; }
      pmx.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); fr.setFromProjectionMatrix(pmx);
      for (const s of SG.sites) { const dx = Math.abs(s.x - o.x), dz = Math.abs(s.z - o.z), lim = s.r + (s.ativo ? 25 : 0), d = dx > lim || dz > lim ? 1e9 : Math.hypot(dx, dz), on = d < lim; if (on !== !!s.ativo) { s.ativo = on; (on ? s.on : s.off).call(s); } try { if (on) s.upd(dt, d, t); if (s.sempre) s.sempre(dt, t); } catch (e) { if (!s.err) { s.err = 1; console.error('[site ' + s.id + ']', e); } } }
      updPowers(dt); updETs(dt, t); updMarks(t); updSmoke(dt);
    },
  });
})();

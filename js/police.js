// ============================================================================
// SOLMAR CITY — police.js (lead file; wanted logic + cop behaviour by Agente Combate)
// GTA-like wanted level (1-5 stars):
//   * events have a minimum level, a small increment and a per-event cooldown, so
//     one run-over pedestrian = 1 star; stars only climb with escalation (shooting,
//     hurting/killing, attacking cops, long pursuits). G.crime(n, kind, info).
//   * cruisers chase you; when you stop they brake 8-15 m away at an angle (no
//     ramming), officers open the doors, get out, draw and aim, and give the
//     warnings (audio/cop1..cop4 + subtitles):
//       "Polícia! Desce do carro agora! Mão na cabeça!" → "Cidadão, eu não vou
//       falar de novo!" → "Cidadão, eu não vou repetir! Se rende!" →
//       "Três... dois... um... Abram fogo!" → they shoot (real hitscan).
//   * surrender (SE RENDER button / X key, or get out and stay still with hands up
//     during the warnings) → they walk up and arrest you (PRESO!).
//   * drive off → officers run back to the cruiser and the chase resumes; on foot
//     they chase you on foot and shoot. At 3+ stars they also shoot from the cars;
//     at 4+ stars officers carry ParaFAL rifles.
// API: G.crime, G.clearWanted, G.wantedLevel(), G.Police {officers, cruisers,
//      surrender(), provoke(), arresting}
// Needs combat.js loaded before this file.
// ============================================================================
(function () {
  const G = window.G, T = G.T;
  const QS = new URLSearchParams(location.search);
  const TEST = QS.get('combattest'), FTEST = QS.get('forcatest');
  let heat = 0, stars = 0, cool = 0, flash = 0, chaseT = 0, sightT = 0, seen = false;
  const last = {}, cops = [];
  const now = () => G.clock || 0;

  // ------------------------------------------------------------------ wanted rules
  // min: level this crime puts you at (at least) · add: extra heat · cd: seconds the same kind is ignored
  const RULES = {
    runover: { cd: 2.5, min: 1, add: 0.25 },
    crash: { cd: 3, min: 0, add: 0.04, onlyWanted: true },
    furto: { cd: 4, min: 1, add: 0.15, witness: 1.6 },
    carjack: { cd: 6, min: 1, add: 0.1, witness: 0.55 },
    ramcop: { cd: 3, min: 1, add: 0.3 },
    fight: { cd: 4, min: 1, add: 0.1, witness: 0.35 },
    shoot: { cd: 5, min: 1, add: 0.05, witness: 0 },
    hurt: { cd: 1.2, min: 1, add: 0.2 },
    kill: { cd: 0.8, min: 1, add: 0.34 },
    hitcop: { cd: 1.5, min: 2, add: 0.25 },
    shootcop: { cd: 1.2, min: 2, add: 0.3 },
    killcop: { cd: 0.5, min: 3, add: 0.35 },
    resist: { cd: 12, min: 0, add: 0.3, onlyWanted: true },
    explosion: { cd: 2, min: 2, add: 0.3 },
  };
  // crimes nobody from the police saw are reported by witnesses (peds in sight) after a few seconds
  const pending = []; let sinceStar = 0; // the first cruiser needs time to get there
  function witnessCount(x, z, r) {
    let n = 0; if (!G.peds) return 0;
    for (const p of G.peds) { if (p.mode === 'off' || p.dead) continue; const d = Math.hypot(p.x - x, p.z - z); if (d < r && (d < 12 || G.rayCols(p.x, 1.6, p.z, x, 1.4, z) > 0.97)) n++; }
    return n;
  }
  function applyCrime(R, kind) {
    const before = Math.floor(heat);
    heat = Math.min(5.99, Math.max(heat, R.min) + R.add); cool = 0;
    if (Math.floor(heat) > before) {
      const s2 = Math.floor(heat);
      G.toast(s2 === 1 ? 'A polícia tá na sua cola!' : s2 >= 4 ? 'PROCURADO: ' + s2 + ' ESTRELAS — reforço pesado!' : s2 === 3 ? 'PROCURADO: 3 estrelas — reforço a caminho!' : 'PROCURADO: ' + s2 + ' estrelas', 1.8);
    }
    stars = Math.floor(heat); G.wanted = stars; void kind;
  }
  function copNear(r) {
    const P = G.Player, o = P.vehicle || P;
    for (const v of cops) if (!v.hidden && Math.hypot(v.x - o.x, v.z - o.z) < r) return true;
    for (const c of OFF) if (c.active && !c.dead && Math.hypot(c.x - o.x, c.z - o.z) < r) return true;
    return false;
  }
  G.crime = (n, kind, info) => {
    if (!kind) kind = n >= 1 ? 'runover' : n >= 0.5 ? 'carjack' : 'crash'; // legacy calls from vehicles.js
    const R = RULES[kind] || { cd: 2, min: 0, add: n * 0.3 };
    const t = now();
    if (last[kind] != null && t - last[kind] < R.cd) { if (stars) cool = 0; return; }
    last[kind] = t;
    if (R.onlyWanted && !stars) return;
    // police already involved (wanted, or a cop sees it) → immediate. Otherwise witnesses call 190.
    const Pp = G.Player, po = Pp.vehicle || Pp;
    if (stars || copNear(kind === 'shoot' || kind === 'explosion' ? 120 : 75)) { applyCrime(R, kind); return; }
    const wit = Math.max((info && info.wit) || 0, witnessCount(po.x, po.z, kind === 'shoot' || kind === 'explosion' ? 60 : 35));
    const chance = wit > 0 ? Math.min(1, 0.55 + wit * 0.15) : R.witness != null ? R.witness * 0.5 : 0.5; // the victim may call it in too
    if (Math.random() > chance) return;
    pending.push({ R, kind, t: t + (/shoot|explosion|kill/.test(kind) ? 9 : 15) + Math.random() * 11 / Math.max(1, wit * 0.7), x: po.x, z: po.z });
  };
  // forca.js keeps the level at h while the player stands in a restricted area (the search never cools down there)
  const manter = (h) => { cool = 0; const o = G.Player.vehicle || G.Player; LKP.x = o.x; LKP.z = o.z; LKP.set = true; LKP.t = now(); if (heat < h) { heat = h; stars = Math.floor(h); G.wanted = stars; drawStars(); } };
  G.clearWanted = () => { heat = 0; stars = 0; cool = 0; chaseT = 0; pending.length = 0; G.wanted = 0; drawStars(); };
  G.wanted = 0;
  G.wantedLevel = () => stars;

  // ------------------------------------------------------------------ HUD
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:calc(max(8px,env(safe-area-inset-top)) + 24px);z-index:11;pointer-events:none;font:30px/1 Anton,sans-serif;letter-spacing:4px;text-shadow:0 2px 4px #000;display:none';
  document.body.appendChild(box);
  function drawStars() { box.style.display = stars ? 'block' : 'none'; let h = ''; for (let i = 0; i < 5; i++) h += `<span style="color:${i < stars ? '#ffd23f' : 'rgba(255,255,255,.25)'}">★</span>`; box.innerHTML = h; box.style.opacity = !seen && stars && Math.floor(G.clock * 3) % 2 ? 0.45 : 1; }
  const sub = document.createElement('div');
  sub.style.cssText = 'position:fixed;left:50%;bottom:max(104px,calc(env(safe-area-inset-bottom) + 104px));transform:translateX(-50%);z-index:13;pointer-events:none;font:700 20px "Barlow Condensed",sans-serif;color:#fff;background:rgba(5,12,32,.72);border-left:4px solid #2d5bd1;padding:6px 14px;border-radius:8px;opacity:0;transition:opacity .2s;white-space:nowrap;max-width:94vw;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 2px #000';
  document.body.appendChild(sub);
  const subCss = document.createElement('style'); subCss.textContent = '@media (max-height:560px){#copSub{font-size:15px!important;bottom:max(56px,calc(env(safe-area-inset-bottom) + 56px))!important}}'; document.head.appendChild(subCss); sub.id = 'copSub';
  let subT = 0;
  const say = (txt, dur) => { sub.innerHTML = '<b style="color:#7fa6ff">POLICIAL:</b> ' + txt; sub.style.opacity = 1; subT = dur; };
  const busted = document.createElement('div');
  busted.style.cssText = 'position:fixed;inset:0;z-index:30;display:none;place-items:center;background:radial-gradient(circle,rgba(0,20,70,.3),rgba(0,0,0,.8));pointer-events:none;font:clamp(48px,11vw,110px) Anton,sans-serif;color:#3d7bff;text-shadow:0 4px 0 #000,0 0 30px rgba(60,120,255,.5);letter-spacing:3px';
  busted.textContent = 'PRESO!'; document.body.appendChild(busted);

  // ------------------------------------------------------------------ voice lines
  const LINES = { cop1: 'Polícia! Desce do carro agora! Mão na cabeça!', cop2: 'Cidadão, eu não vou falar de novo!', cop3: 'Cidadão, eu não vou repetir! Se rende!', cop4: 'Três... dois... um... Abram fogo!' };
  const vbuf = {}; let vload = false;
  async function loadVoices() { if (vload || !G.AC) return; vload = true; for (const id in LINES) { try { const r = await fetch('audio/' + id + '.mp3'); vbuf[id] = await G.AC.decodeAudioData(await r.arrayBuffer()); } catch (e) { console.warn('cop voice', id, e); } } }
  function playLine(id, o) {
    const b = vbuf[id], dur = b ? b.duration : 2.6;
    say(LINES[id], dur + 0.6);
    if (b && G.AC) {
      const P = G.Player, d = o ? Math.hypot(o.x - P.x, o.z - P.z) : 5;
      const src = G.AC.createBufferSource(), g = G.AC.createGain(), f = G.AC.createBiquadFilter();
      src.buffer = b; f.type = 'highpass'; f.frequency.value = 180; g.gain.value = Math.max(0.55, 1.6 - d * 0.035) * 1.25;
      src.connect(f); f.connect(g); g.connect(G.voiceOut || G.sfxOut || G.AC.destination); src.start();
    }
    return dur;
  }
  const enc = { on: false, i: 0, next: 0, fire: false, seq: null };
  function provoke() { if (enc.on || OFF.some((o) => o.active && !o.inCar && !o.dead)) { if (!enc.fire) { enc.fire = true; if (enc.i < 4 && Math.random() < 0.7 && !enc.saidFire) { enc.saidFire = true; playLine('cop4', speaker()); } } } }
  const speaker = () => OFF.find((o) => o.active && !o.inCar && !o.dead) || null;

  // ------------------------------------------------------------------ forces (Agente Força)
  // pm: Polícia Militar · civil: Polícia Civil · prf: Polícia Rodoviária Federal (serra / outside the city)
  // tat: patrulha tática, 3 men with rifles (3★+) · swat: GTS, Grupo Tático Solmar, shields and rifles out of the back of
  // an armoured van (4★+) · army: Exército (5★, soldiers off the back of a truck + tanks/helis in military.js).
  // malha: own vehicle model, drawn by forca.js
  const FORCES = {
    pm: { car: '#eef0f2', stripe: '#24407e', txt: '#1b2f63', row: 0, bar: true, crew: 2 },
    civil: { car: '#1c1e22', stripe: '#b8962e', txt: '#f2f2f2', row: 1, bar: true, crew: 2 },
    prf: { car: '#f4f5f6', stripe: '#f2c230', txt: '#1f3f8f', row: 2, bar: true, crew: 2 },
    swat: { car: '#16181b', stripe: '#3d4148', txt: '#e8e8e8', row: 3, bar: true, crew: 4, type: 1, hp: 170, malha: 'blindado' },
    army: { car: '#4b5434', stripe: '#323823', txt: '#e6e2c8', row: 4, bar: false, crew: 5, type: 6, hp: 140, malha: 'caminhao' },
    tat: { car: '#2b2f36', stripe: '#c9a227', txt: '#f2f2f2', row: 5, bar: true, crew: 3, type: 6, hp: 120 },
  };
  const SKIN_TONES = ['#ffffff', '#f7dcc6', '#ecc3a0', '#d9a77f', '#bf8a62', '#a06a45', '#7d4f32', '#5e3a24', '#45291a'];
  const HAIR_TONES = ['#1a120c', '#2a1a10', '#3b2a1c', '#151515', '#5a3c24', '#7a5a3a', '#2e2620'];

  // ------------------------------------------------------------------ officers (pooled skinned humans)
  const OFF = [], NMEN = 12, NWOMEN = 3, MAXOFF = NMEN + NWOMEN;
  let doorGeo = null, UNI = null, GEAR = null, vestGeoL = null, labelTex = null, shieldGeo = null, shieldMat = null, womanBaseMat = null;
  const _c1 = new T.Color();
  function smallTex(big) { // drawAtlas makes 1152² canvases: keep a 576² copy (phone memory)
    const c = G.cv(576, 576), g = c.getContext('2d'); g.drawImage(big.image, 0, 0, 576, 576); big.dispose();
    const t = new T.CanvasTexture(c); t.flipY = false; t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t;
  }
  function camoAtlas(o) { // drawAtlas + woodland camo multiplied over the shirt and trousers cells
    const big = G.People.drawAtlas(o), cv = big.image, g = cv.getContext('2d'), C = cv.width / 3;
    const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
    g.save(); g.globalCompositeOperation = 'multiply';
    for (const cell of [1, 2]) {
      const x0 = (cell % 3) * C, y0 = ((cell / 3) | 0) * C;
      g.save(); g.beginPath(); g.rect(x0, y0, C, C); g.clip();
      g.fillStyle = '#8b9465'; g.fillRect(x0, y0, C, C);
      for (const col of ['#5f6b3e', '#3f4a2a', '#2a2a1e', '#8a7a52']) { g.fillStyle = col; for (let i = 0; i < 26; i++) { const x = x0 + rnd() * C, y = y0 + rnd() * C, r = 8 + rnd() * 26; g.beginPath(); g.ellipse(x, y, r * (1 + rnd()), r * (0.5 + rnd() * 0.5), rnd() * 3, 0, 7); g.fill(); } }
      g.restore();
    }
    g.restore();
    return big;
  }
  function textAtlas(rows, h = 64) { // white text on transparent, one row per entry, 8 rows (flipY: row r = v r/8..(r+1)/8)
    const W = 512, c = G.cv(W, h * 8), g = c.getContext('2d');
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    rows.forEach((t, r) => { const y = (7 - r) * h + h / 2; let fs = h * 0.78; g.font = `bold ${fs}px Anton, "Arial Black", sans-serif`; while (g.measureText(t).width > W * 0.94 && fs > 10) { fs -= 2; g.font = `bold ${fs}px Anton, "Arial Black", sans-serif`; } g.fillText(t, W / 2, y + 2); });
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t;
  }
  function buildOfficerAssets() {
    // headgear (local to the head bone, metres)
    const part = (P, g, c) => P.push(G.colorize(g, c));
    const cap = (crown, band, brim, badge) => {
      const P = [];
      const cr = new T.CylinderGeometry(0.112, 0.1, 0.085, 16); cr.translate(0, 0.17, 0); part(P, cr, crown);
      const bd = new T.CylinderGeometry(0.103, 0.103, 0.026, 16); bd.translate(0, 0.138, 0); part(P, bd, band);
      const bm = new T.BoxGeometry(0.17, 0.012, 0.085); bm.rotateX(0.22); bm.translate(0, 0.133, 0.115); part(P, bm, brim);
      const bg = new T.BoxGeometry(0.034, 0.04, 0.008); bg.translate(0, 0.17, 0.113); part(P, bg, badge);
      return G.merge(P);
    };
    const beret = (c) => { const P = []; const b = new T.SphereGeometry(0.118, 14, 8); b.scale(1.05, 0.36, 1.08); b.rotateZ(-0.18); b.translate(-0.012, 0.172, -0.005); part(P, b, c); const r = new T.TorusGeometry(0.102, 0.012, 5, 18); r.rotateX(Math.PI / 2); r.translate(0, 0.152, 0); part(P, r, '#111'); const bg = new T.BoxGeometry(0.03, 0.035, 0.008); bg.translate(0.05, 0.17, 0.1); part(P, bg, '#d9b13a'); return G.merge(P); };
    const helmet = (c, visor) => {
      const P = []; const h = new T.SphereGeometry(0.138, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56); h.scale(1, 0.95, 1.08); h.translate(0, 0.095, -0.004); part(P, h, c);
      const rim = new T.TorusGeometry(0.133, 0.011, 5, 20); rim.rotateX(Math.PI / 2); rim.scale(1, 1, 1.08); rim.translate(0, 0.085, -0.004); part(P, rim, c);
      if (visor) { const v = new T.BoxGeometry(0.17, 0.05, 0.02); v.translate(0, 0.095, 0.142); part(P, v, '#0a0d12'); const s = new T.BoxGeometry(0.2, 0.012, 0.012); s.translate(0, 0.095, 0.15); part(P, s, '#222'); }
      else { const n = new T.BoxGeometry(0.05, 0.03, 0.03); n.translate(0, 0.16, 0.13); part(P, n, '#1f2317'); const st = new T.BoxGeometry(0.29, 0.016, 0.012); st.translate(0, 0.02, 0.0); part(P, st, '#2a2a20'); }
      return G.merge(P);
    };
    GEAR = { pmCap: cap('#1b2540', '#0c0f18', '#0a0a0a', '#d9b13a'), pmBeret: beret('#1b1f2c'), civCap: cap('#141414', '#141414', '#0a0a0a', '#c9a227'), prfCap: cap('#24304f', '#d8b52a', '#0a0a0a', '#d9b13a'), swatHelm: helmet('#1b1c1e', true), armyHelm: helmet('#4d5636', false) };
    // vest: light vertex colours, tinted per force by the material colour
    const P = [], bx = (w, h, d, x, y, z, c) => { const g = new T.BoxGeometry(w, h, d); g.translate(x, y, z); P.push(G.colorize(g, c)); };
    bx(0.37, 0.43, 0.06, 0, 0, 0.115, '#ffffff'); bx(0.37, 0.43, 0.06, 0, 0, -0.115, '#ffffff');
    bx(0.06, 0.3, 0.2, 0.185, -0.04, 0, '#d8d8d8'); bx(0.06, 0.3, 0.2, -0.185, -0.04, 0, '#d8d8d8');
    bx(0.07, 0.04, 0.29, 0.11, 0.22, 0, '#cfcfcf'); bx(0.07, 0.04, 0.29, -0.11, 0.22, 0, '#cfcfcf');
    bx(0.1, 0.09, 0.04, -0.1, -0.12, 0.155, '#9a9a9a'); bx(0.1, 0.09, 0.04, 0, -0.12, 0.155, '#9a9a9a'); bx(0.1, 0.09, 0.04, 0.1, -0.12, 0.155, '#9a9a9a');
    bx(0.38, 0.03, 0.25, 0, -0.06, 0, '#e8e8e8'); // reflective band (visible on the PRF vest)
    vestGeoL = G.merge(P);
    { // taper towards the waist + slight chest curve (less boxy)
      const pa = vestGeoL.attributes.position;
      for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i), k = G.clamp((y + 0.22) / 0.44, 0, 1); pa.setXYZ(i, x * (0.84 + 0.16 * k), y, z * (0.9 + 0.1 * k) * (1 - 0.25 * Math.pow(Math.abs(x) / 0.21, 2) * 0.3)); }
      vestGeoL.computeVertexNormals();
    }
    labelTex = textAtlas(['POLÍCIA', 'POLÍCIA CIVIL', 'PRF', 'GTS', 'EXÉRCITO'], 64);
    // ballistic shield (GTS): front plate with viewport + POLÍCIA band
    const S = [], sb = (w, h, d, x, y, z, c) => { const g = new T.BoxGeometry(w, h, d); g.translate(x, y, z); S.push(G.colorize(g, c)); };
    sb(0.56, 1.0, 0.035, 0, 0, 0, '#202326'); sb(0.3, 0.09, 0.04, 0, 0.3, 0.004, '#9fc4e6'); sb(0.5, 0.08, 0.04, 0, -0.02, 0.004, '#e8e8e8'); sb(0.58, 0.03, 0.05, 0, 0.5, 0, '#111'); sb(0.58, 0.03, 0.05, 0, -0.5, 0, '#111');
    shieldGeo = G.merge(S); shieldMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35 });
    const D = [], db = (w, h, d, x, y, z, c) => { const g = new T.BoxGeometry(w, h, d); g.translate(x, y, z); D.push(G.colorize(g, c)); };
    db(0.07, 0.6, 1.06, 0, -0.08, -0.53, '#ffffff'); db(0.075, 0.1, 1.06, 0, 0.02, -0.53, '#7f8aa8'); db(0.05, 0.42, 0.88, 0, 0.43, -0.5, '#0a0f14'); db(0.06, 0.05, 1.0, 0, 0.66, -0.5, '#e8e8e8');
    doorGeo = G.merge(D);
  }
  // per-officer body material: shared uniform atlas + skin / hair tint uniforms (one shader program for all)
  const _ws = new T.Vector3();
  function attach(bone, mesh, ox, oy, oz) { // child of a bone, cancelling the bone's world scale (Michelle bones are 0.01)
    bone.updateMatrixWorld(true); bone.getWorldScale(_ws); const k = 1 / (_ws.x || 1);
    mesh.scale.setScalar(k); mesh.position.set(ox * k, oy * k, oz * k); bone.add(mesh);
  }
  function makeOfficer(k, kind) {
    const c = G.People.makeChar(kind, k, { set: kind === 'woman' ? 'pmwoman' : 'pm' });
    const o = { k, kind, c, wid: 'glock', active: false, inCar: true, dead: false, hp: 100, x: 0, y: 0, z: 0, h: 0, sc: 1, st: 'off', car: null, side: 1, sz: -0.25, hz: 0.95, t: 0, cd: 1, burst: 0, hostile: false, flinch: 0, fall: null, deadT: 0, force: 'pm', flank: 0 };
    c.root.visible = false; c.root.updateMatrixWorld(true);
    const R = G.Combat.rig(c);
    o.gearMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.1 });
    o.gear = new T.Mesh(GEAR.pmCap, o.gearMat); o.gear.castShadow = true; o.gear.frustumCulled = false;
    if (R.head) attach(R.head, o.gear, 0, kind === 'woman' ? 0.045 : 0, kind === 'woman' ? -0.005 : 0);
    // vest + label (front and back)
    o.vestMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.05 });
    o.vest = new T.Mesh(vestGeoL, o.vestMat); o.vest.castShadow = true; o.vest.frustumCulled = false;
    const lt = labelTex.clone(); lt.needsUpdate = true; lt.repeat.set(1, 1 / 8);
    o.labelMat = new T.MeshStandardMaterial({ map: lt, transparent: true, alphaTest: 0.35, roughness: 0.7, depthWrite: false });
    const lg = G.merge([(() => { const p = new T.PlaneGeometry(0.3, 0.075); p.rotateY(Math.PI); p.translate(0, 0.09, -0.147); return p; })(), (() => { const p = new T.PlaneGeometry(0.2, 0.05); p.translate(0, 0.13, 0.147); return p; })()]);
    o.label = new T.Mesh(lg, o.labelMat); o.label.frustumCulled = false; o.vest.add(o.label);
    if (R.sp2) attach(R.sp2, o.vest, 0, -0.16, 0.015);
    if (kind === 'woman') { o.vest.scale.multiplyScalar(0.8); o.vest.position.z += 0.01 * o.vest.scale.x / 0.8; }
    o.shield = new T.Mesh(shieldGeo, shieldMat); o.shield.visible = false; o.shield.castShadow = true; o.shield.frustumCulled = false; G.scene.add(o.shield); G.noReflect.push(o.shield);
    o.guns = { glock: G.Combat.makeGun('glock'), parafal: G.Combat.makeGun('parafal'), boito: G.Combat.makeGun('boito') };
    o.doorMat = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.08 });
    o.door = new T.Mesh(doorGeo, o.doorMat); o.door.visible = false; o.door.castShadow = true; G.scene.add(o.door); G.noReflect.push(o.door);
    o.damage = (dmg, dir, src, head) => damageOfficer(o, dmg, dir, src, head);
    return o;
  }
  let dressN = 0, warmN = 0;
  // put the right uniform on a pooled body
  function dress(o, force) {
    const n = dressN++, F = FORCES[force]; o.force = force;
    const set = o.kind === 'woman' ? (force === 'civil' ? 'woman' : 'pmwoman') : force;
    G.People.dress(o.c, G.Bodies.pick(G.Bodies.SETS[set] ? set : 'pm', n)); o.gear.visible = o.vest.visible = false;
    if (force === 'civil' && o.kind === 'woman') o.vest.visible = true;
    o.doorMat.color.set(F.car);
    o.hpMax = F.hp || 100;
  }
  const lw = (v, lx, lz) => { const c = Math.cos(v.h), s = Math.sin(v.h); return [v.x + lx * c + lz * s, v.z - lx * s + lz * c]; };
  // seats: front pair exits by the front doors, 3rd/4th by the rear doors
  const SEATS = [[1, -0.25, 0.95], [-1, -0.25, 0.95], [1, -1.35, -0.15], [-1, -1.35, -0.15]];
  // vans and trucks: two files out of the back · [side, order]
  const TRAS = [[1, 0], [1, 1], [-1, 1], [-1, 0], [1, 2]], PISO = { blindado: 0.72, caminhao: 1.1 };
  function deploy(v) {
    const force = v.force || 'pm', F = FORCES[force];
    const men = OFF.filter((o) => !o.active && o.kind === 'man'), women = OFF.filter((o) => !o.active && o.kind === 'woman');
    const heavy = force === 'swat' || force === 'army', vaga = G.Forca ? G.Forca.vagas() : 9; if (vaga < 1) return 0;
    const want = Math.min(vaga, F.crew > 2 ? F.crew : stars >= 2 || Math.random() < 0.55 ? 2 : 1);
    const picked = [];
    for (let i = 0; i < want; i++) {
      let o = null;
      if (F.crew < 3 && women.length && (Math.random() < 0.35 || !men.length)) o = women.shift(); else if (men.length) o = men.shift();
      if (!o) break; picked.push(o);
    }
    if (!picked.length) return 0;
    picked.forEach((o, i) => {
      dress(o, force);
      const S = SEATS[i] || SEATS[0]; o.side = S[0]; o.sz = S[1]; o.hz = S[2]; o.seat = i; o.tras = v.malha ? TRAS[i] : null; o.piso = 0; o.lider = null; if (o.tras) o.side = o.tras[0];
      o.active = true; o.inCar = false; o.dead = false; o.hp = o.hpMax; o.fall = null; o.car = v; o.st = 'exit'; o.t = o.tras ? -0.7 - o.tras[1] * 0.75 - (o.side < 0 ? 0.3 : 0) : -i * 0.25;
      o.flank = F.crew > 2 ? [0, 1, -1, 0, 1][i] * (8 + Math.random() * 4) : 0; o.formT = force === 'swat' ? 16 : 0; if (force === 'swat' && (i === 1 || i === 2)) o.lider = i === 1 ? picked[0] : picked[3] || picked[0];
      o.hasShield = force === 'swat' && (i === 0 || i === 3);
      o.wid = o.hasShield ? 'glock' : heavy ? (force === 'swat' && i === 2 ? 'boito' : 'parafal') : force === 'tat' || stars >= 4 || (stars >= 3 && i === 1) ? 'parafal' : 'glock';
      o.cd = 0.4 + Math.random() * 0.6; o.burst = 0; o.deadT = 0; o.flinch = 0; o.arrestT = 0;
      const [x, z] = lw(v, o.side * 0.45, o.sz); o.x = x; o.z = z; o.y = G.ground(x, z); o.h = v.h + o.side * Math.PI / 2;
      o.c.root.visible = true; o.c.root.rotation.x = 0; o.c.w = { idle: 1 };
      G.sfx.play('door', 0.7);
    });
    return picked.length;
  }
  function hideOfficer(o) { o.tac = null; o.active = false; o.inCar = true; o.st = 'off'; o.c.root.visible = false; o.shield.visible = false; for (const k in o.guns) o.guns[k].visible = false; o.door.visible = false; o.doorK = 0; o.car = null; o.fall = null; }
  function damageOfficer(o, dmg, dir, src, head) {
    if (o.dead || !o.active || G.Ator && G.Ator.lei(src)) return; // no harm from their own side
    // ballistic shield stops what comes from the front (not explosions, not the head)
    if (o.hasShield && !o.fall && !head && dmg < 120 && (dir.x * Math.sin(o.h) + dir.z * Math.cos(o.h)) < -0.45) {
      const p = new T.Vector3(o.x + Math.sin(o.h) * 0.5, o.y + 1.0, o.z + Math.cos(o.h) * 0.5);
      G.Combat.sparks(p, 6, new T.Vector3(-dir.x, 0.3, -dir.z), '#ffd080', 3); G.Combat.sound('metal', p.x, p.y, p.z, 0.9);
      if (src === 'player') { G.crime(0.3, 'shootcop'); provoke(); }
      return;
    }
    if (!head && (o.force === 'swat' || o.force === 'army')) dmg *= 0.6; // heavy plates
    o.hp -= dmg; o.flinch = 0.25;
    const byP = src === 'player';
    if (byP) { G.crime(0.3, 'shootcop'); provoke(); }
    if (o.hp <= 0) {
      o.dead = true; o.st = 'dead'; o.deadT = 0;
      G.People.startFall(o, dir.x * 3, dir.z * 3); o.fall.lie = 1e9; o.fall.vy = 1;
      for (const k in o.guns) o.guns[k].visible = false; o.shield.visible = false;
      G.Combat.dropGun(o.wid, o.x + dir.x * 0.8, o.z + dir.z * 0.8);
      if (byP || src === 'car') G.crime(0.6, 'killcop');
    } else if (dmg >= 40 && !o.fall) { G.People.startFall(o, dir.x * 2.5, dir.z * 2.5); o.fall.lie = 1.2; }
  }
  // ------------------------------------------------------------------ surrender / arrest
  const ARREST = { on: false, t: 0, x: 0, z: 0 };
  let ultima = -99, stillT = 0, provokeAimT = 0, lastVeh, rbT = 20;
  function canSurrender() {
    const P = G.Player; if (!stars || stars > 3 || P.vehicle || P.swim || ARREST.on || (G.Health && G.Health.dead)) return false;
    return OFF.some((o) => o.active && !o.dead && !o.inCar && o.st !== 'return' && o.st !== 'enter' && Math.hypot(o.x - P.x, o.z - P.z) < 28);
  }
  function surrender() {
    if (!canSurrender()) return;
    const P = G.Player; P.handsUp = true; ARREST.on = true; ARREST.t = 0; ARREST.x = P.x; ARREST.z = P.z; enc.fire = false; enc.i = 9; G.Police.arresting = true;
    G.toast('Você se rendeu', 1.6);
    let best = null, bd = 1e9; for (const o of OFF) if (o.active && !o.dead && !o.inCar) { const d = Math.hypot(o.x - P.x, o.z - P.z); if (d < bd) { bd = d; best = o; } }
    for (const o of OFF) if (o.active && !o.dead && !o.inCar) o.st = o === best ? 'arrest' : 'cover';
  }
  setTimeout(() => { if (G.Police) G.Police._prender = () => doBust(); }, 0);
  function doBust() {
    const P = G.Player;
    const fine = Math.min(5000, Math.round(G.money * 0.15)); G.money -= fine; G.refreshMoney && G.refreshMoney();
    busted.style.display = 'grid'; G.shake(0.3);
    setTimeout(() => { busted.style.display = 'none'; G.toast(fine ? `Fiança paga: $${fine}` : 'Liberado pela delegacia', 2.6); }, 2600); /* booked and released: he walks out of the police station */ setTimeout(() => { const D = G.DEST && (G.DEST.delegacia || G.DEST.policia); if (D && G.travel && !P.vehicle && !(G.Health && G.Health.dead) && Math.hypot(D[0] - P.x, D[1] - P.z) > 40) G.travel(D[0], D[1], null, true); }, 1500); G.Police._presos = (G.Police._presos || 0) + 1;
    heat = 0; stars = 0; cool = 0; chaseT = 0; pending.length = 0; G.wanted = 0; drawStars();
    P.handsUp = false; ARREST.on = false; G.Police.arresting = false;
    for (const o of OFF) if (o.active && !o.dead) o.st = 'return';
  }

  // ------------------------------------------------------------------ cruiser driving
  // pursuit AI → [throttle, steer, handbrake, nitro]
  G.policeDrive = (v, dt) => {
    if (v.ps === 'stopped' || v.ps === 'wait' || v.ps === 'vazia') return [0, 0, true, false];
    if (v.ps === 'approach') return approachDrive(v, dt);
    const P = G.Player, po = P.vehicle || P;
    // lost sight → drive to the last known position, then search the area around it
    const rz = G.Forca ? G.Forca.rota(v) : null, o = rz || (seen || !LKP.set ? po : searchPoint(v)); // rz: way through the gate of a walled area
    let tx = o.x + (o.vx || 0) * 0.7, tz = o.z + (o.vz || 0) * 0.7;
    // boxing: alternate cruisers aim for the left / right flank of a fleeing car
    if (seen && P.vehicle && v.box) { const d0 = Math.hypot(o.x - v.x, o.z - v.z); if (d0 < 30 && d0 > 8) { tx += -Math.cos(P.vehicle.h) * v.box * 3.2; tz += Math.sin(P.vehicle.h) * v.box * 3.2; } }
    const dP = Math.hypot(tx - v.x, tz - v.z);
    const inCity = (x, z) => x > G.X0 - 30 && x < G.XMAX + 30 && z > G.Z0 - 30 && z < G.ZMAX + 30;
    const nav = !(rz && rz.reto) && G.World && G.World.nova && dP > 38 ? G.navNext(v, o.x, o.z) : null; if (nav) { tx = nav[0]; tz = nav[1]; v.wp = null; }
    else if (dP > 65 && !rz && inCity(v.x, v.z)) { // follow the street grid: intersection to intersection towards the player
      const ni = (x) => G.clamp(Math.round((x - G.X0) / G.S), 0, G.NX - 1), nj = (z) => G.clamp(Math.round((z - G.Z0) / G.S), 0, G.NZ - 1);
      const pi = ni(o.x), pj = nj(o.z);
      if (!v.wp || Math.hypot(v.wp[0] - v.x, v.wp[1] - v.z) < 13) {
        const ci = ni(v.x), cj = nj(v.z), cx = G.X0 + ci * G.S, cz = G.Z0 + cj * G.S;
        if (Math.hypot(cx - v.x, cz - v.z) > 14) v.wp = [cx, cz];
        else { let a = ci, b = cj; if (Math.abs(pi - ci) >= Math.abs(pj - cj) && pi !== ci) a += Math.sign(pi - ci); else if (pj !== cj) b += Math.sign(pj - cj); v.wp = [G.X0 + a * G.S, G.Z0 + b * G.S]; }
      }
      tx = v.wp[0]; tz = v.wp[1];
    } else v.wp = null;
    const dx = tx - v.x, dz = tz - v.z, d = dP;
    const diff = G.angD(v.h, Math.atan2(dx, dz));
    v.stuckT = Math.abs(v.vf) < 1.5 && d > 8 ? (v.stuckT || 0) + dt : 0;
    if (v.stuckT > 1.6) v.backT = 1.2;
    if (v.backT > 0) { v.backT -= dt; return [-1, G.clamp(diff * 2, -1, 1), false, false]; }
    const steer = G.clamp(-diff * 2.2, -1, 1);
    // never ram a target that is (almost) stopped: ease off when close and the player is slow
    const tSpd = P.vehicle ? Math.abs(P.vehicle.vf || 0) : Math.hypot(P.vx || 0, P.vz || 0);
    if (d < 16 && tSpd < 5 && !(rz && !rz.fim)) return [v.vf > 2 ? -1 : 0, steer, v.vf < 3, false];
    if (rz && rz.reto && v.zg === 1 && v.vf > 13) return [-1, steer, false, false]; // inside a yard
    if (nav && v.vf > v.navV) return [v.vf > v.navV + 3 ? -1 : 0, steer, false, false];
    const thr = d < 6 ? 0.25 : Math.abs(diff) > 0.9 && v.vf > 11 ? 0.15 : v.wp && Math.hypot(v.wp[0] - v.x, v.wp[1] - v.z) < 30 && v.vf > 15 ? 0.3 : 1;
    return [thr, steer, !nav && Math.abs(diff) > 1.1 && v.vf > 16, !nav && d > 90];
  };
  const LKP = { x: 0, z: 0, set: false, t: 0 };
  function searchPoint(v) {
    if (!v.sp || Math.hypot(v.sp.x - v.x, v.sp.z - v.z) < 14 || now() > v.spT) {
      const first = !v.sp || v.spLkp !== LKP.t; v.spLkp = LKP.t;
      const a = Math.random() * 6.283, r = first ? 0 : 25 + Math.random() * 55;
      v.sp = { x: LKP.x + Math.sin(a) * r, z: LKP.z + Math.cos(a) * r, vx: 0, vz: 0 }; v.spT = now() + 12;
    }
    return v.sp;
  }
  function approachDrive(v, dt) {
    const P = G.Player, o = P.vehicle || P, S = v.stopAt;
    const dS = Math.hypot(S[0] - v.x, S[1] - v.z), dP = Math.hypot(o.x - v.x, o.z - v.z);
    const diff = G.angD(v.h, Math.atan2(S[0] - v.x, S[1] - v.z));
    let want = Math.min(15, dS * 0.85); if (dP < 9.5) want = 0;
    const steer = dS > 2.5 ? G.clamp(-diff * 2, -1, 1) : 0;
    let thr = 0;
    if (v.vf < want - 0.5) thr = Math.abs(diff) > 1.4 ? 0.4 : 1; else if (v.vf > want + 0.5) thr = -1;
    return [thr, steer, want === 0 && v.vf < 4, false];
  }
  function pickStop(v, idx) {
    const P = G.Player, o = P.vehicle || P;
    let dx = v.x - o.x, dz = v.z - o.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    const a = (idx % 2 ? 1 : -1) * (0.25 + 0.2 * Math.floor(idx / 2)), c = Math.cos(a), s = Math.sin(a), r = 10 + Math.random() * 3;
    return [o.x + (dx * c - dz * s) * r, o.z + (dx * s + dz * c) * r];
  }

  // ------------------------------------------------------------------ light bars
  let LR, LB; const MAXCOP = 8, M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), S = new T.Vector3(1, 1, 1), ZERO = new T.Matrix4().makeScale(0, 0, 0);
  function buildBars() {
    const half = (x) => { const g = new T.BoxGeometry(0.55, 0.14, 0.32); g.translate(x, 1.56, -0.55); return g; };
    LR = new T.InstancedMesh(half(-0.3), new T.MeshBasicMaterial({ color: 0xff2020, toneMapped: false }), MAXCOP);
    LB = new T.InstancedMesh(half(0.3), new T.MeshBasicMaterial({ color: 0x2050ff, toneMapped: false }), MAXCOP);
    for (const m of [LR, LB]) { m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.frustumCulled = false; m.userData.noCull = true; G.scene.add(m); G.noReflect.push(m); }
  }
  // liveries: side stripes + door lettering (instanced: 2 draw calls for every police vehicle)
  let LV, LT; const _lc = new T.Color();
  function buildLiveries() {
    const st = (s) => { const g = new T.BoxGeometry(0.03, 0.11, 3.9); g.translate(s * 0.915, 0.57, 0.02); return g; };
    LV = new T.InstancedMesh(G.merge([st(1), st(-1), (() => { const g = new T.BoxGeometry(1.3, 0.03, 0.5); g.translate(0, 1.47, -0.55); return g; })()]), new T.MeshStandardMaterial({ roughness: 0.4, metalness: 0.2 }), MAXCOP);
    const tx = (s) => { const g = new T.PlaneGeometry(1.9, 0.24); g.rotateY(s * Math.PI / 2); g.translate(s * 0.935, 0.77, -0.1); return g; };
    const tex = textAtlas(['POLÍCIA MILITAR', 'POLÍCIA CIVIL', 'POLÍCIA RODOVIÁRIA FEDERAL', 'GTS  ·  BLINDADO', 'EXÉRCITO', 'PATRULHA TÁTICA'], 64);
    const geo = G.merge([tx(1), tx(-1)]);
    const row = new T.InstancedBufferAttribute(new Float32Array(MAXCOP), 1); row.setUsage(T.DynamicDrawUsage); geo.setAttribute('aRow', row);
    const mt = new T.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.4, depthWrite: false, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    mt.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aRow;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvUv.y = (vUv.y + aRow) * 0.125;'); };
    mt.customProgramCacheKey = () => 'copTxt';
    LT = new T.InstancedMesh(geo, mt, MAXCOP);
    for (const m of [LV, LT]) { m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.frustumCulled = false; m.userData.noCull = true; m.castShadow = false; G.scene.add(m); G.noReflect.push(m); for (let i = 0; i < MAXCOP; i++) { m.setMatrixAt(i, ZERO); m.setColorAt(i, _lc.set('#fff')); } }
  }
  // which force answers: escalation ladder (PRF on the serra road / outside the city)
  function onHighway() { const P = G.Player, o = P.vehicle || P; return o.x < G.X0 - 60 || o.z < G.Z0 - 80 || o.z > G.ZMAX + 80 || (P.vehicle && P.vehicle.serra); }
  function forcePlan() {
    let L = stars <= 0 ? [] : stars === 1 ? ['pm', 'pm'] : stars === 2 ? ['pm', 'pm', 'pm'] : stars === 3 ? ['pm', 'tat', 'pm', 'tat'] : stars === 4 ? ['swat', 'pm', 'tat', 'swat', 'pm'] : ['army', 'swat', 'tat', 'army', 'swat', 'pm'];
    if (onHighway()) L = L.map((f) => (f === 'pm' ? 'prf' : f));
    return L;
  }
  function addCruiser(v, force) {
    force = force || 'pm'; const F = FORCES[force];
    if (!v.cop) { // remember the civilian look to give it back later
      if (G.Veh.inst && G.Veh.inst.IB.instanceColor) { G.Veh.inst.IB.getColorAt(v.k, _lc); v.prevColor = '#' + _lc.getHexString(); } else v.prevColor = '#c9cdd2';
      v.prevSc = v.sc; v.prevType = v.type;
    }
    v.force = force; if (G.Veh.setType) G.Veh.setType(v, F.type || 0); if (F.malha && G.Forca) G.Forca.vestir(v, F.malha); else v.malha = null; v.sc = F.sc ? F.sc.slice() : [1, 1, 1];
    v.cop = true; v.mode = 'police'; v.ps = 'chase'; G.Veh.recolor(v, F.car); v.shotDmg = 0; v.burnt = false; if (G.Veh.ARM) v.blindagem = G.Veh.ARM[force] || G.Veh.ARM.pol;
    v.vx = Math.sin(v.h) * v.vf; v.vz = Math.cos(v.h) * v.vf; v.air = 0; v.pg = G.smoothGround(v.x, v.z); v.reT = 0; v.dbCd = 2; v.box = cops.length % 3 === 0 ? 0 : cops.length % 2 ? 1 : -1; cops.push(v);
  }

  function releaseCruiser(v) {
    v.cop = false; v.ps = null; v.roadblock = false; v.zg = null; if (v.mode === 'police') { v.mode = 'parked'; v.touched = true; } if (v.malha) { v.force = null; return; } // forca.js gives the old look back once it is far away
    if (!v.burnt && v.prevColor) G.Veh.recolor(v, v.prevColor); if (v.prevType != null && G.Veh.setType) G.Veh.setType(v, v.prevType); if (v.prevSc) v.sc = v.prevSc; v.force = null; if (!(G.Player && G.Player.vehicle === v)) v.blindagem = undefined;
  }

  // ------------------------------------------------------------------ officer update
  const _dir = new T.Vector3(), _mz = new T.Vector3(), _aim = new T.Vector3();
  function los(ax, ay, az, bx, by, bz) { return G.rayCols(ax, ay, az, bx, by, bz) > 0.97; }
  function updateOfficer(o, dt) {
    const P = G.Player, c = o.c, tv = P.vehicle, tgt = tv || P;
    const pd = Math.hypot(tgt.x - o.x, tgt.z - o.z), tSpd = tv ? Math.abs(tv.vf || 0) : Math.hypot(P.vx || 0, P.vz || 0);
    const gun = o.guns[o.wid]; for (const k in o.guns) if (o.guns[k] !== gun) o.guns[k].visible = false;
    let speed = 0, aim = false, low = false, face = null, tac = false; o.crouch = false;
    o.flinch = Math.max(0, o.flinch - dt);
    // door animation
    const v = o.car;
    const doorOpen = v && (o.st === 'exit' || o.st === 'cover' || o.st === 'stand' || o.st === 'move' || o.st === 'arrest' || o.st === 'return' || (o.st === 'enter' && o.t < 0.5) || o.st === 'dead');
    o.doorK += ((doorOpen ? 1 : 0) - o.doorK) * Math.min(1, dt * 6);
    if (v && o.doorK > 0.02 && !v.hidden && !o.tras) {
      const sc = v.sc || [1, 1, 1], [hx, hz] = lw(v, o.side * 0.97 * sc[0], o.hz * sc[2]);
      o.door.visible = true; o.door.position.set(hx, v.y + 0.62, hz); o.door.rotation.set(0, v.h - o.side * 1.05 * o.doorK, 0); o.door.scale.set(1, sc[1], sc[2]);
    } else o.door.visible = false;
    if (o.st === 'dead') {
      o.deadT += dt; G.People.updateFall(o, c, dt); gun.visible = false; o.shield.visible = false;
      c.root.position.set(o.x, o.y, o.z); c.root.rotation.y = o.h; c.mix.update(dt);
      if ((o.deadT > 40 && pd > 40) || pd > 160 || o.deadT > 9 && G.Forca && !G.Forca.naTela(o.x, o.y + 0.5, o.z, 1.2)) hideOfficer(o);
      return;
    }
    const playerDown = G.Health && G.Health.dead;
    // state machine
    if (!v && o.st !== 'arrest') o.st = 'return';
    const dropOut = !stars && !ARREST.on, voa = !!tv && tv.y - G.ground(tv.x, tv.z) > 5; o.piso = 0; if (o.formT > 0 && o.st !== 'exit') o.formT -= dt;
    if (o.st === 'exit' && o.tras) { // out of the back of the van / truck, one behind the other
      o.t += dt; const n = o.tras[1], k = G.clamp(o.t / 1.15, 0, 1), HL = v.hl || 3, l0 = -HL + 1, l1 = -HL - 0.85, l2 = -HL - 2.6 + n * 0.5, lz = k < 0.55 ? l0 + (l1 - l0) * k / 0.55 : l1 + (l2 - l1) * (k - 0.55) / 0.45, [x, z] = lw(v, o.side * (0.42 + 0.35 * Math.max(0, k - 0.5)), lz);
      o.x = x; o.z = z; o.y = G.ground(x, z); if (o.t < 0) { c.root.visible = false; gun.visible = false; return; } c.root.visible = true; speed = 2.4; low = true; face = v.h + Math.PI; const dr = G.clamp((k - 0.42) / 0.3, 0, 1); o.piso = PISO[v.malha] ? PISO[v.malha] * (1 - dr * dr) : 0;
      if (k >= 1) { o.st = 'cover'; o.h = face; }
    } else if (o.st === 'exit') {
      o.t += dt; const k = Math.min(1, o.t / 0.95), e = k * k * (3 - 2 * k);
      const sc = v.sc || [1, 1, 1], [ax, az] = lw(v, o.side * 0.45 * sc[0], o.sz * sc[2]), [bx, bz] = lw(v, o.side * (1.5 + (o.seat > 1 ? 0.4 : 0)) * sc[0], (o.sz - (o.seat > 1 ? 0.9 : 0.25)) * sc[2]);
      if (o.t < 0) { o.c.root.visible = false; o.x = ax; o.z = az; return; } o.c.root.visible = true;
      o.x = ax + (bx - ax) * e; o.z = az + (bz - az) * e; speed = k < 1 ? 1.1 : 0;
      face = k < 0.6 ? v.h + o.side * Math.PI / 2 : Math.atan2(tgt.x - o.x, tgt.z - o.z);
      low = k > 0.55; if (k >= 1) o.st = 'cover';
    } else if (o.st === 'enter') {
      o.t += dt; const k = Math.min(1, o.t / 0.8), e = k * k * (3 - 2 * k);
      const sc = v.sc || [1, 1, 1], HL = v.hl || 3, [ax, az] = o.tras ? lw(v, o.side * 0.5, -HL - 0.8) : lw(v, o.side * 1.45 * sc[0], (o.sz - 0.2) * sc[2]), [bx, bz] = o.tras ? lw(v, o.side * 0.42, -HL + 0.9) : lw(v, o.side * 0.45 * sc[0], o.sz * sc[2]);
      o.x = ax + (bx - ax) * e; o.z = az + (bz - az) * e; face = o.tras ? v.h : v.h - o.side * Math.PI / 2; speed = 1; if (o.tras) o.piso = (PISO[v.malha] || 0) * G.clamp(k * 2.2, 0, 1);
      if (k >= 1) { o.inCar = true; o.st = 'in'; o.c.root.visible = false; o.shield.visible = false; gun.visible = false; G.sfx.play('door', 0.6); }
    } else if (o.st === 'return') {
      const sc = v ? v.sc || [1, 1, 1] : null, [dx, dz] = v ? o.tras ? lw(v, o.side * 0.5, -(v.hl || 3) - 0.8) : lw(v, o.side * 1.45 * sc[0], (o.sz - 0.2) * sc[2]) : [o.x, o.z];
      const d = Math.hypot(dx - o.x, dz - o.z); o.t += dt;
      if (!v || o.t > 14) { hideOfficer(o); return; }
      if (d < 0.5) { o.st = 'enter'; o.t = 0; }
      else { face = Math.atan2(dx - o.x, dz - o.z); speed = d > 3 ? 4.6 : 1.6; o.x += Math.sin(face) * speed * dt; o.z += Math.cos(face) * speed * dt; low = true; }
      // the player stopped again nearby → back to aiming
      if (stars && !dropOut && pd < 18 && tSpd < 2 && o.t > 1.2) o.st = 'stand';
    } else if (o.st === 'arrest') {
      face = Math.atan2(P.x - o.x, P.z - o.z); const d = Math.hypot(P.x - o.x, P.z - o.z);
      if (d > 1.05) { speed = d > 6 ? 2.6 : 1.3; o.x += Math.sin(face) * speed * dt; o.z += Math.cos(face) * speed * dt; aim = d > 2.4; low = !aim; }
      else { low = true; o.arrestT += dt; if (o.arrestT > 1.2) doBust(); }
      if (!ARREST.on) o.st = 'stand';
    } else if (o.st === 'cover' || o.st === 'stand' || o.st === 'move') {
      face = Math.atan2(tgt.x - o.x, tgt.z - o.z);
      if (dropOut) { o.st = 'return'; o.t = 0; }
      else if (tv && !(voa && pd < 120) && (tSpd > 8 || pd > 32) && !(v && v.roadblock && pd < 140)) { o.st = 'return'; o.t = 0; if (tSpd > 8) G.crime(0.3, 'resist'); }
      else if (!tv && pd > 75) { o.st = 'return'; o.t = 0; }
      else if (!tv && o.lider && o.formT > 0 && enc.fire && !o.fall && !playerDown && o.lider.active && o.lider.car === v && !o.lider.dead && !o.lider.fall && o.lider.st !== 'exit') { // in formation: behind the shield, firing past it
        const L = o.lider, s2 = Math.sin(L.h), c2 = Math.cos(L.h), sx = L.x - s2 * 0.8 + c2 * o.side * 0.5, sz = L.z - c2 * 0.8 - s2 * o.side * 0.5, ex = sx - o.x, ez = sz - o.z, l = Math.hypot(ex, ez);
        if (l > 0.18) { speed = Math.min(4.4, l * 3 + 0.4); o.x += ex / l * Math.min(l, speed * dt); o.z += ez / l * Math.min(l, speed * dt); } if (l > 2) { face = Math.atan2(ex, ez); low = true; } else aim = true; if (o.st === 'cover') o.st = 'stand';
      }
      else if (!tv && !o.hasShield && enc.fire && !ARREST.on && !playerDown && !o.fall) { const q = G.Tat.step(o, { x: P.x, y: P.y, z: P.z }, dt, { cop: true, brave: o.force === 'swat' || o.force === 'army' ? 0.9 : 0.6, adv: o.force === 'swat' ? 9 : 13, max: 15 }); speed = q.sp; aim = q.aim; low = !aim; face = q.face; o.crouch = q.crouch; o.tacFire = q.fire; tac = true; }
      else if (o.st === 'move') {
        const heavy = o.force === 'swat' || o.force === 'army';
        if (pd < (heavy ? 14 : 9) && los(o.x, o.y + 1.5, o.z, tgt.x, tgt.y + 1.2, tgt.z)) o.st = 'stand';
        else {
          // tactical team: shield men push straight in, the others fan out to the flanks
          let mx = tgt.x - o.x, mz = tgt.z - o.z;
          if (o.flank && pd > 10) { const l = pd || 1, px = -mz / l, pz = mx / l, k = Math.min(1, (pd - 10) / 12); mx += px * o.flank * k; mz += pz * o.flank * k; }
          const mh = Math.atan2(mx, mz); speed = o.hasShield ? (pd > 14 ? 3.2 : 1.6) : pd > 14 ? 4.4 : 2.2;
          o.x += Math.sin(mh) * speed * dt; o.z += Math.cos(mh) * speed * dt; low = true; if (o.flank && pd > 10) face = mh;
        }
      } else {
        aim = true;
        if (!tv && (pd > 16 || !los(o.x, o.y + 1.5, o.z, P.x, P.y + 1.3, P.z)) && !ARREST.on) o.st = 'move';
      }
    } else if (o.st === 'pose') { face = o.poseH; low = o.poseLow; aim = !low && o.poseAim; } // test lineup
    else if (o.st === 'in' || o.st === 'off') return;
    // physics / collisions
    if (o.st !== 'exit' && o.st !== 'enter') { G.pushOut(o, 0.32, o.y + 0.2); if (G.Veh) G.Veh.pushOut(o, 0.3); }
    // car runs into an officer
    if (tv && tv.kind === 'car' && Math.abs(tv.vf) > 5 && !o.fall && o.st !== 'exit' && o.st !== 'enter') {
      const c2 = Math.cos(tv.h), s2 = Math.sin(tv.h), dx = o.x - tv.x, dz = o.z - tv.z, lx = dx * c2 - dz * s2, lz = dx * s2 + dz * c2;
      if (Math.abs(lx) < 1.25 && Math.abs(lz) < 2.7) { o.damage(Math.abs(tv.vf) * 4.5, _dir.set(Math.sin(tv.h) * Math.sign(tv.vf), 0, Math.cos(tv.h) * Math.sign(tv.vf)), 'car'); if (!o.fall && !o.dead) { G.People.startFall(o, tv.vx, tv.vz); } G.crime(0.3, 'hitcop'); provoke(); }
    }
    o.y = G.ground(o.x, o.z) + (o.piso || 0);
    if (o.fall) { G.People.updateFall(o, c, dt); aim = low = false; }
    else {
      if (face != null) { const blade = aim ? (o.wid !== 'glock' ? -0.5 : -0.12) : 0; o.h += G.angD(o.h, face) * Math.min(1, dt * 8); c.root.rotation.y = o.h + blade; }
      else c.root.rotation.y = o.h;
      c.root.rotation.x = 0;
      G.Tat.anim(c, speed, o.crouch, dt); if (tac && Math.abs(G.angD(o.h, Math.atan2(tgt.x - o.x, tgt.z - o.z))) > 1.2) aim = false;
    }
    c.root.position.set(o.x, o.y, o.z); if (o.fall) c.root.rotation.y = o.h;
    c.mix.update(dt);
    // weapon + pose
    const drawn = (aim || low) && !o.fall;
    gun.visible = drawn;
    if (drawn) {
      const ay = tv ? tv.y + 1.05 : (P.fall ? P.y + 0.4 : P.y + 1.25);
      _aim.set(tgt.x, ay, tgt.z);
      _dir.set(_aim.x - o.x, _aim.y - (o.y + (o.crouch ? 1.0 : 1.45)), _aim.z - o.z).normalize(); if (tac && !aim) _dir.set(Math.sin(o.h), 0, Math.cos(o.h));
      if (o.flinch > 0) _dir.y += o.flinch * 0.8;
      G.Combat.pose(c, { mode: aim ? 'aim' : 'low', dir: _dir, gun, hold: o.wid !== 'glock' ? 'rifle' : 'pistol' });
    } else c.root.updateMatrixWorld(true);
    // ballistic shield in the left hand, in front of the body
    if (o.hasShield && !o.fall) {
      const fh = o.h, lx = Math.cos(fh), lz = -Math.sin(fh), up = aim ? 1.08 : 0.95;
      o.shield.visible = true; o.shield.position.set(o.x + Math.sin(fh) * 0.5 + lx * 0.12, o.y + up, o.z + Math.cos(fh) * 0.5 + lz * 0.12); o.shield.rotation.set(-0.06, fh + 0.12, 0);
    } else o.shield.visible = false;
    // shooting
    o.hostile = enc.fire && !ARREST.on && !playerDown;
    if (aim && o.hostile && !o.fall && (!tac || o.tacFire)) {
      o.cd -= dt;
      if (o.cd <= 0 && pd < (voa ? 120 : 70)) {
        const rifle = o.wid === 'parafal';
        const sg = o.wid === 'boito', heavy = o.force === 'swat' || o.force === 'army';
        if (o.burst <= 0) { o.burst = sg ? 1 + ((Math.random() * 2) | 0) : rifle ? 3 + ((Math.random() * 4) | 0) : 2 + ((Math.random() * 3) | 0); o.cd = 0.15; }
        else {
          gun.updateMatrixWorld(true);
          const mz = gun.localToWorld(_mz.set(0, 0.04, G.Combat.W[o.wid].muzzle));
          if (los(mz.x, mz.y, mz.z, _aim.x, _aim.y, _aim.z)) {
            const sigma = (0.28 + pd * 0.022 + Math.min(tSpd, 30) * 0.09 + (tv ? 0.15 : 0)) * (heavy ? 0.8 : 1);
            G.Combat.npcFire(o, mz.clone(), o.wid, _aim.clone(), sigma, { dmgMul: rifle ? 0.5 : 0.55, ignoreCar: v });
          }
          o.burst--; o.cd = o.burst > 0 ? (sg ? 0.85 : rifle ? 0.11 : 0.24 + Math.random() * 0.1) : 0.9 + Math.random() * 1.1;
        }
      }
    }
  }

  function roadblock(pv) {
    // snap a point ~150 m ahead to the road the player is driving on (grid roads) and park two cruisers across it
    const fx = Math.sin(pv.h), fz = Math.cos(pv.h), ax = Math.abs(fx) > Math.abs(fz);
    let x = pv.x + fx * 150, z = pv.z + fz * 150;
    const rq = G.roadAt(x, z); if (G.World.nova) { if (!rq || rq.d > 14 || rq.wet) return; const a = rq.o.P[rq.i - 1], b = rq.o.P[rq.i]; x = a[0] + (b[0] - a[0]) * rq.t; z = a[1] + (b[1] - a[1]) * rq.t; }
    else if (x < G.X0 || x > G.XMAX || z < G.Z0 || z > G.ZMAX) return;
    else     if (ax) z = G.Z0 + Math.round((pv.z - G.Z0) / G.S) * G.S; else x = G.X0 + Math.round((pv.x - G.X0) / G.S) * G.S;
    const across = ax ? 0 : Math.PI / 2, made = [];
    for (const s2 of [-1, 1]) {
      let v = G.Veh.list.find((c) => c.mode === 'traffic' && !c.serra && !c.cop && Math.hypot(c.x - pv.x, c.z - pv.z) > 120);
      if (!v) v = G.Veh._make(0, 0, 0, 'traffic', '#f2f2f2'); if (!v) return;
      v.x = x + (ax ? 0 : s2 * 3.2) + (ax ? s2 * 1.5 : 0); v.z = z + (ax ? s2 * 3.2 : 0) + (ax ? 0 : s2 * 1.5); v.h = across + (s2 > 0 ? 0.25 : -0.25) + (s2 > 0 ? 0 : Math.PI);
      v.y = G.ground(v.x, v.z); v.vf = v.vx = v.vz = 0; v.hidden = false; addCruiser(v, onHighway() ? 'prf' : s2 > 0 ? 'pm' : 'tat'); v.ps = 'stopped'; v.roadblock = true; made.push(v);
    }
    for (const v of made) { deploy(v); for (const c of OFF) if (c.car === v && c.st === 'exit') { c.st = 'cover'; const [cx, cz] = lw(v, c.side * 1.5, -0.5); c.x = cx; c.z = cz; c.doorK = 1; } }
    G.toast('BLOQUEIO POLICIAL À FRENTE!', 2);
  }

  // ------------------------------------------------------------------ module
  G.Police = { manter, get visto() { return seen; }, onHighway, officers: OFF, cruisers: cops, surrender, provoke: () => provoke(), arresting: false, enc, canSurrender, FORCES, _setHeat: (h) => { heat = h; stars = Math.floor(h); G.wanted = stars; drawStars(); } };
  function testSetup() {
    const P = G.Player;
    if (TEST === 'cops' || TEST === 'copsfire' || TEST === 'arrest') {
      const car = G.Veh.list.find((v) => v.kind === 'car' && Math.abs(v.x - 393.4) < 1 && Math.abs(v.z - 72) < 1) || G.Veh.list[0];
      if (TEST !== 'arrest') { G.Veh.enter(car); P.enterVehicle(car); car.vf = car.vx = car.vz = 0; }
      else { P.x = car.x + 2.2; P.z = car.z + 1; P.y = G.ground(P.x, P.z); }
      heat = 2.2; stars = 2; drawStars();
      const v = G.Veh._make(397.5, 85, Math.PI + 0.55, 'parked', '#f2f2f2') || G.Veh.list.find((c) => c.mode === 'traffic');
      v.x = 397.5; v.z = 85; v.h = Math.PI + 0.55; v.vf = v.vx = v.vz = 0; v.y = G.ground(v.x, v.z); v.hidden = false;
      addCruiser(v); v.ps = 'stopped';
      deploy(v);
      for (const o of OFF) if (o.active) { o.st = 'cover'; const [x, z] = lw(v, o.side * 1.5, -0.5); o.x = x; o.z = z; o.doorK = 1; o.h = Math.atan2(P.x - x, P.z - z); }
      enc.on = true; enc.i = 9; enc.next = 1e9; enc.seq = []; if (TEST === 'cops') say(LINES.cop2, 999); else enc.fire = true;
      if (TEST === 'arrest') { surrender(); for (const o of OFF) if (o.st === 'arrest') { o.x = P.x + 2.4; o.z = P.z + 0.6; } }
    }
    if (TEST === 'foot' || TEST === 'fire') {
      heat = 2.5; stars = 2; drawStars();
      const v = G.Veh._make(P.x - 14, P.z + 10, 0.9, 'parked', '#f2f2f2'); v.y = G.ground(v.x, v.z); addCruiser(v); v.ps = 'stopped'; deploy(v);
      OFF.filter((o) => o.active).forEach((o, i) => { o.st = 'stand'; o.x = P.x - 8 + i * 3; o.z = P.z + 7 - i * 2; o.wid = i ? 'parafal' : 'glock'; });
      enc.on = true; enc.fire = true; enc.i = 9;
    }
  }
  // ?forcatest=lineup → every force parked on Av. Atlântica with its crew posing · =swat → 5★ fight next to the player
  function forcaTest() {
    const P = G.Player;
    const park = (x, z, h, force) => { const v = G.Veh._make(x, z, h, 'parked', '#f2f2f2'); v.x = x; v.z = z; v.h = h; v.vf = v.vx = v.vz = 0; v.y = G.ground(x, z); v.hidden = false; addCruiser(v, force); v.ps = 'stopped'; return v; };
    if (FTEST === 'lineup') {
      const list = ['pm', 'civil', 'prf', 'swat', 'army'];
      list.forEach((f, i) => {
        const v = park(393.5, 40 + i * 9, 0.35, f); deploy(v);
        OFF.filter((o) => o.car === v).forEach((o, j) => { o.st = 'pose'; o.poseH = Math.PI / 2 + (j % 2 ? 0.35 : -0.25); o.h = o.poseH; o.poseLow = j % 2 === 0; o.poseAim = true; o.doorK = 0.7; });
      });
      let r1 = 0, r2 = 0; for (const o of OFF) if (o.active) { const back = o.force === 'swat' || o.force === 'army'; if (back) { o.x = 399.2; o.z = 47.3 + r2++ * 1.15; } else { o.x = 401.2; o.z = 46.8 + r1++ * 1.0; } }
      // women officers posing too (one per police force)
      ['pm', 'civil', 'prf'].forEach((f, i) => { const o = OFF.filter((x) => x.kind === 'woman')[i]; if (!o || o.active) return; dress(o, f); o.active = true; o.inCar = false; o.dead = false; o.car = cops[i]; o.st = 'pose'; o.x = 401.2; o.z = 52.8 + i * 1.0; o.poseH = Math.PI / 2 - 0.3; o.h = o.poseH; o.poseLow = true; o.wid = 'glock'; o.c.root.visible = true; o.side = 1; o.sz = -0.25; o.hz = 0.95; });
    }
    if (FTEST === 'swat') {
      heat = 5.5; stars = 5; drawStars();
      const v = park(P.x - 16, P.z + 14, 2.2, 'swat'); deploy(v);
      const a = park(P.x + 6, P.z + 26, 3.3, 'army'); deploy(a);
      for (const o of OFF) if (o.active) { o.st = 'move'; o.t = 0; }
      enc.on = true; enc.fire = true; enc.i = 9;
    }
  }
  G.register({
    name: 'police',
    init() {
      buildBars(); buildLiveries();
      if (G.People && G.Combat) { buildOfficerAssets(); for (let k = 0; k < NMEN; k++) OFF.push(makeOfficer(k, 'man')); for (let k = 0; k < NWOMEN; k++) OFF.push(makeOfficer(k, 'woman')); }
      else console.warn('police: G.People / G.Combat missing — officers on foot disabled');
      if (TEST) testSetup();
      if (FTEST) forcaTest();
    },
    update(dt, t) {
      if (!G.Veh || !G.Player) return;
      // shader pre-warm of the officer materials (man / woman) during the first frames
      if (warmN < 3 && G.camera) {
        for (const o of [OFF.find((x) => x.kind === 'man'), OFF.find((x) => x.kind === 'woman')]) {
          if (!o || o.active) continue; const r = o.c.root;
          if (warmN < 2) { r.visible = true; r.position.copy(G.camera.position).add(_dir.set(0, -0.5, -3).applyQuaternion(G.camera.quaternion)); r.updateMatrixWorld(true); } else r.visible = false;
        }
        warmN++;
      }
      if (G.AC && !vload) loadVoices();
      const P = G.Player, o = P.vehicle || P;
      for (let i = pending.length - 1; i >= 0; i--) if (now() >= pending[i].t) { const c = pending.splice(i, 1)[0]; if (!stars) G.toast('Uma testemunha ligou 190!', 1.6); applyCrime(c.R, c.kind); LKP.x = c.x; LKP.z = c.z; LKP.set = true; LKP.t = now(); }
      const prev = stars; stars = Math.floor(heat); G.wanted = stars;
      // line of sight to any cruiser / officer
      sightT -= dt;
      if (sightT <= 0) {
        sightT = 0.3; seen = false;
        for (const v of cops) { if (v.hidden) continue; const d = Math.hypot(v.x - o.x, v.z - o.z); if (d < 40 || (d < 110 && los(v.x, v.y + 1.4, v.z, o.x, o.y + 1.2, o.z))) { seen = true; break; } }
        if (!seen) for (const c of OFF) if (c.active && !c.dead && !c.inCar && Math.hypot(c.x - o.x, c.z - o.z) < 70) { seen = true; break; }
        if (!seen && stars && G.Forca) seen = G.Forca.veem(o);
      }
      if (seen && stars) { LKP.x = o.x; LKP.z = o.z; LKP.set = true; LKP.t = now(); }
      // changing vehicles out of sight: the police lose your description
      const vid = P.vehicle || null;
      if (vid !== lastVeh) { if (stars && !seen && lastVeh !== undefined) { cool += 4 + stars; G.toast('Trocou de veículo — a polícia perdeu sua descrição', 1.8); } lastVeh = vid; }
      if (stars > 0) {
        if (seen) { cool = Math.max(0, cool - dt * 2); chaseT += dt; } else cool += dt;
        const lose = 8 + stars * 4;
        if (cool > lose) { heat = 0; stars = 0; cool = 0; chaseT = 0; G.toast('Você despistou a polícia!', 2); }
        if (stars < 3 && chaseT > 80) { chaseT = 0; heat = Math.floor(heat) + 1.05; G.toast('PROCURADO: ' + Math.floor(heat) + ' estrelas — perseguição longa', 1.8); }
      } else chaseT = 0;
      stars = Math.floor(heat); G.wanted = stars;
      // roadblocks at 4+ stars: two cruisers parked across the road ahead of the player, crews out
      rbT -= dt;
      if (stars >= 4 && P.vehicle && rbT <= 0 && Math.abs(P.vehicle.vf) > 8 && OFF.filter((c) => !c.active).length >= 2) { rbT = 40; roadblock(P.vehicle); }
      for (const v of cops) if (v.roadblock && Math.hypot(v.x - o.x, v.z - o.z) > 260) { v.roadblock = false; v.ps = 'chase'; for (const c of OFF) if (c.car === v && c.active && !c.dead) hideOfficer(c); }
      // spawn / release cruisers
      const plan = forcePlan();
      if (cops.length < Math.min(MAXCOP, plan.length + 2)) {
        // which force is missing from the plan?
        const have = {}; for (const c of cops) if (!c.roadblock) have[c.force] = (have[c.force] || 0) + 1;
        let need = null; const cnt = {}; for (const f of plan) { cnt[f] = (cnt[f] || 0) + 1; if (cnt[f] > (have[f] || 0)) { need = f; break; } }
        if (!stars) sinceStar = 0; else if (!sinceStar) sinceStar = now();
        if (need && now() - sinceStar > (stars >= 4 ? 2 : cops.length ? 5 : 7) && now() - ultima > (cops.length < 3 ? 1.5 : stars >= 5 ? 3 : 6)) { ultima = now();
          let v = G.Veh.list.find((c) => c.mode === 'traffic' && !c.serra && !c.cop && Math.hypot(c.x - o.x, c.z - o.z) > 170);
          if (!v) v = G.Veh._make(0, 0, 0, 'traffic', '#f4f4f4'); if (!v) v = G.Veh.list.find((c) => c.kind === 'car' && !c.cop && !c.service && !c.keep && !c.home && !c.malha && c !== G.lastCar && (c.hidden || (c.mode === 'traffic' || c.mode === 'parked') && Math.hypot(c.x - o.x, c.z - o.z) > 90 && !(G.Forca && G.Forca.naTela(c.x, c.y + 1, c.z, 4))));
          if (v && (G.Forca ? G.Forca.colocar(v) : (G.Veh._placeTraffic(v, false), !v.hidden))) { addCruiser(v, need); if (need === 'swat' && !have.swat) G.toast('GTS A CAMINHO: blindados na rua!', 2.2); if (need === 'army' && !have.army) G.toast('O EXÉRCITO FOI ACIONADO!', 2.2); }
        }
      }
      if (!stars && cops.length) {
        for (let i = cops.length - 1; i >= 0; i--) {
          const v = cops[i];
          if (OFF.some((c) => c.active && !c.dead && !c.inCar && c.car === v) && !v.hidden) continue; // wait for its crew
          for (const c of OFF) if (c.car === v && (c.inCar || c.dead)) { if (c.inCar) hideOfficer(c); else c.car = null; }
          releaseCruiser(v); cops.splice(i, 1);
        }
      }
      // cruiser behaviour: chase → approach (stop at an angle) → stopped (crew out) → chase
      const tSpd = P.vehicle ? Math.abs(P.vehicle.vf || 0) : Math.hypot(P.vx || 0, P.vz || 0);
      let idx = 0;
      for (const v of cops) {
        if (v.mode !== 'police') continue;
        const dP = Math.hypot(v.x - o.x, v.z - o.z);
        v.reT = Math.max(0, (v.reT || 0) - dt);
        const lota = !OFF.some((c) => !c.active) || G.Forca && G.Forca.vagas() < 1; if (v.ps === 'wait') { if (dP > 45 || !lota) v.ps = 'chase'; }
        if (v.ps === 'chase') {
          if (stars && seen && dP < 30 && (!P.vehicle || tSpd < 3) && lota && Math.abs(v.vf) < 12) v.ps = 'wait'; // no crew left in the pool: hold position instead of ramming
          if (stars && dP < 40 && (!G.Forca || G.Forca.dentroJunto(v)) && tSpd < (P.vehicle ? 4 : 99) && v.reT <= 0 && OFF.some((c) => !c.active) && !(G.Health && G.Health.dead)) { v.ps = 'approach'; v.appT = 0; v.stopAt = pickStop(v, idx); }
          // 3+ stars: shooting from the car window
          if (stars >= 3 && dP < 32 && !(G.Health && G.Health.dead)) {
            v.dbCd -= dt;
            if (v.dbCd <= 0) {
              const side = Math.random() < 0.5 ? 1 : -1, [mx, mz] = lw(v, side * 1.05, 0.2);
              const m = new T.Vector3(mx, v.y + 1.25, mz), a = new T.Vector3(o.x, (P.vehicle ? o.y + 1.0 : P.y + 1.2), o.z);
              if (los(m.x, m.y, m.z, a.x, a.y, a.z)) G.Combat.npcFire(v, m, stars >= 4 ? 'parafal' : 'glock', a, 0.6 + dP * 0.035 + tSpd * 0.05, { dmgMul: 0.4, ignoreCar: v });
              v.dbBurst = (v.dbBurst || 0) - 1; if (v.dbBurst <= 0) { v.dbBurst = 2 + ((Math.random() * 3) | 0); v.dbCd = 1.2 + Math.random() * 1.5; } else v.dbCd = 0.2;
            }
          }
        } else if (v.ps === 'approach') {
          v.appT += dt;
          if (P.vehicle && tSpd > 9 && dP > 14) v.ps = 'chase';
          else {
            const dS = Math.hypot(v.stopAt[0] - v.x, v.stopAt[1] - v.z);
            if ((Math.abs(v.vf) < 0.8 && (dS < 4 || dP < 16) && v.appT > 0.6) || v.appT > 9) {
              if (dP < 45 && deploy(v)) { v.ps = 'stopped'; v.vf = 0; } else { v.ps = 'chase'; v.reT = 5; }
            }
          }
        } else if (v.ps === 'stopped') {
          const crew = OFF.filter((c) => c.car === v && c.active && !c.dead);
          if (!crew.length) { for (const c of OFF) if (c.car === v) c.car = null; v.ps = 'vazia'; } // nobody left to drive it
          else if (crew.every((c) => c.inCar)) { for (const c of crew) hideOfficer(c); for (const c of OFF) if (c.car === v && c.dead) c.car = null; v.ps = 'chase'; v.reT = 6; }
        }
        idx++;
      }
      for (let i = cops.length - 1; i >= 0; i--) if (cops[i].ps === 'vazia' || cops[i].burnt || cops[i].mode !== 'police') { for (const c of OFF) if (c.car === cops[i]) { if (c.inCar) hideOfficer(c); else if (c.active) c.car = null; } releaseCruiser(cops[i]); cops.splice(i, 1); }
      // re-place cruisers that got left far behind
      for (const v of cops) if (v.mode === 'police' && v.ps === 'chase' && Math.hypot(v.x - o.x, v.z - o.z) > 330 && now() > (v.recT || 0)) { v.recT = now() + 0.7; if (G.Forca) G.Forca.colocar(v); else { G.Veh._placeTraffic(v, false); v.mode = 'police'; v.vx = v.vz = 0; v.air = 0; v.pg = G.smoothGround(v.x, v.z); } }
      for (const v of cops) if (v.ps !== 'chase' && !v.roadblock && Math.hypot(v.x - o.x, v.z - o.z) > 330) { for (const c of OFF) if (c.car === v) { if (c.active) hideOfficer(c); else c.car = null; } v.ps = 'chase'; v.reT = 0; } // he is long gone (fast travel): the crew drops everything
      // a cruiser wedged in traffic or against a wall: reset it on a road nearby, out of sight, instead of leaving it there for the whole chase
      for (const v of cops) { if (v.mode !== 'police' || v.ps !== 'chase') { v.stk = 0; continue; } const dq = Math.hypot(v.x - o.x, v.z - o.z); v.stk = Math.abs(v.vf) < 1.6 && dq > 40 ? (v.stk || 0) + dt : Math.max(0, (v.stk || 0) - dt * 2); if (v.stk > 3.5) { const cd = G.camera.position, seenV = Math.hypot(v.x - cd.x, v.z - cd.z) < 140 && los(cd.x, cd.y, cd.z, v.x, v.y + 1, v.z); if (seenV && v.stk < 9) continue; const x0 = v.x, z0 = v.z; const ok = !!G.Forca && G.Forca.colocar(v); void x0; void z0; v.stk = ok ? 0 : 2; } }
      // officers
      for (const c of OFF) if (c.active) updateOfficer(c, dt);
      // warnings: start when the first officer is out and aiming
      const out = OFF.filter((c) => c.active && !c.dead && !c.inCar && (c.st === 'cover' || c.st === 'stand' || c.st === 'move'));
      if (out.length && !enc.on && stars) { enc.on = true; enc.i = 0; enc.next = now() + 0.5; enc.fire = false; enc.saidFire = false; enc.seq = stars >= 5 || out.some((c) => c.force === 'swat' || c.force === 'army') ? ['cop4'] : stars >= 3 ? ['cop1', 'cop4'] : ['cop1', 'cop2', 'cop3', 'cop4']; }
      if (!OFF.some((c) => c.active && !c.dead && !c.inCar) && enc.on) { enc.on = false; enc.fire = false; }
      if (enc.on && !enc.fire && !ARREST.on && enc.seq && now() >= enc.next) {
        if (enc.i < enc.seq.length) { const id = enc.seq[enc.i++], dur = playLine(id, speaker()); enc.next = now() + dur + (id === 'cop4' ? 0.15 : 1.3); if (id === 'cop4') enc.saidFire = true; }
        else enc.fire = true;
      }
      // player aims at a cop for a while → they open fire
      if (G.Combat && G.Combat.isAiming() && G.Combat.state.lock && OFF.includes(G.Combat.state.lock.o)) { provokeAimT += dt; if (provokeAimT > 1.2) provoke(); } else provokeAimT = 0;
      // surrender: button, or standing still unarmed near them during the warnings
      const can = canSurrender();
      const sb = document.getElementById('cbSurr'); if (sb) { const d = can && !enc.fire ? 'block' : can ? 'block' : 'none'; if (sb.style.display !== d) sb.style.display = d; }
      if (can && enc.on && !enc.fire && !P.vehicle && Math.hypot(P.vx || 0, P.vz || 0) < 0.25 && !(G.Combat && G.Combat.isAiming()) && OFF.some((c) => c.active && !c.dead && !c.inCar && Math.hypot(c.x - P.x, c.z - P.z) < 18)) { /* giving up is only by the button: standing still never surrenders for you */ } stillT = 0;
      if (ARREST.on) { // hold the player in place with hands up
        ARREST.t += dt; if (ARREST.t > 0.7 && (Math.hypot(G.inp.mx, G.inp.my) > 0.5 || G.inp.jump || G.inp.run)) { P.handsUp = false; ARREST.on = false; G.Police.arresting = false; provoke(); G.crime(0.3, 'resist'); G.toast('Você reagiu à prisão!', 1.8); } else { P.x = ARREST.x; P.z = ARREST.z; P.vx = P.vz = 0;
        if (P.c) P.c.root.position.set(P.x, P.y, P.z);
        } if (ARREST.on && (!OFF.some((c) => c.st === 'arrest') || ARREST.t > 15 || P.vehicle || (G.Health && G.Health.dead))) { P.handsUp = false; ARREST.on = false; G.Police.arresting = false; }
      }
      // light bars
      flash += dt;
      const on = Math.floor(flash * 6) % 2;
      for (let i = 0; i < MAXCOP; i++) {
        const v = cops[i];
        if (!v || v.hidden) { LR.setMatrixAt(i, ZERO); LB.setMatrixAt(i, ZERO); LV.setMatrixAt(i, ZERO); LT.setMatrixAt(i, ZERO); continue; }
        const F = FORCES[v.force] || FORCES.pm;
        E.set(v.pitch || 0, v.h, v.roll || 0, 'YXZ'); Q.setFromEuler(E); { const o = v.ov || [1, 1, 1]; M.compose(V.set(v.x, v.y, v.z), Q, S.set(v.sc[0] * o[0], v.sc[1] * o[1], v.sc[2] * o[2])); }
        if (v.malha) { LR.setMatrixAt(i, ZERO); LB.setMatrixAt(i, ZERO); LV.setMatrixAt(i, ZERO); LT.setMatrixAt(i, ZERO); continue; }
        const bar = F.bar && !v.burnt, ph = (i % 2) ^ on; // neighbours flash out of phase
        LR.setMatrixAt(i, bar && ph ? M : ZERO); LB.setMatrixAt(i, bar && !ph ? M : ZERO);
        if (v.burnt) { LV.setMatrixAt(i, ZERO); LT.setMatrixAt(i, ZERO); continue; }
        { const am = v.det && v.det.side > 0.1; LV.setMatrixAt(i, am ? ZERO : M); LT.setMatrixAt(i, am ? ZERO : M); } // crumpled doors: the stripe is not left hanging in the air
        if (v._livK !== i || v._livF !== v.force) { v._livK = i; v._livF = v.force; LV.setColorAt(i, _lc.set(F.stripe)); LT.setColorAt(i, _lc.set(F.txt)); LT.geometry.attributes.aRow.setX(i, F.row); LT.geometry.attributes.aRow.needsUpdate = true; LV.instanceColor.needsUpdate = LT.instanceColor.needsUpdate = true; }
      }
      LR.instanceMatrix.needsUpdate = LB.instanceMatrix.needsUpdate = LV.instanceMatrix.needsUpdate = LT.instanceMatrix.needsUpdate = true;
      // siren
      let nearest = 1e9; for (const v of cops) if (!v.hidden) nearest = Math.min(nearest, Math.hypot(v.x - o.x, v.z - o.z));
      const s = stars && nearest < 160; if (G.sfx.siren && !(G.respSiren && !s)) G.sfx.siren(s, s ? G.clamp(1 - nearest / 160, 0.1, 1) : 0);
      if (stars !== prev || (stars && Math.floor(t * 3) !== Math.floor((t - dt) * 3))) drawStars();
      if (!stars && prev) drawStars();
      if (subT > 0) { subT -= dt; if (subT <= 0) sub.style.opacity = 0; }
    },
  });
})();

// ============================================================================
// SOLMAR CITY — samu.js (owner: Agente SAMU)
// Death flow + SAMU 192 ambulance.
//  * "CHAPOU" screen (our WASTED): slow motion, desaturated/blurred world, slam-in
//    lettering, two buttons: RENASCER NO HOSPITAL / CHAMAR O SAMU.
//  * CHAMAR O SAMU → hand-drawn cartoon cutscene (2D canvas, boiling ink lines,
//    siren synth, skippable), then a real 3D cinematic: the ambulance arrives where
//    the player fell, the paramedic runs over, kneels, does CPR with voiced lines +
//    subtitles, the player slowly gets up, the medic leaves, ambulance drives off.
//  * G.Samu.call(x, z, {revivePeds}) for the phone (192): ambulance comes, medic
//    revives knocked-down peds nearby and heals the player (+$200 bill), leaves.
// Hooks: wraps G.Health.damage (lethal hits never reach health.js's own respawn),
// sets G.Health.onDeath, scales other modules' dt with G.timeWarp (slow motion),
// wraps G.render for the cinematic camera.
// Test hooks: ?samutest=die[&st=SEC] | cartoon&t=SEC | cpr&ph=PHASE[&pt=SEC] | call | water
// ============================================================================
(function () {
  const G = window.G, T = G.T;
  const QS = new URLSearchParams(location.search);
  const TEST = QS.get('samutest'), FREEZE = !!QS.get('samufreeze'), FF = +(QS.get('samuff') || 1);
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k;
  const ease = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
  const TAU = Math.PI * 2;
  G.timeWarp = 1;

  // ===================================================================== DOM / CSS
  const css = document.createElement('style');
  css.textContent = `
#samuDeath{position:fixed;inset:0;z-index:36;display:none;pointer-events:auto;overflow:hidden;touch-action:none}
#samuDeath:before{content:'';position:absolute;inset:0;background:radial-gradient(ellipse at center,rgba(70,0,0,0) 35%,rgba(60,0,0,.45) 75%,rgba(0,0,0,.85) 100%)}
#samuDeath .band{position:absolute;left:0;right:0;top:44%;height:clamp(110px,27vh,230px);transform:translateY(-50%) scaleY(0);background:linear-gradient(90deg,transparent,rgba(0,0,0,.78) 16%,rgba(0,0,0,.78) 84%,transparent);transition:transform .35s cubic-bezier(.2,1.6,.4,1)}
#samuDeath.on .band{transform:translateY(-50%) scaleY(1)}
#samuDeath h1{position:absolute;left:50%;top:44%;margin:0;font:clamp(86px,19vw,240px)/1 Anton,Impact,sans-serif;letter-spacing:.03em;color:#e3161e;white-space:nowrap;opacity:0;
 text-shadow:3px 0 #fff,-3px 0 #fff,0 3px #fff,0 -3px #fff,2px 2px #fff,-2px -2px #fff,2px -2px #fff,-2px 2px #fff,9px 10px 0 rgba(0,0,0,.9);transform:translate(-50%,-50%) rotate(-3deg)}
#samuDeath.on h1{animation:samuSlam .55s cubic-bezier(.2,1.3,.4,1) forwards,samuShake .11s 0.6s infinite}
@keyframes samuSlam{0%{opacity:0;transform:translate(-50%,-50%) scale(3) rotate(-9deg);filter:blur(10px)}55%{opacity:1;transform:translate(-50%,-50%) scale(.92) rotate(-2deg);filter:blur(0)}100%{opacity:1;transform:translate(-50%,-50%) scale(1) rotate(-3deg)}}
@keyframes samuShake{0%,100%{transform:translate(-50%,-50%) rotate(-3deg);opacity:1}25%{transform:translate(calc(-50% + 1.5px),calc(-50% - 1px)) rotate(-3.1deg);opacity:1}50%{transform:translate(calc(-50% - 1px),calc(-50% + 1.5px)) rotate(-2.9deg);opacity:1}75%{transform:translate(calc(-50% + 1px),calc(-50% + 1px)) rotate(-3deg);opacity:1}}
#samuDeath .cause{position:absolute;left:50%;top:calc(44% + clamp(74px,15.5vh,140px));transform:translateX(-50%);font:700 clamp(15px,2.4vw,24px) 'Barlow Condensed',sans-serif;letter-spacing:.42em;color:#fff;opacity:0;transition:opacity .5s .5s;text-shadow:0 2px 6px #000;white-space:nowrap}
#samuDeath.on .cause{opacity:.9}
#samuDeath .btns{position:absolute;left:0;right:0;bottom:max(26px,env(safe-area-inset-bottom));display:flex;gap:clamp(12px,3vw,34px);justify-content:center;opacity:0;transform:translateY(30px);transition:opacity .45s,transform .45s cubic-bezier(.2,1.4,.4,1);pointer-events:none}
#samuDeath .btns.on{opacity:1;transform:none;pointer-events:auto}
.samuB{display:flex;align-items:center;gap:12px;min-height:66px;padding:10px 28px 10px 16px;border-radius:999px;font:clamp(19px,2.6vw,27px)/1 Anton,Impact,sans-serif;letter-spacing:.5px;box-shadow:0 10px 30px rgba(0,0,0,.55);border:3px solid rgba(255,255,255,.9);text-align:left;cursor:pointer}
.samuB small{display:block;font:700 13px/1.2 'Barlow Condensed',sans-serif;letter-spacing:.06em;opacity:.85;margin-top:4px}
.samuB svg{width:40px;height:40px;flex:none}
.samuB:active{transform:scale(.95)}
#samuHosp{background:#fff;color:#2a0f12}
#samuCall{background:linear-gradient(180deg,#ff8a2a,#e3161e);color:#fff;animation:samuGlow 1.1s infinite}
@keyframes samuGlow{50%{box-shadow:0 0 0 6px rgba(255,90,40,.35),0 10px 30px rgba(0,0,0,.55)}}
#samuToon{position:fixed;inset:0;width:100%;height:100%;z-index:38;display:none;touch-action:none}
#samuLB{position:fixed;inset:0;z-index:34;pointer-events:none}
#samuLB i{position:absolute;left:0;right:0;height:0;background:#000;transition:height .7s cubic-bezier(.4,0,.2,1)}
#samuLB i:first-child{top:0}#samuLB i:last-child{bottom:0}
#samuLB.on i{height:11.5vh}
#samuSub{position:fixed;left:50%;bottom:calc(11.5vh + 14px);transform:translateX(-50%);z-index:35;pointer-events:none;font:700 clamp(18px,2.8vw,28px)/1.25 'Barlow Condensed',sans-serif;color:#fff;text-align:center;text-shadow:0 2px 4px #000,0 0 14px rgba(0,0,0,.8);opacity:0;transition:opacity .25s;max-width:88vw}
#samuSub b{color:#ff9a3d;letter-spacing:.06em;margin-right:8px}
#samuSkip{position:fixed;z-index:39;right:max(16px,env(safe-area-inset-right));top:max(14px,env(safe-area-inset-top));font:18px Anton,sans-serif;letter-spacing:1px;color:#fff;background:rgba(0,0,0,.45);border:2px solid rgba(255,255,255,.7);border-radius:999px;padding:6px 16px;min-height:40px;display:none;pointer-events:auto}
#samuBlock{position:fixed;inset:0;z-index:33;display:none;pointer-events:auto;touch-action:none}
body.samuCine #hud,body.samuCine #hpBox{opacity:0!important;pointer-events:none!important}
#c.samuDead{filter:grayscale(.88) contrast(1.18) brightness(.78) blur(1.6px)}
#c{transition:filter 1.1s}
@media (max-height:420px){#samuDeath h1{font-size:clamp(60px,15vw,110px);top:34%}#samuDeath .band{top:34%;height:96px}#samuDeath .cause{top:calc(34% + 52px);font-size:14px}#samuSub{font-size:16px}.samuB{font-size:17px!important}}
@media (max-height:560px){.samuB{min-height:54px;padding:6px 20px 6px 10px}.samuB svg{width:32px;height:32px}#samuDeath .btns{bottom:max(14px,env(safe-area-inset-bottom))}}
`;
  document.head.appendChild(css);
  const mk = (tag, id, html) => { const e = document.createElement(tag); if (id) e.id = id; if (html) e.innerHTML = html; document.body.appendChild(e); return e; };
  const ICON_H = '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" fill="#e3161e"/><rect x="16" y="8" width="8" height="24" rx="1.5" fill="#fff"/><rect x="8" y="16" width="24" height="8" rx="1.5" fill="#fff"/></svg>';
  const ICON_S = '<svg viewBox="0 0 40 40"><path d="M9 30 Q9 12 20 12 Q31 12 31 30Z" fill="#fff"/><path d="M13 30 Q13 17 20 17 Q27 17 27 30Z" fill="#ffd23f"/><rect x="6" y="30" width="28" height="5" rx="2" fill="#fff"/><g stroke="#fff" stroke-width="3" stroke-linecap="round"><line x1="20" y1="3" x2="20" y2="8"/><line x1="5" y1="10" x2="9" y2="13"/><line x1="35" y1="10" x2="31" y2="13"/></g></svg>';
  const death = mk('div', 'samuDeath', `<div class="band"></div><h1>CHAPOU</h1><div class="cause"></div>
    <div class="btns"><button class="samuB" id="samuHosp">${ICON_H}<span>RENASCER NO HOSPITAL<small id="samuFee">conta do hospital</small></span></button>
    <button class="samuB" id="samuCall">${ICON_S}<span>CHAMAR O SAMU<small>SAMU 192 · atendimento no local</small></span></button></div>`);
  const toonCv = mk('canvas', 'samuToon');
  const lb = mk('div', 'samuLB', '<i></i><i></i>');
  const subEl = mk('div', 'samuSub');
  const skipBtn = mk('button', 'samuSkip', 'PULAR ›');
  const block = mk('div', 'samuBlock');
  const btnRow = death.querySelector('.btns');

  // ===================================================================== audio
  const VO = { med1: 'Caramba, ele não tá resistindo! Vamos, vamos!', med2: 'Senhor! Senhor, levante! Fica comigo!', med3: 'Graças a Deus! Se cuida, hein, rapaz.' };
  const VOD = { med1: 2.35, med2: 2.04, med3: 2.35 };
  const vbuf = {}; let vLoading = false, noiseBuf = null;
  async function loadVO() {
    if (vLoading || !G.AC) return; vLoading = true;
    for (const id in VO) { try { const r = await fetch('audio/' + id + '.mp3'); vbuf[id] = await G.AC.decodeAudioData(await r.arrayBuffer()); VOD[id] = vbuf[id].duration; } catch (e) { console.warn('[samu] voice', id, e); } }
  }
  const out = () => G.sfxOut || (G.AC && G.AC.destination);
  let subT = 0;
  function say(id) {
    subEl.innerHTML = '<b>SOCORRISTA:</b>“' + VO[id] + '”'; subEl.style.opacity = 1; subT = VOD[id] + 0.6;
    const b = vbuf[id]; if (G.AC && b) { const s = G.AC.createBufferSource(), g = G.AC.createGain(); s.buffer = b; g.gain.value = 1.5; s.connect(g); g.connect(out()); s.start(); }
    return VOD[id];
  }
  function noise() { if (!noiseBuf && G.AC) { noiseBuf = G.AC.createBuffer(1, G.AC.sampleRate, G.AC.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } return noiseBuf; }
  function tone(f0, f1, t0, dur, vol, type = 'sine') {
    const AC = G.AC; if (!AC) return; const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + t0;
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out()); o.start(t); o.stop(t + dur + 0.05);
  }
  function hiss(t0, dur, vol, f0, f1, type = 'bandpass', q = 1) {
    const AC = G.AC; if (!AC || !noise()) return; const s = AC.createBufferSource(), fl = AC.createBiquadFilter(), g = AC.createGain(), t = AC.currentTime + t0;
    s.buffer = noiseBuf; s.loop = true; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(out()); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  const SND = {
    boom() { tone(90, 28, 0, 1.6, 0.9); tone(180, 40, 0, 0.5, 0.35, 'triangle'); hiss(0, 0.9, 0.35, 2400, 120, 'lowpass'); },
    whoosh() { hiss(0, 0.45, 0.35, 400, 3000, 'bandpass', 2); },
    ring() { for (let k = 0; k < 2; k++) for (let i = 0; i < 9; i++) { tone(1320, 1320, k * 0.55 + i * 0.045, 0.04, 0.12, 'square'); tone(1660, 1660, k * 0.55 + i * 0.045 + 0.022, 0.04, 0.1, 'square'); } },
    blam() { hiss(0, 0.2, 0.9, 700, 200, 'lowpass'); tone(120, 60, 0, 0.18, 0.6, 'triangle'); },
    boing() { tone(180, 720, 0, 0.35, 0.3, 'sine'); },
    skid() { hiss(0, 0.9, 0.5, 2800, 1700, 'bandpass', 6); hiss(0, 0.9, 0.25, 1400, 900, 'bandpass', 8); },
    rev() { tone(70, 220, 0, 0.7, 0.25, 'sawtooth'); },
    pop() { tone(500, 1400, 0, 0.12, 0.25, 'sine'); },
    thump() { tone(70, 40, 0, 0.12, 0.25, 'sine'); },
    beat() { tone(60, 40, 0, 0.14, 0.45); tone(55, 38, 0.22, 0.14, 0.32); },
    door() { G.sfx.play('door'); },
  };
  // SAMU siren synth (wail with a fast "uió" yelp)
  let siren = null;
  function sirenNode() {
    if (siren || !G.AC) return siren; const AC = G.AC;
    const o1 = AC.createOscillator(), o2 = AC.createOscillator(); o1.type = 'square'; o2.type = 'sawtooth';
    const lfo = AC.createOscillator(); lfo.type = 'triangle'; lfo.frequency.value = 1.35;
    const lg = AC.createGain(); lg.gain.value = 360; lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency);
    o1.frequency.value = 1020; o2.frequency.value = 1027;
    const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600;
    const g = AC.createGain(); g.gain.value = 0;
    const g2 = AC.createGain(); g2.gain.value = 0.45; o2.connect(g2); g2.connect(f); o1.connect(f); f.connect(g); g.connect(out());
    o1.start(); o2.start(); lfo.start();
    siren = { g, f, vol: 0 };
    return siren;
  }
  function setSiren(v) { const s = sirenNode(); if (!s) return; v = clamp(v, 0, 1); if (Math.abs(v - s.vol) < 0.01) return; s.vol = v; s.g.gain.setTargetAtTime(v * 0.075, G.AC.currentTime, 0.12); s.f.frequency.setTargetAtTime(900 + v * 2200, G.AC.currentTime, 0.2); }

  // ===================================================================== 3D ambulance
  const AMB = { g: null, wheels: [], lamps: [], glows: [], door: null, x: 0, z: 0, y: 0, h: 0, v: 0, on: false, wrot: 0, pitch: 0 };
  const PROFILE = [[-2.95, 0.5], [-2.95, 2.78], [0.95, 2.82], ['q', 1.28, 2.82, 1.47, 2.6], [2.35, 1.56], ['q', 2.52, 1.42, 2.76, 1.36], ['q', 2.99, 1.3, 2.99, 1.0], [2.99, 0.42], [2.48, 0.42], ['arc', 1.95, 0.42, 0.53], [1.42, 0.36], [-1.42, 0.36], [-1.42, 0.42], ['arc', -1.95, 0.42, 0.53], [-2.95, 0.46]];
  function profShape(mirror) {
    const s = new T.Shape(), m = mirror ? -1 : 1; let first = true;
    for (const p of PROFILE) {
      if (p[0] === 'q') s.quadraticCurveTo(p[1] * m, p[2], p[3] * m, p[4]);
      else if (p[0] === 'arc') { if (mirror) s.absarc(-p[1], p[2], p[3], Math.PI, 0, true); else s.absarc(p[1], p[2], p[3], 0, Math.PI, false); }
      else if (first) { s.moveTo(p[0] * m, p[1]); first = false; } else s.lineTo(p[0] * m, p[1]);
    }
    return s;
  }
  function liveryCanvas(leftSide) {
    const PX = 256, c = G.cv(6 * PX, 3 * PX), g = c.getContext('2d');
    const X = (z) => (z + 3) * PX, Y = (y) => (3 - y) * PX;
    g.fillStyle = '#f3f3f0'; g.fillRect(0, 0, c.width, c.height);
    // subtle panel shading
    const sh = g.createLinearGradient(0, Y(2.8), 0, Y(0.3)); sh.addColorStop(0, 'rgba(255,255,255,.0)'); sh.addColorStop(1, 'rgba(0,0,0,.08)'); g.fillStyle = sh; g.fillRect(0, 0, c.width, c.height);
    // lower skirt
    g.fillStyle = '#2b2d31'; g.fillRect(0, Y(0.58), c.width, Y(0.3) - Y(0.58));
    // red band + orange pinstripes
    g.fillStyle = '#d7141a'; g.fillRect(0, Y(1.36), c.width, Y(1.02) - Y(1.36));
    g.fillStyle = '#ff7a1a'; g.fillRect(0, Y(0.97), c.width, 10); g.fillRect(0, Y(1.44), c.width, 8);
    // checker strip inside the band (Battenburg style)
    for (let z = -2.9, k = 0; z < 2.9; z += 0.17, k++) { if (k % 2) continue; g.fillStyle = '#ffd23f'; g.fillRect(X(z), Y(1.36) + 4, 0.17 * PX, (Y(1.02) - Y(1.36)) / 2 - 4); g.fillRect(X(z + 0.17), Y(1.36) + (Y(1.02) - Y(1.36)) / 2, 0.17 * PX, (Y(1.02) - Y(1.36)) / 2 - 4); }
    // cab: door window / door outline
    g.save();
    g.beginPath(); g.moveTo(X(1.1), Y(1.55)); g.lineTo(X(1.97), Y(1.55)); g.lineTo(X(1.97), Y(1.86)); g.lineTo(X(1.55), Y(2.36)); g.lineTo(X(1.1), Y(2.38)); g.closePath();
    const gl = g.createLinearGradient(X(1.1), Y(2.4), X(2), Y(1.5)); gl.addColorStop(0, '#2a3a4a'); gl.addColorStop(0.45, '#0d141b'); gl.addColorStop(0.55, '#3d5466'); gl.addColorStop(1, '#0b1015');
    g.fillStyle = gl; g.fill(); g.restore();
    if (leftSide) { // driver door opening (covered by the real door mesh when closed)
      g.fillStyle = '#26282c'; g.beginPath(); g.moveTo(X(1.0), Y(0.5)); g.lineTo(X(2.06), Y(0.5)); g.lineTo(X(2.06), Y(1.88)); g.lineTo(X(1.55), Y(2.48)); g.lineTo(X(1.0), Y(2.5)); g.closePath(); g.fill();
      g.fillStyle = '#3d4046'; g.fillRect(X(1.15), Y(1.45), 0.8 * PX, Y(0.9) - Y(1.45)); // seat
    } else {
      g.strokeStyle = 'rgba(40,40,40,.55)'; g.lineWidth = 3; g.beginPath(); g.moveTo(X(1.0), Y(0.55)); g.lineTo(X(1.0), Y(2.5)); g.moveTo(X(2.06), Y(0.55)); g.lineTo(X(2.06), Y(1.88)); g.stroke();
      g.fillStyle = '#555'; g.fillRect(X(1.12), Y(1.35), 0.16 * PX, 10);
      // sliding side door seam
      g.beginPath(); g.moveTo(X(-0.1), Y(0.55)); g.lineTo(X(-0.1), Y(2.6)); g.moveTo(X(0.92), Y(0.55)); g.lineTo(X(0.92), Y(2.6)); g.stroke();
    }
    // box side window (frosted)
    const wz0 = leftSide ? -0.05 : 0.1;
    g.fillStyle = '#c9d6df'; g.fillRect(X(wz0), Y(2.48), 0.75 * PX, Y(1.75) - Y(2.48)); g.strokeStyle = '#2b2d31'; g.lineWidth = 8; g.strokeRect(X(wz0), Y(2.48), 0.75 * PX, Y(1.75) - Y(2.48));
    g.fillStyle = '#d7141a'; g.font = 'bold 120px Arial Black,Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('+', X(wz0 + 0.375), Y(2.1));
    // star of life
    const star = (cx, cy, r) => {
      g.save(); g.translate(cx, cy); g.fillStyle = '#1d5fd6'; g.strokeStyle = '#fff'; g.lineWidth = 6;
      for (let k = 0; k < 3; k++) { g.save(); g.rotate((k * Math.PI) / 3); g.beginPath(); g.rect(-r * 0.2, -r, r * 0.4, r * 2); g.fill(); g.restore(); }
      g.strokeStyle = '#fff'; g.lineWidth = r * 0.07; g.beginPath(); g.moveTo(0, -r * 0.7); g.lineTo(0, r * 0.7); g.stroke();
      g.beginPath(); for (let i = 0; i <= 20; i++) { const yy = -r * 0.55 + (i / 20) * r * 1.1, xx = Math.sin(i * 0.9) * r * 0.13; i ? g.lineTo(xx, yy) : g.moveTo(xx, yy); } g.stroke();
      g.restore();
    };
    star(X(-2.45), Y(2.2), 0.3 * PX);
    // SAMU 192 lettering
    const mir = (cx, f) => { g.save(); if (leftSide) { g.translate(cx, 0); g.scale(-1, 1); g.translate(-cx, 0); } f(); g.restore(); };
    mir(X(-1.05), () => {
    g.save(); g.font = `${0.62 * PX}px Anton,Impact,Arial Black,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 14; g.strokeStyle = '#ffffff'; g.lineJoin = 'round';
    const tx = X(-1.05), ty = Y(2.12);
    g.fillStyle = '#d7141a'; g.fillText('SAMU', tx - 0.25 * PX, ty);
    g.fillStyle = '#1d4fb0'; g.font = `${0.5 * PX}px Anton,Impact,Arial Black,sans-serif`; g.fillText('192', tx + 0.95 * PX, ty + 0.04 * PX);
    g.font = `bold ${0.12 * PX}px Arial,sans-serif`; g.fillStyle = '#1d4fb0'; g.fillText('SERVIÇO DE ATENDIMENTO MÓVEL DE URGÊNCIA', X(-1.1), Y(1.62));
    g.restore(); });
    mir(X(-1.6), () => { g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.font = `bold ${0.17 * PX}px Arial Black,Arial,sans-serif`; g.fillText('SOLMAR CITY', X(-1.6), Y(1.19)); });
    // rear reflective chevrons
    for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#ffd23f' : '#d7141a'; g.fillRect(X(-2.95), Y(2.7 - i * 0.18), 0.12 * PX, 0.18 * PX); }
    return c;
  }
  function decalTex(c) { const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = G.maxAniso || 4; t.wrapS = t.wrapT = T.ClampToEdgeWrapping; return t; }
  function buildAmbulance() {
    const g = new T.Group(); g.name = 'samuAmbulance';
    const paint = new T.MeshPhysicalMaterial({ color: 0xf4f4f1, roughness: 0.3, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.2 });
    const dark = new T.MeshStandardMaterial({ color: 0x1c1d20, roughness: 0.6, metalness: 0.3 });
    const body = new T.ExtrudeGeometry(profShape(false), { depth: 2.0, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 3, curveSegments: 10 });
    body.translate(0, 0, -1.0); body.rotateY(-Math.PI / 2);
    const bm = new T.Mesh(body, paint); bm.castShadow = true; bm.receiveShadow = true; g.add(bm);
    // side decals (ShapeGeometry uv = shape coords → texture repeat maps metres to the livery canvas)
    const mkSide = (left) => {
      const geo = new T.ShapeGeometry(profShape(left), 10);
      const tex = decalTex(liveryCanvas(left)); tex.repeat.set(left ? -1 / 6 : 1 / 6, 1 / 3); tex.offset.set(0.5, 0);
      const m = new T.Mesh(geo, new T.MeshPhysicalMaterial({ map: tex, roughness: 0.3, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.1 }));
      if (left) { geo.rotateY(Math.PI / 2); m.position.x = 1.062; } else { geo.rotateY(-Math.PI / 2); m.position.x = -1.062; }
      m.receiveShadow = true; g.add(m); return m;
    };
    mkSide(true); mkSide(false);
    // front (mirrored AMBULÂNCIA, grille, headlights) and rear doors
    {
      const c = G.cv(512, 256), x = c.getContext('2d');
      x.fillStyle = '#f3f3f0'; x.fillRect(0, 0, 512, 256);
      x.fillStyle = '#16171a'; x.beginPath(); x.roundRect ? x.roundRect(120, 120, 272, 86, 14) : x.rect(120, 120, 272, 86); x.fill();
      x.strokeStyle = '#555'; x.lineWidth = 4; for (let i = 0; i < 5; i++) { x.beginPath(); x.moveTo(132, 134 + i * 15); x.lineTo(380, 134 + i * 15); x.stroke(); }
      for (const hx of [20, 400]) { const gr = x.createLinearGradient(hx, 110, hx + 92, 170); gr.addColorStop(0, '#fffdf2'); gr.addColorStop(1, '#b9c2cc'); x.fillStyle = gr; x.fillRect(hx, 112, 92, 58); x.strokeStyle = '#333'; x.strokeRect(hx, 112, 92, 58); }
      x.save(); x.translate(256, 58); x.scale(-1, 1); x.font = 'bold 64px Arial Black,Impact,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#d7141a'; x.fillText('AMBULÂNCIA', 0, 0); x.restore();
      x.fillStyle = '#2b2d31'; x.fillRect(0, 212, 512, 44);
      const front = new T.Mesh(new T.PlaneGeometry(2.0, 0.92), new T.MeshStandardMaterial({ map: decalTex(c), roughness: 0.35, metalness: 0.1 }));
      front.position.set(0, 0.84, 3.06); g.add(front);
      const r = G.cv(512, 512), y = r.getContext('2d');
      y.fillStyle = '#f3f3f0'; y.fillRect(0, 0, 512, 512);
      y.fillStyle = '#d7141a'; y.fillRect(0, 300, 512, 56); y.fillStyle = '#ff7a1a'; y.fillRect(0, 290, 512, 8);
      for (const wx of [40, 268]) { y.fillStyle = '#1a2632'; y.fillRect(wx, 60, 204, 150); y.strokeStyle = '#2b2d31'; y.lineWidth = 10; y.strokeRect(wx, 60, 204, 150); }
      y.strokeStyle = '#333'; y.lineWidth = 5; y.beginPath(); y.moveTo(256, 20); y.lineTo(256, 470); y.stroke();
      y.font = 'bold 74px Anton,Impact,Arial Black,sans-serif'; y.textAlign = 'center'; y.fillStyle = '#d7141a'; y.fillText('SAMU 192', 256, 420);
      for (let i = 0; i < 8; i++) { y.fillStyle = i % 2 ? '#ffd23f' : '#d7141a'; y.save(); y.translate(i * 64, 470); y.transform(1, 0, -0.6, 1, 0, 0); y.fillRect(0, 0, 32, 42); y.restore(); }
      y.fillStyle = '#c0101a'; y.fillRect(0, 20, 26, 250); y.fillRect(486, 20, 26, 250);
      const rear = new T.Mesh(new T.PlaneGeometry(2.0, 2.3), new T.MeshStandardMaterial({ map: decalTex(r), roughness: 0.35, metalness: 0.1 }));
      rear.position.set(0, 1.62, -3.015); rear.rotation.y = Math.PI; g.add(rear);
    }
    // windshield
    { const len = Math.hypot(0.9, 1.06), m = new T.Mesh(new T.PlaneGeometry(1.94, len), new T.MeshStandardMaterial({ color: 0x0b1118, roughness: 0.05, metalness: 0.9, envMapIntensity: 1.5 }));
      m.position.set(0, 2.08, 1.93); m.rotation.x = -Math.atan2(0.9, 1.06); m.position.z += 0.025; m.position.y += 0.02; g.add(m); }
    // bumpers, mirrors, roof rails
    const box = (w, h, d, x, y, z, mat) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
    box(2.16, 0.26, 0.24, 0, 0.42, 3.02, dark); box(2.16, 0.24, 0.22, 0, 0.44, -3.02, dark);
    box(0.1, 0.32, 0.22, 1.2, 1.95, 2.12, dark); box(0.1, 0.32, 0.22, -1.2, 1.95, 2.12, dark);
    box(0.06, 0.05, 3.5, 0.85, 2.87, -1.0, dark); box(0.06, 0.05, 3.5, -0.85, 2.87, -1.0, dark);
    // light bar + rear roof lights
    box(1.8, 0.1, 0.36, 0, 2.86, 0.98, dark);
    const lampOn = new T.MeshBasicMaterial({ color: 0xff1a12, toneMapped: false }), lampOff = new T.MeshStandardMaterial({ color: 0x5a0a0a, roughness: 0.2, metalness: 0.1 });
    const white = new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    AMB.lampOn = lampOn; AMB.lampOff = lampOff;
    for (const [x, y, z, w] of [[-0.5, 3.0, 0.98, 0.62], [0.5, 3.0, 0.98, 0.62], [-0.92, 2.92, -2.85, 0.22], [0.92, 2.92, -2.85, 0.22]]) {
      const m = new T.Mesh(new T.BoxGeometry(w, w > 0.3 ? 0.17 : 0.2, w > 0.3 ? 0.3 : 0.16), lampOff); m.position.set(x, y, z); g.add(m); AMB.lamps.push(m);
    }
    box(0.26, 0.14, 0.28, 0, 2.99, 0.98, white);
    const hl = new T.MeshBasicMaterial({ color: 0xfff4d6, toneMapped: false });
    box(0.36, 0.2, 0.04, 0.78, 0.86, 3.075, hl); box(0.36, 0.2, 0.04, -0.78, 0.86, 3.075, hl);
    // glow sprites (no real lights → no shader recompiles)
    const gc = G.cv(64, 64), gx = gc.getContext('2d'), gr = gx.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); gx.fillStyle = gr; gx.fillRect(0, 0, 64, 64);
    const gtex = new T.CanvasTexture(gc);
    for (const [x, y, z, s, col] of [[-0.5, 3.0, 0.98, 2.6, 0xff2010], [0.5, 3.0, 0.98, 2.6, 0xff2010], [-0.92, 2.92, -2.9, 1.6, 0xff2010], [0.92, 2.92, -2.9, 1.6, 0xff2010], [0.78, 0.86, 3.2, 1.3, 0xfff0d0], [-0.78, 0.86, 3.2, 1.3, 0xfff0d0]]) {
      const sp = new T.Sprite(new T.SpriteMaterial({ map: gtex, color: col, blending: T.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
      sp.position.set(x, y, z); sp.scale.setScalar(s); g.add(sp); AMB.glows.push(sp);
    }
    // wheels
    const tire = new T.CylinderGeometry(0.4, 0.4, 0.3, 22); tire.rotateZ(Math.PI / 2);
    const rim = new T.CylinderGeometry(0.25, 0.25, 0.32, 10); rim.rotateZ(Math.PI / 2);
    const tm = new T.MeshStandardMaterial({ color: 0x141414, roughness: 0.85 }), rm = new T.MeshStandardMaterial({ color: 0xc9ccd1, roughness: 0.35, metalness: 0.7 });
    for (const [x, z] of [[0.92, 1.95], [-0.92, 1.95], [0.92, -1.95], [-0.92, -1.95]]) {
      const w = new T.Group(); w.position.set(x, 0.4, z); const a = new T.Mesh(tire, tm), b = new T.Mesh(rim, rm); a.castShadow = true; w.add(a, b); g.add(w); AMB.wheels.push(w);
    }
    // driver door (left = +x), hinged at its front edge
    {
      const s = new T.Shape(); s.moveTo(1.0, 0.5); s.lineTo(2.06, 0.5); s.lineTo(2.06, 1.88); s.lineTo(1.55, 2.48); s.lineTo(1.0, 2.5); s.closePath();
      const dg = new T.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }); dg.rotateY(-Math.PI / 2); dg.translate(0, 0, -2.06);
      const dm = new T.Mesh(dg, paint); dm.castShadow = true;
      const ws = new T.Shape(); ws.moveTo(1.1, 1.55); ws.lineTo(1.97, 1.55); ws.lineTo(1.97, 1.86); ws.lineTo(1.55, 2.36); ws.lineTo(1.1, 2.38); ws.closePath();
      const wg = new T.ShapeGeometry(ws); wg.rotateY(-Math.PI / 2); wg.translate(0.006, 0, -2.06);
      const win = new T.Mesh(wg, new T.MeshStandardMaterial({ color: 0x0d141b, roughness: 0.05, metalness: 0.9, side: T.DoubleSide }));
      const band = new T.Mesh(new T.PlaneGeometry(1.06, 0.34), new T.MeshStandardMaterial({ color: 0xd7141a, roughness: 0.4, side: T.DoubleSide })); band.rotation.y = Math.PI / 2; band.position.set(0.007, 1.19, -0.53);
      const pivot = new T.Group(); pivot.position.set(1.078, 0, 2.06); pivot.add(dm, win, band); g.add(pivot); AMB.door = pivot;
    }
    g.traverse((m) => { if (m.isMesh) m.frustumCulled = true; });
    G.scene.add(g); G.noReflect = G.noReflect || []; G.noReflect.push(g);
    AMB.g = g;
  }
  let flashT = 0;
  function drawAmbulance(dt) {
    const g = AMB.g; if (!g) return;
    g.visible = AMB.on; if (!AMB.on) return;
    g.position.set(AMB.x, AMB.y, AMB.z); g.rotation.set(AMB.pitch + (AMB.pitch2 || 0), AMB.h, 0, 'YXZ');
    AMB.wrot += (AMB.v * dt) / 0.4;
    for (const w of AMB.wheels) w.rotation.x = AMB.wrot;
    flashT += dt; const ph = Math.floor(flashT * 7) % 4, a = ph === 0 || ph === 2, b = ph === 1 || ph === 3;
    const lit = [a, b, b, a];
    AMB.lamps.forEach((m, i) => (m.material = AMB.lights && lit[i] ? AMB.lampOn : AMB.lampOff));
    const night = G.U.night.value;
    AMB.glows.forEach((s, i) => { if (i < 4) { s.visible = !!(AMB.lights && lit[i]); s.material.opacity = 0.55 + night * 0.45; } else { s.visible = night > 0.25; s.material.opacity = night; } });
    if (AMB.door) AMB.door.rotation.y += ((AMB.doorOpen ? -1.15 : 0) - AMB.door.rotation.y) * Math.min(1, dt * 7);
  }
  const fwdOf = (h) => [Math.sin(h), Math.cos(h)], leftOf = (h) => [Math.cos(h), -Math.sin(h)];

  // ===================================================================== characters / procedural poses
  let medic = null, bag = null;
  const BONES = new WeakMap();
  function bonesOf(c) { let b = BONES.get(c); if (!b) { b = G.People.boneMap(c.model); BONES.set(c, b); } return b; }
  const _q1 = new T.Quaternion(), _q2 = new T.Quaternion(), _q3 = new T.Quaternion(), _v1 = new T.Vector3(), _v2 = new T.Vector3(), _v3 = new T.Vector3(), _ax = new T.Vector3();
  function rotBone(b, axis, ang) {
    if (!b || !ang) return;
    b.getWorldQuaternion(_q1); _q2.setFromAxisAngle(axis, ang); _q1.premultiply(_q2);
    b.parent.getWorldQuaternion(_q3); b.quaternion.copy(_q3.invert().multiply(_q1)); b.updateMatrixWorld(true);
  }
  function aimBone(b, child, target, k = 1) {
    if (!b || !child) return;
    b.getWorldPosition(_v1); child.getWorldPosition(_v2); _v2.sub(_v1).normalize(); _v3.copy(target).sub(_v1).normalize();
    _q2.setFromUnitVectors(_v2, _v3); if (k < 1) _q2.slerp(_q1.identity(), 1 - k);
    b.getWorldQuaternion(_q1); _q1.premultiply(_q2);
    b.parent.getWorldQuaternion(_q3); b.quaternion.copy(_q3.invert().multiply(_q1)); b.updateMatrixWorld(true);
  }
  function hipHeight(c) {
    if (c.hipH) return c.hipH;
    const B = bonesOf(c), r = c.root, px = r.position.clone(), rx = r.rotation.x, ry = r.rotation.y;
    r.position.set(0, 0, 0); r.rotation.set(0, 0, 0); r.updateMatrixWorld(true);
    B.Hips.getWorldPosition(_v1); c.hipH = clamp(_v1.y / (r.scale.y || 1), 0.7, 1.2);
    r.position.copy(px); r.rotation.x = rx; r.rotation.y = ry; r.updateMatrixWorld(true);
    return c.hipH;
  }
  // pose = { h, tilt, pivot:Vector3 (hips world), spine, thigh, knee, neck, arms:Vector3|null (both hands aim) }
  // Solve the elbow on the intersection of the two arm-length spheres.
  function reachChest(B, side, target, weight) {
    const arm = B[side+'Arm'], fore = B[side+'ForeArm'], hand = B[side+'Hand'];
    if (!arm || !fore || !hand) return;
    const shoulder = arm.getWorldPosition(new T.Vector3());
    const elbow = fore.getWorldPosition(new T.Vector3());
    const wrist = hand.getWorldPosition(new T.Vector3());
    const a = shoulder.distanceTo(elbow), b = elbow.distanceTo(wrist);
    const axis = target.clone().sub(shoulder);
    const d = clamp(axis.length(), Math.abs(a-b)+.0001, a+b-.0001);
    axis.normalize();
    const mid = (a*a - b*b + d*d)/(2*d);
    const pole = new T.Vector3(-Math.sin(M.h),.3,-Math.cos(M.h));
    pole.addScaledVector(axis,-pole.dot(axis)).normalize();
    const bend = shoulder.addScaledVector(axis,mid).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-mid*mid)));
    aimBone(arm,fore,bend,weight);
    aimBone(fore,hand,target,weight);
  }
  function applyPose(c, p) {
    const r = c.root, B = bonesOf(c), hh = hipHeight(c) * (r.scale.y || 1);
    r.rotation.order = 'YXZ'; r.rotation.set(p.tilt || 0, p.h, 0);
    _v1.set(0, hh, 0).applyEuler(r.rotation); r.position.copy(p.pivot).sub(_v1);
    r.updateMatrixWorld(true);
    r.getWorldQuaternion(_q1); _ax.set(1, 0, 0).applyQuaternion(_q1); const ax = _ax.clone();
    if (p.spine) { rotBone(B.Spine, ax, p.spine * 0.34); rotBone(B.Spine1, ax, p.spine * 0.33); rotBone(B.Spine2, ax, p.spine * 0.33); }
    if (p.neck) rotBone(B.Neck, ax, p.neck);
    if (p.thigh) { rotBone(B.LeftUpLeg, ax, p.thigh); rotBone(B.RightUpLeg, ax, p.thigh); }
    if (p.knee) { rotBone(B.LeftLeg, ax, p.knee); rotBone(B.RightLeg, ax, p.knee); }
    if (p.foot) { rotBone(B.LeftFoot, ax, p.foot); rotBone(B.RightFoot, ax, p.foot); }
    if (p.headTurn) { r.getWorldQuaternion(_q1); _v2.set(0, 1, 0).applyQuaternion(_q1); rotBone(B.Head, _v2, p.headTurn); }
    if (p.arms) {
      // Lean from the hips until the wrists can reach the sternum.
      if (c === medic && S.mode === 'scene') {
        const shoulder = new T.Vector3(), fore = new T.Vector3(), wrist = new T.Vector3();
        B.LeftArm.getWorldPosition(shoulder);
        B.LeftForeArm.getWorldPosition(fore);
        B.LeftHand.getWorldPosition(wrist);
        const reach = shoulder.distanceTo(fore) + fore.distanceTo(wrist);
        for (let step = 0; step < 10; step++) {
          B.LeftArm.getWorldPosition(shoulder);
          B.RightArm.getWorldPosition(fore);
          const gap = Math.max(shoulder.distanceTo(p.arms),fore.distanceTo(p.arms)) - reach;
          if (gap <= .005) break;
          rotBone(B.Spine, ax, Math.min(.085, gap*1.65) * p.armK);
        }
      }
      const k = p.armK ?? 1, lat = _v3.set(1, 0, 0).applyQuaternion(r.quaternion).multiplyScalar(0.045);
      const tl = p.arms.clone().add(lat), tr = p.arms.clone().sub(lat);
      tl.y += .025;
      reachChest(B,'Left',tl,k);
      reachChest(B,'Right',tr,k);
    }
  }
  function buildMedic() {
    if (!G.People || medic) return;
    medic = G.People.makeChar('man', 0, { set: 'medic' });
    medic.root.visible = false; medic.mix.update(0.01);
    hipHeight(medic);
    // first-aid bag
    const c = G.cv(128, 64), x = c.getContext('2d'); x.fillStyle = '#c8141a'; x.fillRect(0, 0, 128, 64); x.fillStyle = '#fff'; x.fillRect(54, 10, 20, 44); x.fillRect(42, 22, 44, 20);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding;
    bag = new T.Mesh(new T.BoxGeometry(0.42, 0.26, 0.2), [new T.MeshStandardMaterial({ color: 0xa8101a, roughness: 0.6 }), new T.MeshStandardMaterial({ color: 0xa8101a, roughness: 0.6 }), new T.MeshStandardMaterial({ color: 0x8a0d14, roughness: 0.6 }), new T.MeshStandardMaterial({ color: 0x8a0d14, roughness: 0.6 }), new T.MeshStandardMaterial({ map: t, roughness: 0.6 }), new T.MeshStandardMaterial({ map: t, roughness: 0.6 })]);
    bag.castShadow = true; bag.visible = false; G.scene.add(bag);
  }
  // medic walker
  const M = { x: 0, z: 0, h: 0, on: false, kneel: 0, task: null };
  function medicWalkTo(tx, tz, speed, dt) {
    const dx = tx - M.x, dz = tz - M.z, d = Math.hypot(dx, dz);
    if (d < 0.08) { M.spd = 0; return true; }
    M.h += G.angD(M.h, Math.atan2(dx, dz)) * Math.min(1, dt * 9);
    const s = Math.min(speed, d / Math.max(dt, 1e-3), 0.6 + d * 2.2); M.spd = s;
    const ox = M.x, oz = M.z; M.x += (dx / d) * s * dt; M.z += (dz / d) * s * dt;
    if (d > 1.6 && G.Veh && G.Veh.pushOut(M, 0.32)) { // walks around cars, not through them
      if ((M.x - ox) * dx / d + (M.z - oz) * dz / d < s * dt * 0.35) { if (!M.sd) M.sd = Math.random() < 0.5 ? 1 : -1; M.x += (-dz / d) * M.sd * s * dt; M.z += (dx / d) * M.sd * s * dt; if (Math.hypot(M.x - ox, M.z - oz) < s * dt * 0.2) { M.sdT = (M.sdT || 0) + dt; if (M.sdT > 0.6) { M.sd = -M.sd; M.sdT = 0; } } G.Veh.pushOut(M, 0.32); }
    }
    return false;
  }
  function drawMedic(dt, extra) {
    if (!medic) return;
    medic.root.visible = M.on; bag.visible = M.on && M.bag !== false;
    if (!M.on) return;
    const c = medic, g = G.ground(M.x, M.z);
    if (M.clip) { G.People.playPose(c, M.clip, dt); c.mix.update(dt); }
    else { G.People.locomote(c, M.spd || 0, dt, false); c.mix.update(dt); }
    const k = ease(M.kneel), hh = hipHeight(c);
    const pulse = M.cpr ? Math.max(0, Math.sin(M.cprT * TAU * 1.85)) : 0;
    const pose = { h: M.h, tilt: 0, pivot: new T.Vector3(M.x, g + lerp(hh, 0.455, k) - pulse * 0.035 * k, M.z), spine: k * (0.96 + pulse * 0.10), thigh: k * -0.12, knee: k * 1.55, foot: k * 0.5, neck: k * 0.18 };
    if (extra && extra.arms && k > 0.3 && !(S.mode === 'scene' && S.rise > .05)) { pose.arms = extra.arms; pose.armK = clamp((k - 0.3) / 0.5, 0, 1); }
    applyPose(c, pose);
    // bag in the right hand while walking, on the ground while kneeling
    const B = bonesOf(c);
    if (k < 0.5 && B.RightHand) { B.RightHand.getWorldPosition(_v1); bag.position.set(_v1.x, _v1.y - 0.16, _v1.z); bag.rotation.set(0, M.h, 0); }
    else { const [fx, fz] = fwdOf(M.h), [lx, lz] = leftOf(M.h); bag.position.set(M.x - lx * 0.55 - fx * 0.1, g + 0.13, M.z - lz * 0.55 - fz * 0.1); bag.rotation.set(0, M.h + 0.4, 0); }
    const sh = Math.hypot(M.x - G.camera.position.x, M.z - G.camera.position.z) < 60; for (const m of c.meshes) m.castShadow = sh;
  }

  // ===================================================================== path planning
  function clearAt(x, z, prevY) {
    const g = G.ground(x, z); if (g < G.WL + 0.12) return null;
    if (prevY != null && Math.abs(g - prevY) > 0.5) return null;
    if (G.pushOut({ x, z }, 1.2, g + 0.3)) return null;
    if (G.Veh) for (const v of G.Veh.list) { if (v.hidden || v.mode === 'traffic' || v.mode === 'player' || v.mode === 'police') continue; if (Math.abs(v.x - x) < 3.6 && Math.abs(v.z - z) < 3.6 && Math.hypot(v.x - x, v.z - z) < 3.2) return null; }
    return g;
  }
  function clearBox(x, z, h) {
    const [fx, fz] = fwdOf(h), [lx, lz] = leftOf(h); let y = G.ground(x, z);
    for (const a of [-2.2, 0, 2.2]) for (const b of [-0.7, 0.7]) { const yy = clearAt(x + fx * a + lx * b, z + fz * a + lz * b, y); if (yy == null) return false; }
    return true;
  }
  function inView(x, z) { const cp = G.camera.position, d = Math.hypot(x - cp.x, z - cp.z); if (d > 160) return false; const dir = _v1.set(0, 0, -1).applyQuaternion(G.camera.quaternion); return ((x - cp.x) * dir.x + (z - cp.z) * dir.z) / (d || 1) > 0.55; }
  function onRoad(x, z) { if (x <= G.X0 - 10 || x >= G.XMAX + 10 || z <= G.Z0 - 10 || z >= G.ZMAX + 10) return false; return !G.isSidewalk(x, z) && G.ground(x, z) < 0.2; }
  function plan(px, pz, far) {
    let best = null;
    const heads = []; for (let k = 0; k < 24; k++) heads.push((k / 24) * TAU);
    for (const h of heads) {
      const [fx, fz] = fwdOf(h), [lx, lz] = leftOf(h);
      for (const off of [3.3, 4.6, 6.2, 8.5]) {
        const Fx = px - lx * off, Fz = pz - lz * off;
        if (!clearBox(Fx, Fz, h) || ambHits(Fx, Fz, h, G.ground(Fx, Fz))) continue;
        let L = 0, y = G.ground(Fx, Fz); const LM = far ? 90 : 70;
        for (let s = 2; s <= LM; s += 2) { const yy = clearAt(Fx - fx * s, Fz - fz * s, y); if (yy == null) break; y = yy; L = s; }
        let Lf = 0; y = G.ground(Fx, Fz);
        for (let s = 2; s <= 44; s += 2) { const yy = clearAt(Fx + fx * s, Fz + fz * s, y); if (yy == null) break; y = yy; Lf = s; }
        if (L < 8 && Lf < 8) continue;
        const road = onRoad(Fx, Fz), axis = Math.abs(Math.sin(2 * h)) < 0.05;
        let score = Math.min(L, LM) + (road ? 22 : 0) + (road && axis ? 12 : 0) + Math.min(Lf, 40) * 0.45 - off * 2.2;
        if (far && L > 20 && !inView(Fx - fx * L, Fz - fz * L)) score += 18;
        if (!best || score > best.score) best = { score, F: [Fx, Fz], h, L, Lf, off };
      }
    }
    if (!best) { // nothing drivable: appear at the nearest free spot
      for (let r = 4; r < 40 && !best; r += 2) for (let a = 0; a < 16; a++) { const x = px + Math.cos(a / 16 * TAU) * r, z = pz + Math.sin(a / 16 * TAU) * r, h = Math.atan2(px - x, pz - z) + Math.PI / 2; if (clearBox(x, z, h) && !ambHits(x, z, h, G.ground(x, z))) { best = { F: [x, z], h, L: 0, Lf: 0 }; break; } }
      if (!best) best = { F: [px + 5, pz], h: 0, L: 0, Lf: 0 };
    }
    const [fx, fz] = fwdOf(best.h);
    best.S = [best.F[0] - fx * best.L, best.F[1] - fz * best.L];
    return best;
  }
  function nearestShore(x, z) {
    if (G.ground(x, z) > G.WL + 0.15) return [x, z];
    for (let r = 4; r < 800; r += 4) for (let a = 0; a < 24; a++) { const px = x + Math.cos(a / 24 * TAU) * r, pz = z + Math.sin(a / 24 * TAU) * r; if (G.ground(px, pz) > G.WL + 0.25 && !G.pushOut({ x: px, z: pz }, 0.6, G.ground(px, pz) + 0.2)) return [px, pz]; }
    return [G.HOSPITAL ? G.HOSPITAL.x : 416, G.HOSPITAL ? G.HOSPITAL.z : 40];
  }

  // ===================================================================== ambulance driving
  function ambStart(pl) {
    AMB.plan = pl; AMB.on = true; AMB.lights = true; AMB.doorOpen = false; AMB.h = pl.h;
    AMB.x = pl.S[0]; AMB.z = pl.S[1]; AMB.v = pl.L > 0 ? 13 : 0; AMB.state = pl.L > 0 ? 'in' : 'stopped'; AMB.blockT = 0; AMB.t = 0; AMB.pitch = 0; AMB.lat = 0; AMB.latT = 0; AMB.far = 0;
    for (let k = 0; k < 20 && pl.L > 12 && G.Veh && ambHits(AMB.x, AMB.z, AMB.h); k++) { pl.L -= 3; const [a, b] = fwdOf(pl.h); AMB.x = pl.F[0] - a * pl.L; AMB.z = pl.F[1] - b * pl.L; } // never appears inside a car
    AMB.y = G.ground(AMB.x, AMB.z);
  }
  // the ambulance as a body in the vehicle list: cars and the player collide with it, traffic opens the way (emg)
  const BODY = { kind: 'ambulancia', sub: 'samu', x: 0, z: 0, y: 0, h: 0, vx: 0, vz: 0, vy: 0, vf: 0, spin: 0, steer: 0, wrot: 0, mode: 'drive', hidden: true, solid: true, noEnter: true, fake: true, circ: [-2, -0.7, 0.7, 2], cr: 1.05, hl: 3.1, hw: 1.12, mass: 40, reach: 3, bbox: [-1.1, 0.4, -3.05, 1.1, 2.85, 3.05, 99], air: 0, pitch: 0, roll: 0, vname: '', ext() {} };
  function syncBody() {
    if (!G.Veh) return; if (!BODY.inL) { BODY.inL = true; G.Veh.list.push(BODY); }
    const mv = AMB.on && (AMB.state === 'in' || AMB.state === 'out'), [a, b] = fwdOf(AMB.h), s = mv ? AMB.v * (AMB.state === 'out' ? AMB.dir : 1) : 0;
    BODY.hidden = !AMB.on; BODY.x = AMB.x; BODY.z = AMB.z; BODY.y = AMB.y; BODY.h = AMB.h; BODY.vf = s; BODY.vx = a * s; BODY.vz = b * s; BODY.spin = 0; BODY.emg = mv && !!AMB.siren;
  }
  function ambHits(x, z, h, height = AMB.y) { const H = G.Traffic && G.Traffic.boxHit; if (!H) return null; for (const v of G.Veh.list) { if (v === BODY || v.hidden || !(v.kind === 'car' || v.solid) || Math.abs(v.x - x) > 14 || Math.abs(v.z - z) > 14 || Math.abs((v.y || 0) - height) > 2.6) continue; if (H(x, z, h, 3.05, 1.08, v)) return v; } return null; }
  // free metres in front of the bumper if it drove `side` metres to the left of where it is now
  function ambFree(fx, fz, side, max) {
    let best = max; const lx = fz, lz = -fx;
    const t = (x, z, hl, hw, h) => { const dx = x - AMB.x, dz = z - AMB.z; if (Math.abs(dx) > max + 9 || Math.abs(dz) > max + 9) return; const c = h == null ? 1 : Math.abs(Math.sin(h) * fx + Math.cos(h) * fz), s = Math.sqrt(Math.max(0, 1 - c * c)), al = dx * fx + dz * fz, lat = dx * lx + dz * lz - side; if (al < 0 || Math.abs(lat) > 1.25 + hw * c + hl * s) return; best = Math.min(best, Math.max(0, al - 3.1 - hl * c - hw * s)); };
    for (const v of G.Veh ? G.Veh.list : []) { if (v === BODY || v.hidden || !(v.kind === 'car' || v.solid) || Math.abs((v.y || 0) - AMB.y) > 2.6) continue; const d = G.Traffic && G.Traffic.dims ? G.Traffic.dims(v) : [2.35, 0.95]; t(v.x, v.z, d[0], d[1], v.h); }
    for (const q of G.peds || []) if (!q.hidden && q.mode !== 'off') t(q.x, q.z, 0.4, 0.4); const P = G.Player; if (P && !P.vehicle && !(P.y - AMB.y > 3)) t(P.x, P.z, 0.4, 0.4);
    return best;
  }
  function ambDrive(dt, dir, want, rem) { // moves along the planned line, swinging to a free side around whatever stands in it
    const pl = AMB.plan, [ax, az] = fwdOf(pl.h), fx = ax * dir, fz = az * dir, lx = fz, lz = -fx, L = AMB.lat * dir;
    let free = ambFree(fx, fz, (AMB.latT * dir) - L, 34);
    AMB.thk = (AMB.thk || 0) - dt;
    if (AMB.thk <= 0) { AMB.thk = 0.25; const look = Math.min(rem, 11 + AMB.v * 1.1);
      if (free < look || AMB.latT) { let pick = null, bs = -1e9; for (const o of [0, 1.4, -1.4, 2.8, -2.8, 4.2, -4.2]) { const f = Math.min(ambFree(fx, fz, o - L, 34), Math.max(look, 14)); if (f < Math.min(look, 9)) continue; if (o && (!clearBox(AMB.x + fx * 6 + lx * (o - L), AMB.z + fz * 6 + lz * (o - L), pl.h) || !clearBox(AMB.x + fx * 11 + lx * (o - L), AMB.z + fz * 11 + lz * (o - L), pl.h))) continue; const s = f - Math.abs(o) * 1.2 - Math.abs(o - AMB.latT * dir) * 0.6; if (s > bs) { bs = s; pick = o; } }
        if (pick != null) { AMB.latT = pick * dir; free = ambFree(fx, fz, pick - L, 34); } } }
    const near = ambFree(fx, fz, 0, 12); if (near < 2.2) free = Math.min(free, near); // what is right at the bumper counts whatever the plan
    want = Math.min(want, Math.sqrt(2 * 5 * Math.max(0, free - 1.1)));
    const acc = clamp(want - AMB.v, -9 * dt, 4 * dt); AMB.v = Math.max(0, AMB.v + acc);
    const st = Math.min(AMB.v * dt, Math.max(0, rem)), dl = clamp(AMB.latT - AMB.lat, -AMB.v * 0.36 * dt, AMB.v * 0.36 * dt), sl = dl * dir;
    const nx = AMB.x + fx * st + lx * sl, nz = AMB.z + fz * st + lz * sl, yaw = AMB.v > 0.3 ? Math.atan2(dl, Math.max(0.01, st)) * 0.9 : 0, nh = AMB.h + G.angD(AMB.h, pl.h + clamp(yaw, -0.34, 0.34)) * Math.min(1, dt * 5);
    const hit = ambHits(nx, nz, nh);
    if (hit && (!ambHits(AMB.x, AMB.z, AMB.h) || Math.hypot(hit.x - nx, hit.z - nz) < Math.hypot(hit.x - AMB.x, hit.z - AMB.z))) AMB.v = 0;
    else { AMB.x = nx; AMB.z = nz; AMB.h = nh; AMB.lat += dl; }
    if (AMB.v < 0.25 && rem > 0.3) { const b0 = AMB.blockT; AMB.blockT += dt; if (Math.floor(b0 / 1.6) !== Math.floor(AMB.blockT / 1.6)) G.sfx.horn && G.sfx.horn(true); else if (AMB.blockT % 1.6 > 0.35) G.sfx.horn && G.sfx.horn(false); } else { if (AMB.blockT) G.sfx.horn && G.sfx.horn(false); AMB.blockT = 0; }
    return [acc, st];
  }
  function ambPark() { const pl = AMB.plan; AMB.far = Math.hypot(pl.F[0] - AMB.x, pl.F[1] - AMB.z); if (AMB.far < 0.1) AMB.far = 0; pl.Lf += AMB.far; pl.F = [AMB.x, AMB.z]; AMB.v = 0; AMB.state = 'stopped'; AMB.lat = AMB.latT = 0; AMB.blockT = 0; G.sfx.horn && G.sfx.horn(false); } // where it could get to: the medic does the rest on foot
  function ambUpdate(dt) {
    if (!AMB.on) return;
    const pl = AMB.plan, [px, pz] = fwdOf(pl.h); AMB.t += dt;
    if (AMB.state === 'in') {
      const rem = (pl.F[0] - AMB.x) * px + (pl.F[1] - AMB.z) * pz, [acc] = ambDrive(dt, 1, Math.min(15, Math.sqrt(2 * 5.5 * Math.max(0, rem)) + 0.4), rem);
      AMB.pitch += (clamp(acc / dt, -9, 4) * -0.0045 - AMB.pitch) * Math.min(1, dt * 5);
      if (rem < 0.06 || AMB.blockT > (rem < 30 ? 2.5 : 7) || AMB.t > 40) ambPark();
    } else if (AMB.state === 'out') {
      const [acc, st] = ambDrive(dt, AMB.dir, AMB.dir < 0 ? 6 : 14, Math.max(0, AMB.maxDist - AMB.dist)); AMB.dist += st;
      AMB.pitch += (-(acc / dt) * 0.004 * AMB.dir - AMB.pitch) * Math.min(1, dt * 4);
      if ((AMB.dist > AMB.maxDist - 0.5 || AMB.t > 14) && !inView(AMB.x, AMB.z) || AMB.t > 45) { AMB.on = false; AMB.state = 'gone'; G.sfx.horn && G.sfx.horn(false); }
    } else { AMB.pitch *= Math.exp(-dt * 4); AMB.v = 0; }
    const [fx, fz] = fwdOf(AMB.h);
    // follow the ground (pitch from front/back wheels)
    const gf = G.ground(AMB.x + fx * 1.95, AMB.z + fz * 1.95), gb = G.ground(AMB.x - fx * 1.95, AMB.z - fz * 1.95);
    AMB.y = Math.max(gf, gb) * 0.5 + Math.min(gf, gb) * 0.5; AMB.pitch2 = -Math.atan2(gf - gb, 3.9);
    // siren volume by distance to the listener
    const cp = G.camera.position, d = Math.hypot(AMB.x - cp.x, AMB.z - cp.z);
    setSiren(AMB.siren ? clamp(1.25 - d / 140, 0, 1) * (AMB.sirenVol ?? 1) : 0);
    // traffic stops for the medic and for the patient on the asphalt (the ambulance itself is a body they see)
    if (G.Veh && AMB.state === 'stopped') {
      const obs = []; if (M.on) obs.push([M.x, M.z]); const P = G.Player; if (P && !P.vehicle) obs.push([P.x, P.z]);
      if (obs.length) for (const v of G.Veh.list) {
        if (v.mode !== 'traffic' || v.hidden || Math.abs(v.x - AMB.x) > 50 || Math.abs(v.z - AMB.z) > 50) continue;
        const vx = Math.sin(v.h), vz = Math.cos(v.h);
        for (const [ox, oz] of obs) { const dx = ox - v.x, dz = oz - v.z, al = dx * vx + dz * vz, lat = Math.abs(dx * vz - dz * vx); if (al > 0 && al < 13 && lat < 1.9) { v.stun = Math.max(v.stun || 0, 0.4); break; } }
      }
    }
  }
  function ambLeave() {
    const pl = AMB.plan; AMB.state = 'out'; AMB.v = 0; AMB.lat = AMB.latT = 0; AMB.blockT = 0; pl.h = AMB.h; AMB.dist = 0; AMB.t = 0; AMB.doorOpen = false;
    if (pl.Lf >= 24) { AMB.dir = 1; AMB.maxDist = pl.Lf + (inView(AMB.x + fwdOf(pl.h)[0] * pl.Lf, AMB.z + fwdOf(pl.h)[1] * pl.Lf) ? 0 : 6); } else { AMB.dir = -1; AMB.maxDist = Math.max(pl.L, 20); }
  }
  function ambDoorPos() { const [fx, fz] = fwdOf(AMB.h), [lx, lz] = leftOf(AMB.h); return [AMB.x + lx * 1.55 + fx * 1.35, AMB.z + lz * 1.55 + fz * 1.35]; }

  // ===================================================================== cinematic camera (wraps G.render)
  const cine = { w: 0, wt: 0, pos: new T.Vector3(), look: new T.Vector3(), fov: 50, tp: new T.Vector3(), tl: new T.Vector3(), tf: 50, snap: true, hide3D: false };
  const dummy = new T.PerspectiveCamera(); const gp = new T.Vector3(), gq = new T.Quaternion();
  let prevRender = null;
  function shot(px, py, pz, lx, ly, lz, fov = 50, snap = false) {
    // keep the camera out of buildings / under ground
    const origin = new T.Vector3(lx, ly, lz);
    const endpoint = new T.Vector3(px, py, pz);
    avoidCars(origin, endpoint);
    ({x:px,y:py,z:pz} = endpoint);
    const t = G.rayCols(lx, ly, lz, px, py, pz);
    if (t < 1) { const k = Math.max(0.15, t - 0.05); px = lx + (px - lx) * k; py = ly + (py - ly) * k; pz = lz + (pz - lz) * k; }
    py = Math.max(py, Math.max(G.ground(px, pz), G.WL) + 0.35);
    cine.tp.set(px, py, pz); cine.tl.set(lx, ly, lz); cine.tf = fov;
    if (snap || cine.snap) { cine.pos.copy(cine.tp); cine.look.copy(cine.tl); cine.fov = fov; cine.snap = false; }
  }
  function avoidCars(target, eye) {
    const delta = eye.clone().sub(target);
    const distance = delta.length();
    if (!distance) return;
    const ray = new T.Ray(), box = new T.Box3(), hit = new T.Vector3();
    let limit = distance;
    for (const car of G.Veh.list) {
      if (car.hidden || Math.abs(car.x-target.x)>distance+12 || Math.abs(car.z-target.z)>distance+12) continue;
      const yaw = -(car.h || 0), up = new T.Vector3(0,1,0);
      ray.origin.copy(target).sub(new T.Vector3(car.x,car.y || 0,car.z)).applyAxisAngle(up,yaw);
      ray.direction.copy(delta).normalize().applyAxisAngle(up,yaw);
      const w = (car.hw || 1)+.22, l = (car.hl || 2.5)+.22;
      box.min.set(-w,-.25,-l);
      box.max.set(w,car === BODY ? 3.25 : car.kind === 'car' ? 2.15 : 3.8,l);
      if (!box.containsPoint(ray.origin) && ray.intersectBox(box,hit)) limit = Math.min(limit,ray.origin.distanceTo(hit)-.15);
    }
    if (limit < distance) {
      if (limit < 1.25) eye.copy(target).add(new T.Vector3(.01,3.6,.01));
      else eye.copy(target).addScaledVector(delta,limit/distance);
    }
  }
  function cineUpdate(dt) {
    const k = Math.min(1, dt * 2.6);
    cine.pos.lerp(cine.tp, k); cine.look.lerp(cine.tl, Math.min(1, dt * 4)); cine.fov += (cine.tf - cine.fov) * k;
    if (S.mode === "scene") avoidCars(cine.look, cine.pos);
    cine.w += clamp(cine.wt - cine.w, -dt / (cine.outDur || 1), dt / (cine.inDur || 1.0));
  }
  function myRender() {
    if (cine.hide3D) return;
    const camera = G.camera;
    if (cine.w > 0.001) {
      const w = ease(cine.w);
      gp.copy(camera.position); gq.copy(camera.quaternion);
      dummy.position.copy(cine.pos); dummy.lookAt(cine.look);
      camera.position.lerpVectors(gp, cine.pos, w); camera.quaternion.slerpQuaternions(gq, dummy.quaternion, w);
      camera.fov = lerp(camera.fov, cine.fov, w); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    }
    if (prevRender) prevRender(); else G.renderer.render(G.scene, camera);
  }
  function setCinema(on) { document.body.classList.toggle('samuCine', on); lb.classList.toggle('on', on); block.style.display = on ? 'block' : 'none'; }

  // ===================================================================== cartoon cutscene (2D)
  const TOON_LEN = 9.7;
  const toon = { on: false, t: 0, done: null, iris: 0, map: null, frozen: false };
  const ctx = toonCv.getContext('2d');
  const INK = '#1b1226';
  let boil = 0;
  const hsh = (n) => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); n ^= n >>> 15; return ((n >>> 0) / 4294967295) * 2 - 1; };
  const jit = (x, y) => { const k = (Math.round(x * 0.37) * 73856093) ^ (Math.round(y * 0.37) * 19349663) ^ (boil * 83492791); return [x + hsh(k) * 1.7, y + hsh(k + 911) * 1.7]; };
  function pth(pts, close) { ctx.beginPath(); for (let i = 0; i < pts.length; i++) { const [a, b] = jit(pts[i][0], pts[i][1]); i ? ctx.lineTo(a, b) : ctx.moveTo(a, b); } if (close) ctx.closePath(); }
  function shp(pts, fill, lw = 5) { pth(pts, true); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.stroke(); } }
  function ln(pts, lw, col = INK) { pth(pts, false); ctx.lineWidth = lw; ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); }
  function elp(cx, cy, rx, ry, n = 22) { const p = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; p.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]); } return p; }
  function rr(x, y, w, h, r) { const p = [], c = [[x + w - r, y + r, -Math.PI / 2], [x + w - r, y + h - r, 0], [x + r, y + h - r, Math.PI / 2], [x + r, y + r, Math.PI]]; for (const [cx, cy, a0] of c) for (let i = 0; i <= 3; i++) { const a = a0 + (i / 3) * (Math.PI / 2); p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return p; }
  function limb(pts, w, col) { ln(pts, w + 7, INK); ln(pts, w, col); }
  function ttext(s, x, y, size, fill, rot = 0, stroke = '#fff') {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.font = `${size}px Anton,Impact,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.fillStyle = INK; ctx.fillText(s, size * 0.07, size * 0.09);
    ctx.lineWidth = size * 0.24; ctx.strokeStyle = INK; ctx.strokeText(s, 0, 0);
    ctx.lineWidth = size * 0.12; ctx.strokeStyle = stroke; ctx.strokeText(s, 0, 0);
    ctx.fillStyle = fill; ctx.fillText(s, 0, 0); ctx.restore();
  }
  function wavy(s, x, y, size, fill, t, amp = 12, stroke = '#fff') {
    ctx.font = `${size}px Anton,Impact,sans-serif`; const w = ctx.measureText(s).width; let cx = x - w / 2;
    for (let i = 0; i < s.length; i++) { const ch = s[i], cw = ctx.measureText(ch).width; ttext(ch, cx + cw / 2, y + Math.sin(t * 9 + i * 0.7) * amp, size * (1 + Math.sin(t * 7 + i) * 0.06), fill, Math.sin(t * 6 + i * 1.3) * 0.12, stroke); ctx.font = `${size}px Anton,Impact,sans-serif`; cx += cw * 0.98; }
  }
  function burst(x, y, r, n, fill, rot = 0) { const p = []; for (let i = 0; i < n * 2; i++) { const a = rot + (i / (n * 2)) * TAU, rr2 = i % 2 ? r * 0.62 : r; p.push([x + Math.cos(a) * rr2, y + Math.sin(a) * rr2]); } shp(p, fill, 5); }
  function bubble(x, y, w, h, s, tailX, tailY) {
    const p = rr(x - w / 2, y - h / 2, w, h, h * 0.45); shp(p, '#fff', 5);
    shp([[x - 18, y + h / 2 - 3], [tailX, tailY], [x + 14, y + h / 2 - 3]], '#fff', 5); ctx.fillStyle = '#fff'; ctx.fillRect(x - 15, y + h / 2 - 8, 26, 9);
    ctx.font = `${h * 0.5}px Anton,Impact,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = INK; ctx.fillText(s, x, y + 2);
  }
  function palette() {
    const n = G.U.night.value, sunset = G.PRESETS && G.PRESETS[G.timeIdx] && /p[oô]r/i.test(G.PRESETS[G.timeIdx].n || '');
    if (n > 0.5) return { top: '#141a46', bot: '#4b2a78', sun: '#fff4c8', far: '#2a1f55', bld: '#3a2f6a', win: '#ffd36b', night: true };
    if (sunset) return { top: '#5b3a9e', bot: '#ffb36b', sun: '#fff0a0', far: '#9b4a7a', bld: '#c0567a', win: '#ffe7a3', night: false };
    return { top: '#3fb4ff', bot: '#c5f1ff', sun: '#fff7b0', far: '#7bc4a0', bld: '#7fa6d6', win: '#e8f6ff', night: false };
  }
  // --- cartoon ambulance (facing right, origin = ground under the middle)
  function toonAmb(x, y, o = {}) {
    const t = o.t || 0;
    ctx.save(); ctx.translate(x, y); ctx.rotate(o.rot || 0); ctx.scale((o.sx || 1) * (o.s || 1), (o.sy || 1) * (o.s || 1));
    ctx.fillStyle = 'rgba(20,10,30,.25)'; ctx.beginPath(); ctx.ellipse(0, 4, 230, 18, 0, 0, TAU); ctx.fill();
    const bob = o.bob || 0; ctx.translate(0, bob);
    // body
    shp([[-212, -228], [86, -236], [112, -228], [166, -150], [206, -136], [218, -114], [218, -48], [206, -36], [-206, -36], [-214, -48]], '#fdfcf8', 6);
    shp([[-210, -110], [217, -110], [217, -80], [-210, -80]], '#e3261e', 0); ln([[-210, -76], [217, -76]], 6, '#ff8a1e');
    for (let i = 0; i < 12; i++) { const xx = -200 + i * 34; if (i % 2 === 0) { ctx.fillStyle = '#ffd23f'; ctx.fillRect(xx, -108, 17, 13); ctx.fillRect(xx + 17, -95, 17, 13); } }
    ln([[-210, -110], [217, -110]], 4); ln([[-210, -80], [217, -80]], 4);
    // cab window + driver
    shp([[96, -222], [116, -216], [160, -152], [96, -152]], '#9fe0ff', 5);
    if (o.driver) { ctx.save(); pth(elp(118, -176, 17, 19), true); ctx.fillStyle = '#e0a27a'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.stroke(); shp([[100, -186], [136, -190], [140, -198], [104, -202]], '#e3261e', 4); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(127, -177, 3.5, 0, TAU); ctx.fill(); ctx.restore(); }
    ln([[104, -212], [118, -170]], 5, 'rgba(255,255,255,.8)');
    // door + seams
    if (o.doorOpen) { shp([[86, -150], [86, -40], [40 - o.doorOpen * 10, -30], [40 - o.doorOpen * 10, -160]], '#e9e6de', 5); }
    else { ln([[86, -150], [86, -40]], 3); ln([[164, -140], [164, -40]], 3); shp(rr(96, -132, 22, 8, 3), '#777', 2); }
    ln([[-20, -224], [-20, -40]], 3);
    // lettering
    ttext('SAMU 192', -52, -168, 46, '#e3261e', 0, '#fff');
    // star of life
    ctx.save(); ctx.translate(-176, -186); for (let k = 0; k < 3; k++) { ctx.save(); ctx.rotate(k * Math.PI / 3); shp(rr(-7, -24, 14, 48, 4), '#1d5fd6', 3); ctx.restore(); } ctx.restore();
    // light bar
    shp(rr(-10, -256, 100, 20, 7), '#2b2d31', 4);
    const fl = Math.floor(t * 8) % 2;
    for (const [lx, on] of [[8, fl], [64, 1 - fl]]) {
      if (on) { ctx.save(); ctx.globalAlpha = 0.5; burst(lx + 8, -254, 70 + Math.sin(t * 30) * 8, 9, '#ff4a2a', t * 3); ctx.restore(); }
      shp(rr(lx - 6, -270, 30, 18, 7), on ? '#ff3b2a' : '#8a1a14', 4);
    }
    shp(rr(-210, -238, 18, 14, 4), fl ? '#ff3b2a' : '#8a1a14', 3);
    // lights + bumper
    shp(elp(210, -98, 9, 14), '#fff39a', 4); shp(rr(-216, -112, 10, 28, 3), '#d7141a', 3);
    shp(rr(150, -48, 72, 16, 6), '#3a3a44', 4); shp(rr(-216, -48, 60, 16, 6), '#3a3a44', 4);
    // wheels
    for (const wx of [-128, 132]) {
      ctx.save(); ctx.translate(wx, -36); shp(elp(0, 0, 40, 40), '#2a2a33', 6); shp(elp(0, 0, 20, 20), '#cfd3da', 4);
      ctx.rotate(o.wheel || 0); for (let k = 0; k < 3; k++) { ctx.rotate(TAU / 3); ln([[0, 0], [0, -17]], 4); } ctx.restore();
    }
    ctx.restore();
  }
  // --- cartoon paramedic (feet at origin, facing right)
  function toonMedic(x, y, o = {}) {
    const ph = o.ph || 0, run = o.run ?? 1, sc = o.s || 1;
    ctx.save(); ctx.translate(x, y); ctx.scale(sc * (o.flip ? -1 : 1), sc); ctx.rotate(o.rot || 0);
    const bob = -Math.abs(Math.sin(ph)) * 10 * run, lean = 0.16 * run;
    const hip = [0, -92 + bob], sh = [10 + lean * 60, -158 + bob];
    const leg = (p, col) => { const a = Math.sin(p) * 0.95 * run, kb = Math.max(0, -Math.cos(p)) * 1.3 * run + 0.15; const k = [hip[0] + Math.sin(a) * 46, hip[1] + Math.cos(a) * 46], f = [k[0] + Math.sin(a - kb) * 46, k[1] + Math.cos(a - kb) * 46]; limb([hip, k, f], 20, col); shp(elp(f[0] + 9, f[1] + 2, 16, 8), '#222', 4); };
    const arm = (p, col) => { const a = -Math.sin(p) * 1.1 * run + 0.2, e = [sh[0] + Math.sin(a) * 36, sh[1] + Math.cos(a) * 36], hd = [e[0] + Math.sin(a + 1.3) * 32, e[1] - Math.cos(a + 1.3) * 32 * -1]; limb([sh, e, hd], 15, col); shp(elp(hd[0], hd[1], 9, 9), '#e0a27a', 3); return hd; };
    leg(ph + Math.PI, '#1f3a6e'); arm(ph, '#d9541a');
    // torso
    ctx.save(); ctx.translate(5, -125 + bob); ctx.rotate(lean); shp(rr(-30, -40, 60, 78, 16), '#ff6a1a', 6); ln([[-28, 4], [28, 4]], 9, '#f4f4f4'); ln([[-28, 4], [28, 4]], 3, '#c9c9c9'); ctx.restore();
    leg(ph, '#2c4f8f');
    const hand = arm(ph + Math.PI, '#ff6a1a');
    if (o.bag !== false) { ctx.save(); ctx.translate(hand[0], hand[1] + 14); shp(rr(-22, -4, 44, 30, 6), '#d7141a', 4); ctx.fillStyle = '#fff'; ctx.fillRect(-4, 0, 8, 22); ctx.fillRect(-11, 7, 22, 8); ctx.restore(); }
    // head
    const hx = 18 + lean * 70, hy = -198 + bob;
    shp(elp(hx, hy, 36, 34), '#e0a27a', 6); shp(elp(hx - 24, hy + 4, 8, 11), '#d08f68', 4);
    shp(elp(hx + 15, hy - 4, 10, 12), '#fff', 3); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(hx + 19, hy - 3, 4.5, 0, TAU); ctx.fill();
    ln([[hx + 4, hy - 20], [hx + 26, hy - 16]], 5);
    shp(elp(hx + 36, hy + 4, 7, 6), '#d08f68', 3);
    if (o.mouth === 'smile') ln([[hx + 10, hy + 16], [hx + 20, hy + 21], [hx + 30, hy + 16]], 4);
    else shp([[hx + 12, hy + 13], [hx + 32, hy + 12], [hx + 26, hy + 24], [hx + 16, hy + 23]], '#8a1f2a', 3);
    // cap
    shp([[hx - 36, hy - 8], [hx - 30, hy - 30], [hx, hy - 40], [hx + 30, hy - 28], [hx + 34, hy - 14]], '#e3261e', 5);
    shp([[hx + 20, hy - 16], [hx + 60, hy - 12], [hx + 56, hy - 5], [hx + 22, hy - 7]], '#b8121a', 4);
    ctx.fillStyle = '#fff'; ctx.fillRect(hx - 6, hy - 32, 6, 16); ctx.fillRect(hx - 11, hy - 27, 16, 6);
    ctx.restore();
  }
  function palm(x, y, s, t) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    limb([[0, 0], [8, -80], [20, -160], [36, -230]], 16, '#8a5a32');
    for (let k = 0; k < 6; k++) { const a = -Math.PI / 2 + (k - 2.5) * 0.55 + Math.sin(t * 2 + k) * 0.05, l = 110; const p = [[36, -230], [36 + Math.cos(a) * l * 0.5, -230 + Math.sin(a) * l * 0.5 - 18], [36 + Math.cos(a) * l, -230 + Math.sin(a) * l + 30]]; ln(p, 22, INK); ln(p, 14, '#2f9e4f'); }
    shp(elp(32, -226, 12, 10), '#6b3f1e', 4);
    ctx.restore();
  }
  function sky(p, W) {
    const gr = ctx.createLinearGradient(0, 0, 0, 900); gr.addColorStop(0, p.top); gr.addColorStop(0.75, p.bot); ctx.fillStyle = gr; ctx.fillRect(-W, -100, W * 3, 1100);
  }
  function smoke(x, y, r, a) { ctx.save(); ctx.globalAlpha = a; shp(elp(x, y, r, r * 0.8, 14), '#f2efe8', 4); ctx.restore(); }
  function wipe(t, c) { const k = (t - (c - 0.2)) / 0.4; if (k <= 0 || k >= 1) return; ctx.save(); ctx.rotate(-0.25); const x = lerp(-2600, 2600, k); ctx.fillStyle = '#ffd23f'; ctx.fillRect(x - 900, -900, 1800, 2900); ctx.fillStyle = '#e3261e'; ctx.fillRect(x - 900, -900, 120, 2900); ctx.fillRect(x + 780, -900, 120, 2900); ctx.restore(); }

  function zoneLabel(x, z) {
    if (G.isDeepWater(x, z, 0.3) && x > 600) return 'MAR DE SOLMAR';
    if (Math.abs(z) < 45 && x > G.PIER.x0 && x < G.PIER.x1) return 'PÍER DA RODA-GIGANTE';
    if (Math.hypot(x - G.LIGHTHOUSE.x, z - G.LIGHTHOUSE.z) < 130) return 'FAROL DA PONTA';
    if (x > G.PROM.x0) return 'PRAIA DE SOLMAR';
    if (x > 280) return 'AVENIDA ATLÂNTICA';
    if (Math.hypot(x + 150, z - 50) < 260) return 'CENTRO FINANCEIRO';
    if (x < G.X0 - 40 || Math.abs(z) > G.ZMAX + 40) return 'SERRA VERDE';
    return z < 0 ? 'BAIRRO NORTE' : 'BAIRRO SUL';
  }
  function drawMap(lt, p) {
    const m = toon.map, cx = m.x, cz = m.z, S = 1.9; // px per metre
    const MX = (x) => 800 + (x - cx) * S, MY = (z) => 470 + (z - cz) * S;
    ctx.save(); ctx.translate(800, 450); ctx.rotate(-0.02); ctx.translate(-800, -450);
    ctx.fillStyle = '#f6e7c8'; ctx.fillRect(-400, -200, 2400, 1300);
    shp(rr(110, 90, 1380, 760, 26), '#a7d98a', 8);
    ctx.save(); pth(rr(110, 90, 1380, 760, 26), true); ctx.clip();
    // city ground (roads)
    ctx.fillStyle = '#8d909b'; ctx.fillRect(MX(G.X0 - 8), MY(G.Z0 - 8), (G.XMAX - G.X0 + 16) * S, (G.ZMAX - G.Z0 + 16) * S);
    for (let i = 0; i < G.NX - 1; i++) for (let j = 0; j < G.NZ - 1; j++) {
      const [bx, bz] = G.blockCenter(i, j); const x0 = MX(bx - 42), y0 = MY(bz - 42); if (x0 > 1600 || y0 > 1000 || x0 < -200 || y0 < -200) continue;
      shp(rr(x0, y0, 84 * S, 84 * S, 10), G.parkSet && G.parkSet.has(i + ',' + j) ? '#7cc46a' : '#fff4dc', 3);
    }
    // calçadão + sand + sea
    ctx.fillStyle = '#e9dcc2'; ctx.fillRect(MX(G.PROM.x0), -200, (G.PROM.x1 - G.PROM.x0) * S, 1400);
    const coast = []; for (let y = -200; y <= 1200; y += 30) { const z = cz + (y - 470) / S; coast.push([MX(G.coastX(z)), y]); }
    shp([[MX(G.PROM.x1), -200], ...coast, [MX(G.PROM.x1), 1200]], '#ffe08a', 0);
    shp([...coast, [2000, 1200], [2000, -200]], '#3fb4e8', 5);
    for (let k = 0; k < 14; k++) { const yy = -100 + k * 90, xx = MX(G.coastX(cz + (yy - 470) / S)) + 60 + (k % 3) * 50; ln([[xx, yy], [xx + 14, yy - 8], [xx + 28, yy], [xx + 42, yy - 8]], 4, '#e8fbff'); }
    // pier
    ctx.fillStyle = '#9a6a42'; ctx.fillRect(MX(G.PIER.x0), MY(-G.PIER.hw), (G.PIER.x1 - G.PIER.x0) * S, G.PIER.hw * 2 * S);
    ctx.restore();
    // route (dashed) along the grid into the pin
    const route = m.route.map(([x, z]) => [MX(x), MY(z)]);
    let tot = 0; const seg = []; for (let i = 1; i < route.length; i++) { const l = Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]); seg.push(l); tot += l; }
    ctx.setLineDash([22, 16]); ctx.lineDashOffset = -lt * 120; ln(route, 9, '#e3261e'); ctx.setLineDash([]);
    const k = ease((lt - 0.25) / 1.15) * tot; let acc = 0, ax = route[0][0], ay = route[0][1], ang = 0;
    for (let i = 0; i < seg.length; i++) { if (acc + seg[i] >= k) { const f = (k - acc) / (seg[i] || 1); ax = lerp(route[i][0], route[i + 1][0], f); ay = lerp(route[i][1], route[i + 1][1], f); ang = Math.atan2(route[i + 1][1] - route[i][1], route[i + 1][0] - route[i][0]); break; } acc += seg[i]; ax = route[i + 1][0]; ay = route[i + 1][1]; }
    // pin
    const px = MX(cx), py = MY(cz), drop = lt < 0.15 ? -1 : clamp((lt - 0.15) / 0.35, 0, 1);
    if (drop >= 0) {
      const bounce = drop < 1 ? -500 * (1 - drop) * (1 - drop) : -Math.abs(Math.sin((lt - 0.5) * 9)) * 18 * Math.exp(-(lt - 0.5) * 4);
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(px, py, 22 * (0.4 + drop * 0.6), 8, 0, 0, TAU); ctx.fill();
      ctx.save(); ctx.translate(px, py + bounce); shp([[0, 0], [-30, -52], [-34, -78], [-22, -100], [0, -108], [22, -100], [34, -78], [30, -52]], '#e3261e', 6); shp(elp(0, -76, 13, 13), '#fff', 4); ctx.restore();
      if (drop >= 1) { ttext('VOCÊ', px, py + 34, 34, '#fff'); ttext(m.zone, px, py + 72, 26, '#ffd23f'); }
    }
    // ambulance icon
    ctx.save(); ctx.translate(ax, ay); const flip = Math.cos(ang) < -0.1; ctx.scale(flip ? -1 : 1, 1); toonAmb(0, 18, { s: 0.24, t: lt * 3, wheel: lt * 20, bob: -Math.abs(Math.sin(lt * 20)) * 6 }); ctx.restore();
    ctx.restore();
    // header banner
    ctx.save(); ctx.translate(800, 90); ctx.rotate(-0.03); shp(rr(-360, -48, 720, 96, 20), '#ffd23f', 7); ttext('SAMU 192 A CAMINHO!', 0, 2, 64, '#e3261e'); ctx.restore();
  }
  function drawToon(t) {
    const W = toonCv.width, H = toonCv.height;
    t = Math.floor(t * 24) / 24; boil = Math.floor(t * 8);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
    const s = Math.max(W / 1600, H / 900); ctx.setTransform(s, 0, 0, s, (W - 1600 * s) / 2, (H - 900 * s) / 2);
    const p = toon.pal;
    let shake = 0;
    if (t < 2.8) { // -------- scene 1: SAMU base
      const lt = t; shake = lt > 2.05 && lt < 2.35 ? 7 : lt < 1.2 ? 1.5 : 0;
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
      sky(p, 1600);
      shp(elp(1320, 160, 70, 70), p.sun, 0);
      palm(1490, 780, 1.1, t);
      shp([[150, 780], [150, 150], [1420, 150], [1420, 780]], '#f1dcb4', 7);
      shp([[130, 150], [1440, 150], [1440, 118], [130, 118]], '#d9b98a', 6);
      for (let i = 0; i < 3; i++) shp(rr(200 + i * 120, 430, 80, 120, 6), p.night ? '#ffd36b' : '#9fd4f0', 5);
      shp([[520, 780], [520, 360], [1190, 360], [1190, 780]], '#3a2f45', 7);
      for (let i = 0; i < 4; i++) ln([[524, 372 + i * 12], [1186, 372 + i * 12]], 4, '#8a8f99');
      shp(rr(590, 210, 530, 112, 14), '#ffffff', 7); ttext('SAMU 192', 740, 266, 74, '#e3261e', 0, '#fff'); ttext('BASE SOLMAR', 1012, 268, 38, '#1d4fb0', 0, '#fff');
      // wall beacon
      const on = Math.floor(lt * 6) % 2; if (on) { ctx.save(); ctx.globalAlpha = 0.45; burst(400, 290, 110, 10, '#ff4a2a', lt * 4); ctx.restore(); }
      shp([[370, 300], [370, 282], [385, 262], [415, 262], [430, 282], [430, 300]], on ? '#ff3b2a' : '#8a1a14', 5); shp(rr(360, 298, 80, 16, 4), '#555', 4);
      // phone ringing
      shp(rr(1270, 420, 90, 120, 12), '#e3261e', 6); shp(rr(1282, 400 + (lt < 1.3 ? Math.sin(lt * 60) * 6 : 0), 66, 30, 12), '#2b2d31', 5);
      if (lt < 1.4) { burst(1310, 340, 90, 11, '#fff7a0', lt); ttext('TRIIIM!', 1310, 338, 46, '#e3261e', -0.12 + Math.sin(lt * 40) * 0.05); }
      // ground
      shp([[-100, 780], [1700, 780], [1700, 820], [-100, 820]], '#d6c7a8', 5); ctx.fillStyle = '#4c4b57'; ctx.fillRect(-100, 818, 1800, 200);
      // ambulance (parked, then off to the right)
      let ax = 850, rot = 0, sx = 1, sy = 1;
      if (lt > 2.25) { const k = lt - 2.25; ax += k * k * 2600; rot = -0.04; sx = 1.08; sy = 0.95; }
      if (lt > 2.05 && lt < 2.25) { sx = 1 - 0.04 * Math.sin((lt - 2.05) * 30); sy = 1 + 0.04 * Math.sin((lt - 2.05) * 30); }
      if (lt > 2.25) { for (let i = 0; i < 6; i++) smoke(ax - 260 - i * 50, 790 - i * 6, 26 + i * 6, 0.85 - i * 0.12); for (let i = 0; i < 5; i++) ln([[ax - 300 - i * 80, 700 - i * 40], [ax - 520 - i * 80, 700 - i * 40]], 6); }
      toonAmb(ax, 815, { t: lt, wheel: lt > 2.25 ? (lt - 2.25) * 40 : 0, driver: lt > 2.05, rot, sx, sy, doorOpen: lt > 1.5 && lt < 2.05 ? 1 : 0 });
      // medic run + jump
      if (lt < 2.0) {
        let mx, my = 815, rot2 = 0, sc = 1;
        if (lt < 1.55) { mx = lerp(-120, 760, ease(lt / 1.55) * 0.7 + (lt / 1.55) * 0.3); }
        else { const k = (lt - 1.55) / 0.45; mx = lerp(760, 940, k); my = 815 - Math.sin(k * Math.PI) * 150 - k * 40; rot2 = k * 0.5; sc = 1 - k * 0.45; }
        toonMedic(mx, my, { ph: lt * 15, run: lt < 1.55 ? 1 : 0.3, rot: rot2, s: sc });
        if (lt > 0.3 && lt < 1.4) bubble(mx + 40, my - 300, 240, 70, 'BORA, BORA!', mx + 20, my - 250);
        if (lt > 1.55) ttext('VUPT!', 900, 560, 52, '#ffd23f', -0.2);
      }
      if (lt > 2.0 && lt < 2.5) { burst(980, 600, 120, 12, '#fff7a0', 0.3); ttext('BLAM!', 980, 600, 70, '#e3261e', -0.15); }
      if (lt > 2.3) { ttext('VRUUUM!', 1200, 600, 64, '#ff8a1e', -0.1); }
      wipe(t, 2.8);
    } else if (t < 6.2) { // -------- scene 2: racing through the city
      const lt = t - 2.8, X = lt * 1500;
      sky(p, 1600);
      if (p.night) shp(elp(1250, 150, 55, 55), p.sun, 5); else { ctx.save(); ctx.globalAlpha = 0.35; burst(1250, 170, 210, 14, '#fff7c0', lt * 0.4); ctx.restore(); shp(elp(1250, 170, 85, 85), p.sun, 0); }
      // mountains
      const mt = []; for (let x = -100; x <= 1800; x += 50) { const wx = x + X * 0.05; mt.push([x, 470 - Math.abs(Math.sin(wx * 0.004)) * 140 - Math.sin(wx * 0.011) * 40]); }
      shp([[-100, 700], ...mt, [1800, 700]], p.far, 5);
      // ferris wheel (layer .3)
      const fx = 1900 - X * 0.3; if (fx > -400 && fx < 2000) {
        ctx.save(); ctx.translate(fx, 330); const R = 190; ln([[-90, 300], [0, 0], [90, 300]], 12, INK); ln([[-90, 300], [0, 0], [90, 300]], 6, '#ff6fa0');
        ctx.rotate(lt * 0.6); pth(elp(0, 0, R, R, 40), true); ctx.lineWidth = 12; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 6; ctx.strokeStyle = '#ff6fa0'; ctx.stroke();
        for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; ln([[0, 0], [Math.cos(a) * R, Math.sin(a) * R]], 3, INK); ctx.save(); ctx.translate(Math.cos(a) * R, Math.sin(a) * R); ctx.rotate(-lt * 0.6); shp(rr(-14, 0, 28, 24, 6), ['#ffd23f', '#3fb4ff', '#e3261e'][k % 3], 4); ctx.restore(); }
        shp(elp(0, 0, 20, 20), '#fff', 5); ctx.restore();
      }
      // skyline (layer .25)
      const bw = 150, o1 = X * 0.25, k0 = Math.floor(o1 / bw);
      for (let k = k0 - 1; k < k0 + 14; k++) { const bx = k * bw - o1, hh = 180 + (hsh(k * 31) * 0.5 + 0.5) * 230, ww = bw - 16; shp([[bx, 640], [bx, 640 - hh], [bx + ww, 640 - hh], [bx + ww, 640]], p.bld, 5); for (let r = 0; r < Math.floor(hh / 46) - 1; r++) for (let c = 0; c < 3; c++) if (hsh(k * 97 + r * 13 + c) > -0.3) { ctx.fillStyle = p.win; ctx.fillRect(bx + 16 + c * 40, 640 - hh + 22 + r * 46, 22, 26); } }
      // calçadão (wave mosaic)
      ctx.fillStyle = '#f7f3ea'; ctx.fillRect(-100, 630, 1800, 52); ctx.save(); ctx.beginPath(); ctx.rect(-100, 630, 1800, 52); ctx.clip();
      for (let r = 0; r < 3; r++) { const pts = []; for (let x = -120; x < 1760; x += 20) pts.push([x, 642 + r * 16 + Math.sin((x + X * 0.6) * 0.035 + r) * 7]); ln(pts, 6, '#222'); } ctx.restore(); ln([[-100, 630], [1800, 630]], 5); ln([[-100, 682], [1800, 682]], 5);
      // palms (layer .7)
      const pw = 420, o2 = X * 0.7, j0 = Math.floor(o2 / pw); for (let k = j0 - 1; k < j0 + 6; k++) palm(k * pw - o2 + 100, 660, 0.9, t);
      // road
      ctx.fillStyle = '#4c4b57'; ctx.fillRect(-100, 682, 1800, 300); ln([[-100, 686], [1800, 686]], 6);
      const dw = 160, o3 = X % dw; for (let x = -o3 - dw; x < 1700; x += dw) shp(rr(x, 800, 90, 12, 5), '#f4f4f4', 3);
      // speed lines
      ctx.save(); ctx.globalAlpha = 0.55; for (let i = 0; i < 12; i++) { const yy = 120 + ((i * 137) % 640), xx = 1700 - ((lt * 2600 + i * 410) % 2200); ln([[xx, yy], [xx + 260, yy]], 4, '#fff'); } ctx.restore();
      // ambulance
      let ay = 845, rot = 0; const hop = lt > 1.85 && lt < 2.45 ? (lt - 1.85) / 0.6 : -1;
      if (hop >= 0) { ay -= Math.sin(hop * Math.PI) * 110; rot = lerp(-0.12, 0.08, hop); }
      const ax = 700 + Math.sin(lt * 1.6) * 60;
      for (let i = 0; i < 5; i++) smoke(ax - 250 - ((lt * 600 + i * 80) % 400), ay - 40 - i * 4, 14 + ((lt * 600 + i * 80) % 400) * 0.08, 0.8 - ((lt * 600 + i * 80) % 400) / 500);
      toonAmb(ax, ay, { t: lt, wheel: lt * 40, driver: true, rot, s: 1.25, bob: hop >= 0 ? 0 : -Math.abs(Math.sin(lt * 22)) * 6, sx: 1.03 });
      if (hop >= 0 && hop < 0.6) ttext('BOING!', ax - 120, ay - 330, 58, '#3fb4ff', -0.2);
      if (lt > 0.15 && lt < 1.7) wavy('UIÓÓÓ', ax - 120, ay - 430, 86, '#e3261e', lt, 14);
      if (lt > 2.2 && lt < 3.35) wavy('UIÓÓÓ  UIÓÓÓ', ax + 170, ay - 440, 78, '#e3261e', lt, 14);
      // foreground lamppost (layer 1.6)
      const lp = 1100, o4 = X * 1.6, q0 = Math.floor(o4 / lp); for (let k = q0; k < q0 + 3; k++) { const lx2 = k * lp - o4 + 300; limb([[lx2, 1000], [lx2, 300], [lx2 + 60, 280]], 22, '#2b2d31'); }
      wipe(t, 6.2);
    } else if (t < 7.8) { // -------- scene 3: map + pin
      drawMap(t - 6.2, p);
      wipe(t, 7.8);
    } else { // -------- scene 4: skid stop next to the body
      const lt = t - 7.8;
      shake = lt > 0.55 && lt < 0.75 ? 8 : 0; ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
      sky(p, 1600);
      const bw = 210; for (let k = 0; k < 9; k++) { const bx = -100 + k * bw, hh = 260 + (hsh(k * 7 + 3) * 0.5 + 0.5) * 220; shp([[bx, 640], [bx, 640 - hh], [bx + bw - 20, 640 - hh], [bx + bw - 20, 640]], p.bld, 5); for (let r = 0; r < Math.floor(hh / 52) - 1; r++) for (let c = 0; c < 4; c++) { ctx.fillStyle = p.win; ctx.fillRect(bx + 18 + c * 44, 640 - hh + 24 + r * 52, 24, 28); } }
      palm(120, 700, 1, t); palm(1500, 700, 1.05, t + 1);
      ctx.fillStyle = '#d6c7a8'; ctx.fillRect(-100, 640, 1800, 90); ln([[-100, 730], [1800, 730]], 6);
      ctx.fillStyle = '#4c4b57'; ctx.fillRect(-100, 732, 1800, 300);
      // the player, lying KO with stars
      ctx.save(); ctx.translate(1180, 712);
      limb([[-70, -6], [-10, -4]], 22, '#2f6fbf'); limb([[-10, -4], [60, -8], [110, 0]], 18, '#2b2b33'); limb([[-10, -4], [62, 12], [118, 14]], 18, '#2b2b33');
      limb([[-40, -10], [-20, -50], [10, -56]], 13, '#2f6fbf');
      shp(elp(-100, -14, 34, 30), '#c48c66', 6);
      for (const [ex, ey] of [[-112, -24], [-92, -24]]) { ln([[ex - 7, ey - 7], [ex + 7, ey + 7]], 4); ln([[ex + 7, ey - 7], [ex - 7, ey + 7]], 4); }
      for (let k = 0; k < 3; k++) { const a = lt * 4 + k * TAU / 3; ttext('★', -100 + Math.cos(a) * 50, -60 + Math.sin(a) * 14, 30, '#ffd23f'); }
      ctx.restore();
      // ambulance skids in
      const k = clamp(lt / 0.62, 0, 1), ax = lerp(-450, 640, 1 - Math.pow(1 - k, 3));
      let rot = 0, sx = 1, sy = 1; if (lt > 0.62 && lt < 1.0) { const q = (lt - 0.62) / 0.38; rot = Math.sin(q * Math.PI * 2) * 0.05 * (1 - q); sx = 1 + Math.sin(q * Math.PI * 3) * 0.05 * (1 - q); sy = 2 - sx; }
      if (lt > 0.1) { ctx.save(); ctx.globalAlpha = 0.7; ln([[ax - 620, 812], [ax - 140, 812]], 10, '#1d1b22'); ln([[ax - 600, 790], [ax + 120, 790]], 8, '#1d1b22'); ctx.restore(); }
      if (lt > 0.25 && lt < 1.3) for (let i = 0; i < 7; i++) smoke(ax - 120 - i * 55 + (lt * 40), 800 - i * 10 - (lt - 0.25) * 60, 28 + i * 7 + (lt - 0.25) * 30, Math.max(0, 0.9 - (lt - 0.25) * 0.8 - i * 0.05));
      toonAmb(ax, 815, { t: lt, wheel: lt < 0.62 ? lt * 40 : 24.8, driver: lt < 1.0, rot, sx, sy, doorOpen: lt > 1.0 ? 1 : 0 });
      if (lt > 0.15 && lt < 1.1) ttext('SCREEEECH!', 520, 430, 80, '#ffd23f', -0.08);
      if (lt > 1.02) { const q = clamp((lt - 1.02) / 0.4, 0, 1); toonMedic(lerp(760, 960, q), 815 - Math.sin(q * Math.PI) * 90, { ph: lt * 15, run: 1 }); if (lt > 1.15) bubble(1000, 470, 330, 72, 'AGUENTA FIRME!', 980, 540); }
      // iris close on the body
      if (lt > 1.5) { const q = clamp((lt - 1.5) / 0.4, 0, 1), R = lerp(1900, 0, ease(q)); ctx.save(); ctx.fillStyle = '#000'; ctx.beginPath(); ctx.rect(-400, -300, 2400, 1500); ctx.arc(1100, 690, Math.max(0.1, R), 0, TAU, true); ctx.fill('evenodd'); ctx.restore(); }
    }
    // paper grain + vignette
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (toon.grain) { ctx.globalAlpha = 0.07; ctx.fillStyle = toon.grain; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.7); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(20,5,30,.35)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }
  function grain() { const c = G.cv(256, 256), g = c.getContext('2d'), d = g.createImageData(256, 256); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); return ctx.createPattern(c, 'repeat'); }
  function toonStart(map, done) {
    const dpr = Math.min(devicePixelRatio || 1, 2); toonCv.width = Math.round(innerWidth * dpr); toonCv.height = Math.round(innerHeight * dpr);
    toonCv.style.display = 'block'; toon.on = true; toon.t = 0; toon.done = done; toon.map = map; toon.pal = palette(); toon.iris = 0; toon.cues = {};
    if (!toon.grain) toon.grain = grain();
    if (document.fonts && document.fonts.load) document.fonts.load('40px Anton').catch(() => {});
    cine.hide3D = true;
  }
  function toonCue(t) {
    const c = toon.cues, at = (k, tt, f) => { if (t >= tt && !c[k]) { c[k] = 1; try { f(); } catch (e) {} } };
    at('ring', 0.05, SND.ring); at('whoosh1', 1.55, SND.whoosh); at('blam', 2.02, SND.blam); at('rev', 2.2, SND.rev);
    at('sirenOn', 2.3, () => setSiren(1)); at('boing', 4.65, SND.boing); at('w2', 6.05, SND.whoosh); at('pop', 6.4, SND.pop);
    at('w3', 7.65, SND.whoosh); at('skid', 7.95, SND.skid); at('sirenOff', 8.5, () => setSiren(0)); at('blam2', 8.8, SND.blam);
  }
  function toonUpdate(dt) {
    if (!toon.on) return;
    if (toon.iris > 0) { // iris-open into the 3D scene
      toon.iris += dt; const W = toonCv.width, H = toonCv.height, q = ease(toon.iris / 0.7), R = Math.hypot(W, H) * q;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H); ctx.fillStyle = '#000'; ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(W / 2, H * 0.55, Math.max(0.1, R), 0, TAU, true); ctx.fill('evenodd');
      if (toon.iris > 0.7) { toon.on = false; toonCv.style.display = 'none'; }
      return;
    }
    if (!toon.frozen) toon.t += dt;
    toonCue(toon.t);
    drawToon(Math.min(toon.t, TOON_LEN));
    if (toon.t >= TOON_LEN) toonEnd();
  }
  function toonEnd() { if (toon.iris > 0) return; setSiren(0); toon.iris = 0.0001; cine.hide3D = false; const d = toon.done; toon.done = null; d && d(); }
  toonCv.addEventListener('pointerdown', (e) => { e.preventDefault(); if (toon.on && toon.t > 0.4 && toon.iris === 0) toonEnd(); });

  // ===================================================================== state
  const S = { mode: 'idle', t: 0, ph: '', pt: 0 };
  const P = () => G.Player;
  const H = () => G.Health;
  function hpBar() { const h = H(); if (h && h.heal) h.heal(0); }
  function causeText(src) {
    const s = String(src || '');
    if (/car|atrop/.test(s)) return 'ATROPELADO'; if (/crash|bat/.test(s)) return 'BATIDA FEIA'; if (/gun|shot|bullet|cop|tiro|pol/.test(s)) return 'BALEADO';
    if (/fall|queda/.test(s)) return 'QUEDA FEIA'; if (/drown|agua|água|sea/.test(s)) return 'AFOGADO'; if (/fire|explo/.test(s)) return 'EXPLODIU'; return 'FIM DA LINHA';
  }
  function hipsWorld() { const p = P(), c = p.c; if (c) { bonesOf(c).Hips.getWorldPosition(_v1); if (isFinite(_v1.x) && isFinite(_v1.z) && Math.hypot(_v1.x - p.x, _v1.z - p.z) < 3) return _v1.clone(); } return new T.Vector3(p.x, p.y, p.z); }

  // ---------------------------------------------------------------- death
  function die(src) {
    const p = P(), h = H(); if (!p || !h) return;
    if (S.mode === 'dying' || S.mode === 'toon' || S.mode === 'scene') return;
    if (S.mode === 'call') abortCall();
    h.dead = true; h.hp = 0; hpBar();
    if (p.vehicle) { const v = p.vehicle; const at = G.Veh.exit(v); p.exitVehicle(at); G.sfx.engine && G.sfx.engine(false); G.sfx.horn && G.sfx.horn(false); }
    S.water = !!p.swim || G.isDeepWater(p.x, p.z, 1.0);
    if (p.fall) p.fall.lie = 1e9; // (a car hit creates its fall right after this damage call — see dyingUpdate)
    if (G.clearWanted) try { G.clearWanted(); } catch (e) {}
    S.mode = 'dying'; S.t = 0; S.src = src; S.btns = false;
    // camera starts from the gameplay view and rises into a slow top-down orbit
    cine.yaw0 = Math.atan2(G.camera.position.x - p.x, G.camera.position.z - p.z);
    cine.snap = true; cine.wt = 1; cine.inDur = 1.4; cine.outDur = 1;
    G.timeWarp = 1;
    death.querySelector('.cause').textContent = causeText(src);
    const fee = Math.round(Math.max(0, G.money || 0) * 0.1); S.fee = fee; $('samuFee').textContent = fee ? `conta do hospital: $${fee.toLocaleString('pt-BR')}` : 'atendimento gratuito';
    btnRow.classList.remove('on'); death.classList.remove('on'); death.style.display = 'block'; void death.offsetWidth;
    $('c').classList.add('samuDead'); document.body.classList.add('samuCine');
    SND.boom();
  }
  function dyingUpdate(dt) {
    S.t += dt; const p = P();
    if (!p.fall) p.fall = { t: 0, vx: (p.vx || 0) * 0.5, vz: (p.vz || 0) * 0.5, vy: 0, ang: p.c ? p.c.root.rotation.x : 0, lie: 1e9 }; else p.fall.lie = 1e9;
    G.timeWarp = S.t < 0.25 ? lerp(1, 0.28, S.t / 0.25) : 0.28;
    if (S.t > 0.45 && !death.classList.contains('on')) { death.classList.add('on'); SND.thump(); }
    if (S.t > 2.0 && !S.btns) { S.btns = true; btnRow.classList.add('on'); }
    const c = p.c; if (c) {
      if (S.water) { p.y = G.WL - 0.15; c.root.position.y = G.WL - 0.12; p.fall.vy = 0; }
      const hp = hipsWorld(), a = cine.yaw0 + S.t * 0.12, r = lerp(5, 7.5, ease(S.t / 4)), hh = lerp(2.2, 8.5, ease(S.t / 4));
      shot(hp.x + Math.sin(a) * r, hp.y + hh, hp.z + Math.cos(a) * r, hp.x, hp.y + 0.2, hp.z, 55);
    }
  }
  function leaveDeathScreen() {
    death.classList.remove('on'); btnRow.classList.remove('on'); death.style.display = 'none';
    $('c').classList.remove('samuDead'); G.timeWarp = 1;
  }
  function respawnHospital() {
    if (S.mode !== 'dying') return;
    const p = P(), h = H(); leaveDeathScreen(); S.mode = 'idle';
    const fee = S.fee || 0; G.money = Math.max(0, (G.money || 0) - fee); G.refreshMoney && G.refreshMoney();
    if (G.clearWanted) try { G.clearWanted(); } catch (e) {}
    const f = $('fade'); if (f) f.style.opacity = 1;
    setTimeout(() => {
      standUpNow(); p.swim = false;
      h.hp = 0; h.heal(100); h.dead = false; h.lastHit = -99; cine.w = cine.wt = 0; setCinema(false); G.camOverride = null; G.travelling = false;
      try { G.travel(G.HOSPITAL.x, G.HOSPITAL.z, null, true); } catch (e) { console.error(e); p.x = G.HOSPITAL.x; p.z = G.HOSPITAL.z; p.y = G.ground(p.x, p.z); if (f) f.style.opacity = 0; }
      setTimeout(() => { if (f && S.mode === 'idle') f.style.opacity = 0; }, 5000); // whatever happens, the picture comes back
      setTimeout(() => G.toast(fee ? `Hospital Solmar: conta de $${fee.toLocaleString('pt-BR')}` : 'Hospital Solmar', 2.5), 700);
    }, 360);
  }
  function standUpNow() {
    const p = P(); p.fall = null; p.vx = p.vz = p.vy = 0;
    if (p.c) { p.c.root.rotation.x = 0; }
  }
  function callSamuFromDeath() {
    if (S.mode !== 'dying') return;
    leaveDeathScreen(); SND.pop();
    const p = P();
    // body position (move to the nearest shore if he died in the water)
    let hp = hipsWorld();
    if (S.water || G.ground(hp.x, hp.z) < G.WL + 0.1) { const [sx, sz] = nearestShore(hp.x, hp.z); hp = new T.Vector3(sx, G.ground(sx, sz), sz); p.swim = false; }
    if (!isFinite(p.h)) p.h = 0;
    S.body = { x: hp.x, z: hp.z, h: p.h };
    if (TEST) console.debug('[samu] body', hp.x, hp.z, p.h, p.x, p.z);
    S.plan = plan(hp.x, hp.z, false);
    const route = mapRoute(hp.x, hp.z);
    S.mode = 'toon'; cine.wt = 0; cine.w = 0; setCinema(true); lb.classList.remove('on');
    toonStart({ x: hp.x, z: hp.z, zone: zoneLabel(hp.x, hp.z), route }, () => startScene());
  }
  function mapRoute(x, z) {
    // along the street grid from off-map to the pin (for the cartoon map)
    const inCity = x > G.X0 - 20 && x < G.XMAX + 40 && z > G.Z0 - 20 && z < G.ZMAX + 20;
    if (!inCity) return [[x - 260, z + 200], [x - 120, z + 60], [x, z]];
    const rx = G.X0 + Math.round((clamp(x, G.X0, G.XMAX) - G.X0) / G.S) * G.S, rz = G.Z0 + Math.round((z - G.Z0) / G.S) * G.S;
    const sx = rx - 300, sz = rz;
    return [[sx, sz], [rx, sz], [rx, z], [x, z]];
  }

  // ---------------------------------------------------------------- 3D cinematic
  function bodyGeom() {
    const b = S.body, [fx, fz] = fwdOf(b.h);
    const dH = [-fx, -fz]; // head direction when lying on the back
    const pv = new T.Vector3(b.x, G.ground(b.x, b.z) + 0.1, b.z);
    const chest = new T.Vector3(b.x + dH[0] * 0.42, pv.y + 0.12, b.z + dH[1] * 0.42);
    let side = [dH[1], -dH[0]];
    const A = S.plan ? S.plan.F : [b.x + 5, b.z];
    if (side[0] * (A[0] - b.x) + side[1] * (A[1] - b.z) < 0) side = [-side[0], -side[1]];
    // kneel spot must be free; otherwise use the other side
    const kx = chest.x + side[0] * 0.62, kz = chest.z + side[1] * 0.62;
    if (G.pushOut({ x: kx, z: kz }, 0.3, pv.y + 0.2) || G.Veh.pushOut({x:kx,z:kz}, .36)) side = [-side[0], -side[1]];
    return { pv, chest, dH, side, K: [chest.x + side[0] * 0.62, chest.z + side[1] * 0.62] };
  }
  function startScene() {
    S.mode = 'scene'; S.t = 0; setPhase('arrive');
    const p = P(); const b = S.body;
    p.x = b.x; p.z = b.z; p.y = G.ground(b.x, b.z); p.vx = p.vz = p.vy = 0; p.swim = false;
    p.fall = null; // Release the fall physics before capturing the resting pose.
    S.bg = bodyGeom(); S.rise = 0; S.handed = false;
    p.c.root.visible = true;
    G.People.playPose(p.c, 'idle', 1);
    p.c.mix.update(0.35);
    S.rest = Object.values(bonesOf(p.c)).filter(b => b && b.isBone)
      .map(b => [b, b.position.clone(), b.quaternion.clone()]);
    ambStart(S.plan); AMB.siren = true; AMB.sirenVol = 1;
    M.on = false; M.kneel = 0; M.cpr = false; M.clip = null; M.bag = true;
    setCinema(true); cine.wt = 1; cine.inDur = 0.01; cine.w = 1; cine.snap = true;
    if (AMB.state === 'stopped') setPhase('door');
  }
  function setPhase(ph) { S.ph = ph; S.pt = 0; S.cut = true; }
  function sceneUpdate(dt) {
    S.t += dt; if (!FREEZE) S.pt += dt;
    const p = P(), bg = S.bg, cut = S.cut; S.cut = false;
    const [afx, afz] = fwdOf(AMB.h), [alx, alz] = leftOf(AMB.h);
    // ---- player body (lying / rising) — overrides people.js visuals
    playerPose(dt);
    // ---- phases
    if (S.ph === 'arrive') {
      const toward = Math.atan2(AMB.x - bg.pv.x, AMB.z - bg.pv.z);
      const cx = bg.pv.x - Math.sin(toward) * 4.6 + Math.cos(toward) * 1.8, cz = bg.pv.z - Math.cos(toward) * 4.6 - Math.sin(toward) * 1.8;
      const look = new T.Vector3().lerpVectors(new T.Vector3(AMB.x, AMB.y + 1.4, AMB.z), bg.pv, 0.3);
      shot(cx, bg.pv.y + 0.9, cz, look.x, look.y, look.z, 46, cut);
      if (AMB.state === 'stopped') { AMB.siren = false; setPhase('door'); }
      if (S.pt > 42 && AMB.state !== 'stopped') ambPark();
    } else if (S.ph === 'door') {
      if (S.pt > 0.25 && !AMB.doorOpen) { AMB.doorOpen = true; SND.door(); }
      if (S.pt > 0.7) { const [dx, dz] = ambDoorPos(); M.x = dx; M.z = dz; M.h = AMB.h; M.on = true; M.kneel = 0; setPhase('run'); }
      wideShot(cut);
    } else if (S.ph === 'run') {
      const arrived = medicWalkTo(bg.K[0], bg.K[1], 3.6, dt);
      if (S.pt > 0.6 && AMB.doorOpen) { AMB.doorOpen = false; SND.door(); }
      wideShot(cut);
      if (arrived || S.pt > 7 + AMB.far / 2) { M.x = bg.K[0]; M.z = bg.K[1]; setPhase('kneel'); }
    } else if (S.ph === 'kneel') {
      M.spd = 0; M.h += G.angD(M.h, Math.atan2(bg.chest.x - M.x, bg.chest.z - M.z)) * Math.min(1, dt * 8);
      M.kneel = Math.min(1, M.kneel + dt / 0.55);
      const align = Math.min(1,dt*10);
      M.x = lerp(M.x,bg.chest.x + bg.side[0]*.51,align);
      M.z = lerp(M.z,bg.chest.z + bg.side[1]*.51,align);
      closeShot(cut, 0);
      if (M.kneel >= 1) { M.cpr = true; M.cprT = 0; setPhase('cpr1'); S.dur = say('med1') + 0.7; }
    } else if (S.ph === 'cpr1') {
      M.cprT += dt; cprSound();
      closeShot(cut, S.pt);
      if (S.pt > S.dur) { setPhase('cpr2'); S.dur = say('med2') + 0.5; }
    } else if (S.ph === 'cpr2') {
      M.cprT += dt; cprSound();
      const hb = bg.pv, a = S.t * 0.25;
      shot(bg.chest.x + Math.sin(a) * 0.9 + bg.dH[0] * 0.4, hb.y + 3.3, bg.chest.z + Math.cos(a) * 0.9 + bg.dH[1] * 0.4, bg.chest.x, bg.chest.y, bg.chest.z, 48, cut);
      if (S.pt > S.dur) { M.cpr = false; setPhase('rise'); SND.beat(); S.faceH = Math.atan2(M.x - bg.pv.x, M.z - bg.pv.z); }
    } else if (S.ph === 'rise') {
      S.rise = Math.min(1, S.pt / 3.4);
      if (S.pt > 1.6) M.kneel = Math.max(0, M.kneel - dt / 0.8);
      if (S.pt > 2.4) { M.h += G.angD(M.h, Math.atan2(bg.pv.x - M.x, bg.pv.z - M.z)) * Math.min(1, dt * 4); medicWalkTo(bg.K[0] + bg.side[0] * 0.5, bg.K[1] + bg.side[1] * 0.5, 0.8, dt); }
      if (Math.floor(S.pt * 1.3) !== Math.floor((S.pt - dt) * 1.3) && S.pt < 2) SND.beat();
      const sx = -bg.side[0], sz = -bg.side[1];
      shot(bg.pv.x + sx * 3.4 - bg.dH[0] * 1.6, bg.pv.y + 1.2, bg.pv.z + sz * 3.4 - bg.dH[1] * 1.6, bg.pv.x + bg.side[0] * 0.3, bg.pv.y + 0.4 + S.rise * 0.7, bg.pv.z + bg.side[1] * 0.3, 44, cut);
      if (S.pt > 3.5) { M.kneel = 0; setPhase('thanks'); S.dur = say('med3') + 0.8; M.clip = 'agree'; }
    } else if (S.ph === 'thanks') {
      const ph = playerStand(); M.h += G.angD(M.h, Math.atan2(ph.x - M.x, ph.z - M.z)) * Math.min(1, dt * 5);
      const dx = M.x - ph.x, dz = M.z - ph.z, d = Math.hypot(dx, dz) || 1, rx = dz / d, rz = -dx / d;
      shot(ph.x - (dx / d) * 1.3 + rx * 0.55, ph.y + 1.72, ph.z - (dz / d) * 1.3 + rz * 0.55, M.x, G.ground(M.x, M.z) + 1.55, M.z, 42, cut);
      if (S.pt > 1.4) M.clip = null;
      if (S.pt > S.dur) setPhase('return');
    } else if (S.ph === 'return') {
      const [dx, dz] = ambDoorPos(); const ar = medicWalkTo(dx, dz, 1.7, dt);
      if (S.pt > 0.2 && !AMB.doorOpen && Math.hypot(dx - M.x, dz - M.z) < 2.2) { AMB.doorOpen = true; SND.door(); }
      leaveShot(cut);
      if (ar || S.pt > 9 + AMB.far / 1.2) { M.on = false; setPhase('close'); }
    } else if (S.ph === 'close') {
      if (S.pt > 0.2 && AMB.doorOpen) { AMB.doorOpen = false; SND.door(); }
      leaveShot(cut);
      if (S.pt > 0.8) { ambLeave(); AMB.siren = false; setPhase('leave'); G.sfx.play('nitro', 0.2); }
    } else if (S.ph === 'leave') {
      leaveShot(false);
      if (S.pt > 2.2) setPhase('end');
    } else if (S.ph === 'end') {
      if (!S.handed) handBack();
      leaveShot(false);
      if (cine.w <= 0.001) finishScene();
    }
  }
  function wideShot(cut) {
    const [fx, fz] = fwdOf(AMB.h), [lx, lz] = leftOf(AMB.h), bg = S.bg;
    const mid = new T.Vector3((AMB.x + bg.pv.x) / 2, 0, (AMB.z + bg.pv.z) / 2);
    const cx = mid.x + lx * 6.5 - fx * 5.5 + (bg.pv.x - AMB.x) * 0.3, cz = mid.z + lz * 6.5 - fz * 5.5 + (bg.pv.z - AMB.z) * 0.3;
    const look = M.on ? new T.Vector3(M.x, G.ground(M.x, M.z) + 1.1, M.z) : new T.Vector3(AMB.x + lx * 1.2, AMB.y + 1.3, AMB.z + lz * 1.2);
    shot(cx, bg.pv.y + 2.3, cz, look.x, look.y, look.z, 50, cut);
  }
  function closeShot(cut, t) {
    const bg = S.bg, a = Math.sin(t * 0.35) * 0.35, sx = -bg.side[0], sz = -bg.side[1];
    const ox = sx * Math.cos(a) - sz * Math.sin(a), oz = sx * Math.sin(a) + sz * Math.cos(a);
    shot(bg.chest.x + ox * 2.3 + bg.dH[0] * 0.5, bg.pv.y + 1.15, bg.chest.z + oz * 2.3 + bg.dH[1] * 0.5, bg.chest.x + bg.side[0] * 0.35, bg.pv.y + 0.55, bg.chest.z + bg.side[1] * 0.35, 40, cut);
  }
  function leaveShot(cut) {
    const p = P(), ph = playerStand(), d = Math.hypot(AMB.x - ph.x, AMB.z - ph.z) || 1, ux = (AMB.x - ph.x) / d, uz = (AMB.z - ph.z) / d;
    shot(ph.x - ux * 3.6 + uz * 1.2, ph.y + 1.9, ph.z - uz * 3.6 - ux * 1.2, lerp(ph.x, AMB.x, 0.55), ph.y + 1.3, lerp(ph.z, AMB.z, 0.55), 52, cut);
  }
  let cprBeat = 0;
  function cprSound() { const k = Math.floor(M.cprT * 1.85); if (k !== cprBeat) { cprBeat = k; SND.thump(); } }
  function playerStand() { const bg = S.bg; return { x: bg.pv.x, y: G.ground(bg.pv.x, bg.pv.z), z: bg.pv.z }; }
  // lying → sit up → crouch → stand, around the hips pivot
  function playerPose(dt) {
    const p = P(), c = p.c, bg = S.bg; if (!c) return;
    if (S.ph === 'end' && S.handed) return;
    const u = S.rise, g = G.ground(bg.pv.x, bg.pv.z), hh = hipHeight(c);
    const pulse = M.cpr ? Math.max(0, Math.sin(M.cprT * TAU * 1.85)) : 0;
    let tilt, spine, thigh, knee, py, push = 0;
    if (u < 0.35) { const k = ease(u / 0.35); tilt = -Math.PI / 2; spine = k * 1.25; thigh = 0; knee = 0; py = g + 0.1 + k * 0.05; }
    else if (u < 0.72) { const k = ease((u - 0.35) / 0.37); tilt = lerp(-Math.PI / 2, 0, k); spine = lerp(1.25, 0.55, k); thigh = lerp(0, -1.75, k); knee = lerp(0, 2.2, k); py = lerp(g + 0.15, g + 0.5, k); push = k * 0.25; }
    else { const k = ease((u - 0.72) / 0.28); tilt = 0; spine = lerp(0.55, 0, k); thigh = lerp(-1.75, 0, k); knee = lerp(2.2, 0, k); py = lerp(g + 0.5, g + hh, k); push = 0.25; }
    for (const [bone, position, rotation] of S.rest) {
      bone.position.copy(position);
      bone.quaternion.copy(rotation);
    }
    const pv = new T.Vector3(bg.pv.x - bg.dH[0] * push * 0, py, bg.pv.z - bg.dH[1] * push * 0);
    // while lying the feet point away from the head; the body heading stays the fall heading
    let hd = S.body.h; if (u > 0.72 && S.faceH != null) hd = S.body.h + G.angD(S.body.h, S.faceH) * ease((u - 0.72) / 0.28); S.finalH = hd;
    const pose = { h: hd, tilt, pivot: pv, spine: spine - pulse * 0.05, thigh, knee, neck: u < 0.2 ? -0.1 : 0, headTurn: 0 };
    applyPose(c, pose);
    const bones = bonesOf(c);
    const hips = bones.Hips.getWorldPosition(new T.Vector3());
    c.root.position.add(pv.clone().sub(hips));
    c.root.updateMatrixWorld(true);
    if (u < 1) {
      let lift = 0;
      for (const [name, radius] of [['Head', .105], ['Spine2', .115], ['Hips', .12], ['LeftFoot', .05], ['RightFoot', .05]]) {
        if (!bones[name]) continue;
        const point = bones[name].getWorldPosition(_v1);
        lift = Math.max(lift, G.ground(point.x, point.z) + radius - point.y);
      }
      c.root.position.y += lift * (1 - ease(Math.max(0, (u - .8) / .2)));
      c.root.updateMatrixWorld(true);
    }
    if (!u) {
      bones.Spine2.getWorldPosition(bg.chest);
      if (S.ph === 'arrive' || S.ph === 'door') {
        bg.K = [bg.chest.x + bg.side[0]*.51, bg.chest.z + bg.side[1]*.51];
      }
    }
    p.h = hd;
  }
  function handBack() {
    // give control back: player standing where he got up, gameplay camera behind him
    const p = P(), h = H(), ph = playerStand(); S.handed = true; S.rest = null;
    standUpNow(); p.x = ph.x; p.z = ph.z; p.y = ph.y; if (S.finalH != null) p.h = S.finalH;
    if (p.c) { p.c.root.position.set(p.x, p.y, p.z); p.c.root.rotation.set(0, p.h, 0); }
    h.hp = 0; h.heal(100); h.dead = false; h.lastHit = -99;
    if (G.cam) { G.cam.yaw = Math.atan2(ph.x - cine.pos.x, ph.z - cine.pos.z); G.cam.pitch = 0.2; }
    cine.wt = 0; cine.outDur = 1.1; lb.classList.remove('on'); subEl.style.opacity = 0;
  }
  function finishScene() {
    S.mode = 'idle'; S.handed = false; setCinema(false); cine.w = cine.wt = 0; M.on = false; M.cpr = false; skipBtn.style.display = 'none';
    G.toast('SAMU 192: você foi salvo!', 2.4);
  }
  function skipScene() {
    if (S.mode !== 'scene' || S.ph === 'end') return;
    subEl.style.opacity = 0; M.on = false; M.cpr = false; AMB.on = false; setSiren(0); S.rise = 1; setPhase('end');
  }
  skipBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); skipScene(); });
  $('samuHosp').addEventListener('click', respawnHospital);
  $('samuCall').addEventListener('click', callSamuFromDeath);

  // ---------------------------------------------------------------- phone call (G.Samu.call)
  const C = { targets: [], cur: null };
  function call(x, z, opts = {}) {
    if (S.mode !== 'idle' || !AMB.g || !medic) return false;
    const p = P();
    if (x == null) { const o = p.vehicle || p; x = o.x; z = o.z; }
    if (G.ground(x, z) < G.WL + 0.1) { [x, z] = nearestShore(x, z); }
    S.mode = 'call'; S.t = 0; C.ph = 'arrive'; C.pt = 0; C.opts = opts; C.healed = false; C.wait = 0;
    C.plan = plan(x, z, true); ambStart(C.plan); AMB.siren = true; AMB.sirenVol = 1;
    M.on = false; M.kneel = 0; M.cpr = false; M.clip = null;
    G.toast('SAMU 192: ambulância a caminho!', 2.4);
    return true;
  }
  function downedPeds(x, z, r) {
    const out = [];
    for (const q of G.peds) {
      if (q.mode === 'off' || q.hidden) continue;
      const down = (q.fall && q.fall.t < q.fall.lie - 0.3) || q.dead || q.down;
      if (!down || Math.hypot(q.x - x, q.z - z) > r) continue; out.push(q);
    }
    return out.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).slice(0, 3);
  }
  function revivePed(q) {
    if (q.fall) q.fall.t = Math.max(q.fall.t, q.fall.lie);
    if (q.dead || q.down) { q.dead = false; q.down = false; if (q.hp !== undefined) q.hp = 100; }
    if (typeof q.revive === 'function') try { q.revive(); } catch (e) {}
  }
  function pedChest(q) { const hx = -Math.sin(q.h || 0), hz = -Math.cos(q.h || 0); return [q.x + hx * 1.2, q.z + hz * 1.2, hx, hz]; }
  function callUpdate(dt) {
    C.pt += dt; S.t += dt; const p = P(), o = p.vehicle || p;
    const next = (ph) => { C.ph = ph; C.pt = 0; };
    if (S.t > 110 + AMB.far * 2) { abortCall(); return; }
    if (C.ph === 'arrive') { if (AMB.state === 'stopped') { AMB.siren = false; next('door'); } }
    else if (C.ph === 'door') {
      if (C.pt > 0.2 && !AMB.doorOpen) { AMB.doorOpen = true; SND.door(); }
      if (C.pt > 0.6) { const [dx, dz] = ambDoorPos(); M.x = dx; M.z = dz; M.h = AMB.h; M.on = true; M.kneel = 0; C.targets = C.opts.revivePeds === false ? [] : downedPeds(AMB.x, AMB.z, 30 + AMB.far); next('pick'); }
    } else if (C.ph === 'pick') {
      if (C.pt > 0.4 && AMB.doorOpen) { AMB.doorOpen = false; SND.door(); }
      C.cur = C.targets.shift();
      if (C.cur) next('toPed'); else next('toPlayer');
    } else if (C.ph === 'toPed') {
      const q = C.cur; if (q.fall) q.fall.t = Math.min(q.fall.t, q.fall.lie - 1); // keep him down until treated
      const [cx, cz, hx, hz] = pedChest(q), sx = hz, sz = -hx, kx = cx + sx * 0.62, kz = cz + sz * 0.62;
      if (medicWalkTo(kx, kz, 3.4, dt) || C.pt > 10 + AMB.far / 2) { M.x = kx; M.z = kz; next('treat'); }
    } else if (C.ph === 'treat') {
      const q = C.cur, [cx, cz] = pedChest(q); if (q.fall) q.fall.t = Math.min(q.fall.t, q.fall.lie - 1);
      M.h += G.angD(M.h, Math.atan2(cx - M.x, cz - M.z)) * Math.min(1, dt * 8);
      M.kneel = Math.min(1, M.kneel + dt / 0.5); if (M.kneel >= 1) { M.cpr = true; M.cprT = (M.cprT || 0) + dt; }
      if (C.pt > 3.2) { M.cpr = false; revivePed(q); C.revived = (C.revived || 0) + 1; next('stand'); }
    } else if (C.ph === 'stand') {
      M.kneel = Math.max(0, M.kneel - dt / 0.6); if (M.kneel <= 0) next('pick');
    } else if (C.ph === 'toPlayer') {
      const d = Math.hypot(o.x - AMB.x, o.z - AMB.z);
      if (p.vehicle || d > 12 + AMB.far) {
        C.wait += dt; if (C.wait > 0.1 && C.wait < 0.2 && !C.told) { C.told = true; G.toast('SAMU chegou! Vá até a ambulância pra ser atendido', 3); }
        const [dx, dz] = ambDoorPos(); medicWalkTo(dx, dz, 1.4, dt);
        if (C.wait > 14) next('return');
      } else {
        const dd = Math.hypot(o.x - M.x, o.z - M.z);
        if (dd > 1.25) medicWalkTo(o.x - (o.x - M.x) / dd * 1.1, o.z - (o.z - M.z) / dd * 1.1, 2.6, dt);
        else { M.spd = 0; M.h += G.angD(M.h, Math.atan2(o.x - M.x, o.z - M.z)) * Math.min(1, dt * 6); M.clip = 'agree'; next('heal'); }
        if (C.pt > 12 + AMB.far / 2) next('return');
      }
    } else if (C.ph === 'heal') {
      M.h += G.angD(M.h, Math.atan2(o.x - M.x, o.z - M.z)) * Math.min(1, dt * 6);
      if (C.pt > 1.6 && !C.healed) {
        C.healed = true; const h = H(); if (h && !h.dead) { h.heal(100); }
        const fee = Math.min(200, Math.max(0, G.money || 0)); G.money = (G.money || 0) - fee; G.refreshMoney && G.refreshMoney();
        G.toast(`SAMU: vida 100%${fee ? ` · $${fee} cobrado` : ''}`, 2.6); SND.pop();
      }
      if (C.pt > 2.4) { M.clip = null; next('return'); }
    } else if (C.ph === 'return') {
      const [dx, dz] = ambDoorPos();
      if (Math.hypot(dx - M.x, dz - M.z) < 2 && !AMB.doorOpen) { AMB.doorOpen = true; SND.door(); }
      if (medicWalkTo(dx, dz, 1.8, dt) || C.pt > 14 + AMB.far / 1.2) { M.on = false; next('close'); }
    } else if (C.ph === 'close') {
      if (C.pt > 0.2 && AMB.doorOpen) { AMB.doorOpen = false; SND.door(); }
      if (C.pt > 0.7) { ambLeave(); next('leave'); if (C.revived) G.toast(`SAMU reanimou ${C.revived} pessoa${C.revived > 1 ? 's' : ''}`, 2); C.revived = 0; }
    } else if (C.ph === 'leave') { if (!AMB.on) { S.mode = 'idle'; } }
  }
  function abortCall() { AMB.on = false; M.on = false; M.cpr = false; M.clip = null; setSiren(0); if (S.mode === 'call') S.mode = 'idle'; }

  // ===================================================================== module
  const MOD = {
    name: 'samu', label: 'Chamando o SAMU…',
    init() {
      buildAmbulance(); buildMedic();
      // keep them visible (far below the world) for the shader warm-up compile, hide after a few frames
      AMB.on = false; AMB.g.visible = true; AMB.g.position.set(0, -500, 0);
      if (medic) { medic.root.visible = true; medic.root.position.set(0, -500, 0); bag.visible = true; bag.position.set(0, -500, 0); }
      this._warm = 3;
      // slow motion: every other module's dt is scaled by G.timeWarp
      for (const m of G.mods) { if (m === MOD || m._warped || !m.update) continue; const u = m.update; m.update = function (dt, t) { return u.call(this, dt * G.timeWarp, t); }; m._warped = true; }
      // health: lethal hits come to us instead of health.js's own respawn
      const h = G.Health;
      if (h && !h._samu) {
        h._samu = true; const orig = h.damage; h.onDeath = die;
        h.damage = function (n, src) {
          if (h.dead || !(n > 0)) return;
          const hp0 = h.hp; h.hp = hp0 + 1e6;
          try { orig.call(h, n, src); } finally { const lost = hp0 + 1e6 - h.hp; h.hp = Math.max(0, hp0 - Math.max(0, lost)); }
          hpBar(); if (h.hp <= 0 && !h.dead) die(src);
        };
      }
      G.Samu = { controlsPatient: () => S.mode === 'scene' && !S.handed, call, die, busy: () => S.mode !== 'idle', state: () => ({ mode: S.mode, ph: S.ph, call: C.ph }), cancel: abortCall, _S: S, _AMB: AMB, _M: M };
    },
    update(dt, t) {
      dt *= FF;
      if (this._warm > 0 && --this._warm === 0) { if (!AMB.on) AMB.g.visible = false; if (medic && !M.on) { medic.root.visible = false; bag.visible = false; } }
      if (G.render !== myRender) { prevRender = G.render; G.render = myRender; }
      if (G.onAct !== myAct) { prevAct = G.onAct; G.onAct = myAct; }
      if (G.AC && !vLoading) loadVO();
      if (subT > 0) { subT -= dt; if (subT <= 0) subEl.style.opacity = 0; }
      const h = G.Health;
      if (h && !h.dead && h.hp <= 0 && S.mode === 'idle') die('unknown');
      if (TEST && !this._tested && G.clock > 0.3) { this._tested = true; runTest(); }
      if (S.mode === 'dying') dyingUpdate(dt);
      else if (S.mode === 'scene') sceneUpdate(dt);
      else if (S.mode === 'call') callUpdate(dt);
      toonUpdate(dt);
      ambUpdate(dt); syncBody();
      if (!AMB.on && !toon.on && this._warm <= 0) setSiren(0);
      drawAmbulance(dt);
      drawMedic(dt, M.cpr || (M.kneel > 0 && S.mode === 'scene') ? { arms: chestTarget() } : M.kneel > 0 ? { arms: chestTarget() } : null);
      if (S.mode === 'scene' || S.mode === 'dying') { cineUpdate(dt); skipBtn.style.display = S.mode === 'scene' && S.ph !== 'end' ? 'block' : 'none'; }
      else if (cine.w > 0) cineUpdate(dt);
    },
  };
  function chestTarget() {
    if (S.mode === 'scene' && S.bg) { const c = S.bg.chest; return new T.Vector3(c.x, c.y + 0.16 - 0.045 * Math.max(0, Math.sin(M.cprT * TAU * 1.85) || 0), c.z); }
    if (C.cur) { const [cx, cz] = pedChest(C.cur); return new T.Vector3(cx, G.ground(cx, cz) + 0.2, cz); }
    return null;
  }
  let prevAct = null;
  function myAct() { if (S.mode === 'dying' || S.mode === 'toon' || S.mode === 'scene') return true; return prevAct ? prevAct() : false; }
  G.register(MOD);

  // ===================================================================== test hooks (harness only)
  function runTest() {
    const st = +(QS.get('st') || 0), p = P();
    if (TEST === 'die' || TEST === 'water') {
      if (TEST === 'water') { p.x = 700; p.z = 60; p.y = G.WL - 1.3; p.swim = true; }
      G.Health.damage(999, QS.get('src') || 'car');
      if (st) { S.t = st; if (st > 0.45) death.classList.add('on'); if (st > 2) { S.btns = true; btnRow.classList.add('on'); } }
      if (QS.get('pick') === 'samu') setTimeout(() => callSamuFromDeath(), 50);
    } else if (TEST === 'cartoon') {
      G.Health.damage(999, 'car'); callSamuFromDeath(); toon.t = +(QS.get('t') || 0); toon.frozen = true;
    } else if (TEST === 'cpr') {
      G.Health.damage(999, 'car'); callSamuFromDeath(); toon.on = false; toonCv.style.display = 'none'; cine.hide3D = false; toon.done = null;
      startScene(); AMB.x = AMB.plan.F[0]; AMB.z = AMB.plan.F[1]; AMB.state = 'stopped'; AMB.siren = false;
      const ph = QS.get('ph') || 'cpr1', bg = S.bg;
      if (ph !== 'arrive') { M.on = true; M.x = bg.K[0]; M.z = bg.K[1]; M.h = Math.atan2(bg.chest.x - M.x, bg.chest.z - M.z); }
      if (ph === 'run') { const [dx, dz] = ambDoorPos(); M.x = lerp(dx, bg.K[0], 0.5); M.z = lerp(dz, bg.K[1], 0.5); M.h = Math.atan2(bg.K[0] - dx, bg.K[1] - dz); setPhase('run'); }
      else if (ph === 'arrive') { AMB.x = AMB.plan.F[0] - Math.sin(AMB.h) * 18; AMB.z = AMB.plan.F[1] - Math.cos(AMB.h) * 18; AMB.state = 'in'; AMB.v = 9; AMB.siren = true; setPhase('arrive'); }
      else { M.kneel = 1; M.cpr = ph.startsWith('cpr'); M.cprT = 0.1; setPhase(ph); S.dur = 99; if (ph === 'rise') { S.pt = +(QS.get('pt') || 1.5); M.cpr = false; } if (ph === 'thanks') { S.rise = 1; M.kneel = 0; M.clip = 'agree'; } if (ph === 'leave') { S.rise = 1; M.on = false; ambLeave(); } }
      if (QS.get('pt') && ph !== 'rise') S.pt = +QS.get('pt');
      console.warn('[samu] plan', JSON.stringify({ F: AMB.plan.F.map((v) => +v.toFixed(1)), h: +AMB.plan.h.toFixed(2), L: AMB.plan.L, Lf: AMB.plan.Lf, body: [+S.body.x.toFixed(1), +S.body.z.toFixed(1)] }));
    } else if (TEST === 'call') {
      const ok = call(); AMB.x = AMB.plan.F[0]; AMB.z = AMB.plan.F[1]; AMB.state = 'stopped';
      console.warn('[samu] call', ok, JSON.stringify({ F: AMB.plan.F.map((v) => +v.toFixed(1)), L: AMB.plan.L }));
    }
  }
})();

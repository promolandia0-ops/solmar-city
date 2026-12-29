// ============================================================================
// SOLMAR CITY — voices.js (owner: lead)
// Pedestrian reactions voiced with ElevenLabs (audio/m1..m6 men, f1..f4 women).
// Bumping into someone on foot, or knocking them over, makes them curse at you.
// Every person keeps ONE voice (and pitch) for life, and only about one in five talks at all;
// the others just react with the body. Per-person and global cooldowns.
// ============================================================================
(function () {
  const G = window.G;
  const LINES = {
    man: [['m1', 'Ô, tá cego, maluco? Sai da frente, porra!'], ['m2', 'Olha por onde anda, caralho!'], ['m3', 'Qual é, mano? Vai empurrar a tua mãe!'],
      ['m4', 'Ô rapaz! Respeita os mais velhos, pô!'], ['m5', 'Ei, ei! Encosta em mim de novo pra tu ver!'], ['m6', 'Sai daqui, doido! Tá achando que é dono da rua?']],
    woman: [['f1', 'Ai! Tá maluco? Grosso!'], ['f2', 'Me empurrou por quê, seu idiota?'], ['f3', 'Sai fora, otário! Vou chamar a polícia!'], ['f4', 'Credo, que homem sem educação!']],
  };
  const buf = { semvoz: null }, bags = { man: [], woman: [] }, last = { man: null, woman: null };
  let loading = false, globalCd = 0, subT = 0;
  const sub = document.createElement('div');
  sub.id = 'sub';
  sub.style.cssText = 'position:fixed;left:50%;bottom:max(70px,calc(env(safe-area-inset-bottom) + 70px));transform:translateX(-50%);z-index:12;pointer-events:none;font:700 17px "Barlow Condensed",sans-serif;color:#fff;background:rgba(0,0,0,.55);padding:5px 12px;border-radius:8px;opacity:0;transition:opacity .25s;white-space:nowrap;max-width:90vw;overflow:hidden;text-overflow:ellipsis';
  document.body.appendChild(sub);
  async function load() {
    if (loading || !G.AC) return; loading = true;
    for (const k of ['man', 'woman']) for (const [id] of LINES[k]) {
      try { const r = await fetch('audio/' + id + '.mp3'); buf[id] = await G.AC.decodeAudioData(await r.arrayBuffer()); } catch (e) { console.warn('voice', id, e); }
    }
  }
  function pick(kind) {
    const L = LINES[kind]; let bag = bags[kind];
    if (!bag.length) { bag = bags[kind] = L.map((_, i) => i).sort(() => Math.random() - 0.5); if (L[bag[bag.length - 1]][0] === last[kind] && bag.length > 1) bag.unshift(bag.pop()); }
    const line = L[bag.pop()]; last[kind] = line[0]; return line;
  }
  function say(p, force) {
    if (!G.AC || globalCd > 0) return;
    if (p.vox === undefined) p.vox = Math.random() < 0.2 ? { l: pick(p.kind === 'woman' ? 'woman' : 'man'), pitch: 0.94 + Math.random() * 0.12, n: 0 } : null; // personality, decided once
    if (!p.vox || p.vox.n >= 2) return;
    const now = G.clock || 0; if (!force && p._voiceAt && now - p._voiceAt < 14) return;
    const [id, text] = p.vox.l, b = buf[id]; p.vox.n++;
    p._voiceAt = now; globalCd = 5;
    sub.textContent = '“' + text + '”'; sub.style.opacity = G.CFG && !G.CFG.leg ? 0 : 1; subT = 2.6;
    if (!b) return;
    const P = G.Player, d = Math.hypot((p.x || 0) - P.x, (p.z || 0) - P.z), src = G.AC.createBufferSource(), g = G.AC.createGain();
    src.buffer = b; src.playbackRate.value = p.vox.pitch; g.gain.value = Math.max(0.25, 1.4 - d * 0.06);
    src.connect(g); g.connect(G.voiceOut || G.sfxOut || G.AC.destination); src.start();
  }
  G.pedVoice = say;
  // a shouted line (tatica.js): voice when the file exists, subtitle always
  G.voiceLine = (id, text, d) => { sub.textContent = '“' + text + '”'; sub.style.opacity = G.CFG && !G.CFG.leg ? 0 : 1; subT = 2; if (!G.AC) return; const play = (b) => { const s = G.AC.createBufferSource(), g = G.AC.createGain(); s.buffer = b; s.playbackRate.value = 0.95 + Math.random() * 0.1; g.gain.value = Math.max(0.12, 1.3 - d * 0.03); s.connect(g); g.connect(G.voiceOut || G.sfxOut || G.AC.destination); s.start(); }; if (buf[id]) play(buf[id]); else if (buf[id] === undefined) { buf[id] = null; fetch('audio/' + id + '.mp3').then((r) => r.ok ? r.arrayBuffer() : Promise.reject()).then((a) => G.AC.decodeAudioData(a)).then((b) => { buf[id] = b; play(b); }).catch(() => {}); } };
  let wrapped = false;
  G.register({
    name: 'voices',
    update(dt) {
      if (G.AC && !loading) load();
      globalCd = Math.max(0, globalCd - dt);
      if (subT > 0) { subT -= dt; if (subT <= 0) sub.style.opacity = 0; }
      if (!wrapped && G.peds.length) { wrapped = true; for (const p of G.peds) { const h = p.hit; if (h) p.hit = function (...a) { say(this, true); return h.apply(this, a); }; } }
      for (const p of G.peds) if (p.mode === 'off' && p.vox !== undefined) p.vox = undefined; // someone new will use this body
      // bumping into people on foot
      const P = G.Player; if (!P || P.vehicle) return;
      const sp = Math.hypot(P.vx || 0, P.vz || 0); if (sp < 0.6) return;
      for (const p of G.peds) {
        if (p.mode === 'off' || (p.c && p.c.root && !p.c.root.visible)) continue;
        const dx = p.x - P.x, dz = p.z - P.z; if (Math.abs(dx) > 1.3 || Math.abs(dz) > 1.3) continue;
        const d = Math.hypot(dx, dz); if (d < 0.95 && (dx * P.vx + dz * P.vz) > 0) { say(p); break; }
      }
    },
  });
})();

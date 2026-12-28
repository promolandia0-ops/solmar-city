// ============================================================================
// SOLMAR CITY — settings.js (owner: lead)
// G.CFG = every player option (saved in localStorage 'solmar_cfg'). Loaded right after
// core.js so all modules can read it. G.Settings.open()/close()/toggle(): full-screen
// menu, pauses the game (G.paused) and the audio.
// ============================================================================
(function () {
  const G = window.G, KEY = 'solmar_cfg', $ = (i) => document.getElementById(i);
  const PRE = [ // res = pixel ratio cap
    { res: 1.5, shadow: 1, refl: 0, fx: 0, dist: 0.7, peds: 10, cars: 0.6 },
    { res: 2, shadow: 2, refl: 1, fx: 1, dist: 1, peds: 16, cars: 1 },
    { res: 3, shadow: 3, refl: 2, fx: 1, dist: 1.25, peds: 22, cars: 1 },
  ];
  const DEF = { gfx: 1, ...PRE[1], auto: 1, fps30: 0, showFps: 0, vol: 0.9, vEng: 0.8, vFx: 1, vVoice: 1, vAmb: 0.8, cam: 1, inv: 0, vib: 1, aim: 1, lfire: 1, camAds: 1, aid: 1, steer: 1, ctrl: 0, hud: 1, hudOp: 1, lefty: 0, vooInv: 1, vooLivre: 0 };
  const S = (G.CFG = { ...DEF }); try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in DEF) if (typeof o[k] === 'number' && isFinite(o[k])) S[k] = o[k]; } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  const gfx = () => { G.qi = S.gfx; G.dynScale = 1; if (G.applyQuality) G.applyQuality(); G.pauseDraw = 3; };
  G.setGfx = (i) => { S.gfx = i; Object.assign(S, PRE[i]); save(); gfx(); };
  const hud = () => { const b = $('btns'); if (!b) return; const st = document.documentElement.style; st.setProperty('--hs', S.hud); st.setProperty('--ho', S.hudOp); document.body.classList.toggle('steerB', S.ctrl === 1); $('fps').style.display = S.showFps ? '' : 'none'; if (!S.showFps) $('fps').textContent = ''; };
  const vol = () => G.applyVol && G.applyVol();

  // [key, label, kind, options | [min,max,step,format], onChange, help]
  const pct = (x) => Math.round(x * 100) + '%';
  const TABS = {
    Jogo: [
      ['act', 'Hora do dia', () => (G.hourStr ? G.hourStr() : '') + ' · ' + G.PRESETS[G.timeIdx].n, () => { $('bTime').click(); G.pauseDraw = 3; }],
      ['act', 'Clima', () => G.weatherName || '', () => { const b = $('bWeather'); if (b) b.click(); }],
      ['act', 'Câmera', () => ['Normal', 'Longe', 'Perto', 'Capô'][G.camMode || 0], () => G.camNext()],
      ['aim', 'Ajuda na mira', 'op', ['Desligada', 'Normal', 'Forte']], ['lfire', 'Botão de tiro na esquerda', 'sw'], ['vib', 'Vibração', 'sw'],
      ['hud', 'Tamanho dos botões', 'sl', [0.75, 1.3, 0.05, pct], hud], ['hudOp', 'Botões visíveis', 'sl', [0.3, 1, 0.1, pct], hud],
      ['act', 'Salvar agora', () => '', (row) => { G.saveGame && G.saveGame(); row.querySelector('b').textContent = 'Salvo ✓'; }],
      ['act', 'Restaurar tudo ao padrão', () => '', () => { Object.assign(S, DEF); save(); gfx(); hud(); vol(); draw(); }],
    ],
    Gráficos: [
      ['gfx', 'Qualidade', 'op', ['Leve', 'Alta', 'Máxima'], () => { G.setGfx(S.gfx); draw(); }],
      ['res', 'Resolução', 'op', [[1.25, 'Baixa'], [1.5, 'Média'], [2, 'Alta'], [3, 'Nativa']], gfx],
      ['auto', 'Baixar resolução se travar', 'sw'],
      ['shadow', 'Sombras', 'op', ['Não', 'Baixa', 'Alta', 'Máxima'], gfx],
      ['refl', 'Reflexo na água', 'op', ['Baixo', 'Médio', 'Alto'], gfx],
      ['fx', 'Efeitos de luz', 'sw', null, () => (G.pauseDraw = 3)],
      ['dist', 'Distância de visão', 'sl', [0.4, 1.3, 0.1, pct], () => (G.pauseDraw = 3)],
      ['peds', 'Pessoas na rua', 'sl', [0, 24, 2, (x) => x]], ['cars', 'Carros no trânsito', 'sl', [0, 1, 0.1, pct]],
      ['fps30', 'Limite de quadros', 'op', ['60', '30 (gasta menos bateria)']], ['showFps', 'Mostrar FPS', 'sw', null, hud],
    ],
    Direção: [
      ['aid', 'Ajuda ao dirigir', 'op', ['Fácil', 'Normal', 'Realista'], null, () => ['O carro gruda na pista e quase não roda.', 'Desliza nas curvas fortes e ajuda a segurar o drift.', 'Sem ajuda: acelerou demais na curva, roda.'][S.aid]],
      ['ctrl', 'Virar com', 'op', ['Joystick', 'Botões ◀ ▶'], hud], ['steer', 'Sensibilidade do volante', 'sl', [0.5, 1.6, 0.1, pct]],
    ],
    Câmera: [['cam', 'Velocidade da câmera', 'sl', [0.3, 2.5, 0.1, pct]], ['camAds', 'Velocidade mirando', 'sl', [0.3, 2, 0.1, pct]], ['inv', 'Inverter cima/baixo', 'sw']],
    Créditos: [
      ['cmu', 'Captura de movimento — Carnegie Mellon University', 'text', 'The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217'],
      ['corpo', 'Ravi e Theo (corpo, rosto e pele)', 'text', 'Baseados em “Reom”, malha de ComplexAce, morphs e texturas de Hope (CharMorph). Licença Creative Commons Atribuição (CC BY). Modificados para o Solmar City. Calça e tênis: Microsoft Rocketbox (MIT).'],
      ['ual', 'Universal Animation Library — Quaternius', 'text', 'Licença Creative Commons Zero (CC0).'],
    ],
    Som: [['vol', 'Volume geral', 'sl', [0, 1, 0.05, pct], vol], ['vEng', 'Motor', 'sl', [0, 1.2, 0.05, pct], vol], ['vFx', 'Tiros, batidas e sirene', 'sl', [0, 1.2, 0.05, pct], vol], ['vVoice', 'Vozes', 'sl', [0, 1.2, 0.05, pct], vol], ['vAmb', 'Mar, chuva e cidade', 'sl', [0, 1.2, 0.05, pct], vol]],
  };
  const css = document.createElement('style'); css.textContent = `
#btns .b{opacity:var(--ho,1)}#btns{transform:scale(var(--hs,1));transform-origin:100% 100%}
#hud #bTime,#hud #bQual,#hud #bWeather{display:none}
#steerB{display:none;position:absolute;left:max(18px,env(safe-area-inset-left));bottom:max(18px,env(safe-area-inset-bottom));gap:14px;transform:scale(var(--hs,1));transform-origin:0 100%;pointer-events:none}
#steerB button{width:92px;height:92px;border-radius:24px;border:2px solid rgba(255,255,255,.6);background:rgba(10,12,20,.35);color:#fff;font-size:34px;pointer-events:auto;touch-action:none;opacity:var(--ho,1)}#steerB button.on{background:rgba(255,255,255,.4)}
body.steerB.incar #steerB{display:flex}body.steerB.incar #joyHint{display:none!important}
#cfgS{position:fixed;bottom:max(18px,env(safe-area-inset-bottom));right:max(14px,env(safe-area-inset-right));z-index:60;background:rgba(0,0,0,.45);color:#fff;border:1.5px solid rgba(255,255,255,.6);border-radius:999px;padding:10px 18px;font:700 16px system-ui,sans-serif;min-height:44px}body.playing #cfgS{display:none}
#cfg{position:fixed;inset:0;z-index:90;display:none;background:linear-gradient(90deg,rgba(9,13,20,.95) 0,rgba(9,13,20,.88) 62%,rgba(9,13,20,.35));color:#fff;font-family:system-ui,sans-serif;padding:max(10px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));gap:16px;touch-action:pan-y}
#cfg.on{display:flex}#cfg nav{width:150px;flex:none;display:flex;flex-direction:column;gap:4px;overflow:auto}
#cfg nav h2{font:26px Anton,sans-serif;margin:0 0 6px;color:var(--gold,#ffd27a)}
#cfg nav button{background:none;border:0;color:rgba(255,255,255,.75);text-align:left;font-size:17px;font-weight:700;padding:0 12px;min-height:44px;border-radius:10px}#cfg nav button.on{background:rgba(255,255,255,.16);color:#fff}
#cfg nav .go{margin-top:auto;background:#ffd27a;color:#2a1300;text-align:center;font:20px Anton,sans-serif;min-height:48px;flex:none}
#cfgL{flex:1;max-width:620px;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
#cfgL .r{display:flex;align-items:center;gap:14px;min-height:52px;border-bottom:1px solid rgba(255,255,255,.12);padding:4px 8px 4px 0;flex-wrap:wrap}#cfgL .r>span{flex:1;min-width:150px;font-size:16px}
#cfgL .r b{font-size:15px;min-width:48px;text-align:right}#cfgL .r.t{cursor:pointer;width:100%;background:none;border-width:0 0 1px;color:#fff;text-align:left}#cfgL .r.t b{color:#ffd27a}
#cfgL .o{display:flex;gap:4px}#cfgL .o button{background:rgba(255,255,255,.1);color:#fff;border:0;border-radius:9px;padding:0 12px;min-height:42px;font-size:14px;font-weight:600}#cfgL .o button.on{background:#ffd27a;color:#2a1300}
#cfgL input{width:210px;height:40px;accent-color:#ffd27a}#cfgL p{margin:0 0 6px;flex-basis:100%;font-size:14px;color:rgba(255,255,255,.72)}
#cfgL .sw{width:58px;height:34px;border-radius:99px;border:0;background:rgba(255,255,255,.22);position:relative;flex:none}#cfgL .sw::after{content:'';position:absolute;top:4px;left:4px;width:26px;height:26px;border-radius:50%;background:#fff;transition:left .15s}#cfgL .sw.on{background:#46c96b}#cfgL .sw.on::after{left:28px}`;
  document.head.appendChild(css);

  let root, tab = 'Jogo', list;
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
  function draw() {
    for (const b of root.querySelectorAll('nav [data-t]')) b.classList.toggle('on', b.dataset.t === tab);
    const top = list.scrollTop; list.innerHTML = '';
    for (const [k, label, kind, opt, fn, help] of TABS[tab]) {
      if (kind === 'text') { const r = el('div', 'r'); r.append(el('span', '', label), el('p', '', opt)); list.append(r); continue; }
      if (k === 'act') { const r = el('button', 'r t'); r.append(el('span', '', label), el('b', '', kind())); r.onclick = () => { opt(r); const t = kind(); if (t) r.querySelector('b').textContent = t; }; list.append(r); continue; }
      const r = el('div', 'r'); r.append(el('span', '', label)); const set = (x) => { S[k] = x; save(); if (fn) fn(); };
      if (kind === 'sw') { const b = el('button', 'sw' + (S[k] ? ' on' : '')); b.setAttribute('role', 'switch'); b.setAttribute('aria-label', label); b.setAttribute('aria-checked', !!S[k]); b.onclick = () => { set(S[k] ? 0 : 1); b.classList.toggle('on', !!S[k]); b.setAttribute('aria-checked', !!S[k]); }; r.append(b); }
      else if (kind === 'op') { const o = el('div', 'o'); opt.forEach((q, i) => { const [x, n] = Array.isArray(q) ? q : [i, q], b = el('button', S[k] === x ? 'on' : '', n); b.onclick = () => { set(x); draw(); }; o.append(b); }); r.append(o); }
      else { const [mn, mx, st, f] = opt, i = el('input'), v = el('b', '', f(S[k])); i.type = 'range'; i.min = mn; i.max = mx; i.step = st; i.value = S[k]; i.setAttribute('aria-label', label); i.oninput = () => { set(+i.value); v.textContent = f(S[k]); }; r.append(i, v); }
      if (help) r.append(el('p', '', help())); list.append(r);
    }
    list.scrollTop = top;
  }
  function build() {
    root = el('div'); root.id = 'cfg'; const nav = el('nav'); nav.append(el('h2', '', 'MENU')); for (const t in TABS) { const b = el('button', '', t); b.dataset.t = t; b.onclick = () => { tab = t; list.scrollTop = 0; draw(); }; nav.append(b); }
    const go = el('button', 'go', 'VOLTAR'); go.onclick = close; nav.append(go); list = el('div'); list.id = 'cfgL'; root.append(nav, list); document.body.appendChild(root);
    const s = el('button', '', '⚙ Configurações'); s.id = 'cfgS'; s.onclick = open; document.body.appendChild(s);
    $('bCfg').addEventListener('click', open);
    for (const [id, k] of [['sL', 'sl'], ['sR', 'sr']]) { const b = $(id), set = (x) => (e) => { e.preventDefault(); G.inp[k] = x; b.classList.toggle('on', !!x); if (x) try { b.setPointerCapture(e.pointerId); } catch (_) {} }; b.addEventListener('pointerdown', set(1)); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, set(0)); }
    addEventListener('keydown', (e) => { if (e.code === 'Escape' && !e.repeat) toggle(); }); hud();
  }
  function open() { const inG = document.body.classList.contains('playing'); G.paused = inG; if (inG && G.AC) { G.sfx.horn(false); G.AC.suspend(); } if (G.inp) { G.inp.sl = G.inp.sr = 0; for (const k in G.inp.b) G.inp.b[k] = 0; } root.classList.add('on'); draw(); }
  function close() { root.classList.remove('on'); G.paused = false; G.camDX = 0; if (G.AC) G.AC.resume(); vol(); }
  const toggle = () => (root.classList.contains('on') ? close() : open());
  G.Settings = { open, close, toggle, isOpen: () => root.classList.contains('on'), TABS };
  build();
  document.addEventListener('visibilitychange', () => { if (!G.AC) return; if (document.hidden) G.AC.suspend(); else if (!G.paused) G.AC.resume(); });
  let was = null; G.register({ name: 'settings', update() { const c = !!(G.Player && G.Player.vehicle && !G.Player.vehicle.fake); if (c !== was) { was = c; document.body.classList.toggle('incar', c); } } });
})();

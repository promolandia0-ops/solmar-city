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
  const DEF = { gfx: 1, ...PRE[1], auto: 1, fps30: 0, showFps: 0, vol: 0.9, vEng: 0.8, vFx: 1, vVoice: 1, vAmb: 0.8, cam: 1, inv: 0, vib: 1, aim: 1, vMus: 1, leg: 1, camAds: 1, aid: 1, steer: 1, hud: 1, hudOp: 1, vooInv: 1, vooLivre: 0, rel: 2 };
  const S = (G.CFG = { ...DEF }); try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in DEF) if (typeof o[k] === 'number' && isFinite(o[k])) S[k] = o[k]; } catch (e) {}
  S.peds = PRE[S.gfx] ? PRE[S.gfx].peds : 16; S.cars = PRE[S.gfx] ? PRE[S.gfx].cars : 1; // how busy the streets are follows the quality and the speed of the phone (people.js, vehicles.js)
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  const gfx = () => { G.qi = S.gfx; G.dynScale = 1; if (G.applyQuality) G.applyQuality(); G.pauseDraw = 3; };
  G.setGfx = (i) => { S.gfx = i; Object.assign(S, PRE[i]); save(); gfx(); };
  const hud = () => { const b = $('btns'); if (!b) return; const st = document.documentElement.style; st.setProperty('--hs', S.hud); st.setProperty('--ho', S.hudOp); $('fps').style.display = S.showFps ? '' : 'none'; if (!S.showFps) $('fps').textContent = ''; };
  const vol = () => G.applyVol && G.applyVol();

  // [key, label, kind, options | [min,max,step,format], onChange, help]
  const pct = (x) => Math.round(x * 100) + '%';
  const jogando = () => document.body.classList.contains('playing');
  const TABS = {
    Jogo: [
      ['btn', 'Salvar progresso', 'SALVAR', (b) => { if (!jogando()) return (b.textContent = 'ENTRE NO JOGO'); b.textContent = G.saveGame && G.saveGame() ? 'SALVO ✓' : 'NÃO SALVOU'; }],
      ['rel', 'Velocidade do relógio', 'op', ['Rápido', 'Médio', 'Realista'], null, () => ['O dia dura uns 7 minutos até escurecer.', 'O dia dura uns 14 minutos até escurecer.', 'O dia dura uns 25 minutos até escurecer.'][S.rel]],
      ['leg', 'Legendas', 'sw'], ['vib', 'Vibração', 'sw'],
      ['btn', 'Restaurar configurações', 'RESTAURAR', () => confirma('Voltar todas as configurações ao padrão?', 'Seu progresso, dinheiro e casas não mudam.', 'RESTAURAR', () => { const g = S.gfx; Object.assign(S, DEF); void g; save(); gfx(); hud(); vol(); if (G.HudLay) G.HudLay.padrao(); draw(); }), 1],
      ['nota', 'As configurações não alteram seu progresso.'],
    ],
    Gráficos: [
      ['gfx', 'Qualidade', 'op', ['Leve', 'Alta', 'Máxima'], () => { G.setGfx(S.gfx); draw(); }],
      ['res', 'Resolução', 'op', [[1.25, 'Baixa'], [1.5, 'Média'], [2, 'Alta'], [3, 'Nativa']], gfx],
      ['fps30', 'Quadros por segundo', 'op', ['60', '30 (gasta menos bateria)']],
      ['auto', 'Ajuste automático de desempenho', 'sw', null, null, () => 'Se o celular pesar, o jogo baixa a resolução e deixa a rua um pouco mais calma, sem esvaziar a cidade.'],
      ['shadow', 'Sombras', 'op', ['Não', 'Baixa', 'Alta', 'Máxima'], gfx],
      ['refl', 'Reflexo na água', 'op', ['Baixo', 'Médio', 'Alto'], gfx],
      ['fx', 'Efeitos de luz', 'sw', null, () => (G.pauseDraw = 3)],
      ['dist', 'Distância de visão', 'sl', [0.4, 1.3, 0.1, pct], () => (G.pauseDraw = 3)],
      ['showFps', 'Mostrar FPS', 'sw', null, hud],
    ],
    Controles: [
      ['btn', 'Posição e tamanho dos botões', 'PERSONALIZAR', () => { if (G.HudLay) G.HudLay.edita(); }, 1],
      ['hud', 'Tamanho de todos os botões', 'sl', [0.75, 1.3, 0.05, pct], hud], ['hudOp', 'Botões visíveis', 'sl', [0.3, 1, 0.1, pct], hud],
      ['aim', 'Ajuda na mira', 'op', ['Desligada', 'Normal', 'Forte']],
      ['cam', 'Sensibilidade da câmera', 'sl', [0.3, 2.5, 0.1, pct]], ['camAds', 'Sensibilidade mirando', 'sl', [0.3, 2, 0.1, pct]], ['inv', 'Inverter câmera (cima/baixo)', 'sw'],
      ['aid', 'Ajuda ao dirigir', 'op', ['Fácil', 'Normal', 'Realista'], null, () => ['O carro gruda na pista e quase não roda.', 'Desliza nas curvas fortes e ajuda a segurar o drift.', 'Sem ajuda: acelerou demais na curva, roda.'][S.aid]],
      ['steer', 'Sensibilidade do volante', 'sl', [0.5, 1.6, 0.1, pct]],
    ],
    Som: [['vol', 'Volume geral', 'sl', [0, 1, 0.05, pct], vol], ['vMus', 'Música', 'sl', [0, 1.2, 0.05, pct], vol], ['vEng', 'Motores', 'sl', [0, 1.2, 0.05, pct], vol], ['vFx', 'Tiros, batidas e sirenes', 'sl', [0, 1.2, 0.05, pct], vol], ['vVoice', 'Vozes', 'sl', [0, 1.2, 0.05, pct], vol], ['vAmb', 'Mar, chuva e cidade', 'sl', [0, 1.2, 0.05, pct], vol]],
  };
  const css = document.createElement('style'); css.textContent = `
#btns .b{opacity:var(--ho,1)}#btns{transform:scale(var(--hs,1));transform-origin:100% 100%}
#hud #bTime,#hud #bQual,#hud #bWeather{display:none}
#cfgS{position:fixed;bottom:max(18px,env(safe-area-inset-bottom));right:max(14px,env(safe-area-inset-right));z-index:60;background:rgba(0,0,0,.45);color:#fff;border:1.5px solid rgba(255,255,255,.6);border-radius:999px;padding:10px 18px;font:700 16px system-ui,sans-serif;min-height:44px}body.playing #cfgS{display:none}
#cfg{--k:calc(min(100vh,720px)/720);position:fixed;inset:0;z-index:90;display:none;background:rgba(8,10,15,.86);color:#fff;font-family:'Barlow Condensed',system-ui,sans-serif;touch-action:pan-y}
#cfg.on{display:flex}body.cfgOn #hud,body.cfgOn #hpBox,body.cfgOn #sub,body.cfgOn .cbB,body.cfgOn #cbWeap,body.cfgOn #cbX,body.cfgOn #avH,body.cfgOn #avM,body.cfgOn #phone,body.cfgOn #painel{visibility:hidden!important}
#cfg nav{width:calc(max(var(--k)*282,196px) + env(safe-area-inset-left));flex:none;display:flex;flex-direction:column;gap:calc(var(--k)*13);overflow:auto;padding:max(calc(var(--k)*40),env(safe-area-inset-top)) calc(var(--k)*22) max(calc(var(--k)*36),env(safe-area-inset-bottom)) calc(var(--k)*28 + env(safe-area-inset-left));border-right:1.5px solid rgba(255,255,255,.32);background:rgba(10,12,18,.55)}
#cfg nav h2{font:calc(max(var(--k)*37,22px))/1.15 Anton,sans-serif;margin:0 0 calc(var(--k)*24);color:#ffce68;letter-spacing:.3px;font-weight:400}
#cfg nav button{background:rgba(255,255,255,.12);border:0;color:#fff;text-align:left;font:700 calc(max(var(--k)*30,18px))/1 'Barlow Condensed',sans-serif;text-transform:uppercase;padding:0 calc(var(--k)*28);min-height:max(calc(var(--k)*60),44px);border-radius:10px;flex:none}#cfg nav button.on{background:#ffce68;color:#0e1117}
#cfg nav .go{margin-top:auto;background:#ffce68;color:#0e1117;text-align:center;font:400 calc(max(var(--k)*34,20px))/1 Anton,sans-serif;min-height:max(calc(var(--k)*64),46px)}
#cfgD{flex:1;display:flex;flex-direction:column;min-width:0;padding:max(calc(var(--k)*42),env(safe-area-inset-top)) calc(var(--k)*64 + env(safe-area-inset-right)) 0 calc(var(--k)*60)}#cfgD h3{font:400 calc(max(var(--k)*43,25px))/1.2 Anton,sans-serif;text-transform:uppercase;padding-bottom:calc(var(--k)*14);border-bottom:2px solid rgba(255,255,255,.55);margin:0}
#cfgL{flex:1;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;padding-bottom:max(20px,env(safe-area-inset-bottom));scrollbar-width:none}
#cfgL .r{display:flex;align-items:center;gap:14px;min-height:max(calc(var(--k)*80),50px);border-bottom:1px solid rgba(255,255,255,.3);padding:5px 4px 5px 2px;flex-wrap:wrap}#cfgL .r>span{flex:1;min-width:170px;font:500 calc(max(var(--k)*30,18px))/1.15 'Barlow Condensed',sans-serif;letter-spacing:.3px}
#cfgL .r b{font-size:17px;min-width:48px;text-align:right}#cfgL .r.t{cursor:pointer;width:100%;background:none;border-width:0 0 1px;color:#fff;text-align:left}#cfgL .r.t b{color:#ffce68;font:700 calc(max(var(--k)*30,18px))/1 'Barlow Condensed',sans-serif;padding-right:12px}
#cfgL .r .k,#cfgQ button{background:#ffce68;color:#0e1117;border:2px solid #ffce68;border-radius:10px;font:700 calc(max(var(--k)*27,16px))/1 'Barlow Condensed',sans-serif;min-height:max(calc(var(--k)*54),42px);min-width:calc(max(var(--k)*186,112px));padding:0 16px}#cfgL .r .k.v,#cfgQ button.v{background:none;color:#fff}
#cfgL .o{display:flex;gap:4px;flex-wrap:wrap}#cfgL .o button{background:rgba(255,255,255,.12);color:#fff;border:0;border-radius:9px;padding:0 13px;min-height:42px;font-size:16px;font-weight:600}#cfgL .o button.on{background:#ffce68;color:#0e1117}
#cfgL input{width:210px;height:42px;accent-color:#ffce68}#cfgL p{margin:0 0 6px;flex-basis:100%;font-size:15px;color:rgba(255,255,255,.75)}#cfgL p.nt{padding:calc(var(--k)*24) 4px;font-size:calc(max(var(--k)*24,15px))}
#cfgL .sw{width:max(calc(var(--k)*92),58px);height:max(calc(var(--k)*48),32px);border-radius:99px;border:0;background:rgba(255,255,255,.25);position:relative;flex:none}#cfgL .sw::after{content:'';position:absolute;top:50%;left:5px;height:78%;aspect-ratio:1;transform:translateY(-50%);border-radius:50%;background:#fff;transition:left .15s}#cfgL .sw.on{background:#3fc562}#cfgL .sw.on::after{left:calc(100% - 5px - max(calc(var(--k)*37.4),25px))}
#cfgQ{position:absolute;inset:0;z-index:2;background:rgba(0,0,0,.66);display:grid;place-items:center}#cfgQ>div{background:#161b24;border:1.5px solid rgba(255,255,255,.3);border-radius:14px;padding:22px 26px;max-width:min(520px,86vw);text-align:center}#cfgQ h4{font:400 24px/1.2 Anton,sans-serif;margin:0 0 8px}#cfgQ p{font-size:18px;margin:0 0 18px}#cfgQ button{margin:0 6px}`;
  document.head.appendChild(css);

  let root, tab = 'Jogo', list, tit;
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
  function confirma(t, d, ok, f) { const q = el('div'); q.id = 'cfgQ'; const c = el('div'); c.append(el('h4', '', t), el('p', '', d)); const n = el('button', 'v', 'CANCELAR'), y = el('button', '', ok); n.onclick = () => q.remove(); y.onclick = () => { q.remove(); f(); }; c.append(n, y); q.append(c); root.append(q); }
  function draw() { tit.textContent = tab;
    for (const b of root.querySelectorAll('nav [data-t]')) b.classList.toggle('on', b.dataset.t === tab);
    const top = list.scrollTop; list.innerHTML = '';
    for (const [k, label, kind, opt, fn, help] of TABS[tab]) {
      if (k === 'nota') { list.append(el('p', 'nt', label)); continue; }
      if (k === 'btn') { const r = el('div', 'r'), b = el('button', 'k' + (fn ? ' v' : ''), kind); b.onclick = () => opt(b); r.append(el('span', '', label), b); list.append(r); continue; }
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
    root = el('div'); root.id = 'cfg'; const nav = el('nav'); nav.append(el('h2', '', 'CONFIGURAÇÕES')); for (const t in TABS) { const b = el('button', '', t); b.dataset.t = t; b.onclick = () => { tab = t; list.scrollTop = 0; draw(); }; nav.append(b); }
    const go = el('button', 'go', 'VOLTAR'); go.onclick = close; nav.append(go); list = el('div'); list.id = 'cfgL'; tit = el('h3'); const D = el('div'); D.id = 'cfgD'; D.append(tit, list); root.append(nav, D); document.body.appendChild(root);
    const s = el('button', '', '⚙ Configurações'); s.id = 'cfgS'; s.onclick = open; document.body.appendChild(s);
    addEventListener('keydown', (e) => { if (e.code === 'Escape' && !e.repeat) toggle(); }); hud();
  }
  function open() { const inG = document.body.classList.contains('playing'); G.paused = inG; if (inG && G.AC) { G.sfx.horn(false); G.AC.suspend(); } if (G.inp) { G.inp.sl = G.inp.sr = 0; for (const k in G.inp.b) G.inp.b[k] = 0; } root.classList.add('on'); document.body.classList.add('cfgOn'); draw(); }
  function close() { root.classList.remove('on'); document.body.classList.remove('cfgOn'); const q = $('cfgQ'); if (q) q.remove(); G.paused = false; G.camDX = 0; if (G.AC) G.AC.resume(); vol(); }
  const toggle = () => (root.classList.contains('on') ? close() : open());
  G.Settings = { vai: (t) => { tab = t; list.scrollTop = 0; draw(); }, open, close, toggle, isOpen: () => root.classList.contains('on'), TABS };
  build();
  document.addEventListener('visibilitychange', () => { if (!G.AC) return; if (document.hidden) G.AC.suspend(); else if (!G.paused) G.AC.resume(); });
  let was = null; G.register({ name: 'settings', update() { const c = !!(G.Player && G.Player.vehicle && !G.Player.vehicle.fake); if (c !== was) { was = c; document.body.classList.toggle('incar', c); } } });
})();

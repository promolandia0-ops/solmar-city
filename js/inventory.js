// ============================================================================
// SOLMAR CITY — inventory.js
// Backpack button + full-screen inventory with slow motion (G.timeMul).
//  * ARMAS: radial wheel, 8 classes. Tap a slot = take that weapon (tap again = next of the class);
//    or press the button, drag in the direction of a slot and let go. Centre = name, ammo, stats. The
//    list on the right shows every weapon of the class.
//  * COMIDA E BEBIDA: what was stored in the shops (G.Food, energy.js). Tap = consume.
//  * ITENS: vest, first-aid kit, tools, phone, map. Saved in 'solmar_itens'.
//  Keyboard: hold Tab (or Q) and move the mouse, let go = take it; quick Tab = stays open; 1–8 = class; Esc = close.
// API: G.Inv = { ITEMS, count(id), add(id,n), use(id), open(tab), close(), isOpen() }
// ============================================================================
(function () {
  const G = window.G, KEY = 'solmar_itens', SLOW = 0.08;
  const ITEMS = {
    colete: { name: 'Colete balístico', ico: '🦺', max: 3, price: 900, d: 'Proteção 100%', use() { if (G.Health.armor >= 99.5) return 'O colete já está inteiro'; G.Health.giveArmor(100); G.Combat.sound('vest'); } },
    kit: { name: 'Kit de primeiros socorros', ico: '🩹', max: 5, price: 350, d: 'Cura a vida toda', use() { if (G.Health.hp >= 99.5) return 'Sua vida já está cheia'; G.Health.heal(100); G.Combat.sound('vest'); } },
    ferramentas: { name: 'Kit de ferramentas', ico: '🧰', max: 3, price: 250, d: 'Conserta o veículo do lado', use() {
      const P = G.Player, v = P.vehicle && !P.vehicle.fake ? P.vehicle : G.Veh.list.filter((o) => !o.hidden && Math.hypot(o.x - P.x, o.z - P.z) < 5).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0];
      if (!v || !G.Veh.repair) return 'Chegue perto de um veículo'; if (v.burnt) return 'Esse não tem mais conserto'; if (v.hp == null || v.hp >= v.hpMax) return 'O veículo está inteiro'; G.Veh.repair(v); G.Combat.sound('reload'); } },
    mapa: { name: 'Mapa', ico: '🗺️', fixed: true, d: 'Ver a cidade e marcar rota', use() { close(); document.getElementById('mini').click(); } },
  };
  let own = { kit: 1 };
  try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o) { own = {}; for (const k in o) if (!(ITEMS[k] && ITEMS[k].fixed) && o[k] > 0) own[k] = ITEMS[k] ? Math.min(ITEMS[k].max, o[k] | 0) : o[k] | 0; } } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(own)); } catch (e) {} };
  const count = (id) => (ITEMS[id].fixed ? 1 : own[id] || 0);
  const add = (id, n = 1) => { const it = ITEMS[id]; if (!it || it.fixed || (own[id] || 0) + n > it.max) return false; own[id] = (own[id] || 0) + n; save(); return true; };
  function use(id) {
    const it = ITEMS[id]; if (!it || count(id) <= 0) return false; const no = it.use(); if (no) { say(no); return false; }
    if (!it.fixed) { own[id]--; if (!own[id]) delete own[id]; save(); say(it.name + ' usado'); } return true;
  }

  const css = document.createElement('style'); css.textContent = `
  #invB{position:absolute;pointer-events:auto;right:194px;bottom:4px;width:66px;height:66px;border-radius:50%;background:rgba(255,210,63,.24);border:2px solid #ffd23f;display:none;place-items:center;touch-action:none;color:#fff} #invB svg{width:54%;height:54%} #invB.on{background:rgba(255,210,63,.6)}
  #inv{position:fixed;inset:0;z-index:41;display:none;touch-action:none;color:#fff;font-family:"Barlow Condensed",sans-serif;background:radial-gradient(circle at 50% 50%,rgba(6,9,14,.55),rgba(6,9,14,.86));padding:max(8px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left))}
  #inv.on{display:block} #inv nav{position:absolute;left:max(12px,env(safe-area-inset-left));top:max(12px,env(safe-area-inset-top));bottom:max(12px,env(safe-area-inset-bottom));width:150px;display:flex;flex-direction:column;gap:8px}
  #inv nav button{min-height:50px;border-radius:12px;background:rgba(26,33,45,.92);border:1.5px solid rgba(255,255,255,.22);font-size:17px;font-weight:700;text-align:left;padding:4px 12px} #inv nav button.on{background:#ffd23f;color:#201500;border-color:#ffd23f}
  #inv .st{margin-top:auto;font-size:14px;line-height:1.5} #inv .st i{display:block;height:5px;border-radius:3px;background:rgba(255,255,255,.18);overflow:hidden;margin:0 0 4px} #inv .st i:after{content:'';display:block;height:100%;width:var(--w);background:var(--c)}
  #invX{position:absolute;right:max(12px,env(safe-area-inset-right));top:max(12px,env(safe-area-inset-top));min-height:46px;padding:0 20px;border-radius:999px;background:#fff;color:#111;font:18px Anton,sans-serif}
  #invW{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(96vh,54vw);height:min(96vh,54vw)}
  #invR{position:absolute;right:max(12px,env(safe-area-inset-right));top:calc(max(12px,env(safe-area-inset-top)) + 58px);bottom:max(12px,env(safe-area-inset-bottom));width:min(196px,21vw);overflow-y:auto;touch-action:pan-y;display:flex;flex-direction:column;gap:6px}
  #invR button{border-radius:12px;background:rgba(26,33,45,.92);border:1.5px solid rgba(255,255,255,.2);padding:4px 8px;min-height:58px;text-align:center;font-size:14px;font-weight:700;flex:none} #invR button.on{border-color:#ffd23f;background:rgba(255,210,63,.22)} #invR img{display:block;margin:0 auto;height:32px;max-width:100%;object-fit:contain} #invR small{opacity:.85;font-weight:500}
  #invG{position:absolute;left:calc(max(12px,env(safe-area-inset-left)) + 166px);right:max(12px,env(safe-area-inset-right));top:calc(max(12px,env(safe-area-inset-top)) + 58px);bottom:max(12px,env(safe-area-inset-bottom));overflow-y:auto;touch-action:pan-y;display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));grid-auto-rows:min-content;gap:8px}
  #invG button{display:flex;align-items:center;gap:10px;min-height:66px;border-radius:14px;background:rgba(26,33,45,.92);border:1.5px solid rgba(255,255,255,.22);padding:6px 10px;text-align:left} #invG button>b{font-size:30px;width:36px;text-align:center} #invG button span{flex:1;font-size:17px;font-weight:700;line-height:1.1} #invG small{font-weight:500;opacity:.8;font-size:14px} #invG u{text-decoration:none;font:20px Anton,sans-serif;color:#ffd23f} #invG button:active{background:rgba(255,210,63,.35)} #invG button:disabled{opacity:.38} #invG p{grid-column:1/-1;font-size:18px;opacity:.85;padding:14px 4px}
  #invT{position:absolute;left:calc(max(12px,env(safe-area-inset-left)) + 168px);top:max(12px,env(safe-area-inset-top));min-height:46px;display:flex;align-items:center;font:22px Anton,sans-serif} #invM{position:absolute;left:50%;bottom:max(14px,env(safe-area-inset-bottom));transform:translateX(-50%);background:#ffd23f;color:#201500;font-weight:700;font-size:17px;padding:6px 18px;border-radius:999px;opacity:0;transition:opacity .2s;pointer-events:none}
  body.vdb #invB,body.incar #invB{right:284px;bottom:8px}
  @media (max-height:560px){#invB{right:148px;bottom:2px;width:54px;height:54px} body.vdb #invB,body.incar #invB{right:206px;bottom:4px;width:48px;height:48px} #inv nav{width:132px} #inv nav button{min-height:48px;font-size:16px} #invG{left:calc(max(12px,env(safe-area-inset-left)) + 146px)} #invT{left:calc(max(12px,env(safe-area-inset-left)) + 148px)}}`;
  document.head.appendChild(css);

  const TABS = [['armas', 'ARMAS'], ['comida', 'COMIDA E BEBIDA'], ['itens', 'ITENS']], NS = 9, CEL = 8, PS = Math.PI * 2 / NS; // eight classes of weapon + the phone
  let btn, root, cv, list, grid, title, msg, stats, tab = 'armas', on = false, hover = -1, held = null, msgT = 0, drawn = 0;
  const pick = {}, el = (t, id, h, p) => { const e = document.createElement(t); if (id) e.id = id; if (h) e.innerHTML = h; (p || document.body).appendChild(e); return e; };
  const C = () => G.Combat, owned = (i) => (i === CEL ? [] : C().CATS[i].ids.filter((id) => C().owned()[id])), celular = () => { close(); C().select('punho'); if (G.Celular) G.Celular.abre(); };
  function say(t) { if (!on) { G.toast && G.toast(t, 1.6); return; } msg.textContent = t; msg.style.opacity = 1; msgT = performance.now() + 1500; }
  function open(t) {
    const P = G.Player; if (on || !P || G.paused || (G.Health && G.Health.dead) || !document.body.classList.contains('playing')) return false;
    on = true; tab = t || (P.vehicle ? 'comida' : 'armas'); const S = C().state; S.fire = 0; S.fireHeld = S.firePressed = S.nadeAim = false;
    if (G.inp) { G.inp.camDX = G.inp.camDY = 0; for (const k in G.inp.b) G.inp.b[k] = 0; } G.timeMul = SLOW;
    for (let i = 0; i < 8; i++) if (!pick[i] || pick[i] === 'punho' || !C().owned()[pick[i]]) pick[i] = owned(i).find((q) => q !== 'punho') || owned(i)[0]; hover = C().catOf(C().current()); pick[hover] = C().current();
    root.classList.add('on'); btn.classList.add('on'); draw(); return true;
  }
  function close() { if (!on) return; on = false; held = null; G.timeMul = 1; root.classList.remove('on'); btn.classList.remove('on'); msg.style.opacity = 0; }
  function equip(id, end) { if (!C().owned()[id]) return; hover = C().catOf(id); pick[hover] = id; C().select(id); if (end) close(); else draw(); }
  function slot(i) { // tap on a slot
    if (i === CEL) return celular(); const l = owned(i); if (!l.length) { hover = i; say('Você não tem — compre na Loja de Armas'); draw(); return; }
    if (hover === i && C().current() === pick[i]) { if (l.length > 1) equip(l[(l.indexOf(pick[i]) + 1) % l.length]); else close(); } else equip(pick[i] || l[0], l.length === 1);
  }
  const sector = (dx, dy) => { let a = Math.atan2(dx, -dy); if (a < 0) a += Math.PI * 2; return Math.floor((a + PS / 2) / PS) % NS; };
  function aim(dx, dy) { const i = sector(dx, dy); if (i !== hover) { hover = i; C().sound('click', null, null, null, 0.4); draw(); } }

  function draw() {
    for (const b of root.querySelectorAll('nav button')) b.classList.toggle('on', b.dataset.t === tab);
    const H = G.Health, bar = (n, v, c) => `${n}<i style="--w:${Math.round(v)}%;--c:${c}"></i>`; stats.innerHTML = bar('Vida', H.hp, '#3ddc6a') + bar('Colete', H.armor, '#3d8bff') + bar('Fôlego', (G.Food ? G.Food.stam() : 1) * 100, '#ffc43d');
    const W = tab === 'armas'; cv.style.display = list.style.display = W ? '' : 'none'; grid.style.display = title.style.display = W ? 'none' : ''; if (W) { drawWheel(); drawList(); } else drawGrid();
  }
  const ammo = (id) => { const w = C().W[id], a = C().owned()[id]; return !w.mag ? 'corpo a corpo' : !a ? 'não possui' : w.throwable ? '× ' + (a.mag + a.res) : a.mag + ' / ' + a.res; };
  function drawList() {
    list.innerHTML = ''; { const b = el('button', '', '<b style="font-size:20px">✋</b> MÃO LIVRE<br><small>guarda a arma</small>', list); b.classList.toggle('on', C().current() === 'punho'); b.onclick = () => equip('punho', true); } if (hover === CEL) { const b = el('button', '', '📱 ABRIR CELULAR', list); b.onclick = celular; return; } const ids = hover >= 0 ? owned(hover) : [];
    for (const id of ids) { if (id === 'punho') continue; const b = el('button', '', `<img alt="" src="${C().ICON_W[id] || ''}">${C().W[id].name}<br><small>${ammo(id)}</small>`, list); b.classList.toggle('on', id === C().current()); b.onclick = () => equip(id, true); }
  }
  function drawGrid() {
    grid.innerHTML = ''; title.textContent = tab === 'comida' ? 'COMIDA E BEBIDA' : 'ITENS';
    const card = (ico, name, d, n, f) => { const b = el('button', '', `<b>${ico}</b><span>${name}<br><small>${d}</small></span><u>${n}</u>`, grid); b.onclick = f; return b; };
    if (tab === 'comida') { let any = 0; const F = G.Food; for (const id in F.ITEMS) { const n = F.count(id); if (!n) continue; any = 1; const it = F.ITEMS[id]; card(it.ico, it.name, F.effect(it), '×' + n, () => { if (F.use(id)) { C().sound('vest', null, null, null, 0.4); say(it.ico + ' ' + it.name + ' — ' + F.effect(it)); } draw(); }); } if (!any) el('p', '', 'Mochila vazia. Nos bares, lanchonetes, conveniências e barracas da praia, toque em GUARDAR pra levar com você.', grid); }
    else for (const id in ITEMS) { const it = ITEMS[id], n = count(id); card(it.ico, it.name, it.d, it.fixed ? '' : n + '/' + it.max, () => { use(id); if (on) draw(); }).disabled = !n; }
  }
  function drawWheel() {
    const dpr = Math.min(3, devicePixelRatio || 1), css = cv.clientWidth || 380, sz = Math.round(css * dpr); if (cv.width !== sz) cv.width = cv.height = sz;
    const g = cv.getContext('2d'), c = sz / 2, R1 = sz * 0.495, R0 = sz * 0.225, u = sz / 380, cur = C().current(), cats = C().CATS, F = (px, f = 'Anton') => (f === 'Anton' ? '' : '700 ') + Math.round(px * u) + `px ${f === 'Anton' ? 'Anton' : '"Barlow Condensed"'},sans-serif`;
    g.clearRect(0, 0, sz, sz); g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < NS; i++) {
      const a0 = -Math.PI / 2 - PS / 2 + i * PS + 0.018, a1 = a0 + PS - 0.036, l = i === CEL ? ['cel'] : owned(i), h = i === hover, am = (a0 + a1) / 2, x = c + Math.cos(am) * sz * 0.365, y = c + Math.sin(am) * sz * 0.365, id = i === CEL ? 'cel' : pick[i] || cats[i].ids[0], im = i === CEL ? null : C().WIMG[id];
      g.beginPath(); g.arc(c, c, R1, a0, a1); g.arc(c, c, R0, a1, a0, true); g.closePath(); g.fillStyle = h ? 'rgba(255,210,63,.92)' : l.length ? 'rgba(14,18,26,.82)' : 'rgba(14,18,26,.45)'; g.fill();
      g.lineWidth = 1.5 * u; g.strokeStyle = i === C().catOf(cur) ? '#ffd23f' : 'rgba(255,255,255,.2)'; g.stroke(); g.globalAlpha = l.length ? 1 : 0.3;
      if (im && im.complete && im.naturalWidth) { const w = 84 * u, hh = w * 96 / 256; if (h) g.filter = 'brightness(0)'; g.drawImage(im, x - w / 2, y - hh / 2 - 7 * u, w, hh); g.filter = 'none'; }
      if (i === CEL) { const q = h ? '#1a1200' : '#fff'; g.strokeStyle = q; g.lineWidth = 2.4 * u; g.beginPath(); if (g.roundRect) g.roundRect(x - 10 * u, y - 27 * u, 20 * u, 34 * u, 4 * u); else g.rect(x - 10 * u, y - 27 * u, 20 * u, 34 * u); g.stroke(); g.fillStyle = q; g.fillRect(x - 3.500 * u, y + 1 * u, 7 * u, 2 * u); g.font = F(11.500, 'B'); g.fillText('CELULAR', x, y + 19 * u); continue; }
      g.fillStyle = h ? '#1a1200' : '#fff'; g.font = F(10.800, 'B'); g.fillText(cats[i].n, x, y + 17 * u); g.font = F(12, 'B'); if (l.length) g.fillText(C().W[id].mag ? ammo(id) : l.length > 1 ? '' : '—', x, y + 30 * u);
      if (l.length > 1) { const k = l.indexOf(id); for (let q = 0; q < l.length; q++) { g.globalAlpha = q === k ? 1 : 0.35; g.beginPath(); g.arc(x + (q - (l.length - 1) / 2) * 8 * u, y - 25 * u, 2.200 * u, 0, 7); g.fill(); } }
      g.globalAlpha = 1;
    }
    g.beginPath(); g.arc(c, c, R0 * 0.95, 0, 7); g.fillStyle = 'rgba(8,11,17,.92)'; g.fill();
    if (hover === CEL) { g.fillStyle = '#fff'; g.font = F(17); g.fillText('CELULAR', c, c - 12 * u); g.font = F(12, 'B'); g.fillText('ligar, táxi, banco, fotos', c, c + 10 * u); return; }
    const id = hover >= 0 && pick[hover], w = id && C().W[id]; g.fillStyle = '#fff';
    if (!w || !C().owned()[id]) { g.font = F(15); g.fillText('VAZIO', c, c - 8 * u); g.font = F(12, 'B'); g.fillText('compre na Loja de Armas', c, c + 12 * u); return; }
    let fs = 16; g.font = F(fs); while (g.measureText(w.name.toUpperCase()).width > R0 * 1.62 && fs > 9) g.font = F(--fs); g.fillText(w.name.toUpperCase(), c, c - 44 * u); g.font = F(15, 'B'); g.fillStyle = '#ffd23f'; g.fillText(ammo(id), c, c - 25 * u);
    const prec = w.melee ? 0.3 : w.throwable ? 0.5 : 1 - (w.hip || 0.03) * 13, B = [['DANO', w.dmg * (w.pellets || 1) / 170], ['CADÊNCIA', w.rate / 13], ['ALCANCE', Math.sqrt((w.range || w.reach) / 450)], ['PRECISÃO', w.scope ? 1 : prec]];
    g.font = F(10.500, 'B'); B.forEach(([n, v], k) => { const y = c + (-7 + k * 14) * u; g.textAlign = 'right'; g.fillStyle = 'rgba(255,255,255,.8)'; g.fillText(n, c - 12 * u, y); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(c - 6 * u, y - 2.500 * u, 58 * u, 5 * u); g.fillStyle = '#ffd23f'; g.fillRect(c - 6 * u, y - 2.500 * u, 58 * u * G.clamp(v, 0.06, 1), 5 * u); });
    g.textAlign = 'center'; g.font = F(11, 'B'); g.fillStyle = 'rgba(255,255,255,.75)'; g.fillText(held ? 'solte pra pegar' : 'toque aqui pra voltar', c, c + 58 * u);
  }

  const gasta = (id) => { if (own[id]) { own[id]--; if (!own[id]) delete own[id]; save(); } };
  G.Inv = { gasta, ITEMS, count, add, use, open, close, isOpen: () => on };
  G.register({
    name: 'inventory', label: 'Arrumando a mochila…',
    init() {
      btn = el('div', 'invB', '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M5 21V10a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v11z"/><path d="M9 5V3.500A1.500 1.500 0 0 1 10.500 2h3A1.500 1.500 0 0 1 15 3.500V5M8 21v-6h8v6M8 11h8"/></svg>', document.getElementById('btns')); btn.setAttribute('role', 'button'); btn.setAttribute('aria-label', 'Mochila: armas, comida e itens');
      root = el('div', 'inv'); cv = el('canvas', 'invW', '', root); const nav = el('nav', '', '', root); for (const [k, n] of TABS) { const b = el('button', '', n, nav); b.dataset.t = k; b.onclick = () => { tab = k; draw(); }; }
      stats = el('div', '', '', nav); stats.className = 'st'; list = el('div', 'invR', '', root); title = el('div', 'invT', '', root); grid = el('div', 'invG', '', root); msg = el('div', 'invM', '', root); const x = el('button', 'invX', '✕ VOLTAR', root); x.onclick = close;
      // button: tap = open (stays open); press + drag towards a slot + let go = take it
      let id = null, x0 = 0, y0 = 0;
      btn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (on) { close(); return; } if (open()) { id = e.pointerId; x0 = e.clientX; y0 = e.clientY; try { btn.setPointerCapture(id); } catch (_) {} } });
      btn.addEventListener('pointermove', (e) => { if (e.pointerId !== id || !on || tab !== 'armas') return; const dx = e.clientX - x0, dy = e.clientY - y0; if (Math.hypot(dx, dy) > 26) { held = 'btn'; aim(dx, dy); } });
      const up = (e) => { if (e.pointerId !== id) return; id = null; if (on && held === 'btn') { const p = pick[hover]; held = null; if (e.type === 'pointerup' && hover === CEL) celular(); else if (e.type === 'pointerup' && p && C().owned()[p]) equip(p, true); else close(); } }; btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up);
      cv.addEventListener('pointerdown', (e) => { e.preventDefault(); const r = cv.getBoundingClientRect(), dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2, d = Math.hypot(dx, dy); if (d < r.width * 0.215) close(); else if (d < r.width * 0.5) slot(sector(dx, dy)); });
      root.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (e.target === root) close(); });
      // keyboard + mouse
      let kt = 0;
      addEventListener('keydown', (e) => {
        if (e.code === 'Tab') e.preventDefault(); if (e.repeat || /INPUT|TEXTAREA/.test(e.target.tagName || '')) return;
        if (e.code === 'Tab' || e.code === 'KeyQ') { if (on) close(); else if (open()) { held = e.code; kt = performance.now(); draw(); } }
        else if (e.code === 'Escape' && on) { e.stopImmediatePropagation(); close(); }
        else if (/^Digit[1-8]$/.test(e.code) && !G.paused) { const i = +e.code.slice(5) - 1, l = owned(i); if (l.length) { const k = l.indexOf(C().current()); C().select(k < 0 ? (l.includes(pick[i]) ? pick[i] : l[0]) : l[(k + 1) % l.length]); if (on) equip(C().current()); } }
      }, true);
      addEventListener('keyup', (e) => { if (e.code !== held || !on) return; held = null; if (performance.now() - kt < 220) { draw(); return; } const p = pick[hover]; if (tab === 'armas' && p && C().owned()[p]) equip(p, true); else close(); });
      addEventListener('pointermove', (e) => { if (!on || e.pointerType !== 'mouse' || !held || held === 'btn' || tab !== 'armas') return; const dx = e.clientX - innerWidth / 2, dy = e.clientY - innerHeight / 2; if (Math.hypot(dx, dy) > 40) aim(dx, dy); });
      addEventListener('wheel', (e) => { if (!on || tab !== 'armas') return; const l = owned(hover); if (l.length > 1) { pick[hover] = l[(l.indexOf(pick[hover]) + (e.deltaY > 0 ? 1 : -1) + l.length) % l.length]; draw(); } }, { passive: true });
    },
    update() {
      const P = G.Player, hud = document.getElementById('hud'), show = P && hud.classList.contains('on') && !(G.Health && G.Health.dead) && !(P.vehicle && P.vehicle.fake) && !(G.camOverride && !P.vehicle) && !(C() && C().SHOP.open), d = show ? 'grid' : 'none';
      if (btn._d !== d) { btn._d = d; btn.style.display = d; } if (on && !show) close();
      if (on && msgT && performance.now() > msgT) { msgT = 0; msg.style.opacity = 0; }
      if (on && performance.now() - drawn > 500 && tab !== 'armas') { drawn = performance.now(); const H = G.Health, i = stats.querySelectorAll('i'); i[0].style.setProperty('--w', H.hp + '%'); i[1].style.setProperty('--w', H.armor + '%'); }
    },
  });
})();

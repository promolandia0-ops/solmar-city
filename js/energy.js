// ============================================================================
// SOLMAR CITY — energy.js (owner: lead)
// Stamina + energy drinks.
//  * Running drains stamina (yellow bar under health); at zero you can only walk
//    until it recovers a bit. Stamina refills when not running.
//  * Energy drinks ("Energético Raio", "Guaraná Turbo", "Café Forte"): coolers at
//    bars / convenience stores / gas stations (G.World.drinkSpots from the map
//    agent, plus a few placed here). Walk up → button BEBER → costs $, plays the
//    drink sound, refills stamina, and gives a timed boost (+speed, no drain,
//    small health regen) shown as a lightning icon with a countdown.
//  * Everything can be bought to carry (GUARDAR): G.Food {ITEMS, count, add, use, stam}, saved in 'solmar_comida',
//    used from the inventory (inventory.js).
// ============================================================================
(function () {
  const G = window.G, T = G.T;
  // catalogue: kind energy (stamina boost) / food (health) / drink (stamina) / alcohol (drunk) / smoke
  const ITEMS = {
    raio: { name: 'Energético Raio', ico: '⚡', price: 12, kind: 'energy', boost: 60, mul: 1.25 },
    turbo: { name: 'Guaraná Turbo', ico: '🥤', price: 6, kind: 'energy', boost: 35, mul: 1.15 },
    cafe: { name: 'Café Forte', ico: '☕', price: 4, kind: 'energy', boost: 25, mul: 1.1 },
    agua: { name: 'Água Gelada', ico: '💧', price: 3, kind: 'drink', stam: 0.5, hp: 3 },
    coco: { name: 'Água de Coco', ico: '🥥', price: 8, kind: 'drink', stam: 0.8, hp: 10 },
    refri: { name: 'Refrigerante', ico: '🥤', price: 5, kind: 'drink', stam: 0.4, hp: 4 },
    coxinha: { name: 'Coxinha', ico: '🍗', price: 7, kind: 'food', hp: 20 },
    pastel: { name: 'Pastel de Carne', ico: '🥟', price: 9, kind: 'food', hp: 25 },
    podrao: { name: 'Cachorro-Quente', ico: '🌭', price: 12, kind: 'food', hp: 35 },
    pipoca: { name: 'Pipoca', ico: '🍿', price: 8, kind: 'food', hp: 15 },
    xestadio: { name: 'X-Estádio', ico: '🍔', price: 18, kind: 'food', hp: 50 },
    chiclete: { name: 'Chiclete', ico: '🍬', price: 2, kind: 'food', hp: 4 },
    jornal: { name: 'Gazeta de Solmar', ico: '📰', price: 4, kind: 'ler' },
    xtudo: { name: 'X-Tudo', ico: '🍔', price: 22, kind: 'food', hp: 60 },
    acai: { name: 'Açaí 500ml', ico: '🍧', price: 18, kind: 'food', hp: 40, stam: 0.5 },
    pf: { name: 'Prato Feito', ico: '🍛', price: 25, kind: 'food', hp: 80 },
    cerveja: { name: 'Cerveja Gelada', ico: '🍺', price: 8, kind: 'alcohol', drunk: 0.18, hp: 2 },
    caipirinha: { name: 'Caipirinha', ico: '🍹', price: 15, kind: 'alcohol', drunk: 0.28, hp: 2 },
    cachaca: { name: 'Dose de Cachaça', ico: '🥃', price: 6, kind: 'alcohol', drunk: 0.35 },
    cigarro: { name: 'Cigarro', ico: '🚬', price: 2, kind: 'smoke', hp: 3 },
  };
  const MENUS = {
    conv: { title: 'Conveniência', items: ['raio', 'turbo', 'agua', 'refri', 'coxinha', 'cerveja', 'cigarro'] },
    bar: { title: 'Boteco', items: ['cerveja', 'caipirinha', 'cachaca', 'pastel', 'coxinha', 'pf', 'refri', 'cigarro'] },
    lanche: { title: 'Lanchonete', items: ['podrao', 'xtudo', 'pastel', 'acai', 'refri', 'agua', 'cafe'] },
    estadio: { title: 'Barraca do Estádio', items: ['pipoca', 'podrao', 'xestadio', 'refri', 'agua', 'cerveja'] },
    banca: { title: 'Banca de Jornal', items: ['jornal', 'chiclete', 'agua', 'refri', 'cigarro'] },
    pipoca: { title: 'Pipoqueiro', items: ['pipoca', 'refri', 'agua'] },
    pf: { title: 'Lanchonete', items: ['pf', 'xtudo', 'podrao', 'pastel', 'coxinha', 'acai', 'refri', 'agua', 'cafe'] },
    feira: { title: 'Feira', items: ['pastel', 'banana', 'maca', 'queijo', 'coco', 'suco'] },
    metro: { title: 'Carrinho', items: ['agua', 'refri', 'coxinha', 'pastel', 'cafe', 'turbo'] },
    praia: { title: 'Barraca', items: ['coco', 'agua', 'refri', 'cerveja', 'caipirinha', 'acai', 'turbo'] },
  };
  const KEY = 'solmar_comida', MAXF = 9; let bag = { agua: 1, coxinha: 1 };
  try { const b = JSON.parse(localStorage.getItem(KEY) || 'null'); if (b) { bag = {}; for (const k in b) if (ITEMS[k] && b[k] > 0) bag[k] = Math.min(MAXF, b[k] | 0); } } catch (e) {}
  const saveBag = () => { try { localStorage.setItem(KEY, JSON.stringify(bag)); } catch (e) {} };
  const effect = (it) => (it.kind === 'usar' ? 'usar / tirar' : it.kind === 'ler' ? 'as manchetes do dia' : it.kind === 'food' ? '+' + it.hp + ' vida' : it.kind === 'energy' ? 'energia ' + it.boost + ' s' : it.kind === 'drink' ? '+' + Math.round(it.stam * 100) + '% fôlego' : it.kind === 'alcohol' ? 'álcool' : '+' + it.hp + ' vida, relaxa');
  G.Food = {
    ITEMS, MENUS, MAX: MAXF, effect, count: (id) => bag[id] || 0, stam: () => stam,
    add(id, n = 1) { if (ITEMS[id] && ITEMS[id].inv) return G.Inv ? G.Inv.add(ITEMS[id].inv, n) : false; if (!ITEMS[id] || (bag[id] || 0) + n > MAXF) return false; bag[id] = (bag[id] || 0) + n; saveBag(); return true; },
    use(id) { if (!(bag[id] > 0)) return false; if (ITEMS[id].kind === 'usar' && id !== 'bola' && !ITEMS[id].gasta) { apply(ITEMS[id]); return true; } bag[id]--; if (!bag[id]) delete bag[id]; saveBag(); apply(ITEMS[id]); return true; },
  };
  const DRINKS = Object.values(ITEMS).filter((i) => i.kind === 'energy');
  let stam = 1, boostT = 0, boostMul = 1, tired = false, ui, bar, icon, spots = [], cooler, near = null, menu = null, drunk = 0, smokeT = 0, smoke;

  function buildUI() {
    ui = document.createElement('div');
    ui.style.cssText = 'height:4px;background:rgba(0,0,0,.45);border-radius:3px;overflow:hidden;margin-top:3px';
    bar = document.createElement('i'); bar.style.cssText = 'display:block;height:100%;width:100%;background:linear-gradient(90deg,#ffc43d,#ffe27a)'; ui.appendChild(bar);
    const box = document.getElementById('hpBox'); (box || document.body).appendChild(ui);
    icon = document.createElement('div');
    icon.style.cssText = 'position:fixed;z-index:11;pointer-events:none;left:calc(max(16px,env(safe-area-inset-left)) + 156px);top:calc(max(12px,env(safe-area-inset-top)) + 60px);font:16px Anton,sans-serif;color:#ffe27a;text-shadow:0 1px 4px #000;display:none';
    document.body.appendChild(icon);
    const st = document.createElement('style');
    st.textContent = `#shopM{position:fixed;inset:0;z-index:42;display:none;place-items:center;background:rgba(0,0,0,.55)}#shopM.on{display:grid}
      #shopM .box{background:#151a22;border:2px solid #ffd27a;border-radius:18px;padding:14px 16px;width:min(560px,92vw);max-height:86vh;overflow:auto;color:#fff;font-family:Barlow Condensed,sans-serif}
      #shopM h3{font:26px Anton,sans-serif;margin:0 0 4px;color:#ffd27a}#shopM .sub{opacity:.75;font-size:14px;margin-bottom:8px}
      #shopM .g{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:8px}#shopM .rw{display:flex;gap:4px}#shopM .rw .it{flex:1;min-width:0}#shopM .rw .gd{flex:none;width:76px;border-radius:12px;background:rgba(255,210,122,.18);border:1.5px solid rgba(255,210,122,.7);color:#ffd27a;font:700 13px/1.15 Barlow Condensed,sans-serif;padding:2px}#shopM button:disabled{opacity:.4}
      #shopM button.it{display:flex;gap:8px;align-items:center;background:rgba(255,255,255,.08);border:1.5px solid rgba(255,255,255,.25);border-radius:12px;padding:8px 10px;color:#fff;font:17px Barlow Condensed,sans-serif;text-align:left;min-height:52px}
      #shopM button.it b{font-size:26px}#shopM button.it span{flex:1}#shopM button.it i{font-style:normal;color:#7dff9a;font-weight:700}
      #shopM .x{margin-top:10px;width:100%;background:#fff;color:#111;border-radius:999px;font:20px Anton,sans-serif;padding:8px;min-height:46px}
      @media (max-height:560px){#shopM .box{padding:8px 10px}#shopM h3{font-size:20px}#shopM button.it{min-height:42px;font-size:15px;padding:5px 8px}#shopM button.it b{font-size:20px}}`;
    document.head.appendChild(st);
    menu = document.createElement('div'); menu.id = 'shopM'; menu.innerHTML = '<div class="box"><h3></h3><div class="sub"></div><div class="g"></div><button class="x">✕ SAIR</button></div>';
    document.body.appendChild(menu); menu.querySelector('.box').style.touchAction = 'pan-y';
    menu.querySelector('.x').addEventListener('click', () => menu.classList.remove('on'));
    menu.addEventListener('pointerdown', (e) => e.stopPropagation());
  }
  function openMenu(spot) {
    const M = MENUS[spot.menu] || MENUS.conv, sub = menu.querySelector('.sub'), g = menu.querySelector('.g');
    menu.querySelector('h3').textContent = spot.name || M.title;
    const draw = () => {
      sub.textContent = 'Seu dinheiro: $' + (G.money || 0).toLocaleString('pt-BR') + '  ·  toque no produto pra consumir agora, ou guarde na mochila'; g.innerHTML = '';
      const row = (ico, name, eff, price, eat, keep, n, max) => {
        const r = document.createElement('div'); r.className = 'rw'; const b = document.createElement('button'); b.className = 'it';
        b.innerHTML = `<b>${ico}</b><span>${name}<br><small style="opacity:.7">${eff}</small></span><i>$${price}</i>`;
        const k = document.createElement('button'); k.className = 'gd'; k.innerHTML = `GUARDAR<br>${n}/${max}`; k.disabled = n >= max;
        b.addEventListener('click', () => { (eat || keep)(); draw(); }); k.addEventListener('click', () => { keep(); draw(); }); r.append(b, k); g.appendChild(r);
      };
      for (const id of M.items) { const it = ITEMS[id]; row(it.ico, it.name, effect(it), it.price, () => consume(it), () => buy(it.price, it.name, () => G.Food.add(id)), G.Food.count(id), MAXF); }
      if (M === MENUS.conv && G.Inv) for (const id of ['kit', 'ferramentas']) { const it = G.Inv.ITEMS[id]; row(it.ico, it.name, it.d, it.price, null, () => buy(it.price, it.name, () => G.Inv.add(id, 1)), G.Inv.count(id), it.max); }
    };
    draw(); menu._at = [G.Player.x, G.Player.z]; menu.classList.add('on');
  }
  G.openFood = (s) => openMenu(s);
  function buy(price, name, add) {
    if ((G.money ?? 0) < price) { G.toast && G.toast('Sem grana pra ' + name + ' ($' + price + ')', 1.6); return; }
    if (!add()) { G.toast && G.toast('Não cabe mais na mochila', 1.6); return; }
    G.addMoney && G.addMoney(-price); G.toast && G.toast(name + ' na mochila', 1.4);
  }
  function buildSpots() {
    const list = [];
    // our own in Solmar: beach barracas, the pier, downtown snack bars, the serra village
    if (!(G.World && G.World.nova)) for (const [x, z, m, n] of [[440, 120, 'praia', 'Barraca do Zé'], [440, -260, 'praia', 'Barraca da Praia'], [700, 18, 'praia', 'Quiosque do Píer'], [-150, 92, 'lanche', 'Lanchonete Central'], [-1585, 190, 'bar', 'Bar da Serra'], [300, 420, 'conv', 'Conveniência 24h'], [-420, -360, 'bar', 'Boteco do Norte'], [-380, 330, 'lanche', 'Pastelaria Sul']]) list.push({ x, z, menu: m, name: n });
    if (G.World && G.World.nova && G.Obra) { let i = 0; for (const l of G.Obra.lots) if (l.m.id === 'restaurante' || l.m.id === 'birosca' && i++ % 9 === 0) list.push({ x: l.x + Math.sin(l.a) * 1.2, z: l.z + Math.cos(l.a) * 1.2, h: l.a, menu: l.m.id === 'quiosque' ? 'praia' : l.m.id === 'birosca' ? 'bar' : 'lanche', name: l.m.id === 'quiosque' ? 'Quiosque da Praia' : l.m.id === 'birosca' ? 'Bar da Vila' : 'Restaurante da Orla' }); }
    const map = { bar: 'bar', conv: 'conv', gas: 'conv', lanche: 'lanche' };
    if (G.World && G.World.shops) for (const s of G.World.shops) if (map[s.type]) list.push({ x: s.x, z: s.z, y: s.y, menu: map[s.type], name: s.name, h: s.h, own: true });
    if (G.World && G.World.drinkSpots) for (const s of G.World.drinkSpots) list.push({ x: s.x, z: s.z, y: s.y, menu: 'conv', name: 'Freezer de bebidas', h: s.h, own: true });
    // a cooler (freezer "GELADA") marks the counter of our own spots; districts draw their own counters
    const geo = new T.BoxGeometry(0.9, 1.2, 0.7); geo.translate(0, 0.6, 0);
    const c = G.cv(128, 128), g = c.getContext('2d'); g.fillStyle = '#d8262b'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#fff'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.fillText('GELADA', 64, 40); g.fillStyle = '#2fd0ff'; g.fillRect(14, 58, 100, 46); g.fillStyle = '#04202a'; g.font = 'bold 20px sans-serif'; g.fillText('ENERGIA', 64, 88);
    const mine = list.filter((s) => !s.own);
    cooler = new T.InstancedMesh(geo, new T.MeshStandardMaterial({ map: G.tex(c), roughness: 0.4, metalness: 0.2, emissive: new T.Color('#401010'), emissiveIntensity: 0.4 }), Math.max(1, mine.length));
    const m = new T.Matrix4();
    for (const s of list) s.y = s.y ?? G.ground(s.x, s.z);
    mine.forEach((s, i) => { m.makeRotationY(s.h || 0).setPosition(s.x, s.y, s.z); cooler.setMatrixAt(i, m); G.addCol(s.x - 0.45, s.x + 0.45, s.z - 0.35, s.z + 0.35, s.y + 1.2, false, s.y - 1); });
    cooler.count = mine.length; cooler.castShadow = true; G.scene.add(cooler);
    spots = list; if (G.World) G.World.foodSpots = spots;
    if (G.mapHooks) G.mapHooks.push((ctx, X, Z) => { for (const s of spots) { if (s.own) continue; ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(X(s.x), Z(s.z), 6, 0, 7); ctx.fill(); ctx.fillStyle = '#ffb020'; ctx.beginPath(); ctx.arc(X(s.x), Z(s.z), 4.5, 0, 7); ctx.fill(); } });
  }
  function consume(it) {
    if ((G.money ?? 0) < it.price) { G.toast && G.toast('Sem grana pra ' + it.name + ' ($' + it.price + ')', 1.6); return; }
    G.addMoney && G.addMoney(-it.price); apply(it);
  }
  function apply(it) {
    if (it.usar) { it.usar(); return; }
    if (it.kind === 'ler') { const M = ['PREFEITO INAUGURA A MESMA PRAÇA PELA TERCEIRA VEZ', 'POLÍCIA PROCURA CARRO QUE CAIU NO MAR. O TERCEIRO ESTA SEMANA', 'CASSINO NEGA TUDO, INCLUSIVE O QUE NINGUÉM PERGUNTOU', 'ESTÁDIO LOTADO: TORCIDA COMEMORA EMPATE COMO TÍTULO', 'PREVISÃO: SOL, COM PANCADAS NA MADRUGADA', 'MORADOR DO NOBRE RECLAMA DO BARULHO DO PRÓPRIO HELICÓPTERO']; it.n = ((it.n || 0) + 1) % M.length; G.toast && G.toast('📰 ' + M[it.n], 4); return; }
    if (it.hp && G.Health && G.Health.heal) G.Health.heal(it.hp); if (it.kind !== 'smoke' && G.Player) G.Player.comer = { t: 3, T: 3, k: it.kind };
    if (it.stam) { stam = Math.min(1, stam + it.stam); tired = false; }
    if (it.kind === 'energy') { stam = 1; tired = false; boostT = Math.max(boostT, it.boost); boostMul = Math.max(boostMul, it.mul); }
    if (it.kind === 'alcohol') { drunk = Math.min(1.2, drunk + it.drunk); if (drunk > 0.9) G.toast && G.toast('Tá chapado, hein… melhor não dirigir', 2); }
    if (it.kind === 'smoke') smokeT = 9;
    G.toast && G.toast(it.ico + ' ' + it.name + (it.kind === 'food' ? '  +' + it.hp + ' vida' : it.kind === 'energy' ? '  ⚡ ' + it.boost + 's' : ''), 1.8);
  }
  function buildSmoke() {
    const c = G.cv(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(230,230,230,.8)'); gr.addColorStop(1, 'rgba(230,230,230,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const mat = new T.SpriteMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.5 });
    smoke = []; for (let i = 0; i < 6; i++) { const sp = new T.Sprite(mat.clone()); sp.visible = false; sp.scale.setScalar(0.2); G.scene.add(sp); smoke.push({ sp, t: i / 6 }); }
  }
  // the act button opens the shop menu next to a counter
  const prevAct = G.onAct;
  G.onAct = (...a) => { if (near && !G.Player.vehicle) { openMenu(near); return true; } return prevAct ? prevAct(...a) : false; };

  G.register({
    name: 'energy', label: 'Abrindo os botecos…',
    init() { buildUI(); buildSpots(); buildSmoke(); },
    update(dt) {
      const P = G.Player; if (!P) return;
      const inp = G.inp || {}, moving = Math.hypot(P.vx || 0, P.vz || 0) > 5 && !P.vehicle && !P.swim;
      if (boostT > 0) { boostT -= dt; if (boostT <= 0) { boostMul = 1; G.toast && G.toast('O efeito do energético passou', 1.5); } }
      if (inp.run && moving && boostT <= 0) stam = Math.max(0, stam - dt / (16 * (G.stamK || 1))); /* G.stamK: street gym (atividades.js) */
      else stam = Math.min(1, stam + dt / (moving ? 30 : 7));
      if (stam <= 0) tired = true; if (tired && stam > 0.3) tired = false;
      if (boostT > 0 && G.Health && G.Health.heal && G.Health.hp < 100) G.Health.heal(dt * 1.5);
      G.canRun = !tired; G.runMul = boostT > 0 ? boostMul : 1;
      bar.style.width = (stam * 100).toFixed(1) + '%'; bar.style.background = tired ? '#d9572b' : boostT > 0 ? 'linear-gradient(90deg,#2fd0ff,#bff4ff)' : 'linear-gradient(90deg,#ffc43d,#ffe27a)';
      icon.style.display = boostT > 0 || drunk > 0.15 ? 'block' : 'none'; icon.textContent = (boostT > 0 ? '⚡ ' + Math.ceil(boostT) + 's ' : '') + (drunk > 0.15 ? '🍺'.repeat(Math.min(4, Math.ceil(drunk * 3))) : '');
      // drunk: the world sways, the view blurs, walking/driving drifts
      if (drunk > 0) {
        drunk = Math.max(0, drunk - dt / 100);
        const k = Math.min(1, drunk), t = G.clock;
        if (G.cam) { G.cam.yaw += Math.sin(t * 0.7) * k * dt * 0.5; G.cam.pitch += Math.sin(t * 0.53 + 1) * k * dt * 0.15; }
        if (P.vehicle && P.vehicle.mode === 'player') P.vehicle.h += Math.sin(t * 0.9) * k * dt * 0.25;
        else if (!P.vehicle && moving) { P.vx += Math.sin(t * 1.3) * k * dt * 4; P.vz += Math.cos(t * 1.1) * k * dt * 4; }
        G.renderer.domElement.style.filter = k > 0.05 ? `blur(${(k * 1.6).toFixed(2)}px) saturate(${(1 + k * 0.5).toFixed(2)})` : '';
      } else if (G.renderer.domElement.style.filter) G.renderer.domElement.style.filter = '';
      // cigarette: smoke puffs at the mouth
      if (smokeT > 0) { smokeT -= dt; for (const s of smoke) { s.t = (s.t + dt * 0.45) % 1; s.sp.visible = !P.vehicle; s.sp.position.set(P.x + Math.sin(P.h) * 0.25, P.y + 1.65 + s.t * 1.2, P.z + Math.cos(P.h) * 0.25 + s.t * 0.3); s.sp.scale.setScalar(0.12 + s.t * 0.6); s.sp.material.opacity = 0.45 * (1 - s.t) * Math.min(1, smokeT); } }
      else if (smoke[0].sp.visible) for (const s of smoke) s.sp.visible = false;
      near = null;
      if (!P.vehicle) for (const s of spots) if (Math.abs(s.x - P.x) < 3 && Math.abs(s.z - P.z) < 3 && Math.abs((s.y || 0) - P.y) < 3) { near = s; break; }
      if (near) G.actLabel = '🛒 ' + (near.name || 'COMPRAR').toUpperCase();
      if (menu.classList.contains('on') && !(G.Metro && G.Metro.ride) && (P.vehicle || !menu._at || Math.hypot(menu._at[0] - P.x, menu._at[1] - P.z) > 4)) menu.classList.remove('on'); // walked away (also for menus opened by lugares.js with G.openFood)
    },
  });
})();

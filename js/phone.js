// ============================================================================
// SOLMAR CITY — phone.js (owner: lead)
// The player's smartphone, the SolFone (game keeps running while
// it's open): Bora Solmar / Táxi Solmar (book, watch it drive to you on the minimap,
// ride, skip the ride for a fee), Traz Meu Carro (deliver your last car: $100 +
// distance, not while wanted, 3 free a day), Banco Solmar (cash vs bank: only cash is
// lost when you die or get busted), Radar Auto (scan a car: value, alarm, tracker),
// Câmera + Cliques feed, Fitness, Clima, Contatos and Emergência 190/192/193.
// ============================================================================
(function () {
  const G = window.G, T = G.T, $ = (id) => document.getElementById(id);
  let store = {}; try { store = JSON.parse(localStorage.getItem('solmar_phone') || '{}'); } catch (e) {}
  const S = { bank: store.bank || 0, photos: store.photos || [], fit: store.fit || { walk: 0, run: 0, swim: 0, drive: 0 }, scooter: store.scooter || { day: '', used: 0 } };
  const save = () => { try { localStorage.setItem('solmar_phone', JSON.stringify({ bank: S.bank, photos: S.photos.slice(-12), fit: S.fit, scooter: S.scooter })); } catch (e) {} };
  G.Phone = S;
  const money = () => '$' + Math.round(G.money).toLocaleString('pt-BR');
  const canPay = (n) => (G.money || 0) + S.bank >= n;
  const pay = (n) => { if (G.money >= n) { G.money -= n; } else { const rest = n - G.money; G.money = 0; S.bank = Math.max(0, S.bank - rest); } G.refreshMoney && G.refreshMoney(); save(); };

  // ---------------------------------------------------------------- UI
  const css = document.createElement('style');
  css.textContent = `
  #phBtn{position:fixed;z-index:12;left:max(16px,env(safe-area-inset-left));top:calc(max(12px,env(safe-area-inset-top)) + 84px);width:44px;height:66px;border-radius:10px;border:2px solid rgba(255,255,255,.8);background:linear-gradient(160deg,#1d2533,#0b0f16);box-shadow:0 4px 14px rgba(0,0,0,.5);display:none}
  #phBtn::after{content:'';position:absolute;left:50%;bottom:5px;width:14px;height:3px;margin-left:-7px;border-radius:2px;background:rgba(255,255,255,.7)}
  #phBtn b{position:absolute;inset:6px 5px 12px;border-radius:5px;background:linear-gradient(160deg,#ff8a3d,#c2185b)}
  #phone{position:fixed;z-index:35;right:max(14px,env(safe-area-inset-right));bottom:max(10px,env(safe-area-inset-bottom));width:min(300px,46vw);height:min(560px,92vh);border-radius:34px;background:#0a0d12;border:3px solid #2b3340;box-shadow:0 20px 60px rgba(0,0,0,.6);display:none;overflow:hidden;font-family:'Barlow Condensed',system-ui,sans-serif;color:#fff;touch-action:manipulation}
  #phone.on{display:flex;flex-direction:column;animation:phUp .25s ease-out}
  @keyframes phUp{from{transform:translateY(40px);opacity:0}}
  #phTop{display:flex;justify-content:space-between;padding:12px 22px 4px;font-size:14px;font-weight:700}
  #phScr{flex:1;overflow-y:auto;padding:8px 14px 14px;background:linear-gradient(170deg,#28123d 0%,#7a1f4d 45%,#e0603a 100%)}
  #phScr.app{background:#0f141c}
  #phNav{display:flex;justify-content:space-around;padding:8px 0 12px;background:#0a0d12}
  #phNav button{font-size:15px;font-weight:700;padding:6px 16px;border-radius:999px;background:#1d2533;min-height:36px}
  .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:14px 8px;padding-top:10px}
  .app{display:flex;flex-direction:column;align-items:center;gap:5px;font-size:13px;font-weight:700;text-shadow:0 1px 2px #000}
  .ico{width:54px;height:54px;border-radius:15px;display:grid;place-items:center;font:22px Anton,sans-serif;box-shadow:0 4px 10px rgba(0,0,0,.35)}
  .ph h3{font:24px Anton,sans-serif;margin:4px 0 8px}
  .ph p{font-size:15px;opacity:.9;margin:6px 0;line-height:1.3}
  .ph .row{display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid rgba(255,255,255,.08);font-size:16px}
  .ph .btn{display:block;width:100%;margin:8px 0;padding:11px;border-radius:12px;font:18px Anton,sans-serif;background:#ffd27a;color:#2a1300;min-height:44px}
  .ph .btn.alt{background:#253043;color:#fff}.ph .btn.red{background:#e53935;color:#fff}.ph .btn.blue{background:#1e63d6;color:#fff}
  .ph .big{font:40px Anton,sans-serif}
  .ph .photo{width:100%;border-radius:10px;margin:6px 0;display:block}
  #rideBar{position:fixed;z-index:13;left:50%;transform:translateX(-50%);bottom:max(14px,env(safe-area-inset-bottom));display:none;gap:8px;align-items:center;background:rgba(10,12,20,.7);backdrop-filter:blur(6px);padding:8px 12px;border-radius:14px;font:700 15px 'Barlow Condensed',sans-serif;color:#fff}
  #rideBar button{background:#ffd27a;color:#2a1300;font:16px Anton,sans-serif;padding:8px 14px;border-radius:10px;min-height:40px}
  @media (max-height:560px){#phBtn{top:calc(max(6px,env(safe-area-inset-top)) + 66px);width:34px;height:52px}#phone{height:94vh;width:min(270px,42vw)}.ico{width:44px;height:44px;font-size:18px}.grid{gap:10px 6px}}`;
  document.head.appendChild(css);
  const btn = document.createElement('button'); btn.id = 'phBtn'; btn.innerHTML = '<b></b>'; btn.setAttribute('aria-label', 'Celular'); document.body.appendChild(btn);
  const ph = document.createElement('div'); ph.id = 'phone'; ph.className = 'ph';
  ph.innerHTML = '<div id="phTop"><span id="phClock">12:00</span><span>SolFone · 5G ▮▮▮</span></div><div id="phScr"></div><div id="phNav"><button id="phHome">Início</button><button id="phClose">Fechar</button></div>';
  document.body.appendChild(ph);
  const ride = document.createElement('div'); ride.id = 'rideBar'; document.body.appendChild(ride);
  for (const el of [btn, ph, ride]) { el.addEventListener('pointerdown', (e) => e.stopPropagation()); }
  const scr = () => $('phScr');
  let open = false;
  const show = (on) => { open = on; ph.classList.toggle('on', on); if (on) home(); G.sfx.play('door', 0.3); };
  btn.addEventListener('click', () => show(!open));
  $('phClose').addEventListener('click', () => show(false));
  $('phHome').addEventListener('click', home);
  addEventListener('keydown', (e) => { if (e.code === 'KeyP' || e.code === 'ArrowUp' && e.altKey) show(!open); });
  const APPS = [
    ['Bora Solmar', '#111', '#ffd400', 'R', rydeMe], ['Contatos', '#2e7d32', '#fff', 'C', contacts], ['Emergência', '#c62828', '#fff', '+', emergency], ['Imóveis', '#00695c', '#fff', '⌂', () => G.Places && G.Places.homesPage(page, money)],
    ['Traz Meu Carro', '#ff6d00', '#fff', 'S', scooter], ['Banco Solmar', '#1b5e20', '#b9f6ca', '$', buckme], ['Radar Auto', '#4a148c', '#ea80fc', 'W', waink],
    ['Câmera', '#263238', '#fff', '◉', camera], ['Cliques', '#ad1457', '#fff', 'Sn', snapmatic], ['Fitness', '#00838f', '#fff', 'F', fitness],
    ['Clima', '#1565c0', '#fff', '☀', clima], ['Mapa', '#37474f', '#fff', 'M', () => { show(false); document.getElementById('mini').click(); }], ['Ajustes', '#455a64', '#fff', '⚙', ajustes],
  ];
  function home() {
    const s = scr(); s.className = ''; s.id = 'phScr';
    s.innerHTML = `<div style="text-align:center;margin:6px 0 2px;font:44px Anton,sans-serif" id="phBigClock"></div><div style="text-align:center;font-size:14px;opacity:.85">Carteira ${money()} · Banco $${Math.round(S.bank).toLocaleString('pt-BR')}</div><div class="grid">` +
      APPS.map(([n, bg, fg, l], i) => `<button class="app" data-i="${i}"><span class="ico" style="background:${bg};color:${fg}">${l}</span>${n}</button>`).join('') + '</div>';
    s.querySelectorAll('.app').forEach((b) => b.addEventListener('click', () => { G.sfx.play('step', 2); const a = APPS[+b.dataset.i]; scr().className = 'app'; a[4](); }));
    tickClock();
  }
  function page(html) { const s = scr(); s.className = 'app'; s.innerHTML = html; return s; }
  function tickClock() { const t = G.hourStr ? G.hourStr() : '12:00'; $('phClock').textContent = t; const b = $('phBigClock'); if (b) b.textContent = t; }

  // ---------------------------------------------------------------- driving AI for service vehicles (grid-aware)
  function navAI(v, getTarget, stopDist, maxV) {
    return (v, dt) => {
      const [tx0, tz0] = getTarget();
      let tx = tx0, tz = tz0;
      const dP = Math.hypot(tx0 - v.x, tz0 - v.z);
      const inCity = (x, z) => x > G.X0 - 30 && x < G.XMAX + 30 && z > G.Z0 - 30 && z < G.ZMAX + 30;
      const nav = G.World && G.World.nova && dP > 26 ? G.navNext(v, tx0, tz0) : null; if (nav) { tx = nav[0]; tz = nav[1]; v.wp = nav; }
      else if (dP > 60 && inCity(v.x, v.z)) {
        const ni = (x) => G.clamp(Math.round((x - G.X0) / G.S), 0, G.NX - 1), nj = (z) => G.clamp(Math.round((z - G.Z0) / G.S), 0, G.NZ - 1);
        const pi = ni(tx0), pj = nj(tz0);
        if (!v.wp || Math.hypot(v.wp[0] - v.x, v.wp[1] - v.z) < 13) {
          const ci = ni(v.x), cj = nj(v.z), cx = G.X0 + ci * G.S, cz = G.Z0 + cj * G.S;
          if (Math.hypot(cx - v.x, cz - v.z) > 14) v.wp = [cx, cz];
          else { let a = ci, b = cj; if (Math.abs(pi - ci) >= Math.abs(pj - cj) && pi !== ci) a += Math.sign(pi - ci); else if (pj !== cj) b += Math.sign(pj - cj); v.wp = [G.X0 + a * G.S, G.Z0 + b * G.S]; }
        }
        tx = v.wp[0]; tz = v.wp[1];
      } else v.wp = null;
      const diff = G.angD(v.h, Math.atan2(tx - v.x, tz - v.z));
      v.stuckT = Math.abs(v.vf) < 1.2 && dP > stopDist + 4 ? (v.stuckT || 0) + dt : 0;
      if (v.stuckT > 2) v.backT = 1.3;
      if (v.backT > 0) { v.backT -= dt; return [-1, G.clamp(diff * 2, -1, 1), false, false]; }
      if (dP < stopDist) return [v.vf > 0.5 ? -1 : 0, 0, true, false];
      const lim = Math.min(maxV, 6 + dP * 0.5), corner = v.wp && Math.hypot(v.wp[0] - v.x, v.wp[1] - v.z) < 28 ? 9 : maxV;
      const want = Math.min(lim, corner, nav ? v.navV : 99), thr = v.vf < want ? (Math.abs(diff) > 1 ? 0.35 : 1) : -0.6;
      return [thr, G.clamp(-diff * 2.2, -1, 1), false, false];
    };
  }
  // flashing light bars + roof signs for service vehicles
  let LBa, LBb, signMesh; const svc = [];
  const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V3 = new T.Vector3(), S3 = new T.Vector3(1, 1, 1), ZERO = new T.Matrix4().makeScale(0, 0, 0);
  function buildFx() {
    const half = (x) => { const g = new T.BoxGeometry(0.55, 0.14, 0.32); g.translate(x, 1.56, -0.55); return g; };
    LBa = new T.InstancedMesh(half(-0.3), new T.MeshBasicMaterial({ toneMapped: false }), 8); LBb = new T.InstancedMesh(half(0.3), new T.MeshBasicMaterial({ toneMapped: false }), 8);
    for (const m of [LBa, LBb]) { m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.frustumCulled = false; m.userData.noCull = true; G.scene.add(m); G.noReflect.push(m); }
    const c = G.cv(128, 48), g = c.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, 128, 48); g.fillStyle = '#ffd400'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TÁXI', 64, 26);
    const sg = new T.BoxGeometry(0.7, 0.26, 0.3); sg.translate(0, 1.62, -0.55);
    signMesh = new T.Mesh(sg, new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), toneMapped: false })); signMesh.visible = false; G.scene.add(signMesh);
  }
  function drawFx(t) {
    const on = Math.floor(t * 6) % 2; let k = 0;
    for (const s of svc) {
      const v = s.v; if (!v || v.hidden || !s.bar) continue;
      E.set(v.pitch || 0, v.h, v.roll || 0, 'YXZ'); Q.setFromEuler(E); M.compose(V3.set(v.x, v.y, v.z), Q, S3.set(v.sc[0], v.sc[1], v.sc[2]));
      LBa.setMatrixAt(k, on ? M : ZERO); LBb.setMatrixAt(k, on ? ZERO : M); LBa.setColorAt(k, new T.Color(s.bar[0])); LBb.setColorAt(k, new T.Color(s.bar[1])); k++;
    }
    for (let i = k; i < 8; i++) { LBa.setMatrixAt(i, ZERO); LBb.setMatrixAt(i, ZERO); }
    LBa.instanceMatrix.needsUpdate = LBb.instanceMatrix.needsUpdate = true; if (LBa.instanceColor) LBa.instanceColor.needsUpdate = LBb.instanceColor.needsUpdate = true;
    const tx = taxi && taxi.v; signMesh.visible = !!tx;
    if (tx) { E.set(tx.pitch || 0, tx.h, tx.roll || 0, 'YXZ'); signMesh.position.set(tx.x, tx.y, tx.z); signMesh.rotation.copy(E); signMesh.scale.set(tx.sc[0], tx.sc[1], tx.sc[2]); }
  }
  function spawnService(color, near) {
    const P = G.Player, o = P.vehicle || P;
    let v = G.Veh.list.find((c) => c.kind === 'car' && c.mode === 'traffic' && !c.serra && !c.cop && Math.hypot(c.x - o.x, c.z - o.z) > 140 && Math.hypot(c.x - o.x, c.z - o.z) < 360);
    if (!v) v = G.Veh._make(0, 0, 0, 'traffic', color);
    if (!v) return null;
    if (Math.hypot(v.x - o.x, v.z - o.z) > 360) G.Veh._placeTraffic(v, false);
    v.prevColor = v.prevColor || '#c9cdd2'; if (G.Veh.setType) G.Veh.setType(v, 0); G.Veh.recolor(v, color);
    v.vx = Math.sin(v.h) * (v.vf || 8); v.vz = Math.cos(v.h) * (v.vf || 8); v.air = 0; v.pg = G.smoothGround(v.x, v.z); v.y = Math.max(v.y, G.ground(v.x, v.z));
    v.mode = 'npc'; v.service = true; return v;
  }
  function release(v, color) { if (!v) return; v.ai = null; v.service = false; v.mode = 'parked'; v.touched = true; if (color) G.Veh.recolor(v, color); }
  const playerPos = () => { const P = G.Player, o = P.vehicle || P; return [o.x, o.z]; };

  // ---------------------------------------------------------------- taxi (Bora Solmar / Táxi Solmar)
  let taxi = null; // {v, dest:[x,z], state:'coming'|'waiting'|'riding', fare, t}
  function fareFor(d) { return Math.round(40 + d * 0.9); }
  function bookTaxi(dest) {
    if (taxi) { G.toast('Você já tem um táxi a caminho', 1.5); return; }
    const v = spawnService('#f2c230'); if (!v) { G.toast('Nenhum táxi disponível', 1.5); return; }
    taxi = { v, dest, state: 'coming', t: 0 };
    v.ai = navAI(v, () => { const [x, z] = playerPos(); return [x, z]; }, 9, 17);
    svc.push({ v, bar: null, kind: 'taxi' });
    G.toast('Táxi a caminho — veja no minimapa', 2.2); show(false);
  }
  function taxiPage() {
    if (!taxi) return rydeMe();
    const d = Math.hypot(taxi.v.x - G.player.x, taxi.v.z - G.player.z);
    page(`<h3>Bora Solmar</h3><p>Status: <b>${{ coming: 'motorista a caminho', waiting: 'motorista chegou', riding: 'em viagem', skipping: 'finalizando viagem' }[taxi.state]}</b></p><p>Distância do motorista: ${Math.round(d)} m</p><p>Destino: ${G.zoneName ? G.zoneName(...taxi.dest) : ''}</p><button class="btn red" id="tCancel" ${taxi.state === 'skipping' ? 'disabled' : ''}>Cancelar corrida</button>`)
      .querySelector('#tCancel').addEventListener('click', () => { if (taxi?.state !== 'skipping') { endTaxi(false); home(); } });
  }
  function rydeMe() {
    if (taxi) return taxiPage();
    const dests = Object.values(G.DEST).filter((d) => d.taxi).map((d) => [d.name, d[0], d[1]]);
    const [px, pz] = playerPos();
    const s = page(`<h3>Bora Solmar</h3><p>Escolha o destino. O motorista vem te buscar; durante a viagem você pode <b>pular a corrida</b> pagando a mais.</p>` +
      dests.map(([n, x, z], i) => `<div class="row"><span>${n}</span><button class="btn" style="width:auto;margin:0;padding:6px 12px" data-i="${i}">$${fareFor(Math.hypot(x - px, z - pz))}</button></div>`).join('') +
      `<button class="btn alt" id="pickMap">Marcar destino no mapa</button>`);
    s.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { const d = dests[+b.dataset.i]; bookTaxi([d[1], d[2]]); }));
    s.querySelector('#pickMap').addEventListener('click', () => { show(false); G.pickOnMap ? G.pickOnMap((x, z) => bookTaxi([x, z])) : G.toast('Mapa indisponível', 1.5); });
  }
  function endTaxi(arrived) {
    if (!taxi) return;
    const v = taxi.v, P = G.Player;
    if (P.vehicle === v) { const at = G.Veh.exit(v); P.exitVehicle(at); G.sfx.play('door'); }
    release(v, '#f2c230'); const i = svc.findIndex((s) => s.v === v); if (i >= 0) svc.splice(i, 1);
    taxi = null; ride.style.display = 'none';
    if (arrived) G.toast('Chegamos! Valeu, até a próxima', 2);
  }
  function updateTaxi(dt) {
    if (!taxi) return;
    const v = taxi.v, P = G.Player; taxi.t += dt;
    if (v.mode !== 'npc') { if (P.vehicle !== v) { taxi = null; ride.style.display = 'none'; G.toast('A corrida foi cancelada', 1.5); return; } }
    const [px, pz] = playerPos(), d = Math.hypot(v.x - px, v.z - pz);
    if (taxi.state === 'coming') {
      if (d < 12 && Math.abs(v.vf) < 1.5) { taxi.state = 'waiting'; G.toast('Seu táxi chegou! Toque ENTRAR', 2.2); G.sfx.horn(true); setTimeout(() => G.sfx.horn(false), 350); }
      if (taxi.t > 120) { G.toast('O motorista desistiu', 1.5); endTaxi(false); }
    } else if (taxi.state === 'waiting') {
      if (d > 60) { G.toast('O táxi foi embora', 1.5); endTaxi(false); }
    } else if (taxi.state === 'riding') {
      const dd = Math.hypot(v.x - taxi.dest[0], v.z - taxi.dest[1]);
      // Keep the same DOM node between frames: a touch press and release must hit
      // the same button, even while the distance changes on the HUD.
      if (!$('rSkip')) {
        ride.innerHTML = '<span></span><button id="rSkip"></button>';
        $('rSkip').addEventListener('click', () => {
          const trip = taxi; if (!trip || trip.state !== 'riding' || G.Player.vehicle !== trip.v) return;
          const price = trip.fare + 30;
          if (!canPay(price)) return G.toast('Saldo insuficiente para pular a corrida', 1.5);
          trip.state = 'skipping'; $('rSkip').disabled = true; $('rSkip').textContent = 'FINALIZANDO…'; pay(price);
          const [x, z] = trip.dest;
          // Long aerial transitions take several seconds. Exit only after travel
          // actually finishes, not a wall-clock timeout; skipping cannot bill twice.
          G.travel(x, z, () => { if (taxi === trip && trip.state === 'skipping') endTaxi(true); });
        });
      }
      const sk = $('rSkip'), text = `Bora Solmar · ${Math.round(dd)} m · $${taxi.fare}`, label = `PULAR CORRIDA $${taxi.fare + 30}`;
      if (ride.firstElementChild.textContent !== text) ride.firstElementChild.textContent = text;
      if (sk.textContent !== label) sk.textContent = label;
      sk.disabled = false; ride.style.display = 'flex';
      if (dd < 16 && Math.abs(v.vf) < 1.5) { pay(taxi.fare); endTaxi(true); }
    }
  }

  // ---------------------------------------------------------------- emergency 190 / 192 / 193
  const resp = []; // responders {v, until, kind}
  function dispatch(kind) {
    const [px, pz] = playerPos();
    if (kind === 'police') {
      if (G.Health && G.wantedStars && G.wantedStars() > 0) { G.toast('190: "Ô espertinho, você mesmo é procurado!"', 2.5); G.crime && G.crime(1); return; }
      for (let n = 0; n < 2; n++) { const v = spawnService('#f2f2f2'); if (!v) break; v.ai = navAI(v, () => [px + (n ? 6 : -6), pz], 10, 22); resp.push({ v, kind, until: 70 }); svc.push({ v, bar: ['#ff2020', '#2050ff'] }); }
      G.toast('190: viaturas a caminho', 2);
    } else if (kind === 'fire') {
      const v = spawnService('#c62828'); if (!v) return; v.ai = navAI(v, () => [px + 5, pz], 10, 20); resp.push({ v, kind, until: 70 }); svc.push({ v, bar: ['#ff2020', '#ffffff'] });
      G.toast('193: bombeiros a caminho', 2);
    } else if (kind === 'samu') {
      if (G.Samu && G.Samu.call) { G.Samu.call(px, pz, { revivePeds: true }); return; }
      const v = spawnService('#ffffff'); if (!v) return; v.ai = navAI(v, () => [px + 5, pz], 9, 22); resp.push({ v, kind, until: 70, heal: true }); svc.push({ v, bar: ['#ff2020', '#ffffff'] });
      G.toast('192: SAMU a caminho', 2);
    }
    G.respSiren = true; show(false);
  }
  function updateResponders(dt) {
    let near = 1e9;
    for (let i = resp.length - 1; i >= 0; i--) {
      const r = resp[i], v = r.v; r.until -= dt;
      const [px, pz] = playerPos(), d = Math.hypot(v.x - px, v.z - pz); near = Math.min(near, d);
      if (r.heal && d < 14 && Math.abs(v.vf) < 1.5 && !r.done) { r.done = true; r.until = Math.min(r.until, 8); if (G.Health) { G.Health.heal(100); } for (const p of G.peds) if (p.mode !== 'off' && Math.hypot(p.x - v.x, p.z - v.z) < 30 && (p.fall || p.down)) { p.fall = 0; p.down = 0; } pay(200); G.toast('SAMU: "Tá novo em folha! São $200 do atendimento."', 2.6); }
      if (!r.heal && d < 16 && Math.abs(v.vf) < 1.5 && !r.done) { r.done = true; r.until = Math.min(r.until, 18); G.toast(r.kind === 'police' ? '190: "Tudo certo por aqui, cidadão?"' : '193: "Área verificada. Sem fogo!"', 2.4); }
      if (r.until <= 0 || v.mode !== 'npc') {
        const j = svc.findIndex((s) => s.v === v); if (j >= 0) svc.splice(j, 1);
        if (v.mode === 'npc') { v.ai = navAI(v, () => [v.x + Math.sin(v.h) * 400, v.z + Math.cos(v.h) * 400], 5, 16); setTimeout(() => release(v, v.prevColor), 15000); }
        resp.splice(i, 1);
      }
    }
    if (resp.length) { G.sfx.siren && G.sfx.siren(near < 200, G.clamp(1 - near / 200, 0.1, 1)); } else if (G.respSiren) { G.respSiren = false; G.sfx.siren && G.sfx.siren(false, 0); }
  }
  function emergency() {
    const s = page(`<h3>Emergência</h3><p>Ligue e a equipe vai até onde você está.</p><button class="btn blue" id="e190">190 · Polícia</button><button class="btn red" id="e192">192 · SAMU</button><button class="btn" id="e193" style="background:#ff7043;color:#fff">193 · Bombeiros</button>`);
    s.querySelector('#e190').addEventListener('click', () => callScreen('190 · Polícia Militar', () => dispatch('police')));
    s.querySelector('#e192').addEventListener('click', () => callScreen('192 · SAMU', () => dispatch('samu')));
    s.querySelector('#e193').addEventListener('click', () => callScreen('193 · Bombeiros', () => dispatch('fire')));
  }
  function callScreen(name, after) {
    page(`<div style="text-align:center;padding-top:40px"><div class="big">${name}</div><p id="cst">Chamando…</p><div style="width:90px;height:90px;border-radius:50%;margin:30px auto;background:#e53935;display:grid;place-items:center;font:30px Anton,sans-serif">✆</div></div>`);
    ring(); setTimeout(() => { const c = $('cst'); if (c) c.textContent = 'Conectado'; }, 1300); setTimeout(after, 2000);
  }
  function ring() { if (!G.AC) return; const t = G.AC.currentTime; for (let k = 0; k < 2; k++) { const o = G.AC.createOscillator(), g = G.AC.createGain(); o.frequency.value = 440 + k * 40; g.gain.setValueAtTime(0, t + k * 0.6); g.gain.linearRampToValueAtTime(0.06, t + k * 0.6 + 0.02); g.gain.setValueAtTime(0.06, t + k * 0.6 + 0.4); g.gain.linearRampToValueAtTime(0, t + k * 0.6 + 0.45); o.connect(g); g.connect(G.sfxOut || G.AC.destination); o.start(t + k * 0.6); o.stop(t + k * 0.6 + 0.5); } }
  function contacts() {
    const list = [['Táxi Solmar', () => callScreen('Táxi Solmar', rydeMe)], ['Polícia 190', () => callScreen('190 · Polícia Militar', () => dispatch('police'))], ['SAMU 192', () => callScreen('192 · SAMU', () => dispatch('samu'))], ['Bombeiros 193', () => callScreen('193 · Bombeiros', () => dispatch('fire'))], ['Traz Meu Carro', scooter], ['Mecânico Zé', () => callScreen('Mecânico Zé', () => { page('<h3>Mecânico Zé</h3><p>"Fala, chefe! Usa o Traz Meu Carro que a gente leva teu carro aí, consertadinho."</p>'); })]];
    const s = page('<h3>Contatos</h3>' + list.map(([n], i) => `<div class="row"><span>${n}</span><button class="btn" style="width:auto;margin:0;padding:6px 14px" data-i="${i}">Ligar</button></div>`).join(''));
    s.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => list[+b.dataset.i][1]()));
  }

  // ---------------------------------------------------------------- Traz Meu Carro
  function scooter() {
    const today = new Date().toDateString(); if (S.scooter.day !== today) S.scooter = { day: today, used: 0 };
    const car = G.lastCar, [px, pz] = playerPos();
    const d = car ? Math.hypot(car.x - px, car.z - pz) : 0, free = S.scooter.used < 3, cost = free ? 0 : Math.round(100 + d * 0.15);
    const wanted = G.wantedStars && G.wantedStars() > 0;
    const s = page(`<h3>Traz Meu Carro</h3><p>A gente leva o seu carro até você, consertado. ${free ? `<b>${3 - S.scooter.used} entrega(s) grátis hoje.</b>` : 'Taxa: $100 + distância.'}</p>` +
      (car ? `<p>Seu carro: a ${Math.round(d)} m.</p>` : '<p>Você ainda não tem um carro. Pegue um na rua primeiro.</p>') +
      (wanted ? '<p style="color:#ff8a80"><b>Indisponível enquanto você é procurado.</b></p>' : '') +
      `<button class="btn" id="sDel" ${!car || wanted ? 'disabled style="opacity:.4"' : ''}>Entregar aqui ${cost ? '$' + cost : '(grátis)'}</button>`);
    const b = s.querySelector('#sDel');
    if (car && !wanted) b.addEventListener('click', () => {
      if (G.Player.vehicle === car) { G.toast('Você já está nele', 1.4); return; }
      if (G.lastCar !== car || car.service) return scooter();
      if (G.wantedStars && G.wantedStars() > 0) return scooter();
      if (cost && !canPay(cost)) return G.toast('Saldo insuficiente para a entrega', 1.6);
      b.disabled = true;
      const P = G.Player, [px, pz] = playerPos(); const fx = Math.sin(G.cam.yaw), fz = Math.cos(G.cam.yaw);
      let x = px + fx * 7 + -fz * 3, z = pz + fz * 7 + fx * 3; const o = { x, z }; for (let k = 0; k < 6 && G.pushOut(o, 2.6, 0.5); k++); x = o.x; z = o.z;
      car.x = x; car.z = z; car.h = Math.atan2(fx, fz); car.vx = car.vz = car.vf = car.vy = 0; car.spin = 0; car.y = G.ground(x, z) + 0.3; car.pg = G.smoothGround(x, z); car.air = 0.01; car.mode = 'parked'; car.hidden = false; car.dmg = 0; if (G.Veh.repair && car.hpMax != null) G.Veh.repair(car);
      if (cost) pay(cost); S.scooter.used++; save(); show(false); G.toast('Traz Meu Carro: seu carro chegou!', 2);
    });
  }
  // ---------------------------------------------------------------- Banco Solmar
  function buckme() {
    const s = page(`<h3>Banco Solmar</h3><p>Dinheiro na carteira pode ser perdido se você morrer ou for preso. No banco fica seguro.</p><div class="row"><span>Carteira</span><b>${money()}</b></div><div class="row"><span>Banco</span><b>$${Math.round(S.bank).toLocaleString('pt-BR')}</b></div><button class="btn" id="bDep">Depositar tudo</button><button class="btn alt" id="bW500">Sacar $500</button><button class="btn alt" id="bWall">Sacar tudo</button>`);
    s.querySelector('#bDep').addEventListener('click', () => { S.bank += G.money; G.money = 0; G.refreshMoney(); save(); buckme(); });
    s.querySelector('#bW500').addEventListener('click', () => { const n = Math.min(500, S.bank); S.bank -= n; G.money += n; G.refreshMoney(); save(); buckme(); });
    s.querySelector('#bWall').addEventListener('click', () => { G.money += S.bank; S.bank = 0; G.refreshMoney(); save(); buckme(); });
  }
  // ---------------------------------------------------------------- Radar Auto (vehicle scanner) + alarms/trackers
  const MODELS = ['Sedã Solmar LX', 'SUV Montanha 4x4', 'Compacto Urbano', 'Sedã Executivo', 'Hatch Turbo'];
  function carInfo(v) { if (v.info) return v.info; const r = (n) => (Math.sin(v.k * 12.9898 + n * 78.233) * 43758.5453) % 1; const a = Math.abs; v.info = { model: G.Veh.info && G.Veh.info(v) ? G.Veh.info(v).name : MODELS[(v.type * 2 + v.k) % MODELS.length], value: Math.round((8000 + a(r(1)) * 22000) * ([1.4, 2.2, 1.5, 28, 14, 5, 3, 2.6, 2.4, 1.6, 1.3, 0.5][v.type] || 1)), alarm: a(r(2)) < 0.45, tracker: a(r(3)) < 0.25 }; v.alarm = v.info.alarm; v.tracker = v.info.tracker; return v.info; }
  function waink() {
    const [px, pz] = playerPos(); let best = null, bd = 25;
    for (const v of G.Veh.list) { if (v.kind !== 'car' || v.hidden || v === G.Player.vehicle) continue; const d = Math.hypot(v.x - px, v.z - pz); if (d < bd) { bd = d; best = v; } }
    if (!best) { page('<h3>Radar Auto</h3><p>Nenhum veículo no alcance (25 m). Chegue mais perto de um carro.</p><button class="btn" id="wAgain">Escanear de novo</button>').querySelector('#wAgain').addEventListener('click', waink); return; }
    const i = carInfo(best);
    page(`<h3>Radar Auto</h3><p>Veículo a ${Math.round(bd)} m</p><div class="row"><span>Modelo</span><b>${i.model}</b></div><div class="row"><span>Valor</span><b>$${i.value.toLocaleString('pt-BR')}</b></div><div class="row"><span>Alarme</span><b style="color:${i.alarm ? '#ff8a80' : '#b9f6ca'}">${i.alarm ? 'SIM' : 'NÃO'}</b></div><div class="row"><span>Rastreador</span><b style="color:${i.tracker ? '#ff8a80' : '#b9f6ca'}">${i.tracker ? 'SIM' : 'NÃO'}</b></div><p>${i.alarm || i.tracker ? 'Roubar esse aqui vai chamar atenção.' : 'Limpo. Pode levar.'}</p><button class="btn" id="wAgain">Escanear de novo</button>`).querySelector('#wAgain').addEventListener('click', waink);
  }
  G.alarmCar = (v) => {
    carInfo(v); G.toast('Alarme disparou!', 1.5); let n = 0;
    const iv = setInterval(() => { G.sfx.horn(n % 2 === 0); if (++n > 12) { clearInterval(iv); G.sfx.horn(false); } }, 300);
    G.crime && G.crime(0.5);
    if (v.tracker) setTimeout(() => { if (G.Player.vehicle === v) { G.toast('Rastreador ativo: a polícia achou o carro!', 2); G.crime && G.crime(1); } }, 20000);
  };
  // every car gets alarm/tracker flags when first looked at or entered
  const origEnter = G.Veh && G.Veh.enter;
  // ---------------------------------------------------------------- Câmera + Cliques
  function camera() {
    const s = page(`<h3>Câmera</h3><p>Aponte a câmera do jogo e tire a foto. Ela vai pro Cliques.</p><button class="btn" id="shot">Tirar foto</button>` + (S.photos.length ? `<img class="photo" src="${S.photos[S.photos.length - 1].src}" alt="Última foto">` : ''));
    s.querySelector('#shot').addEventListener('click', () => {
      ph.style.visibility = 'hidden';
      requestAnimationFrame(() => {
        try {
          if (G.render) G.render(); else G.renderer.render(G.scene, G.camera);
          const src0 = G.renderer.domElement, c = G.cv(480, Math.round(480 * src0.height / src0.width)); c.getContext('2d').drawImage(src0, 0, 0, c.width, c.height);
          S.photos.push({ src: c.toDataURL('image/jpeg', 0.72), likes: 0, t: Date.now(), place: G.zoneName ? G.zoneName(G.player.x, G.player.z) : '' }); if (S.photos.length > 12) S.photos.shift(); save();
          G.sfx.play('step', 3); G.toast('Foto salva no Cliques', 1.4);
        } catch (e) { G.toast('Não deu pra tirar a foto', 1.4); }
        ph.style.visibility = ''; camera();
      });
    });
  }
  function snapmatic() {
    for (const p of S.photos) p.likes += Math.floor(Math.random() * 40 + (Date.now() - p.t) / 60000);
    page('<h3>Cliques</h3>' + (S.photos.length ? S.photos.slice().reverse().map((p) => `<img class="photo" src="${p.src}" alt="Foto"><p>❤ ${p.likes.toLocaleString('pt-BR')} curtidas · ${p.place || 'Solmar City'}</p>`).join('') : '<p>Nenhuma foto ainda. Use a Câmera.</p>'));
    save();
  }
  // ---------------------------------------------------------------- Fitness
  let lastPos = null;
  function trackFitness(dt) {
    const P = G.Player, v = P.vehicle, o = v || P;
    if (lastPos) { const d = Math.hypot(o.x - lastPos[0], o.z - lastPos[1]); if (d < 30) { if (v) S.fit.drive += d; else if (P.swim) S.fit.swim += d; else if (Math.hypot(P.vx || 0, P.vz || 0) > 4) S.fit.run += d; else S.fit.walk += d; } }
    lastPos = [o.x, o.z];
  }
  function fitness() {
    const f = S.fit, km = (m) => (m / 1000).toFixed(2) + ' km', steps = Math.round((f.walk + f.run) / 0.75), kcal = Math.round(f.walk * 0.05 + f.run * 0.09 + f.swim * 0.25);
    page(`<h3>Fitness</h3><div class="big">${steps.toLocaleString('pt-BR')}</div><p>passos</p><div class="row"><span>Caminhada</span><b>${km(f.walk)}</b></div><div class="row"><span>Corrida</span><b>${km(f.run)}</b></div><div class="row"><span>Natação</span><b>${km(f.swim)}</b></div><div class="row"><span>Dirigindo</span><b>${km(f.drive)}</b></div><div class="row"><span>Calorias</span><b>${kcal} kcal</b></div>`);
  }
  function clima() {
    const p = G.PRESETS[G.timeIdx];
    const s = page(`<h3>Clima</h3><div class="big">${{ Dia: '31°', 'Pôr do sol': '27°', Noite: '23°', Amanhecer: '22°' }[p.n] || '28°'}</div><p>${G.hourStr ? G.hourStr() : ''} · ${p.n} · ${G.weatherName || ''}</p><p>Solmar City · Umidade 78% · Vento 14 km/h · Mar: ondas de 1,5 m</p><button class="btn alt" id="cT">Mudar horário</button><button class="btn alt" id="cW">Mudar clima</button>`);
    s.querySelector('#cT').addEventListener('click', () => { document.getElementById('bTime').click(); clima(); });
    s.querySelector('#cW').addEventListener('click', () => { const b = document.getElementById('bWeather'); if (b) b.click(); clima(); });
  }
  function ajustes() {
    const s = page(`<h3>Ajustes</h3><div class="row"><span>Gráficos</span><b>${G.QUAL[G.qi].n}</b></div><button class="btn alt" id="aS">⚙ Todas as configurações</button><button class="btn alt" id="aQ">Trocar gráficos</button><button class="btn alt" id="aC">Trocar câmera</button><p>Solmar City · versão do celular SolFone 6</p>`);
    s.querySelector('#aS').addEventListener('click', () => G.Settings.open());
    s.querySelector('#aQ').addEventListener('click', () => { document.getElementById('bQual').click(); ajustes(); });
    s.querySelector('#aC').addEventListener('click', () => document.getElementById('bCam').click());
  }

  // ---------------------------------------------------------------- hooks
  const prevAct = G.onAct;
  G.onAct = () => {
    const P = G.Player;
    if (taxi && taxi.state === 'waiting' && !P.vehicle && Math.hypot(taxi.v.x - P.x, taxi.v.z - P.z) < 6) {
      // board as a passenger: the taxi keeps its own driver
      taxi.state = 'riding'; P.enterVehicle(taxi.v); G.sfx.play('door');
      const [dx, dz] = taxi.dest; taxi.fare = fareFor(Math.hypot(dx - taxi.v.x, dz - taxi.v.z));
      taxi.v.ai = navAI(taxi.v, () => taxi.dest, 6, 20);
      G.toast('Partiu! Bora pro destino', 1.6); return true;
    }
    if (taxi && taxi.state === 'riding' && P.vehicle === taxi.v) { const d0 = Math.hypot(taxi.v.x - taxi.dest[0], taxi.v.z - taxi.dest[1]); pay(Math.max(15, Math.round(taxi.fare * 0.4))); taxi.v.vx *= 0.2; taxi.v.vz *= 0.2; endTaxi(false); G.toast('Você desceu no meio do caminho', 1.5); return true; }
    if (P.vehicle && P.vehicle.service) return true; // can't drive service vehicles away
    return prevAct ? prevAct() : false;
  };
  // passenger: nothing to steer — give the camera a gentle cinematic follow
  G.register({
    name: 'phone', label: 'Ligando o celular…',
    init() { buildFx(); if (!G.wantedStars) G.wantedStars = () => G.wantedLevel ? G.wantedLevel() : (+G.wanted || 0); },
    update(dt, t) {
      if (btn.style.display !== 'block' && document.getElementById('hud').classList.contains('on')) btn.style.display = 'block';
      updateTaxi(dt); updateResponders(dt); drawFx(t); trackFitness(dt);
      this._s = (this._s || 0) + dt; if (this._s > 5) { this._s = 0; save(); if (open) tickClock(); }
      // minimap blip for the taxi: briefly flash its position in the HUD toast area every few seconds while coming
    },
  });
  G.zoneNameFallback = true;
})();

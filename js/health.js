// ============================================================================
// SOLMAR CITY — health.js (owner: lead)
// Player health + body armour (colete). Shared API for combat, police, phone:
//   G.Health.hp (0..100), G.Health.armor (0..100)
//   G.Health.damage(amount, source)   armour absorbs 70% while it lasts
//   G.Health.heal(n) / G.Health.giveArmor(n)
// Regenerates to 50 after 6 s without damage (like GTA). At 0 → "VOCÊ MORREU",
// respawn at Hospital Solmar, hospital bill (10% of cash), wanted level cleared.
// ============================================================================
(function () {
  const G = window.G;
  const H = (G.Health = { hp: 100, armor: 0, dead: false, lastHit: -99 });
  // HUD bars under the money
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;z-index:11;pointer-events:none;left:max(16px,env(safe-area-inset-left));top:calc(max(12px,env(safe-area-inset-top)) + 64px);width:150px;display:none';
  box.innerHTML = '<div style="height:7px;background:rgba(0,0,0,.45);border-radius:4px;overflow:hidden;margin-bottom:3px"><i id="hpBar" style="display:block;height:100%;width:100%;background:linear-gradient(90deg,#3ddc6a,#7dff9a)"></i></div><div style="height:5px;background:rgba(0,0,0,.45);border-radius:4px;overflow:hidden"><i id="arBar" style="display:block;height:100%;width:0;background:linear-gradient(90deg,#3d8bff,#8cc4ff)"></i></div>';
  document.body.appendChild(box);
  const st = document.createElement('style');
  st.textContent = '@media (max-height:560px){#hpBox{top:calc(max(6px,env(safe-area-inset-top)) + 48px)!important;width:110px!important}#hpBox>div{height:4px!important;margin:0 0 2px!important}}';
  document.head.appendChild(st); box.id = 'hpBox';
  const over = document.createElement('div');
  over.style.cssText = 'position:fixed;inset:0;z-index:30;display:none;place-items:center;background:radial-gradient(circle,rgba(60,0,0,.35),rgba(0,0,0,.85));pointer-events:none;font:clamp(44px,10vw,96px) Anton,sans-serif;color:#d9262b;text-shadow:0 4px 0 #000;letter-spacing:2px';
  over.textContent = 'VOCÊ MORREU'; document.body.appendChild(over);
  const flash = document.createElement('div');
  flash.style.cssText = 'position:fixed;inset:0;z-index:8;pointer-events:none;box-shadow:inset 0 0 120px 40px rgba(200,0,0,.6);opacity:0;transition:opacity .25s';
  document.body.appendChild(flash);
  const bars = () => { document.getElementById('hpBar').style.width = H.hp + '%'; document.getElementById('hpBar').style.background = H.hp < 30 ? '#ff4d4d' : 'linear-gradient(90deg,#3ddc6a,#7dff9a)'; document.getElementById('arBar').style.width = H.armor + '%'; };
  // red arcs around the crosshair pointing at whoever hit the player (ox, oz = world position of the attacker)
  const arcs = []; for (let i = 0; i < 4; i++) { const e = document.createElement('div'); e.className = 'hpDir'; e.innerHTML = '<svg width="120" height="30" viewBox="0 0 120 30"><path d="M6 26Q60-10 114 26Q60 6 6 26Z" fill="#ff3226" stroke="rgba(0,0,0,.45)"/></svg>'; document.body.appendChild(e); arcs.push({ e, t: 0, x: 0, z: 0 }); }
  st.textContent += '.hpDir{position:fixed;left:50%;top:50%;width:0;height:0;z-index:11;pointer-events:none;opacity:0}.hpDir svg{position:absolute;left:-60px;top:min(-27vh,-96px);filter:drop-shadow(0 0 4px rgba(255,40,20,.7))}';
  H.hitFrom = (x, z) => { const a = arcs.find((q) => q.t > 0 && Math.hypot(q.x - x, q.z - z) < 3) || arcs.reduce((p, q) => (q.t < p.t ? q : p)); a.t = 1.4; a.x = x; a.z = z; };
  function drawArcs(dt) { const P = G.Player; for (const a of arcs) if (a.t > 0) { a.t -= dt; a.e.style.opacity = H.dead ? 0 : Math.max(0, Math.min(0.95, a.t * 1.4)); a.e.style.transform = `rotate(${(-G.angD(G.cam.yaw, Math.atan2(a.x - P.x, a.z - P.z)) * 57.2958).toFixed(1)}deg)`; } }
  H.damage = (n, src) => {
    if (H.dead || n <= 0) return;
    if (H.armor > 0) { const a = Math.min(H.armor, n * 0.7); H.armor -= a; n -= a; }
    H.hp = Math.max(0, H.hp - n); H.lastHit = G.clock || 0; bars();
    flash.style.opacity = Math.min(1, 0.35 + n / 40); setTimeout(() => (flash.style.opacity = 0), 180);
    if (H.hp <= 0) die(src);
  };
  H.heal = (n = 100) => { H.hp = Math.min(100, H.hp + n); bars(); };
  H.giveArmor = (n = 100) => { H.armor = Math.min(100, H.armor + n); bars(); };
  G.HOSPITAL = { x: -100 + 9, z: 300 + 30 }; // sidewalk by Hospital Solmar (downtown south)
  function die(src) {
    if (G.Health.onDeath) { H.dead = true; return G.Health.onDeath(src); }
    H.dead = true; over.style.display = 'grid'; G.sfx.play('crash', 0.6);
    const P = G.Player;
    setTimeout(() => {
      if (P.vehicle) { const at = G.Veh.exit(P.vehicle); P.exitVehicle(at); }
      const fee = Math.round(G.money * 0.1); G.money -= fee; G.refreshMoney && G.refreshMoney();
      if (G.clearWanted) G.clearWanted();
      if (G.travel) G.travel(G.HOSPITAL.x, G.HOSPITAL.z, null, true);
      H.hp = 100; H.dead = false; bars();
      setTimeout(() => { over.style.display = 'none'; G.toast(fee ? `Hospital Solmar: conta de $${fee}` : 'Hospital Solmar', 2.5); }, 500);
    }, 3200);
  }
  G.register({
    name: 'health',
    init() {
      // car impacts on the player (on foot) hurt; crashes inside a car hurt a little
      const P = G.Player;
      if (P && P.hit) { const h = P.hit.bind(P); P.hit = (vx, vz) => { if (G.Metro && G.Metro.ride) return; H.damage(Math.min(70, 8 + Math.hypot(vx || 0, vz || 0) * 2.2), 'car'); H.hitFrom(P.x - (vx || 0), P.z - (vz || 0)); h(vx, vz); }; }
      box.style.display = 'block'; bars();
    },
    update(dt, t) {
      drawArcs(dt);
      if (box.style.display === 'none' && document.getElementById('hud').classList.contains('on')) box.style.display = 'block';
      if (!H.dead && H.hp < 50 && t - H.lastHit > 6) { H.hp = Math.min(50, H.hp + dt * 4); if (Math.floor(t * 4) !== Math.floor((t - dt) * 4)) bars(); }
      const v = G.Player && G.Player.vehicle;
      if (v && v.kind === 'car') { const s = Math.hypot(v.vx, v.vz); if (this._ps !== undefined && this._ps - s > 14) H.damage((this._ps - s - 12) * 1.5, 'crash'); this._ps = s; } else this._ps = undefined;
    },
  });
})();

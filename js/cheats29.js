// ============================================================================
// SOLMAR CITY — cheats29.js
// The "C" next to Configurações on the big map: opens the keyboard, the player types a code.
// Codes give money, health, a clean record or one of a few vehicles, dropped on free ground close by.
// One vehicle per code: typing it again brings the same one back, repaired. API: G.Cheats = { usa(texto), abre(), LISTA }
// ============================================================================
(function () {
  'use strict';
  const G = window.G, PI = Math.PI, C = (G.Cheats = { feitos: {} }), $ = (i) => document.getElementById(i), P_ = () => G.Player;
  const limpa = (t) => String(t || '').normalize('NFD').replace(/[^A-Za-z0-9]/g, '').toUpperCase();

  // ---------------------------------------------------------------- free ground near the player: open sky, dry, flat, nothing in the way
  function lugar(raio, d0) { const P = P_(), o = { x: 0, z: 0 }; for (let d = d0; d < d0 + 46; d += 3) for (let k = 0; k < 14; k++) { const a = G.cam.yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * PI / 7, x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d, y = G.ground(x, z);
      if (Math.abs(y - P.y) > 6 || G.waterY(x, z) > y - 0.05) continue; let ok = true; for (let q = 0; q < 8 && ok; q++) { const u = x + Math.sin(q * PI / 4) * raio, w = z + Math.cos(q * PI / 4) * raio; if (Math.abs(G.ground(u, w) - y) > 0.7 || G.waterY(u, w) > y) ok = false; }
      if (!ok) continue; o.x = x; o.z = z; if (G.pushOut(o, raio, y + 0.6) || G.rayCols(x, y + 1, z, x + 0.01, y + 14, z + 0.01) < 1) continue;
      if (G.rayCols(P.x, P.y + 1.4, P.z, x, y + 1.4, z) < 1) continue; let v = 0; for (const c of G.Veh.list) if (!c.hidden && Math.hypot(c.x - x, c.z - z) < raio + (c.hl || 2.3)) { v = 1; break; } if (v) continue; return [x, z, y, Math.atan2(P.x - x, P.z - z) + PI / 2]; } return null; }
  function carro(tipo, cor) { return () => { const L = lugar(3, 6); if (!L) return 0; const k = 'c' + tipo; let v = C.feitos[k]; if (!v) { v = G.Veh._make(L[0], L[1], L[3], 'parked', cor); if (!v) { const P = P_(); v = G.Veh.list.filter((q) => q.kind === 'car' && q.mode === 'parked' && !q.keep && !q.frota && !q.meu && !q.cop && !q.service && !q.spot && !q.codigo).sort((a, b) => Math.hypot(b.x - P.x, b.z - P.z) - Math.hypot(a.x - P.x, a.z - P.z))[0]; if (!v) return 0; } v.codigo = 1; v.keep = true; v.home = null; C.feitos[k] = v; } G.Veh.setType(v, tipo, cor); if (G.Veh.repair) G.Veh.repair(v); return poe(v, L); }; }
  function poe(v, L) { v.x = L[0]; v.z = L[1]; v.h = v.lastH = L[3]; v.vx = v.vz = v.vy = v.vf = 0; v.spin = 0; v.mode = 'parked'; v.hidden = false; v.burnt = false; v.onFire = 0; v.touched = true; v.gas = 1; G.Veh.settle(v); if (v.g) v.g.visible = true; return 1; }
  function voador(tipo, liv) { return () => { const L = lugar(6.5, 12); if (!L) return 0; let v = C.feitos[tipo]; if (!v) { v = G.Voo.cria(tipo, liv, L[0], L[1], L[3], undefined); v.codigo = 1; C.feitos[tipo] = v; } v.casa = [L[0], L[2], L[1], L[3]]; v.hidden = false; G.Voo.repor(v); return 1; }; }
  function tanque() { const L = lugar(4.4, 9); if (!L) return 0; let v = C.feitos.tanque; if (!v) { v = G.Frota.fazer('tanque'); v.frota = 1; v.codigo = 1; C.feitos.tanque = v; } if (G.Veh.repair) G.Veh.repair(v); return poe(v, L); }

  // ---------------------------------------------------------------- code → [what it says, what it does, is it a vehicle]
  const LISTA = (C.LISTA = {
    GRANA: ['+$1.000.000', () => { G.money += 1000000; G.refreshMoney(); G.sfx.play('coin'); return 1; }],
    VIDA: ['Vida e colete no máximo', () => { G.Health.heal(100); G.Health.giveArmor(100); return 1; }],
    LIMPO: ['A polícia esqueceu de você', () => { if (G.clearWanted) G.clearWanted(); return 1; }],
    SUPER: ['Superesportivo na área', carro(3, '#d10f1f'), 1],
    MUSCLE: ['Muscle na área', carro(5, '#ff5a00'), 1],
    JIPE: ['Jipe na área', carro(6, '#3f6b3a'), 1],
    TANQUE: ['Tanque de guerra na área', tanque, 1],
    HELI: ['Helicóptero na área', voador('civil', { mat: 'PT-SOL' }), 1],
    GUERRA: ['Helicóptero de ataque na área', voador('ataque', {}), 1],
  });
  // → [ok, message]
  C.usa = (t) => { const P = P_(), q = LISTA[limpa(t)]; if (!q) return [0, 'Código errado']; if (G.Health && G.Health.dead) return [0, 'Agora não dá'];
    if (q[2]) { if (P.vehicle) return [0, 'Saia do veículo primeiro']; if (P.swim) return [0, 'Vá para terra firme']; if (G.sub || G.rayCols(P.x, P.y + 1.8, P.z, P.x + 0.01, P.y + 14, P.z + 0.01) < 1) return [0, 'Vá para um lugar aberto']; }
    let r = 0; try { r = q[1](); } catch (e) { console.error('[cheats]', e); } return r ? [1, q[0]] : [0, 'Sem espaço aqui: vá para um lugar mais aberto']; };

  // ---------------------------------------------------------------- the button and the box
  const css = document.createElement('style'); css.textContent = `#bmC{position:absolute;top:max(8px,env(safe-area-inset-top));z-index:2;width:46px;height:46px;border-radius:50%;background:rgba(14,18,26,.86);color:#ffd27a;border:1.5px solid #ffd27a;font:24px/1 Anton,sans-serif}
#chM{position:fixed;inset:0;z-index:60;background:rgba(6,8,12,.72);display:none;justify-content:center;align-items:flex-start;padding-top:max(14px,5vh)}#chM.on{display:flex}#chM form{background:#12161e;border:1px solid rgba(255,255,255,.18);border-radius:16px;padding:16px 18px;width:min(460px,86vw);font-family:'Barlow Condensed',sans-serif;color:#fff}
#chM h3{font:24px Anton,sans-serif;color:#ffd27a;margin:0 0 10px}#chM .l{display:flex;gap:10px}#chM input{flex:1;min-width:0;font:700 24px 'Barlow Condensed',sans-serif;letter-spacing:.12em;text-transform:uppercase;padding:8px 14px;border-radius:10px;border:2px solid rgba(255,255,255,.3);background:#0b0e14;color:#fff;outline:none;user-select:text;-webkit-user-select:text}#chM input:focus{border-color:#ffd27a}
#chM button{font:20px Anton,sans-serif;border-radius:10px;padding:0 18px;min-height:48px;background:#ffd27a;color:#1b1206}#chM button.x{background:none;color:#fff;border:1.5px solid rgba(255,255,255,.4)}#chM p{margin:10px 0 0;font-size:18px;min-height:22px}#chM p.ok{color:#7dff9a}#chM p.no{color:#ff8a7a}`; document.head.appendChild(css);
  const cx = document.createElement('div'); cx.id = 'chM'; cx.innerHTML = '<form autocomplete="off"><h3>CHEATS</h3><div class="l"><input type="text" maxlength="16" placeholder="código" autocapitalize="characters" autocorrect="off" autocomplete="off" spellcheck="false" enterkeyhint="go"><button type="submit">OK</button><button type="button" class="x">FECHAR</button></div><p></p></form>'; document.body.appendChild(cx);
  const inp = cx.querySelector('input'), msg = cx.querySelector('p'); let volta = false;
  C.abre = () => { cx.classList.add('on'); msg.textContent = ''; inp.value = ''; volta = !G.paused; G.paused = true; inp.focus(); };
  C.fecha = () => { if (!cx.classList.contains('on')) return; inp.blur(); cx.classList.remove('on'); if (volta) G.paused = false; };
  cx.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); const [ok, t] = C.usa(inp.value); msg.className = ok ? 'ok' : 'no'; msg.textContent = t; if (ok) { C.fecha(); G.toast(t, 2.6); } else inp.select(); });
  cx.querySelector('.x').addEventListener('click', C.fecha); for (const n of ['keydown', 'keyup', 'keypress']) cx.addEventListener(n, (e) => { e.stopPropagation(); if (n === 'keydown' && e.key === 'Escape') C.fecha(); }); // typing never moves the character
  cx.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (e.target === cx) C.fecha(); });
  const b = document.createElement('button'); b.id = 'bmC'; b.textContent = 'C'; b.setAttribute('aria-label', 'Cheats'); $('bigmap').appendChild(b); b.addEventListener('click', () => { $('bmClose').click(); if (!$('bigmap').classList.contains('on')) C.abre(); });
  const mede = () => { const c = $('bmCfg').getBoundingClientRect(); if (!c.width) return; const r = innerWidth - c.left + 10; b.style.right = r + 'px'; $('bmTop').style.setProperty('right', r + 56 + 'px', 'important'); };
  new MutationObserver(() => { if ($('bigmap').classList.contains('on')) mede(); }).observe($('bigmap'), { attributes: true, attributeFilter: ['class'] }); addEventListener('resize', mede);
})();

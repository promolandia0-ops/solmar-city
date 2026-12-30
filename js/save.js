// ============================================================================
// SOLMAR CITY — save.js (owner: lead)
// Autosave (every 10 s, and when the app goes to the background): position,
// heading, health, armour. Money/pickups (game.js), weapons (combat.js), bank
// and photos (phone.js) and the clock (visuals.js) already persist themselves.
// Start screen: CONTINUAR when there is a save, NOVO JOGO (tap twice) wipes it.
// ============================================================================
(function () {
  const G = window.G, KEY = 'solmar_pos', QS = new URLSearchParams(location.search);
  if (QS.get('shot')) return;
  let data = null, t = 0, wiped = false;
  try { data = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
  if (data && !(isFinite(data.x) && isFinite(data.z))) data = null;
  if (data && data.m !== 3) data = null; // positions saved on the old map could land in the sea or inside a building
  if (data) G.spawnAt = { x: data.x, z: data.z };

  // copy of everything that is saved, kept by the Android app itself (see the first script of index.html)
  let ultima = '';
  G.espelha = () => { try { const k = {}; for (const q of Object.keys(localStorage)) if (q.startsWith('solmar') && q !== 'solmar_quando') { const v = localStorage.getItem(q); if (v.length < 6e5) k[q] = v; } const s = JSON.stringify(k); if (s === ultima) return true; const t = Date.now(), A = window.SolmarApp; localStorage.setItem('solmar_quando', t); if (A && A.guarda) A.guarda('{"t":' + t + ',"k":' + s + '}'); ultima = s; return true; } catch (e) { console.error('[save]', e); return false; } };
  function saveNow() { // true = saved. The position waits for a place where one can stand; the rest is always saved
    if (wiped || !document.body.classList.contains('playing')) return false; posicao(); return G.espelha();
  }
  function posicao() {
    const P = G.Player, H = G.Health; if (!P || !H || H.dead || G.travelling) return;
    const o = P.vehicle || P;
    // only remember places where the player can stand when the game loads again
    if (P.swim || (P.vehicle && (P.vehicle.fake || P.vehicle.kind === 'jet')) || !isFinite(o.x) || !isFinite(o.z) || (G.isDeepWater && G.isDeepWater(o.x, o.z))) return;
    try { localStorage.setItem(KEY, JSON.stringify({ m: 3, x: +o.x.toFixed(1), z: +o.z.toFixed(1), h: +(o.h || 0).toFixed(2), hp: Math.round(H.hp), armor: Math.round(H.armor) })); if (G.Intro) G.Intro.remember(o.x, o.z, o.h); } catch (e) {}
  }
  G.saveGame = saveNow;

  // ---- start screen: hero selector (big render, name, one line about him), CONTINUAR / NOVO JOGO
  const $ = (i) => document.getElementById(i), play = $('play');
  if (play && G.Bodies && $('heroSel')) {
    const H = G.Bodies.HEROES, sel = $('heroSel'), bg = $('mbg'), inf = $('hinf'); let cur = '';
    const show = (k) => {
      if (k === cur) return; cur = k; const D = G.Intro && G.Intro.HERO[k]; if (!D) return;
      for (const e of bg.children) e.classList.toggle('on', e.dataset.h === k); inf.classList.remove('swap'); void inf.offsetWidth; inf.classList.add('swap');
      $('menu').style.setProperty('--hc', D.col); const [n, w, t] = inf.children; n.textContent = G.Intro.nameOf(k); w.textContent = D.place; t.textContent = D.bio;
      for (const b of sel.children) b.classList.toggle('on', b.dataset.h === k);
    };
    const fill = () => {
      for (const [k, name] of H) { const b = document.createElement('button'), i = new Image(); b.dataset.h = k; b.setAttribute('aria-label', name); b.style.setProperty('--hc', G.Intro.HERO[k].col); i.alt = ''; i.src = 'img/h_' + k + '.webp'; b.append(i); b.addEventListener('click', () => { if (play.disabled || k === cur) return; show(k); G.Intro.pick(k); }); sel.append(b); }
      show(G.Bodies.hero);
    };
    const w = setInterval(() => { if (G.Intro) { clearInterval(w); fill(); } }, 30); // intro.js loads right after this file
  }
  if (data && play) {
    play.textContent = 'CONTINUAR';
    const b = document.createElement('button'); b.id = 'novo'; b.textContent = 'NOVO JOGO'; let armed = false;
    b.addEventListener('click', () => {
      if (!armed) { armed = true; b.classList.add('arm'); b.textContent = 'APAGAR TUDO E RECOMEÇAR?'; setTimeout(() => { armed = false; b.classList.remove('arm'); b.textContent = 'NOVO JOGO'; }, 4000); return; }
      wiped = true; try { for (const k of Object.keys(localStorage)) if (k.startsWith('solmar') && k !== 'solmar_boot' && k !== 'solmar_cfg' && k !== 'solmar_mudo') localStorage.removeItem(k); } catch (e) {} G.espelha();
      setTimeout(() => location.reload(), 60);
    });
    play.insertAdjacentElement('afterend', b);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); }); addEventListener('pagehide', saveNow);

  G.register({
    name: 'save', label: 'Lendo o seu progresso…',
    init() { if (data && G.Health) { G.Health.hp = Math.max(30, Math.min(100, data.hp || 100)); G.Health.armor = Math.max(0, Math.min(100, data.armor || 0)); } if (data && G.Player && isFinite(data.h)) G.Player.h = data.h; },
    update(dt) { t += dt; if (t > 10) { t = 0; saveNow(); } },
  });
})();

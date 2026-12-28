// ============================================================================
// SOLMAR CITY — intro.js (owner: Agente Abertura)
//  * hero data (bio, home spot, last position in localStorage 'solmar_heroes3')
//  * menu behind the loading slideshow: G.Intro.pick(key) (called from save.js)
//  * opening cinematic when JOGAR is tapped: the hero is already walking, the
//    camera swings down behind him, bars slide away, HUD fades in
//  * "Trocar personagem" (⚙ → Jogo): satellite-style switch to another hero who
//    is busy with something at his own place
// Every scene is one object S run by update()/camera(); finish() is the only exit
// and always gives control back (tap = skip, wall-clock limit, try/catch).
// The loading screen itself (slides, 0–100, music) is inline in index.html (LOAD, MUS).
// ============================================================================
(function () {
  const G = window.G, T = G.T, QS = new URLSearchParams(location.search), $ = (i) => document.getElementById(i);
  const { sin, cos, PI, hypot, min, max, atan2 } = Math, clamp = G.clamp, ease = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
  const HERO = {
    caio: { place: 'Praia Central', bio: 'Cria da orla: conhece cada quiosque e cada atalho da praia.', col: '#ff7a3d', home: [416, 40, 0], acts: ['run', 'bench'] },
    davi: { place: 'Centro', bio: 'Fecha negócio no Centro sem nunca perder uma ligação.', col: '#3fa9ff', home: [-150, 58, 0], acts: ['phone', 'bench'] },
    black: { place: 'Rua das Palmeiras', bio: 'Nascido e criado na Rua das Palmeiras. Ali, respeito vale mais que dinheiro.', col: '#b06bff', home: [-1012, -413, 0], acts: ['smoke', 'phone'] },
    kenji: { place: 'Parque', bio: 'De dia passeia com o cachorro. De noite, ninguém pega ele no volante.', col: '#37d39a', home: [-1010, 385, 0], acts: ['dog', 'bench'] },
    neto: { place: 'Zona Sul', bio: 'Mecânico da Zona Sul: se tem motor, ele conserta. Ou acelera.', col: '#ffc53d', home: [200, 850, 0], acts: ['wash', 'smoke'] },
    moreno: { place: 'Praia Central', bio: 'Voltou para Solmar com uma mochila e um plano. Ninguém sabe qual.', col: '#ff5f7a', home: [432, 40, 0], acts: ['phone', 'bench'] },
    branco: { place: 'Alto Leste', bio: 'Chegou ontem na cidade e já deve favor para meio mundo.', col: '#6fe0e8', home: [-150, 66, 0], acts: ['phone', 'smoke'] },
  };
  if (G.Sites && G.Sites.home) for (const k in HERO) if (G.Sites.home[k]) HERO[k].home = G.Sites.home[k];
  const KEY = 'solmar_heroes3'; let last = {}; try { last = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
  const nameOf = (k) => (G.Bodies.HEROES.find((h) => h[0] === k) || [k, k])[1];
  const spotOf = (k) => { const l = last[k], h = HERO[k].home; return l && isFinite(l.x) && isFinite(l.z) ? { x: l.x, z: l.z, h: l.h || 0, own: hypot(l.x - h[0], l.z - h[1]) < 60 } : { x: h[0], z: h[1], h: h[2], own: true }; };
  const I = (G.Intro = { HERO, nameOf, spotOf, force: false, pending: null, busy: () => !!S, _S: () => [S ? S.q : -1, S ? S.qt : 0] });
  // called by save.js whenever the position is worth keeping
  I.remember = (x, z, h) => { last[G.Bodies.hero] = { x: +x.toFixed(1), z: +z.toFixed(1), h: +(h || 0).toFixed(2) }; try { localStorage.setItem(KEY, JSON.stringify(last)); } catch (e) {} };

  // ---------------------------------------------------------------- styles + overlay
  const st = document.createElement('style'); st.textContent = `
body.cine>*:not(#c):not(#cine):not(#start):not(#fade):not(#rot):not(#cfg):not(#heroPick){opacity:0!important;pointer-events:none!important}
body.cineOut>*:not(#c):not(#cine):not(#start):not(#fade):not(#cfg){transition:opacity .6s}
#cine{position:fixed;inset:0;z-index:70;display:none;overflow:hidden;touch-action:none;color:#fff}#cine.on{display:block}
#cine>i{position:absolute;left:0;right:0;height:11.5vh;background:#000;transition:transform .55s cubic-bezier(.3,0,.2,1)}#cine>.t{top:0}#cine>.lb{bottom:0}
#cine.out{pointer-events:none}#cine.out>.t{transform:translateY(-101%)}#cine.out>.lb{transform:translateY(101%)}
#cine .nm{position:absolute;left:max(34px,env(safe-area-inset-left));bottom:calc(11.5vh + 16px);transition:opacity .4s,transform .5s;text-shadow:0 2px 12px rgba(0,0,0,.65)}
#cine .nm b{display:block;font:400 clamp(30px,10.5vh,58px)/1 Anton,Impact,sans-serif;letter-spacing:.5px;text-transform:uppercase}#cine .nm span{display:block;margin-top:5px;font:700 clamp(15px,4.4vh,21px)/1.1 'Barlow Condensed',system-ui,sans-serif;letter-spacing:.4px}
#cine .nm em{display:block;width:54px;height:5px;margin-bottom:9px;background:var(--hc,#ff7a3d);transform:skewX(-20deg)}
#cine .nm.off,#cine.out .nm{opacity:0;transform:translateX(-18px)}
#cine .sk{position:absolute;right:max(24px,env(safe-area-inset-right));bottom:0;height:11.5vh;display:flex;align-items:center;font:500 15px 'Barlow Condensed',system-ui,sans-serif;color:rgba(255,255,255,.7)}#cine.out .sk{opacity:0}
#cine .fl{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none}
#cine .vf{position:absolute;inset:16vh 26vw;opacity:0;transition:opacity .2s;background:linear-gradient(#fff,#fff) 0 0/22px 2px,linear-gradient(#fff,#fff) 0 0/2px 22px,linear-gradient(#fff,#fff) 100% 0/22px 2px,linear-gradient(#fff,#fff) 100% 0/2px 22px,linear-gradient(#fff,#fff) 0 100%/22px 2px,linear-gradient(#fff,#fff) 0 100%/2px 22px,linear-gradient(#fff,#fff) 100% 100%/22px 2px,linear-gradient(#fff,#fff) 100% 100%/2px 22px;background-repeat:no-repeat}#cine.sat .vf{opacity:.75}
#heroPick{position:fixed;inset:0;z-index:85;display:none;background:rgba(10,8,18,.86);color:#fff;padding:max(14px,env(safe-area-inset-top)) max(20px,env(safe-area-inset-right)) max(14px,env(safe-area-inset-bottom)) max(20px,env(safe-area-inset-left));flex-direction:column;gap:10px}#heroPick.on{display:flex}
#heroPick header{display:flex;align-items:center;justify-content:space-between}#heroPick h2{font:400 28px Anton,sans-serif;margin:0}#heroPick header button{background:#fff;color:#111;border-radius:999px;font:400 18px Anton,sans-serif;min-height:46px;padding:6px 20px}
#heroPick .row{flex:1;min-height:0;display:flex;gap:10px}#heroPick .row button{flex:1;min-width:0;position:relative;overflow:hidden;border-radius:6px;text-align:left;background:linear-gradient(180deg,rgba(255,255,255,.07),var(--hc));border:2px solid transparent}
#heroPick .row button img{position:absolute;left:50%;top:5%;height:118%;transform:translateX(-50%)}#heroPick .row button.on{border-color:#fff}
#heroPick .row button div{position:absolute;inset:auto 0 0 0;padding:34px 12px 10px;background:linear-gradient(transparent,rgba(8,6,14,.88))}#heroPick .row b{display:block;font:400 25px/1.05 Anton,sans-serif}#heroPick .row span{font:500 15px/1.2 'Barlow Condensed',sans-serif}`;
  document.head.appendChild(st);
  const el = document.createElement('div'); el.id = 'cine'; el.innerHTML = '<div class="vf"></div><i class="t"></i><i class="lb"></i><div class="nm off"><em></em><b></b><span></span></div><div class="sk">Toque para pular</div><div class="fl"></div>'; document.body.appendChild(el);
  const nm = el.querySelector('.nm'), fl = el.querySelector('.fl');
  const title = (b, s, k) => { nm.querySelector('b').textContent = b; nm.querySelector('span').textContent = s; el.style.setProperty('--hc', HERO[k || G.Bodies.hero].col); nm.classList.remove('off'); };
  const flash = (a = 0.35) => { try { fl.animate([{ opacity: a }, { opacity: 0 }], { duration: 260, easing: 'ease-out' }); } catch (e) {} };
  let noise = null;
  function whoosh(f = 900, dur = 0.38, vol = 0.32) { // short filtered-noise swish + thump
    const AC = G.AC, out = G.sfxOut; if (!AC || !out || AC.state !== 'running') return;
    if (!noise) { noise = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const t = AC.currentTime, s = AC.createBufferSource(), b = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = noise; b.type = 'bandpass'; b.Q.value = 1.1; b.frequency.setValueAtTime(f * 0.4, t); b.frequency.exponentialRampToValueAtTime(f * 2, t + dur * 0.5); b.frequency.exponentialRampToValueAtTime(f * 0.5, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(b); b.connect(g); g.connect(out); s.start(t); s.stop(t + dur + 0.05);
    const o = AC.createOscillator(), h = AC.createGain(); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.22); h.gain.setValueAtTime(vol * 0.8, t); h.gain.exponentialRampToValueAtTime(0.0001, t + 0.26); o.connect(h); h.connect(out); o.start(t); o.stop(t + 0.3);
  }

  // ---------------------------------------------------------------- where can he walk?
  const onRoad = (x, z) => {
    if (x > G.X0 - 9 && x < G.XMAX + 9 && Math.abs(z) < G.ZMAX + 9) { const m = (a) => { a = ((a % G.S) + G.S) % G.S; return min(a, G.S - a); }; return min(m(x - G.X0), m(z - G.Z0)) < 8; }
    const r = G.roadAt && G.roadAt(x, z); return !!r && r.d < r.o.w / 2 + 0.3;
  };
  function clearLen(x, z, h, len, road) { // metres free of walls, cars, steps, water (and asphalt) in direction h
    let y = G.ground(x, z);
    for (let d = 0.5; d <= len; d += 0.5) {
      const px = x + sin(h) * d, pz = z + cos(h) * d, g = G.ground(px, pz);
      if (Math.abs(g - y) > 0.32 || G.pushOut({ x: px, z: pz }, 0.5, g + 0.3) || (G.Veh && G.Veh.pushOut({ x: px, z: pz }, 0.6)) || G.isDeepWater(px, pz, 0.35) || (road && onRoad(px, pz))) return d - 0.5; y = g;
    }
    return len;
  }
  function walkDir(x, z, h0, len) { // best heading, close to h0 if possible
    const road = !onRoad(x, z); let best = h0, bs = -1, bl = 0;
    for (let i = 0; i < 16; i++) { const o = (i >> 1) * (i & 1 ? -1 : 1) * PI / 8 + (i === 1 ? PI : 0), h = h0 + o, l = clearLen(x, z, h, len, road), s = l + 1.2 * cos(o) + (G.rayCols(x, G.ground(x, z) + 1.5, z, x - sin(h) * 6, G.ground(x, z) + 2.2, z - cos(h) * 6) < 1 ? -1.5 : 0); if (s > bs) { bs = s; best = h; bl = l; } }
    return [best, bl];
  }

  // ---------------------------------------------------------------- scene state
  let S = null;
  const inp0 = (inp) => { inp.mx = inp.my = inp.thr = inp.steer = inp.act = 0; inp.run = inp.jump = inp.dive = inp.hb = inp.nitro = inp.horn = false; };
  G.inputHook = (inp) => { if (!S) return; inp0(inp); inp.camDX = inp.camDY = 0; const w = S.walk; if (w && w.v > 0) { const a = w.h - G.cam.yaw, m = w.v <= 1.5 ? 0.75 * w.v / 1.5 : 0.75 + 0.25 * min(1, (w.v - 1.5) / 1.6); inp.my = cos(a) * m; inp.mx = -sin(a) * m; } };
  const cp = new T.Vector3(), ct = new T.Vector3();
  // camera on a sphere around the player: a = angle from "right behind heading h"
  function orbit(h, a, dist, pitch, ty = 1.55, fov = 62) {
    const P = G.Player, c = G.camera, yaw = h + a, k = cos(pitch); ct.set(P.x, P.y + ty, P.z); let px = P.x - sin(yaw) * k * dist, py = ct.y + sin(pitch) * dist, pz = P.z - cos(yaw) * k * dist;
    const t = G.rayCols(ct.x, ct.y, ct.z, px, py, pz); if (t < 1) { const q = max(0.2, t - 0.5 / dist); px = ct.x + (px - ct.x) * q; py = ct.y + (py - ct.y) * q; pz = ct.z + (pz - ct.z) * q; }
    py = max(py, G.ground(px, pz) + 0.45, G.WL + 0.45); c.position.set(px, py, pz); c.lookAt(ct); if (Math.abs(c.fov - fov) > 0.05) { c.fov = fov; c.updateProjectionMatrix(); }
  }
  const free = (h, a, dist, pitch) => { const P = G.Player, k = cos(pitch), y = P.y + 1.5; return min(1, G.rayCols(P.x, y, P.z, P.x - sin(h + a) * k * dist, y + sin(pitch) * dist, P.z - cos(h + a) * k * dist)); };
  const side = (h, as, dist, pitch) => { let b = 1, bs = -1; for (const s of [1, -1]) { let q = 0; for (const a of as) q += free(h, a * s, dist, pitch); if (q > bs + 0.05) { bs = q; b = s; } } return [b, bs / as.length]; };
  const DIST = () => [4.6, 8, 2.8][G.camMode || 0];

  function begin(o, limit) {
    S = o; S.t = 0; S.q = 0; S.qt = 0; S.wall = performance.now(); S.limit = QS.get('cinetest') ? 1e9 : limit; S.cam = (dt) => { if (S !== o) return false; try { o.view(dt); } catch (e) { console.error('[cine]', e); finish(); return false; } return true; };
    G.camOverride = S.cam; document.body.classList.remove('cineOut'); document.body.classList.add('cine'); el.classList.remove('out', 'sat'); el.classList.add('on'); nm.classList.add('off');
  }
  function finish() {
    const o = S; if (!o) return; S = null;
    try { if (o.done) o.done(); } catch (e) { console.error('[cine end]', e); }
    const P = G.Player, c = G.cam; G.travelling = false; if (G.camOverride === o.cam) G.camOverride = null;
    if (!P.vehicle && P.c) { P.c.root.visible = true; P.c.root.rotation.x = 0; }
    if (o.h !== undefined) { c.yaw = o.h; c.pitch = 0.18; } c.fov = 62; c.pos.copy(G.camera.position); c.init = hypot(c.pos.x - P.x, c.pos.y - P.y, c.pos.z - P.z) < 14 ? 1 : 0;
    el.classList.add('out'); el.classList.remove('sat'); document.body.classList.add('cineOut'); document.body.classList.remove('cine');
    setTimeout(() => { if (!S) el.classList.remove('on'); }, 620); setTimeout(() => { if (!S) document.body.classList.remove('cineOut'); }, 750);
    if (window.MUS) MUS.fade(2.6);
  }
  I.finish = finish;
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (S && performance.now() - S.wall > 350) { if (S.skip) S.skip(); else finish(); } });
  addEventListener('keydown', (e) => { if (S && !e.repeat && (e.code === 'Space' || e.code === 'Enter')) { if (S.skip) S.skip(); else finish(); } });

  // ---------------------------------------------------------------- opening
  I.open = () => {
    const P = G.Player; if (S || !P || !P.c) return false; const veh = P.vehicle || P.swim || P.fall;
    try {
      const [h, len] = veh ? [P.h, 0] : walkDir(P.x, P.z, P.h, 7), can = len >= 3, sp = len >= 5.5 ? 1.5 : 1.1, x0 = P.x, z0 = P.z, D = 3.7;
      if (can) { P.h = h; P.vx = sin(h) * sp; P.vz = cos(h) * sp; const c = P.c; for (const n in c.A) { c.w[n] = n === 'walk' ? 1 : 0; c.A[n].setEffectiveWeight(c.w[n]); } }
      const [sd, q] = side(h, [2.4, 1.7, 0.9], 6, 0.4), a0 = q > 0.72 ? 2.45 * sd : q > 0.5 ? 1.2 * sd : 0;
      begin({ h, walk: { h, v: can ? sp : 0 },
        view() {
          if (hypot(P.x - x0, P.z - z0) > 12) return finish(); // somebody else moved him (test harness, mission…)
          const k = clamp(S.t / D, 0, 1), e = 1 - Math.pow(1 - ease(k), 1.5), d1 = DIST();
          orbit(h, a0 * (1 - e), 7.4 + (d1 - 7.4) * e + (a0 ? 0 : 5 * (1 - e)), 0.62 + (0.18 - 0.62) * e, 1.55 - 0.15 * (1 - e), 52 + 10 * e);
        },
        step() { if (S.t > 0.25 && !S.n) { S.n = 1; title(G.zoneName ? G.zoneName(P.x, P.z) : 'Solmar City', nameOf(G.Bodies.hero) + (G.hourStr ? '  ·  ' + G.hourStr() : '')); } if (S.t > 3.05) S.walk.v = 0; if (S.t > D) finish(); },
      }, 9000);
      return true;
    } catch (e) { console.error('[opening]', e); finish(); return false; }
  };

  // ---------------------------------------------------------------- posing helpers (world-space, on top of the clips)
  const a1 = new T.Vector3(), a2 = new T.Vector3(), a3 = new T.Vector3(), a4 = new T.Vector3(), a5 = new T.Vector3(), q1 = new T.Quaternion(), q2 = new T.Quaternion(), ID = new T.Quaternion();
  const bones = (c) => c._inB || (c._inB = G.People.boneMap(c.model));
  const dirW = (h, l, y, f, o = new T.Vector3()) => o.set(cos(h) * l + sin(h) * f, y, -sin(h) * l + cos(h) * f); // left, up, forward of the body
  function aim(b, ch, dir, w = 1) { if (!b || !ch || w < 0.01) return; b.getWorldPosition(a1); ch.getWorldPosition(a2); a2.sub(a1).normalize(); a3.copy(dir).normalize(); q1.setFromUnitVectors(a2, a3); if (w < 1) q1.slerp(ID, 1 - w); b.parent.getWorldQuaternion(q2); b.quaternion.premultiply(q2.clone().invert().multiply(q1).multiply(q2)); b.updateMatrixWorld(true); }
  function reach(c, sd, tgt, pole, w = 1) { // two-bone IK: wrist to tgt, elbow towards pole
    const B = bones(c), A = B[sd + 'Arm'], F = B[sd + 'ForeArm'], H = B[sd + 'Hand']; if (!A || !F || !H) return; A.getWorldPosition(a1); F.getWorldPosition(a2); H.getWorldPosition(a3); const la = a1.distanceTo(a2), lf = a2.distanceTo(a3), o = a1.clone(), D = tgt.clone().sub(o); const d = clamp(D.length(), Math.abs(la - lf) + 0.02, (la + lf) * 0.995); D.normalize();
    const ca = clamp((la * la + d * d - lf * lf) / (2 * la * d), -1, 1), p = pole.clone().addScaledVector(D, -pole.dot(D)).normalize(), E = o.clone().addScaledVector(D, la * ca).addScaledVector(p, la * Math.sqrt(1 - ca * ca)), W = o.addScaledVector(D, d); aim(A, F, a4.copy(E).sub(A.getWorldPosition(a5)), w); F.getWorldPosition(a5); aim(F, H, a4.copy(W).sub(a5), w);
  }
  function turn(b, ax, ang) { if (!b) return; q1.setFromAxisAngle(ax, ang); b.parent.getWorldQuaternion(q2); b.quaternion.premultiply(q2.clone().invert().multiply(q1).multiply(q2)); b.updateMatrixWorld(true); }
  const UPV = new T.Vector3(0, 1, 0), at = (b, o = new T.Vector3()) => (b ? b.getWorldPosition(o) : o);
  const PO = (I.pose = { reach, aim, // p(c, h, w, t): reusable by tools/art.js
    phone(c, h, w, t) { const B = bones(c), H = at(B.Head); reach(c, 'Right', H.clone().add(dirW(h, -0.125, 0.035, 0.055)), dirW(h, -0.75, -0.8, 0.15), w); reach(c, 'Left', at(B.Spine1).add(dirW(h, -0.1 + 0.05 * sin(t * 1.3), 0.02 + 0.05 * sin(t * 2.1), 0.27)), dirW(h, 0.8, -0.7, -0.1), w * 0.9); turn(B.Head, dirW(h, 0, 0, 1), 0.1 * w); turn(B.Neck, UPV, 0.18 * sin(t * 0.8) * w); },
    smoke(c, h, w, t) { const B = bones(c), u = ease(clamp(1.6 * sin(t * 1.5 + 0.5), 0, 1)), H = at(B.Head); const low = at(B.LeftUpLeg).add(dirW(h, 0.13, 0.06, 0.16)), hi = H.clone().add(dirW(h, 0.07, 0.0, 0.17)); reach(c, 'Left', low.lerp(hi, u), dirW(h, 0.8, -0.7, 0), w); reach(c, 'Right', at(B.Spine).add(dirW(h, 0.02, 0.05, 0.2)), dirW(h, -0.9, -0.4, -0.1), w * 0.9); return u; },
    arms(c, h, w) { const B = bones(c), C = at(B.Spine2 || B.Spine1); reach(c, 'Right', C.clone().add(dirW(h, 0.13, -0.09, 0.2)), dirW(h, -0.9, -0.9, 0.25), w); reach(c, 'Left', C.clone().add(dirW(h, -0.13, -0.05, 0.26)), dirW(h, 0.9, -0.9, 0.25), w); },
    sit(c, h, w, t, y) { const B = bones(c); for (const s of [1, -1]) { const L = s > 0 ? 'Left' : 'Right'; aim(B[L + 'UpLeg'], B[L + 'Leg'], dirW(h, 0.2 * s, -0.08, 1), w); const kn = at(B[L + 'Leg']), ft = at(B[L + 'Foot']), v = clamp((kn.y - y - 0.09) / kn.distanceTo(ft), -0.4, 1); aim(B[L + 'Leg'], B[L + 'Foot'], dirW(h, 0.04 * s, -v, Math.sqrt(1 - v * v) + 0.03), w); aim(B[L + 'Foot'], B[L + 'ToeBase'], dirW(h, 0.12 * s, -0.32, 1), w); reach(c, L, at(B[L + 'Leg']).add(dirW(h, -0.05 * s, 0.09, -0.1)), dirW(h, 0.9 * s, -0.2, -0.5), w * 0.95); } aim(B.Spine, B.Spine1, dirW(h, 0, 1, 0.12), w * 0.7); turn(B.Neck, UPV, 0.35 * sin(t * 0.6) * w); },
    wash(c, h, w, t, p) { const B = bones(c); aim(B.Spine, B.Spine1, dirW(h, 0, 1, 0.42), w); aim(B.Spine1, B.Spine2, dirW(h, 0, 1, 0.5), w); reach(c, 'Right', p, dirW(h, -0.9, -0.6, -0.1), w); reach(c, 'Left', at(B.Spine2).add(dirW(h, 0.16, -0.3, 0.42)), dirW(h, 0.9, -0.5, -0.2), w); turn(B.Neck, dirW(h, 1, 0, 0), 0.25 * w); },
  });

  // ---------------------------------------------------------------- props
  const PR = {}; const std = (c, r = 0.6, m = 0) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  function prop(n) {
    if (PR[n]) return PR[n]; let o; const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const q = new T.Mesh(new T.BoxGeometry(w, h, d), m); q.position.set(x, y, z); q.castShadow = true; return q; };
    if (n === 'phone') o = box(0.074, 0.15, 0.011, std('#0b0c10', 0.25, 0.3)); else if (n === 'cloth') o = box(0.17, 0.03, 0.12, std('#ffd23d', 0.95));
    else if (n === 'cig') { o = new T.Group(); const a = new T.Mesh(new T.CylinderGeometry(0.0045, 0.0045, 0.075, 6), std('#f4efe4', 0.9)), b = new T.Mesh(new T.SphereGeometry(0.006, 6, 5), new T.MeshBasicMaterial({ color: '#ff6a2a' })); a.rotation.x = PI / 2; b.position.z = 0.04; o.add(a, b); }
    else if (n === 'bucket') { o = new T.Group(); const a = new T.Mesh(new T.CylinderGeometry(0.17, 0.13, 0.27, 14, 1, true), std('#1f6fd0', 0.55)); a.material.side = T.DoubleSide; const w = new T.Mesh(new T.CircleGeometry(0.155, 14), std('#e8f4fa', 0.4)); w.rotation.x = -PI / 2; w.position.y = 0.09; a.position.y = 0.135; w.position.y = 0.23; a.castShadow = true; o.add(a, w); }
    else if (n === 'bench') { o = new T.Group(); const w = std('#8a5a34', 0.75), m = std('#2b2e33', 0.5, 0.5); for (let i = 0; i < 4; i++) o.add(box(1.7, 0.035, 0.1, w, 0, 0.45, -0.2 + i * 0.125)); for (let i = 0; i < 3; i++) o.add(box(1.7, 0.1, 0.03, w, 0, 0.6 + i * 0.13, -0.29 - i * 0.025)); for (const s of [-0.72, 0.72]) o.add(box(0.05, 0.44, 0.42, m, s, 0.22, -0.02), box(0.05, 0.5, 0.04, m, s, 0.66, -0.33)); }
    else if (n === 'puff') { const c = G.cv(64, 64), g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(235,235,240,.55)'); r.addColorStop(1, 'rgba(235,235,240,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); const tx = new T.CanvasTexture(c); o = new T.Group(); for (let i = 0; i < 7; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, opacity: 0 })); s.userData.t = 9; o.add(s); } }
    o.visible = false; G.scene.add(o); (G.noReflect = G.noReflect || []).push(o); return (PR[n] = o);
  }
  I.prop = prop;
  const inHand = (o, c, sd, h, l, y, f) => { const B = bones(c), m = B[sd + 'HandMiddle1'] || B[sd + 'Hand']; o.position.copy(at(m)).add(dirW(h, l, y, f)); o.visible = true; };
  const stay = (id, o) => { const i = linger.findIndex((l) => l.id === id); if (i >= 0) linger.splice(i, 1); if (o) linger.push(Object.assign(o, { id })); };
  const linger = []; // things that stay in the street after the scene until the player walks away: {x,z,off(),upd(dt)}

  // ---------------------------------------------------------------- what the hero is doing when the camera arrives
  // act = { h, view: [angle, dist, pitch, ty], upd(dt, t, w), end() }; w = pose weight, fades to 0 before control returns
  const ACT = {
    walk(s, v = 1.5) { const P = G.Player, [h, l] = walkDir(P.x, P.z, s.h, v * 4.2); if (l < v * 2.6) return null; P.h = h; return { h, v, view: [2.55, 3.6, 0.1, 1.35] }; },
    run(s) { return ACT.walk(s, 3); },
    dog(s) {
      const P = G.Player, a = ACT.walk(s, 1.3); if (!a) return null; stay('dog'); const d = I.dog || (I.dog = G.Bodies.makeDog(1)); d.own = { x: P.x, z: P.z, h: a.h, c: P.c }; d.x = P.x - cos(a.h) * 0.62; d.z = P.z + sin(a.h) * 0.62; d.h = a.h;
      a.view = [2.35, 4, 0.14, 0.95]; a.upd = (dt) => { const o = d.own; if (!o) return; o.x = P.x; o.z = P.z; o.h = P.h; o.c = P.c; G.Bodies.dogUpdate(d, dt, true); };
      a.end = () => { const o = { x: d.x, z: d.z, h: P.h, c: P.c }; d.own = o; stay('dog', { x: o.x, z: o.z, r: 45, upd: (dt) => { G.Bodies.dogUpdate(d, dt, true); d.leash.visible = false; }, off: () => G.Bodies.dogOff(d) }); }; return a;
    },
    phone(s) { const P = G.Player, o = prop('phone'); return { h: P.h, view: [2.6, 2.5, 0.04, 1.42], upd(dt, t, w) { PO.phone(P.c, P.h, w, t); if (w > 0.5) { inHand(o, P.c, 'Right', P.h, 0.02, 0.0, 0.0); o.position.copy(at(bones(P.c).Head)).add(dirW(P.h, -0.095, 0.06, 0.035)); o.rotation.set(-0.35, P.h + PI / 2, 0, 'YXZ'); } else o.visible = false; }, end() { o.visible = false; } }; },
    smoke(s) {
      const P = G.Player, o = prop('cig'), pf = prop('puff'); let was = 0; pf.visible = true;
      return { h: P.h, view: [2.65, 2.5, 0.04, 1.42], upd(dt, t, w) { const u = PO.smoke(P.c, P.h, w, t); inHand(o, P.c, 'Left', P.h, 0.0, 0.03, 0.03); o.rotation.set(0, P.h - 0.5, 0); o.visible = w > 0.5; if (was > 0.6 && u < 0.6) for (let i = 0; i < 4; i++) emit(pf, i); was = u; puffs(pf, dt); }, end() { o.visible = pf.visible = false; } };
      function emit(g, i) { const q = g.children.reduce((m, k) => (k.userData.t > m.userData.t ? k : m)), H = at(bones(P.c).Head); q.userData.t = -i * 0.12; q.position.copy(H).add(dirW(P.h, 0, 0.02, 0.17)); }
      function puffs(g, dt) { for (const q of g.children) { const d = q.userData; if (d.t > 2) { q.material.opacity = 0; continue; } d.t += dt; if (d.t < 0) continue; const k = d.t / 2; q.position.y += dt * 0.16; q.position.x += sin(P.h) * dt * 0.28 * (1 - k); q.position.z += cos(P.h) * dt * 0.28 * (1 - k); q.scale.setScalar(0.07 + k * 0.5); q.material.opacity = 0.5 * (1 - k); } }
    },
    arms(s) { const P = G.Player; return { h: P.h, view: [2.6, 2.6, 0.03, 1.42], upd(dt, t, w) { PO.arms(P.c, P.h, w); } }; },
    bench(s) {
      const P = G.Player, h = P.h, o = prop('bench'), y = G.ground(P.x, P.z), x = P.x, z = P.z; for (const [l, f] of [[-0.9, 0], [0.9, 0], [0, -0.5], [0, 0.9]]) { const d = dirW(h, l, 0, f); if (G.pushOut({ x: x + d.x, z: z + d.z }, 0.3, y + 0.4) || Math.abs(G.ground(x + d.x, z + d.z) - y) > 0.12) return null; }
      const b = dirW(h, 0, 0, -0.42); o.position.set(x + b.x, y, z + b.z); o.rotation.y = h; o.visible = true; const B = bones(P.c), hip = at(B.Hips).y - P.c.root.position.y, dy = y + 0.47 + 0.09 - hip;
      stay('bench', { x, z, r: 60, off: () => (o.visible = false) });
      return { h, view: [2.45, 3, 0.07, 1.0], upd(dt, t, w) { const k = ease(w); P.c.root.position.set(x + b.x * 0.55 * k, y + (dy - y) * k, z + b.z * 0.55 * k); P.c.root.updateMatrixWorld(true); PO.sit(P.c, h, k, t, y); } };
    },
    wash(s) {
      const P = G.Player, x = P.x, z = P.z, y = G.ground(x, z); let ok = null;
      for (let i = 0; i < 12 && ok === null; i++) { const h = P.h + i * PI / 6, cx = x + sin(h) * 1.42, cz = z + cos(h) * 1.42; let bad = false; for (const l of [-1.7, 0, 1.7]) { const px = cx + cos(h) * l, pz = cz - sin(h) * l; if (G.pushOut({ x: px, z: pz }, 1.15, y + 0.5) || G.Veh.pushOut({ x: px, z: pz }, 1.2) || Math.abs(G.ground(px, pz) - y) > 0.2 || onRoad(px, pz)) bad = true; } if (!bad) ok = h; }
      if (ok === null) return null; const h = ok, v = G.Veh.list.filter((q) => q.kind === 'car' && q.k !== undefined && !q.g && !q.cop && (q.mode === 'parked' || q.mode === 'traffic') && q !== P.vehicle).sort((a, b) => (b.mode === 'parked') - (a.mode === 'parked') || hypot(b.x - x, b.z - z) - hypot(a.x - x, a.z - z))[0]; if (!v) return null;
      Object.assign(v, { x: x + sin(h) * 1.42, z: z + cos(h) * 1.42, h: h + PI / 2, vx: 0, vz: 0, vf: 0, vy: 0, spin: 0, air: 0, steer: 0, pitch: 0, roll: 0, mode: 'parked', hidden: false, touched: true, wroad: false, serra: false, seg: null, drv: null }); v.y = G.ground(v.x, v.z); v.pg = G.smoothGround(v.x, v.z); P.h = h;
      const cl = prop('cloth'), bk = prop('bucket'), q = dirW(h, 0.75, 0, 0.05); bk.position.set(x + q.x, y, z + q.z); bk.visible = true; stay('bucket', { x, z, r: 60, off: () => (bk.visible = false) });
      return { h, view: [1.95, 3.7, 0.16, 1.1], upd(dt, t, w) { const p = dirW(h, -0.12 + 0.2 * sin(t * 4.2), 0, 0.56 + 0.03 * cos(t * 4.2)); p.x += x; p.z += z; p.y = y + 0.98 + 0.1 * cos(t * 4.2); PO.wash(P.c, h, w, t, p); inHand(cl, P.c, 'Right', h, 0, -0.015, 0.03); cl.rotation.set(1.1, h, 0, 'YXZ'); cl.visible = w > 0.5; }, end() { cl.visible = false; } };
    },
  };
  let turnN = 0;
  function startAct(k, sp) {
    const list = sp.own ? HERO[k].acts : [['walk', 'phone'], ['smoke', 'walk'], ['arms', 'walk']][turnN % 3]; const a = QS.get('act') || list[sp.own ? (turnN >> 2) % list.length : 0]; turnN++;
    for (const n of [a, ...list, 'phone', 'arms']) { let r = null; try { r = ACT[n](sp); } catch (e) { console.error('[act ' + n + ']', e); } if (r) { r.n = n; return r; } }
    return { h: G.Player.h, n: 'idle', view: [2.6, 2.7, 0.04, 1.42] };
  }

  // ---------------------------------------------------------------- hero switch: up in 3 steps, across the city, down in 3 steps, action, control
  const canSwitch = () => { const P = G.Player, H = G.Health; if (!P || !P.c || S || G.travelling || G.camOverride || (H && H.dead)) return 'Agora não dá pra trocar'; if (G.wanted > 0) return 'Despiste a polícia antes de trocar'; if (P.vehicle) return 'Saia do veículo antes de trocar'; if (P.swim) return 'Saia da água antes de trocar'; if (P.fall || !P.ground || P.handsUp) return 'Agora não dá pra trocar'; return ''; };
  I.switchTo = (key) => {
    const no = canSwitch(); if (no) { G.toast(no, 2); return false; } if (!HERO[key] || key === G.Bodies.hero) return false;
    try {
      const P = G.Player, cam = G.camera, x0 = P.x, z0 = P.z, y0 = G.ground(x0, z0); I.remember(P.x, P.z, P.h); if (G.saveGame) G.saveGame();
      const sp = spotOf(key), [x1, z1] = G.freeSpot ? G.freeSpot(sp.x, sp.z, null) : [sp.x, sp.z], y1 = G.ground(x1, z1), D = hypot(x1 - x0, z1 - z0), H = [30, 135, 430], old = G.Bodies.hero;
      let loaded = false, moved = false, act = null, w = 1, skipping = false; G.Bodies.load(key, true).p.then(() => (loaded = true), () => (loaded = true));
      const put = () => { // teleport + new body, while nobody can see him
        if (moved) return; moved = true; const h = sp.own && !last[key] ? (G.openYaw ? G.openYaw(x1, z1) : sp.h) : sp.h; P.x = x1; P.z = z1; P.y = y1 + 0.02; P.vx = P.vz = P.vy = 0; P.fall = null; P.h = h; P._px = undefined; G.cam.yaw = h; me.h = h;
        G.setHero(key).catch((e) => console.error('[setHero]', e));
        if (G.Combat && G.Combat.select) try { G.Combat.select('punho'); } catch (e) {}
      };
      const top = (x, y, z, fov = 50) => { cam.position.set(x, y, z + 0.8); cam.lookAt(x, y - 50, z); if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); } };
      const level = (x, y, z, a, b) => ({ d: 0.72, on() { flash(0.3); whoosh(b > a ? 1100 : 800); }, f(k) { const m = 1 - Math.pow(1 - min(1, k / 0.45), 3); top(x, y + (a + (b - a) * m) * (1 + 0.035 * k * Math.sign(b - a)), z); } });
      const T2 = clamp(D / 1500, 0.9, 2.4), Q = [
        { d: 0.45, f(k) { orbit(G.cam.yaw, 0, DIST() + ease(k) * 1.5, 0.18 + 0.25 * ease(k)); } },
        { ...level(x0, y0, z0, 12, H[0]), on() { el.classList.add('sat'); flash(0.4); whoosh(1100); } }, level(x0, y0, z0, H[0], H[1]), level(x0, y0, z0, H[1], H[2]),
        { d: T2, on() { nm.classList.add('off'); whoosh(500, T2, 0.2); }, f(k) { const e = ease(k); top(x0 + (x1 - x0) * e, y0 + (y1 - y0) * e + H[2] * (1 + 0.12 * sin(PI * k)), z0 + (z1 - z0) * e); if (k > 0.5) put(); if (moved && G.World && G.World.prefetch) S.pre = G.World.prefetch(x1, z1); } },
        { d: 0.05, on() { put(); title(HERO[key].place && sp.own ? HERO[key].place : G.zoneName(x1, z1), nameOf(key) + (G.hourStr ? '  ·  ' + G.hourStr() : ''), key); }, wait: () => (loaded && G.Bodies.hero === key && (S.pre = !G.World || !G.World.prefetch || G.World.prefetch(x1, z1))) || performance.now() - S.qw > 9000, f() { top(x1, y1 + H[2], z1); } },
        level(x1, y1, z1, H[2], H[1]), level(x1, y1, z1, H[1], H[0]),
        { d: 2.6, on() { el.classList.remove('sat'); flash(0.45); whoosh(700); act = startAct(key, sp); S.h = act.h; const [sd, q] = side(act.h, [act.view[0]], act.view[1], act.view[2]); act.a = act.view[0] * sd * (q > 0.6 ? 1 : 0.55); S.walk = act.v ? { h: act.h, v: act.v } : null; if (act.v) { P.vx = sin(act.h) * act.v; P.vz = cos(act.h) * act.v; } if (G.cam) G.cam.yaw = act.h; }, f(k) { const V = act.view; orbit(act.h, act.a * (1 - 0.1 * k), V[1] * (1.08 - 0.12 * k), V[2], V[3], 46); } },
        { d: 1.15, on() { if (S.walk) S.walk.v = 0; }, f(k) { const V = act.view, e = ease(k); w = 1 - ease(k * 1.5); orbit(act.h, act.a * 0.9 * (1 - e), V[1] * 0.96 + (DIST() - V[1] * 0.96) * e, V[2] + (0.18 - V[2]) * e, V[3] + (1.55 - V[3]) * e, 46 + 16 * e); } },
      ];
      const me = { h: P.h, walk: null, key,
        view() { const q = Q[S.q]; if (q && q.f && S.on) q.f(min(1, S.qt / q.d)); },
        step(dt) {
          const q = Q[S.q]; if (!q) return finish(); if (!S.on) { S.on = 1; S.qw = performance.now(); if (q.on) q.on(); } S.qt += dt; if (act && act.upd && !P.fall) act.upd(dt, S.t, w);
          if ((S.qt >= q.d || (skipping && S.q < 8)) && (!q.wait || q.wait())) { S.q++; S.qt = 0; S.on = 0; if (skipping && S.q === 8) finish(); }
        },
        skip() { if (S.q >= 8) finish(); else { skipping = true; nm.classList.add('off'); } },
        done() { put(); if (act && act.end) act.end(); if (act) P.h = act.h; if (G.toast) G.toast(nameOf(G.Bodies.hero), 1.6); const g = G.saveGame; if (g) setTimeout(g, 400); },
      };
      begin(me, 26000);
      title(nameOf(old), G.zoneName ? G.zoneName(x0, z0) : '', old); G.travelling = true; return true;
    } catch (e) { console.error('[switch]', e); finish(); return false; }
  };

  // ---------------------------------------------------------------- picker (⚙ → Jogo → Trocar personagem)
  const pk = document.createElement('div'); pk.id = 'heroPick'; document.body.appendChild(pk);
  const closePick = () => { pk.classList.remove('on'); G.paused = false; if (G.AC) G.AC.resume(); };
  I.openPicker = () => {
    if (!document.body.classList.contains('playing')) return; const no = canSwitch(); if (no) { G.toast(no, 2); return; }
    pk.innerHTML = '<header><h2>TROCAR PERSONAGEM</h2><button>✕ FECHAR</button></header><div class="row"></div>'; pk.querySelector('header button').onclick = closePick; const row = pk.querySelector('.row');
    for (const [k, n] of G.Bodies.HEROES) { const b = document.createElement('button'), cur = k === G.Bodies.hero; b.dataset.h = k; b.style.setProperty('--hc', HERO[k].col); if (cur) b.className = 'on'; b.innerHTML = `<img src="img/h_${k}.webp" alt=""><div><b></b><span></span></div>`; b.querySelector('b').textContent = n; const s = spotOf(k); b.querySelector('span').textContent = cur ? 'Jogando agora' : s.own ? HERO[k].place : G.zoneName(s.x, s.z); b.onclick = () => { closePick(); if (!cur) I.switchTo(k); }; row.appendChild(b); }
    pk.classList.add('on'); G.paused = true;
  };
  if (G.Settings && G.Settings.TABS && G.Settings.TABS.Jogo) G.Settings.TABS.Jogo.unshift(['act', 'Trocar personagem', () => nameOf(G.Bodies.hero), () => { if (!document.body.classList.contains('playing')) return; G.Settings.close(); I.openPicker(); }]);

  // ---------------------------------------------------------------- start menu
  let warm = 16, pre = false; // after boot the world is drawn for a few frames (shaders, textures), then rests until JOGAR
  G.menuHold = () => { if (document.body.classList.contains('playing')) return false; if (pre && G.World && G.World.prefetch && G.Player && !G.World.prefetch(G.Player.x, G.Player.z)) return false; pre = false; return --warm < 0; };
  let want = null;
  I.pick = (key) => { // hero chosen on the menu: body + place where he was last
    want = key; const run = async () => { while (want !== null) { const k = want; try { if (k !== G.Bodies.hero) { await G.setHero(k); const s = spotOf(k), P = G.Player, [x, z] = G.freeSpot ? G.freeSpot(s.x, s.z, null) : [s.x, s.z]; P.x = x; P.z = z; P.y = G.ground(x, z) + 0.02; P.vx = P.vz = P.vy = 0; P._px = undefined; P.h = s.h; G.cam.yaw = s.h; G.cam.init = 0; pre = true; warm = 12; } } catch (e) { console.error('[pick]', e); } if (want === k) want = null; } I.pending = null; };
    return I.pending || (I.pending = run());
  };
  const play = $('play'); // JOGAR tapped while the new hero is still loading: wait for him, then start
  if (play) play.addEventListener('click', (e) => { if (!I.pending) return; e.stopImmediatePropagation(); const t = play.textContent; play.textContent = 'CARREGANDO…'; const trusted = e.isTrusted; Promise.race([I.pending, new Promise((r) => setTimeout(r, 6000))]).then(() => { I.pending = null; play.textContent = t; I.force = trusted; play.click(); }); }, true);

  G.register({
    name: 'intro',
    init() { const H = G.Health; if (H && H.damage) { const d = H.damage; H.damage = function () { if (S) return; return d.apply(this, arguments); }; } },
    update(dt) {
      const P = G.Player; for (let i = linger.length - 1; i >= 0; i--) { const l = linger[i]; try { if (l.upd && !S) l.upd(dt); if (!S && P && hypot(P.x - l.x, P.z - l.z) > l.r) { l.off(); linger.splice(i, 1); } } catch (e) { linger.splice(i, 1); } }
      if (!S) return; S.t += dt;
      if (performance.now() - S.wall > S.limit || G.camOverride !== S.cam) return finish();
      try { S.step(dt); } catch (e) { console.error('[cine step]', e); finish(); }
    },
  });
})();

// ============================================================================
// SOLMAR CITY — historia.js
// Story mode. Chapter 1, "A primeira oportunidade": the filmed scene (video/cap1.mp4), then
//   1. get into Ravi's car with Theo   2. mission "O Malote" (malote.js).
// Also: Ravi's own car (always in the garage of the house), the companion that follows on foot and
// rides in the passenger seat through his own door (carjack.js: api.carona), objective line, retry.
// API: G.Historia = { comeca(cap), estado(), carro, theo, cena(file) }
// ============================================================================
(function () {
  'use strict';
  const G = window.G, T = G.T, PI = Math.PI, H = (G.Historia = {}), $ = (i) => document.getElementById(i), P_ = () => G.Player, cl = G.clamp;
  const KEY = 'solmar_hist'; let sv = { feito: {} }; try { sv = Object.assign(sv, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {} const grava = () => { try { localStorage.setItem(KEY, JSON.stringify(sv)); } catch (e) {} if (G.espelha) G.espelha(); };
  const seg = (t, a, b) => { const k = cl((t - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }, lerp = (a, b, k) => a + (b - a) * k, ang = (a, b, k) => a + G.angD(a, b) * k, espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const casa = () => G.Homes && G.Homes.list.find((h) => h.id === 'palmeiras');

  // ================================================================ Ravi's car: the same one in every mission
  const TIPO = 11, COR = '#7a1a22';
  const vaga = () => { const K = casa().K, a = K.P(6.6, 11.4), b = K.P(6.6, 10.4); return [a[0], a[1], Math.atan2(b[0] - a[0], b[1] - a[1])]; };
  function carroRavi(volta) {
    let v = H.carro; const [x, z, h] = vaga();
    if (!v || !G.Veh.list.includes(v)) { v = G.Veh._make(x, z, h, 'parked', COR); if (!v) { const P = P_(); v = G.Veh.list.filter((q) => q.kind === 'car' && q.mode === 'parked' && !q.keep && !q.frota && !q.meu && !q.cop && !q.service && !q.spot && !q.codigo).sort((a, b) => Math.hypot(b.x - P.x, b.z - P.z) - Math.hypot(a.x - P.x, a.z - P.z))[0]; } if (!v) return null; volta = true; H.carro = v; }
    if (volta) { if (v.spot) { v.spot.v = null; v.spot = null; } if (G.Veh.repair) try { G.Veh.repair(v); } catch (e) {} v.sc = [1, 1, 1]; G.Veh.setType(v, TIPO, COR); G.Veh.recolor(v, COR); v.x = x; v.z = z; v.h = v.lastH = h; v.vx = v.vz = v.vy = v.vf = 0; v.spin = 0; v.mode = 'parked'; v.hidden = false; v.burnt = false; v.onFire = 0; v.touched = true; v.keep = true; v.codigo = 1; v.ravi = 1; v.home = null; v.gas = Math.max(v.gas || 0, 0.8); G.Veh.settle(v); if (v.g) v.g.visible = true; }
    return v;
  }
  H.carroRavi = carroRavi;

  // ================================================================ the front door: teal leaf that opens outwards when somebody comes near (same door as in the film)
  let porta = null; const montaPorta = () => { const h = casa(), K = h.K, F0 = G.Places.F0, a = K.P(-3.515, 5), b = K.P(-2.5, 5), d = K.P(-3.515, 4), g = new T.Group(), M = (c, r, m) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m }); const f = new T.Mesh(new T.BoxGeometry(1.03, 2.125, 0.04).translate(0.515, 1.0625, 0), M('#2f7f83', 0.5, 0)), inox = M('#b8b2a8', 0.3, 0.8); f.castShadow = f.receiveShadow = true; g.add(f); for (const s of [-1, 1]) { const m = new T.Mesh(new T.BoxGeometry(0.13, 0.022, 0.022).translate(0.9, 1.055, s * 0.055), inox); g.add(m); }
    g.position.set(a[0], K.Y + F0, a[1]); const h0 = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); g.rotation.y = h0; const dx = d[0] - a[0], dz = d[1] - a[1], s = Math.sign(Math.cos(h0 + 0.5) * dx - Math.sin(h0 + 0.5) * dz) || 1; G.scene.add(g); porta = { g, h0, s, k: 0, x: K.P(-3, 5)[0], z: K.P(-3, 5)[1] }; };
  const movePorta = (dt) => { if (!porta) return; const P = P_(), Te = H.theo, q = porta, perto = (o) => Math.hypot(o.x - q.x, o.z - q.z) < 2.3 && Math.abs(o.y - q.g.position.y) < 2.5, ab = (!P.vehicle && perto(P)) || (Te && Te.st !== 'some' && Te.st !== 'sentado' && perto(Te) && (!Te.caminho || Te.caminho.length < 5 || (Te.caminho.length === 5 && Te.abreCasa > .18))) ? 1 : 0; if (Math.hypot(P.x - q.x, P.z - q.z) > 140) { q.g.visible = false; return; } q.g.visible = true; if (ab !== q.ab) { if (q.ab !== undefined) G.sfx.play('casa', ab ? 0.7 : 0.5); q.ab = ab; } q.k += cl(ab - q.k, -dt * 1.8, dt * 3); const e = q.k * q.k * (3 - 2 * q.k); q.g.rotation.y = q.h0 + q.s * e * 1.75; };

  // ================================================================ the companion: walks with the player, rides beside him
  class Parceiro {
    constructor(c, nome) { this.c = c; this.nome = nome; this.x = this.z = this.y = this.h = 0; this.st = 'some'; this.t = 0; this.v = null; this.pose = {}; this.vel = 0; this.lado = -1; c.root.visible = false; }
    poe(x, z, h) { this.caminho = null; this.abreCasa = 0; this.x = x; this.z = z; this.y = G.standY(x, z, G.ground(x, z) + 0.6); this.h = h; this.st = 'pe'; this.t = 0; this.vel = 0; this.larga(); this.c.root.visible = true; }
    larga() { if (this.porta) { this.porta = 0; G.carjack.api.solta(); } this.v = null; }
    some() { this.larga(); this.st = 'some'; this.c.root.visible = false; }
    get dentro() { return this.st === 'sentado'; }
    anda(dt, tx, tz, para, vmax) { // walks to a point, never through walls or cars
      const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz), alvo = d < para ? 0 : Math.min(vmax, 0.9 + (d - para) * 1.5); this.vel += cl(alvo - this.vel, -9 * dt, 6 * dt); if (this.vel < 0.05) this.vel = 0;
      if (this.vel > 0) { this.h = ang(this.h, Math.atan2(dx, dz), Math.min(1, dt * 8)); const s = Math.min(this.vel * dt, d); this.x += Math.sin(this.h) * s; this.z += Math.cos(this.h) * s; const o = { x: this.x, z: this.z }; if (G.Veh.pushOut) G.Veh.pushOut(o, 0.33); G.pushOut(o, 0.33, this.y + 0.3); this.x = o.x; this.z = o.z; } return d;
    }
    desenha(dt, loco, pose) {
      const c = this.c; c.root.visible = true; if (loco > 0.05) G.People.locomote(c, loco, dt, false); else G.People.playPose(c, 'idle', dt * 2); c.root.position.set(this.x, this.y, this.z); c.root.rotation.set(0, this.h, 0); c.mix.update(dt); if (pose) G.carjack.api.applyPose(c, pose);
    }
    emCasa(dt) {
      const K = casa().K, floor = K.Y + G.Places.F0;
      const path = this.caminho;
      if (path.length) {
        const [x,z] = path[0], d = Math.hypot(x-this.x,z-this.z);
        const step = Math.min(d, dt * (path.length > 4 ? 1.95 : 1.22));
        if (d > .001) {
          this.h = ang(this.h, Math.atan2(x-this.x,z-this.z), Math.min(1,dt*12));
          this.x += (x-this.x)*step/d;
          this.z += (z-this.z)*step/d;
        }
        const y = path.length <= 4 ? floor : G.standY(this.x,this.z,this.y+.4);
        this.y += (y-this.y)*Math.min(1,dt*12);
        this.desenha(dt,step/Math.max(.001,dt));
        if (path.length === 5 && d < .1) {
          // Hold on the doorstep while the handle and the door travel together.
          this.abreCasa = (this.abreCasa || 0) + dt;
          const k = seg(this.abreCasa, 0, .16) * (1 - seg(this.abreCasa,.39,.61));
          if (porta && k > 0) {
            this.atorPorta ||= new G.Ato.Ator(this.c, this.nome);
            const alvo = porta.g.localToWorld(new T.Vector3(.9,1.055,.055));
            const lado = new T.Vector3(Math.cos(this.h),0,-Math.sin(this.h));
            const frente = new T.Vector3(Math.sin(this.h),0,Math.cos(this.h));
            this.atorPorta.ik('R', alvo, lado.clone().negate().add(new T.Vector3(0,-1,0)), k, frente, lado);
            this.atorPorta.dedos('R', k*.55);
          }
          if (this.abreCasa < .61) return;
        }
        if (d <= step+.001) { path.shift(); this.t=0; }
        return;
      }
      const [x,z] = K.P(-5.52,7.6), tv = K.P(-8.64,7.6);
      const sit = this.st === 'tv' ? 1 : seg(this.t,.45,1.34);
      this.h = ang(this.h, Math.atan2(tv[0]-x,tv[1]-z),Math.min(1,dt*9));
      const start = K.P(-6.21,7.6);
      this.x = lerp(start[0],x,sit);
      this.z = lerp(start[1],z,sit);
      this.y = floor + (.535-G.carjack.api.hipH(this.c))*sit;
      this.desenha(dt,0,{sit,duck:Math.sin(sit*PI)*.28});
      if (this.st !== 'tv' && sit === 1) {
        const interior = G.Int.casas.l.find(c=>c.h.id===casa().id);
        if (interior) interior.tv = 1;
        this.st = 'tv';
        this.t = 0;
      }
    }
    passo(dt) {
      if (this.st === 'some') return; const A = G.carjack.api, P = P_(), c = this.c, seq = G.carjack.seq(); this.t += dt; const muda = (s) => { this.st = s; this.t = 0; this.de = [this.x, this.y, this.z, this.h]; };
      if (this.st === 'pe' && this.caminho) muda('casa');
      if (this.st === 'casa' || this.st === 'tv') return this.emCasa(dt);
      if (this.st === 'pe') {
        const pv = P.vehicle, alvo = seq && seq.type === 'enter' ? seq.v : pv && !pv.cj && pv.kind === 'car' && pv.mode === 'player' ? pv : null;
        if (alvo && A.tipo(alvo) === 'door' && Math.hypot(alvo.x - this.x, alvo.z - this.z) < 26 && Math.abs(alvo.vf || 0) < 1.5) { this.v = alvo; this.wp = null; muda('vai'); }
        else { const o = pv && !pv.cj ? pv : P, d0 = Math.hypot(o.x - this.x, o.z - this.z), f = o.h, tx = o.x - Math.sin(f) * 0.9 + Math.cos(f) * 1.25 * this.lado, tz = o.z - Math.cos(f) * 0.9 - Math.sin(f) * 1.25 * this.lado; if (H.solto) { this.vel = 0; } else if (d0 > 1.9 || this.vel > 0.3) this.anda(dt, tx, tz, 0.55, d0 > 5 ? 6 : 3.4); else this.vel = 0; if (this.vel < 0.1 && d0 < 9) this.h = ang(this.h, Math.atan2(o.x - this.x, o.z - this.z), Math.min(1, dt * 3)); }
        this.y += (G.standY(this.x, this.z, this.y + 0.3) - this.y) * Math.min(1, dt * 12); this.desenha(dt, this.vel); return;
      }
      const v = this.v; if (!v || v.hidden || v.burnt) { this.larga(); muda('pe'); return; } A.useCar(v); const S = A.seat(), HX = A.HX(), at = (lx, lz) => A.L2W(v, -lx, lz === S.z ? lz : lz + S.z + 0.28), chao = (x, z) => G.standY(x, z, G.ground(x, z) + 0.5), senta = () => { const [x, z] = at(S.x, S.z); this.x = x; this.z = z; this.y = A.seatY(v) - A.hipH(c); this.h = v.h; };
      const parado = Math.abs(v.vf || 0) < 1.2; let loco = 0, pose = null;
      if (this.st === 'vai') { // round the car if needed, to the passenger door
        if (!this.wp) { const [lx0, lz] = A.W2L(v, this.x, this.z), lx = -lx0; this.wp = []; if (lx < 0.6) { const ez = lz >= 0 ? 3.2 : -3.2; if (lx < -0.6) this.wp.push([-1.6, ez]); this.wp.push([1.7, ez]); } this.wp.push([HX + 0.6, -0.55]); }
        if (!parado || Math.hypot(v.x - this.x, v.z - this.z) > 30 || (P.vehicle !== v && !(seq && seq.v === v))) { this.larga(); muda('pe'); return; }
        const [tx, tz] = at(...this.wp[0]), ult = this.wp.length === 1, dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz), s = Math.min(d, (ult && d < 1.6 ? 1.8 : 4.4) * dt); if (d > 0.02) { this.x += dx / d * s; this.z += dz / d * s; if (d > 0.25) this.h = ang(this.h, Math.atan2(dx, dz), Math.min(1, dt * 9)); } loco = d > 0.08 ? s / Math.max(dt, 1e-4) : 0;
        if (!ult || d > 0.7) { const o = { x: this.x, z: this.z }; if (G.Veh.pushOut) G.Veh.pushOut(o, 0.3); this.x = o.x; this.z = o.z; } this.y += (chao(this.x, this.z) - this.y) * Math.min(1, dt * 12);
        if (d < (ult ? 0.1 : 0.55) || (this.t > 6 && ult)) { this.wp.shift(); if (!this.wp.length) muda('vira'); } if (this.t > 11) { [this.x, this.z] = at(HX + 0.6, -0.55); muda('vira'); }
      } else if (this.st === 'vira') { this.h = ang(this.h, v.h - Math.atan2(-1, 0.4), Math.min(1, dt * 11)); if (this.t > 0.3) { if (A.carona(v)) { this.porta = 1; muda('abre'); } else if (this.t > 4) { muda('sentado'); c.root.visible = false; senta(); return; } } }
      else if (this.st === 'abre') { const t = this.t; pose = { reach: seg(t, 0, 0.16) * (1 - seg(t, 0.4, 0.6)) * 0.85 }; if (t >= 0.16 && t - dt < 0.16) G.sfx.play('abre', 0.8); A.porta(A.OPEN * seg(t, 0.14, 0.58)); if (t > 0.3) { const [x, z] = at(HX + 0.68, -0.72), k = Math.min(1, dt * 6); this.x = lerp(this.x, x, k); this.z = lerp(this.z, z, k); } if (t > 0.62) muda('entra'); }
      else if (this.st === 'entra') { const t = this.t, f = this.de; A.porta(A.OPEN); pose = {}; if (t < 0.45) { const u = seg(t, 0, 0.45), [x, z] = at(HX + 0.3, -0.24); this.x = lerp(f[0], x, u); this.z = lerp(f[2], z, u); this.y = chao(this.x, this.z); this.h = ang(f[3], v.h - 0.15, u); pose.duck = 0.45 * u; pose.sit = 0.3 * u; loco = t < 0.3 ? 1.2 : 0; } else { const u = seg(t, 0.45, 1.05), [x0, z0] = at(HX + 0.3, -0.24), [x, z] = at(S.x, S.z); this.x = lerp(x0, x, u); this.z = lerp(z0, z, u); this.y = lerp(chao(x0, z0), A.seatY(v) - A.hipH(c), seg(t, 0.45, 0.9)); this.h = ang(v.h - 0.15, v.h, u); pose.duck = 0.45 * (1 - u) - 0.1 * u; pose.sit = lerp(0.3, 1, seg(t, 0.45, 0.85)); } if (t > 1.05) muda('fecha'); }
      else if (this.st === 'fecha') { const t = this.t, k = cl((t - 0.12) / 0.3, 0, 1); senta(); pose = { sit: 1, duck: -0.1, armOutR: seg(t, 0, 0.18) * (1 - seg(t, 0.22, 0.5)) }; A.porta(A.OPEN * (1 - k * k)); if (k >= 1 && !this.bate) { this.bate = 1; G.sfx.play('door', 1.05); } if (t > 0.55) { this.bate = 0; muda('sentado'); this.porta = 0; A.solta(); c.root.visible = false; return; } }
      else if (this.st === 'sentado') { senta(); c.root.visible = false; if (P.vehicle !== v && !(seq && seq.v === v && seq.type === 'enter') && parado) { if (!(seq && seq.v === v && seq.sd < 0)) muda('sai'); } return; }
      else if (this.st === 'sai') { const t = this.t; if (t - dt <= 0) { if (A.carona(v)) this.porta = 1; else { [this.x, this.z] = at(HX + 0.8, -0.4); this.larga(); muda('pe'); return; } } if (t < 0.5) { senta(); pose = { sit: 1, armOutR: seg(t, 0, 0.18) * (1 - seg(t, 0.35, 0.5)) }; A.porta(A.OPEN * seg(t, 0.1, 0.5)); if (t >= 0.1 && t - dt < 0.1) G.sfx.play('door', 0.8); } else { const q = t - 0.5; A.porta(A.OPEN); if (q < 0.45) { const u = seg(q, 0, 0.45), [x0, z0] = at(S.x, S.z), [x, z] = at(HX + 0.28, -0.24); this.x = lerp(x0, x, u); this.z = lerp(z0, z, u); this.y = lerp(A.seatY(v) - A.hipH(c), chao(x, z), seg(q, 0.1, 0.45)); this.h = ang(v.h, v.h - PI / 2, u); pose = { sit: lerp(1, 0.4, u), duck: 0.45 * u }; } else if (q < 0.95) { const u = seg(q, 0.45, 0.95), [x0, z0] = at(HX + 0.28, -0.24), [x, z] = at(HX + 0.72, -0.5); this.x = lerp(x0, x, u); this.z = lerp(z0, z, u); this.y = chao(this.x, this.z); this.h = ang(v.h - PI / 2, v.h - 0.4, u); pose = { sit: 0.4 * (1 - u), duck: 0.45 * (1 - u) }; loco = q < 0.85 ? 1.1 : 0; } else { const w = q - 0.95, k = cl((w - 0.1) / 0.3, 0, 1); A.porta(A.OPEN * (1 - k * k)); pose = { push: seg(w, 0, 0.18) * (1 - seg(w, 0.35, 0.55)) }; if (w > 0.5) { G.sfx.play('door', 1); this.larga(); muda('pe'); return; } } } }
      this.desenha(dt, loco, pose);
    }
  }
  async function elenco(k, nome) { const B = G.Bodies, h = B.hero; await B.load(k, true).p; B.hero = k; let c; try { c = G.People.makeChar('player'); } finally { B.hero = h; } c.meshes && c.meshes.forEach((m) => (m.castShadow = true)); c.root.visible = false; return new Parceiro(c, nome); }

  // ================================================================ the filmed scene
  H.cena = (arq) => new Promise((fim) => {
    let foi = false; const ok = (viu) => { if (foi) return; foi = true; window.CENA_FIM = null; fim(viu !== false); }; const app = window.SolmarApp;
    try { if (app && app.cena && app.cena(arq)) { window.CENA_FIM = ok; return; } } catch (e) {}
    const e = document.createElement('div'); e.style.cssText = 'position:fixed;inset:0;z-index:95;background:#000;touch-action:none'; e.innerHTML = '<video playsinline disablepictureinpicture style="position:absolute;inset:0;width:100%;height:100%;object-fit:contain"></video><span style="position:absolute;right:max(24px,env(safe-area-inset-right));bottom:max(16px,env(safe-area-inset-bottom));font:500 16px Barlow Condensed,sans-serif;color:#fffc;text-shadow:0 1px 6px #000;opacity:0;transition:opacity .3s">Toque de novo para pular</span>'; document.body.appendChild(e); const v = e.firstChild; let av = 0; const sai = (viu) => { try { v.pause(); URL.revokeObjectURL(v.src); } catch (x) {} e.remove(); ok(viu); };
    v.volume = cl((G.CFG && G.CFG.vol) != null ? G.CFG.vol : 0.9, 0, 1); v.addEventListener('ended', () => sai(true)); v.addEventListener('error', () => sai(false)); e.addEventListener('pointerdown', (x) => { x.preventDefault(); x.stopPropagation(); const t = performance.now(); if (t - av < 3000 && t - av > 300) return sai(true); if (t - av >= 3000) { av = t; e.lastChild.style.opacity = 1; setTimeout(() => (e.lastChild.style.opacity = 0), 2700); } });
    fetch('video/' + arq).then((r) => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then((b) => { v.src = URL.createObjectURL(new Blob([b], { type: 'video/mp4' })); return v.play().catch(() => { v.muted = true; return v.play(); }); }).catch(() => sai(false));
  });

  // ================================================================ objective line, beacon, end cards
  const css = document.createElement('style'); css.textContent = `#hOb{position:fixed;left:50%;top:max(10px,env(safe-area-inset-top));transform:translateX(-50%);z-index:12;pointer-events:none;display:none;align-items:center;gap:10px;max-width:56vw;background:rgba(13,16,22,.74);border:1.5px solid rgba(255,210,122,.75);border-radius:10px;padding:6px 14px;font:600 18px 'Barlow Condensed',sans-serif;color:#fff}#hOb.on{display:flex}#hOb b{font:400 13px Anton,sans-serif;letter-spacing:.06em;color:#ffd27a}body.cfgOn #hOb,body.mapOn #hOb{display:none}
#hFim{position:fixed;inset:0;z-index:70;display:none;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:rgba(6,8,12,.72);color:#fff;text-align:center;font:500 20px 'Barlow Condensed',sans-serif;padding:20px}#hFim.on{display:flex}#hFim h2{font:400 clamp(34px,9vh,60px)/1 Anton,sans-serif;color:#ffd27a;margin:0}#hFim p{margin:0;max-width:560px}#hFim div{display:flex;gap:12px;margin-top:8px}#hFim button{font:20px Anton,sans-serif;border-radius:10px;padding:0 22px;min-height:50px;background:#ffd27a;color:#1b1206;border:0}#hFim button.x{background:none;color:#fff;border:1.5px solid rgba(255,255,255,.45)}
#hist{background:#ffd27a;color:#1b0b26;font:400 clamp(19px,5.4vh,26px)/1 Anton,Impact,sans-serif;padding:0 30px;min-height:clamp(48px,12.5vh,58px);min-width:190px;clip-path:polygon(5% 0,100% 0,95% 100%,0 100%)}#hist:disabled{opacity:.5}#hist.seg{background:rgba(20,16,30,.72);color:#ffd27a;font-size:clamp(14px,3.9vh,19px);min-width:150px;padding:0 22px}#hEst{position:absolute;left:clamp(96px,26vh,130px);bottom:clamp(8px,2.4vh,14px);white-space:nowrap;font:600 clamp(13px,3.6vh,17px)/1.2 "Barlow Condensed",sans-serif;color:#ffe2a8;text-shadow:0 1px 4px #000}body.cena #hud,body.cena #sub{visibility:hidden}`; document.head.appendChild(css);
  const ob = document.createElement('div'); ob.id = 'hOb'; ob.innerHTML = '<b>OBJETIVO</b><span></span>'; document.body.appendChild(ob); const obj = (t) => { if (ob._t === t) return; ob._t = t; ob.classList.toggle('on', !!t); if (t) ob.lastChild.textContent = t; };
  const fi = document.createElement('div'); fi.id = 'hFim'; document.body.appendChild(fi); fi.addEventListener('pointerdown', (e) => e.stopPropagation());
  function cartao(tit, txt, bts) { fi.innerHTML = '<h2></h2><p></p><div></div>'; fi.querySelector('h2').textContent = tit; fi.querySelector('p').textContent = txt; for (const [n, f, x] of bts) { const b = document.createElement('button'); b.textContent = n; if (x) b.className = 'x'; b.addEventListener('click', () => { fi.classList.remove('on'); G.paused = false; f && f(); }); fi.lastChild.appendChild(b); } fi.classList.add('on'); G.paused = true; }
  let farol = null; const luz = (x, z) => { if (!farol) { const c = G.cv(4, 64), g = c.getContext('2d'), q = g.createLinearGradient(0, 0, 0, 64); q.addColorStop(0, 'rgba(255,210,122,0)'); q.addColorStop(1, 'rgba(255,200,96,.42)'); g.fillStyle = q; g.fillRect(0, 0, 4, 64); farol = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, fog: false })); farol.userData.nosol = 1; farol.renderOrder = 5; G.scene.add(farol); G.noReflect && G.noReflect.push(farol); } if (x == null) { farol.visible = false; return; } farol.visible = true; farol.position.set(x, G.ground(x, z) - 0.05, z); };

  // ================================================================ chapter 1
  let est = null, ocupado = false, cam = null, avisoT = 0, espT = 0; H.estado = () => est;
  const poeP = (x, z, h) => { const P = P_(); if (P.vehicle) { const q = P.vehicle; if (G.carjack.busy()) G.carjack.abort(); else { if (!q.fake) try { G.Veh.exit(q); } catch (e) {} P.exitVehicle({ x, z, h: 0 }); } } P.fall = null; P.climb = null; P.swim = false; P.sentado = null; P.x = x; P.z = z; if (G.Sol && G.Sol.foco) G.Sol.foco(P.x, P.z, true); P.y = G.standY(P.x, P.z, G.ground(P.x, P.z) + 0.8); P.vx = P.vy = P.vz = 0; P.ground = true; P.h = h; P._px = undefined; G.focus.set(P.x, P.y, P.z); G.cam.yaw = P.h; G.cam.init = 0; };
  const poeRavi = (u, v, virado) => { const K = casa().K, a = K.P(u, v), b = K.P(u, v - 1); poeP(a[0], a[1], Math.atan2(b[0] - a[0], b[1] - a[1]) + (virado || 0)); };
  async function prepara() {
    const P = P_(); if (G.setHour) G.setHour(7 + 10 / 60); if (G.Weather) G.Weather.set(0, true); if (G.clearWanted) G.clearWanted(); if (G.Combat && G.Combat.select) try { G.Combat.select('punho'); } catch (e) {} if (G.Health && G.Health.heal) G.Health.heal(100);
    if (G.Bodies.hero !== 'moreno') await G.setHero('moreno'); poeRavi(-3, 2.2); if (!H.theo) H.theo = await elenco('branco', 'Theo'); H.solto = false; carroRavi(true); if (H.M) H.M.limpa(); for (let i = 0; i < 40 && G.World && G.World.prefetch && !G.World.prefetch(P.x, P.z); i++) await espera(60);
  }
  H.comeca = async (semFilme) => {
    if (ocupado || est) return false; if (G.Intro && G.Intro.busy && G.Intro.busy()) return false; ocupado = true; const f = $('fade'), P = P_(); let viu = true;
    try {
      f.style.opacity = 1; document.body.classList.add('cena'); await espera(420); G.paused = false; await prepara(); G.paused = true;
      if (!semFilme) { if (window.MUS && MUS.fade) try { MUS.fade(0.3); } catch (e) {} const AC = G.AC; if (AC && AC.suspend) AC.suspend().catch(() => {}); viu = await H.cena('cap1.mp4'); if (AC && AC.resume) AC.resume().catch(() => {}); }
      // the brothers have just come out: Ravi in front, Theo one step behind
      G.paused = false; poeRavi(-3, -1.5); const K = casa().K, a = K.P(-3.7, 0.1); H.theo.poe(a[0], a[1], P.h); est = 'carro'; avisoT = 0; espT = 0; cam = { t: 0, a: K.P(-5.8, -5.6), b: K.P(-2.6, 4.4) }; const carro = H.carro; if (carro && G.GPS) G.GPS.clear && G.GPS.clear(); if (H.M) H.M.comeca(); sv.em = 1; sv.meio = 0; grava(); await espera(60);
    } catch (e) { console.error('[historia]', e); est = null; if (H.theo) H.theo.some(); G.paused = false; G.toast('Não deu pra começar a missão. Tenta de novo.', 3); }
    document.body.classList.remove('cena'); f.style.opacity = 0; ocupado = false; return viu;
  };
  // the app was closed in the middle of the mission: back to the last checkpoint (1 = leaving home, 2 = pouch in the boot, at the station)
  const parou = () => (sv.meio ? 2 : sv.em ? 1 : 0);
  H.retoma = async () => { const p = parou(); if (!p || ocupado || est) return false; if (p === 1) return H.comeca(true); const f = $('fade'); f.style.opacity = 1; if (G.Bodies.hero !== 'moreno') await G.setHero('moreno'); f.style.opacity = 0; await H.M.refaz(); G.toast('O Malote: continuando do posto', 3); return true; };
  function acaba(tx) { const meio = H.M && H.M.fase === 2; est = null; obj(''); luz(null); if (H.M) H.M.para(); if (G.GPS && G.GPS.clear) G.GPS.clear(); if (tx) cartao('NÃO DEU', tx, [['TENTAR DE NOVO', () => { H.theo && H.theo.some(); if (meio) H.M.refaz(); else H.comeca(true); }], ['SAIR DA MISSÃO', () => { H.theo && H.theo.some(); if (H.M) H.M.limpa(); sv.em = sv.meio = 0; grava(); }, 1]]); }

  // what the mission (malote.js) borrows from here
  H._ = { vaga, obj, luz, cartao, seg, lerp, ang, espera, casa, elenco, sv, grava, get farol() { return farol; }, get est() { return est; }, set est(v) { est = v; }, get ocupado() { return ocupado; }, set ocupado(v) { ocupado = v; }, acaba: (t) => acaba(t), poeP: (x, z, h) => poeP(x, z, h) };
  // from the front of the house down to the usual place behind Ravi
  const over = (dt) => { if (!cam) return false; cam.t += dt; const P = P_(), k = seg(cam.t, 0.5, 2.6), c = G.camera; if (cam.t > 2.6 || P.vehicle) { cam = null; if (G.camOverride === over) G.camOverride = null; G.cam.init = 0; return false; } const y = G.ground(cam.a[0], cam.a[1]) + 1.7, D = 4.3, tx = P.x - Math.sin(G.cam.yaw) * D, tz = P.z - Math.cos(G.cam.yaw) * D; c.position.set(lerp(cam.a[0], tx, k), lerp(y, P.y + 2.2, k), lerp(cam.a[1], tz, k)); c.lookAt(P.x, P.y + lerp(1.25, 1.55, k), P.z); if (Math.abs(c.fov - 58) > 0.1) { c.fov = 58; c.updateProjectionMatrix(); } return true; };

  G.register({ name: 'historia', label: 'Contando a história…',
    init() {
      if (!casa() || !casa().K || !G.Veh) return; try { carroRavi(true); montaPorta(); } catch (e) { console.error('[carro do Ravi]', e); }
      const a = casa().K.P(-3, 0.4); G.Places.spots.unshift({ x: a[0], z: a[1], r: 1.5, get label() { return sv.feito.m1 ? 'JOGAR DE NOVO: O MALOTE' : 'COMEÇAR: CAPÍTULO 1'; }, on: () => !est && !ocupado, act: () => H.comeca(), icon: ['#ffd27a', '★', a[0], a[1]], name: 'História' });
      const play = $('play'); if (play && !$('hist')) {
        const b = document.createElement('button'), entra = (f) => { $('fade').style.opacity = 1; play.click(); let n = 0; const w = setInterval(() => { if (document.body.classList.contains('playing')) { clearInterval(w); f(); } else if (++n > 200) { clearInterval(w); $('fade').style.opacity = 0; } }, 50); };
        // new: HISTÓRIA · in the middle of the mission: the main button goes back to it · done: the main button goes on, playing it again asks first
        const p = parou(), nome = p ? 'RECOMEÇAR A MISSÃO' : sv.feito.m1 ? 'REPETIR O MALOTE' : 'HISTÓRIA'; let certeza = !p && !sv.feito.m1, t0 = 0; b.id = 'hist'; b.className = play.className; b.textContent = nome; b.disabled = play.disabled; if (p || sv.feito.m1) b.classList.add('seg');
        if (p) { play.textContent = 'CONTINUAR A MISSÃO'; play.addEventListener('click', (e) => { if (!e.isTrusted || play.disabled) return; e.stopImmediatePropagation(); entra(H.retoma); }, true); }
        play.insertAdjacentElement('afterend', b); new MutationObserver(() => (b.disabled = play.disabled)).observe(play, { attributes: true });
        if (p || sv.feito.m1) { const e = document.createElement('div'); e.id = 'hEst'; e.textContent = p ? 'Missão 1, O Malote: ' + (p === 2 ? 'você está com o malote' : 'começada') : 'Missão 1, O Malote: concluída ✓'; play.parentNode.appendChild(e); }
        b.addEventListener('click', () => { if (b.disabled) return; if (!certeza) { certeza = true; b.textContent = 'DO COMEÇO MESMO?'; clearTimeout(t0); t0 = setTimeout(() => { certeza = false; b.textContent = nome; }, 4000); return; } clearTimeout(t0); b.disabled = true; entra(() => H.comeca()); });
      }
    },
    update(dt) {
      if (!G.carjack || !G.carjack.api) return; const P = P_(), Te = H.theo; if (cam && !G.camOverride) G.camOverride = over; if (Te) Te.passo(dt); movePorta(dt);
      if (!est) { if (H.solto && Te && Te.st !== 'some' && Math.hypot(P.x - Te.x, P.z - Te.z) > 70) Te.some(); return; }
      if (H.M?.fase && !document.hidden) H.M.segundos = (H.M.segundos || 0) + dt;
      if (est === 'cena') return; const v = H.carro; if (G.Health && G.Health.dead) return acaba('O Ravi apagou no meio do caminho.'); if (!v || v.burnt || v.hidden) return acaba('O carro do Ravi já era. Sem carro, sem entrega.');
      const no = P.vehicle === v; if (farol && farol.visible) farol.material.opacity = 0.6 + 0.2 * Math.sin(G.clock * 3);
      if (Te.st === 'pe' || Te.st === 'vai') { const p = P.vehicle && !P.vehicle.cj ? P.vehicle : P, d = Math.hypot(p.x - Te.x, p.z - Te.z); if (d > 160) return acaba('Você deixou o Theo pra trás.'); if (d > 45 && (avisoT -= dt) < 0) { avisoT = 6; G.toast('O Theo ficou pra trás. Volte!', 3); } }
      if (est === 'carro') {
        luz(v.x, v.z); farol.scale.set(2.6, 0.75, 2.6); if (P.vehicle && !no && !P.vehicle.cj) obj(H.M && H.M.fase === 2 ? 'Use o carro do Ravi' : 'Use o carro do Ravi, na garagem de casa'); else if (no && !Te.dentro) { obj('Espere o Theo entrar'); v.vx = v.vz = v.vf = 0; espT += dt; if (espT > 14) { Te.larga(); Te.v = v; Te.st = 'sentado'; } } else obj(H.M && H.M.fase === 2 ? 'Entre no carro com Theo' : 'Entre no carro com Theo (na garagem ao lado)');
        if (no && Te.dentro) { luz(null); espT = 0; H.M.parte(); }
      } else H.M.passo(dt, no, v, Te);
    },
  });
})();

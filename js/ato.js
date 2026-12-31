// ============================================================================
// SOLMAR CITY — ato.js
// Acting and live scenes inside the game (no film): faces that speak (lips follow the recorded line, eyes, blinking,
// brows), heads that look at who is talking, arms with real reach (two-bone IK), hands that close, walking to marks,
// cameras, subtitles, recorded lines with the sound of the inside of a car, the car boot that opens, the props.
// API: G.Ato = { Ator, Cena, fala(id,o), para(), falando(), carrega(ids), legenda, Mala, malote(), envelope() }
// Lines: js/falas1.js (window.FALAS1) + audio/voz/m1_NN.ogg.   Face shapes: models/rostos.js (loaded when first needed).
// ============================================================================
(function () {
  'use strict';
  const G = window.G, T = G.T, PI = Math.PI, cl = G.clamp, A = (G.Ato = {}), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), lerp = (a, b, k) => a + (b - a) * k;
  const seg = (t, a, b) => { const k = cl((t - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); }, ex = (r, dt) => 1 - Math.exp(-r * dt), espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const ruido = (t, s) => (Math.sin(t * 1.31 + s * 7.7) + Math.sin(t * 2.17 + s * 3.1) * 0.6 + Math.sin(t * 0.57 + s * 5.3) * 0.9) / 2.5;
  A.seg = seg; A.lerp = lerp; A.ruido = ruido; const UP = V(0, 1, 0);

  // ================================================================ recorded lines
  const BUF = new Map(); let atual = null; const F_ = (id) => window.FALAS1 && window.FALAS1[id];
  A.carrega = (ids) => Promise.all(ids.map((id) => { if (BUF.has(id)) return BUF.get(id); const p = fetch('audio/voz/' + (id >= 201 ? 'm2_plano_' + String(id - 200).padStart(2, '0') : id >= 101 ? 'm2_' + String(id - 100).padStart(2, '0') : 'm1_' + String(id).padStart(2, '0')) + '.ogg').then((r) => { if (!r.ok) throw new Error('voz ' + id); return r.arrayBuffer(); }).then((b) => new OfflineAudioContext(1, 1, 32000).decodeAudioData(b)).catch((e) => { console.warn('[fala]', id, e.message || e); return null; }); BUF.set(id, p); p.then((b) => BUF.set(id, b)); return p; }));
  A.solta = () => BUF.clear();
  // the inside of a car: a few very short reflections, no echo
  let ir = null; const cabine = (ac) => { if (ir) return ir; const n = Math.round(ac.sampleRate * 0.055); ir = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (const [ms, a] of c ? [[2.9, 0.5], [6.1, -0.34], [9.7, 0.24], [15.2, 0.13], [23, -0.07]] : [[3.7, 0.48], [5.2, 0.32], [10.9, -0.25], [16.8, 0.12], [26, 0.06]]) { const i = Math.round(ms / 1000 * ac.sampleRate); d[i] += a; d[i + 1] += a * 0.6; d[i + 2] += a * 0.3; } for (let i = 0; i < n; i++) d[i] += (Math.random() - 0.5) * 0.05 * Math.exp(-i / n * 6); } return ir; };
  let salaIR;
  function reflexosSala(ac) {
    if(salaIR)return salaIR;
    const taxa=ac.sampleRate,n=Math.round(taxa*.27);
    salaIR=ac.createBuffer(2,n,taxa);
    for(let c=0;c<2;c++){
      const canal=salaIR.getChannelData(c);
      for(const [ms,g] of [[17,.38],[28,-.24],[41,.17],[57,-.12],[73,.09]]){
        canal[Math.round((ms+c*2.3)*taxa/1000)]=g;
      }
      let seed=81+c;
      for(let i=Math.round(taxa*.032);i<n;i++){
        seed=(Math.imul(1664525,seed)+1013904223)>>>0;
        canal[i]+=(seed/4294967296-.5)*.023*Math.exp(-i/(taxa*.054));
      }
    }
    return salaIR;
  }
  // o: {carro: true, pan: () => -1..1, dist: () => m, fim}
  A.fala = (id, o = {}) => {
    const F = F_(id); if (!F) return null; A.para(); const f = (atual = { id, quem: F[0], tx: F[1], dur: F[2], boca: F[3], ped: F[4], ip: 0, o, off: 0, w0: performance.now(), ac0: 0, src: null, fim: false }), ac = G.AC, b = BUF.get(id);
    if (ac && b && b.duration) { f.b = b; const g = (f.g = ac.createGain()), p = (f.p = ac.createStereoPanner ? ac.createStereoPanner() : null), hp = ac.createBiquadFilter(), eq = ac.createBiquadFilter(), hs = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = o.telefone ? 320 : 85; eq.type = 'peaking'; hs.type = o.telefone ? 'lowpass' : 'highshelf'; hs.frequency.value = o.telefone ? 3400 : 5200;
      if (o.carro) { eq.frequency.value = 230; eq.Q.value = 0.8; eq.gain.value = 2.2; hs.gain.value = -3.2; } else { eq.frequency.value = 2600; eq.Q.value = 0.7; eq.gain.value = 1.2; hs.gain.value = 0; }
      hp.connect(eq); eq.connect(hs); hs.connect(g); if (o.carro) { const cv = ac.createConvolver(), w = ac.createGain(); cv.normalize = false; cv.buffer = cabine(ac); w.gain.value = 0.42; hs.connect(cv); cv.connect(w); w.connect(g); } if (o.sala) {
        const cv=ac.createConvolver(), wet=ac.createGain();
        cv.normalize=false;cv.buffer=reflexosSala(ac);wet.gain.value=.32;
        hs.connect(cv);cv.connect(wet);wet.connect(g);
      } if (p) { g.connect(p); p.connect(G.voiceOut || G.sfxOut); } else g.connect(G.voiceOut || G.sfxOut); f.ent = hp; g.gain.value = o.vol || 1.5; toca(f); }
    A.legenda(F[4] ? F[4][0][1] : F[1], o.telefone ? 'U' : F[0]); return f;
  };
  const toca = (f) => { const ac = G.AC, s = (f.src = ac.createBufferSource()); s.buffer = f.b; s.connect(f.ent); s.start(0, Math.min(f.off, f.b.duration)); f.ac0 = ac.currentTime - f.off; };
  const tempo = (f) => (f.src ? G.AC.currentTime - f.ac0 : f.parado != null ? f.parado : (performance.now() - f.w0) / 1000);
  A.para = (suave) => { const f = atual; atual = null; if (!f) return; if (f.src) { const s = f.src; try { if (suave) { f.g.gain.setTargetAtTime(0, G.AC.currentTime, 0.04); s.stop(G.AC.currentTime + 0.2); } else s.stop(); } catch (e) {} f.src = null; } A.legenda(''); };
  A.falando = () => { const f = atual; if (!f) return null; f.t = tempo(f); if (f.t >= f.dur) { A.para(); return null; } if (f.ped && f.ip < f.ped.length - 1 && f.t >= f.ped[f.ip + 1][0]) A.legenda(f.ped[++f.ip][1], f.o.telefone ? 'U' : f.quem); return f; };
  // the pause menu also stops who is talking
  setInterval(() => { const f = atual; if (!f || !f.b) return; if (G.paused && f.src) { f.off = tempo(f); try { f.src.stop(); } catch (e) {} f.src = null; f.parado = f.off; } else if (!G.paused && f.parado != null) { f.parado = null; toca(f); } }, 120);
  const boca = (f) => { const u = cl(f.t / 0.04 - 0.5, 0, f.boca.length / 5 - 1.001), i = Math.floor(u), k = u - i, r = []; for (let c = 0; c < 5; c++) r.push(lerp(+f.boca[i * 5 + c] || 0, +f.boca[i * 5 + 5 + c] || 0, k) / 9); return r; };

  // ================================================================ subtitles, black bars, skip
  const css = document.createElement('style'); css.textContent = `#atoL{position:fixed;left:50%;bottom:max(26px,calc(env(safe-area-inset-bottom) + 18px));transform:translateX(-50%);z-index:61;max-width:min(72vw,760px);text-align:center;pointer-events:none;font:500 clamp(17px,4.9vh,24px)/1.22 'Barlow Condensed',sans-serif;color:#fff;text-shadow:0 0 3px #000,0 1px 4px #000,0 0 12px rgba(0,0,0,.65);opacity:0;transition:opacity .12s}#atoL.on{opacity:1}#atoL b{font-weight:700;margin-right:.35em}
body.incar #atoL{bottom:calc(16vh + env(safe-area-inset-bottom))}body.cena #atoL{bottom:max(3.2vh,env(safe-area-inset-bottom))}#atoB{position:fixed;inset:0;z-index:60;pointer-events:none;opacity:0;transition:opacity .35s;touch-action:none}#atoB:before,#atoB:after{content:'';position:absolute;left:0;right:0;height:8.5vh;background:#000}#atoB:before{top:0}#atoB:after{bottom:0;height:12.5vh}#atoB.on{opacity:1;pointer-events:auto}#atoB span{position:absolute;right:max(24px,env(safe-area-inset-right));bottom:3.4vh;z-index:1;font:500 16px 'Barlow Condensed',sans-serif;color:#fffc;opacity:0;transition:opacity .25s}#atoB span.on{opacity:1}
body.cena #hOb,body.cena #hpBox,body.cena .cbB,body.cena #cbWeap,body.cena #cbX,body.cena #avH,body.cena #avM,body.cena #phone,body.cena #painel,body.cena #msg{visibility:hidden!important}
#atoT{position:fixed;inset:0;z-index:62;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;pointer-events:none;opacity:0;transition:opacity .6s;text-align:center;color:#fff;text-shadow:0 2px 14px rgba(0,0,0,.75)}#atoT.on{opacity:1}#atoT i{font:600 clamp(14px,4vh,19px) 'Barlow Condensed',sans-serif;letter-spacing:.2em;font-style:normal;color:#ffd27a}#atoT h2{margin:0;font:400 clamp(40px,14vh,84px)/1 Anton,Impact,sans-serif;letter-spacing:.02em}#atoT p{margin:4px 0 0;font:500 clamp(17px,5vh,24px) 'Barlow Condensed',sans-serif}`; document.head.appendChild(css);
  const el = (id, h) => { const e = document.createElement('div'); e.id = id; e.innerHTML = h || ''; document.body.appendChild(e); return e; }, leg = el('atoL', '<b></b><span></span>'), bar = el('atoB', '<span>Toque de novo para pular</span>'), tit = el('atoT', '<i></i><h2></h2><p></p>');
  const NOME = { P: ['Policial', '#91b8eb'], R: ['Ravi', '#ffce7a'], T: ['Theo', '#8fd0ff'], D: ['Dênis', '#9be08c'], V: ['Valter', '#e6d9f5'], U: ['Voz desconhecida', '#e6d9f5'] };
  A.legenda = (t, q) => { leg.classList.toggle('on', !!t); if (!t) return; const n = NOME[q]; leg.firstChild.textContent = n ? n[0] + ':' : ''; leg.firstChild.style.color = n ? n[1] : '#fff'; leg.lastChild.textContent = t; };
  let titT = 0; A.titulo = (a, b, c, s = 4.6) => { if (G.toast) G.toast('', 0.01); tit.children[0].textContent = a || ''; tit.children[1].textContent = b || ''; tit.children[2].textContent = c || ''; tit.classList.add('on'); clearTimeout(titT); titT = setTimeout(() => tit.classList.remove('on'), s * 1000); };

  // ================================================================ faces
  const NM = ['abre', 'labio', 'riso', 'bico', 'aperta', 'largo', 'cenho', 'sobe', 'pisca', 'olhoX', 'olhoY'], CACHE = new Map(); let rostos = null;
  const b64 = (s) => { const q = atob(s), u = new Uint8Array(q.length); for (let i = 0; i < q.length; i++) u[i] = q.charCodeAt(i); return u; };
  A.rostos = () => rostos || (rostos = new Promise((ok) => { if (window.ROSTOS) return ok(window.ROSTOS); const s = document.createElement('script'); s.src = 'models/rostos.js'; s.onload = () => { s.remove(); ok(window.ROSTOS); }; s.onerror = () => { console.warn('[rostos] faltou'); ok({}); }; document.head.append(s); }));
  // same geometry (shared buffers) with the shapes added; only the actors of a scene use it
  function comRosto(geo, key, D) { const id = key + geo.uuid; if (CACHE.has(id)) return CACHE.get(id); const g = new T.BufferGeometry(); for (const n in geo.attributes) g.setAttribute(n, geo.attributes[n]); g.setIndex(geo.index); g.boundingSphere = geo.boundingSphere; const n = geo.attributes.position.count, ix = new Uint16Array(b64(D.i).buffer), L = []; for (const m of NM) { const a = new Float32Array(n * 3), q = D.t[m]; if (q) { const u = new Int8Array(b64(q[1]).buffer); for (let k = 0; k < ix.length; k++) for (let j = 0; j < 3; j++) a[ix[k] * 3 + j] = u[k * 3 + j] * q[0]; } L.push(new T.BufferAttribute(a, 3)); } g.morphAttributes.position = L; g.morphTargetsRelative = true; CACHE.set(id, g); return g; }

  // ================================================================ an actor
  const q1 = new T.Quaternion(), q2 = new T.Quaternion(), q3 = new T.Quaternion(), v1 = V(), v2 = V(), v3 = V(), v4 = V(), v5 = V(), v6 = V(), m1 = new T.Matrix4();
  const wp = (o, v) => v.setFromMatrixPosition(o.matrixWorld), wq = (o, q) => o.getWorldQuaternion(q);
  const poeQ = (b, q) => { b.parent.getWorldQuaternion(q3); b.quaternion.copy(q3.invert().multiply(q)); b.updateMatrixWorld(true); };
  const gira = (b, eixo, a) => { if (!b || Math.abs(a) < 1e-4) return; wq(b, q2); q1.setFromAxisAngle(eixo, a).multiply(q2); poeQ(b, q1.clone()); };
  const DED = ['Index', 'Middle', 'Ring', 'Pinky'];
  class Ator {
    constructor(c, nome, key) { this.c = c; this.nome = nome; this.key = key; this.B = G.People.boneMap(c.model); this.x = this.z = this.y = this.h = 0; this.vel = 0; this.cam_ = null; this.mao = { L: { w: 0 }, R: { w: 0 } }; this.ded = { L: 0.22, R: 0.22 }; this.dedA = { L: 0.22, R: 0.22 }; this.exp = {}; this.expA = {}; this.yaw = this.pit = this.vy = this.vp = 0; this.pk = 1 + Math.random() * 3; this.sd = Math.random() * 50; this.t = 0; this.base = 'idle'; this.incl = 0; this.inclA = 0; this.gest = []; this.inf = NM.map(() => 0); this.on = true; this.fw = 0; this.v0 = 0; this.ombro = 0; }
    async rosto() { const R = (await A.rostos())[this.key]; if (!R) return this; this.velho = []; for (const m of this.c.meshes) { const D = R[m.name] || (R.body && m.isSkinnedMesh && R.body); if (!m.isSkinnedMesh || !D) continue; this.velho.push([m, m.geometry]); m.geometry = comRosto(m.geometry, this.key, D); m.updateMorphTargets(); m.morphTargetInfluences = this.inf; const q = m.material; if (/^novo_(face|torso|arms)/.test(m.name) && q.emissive && !q._em) { q._em = q.emissive.r; q.emissive.setScalar(this.key === 'moreno' ? 0.34 : 0.25); } } return this; }
    semRosto() { for (const [m, g] of this.velho || []) { m.geometry = g; m.morphTargetInfluences = undefined; m.morphTargetDictionary = undefined; const q = m.material; if (q._em) { q.emissive.setScalar(q._em); q._em = 0; } } this.velho = null; }
    poe(x, z, h, y) { this.x = x; this.z = z; this.h = h; this.y = y != null ? y : G.standY(x, z, G.ground(x, z) + 0.7); this.vel = 0; this.cam_ = null; this.hf = null; this.on = true; return this; }
    // path: [[x,z],...]; hf = heading at the end
    anda(cam, hf, v = 1.35) { this.cam_ = cam.map((q) => q.slice()); this.hf = hf; this.v0 = v; return this; }
    get andando() { return !!this.cam_ || (this.hf != null && Math.abs(G.angD(this.h, this.hf)) > 0.06); }
    cab(v = V()) { return wp(this.B.Head, v).add(v6.set(0, 0.075, 0)); } // between the eyes
    olho(v = V()) { wp(this.B.Head, v); wq(this.B.Head, q2); return v.add(v6.set(0, 0.095, 0.08).applyQuaternion(q2)); }
    palma(l, v = V()) { const H = this.B[(l === 'L' ? 'Left' : 'Right') + 'Hand'], m = this.B[(l === 'L' ? 'Left' : 'Right') + 'HandMiddle1']; return wp(H, v).lerp(wp(m, v6), 0.92); }
    frente(d = 1, lado = 0, alt = 0, v = V()) { return v.set(this.x + Math.sin(this.h) * d + Math.cos(this.h) * lado, this.y + alt, this.z + Math.cos(this.h) * d - Math.sin(this.h) * lado); }
    // hand to a point. o: {alvo: V|()=>V, dedos: V (finger direction, world), palma: V, polo: V, fecha: 0..1, ini, fim}
    pega(l, o) { const M = this.mao[l]; M.o = o; M.wt = 1; M.k = o.k || 7; if (o.fecha != null) this.ded[l] = o.fecha; return this; }
    larga(l, k = 5) { const M = this.mao[l]; M.wt = 0; M.k = k; this.ded[l] = 0.22; return this; }
    // conversation gestures, in body space: [side +left, height, forward], fingers, palm, curl
    gesto(n, dur = 1.6, l = 'R') { this.gest = this.gest.filter((g) => g.l !== l); this.gest.push({ n, l, t: 0, dur }); return this; }
    corpo2mundo(p, v) { const s = Math.sin(this.h), c = Math.cos(this.h); return v.set(this.x + c * p[0] + s * p[2], this.y + p[1], this.z - s * p[0] + c * p[2]); }
    dir2mundo(p, v) { const s = Math.sin(this.h), c = Math.cos(this.h); return v.set(c * p[0] + s * p[2], p[1], -s * p[0] + c * p[2]).normalize(); }
    ik(l, T_, polo, w, ded, pal) {
      const S = l === 'L' ? 'Left' : 'Right', B = this.B, a = B[S + 'Arm'], f = B[S + 'ForeArm'], h = B[S + 'Hand'], s = wp(a, v1), e = wp(f, v2), u = wp(h, v3), l1 = s.distanceTo(e), l2 = e.distanceTo(u);
      const al = v4.copy(T_); if (ded) al.addScaledVector(ded, -0.085); al.lerp(u, 1 - w); const d = al.clone().sub(s); let r = d.length(); d.normalize(); r = cl(r, 0.16, (l1 + l2) * 0.995); const ca = cl((l1 * l1 + r * r - l2 * l2) / (2 * l1 * r), -1, 1), sa = Math.sqrt(1 - ca * ca);
      const p0 = e.clone().sub(s); p0.addScaledVector(d, -p0.dot(d)); if (p0.lengthSq() < 1e-6) p0.set(0, -1, 0); p0.normalize(); const p1 = polo.clone(); p1.addScaledVector(d, -p1.dot(d)).normalize(); p0.lerp(p1, w); p0.addScaledVector(d, -p0.dot(d)).normalize();
      const E = s.clone().addScaledVector(d, l1 * ca).addScaledVector(p0, l1 * sa), al2 = s.clone().addScaledVector(d, r);
      wq(a, q2); q1.setFromUnitVectors(e.sub(s).normalize(), E.clone().sub(s).normalize()).multiply(q2); poeQ(a, q1.clone()); wp(f, v2); wp(h, v3); wq(f, q2); q1.setFromUnitVectors(v3.sub(v2).normalize(), al2.sub(v2).normalize()).multiply(q2); poeQ(f, q1.clone());
      if (ded) this.gira_mao(S, ded, pal, w);
    }
    gira_mao(S, ded, pal, w) {
      const B = this.B, h = B[S + 'Hand']; wp(h, v1); const f = wp(B[S + 'HandMiddle1'], v2).sub(v1).normalize(), u = wp(B[S + 'HandIndex1'], v3).sub(wp(B[S + 'HandPinky1'], v4)).normalize(); u.addScaledVector(f, -u.dot(f)).normalize();
      const n = S === 'Right' ? u.clone().cross(f) : f.clone().cross(u), F = ded.clone().normalize(), N = pal.clone(); N.addScaledVector(F, -N.dot(F)).normalize(); const U = S === 'Right' ? F.clone().cross(N) : N.clone().cross(F);
      const cur = new T.Quaternion().setFromRotationMatrix(m1.makeBasis(u, f, u.clone().cross(f))), des = new T.Quaternion().setFromRotationMatrix(m1.makeBasis(U, F, U.clone().cross(F))); des.multiply(cur.invert()); const Q0 = wq(h, new T.Quaternion()), Q1 = des.multiply(Q0); poeQ(h, Q0.clone().slerp(Q1, w)); void n;
      // part of the twist is taken by the forearm, as in a real arm
    }
    dedos(l, k, aponta) { const S = l === 'L' ? 'Left' : 'Right', B = this.B, I = B[S + 'HandIndex1'], P = B[S + 'HandPinky1']; if (!I || !P) return; const u = wp(I, v1).clone().sub(wp(P, v2)).normalize(); if (S === 'Left') u.negate(); for (const d of DED) { const q = aponta && d === 'Index' ? 0.05 : k; for (let i = 1; i < 4; i++) gira(B[S + 'Hand' + d + i], u, q * [1.05, 1.25, 0.8][i - 1] * (d === 'Pinky' ? 1.08 : 1)); } const t = B[S + 'HandThumb2'], t3 = B[S + 'HandThumb3']; gira(t, u, k * 0.35); gira(t3, u, k * 0.45); }
    passo(dt) {
      const c = this.c, B = this.B, t = (this.t += dt); if (!this.on) { c.root.visible = false; return; } c.root.visible = true;
      // ---- feet
      let alvo = 0, virando = 0; if (this.cam_) { const L = this.cam_; let rem = Math.hypot(L[0][0] - this.x, L[0][1] - this.z); for (let i = 1; i < L.length; i++) rem += Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]); const dx = L[0][0] - this.x, dz = L[0][1] - this.z, d = Math.hypot(dx, dz), H = Math.atan2(dx, dz), da = Math.abs(G.angD(this.h, H)); alvo = Math.min(this.v0, Math.sqrt(2 * 1.5 * rem) * 0.9 + 0.12) * cl(1.35 - da * 0.75, 0.12, 1); this.vel += cl(alvo - this.vel, -3.2 * dt, 2.4 * dt); if (d > 0.03) this.h += G.angD(this.h, H) * ex(this.vel > 0.4 ? 5.5 : 7, dt); const s = Math.min(this.vel * dt, d); if (d > 1e-4) { this.x += dx / d * s; this.z += dz / d * s; } if (d - s < (L.length > 1 ? 0.3 : 0.035)) { L.shift(); if (!L.length) this.cam_ = null; } }
      else { this.vel = Math.max(0, this.vel - 4 * dt); if (this.hf != null) { const d = G.angD(this.h, this.hf); this.h += cl(d * ex(5, dt), -2.6 * dt, 2.6 * dt); virando = Math.abs(d) > 0.25 ? 0.42 : 0; } }
      const Y = G.standY(this.x, this.z, this.y + 0.35); this.y += (Y - this.y) * Math.min(1, dt * 12);
      // ---- body: idle / talking / walking blend
      const f = atual && atual.t != null && atual.quem === this.nome ? atual : null, V_ = Math.max(this.vel, virando), wM = G.smooth(0.08, 0.6, V_); this.fw += ((f ? 1 : 0) - this.fw) * ex(3.2, dt); const w = {}, bs = this.base; w.walk = wM; const pa = 1 - wM, tk = bs === 'idle' ? this.fw * (this.fala_ != null ? this.fala_ : 0.62) : 0; w.talk = pa * tk; w[bs] = (w[bs] || 0) + pa * (1 - tk);
      if (c.A.walk) { c.ph = (c.ph + V_ * dt / (G.People.WALK_L || 1.35)) % 1; c.A.walk.timeScale = 0; c.A.walk.time = c.ph * c.A.walk.getClip().duration; }
      for (const n in c.A) { const q = w[n] || 0; c.w[n] = (c.w[n] || 0) + (q - (c.w[n] || 0)) * ex(5.5, dt); c.A[n].setEffectiveWeight(c.w[n] < 0.002 ? 0 : c.w[n]); } if (c.A.talk) c.A.talk.timeScale = 0.86 + 0.1 * Math.sin(t * 0.4 + this.sd); if (c.A[bs]) c.A[bs].timeScale = this.ts || 1;
      c.root.position.set(this.x, this.y, this.z); c.root.rotation.set(0, this.h, 0); c.mix.update(dt); c.root.updateMatrixWorld(true);
      if (this.agacha > 0) {
        // Match the sole height before and after bending the knees.
        const foot = () => wp(B.LeftFoot, V()).lerp(wp(B.RightFoot, V()), .5);
        const anchor = foot(), k = this.agacha;
        G.carjack.api.applyPose(c, {sit:.94*k,knee:1.83,duck:1.35*k,spread:.1*k});
        c.root.updateMatrixWorld(true);
        c.root.position.add(anchor.sub(foot()));
        c.root.updateMatrixWorld(true);
      }
      // ---- spine: leaning, breathing, never a statue
      const R = v5.set(Math.cos(this.h), 0, -Math.sin(this.h)).clone(); this.inclA += (this.incl - this.inclA) * ex(3, dt); const en = f ? boca(f)[0] : 0; this.en = (this.en || 0) + (en - (this.en || 0)) * ex(9, dt); const b_ = this.inclA + ruido(t * 0.7, this.sd) * 0.012 + this.en * 0.03; gira(B.Spine1, R, b_ * 0.5); gira(B.Spine2, R, b_ * 0.5); gira(B.Spine1, UP, ruido(t * 0.45, this.sd + 3) * 0.03);
      if (this.ombro > 0.01) for (const s of ['Left', 'Right']) { const a = v4.set(Math.sin(this.h), 0, Math.cos(this.h)); gira(B[s + 'Shoulder'], a.clone(), (s === 'Left' ? 1 : -1) * 0.2 * this.ombro); }
      // ---- head and eyes
      const hd = wp(B.Head, v1).add(v2.set(0, 0.09, 0)); let ty = 0, tp = 0; const lk = typeof this.olha === 'function' ? this.olha() : this.olha; if (lk) { const dx = lk.x - hd.x, dy = lk.y - hd.y, dz = lk.z - hd.z; ty = cl(G.angD(this.h, Math.atan2(dx, dz)), -1.3, 1.3); tp = cl(-Math.atan2(dy, Math.hypot(dx, dz)), -0.6, 0.85); }
      this.sac = (this.sac || 0) - dt; if (this.sac < 0) { this.sac = 0.5 + Math.random() * 1.8; this.sx = (Math.random() - 0.5) * 0.09; this.sy = (Math.random() - 0.5) * 0.05; if (f && Math.random() < 0.22) { this.sx = (Math.random() < 0.5 ? -1 : 1) * (0.28 + Math.random() * 0.2); this.sy = 0.1; this.sac = 0.45 + Math.random() * 0.5; } } // who speaks sometimes looks away to think
      const gy = ty * (this.olhaK != null ? this.olhaK : 0.86) + ruido(t * 0.8, this.sd + 9) * 0.035 + (f ? ruido(t * 2.3, this.sd + 1) * 0.05 : 0), gp = tp * 0.85 + ruido(t * 0.9, this.sd + 5) * 0.025 - this.en * 0.09 + (f ? ruido(t * 3.1, this.sd + 2) * 0.045 : 0) + (this.acena > 0 ? Math.sin(this.acena * 9.5) * 0.11 * Math.min(1, this.acena * 2) : 0); if (this.acena > 0) this.acena -= dt;
      { const k = 62, dm = 15.5, n = Math.max(1, Math.ceil(dt / 0.02)), h_ = dt / n; for (let i = 0; i < n; i++) { this.vy += ((gy - this.yaw) * k - this.vy * dm) * h_; this.yaw += this.vy * h_; this.vp += ((gp - this.pit) * k - this.vp * dm) * h_; this.pit += this.vp * h_; } }
      gira(B.Spine2, UP, this.yaw * 0.12); gira(B.Neck, UP, this.yaw * 0.38); gira(B.Head, UP, this.yaw * 0.5); { const a = this.h + this.yaw, r = v4.set(Math.cos(a), 0, -Math.sin(a)).clone(); gira(B.Neck, r, this.pit * 0.4); gira(B.Head, r, this.pit * 0.6); const fr = v4.set(Math.sin(a), 0, Math.cos(a)).clone(); gira(B.Head, fr, ruido(t * 0.55, this.sd + 7) * 0.035 + (this.pende || 0)); }
      // ---- hands: gestures first, then what the scene asked for
      this.gest = this.gest.filter((g) => (g.t += dt) < g.dur + 0.5); let ap = { L: 0, R: 0 }; let omb = 0;
      for (const g of this.gest) { const G_ = GEST[g.n]; if (!G_) continue; const w_ = seg(g.t, 0, 0.42) * (1 - seg(g.t, g.dur - 0.05, g.dur + 0.48)); if (w_ <= 0) continue; const s = g.l === 'L' ? 1 : -1, bt = this.en * 0.045 + Math.sin(g.t * 5.2) * 0.006, P = G_.p, al = typeof G_.alvo === 'function' ? G_.alvo(this, g) : this.corpo2mundo([P[0] * s, P[1] + bt, P[2]], V()); if (G_.omb) omb = Math.max(omb, w_); this.ik(g.l, al, this.dir2mundo([G_.polo[0] * s, G_.polo[1], G_.polo[2]], V()), w_ * (this.mao[g.l].w ? 1 - this.mao[g.l].w : 1), this.dir2mundo([G_.d[0] * s, G_.d[1], G_.d[2]], V()), this.dir2mundo([G_.n[0] * s, G_.n[1], G_.n[2]], V())); if (G_.ap) ap[g.l] = w_; this['dg' + g.l] = [G_.f, w_]; }
      this.ombro += (omb - this.ombro) * ex(8, dt);
      for (const l of ['L', 'R']) { const M = this.mao[l], s = l === 'L' ? 1 : -1; M.w += ((M.wt || 0) - M.w) * ex(M.k || 6, dt); if (M.w > 0.004 && M.o) { const o = M.o, a = typeof o.alvo === 'function' ? o.alvo() : o.alvo; if (a) { M.p = M.p || a.clone(); if (M.w < 0.05) M.p.copy(a); M.p.lerp(a, ex(o.vel || 14, dt)); this.ik(l, M.p, o.polo || this.dir2mundo([0.45 * s, -0.75, -0.5], V()), Math.min(1, M.w * 1.02), o.dedos ? (typeof o.dedos === 'function' ? o.dedos() : o.dedos) : null, o.palma ? (typeof o.palma === 'function' ? o.palma() : o.palma) : null); } }
        const dg = this['dg' + l]; let tg = this.ded[l]; if (dg) { tg = lerp(tg, dg[0], dg[1]); this['dg' + l] = null; } this.dedA[l] += (tg - this.dedA[l]) * ex(9, dt); this.dedos(l, this.dedA[l], ap[l] > 0.5); }
      // ---- face
      if (this.velho) { const I = this.inf, m = f ? boca(f) : [0, 0, 0, 0, 0], E = this.exp; for (const k of ['riso', 'cenho', 'sobe', 'aperta']) this.expA[k] = (this.expA[k] || 0) + ((E[k] || 0) - (this.expA[k] || 0)) * ex(5.5, dt); this.pk -= dt; if (this.pk < -0.17) this.pk = 1.6 + Math.random() * 3.4; const bl = this.pk < 0 ? Math.sin(cl(-this.pk / 0.17, 0, 1) * PI) : 0;
        const ab = m[0], Q = [ab * (this.key === 'moreno' || this.key === 'branco' ? 0.44 : 0.78), m[1] * 0.42, this.expA.riso * (1 - ab * 0.35), m[2] * 0.95, Math.max(m[3] * 0.85, this.expA.aperta * (1 - Math.min(1, ab * 3))), m[4] * 0.5, this.expA.cenho, this.expA.sobe + this.en * 0.16, cl(bl + 0.06, 0, 1), cl((ty - this.yaw + this.sx) / 0.35, -1.1, 1.1), cl((-(tp - this.pit) + this.sy) / 0.3, -1, 0.9)]; const kk = [30, 26, 12, 24, 30, 22, 9, 9, 60, 24, 24]; for (let i = 0; i < I.length; i++) I[i] += (Q[i] - I[i]) * ex(kk[i], dt); }
    }
  }
  // side is mirrored for the other hand; p: [side, height, forward] from the feet; d: fingers; n: palm; f: curl
  const GEST = {
    explica: { p: [0.27, 1.13, 0.36], polo: [0.7, -0.7, -0.3], d: [0.12, 0.12, 1], n: [-0.45, 0.85, 0.1], f: 0.2 },
    aberta: { p: [0.36, 1.08, 0.32], polo: [0.8, -0.7, -0.4], d: [0.4, 0.15, 1], n: [-0.2, 1, 0.1], f: 0.12 },
    ombros: { p: [0.4, 1.12, 0.24], polo: [0.6, -1, -0.4], d: [0.55, 0.2, 0.8], n: [0, 1, 0.2], f: 0.12, omb: 1 },
    peito: { p: [0.02, 1.32, 0.17], polo: [1, -0.5, 0.1], d: [-0.9, 0.25, 0.1], n: [0, 0.05, -1], f: 0.15 },
    nuca: { p: [0.1, 1.58, -0.1], polo: [1, 0.4, 0.35], d: [-0.8, 0.35, -0.5], n: [-0.2, -0.1, 1], f: 0.35 },
    calma: { p: [0.24, 1.2, 0.42], polo: [0.8, -0.6, -0.2], d: [0.05, 0.75, 0.65], n: [0, -0.5, 1], f: 0.08 },
    polegar: { p: [0.3, 1.2, 0.2], polo: [0.9, -0.6, 0], d: [0.75, 0.2, 0.4], n: [-0.3, 0.6, -0.4], f: 0.85 },
    aponta: { p: [0.2, 1.3, 0.6], polo: [0.8, -0.6, -0.1], d: [0, 0, 1], n: [-0.6, -0.7, 0], f: 0.9, ap: 1 },
    numero: { p: [0.2, 1.3, 0.34], polo: [0.8, -0.8, -0.1], d: [-0.05, 0.95, 0.25], n: [0, -0.2, 1], f: 0.3 },
    boca: { p: [0.03, 1.5, 0.17], polo: [0.7, -0.7, 0.4], d: [-0.5, 0.8, -0.2], n: [-0.3, 0, -1], f: 0.4 },
    tchau: { p: [0.36, 1.52, 0.2], polo: [0.8, -0.6, 0], d: [0.1, 1, 0.1], n: [0, 0, 1], f: 0.1 },
    dentro: { p: [-0.1, 1.27, 0.14], polo: [1, -0.4, 0.3], d: [-0.85, -0.25, -0.15], n: [0, 0.05, -1], f: 0.35 },
  };
  A.Ator = Ator; A.GEST = GEST;

  // ================================================================ props
  const paleta = () => { const c = G.cv(512, 384), g = c.getContext('2d'); g.fillStyle = '#17181b'; g.fillRect(0, 0, 512, 384); for (let i = 0; i < 26000; i++) { const v = 14 + Math.random() * 26; g.fillStyle = `rgba(${v},${v},${v + 3},.5)`; g.fillRect(Math.random() * 512, Math.random() * 384, 2, 1); } g.strokeStyle = '#33353b'; g.lineWidth = 3; g.setLineDash([9, 6]); g.strokeRect(16, 60, 480, 308); g.setLineDash([]); g.fillStyle = '#26282d'; g.fillRect(0, 26, 512, 22); g.strokeStyle = '#8d9096'; g.lineWidth = 4; g.beginPath(); for (let x = 0; x < 512; x += 7) { g.moveTo(x, 32); g.lineTo(x + 3, 42); } g.stroke(); g.fillStyle = 'rgba(190,196,204,.17)'; g.fillRect(150, 130, 212, 130); g.strokeStyle = 'rgba(210,214,220,.32)'; g.lineWidth = 2; g.strokeRect(150, 130, 212, 130); g.fillStyle = '#d9d4c4'; g.fillRect(166, 146, 180, 98); g.fillStyle = '#33342f'; g.font = '700 25px "Barlow Condensed",sans-serif'; g.fillText('ADMINISTRAÇÃO', 178, 180); g.fillStyle = '#7b7a70'; g.fillRect(178, 196, 150, 4); g.fillRect(178, 210, 120, 4); g.fillRect(178, 224, 138, 4); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; };
  // black pouch with a yellow seal on the zip. Origin = the handle (grip), hangs along -y, front = +z
  let mal = null; A.malote = () => {
    if (mal) return mal; const g = new T.Group(), W = 0.36, H = 0.27, D = 0.075, b = new T.BoxGeometry(W, H, D, 14, 11, 4), p = b.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (W / 2), y = p.getY(i) / (H / 2), z = Math.sign(p.getZ(i)), k = (1 - x * x) * (1 - y * y); p.setZ(i, z * (0.012 + 0.032 * Math.pow(Math.max(0, k), 0.42) + Math.sin(x * 5 + y * 3) * 0.0022 * k) * Math.min(1, Math.abs(p.getZ(i)) / (D / 2) + 0.2)); p.setX(i, p.getX(i) * (1 - 0.03 * (1 - y * y))); p.setY(i, p.getY(i) - 0.006 * (1 - x * x) * (y > 0 ? 1 : 0)); } b.computeVertexNormals();
    const nylon = new T.MeshStandardMaterial({ map: paleta(), roughness: 0.74, metalness: 0.02 }), corpo = new T.Mesh(b, nylon); corpo.position.y = -0.085 - H / 2 + 0.03; corpo.castShadow = true; g.add(corpo);
    const al = new T.Mesh(new T.TorusGeometry(0.058, 0.0085, 8, 22, PI), new T.MeshStandardMaterial({ color: '#101113', roughness: 0.7 })); al.scale.set(1, 0.95, 1.5); al.position.y = -0.058; g.add(al);
    const am = new T.MeshStandardMaterial({ color: '#f2b90c', roughness: 0.38, emissive: '#5a4000', emissiveIntensity: 0.35 }), L = (A.lacre = new T.Group()), pl = new T.Mesh(new T.BoxGeometry(0.036, 0.062, 0.006), am), an = new T.Mesh(new T.TorusGeometry(0.015, 0.0034, 8, 20), am), cb = new T.Mesh(new T.BoxGeometry(0.024, 0.014, 0.013), am), ln = new T.Mesh(new T.BoxGeometry(0.026, 0.004, 0.0068), new T.MeshStandardMaterial({ color: '#4a3300', roughness: 0.6 })); pl.position.y = -0.058; an.position.y = -0.004; cb.position.y = -0.021; ln.position.y = -0.052; const l2 = ln.clone(); l2.position.y = -0.064; L.add(ln, l2); L.add(pl, an, cb); L.position.set(0.122, -0.078, 0.046); L.rotation.set(-0.1, 0, 0.14); g.add(L); g.visible = false; g.name = 'malote'; G.scene.add(g); G.noReflect && G.noReflect.push(g); return (mal = g);
  };
  A.envelope = () => { const c = G.cv(256, 128), x = c.getContext('2d'); x.fillStyle = '#e4d8bd'; x.fillRect(0, 0, 256, 128); x.strokeStyle = 'rgba(120,100,60,.55)'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, 0); x.lineTo(128, 62); x.lineTo(256, 0); x.stroke(); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; const g = new T.Group(), e = new T.Mesh(new T.BoxGeometry(0.19, 0.095, 0.011), new T.MeshStandardMaterial({ map: t, roughness: 0.85 })), n = new T.Mesh(new T.BoxGeometry(0.17, 0.08, 0.007), new T.MeshStandardMaterial({ color: '#7fae8e', roughness: 0.8 })); n.position.y = 0.014; e.castShadow = true; g.add(e, n); g.visible = false; G.scene.add(g); G.noReflect && G.noReflect.push(g); return g; };
  // glues a prop to a hand. o: {off:[x,y,z] in the hand frame (u thumb side, f fingers, n palm), gira: heading or null = hangs}
  A.naMao = (g, at, l, o = {}) => { const S = l === 'L' ? 'Left' : 'Right', B = at.B, h = wp(B[S + 'Hand'], V()), m = wp(B[S + 'HandMiddle1'], V()), f = m.clone().sub(h).normalize(), u = wp(B[S + 'HandIndex1'], V()).sub(wp(B[S + 'HandPinky1'], V())).normalize(), n = S === 'Right' ? u.clone().cross(f) : f.clone().cross(u), p = m.clone().addScaledVector(n, o.n != null ? o.n : 0.028).addScaledVector(f, o.f != null ? o.f : 0.012); g.visible = true; if (o.pende) { const a = Math.atan2(u.x, u.z), yaw = o.yaw != null ? o.yaw : a + PI / 2; g.position.copy(p); g.userData.y0 = g.userData.y0 == null || o.yaw != null ? yaw : g.userData.y0 + G.angD(g.userData.y0, yaw) * 0.2; g.rotation.set(o.rx || 0, g.userData.y0, 0, 'YXZ'); } else { g.position.copy(p).addScaledVector(f, o.avante || 0); g.quaternion.setFromRotationMatrix(m1.makeBasis(f, u.clone().addScaledVector(f, -u.dot(f)).normalize(), f.clone().cross(u).normalize())); } g.updateMatrixWorld(true); return p; };

  // ================================================================ the boot of Ravi's car: lid cut out of the same body, on a hinge
  const Mala = (A.Mala = { v: null, k: 0, g: null }); const REG = { z: -1.45, y: 0.94, meia: 0.68, luz: 0.43, tr: -2.14, baixo: 0.62 };
  function regMat(base, modo, vidro) { const m = base.clone(); m.side = T.DoubleSide; m.onBeforeCompile = (sh) => { sh.vertexShader = 'varying vec3 vMl;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vMl = position;'); sh.fragmentShader = 'varying vec3 vMl;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  { float ax = abs(vMl.x); bool L = vMl.z < ${REG.z.toFixed(3)} && ((vMl.y > 0.885 && ax < ${REG.meia}) || (vMl.z < ${REG.tr.toFixed(2)} && vMl.y > ${REG.baixo} && ax < ${REG.luz})); if (L == ${modo > 0 ? 'true' : 'false'}) discard; }`).replace('#include <color_fragment>', '#include <color_fragment>\n  if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.012);'); if (!vidro) G.CarGeo.soloHook(sh); }; if (!vidro) m.vertexColors = false; m.customProgramCacheKey = () => 'mala' + modo + (vidro ? 'v' : ''); return m; }
  const ZERO = new T.Matrix4().makeScale(0, 0, 0), _E = new T.Euler(), _Q = new T.Quaternion(), _col = new T.Color(); let IB = null, IG = null;
  Mala.monta = (v) => {
    const I_ = G.Veh.inst || {}; IB = I_.IB; IG = I_.IG; if (!IB) return false; const gb = v.det ? v.det.body.geometry : G.CarGeo.of(v.type, 'body');
    if (!Mala.g) { const g = (Mala.g = new T.Group()); g.matrixAutoUpdate = false; Mala.b = new T.Mesh(gb, regMat(IB.material, 1)); Mala.t = new T.Mesh(gb, regMat(IB.material, -1)); Mala.d = new T.Group(); Mala.d.position.set(0, REG.y, REG.z); Mala.t.position.set(0, -REG.y, -REG.z); Mala.d.add(Mala.t); g.add(Mala.b, Mala.d); if (IG) { Mala.vd = new T.Mesh(G.CarGeo.of(v.type, 'glass'), IG.material); g.add(Mala.vd); }
      const cz = new T.MeshStandardMaterial({ color: '#25262a', roughness: 0.95 }), bx = (w, h, d, x, y, z, m) => { const q = new T.Mesh(new T.BoxGeometry(w, h, d), m || cz); q.position.set(x, y, z); q.receiveShadow = true; g.add(q); return q; }; bx(1.34, 0.03, 0.8, 0, 0.5, -1.8); bx(1.34, 0.36, 0.03, 0, 0.67, -1.43); bx(0.03, 0.34, 0.76, 0.68, 0.67, -1.8); bx(0.03, 0.34, 0.76, -0.68, 0.67, -1.8); bx(1.34, 0.13, 0.03, 0, 0.56, -2.19); bx(0.42, 0.2, 0.26, -0.42, 0.61, -1.62, new T.MeshStandardMaterial({ color: '#4b2a24', roughness: 0.7 }));
      const pr = new T.MeshStandardMaterial({ color: '#0c0c0d', roughness: 0.8 }), fr = new T.Mesh(new T.BoxGeometry(1.2, 0.012, 0.6), pr); fr.position.set(0, -0.06, -0.38); Mala.d.add(fr); for (const m of [Mala.b, Mala.t]) m.castShadow = true; G.scene.add(g); G.noReflect && G.noReflect.push(g); }
    Mala.b.geometry = Mala.t.geometry = gb; if (Mala.vd) Mala.vd.geometry = v.det ? v.det.glass.geometry : G.CarGeo.of(v.type, 'glass'); IB.getColorAt(v.k, _col); Mala.b.material.color.copy(_col); Mala.t.material.color.copy(_col); Mala.v = v; Mala.k = 0; return true;
  };
  Mala.passo = () => { const v = Mala.v; if (!v || !Mala.g) return; Mala.g.visible = true; _E.set(v.pitch || 0, v.h, v.roll || 0, 'YXZ'); _Q.setFromEuler(_E); Mala.g.matrix.compose(v1.set(v.x, v.y, v.z), _Q, v2.set(v.sc[0], v.sc[1], v.sc[2])); Mala.g.matrixWorldNeedsUpdate = true; Mala.d.rotation.x = 1.22 * Mala.k; Mala.g.updateMatrixWorld(true); IB.setMatrixAt(v.k, ZERO); IB.instanceMatrix.needsUpdate = true; if (IG) { IG.setMatrixAt(v.k, ZERO); IG.instanceMatrix.needsUpdate = true; } };
  Mala.ponto = (x, y, z, v = V()) => v.set(x, y, z).applyMatrix4(Mala.g.matrix); Mala.borda = (x = 0, v = V()) => { Mala.d.updateMatrixWorld(true); return v.set(x, -0.03, -0.8).applyMatrix4(Mala.d.matrixWorld); };
  Mala.desmonta = () => { Mala.v = null; if (Mala.g) Mala.g.visible = false; };

  // ================================================================ a scene: runs a script written with await, on real time, can be skipped
  const PULOU = { pulou: 1 };
  class Cena {
    constructor() { this.at = []; this.t = 0; this.esp = []; this.cp = V(); this.cl = V(); this.anc = null; this.fov = 40; this.tremor = 0.5; this.cada = []; this.fim_ = false; }
    ator(...a) { this.at.push(...a); return a[0]; }
    async roda(roteiro, fim, o = {}) {
      this.o = o; A.cena = this; document.body.classList.add('cena'); bar.classList.add('on'); this.ult = performance.now(); const h0 = G.inputHook; this.hk = G.inputHook = (i) => { if (h0) h0(i); if (A.cena !== this) return; i.mx = i.my = 0; i.thr = i.steer = 0; i.hb = i.nitro = i.horn = false; i.camDX = i.camDY = 0; if (i.b) for (const k in i.b) i.b[k] = 0; i.act = false; }; const ov = (this.ov = (dt) => { if (A.cena !== this) { if (G.camOverride === ov) G.camOverride = null; return false; } this.quadro(); return true; }); G.camOverride = ov; let av = 0;
      const tq = (e) => { e.preventDefault(); e.stopPropagation(); const t = performance.now(); if (t - av < 3000 && t - av > 250) { this.pula(); return; } if (t - av >= 3000) { av = t; bar.firstChild.classList.add('on'); setTimeout(() => bar.firstChild.classList.remove('on'), 2700); } }; bar.addEventListener('pointerdown', tq);
      let pulou = false; try { await roteiro(this); } catch (e) { if (e !== PULOU) { this.error = e; console.error('[cena]', e.stack || e); } pulou = true; }
      bar.removeEventListener('pointerdown', tq); bar.firstChild.classList.remove('on'); A.para(); if (pulou || o.escurece) { fade(1); await espera(380); } await fim(pulou); A.cena = null; if (G.camOverride === ov) G.camOverride = null; if (G.inputHook === this.hk) G.inputHook = h0; G.cam.init = 0; bar.classList.remove('on'); document.body.classList.remove('cena'); fade(0); return pulou;
    }
    pula() { this.fim_ = true; const L = this.esp; this.esp = []; for (const q of L) q.no(PULOU); }
    ate(f, lim = 20) { const p = new Promise((ok, no) => { if (this.fim_) return no(PULOU); this.esp.push({ f, ok, no, t: this.t + lim }); }); p.catch(() => {}); return p; }
    s(seg_) { const t = this.t + seg_; return this.ate(() => this.t >= t, seg_ + 5); }
    // says a line; resolves when it ends. o: {cedo: s earlier}
    diz(id, o) { const p = this.diz_(id, o); p.catch(() => {}); return p; }
    async diz_(id, o = {}) { if (this.fim_) throw PULOU; const a = this.at.find((q) => q.nome === (F_(id) || [])[0]); A.fala(id, { vol: 1.55, telefone: o.telefone, sala: o.sala, pan: () => (a ? this.panDe(a) : 0) }); const D = (F_(id) || [0, 0, 1])[2] - (o.cedo || 0), t0 = this.t; await this.ate(() => { const f = atual; return !f || f.id !== id || (f.t || 0) >= D || this.t - t0 > D + 3; }, D + 6); }
    panDe(a) { v1.copy(a.cab(v2)).project(G.camera); return cl(v1.x * 0.35, -0.4, 0.4); }
    quadro() {
      const n = performance.now(); let dt = Math.min(0.2, Math.max(0.001, (n - this.ult) / 1000)); this.ult = n; dt *= A.vel_ || 1; this.t += dt; A.falando(); if (atual && atual.p && atual.o.pan) atual.p.pan.value = atual.o.pan();
      for (const f of this.cada) f(dt, this.t); for (const a of this.at) a.passo(dt); Mala.passo(); for (const f of this.depois || []) f(dt, this.t);
      const c = G.camera; if (this.pl) { this.tp += dt; this.pl(this.tp, dt); this.o.ajustaCamera?.(this.cl,this.cp); const t = this.t, k = this.tremor * 0.0042; c.position.copy(this.cp); c.position.x += ruido(t * 0.9, 1) * k * 1.6; c.position.y += ruido(t * 0.8, 2) * k * 1.6; v3.copy(this.cl); const d = v3.distanceTo(this.cp); v3.x += ruido(t * 0.75, 3) * k * d; v3.y += ruido(t * 0.85, 4) * k * d; c.lookAt(v3); if (Math.abs(c.fov - this.fov) > 0.02) { c.fov = this.fov; c.updateProjectionMatrix(); } }
      const P = G.Player; if (P && P.c && !this.mostraP) P.c.root.visible = false; const z = this.o.zona; if (z && G.People.peds) for (const p of G.People.peds) if (p.c.root.visible && Math.hypot(p.x - z[0], p.z - z[1]) < z[2]) p.c.root.visible = false; if (this.o.some) for (const q of this.o.some()) if (q) q.visible = false;
      for (const q of this.esp.slice()) if (q.f() || this.t > q.t) { const i = this.esp.indexOf(q); if (i >= 0) this.esp.splice(i, 1); q.ok(); }
    }
    // ---- cameras. Every one is a cut; the anchor follows heads softly, like an operator would
    plano(f, fov, o = {}) { this.pl = f; this.tp = 0; this.fov = fov; this.anc = null; this.tremor = o.tremor != null ? o.tremor : 0.5; }
    segue(v, dt, r = 3.2) { this.anc = this.anc || v.clone(); this.anc.lerp(v, ex(r, dt)); return this.anc; }
    // head and shoulders. ang: degrees off his nose (+ = to his left), d: metres, lx: moves the face aside (m)
    close(a, { ang = 22, d = 1.05, alt = 0.02, fov = 30, lx = 0, ly = -0.03, base = null, vai = -0.05 } = {}) { const h0 = base != null ? base : a.h + a.yaw * 0.4, H = h0 + ang * PI / 180; this.plano((t, dt) => { const c = this.segue(a.cab(v4).clone(), dt), D = d + vai * Math.min(1, t / 6); this.cp.set(c.x + Math.sin(H) * D, c.y + alt, c.z + Math.cos(H) * D); const rx = -Math.cos(H), rz = Math.sin(H); this.cl.set(c.x + rx * -lx, c.y + ly, c.z + rz * -lx); }, fov); }
    // over the shoulder of b, looking at a. lado +1 = over b's left shoulder
    ombro(a, b, { lado = 1, atras = 0.62, fora = 0.34, alt = 0.1, fov = 32, ly = -0.06, k = 0.0 } = {}) { this.plano((t, dt) => { const A_ = this.segue(a.cab(v4).clone(), dt); if (!this.b0) this.b0 = b.cab(V()); const B_ = b.cab(V()); this.bs = t < dt * 1.5 || !this.bs ? B_ : this.bs.lerp(B_, ex(2.5, dt)); const dx = A_.x - this.bs.x, dz = A_.z - this.bs.z, l = Math.hypot(dx, dz) || 1, fx = dx / l, fz = dz / l, sx = fz * lado, sz = -fx * lado; this.cp.set(this.bs.x - fx * atras + sx * fora, this.bs.y + alt, this.bs.z - fz * atras + sz * fora); this.cl.set(A_.x - sx * k, A_.y + ly, A_.z - sz * k); }, fov); }
    // from p0 to p1, looking from l0 to l1 (points or actors)
    linha(p0, p1, l0, l1, dur, fov, o) { const pt = (q, v) => (q.cab ? q.cab(v).add(v6.set(0, o && o.ly || -0.12, 0)) : v.copy(q)), P0 = p0.clone(), P1 = (p1 || p0).clone(); this.plano((t, dt) => { const k = seg(t, 0, dur || 1); this.cp.lerpVectors(P0, P1, k); const a = pt(l0, V()), b = l1 ? pt(l1, V()) : a; this.cl.copy(this.segue(a.lerp(b, l1 ? k : 0), dt, 5)); }, fov, o); }
  }
  A.Cena = Cena; A.PULOU = PULOU;
  const fade = (A.fade = (k) => { const f = document.getElementById('fade'); if (f) f.style.opacity = k; });
  A.p = (x, y, z) => V(x, G.standY(x, z, G.ground(x, z) + 1) + y, z);
})();

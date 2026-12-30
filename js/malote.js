// ============================================================================
// SOLMAR CITY — malote.js
// Chapter 1, mission 1: "O MALOTE". Ravi and Theo drive to Posto Leste, get a pouch from Dênis, take it to Cassino Dourado
// and hand it to Valter. Two live scenes (ato.js), the talk in the car spread along the way, GPS, checkpoint, reward once.
// historia.js owns the chapter (car, companion, failing); this file owns everything from the first drive on.
// API: G.Historia.M = { comeca, parte, passo, para, limpa, refaz, fase, cena1, cena2 }
// ============================================================================
(function () {
  'use strict';
  const G = window.G, T = G.T, PI = Math.PI, H = G.Historia, A = G.Ato, _ = H._, cl = G.clamp, lerp = A.lerp, seg = A.seg, M = (H.M = { fase: 0 }), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), P_ = () => G.Player;
  const POSTO = { x: 743.4, z: 167.9, raio: 9, D: [742.0, 160.98], T: [741.72, 161.93], R: [742.52, 162.2] }, CAS = { x: 449.95, z: 829.2, h: PI + 0.25, raio: 9 };

  // ================================================================ talk in the car
  const PAUSA = { 2: 0.12, 3: 0.2, 4: 0.3, 5: 0.12, 7: 0.7, 8: 0.1, 9: 0.12, 10: 0.45, 11: 0.35, 13: 0.4, 29: 0.25, 30: 0.4, 31: 0.3, 32: 0.35, 33: 0.25, 35: 0.35, 36: 1.1, 37: 0.35, 38: 0.12, 39: 0.4, 41: 0.6, 42: 0.25, 43: 0.15, 44: 0.8, 45: 0.35 };
  const R = (M.papo = { fila: [], f: 0, gap: 0, feitas: new Set(), blocos: new Set(), quieto: 0 });
  R.poe = (n, ids, corta) => { if (R.blocos.has(n)) return; R.blocos.add(n); if (corta) R.fila.length = 0; R.fila.push(...ids.filter((i) => !R.feitas.has(i))); if (!R.f) R.gap = Math.max(R.gap, 0.3); };
  R.zera = () => { R.fila.length = 0; R.f = 0; R.gap = 0; R.quieto = 0; R.feitas.clear(); R.blocos.clear(); };
  // where each brother sits, as heard from the camera
  const pan = (q) => () => { const v = H.carro, y = G.cam.yaw; if (!v) return 0; return (q === 'R' ? 1 : -1) * 0.3 * (Math.cos(v.h) * -Math.cos(y) - Math.sin(v.h) * Math.sin(y)); };
  R.passo = (dt, pode) => {
    const f = A.falando(); if (f && f.p && f.o.pan) f.p.pan.value = f.o.pan();
    if (R.f) { if (!f || f.id !== R.f) { R.f = 0; R.quieto = 0; R.gap = PAUSA[R.fila[0]] || 0.35; } else if (!pode) { if (f.t < f.dur * 0.6) { R.fila.unshift(R.f); R.feitas.delete(R.f); } A.para(true); R.f = 0; R.gap = 0.9; } return; }
    R.quieto += dt; if (!pode || !R.fila.length) return; R.gap -= dt; if (R.gap > 0) return; const id = R.fila.shift(), q = (window.FALAS1[id] || [])[0]; R.feitas.add(id); R.f = id; if (!A.fala(id, { carro: true, vol: 1.5, pan: pan(q) })) R.f = 0;
  };
  // inside the car: traffic muffled, engine under the voices
  let filtro = null, mixT = 0; const cabine = (on, dt) => { if ((mixT -= dt) > 0) return; mixT = 0.2; const B = G.buses, ac = G.AC, C = G.CFG || {}; if (!B || !ac) return; if (on && !filtro && B.comp) try { filtro = ac.createBiquadFilter(); filtro.type = 'lowpass'; filtro.frequency.value = 20000; B.amb.disconnect(); B.amb.connect(filtro); filtro.connect(B.comp); } catch (e) { filtro = null; } if (G.Som) G.Som.cabine = on ? 1 : 0; if (filtro) filtro.frequency.setTargetAtTime(on ? 1150 : 20000, ac.currentTime, 0.25); const fala = !!(on && R.f); if (on || M.mix) { B.engine.gain.setTargetAtTime((C.vEng != null ? C.vEng : 1) * (fala ? 0.5 : on ? 0.8 : 1), ac.currentTime, 0.18); M.mix = on; } };

  // ================================================================ people of the mission
  const verde = (m) => { // Dênis wears a green shirt: only the blue cloth between belt and collar changes
    const n = m.clone(), was = m.onBeforeCompile; n.onBeforeCompile = (sh, r) => { if (was) was(sh, r); sh.vertexShader = 'varying float vAl;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAl = position.y;'); const f = 'vec3 vd(vec3 c){ float l = dot(c, vec3(0.25, 0.6, 0.15)); float k = smoothstep(0.80, 0.83, vAl) * (1.0 - smoothstep(1.60, 1.63, vAl)) * smoothstep(1.03, 1.22, c.b / max(c.r, 0.002)) * mix(smoothstep(0.05, 0.11, l), 1.0, smoothstep(0.97, 1.0, vAl)); return mix(c, l * vec3(0.40, 1.02, 0.42) * 0.82, k); }\n'; sh.fragmentShader = 'varying float vAl;\n' + f + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = vd(diffuseColor.rgb);').replace('#include <emissivemap_fragment>', '#ifdef USE_EMISSIVEMAP\n totalEmissiveRadiance *= vd(texture2D(emissiveMap, vUv).rgb);\n#endif'); }; n.customProgramCacheKey = () => 'denis-verde'; return n;
  };
  async function figura(body, nome, key) { await G.Bodies.load(body).p; const c = G.People.makeChar('man', 0, { body }); const L = G.Bodies.chars, i = L.indexOf(c); if (i >= 0) L.splice(i, 1); c.meshes.forEach((m) => (m.castShadow = true)); c.root.visible = false; const a = new A.Ator(c, nome, key); a.on = false; return a; }
  let El = null; const elenco = () => El || (El = (async () => { const E = {}; const par = await _.elenco('moreno', 'Ravi'); par.st = 'some'; E.R = new A.Ator(par.c, 'R', 'moreno'); E.T = new A.Ator(H.theo.c, 'T', 'branco'); E.D = await figura('m08', 'D', 'm08'); for (const m of E.D.c.meshes) if (m.isSkinnedMesh) m.material = verde(m.material); E.V = await figura('terno1', 'V', 'terno1'); E.P = await figura('pm1', 'P', null); A.malote(); E.e1 = A.envelope(); E.e2 = A.envelope(); E.R.on = E.T.on = false; return (M.E = E); })().catch((e) => { console.error('[elenco]', e.stack || e); El = null; throw e; }));

  // ================================================================ the car: stop, park on the mark, clear the place
  const freia = (v) => { v.vx = v.vz = v.vf = 0; v.spin = 0; };
  const estaciona = (v, x, z, h) => { v.x = x; v.z = z; v.h = v.lastH = h; v.pitch = v.roll = 0; G.Veh.settle(v); };
  const limpaVaga = (v, x, z, r) => { for (const q of G.Veh.list) if (q !== v && !q.hidden && q.mode !== 'player' && Math.hypot(q.x - x, q.z - z) < r && !q.keep && !q.frota && !q.meu) { if (q.mode === 'traffic') { q.vf = 0; try { G.Veh._placeTraffic(q, false); } catch (e) {} } else try { G.Veh._placeParked(q, false); } catch (e) {} } };
  const L2W = (v, x, z) => [v.x + Math.cos(v.h) * x + Math.sin(v.h) * z, v.z - Math.sin(v.h) * x + Math.cos(v.h) * z]; // x + = left side
  // path on foot round the parked car
  function contorna(v, a, b) {
    const W = (v.hw || 0.9) + 0.42, Z = (v.hl || 2.3) + 0.5, S = Math.sin(v.h), C = Math.cos(v.h), lo = (p) => [(p[0] - v.x) * C - (p[1] - v.z) * S, (p[0] - v.x) * S + (p[1] - v.z) * C], cruza = (p, q) => { const [x0, z0] = lo(p), [x1, z1] = lo(q); let t0 = 0, t1 = 1; for (const [o, d, m] of [[x0, x1 - x0, W - 0.14], [z0, z1 - z0, Z - 0.14]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(o) >= m) return false; } else { let u = (-m - o) / d, w = (m - o) / d; if (u > w) [u, w] = [w, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, w); } } return t1 - t0 > 0.02; };
    const N = [a, b, ...[[W, Z], [W, -Z], [-W, Z], [-W, -Z]].map(([x, z]) => L2W(v, x, z))], D = N.map(() => 1e9), B = N.map(() => -1), F = new Set(); D[0] = 0; for (;;) { let k = -1; for (let i = 0; i < N.length; i++) if (!F.has(i) && D[i] < 1e9 && (k < 0 || D[i] < D[k])) k = i; if (k < 0 || k === 1) break; F.add(k); for (let j = 1; j < N.length; j++) if (!F.has(j) && (!cruza(N[k], N[j]) || (k === 0 && D[0] === 0 && Math.abs(lo(a)[0]) < W && !cruza([N[j][0], N[j][1]], a)))) { const d = D[k] + Math.hypot(N[k][0] - N[j][0], N[k][1] - N[j][1]); if (d < D[j]) { D[j] = d; B[j] = k; } } } if (D[1] >= 1e9) return [b]; const o = []; for (let i = 1; i > 0; i = B[i]) o.unshift(N[i]); return o;
  }

  // ================================================================ stages
  const gps = (x, z, r) => { if (G.GPS) G.GPS.set(x, z, true, { fica: true, semLuz: true, raio: r }); M.tot = G.GPS ? G.GPS.falta() : 0; }, falta = () => (G.GPS && G.GPS.route ? G.GPS.falta() : 1e9), rua = (v) => { const r = G.roadAt && G.roadAt(v.x, v.z); return (r && r.d < 14 && r.o && r.o.name) || ''; };
  M.comeca = () => { M.para(); R.zera(); M.fase = 1; M.et = ''; M.segundos = 0; preparaVinheta(); setTimeout(() => { if (_.est === 'carro' && M.fase === 1) A.titulo('CAPÍTULO 1 · MISSÃO 1', 'O MALOTE', 'Vá ao Posto Leste encontrar Dênis'); }, 1500); A.rostos(); elenco().catch(() => {}); };
  M.parte = () => { // both are in the car
    M.and = 0; M.cheg = 0; if (M.fase === 1) { _.est = 'ida'; A.carrega([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]); gps(POSTO.x, POSTO.z, POSTO.raio); } else { _.est = 'volta'; A.carrega([28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45]); gps(CAS.x, CAS.z, CAS.raio); } };
  M.para = () => { A.para(); R.fila.length = 0; R.f = 0; if (A.cena) A.cena.pula(); };
  M.limpa = () => { M.para(); R.zera(); M.fase = 0; const E = M.E; if (E) { for (const k of ['R', 'T', 'D', 'V', 'P']) { E[k].on = false; if (k !== 'T') E[k].c.root.visible = false; } } if (A.Mala) A.Mala.desmonta(); if (E) { A.malote().visible = false; E.e1.visible = E.e2.visible = false; } porteiro(true); cabine(false, 9); };
  // called every frame by historia.js while driving
  M.passo = (dt, no, v, Te) => {
    const P = P_(), junto = no && Te.dentro, ida = _.est === 'ida', D = ida ? POSTO : CAS; cabine(junto, dt); R.passo(dt, junto && !M.cheg2);
    if (!no) { _.obj(P.vehicle && !P.vehicle.cj ? 'Volte para o carro do Ravi' : 'Volte para o carro'); _.luz(v.x, v.z); _.farol.scale.set(2.6, 0.75, 2.6); return; }
    if (!Te.dentro) { _.obj('Espere o Theo entrar'); if (Math.hypot(v.x - Te.x, v.z - Te.z) < 16) freia(v); return; }
    if (!G.GPS.route) gps(D.x, D.z, D.raio); const d = Math.hypot(v.x - D.x, v.z - D.z), f = falta(), vf = Math.abs(v.vf || 0); _.luz(D.x, D.z); _.farol.scale.set(4.6, 1.3, 4.6); if (vf > 3) M.and += dt;
    if (ida) { if (M.and > 1.3) R.poe('a', [1, 2, 3, 4, 5]); if (R.blocos.has('a') && !R.fila.length && !R.f && R.quieto > 6 && (/Avenida Leste/.test(rua(v)) || f < M.tot * 0.5)) R.poe('b', [6, 7, 8, 9, 10, 11]); if (R.blocos.has('a') && f < 125) R.poe('c', [12, 13], true); }
    else { if (M.and > 1.5) R.poe('d', [28, 29, 30, 31, 32, 33]); if (R.blocos.has('d') && !R.fila.length && !R.f && R.quieto > 7 && f < M.tot * 0.56) R.poe('e', [34, 35, 36, 37, 38, 39]); if (R.blocos.has('d') && f < 390) R.poe('f', [40, 41, 42, 43, 44, 45], true); }
    const proc = (G.wanted || 0) > 0; _.obj(proc && d < 60 ? 'Despiste a polícia antes de chegar' : ida ? (d < 40 ? 'Pare na marca, perto da loja' : 'Vá ao Posto Leste encontrar Dênis') : d < 40 ? 'Estacione na vaga' : 'Entregue o malote no Cassino Dourado');
    if (!proc && d < D.raio && vf < 1.6) M.cheg += dt; else if (!M.cheg2) M.cheg = 0;
    if (M.cheg > 0.35) { // parked: lets the line end before cutting to the scene
      if (!M.cheg2) { M.cheg2 = 1; R.fila.length = 0; if (G.GPS) G.GPS.clear(); } freia(v); _.obj(''); _.luz(null); const fl = A.falando(); if (!fl || M.cheg > 6) { M.cheg = M.cheg2 = 0; R.f = 0; ida ? M.cena1() : M.cena2(); } }
  };

  // ================================================================ tools for both scenes
  const PASSO_T = 1.32; const dorm = (g) => { g.visible = false; };
  // the player and Theo leave the car with the game's own animation; then the actors take over on the same spot
  async function descem(s, E, v) {
    const P = P_(), Te = H.theo; s.mostraP = true; if (P.vehicle === v) { G.carjack.sairJa ? G.carjack.sairJa() : G.onAct && G.onAct(); } await s.ate(() => !P.vehicle && !G.carjack.busy(), 5); if (P.vehicle) { const a = G.Veh.exit(v); P.exitVehicle(a); G.sfx.engine(false); } E.R.poe(P.x, P.z, P.h, P.y); E.R.c.w = { idle: 1 }; s.mostraP = false; s.ator(E.R);
    await s.ate(() => Te.st === 'pe', 5); toma(s, E, v);
  }
  const toma = (s, E, v) => { const Te = H.theo; if (Te.st !== 'pe') { const [x, z] = L2W(v, -1.6, -0.1); Te.larga(); Te.x = x; Te.z = z; Te.h = v.h; } Te.larga(); Te.st = 'some'; E.T.poe(Te.x, Te.z, Te.h); E.T.c.w = { idle: 1 }; s.ator(E.T); };
  const prontos = async (E, quem) => { for (const q of quem) { const a = E[q]; a.gest = []; a.exp = {}; a.incl = 0; a.base = 'idle'; a.olha = null; a.olhaK = null; a.acena = 0; a.fala_ = null; for (const l of 'LR') { a.mao[l].w = a.mao[l].wt = 0; a.ded[l] = 0.22; } if (a.key) await a.rosto(); } };
  const porteiro = (on) => { const OB = G.Obras28; if (!OB || !OB.gente) return; const o = OB.gente.find((q) => q.name === 'Cassino Dourado'); if (!o) return; if (on) { if (o._k) { o.k = o._k; o._k = null; } } else if (o.k) { o._k = o.k; o.k = null; } };
  const solta = (E, v, vis) => { const Te = H.theo, P = P_(); P.c.root.visible = true; for (const q of ['R', 'D', 'V', 'P']) { E[q].on = false; if (!vis || !vis.includes(q)) E[q].c.root.visible = false; } for (const q of ['R', 'T', 'D', 'V']) E[q].semRosto(); E.T.on = false; void Te; };

  // everything the scene will draw gets its shaders while the screen is still black, not in front of the player
  const aquece = (v, E) => { const L = []; try { A.Mala.monta(v); A.Mala.g.visible = true; for (const q of ['R', 'T', 'D', 'V', 'P']) L.push(E[q].c.root); L.push(A.malote(), E.e1, E.e2); const on = L.map((o) => o.visible); L.forEach((o) => (o.visible = true)); if (G.alvoTela) G.alvoTela(); G.renderer.compile(G.scene, G.camera); G.renderer.setRenderTarget(null); L.forEach((o, i) => (o.visible = on[i])); } catch (e) { console.warn('[aquece]', e.message || e); } A.Mala.desmonta(); };

  // ================================================================ scene 1: Posto Leste
  M.cena1 = async () => {
    const v = H.carro, P = P_(), Te = H.theo; _.est = 'cena'; H.solto = true; cabine(false, 9); if (G.GPS) G.GPS.clear(); _.obj(''); _.luz(null); A.fade(1); A.carrega([14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27]); await _.espera(400);
    let E; try { E = await elenco(); await prontos(E, ['R', 'T', 'D']); } catch (e) { console.error(e); return _.acaba('Não deu pra carregar a cena.'); }
    const hv = Math.abs(G.angD(v.h, PI / 2)) < PI / 2 ? PI / 2 : -PI / 2, ml = A.malote(); limpaVaga(v, POSTO.x, POSTO.z, 9); estaciona(v, POSTO.x, POSTO.z, hv); G.focus.set(v.x, v.y, v.z);
    const { R: Ra, T: Th, D: De } = E, [dx, dz] = POSTO.D, cd = () => De.cab(V()), cr = () => Ra.cab(V()), ct = () => Th.cab(V()); De.poe(dx + 0.12, dz - 0.75, 0.35); De.on = true; let posse = De, lado = 'L'; ml.visible = true;
    const c = new A.Cena(), mk = L2W(v, 0, -(v.hl + 0.62)); c.ator(De); let naMala = 0, saiMala = null;
    const pend = (a, l) => a.pega(l, { alvo: () => a.corpo2mundo([(l === 'L' ? 1 : -1) * 0.25, 0.79, 0.05], V()), dedos: V(0, -1, 0.05), palma: () => a.dir2mundo([l === 'L' ? -1 : 1, 0, 0], V()), fecha: 0.95, k: 6 }); pend(De, 'L'); De.mao.L.w = 1;
    c.depois = [() => { if (posse) A.naMao(ml, posse, lado, { pende: 1, yaw: posse.h + PI / 2 * (lado === 'L' ? 1 : -1), n: 0.022, f: 0.0 }); else if (naMala) { const a = A.Mala.ponto(0.02, 0.60, -1.78, V()), q = new T.Quaternion().setFromEuler(new T.Euler(-PI / 2, v.h, 0, 'YXZ')); const k = saiMala ? seg(c.t - saiMala.t, 0, 0.32) : 1; if (saiMala) { ml.position.lerpVectors(saiMala.p, a, k); ml.quaternion.copy(saiMala.q).slerp(q, k); } } }];
    aquece(v, E); A.fade(0);
    await c.roda(async (s) => {
      // the car, from the corner, 1.8 m high
      s.linha(A.p(749.3, 1.85, 170.8), A.p(748.3, 1.75, 170.3), V(743.3, v.y + 0.95, 166.6), null, 7, 46); await s.s(0.7);
      De.olha = () => V(v.x, v.y + 1.2, v.z); const sai = descem(s, E, v); sai.catch(() => {}); await s.ate(() => Ra.on, 6); Ra.olha = cd; Ra.anda(contorna(v, [Ra.x, Ra.z], POSTO.R), PI, PASSO_T); await sai; Th.olha = cd; Th.anda(contorna(v, [Th.x, Th.z], POSTO.T), PI, 1.5);
      // Dênis sees them coming
      De.exp = { riso: 0.75, sobe: 0.35 }; De.olha = ct; De.hf = 0.0; s.close(De, { ang: 24, d: 1.75, fov: 34, alt: -0.05, ly: -0.12, base: 0.0 }); De.gesto('aberta', 2.6, 'R'); const f14 = s.diz(14, { cedo: 0.5 }); await s.s(2.4); De.anda([[dx, dz]], -0.05, 0.9); await f14;
      Th.exp = { riso: 0.85, sobe: 0.2 }; s.ombro(Th, De, { lado: 1, atras: 0.75, fora: 0.42, fov: 40, k: -0.3 }); await s.s(0.25); const f15 = s.diz(15); await s.s(1.2); Th.gesto('aberta', 1.5, 'L'); await f15; await s.ate(() => !Th.cam_ && !Ra.cam_, 6);
      // the greeting: hands meet halfway
      const meio = () => V(lerp(De.x, Th.x, 0.5) - 0.02, De.y + 1.15, lerp(De.z, Th.z, 0.5)); s.linha(A.p(dx + 2.5, 1.45, dz + 1.15), A.p(dx + 2.25, 1.45, dz + 1.05), V(dx - 0.12, De.y + 1.3, dz + 0.55), null, 4, 36); De.pega('R', { alvo: meio, dedos: () => De.dir2mundo([0.12, 0.05, 1], V()), palma: () => De.dir2mundo([1, 0.1, 0], V()), fecha: 0.5, k: 7 }); Th.pega('R', { alvo: meio, dedos: () => Th.dir2mundo([0.12, 0.05, 1], V()), palma: () => Th.dir2mundo([1, 0.1, 0], V()), fecha: 0.5, k: 7 }); De.incl = 0.1; Th.incl = 0.1;
      const f16 = s.diz(16); await s.s(1.15); De.larga('R'); Th.larga('R'); De.incl = Th.incl = 0; De.olha = cr; De.exp = { riso: 0.35, sobe: 0.3 }; De.gesto('aponta', 0.8, 'R'); await f16;
      Th.olha = cr; Th.exp = { riso: 0.6 }; s.linha(A.p(dx + 1.55, 1.62, dz - 0.35), A.p(dx + 1.45, 1.62, dz - 0.25), V((POSTO.T[0] + POSTO.R[0]) / 2 + 0.05, Th.y + 1.54, 162.2), null, 4, 33); Th.pega('R', { alvo: () => Ra.B.LeftArm.getWorldPosition(V()).add(V(0.02, 0.06, 0.04)), dedos: () => Th.dir2mundo([-1, 0.1, 0.25], V()), palma: V(0, -1, 0), fecha: 0.3, k: 6 }); const f17 = s.diz(17); await s.s(1.3); Th.olha = cd; await f17; Th.larga('R');
      Ra.exp = { riso: 0.18 }; s.close(Ra, { ang: -20, d: 1.05, fov: 32, base: PI }); Ra.acena = 0.7; await s.s(0.15); await s.diz(18); Ra.exp = { cenho: 0.2 };
      // the job
      De.exp = { cenho: 0.12, sobe: 0.15 }; De.olha = ct; s.ombro(De, Ra, { lado: -1, atras: 0.7, fora: 0.36, fov: 33, k: 0.1 }); const f19 = s.diz(19); De.incl = 0.13; await s.s(1.0); De.pega('L', { alvo: () => De.corpo2mundo([0.16, 1.33, 0.4], V()), dedos: () => De.dir2mundo([-0.4, -0.35, 0.8], V()), palma: () => De.dir2mundo([-0.5, 0, 0.8], V()), fecha: 0.95, k: 5 }); De.olha = cr; await s.s(1.9); Ra.base = 'foldArms'; pend(De, 'L'); s.close(Ra, { ang: -26, d: 1.15, fov: 32, base: PI }); Ra.exp = { cenho: 0.45 }; Ra.olha = () => (s.t % 5 < 2.2 ? De.palma('L') : cd()); await s.s(2.3); s.close(De, { ang: 18, d: 1.1, fov: 32, base: 0 }); De.olha = ct; De.gesto('numero', 1.6, 'R'); await f19; De.incl = 0;
      await s.s(0.35); Ra.olha = cd; s.close(Ra, { ang: -17, d: 0.98, fov: 31, base: PI }); Ra.exp = { cenho: 0.55, sobe: 0.1 }; await s.diz(20); await s.s(0.25);
      De.exp = { cenho: 0.35 }; De.olha = cr; s.close(De, { ang: 24, d: 1.25, fov: 33, base: 0.0 }); const f21 = s.diz(21); await s.s(0.9); De.gesto('calma', 1.2, 'R'); await s.s(2.0); Th.exp = { riso: 0.5, sobe: 0.75 }; Th.olha = cr; s.close(Th, { ang: -20, d: 1.1, fov: 32, base: PI }); await s.s(1.5); De.gesto('ombros', 1.1, 'R'); De.exp = { riso: 0.2, sobe: 0.3 }; s.close(De, { ang: 20, d: 1.12, fov: 32, base: 0 }); await f21;
      s.linha(A.p(dx + 1.5, 1.62, dz - 0.3), A.p(dx + 1.4, 1.6, dz - 0.2), V(742.1, Th.y + 1.55, 162.2), null, 4, 31); Th.exp = { riso: 0.85, sobe: 0.35 }; Th.olha = cr; Ra.olha = ct; Th.gesto('aberta', 1.5, 'L'); await s.diz(22, { cedo: 0.1 });
      Ra.exp = { cenho: 0.5 }; Ra.olha = cd; await s.s(0.4); s.ombro(Ra, De, { lado: 1, atras: 0.66, fora: 0.36, fov: 31, k: -0.05 }); const f23 = s.diz(23); await s.s(1.6); Ra.base = 'idle'; Ra.gesto('polegar', 1.3, 'R'); await f23;
      De.exp = { riso: 0.65, sobe: 0.35 }; De.olha = cr; s.close(De, { ang: 21, d: 1.12, fov: 32, base: 0 }); const f24 = s.diz(24); De.gesto('calma', 1.3, 'R'); await s.s(2.6); De.olha = ct; s.ombro(De, Th, { lado: -1, atras: 0.7, fora: 0.4, fov: 36, ly: -0.16, k: -0.05 }); await s.s(0.9);
      // hand to hand, close
      const enc = () => V(lerp(De.x, Th.x, 0.5) + 0.17, De.y + 1.1, lerp(De.z, Th.z, 0.5)); De.pega('L', { alvo: () => enc().add(V(0.035, 0, -0.03)), dedos: () => De.dir2mundo([-0.15, -0.45, 0.85], V()), palma: () => De.dir2mundo([-1, 0, 0], V()), fecha: 0.95, k: 4.5 }); De.incl = 0.12; await f24;
      Th.olha = () => ml.position; De.olha = () => ml.position; Th.pega('R', { alvo: () => enc().add(V(-0.035, 0.0, 0.035)), dedos: () => Th.dir2mundo([-0.15, -0.45, 0.85], V()), palma: () => Th.dir2mundo([1, 0, 0], V()), fecha: 0.35, k: 4 }); s.linha(V(dx + 1.2, De.y + 1.2, dz + 0.8), V(dx + 1.08, De.y + 1.17, dz + 0.76), V(dx + 0.02, De.y + 1.03, dz + 0.48), null, 3, 36, { tremor: 0.35 }); await s.s(0.95); Th.ded.R = 0.95; await s.s(0.4); posse = Th; lado = 'R'; De.ded.L = 0.12; await s.s(0.25); De.larga('L', 4); De.incl = 0; await s.s(0.55);
      // off to the car; Dênis is already on the phone, Ravi looks at him a second longer
      pend(Th, 'R'); Th.olha = null; De.olha = cr; De.exp = { sobe: 0.2 }; { const pre = mk[0] > 743 ? [[741.75, 163.2], [743.2, 164.7]] : [[741.2, 163.4]]; Th.anda([...pre, ...contorna(v, pre[pre.length - 1], mk)], v.h, 1.5); } s.close(Ra, { ang: -28, d: 1.3, fov: 33, base: PI, vai: -0.12 }); Ra.exp = { cenho: 0.5, aperta: 0.35 }; await s.s(1.15); De.base = 'phoneIdle'; De.hf = -1.1; De.olha = null; Ra.olha = null; const [rx, rz] = L2W(v, 1.55, 0.15); Ra.anda(contorna(v, [Ra.x, Ra.z], [rx, rz]), v.h - 2.2 * 0 + PI * 0.0 + Math.PI, PASSO_T);
      { const q = L2W(v, 2.5, -4.3), q2 = L2W(v, 2.1, -4.0); s.linha(A.p(q[0], 1.45, q[1]), A.p(q2[0], 1.42, q2[1]), V(mk[0], v.y + 1.02, mk[1]), null, 7, 42); }
      await s.ate(() => !Th.andando, 9); A.Mala.monta(v); const B_ = () => A.Mala.borda(0.18); Th.pega('L', { alvo: B_, dedos: () => V(Math.sin(v.h), 0.15, Math.cos(v.h)), palma: V(0, 1, 0), fecha: 0.35, k: 7, vel: 22 }); Th.incl = 0.16; Th.olha = B_; await s.s(0.55); G.sfx.play('abre', 0.8);
      const abre = async (a, b, d) => { const t0 = s.t; const f = () => { A.Mala.k = lerp(a, b, b > a ? seg(s.t, t0, t0 + d) : Math.pow(cl((s.t - t0) / d, 0, 1), 1.9)); }; s.cada.push(f); await s.s(d); s.cada = s.cada.filter((q) => q !== f); A.Mala.k = b; }; await abre(0, 1, 0.85);
      Th.olha = () => ml.position; Th.incl = 0.42; Th.pega('R', { alvo: () => A.Mala.ponto(-0.06, 0.86, -1.95), dedos: () => V(Math.sin(v.h) * 0.8, -0.6, Math.cos(v.h) * 0.8), palma: () => V(Math.cos(v.h), 0, -Math.sin(v.h)), fecha: 0.95, k: 4.5 }); await s.s(0.9); saiMala = { t: s.t, p: ml.position.clone(), q: ml.quaternion.clone() }; posse = null; naMala = 1; Th.ded.R = 0.1; await s.s(0.35);
      Th.incl = 0.12; Th.olha = B_; Th.pega('R', { alvo: () => A.Mala.borda(-0.2), dedos: () => V(Math.sin(v.h), 0.3, Math.cos(v.h)), palma: V(0, -1, 0), fecha: 0.15, k: 6, vel: 22 }); await s.s(0.55); await abre(1, 0, 0.42); G.sfx.play('door', 1.05); dorm(ml); naMala = 0; Th.incl = 0; await s.s(0.18); A.Mala.desmonta();
      Th.larga('L'); Th.larga('R'); Th.olha = cr; Ra.olha = ct; Th.exp = { riso: 0.7, sobe: 0.3 }; Th.gesto('polegar', 0.9, 'R'); await s.diz(25);
      Ra.exp = { riso: 0.3, sobe: 0.35 }; s.close(Ra, { ang: 25, d: 1.15, fov: 32, base: Math.atan2(mk[0] - Ra.x, mk[1] - Ra.z) }); Ra.gesto('aberta', 1.2, 'R'); await s.s(0.15); await s.diz(26);
      Th.exp = { riso: 1, sobe: 0.2 }; s.close(Th, { ang: -18, d: 1.35, fov: 34, base: Math.atan2(Ra.x - Th.x, Ra.z - Th.z) }); Th.anda(contorna(v, [Th.x, Th.z], L2W(v, -1.7, -0.6)), v.h, 1.3); await s.diz(27); await s.s(0.35);
    }, async () => { // same end whether it was watched or skipped
      if (G.carjack.busy()) G.carjack.abort(); dorm(ml); A.Mala.desmonta(); solta(E, v, ['D']); De.c.root.visible = false; const [x, z] = L2W(v, 1.6, 0.1), [tx, tz] = L2W(v, -1.75, -0.7); _.poeP(x, z, v.h - PI / 2 * 0.6); G.cam.yaw = v.h - 0.25; Te.st = 'some'; Te.poe(tx, tz, v.h + 0.6); H.solto = false; M.fase = 2; M.tel = { x: dx - 0.3, z: dz - 0.6 }; _.sv.meio = 1; _.sv.maloteSegundos = M.segundos; _.grava(); _.est = 'carro'; A.carrega([28, 29, 30, 31, 32, 33]);
    }, { zona: [742, 164, 11], some: () => [] });
  };

  // ================================================================ scene 2: Cassino Dourado
  M.cena2 = async () => {
    const v = H.carro, Te = H.theo; _.est = 'cena'; H.solto = true; cabine(false, 9); if (G.GPS) G.GPS.clear(); _.obj(''); _.luz(null); A.fade(1); A.carrega([46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56]); await _.espera(400);
    let E; try { E = await elenco(); await prontos(E, ['R', 'T', 'V', 'P']); } catch (e) { console.error(e); return _.acaba('Não deu pra carregar a cena.'); }
    const l = (() => { const o = G.Obras28 && G.Obras28.gente.find((q) => q.name === 'Cassino Dourado'); if (!o) return { x: 420.3, z: 801.3, a: 0.25 }; const s_ = Math.sin(o.h), c_ = Math.cos(o.h); return { x: o.x - 4.4 * c_ - 2.6 * s_, z: o.z + 4.4 * s_ - 2.6 * c_, a: o.h }; })(), w = (u, q) => [l.x + u * Math.cos(l.a) + q * Math.sin(l.a), l.z - u * Math.sin(l.a) + q * Math.cos(l.a)], fora = l.a, dentro = l.a + PI, ml = A.malote(); limpaVaga(v, CAS.x, CAS.z, 5); estaciona(v, CAS.x, CAS.z, CAS.h); porteiro(false);
    const { R: Ra, T: Th, V: Va, P: Po, e1, e2 } = E, cv = () => Va.cab(V()), cr = () => Ra.cab(V()), ct = () => Th.cab(V()); const pV = w(0, 1.6), pT = w(0.44, 2.6), pR = w(-0.5, 2.68), pP = w(6.6, -0.6); Va.poe(pV[0], pV[1], fora); Va.on = true; Po.poe(pP[0], pP[1], fora - 0.5); Po.on = true; Va.base = 'idle'; let posse = null, lado = 'R', naMala = 1; const env = []; ml.visible = false;
    const c = new A.Cena(), mk = L2W(v, 0, -(v.hl + 0.62)); c.ator(Va); c.ator(Po); const pend = (a, L) => a.pega(L, { alvo: () => a.corpo2mundo([(L === 'L' ? 1 : -1) * 0.25, 0.79, 0.05], V()), dedos: V(0, -1, 0.05), palma: () => a.dir2mundo([L === 'L' ? -1 : 1, 0, 0], V()), fecha: 0.95, k: 6 });
    let exame = 0; c.depois = [() => { if (posse) A.naMao(ml, posse, lado, { pende: 1, yaw: exame ? posse.h : posse.h + PI / 2 * (lado === 'L' ? 1 : -1), rx: exame ? -0.35 : 0, n: 0.022 }); else if (naMala && A.Mala.v) { ml.visible = true; ml.position.copy(A.Mala.ponto(0.02, 0.60, -1.78, V())); ml.quaternion.setFromEuler(new T.Euler(-PI / 2, v.h, 0, 'YXZ')); } for (const q of env) if (q.de) A.naMao(q.g, q.de, q.l, { n: 0.02, f: 0.03, avante: 0.045 }); }];
    aquece(v, E); A.fade(0);
    await c.roda(async (s) => {
      // the façade over the parked car, then Theo at the boot, 1.2 m high
      { const a = L2W(v, 3.4, -7.4), b = L2W(v, 2.7, -6.9), q = w(0, -6); s.linha(A.p(a[0], 1.9, a[1]), A.p(b[0], 1.7, b[1]), V(lerp(v.x, q[0], 0.22), v.y + 2.5, lerp(v.z, q[1], 0.22)), null, 6, 54); } await s.s(1.1);
      const sai = descem(s, E, v); sai.catch(() => {}); await s.ate(() => Ra.on, 6); const [rx, rz] = L2W(v, 1.9, -1.5); Ra.anda(contorna(v, [Ra.x, Ra.z], [rx, rz]), v.h + 2.4, PASSO_T); await sai; Th.anda(contorna(v, [Th.x, Th.z], mk), v.h, 1.5); Ra.olha = ct;
      { const a = L2W(v, -2.5, -4.6), b = L2W(v, -2.0, -4.2); s.linha(A.p(a[0], 1.2, a[1]), A.p(b[0], 1.2, b[1]), Th, null, 6, 44, { ly: -0.42 }); } await s.ate(() => !Th.andando, 8);
      A.Mala.monta(v); const B_ = () => A.Mala.borda(0.18); Th.pega('L', { alvo: B_, dedos: () => V(Math.sin(v.h), 0.15, Math.cos(v.h)), palma: V(0, 1, 0), fecha: 0.35, k: 7, vel: 22 }); Th.incl = 0.16; Th.olha = B_; await s.s(0.5); G.sfx.play('abre', 0.8); const abre = async (a, b, d) => { const t0 = s.t, f = () => { A.Mala.k = lerp(a, b, b > a ? seg(s.t, t0, t0 + d) : Math.pow(cl((s.t - t0) / d, 0, 1), 1.9)); }; s.cada.push(f); await s.s(d); s.cada = s.cada.filter((q) => q !== f); A.Mala.k = b; }; await abre(0, 1, 0.8);
      Th.olha = () => ml.position; Th.incl = 0.44; Th.pega('R', { alvo: () => A.Mala.ponto(-0.04, 0.68, -1.9), dedos: () => V(Math.sin(v.h) * 0.8, -0.6, Math.cos(v.h) * 0.8), palma: () => V(Math.cos(v.h), 0, -Math.sin(v.h)), fecha: 0.2, k: 5 }); await s.s(0.75); Th.ded.R = 0.95; await s.s(0.22); posse = Th; lado = 'R'; naMala = 0; Th.incl = 0.14; pend(Th, 'R'); Th.mao.R.k = 4; await s.s(0.5); Th.pega('L', { alvo: B_, dedos: () => V(Math.sin(v.h), 0.3, Math.cos(v.h)), palma: V(0, -1, 0), fecha: 0.15, k: 7, vel: 22 }); Th.olha = B_; await abre(1, 0, 0.42); G.sfx.play('door', 1.05); Th.larga('L'); Th.incl = 0; await s.s(0.2); A.Mala.desmonta();
      // walking in: seen from the front, low, the camera backs away
      const i0 = w(1.6, 13.5), i1 = w(-0.35, 14.2); Th.poe(i0[0], i0[1], dentro); Ra.poe(i1[0], i1[1], dentro); Th.vel = Ra.vel = 1.3; Th.anda([pT], dentro, 1.38); Ra.anda([pR], dentro, 1.36); Ra.olha = () => A.p(...[l.x, 5, l.z]); Th.olha = cv; Va.olha = ct;
      { const a = w(2.4, 8.2), b = w(2.1, 5.2); s.linha(A.p(a[0], 1.25, a[1]), A.p(b[0], 1.3, b[1]), V(...(() => { const q = w(0.6, 12); return [q[0], Th.y + 1.25, q[1]]; })()), V(...(() => { const q = w(0.2, 8); return [q[0], Th.y + 1.3, q[1]]; })()), 4.2, 42); } await s.s(3.4);
      { const a = w(4.6, 6.2), b = w(3.9, 5.6), q = w(0.1, 2.5); s.linha(A.p(a[0], 1.6, a[1]), A.p(b[0], 1.58, b[1]), V(q[0], Th.y + 1.25, q[1]), null, 5, 40); } Ra.olha = cv; await s.ate(() => !Th.cam_ && !Ra.cam_, 8);
      // Valter
      const base = fora; Va.exp = { sobe: 0.15 }; s.close(Va, { ang: 21, d: 1.2, fov: 32, base }); Va.acena = 0.5; await s.diz(46);
      Ra.exp = { cenho: 0.15 }; s.ombro(Ra, Va, { lado: 1, atras: 0.68, fora: 0.36, fov: 33 }); Th.olha = cv; await s.s(0.15); await s.diz(47); Va.olha = () => ml.position;
      // the pouch changes hands; he looks at the seal
      const enc = () => Va.corpo2mundo([0.3, 1.13, 0.5], V()); { const a = w(2.5, 1.7), b = w(2.3, 1.75), q = w(0.35, 2.35); s.linha(A.p(a[0], 1.4, a[1]), A.p(b[0], 1.38, b[1]), V(q[0], Va.y + 1.2, q[1]), null, 4, 40); } Th.pega('R', { alvo: () => enc().add(V(0.02, 0, 0.03)), dedos: () => Th.dir2mundo([-0.1, -0.45, 0.85], V()), palma: () => Th.dir2mundo([1, 0, 0], V()), fecha: 0.95, k: 4.5 }); Th.incl = 0.08; const f48 = s.diz(48); Va.pega('L', { alvo: () => enc().add(V(-0.02, 0, -0.03)), dedos: () => Va.dir2mundo([-0.1, -0.4, 0.88], V()), palma: () => Va.dir2mundo([-1, 0, 0], V()), fecha: 0.3, k: 4.5 }); await f48; Va.ded.L = 0.95; await s.s(0.4); posse = Va; lado = 'L'; Th.ded.R = 0.12; await s.s(0.2); Th.larga('R'); Th.incl = 0;
      exame = 1; Va.incl = 0.06; Va.pega('L', { alvo: () => Va.corpo2mundo([-0.07, 1.34, 0.27], V()), dedos: () => Va.dir2mundo([-0.75, -0.2, 0.55], V()), palma: () => Va.dir2mundo([-0.5, -0.1, -0.85], V()), fecha: 0.95, k: 4 }); const lc = () => { A.lacre.updateMatrixWorld(true); return V().setFromMatrixPosition(A.lacre.matrixWorld); }; Va.pega('R', { alvo: () => lc().add(V(0, -0.045, 0)).add(Va.dir2mundo([0, 0, 0.012], V())), dedos: () => Va.dir2mundo([0.8, 0.45, 0.25], V()), palma: () => Va.dir2mundo([0.1, 0.1, -1], V()), fecha: 0.45, k: 4 }); Va.olha = lc; Va.exp = { cenho: 0.4 }; await s.s(0.6);
      s.plano((t, dt) => { const q = s.segue(lc(), dt, 4), k = 0.78 - 0.07 * seg(t, 0, 2.5); s.cp.set(q.x + Math.sin(fora + 0.62) * k, q.y + 0.13, q.z + Math.cos(fora + 0.62) * k); s.cl.copy(q).add(V(0, -0.02, 0)); }, 27, { tremor: 0.35 }); await s.s(1.7);
      s.close(Va, { ang: 22, d: 1.15, fov: 33, base, ly: -0.09 }); await s.s(0.35); Va.exp = { riso: 0.12 }; Va.olha = cr; await s.diz(49); exame = 0; pend(Va, 'L'); Va.incl = 0;
      // two envelopes out of the jacket, one for each
      Va.gesto('dentro', 1.0, 'R'); Va.larga('R', 5); Va.olha = () => Va.corpo2mundo([-0.1, 1.25, 0.3], V()); { const a = w(2.15, 0.95), b = w(1.95, 1.1), q = w(-0.05, 2.15); s.linha(A.p(a[0], 1.58, a[1]), A.p(b[0], 1.54, b[1]), V(q[0], Va.y + 1.3, q[1]), null, 6, 42); } await s.s(0.75); env.push({ g: e1, de: Va, l: 'R' }, { g: e2, de: Va, l: 'R' }); e1.visible = e2.visible = true; await s.s(0.35);
      const da = async (a, e, sx) => { const pt = () => Va.corpo2mundo([sx * 0.3, 1.16, 0.5], V()); Va.olha = () => a.cab(V()); Va.pega('R', { alvo: pt, dedos: () => Va.dir2mundo([sx * 0.35, 0.05, 1], V()), palma: () => Va.dir2mundo([1, 0.25, 0], V()), fecha: 0.55, k: 6 }); a.olha = () => e.g.position; a.pega('R', { alvo: () => pt().add(a.dir2mundo([0, 0, -0.07], V())), dedos: () => a.dir2mundo([0.05, 0, 1], V()), palma: () => a.dir2mundo([1, 0.1, 0], V()), fecha: 0.2, k: 5 }); await s.s(0.85); a.ded.R = 0.6; e.de = a; e.l = 'R'; await s.s(0.2); };
      await da(Ra, env[0], -1); Ra.pega('R', { alvo: () => Ra.corpo2mundo([-0.17, 1.12, 0.32], V()), dedos: () => Ra.dir2mundo([0.6, 0.1, 0.7], V()), palma: () => Ra.dir2mundo([0.3, 1, 0], V()), fecha: 0.6, k: 5 }); await da(Th, env[1], 1); Va.larga('R'); Th.pega('R', { alvo: () => Th.corpo2mundo([-0.15, 1.16, 0.32], V()), dedos: () => Th.dir2mundo([0.6, 0.1, 0.7], V()), palma: () => Th.dir2mundo([0.3, 1, 0], V()), fecha: 0.6, k: 5 });
      Th.exp = { riso: 0.6, sobe: 0.7 }; s.close(Th, { ang: -20, d: 1.12, fov: 33, base: dentro, ly: -0.08 }); await s.s(0.25); Th.olha = cv; await s.diz(50); const guarda = (a) => a.pega('R', { alvo: () => a.corpo2mundo([-0.23, 0.9, -0.1], V()), dedos: V(0, -1, 0), palma: () => a.dir2mundo([0.6, 0, 0.6], V()), fecha: 0.5, k: 5 }); guarda(Ra); Ra.olha = cv; Va.olha = ct;
      Va.exp = { riso: 0.28 }; s.ombro(Va, Th, { lado: -1, atras: 0.7, fora: 0.38, fov: 33 }); await s.s(0.2); const f51 = s.diz(51); await s.s(0.8); dorm(e1); env.splice(0, 1); Ra.larga('R'); await f51;
      Th.exp = { riso: 0.45 }; s.close(Th, { ang: -22, d: 1.1, fov: 32, base: dentro }); Th.acena = 0.7; await s.diz(53); guarda(Th);
      Va.exp = { sobe: 0.22, riso: 0.1 }; Va.olha = cr; s.close(Va, { ang: 18, d: 1.02, fov: 30, base }); await s.s(0.3); await s.diz(52); dorm(e2); env.length = 0; Th.larga('R'); await s.s(0.35);
      Ra.exp = { riso: 0.12 }; s.ombro(Ra, Va, { lado: 1, atras: 0.68, fora: 0.36, fov: 32 }); Ra.acena = 0.55; await s.diz(54);
      // back to the car, talking
      const fT = w(1.0, 15), fR = w(-0.3, 15.2); Th.olha = null; Ra.olha = null; Th.anda([w(1.3, 5), fT], fora, 1.28); Ra.anda([w(-0.2, 5), fR], fora, 1.26); Th.exp = { riso: 0.9, sobe: 0.25 }; await s.s(1.0); s.plano((t, dt) => { const q = s.segue(Ra.cab(V()).lerp(Th.cab(V()), 0.5), dt, 5), a = w(0.35, 0), o = [Math.sin(fora), Math.cos(fora)]; void a; s.cp.set(q.x + o[0] * 2.5 + Math.cos(fora) * 0.5, q.y - 0.05, q.z + o[1] * 2.5 - Math.sin(fora) * 0.5); s.cl.set(q.x, q.y - 0.1, q.z); }, 36); await s.s(0.35); Th.olha = cr; const f55 = s.diz(55); await s.s(0.5); Ra.olha = ct; Th.gesto('aberta', 1.1, 'R'); await f55; Ra.exp = { riso: 0.4, sobe: 0.2 }; await s.s(0.3); const f56 = s.diz(56); await s.s(1.4); Ra.olha = null; await f56;
      // what they do not see
      Va.exp = {}; Va.olha = () => V((Ra.x + Th.x) / 2, Ra.y + 1.5, (Ra.z + Th.z) / 2); Po.olha = cv; { const a = w(-1.1, 0.1), b = w(-0.95, 0.2), q = w(0.35, 4); s.linha(A.p(a[0], 1.66, a[1]), A.p(b[0], 1.66, b[1]), V(q[0], Va.y + 1.5, q[1]), null, 5, 40); } await s.s(1.7); s.close(Va, { ang: 24, d: 1.25, fov: 32, base }); await s.s(0.35); Va.olha = () => Po.cab(V()); await s.s(1.25); s.close(Po, { ang: -28, d: 1.35, fov: 31, base: Math.atan2(Va.x - Po.x, Va.z - Po.z) }); await s.s(0.7); Po.acena = 0.45; await s.s(1.0); Po.olha = () => w2(w(9, 14), Po.y + 1.6); await s.s(0.4);
      Va.olha = null; Va.anda([w(0.1, 0.2), w(0, -10.4)], dentro, 1.35); { const a = w(1.9, 4.6), b = w(1.5, 4.0), q = w(0, -5); s.linha(A.p(a[0], 1.35, a[1]), A.p(b[0], 1.35, b[1]), V(q[0], Va.y + 1.35, q[1]), null, 6, 40); } await s.s(3.6);
    }, async () => {
      if (G.carjack.busy()) G.carjack.abort(); dorm(ml); dorm(e1); dorm(e2); A.Mala.desmonta(); solta(E, v); porteiro(true); const [x, z] = L2W(v, 2.0, 0.6), [tx, tz] = L2W(v, -1.9, 0.1); _.poeP(x, z, v.h + PI * 0.75); G.cam.yaw = P_().h; Te.st = 'some'; Te.poe(tx, tz, v.h + 1.2);
    }, { escurece: true, zona: [w(0, 6)[0], w(0, 6)[1], 26], some: () => [G.pkMesh] });
    if (G.pkMesh) G.pkMesh.visible = true;
    await voltaCasa(v, Te);
  };
  const w2 = (q, y) => V(q[0], y, q[1]);

  let vinheta;
  function preparaVinheta() {
    if (!G.AC || vinheta) return;
    vinheta = fetch('audio/malote-vitoria.mp3')
      .then(r => { if (!r.ok) throw new Error('Vinheta indisponível'); return r.arrayBuffer(); })
      .then(bytes => G.AC.decodeAudioData(bytes))
      .catch(() => { vinheta = null; });
  }
  function tocaVinheta() {
    preparaVinheta();
    vinheta?.then(buffer => {
      if (!buffer || !_.ocupado) return;
      const fonte = G.AC.createBufferSource();
      fonte.buffer = buffer;
      fonte.connect(G.sfxOut);
      fonte.onended = () => fonte.disconnect();
      fonte.start();
    });
  }

  async function voltaCasa(v, Te) {
    const P = P_(), K = _.casa().K, transicao = G.TransicaoHistoria;
    const previous = G.inputHook, camera = G.camOverride, travelling = G.travelling;
    const block = input => {
      if (previous) previous(input);
      input.mx = input.my = input.thr = input.steer = 0;
      input.act = input.horn = input.nitro = input.hb = false;
      input.camDX = input.camDY = 0;
      if (input.b) for (const b in input.b) input.b[b] = 0;
      freia(v);
    };
    const pos = (u, z, height) => w2(K.P(u,z), K.Y + height);
    const walkEye = V();
    let walking = false;
    const follow = dt => {
      const path = Te.caminho;
      const target = V(Te.x, Te.y + 1.18, Te.z);
      let eye, fov;
      if (Te.st === 'sentado' || Te.st === 'sai') {
        eye = w2(L2W(v, -3, 1.2), v.y + 1.55);
        target.set(v.x, v.y + 1.02, v.z).lerp(target, .62);
        fov = 49;
      } else if (path?.length >= 5) {
        // Suaviza mudanças de direção ao acompanhar Theo pelo quintal.
        const h = Te.h, x = Te.x - Math.sin(h)*2.7 + Math.cos(h)*.65;
        const z = Te.z - Math.cos(h)*2.7 - Math.sin(h)*.65;
        const at = V(x, G.ground(x,z)+1.6, z);
        if (!walking) walkEye.copy(at);
        walking = true;
        walkEye.lerp(at, 1-Math.exp(-dt*7));
        eye = walkEye.clone();
        fov = 53;
      } else if (Te.st === 'tv') {
        eye = pos(-7.95, 6.05 - Math.min(Te.t,1)*.13, 1.57);
        fov = 39;
      } else {
        eye = pos(-3.45, 8.8, 1.61);
        fov = 49;
      }
      transicao.shot(eye, target, fov);
      return true;
    };
    async function until(done, timeout) {
      let elapsed = 0;
      while (!done()) {
        if (v.burnt || v.hidden || G.Health?.dead || H.theo !== Te || Te.st === 'some' ||
            (!G.carjack.busy() && P.vehicle !== v) || elapsed >= timeout) {
          throw new Error('Retorno interrompido');
        }
        await _.espera(40);
        if (!G.paused && !document.hidden) elapsed += .04;
      }
    }

    _.ocupado = true;
    G.inputHook = block;
    Te.caminho = null;
    let resultado;
    try {
      G.carjack.entrarRavi(v);
      if (!G.carjack.busy()) throw new Error('Carro indisponível');
      await until(() => P.vehicle === v && !G.carjack.busy() && Te.dentro, 26);
      const stats = cumpriu();
      document.body.classList.add('historia-final');
      resultado = transicao.resultado(stats);
      tocaVinheta();
      await _.espera(2500);
      resultado.style.opacity = 0;
      await _.espera(350);
      resultado.remove();

      const [x,z,h] = _.vaga();
      const home = { x, z, h, y: G.ground(x,z) };
      G.travelling = true;
      await transicao.aerial(v, home, {
        landingEye: pos(6.6, 6.55, 1.94),
        landingTarget: V(x,home.y + 1.02,z),
        arrive() {
          limpaVaga(v,x,z,4);
          estaciona(v,x,z,h);
          v.mode = 'player';
          P.x = x; P.z = z; P.y = v.y; P.h = h;
          G.focus.set(x,v.y,z);
          G.Sol?.foco(x,z,true);
          G.cam.yaw = h;
        }
      });
      G.travelling = travelling;
      G.saveGame?.();

      G.camOverride = follow;
      await _.espera(450);
      const [px,pz] = L2W(v, -(v.hw || 1) - .68, -.5);
      const lane = K.P(5,8), other = K.P(8.2,8);
      const first = Math.hypot(px-lane[0],pz-lane[1]) < Math.hypot(px-other[0],pz-other[1]) ? lane : other;
      Te.caminho = [first, ...[[6,3.8],[1,2.2],[-3,2.2],[-2.38,4.48],[-3,5.88],[-5.95,5.92],[-6.21,6.37],[-6.21,7.6]].map(a => K.P(...a))];
      Te.st = 'sai'; Te.t = 0;
      await until(() => Te.st === 'tv' && Te.t > 1.2, 32);
      await transicao.troca({ origem: Te, personagem: v, destino: transicao.gameplayView() });
      G.saveGame?.();
    } catch (error) {
      if (_.est === 'cena') _.acaba('Não foi possível voltar para casa.');
      console.warn('[malote]', error);
    } finally {
      if (G.inputHook === block) G.inputHook = previous;
      G.camOverride = camera;
      G.travelling = travelling;
      transicao.clearMotion();
      resultado?.remove();
      document.body.classList.remove('historia-final');
      _.ocupado = false;
      G.cam.init = 0;
    }
  }

  function cumpriu() {
    M.fase = 0;
    _.est = null;
    H.solto = true;
    _.obj('');
    _.luz(null);
    G.GPS?.clear();
    const sv = _.sv, first = !sv.feito.m1;
    sv.meio = 0; sv.em = 0;
    delete sv.maloteSegundos;
    if (first) sv.feito.m1 = Date.now();
    sv.feito.c1 ||= Date.now();
    _.grava();
    const nivel = G.Nivel;
    const totalXP = () => {
      if (!nivel) return 0;
      let total = nivel.xp;
      for (let i = 1; i < nivel.n; i++) total += nivel.precisa(i);
      return total;
    };
    const before = totalXP(), money = G.money;
    if (first) {
      G.addMoney(600);
      nivel?.ganha(80);
      nivel?.salva();
    }
    A.solta();
    return {
      cash: G.money - money,
      xp: Math.round(totalXP() - before),
      seconds: M.segundos || 0,
      objectives: ['Viajar com Theo', 'Recolher o malote com Dênis', 'Entregar o malote a Valter']
    };
  }
  // try again from the middle: car at the station, pouch already in the boot
  M.refaz = async () => {
    A.rostos(); A.fade(1); await _.espera(400); const v = H.carroRavi(true); if (!v) { A.fade(0); return H.comeca(true); } if (G.clearWanted) G.clearWanted(); if (G.Health && G.Health.heal) G.Health.heal(100); if (!H.theo) H.theo = await _.elenco('branco', 'Theo'); elenco().catch(() => {}); limpaVaga(v, POSTO.x, POSTO.z, 9); _.poeP(POSTO.x + 2, POSTO.z - 3, 0); for (let i = 0; i < 40 && G.World && G.World.prefetch && !G.World.prefetch(POSTO.x, POSTO.z); i++) await _.espera(60); estaciona(v, POSTO.x, POSTO.z, PI / 2); const [x, z] = L2W(v, 1.6, 0.1), [tx, tz] = L2W(v, -1.75, -0.7); _.poeP(x, z, v.h - 0.9); G.cam.yaw = v.h - 0.25; H.theo.poe(tx, tz, v.h); H.solto = false; for (const n of [...R.feitas]) if (n > 27) R.feitas.delete(n); for (const b of 'def') R.blocos.delete(b); M.fase = 2; M.segundos = Number(_.sv.maloteSegundos) || 0; preparaVinheta(); _.est = 'carro'; await _.espera(200); A.fade(0);
  };
  M.POSTO = POSTO; M.CAS = CAS; M.contorna = contorna; M.elenco = elenco; M.L2W = L2W;
})();

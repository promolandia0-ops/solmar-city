// ============================================================================
// SOLMAR CITY — garagem.js (owner: veículos)
// What the workshops sell (lugares.js opens this menu): repair, paint, wheels, engine, brakes,
// tyres, nitro bottle, ride height. Every part changes the numbers drive.js works with, and
// the bars in the menu are read from those same numbers. The car you spend money on becomes
// "your car": it stays where you left it, is on the map and comes back when the game reloads.
// Saved in localStorage 'solmar_carro'. API: G.Garagem.abre(name), .aplica(v, tune)
// ============================================================================
(function () {
  const G = window.G, KEY = 'solmar_carro', cl = G.clamp, GA = (G.Garagem = { meu: null });
  const VAZIO = { motor: 0, freio: 0, pneu: 0, nitro: 0, alt: 0, roda: -1 };
  // [levels, base price (× next level), label, what each level is]
  const PARTES = {
    motor: { n: 'Motor', p: 900, t: ['Original', 'Remapeado', 'Turbo', 'Turbo de corrida'] },
    freio: { n: 'Freios', p: 500, t: ['Originais', 'Pastilha esportiva', 'Disco ventilado', 'Kit de pista'] },
    pneu: { n: 'Pneus', p: 600, t: ['Originais', 'Esportivos', 'Macios de pista'] },
    nitro: { n: 'Cilindro de nitro', p: 800, t: ['Pequeno', 'Médio', 'Grande'] },
  };
  const ALT = [['Rebaixado', -0.055], ['Original', 0], ['Elevado', 0.07]], CORES = ['#c8102e', '#e0561f', '#f2c200', '#1f7a3a', '#19b5c9', '#0b57d0', '#7b1fa2', '#ff5a8a', '#f4f4f4', '#8d9298', '#3a3f45', '#141414'];
  GA.aplica = (v, t) => {
    v.tune = t = Object.assign({}, VAZIO, t); if (v.acc0 === undefined) v.acc0 = v.acc || 1;
    v.tuned = t.motor; v.acc = v.acc0 * (1 + t.motor * 0.13); v.freio = 1 + t.freio * 0.07; v.grip = 1 + t.pneu * 0.045; v.nitroK = 1 + t.nitro * 0.5; v.alt = t.alt; v.mola = t.alt < 0 ? 0.62 : t.alt > 0 ? 1.2 : 1; v.rodaT = t.roda >= 0 && t.roda !== v.type ? t.roda : -1;
  };
  GA.limpa = (v) => { if (!v.tune) return; v.tune = null; v.freio = v.grip = v.nitroK = v.mola = undefined; v.alt = 0; v.rodaT = -1; v.acc = v.acc0; v.tuned = 0; };
  // the four bars: same formulas as the driving model
  const numeros = (v) => { const K = G.Drive.CARS[v.type || 0], a = v.acc || 1, gr = (v.grip || 1) * (1 - (v.alt || 0) * 0.35); return [['Velocidade', K.top * (1 + 0.2 * (a - 1)) / 360, Math.round(K.top * (1 + 0.2 * (a - 1))) + ' km/h'], ['Aceleração', K.T * K.g[0] / K.rw / K.m * a / 34], ['Freio', K.br * K.mu * gr * (v.freio || 1) / 2], ['Aderência', K.mu * gr / 1.65], ['Fora da rua', K.lg * K.mu * (1 + (v.alt || 0) * 1.6) / 1.6]]; };
  GA.numeros = numeros;
  const corDe = (v) => { if (v.origCol) return v.origCol; const T = G.T, c = new T.Color(); G.Veh.inst.IB.getColorAt(v.k, c); return '#' + c.getHexString(); };
  function salva() { const v = GA.meu; if (!v || !v.tune) return; try { localStorage.setItem(KEY, JSON.stringify({ m: 1, type: v.type, cor: corDe(v), tune: v.tune, x: +v.x.toFixed(1), z: +v.z.toFixed(1), h: +v.h.toFixed(2) })); } catch (e) {} }
  GA.salva = salva;
  function adota(v) { if (GA.meu === v || v.cop || v.service || v.malha || v.kind !== 'car') return; const o = GA.meu; if (o) { o.meu = 0; o.keep = false; } GA.meu = v; v.meu = 1; v.keep = true; v.home = null; if (v.spot) { v.spot.v = null; v.spot = null; } }
  GA.adota = adota;

  if (!G.T || !G.register) return; const T = G.T;
  const css = document.createElement('style'); css.textContent = '#gaM{position:fixed;right:0;top:0;bottom:0;z-index:42;display:none;width:min(430px,56vw);background:#12161cf2;color:#fff;font:17px Barlow Condensed,sans-serif;padding:12px 14px;overflow:auto;touch-action:pan-y;box-shadow:-8px 0 30px #0008}#gaM.on{display:block}#gaM h3{font:22px Anton,sans-serif;color:#ffd27a;margin:0 44px 2px 0}#gaM .s{opacity:.8;margin-bottom:6px}#gaM .b{display:grid;grid-template-columns:86px 1fr 62px;gap:3px 8px;align-items:center;font-size:15px;margin:6px 0 8px}#gaM .b i{height:7px;border-radius:4px;background:#ffffff22;overflow:hidden;display:block}#gaM .b i u{display:block;height:100%;background:#7dff9a}#gaM button{background:#ffffff1c;border:0;border-radius:10px;color:#fff;font:600 17px Barlow Condensed,sans-serif;min-height:46px;padding:5px 11px;text-align:left}#gaM .l button{width:100%;margin-top:6px;display:block}#gaM button b{float:right;color:#7dff9a}#gaM button small{display:block;opacity:.7;font-size:14px;font-weight:500}#gaM button:disabled{opacity:.45}#gaM h4{margin:11px 0 4px;font:600 16px Barlow Condensed,sans-serif;color:#ffd27a}#gaM .c{display:flex;gap:7px;flex-wrap:wrap}#gaM .c button{width:42px;min-height:42px;border-radius:50%;padding:0;border:2px solid #ffffff55}#gaM .c.t button{width:auto;min-width:74px;border-radius:10px;padding:0 10px;border:0;text-align:center}#gaM .c.t button.on{background:#ffd27a;color:#241200}#gaM .x{position:absolute;right:12px;top:10px;width:44px;min-height:40px;text-align:center;background:#ffd27a;color:#2a1300}body.garagem #hud{opacity:0;pointer-events:none}';
  document.head.appendChild(css); let ui = null, V = null, nome = '', giro = 0;
  const fecha = () => { if (ui) ui.classList.remove('on'); document.body.classList.remove('garagem'); if (G.camOverride === cam) G.camOverride = null; salva(); };
  const cam = (dt) => { // slow turn around the car, which stays on the left half of the screen
    if (!V || !ui.classList.contains('on') || !G.Player.vehicle) { fecha(); return false; } giro += dt * 0.25; const a = V.h + 0.7 + Math.sin(giro) * 0.9, I = G.Veh.info(V) || { hl: 2.3 }, R0 = I.hl + 3.4, y = V.y + 0.75, t = G.rayCols(V.x, y + 0.7, V.z, V.x + Math.sin(a) * R0, y + 0.7, V.z + Math.cos(a) * R0), R = R0 * Math.min(1, Math.max(0.55, t - 0.06)), c = G.camera, rx = Math.cos(a), rz = -Math.sin(a);
    c.position.set(V.x + Math.sin(a) * R, y + 0.75, V.z + Math.cos(a) * R); const k = R * 0.3; c.lookAt(V.x + rx * k, y - 0.1, V.z + rz * k); if (Math.abs(c.fov - 58) > 0.1) { c.fov = 58; c.updateProjectionMatrix(); } return true;
  };
  function desenha() {
    const v = V, car = v.kind === 'car' && !v.malha, t = Object.assign({}, VAZIO, v.tune || { motor: v.tuned || 0 }), w = G.wantedLevel ? G.wantedLevel() : 0, dano = v.hp != null && v.hp < v.hpMax || v.dents || v.glassBroken, top = ui.scrollTop;
    let h = `<button class="x" aria-label="Fechar">✕</button><h3>${nome}</h3><div class="s">${G.Veh.label(v) || ''} · carteira $${(G.money || 0).toLocaleString('pt-BR')}</div>`;
    if (car) h += '<div class="b">' + numeros(v).map(([n, k, tx]) => `<span>${n}</span><i><u style="width:${Math.round(cl(k, 0.04, 1) * 100)}%"></u></i><span>${tx || Math.round(cl(k, 0, 1) * 100)}</span>`).join('') + '</div>';
    h += `<div class="l"><button data-a="rep" ${dano ? '' : 'disabled'}>Consertar tudo<b>$150</b><small>${dano ? 'Lataria, vidros, faróis e motor' : 'Nada quebrado'}</small></button>`;
    const PT = car ? PARTES : { motor: PARTES.motor }; for (const k in PT) { if (k === 'nitro' && (!G.NITRO || v.noNitro)) continue; const P = PT[k], n = t[k] || 0, max = n >= P.t.length - 1; h += `<button data-p="${k}" ${max ? 'disabled' : ''}>${P.n}<b>${max ? 'MÁXIMO' : '$' + (P.p * (n + 1)).toLocaleString('pt-BR')}</b><small>${P.t[n]}${max ? '' : ' → ' + P.t[n + 1]}</small></button>`; }
    if (car && G.NITRO) h += '<button data-a="nit">Encher o nitro<b>$80</b></button>'; if (w) h += `<button data-a="pla">Trocar a placa<b>$${400 * w}</b><small>A polícia perde você de vista</small></button>`; h += '</div>';
    if (car) { h += '<h4>Pintura · $120</h4><div class="c">' + CORES.map((c) => `<button data-c="${c}" style="background:${c}" aria-label="Pintar"></button>`).join('') + '</div><h4>Altura · $350</h4><div class="c t">' + ALT.map(([n, a]) => `<button data-h="${a}" class="${Math.abs(t.alt - a) < 0.01 ? 'on' : ''}">${n}</button>`).join('') + '</div><h4>Rodas · $450</h4><div class="c t">' + RODAS.map(([i, n]) => `<button data-r="${i}" class="${(t.roda < 0 ? v.type : t.roda) === i ? 'on' : ''}">${n}</button>`).join('') + '</div>'; }
    h += '<div class="l"><button data-a="out">Descer do carro</button></div>'; ui.innerHTML = h; ui.scrollTop = top;
  }
  const RODAS = [[0, 'De série'], [2, 'Y esportiva'], [3, 'Corrida'], [4, 'Raio duplo'], [5, 'Cinco raios'], [8, 'Raiada cromada'], [9, 'Aço'], [6, 'Trilha']];
  function clica(e) {
    const b = e.target.closest('button'), v = V; if (!b || b.disabled) return; if (b.classList.contains('x')) return fecha(); const d = b.dataset, t = Object.assign({}, VAZIO, v.tune || { motor: v.tuned || 0 });
    const paga = (n, f) => { if ((G.money || 0) < n) return G.toast('Falta grana: custa $' + n.toLocaleString('pt-BR'), 1.6); G.addMoney(-n); f(); G.sfx.play('door'); if (v.tune) { adota(v); salva(); } desenha(); }, muda = (o) => GA.aplica(v, Object.assign(t, o));
    if (d.p) { const P = PARTES[d.p], n = t[d.p] || 0; if (n < P.t.length - 1) paga(P.p * (n + 1), () => { muda({ [d.p]: n + 1 }); if (d.p === 'nitro') v.nitro = 1; G.toast(P.n + ': ' + P.t[n + 1], 1.4); }); }
    else if (d.c) paga(120, () => { G.Veh.recolor(v, d.c); if (v.origCol) v.origCol = d.c; muda({}); });
    else if (d.h != null) { if (Math.abs(t.alt - +d.h) > 0.01) paga(350, () => muda({ alt: +d.h })); }
    else if (d.r) { if ((t.roda < 0 ? v.type : t.roda) !== +d.r) paga(450, () => muda({ roda: +d.r })); }
    else if (d.a === 'rep') paga(150, () => { G.Veh.repair && G.Veh.repair(v); G.toast('Carro zerado', 1.4); });
    else if (d.a === 'nit') paga(80, () => { v.nitro = 1; G.toast('Nitro cheio', 1.2); });
    else if (d.a === 'pla') paga(400 * G.wantedLevel(), () => { G.clearWanted(); G.toast('Placa trocada', 1.6); });
    else if (d.a === 'out') { fecha(); let n = 0; const go = () => { if (G.Player.vehicle !== v || n++ > 6) return; G.Places.skip = true; G.inp.act = 1; setTimeout(go, 700); }; go(); }
  }
  GA.abre = (n) => {
    const v = G.Player.vehicle; if (!v) return G.toast('Traga um carro pra dentro da oficina', 1.8); if (Math.abs(v.vf || 0) > 2) return G.toast('Pare o carro primeiro', 1.4); if (v.cop || v.service) return G.toast('Nesse aí ninguém mexe', 1.6);
    if (!ui) { ui = document.createElement('div'); ui.id = 'gaM'; document.body.appendChild(ui); ui.addEventListener('pointerdown', (e) => e.stopPropagation()); ui.addEventListener('click', clica); } V = v; nome = n || 'OFICINA'; giro = 0; if (v.kind === 'car' && v.type != null && !v.malha) RODAS[0][0] = v.type; desenha(); ui.scrollTop = 0; ui.classList.add('on'); document.body.classList.add('garagem'); if (!G.camOverride) G.camOverride = cam;
  };
  // ---------------------------------------------------------------- your car comes back
  function traz(d) {
    if (GA.meu) return; const v = G.Veh._make(d.x, d.z, d.h, 'parked', d.cor); if (!v) return; G.Veh.setType(v, d.type, d.cor); GA.aplica(v, d.tune); adota(v);
    v.x = d.x; v.z = d.z; v.h = d.h; let bad = G.isDeepWater && G.isDeepWater(d.x, d.z) || !isFinite(d.x + d.z); if (!bad) for (const o of [-1.4, 0, 1.4]) if (G.pushOut({ x: v.x + Math.sin(v.h) * o, z: v.z + Math.cos(v.h) * o }, 0.8, G.ground(v.x, v.z) + 0.4)) bad = 1; if (bad) { const p = G.Veh.freeGround(d.x, d.z, 2.6) || [d.x, d.z]; v.x = p[0]; v.z = p[1]; } G.Veh.settle(v);
  }
  GA.traz = traz; let tS = 0;
  G.register({
    name: 'garagem', label: 'Afinando o motor…',
    init() {
      let d = null; try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {} if (d && d.m === 1 && d.type >= 0 && d.type < 12) try { traz(d); } catch (e) { console.error('[garagem]', e); }
      const PL = G.Places; if (PL && PL.shops) for (const s of PL.shops) PL.spots.push({ x: s.x, z: s.z, r: 4.2, label: 'BUSCAR MEU CARRO ($300)', name: s.name, on: () => GA.meu && (GA.meu.burnt || Math.hypot(GA.meu.x - s.x, GA.meu.z - s.z) > 60), act: () => { const v = GA.meu; if ((G.money || 0) < 300) return G.toast('Custa $300', 1.4); const p = G.Veh.freeGround(s.x, s.z, 2.6, 6); if (!p) return G.toast('Sem vaga na porta da oficina', 1.6); G.addMoney(-300); if (G.Veh.repair) G.Veh.repair(v); v.x = p[0]; v.z = p[1]; v.hidden = false; G.Veh.settle(v); v.mode = 'parked'; v._lx = v.x; v._lz = v.z; G.toast('Seu carro está na porta', 1.8); salva(); } });
      if (G.GPS) { const d0 = G.GPS.draw; G.GPS.draw = (g, S, w) => { const v = GA.meu; if (v && !v.hidden && !(G.Player.vehicle === v)) { const [x, y] = S(v.x, v.z), r = Math.max(5, w * 1.3); g.save(); g.fillStyle = '#ffd27a'; g.strokeStyle = '#1a1206'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x - r, y + r * 0.45); g.lineTo(x - r, y - r * 0.05); g.lineTo(x - r * 0.55, y - r * 0.6); g.lineTo(x + r * 0.4, y - r * 0.6); g.lineTo(x + r, y); g.lineTo(x + r, y + r * 0.45); g.closePath(); g.fill(); g.stroke(); g.restore(); } return d0(g, S, w); }; }
      document.addEventListener('visibilitychange', () => { if (document.hidden) salva(); });
    },
    update(dt) { if ((tS += dt) < 8) return; tS = 0; if (GA.meu && document.body.classList.contains('playing') && !G.travelling && GA.meu.air <= 0) salva(); },
  });
})();

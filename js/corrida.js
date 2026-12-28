// ============================================================================
// SOLMAR CITY — corrida.js (owner: veículos)
// Street races and time trials on the real roads. Six routes, three rivals that drive the
// same tyre model as the player (drive.js, v.pilot) along a racing line worked out from the
// road's own width, with a speed profile that makes every bend. Medals, prizes and records
// are kept in localStorage 'solmar_corrida'. API: G.Corrida
// ============================================================================
(function () {
  const G = window.G, cl = G.clamp, g0 = 9.81, KEY = 'solmar_corrida', C = (G.Corrida = { on: null, R: [] });
  let rec = {}; try { rec = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {} C.rec = rec;
  const grava = () => { try { localStorage.setItem(KEY, JSON.stringify(rec)); } catch (e) {} };
  const tempo = (t) => Math.floor(t / 60) + ':' + (t % 60).toFixed(1).padStart(4, '0').replace('.', ','), din = (n) => '$' + n.toLocaleString('pt-BR');
  // points the route goes through (it follows the streets between them). premio = 1st place
  const ROTAS = [
    { id: 'centro', nome: 'Anel do Centro', premio: 2500, volta: 1, wp: [[418, -260], [473, -134], [415, 206], [0, 341], [-318, 135], [-364, -32], [-155, -513], [60, -530]] },
    { id: 'hospital', nome: 'Curvas do Hospital', premio: 3000, volta: 1, wp: [[629, -578], [694, -327], [475, -72], [138, -444], [420, -667]] },
    { id: 'orla', nome: 'Volta da Praia', premio: 3500, volta: 1, wp: [[-303, 1234], [440, 1170], [449, 1019], [-255, 1084], [-600, 1043], [-601, 1210]] },
    { id: 'parque', nome: 'Subida do Parque', premio: 4000, volta: 1, wp: [[-148, -738], [-360, -1200], [17, -1409], [440, -1290], [414, -1035], [578, -738], [240, -749]] },
    { id: 'leste', nome: 'Volta do Leste', premio: 4500, volta: 1, wp: [[1732, 270], [1881, 887], [1400, 1060], [1093, 773], [1087, 480], [1250, 330], [1420, 100]] },
    { id: 'ilha', nome: 'Volta da Ilha', premio: 9000, volta: 1, wp: [[240, -750], [1126, -327], [1732, 270], [1881, 887], [890, 995], [-141, 965], [-1380, 892], [-2114, 224], [-1555, -404], [-790, -841]] },
  ];

  // ---------------------------------------------------------------- the street network, one node per road point
  let NT = null;
  function rede(roads) {
    const N = [], A = [], H = new Map(), hk = (x, z) => Math.floor(x / 20) * 65536 + Math.floor(z / 20), perto = (x, z, r, f) => { let b = -1, bd = r; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const n of H.get(hk(x + i * 20, z + j * 20)) || []) { const d = Math.hypot(N[n][0] - x, N[n][1] - z); if (d < bd && f(n)) { bd = d; b = n; } } return b; };
    const liga = (a, b, w) => { const d = Math.hypot(N[a][0] - N[b][0], N[a][1] - N[b][1]); A[a].push([b, d, w]); A[b].push([a, d, w]); }, pontas = [];
    roads.forEach((r, ri) => { let p = -1; r.P.forEach(([x, z], i) => { const n = N.length; N.push([x, z, ri, r.w]); A.push([]); const k = hk(x, z); if (!H.has(k)) H.set(k, []); H.get(k).push(n); if (p >= 0) liga(p, n, r.w); p = n; if (!i || i === r.P.length - 1) pontas.push(n); }); });
    for (const n of pontas) { const [x, z, ri, w] = N[n], ja = new Set([ri]); for (let k = 0; k < 4; k++) { const m = perto(x, z, k ? 14 : 24, (q) => !ja.has(N[q][2])); if (m < 0) break; ja.add(N[m][2]); liga(n, m, Math.min(w, N[m][3])); } }
    return { N, A, perto };
  }
  function caminho(T, a, b, veta) { // Dijkstra with a small binary heap
    const n = T.N.length, D = new Float64Array(n).fill(Infinity), F = new Int32Array(n).fill(-1), Q = [[0, a]]; D[a] = 0;
    const sobe = (i) => { while (i) { const p = (i - 1) >> 1; if (Q[p][0] <= Q[i][0]) break; [Q[p], Q[i]] = [Q[i], Q[p]]; i = p; } }, desce = () => { let i = 0; for (;;) { let k = i * 2 + 1; if (k >= Q.length) break; if (k + 1 < Q.length && Q[k + 1][0] < Q[k][0]) k++; if (Q[i][0] <= Q[k][0]) break; [Q[k], Q[i]] = [Q[i], Q[k]]; i = k; } };
    while (Q.length) { const [d, c] = Q[0], u = Q.pop(); if (Q.length) { Q[0] = u; desce(); } if (d > D[c]) continue; if (c === b) break; for (const [m, l] of T.A[c]) { const nd = d + l * (veta && veta.has(m) ? 6 : 1); if (nd < D[m]) { D[m] = nd; F[m] = c; Q.push([nd, m]); sobe(Q.length - 1); } } }
    if (F[b] < 0 && a !== b) return null; const o = []; for (let c = b; c >= 0; c = F[c]) o.push(c); return o.reverse();
  }
  const PASSO = 5;
  function traca(r) { // centre line every 5 m → racing line inside the road → curvature
    if (r.P) return r; const W = G.World.roads; if (!NT) NT = rede(W); const L = [], veta = new Set();
    for (let i = 0; i < r.wp.length; i++) { const a = NT.perto(...r.wp[i], 60, () => true), q = r.wp[(i + 1) % r.wp.length], b = NT.perto(...q, 60, () => true); if (a < 0 || b < 0) return null; const p = caminho(NT, a, b, veta); if (!p) return null; for (const n of p.slice(0, -1)) { if (L.length && L[L.length - 1] === n) continue; L.push(n); veta.add(n); } }
    let pts = L.map((n) => NT.N[n]).filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 1.5);
    const re = (P, h) => { const o = [], n = P.length; let acc = 0; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); while (acc < l) { const t = acc / l; o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[3] + (b[3] - a[3]) * t, a[3] + (b[3] - a[3]) * t]); acc += h; } acc -= l; } return o; };
    pts = re(pts, PASSO); const n = pts.length;
    for (let k = 0; k < 5; k++) { const q = pts.map((p) => p.slice()); for (let i = 0; i < n; i++) { const a = q[(i + n - 1) % n], b = q[(i + 1) % n]; pts[i][0] = q[i][0] * 0.5 + (a[0] + b[0]) * 0.25; pts[i][1] = q[i][1] * 0.5 + (a[1] + b[1]) * 0.25; pts[i][3] = Math.min(q[i][3], (a[3] + b[3]) / 2); } }
    for (let k = 0; k < 40; k++) { // street corners: round them until a car can take them, without leaving the tarmac
      const q = pts.map((p) => p.slice()); let mexeu = 0; for (let i = 0; i < n; i++) { const a = q[(i + n - 1) % n], p = q[i], b = q[(i + 1) % n], c = Math.abs(G.angD(Math.atan2(p[0] - a[0], p[1] - a[1]), Math.atan2(b[0] - p[0], b[1] - p[1]))); if (c < 0.5) continue; mexeu = 1; for (let j = -2; j <= 2; j++) { const o = (i + j + n) % n, u = q[(o + n - 1) % n], w = q[(o + 1) % n]; pts[o][0] = (q[o][0] * 2 + u[0] + w[0]) / 4; pts[o][1] = (q[o][1] * 2 + u[1] + w[1]) / 4; } } if (!mexeu) break; }
    const nor = pts.map((p, i) => { const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }), e = new Float32Array(n);
    for (let k = 0; k < 160; k++) for (let i = 0; i < n; i++) { const a = (i + n - 2) % n, b = (i + 2) % n, mx = (pts[a][0] + nor[a][0] * e[a] + pts[b][0] + nor[b][0] * e[b]) / 2 - pts[i][0], mz = (pts[a][1] + nor[a][1] * e[a] + pts[b][1] + nor[b][1] * e[b]) / 2 - pts[i][1], lim = Math.max(0, pts[i][3] / 2 - 2.3); e[i] += (cl(mx * nor[i][0] + mz * nor[i][1], -lim, lim) - e[i]) * 0.5; }
    r.P = pts.map((p, i) => ({ x: p[0] + nor[i][0] * e[i], z: p[1] + nor[i][1] * e[i], cx: p[0], cz: p[1], e: e[i], w: p[3], nx: nor[i][0], nz: nor[i][1] }));
    for (let i = 0; i < n; i++) { const p = r.P[i], a = r.P[(i + n - 2) % n], b = r.P[(i + 2) % n], x1 = p.x - a.x, z1 = p.z - a.z, x2 = b.x - p.x, z2 = b.z - p.z, l1 = Math.hypot(x1, z1), l2 = Math.hypot(x2, z2); p.k = Math.atan2(x1 * z2 - z1 * x2, x1 * x2 + z1 * z2) / ((l1 + l2) / 2); p.l = l2 / 2; }
    r.n = n; r.L = 0; for (const p of r.P) { p.s = r.L; r.L += PASSO; }
    // the start is on the straightest stretch, away from bends
    let b = 0, bs = 1e9; for (let i = 0; i < n; i += 3) { let s = 0; for (let j = -8; j < 22; j++) s += Math.abs(r.P[(i + j + n) % n].k); if (s < bs) { bs = s; b = i; } } r.i0 = b;
    r.ncp = Math.max(6, Math.round(r.L / 190)); return r;
  }
  const at = (r, i) => r.P[((Math.round(i) % r.n) + r.n) % r.n], abs = (r, q) => r.i0 + q / PASSO; // q = metres since the start line
  // speed that a car of class t can carry along the line (two passes: brakes, engine)
  function perfil(r, v, mu) {
    const K = G.Drive.CARS[v.type || 0], n = r.n, V = new Float32Array(n), top = K.top / 3.6 * 0.97, br = 7.4 * Math.min(1.2, K.br * K.mu * (v.freio || 1)), a1 = K.T * K.g[0] * 0.88 / K.rw / K.m * (v.acc || 1);
    for (let i = 0; i < n; i++) V[i] = Math.min(top, Math.sqrt(K.mu * mu * g0 / Math.max(1e-4, Math.abs(r.P[i].k))));
    for (let i = n * 2 - 1; i >= 0; i--) { const j = i % n, q = (i + 1) % n; V[j] = Math.min(V[j], Math.sqrt(V[q] * V[q] + 2 * br * PASSO)); }
    let t = 0, u = 0; for (let k = 0; k < n; k++) { const j = (r.i0 + k) % n, ac = Math.min(K.mu * 8, a1 * (1 - u / (top * 1.02)) + 0.4); u = Math.min(V[j], Math.sqrt(u * u + 2 * ac * PASSO)); t += PASSO / Math.max(4, u); }
    return { V, t };
  }
  C.traca = traca; C.perfil = perfil; C.ROTAS = ROTAS; C._at = at;

  // ---------------------------------------------------------------- rivals
  const near = (r, x, z, i0, win) => { let b = i0, bd = 1e9; for (let i = Math.floor(i0) - 6; i <= i0 + win; i++) { const p = at(r, i), d = (p.cx - x) ** 2 + (p.cz - z) ** 2; if (d < bd) { bd = d; b = i; } } return [b, Math.sqrt(bd)]; };
  function pilota(v, q, r, dt) { // → [throttle, steer, handbrake, nitro]
    const vf = v.vf || 0, [i, dl] = near(r, v.x, v.z, q.i, 14 + Math.ceil(vf * 0.2)); q.i = i; q.q = (i - r.i0) * PASSO; q.dl = dl;
    // traffic, rivals and the player ahead: pick the side with room
    if ((q.tO = (q.tO || 0) - dt) <= 0) {
      q.tO = 0.12; const f = Math.sin(v.h), c = Math.cos(v.h); let ob = null, bs = 2.4; q.freia = 99;
      for (const o of G.Veh.list) { if (o === v || o.hidden || o.kind === 'jet') continue; const dx = o.x - v.x, dz = o.z - v.z; if (Math.abs(dx) > 130 || Math.abs(dz) > 130) continue; const lf = dx * f + dz * c, lr = -dx * c + dz * f, os = (o.mode === 'traffic' || o.mode === 'drive' ? (o.vf || 0) * (Math.sin(o.h) * f + Math.cos(o.h) * c) : (o.vx || 0) * f + (o.vz || 0) * c); const tc = (lf - 4.5) / Math.max(0.5, vf - os); if (lf < 1 || lf > 130 || tc > bs || os > vf - 0.5 && lf > 9) continue; // soonest contact first: someone coming the other way counts from far off
        const te = cl(tc, 0, 2.4), [io, dlo] = near(r, o.x, o.z, i + lf / PASSO, 12), po = at(r, io); if (dlo > po.w / 2 + 1.5) continue; const lat = (o.x - po.cx) * po.nx + (o.z - po.cz) * po.nz, p = at(r, io + os * te / PASSO), meu = p.e + q.off; if (Math.abs(lat - meu) > (o.hw || 0.95) + (v.hw || 0.95) + 0.75) continue; bs = Math.max(0, tc); ob = { lat, w: (o.hw || 0.95) + (v.hw || 0.95) + 1.15, p, os, lf }; }
      if (ob) { const lim = Math.max(0.6, ob.p.w / 2 - 1.35), A = ob.lat - ob.w, B = ob.lat + ob.w, okA = A > -lim, okB = B < lim, eu = ob.p.e + q.off, alvo = okA && (!okB || Math.abs(A - eu) <= Math.abs(B - eu)) ? A : okB ? B : null; if (alvo == null) q.freia = Math.max(0, ob.os + Math.sqrt(Math.max(0, ob.lf - 7) * 9)); else { q.alvo = alvo - ob.p.e; q.tA = 0.7; if (ob.lf < 10 && Math.abs(alvo - eu) > 1.4) q.freia = Math.max(6, ob.os + 4); } }
    }
    q.tA = (q.tA || 0) - dt; const want = q.tA > 0 ? q.alvo : q.pista * Math.max(0, 1 - q.q / 260); q.off += cl(want - q.off, -dt * Math.min(5, 2 + vf * 0.09), dt * Math.min(5, 2 + vf * 0.09)); const desvia = Math.abs(want - q.off) > 1.2;
    const p0 = at(r, i), la = 5.5 + vf * 0.42, p = at(r, i + Math.round(la / PASSO)), lim = p.w / 2 - 1.3, e = cl(p.e + q.off, -lim, lim), tx = p.cx + p.nx * e, tz = p.cz + p.nz * e, dx = tx - v.x, dz = tz - v.z, ld = Math.hypot(dx, dz) || 1, a = G.angD(v.h, Math.atan2(dx, dz));
    const K = G.Drive.CARS[v.type], wb = v.wb || 2.7, mu = K.mu * 1.36, vm = Math.min(0.6, Math.atan(wb * mu * g0 / Math.max(9, vf * vf)) + 0.115), dl2 = Math.atan(2 * wb * Math.sin(a) / ld), st = Math.sign(-dl2) * Math.pow(Math.min(1, Math.abs(dl2) / vm), 0.74);
    // pace: the profile times the driver's hand, a little generous when the player falls behind and pushier when he runs away
    const gap = q.q - (C.on ? C.on.q : 0), mao = q.mao * (gap > 0 ? 1 - Math.min(0.09, gap * 0.0006) : 1 + Math.min(0.035, -gap * 0.0003)); let vt = 99; for (let k = 1; k <= 3; k++) vt = Math.min(vt, r.V ? q.V[((i + k) % r.n + r.n) % r.n] : 20); vt = Math.min(vt * mao * (desvia ? 0.88 : 1), q.freia);
    if (Math.abs(a) > 0.7) vt = Math.min(vt, 9); const off = Math.abs((v.x - p0.cx) * p0.nx + (v.z - p0.cz) * p0.nz) > p0.w / 2 + 0.6; if (off) vt = Math.min(vt, 17);
    // stuck: back out, and as a last resort be put back on the road when nobody is looking
    q.par = Math.abs(vf) < 1.2 ? (q.par || 0) + dt : 0; if (q.par > 1.6) { q.re = 1.3; q.par = 0; q.nre = (q.nre || 0) + 1; } if (vf > 9) q.nre = 0;
    if (q.nre > 1) { const c = G.camera.position; if (Math.hypot(v.x - c.x, v.z - c.z) > 35 || q.nre > 3) { poe(v, r, i + 2, 0); q.nre = 0; q.off = 0; } }
    if (q.re > 0) { q.re -= dt; return [-1, cl(a * 2, -1, 1), false, false]; }
    const d = vt - vf, reto = Math.abs(p.k) < 0.004 && Math.abs(st) < 0.35; return [d > 0 ? Math.min(1, 0.35 + d * 0.5) : d < -0.8 ? Math.max(-1, d * 0.3) : 0, st, false, reto && d > 6 && gap < -25 && q.q > 200 && v.nitro > 0.3];
  }
  function poe(v, r, i, lado) { const p = at(r, i), e = lado == null ? p.e : cl(lado, -p.w / 2 + 1.3, p.w / 2 - 1.3); v.x = p.cx + p.nx * e; v.z = p.cz + p.nz * e; const n = at(r, i + 1); v.h = Math.atan2(n.cx - p.cx, n.cz - p.cz); v.hidden = false; { const m = v.mode; G.Veh.settle(v); v.mode = m; } v.nitro = 1; v.drv = null; v._lx = v.x; v._lz = v.z; }
  C.pilota = pilota; C.poe = poe;

  if (!G.T || !G.register) return; const T = G.T, $ = (i) => document.getElementById(i), me = () => G.Player;
  const POTENCIA = (t, acc) => { const K = G.Drive.CARS[t]; return K.top / 3.6 * 0.6 + K.T * K.g[0] / K.rw / K.m * 3 * (acc || 1) + K.mu * 25; };
  const CARROS = []; // three cars of our own, kept out of the world between races
  function guarda(v) { v.hidden = true; v.pilot = false; v.ai = null; v.mode = 'npc'; v.vx = v.vz = v.vf = v.spin = 0; v.noEnter = true; v.ext = () => {}; const I = G.Veh.inst, Z = new T.Matrix4().makeScale(0, 0, 0); for (const k of ['IB', 'IG', 'IL', 'IH']) I[k].setMatrixAt(v.k, Z); for (let w = 0; w < 4; w++) I.IW.setMatrixAt(v.k * 4 + w, Z); }
  function rivais(v) { // same league as the player's car, so the race is decided on the road
    while (CARROS.length < 3) { const c = G.Veh._make(0, -9000, 0, 'npc', '#fff'); if (!c) break; c.keep = c.corrida = true; CARROS.push(c); }
    const eu = POTENCIA(v.type, v.acc), L = [0, 1, 2, 3, 4, 5, 8, 11].map((t) => [t, Math.abs(POTENCIA(t, 1) - eu)]).sort((a, b) => a[1] - b[1]).slice(0, 4), CO = ['#f2b800', '#0f58c8', '#c8102e', '#f4f4f4', '#ff5a00', '#2f8f4a'];
    CARROS.forEach((c, i) => { const t = L[(i + ((Math.random() * 2) | 0)) % L.length][0]; if (G.Veh.repair && c.hp != null) G.Veh.repair(c); G.Veh.setType(c, t, CO[(i * 2 + ((Math.random() * 2) | 0)) % 6]); c.acc = cl(1 + (eu - POTENCIA(t, 1)) * 0.028, 0.8, 1.5); c.pilot = true; c.noEnter = true; delete c.ext; }); return CARROS;
  }

  // ---------------------------------------------------------------- gates (two light posts at the edges of the next checkpoint) and signs at the start
  let PORTA = null; function portas() {
    if (PORTA) return PORTA; const g = new T.CylinderGeometry(0.3, 0.3, 7, 8).translate(0, 3.5, 0), L = [new T.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.8, toneMapped: false }), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, toneMapped: false })];
    PORTA = L.map((m) => { const q = new T.InstancedMesh(g, m, 2); q.frustumCulled = false; q.userData.noCull = true; q.visible = false; q.castShadow = false; G.scene.add(q); G.noReflect.push(q); return q; }); return PORTA;
  }
  const _m = new T.Matrix4();
  function porta(q, r, i) { const p = at(r, i); for (let k = 0; k < 2; k++) { const e = (k ? 1 : -1) * (p.w / 2 + 0.2), x = p.cx + p.nx * e, z = p.cz + p.nz * e; q.setMatrixAt(k, _m.makeTranslation(x, G.ground(x, z), z)); } q.instanceMatrix.needsUpdate = true; q.visible = true; }

  // ---------------------------------------------------------------- the menu at the start line
  let UI = null, HUD = null; const css = document.createElement('style');
  css.textContent = '#crM{position:fixed;inset:0;z-index:42;display:none;place-items:center;background:rgba(0,0,0,.5)}#crM.on{display:grid}#crM .bx{background:#14181f;border-radius:16px;padding:14px 16px;width:min(520px,92vw);max-height:90vh;overflow:auto;color:#fff;font:18px Barlow Condensed,sans-serif;touch-action:pan-y}#crM h3{font:24px Anton,sans-serif;color:#ffd27a;margin:0 0 4px}#crM button{display:block;width:100%;background:rgba(255,255,255,.1);border:0;border-radius:11px;color:#fff;font:600 19px Barlow Condensed,sans-serif;min-height:50px;padding:6px 12px;text-align:left;margin-top:8px}#crM button b{float:right;color:#7dff9a}#crM .x{text-align:center;background:#ffd27a;color:#2a1300}#crM p{margin:4px 0;opacity:.85}#crH{position:absolute;left:50%;top:10px;transform:translateX(-50%);display:none;align-items:center;gap:14px;background:rgba(10,13,18,.62);border-radius:12px;padding:5px 8px 5px 16px;color:#fff;font:600 18px Barlow Condensed,sans-serif;white-space:nowrap;pointer-events:none}#crH b{font:26px Anton,sans-serif;color:#ffd27a}#crH button{pointer-events:auto;width:40px;height:36px;border:0;border-radius:9px;background:rgba(255,255,255,.16);color:#fff;font:600 18px sans-serif}#crN{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);font:92px Anton,sans-serif;color:#fff;text-shadow:0 4px 18px #000a;display:none;pointer-events:none}body.correndo #zone{display:none}';
  document.head.appendChild(css);
  function abre(r) {
    const v = me().vehicle; if (!v || C.on) return; if (Math.abs(v.vf || 0) > 4) return G.toast('Pare o carro na largada', 1.4); if (G.wantedLevel && G.wantedLevel()) return G.toast('Despiste a polícia antes de correr', 1.8);
    if (!traca(r)) return; if (!UI) { UI = document.createElement('div'); UI.id = 'crM'; document.body.appendChild(UI); UI.addEventListener('pointerdown', (e) => e.stopPropagation()); }
    const R = rec[r.id] || {}, carro = v.kind === 'car' && v.type != null && !v.malha, M = carro ? metas(r, v) : null;
    UI.innerHTML = `<div class="bx"><h3>${r.nome.toUpperCase()}</h3><p>${(r.L / 1000).toFixed(1).replace('.', ',')} km pelas ruas da cidade, com trânsito.</p><p>${R.t ? 'Seu recorde: <b>' + tempo(R.t) + '</b>' : 'Sem recorde ainda'}${R.pos ? ' · melhor chegada: ' + R.pos + 'º' : ''}${R.med ? ' · medalha de ' + MED[R.med] : ''}</p>${carro ? `<button data-a="r">Corrida contra 3 rivais<b>${din(premio(r, 1))}</b></button><button data-a="t">Contra o relógio<b>ouro ${tempo(M[0])}</b></button><p>Prata ${tempo(M[1])} · bronze ${tempo(M[2])} (para este carro)</p>` : '<p>Venha com um carro para correr.</p>'}<button class="x">AGORA NÃO</button></div>`;
    UI.classList.add('on'); UI.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; UI.classList.remove('on'); if (b.dataset.a) larga(r, b.dataset.a === 'r'); };
  }
  const MED = { 3: 'ouro', 2: 'prata', 1: 'bronze' }, premio = (r, pos) => Math.round(r.premio * [1, 0.45, 0.2, 0][pos - 1] * ((rec[r.id] || {}).v ? 0.5 : 1) / 50) * 50;
  const metas = (r, v) => { const t = perfil(r, v, 1.0).t; return [t * 1.15, t * 1.3, t * 1.55]; };

  function larga(r, comRivais) {
    const v = me().vehicle; if (!v) return; traca(r); v.nitro = 1; const c = (C.on = { r, v, t: -3.5, bip: 4, q: 0, i: r.i0, cp: 1, L: [], tr: comRivais, fora: 0, metas: metas(r, v), fim: 0 }); r.V = 1;
    if (comRivais) { c.L = rivais(v).map((w, k) => { const q = { i: r.i0, q: 0, off: 0, pista: 0, mao: [0.94, 0.965, 0.99][k] + Math.random() * 0.012, V: perfil(r, w, 1.02).V }; w.mode = 'npc'; const lado = [2, -2, 2][k], ii = r.i0 - 1 - [0, 1, 2][k] * 1.4; poe(w, r, Math.round(ii), lado); q.i = Math.round(ii); q.off = q.pista = lado - at(r, q.i).e; w.ai = (o, dt) => (C.on ? (C.on.t < 0 ? [0, 0, true, false] : q.fim ? [vfRed(o), 0, false, false] : pilota(o, q, r, dt)) : [0, 0, true, false]); return { v: w, q }; }); poe(v, r, r.i0 - 1, -2); }
    else poe(v, r, r.i0 - 1, 0); v.mode = 'player'; G.cam.yaw = v.h; G.cam.pitch = 0.16;
    for (const o of G.Veh.list) if (o !== v && !o.corrida && !o.hidden && o.kind !== 'jet' && Math.hypot(o.x - v.x, o.z - v.z) < 45 && !(o.route)) { if (o.mode === 'traffic') { G.Traffic && G.Traffic.place(o, false); } else if (o.kind === 'car' && !o.home && !o.frota && o !== G.lastCar && Math.abs((o.x - v.x) * Math.cos(v.h) - (o.z - v.z) * Math.sin(v.h)) < 5) o.hidden = true; } // clear the grid
    document.body.classList.add('correndo'); G.raceOn = true; if (!HUD) { HUD = document.createElement('div'); HUD.id = 'crH'; HUD.innerHTML = '<b></b><span></span><button aria-label="Desistir">✕</button>'; $('hud').appendChild(HUD); HUD.lastChild.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); acaba('Corrida cancelada'); }); const n = document.createElement('div'); n.id = 'crN'; $('hud').appendChild(n); } HUD.style.display = 'flex'; portas();
  }
  C.larga = larga; const vfRed = (o) => (o.vf > 8 ? -0.4 : 0.1);
  function acaba(txt) { const c = C.on; if (!c) return; C.on = null; G.raceOn = false; document.body.classList.remove('correndo'); HUD.style.display = 'none'; $('crN').style.display = 'none'; for (const p of portas()) p.visible = false; if (txt) G.toast(txt, 2.6); const L = c.L.map((q) => q.v); for (const v of L) v.ai = (o) => [vfRed(o), 0, false, false]; const sai = () => { if (C.on) return; const p = G.camera.position; let f = 0; for (const v of L) if (!v.hidden) { if (Math.hypot(v.x - p.x, v.z - p.z) > 70 || sai.n > 10) guarda(v); else f = 1; } if (f) { sai.n = (sai.n || 0) + 1; setTimeout(sai, 1500); } }; setTimeout(sai, 4000); }
  C.acaba = acaba;
  function chegou(c) {
    const r = c.r, R = rec[r.id] || (rec[r.id] = {}), novo = !R.t || c.t < R.t; let s = tempo(c.t) + (novo ? ' · novo recorde' : ' · recorde ' + tempo(R.t));
    if (novo) R.t = +c.t.toFixed(2); let pr = 0, tit; if (c.tr) { const pos = 1 + c.L.filter((q) => q.q.fim).length; pr = premio(r, pos); tit = pos + 'º LUGAR'; if (!R.pos || pos < R.pos) R.pos = pos; if (pos === 1) R.v = (R.v || 0) + 1; }
    else { const m = c.t <= c.metas[0] ? 3 : c.t <= c.metas[1] ? 2 : c.t <= c.metas[2] ? 1 : 0; tit = m ? 'MEDALHA DE ' + MED[m].toUpperCase() : 'CHEGOU'; if (m > (R.med || 0)) { pr = Math.round(r.premio * [0, 0.15, 0.3, 0.6][m] / 50) * 50; R.med = m; } }
    grava(); if (pr) G.addMoney(pr); G.sfx.play('stunt'); acaba(tit + (pr ? '  +' + din(pr) : '') + '  ' + s);
  }
  G.register({
    name: 'corrida', label: 'Pintando a largada…',
    init() {
      const PL = G.Places; for (const r of ROTAS) { try { if (!traca(r)) { console.warn('rota sem ruas: ' + r.id); continue; } } catch (e) { console.error('[corrida ' + r.id + ']', e); continue; } const p = at(r, r.i0 - 1); r.ini = [p.cx, p.cz]; if (PL && PL.spots) PL.spots.push({ x: p.cx, z: p.cz, r: 7, car: true, label: 'CORRIDA: ' + r.nome.toUpperCase(), on: () => !C.on, act: () => abre(r), icon: ['#ff5a3c', 'C', p.cx, p.cz], name: r.nome }); } NT = null;
      // chequered line across the road at each start
      const c = G.cv(256, 32), g = c.getContext('2d'); for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#16171a' : '#e9e9e4'; g.fillRect(i * 16, j * 16, 16, 16); } const L = []; for (const r of ROTAS) { if (!r.ini) continue; const p = at(r, r.i0), a = at(r, r.i0 + 1), h = Math.atan2(a.cx - p.cx, a.cz - p.cz), w = p.w - 0.6, sg = 6, pos = [], uv = []; for (let i = 0; i < sg; i++) for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const e = (i + u) / sg, lx = (e - 0.5) * w, lz = v * 1.1 - 0.55, x = p.cx + p.nx * lx + Math.sin(h) * lz, z = p.cz + p.nz * lx + Math.cos(h) * lz; pos.push(x, G.ground(x, z) + 0.035, z); uv.push(e, v); } const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); q.computeVertexNormals(); L.push(q); }
      if (L.length) { const m = new T.Mesh(G.merge(L), new T.MeshStandardMaterial({ map: G.tex ? G.tex(c) : new T.CanvasTexture(c), roughness: 0.9, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -6 })); m.name = 'largadas'; m.receiveShadow = true; m.frustumCulled = false; G.scene.add(m); G.noReflect.push(m); C.linha = m; }
      const oa = G.onAct; G.onAct = (...a) => { const c = C.on; if (c && c.volta && me().vehicle === c.v) { c.volta = false; const hp = c.v.nitro; poe(c.v, c.r, c.i, null); c.v.mode = 'player'; c.v.nitro = hp; c.fora = c.par = 0; G.cam.yaw = c.v.h; return true; } return oa ? oa(...a) : false; };
      if (G.GPS) { const d0 = G.GPS.draw; G.GPS.draw = (g, S, w) => { const c = C.on; if (!c) return d0(g, S, w); const r = c.r; g.save(); g.lineJoin = g.lineCap = 'round'; for (const [ww, co] of [[w + 3, 'rgba(60,10,0,.8)'], [w, '#ff7a3c']]) { g.strokeStyle = co; g.lineWidth = ww; g.beginPath(); const n = Math.max(2, Math.round((r.L - c.q) / PASSO)); for (let k = 0; k <= n; k += 3) { const p = at(r, c.i + k), [x, y] = S(p.cx, p.cz); k ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); } for (const q of c.L) { const [x, y] = S(q.v.x, q.v.z); g.fillStyle = '#ff3d2e'; g.beginPath(); g.arc(x, y, w * 0.9 + 1, 0, 7); g.fill(); } g.restore(); }; }
    },
    update(dt) {
      if (C.linha) { const o = me().vehicle || me(); C.tv = (C.tv || 0) - dt; if (C.tv < 0) { C.tv = 1; C.linha.visible = ROTAS.some((r) => r.ini && Math.abs(r.ini[0] - o.x) < 220 && Math.abs(r.ini[1] - o.z) < 220); } }
      const c = C.on; if (!c) return; const r = c.r, v = c.v, a0 = c.t; c.t += dt; const N = $('crN');
      if (c.t < 0) { G.inp.thr = 0; const n = Math.ceil(-c.t); if (n < c.bip) { c.bip = n; if (n <= 3) { N.style.display = 'block'; N.textContent = n; G.sfx.play('coin', 0.4); } } if (me().vehicle === v) { v.vx = v.vz = v.vf = 0; } }
      else if (a0 < 0) { N.textContent = 'JÁ!'; N.style.display = 'block'; G.sfx.play('stunt'); } else if (c.t > 0.9 && N.style.display !== 'none') N.style.display = 'none';
      if ((G.Health && G.Health.dead) || v.burnt) return acaba('Corrida encerrada'); if (me().vehicle !== v) { c.fora2 = (c.fora2 || 0) + dt; if (c.fora2 > 6) return acaba('Você abandonou a corrida'); } else c.fora2 = 0;
      const [i, dl] = near(r, v.x, v.z, c.i, 26), p = at(r, i); c.fora = dl > p.w / 2 + 9 ? c.fora + dt : 0; if (dl < p.w / 2 + 14) { c.i = i; c.q = Math.max(0, (i - r.i0) * PASSO); }
      const passo = r.L / r.ncp, alvo = Math.min(r.L - 1, c.cp * passo);
      const ig = Math.round(abs(r, alvo)); if (c.pg !== c.cp) { c.pg = c.cp; const [A, B] = portas(); porta(A, r, ig); if (c.cp < r.ncp) porta(B, r, Math.round(abs(r, alvo + passo))); else B.visible = false; }
      const g = at(r, ig), dg = Math.hypot(v.x - g.cx, v.z - g.cz); if (c.t > 0 && (dg < g.w / 2 + 5 && c.q > alvo - 12 || c.q >= alvo && dl < p.w / 2 + 14)) { /* progress only counts beside the road, so there is no shortcut to take */ c.cp++; G.sfx.play('coin', 0.5); if (c.cp > r.ncp) return chegou(c); }
      for (const q of c.L) if (!q.q.fim && q.q.q >= r.L - 2) q.q.fim = c.t;
      c.par = Math.abs(v.vf || 0) < 1.5 && c.t > 2 ? (c.par || 0) + dt : 0; if (c.fora > 3 || c.par > 3.5) c.volta = true; else if (c.fora <= 0 && Math.abs(v.vf || 0) > 6) c.volta = false; if (c.volta && me().vehicle === v) G.actLabel = 'VOLTAR À PISTA';
      if ((c.th = (c.th || 0) - dt) <= 0) { c.th = 0.1; const pos = 1 + c.L.filter((q) => q.q.fim || q.q.q > c.q).length, m = c.metas, md = c.t < m[0] ? 'ouro ' + tempo(m[0]) : c.t < m[1] ? 'prata ' + tempo(m[1]) : c.t < m[2] ? 'bronze ' + tempo(m[2]) : 'sem medalha'; HUD.children[0].textContent = c.tr ? pos + 'º/4' : tempo(Math.max(0, c.t)); HUD.children[1].textContent = (c.tr ? tempo(Math.max(0, c.t)) : md) + ' · ' + Math.max(0, (r.L - c.q) / 1000).toFixed(1).replace('.', ',') + ' km'; }
    },
  });
})();

// ============================================================================
// SOLMAR CITY — forca.js (owner: helper "forca")
//  * restricted areas: Forte Solmar (fence, gate, runway) and the airport grounds. Step in and it is
//    5 stars at once, with siren, and they do not drop while you stay. Terminal and parking are included.
//  * real garrison: gate guards who warn, patrols, a squad on the square, tower sentries, airport
//    security. Under alarm they run to cover, lean out, shoot, chase, call reinforcements out of the
//    barracks, fall, drop the rifle. Movement comes from G.Tat (same brain as the police).
//  * solid people: nobody can be walked through (G.Ator.corpo); they step aside.
//  * own models for the GTS armoured van and the army truck (police.js drives them).
// API: G.Forca { zona(), dentro(id), rota(v), dentroJunto(v), vagas(), vivos(), vestir(v, tipo),
//      tanques(), naTela(x,y,z,r), colocar(v) (places a chasing vehicle), portaFora(x,z) (drop point outside), livre (true = areas do not react), sites }
// ============================================================================
(function () {
  const G = window.G, T = G.T, PI = Math.PI, R = Math.random, cl = G.clamp, V = (x, y, z) => new T.Vector3(x, y, z);
  const FO = (G.Forca = { livre: false, sites: [] }), CAP = 14, _a = V(), _b = V(), _c = V(), _d = V(), fr = new T.Frustum(), pm = new T.Matrix4(), sph = new T.Sphere(V(), 1), dead = () => G.Health && G.Health.dead;
  const los = (ax, ay, az, bx, by, bz) => G.rayCols(ax, ay, az, bx, by, bz) > 0.97, alvo = () => G.Player.vehicle || G.Player;
  const inP = (P, x, z) => { let k = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) k = !k; } return k; };
  FO.naTela = (x, y, z, r) => { sph.center.set(x, y, z); sph.radius = r || 1; return fr.intersectsSphere(sph); };
  const visto = (x, y, z) => { const c = G.camera.position; return FO.naTela(x, y + 1, z, 1.2) && Math.hypot(x - c.x, z - c.z) < 150 && los(c.x, c.y, c.z, x, y + 1.4, z); };

  // ================================================================ the two areas (local frames of grandes25.js)
  function montar() {
    const GR = G.Grandes, BA = GR.base, AE = GR.aero, W = (F, u, v, o) => { const p = F.W(u, v); return Object.assign({ x: p[0], z: p[1] }, o, o && o.h != null ? { h: F.a + o.h } : null); };
    // ---- Forte Solmar
    const B = { id: 'forte', F: BA, y: GR.baseY, raio: 235, teto: 70, host: 0, av: 0, avT: 0, L: [], msg: 'ÁREA MILITAR INVADIDA! 5 ESTRELAS!', aviso: 'Área restrita: as estrelas não baixam enquanto você estiver aqui',
      fala: ['Invasor na base! Fogo à vontade!', 'Alarme! Alarme! Todo mundo pra posição!'], P: [[[108, 128], [0, 108], [-100, 88], [-188, 56], [-188, -66], [108, -66]], [[-290, -66], [190, -66], [190, -108], [-290, -108]]] };
    const gx = 23, gz = 112, s = (tipo, v, way, o) => B.L.push(Object.assign({ tipo, k: 'man', dress: ['eb1', 'eb2', 'eb3'][v % 3], wid: 'parafal', hp: 130, way }, o)), p = (u, v, o) => W(BA, u, v, o);
    s('portao', 0, [p(gx + 4.4, gz + 1.4, { wait: 1e9, h: 0.15 })]); s('portao', 1, [p(gx - 6, gz + 1, { wait: 1e9, h: -0.15 })]); s('ronda', 2, [p(gx + 6, gz - 7, { wait: 9, h: 0 }), p(gx - 6, gz - 7, { wait: 9, h: 0 })]);
    s('ronda', 0, [p(60, 98, { wait: 3, h: 0 }), p(-36, 66, { wait: 4, h: 0 })]); s('ronda', 1, [p(61.5, 97, { wait: 3, h: 0 }), p(-34.5, 65, { wait: 4, h: 0 })]);
    for (let i = 0; i < 4; i++) s('forma', i, [p(33 + i * 4.4, 46, { wait: 1e9, h: PI })]); s('forma', 1, [p(39.6, 40, { wait: 1e9, h: 0 })], { chefe: 1 });
    s('ronda', 1, [p(-60, -27, { wait: 6, h: PI }), p(-100, -27, { wait: 6, h: PI }), p(-150, -27, { wait: 6, h: PI })]); s('ronda', 2, [p(10, -48, { wait: 6, h: PI }), p(92, -48, { wait: 6, h: PI })]);
    for (const [x, z] of [[101, 118], [-181, 47], [101, -59], [-181, -59], [-52, 90]]) s('torre', x + 400, [p(x, z, { wait: 1e9, h: Math.atan2(x, z) })], { y: B.y + 8.25, cx: 0 });
    for (let i = 0; i < 8; i++) s('reforco', i, null);
    B.portas = [[-58, 61], [-106, 54], [-154, 47], [-62, 15], [-112, 11], [40, 4], [34, -16], [78, -16]].map((q) => BA.W(q[0], q[1])); B.gate = BA.W(gx, gz); B.fora = BA.W(gx, gz + 22); B.entra = BA.W(gx, gz - 16); B.guarda = BA.W(gx, gz + 6);
    B.tanques = [[-10, -10], [66, 60], [-130, -40], [-30, 26], [90, -40], [-150, -50], [10, 70]].map((q) => BA.W(q[0], q[1]));
    // ---- airport: terminal, parking, apron, taxiways and runway
    const A = { id: 'aero', F: AE, y: GR.aeroY, raio: 300, teto: 26, host: 0, av: 0, avT: 0, L: [], msg: 'INVASÃO DO AEROPORTO! 5 ESTRELAS!', aviso: 'Área restrita: as estrelas não baixam enquanto você estiver no aeroporto',
      fala: ['Invasor no pátio! Fecha tudo!', 'Atenção, todas as unidades: invasão na pista!'], P: [[[-108, 54], [60, 32], [110, 18], [110, -20], [-108, -20]], [[-190, -20], [190, -20], [190, -215], [-190, -215]], [[-404, -215], [364, -215], [364, -322], [-404, -322]], [[-530, -316], [386, -316], [386, -366], [-530, -366]]] };
    const q = (u, v, o) => W(AE, u, v, o), e = (tipo, v, way, o) => A.L.push(Object.assign({ tipo, k: 'man', dress: ['pm3', 'pm1', 'pm2'][v % 3], wid: v % 3 === 1 ? 'parafal' : 'glock', hp: 110, way }, o));
    e('ronda', 0, [q(-40, -66, { wait: 6, h: PI }), q(-8, -66, { wait: 6, h: PI })]); e('ronda', 1, [q(38, -66, { wait: 7, h: PI }), q(70, -67, { wait: 5, h: PI })]); e('portao', 1, [q(-92, -26, { wait: 1e9, h: 0 })]); e('ronda', 2, [q(-96, -76, { wait: 4, h: PI }), q(-96, -130, { wait: 5, h: PI })]); e('ronda', 1, [q(104, -80, { wait: 4, h: PI }), q(104, -150, { wait: 5, h: PI })]); e('ronda', 0, [q(-20, -205, { wait: 5, h: PI }), q(40, -205, { wait: 5, h: PI })]);
    for (let i = 0; i < 6; i++) e('reforco', i, null);
    A.portas = [[-145, -66], [-145, -118], [145, -66], [145, -118], [0, -64], [-56, -64], [56, -64], [-92, -40]].map((t) => AE.W(t[0], t[1])); A.gate = AE.W(-90, -20); A.fora = AE.W(-90, 14); A.entra = AE.W(-90, -72); A.guarda = AE.W(-92, -20);
    A.tanques = [[-90, -60], [-130, -150], [130, -150], [-60, -230], [90, -230], [-300, -250], [300, -250]].map((t) => AE.W(t[0], t[1]));
    for (const S of [B, A]) { S.c = Math.max(...S.P.map((k) => Math.max(...k.map((z) => Math.hypot(z[0], z[1]))))) + 5; S.vivos = []; S.sel = []; S.nR = 0; S.reT = 0; for (const r of S.L) { r.S = S; r.lei = 1; r.brain = (a, dt) => cerebro(a, dt, r); r.onHurt = ferido; r.onMorte = morreu; if (r.way) { r.x = r.way[0].x; r.z = r.way[0].z; r.h = r.way[0].h || 0; r.wi = 0; r.wt = r.way[0].wait ? r.way[0].wait * R() : 0; if (r.y != null) { r.cx = r.x; r.cz = r.z; } } } }
    FO.sites = [B, A];
    // the plain guards of grandes25.js give way to these
    for (let i = GR.pessoas.length - 1; i >= 0; i--) if (GR.pessoas[i].F === BA && GR.pessoas[i].L.some((r) => r.arma)) { const g = GR.pessoas[i]; if (g.on) G.Ator.dispensar(g.L); for (const r of g.L) if (r.g) r.g.visible = false; GR.pessoas.splice(i, 1); }
    placas(B, A);
  }
  const dentro = (S, x, z, y) => { const F = S.F; if (Math.abs(x - F.x) > S.c || Math.abs(z - F.z) > S.c || y - S.y > S.teto || y < S.y - 6) return false; const l = F.L(x, z); for (const P of S.P) if (inP(P, l[0], l[1])) return true; return false; };
  let zAt = null; FO.zona = () => zAt; FO.dentro = (id) => { const S = FO.sites.find((q) => q.id === id), o = alvo(); return !!S && dentro(S, o.x, o.z, o.y); };
  FO.tanques = () => zAt && zAt.tanques;

  // way round the buildings inside the area: distance field from the player on a 4 m grid (local frame), worked out a few
  // hundred cells per frame; every vehicle in there just rolls downhill
  const CE = 4, RAIO = 34, VZ = [1, 0, -1, 0, 0, 1, 0, -1], CP = { S: null, A: null, B: null, q: null, i: 0, n: 0, t: 0, ok: false, cu: 0, cv: 0 };
  function campo(S) {
    if (CP.S !== S) { let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const P of S.P) for (const p of P) { u0 = Math.min(u0, p[0]); u1 = Math.max(u1, p[0]); v0 = Math.min(v0, p[1]); v1 = Math.max(v1, p[1]); } S.gr = S.gr || { u0, v0, w: Math.ceil((u1 - u0) / CE), h: Math.ceil((v1 - v0) / CE) }; const N = S.gr.w * S.gr.h; if (!S.gr.f) S.gr.f = new Uint8Array(N); CP.S = S; CP.A = new Int16Array(N).fill(-1); CP.B = new Int16Array(N); CP.q = new Int32Array(N); CP.t = 0; CP.n = CP.i = 0; CP.ok = false; }
    const g = S.gr, o = alvo(), B = CP.B, q = CP.q; if (CP.i >= CP.n) { if (CP.n) { CP.B = CP.A; CP.A = B; CP.n = CP.i = 0; CP.ok = true; CP.t = G.clock + 0.8; return; } if (G.clock < CP.t) return; const l = S.F.L(o.x, o.z), a = cl(Math.floor((l[0] - g.u0) / CE), 0, g.w - 1), b = cl(Math.floor((l[1] - g.v0) / CE), 0, g.h - 1); CP.cu = a; CP.cv = b; CP.B.fill(-1); CP.B[b * g.w + a] = 0; q[0] = b * g.w + a; CP.n = 1; CP.i = 0; }
    let test = 160; const C = CP.B; for (let k = 0; k < 420 && CP.i < CP.n && test > 0; k++) { const c = q[CP.i++], a = c % g.w, b = (c / g.w) | 0; for (let e = 0; e < 8; e += 2) { const x = a + VZ[e], y = b + VZ[e + 1]; if (x < 0 || y < 0 || x >= g.w || y >= g.h || Math.abs(x - CP.cu) > RAIO || Math.abs(y - CP.cv) > RAIO) continue; const j = y * g.w + x; if (C[j] >= 0) continue; if (!g.f[j]) { test--; const u = g.u0 + (x + 0.5) * CE, v = g.v0 + (y + 0.5) * CE, p = S.F.W(u, v); let d = false; for (const P of S.P) if (inP(P, u, v)) d = true; g.f[j] = d && !G.pushOut({ x: p[0], z: p[1] }, 1.7, S.y + 0.6) ? 1 : 2; } if (g.f[j] === 2) continue; C[j] = C[c] + 1; q[CP.n++] = j; } }
  }
  function desce(S, v) { // sets RZ to a point ~12 m further down the way; false = drive straight at him
    if (!CP.ok || CP.S !== S) return false; const g = S.gr, l = S.F.L(v.x, v.z); let a = Math.floor((l[0] - g.u0) / CE), b = Math.floor((l[1] - g.v0) / CE), c = -1, bd = 1e9; const at = (x, y) => x < 0 || y < 0 || x >= g.w || y >= g.h ? -1 : CP.A[y * g.w + x];
    for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) { const d = at(a + x, b + y); if (d >= 0 && d + (x || y ? 1.5 : 0) < bd) { bd = d + (x || y ? 1.5 : 0); c = (b + y) * g.w + a + x; } } if (c < 0) return false; if (CP.A[c] < 4) return false;
    a = c % g.w; b = (c / g.w) | 0; for (let k = 0; k < 4; k++) { const d = at(a, b); let m = d, na = a, nb = b; for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) { const e = at(a + x, b + y); if (e < 0 || e >= m || x && y && (at(a + x, b) < 0 || at(a, b + y) < 0)) continue; m = e; na = a + x; nb = b + y; } if (na === a && nb === b) break; a = na; b = nb; }
    const p = S.F.W(g.u0 + (a + 0.5) * CE, g.v0 + (b + 0.5) * CE); RZ.x = p[0]; RZ.z = p[1]; return true;
  }
  // vehicles that chase into a walled area: road to the gate → through it → straight at the player
  const RZ = { x: 0, z: 0, vx: 0, vz: 0, reto: false, fim: false };
  FO.rota = (v) => {
    const S = zAt; if (!S) { if (v.zg) { for (const q of FO.sites) if (dentro(q, v.x, v.z, v.y)) { RZ.x = q.fora[0]; RZ.z = q.fora[1]; if (Math.hypot(v.x - q.entra[0], v.z - q.entra[1]) < 9) v.zg = 2; if (v.zg !== 2) { RZ.x = q.entra[0]; RZ.z = q.entra[1]; } RZ.reto = true; RZ.fim = false; return RZ; } v.zg = 0; } return null; }
    const o = alvo(); if (dentro(S, v.x, v.z, v.y)) { v.zg = 1; RZ.reto = true; RZ.fim = !desce(S, v); if (RZ.fim) { RZ.x = o.x; RZ.z = o.z; } return RZ; }
    const d = Math.hypot(v.x - S.fora[0], v.z - S.fora[1]); if (d < 9) v.zg = 1; else if (d > 60) v.zg = 0; const p = v.zg === 1 ? S.entra : S.fora, q = v._nav; RZ.x = p[0]; RZ.z = p[1]; RZ.reto = v.zg === 1 || d < 30 || d < 80 && (v.pt === 1 || !!q && !!q.p && q.i >= q.p.length - 1); v.pt = RZ.reto ? 1 : 0; RZ.fim = false; return RZ;
  };
  // puts a chasing vehicle on a street (or, inside a restricted area, on its own yard) 80-200 m away, off the screen and with a
  // short way to the player. false = no place this time, try again later
  const oculto = (x, y, z) => { const c = G.camera.position; return !FO.naTela(x, y + 1, z, 3.5) || !los(c.x, c.y, c.z, x, y + 1.6, z); };
  const livreV = (v, x, y, z) => { if (G.pushOut({ x, z }, 1.9, y + 0.6)) return false; for (const u of G.Veh.list) if (u !== v && !u.hidden && Math.abs(u.x - x) < 7 && Math.abs(u.z - z) < 7) return false; return true; };
  FO.colocar = (v) => {
    const o = alvo(), S = zAt; let B = null, bs = 1e9, np = 0; const poe = (x, z, h, vf, zg) => { v.x = x; v.z = z; v.h = h; v.y = G.ground(x, z); v.vf = vf; v.vx = Math.sin(h) * vf; v.vz = Math.cos(h) * vf; v.vy = 0; v.air = 0; v.spin = v.stun = v.pitch = v.roll = 0; v.pg = G.smoothGround(x, z); v.path = v.wp = v._nav = null; v.hidden = false; v.stk = v.stuckT = v.backT = 0; v.zg = zg; v.pt = 0; return true; };
    if (S && R() < 0.6) { const n = S.tanques.length, i0 = (R() * n) | 0; for (let i = 0; i < n; i++) { const p = S.tanques[(i + i0) % n], x = p[0] + R() * 6 - 3, z = p[1] + R() * 6 - 3, d = Math.hypot(x - o.x, z - o.z); if (d < 70 || d > 210 || !oculto(x, S.y, z) || !livreV(v, x, S.y, z)) continue; return poe(x, z, Math.atan2(o.x - x, o.z - z), 3, 1); } }
    const cx = S ? S.fora[0] : o.x, cz = S ? S.fora[1] : o.z, gx = S ? S.fora[0] : o.x, gz = S ? S.fora[1] : o.z;
    for (let q = 0; q < 26 && np < 3; q++) {
      const a = R() * 6.283, D = S ? 20 + R() * 130 : 85 + R() * 115, r = G.roadAt(cx + Math.sin(a) * D, cz + Math.cos(a) * D); if (!r || r.wet || r.d > 45 || r.o.w < 5.5) continue;
      const A = r.o.P[r.i - 1], C = r.o.P[r.i], l = Math.hypot(C[0] - A[0], C[1] - A[1]) || 1; let ux = (C[0] - A[0]) / l, uz = (C[1] - A[1]) / l, x = A[0] + (C[0] - A[0]) * r.t, z = A[1] + (C[1] - A[1]) * r.t; const d = Math.hypot(x - o.x, z - o.z); if (d < 80 || d > (S ? 330 : 215)) continue; const y = G.ground(x, z); if (!oculto(x, y, z)) continue;
      np++; const p = G.GPS && G.GPS.path ? G.GPS.path(x, z, gx, gz) : null; let L = 0, sg = ux * (gx - x) + uz * (gz - z) > 0 ? 1 : -1; if (p && p.length) { let px = x, pz = z; for (const e of p) { L += Math.hypot(e[0] - px, e[1] - pz); px = e[0]; pz = e[1]; } const e = p[Math.min(1, p.length - 1)]; if (Math.hypot(e[0] - x, e[1] - z) > 6) sg = ux * (e[0] - x) + uz * (e[1] - z) > 0 ? 1 : -1; } else L = d * 3;
      ux *= sg; uz *= sg; x += -uz * r.o.w * 0.22; z += ux * r.o.w * 0.22; if (L >= bs || !livreV(v, x, y, z)) continue; bs = L; B = [x, z, Math.atan2(ux, uz)]; if (L < d * 1.7) break;
    }
    return B && bs < 900 ? poe(B[0], B[1], B[2], 10, null) : false;
  };
  // the big map, the taxi and the phone never drop him inside a restricted area
  FO.portaFora = (x, z) => { for (const S of FO.sites) if (dentro(S, x, z, S.y)) return S.fora; return null; };
  // may this cruiser stop and unload here? (not on the other side of the wall)
  FO.dentroJunto = (v) => { if (!zAt) return true; if (dentro(zAt, v.x, v.z, v.y) && CP.ok && CP.S === zAt) { const g = zAt.gr, l = zAt.F.L(v.x, v.z), d = CP.A[Math.floor((l[1] - g.v0) / CE) * g.w + Math.floor((l[0] - g.u0) / CE)]; if (d >= 0 && d < 10) return true; } const o = alvo(); return los(v.x, v.y + 1.6, v.z, o.x, o.y + 1.3, o.z); };

  // ================================================================ counts
  FO.veem = (o) => { for (const S of FO.sites) if (S.host) for (const r of S.vivos) if (r.a && !r.a.dead && r.a.ve && Math.hypot(r.a.x - o.x, r.a.z - o.z) < 90) return true; return false; }; // a soldier has him in sight
  FO.vivos = () => { let n = 0; if (G.Police) for (const o of G.Police.officers) if (o.active && !o.dead && !o.inCar) n++; for (const S of FO.sites) for (const r of S.vivos) if (r.a && !r.a.dead) n++; return n; };
  FO.vagas = () => Math.max(0, CAP - FO.vivos());

  // ================================================================ alarm
  function alarme(S, quieto) {
    if (!S.host) { S.host = 1; S.t0 = G.clock; S.reT = 4; S.av = 0; if (!quieto) { G.toast(S.msg, 3); aviso(S.aviso, 6); } if (G.voiceLine) G.voiceLine('semvoz', S.fala[(R() * S.fala.length) | 0], 0); for (const r of S.L) r.at = 0.15 + R() * 0.7; }
    if (G.Police) G.Police.manter(5.1);
  }
  function calma(S) { S.host = 0; for (const r of S.L) if (r.a) { if (G.Tat) G.Tat.done(r.a); r.a.fy = r.y; r.a.e.threat = 0; } }
  function ferido(a, src) { const S = a.role.S; a.flinch = 0.3; if (!S.host && (src === 'player' || src === 'car')) alarme(S); if (src === 'player' && G.crime) G.crime(0.3, 'shootcop'); if (R() < 0.25) grita(a, ['Tô ferido!', 'Fui atingido! Me cobre!']); }
  function morreu(a, src, dir) { const r = a.role; r.tM = G.clock; if (a.arma) a.arma.visible = false; G.Combat.dropGun(r.wid, a.x + dir.x * 0.8, a.z + dir.z * 0.8); if ((src === 'player' || src === 'car') && G.crime) G.crime(0.6, 'killcop'); const o = r.S.vivos.find((q) => q !== r && q.a && !q.a.dead); if (o) grita(o.a, ['Homem abatido! Homem abatido!', 'Perdemos um! Fecha o cerco!']); }
  let gT = 0; const grita = (a, L, gap = 3.5) => { const P = G.Player, d = Math.hypot(a.x - P.x, a.z - P.z); if (G.clock < gT || d > 45 || !G.voiceLine) return; gT = G.clock + gap; G.voiceLine('semvoz', L[(R() * L.length) | 0], d); };

  // small red banner under the stars
  let bn = null, bnT = 0; function aviso(t, s) { if (!bn) { bn = document.createElement('div'); bn.style.cssText = 'position:fixed;left:50%;top:calc(max(8px,env(safe-area-inset-top)) + 62px);transform:translateX(-50%);z-index:11;pointer-events:none;font:700 15px "Barlow Condensed",sans-serif;letter-spacing:.4px;color:#fff;background:rgba(150,16,12,.82);padding:4px 12px;border-radius:6px;opacity:0;transition:opacity .25s;white-space:nowrap'; document.body.appendChild(bn); } bn.textContent = t; bn.style.opacity = 1; bnT = s; }

  // wailing base siren (one voice)
  let SR = null; function sirene(v) { const ac = G.AC; if (!ac || !G.sfxOut || !SR && v <= 0) return; if (!SR) { const o = ac.createOscillator(), l = ac.createOscillator(), lg = ac.createGain(), f = ac.createBiquadFilter(), g = ac.createGain(); o.type = 'sawtooth'; o.frequency.value = 560; l.frequency.value = 0.16; lg.gain.value = 210; l.connect(lg); lg.connect(o.frequency); f.type = 'lowpass'; f.frequency.value = 1500; g.gain.value = 0; o.connect(f); f.connect(g); g.connect(G.sfxOut); o.start(); l.start(); SR = { g, v: 0 }; } if (Math.abs(SR.v - v) > 0.004) { SR.v = v; SR.g.gain.setTargetAtTime(v, ac.currentTime, 0.5); } }

  // ================================================================ soldiers
  const arma = (a, id) => { const L = a.armas || (a.armas = {}); if (a.arma && a.arma !== L[id]) a.arma.visible = false; return (a.arma = L[id] || (L[id] = G.Combat.makeGun(id))); };
  // pose after the animation: rifle low / aimed; guards raise the open left hand when they warn
  function pose(a) {
    const r = a.role, C = G.Combat; if (!r) return; const g = arma(a, r.wid), rifle = C.W[r.wid].hold === 'rifle', P = G.Player, o = alvo(); g.visible = a.c.root.visible;
    if (a.mira) _d.set(o.x - a.x, o.y + (P.vehicle ? 1 : P.fall ? 0.4 : 1.25) - (a.y + (a.low ? 1 : 1.45)), o.z - a.z).normalize(); else _d.set(Math.sin(a.h), 0, Math.cos(a.h)); if (a.flinch > 0) _d.y += a.flinch * 0.8;
    C.pose(a.c, { mode: a.mira ? 'aim' : 'low', dir: _d, gun: g, hold: rifle ? 'rifle' : 'pistol' });
    if (a.palma) { const { bone, dirL } = G.Ator, b = a.bm, h = a.c.root.rotation.y; bone(b.LeftArm, b.LeftForeArm, dirL(h, 0.28, 0.05, 1)); bone(b.LeftForeArm, b.LeftHand, dirL(h, 0.02, 0.35, 1)); bone(b.LeftHand, b.LeftHandMiddle1 || b.LeftHandIndex1, dirL(h, 0, 1, 0.12)); }
  }
  function cerebro(a, dt, r) {
    const S = r.S; a.tatico = true; a.after = pose; a.sp = 0; a.low = a.mira = a.palma = false; a.flinch = Math.max(0, a.flinch - dt); a.e.threat = S.host ? 3 : 0;
    if (S.host && !dead()) { if (r.at > 0) { r.at -= dt; vira(a, alvo(), dt, 7); } else luta(a, dt, r); } else paz(a, dt, r); r.x = a.x; r.z = a.z; r.h = a.h;
  }
  const vira = (a, o, dt, k) => { a.h += G.angD(a.h, Math.atan2(o.x - a.x, o.z - a.z)) * Math.min(1, dt * k); };
  function anda(a, x, z, sp, dt, r) { // walk towards a point; true = there
    const dx = x - a.x, dz = z - a.z, d = Math.hypot(dx, dz); if (d < 0.25) return true; const m = Math.min(d, sp * dt), x0 = a.x, z0 = a.z; a.x += dx / d * m; a.z += dz / d * m; G.pushOut(a, 0.28, a.y + 0.3); const real = Math.hypot(a.x - x0, a.z - z0); r.pr = real < m * 0.35 ? (r.pr || 0) + dt : 0; a.h += G.angD(a.h, Math.atan2(dx, dz)) * Math.min(1, dt * 7); a.sp = sp; return false;
  }
  function paz(a, dt, r) {
    const S = r.S, o = alvo(); if (r.y != null) { const w = r.way[0]; if (Math.hypot(w.x - a.x, w.z - a.z) > 0.2) { a.x += (w.x - a.x) * Math.min(1, dt); a.z += (w.z - a.z) * Math.min(1, dt); } const d = Math.hypot(o.x - a.x, o.z - a.z); if (d < 60) vira(a, o, dt, 2); else a.h += G.angD(a.h, (w.h || 0) + Math.sin(G.clock * 0.35 + r.cx) * 0.9) * Math.min(1, dt * 2); return; }
    if (r.tipo === 'portao' && S.av) { vira(a, o, dt, 5); a.palma = S.av === 1; a.mira = S.av > 1; const w = r.way[0]; if (Math.hypot(w.x - a.x, w.z - a.z) > 1.4) anda(a, w.x, w.z, 1.4, dt, r); return; }
    if (!r.way) { const p = S.portas[r.pt || 0]; if (anda(a, p[0], p[1], 1.5, dt, r) || r.pr > 2) { r.sai = 1; } return; }
    const w = r.way[r.wi], nx = () => { r.wi = (r.wi + 1) % r.way.length; r.pr = 0; };
    if (r.wt > 0 && Math.hypot(w.x - a.x, w.z - a.z) < 0.7) { r.wt -= dt; const d = Math.hypot(o.x - a.x, o.z - a.z); if (d < 7 && !zAt && r.tipo !== 'forma') vira(a, o, dt, 4); else if (w.h != null) a.h += G.angD(a.h, w.h) * Math.min(1, dt * 4); if (r.wt <= 0) nx(); }
    else if (anda(a, w.x, w.z, 1.35, dt, r)) { if (w.wait) r.wt = w.wait * (0.7 + R() * 0.6); else nx(); } else if (r.pr > 1.5) { if (r.way.length > 1) nx(); else { r.pr = 0; r.wt = 0; if (!visto(a.x, a.y, a.z) && !visto(w.x, a.y, w.z)) { a.x = w.x; a.z = w.z; } } }
  }
  // at most 4 rifles on the player at a time (3 while the alarm is fresh): hard, but he gets the time to react
  let tiros = 0, tT = 0; const passe = (a, S) => { if (a.fz > G.clock) return true; if (tiros >= (G.clock - S.t0 < 8 ? 3 : 4)) return false; tiros++; a.fz = G.clock + 1.5; return true; };
  const OP = { cop: false, brave: 0.85, adv: 14, max: 17, run: 5 };
  function luta(a, dt, r) {
    const S = r.S, P = G.Player, o = alvo(), dx = o.x - a.x, dz = o.z - a.z, d = Math.hypot(dx, dz), ar = !!P.vehicle && o.y - Math.max(G.smoothGround(o.x, o.z), S.y - 3) > 6; let fogo = false;
    a.vT = (a.vT || 0) - dt; if (a.vT <= 0) { a.vT = 0.25 + R() * 0.1; a.ve = d < 140 && los(a.x, a.y + 1.5, a.z, o.x, o.y + 1.2, o.z); }
    if (r.y != null) { // tower: goes to the parapet on the player's side, kneels behind it between bursts
      const e = Math.max(Math.abs(dx), Math.abs(dz), 1), c = S.F.c, s = S.F.s, u = cl((dx * c - dz * s) / d * 2.4, -1.65, 1.65), v = cl((dx * s + dz * c) / d * 2.4, -1.65, 1.65), tx = r.cx + u * c + v * s, tz = r.cz - u * s + v * c, ex = tx - a.x, ez = tz - a.z, l = Math.hypot(ex, ez); void e; if (l > 0.12) { const m = Math.min(l, 1.8 * dt); a.x += ex / l * m; a.z += ez / l * m; a.sp = 1.8; }
      vira(a, o, dt, 8); a.tt = (a.tt || 0) - dt; if (a.tt < -2.2) a.tt = 1.6 + R() * 2.5; a.low = a.tt < 0; a.mira = !a.low && d < 150; fogo = a.mira && l < 0.4; if (fogo) a.ve = a.vT > 0 && a.ve || los(a.x + dx / d * 0.9, a.y + 1.4, a.z + dz / d * 0.9, o.x, o.y + 1, o.z);
    } else if (ar) { vira(a, o, dt, 8); a.low = r.wi === 1; a.mira = a.ve; fogo = a.ve && d < 130; if (!a.ve && d > 25) anda(a, o.x, o.z, 4, dt, r); }
    else {
      OP.adv = r.tipo === 'reforco' ? 9 : 15; OP.run = d > 40 ? 5.6 : 4.8; const q = G.Tat.step(a, o === P ? P : (_c.set(o.x, o.y, o.z), _c), dt, OP); a.sp = q.sp; a.low = q.crouch; a.mira = q.aim; fogo = q.fire; a.h += G.angD(a.h, q.face) * Math.min(1, dt * 10); if (a.mira && Math.abs(G.angD(a.h, Math.atan2(dx, dz))) > 1.2) a.mira = fogo = false;
      if (d < 1.5 && !P.vehicle && !P.fall && P.hit && a.ve) { a.cor = (a.cor || 0) - dt; if (a.cor < 0) { a.cor = 2.4; G.Combat.sound('punch', a.x, a.y + 1, a.z, 0.8); if (G.Health) { G.Health.damage(9, 'coronhada'); G.Health.hitFrom(a.x, a.z); } G.shake(0.25); P.vx += dx / (d || 1) * 3; P.vz += dz / (d || 1) * 3; } }
      if (R() < dt * 0.07) grita(a, a.mira ? ['Contato! Contato à frente!', 'Segura ele aí!', 'Larga a arma! Deita no chão!'] : ['Flanqueia pela direita!', 'Avança! Avança!', 'Me dá cobertura!', 'Recarregando!']);
    }
    a.cd -= dt; if (!fogo || a.cd > 0 || d > 150 || !a.ve || a.flinch > 0.1) return;
    if (!passe(a, S)) { a.cd = 0.3 + R() * 0.4; return; }
    if (a.burst <= 0) { a.burst = r.wid === 'parafal' ? 3 + ((R() * 3) | 0) : 2 + ((R() * 2) | 0); a.cd = 0.12; if (amigo(a, dx / d, dz / d, d)) a.cd = 0.5; return; }
    const g = a.arma, C = G.Combat, my = a.low ? 1 : 1.43; if (g && g.visible) { g.updateMatrixWorld(true); g.localToWorld(_a.set(0, 0.04, C.W[r.wid].muzzle)); } else _a.set(a.x + dx / d * 0.8, a.y + my, a.z + dz / d * 0.8);
    _b.set(o.x, o.y + (P.vehicle ? 1 : P.fall ? 0.4 : 1.2), o.z); const sp = Math.min(40, Math.hypot(o.vx || 0, o.vz || 0)); if (los(_a.x, _a.y, _a.z, _b.x, _b.y, _b.z)) C.npcFire(a.e, _a.clone(), r.wid, _b.clone(), (0.36 + d * 0.022 + sp * 0.06) * (1 + 1.4 * Math.max(0, 1 - (G.clock - S.t0) / 9)), { dmgMul: r.wid === 'parafal' ? 0.27 : 0.4 }); else a.ve = false;
    a.burst--; a.cd = a.burst > 0 ? (r.wid === 'parafal' ? 0.12 : 0.27) : 0.9 + R() * 1.2;
  }
  // a comrade in the line of fire?
  function amigo(a, ux, uz, d) { const f = (o) => { const x = o.x - a.x, z = o.z - a.z, t = x * ux + z * uz; return t > 0.5 && t < d && Math.abs(x * uz - z * ux) < 0.5; }; for (const r of a.role.S.vivos) if (r.a && r.a !== a && !r.a.dead && r.a.y === a.y && f(r.a)) return true; for (const o of G.Police.officers) if (o.active && !o.dead && !o.inCar && f(o)) return true; return false; }

  // ---------------------------------------------------------------- who is on duty (never pops in or out in front of the camera)
  let selT = 0;
  function escala(S, dt) {
    const o = alvo(), dS = Math.hypot(o.x - S.F.x, o.z - S.F.z), on = !G.sub && dS < S.raio + 130; if (!on) { if (S.on || S.sel.length) { G.Ator.dispensar(S.L); S.vivos.length = S.sel.length = 0; S.on = false; for (const r of S.L) { r.morto = 0; volta(r); } } return; }
    S.reT -= dt;
    if (selT <= 0) {
      const novo = !S.on; S.on = true; S.sel.length = 0; const MX = S.host ? 8 : CAP; let vagas = CAP, nS = 0; for (const c of G.Police.officers) if (c.active && !c.dead && !c.inCar) vagas--; if (S.host) vagas = Math.max(4, vagas); vagas = Math.min(MX, vagas); for (const r of S.L) if (r.a && !r.a.dead) { vagas--; nS++; } // 8 soldiers at most in a fight: the rest of the places are for whoever arrives by car
      for (const r of S.L) {
        const a = r.a, d = r.x == null ? 1e9 : Math.hypot(r.x - o.x, r.z - o.z);
        if (a) { const fora = !visto(a.x, a.y, a.z); if (a.dead ? fora && G.clock - r.tM > 8 || G.clock - r.tM > 60 && fora : r.sai && fora || nS > MX && d > 50 && fora && nS-- || d > 150 && fora || d > 230) { G.Ator.dispensar([r]); r.sai = 0; if (!r.way) { r.x = null; r.morto = 0; } continue; } S.sel.push(r); continue; }
        if (!r.way || vagas <= 0 || r.morto) { if (r.morto && !S.host && dS > S.raio) { r.morto = 0; volta(r); } continue; }
        if (d < (S.host ? 120 : 105) && (novo || d > 70 || !visto(r.x, r.y == null ? S.y : r.y, r.z))) { S.sel.push(r); vagas--; }
      }
      // reinforcements out of the barracks doors
      if (S.host && S.reT <= 0 && vagas > 0 && !dead()) { const r = S.L.find((q) => !q.way && !q.a && !(q.morto && G.clock - (q.tM || 0) < 5)); if (r) { let b = -1, bd = 1e9; S.portas.forEach((p, i) => { const d = Math.hypot(p[0] - o.x, p[1] - o.z); if (d > 22 && d < 150 && d < bd && !visto(p[0], S.y, p[1])) { bd = d; b = i; } }); if (b >= 0) { r.pt = b; r.x = S.portas[b][0] + (R() - 0.5); r.z = S.portas[b][1] + (R() - 0.5); r.morto = 0; r.at = 0; r.sai = 0; S.sel.push(r); S.reT = 3.5 + R() * 3; } else S.reT = 1.5; } }
    }
    G.Ator.roles(S.sel, dt); S.vivos.length = 0; for (const r of S.sel) if (r.a) { S.vivos.push(r); if ((r.a.dead || r.a.fall) && r.a.arma) r.a.arma.visible = false; }
    // soldiers keep an arm's length from each other
    for (let i = 0; i < S.vivos.length; i++) { const a = S.vivos[i].a; if (a.dead || a.fall || a.fy != null) continue; for (let j = 0; j < i; j++) { const b = S.vivos[j].a, x = a.x - b.x, z = a.z - b.z, d = Math.hypot(x, z); if (b.dead || b.fall || d > 0.75 || d < 1e-3) continue; const k = (0.75 - d) * 0.5; a.x += x / d * k; a.z += z / d * k; if (b.fy == null) { b.x -= x / d * k; b.z -= z / d * k; } } }
  }
  function volta(r) { if (!r.way) { r.x = null; return; } r.x = r.way[0].x; r.z = r.way[0].z; r.h = r.way[0].h || 0; r.wi = 0; r.wt = (r.way[0].wait || 0) * R(); }

  // gate: they see you coming, tell you to turn round, then aim
  function portao(S, dt) {
    if (S.host || zAt || dead() || G.sub) { S.av = 0; return; } const o = alvo(), d = Math.hypot(o.x - S.guarda[0], o.z - S.guarda[1]), g = S.L.find((r) => r.tipo === 'portao' && r.a && !r.a.dead); S.avT -= dt;
    if (!g || d > (S.av ? 21 : 15) || Math.abs(o.y - S.y) > 5) { if (S.av && d > 24) S.av = 0; if (d > 30) S.avT = 0; return; }
    if (S.id === 'aero' && !S.av && d > 9) return;
    if (!S.av || S.avT <= 0) { if (S.av === 1 || S.avT <= 0 && S.av) S.av = 2; else S.av = 1; S.avT = 6.5; G.voiceLine('semvoz', S.av === 1 ? (S.id === 'aero' ? 'Área restrita! Só funcionário! Dá meia-volta!' : 'Área militar! Dá meia-volta!') : 'Último aviso! Mais um passo e a gente atira!', d); }
  }

  // ================================================================ own models: GTS armoured van and army truck
  const bx = (L, w, h, d, x, y, z, c, ry) => { const g = new T.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z); L.push(liso(g, c)); }, liso = (g, c) => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); return G.colorize(g, c); };
  const cil = (L, r, len, x, y, z, c, eixo, n = 14, r2 = r) => { const g = new T.CylinderGeometry(r2, r, len, n); if (eixo === 'x') g.rotateZ(PI / 2); else if (eixo === 'z') g.rotateX(PI / 2); g.translate(x, y, z); L.push(liso(g, c)); };
  // block with different size at the bottom and at the top (armour plates lean in)
  const tronco = (L, a, b, c) => { const [hw0, z0, z1, y0] = a, [hw1, t0, t1, y1] = b, v = [[-hw0, y0, z0], [hw0, y0, z0], [hw0, y0, z1], [-hw0, y0, z1], [-hw1, y1, t0], [hw1, y1, t0], [hw1, y1, t1], [-hw1, y1, t1]], p = []; for (const f of [[3, 2, 6, 7], [1, 0, 4, 5], [2, 1, 5, 6], [0, 3, 7, 4], [7, 6, 5, 4], [0, 1, 2, 3]]) for (const i of [0, 1, 2, 0, 2, 3]) p.push(...v[f[i]]); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); L.push(G.colorize(g, c)); };
  const pla = (L, a, b, c, d, cor) => { const p = []; for (const q of [a, b, c, a, c, d]) p.push(...q); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); L.push(G.colorize(g, cor)); };
  const roda = (r, w, x, tw) => { const L = []; for (const s of [-1, 1]) for (const e of tw ? [0, 1] : [0]) { const u = s * (x - e * (w + 0.05)); cil(L, r, w * 0.72, u, 0, 0, '#17181a', 'x', 18); cil(L, r * 0.93, w, u, 0, 0, '#1f2023', 'x', 18); if (!e) { cil(L, r * 0.56, 0.03, u + s * w * 0.5, 0, 0, '#5b5f62', 'x', 14); cil(L, r * 0.2, 0.06, u + s * w * 0.53, 0, 0, '#2c2e30', 'x', 8); for (let i = 0; i < 8; i++) { const q = i * PI / 4; bx(L, 0.03, 0.05, 0.05, u + s * w * 0.53, Math.sin(q) * r * 0.38, Math.cos(q) * r * 0.38, '#8d9092'); } } for (let i = 0; i < 12; i++) { const q = i * PI / 6, g = new T.BoxGeometry(w * 0.98, 0.05, 0.09).translate(0, r - 0.01, 0).rotateX(q).translate(u, 0, 0); L.push(liso(g, '#121315')); } } return G.merge(L); };
  const texto = (rows, w, h, bg) => { const c = G.cv(512, 256), g = c.getContext('2d'); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, 512, 256); } g.textAlign = 'center'; g.textBaseline = 'middle'; for (const [t, y, s, f] of rows) { g.fillStyle = f; g.font = `bold ${s}px Anton,"Arial Black",sans-serif`; g.fillText(t, 256, y); } void w; void h; const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; };
  const plano = (w, h, x, y, z, ry, rx, v0, v1) => { const g = new T.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < 4; i++) uv.setY(i, uv.getY(i) > 0.5 ? v1 : v0); if (rx) g.rotateX(rx); g.rotateY(ry); g.translate(x, y, z); return g; };
  let mat = null, matQ = null, vm = null, az = null; const MODE = {};
  function blindado() { // ~6.1 m, flat armour plates, small thick windows with gun ports, roof hatch, running boards, two rear doors
    const L = [], C = '#2d3136', C2 = '#24272b', K = '#141517', GL = '#0c1318', AR = '#4b5157', lado = (y) => 1.2 - (y - 1.72) / 1 * 0.2;
    bx(L, 1.7, 0.34, 5.7, 0, 0.62, -0.05, K); tronco(L, [1.16, -3, 1.42, 0.68], [1.2, -3, 1.38, 1.72], C); tronco(L, [1.2, -3, 1.38, 1.72], [1, -2.93, 0.86, 2.72], C); tronco(L, [0.98, 1.38, 2.86, 0.78], [0.9, 1.3, 2.7, 1.62], C); tronco(L, [0.72, 1.3, 2.62, 1.62], [0.6, 1.3, 2.4, 1.74], C2);
    for (const s of [-1, 1]) { tronco(L, [0, 1.3, 2.7, 1.16], [0, 1.4, 2.6, 1.16], C2); bx(L, 0.3, 0.1, 1.5, s * 1.08, 1.24, 1.98, C2); bx(L, 0.3, 0.34, 0.1, s * 1.08, 1.02, 2.72, C2, 0); bx(L, 0.3, 0.1, 1.4, s * 1.1, 1.2, -1.72, C2); bx(L, 0.26, 0.07, 1.9, s * 1.28, 0.62, 0.12, AR); for (const z of [-0.6, 0.85]) bx(L, 0.2, 0.05, 0.08, s * 1.2, 0.72, z, K);
      for (const [z, w, y0, y1] of [[0.72, 0.62, 1.86, 2.4], [-0.5, 0.52, 1.98, 2.36], [-1.4, 0.52, 1.98, 2.36], [-2.3, 0.52, 1.98, 2.36]]) { const q = (d, e, cor) => { const a = [s * (lado(y0 - e) + d), y0 - e, z - w / 2 - e], b = [s * (lado(y0 - e) + d), y0 - e, z + w / 2 + e], c2 = [s * (lado(y1 + e) + d), y1 + e, z + w / 2 + e], d2 = [s * (lado(y1 + e) + d), y1 + e, z - w / 2 - e]; if (s > 0) pla(L, b, a, d2, c2, cor); else pla(L, a, b, c2, d2, cor); }; q(0.012, 0.06, AR); q(0.02, 0, GL); cil(L, 0.055, 0.06, s * (lado(y0 - 0.14) + 0.02), y0 - 0.14, z, K, 'x', 10); }
      bx(L, 0.02, 1.62, 0.02, s * 1.2, 1.5, 0.28, K); bx(L, 0.02, 1.0, 0.02, s * 1.195, 1.2, 1.2, K); bx(L, 0.05, 0.05, 0.2, s * 1.21, 1.5, 0.42, AR); bx(L, 0.05, 0.4, 0.05, s * 1.2, 1.7, 1.32, K); bx(L, 0.05, 0.05, 2.5, s * 0.86, 2.86, -1.2, AR); for (const z of [-2.3, -1.2, -0.1]) bx(L, 0.04, 0.14, 0.04, s * 0.86, 2.78, z, AR); bx(L, 0.24, 0.3, 0.12, s * 1.32, 1.82, 1.16, K); bx(L, 0.1, 0.04, 0.05, s * 1.24, 1.8, 1.16, K);
      bx(L, 0.36, 0.2, 0.06, s * 0.66, 1.3, 2.84, '#e9edf0'); bx(L, 0.14, 0.12, 0.05, s * 0.88, 1.12, 2.86, '#e08a1e'); bx(L, 0.12, 0.2, 0.05, s * 1.04, 1.2, -3.02, '#b01812'); cil(L, 0.09, 0.12, s * 0.7, 2.8, 0.7, '#dfe4e6', 'z', 12); bx(L, 0.5, 0.5, 0.05, s * 0.44, 2.22, 1.1, K); }
    { const f = (x0, x1, d, cor, e) => { const y0 = 1.84 - e, y1 = 2.5 + e, z = (y) => 1.38 - (y - 1.72) * 0.52 + d; pla(L, [x0, y0, z(y0)], [x1, y0, z(y0)], [x1, y1, z(y1)], [x0, y1, z(y1)], cor); }; for (const s of [-1, 1]) { f(s * 0.5 - 0.42, s * 0.5 + 0.42, 0.012, AR, 0.07); f(s * 0.5 - 0.42, s * 0.5 + 0.42, 0.022, GL, 0); } }
    for (let i = 0; i < 6; i++) bx(L, 0.9, 0.035, 0.05, 0, 0.98 + i * 0.09, 2.84 - i * 0.012, K); bx(L, 2.1, 0.26, 0.24, 0, 0.72, 2.98, K); for (const x of [-0.55, 0.55]) { bx(L, 0.1, 0.72, 0.1, x, 1.06, 3.08, K); } for (const y of [1.0, 1.38]) bx(L, 1.5, 0.08, 0.08, 0, y, 3.08, K);
    cil(L, 0.42, 0.1, 0, 2.77, -0.7, C2, 'y', 18); cil(L, 0.36, 0.05, 0, 2.84, -0.7, AR, 'y', 18); for (let i = 0; i < 5; i++) { const q = -0.9 + i * 0.45, g = new T.BoxGeometry(0.34, 0.3, 0.03).translate(0, 2.98, 0.52).rotateY(q).translate(0, 0, -0.7); L.push(liso(g, C)); }
    bx(L, 1.4, 0.05, 0.7, 0, 2.76, -2.1, C2); cil(L, 0.012, 1.3, 0.8, 3.35, -2.7, K, 'y', 5); bx(L, 2.0, 0.1, 0.3, 0, 0.6, -3.14, AR); pla(L, [0.94, 0.8, -3.006], [-0.94, 0.8, -3.006], [-0.94, 2.45, -3.002], [0.94, 2.45, -3.002], '#050607'); bx(L, 2, 0.08, 0.05, 0, 2.52, -2.98, K);
    const D = (s) => { const q = []; bx(q, 0.93, 1.62, 0.07, -s * 0.47, 0, 0, C); bx(q, 0.4, 0.3, 0.02, -s * 0.47, 0.42, -0.04, AR); bx(q, 0.32, 0.22, 0.02, -s * 0.47, 0.42, -0.048, GL); bx(q, 0.05, 0.3, 0.05, -s * 0.84, -0.1, -0.06, K); for (const y of [-0.6, 0.6]) bx(q, 0.12, 0.08, 0.1, -s * 0.04, y, -0.02, K); return G.merge(q); };
    const tx = texto([['GTS', 62, 118, '#eef1f3'], ['GRUPO TÁTICO SOLMAR', 178, 46, '#e6c545'], ['POLÍCIA', 232, 40, '#eef1f3']]), ty = [1.2, 1.18]; void ty; const P = [plano(1.75, 0.8, 1.187, 1.26, -0.72, PI / 2, 0, 0, 1), plano(1.75, 0.8, -1.187, 1.26, -0.72, -PI / 2, 0, 0, 1), plano(0.86, 0.3, 0, 1.52, 2.8, 0, -0.2, 0.54, 1)];
    return { corpo: G.merge(L), portas: [D(1), D(-1)], px: 0.95, py: 1.62, pz: -3.04, tx, letra: G.merge(P), eixo: roda(0.53, 0.34, 1.02), ez: [1.98, -1.72], er: 0.53, luz: [[0.42, 2.86, 0.34], [-0.42, 2.86, 0.34]], dim: { hl: 3.08, hw: 1.22, H: 2.75, circ: [-1.86, 0, 1.86], cr: 1.22, mass: 5.5, maxV: 38 } };
  }
  function caminhao() { // ~7.6 m army cargo truck: cab, wooden bed, canvas on hoops, open back with a tailgate that drops
    const L = [], C = '#4d5634', C2 = '#414a2b', K = '#17181a', GL = '#0f171b', W = '#6e5a3c', CV = '#6f7049';
    bx(L, 1.0, 0.26, 7.2, 0, 0.86, -0.1, K); tronco(L, [1.14, 1.55, 2.75, 1.02], [1.14, 1.55, 2.75, 1.82], C); tronco(L, [1.14, 1.55, 2.75, 1.82], [1.02, 1.6, 2.4, 2.62], C); tronco(L, [0.86, 2.7, 3.72, 1.05], [0.8, 2.6, 3.6, 1.78], C); bx(L, 2.1, 0.06, 0.95, 0, 2.66, 2.0, C2);
    for (const s of [-1, 1]) { bx(L, 0.42, 0.09, 1.3, s * 1.0, 1.36, 3.0, C2); bx(L, 0.42, 0.3, 0.08, s * 1.0, 1.2, 3.64, C2); const la = (y, d) => s * (1.14 - (y - 1.82) * 0.15 + d), q = (d, e, cor) => { const a = [la(1.92 - e, d), 1.92 - e, 1.72 - e], b = [la(1.92 - e, d), 1.92 - e, 2.52 + e * 0.5], c2 = [la(2.48 + e, d), 2.48 + e, 2.34 + e * 0.5], d2 = [la(2.48 + e, d), 2.48 + e, 1.74 - e]; if (s > 0) pla(L, b, a, d2, c2, cor); else pla(L, a, b, c2, d2, cor); }; q(0.012, 0.05, C2); q(0.02, 0, GL); bx(L, 0.02, 0.9, 0.02, s * 1.145, 1.5, 1.66, C2); bx(L, 0.05, 0.05, 0.16, s * 1.16, 1.64, 1.8, K); bx(L, 0.3, 0.06, 0.6, s * 1.05, 0.74, 2.1, K); bx(L, 0.18, 0.34, 0.06, s * 1.36, 2.1, 2.62, K); bx(L, 0.2, 0.03, 0.03, s * 1.22, 2.2, 2.62, K);
      cil(L, 0.13, 0.08, s * 0.68, 1.42, 3.72, '#e9edf0', 'z', 14); bx(L, 0.14, 0.1, 0.05, s * 0.9, 1.2, 3.72, '#e08a1e'); bx(L, 0.18, 0.12, 0.05, s * 0.95, 1.02, -3.86, '#b01812'); cil(L, 0.3, 0.95, s * 0.86, 0.84, 0.86, C2, 'z', 14);
      bx(L, 0.06, 0.5, 5.2, s * 1.2, 1.42, -1.22, C); for (let i = 0; i < 6; i++) bx(L, 0.05, 0.62, 0.09, s * 1.25, 1.4, -3.7 + i, C2); bx(L, 0.06, 0.12, 5.2, s * 1.2, 1.78, -1.22, W); bx(L, 0.36, 0.05, 4.9, s * 0.96, 1.5, -1.22, W); bx(L, 0.42, 0.08, 1.6, s * 1.0, 1.06, -2.1, C2); }
    { const f = (d, cor, e) => pla(L, [-0.95 - e, 1.92 - e, 2.72 + d], [0.95 + e, 1.92 - e, 2.72 + d], [0.9 + e, 2.5 + e, 2.46 + d], [-0.9 - e, 2.5 + e, 2.46 + d], cor); f(0.012, C2, 0.05); f(0.022, GL, 0); bx(L, 0.05, 0.62, 0.05, 0, 2.2, 2.64, C2); }
    bx(L, 2.5, 0.12, 5.3, 0, 1.12, -1.22, W); bx(L, 2.4, 1, 0.06, 0, 1.6, 1.4, C); for (let i = 0; i < 5; i++) bx(L, 0.07, 0.5, 0.05, -0.4 + i * 0.2, 1.42, 3.7, K); bx(L, 2.2, 0.24, 0.2, 0, 0.98, 3.86, K); cil(L, 0.05, 1.7, 1.12, 2.0, 1.44, K, 'y', 8);
    { const arco = (w, h, rh, inv) => { const s = new T.Shape(); s.moveTo(-w, 0); s.lineTo(w, 0); s.lineTo(w, h); s.quadraticCurveTo(w * 0.96, h + rh * 0.8, w * 0.45, h + rh); s.lineTo(-w * 0.45, h + rh); s.quadraticCurveTo(-w * 0.96, h + rh * 0.8, -w, h); s.lineTo(-w, 0); void inv; return s; }, s = arco(1.24, 0.95, 0.46), H = arco(1.19, 0.92, 0.43); s.holes.push(H); const g = new T.ExtrudeGeometry(s, { depth: 5.1, bevelEnabled: false, curveSegments: 5 }); g.translate(0, 1.78, -3.8); L.push(liso(g, CV)); for (let i = 0; i < 6; i++) { const t = arco(1.262, 0.96, 0.475); t.holes.push(arco(1.2, 0.92, 0.43)); const q = new T.ExtrudeGeometry(t, { depth: 0.06, bevelEnabled: false, curveSegments: 5 }); q.translate(0, 1.78, -3.83 + i * 1.01); L.push(liso(q, '#5e5f3d')); } pla(L, [1.18, 1.2, 1.26], [-1.18, 1.2, 1.26], [-1.18, 3.1, 1.26], [1.18, 3.1, 1.26], '#1a1b12'); }
    const q = []; bx(q, 2.4, 0.56, 0.06, 0, 0.28, 0, C); for (const x of [-0.9, 0, 0.9]) bx(q, 0.09, 0.56, 0.04, x, 0.28, -0.04, C2);
    const tx = texto([['EXÉRCITO', 64, 104, '#e9e4c4'], ['FORTE SOLMAR', 192, 74, '#e9e4c4']]), P = [plano(1.0, 0.24, 1.156, 1.3, 2.1, PI / 2, 0, 0.5, 1), plano(1.0, 0.24, -1.156, 1.3, 2.1, -PI / 2, 0, 0.5, 1), plano(1.3, 0.3, 1.268, 2.25, -1.2, PI / 2, 0, 0, 0.5), plano(1.3, 0.3, -1.268, 2.25, -1.2, -PI / 2, 0, 0, 0.5)];
    return { corpo: G.merge(L), tampa: G.merge(q), ty: 1.2, tz: -3.88, tx, letra: G.merge(P), eixo: roda(0.54, 0.32, 1.04), ez: [3.0, -1.55, -2.65], er: 0.54, dim: { hl: 3.9, hw: 1.27, H: 3.15, circ: [-2.7, 0, 2.7], cr: 1.25, mass: 8, maxV: 31 } };
  }
  const POOL = [];
  function novo(tipo) {
    if (!mat) { mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.3, envMapIntensity: 0.9 }); matQ = new T.MeshStandardMaterial({ color: 0x2a2624, roughness: 1 }); vm = new T.MeshBasicMaterial({ color: 0xff2a20, toneMapped: false }); az = new T.MeshBasicMaterial({ color: 0x2a58ff, toneMapped: false }); }
    const M = MODE[tipo] || (MODE[tipo] = tipo === 'blindado' ? blindado() : caminhao()); if (!M.mt) M.mt = new T.MeshStandardMaterial({ map: M.tx, transparent: true, alphaTest: 0.35, roughness: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const g = new T.Group(); g.rotation.order = 'YXZ'; const add = (q, m, p) => { const o = new T.Mesh(q, m); if (p) o.position.set(p[0], p[1], p[2]); o.castShadow = true; g.add(o); return o; }, o = { tipo, g, M, v: null, k: 0, corpo: add(M.corpo, mat) }; o.corpo.receiveShadow = true; o.letra = add(M.letra, M.mt); o.letra.castShadow = false; o.eixos = M.ez.map((z) => add(M.eixo, mat, [0, M.er, z]));
    if (M.portas) o.portas = M.portas.map((q, i) => add(q, mat, [(i ? -1 : 1) * M.px, M.py, M.pz])); if (M.tampa) o.tampa = add(M.tampa, mat, [0, M.ty, M.tz]); if (M.luz) { const b = new T.BoxGeometry(0.5, 0.12, 0.2); o.luz = M.luz.map((p, i) => { const q = add(b, i ? az : vm, p); q.castShadow = false; return q; }); }
    g.visible = false; G.scene.add(g); G.noReflect.push(g); POOL.push(o); return o;
  }
  FO.vestir = (v, tipo) => { v.malha = tipo; const o = POOL.find((q) => q.v === v && q.tipo === tipo) || POOL.find((q) => !q.v && q.tipo === tipo) || novo(tipo); for (const q of POOL) if (q !== o && q.v === v) { q.v = null; q.g.visible = false; } o.v = v; o.k = 0; const D = o.M.dim; v.hl = D.hl; v.hw = D.hw; v.cr = D.cr; v.circ = D.circ; v.bbox = [-D.hw, 0.2, -D.hl, D.hw, D.H, D.hl, 99]; v.mass0 = v.mass; v.mass = D.mass; v.maxV0 = v.maxV; v.maxV = D.maxV; v.cjType0 = v.cjType; v.cjType = 'box'; };
  function despir(o, volta) { const v = o.v; o.v = null; o.g.visible = false; if (!v || !v.malha) return; v.malha = null; v.cjType = v.cjType0; v.mass = v.mass0; v.maxV = v.maxV0; if (volta && v !== G.Player.vehicle) { if (G.Veh.setType) G.Veh.setType(v, v.prevType || 0); if (v.prevSc) v.sc = v.prevSc; if (v.prevColor && !v.burnt) G.Veh.recolor(v, v.prevColor); } else if (G.Veh.setType) G.Veh.setType(v, v.type); }
  const Z16 = new T.Matrix4().makeScale(0, 0, 0);
  function malhas(dt) {
    const I = G.Veh.inst, P = G.Player, c = G.camera.position; if (!I) return;
    for (const o of POOL) {
      const v = o.v; if (!v) continue; const d = Math.hypot(v.x - P.x, v.z - P.z), dono = P.vehicle === v;
      if (!v.malha || !v.cop && !dono && (v.mode === 'traffic' || v.hidden || d > 260)) { despir(o, v.mode !== 'traffic'); continue; }
      const k = v.k; I.IB.setMatrixAt(k, Z16); I.IG.setMatrixAt(k, Z16); I.IL.setMatrixAt(k, Z16); I.IH.setMatrixAt(k, Z16); for (let w = 0; w < 4; w++) I.IW.setMatrixAt(k * 4 + w, Z16);
      const dc = Math.hypot(v.x - c.x, v.z - c.z), on = !v.hidden && dc < 420 && !G.sub; o.g.visible = on; if (!on) continue; o.g.position.set(v.x, v.y, v.z); o.g.rotation.set(v.pitch || 0, v.h, v.roll || 0); const perto = dc < 90; o.letra.visible = perto && !v.burnt; o.corpo.material = v.burnt ? matQ : mat;
      o.gira = (o.gira || 0) + (v.vf || 0) * dt / o.M.er; for (const e of o.eixos) { e.rotation.x = o.gira; e.material = o.corpo.material; }
      let abre = 0; for (const q of G.Police.officers) if (q.car === v && q.active && !q.dead && q.tras && (q.st === 'exit' || q.st === 'enter' || q.st === 'return' || q.formT > 8)) { abre = 1; break; } if (v.ps === 'stopped' && o.k > 0.9 && !abre && v.cop) abre = 1; if (Math.abs(v.vf || 0) > 3) abre = 0; o.k += cl(abre - o.k, -dt * 1.4, dt * 2.2);
      if (o.portas) o.portas.forEach((q, i) => { q.rotation.y = (i ? 1 : -1) * -o.k * 1.95; q.material = o.corpo.material; }); if (o.tampa) { o.tampa.rotation.x = -PI * 0.98 * o.k; o.tampa.material = o.corpo.material; }
      if (o.luz) { const f = Math.floor(G.clock * 6 + k) % 2, li = v.cop && G.wanted > 0 && !v.burnt; o.luz[0].visible = li && f === 0; o.luz[1].visible = li && f === 1; }
    }
  }

  // ================================================================ signs: what is forbidden is written on the wall
  function placas(B, A) {
    const c = G.cv(512, 256), g = c.getContext('2d'); g.fillStyle = '#f2c21a'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#1b1d18'; g.fillRect(0, 0, 512, 12); g.fillRect(0, 244, 512, 12); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#b01812'; g.font = 'bold 84px Anton,"Arial Black",sans-serif'; g.fillText('ÁREA RESTRITA', 256, 78); g.fillStyle = '#1b1d18'; g.font = 'bold 46px "Barlow Condensed",sans-serif'; g.fillText('SÓ PESSOAL AUTORIZADO', 256, 150); g.fillText('INVASÃO: USO DE FORÇA', 256, 204);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; const L = [], S = [], put = (F, y, u, v, yy, r, w = 1.7) => { const p = F.W(u, v), q = new T.PlaneGeometry(w, w / 2); q.rotateY(F.a + r); q.translate(p[0], y + yy, p[1]); L.push(q); };
    const poste = (F, y, u, v, r) => { put(F, y, u + Math.sin(r) * 0.05, v + Math.cos(r) * 0.05, 1.9, r, 1.5); const p = F.W(u, v), q = new T.BoxGeometry(0.08, 2.3, 0.08); q.rotateY(F.a + r); q.translate(p[0], y + 1.15, p[1]); S.push(G.colorize(q, '#6c7268')); G.addCol(p[0] - 0.08, p[0] + 0.08, p[1] - 0.08, p[1] + 0.08, y + 2.3, false); };
    for (const x of [-56, -28, 0, 28, 56]) { put(A.F, A.y, x + 3.9, -61.7, 1.9, 0, 1.5); } for (const x of [-101, -84, -79]) poste(A.F, A.y, x, -22.6, 0); for (const x of [103, 106.6]) poste(A.F, A.y, x, -22.6, 0); poste(B.F, B.y, 35.6, 117.6, 0); poste(B.F, B.y, 10.4, 113.2, 0);
    const m = new T.Mesh(G.merge(L), new T.MeshStandardMaterial({ map: t, roughness: 0.6, side: T.DoubleSide, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.08 })), p = new T.Mesh(G.merge(S), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.4 })); G.scene.add(m, p); G.noReflect.push(m, p); FO.placas = [m, p];
  }

  // ================================================================ solid people
  // apR: he is squeezed between people and a wall (or in a train door): they let him brush past, he is never locked in
  const falaT = { t: 0 }; let apT = 0, apR = 1;
  function corpos(dt) {
    const P = G.Player, AT = G.Ator; if (P.vehicle || P.fall || P.sentado || P.busy || P.climb || !P.c || G.Police.arresting || G.Metro && G.Metro.ride) return; const x = P.x, z = P.z, v = Math.hypot(P.vx || 0, P.vz || 0), k = apR; let n = 0, quem = null;
    for (const p of G.peds) { if (p.x - x > 1 || x - p.x > 1 || p.z - z > 1 || z - p.z > 1 || p.mode === 'off' || p.hidden || !p.c) continue; if (AT.toca(P, p, 0.54 * k, p.sit || p.role && p.role.sit)) { n++; quem = p; } }
    for (const o of G.Police.officers) if (o.active && !o.inCar && o.st !== 'exit' && o.st !== 'enter' && Math.abs(o.x - x) < 1 && Math.abs(o.z - z) < 1) n += AT.toca(P, o, 0.62 * k, true);
    for (const e of G.Combat.extraTargets) { const a = e.a; if (!a || Math.abs(a.x - x) > 1 || Math.abs(a.z - z) > 1) continue; const r = a.role || 0; if (r.car || r.b && r.car) continue; const t = AT.toca(P, a, (r.lei ? 0.62 : 0.54) * k, r.lei || r.senta || r.sit || a.fy != null && a.lift); n += t; if (t && r.lei && !r.S.host && G.clock > falaT.t) { falaT.t = G.clock + 5; if (G.voiceLine) G.voiceLine('semvoz', 'Não encosta em mim, cidadão!', 1); } }
    const muro = n ? AT.assenta(P, x, z) : false, quer = Math.hypot(G.inp.mx || 0, G.inp.my || 0) > 0.3; apT = quer && (muro || n > 1) ? apT + dt : Math.max(0, apT - dt * 0.5); apR += cl((apT > 0.7 ? 0.45 : 1) - apR, -dt * 3, dt * 0.8);
    if (quem && v > 3.5 && G.clock > falaT.t && !quem.flee && G.voiceLine) { falaT.t = G.clock + 6; G.voiceLine('semvoz', ['Ei! Olha por onde anda!', 'Calma aí, parceiro!', 'Que isso, tá cego?'][(R() * 3) | 0], 1); }
  }

  // ================================================================ module
  let gr = 0, imune = -1; // imune: a few seconds after he wakes up, so the place he fell in does not set the alarm off again
  G.register({ name: 'forca', label: 'Escalando a guarda…', init() { montar(); novo('blindado'); novo('caminhao'); },
    update(dt) {
      const P = G.Player; if (!P || !P.c || !FO.sites.length || !G.Police || !G.Combat) return; dt = Math.min(dt, 0.1); const cam = G.camera; pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
      if (bnT > 0 && (bnT -= dt) <= 0) bn.style.opacity = 0; const o = alvo(), fora = G.sub || G.travelling || FO.livre || (dead() ? (imune = G.clock + 5) : G.clock < imune) || G.Metro && G.Metro.ride; zAt = null; if (!fora) for (const S of FO.sites) if (dentro(S, o.x, o.z, o.y)) { zAt = S; break; }
      gr = zAt ? gr + dt : 0; if (zAt && gr > 0.12) alarme(zAt); if (zAt) campo(zAt);
      tT -= dt; if (tT <= 0) { tT = 0.4; tiros = 0; for (const S of FO.sites) for (const r of S.vivos) if (r.a && !r.a.dead && r.a.fz > G.clock) tiros++; }
      selT -= dt; let sv = 0; for (const S of FO.sites) { if (S.host && zAt !== S && !(G.wanted > 0)) calma(S); escala(S, dt); portao(S, dt); if (S.host) sv = Math.max(sv, 0.16 * cl(1.25 - Math.hypot(o.x - S.F.x, o.z - S.F.z) / 420, 0, 1)); } if (selT <= 0) selT = 0.3; sirene(dead() ? 0 : sv);
      malhas(dt); corpos(dt); if (FO.placas) { const c = cam.position; const n = !G.sub && FO.sites.some((S) => Math.hypot(S.F.x - c.x, S.F.z - c.z) < 330); FO.placas[0].visible = FO.placas[1].visible = n; }
    } });
})();

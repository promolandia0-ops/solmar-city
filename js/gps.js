// ============================================================================
// SOLMAR CITY — gps.js (owner: lead)
// GPS: mark a destination on the big map ("MARCAR ROTA"), the route is
// computed on the real road network (Solmar street grid + serra road + island
// highways/roads, A*), drawn on the minimap and the big map, with a 3D beacon at
// the destination. Clears itself when you arrive (or tap "LIMPAR ROTA").
// API: G.GPS.set(x,z), G.GPS.clear(), G.GPS.route (array of [x,z]), G.GPS.dest
// ============================================================================
(function () {
  const G = window.G, T = G.T;
  const nodes = [], adj = [], H = new Map(), HC = 40;
  const key = (x, z) => Math.floor(x / HC) * 100003 + Math.floor(z / HC);
  function addNode(x, z) {
    // merge with an existing node within 6 m (junctions)
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const l = H.get((Math.floor(x / HC) + dx) * 100003 + Math.floor(z / HC) + dz); if (l) for (const i of l) if (Math.hypot(nodes[i][0] - x, nodes[i][1] - z) < 6) return i; }
    const i = nodes.length; nodes.push([x, z]); adj.push([]); const k = key(x, z); let l = H.get(k); if (!l) H.set(k, (l = [])); l.push(i); return i;
  }
  function link(a, b) { if (a === b) return; const d = Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]); if (!adj[a].some((e) => e[0] === b)) { adj[a].push([b, d]); adj[b].push([a, d]); } }
  function nearestNode(x, z, r = 400) {
    let best = -1, bd = r;
    for (let i = 0; i < nodes.length; i++) { const d = Math.hypot(nodes[i][0] - x, nodes[i][1] - z); if (d < bd) { bd = d; best = i; } }
    return best;
  }
  function polyline(P, step) { // add a polyline as a chain of nodes every ~step metres
    let prev = -1, acc = 1e9;
    for (let i = 0; i < P.length; i++) {
      if (i > 0) acc += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      if (acc >= step || i === P.length - 1) { const n = addNode(P[i][0], P[i][1]); if (prev >= 0) link(prev, n); prev = n; acc = 0; }
    }
    return prev;
  }
  function build() {
    // Solmar street grid (old map only)
    const gi = []; if (!(G.World && G.World.nova)) {
    for (let i = 0; i < G.NX; i++) { gi[i] = []; for (let j = 0; j < G.NZ; j++) gi[i][j] = addNode(G.X0 + i * G.S, G.Z0 + j * G.S); }
    for (let i = 0; i < G.NX; i++) for (let j = 0; j < G.NZ; j++) { if (i + 1 < G.NX) link(gi[i][j], gi[i + 1][j]); if (j + 1 < G.NZ) link(gi[i][j], gi[i][j + 1]); }
    // beach avenue along the promenade
    { let prev = gi[G.NX - 1][0]; for (let j = 1; j < G.NZ; j++) { link(prev, gi[G.NX - 1][j]); prev = gi[G.NX - 1][j]; } }
    }
    if (G.ROAD) polyline(G.ROAD, 60);
    const ends = [];
    if (G.World) for (const r of G.World.roads) { const P = r.P; if (G.World.nova && r.joints) { // a station every 28 m and exactly where another street arrives
      const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const L = cum[cum.length - 1], n = Math.max(1, Math.round(L / 28)), S = Array.from({ length: n + 1 }, (_, i) => L * i / n).concat(r.joints.map((j) => j.s), cum.filter((c, i) => { if (!i || i === P.length - 1) return false; const a = Math.atan2(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]), b = Math.atan2(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); return Math.abs(G.angD(a, b)) > 0.05; })).sort((a, b) => a - b); let prev = -1, i = 1; for (const v of S) { while (i < P.length - 1 && cum[i] < v) i++; const t = G.clamp((v - cum[i - 1]) / (cum[i] - cum[i - 1] || 1), 0, 1), q = addNode(P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t); if (prev >= 0) link(prev, q); prev = q; } } else polyline(P, 60); ends.push(P[0], P[P.length - 1]); }
    // connect road ends / crossings to the nearest node of another chain (within 70 m)
    const n0 = nodes.length;
    for (let i = 0; i < n0; i++) {
      const [x, z] = nodes[i]; if (adj[i].length > 2) continue;
      let best = -1, bd = 70;
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) { const l = H.get((Math.floor(x / HC) + dx) * 100003 + Math.floor(z / HC) + dz); if (l) for (const k of l) { if (k === i || adj[i].some((e) => e[0] === k)) continue; const d = Math.hypot(nodes[k][0] - x, nodes[k][1] - z); if (d < bd && d > 0.5) { let ok = true; if (G.World && G.World.nova) for (let m = 1; m < 6 && ok; m++) { const X = x + (nodes[k][0] - x) * m / 6, Z = z + (nodes[k][1] - z) * m / 6, q = G.roadAt(X, Z); ok = !!q && q.d < q.o.w / 2 + 2.5; } if (ok) { bd = d; best = k; } } } }
      if (best >= 0 && adj[i].length <= 1) link(i, best);
    }
  }
  function astar(a, b) {
    const N = nodes.length, g = new Float64Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N), open = [a];
    const h = (i) => Math.hypot(nodes[i][0] - nodes[b][0], nodes[i][1] - nodes[b][1]);
    g[a] = 0; const f = new Float64Array(N).fill(Infinity); f[a] = h(a);
    while (open.length) {
      let bi = 0; for (let k = 1; k < open.length; k++) if (f[open[k]] < f[open[bi]]) bi = k;
      const c = open[bi]; open.splice(bi, 1); if (c === b) break; if (closed[c]) continue; closed[c] = 1;
      for (const [n, d] of adj[c]) { const ng = g[c] + d; if (ng < g[n]) { g[n] = ng; from[n] = c; f[n] = ng + h(n); open.push(n); } }
    }
    if (from[b] < 0 && a !== b) return null;
    const path = []; for (let c = b; c >= 0; c = from[c]) path.push(nodes[c]); return path.reverse();
  }

  // ---------------------------------------------------------------- state + beacon
  const GPS = (G.GPS = { route: null, dest: null, t: 0 });
  let beacon;
  function buildBeacon() {
    const c = G.cv(4, 128), g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.3, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
    const m = new T.MeshBasicMaterial({ color: 0xc86bff, map: new T.CanvasTexture(c), transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false });
    const geo = new T.CylinderGeometry(1.4, 1.4, 120, 16, 1, true); geo.translate(0, 60, 0);
    beacon = new T.Mesh(geo, m); beacon.visible = false; beacon.frustumCulled = false; G.scene.add(beacon); G.noReflect.push(beacon);
  }
  // ---------------------------------------------------------------- streets as segments: every end of the route is a point ON a street
  let EH = null; const EC = 60; const eixo = () => { EH = new Map(); for (let a = 0; a < nodes.length; a++) for (const [b] of adj[a]) if (b > a) { const A = nodes[a], B = nodes[b], n = Math.max(1, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / EC)), S = new Set(); for (let k = 0; k <= n; k++) S.add(Math.floor((A[0] + (B[0] - A[0]) * k / n) / EC) * 100003 + Math.floor((A[1] + (B[1] - A[1]) * k / n) / EC)); for (const q of S) { let l = EH.get(q); if (!l) EH.set(q, (l = [])); l.push([a, b]); } } };
  // nearest point of the street network: {a, b, t, x, z, d}. h = heading of the car: a street that runs the same way wins a tie
  function naRua(x, z, h) { if (!EH) eixo(); let best = null, bs = 1e9; const cx = Math.floor(x / EC), cz = Math.floor(z / EC); for (let r = 1; r <= 14 && !best; r += r < 3 ? 1 : 3) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const l = EH.get((cx + i) * 100003 + cz + j); if (l) for (const [a, b] of l) { const A = nodes[a], B = nodes[b], dx = B[0] - A[0], dz = B[1] - A[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - A[0]) * dx + (z - A[1]) * dz) / L2)), X = A[0] + dx * t, Z = A[1] + dz * t, d = Math.hypot(X - x, Z - z); let s = d; if (h !== undefined && d < 14) s += 7 * Math.abs(Math.sin(h - Math.atan2(dx, dz))); if (s < bs) { bs = s; best = { a, b, t, x: X, z: Z, d }; } } } return best; }
  function rota(S, D, h) { // A* from a point of one street to a point of another (binary heap). h: the car's heading, turning round costs 45 m
    const A = nodes[S.a], B = nodes[S.b], L = Math.hypot(B[0] - A[0], B[1] - A[1]), Q = nodes[D.a], R = nodes[D.b], M = Math.hypot(R[0] - Q[0], R[1] - Q[1]), volta = h === undefined ? [0, 0] : Math.cos(h - Math.atan2(B[0] - A[0], B[1] - A[1])) > 0 ? [45, 0] : [0, 45];
    if ((S.a === D.a && S.b === D.b)) return { p: [[S.x, S.z], [D.x, D.z]], c: Math.abs(S.t - D.t) * L };
    const N = nodes.length, g = new Float64Array(N).fill(Infinity), de = new Int32Array(N).fill(-1), fim = new Uint8Array(N), hp = []; const est = (i) => Math.hypot(nodes[i][0] - D.x, nodes[i][1] - D.z);
    const poe = (i, f) => { let k = hp.length; hp.push([f, i]); while (k) { const u = (k - 1) >> 1; if (hp[u][0] <= hp[k][0]) break; [hp[u], hp[k]] = [hp[k], hp[u]]; k = u; } }, tira = () => { const r = hp[0], u = hp.pop(); if (hp.length) { hp[0] = u; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= hp.length) break; if (c + 1 < hp.length && hp[c + 1][0] < hp[c][0]) c++; if (hp[c][0] >= hp[k][0]) break; [hp[c], hp[k]] = [hp[k], hp[c]]; k = c; } } return r[1]; };
    g[S.a] = S.t * L + volta[0]; g[S.b] = (1 - S.t) * L + volta[1]; poe(S.a, g[S.a] + est(S.a)); poe(S.b, g[S.b] + est(S.b)); let mel = Infinity, ult = -1;
    while (hp.length) { if (hp[0][0] >= mel) break; const c = tira(); if (fim[c]) continue; fim[c] = 1; const e = c === D.a ? D.t * M : c === D.b ? (1 - D.t) * M : Infinity; if (g[c] + e < mel) { mel = g[c] + e; ult = c; } for (const [n, d] of adj[c]) { const q = g[c] + d; if (q < g[n]) { g[n] = q; de[n] = c; poe(n, q + est(n)); } } }
    if (ult < 0) return null; const p = [[D.x, D.z]]; for (let c = ult; c >= 0; c = de[c]) p.push(nodes[c].slice()); p.push([S.x, S.z]); return { p: p.reverse(), c: mel };
  }
  const livre = (x, z, X, Z) => { if (!G.rayCols) return true; const y = G.ground(x, z) + 0.9, Y = G.ground(X, Z) + 0.9; return G.rayCols(x, y, z, X, Y, Z) >= 0.98 && !(G.World && G.World.landSD && G.World.landSD((x + X) / 2, (z + Z) / 2) < 0); };
  // op.acesso: [x, z] of the gate or parking place, when the caller knows it; op.raio: how near counts as arrived; op.fica: the caller decides when it is over
  GPS.emVoo = () => !!G.Player?.vehicle?.aer;
  function marcaAerea(x,z) {
    GPS.dest=[x,z];
    GPS.route=null;GPS.fimRua=null;GPS.total=0;
    beacon.position.set(x,G.ground(x,z),z);
    beacon.visible=!(GPS.op&&GPS.op.semLuz);
  }
  GPS.set = (x, z, silent, op) => {
    const P = G.Player, o = P.vehicle || P; if (op || !silent) GPS.op = op || {}; if (GPS.op && GPS.op.acesso) [x, z] = GPS.op.acesso;
    if (GPS.emVoo()) {
      marcaAerea(x,z);
      if(!silent)G.toast?.('Destino aéreo marcado',2);
      return true;
    }
    const h = P.vehicle ? o.h : undefined, S = naRua(o.x, o.z, h), D = naRua(x, z);
    const q = S && D ? rota(S, D, P.vehicle && Math.abs(o.vf || 0) > 2 ? h : undefined) : null;
    // Never invent a direct line across the map if the street graph has no path.
    if (!q) { GPS.clear(); if (!silent && G.toast) G.toast('Não foi possível traçar uma rota pelas ruas', 3); return false; }
    let path = q.p;
    path = path.filter((e, i) => !i || Math.hypot(e[0] - path[i - 1][0], e[1] - path[i - 1][1]) > 0.4); if (path.length < 2) path.push(path[0].slice());
    GPS.fimRua = D ? [D.x, D.z] : [x, z]; GPS.liga = !!(D && D.d > 1 && D.d < 45 && livre(D.x, D.z, x, z)); if (GPS.liga) path.push([x, z]); // the last metres off the street are only drawn when nothing stands in the way
    GPS.route = path; GPS.dest = [x, z]; GPS.t = 0; GPS.fora = 0; { const L = GPS.falta(); if (!silent || !GPS.total || L > GPS.total) GPS.total = L; }
    beacon.position.set(x, G.ground(x, z), z); beacon.visible = !(GPS.op && GPS.op.semLuz);
    if (!silent && !(GPS.op && GPS.op.mudo)) G.toast && G.toast('Rota marcada: ' + (G.zoneName ? G.zoneName(x, z) : ''), 2);
  };
  // next bend: {d: metres, lado: -1 left | 1 right, a: angle}. Forward is (sin h, cos h), so a growing heading turns left
  GPS.curva = () => { const R = GPS.route; if (!R || R.length < 3) return null; let D = 0; for (let i = 1; i < R.length - 1; i++) { const l = Math.hypot(R[i][0] - R[i - 1][0], R[i][1] - R[i - 1][1]); D += l; if (D > 900) return null; const h0 = Math.atan2(R[i][0] - R[i - 1][0], R[i][1] - R[i - 1][1]); let L = 0, a = 0; for (let k = i; k < R.length - 1 && L < 22; k++) { a = G.angD(h0, Math.atan2(R[k + 1][0] - R[k][0], R[k + 1][1] - R[k][1])); L += Math.hypot(R[k + 1][0] - R[k][0], R[k + 1][1] - R[k][1]); } if (Math.abs(a) > 0.6) return { d: D, lado: a > 0 ? -1 : 1, a }; } return null; };
  // street-by-street driving for police, taxis and ambulances: next point to steer at
  GPS.path = (ax, az, bx, bz) => { const a = nearestNode(ax, az, 500), b = nearestNode(bx, bz, 500); return a >= 0 && b >= 0 ? astar(a, b) : null; };
  let navN = 0, navF = -1;
  G.navNext = (v, tx, tz) => { const t = G.clock || 0, n = v._nav; if (!n || Math.hypot(n.tx - tx, n.tz - tz) > 45 && t - n.t > 1.2 || t - n.t > 7) { if (navF !== G.renderer.info.render.frame) { navF = G.renderer.info.render.frame; navN = 0; } if (navN++ < 1) { const p = GPS.path(v.x, v.z, tx, tz); v._nav = { p, i: 0, tx, tz, t }; if (p) { let b = 0, bd = 1e9; for (let i = 0; i < Math.min(6, p.length); i++) { const d = Math.hypot(p[i][0] - v.x, p[i][1] - v.z); if (d < bd) { bd = d; b = i; } } v._nav.i = Math.min(p.length - 1, b + 1); } } }
    const q = v._nav; if (!q || !q.p || !q.p.length) return null; const look = 9 + Math.abs(v.vf || 0) * 0.55; // carrot on the street: project the car on the current leg, look ahead along the legs, and snap that point to the middle of the real road
    const P = q.p; let sx = 0, sz = 0, cx = P[q.i][0], cz = P[q.i][1]; for (let g = 0; g < 6; g++) { const A = P[Math.max(0, q.i - 1)], B = P[q.i], dx = B[0] - A[0], dz = B[1] - A[1], L2 = dx * dx + dz * dz, u = L2 ? ((v.x - A[0]) * dx + (v.z - A[1]) * dz) / L2 : 1; if (u >= 0.97 && q.i < P.length - 1) { q.i++; continue; } const k = Math.max(0, Math.min(1, u)); sx = A[0] + dx * k; sz = A[1] + dz * k; const off = Math.hypot(sx - v.x, sz - v.z); let left = off > 7 ? 5 : look, i = q.i, x = sx, z = sz; while (true) { const l = Math.hypot(P[i][0] - x, P[i][1] - z); if (l >= left || i === P.length - 1) { const m = l ? Math.min(1, left / l) : 0; cx = x + (P[i][0] - x) * m; cz = z + (P[i][1] - z) * m; break; } left -= l; x = P[i][0]; z = P[i][1]; i++; } break; }
    { const r = G.roadAt && G.roadAt(cx, cz); if (r && r.d > 0.6 && r.d < 9) { const A = r.o.P[r.i - 1], B = r.o.P[r.i]; cx = A[0] + (B[0] - A[0]) * r.t; cz = A[1] + (B[1] - A[1]) * r.t; } } q.c = q.c || [0, 0]; q.c[0] = cx; q.c[1] = cz;
    // speed that still makes the bends ahead
    let lim = 60, D = Math.hypot(q.p[q.i][0] - v.x, q.p[q.i][1] - v.z), ph = Math.atan2(cx - v.x, cz - v.z); lim = Math.min(lim, 8 + 26 * Math.max(0, 1 - Math.abs(G.angD(v.h, ph)) / 0.8)); for (let i = q.i; i < q.p.length - 1 && D < 110; i++) { const dx = q.p[i + 1][0] - q.p[i][0], dz = q.p[i + 1][1] - q.p[i][1], h = Math.atan2(dx, dz), a = Math.abs(G.angD(ph, h)); if (a > 0.12) lim = Math.min(lim, Math.sqrt(Math.pow(Math.max(7, 26 - a * 24), 2) + 2 * 5.5 * Math.max(0, D - 9))); D += Math.hypot(dx, dz); ph = h; } v.navV = lim; return q.c; };
  GPS.falta = () => { const R = GPS.route; let L = 0; if (R) for (let i = 1; i < R.length; i++) L += Math.hypot(R[i][0] - R[i - 1][0], R[i][1] - R[i - 1][1]); return L; };
  GPS.naRua = naRua; GPS.rota = rota; GPS.clear = () => { GPS.route = null; GPS.dest = null; GPS.op = null; GPS.total = 0; if (beacon) beacon.visible = false; };
  // draw onto the mini/big map: toS(x,z) → [sx,sy]
  GPS.draw = (ctx, toS, width, raioMini=0) => {
    if (!GPS.dest) return;
    if (GPS.emVoo()) {
      let [x,y]=toS(...GPS.dest);
      const meio=ctx.canvas.width/2;
      const dx=x-meio,dy=y-meio,d=Math.hypot(dx,dy);
      const fora=raioMini && d>raioMini;
      if(fora){x=meio+dx*raioMini/d;y=meio+dy*raioMini/d;}
      const r=Math.max(8,Math.min(16,width+.5));
      ctx.save();ctx.translate(x,y);
      if(fora)ctx.rotate(Math.atan2(dy,dx)+Math.PI/2);
      ctx.fillStyle='#ffcb6b';ctx.strokeStyle='#181126';ctx.lineWidth=3;
      ctx.beginPath();ctx.moveTo(0,-r);
      if(fora){ctx.lineTo(r*.78,r*.8);ctx.lineTo(0,r*.45);ctx.lineTo(-r*.78,r*.8);}
      else{ctx.lineTo(r*.75,0);ctx.lineTo(0,r);ctx.lineTo(-r*.75,0);}
      ctx.closePath();ctx.stroke();ctx.fill();ctx.restore();
      return;
    }
    if (!GPS.route) return;
    ctx.save(); ctx.lineJoin = ctx.lineCap = 'round';
    for (const [w, col] of [[width + 3, 'rgba(25,5,50,.85)'], [width, '#8b45ff']]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); GPS.route.forEach(([x, z], i) => { const [sx, sy] = toS(x, z); i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); }); ctx.stroke(); }
    const [dx, dy] = toS(GPS.dest[0], GPS.dest[1]); ctx.fillStyle = '#8b45ff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(dx, dy, width * 1.6 + 3, 0, 7); ctx.fill(); ctx.stroke();
    ctx.restore();
  };
  G.register({
    name: 'gps', label: 'Calibrando o GPS…',
    init() { build(); buildBeacon(); },
    update(dt) {
      if (!GPS.dest) return;
      const P = G.Player, o = P.vehicle || P;
      if (GPS.emVoo()) {
        if(GPS.route)marcaAerea(...GPS.dest);
        const alt=o.y-G.ground(o.x,o.z);
        if(!GPS.op?.fica && alt<3 && Math.hypot(o.x-GPS.dest[0],o.z-GPS.dest[1])<(GPS.op?.raio||25)){
          GPS.clear();G.toast?.('Você chegou ao destino',2);
        }
        return;
      }
      if (!GPS.route) {
        GPS.set(...GPS.dest,true);
        return;
      }
      beacon.material.opacity = 0.55 + 0.25 * Math.sin(G.clock * 3);
      const op = GPS.op || {}, dd = Math.hypot(o.x - GPS.dest[0], o.z - GPS.dest[1]); if (!op.fica && (dd < (op.raio || 25) || (!GPS.liga && Math.hypot(o.x - GPS.fimRua[0], o.z - GPS.fimRua[1]) < 14))) { G.toast && G.toast('Você chegou ao destino', 2); GPS.clear(); return; }
      // cut what was already driven; off the line for more than a second = a new route from the street where the car is
      GPS.t -= dt; if (GPS.t > 0) return; GPS.t = 0.25;
      const R = GPS.route; let bi = 1, bd = 1e9, bx = 0, bz = 0, L = 0;
      const longe = GPS.liga && R.length > 2 && Math.hypot(o.x - GPS.fimRua[0], o.z - GPS.fimRua[1]) > 13; /* the stretch off the street only counts from the end of the street: never through a wall */
      for (let i = 1; i < R.length - (longe ? 1 : 0) && L < 220; i++) { const A = R[i - 1], B = R[i], dx = B[0] - A[0], dz = B[1] - A[1], l2 = dx * dx + dz * dz || 1e-6, t = Math.max(0, Math.min(1, ((o.x - A[0]) * dx + (o.z - A[1]) * dz) / l2)), X = A[0] + dx * t, Z = A[1] + dz * t, d = Math.hypot(X - o.x, Z - o.z); if (d < bd - 0.01) { bd = d; bi = i; bx = X; bz = Z; } L += Math.sqrt(l2); }
      if (bd < 16) { GPS.fora = 0; if (bi > 1) R.splice(0, bi - 1); R[0] = [bx, bz]; } else { GPS.fora = (GPS.fora || 0) + 0.25; const r = naRua(o.x, o.z); if (GPS.fora > 1 && (r && r.d < 11 || GPS.fora > 6 || bd > 90)) GPS.set(GPS.dest[0], GPS.dest[1], true); }
    },
  });
})();

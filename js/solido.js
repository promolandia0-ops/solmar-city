// ============================================================================
// SOLMAR CITY — solido.js (owner: lead)
// What you see is what you touch. Every part a building kit draws (box, cylinder, prism,
// roof) also leaves a solid; this module keeps them packed per 40 m tile and turns the ones
// around the player into real colliders (fine), while the rest of the map keeps the rough ones.
//  * walking height follows the triangles of the ground mesh that is really drawn
//  * swimming pools: a hole with a bed under the water, so the body goes in, swims, climbs out
//  * anything that moves (ships, cranes…) is dropped as soon as its matrix changes
// ============================================================================
(function () {
  const G = window.G, T = G.T, S = (G.Sol = { tiles: new Map(), pools: [], n: 0, ativos: 0, pend: [] }), TS = 40, cl = G.clamp;
  let W = null;
  const key = (i, j) => i * 4096 + j, tile = (x, z) => { const k = key(Math.floor(x / TS), Math.floor(z / TS)); let t = S.tiles.get(k); if (!t) S.tiles.set(k, (t = { lots: [], ms: new Map(), cols: null })); return t; };
  // ---------------------------------------------------------------- recording (called by the kits)
  // solid: [x, z, half width, half depth, bottom, top, rotation, material]
  S.box = (L, x, y, z, w, h, d, ry = 0, m = 0) => { if (h < 0) { y += h; h = -h; } L.push([x, z, Math.abs(w) / 2, Math.abs(d) / 2, y, y + h, ry, m]); };
  S.cyl = (L, x, y, z, r0, r1, h, m = 0) => { const R = Math.max(r0, r1); if (R < 0.02) return; if (m === 13) return S.box(L, x, y, z, R * 1.78, h, R * 1.78, 0, m), (L[L.length - 1][8] = R); // cones are cut in slices
    const n = Math.abs(r0 - r1) > 0.8 && h > 0.3 ? Math.min(5, Math.ceil(Math.abs(r0 - r1) / 0.8)) : 1; for (let i = 0; i < n; i++) { const r = r0 + (r1 - r0) * (n === 1 ? (r0 > r1 && R > 0.6 ? 0 : 0.5) : (i + 0.5) / n), yy = y + (h * i) / n, k = r < 0.5 ? 1 : r < 1.6 ? 2 : r < 6 ? 4 : 8; for (let j = 0; j < k; j++) { const a = (Math.PI / k) * j; if (k === 1) S.box(L, x, yy, z, r * 1.8, h / n, r * 1.8, 0, m); else if (k === 2) S.box(L, x, yy, z, r * 1.85, h / n, r * 0.77, a * 1, m); else S.box(L, x, yy, z, r * 2 * Math.cos(Math.PI / k / 2), h / n, r * 2 * Math.sin(Math.PI / k / 2), a, m); } if (k === 2) S.box(L, x, yy, z, r * 1.42, h / n, r * 1.42, 0, m); } };
  S.prism = (L, P, y, h, m = 0) => { let z0 = 1e9, z1 = -1e9; for (const p of P) { z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); } const n = cl(Math.ceil((z1 - z0) / 1.2), 1, 28), dz = (z1 - z0) / n; for (let i = 0; i < n; i++) { const z = z0 + dz * (i + 0.5), X = []; for (let a = 0, b = P.length - 1; a < P.length; b = a++) { const p = P[a], q = P[b]; if (p[1] > z !== q[1] > z) X.push(p[0] + ((z - p[1]) / (q[1] - p[1])) * (q[0] - p[0])); } X.sort((a, b) => a - b); for (let q = 0; q + 1 < X.length; q += 2) S.box(L, (X[q] + X[q + 1]) / 2, y, z, X[q + 1] - X[q], h, dz, 0, m); } };
  // roofs become steps you can stand on
  S.gable = (L, x0, x1, z0, z1, y, rise, ov, ax) => { const n = Math.max(3, Math.min(9, Math.ceil(rise / 0.33))); for (let i = 0; i < n; i++) { const k = 1 - (i + 0.5) / n, t = y + rise * ((i + 0.5) / n), b = y + rise * (i / n) - 0.1; if (ax === 'x') S.box(L, (x0 + x1) / 2, b, (z0 + z1) / 2, x1 - x0 + 2 * ov, t - b, (z1 - z0 + 2 * ov) * k + 0.1, 0, 3); else S.box(L, (x0 + x1) / 2, b, (z0 + z1) / 2, (x1 - x0 + 2 * ov) * k + 0.1, t - b, z1 - z0 + 2 * ov, 0, 3); } };
  S.hip = (L, x0, x1, z0, z1, y, rise, ov) => { const X0 = x0 - ov, X1 = x1 + ov, Z0 = z0 - ov, Z1 = z1 + ov, r = Math.min(X1 - X0, Z1 - Z0) / 2, n = Math.max(3, Math.min(9, Math.ceil(rise / 0.33))); for (let i = 0; i < n; i++) { const k = (i + 0.5) / n, b = y + rise * (i / n) - 0.16; S.box(L, (X0 + X1) / 2, b, (Z0 + Z1) / 2, X1 - X0 - 2 * r * k, y + rise * k - b, Z1 - Z0 - 2 * r * k, 0, 3); } };
  S.shed = (L, x0, x1, z0, z1, y, y2) => { const n = Math.max(1, Math.min(10, Math.ceil(Math.abs(y2 - y) / 0.3))); for (let i = 0; i < n; i++) { const k = (i + 0.5) / n; S.box(L, (x0 + x1) / 2, y + (y2 - y) * k - 0.12, z1 + (z0 - z1) * k, x1 - x0, 0.12, Math.abs(z1 - z0) / n, 0, 6); } };
  // round basins are fountains (ankle deep) unless the model says it is a pool (index 9); a rectangle is a pool from 1.9 m wide
  const rasa = (s) => (s[9] ? false : s[8] ? s[8] < 5.2 : Math.min(s[2], s[3]) < 0.95);
  // ---------------------------------------------------------------- fixing a finished kit (before its geometry is baked)
  // 1) a horizontal face that crosses the water of a pool is cut along the outline: no lawn or slab inside the basin
  const contorno = (s) => { const r = s[8] || 0, c = Math.cos(s[6]), q = Math.sin(s[6]); return r ? Array.from({ length: 24 }, (_, i) => [s[0] + Math.cos(-i * Math.PI / 12) * (r - 0.12), s[1] + Math.sin(-i * Math.PI / 12) * (r - 0.12)]) : [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [s[0] + i * s[2] * c + j * s[3] * q, s[1] - i * s[2] * q + j * s[3] * c]); };
  S.cavar = (k, sol = k.sol) => { const W0 = sol.filter((s) => s[7] === 13 && Math.max(s[2], s[3]) > 0.5); if (!W0.length) return 0; let cut = 0;
    for (const s of W0) { const raso = rasa(s), top = s[5], bed = top - (raso ? 0.34 : 1.95), O0 = contorno(s); let A = 0; for (let i = 0, j = O0.length - 1; i < O0.length; j = i++) A += O0[j][0] * O0[i][1] - O0[i][0] * O0[j][1]; const O = A < 0 ? O0.slice().reverse() : O0; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of O) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
      const P = [], N = [], C = [], M = []; let any = 0; const vm = k.m.length / (k.p.length / 3), emit = (poly, t) => { for (let i = 1; i + 1 < poly.length; i++) for (const v of [poly[0], poly[i], poly[i + 1]]) { P.push(v[0], v[1], v[2]); N.push(k.n[t * 9], k.n[t * 9 + 1], k.n[t * 9 + 2]); C.push(k.c[t * 9], k.c[t * 9 + 1], k.c[t * 9 + 2]); for (let q = 0; q < vm; q++) M.push(k.m[t * 3 * vm + q]); } };
      for (let t = 0; t * 9 < k.p.length; t++) { const i = t * 9, a = k.p, V = [[a[i], a[i + 1], a[i + 2]], [a[i + 3], a[i + 4], a[i + 5]], [a[i + 6], a[i + 7], a[i + 8]]], ny = Math.abs(k.n[i + 1]), y0 = Math.min(V[0][1], V[1][1], V[2][1]), y1 = Math.max(V[0][1], V[1][1], V[2][1]);
        if (k.m[t * 3 * vm] === 13 || (raso && (ny < 0.8 || y0 < bed + 0.02 || y1 > top + 0.06)) || y1 < bed + 0.02 || y0 > top + 0.06 || (ny > 0.8 && y1 > top + 0.06) || Math.max(V[0][0], V[1][0], V[2][0]) <= x0 || Math.min(V[0][0], V[1][0], V[2][0]) >= x1 || Math.max(V[0][2], V[1][2], V[2][2]) <= z0 || Math.min(V[0][2], V[1][2], V[2][2]) >= z1) { emit(V, t); continue; }
        let R = V; const out = []; for (let e = 0; e < O.length && R.length > 2; e++) { const A0 = O[e], B0 = O[(e + 1) % O.length], ll = Math.hypot(B0[0] - A0[0], B0[1] - A0[1]) || 1, sd = (v) => ((B0[0] - A0[0]) * (v[2] - A0[1]) - (B0[1] - A0[1]) * (v[0] - A0[0])) / ll - 0.015, I = [], X = []; for (let q = 0; q < R.length; q++) { const u = R[q], w = R[(q + 1) % R.length], su = sd(u), sw = sd(w); (su >= 0 ? I : X).push(u); if ((su >= 0) !== (sw >= 0)) { const f = su / (su - sw), m = [u[0] + (w[0] - u[0]) * f, u[1] + (w[1] - u[1]) * f, u[2] + (w[2] - u[2]) * f]; I.push(m); X.push(m); } } if (X.length > 2) out.push(X); R = I; }
        if (!raso) for (const [lim, up] of [[bed + 0.02, 1], [top + 0.06, -1]]) { if (R.length < 3) break; const I = [], X = []; for (let q = 0; q < R.length; q++) { const u = R[q], w = R[(q + 1) % R.length], su = (u[1] - lim) * up, sw = (w[1] - lim) * up; (su >= 0 ? I : X).push(u); if ((su >= 0) !== (sw >= 0)) { const f = su / (su - sw), m = [u[0] + (w[0] - u[0]) * f, lim, u[2] + (w[2] - u[2]) * f]; I.push(m); X.push(m); } } if (X.length > 2) out.push(X); R = I; }
        if (R.length > 2) { any = 1; cut++; for (const q of out) emit(q, t); } else emit(V, t); }
      if (any) { k.p = P; k.n = N; k.c = C; k.m = M; } } return cut; };
  // 2) big faces drawn without a solid (curved roofs, stands, wings) get one: slopes become steps you can walk on; walls only where asked
  S.cobrir = (k, wall) => { const a = k.p, vm = k.m.length / (a.length / 3), L = k.sol, G2 = new Map(), add = []; for (const s of L) { const e = Math.hypot(s[2], s[3]); for (let i = Math.floor((s[0] - e) / 8); i <= Math.floor((s[0] + e) / 8); i++) for (let j = Math.floor((s[1] - e) / 8); j <= Math.floor((s[1] + e) / 8); j++) { const q = i * 4096 + j; let l = G2.get(q); if (!l) G2.set(q, (l = [])); l.push(s); } }
    const has = (x, y, z) => { for (const s of G2.get(Math.floor(x / 8) * 4096 + Math.floor(z / 8)) || []) { if (y < s[4] - 0.25 || y > s[5] + 0.25) continue; const c = Math.cos(s[6]), q = Math.sin(s[6]), dx = x - s[0], dz = z - s[1]; if (Math.abs(dx * c - dz * q) < s[2] + 0.2 && Math.abs(dx * q + dz * c) < s[3] + 0.2) return true; } return false; };
    for (let i = 0; i + 8 < a.length; i += 18) { const i0 = i, mt = k.m[(i / 3) * vm], tri = !(Math.abs(a[i + 9] - a[i]) + Math.abs(a[i + 10] - a[i + 1]) + Math.abs(a[i + 11] - a[i + 2]) <= 0.001); if (tri) i -= 9; if (mt === 12 || mt === 13 || mt === 14) continue; let V = (tri ? [0, 3, 6] : [0, 3, 6, 15]).map((q) => [a[i0 + q], a[i0 + q + 1], a[i0 + q + 2]]); // triangles that do not share the first corner are looked at one by one
      const nx = k.n[i0], ny = k.n[i0 + 1], nz = k.n[i0 + 2], igual = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 0.002; V = V.filter((v, q) => !V.some((w, j) => j < q && igual(v, w))); if (V.length < 3) continue; const nv = V.length, md3 = (q) => V.reduce((t, v) => t + v[q], 0) / nv, cx = md3(0), cy = md3(1), cz = md3(2); if (cy < 0.6) continue; const e1 = Math.hypot(V[1][0] - V[0][0], V[1][1] - V[0][1], V[1][2] - V[0][2]), E3 = V[nv - 1], e2 = Math.hypot(E3[0] - V[0][0], E3[1] - V[0][1], E3[2] - V[0][2]); if (e1 * e2 < 1.6 || Math.min(e1, e2) < 0.35) continue;
      if (ny > 0.4) { if (cy < 1.6) continue; { let fora = 0, tot = 0; for (const f of [0.025, 0.5, 0.975]) for (const g of [0.025, 0.5, 0.975]) { const A = V[0], B = V[1], D = V[nv - 1], E = nv === 4 ? V[2] : null, p = [0, 1, 2].map((q) => E ? (A[q] * (1 - f) + B[q] * f) * (1 - g) + (D[q] * (1 - f) + E[q] * f) * g : A[q] + ((B[q] - A[q]) * f + (D[q] - A[q]) * (1 - f)) * g); tot++; if (!has(p[0], p[1], p[2])) fora++; } if (fora < tot * 0.25) continue; } const h = Math.hypot(nx, nz); let gx = h > 0.02 ? -nx / h : 1, gz = h > 0.02 ? -nz / h : 0, ret = h > 0.02; if (h <= 0.02) { let bl = 0; for (let e = 0; e < nv; e++) { const A = V[e], B = V[(e + 1) % nv], dx = B[0] - A[0], dz = B[2] - A[2], l = Math.hypot(dx, dz); if (l > bl) { bl = l; gx = dx / l; gz = dz / l; } } if (nv === 4) ret = Math.abs(V[0][0] + V[2][0] - V[1][0] - V[3][0]) + Math.abs(V[0][2] + V[2][2] - V[1][2] - V[3][2]) < 0.05 && Math.abs((V[1][0] - V[0][0]) * (V[3][0] - V[0][0]) + (V[1][2] - V[0][2]) * (V[3][2] - V[0][2])) < 0.03 * e1 * e2; } /* flat faces are sliced along their longest edge */ const U = V.map((v) => [(v[0] - cx) * gx + (v[2] - cz) * gz, (v[0] - cx) * -gz + (v[2] - cz) * gx, v[1]]); let u0 = 1e9, u1 = -1e9, y0 = 1e9, y1 = -1e9; for (const u of U) { u0 = Math.min(u0, u[0]); u1 = Math.max(u1, u[0]); y0 = Math.min(y0, u[2]); y1 = Math.max(y1, u[2]); } if (u1 - u0 < 0.05) continue; const n = cl(Math.max(Math.ceil((y1 - y0) / 0.3), nv === 3 || !ret ? Math.ceil((u1 - u0) / 1.2) : 1), 1, 14), yaw = Math.atan2(gx, gz);
        for (let q = 0; q < n; q++) { const lo = u0 + (u1 - u0) * q / n, hi = u0 + (u1 - u0) * (q + 1) / n, md = (lo + hi) / 2; let w0 = 1e9, w1 = -1e9; for (let e = 0; e < nv; e++) { const A = U[e], B = U[(e + 1) % nv]; if ((A[0] - md) * (B[0] - md) > 0 || Math.abs(A[0] - B[0]) < 1e-6) continue; const f = (md - A[0]) / (B[0] - A[0]), w = A[1] + (B[1] - A[1]) * f; w0 = Math.min(w0, w); w1 = Math.max(w1, w); } if (w1 - w0 < 0.1) continue; const wc = (w0 + w1) / 2, y = cy + (h > 0.02 ? md * h / ny : 0); add.push([cx + gx * md - gz * wc, cz + gz * md + gx * wc, (w1 - w0) / 2, (hi - lo) / 2 + 0.02, y - 0.22, y + 0.01, yaw, 6]); } }
      else if (wall && Math.abs(ny) <= 0.4) { if (has(cx, cy, cz)) continue; let bx = 0, bz = 1, bl = 0; for (let e = 0; e < nv; e++) for (let f = e + 1; f < nv; f++) { const dx = V[f][0] - V[e][0], dz = V[f][2] - V[e][2], l = Math.hypot(dx, dz); if (l > bl) { bl = l; bx = dx / l; bz = dz / l; } } if (bl < 0.4) continue; let y0 = 1e9, y1 = -1e9; for (const v of V) { y0 = Math.min(y0, v[1]); y1 = Math.max(y1, v[1]); } add.push([cx, cz, bl / 2, 0.09, y0, y1, Math.atan2(-bz, bx), 6]); } }
    for (const s of add) L.push(s); return add.length; };
  // drop what nobody can feel, cut the pools out of the slabs under them; returns { f: Float32Array(7 per solid), w: pools }
  S.pack = (L, o = {}) => {
    const w = [], out = []; for (const s of L) if (s[7] === 13 && Math.max(s[2], s[3]) > 0.5) w.push({ x: s[0], z: s[1], hw: s[2], hd: s[3], top: s[5], ry: s[6], r: s[8] || 0, raso: rasa(s) });
    let todo = L.filter((s) => { if (s[7] === 13) return false; const [, , hw, hd, y0, y1, , m] = s, h = y1 - y0, big = Math.max(hw, hd), sm = Math.min(hw, hd); if (big > 400 || !(big > 0) || !isFinite(y1)) return false; if (o.lote && y1 < 0.045 && !(hw * hd > 4 && y1 > -0.05)) return false; if (sm < 0.004) return big > 0.3 && h > 0.8; if (big < 0.11 && h < 0.7) return false; if (big < 0.2 && h < 0.24) return false; if (o.lote && m === 12 && y0 > 1.7 && h < 3) return false; if (m === 14 && big < 0.8 && sm < 0.12) return false; if (o.lote && y0 > 9 && hw * hd < 2.5 && big < 0.25 && h < 0.35) return false; return true; });
    // Every pool is a convex outline (disc = 28-gon). Whatever solid reaches into its water volume, at any angle,
    // is sliced along its own axis and loses the stretch covered by the outline. Nothing may stay inside the water.
    for (const p of w) {
      const rr = p.r ? Math.max(0.05, p.r - 0.12) : 0, pc = Math.cos(p.ry), ps = Math.sin(p.ry), bed = p.top - (p.raso ? 0.34 : 1.95), nx = [];
      const O = p.r ? Array.from({ length: 28 }, (_, i) => [p.x + Math.cos(i * Math.PI / 14) * rr, p.z + Math.sin(i * Math.PI / 14) * rr]) : [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [p.x + i * p.hw * pc + j * p.hd * ps, p.z - i * p.hw * ps + j * p.hd * pc]);
      for (const s of todo) {
        // only what lies between the bed and just above the water; posts and statues that rise from the pool stay
        if (s[5] <= bed + 0.02 || s[4] > p.top + 0.06 || s[5] > p.top + 0.6) { nx.push(s); continue; }
        const co = Math.cos(s[6]), si = Math.sin(s[6]), H = s[2], D = s[3], Q = O.map(([x, z]) => [(x - s[0]) * co - (z - s[1]) * si, (x - s[0]) * si + (z - s[1]) * co]); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
        for (const q of Q) { u0 = Math.min(u0, q[0]); u1 = Math.max(u1, q[0]); v0 = Math.min(v0, q[1]); v1 = Math.max(v1, q[1]); }
        if (u1 <= -H || u0 >= H || v1 <= -D || v0 >= D) { nx.push(s); continue; }
        const put = (x0, x1, z0, z1) => { if (x1 - x0 < 0.03 || z1 - z0 < 0.02) return; const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; nx.push([s[0] + cx * co + cz * si, s[1] - cx * si + cz * co, (x1 - x0) / 2, (z1 - z0) / 2, s[4], s[5], s[6], s[7]]); };
        const span = (v) => { let a = 1e9, b = -1e9; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) { const A = Q[i], B = Q[j]; if ((A[1] - v) * (B[1] - v) > 0) continue; if (Math.abs(A[1] - B[1]) < 1e-9) { a = Math.min(a, A[0], B[0]); b = Math.max(b, A[0], B[0]); } else { const u = A[0] + (v - A[1]) / (B[1] - A[1]) * (B[0] - A[0]); a = Math.min(a, u); b = Math.max(b, u); } } return [a, b]; };
        const z0 = Math.max(-D, v0), z1 = Math.min(D, v1); put(-H, H, -D, z0); put(-H, H, z1, D);
        const straight = !p.r && Math.abs(Math.sin(2 * (s[6] - p.ry))) < 0.02, n = straight ? 1 : cl(Math.ceil((z1 - z0) / 0.45), 1, 26);
        for (let i = 0; i < n; i++) { const lo = z0 + (z1 - z0) * i / n, hi = z0 + (z1 - z0) * (i + 1) / n; let a = 1e9, b = -1e9; for (const v of [lo + 1e-6, (lo + hi) / 2, hi - 1e-6]) { const e = span(v); a = Math.min(a, e[0]); b = Math.max(b, e[1]); } for (const q of Q) if (q[1] > lo && q[1] < hi) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); } if (a > b) { put(-H, H, lo, hi); continue; } put(-H, Math.min(H, a), lo, hi); put(Math.max(-H, b), H, lo, hi); }
      }
      todo = nx;
    }
    const f = new Float32Array(todo.length * 7); todo.forEach((s, i) => { for (let k = 0; k < 7; k++) f[i * 7 + k] = s[k]; }); return { f, w };
  };
  // ---------------------------------------------------------------- registration
  const ZERO = []; S.mesh = (m, L) => { if (L && L.length) S.pend.push([m, L]); };
  // Index all cells touched by a lot's real packed shape, not merely the lot centre.
  // Shared templates only need their local bounds computed once.
  const lotBounds = new WeakMap(), indexedLots = new WeakSet();
  function boundsOf(p) {
    let b = lotBounds.get(p); if (b) return b;
    const f = p.f; b = [Infinity, -Infinity, Infinity, -Infinity];
    for (let i = 0; i < f.length; i += 7) {
      const co = Math.abs(Math.cos(f[i + 6])), si = Math.abs(Math.sin(f[i + 6]));
      const ex = f[i + 2] * co + f[i + 3] * si, ez = f[i + 2] * si + f[i + 3] * co;
      b[0] = Math.min(b[0], f[i] - ex); b[1] = Math.max(b[1], f[i] + ex);
      b[2] = Math.min(b[2], f[i + 1] - ez); b[3] = Math.max(b[3], f[i + 1] + ez);
    }
    lotBounds.set(p, b); return b;
  }
  S.lote = (l) => {
    const p = l.m['so' + l.flip]; if (!p || indexedLots.has(l)) return;
    indexedLots.add(l);
    const co = Math.cos(l.a), si = Math.sin(l.a);
    if (p.f.length) {
      const b = boundsOf(p), cx = (b[0] + b[1]) / 2, cz = (b[2] + b[3]) / 2;
      const x = l.x + cx * co + cz * si, z = l.z - cx * si + cz * co;
      const hw = (b[1] - b[0]) / 2, hd = (b[3] - b[2]) / 2;
      const ex = Math.abs(co) * hw + Math.abs(si) * hd + 1, ez = Math.abs(si) * hw + Math.abs(co) * hd + 1;
      for (let i = Math.floor((x - ex) / TS); i <= Math.floor((x + ex) / TS); i++)
        for (let j = Math.floor((z - ez) / TS); j <= Math.floor((z + ez) / TS); j++)
          tile((i + 0.5) * TS, (j + 0.5) * TS).lots.push(l);
    }
    // Register a lot's pools exactly once even when its body overlaps many cells.
    for (const w of p.w) piscina(l.x + w.x * co + w.z * si, l.z - w.x * si + w.z * co, w, l.a + w.ry, l.y);
  };
  const piscina = (x, z, w, a, y) => S.pools.push({ x, z, c: Math.cos(a), s: Math.sin(a), hw: w.hw, hd: w.hd, r: w.r, top: y + w.top, bed: y + w.top - (w.raso ? 0.34 : 1.95), raso: w.raso });
  const _p = new T.Vector3(), _q = new T.Quaternion(), _s = new T.Vector3(), _e = new T.Euler();
  function meshes() { const L = S.pend; S.pend = []; const cars = new Set(); if (G.Veh) for (const v of G.Veh.list) if (v.g) cars.add(v.g);
    for (const [m, sol] of L) { let r = m, ok = true; for (; r; r = r.parent) { if (r.userData.nosol || cars.has(r)) { ok = false; break; } if (r === G.scene) break; } if (!ok || !r || m.isInstancedMesh) continue;
      m.updateWorldMatrix(true, false); m.matrixWorld.decompose(_p, _q, _s); _e.setFromQuaternion(_q, 'YXZ'); if (Math.abs(_e.x) > 0.02 || Math.abs(_e.z) > 0.02 || Math.abs(_s.x - _s.y) + Math.abs(_s.x - _s.z) > 0.02) continue; const a = _e.y, co = Math.cos(a), si = Math.sin(a), sc = _s.x, pk = S.pack(Math.abs(sc - 1) < 0.001 ? sol : sol.map((q) => { const t = q.slice(); for (let i = 0; i < 6; i++) t[i] *= sc; if (t[8]) t[8] *= sc; return t; })), f = pk.f, mx = m.matrixWorld.elements.slice(12, 15).concat(m.matrixWorld.elements[0]); m.userData.sol0 = mx; S.n += f.length / 7;
      for (const w of pk.w) piscina(_p.x + w.x * co + w.z * si, _p.z - w.x * si + w.z * co, w, a + w.ry, _p.y);
      const by = new Map(); for (let i = 0; i < f.length; i += 7) { const x = _p.x + f[i] * co + f[i + 1] * si, z = _p.z - f[i] * si + f[i + 1] * co, big = Math.max(f[i + 2], f[i + 3]) > 14, k = big ? 'G' : key(Math.floor(x / TS), Math.floor(z / TS)); let b = by.get(k); if (!b) by.set(k, (b = { x, z, L: [] })); b.L.push(x, z, f[i + 2], f[i + 3], _p.y + f[i + 4], _p.y + f[i + 5], a + f[i + 6]); }
      for (const [k, b] of by) if (k === 'G') S.grandes.push({ m, f: new Float32Array(b.L), cols: null }); else tile(b.x, b.z).ms.set(m, new Float32Array(b.L)); } }
  S.grandes = [];
  // ---------------------------------------------------------------- streaming
  const CURVO = /^(estadio|torreCurva|hangarA|hangarM|arena|praca|silo|torreRedonda)$/;
  const add = (out, x, z, hw, hd, y0, y1, a) => { const big = Math.max(hw, hd), c = G.addBox(x, z, hw, hd, a, y1, y1 - y0 > 1.9 && big > 0.55, y0); c.fino = 1; out.push(c); };
  const emit = (out, f, x, y, z, a) => { const co = Math.cos(a), si = Math.sin(a); for (let i = 0; i < f.length; i += 7) add(out, x + f[i] * co + f[i + 1] * si, z - f[i] * si + f[i + 1] * co, Math.max(0.02, f[i + 2]), Math.max(0.02, f[i + 3]), y + f[i + 4], y + f[i + 5], a + f[i + 6]); };
  const moved = (m) => { const e = m.matrixWorld.elements, q = m.userData.sol0; return !m.parent || Math.abs(e[12] - q[0]) + Math.abs(e[13] - q[1]) + Math.abs(e[14] - q[2]) > 0.02 || Math.abs(e[0] - q[3]) > 0.002; };
  // A large lot may overlap many active tiles, but owns exactly one set of fine
  // colliders. Reference counting preserves them while ANY overlapping tile is live.
  const activeLots = new Map(), releasedLots = new Set();
  S.lotDetail = (l) => { const q = activeLots.get(l); return q ? { refs: q.refs, count: q.cols.length } : { refs: 0, count: 0 }; };
  function acquireLot(l) {
    const q = activeLots.get(l);
    if (q) { q.refs++; return; }
    const cols = [], f = l.m['so' + l.flip].f;
    if (!f.length) return;
    try { emit(cols, f, l.x, l.y, l.z, l.a); } catch (e) {
      G.delCols(cols); throw e; // keep the existing rough collider if detail cannot be built
    }
    for (const c of cols) c.lote = l;
    activeLots.set(l, { refs: 1, cols });
    // The fine set is already installed. Curved/special shells retain the intentional coarse fallback.
    if (l.bxc && !CURVO.test(l.m.id)) { G.delCols(l.bxc); l.bxc = null; }
  }
  function releaseLot(l) {
    const q = activeLots.get(l); if (q && --q.refs === 0) releasedLots.add(l);
  }
  function flushReleasedLots() {
    // Off/on within one focus update doesn't recreate a big lot just because the
    // player crossed its centre or jumped between its two distant entrances.
    for (const l of releasedLots) {
      const q = activeLots.get(l); if (!q || q.refs > 0) continue;
      // Restore rough before removing fine, so there is never a hole in the collider set.
      if (!l.bxc) G.Obra.grosso(l);
      G.delCols(q.cols); activeLots.delete(l);
    }
    releasedLots.clear();
  }
  function on(t) {
    t.cols = []; // lot colliders live in activeLots, not the per-tile collection
    for (const l of t.lots) acquireLot(l);
    t.mc = new Map();
    for (const [m, f] of t.ms) {
      if (moved(m)) { t.ms.delete(m); continue; }
      const q = []; emit(q, f, 0, 0, 0, 0); t.mc.set(m, q);
    }
    S.ativos++;
  }
  function off(t) {
    const L = t.cols.slice();
    for (const q of t.mc.values()) for (const c of q) L.push(c);
    G.delCols(L);
    for (const l of t.lots) releaseLot(l);
    t.cols = t.mc = null; S.ativos--;
  }
  const live = new Set(); let tA = 0, last = [1e9, 1e9];
  S.foco = (x, z, all) => { const R = 62; if (!all && Math.hypot(x - last[0], z - last[1]) < 6 && !S.falta) return; last = [x, z]; S.falta = 0; const want = new Set(); for (let i = Math.floor((x - R) / TS); i <= Math.floor((x + R) / TS); i++) for (let j = Math.floor((z - R) / TS); j <= Math.floor((z + R) / TS); j++) want.add(key(i, j)); const P = [x, z]; void P;
    for (const k of live) if (!want.has(k)) { const t = S.tiles.get(k), i = Math.round(k / 4096), j = k - i * 4096; if (Math.hypot((i + 0.5) * TS - x, (j + 0.5) * TS - z) > R + 50) { off(t); live.delete(k); } }
    let n = 0; const L = [...want].filter((k) => !live.has(k) && S.tiles.has(k)).map((k) => { const i = Math.round(k / 4096), j = k - i * 4096; return [Math.hypot((i + 0.5) * TS - x, (j + 0.5) * TS - z), k]; }).sort((a, b) => a[0] - b[0]); for (const [d, k] of L) { if (!all && n >= 2 && d > 40) { S.falta = 1; break; } on(S.tiles.get(k)); live.add(k); n++; }
    flushReleasedLots();
    for (const g of S.grandes) { const m = g.m; if (g.cols === null && g.f && !moved(m)) { g.cols = []; emit(g.cols, g.f, 0, 0, 0, 0); } } };
  // ---------------------------------------------------------------- the ground you see
  const tl = new Map(); let TILE = 500, B = null;
  S.malha = (x, z) => { // height of the drawn triangle, or null while the tile is still coarse
    if (!B) return null; const tx = Math.floor((x - B.x0) / TILE), tz = Math.floor((z - B.z0) / TILE), t = tl.get(tx * 64 + tz); if (!t) return null; const p = t.mesh.geometry.attributes.position; if (!p) return null; const N = Math.round(Math.sqrt(p.count)), n = N - 3, st = TILE / n, u = (x - B.x0 - tx * TILE) / st, v = (z - B.z0 - tz * TILE) / st, i = cl(Math.floor(u), 0, n - 1), j = cl(Math.floor(v), 0, n - 1), f = u - i, g = v - j, a = p.array, H = (q, r) => a[((r + 1) * N + q + 1) * 3 + 1];
    return f + g < 1 ? H(i, j) * (1 - f - g) + H(i + 1, j) * f + H(i, j + 1) * g : H(i + 1, j + 1) * (f + g - 1) + H(i + 1, j) * (1 - g) + H(i, j + 1) * (1 - f); };
  // triangles of streets, pavements and paved lanes, by 4 m cells
  let TR = null; const PC = 4, pk = (i, j) => (i + 2048) * 4096 + j + 2048;
  function pisos() { const L = []; G.scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && /^(rua_(rod|walk|hwy|local|road|beco)|calcadao|viela)/.test(o.name)) L.push(o); }); let n = 0; for (const m of L) n += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; const V = new Float32Array(n * 9), K = new Uint8Array(n); let k = 0; for (const m of L) { const p = m.geometry.attributes.position.array, ix = m.geometry.index && m.geometry.index.array, c = ix ? ix.length : p.length / 3, w = /walk|calcadao|viela/.test(m.name) ? 1 : 0; for (let i = 0; i < c; i += 3) { const a = (ix ? ix[i] : i) * 3, b = (ix ? ix[i + 1] : i + 1) * 3, d = (ix ? ix[i + 2] : i + 2) * 3, A = (p[b] - p[a]) * (p[d + 2] - p[a + 2]) - (p[b + 2] - p[a + 2]) * (p[d] - p[a]); if (Math.abs(A) < 0.004) continue; const up = Math.abs(A), e = Math.max(p[a + 1], p[b + 1], p[d + 1]) - Math.min(p[a + 1], p[b + 1], p[d + 1]); if (e > 0.5 && up < e * 0.6) continue; const o = k * 9; for (let q = 0; q < 3; q++) { V[o + q] = p[a + q]; V[o + 3 + q] = p[b + q]; V[o + 6 + q] = p[d + q]; } K[k++] = w; } }
    // counting sort into cells
    const cnt = new Map(), each = (f) => { for (let i = 0; i < k; i++) { const o = i * 9, x0 = Math.min(V[o], V[o + 3], V[o + 6]), x1 = Math.max(V[o], V[o + 3], V[o + 6]), z0 = Math.min(V[o + 2], V[o + 5], V[o + 8]), z1 = Math.max(V[o + 2], V[o + 5], V[o + 8]); for (let a = Math.floor(x0 / PC); a <= Math.floor(x1 / PC); a++) for (let b = Math.floor(z0 / PC); b <= Math.floor(z1 / PC); b++) f(pk(a, b), i); } };
    each((q) => cnt.set(q, (cnt.get(q) || 0) + 1)); let t = 0; const at = new Map(); for (const [q, c] of cnt) { at.set(q, [t, 0]); t += c; } const I = new Uint32Array(t); each((q, i) => { const a = at.get(q); I[a[0] + a[1]++] = i; }); TR = { V, K, I, at }; S.tri = k; }
  S.piso = (x, z, est, walk) => { if (!TR) return null; const c = TR.at.get(pk(Math.floor(x / PC), Math.floor(z / PC))); if (!c) return null; const V = TR.V; let best = null; for (let q = c[0]; q < c[0] + c[1]; q++) { const i = TR.I[q]; if (!walk && TR.K[i]) continue; const o = i * 9, ax = V[o], az = V[o + 2], bx = V[o + 3] - ax, bz = V[o + 5] - az, cx = V[o + 6] - ax, cz = V[o + 8] - az, D = bx * cz - bz * cx, px = x - ax, pz = z - az, u = (px * cz - pz * cx) / D, v = (bx * pz - bz * px) / D; if (u < -0.004 || v < -0.004 || u + v > 1.004) continue; const y = V[o + 1] + u * (V[o + 4] - V[o + 1]) + v * (V[o + 7] - V[o + 1]); if (Math.abs(y - est) < 0.8 && (best === null || y > best)) best = y; } return best; };
  const buraco = (x, z) => { for (const r of W.buracos || ZERO) if (x > r[0] - 5 && x < r[1] + 5 && z > r[2] - 5 && z < r[3] + 5) return true; return false; };
  // ---------------------------------------------------------------- pools
  // Recessed pool interior: the same footprint and bed used by swimming, not a second flat ground.
  // Stream only nearby basins instead of allocating these meshes for the whole city.
  let poolMat = null, poolSurfaceMat = null; const basinMeshes = new Map();
  function basin(p) {
    if (!poolMat) {
      const canvas = G.cv(64,64), ctx = canvas.getContext('2d');
      ctx.fillStyle = '#70a6b5'; ctx.fillRect(0,0,64,64);
      for(let z=0;z<4;z++)for(let x=0;x<4;x++){const i=(x*17+z*13)%5;ctx.fillStyle=['#badcde','#accecf','#c6e0df','#a5cdd2','#b4d6d8'][i];ctx.fillRect(x*16+1,z*16+1,14,14);}
      const tex = new T.CanvasTexture(canvas); tex.wrapS=tex.wrapT=T.RepeatWrapping; tex.encoding=T.sRGBEncoding;
      poolMat = new T.MeshStandardMaterial({map:tex,roughness:0.75,side:T.DoubleSide}); if(G.Agua29)G.Agua29.causticas(poolMat);
      // Below the surface the original opaque water cap was culled, revealing the sky.
      // A separate back-facing surface keeps the existing above-water renderer intact.
      poolSurfaceMat = new T.ShaderMaterial({
        side:T.BackSide, depthWrite:true, uniforms:{uTime:G.U.time,uNight:G.U.night},
        vertexShader:`varying vec3 vPool; void main(){vPool=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
        fragmentShader:`uniform float uTime;uniform float uNight;varying vec3 vPool;
          void main(){vec2 p=vPool.xz;float w=sin(p.x*7.0+p.y*3.3+uTime*1.6)+sin(p.y*8.3-p.x*3.4-uTime*1.2)+sin((p.x+p.y)*5.1-uTime*2.0);
          float ripple=pow(1.0-abs(sin(w*1.45)),6.0);vec3 c=mix(vec3(0.13,0.42,0.55),vec3(0.40,0.76,0.82),0.38+0.45*ripple);
          c*=1.0-0.65*uNight;gl_FragColor=vec4(c,1.0);}`
      });
    }
    const ring = p.r ? Array.from({length:48},(_,i)=>{const a=i*Math.PI/24,r=p.r-0.12;return [Math.cos(a)*r,Math.sin(a)*r];}) : [[-p.hw,-p.hd],[p.hw,-p.hd],[p.hw,p.hd],[-p.hw,p.hd]];
    const ps=[],uv=[],lo=p.bed-p.top+0.005,hi=-0.015;
    const pt=(a,y)=>[a[0],y,a[1]], tri=(a,b,c,ta,tb,tc)=>{ps.push(...a,...b,...c);uv.push(...ta,...tb,...tc);};
    let u=0;
    for(let i=0;i<ring.length;i++){
      const a=ring[i],b=ring[(i+1)%ring.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]),v=hi-lo;
      tri([0,lo,0],pt(b,lo),pt(a,lo),[0,0],[b[0],b[1]],[a[0],a[1]]);
      tri(pt(a,lo),pt(b,lo),pt(b,hi),[u,0],[u+l,0],[u+l,v]);
      tri(pt(a,lo),pt(b,hi),pt(a,hi),[u,0],[u+l,v],[u,v]);u+=l;
    }
    const geo = new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(ps,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.computeVertexNormals();geo.computeBoundingSphere();
    const m = new T.Mesh(geo,poolMat);m.position.set(p.x,p.top,p.z);m.rotation.y=Math.atan2(p.s,p.c);m.name='piscina_bacia';m.userData.nosol=1;
    if(G.Agua29){const w=G.Agua29.piscina(p,ring);if(w)m.add(w);}
    const cap=[];for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length];cap.push(0,hi,0,b[0],hi,b[1],a[0],hi,a[1]);}
    const cg=new T.BufferGeometry();cg.setAttribute('position',new T.Float32BufferAttribute(cap,3));cg.computeBoundingSphere();const cm=new T.Mesh(cg,poolSurfaceMat);cm.name='piscina_superficie_inferior';cm.userData.nosol=1;m.add(cm);
    return m;
  }
  let basinX=Infinity,basinZ=Infinity,basinCount=-1;
  S.poolVisuals = (x,z) => {
    if(basinCount===S.pools.length && Math.hypot(x-basinX,z-basinZ)<12)return;
    basinX=x;basinZ=z;basinCount=S.pools.length;
    const near=new Set(S.pools.filter(p=>Math.hypot(x-p.x,z-p.z)<Math.max(p.hw,p.hd)+50));
    for(const [p,m] of basinMeshes)if(!near.has(p)){G.scene.remove(m);m.traverse(o=>{if(o.geometry)o.geometry.dispose();});basinMeshes.delete(p);}
    for(const p of near)if(!basinMeshes.has(p)){const m=basin(p);G.scene.add(m);basinMeshes.set(p,m);}
    const F=G.World.furo;if(F){const L=[...near].sort((a,b)=>Math.hypot(x-a.x,z-a.z)-Math.hypot(x-b.x,z-b.z)).slice(0,6);F.n.value=L.length;L.forEach((p,i)=>{F.a.value[i].set(p.x,p.z,p.c,p.s);F.b.value[i].set(p.hw,p.hd,p.r?p.r-0.12:0,p.top);});}
  };
  const PH = new Map(); const ph = (p) => { const R = Math.hypot(p.hw, p.hd); for (let i = Math.floor((p.x - R) / 16); i <= Math.floor((p.x + R) / 16); i++) for (let j = Math.floor((p.z - R) / 16); j <= Math.floor((p.z + R) / 16); j++) { const k = key(i, j); let l = PH.get(k); if (!l) PH.set(k, (l = [])); l.push(p); } };
  S.dentro = (p, x, z, m = 0) => { const dx = x - p.x, dz = z - p.z; if (p.r) return dx * dx + dz * dz < (p.r - 0.12 + m) ** 2; return Math.abs(dx * p.c - dz * p.s) < p.hw + m && Math.abs(dx * p.s + dz * p.c) < p.hd + m; };
  S.pool = (x, z) => { const l = PH.get(key(Math.floor(x / 16), Math.floor(z / 16))); if (!l) return null; const P = G.Player; for (const p of l) if (S.dentro(p, x, z) && !(P && P.y < p.bed - 0.7) && !(P && P.y > p.top + 60)) return p; return null; };
  function wrap() {
    const sg = G.smoothGround, g0 = G.ground, fns = G.heightFns, iC = fns.findIndex((f) => /cover\(uhash/.test(f.toString())), M = G.Metro || {};
    const outras = (x, z) => { let h = -Infinity; for (let i = 0; i < fns.length; i++) if (i !== iC) { const v = fns[i](x, z); if (v > h) h = v; } return h; };
    G.smoothGround = (x, z) => { const p = S.pool(x, z); if (p) return p.bed; if (G.subQ && (G.sub || M.ride || M.out)) return sg(x, z); let h = S.malha(x, z); if (h === null || buraco(x, z)) return sg(x, z); const cv = iC >= 0 ? fns[iC](x, z) : -Infinity, t = cv > -1e8 ? S.piso(x, z, Math.max(h, cv), 0) : null; if (t !== null) h = Math.max(h, t); else if (cv > h) h = cv; return Math.max(h, outras(x, z)); };
    // on foot: the very triangles of asphalt and pavement
    G.ground = (x, z) => { const p = S.pool(x, z); if (p) return p.bed; if (G.subQ && (G.sub || M.ride || M.out)) return g0(x, z); const h = S.malha(x, z); if (h === null || buraco(x, z)) return g0(x, z); const r = G.roadAt(x, z), e = r && r.d < r.o.w / 2 + r.o.sw + 3 ? 1 : 0, cv = iC >= 0 ? fns[iC](x, z) : -Infinity; let v = h; if (e || cv > -1e8) { const b = cv > -1e8 ? cv : Math.max(h, r.h + 0.1), t = S.piso(x, z, b, 1); if (t !== null) v = Math.max(h, t); else if (cv > h) v = cv; } else { const t = S.piso(x, z, h, 1); if (t !== null) v = Math.max(h, t); } return Math.max(v, outras(x, z)); };
    const wy = G.waterY; G.waterY = (x, z) => { const p = S.pool(x, z); return p ? p.top : wy(x, z); }; const A = G.Agua, sf = A.surf; A.surf = (x, z) => { const p = S.pool(x, z); if (p) { const t = G.U.time.value; return p.top + 0.02 * Math.sin(x * 2.1 + t * 2) + 0.015 * Math.sin(z * 2.6 - t * 1.7); } return sf(x, z); };
    const wx = G.isSidewalk; G.isSidewalk = (x, z) => (S.pool(x, z) ? false : wx(x, z));
    const sw = A.swim; let em = 0; A.swim = (P, c, dt, inp, dx, dz, mag, run) => { const p = S.pool(P.x, P.z); sw(P, c, dt, inp, dx, dz, mag, run); if (!p) return; const l = Math.hypot(dx, dz) || 1, X = P.x + dx / l * 0.75, Z = P.z + dz / l * 0.75; // at the edge, keep pushing: he pulls himself out
      if (mag > 0.4 && !S.dentro(p, X, Z)) { em += dt; if (em > 0.22 || inp.jump) { em = 0; const y = P.y; A.leave(P); P.y = Math.min(y, p.top - 0.75); P.ground = true; P.swim = false; if (!G.Passo.tryClimb(P, Math.atan2(dx, dz))) P.y = y; } } else em = 0; };
    // wading: rings and drops in fountains
    let wt = 0; S.vadear = (dt) => { const P = G.Player; if (!P || P.vehicle || P.swim) return; const p = S.pool(P.x, P.z); if (!p || P.y > p.top + 0.1) return; const v = Math.hypot(P.vx, P.vz); wt -= dt * v; if (wt < 0) { wt = 0.75; A.ring(P.x, P.z, 0.2, 0.9, 1.2, 0.5, p.top); for (let i = 0; i < 7; i++) A.drop(P.x + (Math.random() - 0.5) * 0.4, p.top + 0.03, P.z + (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 1.6, 1 + Math.random() * 1.4, (Math.random() - 0.5) * 1.6, 0.5, 0.045); G.sfx.play('splash', 0.12); } };
  }
  S.mod = { name: 'solido', label: 'Ligando a física de tudo…', init() {
    const t0 = performance.now(); W = G.World; B = W.bounds || W.B || null; if (W.tiles && W.tiles.length) { const t = W.tiles[0]; B = { x0: t.cx - (t.tx + 0.5) * TILE, z0: t.cz - (t.tz + 0.5) * TILE }; for (const q of W.tiles) tl.set(q.tx * 64 + q.tz, q); }
    for (const l of G.Obra.lots) S.lote(l); G.scene.traverse((o) => { if (o.isMesh && o.geometry.userData.sol && !o.isInstancedMesh && !o.userData.sol0) S.pend.push([o, o.geometry.userData.sol]); }); meshes(); pisos(); for (const p of S.pools) if (p.z > 1780 && p.top > 28 && p.top < 30) { p.raso = true; p.bed = p.top - 0.3; } /* the cruise ship: paddling pools on the deck */ S.pools.forEach(ph); G.solOn = true; wrap(); const P = G.Player || G.P || { x: 0, z: 0 }; S.foco(P.x, P.z, true); S.poolVisuals(P.x,P.z); S.ms = performance.now() - t0;
  }, update(dt) { const P = G.Player; if (!P) return; if (S.pend.length) meshes(); const v = P.vehicle, k = v ? 0.5 : 0.25, x = P.x + (v ? v.vx || 0 : P.vx || 0) * k, z = P.z + (v ? v.vz || 0 : P.vz || 0) * k; S.foco(x, z, Math.hypot(P.x - last[0], P.z - last[1]) > 90); S.vadear(dt); S.poolVisuals(P.x,P.z);
    tA -= dt; if (tA < 0) { tA = 0.4; for (const q of live) { const t = S.tiles.get(q); for (const [m, L] of t.mc) if (moved(m)) { G.delCols(L); t.mc.delete(m); t.ms.delete(m); } } for (const g of S.grandes) if (g.cols && g.cols.length && moved(g.m)) { G.delCols(g.cols); g.cols = []; g.f = null; } } } };
})();

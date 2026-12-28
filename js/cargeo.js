// ============================================================================
// SOLMAR CITY — cargeo.js (owner: lead / frota)
// Car bodies, modelled in code. 12 original classes, each with its own profile,
// arches, greenhouse, face, wheels and details (no real brands or models).
//  * body = side panels + bonnet/roof/boot lofted along z, front and rear faces with
//    their own profile, wheel arches cut in; crease-aware normals.
//  * lamps, grilles, glass, door gaps, stripes are patches projected onto that shell.
//  * every vertex carries a colour and a finish: 1 body paint (tinted per car), .75 gloss
//    trim, .5 chrome, .25 satin alloy, 0 rubber/plastic.
//  * all classes live in one float texture per part; the vertex shader fetches
//    (gl_VertexID, aType), so every car in the world is still ONE instanced draw call
//    per part, whatever its class. A ≤260-triangle version of each is used far away.
// ============================================================================
(function () {
  const G = window.G, T = G.T, cl = G.clamp, lerp = G.lerp, sm = G.smooth;
  const PAINT = 1, GLOSS = 0.75, CHROME = 0.5, SATIN = 0.25, MATTE = 0;
  const BLK = '#060607', PLAS = '#141517', SIL = '#c9cdd2', WHITE = '#ffffff';

  // monotone cubic through control points [[x,y]…] (any order)
  function crv(P) {
    if (typeof P === 'number') return () => P;
    P = P.slice().sort((a, b) => a[0] - b[0]); const n = P.length; if (n === 1) return () => P[0][1];
    const d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((P[i + 1][1] - P[i][1]) / Math.max(1e-6, P[i + 1][0] - P[i][0]));
    m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]);
    return (x) => { if (x <= P[0][0]) return P[0][1]; if (x >= P[n - 1][0]) return P[n - 1][1]; let i = 0; while (x > P[i + 1][0]) i++;
      const h = P[i + 1][0] - P[i][0], t = (x - P[i][0]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * P[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * P[i + 1][1] + (t3 - t2) * h * m[i + 1]; };
  }
  const _c = new T.Color(), HEX = {}; const rgb = (h) => HEX[h] || (HEX[h] = (_c.set(h), [_c.r, _c.g, _c.b]));
  const bucket = () => ({ p: [], c: [], m: [], dn: [], n: null }); // dn: ready-made normals of decals (zeros elsewhere)
  function tri(B, a, b, c, col, mk) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], X = uy * vz - uz * vy, Y = uz * vx - ux * vz, Z = ux * vy - uy * vx;
    if (X * X + Y * Y + Z * Z < 1e-13) return; B.p.push(...a, ...b, ...c); for (let k = 0; k < 3; k++) { B.c.push(...col); B.m.push(mk); B.dn.push(0, 0, 0); }
  }
  // rows × cols grid, turned so that its average normal looks along `out`
  function grid(B, rows, cols, f, out, col, mk) {
    const P = []; for (let i = 0; i < rows; i++) { P.push([]); for (let j = 0; j < cols; j++) P[i].push(f(i, j)); }
    let s = 0; for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) { const a = P[i][j], b = P[i + 1][j + 1], c = P[i + 1][j], d = P[i][j + 1], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2]; s += (uy * vz - uz * vy) * out[0] + (uz * vx - ux * vz) * out[1] + (ux * vy - uy * vx) * out[2]; }
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) {
      const a = P[i][j], b = P[i][j + 1], c = P[i + 1][j], d = P[i + 1][j + 1], C = rgb(typeof col === 'function' ? col(i, j) : col), M = typeof mk === 'function' ? mk(i, j) : mk;
      if (s > 0) { tri(B, a, c, b, C, M); tri(B, b, c, d, C, M); } else { tri(B, a, b, c, C, M); tri(B, b, d, c, C, M); }
    }
  }
  function geo(B, g, col, mk) { // add a three geometry
    g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position.array, C = rgb(col); for (let i = 0; i < p.length; i += 9) tri(B, [p[i], p[i + 1], p[i + 2]], [p[i + 3], p[i + 4], p[i + 5]], [p[i + 6], p[i + 7], p[i + 8]], C, mk);
  }
  function normals(B, crease) { // smooth inside the crease angle, sharp beyond it
    const p = B.p, nt = p.length / 9, F = new Float64Array(nt * 3), map = new Map(), N = new Float32Array(p.length), cs = Math.cos(crease);
    const key = (i) => Math.round(p[i] * 5e3) + ',' + Math.round(p[i + 1] * 5e3) + ',' + Math.round(p[i + 2] * 5e3);
    for (let t = 0; t < nt; t++) { const o = t * 9, ux = p[o + 3] - p[o], uy = p[o + 4] - p[o + 1], uz = p[o + 5] - p[o + 2], vx = p[o + 6] - p[o], vy = p[o + 7] - p[o + 1], vz = p[o + 8] - p[o + 2]; F[t * 3] = uy * vz - uz * vy; F[t * 3 + 1] = uz * vx - ux * vz; F[t * 3 + 2] = ux * vy - uy * vx; for (let k = 0; k < 3; k++) { const K = key(o + k * 3); let L = map.get(K); if (!L) map.set(K, (L = [])); L.push(t); } }
    const L3 = (t) => Math.hypot(F[t * 3], F[t * 3 + 1], F[t * 3 + 2]) || 1;
    for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { const o = t * 9 + k * 3; if (B.dn[o] || B.dn[o + 1] || B.dn[o + 2]) { N[o] = B.dn[o]; N[o + 1] = B.dn[o + 1]; N[o + 2] = B.dn[o + 2]; continue; } let x = 0, y = 0, z = 0; const lt = L3(t); for (const u of map.get(key(o))) { if (F[t * 3] * F[u * 3] + F[t * 3 + 1] * F[u * 3 + 1] + F[t * 3 + 2] * F[u * 3 + 2] < cs * lt * L3(u)) continue; x += F[u * 3]; y += F[u * 3 + 1]; z += F[u * 3 + 2]; } const l = Math.hypot(x, y, z) || 1; N[o] = x / l; N[o + 1] = y / l; N[o + 2] = z / l; }
    B.n = N; return B;
  }

  // ---------------------------------------------------------------- the body builder
  function build(S) {
    const B = bucket(), GL = bucket(), LI = bucket(), LO = bucket(), LL = bucket();
    const zF = S.z[0], zR = S.z[1], [af, ar] = S.ax, rw = S.rw, ra = S.ra || rw + 0.065;
    const top = crv(S.top), sh = crv(S.sh), wid = crv(S.wid), bot = crv(S.bot), nose = crv(S.nose || [[0, 0]]), tail = crv(S.tail || [[0, 0]]), rd = S.rd || 0.06, tuck = S.tuck === undefined ? 0.05 : S.tuck, tum = S.tum === undefined ? 0.03 : S.tum, pn = S.pn === undefined ? 0.2 : S.pn, pt = S.pt === undefined ? 0.13 : S.pt, pp = S.pp || 2.6;
    const NJ = 9;
    function section(z, bo, bed) { // [[x,y]×9] from the sill to the centre line
      const b0 = bot(z), s = sh(z), t = top(z), w = wid(z), h = s - b0, b = bo == null ? b0 : bo;
      const X = (y) => { const u = (y - b0) / h; let x = w * (u < 0.62 ? 1 - tuck * Math.pow((0.62 - u) / 0.62, 2) : 1 - tum * Math.pow((u - 0.62) / 0.38, 1.6)); if (S.scal) x -= S.scal * Math.max(0, 1 - Math.pow((u - 0.42) / 0.24, 2)) * sm(af - ra - 0.05, af - ra - 0.3, z) * sm(ar + ra + 0.05, ar + ra + 0.3, z);
        if (S.fl) for (const zc of [af, ar]) { const r = Math.hypot(z - zc, y - rw); x += S.fl * Math.pow(cl(1 - (r - ra) / 0.15, 0, 1), 1.4); } return x; };
      const y5 = s, Y = [b, b0 + 0.05, b0 + h * 0.3, b0 + h * 0.62, s - rd, s - rd * 0.28]; for (let j = 1; j < 6; j++) Y[j] = Math.max(Y[j], Math.min(b + 0.045 * j, lerp(b, y5 - 0.002, j / 6)));
      const P = Y.map((y, j) => [X(y) - (j === 5 ? rd * 0.24 : 0) - (j === 0 && bo == null ? 0.02 : 0), y]), xe = X(s) - rd * 0.9;
      P.push([xe, s]); // 6
      if (bed) { P.push([xe - 0.05, S.bed[2]], [0, S.bed[2]]); P[6][0] = xe - 0.03; } else P.push([xe * 0.5, lerp(s, t, 0.78)], [0, t]);
      return P;
    }
    const place = (x, y, z, w) => { // nose / tail profile + plan curvature
      const kf = Math.pow(cl((z - zF + 0.52) / 0.52, 0, 1), 1.12), kr = Math.pow(cl((zR + 0.5 - z) / 0.5, 0, 1), 1.12), q = Math.pow(Math.min(1.2, Math.abs(x) / w), pp); return z + kf * (nose(y) - pn * q) - kr * (tail(y) - pt * q); };
    // stations: [z, arch height | null, bed?]
    const st = []; const inBed = (z) => S.bed && z < S.bed[0] && z > S.bed[1];
    const span = (a, b, n) => { for (let i = 1; i < n; i++) st.push([lerp(a, b, i / n), null]); };
    st.push([zF, null], [zF - 0.05, null], [zF - 0.15, null]); span(zF - 0.15, af + ra, S.nf || 2);
    const arch = (zc) => { st.push([zc + ra, null]); const n = 7; for (let i = 0; i <= n; i++) { const a = Math.PI * i / n; st.push([zc + ra * Math.cos(a), rw + ra * Math.sin(a) * (S.archTop || 1)]); } st.push([zc - ra, null]); };
    arch(af); span(af - ra, ar + ra, 4); arch(ar); span(ar - ra, zR + 0.15, 2); st.push([zR + 0.15, null], [zR + 0.05, null], [zR, null]);
    if (S.bed) for (const z of [S.bed[0], S.bed[1]]) for (const o of [0.001, -0.001]) { const d = Math.abs(z + o - ar), a = d < ra ? rw + Math.sqrt(ra * ra - d * d) : null; st.push([z + o, a]); }
    st.sort((a, b) => b[0] - a[0] || 0);
    // (arch ends share z with a sill station: keep sill outside, arch inside)
    for (let i = 0; i < st.length - 1; i++) if (st[i][0] === st[i + 1][0]) { const front = [af + ra, ar + ra].includes(st[i][0]); if (front === (st[i][1] !== null)) { const q = st[i]; st[i] = st[i + 1]; st[i + 1] = q; } }
    const SEC = st.map(([z, a]) => section(z, a, inBed(z))), W = st.map(([z]) => wid(z));
    const pt3 = (i, j, sx) => { const [x, y] = SEC[i][j]; return [sx * x, y, place(x, y, st[i][0], W[i])]; };
    const bodyCol = (i, j) => (j === 0 ? (S.sill || PLAS) : S.bed && j >= 6 && inBed(st[i][0]) && inBed(st[i + 1][0]) ? '#17181a' : WHITE), bodyMk = (i, j) => (j === 0 ? MATTE : S.bed && j >= 6 && inBed(st[i][0]) && inBed(st[i + 1][0]) ? MATTE : S.clad && j < 2 ? MATTE : PAINT);
    const colF = (i, j) => (S.clad && j < 2 ? PLAS : bodyCol(i, j));
    for (const sx of [1, -1]) grid(B, st.length, 7, (i, j) => pt3(i, j, sx), [sx, 0.2, 0], colF, bodyMk);
    const keep = st.map((_, i) => i).filter((i) => { const [z, a] = st[i]; if (a == null || (S.bed && z < S.bed[0] + 0.1)) return true; const zc = z > 0 ? af : ar, u = (z - zc) / ra; return Math.abs(u) < 0.3 && u > 0 || Math.abs(Math.abs(u) - 1) < 1e-4 && false; });
    for (const sx of [1, -1]) grid(B, keep.length, 3, (i, j) => pt3(keep[i], j + 6, sx), [0, 1, 0], (i, j) => bodyCol(keep[i], j + 6), (i, j) => bodyMk(keep[i], j + 6));
    for (const [i, s] of [[0, 1], [st.length - 1, -1]]) grid(B, NJ, 7, (j, m) => { const u = [-1, -0.8, -0.45, 0, 0.45, 0.8, 1][m], [x, y] = SEC[i][j]; return [x * u, y, place(x * u, y, st[i][0], W[i])]; }, [0, 0, s], (j) => (j === 0 || (S.clad && j < 2) ? PLAS : WHITE), (j) => (j === 0 || (S.clad && j < 2) ? MATTE : PAINT));
    // greenhouse
    const g = S.gh; let yR, GS;
    if (g) {
      yR = crv(g.r); const R = g.r.map((q) => q[0]).sort((a, b) => b - a), z0 = R[0], z1 = R[R.length - 1], [rf, rb] = g.rf, wb = crv(g.wb), tg = g.tum || 0.42, rr = g.rr || 0.09, pf = g.pf === undefined ? 0.13 : g.pf, pr = g.pr === undefined ? 0.1 : g.pr, cr = g.cr === undefined ? 0.02 : g.cr;
      const zs = (nA, nB, nC) => { const a = []; for (let i = 0; i <= nA; i++) a.push(lerp(z0, rf, i / nA)); for (let i = 1; i <= nB; i++) a.push(lerp(rf, rb, i / nB)); for (let i = 1; i <= nC; i++) a.push(lerp(rb, z1, i / nC)); return a; };
      const gsec = (z) => { const b = sh(z) - 0.03, t = Math.max(b + 0.004, yR(z)), h = t - b, r = Math.min(rr, h * 0.42), x = (y) => wb(z) - tg * (y - b) - (g.bow || 0) * Math.pow((y - b) / 0.5, 2); const xr = x(t - r); return [[x(b), b], [x(b + h * 0.45), b + h * 0.45], [xr, t - r], [xr - r * 0.32, t - r * 0.3], [xr - r, t], [xr * 0.52, t + cr * 0.78], [0, t + cr]]; };
      const flush = (z, row) => { const y9 = (x) => { const B9 = section(gz(x, z), null, false); for (let k = 5; k < 8; k++) if (x <= B9[k][0] && x >= B9[k + 1][0]) return lerp(B9[k][1], B9[k + 1][1], (B9[k][0] - x) / Math.max(1e-5, B9[k][0] - B9[k + 1][0])); return B9[5][1]; }; return row.map(([x, y]) => [x, Math.min(y, y9(x) - 0.012)]); };
      function gz(x, z) { const q = 1 - Math.pow(Math.min(1, Math.abs(x) / wb(z)), 2); return z + sm(rf - 0.45, rf + 0.12, z) * pf * q - sm(rb + 0.45, rb - 0.12, z) * pr * q; }
      GS = { zs, gsec, gz, z0, z1, rf, rb, wb }; const Z = zs(4, 4, g.nc || 4), Q = Z.map(gsec); Q[0] = flush(Z[0], Q[0]); if (g.flush !== 0) Q[Q.length - 1] = flush(Z[Z.length - 1], Q[Q.length - 1]);
      for (const sx of [1, -1]) grid(B, Z.length, 7, (i, j) => [sx * Q[i][j][0], Q[i][j][1], gz(Q[i][j][0], Z[i])], [sx * 0.5, 1, 0], (i, j) => (g.col && j >= (g.cj || 3) && (i > 2 || S.pR === 0) ? g.col : WHITE), (i, j) => (g.col && j >= (g.cj || 3) && (i > 2 || S.pR === 0) ? g.mk || GLOSS : PAINT));
    }
    // ---- shell used as projection target (half: x ≥ 0)
    const shellOf = (Bk) => { const o = [], p = Bk.p, n = normals(Bk, 1.1).n; for (let i = 0; i < p.length; i += 9) if (p[i] + p[i + 3] + p[i + 6] > 1e-3) o.push(p.slice(i, i + 9).concat(Array.from(n.slice(i, i + 9)))); return o; };
    let shell = shellOf(B);
    const AX = { f: [0, 1, 2, 1], b: [0, 1, 2, -1], s: [2, 1, 0, 1], t: [0, 2, 1, 1] };
    function hit(dir, u, v) { // → [point, normal] on the shell
      const [a, b, c, s] = AX[dir]; let best = null, bd = -1e9; if (a === 0) u = Math.abs(u);
      for (const t of shell) {
        const x0 = t[a], y0 = t[b], x1 = t[3 + a], y1 = t[3 + b], x2 = t[6 + a], y2 = t[6 + b]; if ((u < x0 && u < x1 && u < x2) || (u > x0 && u > x1 && u > x2) || (v < y0 && v < y1 && v < y2) || (v > y0 && v > y1 && v > y2)) continue;
        const D = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(D) < 1e-9) continue; const l1 = ((u - x0) * (y2 - y0) - (x2 - x0) * (v - y0)) / D, l2 = ((x1 - x0) * (v - y0) - (u - x0) * (y1 - y0)) / D; if (l1 < -1e-5 || l2 < -1e-5 || l1 + l2 > 1.00001) continue;
        const w = t[c] + l1 * (t[3 + c] - t[c]) + l2 * (t[6 + c] - t[c]); if (w * s > bd) { bd = w * s; best = t; }
      }
      if (!best) return null; const t = best, ux = t[3] - t[0], uy = t[4] - t[1], uz = t[5] - t[2], vx = t[6] - t[0], vy = t[7] - t[1], vz = t[8] - t[2]; let n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; const l = Math.hypot(...n) || 1, k = Math.sign(n[c] * s) || 1; n = n.map((q) => q / l * k);
      const P = [0, 0, 0]; P[a] = u; P[b] = v; P[c] = bd * s; return [P, n];
    }
    const at = (L, t) => { const f = t * (L.length - 1), i = Math.min(L.length - 2, f | 0), k = f - i; return [lerp(L[i][0], L[i + 1][0], k), lerp(L[i][1], L[i + 1][1], k)]; };
    // ruled patch between two polylines: the shell triangles under it are clipped to its outline, so it hugs the panel exactly. o: {off, both}
    function patch(Bk, dir, lo, hi, nu, nv, col, mk, o = {}) {
      const off = o.off || 0.008, [a, b, c, s] = AX[dir], C = rgb(col), n = Math.max(lo.length, hi.length) - 1;
      for (let i = 0; i < n; i++) { const q0 = at(lo, i / n), q1 = at(lo, (i + 1) / n), q2 = at(hi, (i + 1) / n), q3 = at(hi, i / n); let Q = [q0, q1, q2, q3]; let ar2 = 0; for (let k = 0; k < 4; k++) { const u = Q[k], v = Q[(k + 1) % 4]; ar2 += u[0] * v[1] - v[0] * u[1]; } if (Math.abs(ar2) < 1e-7) continue; if (ar2 < 0) Q.reverse();
        const quads = a === 0 && Q.some((q) => q[0] < -1e-6) && o.both === false ? [Q, Q.map((q) => [-q[0], q[1]]).reverse()] : [Q];
        quads.forEach((R, side) => {
          const u0 = Math.min(...R.map((q) => q[0])), u1 = Math.max(...R.map((q) => q[0])), v0 = Math.min(...R.map((q) => q[1])), v1 = Math.max(...R.map((q) => q[1]));
          for (const t of shell) {
            if (Math.max(t[a], t[3 + a], t[6 + a]) < u0 || Math.min(t[a], t[3 + a], t[6 + a]) > u1 || Math.max(t[b], t[3 + b], t[6 + b]) < v0 || Math.min(t[b], t[3 + b], t[6 + b]) > v1) continue;
            const nx = (t[9 + c] + t[12 + c] + t[15 + c]) * s; if (nx < 0.12) continue;
            // polygon vertices: [x,y,z,nx,ny,nz]
            let P = [0, 1, 2].map((k) => [t[k * 3], t[k * 3 + 1], t[k * 3 + 2], t[9 + k * 3], t[10 + k * 3], t[11 + k * 3]]);
            const cut = (f) => { const N = []; for (let k = 0; k < P.length; k++) { const A = P[k], Bq = P[(k + 1) % P.length], fa = f(A), fb = f(Bq); if (fa >= 0) N.push(A); if ((fa > 0 && fb < 0) || (fa < 0 && fb > 0)) { const h = fa / (fa - fb); N.push(A.map((w, m) => w + (Bq[m] - w) * h)); } } P = N; };
            for (let k = 0; k < 4 && P.length > 2; k++) { const A = R[k], D = R[(k + 1) % 4], ex = D[0] - A[0], ey = D[1] - A[1]; if (Math.abs(ex) + Math.abs(ey) < 1e-7) continue; cut((q) => ex * (q[b] - A[1]) - ey * (q[a] - A[0])); }
            if (a === 0 && P.length > 2) cut((q) => q[0]); if (P.length < 3) continue;
            const m = P.reduce((r, q) => [r[0] + q[a] / P.length, r[1] + q[b] / P.length, r[2] + q[c] / P.length], [0, 0, 0]), h = hit(dir, m[0], m[1]); if (h && (h[0][c] - m[2]) * s > 0.02) continue; // hidden under another panel
            P = P.map((q) => { const l = Math.hypot(q[3], q[4], q[5]) || 1; return [q[0] + q[3] / l * off, q[1] + q[4] / l * off, q[2] + q[5] / l * off, q[3] / l, q[4] / l, q[5] / l]; });
            for (let k = 1; k < P.length - 1; k++) { const e = [P[0], P[k], P[k + 1]], ux = e[1][0] - e[0][0], uy = e[1][1] - e[0][1], uz = e[1][2] - e[0][2], vx = e[2][0] - e[0][0], vy = e[2][1] - e[0][1], vz = e[2][2] - e[0][2], ok = (uy * vz - uz * vy) * e[0][3] + (uz * vx - ux * vz) * e[0][4] + (ux * vy - uy * vx) * e[0][5]; if (Math.abs(ok) < 9e-6) continue;
              const T3 = ok > 0 ? e : [e[0], e[2], e[1]], put = (L, sg) => { for (const q of L) { Bk.p.push(q[0] * sg, q[1], q[2]); Bk.dn.push(q[3] * sg, q[4], q[5]); Bk.c.push(...C); Bk.m.push(mk); } }; const TM = [T3[0], T3[2], T3[1]];
              const start = Bk.p.length; void start; if (o.both === false) { if (side === 0 && quads.length === 1) put(T3, 1); else if (side === 0) put(T3, 1); else put(TM, -1); } else { put(T3, 1); put(TM, -1); } }
          }
        });
      }
    }
    const box = (w, h, d, x, y, z, col, mk = MATTE, o = {}) => { for (const s of o.both ? [1, -1] : [1]) { const q = new T.BoxGeometry(w, h, d); if (o.rx) q.rotateX(o.rx); if (o.ry) q.rotateY(o.ry * s); if (o.rz) q.rotateZ(o.rz * s); q.translate(x * s, y, z); geo(o.B || B, q, col, mk); } };
    const cyl = (r, len, x, y, z, col, mk = CHROME, o = {}) => { for (const s of o.both ? [1, -1] : [1]) { const q = new T.CylinderGeometry(r, o.r2 || r, len, o.n || 10, 1, !!o.open); if (o.ax !== 'y') o.ax === 'x' ? q.rotateZ(Math.PI / 2) : q.rotateX(Math.PI / 2); if (o.rx) q.rotateX(o.rx); if (o.rz) q.rotateZ(o.rz * s); q.translate(x * s, y, z); geo(o.B || B, q, col, mk); } };
    const seam = (z, y0, y1, w = 0.011, dz = 0) => patch(B, 's', [[z - w / 2, y0], [z - w / 2 + dz, y1]], [[z + w / 2, y0], [z + w / 2 + dz, y1]], 5, 1, BLK, MATTE, { off: 0.004 });
    const K = { S, B, GL, LI, LL, box, cyl, patch, seam, hit, top, sh, wid, bot, yR, GS, geo, zF, zR };
    // wheel wells + underbody
    for (const sx of [1, -1]) for (const zc of [af, ar]) { const w = wid(zc) + (S.fl || 0) - 0.012; grid(B, 8, 2, (i, j) => { const a = Math.PI * i / 7; return [sx * (j ? w - 0.32 : w), rw + ra * 0.995 * Math.sin(a) * (S.archTop || 1), zc + ra * 0.995 * Math.cos(a)]; }, [0, -1, 0], BLK, MATTE); const xi = sx * (w - 0.3); grid(B, 2, 2, (i, j) => [xi, i ? rw + ra : Math.max(0.2, bot(zc) + 0.03), zc + (j ? ra : -ra)], [sx, 0, 0], BLK, MATTE); }
    box(1.24, 0.1, zF - zR - 0.7, 0, Math.max(bot(0) + 0.06, 0.2), (zF + zR) / 2, BLK);
    // windows
    if (g) {
      const { gsec, wb, z0, z1, rf, rb } = GS, hw = (z) => gsec(z)[4][0], m = g.m || 0.035;
      if (g.fw !== 0) { const za = z0 - (g.fa || 0.035), zb = rf + (g.fb || 0.05); patch(GL, 't', [[-hw(za) * 0.99, za], [-hw(zb) * 0.97, zb]].map(([x, z]) => [x, z]), [[hw(za) * 0.99, za], [hw(zb) * 0.97, zb]], 5, 8, WHITE, 1, { both: false, off: 0.007 }); }
      if (g.rw !== 0) { const za = rb - (g.ra || 0.06), zb = z1 + (g.rbk || 0.1); patch(GL, 't', [[-hw(za) * 0.92, za], [-hw(zb) * 0.95, zb]], [[hw(za) * 0.92, za], [hw(zb) * 0.95, zb]], 5, 6, WHITE, 1, { both: false, off: 0.007 }); }
      for (const [za, zb, ta, tb] of S.win) { const n = Math.max(2, Math.round(Math.abs(za - zb) / 0.16)), lo = [], hi = []; for (let i = 0; i <= n; i++) { const zz = lerp(za, zb, i / n), zt = lerp(ta === undefined ? za : ta, tb === undefined ? zb : tb, i / n), y0 = sh(zz) + 0.022, y1 = Math.max(y0 + 0.004, yR(zt) - Math.min(rr0(g), (yR(zt) - sh(zt)) * 0.42) - m); lo.push([zz, y0]); hi.push([zt, y1]); } patch(GL, 's', lo, hi, n, 2, WHITE, 1, { off: 0.006 }); }
      if (S.wtrim) { const a = S.win[0][0], b = S.win[S.win.length - 1][1]; patch(B, 's', [[a, sh(a) + 0.002], [lerp(a, b, 0.5), sh(lerp(a, b, 0.5)) + 0.002], [b, sh(b) + 0.002]], [[a, sh(a) + 0.02], [lerp(a, b, 0.5), sh(lerp(a, b, 0.5)) + 0.02], [b, sh(b) + 0.02]], 6, 1, S.wtrim, S.wtrim === BLK ? MATTE : CHROME, { off: 0.008 }); }
    }
    // doors
    const D = S.door; if (D) { const y0 = Math.max(bot(D.z0), 0.2) + 0.09; for (const z of [D.z1, D.z0].concat(D.extra || [])) seam(z, y0, sh(z) - 0.012); patch(B, 's', [[D.z0, y0], [D.z1, y0]], [[D.z0, y0 + 0.011], [D.z1, y0 + 0.011]], 4, 1, BLK, MATTE, { off: 0.004 }); for (const z of [D.z0].concat(D.extra2 || [])) patch(B, 's', [[z + 0.06, sh(z) - (D.hy || 0.13)], [z + 0.21, sh(z) - (D.hy || 0.13)]], [[z + 0.06, sh(z) - (D.hy || 0.13) + 0.026], [z + 0.21, sh(z) - (D.hy || 0.13) + 0.026]], 1, 1, S.hcol || WHITE, S.hcol ? CHROME : PAINT, { off: 0.022 }); }
    // mirrors
    if (S.mir) { const [z, y, sx = 0.1, x = wid(z) + 0.055] = S.mir; for (const s of [1, -1]) { const m = new T.SphereGeometry(1, 6, 4); m.scale(sx, sx * 0.72, sx * 0.62); m.translate(s * x, y, z); geo(B, m, S.mirC || WHITE, S.mirC ? CHROME : PAINT); } box(0.16, 0.025, 0.05, x - 0.11, y - 0.045, z, BLK, MATTE, { both: true }); }
    // plates
    if (S.pF !== 0) patch(B, 'f', [[-0.2, S.pF], [0.2, S.pF]], [[-0.2, S.pF + 0.1], [0.2, S.pF + 0.1]], 2, 1, '#dcdedb', GLOSS, { both: false, off: 0.022 });
    if (S.pR) patch(B, 'b', [[-0.2, S.pR], [0.2, S.pR]], [[-0.2, S.pR + 0.1], [0.2, S.pR + 0.1]], 2, 1, '#dcdedb', GLOSS, { both: false, off: 0.022 });
    if (S.parts) S.parts(K);
    // ---- far model: same curves, few stations
    { const Z = [zF, zF - 0.3, S.gh ? GS.z0 : 0.9, ar, zR + 0.14, zR].sort((a, b) => b - a), J = [0, 3, 6, 8], Q = Z.map((z) => section(z, null, false)), ww = Z.map(wid), P = (i, j, sx) => { const [x, y] = Q[i][J[j]]; return [sx * x, y, place(x, y, Z[i], ww[i])]; };
      for (const sx of [1, -1]) { grid(LO, Z.length, 3, (i, j) => P(i, j, sx), [sx, 0.1, 0], WHITE, PAINT); grid(LO, Z.length, 2, (i, j) => P(i, j + 2, sx), [0, 1, 0], WHITE, PAINT); }
      for (const [i, s] of [[0, 1], [Z.length - 1, -1]]) grid(LO, 4, 3, (j, m) => { const [x, y] = Q[i][J[j]], u = m - 1; return [x * u, y, place(x * u, y, Z[i], ww[i])]; }, [0, 0, s], WHITE, PAINT);
      if (S.bed) grid(LO, 2, 2, (i, j) => [(j ? 1 : -1) * (wid(-1) - 0.1), S.sh.length ? sh(-1.4) + 0.012 : 1, i ? S.bed[0] - 0.02 : S.bed[1] + 0.02], [0, 1, 0], '#17181a', MATTE);
      if (g) { const zz = [GS.z0, GS.rf, GS.rb, GS.z1], q = zz.map(GS.gsec), J2 = [0, 2, 4, 6]; for (const sx of [1, -1]) grid(LO, 4, 4, (i, j) => { const [x, y] = q[i][J2[j]]; return [sx * x, y, GS.gz(x, zz[i])]; }, [sx * 0.5, 1, 0], (i, j) => (g.col && j >= 1 ? g.col : WHITE), (i, j) => (g.col && j >= 1 ? g.mk || GLOSS : PAINT)); }
      const full = shell; shell = shellOf(LO); const DK = '#0a0f13';
      if (g) { const hw = (z) => GS.gsec(z)[4][0], za = GS.z0 - 0.12, zb = GS.rf + 0.05, zc = GS.rb - 0.06, zd = GS.z1 + 0.12, a = S.win[0][0], b = S.win[S.win.length - 1][1], yy = (z) => Math.max(sh(z) + 0.03, yR(z) - 0.12);
        if (g.fw !== 0) patch(LO, 't', [[-hw(za) * 0.9, za], [-hw(zb) * 0.9, zb]], [[hw(za) * 0.9, za], [hw(zb) * 0.9, zb]], 1, 2, DK, GLOSS, { both: false, off: 0.03 }); if (g.rw !== 0) patch(LO, 't', [[-hw(zc) * 0.85, zc], [-hw(zd) * 0.85, zd]], [[hw(zc) * 0.85, zc], [hw(zd) * 0.85, zd]], 1, 2, DK, GLOSS, { both: false, off: 0.03 });
        patch(LO, 's', [[a, sh(a) + 0.02], [lerp(a, b, 0.4), sh(lerp(a, b, 0.4)) + 0.02], [b, sh(b) + 0.02]], [[a, yy(a)], [lerp(a, b, 0.4), yy(lerp(a, b, 0.4))], [b, yy(b)]], 3, 1, DK, GLOSS, { off: 0.03 }); }
      for (const sx of [1, -1]) for (const zc of [af, ar]) { const x = sx * (wid(zc) + (S.fl || 0) + 0.012), a = new T.CircleGeometry(rw + 0.03, 7).rotateY(sx * Math.PI / 2).translate(x, rw + 0.01, zc), b = new T.CircleGeometry(rw * 0.62, 5).rotateY(sx * Math.PI / 2).translate(x + sx * 0.012, rw, zc); geo(LO, a, BLK, MATTE); geo(LO, b, S.wh.far || '#8d9094', SATIN); grid(LO, 2, 2, (i, j) => [sx * (wid(zc) - (j ? 0.02 : 0.25)), i ? 0.02 : 0.34, zc > 0 ? zc + rw * 0.8 : zc - rw * 0.8], [0, 0, zc > 0 ? 1 : -1], BLK, MATTE); }
      if (S.far) S.far({ ...K, patch, LO, box: (w, h, d, x, y, z, c, mk, o = {}) => box(w, h, d, x, y, z, c, mk, { ...o, B: LO }) });
      const [fx, fy, fw, fh] = S.lf, [rx, ry, rW, rh] = S.lr; patch(LL, 'f', [[fx - fw / 2, fy - fh / 2], [fx + fw / 2, fy - fh / 2]], [[fx - fw / 2, fy + fh / 2], [fx + fw / 2, fy + fh / 2]], 1, 1, '#fffbe8', 1, { off: 0.03 }); patch(LL, 'b', [[rx - rW / 2, ry - rh / 2], [rx + rW / 2, ry - rh / 2]], [[rx - rW / 2, ry + rh / 2], [rx + rW / 2, ry + rh / 2]], 1, 1, '#ff1a10', 1, { off: 0.03 });
      shell = full; }
    const cr = (S.crease || 34) * Math.PI / 180, wh = wheel(S);
    const lampAt = (dir, l) => { const h = hit(dir, l[0], l[1]); return h ? h[0] : [l[0], l[1], dir === 'f' ? zF : zR]; };
    const H = g ? Math.max(...g.r.map((q) => q[1])) : 1.4, hw = Math.max(...S.wid.map((q) => q[1])) + (S.fl || 0) * 0.6;
    const info = { name: S.name, hl: (zF - zR) / 2, zc: (zF + zR) / 2, hw, H, belt: sh(0), rw, ax: [af, ar], wx: wid(af) + (S.fl || 0) - S.ww / 2 - 0.035, wxr: wid(ar) + (S.fl || 0) - S.ww / 2 - 0.035, door: S.door, seat: S.seat, lampF: lampAt('f', S.lf), lampR: lampAt('b', S.lr), colors: S.colors, hood: S.name[0] === 'V' && S.name[1] === 'Ó' ? [0, 0.95, -1.2] : [0, top(af + 0.1) + 0.03, af + 0.1], cam: [0, Math.max(top(GS ? GS.z0 : 1), sh(0.9)) + (g ? 0.32 * (H0(g) - sh(0.9)) : 0.4) + 0.06, (GS ? GS.z0 : 1) + 0.3], roofX: g ? GS.gsec((GS.rf + GS.rb) / 2)[4][0] : 0.6, cowl: g ? [GS.z0, yR(GS.z0), GS.rf, yR(GS.rf)] : null };
    return { body: normals(B, cr), glass: normals(GL, 0.7), lights: normals(LI, 0.5), wheel: normals(wh, 0.6), low: normals(LO, 0.75), lowL: normals(LL, 0.5), info };
  }
  const H0 = (g) => Math.max(...g.r.map((q) => q[1]));
  const rr0 = (g) => g.rr || 0.09;

  // ---------------------------------------------------------------- wheels (axis x, outer face +x), one design per class
  function wheel(S) {
    const B = bucket(), { rw: R, ww: Wd, wh: w } = S, h = Wd / 2, rr = w.rr || R * 0.72, N = 14, lip = w.lip || 0.0;
    const lathe = (P, n, col, mk) => { grid(B, P.length, n + 1, (i, j) => { const a = (j / n) * Math.PI * 2; return [P[i][1], P[i][0] * Math.cos(a), P[i][0] * Math.sin(a)]; }, [0, 0, 0], col, mk); };
    // lathe winding: outward normal is known per ring, so build it by hand
    const ring = (r0, x0, r1, x1, n, col, mk) => { const C = rgb(col); for (let j = 0; j < n; j++) { const a = (j / n) * Math.PI * 2, b = ((j + 1) / n) * Math.PI * 2, P = (r, x, t) => [x, r * Math.cos(t), r * Math.sin(t)], p = P(r0, x0, a), q = P(r0, x0, b), u = P(r1, x1, a), v = P(r1, x1, b); tri(B, p, q, u, C, mk); tri(B, q, v, u, C, mk); } }; void lathe;
    const sw = w.tyre || 0.02; // ring() faces +x when going outward→inward in r (r0>r1)
    ring(R, -h + 0.03, R, h - 0.035, N, '#0d0d0e', MATTE); ring(R, h - 0.035, R - 0.03, h - 0.005, N, '#111112', MATTE); ring(R - 0.03, h - 0.005, rr + 0.012, h - sw, N, w.white || '#141415', MATTE);
    ring(rr + 0.012, h - sw, rr - 0.012, h - sw + 0.004 - lip * 0.1, N, w.lipC || w.c, w.lipM === undefined ? w.m : w.lipM); const dp = w.deep || 0.07; ring(rr - 0.012, h - sw + 0.004, rr - 0.03, h - sw - dp, N, w.lipC || '#1a1b1d', w.lipC ? CHROME : SATIN);
    const xb = h - sw - dp; ring(rr - 0.03, xb, 0, xb, N / 2, w.back || '#0b0b0c', w.backM || MATTE);
    if (w.disc || w.k === 'y') ring(rr * 0.74, xb + 0.006, rr * 0.3, xb + 0.006, 10, '#6c6f73', SATIN);
    const n = w.n || 5, face = h - sw - (w.sink || 0.012); // spokes: tapered blades with visible sides
    const spoke = (a, w0, w1, r0, r1, x0, x1, th = 0.035) => { const c = Math.cos(a), s = Math.sin(a), P = (r, t, x) => [x, r * c - t * s, r * s + t * c], A = [P(r0, -w0, x0), P(r0, w0, x0), P(r1, w1, x1), P(r1, -w1, x1)], Bt = [P(r0, -w0 * 1.15, x0 - th), P(r0, w0 * 1.15, x0 - th), P(r1, w1 * 1.15, x1 - th), P(r1, -w1 * 1.15, x1 - th)], C = rgb(w.c); tri(B, A[0], A[1], A[2], C, w.m); tri(B, A[0], A[2], A[3], C, w.m); if (n > 9) return; const D = rgb(w.side || w.c); tri(B, A[1], Bt[1], Bt[2], D, w.m); tri(B, A[1], Bt[2], A[2], D, w.m); tri(B, A[0], Bt[3], Bt[0], D, w.m); tri(B, A[0], A[3], Bt[3], D, w.m); };
    const r1 = rr - 0.014;
    if (w.k === 'dbl') for (let i = 0; i < n; i++) for (const o of [-1, 1]) spoke((i / n) * Math.PI * 2 + o * (w.sp || 0.16), 0.014, w.w || 0.02, 0.05, r1, face - (w.cone || 0.02), face);
    else if (w.k === 'y') for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; spoke(a, 0.02, 0.016, 0.045, r1 * 0.55, face - 0.03, face - 0.012); for (const o of [-1, 1]) { const c = a + o * 0.17; spoke(c, 0.012, 0.013, r1 * 0.5, r1, face - 0.014, face); } }
    else if (w.k === 'fat') for (let i = 0; i < n; i++) spoke((i / n) * Math.PI * 2, w.w0 || 0.05, w.w || 0.035, 0.04, r1, face - (w.cone || 0.02), face, 0.05);
    else if (w.k === 'steel') { ring(r1, face - 0.03, r1 * 0.62, face - 0.005, 12, w.c, w.m); ring(r1 * 0.62, face - 0.005, r1 * 0.36, face - 0.03, 12, w.side || w.c, w.m); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), P = (r, t) => [face - 0.005 + 0.002, r * c - t * s, r * s + t * c]; const C = rgb(BLK); tri(B, P(r1 * 0.7, -0.028), P(r1 * 0.7, 0.028), P(r1 * 0.86, 0.022), C, MATTE); tri(B, P(r1 * 0.7, -0.028), P(r1 * 0.86, 0.022), P(r1 * 0.86, -0.022), C, MATTE); } }
    const hr = w.hub || 0.055, hx = face - (w.cone || 0.02) + 0.012; ring(hr, hx - 0.03, hr * 0.92, hx, 7, w.hc || w.c, w.hm === undefined ? w.m : w.hm); ring(hr * 0.92, hx, 0, hx + 0.006, 7, w.hc || w.c, w.hm === undefined ? w.m : w.hm);
    // ring() tyre tread faces outward by construction
    return B;
  }

  // ---------------------------------------------------------------- shared face details
  const LW = '#fffbe8', LR = '#ff1a10', LR2 = '#7a0a06', LA = '#ff9a1e';
  const quad = (K, B, dir, x0, x1, y0, y1, col, mk, o = {}) => K.patch(B, dir, [[x0, y0], [x1, y0 + (o.s || 0)]], [[x0, y1], [x1, y1 + (o.s || 0)]], o.nu || 3, o.nv || 1, col, mk, o);
  const pipes = (K, x, y, z, r = 0.042, both = true) => { K.cyl(r, 0.12, x, y, z, '#c9cdd2', CHROME, { both, open: true }); K.cyl(r * 0.86, 0.1, x, y, z + 0.004, BLK, MATTE, { both }); };
  const wipers = (K) => { for (const x of [0.28, -0.34]) { const z = K.GS.gz(x, K.GS.z0) - 0.05, h = K.hit('t', x, z); K.box(0.5, 0.014, 0.02, x, (h ? h[0][1] : 1) + 0.022, z, BLK, MATTE, { ry: 0.12 }); } };
  const stripes = (K, x0, x1, col, ranges) => { for (const [za, zb, n] of ranges) K.patch(K.B, 't', [[x0, za], [x0, zb]], [[x1, za], [x1, zb]], n, 1, col, GLOSS, { off: 0.006 }); };

  // ---------------------------------------------------------------- the classes
  const EURO = ['#c9cdd2', '#c9cdd2', '#f2f2f2', '#f2f2f2', '#111317', '#1f2a3a', '#7d848c', '#7a1f2d', '#2f4f78', '#3a3d42'];
  const sedan = () => ({
    name: 'AURORA SEDÃ', colors: EURO, z: [2.36, -2.36], ax: [1.41, -1.38], rw: 0.335, ww: 0.225, fl: 0.012, tuck: 0.055, tum: 0.035, scal: 0.014, pn: 0.22, pt: 0.16, pp: 2.4,
    wh: { k: 'dbl', n: 5, c: '#c6cace', m: SATIN, rr: 0.245 },
    top: [[2.36, 0.72], [2.2, 0.79], [1.7, 0.895], [0.98, 0.965], [0, 0.97], [-1.7, 1.02], [-2.1, 1.05], [-2.36, 1.03]], sh: [[2.36, 0.66], [2.1, 0.735], [1.4, 0.825], [0.9, 0.88], [0, 0.915], [-1.4, 0.955], [-2.36, 0.94]],
    wid: [[2.36, 0.76], [2.2, 0.83], [1.9, 0.88], [1.4, 0.902], [0, 0.9], [-1.4, 0.905], [-2, 0.885], [-2.36, 0.83]], bot: [[2.36, 0.24], [2, 0.19], [-1.9, 0.2], [-2.36, 0.3]], nose: [[0.24, -0.06], [0.4, 0], [0.6, -0.02], [0.72, -0.1]], tail: [[0.3, -0.05], [0.5, 0], [0.8, -0.02], [1.03, -0.09]],
    gh: { r: [[1.02, 0.94], [0.55, 1.215], [0.12, 1.41], [-0.32, 1.455], [-0.9, 1.415], [-1.35, 1.27], [-1.9, 1.02]], rf: [0.16, -0.86], wb: [[1.02, 0.83], [0, 0.835], [-1.9, 0.78]], tum: 0.4 }, win: [[0.78, -0.27], [-0.34, -1.2, -0.34, -1.2]], wtrim: '#c9cdd2',
    door: { z0: -0.3, z1: 0.86, extra: [-1.12], extra2: [-1.14] }, seat: { x: 0.4, y: 0.52, z: -0.28 }, mir: [0.74, 1.0], pF: 0.4, pR: 0.62, lf: [0.62, 0.66, 0.3, 0.1], lr: [0.62, 0.83, 0.34, 0.12],
    parts(K) {
      const { patch, B, LI } = K; quad(K, B, 'f', -0.4, 0.4, 0.56, 0.7, '#0a0b0c', MATTE, { both: false, nu: 6 }); for (const y of [0.585, 0.62, 0.655]) quad(K, B, 'f', -0.38, 0.38, y, y + 0.01, SIL, CHROME, { both: false, nu: 6, off: 0.014 }); quad(K, B, 'f', -0.41, 0.41, 0.7, 0.712, SIL, CHROME, { both: false, nu: 6, off: 0.014 });
      quad(K, B, 'f', -0.55, 0.55, 0.27, 0.38, '#0a0b0c', MATTE, { both: false, nu: 6 }); quad(K, B, 'f', 0.6, 0.76, 0.3, 0.4, '#0a0b0c', MATTE);
      patch(B, 'f', [[0.43, 0.59], [0.6, 0.6], [0.785, 0.64]], [[0.43, 0.7], [0.6, 0.715], [0.785, 0.735]], 5, 1, '#0b0d10', GLOSS); patch(LI, 'f', [[0.46, 0.63], [0.62, 0.64]], [[0.46, 0.68], [0.62, 0.69]], 3, 1, LW, 1, { off: 0.015 }); patch(LI, 'f', [[0.44, 0.6], [0.6, 0.61], [0.77, 0.65]], [[0.44, 0.612], [0.6, 0.622], [0.77, 0.665]], 5, 1, '#e8f0ff', 1, { off: 0.016 });
      patch(B, 'b', [[0.4, 0.78], [0.8, 0.77]], [[0.4, 0.9], [0.8, 0.89]], 5, 1, '#3a0503', GLOSS); patch(LI, 'b', [[0.42, 0.795], [0.78, 0.785]], [[0.42, 0.84], [0.78, 0.835]], 5, 1, LR, 1, { off: 0.015 }); patch(LI, 'b', [[0.42, 0.86], [0.78, 0.855]], [[0.42, 0.875], [0.78, 0.87]], 5, 1, '#c01208', 1, { off: 0.015 });
      quad(K, B, 'b', -0.66, 0.66, 0.31, 0.44, PLAS, MATTE, { both: false, nu: 6 }); quad(K, B, 'b', -0.36, 0.36, 0.76, 0.775, SIL, CHROME, { both: false, nu: 4, off: 0.012 }); pipes(K, 0.5, 0.35, -2.25, 0.036); wipers(K); K.seam(1.02, 0.42, 0.7, 0.008);
      K.box(0.03, 0.05, 0.16, 0, 1.485, -0.85, WHITE, PAINT);
    },
  });
  const CLASSES = [
    sedan(),
    { // 1 SUV
      name: 'MONTÊS SUV', colors: ['#f2f2f2', '#c9cdd2', '#111317', '#4a5058', '#2d4a3a', '#5a3825', '#1f2f4a', '#8b1c24'], z: [2.3, -2.3], ax: [1.4, -1.36], rw: 0.385, ww: 0.25, ra: 0.455, fl: 0.03, tuck: 0.03, tum: 0.03, scal: 0.012, clad: 1, pn: 0.22, pt: 0.12, rd: 0.07,
      wh: { k: 'dbl', n: 5, sp: 0.2, w: 0.026, c: '#b9bdc2', m: SATIN, rr: 0.275 },
      top: [[2.3, 0.94], [2.2, 1.0], [1.7, 1.07], [1.0, 1.1], [0, 1.08], [-2.3, 1.1]], sh: [[2.3, 0.88], [2.1, 0.95], [1.4, 1.01], [0.9, 1.02], [-1.4, 1.04], [-2.3, 1.02]], wid: [[2.3, 0.84], [1.9, 0.91], [1.4, 0.925], [0, 0.92], [-1.5, 0.925], [-2.3, 0.87]], bot: [[2.3, 0.38], [1.9, 0.3], [-1.9, 0.3], [-2.3, 0.4]], nose: [[0.38, -0.08], [0.55, 0], [0.85, -0.01], [0.95, -0.07]], tail: [[0.4, -0.04], [0.55, 0], [1.1, -0.03]],
      gh: { r: [[1.08, 1.06], [0.72, 1.33], [0.42, 1.585], [0.1, 1.68], [-0.7, 1.72], [-1.75, 1.665], [-1.95, 1.56], [-2.24, 1.08]], rf: [0.42, -1.82], wb: [[1.08, 0.85], [-1.5, 0.85], [-2.24, 0.77]], tum: 0.27, rr: 0.1, nc: 3, pr: 0.05, ra: 0.02, rbk: 0.03 }, win: [[0.88, -0.2], [-0.28, -1.08], [-1.17, -1.92, -1.17, -1.78]],
      door: { z0: -0.24, z1: 0.92, extra: [-1.1], extra2: [-1.12] }, seat: { x: 0.42, y: 0.74, z: -0.2 }, mir: [0.84, 1.19, 0.115], pF: 0.52, pR: 0.74, lf: [0.64, 0.86, 0.28, 0.1], lr: [0.72, 1.0, 0.16, 0.22],
      parts(K) {
        const { patch, B, LI, box } = K; quad(K, B, 'f', -0.42, 0.42, 0.7, 0.9, '#0a0b0c', MATTE, { both: false, nu: 6 }); for (const y of [0.735, 0.785, 0.835]) quad(K, B, 'f', -0.4, 0.4, y, y + 0.022, SIL, CHROME, { both: false, nu: 6, off: 0.016 });
        patch(B, 'f', [[0.46, 0.78], [0.8, 0.82]], [[0.46, 0.91], [0.8, 0.92]], 4, 1, '#0b0d10', GLOSS); patch(LI, 'f', [[0.49, 0.82], [0.66, 0.835]], [[0.49, 0.88], [0.66, 0.89]], 3, 1, LW, 1, { off: 0.016 }); patch(LI, 'f', [[0.47, 0.79], [0.79, 0.828]], [[0.47, 0.803], [0.79, 0.842]], 4, 1, '#e8f0ff', 1, { off: 0.016 });
        quad(K, B, 'f', -0.6, 0.6, 0.4, 0.5, '#0a0b0c', MATTE, { both: false, nu: 6 }); quad(K, B, 'f', -0.45, 0.45, 0.385, 0.42, SIL, SATIN, { both: false, nu: 6, off: 0.02 }); quad(K, LI, 'f', 0.62, 0.72, 0.52, 0.57, '#d8d6c8', 1, { off: 0.014 });
        patch(B, 'b', [[0.62, 0.86], [0.82, 0.86]], [[0.62, 1.03], [0.82, 1.03]], 3, 1, '#3a0503', GLOSS); patch(LI, 'b', [[0.64, 0.88], [0.8, 0.88]], [[0.64, 0.95], [0.8, 0.95]], 3, 1, LR, 1, { off: 0.016 }); patch(LI, 'b', [[0.2, 0.985], [0.8, 0.985]], [[0.2, 1.005], [0.8, 1.005]], 5, 1, '#d8160c', 1, { off: 0.017 });
        quad(K, B, 'b', -0.62, 0.62, 0.42, 0.56, PLAS, MATTE, { both: false, nu: 6 }); quad(K, B, 'b', -0.4, 0.4, 0.42, 0.455, SIL, SATIN, { both: false, nu: 4, off: 0.02 }); pipes(K, 0.52, 0.47, -2.2, 0.04);
        box(0.035, 0.035, 1.9, 0.62, 1.745, -0.75, SIL, SATIN, { both: true }); for (const z of [0.12, -0.75, -1.6]) box(0.04, 0.05, 0.07, 0.62, 1.715, z, BLK, MATTE, { both: true }); box(1.16, 0.03, 0.2, 0, 1.69, -1.93, WHITE, PAINT, { rx: 0.12 }); wipers(K);
      },
    },
    { // 2 sport hatch
      name: 'FAÍSCA TURBO', colors: ['#c8102e', '#f2f2f2', '#1d5bb8', '#f2c230', '#111317', '#7d848c', '#ff6a1a', '#1c8a5a'], z: [2.04, -2.04], ax: [1.27, -1.27], rw: 0.325, ww: 0.235, fl: 0.028, tuck: 0.05, tum: 0.04, scal: 0.016, pn: 0.22, pt: 0.16, pp: 2.4,
      wh: { k: 'y', n: 5, c: '#3a3d42', side: '#17181a', m: SATIN, rr: 0.25, lipC: '#c9cdd2', deep: 0.05 },
      top: [[2.04, 0.72], [1.9, 0.79], [1.5, 0.89], [1.05, 0.955], [0, 0.98], [-2.04, 1.02]], sh: [[2.04, 0.655], [1.8, 0.745], [1.27, 0.845], [0.9, 0.88], [0, 0.92], [-1.27, 0.985], [-2.04, 0.96]], wid: [[2.04, 0.7], [1.9, 0.785], [1.6, 0.865], [1.27, 0.885], [0.2, 0.872], [-1.27, 0.895], [-1.7, 0.87], [-2.04, 0.8]], bot: [[2.04, 0.2], [1.7, 0.17], [-1.7, 0.18], [-2.04, 0.3]], nose: [[0.2, -0.02], [0.35, 0], [0.6, -0.03], [0.72, -0.07]], tail: [[0.3, -0.06], [0.5, 0], [0.8, -0.02], [1.02, -0.09]],
      gh: { r: [[1.14, 0.93], [0.7, 1.2], [0.28, 1.405], [-0.2, 1.46], [-0.9, 1.43], [-1.42, 1.34], [-1.66, 1.2], [-1.94, 0.98]], rf: [0.3, -1.4], wb: [[1.14, 0.81], [0, 0.815], [-1.94, 0.74]], tum: 0.38, rr: 0.1, nc: 3, pr: 0.08, ra: 0.03 }, win: [[0.88, -0.36], [-0.44, -1.22, -0.44, -1.06]],
      door: { z0: -0.38, z1: 0.84 }, seat: { x: 0.38, y: 0.52, z: -0.3 }, mir: [0.76, 1.01], pF: 0.4, pR: 0.6, lf: [0.56, 0.66, 0.28, 0.1], lr: [0.62, 0.87, 0.24, 0.14],
      parts(K) {
        const { patch, B, LI, box } = K; quad(K, B, 'f', -0.38, 0.38, 0.565, 0.66, '#08090a', MATTE, { both: false, nu: 6 }); quad(K, B, 'f', -0.38, 0.38, 0.556, 0.57, '#d01020', GLOSS, { both: false, nu: 6, off: 0.014 }); patch(B, 'f', [[-0.5, 0.24], [0.5, 0.24]], [[-0.42, 0.42], [0.42, 0.42]], 6, 1, '#08090a', MATTE, { both: false }); patch(B, 'f', [[0.52, 0.25], [0.7, 0.28]], [[0.56, 0.42], [0.72, 0.44]], 3, 1, '#08090a', MATTE); quad(K, B, 'f', -0.7, 0.7, 0.205, 0.235, BLK, GLOSS, { both: false, nu: 8, off: 0.035 });
        patch(B, 'f', [[0.4, 0.575], [0.55, 0.6], [0.725, 0.66]], [[0.4, 0.68], [0.55, 0.71], [0.725, 0.745]], 5, 1, '#0b0d10', GLOSS); patch(LI, 'f', [[0.43, 0.62], [0.55, 0.64]], [[0.43, 0.665], [0.55, 0.685]], 3, 1, LW, 1, { off: 0.016 }); patch(LI, 'f', [[0.41, 0.585], [0.55, 0.61], [0.715, 0.668]], [[0.41, 0.598], [0.55, 0.623], [0.715, 0.682]], 5, 1, '#e8f0ff', 1, { off: 0.016 });
        patch(B, 'b', [[0.46, 0.79], [0.76, 0.8]], [[0.5, 0.94], [0.76, 0.95]], 4, 1, '#3a0503', GLOSS); patch(LI, 'b', [[0.5, 0.815], [0.74, 0.825]], [[0.52, 0.87], [0.74, 0.88]], 4, 1, LR, 1, { off: 0.016 });
        quad(K, B, 'b', -0.62, 0.62, 0.31, 0.47, BLK, MATTE, { both: false, nu: 6 }); for (const x of [-0.24, 0, 0.24]) box(0.02, 0.12, 0.14, x, 0.34, -2.0, BLK, GLOSS); pipes(K, 0.42, 0.37, -1.99, 0.05);
        box(1.12, 0.03, 0.3, 0, 1.4, -1.56, WHITE, PAINT, { rx: 0.1 }); box(0.03, 0.09, 0.26, 0.555, 1.365, -1.55, BLK, GLOSS, { both: true }); K.box(0.05, 0.05, 1.5, 0.895, 0.215, 0, BLK, GLOSS, { both: true }); wipers(K); patch(B, 't', [[0.1, 1.42], [0.12, 1.2]], [[0.34, 1.42], [0.32, 1.2]], 2, 1, BLK, MATTE);
      },
    },
    { // 3 mid-engine supercar: low wedge, cab forward, engine cover, side intakes, big wing + diffuser
      name: 'VÓRTICE R', colors: ['#f2b800', '#d10f1f', '#ff5a00', '#58b51e', '#f4f4f4', '#0f58c8', '#15171a', '#6a1fa8'], z: [2.24, -2.2], ax: [1.36, -1.26], rw: 0.345, ww: 0.29, fl: 0.02, ra: 0.392, tuck: 0.09, tum: 0.1, pn: 0.26, pt: 0.1, pp: 2.2, rd: 0.05, crease: 24, nf: 3, archTop: 0.96, sill: BLK,
      wh: { k: 'y', n: 5, c: '#26282b', side: '#0d0e0f', m: SATIN, rr: 0.272, lipC: '#5a5d61', deep: 0.05, sink: 0.004, far: '#3a3d42' },
      top: [[2.24, 0.42], [2.0, 0.5], [1.5, 0.62], [1.1, 0.7], [0, 0.76], [-1.2, 0.84], [-2.0, 0.86], [-2.2, 0.83]], sh: [[2.24, 0.4], [2.0, 0.5], [1.7, 0.65], [1.36, 0.755], [0.95, 0.72], [0.3, 0.7], [-0.5, 0.76], [-1.26, 0.86], [-1.8, 0.86], [-2.2, 0.81]], wid: [[2.24, 0.72], [2.1, 0.83], [1.85, 0.93], [1.36, 0.975], [0.6, 0.93], [0, 0.93], [-0.7, 0.975], [-1.26, 1.0], [-1.8, 0.98], [-2.2, 0.9]], bot: [[2.24, 0.14], [1.8, 0.11], [-1.5, 0.12], [-2.2, 0.3]], nose: [[0.12, 0.04], [0.2, 0.03], [0.3, 0], [0.42, -0.07]], tail: [[0.3, -0.16], [0.5, -0.02], [0.7, 0], [0.84, 0.03]],
      gh: { r: [[1.22, 0.7], [0.75, 0.9], [0.22, 1.08], [-0.12, 1.135], [-0.5, 1.115], [-1.2, 0.99], [-1.95, 0.865]], rf: [0.12, -0.62], wb: [[1.22, 0.76], [0.2, 0.775], [-0.6, 0.72], [-1.95, 0.52]], tum: 0.62, rr: 0.08, pf: 0.26, pr: 0, cr: 0.012, m: 0.02, rw: 0, fb: 0.06 }, win: [[0.86, -0.28], [-0.34, -0.72, -0.34, -0.62]],
      door: { z0: -0.42, z1: 0.82, hy: 0.1 }, seat: { x: 0.36, y: 0.3, z: -0.1 }, mir: [0.62, 0.9, 0.085, 0.99], pF: 0, pR: 0.42, lf: [0.62, 0.53, 0.26, 0.07], lr: [0.6, 0.72, 0.44, 0.06],
      parts(K) {
        const { patch, B, LI, box, cyl } = K;
        // face: three black intakes, splitter, slim Y daytime lights on the wings
        patch(B, 'f', [[-0.3, 0.17], [0.3, 0.17]], [[-0.22, 0.29], [0.22, 0.29]], 4, 1, BLK, MATTE, { both: false }); patch(B, 'f', [[0.34, 0.16], [0.74, 0.18]], [[0.3, 0.32], [0.7, 0.4]], 5, 2, BLK, MATTE); patch(B, 'f', [[0.52, 0.17], [0.56, 0.17]], [[0.46, 0.36], [0.5, 0.36]], 1, 3, WHITE, PAINT, { off: 0.03 }); box(1.0, 0.022, 0.2, 0, 0.125, 2.13, BLK, GLOSS);
        patch(B, 't', [[0.5, 1.98], [0.78, 1.6]], [[0.62, 2.0], [0.84, 1.68]], 4, 2, '#0a0c0e', GLOSS); patch(LI, 't', [[0.52, 1.97], [0.79, 1.61]], [[0.545, 1.972], [0.8, 1.63]], 4, 1, '#eef4ff', 1, { off: 0.016 }); patch(LI, 't', [[0.6, 1.94], [0.72, 1.78]], [[0.66, 1.95], [0.77, 1.8]], 2, 1, LW, 1, { off: 0.016 });
        patch(B, 't', [[0.14, 1.62], [0.2, 1.3]], [[0.44, 1.56], [0.4, 1.3]], 3, 1, BLK, MATTE); // bonnet vents
        // side: deep intake behind the door + skirt
        patch(B, 's', [[-0.2, 0.32], [-0.5, 0.42], [-0.8, 0.5]], [[-0.5, 0.62], [-0.66, 0.72], [-0.84, 0.76]], 5, 2, BLK, MATTE, { off: 0.006 }); patch(B, 's', [[0.8, 0.27], [-0.1, 0.3]], [[0.8, 0.285], [-0.24, 0.36]], 5, 1, BLK, GLOSS, { off: 0.008 }); box(0.05, 0.05, 1.7, 0.93, 0.14, 0.04, BLK, GLOSS, { both: true });
        // engine cover: louvres over dark glass
        patch(B, 't', [[-0.42, -0.78], [-0.3, -1.72]], [[0.42, -0.78], [0.3, -1.72]], 6, 4, BLK, GLOSS, { both: false, off: 0.004 }); for (let i = 0; i < 5; i++) { const z = -0.86 - i * 0.18, w = 0.41 - i * 0.025; box(w * 2, 0.014, 0.12, 0, K.hit('t', 0, z)[0][1] + 0.022, z, WHITE, PAINT, { rx: 0.02 }); }
        // tail: full-width light blade, mesh, diffuser, four pipes, wing
        quad(K, B, 'b', -0.8, 0.8, 0.5, 0.775, BLK, MATTE, { both: false, nu: 8, nv: 2 }); quad(K, LI, 'b', 0.36, 0.84, 0.705, 0.735, LR, 1, { nu: 5, off: 0.016 }); quad(K, LI, 'b', -0.36, 0.36, 0.714, 0.726, '#c01208', 1, { nu: 4, off: 0.016, both: false });
        quad(K, B, 'b', -0.7, 0.7, 0.3, 0.4, BLK, GLOSS, { both: false, nu: 6 }); for (const x of [-0.45, -0.22, 0, 0.22, 0.45]) box(0.018, 0.13, 0.3, x, 0.27, -1.94, BLK, GLOSS, { rx: 0.35 }); for (const x of [0.12, -0.12]) { cyl(0.055, 0.12, x, 0.62, -2.19, '#9da1a6', CHROME, { open: true, n: 12 }); cyl(0.046, 0.1, x, 0.62, -2.18, BLK, MATTE, { n: 12 }); }
        box(1.62, 0.025, 0.3, 0, 1.06, -2.02, BLK, GLOSS, { rx: 0.14 }); box(0.025, 0.12, 0.34, 0.81, 1.05, -2.02, WHITE, PAINT, { both: true }); box(0.03, 0.22, 0.1, 0.45, 0.94, -1.98, BLK, GLOSS, { both: true, rx: -0.3 });
      }, far(K) { K.box(1.62, 0.03, 0.3, 0, 1.06, -2.02, BLK, GLOSS); K.patch(K.LO, 't', [[-0.36, -0.8], [-0.3, -1.7]], [[0.36, -0.8], [0.3, -1.7]], 1, 1, BLK, GLOSS, { both: false, off: 0.03 }); },
    },
    { // 4 long-bonnet GT coupé
      name: 'IMPERADOR GT', colors: ['#8d0f1c', '#c9cdd2', '#14233f', '#0f3b2e', '#111317', '#f2f2f2', '#6d747c', '#a8772e'], z: [2.42, -2.18], ax: [1.5, -1.24], rw: 0.35, ww: 0.265, fl: 0.024, tuck: 0.08, tum: 0.06, scal: 0.02, pn: 0.25, pt: 0.18, pp: 2.3, rd: 0.09, nf: 3, crease: 40,
      wh: { k: 'dbl', n: 7, sp: 0.1, w: 0.014, c: '#d5d8dc', m: CHROME, rr: 0.275, deep: 0.06 },
      top: [[2.42, 0.62], [2.2, 0.71], [1.6, 0.83], [0.7, 0.9], [-0.6, 0.93], [-1.6, 0.96], [-2.05, 0.93], [-2.18, 0.89]], sh: [[2.42, 0.55], [2.2, 0.65], [1.5, 0.81], [0.9, 0.815], [0.1, 0.83], [-0.6, 0.875], [-1.24, 0.915], [-1.8, 0.89], [-2.18, 0.83]], wid: [[2.42, 0.64], [2.28, 0.77], [2.0, 0.885], [1.5, 0.93], [0.7, 0.9], [0, 0.9], [-0.7, 0.935], [-1.24, 0.965], [-1.7, 0.94], [-2.18, 0.8]], bot: [[2.42, 0.2], [2, 0.16], [-1.6, 0.17], [-2.18, 0.32]], nose: [[0.2, -0.05], [0.36, 0], [0.5, 0], [0.63, -0.07]], tail: [[0.32, -0.08], [0.55, 0], [0.75, 0], [0.92, -0.05]],
      gh: { r: [[0.72, 0.87], [0.3, 1.08], [-0.12, 1.245], [-0.45, 1.285], [-0.85, 1.255], [-1.45, 1.08], [-2.0, 0.93]], rf: [-0.08, -0.8], wb: [[0.72, 0.77], [-0.2, 0.79], [-1.1, 0.72], [-2.0, 0.55]], tum: 0.5, rr: 0.1, pf: 0.18, pr: 0.06, cr: 0.015, ra: 0.1, rbk: 0.28 }, win: [[0.42, -0.62], [-0.69, -1.24, -0.69, -1.14]], wtrim: '#c9cdd2',
      door: { z0: -0.72, z1: 0.52 }, seat: { x: 0.37, y: 0.42, z: -0.5 }, mir: [0.34, 0.95, 0.09], pF: 0.27, pR: 0.42, lf: [0.62, 0.6, 0.18, 0.12], lr: [0.62, 0.74, 0.26, 0.1],
      parts(K) {
        const { patch, B, LI, box } = K; patch(B, 'f', [[-0.3, 0.27], [0, 0.25], [0.3, 0.27]], [[-0.42, 0.54], [0, 0.56], [0.42, 0.54]], 8, 2, '#08090a', MATTE, { both: false }); for (let i = -5; i <= 5; i++) patch(B, 'f', [[i * 0.06 - 0.007, 0.28], [i * 0.076 - 0.007, 0.53]], [[i * 0.06 + 0.007, 0.28], [i * 0.076 + 0.007, 0.53]], 2, 1, SIL, CHROME, { both: false, off: 0.016 }); patch(B, 'f', [[-0.43, 0.54], [0, 0.56], [0.43, 0.54]], [[-0.43, 0.556], [0, 0.576], [0.43, 0.556]], 8, 1, SIL, CHROME, { both: false, off: 0.016 });
        patch(B, 'f', [[0.44, 0.23], [0.66, 0.27]], [[0.47, 0.36], [0.67, 0.38]], 3, 1, '#08090a', MATTE); patch(B, 't', [[0.52, 2.14], [0.76, 1.84]], [[0.66, 2.16], [0.82, 1.94]], 4, 2, '#0b0d10', GLOSS); patch(LI, 't', [[0.56, 2.12], [0.7, 1.95]], [[0.62, 2.13], [0.75, 1.98]], 3, 1, LW, 1, { off: 0.016 }); patch(LI, 't', [[0.53, 2.13], [0.765, 1.845]], [[0.55, 2.135], [0.772, 1.865]], 4, 1, '#e8f0ff', 1, { off: 0.017 });
        patch(B, 's', [[0.95, 0.5], [0.72, 0.5]], [[0.93, 0.66], [0.66, 0.66]], 2, 2, '#08090a', MATTE); for (const y of [0.535, 0.58, 0.625]) patch(B, 's', [[0.94, y], [0.69, y]], [[0.94, y + 0.013], [0.68, y + 0.013]], 2, 1, SIL, CHROME, { off: 0.015 }); patch(B, 't', [[0.2, 1.5], [0.24, 1.05]], [[0.3, 1.5], [0.32, 1.05]], 3, 1, BLK, MATTE);
        patch(B, 'b', [[0.48, 0.68], [0.78, 0.7]], [[0.48, 0.79], [0.78, 0.8]], 4, 1, '#3a0503', GLOSS); patch(LI, 'b', [[0.5, 0.7], [0.76, 0.72]], [[0.5, 0.74], [0.76, 0.755]], 4, 1, LR, 1, { off: 0.016 }); quad(K, B, 'b', -0.6, 0.6, 0.33, 0.42, BLK, GLOSS, { both: false, nu: 6 }); pipes(K, 0.4, 0.375, -2.1, 0.042); pipes(K, 0.51, 0.375, -2.07, 0.042);
        box(1.3, 0.022, 0.1, 0, 0.955, -2.1, WHITE, PAINT, { rx: 0.35 }); wipers(K); box(0.05, 0.04, 1.8, 0.905, 0.19, 0.12, BLK, GLOSS, { both: true });
      },
    },
    { // 5 muscle
      name: 'TROVÃO V8', colors: ['#c8102e', '#111317', '#ff5a00', '#1b3f8f', '#f2c230', '#3d6b3a', '#5b2a7a', '#e9e4d6'], z: [2.4, -2.4], ax: [1.46, -1.34], rw: 0.35, ww: 0.275, fl: 0.03, tuck: 0.045, tum: 0.04, scal: 0.024, pn: 0.1, pt: 0.08, pp: 3.4, rd: 0.075,
      wh: { k: 'fat', n: 5, w0: 0.036, w: 0.05, c: '#c9cdd2', side: '#3a3c40', m: SATIN, rr: 0.262, lipC: '#dfe3e7', lipM: CHROME, deep: 0.1, sink: 0.05, cone: 0.0 },
      top: [[2.4, 0.86], [2.25, 0.91], [1.6, 0.955], [0.85, 0.975], [-0.2, 0.96], [-1.6, 0.99], [-2.25, 1.0], [-2.4, 0.97]], sh: [[2.4, 0.83], [2.1, 0.87], [1.46, 0.885], [0.6, 0.86], [-0.4, 0.88], [-1.0, 0.95], [-1.5, 0.955], [-2.4, 0.92]], wid: [[2.4, 0.87], [2.0, 0.91], [1.46, 0.92], [0.4, 0.905], [-0.6, 0.915], [-1.34, 0.95], [-2.0, 0.93], [-2.4, 0.88]], bot: [[2.4, 0.26], [2, 0.21], [-1.8, 0.22], [-2.4, 0.36]], nose: [[0.26, -0.12], [0.42, -0.03], [0.6, -0.02], [0.85, 0.03]], tail: [[0.36, -0.1], [0.55, 0], [0.75, -0.03], [1.0, 0.02]],
      gh: { r: [[0.92, 0.94], [0.45, 1.16], [0.1, 1.31], [-0.3, 1.36], [-0.8, 1.34], [-1.45, 1.13], [-1.95, 0.98]], rf: [0.1, -0.78], wb: [[0.92, 0.8], [0, 0.82], [-1.0, 0.8], [-1.95, 0.72]], tum: 0.48, rr: 0.08, pf: 0.1, pr: 0.04, rbk: 0.16 }, win: [[0.68, -0.5], [-0.58, -1.05, -0.58, -0.92]],
      door: { z0: -0.62, z1: 0.76 }, seat: { x: 0.4, y: 0.48, z: -0.34 }, mir: [0.58, 0.98, 0.09], mirC: SIL, pF: 0.36, pR: 0.42, lf: [0.66, 0.7, 0.2, 0.15], lr: [0.52, 0.76, 0.6, 0.12], hcol: SIL,
      parts(K) {
        const { patch, B, LI, box, cyl } = K; quad(K, B, 'f', -0.8, 0.8, 0.6, 0.805, '#070708', MATTE, { both: false, nu: 8, nv: 1 }); for (const y of [0.645, 0.7, 0.755]) quad(K, B, 'f', -0.5, 0.5, y, y + 0.008, '#4b4e52', SATIN, { both: false, nu: 6, off: 0.016 });
        for (const x of [0.72, 0.56]) { const z = K.hit('f', x, 0.7)[0][2] + 0.005; cyl(0.076, 0.05, x, 0.703, z, SIL, CHROME, { both: true, open: true, n: 14 }); cyl(0.07, 0.04, x, 0.703, z, x > 0.6 ? LW : '#e6e2cc', 1, { both: true, n: 14, B: LI }); }
        quad(K, B, 'f', -0.84, 0.84, 0.5, 0.56, SIL, CHROME, { both: false, nu: 8, off: 0.03 }); quad(K, B, 'f', -0.6, 0.6, 0.3, 0.35, BLK, MATTE, { both: false, nu: 6 }); quad(K, LI, 'f', 0.62, 0.76, 0.4, 0.45, LA, 1, { off: 0.014 });
        // shaker scoop + twin stripes + ducktail
        const yb = K.hit('t', 0, 1.35)[0][1]; box(0.52, 0.09, 0.56, 0, yb + 0.02, 1.3, WHITE, PAINT, { rx: 0.05 }); box(0.44, 0.05, 0.02, 0, yb + 0.03, 1.585, BLK, MATTE);
        stripes(K, 0.09, 0.27, '#f2f2f2', [[2.34, 1.62, 4], [1.0, 0.92, 1], [0.05, -0.76, 4], [-1.99, -2.36, 3]]); box(1.72, 0.03, 0.2, 0, 1.03, -2.31, WHITE, PAINT, { rx: 0.3 }); box(0.05, 0.07, 0.14, 0.78, 1.0, -2.28, WHITE, PAINT, { both: true });
        quad(K, B, 'b', -0.84, 0.84, 0.68, 0.84, '#070708', GLOSS, { both: false, nu: 8 }); for (const x of [0.27, 0.48, 0.69]) quad(K, LI, 'b', x - 0.085, x + 0.085, 0.71, 0.81, LR, 1, { nu: 1, off: 0.016 }); quad(K, B, 'b', -0.86, 0.86, 0.55, 0.61, SIL, CHROME, { both: false, nu: 8, off: 0.03 }); pipes(K, 0.58, 0.395, -2.33, 0.05); wipers(K);
        patch(B, 's', [[-0.78, 0.6], [-0.95, 0.62]], [[-0.8, 0.8], [-0.92, 0.84]], 1, 2, BLK, MATTE);
      }, far(K) { stripesFar(K, 0.18, '#f2f2f2'); },
    },
    { // 6 off-road jeep: upright, flat panels, round lamps, rack, spare wheel, snorkel
      name: 'CANGAÇO 4x4', colors: ['#6b6f45', '#c79a5a', '#c8102e', '#3b4a3a', '#e9e4d6', '#1f2a3a', '#ff7a1a', '#111317'], z: [1.9, -1.86], ax: [1.18, -1.16], rw: 0.41, ww: 0.29, ra: 0.5, fl: 0.0, tuck: 0.0, tum: 0.0, pn: 0.02, pt: 0.0, pp: 4, rd: 0.03, crease: 26,
      wh: { k: 'fat', n: 6, w0: 0.03, w: 0.03, c: '#2b2d30', side: '#101112', m: SATIN, rr: 0.24, lipC: '#8a8e93', deep: 0.05, far: '#4a4d52' },
      top: [[1.9, 1.08], [1.8, 1.11], [0.8, 1.16], [0.6, 1.17], [-1.86, 1.17]], sh: [[1.9, 1.05], [1.8, 1.08], [0.8, 1.13], [-1.86, 1.15]], wid: [[1.9, 0.6], [1.3, 0.66], [0.78, 0.735], [0.7, 0.765], [-1.86, 0.765]], bot: [[1.9, 0.56], [1.6, 0.5], [-1.5, 0.48], [-1.86, 0.54]],
      gh: { r: [[0.72, 1.14], [0.62, 1.4], [0.46, 1.8], [0.36, 1.86], [-0.6, 1.885], [-1.76, 1.86], [-1.8, 1.8], [-1.86, 1.16]], rf: [0.44, -1.78], wb: 0.765, tum: 0.09, rr: 0.05, pf: 0.03, pr: 0, cr: 0.015, col: '#101112', mk: MATTE, cj: 3, fw: 0, rw: 0, nc: 2, m: 0.04 }, win: [[0.52, -0.42, 0.4, -0.42], [-0.6, -1.66]],
      door: { z0: -0.5, z1: 0.64, hy: 0.16 }, seat: { x: 0.37, y: 0.86, z: -0.22 }, mir: [0.6, 1.32, 0.11, 0.9], mirC: null, pF: 0.6, pR: 0, lf: [0.43, 0.9, 0.2, 0.2], lr: [0.67, 0.92, 0.12, 0.2],
      parts(K) {
        const { patch, B, LI, GL, box, cyl } = K, z = 1.92;
        patch(GL, 'f', [[-0.62, 1.22], [0.62, 1.22]], [[-0.58, 1.76], [0.58, 1.76]], 6, 3, WHITE, 1, { both: false }); patch(GL, 'b', [[-0.56, 1.24], [0.56, 1.24]], [[-0.54, 1.76], [0.54, 1.76]], 4, 2, WHITE, 1, { both: false });
        for (let i = -3; i <= 3; i++) quad(K, B, 'f', i * 0.082 - 0.024, i * 0.082 + 0.024, 0.78, 1.0, BLK, MATTE, { both: false, nu: 1 }); cyl(0.105, 0.05, 0.43, 0.9, z - 0.01, '#b9bdc2', CHROME, { both: true, open: true, n: 16 }); cyl(0.096, 0.04, 0.43, 0.9, z - 0.01, LW, 1, { both: true, n: 16, B: LI }); cyl(0.035, 0.04, 0.54, 0.72, z - 0.02, LA, 1, { both: true, n: 8, B: LI });
        // bumper, bull bar, winch
        box(1.62, 0.17, 0.2, 0, 0.6, 2.0, '#17181a', MATTE); box(0.5, 0.1, 0.14, 0, 0.71, 2.02, '#2c2e31', MATTE); cyl(0.03, 0.9, 0, 1.06, 2.07, '#1b1c1e', SATIN, { ax: 'x' }); for (const x of [0.3]) cyl(0.03, 0.44, x, 0.86, 2.06, '#1b1c1e', SATIN, { ax: 'y', both: true }); for (const x of [0.24]) { cyl(0.06, 0.05, x, 1.13, 2.08, BLK, MATTE, { both: true, n: 12 }); cyl(0.052, 0.012, x, 1.13, 2.108, '#fff3c0', 1, { both: true, n: 12, B: LI }); }
        box(1.6, 0.16, 0.14, 0, 0.6, -1.95, '#17181a', MATTE); box(0.12, 0.05, 1.3, 0.86, 0.46, 0.0, '#17181a', MATTE, { both: true });
        // flat fenders
        for (const zc of [1.18, -1.16]) { const n = 7; for (let i = 0; i < n; i++) { const a0 = Math.PI * (0.06 + 0.88 * i / n), a1 = Math.PI * (0.06 + 0.88 * (i + 1) / n), r = 0.53, y = (a) => 0.41 + Math.min(r * 0.93, r * Math.sin(a) * 1.25), zz = (a) => zc + r * 1.08 * Math.cos(a); for (const s of [1, -1]) { const xi = zc > 0 ? 0.55 : 0.74; const P = (a, x, dy) => [s * x, y(a) + dy, zz(a)]; const C = rgb('#17181a'), up = (a, b, c, d) => { grid(B, 2, 2, (i2, j2) => [a, b, c, d][i2 * 2 + j2], [0, 1, 0], '#17181a', MATTE); }; void C; up(P(a0, xi, 0.03), P(a0, 0.95, 0.02), P(a1, xi, 0.03), P(a1, 0.95, 0.02)); grid(B, 2, 2, (i2, j2) => (i2 ? P(a1, 0.95, j2 ? 0.02 : -0.05) : P(a0, 0.95, j2 ? 0.02 : -0.05)), [s, 0, 0], '#17181a', MATTE); } } }
        // bonnet latches, vents, hinges, snorkel, roof rack with lamps, tail lamps, spare
        box(0.03, 0.05, 0.1, 0.62, 1.07, 1.45, BLK, MATTE, { both: true }); patch(B, 't', [[0.16, 1.3], [0.16, 1.05]], [[0.36, 1.3], [0.36, 1.05]], 1, 1, BLK, MATTE); for (const y of [0.85, 1.05]) box(0.02, 0.04, 0.1, 0.775, y, 0.66, BLK, MATTE, { both: true }); cyl(0.035, 0.78, -0.77, 1.5, 0.66, '#17181a', MATTE, { ax: 'y', rx: -0.17, n: 8 }); box(0.1, 0.13, 0.12, -0.77, 1.9, 0.6, '#17181a', MATTE);
        for (const x of [0.62, 0.3, 0]) box(0.028, 0.028, 1.9, x, 1.985, -0.72, '#1b1c1e', MATTE, { both: x > 0 }); for (const q of [0.22, -0.4, -1.03, -1.66]) box(1.26, 0.028, 0.03, 0, 1.96, q, '#1b1c1e', MATTE); for (const q of [0.1, -1.55]) box(0.03, 0.1, 0.05, 0.6, 1.92, q, '#1b1c1e', MATTE, { both: true }); for (const x of [0.17, 0.48]) { box(0.2, 0.1, 0.05, x, 2.02, 0.26, BLK, MATTE, { both: true }); box(0.17, 0.075, 0.01, x, 2.02, 0.29, '#fff3c0', 1, { both: true, B: LI }); }
        box(0.72, 0.16, 0.5, 0, 2.06, -1.1, '#5a4a30', MATTE); box(0.34, 0.2, 0.34, 0.36, 2.08, -0.5, '#3b4a3a', MATTE); // luggage
        box(0.11, 0.2, 0.05, 0.67, 0.92, -1.87, BLK, MATTE, { both: true }); box(0.085, 0.08, 0.02, 0.67, 0.965, -1.9, LR, 1, { both: true, B: LI }); box(0.085, 0.07, 0.02, 0.67, 0.87, -1.9, LA, 1, { both: true, B: LI });
        const sp = new T.CylinderGeometry(0.39, 0.39, 0.24, 18); sp.rotateX(Math.PI / 2); sp.translate(0, 1.1, -2.04); K.geo(B, sp, '#101011', MATTE); const sr = new T.CylinderGeometry(0.22, 0.26, 0.02, 14); sr.rotateX(Math.PI / 2); sr.translate(0, 1.1, -2.165); K.geo(B, sr, '#44474b', SATIN); box(0.32, 0.1, 0.02, -0.52, 0.72, -1.9, '#dcdedb', GLOSS);
      }, far(K) { K.box(0.78, 0.78, 0.22, 0, 1.1, -2.0, '#101011', MATTE); K.box(1.26, 0.06, 1.8, 0, 1.96, -0.7, '#1b1c1e', MATTE); K.patch(K.LO, 'f', [[-0.56, 1.24], [0.56, 1.24]], [[-0.54, 1.74], [0.54, 1.74]], 1, 1, '#0a0f13', GLOSS, { both: false, off: 0.03 }); K.patch(K.LO, 'f', [[-0.3, 0.76], [0.3, 0.76]], [[-0.3, 1.0], [0.3, 1.0]], 1, 1, BLK, MATTE, { both: false, off: 0.02 }); },
    },
    { // 7 double-cab pickup
      name: 'BOIADEIRO CD', colors: ['#f2f2f2', '#f2f2f2', '#c9cdd2', '#8b1c24', '#111317', '#3a4b63', '#5a3825', '#7d848c'], z: [2.66, -2.66], ax: [1.66, -1.56], rw: 0.4, ww: 0.265, ra: 0.475, fl: 0.035, tuck: 0.03, tum: 0.02, scal: 0.012, clad: 0, pn: 0.17, pt: 0.05, pp: 3, rd: 0.06, bed: [-0.98, -2.56, 0.78], sill: PLAS,
      wh: { k: 'fat', n: 6, w0: 0.032, w: 0.034, c: '#a9adb2', side: '#3a3c40', m: SATIN, rr: 0.27 },
      top: [[2.66, 1.03], [2.5, 1.09], [1.9, 1.14], [1.2, 1.17], [0, 1.12], [-0.97, 1.13], [-2.66, 1.13]], sh: [[2.66, 0.98], [2.4, 1.04], [1.66, 1.08], [1.0, 1.08], [-0.9, 1.1], [-2.66, 1.12]], wid: [[2.66, 0.88], [2.2, 0.925], [1.66, 0.94], [0, 0.93], [-1.56, 0.94], [-2.66, 0.925]], bot: [[2.66, 0.46], [2.2, 0.38], [-2.2, 0.42], [-2.66, 0.54]], nose: [[0.46, -0.08], [0.62, 0.02], [0.75, 0], [1.03, -0.04]], tail: [[0.5, 0], [1.13, 0]],
      gh: { r: [[1.28, 1.13], [0.92, 1.39], [0.6, 1.68], [0.3, 1.79], [-0.2, 1.81], [-0.72, 1.775], [-0.84, 1.68], [-0.95, 1.14]], rf: [0.58, -0.76], wb: 0.855, tum: 0.26, rr: 0.09, pr: 0.02, nc: 2, rw: 0 }, win: [[1.06, 0.07], [-0.01, -0.8, -0.01, -0.74]],
      door: { z0: 0.03, z1: 1.12, extra: [-0.88], extra2: [-0.88] }, seat: { x: 0.42, y: 0.8, z: 0.06 }, mir: [1.02, 1.26, 0.125], pF: 0.56, pR: 0.62, lf: [0.68, 0.93, 0.26, 0.13], lr: [0.86, 0.92, 0.1, 0.26],
      parts(K) {
        const { patch, B, LI, GL, box, cyl } = K; patch(B, 'f', [[-0.5, 0.74], [0.5, 0.74]], [[-0.5, 0.99], [0.5, 0.99]], 6, 1, '#0a0b0c', MATTE, { both: false }); quad(K, B, 'f', -0.5, 0.5, 0.845, 0.89, SIL, CHROME, { both: false, nu: 6, off: 0.02 }); quad(K, B, 'f', -0.52, 0.52, 0.985, 1.005, SIL, CHROME, { both: false, nu: 6, off: 0.02 }); quad(K, B, 'f', -0.52, 0.52, 0.73, 0.75, SIL, CHROME, { both: false, nu: 6, off: 0.02 });
        patch(B, 'f', [[0.54, 0.83], [0.85, 0.85]], [[0.54, 1.0], [0.85, 1.01]], 4, 1, '#0b0d10', GLOSS); patch(LI, 'f', [[0.57, 0.88], [0.73, 0.89]], [[0.57, 0.97], [0.73, 0.975]], 3, 1, LW, 1, { off: 0.016 }); patch(LI, 'f', [[0.76, 0.87], [0.84, 0.875]], [[0.76, 0.98], [0.84, 0.985]], 2, 1, LA, 1, { off: 0.016 }); quad(K, B, 'f', -0.66, 0.66, 0.48, 0.55, '#0a0b0c', MATTE, { both: false, nu: 6 }); quad(K, LI, 'f', 0.68, 0.78, 0.54, 0.6, '#d8d6c8', 1, { off: 0.014 });
        // cab back, sport bar, bed details, tailgate, bumper, steps, side skirts
        patch(GL, 'b', [[-0.6, 1.2], [0.6, 1.2]], [[-0.56, 1.64], [0.56, 1.64]], 4, 2, WHITE, 1, { both: false }); cyl(0.038, 0.62, 0.68, 1.42, -1.24, '#1b1c1e', SATIN, { ax: 'y', both: true, rx: 0.3, n: 8 }); cyl(0.038, 1.42, 0, 1.71, -1.15, '#1b1c1e', SATIN, { ax: 'x', n: 8 });
        for (let i = -3; i <= 3; i++) box(0.05, 0.012, 1.5, i * 0.2, 0.79, -1.77, '#242629', MATTE); box(0.22, 0.24, 0.7, 0.72, 0.9, -1.56, '#17181a', MATTE, { both: true }); quad(K, B, 'b', -0.76, 0.76, 1.085, 1.1, BLK, MATTE, { both: false, nu: 4, off: 0.006 }); quad(K, B, 'b', -0.13, 0.13, 0.98, 1.03, BLK, MATTE, { both: false, nu: 1, off: 0.012 }); for (const x of [0.77]) K.patch(B, 'b', [[x, 0.72], [x + 0.01, 0.72]], [[x, 1.1], [x + 0.01, 1.1]], 1, 2, BLK, MATTE, { off: 0.006 });
        patch(B, 'b', [[0.8, 0.78], [0.9, 0.78]], [[0.8, 1.06], [0.9, 1.06]], 2, 1, '#3a0503', GLOSS); patch(LI, 'b', [[0.81, 0.94], [0.895, 0.94]], [[0.81, 1.04], [0.895, 1.04]], 2, 1, LR, 1, { off: 0.014 }); patch(LI, 'b', [[0.81, 0.86], [0.895, 0.86]], [[0.81, 0.91], [0.895, 0.91]], 2, 1, LA, 1, { off: 0.014 }); box(1.7, 0.16, 0.16, 0, 0.56, -2.7, SIL, CHROME); box(0.5, 0.03, 0.17, 0, 0.65, -2.7, BLK, MATTE); box(0.1, 0.05, 1.9, 0.94, 0.4, 0.04, '#17181a', MATTE, { both: true }); wipers(K);
        box(0.035, 0.03, 1.1, 0.64, 1.825, -0.1, SIL, SATIN, { both: true });
      }, far(K) { K.patch(K.LO, 'b', [[-0.55, 1.22], [0.55, 1.22]], [[-0.52, 1.6], [0.52, 1.6]], 1, 1, '#0a0f13', GLOSS, { both: false, off: 0.03 }); K.patch(K.LO, 'f', [[-0.5, 0.74], [0.5, 0.74]], [[-0.5, 0.99], [0.5, 0.99]], 1, 1, BLK, MATTE, { both: false, off: 0.03 }); },
    },
    { // 8 lowrider
      name: 'MALANDRO 64', colors: ['#5b1a8a', '#0a6e6e', '#b0123b', '#1746a8', '#c77a12', '#1f7a3a', '#e25a8a', '#15171a'], z: [2.62, -2.68], ax: [1.58, -1.42], rw: 0.31, ww: 0.2, ra: 0.36, archTop: 0.93, fl: 0, tuck: 0.05, tum: 0.03, scal: 0.02, pn: 0.12, pt: 0.1, pp: 3, rd: 0.05, sill: '#c9cdd2',
      wh: { k: 'fat', n: 16, w0: 0.004, w: 0.006, c: '#e4e7ea', m: CHROME, rr: 0.205, white: '#e8e6de', lipC: '#e4e7ea', lipM: CHROME, back: '#55585c', backM: SATIN, disc: 0, deep: 0.05, hub: 0.05, hc: '#d9b13a', hm: CHROME, far: '#d9dcdf' },
      top: [[2.62, 0.78], [2.45, 0.83], [1.6, 0.875], [0.8, 0.89], [0, 0.87], [-1.2, 0.89], [-2.4, 0.9], [-2.68, 0.86]], sh: [[2.62, 0.79], [2.3, 0.84], [1.4, 0.855], [0.6, 0.835], [-0.8, 0.84], [-1.5, 0.87], [-2.5, 0.9], [-2.68, 0.88]], wid: [[2.62, 0.9], [2.2, 0.95], [1.5, 0.96], [0, 0.955], [-1.5, 0.97], [-2.3, 0.95], [-2.68, 0.9]], bot: [[2.62, 0.24], [2.2, 0.15], [-2.0, 0.15], [-2.68, 0.3]], nose: [[0.24, -0.1], [0.4, 0], [0.8, 0]], tail: [[0.3, -0.1], [0.5, 0], [0.9, -0.03]],
      gh: { r: [[0.92, 0.86], [0.55, 1.09], [0.28, 1.235], [-0.15, 1.28], [-0.85, 1.265], [-1.15, 1.17], [-1.65, 0.88]], rf: [0.28, -0.92], wb: [[0.92, 0.82], [-1.65, 0.8]], tum: 0.36, rr: 0.075, pf: 0.16, pr: 0.12, col: '#ece7da', cj: 3 }, win: [[0.7, -0.38], [-0.44, -1.18, -0.44, -1.02]], wtrim: SIL,
      door: { z0: -0.52, z1: 0.8 }, seat: { x: 0.42, y: 0.4, z: -0.2 }, mir: [0.68, 0.96, 0.075], mirC: SIL, pF: 0.3, pR: 0.42, lf: [0.68, 0.68, 0.3, 0.13], lr: [0.6, 0.66, 0.5, 0.12], hcol: SIL,
      parts(K) {
        const { patch, B, LI, box, cyl } = K; quad(K, B, 'f', -0.86, 0.86, 0.58, 0.77, '#1b1c1f', MATTE, { both: false, nu: 8 }); for (const y of [0.61, 0.655, 0.7]) quad(K, B, 'f', -0.5, 0.5, y, y + 0.016, SIL, CHROME, { both: false, nu: 6, off: 0.016 }); quad(K, B, 'f', -0.88, 0.88, 0.765, 0.785, SIL, CHROME, { both: false, nu: 8, off: 0.018 });
        for (const x of [0.76, 0.59]) { const z = K.hit('f', x, 0.67)[0][2]; cyl(0.083, 0.05, x, 0.672, z, SIL, CHROME, { both: true, open: true, n: 14 }); cyl(0.074, 0.04, x, 0.672, z, x > 0.7 ? LW : '#efe9cf', 1, { both: true, n: 14, B: LI }); }
        // wrap chrome bumpers
        quad(K, B, 'f', -0.84, 0.84, 0.4, 0.53, SIL, CHROME, { both: false, nu: 10, nv: 1, off: 0.06 }); box(0.09, 0.2, 0.06, 0.34, 0.47, 2.68, SIL, CHROME, { both: true }); quad(K, B, 'b', -0.83, 0.83, 0.4, 0.54, SIL, CHROME, { both: false, nu: 10, off: 0.06 });
        // side chrome spear + pinstripe panels
        patch(B, 's', [[2.4, 0.72], [0, 0.66], [-2.5, 0.72]], [[2.4, 0.74], [0, 0.685], [-2.5, 0.74]], 14, 1, SIL, CHROME, { off: 0.013 }); patch(B, 's', [[1.1, 0.5], [0, 0.48], [-0.96, 0.5]], [[1.1, 0.51], [0, 0.49], [-0.96, 0.51]], 8, 1, '#ece7da', GLOSS, { off: 0.009 }); patch(B, 's', [[1.1, 0.545], [0, 0.6], [-0.96, 0.545]], [[1.1, 0.553], [0, 0.608], [-0.96, 0.553]], 8, 1, '#ece7da', GLOSS, { off: 0.009 });
        stripes(K, 0.3, 0.315, '#ece7da', [[2.5, 1.0, 5], [-1.8, -2.6, 3]]); 
        quad(K, B, 'b', -0.84, 0.84, 0.58, 0.75, SIL, CHROME, { both: false, nu: 8, off: 0.012 }); for (const x of [0.36, 0.55, 0.74]) { const z = K.hit('b', x, 0.665)[0][2]; cyl(0.07, 0.05, x, 0.665, z - 0.01, LR, 1, { both: true, n: 12, B: LI }); cyl(0.078, 0.04, x, 0.665, z - 0.008, SIL, CHROME, { both: true, n: 12, open: true }); } pipes(K, 0.6, 0.31, -2.58, 0.036); wipers(K); cyl(0.006, 0.8, -0.82, 1.2, 1.1, SIL, CHROME, { ax: 'y', n: 4, rx: -0.15 });
      },
    },
    { // 9 van
      name: 'CARGUEIRA VAN', colors: ['#f2f2f2', '#f2f2f2', '#f2f2f2', '#c9cdd2', '#f2c230', '#1b4fa0', '#8b1c24', '#e9e4d6'], z: [2.6, -2.6], ax: [1.7, -1.55], rw: 0.36, ww: 0.23, ra: 0.43, fl: 0.01, tuck: 0.02, tum: 0.01, pn: 0.2, pt: 0.03, pp: 3, rd: 0.03, clad: 0, sill: PLAS,
      wh: { k: 'steel', c: '#b9bdc2', side: '#8d9196', m: SATIN, rr: 0.235 },
      top: [[2.6, 0.98], [2.5, 1.05], [2.2, 1.18], [1.85, 1.3], [1.6, 1.32], [-2.6, 1.32]], sh: [[2.6, 0.94], [2.4, 1.02], [2.0, 1.13], [1.6, 1.2], [1.2, 1.24], [-2.6, 1.26]], wid: [[2.6, 0.84], [2.2, 0.93], [1.7, 0.965], [-2.4, 0.965], [-2.6, 0.95]], bot: [[2.6, 0.3], [2.2, 0.25], [-2.2, 0.27], [-2.6, 0.34]], nose: [[0.3, -0.04], [0.45, 0.02], [0.7, 0], [1.0, -0.08]], tail: [[0.3, 0.02], [1.3, 0]],
      gh: { r: [[1.98, 1.2], [1.55, 1.64], [1.15, 2.08], [0.8, 2.2], [-1.5, 2.23], [-2.5, 2.21], [-2.56, 2.14], [-2.6, 1.25]], rf: [1.12, -2.53], wb: 0.945, tum: 0.09, rr: 0.1, pf: 0.13, pr: 0, nc: 2, rw: 0, m: 0.08 }, win: [[1.62, 0.62, 1.48, 0.62]],
      door: { z0: 0.56, z1: 1.66, extra: [-0.75], hy: 0.17 }, seat: { x: 0.45, y: 0.86, z: 0.78 }, mir: [1.62, 1.42, 0.13], mirC: null, pF: 0.42, pR: 0.62, lf: [0.68, 0.87, 0.26, 0.17], lr: [0.86, 1.0, 0.09, 0.34],
      parts(K) {
        const { patch, B, LI, GL, box } = K; quad(K, B, 'f', -0.5, 0.5, 0.72, 0.86, '#0a0b0c', MATTE, { both: false, nu: 6 }); quad(K, B, 'f', -0.48, 0.48, 0.785, 0.8, SIL, CHROME, { both: false, nu: 6, off: 0.016 }); patch(B, 'f', [[0.54, 0.76], [0.8, 0.8]], [[0.54, 0.93], [0.8, 0.99]], 4, 1, '#0b0d10', GLOSS); patch(LI, 'f', [[0.57, 0.8], [0.73, 0.82]], [[0.57, 0.9], [0.73, 0.93]], 3, 1, LW, 1, { off: 0.016 });
        quad(K, B, 'f', -0.8, 0.8, 0.31, 0.6, PLAS, MATTE, { both: false, nu: 8 }); quad(K, B, 'f', -0.45, 0.45, 0.53, 0.58, BLK, MATTE, { both: false, nu: 4, off: 0.012 }); quad(K, LI, 'f', 0.62, 0.74, 0.44, 0.5, '#d8d6c8', 1, { off: 0.014 });
        patch(GL, 'b', [[0.08, 1.36], [0.72, 1.36]], [[0.08, 1.98], [0.7, 1.98]], 2, 2, WHITE, 1); K.patch(B, 'b', [[-0.006, 0.45], [0.006, 0.45]], [[-0.006, 2.1], [0.006, 2.1]], 1, 4, BLK, MATTE, { both: false, off: 0.004 }); patch(B, 'b', [[0.83, 0.84], [0.93, 0.84]], [[0.83, 1.22], [0.92, 1.22]], 1, 2, '#3a0503', GLOSS); patch(LI, 'b', [[0.84, 1.02], [0.92, 1.02]], [[0.84, 1.18], [0.915, 1.18]], 1, 1, LR, 1, { off: 0.014 }); patch(LI, 'b', [[0.84, 0.9], [0.92, 0.9]], [[0.84, 0.99], [0.92, 0.99]], 1, 1, LA, 1, { off: 0.014 });
        quad(K, B, 'b', -0.9, 0.9, 0.34, 0.5, PLAS, MATTE, { both: false, nu: 4, off: 0.03 }); patch(B, 's', [[2.05, 0.6], [-2.5, 0.6]], [[2.05, 0.7], [-2.5, 0.7]], 14, 1, PLAS, MATTE, { off: 0.012 }); patch(B, 's', [[0.52, 1.0], [-2.3, 1.0]], [[0.52, 1.02], [-2.3, 1.02]], 6, 1, BLK, MATTE, { off: 0.008 }); patch(B, 's', [[-0.75, 1.27], [-0.742, 1.27]], [[-0.75, 2.02], [-0.742, 2.02]], 1, 3, BLK, MATTE, { off: 0.004 }); patch(B, 's', [[0.56, 1.27], [0.568, 1.27]], [[0.56, 2.02], [0.568, 2.02]], 1, 3, BLK, MATTE, { off: 0.004 });
        for (const q of [0.3, -0.8, -1.9]) box(1.6, 0.035, 0.05, 0, 2.285, q, '#1b1c1e', MATTE); box(0.035, 0.035, 2.9, 0.68, 2.31, -0.8, '#8d9196', SATIN, { both: true }); wipers(K);
      }, far(K) { K.patch(K.LO, 'b', [[0.08, 1.38], [0.7, 1.38]], [[0.08, 1.95], [0.68, 1.95]], 1, 1, '#0a0f13', GLOSS, { off: 0.03 }); K.patch(K.LO, 'f', [[-0.8, 0.34], [0.8, 0.34]], [[-0.8, 0.6], [0.8, 0.6]], 2, 1, PLAS, MATTE, { both: false, off: 0.03 }); },
    },
    Object.assign(sedan(), { // 10 taxi: long sedan with roof sign and chequered flank
      name: 'TÁXI SOLMAR', colors: ['#f6c500'], wh: { k: 'steel', c: '#c6cace', side: '#8d9196', m: SATIN, rr: 0.24 }, wtrim: BLK,
      parts(K) {
        sedan().parts(K); const { patch, B, LI, box } = K, n = 22; for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) { if ((i + r) % 2) continue; const z = 0.9 - i * 0.082, y = 0.63 + r * 0.05; patch(B, 's', [[z, y], [z - 0.082, y]], [[z, y + 0.05], [z - 0.082, y + 0.05]], 1, 1, '#0c0c0d', GLOSS, { off: 0.008 }); }
        box(0.62, 0.035, 0.24, 0, 1.485, -0.3, BLK, MATTE); box(0.56, 0.17, 0.17, 0, 1.585, -0.3, '#ffe9a0', 1, { B: LI }); for (const z of [-0.213, -0.387]) for (const [x, w] of [[-0.18, 0.02], [-0.06, 0.02], [0.06, 0.02], [0.18, 0.02]]) box(w, 0.1, 0.004, x, 1.585, z, '#1a1400', 1, { B: LI }); for (const z of [-0.213, -0.387]) for (const x of [-0.18, -0.06, 0.06, 0.18]) box(0.075, 0.02, 0.004, x, 1.63, z, '#1a1400', 1, { B: LI });
      }, far(K) { K.box(0.56, 0.18, 0.18, 0, 1.57, -0.3, '#ffe9a0', GLOSS); },
    }),
    { // 11 old boxy sedan (80s)
      name: 'CARAVANA 86', colors: ['#8a7a5c', '#a8b0a0', '#6b2a22', '#2f4a63', '#c9bfa6', '#7a7f84', '#3c5a45', '#b58a3a'], z: [2.22, -2.26], ax: [1.36, -1.22], rw: 0.31, ww: 0.185, fl: 0, tuck: 0.03, tum: 0.03, scal: 0.008, pn: 0.05, pt: 0.05, pp: 4, rd: 0.035, crease: 28,
      wh: { k: 'steel', c: '#8f9398', side: '#5a5d61', m: SATIN, rr: 0.205, hub: 0.08, hc: '#c9cdd2', hm: CHROME },
      top: [[2.22, 0.86], [2.12, 0.885], [1.4, 0.92], [0.86, 0.935], [-1.5, 0.95], [-2.2, 0.95], [-2.26, 0.935]], sh: [[2.22, 0.845], [2.0, 0.86], [1.0, 0.885], [-1.4, 0.905], [-2.26, 0.9]], wid: [[2.22, 0.81], [1.8, 0.84], [0, 0.845], [-1.8, 0.84], [-2.26, 0.81]], bot: [[2.22, 0.3], [2, 0.25], [-1.8, 0.26], [-2.26, 0.34]], nose: [[0.3, -0.03], [0.6, 0], [0.86, 0.01]], tail: [[0.34, -0.03], [0.6, 0], [0.95, 0]],
      gh: { r: [[0.92, 0.91], [0.62, 1.15], [0.36, 1.35], [0, 1.4], [-0.85, 1.39], [-1.02, 1.32], [-1.45, 0.93]], rf: [0.36, -0.94], wb: [[0.92, 0.79], [-1.45, 0.78]], tum: 0.27, rr: 0.05, pf: 0.06, pr: 0.04 }, win: [[0.78, -0.2], [-0.26, -1.04, -0.26, -0.92]], wtrim: SIL,
      door: { z0: -0.23, z1: 0.8, extra: [-0.98], extra2: [-1.0] }, seat: { x: 0.38, y: 0.52, z: -0.22 }, mir: [0.68, 0.98, 0.08], mirC: null, pF: 0.36, pR: 0.6, lf: [0.62, 0.72, 0.24, 0.15], lr: [0.62, 0.74, 0.3, 0.16], hcol: SIL,
      parts(K) {
        const { patch, B, LI } = K; quad(K, B, 'f', -0.78, 0.78, 0.62, 0.82, '#121315', MATTE, { both: false, nu: 6 }); for (let i = 0; i < 5; i++) quad(K, B, 'f', -0.46, 0.46, 0.64 + i * 0.035, 0.65 + i * 0.035, '#8d9196', SATIN, { both: false, nu: 4, off: 0.014 }); quad(K, LI, 'f', 0.5, 0.72, 0.645, 0.8, '#fff3d0', 1, { nu: 2, off: 0.016 }); quad(K, LI, 'f', 0.73, 0.785, 0.645, 0.8, LA, 1, { nu: 1, off: 0.016 });
        quad(K, B, 'f', -0.81, 0.81, 0.45, 0.56, SIL, CHROME, { both: false, nu: 6, off: 0.06 }); quad(K, B, 'f', -0.8, 0.8, 0.49, 0.52, BLK, MATTE, { both: false, nu: 6, off: 0.066 }); quad(K, B, 'b', -0.81, 0.81, 0.45, 0.56, SIL, CHROME, { both: false, nu: 6, off: 0.06 });
        quad(K, B, 'b', 0.44, 0.79, 0.65, 0.82, '#2a0402', GLOSS, { nu: 3 }); quad(K, LI, 'b', 0.6, 0.78, 0.67, 0.8, LR, 1, { nu: 2, off: 0.016 }); quad(K, LI, 'b', 0.46, 0.53, 0.67, 0.8, '#cfcabb', 1, { nu: 1, off: 0.016 }); quad(K, LI, 'b', 0.54, 0.59, 0.67, 0.8, LA, 1, { nu: 1, off: 0.016 });
        patch(B, 's', [[2.05, 0.6], [-2.1, 0.6]], [[2.05, 0.635], [-2.1, 0.635]], 14, 1, BLK, MATTE, { off: 0.013 }); patch(B, 's', [[2.05, 0.632], [-2.1, 0.632]], [[2.05, 0.642], [-2.1, 0.642]], 14, 1, SIL, CHROME, { off: 0.016 }); pipes(K, 0.5, 0.35, -2.2, 0.028, false); wipers(K);
      },
    },
  ];
  function stripesFar(K, x, col) { K.patch(K.LO, 't', [[-x - 0.09, 2.2], [-x - 0.09, 1.0]], [[x + 0.09, 2.2], [x + 0.09, 1.0]], 1, 1, col, GLOSS, { both: false, off: 0.02 }); }

  // ---------------------------------------------------------------- pack into textures (rows of 2048 texels)
  const TW = 2048, PARTS = ['body', 'glass', 'lights', 'wheel', 'low', 'lowL'];
  function pack(L) {
    const stride = Math.max(...L.map((b) => b.p.length / 3)), n = stride * L.length, H = Math.ceil(n / TW), P = new Float32Array(TW * H * 4), C = new Uint8Array(TW * H * 4), oct = (x, y, z) => { const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= s; y /= s; if (z < 0) { const a = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1), b = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1); x = a; y = b; } return Math.round((x * 0.5 + 0.5) * 4095) * 4096 + Math.round((y * 0.5 + 0.5) * 4095); };
    L.forEach((b, t) => { const m = b.p.length / 3; for (let i = 0; i < m; i++) { const o = (t * stride + i) * 4; P[o] = b.p[i * 3]; P[o + 1] = b.p[i * 3 + 1]; P[o + 2] = b.p[i * 3 + 2]; P[o + 3] = oct(b.n[i * 3], b.n[i * 3 + 1], b.n[i * 3 + 2]); for (let k = 0; k < 3; k++) C[o + k] = Math.round(b.c[i * 3 + k] * 255); C[o + 3] = Math.round(b.m[i] * 255); } });
    const tx = (d, ty) => { const t = new T.DataTexture(d, TW, H, T.RGBAFormat, ty); t.magFilter = t.minFilter = T.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(stride * 3), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(stride * 3), 3)); g.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 4); g.boundingBox = new T.Box3(new T.Vector3(-1.1, 0, -2.8), new T.Vector3(1.1, 2.4, 2.8));
    g.userData.car = { P: tx(P, T.FloatType), C: tx(C, T.UnsignedByteType), stride }; return g;
  }
  // ---------------------------------------------------------------- shaders
  const VPARS = 'uniform highp sampler2D tCarP; uniform highp sampler2D tCarC; uniform int uStride; attribute float aType; varying vec3 vCC; varying float vMk; varying vec3 vTint;\nivec2 carUV(){ int i = gl_VertexID + int(aType + 0.5) * uStride; return ivec2(i % 2048, i / 2048); }\nvec3 carN(float w){ float a = floor(w / 4096.0), b = w - a * 4096.0; vec2 e = vec2(a, b) / 4095.0 * 2.0 - 1.0; vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y)); if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0); return normalize(n); }\n';
  const uni = (sh, src) => { sh.uniforms.tCarP = { value: src.P }; sh.uniforms.tCarC = { value: src.C }; sh.uniforms.uStride = { value: src.stride }; };
  const FPARS = 'varying vec3 vCC; varying float vMk; varying vec3 vTint;\n';
  function frag(sh, lit) { // finish per vertex: paint / gloss / chrome / satin / matte
    sh.fragmentShader = FPARS + sh.fragmentShader.replace('#include <color_fragment>', lit ? `
      vec3 kPnt = diffuseColor.rgb * vTint; float pk = step(0.87, vMk), gk = step(0.62, vMk) - pk, ck = step(0.37, vMk) - pk - gk, sk = step(0.12, vMk) - pk - gk - ck, mk0 = 1.0 - pk - gk - ck - sk;
      float burnt = step(kPnt.b + 0.005, kPnt.r) * step(max(kPnt.r, kPnt.g), 0.112);
      diffuseColor.rgb = vCC * mix(vec3(1.0 - 0.85 * burnt), pow(kPnt, vec3(1.55)), pk);` : 'diffuseColor.rgb *= vCC;');
    if (lit) sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor * pk + 0.07 * gk + 0.13 * ck + 0.36 * sk + 0.78 * mk0, 1.0, burnt);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = (metalnessFactor * pk + ck + 0.85 * sk) * (1.0 - burnt);').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= (pk + gk) * (1.0 - burnt);\n#endif');
  }
  G.CarGeo = {
    N: CLASSES.length, info: null,
    build() {
      const t0 = Date.now(), s = CLASSES.map(build); this.s = s; this.info = s.map((x) => x.info); this._of = {};
      this.tris = s.map((x) => ({ name: x.info.name, near: (x.body.p.length + x.glass.p.length + x.lights.p.length + 4 * x.wheel.p.length) / 9, body: x.body.p.length / 9, wheel: x.wheel.p.length / 9, far: (x.low.p.length + x.lowL.p.length) / 9 }));
      const o = {}; for (const k of PARTS) o[k] = pack(s.map((x) => x[k])); this.ms = Date.now() - t0; return o;
    },
    // instanced material that pulls its vertices from geometry g (lit = body/wheel finish logic, 'glass' = plain)
    hook(m, g, lit) {
      const src = g.userData.car; m.vertexColors = false; m.onBeforeCompile = (sh) => { uni(sh, src);
        sh.vertexShader = VPARS + sh.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = carN(texelFetch(tCarP, carUV(), 0).w);').replace('#include <begin_vertex>', 'vec3 transformed = texelFetch(tCarP, carUV(), 0).xyz;')
          .replace('#include <color_vertex>', '#include <color_vertex>\n{ vec4 cc = texelFetch(tCarC, carUV(), 0); vCC = LINC cc.rgb; vMk = cc.a; }\n#ifdef USE_INSTANCING_COLOR\nvTint = instanceColor;\n#else\nvTint = vec3(1.0);\n#endif'); frag(sh, lit); sh.vertexShader = sh.vertexShader.replace('LINC cc.rgb', lit ? 'pow(cc.rgb, vec3(1.55))' : 'cc.rgb'); };
      m.customProgramCacheKey = () => 'carPull' + (lit ? 1 : 0); m.userData.lit = lit; return m;
    },
    depth(g) { const src = g.userData.car, m = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }); m.onBeforeCompile = (sh) => { uni(sh, src); sh.vertexShader = VPARS.replace(/varying [^;]+;/g, '') + sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = texelFetch(tCarP, carUV(), 0).xyz;'); }; m.customProgramCacheKey = () => 'carPullD'; return m; },
    // plain geometry of one class for non-instanced copies (door animation, dents); use with solo()
    of(type, part) {
      const k = (type || 0) + part; if (this._of[k]) return this._of[k]; const b = this.s[type || 0][part], g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new T.BufferAttribute(b.n, 3)); g.setAttribute('aCC', new T.Float32BufferAttribute(b.c, 3)); g.setAttribute('aMk', new T.Float32BufferAttribute(b.m, 1)); return (this._of[k] = g);
    },
    soloHook(sh) { sh.vertexShader = 'attribute vec3 aCC; attribute float aMk; varying vec3 vCC; varying float vMk; varying vec3 vTint;\n' + sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvCC = pow(aCC, vec3(1.55)); vMk = aMk; vTint = vec3(1.0);'); frag(sh, true); },
    solo(m) { m.vertexColors = false; m.onBeforeCompile = this.soloHook; m.customProgramCacheKey = () => 'carSolo'; return m; },
  };
})();

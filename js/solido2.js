// starts solido.js after every builder has put its meshes in the scene
window.G.register(window.G.Sol.mod);

// Under a bridge: whoever is in the water (or on the bank) below the deck stands on what is really under him, not on the road above.
(function () {
  'use strict'; const G = window.G; G.baixoY = null;
  // every wooden bench drawn in a garden, a square or a yard can be sat on
  G.register({ name: 'assentos', init: () => { const B = G.Bancos, O = G.Obra; if (!B || !O) return; let n = 0; for (const l of O.lots) { const A = l.m['as' + l.flip]; if (!A || !A.length) continue; const c = Math.cos(l.a), s = Math.sin(l.a); for (const [u, y, v, h] of A) { B.add(l.x + u * c + v * s, l.y + y, l.z - u * s + v * c, h + l.a); n++; } } O.nAssentos = n; } });
  G.register({ name: 'pontosOnibus', init: () => { if (G.PedLife && G.PedLife.pontos) G.PedLife.pontos(); } });
  G.register({ name: 'sobPonte', init: () => {
    const sg = G.smoothGround, gr = G.ground, sw = G.isSidewalk; let lx = 1e9, lz = 1e9, lh = null, ly = 1e9;
    const vao = (x, z) => { // height under the deck when the asker is below it, else null
      const y = G.baixoY; if (y === null || G.sub) return null; if (x === lx && z === lz && Math.abs(y - ly) < 0.3) return lh; lx = x; lz = z; ly = y; lh = null;
      { const t = G.terrain(x, z); if (t < G.WL - 0.2) { const h = sg(x, z); if (h - t > 2.4 && y < h - 1.9) return (lh = t); } } /* piers and docks */ const r = G.roadAt(x, z); if (!r || r.d > r.o.w / 2 + (r.o.sw || 0) + 1.2) return null; const t = G.terrain(x, z); if (r.h - t > 2.4 && y < r.h - 1.9) lh = t; return lh; };
    G.sobPonte = vao;
    G.smoothGround = (x, z) => { const v = G.baixoY === null ? null : vao(x, z); return v === null ? sg(x, z) : v; };
    G.ground = (x, z) => { const v = G.baixoY === null ? null : vao(x, z); return v === null ? gr(x, z) : v; };
    G.isSidewalk = (x, z) => (G.baixoY !== null && vao(x, z) !== null ? false : sw(x, z));
  } });
})();

// The pavement is cut into 320 m pieces and each piece keeps its small parts (kerb faces, corner patches, strips) at the end of the index:
// far away only the slabs are drawn.
(function () {
  'use strict'; const G = window.G, T = G.T, L = []; let acc = 0;
  G.register({ name: 'passeioLeve', init: () => {
    const alvo = []; G.scene.traverse((o) => { if (o.isMesh && o.name === 'rua_walk' && o.geometry.index) alvo.push(o); });
    for (const o of alvo) { const g = o.geometry, P = g.attributes.position.array, U = g.attributes.uv.array, N = g.attributes.normal.array, I = g.index.array, C = new Map();
      for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, x = (P[a] + P[b] + P[c]) / 3, z = (P[a + 2] + P[b + 2] + P[c + 2]) / 3, ux = P[b] - P[a], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vz = P[c + 2] - P[a + 2], ar = Math.abs(ux * vz - uz * vx) / 2; if (ar < 1e-5 && N[a + 1] > 0.5) continue; const k = Math.floor(x / 320) + ',' + Math.floor(z / 320); let q = C.get(k); if (!q) C.set(k, (q = { p: [], u: [], n: [], m: new Map(), g: [], d: [] })); const D = N[a + 1] < 0.5 || ar < 1.1 ? q.d : q.g; for (let e = 0; e < 3; e++) { const i = I[t + e]; let j = q.m.get(i); if (j === undefined) { j = q.p.length / 3; q.m.set(i, j); q.p.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); q.u.push(U[i * 2], U[i * 2 + 1]); q.n.push(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); } D.push(j); } }
      for (const q of C.values()) { const n = new T.BufferGeometry(); n.setAttribute('position', new T.Float32BufferAttribute(q.p, 3)); n.setAttribute('uv', new T.Float32BufferAttribute(q.u, 2)); n.setAttribute('normal', new T.Float32BufferAttribute(q.n, 3)); const id = q.g.concat(q.d); n.setIndex(q.p.length / 3 > 65535 ? new T.Uint32BufferAttribute(id, 1) : new T.Uint16BufferAttribute(id, 1)); n.computeBoundingSphere(); const m = new T.Mesh(n, o.material); m.name = 'rua_walk'; m.receiveShadow = true; m.matrixAutoUpdate = false; G.scene.add(m); G.noReflect.push(m); L.push({ m, x: n.boundingSphere.center.x, z: n.boundingSphere.center.z, r: n.boundingSphere.radius, g: q.g.length, t: id.length, on: true }); }
      G.scene.remove(o); const i = G.noReflect.indexOf(o); if (i >= 0) G.noReflect.splice(i, 1); g.dispose(); }
    if (G.World.passeio) G.World.passeio.malhas = []; /* the raw lists are not needed any more */
  }, update: (dt) => { if ((acc += dt) < 0.3) return; acc = 0; const c = G.camera.position, lim = 700 + Math.max(0, c.y - 25) * 9; for (const q of L) { const d = Math.hypot(q.x - c.x, q.z - c.z), R = Math.min(q.r, 226), on = d < R + 90; q.m.visible = d < R + lim; /* a pavement 700 m away is thinner than a pixel; from the air it is kept further */ if (on !== q.on) { q.on = on; q.m.geometry.setDrawRange(0, on ? q.t : q.g); } } } });
})();

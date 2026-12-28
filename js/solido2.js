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

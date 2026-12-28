// ============================================================================
// SOLMAR CITY — serra.js (owner: lead)
// Serra highway (winding asphalt ribbon with guardrails and reflector posts) from
// the west edge of the city up to "Vila da Serra": colourful hillside houses with
// pitched roofs, a little church, pine trees and a lookout over the city and sea.
// ============================================================================
(function () {
  const G = window.G, T = G.T;
  G.register({
    name: 'serra', label: 'Abrindo a estrada da serra…',
    async init() {
      const scene = G.scene, R = G.R, M = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3(), s = new T.Vector3(), c = new T.Color();
      // ---------------- road ribbon along a smooth curve
      const curve = new T.CatmullRomCurve3(G.ROAD.map(([x, z]) => new T.Vector3(x, 0, z)), false, 'centripetal');
      const L = curve.getLength(), N = Math.ceil(L / 3), W = 12;
      const pos = [], uv = [], idx = [], rails = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N, p = curve.getPointAt(t), d = curve.getTangentAt(t), nx = -d.z, nz = d.x, nl = Math.hypot(nx, nz);
        const ux = nx / nl, uz = nz / nl;
        for (const side of [-1, 1]) { const x = p.x + ux * side * W / 2, z = p.z + uz * side * W / 2; pos.push(x, G.terrain(x, z) + 0.12, z); uv.push(side < 0 ? 0 : 1, (t * L) / 32); }
        if (i % 4 === 0 && i > 8) for (const side of [-1, 1]) { const x = p.x + ux * side * (W / 2 + 0.8), z = p.z + uz * side * (W / 2 + 0.8); rails.push([x, G.terrain(x, z), z, Math.atan2(d.x, d.z)]); }
        if (i < N) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      }
      const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); rg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); rg.setIndex(idx); rg.computeVertexNormals();
      if (rg.attributes.normal.getY(0) < 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } rg.setIndex(idx); rg.computeVertexNormals(); } // make the ribbon face up
      const tc = G.cv(128, 512), g = tc.getContext('2d'); g.fillStyle = '#3c3d40'; g.fillRect(0, 0, 128, 512);
      for (let i = 0; i < 4000; i++) { const k = 40 + Math.random() * 40; g.fillStyle = `rgb(${k},${k},${k + 3})`; g.fillRect(Math.random() * 128, Math.random() * 512, 2, 2); }
      g.fillStyle = '#ecebe4'; g.fillRect(4, 0, 4, 512); g.fillRect(120, 0, 4, 512); g.fillStyle = '#f2c230'; for (let y = 0; y < 512; y += 128) g.fillRect(62, y, 4, 72);
      const road = new T.Mesh(rg, new T.MeshStandardMaterial({ map: G.tex(tc), roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
      road.receiveShadow = true; scene.add(road);
      // guardrail posts + a continuous rail strip as instanced short segments
      const post = new T.BoxGeometry(0.14, 0.9, 0.14); post.translate(0, 0.45, 0);
      const beam = new T.BoxGeometry(0.06, 0.3, 12.3); beam.translate(0, 0.7, 0);
      const steel = new T.MeshStandardMaterial({ color: 0xc9ced3, roughness: 0.35, metalness: 0.8 });
      const ip = new T.InstancedMesh(G.merge([post, beam]), steel, rails.length);
      rails.forEach(([x, y, z, r], n) => { M.makeRotationY(r).setPosition(x, y, z); ip.setMatrixAt(n, M); });
      ip.castShadow = true; scene.add(ip); G.noReflect.push(ip);

      // ---------------- Vila da Serra
      const V = G.VILLAGE, vh = G.villageH, houses = [];
      for (let n = 0; n < 22; n++) {
        const a = (n / 22) * Math.PI * 2 + R() * 0.2, r = 30 + R() * 34, x = V.x + Math.cos(a) * r, z = V.z + Math.sin(a) * r;
        if (Math.abs(a - Math.PI * 0.05) < 0.35) continue; // keep the lookout side (towards the city, +x) open
        const w = 7 + R() * 4, d = 7 + R() * 5, h = 3.4 + (R() < 0.4 ? 3.2 : 0);
        houses.push([x, z, w, d, h, Math.atan2(V.x - x, V.z - z)]);
      }
      const wallGeo = new T.BoxGeometry(1, 1, 1); wallGeo.translate(0, 0.5, 0);
      const roofGeo = new T.ConeGeometry(0.75, 0.5, 4, 1); roofGeo.rotateY(Math.PI / 4); roofGeo.translate(0, 0.25, 0);
      const wallM = new T.MeshStandardMaterial({ roughness: 0.85 }), roofM = new T.MeshStandardMaterial({ color: 0xa3462b, roughness: 0.8 });
      const walls = new T.InstancedMesh(wallGeo, wallM, houses.length), roofs = new T.InstancedMesh(roofGeo, roofM, houses.length);
      const cols = ['#f4d35e', '#f6a6a6', '#9ad1d4', '#ffffff', '#c6e2a9', '#f7c59f', '#b8b8ff', '#ffd6a5'];
      houses.forEach(([x, z, w, d, h, r], n) => {
        const y = G.terrain(x, z) - 0.3;
        q.setFromAxisAngle(v.set(0, 1, 0), r); M.compose(v.set(x, y, z), q, s.set(w, h + 0.3, d)); walls.setMatrixAt(n, M); walls.setColorAt(n, c.set(G.pick(cols)));
        M.compose(v.set(x, y + h + 0.3, z), q, s.set(w * 1.2, 2.4, d * 1.2)); roofs.setMatrixAt(n, M);
        const e = Math.max(w, d) / 2; G.addCol(x - e * 0.8, x + e * 0.8, z - e * 0.8, z + e * 0.8, y + h + 3);
      });
      walls.castShadow = roofs.castShadow = walls.receiveShadow = true; scene.add(walls, roofs);
      // windows + doors as small dark quads on the front of each house
      const winG = []; houses.forEach(([x, z, w, d, h, r]) => { const y = G.terrain(x, z); for (const [ox, oy, ww, hh] of [[0, 1.0, 1.1, 2.0], [-w * 0.3, 1.6, 1.2, 1.1], [w * 0.3, 1.6, 1.2, 1.1]]) { const p = new T.PlaneGeometry(ww, hh); p.translate(ox, oy, d / 2 + 0.02); p.rotateY(r); p.translate(x, y, z); winG.push(p); } });
      const winM = new T.MeshStandardMaterial({ color: 0x1d2a33, roughness: 0.2, metalness: 0.5, emissive: 0xffb860, emissiveIntensity: 0 });
      scene.add(new T.Mesh(G.merge(winG), winM)); this.winM = winM;
      // little church facing the lookout
      { const x = V.x - 40, z = V.z, y = G.terrain(x, z) - 0.3, gg = [];
        const nave = new T.BoxGeometry(10, 7, 16); nave.translate(0, 3.5, 0); gg.push(nave);
        const tower = new T.BoxGeometry(4, 16, 4); tower.translate(0, 8, 9); gg.push(tower);
        const ch = new T.Mesh(G.merge(gg), new T.MeshStandardMaterial({ color: 0xf5f2ea, roughness: 0.8 })); ch.position.set(x, y, z); ch.rotation.y = Math.PI / 2; ch.castShadow = true; scene.add(ch);
        const rf = new T.Mesh(new T.ConeGeometry(3.4, 4, 4), roofM); rf.rotation.y = Math.PI / 4; rf.position.set(x + 9, y + 18, z); scene.add(rf);
        const nr = new T.ConeGeometry(8.5, 3.2, 4, 1); nr.rotateY(Math.PI / 4); const nm = new T.Mesh(nr, roofM); nm.scale.set(0.85, 1, 1.35); nm.position.set(x, y + 8.6, z); scene.add(nm);
        G.addCol(x - 8, x + 11, z - 5.5, z + 5.5, y + 20); }
      // lookout deck with railing towards the city
      { const x = V.x + 58, z = V.z - 6, y = G.terrain(x, z);
        const deck = new T.Mesh(new T.BoxGeometry(14, 0.4, 20), new T.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 0.8 })); deck.position.set(x, y + 0.2, z); deck.receiveShadow = true; scene.add(deck);
        const rl = []; for (let k = -9; k <= 9; k += 1.5) { const p = new T.BoxGeometry(0.1, 1.1, 0.1); p.translate(x + 7, y + 0.95, z + k); rl.push(p); } const top = new T.BoxGeometry(0.12, 0.1, 20); top.translate(x + 7, y + 1.5, z); rl.push(top);
        scene.add(new T.Mesh(G.merge(rl), steel));
        G.heightFns.push((px, pz) => (Math.abs(px - x) < 7 && Math.abs(pz - z) < 10 ? y + 0.4 : -Infinity));
        G.addCol(x + 6.8, x + 7.4, z - 10, z + 10, y + 1.6, false); }
      // pines on the hills around the road and the village
      const pines = [];
      for (let n = 0; n < 700; n++) {
        const x = -760 - R() * 1000, z = -300 + R() * 700, r = G.roadInfo(x, z);
        if (r.d < 14 || Math.hypot(x - V.x, z - V.z) < 85 || G.terrain(x, z) < 4) continue;
        pines.push([x, G.terrain(x, z), z, 0.7 + R() * 0.8]);
      }
      const trunk = new T.CylinderGeometry(0.2, 0.32, 3, 6); trunk.translate(0, 1.5, 0); G.colorize(trunk, '#4a3626');
      const c1 = new T.ConeGeometry(2.6, 5, 8); c1.translate(0, 5, 0); G.colorize(c1, '#2f5a32');
      const c2 = new T.ConeGeometry(2.0, 4, 8); c2.translate(0, 7.4, 0); G.colorize(c2, '#36663a');
      const c3 = new T.ConeGeometry(1.3, 3, 8); c3.translate(0, 9.4, 0); G.colorize(c3, '#3d7040');
      const pm = new T.InstancedMesh(G.merge([trunk, c1, c2, c3]), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), pines.length);
      pines.forEach(([x, y, z, k], n) => { q.setFromAxisAngle(v.set(0, 1, 0), R() * 6.28); M.compose(v.set(x, y - 0.2, z), q, s.set(k, k * (0.9 + R() * 0.3), k)); pm.setMatrixAt(n, M); pm.setColorAt(n, c.setHSL(0.3, 0.2 + R() * 0.2, 0.7 + R() * 0.3)); });
      pm.castShadow = true; scene.add(pm);
      // a few cars parked in the village square
      if (G.Veh) G.serraSpawn = [V.x + 20, V.z + 18];
    },
    onTime(p) { if (this.winM) this.winM.emissiveIntensity = p.night * 1.4; },
  });
})();

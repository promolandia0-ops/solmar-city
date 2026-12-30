// ============================================================================
// SOLMAR CITY — perf.js  (owner: Agent 1)
// Dynamic resolution + load shedding, driven by G.frameMs (smoothed frame time).
//  * G.dynScale in [G.minScale, 1] (never below — no "480p"), applied with G.setPR().
//  * Hysteresis: drop fast when slow (≥1 s over budget), raise slowly (≥3 s comfortably fast).
//  * G.perfLevel 0..4: extra shedding when already at min resolution (fewer peds/crowd,
//    fewer ped shadows, water reflection every 2nd frame). Restored when there is headroom.
// Sets G.perfOwned = true so game.js can skip its own fallback controller.
// ============================================================================
(function () {
  const G = window.G, T = G.T;
  const QS = new URLSearchParams(location.search);
  G.perfOwned = true;
  G.perfLevel = 0;
  let slowT = 0, fastT = 0, cool = 0, avg = 16.7, best = 16.7, age = 0, hold = 0, heat = 0, wait = 4, lastUp = 1e3;
  const KEY = 'solmar_perf3', LOD = [1, 0.88, 0.76, 0.64, 0.54], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // 1: no MSAA, water mirror less often · 2: shorter grass/trees, bloom every 3rd frame, 1024 shadow · 3: shadows every 4th frame, mirror frozen · 4: no bloom
  // every level also pulls the draw distance in a little (G.lodK)
  function level(n) { G.perfLevel = n; G.lodK = LOD[n]; const q = G.curQ || {}; G.reflectEvery = Math.max(q.refl || 1, [1, 4, 8, 60, 1e9][n]); const sh = n >= 2 ? Math.min(1024, q.sh || 1024) : q.sh; if (sh && G.sun.shadow.mapSize.x !== sh) { G.sun.shadow.mapSize.set(sh, sh); if (G.sun.shadow.map) { G.sun.shadow.map.dispose(); G.sun.shadow.map = null; } } store(); }
  const store = () => { try { if (G.CFG && G.CFG.auto && !G.benching) localStorage.setItem(KEY, JSON.stringify([G.perfLevel, +G.dynScale.toFixed(2)])); } catch (e) {} };
  const scale = (x) => { G.dynScale = x; G.setPR(); };
  let started = false, trial = null, noRes = 0; G.perfSet = level; G.lodK = 1; setInterval(() => { if (started) store(); }, 15000);
  // ---------------------------------------------------------------- heat
  // the phone itself says how hot it is (Android thermal service, SolmarApp.calor): quality only goes up while it is cool, and comes down before it chokes
  let calor = 0, frio = 0, sensor = false; const TETO = [[0, 0.9], [1, 0.8], [2, 0.7], [3, 0.6]], teto = () => (sensor ? TETO[calor] : calor ? TETO[calor] : [1, 0.85]);
  G.lerCalor = () => { let st = -1, h = NaN; try { const A = window.SolmarApp; if (A && A.calor) [st, h] = String(A.calor()).split(',').map(Number); } catch (e) {} if (!(st >= 0) && !(h > 0)) return; sensor = true; const n = st >= 3 || h >= 0.97 ? 3 : st >= 2 || h >= 0.88 ? 2 : st >= 1 || h >= 0.76 ? 1 : 0;
    if (n >= calor) { frio = 0; calor = n; } else if ((frio += 5) >= 40) { frio = 0; calor--; } G.calor = calor; G.calorTx = st + ' ' + (h > 0 ? h.toFixed(2) : '-'); const c = calor >= 3 && !!(G.CFG && G.CFG.auto); if (c !== !!G.cap30) { G.cap30 = c; if (c && G.toast) G.toast('Celular muito quente: deixei o jogo mais leve', 3.5); } };
  setInterval(() => { if (!document.hidden) G.lerCalor(); }, 5000);
  // the level that held 60 last time is used from the first frame; a phone seen for the first time starts in the middle and climbs if there is room
  function abre() { if (!G.setPR || !G.CFG || !G.CFG.auto) return; let o = null; try { o = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {} const mob = G.isTouch || /Android|iPhone|iPad/i.test(navigator.userAgent); if (!o && !mob) return; if (!o) o = [1, 0.8]; scale(clamp(+o[1] || 0.8, 0.5, 1)); level(clamp(o[0] | 0, 0, 4)); }
  G.register({
    name: 'perf', label: 'Ajustando o desempenho…',
    init() { if (!QS.get('shot')) abre(); monta(); },
    update(dt) {
      if (QS.get('shot') || !G.setPR || !G.frameMs || G.benching) return; if (!started) { started = true; cool = 2.5; }
      cool -= dt; noRes = Math.max(0, noRes - dt);
      const ms = G.frameMs, k = (G.CFG && G.CFG.fps30) || G.cap30 ? 2.02 : 1; if (G.CFG && !G.CFG.auto) { if (G.dynScale !== 1) scale(1); if (G.perfLevel) level(0); return; }
      if (ms > 19.5 * k) { slowT += dt; fastT = 0; } else if (ms < 17.4 * k) { fastT += dt; slowT = Math.max(0, slowT - dt); } else { slowT = Math.max(0, slowT - dt * 0.5); fastT = 0; }
      // heat: the 12 s average creeping up over minutes means the phone is throttling → give up a little resolution
      // before it starts to stutter, and wait longer before asking for it back
      avg += (ms - avg) * Math.min(1, dt / 12); age += dt; best += (avg - best) * (avg < best ? 1 : Math.min(1, dt / 400)); hold = Math.max(0, hold - dt); lastUp += dt;
      const tt = teto(); if (G.perfLevel < tt[0]) { level(tt[0]); cool = Math.max(cool, 1.5); } if (G.dynScale > tt[1] + 1e-3) { scale(tt[1]); cool = Math.max(cool, 1.5); }
      if (cool > 0) return;
      const lv = G.perfLevel, min = lv < 3 ? 0.6 : G.minScale || 0.5;
      // did the last resolution cut pay off? if not, the frame is held up by geometry or the CPU: give the pixels back and cut objects instead
      if (trial) { const t = trial; trial = null; if (ms > 19.5 * k && ms > t.ms * 0.9) { noRes = 45; scale(t.s); } }
      if (age > 60 && avg > best * 1.05 && avg > 17 * k && slowT <= 1 && G.dynScale > min + 1e-3) { heat = Math.min(3, heat + 1); hold = 45 * heat; cool = 12; best = avg; scale(Math.max(min, G.dynScale - 0.05)); return; }
      if (slowT > (ms > 27 * k ? 0.35 : 1)) {
        slowT = 0; cool = 0.9; if (lastUp < 12) wait = Math.min(120, wait * 2); hold = Math.max(hold, wait); lastUp = 1e3; // raised too early last time: wait longer (no up-down pumping)
        const cpu = G.jsMs > ms * 0.6, can = G.dynScale > min + 1e-3;
        if (can && !cpu && !noRes) { trial = { ms, s: G.dynScale }; scale(clamp(G.dynScale * Math.max(0.75, Math.sqrt(16.5 * k / ms)), min, G.dynScale - 0.05)); } // straight to the size that should fit, not step by step
        else if (lv < 4) level(ms > 30 * k ? Math.min(4, lv + 2) : lv + 1); else if (G.dynScale > 0.5 + 1e-3) scale(Math.max(0.5, G.dynScale - 0.1));
      } else if (fastT > 4 && hold <= 0) {
        fastT = 0; cool = 2.5; lastUp = 0;
        if (G.dynScale < Math.min(tt[1], lv ? 0.85 : 1) - 1e-3) scale(Math.min(tt[1], G.dynScale + 0.05)); else if (lv > tt[0]) level(lv - 1); else { lastUp = 1e3; wait = Math.max(4, wait * 0.8); heat = Math.max(0, heat - 0.02); }
      }
    },
  });

  // ================================================================ lighter geometry
  // G.enxuga(g, lod): loose triangles → indexed (quads 6 → 4 vertices); with lod the triangles go from big to small, so far away
  // only the first ones are drawn (userData.lodN[i] = how many indices have side ≥ 2^((5 - i) / 2) m)
  const SZ = [5.6, 4, 2.8, 2, 1.4, 1, 0.7, 0.5, 0.35, 0.25, 0.18, 0.12];
  G.enxuga = (g, lod) => {
    if (!g.attributes.position || (g.index && !lod) || g.userData.lodN || (g.groups && g.groups.length)) return g; const P0 = g.attributes.position; if (P0.isInterleavedBufferAttribute) return g; const n = g.index ? g.index.count : P0.count; let ix;
    if (g.index) ix = Uint32Array.from(g.index.array);
    else {
      const names = Object.keys(g.attributes).filter((k) => !g.attributes[k].isInstancedBufferAttribute); if (names.some((k) => g.attributes[k].isInterleavedBufferAttribute || g.attributes[k].count !== n || g.attributes[k].usage !== T.StaticDrawUsage)) return g;
      const A = names.map((k) => [g.attributes[k].array, g.attributes[k].itemSize]), p = P0.array, src = new Uint32Array(n); ix = new Uint32Array(n); let u = 0;
      const same = (a, b) => { for (let j = 0; j < A.length; j++) { const d = A[j][0], z = A[j][1]; for (let q = 0; q < z; q++) if (d[a * z + q] !== d[b * z + q]) return false; } return true; };
      for (let i = 0; i < n; i++) { let f = -1; for (let w = u - 1, e = Math.max(0, u - 12); w >= e; w--) { const s = src[w]; if (p[s * 3] === p[i * 3] && p[s * 3 + 1] === p[i * 3 + 1] && p[s * 3 + 2] === p[i * 3 + 2] && same(s, i)) { f = w; break; } } if (f < 0) { src[u] = i; f = u++; } ix[i] = f; }
      for (const k of names) { const o = g.attributes[k], z = o.itemSize, d = new o.array.constructor(u * z); for (let i = 0; i < u; i++) { const s = src[i] * z, t = i * z; for (let q = 0; q < z; q++) d[t + q] = o.array[s + q]; } g.setAttribute(k, new T.BufferAttribute(d, z, o.normalized)); }
    }
    if (lod) {
      const p = g.attributes.position.array, nt = (n / 3) | 0, bk = new Uint8Array(nt), cnt = new Uint32Array(SZ.length + 1);
      for (let i = 0; i < nt; i++) { const a = ix[i * 3] * 3, b = ix[i * 3 + 1] * 3, c = ix[i * 3 + 2] * 3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], X = p[c] - p[a], Y = p[c + 1] - p[a + 1], Z = p[c + 2] - p[a + 2], s = Math.pow((y * Z - z * Y) ** 2 + (z * X - x * Z) ** 2 + (x * Y - y * X) ** 2, 0.25); let q = 0; while (q < SZ.length && s < SZ[q]) q++; bk[i] = q; cnt[q]++; }
      const at = new Uint32Array(cnt.length), N = []; let s = 0; for (let q = 0; q < cnt.length; q++) { at[q] = s; s += cnt[q]; N.push(s * 3); } const o = new Uint32Array(n); for (let i = 0; i < nt; i++) { const t = at[bk[i]]++ * 3; o[t] = ix[i * 3]; o[t + 1] = ix[i * 3 + 1]; o[t + 2] = ix[i * 3 + 2]; } ix = o; g.userData.lodN = N;
    }
    g.setIndex(new T.BufferAttribute(g.attributes.position.count < 65536 ? Uint16Array.from(ix) : ix, 1)); return g;
  };
  // smallest triangle worth drawing at d metres: about half a pixel. What is already drawn only goes away well past the limit, so nothing blinks on the border
  const corte = (g, d) => { const N = g.userData.lodN; if (!N) return; const m = d / (780 * (G.lodK || 1)), n = (x) => { let q = 0; while (q < SZ.length && SZ[q] > x) q++; return q; }; let q = n(m); const a = g.userData.cq; if (a !== undefined && q < a) q = Math.min(a, n(m / 1.3)); g.userData.cq = q; const c = N[Math.min(q + 1, N.length - 1)]; if (g.drawRange.count !== c) g.setDrawRange(0, c); }; G.corte = corte;
  // hoses and nozzles of the petrol stations: small things, only drawn when some station is close
  let miudos = null; const vePerto = (p) => { miudos = miudos && miudos.length ? miudos : G.scene.children.filter((o) => o.isInstancedMesh && /^(mangueiras|bicos)$/.test(o.name)); for (const m of miudos) { const M = m.instanceMatrix.array; let on = false; for (let i = 0; i < m.count && !on; i++) on = Math.abs(M[i * 16 + 12] - p.x) + Math.abs(M[i * 16 + 14] - p.z) < 190; m.visible = on; } };

  // ================================================================ what is behind the camera is not sent to the GPU
  // cone for the big instanced sets of game.js (flat test, wide margin); giro = how far the view turned since the last pass
  const CN = { x: 0, z: 0, k: -2 }, dir = new T.Vector3(); let ax = 0, az = 0;
  G.coneUpdate = () => { const c = G.camera, h = Math.atan(Math.tan(c.fov * 0.00873) * c.aspect); c.updateMatrixWorld(); c.getWorldDirection(dir); const l = Math.hypot(dir.x, dir.z); CN.k = l < 0.75 ? -2 : Math.cos(Math.min(3.1, h + 0.42)); CN.x = dir.x; CN.z = dir.z; if (l >= 0.75) { CN.x /= l; CN.z /= l; } G.cone = CN; const g = ax * CN.x + az * CN.z; if (g > 0.996) return 0; ax = CN.x; az = CN.z; return g < 0.8 ? 2 : 1; };
  const cone = [], fr = new T.Frustum(), pm = new T.Matrix4(), sph = new T.Sphere(), pesados = [], bx = new T.Box3(); let tick = 0;
  // visible instances to the front of the buffers; the shadow pass still gets the whole set
  function parte(m) {
    const n = (m.userData.full = m.count); if (!n || !m.visible) return; const g = m.geometry, M = m.instanceMatrix.array; if (!g.boundingSphere) g.computeBoundingSphere(); const bs = g.boundingSphere, cp = G.camera.position, r = bs.radius; let v = 0, moved = false, near = 1e9;
    const ver = m.instanceMatrix.version; const V = m.userData.vis || (m.userData.vis = { o: new Uint8Array(m.instanceMatrix.count), v: 0, ver: -1, n: 0 }); const novo = V.ver !== ver || V.n !== n;
    for (let i = 0; i < n; i++) {
      const o = i * 16, was = !novo && i < V.v, s = Math.max(Math.hypot(M[o], M[o + 1], M[o + 2]), Math.hypot(M[o + 4], M[o + 5], M[o + 6])), c = bs.center; sph.center.set(M[o] * c.x + M[o + 4] * c.y + M[o + 8] * c.z + M[o + 12], M[o + 1] * c.x + M[o + 5] * c.y + M[o + 9] * c.z + M[o + 13], M[o + 2] * c.x + M[o + 6] * c.y + M[o + 10] * c.z + M[o + 14]); sph.radius = r * s + (G.Flora?.meshes?.has(m) ? 6 : was ? 5 : 1.5);
      if (V.o[i] = fr.intersectsSphere(sph) ? 1 : 0) v++; near = Math.min(near, Math.hypot(sph.center.x - cp.x, sph.center.y - cp.y, sph.center.z - cp.z) - r * s); // nearest of all, not of the visible ones: turning the camera must not change the detail of the houses that stay in view
    }
    let i = 0, j = n - 1; const L = m.userData.vl || (m.userData.vl = [m.instanceMatrix, m.instanceColor, ...Object.values(g.attributes).filter((a) => a.isInstancedBufferAttribute)].filter(Boolean));
    while (true) { while (i < j && V.o[i]) i++; while (i < j && !V.o[j]) j--; if (i >= j) break; for (const A of L) { const z = A.itemSize, D = A.array; for (let q = 0; q < z; q++) { const t = D[i * z + q]; D[i * z + q] = D[j * z + q]; D[j * z + q] = t; } } V.o[i] = 1; V.o[j] = 0; moved = true; }
    if (moved) for (const A of L) { A.updateRange.offset = 0; A.updateRange.count = n * A.itemSize; A.needsUpdate = true; }
    V.ver = m.instanceMatrix.version; V.v = v; V.n = n; m.userData.nv = v; m.count = v; if (g.userData.lodN) corte(g, Math.max(0, near)); if (!v) m.count = 0;
  }
  function monta() {
    const R = G.renderer, S = G.scene, rr = R.render, sm = R.shadowMap, sr = sm.render; let dentro = false;
    sm.render = function (l, s, c) { if (!dentro || (!sm.autoUpdate && !sm.needsUpdate)) return sr.call(sm, l, s, c); for (const m of cone) if (m.castShadow) m.count = m.userData.full || 0; try { return sr.call(sm, l, s, c); } finally { for (const m of cone) if (m.castShadow) m.count = m.userData.nv || 0; } };
    R.render = function (s, c) {
      if (s !== S || c !== G.camera || dentro || G.semCone) return rr.call(R, s, c); dentro = true;
      try {
        c.updateMatrixWorld(); fr.setFromProjectionMatrix(pm.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
        if (tick++ % 40 === 0) { cone.length = 0; for (const o of S.children) if (o.isInstancedMesh && /^(obra_|planta)/.test(o.name)) cone.push(o); }
        if (tick % 12 === 1) { const p = c.position, d = G.landSD ? G.landSD(p.x, p.z) : 0; G.reflectFar = d > 220 && p.y < 60 ? 30 : d > 120 && p.y < 60 ? 6 : 1; } // far inland the sea is a sliver on the horizon
        if (tick % 12 === 1) for (const m of pesados) { if (!m.visible) continue; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); corte(m.geometry, bx.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld).distanceToPoint(c.position)); }
        if (tick % 24 === 5) vePerto(c.position);
        for (const m of cone) { m.userData.full = m.count; m.userData.nv = m.count; parte(m); }
        return rr.call(R, s, c);
      } finally { for (const m of cone) m.count = m.userData.full; dentro = false; }
    };
    // hidden people, animals and vehicles (thousands of bones) refresh their matrices one frame in eight; what shows is always up to date
    let f = 0; const um = S.updateMatrixWorld; S.updateMatrixWorld = function (force) { if (force || G.semCone) return um.call(S, force); f++; if (S.matrixAutoUpdate) S.updateMatrix(); S.matrixWorld.copy(S.matrix); S.matrixWorldNeedsUpdate = false; const L = S.children; for (let i = 0; i < L.length; i++) { const o = L[i]; if (o.visible || (i + f) % 8 === 0) o.updateMatrixWorld(true); } };
    // front to back by kind: people and cars, near buildings, the rest, streets, terrain, and the sky last (it only fills what is left)
    const bk = (o) => { const u = o.userData; if (u._bk !== undefined) return u._bk; const nm = o.name || (o.parent && o.parent.name) || ''; return (u._bk = o === G.sky ? 9 : o === G.water ? 8 : /^terrain/.test(nm) ? 7 : /^(rua_|calcadao)/.test(nm) ? 6 : /^obraLonge/.test(nm) ? 5 : /^planta|grama|capim/.test(nm) ? 4 : /^obra_/.test(nm) ? 2 : o.isSkinnedMesh ? 1 : 3); };
    if (R.setOpaqueSort) R.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || bk(a.object) - bk(b.object) || a.material.id - b.material.id || a.z - b.z || a.id - b.id);
    // after every module has built its things and before the first upload to the GPU
    const wt = G.warmTarget; G.warmTarget = () => { const t0 = performance.now(); let a = 0, b = 0; S.traverse((o) => {
      if (!o.isMesh || o.isSkinnedMesh || Array.isArray(o.material) || o.geometry.userData.lodN) return; const g = o.geometry, n = g.index ? g.index.count : g.attributes.position ? g.attributes.position.count : 0; if (/^planta/.test(o.name)) { a += n; G.enxuga(g); b += g.attributes.position.count; return; }
      if (o.isInstancedMesh || n < 9000 || g.index || !o.frustumCulled || /^(rua_|calcadao|viela|terrain)/.test(o.name) || (o.parent && o.parent.name === 'terrainTiles') || o.material.transparent || g.drawRange.count !== Infinity || g.morphAttributes.position) return;
      a += n; G.enxuga(g, 1); b += g.attributes.position.count; if (g.userData.lodN) pesados.push(o); }); S.traverse((o) => { if (o.name === 'obraLonge' && o.geometry.userData.lodN) pesados.push(o); }); G.perfInfo = { antes: a, depois: b, ms: Math.round(performance.now() - t0), pesados: pesados.length }; if (wt) wt(); };
  }
  // ---------------------------------------------------------------- "Teste de desempenho": switches one thing off at a time and shows the milliseconds
  const cats = { plantas: (o) => G.Flora && G.Flora.meshes && G.Flora.meshes.has(o), pessoas: (o) => o.isSkinnedMesh, carros: (o) => G.Veh && G.Veh.rm && Object.values(G.Veh.rm()).includes(o), casas: (o) => G.Obra && G.Obra.mats && (o.material === G.Obra.mats.i || o.material === G.Obra.mats.s) };
  G.bench = async () => {
    if (G.benching || G.paused) return; G.benching = true; const el = document.createElement('div'); el.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:95;background:rgba(6,10,16,.9);color:#fff;font:600 17px "Barlow Condensed",system-ui;padding:14px 20px;border-radius:12px;min-width:300px;white-space:pre;line-height:1.35'; document.body.appendChild(el);
    const s0 = G.dynScale, l0 = G.perfLevel, out = [], wait = (t) => new Promise((r) => setTimeout(r, t)), R = G.renderer; G.dynScale = 0.85; level(0); G.setPR();
    const run = async (name, on, off) => { on && on(); await wait(1300); const L = []; const t0 = performance.now(); let js = 0, n = 0; while (performance.now() - t0 < 1800) { await new Promise((r) => requestAnimationFrame(r)); L.push(G.rawMs); js += G.jsMs; n++; } L.sort((a, b) => a - b); const m = L[L.length >> 1]; out.push([name, m, js / n]); off && off(); el.textContent = 'TESTE DE DESEMPENHO (não mexe)\n' + out.map((o) => o[0].padEnd(22) + o[1].toFixed(1) + ' ms · js ' + o[2].toFixed(1)).join('\n'); };
    const cat = (k) => { const L = []; return [() => G.scene.traverse((o) => { if (o.isMesh && cats[k](o)) { L.push([o, o.layers.mask]); o.layers.set(7); } }), () => L.forEach(([o, m]) => (o.layers.mask = m))]; };
    try {
      await run('Normal'); await run('Metade da resolução', () => { G.dynScale = 0.42; G.setPR(); }, () => { G.dynScale = 0.85; G.setPR(); }); await run('Sem suavizar bordas', () => (G.msaaOff = 1), () => (G.msaaOff = 0)); await run('Sem efeitos de luz', () => (G.noPost = true), () => (G.noPost = false));
      await run('Sem reflexo da água', () => (G.reflectEvery = 1e9), () => level(0)); const am = G.noShadowPass; await run('Sem sombra nova', () => (G.noShadowPass = 1), () => (G.noShadowPass = am)); for (const k in cats) { const [a, b] = cat(k); await run('Sem ' + k, a, b); }
    } catch (e) { console.error(e); }
    const c = document.createElement('canvas'), g = c.getContext('webgl'), x = g && g.getExtension('WEBGL_debug_renderer_info'); el.textContent += '\n' + (x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : '') + ' · ' + R.domElement.width + '×' + R.domElement.height + '\n\nTIRA UM PRINT E ME MANDA · toque pra fechar'; G.dynScale = s0; level(l0); G.setPR(); G.benching = false; el.onclick = () => el.remove();
  };
})();

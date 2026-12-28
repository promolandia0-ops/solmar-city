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
  const G = window.G;
  const QS = new URLSearchParams(location.search);
  G.perfOwned = true;
  G.perfLevel = 0;
  let slowT = 0, fastT = 0, cool = 0, baseRefl = null, avg = 16.7, best = 16.7, age = 0, hold = 0, heat = 0, wait = 4, lastUp = 1e3;
  const drop = (x) => { G.dynScale = Math.max(G.minScale || 0.75, G.dynScale - x); G.setPR(); };
  const STEP = 0.05, KEY = 'solmar_perf';
  // 1: no MSAA, water mirror less often · 2: shorter grass/trees, bloom every 3rd frame, 1024 shadow · 3: shadows every 4th frame, mirror frozen · 4: no post effects
  function level(n) { G.perfLevel = n; const q = G.curQ || {}; G.reflectEvery = Math.max(q.refl || 1, [1, 4, 8, 60, 1e9][n]); const sh = n >= 2 ? Math.min(1024, q.sh || 1024) : q.sh; if (sh && G.sun.shadow.mapSize.x !== sh) { G.sun.shadow.mapSize.set(sh, sh); if (G.sun.shadow.map) { G.sun.shadow.map.dispose(); G.sun.shadow.map = null; } } try { localStorage.setItem(KEY, JSON.stringify([n, +G.dynScale.toFixed(2)])); } catch (e) {} }
  let started = false; G.perfSet = level; setInterval(() => { try { if (started && G.CFG && G.CFG.auto) localStorage.setItem(KEY, JSON.stringify([G.perfLevel, +G.dynScale.toFixed(2)])); } catch (e) {} }, 15000);
  G.register({
    name: 'perf', label: 'Ajustando o desempenho…',
    update(dt) {
      if (QS.get('shot') || !G.setPR || !G.frameMs) return;
      if (G.benching) return; if (!started) { started = true; try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && G.CFG && G.CFG.auto) { G.dynScale = Math.max(0.5, Math.min(1, o[1])); G.setPR(); level(Math.max(0, Math.min(4, o[0] | 0))); } } catch (e) {} }
      baseRefl = G.curQ ? G.curQ.refl : baseRefl; if (G.QUAL && baseRefl === null) baseRefl = 1;
      cool -= dt;
      // budget: 60 fps. On 120 Hz screens frames are ~8.3 ms, still "fast".
      const ms = G.frameMs;
      const k = G.CFG && G.CFG.fps30 ? 2.02 : 1; if (G.CFG && !G.CFG.auto) { if (G.dynScale !== 1) { G.dynScale = 1; G.setPR(); } if (G.perfLevel) level(0); return; }
      if (ms > 19.5 * k) { slowT += dt; fastT = 0; } else if (ms < 17.4 * k) { fastT += dt; slowT = Math.max(0, slowT - dt); } else { slowT = Math.max(0, slowT - dt * 0.5); fastT = 0; }
      // heat: the 12 s average creeping up over minutes means the phone is throttling → give up a little resolution
      // before it starts to stutter, and wait longer before asking for it back
      avg += (ms - avg) * Math.min(1, dt / 12); age += dt; best += (avg - best) * (avg < best ? 1 : Math.min(1, dt / 400)); hold = Math.max(0, hold - dt); lastUp += dt;
      if (cool > 0) return;
      const lv = G.perfLevel, min = lv < 2 ? 0.7 : lv < 3 ? 0.6 : G.minScale || 0.5;
      if (age > 60 && avg > best * 1.05 && avg > 17 * k && slowT <= 1 && G.dynScale > min + 1e-3) { heat = Math.min(3, heat + 1); hold = 45 * heat; cool = 12; best = avg; drop(STEP); return; }
      if (slowT > 1.0) {
        slowT = 0; cool = 1.0; if (lastUp < 12) wait = Math.min(120, wait * 2); hold = Math.max(hold, wait); lastUp = 1e3; // raised too early last time: wait longer (no up-down pumping)
        // the JS side is the slow one: fewer pixels would not help, shed load instead
        if (G.dynScale > min + 1e-3 && !(G.jsMs > ms * 0.8)) drop(ms > 30 * k ? STEP * 3 : ms > 24 * k ? STEP * 2 : STEP); else if (lv < 4) level(lv + 1);
      } else if (fastT > 4.0 && hold <= 0) {
        fastT = 0; cool = 2.5; lastUp = 0;
        if (G.dynScale < (lv ? 0.85 : 1)) { G.dynScale = Math.min(1, G.dynScale + STEP); G.setPR(); } else if (lv > 0) level(lv - 1); else { lastUp = 1e3; wait = Math.max(4, wait * 0.8); heat = Math.max(0, heat - 0.02); }
      }
    },
  });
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
  if (G.Settings) G.Settings.TABS['Gráficos'].push(['act', 'Teste de desempenho (40 segundos)', () => 'RODAR', () => { G.Settings.close(); setTimeout(G.bench, 300); }]);
})();

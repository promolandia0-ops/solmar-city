// ============================================================================
// SOLMAR CITY — game.js  (owner: lead)
// Boot sequence, main loop, input (touch + keyboard), camera, HUD, minimap,
// audio, pickups, saving. Talks to people.js through G.Player and to
// vehicles.js through G.Veh.
// ============================================================================
(function () {
  const G = window.G, T = G.T, $ = (id) => document.getElementById(id);
  const QS = new URLSearchParams(location.search);
  const SHOT = QS.get('shot'); // test harness: ?shot=x,y,z,tx,ty,tz&time=1&q=2
  const camera = G.camera, renderer = G.renderer, scene = G.scene;

  // ---------------------------------------------------------------- save
  let store = {};
  try { store = JSON.parse(localStorage.getItem('solmar') || '{}'); } catch (e) {}
  const save = () => { try { localStorage.setItem('solmar', JSON.stringify({ q: G.qi, money: G.money, got: G.got, t: G.timeIdx })); } catch (e) {} };
  G.money = store.money || 0;
  G.got = store.got || [];

  // ---------------------------------------------------------------- HUD helpers
  let msgT = 0;
  G.toast = (s, dur = 2.2) => { const m = $('msg'); m.textContent = s; m.style.opacity = 1; msgT = dur; };
  let zoneT = 0, lastZone = '';
  G.addMoney = (n, label) => { G.money += n; $('money').textContent = '$' + G.money.toLocaleString('pt-BR'); if (label) G.toast(label); G.sfx.play('coin'); save(); };
  $('money').textContent = '$' + G.money.toLocaleString('pt-BR');
  G.refreshMoney = () => { $('money').textContent = '$' + G.money.toLocaleString('pt-BR'); save(); };
  const zoneName = (x, z) => {
    if (G.Sites) for (const p of G.Sites.list) if (Math.hypot(x - p.x, z - p.z) < 26 && !/venda/.test(p.name)) return p.name;
    const DSol = () => false;
    if (G.World) {
      { const zn = G.World.zoneAt(x, z); if (zn) return zn.name; }
      if (G.landSD(x, z) < 0) return x < -700 ? 'Oceano' : 'Mar de Solmar';
      const r = G.roadAt(x, z); if (r && r.d < r.o.w) return r.wet ? 'Ponte — ' + r.o.name : r.o.name; if (G.World.riverD(x, z) < 70) return 'Rio Solmar';
      if (G.World.keys.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r + 40)) return 'Ilhas do Sol';
      const m = G.World.mountain; if (G.World.mountR(x, z) < 1.1) return 'Serra Grande';
      if (G.landSD(x, z) < 130) return 'Orla de Solmar'; void m;
    }
    if (x < G.X0 - 40 || Math.abs(z) > G.ZMAX + 40) return 'Serra Verde';
    return z < 0 ? 'Bairro Norte' : 'Bairro Sul';
  };

  // ---------------------------------------------------------------- quality
  // pr = pixel ratio cap. S24 Ultra: Ultra = ~2.2x (≈2000px wide), Máximo = native.
  G.QUAL = [
    { n: 'Equilibrado', pr: 1.5, sh: 1024, refl: 2, ext: 70 },
    { n: 'Ultra', pr: 2.2, sh: 2048, refl: 2, ext: 90 },
    { n: 'Máximo', pr: 3, sh: 4096, refl: 1, ext: 110 },
  ];
  G.qi = G.CFG ? G.CFG.gfx : store.q ?? 1;
  if (QS.get('q')) G.qi = +QS.get('q');
  G.dynScale = 1;   // perf.js may adjust (dynamic resolution) — never below G.minScale
  G.minScale = 0.5;
  G.applyQuality = () => {
    const S = G.CFG, q = { ...G.QUAL[G.qi] }; if (S && !QS.get('q')) { q.pr = S.res; q.sh = [1024, 1024, 2048, 4096][S.shadow]; q.refl = [4, 2, 1][S.refl]; } G.curQ = q;
    G.reflectEvery = q.refl; G.sun.castShadow = !S || S.shadow > 0;
    if (G.sun.shadow.mapSize.x !== q.sh) { G.sun.shadow.mapSize.set(q.sh, q.sh); if (G.sun.shadow.map) { G.sun.shadow.map.dispose(); G.sun.shadow.map = null; } }
    const c = G.sun.shadow.camera; c.left = c.bottom = -q.ext; c.right = c.top = q.ext; c.updateProjectionMatrix();
    G.setPR();
    $('bQual').textContent = G.QUAL[G.qi].n; save();
  };
  G.setPR = () => { const q = G.curQ || G.QUAL[G.qi]; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.pr) * G.dynScale); };

  // ---------------------------------------------------------------- input
  const inp = (G.inp = { mx: 0, my: 0, k: {}, b: { a: 0, b: 0, c: 0, d: 0, e: 0 }, act: 0, camDX: 0, camDY: 0 });
  const keys = {};
  addEventListener('keydown', (e) => {
    if (e.repeat) return; keys[e.code] = 1;
    if (e.code === 'KeyF' || e.code === 'KeyE' || e.code === 'Enter') inp.act = 1;
    if (e.code === 'KeyC') camMode = (camMode + 1) % camModes();
    if (e.code === 'KeyT') cycleTime();
  });
  addEventListener('keyup', (e) => (keys[e.code] = 0));
  addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });

  // joystick (left 45% of the screen) + camera drag (rest)
  let joyId = null, camId = null, jx0 = 0, jy0 = 0, jx = 0, jy = 0, cx0 = 0, cy0 = 0, lastCamInput = -10;
  const joy = $('joy'), knob = $('knob'), tl = $('tl');
  tl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (e.pointerType !== 'mouse' && e.clientX < innerWidth * 0.45 && joyId === null) {
      joyId = e.pointerId; jx0 = e.clientX; jy0 = e.clientY; jx = jy = 0;
      joy.style.display = 'block'; joy.style.left = jx0 + 'px'; joy.style.top = jy0 + 'px'; knob.style.transform = '';
      $('joyHint').style.display = 'none';
    } else if (camId === null) { camId = e.pointerId; cx0 = e.clientX; cy0 = e.clientY; }
    tl.setPointerCapture(e.pointerId);
  });
  tl.addEventListener('pointermove', (e) => {
    if (e.pointerId === joyId) {
      let dx = e.clientX - jx0, dy = e.clientY - jy0; const l = Math.hypot(dx, dy), R = 60;
      if (l > R) { dx *= R / l; dy *= R / l; }
      jx = dx / R; jy = dy / R; knob.style.transform = `translate(${dx}px,${dy}px)`;
    } else if (e.pointerId === camId) {
      inp.camDX += e.clientX - cx0; inp.camDY += e.clientY - cy0; cx0 = e.clientX; cy0 = e.clientY; lastCamInput = clock;
    }
  });
  G.camDrag = (dx, dy) => { inp.camDX += dx; inp.camDY += dy; lastCamInput = clock; }; // fire/aim buttons also turn the camera (combat.js)
  const endP = (e) => { if (e.pointerId === joyId) { joyId = null; jx = jy = 0; joy.style.display = 'none'; $('joyHint').style.display = ''; } if (e.pointerId === camId) camId = null; };
  tl.addEventListener('pointerup', endP); tl.addEventListener('pointercancel', endP);
  for (const el of document.querySelectorAll('.b')) {
    const k = el.dataset.k;
    const dn = (e) => { e.preventDefault(); e.stopPropagation(); inp.b[k] = 1; el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch (_) {} };
    const up = (e) => { inp.b[k] = 0; el.classList.remove('on'); };
    el.addEventListener('pointerdown', dn); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
  }
  $('bAct').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); inp.act = 1; });
  const cycleTime = () => { const k = (G.timeIdx + 1) % G.PRESETS.length; G.applyTime(k); $('bTime').textContent = G.PRESETS[k].n; save(); };
  $('bTime').addEventListener('click', cycleTime);
  $('bQual').addEventListener('click', () => { if (G.setGfx) G.setGfx((G.qi + 1) % G.QUAL.length); else { G.qi = (G.qi + 1) % G.QUAL.length; G.dynScale = 1; G.applyQuality(); } G.toast('Gráficos: ' + G.QUAL[G.qi].n, 1.4); });
  let camMode = 0; // 0 normal, 1 far, 2 close, 3 bonnet (cars only)
  const camModes = () => (G.Player && G.Player.vehicle && G.Player.vehicle.kind === 'car' ? 4 : 3);
  $('bCam').addEventListener('click', () => { camMode = (camMode + 1) % camModes(); });

  // Resolve semantic input for this frame. Buttons change meaning on foot / in vehicle.
  function readInput() {
    const k = keys;
    let mx = jx + ((k.KeyD || k.ArrowRight) ? 1 : 0) - ((k.KeyA || k.ArrowLeft) ? 1 : 0);
    let my = -jy + ((k.KeyW || k.ArrowUp) ? 1 : 0) - ((k.KeyS || k.ArrowDown) ? 1 : 0);
    inp.mx = G.clamp(mx, -1, 1); inp.my = G.clamp(my, -1, 1);
    const inV = !!(G.Player && G.Player.vehicle);
    const B = inp.b;
    if (inV) {
      // joystick up/down also drives, with a wide dead zone so steering never touches the pedals
      const S = G.CFG || {}, jy1 = S.ctrl === 1 || S.ctrl === 2 ? 0 : Math.abs(inp.my) < 0.45 ? 0 : Math.sign(inp.my) * (Math.abs(inp.my) - 0.45) / 0.55, kb = ((k.KeyW || k.ArrowUp) ? 1 : 0) - ((k.KeyS || k.ArrowDown) ? 1 : 0);
      inp.thr = G.clamp((kb || jy1) + (B.a ? 1 : 0) - (B.b ? 1 : 0), -1, 1);
      inp.steer = G.clamp(inp.mx + (inp.sr || 0) - (inp.sl || 0), -1, 1);
      inp.hb = !!(B.c || k.Space); inp.nitro = !!(B.d || k.ShiftLeft || k.ShiftRight); inp.horn = !!(B.e || k.KeyH);
      inp.run = inp.jump = false;
    } else {
      inp.jump = !!(B.a || k.Space); inp.run = !!(B.b || k.ShiftLeft || k.ShiftRight); inp.dive = !!(B.c || k.KeyC);
      inp.thr = inp.steer = 0; inp.hb = inp.nitro = inp.horn = false;
    }
  }

  // ---------------------------------------------------------------- camera
  const cam = (G.cam = { yaw: Math.PI / 2, pitch: 0.18, dist: 5.5, pos: new T.Vector3(), tgt: new T.Vector3(), shake: 0, fov: 62 });
  function updateCamera(dt) {
    const P = G.Player; if (!P) return;
    if (G.camOverride && G.camOverride(dt)) return;
    const v = P.vehicle;
    const cs = G.CFG ? G.CFG.cam : 1; cam.yaw -= inp.camDX * 0.0065 * cs; cam.pitch = G.clamp(cam.pitch + inp.camDY * 0.004 * cs * (G.CFG && G.CFG.inv ? -1 : 1), G.camPitchMin || -0.25, 1.1); inp.camDX = inp.camDY = 0;
    if (keys.KeyJ) cam.yaw += dt * 2; if (keys.KeyL) cam.yaw -= dt * 2;
    let tx, ty, tz, dist, fovT = 62;
    if (v) {
      tx = v.x; ty = v.y + (v.kind === 'jet' ? 1.6 : 1.9); tz = v.z;
      dist = [8.5, 13, 6, 8.5][camMode] * (v.kind === 'jet' ? 0.85 : 1);
      const sp = Math.abs(v.vf || 0), dv = v.drv;
      if (dv) { // chase camera sized to the car: sits low, falls back under power, looks into the corner, swings with a damped spring
        const I = (G.Veh.info && G.Veh.info(v)) || { hl: 2.36, H: 1.45 }, ex = (r) => 1 - Math.exp(-dt * r), yr = G.clamp(dv.r || 0, -1.6, 1.6);
        dist = (2.15 + I.hl + I.H * 0.55) * [1, 1.6, 0.82, 1][camMode]; ty = v.y + I.H * 0.62 + 0.3 + (camMode === 1 ? 0.35 : 0);
        cam.dz = (cam.dz || 0) + (G.clamp(dv.ax * 0.13, -0.9, 1.35) + (v.nitroOn ? 0.7 : 0) + Math.min(0.35, sp * 0.01) - (cam.dz || 0)) * ex(3); dist += cam.dz;
        cam.revT = v.vf < -1.2 ? (cam.revT || 0) + dt : v.vf > 0.4 ? 0 : cam.revT || 0; const back = cam.revT > 0.45 && camMode !== 3;
        const idle = clock - lastCamInput; if (idle < 1.1) cam.yv = 0;
        if (idle > 1.1 && (sp > 1.2 || camMode === 3)) {
          const slide = back ? 0 : G.clamp(Math.atan2(v.vr || 0, Math.max(5, sp)), -0.6, 0.6), lead = back ? 0 : yr * (0.1 + Math.min(0.12, sp * 0.004));
          // critically damped spring: same motion at any frame rate, no overshoot; loosens up right after the finger leaves the screen
          const st = (camMode === 3 ? 0.09 : back ? 0.34 : G.lerp(0.36, 0.2, Math.min(1, sp / 32))) + Math.max(0, 0.5 - (idle - 1.1) * 0.5), w = 2 / st, e = Math.exp(-w * dt), d0 = -G.angD(cam.yaw, v.h + (back ? Math.PI : 0) + lead - slide * 0.55), q = ((cam.yv || 0) + w * d0) * dt;
          cam.yv = ((cam.yv || 0) - w * q) * e; cam.yaw += (d0 + q) * e - d0;
          cam.pitch += ((camMode === 1 ? 0.24 : 0.15) + (v.slopeP || 0) * (back ? -0.6 : 0.6) - cam.pitch) * ex(2.2);
        }
        cam.lk = (cam.lk || 0) + ((back ? 0 : Math.min(2.4, sp * 0.05)) - (cam.lk || 0)) * ex(2.5); cam.ls = (cam.ls || 0) + ((back ? 0 : G.clamp(yr * Math.min(1, sp / 14) * 1.1, -1.3, 1.3)) - (cam.ls || 0)) * ex(3.2);
      } else if (clock - lastCamInput > 1.4 && sp > 2) {
        const back = (v.vf || 0) < -2 ? Math.PI : 0;
        cam.yaw += G.angD(cam.yaw, v.h + back) * Math.min(1, dt * (2 + sp * 0.06));
        cam.pitch += (0.16 - cam.pitch) * Math.min(1, dt * 1.5);
      }
      fovT = dv ? 60 + 34 * (1 - Math.exp(-sp / 30)) + (v.nitroOn ? 13 : dv.bo > 0 ? 5 : 0) + (camMode === 3 ? 6 : 0) : 62 + Math.min(20, sp * 0.36) + (v.nitroOn ? 9 : 0); cam.vk = Math.min(1, (cam.vk || 0) + dt * 1.5);
    } else {
      cam.vk = 0; { const e = P.y - (cam.fy == null ? P.y : cam.fy); cam.fy = !P.ground || Math.abs(e) > 0.75 || (G.Metro && G.Metro.ride) ? P.y - (P.ground ? 0 : e * Math.exp(-dt * 9)) : P.y - e * Math.exp(-dt * (4.5 + Math.hypot(P.vx || 0, P.vz || 0) * 0.5)); if (Math.abs(P.y - cam.fy) > 0.75) cam.fy = P.y; } tx = P.x; ty = cam.fy + 1.55; tz = P.z; // steps are eased, the picture never jolts
      { // over-the-shoulder follow camera: closer, a touch to the right, swings behind him when he turns, breathes with the speed
        const PM = G.Passo && G.Passo.on ? G.Passo.M : null, sv = Math.hypot(P.vx || 0, P.vz || 0), ex = (r) => 1 - Math.exp(-dt * r), sk = G.smooth(4.4, 7, sv);
        cam.sk = (cam.sk || 0) + (sk - (cam.sk || 0)) * ex(2.6); dist = [3.15, 5.4, 2.1, 3.15][camMode] + cam.sk * 0.45; fovT = 58 + cam.sk * 9;
        const idle = clock - lastCamInput; if (idle > 0.7 && sv > 1 && PM && !(G.Combat && G.Combat.isAiming())) { const d = G.angD(cam.yaw, P.h), k = Math.min(1, (idle - 0.7) * 1.6), back = Math.abs(d) > 2.5 ? 0.25 : 1, tv = Math.sin(G.clamp(d, -1.5, 1.5)) * (0.75 + 0.24 * sv) * k * back; cam.av = (cam.av || 0) + (tv - (cam.av || 0)) * ex(4.5); cam.yaw += cam.av * dt; if (idle > 1.6) cam.pitch += (0.14 - cam.pitch) * ex(0.9) * k; } else cam.av = (cam.av || 0) * Math.exp(-9 * dt);
        const tr = PM ? G.clamp(-PM.w * 0.045 * Math.min(1, sv / 4), -0.22, 0.22) : 0; cam.sx = (cam.sx || 0) + (0.34 + tr - (cam.sx || 0)) * ex(4); cam.lagx = (cam.lagx || 0) + (P.vx * 0.055 - (cam.lagx || 0)) * ex(5); cam.lagz = (cam.lagz || 0) + (P.vz * 0.055 - (cam.lagz || 0)) * ex(5);
        const rx = -Math.cos(cam.yaw), rz = Math.sin(cam.yaw), sd = P.swim ? 0 : cam.sx, rt = sd > 0 ? Math.min(1, G.rayCols(tx, ty, tz, tx + rx * (sd + 0.25), ty, tz + rz * (sd + 0.25))) : 1; tx += rx * sd * rt - cam.lagx; tz += rz * sd * rt - cam.lagz; ty = cam.fy + 1.58 - cam.sk * 0.08;
        cam.bob = (cam.bob || 0) + sv * dt * 1.18; ty += Math.sin(cam.bob * 2) * 0.012 * Math.min(1, sv / 5); cam.rl = (cam.rl || 0) + ((PM ? G.clamp(PM.roll * 0.12, -0.03, 0.03) : 0) - (cam.rl || 0)) * ex(5); }
      if (P.swim) { const S = G.Agua.S; cam.wy = cam.wy == null || Math.abs(cam.wy - P.y) > 4 ? P.y : cam.wy + (P.y - cam.wy) * (1 - Math.exp(-dt * (S.under ? 7 : 3))); ty = cam.wy + (S.under ? 0.15 : 0.55); dist = S.under ? 3.5 : 3.7; fovT = 62 + Math.min(8, Math.hypot(P.vx, P.vz) * 2); } // diving: the camera follows under water
      else cam.wy = null;
    }
    cam.fov += (fovT - cam.fov) * Math.min(1, dt * (v && v.nitroOn ? 5 : 3));
    cam.tgt.set(tx, ty, tz);
    const cp = Math.cos(cam.pitch);
    let px = tx - Math.sin(cam.yaw) * cp * dist, py = ty + Math.sin(cam.pitch) * dist, pz = tz - Math.cos(cam.yaw) * cp * dist;
    const t = G.rayCols(tx, ty, tz, px, py, pz), tk = t < 1 ? Math.max(0.12, t - 0.6 / dist) : 1; cam.ck = (v && !v.drv) || tk < (cam.ck || 1) ? tk : Math.min(tk, (cam.ck || 1) + dt * (v ? 1.1 : 1.8)); // wall behind: move in at once, ease back out
    if (cam.ck < 1) { const k = cam.ck; px = tx + (px - tx) * k; py = ty + (py - ty) * k; pz = tz + (pz - tz) * k; }
    // steep slopes: the drawn mesh is a 5 m grid, so keep clear of the highest ground around the camera
    const gc = Math.max(G.ground(px, pz) + 0.45, G.ground(px + 1.6, pz) + 0.3, G.ground(px - 1.6, pz) + 0.3, G.ground(px, pz + 1.6) + 0.3, G.ground(px, pz - 1.6) + 0.3);
    const gmin = P.swim && G.Agua.S.under ? G.ground(px, pz) + 0.35 : Math.max(gc, P.swim ? G.Agua.surf(px, pz) + 0.32 : G.waterY(px, pz) + 0.45); if (py < gmin) py = gmin;
    if (!cam.init) { cam.pos.set(px, py, pz); cam.init = 1; }
    // in a car the camera is locked to the body in the ground plane (no speed-dependent lag/jitter), height stays soft
    const jump = Math.hypot(px - cam.pos.x, pz - cam.pos.z); cam.fk = v ? 0 : jump > 1.2 ? 0 : Math.min(1, (cam.fk || 0) + dt * 2.5);
    const s = v && v.drv ? Math.min(1, dt * 14 + Math.pow(cam.vk, 3)) : v ? 1 - Math.exp(-dt * 14) : Math.min(1, 1 - Math.exp(-dt * 12) + Math.pow(cam.fk, 3));
    cam.pos.x += (px - cam.pos.x) * s; cam.pos.y += (py - cam.pos.y) * (1 - Math.exp(-dt * (v ? 14 : 13))); cam.pos.z += (pz - cam.pos.z) * s;
    camera.position.copy(cam.pos);
    if (!v && P.c && P.c.root.visible) { const dn = Math.hypot(cam.pos.x - tx, cam.pos.y - ty, cam.pos.z - tz); if (dn < (P.swim ? 1.35 : 0.62)) P.c.root.visible = false; } /* squeezed against a wall: do not look inside the hero */
    if (cam.shake > 0) { cam.shake = Math.max(0, cam.shake - dt * 2.5); const a = cam.shake * 0.35; camera.position.x += (Math.random() - 0.5) * a; camera.position.y += (Math.random() - 0.5) * a; }
    if (v && v.drv) driveView(dt, v, camMode);
    else { camera.lookAt(cam.tgt); if (!v && cam.rl) camera.rotateZ(cam.rl); }
    if (Math.abs(camera.fov - cam.fov) > 0.05) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
  }
  G.camStep = (dt) => { G.subQ = 1; G.baixoY = G.Player.y; updateCamera(dt); G.subQ = 0; G.baixoY = null; if (G.afterCam && !G.camOverride) G.afterCam(dt); };
  const _bv = new T.Vector3(), _be = new T.Euler();
  function driveView(dt, v, mode) { // look-ahead, road feel, bonnet view
    const sp = Math.abs(v.vf || 0), f = Math.sin(v.h), c = Math.cos(v.h), loose = v.drv.surf[2], on = v.air > 0.05 ? 0 : 1;
    const amp = on * (Math.min(0.016, Math.max(0, sp - 34) * 0.0005) + (v.nitroOn ? 0.008 : 0) + loose * Math.min(1, sp / 18) * 0.014), n1 = Math.sin(clock * 31) + Math.sin(clock * 47 + 1.3), n2 = Math.sin(clock * 37 + 2) + Math.sin(clock * 53); // smooth, frame-rate independent
    if (mode === 3) {
      const I = G.Veh.info(v), sk = cam.shake * 0.12; _be.set(v.pitch || 0, v.h, v.roll || 0, 'YXZ'); _bv.set(0, I.cam[1] * v.sc[1], I.cam[2] * v.sc[2]).applyEuler(_be); camera.position.set(v.x + _bv.x, v.y + _bv.y + n1 * amp * 0.5 + (Math.random() - 0.5) * sk, v.z + _bv.z);
      _be.set(G.clamp(0.07 + (cam.pitch - 0.15) * 0.6, -0.5, 0.7) + (v.pitch || 0) + n2 * amp * 0.25, G.angD(0, cam.yaw) + Math.PI, 0, 'YXZ'); _be.x = -_be.x; camera.quaternion.setFromEuler(_be); camera.rotateZ(-(v.roll || 0) * 0.7); cam.pos.copy(camera.position); return;
    }
    camera.position.y += n1 * amp; const s = n2 * amp * 0.7; camera.position.x += c * s; camera.position.z -= f * s;
    cam.tgt.x += f * cam.lk + c * cam.ls; cam.tgt.z += c * cam.lk - f * cam.ls; cam.tgt.y -= cam.lk * Math.tan(G.clamp(v.slopeP || 0, -0.4, 0.4)); camera.lookAt(cam.tgt); camera.rotateZ(G.clamp(cam.ls, -1.3, 1.3) * -0.03);
  }
  G.shake = (a) => { cam.shake = Math.max(cam.shake, a); if (a > 0.3 && G.CFG && G.CFG.vib && navigator.vibrate) try { navigator.vibrate(Math.min(120, a * 110) | 0); } catch (e) {} };
  G.camNext = () => { camMode = (camMode + 1) % camModes(); return camMode; }; Object.defineProperty(G, 'camMode', { get: () => (camModes() === 3 && camMode === 3 ? 0 : camMode) });

  // ---------------------------------------------------------------- audio
  let AC = null;
  const sfx = (G.sfx = { play() {}, engine() {}, horn() {} });
  function initAudio() {
    try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const master = AC.createGain(); master.gain.value = 0.8; master.connect(AC.destination);
    // mix: comp glues the world; the guns skip it and only meet the limiter (squashing them is what made shots sound like rubber); the shaper never lets a peak past 0.97
    const lim = AC.createDynamicsCompressor(), clip = AC.createWaveShaper(), comp = AC.createDynamicsCompressor(), set = (n, t, k, r, a, l) => { n.threshold.value = t; n.knee.value = k; n.ratio.value = r; n.attack.value = a; n.release.value = l; };
    set(comp, -18, 12, 6, 0.006, 0.18); set(lim, -4, 3, 16, 0.002, 0.09); { const c = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1, a = Math.abs(x); c[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27)); } clip.curve = c; }
    comp.connect(lim); lim.connect(clip); clip.connect(master);
    // volume groups used by the settings menu
    const bus = (n) => { const g = AC.createGain(); g.connect(comp); return g; }, B = (G.buses = { master, comp, fx: bus(), engine: bus(), amb: bus(), voice: bus() }); B.gun = AC.createGain(); B.gun.connect(lim);
    G.AC = AC; G.sfxOut = B.fx; G.ambOut = B.amb; G.voiceOut = B.voice;
    // sound guard: a phone may stop the audio (call, film, other app) or a bad sample may lock the compressors; the game turns it back on by itself
    { const olho = AC.createAnalyser(), W_ = new Float32Array(256); let C1 = comp, L1 = lim, tA = -1, par = 0; olho.fftSize = 256; clip.connect(olho);
      G.somGuarda = () => { if (document.hidden || G.paused || window.CENA_FIM || AC.state === 'closed' || !document.body.classList.contains('playing')) { tA = -1; par = 0; return ''; } if (AC.state !== 'running') { AC.resume().catch(() => {}); return 'religou'; }
        par = AC.currentTime === tA ? par + 1 : 0; tA = AC.currentTime; if (par >= 2) { par = 0; AC.suspend().then(() => AC.resume()).catch(() => {}); return 'destravou'; }
        olho.getFloatTimeDomainData(W_); if (W_.every((x) => isFinite(x))) return ''; const c = AC.createDynamicsCompressor(), l = AC.createDynamicsCompressor(); set(c, -18, 12, 6, 0.006, 0.18); set(l, -4, 3, 16, 0.002, 0.09); for (const n of ['fx', 'engine', 'amb', 'voice']) { B[n].disconnect(); B[n].connect(c); } B.gun.disconnect(); B.gun.connect(l); C1.disconnect(); L1.disconnect(); c.connect(l); l.connect(clip); C1 = c; L1 = l; B.comp = c; console.warn('[som] refeito'); return 'refez'; };
      setInterval(G.somGuarda, 1500); }
    G.applyVol = () => { const S = G.CFG || { vol: 1, vEng: 1, vFx: 1, vVoice: 1, vAmb: 1 }, t = AC.currentTime, s = (g, x) => g.gain.setTargetAtTime(x, t, 0.03); s(master, 0.9 * S.vol); s(B.fx, S.vFx); s(B.gun, S.vFx * 1.35); s(B.engine, S.vEng); s(B.amb, S.vAmb); s(B.voice, S.vVoice * 1.1); }; G.applyVol();
    const noiseBuf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    // ocean
    const ns = AC.createBufferSource(); ns.buffer = noiseBuf; ns.loop = true;
    const wf = AC.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 520;
    const wg = AC.createGain(); wg.gain.value = 0; ns.connect(wf); wf.connect(wg); wg.connect(B.amb); ns.start();
    // city hum
    const cs = AC.createBufferSource(); cs.buffer = noiseBuf; cs.loop = true; cs.playbackRate.value = 0.5;
    const cf = AC.createBiquadFilter(); cf.type = 'bandpass'; cf.frequency.value = 180; cf.Q.value = 0.6;
    const cg = AC.createGain(); cg.gain.value = 0; cs.connect(cf); cf.connect(cg); cg.connect(B.amb); cs.start();
    // horn
    const h1 = AC.createOscillator(), h2 = AC.createOscillator(); h1.type = h2.type = 'square'; h1.frequency.value = 392; h2.frequency.value = 494;
    const hf = AC.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 1800; const hg = AC.createGain(); hg.gain.value = 0;
    h1.connect(hf); h2.connect(hf); hf.connect(hg); hg.connect(B.fx); h1.start(); h2.start();
    const burst = (dur, f, vol, type = 'lowpass') => { const s = AC.createBufferSource(); s.buffer = noiseBuf; const fl = AC.createBiquadFilter(); fl.type = type; fl.frequency.value = f; const g = AC.createGain(); const t = AC.currentTime; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(fl); fl.connect(g); g.connect(B.fx); s.start(t, Math.random()); s.stop(t + dur); };
    const tone = (f, t0, dur, vol, type = 'sine') => { const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f; const t = AC.currentTime + t0; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(B.fx); o.start(t); o.stop(t + dur + 0.05); };
    // water: a soft swell that sinks in pitch, a little spray and bubbles. No sharp attack: the old burst of noise was heard as a gunshot
    let tAgua = 0; const agua = (v) => { const t = AC.currentTime; if (t - tAgua < 0.09) return; tAgua = t; const k = Math.min(1.2, v), dur = 0.35 + k * 0.6;
      const lay = (type, f0, f1, vol, att, d, q) => { const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = noiseBuf; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(0.0005, t + d); s.connect(f); f.connect(g); g.connect(B.fx); s.start(t, Math.random()); s.stop(t + d + 0.02); };
      lay('lowpass', 620 + 260 * k, 170, 0.42 * k, 0.05 + 0.03 * k, dur, 0.8); lay('bandpass', 2100, 900, 0.1 * k, 0.09, dur * 1.15, 0.5);
      for (let i = 0, n = 2 + Math.round(k * 4); i < n; i++) { const o = AC.createOscillator(), g = AC.createGain(), a = t + 0.08 + Math.random() * dur * 0.9, f = 260 + Math.random() * 520, d = 0.05 + Math.random() * 0.07; o.frequency.setValueAtTime(f, a); o.frequency.exponentialRampToValueAtTime(f * (1.5 + Math.random() * 0.7), a + d); g.gain.setValueAtTime(0.0001, a); g.gain.linearRampToValueAtTime(0.05 * k, a + 0.012); g.gain.exponentialRampToValueAtTime(0.0004, a + d); o.connect(g); g.connect(B.fx); o.start(a); o.stop(a + d + 0.02); } };
    sfx.play = (n, v = 1) => {
      if (!AC) return;
      if (n === 'coin') { tone(988, 0, 0.12, 0.25 * v, 'square'); tone(1319, 0.08, 0.3, 0.22 * v, 'square'); }
      else if (n === 'crash') G.Som.crash(v);
      else if (n === 'corpo') { if (!G.Som.curto('corpo', v)) burst(0.18, 300, 0.7 * v); }
      else if (n === 'casa') { if (!G.Som.curto('casa', v)) burst(0.08, 500, 0.5 * v); }
      else if (n === 'abre' && G.Som.curto('abre', v)) return;
      else if (n === 'door' && G.Som.curto('bate', Math.min(1.1, v))) return;
      else if (n === 'thud') burst(0.18, 300, 0.7 * v);
      else if (n === 'splash') agua(v);
      else if (n === 'land') burst(0.25, 200, 0.8 * v);
      else if (n === 'door' || n === 'abre') { burst(0.08, 500, 0.5 * v); tone(140, 0.02, 0.1, 0.3 * v, 'triangle'); }
      else if (n === 'step') burst(0.05, 900, 0.07 * v, 'bandpass');
      else if (n === 'nitro') burst(0.6, 3000, 0.4 * v, 'highpass');
      else if (n === 'stunt') { tone(523, 0, 0.15, 0.2, 'square'); tone(659, 0.12, 0.15, 0.2, 'square'); tone(784, 0.24, 0.35, 0.22, 'square'); }
    };
    sfx.engine = G.Som.engine; // som.js: one signature per class of vehicle
    sfx.horn = (on) => hg.gain.setTargetAtTime(on ? 0.12 : 0, AC.currentTime, 0.02);
    // police siren: wailing square through a band-pass, LFO-driven pitch
    const so = AC.createOscillator(); so.type = 'square'; so.frequency.value = 900;
    const lfo = AC.createOscillator(); lfo.frequency.value = 0.55; const lg = AC.createGain(); lg.gain.value = 380; lfo.connect(lg); lg.connect(so.frequency);
    const sf = AC.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 1100; sf.Q.value = 0.8;
    const sg = AC.createGain(); sg.gain.value = 0; so.connect(sf); sf.connect(sg); sg.connect(B.fx); so.start(); lfo.start();
    sfx.siren = (on, vol = 1) => sg.gain.setTargetAtTime(on ? 0.06 * vol : 0, AC.currentTime, 0.2);
    sfx.ambient = (ocean, city) => { wg.gain.setTargetAtTime(ocean, AC.currentTime, 0.4); cg.gain.setTargetAtTime(city, AC.currentTime, 0.4); wf.frequency.setTargetAtTime(380 + Math.sin(AC.currentTime * 0.35) * 160, AC.currentTime, 0.3); };
  }

  // ---------------------------------------------------------------- pickups (cash)
  const PK = [];
  function buildPickups() {
    const c = G.cv(128, 64), g = c.getContext('2d');
    g.fillStyle = '#2f7d3a'; g.fillRect(0, 0, 128, 64); g.strokeStyle = '#a6e3a1'; g.lineWidth = 4; g.strokeRect(6, 6, 116, 52);
    g.fillStyle = '#d9f7d2'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', 64, 34);
    const mat = new T.MeshStandardMaterial({ map: G.tex(c), emissive: 0x2aff6a, emissiveIntensity: 0.35, roughness: 0.6 });
    const geo = new T.BoxGeometry(0.9, 0.45, 0.45);
    const spots = [];
    const R = G.R;
    if (G.World.nova) { const L = G.World.roads.filter((r) => r.k !== 'pon' && r.k !== 'rod'); for (let n = 0; n < 40; n++) { const r = L[(R() * L.length) | 0], i = 2 + ((R() * (r.P.length - 4)) | 0), a = r.P[i], b = r.P[i + 1] || r.P[i - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, o = (R() < 0.5 ? -1 : 1) * (r.w / 2 + r.sw * 0.6); spots.push([a[0] - (b[1] - a[1]) / l * o, a[1] + (b[0] - a[0]) / l * o]); } for (const k of ['pier', 'marina', 'farol', 'estadio', 'cassino', 'comando', 'terminal', 'conteineres', 'roda', 'hospital', 'delegacia', 'banco', 'quartel1', 'arena', 'pistaAero']) { const p = G.Sites.list.find((q) => q.key === k); if (p) spots.push([p.x + Math.sin(p.h) * 2, p.z + Math.cos(p.h) * 2]); } }
    else {
    for (let n = 0; n < 34; n++) { const i = (R() * (G.NX - 1)) | 0, j = (R() * (G.NZ - 1)) | 0, [bx, bz] = G.blockCenter(i, j), s = (R() * 4) | 0, u = (R() * 2 - 1) * 36; spots.push(s === 0 ? [bx + u, bz - 39] : s === 1 ? [bx + u, bz + 39] : s === 2 ? [bx - 39, bz + u] : [bx + 39, bz + u]); }
    for (let n = 0; n < 12; n++) { const z = (R() * 2 - 1) * 900; spots.push([G.PROM.x1 + 20 + R() * (G.coastX(z) - G.PROM.x1 - 40), z]); }
    for (let n = 0; n < 5; n++) spots.push([G.PIER.x0 + 60 + n * 90, (R() * 2 - 1) * 6]);
    spots.push([G.LIGHTHOUSE.x - 14, G.LIGHTHOUSE.z + 10], [G.X0 - 200, 0], [G.X0 - 260, 400], [100, G.ZMAX + 150]);
    }
    const im = new T.InstancedMesh(geo, mat, spots.length); im.castShadow = true; im.frustumCulled = false; scene.add(im);
    spots.forEach(([x, z], i) => PK.push({ x, z, y: G.ground(x, z) + 1.1, on: !G.got.includes(i), i }));
    G.pkMesh = im; $('pk').textContent = `Dinheiro coletado: ${G.got.length}/${PK.length}`;
  }
  const _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _v = new T.Vector3(), _s = new T.Vector3();
  function updatePickups(t) {
    const P = G.Player; const px = P.vehicle ? P.vehicle.x : P.x, pz = P.vehicle ? P.vehicle.z : P.z, py = P.vehicle ? P.vehicle.y : P.y;
    for (const p of PK) {
      if (p.on) {
        const d = Math.hypot(p.x - px, p.z - pz);
        if (d < (P.vehicle ? 3.6 : 1.6) && Math.abs(py + 1 - p.y) < 3) {
          p.on = false; G.got.push(p.i); const v = 100 + ((p.i * 37) % 5) * 100;
          G.addMoney(v, `+$${v}`); $('pk').textContent = `Dinheiro coletado: ${G.got.length}/${PK.length}`;
          if (G.got.length === PK.length) G.toast('VOCÊ ACHOU TODA A GRANA!', 4);
        }
      }
      _e.set(0, t * 2 + p.i, 0); _q.setFromEuler(_e); _v.set(p.x, p.y + Math.sin(t * 2.5 + p.i) * 0.18, p.z);
      _s.setScalar(p.on ? 1 : 0); _m.compose(_v, _q, _s); G.pkMesh.setMatrixAt(p.i, _m);
    }
    G.pkMesh.instanceMatrix.needsUpdate = true;
  }

  // Live places, shared with the minimap. Only built, usable services are listed.
  const MAP_CATS = [
    ['todos','◉','Todos'],['historia','◆','Missões da história'],['casa','⌂','Residências'],
    ['roupa','👕','Lojas de roupas'],['conveniencia','▣','Conveniências'],['farmacia','✚','Farmácias'],
    ['barbearia','✂','Barbearias'],['oficina','🔧','Oficinas'],['posto','⛽','Postos de gasolina'],
    ['cassino','♠','Cassinos'],['transporte','🚆','Transportes'],['lazer','★','Lazer']
  ];
  const MAP_SYMBOLS = Object.fromEntries(MAP_CATS.map(([id, icon]) => [id, icon]));
  let mapaCache = [], mapaCacheAte = 0;
  const mapaLugares = () => {
    const agora = performance.now(); if (agora < mapaCacheAte) return mapaCache;
    mapaCacheAte = agora + 1000; const result = [], seen = new Set();
    const add = (cat, name, x, z) => {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      const id = cat + ':' + Math.round(x / 5) + ':' + Math.round(z / 5);
      if (!seen.has(id)) { seen.add(id); result.push({cat, name, x, z}); }
    };
    const sites = G.Sites?.list || [];
    for (const S of G.Lojas?.stores || []) {
      if (G.Nivel?.fechada(S)) continue;
      const name = S.name || '', n = name.toLowerCase(), items = (S.items || []).map(v => typeof v === 'string' ? v : v.id);
      let cat = /farm[aá]cia|drogaria/.test(n) ? 'farmacia' : /barbear|navalha|tesoura/.test(n) ? 'barbearia' : /modas|fio solto|trapo fino|madeira & mar/.test(n) || items.some(i => /^cam(Preta|Branca)/.test(i || '')) ? 'roupa' : /conveni|express|mercad|24h/.test(n) ? 'conveniencia' : null;
      if (!cat || !S.rect) continue;
      const cx = (S.rect[0] + S.rect[2]) / 2, cz = (S.rect[1] + S.rect[3]) / 2;
      const near = sites.filter(p => Math.hypot(p.x-cx,p.z-cz)<28).sort((a,b)=>Math.hypot(a.x-cx,a.z-cz)-Math.hypot(b.x-cx,b.z-cz))[0];
      add(cat,name,near ? near.x : cx,near ? near.z : cz);
    }
    const casasCompradas = G.Homes?.owned ? G.Homes.owned() : [];
    for (const h of G.Homes?.list || []) if (h.id === 'palmeiras' || casasCompradas.includes(h.id)) add('casa',h.name || 'Residência',h.x,h.z);
    for (const p of sites) {
      let cat = /^posto\d/.test(p.key) ? 'posto' : /^oficina\d/.test(p.key) ? 'oficina' : p.key === 'cassino' ? 'cassino' : p.key === 'terminal' ? 'transporte' : null;
      if (cat) add(cat,p.name,p.x,p.z);
    }
    for (const st of G.Metro?.st || []) add('transporte','Metrô ' + st.name,st.x,st.z);
    const atividades = {rampa:'Rampa',tirolesa:'Tirolesa',alvo:'Estande de tiro',nota:'Boate',peso:'Academia',peixe:'Pesca',bandeira:'Corrida',ovni:'OVNI',foguete:'Centro de lançamento',et:'Zona 31'};
    for (const i of G.Seg?.icons || []) if ((!i.key || G.Seg.st.mapa[i.key]) && atividades[i.g]) add('lazer',atividades[i.g],i.x,i.z);
    if (G.Convite?.disponivel && G.Convite.disponivel()) { const h = G.Historia?._?.casa(); if (h) add('historia','O Convite',h.x,h.z); }
    mapaCache = result; return result;
  };
  G.MapaLugares = { lista: mapaLugares, simbolos: MAP_SYMBOLS };
  function desenhaLugar(g, p, x, y, u) {
    g.save(); g.translate(x,y); g.fillStyle = p.cat === 'historia' ? '#e8bd55' : '#18212b'; g.strokeStyle = '#fff'; g.lineWidth = 1.5*u;
    g.beginPath(); if (p.cat === 'historia') { g.moveTo(0,-12*u);g.lineTo(10*u,0);g.lineTo(0,12*u);g.lineTo(-10*u,0);g.closePath(); } else g.arc(0,0,11*u,0,Math.PI*2); g.fill();g.stroke();
    g.fillStyle = p.cat === 'historia' ? '#17130b' : '#fff';g.font = `bold ${Math.round(14*u)}px sans-serif`;g.textAlign='center';g.textBaseline='middle';if (p.cat === 'roupa') { g.strokeStyle='#fff';g.lineWidth=1.8*u;g.lineJoin='round';g.beginPath();g.arc(0,-5*u,2.5*u,Math.PI,Math.PI*1.8);g.lineTo(0,-1*u);g.lineTo(-8*u,5*u);g.quadraticCurveTo(-9*u,7*u,-6*u,7*u);g.lineTo(6*u,7*u);g.quadraticCurveTo(9*u,7*u,8*u,5*u);g.lineTo(0,-1*u);g.stroke(); } else g.fillText(p.cat === 'historia' ? '!' : p.name === 'Aeroporto' ? '✈' : p.cat === 'cassino' ? '🂡' : MAP_SYMBOLS[p.cat],0,0);g.restore();
  }
  G.MapaLugares.desenha = desenhaLugar;
  let filtroMapa = 'todos';
  function categoriasMapa() {
    const locais = mapaLugares(), menu = $('bmCategories'); menu.replaceChildren();
    for (const [id, icon, label] of MAP_CATS) { const b=document.createElement('button');b.className='bmCat'+(filtroMapa===id?' active':'');b.textContent=icon+'  '+label;const n=document.createElement('span');n.textContent=String(id==='todos'?locais.length:locais.filter(p=>p.cat===id).length);b.appendChild(n);b.onclick=()=>{filtroMapa=id;categoriasMapa();drawBig();};menu.appendChild(b); }
  }

  // ---------------------------------------------------------------- minimap
  // whole island: 6.6 km square, terrain sampled at 1024 and drawn into a 2048 canvas with vector roads on top
  const MW = 5700, MX0 = -2800, MZ0 = -2800, MS = 2048;
  let mapImg = null;
  G.mapHooks = G.mapHooks || [];   // other modules: fn(ctx, X, Z, k) to draw their stuff on the map
  function buildMap() {
    const c = G.cv(MS, MS), g = c.getContext('2d'), k = MS / MW;
    const X = (x) => (x - MX0) * k, Z = (z) => (z - MZ0) * k;
    const TS = 1024, tk = TS / MW, tc = G.cv(TS, TS), tg = tc.getContext('2d'), img = tg.createImageData(TS, TS);
    const tH = G.baseTerrain || G.terrain;
    for (let py = 0; py < TS; py++) for (let px = 0; px < TS; px++) {
      const x = MX0 + (px + 0.5) / tk, z = MZ0 + (py + 0.5) / tk, h = tH(x, z), i = (py * TS + px) * 4; let r, gg, b;
      if (h < G.WL) { const d = G.clamp((G.WL - h) / 12, 0, 1); r = 40 - d * 20; gg = 130 - d * 60; b = 170 - d * 40; }
      else if (G.World.landSD(x, z) < 34) { const sk = G.World.sandK(x, z); r = 150 + 82 * sk; gg = 142 + 68 * sk; b = 118 + 42 * sk; }
      else if (x > G.X0 - 10 && x < G.PROM.x0 && Math.abs(z) < G.ZMAX + 10) { r = 74; gg = 80; b = 84; }
      else {
        const zq = G.World.zoneAt(x, z), kd = zq ? zq.kind : '', des = 0, sh = G.clamp(h / 200, 0, 1), tone = { centro: [168, 170, 176], city: [168, 170, 176], popular: [186, 172, 148], quebrada: [178, 150, 96], industrial: [150, 150, 152], airport: [140, 144, 150], military: [120, 132, 92], bairro: [150, 178, 122], nobre: [132, 186, 112], rich: [142, 184, 118], park: [92, 150, 78], orla: [156, 178, 140], noturna: [150, 132, 172], golf: [92, 160, 74] }[kd]; if (tone) { img.data[i] = tone[0]; img.data[i + 1] = tone[1]; img.data[i + 2] = tone[2]; img.data[i + 3] = 255; continue; }
        r = G.lerp(G.lerp(86, 196, des), 150, sh * sh); gg = G.lerp(G.lerp(124, 160, des), 140, sh * sh); b = G.lerp(G.lerp(70, 100, des), 130, sh * sh);
        const sl = (tH(x + 8, z) - h) * 2.2; r += sl; gg += sl; b += sl; // hill shading
      }
      img.data[i] = r; img.data[i + 1] = gg; img.data[i + 2] = b; img.data[i + 3] = 255;
    }
    { const e = G.cv(TS, TS), eg = e.getContext('2d'), im2 = eg.createImageData(TS, TS), a = img.data, b = im2.data; for (let i = 0; i < a.length; i += 4) { const r = a[i], v = a[i + 1], z = a[i + 2], agua = z > v * 1.12 && z > r * 1.6, areia = !agua && r > v * 1.05 && r > 175, verde = !agua && !areia && v > r * 1.12 && v > z * 1.2; const c = agua ? [24, 74, 98] : areia ? [122, 112, 84] : verde ? [50, 74, 52] : [52, 57, 64]; b[i] = c[0]; b[i + 1] = c[1]; b[i + 2] = c[2]; b[i + 3] = 255; } eg.putImageData(im2, 0, 0); G.NavBase = { c: e, x0: MX0, z0: MZ0, k: tk }; }
    tg.putImageData(img, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(tc, 0, 0, MS, MS);
    for (let i = 0; i < G.NX - 1; i++) for (let j = 0; j < G.NZ - 1; j++) {
      const [bx, bz] = G.blockCenter(i, j); g.fillStyle = (G.parkSet && G.parkSet.has(i + ',' + j)) ? '#4d8a45' : '#9aa0a6';
      g.fillRect(X(bx - 42), Z(bz - 42), 84 * k, 84 * k);
    }
    if (G.World) for (const zn of []) { g.fillStyle = { city: 'rgba(150,152,158,.55)', poor: 'rgba(170,120,90,.55)', favela: 'rgba(180,110,80,.6)', rich: 'rgba(120,170,120,.5)', airport: 'rgba(120,120,120,.5)', military: 'rgba(90,110,70,.6)', town: 'rgba(200,170,130,.5)' }[zn.kind] || 'rgba(150,150,150,.4)'; g.fillRect(X(zn.x0), Z(zn.z0), (zn.x1 - zn.x0) * k, (zn.z1 - zn.z0) * k); }
    if (G.ROAD) { g.strokeStyle = '#3c3d40'; g.lineWidth = Math.max(2, 12 * k * 1.6); g.lineJoin = 'round'; g.beginPath(); G.ROAD.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.stroke(); g.fillStyle = '#d9a46b'; g.beginPath(); g.arc(X(G.VILLAGE.x), Z(G.VILLAGE.z), 60 * k, 0, 7); g.fill(); }
    if (G.Obra) for (const l of G.Obra.lots) { if (l.m.sink || l.kind === 'sitio' && !l.m.big) continue; g.save(); g.translate(X(l.x), Z(l.z)); g.rotate(-l.a); const t = l.kind; g.fillStyle = l.m.tall ? '#6f7f92' : t === 'quebrada' ? '#a8664a' : t === 'orla' ? '#d9dce0' : t === 'industrial' ? '#8a8f94' : t === 'nobre' ? '#e6d9c2' : t === 'sitio' ? '#c9a25a' : '#c98d6e'; const q = Math.max(1.2, (l.w - 3) * k); g.fillRect(-q / 2, -(l.d - 2) * k, q, (l.d - 4) * k); g.restore(); }
    if (G.Sites) for (const l of G.Obra.lots) if (l.m.sink) { g.save(); g.translate(X(l.x), Z(l.z)); g.rotate(-l.a); g.fillStyle = '#55585c'; g.fillRect(-l.w / 2 * k, -l.d * k, l.w * k, l.d * k); g.restore(); }
    if (G.World && G.World.LAGOS) for (const L of G.World.LAGOS) { g.fillStyle = '#3f9fc0'; g.beginPath(); L.P.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.fill(); }
    if (G.World) for (const r of G.World.roads.slice().sort((a, b) => a.w - b.w)) {
      g.lineJoin = g.lineCap = 'round'; g.beginPath(); r.P.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))));
      if (r.type === 'hwy') { g.strokeStyle = '#2b2c30'; g.lineWidth = Math.max(4, r.w * k * 1.8); g.stroke(); g.strokeStyle = '#e8b64a'; g.lineWidth = Math.max(1.5, r.w * k * 0.5); g.stroke(); }
      else { g.strokeStyle = r.type === 'dirt' ? '#8a6a46' : '#3c3d40'; g.lineWidth = Math.max(1.6, r.w * k * 1.3); g.stroke(); }
    }
    if (G.World && G.World.rails) for (const r of G.World.rails) { g.setLineDash([6, 4]); g.strokeStyle = '#5b4636'; g.lineWidth = 2.5; g.beginPath(); r.P.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.stroke(); g.setLineDash([]); }
    g.fillStyle = '#c7b8a0'; g.fillRect(X(G.PROM.x0), Z(-1150), Math.max(1, (G.PROM.x1 - G.PROM.x0) * k), 2300 * k);
    g.fillStyle = '#8a6a4a'; g.fillRect(X(G.PIER.x0), Z(-G.PIER.hw), (G.PIER.x1 - G.PIER.x0) * k, G.PIER.hw * 2 * k);
    const p = G.PIER.plat; g.fillRect(X(p.x0), Z(p.z0), (p.x1 - p.x0) * k, (p.z1 - p.z0) * k);
    g.strokeStyle = '#ff5a8a'; g.lineWidth = 2; g.beginPath(); g.arc(X(G.FERRIS.x), Z(G.FERRIS.z), 4, 0, 7); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(X(G.LIGHTHOUSE.x), Z(G.LIGHTHOUSE.z), 3, 0, 7); g.fill();
    mapImg = c;
  }
  const mini = $('mini'), mg = mini.getContext('2d');
  function drawMini() { if (mapImg && G.Nav) G.Nav.draw(mini, mg, cam, frames); }

  // ---------------------------------------------------------------- fast travel (big map)
  const bigmap = $('bigmap'), bm = $('bm'), bg = bm.getContext('2d');
  const BM = { cx: 0, cz: 0, scale: 1, sel: null, open: false };
  const DEST = (G.DEST = {});
  function openMap() {
    if (!mapImg) return;
    const P = G.Player, o = P.vehicle || P;
    categoriasMapa(); $('bmPlace').classList.remove('on'); BM.open = true; BM.openT = performance.now(); bigmap.classList.add('on'); BM.sel = null; $('bmGo').style.display = 'none'; $('bmRoute').style.display = 'none'; $('bmClear').style.display = G.GPS && G.GPS.route ? 'block' : 'none';
    bm.width = innerWidth * Math.min(2, devicePixelRatio || 1); bm.height = innerHeight * Math.min(2, devicePixelRatio || 1);
    BM.cx = o.x; BM.cz = o.z; BM.scale = Math.min(bm.width, bm.height) / 2600; drawBig();
  }
  const closeMap = () => { BM.open = false; bigmap.classList.remove('on'); if (BM.pickCb) { BM.pickCb = null; $('bmGo').textContent = 'CONFIRMAR DESTINO'; } };
  const w2s = (x, z) => [bm.width / 2 + (x - BM.cx) * BM.scale, bm.height / 2 + (z - BM.cz) * BM.scale];
  const s2w = (sx, sy) => [BM.cx + (sx - bm.width / 2) / BM.scale, BM.cz + (sy - bm.height / 2) / BM.scale];
  function drawBig() {
    const W = bm.width, H = bm.height, k = MS / MW; bg.fillStyle = '#1c5f7a'; bg.fillRect(0, 0, W, H);
    const [ox, oy] = w2s(MX0, MZ0); bg.imageSmoothingEnabled = true; bg.drawImage(mapImg, ox, oy, MW * BM.scale, MW * BM.scale);
    const lab = (t, x, z) => { const [sx, sy] = w2s(x, z); bg.font = `bold ${Math.round(16 * (W / innerWidth))}px "Barlow Condensed",sans-serif`; bg.textAlign = 'center'; bg.fillStyle = '#fff'; bg.strokeStyle = 'rgba(0,0,0,.7)'; bg.lineWidth = 4; bg.strokeText(t, sx, sy); bg.fillText(t, sx, sy); };
    if (G.World) for (const zn of G.World.zones) { let x = 0, z = 0; for (const q of zn.poly) { x += q[0]; z += q[1]; } lab(zn.name.toUpperCase(), x / zn.poly.length, z / zn.poly.length); }
    for (const p of mapaLugares()) if (filtroMapa === 'todos' || filtroMapa === p.cat) { const [x,z] = w2s(p.x,p.z); if (x >= -30 && z >= -30 && x <= W+30 && z <= H+30) desenhaLugar(bg,p,x,z,W/innerWidth); }
    if (G.GPS) G.GPS.draw(bg, w2s, 5 * (W / innerWidth));
    const P = G.Player, o = P.vehicle || P, [px, py] = w2s(o.x, o.z), u = W / innerWidth;
    bg.save(); bg.translate(px, py); bg.rotate(-o.h + Math.PI); bg.fillStyle = '#fff'; bg.strokeStyle = '#000'; bg.lineWidth = 3; bg.beginPath(); bg.moveTo(0, -14 * u); bg.lineTo(10 * u, 11 * u); bg.lineTo(0, 5 * u); bg.lineTo(-10 * u, 11 * u); bg.closePath(); bg.stroke(); bg.fill(); bg.restore();
    if (BM.sel) { const [sx, sy] = w2s(BM.sel[0], BM.sel[1]); bg.fillStyle = '#ff3d6e'; bg.strokeStyle = '#fff'; bg.lineWidth = 3 * u; bg.beginPath(); bg.arc(sx, sy - 18 * u, 11 * u, Math.PI * 0.85, Math.PI * 2.15); bg.lineTo(sx, sy); bg.closePath(); bg.fill(); bg.stroke(); }
  }
  // free spot near (x,z): not inside a collider; vehicles also need land (cars) or water (jet ski)
  function freeSpot(x, z, kind) {
    for (let r = 0; r < 200; r += 4) for (let a = 0; a < (r ? 12 : 1); a++) {
      const px = x + Math.cos(a / 12 * 6.283) * r, pz = z + Math.sin(a / 12 * 6.283) * r, o = { x: px, z: pz };
      const gy = G.ground(px, pz);
      if (G.pushOut(o, kind ? 2.6 : 1, gy + 0.6)) continue; // colliders have a height range: test at the local ground
      if (r < 160 && kind !== 'jet' && Math.max(Math.abs(G.ground(px + 3, pz) - gy), Math.abs(G.ground(px - 3, pz) - gy), Math.abs(G.ground(px, pz + 3) - gy), Math.abs(G.ground(px, pz - 3) - gy)) > 1.1) continue; // not on a cliff
      if (G.Veh && G.Veh.pushOut({ x: px, z: pz }, kind ? 2.5 : 0.6)) continue;
      const deep = G.isDeepWater(px, pz, kind === 'jet' ? 0.6 : 1.0);
      if (kind !== 'jet' && deep) continue; if (kind === 'jet' && !deep) continue;
      return [px, pz];
    }
    return [x, z];
  }
  // GTA V-style "switch": the camera flies up into the sky, glides over the island to the
  // destination while the terrain/districts there are streamed in, then drops down to the player.
  // look where there is room for the camera behind the player
  function openYaw(x, z) {
    const y = G.ground(x, z) + 1.6; let best = cam.yaw, bs = -1;
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, bx = x - Math.sin(a) * 8, bz = z - Math.cos(a) * 8, s = Math.min(G.rayCols(x, y, z, bx, y + 1.5, bz), 1) * 2 + Math.min(G.rayCols(x, y, z, x + Math.sin(a) * 25, y, z + Math.cos(a) * 25), 1) - Math.max(0, G.ground(bx, bz) - y) * 0.4; if (s > bs + 0.01) { bs = s; best = a; } }
    return best;
  }
  function skyTravel(x, z, done) {
    closeMap(); $('fade').style.opacity = 0; // it is a flight: nothing may stay black in front of it
    const P = G.Player, o = P.vehicle || P, from = camera.position.clone(), H = 420;
    const [tx, tz] = freeSpot(x, z, P.vehicle ? P.vehicle.kind : null);
    const up = new T.Vector3(o.x, Math.max(from.y, G.ground(o.x, o.z)) + H, o.z + 1), over = new T.Vector3(tx, G.ground(tx, tz) + H, tz + 1);
    const yaw1 = P.vehicle ? cam.yaw : openYaw(tx, tz); let t = 0, moved = false; const D = Math.hypot(tx - o.x, tz - o.z), T1 = 1.1, T2 = G.clamp(D / 2600, 0.9, 2.2), T3 = 1.2;
    const look = new T.Vector3(), ease = (k) => k * k * (3 - 2 * k);
    G.travelling = true; G.toast('Indo para: ' + zoneName(tx, tz), 2.4);
    G.camOverride = (dt) => {
      t += Math.min(dt, 0.05);
      if (t < T1) { const k = ease(t / T1); camera.position.lerpVectors(from, up, k); look.set(o.x, o.y, o.z); }
      else if (t < T1 + T2) {
        const k = ease((t - T1) / T2); camera.position.lerpVectors(up, over, k); look.set(camera.position.x, 0, camera.position.z - 1);
        if (!moved && k > 0.5) { // teleport the player halfway, while nobody can see him
          moved = true; cam.yaw = yaw1; cam.pitch = 0.2; if (!P.vehicle) P.h = yaw1; const v = P.vehicle;
          if (v && v.fake && G.Train) { G.Train.riding = false; P.exitVehicle({ x: tx, z: tz, h: 0 }); }
          if (P.vehicle) { const w = P.vehicle; w.x = tx; w.z = tz; w.vx = w.vz = w.vf = w.vy = 0; w.spin = 0; w.y = w.kind === 'jet' ? G.WL : G.ground(tx, tz) + 0.3; w.pg = G.smoothGround(tx, tz); w.air = 0.01; }
          else { P.x = tx; P.z = tz; P.y = G.ground(tx, tz) + 0.05; P.vx = P.vz = P.vy = 0; }
        }
        if (G.World && G.World.prefetch) G.World.prefetch(tx, tz);
      } else if (t < T1 + T2 + T3) {
        if (G.World && G.World.prefetch && !G.World.prefetch(tx, tz) && t < T1 + T2 + 0.05) { t -= Math.min(dt, 0.05); } // wait up high until the place is ready
        const k = ease((t - T1 - T2) / T3), q = P.vehicle || P, end = new T.Vector3(q.x - Math.sin(cam.yaw) * 6, q.y + 3, q.z - Math.cos(cam.yaw) * 6);
        camera.position.lerpVectors(over, end, k); look.set(q.x, q.y + 1.4, q.z).lerp(look.set(q.x, q.y + 1.4, q.z), 1);
      } else { G.camOverride = null; G.travelling = false; cam.init = 0; zoneT = 0; lastZone = ''; G.toast('Chegou: ' + zoneName(tx, tz), 2); if (typeof done === 'function') done(tx, tz); return false; }
      camera.lookAt(look); return true;
    };
  }
  function travel(x, z, done, direto) { // direto: no flight over the city, just a cut to black (hospital)
    if (G.Forca && G.Forca.portaFora) { const q = G.Forca.portaFora(x, z); if (q) { x = q[0]; z = q[1]; } } // never inside a restricted area
    { const P = G.Player, o = P.vehicle || P; if (!QS.get('shot') && !direto && Math.hypot(x - o.x, z - o.z) > 350 && !G.camOverride) return skyTravel(x, z, done); }
    closeMap(); const f = $('fade'); f.style.opacity = 1;
    setTimeout(() => {
      if (G.Player.vehicle && G.Player.vehicle.fake && G.Train) { G.Train.riding = false; G.Player.exitVehicle({ x, z, h: 0 }); }
      const P = G.Player, v = P.vehicle, [tx, tz] = freeSpot(x, z, v ? v.kind : null);
      if (v) { v.x = tx; v.z = tz; v.vx = v.vz = v.vf = v.vy = 0; v.spin = 0; v.y = v.kind === 'jet' ? G.WL : G.ground(tx, tz) + 0.3; v.pg = G.smoothGround(tx, tz); v.air = 0.01; }
      else { P.x = tx; P.z = tz; P.y = G.ground(tx, tz) + 0.05; P.vx = P.vz = P.vy = 0; }
      cam.init = 0; G.toast('Chegou: ' + zoneName(tx, tz), 2); zoneT = 0; lastZone = '';
      let n = 0; const abre = () => { let ok = true; try { G.focus.set(tx, P.y, tz); if (G.Sol && G.Sol.foco) G.Sol.foco(tx, tz, n === 0); if (G.World && G.World.prefetch) ok = G.World.prefetch(tx, tz); } catch (e) { ok = true; } if (!ok && ++n < 45) return setTimeout(abre, 60); f.style.opacity = 0; if (typeof done === 'function') done(tx, tz); }; setTimeout(abre, 250); // opens when the ground is there, 3 s at most
    }, 380);
  }
  // open when the finger lifts, and ignore FECHAR for a moment: it sits right under the minimap, so the same tap used to close the map again
  $('mini').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); }); $('mini').addEventListener('click', (e) => { e.stopPropagation(); openMap(); });
  $('bmClose').addEventListener('click', () => { if (performance.now() - BM.openT > 450) closeMap(); });
  $('bmCfg').addEventListener('click', () => { closeMap(); if (G.Settings) G.Settings.open(); });
  $('bmRoute').addEventListener('click', () => { if (BM.sel && G.GPS) { G.GPS.set(BM.sel[0], BM.sel[1]); closeMap(); } });
  $('bmClear').addEventListener('click', () => { if (G.GPS) G.GPS.clear(); drawBig(); $('bmClear').style.display = 'none'; });
  $('bmGo').addEventListener('click', () => { if (!BM.sel || !BM.pickCb) return; const cb = BM.pickCb; BM.pickCb = null; closeMap(); cb(BM.sel[0], BM.sel[1]); });
  G.pickOnMap = (cb) => { openMap(); BM.pickCb = cb; $('bmGo').textContent = 'CONFIRMAR DESTINO'; };
  G.zoneName = (x, z) => zoneName(x, z);
  if (G.Sites && G.Sites.travel) G.Sites.travel();
  function quickMap(x, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    // a shortcut only points at the place: route on the map, or destination of the taxi
    BM.sel = [x, z]; BM.cx = x; BM.cz = z; $('bmGo').style.display = BM.pickCb ? 'block' : 'none'; $('bmRoute').style.display = BM.pickCb ? 'none' : 'block'; drawBig();
  }
  for (const c of document.querySelectorAll('[data-go]')) c.addEventListener('click', () => { const d = c.dataset.go === 'loja' && G.SHOP ? [G.SHOP.x + 3, G.SHOP.z] : DEST[c.dataset.go]; if (c.dataset.go === 'campinho' && G.pitch) { const [i, j] = G.pitch.split(',').map(Number); const [bx, bz] = G.blockCenter(i, j); quickMap(bx, bz - 38); } else if (d) quickMap(d[0], d[1]); });
  { // pan / pinch / tap on the big map
    const pts = new Map(); let moved = 0, pinch0 = 0, scale0 = 1;
    bm.addEventListener('pointerdown', (e) => { bm.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); scale0 = BM.scale; } });
    bm.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return; const [x0, y0] = pts.get(e.pointerId), r = bm.width / innerWidth;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) { const [a, b] = [...pts.values()]; BM.scale = G.clamp(scale0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch0, 0.15, 6); moved = 99; }
      else { const dx = e.clientX - x0, dy = e.clientY - y0; moved += Math.abs(dx) + Math.abs(dy); if (moved > 8) { BM.cx -= dx * r / BM.scale; BM.cz -= dy * r / BM.scale; } }
      drawBig();
    });
    const up = (e) => { if (pts.size === 1 && moved <= 8) { const r = bm.width / innerWidth; const xy = s2w(e.clientX * r, e.clientY * r); const candidatos = mapaLugares().filter(p => filtroMapa === 'todos' || filtroMapa === p.cat); const lugar = candidatos.map(p => ({p,d:Math.hypot(p.x-xy[0],p.z-xy[1])})).sort((a,b)=>a.d-b.d || Number(b.p.cat==='historia')-Number(a.p.cat==='historia'))[0]; const escolhido = lugar && lugar.d < 28*r/BM.scale ? lugar.p : null; BM.sel = escolhido ? [escolhido.x,escolhido.z] : xy; const box=$('bmPlace'); box.classList.toggle('on',!!escolhido); if (escolhido) { const o=G.Player.vehicle||G.Player, d=Math.hypot(o.x-escolhido.x,o.z-escolhido.z); box.replaceChildren(document.createTextNode(escolhido.name)); const small=document.createElement('small');small.textContent=(d>=1000?(d/1000).toFixed(1)+' km':Math.round(d)+' m')+' · disponível';box.appendChild(small); } $('bmGo').style.display = BM.pickCb ? 'block' : 'none'; if (!BM.pickCb) $('bmRoute').style.display = 'block'; drawBig(); } pts.delete(e.pointerId); };
    bm.addEventListener('pointerup', up); bm.addEventListener('pointercancel', (e) => pts.delete(e.pointerId));
    bm.addEventListener('wheel', (e) => { e.preventDefault(); BM.scale = G.clamp(BM.scale * (e.deltaY < 0 ? 1.15 : 0.87), 0.15, 6); drawBig(); }, { passive: false });
    addEventListener('keydown', (e) => { if (e.code === 'KeyM') BM.open ? closeMap() : openMap(); if (e.code === 'Escape') closeMap(); });
  }
  G.travel = travel; G.freeSpot = freeSpot; G.openYaw = openYaw;

  // ---------------------------------------------------------------- HUD per frame
  let lastMode = '';
  function updateHUD(dt) {
    const P = G.Player, v = P.vehicle;
    const temN = false, /* nitro is out of the game for now (G.NITRO) */ mode = v ? v.kind + (temN ? '+n' : '') : P.swim ? 'swim' : 'foot'; // only cars and jet skis carry nitro
    if (mode !== lastMode) {
      lastMode = mode;
      const L = v && v.fake ? ['', '', '', '', ''] : v ? ['ACELERAR', 'RÉ', 'FREIO DE MÃO', v.btnD !== undefined ? v.btnD : v.kind === 'moto' || v.kind === 'bike' ? 'EMPINAR' : temN ? 'NITRO' : '', v.kind === 'bike' ? '' : 'BUZINA'] : (mode === 'swim' ? ['SUBIR', 'NADAR+', 'MERGULHAR', '', ''] : ['PULAR', 'CORRER', '', '', '']);
      ['bA', 'bB', 'bC', 'bD', 'bE'].forEach((id, i) => { if (G.HudBtn) G.HudBtn($(id), L[i]); else $(id).textContent = L[i]; $(id).style.display = L[i] ? 'grid' : 'none'; });
      $('speed').style.display = v ? 'block' : 'none'; $('nitro').style.display = temN ? 'block' : 'none'; $('bD').style.backgroundImage = ''; $('bD')._n = -1;
    }
    if (v) { const d = v.drv, r = $('rev'); r.style.display = d ? 'block' : 'none'; if (d) { r.firstChild.style.width = Math.min(100, d.rpm / 68).toFixed(0) + '%'; r.firstChild.style.background = d.rpm > 6200 ? '#ff4d3d' : '#fff'; } $('gear').textContent = d ? (v.vf < -0.6 ? 'R · ' : d.gear + 1 + 'ª · ') : ''; $('kmh').textContent = Math.round(Math.abs(v.vf || 0) * 3.6); if (temN) { const q = Math.round((v.nitro ?? 1) * 50) * 2, e = $('bD'), k = q + (v.nitroOn ? 1000 : 0); if (e._n !== k) { e._n = k; const col = v.nitroOn ? '#ffb03a' : q < 10 ? '#ff4d3d' : '#29b6ff'; $('nitroBar').style.width = q + '%'; $('nitroBar').style.background = col; e.style.backgroundImage = `linear-gradient(0deg,${col}99 ${q}%,transparent ${q}%)`; } } }
    const near = !v && G.Veh ? G.Veh.nearest(P.x, P.z, 5.5) : null;
    const b = $('bAct'); let sair = false;
    if (G.actLabel) { b.style.display = 'block'; b.textContent = G.actLabel; G.actLabel = null; }
    else if (G.trainHint !== undefined && (G.trainHint || (v && v.fake))) { b.style.display = G.trainHint ? 'block' : 'none'; if (G.trainHint) b.textContent = G.trainHint; }
    else if (v) { sair = true; b.style.display = 'block'; if (b.textContent !== 'SAIR') { if (G.HudBtn) G.HudBtn(b, 'SAIR'); else b.textContent = 'SAIR'; } }
    else if (near) { b.style.display = 'block'; b.textContent = near.kind === 'jet' ? 'PILOTAR JET SKI' : 'ENTRAR NO CARRO'; }
    else b.style.display = 'none';
    if (sair !== b._sair) { b._sair = sair; b.classList.toggle('sair', sair); }
    if (msgT > 0) { msgT -= dt; if (msgT <= 0) $('msg').style.opacity = 0; }
    zoneT -= dt;
    if (zoneT <= 0) {
      zoneT = 1; const o = v || P, z = zoneName(o.x, o.z);
      if (z !== lastZone) { lastZone = z; const e = $('zone'); e.textContent = z; e.style.opacity = 1; setTimeout(() => (e.style.opacity = 0), 2600); }
      if (sfx.ambient) { const dc = Math.abs(o.x - G.coastX(o.z)); sfx.ambient(G.clamp(1 - dc / 260, 0, 1) * 0.22, G.clamp(1 - Math.abs(o.x - 0) / 900, 0, 1) * 0.05); }
    }
  }

  // ---------------------------------------------------------------- enter / exit vehicles
  function handleAct() {
    if (!inp.act) return; inp.act = 0;
    const P = G.Player; if (!P || !G.Veh) return;
    if (G.onAct && G.onAct()) return; // phone services (taxi boarding / leaving a ride) take the button first
    if (P.vehicle) { const v = P.vehicle; if (Math.abs(v.vf || 0) > 9 && v.kind === 'car') { G.toast('Freia antes de sair!', 1.2); return; } const at = G.Veh.exit(v); P.exitVehicle(at); G.sfx.play('door'); G.sfx.engine(false); G.sfx.horn(false); }
    else { const v = G.Veh.nearest(P.x, P.z, 5.5); if (v) { G.Veh.enter(v); P.enterVehicle(v); G.sfx.play('door'); cam.yaw = v.h; } }
  }

  // ---------------------------------------------------------------- distance culling for big static instanced sets
  // Every 0.4 s, instances farther than a per-mesh radius from the camera are compacted out of the buffers
  // (all instanced attributes are reordered together), so they cost nothing in the main, shadow and mirror passes.
  const culled = [];
  G.autoCull = () => { const lows = [];
    G.scene.traverse((m) => {
      if (!m.isInstancedMesh || m.count < 40 || m.userData.noCull) return;
      if (m.parent !== G.scene || m.position.lengthSq() > 1e-6 || m.rotation.y || m.scale.x !== 1) return; // instance positions must be world positions
      if (m.instanceMatrix.usage === T.DynamicDrawUsage) return;   // moving things (cars, people, pickups) manage themselves
      if (m === G.pkMesh) return;
      const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
      let sMax = 0; const a = m.instanceMatrix.array;
      for (let i = 0; i < m.count; i++) { const o = i * 16; sMax = Math.max(sMax, Math.hypot(a[o], a[o + 1], a[o + 2]), Math.hypot(a[o + 4], a[o + 5], a[o + 6]), Math.hypot(a[o + 8], a[o + 9], a[o + 10])); }
      const r = g.boundingSphere.radius * sMax;
      if (!isFinite(r) || (r > 30 && !m.userData.maxD)) return;                          // only small repeated props get culled; buildings, plates, roads stay                                          // big stuff (sidewalk plates, buildings) stays
      const maxD = m.userData.maxD || G.clamp(r * 80, 240, 900);
      const attrs = [m.instanceMatrix]; if (m.instanceColor) attrs.push(m.instanceColor);
      for (const k in g.attributes) if (g.attributes[k].isInstancedBufferAttribute) attrs.push(g.attributes[k]);
      const n = m.count, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) pos[i * 3 + q] = m.instanceMatrix.array[i * 16 + 12 + q];
      const e = { m, n, r, cast: m.castShadow, maxD2: maxD * maxD, lowD2: Infinity, pos, attrs: attrs.map((a) => ({ a, src: a.array.slice(), sz: a.itemSize })) };
      const lw = m.userData.low; if (lw) { const l = (e.low = new T.InstancedMesh(lw.geo, m.material, n)); if (m.instanceColor) l.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3); l.frustumCulled = false; l.castShadow = m.castShadow; l.receiveShadow = m.receiveShadow; l.customDepthMaterial = m.customDepthMaterial; l.userData.noCull = true; l.count = 0; e.lowD2 = lw.d * lw.d; lows.push(l); if (G.noReflect.includes(m)) G.noReflect.push(l);
        e.lowAttrs = [{ a: l.instanceMatrix, src: e.attrs[0].src, sz: 16 }]; if (l.instanceColor) e.lowAttrs.push({ a: l.instanceColor, src: e.attrs[1].src, sz: 3 }); }
      if (e.cast) { G.shadowSets.add(m); m.userData.ns = n; if (e.low) { G.shadowSets.add(e.low); e.low.userData.ns = 0; } }
      culled.push(e);
    }); for (const l of lows) scene.add(l);
  };
  // Each set is split in up to 4 packed groups: near + can cast a shadow into view, near, far (low-poly copy, when
  // mesh.userData.low is given) + shadow, far. The work is spread over frames; teleports refresh everything at once.
  let cullI = 0; const lastC = { x: 1e9, z: 1e9 }, ordA = [], ordB = [], ordC = [], ordD = [];
  function cullOne(c, cx, cz, vd) {
    const f = G.focus, L = G.lightDir, cast = c.m.castShadow || c.cast, sr = (G.sun.shadow.camera.right * 1.42 + c.r) ** 2, small = c.r < 1.3 ? 2500 : 1e12, lowD = c.lowD2;
    ordA.length = ordB.length = ordC.length = ordD.length = 0; vd *= G.lodK ? G.lodK * G.lodK : 1; const CN = G.cone, cr = c.r + 12;
    for (let i = 0; i < c.n; i++) {
      const x = c.pos[i * 3], y = c.pos[i * 3 + 1], z = c.pos[i * 3 + 2], dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz; if (d2 > c.maxD2 * vd) continue;
      let sh = false; if (cast) { const px = x - f.x, py = y - f.y, pz = z - f.z, p2 = px * px + py * py + pz * pz; if (p2 < small) { const k = px * L.x + py * L.y + pz * L.z; sh = p2 - k * k < sr; } }
      if (!sh && CN && dx * CN.x + dz * CN.z < CN.k * Math.sqrt(d2) - cr) continue; // behind the camera and throwing no shadow into view
      (d2 > lowD ? (sh ? ordC : ordD) : sh ? ordA : ordB).push(i);
    }
    const fill = (m, attrs, A1, B1) => {
      const k = A1.length + B1.length; m.userData.ns = A1.length; let P = m.userData.ord, same = P && P.k === k; if (!P) P = m.userData.ord = { k: -1, a: new Int32Array(c.n) };
      for (let j = 0; j < k; j++) { const i = j < A1.length ? A1[j] : B1[j - A1.length]; if (P.a[j] !== i) { P.a[j] = i; same = false; } }
      if (same) return; P.k = k; m.count = k;
      for (const A of attrs) { const D = A.a.array, S = A.src, z = A.sz; for (let j = 0; j < k; j++) { const s = P.a[j] * z, t = j * z; for (let q = 0; q < z; q++) D[t + q] = S[s + q]; } A.a.updateRange.offset = 0; A.a.updateRange.count = k * z; A.a.needsUpdate = true; }
    };
    fill(c.m, c.attrs, ordA, ordB); if (c.low) fill(c.low, c.lowAttrs, ordC, ordD);
  }
  function runCull() {
    const cx = camera.position.x, cz = camera.position.z, vd = G.CFG ? G.CFG.dist * G.CFG.dist : 1; if (!culled.length) return;
    const all = Math.hypot(cx - lastC.x, cz - lastC.z) > 25; lastC.x = cx; lastC.z = cz; const giro = G.coneUpdate ? G.coneUpdate() : 0;
    let left = all || giro > 1 ? 1e9 : giro ? 12000 : 2500, k = culled.length; while (k-- > 0 && left > 0) { const c = culled[cullI++ % culled.length]; left -= c.n; cullOne(c, cx, cz, vd); }
  }
  G.cullStats = () => culled.map((c) => [c.m.name || c.m.geometry.type, c.m.count + '/' + c.n, Math.round(Math.sqrt(c.maxD2))]);

  // ---------------------------------------------------------------- boot
  let clock = 0, started = false, frames = 0;
  const setP = (p) => { if (window.LOAD) LOAD.to(p); }; // loading bar (index.html); module names are never shown
  async function boot() {
    const step = () => (window.LOAD ? LOAD.frame() : new Promise((r) => setTimeout(r, 0)));
    setP(4, 'Erguendo o terreno…'); await step();
    G.buildGround(); G.applyQuality();
    G.timeIdx = QS.get('time') ? +QS.get('time') : (store.t ?? 1);
    const n = G.mods.length;
    for (let i = 0; i < n; i++) {
      const m = G.mods[i];
      setP(8 + (i / n) * 80, m.label || 'Construindo ' + m.name + '…'); await step();
      try { if (m.init) await m.init((f, s) => setP(8 + ((i + f) / n) * 80, s || m.label)); }
      catch (e) { console.error('[init ' + m.name + ']', e); }
    }
    setP(90, 'Pintando o céu…'); await step();
    buildPickups(); buildMap();
    if (G.groundMesh) G.noReflect.push(G.groundMesh); // sea floor/sand barely shows in the mirror; saves ~157k tris per frame
    G.applyTime(G.timeIdx); $('bTime').textContent = G.PRESETS[G.timeIdx].n;
    // sanitize any geometry with invalid (NaN) vertices so bounds/culling stay valid
    G.scene.traverse((o) => { const pa = o.geometry && o.geometry.attributes && o.geometry.attributes.position; if (!pa) return; let bad = false; const a = pa.array; for (let i = 0; i < a.length; i++) if (!isFinite(a[i])) { a[i] = 0; bad = true; } if (bad) { pa.needsUpdate = true; o.geometry.computeBoundingSphere(); o.geometry.computeBoundingBox(); } });
    G.autoCull();
    // warm up shaders
    G.coreUpdate(0, 0); updateCamera(0.016);
    if (G.warmTarget) G.warmTarget(); // compile the variants that are really drawn (the HDR target uses other output settings than the screen)
    renderer.compile(scene, camera); renderer.setRenderTarget(null);
    if (window.LOAD) LOAD.done();
    $('play').disabled = false;
    if (SHOT || QS.get('autoplay')) start();
    requestAnimationFrame(loop);
  }
  function start(ev) {
    if (started) return; started = true;
    // a real tap plays the opening (intro.js); scripted starts (?autoplay, test harness) go straight to the game
    const cine = !SHOT && G.Intro && ((ev && ev.isTrusted) || G.Intro.force), S0 = $('start'); if (cine) { S0.classList.add('out'); setTimeout(() => (S0.style.display = 'none'), 560); } else S0.style.display = 'none'; $('hud').classList.add('on'); document.body.classList.add('playing');
    if (!SHOT) { initAudio(); try { if (G.isTouch && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); } catch (e) {} try { screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} }
    if (!(cine && G.Intro.open())) { if (window.MUS) MUS.fade(1.5); if (!SHOT) G.toast('Bem-vindo a Solmar City', 2.5); }
  }
  $('play').addEventListener('click', start);

  let last = performance.now(), dynT = 0;
  function loop(now) {
    requestAnimationFrame(loop); const j0 = performance.now();
    if (G.menuHold && !SHOT && G.menuHold()) { last = now; return; } // start menu covers the screen: nothing to draw
    if (G.paused) { last = now; if (G.pauseDraw > 0) { G.pauseDraw--; G.coreUpdate(0.0001, clock); runCull(); if (G.Veh && G.Veh.compact) G.Veh.compact(); renderer.shadowMap.needsUpdate = true; if (G.render) G.render(); else renderer.render(scene, camera); } return; }
    // 120 and 144 Hz screens call this twice per frame that matters: never more than 60 (30 by choice or when the phone is very hot)
    if (now - last < ((G.CFG && G.CFG.fps30) || G.cap30 ? 30.5 : 13.2)) return;
    let dt = (now - last) / 1000; last = now; if (dt > 0.05) dt = 0.05; if (dt <= 0) dt = 0.001;
    G.rawMs = now - G._pn || 16; G._pn = now; G.frameMs = G.frameMs ? G.frameMs * 0.95 + (dt * 1000) * 0.05 : 16;
    if (SHOT) dt = 1 / 60;
    dt *= G.timeMul || 1; // slow motion while the inventory is open (inventory.js)
    clock += dt; G.clock = clock;
    renderer.info.autoReset = false; renderer.info.reset();
    // shadows: Máximo every frame; Ultra/Equilibrado every 2nd frame (static world, halves the shadow pass)
    if (G.CFG ? G.CFG.shadow < 3 : G.qi < 2) { renderer.shadowMap.autoUpdate = false; { const v = G.Player && G.Player.vehicle, every = G.perfLevel > 2 ? 4 : v ? 2 : G.perfLevel ? 3 : 2; if (frames % every === 0 && !G.noShadowPass) renderer.shadowMap.needsUpdate = true; } } else renderer.shadowMap.autoUpdate = true;
    readInput(); if (G.inputHook) G.inputHook(inp); // cutscenes (intro.js) drive the hero through the same input
    if (started) handleAct();
    for (const m of G.mods) if (m.update) { try { m.update(dt, clock); } catch (e) { if (!m._err) { m._err = 1; console.error('[update ' + m.name + ']', e); } } }
    const P = G.Player;
    if (P) {
      if (!isFinite(P.h)) P.h = 0; if (!isFinite(P.x) || !isFinite(P.z)) { P.x = G.player.x; P.z = G.player.z; P.y = G.ground(P.x, P.z); } // safety net against NaN from any module
      const o = P.vehicle || P; G.focus.set(o.x, o.y, o.z); G.player.x = o.x; G.player.y = o.y; G.player.z = o.z;
      if (SHOT) {
        const s = (window.__cam || SHOT).split(',').map(Number); if (s[6]) { camera.fov = s[6]; camera.updateProjectionMatrix(); } camera.position.set(s[0], s[1], s[2]); camera.lookAt(s[3], s[4], s[5]);
        if (s.length > 6) { camera.fov = s[6]; camera.updateProjectionMatrix(); }
        G.focus.set(s[3], s[4], s[5]);
      } else { G.subQ = 1; G.baixoY = P.y; updateCamera(dt); G.subQ = 0; G.baixoY = null; if (G.afterCam && !G.camOverride) G.afterCam(dt); }
      if (started && !SHOT) { updatePickups(clock); updateHUD(dt); if (frames % 3 === 0) drawMini(); }
      else if (SHOT) updatePickups(clock);
    }
    runCull(); if (G.Veh && G.Veh.compact) G.Veh.compact();
    G.coreUpdate(dt, clock);
    // dynamic resolution fallback (perf.js can take over with G.perfOwned)
    if (!G.perfOwned && started && !SHOT) {
      dynT += dt;
      if (dynT > 2) { dynT = 0; const ms = G.frameMs; let ns = G.dynScale;
        if (ms > 21) ns = Math.max(G.minScale, ns - 0.08); else if (ms < 15.5 && ns < 1) ns = Math.min(1, ns + 0.04);
        if (Math.abs(ns - G.dynScale) > 0.001) { G.dynScale = ns; G.setPR(); } }
    }
    if (G.render) G.render(); else renderer.render(scene, camera);
    frames++; { const j = performance.now() - j0; G.jsMs = G.jsMs ? G.jsMs * 0.95 + j * 0.05 : j; }
    if (frames === 40) window.__ready = true;
    if (frames % 30 === 0 && (QS.get('fps') || (G.CFG && G.CFG.showFps))) $('fps').textContent = (1000 / G.frameMs).toFixed(0) + ' fps · js ' + (G.jsMs || 0).toFixed(1) + ' ms · ' + Math.round(G.dynScale * 100) + '% N' + (G.perfLevel || 0) + ' · ' + renderer.info.render.calls + ' draws';
  }
  // hot reload (artifact republish) keeps where the player was
  const hot = window.claude && window.claude.hot;
  if (hot) hot.snapshot(() => ({ x: G.Player ? G.Player.x : 416, z: G.Player ? G.Player.z : 40, money: G.money, got: G.got, t: G.timeIdx }));
  const go = (d) => { if (d && d.money != null) { G.money = d.money; G.got = d.got || G.got; G.timeIdx = d.t ?? G.timeIdx; G.spawnAt = d; } boot().catch((e) => { console.error(e); if (window.LOAD) LOAD.fail(); }); };
  if (hot && hot.ready) hot.ready(go); else go(hot && hot.data);
})();

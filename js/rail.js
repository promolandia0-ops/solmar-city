// ============================================================================
// SOLMAR CITY — rail.js (owner: lead)
// Railway built on G.World.rails (world.js): ballast bed, steel rails, instanced
// sleepers, viaducts, a lit tunnel under Serra Grande with stone portals,
// three stations, and a passenger train running the line with station stops.
// The player can board at a station (button ENTRAR), ride, and get off at the
// next stop (DESCER) or anywhere when the train is stopped.
// ============================================================================
(function () {
  const G = window.G, T = G.T;
  let line, cum, total, train;
  const CARS = 5, CAR_L = 20, GAP = 1.2, TL = CARS * (CAR_L + GAP), MAXV = 24, ACC = 0.9, DWELL = 22;

  function sampleAt(s) { // position, height, heading along the line at arc length s
    s = G.clamp(s, 0, total);
    let lo = 0, hi = cum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    const t = (s - cum[lo]) / Math.max(1e-6, cum[hi] - cum[lo]), a = line.P[lo], b = line.P[hi];
    return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, y: line.g[lo] + (line.g[hi] - line.g[lo]) * t, h: Math.atan2(b[0] - a[0], b[1] - a[1]), tun: line.tun[lo] && line.tun[hi] };
  }

  function build() {
    line = G.World && G.World.rails && G.World.rails[0]; if (!line) return;
    const P = line.P, N = P.length; cum = [0];
    for (let i = 1; i < N; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    total = cum[N - 1];
    // ---- ballast + rails as ribbons
    const ribbon = (half, yOff, off = 0) => {
      const pos = [], idx = [], uv = [];
      for (let i = 0; i < N; i++) {
        const a = P[Math.max(0, i - 1)], b = P[Math.min(N - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, ux = -dz / l, uz = dx / l;
        const y = line.g[i] + yOff;
        pos.push(P[i][0] + ux * (off - half), y, P[i][1] + uz * (off - half), P[i][0] + ux * (off + half), y, P[i][1] + uz * (off + half)); uv.push(0, cum[i] / 6, 1, cum[i] / 6);
        if (i < N - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      if (g.attributes.normal.getY(0) < 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
      return g;
    };
    const bc = G.cv(64, 256), bg = bc.getContext('2d'), im = bg.createImageData(64, 256);
    for (let i = 0; i < im.data.length; i += 4) { const v = 95 + Math.random() * 70; im.data[i] = v * 1.02; im.data[i + 1] = v * 0.97; im.data[i + 2] = v * 0.9; im.data[i + 3] = 255; }
    bg.putImageData(im, 0, 0);
    const ballastM = new T.MeshStandardMaterial({ map: G.tex(bc), roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3 });
    const ballast = new T.Mesh(ribbon(2.4, 0.18), ballastM); ballast.receiveShadow = true; G.scene.add(ballast);
    const steel = new T.MeshStandardMaterial({ color: 0x8e8a86, roughness: 0.3, metalness: 0.9 });
    const railG = []; for (const o of [-0.72, 0.72]) for (const side of [-0.04, 0.04]) { const r = ribbon(0.035, 0.42, o + side); railG.push(r); }
    // rail tops (thin raised strips): use small boxes along segments instead for visible thickness
    const railBox = [];
    for (let i = 1; i < N; i++) {
      const [ax, az] = P[i - 1], [bx, bz] = P[i], L = Math.hypot(bx - ax, bz - az), ang = Math.atan2(bx - ax, bz - az), y = (line.g[i] + line.g[i - 1]) / 2, pitch = Math.atan2(line.g[i] - line.g[i - 1], L);
      for (const o of [-0.72, 0.72]) { const b = new T.BoxGeometry(0.09, 0.16, L + 0.05); b.rotateX(-pitch); b.translate(o, 0, 0); b.rotateY(ang); b.translate((ax + bx) / 2, y + 0.4, (az + bz) / 2); railBox.push(b); }
    }
    const rails = new T.Mesh(G.merge(railBox), steel); G.scene.add(rails); G.noReflect.push(rails);
    // sleepers
    const nS = Math.floor(total / 0.75), slp = new T.InstancedMesh(new T.BoxGeometry(2.5, 0.16, 0.24), new T.MeshStandardMaterial({ color: 0x5b4a3c, roughness: 0.95 }), nS), m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), one = new T.Vector3(1, 1, 1), v = new T.Vector3();
    for (let k = 0; k < nS; k++) { const p = sampleAt(k * 0.75); e.set(0, p.h, 0); q.setFromEuler(e); m4.compose(v.set(p.x, p.y + 0.28, p.z), q, one); slp.setMatrixAt(k, m4); }
    slp.receiveShadow = true; G.scene.add(slp);
    // ---- viaduct piers + parapets, tunnel tube + portals
    const stone = new T.MeshStandardMaterial({ color: 0x8d877c, roughness: 0.9 }), concrete = new T.MeshStandardMaterial({ color: 0x9c9890, roughness: 0.85 });
    const pierG = [], parG = [], tubeG = [], portalG = [], lampPos = [];
    let inTun = false;
    for (let i = 0; i < N; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(N - 1, i + 1)], ang = Math.atan2(b[0] - a[0], b[1] - a[1]), y = line.g[i];
      if (line.wet[i] && !line.tun[i]) {
        const slab = new T.BoxGeometry(6, 1.0, 8.4); slab.rotateY(ang); slab.translate(P[i][0], y - 0.4, P[i][1]); parG.push(slab);
        for (const sd of [-1, 1]) { const w = new T.BoxGeometry(0.3, 0.9, 8.4); w.translate(sd * 2.85, 0.45, 0); w.rotateY(ang); w.translate(P[i][0], y, P[i][1]); parG.push(w); }
        if (i % 4 === 0 || i % 4 === 2) { const rq = G.roadAt(P[i][0], P[i][1]); if (rq && rq.d < rq.o.w / 2 + 2.4 || (i % 4 === 2 && !(() => { const q0 = G.roadAt(P[i - 2][0], P[i - 2][1]); return q0 && q0.d < q0.o.w / 2 + 2.4; })())) continue; G.addCol(P[i][0] - 1.4, P[i][0] + 1.4, P[i][1] - 1.4, P[i][1] + 1.4, y - 1, true); const gh = G.baseTerrain(P[i][0], P[i][1]), hh = y - 0.9 - gh + 3; if (hh > 2) { const pr = new T.BoxGeometry(3.4, hh, 2.2); pr.rotateY(ang); pr.translate(P[i][0], gh - 3 + hh / 2, P[i][1]); pierG.push(pr); } }
      }
      if (line.tun[i]) {
        // tube: half-hexagon arch section 8 m wide, 7 m tall, open floor (the ballast is the floor)
        const seg = new T.CylinderGeometry(4.2, 4.2, 8.3, 10, 1, true, -Math.PI / 2, Math.PI); seg.rotateZ(Math.PI / 2); seg.rotateY(Math.PI / 2); seg.scale(1, 1.55, 1);
        seg.rotateY(ang); seg.translate(P[i][0], y + 0.2, P[i][1]); tubeG.push(seg);
        if (i % 6 === 0) lampPos.push([P[i][0], y + 5.6, P[i][1]]);
        if (!inTun || (i < N - 1 && !line.tun[i + 1])) { // portal
          const f = new T.BoxGeometry(12, 10, 2.5); const hole = 0; f.translate(0, 4.6, 0);
          const L = new T.BoxGeometry(3, 11.5, 3.2); L.translate(-5.7, 5.2, 0); const R = L.clone(); R.translate(11.4, 0, 0); const top = new T.BoxGeometry(14.4, 4.4, 3.2); top.translate(0, 9.2, 0);
          for (const g of [L, R, top]) { g.rotateY(ang); g.translate(P[i][0], y, P[i][1]); portalG.push(g); }
          f.dispose(); void hole;
        }
        inTun = true;
      } else inTun = false;
    }
    const add = (geos, m, sh = true) => { if (!geos.length) return null; const me = new T.Mesh(G.merge(geos), m); me.castShadow = sh; me.receiveShadow = true; G.scene.add(me); return me; };
    add(pierG, concrete); add(parG, concrete); add(portalG, stone);
    const tubeM = new T.MeshStandardMaterial({ color: 0x6d675e, roughness: 0.95, side: T.BackSide }); tubeM.side = T.DoubleSide;
    const tube = add(tubeG, tubeM, false); if (tube) G.noReflect.push(tube);
    if (lampPos.length) { // tunnel lamps: emissive strips (no real lights)
      const lm = new T.InstancedMesh(new T.BoxGeometry(0.5, 0.15, 1.6), new T.MeshBasicMaterial({ color: new T.Color(3, 2.6, 1.8) }), lampPos.length);
      lampPos.forEach(([x, y, z], k) => { m4.makeTranslation(x, y, z); lm.setMatrixAt(k, m4); }); G.scene.add(lm);
    }
    // ---- stations
    G.World.stations = [];
    const platM = new T.MeshStandardMaterial({ color: 0xb8b2a6, roughness: 0.8 }), roofM = new T.MeshStandardMaterial({ color: 0x2e5d7a, roughness: 0.5, metalness: 0.4 }), postM = new T.MeshStandardMaterial({ color: 0xdedad2, roughness: 0.6 });
    const stG = [], roofG = [], postG = [];
    for (const st of line.stations) {
      const s0 = G.clamp(st.s * total, TL + 40, total - TL - 40), p = sampleAt(s0), c = Math.cos(p.h), sn = Math.sin(p.h);
      const side = 1, px = p.x + c * side * 4.6, pz = p.z - sn * side * 4.6; // platform to the right of the track
      const pl = new T.BoxGeometry(4.4, 1.1, 120); pl.rotateY(p.h); pl.translate(px, p.y + 0.55, pz); stG.push(pl);
      const rf = new T.BoxGeometry(6, 0.3, 70); rf.translate(0.6, 0, 0); rf.rotateY(p.h); rf.translate(px, p.y + 5.2, pz); roofG.push(rf);
      for (let k = -30; k <= 30; k += 10) { const po = new T.CylinderGeometry(0.15, 0.15, 4.2, 8); po.translate(1.4, p.y + 3.15, k); const pp = po; pp.translate(0, 0, 0); pp.rotateY(p.h); pp.translate(px, 0, pz); postG.push(pp); }
      // sign
      const cv = G.cv(512, 96), g = cv.getContext('2d'); g.fillStyle = '#123e5c'; g.fillRect(0, 0, 512, 96); g.fillStyle = '#fff'; g.font = 'bold 50px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(st.name.toUpperCase(), 256, 50);
      const sign = new T.Mesh(new T.PlaneGeometry(9, 1.7), new T.MeshBasicMaterial({ map: G.tex(cv), side: T.DoubleSide })); sign.position.set(px, p.y + 6.3, pz); sign.rotation.y = p.h + Math.PI / 2; G.scene.add(sign);
      // collider for the platform (axis-aligned approximation in short chunks)
      for (let k = -55; k <= 55; k += 10) { const x = px + sn * k, z = pz + c * k; G.addCol(x - 2.2, x + 2.2, z - 2.2, z + 2.2, p.y + 1.1, false, p.y - 2); }
      { // access ramp from the street up to the platform (both ends)
        for (const e of [-1, 1]) { const RL = 42, len = Math.hypot(RL, p.y + 1.1), rp = new T.BoxGeometry(3.4, 0.35, len); rp.rotateX(e * Math.atan2(p.y + 1.1, RL)); rp.translate(0, (p.y + 1.1) / 2 - 0.17, e * (60 + RL / 2)); rp.rotateY(p.h); rp.translate(px, 0, pz); stG.push(rp); for (const sd of [-1.65, 1.65]) { const h = new T.BoxGeometry(0.08, 0.9, len); h.rotateX(e * Math.atan2(p.y + 1.1, RL)); h.translate(sd, (p.y + 1.1) / 2 + 0.45, e * (60 + RL / 2)); h.rotateY(p.h); h.translate(px, 0, pz); stG.push(h); } }
        for (let k = -50; k <= 50; k += 20) { const pl2 = new T.BoxGeometry(1.2, p.y, 1.2); pl2.translate(1, p.y / 2, k); pl2.rotateY(p.h); pl2.translate(px, 0, pz); stG.push(pl2); } }
      G.World.stations.push({ name: st.name, s: s0, x: px, z: pz, y: p.y + 1.1, h: p.h });
    }
    add(stG, platM); add(roofG, roofM); add(postG, postM, false);
    G.World.stations.forEach((s) => G.heightFns.push((x, z) => { const dx = x - s.x, dz = z - s.z, a = dx * Math.cos(s.h) - dz * Math.sin(s.h), b = dx * Math.sin(s.h) + dz * Math.cos(s.h); if (Math.abs(a) >= 2.2) return -Infinity; const q = Math.abs(b); return q < 60 ? s.y : q < 102 ? s.y * (1 - (q - 60) / 42) : -Infinity; }));
    buildTrain();
  }

  // ---------------------------------------------------------------- the train
  function carTexture(loco) {
    const c = G.cv(512, 128), g = c.getContext('2d');
    g.fillStyle = loco ? '#d23a2a' : '#e8e6df'; g.fillRect(0, 0, 512, 128);
    g.fillStyle = '#1d4f8a'; g.fillRect(0, 92, 512, 12); g.fillStyle = loco ? '#f2c230' : '#d23a2a'; g.fillRect(0, 104, 512, 6);
    if (!loco) { g.fillStyle = '#18222c'; for (let x = 18; x < 500; x += 44) g.fillRect(x, 30, 34, 36); g.fillStyle = '#8a9aa8'; g.fillRect(250, 24, 26, 70); }
    else { g.fillStyle = '#18222c'; g.fillRect(440, 26, 60, 40); g.fillStyle = '#fff'; g.font = 'bold 30px sans-serif'; g.fillText('SOLMAR RAIL', 60, 70); }
    return G.tex(c);
  }
  function buildTrain() {
    const bodyG = new T.BoxGeometry(3.1, 3.6, CAR_L); bodyG.translate(0, 2.6, 0);
    const roofG = new T.CylinderGeometry(1.55, 1.55, CAR_L - 0.2, 14, 1, false, -Math.PI / 2, Math.PI); roofG.rotateX(Math.PI / 2); roofG.scale(1, 0.32, 1); roofG.translate(0, 4.4, 0);
    // UV: side faces show the livery; reuse box UVs
    const mats = [new T.MeshStandardMaterial({ map: carTexture(true), roughness: 0.45, metalness: 0.3 }), new T.MeshStandardMaterial({ map: carTexture(false), roughness: 0.45, metalness: 0.3 })];
    const under = new T.BoxGeometry(2.6, 0.9, CAR_L - 3); under.translate(0, 0.75, 0);
    const wheelsG = []; for (const z of [-CAR_L / 2 + 2.6, -CAR_L / 2 + 4.4, CAR_L / 2 - 4.4, CAR_L / 2 - 2.6]) for (const x of [-0.75, 0.75]) { const w = new T.CylinderGeometry(0.5, 0.5, 0.18, 14); w.rotateZ(Math.PI / 2); w.translate(x, 0.9, z); wheelsG.push(w); }
    const dark = new T.MeshStandardMaterial({ color: 0x222222, roughness: 0.7, metalness: 0.5 }), roofM = new T.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.5, metalness: 0.6 });
    const underG = G.merge([under, ...wheelsG]);
    train = { s: 0, v: 0, dir: 1, state: 'dwell', t: 10, nextStop: 1, cars: [], riding: false, horn: 0 };
    for (let i = 0; i < CARS; i++) {
      const g = new T.Group(), body = new T.Mesh(bodyG, mats[i === 0 || i === CARS - 1 ? 0 : 1]); body.castShadow = true; g.add(body);
      const rf = new T.Mesh(roofG, roofM); g.add(rf); const un = new T.Mesh(underG, dark); g.add(un);
      if (i === 0 || i === CARS - 1) { const lamp = new T.Mesh(new T.CircleGeometry(0.35, 12), new T.MeshBasicMaterial({ color: new T.Color(4, 3.6, 2.6) })); lamp.position.set(0, 3.6, (i === 0 ? 1 : -1) * (CAR_L / 2 + 0.02)); if (i) lamp.rotation.y = Math.PI; g.add(lamp); }
      G.scene.add(g); train.cars.push(g);
    }
    train.s = G.World.stations[0].s + TL / 2; G.Train = train;
  }
  const tmp = new T.Vector3();
  function placeTrain() {
    for (let i = 0; i < CARS; i++) {
      const sc = train.s - train.dir * i * (CAR_L + GAP), a = sampleAt(sc + train.dir * CAR_L * 0.35), b = sampleAt(sc - train.dir * CAR_L * 0.35), g = train.cars[i];
      g.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 + 0.35, (a.z + b.z) / 2);
      g.rotation.set(0, 0, 0); g.lookAt(tmp.set(a.x, a.y + 0.35, a.z)); // car faces direction of travel
    }
  }
  function stopS(k) { return G.World.stations[k].s + train.dir * TL / 2; }
  function updateTrain(dt) {
    if (!train) return;
    const st = G.World.stations;
    if (train.state === 'dwell') {
      train.t -= dt; train.v = 0;
      if (train.t <= 0) { train.state = 'run'; if (G.sfx) try { G.sfx.play && G.sfx.play('horn'); } catch (e) {} }
    } else {
      const target = stopS(train.nextStop), dist = (target - train.s) * train.dir;
      const vStop = Math.sqrt(Math.max(0, 2 * ACC * 0.8 * (dist - 2)));
      const want = Math.min(MAXV, vStop);
      train.v += G.clamp(want - train.v, -ACC * 1.5 * dt, ACC * dt);
      train.s += train.dir * train.v * dt;
      if (dist < 1.5 && train.v < 0.6) {
        train.state = 'dwell'; train.t = DWELL; train.v = 0; train.s = target;
        if (G.toast && train.riding) G.toast(st[train.nextStop].name + ' — toque DESCER', 3);
        const nx = train.nextStop + train.dir;
        if (nx < 0 || nx >= st.length) { // terminus: the tail becomes the head, the locomotive moves to the other end
          train.s -= train.dir * (TL - CAR_L - GAP); train.dir *= -1; train.cars.reverse(); // push-pull: a locomotive at each end
        }
        train.nextStop = train.nextStop + train.dir;
      }
    }
    placeTrain();
    // push the player / pedestrians out of the train, hit if moving
    const P = G.Player; if (!P || train.riding) return;
    const o = P.vehicle || P;
    for (const g of train.cars) {
      const dx = o.x - g.position.x, dz = o.z - g.position.z; if (dx * dx + dz * dz > 200) continue;
      const h = g.rotation.y, c = Math.cos(h), s = Math.sin(h), lx = dx * c - dz * s, lz = dx * s + dz * c;
      const hw = 1.55 + (P.vehicle ? 1.2 : 0.4), hl = CAR_L / 2 + (P.vehicle ? 2 : 0.4);
      if (Math.abs(lx) < hw && Math.abs(lz) < hl && Math.abs((o.y || 0) - g.position.y) < 4) {
        const px = Math.sign(lx || 1) * hw; const nlx = px, nlz = lz; o.x = g.position.x + nlx * c + nlz * s; o.z = g.position.z - nlx * s + nlz * c;
        if (train.v > 4 && G.Health && !P.vehicle) G.Health.damage(train.v * 3, 'train');
        if (P.vehicle) { o.vx = (o.vx || 0) + Math.sign(lx || 1) * c * train.v * 0.5; o.vz = (o.vz || 0) - Math.sign(lx || 1) * s * train.v * 0.5; }
      }
    }
  }

  // ---------------------------------------------------------------- riding
  function nearDoor() {
    const P = G.Player; if (!train || P.vehicle || train.state !== 'dwell') return false;
    for (let i = 1; i < CARS; i++) { const g = train.cars[i]; if (Math.hypot(P.x - g.position.x, P.z - g.position.z) < 9) return true; }
    return false;
  }
  function board() { const P = G.Player; train.riding = true; train.seat = { x: P.x, y: P.y, z: P.z, h: P.h, vx: 0, vz: 0, vy: 0, vf: 0, kind: 'train', fake: true, spin: 0 }; P.enterVehicle(train.seat); if (G.toast) G.toast('Embarcou no trem. Próxima: ' + G.World.stations[train.nextStop].name, 3); }
  function alight() {
    const P = G.Player, g = train.cars[2], h = g.rotation.y, side = 4.6;
    const x = g.position.x + Math.cos(h) * side, z = g.position.z - Math.sin(h) * side;
    train.riding = false; P.exitVehicle({ x, z, h }); P.y = G.ground(x, z) + 0.05;
  }
  G.railAct = () => {
    if (!train) return false;
    if (train.riding) { if (train.state === 'dwell') { alight(); return true; } G.toast && G.toast('Espere o trem parar', 1.5); return true; }
    if (nearDoor()) { board(); return true; }
    return false;
  };
  const prevAct = G.onAct; G.onAct = (...a) => (G.railAct() ? true : prevAct ? prevAct(...a) : false);

  G.register({
    name: 'rail', label: 'Assentando os trilhos…',
    init() { try { build(); } catch (e) { console.error('[rail build]', e); } },
    update(dt) {
      updateTrain(dt);
      if (train && train.riding) { const g = train.cars[2], v = train.seat; v.x = g.position.x; v.z = g.position.z; v.y = g.position.y + 1.2; v.h = g.rotation.y; v.vf = train.v; }
      G.trainHint = train && (train.riding ? (train.state === 'dwell' ? 'DESCER' : null) : nearDoor() ? 'ENTRAR NO TREM' : null);
    },
  });
})();

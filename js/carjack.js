// ============================================================================
// SOLMAR CITY — carjack.js (Agente Carjack)
// GTA-style animated car entry / exit. Hooks the ENTRAR/SAIR button through
// G.onAct (chained after any previous hook, e.g. phone.js taxi rides).
//   ENTER: walk/run to the driver door (around the car if needed) → grab handle,
//   the real door swings open on its hinge → if the car has a driver (traffic),
//   he is grabbed, yanked out and thrown on the ground, gets up and runs off
//   cursing (or argues for a moment) → player ducks in, sits, closes the door.
//   EXIT: car brakes, door opens, player swings out, stands, slams the door.
//   At speed (> 9 m/s) the player throws himself out and rolls on the asphalt.
//   Jet skis: hop on / hop off into the water; the rider is visible while riding.
// The door is cut out of the instanced body with a shader (exact same geometry):
// while a sequence runs the car's instance is hidden and a "rig" (body with a
// door-shaped hole + interior + the door skin on a hinge) is drawn in its place.
// Test hooks (harness only): carjacktest=1 cjkind=traffic|parked|exit|roll|jet|jetexit
//   cjstep=<phase> cjt=<sec in phase> (freeze), cjcam=lx,ly,lz,tx,ty,tz (car-local camera)
// ============================================================================
(function () {
  const G = window.G, T = G.T, QS = new URLSearchParams(location.search);
  const clamp = G.clamp, lerp = G.lerp;
  const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  const seg = (t, a, b) => ease((t - a) / (b - a));
  const angLerp = (a, b, k) => a + G.angD(a, b) * k;

  // ---------------------------------------------------------------- car-local geometry (unscaled model units)
  // Per vehicle-type entry data. New types (motorbike, truck, bus…) plug in here and are selected with
  // v.cjType (or v.kind). 'door' types get the cut-out door rig + walk/open/sit/close choreography,
  // 'hop' types (jet ski, later motorbikes) get the hop-on/astride choreography with seat offsets.
  const TYPES = (G.carjackTypes = G.carjackTypes || {});
  TYPES.car = TYPES.car || { style: 'door', hx: 0.92, dz0: -0.3, dz1: 0.86, seat: { x: 0.4, y: 0.56, z: -0.28 }, open: 1.13, sides: [1, -1] };
  TYPES.jet = TYPES.jet || { style: 'hop', seat: { x: 0, y: 0.98, z: -0.35 }, spread: 0.3, sit: 0.75 };
  // [Veículos] motos / bikes: 'hop' on land (land:true); buses / trucks: 'cab' (walk to the door, climb in)
  TYPES.fan = TYPES.fan || { style: 'hop', land: true, seat: { x: 0, y: 1.02, z: -0.24 }, pose: { sit: 0.62, knee: 1.25, spread: 0.2, wheel: 0.95, duck: 0.28 } };
  TYPES.sport = TYPES.sport || { style: 'hop', land: true, seat: { x: 0, y: 1.0, z: -0.3 }, pose: { sit: 0.7, knee: 1.5, spread: 0.22, wheel: 1.05, duck: 0.75 } };
  TYPES.bike = TYPES.bike || { style: 'hop', land: true, pedal: true, seat: { x: 0, y: 1.08, z: -0.28 }, pose: { sit: 0.5, knee: 0.9, spread: 0.08, wheel: 0.9, duck: 0.35 } };
  TYPES.bmx = TYPES.bmx || { style: 'hop', land: true, pedal: true, seat: { x: 0, y: 0.76, z: -0.22 }, pose: { sit: 0.72, knee: 1.25, spread: 0.1, wheel: 0.85, duck: 0.32 } };
  TYPES.tractor = TYPES.tractor || { style: 'hop', land: true, seat: { x: 0, y: 1.5, z: -0.8 }, pose: { sit: 0.95, knee: 0.95, spread: 0.24, wheel: 0.9, duck: 0.12 } };
  TYPES.bus = TYPES.bus || { style: 'cab', door: [-1.75, 5.35], up: 0.75 };
  TYPES.box = TYPES.box || { style: 'cab', door: [1.6, 2.75], up: 0.9 };
  TYPES.semi = TYPES.semi || { style: 'cab', door: [1.6, 1.75], up: 1.1 };
  const typeOf = (v) => TYPES[v.cjType || v.kind] || (v.kind === 'jet' ? TYPES.jet : TYPES.car);
  const CAR = TYPES.car;
  let HX = CAR.hx;                               // left body side (driver side = local +x)
  let DZ0 = CAR.dz0, DZ1 = CAR.dz1;              // door rear / front (hinge) edge
  let SEAT = CAR.seat;                           // driver hip point (passenger = mirrored x)
  // door and seat of the car class in use (cargeo.js gives every class its own door cut and seat)
  const DU = { a: { value: new T.Vector4(-0.3, 0.86, 0.52, 1.37) }, b: { value: new T.Vector4(0.97, 1, 0.48, 0.36) } };
  function useCar(v) {
    const I = v && v.kind === 'car' && G.Veh.info && G.Veh.info(v); if (!I) return; HX = I.hw - 0.01; DZ0 = I.door.z0; DZ1 = I.door.z1; SEAT = I.seat;
    const c = I.cowl, sl = (c[3] - c[1]) / Math.max(0.05, c[0] - c[2]); DU.a.value.set(DZ0, DZ1, I.hw * 0.52, I.H - 0.075); DU.b.value.set(c[1], c[0], sl, 0.27 + (I.rw - 0.335) * 1.5);
  }
  const OPEN = CAR.open;                         // ~65°
  const X = new T.Vector3(1, 0, 0), Z = new T.Vector3(0, 0, 1);
  const L2W = (v, lx, lz) => { const sx = v.sc ? v.sc[0] : 1, sz = v.sc ? v.sc[2] : 1, c = Math.cos(v.h), s = Math.sin(v.h), a = lx * sx, b = lz * sz; return [v.x + a * c + b * s, v.z - a * s + b * c]; };
  const W2L = (v, x, z) => { const sx = v.sc ? v.sc[0] : 1, sz = v.sc ? v.sc[2] : 1, c = Math.cos(v.h), s = Math.sin(v.h), dx = x - v.x, dz = z - v.z; return [(dx * c - dz * s) / sx, (dx * s + dz * c) / sz]; };
  const seatY = (v) => v.y + SEAT.y * (v.sc ? v.sc[1] : 1);

  // ---------------------------------------------------------------- instanced meshes of vehicles.js
  let IB = null, IG = null;
  function findInstanced() {
    if (G.Veh && G.Veh.inst) { IB = G.Veh.inst.IB; IG = G.Veh.inst.IG; return; }
    G.scene.traverse((m) => {
      if (!m.isInstancedMesh) return;
      if (!IB && m.material && m.material.isMeshPhysicalMaterial && m.material.clearcoat === 1 && m.instanceColor) IB = m;
    });
    if (IB) G.scene.traverse((m) => { if (m.isInstancedMesh && m !== IB && m.material && m.material.metalness === 0.95 && m.instanceMatrix.count === IB.instanceMatrix.count && !m.material.vertexColors) IG = m; });
  }

  // material that keeps only the door region (mode -1) or punches a door-shaped hole (mode +1)
  function regionMat(base, kind) {
    const m = base.clone(); m.side = T.DoubleSide;
    const u = { value: 1 }, sdU = { value: 1 }, dois = { value: 0 }; m.userData.cjMode = u; m.userData.cjSide = sdU; m.userData.cjDois = dois; // cjDois: both front doors cut out (companion getting in)
    m.onBeforeCompile = (sh) => {
      sh.uniforms.cjMode = u; sh.uniforms.cjSide = sdU; sh.uniforms.cjDois = dois; sh.uniforms.cjA = DU.a; sh.uniforms.cjB = DU.b;
      sh.vertexShader = 'varying vec3 vCjL;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vCjL = position;');
      sh.fragmentShader = 'varying vec3 vCjL;\nuniform float cjMode;\nuniform float cjSide;\nuniform float cjDois;\nuniform vec4 cjA;\nuniform vec4 cjB;\n' + sh.fragmentShader
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  { float yTop = min(cjA.w, cjB.x + (cjB.y - vCjL.z) * cjB.z - 0.03);
    bool inD = (cjDois > 0.5 ? abs(vCjL.x) : vCjL.x * cjSide) > cjA.z${kind === 'glass' ? ' * 0.85' : ''} && vCjL.z > cjA.x && vCjL.z < cjA.y && vCjL.y > cjB.w && vCjL.y < yTop;
    if (inD == (cjMode > 0.0)) discard; }`)
        .replace('#include <color_fragment>', '#include <color_fragment>\n  if (!gl_FrontFacing) diffuseColor.rgb *= 0.07;');
      if (kind === 'body') G.CarGeo.soloHook(sh);
    };
    if (kind === 'body') m.vertexColors = false; m.customProgramCacheKey = () => 'carjack-' + kind;
    return m;
  }

  // ---------------------------------------------------------------- the rig (one car at a time)
  const RIG = { g: null, hinge: null, mats: [], v: null, ang: 0, auto: null };
  const ZERO = new T.Matrix4().makeScale(0, 0, 0), _E = new T.Euler(), _Q = new T.Quaternion(), _V = new T.Vector3(), _S = new T.Vector3(), _col = new T.Color();
  function buildRig() {
    const g = new T.Group(); g.matrixAutoUpdate = false; g.name = 'carjackRig';
    const bodyHole = regionMat(IB.material, 'body'), bodyDoor = regionMat(IB.material, 'body'); bodyDoor.userData.cjMode.value = -1;
    const parts = [];
    const body = new T.Mesh(G.CarGeo.of(0, 'body'), bodyHole); body.castShadow = true; body.receiveShadow = true; parts.push(body);
    const hinge = new T.Group(); hinge.position.set(HX, 0, DZ1);
    const door = new T.Mesh(G.CarGeo.of(0, 'body'), bodyDoor); door.position.set(-HX, 0, -DZ1); door.castShadow = true; hinge.add(door);
    RIG.mats = [bodyHole, bodyDoor]; RIG.door = door;
    if (IG) {
      const gh = regionMat(IG.material, 'glass'), gd = regionMat(IG.material, 'glass'); gd.userData.cjMode.value = -1;
      parts.push(new T.Mesh(G.CarGeo.of(0, 'glass'), gh));
      const dg = new T.Mesh(G.CarGeo.of(0, 'glass'), gd); dg.position.set(-HX, 0, -DZ1); hinge.add(dg); RIG.gmats = [gh, gd]; RIG.dglass = dg;
    }
    // cabin: seats, dashboard, steering wheel, floor
    const bx = (w, h, d, x, y, z, c, rx = 0) => { const b = new T.BoxGeometry(w, h, d); if (rx) b.rotateX(rx); b.translate(x, y, z); return G.colorize(b, c); };
    const wheel = new T.TorusGeometry(0.17, 0.024, 6, 18); wheel.rotateX(-0.45); wheel.translate(SEAT.x, 0.9, 0.42); G.colorize(wheel, '#0c0c0c');
    const col = new T.CylinderGeometry(0.03, 0.04, 0.32, 6); col.rotateX(Math.PI / 2 - 0.45); col.translate(SEAT.x, 0.86, 0.55); G.colorize(col, '#111');
    const leather = '#2a2624', dark = '#141414';
    const cabin = G.merge([
      bx(1.7, 0.04, 2.7, 0, 0.34, -0.3, '#1a1a1a'),
      bx(0.5, 0.13, 0.52, SEAT.x, 0.46, SEAT.z, leather), bx(0.5, 0.66, 0.12, SEAT.x, 0.82, SEAT.z - 0.33, leather, -0.2), bx(0.28, 0.16, 0.1, SEAT.x, 1.2, SEAT.z - 0.4, leather, -0.2),
      bx(0.5, 0.13, 0.52, -SEAT.x, 0.46, SEAT.z, leather), bx(0.5, 0.66, 0.12, -SEAT.x, 0.82, SEAT.z - 0.33, leather, -0.2),
      bx(1.5, 0.14, 0.5, 0, 0.47, -1.25, leather), bx(1.5, 0.6, 0.12, 0, 0.8, -1.55, leather, -0.15),
      bx(0.2, 0.26, 0.9, 0, 0.5, -0.05, dark),                       // centre console
      bx(1.66, 0.24, 0.42, 0, 0.84, 0.8, dark), bx(1.5, 0.08, 0.2, 0, 0.98, 0.72, '#202020'), // dashboard
      bx(0.04, 0.5, 0.95, -0.86, 0.72, 0.28, '#3a3532'),             // far door card
      wheel, col,
    ]);
    const cab = new T.Mesh(cabin, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05 }));
    // inner door card on the moving door
    const card = new T.Mesh(G.colorize(new T.BoxGeometry(0.03, 0.5, 1.05), '#3a3532'), cab.material); card.position.set(-0.07, 0.68, -(DZ1 - (DZ0 + DZ1) / 2)); hinge.add(card); RIG.card = card;
    RIG.cab = cab; g.add(...parts, hinge, cab);
    G.scene.add(g);
    RIG.g = g; RIG.hinge = hinge;
    // the other front door, for whoever rides along (historia.js)
    { const h2 = new T.Group(), bd = regionMat(IB.material, 'body'); bd.userData.cjMode.value = -1; const d2 = new T.Mesh(G.CarGeo.of(0, 'body'), bd); d2.castShadow = true; h2.add(d2); RIG.h2 = h2; RIG.d2 = d2; RIG.mats.push(bd); if (IG) { const gd2 = regionMat(IG.material, 'glass'); gd2.userData.cjMode.value = -1; RIG.g2 = new T.Mesh(G.CarGeo.of(0, 'glass'), gd2); h2.add(RIG.g2); RIG.gmat2 = gd2; } RIG.c2 = new T.Mesh(card.geometry, cab.material); h2.add(RIG.c2); h2.visible = false; g.add(h2); }
    // keep it alive (compiled at boot) but far away until first use
    g.matrix.makeTranslation(0, -3000, 0); g.matrixWorldNeedsUpdate = true;
  }
  function rigAttach(v, sd = 1) {
    if (!RIG.g || !v || typeOf(v).style !== 'door') return;
    if (RIG.v && RIG.v !== v) { if (RIG.segura) solta(); rigRelease(); }
    RIG.v = v; RIG.auto = null; RIG.sd = sd; useCar(v);
    RIG.hinge.position.z = DZ1; RIG.door.position.z = -DZ1; if (RIG.dglass) RIG.dglass.position.z = -DZ1; RIG.card.position.z = -(DZ1 - DZ0) / 2; RIG.card.position.y = SEAT.y + 0.14; RIG.card.scale.z = (DZ1 - DZ0) / 1.16; RIG.cab.position.set(0, SEAT.y - 0.56, SEAT.z + 0.28); RIG.cab.scale.x = Math.min(1, HX / 0.95);
    { const gb = v.det ? v.det.body.geometry : G.CarGeo.of(v.type, 'body'), gg = v.det ? v.det.glass.geometry : G.CarGeo.of(v.type, 'glass'); /* a dented car opens its dented door */ RIG.g.children[0].geometry = RIG.door.geometry = gb; if (RIG.dglass) RIG.g.children[1].geometry = RIG.dglass.geometry = gg; }
    for (const m of RIG.mats.concat(RIG.gmats || [])) m.userData.cjSide.value = sd;
    RIG.hinge.position.x = sd * HX; RIG.door.position.x = -sd * HX; if (RIG.dglass) RIG.dglass.position.x = -sd * HX; RIG.card.position.x = -0.07 * sd;
    IB.getColorAt(v.k, _col); for (const m of RIG.mats) m.color.copy(_col);
    if (RIG.segura) { if (sd < 0) solta(); else for (const m of [RIG.d2.material, RIG.gmat2]) if (m) m.userData.cjSide.value = -1; }
  }
  // second door: side -sd of the rig in use; carona(v) attaches the rig if nobody did, solta() lets it go
  function carona(v) {
    if (!RIG.g || !v || typeOf(v).style !== 'door') return false; if (RIG.v !== v) { RIG.segura = 0; rigAttach(v, 1); RIG.ang = 0; } if (RIG.sd !== 1) return false; useCar(v); RIG.segura = 1; RIG.a2 = 0;
    for (const m of [RIG.mats[0], RIG.gmats && RIG.gmats[0]]) if (m) m.userData.cjDois.value = 1; for (const m of [RIG.d2.material, RIG.gmat2]) if (m) m.userData.cjSide.value = -1; RIG.d2.material.color.copy(RIG.mats[0].color);
    RIG.d2.geometry = RIG.door.geometry; if (RIG.g2) RIG.g2.geometry = RIG.dglass.geometry; RIG.h2.position.set(-HX, 0, DZ1); RIG.d2.position.set(HX, 0, -DZ1); if (RIG.g2) RIG.g2.position.set(HX, 0, -DZ1); RIG.c2.position.copy(RIG.card.position); RIG.c2.position.x = 0.07; RIG.c2.scale.copy(RIG.card.scale); RIG.h2.visible = true; return true;
  }
  function solta() { if (!RIG.segura) return; RIG.segura = 0; RIG.a2 = 0; RIG.h2.visible = false; for (const m of [RIG.mats[0], RIG.gmats && RIG.gmats[0]]) if (m) m.userData.cjDois.value = 0; if (!S && !RIG.auto) rigRelease(); }
  function rigRelease() { if (RIG.segura && RIG.v && !RIG.v.hidden) { RIG.ang = 0; RIG.auto = null; return; } if (RIG.segura) { RIG.segura = 0; RIG.h2.visible = false; for (const m of [RIG.mats[0], RIG.gmats && RIG.gmats[0]]) if (m) m.userData.cjDois.value = 0; } RIG.v = null; RIG.ang = 0; RIG.auto = null; if (RIG.g) { RIG.g.visible = false; } }
  function rigSync() {
    const v = RIG.v; if (!RIG.g) return;
    if (!v || v.hidden) { if (v) rigRelease(); return; }
    RIG.g.visible = true;
    _E.set(v.pitch || 0, v.h, v.roll || 0, 'YXZ'); _Q.setFromEuler(_E);
    RIG.g.matrix.compose(_V.set(v.x, v.y, v.z), _Q, _S.set(v.sc[0], v.sc[1], v.sc[2])); RIG.g.matrixWorldNeedsUpdate = true;
    RIG.hinge.rotation.y = -RIG.ang * (RIG.sd || 1); if (RIG.segura) RIG.h2.rotation.y = RIG.a2;
    IB.setMatrixAt(v.k, ZERO); IB.instanceMatrix.needsUpdate = true;
    if (IG) { IG.setMatrixAt(v.k, ZERO); IG.instanceMatrix.needsUpdate = true; }
  }
  // door left open after a roll-out: flaps, then swings shut
  function rigAuto(dt) {
    const A = RIG.auto; if (!A || !RIG.v) return;
    A.t += dt; const v = RIG.v, sp = Math.abs(v.vf || 0);
    if (A.t < 0.18) RIG.ang = OPEN * 1.1 * ease(A.t / 0.18);
    else if (A.t < 2.2) RIG.ang = OPEN * (0.95 + Math.sin(A.t * 7) * 0.08 * Math.min(1, sp / 8)) ;
    else if (A.t < 2.7) RIG.ang = OPEN * (1 - Math.pow((A.t - 2.2) / 0.5, 2));
    else { G.sfx.play('door', 0.8); rigRelease(); }
    const P = G.Player; if (RIG.v && Math.hypot(v.x - P.x, v.z - P.z) > 90) rigRelease();
  }

  // ---------------------------------------------------------------- character posing (world-axis bone rotations)
  const _qa = new T.Quaternion(), _qp = new T.Quaternion(), _qr = new T.Quaternion(), _av = new T.Vector3(), _wp = new T.Vector3();
  function bones(c) { return c._cjB || (c._cjB = G.People.boneMap(c.model)); }
  function hipH(c) {
    if (c._cjH) return c._cjH;
    const b = bones(c).Hips; let h = 0.95;
    if (b) { const rx = c.root.rotation.x; c.root.rotation.x = 0; c.root.updateMatrixWorld(true); b.getWorldPosition(_wp); h = _wp.y - c.root.position.y; c.root.rotation.x = rx; }
    if (!(h > 0.6 && h < 1.25)) h = 0.95;
    return (c._cjH = h);
  }
  function rot(c, b, ax, ang) {
    if (!b || !b.parent || Math.abs(ang) < 1e-4) return;
    _av.copy(ax).applyQuaternion(_qr);
    _qa.setFromAxisAngle(_av, ang);
    b.parent.getWorldQuaternion(_qp);
    const inv = _qp.clone().invert();
    b.quaternion.premultiply(inv.multiply(_qa).multiply(_qp));
  }
  // p: sit (0..1 thighs forward+knees bent), duck (+ forward / − back lean), reach (both arms forward),
  // wheel (hands on wheel), armOut (left arm out to the side), push (right arm forward), spread (legs apart), flail (arms up)
  function applyPose(c, p) {
    const B = bones(c); c.root.updateMatrixWorld(true); c.root.getWorldQuaternion(_qr);
    const sit = p.sit || 0;
    rot(c, B.Spine, X, (p.duck || 0) * 0.6); rot(c, B.Spine1, X, (p.duck || 0) * 0.4);
    if (sit || p.spread) {
      rot(c, B.LeftUpLeg, X, -1.5 * sit); rot(c, B.RightUpLeg, X, -1.5 * sit);
      if (p.spread) { rot(c, B.LeftUpLeg, Z, p.spread); rot(c, B.RightUpLeg, Z, -p.spread); }
      rot(c, B.LeftLeg, X, 1.5 * sit * (p.knee ?? 1)); rot(c, B.RightLeg, X, 1.5 * sit * (p.knee ?? 1));
    }
    const fwdL = (p.reach || 0) * 1.25 + (p.wheel || 0) * 0.95 + (p.flail || 0) * 2.3, fwdR = fwdL + (p.push || 0) * 1.3;
    if (p.armOut) rot(c, B.LeftArm, Z, 1.15 * p.armOut);
    if (p.armOutR) rot(c, B.RightArm, Z, -1.15 * p.armOutR);
    rot(c, B.LeftArm, X, -fwdL); rot(c, B.RightArm, X, -fwdR);
    const fa = (p.reach || 0) * -0.25 + (p.wheel || 0) * -0.6 + (p.flail || 0) * -0.5;
    rot(c, B.LeftForeArm, X, fa); rot(c, B.RightForeArm, X, fa - (p.push || 0) * 0.2);
  }
  function place(c, x, y, z, h, rx = 0, rz = 0) { c.root.position.set(x, y, z); c.root.rotation.set(rx, h, rz); }

  // ---------------------------------------------------------------- drivers (pulled out of traffic cars)
  const drivers = [];
  function makeDriver(kind) {
    const c = G.People.makeChar(kind, (Math.random() * 8) | 0, { clean: Math.random() < 0.5 });
    c.root.visible = false; c.meshes.forEach((m) => (m.castShadow = true)); c.mix.update(0.01);
    const d = { c, kind, x: 0, y: 0, z: 0, h: 0, st: 'off', t: 0 }; hipH(c); drivers.push(d); return d;
  }
  function getDriver() {
    const kind = Math.random() < 0.62 ? 'man' : 'woman';
    const d = drivers.find((o) => o.st === 'off' && o.c.kind === kind) || drivers.find((o) => o.st === 'off') || drivers.slice().sort((a, b) => b.t - a.t)[0];
    d.kind = d.c.kind;
    G.People.dress(d.c, G.Bodies.pick(d.kind, (Math.random() * 97) | 0));
    d.st = 'seat'; d.t = 0; d.fall = null; d._voiceAt = 0; d.pose = { sit: 1, wheel: 0.8 }; d.c.root.visible = true; d.c.root.rotation.set(0, 0, 0);
    for (const n in d.c.A) { d.c.w[n] = n === 'idle' ? 1 : 0; d.c.A[n].setEffectiveWeight(d.c.w[n]); }
    return d;
  }
  function seatDriver(d, v, pose) {
    const [x, z] = L2W(v, SEAT.x, SEAT.z); d.x = x; d.z = z; d.y = seatY(v) - hipH(d.c); d.h = v.h; d.pose = pose;
  }
  function stepDriver(d, dt) {
    const c = d.c; d.t += dt;
    if (d.st === 'off') return;
    if (d.st === 'seat' || d.st === 'pulled') { // positioned by the sequence
      G.People.playPose(c, 'idle', dt * 2); place(c, d.x, d.y, d.z, d.h); c.mix.update(dt); applyPose(c, d.pose || { sit: 1, wheel: 0.8 }); return;
    }
    if (d.st === 'fall') {
      const done = G.People.updateFall(d, c, dt);
      place(c, d.x, d.y, d.z, d.h, c.root.rotation.x); c.mix.update(dt);
      if (d.fall && d.fall.t < 0.6) applyPose(c, { flail: 1 - d.fall.t / 0.6 });
      if (done) {
        d.y = G.ground(d.x, d.z);
        const v = d.v, P = G.Player;
        G.pedVoice && G.pedVoice(d, true);
        d.st = v && Math.random() < 0.8 ? 'fight' : 'flee'; d.t = 0; d.brave = 3 + Math.random() * 4; d.bT = 0;
        const ax = v ? d.x - v.x : d.x - P.x, az = v ? d.z - v.z : d.z - P.z;
        d.fh = Math.atan2(ax, az) + (Math.random() - 0.5) * 0.8;
      }
      return;
    }
    const v = d.v;
    let arms = null;
    if (d.st === 'fight') { // run back to the car, pull the handle, bang on the window; run alongside while it is slow
      const sp0 = v ? Math.abs(v.vf || 0) : 9, armed = G.Combat && G.Combat.isAiming && G.Combat.isAiming() && G.Combat.playerArmed && G.Combat.playerArmed(); const [tx, tz] = v ? L2W(v, (d.sd || 1) * (HX + 0.52), 0.05) : [d.x, d.z], dx = tx - d.x, dz = tz - d.z, dist = Math.hypot(dx, dz); let sp = 0;
      if (dist > 0.35) { sp = Math.min(5.4, 2.4 + dist * 1.6 + sp0); const m = Math.min(sp * dt, dist); d.x += dx / dist * m; d.z += dz / dist * m; d.h = angLerp(d.h, Math.atan2(dx, dz), Math.min(1, dt * 8)); } else { d.bT += dt; d.h = angLerp(d.h, Math.atan2(v.x - d.x, v.z - d.z), Math.min(1, dt * 9)); if (d.bT % 0.48 < dt) { G.Combat && G.Combat.sound && G.Combat.sound(d.bT % 3 < 1.6 ? 'glass' : 'metal', d.x, d.y + 1.2, d.z, 0.12); if (v === G.Player.vehicle) G.shake(0.05); } }
      if (G.Tat && d.t > 0.4) G.Tat.shout(d, 'car', 3.5); arms = dist < 0.7 ? (d.bT % 3 < 1.6 ? 'bang' : 'pull') : dist < 5 ? null : 'fist'; if (sp > 0.4) G.People.locomote(c, sp, dt, false); else G.People.playPose(c, 'idle', dt * 2, 1);
      if (sp0 > 7.5 || dist > 9 || d.t > 14 || (armed && dist < 9)) { d.t = 0; if (armed || !v) { d.st = 'flee'; d.fh = v ? Math.atan2(d.x - v.x, d.z - v.z) : d.h + Math.PI; } else d.st = 'plead'; }
    } else if (d.st === 'plead') { // the car is gone: shakes a fist, calls for help, phones the police
      if (v) d.h = angLerp(d.h, Math.atan2(v.x - d.x, v.z - d.z), Math.min(1, dt * 5)); G.People.playPose(c, 'idle', dt, 1); arms = d.t < 3 ? 'fist' : d.t < 5.5 ? 'wave' : 'phone'; if (G.Tat && d.t < 6) G.Tat.shout(d, d.t < 3 ? 'car' : 'help', 4); if (d.t > 11 && !d.rep) { d.rep = 1; if (G.crime) G.crime(0.35, 'witness'); } if (d.t > 16) { d.st = 'flee'; d.t = 5; d.rep = 0; }
    } else if (d.st === 'angry') {
      // stomp back to the car, shake the head and yell; bail out when it drives off
      const [tx, tz] = v ? L2W(v, (d.sd || 1) * (HX + 1.0), 0.1) : [d.x, d.z], dx = tx - d.x, dz = tz - d.z, dist = Math.hypot(dx, dz);
      let sp = 0;
      if (dist > 0.4 && d.t < 3) { sp = 1.7; d.h = angLerp(d.h, Math.atan2(dx, dz), Math.min(1, dt * 6)); }
      else if (v) d.h = angLerp(d.h, Math.atan2(v.x - d.x, v.z - d.z), Math.min(1, dt * 5));
      d.x += Math.sin(d.h) * sp * dt; d.z += Math.cos(d.h) * sp * dt;
      if (sp) G.People.locomote(c, sp, dt, false); else G.People.playPose(c, 'headShake', dt, 1.1);
      if (d.t > 1.8 && d.t - dt <= 1.8) G.pedVoice && G.pedVoice(d, true);
      if (d.t > 5 || (v && (Math.abs(v.vf || 0) > 2.5 || Math.hypot(v.x - d.x, v.z - d.z) > 7))) { d.st = 'flee'; d.t = 0; d.fh = v ? Math.atan2(d.x - v.x, d.z - v.z) : d.h + Math.PI; }
    } else if (d.st === 'flee') {
      d.h = angLerp(d.h, d.fh, Math.min(1, dt * 5));
      const sp = d.t < 0.4 ? 3 : 5.3;
      d.x += Math.sin(d.h) * sp * dt; d.z += Math.cos(d.h) * sp * dt;
      G.People.locomote(c, sp, dt, false);
      if (G.People.carPush(d, 0.35)) d.fh += 0.08;
      if (G.pushOut(d, 0.35, d.y + 0.3)) d.fh += 0.6 * dt * 10;
      const P = G.Player, far = Math.hypot(d.x - P.x, d.z - P.z);
      if (d.t > 11 || far > 70) { d.st = 'off'; c.root.visible = false; return; }
    }
    G.People.carPush(d, 0.35); G.pushOut(d, 0.35, d.y + 0.3);
    d.y += (G.ground(d.x, d.z) - d.y) * Math.min(1, dt * 12);
    place(c, d.x, d.y, d.z, d.h); c.mix.update(dt); if (arms && G.Tat) G.Tat.arms(c, arms, 1);
  }

  // ---------------------------------------------------------------- sequences
  let S = null, frozen = false;
  const proxy = { kind: 'cj', cj: true, mode: 'cj', x: 0, y: 0, z: 0, h: 0, vx: 0, vz: 0, vy: 0, vf: 0, nitro: 1 };
  function takeOver(p) { const P = G.Player; proxy.x = p.x; proxy.y = p.y; proxy.z = p.z; proxy.h = p.h; P.vehicle = proxy; P.fall = null; }
  const occupied = (v) => v.mode === 'traffic';
  // is the door on side sd (+1 driver / -1 passenger) blocked by a wall, another car or deep water?
  function doorBlocked(v, sd) {
    for (const [lx, lz] of [[HX + 0.6, -0.45], [HX + 0.75, 0.3], [HX + 0.3, 0.6]]) {
      const [x, z] = L2W(v, sd * lx, lz), o = { x, z };
      if (G.pushOut(o, 0.25, v.y + 0.5)) return true;
      if (G.isDeepWater(x, z, 1.0) || G.ground(x, z) > v.y + 0.7) return true;
      for (const u of G.Veh.list) {
        if (u === v || u.hidden || u.kind !== 'car' || Math.abs(u.x - x) > 4 || Math.abs(u.z - z) > 4) continue;
        const [a, b] = W2L(u, x, z); if (Math.abs(a) < (u.hw || 0.95) + 0.25 && Math.abs(b) < (u.hl || 2.35) + 0.25) return true;
      }
    }
    return false;
  }
  const pickSide = (v) => (doorBlocked(v, 1) && !doorBlocked(v, -1) ? -1 : 1);

  function startEnter(v) {
    const P = G.Player; useCar(v);
    if (typeOf(v).style === 'cab') {
      S = { type: 'cabin', v, ph: 'walk', t: 0, p: { x: P.x, y: P.y, z: P.z, h: P.h }, pose: {} };
      if (v.onCarjack) v.onCarjack(); takeOver(S.p); return true;
    }
    if (typeOf(v).style === 'hop') {
      if (v.onCarjack) v.onCarjack();
      S = { type: 'jetin', v, ph: 'hop', t: 0, p: { x: P.x, y: P.y, z: P.z, h: P.h }, p0: { x: P.x, y: P.y, z: P.z, h: P.h }, pose: {} };
      takeOver(S.p); G.sfx.play('step', 1.4); return true;
    }
    const sd = QS.get('cjside') ? +QS.get('cjside') : pickSide(v);
    S = { type: 'enter', v, sd, ph: 'approach', t: 0, total: 0, p: { x: P.x, y: P.y, z: P.z, h: P.h }, pose: {}, driver: null, traffic: v.mode === 'traffic' };
    // route around the car if the player is on the other side (coordinates mirrored for the passenger door)
    const [lx0, lz] = W2L(v, P.x, P.z), lx = lx0 * sd; S.wp = [];
    if (lx < 0.6) { const ez = lz >= 0 ? 3.3 : -3.3; if (lx < -0.6) S.wp.push([-1.6, ez]); S.wp.push([1.7, ez]); }
    S.wp.push([HX + 0.55, -0.62]);
    takeOver(S.p);
    return true;
  }
  function startExit(v) {
    useCar(v); const P = G.Player, sp = Math.abs(v.vf || 0);
    G.sfx.engine(false); G.sfx.horn && G.sfx.horn(false);
    if (typeOf(v).style === 'cab') {
      const D = typeOf(v).door; G.Veh.exit(v); const [x, z] = L2W(v, D[0], D[1]);
      S = { type: 'cabout', v, ph: 'down', t: 0, p: { x, y: v.y + (typeOf(v).up || 0.8), z, h: v.h + Math.sign(D[0]) * Math.PI / 2 }, pose: {} };
      takeOver(S.p); return true;
    }
    if (typeOf(v).style === 'hop' && typeOf(v).land && sp > 6.5) { // [Veículos] jump off a moving moto / bike: tumble on the asphalt
      const vx = v.vx, vz = v.vz; G.Veh.exit(v); const [x, z] = L2W(v, 1.2, -0.2);
      P.exitVehicle({ x, z, h: v.h, swim: false }); G.People.startFall(P, vx * 0.6 + Math.cos(v.h) * 3, vz * 0.6 - Math.sin(v.h) * 3);
      P.fall.lie = 1.4 + Math.min(1.4, sp * 0.04); if (G.Health && G.Health.damage) G.Health.damage(Math.min(30, 3 + sp * 0.6), 'roll'); G.shake(0.5);
      if (v.onBail) v.onBail(); return true;
    }
    if (typeOf(v).style === 'hop') {
      const at = G.Veh.exit(v);
      S = { type: 'jetout', v, ph: 'hop', t: 0, at, p: { x: P.x, y: P.y, z: P.z, h: v.h }, pose: { sit: 0.75, spread: 0.3 } };
      S.p0 = { x: v.x, y: v.y + typeOf(v).seat.y - hipH(P.c), z: v.z };
      takeOver(S.p); return true;
    }
    if (sp > 9) { // bail out at speed: dive out and roll on the asphalt
      const fx = Math.sin(v.h), fz = Math.cos(v.h), lx = Math.cos(v.h), lz = -Math.sin(v.h);
      const vx = v.vx, vz = v.vz;
      G.Veh.exit(v); rigAttach(v); RIG.auto = { t: 0 };
      const [x, z] = L2W(v, HX + 1.85, -0.3); // clear of the car's run-over radius (2.3 m)
      P.exitVehicle({ x, z, h: v.h, swim: false });
      G.People.startFall(P, vx * 0.5 + lx * 4, vz * 0.5 + lz * 4);
      P.fall.lie = 1.6 + Math.min(1.4, sp * 0.04);
      if (G.Health && G.Health.damage) G.Health.damage(Math.min(32, 4 + sp * 0.55), 'roll');
      G.sfx.play('door'); G.shake(0.6); void fx; void fz;
      return true;
    }
    const sd = QS.get('cjside') ? +QS.get('cjside') : pickSide(v);
    G.Veh.exit(v); rigAttach(v, sd); RIG.ang = 0;
    const [x, z] = L2W(v, SEAT.x, SEAT.z);
    S = { type: 'exit', v, sd, ph: 'stop', t: 0, total: 0, p: { x, y: seatY(v) - hipH(P.c), z, h: v.h }, pose: { sit: 1, wheel: 1 } };
    takeOver(S.p);
    return true;
  }
  function finish() {
    const P = G.Player, s = S; S = null;
    if (!s) return;
    if (s.type === 'enter' || s.type === 'jetin') {
      const v = s.v;
      if (v.mode === 'traffic') v.stun = 0;
      P.vehicle = null; G.Veh.enter(v); P.enterVehicle(v); G.cam.yaw = v.h;
      rigRelease();
    } else if (s.type === 'exit') {
      P.vehicle = null; P.exitVehicle({ x: s.p.x, z: s.p.z, h: s.p.h, swim: false }); rigRelease();
    } else if (s.type === 'jetout') {
      P.vehicle = null; P.exitVehicle({ x: s.at.x, z: s.at.z, h: s.p.h, swim: !typeOf(s.v).land && !s.at.land });
    } else if (s.type === 'cabin') {
      P.vehicle = null; G.Veh.enter(s.v); P.enterVehicle(s.v); G.cam.yaw = s.v.h;
    } else if (s.type === 'cabout') {
      P.vehicle = null; P.exitVehicle({ x: s.p.x, z: s.p.z, h: s.p.h, swim: false });
    }
    if (P.c) { P.c.root.rotation.x = 0; P.c.root.rotation.z = 0; }
  }
  function abort() {
    const P = G.Player, s = S; S = null; if (!s) return;
    if (s.v && s.v.mode === 'traffic') s.v.stun = 0;
    if (s.driver && (s.driver.st === 'seat' || s.driver.st === 'pulled')) { s.driver.st = 'off'; s.driver.c.root.visible = false; }
    rigRelease();
    if (P.vehicle === proxy) { P.vehicle = null; P.exitVehicle({ x: s.p.x, z: s.p.z, h: s.p.h, swim: false }); }
  }

  function camFrame(dt, v, lyaw, pitch) {
    const cam = G.cam; if (!cam || !v) return;
    cam.yaw = angLerp(cam.yaw, v.h + lyaw, Math.min(1, dt * 2.2));
    cam.pitch += ((pitch ?? 0.2) - cam.pitch) * Math.min(1, dt * 2);
  }

  function stepSeq(dt) {
    const P = G.Player, s = S, c = P.c, v = s.v;
    if (P.vehicle !== proxy || (G.Health && G.Health.dead) || (v && v.hidden)) { abort(); return; }
    s.t += dt; s.total = (s.total || 0) + dt;
    const p = s.p, pose = (s.pose = {}); let loco = -1;
    const sx = v.sc ? v.sc[0] : 1;
    const sd = s.sd || 1;
    const zo = v && v.kind === 'car' ? SEAT.z + 0.28 : 0, at = (lx, lz) => L2W(v, lx * sd, lz === SEAT.z ? lz : lz + zo);   // door-side coords (mirrored for the passenger door)
    const atR = (lx, lz) => L2W(v, lx, lz);       // raw car coords
    const goTo = (lx, lz, k) => { const [x, z] = at(lx, lz); p.x = lerp(p.x, x, k); p.z = lerp(p.z, z, k); };
    const faceL = (lh, k) => { p.h = angLerp(p.h, v.h + lh * sd, k); };
    const ground = () => G.ground(p.x, p.z);
    const next = (ph) => { s.ph = ph; s.t = 0; s.from = { x: p.x, y: p.y, z: p.z, h: p.h }; };
    void sx;

    if (s.type === 'enter') {
      if (s.traffic && v.mode === 'traffic') v.stun = Math.max(v.stun || 0, 1.5);
      if (Math.hypot(v.x - p.x, v.z - p.z) > 14) { abort(); return; }
      camFrame(dt, v, Math.atan2(-0.62 * sd, 0.78), 0.2);
      if (s.ph === 'approach') {
        const [tx, tz] = at(...s.wp[0]), dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), last = s.wp.length === 1;
        const sp = last && d < 2.2 ? 1.7 : 4.6;
        if (d > 0.08) {
          const step = Math.min(d, sp * dt); p.x += (dx / d) * step; p.z += (dz / d) * step;
          p.h = angLerp(p.h, Math.atan2(dx, dz), Math.min(1, dt * 10));
          if (!last || d > 0.6) G.Veh.pushOut(p, 0.33); G.pushOut(p, 0.33, p.y + 0.3);
          loco = step / Math.max(dt, 1e-4);
        }
        if (d < (last ? 0.12 : 0.6)) { s.wp.shift(); if (!s.wp.length) next('align'); }
        if (s.t > (s.wp.length > 1 ? 5 : 3.2)) { const [x, z] = at(HX + 0.55, -0.62); p.x = x; p.z = z; next('align'); }
      } else if (s.ph === 'align') {
        goTo(HX + 0.55, -0.62, Math.min(1, dt * 10)); faceL(Math.atan2(-1, 0.4), Math.min(1, dt * 12));
        loco = 0.6;
        if (s.t > 0.22 && Math.abs(G.angD(p.h, v.h + sd * Math.atan2(-1, 0.4))) < 0.15 || s.t > 0.5) {
          next('open');
          if (occupied(v)) { s.driver = getDriver(); s.driver.v = v; s.driver.sd = sd; }
          rigAttach(v, sd);
        }
      } else if (s.ph === 'open') {
        const t = s.t;
        pose.reach = seg(t, 0, 0.16) * (1 - seg(t, 0.4, 0.6)) * 0.85; pose.duck = pose.reach * 0.2;
        if (t >= 0.16 && t - dt < 0.16) G.sfx.play('abre', 0.8);
        RIG.ang = OPEN * seg(t, 0.14, 0.58);
        if (t > 0.3) goTo(HX + 0.66, -0.75, Math.min(1, dt * 6));
        faceL(Math.atan2(-1, 0.25), Math.min(1, dt * 8));
        if (s.driver) seatDriver(s.driver, v, { sit: 1, wheel: 0.8 * (1 - seg(t, 0.3, 0.6)), flail: 0.5 * seg(t, 0.35, 0.6), duck: -0.15 * seg(t, 0.3, 0.6) });
        if (s.driver && t > 0.35 && t - dt <= 0.35) G.pedVoice && G.pedVoice(s.driver, true);
        if (t > 0.62) next(s.driver ? 'pull' : 'getin');
      } else if (s.ph === 'pull') {
        const t = s.t, d = s.driver;
        RIG.ang = OPEN;
        if (t < 0.32) { goTo(HX + 0.42, -0.4, Math.min(1, dt * 9)); faceL(-Math.PI / 2 + 0.2, Math.min(1, dt * 10)); pose.reach = seg(t, 0, 0.3); pose.duck = 0.5 * seg(t, 0, 0.3); }
        else if (t < 0.88) { const u = seg(t, 0.32, 0.88); goTo(HX + 0.85, -0.66, Math.min(1, dt * 7)); pose.reach = 1; pose.duck = lerp(0.5, -0.35, u); faceL(-Math.PI / 2 + 0.35, Math.min(1, dt * 6)); }
        else { const u = seg(t, 0.88, 1.3); pose.reach = 1 - u; pose.duck = lerp(-0.35, 0, u); pose.push = (1 - u) * 0.4; }
        if (t >= 0.33 && t - dt < 0.33) { G.sfx.play('thud', 0.7); G.shake(0.12); }
        if (d && d.st !== 'off' && t < 0.88) {
          d.st = t < 0.32 ? 'seat' : 'pulled';
          const u = seg(t, 0.34, 0.88), [sxw, szw] = atR(SEAT.x, SEAT.z), [ex, ez] = at(HX + 0.5, 0.08);
          d.x = lerp(sxw, ex, u); d.z = lerp(szw, ez, u);
          d.y = lerp(seatY(v) - hipH(d.c), G.ground(ex, ez), seg(t, 0.4, 0.85)) + Math.sin(u * Math.PI) * 0.12;
          d.h = v.h + sd * lerp(0, -Math.PI / 2 - 0.3, u);
          d.pose = { sit: lerp(1, 0.1, seg(t, 0.4, 0.85)), flail: 0.25 + u * 0.6, duck: lerp(0, 0.4, u), wheel: t < 0.32 ? 0.8 : 0 };
        } else if (d && d.st === 'pulled' && t >= 0.88) {
          // throw him out: falls on his back away from the car
          const [ox, oz] = at(HX + 1.5, 0.3), dx = ox - d.x, dz = oz - d.z, l = Math.hypot(dx, dz) || 1;
          d.st = 'fall'; d.y = G.ground(d.x, d.z);
          G.People.startFall(d, (dx / l) * 4.5, (dz / l) * 4.5); d.fall.lie = 0.25 + Math.random() * 0.35;
          d.t = 0; G.shake(0.15);
        }
        if (t > 1.3) next('getin');
      } else if (s.ph === 'getin') {
        const t = s.t, f = s.from;
        RIG.ang = OPEN;
        if (t < 0.45) {
          const u = seg(t, 0, 0.45), [x, z] = at(HX + 0.3, -0.24);
          p.x = lerp(f.x, x, u); p.z = lerp(f.z, z, u); p.y = ground();
          p.h = angLerp(f.h, v.h + 0.15 * sd, u); pose.duck = 0.45 * u; pose.sit = 0.3 * u; loco = t < 0.3 ? 1.2 : -1;
        } else {
          const u = seg(t, 0.45, 1.05), [x0, z0] = at(HX + 0.3, -0.24), [x, z] = at(SEAT.x, SEAT.z);
          p.x = lerp(x0, x, u); p.z = lerp(z0, z, u);
          p.y = lerp(G.ground(x0, z0), seatY(v) - hipH(c), seg(t, 0.45, 0.9));
          p.h = angLerp(v.h + 0.15 * sd, v.h, u); pose.duck = 0.45 * (1 - u) - 0.1 * u; pose.sit = lerp(0.3, 1, seg(t, 0.45, 0.85));
        }
        if (t > 1.05) next('close');
      } else if (s.ph === 'close') {
        const t = s.t;
        const [x, z] = at(SEAT.x, SEAT.z); p.x = x; p.z = z; p.y = seatY(v) - hipH(c); p.h = v.h;
        pose.sit = 1; pose.duck = -0.1; pose.armOut = seg(t, 0, 0.18) * (1 - seg(t, 0.22, 0.5)); pose.wheel = seg(t, 0.3, 0.55);
        const k = clamp((t - 0.12) / 0.3, 0, 1); RIG.ang = OPEN * (1 - k * k);
        if (k >= 1 && !s.slam) { s.slam = 1; G.sfx.play('door', 1.1); G.shake(0.08); }
        if (t > 0.55) { if (sd < 0) next('slide'); else { finish(); return; } }
      } else if (s.ph === 'slide') { // passenger door used: shuffle across to the driver seat
        const u = seg(s.t, 0, 0.75), [x0, z0] = at(SEAT.x, SEAT.z), [x1, z1] = atR(SEAT.x, SEAT.z);
        RIG.ang = 0; p.x = lerp(x0, x1, u); p.z = lerp(z0, z1, u); p.h = v.h;
        p.y = seatY(v) - hipH(c) + Math.sin(u * Math.PI) * 0.08; pose.sit = 1; pose.duck = 0.25 * Math.sin(u * Math.PI); pose.wheel = seg(s.t, 0.6, 0.85);
        if (s.t > 0.85) { finish(); return; }
      }
    } else if (s.type === 'exit') {
      camFrame(dt, v, Math.atan2(-0.62 * sd, 0.78), 0.22);
      const seatP = () => { const [x, z] = at(SEAT.x, SEAT.z); p.x = x; p.z = z; p.y = seatY(v) - hipH(c); p.h = v.h; };
      if (s.ph === 'stop') {
        const [x, z] = atR(SEAT.x, SEAT.z); p.x = x; p.z = z; p.y = seatY(v) - hipH(c); p.h = v.h; pose.sit = 1; pose.wheel = 1; pose.duck = -0.1;
        if (Math.abs(v.vf || 0) < 0.5 || s.t > 1.6) next(sd < 0 ? 'slide' : 'open');
      } else if (s.ph === 'slide') {
        const u = seg(s.t, 0, 0.75), [x0, z0] = atR(SEAT.x, SEAT.z), [x1, z1] = at(SEAT.x, SEAT.z);
        p.x = lerp(x0, x1, u); p.z = lerp(z0, z1, u); p.h = v.h; p.y = seatY(v) - hipH(c) + Math.sin(u * Math.PI) * 0.08;
        pose.sit = 1; pose.duck = 0.25 * Math.sin(u * Math.PI);
        if (s.t > 0.8) next('open');
      } else if (s.ph === 'open') {
        const t = s.t; seatP(); pose.sit = 1; pose.wheel = 1 - seg(t, 0, 0.15); pose.armOut = seg(t, 0, 0.18) * (1 - seg(t, 0.35, 0.5));
        if (t >= 0.1 && t - dt < 0.1) G.sfx.play('abre', 0.8);
        RIG.ang = OPEN * seg(t, 0.1, 0.5);
        if (t > 0.5) next('out');
      } else if (s.ph === 'out') {
        const t = s.t; RIG.ang = OPEN;
        if (t < 0.45) {
          const u = seg(t, 0, 0.45), [x0, z0] = at(SEAT.x, SEAT.z), [x, z] = at(HX + 0.28, -0.24);
          p.x = lerp(x0, x, u); p.z = lerp(z0, z, u); p.y = lerp(seatY(v) - hipH(c), G.ground(x, z), seg(t, 0.1, 0.45));
          p.h = angLerp(v.h, v.h + sd * Math.PI / 2, u); pose.sit = lerp(1, 0.4, u); pose.duck = 0.45 * u;
        } else {
          const u = seg(t, 0.45, 0.95), [x0, z0] = at(HX + 0.28, -0.24), [x, z] = at(HX + 0.68, -0.5);
          p.x = lerp(x0, x, u); p.z = lerp(z0, z, u); p.y = G.ground(p.x, p.z);
          p.h = angLerp(v.h + sd * Math.PI / 2, v.h + 0.4 * sd, u); pose.sit = 0.4 * (1 - u); pose.duck = 0.45 * (1 - u);
          loco = t < 0.85 ? 1.1 : -1;
        }
        if (t > 0.95) next('close');
      } else if (s.ph === 'close') {
        const t = s.t; p.y = ground();
        pose.push = seg(t, 0, 0.18) * (1 - seg(t, 0.35, 0.55));
        const k = clamp((t - 0.1) / 0.3, 0, 1); RIG.ang = OPEN * (1 - k * k);
        if (k >= 1 && !s.slam) { s.slam = 1; G.sfx.play('door', 1.1); }
        if (t > 0.5) { faceL(0.4, 1); finish(); return; }
      }
    } else if (s.type === 'jetin') {
      const TY = typeOf(v), t = s.t, u = clamp(t / 0.75, 0, 1), f = s.p0, sy = v.y + TY.seat.y - hipH(c);
      const [x, z] = [v.x + Math.sin(v.h) * TY.seat.z, v.z + Math.cos(v.h) * TY.seat.z];
      p.x = lerp(f.x, x, ease(u)); p.z = lerp(f.z, z, ease(u)); p.y = lerp(f.y, sy, u) + Math.sin(u * Math.PI) * (0.9 + Math.max(0, f.y - sy) * 0.3);
      p.h = angLerp(f.h, v.h, Math.min(1, u * 1.6));
      pose.sit = 0.35 + 0.4 * u; pose.spread = 0.3 * u; pose.reach = Math.sin(u * Math.PI) * 0.6; pose.wheel = u > 0.7 ? 1 : 0;
      if (t >= 0.75 && !s.land) { s.land = 1; G.sfx.play('land', 0.4); if (!TY.land) G.sfx.play('splash', 0.25); }
      if (t > 0.85) { finish(); return; }
    } else if (s.type === 'jetout') {
      const LND = typeOf(v).land || s.at.land, t = s.t, u = clamp(t / 0.7, 0, 1), f = s.p0, ty = LND ? G.ground(s.at.x, s.at.z) : G.WL - 0.9;
      p.x = lerp(f.x, s.at.x, ease(u)); p.z = lerp(f.z, s.at.z, ease(u)); p.y = lerp(f.y, ty, u * u) + Math.sin(u * Math.PI) * 0.7;
      pose.sit = 0.75 * (1 - u) + 0.3 * Math.sin(u * Math.PI); pose.spread = 0.3 * (1 - u); pose.reach = Math.sin(u * Math.PI) * 0.8;
      if (t >= 0.62 && !s.spl) { s.spl = 1; G.sfx.play(LND ? 'step' : 'splash', 0.8); }
      if (t > 0.72) { finish(); return; }
    } else if (s.type === 'cabin') { // [Veículos] bus / truck: walk to the door, climb the step, gone inside
      const TY = typeOf(v), [dx0, dz0] = L2W(v, TY.door[0] + Math.sign(TY.door[0]) * 0.5, TY.door[1]);
      if (s.ph === 'walk') {
        const dx = dx0 - p.x, dz = dz0 - p.z, d = Math.hypot(dx, dz);
        if (d > 0.1) { const st = Math.min(d, (d > 2 ? 4.6 : 2) * dt); p.x += dx / d * st; p.z += dz / d * st; p.h = angLerp(p.h, Math.atan2(dx, dz), Math.min(1, dt * 10)); loco = st / Math.max(dt, 1e-4); G.pushOut(p, 0.33, p.y + 0.3); }
        p.y = G.ground(p.x, p.z);
        if (d < 0.15 || s.t > 6) { p.x = dx0; p.z = dz0; next('climb'); }
      } else {
        const u = clamp(s.t / 0.55, 0, 1), [ix, iz] = L2W(v, TY.door[0] * 0.55, TY.door[1]);
        p.h = angLerp(p.h, v.h - Math.sign(TY.door[0]) * Math.PI / 2, Math.min(1, dt * 12));
        p.x = lerp(dx0, ix, u); p.z = lerp(dz0, iz, u); p.y = G.ground(dx0, dz0) + (TY.up || 0.8) * ease(u); loco = 1.2;
        if (s.t >= 0.12 && s.t - dt < 0.12) G.sfx.play('abre', 0.8);
        if (s.t > 0.6) { finish(); return; }
      }
    } else if (s.type === 'cabout') {
      const u = clamp(s.t / 0.5, 0, 1), TY = typeOf(v), [x0, z0] = L2W(v, TY.door[0], TY.door[1]), [x1, z1] = L2W(v, TY.door[0] + Math.sign(TY.door[0]) * 0.9, TY.door[1]);
      p.x = lerp(x0, x1, u); p.z = lerp(z0, z1, u); p.y = lerp(v.y + (TY.up || 0.8), G.ground(x1, z1), ease(u)); loco = u < 0.9 ? 1.2 : -1;
      if (s.t >= 0.05 && s.t - dt < 0.05) G.sfx.play('abre', 0.8);
      if (s.t > 0.55) { finish(); return; }
    }
    if (sd < 0 && pose.armOut) { pose.armOutR = pose.armOut; pose.armOut = 0; }
    // proxy = what the camera / police / minimap follow during the sequence
    const [dx, dz] = at(HX + 0.3, 0.1);
    proxy.x = p.x * 0.7 + dx * 0.3; proxy.z = p.z * 0.7 + dz * 0.3; proxy.y = Math.max(p.y, v.y); proxy.h = p.h;
    // animate the player
    c.root.visible = true;
    if (loco >= 0) G.People.locomote(c, loco, dt, false); else G.People.playPose(c, 'idle', dt * 2);
    place(c, p.x, p.y, p.z, p.h);
    c.mix.update(dt);
    applyPose(c, pose);
  }

  // rider stays visible on the jet ski
  const _q2 = new T.Quaternion(), _e2 = new T.Euler();
  function mountRider(dt, v, c, TY) { // [Veículos] rider follows the moto's lean / wheelie; bikes pedal
    v.g.updateMatrixWorld(); const w = v.g.localToWorld(_V.set(TY.seat.x, TY.seat.y, TY.seat.z));
    c.root.visible = true; v.g.getWorldQuaternion(_q2);
    const hh = hipH(c), up = _S.set(0, hh, 0).applyQuaternion(_q2);
    c.root.position.set(w.x - up.x, w.y - up.y, w.z - up.z); c.root.quaternion.copy(_q2); _e2.setFromQuaternion(_q2, 'YXZ');
    G.People.playPose(c, 'idle', dt * 2, 0.5); c.mix.update(dt);
    const sp = Math.abs(v.vf || 0), po = Object.assign({}, TY.pose); po.duck = (po.duck || 0) + Math.min(0.25, sp * 0.008);
    if (sp < 0.6 && !TY.pedal) { po.spread = 0.35; } // feet down at a stop
    applyPose(c, po);
    if (TY.pedal && sp > 0.3) { const B = bones(c), ph = (v.wrot || 0) * 0.55; rot(c, B.LeftUpLeg, X, 0.4 * Math.sin(ph)); rot(c, B.RightUpLeg, X, -0.4 * Math.sin(ph)); rot(c, B.LeftLeg, X, 0.45 * Math.cos(ph)); rot(c, B.RightLeg, X, -0.45 * Math.cos(ph)); }
  }
  function jetRider(dt) {
    const P = G.Player, v = P.vehicle, c = P.c;
    if (!v || !c || !v.g || typeOf(v).style !== 'hop' || (G.Nautica && G.Nautica.guia(v))) return;
    if (typeOf(v).land) return mountRider(dt, v, c, typeOf(v));
    const TY = typeOf(v); v.g.updateMatrixWorld(); const w = v.g.localToWorld(_V.set(TY.seat.x, TY.seat.y, TY.seat.z));
    c.root.visible = true;
    place(c, w.x, w.y - hipH(c), w.z, v.h, v.pitch || 0, v.roll || 0);
    G.People.playPose(c, 'idle', dt * 2, 0.5); c.mix.update(dt);
    applyPose(c, { sit: 0.75, spread: 0.3, wheel: 1, duck: 0.25 + Math.min(0.25, Math.abs(v.vf || 0) * 0.01) });
  }

  // ---------------------------------------------------------------- button hook (chained)
  function onAct() {
    if (S) return true;                                  // busy animating: swallow the button
    const P = G.Player;
    if (!P || !G.People || !G.Veh || !P.c || (G.Health && G.Health.dead)) return false;
    if (P.vehicle) {
      const v = P.vehicle;
      if (v === proxy) return true;
      if (v.mode !== 'player' || v.service || !G.Veh.list.includes(v)) return false;
      return startExit(v);
    }
    if (P.fall) return true;
    const v = G.Veh.nearest(P.x, P.z, 5.5);
    if (!v || v.mode === 'npc' || v.mode === 'police' || v.service) return false;
    if (v.kind === 'jet' && v.mode !== 'parked') return false;
    return startEnter(v);
  }

  // ---------------------------------------------------------------- test hook (harness)
  let testDone = false;
  function testHook() {
    if (testDone || !QS.get('carjacktest') || (G.clock || 0) < 0.05) return; testDone = true;
    const P = G.Player, kind = QS.get('cjkind') || 'traffic', L = G.Veh.list;
    const near = (f) => L.filter(f).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0];
    let v;
    if (kind === 'jet' || kind === 'jetexit') v = near((o) => o.kind === 'jet');
    else if (kind === 'traffic') v = near((o) => o.kind === 'car' && o.mode === 'traffic' && !o.serra && !o.hidden);
    else v = near((o) => o.kind === 'car' && o.mode === 'parked' && !o.hidden);
    if (!v) { console.warn('carjacktest: no vehicle'); return; }
    if (v.mode === 'traffic') { v.vf = 0; v.stun = 99; }
    G.cam.yaw = v.h + Math.atan2(-0.62, 0.78); G.cam.pitch = 0.2;
    if (kind === 'jet') { const [x, z] = [v.x + Math.cos(v.h) * 3, v.z - Math.sin(v.h) * 3]; P.x = x; P.z = z; P.y = G.WL - 1.2; P.swim = true; startEnter(v); }
    else if (kind === 'jetexit') { G.Veh.enter(v); P.enterVehicle(v); startExit(v); }
    else if (kind === 'exit' || kind === 'roll') {
      G.Veh.enter(v); P.enterVehicle(v);
      if (kind === 'roll') { v.vf = 22; v.vx = Math.sin(v.h) * 22; v.vz = Math.cos(v.h) * 22; }
      startExit(v);
    } else { const [x, z] = L2W(v, HX + 3.2, -3.5); P.x = x; P.z = z; P.y = G.ground(x, z); P.h = v.h; startEnter(v); }
    (QS.get('cjdebug') ? console.error : console.warn)('carjacktest', kind, 'car', v.x.toFixed(1), v.z.toFixed(1), 'h', v.h.toFixed(2), 'mode', v.mode, 'IB', !!IB, 'IG', !!IG, 'hipH', hipH(P.c).toFixed(2),
      'bones', ['Hips', 'Spine', 'LeftUpLeg', 'LeftLeg', 'LeftArm', 'LeftForeArm'].map((n) => (bones(P.c)[n] ? 1 : 0)).join(''),
      'idleTracks', P.c.A.idle.getClip().tracks.length);
    const step = QS.get('cjstep'), tt = +(QS.get('cjt') || 0);
    if (step) {
      const dt = 1 / 60;
      for (let i = 0; i < 3000; i++) {
        if (S && S.ph === step && S.t >= tt) break;
        if (!S && step === 'done' && (S === null) && (testHook.after = (testHook.after || 0) + dt) >= tt) break;
        if (S) stepSeq(dt); else if (kind === 'roll' && P.fall) { G.People.updateFall(P, P.c, dt); P.c.root.position.set(P.x, P.y, P.z); P.c.root.rotation.y = P.h; P.c.mix.update(dt); }
        for (const d of drivers) stepDriver(d, dt);
        rigAuto(dt);
      }
      frozen = true;
      (QS.get('cjdebug') ? console.error : console.warn)('carjacktest frozen at', S ? S.ph + ' ' + S.t.toFixed(2) : 'done', 'drivers', drivers.map((d) => d.st).join(','));
    }
    const cc = QS.get('cjcam');
    if (cc) {
      const a = cc.split(',').map(Number), orig = G.render;
      G.render = () => {
        const [x, z] = L2W(v, a[0], a[2]), [tx, tz] = L2W(v, a[3], a[5]);
        G.camera.position.set(x, v.y + a[1], z); G.camera.lookAt(tx, v.y + a[4], tz);
        if (a[6]) { G.camera.fov = a[6]; G.camera.updateProjectionMatrix(); }
        if (orig) orig(); else G.renderer.render(G.scene, G.camera);
      };
    }
  }

  // ---------------------------------------------------------------- module
  let ok = false, warm = 0;
  G.register({
    name: 'carjack', label: 'Destrancando as portas…',
    init() {
      if (!G.People || !G.Player || !G.Veh) return;
      findInstanced();
      if (IB) buildRig();
      makeDriver('man'); makeDriver('woman');
      hipH(G.Player.c);
      const prev = G.onAct;
      G.onAct = () => (prev && prev()) || onAct();
      for (let i = 0; i < 2; i++) makeDriver(i ? 'woman' : 'man'); // [Veículos] extra drivers for thrown motoboys / bus drivers
      G.carjack = { entrarRavi: startEnter, seq: () => S, api: { L2W, W2L, applyPose, hipH, useCar, place, seatY, carona, solta, porta: (a) => { RIG.a2 = a; }, OPEN, seat: () => SEAT, HX: () => HX, sd: () => RIG.sd, tipo: (v) => typeOf(v).style, bloqueada: doorBlocked }, busy: () => !!S, sairJa: () => { const v = G.Player.vehicle; if (v && !S) startExit(v); }, proxy, abort, drivers, rigV: () => RIG.v,
        // [Veículos] spawn a skinned civilian thrown on the ground (crashed motoboy, carjacked bus driver…)
        throwDriver(x, y, z, vx, vz, v, lie) { const d = getDriver(); d.v = v || null; d.x = x; d.y = y; d.z = z; d.h = 0; d.st = 'fall'; d.t = 0; d.c.root.visible = true; d.pose = null; G.People.startFall(d, vx, vz); d.fall.lie = lie || 1.6 + Math.random(); return d; } };
      ok = true;
    },
    update(dt) {
      if (!ok) return;
      if (warm < 3) { warm++; if (warm === 3 && RIG.g && !RIG.v) RIG.g.visible = false; }
      testHook();
      if (!frozen) {
        if (S) stepSeq(dt);
        for (const d of drivers) stepDriver(d, dt);
        rigAuto(dt);
      }
      const P = G.Player;
      if (S && P.c) P.c.root.visible = true;
      else if (!frozen) jetRider(dt);
      else if (P.vehicle && P.vehicle.kind === 'jet') P.c.root.visible = true;
      if (frozen) for (const d of drivers) if (d.st !== 'off') d.c.root.visible = true;
      rigSync();
    },
  });
})();

// ============================================================================
// SOLMAR CITY — underwater.js (owner: lead)
//  * Underwater view: when the camera goes below the wave surface the fog turns
//    into murky blue water, the sky is hidden, light shafts and floating
//    particles appear, sound is muffled, and the surface is seen from below
//    (ocean.js renders its back faces as a Snell window).
//  * Fish the GTA way: they do not exist until you are in or near the water.
//    Schools are spawned around the swimmer, live while you are there and are
//    dropped (mesh hidden, no updates) as soon as you leave. Cost when dry: 0.
//  * Swimming animation: procedural front crawl / flutter kick / dive pose
//    layered on the player's skeleton after the mixer runs.
//  * Breath meter while diving.
// ============================================================================
(function () {
  const WLV = () => (window.G.waterY ? window.G.waterY(window.G.camera.position.x, window.G.camera.position.z) : window.G.WL);
  const G = window.G, T = G.T;
  let under = false, saved = null, overlay, airBar, airWrap, lowpass = null;
  const SCHOOLS = 5, PER = 26, SOLO = 8, NF = SCHOOLS * PER + SOLO;
  let fishMesh, fishOn = false, schools = [], solos = [], shafts, motes;
  const tm = new T.Matrix4(), tq = new T.Quaternion(), tv = new T.Vector3(), ts = new T.Vector3(), te = new T.Euler(0, 0, 0, 'YXZ');

  // ---------------------------------------------------------------- fish
  function fishGeo() {
    // low-poly fish along +Z: body (lathe) + tail fin + dorsal fin, ~60 tris
    const pts = [[0, -0.5], [0.07, -0.42], [0.13, -0.22], [0.15, 0], [0.12, 0.22], [0.06, 0.4], [0, 0.48]].map(([r, y]) => new T.Vector2(r, y));
    const body = new T.LatheGeometry(pts, 7); body.rotateX(Math.PI / 2); body.scale(0.7, 1, 1);
    const tail = new T.BufferGeometry(); tail.setAttribute('position', new T.Float32BufferAttribute([0, 0, -0.45, 0, 0.2, -0.72, 0, -0.2, -0.72], 3)); tail.computeVertexNormals();
    const fin = new T.BufferGeometry(); fin.setAttribute('position', new T.Float32BufferAttribute([0, 0.1, 0.1, 0, 0.24, -0.15, 0, 0.1, -0.25], 3)); fin.computeVertexNormals();
    for (const q of [body, tail, fin]) { q.deleteAttribute('uv'); q.deleteAttribute('normal'); }
    const g = G.merge([body, tail, fin]); g.computeVertexNormals();
    // per-vertex "along body" coordinate for the swim wiggle
    const p = g.attributes.position, a = new Float32Array(p.count); for (let i = 0; i < p.count; i++) a[i] = p.getZ(i); g.setAttribute('aZ', new T.BufferAttribute(a, 1));
    return g;
  }
  function buildFish() {
    const mat = new T.MeshStandardMaterial({ roughness: 0.35, metalness: 0.55, side: T.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uT = G.U.time;
      sh.vertexShader = 'uniform float uT; attribute float aZ;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = float(gl_InstanceID) * 1.7;
        float tailW = smoothstep(0.3, -0.7, aZ);
        transformed.x += sin(uT * 9.0 + ph + aZ * 5.0) * 0.09 * (0.25 + tailW);`);
    };
    fishMesh = new T.InstancedMesh(fishGeo(), mat, NF);
    fishMesh.instanceMatrix.setUsage(T.DynamicDrawUsage); fishMesh.frustumCulled = false; fishMesh.visible = false; fishMesh.userData.noCull = true;
    const palette = ['#c9d6dd', '#e8c547', '#4fa3d1', '#f07a3a', '#9fb7a0', '#e0e0e8', '#ffd23f', '#3b6ea5'];
    for (let i = 0; i < NF; i++) fishMesh.setColorAt(i, new T.Color(palette[i < SCHOOLS * PER ? Math.floor(i / PER) % palette.length : (i * 3) % palette.length]));
    G.scene.add(fishMesh); G.noReflect.push(fishMesh);
  }
  function waterDepth(x, z) { return WLV() - G.smoothGround(x, z); }
  function spawnAround(px, pz) {
    schools = []; solos = [];
    for (let s = 0; s < SCHOOLS; s++) {
      let x = px, z = pz; for (let k = 0; k < 12; k++) { const a = Math.random() * 6.283, r = 8 + Math.random() * 30; x = px + Math.cos(a) * r; z = pz + Math.sin(a) * r; if (waterDepth(x, z) > 2.2) break; }
      const d = waterDepth(x, z); if (d < 1.6) { schools.push(null); continue; }
      const size = s % 2 ? 0.5 : 0.8;
      schools.push({ x, z, y: WLV() - 0.9 - Math.random() * Math.max(0.2, d - 1.6), h: Math.random() * 6.283, v: 1 + Math.random(), t: 0, size, scare: 0,
        off: Array.from({ length: PER }, () => [(Math.random() - 0.5) * 3.2, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 3.6, 0.8 + Math.random() * 0.4]) });
    }
    for (let i = 0; i < SOLO; i++) { const a = Math.random() * 6.283, r = 5 + Math.random() * 25, x = px + Math.cos(a) * r, z = pz + Math.sin(a) * r, d = waterDepth(x, z);
      solos.push(d > 1.6 ? { x, z, y: WLV() - 1 - Math.random() * (d - 1.6), h: Math.random() * 6.283, v: 0.6 + Math.random() * 0.8, t: Math.random() * 5, size: 0.9 + Math.random() * 1.3 } : null); }
  }
  function steer(f, dt, px, py, pz) {
    f.t -= dt; if (f.t < 0) { f.t = 2 + Math.random() * 4; f.ht = f.h + (Math.random() - 0.5) * 2; }
    if (f.ht !== undefined) f.h += G.clamp(G.angD(f.h, f.ht), -dt * 1.2, dt * 1.2);
    // flee from the swimmer
    const dx = f.x - px, dz = f.z - pz, d = Math.hypot(dx, dz, (f.y - py) * 1.5);
    let sp = f.v; if (d < 4.5) { f.ht = Math.atan2(dx, dz); sp = 4.5; f.t = 1; }
    const nx = f.x + Math.sin(f.h) * sp * dt, nz = f.z + Math.cos(f.h) * sp * dt;
    if (waterDepth(nx, nz) < 1.4 || Math.hypot(nx - px, nz - pz) > 55) { f.h += Math.PI * 0.9; f.ht = f.h; } else { f.x = nx; f.z = nz; }
    const floor = G.smoothGround(f.x, f.z) + 0.5, top = WLV() - 0.5; f.y = G.clamp(f.y + Math.sin(G.clock * 0.5 + f.h) * 0.2 * dt, floor, top);
    return sp;
  }
  function updateFish(dt, active) {
    const P = G.Player, px = P.x, pz = P.z, py = P.y;
    if (!active) { if (fishOn) { fishOn = false; fishMesh.visible = false; schools = []; solos = []; } return; }
    if (!fishOn) { fishOn = true; fishMesh.visible = true; spawnAround(px, pz); }
    // re-seed schools left far behind
    schools.forEach((s, i) => { if (!s || Math.hypot(s.x - px, s.z - pz) > 60) { const keep = schools; spawnAround(px, pz); const fresh = schools[i]; schools = keep; schools[i] = fresh; } });
    let n = 0;
    for (const s of schools) {
      if (!s) { for (let k = 0; k < PER; k++) { tm.makeScale(0, 0, 0); fishMesh.setMatrixAt(n++, tm); } continue; }
      const sp = steer(s, dt, px, py, pz);
      for (const [ox, oy, oz, sc] of s.off) {
        const c = Math.cos(s.h), sn = Math.sin(s.h), w = Math.sin(G.clock * 1.3 + ox * 2 + oz) * 0.4;
        tv.set(s.x + ox * c + (oz + w) * sn, Math.min(WLV() - 0.35, s.y + oy), s.z - ox * sn + (oz + w) * c);
        te.set(Math.sin(G.clock + oz) * 0.08, s.h + Math.sin(G.clock * 2 + ox) * 0.15 * (sp > 3 ? 0.3 : 1), 0); tq.setFromEuler(te);
        ts.setScalar(s.size * sc * 0.45); tm.compose(tv, tq, ts); fishMesh.setMatrixAt(n++, tm);
      }
    }
    for (const f of solos) {
      if (!f) { tm.makeScale(0, 0, 0); fishMesh.setMatrixAt(n++, tm); continue; }
      steer(f, dt, px, py, pz); te.set(0, f.h, 0); tq.setFromEuler(te); ts.setScalar(f.size * 0.55); tm.compose(tv.set(f.x, f.y, f.z), tq, ts); fishMesh.setMatrixAt(n++, tm);
    }
    fishMesh.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- underwater view
  function buildView() {
    overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:4;opacity:0;transition:opacity .25s;background:radial-gradient(ellipse at 50% 20%, rgba(60,170,190,.10), rgba(2,40,60,.42) 70%, rgba(0,20,35,.65));mix-blend-mode:normal';
    document.body.appendChild(overlay);
    airWrap = document.createElement('div');
    airWrap.style.cssText = 'position:fixed;left:50%;top:14px;transform:translateX(-50%);width:160px;height:9px;border-radius:5px;background:rgba(0,0,0,.45);z-index:20;display:none;overflow:hidden;border:1px solid rgba(255,255,255,.35)';
    airBar = document.createElement('div'); airBar.style.cssText = 'height:100%;width:100%;background:linear-gradient(90deg,#7fe6ff,#d8fbff)'; airWrap.appendChild(airBar); document.body.appendChild(airWrap);
    // god rays: additive vertical planes around the camera
    const rc = G.cv(64, 128), rx = rc.getContext('2d'), gh = rx.createLinearGradient(0, 0, 64, 0); gh.addColorStop(0, 'rgba(255,255,255,0)'); gh.addColorStop(0.5, 'rgba(255,255,255,1)'); gh.addColorStop(1, 'rgba(255,255,255,0)'); rx.fillStyle = gh; rx.fillRect(0, 0, 64, 128);
    rx.globalCompositeOperation = 'destination-in'; const gv = rx.createLinearGradient(0, 0, 0, 128); gv.addColorStop(0, 'rgba(0,0,0,1)'); gv.addColorStop(1, 'rgba(0,0,0,0)'); rx.fillStyle = gv; rx.fillRect(0, 0, 64, 128);
    const rayM = new T.MeshBasicMaterial({ color: 0x9fe8ff, map: new T.CanvasTexture(rc), transparent: true, opacity: 0.08, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false });
    const rg = new T.PlaneGeometry(1.6, 26); rg.translate(0, -13, 0);
    shafts = new T.InstancedMesh(rg, rayM, 14); shafts.visible = false; shafts.frustumCulled = false; shafts.userData.noCull = true; G.scene.add(shafts);
    // suspended particles
    const mp = new Float32Array(600 * 3); for (let i = 0; i < mp.length; i++) mp[i] = (Math.random() - 0.5) * 24;
    const mg = new T.BufferGeometry(); mg.setAttribute('position', new T.BufferAttribute(mp, 3));
    motes = new T.Points(mg, new T.PointsMaterial({ color: 0xcfefff, size: 0.05, transparent: true, opacity: 0.55, depthWrite: false })); motes.visible = false; motes.frustumCulled = false; G.scene.add(motes);
  }
  function setUnder(on) {
    if (on === under) return; under = on;
    const sc = G.scene;
    if (on) {
      saved = { col: sc.fog.color.getHex(), near: sc.fog.near, far: sc.fog.far, exp: G.renderer.toneMappingExposure, bg: sc.background }; sc.background = sc.fog.color;
      G.sky && (G.sky.visible = false);
      if (G.AC && G.sfxOut && !lowpass) { try { lowpass = G.AC.createBiquadFilter(); lowpass.type = 'lowpass'; lowpass.frequency.value = 600; const dest = G.sfxOut.context.destination; G.sfxOut.disconnect(); G.sfxOut.connect(lowpass); lowpass.connect(dest); } catch (e) { lowpass = null; } }
      if (G.sfx) try { G.sfx.play('splash', 0.4); } catch (e) {}
    } else if (saved) {
      sc.background = saved.bg; sc.fog.color.setHex(saved.col); sc.fog.near = saved.near; sc.fog.far = saved.far; G.renderer.toneMappingExposure = saved.exp;
      G.sky && (G.sky.visible = true);
      if (lowpass) { try { G.sfxOut.disconnect(); lowpass.disconnect(); G.sfxOut.connect(G.sfxOut.context.destination); } catch (e) {} lowpass = null; }
    }
    overlay.style.opacity = on ? 1 : 0; shafts.visible = motes.visible = on;
  }
  // ---------------------------------------------------------------- procedural swim pose (now captured clips: agua.js)
  let bones = null;
  const ax = new T.Vector3(), pq = new T.Quaternion(), rq = new T.Quaternion();
  function findBones() {
    const c = G.Player && G.Player.c; if (!c) return null;
    const get = (n) => { let b = null; c.model.traverse((o) => { if (!b && o.isBone && (o.name === n || o.name.endsWith(':' + n) || o.name.endsWith(n))) b = o; }); return b; };
    const b = { LA: get('LeftArm'), RA: get('RightArm'), LF: get('LeftForeArm'), RF: get('RightForeArm'), LU: get('LeftUpLeg'), RU: get('RightUpLeg'), LL: get('LeftLeg'), RL: get('RightLeg'), H: get('Head') };
    return b.LA && b.RA ? b : null;
  }
  function rotAbout(bone, axisWorld, ang) { // rotate a bone about a world-space axis, whatever the rig's local axes are
    bone.parent.getWorldQuaternion(pq); ax.copy(axisWorld).applyQuaternion(pq.invert()).normalize();
    rq.setFromAxisAngle(ax, ang); bone.quaternion.premultiply(rq); bone.updateMatrixWorld(true);
  }
  const right = new T.Vector3(), fwd = new T.Vector3();
  function swimPose() {
    const P = G.Player; if (!P || !P.swim || P.vehicle || P.fall) return;
    if (bones && bones.c !== P.c) bones = null; if (!bones) { bones = findBones(); if (bones) bones.c = P.c; } if (!bones) return;
    const c = P.c; c.root.updateMatrixWorld(true);
    right.set(Math.cos(P.h), 0, -Math.sin(P.h)); // body's lateral axis (model faces +Z rotated by h)
    const ph = (P.swimPh || 0) * Math.PI * 2, mv = P.swimMove || 0, diving = (P.dive || 0) > 0.2;
    if (mv > 0.15 || diving) {
      // front crawl: each arm sweeps a full circle, half a cycle apart; elbows bend on recovery
      const amp = 1;
      rotAbout(bones.LA, right, -(ph % (Math.PI * 2)) * amp + 1.2);
      rotAbout(bones.RA, right, -((ph + Math.PI) % (Math.PI * 2)) * amp + 1.2);
      if (bones.LF) rotAbout(bones.LF, right, -Math.max(0, Math.sin(ph)) * 0.9);
      if (bones.RF) rotAbout(bones.RF, right, -Math.max(0, Math.sin(ph + Math.PI)) * 0.9);
      // flutter kick
      const k = Math.sin(ph * 3) * 0.32;
      if (bones.LU) rotAbout(bones.LU, right, k); if (bones.RU) rotAbout(bones.RU, right, -k);
      if (bones.LL) rotAbout(bones.LL, right, -Math.max(0, k) * 0.6); if (bones.RL) rotAbout(bones.RL, right, -Math.max(0, -k) * 0.6);
      if (bones.H && !diving) rotAbout(bones.H, fwd.set(Math.sin(P.h), 0, Math.cos(P.h)), Math.sin(ph) * 0.35); // breathing to the side
    } else {
      // treading water: arms sculling sideways, slow egg-beater legs
      const s = Math.sin(ph * 1.4) * 0.35;
      rotAbout(bones.LA, fwd.set(Math.sin(P.h), 0, Math.cos(P.h)), 1.0 + s); rotAbout(bones.RA, fwd, -1.0 - s);
      if (bones.LU) rotAbout(bones.LU, right, 0.5 + Math.sin(ph * 2) * 0.2); if (bones.RU) rotAbout(bones.RU, right, 0.5 - Math.sin(ph * 2) * 0.2);
      if (bones.LL) rotAbout(bones.LL, right, -0.9); if (bones.RL) rotAbout(bones.RL, right, -0.9);
    }
  }

  // ---------------------------------------------------------------- breath
  let air = 1, gasp = 0;
  function updateAir(dt) {
    const P = G.Player, deepDive = P.swim && !!(G.Agua && G.Agua.S.under);
    if (deepDive) air = Math.max(0, air - dt / 35); else air = Math.min(1, air + dt / 4);
    airWrap.style.display = air < 0.999 || deepDive ? 'block' : 'none'; airBar.style.width = (air * 100).toFixed(1) + '%';
    airBar.style.background = air < 0.25 ? 'linear-gradient(90deg,#ff5a5a,#ffb0b0)' : 'linear-gradient(90deg,#7fe6ff,#d8fbff)';
    if (air <= 0 && G.Health) { gasp -= dt; if (gasp < 0) { gasp = 1; G.Health.damage(9, 'afogado'); } }
  }

  // The swimming simulation stores a body-centre height. The retargeted clips
  // can have a negative root translation (treading/idle), so align the rendered
  // torso and measure the actual pose rather than letting legs sink through tiles.
  let poolBody=null,poolBones=null;
  const poseA=new T.Vector3(),poseB=new T.Vector3(),poseD=new T.Vector3(),poseQ=new T.Quaternion();
  const reach=[['Head',.14],['Neck',.09],['Hips',.13],['LeftShoulder',.10],['RightShoulder',.10],['LeftArm',.09],['RightArm',.09],['LeftForeArm',.08],['RightForeArm',.08],['LeftHand',.08],['RightHand',.08],['LeftUpLeg',.10],['RightUpLeg',.10],['LeftLeg',.08],['RightLeg',.08],['LeftFoot',.09],['RightFoot',.09],['LeftToeBase',.08],['RightToeBase',.08]];
  function swimPoolPose(P,p){
    if(!P || !P.c || !p || !P.swim || !G.Agua.S.under)return null;
    const c=P.c,root=c.root;
    if(poolBody!==c.model){poolBody=c.model;poolBones=G.People.boneMap(c.model);}
    const bm=poolBones;if(!bm?.Hips || !bm.Head)return null;
    root.updateMatrixWorld(true);bm.Hips.getWorldPosition(poseA);bm.Head.getWorldPosition(poseB);
    poseA.subVectors(poseB,poseA).normalize();
    // Horizontal while submerged, with small pitch in the travel direction.
    const rise=G.clamp(G.Agua.S.v.y*.18,-.32,.32);
    poseD.set(Math.sin(P.h),rise,Math.cos(P.h)).normalize();
    poseQ.setFromUnitVectors(poseA,poseD);root.quaternion.premultiply(poseQ);root.updateMatrixWorld(true);
    const extent=()=>{let min=Infinity,max=-Infinity;for(const [n,r] of reach){const b=bm[n];if(!b)continue;b.getWorldPosition(poseB);min=Math.min(min,poseB.y-r);max=Math.max(max,poseB.y+r);}return {min,max};};
    const b=extent(),lo=p.bed+.025,hi=p.top-.08,dyMin=lo-b.min,dyMax=hi-b.max,center=P.y-(b.min+b.max)*.5;
    root.position.y+=dyMin<=dyMax?G.clamp(center,dyMin,dyMax):(dyMin+dyMax)*.5;root.updateMatrixWorld(true);
    return extent();
  }
  function poolCamera(){
    const P=G.Player,cam=G.camera;
    if(!P?.swim || !G.Agua.S.under)return;
    const p=G.Sol&&G.Sol.pool(P.x,P.z);if(!p)return;
    let dx=cam.position.x-p.x,dz=cam.position.z-p.z,u=dx*p.c-dz*p.s,v=dx*p.s+dz*p.c;
    if(p.r){const d=Math.hypot(u,v),r=Math.max(.12,p.r-.35);if(d>r){u*=r/d;v*=r/d;}}
    else{const w=Math.max(.12,p.hw-.24),d=Math.max(.12,p.hd-.24);u=G.clamp(u,-w,w);v=G.clamp(v,-d,d);}
    cam.position.set(p.x+u*p.c+v*p.s,G.clamp(cam.position.y,p.bed+.24,p.top-.16),p.z-u*p.s+v*p.c);
    const ty=G.clamp(P.y,p.bed+.3,p.top-.18);if(Math.hypot(cam.position.x-P.x,cam.position.y-ty,cam.position.z-P.z)>.12)cam.lookAt(P.x,ty,P.z);
    setUnder(true);
  }
  G.Agua.poolPose=swimPoolPose;
  G.register({
    name: 'underwater', label: 'Enchendo o mar de peixes…',
    init() { buildFish(); buildView(); const prev=G.afterCam;G.afterCam=(dt)=>{if(prev)prev(dt);poolCamera();}; },
    update(dt) {
      const cam = G.camera.position, P = G.Player;
      const surf = G.Agua ? G.Agua.surf(cam.x, cam.z) : WLV();
      const pool = G.Sol && (G.Sol.pool(cam.x,cam.z) || (P && G.Sol.pool(P.x,P.z)));
      if(P?.swim && G.Agua.S.under && pool)swimPoolPose(P,pool);
      const isUnder = cam.y < surf - 0.08 && G.smoothGround(cam.x, cam.z) < cam.y;
      setUnder(isUnder);
      if (under) {
        const f = G.scene.fog, depth = G.clamp((surf - cam.y) / 14, 0, 1), night = G.U.night.value;
        if (pool) { f.color.setRGB(0.18,0.46,0.57).multiplyScalar(1-night*0.65); f.near=2; f.far=22; } else { f.color.setRGB(0.03, 0.2 - depth * 0.08, 0.25 - depth * 0.08).multiplyScalar(1 - night * 0.8); f.near = 1; f.far = 46 - depth * 14; }
        shafts.visible = motes.visible = !pool;
        // light shafts slanting down from the surface around the camera
        for (let i = 0; i < 14; i++) { const a = i * 2.39996 + G.clock * 0.02, r = 3 + (i % 5) * 3.2; tv.set(cam.x + Math.cos(a) * r, surf, cam.z + Math.sin(a) * r); te.set(0.25, G.clock * 0.05 + i, 0.15); tq.setFromEuler(te); ts.set(0.6 + (i % 3) * 0.5, 1, 1); tm.compose(tv, tq, ts); shafts.setMatrixAt(i, tm); }
        shafts.instanceMatrix.needsUpdate = true; shafts.material.opacity = 0.09 * (1 - night) * (1 - depth * 0.6);
        motes.position.set(Math.round(cam.x / 12) * 12, cam.y, Math.round(cam.z / 12) * 12);
      }
      // fish exist only while the player swims (or the camera is under water near him)
      updateFish(dt, !!(!pool && P && (P.swim || (under && !P.vehicle))));
      if (P) updateAir(dt);
    },
  });
})();

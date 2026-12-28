// ============================================================================
// SOLMAR CITY — weather.js (owner: Agente Clima)
// Weather on top of the 24 h cycle: Sol / Nublado / Chuva / Tempestade.
//  * smooth transitions + random changes over time (button "Clima" forces one)
//  * global wind (G.wind, created in visuals.js): strength/gusts/direction drift
//  * rain: GPU-animated motion-blurred streaks around the camera (1 instanced draw),
//    splashes + ripples on the ground near the player (1 instanced draw),
//    wet darker asphalt with puddles + rain ripples (shader chunk in visuals.js, via G.WK.wet)
//  * lightning: branching bolt, sky + cloud flash, thunder with distance delay (Web Audio synth)
//  * rain / wind noise
// Writes G.WK = { cov, dark, rain, wet, storm, flash, bolt } read by visuals.js every frame.
// ============================================================================
(function () {
  const G = window.G, T = G.T;
  const NAMES = ['Sol', 'Nublado', 'Chuva', 'Tempestade'];
  const TARGET = [
    { cov: 0.47, dark: 0, rain: 0, storm: 0, wind: 3.5 },
    { cov: 0.74, dark: 0.45, rain: 0, storm: 0, wind: 6.5 },
    { cov: 0.93, dark: 0.82, rain: 0.62, storm: 0, wind: 8.5 },
    { cov: 1.0, dark: 1.0, rain: 1.0, storm: 1, wind: 14 },
  ];
  const NEXT = [[0, 0, 0, 1], [0, 0, 1, 2], [1, 2, 2, 3], [2, 2, 3]]; // random walk between states
  const QS = new URLSearchParams(location.search), SHOT = !!QS.get('shot');
  const WK = G.WK, W = G.wind;
  let w = 0, manualT = 0, nextChange = 300 + Math.random() * 300, rate = 1 / 45;
  const K = { cov: 0.47, dark: 0, rain: 0, storm: 0, wind: 3.5 };
  let store = {}; try { store = JSON.parse(localStorage.getItem('solmar_w') || '{}'); } catch (e) {}
  w = Math.min(3, store.w || 0);
  { const q = QS.get('weather'); if (q) { const m = { sol: 0, nublado: 1, chuva: 2, tempestade: 3, storm: 3, rain: 2 }; w = m[q.toLowerCase()] ?? (+q || 0); w = G.clamp(w | 0, 0, 3); } }
  Object.assign(K, TARGET[w]); WK.wet = w >= 2 ? 1 : 0;
  G.weatherName = NAMES[w];

  // ---------------------------------------------------------------- rain streaks
  const NR = 9000;
  let rain = null, rainU = null;
  function buildRain() {
    const g = new T.InstancedBufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3));
    g.setIndex([0, 2, 1, 1, 2, 3]);
    const a = new Float32Array(NR * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random();
    g.setAttribute('aP', new T.InstancedBufferAttribute(a, 4));
    g.instanceCount = 0;
    rainU = { uCam: { value: new T.Vector3() }, uT: { value: 0 }, uVel: { value: new T.Vector3(0, -10, 0) }, uRes: { value: new T.Vector2(1, 1) }, uLen: { value: 0.045 }, uWpx: { value: 1.2 }, uCol: { value: new T.Color(0.7, 0.75, 0.8) }, uA: { value: 0.5 } };
    const m = new T.ShaderMaterial({
      uniforms: rainU, transparent: true, depthWrite: false, fog: false,
      vertexShader: `uniform vec3 uCam; uniform float uT; uniform vec3 uVel; uniform vec2 uRes; uniform float uLen; uniform float uWpx; attribute vec4 aP; varying float vA; varying vec2 vUv;
        const vec3 BOX = vec3(46.0, 28.0, 46.0);
        void main(){
          float sp = 0.82 + 0.36 * aP.w;
          vec3 vel = uVel * sp;
          vec3 c = uCam + vec3(0.0, 4.0, 0.0);
          vec3 p = aP.xyz * BOX + vel * uT;
          p = c + mod(p - c + BOX * 0.5, BOX) - BOX * 0.5;
          vec3 tl = p - vel * uLen * (0.8 + 0.4 * aP.w);
          vec4 a = projectionMatrix * viewMatrix * vec4(p, 1.0);
          vec4 b = projectionMatrix * viewMatrix * vec4(tl, 1.0);
          vUv = position.xy;
          float dist = length(p - uCam);
          vA = smoothstep(0.9, 2.8, dist) * (1.0 - smoothstep(13.0, 23.0, dist)) * (0.5 + 0.5 * aP.w);
          if (a.w < 0.2 || b.w < 0.2) { gl_Position = vec4(3.0, 3.0, 3.0, 1.0); return; }
          float asp = uRes.x / uRes.y;
          vec2 sa = a.xy / a.w, sb = b.xy / b.w, d = (sb - sa) * vec2(asp, 1.0);
          if (dot(d, d) < 1e-10) d = vec2(0.0, -1.0);
          vec2 n = normalize(vec2(-d.y, d.x)); n.x /= asp;
          vec4 q = mix(a, b, position.y);
          float wpx = uWpx * (0.7 + 0.7 * aP.w) * (1.0 + 2.0 * (1.0 - smoothstep(1.0, 6.0, dist)));
          q.xy += n * position.x * wpx * 2.0 / uRes.y * q.w;
          gl_Position = q;
        }`,
      fragmentShader: `uniform vec3 uCol; uniform float uA; varying float vA; varying vec2 vUv;
        void main(){
          float across = 1.0 - abs(vUv.x);
          float along = sin(vUv.y * 3.14159) * 0.7 + (1.0 - vUv.y) * 0.3;
          gl_FragColor = vec4(uCol, uA * vA * across * across * along);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`,
    });
    rain = new T.Mesh(g, m); rain.frustumCulled = false; rain.renderOrder = 2; G.scene.add(rain); G.noReflect.push(rain);
  }

  // ---------------------------------------------------------------- splashes (flat ripple ring + little crown of droplets)
  const NS = 280;
  let spl = null, splU = null, splA = null;
  const sp = []; // CPU: {birth, life}
  function buildSplash() {
    const g = new T.InstancedBufferGeometry();
    // quad A: flat ring (k=0) in xz, quad B: vertical crown (k=1) x∈[-1,1], y∈[0,1]
    g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, -1, 0, 1, 1, 0, 1, -1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3));
    g.setAttribute('aK', new T.BufferAttribute(new Float32Array([0, 0, 0, 0, 1, 1, 1, 1]), 1));
    g.setIndex([0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6]);
    splA = new T.InstancedBufferAttribute(new Float32Array(NS * 4), 4); splA.setUsage(T.DynamicDrawUsage);
    const r = new Float32Array(NS); for (let i = 0; i < NS; i++) { r[i] = Math.random(); sp.push({ life: 0.32 + r[i] * 0.2 + 0.12 }); splA.setXYZW(i, 0, -1e4, 0, -10); }
    g.setAttribute('aS', splA); g.setAttribute('aR', new T.InstancedBufferAttribute(r, 1));
    g.instanceCount = NS;
    splU = { uT: { value: 0 }, uCam: { value: new T.Vector3() }, uCol: { value: new T.Color(0.8, 0.85, 0.9) }, uA: { value: 0 } };
    const m = new T.ShaderMaterial({
      uniforms: splU, transparent: true, depthWrite: false, fog: false,
      vertexShader: `uniform float uT; uniform vec3 uCam; attribute float aK; attribute vec4 aS; attribute float aR; varying vec2 vUv; varying float vAge; varying float vK; varying float vF;
        void main(){
          float life = 0.32 + aR * 0.2;
          float age = (uT - aS.w) / life;
          vec3 p = aS.xyz, pos;
          if (aK < 0.5) { float s = 0.05 + age * 0.3 * (0.7 + 0.6 * aR); pos = p + vec3(position.x * s, 0.02, position.z * s); vUv = position.xz; }
          else { vec3 tc = uCam - p; tc.y = 0.0; vec3 r = normalize(vec3(-tc.z, 0.0, tc.x) + 1e-5); float s = 0.11 * (0.7 + 0.6 * aR);
            pos = p + r * position.x * s + vec3(0.0, position.y * s * 1.3, 0.0); vUv = position.xy; }
          vAge = clamp(age, 0.0, 1.0); vK = aK;
          vF = 1.0 - smoothstep(12.0, 19.0, length(uCam - p));
          gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
          if (age < 0.0 || age > 1.0) gl_Position = vec4(3.0, 3.0, 3.0, 1.0);
        }`,
      fragmentShader: `uniform vec3 uCol; uniform float uA; varying vec2 vUv; varying float vAge; varying float vK; varying float vF;
        void main(){
          float a;
          if (vK < 0.5) { float r = length(vUv); a = smoothstep(0.7, 0.9, r) * (1.0 - smoothstep(0.9, 1.0, r)) * (1.0 - vAge) * 0.55; }
          else {
            a = 0.0;
            for (int i = 0; i < 5; i++) { float fi = float(i);
              float x = (fi / 4.0 * 2.0 - 1.0) * 0.85 * vAge;
              float y = 3.2 * vAge * (1.0 - vAge) * (0.55 + 0.45 * fract(fi * 0.618 + 0.2));
              float d = length(vec2(vUv.x - x, (vUv.y - y) * 1.4));
              a = max(a, 1.0 - smoothstep(0.05, 0.12, d)); }
            a *= (1.0 - vAge) * 0.85;
          }
          gl_FragColor = vec4(uCol, a * uA * vF);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`,
    });
    spl = new T.Mesh(g, m); spl.frustumCulled = false; spl.renderOrder = 1; G.scene.add(spl); G.noReflect.push(spl);
  }
  const fwd = new T.Vector3();
  function updateSplash(t, amount) {
    if (amount < 0.02) return;
    G.camera.getWorldDirection(fwd);
    const yaw = Math.atan2(fwd.x, fwd.z), cp = G.camera.position, n = Math.floor(NS * Math.min(1, amount * 1.2));
    let dirty = false;
    for (let i = 0; i < n; i++) {
      const s = sp[i];
      const b = splA.getW(i); if (t - b < s.life && b <= t + 1) continue;
      const a = yaw + (Math.random() - 0.5) * 2.4, r = 1.2 + Math.pow(Math.random(), 1.4) * 16;
      const x = cp.x + Math.sin(a) * r, z = cp.z + Math.cos(a) * r;
      let y = G.ground(x, z); if (y < G.WL) y = G.WL + 0.05;
      if (Math.abs(y - cp.y) > 30) { splA.setXYZW(i, x, -1e4, z, -10); dirty = true; continue; }
      splA.setXYZW(i, x, y + 0.01, z, t + Math.random() * 0.12); dirty = true;
    }
    if (dirty) splA.needsUpdate = true;
  }

  // ---------------------------------------------------------------- lightning
  const MAXV = 600;
  let bolt = null, boltPos = null, boltT = 0, nextBolt = 6, flashT = 0, flashLen = 0.5;
  function buildBolt() {
    const g = new T.BufferGeometry(); boltPos = new T.BufferAttribute(new Float32Array(MAXV * 3), 3); boltPos.setUsage(T.DynamicDrawUsage);
    g.setAttribute('position', boltPos); g.setDrawRange(0, 0);
    const m = new T.MeshBasicMaterial({ color: new T.Color(5, 5.4, 7), transparent: true, opacity: 1, blending: T.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, side: T.DoubleSide });
    bolt = new T.Mesh(g, m); bolt.frustumCulled = false; bolt.visible = false; bolt.renderOrder = 3; G.scene.add(bolt);
  }
  const bv = new T.Vector3(), bu = new T.Vector3(), side = new T.Vector3();
  function strike() {
    const cp = G.camera.position, ang = Math.random() * Math.PI * 2, dist = 500 + Math.random() * 2200;
    const bx = cp.x + Math.cos(ang) * dist, bz = cp.z + Math.sin(ang) * dist, gy = Math.max(G.WL, G.ground(bx, bz)), top = 1350;
    // main channel + 2–3 branches, built as camera-facing ribbons
    let nv = 0; const arr = boltPos.array;
    const ribbon = (pts, wd) => {
      for (let i = 1; i < pts.length && nv + 6 <= MAXV; i++) {
        const a = pts[i - 1], b = pts[i];
        bv.subVectors(b, a); bu.subVectors(a, cp); side.crossVectors(bv, bu).normalize().multiplyScalar(wd * (1 - i / pts.length * 0.6));
        const q = [a.x - side.x, a.y - side.y, a.z - side.z, a.x + side.x, a.y + side.y, a.z + side.z, b.x - side.x, b.y - side.y, b.z - side.z, b.x + side.x, b.y + side.y, b.z + side.z];
        for (const k of [0, 1, 2, 1, 3, 2]) { arr[nv * 3] = q[k * 3]; arr[nv * 3 + 1] = q[k * 3 + 1]; arr[nv * 3 + 2] = q[k * 3 + 2]; nv++; }
      }
    };
    const main = []; let x = bx + (Math.random() - 0.5) * 300, z = bz + (Math.random() - 0.5) * 300;
    const segs = 26, wd = 1.6 + dist / 900;
    for (let i = 0; i <= segs; i++) { const y = top + (gy - top) * (i / segs); main.push(new T.Vector3(x, y, z)); const f = i < segs - 1 ? 1 : 0; x += (Math.random() - 0.5) * 70 * f + (bx - x) * 0.12; z += (Math.random() - 0.5) * 70 * f + (bz - z) * 0.12; }
    ribbon(main, wd);
    for (let b = 0; b < 3; b++) {
      const s = 3 + ((Math.random() * (segs - 10)) | 0), br = [main[s].clone()]; let p = main[s].clone(), dx = (Math.random() - 0.5) * 90, dz = (Math.random() - 0.5) * 90;
      for (let i = 0; i < 7; i++) { p = p.clone(); p.x += dx + (Math.random() - 0.5) * 50; p.z += dz + (Math.random() - 0.5) * 50; p.y -= 40 + Math.random() * 40; br.push(p); }
      ribbon(br, wd * 0.5);
    }
    boltPos.needsUpdate = true; bolt.geometry.setDrawRange(0, nv); bolt.visible = true; boltT = 0.32; flashT = flashLen = 0.55 + Math.random() * 0.3;
    WK.bolt.set(bx, bz, 1);
    thunder(dist / 343, dist);
  }

  // ---------------------------------------------------------------- audio: rain hiss, wind, thunder (synth)
  let A = null;
  function initAudio() {
    const AC = G.AC; if (!AC) return;
    const out = G.ambOut || G.sfxOut || AC.destination;
    const mk = (sec, brown) => { const b = AC.createBuffer(1, AC.sampleRate * sec, AC.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { const wv = Math.random() * 2 - 1; if (brown) { l = (l + 0.02 * wv) / 1.02; d[i] = l * 3.5; } else d[i] = wv; } return b; };
    const white = mk(2, false), brown = mk(4, true);
    const loop = (buf, type, f, q) => { const s = AC.createBufferSource(); s.buffer = buf; s.loop = true; const fl = AC.createBiquadFilter(); fl.type = type; fl.frequency.value = f; if (q) fl.Q.value = q; const g = AC.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(out); s.start(); return { g, fl }; };
    A = { AC, out, brown, rainHi: loop(white, 'highpass', 2200), rainLo: loop(brown, 'lowpass', 900), wind: loop(brown, 'bandpass', 380, 0.7) };
  }
  function thunder(delay, dist) {
    if (!A) return;
    const AC = A.AC, t0 = AC.currentTime + Math.min(delay, 7), s = AC.createBufferSource(); s.buffer = A.brown;
    const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = dist < 900 ? 900 : 380;
    const g = AC.createGain(), near = 1 - G.clamp(dist / 2800, 0, 1), peak = 0.5 + near * 0.9;
    g.gain.setValueAtTime(0.0001, t0);
    if (dist < 1100) { g.gain.linearRampToValueAtTime(peak * 1.3, t0 + 0.03); g.gain.exponentialRampToValueAtTime(peak * 0.5, t0 + 0.35); }
    else g.gain.linearRampToValueAtTime(peak * 0.6, t0 + 0.4);
    for (let i = 1; i <= 6; i++) g.gain.linearRampToValueAtTime(peak * (0.25 + Math.random() * 0.5) * (1 - i / 7), t0 + 0.4 + i * 0.5);
    g.gain.linearRampToValueAtTime(0.0001, t0 + 4.2);
    lp.frequency.setValueAtTime(lp.frequency.value, t0); lp.frequency.exponentialRampToValueAtTime(140, t0 + 4);
    s.connect(lp); lp.connect(g); g.connect(A.out); s.start(t0, Math.random() * 1.5); s.stop(t0 + 4.4);
  }

  // ---------------------------------------------------------------- state
  function setWeather(k, fast, announce) {
    w = k; G.weatherName = NAMES[w]; rate = fast ? 1 / 3 : 1 / 45;
    if (btn) btn.textContent = 'Clima: ' + NAMES[w];
    if (announce) G.toast(['O sol voltou a aparecer', 'O céu está fechando…', 'Começou a chover', 'Tempestade chegando! Cuidado na pista'][w], 2.2);
  }
  let btn = null;
  G.Weather = { names: NAMES, get index() { return w; }, set: (k, instant) => { setWeather(G.clamp(k | 0, 0, 3), true, false); if (instant) { Object.assign(K, TARGET[w]); WK.wet = w >= 2 ? 1 : 0; } }, K };

  G.register({
    name: 'weather', label: 'Montando as nuvens…',
    init() {
      buildRain(); buildSplash(); buildBolt();
      btn = document.createElement('button'); btn.className = 'tb'; btn.id = 'bWeather'; btn.textContent = 'Clima: ' + NAMES[w];
      btn.addEventListener('click', () => { setWeather((w + 1) % 4, true, false); manualT = 600; try { localStorage.setItem('solmar_w', JSON.stringify({ w })); } catch (e) {} G.toast('Clima: ' + NAMES[w], 1.3); });
      const tops = document.getElementById('tops'); if (tops) tops.insertBefore(btn, tops.firstChild);
      addEventListener('keydown', (e) => { if (e.code === 'KeyY') btn.click(); });
    },
    update(dt, t) {
      // automatic weather changes
      if (!SHOT) {
        if (manualT > 0) manualT -= dt;
        else if ((nextChange -= dt) <= 0) { const opts = NEXT[w]; const k = opts[(Math.random() * opts.length) | 0]; nextChange = 240 + Math.random() * 420; if (k !== w) setWeather(k, false, true); }
      }
      // blend toward the target
      const tg = TARGET[w], f = 1 - Math.exp(-dt * rate * 3);
      for (const k in K) K[k] += (tg[k] - K[k]) * f;
      // wetness lags behind the rain; dries slowly
      if (K.rain > 0.15) WK.wet = Math.min(1, WK.wet + dt * K.rain / (rate > 0.1 ? 6 : 50)); else WK.wet = Math.max(0, WK.wet - dt / 170);
      WK.cov = K.cov; WK.dark = K.dark; WK.rain = K.rain; WK.storm = K.storm;
      // wind: gusts + slow direction drift
      W.strength += (K.wind - W.strength) * Math.min(1, dt * 0.2);
      W.gust = Math.max(0, (G.noise(t * 0.25, 3.1) - 0.45) * 2) * W.strength * 0.6;
      const ang = Math.atan2(W.dir.y, W.dir.x) + (G.noise(t * 0.01, 9.7) - 0.5) * dt * 0.02; W.dir.set(Math.cos(ang), Math.sin(ang));
      // rain
      const under = G.sky && G.sky.visible === false, cp = G.camera.position, night = G.U.night.value;
      const ra = under ? 0 : K.rain;
      rain.visible = ra > 0.01; spl.visible = ra > 0.05;
      if (rain.visible) {
        const u = rainU, ws = W.strength + W.gust;
        rain.geometry.instanceCount = Math.floor(NR * Math.min(1, ra * 1.05));
        u.uT.value = t % 3600; u.uCam.value.copy(cp);
        u.uVel.value.set(W.dir.x * ws * 0.55, -10.5, W.dir.y * ws * 0.55);
        G.renderer.getDrawingBufferSize(u.uRes.value);
        u.uWpx.value = Math.max(1, u.uRes.value.y / 700);
        const lum = G.lerp(0.95, 0.32, night) * (1 + WK.flash * 1.5);
        u.uCol.value.setRGB(0.72 * lum, 0.78 * lum, 0.86 * lum);
        u.uA.value = 0.42 + 0.2 * K.storm;
        splU.uT.value = t; splU.uCam.value.copy(cp); splU.uCol.value.copy(u.uCol.value); splU.uA.value = ra;
        updateSplash(t, ra);
      }
      // lightning (storm often, rain sometimes)
      if (!under && K.rain > 0.4) {
        nextBolt -= dt;
        if (nextBolt <= 0) { strike(); nextBolt = K.storm > 0.5 ? 5 + Math.random() * 10 : 22 + Math.random() * 35; }
      }
      if (boltT > 0) { boltT -= dt; bolt.material.opacity = boltT > 0 && Math.sin(boltT * 70) > -0.3 ? 1 : 0.15; if (boltT <= 0) bolt.visible = false; }
      if (flashT > 0) {
        flashT -= dt; const k = flashT / flashLen, flick = Math.sin(flashT * 55) > 0 ? 1 : 0.35;
        WK.flash = Math.max(0, k) * flick * (0.6 + 0.6 * night); WK.bolt.z = Math.max(0, k) * flick;
      } else { WK.flash = 0; WK.bolt.z = 0; }
      // audio
      if (G.AC && !A) initAudio();
      if (A) {
        const now = A.AC.currentTime, inCar = G.Player && G.Player.vehicle ? 0.45 : 1;
        A.rainHi.g.gain.setTargetAtTime(ra * 0.11 * inCar, now, 0.6);
        A.rainLo.g.gain.setTargetAtTime(ra * 0.22 * inCar, now, 0.6);
        A.wind.g.gain.setTargetAtTime(G.clamp((W.strength + W.gust - 5) / 18, 0, 0.5) * 0.25, now, 0.8);
        A.wind.fl.frequency.setTargetAtTime(260 + W.gust * 25, now, 0.5);
      }
    },
  });
})();

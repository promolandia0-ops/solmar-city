// ============================================================================
// SOLMAR CITY — visuals.js  (owner: Agente Clima — art direction / sky / time)
// Look of the game: color management, a REAL 24 h day/night cycle that blends
// the presets (Amanhecer, Dia, Pôr do sol, Noite) with a moving sun and moon,
// sun-tinted directional fog, tuned sky + IBL, water tints, wind-driven
// "volumetric-look" cloud layer with moving cloud shadows on the ground,
// wet/puddle surfaces (driven by weather.js), stars + moon, HUD clock and the
// post chain (bloom, grade, vignette) for Ultra/Máximo.
//  G.hour (0..24), G.timeScale (game hours per real second, default 1/60 →
//  1 game day = 24 real minutes), G.setHour(h), G.applyTime(k) jumps to preset k.
//  G.wind = { dir: Vector2, strength (m/s), uniform: {value: Vector4(dirX, dirZ, strength/20, phase)}, offset }
//  G.WK = weather state written by weather.js { cov, dark, rain, wet, storm, flash, bolt }
// ============================================================================
(function () {
  const G = window.G, T = G.T;
  const renderer = G.renderer, scene = G.scene, camera = G.camera;
  const QS = new URLSearchParams(location.search);

  // Hex colors are sRGB: convert them to linear so the sRGB output doesn't wash them out.
  T.ColorManagement.legacyMode = false;
  const lin = (hex) => new T.Color(hex); // with legacyMode off this is already linear

  // ---------------------------------------------------------------- global wind + weather state
  G.wind = G.wind || { dir: new T.Vector2(0.92, 0.38).normalize(), strength: 4, gust: 0, phase: 0, offset: new T.Vector2(), uniform: { value: new T.Vector4(0.92, 0.38, 0.2, 0) } };
  G.WK = G.WK || { cov: 0.38, dark: 0, rain: 0, wet: 0, storm: 0, flash: 0, bolt: new T.Vector3(0, 0, 0) };

  // Shared plain-object uniforms (UniformsUtils.clone keeps plain objects by reference, so every
  // built-in material sees the same values without touching each one).
  const WX = { x: 0, y: 0, z: 0, w: 0 };      // wetness 0..1, cloud-shadow strength, cloud offset x, z (m)
  const WY = { x: 0.4, y: 1500, z: 0, w: 0 };  // cloud coverage, cloud height, time (s), puddles 0..1
  const CSUN = { x: 0, y: 1, z: 0 };            // direction to the sun (y clamped ≥ 0.12)
  const FOGSUN = { dir: { x: 1, y: 0.1, z: 0 }, col: { x: 1, y: 0.6, z: 0.3 } };
  // street lamps near the camera (rua.js) + the player's headlights: [x, y, z, strength]
  const LAMPS = (G.LAMPS = [0, 1, 2, 3, 4].map(() => new T.Vector4(0, 0, 0, 0))), HLP = (G.HLP = { x: 0, y: 0, z: 0, w: 0 }), HLD = (G.HLD = { x: 0, y: 0, z: 1 });
  for (const k in T.ShaderLib) {
    const u = T.ShaderLib[k].uniforms; if (!u || !u.fogColor) continue;
    u.uFogSunDir = { value: FOGSUN.dir }; u.uFogSunCol = { value: FOGSUN.col };
    u.uWX = { value: WX }; u.uWY = { value: WY }; u.uCSun = { value: CSUN }; u.uLamp = { value: LAMPS }; u.uHLP = { value: HLP }; u.uHLD = { value: HLD };
  }
  // cheap ALU value noise shared by the sky clouds and the ground cloud shadows (same pattern)
  const CLOUD_GLSL = `
    float cH(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    float cN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(cH(i), cH(i + vec2(1.0, 0.0)), f.x), mix(cH(i + vec2(0.0, 1.0)), cH(i + vec2(1.0, 1.0)), f.x), f.y); }
    float cBase(vec2 w){ return cN(w * 0.00042) * 0.62 + cN(w * 0.00105 + 17.0) * 0.38; }`;
  G.CLOUD_GLSL = CLOUD_GLSL;
  const C = T.ShaderChunk;
  // declarations for every lit material
  C.lights_fragment_end = `
  #if defined( RE_Direct )
  if (uLamp[0].w > 0.01 || uHLP.w > 0.01) {
    vec3 vp = -vViewPosition, Lsum = vec3(0.0);
    for (int i = 0; i < 5; i++) { if (uLamp[i].w < 0.01) break; vec3 lv = (viewMatrix * vec4(uLamp[i].xyz, 1.0)).xyz - vp; float d2 = dot(lv, lv); if (d2 > 520.0) continue; float d = sqrt(d2); lv /= d; float cone = smoothstep(0.32, 0.72, dot(lv, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)); float ndl = dot(geometry.normal, lv), wrap = max(0.0, (ndl + 0.75) / 1.75) * (0.75 + 0.25 * step(0.0, ndl)); Lsum += vec3(1.0, 0.7, 0.4) * (uLamp[i].w * cone * wrap * 52.0 / (6.0 + d2)); }
    if (uHLP.w > 0.01) { vec3 lv = vp - (viewMatrix * vec4(uHLP.xyz, 1.0)).xyz; float d = length(lv); lv /= max(d, 0.01); float c = dot(lv, (viewMatrix * vec4(uHLD, 0.0)).xyz); Lsum += vec3(1.0, 0.94, 0.82) * (uHLP.w * smoothstep(0.86, 0.985, c) * max(0.0, 0.2 + 0.8 * dot(geometry.normal, -lv)) * 40.0 / (18.0 + d * d * 0.22) * smoothstep(0.5, 3.0, d)); }
    reflectedLight.directDiffuse += Lsum * diffuseColor.rgb;
  }
  #endif
` + C.lights_fragment_end;
  C.lights_pars_begin = `uniform vec4 uLamp[5]; uniform vec4 uHLP; uniform vec3 uHLD; uniform vec4 uWX; uniform vec4 uWY; uniform vec3 uCSun; float gCloudSh = 1.0;
    ${CLOUD_GLSL}
  ` + C.lights_pars_begin.replace('light.color = directionalLight.color;', 'light.color = directionalLight.color * gCloudSh;');
  // standard/physical: cloud shadows, wet surfaces, puddles with rain ripples (all skipped by uniform branches when dry/clear)
  C.lights_physical_fragment = `
  #ifdef USE_FOG
  {
    vec3 gwp = cameraPosition + vFogDir;
    if (uWX.y > 0.002) {
      vec3 sd = normalize(vec3(uCSun.x, max(uCSun.y, 0.12), uCSun.z));
      vec2 q = gwp.xz + sd.xz / sd.y * (uWY.y - gwp.y) - uWX.zw;
      float th = 1.0 - uWY.x;
      float cd = smoothstep(th, th + 0.3, cBase(q) * 0.62 + 0.19);
      gCloudSh = 1.0 - uWX.y * cd;
    }
    if (uWX.x > 0.002) {
      vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
      float up = smoothstep(0.55, 0.92, dot(normal, upV));
      float pn = cN(gwp.xz * 0.11) * 0.65 + cN(gwp.xz * 0.43 + 5.0) * 0.35;
      float sat = (max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b))) / max(max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), 0.02);
      float hard = 1.0 - smoothstep(0.18, 0.32, sat);
      float pud = smoothstep(0.62 - uWY.w * 0.2, 0.7 - uWY.w * 0.2, pn) * up * uWY.w * hard;
      float wet = uWX.x;
      diffuseColor.rgb *= 1.0 - wet * (0.12 + (0.1 + 0.12 * hard) * up) - pud * 0.15;
      roughnessFactor = mix(roughnessFactor, mix(roughnessFactor * 0.45, 0.05, pud), wet * (0.35 + 0.65 * up));
      // rain ripples inside the puddles (near the camera only)
      if (pud > 0.05 && uWY.z > 0.0 && length(vFogDir) < 35.0) {
        vec2 rp = gwp.xz * 1.7; vec2 ci = floor(rp); vec2 cf = fract(rp) - 0.5;
        float h = cH(ci + 3.7); vec2 dv = cf - (vec2(h, fract(h * 7.13)) - 0.5) * 0.5;
        float r = length(dv) + 1e-4, ph = fract(uWY.z * 1.4 + h * 3.1);
        float ring = (1.0 - ph) * exp(-pow((r - ph * 0.45) * 22.0, 2.0)) * cos((r - ph * 0.45) * 60.0);
        vec2 g = dv / r * ring * 0.6 * pud;
        normal = normalize(normal + (viewMatrix * vec4(g.x, 0.0, g.y, 0.0)).xyz);
      }
    }
  }
  #endif
  ` + C.lights_physical_fragment;

  // ---------------------------------------------------------------- directional fog (sun in-scattering)
  // ---------------------------------------------------------------- directional fog (sun in-scattering)
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogDir;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z; vFogDir = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n#endif';
  C.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogDir; uniform vec3 uFogSunDir; uniform vec3 uFogSunCol;\n #ifdef FOG_EXP2\n uniform float fogDensity;\n #else\n uniform float fogNear; uniform float fogFar;\n #endif\n#endif';
  C.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
    fogFactor *= fogFactor * (3.0 - 2.0 * fogFactor);
  #endif
  vec3 fDir = normalize( vFogDir );
  float fSun = max( dot( fDir, uFogSunDir ), 0.0 );
  vec3 fCol = mix( fogColor, uFogSunCol, pow( fSun, 9.0 ) * 0.8 + pow( fSun, 60.0 ) * 0.2 );
  fogFactor *= 1.0 - 0.55 * smoothstep( 0.02, 0.45, fDir.y );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fCol, fogFactor );
#endif`;

  // ---------------------------------------------------------------- sky patch (multiplier + night tint)
  const sky = G.sky, su = sky.material.uniforms;
  su.uSkyMul = { value: 1 }; su.uSkyTint = { value: new T.Vector3(1, 1, 1) }; su.uSkyAdd = { value: new T.Color(0, 0, 0) }; su.uSkyHaze = { value: new T.Color(0, 0, 0) }; su.uSkyHazeA = { value: 0 }; su.uDayK = { value: 0 };
  sky.material.fragmentShader = sky.material.fragmentShader
    .replace('uniform vec3 up;', 'uniform vec3 up; uniform vec3 uSkyTint; uniform float uSkyMul; uniform vec3 uSkyAdd; uniform vec3 uSkyHaze; uniform float uSkyHazeA; uniform float uDayK;')
    .replace('gl_FragColor = vec4( retColor, 1.0 );', `
      float dy = direction.y;
      float spx = max(dot(direction, vSunDirection), 0.0);
      retColor *= uSkyMul * mix(vec3(1.0), uSkyTint, pow(spx, 4.0) * (1.0 - smoothstep(0.0, 0.5, dy)) + 0.25 * (1.0 - smoothstep(-0.05, 0.25, dy)));
      { float h = clamp(dy, 0.0, 1.0); vec3 g = mix(vec3(0.95, 1.5, 2.0), vec3(0.26, 0.74, 1.75), smoothstep(0.0, 0.16, h)); g = mix(g, vec3(0.055, 0.3, 1.08), smoothstep(0.12, 0.72, h)); g += vec3(1.0, 0.85, 0.6) * (0.5 * pow(spx, 6.0) + 1.6 * pow(spx, 60.0)); retColor = mix(retColor, g + max(retColor - 3.0, 0.0) * 0.5, uDayK * 0.94); }
      retColor += uSkyAdd * mix( 1.0, 0.25, clamp( dy * 1.6, 0.0, 1.0 ) );
      retColor = mix( retColor, uSkyHaze, ( 1.0 - smoothstep( -0.02, 0.10 + 0.25 * uSkyHazeA * uSkyHazeA, dy ) ) * uSkyHazeA );
      gl_FragColor = vec4( retColor, 1.0 );`);
  sky.material.needsUpdate = true;

  // environment (IBL) baked from a copy of the sky with its own brightness
  const pmrem = new T.PMREMGenerator(renderer);
  const envSky = new T.Sky(); envSky.scale.setScalar(100);
  envSky.material.fragmentShader = sky.material.fragmentShader;
  const eu = envSky.material.uniforms;
  eu.uSkyMul = { value: 1 }; eu.uSkyTint = { value: new T.Vector3(1, 1, 1) }; eu.uSkyAdd = { value: new T.Color() }; eu.uSkyHaze = { value: new T.Color() }; eu.uSkyHazeA = { value: 0 }; eu.uDayK = su.uDayK;
  const envScene = new T.Scene(); envScene.add(envSky);
  const groundDisc = new T.Mesh(new T.CircleGeometry(60, 24).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x000000 }));
  groundDisc.position.y = -2; envScene.add(groundDisc); // dark "ground" half so ambient comes from above
  let envRT = null;
  G.updateEnv = () => {
    const p = cur || G.PRESETS[G.timeIdx] || {};
    for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) eu[k].value = su[k].value;
    eu.sunPosition.value.copy(su.sunPosition.value); eu.uSkyTint.value.copy(su.uSkyTint.value);
    eu.uSkyMul.value = su.uSkyMul.value * (p.envMul ?? 0.6); eu.uSkyAdd.value.copy(su.uSkyAdd.value).multiplyScalar(p.envMul ?? 0.6); eu.uSkyHaze.value.copy(su.uSkyHaze.value); eu.uSkyHazeA.value = G.WK.dark * 0.85;
    groundDisc.material.color.set(p.envGround || '#2a2622');
    const rt = pmrem.fromScene(envScene, 0.03);
    if (envRT) envRT.dispose(); envRT = rt; scene.environment = rt.texture;
  };

  // ---------------------------------------------------------------- presets
  // elev/az in degrees (az 90 = +x = over the sea). Colors are sRGB hex.
  G.PRESETS = [
    { n: 'Dia', elev: 47, az: 122, turb: 1.5, ray: 2.0, mie: 0.0022, g: 0.78, exp: 0.46, skyMul: 0.8, tint: [0.66, 0.9, 1.22], skyAdd: '#000000', haze: '#000000',
      lc: '#fff0d2', li: 3.7, hs: "#c3d8f8", hg: '#a8926c', hi: 0.42, fog: '#8fc0ec', fogSun: '#d9e8f2', fogNear: 300, fogFar: 5200,
      water: '#0a5a7e', shallow: '#4fe0d0', envMul: 0.5, night: 0,
      cloudLit: '#ffffff', cloudShade: '#a9b6cc', cloudCov: 0.24, cloudOp: 0.95, bloom: 0.4, grade: [1.02, 1.0, 0.985], sat: 1.17, stars: 0 },
    { n: 'Pôr do sol', elev: 5.5, az: 96, turb: 6, ray: 4.2, mie: 0.005, g: 0.94, exp: 0.62, skyMul: 0.6, tint: [1.25, 0.72, 0.42], skyAdd: '#000000', haze: '#000000',
      lc: '#ff9a55', li: 3.4, hs: '#a497d6', hg: '#96664e', hi: 0.8, fog: '#cf9290', fogSun: '#ffae66', fogNear: 200, fogFar: 4200,
      water: '#0a3448', shallow: '#2a7282', waterAmb: '#2a2436', envMul: 0.62, night: 0.12,
      cloudLit: '#ffa268', cloudShade: '#5e4a78', cloudCov: 0.5, cloudOp: 0.95, bloom: 0.45, grade: [1.03, 0.99, 0.99], sat: 1.22, stars: 0 },
    { n: 'Noite', elev: -14, az: 96, turb: 2, ray: 0.4, mie: 0.002, g: 0.7, exp: 0.62, skyMul: 0.4, skyAdd: '#0a1a3c', haze: '#1c2a4c',
      lc: '#9db4ff', li: 0.55, hs: '#62709a', hg: '#3d3836', hi: 1.5, fog: '#101c34', fogSun: '#2a3a66', fogNear: 160, fogFar: 3600,
      water: '#071a3e', shallow: '#0b3352', waterAmb: '#020814', envMul: 0.9, night: 1, envGround: '#08080c',
      cloudLit: '#3a4a78', cloudShade: '#0d1224', cloudCov: 0.45, cloudOp: 0.7, bloom: 1.0, grade: [1.0, 1.0, 1.03], sat: 1.04, stars: 1,
      moon: { elev: 32, az: 120 } },
    { n: 'Amanhecer', elev: 9, az: 70, turb: 4, ray: 2.0, mie: 0.004, g: 0.8, exp: 0.56, skyMul: 0.75, tint: [1.15, 0.85, 0.8], skyAdd: '#000000', haze: '#c9a3b4',
      lc: '#ffc499', li: 2.4, hs: '#a7b4e6', hg: '#86706a', hi: 0.6, fog: '#b9a6c0', fogSun: '#ffc8a0', fogNear: 250, fogFar: 4200,
      water: '#0e4458', shallow: '#3aa9b0', envMul: 0.55, night: 0.05,
      cloudLit: '#ffc2a0', cloudShade: '#7d6f99', cloudCov: 0.5, cloudOp: 0.85, bloom: 0.55, grade: [1.04, 1.0, 1.02], sat: 1.12, stars: 0 },
  ];
  // indices 0 Dia, 1 Pôr do sol, 2 Noite stay as the harness/save expect; 3 Amanhecer

  // ---------------------------------------------------------------- 24 h cycle
  // Keyframes: hour → preset. Between keys the presets blend (smoothstep); the sun and the
  // moon follow real orbits (sunrise behind the hills in the west, sunset over the sea in the east).
  const HOUR_KEYS = [[0, 2], [4.7, 2], [6.45, 3], [8.6, 0], [16.1, 0], [17.55, 1], [19.15, 2], [24, 2]];
  const PRESET_HOUR = [12.5, 17.55, 22.0, 6.45];
  const NUMS = ['turb', 'ray', 'mie', 'g', 'exp', 'skyMul', 'li', 'hi', 'fogNear', 'fogFar', 'envMul', 'night', 'cloudCov', 'cloudOp', 'bloom', 'sat', 'stars'];
  const COLS = ['skyAdd', 'lc', 'hs', 'hg', 'fog', 'fogSun', 'water', 'shallow', 'waterAmb', 'cloudLit', 'cloudShade', 'envGround'];
  const COLDEF = { waterAmb: '#2a3a44', envGround: '#2a2622' };
  let LP = null; // presets pre-converted to linear colors
  function prep() {
    LP = G.PRESETS.map((p) => {
      const o = { n: p.n, src: p };
      for (const k of NUMS) o[k] = p[k] ?? 0;
      for (const k of COLS) o[k] = lin(p[k] || COLDEF[k] || '#000000');
      o.tint = (p.tint || [1, 1, 1]).slice(); o.grade = (p.grade || [1, 1, 1]).slice();
      o.hazeA = p.haze && p.haze !== '#000000' ? 1 : 0; o.haze = lin(p.haze || '#000000');
      return o;
    });
  }
  // blended state handed to modules in onTime(p) (same field names as the presets)
  const cur = { n: 'Pôr do sol', night: 0.12, tint: [1, 1, 1], grade: [1, 1, 1], haze: new T.Color(), hazeA: 0, elev: 6, az: 96, moon: null };
  for (const k of COLS) cur[k] = new T.Color();
  G.dayState = cur;
  const RELOGIO = [12 / 420, 12 / 840, 12 / 1500]; // game hours per second: 7, 14 or 25 minutes from 6:00 to 18:00
  G.hour = 17.55;
  G.timeScale = QS.get('shot') && !QS.get('cycle') ? 0 : 1 / 60; // game hours per real second (24 min / day)
  if (QS.get('timescale')) G.timeScale = +QS.get('timescale') / 60;
  if (QS.get('hour')) G.hour = +QS.get('hour');
  let hourForced = !!QS.get('hour'), booted = false, onTimeT = 0, lastNight = -1, envT = 0, envDark = -1, envHour = -99, lastIdx = -1;
  const moonDir = new T.Vector3(0, 1, 0), tmpC = new T.Color(), tmpC2 = new T.Color(), GREY_D = lin('#8a949f'), GREY_N = lin('#161c26');
  const MOONCOL = lin('#9db4ff');
  const sm = (x) => x * x * (3 - 2 * x);
  function blendAt(h) {
    let a = HOUR_KEYS[0], b = HOUR_KEYS[1];
    for (let i = 1; i < HOUR_KEYS.length; i++) if (h <= HOUR_KEYS[i][0]) { a = HOUR_KEYS[i - 1]; b = HOUR_KEYS[i]; break; }
    const f = sm(G.clamp((h - a[0]) / Math.max(1e-3, b[0] - a[0]), 0, 1)), A = LP[a[1]], B = LP[b[1]];
    for (const k of NUMS) cur[k] = A[k] + (B[k] - A[k]) * f;
    for (const k of COLS) cur[k].copy(A[k]).lerp(B[k], f);
    for (let i = 0; i < 3; i++) { cur.tint[i] = A.tint[i] + (B.tint[i] - A.tint[i]) * f; cur.grade[i] = A.grade[i] + (B.grade[i] - A.grade[i]) * f; }
    // haze: blend colour only among presets that have one, weight separately
    const wa = A.hazeA * (1 - f), wb = B.hazeA * f; cur.hazeA = wa + wb;
    if (cur.hazeA > 0) cur.haze.copy(A.haze).multiplyScalar(wa).add(tmpC.copy(B.haze).multiplyScalar(wb)).multiplyScalar(1 / cur.hazeA);
    cur.n = f < 0.5 ? A.n : B.n;
    return f < 0.5 ? a[1] : b[1];
  }
  // period shown on the time button (index into PRESETS)
  const periodOf = (h) => (h >= 5 && h < 7.6 ? 3 : h >= 7.6 && h < 16.7 ? 0 : h >= 16.7 && h < 19.0 ? 1 : 2);
  function orbitSun(out, h) {
    const th = ((h - 6) / 12) * Math.PI, tl = T.MathUtils.degToRad(28);
    return out.set(-Math.cos(th), Math.sin(th) * Math.cos(tl), -Math.sin(th) * Math.sin(tl) * 0.9 - 0.12 * Math.sin(th * 0.5)).normalize();
  }
  function orbitMoon(out, h) {
    const th = ((((h - 18.3) % 24) + 24) % 24) / 12 * Math.PI, tl = T.MathUtils.degToRad(38);
    return out.set(Math.cos(th), Math.sin(th) * Math.cos(tl), -Math.sin(th) * Math.sin(tl)).normalize();
  }

  const sun = G.sun, hemi = G.hemi, water = G.water, wu = water.material.uniforms;
  // apply the current hour + weather to every light/uniform (cheap: called every frame)
  function applyState(force) {
    if (!LP) prep();
    const WK = G.WK, dark = WK.dark, rain = WK.rain;
    const idx = blendAt(G.hour);
    G.timeIdx = periodOf(G.hour);
    orbitSun(G.sunDir, G.hour); orbitMoon(moonDir, G.hour);
    cur.elev = T.MathUtils.radToDeg(Math.asin(G.clamp(G.sunDir.y, -1, 1)));
    cur.az = T.MathUtils.radToDeg(Math.atan2(G.sunDir.x, G.sunDir.z));
    // sky
    su.turbidity.value = cur.turb + dark * 6; su.rayleigh.value = cur.ray * (1 - dark * 0.55); su.mieCoefficient.value = cur.mie; su.mieDirectionalG.value = cur.g;
    su.uDayK.value = G.smooth(11, 27, cur.elev) * (1 - dark * 0.92); su.uSkyMul.value = cur.skyMul * (1 - dark * 0.55); su.uSkyTint.value.fromArray(cur.tint); su.uSkyAdd.value.copy(cur.skyAdd).multiplyScalar(1 - dark * 0.5);
    su.sunPosition.value.copy(G.sunDir);
    // haze toward a grey horizon when cloudy/raining
    const greyH = tmpC2.copy(GREY_D).lerp(GREY_N, G.clamp(cur.night * 1.2, 0, 1)).multiplyScalar(0.55 + 0.45 * (1 - cur.night));
    su.uSkyHaze.value.copy(cur.haze).lerp(greyH, cur.hazeA > 0 ? dark * 0.8 : 1); su.uSkyHazeA.value = Math.max(cur.hazeA, dark * 0.85);
    // flash (lightning) brightens the whole sky
    if (WK.flash > 0) su.uSkyAdd.value.add(tmpC.setRGB(0.35, 0.38, 0.5).multiplyScalar(WK.flash));
    // lights: sun by day, moon by night (crossover where both are dim → no visible jump)
    const sunUp = G.smooth(-0.035, 0.08, G.sunDir.y), moonUp = G.smooth(-0.02, 0.2, moonDir.y);
    const sunI = cur.li * sunUp * (1 - dark * 0.62), moonI = 0.34 * moonUp * G.smooth(0.3, 0.9, cur.night) * (1 - dark * 0.75);
    const useMoon = moonI > sunI;
    cur.moon = cur.night > 0.5 ? { elev: T.MathUtils.radToDeg(Math.asin(moonDir.y)), az: 0 } : null;
    if (useMoon) { G.lightDir.copy(moonDir); sun.color.copy(MOONCOL); sun.intensity = moonI; }
    else { G.lightDir.copy(G.sunDir); sun.color.copy(cur.lc); sun.intensity = sunI; }
    if (G.lightDir.y < 0.1) { G.lightDir.y = 0.1; G.lightDir.normalize(); }
    hemi.color.copy(cur.hs).lerp(tmpC.copy(greyH).multiplyScalar(1.6), dark * 0.5); hemi.groundColor.copy(cur.hg);
    if (G.Flora) G.Flora.lux.value = 0.07 + 0.93 * Math.min(1, sunI / 3.6) * (1 - 0.6 * G.smooth(0.02, 0.12, cur.night));
    hemi.intensity = cur.hi * (cur.night > 0.5 ? 1.15 : 2.3) * (1 - dark * 0.18) + WK.flash * 2.2;
    // fog (not while underwater.js owns it)
    const underwater = G.sky && !G.sky.visible;
    if (!(scene.fog && scene.fog.isFog)) scene.fog = new T.Fog(0, 1, 2);
    if (!underwater) {
      scene.fog.color.copy(cur.fog).lerp(greyH, dark * 0.75);
      scene.fog.near = cur.fogNear * (G.CFG ? G.CFG.dist : 1) * (1 - rain * 0.8) * (1 - dark * 0.3);
      scene.fog.far = Math.min(5600, cur.fogFar) * (G.CFG ? 0.25 + 0.75 * G.CFG.dist : 1) * (1 - rain * 0.62) * (1 - dark * 0.25);
      renderer.toneMappingExposure = cur.exp * (1 - dark * 0.08);
    }
    const fd = useMoon ? moonDir : G.sunDir; FOGSUN.dir.x = fd.x; FOGSUN.dir.y = fd.y; FOGSUN.dir.z = fd.z;
    tmpC.copy(cur.fogSun).lerp(scene.fog.color, dark * 0.85); FOGSUN.col.x = tmpC.r; FOGSUN.col.y = tmpC.g; FOGSUN.col.z = tmpC.b;
    G.U.night.value = G.clamp(cur.night + dark * 0.12 * (1 - cur.night), 0, 1);
    // water
    wu.sunDirection.value.copy(useMoon ? moonDir : G.sunDir);
    if (useMoon) wu.sunColor.value.copy(lin('#d4e0ff')).multiplyScalar(1.8 * moonUp * (1 - dark * 0.8));
    else wu.sunColor.value.copy(cur.lc).multiplyScalar((1 + 0.6 * (1 - G.smooth(5, 15, cur.elev))) * sunUp * (1 - dark * 0.85));
    wu.waterColor.value.copy(cur.water).multiplyScalar(1 - dark * 0.3);
    if (wu.uShallow) wu.uShallow.value.copy(cur.shallow).multiplyScalar(1 - dark * 0.45);
    if (wu.uWaterAmb) wu.uWaterAmb.value.copy(cur.waterAmb).lerp(greyH, dark * 0.5);
    if (wu.uFoamCol) wu.uFoamCol.value.set(cur.night > 0.5 ? '#5a6a8a' : cur.elev < 15 ? '#f2d2b8' : '#ffffff').multiplyScalar(cur.night > 0.5 ? 0.5 : 0.9);
    wu.distortionScale.value = 3.2 + WK.storm * 2.5 + rain * 0.8;
    // clouds, stars, moon
    CSUN.x = G.sunDir.x; CSUN.y = G.sunDir.y; CSUN.z = G.sunDir.z;
    WY.x = G.clamp(WK.cov + (cur.cloudCov - 0.45) * 0.4, 0, 1);
    WX.y = 0.72 * sunUp * (1 - G.smooth(0.85, 1.0, WY.x)) * G.smooth(2, 12, cur.elev);
    WX.x = WK.wet; WY.w = G.smooth(0.35, 1, WK.wet);
    if (cloudU) {
      const cu = cloudU;
      cu.uLit.value.copy(cur.cloudLit).lerp(tmpC.copy(greyH).multiplyScalar(1.25), dark * 0.7);
      cu.uShade.value.copy(cur.cloudShade).lerp(tmpC.copy(greyH).multiplyScalar(0.55), dark * 0.75);
      { const lp = cur.night * (0.5 + 0.5 * dark); cu.uShade.value.add(tmpC.setRGB(0.05, 0.034, 0.026).multiplyScalar(lp)); cu.uLit.value.add(tmpC.setRGB(0.07, 0.05, 0.04).multiplyScalar(lp)); } // city light pollution under night clouds
      cu.uOp.value = Math.max(cur.cloudOp, 0.75 + dark * 0.25); cu.uDark.value = dark; cu.uHor.value.copy(scene.fog.color);
      cu.uSun.value.copy(useMoon ? moonDir : G.sunDir); cu.uSunVis.value = useMoon ? 0.25 * moonUp : sunUp; cu.uFlash.value = WK.flash;
      cu.uBolt.value.copy(WK.bolt); cu.uBright.value = 1 + 1.7 * G.smooth(7, 28, cur.elev) * (1 - dark * 0.8);
    }
    if (starMat) starMat.opacity = cur.stars * (1 - dark * 0.9);
    if (moon) { moon.visible = moonDir.y > -0.06 && cur.night > 0.25; moon.material.opacity = G.smooth(0.25, 0.8, cur.night) * (1 - dark * 0.8); }
    // modules (street lights, windows, neon…) — throttled: their onTime are cheap but not free
    onTimeT -= 1;
    if (force || Math.abs(cur.night - lastNight) > 0.012 || onTimeT <= 0) {
      onTimeT = 30; lastNight = cur.night;
      for (const m of G.mods) if (m.onTime) { try { m.onTime(cur); } catch (e) { console.error('[onTime ' + m.name + ']', e); } }
    }
    if (G.timeIdx !== lastIdx) { lastIdx = G.timeIdx; const b = document.getElementById('bTime'); if (b && booted) b.textContent = G.PRESETS[G.timeIdx].n; }
    return idx;
  }
  function maybeEnv(force, dt) {
    envT -= dt;
    const dh = Math.abs(G.hour - envHour), dd = Math.abs(G.WK.dark - envDark);
    if (force || (envT <= 0 && (dh > 0.04 || dd > 0.04)) || dd > 0.25) { envT = 4; envHour = G.hour; envDark = G.WK.dark; G.updateEnv(); }
  }
  G.setHour = (h) => { G.hour = ((h % 24) + 24) % 24; applyState(true); maybeEnv(true, 0); };
  G.applyTime = (k) => {
    k = (((k | 0) % G.PRESETS.length) + G.PRESETS.length) % G.PRESETS.length;
    let h = PRESET_HOUR[k] ?? 12;
    if (!booted) { // first call (boot): keep the saved clock unless the URL asks for a time
      booted = true;
      if (hourForced) h = G.hour;
      else if (!QS.get('time') && !QS.get('shot')) { try { const s = +localStorage.getItem('solmar_hour'); if (s >= 0 && s < 24 && localStorage.getItem('solmar_hour') !== null) h = s; } catch (e) {} }
    }
    lastIdx = -1; G.setHour(h);
  };
  const hourStr = () => { const m = Math.floor(G.hour * 60) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  G.hourStr = hourStr;
  // ---------------------------------------------------------------- water: shallows + foam + depth
  wu.uShallow = { value: lin('#1f8a92') };
  wu.uFoamCol = { value: lin('#ffffff') };
  wu.uWaterAmb = { value: new T.Color(0.1, 0.1, 0.1) };
  wu.uFogSunDir = { value: FOGSUN.dir }; wu.uFogSunCol = { value: FOGSUN.col };
  const LH = G.LIGHTHOUSE;
  water.material.fragmentShader = water.material.fragmentShader
    .replace('uniform vec3 waterColor;', `uniform vec3 waterColor; uniform vec3 uShallow; uniform vec3 uFoamCol; uniform vec3 uWaterAmb;
      float coastX(float z){ return 660.0 + 45.0 * sin(z / 170.0) + 20.0 * sin(z / 53.0 + 1.0); }
      float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
    .replace('vec3 scatter = max( 0.0, dot( surfaceNormal, eyeDirection ) ) * waterColor;', `
      float dC = worldPosition.x - coastX(worldPosition.z);
      float dL = length(worldPosition.xz - vec2(${LH.x.toFixed(1)}, ${LH.z.toFixed(1)})) - 98.0;
      float dS = min(dC, dL);
      float shallow = 1.0 - smoothstep(0.0, 170.0, dS);
      vec3 wcol = mix(waterColor, uShallow, shallow * shallow * 0.9);
      vec3 scatter = max( 0.0, dot( surfaceNormal, eyeDirection ) ) * wcol * (1.0 + shallow * 0.6);`)
    .replace('vec3( 0.1 ) + reflectionSample * 0.9', 'uWaterAmb + reflectionSample * 0.9')
    .replace('vec3 outgoingLight = albedo;', `
      // rolling shore foam: bands that travel toward the beach and fade on the sand
      float n1 = noise.x * 0.5 + noise.z * 0.5;
      float ph = dS * 0.42 + time * 2.6 + n1 * 2.5 + sin(worldPosition.z * 0.05) * 1.5;
      float band = smoothstep(0.55, 0.95, sin(ph)) * (1.0 - smoothstep(4.0, 34.0, dS));
      float edge = (1.0 - smoothstep(0.0, 5.0, abs(dS - 1.5 - sin(time * 0.9 + worldPosition.z * 0.03) * 2.0)));
      float speck = smoothstep(0.35, 0.8, n1 + 0.35);
      float foam = clamp((band * 0.7 + edge) * speck, 0.0, 1.0) * smoothstep(-6.0, 0.0, dS);
      // dark edge where water meets sand (wet line) and slight transparency feel
      albedo = mix(albedo, albedo * 0.75 + uShallow * 0.15, (1.0 - smoothstep(0.0, 8.0, dS)) * 0.5);
      albedo = mix(albedo, uFoamCol * (0.55 + 0.45 * max(dot(sunDirection, vec3(0.0, 1.0, 0.0)), 0.25)), foam * 0.85);
      vec3 outgoingLight = albedo;`);
  water.material.needsUpdate = true;
  water.material.uniforms.distortionScale.value = 3.2;

  // ---------------------------------------------------------------- clouds: wind-driven layer, "volumetric" lighting
  // One dome around the camera; each pixel intersects a cloud plane at WY.y metres (perspective all the way to
  // the horizon). Density = ALU base shape (same function as the ground shadows) + texture detail; light =
  // density gradient toward the sun (self-shadowing look), silver lining when looking at the sun, dark bellies in rain.
  function tileNoise(N, cells, oct) {
    const c = G.cv(N, N), g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data, acc = new Float32Array(N * N);
    let amp = 1, tot = 0;
    for (let o = 0; o < oct; o++) {
      const P = cells << o, L = new Float32Array(P * P); for (let i = 0; i < L.length; i++) L[i] = Math.random();
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const fx = (x / N) * P, fy = (y / N) * P, xi = Math.floor(fx), yi = Math.floor(fy), tx = fx - xi, ty = fy - yi;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const a = L[(yi % P) * P + (xi % P)], b = L[(yi % P) * P + ((xi + 1) % P)], cc = L[((yi + 1) % P) * P + (xi % P)], dd = L[((yi + 1) % P) * P + ((xi + 1) % P)];
        acc[y * N + x] += amp * (a + (b - a) * sx + (cc - a) * sy + (a - b - cc + dd) * sx * sy);
      }
      tot += amp; amp *= 0.55;
    }
    // channel R: billowy fbm, G: "worley-ish" puffs (1 - |2n-1|) for cauliflower edges
    for (let i = 0; i < N * N; i++) { const v = acc[i] / tot; d[i * 4] = v * 255; d[i * 4 + 1] = (1 - Math.abs(2 * v - 1)) * 255; d[i * 4 + 2] = 0; d[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; return t;
  }
  let cloudU = null, clouds = null;
  {
    const tex = tileNoise(256, 4, 5);
    cloudU = { uTex: { value: tex }, uTime: G.U.time, uLit: { value: lin('#ffa268') }, uShade: { value: lin('#5e4a78') }, uHor: { value: lin('#a87d92') },
      uOp: { value: 0.9 }, uDark: { value: 0 }, uSun: { value: G.sunDir.clone() }, uSunVis: { value: 1 }, uCam: { value: new T.Vector3() },
      uWX: { value: WX }, uWY: { value: WY }, uFlash: { value: 0 }, uBolt: { value: new T.Vector3() }, uBright: { value: 1 } };
    const geo = new T.SphereGeometry(5200, 40, 14, 0, Math.PI * 2, 0, Math.PI * 0.53);
    const mat = new T.ShaderMaterial({
      uniforms: cloudU, transparent: true, depthWrite: false, side: T.BackSide, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D uTex; uniform float uTime; uniform vec3 uLit; uniform vec3 uShade; uniform vec3 uHor; uniform float uOp; uniform float uDark;
        uniform vec3 uSun; uniform float uSunVis; uniform vec3 uCam; uniform vec4 uWX; uniform vec4 uWY; uniform float uFlash; uniform vec3 uBolt; uniform float uBright; varying vec3 vDir;
        ${CLOUD_GLSL}
        float dens(vec2 w, float th, out float detail){
          vec2 tuv = w * 0.00021;
          vec4 t1 = texture2D(uTex, tuv + vec2(uTime * 0.00004, 0.0));
          vec4 t2 = texture2D(uTex, tuv * 3.3 + vec2(0.31, uTime * 0.00009));
          detail = t1.r * 0.5 + t2.g * 0.5;
          float n = cBase(w) * 0.6 + detail * 0.46 - 0.02;
          float d = smoothstep(th, th + 0.2, n);
          return d * (0.75 + 0.25 * smoothstep(th + 0.05, th + 0.35, n));
        }
        void main(){
          vec3 v = normalize(vDir);
          if (v.y < 0.004) discard;
          float H = max(uWY.y - uCam.y, 200.0);
          float t = H / v.y;
          vec2 w = uCam.xz + v.xz * t - uWX.zw;
          float th = 1.0 - uWY.x, det;
          float d = dens(w, th, det);
          // self-shadowing: density a bit toward the light
          vec2 sdir = normalize(uSun.xz + vec2(1e-4));
          float detS; float dS = dens(w + sdir * 320.0, th, detS);
          float lightT = clamp(0.7 + (d - dS) * 2.4 - dS * 0.35, 0.0, 1.0);
          vec3 col = mix(uShade, uLit, lightT * (0.35 + 0.65 * uSunVis));
          col *= uBright * (1.0 - uDark * d * 0.5);                    // HDR daylight + dark rain bellies
          float sunA = max(dot(v, normalize(uSun)), 0.0);
          float edge = (1.0 - d) * (0.4 + 0.6 * smoothstep(0.0, 0.5, d));
          col += uLit * uSunVis * (pow(sunA, 7.0) * 1.1 * edge + pow(sunA, 48.0) * 2.4 * edge);  // silver lining
          // high cirrus streaks (fair weather only)
          vec2 cw = vec2(w.x * 0.000045, w.y * 0.00016) + vec2(0.5, 0.2);
          float ci = smoothstep(0.52, 0.85, texture2D(uTex, cw).r) * (1.0 - uDark) * 0.2 * (1.0 - d);
          // lightning lighting up the clouds from inside
          float bd = length(w + uWX.zw - uBolt.xy);
          col += vec3(0.75, 0.8, 1.0) * uBolt.z * (2.5 * exp(-bd * bd / 900000.0)) * (0.3 + d);
          col += vec3(0.5, 0.55, 0.7) * uFlash * 0.35 * d;
          // distance → horizon haze
          float far = smoothstep(3500.0, 26000.0, t);
          col = mix(col, uHor, far * 0.85);
          float a = max(d, ci) * uOp * (1.0 - smoothstep(18000.0, 42000.0, t)) * smoothstep(0.004, 0.05, v.y);
          gl_FragColor = vec4(col, a);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`,
    });
    clouds = new T.Mesh(geo, mat); clouds.frustumCulled = false; clouds.renderOrder = -1; scene.add(clouds);

  }

  // ---------------------------------------------------------------- stars + moon
  let starMat = null, stars = null, moon = null;
  {
    const N = 2600, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const u = Math.random(), v = Math.random() * 0.97 + 0.03, th = u * Math.PI * 2, y = v, r = Math.sqrt(1 - y * y);
      pos[i * 3] = Math.cos(th) * r * 2300; pos[i * 3 + 1] = y * 2300; pos[i * 3 + 2] = Math.sin(th) * r * 2300;
      const b = Math.pow(Math.random(), 4) * 2.0 + 0.15, w = Math.random();
      col[i * 3] = b * (0.8 + 0.2 * w); col[i * 3 + 1] = b * 0.88; col[i * 3 + 2] = b * (1.1 - 0.2 * w);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
    starMat = new T.PointsMaterial({ size: 1.4, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false });
    stars = new T.Points(g, starMat); stars.frustumCulled = false; stars.renderOrder = -2; scene.add(stars);
    // moon
    const c = G.cv(256, 256), x = c.getContext('2d');
    { const gi = x.createImageData(256, 256);
      for (let py = 0; py < 256; py++) for (let px = 0; px < 256; px++) { const d = Math.hypot(px - 127.5, py - 127.5) / 128, q = (py * 256 + px) * 4;
        const core = 1 - G.smooth(0.17, 0.19, d), halo = d >= 1 ? 0 : Math.exp(-d * d * 14) * 0.22 * (1 - d);
        gi.data[q] = 255 * (core + (1 - core) * 0.75); gi.data[q + 1] = 255 * (core * 0.98 + (1 - core) * 0.82); gi.data[q + 2] = 255 * (core * 0.92 + (1 - core)); gi.data[q + 3] = 255 * Math.min(1, core + halo); }
      x.putImageData(gi, 0, 0); }
    x.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, r = Math.random() * 16, s = 2 + Math.random() * 6; x.fillStyle = `rgba(150,150,165,${0.15 + Math.random() * 0.25})`; x.beginPath(); x.arc(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, s, 0, 7); x.fill(); }
    const mt = new T.CanvasTexture(c); mt.encoding = T.sRGBEncoding;
    moon = new T.Sprite(new T.SpriteMaterial({ map: mt, color: new T.Color(2.2, 2.2, 2.2), transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
    moon.scale.setScalar(420); moon.visible = false; moon.renderOrder = -1; scene.add(moon);
  }
  const moonOff = new T.Vector3();

  // ---------------------------------------------------------------- ground: proper sand colors, ripples, wet shore sheen
  let groundU = null;
  // tiling 512 px atlas: R grass blades · G sand ripples and grains · B paving stones · A earth and pebbles
  function splat() {
    const N = 512, R = [0, 0, 0, 0].map(() => { const c = document.createElement('canvas'); c.width = c.height = N; return c; }), g = R.map((c) => c.getContext('2d')); let sd = 91; const r = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }, gy = (v) => `rgb(${v | 0},${v | 0},${v | 0})`;
    const wrap = (x, y, m, f) => { for (const a of [-N, 0, N]) for (const b of [-N, 0, N]) if (x + a > -m && x + a < N + m && y + b > -m && y + b < N + m) f(x + a, y + b); };
    g[0].fillStyle = gy(60); g[0].fillRect(0, 0, N, N); g[0].lineCap = 'round'; for (let i = 0; i < 9000; i++) { const k = i / 9000, l = 9 + r() * 17, a = r() * 6.283, v = 55 + k * 130 + r() * 65; g[0].strokeStyle = gy(v); g[0].lineWidth = 1 + r() * 1.6; wrap(r() * N, r() * N, 30, (x, y) => { g[0].beginPath(); g[0].moveTo(x, y); g[0].quadraticCurveTo(x + Math.cos(a) * l * 0.6, y + Math.sin(a) * l * 0.6, x + Math.cos(a + 0.4) * l, y + Math.sin(a + 0.4) * l); g[0].stroke(); }); }
    { const im = g[1].createImageData(N, N), d = im.data; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N * 6.2832, v = y / N * 6.2832, w = Math.sin(v * 9 + 1.6 * Math.sin(u * 2) + 0.9 * Math.sin(u * 3 + v)) * 0.5 + 0.5, i = (y * N + x) * 4, q = 90 + w * 85 + (r() - 0.5) * 95; d[i] = d[i + 1] = d[i + 2] = q; d[i + 3] = 255; } g[1].putImageData(im, 0, 0); for (let i = 0; i < 260; i++) { g[1].fillStyle = gy(r() < 0.5 ? 235 : 50); wrap(r() * N, r() * N, 6, (x, y) => { g[1].beginPath(); g[1].ellipse(x, y, 1 + r() * 2.4, 1 + r() * 1.5, r() * 3, 0, 7); g[1].fill(); }); } }
    { const c = g[2], q = 64; c.fillStyle = gy(40); c.fillRect(0, 0, N, N); for (let y = 0; y < N / q; y++) for (let x = 0; x < N / q; x++) { const v = 165 + r() * 70, X = x * q, Y = y * q; for (let k = 0; k < 2; k++) for (let m = 0; m < 2; m++) { c.fillStyle = gy(v + (r() - 0.5) * 34); c.fillRect(X + k * 32 + 1.5, Y + m * 32 + 1.5, 29.5, 29.5); } c.strokeStyle = 'rgba(30,30,30,.55)'; c.lineWidth = 2.5; c.strokeRect(X, Y, q, q); } for (let i = 0; i < 9000; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},.09)`; c.fillRect(r() * N, r() * N, 1 + r() * 3, 1 + r() * 3); } }
    { const c = g[3]; c.fillStyle = gy(110); c.fillRect(0, 0, N, N); for (let i = 0; i < 700; i++) { const v = 60 + r() * 130, R0 = 8 + r() * 34; wrap(r() * N, r() * N, 44, (x, y) => { const gr = c.createRadialGradient(x, y, 0, x, y, R0); gr.addColorStop(0, `rgba(${v | 0},${v | 0},${v | 0},.4)`); gr.addColorStop(1, `rgba(${v | 0},${v | 0},${v | 0},0)`); c.fillStyle = gr; c.fillRect(x - R0, y - R0, R0 * 2, R0 * 2); }); } for (let i = 0; i < 1500; i++) { const v = 90 + r() * 165, a = r() * 3, w = 1.2 + r() * 4; wrap(r() * N, r() * N, 9, (x, y) => { c.fillStyle = gy(30); c.beginPath(); c.ellipse(x + 1, y + 1.3, w, w * 0.7, a, 0, 7); c.fill(); c.fillStyle = gy(v); c.beginPath(); c.ellipse(x, y, w, w * 0.7, a, 0, 7); c.fill(); }); } }
    const D = R.map((c) => c.getContext('2d').getImageData(0, 0, N, N).data), out = new Uint8Array(N * N * 4); for (let i = 0; i < N * N * 4; i += 4) for (let k = 0; k < 4; k++) out[i + k] = D[k][i];
    const t = new T.DataTexture(out, N, N, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = Math.min(8, G.maxAniso || 4); t.needsUpdate = true; return t;
  }
  function sandDetail() {
    const N = 256, c = G.cv(N, N), g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4;
      const rip = Math.sin((x / N) * Math.PI * 2 * 9 + Math.sin((y / N) * Math.PI * 2 * 2) * 2.2 + Math.sin((y / N) * Math.PI * 2 * 5 + (x / N) * Math.PI * 2) * 0.9) * 0.5 + 0.5;
      const pat = 0.5 + 0.5 * Math.sin((x / N) * Math.PI * 2 * 3 + (y / N) * Math.PI * 2 * 2);
      const v = 150 + (Math.random() - 0.5) * 60 + rip * 26 * pat;
      d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = G.maxAniso; return t;
  }
  function restyleGround() {
    const m = G.groundMesh; if (!m) return;
    const tiled = !!(G.World && G.World.setGroundMaterial);
    const geo = tiled ? null : m.geometry, pos = tiled ? { count: 0 } : geo.attributes.position, col = tiled ? null : geo.attributes.color;
    const sandDry = lin('#dcc59c'), sandMid = lin('#cfb184'), sandWet = lin('#9c7a52'), seaBed = lin('#3c8a86'), deep = lin('#1a4c5a');
    const grass = lin('#4f7a2c'), grass2 = lin('#7d8f3a'), rock = lin('#7a6c5e'), city = lin('#5a5a58'), c = new T.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), h = pos.getY(i), cx = G.coastX(z), n = G.fbm(x * 0.02, z * 0.02);
      if (h < G.WL - 0.02) c.copy(sandWet).lerp(seaBed, G.smooth(0, 3, G.WL - h)).lerp(deep, G.smooth(3, 14, G.WL - h));
      else if (x > G.PROM.x1 - 2 && x < cx + 20 && h < 3) { c.copy(sandDry).lerp(sandMid, G.smooth(0.3, 0.8, n)).lerp(sandWet, G.smooth(cx - 28, cx - 3, x)); c.multiplyScalar(0.92 + n * 0.14); }
      else if (h > 1.5 || Math.hypot(x - G.LIGHTHOUSE.x, z - G.LIGHTHOUSE.z) < 110) { c.copy(grass).lerp(grass2, n); c.lerp(rock, G.smooth(0.55, 0.75, G.fbm(x * 0.01 + 4, z * 0.01)) * 0.8 + G.smooth(90, 170, h) * 0.6); if (Math.hypot(x - G.LIGHTHOUSE.x, z - G.LIGHTHOUSE.z) < 110 && h < 6) c.lerp(rock, 0.7); }
      else c.copy(city).multiplyScalar(0.9 + n * 0.2);
      col.setXYZ(i, c.r, c.g, c.b);
    }
    if (col) col.needsUpdate = true;
    // ground: grass, sand, paving and dirt told apart by the painted colour of the terrain; one 512 px tile holds the four patterns
    const SF = G.shoreField; groundU = { uDetail: { value: sandDetail() }, uSplat: { value: splat() }, uNight: G.U.night, uSF: { value: SF ? SF.tex : new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1) }, uSB: { value: SF ? new T.Vector3(SF.x0, SF.z0, SF.size) : new T.Vector3(0, 0, 1) }, uTm: G.U.time };
    const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, groundU);
      sh.vertexShader = 'varying vec3 vGW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'uniform sampler2D uDetail; uniform sampler2D uSplat; uniform sampler2D uSF; uniform vec3 uSB; uniform float uTm; varying vec3 vGW; float gWet; float gRel;\n' + sh.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 b0 = diffuseColor.rgb; float mxg = max(b0.r, max(b0.g, b0.b)) + 1e-4, chr = (mxg - min(b0.r, min(b0.g, b0.b))) / mxg;
          float kG = smoothstep(-0.02, 0.1, (b0.g - b0.r) / mxg) * smoothstep(0.1, 0.3, chr), kP = (1.0 - smoothstep(0.16, 0.34, chr)) * (1.0 - kG), kS = (1.0 - kG) * (1.0 - kP) * smoothstep(0.2, 0.4, b0.r), kD = max(0.0, 1.0 - kG - kP - kS);
          float dC = length(vGW - cameraPosition), nr = 1.0 - smoothstep(14.0, 60.0, dC), md = 1.0 - smoothstep(60.0, 260.0, dC); vec2 gx = vGW.xz;
          vec4 t1 = texture2D(uSplat, gx * 0.42), t2 = texture2D(uSplat, vec2(gx.y, -gx.x) * 0.093 + 0.31); float m1 = texture2D(uDetail, gx * 0.0035 + 0.17).r, m2 = texture2D(uDetail, vec2(gx.y, gx.x) * 0.017 + 0.4).r, big = m1 * 0.55 + m2 * 0.45;
          vec3 cG = b0 * mix(vec3(0.88, 0.94, 0.84), vec3(1.12, 1.08, 0.96), smoothstep(0.2, 0.8, big)); cG *= mix(1.0, 0.87 + 0.26 * t1.r, nr) * mix(1.0, 0.88 + 0.24 * t2.r, md); // one calm green: fine blades, no speckle
          vec3 cS = b0 * (0.86 + 0.26 * big) * mix(1.0, 0.8 + 0.4 * t1.g, nr) * mix(1.0, 0.88 + 0.24 * t2.g, md);
          vec3 cP = b0 * (0.8 + 0.36 * big) * mix(1.0, 0.6 + 0.62 * t1.b, 1.0 - smoothstep(30.0, 90.0, dC)) * (0.9 + 0.2 * t2.a);
          vec3 cD = b0 * (0.75 + 0.5 * big) * mix(1.0, 0.55 + 0.85 * t1.a, nr) * (0.8 + 0.4 * t2.a);
          diffuseColor.rgb = cG * kG + cS * kS + cP * kP + cD * kD;
          vec2 su = (vGW.xz - uSB.xy) / uSB.z; float sh0 = (su.x < 0.0 || su.y < 0.0 || su.x > 1.0 || su.y > 1.0) ? 9.0 : texture2D(uSF, su).r * 255.0 - 7.0; float sw = 1.2 * sin(vGW.x * 0.11 + vGW.z * 0.07) + 1.1 * sin(uTm * 0.55 + vGW.x * 0.013 + vGW.z * 0.017);
          gWet = max(kS, kD * 0.6) * smoothstep(-6.8, -3.2, sh0 + sw * 0.8) ; diffuseColor.rgb *= 1.0 - gWet * 0.45; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.9, 0.96, 1.05), gWet);
          { vec4 tb = texture2D(uSplat, gx * 0.42, 2.6); gRel = tb.g * kS * 0.5 + tb.r * kG * 0.2 + tb.b * kP * 0.3 + tb.a * kD * 0.7; } /* soft relief from the blurred copy only: it comes from pixel derivatives, so a sharp joint blinked with every millimetre of camera movement */ gRel *= 1.0 - smoothstep(8.0, 34.0, dC); `)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = mix(roughnessFactor, 0.22, gWet);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { vec3 px1 = dFdx(-vViewPosition), py1 = dFdy(-vViewPosition); float hx1 = dFdx(gRel) * 0.075, hy1 = dFdy(gRel) * 0.075; vec3 r1 = cross(py1, normal), r2 = cross(normal, px1); float dt1 = dot(px1, r1); vec3 gr = sign(dt1) * (hx1 * r1 + hy1 * r2); normal = normalize(abs(dt1) * normal - gr * (1.0 - gWet)); }`);
    };
    if (tiled) G.World.setGroundMaterial(mat); else m.material = mat;
  }

  // ---------------------------------------------------------------- post-processing (Ultra / Máximo)
  // scene → MSAA half-float target (tone-mapped by the materials, lights/neon/sun stay > 1)
  // → bright pass at 1/4 → blur 1/4 + 1/8 → composite (bloom + grade + vignette + sRGB) to screen.
  const post = { on: false, rt: null, w: 0, h: 0 };
  const FSQ = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quadGeo = new T.PlaneGeometry(2, 2);
  const pScene = new T.Scene(), quad = new T.Mesh(quadGeo); quad.frustumCulled = false; pScene.add(quad);
  const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const mkMat = (fs, uniforms) => new T.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false });
  const brightMat = mkMat(`uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uTh; varying vec2 vUv;
    void main(){ vec3 c = texture2D(tSrc, vUv + uTexel * vec2(-1.0,-1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0,-1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(-1.0,1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0,1.0)).rgb;
      c *= 0.25; c = min(c, vec3(3.0)); float l = max(c.r, max(c.g, c.b)); float k = max(l - uTh, 0.0); k = k * k / (k + 0.35);
      gl_FragColor = vec4(c * (k / max(l, 1e-4)), 1.0); }`, { tSrc: { value: null }, uTexel: { value: new T.Vector2() }, uTh: { value: 0.85 } });
  const blurMat = mkMat(`uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
    void main(){ vec3 c = texture2D(tSrc, vUv).rgb * 0.2270270270;
      c += texture2D(tSrc, vUv + uDir * 1.3846153846).rgb * 0.3162162162; c += texture2D(tSrc, vUv - uDir * 1.3846153846).rgb * 0.3162162162;
      c += texture2D(tSrc, vUv + uDir * 3.2307692308).rgb * 0.0702702703; c += texture2D(tSrc, vUv - uDir * 3.2307692308).rgb * 0.0702702703;
      gl_FragColor = vec4(c, 1.0); }`, { tSrc: { value: null }, uDir: { value: new T.Vector2() } });
  const compMat = mkMat(`uniform sampler2D tScene; uniform sampler2D tB1; uniform sampler2D tB2; uniform float uBloom; uniform vec3 uGrade; uniform float uSat; uniform float uVig; uniform vec2 uRes; uniform float uAA; varying vec2 vUv;
    float lu(vec3 c){ float l = dot(c, vec3(0.299, 0.587, 0.114)); return sqrt(l / (1.0 + l)); }
    vec3 liso(vec2 p){ // short edge blur along the edge (FXAA style): five extra reads, only when there is no multisampling
      vec2 t = 1.0 / uRes; vec3 m = texture2D(tScene, p).rgb; float M = lu(m), a = lu(texture2D(tScene, p + vec2(-t.x, -t.y)).rgb), b = lu(texture2D(tScene, p + vec2(t.x, -t.y)).rgb), c = lu(texture2D(tScene, p + vec2(-t.x, t.y)).rgb), d = lu(texture2D(tScene, p + t).rgb);
      float lo = min(M, min(min(a, b), min(c, d))), hi = max(M, max(max(a, b), max(c, d))); if (hi - lo < max(0.03, hi * 0.11)) return m;
      vec2 g = vec2((c + d) - (a + b), (a + c) - (b + d)); float k = 1.0 / (min(abs(g.x), abs(g.y)) + max((a + b + c + d) * 0.03, 0.008)); g = clamp(g * k, -6.0, 6.0) * t;
      vec3 A = 0.5 * (texture2D(tScene, p - g * 0.1667).rgb + texture2D(tScene, p + g * 0.1667).rgb), B = A * 0.5 + 0.25 * (texture2D(tScene, p - g * 0.5).rgb + texture2D(tScene, p + g * 0.5).rgb); float lb = lu(B); return lb < lo || lb > hi ? A : B; }
    vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(0.41666)) - 0.055, step(0.0031308, c)); }
    void main(){
      vec3 c = uAA > 0.5 ? liso(vUv) : texture2D(tScene, vUv).rgb;
      vec3 b = texture2D(tB1, vUv).rgb * 0.6 + texture2D(tB2, vUv).rgb * 0.8;
      c = c + b * uBloom;
      c = c / (1.0 + max(c - 1.0, 0.0) * 0.5);          // soft shoulder for > 1 values
      c *= uGrade;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = max(mix(vec3(l), c, uSat), 0.0);
      vec2 q = vUv - 0.5; q.x *= uRes.x / uRes.y;
      c *= 1.0 - uVig * smoothstep(0.35, 1.05, length(q));
      c = toSRGB(clamp(c, 0.0, 1.0));
      c = (c - 0.5) * 1.04 + 0.5;                         // gentle S contrast
      c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
      gl_FragColor = vec4(c, 1.0); }`, { tScene: { value: null }, tB1: { value: null }, tB2: { value: null }, uBloom: { value: 0.7 }, uGrade: { value: new T.Vector3(1, 1, 1) }, uSat: { value: 1.1 }, uVig: { value: 0.32 }, uRes: { value: new T.Vector2(1, 1) }, uAA: { value: 0 } });

  const isGL2 = renderer.capabilities.isWebGL2;
  const mkRT = (w, h, ms) => { const o = { type: T.HalfFloatType, depthBuffer: !!ms, stencilBuffer: false }; const r = new T.WebGLRenderTarget(w, h, o); if (ms && isGL2) r.samples = ms; return r; };
  const vsz = new T.Vector2();
  function ensureRT() {
    renderer.getDrawingBufferSize(vsz); const w = vsz.x | 0, h = vsz.y | 0, ms = G.msaaOff || G.perfLevel >= 3 ? 0 : G.qi >= 2 && !G.perfLevel ? 4 : 2; // without it every thin line (fences, frames, joints) sparkles when the camera moves; levels 3 and 4 smooth edges in the last pass
    if (post.rt && post.w === w && post.h === h && post.ms === ms) return; post.ms = ms;
    for (const k of ['rt', 'a1', 'b1', 'a2', 'b2']) if (post[k]) post[k].dispose();
    post.w = w; post.h = h;
    post.rt = mkRT(w, h, ms); if (!ms) { post.rt.dispose(); post.rt = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, depthBuffer: true, stencilBuffer: false }); } // 2x MSAA is enough at phone pixel density
    if (isGL2 && !G.noPackedHDR) { post.rt.texture.format = 'RGB'; post.rt.texture.internalFormat = 'R11F_G11F_B10F'; }
    const w4 = Math.max(1, w >> 2), h4 = Math.max(1, h >> 2), w8 = Math.max(1, w >> 3), h8 = Math.max(1, h >> 3);
    post.a1 = mkRT(w4, h4); post.b1 = mkRT(w4, h4); post.a2 = mkRT(w8, h8); post.b2 = mkRT(w8, h8);
    for (const k of ['a1', 'b1', 'a2', 'b2']) { post[k].texture.minFilter = post[k].texture.magFilter = T.LinearFilter; post[k].texture.generateMipmaps = false; }
    compMat.uniforms.uRes.value.set(w, h); compMat.uniforms.uAA.value = ms ? 0 : 1;
  }
  const pass = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); renderer.render(pScene, FSQ); };
  G.noPost = /[?&]nopost/.test(location.search);
  G.postEnabled = () => (G.CFG ? G.CFG.fx : G.qi >= 1) && !G.noPost; // (turning the target off mid-game would recompile every shader: level 4 only drops the bloom)
  renderer.info.autoReset = false;
  G.alvoTela = () => { if (G.postEnabled()) { ensureRT(); renderer.setRenderTarget(post.rt); } else renderer.setRenderTarget(null); };
  G.warmTarget = () => { if (G.Bodies) for (const k in G.Bodies.cache) { const e = G.Bodies.cache[k]; if (e.ready && e.mat.map) renderer.initTexture(e.mat.map); } if (G.postEnabled()) { ensureRT(); renderer.setRenderTarget(post.rt); } };
  // Depth has a fixed number of steps between the near and the far plane, nearly all of them right in front of the lens. With the near plane
  // always at 40 cm, walls 3 cm apart half a kilometre away fell on the same step and flickered. It moves out whenever nothing is close.
  const perto = () => { const c = camera, p = c.position, P = G.Player; if (G.camOverride || G.sub || !P) return 0.4; const o = P.vehicle || P, d = Math.hypot(p.x - o.x, p.y - (o.y || 0) - 1, p.z - o.z); if (d < 2.4) return 0.4;
    const alto = p.y - G.ground(p.x, p.z); if (alto > 60) return Math.min(4, d * 0.4); if (alto > 25) return Math.min(2, d * 0.35);
    const e = c.matrixWorld.elements, L = 1.75; let k = 1; for (const [x, y, z] of [[e[0], e[1], e[2]], [-e[0], -e[1], -e[2]], [-e[4], -e[5], -e[6]], [-e[8], -e[9], -e[10]], [0.7 * (e[0] - e[8]), 0.7 * (e[1] - e[9]), 0.7 * (e[2] - e[10])], [-0.7 * (e[0] + e[8]), -0.7 * (e[1] + e[9]), -0.7 * (e[2] + e[10])]]) { k = Math.min(k, G.rayCols(p.x, p.y, p.z, p.x + x * L, p.y + y * L, p.z + z * L)); if (k < 0.4) return 0.4; } if (alto < 1.3) k = Math.min(k, alto / L); return Math.max(0.4, Math.min(1.15, k * L * 0.66)); };
  G.ajustaPerto = () => { const a = perto(), n = a < camera.near ? a : Math.min(a, camera.near * 1.1); if (Math.abs(n - camera.near) > 0.004) { camera.near = n; camera.updateProjectionMatrix(); } };
  G.render = () => {
    G.ajustaPerto();
    renderer.info.reset();
    if (!G.postEnabled()) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
    ensureRT();
    const p = cur || G.PRESETS[0];
    renderer.setRenderTarget(post.rt); renderer.render(scene, camera);
    post.n = (post.n || 0) + 1; if (!(G.perfLevel >= 4 || G.perfLevel >= 2 && post.n % 3)) { brightMat.uniforms.tSrc.value = post.rt.texture; brightMat.uniforms.uTexel.value.set(1 / post.w, 1 / post.h);
    brightMat.uniforms.uTh.value = 1.0 - 0.25 * G.smooth(0.3, 0.7, p.night);
    pass(brightMat, post.a1);
    blurMat.uniforms.tSrc.value = post.a1.texture; blurMat.uniforms.uDir.value.set(1 / post.a1.width, 0); pass(blurMat, post.b1);
    blurMat.uniforms.tSrc.value = post.b1.texture; blurMat.uniforms.uDir.value.set(0, 1 / post.a1.height); pass(blurMat, post.a1);
    blurMat.uniforms.tSrc.value = post.a1.texture; blurMat.uniforms.uDir.value.set(2 / post.a2.width, 0); pass(blurMat, post.a2);
    blurMat.uniforms.tSrc.value = post.a2.texture; blurMat.uniforms.uDir.value.set(0, 2 / post.a2.height); pass(blurMat, post.b2); }
    const cu = compMat.uniforms;
    cu.tScene.value = post.rt.texture; cu.tB1.value = post.a1.texture; cu.tB2.value = post.b2.texture;
    const dk = G.WK.dark; cu.uBloom.value = G.perfLevel >= 4 ? 0 : p.bloom * (1 + dk * 0.3) + G.WK.flash * 0.6; cu.uGrade.value.set(p.grade[0] * (1 - dk * 0.04), p.grade[1] * (1 - dk * 0.01), p.grade[2] * (1 + dk * 0.04)); cu.uSat.value = p.sat * (1 - dk * 0.28); cu.uVig.value = 0.32 + dk * 0.12;
    pass(compMat, null);
  };


  // ---------------------------------------------------------------- HUD clock
  let clockEl = null, lastMin = -1, saveT = 0, lastWN = '';
  function buildClock() {
    const hud = document.getElementById('hud'); if (!hud) return;
    const st = document.createElement('style');
    st.textContent = `#hudClock{position:absolute;top:max(12px,env(safe-area-inset-top));right:calc(max(10px,env(safe-area-inset-right)) + 130px);font:22px Anton,sans-serif;letter-spacing:1px;color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.55),0 0 10px rgba(0,0,0,.45);pointer-events:none}
      #hudClock small{display:block;font:600 11px 'Barlow Condensed',sans-serif;letter-spacing:.5px;opacity:.85;text-align:center;margin-top:-2px}
      @media (max-height:800px){#hudClock{top:calc(max(6px,env(safe-area-inset-top)) + 78px);right:max(6px,env(safe-area-inset-right));width:74px;text-align:center;font-size:15px}#hudClock small{font-size:10px}}`;
    document.head.appendChild(st);
    clockEl = document.createElement('div'); clockEl.id = 'hudClock'; hud.appendChild(clockEl);
  }

  // ---------------------------------------------------------------- module
  G.register({
    name: 'visuals', label: 'Pintando o pôr do sol…',
    async init() {
      restyleGround();
      G.sun.shadow.bias = -0.00025; G.sun.shadow.normalBias = 0.4;
      buildClock();
    },
    update(dt, t) {
      const cp = camera.position;
      // clock
      G.hour = (G.hour + dt * G.timeScale * 60 * RELOGIO[G.CFG && G.CFG.rel != null ? G.CFG.rel : 2]) % 24; // Configurações > Jogo > Velocidade do relógio
      // wind: cloud drift (faster aloft) + sway phase for vegetation
      const W = G.wind;
      W.offset.x += W.dir.x * W.strength * dt * 4.5; W.offset.y += W.dir.y * W.strength * dt * 4.5;
      W.phase += dt * (0.6 + W.strength * 0.12);
      W.uniform.value.set(W.dir.x, W.dir.y, G.clamp((W.strength + W.gust) / 20, 0, 1), W.phase);
      WX.z = W.offset.x; WX.w = W.offset.y; WY.z = G.WK.rain > 0.08 ? t % 1000 : 0;
      applyState(false);
      maybeEnv(false, dt);
      // sky objects follow the camera
      clouds.position.copy(cp); cloudU.uCam.value.copy(cp); clouds.visible = G.sky.visible !== false;
      stars.position.copy(cp); stars.rotation.y = G.hour * 0.2618; stars.visible = starMat.opacity > 0.01 && clouds.visible;
      if (moon.visible) moon.position.copy(moonDir).multiplyScalar(2100).add(cp);
      // HUD clock (+ save the hour now and then)
      const m = Math.floor(G.hour * 60);
      if (clockEl && m !== lastMin) { lastMin = m; clockEl.innerHTML = hourStr() + '<small>' + (G.weatherName || '') + '</small>'; }
      if (clockEl && G.weatherName !== lastWN) { lastWN = G.weatherName; lastMin = -1; }
      saveT += dt; if (saveT > 10) { saveT = 0; if (!QS.get('shot')) try { localStorage.setItem('solmar_hour', G.hour.toFixed(3)); } catch (e) {} }
    },
  });
})();

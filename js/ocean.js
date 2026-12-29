// ============================================================================
// SOLMAR CITY — ocean.js (owner: lead)
// Real ocean surface replacing the flat water plane:
//  * camera-centred polar grid (dense near the camera, ~61k tris)
//  * Gerstner swell (8 waves, swell rolling in from the open sea toward the beach)
//  * shoaling + breaking surf bands near the shore, shore foam on the wet sand line
//  * planar mirror reflection (reuses three's Water render target) distorted by the waves
//  * Fresnel, sun glitter, subsurface light through wave crests, depth colour
// Colours come from the per-preset water uniforms set by visuals.js.
// ============================================================================
(function () {
  const G = window.G, T = G.T;
  const WAVES = [ // dirX, dirZ, wavelength, amplitude, steepness
    [-0.96, 0.28, 74, 0.62, 0.55], [-0.82, -0.57, 47, 0.38, 0.5], [-0.99, 0.12, 29, 0.22, 0.6], [-0.6, 0.8, 19, 0.13, 0.5],
    [-0.9, -0.43, 11, 0.075, 0.5], [0.3, -0.95, 7, 0.045, 0.4], [-0.7, 0.7, 4.6, 0.028, 0.4], [-0.95, -0.2, 3.1, 0.018, 0.35],
  ];
  const AMP = WAVES.reduce((s, w) => s + w[3], 0);
  const W = WAVES.map(([x, z, L, A, Q]) => { const l = Math.hypot(x, z); return `wave(p, vec2(${(x / l).toFixed(4)}, ${(z / l).toFixed(4)}), ${L.toFixed(1)}, ${A.toFixed(3)}, ${Q.toFixed(2)}, dist, P, H);`; }).join('\n      ');
  const LH = G.LIGHTHOUSE;
  const COMMON = `
    uniform float uT; uniform float uTide; uniform vec3 uCenter; uniform sampler2D uShoreF; uniform vec3 uShoreB;
    float coastX(float z){ return 660.0 + 45.0 * sin(z / 170.0) + 20.0 * sin(z / 53.0 + 1.0); }
    float shoreDist(vec2 p){
      
      // distance field of the whole island (world.js), in metres; 0 on land
      vec2 uv = (p - uShoreB.xy) / uShoreB.z; float dF = (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) ? 255.0 : texture2D(uShoreF, uv).r * 255.0 - 7.0;
      return dF;
    }
    float calmAt(vec2 p){ vec2 uv = (p - uShoreB.xy) / uShoreB.z; return (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) ? 0.0 : texture2D(uShoreF, uv).g; }
    float surfZone(float z){ return 0.0; }
    float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hsh(i), hsh(i + vec2(1, 0)), f.x), mix(hsh(i + vec2(0, 1)), hsh(i + vec2(1, 1)), f.x), f.y); }`;
  const vert = `${COMMON}
    varying vec3 vWP; varying float vH; varying float vShore; varying float vSurf; varying float vDist; varying vec3 vN;
    #include <fog_pars_vertex>
    void wave(vec2 p, vec2 d, float L, float A, float Q, float dist, inout vec3 P, inout float H){
      float k = 6.2831853 / L, c = sqrt(9.81 / k), f = k * (dot(d, p) - c * uT * 0.85);
      float fade = 1.0 - smoothstep(L * 22.0, L * 70.0, dist);
      A *= fade;
      P.x += Q * A * d.x * cos(f); P.z += Q * A * d.y * cos(f); P.y += A * sin(f); H += A * sin(f);
    }
    float height(vec2 p, float dist, out float surf, out float shore){
      vec3 P = vec3(0.0); float H = 0.0;
      ${W}
      shore = shoreDist(p);
      float sea = smoothstep(12.0, 150.0, shore);
      // breaking surf: shoreward travelling crests that steepen in shallow water
      float sA = 0.55 * smoothstep(4.0, 22.0, shore) * (1.0 - smoothstep(55.0, 120.0, shore));
      float ph = shore * 0.21 + uT * 1.7 + sin(p.y * 0.021) * 1.6 + vnoise(p * 0.02) * 2.0;
      float s = 0.5 + 0.5 * sin(ph);
      float crest = pow(s, 4.0);
      surf = crest * sA / 0.55;
      // SURF ZONE (z 250..600): big plunging sets for surfing — keep in sync with G.surfHeight (beachlife.js)
      float zn = surfZone(p.y);
      if (zn > 0.0) {
        float phz = shore * 0.12 + uT * 0.75 + sin(p.y * 0.013) * 1.2 + vnoise(p * 0.01);
        float q = fract(phz / 6.2831853);
        float env = smoothstep(4.0, 30.0, shore) * (1.0 - smoothstep(90.0, 170.0, shore)) * mix(1.0, 0.55, smoothstep(30.0, 150.0, shore)) * (0.75 + 0.25 * sin(uT * 0.11 + p.y * 0.004));
        float prof = min(1.0, pow(1.0 - q, 2.2) * smoothstep(0.0, 0.12, q) * 1.315);
        float big = 2.2 * env * (prof - 0.34);
        float lip = smoothstep(0.8, 0.98, prof) * smoothstep(0.3, 0.6, env) * (1.0 - smoothstep(55.0, 85.0, shore));
        float white = smoothstep(0.3, 0.75, prof) * (1.0 - smoothstep(14.0, 34.0, shore)) * smoothstep(2.0, 7.0, shore);
        float wake = smoothstep(0.1, 0.2, q) * (1.0 - smoothstep(0.25, 0.6, q)) * (1.0 - smoothstep(20.0, 55.0, shore)) * 0.45;
        surf = mix(surf, max(max(lip, white), wake), zn);
        return H * sea * (1.0 - 0.35 * zn * env) + mix(crest * sA, big, zn);
      }
      float calm = calmAt(p); surf *= 1.0 - calm;
      return (H * sea + crest * sA) * (1.0 - calm * 0.92);
    }
    void main(){
      vec3 wp0 = position + vec3(uCenter.x, 0.0, uCenter.z);
      float dist = length(position.xz);
      vec2 p = wp0.xz;
      // full Gerstner displacement for the position
      vec3 P = vec3(0.0); float H = 0.0;
      ${W}
      float surf, shore;
      float h = height(p, dist, surf, shore);
      float sea = smoothstep(12.0, 150.0, shore);
      vec3 wp = vec3(wp0.x + P.x * sea, ${G.WL.toFixed(2)} + h + uTide * (1.0 - calmAt(p) * 0.6), wp0.z + P.z * sea);
      // normal from finite differences of the height field
      float e = 0.35 + dist * 0.004, s1, s2, d1, d2;
      float hx = height(p + vec2(e, 0.0), dist, s1, d1), hz = height(p + vec2(0.0, e), dist, s2, d2);
      vN = normalize(vec3(h - hx, e, h - hz));
      vH = clamp(h / ${AMP.toFixed(3)} * 1.6, -1.0, 1.0); vSurf = surf; vShore = shore; vDist = dist; vWP = wp;
      vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`;
  const frag = `${COMMON}
    uniform mat4 textureMatrix; uniform sampler2D mirrorSampler; uniform sampler2D normalSampler;
    uniform vec3 sunColor; uniform vec3 sunDirection; uniform vec3 waterColor; uniform vec3 uShallow; uniform vec3 uFoamCol; uniform vec3 uWaterAmb; uniform float uNight;
      // rings left by bodies, bait, boats (agua29.js): slope of up to eight travelling wave packets
      uniform vec4 uR[8]; uniform float uRain;
      vec2 ondas(vec2 p, float dist){ vec2 g = vec2(0.0); if (dist > 70.0) return g; for (int i = 0; i < 8; i++) { float a = uT - uR[i].z; if (uR[i].w <= 0.0 || a > 4.5 || a < 0.0) continue; vec2 d = p - uR[i].xy; float r = length(d) + 1e-3, f = 1.35 * a + 0.12, w = 0.22 + a * 0.28, q = (r - f) / w; g += d / r * cos((r - f) * (9.5 - a * 1.1)) * exp(-q * q) * uR[i].w * exp(-a * 1.05) / (1.0 + r * 0.35); }
        if (uRain > 0.05 && dist < 26.0) { for (int k = 0; k < 2; k++) { vec2 q = p * (1.7 + float(k) * 0.9) + float(k) * 7.3, c = floor(q); float h = hsh(c), t = fract(uT * 0.9 + h * 7.0); vec2 d = fract(q) - 0.5 - (vec2(hsh(c + 3.1), hsh(c + 9.7)) - 0.5) * 0.5; float r = length(d) + 1e-3; g += d / r * sin((r - t * 0.45) * 42.0) * smoothstep(0.09, 0.0, abs(r - t * 0.45)) * (1.0 - t) * 0.5 * uRain; } }
        return g; }
    ${G.Agua29.LUZ}
    varying vec3 vWP; varying float vH; varying float vShore; varying float vSurf; varying float vDist; varying vec3 vN;
    #include <fog_pars_fragment>
    void main(){
      vec3 N = normalize(vN);
      float dfade = 1.0 - smoothstep(40.0, 1100.0, vDist);
      vec3 d1 = texture2D(normalSampler, vWP.xz / 13.0 + vec2(uT * 0.031, uT * 0.017)).rgb * 2.0 - 1.0;
      vec3 d2 = texture2D(normalSampler, vWP.xz / 41.0 - vec2(uT * 0.012, -uT * 0.024)).rgb * 2.0 - 1.0;
      vec3 d3 = texture2D(normalSampler, vWP.xz / 4.3 + vec2(-uT * 0.05, uT * 0.04)).rgb * 2.0 - 1.0;
      N = normalize(N + vec3(d1.x + d2.x * 0.8 + d3.x * 0.5 * dfade, 0.0, d1.y + d2.y * 0.8 + d3.y * 0.5 * dfade) * (0.13 + 0.12 * dfade)); { vec2 o = ondas(vWP.xz, vDist); N = normalize(N - vec3(o.x, 0.0, o.y) * 0.75); }
      vec3 V = normalize(cameraPosition - vWP);
      float NV = max(dot(N, V), 0.0);
      float fres = 0.02 + 0.98 * pow(1.0 - NV, 5.0);
      // reflection (planar mirror), distorted by the surface
      // the point of the still-water plane behind this very pixel: a crest never samples outside the mirror image
      vec3 dM = vWP - cameraPosition; float hM = max(0.05, cameraPosition.y - (${G.WL.toFixed(2)})); vec4 vMirror = textureMatrix * vec4(cameraPosition + dM * (hM / max(-dM.y, hM * 0.0025)), 1.0);
      vec2 muv = vMirror.xy / vMirror.w + N.xz * (0.035 + 0.03 * dfade);
      float foraM = smoothstep(0.0, 0.05, -min(min(muv.x, 1.0 - muv.x), min(muv.y, 1.0 - muv.y))); muv = clamp(muv, vec2(0.004), vec2(0.996)); vec2 mo = vec2(0.007, 0.0012) * (1.0 + dfade); vec3 refl = (texture2D(mirrorSampler, muv).rgb * 2.0 + texture2D(mirrorSampler, muv + mo).rgb + texture2D(mirrorSampler, muv - mo).rgb + texture2D(mirrorSampler, muv + vec2(mo.x, -mo.y)).rgb) * 0.2; refl = mix(refl, fogColor, foraM); /* the mirror is a frame or two old when the camera swings: no stretched border */ refl = min(refl, mix(vec3(40.0), vec3(0.1, 0.13, 0.2) + refl * 0.25, uNight));
      // water body: deep colour → turquoise shallows, lit by the sky
      float shallow = 1.0 - smoothstep(0.0, 190.0, vShore);
      vec3 body = mix(waterColor, uShallow, shallow * shallow * 0.9);
      float lightUp = max(sunDirection.y, 0.0);
      body = body * (0.55 + 0.9 * lightUp) + uWaterAmb * 0.25;
      // subsurface scattering: light through the crests when looking toward the sun
      vec3 Lf = normalize(vec3(sunDirection.x, 0.0, sunDirection.z) + 1e-4), Vf = normalize(vec3(-V.x, 0.0, -V.z) + 1e-4);
      float sss = pow(max(dot(Vf, Lf), 0.0), 3.0) * clamp(vH * 0.9 + 0.15, 0.0, 1.0) * (1.0 - fres);
      vec3 sssCol = mix(vec3(0.06, 0.42, 0.38), uShallow * 1.4, 0.5) * sunColor * 0.45 * sss * (1.0 - uNight * 0.8);
      // clear water: the bottom shows through the first metres and its light dances (bent by the surface)
      float raso = 1.0 - smoothstep(38.0, 62.0, vShore), prof = max(0.0, 0.1 + vShore * 0.06 + 0.16 * max(0.0, vShore - 9.0) + (vWP.y - (${G.WL.toFixed(2)}))), cam = prof / max(NV, 0.28);
      float Tr = exp(-cam * 0.62) * raso, a = 1.0; vec3 col;
      { float F = clamp(fres * 1.05, 0.0, 1.0); a = 1.0 - (1.0 - F) * Tr; col = ((body + sssCol) * (1.0 - Tr) * (1.0 - F) + refl * F); if (Tr > 0.02 && vDist < 90.0 && uNight < 0.8) { vec2 pb = vWP.xz - V.xz / max(NV, 0.3) * prof * 0.7 + N.xz * prof * 0.9; float ca = luzes(pb); col += sunColor * vec3(0.75, 1.0, 0.97) * ca * Tr * (1.0 - F) * 0.2 * lightUp * smoothstep(0.05, 0.6, prof) * (1.0 - uNight); } }
      // sun glitter: tight hot core + wide sparkle lobe
      vec3 Hh = normalize(sunDirection + V);
      float nh = max(dot(N, Hh), 0.0);
      float spec = pow(nh, 1400.0) * 60.0 + pow(nh, 220.0) * 2.2 + pow(nh, 40.0) * 0.12;
      col += sunColor * spec * smoothstep(-0.05, 0.05, sunDirection.y + 0.2);
      // foam: wave crests out at sea, breaking surf bands and the shoreline
      // foam is a net of bubbles: thin bright walls round dark cells, drawn out by the swell
      vec2 fd = N.xz * 0.5; float renda = clamp(texture2D(uRede, vWP.xz / 8.3 + fd + uT * vec2(0.006, -0.004)).g * 0.75 + texture2D(uRede, vWP.zx / 3.1 + fd * 1.6 - uT * vec2(0.005, 0.007)).g * 0.6 + 0.06, 0.0, 1.0); renda = mix(renda, 0.55, smoothstep(60.0, 260.0, vDist));
      float n = vnoise(vWP.xz * 0.45 + uT * 0.12) * 0.6 + vnoise(vWP.xz * 1.7 - uT * 0.2) * 0.4;
      float crestFoam = smoothstep(0.74, 1.05, vH) * smoothstep(0.55, 0.85, n) * 0.4;
      float surfFoam = smoothstep(0.35, 0.95, vSurf) * smoothstep(0.25, 0.65, n);
      float trail = (1.0 - smoothstep(0.0, 0.5, vSurf)) * smoothstep(5.0, 30.0, vShore) * (1.0 - smoothstep(30.0, 80.0, vShore)) * smoothstep(0.62, 0.85, n) * 0.5;
      float edge = (1.0 - smoothstep(0.0, 4.5, abs(vShore - 2.0 - sin(uT * 0.8 + vWP.z * 0.03) * 2.5))) * smoothstep(0.2, 0.6, n);
      edge = max(edge, (1.0 - smoothstep(1.2, 3.6 + 1.2 * n, vShore)) * (0.55 + 0.45 * smoothstep(0.3, 0.7, n)));
      crestFoam *= renda; trail *= 0.25 + renda; surfFoam *= mix(renda, 1.0, smoothstep(0.75, 1.0, vSurf)); edge *= mix(renda, 1.0, smoothstep(0.55, 1.0, edge) * 0.7);
      float foam = clamp(crestFoam + surfFoam + trail + edge, 0.0, 1.0) * (1.0 - smoothstep(600.0, 1600.0, vDist)) * (1.0 - calmAt(vWP.xz) * 0.9);
      vec3 foamCol = uFoamCol * (0.45 + 0.75 * max(lightUp, 0.15) + 0.2 * (1.0 - uNight));
      col = mix(col, foamCol, foam * 0.92); a = max(a, foam * 0.94); a = clamp(a + dot(sunColor, vec3(0.33)) * min(spec, 1.0) * 0.5, 0.02, 1.0); a *= smoothstep(-0.02, 0.05, prof + foam);
      gl_FragColor = vec4(mix(col / max(a, 0.05), col, foam), a);
      if (!gl_FrontFacing) { // seen from below: bright Snell's window straight up, total internal reflection at grazing angles
        float up = clamp(-V.y, 0.0, 1.0);
        vec3 deepC = vec3(0.02, 0.16, 0.2) * (0.3 + 0.7 * max(lightUp, 0.1));
        vec3 skyC = vec3(0.55, 0.85, 0.95) * (0.35 + 1.1 * max(lightUp, 0.05)) * (1.0 - 0.8 * uNight);
        float win = smoothstep(0.62, 0.8, up);
        float rip = vnoise(vWP.xz * 0.6 + uT * 0.4) * 0.5 + vnoise(vWP.xz * 2.1 - uT * 0.6) * 0.5;
        vec3 c2 = mix(deepC * (0.8 + rip * 0.5), skyC * (0.75 + rip * 0.5), win);
        c2 = mix(c2, vec3(0.9), foam * 0.5 * win);
        gl_FragColor = vec4(c2, 1.0);
      }
      #include <tonemapping_fragment>
      #include <encodings_fragment>
      #include <fog_fragment>
    }`;

  function buildGrid() {
    const RINGS = 124, SEG = 150, R = 6500, pos = [], idx = [];
    pos.push(0, 0, 0);
    for (let i = 1; i <= RINGS; i++) {
      const r = R * Math.pow(i / RINGS, 2.7);
      for (let j = 0; j < SEG; j++) { const a = (j / SEG) * Math.PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); }
    }
    for (let j = 0; j < SEG; j++) idx.push(0, 1 + ((j + 1) % SEG), 1 + j);
    for (let i = 1; i < RINGS; i++) for (let j = 0; j < SEG; j++) {
      const a = 1 + (i - 1) * SEG + j, b = 1 + (i - 1) * SEG + ((j + 1) % SEG), c = 1 + i * SEG + j, d = 1 + i * SEG + ((j + 1) % SEG);
      idx.push(a, b, c, b, d, c);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    g.boundingSphere = new T.Sphere(new T.Vector3(), 1e7);
    return g;
  }

  let ocean = null, busy = false, nearW = true, chkT = 0;
  G.register({
    name: 'ocean', label: 'Agitando o mar…',
    init() {
      if (new URLSearchParams(location.search).get('oldwater')) return;
      const wu = G.water.material.uniforms;
      const uniforms = T.UniformsUtils.merge([T.UniformsLib.fog]);
      Object.assign(uniforms, {
        uT: G.U.time, uTide: { value: 0 }, uCenter: { value: new T.Vector3() }, uNight: G.U.night,
        uShoreF: { value: G.shoreField ? G.shoreField.tex : new T.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1) }, uShoreB: { value: G.shoreField ? new T.Vector3(G.shoreField.x0, G.shoreField.z0, G.shoreField.size) : new T.Vector3(-1e5, -1e5, 1) },
        textureMatrix: wu.textureMatrix, mirrorSampler: wu.mirrorSampler, normalSampler: wu.normalSampler,
        sunColor: wu.sunColor, sunDirection: wu.sunDirection, waterColor: wu.waterColor,
        uShallow: wu.uShallow || { value: new T.Color('#1f8a92') }, uFoamCol: wu.uFoamCol || { value: new T.Color('#ffffff') }, uWaterAmb: wu.uWaterAmb || { value: new T.Color(0.1, 0.1, 0.1) },
      });
      if (wu.uFogSunDir) { uniforms.uFogSunDir = wu.uFogSunDir; uniforms.uFogSunCol = wu.uFogSunCol; }
      uniforms.uR = G.Agua29.uR; uniforms.uRede = G.Agua29.uRede; uniforms.uRain = G.Agua29.uRain; const mat = new T.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag, fog: true, side: T.DoubleSide, transparent: true }); G.Agua29.mar = wu;
      ocean = new T.Mesh(buildGrid(), mat); ocean.renderOrder = -5; // first of the see-through things, right after the ground
      ocean.frustumCulled = false; ocean.receiveShadow = false;
      // the old flat water plane stays only as the reflection renderer
      G.water.visible = false;
      let mirN = 0; nearW = true;
      ocean.onBeforeRender = (r, s, c) => {
        if (busy) return; if (!nearW && mirN++ % 10) return; busy = true;
        ocean.visible = false; G.water.onBeforeRender(r, s, c); G.water.visible = false; ocean.visible = true;
        busy = false;
      };
      G.scene.add(ocean); G.ocean = ocean; G.surfPatched = true;
    },
    update(dt) {
      if (!ocean) return;
      // tide (maré): ±0.35 m over a 12-minute cycle, the waterline walks up and down the beach
      G.tide = 0.35 * Math.sin(G.U.time.value * 2 * Math.PI / 720); ocean.material.uniforms.uTide.value = G.tide;
      const c = G.camera.position;
      if (G.shoreDistAt && (chkT -= dt) < 0) { // no sea, river or lake within ~250 m of a camera near the ground: refresh the mirror image only now and then
        chkT = 0.35; nearW = c.y > 45 || G.shoreDistAt(c.x, c.z) > 0; for (let a = 0; a < 12 && !nearW; a++) for (const q of [40, 90, 160, 250]) if (G.shoreDistAt(c.x + Math.sin(a * 0.5236) * q, c.z + Math.cos(a * 0.5236) * q) > 0) { nearW = true; break; } }
      ocean.visible = nearW || c.y > 30;
      ocean.material.uniforms.uCenter.value.set(Math.round(c.x / 4) * 4, 0, Math.round(c.z / 4) * 4);
    },
  });
  // wave height at a point (for boats, jet skis, swimmers) — same math as the shader, swell only
  G.waveHeight = (x, z, t) => {
    let h = 0;
    for (const [dx, dz, L, A] of WAVES) { const l = Math.hypot(dx, dz), k = (2 * Math.PI) / L, c = Math.sqrt(9.81 / k); h += A * Math.sin(k * ((dx / l) * x + (dz / l) * z - c * t * 0.85)); }
    const shore = G.shoreDistAt ? G.shoreDistAt(x, z) - 7 : 1e4;
    return G.WL + (G.tide || 0) + h * G.smooth(12, 150, shore);
  };
})();

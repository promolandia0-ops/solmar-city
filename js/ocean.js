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
    uniform mat4 textureMatrix;
    varying vec3 vWP; varying vec4 vMirror; varying float vH; varying float vShore; varying float vSurf; varying float vDist; varying vec3 vN;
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
      vMirror = textureMatrix * vec4(wp0.x, ${G.WL.toFixed(2)}, wp0.z, 1.0);
      vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`;
  const frag = `${COMMON}
    uniform sampler2D mirrorSampler; uniform sampler2D normalSampler;
    uniform vec3 sunColor; uniform vec3 sunDirection; uniform vec3 waterColor; uniform vec3 uShallow; uniform vec3 uFoamCol; uniform vec3 uWaterAmb; uniform float uNight;
    varying vec3 vWP; varying vec4 vMirror; varying float vH; varying float vShore; varying float vSurf; varying float vDist; varying vec3 vN;
    #include <fog_pars_fragment>
    void main(){
      vec3 N = normalize(vN);
      float dfade = 1.0 - smoothstep(40.0, 1100.0, vDist);
      vec3 d1 = texture2D(normalSampler, vWP.xz / 13.0 + vec2(uT * 0.031, uT * 0.017)).rgb * 2.0 - 1.0;
      vec3 d2 = texture2D(normalSampler, vWP.xz / 41.0 - vec2(uT * 0.012, -uT * 0.024)).rgb * 2.0 - 1.0;
      vec3 d3 = texture2D(normalSampler, vWP.xz / 4.3 + vec2(-uT * 0.05, uT * 0.04)).rgb * 2.0 - 1.0;
      N = normalize(N + vec3(d1.x + d2.x * 0.8 + d3.x * 0.5 * dfade, 0.0, d1.y + d2.y * 0.8 + d3.y * 0.5 * dfade) * (0.13 + 0.12 * dfade));
      vec3 V = normalize(cameraPosition - vWP);
      float NV = max(dot(N, V), 0.0);
      float fres = 0.02 + 0.98 * pow(1.0 - NV, 5.0);
      // reflection (planar mirror), distorted by the surface
      vec2 muv = vMirror.xy / vMirror.w + N.xz * (0.035 + 0.03 * dfade);
      vec2 mo = vec2(0.007, 0.0012) * (1.0 + dfade); vec3 refl = (texture2D(mirrorSampler, muv).rgb * 2.0 + texture2D(mirrorSampler, muv + mo).rgb + texture2D(mirrorSampler, muv - mo).rgb + texture2D(mirrorSampler, muv + vec2(mo.x, -mo.y)).rgb) * 0.2; refl = min(refl, mix(vec3(40.0), vec3(0.1, 0.13, 0.2) + refl * 0.25, uNight));
      // water body: deep colour → turquoise shallows, lit by the sky
      float shallow = 1.0 - smoothstep(0.0, 190.0, vShore);
      vec3 body = mix(waterColor, uShallow, shallow * shallow * 0.9);
      float lightUp = max(sunDirection.y, 0.0);
      body = body * (0.55 + 0.9 * lightUp) + uWaterAmb * 0.25;
      // subsurface scattering: light through the crests when looking toward the sun
      vec3 Lf = normalize(vec3(sunDirection.x, 0.0, sunDirection.z) + 1e-4), Vf = normalize(vec3(-V.x, 0.0, -V.z) + 1e-4);
      float sss = pow(max(dot(Vf, Lf), 0.0), 3.0) * clamp(vH * 0.9 + 0.15, 0.0, 1.0) * (1.0 - fres);
      vec3 sssCol = mix(vec3(0.06, 0.42, 0.38), uShallow * 1.4, 0.5) * sunColor * 0.45 * sss * (1.0 - uNight * 0.8);
      vec3 col = mix(body + sssCol, refl, clamp(fres * 1.05, 0.0, 1.0));
      // sun glitter: tight hot core + wide sparkle lobe
      vec3 Hh = normalize(sunDirection + V);
      float nh = max(dot(N, Hh), 0.0);
      float spec = pow(nh, 1400.0) * 60.0 + pow(nh, 220.0) * 2.2 + pow(nh, 40.0) * 0.12;
      col += sunColor * spec * smoothstep(-0.05, 0.05, sunDirection.y + 0.2);
      // foam: wave crests out at sea, breaking surf bands and the shoreline
      float n = vnoise(vWP.xz * 0.45 + uT * 0.12) * 0.6 + vnoise(vWP.xz * 1.7 - uT * 0.2) * 0.4;
      float crestFoam = smoothstep(0.74, 1.05, vH) * smoothstep(0.55, 0.85, n) * 0.4;
      float surfFoam = smoothstep(0.35, 0.95, vSurf) * smoothstep(0.25, 0.65, n);
      float trail = (1.0 - smoothstep(0.0, 0.5, vSurf)) * smoothstep(5.0, 30.0, vShore) * (1.0 - smoothstep(30.0, 80.0, vShore)) * smoothstep(0.62, 0.85, n) * 0.5;
      float edge = (1.0 - smoothstep(0.0, 4.5, abs(vShore - 2.0 - sin(uT * 0.8 + vWP.z * 0.03) * 2.5))) * smoothstep(0.2, 0.6, n);
      edge = max(edge, (1.0 - smoothstep(1.2, 3.6 + 1.2 * n, vShore)) * (0.55 + 0.45 * smoothstep(0.3, 0.7, n)));
      float foam = clamp(crestFoam + surfFoam + trail + edge, 0.0, 1.0) * (1.0 - smoothstep(600.0, 1600.0, vDist)) * (1.0 - calmAt(vWP.xz) * 0.9);
      vec3 foamCol = uFoamCol * (0.45 + 0.75 * max(lightUp, 0.15) + 0.2 * (1.0 - uNight));
      col = mix(col, foamCol, foam * 0.92);
      gl_FragColor = vec4(col, 1.0);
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
      const mat = new T.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag, fog: true, side: T.DoubleSide });
      ocean = new T.Mesh(buildGrid(), mat);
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

// New realistic protagonists: skin with subsurface tint, wet eyes, strand-lit hair, cloth weave.
window.Personagem = (function () {
  const T = THREE, lin = (h) => new T.Color(h).convertSRGBToLinear(), tl = new T.TextureLoader();
  const tex = (u, srgb, rep) => new Promise((ok, no) => tl.load(u, (t) => { if (srgb) t.encoding = T.sRGBEncoding; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; ok(t); }, undefined, no));
  // --- skin: colour-dependent wrap of the diffuse term (light bleeds red into the shadow edge) + a soft second specular lobe
  const pele = (m, k) => { m.onBeforeCompile = (s) => {
    s.uniforms.uSSS = { value: new T.Vector3(...k) };
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
      uniform vec3 uSSS;
      void RE_Direct_Pele(const in IncidentLight L, const in GeometricContext g, const in PhysicalMaterial mt, inout ReflectedLight r){
        float d = dot(g.normal, L.direction); vec3 w = uSSS; vec3 df = clamp((vec3(d)+w)/((1.0+w)*(1.0+w)), 0.0, 1.0);
        r.directDiffuse += df * L.color * BRDF_Lambert(mt.diffuseColor);
        float nl = saturate(d); vec3 ir = nl * L.color;
        r.directSpecular += ir * (0.62*BRDF_GGX(L.direction, g.viewDir, g.normal, mt.specularColor, mt.specularF90, mt.roughness) + 0.22*BRDF_GGX(L.direction, g.viewDir, g.normal, mt.specularColor, mt.specularF90, max(0.12, mt.roughness*0.55)));
      }
      #undef RE_Direct
      #define RE_Direct RE_Direct_Pele`);
  }; return m; };
  // --- hair: Kajiya-Kay highlights along the strand
  const cabelo = (m, cor2) => { m.onBeforeCompile = (s) => {
    s.uniforms.uC2 = { value: cor2 };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec4 aux; varying vec3 vTg; varying float vAo;').replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
      vec3 tg = aux.xyz;
      #ifdef USE_SKINNING
        tg = (skinMatrix * vec4(tg, 0.0)).xyz;
      #endif
      vTg = normalMatrix * tg; vAo = aux.w;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 vTg; varying float vAo; uniform vec3 uC2; float fio = 0.5;').replace('#include <map_fragment>', `
      vec4 hx = texture2D(map, vUv); float vr = hx.r; fio = vr; diffuseColor.rgb *= (0.45 + 1.0*vr) * vAo; diffuseColor.a = hx.a;`).replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal); geometryNormal = normal;')
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
      void RE_Direct_Cab(const in IncidentLight L, const in GeometricContext g, const in PhysicalMaterial mt, inout ReflectedLight r){
        float d = dot(g.normal, L.direction); float df = clamp((d+0.45)/2.1, 0.0, 1.0); r.directDiffuse += df * L.color * BRDF_Lambert(mt.diffuseColor);
        vec3 t = normalize(normalize(vTg) + g.normal*(fio-0.6)*0.55), h = normalize(L.direction + g.viewDir); float a = dot(normalize(t + g.normal*0.10), h), b = dot(normalize(t - g.normal*0.14), h);
        float s1 = pow(sqrt(max(0.0, 1.0-a*a)), 110.0), s2 = pow(sqrt(max(0.0, 1.0-b*b)), 26.0), v = smoothstep(-0.25, 0.4, d) * vAo;
        r.directSpecular += L.color * v * (vec3(0.03)*s1 + uC2*0.16*s2);
      }
      #undef RE_Direct
      #define RE_Direct RE_Direct_Cab`);
  }; return m; };
  // --- cloth: knit bump + rim fuzz from the texture-space position
  let tri = null; const malha = () => { if (tri) return tri; const n = 128, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), d = x.createImageData(n, n); const H = (i, j) => { const u = (i / n) * 8 * Math.PI * 2, v = (j / n) * 8 * Math.PI * 2; return Math.sin(u) * 0.5 + Math.sin(v * 1 + Math.abs(Math.sin(u / 2)) * 2.4) * 0.6; }; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const dx = H(i + 1, j) - H(i - 1, j), dy = H(i, j + 1) - H(i, j - 1), o = (j * n + i) * 4, l = Math.hypot(dx, dy, 1); d.data[o] = 128 - (dx / l) * 127; d.data[o + 1] = 128 + (dy / l) * 127; d.data[o + 2] = 128 + 127 / l; d.data[o + 3] = 255; } x.putImageData(d, 0, 0); tri = new T.CanvasTexture(c); tri.wrapS = tri.wrapT = T.RepeatWrapping; tri.repeat.set(130, 130); tri.anisotropy = 8; return tri; };
  const LOOK = { moreno: { cab: '#2a211c', cab2: '#4a3424', camisa: '#dedad2', sss: [0.16, 0.07, 0.04], env: 0.55 }, branco: { cab: '#6b4d3a', cab2: '#8a6242', camisa: '#8793a0', sss: [0.16, 0.08, 0.055], env: 0.5 } };
  const script = (u) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = u; s.onload = () => { s.remove(); ok(); }; s.onerror = () => no(new Error('falta ' + u)); document.head.append(s); });
  async function carregar(k) { // data travels as a script, like every other model: works from file:// and inside the APK
    await script('models/novo_' + k + '.js'); const D = window.NOVO_DATA[k]; delete window.NOVO_DATA[k]; const h = D.h, bin = atob(D.b), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const b = u8.buffer, K = { float32: Float32Array, uint8: Uint8Array, int8: Int8Array, uint16: Uint16Array, uint32: Uint32Array }, L = LOOK[k];
    const [fa, fn, fr, ta, tn, aa, an, ol, cb, cl] = await Promise.all([tex(D.t.face_a, 1), tex(D.t.face_n), tex(D.t.face_r), tex(D.t.torso_a, 1), tex(D.t.torso_n), tex(D.t.arms_a, 1), tex(D.t.arms_n), tex(D.t.olho, 1), tex(D.t.cab), tex(D.t.calca, 1)]);
    for (const t of [fa, fn, fr, ta, tn, aa, an, ol, cb, cl]) t.flipY = false;
    const S = (o) => new T.MeshStandardMaterial(Object.assign({ metalness: 0, envMapIntensity: L.env }, o)), nv = (v) => new T.Vector2(v, v);
    const E = (m, t, e) => { m.emissiveMap = t; m.emissive.setRGB(e, e, e); return m; }; const M = { face: E(pele(S({ map: fa, normalMap: fn, roughnessMap: fr, normalScale: nv(k === 'branco' ? 1.7 : 1.25) }), L.sss), fa, 0.13), torso: E(pele(S({ map: ta, normalMap: tn, roughness: 0.62, normalScale: nv(0.8) }), L.sss), ta, 0.13), arms: E(pele(S({ map: aa, normalMap: an, roughness: 0.62, normalScale: nv(0.8) }), L.sss), aa, 0.13),
      boca: S({ color: lin('#3a1614'), roughness: 0.35 }), olho: E(S({ map: ol, roughness: 0.07, envMapIntensity: 0.7 }), ol, 0.22), cabelo: cabelo(S({ color: lin(L.cab), map: cb, roughness: 0.75, alphaTest: 0.36, side: T.DoubleSide, envMapIntensity: 0.35 }), lin(L.cab2)), cilios: S({ color: lin('#120c09'), roughness: 0.8, side: T.DoubleSide, envMapIntensity: 0.2 }),
      camisa: S({ color: lin(L.camisa), roughness: 0.92, normalMap: malha(), normalScale: nv(0.55), side: T.DoubleSide }), calca: S({ map: cl, roughness: 0.88, envMapIntensity: 0.6 }) };
    const meshes = h.parts.map((p) => { const g = new T.BufferGeometry(); for (const n in p.attr) { const [o, c, z, t, nz] = p.attr[n], a = new K[t](b, o, c); if (n === 'index') g.setIndex(new T.BufferAttribute(a, 1)); else g.setAttribute(n, new T.BufferAttribute(a, z, !!nz)); } return { name: p.name, geo: g, mat: M[p.name.replace(/\d$/, '')] }; });
    return { meshes, mats: M };
  }
  // dresses a loaded Rocketbox scene with the new body: same skeleton, so every animation of the game works on it
  async function vestir(scene, k) {
    const p = await carregar(k); let base = null; scene.traverse((m) => { if (m.isSkinnedMesh && !base) base = m; }); const par = base.parent, sombra = { camisa: 1, calca: 1, arms: 1, face: 1, cabelo: 1 };
    for (const q of p.meshes) { q.geo.computeBoundingSphere(); const s = new T.SkinnedMesh(q.geo, q.mat); s.name = 'novo_' + q.name; s.userData.nosol = true; s.bind(base.skeleton, base.bindMatrix); s.frustumCulled = false; s.castShadow = !!sombra[q.name]; s.receiveShadow = true; s.position.copy(base.position); s.quaternion.copy(base.quaternion); s.scale.copy(base.scale); par.add(s); }
    par.remove(base); return p;
  }
  // after a clone every part has its own copy of the skeleton: one is enough (one bone texture per frame)
  const umEsqueleto = (model) => { let k = null; model.traverse((m) => { if (m.isSkinnedMesh) { if (!k) k = m.skeleton; else if (m.skeleton !== k) { m.skeleton.dispose && m.skeleton.dispose(); m.skeleton = k; } } }); };
  return { carregar, vestir, umEsqueleto, LOOK };
})();

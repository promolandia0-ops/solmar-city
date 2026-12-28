// ============================================================================
// SOLMAR CITY — bodies.js (owner: lead)
// Realistic people: Microsoft Rocketbox avatars (MIT licence), converted to one
// skinned mesh + one atlas each, Mixamo bone names, metres, facing +Z. All men share
// one skeleton and all women another, so a body can be re-dressed at any time by
// swapping geometry + material (G.Bodies.dress(c, key)).
// ============================================================================
(function () {
  const G = window.G, T = G.T;
  const HEROES = [['branco', 'Theo'], ['moreno', 'Ravi']], NOVOS = { moreno: 'davi', branco: 'caio' }; // new bodies wear the skeleton of a Rocketbox one
  const SETS = {
    man: ['m01', 'm06', 'm08', 'm11', 'm16', 'davi', 'caio', 'kenji', 'neto', 'black', 'terno2'],
    woman: ['f01', 'f03', 'f05', 'f08', 'f12', 'f13', 'f17', 'fp1', 'fp2', 'ternof'],
    beachman: ['mpraia', 'mcorre', 'm16', 'm01', 'mpraia'], beachwoman: ['fpraia', 'fp1', 'f17', 'fpraia', 'f12'],
    gang: ['neto', 'black', 'davi', 'kenji', 'caio'], worker: ['obra1', 'obra2', 'obra3'],
    pm: ['pm1', 'pm2', 'pm3'], pmwoman: ['pmf'], prf: ['pm3'], civil: ['civil1'], swat: ['bope1', 'bope2'], army: ['eb1', 'eb3', 'eb2'], medic: ['samu'], runner: ['mcorre'],
  };
  const cache = {}, B = (G.Bodies = { HEROES, SETS, cache });
  let hero = 'branco'; try { hero = localStorage.getItem('solmar_hero') || 'branco'; } catch (e) {}
  if (!HEROES.some((h) => h[0] === hero)) hero = 'branco'; /* saves of the old characters go on with Theo */
  B.hero = hero;
  const isW = (k) => /^f|pmf/.test(k);
  // vertex clustering: merges vertices closer than `cell` m (separately per atlas region) → distant version of a mesh, same skeleton/texture
  B.decimate = (g, cell) => {
    const p = g.attributes.position, uv = g.attributes.uv, ix = g.index ? g.index.array : Uint32Array.from({ length: g.attributes.position.count }, (_, i) => i), rep = new Int32Array(p.count), map = new Map();
    for (let i = 0; i < p.count; i++) {
      const k = Math.round(p.getX(i) / cell) + ',' + Math.round(p.getY(i) / cell) + ',' + Math.round(p.getZ(i) / cell) + (uv ? ',' + Math.floor(uv.getX(i) * 6) + ',' + Math.floor(uv.getY(i) * 6) : '');
      const r = map.get(k); if (r === undefined) { map.set(k, i); rep[i] = i; } else rep[i] = r;
    }
    const out = []; for (let i = 0; i < ix.length; i += 3) { const a = rep[ix[i]], b = rep[ix[i + 1]], c = rep[ix[i + 2]]; if (a !== b && b !== c && a !== c) out.push(a, b, c); }
    const remap = new Map(), idx = new Uint16Array(out.length); for (let i = 0; i < out.length; i++) { let r = remap.get(out[i]); if (r === undefined) remap.set(out[i], (r = remap.size)); idx[i] = r; }
    const n = new T.BufferGeometry(); for (const name in g.attributes) { const A = g.attributes[name], z = A.itemSize, D = new A.array.constructor(remap.size * z); for (const [o, r] of remap) for (let q = 0; q < z; q++) D[r * z + q] = A.array[o * z + q]; n.setAttribute(name, new T.BufferAttribute(D, z, A.normalized)); }
    n.setIndex(new T.BufferAttribute(idx, 1)); n.computeBoundingSphere(); return n;
  };
  // people farther than ~18 m from the camera use the light version (called a few times per second from people.js)
  B.chars = [];
  B.lodAll = () => {
    const c0 = G.camera.position; for (let i = B.chars.length - 1; i >= 0; i--) { const c = B.chars[i]; if (!c.root.visible) continue; const e = c.body && cache['ped_' + c.body]; if (!e || !e.ready) continue;
      const q = c.root.position, d = Math.hypot(q.x - c0.x, q.y - c0.y, q.z - c0.z) * (G.camera.fov / 62), low = d > (c.low ? 16 : 19); if (low === !!c.low) continue; c.low = low; const g = low ? e.low || (e.low = B.decimate(e.geo, 0.034)) : e.geo; for (const m of c.meshes) if (m.isSkinnedMesh) m.geometry = g; }
  };
  // GPU-compressed atlas (ASTC 6x6 with mips: 1/9 of the memory and bandwidth). Falls back to the WebP inside the GLB.
  const astcOK = !!G.renderer.getContext().getExtension('WEBGL_compressed_texture_astc') && !/[?&]noastc/.test(location.search);
  const loadAstc = (id) => new Promise((res) => {
    if (!astcOK) return res(null); const url = 'models/' + id + '.astc', sc = document.createElement('script'); sc.src = url + '.js'; sc.onerror = () => res(null);
    sc.onload = () => { try { const bin = atob(window.GLB_DATA[url]), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); delete window.GLB_DATA[url]; sc.remove();
      const [w, h, n] = new Uint32Array(u.buffer, 0, 4), mips = []; let o = 16, a = w, b = h; for (let i = 0; i < n; i++) { const L = Math.ceil(a / 6) * Math.ceil(b / 6) * 16; mips.push({ data: u.subarray(o, o + L), width: a, height: b }); o += L; a = Math.max(1, a >> 1); b = Math.max(1, b >> 1); }
      const t = new T.CompressedTexture(mips, w, h, T.RGBA_ASTC_6x6_Format); t.encoding = T.sRGBEncoding; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.wrapS = t.wrapT = T.RepeatWrapping; t.flipY = false; t.needsUpdate = true; res(t); } catch (e) { console.warn('astc', id, e); res(null); } };
    document.head.appendChild(sc);
  });
  B.load = (key, hi) => {
    if (!hi && NOVOS[key]) key = NOVOS[key];
    const id = (hi ? 'hero_' : 'ped_') + key;
    if (NOVOS[key]) return cache[id] || (cache[id] = { p: G.loadGLB('models/ped_' + NOVOS[key] + '.glb').then(async (g) => { const e = cache[id]; g.scene.updateMatrixWorld(true); await window.Personagem.vestir(g.scene, key); e.scene = g.scene; g.scene.traverse((m) => { if (m.isSkinnedMesh && !e.geo) { e.geo = m.geometry; e.mat = m.material; } }); e.ready = true; return e; }) });
    return cache[id] || (cache[id] = { p: G.loadGLB('models/' + id + '.glb').catch(() => { if (id === 'ped_m01') throw new Error('no bodies'); console.warn('body missing: ' + id); return G.loadGLB('models/ped_' + (isW(key) ? 'f03' : hi ? key : 'm01') + '.glb').catch(() => G.loadGLB('models/ped_m01.glb')); }).then(async (g) => {
      const e = cache[id], ct = await loadAstc(id); e.scene = g.scene; g.scene.updateMatrixWorld(true);
      g.scene.traverse((m) => { if (m.isSkinnedMesh) { e.geo = m.geometry; e.mat = m.material; m.frustumCulled = false; m.castShadow = true; } });
      { const old = e.mat.map; if (ct && old) { e.mat.map = ct; old.dispose(); if (old.image && old.image.close) old.image.close(); } }
      e.mat.envMapIntensity = 1.1; e.mat.emissiveMap = e.mat.map; e.mat.emissive.set(0x4c4c4c); e.mat.roughness = 0.8; e.mat.side = T.FrontSide; e.mat.shadowSide = T.FrontSide; if (e.mat.map) e.mat.map.anisotropy = 4;
      if (/^eb/.test(key)) e.mat.color.set('#c3c98f').convertSRGBToLinear(); // Brazilian army green over the grey digital camo
      e.ready = true; if (!hi) e.low = B.decimate(e.geo, 0.034); return e;
    }) });
  };
  // everyone who can appear in the street at once; rarer uniforms are loaded when first needed
  B.loadStreet = () => Promise.all([...SETS.man, ...SETS.woman, ...SETS.beachman, ...SETS.beachwoman, ...SETS.pm, ...SETS.pmwoman].filter((k) => k !== hero).map((k) => B.load(k).p).concat(B.load(hero, true).p));
  B.keys = (set) => (SETS[set] || SETS.man).filter((k) => k !== hero);
  B.pick = (set, n) => { const l = B.keys(set); return l.length ? l[((n % l.length) + l.length) % l.length] : SETS[set][0]; };
  // white coats: the suit bodies with the dark cloth between knee and neck turned white
  const COAT = { medico: 'terno2', medica: 'ternof' };
  const coat = (e) => {
    if (e.coat) return e.coat; const a = e.geo.attributes.position, d = a.normalized ? { 2: 32767, 1: 127 }[a.array.BYTES_PER_ELEMENT] || 1 : 1, g = ['getX', 'getY', 'getZ'].map((f) => { let lo = 1e9, hi = -1e9; for (let i = 0; i < a.count; i++) { const v = a[f](i); if (v < lo) lo = v; if (v > hi) hi = v; } return [lo / d, hi / d]; });
    let ax = 0; for (let i = 1; i < 3; i++) if (g[i][1] - g[i][0] > g[ax][1] - g[ax][0]) ax = i; const [lo, hi] = g[ax], m = (e.coat = e.mat.clone()), was = e.mat.onBeforeCompile;
    m.emissiveMap = null; m.emissive.set(0x000000); m.onBeforeCompile = (sh, r) => { if (was) was(sh, r); sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vBH = (position.${'xyz'[ax]} - (${lo.toFixed(5)})) / ${(hi - lo).toFixed(5)};`).replace('#include <common>', '#include <common>\n varying float vBH;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n varying float vBH;').replace('#include <map_fragment>', `#include <map_fragment>
      { float mx = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), mn = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)); float k = smoothstep(0.30, 0.31, vBH) * (1.0 - smoothstep(0.845, 0.855, vBH)) * (1.0 - smoothstep(0.10, 0.2, mx - mn)) * (1.0 - smoothstep(0.16, 0.3, mx)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.65, 0.66) + mx * 1.6, k); }`); };
    m.customProgramCacheKey = () => 'coat' + ax + lo.toFixed(4) + hi.toFixed(4); return m;
  };
  B.dress = (c, key) => {
    if (c.body === key) return; c.body = key; const wc = COAT[key];
    const e = B.load(wc || key), put = () => { if (c.body !== key) return; for (const m of c.meshes) if (m.isSkinnedMesh) { m.geometry = c.low ? e.low || (e.low = B.decimate(e.geo, 0.034)) : e.geo; m.material = wc ? coat(e) : e.mat; } };
    if (e.ready) put(); else e.p.then(put);
  };
  B.isWoman = isW;

  // ---------------------------------------------------------------- dogs: procedural trot on the skeleton (rest orientation = world axes, facing +Z)
  const DOGS = [];
  B.loadDogs = async () => { B.dogG = await Promise.all(['beagle', 'pastor'].map((k) => G.loadGLB('models/dog_' + k + '.glb'))); };
  const leashM = new T.MeshStandardMaterial({ color: 0x7a1f1f, roughness: 0.7 }), LN = 9, leashI = []; for (let i = 0; i < LN - 1; i++) for (let j = 0; j < 3; j++) { const a = i * 3 + j, b = i * 3 + (j + 1) % 3; leashI.push(a, a + 3, b, b, a + 3, b + 3); }
  const leashGeo = () => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(LN * 9), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(LN * 9).fill(0.577), 3)); g.setIndex(leashI); return g; };
  B.makeDog = (i) => {
    const root = T.SkeletonUtils.clone(B.dogG[i % 2].scene), b = {};
    root.traverse((o) => { if (o.isBone) b[o.name] = o; if (o.isSkinnedMesh) { o.castShadow = true; o.frustumCulled = false; o.material.envMapIntensity = 0.6; } });
    root.rotation.order = 'YXZ'; root.visible = false; G.scene.add(root); G.noReflect.push(root);
    const leash = new T.Mesh(leashGeo(), leashM); leash.visible = false; leash.frustumCulled = false; G.scene.add(leash); G.noReflect.push(leash);
    const d = { root, b, leash, x: 0, z: 0, h: 0, ph: Math.random(), sp: 0, own: null, t: Math.random() * 9 }; DOGS.push(d); return d;
  };
  const _a = new T.Vector3(), _b = new T.Vector3(), UP = new T.Vector3(0, 1, 0);
  B.dogOff = (d) => { d.own = null; d.root.visible = d.leash.visible = false; };
  // walks beside its owner p ({x,z,h,c}); returns nothing
  B.dogUpdate = (d, dt, visible) => {
    const p = d.own; if (!p) return;
    const sh = Math.sin(p.h), ch = Math.cos(p.h), sniff = Math.sin(d.t * 0.7) * 0.25; d.t += dt;
    const tx = p.x - ch * 0.78 + sh * (0.6 + sniff), tz = p.z + sh * 0.78 + ch * (0.6 + sniff); // at his right hand, one step to the side and ahead
    const dx = tx - d.x, dz = tz - d.z, dl = Math.hypot(dx, dz);
    if (dl > 6) { d.x = tx; d.z = tz; d.h = p.h; }
    const want = dl < 0.12 ? 0 : Math.min(3.6, dl * 2.6); d.sp += (want - d.sp) * Math.min(1, dt * 6);
    if (dl > 0.1) d.h += G.angD(d.h, d.sp > 0.35 ? Math.atan2(dx, dz) : p.h) * Math.min(1, dt * 5);
    if (dl > 1e-3) { const k = Math.min(1, (d.sp * dt) / dl); d.x += dx * k; d.z += dz * k; }
    { const qx = d.x - p.x, qz = d.z - p.z, q = Math.hypot(qx, qz); if (q < 0.6 && q > 1e-3) { d.x = p.x + qx / q * 0.6; d.z = p.z + qz / q * 0.6; } if (visible) G.pushOut(d, 0.22, (d.y || G.ground(d.x, d.z)) + 0.15); }
    d.root.visible = d.leash.visible = visible; if (!visible) return;
    d.ph = (d.ph + (d.sp * dt) / 0.72) % 1; const w = G.clamp(d.sp / 1.1, 0, 1), a = d.ph * Math.PI * 2, B1 = d.b, s = Math.sin, y = (d.y = d.y == null || Math.abs(d.y - G.ground(d.x, d.z)) > 1.5 ? G.ground(d.x, d.z) : d.y + (G.ground(d.x, d.z) - d.y) * Math.min(1, dt * 12));
    const leg = (U, F, H, o, back) => { const q = s(a + o), l = Math.max(0, Math.cos(a + o)); if (B1[U]) B1[U].rotation.x = -q * 0.42 * w; if (B1[F]) B1[F].rotation.x = (back ? 1 : -1) * l * 0.5 * w; if (B1[H]) B1[H].rotation.x = l * 0.45 * w; };
    leg('LUpperArm', 'LForearm', 'LHand', 0, 0); leg('RThigh', 'RCalf', 'RFoot', 0.35, 1); leg('RUpperArm', 'RForearm', 'RHand', Math.PI, 0); leg('LThigh', 'LCalf', 'LFoot', Math.PI + 0.35, 1);
    if (B1.Tail) { B1.Tail.rotation.z = s(d.t * 11) * 0.32; if (B1.Tail1) B1.Tail1.rotation.z = s(d.t * 11 - 0.6) * 0.3; }
    if (B1.Neck1) { B1.Neck1.rotation.x = 0.12 + s(d.t * 0.9) * 0.18 + s(a * 2) * 0.03 * w; B1.Neck1.rotation.y = s(d.t * 0.5) * 0.25; }
    d.root.position.set(d.x, y + Math.abs(s(a)) * 0.012 * w, d.z); d.root.rotation.y = d.h; d.root.updateMatrixWorld(true);
    const hand = p.c && (p.c._rh || (p.c._rh = G.People.boneMap(p.c.model).RightHand || p.c.root)), nk = B1.Neck || d.root;
    if (hand) { hand.getWorldPosition(_a); nk.getWorldPosition(_b); _b.y += 0.05; const L = _a.distanceTo(_b), at = d.leash.geometry.attributes.position, A = at.array, sag = Math.sqrt(Math.max(0, 1.45 * 1.45 - L * L)) * 0.42, lx = _b.x - _a.x, lz = _b.z - _a.z, l = Math.hypot(lx, lz) || 1, r = 0.0075; d.leash.position.copy(_a); for (let i = 0; i < LN; i++) { const t = i / (LN - 1), px = lx * t, py = (_b.y - _a.y) * t - sag * 4 * t * (1 - t), pz = lz * t, gy = d.y + 0.03 - _a.y; for (let j = 0; j < 3; j++) { const e = j * 2.0944, c = Math.cos(e) * r, q = Math.sin(e) * r, k = (i * 3 + j) * 3; A[k] = px - lz / l * c; A[k + 1] = Math.max(gy, py + q); A[k + 2] = pz + lx / l * c; } } at.needsUpdate = true; }
  };
})();

# SOLMAR CITY — team contract

Open-world GTA-style game for a Samsung S24 Ultra (Snapdragon 8 Gen 3, ~3120x1440 screen,
DPR ~3). Plays in the phone browser (Chrome/Samsung Internet) as a hosted web page.
three.js r147 (global `THREE`, non-module, files in `lib/`). Everything lives in `/home/claude/game`.
No build step: plain scripts, loaded in this order by index.html:

lib/three.min.js, BufferGeometryUtils.js, Sky.js, Water.js, GLTFLoader.js, SkeletonUtils.js
js/core.js → visuals.js → city.js → props.js → vehicles.js → people.js → perf.js → game.js

## File ownership (only edit your own files; ask the lead for core changes)
| file | owner |
|---|---|
| core.js, game.js, city.js, vehicles.js, index.html | lead |
| people.js, perf.js | Agent 1 (performance + walking/animation + pedestrians) |
| visuals.js, props.js | Agent 2 (art direction: sunset, realism, landmarks, beach) |

If you need a change in a lead file, write it in your final report as an exact patch suggestion.
You MAY add new files (e.g. `js/people-extra.js`, `lib/EffectComposer.js`) but then also say
exactly which `<script>` line must be added to index.html and where.
three r147 examples (`examples/js/...`, global THREE.* versions) are available in
`/tmp/three-0.147.0.tgz` (npm tarball: `tar -xzf /tmp/three-0.147.0.tgz -C /tmp/three147` then
look in `/tmp/three147/package/examples/js/`). Copy what you need into `lib/`.

## Module pattern
Each file is an IIFE that registers itself:
```js
(function(){ const G=window.G, T=G.T;
  G.register({ name:'people', label:'Chamando os pedestres…',
    async init(progress){ ... },          // build meshes, load GLBs (progress(frac,'text') optional)
    update(dt, t){ ... },                 // every frame, before the render
    onTime(preset){ ... } });             // after time-of-day changes (preset = G.PRESETS[i])
})();
```
`G.render` may be set (visuals.js) to replace `renderer.render(scene,camera)` (e.g. post-processing).

## World layout (see core.js for exact functions)
- Units = meters. +y up. Ocean is to the EAST (+x). Sea level `G.WL = -0.6`.
- City grid: vertical roads at x = X0 + i*S (i=0..NX-1), horizontal roads at z = Z0 + j*S (j=0..NZ-1).
  X0=-700, Z0=-700, S=100, NX=12, NZ=15 → x∈[-700,400], z∈[-700,700]. Road width RW=16 (2 lanes, right-hand traffic, lane center 4 m from road center).
- Blocks between roads: sidewalk plate 84×84, top at y=G.CURB (0.25). Buildings only inside |local|<36. Sidewalk ring = 36..42 from block center.
  `G.blockCenter(i,j)`, `G.isSidewalk(x,z)`. `G.parkSet` (Set of "i,j") = park blocks (set by city.js).
- x=400 is the beach avenue ("Avenida Atlântica"). x 408..424 = calçadão (`G.PROM`). Sand from 424 to `G.coastX(z)` (~600-725), then sea.
- Pier `G.PIER` along z∈[-10,10], x 424→900, deck y=1.4, ramp 424..446, platform x720..900 z-42..42.
  Ferris wheel `G.FERRIS` at (820, deck, -24), radius 30, hub 34 m above deck, wheel plane = x-y (rotates around z).
- Lighthouse `G.LIGHTHOUSE` at (785,-880) on a rocky headland (terrain already has the rock).
- Hills/mountains outside the city (west and north/south).

## Height + collision API (core.js)
- `G.terrain(x,z)` natural ground. `G.smoothGround(x,z)` = terrain + registered providers.
- `G.heightFns.push(fn)` – fn(x,z) returns walkable surface height or -Infinity (pier deck, ramps…).
- `G.ground(x,z)` = smoothGround + 0.25 curb on sidewalks. Use it to place things/people.
- `G.isDeepWater(x,z,depth=1.3)`.
- `G.addCol(x0,x1,z0,z1,h=1e3,cam=true,y0=-50)` add an AABB collider (cam=false → camera ignores it).
- `G.pushOut(o,r,y)` push circle {x,z} radius r out of colliders, returns hit normal or null.
- `G.rayCols(...)` camera ray test.

## Conventions
- Heading `h`: forward = (sin h, 0, cos h). Right = (-cos h, 0, sin h). A model whose front is +z
  gets `object.rotation.y = h`.
- Seeded random: `G.R()`, `G.pick(arr)`. Noise: `G.noise`, `G.fbm`. Helpers: `G.clamp, G.lerp, G.smooth, G.angD(a,b)`, `G.cv(w,h)` canvas, `G.tex(canvas,rx,ry)`, `G.merge(geos)`, `G.colorize(geo,hex)`.
- Shared uniforms: `G.U.night.value` (0 day … 1 night), `G.U.time.value`. Night lights/windows should use them.
- Lights: `G.sun` (DirectionalLight, shadows follow `G.focus`), `G.hemi`. Sky `G.sky` (three Sky), water `G.water` (three Water, planar reflection). `G.updateEnv()` re-bakes PMREM env from the sky.
- Time presets: `G.PRESETS` (array), `G.applyTime(i)`. visuals.js may replace/extend PRESETS and applyTime but must keep the same names + call `m.onTime(p)` for every module.
- Sound: `G.sfx.play(name)` names: coin crash thud splash land door step nitro stunt; `G.sfx.engine(on,rpm0to1,load0to1,kind)`; `G.sfx.horn(on)`.
- `G.toast(text,sec)`, `G.addMoney(n,label)`, `G.shake(amount)`.
- `G.qi` quality index (0 Equilibrado, 1 Ultra, 2 Máximo), `G.QUAL[G.qi]`. `G.dynScale` (dynamic resolution factor, never below `G.minScale`=0.75), `G.setPR()` applies it. `G.frameMs` smoothed frame time.
- Camera: `G.cam` {yaw,pitch,…}. Game camera is third person, driven by game.js.

## Player + vehicles interfaces
people.js MUST define `G.Player`:
```
G.Player = { x,y,z,h, swim:false, vehicle:null,
  enterVehicle(v){ hide body; this.vehicle=v },
  exitVehicle({x,z,h,swim}){ show body at that spot; this.vehicle=null } }
```
and move it every frame in its update() using `G.inp` (read-only):
`inp.mx, inp.my` (-1..1, my>0 = forward, camera-relative using `G.cam.yaw`: forward = (sin yaw, cos yaw)),
`inp.run`, `inp.jump` (booleans). While `G.Player.vehicle` is set, the player follows the vehicle
(vehicles.js drives it). Pedestrians go in `G.peds` = [{x,z,…, hit(vx,vz)}] so vehicles can knock them over.

vehicles.js (lead) defines `G.Veh = { list, nearest(x,z,r), enter(v), exit(v)->{x,z,h,swim} }`.
Vehicle objects: `{kind:'car'|'jet', x,y,z,h, vf (forward m/s), mode:'traffic'|'parked'|'player', g (THREE.Group)}`.

## Testing (mandatory — look at your work)
`node /home/claude/tools/shot.js OUT.png "x,y,z,tx,ty,tz[,fov]" TIME Q W H [extra-query]`
- renders the real game in headless Chrome (software WebGL — slow, ~15-60 s; real phone GPU is MUCH faster),
  fixed camera at x,y,z looking at tx,ty,tz. TIME 0=Dia 1=Pôr do sol 2=Noite. Q quality 0-2.
- prints draw calls / triangles and console errors. Then Read the PNG to look at it.
- shot "play" instead of coordinates = normal gameplay camera behind the player.
- Put your screenshots in /home/claude/shots/<yourname>/.
Fix every console error you cause. Keep draw calls sane (instancing/merging): target < 600 draw calls in a
busy view at Ultra; the phone must hold 60 fps at Ultra with dynamic resolution as the safety net.

## Updates (round 2 — read carefully)
- The host can't serve .glb. Every model exists as models/NAME.glb.js; `G.loadGLB('models/NAME.glb')` loads it transparently (harness too). Never add <script> tags for models.
- js/people.js currently holds a QUICK PLACEHOLDER written by the lead (Soldier player + 18 peds). Agent 1 owns it and rewrites it.
- `G.Veh.pushOut(o, r)` pushes a circle {x,z} out of every vehicle's oriented box, returns the vehicle or null. Use it for the player and peds.
- Owner feedback on build 1: "walks through cars", "no button to enter/drive", "push forward → character runs backwards" (Soldier mesh faces -Z), "not realistic", "sand/sea washed out at sunset". He wants maximum quality; spend effort freely.
- Publish target: the host serves only web file types (.js .json .png .jpg .webp .mp3 .wav .ogg .mp4 ...), max 32 MiB per file, 64 MiB per publish call.

## Quality bar
The owner (Jaime) wants "GTA 6 level". No blocky Roblox people, no 480p, no low-effort placeholders.
Realistic proportions, materials (roughness/metalness/env reflections), golden-hour light, detail.

## Lead TODO (for the 06:01 session)
- Instanced vehicles (all cars in ~5 draw calls) + dense traffic pooled around the player (40-60 cars within 250 m, respawn ahead out of view).
- G.noReflect: hide listed objects during the water mirror pass (core.js water.onBeforeRender wrapper); mirror res 512 at Ultra.
- Dynamic resolution fallback in game.js unless G.perfOwned.
- Owner bugs: travel to pier landed in water and camera went first-person (pier not built yet; freeSpot now avoids deep water on foot); lighthouse missing (Agent 2 builds it).
- Owner wants the map packed with NPCs and cars, no stutter.

## Round 3 (combat, carjack, SAMU, phone) — current module map
Load order now: core, visuals, ocean, city, serra, props, vehicles, people, voices, health, police, weather, game (+ new files from agents).
- js/health.js (lead): `G.Health` {hp, armor, damage(n, src), heal(n), giveArmor(n), dead}. Death currently shows "VOCÊ MORREU" and respawns at `G.HOSPITAL`; the SAMU agent replaces that death flow.
- js/police.js (lead, Combat agent may now edit it): wanted level (`G.crime(n)`), chasing cruisers (`v.cop`, mode 'police', `G.policeDrive`). `G.clearWanted` should exist (add if missing).
- js/vehicles.js (lead): `G.Veh` {list, nearest, enter, exit, pushOut, _make(x,z,h,mode,color), _placeTraffic, _placeParked, recolor}. Vehicle modes: 'player' | 'traffic' | 'parked' | 'police' | 'npc' (npc: `v.ai = (v,dt)=>[throttle, steer, handbrake, nitro]`, physics applies it).
  Car geometry: length ~4.7 m, driver door on the LEFT side (local -x… left = (cos h, -sin h)), seat ~0.6 m up. `G.lastCar` = last car the player entered.
- game.js: `G.onAct()` hook (return true to consume the ENTRAR/SAIR button). `G.travel(x,z)`. `G.toast`, `G.shake`, `G.sfx`, `G.AC` / `G.sfxOut` (Web Audio, null until PLAY).
- js/people.js (owned by Agente Praia Viva right now): `G.People = { makeChar, CLIPS, locomote, playPose, startFall, updateFall, carPush, drawAtlas, ... }` to spawn extra skinned humans. Coordinate: only Praia Viva edits people.js; if you need more exposed, add it in YOUR file (e.g. wrap functions) or ask the lead.
- Audio files ready in /home/claude/game/audio: cop1.mp3 "Polícia! Desce do carro agora! Mão na cabeça!", cop2.mp3 "Cidadão, eu não vou falar de novo!", cop3.mp3 "Cidadão, eu não vou repetir! Se rende!", cop4.mp3 "Três... dois... um... Abram fogo!", med1.mp3 "Caramba, ele não tá resistindo! Vamos, vamos!", med2.mp3 "Senhor! Senhor, levante! Fica comigo!", med3.mp3 "Graças a Deus! Se cuida, hein, rapaz." (load with fetch + G.AC.decodeAudioData, subtitles on screen).
- The game also ships as an Android APK (WebView serving the same files from https://appassets.androidplatform.net/): fetch() of relative paths works; no other network assumptions.

## Round 4 — big map (lead), 21/12
- js/world.js: 6×6 km island. `G.World` = { bounds, zones[{id,name,x0,x1,z0,z1,kind,h}], zone[id], roads[{name,type hwy|road|dirt,P[[x,z]] every 12 m,g[],wet[],w}], rails, rivers, mountain, keys (islands), swamp, swampW(x,z), tiles, prefetch(x,z), setGroundMaterial(m) }.
  `G.terrain` now includes roads/rail cuts; `G.baseTerrain` = natural terrain; `G.landSD(x,z)` (>0 land, metres from coast); `G.roadAt(x,z)`, `G.railAt(x,z)`; bridge decks are in G.heightFns. Terrain = streamed 500 m tiles, 3 LODs. `G.groundMesh` is now a Group.
- js/rail.js: railway + tunnel + 3 stations + push-pull train (`G.Train`, ride with ENTRAR NO TREM / DESCER).
- js/gps.js: `G.GPS.set(x,z)`, `.clear()`, route drawn on mini/big map, 3D beacon. Big map has MARCAR ROTA / LIMPAR ROTA.
- js/underwater.js: underwater view, fish spawned only while swimming, procedural swim pose, diving (MERGULHAR) + air bar.
- js/energy.js: stamina (`G.canRun`, `G.runMul`), shop menus (food/drinks/alcohol/cigarette/energy) at `G.World.shops` types bar|conv|lanche|gas and `G.World.drinkSpots`; drunk effect.
- game.js: `G.mapHooks.push(fn(ctx,X,Z,k))` to draw static things on the map image; `G.actLabel = 'TEXT'` (set every frame) shows the action button with that label — pair it with a chained `G.onAct` hook; `G.camOverride(dt)` (return true to own the camera); sky-cam travel (`G.travel`) for trips > 350 m.
- Testing: ALWAYS `/home/claude/tools/run1.sh <script.js> args…` (global lock, one Chrome at a time).

## Clima: 24 h cycle, weather, wind (Agente Clima — visuals.js + weather.js)
- **Time of day is continuous now.** `G.hour` (0..24, float), `G.timeScale` (game hours per real second, default 1/60 → 1 game day = 24 real min; 0 in `?shot=` mode unless `&cycle=1`), `G.setHour(h)`, `G.hourStr()` → "18:42". `G.applyTime(k)` still exists and JUMPS to preset k's hour (Dia 12:30, Pôr do sol 17:33, Noite 22:00, Amanhecer 06:27). `G.timeIdx` = current period (updated automatically). URL: `&hour=17.2`, `&timescale=10` (×10 speed).
- `onTime(p)` is now called with a BLENDED preset object (`G.dayState`) every ~0.5 s or whenever `p.night` changes by >0.012 — keep onTime cheap (set uniforms/colors only). `p.night` ramps smoothly 0→1 at dusk, `p.n` = name of the dominant preset, `p.elev` = sun elevation (deg). Prefer `G.U.night.value` in shaders (it also rises a bit in storms).
- Sun rises in the WEST behind the hills (~06:00), sets over the SEA in the east (~18:00); moon rises over the sea ~18:20. `G.sunDir` = real sun direction (can be below the horizon), `G.lightDir` = sun or moon (shadow light, y ≥ 0.1).
- **Wind**: `G.wind = { dir: THREE.Vector2 (unit, x/z), strength (m/s, ~3 calm … 14 storm), gust (m/s, extra), phase, offset, uniform }`.
  `G.wind.uniform.value` is a `THREE.Vector4(dirX, dirZ, strength01, phase)` updated every frame — share the SAME object in your material: `mat.uniforms.uWind = G.wind.uniform` (or in onBeforeCompile `sh.uniforms.uWind = G.wind.uniform`), don't clone it. Vegetation sway example: `float s = sin(uWind.w * 1.7 + worldPos.x * 0.15) * uWind.z; pos.xz += uWind.xy * s * heightFactor * 0.6;` (w = phase, grows faster when windy).
- **Weather**: `G.WK = { cov, dark, rain, wet, storm, flash, bolt }` (0..1, read-only for others). `G.Weather.set(k)` (0 Sol, 1 Nublado, 2 Chuva, 3 Tempestade), `G.Weather.index`, `G.weatherName`. Changes randomly every 4–11 min. URL `&weather=chuva|nublado|tempestade|sol`.
- Every MeshStandard/Physical material automatically gets moving cloud shadows on the sun light, wet darker surfaces and puddles with rain ripples (global shader chunks in visuals.js; uniforms `uWX/uWY/uCSun`). Nothing to do on your side; custom ShaderMaterials are unaffected.
- lib/three.min.js is patched: render targets use 24-bit depth (stock r147 uses 16-bit, which made far water/roads show stripes).

## Round 5 (22/12)
- js/bodies.js: Rocketbox people (MIT, licence text in LICENCAS.txt). makeChar(kind, variant, {set|body}); G.Bodies.dress(c, key). Old RPM/Michelle atlases, drawAtlas and the 420-agent crowd are gone. Peds: max 16, groups/dogs in people.js.
- js/cargeo.js: 3 car shapes in one instanced mesh (aType). Non-instanced copies: G.CarGeo.of(type, part).

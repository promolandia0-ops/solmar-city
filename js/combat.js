// ============================================================================
// SOLMAR CITY — combat.js (owner: Agente Combate)
// Weapons, player shooting, NPC gunfire, effects, gun shop, body armour.
//  * 19 weapons in 8 classes (invented names) with procedural 3D models held in the character's hands
//    (two-bone IK on the skinned skeleton: aim / low-ready / hold / reload / swing / hands-up).
//  * Hitscan: ray from the camera through the crosshair, then from the muzzle to that point (walls block).
//    Grenade + molotov (hold = arc preview, release = throw), rocket launcher (projectile).
//  * Mobile battle-royale controls: ATIRAR (press = gun up + shoulder camera, drag = aim, hold = auto fire),
//    second fire button on the left (G.CFG.lfire), MIRA toggles ADS / scope, reload button with ring,
//    weapon chip = swap the last two weapons. Aim assist (G.CFG.aim 0/1/2): friction, magnetism, bullet cone.
//    Desktop: right mouse = aim, left click = fire, R reload, wheel = next, Tab/Q/1-8 inventory (inventory.js).
//  * Colete (armour) pickups around the map, the player visibly wears the vest.
//  * Gun shops: "Loja de Armas — Solmar Tático" (walk in) and every G.World.shops of type 'gun' (action button).
// API: G.Combat = { W, makeGun, pose, rig, shot, npcFire, sound, give, owned, ... }
// Load order: after health.js, BEFORE police.js (police uses G.Combat for officers).
// ============================================================================
(function () {
  const G = window.G, T = G.T;
  const QS = new URLSearchParams(location.search);
  const TEST = QS.get('combattest');
  const UP = new T.Vector3(0, 1, 0);

  // ------------------------------------------------------------------ weapons
  // hold: pistol | rifle | melee | throw. dmg per bullet (per pellet). rate = shots/s. spread = half-angle aiming (rad),
  // hip = half-angle from the hip. ads = field of view while aiming (deg), zoom = scope field of view. rx = sideways recoil share.
  const W = {
    punho: { name: 'Soco', hold: 'melee', melee: true, dmg: 14, rate: 2.4, reach: 1.5, price: 0 },
    faca: { name: 'Faca Piranha', hold: 'melee', melee: true, dmg: 45, rate: 1.9, reach: 1.7, price: 150 },
    taco: { name: 'Taco de Madeira', hold: 'melee', melee: true, dmg: 34, rate: 1.3, reach: 2.0, price: 120 },
    glock: { name: 'Pistola Brisa 9', cal: '9 mm', hold: 'pistol', dmg: 26, rate: 5.5, mag: 17, spread: 0.006, hip: 0.014, ads: 46, rx: 0.2, recoil: 0.02, range: 90, reload: 1.2, price: 1200, ammo: 34, ammoPrice: 60, muzzle: 0.17, snd: [2300, 1700, 150, 0.85, 0.9] },
    pesada: { name: 'Pistola Trovão .45', cal: '.45', hold: 'pistol', dmg: 44, rate: 3.4, mag: 9, spread: 0.007, hip: 0.017, ads: 45, rx: 0.25, recoil: 0.042, range: 95, reload: 1.4, price: 2600, ammo: 27, ammoPrice: 90, muzzle: 0.2, snd: [1850, 1450, 120, 1.05, 1.05] },
    taurus: { name: 'Revólver Coral .357', cal: '.357', hold: 'pistol', dmg: 66, rate: 1.8, mag: 6, spread: 0.005, hip: 0.018, ads: 44, rx: 0.2, recoil: 0.06, range: 110, reload: 1.9, price: 1900, ammo: 18, ammoPrice: 80, muzzle: 0.26, snd: [1600, 1250, 105, 1.35, 1.15] },
    uzi: { name: 'Micro SMG Vespa', cal: '9 mm', hold: 'pistol', auto: true, dmg: 16, rate: 13, mag: 32, spread: 0.016, hip: 0.026, ads: 48, rx: 0.6, recoil: 0.011, range: 60, reload: 1.5, price: 3500, ammo: 96, ammoPrice: 120, muzzle: 0.22, snd: [2700, 1900, 170, 0.6, 0.75] },
    smg: { name: 'SMG Marimbondo', cal: '9 mm', hold: 'rifle', auto: true, dmg: 20, rate: 11, mag: 30, spread: 0.009, hip: 0.02, ads: 45, rx: 0.4, recoil: 0.012, range: 85, reload: 1.7, price: 5200, ammo: 90, ammoPrice: 130, muzzle: 0.42, snd: [2450, 1800, 150, 0.7, 0.8] },
    boito: { name: 'Escopeta Boiadeira 12', cal: 'cal. 12', hold: 'rifle', pellets: 9, dmg: 13, rate: 1.25, mag: 6, spread: 0.042, hip: 0.055, ads: 48, rx: 0.2, recoil: 0.085, range: 40, reload: 2.4, price: 4200, ammo: 18, ammoPrice: 110, muzzle: 0.68, snd: [1100, 850, 75, 1.6, 1.25] },
    auto12: { name: 'Escopeta Sucuri Auto', cal: 'cal. 12', hold: 'rifle', auto: true, pellets: 8, dmg: 10, rate: 3.6, mag: 10, spread: 0.05, hip: 0.062, ads: 48, rx: 0.35, recoil: 0.05, range: 34, reload: 2.6, price: 11500, ammo: 30, ammoPrice: 210, muzzle: 0.6, snd: [1200, 950, 82, 1.35, 1.15] },
    ak47: { name: 'Fuzil Jacaré 7.62', cal: '7.62', hold: 'rifle', auto: true, dmg: 32, rate: 9.5, mag: 30, spread: 0.007, hip: 0.021, ads: 42, rx: 0.4, recoil: 0.021, range: 160, reload: 2.1, price: 7500, ammo: 90, ammoPrice: 180, muzzle: 0.66, snd: [1750, 1400, 100, 1.1, 1.0] },
    carabina: { name: 'Carabina Gavião', cal: '5.56', hold: 'rifle', auto: true, dmg: 27, rate: 12, mag: 30, spread: 0.005, hip: 0.018, ads: 40, rx: 0.3, recoil: 0.015, range: 190, reload: 1.9, price: 8900, ammo: 90, ammoPrice: 190, muzzle: 0.64, snd: [2100, 1600, 118, 0.95, 0.95] },
    parafal: { name: 'Fuzil Onça Pesado', cal: '7.62', hold: 'rifle', auto: true, dmg: 43, rate: 7.5, mag: 20, spread: 0.005, hip: 0.022, ads: 38, rx: 0.35, recoil: 0.03, range: 220, reload: 2.3, price: 9800, ammo: 60, ammoPrice: 220, muzzle: 0.74, snd: [1500, 1200, 88, 1.3, 1.12] },
    sniper: { name: 'Precisão Carcará .308', cal: '.308', hold: 'rifle', scope: true, zoom: 13, dmg: 160, rate: 0.85, mag: 5, spread: 0.0004, hip: 0.03, ads: 13, rx: 0.1, recoil: 0.06, range: 450, reload: 2.5, price: 15000, ammo: 15, ammoPrice: 260, muzzle: 0.86, snd: [1300, 1000, 68, 1.9, 1.35] },
    sniper2: { name: 'Precisão Harpia .50', cal: '.50', hold: 'rifle', scope: true, zoom: 9, dmg: 320, rate: 0.6, mag: 5, spread: 0.0003, hip: 0.036, ads: 9, rx: 0.15, recoil: 0.1, range: 700, reload: 3.1, price: 32000, ammo: 10, ammoPrice: 480, muzzle: 1.02, snd: [950, 780, 52, 2.4, 1.5] },
    m60: { name: 'Metralhadora Tamanduá', cal: '7.62', hold: 'rifle', heavy: true, auto: true, dmg: 38, rate: 10, mag: 100, spread: 0.011, hip: 0.028, ads: 46, rx: 0.5, recoil: 0.018, range: 180, reload: 4.0, price: 22000, ammo: 200, ammoPrice: 450, muzzle: 0.82, snd: [1450, 1150, 85, 1.25, 1.2] },
    lanca: { name: 'Lança-foguetes Tromba', cal: '84 mm', hold: 'rifle', heavy: true, rocket: true, dmg: 200, rate: 0.7, mag: 1, spread: 0.002, hip: 0.012, ads: 40, rx: 0.1, recoil: 0.07, range: 300, reload: 2.8, price: 38000, ammo: 3, ammoPrice: 1500, muzzle: 0.7, snd: [600, 500, 60, 2.2, 1.1] },
    granada: { name: 'Granada', hold: 'throw', throwable: true, dmg: 180, rate: 1.1, mag: 1, range: 30, price: 900, ammo: 3, ammoPrice: 900, noReload: true },
    molotov: { name: 'Coquetel Molotov', hold: 'throw', throwable: true, fire: true, dmg: 90, rate: 1.1, mag: 1, range: 30, price: 500, ammo: 3, ammoPrice: 500, noReload: true },
  };
  const ORDER = Object.keys(W);
  // inventory wheel: 8 classes
  const CATS = [
    { n: 'CORPO A CORPO', ids: ['punho', 'faca', 'taco'] }, { n: 'PISTOLAS', ids: ['glock', 'pesada', 'taurus'] }, { n: 'SUBMETRALHADORAS', ids: ['uzi', 'smg'] },
    { n: 'ESCOPETAS', ids: ['boito', 'auto12'] }, { n: 'FUZIS', ids: ['ak47', 'carabina', 'parafal'] }, { n: 'PRECISÃO', ids: ['sniper', 'sniper2'] },
    { n: 'PESADAS', ids: ['m60', 'lanca'] }, { n: 'EXPLOSIVOS', ids: ['granada', 'molotov'] },
  ];
  const catOf = (id) => CATS.findIndex((c) => c.ids.includes(id));
  // reload animation style per weapon
  const RSTYLE = (id) => (id === 'taurus' ? 'revolver' : W[id].hold === 'pistol' ? 'pistol' : id === 'boito' ? 'shotgun' : W[id].scope ? 'bolt' : W[id].heavy ? 'belt' : 'rifle');
  for (const k in W) W[k].id = k;

  // ------------------------------------------------------------------ procedural gun models
  // Barrel along +Z, top +Y, origin at the grip (where the right hand holds it).
  const gunMat = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.42, envMapIntensity: 1.1 });
  function gunGeo(id) {
    const P = [];
    const box = (w, h, d, x, y, z, c, rx = 0, ry = 0) => { const g = new T.BoxGeometry(w, h, d); if (rx) g.rotateX(-rx); /* + = the lower end leans forward */ if (ry) g.rotateY(ry); g.translate(x, y, z); P.push(G.colorize(g, c)); };
    const cyl = (r, len, x, y, z, c, seg = 10, r2 = r) => { const g = new T.CylinderGeometry(r2, r, len, seg); g.rotateX(Math.PI / 2); g.translate(x, y, z); P.push(G.colorize(g, c)); };
    const cylY = (r, len, x, y, z, c, seg = 10) => { const g = new T.CylinderGeometry(r, r, len, seg); g.translate(x, y, z); P.push(G.colorize(g, c)); };
    const BLK = '#1d1e20', POLY = '#232427', STEEL = '#3a3c40', BRIGHT = '#b9bcc1', WOOD = '#7a4521', WOOD2 = '#5c3418';
    if (id === 'glock') {
      box(0.03, 0.034, 0.195, 0, 0.034, 0.055, POLY); // slide
      box(0.031, 0.008, 0.17, 0, 0.053, 0.055, '#2c2d30');
      box(0.027, 0.022, 0.17, 0, 0.008, 0.05, BLK); // frame
      box(0.027, 0.115, 0.046, 0, -0.05, -0.008, BLK, -0.28); // grip (raked)
      box(0.026, 0.012, 0.05, 0, -0.108, -0.024, '#151515', -0.28); // mag base
      box(0.005, 0.03, 0.045, 0, -0.012, 0.045, BLK); // trigger guard front
      box(0.024, 0.006, 0.05, 0, -0.026, 0.035, BLK);
      box(0.004, 0.016, 0.006, 0, -0.008, 0.035, '#444');
      cyl(0.0065, 0.012, 0, 0.034, 0.155, '#0c0c0c');
      box(0.006, 0.008, 0.008, 0, 0.056, 0.145, '#ddd'); box(0.02, 0.009, 0.008, 0, 0.056, -0.035, '#222');
    } else if (id === 'taurus') {
      cyl(0.011, 0.2, 0, 0.042, 0.15, BRIGHT, 12); box(0.016, 0.02, 0.19, 0, 0.026, 0.145, BRIGHT); // barrel + under-lug
      box(0.007, 0.014, 0.01, 0, 0.058, 0.24, BRIGHT); // front sight
      cyl(0.022, 0.048, 0, 0.032, 0.03, '#a7aaae', 6); // cylinder (fluted look via 6 sides)
      box(0.024, 0.05, 0.07, 0, 0.032, 0.02, BRIGHT); // frame
      box(0.03, 0.11, 0.042, 0, -0.04, -0.03, '#24170f', -0.42); // rubber grip
      box(0.006, 0.026, 0.018, 0, 0.063, -0.012, '#888', -0.6); // hammer
      box(0.004, 0.025, 0.04, 0, -0.005, 0.02, BRIGHT);
    } else if (id === 'uzi') {
      box(0.048, 0.07, 0.25, 0, 0.035, 0.05, '#2a2b2d'); // receiver
      box(0.044, 0.012, 0.22, 0, 0.074, 0.05, '#1c1c1c'); // top cover
      box(0.036, 0.11, 0.045, 0, -0.05, 0.0, BLK, -0.08); // grip
      box(0.026, 0.1, 0.034, 0, -0.15, 0.002, '#191919'); // mag through the grip
      cyl(0.011, 0.05, 0, 0.035, 0.195, '#111', 10); // barrel nut/stub
      box(0.03, 0.03, 0.03, 0, -0.01, 0.15, BLK); // front grip nub
      box(0.012, 0.012, 0.02, 0.026, 0.07, 0.11, '#555'); // charging knob
      box(0.006, 0.01, 0.2, 0.02, 0.03, -0.17, '#333'); box(0.006, 0.01, 0.2, -0.02, 0.03, -0.17, '#333'); box(0.045, 0.05, 0.01, 0, 0.025, -0.27, '#333'); // folding stock
    } else if (id === 'pesada') { // big squared slide, exposed barrel tip, wood grips
      box(0.036, 0.042, 0.22, 0, 0.038, 0.06, '#8d9095'); box(0.037, 0.01, 0.2, 0, 0.062, 0.06, '#74777c');
      for (let i = 0; i < 4; i++) box(0.0375, 0.03, 0.004, 0, 0.038, -0.03 + i * 0.01, '#4a4c50');
      box(0.031, 0.026, 0.2, 0, 0.006, 0.055, '#2a2b2e'); box(0.026, 0.12, 0.05, 0, -0.055, -0.012, '#26272a', -0.25); box(0.034, 0.085, 0.036, 0, -0.052, -0.01, WOOD, -0.25);
      box(0.028, 0.014, 0.055, 0, -0.118, -0.028, '#111', -0.25); box(0.005, 0.03, 0.05, 0, -0.012, 0.05, '#2a2b2e'); box(0.024, 0.006, 0.055, 0, -0.027, 0.04, '#2a2b2e');
      cyl(0.009, 0.02, 0, 0.038, 0.18, '#0c0c0c'); box(0.007, 0.01, 0.01, 0, 0.071, 0.16, '#ddd'); box(0.022, 0.011, 0.01, 0, 0.071, -0.035, '#222'); box(0.008, 0.02, 0.014, 0, 0.06, -0.055, '#333', -0.5);
    } else if (id === 'smg') { // compact stocked SMG: long curved magazine ahead of the grip, ring sight
      box(0.044, 0.062, 0.3, 0, 0.034, 0.08, '#26282b'); box(0.05, 0.05, 0.13, 0, 0.026, 0.26, '#1a1b1d');
      cyl(0.02, 0.09, 0, 0.034, 0.37, '#121314', 12); cyl(0.0085, 0.03, 0, 0.034, 0.42, '#0b0b0b');
      box(0.028, 0.08, 0.042, 0, -0.03, 0.15, '#2e3033', 0.1); box(0.028, 0.08, 0.042, 0, -0.1, 0.165, '#2e3033', 0.24); box(0.028, 0.05, 0.042, 0, -0.155, 0.183, '#202225', 0.38);
      box(0.034, 0.1, 0.044, 0, -0.045, 0.0, BLK, -0.3); box(0.006, 0.02, 0.06, 0, -0.01, 0.065, '#222');
      box(0.03, 0.018, 0.12, 0, 0.072, 0.09, '#111'); { const r = new T.TorusGeometry(0.02, 0.005, 6, 14); r.translate(0, 0.1, 0.12); P.push(G.colorize(r, '#111')); }
      box(0.01, 0.014, 0.17, 0, 0.05, -0.15, '#333'); box(0.01, 0.014, 0.17, 0, 0.0, -0.15, '#333', -0.08); box(0.034, 0.09, 0.016, 0, 0.022, -0.24, '#141414');
    } else if (id === 'auto12') { // drum-fed automatic shotgun
      box(0.056, 0.082, 0.34, 0, 0.034, 0.08, '#303338'); box(0.03, 0.016, 0.26, 0, 0.082, 0.1, '#17181a'); box(0.062, 0.062, 0.2, 0, 0.03, 0.33, '#1c1d20');
      for (let i = 0; i < 4; i++) box(0.064, 0.008, 0.02, 0, 0.045, 0.26 + i * 0.045, '#0e0e0e');
      cyl(0.016, 0.14, 0, 0.042, 0.49, '#17181a', 12); cyl(0.021, 0.05, 0, 0.042, 0.575, '#0c0c0c', 12);
      { const g = new T.CylinderGeometry(0.07, 0.07, 0.06, 18); g.rotateZ(Math.PI / 2); g.translate(0, -0.075, 0.16); P.push(G.colorize(g, '#24262a')); const h = new T.CylinderGeometry(0.03, 0.03, 0.066, 12); h.rotateZ(Math.PI / 2); h.translate(0, -0.075, 0.16); P.push(G.colorize(h, '#b5532a')); }
      box(0.036, 0.1, 0.044, 0, -0.045, -0.01, BLK, -0.3); box(0.044, 0.05, 0.2, 0, 0.03, -0.18, '#24262a'); box(0.05, 0.11, 0.03, 0, 0.012, -0.29, '#141414');
      box(0.008, 0.03, 0.01, 0, 0.1, 0.42, '#111'); box(0.02, 0.022, 0.014, 0, 0.098, 0.0, '#111');
    } else if (id === 'carabina') { // short sand-coloured carbine with a red-dot sight and vertical grip
      const TAN = '#9a8560', TAN2 = '#7d6a4a';
      box(0.044, 0.07, 0.24, 0, 0.032, 0.05, '#2a2b2d'); box(0.05, 0.05, 0.24, 0, 0.036, 0.3, TAN); box(0.02, 0.012, 0.42, 0, 0.073, 0.18, '#17181a');
      for (let i = 0; i < 5; i++) box(0.052, 0.01, 0.022, 0, 0.036, 0.22 + i * 0.042, TAN2);
      cyl(0.008, 0.16, 0, 0.036, 0.5, '#141414'); cyl(0.013, 0.05, 0, 0.036, 0.6, '#0c0c0c', 8);
      box(0.028, 0.1, 0.055, 0, -0.045, 0.13, TAN2, 0.12); box(0.028, 0.05, 0.055, 0, -0.105, 0.145, TAN2, 0.25);
      box(0.034, 0.1, 0.042, 0, -0.05, -0.02, TAN, -0.32); box(0.006, 0.018, 0.06, 0, -0.012, 0.05, '#222');
      box(0.026, 0.07, 0.028, 0, -0.03, 0.34, '#1a1a1a'); // fore grip
      box(0.034, 0.036, 0.06, 0, 0.098, 0.1, '#141414'); cyl(0.013, 0.064, 0, 0.1, 0.1, '#7a1410', 12); // red dot
      cyl(0.012, 0.16, 0, 0.036, -0.13, '#1c1c1c', 10); box(0.04, 0.1, 0.13, 0, 0.012, -0.23, TAN); box(0.042, 0.115, 0.014, 0, 0.005, -0.3, '#141414');
    } else if (id === 'ak47') {
      box(0.046, 0.07, 0.3, 0, 0.03, 0.07, '#2b2c2e'); // receiver
      box(0.042, 0.02, 0.27, 0, 0.074, 0.06, '#232426');
      box(0.054, 0.056, 0.19, 0, 0.03, 0.31, WOOD); // lower handguard
      box(0.04, 0.03, 0.15, 0, 0.068, 0.31, WOOD2); // upper handguard
      cyl(0.009, 0.24, 0, 0.034, 0.5, '#1a1a1a'); cyl(0.007, 0.2, 0, 0.068, 0.46, '#2a2a2a'); // barrel + gas tube
      cyl(0.013, 0.04, 0, 0.034, 0.63, '#111', 8); box(0.006, 0.05, 0.012, 0, 0.065, 0.59, '#1a1a1a'); // brake + front sight
      box(0.012, 0.016, 0.04, 0, 0.088, 0.17, '#1a1a1a'); // rear sight
      // banana magazine (3 segments curving forward)
      box(0.03, 0.07, 0.05, 0, -0.035, 0.15, '#7a3b16', 0.12); box(0.03, 0.07, 0.05, 0, -0.095, 0.17, '#7a3b16', 0.32); box(0.03, 0.07, 0.05, 0, -0.15, 0.205, '#7a3b16', 0.55);
      box(0.034, 0.1, 0.04, 0, -0.045, 0.0, WOOD2, -0.35); // pistol grip
      box(0.006, 0.02, 0.05, 0, -0.012, 0.07, '#222'); // trigger guard
      // stock: tapered (two boxes) angled down
      box(0.04, 0.06, 0.16, 0, 0.012, -0.15, WOOD, 0.1); box(0.044, 0.09, 0.14, 0, -0.012, -0.29, WOOD, 0.14); box(0.046, 0.1, 0.012, 0, -0.022, -0.365, '#1a1a1a', 0.14);
    } else if (id === 'parafal') {
      box(0.05, 0.078, 0.33, 0, 0.035, 0.08, '#2a2c2a'); // receiver
      box(0.04, 0.012, 0.18, 0, 0.08, 0.1, '#1e201e'); box(0.012, 0.03, 0.09, 0, 0.1, 0.12, '#1e201e'); box(0.03, 0.012, 0.12, 0, 0.118, 0.12, '#1e201e'); // carry handle
      box(0.058, 0.06, 0.2, 0, 0.032, 0.34, '#242524'); // handguard
      for (let i = 0; i < 4; i++) box(0.06, 0.008, 0.012, 0, 0.05, 0.27 + i * 0.045, '#111');
      cyl(0.01, 0.3, 0, 0.04, 0.58, '#161616'); cyl(0.014, 0.08, 0, 0.04, 0.73, '#0e0e0e', 8); // barrel + flash hider
      box(0.008, 0.06, 0.012, 0, 0.078, 0.58, '#161616'); // front sight
      box(0.032, 0.115, 0.06, 0, -0.06, 0.15, '#1b1b1b', 0.06); // straight 20-rd mag
      box(0.034, 0.1, 0.042, 0, -0.045, 0.0, '#1a1a1a', -0.3); // grip
      box(0.006, 0.02, 0.06, 0, -0.012, 0.07, '#222');
      box(0.008, 0.012, 0.3, 0.02, 0.03, -0.15, '#2d2d2d'); box(0.008, 0.012, 0.3, -0.02, 0.03, -0.15, '#2d2d2d'); box(0.05, 0.11, 0.014, 0, 0.0, -0.3, '#1a1a1a'); // folding skeleton stock
    } else if (id === 'boito') {
      cyl(0.012, 0.56, 0, 0.05, 0.38, '#202124', 12); cyl(0.011, 0.42, 0, 0.022, 0.32, '#1a1b1d', 10); // barrel + tube mag
      box(0.044, 0.05, 0.18, 0, 0.036, 0.03, '#26272a'); // receiver
      box(0.05, 0.05, 0.16, 0, 0.026, 0.34, WOOD); // pump forend
      box(0.006, 0.01, 0.01, 0, 0.065, 0.65, '#ddd'); // bead
      box(0.036, 0.1, 0.045, 0, -0.04, -0.06, WOOD2, -0.45); box(0.044, 0.07, 0.24, 0, 0.0, -0.22, WOOD, 0.1); box(0.046, 0.1, 0.012, 0, -0.012, -0.34, '#111', 0.1); // stock
      box(0.006, 0.02, 0.05, 0, -0.008, 0.0, '#222');
    } else if (id === 'sniper') {
      cyl(0.009, 0.5, 0, 0.045, 0.56, '#151618', 10, 0.012); cyl(0.013, 0.05, 0, 0.045, 0.83, '#0e0e0e', 8); // fluted barrel + brake
      box(0.05, 0.05, 0.2, 0, 0.04, 0.06, '#222326'); // action
      cyl(0.018, 0.3, 0, 0.115, 0.06, '#111214', 14); cyl(0.024, 0.07, 0, 0.115, 0.22, '#111214', 14); cyl(0.022, 0.06, 0, 0.115, -0.1, '#111214', 14); // scope
      box(0.012, 0.045, 0.02, 0, 0.08, 0.0, '#111'); box(0.012, 0.045, 0.02, 0, 0.08, 0.12, '#111'); // rings
      cyl(0.006, 0.05, 0.035, 0.05, -0.01, '#333'); // bolt handle (sideways)
      box(0.055, 0.06, 0.42, 0, 0.012, 0.22, '#3b4630'); // stock fore (olive)
      box(0.036, 0.1, 0.045, 0, -0.045, -0.04, '#3b4630', -0.35); box(0.05, 0.08, 0.26, 0, 0.0, -0.21, '#3b4630', 0.05); box(0.052, 0.11, 0.015, 0, -0.012, -0.34, '#111', 0.05); // stock rear
      box(0.03, 0.035, 0.05, 0, -0.03, 0.14, '#1a1a1a'); // mag
      box(0.006, 0.02, 0.05, 0, -0.012, 0.03, '#222');
    } else if (id === 'sniper2') { // heavy .50: long fluted barrel, big brake, bipod, large scope
      box(0.062, 0.075, 0.42, 0, 0.034, 0.1, '#2b2e2c'); box(0.03, 0.014, 0.4, 0, 0.078, 0.12, '#151616'); cyl(0.0135, 0.62, 0, 0.044, 0.62, '#17181a', 12, 0.017);
      box(0.05, 0.036, 0.09, 0, 0.044, 0.97, '#101112'); for (let i = 0; i < 3; i++) box(0.054, 0.02, 0.01, 0, 0.044, 0.945 + i * 0.026, '#2f3133');
      cyl(0.021, 0.34, 0, 0.132, 0.07, '#0f1012', 16); cyl(0.031, 0.09, 0, 0.132, 0.26, '#0f1012', 16); cyl(0.026, 0.07, 0, 0.132, -0.12, '#0f1012', 16); cyl(0.014, 0.03, 0, 0.158, 0.07, '#222', 8);
      box(0.016, 0.05, 0.026, 0, 0.098, -0.01, '#111'); box(0.016, 0.05, 0.026, 0, 0.098, 0.16, '#111');
      box(0.036, 0.11, 0.09, 0, -0.05, 0.14, '#1b1c1c'); box(0.038, 0.1, 0.046, 0, -0.05, -0.05, '#1a1a1a', -0.3); cyl(0.007, 0.06, 0.045, 0.05, -0.02, '#444');
      box(0.05, 0.07, 0.24, 0, 0.012, -0.23, '#2b2e2c'); box(0.04, 0.03, 0.14, 0, 0.062, -0.22, '#1a1a1a'); box(0.056, 0.12, 0.03, 0, 0.005, -0.36, '#0e0e0e');
      box(0.009, 0.2, 0.012, 0.035, -0.06, 0.4, '#1b1b1b', 0.35); box(0.009, 0.2, 0.012, -0.035, -0.06, 0.4, '#1b1b1b', 0.35);
    } else if (id === 'lanca') { // shoulder tube, rocket nose sticking out, optic on the side
      cyl(0.052, 0.95, 0, 0.11, 0.05, '#55603f', 16); cyl(0.06, 0.06, 0, 0.11, 0.5, '#3c442c', 16); cyl(0.07, 0.1, 0, 0.11, -0.45, '#3c442c', 16, 0.055); cyl(0.057, 0.05, 0, 0.11, 0.12, '#c8a12c', 16);
      { const g = new T.ConeGeometry(0.046, 0.16, 14); g.rotateX(Math.PI / 2); g.translate(0, 0.11, 0.61); P.push(G.colorize(g, '#8a2a1c')); }
      box(0.036, 0.11, 0.045, 0, 0.0, 0.0, '#1a1a1a', -0.25); box(0.034, 0.1, 0.04, 0, 0.005, 0.24, '#1a1a1a', 0.1); box(0.006, 0.02, 0.06, 0, 0.03, 0.055, '#222');
      box(0.03, 0.06, 0.12, -0.075, 0.15, 0.08, '#17181a'); cyl(0.018, 0.13, -0.075, 0.165, 0.08, '#0d0d0e', 10); box(0.05, 0.04, 0.14, 0, 0.055, -0.14, '#23262a');
    } else if (id === 'molotov') { // bottle with a burning rag
      cylY(0.034, 0.12, 0, 0, 0, '#5d3a14', 12); cylY(0.035, 0.05, 0, 0.0, 0, '#d9c27a', 12); cylY(0.013, 0.07, 0, 0.09, 0, '#6b4518', 10);
      { const g = new T.ConeGeometry(0.02, 0.05, 10); g.translate(0, 0.075, 0); P.push(G.colorize(g, '#5d3a14')); }
      box(0.016, 0.05, 0.016, 0.004, 0.14, 0, '#d8d2c4', 0.25); box(0.014, 0.03, 0.014, 0.012, 0.165, 0, '#ff8a2a', 0.5);
    } else if (id === 'm60') {
      box(0.06, 0.09, 0.42, 0, 0.035, 0.08, '#262826'); box(0.05, 0.03, 0.3, 0, 0.095, 0.05, '#1c1d1c'); // receiver + feed cover
      cyl(0.013, 0.42, 0, 0.045, 0.5, '#151515', 12); cyl(0.022, 0.12, 0, 0.045, 0.36, '#2b2b2b', 10); cyl(0.016, 0.07, 0, 0.045, 0.74, '#0e0e0e', 8); // barrel, gas cyl, flash hider
      box(0.008, 0.05, 0.012, 0, 0.085, 0.7, '#151515'); box(0.012, 0.05, 0.03, 0, 0.12, 0.2, '#1a1a1a'); box(0.02, 0.012, 0.16, 0, 0.15, 0.2, '#1a1a1a'); // sights + carry handle
      box(0.09, 0.11, 0.12, -0.065, -0.03, 0.12, '#4a5532'); // ammo box (olive)
      for (let i = 0; i < 6; i++) box(0.012, 0.03, 0.012, -0.02 + i * 0.008, 0.04 - i * 0.012, 0.12, '#c99a3c'); // belt
      box(0.036, 0.1, 0.045, 0, -0.045, -0.02, '#1a1a1a', -0.3); box(0.05, 0.08, 0.26, 0, 0.0, -0.2, '#2b2b2b', 0.05); box(0.052, 0.1, 0.015, 0, -0.01, -0.33, '#111', 0.05); // grip + stock
      box(0.006, 0.18, 0.01, 0.03, -0.04, 0.62, '#222', 0.5); box(0.006, 0.18, 0.01, -0.03, -0.04, 0.62, '#222', 0.5); // folded bipod
    } else if (id === 'granada') {
      const b = new T.SphereGeometry(0.036, 12, 10); b.scale(1, 1.25, 1); P.push(G.colorize(b, '#4d5a33'));
      cyl(0.014, 0.03, 0, 0.05, 0, '#777', 8); box(0.01, 0.06, 0.012, 0.022, 0.03, 0, '#888'); // fuse + lever
      const r = new T.TorusGeometry(0.012, 0.002, 4, 10); r.translate(-0.012, 0.075, 0); P.push(G.colorize(r, '#bbb'));
    } else if (id === 'faca') {
      const s = new T.Shape(); s.moveTo(0, -0.014); s.lineTo(0.15, -0.012); s.quadraticCurveTo(0.19, -0.005, 0.2, 0.02); s.lineTo(0.0, 0.016); s.lineTo(0, -0.014);
      const g = new T.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.001, bevelSize: 0.001, bevelSegments: 1 }); g.translate(0, 0, -0.002); g.rotateY(-Math.PI / 2); g.translate(0, 0.0, 0.05); P.push(G.colorize(g, '#c8ccd2'));
      box(0.03, 0.012, 0.012, 0, 0.0, 0.045, '#222'); box(0.022, 0.028, 0.11, 0, 0.0, -0.01, '#1b1b1b');
    } else if (id === 'taco') {
      const g = new T.CylinderGeometry(0.034, 0.016, 0.82, 12); g.rotateX(Math.PI / 2); g.translate(0, 0, 0.33); P.push(G.colorize(g, '#c79a62'));
      cyl(0.018, 0.16, 0, 0, -0.02, '#151515', 10); cyl(0.024, 0.02, 0, 0, -0.1, '#c79a62', 10);
    }
    if (!P.length) return null;
    const m = G.merge(P); m.computeBoundingBox(); return m;
  }
  const gunGeos = {};
  function makeGun(id) {
    if (!(id in gunGeos)) gunGeos[id] = gunGeo(id);
    if (!gunGeos[id]) return null;
    const m = new T.Mesh(gunGeos[id], gunMat); m.castShadow = true; m.frustumCulled = false; m.visible = false; m.userData.id = id;
    G.scene.add(m); (G.noReflect = G.noReflect || []).push(m); return m;
  }

  // ------------------------------------------------------------------ skeleton helpers (IK)
  const _tp = new T.Vector3(), _ts = new T.Vector3(), _pq = new T.Quaternion(), _wq = new T.Quaternion(), _dq = new T.Quaternion(), _y = new T.Vector3(), _dn = new T.Vector3();
  const bpos = (b, out) => out.setFromMatrixPosition(b.matrixWorld);
  function aimBone(b, dir) { // rotate bone so its +Y axis (along the limb) points along dir (world)
    if (dir.lengthSq() < 1e-10) return;
    b.parent.matrixWorld.decompose(_tp, _pq, _ts);
    _wq.copy(_pq).multiply(b.quaternion);
    _y.set(0, 1, 0).applyQuaternion(_wq);
    _dq.setFromUnitVectors(_y, _dn.copy(dir).normalize());
    _wq.premultiply(_dq);
    b.quaternion.copy(_pq.invert()).multiply(_wq);
    b.updateMatrixWorld(true);
  }
  function rotBoneWorld(b, q) {
    b.parent.matrixWorld.decompose(_tp, _pq, _ts);
    _wq.copy(_pq).multiply(b.quaternion).premultiply(q);
    b.quaternion.copy(_pq.invert()).multiply(_wq);
    b.updateMatrixWorld(true);
  }
  const _A = new T.Vector3(), _F = new T.Vector3(), _H = new T.Vector3(), _D = new T.Vector3(), _E = new T.Vector3(), _pp = new T.Vector3(), _t1 = new T.Vector3(), _t2 = new T.Vector3();
  function ik2(a, f, h, target, pole) {
    bpos(a, _A); bpos(f, _F); bpos(h, _H);
    const la = _A.distanceTo(_F), lf = _F.distanceTo(_H);
    _D.subVectors(target, _A); let d = _D.length(); if (d < 1e-4) return; _D.multiplyScalar(1 / d);
    d = G.clamp(d, Math.abs(la - lf) + 0.02, (la + lf) * 0.999);
    const cosA = G.clamp((la * la + d * d - lf * lf) / (2 * la * d), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
    _pp.copy(pole).addScaledVector(_D, -pole.dot(_D)); if (_pp.lengthSq() < 1e-8) _pp.set(0, -1, 0); _pp.normalize();
    _E.copy(_A).addScaledVector(_D, la * cosA).addScaledVector(_pp, la * sinA);
    aimBone(a, _t1.subVectors(_E, _A));
    bpos(f, _F); _t2.copy(_A).addScaledVector(_D, d);
    aimBone(f, _t1.subVectors(_t2, _F));
  }
  // hands: bone +Y runs to the fingers, +Z out of the palm; curling a finger is a turn about its own X
  const dedos = (m, S) => ['Index', 'Middle', 'Ring', 'Pinky'].map((n) => [1, 2, 3].map((i) => m[S + 'Hand' + n + i])), _hx = new T.Vector3(), _hy = new T.Vector3(), _hz = new T.Vector3(), _hm = new T.Matrix4();
  function palma(h, f, n) { _hy.copy(f).normalize(); _hz.copy(n).addScaledVector(_hy, -n.dot(_hy)).normalize(); _hx.crossVectors(_hy, _hz); _wq.setFromRotationMatrix(_hm.makeBasis(_hx, _hy, _hz)); h.parent.matrixWorld.decompose(_tp, _pq, _ts); h.quaternion.copy(_pq.invert()).multiply(_wq); h.updateMatrixWorld(true); }
  const FECHA = { cabo: [[0.35, 0.8, 0.45], [1.25, 1.5, 0.7]], punho: [[1.2, 1.5, 0.7], [1.25, 1.5, 0.7]], apoio: [[0.75, 1.0, 0.5], [0.85, 1.1, 0.6]], guarda: [[0.7, 0.85, 0.45], [0.8, 0.95, 0.5]] };
  function fecha(F, k) { const A = FECHA[k]; if (F) for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const b = F[i][j], a = A[i ? 1 : 0][j] / 2; if (b) b.quaternion.set(Math.sin(a), 0, 0, Math.cos(a)); } }
  // where the left hand holds each long gun: [z along the barrel, y of the underside, closest z]; 'v' = vertical handle
  const GUARDA = { smg: [0.26, 0.001, 0.2], boito: [0.34, 0.001, 0.26], auto12: [0.31, -0.001, 0.25], ak47: [0.3, 0.002, 0.24], carabina: [0.25, 0.011, 0.2], parafal: [0.3, 0.002, 0.22], sniper: [0.3, -0.018, 0.2], sniper2: [0.28, -0.003, 0.22], m60: [0.31, 0.02, 0.24], lanca: [0.24, 0.0, 0.24, 'v'] };
  const _gr = new T.Vector3(), _gu = new T.Vector3(), _hf = new T.Vector3(), _hn = new T.Vector3();
  const eixos = (gd) => { _gr.crossVectors(gd, UP).normalize(); _gu.crossVectors(_gr, gd); };
  function maoDir(r, grip, gd, pole, k) { // palm on the right side of the grip, fingers round the front, index on the trigger
    eixos(gd); _hf.copy(gd).multiplyScalar(0.95).addScaledVector(_gu, -0.29); _hn.copy(_gr).multiplyScalar(-1);
    _tr.copy(grip).addScaledVector(_gu, -0.04).addScaledVector(gd, -0.014).addScaledVector(_gr, 0.034).addScaledVector(_hf, -0.075); ik2(r.ra, r.rf, r.rh, _tr, pole); palma(r.rh, _hf, _hn); fecha(r.fr, k || 'cabo');
  }
  function maoEsq(r, grip, gd, pole, id) { // pistol: wraps the other hand; long gun: under the fore-end, slid back to where the arm reaches
    eixos(gd); const g = GUARDA[id];
    if (!g || g[3]) { _hf.copy(gd).multiplyScalar(0.92).addScaledVector(_gu, -0.34).addScaledVector(_gr, g ? 0 : 0.16); _hn.copy(_gr); _tl.copy(grip).addScaledVector(gd, g ? g[0] - 0.012 : 0.022).addScaledVector(_gu, g ? 0 : -0.052).addScaledVector(_gr, g ? -0.034 : -0.05).addScaledVector(_hf, -0.075); ik2(r.la, r.lf, r.lh, _tl, pole); palma(r.lh, _hf, _hn); fecha(r.fl, g ? 'punho' : 'apoio'); return; }
    _hf.copy(_gr).multiplyScalar(0.78).addScaledVector(gd, 0.6).normalize(); bpos(r.la, _sl); let z = g[0]; const L = _sl.distanceTo(bpos(r.lf, _F)) + _F.distanceTo(bpos(r.lh, _H)) - 0.012;
    for (let i = 0; i < 6; i++, z -= 0.025) { _tl.copy(grip).addScaledVector(gd, z).addScaledVector(_gu, g[1] - 0.02).addScaledVector(_hf, -0.075); if (_tl.distanceTo(_sl) < L || z - 0.025 < g[2]) break; }
    ik2(r.la, r.lf, r.lh, _tl, pole); palma(r.lh, _hf, _gu); fecha(r.fl, 'guarda');
  }
  const recuo = (gun) => { const b = gun && gun.geometry.boundingBox; return b ? G.clamp(-b.min.z - 0.03, 0.26, 0.33) : 0.27; }; // the butt rests on the shoulder instead of going through it
  function rig(c) {
    if (c.rig) return c.rig;
    const m = G.People.boneMap(c.model);
    return (c.rig = { hips: m.Hips, sp: m.Spine, sp1: m.Spine1, sp2: m.Spine2, neck: m.Neck, head: m.Head, ra: m.RightArm, rf: m.RightForeArm, rh: m.RightHand, la: m.LeftArm, lf: m.LeftForeArm, lh: m.LeftHand, fr: dedos(m, 'Right'), fl: dedos(m, 'Left') });
  }
  // pose(c, o): o = { mode:'aim'|'low'|'hold'|'swing'|'hands', dir:Vector3 (aim direction, world), gun:Mesh|null, hold:'pistol'|'rifle'|'melee', s: swing phase 0..1, kick }
  const _k1 = new T.Vector3(), _k2 = new T.Vector3(), _k3 = new T.Vector3(), _k4 = new T.Vector3();
  const _fw = new T.Vector3(), _rt = new T.Vector3(), _dir = new T.Vector3(), _g = new T.Vector3(), _sr = new T.Vector3(), _sl = new T.Vector3(), _mid = new T.Vector3(), _tr = new T.Vector3(), _tl = new T.Vector3(), _pr = new T.Vector3(), _pl = new T.Vector3(), _q = new T.Quaternion(), _hd = new T.Vector3(), _la = new T.Vector3();
  // The original game grip / attachment pose is never replaced. A visual-only
  // head pass samples the shared retargeted UAL clip after the existing IK.
  function pose(c, o) {
    poseRig(c, o);
    const layer = G.People && G.People.visualHead;
    if (!layer || !c.A) return;
    const mode = o.mode, hold = o.hold, time = G.clock || 0;
    let name = null, phase = 0, w = 0.5;
    if (mode === 'swing' && hold === 'melee' && !o.gun) { name = 'punchJab'; phase = o.s || 0; }
    else if (hold === 'pistol') {
      if (mode === 'reload' && o.style === 'pistol') { name = 'pistolReload'; phase = o.f || 0; w = 0.6; }
      else if (mode === 'aim') {
        const shotD = c.A.pistolShoot?.getClip().duration || 0, shotT = c === G.Player?.c && Number.isFinite(S.lastShotT) ? time - S.lastShotT : Infinity;
        if (shotT >= 0 && shotT < shotD) { name = 'pistolShoot'; phase = shotT / shotD; w = 0.55; }
        else { name = o.dir.y > 0.25 ? 'pistolAimUp' : o.dir.y < -0.25 ? 'pistolAimDown' : 'mira'; phase = 0.5; w = 0.35; }
      } else if (mode === 'low') { name = 'pistolAimDown'; phase = 0.5; w = 0.35; }
      else if (mode === 'hold') { name = 'pistolIdle'; phase = (time / (c.A.pistolIdle?.getClip().duration || 1)) % 1; w = 0.35; }
    }
    if (name) layer(c, name, phase, w);
    else c._headVisual = null; // no supported source pose; preserve existing visual
  }
  function poseRig(c, o) {
    const r = rig(c); if (!r.ra) return;
    c.root.updateMatrixWorld(true);
    _dir.copy(o.dir).normalize();
    _fw.set(_dir.x, 0, _dir.z); if (_fw.lengthSq() < 1e-6) _fw.set(Math.sin(c.root.rotation.y), 0, Math.cos(c.root.rotation.y)); _fw.normalize();
    _rt.set(-_fw.z, 0, _fw.x); // right = (-cos h, 0, sin h) for fwd = (sin h, 0, cos h)
    if (o.twist) { _q.setFromAxisAngle(UP, o.twist / 3); rotBoneWorld(r.sp, _q); rotBoneWorld(r.sp1, _q); rotBoneWorld(r.sp2, _q); } // legs keep walking their way, the chest faces the aim
    const mode = o.mode, gun = o.gun, rifle = o.hold === 'rifle' || (o.style && o.style !== 'pistol' && o.style !== 'revolver');
    if (mode === 'aim' || mode === 'low') {
      let gd = _g.copy(_dir);
      if (mode === 'low') gd.copy(_fw).multiplyScalar(rifle ? 0.75 : 0.6).addScaledVector(UP, rifle ? -0.62 : -0.8).normalize();
      // chest pitch follows the aim (spread over two spine bones); head counter-turns the rifle blade
      if (mode === 'aim') {
        const ang = Math.asin(G.clamp(_dir.y, -0.95, 0.95)) * 0.42;
        _q.setFromAxisAngle(_rt, ang); rotBoneWorld(r.sp1, _q); rotBoneWorld(r.sp2, _q);
      }
      if (rifle && r.neck) { _q.setFromAxisAngle(UP, 0.42); rotBoneWorld(r.neck, _q); }
      bpos(r.ra, _sr); bpos(r.la, _sl); _mid.addVectors(_sr, _sl).multiplyScalar(0.5);
      const grip = _hd;
      const gid = gun ? gun.userData.id : '';
      if (rifle) grip.copy(_sr).addScaledVector(_rt, -0.06).addScaledVector(gd, mode === 'aim' ? recuo(gun) : 0.27).addScaledVector(UP, mode === 'aim' ? -0.025 : -0.06);
      else grip.copy(_mid).addScaledVector(_rt, 0.035).addScaledVector(gd, mode === 'low' ? 0.36 : 0.44).addScaledVector(UP, mode === 'low' ? -0.08 : -0.04);
      if (o.kick) grip.addScaledVector(gd, -o.kick * 0.5).addScaledVector(UP, o.kick * 0.4);
      _pr.copy(UP).multiplyScalar(-1).addScaledVector(_rt, rifle ? 0.9 : 0.6).addScaledVector(_fw, -0.2);
      _pl.copy(UP).multiplyScalar(-1).addScaledVector(_rt, -0.7);
      maoDir(r, grip, gd, _pr); maoEsq(r, grip, gd, _pl, gid || (rifle ? 'ak47' : ''));
      if (gun) { gun.up.set(0, 1, 0); gun.position.copy(grip); gun.lookAt(_la.copy(grip).add(gd)); }
      return;
    }
    if (mode === 'reload' || mode === 'draw') {
      bpos(r.ra, _sr); bpos(r.la, _sl); _mid.addVectors(_sr, _sl).multiplyScalar(0.5);
      const st = o.style, f = G.clamp(o.f, 0, 1), pist = st === 'pistol' || st === 'revolver';
      const gd = _g, grip = _hd;
      if (mode === 'draw') { // hand goes to the holster / sling, then the weapon comes up to low-ready
        const k = G.smooth(0.35, 1, f);
        _k1.copy(_sr).addScaledVector(UP, pist ? -0.52 : -0.05).addScaledVector(_rt, pist ? 0.1 : 0.05).addScaledVector(_fw, pist ? -0.02 : -0.12);
        gd.copy(_fw).multiplyScalar(rifle ? 0.75 : 0.6).addScaledVector(UP, rifle ? -0.62 : -0.8).normalize();
        if (rifle) _k2.copy(_sr).addScaledVector(_rt, -0.06).addScaledVector(gd, 0.27).addScaledVector(UP, -0.06); else _k2.copy(_mid).addScaledVector(_rt, 0.035).addScaledVector(gd, 0.36).addScaledVector(UP, -0.08);
        grip.copy(_k1).lerp(_k2, k);
        _pr.copy(UP).multiplyScalar(-1).addScaledVector(_rt, 0.6);
        maoDir(r, grip, gd, _pr, 'cabo');
        if (gun) { gun.visible = f > 0.3; gun.up.set(0, 1, 0); gun.position.copy(grip); gun.lookAt(_la.copy(grip).add(gd)); }
        return;
      }
      if (pist) { gd.copy(_fw).multiplyScalar(0.75).addScaledVector(UP, st === 'revolver' && f > 0.1 && f < 0.8 ? 0.9 : 0.45).normalize(); grip.copy(_mid).addScaledVector(_fw, 0.32).addScaledVector(UP, -0.12).addScaledVector(_rt, 0.03); }
      else { gd.copy(_fw).multiplyScalar(0.8).addScaledVector(UP, -0.28).addScaledVector(_rt, -0.22).normalize(); grip.copy(_sr).addScaledVector(_rt, -0.08).addScaledVector(_fw, 0.22).addScaledVector(UP, -0.15); }
      const belt = _k1.copy(_sl).addScaledVector(UP, -0.5).addScaledVector(_fw, 0.1).addScaledVector(_rt, 0.06);
      const well = _k2.copy(grip).addScaledVector(gd, pist ? -0.02 : 0.11).addScaledVector(UP, -0.1);
      const guard = _k3.copy(grip).addScaledVector(gd, 0.26).addScaledVector(UP, -0.03);
      const top = _k4.copy(grip).addScaledVector(gd, 0.05).addScaledVector(UP, 0.08).addScaledVector(_rt, 0.04);
      let keys;
      if (st === 'pistol') keys = [[0, well], [0.45, belt], [0.7, well], [0.85, top], [1, well]];
      else if (st === 'revolver') keys = [[0, well], [0.2, top], [0.5, belt], [0.8, well], [1, well]];
      else if (st === 'shotgun') { const sh = (f * 4) % 1; keys = f > 0.92 ? [[0, guard], [1, guard]] : sh < 0.5 ? [[0, well], [1, belt]] : [[0, belt], [1, well]]; }
      else if (st === 'belt') keys = [[0, guard], [0.2, top], [0.5, belt], [0.75, top], [1, guard]];
      else if (st === 'bolt') keys = [[0, guard], [0.2, well], [0.45, belt], [0.6, well], [1, guard]];
      else keys = [[0, guard], [0.15, well], [0.35, belt], [0.6, well], [0.8, top], [1, guard]];
      const ff = st === 'shotgun' && f <= 0.92 ? ((f * 4) % 1 < 0.5 ? ((f * 4) % 1) * 2 : ((f * 4) % 1 - 0.5) * 2) : f;
      let a = keys[0], b = keys[keys.length - 1]; for (let i = 0; i < keys.length - 1; i++) if (ff >= keys[i][0] && ff <= keys[i + 1][0]) { a = keys[i]; b = keys[i + 1]; break; }
      const u = G.smooth(0, 1, (ff - a[0]) / Math.max(1e-4, b[0] - a[0]));
      _tl.copy(a[1]).lerp(b[1], u);
      _tr.copy(grip).addScaledVector(gd, -0.07).addScaledVector(UP, -0.025);
      if (st === 'bolt' && f > 0.62 && f < 0.95) { const bb = Math.sin((f - 0.62) / 0.33 * Math.PI); _tr.copy(grip).addScaledVector(UP, 0.05).addScaledVector(_rt, 0.06).addScaledVector(gd, -0.02 - 0.08 * bb); }
      _pr.copy(UP).multiplyScalar(-1).addScaledVector(_rt, 0.7); _pl.copy(UP).multiplyScalar(-1).addScaledVector(_rt, -0.7);
      if (gun) { gun.up.copy(UP).addScaledVector(_rt, pist ? 0 : -0.5).normalize(); gun.position.copy(grip); gun.lookAt(_la.copy(grip).add(gd)); }
      if (st === 'bolt' && f > 0.62 && f < 0.95) { ik2(r.ra, r.rf, r.rh, _tr, _pr); aimBone(r.rh, _la.copy(gd).addScaledVector(UP, -0.35)); fecha(r.fr, 'apoio'); } else maoDir(r, grip, gd, _pr);
      ik2(r.la, r.lf, r.lh, _tl, _pl); aimBone(r.lh, _la.copy(gd).addScaledVector(_rt, 0.8).addScaledVector(UP, 0.2)); fecha(r.fl, 'apoio');
      return;
    }
    if (mode === 'hands') {
      bpos(r.ra, _sr); bpos(r.la, _sl);
      _tr.copy(_sr).addScaledVector(UP, 0.42).addScaledVector(_rt, 0.2).addScaledVector(_fw, 0.06);
      _tl.copy(_sl).addScaledVector(UP, 0.42).addScaledVector(_rt, -0.2).addScaledVector(_fw, 0.06);
      _pr.copy(_rt).addScaledVector(UP, -0.6); _pl.copy(_rt).multiplyScalar(-1).addScaledVector(UP, -0.6);
      ik2(r.ra, r.rf, r.rh, _tr, _pr); aimBone(r.rh, UP);
      ik2(r.la, r.lf, r.lh, _tl, _pl); aimBone(r.lh, UP);
      if (gun) gun.visible = false;
      return;
    }
    if (mode === 'swing') {
      const s = G.clamp(o.s, 0, 1); bpos(r.ra, _sr);
      if (o.hold === 'melee' && gun) { // overhead → down-across arc
        const a = s < 0.3 ? s / 0.3 : 1, b2 = s < 0.3 ? 0 : (s - 0.3) / 0.7, k = Math.sin(Math.min(1, b2 * 1.4) * Math.PI / 2);
        _tr.copy(_sr).addScaledVector(UP, 0.25 * a - 0.75 * k).addScaledVector(_fw, 0.12 + 0.42 * Math.sin(k * Math.PI)).addScaledVector(_rt, 0.18 * a - 0.45 * k);
      } else { // punch: jab out and back
        const k = Math.sin(s * Math.PI);
        _tr.copy(_sr).addScaledVector(_fw, 0.12 + 0.44 * k).addScaledVector(UP, -0.06).addScaledVector(_rt, -0.12 * k);
      }
      _pr.copy(_rt).addScaledVector(UP, -1);
      ik2(r.ra, r.rf, r.rh, _tr, _pr);
    }
    // hold in the right hand (natural animation): pistol / knife / bat follow the hand
    if (gun) {
      bpos(r.rf, _F); bpos(r.rh, _H); _hd.subVectors(_H, _F).normalize(); fecha(r.fr, W[gun.userData.id] && W[gun.userData.id].hold === 'pistol' ? 'cabo' : 'punho');
      const id = gun.userData.id;
      if (id === 'taco') _g.copy(_hd).multiplyScalar(mode === 'swing' ? 1 : 0.85).addScaledVector(_fw, mode === 'swing' ? 0.9 : 0.55).addScaledVector(UP, mode === 'swing' ? 0.7 : 0).normalize();
      else _g.copy(_fw).multiplyScalar(mode === 'swing' ? 0.9 : 0.55).addScaledVector(_hd, 0.85).normalize();
      gun.position.copy(_H).addScaledVector(_hd, 0.065).addScaledVector(_rt, -0.01);
      gun.up.copy(_fw).multiplyScalar(-0.4).add(UP).normalize();
      gun.lookAt(_la.copy(gun.position).add(_g));
    }
  }

  // ------------------------------------------------------------------ effects
  const scene = G.scene;
  function radTex(stops, sz = 64) { const c = G.cv(sz, sz), g = c.getContext('2d'), gr = g.createRadialGradient(sz / 2, sz / 2, 0, sz / 2, sz / 2, sz / 2); stops.forEach(([o, col]) => gr.addColorStop(o, col)); g.fillStyle = gr; g.fillRect(0, 0, sz, sz); return new T.CanvasTexture(c); }
  function flashTex() {
    const S = 128, c = G.cv(S, S), g = c.getContext('2d'); g.translate(S / 2, S / 2);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, S / 2); gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(0.18, 'rgba(255,220,120,.95)'); gr.addColorStop(0.5, 'rgba(255,140,40,.35)'); gr.addColorStop(1, 'rgba(255,90,10,0)');
    g.fillStyle = gr; g.beginPath(); for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2 + (Math.random() - 0.5) * 0.16, r = i % 2 ? S * (0.17 + Math.random() * 0.05) : S * (0.2 + Math.random() * Math.random() * 0.28); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill();
    g.globalCompositeOperation = 'lighter'; g.fillStyle = radialFill(g, S); g.fillRect(-S / 2, -S / 2, S, S);
    return new T.CanvasTexture(c);
  }
  function radialFill(g, S) { const gr = g.createRadialGradient(0, 0, 0, 0, 0, S * 0.22); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,200,100,0)'); return gr; }
  const FX = { flashes: [], tracers: [], puffs: [], decalI: 0, sparkN: 0, shells: [], shellI: 0 };
  function buildFX() {
    const ft = flashTex();
    for (let i = 0; i < 10; i++) {
      const s = new T.Sprite(new T.SpriteMaterial({ map: ft, blending: T.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, color: 0xffffff }));
      s.visible = false; s.renderOrder = 5; scene.add(s); G.noReflect.push(s); FX.flashes.push({ s, t: 0 });
    }
    const tg = new T.BoxGeometry(1, 1, 1); tg.translate(0, 0, 0.5);
    const tm = new T.MeshBasicMaterial({ color: 0xffd98a, blending: T.AdditiveBlending, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false });
    for (let i = 0; i < 14; i++) { const m = new T.Mesh(tg, tm); m.visible = false; m.frustumCulled = false; scene.add(m); G.noReflect.push(m); FX.tracers.push({ m, t: 0, p: new T.Vector3(), d: new T.Vector3(), len: 0, s: 0 }); }
    const pt = radTex([[0, 'rgba(255,255,255,.9)'], [0.4, 'rgba(255,255,255,.4)'], [1, 'rgba(255,255,255,0)']]);
    for (let i = 0; i < 16; i++) {
      const s = new T.Sprite(new T.SpriteMaterial({ map: pt, transparent: true, depthWrite: false, color: 0xbbb5aa, opacity: 0 }));
      s.visible = false; scene.add(s); G.noReflect.push(s); FX.puffs.push({ s, t: 9, life: 0.6, v: new T.Vector3(), g0: 0.2, g1: 1 });
    }
    // sparks (points)
    const N = 220, pg = new T.BufferGeometry(), pos = new Float32Array(N * 3).fill(-9999), col = new Float32Array(N * 3);
    pg.setAttribute('position', new T.BufferAttribute(pos, 3)); pg.setAttribute('color', new T.BufferAttribute(col, 3));
    const sm = new T.PointsMaterial({ size: 0.07, vertexColors: true, blending: T.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, map: pt });
    FX.sparks = new T.Points(pg, sm); FX.sparks.frustumCulled = false; scene.add(FX.sparks); G.noReflect.push(FX.sparks);
    FX.sp = { N, pos, col, vel: new Float32Array(N * 3), life: new Float32Array(N), i: 0, live: 0 };
    // bullet holes
    const hc = G.cv(64, 64), hg = hc.getContext('2d'), hgr = hg.createRadialGradient(32, 32, 0, 32, 32, 32);
    hgr.addColorStop(0, 'rgba(8,8,8,1)'); hgr.addColorStop(0.28, 'rgba(25,22,20,.95)'); hgr.addColorStop(0.45, 'rgba(70,65,60,.55)'); hgr.addColorStop(1, 'rgba(90,85,80,0)');
    hg.fillStyle = hgr; hg.fillRect(0, 0, 64, 64);
    FX.decals = new T.InstancedMesh(new T.PlaneGeometry(0.13, 0.13), new T.MeshBasicMaterial({ map: new T.CanvasTexture(hc), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 96);
    FX.decals.count = 0; FX.decals.frustumCulled = false; FX.decals.instanceMatrix.setUsage(T.DynamicDrawUsage); FX.decals.userData.noCull = true; scene.add(FX.decals); G.noReflect.push(FX.decals);
    // brass casings
    const cg = new T.CylinderGeometry(0.0055, 0.0055, 0.024, 6); cg.rotateZ(Math.PI / 2);
    FX.shellIM = new T.InstancedMesh(cg, new T.MeshStandardMaterial({ color: 0xd6a548, metalness: 1, roughness: 0.3 }), 24);
    FX.shellIM.frustumCulled = false; FX.shellIM.instanceMatrix.setUsage(T.DynamicDrawUsage); FX.shellIM.userData.noCull = true; scene.add(FX.shellIM); G.noReflect.push(FX.shellIM);
    for (let i = 0; i < 24; i++) { FX.shells.push({ p: new T.Vector3(0, -999, 0), v: new T.Vector3(), r: 0, t: 9 }); FX.shellIM.setMatrixAt(i, new T.Matrix4().makeScale(0, 0, 0)); }
  }
  function muzzleFlash(p, d, size = 0.4) {
    size *= 0.62; const f = FX.flashes.find((x) => x.t <= 0) || FX.flashes[0]; // a short burst right at the muzzle
    f.t = 0.055; f.s.visible = true; f.s.position.copy(p).addScaledVector(d, size * 0.16); f.s.scale.setScalar(size * (0.8 + Math.random() * 0.5)); f.s.material.rotation = Math.random() * 6.28;
  }
  function tracer(p, d, dist) {
    if (dist < 4) return;
    const t = FX.tracers.find((x) => x.t <= 0) || FX.tracers[0];
    t.p.copy(p); t.d.copy(d); t.len = dist; t.s = 0; t.t = dist / 380 + 0.02; t.m.visible = true; t.m.position.copy(p); t.m.lookAt(_t1.copy(p).add(d)); t.m.scale.set(0.014, 0.014, 0.1);
  }
  function puff(p, color, size = 0.5, life = 0.7, rise = 0.6) {
    const f = FX.puffs.find((x) => x.t >= x.life) || FX.puffs[0];
    f.t = 0; f.life = life; f.s.visible = true; f.s.position.copy(p); f.s.material.color.set(color); f.g0 = size * 0.3; f.g1 = size; f.v.set((Math.random() - 0.5) * 0.4, rise, (Math.random() - 0.5) * 0.4); f.s.material.rotation = Math.random() * 6;
  }
  function sparks(p, n, n0, color, speed = 4) {
    const S = FX.sp, c = new T.Color(color);
    for (let k = 0; k < n; k++) {
      const i = S.i; S.i = (S.i + 1) % S.N;
      S.pos[i * 3] = p.x; S.pos[i * 3 + 1] = p.y; S.pos[i * 3 + 2] = p.z;
      const vx = (Math.random() - 0.5) * 2 + n0.x * 1.4, vy = (Math.random() - 0.2) * 2 + n0.y * 1.4, vz = (Math.random() - 0.5) * 2 + n0.z * 1.4, s = speed * (0.4 + Math.random());
      S.vel[i * 3] = vx * s; S.vel[i * 3 + 1] = vy * s; S.vel[i * 3 + 2] = vz * s; S.life[i] = 0.15 + Math.random() * 0.3;
      S.col[i * 3] = c.r; S.col[i * 3 + 1] = c.g; S.col[i * 3 + 2] = c.b;
    }
    S.live = 0.6;
  }
  const _M = new T.Matrix4(), _Q = new T.Quaternion(), _S1 = new T.Vector3(1, 1, 1), _Z = new T.Vector3(0, 0, 1);
  function decal(p, n, sz = 1) {
    const i = FX.decalI; FX.decalI = (FX.decalI + 1) % 96; FX.decals.count = Math.max(FX.decals.count, FX.decalI === 0 ? 96 : FX.decalI);
    _Q.setFromUnitVectors(_Z, n); _t1.copy(p).addScaledVector(n, 0.012); const s = (0.7 + Math.random() * 0.6) * sz;
    _M.compose(_t1, _Q, _S1.set(s, s, s)); FX.decals.setMatrixAt(i, _M); FX.decals.instanceMatrix.needsUpdate = true;
  }
  function shell(p, right) {
    const s = FX.shells[FX.shellI]; FX.shellI = (FX.shellI + 1) % FX.shells.length;
    s.p.copy(p); s.v.copy(right).multiplyScalar(1.6 + Math.random()).addScaledVector(UP, 1.8 + Math.random()); s.r = Math.random() * 6; s.t = 0; s.snd = 0; s.big = S.cur === 'boito' || S.cur === 'auto12';
  }
  const _sv = new T.Vector3(), _E2 = new T.Euler();
  function updateFX(dt) {
    for (const f of FX.flashes) if (f.t > 0) { f.t -= dt; if (f.t <= 0) f.s.visible = false; }
    for (const t of FX.tracers) if (t.t > 0) {
      t.t -= dt; t.s += 380 * dt; const head = Math.min(t.s, t.len), tail = Math.max(0, head - 7);
      t.m.position.copy(t.p).addScaledVector(t.d, tail); t.m.scale.z = Math.max(0.01, head - tail);
      if (t.t <= 0 || tail >= t.len) { t.t = 0; t.m.visible = false; }
    }
    for (const f of FX.puffs) if (f.t < f.life) {
      f.t += dt; const k = f.t / f.life; f.s.position.addScaledVector(f.v, dt); f.s.scale.setScalar(f.g0 + (f.g1 - f.g0) * Math.sqrt(k)); f.s.material.opacity = 0.55 * (1 - k);
      if (f.t >= f.life) f.s.visible = false;
    }
    const S = FX.sp;
    if (S.live > 0) {
      S.live -= dt;
      for (let i = 0; i < S.N; i++) {
        if (S.life[i] <= 0) continue; S.life[i] -= dt;
        if (S.life[i] <= 0) { S.pos[i * 3 + 1] = -9999; continue; }
        S.vel[i * 3 + 1] -= 9.8 * dt; S.pos[i * 3] += S.vel[i * 3] * dt; S.pos[i * 3 + 1] += S.vel[i * 3 + 1] * dt; S.pos[i * 3 + 2] += S.vel[i * 3 + 2] * dt;
      }
      FX.sparks.geometry.attributes.position.needsUpdate = true; FX.sparks.geometry.attributes.color.needsUpdate = true;
    }
    let any = false;
    FX.shells.forEach((s, i) => {
      if (s.t > 2.5) return; any = true; s.t += dt;
      s.v.y -= 9.8 * dt; s.p.addScaledVector(s.v, dt); s.r += dt * 18;
      const g = G.ground(s.p.x, s.p.z) + 0.006; if (s.p.y < g) { s.p.y = g; if (s.v.y < -1) { if (!s.snd) { s.snd = 1; sound(s.big ? 'casing12' : 'casing', s.p.x, s.p.y, s.p.z, G.sub || !surfSoft(s.p.x, s.p.z) ? 1 : 0.25); } s.v.y *= -0.35; s.v.x *= 0.5; s.v.z *= 0.5; } else { s.v.set(0, 0, 0); } }
      _E2.set(0, s.r, s.v.lengthSq() > 0.01 ? s.r * 2 : 0); _Q.setFromEuler(_E2); _M.compose(s.p, _Q, _S1.set(1, 1, 1));
      if (s.t > 2.5) _M.makeScale(0, 0, 0);
      FX.shellIM.setMatrixAt(i, _M);
    });
    if (any) FX.shellIM.instanceMatrix.needsUpdate = true;
  }

  // ------------------------------------------------------------------ audio
  let A = null;
  function audio() {
    if (A || !G.AC || !G.sfxOut) return A;
    const ac = G.AC, nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const echo = ac.createDelay(1); echo.delayTime.value = 0.12; const fb = ac.createGain(); fb.gain.value = 0.34;
    const el = ac.createBiquadFilter(); el.type = 'lowpass'; el.frequency.value = 1100; echo.connect(el); el.connect(fb); fb.connect(echo);
    const eo = ac.createGain(); eo.gain.value = 0.55; el.connect(eo); eo.connect(G.sfxOut);
    A = { ac, nb, echo }; return A;
  }
  const _lr = new T.Vector3();
  function spatial(x, y, z) { // → [gain factor, pan, delay s, distance]
    const cp = G.camera.position, dx = x - cp.x, dy = y - cp.y, dz = z - cp.z, d = Math.hypot(dx, dy, dz) || 0.01;
    _lr.setFromMatrixColumn(G.camera.matrixWorld, 0); const pan = G.clamp((dx * _lr.x + dy * _lr.y + dz * _lr.z) / d, -1, 1) * Math.min(1, d / 4) * 0.8;
    return [1 / (1 + d / 14), pan, d / 340, d];
  }
  function noiseNode(t0, dur, type, f, q, vol, out, decay) {
    const ac = A.ac, s = ac.createBufferSource(); s.buffer = A.nb; const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; if (q) fl.Q.value = q;
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t0 + (decay || dur));
    s.connect(fl); fl.connect(g); g.connect(out); s.start(t0, Math.random() * 0.5); s.stop(t0 + dur + 0.05); return g;
  }
  function gunSound(w, x, y, z, mine) {
    if (G.Som) { G.Som.gun(w.id || (w.snd && w.snd[0] === 700 ? 'lanca' : 'ak47'), mine ? [1, 0, 0, 0] : spatial(x, y, z), mine); return; }
    if (!audio()) return; const ac = A.ac;
    let [gain, pan, delay, d] = spatial(x, y, z); const [fc, fb, th, len, vol] = w.snd;
    gain = Math.min(1.2, gain * vol * (mine ? 1.25 : 1)); if (gain < 0.01) return;
    const t0 = ac.currentTime + delay + 0.005, out = ac.createStereoPanner(); out.pan.value = pan;
    const far = G.clamp(1 - d / 500, 0.15, 1);
    out.connect(G.sfxOut);
    noiseNode(t0, 0.12 * len, 'bandpass', fc * (0.6 + 0.4 * far), 0.8, 0.9 * gain * far, out, 0.09 * len);          // crack
    noiseNode(t0, 0.45 * len, 'lowpass', fb * far, 0, 0.75 * gain, out, 0.32 * len);                            // body
    const o = ac.createOscillator(), og = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(th * 1.6, t0); o.frequency.exponentialRampToValueAtTime(th * 0.4, t0 + 0.16 * len);
    og.gain.setValueAtTime(0.0001, t0); og.gain.exponentialRampToValueAtTime(0.85 * gain, t0 + 0.004); og.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22 * len);
    o.connect(og); og.connect(out); o.start(t0); o.stop(t0 + 0.3 * len);
    const eg = noiseNode(t0, 0.3 * len, 'lowpass', 1400, 0, 0.5 * gain, A.echo, 0.2 * len); eg; // street echo send
  }
  function tone2(f, dt, dur, vol, out) { const ac = A.ac, o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + dt; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.03); }
  function sound(kind, x, y, z, v = 1) {
    if (G.Som && G.Som.hit(kind, x == null ? [1, 0, 0, 0] : spatial(x, y, z), v)) return;
    if (!audio()) return; const ac = A.ac; const P = G.Player;
    const [gain, pan, delay] = x == null ? [1, 0, 0] : spatial(x, y, z); const t0 = ac.currentTime + delay, out = ac.createStereoPanner(); out.pan.value = pan; out.connect(G.sfxOut);
    const g = gain * v;
    if (kind === 'draw') { noiseNode(t0, 0.12, 'bandpass', 700, 0.8, 0.25 * g, out, 0.1); noiseNode(t0 + 0.2, 0.04, 'highpass', 2800, 0, 0.3 * g, out, 0.03); }
    else if (kind === 'boom') {
      noiseNode(t0, 2.2, 'lowpass', 420, 0, 1.4 * g, out, 1.8); noiseNode(t0, 0.25, 'bandpass', 1500, 0.6, 1.0 * g, out, 0.2);
      const o = ac.createOscillator(), og = ac.createGain(); o.frequency.setValueAtTime(90, t0); o.frequency.exponentialRampToValueAtTime(28, t0 + 0.8); og.gain.setValueAtTime(1.2 * g, t0); og.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.2); o.connect(og); og.connect(out); o.start(t0); o.stop(t0 + 1.3);
      noiseNode(t0, 0.6, 'lowpass', 900, 0, 0.6 * g, A.echo, 0.5);
    }
    else if (kind === 'hit') noiseNode(t0, 0.035, 'bandpass', 3800, 3, 0.5 * g, out, 0.03);
    else if (kind === 'head') { noiseNode(t0, 0.05, 'bandpass', 5200, 5, 0.7 * g, out, 0.045); tone2(1900, 0, 0.09, 0.16 * g, out); }
    else if (kind === 'kill') { noiseNode(t0, 0.05, 'bandpass', 3000, 2, 0.5 * g, out, 0.045); tone2(740, 0, 0.09, 0.2 * g, out); tone2(1110, 0.07, 0.16, 0.2 * g, out); }
    else if (kind === 'rocket') { noiseNode(t0, 0.9, 'bandpass', 900, 0.7, 0.9 * g, out, 0.8); noiseNode(t0, 0.2, 'lowpass', 500, 0, 1.0 * g, out, 0.16); }
    else if (kind === 'fire') { noiseNode(t0, 0.9, 'lowpass', 380, 0, 0.32 * g, out, 0.8); }
    else if (kind === 'bounce') noiseNode(t0, 0.05, 'bandpass', 1400, 2, 0.3 * g, out, 0.04);
    else if (kind === 'click') noiseNode(t0, 0.03, 'highpass', 3000, 0, 0.25 * g, out, 0.02);
    else if (kind === 'reload') { noiseNode(t0, 0.05, 'bandpass', 2500, 2, 0.35 * g, out, 0.04); noiseNode(t0 + 0.35, 0.06, 'bandpass', 1800, 2, 0.4 * g, out, 0.05); noiseNode(t0 + 0.55, 0.05, 'bandpass', 3000, 2, 0.35 * g, out, 0.04); }
    else if (kind === 'pump') { noiseNode(t0, 0.07, 'bandpass', 1200, 1.5, 0.45 * g, out, 0.06); noiseNode(t0 + 0.16, 0.07, 'bandpass', 1600, 1.5, 0.45 * g, out, 0.06); }
    else if (kind === 'impact') noiseNode(t0, 0.06, 'highpass', 2500, 0, 0.35 * g, out, 0.05);
    else if (kind === 'metal') { noiseNode(t0, 0.05, 'highpass', 3000, 0, 0.4 * g, out, 0.04); const o = ac.createOscillator(), og = ac.createGain(); o.frequency.value = 2400 + Math.random() * 1500; og.gain.setValueAtTime(0.12 * g, t0); og.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.25); o.connect(og); og.connect(out); o.start(t0); o.stop(t0 + 0.3); }
    else if (kind === 'glass') { noiseNode(t0, 0.35, 'highpass', 4500, 0, 0.6 * g, out, 0.3); for (let i = 0; i < 4; i++) { const o = ac.createOscillator(), og = ac.createGain(); o.frequency.value = 3000 + Math.random() * 4000; const tt = t0 + Math.random() * 0.15; og.gain.setValueAtTime(0.06 * g, tt); og.gain.exponentialRampToValueAtTime(0.0001, tt + 0.15); o.connect(og); og.connect(out); o.start(tt); o.stop(tt + 0.2); } }
    else if (kind === 'whiz') { const o = ac.createOscillator(), og = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(2600, t0); o.frequency.exponentialRampToValueAtTime(700, t0 + 0.22); og.gain.setValueAtTime(0.0001, t0); og.gain.exponentialRampToValueAtTime(0.16 * v, t0 + 0.03); og.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24); o.connect(og); og.connect(out); o.start(t0); o.stop(t0 + 0.3); noiseNode(t0, 0.2, 'bandpass', 3500, 3, 0.12 * v, out, 0.18); }
    else if (kind === 'swing') noiseNode(t0, 0.2, 'bandpass', 900, 1.2, 0.3 * g, out, 0.18);
    else if (kind === 'punch') { noiseNode(t0, 0.08, 'lowpass', 500, 0, 0.9 * g, out, 0.07); }
    else if (kind === 'buy') { G.sfx.play('coin'); }
    else if (kind === 'vest') { noiseNode(t0, 0.18, 'bandpass', 700, 1, 0.5 * g, out, 0.15); noiseNode(t0 + 0.12, 0.1, 'highpass', 2000, 0, 0.25 * g, out, 0.08); }
    void P;
  }

  // ------------------------------------------------------------------ ray tests
  const HIT = { t: 0, kind: '', obj: null, n: new T.Vector3(), head: false, glass: false };
  function capsule(o, d, cx, cy, cz, r, h, best) {
    const fx = o.x - cx, fz = o.z - cz, a = d.x * d.x + d.z * d.z; if (a < 1e-9) return best;
    const b = 2 * (fx * d.x + fz * d.z), c = fx * fx + fz * fz - r * r, disc = b * b - 4 * a * c; if (disc < 0) return best;
    const t = (-b - Math.sqrt(disc)) / (2 * a); if (t < 0 || t >= best) return best;
    const y = o.y + d.y * t; if (y < cy || y > cy + h) return best;
    return t;
  }
  function carBox(o, d, v, best) { // oriented box ray test; sets HIT.n / glass
    const c = Math.cos(v.h), s = Math.sin(v.h), dx = o.x - v.x, dz = o.z - v.z;
    const lo = [dx * c - dz * s, o.y - v.y, dx * s + dz * c], ld = [d.x * c - d.z * s, d.y, d.x * s + d.z * c];
    const sc = v.sc || [1, 1, 1], bb = v.bbox, lo3 = bb ? [bb[0], bb[1], bb[2]] : [-0.95 * sc[0], 0.22, -2.35 * sc[2]], hi3 = bb ? [bb[3], bb[4], bb[5]] : [0.95 * sc[0], 1.46 * sc[1], 2.35 * sc[2]]; // [Veículos] v.bbox = local box of motos/buses/trucks
    let tmin = 0, tmax = best, ax = -1;
    for (let k = 0; k < 3; k++) {
      if (Math.abs(ld[k]) < 1e-9) { if (lo[k] < lo3[k] || lo[k] > hi3[k]) return best; continue; }
      let t1 = (lo3[k] - lo[k]) / ld[k], t2 = (hi3[k] - lo[k]) / ld[k]; if (t1 > t2) [t1, t2] = [t2, t1];
      if (t1 > tmin) { tmin = t1; ax = k; } tmax = Math.min(tmax, t2); if (tmin > tmax) return best;
    }
    if (ax < 0 || tmin >= best) return best;
    const sg = -Math.sign(ld[ax]); const ln = [0, 0, 0]; ln[ax] = sg;
    HIT.n.set(ln[0] * c + ln[2] * s, ln[1], -ln[0] * s + ln[2] * c); // back to world
    HIT.glass = lo[1] + ld[1] * tmin > (bb ? bb[6] || 99 : 0.95 * sc[1]);
    return tmin;
  }
  const _seen = new Set();
  function wallRay(o, d, best) { // AABB colliders along the ray (buildings, trees, lamps)
    _seen.clear(); let res = best;
    const steps = Math.ceil(best / 5) + 1;
    for (let k = 0; k <= steps; k++) {
      const t = k * 5; if (t > res + 5) break; const list = G.colsNear(o.x + d.x * t, o.z + d.z * t);
      for (const c of list) {
        if (_seen.has(c)) continue; _seen.add(c);
        let tmin = 0, tmax = res, ax = -1;
        const q = c.rot, qx = q && o.x - q.cx, qz = q && o.z - q.cz, lo = q ? [-q.hw, c.y0, -q.hd] : [c.x0, c.y0, c.z0], hi = q ? [q.hw, c.h, q.hd] : [c.x1, c.h, c.z1], oo = q ? [qx * q.c - qz * q.s, o.y, qx * q.s + qz * q.c] : [o.x, o.y, o.z], dd = q ? [d.x * q.c - d.z * q.s, d.y, d.x * q.s + d.z * q.c] : [d.x, d.y, d.z]; let ok = true;
        for (let i = 0; i < 3; i++) {
          if (Math.abs(dd[i]) < 1e-9) { if (oo[i] < lo[i] || oo[i] > hi[i]) { ok = false; break; } continue; }
          let t1 = (lo[i] - oo[i]) / dd[i], t2 = (hi[i] - oo[i]) / dd[i]; if (t1 > t2) [t1, t2] = [t2, t1];
          if (t1 > tmin) { tmin = t1; ax = i; } tmax = Math.min(tmax, t2); if (tmin > tmax) { ok = false; break; }
        }
        if (ok && ax >= 0 && tmin < res) { res = tmin; const nx = ax === 0 ? -Math.sign(dd[0]) : 0, nz = ax === 2 ? -Math.sign(dd[2]) : 0; HIT.n.set(q ? nx * q.c + nz * q.s : nx, ax === 1 ? -Math.sign(d.y) : 0, q ? -nx * q.s + nz * q.c : nz); }
      }
    }
    return res;
  }
  function groundRay(o, d, best) {
    let t = 0.3, prev = 0, step = 0.6;
    const above = (tt) => o.y + d.y * tt - Math.max(G.ground(o.x + d.x * tt, o.z + d.z * tt), G.WL);
    if (above(t) < 0) return best;
    while (t < best) {
      prev = t; t += step; step = Math.min(6, 0.5 + t * 0.05);
      if (t > best) t = best;
      if (above(t) < 0) { let a = prev, b = t; for (let i = 0; i < 7; i++) { const m = (a + b) / 2; if (above(m) < 0) b = m; else a = m; } return b; }
      if (t >= best) break;
    }
    return best;
  }
  // trace: returns HIT filled (t, kind, obj). ignore = shooter object (or 'player')
  function trace(o, d, range, ignore, opts = {}) {
    let best = range, kind = 'none', obj = null, glass = false; HIT.head = false; HIT.glass = false;
    const P = G.Player;
    // people
    for (const p of G.peds) {
      if (p === ignore || p.mode === 'off' || p.dead || !p.c) continue; const lying = p.fall && Math.abs(p.fall.ang || 0) > 0.8;
      const dx = p.x - o.x, dz = p.z - o.z; if (dx * d.x + dz * d.z < -1 || dx * dx + dz * dz > (best + 2) * (best + 2)) continue;
      const sc = p.sc || 1, t = lying ? capsule(o, d, p.x - Math.sin(p.h || 0) * 0.85, p.y || 0, p.z - Math.cos(p.h || 0) * 0.85, 0.7, 0.5, best) : capsule(o, d, p.x, p.y || 0, p.z, 0.3 * sc, (p.low ? 1.2 : 1.78) * sc, best);
      if (t < best) { best = t; kind = 'ped'; obj = p; HIT.head = !lying && o.y + d.y * t - (p.y || 0) > (p.low ? 0.95 : 1.5) * sc; }
    }
    const offs = G.Police && G.Police.officers;
    if (offs) for (const p of offs) {
      if (p === ignore || !p.active || p.dead || p.inCar) continue;
      const t = capsule(o, d, p.x, p.y, p.z, 0.32, p.crouch ? 1.2 : 1.8, best);
      if (t < best) { best = t; kind = 'cop'; obj = p; HIT.head = o.y + d.y * t - p.y > (p.crouch ? 0.95 : 1.55); }
    }
    for (const p of extraTargets) {
      if (p === ignore || p.dead) continue;
      const t = capsule(o, d, p.x, p.y, p.z, p.r || 0.3, p.hh || 1.78, best); if (t < best) { best = t; kind = p.kind || 'ped'; obj = p; HIT.head = !p.r && o.y + d.y * t - p.y > 1.52; } // r/hh: big targets (military.js)
    }
    if (ignore !== 'player' && P && !P.vehicle && !(G.Health && G.Health.dead)) {
      const t = capsule(o, d, P.x, P.y, P.z, 0.34, 1.8, best); if (t < best) { best = t; kind = 'player'; obj = P; }
    }
    // cars
    const n0 = _t2.copy(HIT.n);
    if (G.Veh) for (const v of G.Veh.list) {
      if (v.hidden || (v.kind !== 'car' && !v.bbox) || v === opts.ignoreCar || (ignore === 'player' && P && P.vehicle === v)) continue;
      const dx = v.x - o.x, dz = v.z - o.z, rr = v.hl ? v.hl + 2 : 4; if (dx * dx + dz * dz > (best + rr) * (best + rr) || dx * d.x + dz * d.z < -rr) continue;
      const t = carBox(o, d, v, best);
      if (t < best) { best = t; kind = P && P.vehicle === v ? 'playercar' : 'car'; obj = v; n0.copy(HIT.n); glass = HIT.glass; }
    }
    HIT.n.copy(n0); HIT.glass = glass;
    // walls (only up to what we already hit)
    const tw = wallRay(o, d, best); if (tw < best) { best = tw; kind = 'wall'; obj = null; }
    if (kind !== 'wall') HIT.n.copy(n0);
    const tg = groundRay(o, d, best); if (tg < best) { best = tg; kind = o.y + d.y * tg < G.waterY(o.x + d.x * tg, o.z + d.z * tg) + 0.05 && G.isDeepWater(o.x + d.x * tg, o.z + d.z * tg, 0.2) ? 'water' : 'ground'; obj = null; HIT.n.set(0, 1, 0); }
    HIT.t = best; HIT.kind = kind; HIT.obj = obj;
    return HIT;
  }
  const extraTargets = []; // other modules may push {x,y,z,dead,kind,damage(dmg,dir,src)}

  // ------------------------------------------------------------------ damage
  const _hp = new T.Vector3();
  function witnesses(x, z, r) { let n = 0; for (const p of G.peds) if (p.mode !== 'off' && !p.dead && Math.abs(p.x - x) < r && Math.abs(p.z - z) < r) n++; return n; }
  function panic(x, z, r, shooter) {
    for (const p of G.peds) {
      if (p.mode === 'off' || p.dead || p === shooter || p.armed) continue;
      const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (d > r) continue;
      p.flee = 7 + Math.random() * 4; p.wait = 0; p.lookH = null;
      if (p.mode === 'beach') { p.mode = 'prom'; p.lane = G.PROM.x0 + 2 + Math.random() * 12; p.dir = dz > 0 ? 1 : -1; p.sp = 1.3; }
      if (G.Tat && G.Tat.isCop(p.role)) { p.flee = 0; if (shooter === 'player' && d < 45) G.Tat.alarm(x, z); continue; } if (G.Tat) G.Tat.scare(p, d);
      if (p.sp < 1.1) p.sp = 1.2 + Math.random() * 0.3;
      const k = 25 / (d || 1); p.tx = p.x + dx * k + (Math.random() - 0.5) * 8; p.tz = p.z + dz * k + (Math.random() - 0.5) * 8; p.crossing = false; p.atCorner = null;
      if (p.c && p.c.root) p.c.root.rotation.x = 0;
      // some civilians fight back (GTA-style): rare, only men, only if close
      if (shooter === 'player' && !p.armedTried && p.kind === 'man' && d < 22 && Math.random() < 0.06) { p.armedTried = true; armPed(p); }
    }
  }
  const FL = []; // people flinching right now
  function updateFlinch(dt) {
    for (let i = FL.length - 1; i >= 0; i--) { const p = FL[i]; p.flT -= dt; const r = p.c && p.c.root;
      if (p.fall || p.dead || !r) { FL.splice(i, 1); continue; }
      const fk = p.flT > 0 ? Math.sin((p.flT / 0.28) * Math.PI) : 0, low = (p.hitY || 1.2) < 0.8; r.rotation.x = -(p.flB || 1) * (low ? -0.2 : 0.26) * fk; r.rotation.z = (p.hitS || 0) * (low ? 0.1 : 0.17) * fk; // pushed the way the bullet goes, over the side that was hit; a leg shot folds him forward
      if (p.flT > 0 && G.People?.visualHead) { const f = G.clamp(1 - p.flT / 0.28, 0, 1); G.People.visualHead(p.c, p.flHead ? 'hitHead' : 'hit', f, 0.8 * Math.sin(Math.PI * f)); }
      if (p.flT <= 0) FL.splice(i, 1); }
  }
  function damagePed(p, dmg, d, src, head) {
    if (head) dmg *= 2.4;
    p.hp = (p.hp == null ? 100 : p.hp) - dmg;
    const byPlayer = src === 'player';
    if (p.hp <= 0) {
      p.dead = true; p.armed = null;
      G.People.startFall(p, d.x * 3.5, d.z * 3.5); p.fall.lie = 1e9; p.fall.vy = 1; p.flee = 0;
      if (byPlayer && G.crime) G.crime(0.5, 'kill');
    } else {
      // light hits: flinch (short stagger, spoils the aim); heavy or repeated hits knock him down
      p.hurtN = (p.hurtN || 0) + dmg;
      if (!p.fall && (dmg >= 45 || p.hurtN > (byPlayer && !head && p.hitY < 0.8 ? 30 : 60))) { p.hurtN = 0; if (p.hit) p.hit(d.x * 4, d.z * 4); else G.People.startFall(p, d.x * 4, d.z * 4); if (p.fall && p.armed) p.fall.lie = Math.min(p.fall.lie, 1.4); }
      else if (!p.fall) { p.flT = 0.28; p.flHead = !!head; p.flB = d.x * Math.sin(p.h || 0) + d.z * Math.cos(p.h || 0) > 0 ? -1 : 1; p.x += d.x * 0.12; p.z += d.z * 0.12; if (!FL.includes(p)) FL.push(p); if (p.armed) { p.armed.cd = Math.max(p.armed.cd, 0.35) + 0.1; p.armed.shake = 0.6; } }
      if (byPlayer && G.crime) G.crime(0.3, 'hurt');
      if (byPlayer && !p.armedTried && p.kind === 'man' && Math.random() < 0.15) { p.armedTried = true; p._armAfterFall = true; }
    }
  }
  // damage over distance: buckshot dies quickly, pistols and submachine guns fade, rifles hold, precision rifles don't care. [full damage up to (share of range), what is left at the end]
  const QUEDA = (w) => (w.pellets ? [0.2, 0.22] : w.scope || w.rocket ? [1, 1] : w.hold === 'pistol' ? [0.3, 0.5] : w.id === 'smg' ? [0.35, 0.55] : [0.45, 0.72]);
  function queda(w, t) { const q = w._q || (w._q = QUEDA(w)), k = G.clamp((t / w.range - q[0]) / Math.max(0.01, 1 - q[0]), 0, 1); return 1 + (q[1] - 1) * k; }
  function applyHit(h, o, d, w, src, dmgMul = 1) {
    const end = _hp.copy(o).addScaledVector(d, h.t), byPlayer = src === 'player';
    const dmg = w.dmg * dmgMul * queda(w, h.t); h.dmg = dmg * (h.head ? 2.4 : 1);
    if (h.kind === 'ped' || h.kind === 'cop') { const q = h.obj; q.hitY = end.y - (q.y || 0); q.hitS = Math.sign((end.x - q.x) * Math.cos(q.h || 0) - (end.z - q.z) * Math.sin(q.h || 0)) || 1; }
    if (h.kind === 'ped') { damagePed(h.obj, dmg, d, src, h.head); puff(end, '#8a3a34', 0.24, 0.3, 0.1); sound('punch', end.x, end.y, end.z, 0.6); }
    else if (h.kind === 'cop') { if (h.obj.damage) h.obj.damage(dmg * (h.head ? 2.4 : 1), d, src, h.head); puff(end, '#7f4a4a', 0.24, 0.3, 0.1); sound('punch', end.x, end.y, end.z, 0.6); }
    else if (h.kind === 'player') { if (G.Health) G.Health.damage(dmg * 0.55, 'tiro'); hitFrom(o.x, o.z); vib(45); G.shake(0.22); puff(end, '#b9b0a2', 0.22, 0.3, 0.2); }
    else if (h.kind === 'playercar') {
      sparks(end, 6, h.n, '#ffcf70', 3); if (h.glass) { sound('glass', end.x, end.y, end.z); sparks(end, 10, h.n, '#cfe8ff', 2); }
      else sound('metal', end.x, end.y, end.z);
      if (G.Health) G.Health.damage(dmg * (h.glass ? 0.45 : 0.18), 'tiro'); hitFrom(o.x, o.z); G.shake(0.12);
    } else if (h.kind === 'car') {
      sparks(end, 8, h.n, '#ffcf70', 3.5); sound(h.glass ? 'glass' : 'metal', end.x, end.y, end.z, 0.8);
      const v = h.obj; if (G.Veh.damage) G.Veh.damage(v, dmg, end, { glass: h.glass, src, n: h.n, bullet: true }); else { v.shotDmg = (v.shotDmg || 0) + dmg; if (h.glass && !v.glassBroken) v.glassBroken = true; }
      if (!G.Veh.damage && v.shotDmg > 1400 && !v.burnt && !v.cop) { v.burnt = true; G.Veh.recolor(v, '#1b1a19'); explode(new T.Vector3(v.x, v.y + 0.8, v.z), src); }
      if (byPlayer && v.mode === 'traffic' && Math.random() < 0.6) { v.stun = 3; }
    } else if (h.kind === 'wall') { decal(end, h.n); sparks(end, 5, h.n, '#ffd080', 3); puff(end, '#b6aea0', 0.55, 0.8, 0.25); sound('impact', end.x, end.y, end.z, 0.8); if (Math.random() < 0.14) sound('ricochet', end.x, end.y, end.z, 1); }
    else if (h.kind === 'ground') { decal(end, h.n); const sand = end.x > G.PROM.x1 && end.x < G.coastX(end.z) + 5; puff(end, sand ? '#d9c39a' : '#9a948a', sand ? 0.9 : 0.55, 0.9, 0.5); sparks(end, sand ? 0 : 3, h.n, '#ffd080', 2.5); sound(sand || surfSoft(end.x, end.z) ? 'terra' : 'concreto', end.x, end.y, end.z, 0.8); }
    else if (h.kind === 'water') { puff(end, '#eef6ff', 0.9, 0.7, 1.4); sound('agua', end.x, end.y, end.z, 0.8); }
    else if (h.obj && h.obj.damage) h.obj.damage(dmg, d, src, h.head);
    return end;
  }
  const hitFrom = (x, z) => { if (G.Health && G.Health.hitFrom) G.Health.hitFrom(x, z); }; // damage direction arc
  const vib = (ms) => { if ((!G.CFG || G.CFG.vib) && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {} };
  const surfSoft = (x, z) => !!(G.Drive && G.Drive.surface(x, z)[2]); // grass, sand, dirt
  // a gun fires: effects + sound + hit
  const _o = new T.Vector3(), _d2 = new T.Vector3();
  function shot(o, d, w, src, opts = {}) {
    const h = trace(o, d, w.range, src === 'player' ? 'player' : src, opts);
    const end = applyHit(h, o, d, w, src, opts.dmgMul); if (G.Gas) G.Gas.tiro(end, src);
    if (Math.random() < (opts.tracer ?? 0.45)) { if (opts.from) { const v = _t2.subVectors(end, opts.from), l = v.length(); tracer(opts.from, v.multiplyScalar(1 / (l || 1)).clone(), l); } else tracer(o, d, h.t); }
    // near miss: whiz past the player's head
    const P = G.Player;
    if (src !== 'player' && h.kind !== 'player' && h.kind !== 'playercar' && P) {
      const px = P.x - o.x, py = P.y + 1.5 - o.y, pz = P.z - o.z, tp = px * d.x + py * d.y + pz * d.z;
      if (tp > 0 && tp < h.t) { const cx = px - d.x * tp, cy = py - d.y * tp, cz = pz - d.z * tp; if (cx * cx + cy * cy + cz * cz < 6) sound('whiz', null, null, null, 0.8); }
    }
    return end;
  }
  // NPC (cops / armed peds) fire at a point with a gaussian aim error (sigma metres)
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.15;
  function npcFire(src, muzzle, wid, aim, sigma, opts = {}) {
    const w = W[wid] || W.glock;
    const n = w.pellets || 1;
    gunSound(w, muzzle.x, muzzle.y, muzzle.z, false);
    _d2.subVectors(aim, muzzle); const dist = _d2.length(); _d2.normalize();
    muzzleFlash(muzzle, _d2, w.hold === 'rifle' ? 0.55 : 0.4);
    for (let i = 0; i < n; i++) {
      _t1.copy(aim).add(_t2.set(gauss() * sigma, gauss() * sigma * 0.8, gauss() * sigma));
      const dd = _o.subVectors(_t1, muzzle).normalize();
      if (n > 1) dd.x += (Math.random() - 0.5) * w.spread, dd.y += (Math.random() - 0.5) * w.spread, dd.z += (Math.random() - 0.5) * w.spread;
      shot(muzzle, dd.normalize().clone(), w, src, { tracer: 0.6, dmgMul: opts.dmgMul ?? 1, ignoreCar: opts.ignoreCar });
    }
    void dist;
  }

  // ------------------------------------------------------------------ armed civilians (fight back)
  const pedGuns = [];
  function armPed(p, wid, opt = {}) {
    if (!p.c || p.dead || p.armed) return; wid = wid || (Math.random() < 0.7 ? 'glock' : 'taurus');
    if (pedGuns.filter((x) => x.owner).length >= 9) return; let g = pedGuns.find((x) => !x.owner && x.wid === wid); if (!g) { g = { m: makeGun(wid), owner: null, wid }; pedGuns.push(g); }
    g.owner = p; p.armed = { g, t: opt.t || 10 + Math.random() * 6, cd: 0.5 + Math.random() * 0.5, cop: opt.cop, burst: 0 }; p.tac = null; p.fear = null;
    if (G.pedVoice && !opt.cop) G.pedVoice(p, true);
  }
  function updateArmedPeds(dt) {
    const P = G.Player;
    for (const g of pedGuns) {
      const p = g.owner; if (!p) { g.m.visible = false; continue; }
      if (p._armAfterFall && !p.fall) { p._armAfterFall = false; }
      if (!p.armed || p.dead || p.mode === 'off') { if (p.dead && p.armed && G.Combat.dropGun) G.Combat.dropGun(g.wid, p.x + 0.4, p.z + 0.3); p.armed = null; G.Tat.done(p); g.owner = null; g.m.visible = false; continue; }
      const a = p.armed, o = P.vehicle || P, dx = o.x - p.x, dz = o.z - p.z, dist = Math.hypot(dx, dz); a.t -= dt;
      if (a.t <= 0 || (G.Health && G.Health.dead) || dist > 90) { p.armed = null; G.Tat.done(p); g.owner = null; g.m.visible = false; if (!a.cop) p.flee = 8; continue; }
      if (p.fall) { g.m.visible = false; continue; }
      const c = p.c, w = W[g.wid], rifle = w.hold === 'rifle'; p.wait = 0.3; p.flee = 0;
      const q = G.Tat.step(p, { x: o.x, y: P.vehicle ? o.y : P.y, z: o.z }, dt, { cop: a.cop, brave: a.cop ? 0.7 : 0.4, adv: a.cop ? 11 : 15 });
      p.h += G.angD(p.h, q.face) * Math.min(1, dt * 11); p.lookH = p.h; c.root.position.set(p.x, p.y, p.z); c.root.rotation.set(0, p.h, 0); c.root.visible = dist < 75;
      if (!c.root.visible) { g.m.visible = false; continue; }
      G.Tat.anim(c, q.sp, q.crouch, dt); c.mix.update(dt); g.m.visible = true;
      const dir = _o.set(dx, (P.vehicle ? o.y + 1 : P.y + (P.swim ? 0.1 : 1.3)) - (p.y + (q.crouch ? 1.0 : 1.45)), dz).normalize().clone();
      if (Math.abs(G.angD(p.h, Math.atan2(dx, dz))) > 1.2) { dir.set(Math.sin(p.h), 0, Math.cos(p.h)); q.aim = q.fire = false; }
      pose(c, { mode: q.aim ? 'aim' : 'low', dir, gun: g.m, hold: rifle ? 'rifle' : 'pistol' });
      if (!q.fire || dist > 50) continue; a.cd -= dt;
      if (a.cd <= 0) {
        if (a.burst <= 0) { a.burst = g.wid === 'boito' ? 1 : rifle ? 3 + ((Math.random() * 3) | 0) : 2 + ((Math.random() * 3) | 0); }
        g.m.updateMatrixWorld(true); const mz = g.m.localToWorld(_t1.set(0, 0.035, w.muzzle)).clone(), at = new T.Vector3(o.x, P.vehicle ? o.y + 1.0 : P.y + 1.25, o.z);
        if (G.rayCols(mz.x, mz.y, mz.z, at.x, at.y, at.z) > 0.96) npcFire(p, mz, g.wid, at, 0.34 + dist * 0.028 + Math.hypot(P.vx || 0, P.vz || 0) * 0.05 + (a.shake || 0), { dmgMul: a.cop ? 0.45 : 0.5 }); a.shake = 0;
        a.burst--; a.cd = a.burst > 0 ? (rifle ? 0.12 : 0.28 + Math.random() * 0.15) : 0.7 + Math.random() * 0.9;
      }
    }
  }

  // ------------------------------------------------------------------ grenades + explosions (fictional, no gore)
  const NADES = [], ROCKETS = [], FIRES = [];
  const throwVel = (d, out) => out.set(d.x * 15, d.y * 15 + 5.5, d.z * 15);
  function throwNade(P) {
    const id = S.cur, r = rig(P.c); P.c.root.updateMatrixWorld(true); const p = bpos(r.rh, new T.Vector3());
    const d = S.throwDir || new T.Vector3(Math.sin(S.faceH), 0.2, Math.cos(S.faceH));
    const m = makeGun(id); m.visible = true; m.position.copy(p);
    NADES.push({ m, id, p, v: throwVel(d, new T.Vector3()), t: W[id].fire ? 6 : 2.3, src: 'player', spin: new T.Vector3(4 + Math.random() * 6, Math.random() * 9, 0) });
    const a = S.owned[id]; if (a && a.mag <= 0 && a.res > 0) { a.mag = 1; a.res--; }
    persist();
  }
  function rocket(o, d, src) { const m = makeGun('granada'); m.visible = true; m.scale.setScalar(1.6); ROCKETS.push({ m, p: o.clone(), d: d.clone(), t: 6, src, tr: 0 }); sound('rocket', o.x, o.y, o.z, 1); for (let k = 0; k < 4; k++) puff(_t2.copy(o).addScaledVector(d, -0.9 - k * 0.5), '#d8d4cc', 1.2 + k * 0.3, 0.9, 0.3); }
  function burn(p, src) { FIRES.push({ x: p.x, y: G.ground(p.x, p.z), z: p.z, t: 7, k: 0, n: 0, src, hit: new Set() }); sound('glass', p.x, p.y, p.z, 1); sound('fire', p.x, p.y, p.z, 1.4); panic(p.x, p.z, 35, src); if (src === 'player' && G.crime) G.crime(0.4, 'explosion'); }
  // flames of a molotov: opaque-looking sprites (additive ones vanish over bright sand)
  let FLS = null; const NFL = 14;
  function drawFires() {
    if (!FLS) { if (!FIRES.length) return;
      const c = G.cv(64, 96), g = c.getContext('2d'); for (const [w, h, col] of [[26, 88, 'rgba(255,84,10,.75)'], [19, 66, 'rgba(255,150,20,.9)'], [11, 42, 'rgba(255,236,140,1)']]) { g.fillStyle = col; g.filter = 'blur(3px)'; g.beginPath(); g.moveTo(32, 94 - h); g.bezierCurveTo(32 + w * 0.5, 94 - h * 0.6, 32 + w * 1.25, 92, 32, 92); g.bezierCurveTo(32 - w * 1.25, 92, 32 - w * 0.5, 94 - h * 0.6, 32, 94 - h); g.fill(); }
      const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; FLS = []; for (let i = 0; i < NFL * 3; i++) { const q = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false })); q.center.set(0.5, 0.04); q.visible = false; G.scene.add(q); G.noReflect.push(q); FLS.push(q); } }
    for (let k = 0; k < 3; k++) { const f = FIRES[FIRES.length - 1 - k];
      for (let i = 0; i < NFL; i++) { const q = FLS[k * NFL + i]; q.visible = !!f; if (!f) continue; const a = i * 2.4, r = Math.sqrt(i / NFL) * 2.7, b = Math.min(1, (7 - f.t) * 5, f.t / 1.2), fl = 0.75 + 0.25 * Math.sin(G.clock * 11 + i * 1.9) + 0.12 * Math.sin(G.clock * 23 + i), x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r;
        if (!f.g) f.g = []; if (f.g[i] === undefined) f.g[i] = G.ground(x, z); q.position.set(x, f.g[i], z); const h = (1.55 - r * 0.28) * b * fl; q.scale.set(h * 0.72, h, 1); } }
  }
  const blast = (p) => { const fx = G.Veh && G.Veh.fx; if (fx && fx.fireball) fx.fireball(p.x, p.y, p.z, 1); };
  function updateFires(dt) {
    for (let i = ROCKETS.length - 1; i >= 0; i--) {
      const r = ROCKETS[i], st = 60 * dt; r.t -= dt; const h = trace(r.p, r.d, st, 'player'), hit = h.kind !== 'none', at = hit ? Math.max(0, h.t - 0.3) : st;
      r.p.addScaledVector(r.d, at); r.m.position.copy(r.p); r.m.lookAt(_t1.copy(r.p).add(r.d)); r.m.rotateX(Math.PI / 2);
      r.tr -= dt; if (r.tr <= 0) { r.tr = 0.03; puff(_t1.copy(r.p).addScaledVector(r.d, -0.6), '#cfcbc4', 0.9, 0.9, 0.25); muzzleFlash(_t1, _t2.copy(r.d).negate(), 0.5); }
      if (hit || r.t <= 0 || r.p.y < G.ground(r.p.x, r.p.z)) { blast(r.p); explode(r.p.clone(), r.src); G.scene.remove(r.m); ROCKETS.splice(i, 1); }
    }
    for (let i = FIRES.length - 1; i >= 0; i--) {
      const f = FIRES[i], R = 3.1; f.t -= dt; f.n += dt * 26; f.k -= dt; const k = Math.min(1, f.t / 1.5), fl = G.Veh && G.Veh.fx && G.Veh.fx.flame;
      while (f.n > 1) { f.n--; const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * R * k, x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r; if (fl) fl(x, G.ground(x, z) + 0.05, z, 0.7); else puff(_t1.set(x, G.ground(x, z) + 0.3, z), '#ff8a2a', 1, 0.5, 1.6); }
      if (f.k <= 0) { f.k = 0.4; if (Math.random() < 0.6) sound('fire', f.x, f.y, f.z, 0.8);
        const hurt = (o, fn) => { const d = Math.hypot(o.x - f.x, o.z - f.z); if (d > R + 0.3 || Math.abs((o.y || 0) - f.y) > 2) return; const first = !f.hit.has(o); f.hit.add(o); fn(_t1.set(o.x - f.x, 0, o.z - f.z).normalize(), first ? f.src : 'fogo'); if (f.src === 'player') hitMarker(o.dead, false, !o.dead); };
        for (const q of G.peds) if (q.mode !== 'off' && !q.dead && q.c) hurt(q, (d, s) => damagePed(q, 16, d, s, false));
        for (const q of (G.Police ? G.Police.officers : [])) if (q.active && !q.dead && !q.inCar) hurt(q, (d, s) => q.damage(16, d, s, false));
        const P = G.Player; if (!P.vehicle && Math.hypot(P.x - f.x, P.z - f.z) < R * 0.9 && Math.abs(P.y - f.y) < 1.5 && G.Health) { G.Health.damage(6, 'fogo'); hitFrom(f.x, f.z); }
        if (G.Veh && G.Veh.damage) for (const v of G.Veh.list) if (!v.hidden && Math.hypot(v.x - f.x, v.z - f.z) < R + 1) G.Veh.damage(v, 45, f, { src: f.src, blast: true });
      }
      if (f.t <= 0) FIRES.splice(i, 1);
    }
    drawFires();
  }
  function updateNades(dt) {
    for (let i = NADES.length - 1; i >= 0; i--) {
      const n = NADES[i]; n.t -= dt;
      n.v.y -= 9.8 * dt; n.p.addScaledVector(n.v, dt);
      const g = G.ground(n.p.x, n.p.z) + 0.04; if (n.id === 'molotov') { let on = n.p.y < g || !!G.pushOut({ x: n.p.x, z: n.p.z }, 0.05, n.p.y); if (!on) for (const t of targetsList()) if (Math.hypot(t.x - n.p.x, t.z - n.p.z) < 0.5 && Math.abs(t.y - n.p.y) < 0.9) { on = true; break; } if (on || n.t <= 0) { burn(n.p, n.src); G.scene.remove(n.m); NADES.splice(i, 1); continue; } }
      if (n.p.y < g) { n.p.y = g; if (n.v.y < -1.5) sound('bounce', n.p.x, n.p.y, n.p.z, 0.6); n.v.y = Math.abs(n.v.y) * 0.3; n.v.x *= 0.55; n.v.z *= 0.55; }
      const hit = G.pushOut(n.p, 0.05, n.p.y); if (hit) { const vn = n.v.x * hit.x + n.v.z * hit.z; if (vn < 0) { n.v.x -= hit.x * vn * 1.5; n.v.z -= hit.z * vn * 1.5; } }
      if (G.Veh) { const v = G.Veh.pushOut(n.p, 0.05); if (v) { n.v.x *= -0.4; n.v.z *= -0.4; } }
      n.m.position.copy(n.p); n.m.rotation.x += n.spin.x * dt; n.m.rotation.z += n.spin.y * dt;
      if (n.t <= 0) { blast(n.p); explode(n.p.clone(), n.src); G.scene.remove(n.m); NADES.splice(i, 1); }
    }
  }
  function explode(p, src) { if (G.Gas) G.Gas.fogo(p.x, p.z, 5, src); if (G.Fis) G.Fis.blast(p, 9);
    const byP = src === 'player';
    for (let k = 0; k < 3; k++) muzzleFlash(_t1.copy(p).add(_t2.set((Math.random() - 0.5) * 1.5, 0.6 + Math.random(), (Math.random() - 0.5) * 1.5)), UP, 5 + Math.random() * 3);
    for (let k = 0; k < 6; k++) puff(_t1.copy(p).add(_t2.set((Math.random() - 0.5) * 2.5, 0.5 + Math.random() * 1.5, (Math.random() - 0.5) * 2.5)), k < 2 ? '#ff9a3a' : '#3b3733', 3 + Math.random() * 3, 1.8 + Math.random() * 1.5, 1.6);
    sparks(p, 50, UP, '#ffb24a', 9); decal(p, UP, 9);
    sound('boom', p.x, p.y, p.z, 1.2);
    const cp = G.camera.position, dc = cp.distanceTo(p); G.shake(G.clamp(1.4 - dc / 40, 0, 1));
    const R = 8; let hits = 0, kills = 0; const tally = (o) => { if (byP) { hits++; if (o.dead) kills++; } };
    for (const q of G.peds) { if (q.mode === 'off' || q.dead) continue; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < R) damagePed(q, 190 * (1 - d / R), _t1.set(q.x - p.x, 0, q.z - p.z).normalize(), src, false), tally(q); }
    const offs = G.Police ? G.Police.officers : []; for (const o of offs) { if (!o.active || o.dead || o.inCar) continue; const d = Math.hypot(o.x - p.x, o.z - p.z); if (d < R) o.damage(200 * (1 - d / R), _t1.set(o.x - p.x, 0, o.z - p.z).normalize(), src, false), tally(o); }
    for (const t of extraTargets) { if (t.dead || !t.damage) continue; const d = Math.hypot(t.x - p.x, t.z - p.z); if (d < R + (t.r || 0)) t.damage(190 * (1 - Math.max(0, d - (t.r || 0)) / R), _t1.set(t.x - p.x, 0, t.z - p.z).normalize(), src, false, true), tally(t); } if (hits) hitMarker(kills > 0); // 5th arg: explosion
    const P = G.Player, po = P.vehicle || P, dp = Math.hypot(po.x - p.x, po.z - p.z);
    if (dp < R && G.Health) { G.Health.damage(150 * (1 - dp / R) * (P.vehicle ? 0.5 : 1), 'explosao'), hitFrom(p.x, p.z); if (!P.vehicle && P.hit && dp < 5) P.hit((P.x - p.x) * 3, (P.z - p.z) * 3); }
    if (G.Veh) for (const v of G.Veh.list) {
      if (v.hidden || (v.kind !== 'car' && !v.bbox) || v.burnt === 2) continue; const dx = v.x - p.x, dz = v.z - p.z, d = Math.hypot(dx, dz); if (d > R) continue;
      const k = 1 - d / R; if (v.mode === 'traffic') { v.mode = 'parked'; v.touched = true; v.pg = G.smoothGround(v.x, v.z); }
      v.vy = (v.vy || 0) + 7 * k; v.vx += dx / (d || 1) * 7 * k; v.vz += dz / (d || 1) * 7 * k; v.spin = (v.spin || 0) + (Math.random() - 0.5) * 3 * k; v.air = 0.05;
      if (G.Veh.damage) { G.Veh.damage(v, 900 * k, p, { src, blast: true }); continue; }
      v.shotDmg = (v.shotDmg || 0) + 900 * k;
      if (v.shotDmg > 1000 && !v.burnt) { v.burnt = true; setTimeout(() => { G.Veh.recolor(v, '#1b1a19'); explode(new T.Vector3(v.x, v.y + 0.8, v.z), src); }, 350 + Math.random() * 400); }
    }
    if (byP && G.crime) G.crime(0.5, 'explosion');
    panic(p.x, p.z, 80, src);
  }

  // ------------------------------------------------------------------ player arsenal
  const S = { owned: {}, cur: 'glock', last: 'punho', adsK: 0, readyK: 0, fire: 0, press: 0, near: null, snapT: 0, recP: 0, recY: 0, shotN: 0, nadeAim: false, legOn: false, legH: 0, dragT: 0, pMin: -0.25, over: false, cd: 0, reload: 0, aimHeld: false, fireHeld: false, aimK: 0, lock: null, hipT: 0, kick: 0, kickV: 0, swingT: -1, swingHit: false, firePressed: false, heat: 0, gun: null, gunId: null, vest: null, lastShotT: -99 };
  function load() {
    try { const s = JSON.parse(localStorage.getItem('solmar_arms') || 'null'); if (s && s.owned) { S.owned = s.owned; for (const k in S.owned) if (!W[k]) delete S.owned[k]; S.cur = s.cur in S.owned ? s.cur : 'glock'; S.last = s.last in S.owned && s.last !== S.cur ? s.last : 'punho'; } } catch (e) {}
    S.owned.punho = S.owned.punho || {};
    if (!S.owned.glock) S.owned.glock = { mag: 17, res: 51 };
    if (QS.get('allguns') || TEST) for (const k of ORDER) if (!S.owned[k] && W[k].mag) S.owned[k] = { mag: W[k].mag, res: W[k].mag * 3 }; else if (!S.owned[k]) S.owned[k] = {};
    if (TEST && QS.get('gun')) S.cur = QS.get('gun');
  }
  const persist = () => { try { localStorage.setItem('solmar_arms', JSON.stringify({ owned: S.owned, cur: S.cur, last: S.last })); } catch (e) {} };
  function give(id, ammo) {
    const w = W[id]; if (!w) return;
    if (!S.owned[id]) S.owned[id] = w.mag ? { mag: w.mag, res: Math.max(0, (ammo ?? w.ammo) - w.mag) } : {};
    else if (w.mag) S.owned[id].res += ammo ?? w.ammo;
    persist(); refreshChip();
  }
  function select(id) {
    if (!S.owned[id] || id === S.cur) return;
    S.last = S.cur; S.cur = id; S.reload = 0; S.swingT = -1; S.nadeAim = false; S.autoRel = 0; S.adsK = 0; S.hipT = 0; S.shotN = 0; if (W[id].melee) S.aimHeld = false; S.cd = Math.max(S.cd, 0.42); S.drawT = W[id].melee || W[id].throwable ? 0 : 0.42; persist(); refreshChip(); sound('draw', null, null, null, 0.8);
  }
  function cycle(k = 1) { const own = ORDER.filter((x) => S.owned[x]); const i = own.indexOf(S.cur); select(own[(i + k + own.length) % own.length]); }
  const swap = () => (S.last !== S.cur && S.owned[S.last] ? select(S.last) : cycle(1)); // chip: the last two weapons
  function startReload() {
    const w = W[S.cur], a = S.owned[S.cur]; if (!w.mag || w.noReload || !a || a.mag >= w.mag || a.res <= 0 || S.reload > 0) return;
    S.reload = w.reload; S.relK = 0;
  }
  // the reload is heard in the order the hands do it: [share of the reload, sound]
  const RSTEP = { pistol: [[0.08, 'magOut'], [0.5, 'magIn'], [0.84, 'bolt']], revolver: [[0.06, 'magOut'], [0.2, 'casing', 1.2], [0.4, 'round'], [0.52, 'round'], [0.64, 'round'], [0.88, 'magIn']], rifle: [[0.1, 'magOut'], [0.52, 'magIn'], [0.82, 'bolt']], bolt: [[0.05, 'bolt'], [0.22, 'magOut'], [0.55, 'magIn'], [0.85, 'bolt']], belt: [[0.05, 'bolt'], [0.2, 'magOut'], [0.5, 'magIn'], [0.62, 'round'], [0.7, 'round'], [0.88, 'bolt']] };
  function reloadSteps(w) {
    const f = 1 - Math.max(0, S.reload) / w.reload, id = S.cur, L = id === 'boito' ? null : id === 'lanca' ? RSTEP.rifle.slice(1) : RSTEP[id === 'auto12' ? 'rifle' : RSTYLE(id)] || RSTEP.rifle;
    if (!L) { const n = Math.min(w.mag - S.owned[id].mag, S.owned[id].res), k = f > 0.9 ? n + 1 : Math.floor(f / 0.88 * n + 0.6); if (k > S.relK) { S.relK = k; sound(k > n ? 'pump' : 'round', null, null, null, 0.9); } return; } // one shell at a time, then the pump
    while (S.relK < L.length && f >= L[S.relK][0]) { sound(L[S.relK][1], null, null, null, L[S.relK][2] || 0.9); S.relK++; }
  }
  function endReload(f = 1) { const w = W[S.cur], a = S.owned[S.cur], n = Math.min(Math.ceil((w.mag - a.mag) * f), a.res); a.mag += n; a.res -= n; S.reload = 0; persist(); }

  // ------------------------------------------------------------------ HUD (buttons, chip, crosshair, wheel, shop)
  const css = document.createElement('style');
  css.textContent = `
  .cbB{position:absolute;pointer-events:auto;border-radius:50%;background:var(--glass,rgba(20,24,34,.38));backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);border:2px solid rgba(255,255,255,.6);display:none;place-items:center;font:700 13px/1.05 "Barlow Condensed",sans-serif;letter-spacing:.5px;text-shadow:0 1px 2px #000;touch-action:none;text-align:center;color:#fff;user-select:none;-webkit-user-select:none}
  .cbB.on{background:rgba(255,255,255,.35)} .cbB svg{width:38%;height:38%;display:block;margin:0 auto 2px}
  #cbFire{right:104px;bottom:92px;width:98px;height:98px;border-color:rgba(255,255,255,.85);background:rgba(170,34,22,.42)} #cbFire.on{background:rgba(255,70,45,.6);transform:scale(.94)}
  #cbFire2{position:absolute;left:max(30px,calc(env(safe-area-inset-left) + 30px));bottom:max(230px,calc(env(safe-area-inset-bottom) + 230px));width:68px;height:68px;border-color:rgba(255,255,255,.75);background:rgba(170,34,22,.36)} #cbFire2.on{background:rgba(255,70,45,.6)}
  #cbFire svg,#cbFire2 svg{width:52%;height:52%;margin:0} #cbAim svg{width:54%;height:54%;margin:0}
  #cbAim{right:8px;bottom:112px;width:72px;height:72px} #cbAim.on{background:rgba(255,210,63,.45);border-color:#ffd23f}
  #cbRel{right:44px;bottom:196px;width:56px;height:56px;border-color:transparent;--p:1} #cbRel svg{width:50%;height:50%;margin:0}
  #cbRel:before{content:'';position:absolute;inset:-2px;border-radius:50%;background:conic-gradient(#ffd23f calc(var(--p)*360deg),rgba(255,255,255,.28) 0);-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3.5px));mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3.5px))}
  #cbRel.idle:before{background:rgba(255,255,255,.6)} #cbRel.low{background:rgba(200,60,20,.6)}
  #cbWeap{position:fixed;z-index:11;top:max(10px,env(safe-area-inset-top));right:calc(max(10px,env(safe-area-inset-right)) + 128px);pointer-events:auto;display:none;align-items:center;gap:8px;padding:4px 12px 4px 6px;border-radius:12px;background:rgba(8,10,16,.45);border:1.5px solid rgba(255,255,255,.35);font:700 14px "Barlow Condensed",sans-serif;color:#fff;text-shadow:0 1px 2px #000;touch-action:none;user-select:none;-webkit-user-select:none}
  #cbWeap img{height:38px;width:100px;object-fit:contain;filter:drop-shadow(0 1px 2px #000)} #cbWeap b{display:block;font:20px/1 Anton,sans-serif;letter-spacing:.5px} #cbWeap small{opacity:.85;font-size:12px;white-space:nowrap}
  #cbWeap u{text-decoration:none;font-size:17px;opacity:.8}
  #cbX{position:fixed;left:50%;top:50%;width:0;height:0;z-index:11;pointer-events:none;display:none;--g:6px;--c:#fff}
  #cbX i{position:absolute;background:var(--c);outline:1px solid rgba(0,0,0,.6)}
  #cbX i:nth-child(1){left:-.67px;width:1.34px;height:8px;bottom:var(--g)} #cbX i:nth-child(2){left:-.67px;width:1.34px;height:8px;top:var(--g)} #cbX i:nth-child(3){top:-.67px;height:1.34px;width:8px;right:var(--g)} #cbX i:nth-child(4){top:-.67px;height:1.34px;width:8px;left:var(--g)}
  #cbX i:nth-child(5){left:-1px;top:-1px;width:2px;height:2px;border-radius:1px} #cbX.foe{--c:#ff3b30} #cbX.idle{opacity:.55}
  #cbHit{position:fixed;left:50%;top:50%;width:0;height:0;z-index:12;pointer-events:none;opacity:0;--c:#fff}
  #cbHit i{position:absolute;left:-1px;top:-5px;width:2px;height:10px;background:var(--c);outline:1px solid rgba(0,0,0,.5)}
  #cbHit i:nth-child(1){transform:rotate(45deg) translateY(-13px)} #cbHit i:nth-child(2){transform:rotate(135deg) translateY(-13px)} #cbHit i:nth-child(3){transform:rotate(225deg) translateY(-13px)} #cbHit i:nth-child(4){transform:rotate(315deg) translateY(-13px)}
  #cbHit.head{--c:#ffd23f} #cbHit.kill{--c:#ff3b30} #cbHit b{position:absolute;left:22px;top:16px;white-space:nowrap;font:700 14px "Barlow Condensed",sans-serif;letter-spacing:1px;color:var(--c);text-shadow:0 1px 2px #000,0 0 3px #000}
  .cbN{position:fixed;left:0;top:0;z-index:11;pointer-events:none;font:700 15px "Barlow Condensed",sans-serif;color:#fff;text-shadow:0 1px 2px #000,0 0 2px #000;opacity:0;will-change:transform} .cbN.h{color:#ffd23f;font-size:18px} .cbN.k{color:#ff5a4d}
  #cbScope{position:fixed;inset:0;z-index:9;pointer-events:none;display:none;background:radial-gradient(circle at 50% 50%,transparent 0,transparent 44vh,rgba(0,0,0,.35) 44.6vh,#000 46vh)}
  #cbScope:before{content:'';position:absolute;left:calc(50% - .5px);top:5vh;bottom:5vh;width:1px;background:linear-gradient(#000 0 46%,transparent 46% 54%,#000 54%)} #cbScope:after{content:'';position:absolute;top:calc(50% - .5px);left:calc(50% - 45vh);right:calc(50% - 45vh);height:1px;background:linear-gradient(90deg,#000 0 46%,transparent 46% 54%,#000 54%)}
  #cbScope i{position:absolute;left:calc(50% - 1.5px);top:calc(50% - 1.5px);width:3px;height:3px;border-radius:50%;background:#ff3b30}
  #cbSurr{position:fixed;z-index:12;left:50%;transform:translateX(-50%);bottom:max(130px,calc(env(safe-area-inset-bottom) + 130px));display:none;pointer-events:auto;background:#f2f2f2;color:#0b1e44;font:24px Anton,sans-serif;padding:10px 26px;border-radius:999px;box-shadow:0 6px 20px rgba(0,0,0,.45);border:3px solid #2d5bd1;letter-spacing:.5px}
  #cbShop{position:fixed;inset:0;z-index:45;display:none;background:linear-gradient(90deg,rgba(6,8,12,.94),rgba(6,8,12,.75));color:#fff;font-family:"Barlow Condensed",sans-serif;overflow:auto;padding:max(14px,env(safe-area-inset-top)) max(18px,env(safe-area-inset-right)) 14px max(18px,env(safe-area-inset-left))}
  #cbShop h2{font:34px Anton,sans-serif;margin:0;color:#ff4a3d;letter-spacing:1px} #cbShop h2 span{color:#fff;font-size:18px;margin-left:10px;letter-spacing:2px}
  #cbShop .top{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px} #cbShop .money{font:26px Anton,sans-serif;color:#7dff9a}
  #cbShop .list{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px}
  #cbShop .it{background:rgba(255,255,255,.06);border:1.5px solid rgba(255,255,255,.14);border-radius:14px;padding:8px 10px;display:grid;grid-template-columns:110px 1fr;gap:4px 10px;align-items:center}
  #cbShop .it img{width:110px;height:50px;object-fit:contain;grid-row:span 3;background:radial-gradient(ellipse,rgba(235,238,245,.85),rgba(235,238,245,.25) 70%,transparent);border-radius:10px} #cbShop .it b{font-size:19px} #cbShop .bars{font-size:11px;opacity:.85}
  #cbShop .bar{height:4px;background:rgba(255,255,255,.15);border-radius:3px;margin:1px 0 3px;overflow:hidden} #cbShop .bar i{display:block;height:100%;background:#ff4a3d}
  #cbShop button{font:700 15px "Barlow Condensed",sans-serif;border:0;border-radius:999px;padding:6px 10px;background:#ffd23f;color:#2a1300;cursor:pointer;min-height:34px} #cbShop button.own{background:#3ddc6a;color:#05220f} #cbShop button:disabled{background:#555;color:#aaa}
  #cbShop .x{background:#fff;color:#000;font-size:18px;padding:8px 18px}
  #cbShop .cat{grid-column:1/-1;font:20px Anton,sans-serif;color:#ffd23f;margin-top:4px;letter-spacing:.5px}
  @media (max-height:560px){
    #cbFire{right:78px;bottom:66px;width:78px;height:78px} #cbFire2{left:max(26px,calc(env(safe-area-inset-left) + 26px));bottom:max(180px,calc(env(safe-area-inset-bottom) + 180px));width:54px;height:54px} #cbAim{right:4px;bottom:82px;width:58px;height:58px} #cbRel{right:36px;bottom:150px;width:46px;height:46px}
    #cbWeap{top:calc(max(6px,env(safe-area-inset-top)) + 40px);right:calc(max(6px,env(safe-area-inset-right)) + 82px);padding:2px 10px 2px 4px;gap:6px;font-size:12px} #cbWeap img{height:28px;width:72px} #cbWeap b{font-size:15px}
    #cbSurr{bottom:max(100px,calc(env(safe-area-inset-bottom) + 100px));font-size:16px;padding:6px 16px}
    #cbShop h2{font-size:24px} #cbShop .it{grid-template-columns:84px 1fr} #cbShop .it img{width:84px;height:38px} #cbShop .it b{font-size:16px}
  }`;
  document.head.appendChild(css);
  const el = (tag, id, html, parent) => { const e = document.createElement(tag); if (id) e.id = id; if (html) e.innerHTML = html; (parent || document.body).appendChild(e); return e; };
  const SVG_REL = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.6-5.9M20 3v4.5h-4.5"/></svg>';
  const SVG_FIRE = '<svg viewBox="0 0 24 24" fill="#fff"><path d="M9 21V10.5C9 7 10.3 4.2 12 2.5c1.7 1.700 3 4.500 3 8V21z"/><rect x="8" y="18" width="8" height="3.500" rx="1"/></svg>';
  const SVG_AIM = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><circle cx="12" cy="12" r="7.500"/><path d="M12 1.500v6M12 16.500v6M1.500 12h6M16.500 12h6"/><circle cx="12" cy="12" r="1" fill="#fff"/></svg>';
  const SVG_FIST = '<svg viewBox="0 0 24 24" fill="#fff"><path d="M4.200 8.600c0-1.100.8-1.900 1.800-1.900.5 0 1 .2 1.300.5.2-1 1-1.700 2-1.700.8 0 1.400.4 1.800 1 .3-.7 1-1.200 1.900-1.200.9 0 1.700.6 1.900 1.400.4-.4.9-.6 1.500-.6 1.200 0 2.100.9 2.100 2.100v4.300c0 1.200-.3 2.100-.9 3l-1.300 1.900c-.6.8-1.400 1.200-2.400 1.200H9.300c-1 0-1.900-.4-2.500-1.200l-1.600-2c-.7-.9-1-1.800-1-3z"/><path d="M7.500 7.500v3.600M11.200 6.800v4.200M14.900 7v4M4.500 12.800h7.400c1.300 0 2.200.8 2.200 1.900s-.9 1.800-2.100 1.800h-2" fill="none" stroke="#14181f" stroke-width="1.100" stroke-linecap="round"/></svg>';
  let ui = {};
  function buildUI() {
    const btns = document.getElementById('btns') || document.body;
    const hud = document.getElementById('hud') || document.body;
    ui.fire = el('div', 'cbFire', SVG_FIRE, btns); ui.fire2 = el('div', 'cbFire2', SVG_FIRE, hud); ui.aim = el('div', 'cbAim', SVG_AIM, btns); ui.rel = el('div', 'cbRel', SVG_REL, btns);
    for (const [k, n] of [['fire', 'Atirar'], ['fire2', 'Atirar (mão esquerda)'], ['aim', 'Mirar'], ['rel', 'Recarregar']]) { ui[k].className = 'cbB'; ui[k].setAttribute('role', 'button'); ui[k].setAttribute('aria-label', n); }
    ui.chip = el('div', 'cbWeap', '<img alt=""><div><b></b><small></small></div><u>⇄</u>', hud); ui.chip.setAttribute('role', 'button'); ui.chip.setAttribute('aria-label', 'Trocar de arma');
    ui.x = el('div', 'cbX', '<i></i><i></i><i></i><i></i><i></i>'); ui.hit = el('div', 'cbHit', '<i></i><i></i><i></i><i></i><b></b>'); ui.scope = el('div', 'cbScope', '<i></i>');
    ui.surr = el('div', 'cbSurr', '✋ SE RENDER');
    ui.shop = el('div', 'cbShop');
    for (let i = 0; i < 10; i++) { const e = el('span'); e.className = 'cbN'; NUM.push({ e, t: 0, p: new T.Vector3(), n: 0, o: null }); }
    const hold = (e) => { e.preventDefault(); e.stopPropagation(); };
    // fire buttons: press = shoot, dragging the same finger turns the camera; both can be held together
    for (const b of [ui.fire, ui.fire2]) {
      let id = null, x = 0, y = 0;
      b.addEventListener('pointerdown', (e) => { hold(e); if (id !== null) return; id = e.pointerId; x = e.clientX; y = e.clientY; S.fire++; S.fireHeld = true; S.firePressed = true; S.press = 0.3; b.classList.add('on'); try { b.setPointerCapture(id); } catch (_) {} });
      b.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; if (G.camDrag) G.camDrag(e.clientX - x, e.clientY - y); x = e.clientX; y = e.clientY; });
      const up = (e) => { if (e.pointerId !== id) return; id = null; b.classList.remove('on'); S.fire = Math.max(0, S.fire - 1); S.fireHeld = S.fire > 0; if (e.type === 'pointercancel') S.nadeAim = false; };
      for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, up);
    }
    { let id = null, x = 0, y = 0; // aim: tap toggles; the finger can keep dragging the camera
      ui.aim.addEventListener('pointerdown', (e) => { hold(e); id = e.pointerId; x = e.clientX; y = e.clientY; setAim(!S.aimHeld); try { ui.aim.setPointerCapture(id); } catch (_) {} });
      ui.aim.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; if (G.camDrag) G.camDrag(e.clientX - x, e.clientY - y); x = e.clientX; y = e.clientY; });
      for (const n of ['pointerup', 'pointercancel']) ui.aim.addEventListener(n, () => { id = null; }); }
    ui.rel.addEventListener('pointerdown', (e) => { hold(e); startReload(); });
    ui.chip.addEventListener('pointerdown', (e) => { hold(e); if (e.target.closest('u')) swap(); else if (G.Inv) G.Inv.open('armas'); });
    ui.surr.addEventListener('pointerdown', (e) => { hold(e); if (G.Police && G.Police.surrender) G.Police.surrender(); });
    // desktop
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.code === 'KeyR') startReload();
      if (e.code === 'KeyV') swap();
      if (e.code === 'KeyX' && G.Police && G.Police.surrender) G.Police.surrender();
    });
    addEventListener('pointerdown', (e) => { S.ptr = e.pointerType; }, true);
    const tl = document.getElementById('tl') || document.body;
    tl.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') return; if (e.button === 2) setAim(true); if (e.button === 0 && S.mouseAim) { S.fireHeld = true; S.firePressed = true; } });
    addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') return; if (e.button === 2) S.aimHeld = false; if (e.button === 0) S.fireHeld = false; });
    addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousedown', (e) => { if (e.button === 0 && S.ptr === 'mouse' && !(G.Inv && G.Inv.isOpen()) && !e.target.closest('button,[role=button],.cbB,.b,#cbWeap,#cbShop,#shopM,#phone,.tb,#mini,#bigmap,#start,#cfg')) { S.fireHeld = true; S.firePressed = true; S.press = 0.3; } });
    addEventListener('mouseup', (e) => { if (e.button === 0) S.fireHeld = false; });
    addEventListener('wheel', (e) => { if (G.paused || (G.Inv && G.Inv.isOpen()) || ui.shop.style.display === 'block') return; const bm = document.getElementById('bigmap'); if (bm && bm.classList.contains('on')) return; cycle(e.deltaY > 0 ? 1 : -1); }, { passive: true });
  }
  function setAim(on) { on = !!on && !W[S.cur].melee; if (on && !S.aimHeld) S.snapT = 0.22; S.aimHeld = on; }
  const NUM = [], WIMG = {};
  let chipKey = '';
  function refreshChip() {
    if (!ui.chip) return; const w = W[S.cur], a = S.owned[S.cur] || {};
    const key = S.cur + '|' + a.mag + '|' + a.res + '|' + (S.reload > 0); if (key === chipKey) return; chipKey = key;
    ui.chip.querySelector('img').src = ICON_W[S.cur] || '';
    ui.chip.querySelector('b').textContent = w.throwable ? '× ' + ((a.mag || 0) + (a.res || 0)) : w.mag ? a.mag + ' / ' + a.res : w.name.toUpperCase();
    ui.chip.querySelector('small').textContent = w.mag ? w.name : 'corpo a corpo';
    ui.rel.classList.toggle('low', !!w.mag && !w.noReload && a.mag <= w.mag * 0.25);
  }
  // hit marker: white = hit, gold = head, red = kill. car = faint (vehicle hit)
  let hitT = 0, hitL = 0.2;
  function hitMarker(kill, head, car) {
    ui.hit.className = kill ? 'kill' : head ? 'head' : ''; ui.hit.lastChild.textContent = head ? 'NA CABEÇA!' : kill ? 'ELIMINADO' : ''; hitT = hitL = kill ? 0.6 : head ? 0.45 : 0.22; ui.hit._a = car ? 0.45 : 1;
    if (!car) { sound(kill ? 'kill' : head ? 'head' : 'hit', null, null, null, 0.8); if (kill) vib([25, 30, 35]); }
  }
  function dmgNum(p, n, head, kill, obj) {
    let q = NUM.find((x) => x.o === obj && x.t > 0.62); if (q) q.n += n; else { q = NUM.reduce((a, b) => (b.t < a.t ? b : a)); q.n = n; q.p.copy(p); q.p.x += (Math.random() - 0.5) * 0.3; q.p.y += 0.2 + Math.random() * 0.2; q.e.className = 'cbN'; }
    q.o = obj; q.t = 0.8; q.e.textContent = Math.round(q.n); if (head) q.e.classList.add('h'); if (kill) q.e.classList.add('k');
  }
  const _nv = new T.Vector3();
  function updateFeedback(dt) {
    if (hitT > 0) { hitT -= dt; const k = Math.max(0, hitT / hitL); ui.hit.style.opacity = Math.min(1, k * 2.2) * ui.hit._a; ui.hit.style.transform = `scale(${(0.85 + k * 0.35).toFixed(3)})`; }
    for (const q of NUM) if (q.t > 0) { q.t -= dt; q.p.y += dt * 0.7; _nv.copy(q.p).project(G.camera); if (_nv.z > 1 || q.t <= 0) { q.e.style.opacity = 0; continue; } q.e.style.opacity = Math.min(1, q.t * 3); q.e.style.transform = `translate(${((_nv.x + 1) / 2 * innerWidth + 14).toFixed(1)}px,${((1 - _nv.y) / 2 * innerHeight - 10).toFixed(1)}px)`; }
  }

  // ------------------------------------------------------------------ icons (rendered from the 3D models)
  const ICON = {}, ICON_W = {};
  function renderIcons() {
    const r = G.renderer, sc = new T.Scene(), w = 256, h = 96;
    sc.add(new T.HemisphereLight(0xffffff, 0x445566, 1.4)); const dl = new T.DirectionalLight(0xffffff, 2.2); dl.position.set(1, 2, 1.5); sc.add(dl);
    const rt = new T.WebGLRenderTarget(w, h), buf = new Uint8Array(w * h * 4), prev = r.getRenderTarget(), pc = new T.Color(); r.getClearColor(pc); const pa = r.getClearAlpha();
    for (const id of ORDER) {
      if (id === 'punho') { ICON[id] = ICON_W[id] = fistIcon(); const im = new Image(); im.src = ICON[id]; WIMG[id] = im; continue; }
      const g = gunGeos[id] || (gunGeos[id] = gunGeo(id)); if (!g) continue;
      const m = new T.Mesh(g, gunMat); m.rotation.y = -Math.PI / 2; sc.add(m);
      const bb = new T.Box3().setFromObject(m), cx = (bb.min.x + bb.max.x) / 2, cy = (bb.min.y + bb.max.y) / 2, sx = (bb.max.x - bb.min.x) * 0.56, sy = (bb.max.y - bb.min.y) * 0.56;
      const half = Math.max(sx, sy * w / h), cam = new T.OrthographicCamera(cx - half, cx + half, cy + half * h / w, cy - half * h / w, -5, 5); cam.position.set(0, 0, 2);
      r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear(); r.render(sc, cam); r.readRenderTargetPixels(rt, 0, 0, w, h, buf);
      sc.remove(m);
      const c = G.cv(w, h), cg = c.getContext('2d'), img = cg.createImageData(w, h), c2 = G.cv(w, h), cg2 = c2.getContext('2d'), img2 = cg2.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const s = ((h - 1 - y) * w + x) * 4, dI = (y * w + x) * 4, al = buf[s + 3];
        for (let k = 0; k < 3; k++) img.data[dI + k] = Math.min(255, Math.pow(buf[s + k] / 255, 1 / 2.2) * 255 * 1.1);
        img.data[dI + 3] = al;
        img2.data[dI] = img2.data[dI + 1] = img2.data[dI + 2] = 255; img2.data[dI + 3] = al ? 255 : 0;
      }
      cg.putImageData(img, 0, 0); cg2.putImageData(img2, 0, 0);
      ICON[id] = c.toDataURL(); ICON_W[id] = c2.toDataURL(); const im = new Image(); im.src = ICON_W[id]; WIMG[id] = im;
    }
    r.setRenderTarget(prev); r.setClearColor(pc, pa); rt.dispose();
  }
  function fistIcon() { const c = G.cv(256, 96), g = c.getContext('2d'); g.font = '64px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('👊', 128, 52); return c.toDataURL(); }

  // ------------------------------------------------------------------ aim camera (over the shoulder) — applied right before the render
  // k = 0 normal camera … 1 shoulder camera (firing or aiming); S.adsK = 0 hip … 1 aiming down (closer, tighter; scopes: first person)
  const AIMC = { pos: new T.Vector3(), dir: new T.Vector3(), fov: 55, k: 0, adv: 0 };
  function aimCamPose(P) {
    const w = W[S.cur], yaw = G.cam.yaw, pitch = G.cam.pitch, cp = Math.cos(pitch), d = AIMC.dir.set(Math.sin(yaw) * cp, -Math.sin(pitch), Math.cos(yaw) * cp);
    const a = G.smooth(0, 1, S.adsK), sc = w.scope ? a : 0, rx = -Math.cos(yaw), rz = Math.sin(yaw);
    let side = G.lerp(0.62, 0.5, a); const back = G.lerp(2.5, w.scope ? 1.6 : 1.85, a), hy = P.y + G.lerp(1.68, 1.62, a);
    const ts = G.rayCols(P.x, hy, P.z, P.x + rx * (side + 0.2), hy, P.z + rz * (side + 0.2)); if (ts < 1) side = Math.max(0, ts * (side + 0.2) - 0.2);
    const hx = P.x + rx * side, hz = P.z + rz * side; let px = hx - d.x * back, py = hy - d.y * back, pz = hz - d.z * back;
    const t = G.rayCols(hx, hy, hz, px, py, pz); if (t < 1) { const k = Math.max(0.08, t - 0.12); px = hx + (px - hx) * k; py = hy + (py - hy) * k; pz = hz + (pz - hz) * k; }
    py = Math.max(py, G.ground(px, pz) + 0.25);
    AIMC.pos.set(px, py, pz); if (sc) AIMC.pos.lerp(_tmp3.set(P.x + d.x * 0.35, P.y + 1.62, P.z + d.z * 0.35), sc);
    AIMC.fov = G.lerp(56, w.ads || 46, a) * (1 - Math.min(0.05, S.kick * 0.4));
    AIMC.adv = Math.max(0, (P.x - AIMC.pos.x) * d.x + (P.y + 1.4 - AIMC.pos.y) * d.y + (P.z - AIMC.pos.z) * d.z) * (1 - sc) + 0.2; // bullets ignore what is behind the player
    return AIMC;
  }
  const _cl = new T.Vector3(), _ct = new T.Vector3(), _tmp3 = new T.Vector3();
  function applyAimCam() {
    const P = G.Player; if (!P || P.vehicle || G.camOverride) return;
    if (QS.get('shot') && !QS.get('aimcam')) return;
    const cam = G.camera, k = G.smooth(0, 1, AIMC.k), yaw = G.cam.yaw;
    if (S.readyK > 0.01 && k < 1) { // gun in hand: the player stands a bit to the left, so the crosshair is free
      const o = 0.5 * G.smooth(0, 1, S.readyK) * (1 - k), c = cam.position, rx = -Math.cos(yaw), rz = Math.sin(yaw), g = G.cam.tgt, t = G.rayCols(c.x, c.y, c.z, c.x + rx * (o + 0.3), c.y, c.z + rz * (o + 0.3)), ve = t >= 1 && G.rayCols(g.x, g.y, g.z, c.x + rx * (o + 0.12), c.y, c.z + rz * (o + 0.12)) >= 1; /* through a door the shoulder view would put the wall between the camera and the hero */ AIMC.om = (AIMC.om == null ? 1 : AIMC.om) + ((ve ? 1 : 0) - (AIMC.om == null ? 1 : AIMC.om)) * (ve ? 0.08 : 0.3); if (t >= 1) { c.x += rx * o * AIMC.om; c.z += rz * o * AIMC.om; }
    }
    if (k > 0.002) {
      const a = aimCamPose(P); _ct.copy(cam.position).add(_cl.set(0, 0, -1).applyQuaternion(cam.quaternion).multiplyScalar(5));
      cam.position.lerp(a.pos, k); cam.lookAt(_ct.lerp(_cl.copy(a.pos).addScaledVector(a.dir, 5), k));
      const f = cam.fov + (a.fov - cam.fov) * k; if (Math.abs(f - cam.fov) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); }
    }
    cam.updateMatrixWorld();
  }

  // ------------------------------------------------------------------ targeting
  function targetsList() {
    const L = [];
    for (const p of G.peds) if (p.mode !== 'off' && !p.dead && p.c && !(p.fall && Math.abs(p.fall.ang || 0) > 0.6)) { const s = p.sc || 1; L.push({ o: p, x: p.x, y: (p.y || 0) + 1.25 * s, hy: (p.y || 0) + 1.63 * s, z: p.z, threat: p.armed ? 2 : 0 }); }
    const offs = G.Police && G.Police.officers; if (offs) for (const c of offs) if (c.active && !c.dead && !c.inCar && !(c.fall && Math.abs(c.fall.ang || 0) > 0.6)) L.push({ o: c, x: c.x, y: c.y + 1.28, hy: c.y + 1.65, z: c.z, threat: c.hostile ? 3 : G.wanted ? 2 : 1 });
    for (const t of extraTargets) if (!t.dead) { const y = t.y + (t.r ? (t.hh || 1.78) * 0.55 : 1.25); L.push({ o: t, x: t.x, y, hy: t.r ? y : t.y + 1.63, z: t.z, r: t.r, threat: t.threat || 0 }); }
    return L;
  }
  // melee: nearest person in front
  function pickTarget(P, yaw, cone, range) {
    let best = null, bs = 1e9;
    for (const t of targetsList()) { const dx = t.x - P.x, dz = t.z - P.z, d = Math.hypot(dx, dz); if (d > range || d < 0.1 || Math.abs(t.y - P.y - 1.25) > 1.5) continue; const a = Math.abs(G.angD(yaw, Math.atan2(dx, dz))); if (a > cone) continue; const s = a * 2 + d - t.threat; if (s < bs) { bs = s; best = t; } }
    return best;
  }
  // Aim assist, like the mobile shooters: friction near a target, light magnetism (stronger while firing), a short snap to a
  // hostile when the gun comes up. S.near = best target close to the crosshair {t, ang, x, y, z}. CFG.aim 0 = nothing, 1 = normal, 2 = strong.
  function aimAssist(P, dt, w, on, firing) {
    const K = G.CFG ? +G.CFG.aim : 1, C = G.cam, inp = G.inp, cs = G.CFG ? G.CFG.cam : 1; S.near = null; if (!K || !on) { S.trk = null; return; }
    const a = aimCamPose(P), scope = w.scope && S.adsK > 0.5, rng = Math.min(w.range * 1.1, scope ? 420 : 120), L = targetsList(), c = [];
    let hostile = false; for (const t of L) if (t.threat >= 2 && Math.hypot(t.x - P.x, t.z - P.z) < 80) { hostile = true; S.foeT = G.clock; break; }
    if (!hostile && G.clock - (S.foeT || -9) < 2.5) hostile = true; // he just fell or died: the help doesn't slide to whoever stands beside him
    for (const t of L) {
      if (hostile && t.threat < 2) continue; // never a civilian while someone is attacking
      const dx = t.x - a.pos.x, dz = t.z - a.pos.z, hd = Math.hypot(dx, dz); if (hd > rng || hd < 0.8) continue;
      const ty = Math.atan2(dx, dz), ey = G.angD(C.yaw, ty); if (Math.abs(ey) > 0.4) continue;
      const p1 = -Math.atan2(t.y - a.pos.y, hd) - C.pitch, p2 = -Math.atan2(t.hy - a.pos.y, hd) - C.pitch, head = Math.abs(p2) < Math.abs(p1), ep = head ? p2 : p1; if (Math.abs(ep) > 0.4) continue;
      c.push({ t, ty, ey, ep, hd, head, ang: Math.hypot(ey, ep), y: head ? t.hy : t.y });
    }
    c.sort((p, q) => p.ang - p.t.threat * 0.03 - (q.ang - q.t.threat * 0.03));
    let n = null; for (let i = 0; i < c.length && i < 3; i++) if (G.rayCols(P.x, P.y + 1.55, P.z, c[i].t.x, c[i].y, c[i].t.z) > 0.985) { n = c[i]; break; }
    const same = n && S.trk && S.trk.o === n.t.o ? S.trk : null; S.trk = n ? { o: n.t.o, ty: n.ty } : null; if (!n) return;
    n.x = n.t.x; n.z = n.t.z; S.near = n;
    const foe = n.t.threat >= 2, str = (foe ? 1 : 0.45) * (K > 1 ? 1.5 : 1), rad = Math.atan((n.t.r || 0.55) / n.hd) + (scope ? 0.006 : 0.022) * K, dvx = -inp.camDX * 0.0065 * cs, dvy = inp.camDY * 0.004 * cs * (G.CFG && G.CFG.inv ? -1 : 1);
    if (n.ang < rad) { // friction + follow the target's own movement
      const f = 1 - Math.min(0.75, 0.55 * str) * (1 - n.ang / rad * 0.6); inp.camDX *= f; inp.camDY *= f;
      if (same) C.yaw += G.clamp(G.angD(same.ty, n.ty), -0.05, 0.05) * Math.min(0.85, 0.55 * str);
    }
    if (S.snapT > 0) { if (foe && n.ang < (scope ? 0.12 : 0.26) * (K > 1 ? 1.4 : 1)) { const k = Math.min(1, dt * 14); C.yaw += n.ey * k; C.pitch += n.ep * k; } return; }
    const drag = S.dragT > 0, cone = (scope ? 0.035 : firing ? 0.13 : 0.085) * (K > 1 ? 1.35 : 1);
    if (n.ang > cone || !(firing || drag || S.moving)) return;
    if (Math.abs(dvx) + Math.abs(dvy) > 0.012 && dvx * n.ey + dvy * n.ep < 0) return; // the finger is leaving the target on purpose
    const dead = Math.atan(0.12 / n.hd), g = (firing ? 7 : 2.4) * str * dt, mx = (firing ? 1.1 : 0.5) * dt * str, pull = (e) => (Math.abs(e) < dead ? 0 : G.clamp((e - Math.sign(e) * dead) * Math.min(1, g), -mx, mx));
    C.yaw += pull(n.ey); C.pitch += pull(n.ep);
  }

  // ------------------------------------------------------------------ armour + vest
  const VEST_SPOTS = [];
  let vestIM = null, beamIM = null, vestMat = null;
  const pickups = []; // {x,y,z,kind:'armor'|'gun', id, ammo, on, t, mesh}
  function vestGeo(withBack) {
    const P = [], c = '#20262f', s = '#2c3440';
    const bx = (w, h, d, x, y, z, col) => { const g = new T.BoxGeometry(w, h, d); g.translate(x, y, z); P.push(G.colorize(g, col)); };
    bx(0.36, 0.42, 0.06, 0, 0, 0.11, c); bx(0.36, 0.42, 0.06, 0, 0, -0.11, c); // front/back plates
    bx(0.06, 0.3, 0.2, 0.18, -0.04, 0, s); bx(0.06, 0.3, 0.2, -0.18, -0.04, 0, s); // sides
    bx(0.07, 0.04, 0.28, 0.11, 0.22, 0, s); bx(0.07, 0.04, 0.28, -0.11, 0.22, 0, s); // shoulder straps
    bx(0.1, 0.09, 0.04, -0.1, -0.12, 0.15, '#262d37'); bx(0.1, 0.09, 0.04, 0.0, -0.12, 0.15, '#262d37'); bx(0.1, 0.09, 0.04, 0.1, -0.12, 0.15, '#262d37'); // mag pouches
    if (withBack) bx(0.001, 0.001, 0.001, 0, 0, 0, c);
    return G.merge(P);
  }
  function policeBackTex() {
    const c = G.cv(256, 64), g = c.getContext('2d'); g.fillStyle = '#101418'; g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#f4f4f4'; g.font = 'bold 44px Anton, Arial Black, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('POLÍCIA', 128, 34);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t;
  }
  let vestG = null;
  function buildPickups() {
    vestG = vestGeo();
    vestMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05, emissive: 0x1a4aff, emissiveIntensity: 0.25 });
    const spots = [];
    const add = (x, z) => { if (G.pushOut({ x, z }, 0.6, 0.5)) return; spots.push([x, z]); };
    // sidewalks (block rings), beach, pier, serra
    const B = [[9, 6], [8, 9], [6, 4], [3, 10], [10, 2], [2, 5], [5, 11], [7, 7], [10, 12], [1, 1]];
    for (const [i, j] of B) { if (i >= G.NX - 1 || j >= G.NZ - 1) continue; const [bx, bz] = G.blockCenter(i, j); add(bx + 39, bz - 20); }
    add(470, -260); add(520, 330); add(G.PIER.x0 + 140, 4); add(G.LIGHTHOUSE.x - 20, G.LIGHTHOUSE.z + 30); add(G.X0 - 120, 20);
    if (TEST === 'vest') spots.unshift([G.Player.x + 2.5, G.Player.z + 1]);
    vestIM = new T.InstancedMesh(vestG, vestMat, spots.length); vestIM.frustumCulled = false; vestIM.castShadow = true; vestIM.instanceMatrix.setUsage(T.DynamicDrawUsage); vestIM.userData.noCull = true;
    const bg = new T.CylinderGeometry(0.55, 0.55, 14, 16, 1, true); bg.translate(0, 7, 0);
    const bt = G.cv(4, 128), bgc = bt.getContext('2d'), gr = bgc.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,1)'); bgc.fillStyle = gr; bgc.fillRect(0, 0, 4, 128);
    beamIM = new T.InstancedMesh(bg, new T.MeshBasicMaterial({ map: new T.CanvasTexture(bt), color: 0x3d7bff, transparent: true, opacity: 0.32, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false }), spots.length);
    beamIM.frustumCulled = false; beamIM.instanceMatrix.setUsage(T.DynamicDrawUsage); beamIM.userData.noCull = true;
    G.scene.add(vestIM, beamIM); G.noReflect.push(vestIM, beamIM);
    spots.forEach(([x, z], i) => { pickups.push({ kind: 'armor', i, x, z, y: G.ground(x, z), on: true, t: 0 }); VEST_SPOTS.push([x, z]); });
  }
  const _pm = new T.Matrix4(), _pq2 = new T.Quaternion(), _pe = new T.Euler(), _pv = new T.Vector3(), _ps = new T.Vector3();
  function updatePickups(dt, t) {
    const P = G.Player, inCar = !!P.vehicle, o = P.vehicle || P;
    for (const p of pickups) {
      if (!p.on) { p.t -= dt; if (p.t <= 0 && p.kind === 'armor') p.on = true; }
      const d = Math.hypot(p.x - o.x, p.z - o.z);
      if (p.on && d < (inCar ? 3 : 1.4) && Math.abs(o.y - p.y) < 3) {
        if (p.kind === 'armor') {
          if (G.Health && G.Health.armor < 100) { G.Health.giveArmor(100); p.on = false; p.t = 150; G.toast('COLETE À PROVA DE BALAS', 1.8); sound('vest'); }
          else if (!inCar && G.Inv && G.Inv.add('colete', 1)) { p.on = false; p.t = 150; G.toast('COLETE GUARDADO NA MOCHILA', 1.8); sound('vest'); }
        } else if (p.kind === 'gun' && !inCar) { give(p.id, p.ammo); p.on = false; p.dead = true; p.mesh.visible = false; G.toast('+ ' + W[p.id].name, 1.6); sound('reload'); }
      }
      if (p.kind === 'armor') {
        _pe.set(0, t * 1.6 + p.i, 0); _pq2.setFromEuler(_pe); _ps.setScalar(p.on ? 1 : 0); _pv.set(p.x, p.y + 1.0 + Math.sin(t * 2.2 + p.i) * 0.12, p.z);
        _pm.compose(_pv, _pq2, _ps); vestIM.setMatrixAt(p.i, _pm);
        _pe.set(0, 0, 0); _pq2.setFromEuler(_pe); _pv.y = p.y; _ps.set(p.on ? 1 : 0, p.on ? 1 : 0, p.on ? 1 : 0); _pm.compose(_pv, _pq2, _ps); beamIM.setMatrixAt(p.i, _pm);
      } else if (p.mesh && p.on) { p.mesh.position.set(p.x, p.y + 0.35 + Math.sin(t * 3) * 0.05, p.z); p.mesh.rotation.set(0, t * 1.5, 0); }
    }
    for (let i = pickups.length - 1; i >= 0; i--) { const p = pickups[i]; if (p.kind === 'gun' && (p.dead || (p.life -= dt) <= 0)) { G.scene.remove(p.mesh); pickups.splice(i, 1); } }
    vestIM.instanceMatrix.needsUpdate = true; beamIM.instanceMatrix.needsUpdate = true;
  }
  function dropGun(id, x, z, ammo) {
    const m = makeGun(id); if (!m) return; m.visible = true; m.scale.setScalar(1.4);
    pickups.push({ kind: 'gun', id, ammo: ammo ?? Math.round((W[id].mag || 0) * 1.5), x, z, y: G.ground(x, z), on: true, mesh: m, life: 60 });
  }
  // the vest the player (and officers) wear: mesh following the Spine2 bone
  const _bm = new T.Matrix4(), _off = new T.Matrix4().makeTranslation(0, -0.16, 0.015);
  function wearVest(c, mesh) { const r = rig(c); if (!r.sp2) return; mesh.matrixAutoUpdate = false; mesh.matrix.multiplyMatrices(r.sp2.matrixWorld, _off); mesh.matrixWorld.copy(mesh.matrix); }
  function makeVestMesh(police) {
    const g = new T.Group(); g.matrixAutoUpdate = false;
    const m = new T.Mesh(vestG || (vestG = vestGeo()), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.05 })); m.castShadow = true; g.add(m);
    if (police) { const pl = new T.Mesh(new T.PlaneGeometry(0.3, 0.075), new T.MeshStandardMaterial({ map: policeBackTex(), roughness: 0.8 })); pl.position.set(0, 0.09, -0.142); pl.rotation.y = Math.PI; g.add(pl); }
    g.traverse((o) => { o.frustumCulled = false; }); G.scene.add(g); G.noReflect.push(g);
    g.updateWorld = function () { for (const ch of this.children) { ch.updateMatrix(); ch.matrixWorld.multiplyMatrices(this.matrixWorld, ch.matrix); } };
    return g;
  }

  // ------------------------------------------------------------------ gun shop
  const SHOP = { x: 0, z: 0, fx: 0, open: false, inside: false, at: null, name: '', near: null };
  function shopSignTex() {
    const c = G.cv(1024, 192), g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 192); gr.addColorStop(0, '#1a1c20'); gr.addColorStop(1, '#0b0c0e'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 192);
    g.strokeStyle = '#ff2b1f'; g.lineWidth = 8; g.strokeRect(10, 10, 1004, 172);
    g.shadowColor = '#ff3a2a'; g.shadowBlur = 24; g.fillStyle = '#ff4433'; g.font = 'bold 96px Anton, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('LOJA DE ARMAS', 512, 82);
    g.shadowBlur = 0; g.fillStyle = '#e8e8e8'; g.font = 'bold 34px Arial, sans-serif'; g.fillText('SOLMAR TÁTICO  ·  ARMAS · MUNIÇÃO · COLETES', 512, 152);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t;
  }
  function shopWindowTex() {
    const c = G.cv(512, 256), g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#2a3038'); gr.addColorStop(1, '#14171b'); g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
    g.fillStyle = '#3a2a1a'; g.fillRect(0, 70, 512, 6); g.fillRect(0, 150, 512, 6); // racks
    g.fillStyle = '#0b0b0b';
    const rifle = (x, y, s) => { g.save(); g.translate(x, y); g.scale(s, s); g.fillRect(0, 0, 150, 12); g.fillRect(-40, 2, 40, 18); g.fillRect(60, 12, 12, 26); g.fillRect(28, 12, 12, 22); g.fillRect(150, 3, 40, 5); g.restore(); };
    rifle(40, 40, 1); rifle(280, 40, 1); rifle(60, 118, 0.9); rifle(300, 118, 0.9);
    for (let i = 0; i < 6; i++) { g.save(); g.translate(40 + i * 75, 200); g.fillRect(0, 0, 44, 10); g.fillRect(4, 10, 12, 22); g.restore(); }
    g.fillStyle = 'rgba(255,255,255,.07)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(200, 0); g.lineTo(60, 256); g.lineTo(0, 256); g.fill();
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t;
  }
  function buildShop() {
    // a beach-avenue building face (block 10,7 east side, facing Avenida Atlântica); fall back to other blocks
    const cand = [[10, 7, 1], [10, 6, 1], [9, 7, 1], [10, 8, 1]];
    let found = null;
    for (const [i, j] of cand) {
      if (G.parkSet && G.parkSet.has(i + ',' + j)) continue;
      const [bx, bz] = G.blockCenter(i, j);
      for (const zz of [bz + 8, bz - 8, bz + 20, bz - 20, bz]) {
        let fx = -1e9; for (const c of G.colsNear(bx + 30, zz)) if (c.h > 6 && c.z0 < zz - 5 && c.z1 > zz + 5 && c.x1 <= bx + 38 && c.x1 > bx && c.x0 < bx + 30) fx = Math.max(fx, c.x1);
        if (fx > -1e9) { found = { fx, z: zz }; break; }
      }
      if (found) break;
    }
    if (!found) { const [bx, bz] = G.blockCenter(10, 7); found = { fx: bx + 33, z: bz + 8, kiosk: true }; }
    const fx = found.fx, z = found.z, y = G.CURB, grp = new T.Group();
    SHOP.fx = fx; SHOP.z = z; SHOP.x = fx + 2.4;
    const std = (c, r = 0.6, m = 0.1, e) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...(e || {}) });
    const add = (geo, mat, x, yy, zz, ry = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, yy, zz); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; grp.add(m); return m; };
    if (found.kiosk) add(new T.BoxGeometry(6, 4.4, 8), std('#2a2d33', 0.7), fx - 3, y + 2.2, z);
    add(new T.BoxGeometry(0.3, 4.2, 9.2), std('#1b1d21', 0.45, 0.5), fx + 0.12, y + 2.1, z);           // dark metal facade
    add(new T.BoxGeometry(0.06, 1.6, 9.4), std('#ff2b1f', 0.4, 0.2, { emissive: 0xff2010, emissiveIntensity: 0.4 }), fx + 0.3, y + 4.5, z); // red band
    const sign = add(new T.PlaneGeometry(8.4, 1.55), new T.MeshBasicMaterial({ map: shopSignTex(), toneMapped: false }), fx + 0.34, y + 4.5, z, Math.PI / 2); sign.castShadow = false;
    const wt = shopWindowTex();
    for (const s of [-1, 1]) add(new T.PlaneGeometry(2.9, 2.1), new T.MeshStandardMaterial({ map: wt, roughness: 0.08, metalness: 0.6, emissive: 0xffffff, emissiveMap: wt, emissiveIntensity: 0.35 }), fx + 0.28, y + 1.55, z + s * 2.85, Math.PI / 2);
    add(new T.BoxGeometry(0.1, 2.5, 1.7), std('#0c0e10', 0.15, 0.7), fx + 0.3, y + 1.25, z);         // door glass
    add(new T.BoxGeometry(0.14, 2.62, 0.08), std('#555', 0.3, 0.9), fx + 0.33, y + 1.31, z - 0.88); add(new T.BoxGeometry(0.14, 2.62, 0.08), std('#555', 0.3, 0.9), fx + 0.33, y + 1.31, z + 0.88);
    add(new T.BoxGeometry(0.04, 0.5, 0.06), std('#c9c9c9', 0.3, 1), fx + 0.38, y + 1.2, z + 0.55);
    const aw = add(new T.BoxGeometry(1.6, 0.08, 9.6), std('#141414', 0.6), fx + 0.9, y + 3.35, z); aw.rotation.z = -0.18; // awning
    add(new T.BoxGeometry(0.05, 0.35, 9.6), std('#ff2b1f', 0.5, 0.1, { emissive: 0xff2010, emissiveIntensity: 0.3 }), fx + 1.68, y + 3.15, z);
    // floor mat + entrance light beam
    const mat = add(new T.PlaneGeometry(2.6, 2.2), new T.MeshStandardMaterial({ color: 0x8a1a14, roughness: 0.9 }), fx + 1.5, y + 0.02, z); mat.rotation.x = -Math.PI / 2;
    const bg = new T.CylinderGeometry(0.9, 0.9, 30, 20, 1, true); bg.translate(0, 15, 0);
    const bt = G.cv(4, 128), bgc = bt.getContext('2d'), gr = bgc.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,1)'); bgc.fillStyle = gr; bgc.fillRect(0, 0, 4, 128);
    const beam = new T.Mesh(bg, new T.MeshBasicMaterial({ map: new T.CanvasTexture(bt), color: 0xff3a2a, transparent: true, opacity: 0.28, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false }));
    beam.position.set(SHOP.x, y, z); grp.add(beam);
    G.scene.add(grp); SHOP.grp = grp;
    G.SHOP = { x: SHOP.x, z: SHOP.z, name: 'Loja de Armas' };
  }
  function shopHTML() {
    const bar = (v, mx) => `<div class="bar"><i style="width:${Math.round(G.clamp(v / mx, 0.05, 1) * 100)}%"></i></div>`, mny = (n) => '$' + n.toLocaleString('pt-BR');
    let h = `<div class="top"><h2>${SHOP.name || 'LOJA DE ARMAS'}<span>ARMAS · MUNIÇÃO · PROTEÇÃO</span></h2><div class="money">${mny(G.money)}</div><button class="x" data-a="close">SAIR</button></div><div class="list">`;
    const arm = G.Health ? Math.round(G.Health.armor) : 0;
    h += `<div class="cat">PROTEÇÃO E SOCORRO</div><div class="it"><img src="${ICON.vest || ''}"><b>Colete balístico</b><div class="bars">Veste na hora · absorve 70% do dano · atual ${arm}%</div><button data-a="armor" ${arm >= 100 || G.money < 800 ? 'disabled' : ''}>VESTIR $800</button></div>`;
    if (G.Inv) for (const id of ['colete', 'kit']) { const it = G.Inv.ITEMS[id], n = G.Inv.count(id); h += `<div class="it"><img src="${ICON.vest && id === 'colete' ? ICON.vest : ICON.kit || ''}"><b>${it.name}</b><div class="bars">${it.d} · na mochila ${n}/${it.max}</div><button data-a="inv" data-id="${id}" ${n >= it.max || G.money < it.price ? 'disabled' : ''}>GUARDAR ${mny(it.price)}</button></div>`; }
    for (const c of CATS) {
      const ids = c.ids.filter((id) => W[id].price); if (!ids.length) continue; h += `<div class="cat">${c.n}</div>`;
      for (const id of ids) {
        const w = W[id], own = S.owned[id];
        h += `<div class="it"><img src="${ICON[id] || ''}"><b>${w.name}</b><div class="bars">${w.cal ? w.cal + ' · ' : ''}dano${bar(w.dmg * (w.pellets || 1), 160)}cadência${bar(w.melee ? 2 : w.rate, 13)}alcance${bar(w.melee ? 2 : w.range, 450)}</div>`;
        if (!own) h += `<button data-a="buy" data-id="${id}" ${G.money < w.price ? 'disabled' : ''}>COMPRAR ${mny(w.price)}</button>`;
        else if (w.mag) h += `<button class="own" data-a="ammo" data-id="${id}" ${G.money < w.ammoPrice ? 'disabled' : ''}>+${w.ammo} ${w.throwable ? 'UNIDADES' : w.rocket ? 'FOGUETES' : 'BALAS'} ${mny(w.ammoPrice)} (${own.mag + own.res})</button>`;
        else h += `<button class="own" disabled>JÁ É SUA</button>`;
        h += '</div>';
      }
    }
    return h + '</div>';
  }
  function openShop(at) { SHOP.open = true; SHOP.at = at && at.x != null ? at : { x: SHOP.x, z: SHOP.z }; SHOP.name = (at && at.name) || 'LOJA DE ARMAS'; S.fire = 0; S.fireHeld = false; ui.shop.innerHTML = shopHTML(); ui.shop.style.display = 'block'; ui.shop.scrollTop = 0; }
  function closeShop() { SHOP.open = false; ui.shop.style.display = 'none'; }
  function shopClick(e) { // click (not pointerdown), so the list can be scrolled with the finger on a button
    const b = e.target.closest('button'); if (!b || b.disabled) return; e.preventDefault(); e.stopPropagation();
    const act = b.dataset.a, id = b.dataset.id, w = W[id];
    if (act === 'close') { closeShop(); return; }
    if (act === 'armor' && G.money >= 800) { G.money -= 800; G.Health.giveArmor(100); sound('vest'); }
    if (act === 'inv' && G.Inv && G.money >= G.Inv.ITEMS[id].price && G.Inv.add(id, 1)) { G.money -= G.Inv.ITEMS[id].price; sound('vest'); }
    if (act === 'buy' && G.money >= w.price) { G.money -= w.price; give(id); select(id); sound('buy'); G.toast(w.name + ' na mão!', 1.6); }
    if (act === 'ammo' && G.money >= w.ammoPrice) { G.money -= w.ammoPrice; give(id, w.ammo); sound('reload'); }
    G.refreshMoney && G.refreshMoney(); ui.shop.innerHTML = shopHTML();
  }

  // ------------------------------------------------------------------ player weapon logic
  const _aimDir = new T.Vector3(), _mz = new T.Vector3(), _tmp = new T.Vector3(), _sp = new T.Vector3();
  function spreadDir(d, s) { d.x += (Math.random() - 0.5) * 2 * s; d.y += (Math.random() - 0.5) * 2 * s; d.z += (Math.random() - 0.5) * 2 * s; return d.normalize(); }
  function canUse(P) { return P && P.c && !P.vehicle && !P.swim && !P.fall && !(G.Health && G.Health.dead) && !P.handsUp && !SHOP.open && !(G.Inv && G.Inv.isOpen()) && !(G.Police && G.Police.arresting); }
  const spreadNow = (w) => G.lerp(w.hip || 0.02, w.spread || 0.005, S.adsK) * (S.moving ? 1.3 : 1) * (1 + S.heat * (w.pellets ? 0.2 : 0.9));
  const NOBODY = { wall: 1, ground: 1, water: 1, none: 1, car: 1, playercar: 1, player: 1 };
  // the point under the crosshair (with the small bullet cone of the aim assist)
  function crosshairPoint(P, w, out) {
    const a = aimCamPose(P), o = _t2.copy(a.pos).addScaledVector(a.dir, a.adv).clone(), h = trace(o, a.dir, w.range, 'player'), person = !NOBODY[h.kind], K = G.CFG ? +G.CFG.aim : 1, n = S.near;
    out.copy(o).addScaledVector(a.dir, Math.max(0.6, h.t));
    if (!person && K && n && n.ang < Math.atan(0.3 / n.hd) + (w.scope && S.adsK > 0.5 ? 0.006 : S.adsK > 0.5 ? 0.016 : 0.03) * (K > 1 ? 1.5 : 1)) out.set(n.x, n.y, n.z);
    return out;
  }
  // one bullet: the hit is decided on the crosshair line; the muzzle only matters for walls (cover) and for someone at arm's length
  function playerBullet(eye, d, from, w, tr) {
    const h = trace(eye, d, w.range, 'player'), miss = !!NOBODY[h.kind], pt = eye.clone().addScaledVector(d, h.t), v = pt.sub(from), l = v.length(); v.multiplyScalar(1 / (l || 1));
    if (l > 0.6 && wallRay(from, v, l) < l - 0.35) return shot(from, v, w, 'player', { tracer: tr });
    if (miss) { const q = trace(from, d, 2.6, 'player'); if (!NOBODY[q.kind]) return shot(from, d, w, 'player', { tracer: tr }); }
    return shot(eye, d, w, 'player', { tracer: tr, from });
  }
  function playerFire(P, w) {
    const a = S.owned[S.cur];
    if (w.melee) { S.swingT = 0; S.swingHit = false; S.cd = 1 / w.rate; sound('swing', P.x, P.y + 1.4, P.z, 0.7); return; }
    if (!a || a.mag <= 0) { if (a && a.res > 0) startReload(); else { sound('click'); S.cd = 0.45; G.toast('Sem munição — passe na Loja de Armas', 1.4); } return; }
    a.mag--; S.cd = 1 / w.rate; S.lastShotT = G.clock; S.saveT = 1; S.kick = Math.min(0.12, S.kick + w.recoil * 1.4 + 0.01);
    S.gun.updateMatrixWorld(true); const mz = S.gun.localToWorld(_mz.set(0, w.rocket ? 0.11 : w.hold === 'rifle' ? 0.04 : 0.036, w.muzzle));
    const aimPoint = crosshairPoint(P, w, _tmp), from = mz.clone();
    { const c = _sp.set(P.x, P.y + 1.42, P.z), d = _t1.subVectors(mz, c), l = d.length(); d.multiplyScalar(1 / l); if (wallRay(c, d, l) < l) from.copy(c); } // barrel through a wall: shoot from the chest, so the wall blocks it
    _aimDir.subVectors(aimPoint, from).normalize(); if (_aimDir.dot(AIMC.dir) < 0.3) _aimDir.copy(AIMC.dir); // something right against the barrel
    if (w.rocket) rocket(from.clone(), _aimDir.clone(), 'player');
    else {
      const n = w.pellets || 1, sp = spreadNow(w), eye = AIMC.pos.clone().addScaledVector(AIMC.dir, AIMC.adv), line = aimPoint.clone().sub(eye).normalize(); let who = null, dmg = 0, head = false, kill = false, car = false, at = null;
      for (let i = 0; i < n; i++) {
        const end = playerBullet(eye, spreadDir(_sp.copy(line), sp).clone(), from, w, n > 1 ? 0.3 : w.auto ? 0.6 : 1);
        if (HIT.kind === 'car') car = true;
        if (!NOBODY[HIT.kind]) { who = HIT.obj; dmg += HIT.dmg || w.dmg; head = head || HIT.head; at = at || end.clone(); if (who && who.dead) kill = true; }
      }
      if (who) { hitMarker(kill, head); dmgNum(at, dmg, head, kill, who); } else if (car) hitMarker(false, false, true);
    }
    // recoil: climbs with a steady side pattern, softer after a few bullets, comes back when the finger lets go
    const r = w.recoil * G.lerp(0.62, 0.5, S.adsK) * (S.recP > 0.07 ? 0.25 : 1) * (0.9 + Math.random() * 0.2), ry = r * (w.rx || 0.3) * Math.sin(S.shotN * 0.85 + 0.4);
    if (!w.scope || S.adsK < 0.5) { const k = S.shotN ? 1 : 1.35; G.cam.pitch -= r * k; G.cam.yaw += ry; S.recP += r * k; S.recY += ry; } else { G.cam.pitch -= r * 0.5; S.recP += r * 0.5; } S.shotN++;
    S.heat = Math.min(1, S.heat + (w.auto ? 0.13 : 0.3));
    muzzleFlash(mz, _aimDir, w.rocket ? 1.4 : (w.pellets ? 1.05 : w.hold === 'rifle' ? 0.8 : 0.55) + w.recoil * 2); puff(_t1.copy(mz).addScaledVector(_aimDir, 0.12), '#d9d5cd', 0.32 + w.recoil * 6, w.auto ? 0.28 : 0.55, 0.5); gunSound(w, mz.x, mz.y, mz.z, true); vib(w.auto ? 12 : 22);
    if (S.cur !== 'taurus' && !w.rocket) shell(_tmp.copy(mz).addScaledVector(_aimDir, -w.muzzle * 0.7), _sp.set(-Math.cos(G.cam.yaw), 0, Math.sin(G.cam.yaw)));
    if (S.cur === 'boito') setTimeout(() => sound('pump'), 260); else if (w.scope && a.mag > 0) setTimeout(() => sound('bolt', null, null, null, 0.8), 420);
    G.shake(Math.min(0.28, 0.02 + w.recoil * 2.1));
    // police / witnesses
    if (G.crime) G.crime(0.2, 'shoot', { x: P.x, z: P.z, wit: witnesses(P.x, P.z, 45) });
    if (G.Police && G.Police.provoke) G.Police.provoke(P.x, P.z);
    panic(P.x, P.z, 50, 'player');
    if (a.mag === 0 && a.res > 0) S.autoRel = 0.22;
  }
  // grenade path preview (dots + landing ring)
  let ARC = null;
  function drawArc(P, on) {
    if (!on) { if (ARC && ARC.d.visible) ARC.d.visible = ARC.r.visible = false; return; }
    if (!ARC) { const m = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }); ARC = { d: new T.InstancedMesh(new T.SphereGeometry(0.045, 8, 6), m, 34), r: new T.Mesh(new T.RingGeometry(0.75, 0.9, 32).rotateX(-Math.PI / 2), m) }; for (const o of [ARC.d, ARC.r]) { o.frustumCulled = false; o.userData.noCull = true; o.castShadow = false; G.scene.add(o); G.noReflect.push(o); } ARC.d.instanceMatrix.setUsage(T.DynamicDrawUsage); }
    const a = aimCamPose(P), v = throwVel(a.dir, _tmp), p = _sp.set(P.x - Math.cos(G.cam.yaw) * 0.25, P.y + 1.75, P.z + Math.sin(G.cam.yaw) * 0.25); let n = 0;
    for (; n < 34; n++) { for (let q = 0; q < 2; q++) { v.y -= 9.8 * 0.035; p.addScaledVector(v, 0.035); } _pm.makeScale(n < 3 ? 0 : 1, n < 3 ? 0 : 1, n < 3 ? 0 : 1).setPosition(p.x, p.y, p.z); ARC.d.setMatrixAt(n, _pm); if (p.y < G.ground(p.x, p.z) || G.pushOut({ x: p.x, z: p.z }, 0.05, p.y)) break; }
    ARC.d.count = n; ARC.d.instanceMatrix.needsUpdate = true; ARC.d.visible = ARC.r.visible = true; ARC.r.position.set(p.x, G.ground(p.x, p.z) + 0.06, p.z);
  }
  function meleeHit(P, w) {
    const fx = Math.sin(S.faceH), fz = Math.cos(S.faceH);
    let best = null, bd = w.reach + 0.4;
    for (const t of targetsList()) { const dx = t.x - P.x, dz = t.z - P.z, d = Math.hypot(dx, dz); if (d < bd && (dx * fx + dz * fz) / (d || 1) > 0.35) { bd = d; best = t; } }
    if (!best) return;
    const d = _tmp.set(best.x - P.x, 0, best.z - P.z).normalize(), o = best.o;
    if (o.damage) o.damage(w.dmg, d, 'player', false);
    else damagePed(o, w.dmg, d, 'player', false);
    if (o.dead) hitMarker(true); else hitMarker(false);
    sound(S.cur === 'faca' ? 'impact' : 'punch', best.x, best.y, best.z, 1); G.shake(0.12);
    if (G.crime && !(G.Police && G.Police.officers.includes(o))) G.crime(0.2, 'fight', { x: P.x, z: P.z });
    panic(P.x, P.z, 20, 'player');
  }
  // legs follow the movement (backwards = the walk cycle runs in reverse), the chest follows the aim. Returns the chest twist.
  function aimBody(P, dt, w) {
    const c = P.c, C = S.faceH + (w.hold === 'rifle' ? -0.5 : -0.12), mv = Math.hypot(P.vx || 0, P.vz || 0); let L = C, rev = false;
    if (mv > 0.4 && P.ground) { const m = Math.atan2(P.vx, P.vz); rev = Math.abs(G.angD(S.faceH, m)) > (S.rev ? 1.5 : 1.85); L = C + G.clamp(G.angD(C, rev ? m + Math.PI : m), -1.15, 1.15); }
    if (!S.legOn) { S.legOn = true; S.legH = c.root.rotation.y; S.ph = c.ph; } S.rev = rev;
    S.legH += G.angD(S.legH, L) * Math.min(1, dt * 14); const tw = G.angD(S.legH, C); if (Math.abs(tw) > 1.4) S.legH += tw - Math.sign(tw) * 1.4;
    if (rev) { const d = (c.ph - S.ph + 1) % 1; if (d < 0.5) c.ph = (c.ph - 2 * d + 2) % 1; } S.ph = c.ph;
    P.h = S.faceH; c.root.rotation.y = S.legH; return G.angD(S.legH, C);
  }
  const hudEl = document.getElementById('hud'), setD = (e, d) => { if (e._d !== d) { e._d = d; e.style.display = d; } };
  function updatePlayer(dt) {
    const P = G.Player; if (!P || !P.c) return;
    if (!S.owned[S.cur]) S.cur = 'punho';
    const w = W[S.cur], usable = canUse(P), hudOn = hudEl && hudEl.classList.contains('on'), inv = !!(G.Inv && G.Inv.isOpen()), inp = G.inp;
    if (!S.gun || S.gunId !== S.cur) { if (S.gun) S.gun.visible = false; S.gunId = S.cur; S.gun = S.guns[S.cur] || (S.guns[S.cur] = makeGun(S.cur)); }
    for (const k in S.guns) if (S.guns[k] && S.guns[k] !== S.gun) S.guns[k].visible = false;
    S.moving = Math.hypot(P.vx || 0, P.vz || 0) > 0.9; S.dragT = inp.camDX || inp.camDY ? 0.25 : S.dragT - dt;
    // buttons visibility
    const show = hudOn && (!P.vehicle || (G.driveByOK && G.driveByOK())) && !P.swim && !(G.Health && G.Health.dead) && !SHOP.open, foot = show && !P.vehicle, gunny = foot && !w.melee;
    { const V = !!P.vehicle, s = !V && !!w.melee; if (ui.fire._s !== s) { ui.fire._s = s; ui.fire.innerHTML = s ? SVG_FIST : SVG_FIRE; ui.fire.classList.toggle('soco', s); ui.fire.setAttribute('aria-label', s ? 'Bater' : 'Atirar'); } }
    setD(ui.fire, show && (!P.vehicle || P.vehicle.tiro || ['uzi', 'taurus', 'glock'].some((q) => S.owned[q] && S.owned[q].mag + S.owned[q].res > 0)) ? 'grid' : 'none'); setD(ui.fire2, 'none'); setD(ui.aim, gunny ? 'grid' : 'none'); setD(ui.rel, gunny && !w.noReload ? 'grid' : 'none'); setD(ui.chip, hudOn && !P.vehicle ? 'flex' : 'none');
    if (!show && S.fire) { S.fire = 0; S.fireHeld = false; }
    if (!usable && !P.vehicle) { S.aimHeld = S.nadeAim = false; S.firePressed = false; } if (P.vehicle) S.aimHeld = S.nadeAim = S.firePressed = false;
    // timers
    S.cd -= dt; S.hipT -= dt; S.snapT -= dt; if (S.press > 0 && (S.press -= dt) <= 0) S.firePressed = false;
    if (S.cd < -0.05) S.heat = Math.max(0, S.heat - dt * 3); S.kick = Math.max(0, S.kick - dt * 0.7);
    if (S.cd < -0.06 && (S.recP > 0 || S.recY)) { const k = Math.min(1, dt * 9); G.cam.pitch += S.recP * k * 0.85; G.cam.yaw -= S.recY * k * 0.85; S.recP *= 1 - k; S.recY *= 1 - k; if (S.recP < 0.0004) { S.recP = S.recY = 0; S.shotN = 0; } }
    if (S.recP > 0 && inp.camDY > 0) S.recP = Math.max(0, S.recP - inp.camDY * 0.004); // the player already pulled down: don't give it back twice
    if (S.saveT > 0 && (S.saveT -= dt) <= 0) persist(); // spent ammo is saved a moment after the last shot
    if (S.autoRel > 0 && (S.autoRel -= dt) <= 0) startReload();
    if (S.reload > 0) { S.reload -= dt; reloadSteps(w); if (S.reload <= 0) endReload(); else if (S.cur === 'boito' && S.firePressed && S.owned.boito.mag > 0) endReload(1 - S.reload / w.reload); }
    ui.rel.classList.toggle('idle', !(S.reload > 0)); if (S.reload > 0) ui.rel.style.setProperty('--p', (1 - S.reload / w.reload).toFixed(3));
    // aiming state: ADS (toggle) or gun raised by firing
    if (S.aimHeld && inp.run && !S.fireHeld && inp.my > 0.5) S.aimHeld = false; // sprinting lowers the gun
    ui.aim.classList.toggle('on', S.aimHeld);
    const aiming = usable && S.aimHeld && !w.melee, fireIn = usable && !w.melee && (S.fireHeld || S.firePressed) && !(S.drawT > 0);
    if (fireIn && !w.throwable) { if (!(S.hipT > 0) && !aiming) S.snapT = 0.2; S.hipT = 1.1; }
    if (fireIn && w.throwable && !(S.swingT >= 0) && S.cd <= 0) { const a = S.owned[S.cur]; if (a && a.mag > 0) S.nadeAim = true; else { sound('click'); S.cd = 0.6; S.firePressed = false; G.toast('Acabou — compre mais na Loja de Armas', 1.4); } }
    const raised = usable && !w.melee && (aiming || S.hipT > 0 || S.nadeAim);
    AIMC.k = G.clamp(AIMC.k + (raised ? dt : -dt * 0.6) / 0.12, 0, 1); S.adsK = G.clamp(S.adsK + (aiming && !(w.scope && S.reload > 0) ? dt : -dt) / 0.13, 0, 1);
    S.readyK = G.clamp(S.readyK + (usable && !w.melee ? dt : -dt) / 0.35, 0, 1);
    S.pMin = raised ? -0.95 : Math.min(-0.25, S.pMin + dt * 1.6); G.camPitchMin = S.pMin; if (raised) G.canRun = false; // no sprinting with the gun up
    if (S.adsK > 0 && !P.vehicle) { const f = G.lerp(1, G.clamp(AIMC.fov / 62, 0.16, 1) * (G.CFG && G.CFG.camAds ? G.CFG.camAds : 1) * 1.15, S.adsK); inp.camDX *= f; inp.camDY *= f; }
    const firing = fireIn && !w.throwable;
    aimAssist(P, dt, w, usable && !w.melee && !w.throwable && !w.rocket, firing);
    S.lock = raised && S.near && S.near.ang < 0.06 ? S.near.t : null; // police.js: pointing a gun at an officer
    if (raised) { const a = aimCamPose(P); if (!S.legOn) S.faceH = P.c.root.rotation.y; S.faceH += G.angD(S.faceH, G.cam.yaw) * Math.min(1, dt * 24 + (firing ? 0.35 : 0)); _aimDir.copy(crosshairFar(a, w)).sub(_tmp.set(P.x, P.y + 1.45, P.z)).normalize(); }
    const dir = _aimDir.clone();
    let tw = 0; if (raised) tw = aimBody(P, dt, w); else S.legOn = false;
    // FIRE
    if (usable && S.cd <= 0 && !(S.drawT > 0)) {
      if (w.melee) { if (S.fireHeld || S.firePressed) { const t = pickTarget(P, P.c.root.rotation.y, 1.5, 3.2); S.faceH = t ? Math.atan2(t.x - P.x, t.z - P.z) : P.c.root.rotation.y; playerFire(P, w); S.firePressed = false; } }
      else if (w.throwable) { if (S.nadeAim && !S.fireHeld) { S.nadeAim = false; S.firePressed = false; const a = S.owned[S.cur]; a.mag--; S.swingT = 0; S.swingHit = false; S.cd = 1 / w.rate; S.throwDir = aimCamPose(P).dir.clone(); S.faceH = G.cam.yaw; S.hipT = 0.5; sound('swing', P.x, P.y + 1.4, P.z, 0.8); } }
      else if (S.reload <= 0 && (S.firePressed || (S.fireHeld && (w.auto || (!w.scope && !w.rocket && S.cd < -0.45 / w.rate))))) { // automatic: hold; semi: tap fast or hold for a slower rhythm
        S.gun.visible = true; pose(P.c, { mode: 'aim', dir, gun: S.gun, hold: w.hold, kick: S.kick, twist: tw }); // pose first, so the muzzle is where the hands are
        playerFire(P, w); S.firePressed = false; S.posed = true;
      }
    }
    // melee swing / throw timing
    if (S.swingT >= 0) { S.swingT += dt / (w.throwable ? 0.5 : 0.36); if (!S.swingHit && S.swingT > 0.45) { S.swingHit = true; if (w.throwable) throwNade(P); else meleeHit(P, w); } if (S.swingT >= 1) S.swingT = -1; }
    if (S.drawT > 0) S.drawT -= dt;
    drawArc(P, S.nadeAim);
    // pose
    const g = S.gun, ry = P.c.root.rotation.y, fwd = raised ? _tmp.set(Math.sin(S.faceH), 0, Math.cos(S.faceH)) : _tmp.set(Math.sin(ry), 0, Math.cos(ry));
    if (!P.c.root.visible || P.vehicle) { if (g) g.visible = false; }
    else if (P.handsUp) pose(P.c, { mode: 'hands', dir: fwd, gun: g });
    else if (P.swim || P.fall) { if (g) g.visible = false; }
    else if (w.melee || w.throwable) {
      if (S.swingT >= 0 && w.melee) P.c.root.rotation.y = P.h = S.faceH;
      if (g) g.visible = !(w.throwable && ((S.swingT >= 0 && S.swingHit) || !(S.owned[S.cur] && S.owned[S.cur].mag > 0)));
      if (S.swingT >= 0) pose(P.c, { mode: 'swing', dir: fwd, gun: g, hold: 'melee', s: S.swingT, twist: tw });
      else if (S.nadeAim) pose(P.c, { mode: 'swing', dir: fwd, gun: g, hold: 'melee', s: 0.28, twist: tw });
      else if (g) pose(P.c, { mode: 'hold', dir: fwd, gun: g, hold: 'melee' });
    } else {
      g.visible = true;
      if (S.posed) S.posed = false;
      else if (S.drawT > 0) pose(P.c, { mode: 'draw', dir: fwd, gun: g, hold: w.hold, style: RSTYLE(S.cur), f: 1 - S.drawT / 0.42, twist: tw });
      else if (S.reload > 0) pose(P.c, { mode: 'reload', dir: fwd, gun: g, hold: w.hold, style: RSTYLE(S.cur), f: 1 - S.reload / w.reload, twist: tw });
      else if (raised) pose(P.c, { mode: 'aim', dir, gun: g, hold: w.hold, kick: S.kick, twist: tw });
      else pose(P.c, { mode: w.hold === 'rifle' ? 'low' : 'hold', dir: fwd, gun: g, hold: w.hold });
    }
    // vest on the player
    if (S.vest) { const on = G.Health && G.Health.armor > 0 && P.c.root.visible && !P.vehicle; S.vest.visible = on; if (on) { wearVest(P.c, S.vest); S.vest.updateWorld(); } }
    // HUD: crosshair (gap = the real spread), red over someone hostile, scope
    const scoped = w.scope && S.adsK > 0.75, showX = foot && !w.melee && usable && !scoped && !G.camOverride;
    setD(ui.x, showX ? 'block' : 'none'); setD(ui.scope, scoped && usable ? 'block' : 'none');
    if (scoped) { P.c.root.visible = false; if (g) g.visible = false; if (S.vest) S.vest.visible = false; }
    if (showX) {
      const gap = Math.max(4, spreadNow(w) * innerHeight / 2 / Math.tan((AIMC.k > 0.5 ? AIMC.fov : 62) * Math.PI / 360) + 2 + S.kick * innerHeight * 0.13); S.gap = S.gap ? S.gap + (gap - S.gap) * Math.min(1, dt * 22) : gap;
      const gs = S.gap.toFixed(1) + 'px'; if (gs !== S.gapS) { S.gapS = gs; ui.x.style.setProperty('--g', gs); }
      S.over = !!(S.near && S.near.t.threat >= 2 && S.near.ang < Math.atan((S.near.t.r || 0.36) / S.near.hd) + 0.004); if (!S.near && G.CFG && !G.CFG.aim && (S.ovT = (S.ovT || 0) + 1) % 4 === 0) { const a = aimCamPose(P), h = trace(_t2.copy(a.pos).addScaledVector(a.dir, a.adv).clone(), a.dir, w.range, 'player'); S.over0 = !!(h.obj && !NOBODY[h.kind] && (h.obj.armed || h.obj.hostile || h.obj.threat >= 2)); }
      const cl = (S.over || (G.CFG && !G.CFG.aim && S.over0) ? 'foe' : '') + (raised ? '' : ' idle'); if (ui.x._c !== cl) { ui.x._c = cl; ui.x.className = cl; }
    }
    refreshChip();
    // shops: Solmar Tático opens when you walk in; the gun shops of the districts with the action button
    const near = (o, r) => Math.abs(P.x - o.x) < r && Math.abs(P.z - o.z) < r; SHOP.near = null;
    if (!P.vehicle && !inv) {
      if (SHOP.grp && near(SHOP, 1.7)) { if (!SHOP.inside) { SHOP.inside = true; openShop(); } }
      else for (const s of GUNSHOPS) if (near(s, 3)) { SHOP.near = s; if (!SHOP.open) G.actLabel = '🛒 ' + (s.name || 'LOJA DE ARMAS'); break; }
    }
    if (!near(SHOP, 3)) SHOP.inside = false; if (SHOP.open && (P.vehicle || !near(SHOP.at, 4.5))) closeShop();
  }
  let GUNSHOPS = [];
  // cheap version of the crosshair point for the pose (no world trace: convergence at the nearest target or 40 m)
  const crosshairFar = (a, w) => _sp.copy(a.pos).addScaledVector(a.dir, S.near && S.near.ang < 0.1 ? Math.max(3, S.near.hd) : Math.min(w.range || 40, 40));

  // ------------------------------------------------------------------ test hooks (harness only)
  function testSetup() {
    const P = G.Player;
    if (TEST === 'guns') {
      // all weapon models lined up in front of a fixed camera at (416,1.5,40) looking +z
      ORDER.forEach((id, i) => { const m = makeGun(id); if (!m) return; m.visible = true; m.position.set(421.0 - (i % 3) * 0.95, 1.85 - Math.floor(i / 3) * 0.3, 47); m.rotation.y = -Math.PI / 2; });
      if (P.c) P.c.root.visible = false;
    }
    if (TEST === 'shop') { P.x = SHOP.x + 6; P.z = SHOP.z + 3; }
  }
  G.Combat = {
    W, ORDER, CATS, catOf, WIMG, ICON, ICON_W, swap, setAim, startReload, endReload, burn, vib, trigger: (on) => { S.fireHeld = !!on; if (on) { S.firePressed = true; S.press = 0.3; } }, openWheel: () => G.Inv && G.Inv.open('armas'), closeWheel: () => G.Inv && G.Inv.close(), explode, makeGun, pose, rig, aimBone, ik2, palma, fecha, shot, npcFire, trace, sound, gunSound, muzzleFlash, sparks, puff, tracer, give, select, cycle,
    FIRES, owned: () => S.owned, current: () => S.cur, state: S, extraTargets, dropGun, makeVestMesh, wearVest, damagePed, armPed, panic, openShop, closeShop, SHOP,
    isAiming: () => AIMC.k > 0.5, playerArmed: () => !W[S.cur].melee, targetsList, hitMarker, witnesses, // [Veículos] drive-by uses targetsList + hitMarker
  };
  G.register({
    name: 'combat', label: 'Abastecendo a Loja de Armas…',
    init() {
      load(); buildFX(); buildUI(); buildPickups(); buildShop();
      S.guns = {};
      ICON.vest = (() => { const c = G.cv(256, 96), g = c.getContext('2d'); g.fillStyle = '#26303e'; g.beginPath(); g.moveTo(88, 10); g.lineTo(108, 10); g.lineTo(128, 26); g.lineTo(148, 10); g.lineTo(168, 10); g.lineTo(178, 88); g.lineTo(78, 88); g.closePath(); g.fill(); g.fillStyle = '#3d7bff'; g.fillRect(100, 44, 56, 8); return c.toDataURL(); })();
      ICON.kit = (() => { const c = G.cv(256, 96), g = c.getContext('2d'); g.fillStyle = '#e9ecef'; g.fillRect(74, 20, 108, 68); g.fillStyle = '#9aa1a8'; g.fillRect(108, 8, 40, 12); g.fillStyle = '#d7262b'; g.fillRect(118, 32, 20, 44); g.fillRect(106, 44, 44, 20); return c.toDataURL(); })();
      try { renderIcons(); } catch (e) { console.warn('icons', e); }
      ui.shop.addEventListener('click', shopClick); ui.shop.addEventListener('pointerdown', (e) => e.stopPropagation());
      GUNSHOPS = ((G.World && G.World.shops) || []).filter((s) => s.type === 'gun');
      const pa = G.onAct; G.onAct = (...a) => { if (SHOP.near && !G.Player.vehicle) { openShop(SHOP.near); return true; } return pa ? pa(...a) : false; };
      refreshChip();
      // over-the-shoulder camera: adjust the camera right before the frame is drawn
      const base = G.render;
      G.render = () => { applyAimCam(); if (base) base(); else G.renderer.render(G.scene, G.camera); };
      S.vest = makeVestMesh(false);
      if (TEST) testSetup();
    },
    update(dt, t) {
      if (!G.People || !G.Player || !G.Player.c) return;
      updatePlayer(dt);
      updateArmedPeds(dt); updateFlinch(dt);
      // dead peds: respawned by people.js → clear our flags
      for (const p of G.peds) if (p.dead && !p.fall) { p.dead = false; p.hp = 100; p.armed = null; p.armedTried = false; }
        else if (!p.dead && p.hp < 100 && !p.fall && p.mode === 'off') p.hp = 100;
      for (const p of G.peds) if (p._armAfterFall && !p.fall && !p.dead) { p._armAfterFall = false; armPed(p); }
      updatePickups(dt, t);
      updateNades(dt); updateFires(dt); updateFeedback(dt);
      updateFX(dt);
      if (TEST === 'aim' || TEST === 'fire') { S.aimHeld = true; if (TEST === 'fire') { S.fireHeld = true; } }
    },
  });
})();

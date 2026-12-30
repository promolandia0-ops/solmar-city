// ============================================================================
// SOLMAR CITY — som.js: every gun, engine, tyre and crash sound, built from maths.
//  * Everything is rendered ONCE into AudioBuffers (plain JS, no download); playing one costs 1 source + 1-3 nodes.
//  * Shot = crack (N-wave + bright noise) + muzzle blast (Friedlander wave) + body (noise whose low-pass falls) + bark
//    (resonance) + thump (falling sine) + mechanism, saturated together; the tail of the place is a separate buffer.
//  * Engine = one pulse per ignition, at the crank angles of the real firing order, through exhaust resonances.
//    Two loops (low / high rpm) cross-faded and pitched by the rpm; load opens the filter.
// API: G.Som = { gun, hit, engine, crash, update, bank, ENG, GUN, renderGun, renderEngine }  Loaded before combat.js.
// ============================================================================
(function () {
  const G = window.G, SR = 32000, PI2 = Math.PI * 2, cl = (x, a, b) => Math.max(a, Math.min(b, x));
  let sd = 12345; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }, wn = () => rnd() * 2 - 1;
  const mkBuf = (chs) => { const b = new AudioBuffer({ length: chs[0].length, numberOfChannels: chs.length, sampleRate: SR }); chs.forEach((c, i) => b.copyToChannel(c, i)); return b; };
  const norm = (y, pk) => { let m = 1e-9; for (let i = 0; i < y.length; i++) m = Math.max(m, Math.abs(y[i])); for (let i = 0; i < y.length; i++) y[i] *= pk / m; return y; };
  const fade = (y, s = 0.02) => { const n = Math.min(y.length, s * SR | 0); for (let i = 0; i < n; i++) y[y.length - 1 - i] *= i / n; return y; };
  // decaying resonance added to y (a struck piece of metal / glass / wood)
  const ring = (y, t0, f, amp, tau) => { const s = t0 * SR | 0, w = PI2 * f / SR, d = Math.exp(-1 / (tau * SR)); let a = amp; for (let i = s; i < y.length && a > 1e-4; i++) { y[i] += a * Math.sin(w * (i - s)); a *= d; } };
  // noise burst through a 2-pole low-pass (fc falls from f1 to f0) minus an optional high-pass
  const burst = (y, t0, amp, tau, f1, f0 = f1, hp = 0, at = 0.0005) => { const s = t0 * SR | 0, n = Math.min(y.length - s, tau * 7 * SR | 0); let a = 0, b = 0, h = 0; const kh = 1 - Math.exp(-PI2 * hp / SR);
    for (let i = 0; i < n; i++) { const t = i / SR, fc = f0 + (f1 - f0) * Math.exp(-t / (tau * 0.4)), k = 1 - Math.exp(-PI2 * fc / SR); a += k * (wn() - a); b += k * (a - b); let v = b * Math.min(3.2, Math.sqrt(9000 / fc)); if (hp) { h += kh * (v - h); v -= h; } y[s + i] += v * amp * Math.exp(-t / tau) * Math.min(1, t / at); } };

  // ---------------------------------------------------------------- guns
  // ck crack, T blast length (s), bl blast, bd body [amp, tau, fHigh, fLow], bk bark [amp, Hz, tau], th thump [amp, f0, f1, tau], me mechanism [[t, Hz, amp]...], dr drive, tl tail level, tr tail pitch, v loudness, R distance scale
  const GUN = {
    glock: { d: 0.34, ck: 0.75, T: 0.0011, bl: 1.1, bd: [0.8, 0.042, 9000, 900], bk: [0.8, 1250, 0.016], th: [0.55, 260, 110, 0.032], me: [[0.045, 3100, 0.1], [0.07, 2200, 0.08]], dr: 2.4, tl: 0.42, tr: 1.25, v: 0.8, R: 22 },
    pesada: { d: 0.42, ck: 0.4, T: 0.0019, bl: 1.3, bd: [0.95, 0.06, 5600, 560], bk: [0.8, 720, 0.024], th: [1, 190, 72, 0.055], me: [[0.055, 2500, 0.11], [0.085, 1800, 0.09]], dr: 2.7, tl: 0.5, tr: 1.05, v: 0.9, R: 26 },
    taurus: { d: 0.55, ck: 1, T: 0.0016, bl: 1.5, bd: [1, 0.075, 8200, 480], bk: [0.9, 900, 0.028], th: [1, 215, 64, 0.07], me: [], dr: 3.1, tl: 0.62, tr: 1, v: 0.98, R: 32 },
    uzi: { d: 0.2, ck: 0.55, T: 0.0009, bl: 0.9, bd: [0.7, 0.026, 10500, 1500], bk: [0.8, 1550, 0.011], th: [0.55, 300, 150, 0.022], me: [[0.026, 3700, 0.2], [0.043, 2700, 0.16]], dr: 2.2, tl: 0.26, tr: 1.45, v: 1.0, R: 18 },
    smg: { d: 0.26, ck: 0.42, T: 0.0015, bl: 0.9, bd: [0.75, 0.036, 5200, 800], bk: [1.3, 640, 0.02], th: [0.55, 210, 125, 0.03], me: [[0.032, 2900, 0.14], [0.052, 2000, 0.1]], dr: 2.4, tl: 0.32, tr: 1.3, v: 1.0, R: 21 },
    boito: { d: 0.85, ck: 0.35, T: 0.0036, bl: 1.6, bd: [1.25, 0.13, 4600, 260], bk: [0.7, 430, 0.05], th: [1.3, 135, 42, 0.12], me: [], dr: 3.6, tl: 0.85, tr: 0.78, v: 1.12, R: 38 },
    auto12: { d: 0.55, ck: 0.42, T: 0.0029, bl: 1.5, bd: [1.1, 0.085, 5400, 360], bk: [0.75, 540, 0.035], th: [1.15, 155, 52, 0.08], me: [[0.07, 1700, 0.15], [0.12, 1250, 0.13]], dr: 3.3, tl: 0.6, tr: 0.88, v: 1.02, R: 34 },
    ak47: { d: 0.5, ck: 1.25, T: 0.002, bl: 1.4, bd: [1, 0.062, 8800, 520], bk: [0.95, 680, 0.026], th: [1.05, 180, 62, 0.055], me: [[0.05, 1900, 0.15], [0.078, 1350, 0.13]], dr: 3.2, tl: 0.55, tr: 0.98, v: 0.97, R: 42 },
    carabina: { d: 0.42, ck: 1.5, T: 0.0013, bl: 1.2, bd: [0.9, 0.045, 11500, 760], bk: [0.85, 1050, 0.018], th: [0.8, 220, 88, 0.04], me: [[0.038, 3300, 0.13], [0.062, 2500, 0.1]], dr: 2.9, tl: 0.5, tr: 1.15, v: 0.9, R: 40 },
    parafal: { d: 0.68, ck: 1.4, T: 0.0025, bl: 1.6, bd: [1.15, 0.088, 7800, 380], bk: [0.95, 540, 0.036], th: [1.25, 160, 50, 0.08], me: [[0.06, 1600, 0.13], [0.095, 1150, 0.12]], dr: 3.6, tl: 0.7, tr: 0.88, v: 1.06, R: 48 },
    sniper: { d: 1.05, ck: 2, T: 0.0028, bl: 1.6, bd: [1.1, 0.15, 9200, 300], bk: [0.8, 600, 0.05], th: [1.3, 150, 40, 0.13], me: [], dr: 3.7, tl: 1, tr: 0.82, v: 1.14, R: 62 },
    sniper2: { d: 1.4, ck: 1.9, T: 0.0046, bl: 2, bd: [1.5, 0.22, 7000, 170], bk: [0.9, 340, 0.08], th: [1.7, 112, 29, 0.2], me: [[0.16, 900, 0.1]], dr: 4.4, tl: 1.25, tr: 0.66, v: 1.25, R: 75 },
    m60: { d: 0.48, ck: 1.1, T: 0.0027, bl: 1.6, bd: [1.1, 0.056, 6400, 420], bk: [0.9, 470, 0.028], th: [1.35, 148, 56, 0.06], me: [[0.036, 1500, 0.24], [0.058, 2300, 0.18], [0.082, 1050, 0.18]], dr: 3.7, tl: 0.55, tr: 0.84, v: 1.04, R: 48 },
    lanca: { d: 1.5, ck: 0.15, T: 0.006, bl: 1.2, bd: [1, 0.12, 3000, 240], bk: [0.4, 260, 0.08], th: [1.2, 96, 34, 0.16], me: [], dr: 2.6, tl: 0.8, tr: 0.7, v: 1.05, R: 45, wh: 1 },
    canhao: { d: 1.7, ck: 0.7, T: 0.009, bl: 2.2, bd: [1.7, 0.3, 3600, 110], bk: [0.9, 210, 0.12], th: [2, 84, 24, 0.3], me: [], dr: 4.6, tl: 1.4, tr: 0.56, v: 1.3, R: 85 },
  };
  function renderGun(id, seed = 1) {
    const p = GUN[id], y = new Float32Array(p.d * SR | 0); sd = 1000 + seed * 7919 + id.length * 131; const j = () => 1 + wn() * 0.05, q = 0.0006;
    { const s = q * SR | 0, L = 0.0005 * SR | 0; for (let i = 0; i < L * 2; i++) y[s + i] += p.ck * (1 - i / L) * 0.9; burst(y, q, p.ck * 1.1, 0.0055, 15000, 15000, 3200, 0.00005); }
    { const s = (q + 0.0004) * SR | 0, T = p.T * j() * SR; for (let i = 0; i < T * 6 && s + i < y.length; i++) y[s + i] += p.bl * (1 - i / T) * Math.exp(-i / T * 0.9); }
    burst(y, q, p.bd[0] * j(), p.bd[1] * j(), p.bd[2] * j(), p.bd[3]);
    { const f = p.bk[1] * j(), s = q * SR | 0, r = Math.exp(-1 / (p.bk[2] * SR)), c = 2 * r * Math.cos(PI2 * f / SR); let a = 0, b = 0; const g = (1 - r) * 9 * p.bk[0]; for (let i = s; i < y.length; i++) { const t = (i - s) / SR, e = Math.exp(-t / p.bk[2]), v = c * a - r * r * b + (t < 0.12 ? wn() * e : 0); b = a; a = v; y[i] += v * g; } }
    { const f0 = p.th[1] * j(), f1 = p.th[2], tau = p.th[3]; let ph = 0; for (let i = q * SR | 0; i < y.length; i++) { const t = i / SR - q; ph += PI2 * (f1 + (f0 - f1) * Math.exp(-t / (tau * 0.5))) / SR; y[i] += p.th[0] * Math.sin(ph) * Math.exp(-t / tau) * Math.min(1, t / 0.0015); } }
    for (const [t, f, a] of p.me) { burst(y, t, a * 1.4, 0.006, 9000, 6000, 1500); ring(y, t, f * j(), a, 0.014); ring(y, t, f * 1.63, a * 0.6, 0.009); }
    if (p.wh) { let a = 0, b = 0; for (let i = 0.03 * SR | 0; i < y.length; i++) { const t = i / SR, k = 1 - Math.exp(-PI2 * (700 + 2600 * Math.exp(-t * 2.2)) / SR); a += k * (wn() - a); b += k * (a - b); y[i] += (a * 0.4 + b) * 0.9 * Math.min(1, (t - 0.03) / 0.05) * Math.exp(-t / 0.42); } }
    { const d = 0.0068 * SR | 0; let a = 0; for (let i = y.length - 1; i >= d; i--) { a += 0.35 * (y[i - d] - a); y[i] += a * 0.38; } } // the ground, two steps away
    const nr = norm(y, 1); for (let i = 0; i < nr.length; i++) nr[i] = Math.tanh(nr[i] * p.dr); return norm(fade(nr), 0.95);
  }
  // the place answers: open field (rolls away), street (slaps between buildings), room (dense, bright, short), tunnel (long, booming)
  const PLACE = { aberto: { d: 1.9, g: 0.5 }, rua: { d: 1.3, g: 0.8 }, casa: { d: 0.45, g: 0.75 }, tunel: { d: 2.6, g: 0.95 } };
  function renderTail(k) {
    const n = PLACE[k].d * SR | 0, C = []; sd = 777 + k.length * 91;
    for (let ch = 0; ch < 2; ch++) {
      const y = new Float32Array(n); let a = 0, b = 0;
      const diff = (g, tau, f1, f0, at) => { for (let i = 0; i < n; i++) { const t = i / SR, q = 1 - Math.exp(-PI2 * (f0 + (f1 - f0) * Math.exp(-t / tau)) / SR); a += q * (wn() - a); b += q * (a - b); y[i] += b * g * Math.min(1, t / at) * Math.exp(-t / tau) * (k === 'aberto' ? 1 + 0.35 * Math.sin(t * 17 + ch) * Math.sin(t * 7.3) : 1); } };
      if (k === 'aberto') { diff(1.9, 0.42, 1300, 170, 0.05); for (const [t, g] of [[0.21, 0.35], [0.44, 0.28], [0.79, 0.2]]) burst(y, t + ch * 0.013, g, 0.09, 900, 260, 0, 0.02); }
      else if (k === 'rua') { diff(0.7, 0.24, 2600, 350, 0.02); [0.038, 0.066, 0.104, 0.151, 0.214, 0.297, 0.402, 0.55].forEach((t, i) => burst(y, t * (1 + ch * 0.06), 1 * Math.pow(0.74, i), 0.026 + i * 0.006, 4200 * Math.pow(0.8, i), 700 * Math.pow(0.88, i), 0, 0.002)); }
      else if (k === 'casa') { diff(1.2, 0.075, 5200, 700, 0.003); for (let i = 0; i < 9; i++) burst(y, 0.004 + i * 0.0083 * (1 + ch * 0.1), 0.6 * Math.pow(0.78, i), 0.008, 6500, 2000, 0, 0.0005); }
      else { diff(1.9, 0.62, 1900, 210, 0.01); for (let i = 0; i < 12; i++) burst(y, 0.03 + i * 0.062 * (1 + ch * 0.03), 0.8 * Math.pow(0.82, i), 0.04, 1800 * Math.pow(0.9, i), 420, 0, 0.004); [92, 141, 207].forEach((f, i) => ring(y, 0.004, f * (1 + ch * 0.01), 0.16 - i * 0.03, 0.55)); }
      C.push(norm(fade(y, 0.08), 0.8));
    }
    return C;
  }

  // ---------------------------------------------------------------- one-shots
  const ONE = {
    concreto: [0.2, (y) => { burst(y, 0, 1, 0.012, 9000, 2500, 500); burst(y, 0.004, 0.6, 0.035, 2600, 800); for (let i = 0; i < 6; i++) burst(y, 0.03 + rnd() * 0.12, 0.12, 0.004, 7000, 5000, 1500); }],
    lata: [0.22, (y) => { burst(y, 0, 1, 0.008, 10000, 3800, 700); burst(y, 0.003, 0.6, 0.028, 3400, 900, 250); for (let i = 0; i < 11; i++) ring(y, rnd() * 0.004, 620 * Math.pow(1.24, i) * (0.92 + rnd() * 0.16), 0.13, 0.006 + rnd() * 0.011); }],
    vidro: [0.75, (y) => { burst(y, 0, 1, 0.03, 15000, 9000, 3000); for (let i = 0; i < 70; i++) { const t = Math.pow(rnd(), 1.6) * 0.55; ring(y, t, 3000 + rnd() * 7000, 0.2 * (1 - t), 0.004 + rnd() * 0.012); burst(y, t, 0.2 * (1 - t), 0.004, 15000, 10000, 3500); } }],
    carne: [0.18, (y) => { burst(y, 0, 1, 0.02, 1600, 350); burst(y, 0.002, 0.25, 0.008, 6000, 3000, 900); let p = 0; for (let i = 0; i < y.length; i++) { const t = i / SR; p += PI2 * (70 + 90 * Math.exp(-t / 0.02)) / SR; y[i] += 0.8 * Math.sin(p) * Math.exp(-t / 0.03); } }],
    terra: [0.2, (y) => { burst(y, 0, 1, 0.03, 1500, 400); for (let i = 0; i < 9; i++) burst(y, 0.02 + rnd() * 0.13, 0.13, 0.005, 3600, 2400, 500); }],
    agua: [0.5, (y) => { burst(y, 0, 0.9, 0.07, 5200, 900, 350, 0.004); for (let i = 0; i < 7; i++) { const t = 0.05 + rnd() * 0.3; ring(y, t, 500 + rnd() * 900, 0.18, 0.02); } }],
    capsula: [0.42, (y) => { [[0, 1], [0.085, 0.6], [0.15, 0.38], [0.195, 0.24]].forEach(([t, a]) => { ring(y, t, 4350 * (0.97 + rnd() * 0.06), 0.5 * a, 0.03); ring(y, t, 6900, 0.35 * a, 0.02); ring(y, t, 9800, 0.2 * a, 0.011); burst(y, t, 0.3 * a, 0.002, 14000, 14000, 4000); }); }],
    cartucho: [0.34, (y) => { [[0, 1], [0.1, 0.5], [0.17, 0.28]].forEach(([t, a]) => { ring(y, t, 1050, 0.5 * a, 0.012); ring(y, t, 2400, 0.3 * a, 0.012); burst(y, t, 0.5 * a, 0.006, 5000, 3000, 500); }); }],
    clique: [0.09, (y) => { burst(y, 0, 1, 0.0022, 13000, 13000, 2200); ring(y, 0, 2900, 0.5, 0.006); burst(y, 0.022, 0.5, 0.002, 11000, 11000, 2500); }],
    carrFora: [0.26, (y) => { burst(y, 0, 0.8, 0.004, 10000, 6000, 1500); ring(y, 0, 2300, 0.4, 0.01); burst(y, 0.02, 0.35, 0.045, 5200, 2600, 900, 0.015); }],
    carrDentro: [0.26, (y) => { burst(y, 0, 0.35, 0.03, 4200, 3000, 900, 0.02); burst(y, 0.075, 1, 0.009, 7000, 1800, 250); ring(y, 0.075, 1500, 0.5, 0.013); ring(y, 0.075, 420, 0.5, 0.014); }],
    ferrolho: [0.3, (y) => { burst(y, 0, 0.7, 0.012, 8000, 4000, 1200); ring(y, 0, 1850, 0.35, 0.013); burst(y, 0.02, 0.22, 0.05, 6500, 4500, 1800, 0.02); burst(y, 0.115, 1, 0.009, 9000, 3000, 500); ring(y, 0.115, 2450, 0.5, 0.018); ring(y, 0.115, 980, 0.45, 0.013); }],
    bomba: [0.42, (y) => { burst(y, 0, 1, 0.012, 5200, 2000, 300); ring(y, 0, 760, 0.55, 0.016); burst(y, 0.02, 0.3, 0.05, 3800, 2600, 700, 0.03); burst(y, 0.17, 1.1, 0.013, 6000, 2200, 300); ring(y, 0.17, 1020, 0.6, 0.018); }],
    municao: [0.16, (y) => { burst(y, 0, 0.8, 0.006, 6000, 3000, 600); ring(y, 0, 1300, 0.4, 0.009); burst(y, 0.045, 0.5, 0.008, 4000, 2500, 500); }],
    zunido: [0.3, (y) => { burst(y, 0.028, 1.4, 0.0022, 15000, 15000, 3000, 0.0001); let a = 0, b = 0, p = 0; for (let i = 0; i < y.length; i++) { const t = i / SR, f = 1500 + 3100 / (1 + Math.exp((t - 0.05) * 60)), k = 1 - Math.exp(-PI2 * f / SR); const w = wn(); a += k * (w - a); b += k * 0.5 * (a - b); p += PI2 * f / SR; const e = Math.exp(-Math.pow((t - 0.05) / 0.05, 2)); y[i] += ((a - b) * 0.9 + Math.sin(p) * 0.08) * e; } }],
    ricochete: [0.55, (y) => { burst(y, 0, 0.7, 0.006, 11000, 6000, 2000); let p = 0; for (let i = 0; i < y.length; i++) { const t = i / SR; p += PI2 * (1300 + 2300 * Math.exp(-t * 4.5) + 70 * Math.sin(t * 190)) / SR; y[i] += (Math.sin(p) + 0.3 * Math.sin(p * 2.01)) * 0.4 * Math.exp(-t / 0.13) * Math.min(1, t / 0.006); } }],
    estouro: [0.22, (y) => { burst(y, 0, 1, 0.024, 3600, 500, 90, 0.0008); ring(y, 0, 185, 0.9, 0.026); ring(y, 0, 430, 0.5, 0.016); burst(y, 0.045, 0.45, 0.012, 3000, 700, 90); }, 2.4],
    alivio: [0.4, (y) => { let a = 0, b = 0; for (let i = 0; i < y.length; i++) { const t = i / SR, f = 5200 * Math.exp(-t * 4) + 900, k = 1 - Math.exp(-PI2 * f / SR), w = wn(); a += k * (w - a); b += k * 0.45 * (a - b); y[i] += (a - b) * Math.min(1, t / 0.012) * Math.exp(-t / 0.11) * (0.75 + 0.25 * Math.sin(t * 220)); } }],
    baque: [0.6, (y) => { burst(y, 0, 1.2, 0.05, 1500, 160); let p = 0; for (let i = 0; i < y.length; i++) { const t = i / SR; p += PI2 * (38 + 75 * Math.exp(-t / 0.04)) / SR; y[i] += 1.2 * Math.sin(p) * Math.exp(-t / 0.11); } }, 2.6],
    // folding sheet metal: a dense run of dull cracks; no tone lasts (a few lasting tones made every crash a bell)
    amassa: [0.8, (y) => { burst(y, 0, 1.2, 0.05, 5200, 520, 120); for (let i = 0; i < 34; i++) { const t = Math.pow(rnd(), 1.5) * 0.5, f = 700 + rnd() * 3600; burst(y, t, 0.55 * (1 - t * 1.7), 0.008 + rnd() * 0.022, f * 1.6, f * 0.5, 160); } }, 2.2],
    explode: [2.4, (y) => { burst(y, 0, 1.6, 0.5, 5200, 95, 0, 0.0004); burst(y, 0, 1.2, 0.012, 14000, 5000, 900); let p = 0; for (let i = 0; i < y.length; i++) { const t = i / SR; p += PI2 * (25 + 75 * Math.exp(-t / 0.11)) / SR; y[i] += 1.7 * Math.sin(p) * Math.exp(-t / 0.42); } for (let i = 0; i < 22; i++) burst(y, 0.25 + rnd() * 1.5, 0.22, 0.012, 3500, 900, 200); }, 4],
  };
  const renderOne = (k) => { const o = ONE[k], y = new Float32Array(o[0] * SR | 0); sd = 4242 + k.length * 977 + k.charCodeAt(1); o[1](y); norm(y, 1); if (o[2]) for (let i = 0; i < y.length; i++) y[i] = Math.tanh(y[i] * o[2]); return norm(fade(y, 0.012), 0.9); };

  // ---------------------------------------------------------------- engines
  // red: real red line. an: crank angle (0-720) of each ignition. am: how loud each one reaches the ear. fo: exhaust resonances [Hz, gain, Q-ish decay s]. nz: pulse noise, dr: drive, kn: diesel knock, tk: valve tick, tb: turbo, pop: overrun bangs, v: level, hi: how bright under load
  const even = (n) => Array.from({ length: n }, (_, i) => i * 720 / n);
  const V8X = [1, 0.5, 0.95, 0.9, 0.45, 1, 0.5, 0.55]; // cross-plane crank: banks fire L R L L R L R R → the burble
  const ENG = {
    sedan: { red: 6500, an: even(4), am: [1, 0.9, 0.96, 0.88], fo: [[125, 1, 0.012], [360, 0.7, 0.006], [980, 0.3, 0.003]], nz: 0.25, dr: 1.6, v: 0.8, hi: 3200 },
    SUV: { red: 6200, an: even(6), am: [1, 0.8, 0.92, 0.84, 0.97, 0.78], fo: [[95, 1, 0.014], [250, 0.8, 0.008], [640, 0.35, 0.004]], nz: 0.22, dr: 1.7, v: 0.85, hi: 2600 },
    hatch: { red: 7200, an: even(4), am: [1, 0.72, 0.98, 0.7], fo: [[170, 1, 0.012], [520, 0.95, 0.007], [1450, 0.55, 0.003]], nz: 0.4, dr: 2.8, tb: 1, pop: 1, v: 1, hi: 5200 },
    super: { red: 8800, an: even(10), am: [1, 0.86, 0.97, 0.9, 1, 0.84, 0.95, 0.9, 0.98, 0.87], fo: [[330, 0.8, 0.007], [980, 1.1, 0.005], [2300, 0.75, 0.002]], nz: 0.18, dr: 2.5, pop: 1, v: 1.05, hi: 9000 },
    gt: { red: 7000, an: even(8), am: [1, 0.75, 0.98, 0.78, 0.96, 0.74, 1, 0.77], fo: [[140, 1.1, 0.013], [410, 1, 0.007], [1180, 0.55, 0.003]], nz: 0.26, dr: 2.6, tb: 0.5, pop: 1, v: 1.05, hi: 6000 },
    muscle: { red: 6000, an: even(8), am: V8X, fo: [[72, 1.3, 0.022], [190, 1, 0.012], [520, 0.5, 0.005]], nz: 0.35, dr: 3.2, pop: 1, v: 1.15, hi: 3600 },
    jeep: { red: 5200, an: even(6), am: [1, 0.95, 0.7, 1, 0.9, 0.72], fo: [[85, 1, 0.018], [300, 0.9, 0.008], [820, 0.45, 0.004]], nz: 0.5, dr: 2.2, tk: 0.25, v: 0.95, hi: 2500 },
    pickup: { red: 4400, an: even(4), am: [1, 0.86, 0.96, 0.82], fo: [[78, 1.2, 0.018], [230, 0.9, 0.01], [700, 0.4, 0.004]], nz: 0.4, dr: 2.3, kn: 0.55, tb: 0.9, v: 1, hi: 2600 },
    lowrider: { red: 4800, an: even(8), am: [1, 0.35, 0.9, 0.95, 0.3, 1, 0.35, 0.4], fo: [[58, 1.4, 0.028], [140, 0.9, 0.016], [330, 0.4, 0.007]], nz: 0.18, dr: 2, v: 1, hi: 1500 },
    van: { red: 4200, an: even(4), am: [1, 0.78, 1, 0.8], fo: [[92, 0.8, 0.012], [270, 0.5, 0.007], [1250, 1.3, 0.004]], nz: 0.45, dr: 1.9, kn: 0.95, v: 0.95, hi: 3000 },
    taxi: { red: 6300, an: even(3), am: [1, 0.9, 0.95], fo: [[130, 1, 0.013], [330, 0.8, 0.008], [900, 0.2, 0.003]], nz: 0.22, dr: 1.4, v: 0.78, hi: 2400 },
    velho: { red: 4700, an: [0, 176, 366, 538], am: [1, 0.55, 0.92, 0.5], fo: [[105, 0.5, 0.01], [560, 1.5, 0.011], [1650, 1, 0.004]], nz: 0.6, dr: 2.1, tk: 0.7, v: 0.95, hi: 4200 },
    motoS: { red: 12500, an: even(4), am: [1, 0.9, 0.96, 0.92], fo: [[260, 0.8, 0.007], [860, 1.1, 0.005], [2600, 0.8, 0.002]], nz: 0.22, dr: 2.6, pop: 1, v: 0.95, hi: 9000 },
    moto: { red: 8800, an: [0], am: [1], fo: [[120, 1, 0.012], [470, 1.1, 0.008], [1500, 0.5, 0.003]], nz: 0.55, dr: 2.7, tk: 0.35, v: 0.9, hi: 4600 },
    trator: { red: 2400, an: even(3), am: [1, 0.85, 0.95], fo: [[70, 1.2, 0.022], [210, 1, 0.012], [620, 0.5, 0.005]], nz: 0.6, dr: 2.6, kn: 0.8, v: 1.05, hi: 2300 },
    onibus: { red: 2500, an: even(6), am: [1, 0.9, 0.96, 0.88, 0.98, 0.86], fo: [[62, 1.2, 0.024], [170, 0.8, 0.013], [980, 0.3, 0.003]], nz: 0.35, dr: 2, kn: 0.5, tb: 0.7, v: 1, hi: 1900 },
    caminhao: { red: 2300, an: even(6), am: [1, 0.72, 0.95, 0.8, 1, 0.7], fo: [[52, 1.4, 0.03], [128, 1.1, 0.018], [390, 0.6, 0.008]], nz: 0.5, dr: 3, kn: 0.6, tb: 1, v: 1.15, hi: 2200 },
    tanque: { red: 2600, an: even(12), am: [1, 0.6, 0.9, 0.7, 0.96, 0.55, 1, 0.65, 0.88, 0.7, 0.94, 0.6], fo: [[40, 1.6, 0.045], [96, 1.3, 0.026], [260, 0.8, 0.012]], nz: 0.8, dr: 3.8, kn: 0.35, tb: 0.8, v: 1.25, hi: 1700 },
    jetski: { red: 8000, an: even(3), am: [1, 0.85, 0.95], fo: [[190, 1, 0.01], [640, 1, 0.006], [1900, 0.5, 0.0025]], nz: 0.7, dr: 2.3, v: 0.95, hi: 4200 },
  };
  const RLO = 0.27, RHI = 0.8; // the rpm (share of the red line) each loop is recorded at
  function renderEngine(id, at) {
    const e = ENG[id], rpm = e.red * at, cyc = 120 / rpm, N = Math.max(4, Math.round(0.9 / cyc)), cs = Math.round(cyc * SR), n = cs * N, x = new Float32Array(n); sd = 31337 + id.length * 71 + (at * 100 | 0);
    for (let c = 0; c < N; c++) e.an.forEach((a, i) => {
      const s = c * cs + Math.round((a / 720 + wn() * 0.0016) * cs), A = e.am[i] * (1 + wn() * 0.07), w = Math.max(5, 0.00042 * SR * (1.25 - at * 0.5)), L = w * 9 | 0;
      for (let k = 0; k < L; k++) { const j = ((s + k) % n + n) % n, t = k / w; x[j] += A * (t * Math.exp(1 - t) - 0.35 * Math.exp(-t / 3) * Math.min(1, t)) + (e.nz ? wn() * e.nz * A * Math.exp(-t / 1.6) : 0); }
      if (e.kn) for (let k = 0; k < 40; k++) x[((s + k - 8) % n + n) % n] += wn() * e.kn * 1.5 * Math.exp(-k / 9);
      if (e.tk) { const q = s + (cs / e.an.length * 0.45 | 0); for (let k = 0; k < 26; k++) x[(q + k) % n] += Math.sin(k * 1.1) * e.tk * Math.exp(-k / 7); }
    });
    const y = new Float32Array(n);
    for (const [f0, g, tau] of e.fo) { const f = f0 * (0.8 + at * 0.45), r = Math.exp(-1 / (tau * SR)), c = 2 * r * Math.cos(PI2 * f / SR), k = (1 - r) * g * 2.6 * Math.sqrt(f0 / 150); let a = 0, b = 0; for (let ps = 0; ps < 2; ps++) for (let i = 0; i < n; i++) { const v = c * a - r * r * b + x[i]; b = a; a = v; if (ps) y[i] += v * k; } }
    let m = 0; for (let i = 0; i < n; i++) { y[i] += x[i] * 0.3; m += y[i]; } { let a = 0; for (let ps = 0; ps < 2; ps++) for (let i = 0; i < n; i++) { a += 0.055 * (y[i] - a); if (ps) y[i] = a * 0.28 + (y[i] - a) * 2.4; } } // a phone speaker plays nothing below ~300 Hz: the harmonics carry the engine
    m = 0; for (let i = 0; i < n; i++) m += y[i]; m /= n; let q = 0; for (let i = 0; i < n; i++) { y[i] -= m; q += y[i] * y[i]; } q = Math.sqrt(q / n) || 1;
    let s2 = 0; for (let i = 0; i < n; i++) { y[i] = Math.tanh(y[i] / q * 0.42 * e.dr) ; m = 0; s2 += y[i] * y[i]; } s2 = Math.sqrt(s2 / n) || 1; let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(y[i])); const g = Math.min(0.3 / s2, 0.92 / pk); for (let i = 0; i < n; i++) y[i] *= g; return y;
  }
  // tyre / wind loops, 2 s, seamless (the end is folded over the start)
  const LOOP = {
    // squeal without the recording: noise through three wandering, narrow resonances (steady tones sounded like an organ)
    canta: (y) => { const R = [[980, 1, 0.985], [1130, 0.6, 0.982], [2080, 0.3, 0.97]].map(([f, g, r]) => ({ f, g, r, a: 0, b: 0, w: 0 })); for (let i = 0; i < y.length; i++) { const x = wn(); let s = 0; for (const q of R) { q.w += 0.0009 * (wn() - q.w * 0.02); const c = 2 * q.r * Math.cos(PI2 * q.f * (1 + q.w * 0.5) / SR), v = c * q.a - q.r * q.r * q.b + x * (1 - q.r); q.b = q.a; q.a = v; s += v * q.g; } y[i] = s * 3 + x * 0.05; } },
    solto: (y) => { let a = 0, b = 0, g = 0; for (let i = 0; i < y.length; i++) { if (rnd() < 0.006) g = 1; g *= 0.985; a += 0.3 * (wn() - a); b += 0.05 * (a - b); y[i] = b * 2.4 + (a - b) * (0.25 + g * 1.3); } },
    molhado: (y) => { let a = 0, b = 0; for (let i = 0; i < y.length; i++) { a += 0.75 * (wn() - a); b += 0.28 * (a - b); y[i] = a - b * 0.8; } },
    vento: (y) => { let a = 0, b = 0, m = 0; for (let i = 0; i < y.length; i++) { m += 0.0004 * (wn() - m); const k = 0.09 + m * 1.2; a += k * (wn() - a); b += 0.02 * (a - b); y[i] = a - b * 0.7; } },
    turbo: (y) => { let p = 0, q = 0, v = 0; for (let i = 0; i < y.length; i++) { v += 0.004 * (wn() - v); p += PI2 * 3000 * (1 + v * 0.03) / SR; q += PI2 * 6010 / SR; y[i] = Math.sin(p) + 0.25 * Math.sin(q) + wn() * 0.12; } },
  };
  const renderLoop = (k) => { sd = 99 + k.length * 1231; const n = 2 * SR, f = 0.25 * SR | 0, y = new Float32Array(n + f); LOOP[k](y); const o = y.slice(f, n + f); for (let i = 0; i < f; i++) { const a = i / f; o[n - f + i] = o[n - f + i] * Math.sqrt(1 - a) + y[i] * Math.sqrt(a); } return norm(o, 0.8); };

  // ---------------------------------------------------------------- bank (rendered while the game loads; anything missing is made on demand)
  const bank = {}, JOBS = [];
  const get = (k) => bank[k] || (bank[k] = make(k));
  function make(k) { const [t, id, x] = k.split(':'); return mkBuf(t === 'g' ? [renderGun(id, +x)] : t === 't' ? renderTail(id) : t === 'o' ? [renderOne(id)] : t === 'e' ? [renderEngine(id, x === 'l' ? RLO : RHI)] : [renderLoop(id)]); }
  for (const k in GUN) for (let i = 0; i < 2; i++) JOBS.push(`g:${k}:${i}`); for (const k in PLACE) JOBS.push('t:' + k); for (const k in ONE) JOBS.push('o:' + k); for (const k in ENG) JOBS.push(`e:${k}:l`, `e:${k}:h`); for (const k in LOOP) JOBS.push('l:' + k);

  // ---------------------------------------------------------------- playing
  const now = () => G.AC.currentTime; let live = 0;
  const gunBus = () => (G.buses && G.buses.gun) || G.sfxOut;
  function voice(key, vol, rate, pan, t0, out, lp) {
    if (!G.AC || live > 44 || vol < 0.004) return null; const ac = G.AC, s = ac.createBufferSource(), g = ac.createGain(); s.buffer = get(key); s.playbackRate.value = rate; g.gain.value = vol; let n = g; s.connect(g);
    if (lp && lp < 13000) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; f.Q.value = 0.3; n.connect(f); n = f; } if (pan) { const p = ac.createStereoPanner(); p.pan.value = pan; n.connect(p); n = p; }
    n.connect(out); live++; s.onended = () => { live--; n.disconnect(); }; s.start(t0); return { s, g };
  }
  // where are we? checked at most twice a second, only when somebody shoots
  const PL = { k: 'aberto', t: -9 };
  function place() {
    if (G.clock - PL.t < 0.5 && G.clock >= PL.t) return PL.k; PL.t = G.clock; if (G.sub) return (PL.k = 'tunel'); const P = G.Player || G.focus; if (!P || !G.rayCols) return PL.k;
    const x = P.x, y = (P.y || 0) + 1.5, z = P.z; let near = 0, wall = 0; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, t = G.rayCols(x, y, z, x + Math.sin(a) * 34, y + 1.5, z + Math.cos(a) * 34) * 34; if (t < 9) near++; if (t < 33) wall++; }
    const roof = G.rayCols(x, y, z, x + 0.01, y + 6, z + 0.01) < 1; return (PL.k = roof && near >= 3 ? 'casa' : near >= 7 ? 'casa' : wall >= 3 ? 'rua' : 'aberto');
  }
  let myTail = null, alt = 0;
  // sp = [gain, pan, delay, distance] of the listener
  function gun(id, sp, mine, vol = 1) {
    if (!G.AC) return; const p = GUN[id] || GUN.lanca, d = mine ? 0 : sp[3], k = 1 / (1 + Math.pow(d / p.R, 1.25)), t0 = now() + (mine ? 0 : Math.min(1.6, d / 340)), pan = mine ? 0 : sp[1], rate = 0.965 + Math.random() * 0.07, pl = place(), T = PLACE[pl];
    const rr = rate * (GR[id] || 1); const lp = d < 12 ? 0 : cl(16000 * Math.exp(-d / 85), 420, 13000), v = p.v * k * vol * (mine ? 0.92 : 0.62);
    voice(`g:${GUN[id] ? id : 'lanca'}:${(alt = 1 - alt)}`, v * (GR[id] ? 1.15 : 1), rr, pan, t0, gunBus(), lp);
    if (mine && myTail) { try { myTail.g.gain.setTargetAtTime(0, t0, 0.05); myTail.s.stop(t0 + 0.3); } catch (e) {} myTail = null; }
    if (!mine && (live > 20 || v < 0.05)) return; const tv = voice('t:' + pl, v * p.tl * T.g * (1 + Math.min(1.2, d / 70)), p.tr * (0.97 + Math.random() * 0.06), pan * 0.5, t0 + 0.004, gunBus(), lp && lp * 0.8); if (mine) myTail = tv;
  }
  // combat.js sound() → recorded sounds. true = handled here
  const MAP = { concreto: ['concreto', 0.5], impact: ['concreto', 0.55], metal: ['lata', 0.5], glass: ['vidro', 0.6], punch: ['carne', 0.75], terra: ['terra', 0.5], agua: ['agua', 0.6], casing: ['capsula', 0.2], casing12: ['cartucho', 0.3], click: ['clique', 0.6], magOut: ['carrFora', 0.5], magIn: ['carrDentro', 0.6], bolt: ['ferrolho', 0.55], pump: ['bomba', 0.65], round: ['municao', 0.5], whiz: ['zunido', 0.75], ricochet: ['ricochete', 0.3], boom: ['explode', 1.15] };
  const last = {};
  function hit(kind, sp, v = 1) {
    if (kind === 'rocket') { gun('lanca', sp, false, v * 1.4); return true; } const m = MAP[kind]; if (!m) return false; if (!G.AC) return true;
    const t = now(); if (last[kind] && t - last[kind] < 0.028 && t >= last[kind]) return true; last[kind] = t; // nine pellets on one wall are one sound
    const d = sp[3], big = kind === 'boom', g = big ? 1 / (1 + Math.pow(d / 60, 1.2)) : sp[0]; voice(big && bank['x:explode2'] && Math.random() < 0.5 ? 'x:explode2' : 'o:' + m[0], m[1] * v * g, 0.93 + Math.random() * 0.14, kind === 'whiz' ? Math.random() * 1.4 - 0.7 : sp[1], t + Math.min(1.6, sp[2]), big ? gunBus() : G.sfxOut, d > 15 ? cl(16000 * Math.exp(-d / (big ? 130 : 60)), 380, 13000) : 0);
    if (big) { const pl = place(); voice('t:' + pl, 0.8 * v * g * PLACE[pl].g * 1.3, 0.55, sp[1] * 0.5, t + Math.min(1.6, sp[2]) + 0.03, gunBus(), 5000 * Math.exp(-d / 200)); } return true;
  }
  // recordings (audio/*.ogg, see LICENCAS.txt): four car impacts and a tyre skid. Until they are decoded, the synthesised ones play
  const REC = []; (function () { if (typeof fetch !== 'function' || typeof OfflineAudioContext === 'undefined') return; const le = (n, f) => fetch('audio/' + n + '.ogg').then((r) => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then((b) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(b)).then(f).catch(() => {}); for (let i = 1; i < 5; i++) le('batida' + i, (b) => { bank['r:' + i] = b; REC.push('r:' + i); }); le('pneu', (b) => { if (Som29.novo) return; bank['l:canta'] = b; Som29.pneu = true; const c = E.n && E.n.ca; if (c) try { const s = G.AC.createBufferSource(); s.buffer = b; s.loop = true; s.connect(c.s.alvo || c.g); s.start(); c.s.stop(); c.s = s; } catch (e) {} }); })();
  const Som29 = { pneu: false };
  // recordings of 3.1 (audio/*.ogg). They take the place of the synthesised sound with the same key; a missing file keeps the old one.
  // family of each gun: [recording, pitch]; of each engine: [recording, pitch] (the loops were made for the same RLO/RHI)
  const TIRO = { glock: ['pistola', 1], pesada: ['magnum', 1.16], taurus: ['magnum', 1], uzi: ['sub', 1.08], smg: ['sub', 0.94], boito: ['doze', 0.95], auto12: ['doze', 1.08], ak47: ['fuzil', 1], carabina: ['fuzil', 1.13], parafal: ['fuzil', 0.88], sniper: ['sniper', 1.08], sniper2: ['sniper', 0.9], m60: ['metra', 1], canhao: ['canhao', 1] };
  const MOTOR = { sedan: ['m4', 1], taxi: ['m4', 0.94], velho: ['m4', 0.9], SUV: ['m4', 0.85], hatch: ['m4', 1.12], super: ['s', 1], gt: ['s', 0.88], muscle: ['v8', 1], lowrider: ['v8', 0.82], jeep: ['v8', 0.92], pickup: ['di', 1.15], van: ['di', 1.22], onibus: ['di', 0.88], caminhao: ['di', 0.8], trator: ['di', 0.95], tanque: ['di', 0.68], motoS: ['mt', 1], moto: ['mt', 0.66] }, KP = {};
  const REC31 = { ok: 0, falta: [] };
  (function () { if (typeof fetch !== 'function' || typeof OfflineAudioContext === 'undefined') return;
    const le = (n, f) => fetch('audio/' + n + '.ogg').then((r) => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then((b) => new OfflineAudioContext(1, 1, 32000).decodeAudioData(b)).then((b) => { f(b); REC31.ok++; }).catch(() => REC31.falta.push(n));
    const F = {}; for (const id in TIRO) (F[TIRO[id][0]] = F[TIRO[id][0]] || []).push(id); for (const f in F) for (let i = 0; i < 2; i++) { if (f === 'canhao' && i) continue; le('t_' + f + (i + 1), (b) => { for (const id of F[f]) { bank[`g:${id}:${i}`] = b; if (f === 'canhao') bank[`g:${id}:1`] = b; GR[id] = TIRO[id][1]; } }); }
    const M = {}; for (const id in MOTOR) (M[MOTOR[id][0]] = M[MOTOR[id][0]] || []).push(id); for (const f in M) { const q = {}; const pronto = () => { if (!q.b || !q.a) return; for (const id of M[f]) { bank[`e:${id}:l`] = q.b; bank[`e:${id}:h`] = q.a; KP[id] = MOTOR[id][1]; if (E.ty === id) E.ty = ''; } }; le(f + 'b', (b) => { q.b = b; pronto(); }); le(f + 'a', (b) => { q.a = b; pronto(); }); }
    le('pneu1', (b) => { bank['l:canta'] = b; Som29.pneu = Som29.novo = true; trocaPneu(b); }); le('x_explode1', (b) => { bank['o:explode'] = b; }); le('x_explode2', (b) => { bank['x:explode2'] = b; });
    for (const n of ['porta_bate1', 'porta_bate2', 'porta_abre1', 'porta_abre2', 'porta_casa', 'corpo1', 'corpo2']) le(n, (b) => { bank['x:' + n] = b; }); })();
  const GR = {}; function trocaPneu(b) { const c = E.n && E.n.ca; if (c) try { const s = G.AC.createBufferSource(); s.buffer = b; s.loop = true; s.connect(c.s.alvo || c.g); s.start(); c.s.stop(); c.s = s; } catch (e) {} }
  // short recorded sounds; false = not loaded, the caller plays its old one
  let ult = 0; function curto(n, v = 1) { const N = { bate: ['porta_bate1', 'porta_bate2'], abre: ['porta_abre1', 'porta_abre2'], casa: ['porta_casa'], corpo: ['corpo1', 'corpo2'] }[n]; if (!N || !G.AC) return false; ult = (ult + 1) % N.length; const k = 'x:' + N[ult]; if (!bank[k]) return false; voice(k, v, 0.95 + Math.random() * 0.1, 0, now(), G.sfxOut); return true; }
  // v 0..1: a knock at walking pace → a head-on crash. A light touch is one dull thump; a strong one folds metal and breaks glass
  let crT = -9, crV = 0, crK = ''; function crash(v = 1) {
    if (!G.AC) return; const t = now(); v = cl(v, 0.05, 1); if (t >= crT && t - crT < (v > crV * 1.5 ? 0.1 : 0.28)) return; crT = t; crV = v; const j = 0.94 + Math.random() * 0.12; voice('o:baque', (0.2 + 0.5 * v), j, 0, t, gunBus());
    if (!REC.length) { voice('o:amassa', 0.2 + 0.8 * v, j * (1.12 - v * 0.25), 0, t + 0.004, G.sfxOut, 1800 + 11000 * v); if (v > 0.6) voice('o:vidro', 0.4 * v, j, 0, t + 0.05, G.sfxOut); return; }
    const pega = () => { let k = REC[Math.random() * REC.length | 0]; if (k === crK) k = REC[(REC.indexOf(k) + 1) % REC.length]; return (crK = k); };
    voice(pega(), 0.22 + 0.62 * v, j * (1.1 - v * 0.2), 0, t, G.sfxOut, 1500 + 12000 * v); if (v > 0.4) voice(pega(), 0.42 * v, j * 0.84, 0, t + 0.07 + Math.random() * 0.05, G.sfxOut, 9000); if (v > 0.55) voice('o:vidro', 0.28 * v, j, 0, t + 0.05, G.sfxOut);
  }

  // ---------------------------------------------------------------- engine player
  const CAR = ['sedan', 'SUV', 'hatch', 'super', 'gt', 'muscle', 'jeep', 'pickup', 'lowrider', 'van', 'taxi', 'velho'], TIPO = { tanque: 'tanque', caminhaoEB: 'caminhao', bombeiro: 'caminhao', blindado: 'pickup', rebocador: 'trator', empilhadeira: 'trator', lancha: 'jetski' }, KIND = { jet: 'jetski', bus: 'onibus', truck: 'caminhao', tractor: 'trator' };
  const typeOf = (v) => !v ? 'sedan' : TIPO[v.tipo] || (v.kind === 'moto' ? (v.sub === 'sport' ? 'motoS' : 'moto') : KIND[v.kind]) || CAR[v.type || 0] || 'sedan';
  // gears for what has no gearbox of its own: [rpm 0..1, gear]
  const NG = { motoS: [6, 62], moto: [5, 36], caminhao: [7, 27], onibus: [5, 25], tanque: [5, 20], trator: [3, 9], pickup: [5, 31] };
  function boxed(ty, sp, thr) { const n = NG[ty]; if (!n) return null; let g = 0; const s = sp / n[1]; for (; g < n[0] - 1 && s > Math.pow((g + 1) / n[0], 1.25) * 0.98; g++); const hi = Math.pow((g + 1) / n[0], 1.25), k = s / hi; return [cl(0.13 + 0.8 * k + (g ? 0 : thr * 0.12 * (1 - k)), 0.13, 1), g]; }
  const E = { ty: '', on: false, n: null, load: 0, rpm: 0, bst: 0, t: -1, gear: 0, cut: 0, pops: 0, popT: 0, hot: 0 };
  function graph() { if (E.n || !G.AC || !G.buses) return E.n; const ac = G.AC, gn = (v = 0) => { const g = ac.createGain(); g.gain.value = v; return g; }, lp = ac.createBiquadFilter(), out = gn(), g1 = gn(), g2 = gn(); lp.type = 'lowpass'; lp.Q.value = 0.8; g1.connect(lp); g2.connect(lp); lp.connect(out); out.connect(G.buses.engine);
    const lo = (k, f, q, bus) => { const s = ac.createBufferSource(), g = gn(); s.buffer = get('l:' + k); s.loop = true; let n = s, fl = null; if (f) { fl = ac.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = f; fl.Q.value = q; s.connect(fl); n = fl; } n.connect(g); g.connect(bus); s.start(); return { s, g, fl }; };
    return (E.n = { lp, out, g1, g2, s1: null, s2: null, ad: lo('molhado', 700, 0.9, out), tb: lo('turbo', 0, 0, G.buses.engine), vt: lo('vento', 600, 0.5, G.buses.engine), ca: lo('canta', 0, 0, G.sfxOut), so: lo('solto', 0, 0, G.sfxOut), mo: lo('molhado', 0, 0, G.sfxOut) }); }
  function setType(ty) { const n = E.n, ac = G.AC; for (const s of [n.s1, n.s2]) if (s) try { s.stop(); s.disconnect(); } catch (e) {} const mk = (k, g) => { const s = ac.createBufferSource(); s.buffer = get(k); s.loop = true; s.connect(g); s.start(); return s; }; n.s1 = mk(`e:${ty}:l`, n.g1); n.s2 = mk(`e:${ty}:h`, n.g2); E.ty = ty; E.rpm = 0.13; E.load = 0; E.gear = 0; }
  const A = (p, x, k = 0.04) => p.setTargetAtTime(x, G.AC.currentTime, k);
  function engine(on, rpm = 0, load = 0, kind = 'car') {
    if (!G.AC) return; if (!on) { if (E.on && E.n) { A(E.n.out.gain, 0, 0.12); A(E.n.tb.g.gain, 0, 0.08); } E.on = false; return; }
    const n = graph(); if (!n) return; const t = now(), v = G.Player && G.Player.vehicle; let ty = typeOf(v); if (kind === 'jet' && ENG[ty] !== ENG.jetski) ty = 'jetski'; if (ty !== E.ty) setType(ty); if (E.on && t - E.t < 0.03 && t >= E.t) return; const dt = cl(t - E.t, 0.005, 0.1); E.t = t; E.on = true;
    const e = ENG[ty], sp = v ? Math.abs(v.vf || 0) : 0; let gear = v && v.drv ? v.drv.gear || 0 : 0; if (!(v && v.drv)) { const b = boxed(ty, sp, load); if (b) { rpm = b[0]; gear = b[1]; } }
    rpm = cl(rpm, 0.12, 1.04); if (gear !== E.gear) { if (gear > E.gear) { E.cut = 0.13; if (e.pop && E.load > 0.6 && rpm > 0.4) pop(1); } E.gear = gear; } if (E.cut > 0) { E.cut -= dt; load = 0; }
    const was = E.load; E.load += (load - E.load) * Math.min(1, dt * (load > E.load ? 16 : 11)); E.rpm += (rpm - E.rpm) * Math.min(1, dt * 22); const r = E.rpm, L = E.load; if (L > 0.75) E.hot = 0.35; else E.hot -= dt;
    if (load < 0.1 && was > 0.35 && L <= 0.35) { if (e.pop && r > 0.5) E.pops = 2 + (Math.random() * 4 | 0); if (e.tb && E.bst > 0.45) voice('o:alivio', 0.3 * e.tb * E.bst, 0.9 + Math.random() * 0.2, 0, t, G.buses.engine); }
    if (E.pops > 0 && (E.popT -= dt) <= 0) { E.popT = 0.05 + Math.random() * 0.12; E.pops--; if (load < 0.2) pop(0.7); else E.pops = 0; }
    E.bst += ((e.tb ? L * cl((r - 0.25) * 2.2, 0, 1) : 0) - E.bst) * Math.min(1, dt * (L > 0.4 ? 2.6 : 6));
    const m = cl((r - RLO) / (RHI - RLO), 0, 1), lim = r > 0.985 ? (Math.sin(t * 95) > 0 ? 0.55 : 1) : 1;
    const kp = KP[ty] || 1; A(n.s1.playbackRate, r / RLO * kp, 0.02); A(n.s2.playbackRate, r / RHI * kp, 0.02); A(n.g1.gain, Math.cos(m * Math.PI / 2)); A(n.g2.gain, Math.sin(m * Math.PI / 2));
    A(n.lp.frequency, 650 + r * e.hi * 0.5 + L * (0.35 + r) * e.hi); A(n.out.gain, e.v * (0.15 + 0.1 * r + 0.23 * L) * lim); A(n.ad.g.gain, L * r * 0.32); A(n.ad.fl.frequency, 420 + r * 1500); A(n.tb.s.playbackRate, 0.5 + E.bst * 1.6, 0.08); A(n.tb.g.gain, E.bst * E.bst * 0.055 * (e.tb || 0), 0.06);
  }
  const pop = (v) => voice('o:estouro', (0.3 + Math.random() * 0.35) * v * (0.6 + E.rpm * 0.6), 0.8 + Math.random() * 0.5, 0, now(), G.buses.engine);

  // tyres and wind of the player's car, and the engines of the cars around
  const NPC = [], Z = { t: 0, q: 0, a: 0 };
  function tyres() {
    const n = E.n; if (!n) return; const v = G.Player && G.Player.vehicle, s = v && v.drv, sp = v ? Math.hypot(v.vx || 0, v.vz || 0) : 0; let a = 0, dirt = 0, wet = 0, f = 1, rl = 0;
    if (v && v.mode === 'player' && !v.aer && v.kind !== 'jet') { const air = v.air > 0.08; dirt = s ? s.surf[2] : 0; wet = G.WK ? G.WK.wet || 0 : 0;
      if (s && !air) { const R = Math.max(s.hb * 0.9, s.spinW * 0.75, s.lock * 0.85, cl((s.slipR - 0.13) * 3.4, 0, 1)), F = Math.max(s.lock * 0.8, cl((s.slipF - 0.16) * 3.2, 0, 0.85)); a = Math.max(R, F) * cl(sp / 7, s.spinW ? 0.6 : 0, 1); f = (Som29.novo ? 0.86 : 0.7) + Math.min(0.16, sp * 0.004) + a * 0.08 + (F > R ? 0.07 : 0) + 0.03 * Math.sin(now() * 5.3) + 0.02 * Math.sin(now() * 11.7); } rl = air ? 0 : cl(sp / 45, 0, 1); }
    A(n.ca.g.gain, dirt ? 0 : cl((a - 0.12) * 1.15, 0, 1) ** 1.4 * 0.5 * (1 - wet * 0.75), a > Z.a ? 0.05 : 0.12); Z.a = a; A(n.ca.s.playbackRate, f, 0.06); A(n.so.g.gain, dirt ? cl(rl * 0.5 + a * 0.55, 0, 0.7) : rl * 0.07 + a * 0.2, 0.07); A(n.so.s.playbackRate, 0.6 + rl * 0.9, 0.1); A(n.mo.g.gain, wet * (rl * 0.22 + a * 0.3) * (dirt ? 0.3 : 1), 0.08);
    const w = v && v.kind !== 'jet' && !v.aer ? cl((sp - 14) / 55, 0, 1) : 0; A(n.vt.g.gain, w * w * 0.5 + w * 0.1, 0.15); A(n.vt.fl.frequency, 350 + sp * 16, 0.15);
  }
  const ENGKIND = { car: 1, moto: 1, bus: 1, truck: 1, tractor: 1 };
  function traffic(dt) {
    if (!G.Veh || !G.Veh.list || !G.buses) return; const c = G.camera.position, me = G.Player && G.Player.vehicle;
    if ((Z.q -= dt) <= 0) { Z.q = 0.35; const C = []; for (const v of G.Veh.list) { if (v === me || v.hidden || v.burnt || !ENGKIND[v.kind] || v.mode === 'parked' || v.mode === 'player') continue; const dx = v.x - c.x, dz = v.z - c.z, d = dx * dx + dz * dz; if (d < 2300) C.push([d * (NPC.some((q) => q.v === v) ? 0.6 : 1), v]); } C.sort((a, b) => a[0] - b[0]); C.length = Math.min(C.length, 4);
      for (const q of NPC) if (q.v && !C.some((k) => k[1] === q.v)) { A(q.g.gain, 0, 0.1); q.v = null; q.free = now() + 0.4; }
      for (const [, v] of C) { if (NPC.some((q) => q.v === v)) continue; let q = NPC.find((x) => !x.v && now() > x.free); if (!q) { if (NPC.length >= 4) continue; const g = G.AC.createGain(), p = G.AC.createStereoPanner(), l = G.AC.createBiquadFilter(); g.gain.value = 0; l.type = 'lowpass'; l.connect(g); g.connect(p); p.connect(G.buses.engine); q = { g, p, l, s: null, free: 0 }; NPC.push(q); }
        if (q.s) try { q.s.stop(); q.s.disconnect(); } catch (e) {} q.ty = typeOf(v); q.s = G.AC.createBufferSource(); q.s.buffer = get(`e:${q.ty}:l`); q.s.loop = true; q.s.connect(q.l); q.s.start(0, Math.random() * 0.5); q.v = v; q.pd = 0; } }
    const e = G.camera.matrixWorld.elements; for (const q of NPC) { const v = q.v; if (!v) continue; const dx = v.x - c.x, dz = v.z - c.z, d = Math.hypot(dx, dz) || 1, sp = Math.abs(v.vf || 0), b = boxed(q.ty, sp, 0.4) || boxed('pickup', sp, 0.4), rv = ((v.vx || 0) * dx + (v.vz || 0) * dz) / d; q.pd = d;
      A(q.s.playbackRate, b[0] * 0.75 / RLO * (KP[q.ty] || 1) * (340 / (340 + cl(rv, -60, 60))), 0.1); A(q.l.frequency, cl((900 + b[0] * 2600) * Math.exp(-d / 40) * (G.Som.cabine ? 0.38 : 1), 160, 6000), 0.1); A(q.g.gain, ENG[q.ty].v * (sp > 0.4 ? 0.34 : 0.17) / (1 + Math.pow(d / 9, 1.5)), 0.12); A(q.p.pan, cl((dx * e[0] + dz * e[2]) / d, -1, 1) * Math.min(1, d / 6) * 0.8, 0.1); }
  }
  function update(dt) { if (!G.AC || G.AC.state !== 'running') return; if ((Z.t -= dt) > 0) return; Z.t = 0.05; tyres(); traffic(0.05); }

  G.Som = { REC, REC31, TIRO, MOTOR, KP, GR, curto, Som29, gun, hit, crash, engine, update, place, bank, get, ENG, GUN, PLACE, ONE, JOBS, RLO, RHI, SR, renderGun, renderTail, renderOne, renderEngine, renderLoop, typeOf, E, NPC, live: () => live, ms: 0 };
  G.register({ name: 'som', label: 'Afinando motores e armas…', async init(pr) { const t = performance.now(); let t1 = t; for (let i = 0; i < JOBS.length; i++) { try { get(JOBS[i]); } catch (e) { console.error('som', JOBS[i], e); } if (performance.now() - t1 > 40) { pr && pr(i / JOBS.length); await new Promise((r) => setTimeout(r, 0)); t1 = performance.now(); } } G.Som.ms = performance.now() - t; }, update });
})();

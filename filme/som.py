# trilha e efeitos da abertura, sintetizados do zero (sem amostras de terceiros)
import numpy as np, sys
from scipy.signal import butter, sosfilt, fftconvolve
SR = 48000
rng = np.random.default_rng(7)
IDENT = 7.0                       # duracao da vinheta
BPM = 140.0; BAR = 4 * 60 / BPM; BEAT = 60 / BPM
TOT = IDENT + 19 * BAR + 0.6
N = int(TOT * SR)
mix = np.zeros((N, 2)); send = np.zeros((N, 2))

def t_(d): return np.arange(int(d * SR)) / SR
def filt(x, kind, f, o=2): return sosfilt(butter(o, f, kind, fs=SR, output='sos'), x)
def env(n, a, d): t = np.arange(n) / SR; return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / d)
def noise(d): return rng.standard_normal(int(d * SR))
def put(x, at, g=1.0, pan=0.0, rv=0.0):
    i = int(at * SR)
    if i >= N or i < 0: return
    x = x[:N - i]; l = np.cos((pan + 1) * np.pi / 4) * 1.414; r = np.sin((pan + 1) * np.pi / 4) * 1.414
    s = np.stack([x * l, x * r], 1) * g; mix[i:i + len(x)] += s
    if rv: send[i:i + len(x)] += s * rv
def sat(x, k): return np.tanh(x * k) / np.tanh(k)

# ---------------- efeitos
def tiro(peso=1.0, seed=0):
    d = 1.6; n = int(d * SR); t = np.arange(n) / SR
    crack = filt(noise(d), 'high', 1800) * np.exp(-t / 0.012) * 1.5
    corpo = filt(filt(noise(d), 'low', 2600), 'high', 140) * np.exp(-t / 0.055) * 1.5
    f = 46 + 120 * np.exp(-t / 0.03); boom = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.13) * 1.35 * peso
    cauda = filt(noise(d), 'band', [180, 1400]) * np.exp(-t / 0.33) * 0.20
    clk = filt(noise(d), 'band', [2500, 6000]) * np.where((t > 0.055) & (t < 0.075), 1, 0) * 0.12
    return sat(crack + corpo + boom + cauda + clk, 1.7)
def capsula():  # estojo batendo no chao
    out = np.zeros(int(1.4 * SR)); at = 0; g = 0.5
    for gap in [0, 0.21, 0.15, 0.10, 0.07, 0.05, 0.035]:
        at += gap; t = t_(0.35); x = sum(a * np.sin(2 * np.pi * fr * (1 + rng.uniform(-.01, .01)) * t) * np.exp(-t / dd) for fr, a, dd in [(4310, 1, .05), (6870, .7, .035), (9120, .4, .02), (2750, .3, .04)])
        i = int(at * SR); x = x[:len(out) - i]; out[i:i + len(x)] += x * g; g *= 0.68
    return out
def sirene(d, dist=1.0, taxa=0.42, alto=1350, baixo=560):
    t = t_(d); lfo = 0.5 - 0.5 * np.cos(2 * np.pi * taxa * t); f = baixo * (alto / baixo) ** lfo; ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) + 0.35 * np.sin(2 * ph) + 0.22 * np.sin(3 * ph) + 0.1 * np.sin(5 * ph)
    return filt(sat(x * 0.8, 1.4), 'low', 900 + 3200 * (1 - dist))
def yelp(d, dist=0.5): return sirene(d, dist, 3.2, 1500, 700)
def riser(d, a=200, b=7000):
    n = int(d * SR); x = noise(d); out = np.zeros(n); B = 40
    for k in range(B):
        i0, i1 = k * n // B, (k + 1) * n // B; f = a * (b / a) ** ((k + .5) / B); s = filt(x[max(0, i0 - 2000):i1], 'band', [f * .7, min(f * 1.4, 20000)]); out[i0:i1] = s[-(i1 - i0):]
    return out * (np.arange(n) / n) ** 2.2
def pancada(d=3.0, f0=34):
    t = t_(d); f = f0 + 90 * np.exp(-t / 0.05); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.75) * 1.2
    metal = sum(a * np.sin(2 * np.pi * fr * t + p) * np.exp(-t / dd) for fr, a, dd, p in [(97, .5, .9, 0), (163, .4, .8, 1), (241, .35, .7, 2), (389, .28, .5, .4), (611, .2, .4, 1.3), (1013, .12, .25, 2.2), (1709, .08, .16, .9)])
    n = filt(noise(d), 'low', 1500) * np.exp(-t / 0.09) * 1.1
    return sat(x + metal * .8 + n, 1.6)
def radio():  # chiado de radio da policia
    d = 0.5; t = t_(d); x = filt(noise(d), 'band', [900, 3200]) * 0.4; x += 0.35 * np.sign(np.sin(2 * np.pi * 1180 * t)) * ((t > .02) & (t < .08)) + 0.35 * np.sign(np.sin(2 * np.pi * 1560 * t)) * ((t > .40) & (t < .47)); return filt(x, 'band', [500, 3400]) * np.minimum(1, t / .01) * np.minimum(1, (d - t) / .02)
def vup(d=0.5, f=900):
    t = t_(d); return filt(noise(d), 'band', [f * .5, f * 2]) * np.sin(np.pi * t / d) ** 2

# ================= VINHETA J GAMES (0 a 7 s) -- os tempos batem com ident.html
put(sirene(4.4, 0.97) * np.linspace(0.2, 1, int(4.4 * SR)), 0.0, 0.10, -0.4, 0.8)
t = t_(7.0); grave = (np.sin(2 * np.pi * 41 * t) + .5 * np.sin(2 * np.pi * 61.5 * t)) * np.minimum(1, t / 1.5) * np.minimum(1, (7 - t) / 1.2); put(grave, 0, 0.10)
put(radio(), 0.55, 0.22, 0.5, 0.3)
TIROS = [1.20, 1.58, 1.76, 2.20, 2.32, 2.44, 2.56, 2.68, 2.80, 2.92]
for i, a in enumerate(TIROS): put(tiro(1.0 if i < 3 else .75), a, 0.62 if i < 3 else 0.46, [-.25, .3, 0][i % 3], 0.34)
put(riser(0.62, 300, 8000), 2.72, 0.35, 0, .2)
put(pancada(3.2), 3.34, 0.95, 0, 0.45)
for i in range(5): put(filt(noise(.12), 'high', 1500) * env(int(.12 * SR), .001, .02) + np.sin(2 * np.pi * (180 - 14 * i) * t_(.12)) * env(int(.12 * SR), .001, .04), 3.92 + i * .085, 0.42, -.3 + i * .15, .25)
put(capsula(), 4.55, 0.10, 0.35, .5)
put(yelp(1.5, .75) * np.linspace(1, .0, int(1.5 * SR)), 4.75, 0.055, .5, .7)
put(riser(1.1, 150, 5000), 5.9, 0.30, 0, .3)

# ================= FILME
B0 = IDENT
def at(bar, beat=0): return B0 + bar * BAR + beat * BEAT
NOTE = lambda m: 440 * 2 ** ((m - 69) / 12)
def kick():
    t = t_(.42); f = 44 + 170 * np.exp(-t / .022); return sat(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / .15) * 1.3 + filt(noise(.42), 'high', 2500) * np.exp(-t / .004) * .5, 1.5)
def clap():
    d = .35; t = t_(d); e = sum(np.where(t >= o, np.exp(-(t - o) / .010), 0) for o in (0, .011, .022)) * .5 + np.where(t >= .03, np.exp(-(t - .03) / .075), 0); return filt(noise(d), 'band', [900, 5200]) * e * .9 + np.sin(2 * np.pi * 185 * t) * np.exp(-t / .04) * .4
def hat(d=.05, o=False): t = t_(.3 if o else .09); return filt(noise(.3 if o else .09), 'high', 7500) * np.exp(-t / (.09 if o else .018))
def b808(m, d, slide=None):
    t = t_(d); f = np.full(len(t), NOTE(m));
    if slide is not None: k = np.clip((t - d * .55) / (d * .2), 0, 1); f = NOTE(m) * (NOTE(slide) / NOTE(m)) ** k
    f = f * (1 + 1.6 * np.exp(-t / .018)); x = np.sin(2 * np.pi * np.cumsum(f) / SR); return sat(x * np.exp(-t / (d * .75)) * np.minimum(1, (d - t) / .03).clip(0) * 1.5, 2.2)
def sino(m, d=.5):  # "cowbell" grave e sujo
    t = t_(d); f = NOTE(m); x = np.sign(np.sin(2 * np.pi * f * t)) * .5 + np.sign(np.sin(2 * np.pi * f * 1.483 * t)) * .4; return filt(sat(x * env(len(t), .001, .13), 1.6), 'band', [380, 5200])
def pad(ms, d):
    t = t_(d); x = np.zeros((len(t), 2))
    for m in ms:
        for k, dt in enumerate((-.09, -.03, .04, .10)): f = NOTE(m + dt); ph = rng.uniform(0, 1); s = 2 * ((t * f + ph) % 1) - 1; x[:, k % 2] += s
    c = np.stack([filt(x[:, i], 'low', 1150, 2) for i in (0, 1)], 1) / len(ms); return c * (np.minimum(1, t / .5) * np.minimum(1, (d - t) / .5).clip(0))[:, None]
def metais(ms, d=.9):
    t = t_(d); x = np.zeros(len(t))
    for m in ms:
        for dt in (-.08, 0, .07): x += 2 * ((t * NOTE(m + dt) + rng.uniform()) % 1) - 1
    return filt(sat(x / len(ms) * env(len(t), .012, .38), 1.5), 'low', 2600)
def putS(x, a, g, rv=0):
    i = int(a * SR); x = x[:N - i]; mix[i:i + len(x)] += x * g; send[i:i + len(x)] += x * g * rv
AC = [[54, 57, 61], [50, 54, 57], [52, 57, 59], [49, 53, 56]]  # F#m  D  A/E  C#
RAIZ = [30, 26, 33, 25]
for b in range(19):
    a = AC[b % 4 if b < 15 else (b - 15 + 3) % 4 if b == 15 else (b - 16) % 4]
    g = .17 if b < 4 else .11
    if b < 17: putS(pad([m + (0 if b < 4 else 0) for m in a] + [a[0] + 12], BAR + .45), at(b), g, .5)
# intro 0-3: batida distante, sino, subida
MEL = [(0, 66), (.75, 69), (1.5, 73), (2, 72), (2.75, 69), (3.5, 66)]; MEL2 = [(0, 66), (.75, 69), (1.5, 74), (2, 73), (2.75, 69), (3.25, 68), (3.5, 65)]
for b in range(2, 17):
    if b in (11, 12): continue
    for (q, m) in (MEL if b % 2 == 0 else MEL2): put(sino(m - (12 if b < 4 else 0)), at(b, q), .10 if b < 4 else .15, .25 if int(q * 4) % 2 else -.25, .35)
for b in range(4):
    put(kick(), at(b), .55 if b else .8, 0, .2)
    if b: put(kick(), at(b, 2.5), .4)
put(sirene(2 * BAR + 1, .9) * np.linspace(1, 0, int((2 * BAR + 1) * SR)), at(0), .035, .6, .8)
put(riser(2 * BAR, 180, 9000), at(2), .33, 0, .2)
for i in range(8): put(clap(), at(3, 2 + i * .25), .12 + i * .035, 0, .2)
# batida 4-13
KP = [(0, 1.45), (1.5, .9), (2.75, 1.1)];
for b in range(4, 16):
    if b == 11: continue
    r = RAIZ[b % 4]
    for (q, d) in KP: put(kick(), at(b, q), .78); put(b808(r + 12 if r < 28 else r, d * BEAT, (r + 12 if r < 28 else r) + (5 if q == 2.75 else 0)), at(b, q), .60)
    put(clap(), at(b, 2), .62, 0, .28)
    for h in range(8): put(hat(), at(b, h * .5), .17 if h % 2 else .23, .15)
    rolo = [3 + i / 6 for i in range(6)] if b % 2 else [1.5 + i / 8 for i in range(4)]
    for i, q in enumerate(rolo): put(hat(), at(b, q), .10 + .02 * i, -.3 + .1 * i)
    if b % 2: put(hat(o=True), at(b, 3.5), .16, .2)
for b in (4, 6, 9, 13, 14): put(metais([m - 0 for m in AC[b % 4]] + [AC[b % 4][0] - 12]), at(b), .30, 0, .4)
put(pancada(2.4), at(4), .55, 0, .3)
# som das cenas
put(yelp(BAR + .3, .35) * np.linspace(.6, 1, int((BAR + .3) * SR)), at(5), .055, -.5, .4); put(yelp(BAR * 2, .4), at(8.5), .045, .5, .4); put(yelp(BAR + .3, .3), at(10), .055, .5, .4)
def motor(d, f0, f1):
    t = t_(d); f = f0 * (f1 / f0) ** (t / d) * (1 + .01 * np.sin(2 * np.pi * 9 * t)); ph = np.cumsum(f) / SR; x = sum((2 * ((ph * k) % 1) - 1) * a for k, a in ((1, .8), (2, .6), (.5, .7), (3, .3))); return filt(sat(x, 1.2), 'low', 1700) * np.minimum(1, t / .08) * np.minimum(1, (d - t) / .12).clip(0)
put(motor(BAR, 75, 128), at(5), .15, .1, .15); put(motor(BAR, 62, 118), at(10), .15, -.1, .15)
# jet ski: motor agudo + agua
put(motor(BAR, 120, 205), at(7), .12, -.2, .1); x = filt(noise(BAR), 'band', [500, 6000]); put(x * (.6 + .4 * np.sin(2 * np.pi * 2.3 * t_(BAR))) * np.sin(np.pi * np.arange(len(x)) / len(x)) ** .6, at(7), .13, .2, .2)
for a in (.35, 1.05): x = filt(noise(.7), 'low', 1800); put(x * env(len(x), .02, .16), at(7) + a, .35, .2, .3)
# tiroteio: Theo, resposta do policial, os dois
for i in range(4): put(tiro(.8), at(8) + (3 + 7 * i) / 30, .46, -.25, .3)
PT = [2, 9, 16, 23]
for f in PT: put(tiro(.7), at(8.5) + f / 30, .42, .35, .35)
for i in range(7): put(tiro(.8 if i % 2 == 0 else .6), at(9) + (3 + 7 * i) / 30, .42 if i % 2 == 0 else .30, -.2 if i % 2 == 0 else .45, .35)
put(radio(), at(8.5) + .3, .16, .4, .3)
# paraquedas: vento da queda livre, estouro do velame, calmaria
q = b_ = 103 * .44 / 30
x = filt(noise(q + .1), 'band', [220, 2600]); put(x * np.minimum(1, t_(q + .1)[:len(x)] / .15) * (.8 + .2 * np.sin(2 * np.pi * 5 * t_(q + .1)[:len(x)])), at(11), .22, 0, .25)
x = filt(noise(.6), 'low', 900); put(sat(x * env(len(x), .004, .10) * 2, 1.5), at(11) + q, .75, 0, .5)
x = filt(noise(2 * BAR - q), 'band', [200, 900]); put(x * np.linspace(1, .5, len(x)), at(11) + q, .06, 0, .4)
for b in (4, 5, 6, 7, 8, 9, 10, 11, 13, 14): put(vup(.34, 1200), at(b) - .2, .20, rng.uniform(-.4, .4), .2)
for a in (2.2, 2.35): put(filt(noise(.1), 'band', [1300, 4800]) * env(int(.1 * SR), .001, .013), at(6, a), .5, .2, .2); put(filt(noise(.1), 'band', [1300, 4800]) * env(int(.1 * SR), .001, .013), at(14, a - .2), .5, -.2, .2)
# 16: pausa e pancada do logo
put(riser(BAR, 160, 10000), at(15), .42, 0, .25)
put(pancada(4.2, 31), at(16), 1.0, 0, .5); put(b808(30, 3.4), at(16), .62); put(metais([54, 57, 61, 42, 66], 2.4), at(16), .42, 0, .6)
put(sirene(4.6, .93) * np.linspace(1, 0, int(4.6 * SR)), at(16, 1), .04, -.6, .8)
for i, (q, m) in enumerate([(4, 66), (4.75, 69), (5.5, 73), (6, 78)]): put(sino(m, .9), at(16, q), .10, 0, .7)

# ---------------- reverb + master
d = 2.4; n = int(d * SR); t = np.arange(n) / SR; ir = np.stack([filt(filt(rng.standard_normal(n), 'low', 4200), 'high', 180) * np.exp(-t / .55) for _ in (0, 1)], 1); ir[:int(.012 * SR)] *= .2; ir /= np.sqrt((ir ** 2).sum(0))
wet = np.stack([fftconvolve(send[:, i], ir[:, i])[:N] for i in (0, 1)], 1)
x = mix + wet * .55
x = np.stack([filt(x[:, i], 'high', 28) for i in (0, 1)], 1)
# compressor simples + limite
e = np.abs(x).max(1); w = int(.005 * SR); e = np.maximum.reduceat(e, np.arange(0, N, w)); g = np.ones(len(e)); s = 0
for i, v in enumerate(e): s = max(v, s * .965); g[i] = 1 if s < .55 else (.55 * (s / .55) ** .42) / s
gi = np.interp(np.arange(N), np.arange(len(g)) * w, g); x = x * gi[:, None]; x = np.tanh(x * 1.25) ; x *= .92 / np.abs(x).max()
f = int(1.1 * SR); x[-f:] *= np.linspace(1, 0, f)[:, None] ** 1.5
import scipy.io.wavfile as wf; wf.write(sys.argv[1], SR, (x * 32767).astype(np.int16)); print('dur', TOT, 'pico', np.abs(x).max(), 'rms', np.sqrt((x ** 2).mean()))
for a in range(0, int(TOT)): print(a, round(float(np.sqrt((x[a * SR:(a + 1) * SR] ** 2).mean())), 3), end=' | ')

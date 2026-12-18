"""Synthesises the intro's original score and sound effects, timed to the film.

Everything here is generated from oscillators and noise, so the soundtrack is original and free to use.
Run:  python3 scripts/make-score.py public/audio/score.wav  (then encode to mp3 with ffmpeg)
Trailer: python3 scripts/make-score.py out.wav '{"reel":25.8,"marks":[...],"card":35.95,"total":40.15}'
  (capture-trailer.cjs passes the timeline it reads from the page, so the hits land on the frames.)
The timings below must match src/intro/comic.js (COMIC) and src/intro/title.js (T_FLY, T_HOLD).
"""
import sys
import json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

SR = 48000
PANEL, MONITOR = 1.55, 2.6
COMIC_END = 6 * PANEL + MONITOR          # 11.9: we are inside the screen
FLY, HOLD, WALK = 6.2, 1.2, 6.0
LAND = COMIC_END + FLY                   # 18.1: the title lands
WALK_START = COMIC_END + FLY + HOLD      # 19.3
END = WALK_START + WALK + 3.5            # the site's intro: the tail rings out after the hero appears
TL = json.loads(sys.argv[2]) if len(sys.argv) > 2 else None   # the trailer's timeline (projects reel + end card)

N = int((TL['total'] if TL else END) * SR)
L = np.zeros(N); R = np.zeros(N)
rng = np.random.default_rng(7)


def t_(d):
    return np.arange(int(d * SR)) / SR


def lp(x, f, order=2):
    return sosfilt(butter(order, f, 'low', fs=SR, output='sos'), x)


def hp(x, f, order=2):
    return sosfilt(butter(order, f, 'high', fs=SR, output='sos'), x)


def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], 'band', fs=SR, output='sos'), x)


def add(at, sig, gain=1.0, pan=0.0):
    i = int(at * SR)
    if i >= N:
        return
    sig = sig[: N - i]
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    L[i:i + len(sig)] += sig * gain * l * 1.414
    R[i:i + len(sig)] += sig * gain * r * 1.414


def env(d, a=0.005, decay=None, release=0.05):
    t = t_(d)
    e = np.minimum(1, t / max(a, 1e-4))
    if decay:
        e *= np.exp(-t / decay)
    rel = int(release * SR)
    if rel and rel < len(e):
        e[-rel:] *= np.linspace(1, 0, rel)
    return e


def saw(f, t, detune=0.0):
    ph = np.cumsum(np.full_like(t, f * (1 + detune)) / SR) if np.isscalar(f) else np.cumsum(f * (1 + detune) / SR)
    return 2 * (ph % 1) - 1


# ---------- instruments ----------
def taiko(pitch=1.0, d=1.6):
    t = t_(d)
    f = 48 * pitch + 90 * pitch * np.exp(-t / 0.05)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.42)
    skin = lp(rng.standard_normal(len(t)), 1800) * np.exp(-t / 0.03) * 0.6
    return np.tanh((body + skin) * 1.6)


def braam(d=3.2, root=49.0, bright=1.0):
    t = t_(d)
    sig = np.zeros_like(t)
    for mul, g in [(1, 1), (1.5, 0.55), (2, 0.6), (3, 0.25), (0.5, 0.7)]:
        for dt in (-0.006, 0.0, 0.007):
            sig += saw(root * mul, t, dt) * g
    cutoff = 140 + 2600 * bright * np.exp(-t / 0.5)
    out = np.zeros_like(sig)
    # time-varying low-pass done in blocks
    blk = 1024
    for i in range(0, len(sig), blk):
        out[i:i + blk] = lp(sig[i:i + blk], float(cutoff[i]), 1)
    e = np.minimum(1, t / 0.03) * np.exp(-t / 1.4)
    e[-int(0.3 * SR):] *= np.linspace(1, 0, int(0.3 * SR))
    return np.tanh(out * e * 0.9) * 0.9


def noise_hit(d=0.6, lo=200, hi=6000, decay=0.15):
    t = t_(d)
    return bp(rng.standard_normal(len(t)), lo, hi) * np.exp(-t / decay)


def whoosh(d=1.4, lo=300, hi=5000, rev=False):
    t = t_(d)
    n = rng.standard_normal(len(t))
    sweep = np.linspace(0, 1, len(t)) ** 1.5
    out = np.zeros_like(n)
    blk = 1024
    for i in range(0, len(n), blk):
        c = lo + (hi - lo) * sweep[i]
        out[i:i + blk] = bp(n[i:i + blk], c * 0.6, min(c * 1.6, SR / 2 - 100), 1)
    shape = np.sin(np.pi * np.linspace(0, 1, len(t))) ** 2
    out *= shape
    return out[::-1] if rev else out


def riser(d=3.0, f0=80, f1=900):
    t = t_(d)
    f = f0 * (f1 / f0) ** (t / d)
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.4 + np.sin(2 * np.pi * np.cumsum(f * 1.5) / SR) * 0.2
    n = hp(rng.standard_normal(len(t)), 2000) * 0.25
    e = (t / d) ** 2.2
    return (tone + n) * e


def clack(n=7, spacing=0.055):
    out = np.zeros(int(0.8 * SR))
    for k in range(n):
        i = int((k * spacing + rng.uniform(0, 0.015)) * SR)
        c = bp(rng.standard_normal(int(0.04 * SR)), 1800, 7000) * np.exp(-t_(0.04) / 0.008)
        c += np.sin(2 * np.pi * 900 * t_(0.04)) * np.exp(-t_(0.04) / 0.006) * 0.5
        out[i:i + len(c)] += c * rng.uniform(0.6, 1.0)
    return out


def thud():
    t = t_(1.0)
    f = 38 + 70 * np.exp(-t / 0.04)
    b = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.28)
    splash = bp(rng.standard_normal(len(t)), 900, 5000) * np.exp(-t / 0.12) * 0.25
    return np.tanh((b + splash) * 2.0)


def zap():
    t = t_(0.9)
    mod = np.sin(2 * np.pi * 37 * t) * 600
    buzz = np.sign(np.sin(2 * np.pi * np.cumsum(220 + mod) / SR)) * 0.4
    crackle = (rng.random(len(t)) > 0.985) * rng.standard_normal(len(t)) * 3
    crackle = hp(crackle, 2500)
    e = np.exp(-t / 0.3)
    return np.tanh((lp(buzz, 4000) + crackle) * e * 1.5) * 0.8


def clang(f0=310, d=2.5):
    t = t_(d)
    out = np.zeros_like(t)
    for r, g, dec in [(1, 1, 1.2), (2.76, 0.6, 0.8), (5.40, 0.35, 0.5), (8.93, 0.2, 0.3), (1.51, 0.3, 0.9)]:
        out += np.sin(2 * np.pi * f0 * r * t) * g * np.exp(-t / dec)
    return out * np.minimum(1, t / 0.002) * 0.5


def tick():
    t = t_(0.06)
    return bp(rng.standard_normal(len(t)), 2500, 8000) * np.exp(-t / 0.006)


def drone(d, root=36.7):
    t = t_(d)
    sig = sum(saw(root * m, t, dt) * g for m, g in [(1, 1), (2, 0.4), (1.5, 0.25)] for dt in (-0.004, 0.0035))
    sig = lp(sig, 220)
    lfo = 0.75 + 0.25 * np.sin(2 * np.pi * 0.17 * t)
    return sig * lfo


def choir(d, notes=(98.0, 146.8, 196.0, 233.1), bright=900):
    t = t_(d)
    sig = np.zeros_like(t)
    for f in notes:
        for dt in (-0.004, 0.0, 0.005):
            vib = 1 + 0.004 * np.sin(2 * np.pi * 5.2 * t + rng.uniform(0, 6))
            sig += saw(f * vib, t, dt)
    sig = bp(sig, 180, bright)  # formant-ish "ah"
    sig += bp(sig, 600, 1100) * 0.6
    return sig / len(notes) * 0.5


# ---------- the cue sheet ----------
# opening: ticking clock and a low drone under the comic
dr = drone(COMIC_END + 0.6)
dr *= np.minimum(1, t_(len(dr) / SR) / 2.0)
add(0, dr, 0.15)
for k in range(int(COMIC_END / 0.5)):
    add(k * 0.5, tick(), 0.18, pan=-0.3 if k % 2 else 0.3)

# each drawing lands with a hit; the sound words get their own effects
for i in range(6):
    at = i * PANEL
    add(at, taiko(1.0 if i % 2 else 0.85), 0.55 + i * 0.05)
    add(max(0, at - 0.5), whoosh(0.55, 400, 4000), 0.25, pan=-0.4 + i * 0.15)
add(1 * PANEL + 0.12, clang(620, 1.2), 0.35, pan=0.3)           # CLINK! the gold chain
add(1 * PANEL + 0.16, clang(930, 0.9), 0.22, pan=0.35)
for k in range(4): add(2 * PANEL + 0.12 + k * 0.25, tick(), 0.7, pan=-0.3)   # TICK. the watch
add(3 * PANEL + 0.05, whoosh(1.1, 150, 3500), 0.8, pan=-0.2)      # FWOOSH! the cape
add(4 * PANEL + 0.12, thud(), 1.0)                                # STEP.
add(5 * PANEL + 0.12, braam(2.2, 55, 0.7), 0.55)
add(5 * PANEL + 0.12, noise_hit(1.2, 100, 3000, 0.3), 0.6)
add(5 * PANEL + 0.12, taiko(0.7, 2.0), 0.9)

# monitor: a held breath, then the glide into the screen
add(6 * PANEL, riser(MONITOR + 0.2, 60, 700), 0.5)
add(COMIC_END - 1.2, whoosh(1.5, 200, 7000), 0.55)

# corridor: deep air, a pulse that quickens, then the rise
add(COMIC_END, drone(FLY + 0.5, 41.2), 0.17)
beat = 0.6
tb = COMIC_END + 0.1
while tb < LAND - 0.4:
    add(tb, taiko(0.95), 0.28 + 0.27 * (tb - COMIC_END) / FLY, pan=rng.uniform(-0.3, 0.3))
    beat = max(0.16, beat * 0.88)
    tb += beat
add(COMIC_END + 2.0, riser(LAND - COMIC_END - 2.0, 90, 1400), 0.45)
add(COMIC_END + 2.6, choir(LAND - COMIC_END - 2.6 + 0.3), 0.25)
add(LAND - 1.1, whoosh(1.2, 200, 8000), 0.5)

# the title lands: braam, metal, choir chord, light shimmer
add(LAND, braam(4.5, 49, 1.0), 1.25)
add(LAND, taiko(0.6, 2.5), 1.0)
add(LAND, noise_hit(2.0, 60, 2500, 0.6), 0.6)
add(LAND + 0.02, clang(290), 0.35, pan=-0.2)
add(LAND, choir(4.0, (98.0, 146.8, 196.0, 293.7), 1400), 0.3)
shimmer = hp(rng.standard_normal(int(1.8 * SR)), 6000) * np.sin(np.pi * np.linspace(0, 1, int(1.8 * SR))) ** 2
add(LAND + 0.2, shimmer, 0.08)

# the walk: footsteps, the name plate lifts off, letters swing shut and open
for k, ft in enumerate([0.35, 0.95, 1.55, 2.15]):
    add(WALK_START + ft, lp(noise_hit(0.2, 80, 1200, 0.04), 1500), 0.25, pan=-0.6 + k * 0.35)
add(WALK_START + 0.8, whoosh(1.6, 300, 6000), 0.45, pan=-0.5)
for i in range(9):
    add(WALK_START + 1.55 + i * 0.09, clang(520 + i * 23, 0.4), 0.06, pan=0.2 + i * 0.05)
for i in range(18):
    add(WALK_START + 2.5 + i * 0.05, clang(700 + (i % 5) * 40, 0.3), 0.045, pan=-0.4 + i * 0.03)
add(WALK_START + 3.2, braam(3.5, 65.4, 0.6), 0.5)
add(WALK_START + 3.2, choir(5.0, (130.8, 196.0, 261.6, 329.6), 1600), 0.22)
add(WALK_START + 3.2, taiko(0.8, 2.5), 0.6)

if TL:
    R0, marks, CARD = TL['reel'], TL['marks'], TL['card']
    # the gold flash out of the hero: a reversed swell into a bright impact
    add(R0 - 0.55, whoosh(0.6, 300, 9000, rev=True), 0.5)
    add(R0 - 0.02, taiko(0.75, 2.0), 0.95)
    add(R0 - 0.02, noise_hit(1.4, 120, 9000, 0.35), 0.5)
    add(R0, clang(1240, 1.6), 0.16, pan=0.2)
    add(R0 + 0.05, hp(rng.standard_normal(int(1.4 * SR)), 5000) * np.exp(-t_(1.4) / 0.4), 0.1)
    # under the reel: a low pulse and ticks on the beat grid, a pad that climbs
    beat = marks[1] - marks[0]
    add(R0, drone(CARD - R0 + 0.8, 36.7), 0.16)
    tk = marks[0] - beat
    while tk < CARD - 0.2:
        for q in range(4):
            at = tk + q * beat / 4
            if R0 + 0.1 < at < CARD - 0.2:
                add(at, tick(), 0.32 if q % 2 == 0 else 0.18, pan=0.35 if q % 2 else -0.35)
        tk += beat
    add(marks[0] - 0.2, choir(CARD - marks[0] + 0.6, (146.8, 220.0, 293.7, 349.2), 1500), 0.16)
    # each item: the whip-pan whoosh, the landing hit, a metal note (the six notes climb), the switch-on
    notes = [196.0, 220.0, 246.9, 293.7, 329.6, 392.0, 440.0]
    for k, mk in enumerate(marks):
        land = mk - 0.2
        add(mk - 0.74, whoosh(0.6, 250, 8000), 0.62, pan=0.5)
        add(mk - 0.5, whoosh(0.4, 600, 9000), 0.25, pan=-0.5)
        add(land, taiko(1.15 if k else 0.8, 1.2), 0.62 if k else 0.85)
        add(land, noise_hit(0.35, 1500, 9000, 0.05), 0.22)
        add(land + 0.01, clang(notes[k] * 2, 1.4), 0.18, pan=-0.15 + 0.05 * k)
        add(land + 0.01, clang(notes[k] * 3, 1.0), 0.07, pan=0.2)
        on = t_(0.32)
        chirp = np.sin(2 * np.pi * np.cumsum(900 + 2400 * on / 0.32) / SR) * np.exp(-on / 0.1) * np.minimum(1, on / 0.01)
        add(mk - 0.08, chirp, 0.05, pan=-0.35)
    add(marks[0] - 0.2, braam(1.6, 55, 0.6), 0.35)       # the PROJECTS word lands heavier
    # into the end card
    add(CARD - 2.4, riser(2.4, 70, 1100), 0.42)
    add(CARD - 0.6, whoosh(0.65, 200, 8000), 0.5)
    add(CARD - 0.03, braam(TL['total'] - CARD + 0.2, 41.2, 1.0), 1.0)
    add(CARD - 0.03, taiko(0.55, 3.0), 1.0)
    add(CARD - 0.03, choir(TL['total'] - CARD, (98.0, 146.8, 196.0, 293.7), 1300), 0.26)
    add(CARD, clang(290, 3.0), 0.3, pan=-0.2)

# ---------- mix: room reverb, gentle glue, limiter ----------
ir_t = t_(2.6)
ir = rng.standard_normal(len(ir_t)) * np.exp(-ir_t / 0.55)
ir = lp(ir, 5000)
ir /= np.sqrt(np.sum(ir ** 2))
wetL = fftconvolve(L, ir)[:N] * 0.32
wetR = fftconvolve(R, ir[::-1].copy())[:N] * 0.32
mixL, mixR = L + wetL, R + wetR
mixL, mixR = hp(mixL, 28), hp(mixR, 28)
peak = max(np.abs(mixL).max(), np.abs(mixR).max())
mixL, mixR = mixL / peak * 1.1, mixR / peak * 1.1          # gentle soft clip; loudness is set by ffmpeg loudnorm
mixL, mixR = np.tanh(mixL) * 0.89, np.tanh(mixR) * 0.89
fade = int(1.5 * SR)
mixL[-fade:] *= np.linspace(1, 0, fade); mixR[-fade:] *= np.linspace(1, 0, fade)

from scipy.io import wavfile
wavfile.write(sys.argv[1], SR, np.stack([mixL, mixR], 1).astype(np.float32))
print('wrote', sys.argv[1], f'{N / SR:.1f}s')

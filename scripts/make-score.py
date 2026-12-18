"""Synthesises the intro's original score and sound effects, timed to the film.

Everything here is generated from oscillators and noise, so the soundtrack is original and free to use.
Run:  python3 scripts/make-score.py public/audio/score.wav  (then encode to mp3 with ffmpeg)
Trailer: python3 scripts/make-score.py out.wav '{"reel":25.8,"marks":[...],"card":35.95,"total":40.15}'
  (capture-trailer.cjs passes the timeline it reads from the page, so the hits land on the frames.)
The timings below must match src/intro/boot.js (BOOT, the typing schedule) and src/intro/title.js (T_FLY, T_HOLD).
"""
import os
import sys
import json
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

SR = 48000
# the opening at the desk (src/intro/boot.js BOOT)
BOOT = dict(k=0.0, a=1.7, c=4.5, d=7.0, enter=7.95, live=9.25, total=10.6)
COMIC_END = BOOT['total']                # 10.6: the dive ends, we are inside the screen


def typing_schedule(cmd='jarvis --analyze ghassen'):
    # the same rhythm as TYPING in boot.js (same generator, same seed)
    out, t, seed = [], 0.32, 7
    for ch in cmd:
        out.append((round(t, 3), ch))
        if ch == ' ':
            t += 0.2
        else:
            seed = (seed * 16807) % 2147483647
            t += 0.085 + seed / 2147483647 * 0.075
        if ch == 'e' and 15 < len(out) < 18:
            t += 0.28
    out.append((BOOT['enter'], '\n'))
    return out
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
def key_click(kind='key', seed=0):
    # a mechanical switch: click transient, cap resonance, bottom-out, and the release a moment later
    r = np.random.default_rng(seed)
    d = 0.16 if kind != 'space' else 0.24
    t = t_(d)
    click = bp(r.standard_normal(len(t)), 1800, 7000) * np.exp(-t / 0.0028)
    f = (230 if kind == 'key' else 150 if kind == 'space' else 120) * r.uniform(0.9, 1.12)
    body = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.022) * 0.9
    thump = lp(r.standard_normal(len(t)), 260) * np.exp(-t / 0.012) * 2.2
    sig = click * 0.8 + body * 0.35 + thump * 0.5
    rel = int(r.uniform(0.07, 0.095) * SR)
    up = bp(r.standard_normal(len(t)), 2500, 8000) * np.exp(-t / 0.002) * 0.35
    sig[rel:] += up[:len(t) - rel]
    if kind == 'space':
        sig += bp(r.standard_normal(len(t)), 400, 1800) * np.exp(-t / 0.03) * 0.25   # stabiliser rattle
    return sig


def blip(f=1760, d=0.09, a=0.002):
    t = t_(d)
    return np.sin(2 * np.pi * f * t) * np.exp(-t / (d / 4)) * np.minimum(1, t / a)


def sweep(d, f0, f1, q=0.6):
    t = t_(d)
    ph = 2 * np.pi * np.cumsum(np.exp(np.linspace(np.log(f0), np.log(f1), len(t)))) / SR
    n = bp(rng.standard_normal(len(t)), min(f0, f1) * 2, max(f0, f1) * 6)
    return (np.sin(ph) * 0.4 + n * 0.25 * q) * np.sin(np.pi * np.linspace(0, 1, len(t))) ** 1.5


def chime(notes, d=1.6):
    t = t_(d)
    sig = np.zeros(len(t))
    for i, f in enumerate(notes):
        k = int(i * 0.07 * SR)
        tt = t[:len(t) - k]
        sig[k:] += (np.sin(2 * np.pi * f * tt) + 0.3 * np.sin(2 * np.pi * f * 2.01 * tt)) * np.exp(-tt / 0.45)
    return sig / len(notes)


if os.environ.get('SCORE_STEM') == 'sfx':
    # effects only, to lay under a music track: the tonal beds and the drums go, every on-screen sound stays
    def _mute(*a, **k):
        return np.zeros(64)
    drone = choir = braam = riser = taiko = tick = _mute

A, C, D, ENTER, LIVE = BOOT['a'], BOOT['c'], BOOT['d'], BOOT['enter'], BOOT['live']
# the room at 2 a.m.: air, a low hum, the computer's fan
air = lp(rng.standard_normal(int((COMIC_END + 0.5) * SR)), 900) * 0.6
air *= np.minimum(1, t_(len(air) / SR) / 0.6)
add(0, air, 0.03)
hum = drone(COMIC_END + 0.4, 32.7)
hum *= np.minimum(1, t_(len(hum) / SR) / 1.5)
add(0, hum, 0.12)

# every key, on the frame it moves
for i, (tk, ch) in enumerate(typing_schedule()):
    kind = 'enter' if ch == '\n' else 'space' if ch == ' ' else 'key'
    add(tk, key_click(kind, seed=i), 0.55 if kind == 'key' else 0.7, pan=rng.uniform(-0.25, 0.25))

# A: the photo lands; the HUD wakes up and locks on him
add(A - 0.35, whoosh(0.5, 500, 6000, rev=True), 0.3)
add(A, taiko(0.9, 1.2), 0.45)
add(A, noise_hit(0.8, 80, 1800, 0.25), 0.3)
for k, at in enumerate([0.02, 0.18, 0.32, 0.75, 0.88]):
    add(A + at, blip(1320 + 220 * (k % 3), 0.07), 0.07, pan=-0.5 + k * 0.2)
add(A + 1.12, blip(1975, 0.08), 0.12); add(A + 1.2, blip(2637, 0.12), 0.12)          # SUBJECT LOCKED

# the push into his face, then the scan
add(C - 0.55, riser(0.6, 200, 2400), 0.35)
add(C - 0.5, whoosh(0.6, 300, 8000, rev=True), 0.4)
add(C, taiko(0.75, 1.8), 0.8)
add(C, noise_hit(1.2, 60, 2200, 0.35), 0.45)
add(C, braam(1.6, 61.7, 0.45), 0.35)
add(C + 0.1, sweep(1.35, 340, 1500), 0.16)
for k in range(26):                                       # the identity panel decoding
    add(C + 0.65 + k * 0.055, blip(2400 + 300 * (k % 4), 0.025), 0.035, pan=0.45)
add(C + 0.55, blip(1568, 0.1), 0.1, pan=-0.3); add(C + 0.65, blip(1568, 0.1), 0.1, pan=0.0)   # eye locks
add(C + 2.0, chime((659.3, 987.8, 1318.5)), 0.2)         # "Welcome back, Ghassen."

# D: the keyboard again, a held breath, then ENTER
add(D - 0.3, whoosh(0.45, 400, 5000, rev=True), 0.3)
add(D, lp(noise_hit(0.6, 60, 900, 0.2), 900), 0.35)
add(D + 0.2, riser(ENTER - D - 0.15, 50, 300), 0.25)
add(ENTER, braam(2.4, 49, 0.9), 0.85)
add(ENTER, taiko(0.65, 2.2), 1.0)
add(ENTER, noise_hit(1.4, 40, 3000, 0.4), 0.55)
add(ENTER + 0.01, clang(392, 1.8), 0.18, pan=0.2)
for k in range(6):                                        # the report lines
    add(ENTER + 0.08 + k * 0.13, blip(1046.5 * (1.12 ** k), 0.06), 0.09, pan=-0.3 + k * 0.1)
add(ENTER + 0.2, sweep(0.9, 300, 2600, 0.3), 0.12)        # the gauge
add(ENTER + 0.35, riser(LIVE - ENTER + 0.2, 120, 2200), 0.32)
add(LIVE, chime((523.3, 784.0, 1046.5, 1568.0), 1.4), 0.16)   # LAUNCHING
add(COMIC_END - 1.25, whoosh(1.4, 200, 8000), 0.6)        # the dive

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

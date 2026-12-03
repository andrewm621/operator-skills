"""Synthesized scratch soundtrack for the "Blueprint" walkthrough, locked to cues.<name>.json.

Usage:  .venv/bin/python soundtrack.py cues.<name>.json <name>.wav [--transpose N] [--voice keys|pluck]
Reads the cues written by `node render.mjs cues --c <name>` and writes the WAV at about -14 LUFS.
Defaults (no paths): cues.example.json -> example.wav beside this file. Set FFMPEG if ffmpeg is not on PATH.
120 BPM, one beat = 0.5 s. Original synthesized music; swap for a licensed 120 BPM track if wanted.
"""
import json, os, re, subprocess, sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, fftconvolve

HERE = os.path.dirname(os.path.abspath(__file__))
SR = 48000
args = sys.argv[1:]
TRANSPOSE = int(args[args.index("--transpose") + 1]) if "--transpose" in args else 0
VOICE = args[args.index("--voice") + 1] if "--voice" in args else "pluck"   # bright, technical brand
TARGET_LUFS = -14.0
FFMPEG = os.environ.get("FFMPEG", "ffmpeg")

paths = [a for i, a in enumerate(args) if not a.startswith("--") and not (i > 0 and args[i - 1] in ("--transpose", "--voice"))]
CUES = paths[0] if paths else os.path.join(HERE, "cues.example.json")
OUT = paths[1] if len(paths) > 1 else os.path.join(HERE, "example.wav")
data = json.load(open(CUES))
TOTAL = float(data["total"])
TM = data["timing"]  # hook, describe, plan, build, edit, publish, payoff, end, total
BEAT = 60.0 / data["bpm"]
N = int(TOTAL * SR)
rng = np.random.default_rng(7)

def bus(): return np.zeros((2, N))
music, drums, fx, send = bus(), bus(), bus(), bus()
kick_env = np.zeros(N)

def mtof(m): return 440.0 * 2 ** ((m + TRANSPOSE - 69) / 12)
def put(b, t, sig, gain=1.0, pan=0.0):
    i = int(round(t * SR))
    if i >= N or i + len(sig) <= 0: return
    j = min(N, i + len(sig)); s = sig[: j - i] * gain
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    b[0, i:j] += s * l * 1.414; b[1, i:j] += s * r * 1.414
def tt(d): return np.arange(int(d * SR)) / SR
def lp(x, f, o=2): return sosfilt(butter(o, f, "low", fs=SR, output="sos"), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, "high", fs=SR, output="sos"), x)
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], "band", fs=SR, output="sos"), x)

# ---------- voices ----------
def keys(m, d=1.6, vel=1.0):
    t = tt(d); f = mtof(m)
    s = sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t * (2.2 + k * 1.6)) for k, a in [(1, 1), (2, .45), (3, .18), (4, .08)])
    return s * np.minimum(1, t / 0.006) * vel * 0.35
def pluck(m, d=0.6, vel=1.0):
    t = tt(d); f = mtof(m)
    s = np.sign(np.sin(2 * np.pi * f * t)) * 0.3 + np.sin(2 * np.pi * f * t)
    return lp(s * np.exp(-t * 7), 3500) * vel * 0.25
def lead(m, d, vel=1.0): return keys(m, d, vel) if VOICE == "keys" else pluck(m, d, vel)
def pad(ms, d):
    t = tt(d); s = np.zeros_like(t)
    for m in ms:
        for det in (-0.08, 0.0, 0.07):
            f = mtof(m + det); s += np.sin(2 * np.pi * f * t + rng.random() * 6) + 0.3 * np.sin(4 * np.pi * f * t)
    env = np.minimum(1, t / 0.35) * np.minimum(1, (d - t) / 0.4)
    return lp(s, 1800) * env * 0.13
def kick(vel=1.0):
    t = tt(0.45); f = 48 + 90 * np.exp(-t * 28)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return (np.sin(ph) * np.exp(-t * 7.5) + 0.25 * np.exp(-t * 300) * rng.standard_normal(len(t))) * vel * 0.9
def snap(vel=1.0):
    t = tt(0.22); n = rng.standard_normal(len(t))
    return (bp(n, 1400, 6000) * np.exp(-t * 26) + 0.4 * np.sin(2 * np.pi * 210 * t) * np.exp(-t * 40)) * vel * 0.55
def shaker(vel=1.0):
    t = tt(0.07); return hp(rng.standard_normal(len(t)), 7000) * np.exp(-t * 70) * vel * 0.14
def bass(m, d):
    t = tt(d); f = mtof(m)
    s = np.sin(2 * np.pi * f * t) + 0.25 * np.sin(4 * np.pi * f * t)
    return s * np.minimum(1, t / 0.01) * np.minimum(1, (d - t) / 0.05) * np.exp(-t * 1.2) * 0.42
def tick(f=3200, vel=1.0):
    t = tt(0.03); return (np.sin(2 * np.pi * f * t) * np.exp(-t * 260) + 0.3 * hp(rng.standard_normal(len(t)), 4000) * np.exp(-t * 400)) * vel * 0.16
def blip(m, vel=1.0):
    t = tt(0.16); return np.sin(2 * np.pi * mtof(m) * t) * np.exp(-t * 26) * np.minimum(1, t / 0.003) * vel * 0.22
def chime(m, vel=1.0):
    t = tt(1.6); f = mtof(m)
    s = sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t * dcy) for k, a, dcy in [(1, 1, 3), (2.76, .35, 6), (5.4, .15, 9)])
    return s * np.minimum(1, t / 0.002) * vel * 0.2
def sweep(d, up=True, vel=1.0):
    t = tt(d); n = rng.standard_normal(len(t)); out = np.zeros_like(n)
    seg = int(0.02 * SR)
    for i in range(0, len(n), seg):
        p = i / len(n); p = p if up else 1 - p
        fc = 400 + 6000 * p ** 2
        out[i:i + seg] = bp(n[max(0, i - seg):i + seg], fc * 0.7, min(fc * 1.4, 20000))[-len(n[i:i + seg]):]
    env = np.sin(np.pi * np.clip(t / d, 0, 1)) ** 1.5 if not up else (t / d) ** 2
    return out * env * vel * 0.25
def impact(vel=1.0):
    t = tt(2.2); f = 38 + 50 * np.exp(-t * 12)
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.5)
    crash = hp(rng.standard_normal(len(t)), 5000) * np.exp(-t * 2.2) * 0.35
    return (sub + crash) * vel * 0.8

# ---------- harmony (D major, transposable) ----------
CH = {
    "Dmaj9": [50, 57, 61, 64, 66], "Bm9": [47, 54, 57, 61, 62], "Gmaj9": [43, 50, 54, 57, 62],
    "Em9": [40, 47, 50, 54, 55], "A6": [45, 52, 57, 61, 66], "D/F#": [42, 50, 54, 57, 62],
}
HK, DS, PL, BU, ED, PU, PA, END = (TM[k] for k in ("hook", "describe", "plan", "build", "edit", "publish", "payoff", "end"))
PAY_AT = PA + 1.0          # headline impact
GATE = (BU - 0.25, BU)     # silence before the drop
# (start, end, chord, groove level: 0 none, 1 light, 2 full). Minor colour for the night-time blueprint.
sections = [
    (HK, DS, "Bm9", 0), (DS, PL, "Gmaj9", 1),
    (PL, PL + 3.5, "Em9", 1), (PL + 3.5, BU, "A6", 1),
    (BU, BU + 4, "Bm9", 2), (BU + 4, ED, "Gmaj9", 2),
    (ED, ED + 3, "Dmaj9", 2), (ED + 3, PU, "A6", 2),
    (PU, PU + 2, "Bm9", 2), (PU + 2, PA, "Gmaj9", 2),
    (PA, PAY_AT, "Em9", 0), (PAY_AT, PAY_AT + 1.5, "Gmaj9", 2), (PAY_AT + 1.5, END, "A6", 2),
    (END, TOTAL, "Dmaj9", 0),
]
def chord_at(t):
    for a, b, c, g in sections:
        if a <= t < b: return CH[c]
    return CH["Dmaj9"]
def gated(t): return GATE[0] <= t < GATE[1]

for a, b, c, groove in sections:
    ms = CH[c]
    padlen = (GATE[0] - a) if b == BU else b - a + 0.3
    put(music, a, pad([m + 12 for m in ms[1:]], padlen), 0.6 if groove == 0 else 0.8 if groove == 1 else 1.0)
    put(send, a, pad([m + 12 for m in ms[1:]], padlen), 0.5)
    if a == HK:   # hook: one quiet chord per line
        for bar in (HK + 0.3, HK + 1.3):
            for k, m in enumerate(ms[1:]): put(music, bar + k * 0.02, keys(m + 12, 2.2, 0.45), 1, -0.2 + 0.1 * k)
    if a == END:   # resolved ending chord, no drums
        for k, m in enumerate([ms[0]] + [x + 12 for x in ms[1:]] + [ms[2] + 24]):
            put(music, a + 0.03 * k, keys(m, 4.5, 0.8), 1, -0.3 + 0.12 * k); put(send, a, keys(m, 4.5, 0.5))
    if groove == 0: continue
    for bt in np.arange(a, b - 1e-6, BEAT):
        if gated(bt): continue
        bi = int(round((bt - a) / BEAT))
        if groove == 2:
            put(drums, bt, kick(1.0 if bi % 4 == 0 else 0.85))
            i0 = int(bt * SR); L = max(0, min(int(0.3 * SR), N - i0))
            kick_env[i0:i0 + L] = np.maximum(kick_env[i0:i0 + L], np.exp(-tt(0.3)[:L] * 9))
            if bi % 2 == 1: put(drums, bt, snap(0.9), 1, 0.1); put(send, bt, snap(0.5), 0.6)
            put(music, bt, bass(ms[0] if bi % 4 != 3 else ms[0] + 7, BEAT * 0.9), 1)
        for k in range(4):
            if not gated(bt + k * BEAT / 4): put(drums, bt + k * BEAT / 4, shaker(1.0 if k == 2 else 0.55), 1, 0.35)
        for k in range(2):
            m = ms[1:][(bi * 2 + k) % 4] + 24
            put(music, bt + k * BEAT / 2, pluck(m, 0.35, 0.33 if groove == 2 else 0.22), 1, -0.4 + 0.8 * ((bi * 2 + k) % 4) / 3)

# lift melody over the payoff headline
mel = [(0, 74), (0.5, 76), (1.0, 78), (1.5, 81), (2.0, 78), (2.5, 76), (2.75, 81)]
for o, m in mel: put(music, PAY_AT + o, lead(m, 1.1, 0.8), 1, 0.15); put(send, PAY_AT + o, lead(m, 1.1, 0.5))

# ---------- event cues ----------
pent = [74, 76, 78, 81, 83, 86]
ki = 0
for c in data["cues"]:
    t, ty = c["t"], c["type"]
    if gated(t): continue
    if ty == "key":
        put(fx, t, tick(2600 + 400 * (ki % 3), 0.9), 1, 0.2 * ((ki % 5) - 2) / 2)
        if DS <= t < PL: put(music, t, keys(pent[ki % len(pent)], 0.5, 0.14), 1, 0.3)   # one soft note per typed character
        ki += 1
    elif ty == "click": put(fx, t, snap(0.35) + np.pad(tick(1800, 1.2), (0, len(snap(0.35)) - len(tick(1800)))), 1, 0.1)
    elif ty == "land": put(fx, t, blip(81 + (chord_at(t)[2] % 12) - 9, 0.7), 1, 0.15); put(send, t, blip(81, 0.3))
    elif ty == "pop": put(fx, t, blip(86 if t < BU else 83, 1.0), 1, -0.1); put(send, t, blip(83, 0.5))
    elif ty == "chime":
        m = max(chord_at(t)[1:]) + 24
        put(fx, t, chime(m, 1.0), 1, 0.2); put(fx, t + 0.09, chime(m + 7, 0.6), 1, -0.2); put(send, t, chime(m, 0.8))
    elif ty == "whoosh": put(fx, t - 0.05, sweep(c["v"] + 0.1, up=False, vel=0.9), 1)
    elif ty == "rise": put(fx, t, sweep(c["v"], up=True, vel=1.2)); put(send, t, sweep(c["v"], up=True, vel=0.5))
    elif ty == "impact": put(fx, t, impact(1.0)); put(send, t, impact(0.4))
    elif ty == "draw":   # pencil scratch: short band-passed noise with a little wobble
        d = 0.42; tn = tt(d); n = bp(rng.standard_normal(len(tn)), 2500, 7500) * (0.55 + 0.45 * np.abs(np.sin(tn * 38)))
        put(fx, t, n * np.exp(-tn * 5) * np.minimum(1, tn / 0.02) * 0.22, 1, 0.25); put(send, t, n * np.exp(-tn * 5) * 0.08)
    elif ty == "scan": put(fx, t, sweep(c["v"], up=True, vel=0.55), 1); put(send, t, sweep(c["v"], up=True, vel=0.3))
    elif ty == "stamp": put(fx, t, impact(0.55)); put(drums, t, kick(1.1)); put(fx, t, snap(1.0), 1, 0.0); put(send, t, snap(0.8))
    elif ty == "word": put(music, t, keys(pent[int(c.get("v") or 0) % 6] if t < END else 86, 1.0, 0.28), 1, 0.2)

# ---------- mix ----------
side = 1 - 0.55 * kick_env
music *= side
t_all = np.arange(N) / SR
music *= np.where(t_all < DS, 0.5, 1.0); fx *= np.where(t_all < BU, 0.85, 1.0)
ir_t = tt(1.4); ir = rng.standard_normal((2, len(ir_t))) * np.exp(-ir_t * 4.2)
ir = np.stack([lp(ir[0], 6000), lp(ir[1], 6000)])
ir /= np.sqrt(np.sum(ir ** 2, axis=1, keepdims=True))
rev = np.stack([fftconvolve(send[i], ir[i])[:N] for i in range(2)]) * 0.5
mix = music + drums * 0.9 + fx + rev
gate = np.where((t_all >= GATE[0]) & (t_all < GATE[1]), 0.0, 1.0)
gate = np.convolve(gate, np.ones(480) / 480, mode="same")   # 10 ms ramps
mix = mix * gate
mix = np.stack([hp(mix[i], 28, 2) for i in range(2)])
fade = np.clip((TOTAL - t_all) / 2.4, 0, 1) ** 1.5
mix *= np.where(t_all > TOTAL - 2.4, fade, 1)

def write(x, path):
    y = np.tanh(x * 1.2) / 1.2
    pk = np.max(np.abs(y))
    if pk > 0.98: y *= 0.98 / pk
    wavfile.write(path, SR, (y.T * 32767).astype(np.int16))

def lufs(path):
    r = subprocess.run([FFMPEG, "-hide_banner", "-nostats", "-i", path, "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True)
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", r.stderr)[-1])

out = OUT
os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
g = 0.5
for _ in range(5):
    write(mix * g, out); L = lufs(out)
    if abs(L - TARGET_LUFS) < 0.3: break
    g *= 10 ** ((TARGET_LUFS - L) / 20)
print(f"{out}: integrated loudness {L:.1f} LUFS (gain {g:.3f})")

sr, y = wavfile.read(out); y = y.astype(float) / 32767
def rms(a, b):
    seg = y[int(a * SR):int(b * SR)]; return 20 * np.log10(np.sqrt(np.mean(seg ** 2)) + 1e-9)
for name, a, b in [("hook", HK, DS), ("describe", DS, PL), ("plan", PL, GATE[0]), ("gap", GATE[0] + 0.02, GATE[1] - 0.02), ("build", BU, ED), ("edit", ED, PU),
                   ("publish", PU, PA), ("riser", PA, PAY_AT), ("payoff", PAY_AT, END), ("end", END, TOTAL)]:
    print(f"  {name:10s} {rms(a, b):6.1f} dBFS RMS")

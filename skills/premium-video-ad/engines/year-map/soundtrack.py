"""Year-map soundtrack: calm, warm explainer bed at 120 BPM, locked to the page's own cues.

Usage:  .venv/bin/python soundtrack.py cues.<config>.json out/<name>.wav [--transpose N]
Reads the cues file written by `node render.mjs cues <config>` (total, bpm, beats, texture sections, cue list) and writes
a stereo 48 kHz WAV calibrated to about -14 LUFS integrated. Original synthesized music: felt keys, soft pad, gentle
bass, brushes in a half-time feel, marimba ticks for dots and months, chimes for checkpoints. No risers, drops or stingers.
Textures: intro (keys only), keys (+ arpeggio), groove (+ soft kick, brush, shaker), zoom (drums out, high pad),
thin (piano warmth), end (held tonic). One WAV serves 16:9 and 9:16 because the timing is identical.
"""
import json, os, re, subprocess, sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, fftconvolve

args = [a for a in sys.argv[1:]]
TRANSPOSE = 0
if "--transpose" in args:
    i = args.index("--transpose"); TRANSPOSE = int(args[i + 1]); del args[i:i + 2]
if len(args) < 2:
    sys.exit(__doc__)
CUES, OUT = args[0], args[1]
SR = 48000
FFMPEG = os.environ.get("FFMPEG", "ffmpeg")
TARGET_LUFS = -14.0
data = json.load(open(CUES))
TOTAL = float(data["total"])
BEAT = 60.0 / data.get("bpm", 120)
BAR = 4 * BEAT
N = int(TOTAL * SR)
rng = np.random.default_rng(11)

def bus(): return np.zeros((2, N))
music, drums, fx, send = bus(), bus(), bus(), bus()
def mtof(m): return 440.0 * 2 ** ((m + TRANSPOSE - 69) / 12)
def tt(d): return np.arange(int(d * SR)) / SR
def lp(x, f, o=2): return sosfilt(butter(o, f, "low", fs=SR, output="sos"), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, "high", fs=SR, output="sos"), x)
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], "band", fs=SR, output="sos"), x)
def put(b, t, sig, gain=1.0, pan=0.0):
    i = int(round(t * SR))
    if i >= N or i + len(sig) <= 0: return
    if i < 0: sig = sig[-i:]; i = 0
    j = min(N, i + len(sig)); s = sig[: j - i] * gain
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    b[0, i:j] += s * l * 1.414; b[1, i:j] += s * r * 1.414

# ---------- voices ----------
def keys(m, d=2.0, vel=1.0):          # felt piano: soft attack, low-passed
    t = tt(d); f = mtof(m)
    s = sum(a * np.sin(2 * np.pi * f * k * t + 0.3 * k) * np.exp(-t * (1.4 + k * 1.3)) for k, a in [(1, 1), (2, .38), (3, .12), (4, .05)])
    s = s * np.minimum(1, t / 0.012) * np.minimum(1, (d - t) / 0.08)
    return lp(s, 2600) * vel * 0.34
def marimba(m, vel=1.0):
    t = tt(0.9); f = mtof(m)
    s = np.sin(2 * np.pi * f * t) * np.exp(-t * 7) + 0.35 * np.sin(2 * np.pi * f * 3.93 * t) * np.exp(-t * 22)
    return s * np.minimum(1, t / 0.002) * vel * 0.22
def chime(m, vel=1.0):
    t = tt(2.6); f = mtof(m)
    s = sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t * dc) for k, a, dc in [(1, 1, 1.6), (2.76, .25, 4), (5.4, .08, 7)])
    return s * np.minimum(1, t / 0.003) * vel * 0.16
def pad(ms, d, bright=1500):
    t = tt(d); s = np.zeros_like(t)
    for m in ms:
        for det in (-0.07, 0.0, 0.06):
            f = mtof(m + det); s += np.sin(2 * np.pi * f * t + rng.random() * 6) + 0.25 * np.sin(4 * np.pi * f * t + rng.random() * 6)
    env = np.minimum(1, t / 0.8) * np.minimum(1, (d - t) / 0.8)
    return lp(s, bright) * env * 0.075
def bass(m, d):
    t = tt(d); f = mtof(m)
    s = np.sin(2 * np.pi * f * t) + 0.18 * np.sin(4 * np.pi * f * t)
    return s * np.minimum(1, t / 0.02) * np.minimum(1, (d - t) / 0.1) * np.exp(-t * 0.6) * 0.30
def softkick(vel=1.0):
    t = tt(0.5); f = 46 + 60 * np.exp(-t * 22)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 6) * np.minimum(1, t / 0.004) * vel * 0.55
def brush(vel=1.0):
    t = tt(0.18); return bp(rng.standard_normal(len(t)), 2500, 9000) * np.exp(-t * 18) * vel * 0.07
def shaker(vel=1.0):
    t = tt(0.06); return hp(rng.standard_normal(len(t)), 7000) * np.exp(-t * 80) * vel * 0.06
def tick(f=2800, vel=1.0):
    t = tt(0.04); return np.sin(2 * np.pi * f * t) * np.exp(-t * 200) * vel * 0.09
def swell(ms, d, vel=1.0):     # airy pad swell for the dive (not a whoosh)
    t = tt(d); s = pad(ms, d, 2400)
    return s * np.sin(np.pi * np.clip(t / d, 0, 1)) ** 2 * vel * 0.9

# ---------- harmony: D major ----------
CH = {
    "D":  [38, 50, 54, 57, 61, 64],   # Dmaj9
    "Bm": [35, 47, 50, 54, 57, 61],   # Bm9
    "G":  [31, 43, 47, 50, 54, 57],   # Gmaj9
    "A":  [33, 45, 49, 52, 54, 57],   # A6
    "Em": [28, 40, 43, 47, 50, 54],   # Em9
}
PROG = ["D", "Bm", "G", "A"]
beats = data.get("beats", [])
cuts = sorted({round(b["start"], 3) for b in beats} | {round(x, 3) for x in data.get("reach", [])})
SECTIONS = []   # (start, end, chord, texture)
for sec in data["sections"]:
    a, b, tex = sec["start"], sec["end"], sec["tex"]
    if tex == "end":
        SECTIONS.append((a, b, "D", tex)); continue
    if tex == "intro":
        pts = list(np.arange(a, b, 2 * BAR)) + [b]; prog = ["D", "G"]
    else:
        pts = [a] + [c for c in cuts if a + 1.0 < c < b - 1.0] + [b]
        prog = ["G", "A", "Bm", "G", "A", "D"] if tex == "zoom" else PROG
        # split long chords so harmony keeps moving (about every 4 s)
        out = [pts[0]]
        for x in pts[1:]:
            while x - out[-1] > 4.6: out.append(out[-1] + 2 * BAR)
            out.append(x)
        pts = out
    for k in range(len(pts) - 1):
        SECTIONS.append((pts[k], pts[k + 1], prog[k % len(prog)], tex))

def chord_at(t):
    for a, b, c, x in SECTIONS:
        if a <= t < b: return CH[c]
    return CH["D"]

for a, b, c, tex in SECTIONS:
    ms = CH[c]; d = b - a
    pv = {"intro": 0.8, "keys": 1.0, "groove": 1.0, "zoom": 1.15, "thin": 0.9, "end": 1.2}[tex]
    put(music, a, pad([m + 12 for m in ms[1:5]], d + 0.8), pv); put(send, a, pad([m + 12 for m in ms[1:5]], d + 0.8), 0.4)
    voicing = [ms[1], ms[3], ms[4] + 12, ms[5] + 12]
    kv = {"intro": 0.55, "keys": 0.6, "groove": 0.5, "zoom": 0.65, "thin": 0.6, "end": 0.8}[tex]
    for k, m in enumerate(voicing):
        put(music, a + 0.025 * k, keys(m, min(4.0, d + 1.5), kv), 1, -0.25 + 0.17 * k); put(send, a, keys(m, 3.0, kv * 0.5))
    if tex in ("intro", "end"):
        put(music, a, bass(ms[0] + 12, d), 0.5); continue
    arp = [ms[3] + 12, ms[4] + 12, ms[5] + 12, ms[4] + 12]
    step = BEAT / 2 if tex == "groove" else BEAT
    av = {"keys": 0.26, "groove": 0.2, "zoom": 0.24, "thin": 0.22}[tex]
    for i, bt in enumerate(np.arange(a, b - 1e-6, step)):
        put(music, bt, keys(arp[i % 4], 0.9, av * (1.0 if i % 2 == 0 else 0.8)), 1, -0.35 + 0.23 * (i % 4))
    if tex == "groove":
        for bt in np.arange(a, b - 1e-6, BEAT):
            bi = int(round(bt / BEAT))
            if bi % 2 == 0: put(drums, bt, softkick(1.0 if bi % 4 == 0 else 0.7))
            if bi % 4 == 2: put(drums, bt, brush(1.0), 1, 0.15)
            put(drums, bt + BEAT / 2, shaker(0.8), 1, 0.35); put(drums, bt, shaker(0.45), 1, 0.35)
        put(music, a, bass(ms[0] + 12, d), 1)
    else:
        put(music, a, bass(ms[0] + 12, d), 0.55)

# ---------- event cues ----------
def top4(t):
    ms = chord_at(t); return [ms[2] + 24, ms[3] + 24, ms[4] + 24, ms[5] + 24]
bi = 0
for c in data["cues"]:
    t, ty = c["t"], c["type"]
    if ty == "team": put(fx, t, marimba(top4(t)[bi % 4] - 12, 0.5), 1, -0.3 + 0.1 * (bi % 7)); bi += 1
    elif ty == "converge": put(fx, t, chime(81, 0.8)); put(send, t, chime(81, 0.6))
    elif ty == "row": put(fx, t, marimba(74, 0.55), 1, -0.1); put(send, t, marimba(74, 0.4))
    elif ty == "test": put(fx, t, marimba(top4(t)[bi % 4], 0.75), 1, -0.3 + 0.15 * (bi % 5)); put(send, t, marimba(top4(t)[bi % 4], 0.4)); bi += 1
    elif ty == "bloom": put(fx, t, marimba(top4(t)[bi % 4] + (12 if bi % 3 == 0 else 0), 0.28), 1, -0.5 + 0.25 * (bi % 5)); bi += 1
    elif ty == "check": put(fx, t, chime(max(chord_at(t)) + 24, 0.7), 1, 0.15); put(send, t, chime(max(chord_at(t)) + 24, 0.6))
    elif ty == "customer":
        for k, m in enumerate([81, 85, 88]): put(fx, t + 0.12 * k, chime(m, 0.7), 1, -0.2 + 0.2 * k); put(send, t + 0.12 * k, chime(m, 0.5))
    elif ty == "demo":
        for k, m in enumerate([74, 78, 81, 86]): put(fx, t + 0.06 * k, chime(m, 0.75), 1, -0.3 + 0.2 * k); put(send, t, chime(m, 0.6))
    elif ty == "rings":
        for k in range(8): put(fx, t + k * 0.18, marimba([86, 88, 90, 93][k % 4], 0.35), 1, -0.4 + 0.11 * k)
    elif ty == "zoomIn": put(fx, t - 0.2, swell([62, 66, 69, 73], 2.6, 0.9)); put(send, t, swell([62, 66, 69, 73], 2.6, 0.5))
    elif ty == "zoomOut": put(fx, t - 0.2, swell([57, 62, 66, 69], 2.8, 0.9)); put(send, t, swell([57, 62, 66, 69], 2.8, 0.5))
    elif ty == "sess": put(fx, t, tick(2400 + 200 * (bi % 4), 0.6), 1, -0.5 + (bi % 24) / 24); bi += 1
    elif ty == "pulse": put(fx, t, marimba(81, 0.6), 1, 0.2)
    elif ty == "lane": put(fx, t, keys(50, 2.5, 0.5))
    elif ty == "flag": put(fx, t, chime(86, 0.6), 1, 0.3)
    elif ty == "month": put(fx, t, tick(2000, 0.9), 1, 0.25)
    elif ty == "goal":
        for k, m in enumerate([69, 73, 76, 81]): put(fx, t + 0.05 * k, chime(m, 0.7), 1, -0.2 + 0.13 * k); put(send, t, chime(m, 0.6))

# ---------- mix ----------
t_all = np.arange(N) / SR
ir_t = tt(2.2); ir = rng.standard_normal((2, len(ir_t))) * np.exp(-ir_t * 2.8)
ir = np.stack([lp(ir[0], 5000), lp(ir[1], 5000)])
ir /= np.sqrt(np.sum(ir ** 2, axis=1, keepdims=True))
rev = np.stack([fftconvolve(send[i], ir[i])[:N] for i in range(2)]) * 0.55
mix = music + drums * 0.85 + fx * 0.9 + rev
mix = np.stack([hp(mix[i], 30, 2) for i in range(2)])
fade_in = np.clip(t_all / 0.6, 0, 1)
fade_out = np.clip((TOTAL - t_all) / 3.0, 0, 1) ** 1.3
mix *= fade_in * np.where(t_all > TOTAL - 3.0, fade_out, 1)

def write(x, path):
    y = np.tanh(x * 1.1) / 1.1
    pk = np.max(np.abs(y))
    if pk > 0.97: y *= 0.97 / pk
    wavfile.write(path, SR, (y.T * 32767).astype(np.int16))
def lufs(path):
    r = subprocess.run([FFMPEG, "-hide_banner", "-nostats", "-i", path, "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True)
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", r.stderr)[-1])

os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
g = 0.6
for _ in range(6):   # measured on the stereo file we ship
    write(mix * g, OUT); L = lufs(OUT)
    if abs(L - TARGET_LUFS) < 0.2: break
    g *= 10 ** ((TARGET_LUFS - L) / 20)
print(f"integrated loudness: {L:.2f} LUFS (gain {g:.3f})")
sr, y = wavfile.read(OUT); y = y.astype(float) / 32767
def rms(a, b):
    seg = y[int(a * SR):int(b * SR)]; return 20 * np.log10(np.sqrt(np.mean(seg ** 2)) + 1e-9)
for s in data["sections"]:
    print(f"  {s['tex']:7s} {s['start']:6.1f}-{s['end']:6.1f}  {rms(s['start'], s['end']):6.1f} dBFS RMS")
print(f"  last 0.3 s       {rms(TOTAL - 0.3, TOTAL):6.1f} dBFS RMS")
print(f"peak {20 * np.log10(np.max(np.abs(y))):.2f} dBFS")

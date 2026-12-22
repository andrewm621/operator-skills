"""Storybook soundtrack, locked to the page's own cues (written by `node render.mjs cues <config>`).

Usage:  .venv/bin/python soundtrack.py cues.<config>.json out/<config>.wav [--transpose N]
120 BPM in a half-time feel, 1 beat = 0.5 s, 1 bar = 2 s. Original synthesized music: felt keys, round bass,
soft brushes, a pad that lifts under the grid pull-back; a paper swish on every page turn, a soft key tick as each
line lands, a wooden knock + small chime on each stamp, a two-pulse phone buzz, a glockenspiel ripple as the
"done" badges land, small taps for sticky notes. No risers, drops or stingers. Loops loudness to -14 LUFS
(measured on the stereo WAV; confirm on the final MP4 with ffmpeg -af ebur128).
"""
import json, os, re, subprocess, sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, fftconvolve

args = sys.argv[1:]
if len(args) < 2:
    sys.exit("usage: soundtrack.py cues.<config>.json out.wav [--transpose N]")
CUES, OUT = args[0], args[1]
SR = 48000
TARGET_LUFS = -14.0
FFMPEG = os.environ.get("FFMPEG", "ffmpeg")
data = json.load(open(CUES))
M = data["music"]
TRANSPOSE = int(args[args.index("--transpose") + 1]) if "--transpose" in args else int(M.get("transpose", 0))
TOTAL = float(data["total"]); BEAT = 60.0 / data["bpm"]; BAR = 4 * BEAT
N = int(TOTAL * SR)
rng = np.random.default_rng(11)

def bus(): return np.zeros((2, N))
music, perc, fx, send = bus(), bus(), bus(), bus()
def mtof(m): return 440.0 * 2 ** ((m + TRANSPOSE - 69) / 12)
def put(b, t, sig, gain=1.0, pan=0.0):
    i = int(round(t * SR))
    if i >= N or i + len(sig) <= 0: return
    if i < 0: sig = sig[-i:]; i = 0
    j = min(N, i + len(sig)); s = sig[: j - i] * gain
    l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
    b[0, i:j] += s * l * 1.414; b[1, i:j] += s * r * 1.414
def tt(d): return np.arange(int(d * SR)) / SR
def lp(x, f, o=2): return sosfilt(butter(o, f, "low", fs=SR, output="sos"), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, "high", fs=SR, output="sos"), x)
def bp(x, lo, hi, o=2): return sosfilt(butter(o, [lo, hi], "band", fs=SR, output="sos"), x)

# ---------- voices ----------
def keys(m, d=2.2, vel=1.0):          # felt piano: soft attack, low-passed partials
    t = tt(d); f = mtof(m)
    s = sum(a * np.sin(2 * np.pi * f * k * t + k) * np.exp(-t * (1.6 + k * 1.3)) for k, a in [(1, 1), (2, .38), (3, .12), (4, .05)])
    s = s * np.minimum(1, t / 0.012) * np.minimum(1, (d - t) / 0.15)
    return lp(s, 2600) * vel * 0.32
def bass(m, d):
    t = tt(d); f = mtof(m)
    s = np.sin(2 * np.pi * f * t) + 0.18 * np.sin(4 * np.pi * f * t)
    return s * np.minimum(1, t / 0.03) * np.minimum(1, (d - t) / 0.2) * np.exp(-t * 0.7) * 0.34
def pad(ms, d, bright=1800):
    t = tt(d); s = np.zeros_like(t)
    for m in ms:
        for det in (-0.07, 0.0, 0.06):
            f = mtof(m + det); s += np.sin(2 * np.pi * f * t + rng.random() * 6) + 0.25 * np.sin(4 * np.pi * f * t)
    env = np.minimum(1, t / 0.9) * np.minimum(1, (d - t) / 0.9)
    return lp(s, bright) * env * 0.07
def brush(vel=1.0):
    t = tt(0.18); n = rng.standard_normal(len(t))
    return bp(n, 2500, 9000) * np.minimum(1, t / 0.02) * np.exp(-t * 18) * vel * 0.08
def glock(m, vel=1.0):
    t = tt(1.4); f = mtof(m)
    s = sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t * dc) for k, a, dc in [(1, 1, 3.2), (2.76, .3, 7), (5.4, .1, 11)])
    return s * np.minimum(1, t / 0.002) * vel * 0.13
def chime(m, vel=1.0):
    t = tt(1.8); f = mtof(m)
    s = sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t * dc) for k, a, dc in [(1, 1, 2.6), (2.0, .25, 4), (3.0, .1, 6)])
    return s * np.minimum(1, t / 0.003) * vel * 0.16
def thump(vel=1.0):                    # rubber stamp on paper: low wooden knock
    t = tt(0.25); f = 110 + 160 * np.exp(-t * 40)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 22)
    s += 0.35 * bp(rng.standard_normal(len(t)), 300, 1800) * np.exp(-t * 45)
    return s * vel * 0.5
def swish(d=0.42, vel=1.0):            # paper page turn: band-passed noise sweeping down, soft envelope
    t = tt(d); n = rng.standard_normal(len(t)); out = np.zeros_like(n); seg = int(0.015 * SR)
    for i in range(0, len(n), seg):
        p = i / len(n); fc = 5200 - 3800 * p
        out[i:i + seg] = bp(n[max(0, i - seg):i + seg], fc * 0.6, min(fc * 1.5, 20000))[-len(n[i:i + seg]):]
    env = np.sin(np.pi * np.clip(t / d, 0, 1)) ** 1.3
    return out * env * vel * 0.16
def buzz(vel=1.0):                     # two-pulse phone vibrate, soft (not transposed: it's a motor, not a note)
    d = 0.75; t = tt(d); f = 165
    s = (np.sign(np.sin(2 * np.pi * f * t)) * 0.5 + np.sin(2 * np.pi * f * t)) * (0.6 + 0.4 * np.sin(2 * np.pi * 31 * t))
    gate = ((t < 0.28) | ((t > 0.4) & (t < 0.68))).astype(float)
    return lp(s, 900) * lp(gate, 60) * vel * 0.16

# ---------- harmony (D major, transposable) ----------
CH = {"D": [50, 57, 61, 64, 66], "Bm": [47, 54, 57, 61, 62], "G": [43, 50, 54, 57, 62], "A": [45, 52, 57, 61, 64],
      "Em": [40, 47, 50, 54, 55], "D/F#": [42, 50, 54, 57, 62]}
LOOP = ["D", "Bm", "G", "A"]
LIFT = ["G", "A", "Bm", "D/F#", "G", "A", "D", "D"]
nbars = int(np.ceil(TOTAL / BAR))
lifts = M.get("lift", []); e0 = float(M.get("end", TOTAL))
def in_lift(t):
    for a, b in lifts:
        if a - 0.01 <= t < b: return a
    return None
def chord_for_bar(b):
    t = b * BAR; la = in_lift(t)
    if la is not None: return LIFT[int((t - la) // BAR) % len(LIFT)]
    if t >= e0: return ["G", "A", "D", "D", "D"][min(4, int((t - e0) // BAR))]
    return LOOP[b % 4]

bass_from = float(M.get("bassFrom", 0)); groove = float(M.get("grooveFrom", 0))
for b in range(nbars):
    t = b * BAR; name = chord_for_bar(b); ms = CH[name]
    sparse = t < bass_from or t >= e0 + 4
    put(music, t, keys(ms[0] + 12, 2.4, 0.55), 1, -0.2); put(music, t, keys(ms[1] + 12, 2.2, 0.35), 1, -0.1)
    pat = [ms[2] + 12, ms[3] + 12, ms[4] + 12, ms[3] + 12] if b % 2 == 0 else [ms[4] + 12, ms[3] + 12, ms[2] + 12, ms[3] + 12]
    for k, m in enumerate(pat):
        if sparse and k % 2: continue
        v = (0.30 if k == 0 else 0.22) * (0.8 + 0.2 * rng.random())
        put(music, t + k * BEAT + 0.006 * rng.standard_normal(), keys(m, 1.6, v), 1, 0.15 + 0.1 * (k - 1.5))
        put(send, t + k * BEAT, keys(m, 1.6, v * 0.6))
    if t >= bass_from: put(music, t, bass(ms[0] - 12 if ms[0] > 45 else ms[0], BAR * 0.98), 1)
    if groove <= t < e0:                 # soft brushes on 2 and 4 from the groove page
        for k in (1, 3): put(perc, t + k * BEAT, brush(1.0 if k == 1 else 0.85), 1, 0.25)
        for k in range(4): put(perc, t + k * BEAT + BEAT / 2, brush(0.35), 1, -0.25)

# pad: under the opening, a swell through each grid pull-back, and under the end card
put(music, 0, pad(CH["D"][1:], float(M.get("padUntil", 4))), 1)
for a, b_ in lifts:
    for b in range(int(a // BAR), int(b_ // BAR) + 1):
        put(music, b * BAR, pad(CH[chord_for_bar(b)][1:], BAR + 0.9, 2200), 0.6)
if e0 < TOTAL: put(music, e0, pad(CH["D"][1:], TOTAL - e0), 0.7)

# little melody: cover, motif pages, end card (D major pentatonic)
def melody(t0, notes, vel=0.42):
    for o, m, d in notes: put(music, t0 + o, keys(m, d, vel), 1, 0.25); put(send, t0 + o, keys(m, d, vel * 0.7))
MOTIF = [(0, 74, 1.2), (0.5, 76, 1.0), (1.0, 78, 1.6), (2.0, 81, 1.2), (3.0, 78, 1.0), (3.5, 76, 1.8)]
if M.get("intro") is not None: melody(float(M["intro"]), MOTIF[:4], 0.36)
for t0 in M.get("motif", []): melody(float(t0), MOTIF)
if e0 < TOTAL - 4: melody(e0 + 0.5, [(0, 78, 1.2), (0.5, 76, 1.0), (1.0, 74, 1.6), (2.0, 76, 1.2), (3.0, 74, 3.5)], 0.4)

# ---------- event cues from the page ----------
PENT = [86, 88, 90, 93, 95, 98]
counts = {}
for c in data["cues"]:
    t, kind, v = c["t"], c["kind"], c.get("v") or 1.0
    counts[kind] = counts.get(kind, 0) + 1
    if kind == "turn": put(fx, t, swish(0.5), 1, 0.25)
    elif kind == "tick": put(music, t, keys([86, 88, 90, 93][c.get("i", 0) % 4], 0.9, 0.09), 1, 0.35)
    elif kind == "stamp":
        put(fx, t, thump(1.0), 1, 0.1); put(fx, t + 0.02, chime(86, 0.9), 1, 0.2); put(send, t + 0.02, chime(86, 0.5))
    elif kind == "buzz": put(fx, t, buzz(v), 1, 0.05)
    elif kind == "chime":
        m = c.get("note") or 90; put(fx, t, chime(m, v), 1, -0.15 if m % 4 else 0.3); put(send, t, chime(m, v * 0.6))
    elif kind == "glock":
        j, n = c.get("j", 0), max(1, c.get("n", 1)); put(fx, t, glock(PENT[j % 6] - 12 * (j % 2), 0.55), 1, -0.5 + j / n)
    elif kind == "tap": put(fx, t, thump(v * 0.8 if v else 0.4), 1, 0.2)

# ---------- mix ----------
t_all = np.arange(N) / SR
ir_t = tt(2.2); ir = rng.standard_normal((2, len(ir_t))) * np.exp(-ir_t * 2.6)
ir = np.stack([lp(ir[0], 5000), lp(ir[1], 5000)]); ir /= np.sqrt(np.sum(ir ** 2, axis=1, keepdims=True))
rev = np.stack([fftconvolve(send[i], ir[i])[:N] for i in range(2)]) * 0.55
mix = music + perc + fx * 0.9 + rev
mix = np.stack([hp(mix[i], 30, 2) for i in range(2)])
fade_in = np.clip(t_all / 0.25, 0, 1)
fade_out = np.clip((TOTAL - t_all) / 2.6, 0, 1) ** 1.4
mix *= fade_in * np.where(t_all > TOTAL - 2.6, fade_out, 1)

def write(x, p):
    y = np.tanh(x * 1.1) / 1.1
    pk = np.max(np.abs(y))
    if pk > 0.97: y *= 0.97 / pk
    wavfile.write(p, SR, (y.T * 32767).astype(np.int16))
def lufs(p):
    r = subprocess.run([FFMPEG, "-hide_banner", "-nostats", "-i", p, "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True)
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", r.stderr)[-1])
os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
g = 1.0
for _ in range(6):
    write(mix * g, OUT); L = lufs(OUT)
    if abs(L - TARGET_LUFS) < 0.2: break
    g *= 10 ** ((TARGET_LUFS - L) / 20)
print(f"{OUT}: {TOTAL:.1f} s, integrated loudness {L:.1f} LUFS (gain {g:.2f}); cues {counts}")
sr, y = wavfile.read(OUT); y = y.astype(float) / 32767
print(f"  peak {20*np.log10(np.max(np.abs(y))):.1f} dBFS")
for s in data["scenes"]:
    a, b = s["start"], s["end"]; seg = y[int(a * SR):int(b * SR)]
    print(f"  {s['id']:10s} {20*np.log10(np.sqrt(np.mean(seg**2))+1e-9):6.1f} dBFS RMS")

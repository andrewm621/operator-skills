"""Calm explainer soundtrack for the living-diagram engine, locked to the page's own cue sheet.

Usage:
  node render.mjs cues <config>                      # writes cues.<config>.json
  <venv>/bin/python soundtrack.py cues.<config>.json out/<name>.wav

120 BPM felt in half time: felt-piano keys, a soft pad, gentle bass, brushes, a soft kick only in fuller sections.
No risers, drops or stingers. Every animation event in the page becomes a quiet sync sound:
  pen (a node draws)       pencil scratch + one key note      line (a connector draws)  shorter scratch
  tick (checkpoint, spoke)  woody marimba                      check (traveller arrives) two-note chime
  chime / flag / pop        chime, flag ping, small marimba    drop (a dot lands)        soft pluck
  shimmer (goal ripple)     ten-note chime roll                swell / pulse             filtered air swell
  dive / back               air swell in / out, music dips inside the dive
Sections (music.sections in the config, or derived from the scenes) set the groove level 0..1 and the harmony:
  "main" (I-vi-IV-V), "pensive" (ii-V, for a before/now beat) or "warm" (main plus bowed strings).
Loudness is looped to -14 LUFS integrated with ffmpeg ebur128 on the stereo file. Original synthesized music.
"""
import json, os, re, subprocess, sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, fftconvolve

if len(sys.argv) < 3:
    sys.exit("usage: soundtrack.py cues.<config>.json out.wav")
SR = 48000
TARGET_LUFS = -14.0
FFMPEG = os.environ.get("FFMPEG", "ffmpeg")
data = json.load(open(sys.argv[1]))
OUT = sys.argv[2]
TOTAL = float(data["total"]); BEAT = 60.0 / data.get("bpm", 120); BAR = 4 * BEAT
N = int(TOTAL * SR)
rng = np.random.default_rng(11)
cues = data["cues"]
first = lambda ty, d=None: next((c["t"] for c in cues if c["type"] == ty), d)
DIVE, END = first("dive"), first("endstart", TOTAL)
music_cfg = data.get("music") or {}
TR = int(music_cfg.get("transpose", 0))
SECS = sorted(music_cfg.get("sections") or [{"start": 0, "groove": 0.5}], key=lambda s: s["start"])

def bus(): return np.zeros((2, N))
music, drums, fx, send = bus(), bus(), bus(), bus()
def mtof(m): return 440.0 * 2 ** ((m + TR - 69) / 12)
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
def keys(m, d=2.0, vel=1.0):
    t = tt(d); f = mtof(m)
    s = sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t * (1.6 + k * 1.9)) for k, a in [(1, 1), (2, .38), (3, .12), (4, .05)])
    return lp(s * np.minimum(1, t / 0.012), 3200) * vel * 0.33
def pluck(m, d=0.5, vel=1.0):
    t = tt(d); f = mtof(m)
    s = np.sin(2 * np.pi * f * t) + 0.25 * np.sin(4 * np.pi * f * t)
    return lp(s * np.exp(-t * 9) * np.minimum(1, t / 0.004), 2600) * vel * 0.22
def pad(ms, d, bright=1800):
    t = tt(d); s = np.zeros_like(t)
    for m in ms:
        for det in (-0.07, 0.0, 0.06):
            f = mtof(m + det); s += np.sin(2 * np.pi * f * t + rng.random() * 6) + 0.25 * np.sin(4 * np.pi * f * t + rng.random() * 6)
    env = np.minimum(1, t / 0.8) * np.minimum(1, np.maximum(0, d - t) / 0.8)
    return lp(s, bright) * env * 0.085
def strings(ms, d):
    t = tt(d); s = np.zeros_like(t)
    for m in ms:
        for det in (-0.12, -0.04, 0.05, 0.11):
            f = mtof(m + det); ph = 2 * np.pi * np.cumsum(f * (1 + 0.003 * np.sin(2 * np.pi * 5.2 * t + rng.random() * 6))) / SR
            s += np.sign(np.sin(ph)) * 0.5 + np.sin(ph)
    env = np.minimum(1, t / 1.6) * np.minimum(1, np.maximum(0, d - t) / 1.2)
    return lp(s, 1500) * env * 0.035
def bass(m, d):
    t = tt(d); f = mtof(m)
    s = np.sin(2 * np.pi * f * t) + 0.18 * np.sin(4 * np.pi * f * t)
    return s * np.minimum(1, t / 0.02) * np.minimum(1, np.maximum(0, d - t) / 0.12) * np.exp(-t * 0.9) * 0.34
def kick(vel=1.0):
    t = tt(0.4); f = 45 + 55 * np.exp(-t * 22)
    return lp(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9), 900) * vel * 0.55
def brush(vel=1.0):
    t = tt(0.32); n = rng.standard_normal(len(t))
    return bp(n, 2500, 9000) * np.exp(-t * 11) * np.minimum(1, t / 0.03) * vel * 0.07
def scratch(d=0.6, vel=1.0):
    t = tt(d); n = rng.standard_normal(len(t))
    grain = 0.6 + 0.4 * np.abs(np.sin(2 * np.pi * (23 + 9 * rng.random()) * t))
    env = np.minimum(1, t / 0.05) * np.minimum(1, np.maximum(0, d - t) / 0.15)
    return bp(n, 1800, 5200) * grain * env * vel * 0.05
def marimba(m, vel=1.0):
    t = tt(0.9); f = mtof(m)
    s = np.sin(2 * np.pi * f * t) * np.exp(-t * 6) + 0.3 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t * 22)
    return s * np.minimum(1, t / 0.002) * vel * 0.2
def chime(m, vel=1.0):
    t = tt(2.0); f = mtof(m)
    s = sum(a * np.sin(2 * np.pi * f * k * t) * np.exp(-t * dcy) for k, a, dcy in [(1, 1, 2.4), (2.76, .3, 5), (5.4, .1, 8)])
    return s * np.minimum(1, t / 0.003) * vel * 0.14
def air(d, up=True, vel=1.0):
    t = tt(d); n = rng.standard_normal(len(t)); out = np.zeros_like(n); seg = int(0.02 * SR)
    for i in range(0, len(n), seg):
        p = i / len(n); p = p if up else 1 - p; fc = 300 + 2600 * p ** 2
        out[i:i + seg] = bp(n[max(0, i - seg):i + seg], fc * 0.7, fc * 1.5)[-len(n[i:i + seg]):]
    env = np.sin(np.pi * np.clip(t / d, 0, 1)) ** 1.2
    return out * env * vel * 0.12

# ---------- harmony: D major ----------
CH = {"D": [50, 57, 61, 64, 66], "Bm": [47, 54, 57, 61, 62], "G": [43, 50, 54, 57, 62],
      "A": [45, 52, 57, 61, 64], "Em": [40, 47, 50, 54, 55]}
PROGS = {"main": ["D", "Bm", "G", "A"], "warm": ["D", "Bm", "G", "A"], "pensive": ["Em", "A", "Em", "A", "G", "A", "D", "D"]}
def section(t):
    s = SECS[0]
    for x in SECS:
        if x["start"] <= t + 1e-6: s = x
    return s
def chord_name(t):
    if t >= END: return "D"
    s = section(t); h = s.get("harmony") or "main"; p = PROGS.get(h, PROGS["main"])
    k = int((t - s["start"]) // BAR) if h == "pensive" else int(t // BAR)
    return p[k % len(p)]

nbars = int(np.ceil(TOTAL / BAR))
for bar in range(nbars):
    t0 = bar * BAR
    if t0 >= END: break
    sec = section(t0); g = float(sec.get("groove", 0.5)); c = CH[chord_name(t0)]
    put(music, t0, pad([m + 12 for m in c[1:]], BAR + 0.9), 0.8 + 0.4 * g); put(send, t0, pad([m + 12 for m in c[1:]], BAR + 0.9), 0.5)
    vel = 0.42 if g == 0 else 0.34
    for k, m in enumerate(c[1:]): put(music, t0 + 0.025 * k, keys(m + 12, 2.6, vel), 1, -0.25 + 0.12 * k)
    if sec.get("harmony") == "warm": put(music, t0, strings([m + 12 for m in c[1:4]], BAR + 1.2), 1.0); put(send, t0, strings([m + 12 for m in c[1:4]], BAR + 1.2), 0.6)
    if g > 0:
        put(music, t0, bass(c[0], BAR * 0.95), 0.9 + 0.2 * g)
        for b in range(4):
            bt = t0 + b * BEAT
            if b in (0, 2) and g >= 0.5: put(drums, bt, kick(0.7 if b == 0 else 0.5) * g)
            put(drums, bt + BEAT / 2, brush(0.5 + 0.5 * g), 1, 0.3)
            if b == 3 or g >= 0.6:
                put(music, bt, pluck(c[1:][(b + bar) % 4] + 24, 0.6, 0.35 * g), 1, -0.4 + 0.25 * b)

# ---------- event cues ----------
PENT = [74, 76, 78, 81, 83, 86, 88]
pi = di = drop = 0
for c in cues:
    t, ty = c["t"], c["type"]
    top = max(CH[chord_name(t)][1:]) + 24
    if ty == "pen":
        put(fx, t, scratch(0.9, 1.0), 1, 0.2 * ((pi % 3) - 1)); put(music, t + 0.02, keys(PENT[pi % 5], 1.4, 0.3), 1, 0.2); put(send, t, keys(PENT[pi % 5], 1.4, 0.2)); pi += 1
    elif ty == "line": put(fx, t, scratch(0.7, 0.75), 1, -0.15)
    elif ty == "tick": put(fx, t, marimba(79 + 2 * (di % 3), 1.0), 1, 0.1); put(send, t, marimba(79, 0.5)); di += 1
    elif ty == "check": put(fx, t, chime(top, 0.9), 1, 0.2); put(fx, t + 0.12, chime(top + 5, 0.55), 1, -0.2); put(send, t, chime(top, 0.6))
    elif ty == "chime": put(fx, t, chime(top, 0.8), 1, 0.15); put(send, t, chime(top, 0.5))
    elif ty == "pop": put(fx, t, marimba(86, 0.7), 1, 0.2)
    elif ty == "flag": put(fx, t, marimba(81, 0.9)); put(fx, t + 0.1, chime(88, 0.5), 1, 0.3)
    elif ty == "drop":
        put(fx, t, pluck(PENT[drop % 7] + (12 if drop >= 20 else 0) - 12, 0.4, 0.42), 1, -0.5 + (drop % 10) / 9); drop += 1
    elif ty == "shimmer":
        for k in range(10): put(fx, t + k * 0.15, chime(PENT[k % 7] + 12, 0.38), 1, -0.6 + k * 0.13); put(send, t + k * 0.15, chime(PENT[k % 7] + 12, 0.3))
    elif ty in ("swell", "pulse"): put(fx, t - 0.5, air(2.4, True, 0.9 if ty == "swell" else 0.6)); put(send, t - 0.5, air(2.4, True, 0.5))
    elif ty == "dive":
        put(fx, t - 0.4, air(2.6, True, 1.2)); put(send, t, air(2.6, True, 0.6))
        put(fx, t + 2.3, chime(81, 0.6)); put(send, t + 2.3, chime(81, 0.6))
    elif ty == "back": put(fx, t, air(2.4, False, 1.1)); put(send, t, air(2.4, False, 0.5)); put(fx, t + 1.4, marimba(74, 0.8))

# resolved ending chord with a long tail
for k, m in enumerate([38, 50, 57, 61, 64, 66, 69, 74]):
    put(music, END + 0.04 * k, keys(m + (12 if m > 50 else 0), 6.0, 0.55), 1, -0.35 + 0.1 * k); put(send, END, keys(m + 12, 6.0, 0.35))
put(music, END, pad([62, 66, 69, 73, 76], TOTAL - END + 0.5, 1400), 1.0)

# ---------- mix ----------
t_all = np.arange(N) / SR
if DIVE is not None:   # music leans in (dips) inside the dive so the swell and the arrival chime read
    dip = 1 - 0.45 * np.exp(-((t_all - (DIVE + 2.4)) / 1.2) ** 2); music *= dip; drums *= dip
ir_t = tt(2.2); ir = rng.standard_normal((2, len(ir_t))) * np.exp(-ir_t * 2.6)
ir = np.stack([lp(ir[0], 5000), lp(ir[1], 5000)]); ir /= np.sqrt(np.sum(ir ** 2, axis=1, keepdims=True))
rev = np.stack([fftconvolve(send[i], ir[i])[:N] for i in range(2)]) * 0.55
mix = music + drums + fx * 1.1 + rev
mix = np.stack([hp(mix[i], 32, 2) for i in range(2)])
fade_out = np.clip((TOTAL - t_all) / 2.5, 0, 1) ** 1.6
mix *= np.clip(t_all / 0.3, 0, 1) * np.where(t_all > TOTAL - 2.5, fade_out, 1)

def write(x, path):
    y = np.tanh(x * 1.1) / 1.1
    pk = np.max(np.abs(y))
    if pk > 0.96: y *= 0.96 / pk
    wavfile.write(path, SR, (y.T * 32767).astype(np.int16))
def lufs(path):
    r = subprocess.run([FFMPEG, "-hide_banner", "-nostats", "-i", path, "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True)
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", r.stderr)[-1])
os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
g = 1.0
for _ in range(6):
    write(mix * g, OUT); L = lufs(OUT)
    if abs(L - TARGET_LUFS) < 0.2: break
    g *= 10 ** ((TARGET_LUFS - L) / 20)
print(f"{OUT}: integrated loudness {L:.1f} LUFS (gain {g:.3f}), {TOTAL:.1f} s")
sr, y = wavfile.read(OUT); y = y.astype(float) / 32767
def rms(a, b):
    seg = y[int(a * SR):int(b * SR)]; return 20 * np.log10(np.sqrt(np.mean(seg ** 2)) + 1e-9)
bounds = [s["start"] for s in SECS] + [TOTAL]
for i, s in enumerate(SECS):
    a, b = bounds[i], bounds[i + 1]
    if b - a > 0.5: print(f"  {s.get('label', 'sec' + str(i)):9s} {a:5.1f}-{b:5.1f}  groove {s.get('groove', 0.5):.2f}  {rms(a, b):6.1f} dBFS RMS")
print(f"  peak {20*np.log10(np.max(np.abs(y))+1e-12):.2f} dBFS")

#!/usr/bin/env python3
"""Self-test for verify_audio.py: synthesize a six beat track, then break it.

Run: python3 test_verify_audio.py   (needs numpy, scipy, node; ffmpeg for the
loudness cross-check). Exit 0 means every case behaved as expected.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

import numpy as np
from scipy.io import wavfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import verify_audio as va  # noqa: E402

FS = 48000
TIMING = {"hook": 0, "tension": 3, "reveal": 7, "proof1": 10, "proof2": 13,
          "proof3": 16, "payoff": 19, "end": 22, "total": 25}


def synth(shift=None, leak=False, hot_hook=False):
    """A crude six beat track: soft chords in the hook, ticks in the tension,
    a hard gate before the drop, then a kick groove with an impact on every cut."""
    t = np.arange(int(25 * FS)) / FS
    x = np.zeros_like(t)
    rng = np.random.default_rng(1)

    def env(start, dur, decay):
        e = np.zeros_like(t)
        i0, i1 = int(start * FS), int(min(start + dur, 25) * FS)
        e[i0:i1] = np.exp(-(t[i0:i1] - start) / decay)
        return e

    hook_gain = 0.25 if hot_hook else 0.015
    for s in (0, 1, 2):  # one quiet chord per hook line
        for f in (220, 277, 330):
            x += hook_gain * env(s, 1.0, 0.4) * np.sin(2 * np.pi * f * t)
    for s in np.arange(3, 6.75, 0.25):  # tension ticks
        x += 0.15 * env(s, 0.03, 0.006) * rng.standard_normal(len(t))
    cuts = {k: v for k, v in TIMING.items() if k not in ("hook", "total")}
    for k, s in cuts.items():  # impact on each cut
        s2 = s + (shift[1] if shift and shift[0] == k else 0)
        x += 0.4 * env(s2, 0.6, 0.12) * np.sin(2 * np.pi * 50 * t)
        x += 0.12 * env(s2, 0.08, 0.02) * rng.standard_normal(len(t))
    for s in np.arange(7.5, 22, 0.5):  # groove kick + hat, off the cuts
        if any(abs(s - c) < 0.01 for c in cuts.values()):
            continue
        x += 0.35 * env(s, 0.25, 0.06) * np.sin(2 * np.pi * 60 * t)
        x += 0.05 * env(s + 0.25, 0.03, 0.01) * rng.standard_normal(len(t))
    x += 0.15 * env(7, 15, 30) * np.sin(2 * np.pi * 110 * t)  # bass bed
    # hard gate in the last quarter second before the drop
    gate = (t >= 6.75) & (t < 7.0)
    x[gate] = 0
    if leak:
        x[gate] += 0.05 * np.sin(2 * np.pi * 440 * t[gate])
    # Normalize the stereo pair to -14 LUFS (BS.1770 sums channels, so measure
    # it as stereo), with a soft limiter so peaks stay under -1 dBTP.
    for _ in range(4):
        st = np.stack([x, x], axis=1)
        x *= 10 ** ((-14 - va.gated_loudness(va.k_weight(st, FS), FS)) / 20)
        x = 0.6 * np.tanh(x / 0.6)
    x *= 10 ** ((-1.5 - va.true_peak_dbtp(x[:, None])) / 20) if va.true_peak_dbtp(x[:, None]) > -1.5 else 1
    return np.stack([x, x], axis=1).astype(np.float32)


def run(tmp, name, audio, extra=()):
    wav = os.path.join(tmp, name + ".wav")
    wavfile.write(wav, FS, audio)
    rep = os.path.join(tmp, name + ".json")
    code = va.main([wav, "--config", os.path.join(tmp, "config.test.js"),
                    "--json", rep, *extra])
    with open(rep) as f:
        return code, {c["check"]: c["ok"] for c in json.load(f)["checks"]}, wav


def main():
    tmp = tempfile.mkdtemp()
    with open(os.path.join(tmp, "config.test.js"), "w") as f:
        f.write("window.AD = { name: 'test', timing: %s };\n" % json.dumps(TIMING))
    failures = []

    def expect(label, cond):
        print(("ok   " if cond else "FAIL ") + label)
        if not cond:
            failures.append(label)

    code, checks, wav = run(tmp, "good", synth())
    expect("clean track passes every check", code == 0 and all(checks.values()))

    if shutil.which("ffmpeg"):
        r = subprocess.run(["ffmpeg", "-nostats", "-i", wav, "-af", "ebur128",
                            "-f", "null", "-"], capture_output=True, text=True)
        m = re.findall(r"I:\s+(-?[\d.]+) LUFS", r.stderr)
        ours = va.gated_loudness(va.k_weight(va.load_audio(wav)[0], FS), FS)
        expect(f"loudness matches ffmpeg ebur128 within 0.3 LU "
               f"(ours {ours:.2f}, ffmpeg {m[-1] if m else '?'})",
               bool(m) and abs(float(m[-1]) - ours) <= 0.3)

    code, checks, _ = run(tmp, "late", synth(shift=("proof2", 0.12)))
    expect("a hit 120 ms late fails hit timing", code == 1 and not checks["hit timing"])

    code, checks, _ = run(tmp, "leak", synth(leak=True))
    expect("a tone in the pre-drop gate fails silent gap",
           code == 1 and not checks["silent gap"])

    code, checks, _ = run(tmp, "hot", synth(hot_hook=True))
    expect("a hook as loud as the groove fails hook under groove",
           code == 1 and not checks["hook under groove"])

    code, checks, _ = run(tmp, "quiet", synth() * 0.5)
    expect("a track 6 dB under target fails integrated loudness",
           code == 1 and not checks["integrated loudness"])

    code, checks, _ = run(tmp, "short", synth()[: int(23 * FS)])
    expect("a track 2 s short fails duration", code == 1 and not checks["duration"])

    shutil.rmtree(tmp)
    print("\n%d failure(s)" % len(failures))
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())

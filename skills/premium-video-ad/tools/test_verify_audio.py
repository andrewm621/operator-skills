#!/usr/bin/env python3
"""Self-test for verify_audio.py: synthesize tracks, then break them on purpose.

Run: python3 test_verify_audio.py   (needs numpy, scipy, node; ffmpeg for the
delay and loudness cases). Exit 0 means every case behaved as expected.

These tracks are synthetic. The thresholds were also checked against the
shipped engines' example soundtracks (see the docstring in verify_audio.py).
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
TIMING = {"hook": 0, "tension": 3, "reveal": 7, "proof": [10, 13, 16],
          "payoff": 19, "end": 22, "total": 25, "bpm": 120}
CUT_TIMES = [3, 7, 10, 13, 16, 19, 22]


def env(t, start, dur, decay):
    e = np.zeros_like(t)
    i0, i1 = int(start * FS), int(min(start + dur, t[-1]) * FS)
    e[i0:i1] = np.exp(-(t[i0:i1] - start) / decay)
    return e


def master(x):
    """Normalize the stereo pair to -14 LUFS with a soft limiter under -1 dBTP."""
    for _ in range(4):
        st = np.stack([x, x], axis=1)
        x *= 10 ** ((-14 - va.gated_loudness(va.k_weight(st, FS), FS)) / 20)
        x = 0.6 * np.tanh(x / 0.6)
    tp = va.true_peak_dbtp(x[:, None])
    if tp > -1.5:
        x *= 10 ** ((-1.5 - tp) / 20)
    return np.stack([x, x], axis=1).astype(np.float32)


def six_beat(leak=False, hot_hook=False):
    """A crude six beat track: soft hook chords, tension ticks, a hard gate
    before the drop, then a kick groove with an impact on every cut."""
    t = np.arange(int(25 * FS)) / FS
    x = np.zeros_like(t)
    rng = np.random.default_rng(1)
    for s in (0, 1, 2):
        for f in (220, 277, 330):
            x += (0.25 if hot_hook else 0.015) * env(t, s, 1.0, 0.4) * np.sin(2 * np.pi * f * t)
    for s in np.arange(3, 6.75, 0.25):
        x += 0.15 * env(t, s, 0.03, 0.006) * rng.standard_normal(len(t))
    rise = (t >= 5.5) & (t < 6.75)  # riser into the gate, as the engines build it
    x[rise] += 0.2 * ((t[rise] - 5.5) / 1.25) ** 2 * rng.standard_normal(rise.sum())
    for s in CUT_TIMES:
        x += 0.4 * env(t, s, 0.6, 0.12) * np.sin(2 * np.pi * 50 * t)
        x += 0.12 * env(t, s, 0.08, 0.02) * rng.standard_normal(len(t))
    for s in np.arange(7.5, 22, 0.5):
        if any(abs(s - c) < 0.01 for c in CUT_TIMES):
            continue
        x += 0.35 * env(t, s, 0.25, 0.06) * np.sin(2 * np.pi * 60 * t)
        x += 0.05 * env(t, s + 0.25, 0.03, 0.01) * rng.standard_normal(len(t))
    x += 0.15 * env(t, 7, 15, 30) * np.sin(2 * np.pi * 110 * t)
    gate = (t >= 6.75) & (t < 7.0)
    x[gate] = 0
    if leak:
        x[gate] += 0.05 * np.sin(2 * np.pi * 440 * t[gate])
    return master(x)


def explainer():
    """A 30 s explainer: a steady groove plus event sounds at irregular cue
    times (the way a page's cues land). Returns (audio, cues.json dict)."""
    t = np.arange(int(30 * FS)) / FS
    rng = np.random.default_rng(7)
    x = 0.1 * np.sin(2 * np.pi * 110 * t)
    for s in np.arange(0.5, 30, 0.5):  # brush on every beat
        x += 0.08 * env(t, s, 0.05, 0.015) * rng.standard_normal(len(t))
    cue_t = np.sort(rng.uniform(1, 29, 60)).round(3)
    for s in cue_t:
        x += 0.5 * env(t, s, 0.3, 0.05) * np.sin(2 * np.pi * 1320 * t)
    scenes = [{"id": f"s{i}", "start": 6 * i, "end": 6 * (i + 1)} for i in range(5)]
    cues = [{"t": float(s), "kind": "chime"} for s in cue_t]
    cues.append({"t": 14.0, "kind": "rise"})  # a ramp, skipped by default
    return master(x), {"total": 30, "bpm": 120, "scenes": scenes, "cues": cues}


def delay(audio, seconds):
    pad = np.zeros((int(seconds * FS), audio.shape[1]), dtype=audio.dtype)
    return np.vstack([pad, audio])[: len(audio)]


def main():
    tmp = tempfile.mkdtemp()
    cfg = os.path.join(tmp, "config.test.js")
    with open(cfg, "w") as f:
        f.write("window.AD = { name: 'test', timing: %s };\n" % json.dumps(TIMING))
    failures = []

    def expect(label, cond):
        print(("ok   " if cond else "FAIL ") + label)
        if not cond:
            failures.append(label)

    def run(name, audio, *extra):
        wav = os.path.join(tmp, name + ".wav")
        wavfile.write(wav, FS, audio)
        rep = os.path.join(tmp, name + ".json")
        code = va.main([wav, *extra, "--json", rep])
        with open(rep) as f:
            report = json.load(f)
        return code, {c["check"]: c["status"] for c in report["checks"]}, wav, report

    # -- config parsing matches the shipped engine shapes
    starts = dict(va.sections_from_timing(TIMING, 25))
    expect("arrays become proof1..proof3 and bpm/total are not scenes",
           [starts.get(k) for k in ("proof1", "proof2", "proof3")] == [10, 13, 16]
           and "bpm" not in starts and "total" not in starts)
    flow = dict(va.sections_from_timing(
        {"stations": [0, 6, 12, 18, 24], "hold": 4.5, "pullback": [30, 33],
         "headline": 32, "end": 36, "total": 40}, 40))
    expect("continuous-flow timing: stations expand, hold is not a scene",
           flow.get("stations5") == 24 and "hold" not in flow and flow.get("end") == 36)

    # -- six beat, via --config
    good = six_beat()
    code, checks, wav, _ = run("good", good, "--config", cfg)
    expect("clean six beat track has no FAIL", code == 0)

    if shutil.which("ffmpeg"):
        r = subprocess.run(["ffmpeg", "-nostats", "-i", wav, "-af", "ebur128",
                            "-f", "null", "-"], capture_output=True, text=True)
        m = re.findall(r"I:\s+(-?[\d.]+) LUFS", r.stderr)
        ours = va.gated_loudness(va.k_weight(va.load_audio(wav)[0], FS), FS)
        expect(f"loudness matches ffmpeg ebur128 within 0.3 LU "
               f"(ours {ours:.2f}, ffmpeg {m[-1] if m else '?'})",
               bool(m) and abs(float(m[-1]) - ours) <= 0.3)

    code, checks, _, _ = run("muxlate", np.vstack([np.zeros((int(0.15 * FS), 2), np.float32), good]),
                             "--config", cfg)
    expect("a mux 150 ms late fails the silent gap and duration",
           code == 1 and checks["silent gap"] == "FAIL" and checks["duration"] == "FAIL")

    code, checks, _, _ = run("leak", six_beat(leak=True), "--config", cfg)
    expect("a tone in the pre-drop gate fails silent gap",
           code == 1 and checks["silent gap"] == "FAIL")

    code, checks, _, _ = run("hot", six_beat(hot_hook=True), "--config", cfg)
    expect("a hook as loud as the groove fails hook under groove",
           code == 1 and checks["hook under groove"] == "FAIL")

    code, checks, _, _ = run("quiet", good * 0.5, "--config", cfg)
    expect("a track 6 dB under target fails integrated loudness",
           code == 1 and checks["integrated loudness"] == "FAIL")

    code, checks, _, _ = run("short", good[: int(23 * FS)], "--config", cfg)
    expect("a track 2 s short fails duration", code == 1 and checks["duration"] == "FAIL")

    # -- explainer, via --cues
    audio, cues = explainer()
    cj = os.path.join(tmp, "cues.test.json")
    with open(cj, "w") as f:
        json.dump(cues, f)
    code, checks, _, rep = run("ex", audio, "--cues", cj)
    expect(f"clean explainer passes sync (lag {rep['sync']['lag_ms']:+.0f} ms) and skips the ramp",
           code == 0 and checks["sync"] == "PASS" and rep["sync"]["cues_skipped"] == 1)
    expect("no hook or gap checks on an engine without a reveal",
           "hook under groove" not in checks and "silent gap" not in checks)

    for d in (0.1, 0.25):
        code, checks, _, rep = run(f"ex{int(d * 1000)}", delay(audio, d), "--cues", cj)
        expect(f"audio {int(d * 1000)} ms late fails sync (reads {rep['sync']['lag_ms']:+.0f} ms)",
               code == 1 and checks["sync"] == "FAIL")

    stale = dict(cues, cues=[dict(c, t=c["t"] + 0.3) for c in cues["cues"]])
    with open(cj, "w") as f:
        json.dump(stale, f)
    code, checks, _, _ = run("exstale", audio, "--cues", cj)
    expect("a cues file 300 ms off the audio fails sync", code == 1 and checks["sync"] == "FAIL")

    shutil.rmtree(tmp)
    print("\n%d failure(s)" % len(failures))
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())

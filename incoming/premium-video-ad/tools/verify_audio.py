#!/usr/bin/env python3
"""verify_audio.py: check a premium-video-ad soundtrack without listening to it.

We cannot hear the track, so this measures the things the skill promises:

  1. Hit timing   every cut (and any extra event cue) has an audible onset
                  within one frame of where the picture cuts.
  2. Loudness     integrated loudness is near the target (default -14 LUFS),
                  true peak stays under the ceiling, nothing clips.
  3. Sections     loudness per scene, and the hook sits at least 6 dB under
                  the groove.
  4. Silent gaps  the hard gate before the drop really is silent.
  5. Duration     the audio is as long as the cut.

Usage
  verify_audio.py soundtrack.wav --config config.NAME.js
  verify_audio.py final.mp4 --cuts 0,3,7,10,13,16,19,22 --total 25
  verify_audio.py final.mp4 --config config.NAME.js --events cues.json --json report.json

Inputs
  AUDIO       a WAV, or any file ffmpeg can decode (the final MP4 works).
  --config    an engine config that sets window.AD. Section starts are read
              from AD.timing (numbers keyed by scene id, plus `total`).
              Needs node on PATH.
  --cuts      comma-separated cut times in seconds; overrides --config.
  --events    JSON list of extra cue times, either [1.5, 2.0] or
              [{"t": 1.5, "label": "toggle"}]. Checked like cuts.
  --gap A-B   a window that must be silent (repeatable). Default: the last
              quarter second before `reveal`, when the config has one.
  --quiet / --loud
              section ids (comma-separated) or A-B ranges for the
              hook-under-groove check. Default: quiet=hook,
              loud=every section from reveal up to the end card.

Exit code is 0 when every check passes, 1 when any fails, 2 on bad input.
Dependencies: numpy and scipy (already required by soundtrack.py), ffmpeg
for non-WAV input, node for --config.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import shutil
import subprocess
import sys
import tempfile

import numpy as np
from scipy import signal
from scipy.io import wavfile


# ---------------------------------------------------------------- loading

def load_audio(path: str) -> tuple[np.ndarray, int]:
    """Return (samples[n, ch] float64 in -1..1, sample_rate)."""
    tmp = None
    try:
        if not path.lower().endswith(".wav"):
            if not shutil.which("ffmpeg"):
                sys.exit("verify_audio: ffmpeg is needed to read non-WAV input")
            fd, tmp = tempfile.mkstemp(suffix=".wav")
            os.close(fd)
            r = subprocess.run(
                ["ffmpeg", "-v", "error", "-y", "-i", path, "-vn",
                 "-c:a", "pcm_f32le", tmp],
                capture_output=True, text=True)
            if r.returncode != 0:
                sys.exit(f"verify_audio: ffmpeg could not decode {path}:\n{r.stderr}")
            path = tmp
        sr, data = wavfile.read(path)
    finally:
        if tmp and os.path.exists(tmp):
            os.remove(tmp)
    if data.dtype.kind == "i":
        data = data.astype(np.float64) / float(np.iinfo(data.dtype).max)
    elif data.dtype.kind == "u":  # 8-bit WAV
        data = (data.astype(np.float64) - 128.0) / 128.0
    else:
        data = data.astype(np.float64)
    if data.ndim == 1:
        data = data[:, None]
    return data, int(sr)


def read_config_timing(path: str) -> dict:
    """Evaluate an engine config in node and return AD.timing."""
    if not shutil.which("node"):
        sys.exit("verify_audio: node is needed for --config; pass --cuts instead")
    script = (
        "const fs=require('fs');const window={};globalThis.window=window;"
        f"eval(fs.readFileSync({json.dumps(path)},'utf8'));"
        "const ad=window.AD||globalThis.AD;"
        "if(!ad){console.error('config does not set window.AD');process.exit(3)}"
        "process.stdout.write(JSON.stringify(ad.timing||null))"
    )
    r = subprocess.run(["node", "-e", script], capture_output=True, text=True)
    if r.returncode != 0:
        sys.exit(f"verify_audio: could not read {path}:\n{r.stderr}")
    timing = json.loads(r.stdout or "null")
    if not isinstance(timing, dict):
        sys.exit("verify_audio: AD.timing is missing or not an object; pass --cuts")
    return timing


# --------------------------------------------------------------- loudness
# ITU-R BS.1770-4: K-weighting (high shelf + high pass), 400 ms blocks with
# 75% overlap, absolute gate at -70 LUFS, relative gate 10 LU below.

def _biquad_high_shelf(fs, G=4.0, Q=1 / math.sqrt(2), fc=1500.0):
    A = 10 ** (G / 40)
    w0 = 2 * math.pi * fc / fs
    alpha = math.sin(w0) / (2 * Q)
    c, sA = math.cos(w0), math.sqrt(A)
    b = [A * ((A + 1) + (A - 1) * c + 2 * sA * alpha),
         -2 * A * ((A - 1) + (A + 1) * c),
         A * ((A + 1) + (A - 1) * c - 2 * sA * alpha)]
    a = [(A + 1) - (A - 1) * c + 2 * sA * alpha,
         2 * ((A - 1) - (A + 1) * c),
         (A + 1) - (A - 1) * c - 2 * sA * alpha]
    return np.array(b) / a[0], np.array(a) / a[0]


def _biquad_high_pass(fs, Q=0.5, fc=38.0):
    w0 = 2 * math.pi * fc / fs
    alpha = math.sin(w0) / (2 * Q)
    c = math.cos(w0)
    b = [(1 + c) / 2, -(1 + c), (1 + c) / 2]
    a = [1 + alpha, -2 * c, 1 - alpha]
    return np.array(b) / a[0], np.array(a) / a[0]


def k_weight(x: np.ndarray, fs: int) -> np.ndarray:
    b1, a1 = _biquad_high_shelf(fs)
    b2, a2 = _biquad_high_pass(fs)
    return signal.lfilter(b2, a2, signal.lfilter(b1, a1, x, axis=0), axis=0)


def _block_power(kw: np.ndarray, fs: int) -> np.ndarray:
    """Mean-square per 400 ms block (100 ms hop), summed over channels."""
    size, hop = int(0.4 * fs), int(0.1 * fs)
    if len(kw) < size:
        return np.array([np.mean(kw ** 2, axis=0).sum()]) if len(kw) else np.array([])
    sq = kw ** 2
    csum = np.vstack([np.zeros((1, sq.shape[1])), np.cumsum(sq, axis=0)])
    starts = np.arange(0, len(kw) - size + 1, hop)
    return ((csum[starts + size] - csum[starts]) / size).sum(axis=1)


def _lufs(power):
    return -0.691 + 10 * np.log10(np.maximum(power, 1e-20))


def gated_loudness(kw: np.ndarray, fs: int) -> float:
    p = _block_power(kw, fs)
    p = p[_lufs(p) > -70.0]
    if not len(p):
        return float("-inf")
    rel = _lufs(p.mean()) - 10.0
    p = p[_lufs(p) > rel]
    return float(_lufs(p.mean())) if len(p) else float("-inf")


def true_peak_dbtp(x: np.ndarray) -> float:
    up = signal.resample_poly(x, 4, 1, axis=0)
    peak = float(np.max(np.abs(up))) if up.size else 0.0
    return 20 * math.log10(max(peak, 1e-12))


def rms_dbfs(x: np.ndarray) -> float:
    if not x.size:
        return float("-inf")
    return 20 * math.log10(max(float(np.sqrt(np.mean(x ** 2))), 1e-12))


# ----------------------------------------------------------------- onsets

def detect_onsets(mono: np.ndarray, fs: int) -> tuple[np.ndarray, np.ndarray]:
    """Spectral-flux onsets. Returns (times_s, strengths)."""
    n_fft, hop = 1024, max(1, fs // 200)  # ~5 ms hop
    pad = np.concatenate([np.zeros(n_fft), mono, np.zeros(n_fft)])
    _, _, Z = signal.stft(pad, fs=fs, nperseg=n_fft, noverlap=n_fft - hop,
                          boundary=None, padded=False)
    mag = np.log1p(1000 * np.abs(Z))
    flux = np.maximum(np.diff(mag, axis=1), 0).sum(axis=0)
    # Frame k of the diff compares STFT frames k and k+1; frame k+1's window
    # is centred at (k+1)*hop + n_fft/2 in padded samples.
    times = ((np.arange(len(flux)) + 1) * hop + n_fft / 2 - n_fft) / fs
    if not len(flux):
        return np.array([]), np.array([])
    # Adaptive threshold: local median + 1.5 * local MAD over ~0.5 s.
    win = max(3, int(0.5 * fs / hop) | 1)
    med = signal.medfilt(flux, win)
    mad = signal.medfilt(np.abs(flux - med), win)
    floor = 0.02 * flux.max()
    thresh = np.maximum(med + 1.5 * mad, floor)
    peaks, _ = signal.find_peaks(flux, height=thresh,
                                 distance=max(1, int(0.03 * fs / hop)))
    return times[peaks], flux[peaks]


def match_hits(expected, onsets, tol_s, search_s):
    """For each expected time, the nearest onset within search_s."""
    rows = []
    for item in expected:
        t = item["t"]
        near = onsets[np.abs(onsets - t) <= search_s] if len(onsets) else onsets
        if len(near):
            o = float(near[np.argmin(np.abs(near - t))])
            off = o - t
            rows.append({**item, "onset": round(o, 4), "offset_ms": round(off * 1000, 1),
                         "ok": abs(off) <= tol_s})
        else:
            rows.append({**item, "onset": None, "offset_ms": None, "ok": False})
    return rows


# ------------------------------------------------------------------- main

def parse_range(s: str) -> tuple[float, float]:
    a, b = s.split("-", 1)
    return float(a), float(b)


def resolve_sections(spec, sections):
    """Turn 'hook,proof1' or '3-7' into a list of (a, b) ranges."""
    out = []
    for part in [p.strip() for p in spec.split(",") if p.strip()]:
        if part in sections:
            out.append(sections[part])
        else:
            try:
                out.append(parse_range(part))
            except ValueError:
                sys.exit(f"verify_audio: unknown section '{part}'")
    return out


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("audio")
    ap.add_argument("--config")
    ap.add_argument("--cuts", help="comma-separated cut times (s)")
    ap.add_argument("--total", type=float, help="expected duration (s)")
    ap.add_argument("--events", help="JSON file of extra cue times")
    ap.add_argument("--gap", action="append", default=None, help="silent window A-B (s)")
    ap.add_argument("--quiet", help="sections that must sit under --loud")
    ap.add_argument("--loud")
    ap.add_argument("--fps", type=float, default=30.0)
    ap.add_argument("--tol-ms", type=float, help="hit tolerance (default: one frame)")
    ap.add_argument("--search-ms", type=float, default=150.0)
    ap.add_argument("--target-lufs", type=float, default=-14.0)
    ap.add_argument("--lufs-tol", type=float, default=1.0)
    ap.add_argument("--peak-ceiling", type=float, default=-1.0, help="max dBTP")
    ap.add_argument("--gap-db", type=float, default=-50.0, help="max RMS dBFS in a gap")
    ap.add_argument("--hook-gap-db", type=float, default=6.0)
    ap.add_argument("--json", help="write the full report here")
    args = ap.parse_args(argv)

    timing = read_config_timing(args.config) if args.config else {}
    total = args.total if args.total is not None else timing.get("total")
    starts = {k: float(v) for k, v in timing.items()
              if k != "total" and isinstance(v, (int, float))}
    ordered = sorted(starts.items(), key=lambda kv: kv[1])
    sections = {}
    for i, (k, a) in enumerate(ordered):
        b = ordered[i + 1][1] if i + 1 < len(ordered) else (total or a)
        sections[k] = (a, float(b))

    if args.cuts:
        cut_times = [float(c) for c in args.cuts.split(",") if c.strip()]
        cuts = [{"t": t, "label": f"cut@{t:g}"} for t in cut_times]
    else:
        cuts = [{"t": a, "label": k} for k, a in ordered]
    if not cuts:
        print("verify_audio: no cut times; pass --config or --cuts", file=sys.stderr)
        return 2
    # t=0 has no "before" to contrast with; the hook's first chord is checked
    # by the section levels instead.
    cuts = [c for c in cuts if c["t"] > 0.05]

    events = []
    if args.events:
        with open(args.events) as f:
            raw = json.load(f)
        for e in raw:
            events.append(e if isinstance(e, dict) else {"t": float(e)})
        for e in events:
            e["t"] = float(e["t"])
            e.setdefault("label", f"event@{e['t']:g}")

    x, fs = load_audio(args.audio)
    dur = len(x) / fs
    mono = x.mean(axis=1)
    kw = k_weight(x, fs)
    tol = (args.tol_ms / 1000) if args.tol_ms else 1.0 / args.fps
    report = {"file": args.audio, "sample_rate": fs, "channels": x.shape[1],
              "duration_s": round(dur, 3), "checks": []}

    def check(name, ok, detail, **data):
        report["checks"].append({"check": name, "ok": bool(ok), "detail": detail, **data})

    # 1. duration
    if total:
        check("duration", abs(dur - total) <= 0.1,
              f"{dur:.2f}s vs cut {float(total):.2f}s")

    # 2. loudness, peak, clipping
    integ = gated_loudness(kw, fs)
    check("integrated loudness", abs(integ - args.target_lufs) <= args.lufs_tol,
          f"{integ:.1f} LUFS (target {args.target_lufs:g} ±{args.lufs_tol:g})",
          lufs=round(integ, 2))
    tp = true_peak_dbtp(x)
    check("true peak", tp <= args.peak_ceiling,
          f"{tp:.1f} dBTP (ceiling {args.peak_ceiling:g})", dbtp=round(tp, 2))
    clipped = int(np.sum(np.abs(x) >= 0.999))
    check("clipping", clipped == 0, f"{clipped} samples at full scale")

    # 3. sections
    sec_rows = []
    for k, (a, b) in sections.items():
        i0, i1 = int(a * fs), int(min(b, dur) * fs)
        sec_rows.append({"section": k, "start": a, "end": b,
                         "lufs": round(gated_loudness(kw[i0:i1], fs), 1),
                         "rms_dbfs": round(rms_dbfs(mono[i0:i1]), 1)})
    report["sections"] = sec_rows

    quiet_spec = args.quiet or ("hook" if "hook" in sections else None)
    loud_spec = args.loud
    if loud_spec is None and "reveal" in sections:
        r0 = sections["reveal"][0]
        end0 = sections.get("end", (math.inf,))[0]
        loud_spec = ",".join(k for k, (a, _) in sections.items() if r0 <= a < end0)
    if quiet_spec and loud_spec:
        def span_lufs(ranges):
            parts = [kw[int(a * fs):int(min(b, dur) * fs)] for a, b in ranges]
            return gated_loudness(np.vstack(parts), fs) if parts else float("-inf")
        q = span_lufs(resolve_sections(quiet_spec, sections))
        l = span_lufs(resolve_sections(loud_spec, sections))
        check("hook under groove", (l - q) >= args.hook_gap_db,
              f"hook {q:.1f} LUFS, groove {l:.1f} LUFS, gap {l - q:.1f} dB "
              f"(need ≥ {args.hook_gap_db:g})", quiet=quiet_spec, loud=loud_spec)

    # 4. silent gaps
    gaps = [parse_range(g) for g in args.gap] if args.gap else []
    if not args.gap and "reveal" in sections:
        r = sections["reveal"][0]
        gaps = [(r - 0.25 + 0.03, r - 0.01)]  # 30 ms for the gate to close
    for a, b in gaps:
        seg = mono[int(a * fs):int(b * fs)]
        n = max(1, int(0.01 * fs))
        worst = max((rms_dbfs(seg[i:i + n]) for i in range(0, max(1, len(seg) - n + 1), n)),
                    default=float("-inf"))
        check("silent gap", worst <= args.gap_db,
              f"{a:.2f}-{b:.2f}s loudest 10 ms {worst:.1f} dBFS (max {args.gap_db:g})")

    # 5. hits
    onsets, _ = detect_onsets(mono, fs)
    report["onsets"] = [round(float(o), 4) for o in onsets]
    hits = match_hits(cuts + events, onsets, tol, args.search_ms / 1000)
    report["hits"] = hits
    misses = [h for h in hits if not h["ok"]]
    check("hit timing", not misses,
          f"{len(hits) - len(misses)}/{len(hits)} cues within ±{tol * 1000:.0f} ms")

    # ---- print
    w = max([len(r["section"]) for r in sec_rows] + [7])
    print(f"{args.audio}: {dur:.2f}s, {fs} Hz, {x.shape[1]} ch\n")
    if sec_rows:
        print(f"{'section':<{w}}  {'start':>6} {'end':>6} {'LUFS':>7} {'RMS':>7}")
        for r in sec_rows:
            print(f"{r['section']:<{w}}  {r['start']:>6.2f} {r['end']:>6.2f} "
                  f"{r['lufs']:>7.1f} {r['rms_dbfs']:>7.1f}")
        print()
    print(f"{'cue':<{w}}  {'want':>6} {'onset':>7} {'off ms':>7}")
    for h in hits:
        on = f"{h['onset']:.3f}" if h["onset"] is not None else "none"
        off = f"{h['offset_ms']:+.0f}" if h["offset_ms"] is not None else "-"
        mark = "" if h["ok"] else "  <-- MISS"
        print(f"{h['label']:<{w}}  {h['t']:>6.2f} {on:>7} {off:>7}{mark}")
    print()
    for c in report["checks"]:
        print(f"[{'PASS' if c['ok'] else 'FAIL'}] {c['check']}: {c['detail']}")
    ok = all(c["ok"] for c in report["checks"])
    report["ok"] = ok
    print("\nAll checks passed." if ok else "\nSome checks failed.")
    print("Measured, not heard: someone still has to listen for taste.")

    if args.json:
        with open(args.json, "w") as f:
            json.dump(report, f, indent=2)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())

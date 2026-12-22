#!/usr/bin/env python3
"""verify_audio.py: check a premium-video-ad soundtrack without listening to it.

We cannot hear the track, so this measures what the skill promises:

  1. Sync         the audio lines up with the picture. The cue track (every
                  sound event the page exported) is cross-correlated with the
                  audio's onset envelope; the best lag must be within two
                  frames.
  2. Loudness     integrated loudness near the target (default -14 LUFS, BS.1770,
                  matches ffmpeg ebur128), true peak under the ceiling, no clipping.
  3. Hook level   the hook sits at least 6 dB under the groove (ad engines).
  4. Silent gap   the gate before the drop really is silent (ad engines).
  5. Duration     the audio is as long as the cut.

Usage
  verify_audio.py final.mp4 --cues cues.NAME.json        # engines with `render.mjs cues`
  verify_audio.py final.mp4 --config config.NAME.js      # six-beat and timeline
  verify_audio.py final.mp4 --cuts 3,7,10,13 --total 25  # anything else

Inputs
  AUDIO       a WAV, or any file ffmpeg can decode. Check the final MP4.
  --cues      the file `node render.mjs cues <config>` writes: total, scenes
              (or beats) and cues [{t, kind|type}]. The same file soundtrack.py
              reads, so picture and sound are checked against one source.
  --config    an engine config that sets window.AD with AD.timing. Scalars are
              scene starts; arrays (proof: [10, 13, 16]) become proof1..proofN;
              total, bpm and hold are not scene starts. Needs node.
  --cuts      comma-separated cut times in seconds; used as the cue track.
  --skip-kinds  cue kinds left out of sync because they ramp in rather than
              hit (default: rise, swell, riser, whoosh, turn, endfade, end,
              endstart, dive, zoomIn, zoomOut, shimmer, back).
  --gap A-B   a window that must be silent (repeatable). Default: the last
              quarter second before `reveal`, when there is one.
  --quiet / --loud
              section ids (comma-separated) or A-B ranges for the hook check.
              Default, when there is a `reveal`: quiet=hook, loud=every section
              from reveal up to the end card.

What sync can and cannot see (measured on the shipped engines' example tracks)
  - A correctly built track reads about -15 ms (detector bias). Storybook reads
    about -55 ms because its soft piano ticks sit just after a brush on the beat.
  - With --cues it flags an audio offset of about 100 ms (storybook: about
    150 ms), and a cues file that no longer matches the audio when the changed
    part carries enough of the cues to move the whole-track lag.
  - It does not check scenes one by one. On a beat-locked track a scene matches
    almost as well one eighth note over, so per-scene lag false-alarms.
  - With --config or --cuts every cue sits on the beat grid, so sync is held
    under half an eighth note (about 110 ms at 120 BPM) and is advisory only:
    it can WARN but never FAIL, because 7 cuts on a dense groove can lock onto
    the wrong subdivision. On the ad engines the silent gap and duration checks
    catch a shifted mux instead, because the gate moves with the audio.
  - It says nothing about taste.

Exit code is 0 when nothing fails (WARN does not fail), 1 when a check fails,
2 on bad input. Dependencies: numpy and scipy (as soundtrack.py), ffmpeg for
non-WAV input, node for --config.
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

def die(msg: str):
    """Bad input: say why on stderr and exit 2 (1 is reserved for a FAIL)."""
    print(msg, file=sys.stderr)
    sys.exit(2)


def load_audio(path: str) -> tuple[np.ndarray, int]:
    """Return (samples[n, ch] float64 in -1..1, sample_rate)."""
    if not os.path.exists(path):
        die(f"verify_audio: no such file: {path}")
    tmp = None
    try:
        if not path.lower().endswith(".wav"):
            if not shutil.which("ffmpeg"):
                die("verify_audio: ffmpeg is needed to read non-WAV input")
            fd, tmp = tempfile.mkstemp(suffix=".wav")
            os.close(fd)
            r = subprocess.run(
                ["ffmpeg", "-v", "error", "-y", "-i", path, "-vn",
                 "-c:a", "pcm_f32le", tmp],
                capture_output=True, text=True)
            if r.returncode != 0:
                die(f"verify_audio: ffmpeg could not decode {path}:\n{r.stderr}")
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
    """Evaluate an engine config in node and return AD.timing (with AD.bpm
    folded in as timing.bpm when timing has none)."""
    if not shutil.which("node"):
        die("verify_audio: node is needed for --config; pass --cuts instead")
    script = (
        "const fs=require('fs');const window={};globalThis.window=window;"
        f"eval(fs.readFileSync({json.dumps(path)},'utf8'));"
        "const ad=window.AD||globalThis.AD;"
        "if(!ad){console.error('config does not set window.AD');process.exit(3)}"
        "const t=ad.timing;if(t&&typeof t==='object'&&t.bpm==null&&ad.bpm)t.bpm=ad.bpm;"
        "process.stdout.write(JSON.stringify(t||null))"
    )
    r = subprocess.run(["node", "-e", script], capture_output=True, text=True)
    if r.returncode != 0:
        die(f"verify_audio: could not read {path}:\n{r.stderr}")
    timing = json.loads(r.stdout or "null")
    if not isinstance(timing, dict):
        die("verify_audio: AD.timing is missing or not an object; pass --cuts")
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


# ------------------------------------------------------------------- sync

RAMP_KINDS = {"rise", "swell", "riser", "whoosh", "turn", "endfade", "end", "endstart",
              "dive", "zoomIn", "zoomOut", "shimmer", "back"}
MIN_PROMINENCE = 1.3   # best-lag score over the median score; below this, inconclusive


def onset_envelope(mono: np.ndarray, fs: int) -> tuple[np.ndarray, np.ndarray]:
    """Spectral flux, normalized by its running median so loud sections don't
    outvote quiet ones. Returns (times_s, envelope) at a ~5 ms hop."""
    n_fft, hop = 1024, max(1, fs // 200)
    pad = np.concatenate([np.zeros(n_fft), mono, np.zeros(n_fft)])
    _, _, Z = signal.stft(pad, fs=fs, nperseg=n_fft, noverlap=n_fft - hop,
                          boundary=None, padded=False)
    flux = np.maximum(np.diff(np.log1p(1000 * np.abs(Z)), axis=1), 0).sum(axis=0)
    times = ((np.arange(len(flux)) + 1) * hop + n_fft / 2 - n_fft) / fs
    win = 2 * int(0.125 * fs / hop) + 1          # ~0.25 s running median
    return times, flux / (signal.medfilt(flux, win) + 1e-9)


def best_lag(times, env, cues, search_s):
    """Lag (s) that best lines the cue times up with the envelope, plus the
    peak's prominence. Positive lag = the audio is late."""
    hop = times[1] - times[0]
    lags = np.arange(-search_s, search_s + hop / 2, hop)
    cues = np.asarray(cues, dtype=float)
    scores = np.empty(len(lags))
    for k, L in enumerate(lags):
        idx = np.searchsorted(times, cues + L)
        idx = idx[(idx > 2) & (idx < len(env) - 3)]
        scores[k] = np.mean([env[i - 2:i + 3].max() for i in idx]) if len(idx) else 0.0
    b = int(np.argmax(scores))
    med = float(np.median(scores)) or 1e-9
    return float(lags[b]), float(scores[b] / med)


# ------------------------------------------------------------------- input

NOT_STARTS = {"total", "bpm", "hold", "mode", "fps", "start"}


def sections_from_timing(timing: dict, total):
    """AD.timing -> ordered [(id, start)]; arrays become id1..idN."""
    starts = []
    for k, v in timing.items():
        if k in NOT_STARTS:
            continue
        if isinstance(v, (int, float)) and not isinstance(v, bool):
            starts.append((k, float(v)))
        elif isinstance(v, list) and all(isinstance(n, (int, float)) for n in v):
            starts += [(f"{k}{i + 1}", float(n)) for i, n in enumerate(v)]
    return sorted(starts, key=lambda kv: kv[1])


def to_ranges(starts, total):
    out = {}
    for i, (k, a) in enumerate(starts):
        b = starts[i + 1][1] if i + 1 < len(starts) else (total if total else a)
        out[k] = (a, float(b))
    return out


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
                die(f"verify_audio: unknown section '{part}'")
    return out


# -------------------------------------------------------------------- main

def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="Check a premium-video-ad soundtrack by measurement.")
    ap.add_argument("audio")
    src = ap.add_mutually_exclusive_group()
    src.add_argument("--cues", help="cues.<name>.json from `node render.mjs cues`")
    src.add_argument("--config", help="engine config with AD.timing (six-beat, timeline)")
    src.add_argument("--cuts", help="comma-separated cut times (s)")
    ap.add_argument("--total", type=float, help="expected duration (s)")
    ap.add_argument("--skip-kinds", help="comma-separated cue kinds left out of sync")
    ap.add_argument("--gap", action="append", default=None, help="silent window A-B (s)")
    ap.add_argument("--quiet", help="sections that must sit under --loud")
    ap.add_argument("--loud")
    ap.add_argument("--fps", type=float, default=30.0)
    ap.add_argument("--sync-tol-ms", type=float, help="max lag (default: two frames)")
    ap.add_argument("--search-ms", type=float, default=300.0, help="lag search range")
    ap.add_argument("--target-lufs", type=float, default=-14.0)
    ap.add_argument("--lufs-tol", type=float, default=1.0)
    ap.add_argument("--peak-ceiling", type=float, default=-1.0, help="max dBTP")
    ap.add_argument("--gap-db", type=float, default=-50.0, help="max RMS dBFS in a gap")
    ap.add_argument("--hook-gap-db", type=float, default=6.0)
    ap.add_argument("--json", help="write the full report here")
    args = ap.parse_args(argv)

    # ---- what the picture says
    total = args.total
    sections, cues, bpm = {}, [], 120.0
    skip = set(args.skip_kinds.split(",")) if args.skip_kinds is not None else RAMP_KINDS
    if args.cues:
        with open(args.cues) as f:
            data = json.load(f)
        total = total or data.get("total")
        scenes = data.get("scenes") or data.get("beats") or []
        sections = {s["id"]: (float(s["start"]), float(s["end"])) for s in scenes
                    if "start" in s and "end" in s}
        cues = [{"t": float(c["t"]), "kind": c.get("kind") or c.get("type") or "?"}
                for c in data.get("cues", [])]
        if not sections and isinstance(data.get("timing"), dict):
            sections = to_ranges(sections_from_timing(data["timing"], total), total)
    elif args.config:
        timing = read_config_timing(args.config)
        total = total or timing.get("total")
        bpm = float(timing.get("bpm") or bpm)
        starts = sections_from_timing(timing, total)
        sections = to_ranges(starts, total)
        cues = [{"t": a, "kind": "cut"} for _, a in starts if a > 0.05]
    elif args.cuts:
        cues = [{"t": float(c), "kind": "cut"} for c in args.cuts.split(",") if c.strip()]
    sync_cues = [c for c in cues if c["kind"] not in skip]
    if not sync_cues:
        print("verify_audio: no cues to sync against; pass --cues, --config or --cuts",
              file=sys.stderr)
        return 2

    # ---- what the audio says
    x, fs = load_audio(args.audio)
    dur = len(x) / fs
    mono = x.mean(axis=1)
    kw = k_weight(x, fs)
    tol = (args.sync_tol_ms / 1000) if args.sync_tol_ms else 2.0 / args.fps
    report = {"file": args.audio, "sample_rate": fs, "channels": x.shape[1],
              "duration_s": round(dur, 3), "checks": []}

    def check(name, status, detail, **data):
        report["checks"].append({"check": name, "status": status, "detail": detail, **data})

    def ok(cond):
        return "PASS" if cond else "FAIL"

    # 1. duration
    if total:
        check("duration", ok(abs(dur - float(total)) <= 0.1),
              f"{dur:.2f}s vs cut {float(total):.2f}s")

    # 2. loudness, peak, clipping
    integ = gated_loudness(kw, fs)
    check("integrated loudness", ok(abs(integ - args.target_lufs) <= args.lufs_tol),
          f"{integ:.1f} LUFS (target {args.target_lufs:g} ±{args.lufs_tol:g})",
          lufs=round(integ, 2))
    tp = true_peak_dbtp(x)
    check("true peak", ok(tp <= args.peak_ceiling),
          f"{tp:.1f} dBTP (ceiling {args.peak_ceiling:g})", dbtp=round(tp, 2))
    clipped = int(np.sum(np.abs(x) >= 0.999))
    check("clipping", ok(clipped == 0), f"{clipped} samples at full scale")

    # 3. sync, whole track and per scene
    times, env = onset_envelope(mono, fs)
    ts = [c["t"] for c in sync_cues]
    search = args.search_ms / 1000
    cut_only = all(c["kind"] == "cut" for c in sync_cues)
    if cut_only:  # every cue is on the grid: stay under half an eighth note
        search = min(search, 0.45 * (60.0 / bpm) / 2)
    lag, prom = best_lag(times, env, ts, search)
    report["sync"] = {"lag_ms": round(lag * 1000, 1), "prominence": round(prom, 2),
                      "cues_used": len(ts), "cues_skipped": len(cues) - len(ts),
                      "search_ms": round(search * 1000)}
    detail = (f"audio {'late' if lag > 0 else 'early'} by {abs(lag) * 1000:.0f} ms "
              f"over {len(ts)} cues (allowed ±{tol * 1000:.0f} ms, peak x{prom:.1f})")
    if prom < MIN_PROMINENCE:
        check("sync", "WARN", detail + ": no clear alignment, inconclusive")
    elif cut_only:
        check("sync", "PASS" if abs(lag) <= tol else "WARN",
              detail + " (cut times only: advisory; trust the gap and duration checks)",
              lag_ms=round(lag * 1000, 1))
    else:
        check("sync", ok(abs(lag) <= tol), detail, lag_ms=round(lag * 1000, 1))

    scene_rows = []
    for sid, (a, b) in sections.items():
        i0, i1 = int(a * fs), int(min(b, dur) * fs)
        scene_rows.append({"section": sid, "start": a, "end": b,
                           "cues": sum(1 for t in ts if a <= t < b),
                           "lufs": round(gated_loudness(kw[i0:i1], fs), 1),
                           "rms_dbfs": round(rms_dbfs(mono[i0:i1]), 1)})
    report["sections"] = scene_rows

    # 4. hook under groove
    quiet_spec, loud_spec = args.quiet, args.loud
    if "reveal" in sections:
        quiet_spec = quiet_spec or ("hook" if "hook" in sections else None)
        if loud_spec is None:
            r0 = sections["reveal"][0]
            end0 = sections.get("end", (math.inf,))[0]
            loud_spec = ",".join(k for k, (a, _) in sections.items() if r0 <= a < end0)
    if quiet_spec and loud_spec:
        def span_lufs(ranges):
            parts = [kw[int(a * fs):int(min(b, dur) * fs)] for a, b in ranges]
            return gated_loudness(np.vstack(parts), fs) if parts else float("-inf")
        q = span_lufs(resolve_sections(quiet_spec, sections))
        l = span_lufs(resolve_sections(loud_spec, sections))
        check("hook under groove", ok((l - q) >= args.hook_gap_db),
              f"hook {q:.1f} LUFS, groove {l:.1f} LUFS, gap {l - q:.2f} dB "
              f"(need ≥ {args.hook_gap_db:g})", quiet=quiet_spec, loud=loud_spec)

    # 5. silent gaps
    gaps = [parse_range(g) for g in args.gap] if args.gap else []
    if not args.gap and "reveal" in sections:
        r = sections["reveal"][0]
        gaps = [(r - 0.25 + 0.03, r - 0.01)]  # 30 ms for the gate to close
    for a, b in gaps:
        seg = mono[int(a * fs):int(b * fs)]
        n = max(1, int(0.01 * fs))
        worst = max((rms_dbfs(seg[i:i + n]) for i in range(0, max(1, len(seg) - n + 1), n)),
                    default=float("-inf"))
        check("silent gap", ok(worst <= args.gap_db),
              f"{a:.2f}-{b:.2f}s loudest 10 ms {worst:.1f} dBFS (max {args.gap_db:g})")

    # ---- print
    print(f"{args.audio}: {dur:.2f}s, {fs} Hz, {x.shape[1]} ch\n")
    if scene_rows:
        w = max([len(r["section"]) for r in scene_rows] + [7])
        print(f"{'section':<{w}}  {'start':>6} {'end':>6} {'LUFS':>6} {'RMS':>6} {'cues':>5}")
        for r in scene_rows:
            print(f"{r['section']:<{w}}  {r['start']:>6.2f} {r['end']:>6.2f} {r['lufs']:>6.1f} "
                  f"{r['rms_dbfs']:>6.1f} {r['cues']:>5}")
        print()
    for c in report["checks"]:
        print(f"[{c['status']}] {c['check']}: {c['detail']}")
    failed = any(c["status"] == "FAIL" for c in report["checks"])
    report["ok"] = not failed
    print("\nSome checks failed." if failed else "\nNo checks failed.")
    print("Measured, not heard: someone still has to listen for taste.")
    if args.json:
        with open(args.json, "w") as f:
            json.dump(report, f, indent=2)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())

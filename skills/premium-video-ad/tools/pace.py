#!/usr/bin/env python3
"""Pacing check for on-screen explainer copy (no voice-over).

Rules (see references/explainer-playbook.md):
  read-aloud-twice: each line stays on screen >= 2 * ALOUD s per word (min MIN_ON s)
  calm stacking:    the next line waits until the previous one could be read once silently
                    (SILENT s per word, min MIN_GAP s)
Lines on one scene stack (they stay up until the scene ends).

Input: a JSON file mapping scene ids to lists of lines, in order, e.g.
  {"cover": ["One idea, twelve weeks"],
   "why":   ["Software used to take a team and months.", "Now, with AI, it takes one founder weeks."]}
Optionally give a scene a fixed length: {"why": {"lines": [...], "seconds": 9}}.

Usage:
  python3 pace.py copy.json            # needed seconds per scene, snapped to the beat grid
  python3 pace.py copy.json --aloud 0.4 # slower readers
A fail under ~0.4 s is a judgment call: hand-tuned schedules can shave gaps after very short lines.
Exit code 1 if any scene with a fixed length fails.
"""
import argparse, json, math, sys

ap = argparse.ArgumentParser()
ap.add_argument("copy")
ap.add_argument("--aloud", type=float, default=0.35, help="read-aloud s/word (0.35 ~ 170 wpm)")
ap.add_argument("--silent", type=float, default=0.3, help="silent read, s/word (default 0.3)")
ap.add_argument("--min-on", type=float, default=2.0, help="min seconds a line is on screen")
ap.add_argument("--min-gap", type=float, default=1.5, help="min seconds between line starts")
ap.add_argument("--lead", type=float, default=0.3, help="first line appears this long after scene start")
ap.add_argument("--tail", type=float, default=0.2, help="exit time before the next scene (0 on the last)")
ap.add_argument("--beat", type=float, default=0.5, help="snap scene lengths up to this grid (120 BPM = 0.5)")
a = ap.parse_args()

ALOUD = a.aloud
q = lambda t: round(t * 4) / 4  # line starts land on quarter beats
words = lambda s: len([w for w in s.replace(":", " ").split() if w.strip()])
snap = lambda t: math.ceil(t / a.beat - 1e-9) * a.beat

data = json.load(open(a.copy))
scenes = list(data.items())
total, fails = 0.0, 0
print(f"{'scene':10} {'words':18} {'needs':>6} {'snapped':>8} {'given':>6}")
for i, (sid, v) in enumerate(scenes):
    lines = v["lines"] if isinstance(v, dict) else v
    given = v.get("seconds") if isinstance(v, dict) else None
    ws = [words(l) for l in lines]
    t, prev, end = a.lead, None, 0.0
    for w in ws:
        if prev is not None:
            t += max(a.min_gap, a.silent * prev)
        end = max(end, q(t) + max(a.min_on, 2 * ALOUD * w))
        prev = w
    last = i == len(scenes) - 1
    need = end + (0 if last else a.tail)
    s = snap(need)
    total += given if given else s
    flag = ""
    if given is not None and given + 1e-9 < need:
        flag, fails = f"  FAIL by {need - given:.2f}s", fails + 1
    print(f"{sid:10} {str(ws):18} {need:6.2f} {s:8.1f} {given if given else '':>6}{flag}")
print(f"\ntotal runtime: {total:.1f} s  ({fails} failing scene{'s' if fails != 1 else ''})")
sys.exit(1 if fails else 0)

# Step 7 patch: verify the soundtrack by measurement

Apply to `skills/premium-video-ad/SKILL.md` once the Mac copy of the skill is committed.

1. Move `tools/verify_audio.py` and `tools/test_verify_audio.py` into `skills/premium-video-ad/tools/`.
2. In Step 7, replace these two bullets:

   > - Keep the hook at least 6 dB under the groove. Print RMS per section and confirm the gap is silent.

   and the closing line:

   > You cannot hear the result. Say that it was checked by levels, waveform and timing, and ask the user to listen.

   with the block below.

3. In the explainer playbook, point lesson 5 ("Nobody can hear the audio") at this check, so the handoff quotes the report instead of only saying "please listen".

---

### Verify the soundtrack

You cannot hear the track, so measure it. Run the verifier on the final MP4, not only the WAV, because the mux is where drift creeps in:

```bash
python3 tools/verify_audio.py final.mp4 --config config.NAME.js --events cues.json --json audio-report.json
```

It checks five things and exits 1 if any fails:

| Check | Passes when |
|---|---|
| Hit timing | Every cut, and every cue in `cues.json`, has an onset within one frame (33 ms at 30 fps) |
| Loudness | Integrated loudness is -14 LUFS ±1 (BS.1770, matches ffmpeg ebur128), true peak is at most -1 dBTP, and no samples clip |
| Hook under groove | The hook is at least 6 dB under the reveal-to-payoff sections |
| Silent gap | The quarter second before the drop is under -50 dBFS |
| Duration | The audio matches `timing.total` within 0.1 s |

- The cut times come from `AD.timing`. For the continuous shot and the explainer engines, pass `--cuts` with the camera landing or scene times, and `--quiet` / `--loud` as section names or `A-B` second ranges.
- Write `cues.json` from the same list soundtrack.py uses to place event sounds (typing ticks, toggles, chimes), as `[{"t": 10.5, "label": "toggle"}]`. Then the picture and the sound are checked against one source.
- On a miss, fix the soundtrack or the config, not the tolerance. A consistent offset of a few milliseconds is the detector, not the track.
- Run `python3 tools/test_verify_audio.py` after changing the verifier. It synthesizes a six beat track and breaks it five ways.

In the handoff, paste the PASS/FAIL lines. Then say plainly that the audio was measured, not heard, and that the user should listen once for taste before sending it.

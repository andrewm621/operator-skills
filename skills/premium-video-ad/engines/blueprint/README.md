# Blueprint engine

A 40 s walkthrough for a product that plans before it builds (here, an AI site builder). Dark navy blueprint grid, one drawing sheet, no hard cuts. 1920x1080 and 1080x1920, 30 fps, 120 BPM, pure function of time (`window.seek(t)`).

The story: a hook, a glass prompt types the brief and folds into an architect's title block (project, sheet, status). The wireframe draws itself in pen strokes, one part per beat, and annotations land with leader lines back to the parts they describe (name, pages, palette, type, main action). On the drop a glowing scan line sweeps across and turns the plan into the finished thing exactly over its own wireframe, while a file list ticks off. A redline circles one element for an edit, a "LIVE" stamp slams onto the sheet, then "Planned. Built. Live." and the end card.

## Files
- `config.example.js`: brand tokens, timing, copy, annotations, file list, title block states, the invented example site.
- `index.html`: the stage. Exposes `window.seek(t)`, `window.SCENES`, `window.TOTAL`, `window.CUES`, `window.ready`.
- `render.mjs`: `frames`, `video`, `join`, `cues`, `sheet`, all with `--c <name>`.
- `soundtrack.py cues.<name>.json <name>.wav`: synthesized scratch track with extra voices for pencil scratches, the scan and the stamp.

## Setup and render
Same as the sentence-to-site engine:
```
Outputs are named per config: `cues.<name>.json`, `<name>.wav`, `segments-<name>[-v]/` and `<name>-blueprint[-v].mp4`. `join` concatenates only segments 0 to n-1 of that config, so a second config or a shorter cut never picks up old clips. A missing config or a boot error stops the render with a non-zero exit instead of hanging. Set `CHROME`, `FFMPEG` and `FFPROBE` on machines with other paths.

npm i playwright-core @fontsource-variable/bricolage-grotesque @fontsource-variable/figtree
python3 -m venv .venv && .venv/bin/pip install numpy scipy
node render.mjs cues && .venv/bin/python soundtrack.py cues.example.json example.wav   # audio first: video muxes it
node render.mjs video --jobs 4
node render.mjs video --c example:v --jobs 4   # 9:16 relayout, same WAV
```

## How the plan matches the build
At boot the page lays out the finished example site, measures every part (nav, logo, headline lines, sub, buttons, image, cards, footer) and draws the blueprint from those boxes. Change the site in the config and the plan follows. The wireframe layer is clipped away behind the scan line (`clip-path` inset from the left), so the plan never shows through the finished site. The edit redline lives on its own SVG layer above the site.

## Beat grid (default config)
Hook 0, describe 4 (typing 4.3, send 8.0), plan 8.5 (strokes 9.0 to 11.5, notes 12.0 to 14.0, silence 15.25), drop and scan 15.5 to 19.5, ready 20.0, edit 22 (send 25.5, redline 25.5, change 26.0), publish 28 (press 29.0, address 29.5, stamp 30.0, checks 30.5 / 31.0), payoff 32.5 (words 33.5 / 34.0 / 34.5), end 36, out 40. A licensed track should be 120 BPM (±2) with its drop on 15.5.

## Vertical
`:v` on the config name. There is no room for the side column in 9:16, so the notes attach directly to the parts they describe, the title block becomes a strip above the sheet, and files, captions and publish badges share a band under it (y 1336 to 1500). The dimension line is hidden.

## Delivery note
The fine grid makes this engine's 1080p H.264 files large (about 35 MB for 40 s at CRF 16). Some chat and phone viewers cap uploads at 30 MB; send a CRF 20 to 23 copy there.

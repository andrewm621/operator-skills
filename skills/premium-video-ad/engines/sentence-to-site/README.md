# Sentence to site engine

A 40 s walkthrough for a product that turns a short description into a finished thing (here, an AI site builder making a small business website). 1920x1080 and 1080x1920, 30 fps, 120 BPM. Everything on screen is a pure function of time (`window.seek(t)`), so any frame or 5 s segment can be re-rendered alone.

The story: a hook, then one sentence types in huge type and its key words get tagged ("plumbing → your services"). On the drop the sentence shrinks to a line at the top, a browser rises, and the tagged words fly out of the sentence into the site as it builds. A chat edit changes one button, publishing swaps the address to a real domain with badges, then a payoff line and an end card. A four-step tracker (Describe, Build, Edit, Publish) runs top right.

## Files
- `config.example.js`: brand tokens, timing, every line of copy, the invented example site, tags and flight targets, event times. Copy it to `config.<name>.js` for a new skin.
- `index.html`: the stage. Exposes `window.seek(t)`, `window.SCENES`, `window.TOTAL`, `window.CUES`, `window.ready`.
- `render.mjs`: `cues`, `frames <t...> [--out dir]`, `video [segNN ...] [--jobs 4] [--wav file]`, `join`, `sheet`, all with `--c <name>[:v]`.
- `soundtrack.py cues.<name>.json <name>.wav`: synthesized scratch track locked to the cues, about -14 LUFS.

## Setup and render
```
npm i playwright-core @fontsource-variable/bricolage-grotesque @fontsource-variable/figtree
python3 -m venv .venv && .venv/bin/pip install numpy scipy
node render.mjs cues && .venv/bin/python soundtrack.py cues.example.json example.wav   # audio first: video muxes it
node render.mjs video --jobs 4          # 16:9, about 20 s on a recent Mac
node render.mjs video --c example:v --jobs 4   # 9:16 relayout, same WAV
node render.mjs sheet                   # contact sheet from the finished MP4
```
Outputs are named per config: `cues.<name>.json`, `<name>.wav`, `segments-<name>[-v]/` and `<name>-sentence-to-site[-v].mp4`. `join` concatenates only segments 0 to n-1 of that config, so a second config or a shorter cut never picks up old clips. A missing config or a boot error stops the render with a non-zero exit instead of hanging. Set `CHROME`, `FFMPEG` and `FFPROBE` on machines with other paths.

Fonts are Bricolage Grotesque and Figtree from npm; edit the two `@font-face` lines for another brand.

## How it works
- The flying word chips read both rectangles with `getBoundingClientRect()` every frame (source word in the ghost line, target in the site), so they land correctly whatever the browser's current pose.
- The example site is plain HTML inside the browser frame. In 9:16 it switches to a phone layout and a small loop picks the scale that fits the frame height.
- The chat edit morphs one button between two measured widths; the URL swap and badges are timed off `publish` in the config.

## Beat grid (default config)
Hook 0, describe 4 (typing 4.3, tags 8.0 / 8.5 / 9.0, button 9.5, silence 9.75), drop and build 10 (parts land 11.0 to 15.5, chips land 11.5 / 12.5 / 14.5), ready 16.5, edit 18 (send 22.0, button change 22.5), publish 25 (press 26.0, address 27.0, badges 27.5 / 28.0 / 28.5), payoff 31 (headline 32.0), end 35, out 40. A licensed track should be 120 BPM (±2) with its drop on 10.0.

## Vertical
`:v` on the config name. Reels safe zone kept: y 250 to 1500, clear of the right 140 px. The tracker sits beside the logo, tags stack under the sentence, the chat rises from the bottom over the lower half of the site so the edited button stays visible. Vertical segments go to `segments-v/`.

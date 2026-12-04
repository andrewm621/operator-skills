# Living diagram engine

A 60 to 100 second motion explainer drawn as one ink diagram on paper: nodes and labelled connectors draw themselves, a caption band carries the story, the camera dives into one node to unfold a nested path of checkpoints, pulls back to an overview (a month timeline that fills with dots, a goal ripple, stats), pays off the narrator node with a "my part" spoke beat, and lands on an end card. No app UI, no cursors, no voice-over. It is Direction A from `references/explainer-playbook.md`, turned into a config-driven engine. Use it when the question is "who does what, and what happens to one person inside it" across a few organizations.

Everything content-specific lives in one config file per video. The engine keeps the grammar: corner ticks then an outline stroke then a fill wash then the name rising word by word; italic gold labels on connectors; teal for done, gold for the program and the example person; one log-scale dive and one pull-back.

## Files

| File | What it does |
|---|---|
| `canvas.html` | The engine. Loads `config.<name>.js` from `?c=<name>`; `&f=v` switches to the 9:16 layout. Exposes a pure `window.seek(t)`, `window.SCENES`, `window.TOTAL`, `window.ready`, `window.CUES`, plus `window.PACE()` and `window.CHECK()` for QA. |
| `render.mjs` | Frames, per-scene video (parallel), cue sheet, pacing export, automated check for orphans, cut text, overlaps and the 9:16 safe zone. |
| `soundtrack.py` | Calm explainer score generated from the cue sheet, looped to -14 LUFS. |
| `config.example.js` | A complete, invented example ("Open Lots", a neighborhood garden program). Copy it. |

## Run it

Step 0 from `SKILL.md` (copy this folder, `npm i playwright-core @fontsource-variable/fraunces @fontsource-variable/inter`, a venv with `numpy scipy`), then:

```bash
node render.mjs pace example                                                       # -> pace.example.json
python3 <skill>/tools/pace.py pace.example.json                                    # copy passes read-aloud-twice?
node render.mjs frames example frames 3 12 20 35 56 69 81 96                       # style frames, 16:9
node render.mjs frames example:v frames-v 3 12 20 35 56 69 81 96                   # same, 9:16
node render.mjs check example && node render.mjs check example:v                   # orphans, cut text and node boxes, overlaps, 9:16 safe zone
node render.mjs cues example                                                       # cues.example.json (audio before video, which muxes it)
.venv/bin/python soundtrack.py cues.example.json out/example.wav
node render.mjs video example out/example-16x9.mp4 --wav out/example.wav --jobs 4
node render.mjs video example:v out/example-9x16.mp4 --wav out/example.wav --jobs 4
node render.mjs scenes example                                                     # scene ids and times
node render.mjs video example out/example-16x9.mp4 path --wav out/example.wav    # re-render one scene, re-concat
```

- Frames and video are encoded as TV-range `yuv420p` BT.709 (Chrome screenshots are full range). Scene parts land in `out/parts-<config>[-v]/`; delete them after delivery.
- The same WAV serves both formats: the 9:16 layout keeps every time.
- `CHROME` and `FFMPEG` environment variables override the binary paths.
- Expect roughly 7 to 9 minutes per 95 s format with `--jobs 4` on a recent Mac. Run it in the background.

## Time model

All element times in the config are **story time**. Captions map story time to **video time** through a monotone cubic time-warp, so captions can be re-timed without touching any animation: the animation stretches smoothly between caption starts and nothing jumps.

A time value is either a number (story seconds) or a reference: `"@<captionId>"`, `"@<captionId>+0.4"`, `"@end"`, `"@dive"`, `"@back"`. References keep elements attached to their line when copy changes.

- `timing.mode: "fixed"`: each caption has `at` (story) and optionally `v` (video start; defaults to `at`). `total` is the video length.
- `timing.mode: "auto"`: captions need only text. Each caption page gets the time the read-aloud-twice rule needs (0.35 s per word read aloud, twice; at least 2 s on screen; the next stacked line waits for a silent read), snapped to the beat. Story time equals video time unless captions also carry `at`. The end card hold is sized the same way. `node render.mjs pace` exports exactly these slots for `tools/pace.py`.

## Config schema

`window.AD = { ... }`. Every key except `captions` and `nodes` is optional.

| Key | Fields |
|---|---|
| `name`, `bpm` | Name (informational); tempo for the beat grid and soundtrack (default 120). |
| `total`, `storyTotal` | Fixed mode only: video length; story length at the end (defaults to the end card's story start plus the end card's hold). |
| `timing` | `mode` (`fixed`/`auto`), `start` (first caption, default 0.5), `aloud` 0.35, `silent` 0.3, `minOn` 2, `minGap` 1.5, `lead` 0.3, `tail` 0.2 (the pace.py rule). |
| `palette` | CSS colors: `paper`, `paperDeep`, `card`, `ink`, `ink2`, `ink3`, `gold`, `goldText`, `onGold`, `teal`, `tealSoft`. `oklch()` works. |
| `fonts` | `display` (default Fraunces), `body` (default Inter), `faces: [{family, src, weight, style}]` for other fontsource files. |
| `captions` | `mode`: `swap` (one line at a time) or `stack` (lines build a paragraph; older lines dim to 60%; a line with `page: true` starts a new paragraph). `lines: [{id, text, at, v, page, scene, focus}]`. `[brackets]` mark the gold highlight. `scene` starts a named render scene. `focus` (node or item ids) tells the auto camera what to frame. |
| `nodes[]` | `id`, `style` (`card`, `gold`, `circle`, `ring`), `x`, `y` (world px), `w`, `h` (cards), `r` (circle, ring), `title`, `sub`, `mark` (circle: the big italic word, e.g. "we"), `at` (draw), `titleAt`, `subAt`, `tag` (`"text"` or `{text, at, x, y, dx, dy, width}`). Ring only: `highlight` (index of the gold dot, the dive target), `dots` (`[[dx,dy],...]` at r 124), `dotR`, `haloAt`. |
| `edges[]` | `from`, `to`, `label`, `at`, `dur`. Auto geometry: side to side with a slight bow (`bow`, default 18; 0 = straight), top to bottom straight; `gap`, `labelDx`. Overrides: `d` (SVG path) and `labelPos: {x, y, width, align: "c"|"l"}`. |
| `compare` | Optional "why now" before/after beat: `at`, `dimAt` (earlier rows dim to 45%), `clearAt`, `layout` (`rows` for 16:9, `columns` for 9:16), `x`, `y`, `gap`, `rows: [{label, people (1 = one gold dot, more = a wired team), peopleLabel, tool, arrow, arrowLen, arrowAt, arrowDur, result, resultGold, resultAt, at}]`. |
| `dive` | `node` (zoom into its highlighted dot, or its centre), `at: [start, end]`, `back: [start, end]`, `depth` (default 8x), `legend: {kicker, name, desc, at, until}` (top-left HUD while inside). |
| `path` | The nested world. `shape`: `wave` (`x0`, `x1`, `y`, `amp`), `switchback` (`xl`, `xr`, `y0`, `pitch`, `radius`, `sweeps`, rounded up to even), or a raw `d`. `weeks`, `at`, `dur`, `start: {title, desc, at, labelAt}`, `traveler: {at}`, `checkpoints: [{week or f, title, desc (HTML, <b> = gold), at, big, side}]` (the traveller arrives 1.05 s after each `at` and the checkpoint turns teal; the last is the big gold one), `branches: {items, label, at, layout: "right"|"below", gap}`, `note: {title, desc, at, align, x, y}` (teal-bordered box on a leader line). |
| `timeline` | `at`, `start`/`end` (`"YYYY-MM"`), `monthNames`, `axis: {dir: "h", y, x0, x1, first, last}` or `{dir: "v", x, y0, y1, first, last, yearX}`, `markers: [{kind: "flag"|"diamond", month, day or offset (px from the month tick), title, sub, at}]`, `bands: [{from, to, label, sub, at, group: {n, cols, goal, seed, at, stagger, spacing, dy, ctrl: [x,y]}}]`, `groupsFrom` (node the dots fly out of), `from: {route: "arc"|"lane", offset: [dx,dy], lane}`, `goal: {at, step}` (teal ripple over the `goal` dots), `note` (small caption, e.g. "Dots are illustrative"). |
| `stats` | `x` (centre), `y` (top), `gap`, `until`, `items: [{value, suffix, label (HTML, <br> ok), at, color: "teal"}]`. |
| `spokes` | The "my part" beat on a node: `node`, `layout` (`right` or `down`), `style` (`tag` or `plain`), `pulse: [t, ...]` (gold ring pulses), `items: [{text, at, diamond}]` (diamond items list dates under `down` spokes), `underline: {at, width}` (under the node's sub line), `gap`, `dx`, `y0`. |
| `camera` | `anchor` (screen point the keyed world point sits under), `keys`, `path`, `after` (arrays of `{t, x, y, z}` in story time: before the dive, inside the path, after the pull-back). Omit any of them for the auto camera. Auto tuning: `zmin` 0.5, `zmax` 1.4, `zKeep` 0.8, `pad`, `frame` (screen rect to frame into). |
| `endCard` | `title`, `sub`, `sig`, `at`/`v` (fixed mode), `hold` (auto mode), `titleDelay` (1.0), `top`, `fadeMinor` (fade small labels so the finished diagram reads at end-card zoom; use it in 9:16), `focus` (ids for the end-card framing). |
| `scenes` | Not a key: scenes come from `captions.lines[].scene` (plus `end`). Without any, each caption is a scene. |
| `music` | `sections: [{at, groove 0..1, label, harmony: "main"|"pensive"|"warm"}]`, `transpose` (semitones). Omitted: derived (quiet intro, pensive compare, near-silent dive, fuller overview, warm strings for the spokes, resolved end). |
| `vertical` | Any of the keys above, deep-merged over the base for `:v`. Arrays of objects merge by `id` or by index (`{2: {...}}`); an array replaces. |

## How the auto camera decides

For each caption before the dive it frames everything drawn so far if that still fits at zoom 0.8 or more; otherwise it frames what this caption draws plus whatever touches it. Long spines (the path, the timeline axis) are never pulled in as context. Inside the dive it does the same on the nested world, capped at the path's width-fit so 9:16 pans down a switchback instead of swinging sideways. After the pull-back it holds an overview, or a caption's `focus`. The end card frames everything (or `endCard.focus`) into the top of the screen. Each move takes 1.3 s and lands on the caption start; holds add a slow 1.2% push. The frame area leaves room for the current caption page. Keyed cameras (`camera.keys` and the rest) override any phase.

## Vertical 9:16

`:v` (or `--v` on `render.mjs`, `&f=v` on the page) is a real relayout, not a crop: larger type (body 40 to 60 px), a paper band over the top 250 px and under the captions, captions at x 100 to 940 ending at y 1500, the legend at y 250 with a paper backdrop that grows while it is visible. Put the vertical geometry in `vertical`: chain top to bottom, the comparison as two columns, the path as a switchback, the timeline as a vertical axis with dots running down a lane, spokes going down with dates as diamonds. Timings stay identical, so one WAV serves both. Check with `node render.mjs check <config>:v`: it reports visible text outside y 250 to 1500 or right of x 940, text or node boxes cut by the frame edge, text overlapping text or timeline dots, and one-word last lines, and exits 1 when it finds any. Text hidden under the paper bands is ignored.

## Soundtrack

`soundtrack.py cues.<name>.json out.wav` writes original synthesized music at 120 BPM in a half-time feel: felt-piano keys, a soft pad, gentle bass, brushes, a soft kick only in fuller sections. No risers, drops or stingers. Each cue becomes a quiet sync sound (pencil scratch for a drawn node or line, marimba for a checkpoint or spoke, a two-note chime when the traveller arrives, plucks as dots land, a chime roll for the goal ripple, air swells for the dive, pull-back and pulses), with the music dipping inside the dive and resolving on a held chord at the end card. It loops gain to -14 LUFS integrated and prints RMS per section. Confirm on the final MP4 with `ffmpeg -i final.mp4 -af ebur128 -f null -`. Nobody has listened to it: ask a human to.

## Known limits

- **Layout is yours.** Node positions, sizes and the vertical geometry are config values in world pixels. The engine does not auto-lay-out a graph. Start from `config.example.js` and move things.
- **One dive, one path, one timeline, one compare, one spokes beat per film.** That is the grammar; a second dive would need engine work.
- **Text fitting is manual.** Card titles wrap to the card width, so keep them short enough for one line ("Northwind" with sub "a regional foundation", not "Northwind Foundation"). `render.mjs check` flags one-word last lines, cut text and overlaps, but only on settled frames (each caption page's last half second, and the end) and only text against text or small dots, not text against lines or node outlines. Look at the contact sheet for the rest.
- **The auto camera is a heuristic.** It gets the beats right for diagrams shaped like the example. When a frame crops a label or feels wrong, add `focus` to that caption or key that phase by hand. Mid-move frames are not checked: a sideways pan slides nodes across the frame edge. Place a side beat (such as `compare`) where the camera can reach it without panning sideways: under the chain in 16:9, and below it in 9:16, where a vertical tilt runs under the paper bands.
- **Stacked captions take room.** A three-line page in 9:16 uses about 400 px above y 1500; the frame area shrinks with it.
- **The compare tool box is fixed width** (132 px in 16:9, 176 px in 9:16). Keep `tool` to about eight characters ("a kit", "AI tools").
- **Ring dots** use a fixed nine-dot pattern unless you pass `dots`. Timeline groups are grids above the band (16:9) or beside it (9:16).
- **Fonts:** Fraunces and Inter from fontsource by default; other families need `fonts.faces`. Variable-font axes (`SOFT`) are Fraunces-specific and harmless elsewhere.
- **Audio** was checked by loudness, waveform and timing only.

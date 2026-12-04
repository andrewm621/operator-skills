# Year-map engine ("a year on the map")

A config-driven 60 to 100 s motion explainer: a region map above a calendar ribbon. A playhead walks the year and the map answers. Dot groups bloom on their dates and change state as they pass checkpoints. One example dot gets a dive: the camera zooms in, the ribbon zooms from months to weeks, and a checkpoint trail draws. Then the camera pulls back to the whole region for the totals, an "our year" beat and an end card.

It implements Direction B from `../../references/explainer-playbook.md`. Read the playbook first: pacing, copy and QA rules apply here unchanged. Use it when the story is **scale, geography or a year-long timeline**. For "who does what among several organizations", the living-diagram direction fits better. For warmth with a non-technical audience, the picture book fits better.

No app UI, no cursors and no flying chips. The only big camera move is the dive.

## Files

| File | What it is |
|---|---|
| `canvas.html` | The page. Loads `config.<name>.js` from `?c=<name>`, and `?v=1` switches to the 1080x1920 layout. It exposes a pure `window.seek(t)`, plus `window.SCENES`, `window.TOTAL`, `window.CUES`, `window.TIMING`, `window.PACE`, `window.check()` and `window.ready` |
| `render.mjs` | Frames, video (per-scene parts, concat, optional WAV mux), cues, pace, check and QA |
| `soundtrack.py` | Calm 120 BPM bed locked to `cues.<name>.json`, calibrated to -14 LUFS |
| `config.example.js` | Invented example: Northwind Foundation's rural fiber rollout across Oregon |
| `outlines/us-oregon.json` | A simplified public-geography outline (lon/lat), with coast indices and label points. Add other regions in the same shape |

## Running

This assumes the skill's Step 0 setup (`npm i playwright-core @fontsource-variable/fraunces @fontsource-variable/inter`, and a `.venv` with numpy and scipy). The page needs HTTP, which `render.mjs` serves itself, so never open it from `file://`.

```bash
node render.mjs scenes example                       # scene ids and times (auto timing shows here)
node render.mjs pace example                        # -> pace.example.json
python3 <skill>/tools/pace.py pace.example.json    # must exit 0 (render.mjs prints the resolved path)
node render.mjs check example && node render.mjs check example --v              # orphans, 9:16 safe zone, copy lint
node render.mjs frames example frames 4 30 52 80 97  # style frames (add --v for 9:16)
node render.mjs cues example                        # -> cues.example.json; audio before video, which muxes it
.venv/bin/python soundtrack.py cues.example.json out/example.wav
node render.mjs video example out/example.mp4 --wav out/example.wav --jobs 3
node render.mjs video example out/example-9x16.mp4 --v --wav out/example.wav
node render.mjs video example out/example.mp4 survey build --wav out/example.wav   # re-render two scenes, re-concat
node render.mjs qa example out/example.mp4 out/qa    # 16-frame contact sheet + a settled frame per scene, from the MP4
ffmpeg -i out/example.mp4 -af ebur128 -f null - 2>&1 | grep -A2 Summary              # loudness on the final file
```

- Scenes are the beats. A re-render writes `parts-<config>[-v]/<beatId>.mp4` and re-concats every part, so change copy, then re-render only the touched beats. If the change moves times (auto timing), every later beat moves: re-render everything, and regenerate cues and the WAV.
- The video is TV-range `yuv420p`, BT.709 tagged, 30 fps, H.264 CRF 16, with AAC 256k when a WAV is given.
- `CHROME` and `FFMPEG` environment variables override the binary paths.
- A 98 s film renders in about 4 to 6 minutes per format on a recent Mac with `--jobs 3` or 4. Run it in the background.

## Config schema (`window.AD`)

Everything content-specific lives in the config. Dates are `"YYYY-MM-DD"` (or `"YYYY-MM"`). A raw number is a ribbon position in months from the calendar start, which is useful for exact regressions. Times are seconds.

| Key | Meaning |
|---|---|
| `name`, `bpm` (120), `seed` | Seed for the deterministic dot scatter |
| `brand` | `paper land ink ink2 muted hair gold goldText teal tealText pill water display body`. **gold** = the program, the example and key dates. **teal** = done. Keep that meaning across every scene |
| `fonts` | Optional extra `@font-face` entries: `[{family, src, weight, style}]`. Fraunces and Inter are wired by default |
| `header` | `{title, sub, beat?}`. It appears at the second caption beat unless `beat` names one. `sub` is hidden in 9:16 |
| `region` | See below |
| `footnote` | For example, "Dots are illustrative, not real locations." |
| `calendar` | `{start: "2028-06", end: "2029-03", endFlag?: "Program ends Mar 31", endTag?: "Mar 31, 2029"}`. Months run inclusive |
| `groups[]` | `{id, kind: "test"\|"cohort", label, count, start, end, weeks: 12, marker: {label, date}, doneShare: 0.6, sessions: true, stagger?}`. `start` and `end` bound the ribbon pill. The marker is the graduation date (diamond plus ring). Week N of a group = `marker.date - (weeks - N) * 7 days`. Test groups are gold dots with no checkpoints |
| `checkpoints[]` | `{label, sub, week, state: "grow"\|"done"\|"ring"}`, shared by every cohort and drawn as the example's trail. `done` turns dots teal, but only for the `doneShare` of each cohort; the rest stop before it. `ring` is the graduation ring at the marker. A missing `week` is spaced evenly |
| `example` | `{group, name, sub, note: "An example ...", at: [lon, lat]}`. The dive picks the group's dot nearest `at` |
| `dive` | `{origin: {label, sub}, zoom: 3.4, zoomLead: -0.2, trail?: [[x,y],...], tagAt?: [x,y]}`. The trail defaults to a rising line from (970, 690) to (1710, 300) |
| `team` | `{count: 7, at: [lon, lat]}` for the "team folds into one" why-now visual |
| `legend` | `{kicker, rows: [{title, sub, symbol, mini?}], dock?: [x, y], at?: [offsets], kickerAt?}`. Symbols: `hatch region ring dot gold teal square`. After the beat, the legend docks as a small boxed legend wherever there is least land (under the map when it fits), unless `dock` is given |
| `stats` | `count: {label, sub: ["in Phase 1", "in all"]}`. The sub switches when the second cohort blooms. `goal: {label, goal, max, tick, value, plus, title, after, titleV}`. Until the beat with `goal: true`, it shows **a bar only, with no interim numbers** |
| `lane` | Label for the all-year lane, for example "Help line, all year" |
| `playhead?` | Explicit keys `[[t, date\|pos], ...]`. Without them, keys come from the beats (below) and the dive |
| `playheadTags?` | `[{t, pos, tag}]`, for example a "Week of Jan 11" label while the playhead rests there |
| `beats[]` | See below |
| `end` | `{title, sub, subV?, rows?: [{text, dot}], sign?, at?: [offsets]}`. Per the playbook, prefer title, one fact and a sign-off, and skip credit rows you can't read twice |
| `vertical` | `{box: [x,y,w,h], window: 3, statsAt?, trail?, tagAt?, projection?: {s,tx,ty}, endScale?, endOrigin?, ribbonLeft?: [[t, months]], ribbonWidth?: [[t, months]]}` |
| `total?` | Override the runtime. It defaults to the last beat's end |

**`region`**: `src: "outlines/x.json"` loads a data file. Keys in the config override the file's.
- `lonlat: [[lon, lat], ...]` (one ring, or an array of rings), **or** `svgPath: "M... Z"`, which must use an absolute `M` per subpath and has its own coordinate units.
- `coast: [i0, i1]`: ring-0 indices drawn with water-lining.
- `label: [lon, lat]` and `labelText` (default `name`); `water: [lon, lat]`, `waterName` and `waterRotate`.
- `box: [x, y, w, h]`: the 16:9 fit box, default `[900, 110, 900, 690]`. Lon/lat outlines use an equirectangular projection with cos(mid-latitude) correction.
- `projection: {kx, ky, x0, y0, lon0, lat0}` sets an exact projection.
- `graticule` (degrees, or `false`), `compass` (`false` hides it), `compassAt`, `footAt`, `gridStep` (15.5), `gridBox`, `clip`, `dotSpacing` (46, shrinks when there isn't room), `edgeMin` (16).

**`beats[]`**: one beat per caption. Common keys are `id`, `kicker` and `line` (sentence case; `<em>` is gold; use `&nbsp;` to keep phrases together). Set `at: [start, end]` for explicit timing. Leave it out and the beat gets the read-aloud-twice length (0.7 s/word, 2 s minimum, calm stacking for multi-line beats), plus what its visuals need, snapped up to 0.5 s.

| `type` | Does |
|---|---|
| `intro` | Map draws itself, no caption (`seconds`, default 2) |
| `caption` (default) | Kicker plus line. Can carry the flags below |
| `legend` | Who-does-what rows land one by one, then dock |
| `dive` | Zoom into the example dot. The ribbon zooms to weeks and the trail appears |
| `step` | `reach: n` checkpoints are drawn in this beat (spread across it). `zoomOut: true` on the last one pulls back after the ring |
| `end` | End card |

Flags on any caption beat:
- `ribbon: true`: the ribbon draws (otherwise it draws at the first beat with a playhead or bloom).
- `playhead: "2028-08-07" | "end" | {to, glide: 1.2, delay, walk: true, tag}`.
- `bloom: groupId` and `bloomDelay`.
- `team: "gather" | "fold" | "hold"`.
- `sessions: true`: weekly dots, and the markers pulse.
- `lane: true`, `laneDelay`, `flag: true` (the year-end flag), `goal: true` (the goal number is revealed).

Group checkpoints, teal and rings are timed by **when the playhead crosses each date**, so moving a beat moves the story with it. Rings for the example's group wait until the camera is back out.

## Vertical (9:16)

Add `--v`. This is a real relayout, not a crop:
- Captions sit at the top (y 316).
- The map is fitted into `vertical.box`, default `[56, 610, 870, 380]`, which keeps it left of x 940 and above the stats.
- Stats sit at y 1004 to 1190, and the ribbon at y 1206 to 1450 shows a scrolling window of about 3 months. The window follows the playhead keys, frames the example group during the dive, and pans to the first marker in the sessions beat. Override it with `ribbonLeft` and `ribbonWidth` keys.
- The trail becomes a switchback down the left side.
- The docked legend and the compass are dropped.
- At the end card, the map shrinks under the title block.

Timings and the WAV are identical across formats. `check --v` flags text, ribbon labels or the map outside y 250 to 1500 or right of x 940.

## Authoring an outline

1. Prefer lon/lat. Trace 30 to 60 points clockwise from a recognizable corner, from any public map, at about 0.1 to 0.3 degree precision. Stylized is fine for an explainer; say so in the note. Keep one ring unless islands matter.
2. Note the index range of the coastline (`coast: [i0, i1]`), a label point inside the region, and a water point (with `waterRotate: -90` for a coast on the left).
3. Save it as `outlines/<country>-<region>.json` with `name`, `note`, `lonlat`, `coast`, `label`, `water` and `waterName`.
4. Frame it with `region.box`. A wide region needs a short box so the docked legend fits under it. Check that frame and `check --v`.
5. An SVG path (`svgPath`) works too. Water-lining then needs `coast` as indices of the sampled ring, so lon/lat is easier.

## Limits

- One dive per film, into one example dot. Checkpoints are shared by every cohort.
- One calendar range of about 6 to 14 months. The ribbon has no year breaks other than the year shown on the first month and on each January.
- Dot positions are a seeded scatter on the grid inside the outline. They are not real locations, so keep the footnote. More than about 80 dots crowds a state-sized map: lower `dotSpacing` or `gridStep` and check.
- The goal bar counts teal dots. Set `doneShare` so the teal total lands near `goal`.
- In 9:16 the stats sit below the map by default. A region whose lower corners are empty (a roughly triangular state, say) can use a taller `vertical.box` with `projection`.
- Labels are not auto-fitted: long checkpoint labels or marker names (over about 18 characters) can crowd the ribbon or the trail. `check` catches orphans and the safe zone, not overlaps, so look at the frames.
- `soundtrack.py` is a synthesized scratch bed, checked by levels and timing only. A human must listen before anything ships.

# Storybook engine

A 60 to 100 s picture-book explainer, rendered from one config file: chapter pages with a kicker, stacking lines and a cut-paper illustration card, rubber-stamp checkpoints, a progress row, one big pull-back to a "one of N" tile grid, a who-does-what page, a year calendar and an end card. Pages turn like a leaf on bar downbeats, lines reveal word by word with older lines dimming, and every illustration gets a slow push. No app UI, no cursors, no voice-over: on-screen text carries the story.

It is the "picture book" grammar from `references/explainer-playbook.md`. Read that first: pacing, copy rules and QA come from there. Use this engine when the audience needs to understand something (a program, a year, who does what), not when you are selling.

`config.example.js` is an invented story (Sam, a neighborhood baker, through an 8-week small-business program run by made-up orgs). It exists to show the engine reused with different people, goods, labels and timing.

## Files

| File | What it is |
|---|---|
| `index.html` | The page. Loads `config.<name>.js` from `?c=<name>`; `&v=1` switches to 9:16. Pure `window.seek(t)`, plus `window.SCENES`, `window.TOTAL`, `window.CUES`, `window.MUSIC`, `window.PACE`, `window.ready`. |
| `illustrations.js` | The illustration library (`window.ILLUS`) and the drawing kit (people, goods, markers). |
| `render.mjs` | Frames, settled frames, per-page video segments, cues and pace export, layout check, contact sheet. |
| `soundtrack.py` | Synthesized storybook score locked to `cues.<name>.json`, looped to -14 LUFS. |
| `config.example.js` | The invented example story. |

## Running

After the skill's Step 0 (copy this folder, `npm i playwright-core @fontsource-variable/fraunces @fontsource-variable/inter`, a venv with numpy and scipy):

```bash
node render.mjs pace example                        # -> pace.example.json
python3 <skill>/tools/pace.py pace.example.json    # read-aloud-twice check
node render.mjs check example                       # orphans, safe zone, text vs art, pacing; both layouts
node render.mjs frames example frames 12 30.5 60    # PNG stills
node render.mjs settled example settled             # one settled PNG per page (judge copy here, not on landing frames)
node render.mjs cues example                        # -> cues.example.json
.venv/bin/python soundtrack.py cues.example.json out/example.wav
node render.mjs video example out/example-16x9.mp4 --wav out/example.wav
node render.mjs video example:v out/example-9x16.mp4 --wav out/example.wav      # 9:16, same WAV
node render.mjs video example out/example-16x9.mp4 w4 --wav out/example.wav     # re-render one page, re-join
node render.mjs sheet out/example-16x9.mp4 contact.jpg 16                       # 16-frame contact sheet
ffmpeg -i out/example-16x9.mp4 -af ebur128 -f null -                            # confirm about -14 LUFS on the MP4
```

Segments go to `segments-<config>[-v]/` (one MP4 per page, TV-range BT.709 yuv420p, CRF 15). Delete them after delivery. The page is served over a local HTTP server; fonts do not load from `file://`. Set `CHROME`, `FFMPEG` or `FFPROBE` env vars on machines where those are not at the default paths. A 100 s film renders in about 2 minutes per layout on a recent Mac.

When copy changes: edit the config, then re-run `pace`, `check`, `cues`, the soundtrack and both videos. Copy, page times and sound cues all come from the config, so nothing drifts.

## Config schema

`config.<name>.js` sets `window.STORY`:

```js
window.STORY = {
  name: "example",
  bpm: 120,                       // 1 beat = 0.5 s, 1 bar = 2 s
  timing: { mode: "auto", snap: "bar" },
  keepTogether: ["$18 a month"],  // phrases that never break across lines
  antiOrphan: true,               // glue each line's last two words (4-word lines become two pairs)
  hero: { skin: 3, hair: "dark", style: "curly", shirt: "terraL" },   // the example person
  palette: { },                   // optional overrides, see Palette
  fonts: { },                     // optional, see Fonts
  music: { transpose: 0, grooveFrom: "w1" },
  pages: [ /* in order */ ],
};
```

### Timing

- `mode: "auto"` (default): any line without an explicit `at` is scheduled by the pacing rule (the `schedule` block in `index.html`). The first line lands 0.5 s into the page. Each next line waits `max(1.5 s, 0.3 s × words of the previous line)` and snaps down to the beat. A page with no `seconds` lasts until every line has been on screen for `max(2 s, 0.7 s × words)` (read aloud twice at 170 wpm), plus 0.2 s before the turn. The length is never shorter than `tools/pace.py` would ask for, so an auto config always passes it.
- `snap`: `"bar"` (default; every page turn lands on a bar downbeat), `"half"`, `"beat"` or `"none"`. The last page only snaps to the beat.
- Tunables: `aloud` 0.35, `silent` 0.3, `minOn` 2, `minGap` 1.5, `lead` 0.3, `first` 0.5, `tail` 0.2.
- Explicit timing: give a page `seconds`, and a line `{ text, at }` where `at` is seconds from the page start. Mix freely; explicit values win. `check` lists any line that fails read-aloud-twice.
- Grid and who pages are at least 6 s (`minSeconds` overrides).

### Page fields (all types)

| Field | Meaning |
|---|---|
| `id` | Unique, used for segment names and per-page re-renders. |
| `type` | `cover`, `chapter` (default), `grid`, `who`, `calendar`, `end`. |
| `seconds` | Fixed length; omit for auto. |
| `kicker` | The italic gold label with a marker underline ("Week 1", "Why now"). |
| `music` | `"motif"` plays the little melody at this page (use on the payoff page). |
| `size`, `sizeV` | Line font size in px for 16:9 (default 54) and 9:16 (default 58). The engine also shrinks a page's lines automatically (to 44/48 px at most) when the text would hit the card or overflow its column. |

Lines are strings or `{ text, at, aside }`. `**bold**` is supported, `\n` forces a break, straight apostrophes become curly. `aside: true` sets a small italic note that never dims (for "Sam is an example. The 24 owners will be real.").

### `cover`

`title` (the one line), `highlight` (substring that gets the marker underline; default the whole title), `art` (default `"sprout"`; `null` for none), `kicker` (optional), `at`, `size` (default 132; shrinks to fit).

### `chapter`

Text left (9:16: top), illustration card right (9:16: below).
- `lines`: two to four lines read as a short paragraph; the newest at full ink, earlier ones dimmed to 62%.
- `art`: `"name"` or `{ id, params, cropV }` from the illustration library.
- `progress`: `{ n, of, label }` draws "Week n of N" and a dot row. `label` defaults to `"Week {n} of {of}"`.
- `stamps`: `[{ label, text, line, offset, at, corner, tilt }]`. A stamp lands with line `line` (+`offset` s), or at `at` s into the page. `corner` is `"top"` or `"bottom"` of the card; with two stamps the defaults are top then bottom. A stamp adds a wooden knock and chime to the score. Keep `text` to two short words.

### `calendar`

A chapter page whose card is the `calendar-wall` illustration. Give `lines` and `calendar: { year, months[6], marked: [{ month, label, sub, row }], people[2], mug, mugColor, markLine, cropV }`. `month` is a column index 0 to 5; marked dates get a gold ring and a sticky note when `markLine` lands (default line 1), each with a chime. Up to 3 marks, not in adjacent columns (the notes are 188 px wide).

### `grid` (the pull-back)

Opens on the example tile filling the card (a match cut from the previous page), then pulls back over 2.6 s to the whole group.

`grid: { groups: [{ count, title, label }], rows, example, done, labelsLine, doneLine, exampleArt, tileArt, colsV, seed }`
- `groups` sit side by side in 16:9 (`rows` per column, default 5) and stack in 9:16 (`colsV` per row, default the largest divisor of `count` from 10 down to 4).
- `example`: index of the example tile, counting through the groups in order (row by row inside a group). It gets a gold ring and `exampleArt` (default `stall-tile`).
- `done`: how many tiles get a teal "done" badge (always including the example) when `doneLine` lands (default the last line). Each badge plays a glockenspiel note.
- `labelsLine`: the group labels rise with this line (default line 2).
- Copy rule: if the pull-back implies real people, keep an aside line saying the example is an example.

### `who`

`kicker`, `heading` ("Who does what."), `tiles: [{ title, caption, art, me, sticky, at }]`, one to four tiles (16:9 in a row, 9:16 in a 2x2 grid). Each tile is one paced line (title plus caption). `me: true` puts a gold ring on the picture, `sticky` adds a taped note ("That's us") with a tap sound.

### `end`

`kicker`, `title` (marker-underlined; `highlight` to underline part of it), `fact` (one line, such as a start date), `sign` (the warm sign-off with first names), `at: { title, fact, sign }`, `size` (default 150; shrinks to fit).

### Palette

`palette` overrides any colour by name. The page tokens are `paper`, `plate` (card fill), `ink`, `inkSoft`, `gold`, `goldText` (kicker), `teal` (done), `terra` (stamps), `goldL` (sticky notes). The illustration-only names are `white`, `goldD`, `tealL`, `tealD`, `sage`, `sageL`, `sageD`, `terraL`, `terraD`, `wood`, `woodD`, `cork`, `sky`, `night`, `nightL`, `navy`, `cream`, `floor`, `rule`, `steam`, `noteShadow`, `crust`, `crustD`, `blue`, `skin1` to `skin3`, `hair` to `hair4`. Use hex for illustration colours (they are SVG fills). Keep the playbook's colour meaning: teal = done, gold = the program, the example person and key dates.

### Fonts

Defaults are Fraunces (display) and Inter (body) from `node_modules/@fontsource-variable`. To swap: `fonts: { display: "Name", body: "Name", faces: [{ family, src, weight, style }] }`, where `src` is a path under this folder.

### Music

`music: { transpose, grooveFrom }`. `transpose` shifts the whole score in semitones. Brushes start at `grooveFrom` (default the third page). The pad lifts under every grid page; the melody plays on the cover, on `music: "motif"` pages and on the end card.

## Illustration catalogue

People are specs: `{ skin: 1|2|3, hair: "dark"|"brown"|"blond"|"grey", style: "bob"|"short"|"bun"|"curly"|"cap"|"long", shirt, apron, glasses, mood: "smile"|"wow" }`. Colours are palette names or CSS colours. Any `person` param defaults to the config's `hero`. All people are generic flat cartoons; never draw a real person's likeness, and if a real person is added, make it "a friendly flat cartoon in the same style, no likeness" and let them approve it.

**Story cards (940x840; 9:16 shows a 940x700 window starting at `cropV`)**

| id | Scene | Params (defaults) | Timed beats |
|---|---|---|---|
| `before-after` | Left: a team of five behind stacked project sheets. Right: one person at a laptop. | `before` ("Before"), `after` ("Now"), `person` (curly, sage), `team` (5 specs), `revealLine` (1) | "Now" slides in and "Before" dims on `revealLine` |
| `kitchen-table` | The hero at a table with an open notebook, a window view, a plant, a steaming mug and a sticky note. | `person`, `note` (two short lines, ["One idea,", "who buys?"]), `noteSub` ("Ask ten customers"), `view` ("field" or "street"), `mug` ("terra"), `noteLine` (1) | Note pops (with a tap) on `noteLine` + 0.3 s |
| `corkboard` | Five idea cards on a cork board; four get crossed out and one gets a gold ring while a coach points. Three peers watch. | `notes` (5 labels, about 12 characters each; "An app", "A blog", "Classes", "Weekly box", "Events"), `pick` (3), `coach`, `peers` (3; `null` = hero), `crossLine` (1), `ringLine` (2) | Crosses on `crossLine` + 0.6 s, ring on `ringLine` - 0.2 s |
| `night-laptop` | The hero by lamplight with a laptop showing a product page, a night window and a tally card. | `person`, `goods`, `label` ("Customer chats"), `tallyLine` (1), `buttonLine` (0) | Tally appears on `tallyLine`, buy button lights after `buttonLine` |
| `market-stall-phone` | The hero, surprised, at a market stall with crates and an awning; the phone buzzes and an order bubble pops. | `person`, `goods`, `sign` ("Saturday pickup"), `order: { title, line1, line2 }` ("New order", "1 weekly box", "Pickup on Saturday"), `awning` (two colours), `apron` ("terra"), `buzzLine` (0) | Phone shakes on `buzzLine` (two buzzes), bubble and chime at + 0.7 s |
| `demo-stage` | The hero presenting on a stage with curtains, bunting, an easel with the product and an audience. | `person`, `goods`, `apron` ("terra"), `curtain` ("terra"), `audience` (6, 1 to 8) | none (slow push only) |
| `calendar-wall` | A six-month wall calendar with ticked weeks, ringed dates and sticky notes; two people and a labelled mug. | `year` ("2029"), `months` (6, January to June), `marked` ([{ month, label, sub, row }], Feb 26 and June 11 "Showcase"), `people` (2), `mug` (label text, about 10 characters), `mugColor`, `markLine` (1) | Weeks fill in, then rings, notes and chimes on `markLine` |

**Who tiles (380x330)**

| id | Scene | Params |
|---|---|---|
| `watering-can` | A watering can over a row of seedlings (a funder). | `pots` (3, 1 to 4), `can` ("teal"), `pot` ("terra") |
| `schoolhouse` | A small building with a flag and two people (an organization that runs things). | `roof` ("terra"), `flag` ("gold"), `people` (2) |
| `whiteboard-duo` | Two people at a whiteboard with a rising line (the team that teaches). | `people` (2) |
| `founders-trio` | Three people at a counter with goods, a laptop and a notepad (the participants). | `goods`, `people` (3; `null` = hero in an apron) |

**Cover and tiles**

| id | Size | Scene | Params |
|---|---|---|---|
| `sprout` | 260x230 | A pot whose sprout grows in on the cover. | `pot` ("terra"), `leaf` ("sage"), `rim` |
| `stall-tile` | 118x118 | The hero at a stall, for the grid's example tile. | `person`, `goods`, `apron` ("terra") |
| `mini` | 118x118 | A tiny generic person with a prop; the look varies by index. | `i` (set by the engine) |

`goods` is `"produce"`, `"bread"`, `"flowers"` or `"boxes"`.

### Adding an illustration

Add an entry to `ILLUS` in `illustrations.js`: `{ w, h, cropV, defaults, render(p, k), anim(lt, L, $, p), cues(L, p) }`. Use `k.id("name")` for every element id (ids are scoped per instance), `k.person`, `k.arm`, `k.hand`, `k.text`, `k.small`/`k.crates` for goods, and wrap the drawing in `<g id="${k.id("cam")}">` to get the slow push. `L` holds the page's line times in seconds from the page start. `cues` returns `[{ at, kind: "buzz"|"chime"|"tap", note, v }]` and the soundtrack plays them. Then document it in the table above.

## Vertical 9:16

`<config>:v` (or `--v`) renders 1080x1920 with the same timings and the same WAV. Text sits on top (x 64 to 940, from y 250), the card below (876x652 at y 848 to 1500). The grid stacks its groups, who tiles go 2x2, and cover and end titles shrink to fit the column. Everything important stays inside the Reels safe zone (y 250 to 1500, x up to 940); `check` verifies it. Stamps sit inside the card corners.

## Limits

- One camera move per film: the grid pull-back. Use one grid page per story.
- Illustrations are a fixed set of scenes with light parameters (people, colours, labels, goods), not a drawing tool. Long labels on notes, cards, the mug and the order bubble overflow; keep them short and look at the frame.
- Up to 4 who tiles; titles longer than about 4 words go to three lines in 16:9.
- Calendar marks: at most 3, not in adjacent months; people and the mug move out from under the notes.
- Text fit shrinks lines down to 44 px (16:9) and 48 px (9:16); past that, cut copy.
- The soundtrack is a synthesized scratch score in a warm storybook mood. Nobody can hear it from code: check levels, then ask a human to listen.
- `check` catches one-word orphans, text outside the safe zone or overflowing its column, and text over the card. It does not judge illustrations: look at the settled frames and the contact sheet yourself.

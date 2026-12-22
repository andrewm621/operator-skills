# Explainer playbook: 60 to 100 second motion explainers

This playbook is for the job the ad engines are wrong for. Use it when someone has to *understand* something: a program, a partnership, how a year will go, what a company actually does. The audience has no reason to care yet, and nobody is selling them anything. Typical viewers are family, a board, new partners or community members.

It was distilled from one real project (Nov 2026), in which three explainer directions were planned, built and shipped in both 16:9 and 9:16 in about a day of agent time. Every rule below is something that project hit, often more than once.

## When to use this instead of an engine

| Signal | Use |
|---|---|
| Feed ad, promo or launch hit, under 30 s | `six-beat` or `timeline` engine |
| Product walkthrough, "how the app works" | `continuous-flow` engine |
| "Explain what we're doing" to non-buyers, 60 to 100 s | **This playbook** |
| It must not look like our other templates | **This playbook** |

The first cut of that project was a 25 s six beat ad aimed at family. The verdict was "a little too fast" and "too similar to the other templates." The 40 s continuous-flow walkthrough came closer, because it explained more. Explainers need roughly four times the runtime of an ad at about a third of the density, and they need a visual grammar with no app UI in it.

## The process (what worked)

1. **Pin the audience and the screen first.** Who watches, on what device, with the sound on or off? A family watching on a phone with the sound off means plain words, big type, vertical, and every idea carried by on-screen text.
2. **Settle the hard rules before any copy is written.** They are: the exact program name (confirm it; it was wrong twice in that project), what may be named publicly (funder publicity clauses), no money figures, and no real people or businesses. Put them in every brief.
3. **Diverge in parallel: three directions, mocked, not built.** Give one subagent per direction the same facts block, the same hard rules and **the same palette and fonts**, so the user compares ideas rather than colours. Each one delivers:
   - `treatment.md`: the concept, a beat sheet with times and every line of copy, the soundtrack mood, and why it is distinct from the existing engines.
   - Three 1920x1080 style frames that look like finished frames, not wireframes (opening, middle, end).
   - `mock.html`, already seekable through `window.seek(t)`, so it can grow into the build.

   Each direction took about 13 to 17 minutes of wall clock, all running at the same time. The brief template is below.
4. **Ask the audience's questions, then add them as beats.** Before approving, ask what this audience will actually wonder about. For family it was "why is this possible now?" and "what does this mean for your year?" Both became beats in every direction. Send these additions to the running agents mid-flight with `SendMessage` rather than restarting them.
5. **Review all three side by side, recommend one, and let the user pick.** Give a strength, a weakness and a recommendation. Users may pick more than one ("all three" happened). Show the frames as images, not descriptions.
6. **Build with the agent that planned it.** Resume the same agent with `SendMessage`, because it already knows its mock, its timings and its open questions. Spell out the fixes you found in review in that message.
7. **QA as the coordinator, every time.** Look at the 16-frame contact sheet and at *settled* full-size frames pulled from the final MP4 (see the QA section). In that project, review caught a wrong participant count twice and a misleading interim number once.
8. **Late copy changes ripple, so keep one source of truth.** A name fix or a co-lead added on the last day changes the copy, then the line timing, then the soundtrack cues, then both layouts. Keep the copy, the scene times and the cues in one data structure in the page, export `cues.json` from it, and regenerate the audio from that.
9. **Archive the source somewhere durable.** Scratchpads get wiped on reboot. Zip each build folder without `node_modules`, segments or rendered frames, and keep the zip with the deliverables.

### Direction brief template

```
You are one of N designers mocking competing directions for a 60–100 s motion explainer. Your direction: <name>.
Deliver a treatment plus 3 still style frames. Do NOT build the full video yet.

## The video
<who shares it, with whom, why>. Plain English, readable by <the least technical viewer>. No voice-over:
on-screen text carries the story. A line of 6–10 words needs ~2.5–3 s on screen. Calm explainer pacing, not an ad.

Facts (use only these): <bullets, verified from source>
Rules: <money / names / naming of funders / real people / copy rules: sentence case, no exclamation marks,
no em dashes, no one-word orphan lines>

## Your direction
<2–4 sentences of concept, plus what it must NOT use: app UI cards, cursors, editor timelines, flying chips>

## Look (shared across all directions)
<palette tokens, fonts, size>

## Tools
<work folder; symlink node_modules from an existing build; Chrome path; local HTTP server; engines folder for reference>

## Deliverables
treatment.md (concept, beat sheet with times on a 120 BPM grid, every line, soundtrack mood, why distinct),
frame-1/2/3 PNGs checked at full size, mock.html shaped as window.seek(t).
Don't send, publish, post or write memory. Report: paths, concept in 2 sentences, runtime, copy in order.
```

## Three proven directions

All three share a warm paper background, indigo ink, a gold accent, teal for "done", and Fraunces with Inter. **Each is now a config-driven engine:** `engines/living-diagram/`, `engines/year-map/` and `engines/storybook/`. Each ships an invented `config.example.js` and a `README.md` with the full schema. Each has also been regression-tested: its engine rebuilt the original shipped film from a config, and the result matched (SSIM 0.90 to 1.00 at eight timestamps). Start from an engine. Mock a new direction only when none of the three grammars fits.

| Direction | Grammar | The one move that carries it | Best when | Weak spot |
|---|---|---|---|---|
| **Living diagram** | Ink nodes and arrows that draw themselves; italic labels on the lines ("funds", "leads") | The camera *is* the explanation: dive into one node to show its insides, pull out to show the whole | Who does what among several organizations | Reads a bit like a work presentation; the final frame is dense |
| **Year on the map** | A place (a stylized state map) above a calendar ribbon; a playhead drives the map | Dots bloom on the map as the calendar advances; dive into one dot, and the calendar zooms from months to weeks with it | Scale, geography, a year-long timeline | The most text; it can feel like a report |
| **Picture book** | Chapter pages ("Week 1", "Week 4") with flat cut-paper illustrations, sticky notes, rubber stamps, marker underlines and page turns | One big pull-back late in the story: one person's tile becomes 1 of 32 | Warmth and a non-technical audience; the most distinct from any template | Scale lands less hard (the pull-back fixes most of it) |

For family the picture book won. A person's story beats a diagram for a grandparent.

## Craft rules

### Pacing (the rule every first draft failed)

- **Read-aloud-twice.** Every line stays fully on screen long enough to be read aloud twice: at 170 wpm, that is **0.7 s per word, with a 2 s minimum**.
- **Calm stacking.** A new line waits until the previous one could be read once silently (0.3 s per word, 1.5 s minimum).
- All three first-draft treatments failed this rule. One needed 109 s of screen time to fit 94 s. **Write about 20% under the runtime**, and when it fails, tighten the copy rather than stretch the runtime: "Building software used to take a team and a lot of time" became "Software used to take a team and months."
- Check it with `tools/pace.py` (in this skill) before building, and again after every copy change.
- Snap every event to a 120 BPM grid (0.5 s beats, 2 s bars). Page turns land on bar downbeats.
- When timing has to change without touching the copy or the animation keyframes, use a monotone time-warp from story time to video time, so nothing jumps.

### Copy

- **One idea per line.** Use plain words ("group", not "cohort") and define any term once.
- **First person, with a warm sign-off.** "That's us" on the team tile; "Thanks for following along. <first names>" on the end card.
- **Stack lines into a short paragraph** (the newest at full ink, earlier ones dimmed to about 60%) rather than swapping captions. Slow readers can catch up, and the paragraph reads as a page.
- **An invented example person makes it concrete.** Label them as an example on screen ("Sam is an example. The 32 owners will be real."), use their name instead of pronouns, and give them a believable small business.
- **Mark illustrative data as illustrative** ("Dots are illustrative, not real locations.").
- **Never show an invented number that could read as a forecast.** A counter that ticks to a number mid-video becomes a promise. Show a progress bar toward a stated goal instead, and reveal the number only at the goal beat.
- **Check every number label against its scope.** "32 owners" on a "first round" window was wrong in two different cuts, because the first round had 16.
- **No money for grants or fees,** and name a funder only where its publicity terms allow. An invented product price inside the example story ("$18 a month") is fine.
- Keep phrases together with no-break spaces ("April 23", "$18 a month", "16 owners"), and use `text-wrap: balance`. Run an automated orphan check, not just a visual one.

### Visual grammar

- **No app UI, no cursors, no flying chips.** Those belong to the ad engines and read as "a template" to anyone who has seen one.
- **One big camera move per film,** and make it mean something (in = one person, out = everyone). Otherwise, use a slow push (a 1.00 to 1.045 Ken Burns) on each page.
- **Colour carries state:** teal = done or has a paying customer; gold = the program, the example person and key dates. Keep it consistent across every scene.
- **People are generic flat cartoons, never likenesses.** When adding a real person, add "a friendly flat cartoon in the same style, no likeness", and let the user decide whether to keep their own cartoon.
- **End card:** title, one fact (the start date), and the signature. Cut any credit line that can't be read twice in the time; a who-does-what beat earlier already covers it.

### Soundtrack

- 120 BPM in a half-time feel. Felt piano or keys, a soft pad, a gentle bass, brushes. **No risers, drops or stingers.** It's an explainer, not an ad.
- **Cues come from the page's own data:** a pencil scratch on each line draw, a marimba tick on each checkpoint, a two-note chime when one is checked, a paper swish on page turns, a buzz-and-chime for "first order". The page exports `cues.json` and `soundtrack.py` reads it, so a retime regenerates locked audio.
- Hit -14 LUFS integrated, **measured on the final stereo MP4** with `ffmpeg -af ebur128`.
- No agent can hear the result. Measure it with `tools/verify_audio.py final.mp4 --cues cues.<name>.json` (sync, loudness, peak, duration), paste its PASS/FAIL lines into the handoff, and still ask a human to listen before anything is shared.

## Vertical 9:16

- **Re-lay it out; never crop or letterbox.** Add a layout switch (`mock.html?v=1`, `--v` on the renderer) with all vertical CSS scoped under it, then prove 16:9 is unchanged by re-rendering a few 16:9 frames and diffing them against a baseline.
- **Keep the same timings and the same WAV,** so one soundtrack serves both formats. If a vertical layout has to pan to show something (a date that doesn't fit), that cue can drift. One build had a 1.7 s chime-to-visual offset; report any such offset.
- **Safe zone:** all text and key art between y 250 and y 1500, and left of x 940 (the right 140 px holds app buttons). The background can extend beyond. This beats "full width minus margins": cards end up about 876 px wide.
- **Text at least as large in absolute pixels as in 16:9** (body at 58 to 64 px, labels at 36 px or more). Reflow lines rather than shrink them.
- **What changed in each direction:**
  - Diagram chains run top to bottom.
  - The week-by-week path becomes a switchback.
  - Wide calendar ribbons become a roughly 3-month window that scrolls with the story.
  - Tile rows become 2x2 grids.
  - The end card can't hold the whole year, so it keeps the core diagram.
- **Drop secondary furniture** (north arrows, docked legends, date lines) when it doesn't fit at legible sizes, and list what was dropped.

## QA checklist

- [ ] The contact sheet shows 16 in-between frames, pulled from the MP4 with `-fps_mode passthrough`.
- [ ] Settled frames are pulled from the **final MP4** at full size: one per beat, plus every number label. A "landing" frame (scene start + 0.6 s) catches text mid-animation, so don't judge copy on it.
- [ ] Every number label and name matches the facts block (program name, cohort sizes, dates).
- [ ] There are no one-word orphans, nothing outside the safe zone, and no text crossing moving art. During zooms, a paper band can cover the caption area.
- [ ] No half-finished animation lingers at a scene change, and no page shows through a turning page (give each page its own `perspective()`; a shared stage perspective ghosts).
- [ ] **Color range:** Chrome screenshots encode as full-range `yuvj420p`. Convert to TV-range `yuv420p`. All three builds hit this.
- [ ] ffprobe confirms resolution, 30 fps, duration and frame count.
- [ ] `tools/verify_audio.py` passes on each final MP4 (both formats): sync within two frames, about -14 LUFS, true peak at most -1 dBTP, no clipping, right duration.
- [ ] Intermediates are deleted (`video-only.mp4`, segments). Agents are sometimes blocked from cleanup, so the coordinator does it.
- [ ] The handoff says what is real, what is invented, and what nobody checked (audio by ear, real phone playback).

## Cost and timing (one project, for planning)

| Stage | Wall clock (parallel) |
|---|---|
| 3 direction mocks | ~13 to 17 min each, all at once |
| 3 full builds at 16:9 | ~13 to 17 min each |
| A copy revision with retime and new audio | ~4 min each |
| A vertical relayout | ~9 to 28 min each (the diagram was the slowest) |

Each agent used roughly 250k to 600k tokens across its whole life. Three directions built in full, at two aspect ratios, is a deliberate splurge; for most jobs, mock three and build one.

## Tools in this skill

- `tools/pace.py`: checks a copy file against the read-aloud-twice and calm-stacking rules and prints the runtime each scene needs. Run it on the treatment before building, and after every copy change.
- `tools/verify_audio.py`: checks a finished MP4 against the page's `cues.<name>.json`: sync, loudness, true peak, clipping and duration. Run it on every final cut. `tools/test_verify_audio.py` is its self-test.
- **Each explainer engine's `render.mjs`** also has:
  - `pace`: writes the config's copy as pace.py JSON (`pace.<name>.json`).
  - `cues`: writes `cues.<name>.json` for `soundtrack.py`.
  - `check`: catches one-word orphans, text outside the 9:16 safe zone and text overlaps on settled frames, and exits 1 when it finds any.
  - per-scene re-render, so one beat can be fixed without re-rendering the whole film.

  All three share one CLI: `<name>:v` or `--v` for 9:16, `--wav <file>` to mux audio during `video`, and a non-zero exit when the config is missing or the page fails to boot.

  All three can time captions automatically from the pacing rule: storybook and living-diagram with `timing: { mode: "auto" }` in the config, year-map by leaving `at` out of a beat.

## Engine-based workflow (the fast path)

1. Pick the engine whose grammar fits. Copy it into a work folder and do the skill's Step 0 setup.
2. Copy `config.example.js` to `config.<name>.js` and replace the content. Keep timing on `auto` until the copy settles.
3. Check pacing in two commands: `node render.mjs pace <name>` writes `pace.<name>.json`, then `python3 <skill>/tools/pace.py pace.<name>.json` checks it (`pace` prints the resolved path). Then run `node render.mjs check <name>` and `check <name>:v`.
4. Render style frames and settle the copy. Then make the audio **before** the video, because `video` muxes it: `node render.mjs cues <name>`, then `soundtrack.py cues.<name>.json out/<name>.wav`, then `node render.mjs video <name> out/<name>.mp4 --wav out/<name>.wav` and the same with `<name>:v`. Then run `tools/verify_audio.py` on both MP4s with `--cues cues.<name>.json`.
5. QA as above. Keep client configs out of the skill folder: store them with the project.

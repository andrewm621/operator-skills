// Example film for the year-map engine: an invented rural fiber rollout across Oregon.
// Everything here is made up: Northwind Foundation, Brightwater Co-op, Larkspur Flats, the dates and the counts.
// The Oregon outline is public geography (outlines/us-oregon.json). Times are automatic (pacing rule), on a 120 BPM grid.
window.AD = {
  name: "example-year-map",
  bpm: 120,
  seed: 4127,

  // Palette and fonts. gold = the program, the example and key dates; teal = done (here: a home is online).
  brand: {
    paper: "oklch(0.975 0.008 85)", land: "oklch(0.952 0.016 80)",
    ink: "oklch(0.26 0.035 250)", ink2: "oklch(0.42 0.03 250)", muted: "oklch(0.52 0.022 250)",
    gold: "#D9894A", goldText: "oklch(0.53 0.12 50)",
    teal: "oklch(0.62 0.09 195)", tealText: "oklch(0.46 0.08 200)",
    water: "oklch(0.45 0.06 235)",
    display: "Fraunces", body: "Inter",
  },

  header: { title: "Fiber for small towns", sub: "Oregon, June 2028 to March 2029" },

  region: {
    src: "outlines/us-oregon.json",          // lon/lat outline + coast indices + label and water points
    box: [960, 96, 840, 545],              // 16:9 fit box (x, y, w, h); leaves room under the map for the docked legend
    graticule: 1,
  },
  footnote: "Dots are illustrative, not real locations.",
  calendar: { start: "2028-06", end: "2029-03", endFlag: "Program ends Mar 31" },

  // Dot groups, in bloom order. kind "test" = gold dots with no checkpoints.
  groups: [
    { id: "test", kind: "test", label: "Pilot sites", count: 6, start: "2028-06-12", end: "2028-07-31" },
    { id: "p1", label: "Phase 1, 15 towns", count: 15, start: "2028-08-07", end: "2028-10-16", weeks: 10, marker: { label: "Switch-on day", date: "2028-10-12" }, doneShare: 0.8, sessions: true },
    { id: "p2", label: "Phase 2, 40 towns", count: 40, start: "2028-11-06", end: "2029-01-29", weeks: 10, marker: { label: "Switch-on day", date: "2029-01-25" }, doneShare: 0.8, sessions: true },
  ],

  // Every town in a phase passes these, timed by the playhead. state: grow (default), done (dot turns teal), ring (graduation ring).
  checkpoints: [
    { label: "Survey", sub: "Week 2", week: 2 },
    { label: "Permits", sub: "Week 3", week: 3 },
    { label: "Fiber laid", sub: "In the ground", week: 6 },
    { label: "First home online", sub: "A family connects", week: 8, state: "done" },
    { label: "Switch-on day", sub: "Week 10, Oct 12", week: 10, state: "ring" },
  ],
  example: { group: "p1", name: "Larkspur Flats", sub: "About 1,200 people", note: "An example town", at: [-122.9, 44.3] },
  dive: { origin: { label: "Kickoff", sub: "Week 1" }, zoom: 3.2 },

  legend: {
    kicker: "Who does what",
    rows: [
      { title: "Northwind funds it.", sub: "The Northwind Foundation, a family fund", symbol: "hatch" },
      { title: "Brightwater builds it.", sub: "Brightwater Co-op, a member-owned utility", symbol: "region" },
      { title: "We plan and track it.", sub: "Town by town, week by week", symbol: "ring" },
    ],
  },

  stats: {
    count: { label: "Towns", sub: ["in Phase 1", "in all"] },
    // no interim numbers: a bar toward the goal until the goal beat, then the number
    goal: { label: "Towns with<br>homes online", goal: 44, max: 55, tick: "Goal: 44 or more", value: "44", plus: "+", title: "The goal:", after: "towns<br>with homes online", titleV: "The goal" },
  },
  lane: "Help line, every week",

  // One beat per caption. Omit `at` for automatic timing by the read-aloud-twice rule.
  beats: [
    { id: "intro", type: "intro", seconds: 2 },
    { id: "hello", kicker: "This year", line: "Fast internet for 55 small Oregon towns." },
    { id: "why1", kicker: "Why now", line: "Fiber once took big crews and years.", team: "gather" },
    { id: "why2", kicker: "Why now", line: "Now one small crew takes weeks.", team: "fold" },
    { id: "who", type: "legend" },
    { id: "test", kicker: "June 2028", line: "It starts with six pilot sites.", ribbon: true, playhead: { to: "2028-06-12", tag: "Week of Jun 12" }, bloom: "test", bloomDelay: 0.5 },
    { id: "phase1", kicker: "August 2028", line: "In August, 15 towns start, one dot each.", playhead: { to: "2028-08-07", glide: 1.5 }, bloom: "p1", bloomDelay: 1.2 },
    { id: "meet", type: "dive", kicker: "One town, 10 weeks", line: "Meet Larkspur Flats, an example town." },
    { id: "survey", type: "step", reach: 1, kicker: "Week 2", line: "First, a survey of every street." },
    { id: "build", type: "step", reach: 2, kicker: "Next", line: "Then permits, then fiber in the ground." },
    { id: "online", type: "step", reach: 1, kicker: "The milestone", line: "Then the first home goes online." },
    { id: "switch", type: "step", reach: 1, zoomOut: true, kicker: "October 12, 2028", line: "In October, Phase 1 towns switch on." },
    { id: "phase2", kicker: "November 2028", line: "In November, Phase 2 adds 40 towns.", playhead: { to: "2028-11-06", glide: 1.5 }, bloom: "p2" },
    { id: "summer", kicker: "Built to last", line: "Each co-op owns its network for good.", playhead: { to: "2029-01-25", walk: true } },
    { id: "ouryear", kicker: "Our year", line: "Weekly site visits and a help line throughout.", sessions: true, lane: true },
    { id: "yearend", kicker: "March 2029", line: "55 towns by the end of March.", playhead: { to: "end", glide: 2.5 }, flag: true },
    { id: "goal", kicker: "The goal", line: "44 or more towns with homes online.", goal: true },
    { id: "end", type: "end" },
  ],

  end: {
    title: "Fiber for small towns",
    sub: "June 2028 to March 2029, across Oregon",
    sign: "Thanks for following along.",
  },

  vertical: {
    box: [56, 610, 870, 380],   // map fit box in 9:16 (keeps the map left of x 940 and above the stats)
    window: 3.0,                // months visible on the scrolling ribbon
  },
};

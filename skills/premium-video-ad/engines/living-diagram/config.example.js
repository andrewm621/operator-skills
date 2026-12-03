// Example: "Open Lots", an invented neighborhood garden program, explained by the volunteer crew that teaches it.
// Every organization, person, date and number here is invented (Northwind Foundation, Riverbend Commons,
// Maple Row Growers, Priya, Sam and Ana). Dots on the timeline are illustrative.
//
// Timing is automatic: captions carry text only, and the engine gives each caption page the time the
// read-aloud-twice rule needs (tools/pace.py). Element times reference captions: "@ch2+0.7" = 0.7 s after
// caption ch2 starts. The camera is automatic too (camera.keys omitted): each caption frames what it has drawn.
window.AD = {
  name: "example",
  bpm: 120,
  timing: { mode: "auto", start: 0.5 },

  palette: {
    paper: "oklch(0.975 0.012 120)", paperDeep: "oklch(0.952 0.02 125)", card: "oklch(0.993 0.005 120)",
    ink: "oklch(0.27 0.035 155)", ink2: "oklch(0.45 0.03 155)", ink3: "oklch(0.74 0.02 155)",
    gold: "#E9B949", goldText: "oklch(0.55 0.11 70)", onGold: "oklch(0.30 0.05 155)",
    teal: "oklch(0.56 0.10 160)", tealSoft: "oklch(0.93 0.045 160)",
  },
  fonts: { display: "Fraunces", body: "Inter" },

  // Stacked captions: lines on one page build a short paragraph; a line with page:true starts a new page.
  captions: { mode: "stack", lines: [
    { id: "i1", page: true, scene: "intro", text: "What are we actually doing this year?" },
    { id: "i2", text: "We’re [Maple Row Growers], a volunteer crew." },
    { id: "ch1", page: true, scene: "chain", text: "The [Northwind Foundation] funds [Riverbend Commons]." },
    { id: "ch2", text: "Riverbend runs a program called [Open Lots]." },
    { id: "ch3", text: "We [plan and teach it]." },
    { id: "w1", page: true, scene: "why", text: "Gardens used to take [a crew and a season]." },
    { id: "w2", text: "Now one neighbor with a kit takes [weeks]." },
    { id: "w3", text: "That’s [what we teach].", focus: ["nw", "rc", "ol", "nb", "we"] },
    { id: "d1", page: true, scene: "dive", text: "Meet [Priya], an example neighbor with an empty lot." },
    { id: "p1", page: true, scene: "path", text: "Open Lots is [10 weeks] of hands-on help." },
    { id: "k1", page: true, text: "Week 3: a [soil test] shows what will grow." },
    { id: "k2", text: "Week 5: the [first beds] go in." },
    { id: "k3", text: "Week 7: [neighbors join] a shared rota." },
    { id: "h1", page: true, scene: "harvest", text: "Week 10: an open [harvest day]." },
    { id: "h2", text: "Crops go to the [food bank] and market." },
    { id: "h3", text: "And the plot [stays with Priya]. No fees." },
    { id: "b1", page: true, scene: "year", text: "Pilot lots open the week of [March 8]." },
    { id: "b2", text: "Then [two rounds in 2027]: 12 lots, then 18." },
    { id: "g1", page: true, scene: "goal", text: "The goal: [20 or more gardens] growing next year." },
    { id: "m1", page: true, scene: "part", text: "Our part: [weekly workshops] and a tool library." },
    { id: "m2", text: "Plus [two harvest days], in June and November." },
    { id: "y1", page: true, text: "And yes, we [still tend our own beds]." },
  ] },

  // World units = screen px at zoom 1. Styles: card, gold (the program), circle (the narrator), ring (the people).
  nodes: [
    { id: "we", style: "circle", x: 1400, y: 650, r: 86, mark: "we", title: "Maple Row Growers", sub: "a volunteer crew",
      at: "@i1+0.1", titleAt: "@i2+0.5", subAt: "@i2+0.9", tag: { text: "teaching partner", at: "@ch3+1.3" } },
    { id: "nw", style: "card", x: 260, y: 300, w: 380, h: 178, title: "Northwind", sub: "a regional foundation", at: "@ch1+0.3" },
    { id: "rc", style: "card", x: 820, y: 300, w: 380, h: 178, title: "Riverbend", sub: "a neighborhood nonprofit", at: "@ch1+1.9",
      tag: { text: "runs the program", at: "@ch2+1.6" } },
    { id: "ol", style: "gold", x: 1400, y: 300, w: 430, h: 178, title: "Open Lots", sub: "a 10-week garden program", at: "@ch2+0.8" },
    { id: "nb", style: "ring", x: 1990, y: 300, r: 124, title: "Neighbors", sub: "from lot to harvest", at: "@w3+0.9", highlight: 4, haloAt: "@d1+0.1" },
  ],
  edges: [
    { from: "nw", to: "rc", label: "funds", at: "@ch1+1.4" },
    { from: "rc", to: "ol", label: "runs", at: "@ch2+0.4" },
    { from: "we", to: "ol", label: "plan and teach it", at: "@ch3+0.3", dur: 0.9 },
    { from: "ol", to: "nb", label: "10 weeks", at: "@w3+0.5", dur: 0.9 },
  ],

  // Why now: a before / now comparison drawn beside the chain, cleared before the dive.
  compare: { at: "@w1+0.2", dimAt: "@w2+1.6", clearAt: "@w3+0.4", layout: "rows", x: 150, y: 600, gap: 160, rows: [
    { label: "Before", people: 6, peopleLabel: "a crew", arrow: "a whole season", arrowLen: 396, at: "@w1+0.2", arrowAt: "@w1+1.3", arrowDur: 1.6, result: "a garden" },
    { label: "Now", people: 1, peopleLabel: "one neighbor", tool: "a kit", arrow: "weeks", arrowLen: 106, at: "@w2+0.2", arrowAt: "@w2+1.9", arrowDur: 0.5, result: "first harvest", resultGold: true },
  ] },

  // The dive: zoom into the highlighted dot of the ring and unfold the nested path.
  dive: { node: "nb", at: ["@d1+0.5", "@d1+3.0"], back: ["@b1", "@b1+2.5"], depth: 8,
    legend: { kicker: "Inside Open Lots", name: "Priya", desc: "an example neighbor" } },
  path: { shape: "wave", x0: 240, x1: 1500, y: 500, weeks: 10, at: "@p1+0.1", dur: 3.6,
    start: { title: "The lot", desc: "<b>Week 1</b>", at: "@d1+1.5" },
    checkpoints: [
      { week: 3, title: "Soil test", desc: "<b>Week 3</b> &nbsp;what will grow", at: "@k1+0.3" },
      { week: 5, title: "First beds", desc: "built and planted", at: "@k2+0.3" },
      { week: 7, title: "Neighbors join", desc: "a shared rota", at: "@k3+0.3" },
      { week: 10, title: "Harvest day", desc: "<b>Week 10</b> &nbsp;open garden", at: "@h1+0.3", big: true },
    ],
    branches: { items: ["Food bank", "Market"], label: "first crops", at: "@h2+0.3" },
    note: { title: "Still Priya’s plot", desc: "no fees, no strings", at: "@h3+0.6" },
  },

  // The pull-back overview: a month axis, a flag, two rounds that fill with dots, a goal ripple in teal.
  timeline: { at: "@b1+2.1", start: "2027-03", end: "2027-11", note: "Dots are illustrative, not real lots.",
    axis: { dir: "h", y: 1100, x0: 190, x1: 2150, first: 260, last: 2000 },
    groupsFrom: "nb", from: { route: "arc", offset: [0, 248] },
    markers: [
      { kind: "flag", month: "2027-03", offset: 40, title: "Pilot lots", sub: "week of Mar 8", at: "@b1+3.4" },
      { kind: "diamond", month: "2027-06", day: 19, title: "Harvest day", sub: "June 19", at: "@m2+0.9" },
      { kind: "diamond", month: "2027-11", day: 13, title: "Harvest day", sub: "Nov 13", at: "@m2+1.4" },
    ],
    bands: [
      { from: "2027-04", to: "2027-06", label: "Spring round", sub: "12 lots", at: "@b2+0.4", group: { n: 12, cols: 6, goal: 8, ctrl: [1750, 980] } },
      { from: "2027-09", to: "2027-11", label: "Fall round", sub: "18 lots", at: "@b2+2.6", group: { n: 18, cols: 6, goal: 12, ctrl: [2220, 880] } },
    ],
    goal: { at: "@g1+0.8", step: 0.06 },
  },
  stats: { x: 750, y: 560, gap: 380, items: [
    { value: "30", label: "lots in all", at: "@g1+0.2" },
    { value: "20", suffix: "+", label: "gardens growing<br>next year", at: "@g1+1.6", color: "teal" },
  ] },
  // "Our part": pulses on the narrator node, spokes with tags, an underline under its sub line.
  spokes: { node: "we", layout: "right", pulse: ["@m1+0.2", "@y1+0.3"], underline: { at: "@y1+0.8" },
    items: [{ text: "weekly workshops", at: "@m1+1.4" }, { text: "tool library", at: "@m1+2.2" }, { text: "two harvest days", at: "@m2+0.4" }] },

  camera: { zmax: 1.35 },   // keys / path / after omitted: derived from the captions
  endCard: { title: "That’s our year, in one picture.", sig: "Sam and Ana, Maple Row Growers" },

  // ---------- 9:16: re-laid out, same beats and times ----------
  vertical: {
    nodes: {
      we: { x: 745, y: 960, r: 90 },
      nw: { x: 300, y: 300, w: 470, h: 224 },
      rc: { x: 300, y: 625, w: 470, h: 214, tag: { text: "runs the program", at: "@ch2+1.6", x: 745, y: 625 } },
      ol: { x: 300, y: 960, w: 470, h: 234 },
      nb: { x: 300, y: 1330, r: 140 },
    },
    edges: { 2: { bow: 0, labelPos: { x: 745, y: 795, width: 300 } } },
    compare: { layout: "columns", x: 300, y: 1330, gap: 440, clearAt: "@w3-0.2", rows: { 0: { arrowLen: 498 }, 1: { arrowLen: 128 } } },
    dive: { legend: { until: "@h1+0.4" } },
    path: { shape: "switchback", xl: 130, xr: 870, radius: 62.5, y0: 470, pitch: 125, sweeps: 6,
      branches: { layout: "below" }, note: { align: "left", x: 190, y: 1640 } },
    timeline: { axis: { dir: "v", x: 280, y0: 1940, y1: 2770, first: 2000, last: 2704, yearX: 150 },
      from: { route: "lane", offset: [140, 0], lane: 900 },
      markers: { 0: { offset: 0 } },
      bands: { 0: { group: { dy: 50, cols: 8 } }, 1: { group: { dy: 60, cols: 8 } } } },
    stats: { x: 485, y: 1670, gap: 430, until: "@m1" },
    spokes: { layout: "down", style: "plain",
      items: [{ text: "weekly workshops", at: "@m1+1.4" }, { text: "tool library", at: "@m1+2.2" }, { text: "two harvest days", at: "@m2+0.4" },
              { text: "June 19", at: "@m2+0.9", diamond: true }, { text: "Nov 13", at: "@m2+1.4", diamond: true }] },
    endCard: { fadeMinor: true, focus: ["nw", "rc", "ol", "nb", "we"] },
    // the overview is taller than the frame in 9:16, so these captions say what to frame
    captions: { lines: { w1: { focus: ["compare"] }, w2: { focus: ["compare"] }, w3: { focus: ["ol", "nb", "we"] }, b1: { focus: ["nb", "ol"] }, b2: { focus: ["timeline", "band", "group", "marker"] },
      g1: { focus: ["stats", "band", "group"] }, m1: { focus: ["we", "spokes", "ol"] }, m2: { focus: ["we", "spokes", "ol"] }, y1: { focus: ["we", "spokes", "ol"] } } },
  },
};

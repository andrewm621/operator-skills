// Example walkthrough for an invented AI site builder ("Brightwork"), "Blueprint". 120 BPM, one beat = 0.5 s.
// Invented placeholder business: Northwind Plumbing, (512) 555-0142, yourcompany.com (a placeholder domain).
window.AD = {
  name: "example-blueprint",
  bpm: 120,
  brand: {
    navy: "#060b18", navy2: "#0c1425", navy3: "#111827", line: "rgba(120,215,255,.9)", lineSoft: "rgba(120,215,255,.5)", ink: "#8fdcff",
    accent: "#18B6F6", accentDeep: "#0e8ec4", sky: "#38d0ff", violet: "#8b5cf6", good: "#10b981", red: "#ff6b4a",
    gradient: "linear-gradient(90deg,#18B6F6,#38d0ff 45%,#8b5cf6)", display: "Bricolage", body: "Figtree", name: "Brightwork", markLetter: "B",
  },
  timing: { hook: 0, describe: 4, plan: 8.5, build: 15.5, edit: 22, publish: 28, payoff: 32.5, end: 36, total: 40 },

  hook: { lines: [["Great", "sites", "start"], ["with", "a", "plan."]], hl: 1 },

  describe: { label: "Describe your business", text: "Family plumbing in Austin. Open 24/7 for emergencies.", typeStart: 4.3, cps: 15, send: 8.0 },

  titleBlock: { project: "Northwind Plumbing", sheet: "A-101 · Home",
    status: [[8.3, "Brief"], [8.5, "Plan"], [15.5, "Building"], [20.0, "Ready"], [25.5, "Revision 1"], [30.0, "Live"]] },

  plan: {
    // wireframe groups draw on these beats
    groups: { frame: 9.0, nav: 9.5, text: 10.0, ctas: 10.5, art: 11.0, cards: 11.5 },
    dimension: { label: "RESPONSIVE · PHONE TO DESKTOP", at: 9.0 },
    notes: [
      { k: "NAME", v: "Northwind Plumbing", big: true, from: "#logo", at: 12.0 },
      { k: "PAGES", v: "Home · Services · Emergency · Contact", from: "#links", at: 12.5 },
      { k: "PALETTE", swatches: ["#14213d", "#f26a2e", "#fbf6ee"], from: "#sart", at: 13.0 },
      { k: "TYPE", v: "Heavy grotesque, warm sans", from: "#h1l0", at: 13.5 },
      { k: "PRIMARY ACTION", v: "Call 24/7", from: "#b1", at: 14.0 },
    ],
    caption: ["The plan,", "before a pixel."], captionAt: 12.0,
  },
  build: {
    scan: [15.5, 19.5], readyAt: 20.0,
    files: [["Header.astro", 16.0], ["Hero.astro", 17.0], ["Services.astro", 18.2], ["Emergency.astro", 19.0], ["Contact.astro", 19.5]],
    caption: ["Every file,", "live as it's written."], captionAt: 16.0,
  },
  site: {
    name: "Northwind Plumbing", links: ["Services", "Emergency", "About", "Contact"], navCall: "Call 24/7",
    h1: [["Austin's", "family"], ["plumber."], ["Day", "or", "night."]], h1hot: 2,
    sub: "Burst pipe at 2am? Leaky water heater on a Sunday? We pick up.",
    call: "Call now", callAfter: "Call (512) 555-0142", second: "See services", van: "NORTHWIND",
    cards: [["Leaks and repairs", "Fixed right the first time."], ["Water heaters", "Repair and replacement."], ["Drain cleaning", "No mess left behind."]],
    foot: "Serving Austin and nearby towns", previewUrl: "Live preview · Northwind Plumbing", liveUrl: "yourcompany.com",
  },
  edit: { label: "Ask for a change", message: "Make the call button bigger and add our number.", typeStart: 22.5, cps: 18, send: 25.5,
    redline: 25.5, morph: 26.0, file: "Hero.astro", fileNote: "1 line changed in 1 file", fileAt: 26.5, rev: "REV 1" },
  publish: { button: "Publish", busy: "Publishing", done: "Published", show: 28.2, press: 29.0, url: 29.5, stamp: 30.0, stampText: "LIVE",
    checks: [["DNS verified", 30.5], ["SSL active", 31.0]], caption: ["Your own domain,", "one click."], captionAt: 28.5 },
  payoff: { words: ["Planned.", "Built.", "Live."], hl: 2, at: 33.5 },
  end: { pill: "Describe your business", url: "brightwork.example", small: "AI-powered website builder" },
};

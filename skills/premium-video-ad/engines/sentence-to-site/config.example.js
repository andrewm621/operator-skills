// Example walkthrough for an invented AI site builder ("Brightwork"), "Sentence to site". 120 BPM, one beat = 0.5 s.
// Invented placeholder business: Northwind Plumbing, (512) 555-0142, yourcompany.com (a placeholder domain).
window.AD = {
  name: "example-sentence",
  bpm: 120,
  brand: {
    bg: "#f5f6f8", surface: "#ffffff", border: "#dde0e6", text: "#0a0a0a", text2: "#3a3a3a", muted: "#6b7280",
    accent: "#18B6F6", accentDeep: "#0e8ec4", sky: "#38d0ff", violet: "#8b5cf6", good: "#10b981",
    gradient: "linear-gradient(90deg,#18B6F6,#38d0ff 45%,#8b5cf6)",
    display: "Bricolage", body: "Figtree", name: "Brightwork", markLetter: "B",
  },
  timing: { hook: 0, describe: 4, build: 10, edit: 18, publish: 25, payoff: 31, end: 35, total: 40 },

  hook: { lines: [["Your", "business,"], ["in", "one", "sentence."]], hl: 1 },

  steps: [
    { label: "Describe", caption: "Describe your business" },
    { label: "Build", caption: "Watch it build" },
    { label: "Edit", caption: "Change it in plain English" },
    { label: "Publish", caption: "Put it on your own domain" },
  ],

  describe: {
    kicker: "New site",
    // tokens: [text, keyId?, dim?]; "\n" breaks the line. Key ids link to tags and flying chips.
    tokens: [["Family "], ["plumbing", "plumbing"], ["\n"], ["in "], ["Austin", "austin"], [". "], ["Open", null, true], ["\n"], ["24/7", "h247"], [" "], ["for", null, true], [" emergencies."]],
    typeStart: 4.3, cps: 15,
    tags: [
      { key: "plumbing", word: "plumbing", to: "your services", at: 8.0 },
      { key: "austin", word: "Austin", to: "local copy", at: 8.5 },
      { key: "h247", word: "24/7", to: "the call button", at: 9.0 },
    ],
    button: "Build my site", hint: "A couple of sentences is all it takes", press: 9.5,
  },

  site: {
    name: "Northwind Plumbing", links: ["Services", "Emergency", "About", "Contact"], navCall: "Call 24/7",
    h1: [["Austin's", "family"], ["plumber."], ["Day", "or", "night."]], h1hot: 2,
    sub: "Burst pipe at 2am? Leaky water heater on a Sunday? We pick up.",
    call: "Call now", callAfter: "Call (512) 555-0142", second: "See services",
    van: "NORTHWIND",
    cards: [["Leaks and repairs", "Fixed right the first time."], ["Water heaters", "Repair and replacement."], ["Drain cleaning", "No mess left behind."]],
    previewUrl: "Preview · Northwind Plumbing", liveUrl: "yourcompany.com",
  },
  build: {
    status: ["Generating", "Ready"], readyAt: 16.5,
    at: { nav: 11.0, h1: [11.5, 12.0, 12.5], sub: 13.0, ctas: 13.5, art: 13.5, van: 14.0, cards: [14.5, 15.0, 15.5], navCall: 12.5 },
    // chips fly from the ghost sentence into the site, landing on these times
    fly: [{ key: "austin", land: 11.5, target: "#h1w-0-0" }, { key: "h247", land: 12.5, target: "#navcall" }, { key: "plumbing", land: 14.5, target: "#cards" }],
  },
  edit: {
    title: "Edit with chat", hello: "Your site is ready. What would you like to change?",
    message: "Make the call button bigger and add our number.", typeStart: 19.0, cps: 18, send: 22.0,
    reply: "Done.", file: "Hero.astro", fileNote: "1 line changed in 1 file", replyAt: 22.5, morph: 22.5,
    placeholder: "Ask for a change",
  },
  publish: { button: "Publish", busy: "Publishing", done: "Published", press: 26.0, url: 27.0,
    badges: [["DNS verified", "", 27.5], ["SSL active", "", 28.0], ["Live", "yourcompany.com", 28.5]] },
  payoff: { lines: [["One", "sentence", "in."], ["A", "real", "site", "out."]], hl: 1, at: 32.0 },
  end: { pill: "Start with one sentence", url: "brightwork.example", small: "AI-powered website builder" },
};

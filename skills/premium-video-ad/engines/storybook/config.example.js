// Example story (invented): Sam, a neighborhood baker, through "Main Street Lab", a 10-week small-business
// program funded by the Northwind Foundation and run by Harbor Works. Every name, org, date and price is made up.
// Timing is automatic: line times come from the read-aloud-twice rule and page turns land on bar downbeats.
window.STORY = {
  name: "example",
  bpm: 120,
  timing: { mode: "auto", snap: "bar" },
  keepTogether: ["10-week program", "$18 a month", "one of 24.", "June 12", "November 6", "week of March 2", "Dana and Lee", "Harbor Works"],

  // the example person; every story scene uses this look unless a page overrides `person`
  hero: { skin: 3, hair: "dark", style: "curly", shirt: "terraL" },
  music: { transpose: -2 },          // same felt-keys arrangement, a whole step lower (C major)

  pages: [
    { id: "cover", type: "cover", title: "One bakery, ten weeks", highlight: "ten weeks", art: { id: "sprout", params: { pot: "teal" } } },

    { id: "why", kicker: "Why now",
      lines: ["Selling online used to need a web team.", "Now one owner can do it in a week.", "That's what we teach."],
      art: { id: "before-after", params: { before: "Then", after: "Now", person: { skin: 1, hair: "blond", style: "long", shirt: "terraL" } } } },

    { id: "w1", kicker: "Week 1", progress: { n: 1, of: 10 },
      lines: ["Sam bakes bread before sunrise.", "Regulars keep asking for weekend orders.", "So Sam joins a 10-week program."],
      art: { id: "kitchen-table", params: { view: "street", note: ["Weekend", "orders?"], noteSub: "Ask the morning regulars", mug: "teal" } } },

    { id: "w3", kicker: "Week 3", progress: { n: 3, of: 10 },
      lines: ["Coaches and other owners help Sam.", "First, pick just one thing to sell.", "A weekly bread club, ordered online."],
      art: { id: "corkboard", params: { notes: ["Catering", "Cake classes", "Food truck", "Bread club", "Wholesale"], pick: 3,
        coach: { skin: 1, hair: "grey", style: "short", shirt: "navy", glasses: true } } },
      stamps: [{ label: "Checkpoint", text: "One offer", line: 2 }] },

    { id: "w5", kicker: "Week 5", progress: { n: 5, of: 10 },
      lines: ["With simple tools, Sam builds the order page.", "Every week, Sam talks with customers.", "The price: $18 a month."],
      art: { id: "night-laptop", params: { goods: "bread", label: "Customer notes" } },
      stamps: [{ label: "Checkpoint", text: "Live page", line: 0, offset: 1.5, corner: "top" }, { label: "Checkpoint", text: "Paid offer", line: 2, offset: 0.5, corner: "bottom" }] },

    { id: "w8", kicker: "Week 8", progress: { n: 8, of: 10 },
      lines: ["One morning, the phone buzzes.", "A new neighbor just joined the club.", "Sam's first paying member."],
      art: { id: "market-stall-phone", params: { goods: "bread", sign: "Friday pickup", awning: ["teal", "white"], apron: "teal",
        order: { title: "New member", line1: "Bread club, $18 a month", line2: "Pickup on Friday" } } },
      stamps: [{ label: "Checkpoint", text: "First member", line: 2 }] },

    { id: "w10", kicker: "Week 10", progress: { n: 10, of: 10 }, music: "motif",
      lines: ["Showcase night: Sam shows a working shop.", "Sam keeps the shop. No fees.", "Next: introductions to local lenders."],
      art: { id: "demo-stage", params: { goods: "bread", apron: "teal", curtain: "teal", audience: 5 } },
      stamps: [{ label: "Checkpoint", text: "Graduation", line: 0, offset: 0.5, corner: "top" }] },

    { id: "zoom", type: "grid", kicker: "The bigger picture",
      lines: ["Sam is one of 24.", { text: "Sam is an example.\nThe 24 owners will be real.", aside: true }, "This year: 12 owners in spring, 12 in fall.", "Goal: 15 shops with paying customers."],
      grid: { groups: [{ count: 12, title: "Spring", label: "12 owners" }, { count: 12, title: "Fall", label: "12 owners" }], rows: 4, example: 5, done: 15,
        labelsLine: 2, doneLine: 3, exampleArt: { id: "stall-tile", params: { goods: "bread", apron: "teal" } } } },

    { id: "who", type: "who", kicker: "Main Street Lab", heading: "Who does what.",
      tiles: [
        { title: "Northwind pays for it.", caption: "A family foundation", art: { id: "watering-can", params: { pots: 4, can: "terra", pot: "teal" } } },
        { title: "Harbor Works runs it.", caption: "A community nonprofit", art: { id: "schoolhouse", params: { roof: "teal", flag: "terra" } } },
        { title: "Dana and Lee coach it.", me: true, sticky: "That's us",
          art: { id: "whiteboard-duo", params: { people: [{ skin: 3, hair: "dark", style: "bun", shirt: "gold" }, { skin: 1, hair: "brown", style: "cap", shirt: "sage" }] } } },
        { title: "Owners build their shops.", art: { id: "founders-trio", params: { goods: "bread",
          people: [{ skin: 3, hair: "dark", style: "curly", shirt: "terraL", apron: "teal" }, { skin: 2, hair: "brown", style: "long", shirt: "goldL" }, { skin: 1, style: "short", shirt: "sage" }] } } },
      ] },

    { id: "year", type: "calendar", kicker: "Our year",
      lines: ["For us: weekly workshops and coaching.", "Two showcase nights: June 12 and November 6.", "And yes, we still bake on weekends."],
      calendar: { year: "2028", months: ["June", "July", "August", "September", "October", "November"],
        marked: [{ month: 0, label: "June 12", sub: "Showcase" }, { month: 5, label: "November 6", sub: "Showcase" }],
        people: [{ skin: 3, hair: "dark", style: "bun", shirt: "gold" }, { skin: 1, hair: "brown", style: "cap", shirt: "sage" }], mug: "Bake day", mugColor: "terra" } },

    { id: "end", type: "end", kicker: "The program", title: "Main Street Lab",
      fact: "Applications open: week of March 2.", sign: "Thanks for following along. Dana and Lee" },
  ],
};

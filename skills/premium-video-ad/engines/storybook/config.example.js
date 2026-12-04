// Example story (invented): Sam, a neighborhood baker, through "Main Street Lab", an 8-week small-business
// program hosted by Riverside Library with mentors from the Bakers' Guild. Every name, org, date and price is made up.
// Timing is automatic: line times come from the read-aloud-twice rule and page turns land on bar downbeats.
window.STORY = {
  name: "example",
  bpm: 120,
  timing: { mode: "auto", snap: "bar" },
  keepTogether: ["8-week program", "$18 a month", "one of 32.", "April 23", "September 17", "week of February 8", "Dana and Lee", "Riverside Library", "Bakers' Guild"],

  // the example person; every story scene uses this look unless a page overrides `person`
  hero: { skin: 3, hair: "dark", style: "curly", shirt: "terraL" },
  music: { transpose: -2 },          // same felt-keys arrangement, a whole step lower (C major)

  pages: [
    { id: "cover", type: "cover", title: "One bakery, eight weeks", highlight: "eight weeks", art: { id: "sprout", params: { pot: "teal" } } },

    { id: "why", kicker: "Why now",
      lines: ["Selling online used to need a web team.", "Now one owner can do it in a week.", "That's what we teach."],
      art: { id: "before-after", params: { before: "Then", after: "Now", person: { skin: 1, hair: "blond", style: "long", shirt: "terraL" } } } },

    { id: "w1", kicker: "Week 1", progress: { n: 1, of: 8 },
      lines: ["Sam bakes bread before sunrise.", "Regulars keep asking for weekend orders.", "So Sam joins an 8-week program."],
      art: { id: "kitchen-table", params: { view: "street", note: ["Weekend", "orders?"], noteSub: "Ask the morning regulars", mug: "teal" } } },

    { id: "w2", kicker: "Week 2", progress: { n: 2, of: 8 },
      lines: ["Coaches and other owners help Sam.", "First, pick just one thing to sell.", "A weekly bread club, ordered online."],
      art: { id: "corkboard", params: { notes: ["Catering", "Cake classes", "Food truck", "Bread club", "Wholesale"], pick: 3,
        coach: { skin: 1, hair: "grey", style: "short", shirt: "navy", glasses: true } } },
      stamps: [{ label: "Checkpoint", text: "One offer", line: 2 }] },

    { id: "w4", kicker: "Week 4", progress: { n: 4, of: 8 },
      lines: ["With simple tools, Sam builds the order page.", "Every week, Sam talks with customers.", "The price: $18 a month."],
      art: { id: "night-laptop", params: { goods: "bread", label: "Customer notes" } },
      stamps: [{ label: "Checkpoint", text: "Live page", line: 0, offset: 1.5, corner: "top" }, { label: "Checkpoint", text: "Paid offer", line: 2, offset: 0.5, corner: "bottom" }] },

    { id: "w6", kicker: "Week 6", progress: { n: 6, of: 8 },
      lines: ["One morning, the phone buzzes.", "A new neighbor just joined the club.", "Sam's first paying member."],
      art: { id: "market-stall-phone", params: { goods: "bread", sign: "Friday pickup", awning: ["teal", "white"], apron: "teal",
        order: { title: "New member", line1: "Bread club, $18 a month", line2: "Pickup on Friday" } } },
      stamps: [{ label: "Checkpoint", text: "First member", line: 2 }] },

    { id: "w8", kicker: "Week 8", progress: { n: 8, of: 8 }, music: "motif",
      lines: ["Showcase night: Sam shows a working shop.", "Sam keeps the shop. No fees.", "Next: introductions to local lenders."],
      art: { id: "demo-stage", params: { goods: "bread", apron: "teal", curtain: "teal", audience: 5 } },
      stamps: [{ label: "Checkpoint", text: "Graduation", line: 0, offset: 0.5, corner: "top" }] },

    { id: "zoom", type: "grid", kicker: "The bigger picture",
      lines: ["Sam is one of 32.", { text: "Sam is an example.\nThe 32 owners will be real.", aside: true }, "This year: 16 owners in winter, 16 in summer.", "Goal: 20 shops with paying customers."],
      grid: { groups: [{ count: 16, title: "Winter", label: "16 owners" }, { count: 16, title: "Summer", label: "16 owners" }], rows: 4, example: 5, done: 20,
        labelsLine: 2, doneLine: 3, exampleArt: { id: "stall-tile", params: { goods: "bread", apron: "teal" } } } },

    { id: "who", type: "who", kicker: "Main Street Lab", heading: "Who does what.",
      tiles: [
        { title: "Riverside Library hosts it.", caption: "Free rooms, every week", art: { id: "schoolhouse", params: { roof: "teal", flag: "terra" } } },
        { title: "The Bakers' Guild mentors it.", caption: "Owners who've done it", art: { id: "watering-can", params: { pots: 4, can: "terra", pot: "teal" } } },
        { title: "Dana and Lee coach it.", me: true, sticky: "That's us",
          art: { id: "whiteboard-duo", params: { people: [{ skin: 3, hair: "dark", style: "bun", shirt: "gold" }, { skin: 1, hair: "brown", style: "cap", shirt: "sage" }] } } },
        { title: "Owners build their shops.", art: { id: "founders-trio", params: { goods: "bread",
          people: [{ skin: 3, hair: "dark", style: "curly", shirt: "terraL", apron: "teal" }, { skin: 2, hair: "brown", style: "long", shirt: "goldL" }, { skin: 1, style: "short", shirt: "sage" }] } } },
      ] },

    { id: "year", type: "calendar", kicker: "Our year",
      lines: ["For us: weekly workshops and coaching.", "Two showcase nights: April 23 and September 17.", "And yes, we still bake on weekends."],
      calendar: { year: "2029", months: ["April", "May", "June", "July", "August", "September"],
        marked: [{ month: 0, label: "April 23", sub: "Showcase" }, { month: 5, label: "September 17", sub: "Showcase" }],
        people: [{ skin: 3, hair: "dark", style: "bun", shirt: "gold" }, { skin: 1, hair: "brown", style: "cap", shirt: "sage" }], mug: "Bake day", mugColor: "terra" } },

    { id: "end", type: "end", kicker: "The program", title: "Main Street Lab",
      fact: "Applications open: week of February 8.", sign: "Thanks for following along. Dana and Lee" },
  ],
};

/* Storybook illustration library.
 *
 * Flat cut-paper scenes drawn as SVG strings. Generic cartoon people only, never likenesses.
 * Every illustration is a named entry in window.ILLUS:
 *
 *   ILLUS[name] = {
 *     w, h,            // native viewBox size (plates are 940x840, who tiles 380x330, grid tiles 118x118)
 *     cropV,           // 9:16 plates show a 940x700 window starting at this y (override with art.cropV)
 *     render(p, k),    // -> SVG string. p = params from the config, k = the kit below (ids, colours, people)
 *     anim(lt, L, $, p, k)  // optional. lt = seconds since the page started, L = page-relative line times,
 *                           // $ = id lookup scoped to this instance
 *     cues(L, p)       // optional. -> [{at, kind}] page-relative sound cues (buzz, chime, tap)
 *   }
 *
 * Colours are palette names ("sage", "terra", "goldL", ...) or any CSS colour. People are specs:
 *   { skin: 1|2|3|colour, hair: "dark"|"brown"|"blond"|"grey"|colour, style: "bob"|"short"|"bun"|"curly"|"cap"|"long",
 *     shirt: colour, apron: colour|null, glasses: bool, mood: "smile"|"wow" }
 * The config's `hero` spec is the default person for the story scenes.
 * The README has the full catalogue with every param.
 */
(function () {
  const BASE = {
    paper: "#FAF6EE", plate: "#F3ECDD", white: "#FFFDF8", ink: "#1F2739", inkSoft: "#4A5266",
    gold: "#E8B44A", goldL: "#F6DC93", goldD: "#B9862A", teal: "#5E9F97", tealL: "#D3E8E3", tealD: "#4C877F",
    sage: "#9DB48A", sageL: "#C9D7B8", sageD: "#6E8B5D", terra: "#C96F4E", terraL: "#E9B9A2", terraD: "#B65E40",
    wood: "#D7AA7B", woodD: "#B98A5C", cork: "#DDBF92", sky: "#E2EDEC", night: "#3A4466", nightL: "#56617F",
    navy: "#2E3A57", cream: "#EFE3CF", floor: "#E4D5BC", rule: "#E7DCC6", steam: "#CDBFA7", noteShadow: "#E6CB7E",
    crust: "#C98F55", crustD: "#A9703C", blue: "#7FB8D0",
    skin1: "#E3B48E", skin2: "#B98460", skin3: "#8A5A3E", hair: "#2B2A33", hair2: "#6B4630", hair3: "#C9A36B", hair4: "#9A968F",
  };
  const C = Object.assign({}, BASE);
  const HAIR = { dark: "hair", brown: "hair2", blond: "hair3", grey: "hair4", gray: "hair4" };

  const k = { C };
  k.setPalette = (pal) => { Object.assign(C, BASE, pal || {}); };
  k.col = (v, d) => { if (v == null) v = d; if (v == null) return "none"; if (typeof v === "number") return C["skin" + v] || C.skin1; return C[v] || C[HAIR[v]] || v; };
  k.hero = { skin: 2, hair: "dark", style: "bob", shirt: "sage" };
  k.fonts = { display: "Fraunces", body: "Inter" };
  k.ROUGH = (id) => `<filter id="${id}" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.022" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="5" xChannelSelector="R" yChannelSelector="G"/></filter>`;
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  k.esc = esc;

  /* a picture-book person: neck at origin, body hangs down. spec fields as above, plus x, y, s (scale), torso */
  k.person = (sp = {}) => {
    const x = sp.x || 0, y = sp.y || 0, s = sp.s || 1;
    const skin = k.col(sp.skin, 1), hair = k.col(sp.hair, "dark"), shirt = k.col(sp.shirt, "sage");
    const apron = sp.apron ? k.col(sp.apron) : null, style = sp.style || "bob", mood = sp.mood || "smile", torso = sp.torso !== false;
    const hairs = {
      bob: `<path d="M-55,-48 C-64,-124 64,-128 56,-50 L59,-16 Q49,-9 42,-20 L41,-66 Q6,-86 -36,-71 L-41,-20 Q-50,-9 -59,-16 Z" fill="${hair}"/>`,
      short: `<path d="M-51,-58 C-58,-122 58,-124 51,-60 Q36,-90 2,-86 Q-30,-84 -51,-58Z" fill="${hair}"/>`,
      bun: `<circle cx="0" cy="-122" r="24" fill="${hair}"/><path d="M-51,-58 C-58,-122 58,-124 51,-60 Q30,-92 -4,-90 Q-34,-84 -51,-58Z" fill="${hair}"/>`,
      curly: `<g fill="${hair}"><circle cx="-36" cy="-92" r="24"/><circle cx="-6" cy="-108" r="27"/><circle cx="28" cy="-100" r="26"/><circle cx="46" cy="-74" r="18"/><circle cx="-50" cy="-66" r="16"/></g>`,
      cap: `<path d="M-54,-66 C-54,-118 54,-118 54,-66 Z" fill="${hair}"/><rect x="-10" y="-74" width="84" height="14" rx="7" fill="${hair}"/>`,
      long: `<path d="M-57,-56 C-64,-128 64,-128 57,-56 L62,14 Q46,24 37,6 L41,-64 Q10,-88 -12,-76 Q-30,-70 -41,-60 L-37,6 Q-46,24 -62,14 Z" fill="${hair}"/>`,
    };
    const mouth = mood === "wow" ? `<ellipse cx="0" cy="-34" rx="9" ry="11" fill="${C.ink}"/>`
      : `<path d="M-16,-38 Q0,-24 16,-38" fill="none" stroke="${C.ink}" stroke-width="5" stroke-linecap="round"/>`;
    const gl = sp.glasses ? `<g fill="none" stroke="${C.ink}" stroke-width="4"><circle cx="-18" cy="-60" r="14"/><circle cx="18" cy="-60" r="14"/><path d="M-4,-61 L4,-61"/></g>` : "";
    const body = torso ? `<path d="M-80,220 L-80,62 Q-80,10 -32,6 L32,6 Q80,10 80,62 L80,220 Z" fill="${shirt}"/>` + (apron ? `<path d="M-46,40 L46,40 L54,220 L-54,220 Z" fill="${apron}"/>` : "") : "";
    return `<g transform="translate(${x},${y}) scale(${s})">${body}
   <rect x="-16" y="-22" width="32" height="34" rx="9" fill="${skin}"/>
   <circle cx="0" cy="-62" r="51" fill="${skin}"/>${hairs[style] || ""}
   <circle cx="-18" cy="-60" r="5.5" fill="${C.ink}"/><circle cx="18" cy="-60" r="5.5" fill="${C.ink}"/>${gl}
   <circle cx="-32" cy="-42" r="9" fill="${C.terra}" opacity=".28"/><circle cx="32" cy="-42" r="9" fill="${C.terra}" opacity=".28"/>${mouth}</g>`;
  };
  const P = (spec, x, y, s, extra) => k.person(Object.assign({}, spec, extra || {}, { x, y, s }));
  k.arm = (d, col, w = 34) => `<path d="${d}" fill="none" stroke="${k.col(col)}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  k.hand = (x, y, skin, r = 19) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${k.col(skin, 1)}"/>`;
  k.text = (x, y, txt, { size = 30, fam = k.fonts.display, w = 520, it = true, col = C.ink, anchor = "start", rot = 0 } = {}) =>
    `<text x="${x}" y="${y}" font-family="${fam}" font-size="${size}" font-weight="${w}" ${it ? 'font-style="italic"' : ""} fill="${col}" text-anchor="${anchor}" ${rot ? `transform="rotate(${rot} ${x} ${y})"` : ""} style="font-variation-settings:'SOFT' 100,'WONK' 1">${esc(txt)}</text>`;
  k.tomato = (x, y, r = 22) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${C.terra}"/><path d="M${x - 8},${y - r + 3} l8,6 l8,-6" fill="none" stroke="${C.sageD}" stroke-width="5" stroke-linecap="round"/><circle cx="${x - r * .35}" cy="${y - r * .3}" r="${r * .22}" fill="#fff" opacity=".25"/>`;
  k.greens = (x, y) => `<g fill="${C.sage}"><circle cx="${x}" cy="${y}" r="26"/><circle cx="${x + 30}" cy="${y - 8}" r="24"/><circle cx="${x + 58}" cy="${y + 2}" r="25"/></g><g fill="${C.sageD}" opacity=".5"><circle cx="${x + 14}" cy="${y + 6}" r="10"/><circle cx="${x + 44}" cy="${y - 2}" r="9"/></g>`;
  k.loaf = (x, y, r = 22) => `<ellipse cx="${x}" cy="${y}" rx="${r * 1.45}" ry="${r}" fill="${C.crust}"/><g stroke="${C.goldL}" stroke-width="${Math.max(3, r * .18)}" stroke-linecap="round" opacity=".8"><path d="M${x - r * .7},${y - r * .35} l${r * .45},${r * .5}"/><path d="M${x - r * .1},${y - r * .45} l${r * .45},${r * .5}"/><path d="M${x + r * .5},${y - r * .35} l${r * .35},${r * .4}"/></g>`;
  k.bun = (x, y, r = 18) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${C.crust}"/><path d="M${x - r * .5},${y - r * .1} q${r * .5},${-r * .4} ${r},0" stroke="${C.goldL}" stroke-width="${Math.max(3, r * .18)}" fill="none" stroke-linecap="round" opacity=".8"/>`;
  k.flower = (x, y, r = 16, col = "terraL") => `<g transform="translate(${x},${y})">${[0, 72, 144, 216, 288].map(a => `<circle cx="${Math.cos(a * Math.PI / 180) * r * .7}" cy="${Math.sin(a * Math.PI / 180) * r * .7}" r="${r * .55}" fill="${k.col(col)}"/>`).join("")}<circle r="${r * .4}" fill="${C.gold}"/></g>`;
  /* goods: what the story's business sells. kind = "produce" | "bread" | "flowers" | "boxes" */
  k.small = (kind, x, y, s = 1) => {   // a cluster that fits a ~110x60 tray
    const g = { produce: () => k.tomato(-24, 0, 18) + k.tomato(10, 4, 16) + `<circle cx="38" cy="-2" r="16" fill="${C.sage}"/>`,
      bread: () => k.loaf(-14, 2, 18) + k.bun(30, 4, 14),
      flowers: () => k.flower(-24, 0, 18, "terraL") + k.flower(10, 2, 16, "goldL") + k.flower(38, -2, 15, "tealL"),
      boxes: () => `<rect x="-40" y="-16" width="36" height="32" rx="4" fill="${C.woodD}"/><rect x="2" y="-12" width="32" height="28" rx="4" fill="${C.gold}"/><path d="M-22,-16 l0,32 M18,-12 l0,28" stroke="${C.white}" stroke-width="4" opacity=".6"/>` };
    return `<g transform="translate(${x},${y}) scale(${s})">${(g[kind] || g.produce)()}</g>`;
  };
  k.crates = (kind) => {      // two market crates, drawn in the 940x840 plate (source coordinates)
    const fill = {
      produce: () => k.tomato(70, 500) + k.tomato(112, 494) + k.tomato(154, 502) + k.tomato(92, 470, 20) + k.tomato(134, 468, 20) + k.greens(244, 490) + `<g fill="${C.gold}"><rect x="252" y="462" width="22" height="50" rx="11" transform="rotate(-14 263 487)"/></g>`,
      bread: () => k.loaf(84, 496, 24) + k.loaf(150, 500, 22) + k.loaf(116, 470, 21) + k.bun(250, 494, 20) + k.bun(296, 498, 19) + k.bun(340, 492, 18) + k.bun(272, 466, 17) + k.bun(318, 466, 17),
      flowers: () => [70, 110, 150, 92, 132].map((x, i) => k.flower(x, i < 3 ? 496 : 466, 22, ["terraL", "goldL", "tealL", "terra", "goldL"][i])).join("") + [250, 290, 330, 270, 312].map((x, i) => k.flower(x, i < 3 ? 496 : 466, 20, ["goldL", "terraL", "goldL", "tealL", "terra"][i])).join(""),
      boxes: () => `<g fill="${C.gold}"><rect x="56" y="452" width="56" height="48" rx="5"/><rect x="120" y="460" width="56" height="40" rx="5"/><rect x="236" y="456" width="60" height="44" rx="5"/><rect x="302" y="448" width="56" height="52" rx="5"/></g><g stroke="${C.white}" stroke-width="5" opacity=".6"><path d="M84,452 l0,48 M148,460 l0,40 M266,456 l0,44 M330,448 l0,52"/></g>`,
    };
    return `<g transform="translate(470,0)"><rect x="40" y="500" width="160" height="104" rx="8" fill="${C.woodD}"/><rect x="220" y="500" width="160" height="104" rx="8" fill="${C.woodD}"/>
   ${(fill[kind] || fill.produce)()}<g stroke="${C.wood}" stroke-width="5" opacity=".8"><path d="M50,560 L190,560"/><path d="M230,560 L370,560"/></g></g>`;
  };
  k.marker = (id, w = 300, col = C.gold, sw = 9) => `<svg viewBox="0 0 ${w} 30" preserveAspectRatio="none"><path id="${id}" d="M4,18 C${w * .22},10 ${w * .45},22 ${w * .62},14 S${w * .9},12 ${w - 4},16" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="1"/></svg>`;
  k.mug = (x, y, col = "terra", w = 86, h = 96) => `<g transform="translate(${x},${y})"><rect x="0" y="0" width="${w}" height="${h}" rx="14" fill="${k.col(col)}"/><path d="M${w},${h * .25} C${w + 34},${h * .25} ${w + 34},${h * .75} ${w},${h * .75}" fill="none" stroke="${k.col(col)}" stroke-width="13"/><rect x="0" y="0" width="${w}" height="14" rx="7" fill="#000" opacity=".12"/></g>`;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), prog = (t, a, d) => clamp((t - a) / d), lerp = (a, b, p) => a + (b - a) * p;
  const E = { outCubic: p => 1 - Math.pow(1 - p, 3), inOut: p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2, outBack: p => { const c = 1.5; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); } };
  k.E = E; k.prog = prog; k.clamp = clamp; k.lerp = lerp;
  const LN = (L, i, d) => L[Math.min(L.length - 1, i == null ? d : i)] ?? 0;   // page-relative time of line i
  const steam = (id, x1, x2, y) => `<g id="${id}" fill="none" stroke="${C.steam}" stroke-width="7" stroke-linecap="round"><path d="M${x1},${y} c-14,-18 14,-30 0,-50"/><path d="M${x2},${y + 4} c-14,-18 14,-30 0,-50"/></g>`;
  const steamAnim = (el, lt) => { if (!el) return; el.setAttribute("transform", `translate(0 ${-10 * ((lt * 0.6) % 1)})`); el.style.opacity = 0.55 + 0.35 * Math.sin(lt * 2.2); };

  const I = {};

  /* ---------------------------------------------------------------- plates (940 x 840) */
  I["before-after"] = {
    w: 940, h: 840, cropV: 50,
    defaults: { before: "Before", after: "Now", person: { skin: 2, style: "curly", shirt: "sage" }, revealLine: 1,
      team: [{ skin: 1, style: "short", shirt: "teal" }, { skin: 3, style: "bun", shirt: "goldL" }, { skin: 2, hair: "brown", style: "curly", shirt: "terraL" }, { skin: 1, style: "cap", shirt: "inkSoft" }, { skin: 2, style: "short", shirt: "sage" }] },
    render: (p, k) => {
      const id = k.id, C = k.C, R = `url(#${id("rough")})`, tm = p.team, me = p.person, sk = me.skin;
      return `<svg viewBox="0 0 940 840"><defs>${k.ROUGH(id("rough"))}</defs><g id="${id("cam")}">
 <g id="${id("then")}"><g filter="${R}">
  ${[5, 4, 3, 2, 1, 0].map(i => `<g transform="translate(${118 + i * 13},${150 - i * 11})"><rect x="0" y="0" width="210" height="230" rx="10" fill="${C.white}" stroke="#E2D6C0" stroke-width="3"/><rect x="0" y="0" width="210" height="44" rx="10" fill="${i % 2 ? C.terraL : C.terra}"/></g>`).join("")}
  <g transform="translate(118,150)">${Array.from({ length: 20 }, (_, q) => `<rect x="${18 + (q % 5) * 38}" y="${62 + Math.floor(q / 5) * 38}" width="28" height="26" rx="5" fill="${C.plate}"/>`).join("")}
   <g stroke="${C.terra}" stroke-width="5" stroke-linecap="round">${Array.from({ length: 20 }, (_, q) => `<path d="M${22 + (q % 5) * 38},${84 + Math.floor(q / 5) * 38} l20,-18"/>`).join("")}</g></g>
  ${[[78, 560, .5], [160, 548, .52], [244, 556, .5], [326, 546, .52], [404, 558, .48]].map(([x, y, s], i) => P(tm[i % tm.length], x, y, s)).join("")}
  <rect x="-10" y="610" width="480" height="240" fill="${C.wood}"/><rect x="-10" y="610" width="480" height="18" fill="${C.woodD}"/>
 </g>${k.text(60, 92, p.before, { size: 42 })}</g>
 <path d="M470,60 L470,800" stroke="${C.inkSoft}" stroke-width="4" stroke-dasharray="4 16" stroke-linecap="round" opacity=".45"/>
 <g id="${id("now")}"><g filter="${R}">
  <g transform="translate(560,150) rotate(3)"><rect x="0" y="0" width="150" height="150" rx="10" fill="${C.white}" stroke="#E2D6C0" stroke-width="3"/><rect x="0" y="0" width="150" height="36" rx="10" fill="${C.teal}"/>
   ${Array.from({ length: 6 }, (_, q) => `<rect x="${16 + (q % 3) * 42}" y="${52 + Math.floor(q / 3) * 44}" width="34" height="32" rx="6" fill="${C.plate}"/>`).join("")}
   <g stroke="${C.teal}" stroke-width="5" stroke-linecap="round" fill="none">${[0, 1, 2, 3].map(q => `<path d="M${22 + (q % 3) * 42},${68 + Math.floor(q / 3) * 44} l7,7 l14,-16"/>`).join("")}</g></g>
  ${P(me, 650, 500, .9)}
  <rect x="470" y="610" width="480" height="240" fill="${C.wood}"/><rect x="470" y="610" width="480" height="18" fill="${C.woodD}"/>
  <g transform="translate(690,470)"><rect x="0" y="0" width="200" height="132" rx="12" fill="${C.ink}"/><rect x="12" y="12" width="176" height="108" rx="6" fill="${C.white}"/>
   <rect x="28" y="30" width="90" height="14" rx="7" fill="${C.ink}" opacity=".8"/><rect x="28" y="54" width="130" height="10" rx="5" fill="${C.inkSoft}" opacity=".3"/><rect x="28" y="84" width="70" height="24" rx="12" fill="${C.gold}"/></g>
  <path d="M664,610 L916,610 L940,622 L640,622Z" fill="${C.inkSoft}"/>
  ${k.arm("M600,540 Q580,600 650,612", me.shirt || "sage", 28)}${k.hand(656, 612, sk, 16)}
 </g>
 <g id="${id("spark")}" fill="${C.gold}"><path d="M900,420 l9,-26 l9,26 l26,9 l-26,9 l-9,26 l-9,-26 l-26,-9Z"/><path d="M860,360 l5,-14 l5,14 l14,5 l-14,5 l-5,14 l-5,-14 l-14,-5Z"/></g>
 ${k.text(520, 92, p.after, { size: 42 })}</g>
 </g></svg>`;
    },
    anim: (lt, L, $, p) => {
      const a = LN(L, p.revealLine, 1); const q = E.outCubic(prog(lt, a, 0.8)); const n = $("now"); n.style.opacity = q; n.setAttribute("transform", `translate(${(1 - q) * 40} 0)`);
      $("then").style.opacity = lerp(1, 0.55, E.inOut(prog(lt, a + 0.2, 0.8)));
      $("spark").style.opacity = clamp(prog(lt, a + 0.8, 0.3)) * (0.75 + 0.25 * Math.sin(lt * 3));
    },
  };

  I["kitchen-table"] = {
    w: 940, h: 840, cropV: 82,
    defaults: { note: ["One idea,", "who buys?"], noteSub: "Ask ten customers", view: "field", mug: "terra", noteLine: 1 },
    render: (p, k) => {
      const id = k.id, C = k.C, R = `url(#${id("rough")})`, me = p.person, sk = me.skin, sh = me.shirt || "sage";
      const field = `<rect x="120" y="90" width="410" height="300" fill="${C.sky}"/>
   <circle cx="440" cy="168" r="38" fill="${C.gold}"/>
   <path d="M120,300 Q240,236 360,278 T540,258 L540,390 L120,390Z" fill="${C.sageL}"/>
   <path d="M120,332 Q300,298 540,322 L540,390 L120,390Z" fill="${C.sage}"/>
   <g stroke="${C.sageD}" stroke-width="5" stroke-linecap="round" opacity=".7"><path d="M150,356 l40,-4"/><path d="M230,350 l44,-3"/><path d="M320,347 l44,-1"/><path d="M410,348 l44,1"/><path d="M175,372 l44,-3"/><path d="M270,367 l46,-2"/><path d="M370,365 l46,0"/></g>
   <g transform="translate(206,268)"><rect x="0" y="12" width="44" height="26" fill="${C.wood}"/><rect x="-5" y="2" width="54" height="12" rx="3" fill="${C.gold}"/><rect x="3" y="12" width="5" height="26" fill="${C.woodD}"/><rect x="36" y="12" width="5" height="26" fill="${C.woodD}"/></g>`;
      const street = `<rect x="120" y="90" width="410" height="300" fill="${C.sky}"/>
   <circle cx="200" cy="150" r="30" fill="${C.goldL}"/>
   <rect x="130" y="210" width="120" height="180" fill="${C.terraL}"/><rect x="250" y="176" width="130" height="214" fill="${C.sageL}"/><rect x="380" y="226" width="140" height="164" fill="${C.tealL}"/>
   ${[[150, 236], [196, 236], [272, 204], [324, 204], [272, 262], [324, 262], [402, 252], [456, 252]].map(([x, y]) => `<rect x="${x}" y="${y}" width="30" height="34" rx="4" fill="${C.white}" opacity=".85"/>`).join("")}
   <g>${Array.from({ length: 6 }, (_, i) => `<rect x="${380 + i * 23.3}" y="300" width="23.3" height="22" fill="${i % 2 ? C.white : C.terra}"/>`).join("")}</g>
   <rect x="300" y="320" width="40" height="70" rx="4" fill="${C.ink}" opacity=".75"/><rect x="120" y="372" width="410" height="18" fill="${C.floor}"/>`;
      const n = p.note || [];
      return `<svg viewBox="0 0 940 840"><defs>${k.ROUGH(id("rough"))}<clipPath id="${id("win")}"><rect x="132" y="102" width="386" height="276" rx="8"/></clipPath></defs>
 <g id="${id("cam")}"><g filter="${R}">
  <rect x="110" y="80" width="430" height="320" rx="20" fill="${C.white}"/>
  <g clip-path="url(#${id("win")})">${p.view === "street" ? street : field}</g>
  <rect x="322" y="102" width="6" height="276" fill="${C.white}"/><rect x="132" y="236" width="386" height="6" fill="${C.white}"/>
  <rect x="94" y="394" width="462" height="18" rx="7" fill="${C.rule}"/>
  <g transform="translate(212,394)"><path d="M-26,0 L26,0 L20,-44 L-20,-44Z" fill="${C.terra}"/><rect x="-24" y="-52" width="48" height="10" rx="3" fill="${C.terraD}"/>
   <path d="M0,-52 C0,-74 2,-84 0,-96" stroke="${C.sageD}" stroke-width="5" fill="none" stroke-linecap="round"/>
   <path d="M0,-84 C-22,-96 -30,-80 -34,-74 C-18,-70 -6,-74 0,-84Z" fill="${C.sage}"/><path d="M0,-92 C18,-108 30,-96 34,-90 C20,-82 8,-84 0,-92Z" fill="${C.sage}"/></g>
  <g transform="translate(70,96)"><rect x="0" y="0" width="16" height="250" rx="6" fill="${C.terraL}"/></g>
 </g>
 <g id="${id("note")}" transform="translate(718,214) rotate(6)">
  <rect x="-118" y="-102" width="236" height="210" fill="${C.noteShadow}" transform="translate(5,9)" opacity=".55"/>
  <rect x="-118" y="-102" width="236" height="210" fill="${C.goldL}"/>
  <rect x="-40" y="-116" width="80" height="26" fill="${C.white}" opacity=".65" transform="rotate(-4)"/>
  ${n[0] ? k.text(-92, -30, n[0], { size: 36 }) : ""}${n[1] ? k.text(-92, 16, n[1], { size: 36 }) : ""}
  <path d="M-92,34 C-50,28 -10,40 70,30" fill="none" stroke="${C.terra}" stroke-width="6" stroke-linecap="round"/>
  ${p.noteSub ? k.text(-92, 78, p.noteSub, { size: 21, w: 430, col: C.inkSoft }) : ""}
 </g>
 <g filter="${R}">
  ${P(me, 470, 470, 1.04)}
  <rect x="-10" y="598" width="960" height="250" fill="${C.wood}"/><rect x="-10" y="598" width="960" height="20" fill="${C.woodD}"/>
  <g stroke="${C.woodD}" stroke-width="4" opacity=".35" fill="none"><path d="M40,700 C200,690 300,712 460,700"/><path d="M560,760 C680,750 800,770 920,756"/><path d="M60,800 C180,792 280,806 380,798"/></g>
  <ellipse cx="480" cy="778" rx="230" ry="16" fill="${C.woodD}" opacity=".45"/>
  <path d="M296,644 L476,634 L476,766 L284,778Z" fill="${C.white}"/><path d="M484,634 L664,644 L676,778 L484,766Z" fill="#FBF8F1"/>
  <g stroke="#BFD9D5" stroke-width="3"><path d="M304,672 L470,664"/><path d="M302,700 L470,692"/><path d="M300,728 L470,720"/><path d="M298,756 L470,748"/>
   <path d="M492,664 L660,672"/><path d="M492,692 L662,700"/><path d="M492,720 L664,728"/><path d="M492,748 L666,756"/></g>
  <g stroke="${C.ink}" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round">
   <path d="M328,742 L328,700 L398,696 L398,738"/><path d="M318,704 L344,680 L384,678 L410,698"/><path d="M340,740 L340,716 L360,715 L360,739"/>
   <path d="M420,672 q10,-8 22,0 t22,0" stroke="${C.terra}"/>
   <path d="M500,670 l18,-1"/><path d="M528,671 l90,2" opacity=".55"/><path d="M500,698 l18,-1"/><path d="M528,699 l70,2" opacity=".55"/><path d="M500,726 l18,-1"/><path d="M528,727 l100,2" opacity=".55"/>
  </g>
  <g fill="${C.inkSoft}">${[0, 1, 2, 3, 4].map(i => `<circle cx="480" cy="${652 + i * 24}" r="4.5"/>`).join("")}</g>
  ${k.arm("M402,520 Q350,600 392,672", sh)}${k.hand(398, 676, sk)}
  ${k.arm("M538,520 Q600,590 560,654", sh)}
  <g id="${id("pencil")}"><g transform="translate(560,654) rotate(-38)"><rect x="-8" y="-70" width="16" height="78" rx="3" fill="${C.gold}"/><path d="M-8,8 L8,8 L0,24Z" fill="${C.wood}"/><path d="M-3,18 L3,18 L0,24Z" fill="${C.ink}"/><rect x="-8" y="-78" width="16" height="12" rx="3" fill="${C.terraL}"/></g>${k.hand(560, 654, sk)}</g>
  <g transform="translate(776,630)"><rect x="0" y="0" width="86" height="96" rx="14" fill="${k.col(p.mug)}"/><path d="M86,24 C120,24 120,72 86,72" fill="none" stroke="${k.col(p.mug)}" stroke-width="13"/><rect x="0" y="0" width="86" height="14" rx="7" fill="#000" opacity=".12"/><path d="M18,48 l50,0" stroke="${C.white}" stroke-width="6" stroke-linecap="round" opacity=".5"/></g>
 </g>
 ${steam(id("steam"), 800, 836, 600)}
 </g></svg>`;
    },
    anim: (lt, L, $, p) => {
      steamAnim($("steam"), lt);
      const a = LN(L, p.noteLine, 1) + 0.3; const n = $("note"); const q = E.outBack(prog(lt, a, 0.55));
      n.setAttribute("transform", `translate(718,${214 - 40 * (1 - q)}) rotate(${6 + 10 * (1 - q)}) scale(${lerp(.6, 1, q)})`); n.style.opacity = clamp(prog(lt, a, 0.2));
      $("pencil").setAttribute("transform", `translate(${3 * Math.sin(lt * 7)} ${2 * Math.cos(lt * 9)})`);
    },
    cues: (L, p) => [{ at: LN(L, p.noteLine, 1) + 0.35, kind: "tap" }],
  };

  I["corkboard"] = {
    w: 940, h: 840, cropV: 60,
    defaults: { notes: ["An app", "A blog", "Classes", "Weekly box", "Events"], pick: 3, crossLine: 1, ringLine: 2,
      coach: { skin: 3, style: "bun", shirt: "teal" }, peers: [{ skin: 1, hair: "brown", style: "curly", shirt: "terraL" }, null, { skin: 1, style: "cap", shirt: "goldL" }] },
    render: (p, k) => {
      const id = k.id, C = k.C, R = `url(#${id("rough")})`;
      const POS = [[170, 150, -4], [400, 140, 3], [630, 156, -2], [290, 320, 2], [530, 330, -3]];
      const cols = ["tealL", "terraL", "tealL", "goldL", "terraL"];
      const notes = p.notes.slice(0, 5), pick = p.pick, pk = POS[pick] || POS[3];
      const peers = (p.peers || []).map(s => s || p.person), coach = p.coach;
      return `<svg viewBox="0 0 940 840"><defs>${k.ROUGH(id("rough"))}</defs><g id="${id("cam")}"><g filter="${R}">
  <rect x="90" y="70" width="760" height="420" rx="22" fill="${C.woodD}"/><rect x="112" y="92" width="716" height="376" rx="12" fill="${C.cork}"/>
 </g>
 ${notes.map((t, i) => { const [x, y, r] = POS[i]; const c = i === pick ? "goldL" : cols[i]; return `
  <g transform="translate(${x + 90},${y + 60}) rotate(${r})"><rect x="-94" y="-62" width="188" height="124" fill="${k.col(c)}"/><circle cx="0" cy="-50" r="8" fill="${C.terra}"/>${k.text(0, 12, t, { size: 29, anchor: "middle" })}
  ${i === pick ? "" : `<path id="${id("x" + i)}" d="M-70,8 C-20,0 30,14 72,4" stroke="${C.ink}" stroke-width="5" fill="none" stroke-linecap="round" pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="1" opacity=".7"/>`}</g>`; }).join("")}
 <ellipse id="${id("ring")}" cx="${pk[0] + 90}" cy="${pk[1] + 60}" rx="140" ry="94" fill="none" stroke="${C.gold}" stroke-width="10" stroke-linecap="round" pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="1" transform="rotate(-5 ${pk[0] + 90} ${pk[1] + 60})"/>
 <g filter="${R}">
  ${P(coach, 780, 600, .92)}
  ${k.arm(`M720,640 Q640,560 ${pk[0] + 270},${pk[1] + 150}`, coach.shirt || "teal", 30)}${k.hand(pk[0] + 266, pk[1] + 146, coach.skin, 17)}
  <rect x="-10" y="740" width="960" height="120" fill="${C.wood}"/>
  ${P(peers[0] || p.person, 170, 700, .74)}${P(peers[1] || p.person, 370, 690, .82)}${P(peers[2] || p.person, 560, 704, .72)}
  <rect x="-10" y="770" width="960" height="90" fill="${C.wood}"/><rect x="-10" y="770" width="960" height="16" fill="${C.woodD}"/>
 </g></g></svg>`;
    },
    anim: (lt, L, $, p) => {
      const a = LN(L, p.crossLine, 1) + 0.6; let q = 0;
      for (let i = 0; i < 5; i++) { const x = $("x" + i); if (x) { x.style.strokeDashoffset = 1 - E.outCubic(prog(lt, a + q * 0.25, 0.4)); q++; } }
      $("ring").style.strokeDashoffset = 1 - E.outCubic(prog(lt, LN(L, p.ringLine, 2) - 0.2, 0.8));
    },
  };

  I["night-laptop"] = {
    w: 940, h: 840, cropV: 100,
    defaults: { goods: "produce", label: "Customer chats", tallyLine: 1, buttonLine: 0 },
    render: (p, k) => {
      const id = k.id, C = k.C, R = `url(#${id("rough")})`, me = p.person, sk = me.skin;
      return `<svg viewBox="0 0 940 840"><defs>${k.ROUGH(id("rough"))}<clipPath id="${id("win")}"><rect x="560" y="92" width="300" height="250" rx="8"/></clipPath></defs><g id="${id("cam")}"><g filter="${R}">
  <rect x="540" y="72" width="340" height="290" rx="20" fill="${C.white}"/>
  <g clip-path="url(#${id("win")})"><rect x="550" y="82" width="320" height="270" fill="${C.night}"/><circle cx="790" cy="150" r="30" fill="${C.goldL}"/><circle cx="804" cy="142" r="26" fill="${C.night}"/>
   <g fill="${C.goldL}"><circle cx="620" cy="130" r="4"/><circle cx="690" cy="170" r="3"/><circle cx="650" cy="220" r="3"/></g><path d="M550,300 Q680,260 870,290 L870,352 L550,352Z" fill="${C.nightL}"/></g>
  <g transform="translate(250,90)"><path d="M0,0 L0,70" stroke="${C.inkSoft}" stroke-width="5"/><path d="M-60,150 L60,150 L30,70 L-30,70Z" fill="${C.gold}"/><ellipse cx="0" cy="190" rx="120" ry="40" fill="${C.goldL}" opacity=".45"/></g>
  ${P(me, 240, 500, .95)}
  <rect x="-10" y="610" width="960" height="240" fill="${C.wood}"/><rect x="-10" y="610" width="960" height="20" fill="${C.woodD}"/>
  <g transform="translate(470,330)"><rect x="0" y="0" width="380" height="250" rx="18" fill="${C.ink}"/><rect x="16" y="16" width="348" height="218" rx="8" fill="${C.white}"/>
   <rect x="40" y="40" width="150" height="20" rx="10" fill="${C.ink}" opacity=".85"/><rect x="40" y="72" width="220" height="12" rx="6" fill="${C.inkSoft}" opacity=".35"/>
   <g transform="translate(40,100)"><rect x="0" y="0" width="120" height="96" rx="12" fill="${C.wood}"/>${k.small(p.goods, 58, 44, .95)}</g>
   <rect id="${id("btn")}" x="186" y="150" width="152" height="46" rx="23" fill="${C.gold}"/></g>
  <path d="M420,630 L900,630 L940,640 L380,640Z" fill="${C.inkSoft}"/>
  <g transform="translate(70,650) rotate(-4)"><rect x="0" y="0" width="300" height="160" rx="6" fill="${C.white}"/>
   <g stroke="${C.ink}" stroke-width="5" stroke-linecap="round" id="${id("tally")}">${[0, 1, 2, 3].map(i => `<path d="M${150 + i * 20},96 l0,46"/>`).join("")}<path d="M142,132 L226,104"/>${[0, 1].map(i => `<path d="M${248 + i * 20},96 l0,46"/>`).join("")}</g></g>
  ${k.arm("M300,540 Q330,600 360,640", me.shirt || "sage", 30)}${k.hand(362, 644, sk, 17)}
 </g>${p.label ? k.text(96, 712, p.label, { size: 30 }) : ""}</g></svg>`;
    },
    anim: (lt, L, $, p) => { $("btn").style.opacity = lt > LN(L, p.buttonLine, 0) + 1.4 ? 1 : 0.4; $("tally").style.opacity = clamp(prog(lt, LN(L, p.tallyLine, 1) + 0.5, 0.4)); },
  };

  I["market-stall-phone"] = {
    w: 940, h: 840, cropV: 60,
    defaults: { goods: "produce", sign: "Saturday pickup", order: { title: "New order", line1: "1 weekly box", line2: "Pickup on Saturday" }, buzzLine: 0, awning: ["gold", "white"], apron: "terra" },
    render: (p, k) => {
      const id = k.id, C = k.C, R = `url(#${id("rough")})`, me = Object.assign({}, p.person, { mood: "wow" }), sk = me.skin;
      if (me.apron == null && p.apron) me.apron = p.apron;
      const aw = p.awning.map(c => k.col(c)), o = p.order || {};
      return `<svg viewBox="0 0 940 840"><defs>${k.ROUGH(id("rough"))}</defs><g id="${id("cam")}"><g filter="${R}">
  <rect x="0" y="0" width="940" height="840" fill="${C.sky}"/>
  <circle cx="800" cy="120" r="54" fill="${C.gold}"/>
  <path d="M0,560 Q200,500 420,540 T940,520 L940,840 L0,840Z" fill="${C.sageL}"/>
  <rect x="0" y="740" width="940" height="100" fill="${C.sage}"/>
  <rect x="96" y="290" width="24" height="470" fill="${C.woodD}"/><rect x="820" y="290" width="24" height="470" fill="${C.woodD}"/>
  <rect x="70" y="226" width="800" height="28" rx="8" fill="${C.terra}"/>
  ${Array.from({ length: 14 }, (_, i) => `<rect x="${74 + i * 56.5}" y="252" width="57" height="48" fill="${aw[i % 2]}"/>`).join("")}
  ${Array.from({ length: 14 }, (_, i) => `<path d="M${74 + i * 56.5},298 a28.25,28.25 0 0 0 56.5,0Z" fill="${aw[i % 2]}"/>`).join("")}
  ${P(me, 296, 520, 1.0)}
 </g>
 <g id="${id("phone")}"><g filter="${R}">${k.arm("M352,560 Q430,560 448,486", me.shirt || "sage", 32)}</g>
  <g transform="translate(452,430) rotate(-9)"><rect x="-56" y="-96" width="112" height="192" rx="20" fill="${C.ink}"/><rect x="-46" y="-82" width="92" height="166" rx="10" fill="${C.white}"/>
   <circle cx="0" cy="-16" r="30" fill="${C.teal}"/><path d="M-13,-16 l9,10 l18,-20" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
   <rect x="-28" y="30" width="56" height="10" rx="5" fill="${C.inkSoft}" opacity=".4"/><rect x="-20" y="50" width="40" height="10" rx="5" fill="${C.inkSoft}" opacity=".25"/></g>
  ${k.hand(444, 500, sk, 21)}
 </g>
 <g id="${id("buzz")}" fill="none" stroke="${C.goldD}" stroke-width="6" stroke-linecap="round"><path d="M374,370 q-16,30 0,60"/><path d="M352,354 q-24,46 0,92"/><path d="M530,352 q16,30 0,60"/><path d="M552,336 q24,46 0,92"/></g>
 <g filter="${R}">
  <rect x="64" y="600" width="812" height="150" rx="10" fill="${C.wood}"/><rect x="64" y="600" width="812" height="20" rx="6" fill="${C.woodD}"/>
  ${k.crates(p.goods)}
  ${p.sign ? `<g transform="translate(300,676) rotate(-2)"><rect x="-150" y="-44" width="300" height="88" rx="8" fill="${C.white}"/></g>` : ""}
 </g>
 ${p.sign ? k.text(300, 688, p.sign, { size: 38, anchor: "middle", rot: -2 }) : ""}
 <g id="${id("bubble")}"><g transform="translate(686,342)">
  <path d="M-192,-74 Q-192,-96 -170,-96 L170,-96 Q192,-96 192,-74 L192,70 Q192,92 170,92 L-110,92 L-150,130 L-146,92 L-170,92 Q-192,92 -192,70Z" fill="${C.white}"/>
  <path d="M-192,-74 Q-192,-96 -170,-96 L170,-96 Q192,-96 192,-74 L192,70 Q192,92 170,92 L-110,92 L-150,130 L-146,92 L-170,92 Q-192,92 -192,70Z" fill="none" stroke="${C.ink}" stroke-width="3" opacity=".12"/>
  <circle cx="-124" cy="-6" r="40" fill="${C.teal}"/><path d="M-142,-6 l12,13 l24,-27" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="-66" y="-22" font-family="${k.fonts.display}" font-size="40" font-weight="640" fill="${C.ink}">${esc(o.title || "")}</text>
  <text x="-66" y="22" font-family="${k.fonts.body}" font-size="26" font-weight="560" fill="${C.inkSoft}">${esc(o.line1 || "")}</text>
  <text x="-66" y="56" font-family="${k.fonts.body}" font-size="22" font-weight="500" fill="${C.inkSoft}" opacity=".8">${esc(o.line2 || "")}</text>
 </g></g>
 </g></svg>`;
    },
    anim: (lt, L, $, p) => {
      const b0 = LN(L, p.buzzLine, 0), b = lt >= b0 && lt < b0 + 1.7;
      const r = b ? 4 * Math.sin((lt - b0) * 48) * (1 - prog(lt, b0, 1.7)) : 0;
      $("phone").setAttribute("transform", `rotate(${r} 452 430)`);
      $("buzz").style.opacity = b ? 0.5 + 0.5 * Math.sin((lt - b0) * 20) : 0;
      const bt = b0 + 0.7, bp = E.outBack(prog(lt, bt, 0.55)), bu = $("bubble");
      bu.style.opacity = clamp(prog(lt, bt, 0.2)); bu.setAttribute("transform", `translate(540 470) scale(${lerp(.4, 1, bp)}) translate(-540 -470)`);
    },
    cues: (L, p) => { const b0 = LN(L, p.buzzLine, 0); return [{ at: b0, kind: "buzz", v: 1 }, { at: b0 + 0.85, kind: "buzz", v: 0.8 }, { at: b0 + 0.7, kind: "chime", note: 93, v: 0.8 }]; },
  };

  I["demo-stage"] = {
    w: 940, h: 840, cropV: 70,
    defaults: { goods: "produce", apron: "terra", curtain: "terra", audience: 6 },
    render: (p, k) => {
      const id = k.id, C = k.C, R = `url(#${id("rough")})`, me = Object.assign({}, p.person), sk = me.skin;
      if (me.apron == null && p.apron) me.apron = p.apron;
      const cu = k.col(p.curtain), n = Math.max(1, Math.min(8, p.audience));
      const seats = Array.from({ length: n }, (_, i) => 80 + i * (710 / Math.max(1, n - 1)));
      const sh = [C.teal, C.goldL, C.sage, C.terraL, C.inkSoft, C.gold], hs = [[C.hair, C.skin1], [C.hair2, C.skin2], [C.hair, C.skin3], [C.hair2, C.skin1], [C.hair, C.skin2], [C.hair, C.skin3]];
      return `<svg viewBox="0 0 940 840"><defs>${k.ROUGH(id("rough"))}</defs><g id="${id("cam")}"><g filter="${R}">
  <rect x="0" y="0" width="940" height="840" fill="${C.cream}"/>
  <path d="M0,0 L170,0 C150,200 170,420 140,640 L0,640Z" fill="${cu}"/><path d="M940,0 L770,0 C790,200 770,420 800,640 L940,640Z" fill="${cu}"/>
  <path d="M40,60 Q470,150 900,60" fill="none" stroke="${C.inkSoft}" stroke-width="3"/>
  ${Array.from({ length: 11 }, (_, i) => { const x = 80 + i * 78, y = 60 + Math.sin(Math.PI * (x - 40) / 860) * 88; const col = [C.gold, C.teal, C.terraL][i % 3]; return `<path d="M${x - 26},${y - 2} L${x + 26},${y + 2} L${x},${y + 46}Z" fill="${col}"/>`; }).join("")}
  <rect x="0" y="560" width="940" height="110" fill="${C.woodD}"/><rect x="0" y="560" width="940" height="18" fill="${C.wood}"/>
  <g transform="translate(600,270)"><path d="M20,0 L-30,300 M140,0 L190,300 M80,0 L80,300" stroke="${C.woodD}" stroke-width="10" stroke-linecap="round"/><rect x="-20" y="-20" width="200" height="190" rx="8" fill="${C.white}"/>
   <g transform="translate(30,40)"><rect x="0" y="40" width="100" height="56" fill="${C.wood}"/><rect x="-10" y="20" width="120" height="24" rx="5" fill="${C.gold}"/>${k.small(p.goods, 48, 74, .75)}</g>
   <path d="M10,150 L150,150" stroke="${C.teal}" stroke-width="8" stroke-linecap="round"/></g>
  ${P(me, 400, 360, 1.0)}
  ${k.arm("M470,400 Q540,380 590,330", me.shirt || "sage", 32)}${k.hand(594, 326, sk)}
  <rect x="0" y="560" width="940" height="20" fill="${C.wood}"/><rect x="0" y="576" width="940" height="94" fill="${C.woodD}"/>
  <rect x="0" y="670" width="940" height="170" fill="${C.floor}"/>
  ${seats.map((x, i) => `<g transform="translate(${x},${770 + (i % 2) * 16})"><path d="M-70,90 L-70,40 Q-70,0 -30,0 L30,0 Q70,0 70,40 L70,90Z" fill="${sh[i % 6]}"/><circle cx="0" cy="-36" r="44" fill="${hs[i % 6][0]}"/></g>`).join("")}
 </g></g></svg>`;
    },
  };

  I["calendar-wall"] = {
    w: 940, h: 840, cropV: 40,
    defaults: { year: "2029", months: ["January", "February", "March", "April", "May", "June"], marked: [{ month: 1, label: "Feb 26", sub: "Showcase" }, { month: 5, label: "June 11", sub: "Showcase" }],
      people: [{ skin: 1, hair: "brown", style: "short", shirt: "navy", glasses: true }, { skin: 2, style: "long", shirt: "terra" }], mug: "", mugColor: "teal", markLine: 1 },
    render: (p, k) => {
      const id = k.id, C = k.C, R = `url(#${id("rough")})`, ms = p.months.slice(0, 6), mk = (p.marked || []).slice(0, 3);
      const isM = (c, r) => mk.some(m => m.month === c && (m.row ?? 3) === r), pp = p.people || [];
      // keep people and the mug out from under the date notes (each note spans about +-94 px around its month; heads are about 45 px wide each side)
      const blocked = mk.map(m => [157 + m.month * 125 - 94, 157 + m.month * 125 + 94]);
      const free = (a0, a1, extra = []) => blocked.concat(extra).every(([b0, b1]) => a1 < b0 || a0 > b1);
      const pairs = [[126, 256], [330, 460], [480, 610], [650, 780]];
      const pr = pairs.find(([x1, x2]) => free(x1 - 45, x2 + 45)) || pairs[0];
      const mx = [560, 700, 140, 330, 40].find(x => free(x, x + 128, [[pr[0] - 70, pr[1] + 64]])) ?? 560;
      return `<svg viewBox="0 0 940 840"><defs>${k.ROUGH(id("rough"))}</defs><g id="${id("cam")}"><g filter="${R}">
  <rect x="70" y="70" width="800" height="440" rx="18" fill="${C.white}"/><rect x="70" y="70" width="800" height="76" rx="18" fill="${C.terra}"/><rect x="70" y="120" width="800" height="26" fill="${C.terra}"/>
  ${[300, 640].map(x => `<rect x="${x}" y="52" width="16" height="40" rx="8" fill="${C.inkSoft}"/>`).join("")}
 </g>
 ${k.text(104, 124, p.year, { size: 44, it: false, w: 640, col: C.white })}
 ${ms.map((m, i) => `<text x="${157 + i * 125}" y="194" text-anchor="middle" font-family="${k.fonts.body}" font-size="22" font-weight="600" fill="${C.inkSoft}">${esc(m)}</text>`).join("")}
 ${Array.from({ length: 24 }, (_, q) => { const c = q % 6, r = Math.floor(q / 6), x = 112 + c * 125, y = 216 + r * 68, demo = isM(c, r);
   return `<g id="${id("b" + q)}"><rect x="${x}" y="${y}" width="90" height="54" rx="9" fill="${demo ? C.goldL : C.plate}"/>${demo ? `<path d="M${x + 45},${y + 12} l6,12 l13,2 l-10,9 l3,13 l-12,-7 l-12,7 l3,-13 l-10,-9 l13,-2Z" fill="${C.goldD}"/>` : `<path d="M${x + 30},${y + 28} l10,10 l20,-22" fill="none" stroke="${C.teal}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`}</g>`; }).join("")}
 ${mk.map((m, i) => { const cx = 157 + m.month * 125, cy = 216 + (m.row ?? 3) * 68 + 27; return `<ellipse id="${id("r" + i)}" cx="${cx}" cy="${cy}" rx="62" ry="42" fill="none" stroke="${C.gold}" stroke-width="8" stroke-linecap="round" pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="1" transform="rotate(-6 ${cx} ${cy})"/>`; }).join("")}
 ${mk.map((m, i) => `<g id="${id("s" + i)}"><rect x="-94" y="-46" width="188" height="104" fill="${C.noteShadow}" opacity=".5" transform="translate(4,7)"/><rect x="-94" y="-46" width="188" height="104" fill="${C.goldL}"/><rect x="-34" y="-58" width="68" height="22" fill="${C.white}" opacity=".65"/>${k.text(0, -4, m.label || "", { size: 32, anchor: "middle", w: 600 })}${k.text(0, 36, m.sub || "", { size: 26, anchor: "middle", col: C.inkSoft })}</g>`).join("")}
 <g filter="${R}">
  ${pp[0] ? P(pp[0], pr[0], 668, .82) : ""}
  ${pp[1] ? P(pp[1], pr[1], 676, .78) : ""}
  <rect x="-10" y="740" width="960" height="110" fill="${C.wood}"/><rect x="-10" y="740" width="960" height="16" fill="${C.woodD}"/>
  ${k.mug(mx, 640, p.mugColor, 128, 104)}
 </g>
 ${p.mug ? k.text(mx + 64, 708, p.mug, { size: 24, anchor: "middle", col: C.white, w: 600 }) : ""}
 ${steam(id("steam"), mx + 40, mx + 80, 618)}
 </g></svg>`;
    },
    anim: (lt, L, $, p) => {
      for (let q = 0; q < 24; q++) { const c = q % 6, r = Math.floor(q / 6); $("b" + q).style.opacity = clamp(prog(lt, 0.5 + (c * 4 + r) * 0.06, 0.25)); }
      const a = LN(L, p.markLine, 1);
      (p.marked || []).slice(0, 3).forEach((m, i) => {
        $("r" + i).style.strokeDashoffset = 1 - E.outCubic(prog(lt, a + 0.2 + i * 0.5, 0.6));
        const st = $("s" + i), q = E.outBack(prog(lt, a + 0.4 + i * 0.5, 0.5)), x = 157 + m.month * 125, rot = i % 2 ? 4 : -4;
        st.style.opacity = clamp(prog(lt, a + 0.4 + i * 0.5, 0.15));
        st.setAttribute("transform", `translate(${x},${592 - 30 * (1 - q)}) rotate(${rot + 8 * (1 - q)}) scale(${lerp(.6, 1, q)})`);
      });
      steamAnim($("steam"), lt);
    },
    cues: (L, p) => (p.marked || []).slice(0, 3).map((m, i) => ({ at: LN(L, p.markLine, 1) + 0.45 + i * 0.5, kind: "chime", note: 90 + 2 * i, v: 0.5 })),
  };

  /* ---------------------------------------------------------------- who tiles (380 x 330) */
  I["watering-can"] = {
    w: 380, h: 330, defaults: { pots: 3, can: "teal", pot: "terra" },
    render: (p, k) => {
      const id = k.id, C = k.C, n = Math.max(1, Math.min(4, p.pots)), xs = n === 1 ? [190] : Array.from({ length: n }, (_, i) => 90 + i * 200 / (n - 1));
      const can = k.col(p.can);
      return `<svg viewBox="0 0 380 330"><defs>${k.ROUGH(id("rough"))}</defs><g filter="url(#${id("rough")})">
   <rect x="0" y="250" width="380" height="80" fill="${C.sageL}"/>
   ${xs.map((x, i) => `<g transform="translate(${x},252)"><path d="M-30,0 L30,0 L24,-48 L-24,-48Z" fill="${k.col(p.pot)}"/><path d="M0,-48 L0,${-84 - i * 14}" stroke="${C.sageD}" stroke-width="5" stroke-linecap="round"/><path d="M0,${-72 - i * 14} C-22,${-86 - i * 14} -30,${-70 - i * 14} -34,${-64 - i * 14} C-16,${-60 - i * 14} -6,${-64 - i * 14} 0,${-72 - i * 14}Z" fill="${C.sage}"/><path d="M0,${-80 - i * 14} C20,${-98 - i * 14} 30,${-84 - i * 14} 34,${-78 - i * 14} C20,${-72 - i * 14} 8,${-74 - i * 14} 0,${-80 - i * 14}Z" fill="${C.sage}"/></g>`).join("")}
   <g transform="translate(250,70) rotate(18)"><rect x="-56" y="-34" width="112" height="76" rx="18" fill="${can}"/><path d="M-56,-10 L-130,30 L-124,40 L-56,14Z" fill="${can}"/><path d="M56,-20 C100,-20 100,30 56,30" fill="none" stroke="${can}" stroke-width="12"/><rect x="-20" y="-46" width="40" height="14" rx="6" fill="#000" opacity=".15"/></g>
   <g fill="${C.blue}"><ellipse cx="128" cy="128" rx="5" ry="9"/><ellipse cx="112" cy="150" rx="5" ry="9"/><ellipse cx="140" cy="160" rx="5" ry="9"/><ellipse cx="122" cy="178" rx="5" ry="9"/></g></g></svg>`;
    },
  };

  I["schoolhouse"] = {
    w: 380, h: 330, defaults: { roof: "terra", flag: "gold", people: [{ skin: 3, style: "short", shirt: "gold" }, { skin: 1, hair: "brown", style: "bun", shirt: "teal" }] },
    render: (p, k) => {
      const id = k.id, C = k.C, pp = p.people || [];
      return `<svg viewBox="0 0 380 330"><defs>${k.ROUGH(id("rough"))}</defs><g filter="url(#${id("rough")})">
   <rect x="0" y="262" width="380" height="68" fill="${C.sageL}"/>
   <path d="M70,140 L190,60 L310,140Z" fill="${k.col(p.roof)}"/><rect x="86" y="138" width="208" height="126" fill="${C.white}"/>
   <rect x="166" y="180" width="48" height="84" rx="24" fill="${C.ink}" opacity=".85"/><circle cx="204" cy="224" r="4" fill="${C.gold}"/>
   <rect x="104" y="166" width="44" height="40" rx="6" fill="${C.tealL}"/><rect x="232" y="166" width="44" height="40" rx="6" fill="${C.tealL}"/>
   <path d="M190,60 L190,22" stroke="${C.inkSoft}" stroke-width="5"/><path d="M192,22 L236,32 L192,44Z" fill="${k.col(p.flag)}"/>
   <rect x="150" y="262" width="80" height="10" rx="4" fill="${C.rule}"/>
   ${pp[0] ? P(pp[0], 318, 236, .4) : ""}${pp[1] ? P(pp[1], 60, 240, .38) : ""}</g></svg>`;
    },
  };

  I["whiteboard-duo"] = {
    w: 380, h: 330, defaults: { people: [{ skin: 1, hair: "brown", style: "short", shirt: "navy", glasses: true }, { skin: 2, style: "long", shirt: "terra" }] },
    render: (p, k) => {
      const id = k.id, C = k.C, a = (p.people || [])[0], b = (p.people || [])[1];
      return `<svg viewBox="0 0 380 330"><defs>${k.ROUGH(id("rough"))}</defs><g filter="url(#${id("rough")})">
   <rect x="0" y="270" width="380" height="60" fill="${C.wood}"/>
   <g transform="translate(150,40)"><path d="M20,0 L-20,240 M180,0 L220,240" stroke="${C.woodD}" stroke-width="10" stroke-linecap="round"/><rect x="-10" y="-10" width="220" height="170" rx="10" fill="${C.white}"/>
    <g fill="none" stroke="${C.ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M20,120 C50,120 50,70 90,70 S140,40 180,30"/></g>
    <circle cx="20" cy="120" r="10" fill="${C.gold}"/><circle cx="90" cy="70" r="10" fill="${C.gold}"/><circle cx="180" cy="30" r="12" fill="${C.teal}"/></g>
   ${a ? P(a, 84, 196, .72) + k.arm("M124,226 Q160,190 182,160", a.shirt || "navy", 24) + k.hand(184, 156, a.skin, 13) : ""}
   ${b ? P(b, 300, 214, .64) + k.arm("M262,240 Q232,214 226,186", b.shirt || "terra", 22) + k.hand(225, 182, b.skin, 12) : ""}</g></svg>`;
    },
  };

  I["founders-trio"] = {
    w: 380, h: 330, defaults: { goods: "produce", people: [null, { skin: 3, style: "curly", shirt: "goldL" }, { skin: 1, hair: "brown", style: "cap", shirt: "teal" }] },
    render: (p, k) => {
      const id = k.id, C = k.C, pp = (p.people || []).map(s => s || Object.assign({ apron: "terra" }, p.person));
      return `<svg viewBox="0 0 380 330"><defs>${k.ROUGH(id("rough"))}</defs><g filter="url(#${id("rough")})">
   ${pp[0] ? P(pp[0], 84, 200, .62) : ""}${pp[1] ? P(pp[1], 192, 184, .66) : ""}${pp[2] ? P(pp[2], 300, 204, .6) : ""}
   <rect x="0" y="262" width="380" height="68" fill="${C.wood}"/><rect x="0" y="262" width="380" height="12" fill="${C.woodD}"/>
   <rect x="40" y="226" width="90" height="40" rx="5" fill="${C.woodD}"/>${k.small(p.goods, 86, 226, .8)}
   <rect x="150" y="214" width="96" height="52" rx="6" fill="${C.ink}"/><rect x="158" y="220" width="80" height="38" rx="3" fill="${C.white}"/><rect x="138" y="262" width="120" height="8" rx="3" fill="${C.inkSoft}"/>
   <rect x="270" y="218" width="60" height="48" rx="6" fill="${C.white}"/><path d="M280,234 l40,0 M280,248 l28,0" stroke="${C.ink}" stroke-width="4" stroke-linecap="round"/></g></svg>`;
    },
  };

  /* ---------------------------------------------------------------- cover (260 x 230) */
  I["sprout"] = {
    w: 260, h: 230, defaults: { pot: "terra", leaf: "sage" },
    render: (p, k) => {
      const id = k.id, C = k.C;
      return `<svg viewBox="0 0 260 230"><defs>${k.ROUGH(id("rough"))}</defs><g filter="url(#${id("rough")})">
  <ellipse cx="130" cy="214" rx="96" ry="10" fill="#E3D6BE"/>
  <path d="M84,214 L176,214 L166,140 L94,140Z" fill="${k.col(p.pot)}"/><rect x="86" y="128" width="88" height="18" rx="5" fill="${k.col(p.rim ?? (p.pot === "terra" ? "terraD" : p.pot))}"/>
  <path id="${id("stem")}" d="M130,130 C130,96 134,80 130,52" stroke="${C.sageD}" stroke-width="7" fill="none" stroke-linecap="round" pathLength="1" stroke-dasharray="1 1"/>
  <g id="${id("l1")}"><path d="M130,96 C96,76 80,100 74,110 C100,116 118,110 130,96Z" fill="${k.col(p.leaf)}"/></g>
  <g id="${id("l2")}"><path d="M131,74 C160,46 182,64 188,72 C166,86 146,86 131,74Z" fill="${k.col(p.leaf)}"/></g></g></svg>`;
    },
    anim: (lt, L, $) => {
      $("stem").style.strokeDashoffset = 1 - E.outCubic(prog(lt, 0.1, 1.0));
      [["l1", 0.6, 130, 96], ["l2", 0.95, 131, 74]].forEach(([n, t0, x, y]) => { const q = E.outBack(prog(lt, t0, 0.6)); $(n).setAttribute("transform", `translate(${x} ${y}) scale(${q}) translate(${-x} ${-y})`); });
    },
  };

  /* ---------------------------------------------------------------- grid tiles (118 x 118) */
  I["mini"] = {   // a tiny generic person with a prop; i varies the look deterministically
    w: 118, h: 118, defaults: { i: 0 },
    render: (p, k) => {
      const C = k.C, i = p.i | 0;
      const skins = [C.skin1, C.skin2, C.skin3], shirts = [C.sage, C.teal, C.terraL, C.goldL, C.inkSoft, C.terra], styles = ["bob", "short", "bun", "curly", "cap"];
      const props = [`<rect x="66" y="74" width="34" height="26" rx="4" fill="${C.wood}"/>`, `<rect x="64" y="76" width="40" height="24" rx="3" fill="${C.ink}"/>`, `<circle cx="84" cy="86" r="14" fill="${C.terra}"/>`, `<rect x="68" y="66" width="28" height="34" rx="4" fill="${C.white}"/>`, ``];
      return `<svg viewBox="0 0 118 118">${k.person({ x: 52, y: 78, s: .42, skin: skins[i % 3], hair: i % 4 === 1 ? C.hair2 : C.hair, shirt: shirts[(i * 7) % 6], style: styles[(i * 3) % 5] })}${props[(i * 5) % 5]}</svg>`;
    },
  };
  I["stall-tile"] = {   // the example person at their stall, for the grid's example tile
    w: 118, h: 118, defaults: { goods: "produce", apron: "terra" },
    render: (p, k) => {
      const C = k.C, me = Object.assign({}, p.person); if (me.apron == null && p.apron) me.apron = p.apron;
      return `<svg viewBox="0 0 118 118"><rect width="118" height="118" fill="${C.sky}"/><rect x="0" y="86" width="118" height="32" fill="${C.sage}"/>
  <rect x="12" y="30" width="94" height="12" fill="${C.gold}"/>${P(me, 44, 76, .36)}
  <rect x="10" y="78" width="98" height="18" fill="${C.wood}"/>${k.small(p.goods, 88, 74, .38)}</svg>`;
    },
  };

  /* instantiate: returns { svg, anim(lt, L), cues(L) } with ids scoped to uid */
  function make(spec, uid, hero, extra) {
    if (!spec) return null;
    const s = typeof spec === "string" ? { id: spec } : spec;
    const def = I[s.id]; if (!def) throw new Error("unknown illustration: " + s.id);
    const p = Object.assign({}, def.defaults || {}, s.params || {}, extra || {});
    if (!p.person) p.person = hero || k.hero;
    const kk = Object.assign({}, k, { id: (x) => uid + "-" + x });
    const cache = {}; const $ = (x) => cache[x] || (cache[x] = document.getElementById(uid + "-" + x));
    return {
      def, p, svg: def.render(p, kk), cropV: s.cropV ?? def.cropV ?? 0,
      anim: def.anim ? (lt, L) => def.anim(lt, L, $, p, kk) : null,
      cues: def.cues ? (L) => def.cues(L, p) : () => [],
    };
  }
  window.ILLUS = I; window.ILLUS_KIT = k; window.ILLUS_MAKE = make;
})();

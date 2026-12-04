// Storybook engine renderer.
//   node render.mjs frames  <config>[:v] <out-dir> t1 t2 ...       -> PNG stills at those seconds
//   node render.mjs settled <config>[:v] <out-dir>                  -> one PNG per page, text settled (page end - 0.6 s)
//   node render.mjs video   <config>[:v] <out.mp4> [pageId ...] [--wav track.wav]   (run cues + soundtrack.py first)
//                                                                    -> one MP4 per page in segments-<config>[-v]/, then concat
//                                                                       (all pages if no ids; listed ids are re-rendered and re-joined)
//   node render.mjs cues    <config> [cues.json]                    -> cues for soundtrack.py (default cues.<config>.json)
//   node render.mjs pace    <config> [pace.json]                    -> copy + page lengths for <skill>/tools/pace.py (default pace.<config>.json)
//   node render.mjs check   <config>[:v]                            -> orphans, safe zone, text-vs-art, pacing (both layouts if no :v/:h)
//   node render.mjs sheet   <in.mp4> <out.jpg> [n=16]               -> contact sheet of n in-between frames from an MP4
// Append :v to the config name (or pass --v) for the 1080x1920 layout. Serves this folder over local HTTP.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const FFMPEG = process.env.FFMPEG || "ffmpeg", FFPROBE = process.env.FFPROBE || "ffprobe";
const FPS = 30, PAR = 4;
const READY_MS = +(process.env.READY_TIMEOUT_MS || 30000);
// window.ready resolves true, or false with window.bootError set; a hang (missing font, stuck boot) times out.
async function waitReady(page, cfgName) {
  const r = await page.evaluate(ms => Promise.race([
    Promise.resolve(window.ready).then(ok => ({ ok, err: window.bootError })),
    new Promise(res => setTimeout(() => res({ timeout: true }), ms)),
  ]), READY_MS);
  if (r.timeout) throw new Error(`config.${cfgName}.js: page not ready after ${READY_MS / 1000}s (set READY_TIMEOUT_MS to wait longer)`);
  if (!r.ok || r.err) throw new Error(`config.${cfgName}.js failed to boot: ${r.err || "config missing"}`);
}
// pace.py lives in the skill's tools/ folder; after Step 0 copies an engine elsewhere, point PACE_PY at it.
const PACE_PY = process.env.PACE_PY || (fs.existsSync(path.join(DIR, "../../tools/pace.py")) ? path.resolve(DIR, "../../tools/pace.py") : "<skill>/tools/pace.py");

const MIME = { ".html": "text/html", ".js": "text/javascript", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".png": "image/png" };

const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf("--" + k); if (i < 0) return null; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const WAV = opt("wav");
let FORCE_V = false; { const i = argv.indexOf("--v"); if (i >= 0) { FORCE_V = true; argv.splice(i, 1); } }
const [mode, cfgArg, ...rest] = argv;
if (!mode || !cfgArg) { console.log("usage: node render.mjs frames|settled|video|cues|pace|check <config>[:v] ...  |  sheet <in.mp4> <out.jpg> [n]"); process.exit(1); }

function run(cmd, a) { const r = spawnSync(cmd, a, { stdio: ["ignore", "inherit", "inherit"] }); if (r.status !== 0) throw new Error(cmd + " failed"); }

if (mode === "sheet") {
  const [out, n = "16"] = rest; const N = +n;
  const dur = +spawnSync(FFPROBE, ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", cfgArg]).stdout.toString().trim();
  const frames = Array.from({ length: N }, (_, i) => Math.round(((i + 0.5) / N) * dur * FPS));
  const sel = frames.map(f => `eq(n\\,${f})`).join("+");
  const cols = 4, rows = Math.ceil(N / cols);
  const probe = spawnSync(FFPROBE, ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", cfgArg]).stdout.toString().trim().split(",").map(Number);
  const tw = probe[0] > probe[1] ? 480 : 270;
  run(FFMPEG, ["-y", "-loglevel", "error", "-i", cfgArg, "-vf", `select='${sel}',scale=${tw}:-1,tile=${cols}x${rows}:padding=4:color=white`, "-fps_mode", "passthrough", "-frames:v", "1", "-q:v", "3", out]);
  console.log("wrote", out, "frames", frames.join(" ")); process.exit(0);
}

const [cfg, fmt] = cfgArg.split(":");
const V = FORCE_V || fmt === "v";
const both = mode === "check" && !fmt && !FORCE_V;

const srv = await new Promise(res => {
  const s = http.createServer((req, rsp) => {
    const p = path.join(DIR, decodeURIComponent(new URL(req.url, "http://x").pathname));
    if (!p.startsWith(DIR)) { rsp.writeHead(403); return rsp.end(); }
    fs.readFile(p, (e, buf) => { if (e) { rsp.writeHead(404); return rsp.end(); } rsp.writeHead(200, { "content-type": MIME[path.extname(p)] || "application/octet-stream" }); rsp.end(buf); });
  }).listen(0, "127.0.0.1", () => res(s));
});
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ["--force-color-profile=srgb", "--hide-scrollbars"] });
async function openPage(vert = V) {
  const page = await browser.newPage({ viewport: vert ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  page.on("pageerror", e => console.error("pageerror:", e.message));
  page.on("response", r => { if (r.status() >= 400 && !r.url().endsWith("favicon.ico")) console.error("http", r.status(), r.url()); });
  await page.goto(`http://127.0.0.1:${srv.address().port}/index.html?c=${encodeURIComponent(cfg)}${vert ? "&v=1" : ""}`);
  await waitReady(page, cfg);
  return page;
}
async function renderSeg(page, sc, segdir) {
  const f0 = Math.round(sc.start * FPS), f1 = Math.round(sc.end * FPS);
  const out = path.join(segdir, sc.id + ".mp4"), tmp = out.replace(/\.mp4$/, ".tmp.mp4");
  // Chrome screenshots are full-range RGB; convert to TV-range BT.709 yuv420p so players don't crush or wash out.
  const ff = spawn(FFMPEG, ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS), "-i", "-",
    "-vf", "scale=in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p", "-c:v", "libx264", "-crf", "15", "-preset", "medium", "-pix_fmt", "yuv420p",
    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-r", String(FPS), tmp], { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise((res, rej) => ff.on("exit", c => c === 0 ? res() : rej(new Error("ffmpeg " + c))));
  for (let f = f0; f < f1; f++) {
    await page.evaluate(t => window.seek(t), f / FPS);
    const buf = await page.screenshot({ type: "jpeg", quality: 95 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once("drain", r));
  }
  ff.stdin.end(); await done; fs.renameSync(tmp, out);
  console.log(`${sc.id}: frames ${f0}-${f1 - 1} (${f1 - f0})`);
}

// Layout QA (port of the source tools/vcheck.mjs): one-word orphan lines, safe zone, text vs art, run at each page's settled time.
async function check(vert) {
  const page = await openPage(vert);
  const res = await page.evaluate(({ V }) => {
    const out = []; const SAFE = V ? { y0: 250, y1: 1500, x1: 940 } : { y0: 0, y1: 1080, x1: 1920 };
    for (const s of window.SCENES) {
      const t = s.end >= window.TOTAL ? window.TOTAL - 0.02 : s.end - 0.6; window.seek(t);
      const pageEl = document.getElementById("p-" + s.id); const issues = []; let textBottom = 0;
      const blocks = [...pageEl.querySelectorAll(".line,.chap,.title,.who-h,h3,.role p,.glabel b,.glabel span,.endline,.endsign,.sticky,.foot .lbl,.stamp")];
      for (const el of blocks) {
        if (getComputedStyle(el).display === "none") continue;
        const words = []; const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) { const n = walker.currentNode; const re = /[^\s ]+/g; let m; while ((m = re.exec(n.data))) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const rc = [...r.getClientRects()]; if (rc.length) words.push({ w: m[0], top: Math.round(rc[0].top) }); } }
        const lines = {}; words.forEach(w => { const k = Object.keys(lines).find(k => Math.abs(k - w.top) < 12) ?? w.top; (lines[k] = lines[k] || []).push(w.w); });
        const L = Object.values(lines);
        if (!el.matches(".stamp") && words.length > 2 && L.some(l => l.length === 1)) issues.push(`orphan in "${el.textContent.trim().slice(0, 50)}": ${JSON.stringify(L.map(l => l.join(" ")))}`);
        const rb = el.getBoundingClientRect();
        if (el.matches(".line,.foot .lbl")) textBottom = Math.max(textBottom, rb.bottom);
        if (rb.top < SAFE.y0 - 1 || rb.bottom > SAFE.y1 + 1 || rb.right > SAFE.x1 + 1 || rb.left < -1) issues.push(`outside safe zone: "${el.textContent.trim().slice(0, 30)}" [${rb.left | 0},${rb.top | 0} -> ${rb.right | 0},${rb.bottom | 0}]`);
        if (el.matches(".line")) el.dataset.rows = L.length;
        if (el.matches(".line,h3,.endline,.endsign,.title") && [...el.querySelectorAll(".w,.hl,b,span:not(.hl)")].some(c => c.getBoundingClientRect().right > rb.right + 2)) issues.push(`text overflows its column: "${el.textContent.trim().slice(0, 40)}"`);
      }
      for (const el of pageEl.querySelectorAll(".plate,.zwin,.role .pic,.center")) { const rb = el.getBoundingClientRect(); if (rb.width && (rb.top < SAFE.y0 - 1 || rb.bottom > SAFE.y1 + 1 || rb.right > SAFE.x1 + 1)) issues.push(`art outside safe zone: ${el.className} [${rb.left | 0},${rb.top | 0} -> ${rb.right | 0},${rb.bottom | 0}]`); }
      const plate = pageEl.querySelector(".plate,.zwin"); const pr = plate ? plate.getBoundingClientRect() : null;
      if (pr) { for (const el of pageEl.querySelectorAll(".line,.foot")) { const r = el.getBoundingClientRect(); if (r.right > pr.left && r.left < pr.right && r.bottom > pr.top && r.top < pr.bottom) issues.push(`text overlaps the picture: "${el.textContent.trim().slice(0, 30)}"`); } }
      const rows = [...pageEl.querySelectorAll(".line")].map(e => e.dataset.rows).join("+");
      out.push({ id: s.id, rows, size: s.fontSize, textBottom: Math.round(textBottom), cardTop: pr && Math.round(pr.top), gap: pr && V ? Math.round(pr.top - textBottom) : null, issues });
    }
    return { out, fails: window.TIMING_FAILS };
  }, { V: vert });
  await page.close();
  console.log(`\n== ${cfg} ${vert ? "9:16" : "16:9"} ==`);
  let n = 0;
  for (const r of res.out) { n += r.issues.length; console.log(`${r.id.padEnd(8)} rows ${String(r.rows || "-").padEnd(10)} ${r.size ? "size " + r.size + " " : ""}${r.gap != null ? "text-to-art gap " + r.gap : ""}${r.issues.length ? "\n   - " + r.issues.join("\n   - ") : ""}`); }
  if (res.fails.length) { n += res.fails.length; console.log("pacing (read-aloud-twice) fails:"); res.fails.forEach(f => console.log(`   - ${f.page}: "${f.line}" on screen ${f.have}s, needs ${f.need}s`)); }
  console.log(n ? `${n} issue(s)` : "no issues");
  return n;
}

let code = 0;
try {
  if (mode === "check") {
    if (both) { code = (await check(false)) + (await check(true)) ? 1 : 0; } else code = (await check(V)) ? 1 : 0;
  } else if (mode === "video") {
    const [outFile, ...ids] = rest; if (!outFile) throw new Error("video needs <out.mp4>");
    const segdir = path.join(DIR, `segments-${cfg}${V ? "-v" : ""}`); fs.mkdirSync(segdir, { recursive: true });
    const probe = await openPage();
    const scenes = await probe.evaluate(() => window.SCENES.map(s => ({ id: s.id, start: s.start, end: s.end })));
    await probe.close();
    const want = ids.length ? scenes.filter(s => ids.includes(s.id)) : scenes.filter(s => ids.length || true);
    if (ids.length && want.length !== ids.length) throw new Error("unknown page id in: " + ids.join(" "));
    const queue = [...want];
    await Promise.all(Array.from({ length: Math.min(PAR, queue.length) }, async () => {
      const page = await openPage();
      while (queue.length) await renderSeg(page, queue.shift(), segdir);
      await page.close();
    }));
    const missing = scenes.filter(s => !fs.existsSync(path.join(segdir, s.id + ".mp4")));
    if (missing.length) throw new Error("missing segments: " + missing.map(s => s.id).join(" "));
    fs.writeFileSync(path.join(segdir, "list.txt"), scenes.map(s => `file '${s.id}.mp4'`).join("\n"));
    const silent = WAV ? path.join(segdir, "video-only.mp4") : path.resolve(outFile);
    run(FFMPEG, ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", path.join(segdir, "list.txt"), "-c", "copy", "-movflags", "+faststart", silent]);
    if (WAV) {
      run(FFMPEG, ["-y", "-loglevel", "error", "-i", silent, "-i", WAV, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-shortest", "-movflags", "+faststart", path.resolve(outFile)]);
      fs.unlinkSync(silent);
    }
    console.log("wrote", outFile);
  } else {
    const page = await openPage();
    if (mode === "cues") {
      const data = await page.evaluate(() => ({ bpm: window.STORY.bpm || 120, total: window.TOTAL, music: window.MUSIC, scenes: window.SCENES, cues: window.CUES }));
      const out = rest[0] || path.join(DIR, `cues.${cfg}.json`);
      fs.writeFileSync(out, JSON.stringify(data, null, 1)); console.log(`wrote ${out}: ${data.cues.length} cues, ${data.total}s`);
    } else if (mode === "pace") {
      const data = await page.evaluate(() => window.PACE);
      const out = rest[0] || path.join(DIR, `pace.${cfg}.json`);
      fs.writeFileSync(out, JSON.stringify(data, null, 1)); console.log(`wrote ${out}. Check with: python3 ${PACE_PY} ${out}`);
    } else if (mode === "frames" || mode === "settled") {
      const outDir = path.resolve(rest[0] || "frames"); fs.mkdirSync(outDir, { recursive: true });
      let jobs;
      if (mode === "frames") jobs = rest.slice(1).map(t => [`t-${(+t).toFixed(2)}`, +t]);
      else jobs = (await page.evaluate(() => window.SCENES.map(s => [s.id, s.end >= window.TOTAL ? window.TOTAL - 0.05 : s.end - 0.6]))).map(([id, t], i) => [`${String(i).padStart(2, "0")}-${id}`, t]);
      for (const [name, t] of jobs) { await page.evaluate(t => window.seek(t), t); await page.screenshot({ path: path.join(outDir, name + ".png") }); console.log("wrote", name + ".png", "@", t.toFixed(2) + "s"); }
    } else { console.log("unknown mode", mode); code = 1; }
    await page.close();
  }
} catch (e) { console.error("error:", e.message); code = 1; }
finally { await browser.close(); srv.close(); }
process.exit(code);

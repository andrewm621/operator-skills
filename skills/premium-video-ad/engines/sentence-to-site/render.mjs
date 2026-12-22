// Render the "Sentence to site" walkthrough (engine: sentence). Config = config.<name>.js; add :v to the name for 9:16.
//   node render.mjs cues   [--c example]                 write cues.<name>.json for soundtrack.py (one file serves both layouts)
//   python3 soundtrack.py cues.<name>.json <name>.wav     then render, so the video step can mux it
//   node render.mjs frames 0 3.5 7.2 ... [--out frames] [--c example[:v]]
//   node render.mjs video  [seg00 seg03 ...] [--c example[:v]] [--wav <name>.wav] [--jobs 3]
//                                                          5 s segments in segments-<name>[-v]/; omit ids for all, then joins + muxes
//   node render.mjs join   [--c example[:v]] [--wav <name>.wav]   concat this config's segments 0..n-1 + mux the WAV
//   node render.mjs sheet  [--c example[:v]]              contact sheet of 16 in-between frames (from the MP4 when it exists)
// Outputs are named per config, so two configs (or a shorter cut) never mix segments, cues or audio.
// Set CHROME / FFMPEG / FFPROBE env vars on machines with other paths.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const ENGINE = "sentence-to-site";
const DIR = path.dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const FFMPEG = process.env.FFMPEG || "ffmpeg", FFPROBE = process.env.FFPROBE || "ffprobe";
const READY_MS = +(process.env.READY_TIMEOUT_MS || 30000);
const FPS = 30, SEG = 5;
const args = process.argv.slice(2);
const mode = args[0];
const opt = (k, d) => { const i = args.indexOf("--" + k); return i >= 0 ? args[i + 1] : d; };
const pos = args.slice(1).filter((a, i, all) => !a.startsWith("--") && !(i > 0 && all[i - 1].startsWith("--")));
const CFG = opt("c", "example");
const V = CFG.endsWith(":v"), BASE = CFG.replace(/:v$/, "");
const VW = V ? 1080 : 1920, VH = V ? 1920 : 1080;
const SEGDIR = path.join(DIR, `segments-${BASE}${V ? "-v" : ""}`);
const CUES = path.join(DIR, `cues.${BASE}.json`);
const WAV = path.resolve(opt("wav", path.join(DIR, `${BASE}.wav`)));
const OUTNAME = opt("name", `${BASE}-${ENGINE}`) + (V ? "-v" : "");

const MIME = { ".html": "text/html", ".js": "text/javascript", ".woff2": "font/woff2", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      const p = path.join(DIR, decodeURIComponent(new URL(req.url, "http://x").pathname));
      if (!p.startsWith(DIR)) { rsp.writeHead(403); return rsp.end(); }
      fs.readFile(p, (e, buf) => { if (e) { rsp.writeHead(404); return rsp.end(); } rsp.writeHead(200, { "content-type": MIME[path.extname(p)] || "application/octet-stream" }); rsp.end(buf); });
    }).listen(0, "127.0.0.1", () => res(srv));
  });
}

// window.ready resolves true, or false with window.bootError set; a hang (missing font, stuck boot) times out.
async function waitReady(page) {
  const r = await page.evaluate(ms => Promise.race([
    Promise.resolve(window.ready).then(ok => ({ ok, err: window.bootError })),
    new Promise(res => setTimeout(() => res({ timeout: true }), ms)),
  ]), READY_MS);
  if (r.timeout) throw new Error(`config.${BASE}.js: page not ready after ${READY_MS / 1000}s (set READY_TIMEOUT_MS to wait longer)`);
  if (!r.ok || r.err) throw new Error(`config.${BASE}.js failed to boot: ${r.err || "config missing"}`);
}
async function openPage(browser, port) {
  const page = await browser.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1 });
  page.on("pageerror", e => console.error("pageerror:", e.message));
  await page.goto(`http://127.0.0.1:${port}/index.html?c=${encodeURIComponent(CFG)}`);
  await waitReady(page);
  return page;
}
const shot = async (page, t) => { await page.evaluate(t => window.seek(t), t); return page.screenshot({ type: "jpeg", quality: 92 }); };

function run(cmd, a) { const r = spawnSync(cmd, a, { stdio: ["ignore", "inherit", "inherit"] }); if (r.status !== 0) throw new Error(cmd + " failed"); }
const segFile = idx => path.join(SEGDIR, `seg${String(idx).padStart(2, "0")}.mp4`);

async function renderSegment(page, idx, total) {
  const t0 = idx * SEG, t1 = Math.min(total, t0 + SEG);
  const n = Math.round((t1 - t0) * FPS);
  const out = segFile(idx), tmp = out.replace(/\.mp4$/, ".tmp.mp4");
  // Chrome screenshots are full range; encode TV-range BT.709 yuv420p so players don't crush or wash out.
  const ff = spawn(FFMPEG, ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS), "-i", "-",
    "-vf", "scale=in_range=full:out_range=tv,format=yuv420p", "-c:v", "libx264", "-crf", "16", "-preset", "veryfast", "-pix_fmt", "yuv420p",
    "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-r", String(FPS), tmp], { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise((res, rej) => ff.on("exit", c => c === 0 ? res() : rej(new Error("ffmpeg exit " + c))));
  for (let f = 0; f < n; f++) {
    const buf = await shot(page, t0 + f / FPS);
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once("drain", r));
  }
  ff.stdin.end(); await done;
  fs.renameSync(tmp, out);
  console.log(`seg${String(idx).padStart(2, "0")} ${t0}-${t1}s: ${n} frames`);
}

// Joins exactly segments 0..nseg-1 of this config (nseg from the manifest the video step writes), never whatever else is in the folder.
function join() {
  const mf = path.join(SEGDIR, "manifest.json");
  if (!fs.existsSync(mf)) throw new Error(`no ${path.relative(process.cwd(), mf)}; run video for --c ${CFG} first`);
  const { nseg } = JSON.parse(fs.readFileSync(mf, "utf8"));
  const segs = Array.from({ length: nseg }, (_, i) => segFile(i));
  const missing = segs.filter(f => !fs.existsSync(f));
  if (missing.length) throw new Error("missing segments: " + missing.map(f => path.basename(f)).join(" "));
  const list = path.join(SEGDIR, "list.txt");
  fs.writeFileSync(list, segs.map(s => `file '${s}'`).join("\n"));
  const silent = path.join(SEGDIR, "video-only.mp4"), out = path.join(DIR, OUTNAME + ".mp4");
  run(FFMPEG, ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", silent]);
  if (fs.existsSync(WAV)) {
    run(FFMPEG, ["-y", "-loglevel", "error", "-i", silent, "-i", WAV, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-shortest", "-movflags", "+faststart", out]);
    fs.rmSync(silent);
    console.log("wrote", path.relative(process.cwd(), out), "with", path.basename(WAV));
  } else { fs.renameSync(silent, out); console.log(`no ${path.basename(WAV)}; wrote ${path.relative(process.cwd(), out)} silent (run cues + soundtrack.py, then join)`); }
}

const srv = await serve();
const port = srv.address().port;
let browser;
try {
  if (mode === "join") { join(); }
  else if (!["frames", "cues", "sheet", "video"].includes(mode)) { console.log("usage: node render.mjs cues|frames|video|join|sheet [--c <config>[:v]]"); process.exitCode = 1; }
  else {
    browser = await chromium.launch({ executablePath: CHROME, args: ["--force-color-profile=srgb", "--hide-scrollbars"] });
    if (mode === "frames") {
      const out = path.resolve(opt("out", "frames")); fs.mkdirSync(out, { recursive: true });
      const page = await openPage(browser, port);
      for (const a of pos) { const t = parseFloat(a); fs.writeFileSync(path.join(out, `f_${t.toFixed(2).padStart(6, "0")}.jpg`), await shot(page, t)); }
      console.log("frames ->", out);
    } else if (mode === "cues") {
      const page = await openPage(browser, port);
      const data = await page.evaluate(() => ({ total: window.TOTAL, bpm: window.AD.bpm, timing: window.AD.timing, scenes: window.SCENES, cues: window.CUES }));
      fs.writeFileSync(CUES, JSON.stringify(data, null, 1));
      console.log(`${path.relative(process.cwd(), CUES)}: ${data.cues.length} cues, ${data.total}s. Next: python3 soundtrack.py ${path.basename(CUES)} ${BASE}.wav`);
    } else if (mode === "sheet") {
      // 16 in-between frames spread over this config's own runtime (off the exact segment boundaries).
      const mp4 = path.join(DIR, OUTNAME + ".mp4");
      const page = fs.existsSync(mp4) ? null : await openPage(browser, port);
      const total = page ? await page.evaluate(() => window.TOTAL)
        : +spawnSync(FFPROBE, ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp4]).stdout.toString().trim();
      const times = Array.from({ length: 16 }, (_, i) => +(total * (i + 0.5) / 16).toFixed(2));
      const out = path.join(DIR, `sheet-frames-${BASE}${V ? "-v" : ""}`); fs.mkdirSync(out, { recursive: true });
      const files = [];
      for (const t of times) {
        const f = path.join(out, `t${t.toFixed(2)}.jpg`);
        if (page) fs.writeFileSync(f, await shot(page, t));
        else run(FFMPEG, ["-y", "-loglevel", "error", "-ss", String(t), "-i", mp4, "-frames:v", "1", "-q:v", "2", f]);
        files.push(f);
      }
      const inputs = files.flatMap(f => ["-i", f]);
      const filt = files.map((_, i) => `[${i}:v]scale=${V ? "360:640" : "640:360"}[v${i}]`).join(";") +
        ";" + files.map((_, i) => `[v${i}]`).join("") + `xstack=inputs=${files.length}:layout=` + files.map((_, i) => (V ? `${(i % 8) * 360}_${Math.floor(i / 8) * 640}` : `${(i % 4) * 640}_${Math.floor(i / 4) * 360}`)).join("|") + "[o]";
      const sheet = path.join(DIR, `contact-${BASE}${V ? "-v" : ""}.jpg`);
      run(FFMPEG, ["-y", "-loglevel", "error", ...inputs, "-filter_complex", filt, "-map", "[o]", "-q:v", "3", sheet]);
      console.log("wrote", path.relative(process.cwd(), sheet), page ? "(from the page)" : "(from the MP4)");
    } else if (mode === "video") {
      const page0 = await openPage(browser, port);
      const total = await page0.evaluate(() => window.TOTAL);
      const nseg = Math.ceil(total / SEG);
      fs.mkdirSync(SEGDIR, { recursive: true });
      fs.writeFileSync(path.join(SEGDIR, "manifest.json"), JSON.stringify({ config: CFG, total, seg: SEG, nseg }));
      const ids = pos.length ? pos.map(s => parseInt(s.replace(/\D/g, ""), 10)) : [...Array(nseg).keys()];
      const bad = ids.filter(i => !(i >= 0 && i < nseg));
      if (bad.length) throw new Error(`segment ids out of range 0..${nseg - 1}: ${bad.join(" ")}`);
      const conc = Math.min(parseInt(opt("jobs", "3"), 10), ids.length);
      const pages = [page0]; for (let i = 1; i < conc; i++) pages.push(await openPage(browser, port));
      const queue = [...ids];
      await Promise.all(pages.map(async pg => { while (queue.length) { const id = queue.shift(); await renderSegment(pg, id, total); } }));
      join();
    }
  }
} catch (e) { console.error("error:", e.message); process.exitCode = 1; }
finally { if (browser) await browser.close(); srv.close(); }

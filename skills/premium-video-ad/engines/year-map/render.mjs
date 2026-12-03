// Year-map engine renderer. One config per film: config.<name>.js. Add --v for the 1080x1920 layout.
//   node render.mjs frames <config> <out-dir> t1 t2 ... [--v]           JPEG stills at those seconds
//   node render.mjs video  <config> <out.mp4> [sceneId ...] [--v] [--wav track.wav] [--jobs 3]   (run cues + soundtrack.py first)
//                                                                         per-scene MP4s, then concat (+ mux the WAV)
//   node render.mjs cues   <config> [cues.json]                          timing + sound cues for soundtrack.py (default cues.<config>.json)
//   node render.mjs pace   <config> [copy.json]                          copy as JSON for <skill>/tools/pace.py
//   node render.mjs check  <config> [--v]                                orphans, 9:16 safe zone, copy lint (exit 1 on issues)
//   node render.mjs scenes <config>                                       list scene ids and times
//   node render.mjs qa     <config> <final.mp4> <out-dir> [--v]           16-frame contact sheet + settled frame per scene, from the MP4
// `<config>:v` works as well as --v. Set CHROME / FFMPEG env vars on machines with other paths.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const FPS = 30;
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const FFMPEG = process.env.FFMPEG || "ffmpeg";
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
const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".css": "text/css", ".svg": "image/svg+xml" };

const argv = process.argv.slice(2);
const flag = k => argv.includes("--" + k);
const opt = (k, d) => { const i = argv.indexOf("--" + k); return i >= 0 ? argv[i + 1] : d; };
const pos = argv.filter((a, i) => !a.startsWith("--") && !(i > 0 && argv[i - 1].startsWith("--") && !["--v"].includes(argv[i - 1])));
const [mode, cfgArg = "example", ...rest] = pos;
const [cfg, fmt] = cfgArg.split(":");
const VERT = flag("v") || fmt === "v";
const VW = VERT ? 1080 : 1920, VH = VERT ? 1920 : 1080;

function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      const p = path.join(DIR, decodeURIComponent(new URL(req.url, "http://x").pathname));
      if (!p.startsWith(DIR)) { rsp.writeHead(403); return rsp.end(); }
      fs.readFile(p, (e, buf) => { if (e) { rsp.writeHead(404); return rsp.end(); } rsp.writeHead(200, { "content-type": MIME[path.extname(p)] || "application/octet-stream" }); rsp.end(buf); });
    }).listen(0, "127.0.0.1", () => res(srv));
  });
}
const run = (c, a) => { const r = spawnSync(c, a, { stdio: ["ignore", "inherit", "inherit"] }); if (r.status !== 0) throw new Error(c + " " + a.slice(0, 6).join(" ") + " failed"); };

let srv, browser;
async function openPage() {
  const page = await browser.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1 });
  page.on("pageerror", e => console.error("pageerror:", e.message));
  page.on("console", m => { if (m.type() === "error" && !/favicon|404/.test(m.text())) console.error("console:", m.text()); });
  await page.goto(`http://127.0.0.1:${srv.address().port}/canvas.html?c=${cfg}${VERT ? "&v=1" : ""}`);
  await waitReady(page, cfg);
  return page;
}
const shot = async (page, t) => { await page.evaluate(t => window.seek(t), t); return page.screenshot({ type: "jpeg", quality: 93 }); };

// Chrome screenshots are full range; encode TV-range yuv420p, BT.709 tagged.
const ENC = ["-c:v", "libx264", "-crf", "16", "-preset", "medium", "-vf", "scale=in_range=pc:out_range=tv,format=yuv420p", "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-pix_fmt", "yuv420p", "-r", String(FPS)];

async function renderScene(page, s, dir) {
  const n = Math.round((s.end - s.start) * FPS);
  const out = path.join(dir, s.id + ".mp4"), tmp = path.join(dir, s.id + ".tmp.mp4");
  const ff = spawn(FFMPEG, ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS), "-i", "-", ...ENC, tmp], { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise((res, rej) => ff.on("close", c => c === 0 ? res() : rej(new Error("ffmpeg exit " + c + " on " + s.id))));
  for (let i = 0; i < n; i++) { const buf = await shot(page, s.start + i / FPS); if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once("drain", r)); }
  ff.stdin.end(); await done;
  fs.renameSync(tmp, out);
  console.log(`scene ${s.id} ${s.start.toFixed(2)}-${s.end.toFixed(2)}s: ${n} frames`);
}

function mosaic(files, out, w, h) {
  const inputs = files.flatMap(f => ["-i", f]);
  const filt = files.map((_, i) => `[${i}:v]scale=${w}:${h}[v${i}]`).join(";") + ";" + files.map((_, i) => `[v${i}]`).join("") +
    `xstack=inputs=${files.length}:layout=` + files.map((_, i) => `${(i % 4) * w}_${Math.floor(i / 4) * h}`).join("|") + "[o]";
  run(FFMPEG, ["-y", "-loglevel", "error", ...inputs, "-filter_complex", filt, "-map", "[o]", "-q:v", "3", out]);
}

try {
  srv = await serve();
  browser = await chromium.launch({ executablePath: CHROME, args: ["--force-color-profile=srgb", "--hide-scrollbars"] });
  if (mode === "frames") {
    const [outDir, ...ts] = rest; fs.mkdirSync(outDir, { recursive: true });
    const page = await openPage();
    for (const a of ts) { const t = parseFloat(a); fs.writeFileSync(path.join(outDir, `f_${t.toFixed(2).padStart(6, "0")}.jpg`), await shot(page, t)); }
    console.log("frames ->", outDir);
  } else if (mode === "scenes") {
    const page = await openPage();
    const sc = await page.evaluate(() => window.SCENES);
    sc.forEach(s => console.log(`${s.id.padEnd(14)} ${s.start.toFixed(2).padStart(7)} ${s.end.toFixed(2).padStart(7)}`));
    console.log("total", await page.evaluate(() => window.TOTAL));
  } else if (mode === "cues") {
    const page = await openPage();
    const data = await page.evaluate(() => Object.assign({}, window.TIMING, { cues: window.CUES }));
    const out = rest[0] || path.join(DIR, `cues.${cfg}.json`);
    fs.writeFileSync(out, JSON.stringify(data, null, 1));
    console.log(`cues -> ${out}: ${data.cues.length} cues, ${data.total}s`);
  } else if (mode === "pace") {
    const page = await openPage();
    const data = await page.evaluate(() => window.PACE);
    const out = rest[0] || path.join(DIR, `pace.${cfg}.json`);
    fs.writeFileSync(out, JSON.stringify(data, null, 1));
    console.log(`pace copy -> ${out}. Check with: python3 ${PACE_PY} ${out}`);
  } else if (mode === "check") {
    const page = await openPage();
    const issues = await page.evaluate(() => window.check());
    console.log(issues.length ? issues.join("\n") : `check ${cfg}${VERT ? " 9:16" : " 16:9"}: no orphans, safe zone ok, copy lint ok`);
    process.exitCode = issues.length ? 1 : 0;
  } else if (mode === "video") {
    const [out, ...want] = rest;
    const page0 = await openPage();
    const scenes = await page0.evaluate(() => window.SCENES);
    const dir = path.join(path.dirname(path.resolve(out)), "parts-" + cfg + (VERT ? "-v" : "")); fs.mkdirSync(dir, { recursive: true });
    const todo = scenes.filter(s => !want.length || want.includes(s.id));
    const jobs = Math.min(parseInt(opt("jobs", "3"), 10), todo.length);
    const pages = [page0]; for (let i = 1; i < jobs; i++) pages.push(await openPage());
    const q = [...todo];
    await Promise.all(pages.map(async pg => { while (q.length) await renderScene(pg, q.shift(), dir); }));
    const missing = scenes.filter(s => !fs.existsSync(path.join(dir, s.id + ".mp4")));
    if (missing.length) throw new Error("missing scene parts: " + missing.map(s => s.id).join(", ") + " (render them first)");
    const list = path.join(dir, "list.txt");
    fs.writeFileSync(list, scenes.map(s => `file '${path.join(dir, s.id + ".mp4")}'`).join("\n"));
    const wav = opt("wav");
    const silent = wav ? path.join(dir, "video-only.mp4") : path.resolve(out);
    run(FFMPEG, ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", silent]);
    if (wav) {
      run(FFMPEG, ["-y", "-loglevel", "error", "-i", silent, "-i", wav, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-shortest", "-movflags", "+faststart", path.resolve(out)]);
      fs.rmSync(silent);
    }
    console.log("wrote", out, wav ? "(with audio)" : "(silent)");
  } else if (mode === "qa") {
    const [mp4, outDir] = rest; fs.mkdirSync(outDir, { recursive: true });
    const page = await openPage();
    const scenes = await page.evaluate(() => window.SCENES);
    const total = scenes[scenes.length - 1].end;
    // 16 in-between frames, spread evenly but off the scene boundaries
    const sheet = path.join(outDir, "sheet"); fs.mkdirSync(sheet, { recursive: true });
    const files = [];
    for (let i = 0; i < 16; i++) { const t = (total * (i + 0.5) / 16).toFixed(2); const f = path.join(sheet, `${String(i).padStart(2, "0")}_t${t}.jpg`); run(FFMPEG, ["-y", "-loglevel", "error", "-ss", t, "-i", mp4, "-frames:v", "1", "-fps_mode", "passthrough", "-q:v", "2", f]); files.push(f); }
    const cs = path.join(outDir, `contact-${cfg}${VERT ? "-9x16" : ""}.jpg`);
    mosaic(files, cs, VERT ? 270 : 480, VERT ? 480 : 270);
    fs.rmSync(sheet, { recursive: true });
    // settled frames: each scene's end minus 0.55 s (fully in, not yet leaving)
    const st = path.join(outDir, "settled"); fs.mkdirSync(st, { recursive: true });
    scenes.forEach((s, i) => { const t = Math.max(s.start + 0.1, s.end - 0.55).toFixed(2); run(FFMPEG, ["-y", "-loglevel", "error", "-ss", t, "-i", mp4, "-frames:v", "1", "-fps_mode", "passthrough", "-q:v", "2", path.join(st, `${String(i).padStart(2, "0")}_${s.id}_t${t}.jpg`)]); });
    console.log("contact sheet ->", cs, "\nsettled frames ->", st);
  } else {
    console.log(fs.readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").filter(l => l.startsWith("//")).join("\n"));
  }
} catch (e) { console.error("error:", e.message); process.exitCode = 1; }
finally { if (browser) await browser.close(); if (srv) srv.close(); }

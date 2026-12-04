// Living diagram renderer. Config = config.<name>.js beside canvas.html; append :v for the 1080x1920 layout.
//   node render.mjs frames <config>[:v] <out-dir> t1 t2 ...        JPEG stills at those video seconds (--png for PNG)
//   node render.mjs video  <config>[:v] <out.mp4> [sceneId ...]    per-scene MP4s (parallel, --jobs 3), then concat;
//                                                                  --wav track.wav muxes AAC 256k (run cues + soundtrack.py first). Re-render one scene by naming it.
//   node render.mjs scenes <config>                                list scene ids and video times
//   node render.mjs cues   <config> [cues.json]                    cue sheet for soundtrack.py (same file serves :v)
//   node render.mjs pace   <config> [copy.json]                    copy + slot lengths for <skill>/tools/pace.py
//   node render.mjs check  <config>[:v] [t ...]                    orphans, cut text, overlaps and (9:16) safe-zone issues on settled frames (exit 1 on issues)
// `--v` works as well as `<config>:v`. Set CHROME / FFMPEG env vars on machines with other paths.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const FFMPEG = process.env.FFMPEG || "ffmpeg";
const FPS = 30;
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf("--" + k); return i >= 0 ? argv[i + 1] : d; };
const flag = k => argv.includes("--" + k);
const VALUED = ["--wav", "--audio", "--jobs"];
const pos = argv.filter((a, i) => !a.startsWith("--") && !(i > 0 && VALUED.includes(argv[i - 1])));
const [mode, cfgArg = "example", ...rest] = pos;
const [CFG, fmt] = cfgArg.split(":");
const VERT = fmt === "v" || flag("v"), VW = VERT ? 1080 : 1920, VH = VERT ? 1920 : 1080;
if (!fs.existsSync(path.join(DIR, `config.${CFG}.js`))) { console.error(`no config.${CFG}.js in ${DIR}`); process.exit(1); }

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
const MIME = { ".html": "text/html", ".js": "text/javascript", ".woff2": "font/woff2", ".woff": "font/woff", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
const serve = () => new Promise(res => {
  const srv = http.createServer((q, a) => {
    const p = path.join(DIR, decodeURIComponent(new URL(q.url, "http://x").pathname));
    if (q.url.startsWith("/favicon")) { a.writeHead(204); return a.end(); }
    if (!p.startsWith(DIR)) { a.writeHead(403); return a.end(); }
    fs.readFile(p, (e, b) => { if (e) { a.writeHead(404); return a.end(); } a.writeHead(200, { "content-type": MIME[path.extname(p)] || "application/octet-stream" }); a.end(b); });
  }).listen(0, "127.0.0.1", () => res(srv));
});
const run = (cmd, a) => { const r = spawnSync(cmd, a, { stdio: ["ignore", "inherit", "inherit"] }); if (r.status !== 0) throw new Error(cmd + " " + a.join(" ") + " failed"); };

let browser, port;
async function openPage() {
  const page = await browser.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1 });
  page.on("pageerror", e => console.error("pageerror:", e.message));
  page.on("console", m => { if (m.type() === "error") console.error("console:", m.text()); });
  await page.goto(`http://127.0.0.1:${port}/canvas.html?c=${CFG}${VERT ? "&f=v" : ""}`);
  await waitReady(page, CFG);
  return page;
}
const shot = async (page, t, type = "jpeg") => { await page.evaluate(t => window.seek(t), t); return page.screenshot(type === "png" ? { type } : { type, quality: 95 }); };

async function renderScene(page, s, dir) {
  const n = Math.round((s.end - s.start) * FPS), out = path.join(dir, s.id + ".mp4"), tmp = out.replace(/\.mp4$/, ".tmp.mp4");
  // Chrome screenshots are full range; convert to TV-range yuv420p so players don't crush or lift the paper tone.
  const ff = spawn(FFMPEG, ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS), "-i", "-",
    "-vf", "scale=in_range=full:out_range=tv,format=yuv420p", "-c:v", "libx264", "-crf", "16", "-preset", "medium", "-tune", "animation",
    "-pix_fmt", "yuv420p", "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-r", String(FPS), tmp], { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise((r, j) => ff.on("exit", c => c === 0 ? r() : j(new Error("ffmpeg exit " + c))));
  for (let f = 0; f < n; f++) {
    const buf = await shot(page, s.start + f / FPS);
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once("drain", r));
  }
  ff.stdin.end(); await done; fs.renameSync(tmp, out);
  console.log(`scene ${s.id} ${s.start.toFixed(2)}-${s.end.toFixed(2)}s: ${n} frames`);
}

const srv = await serve(); port = srv.address().port;
try {
  browser = await chromium.launch({ executablePath: CHROME, args: ["--force-color-profile=srgb", "--hide-scrollbars"] });
  if (mode === "frames") {
    const [out, ...ts] = rest; fs.mkdirSync(out, { recursive: true });
    const page = await openPage(); const type = flag("png") ? "png" : "jpeg";
    for (const t of ts.map(Number)) fs.writeFileSync(path.join(out, `f_${t.toFixed(2).padStart(6, "0")}.${type === "png" ? "png" : "jpg"}`), await shot(page, t, type));
    console.log("frames ->", out);
  } else if (mode === "scenes") {
    const page = await openPage();
    const s = await page.evaluate(() => ({ total: window.TOTAL, scenes: window.SCENES }));
    s.scenes.forEach(x => console.log(`${x.id.padEnd(14)} ${x.start.toFixed(2).padStart(6)} - ${x.end.toFixed(2).padStart(6)}`)); console.log("total", s.total);
  } else if (mode === "cues") {
    const page = await openPage();
    const data = await page.evaluate(() => ({ total: window.TOTAL, bpm: window.CONFIG.bpm || 120, scenes: window.SCENES, music: window.MUSIC,
      captions: window.TIMING.lines.map(c => ({ id: c.id, v: c.v, v1: c.v1 })), endcard: window.TIMING.vEnd,
      cues: window.CUES.map(c => ({ t: c.tv, type: c.type })) }));
    const out = rest[0] || path.join(DIR, `cues.${CFG}.json`); fs.writeFileSync(out, JSON.stringify(data, null, 1));
    console.log(`${out}: ${data.cues.length} cues, ${data.total}s`);
  } else if (mode === "pace") {
    const page = await openPage();
    const data = await page.evaluate(() => window.PACE());
    const out = rest[0] || path.join(DIR, `pace.${CFG}.json`); fs.writeFileSync(out, JSON.stringify(data, null, 1));
    console.log(`${out}: ${Object.keys(data).length} scenes. Check with: python3 ${PACE_PY} ${out}`);
  } else if (mode === "check") {
    const page = await openPage();
    const times = rest.length ? rest.map(Number) : await page.evaluate(() => [...new Set(window.TIMING.lines.map(c => +(c.v1 - 0.5).toFixed(2))), +(window.TOTAL - 0.3).toFixed(2)]);
    let n = 0;
    for (const t of times) {
      await page.evaluate(t => window.seek(t), t);
      const iss = await page.evaluate(() => window.CHECK());
      const seen = new Set();
      for (const i of iss) { const k = i.kind + i.text; if (seen.has(k)) continue; seen.add(k); n++; console.log(`t=${t.toFixed(2).padStart(6)} ${i.kind.padEnd(9)} "${i.text}"${i.line ? ` last line "${i.line}"` : ""}${i.box ? " box " + i.box.join(",") : ""}`); }
    }
    console.log(n ? `${n} issue(s) on ${times.length} settled frames` : `no issues on ${times.length} settled frames`);
    process.exitCode = n ? 1 : 0;
  } else if (mode === "video") {
    const [out, ...want] = rest; if (!out) throw new Error("video needs an output path");
    const page0 = await openPage();
    const { scenes, total } = await page0.evaluate(() => ({ scenes: window.SCENES, total: window.TOTAL }));
    const dir = path.join(path.dirname(path.resolve(out)), "parts-" + CFG + (VERT ? "-v" : "")); fs.mkdirSync(dir, { recursive: true });
    const todo = scenes.filter(s => !want.length || want.includes(s.id));
    if (want.length && todo.length !== want.length) throw new Error("unknown scene id; have: " + scenes.map(s => s.id).join(" "));
    const jobs = Math.min(parseInt(opt("jobs", "3"), 10), todo.length);
    const pages = [page0]; for (let i = 1; i < jobs; i++) pages.push(await openPage());
    const queue = [...todo];
    await Promise.all(pages.map(async pg => { while (queue.length) await renderScene(pg, queue.shift(), dir); }));
    const missing = scenes.filter(s => !fs.existsSync(path.join(dir, s.id + ".mp4")));
    if (missing.length) { console.error(`rendered ${todo.map(s => s.id).join(" ")}; not joined because these scenes have no part yet: ${missing.map(s => s.id).join(" ")}. Render them (or run without scene ids) first.`); process.exitCode = 1; }
    else {
    const list = path.join(dir, "list.txt"); fs.writeFileSync(list, scenes.map(s => `file '${path.join(dir, s.id + ".mp4")}'`).join("\n"));
    const audio = opt("wav") || opt("audio");   // --audio kept as an alias
    const silent = audio ? path.join(dir, "silent.mp4") : path.resolve(out);
    run(FFMPEG, ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", "-movflags", "+faststart", silent]);
    if (audio) run(FFMPEG, ["-y", "-loglevel", "error", "-i", silent, "-i", audio, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-shortest", "-movflags", "+faststart", path.resolve(out)]);
    console.log(`wrote ${out} (${total}s${audio ? ", with audio" : ", silent"})`);
    }
  } else {
    console.log("usage: node render.mjs frames|video|scenes|cues|pace|check <config>[:v] ..."); process.exitCode = 1;
  }
} catch (e) { console.error("error:", e.message); process.exitCode = 1; }
finally { if (browser) await browser.close(); srv.close(); }

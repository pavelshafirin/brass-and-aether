// The menu's first and second visit, timed from outside: for each quality a browser on an empty profile (no IndexedDB,
// no caches) and, by default, an empty graphics-driver shader cache (__GL_SHADER_DISK_CACHE_PATH: the owner's first
// visit after an update finds none of the new programs there), then the same profile and driver cache opened again.
// Per visit: the still picture up, the live scene's first frame, everything loaded, when the page last froze for over
// 100 ms (the interface answering from then on), the longest freezes before and after the scene appeared, shader
// programs linked on the page (?links: count, their sum, the longest), bytes fetched, the browser's peak memory (PSS of
// its processes) and its graphics memory, and the load average at the start and the end.
//   node menu_next/a/tools/firstvisit.js --base http://127.0.0.1:8367/ --port 9590 [--q low,medium,high]
//        [--visits 2] [--size 1280x720] [--glcache fresh|shared] [--secs 240] [--json out.json]
"use strict";
const path = require("path"), fs = require("fs"), os = require("os"), { execSync } = require("child_process");
const { launch } = require(path.join(__dirname, "../../../dev/ffx.js"));
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg("base", "http://127.0.0.1:8367/"), PORT = +arg("port", 9590), [W, H] = arg("size", "1280x720").split("x").map(Number);
const VISITS = +arg("visits", 2), SECS = +arg("secs", 240), GLC = arg("glcache", "fresh");
const load = () => fs.readFileSync("/proc/loadavg", "utf8").split(" ").slice(0, 3).join(" ");

// the test browser's processes (the main one has the profile in its command line, the rest descend from it)
function procs() {
  const all = new Map();
  for (const d of fs.readdirSync("/proc")) {
    if (!/^\d+$/.test(d)) continue;
    try { const st = fs.readFileSync("/proc/" + d + "/stat", "utf8"); all.set(+d, { pid: +d, ppid: +st.slice(st.lastIndexOf(")") + 2).split(" ")[1], cmd: fs.readFileSync("/proc/" + d + "/cmdline", "utf8") }); } catch (e) { /* gone */ }
  }
  const main = [...all.values()].find((p) => p.cmd.includes("ba-ffx-" + PORT) && p.cmd.includes("--remote-debugging-port") && !p.cmd.includes("-contentproc"));
  if (!main) return [];
  const out = [main], seen = new Set([main.pid]);
  for (let grew = true; grew;) { grew = false; for (const p of all.values()) if (!seen.has(p.pid) && seen.has(p.ppid)) { seen.add(p.pid); out.push(p); grew = true; } }
  return out;
}
function mem() {
  const ps = procs(); let pss = 0, gpu = 0;
  for (const p of ps) { try { pss += +(/Pss:\s+(\d+)/.exec(fs.readFileSync("/proc/" + p.pid + "/smaps_rollup", "utf8")) || [0, 0])[1]; } catch (e) { /* gone */ } }
  try { const pids = new Set(ps.map((p) => p.pid)), t = execSync("nvidia-smi -q -d PIDS", { timeout: 5000, stdio: ["ignore", "pipe", "ignore"] }).toString();
    for (const m of t.matchAll(/Process ID\s*:\s*(\d+)[\s\S]*?Used GPU Memory\s*:\s*(\d+) MiB/g)) if (pids.has(+m[1])) gpu += +m[2]; } catch (e) { gpu = null; }
  return { pss: Math.round(pss / 1024), gpu };
}

async function visit(q, n, glDir) {
  const prof = path.join(os.tmpdir(), "ba-ffx-" + PORT);
  if (n === 1) for (const sub of ["storage", "cache2", "startupCache", "shader-cache"]) fs.rmSync(path.join(prof, sub), { recursive: true, force: true });
  if (glDir) { process.env.__GL_SHADER_DISK_CACHE_PATH = glDir; process.env.__GL_SHADER_DISK_CACHE_SKIP_CLEANUP = "1"; }
  const b = await launch({ port: PORT, width: W, height: H });
  const r = { q, visit: n, load0: load(), peakPss: 0, peakGpu: 0 };
  try {
    const t0 = Date.now();
    await b.goto(BASE + `menu_next/a/index.html?q=${q}&links=1&motion=reduced`);
    let st = null;
    for (;;) {
      const m = mem(); r.peakPss = Math.max(r.peakPss, m.pss); r.peakGpu = Math.max(r.peakGpu, m.gpu || 0);
      st = await b.eval(`(() => { const B = window.BOOT || [], at = (n) => { const e = B.find((x) => x[0] === n); return e ? e[1] : null; };
        return { first: at('first frame'), all: at('all loaded'), iface: at('interface'), now: Math.round(performance.now()), err: window.ERR }; })()`).catch(() => null);
      if (st && st.all != null && st.now - st.all > 10000) break;
      if (Date.now() - t0 > SECS * 1000) { r.timeout = true; break; }
      await b.wait(500);
    }
    Object.assign(r, await b.eval(`(() => { const B = window.BOOT || [], at = (n) => { const e = B.find((x) => x[0] === n); return e ? e[1] : null; };
      const first = at('first frame'), G = window.GAPS || [], L = window.LINKS || [];
      const still = performance.getEntriesByType('resource').filter((e) => /stills\\/home/.test(e.name)).map((e) => e.responseEnd).sort((a, b) => a - b)[0];
      const res = performance.getEntriesByType('resource'), nav = performance.getEntriesByType('navigation')[0];
      const bytes = res.reduce((s, e) => s + (e.transferSize || e.encodedBodySize || 0), nav ? nav.transferSize || 0 : 0);
      const big = (a) => a.filter((g) => g[1] > 100);
      const pre = G.filter((g) => first == null || g[0] < first), post = G.filter((g) => first != null && g[0] >= first);
      const lastBig = big(G).reduce((m, g) => Math.max(m, g[0] + g[1]), 0);
      const pl = L.filter((e) => first == null || e.t < first), ql = L.filter((e) => first != null && e.t >= first);
      return { iface: at('interface'), still: still != null ? Math.round(Math.max(still, at('interface') || 0)) : null, first, all: at('all loaded'), lastFreeze: lastBig,
        preWorst: Math.max(0, ...pre.map((g) => g[1])), preOver100: big(pre).length, postWorst: Math.max(0, ...post.map((g) => g[1])), postOver100: big(post).length,
        progs: L.length, progsPre: pl.length, progsPost: ql.length, progMs: Math.round(L.reduce((s, e) => s + e.ms, 0)), progMax: Math.round(Math.max(0, ...L.map((e) => e.ms))),
        progPostMs: Math.round(ql.reduce((s, e) => s + e.ms, 0)), warm: window.MENU_BOOT && window.MENU_BOOT.warm ? { k: window.MENU_BOOT.warm.k, ms: window.MENU_BOOT.warm.ms.map(Math.round) } : null,
        bytes, files: res.length, err: window.ERR, postGaps: big(post).map((g) => [g[0] - first, g[1]]),
        prefetch: window.PREFETCH ? [window.PREFETCH.n, window.PREFETCH.done] : null,
        steps: (window.BOOT || []).map((x) => x[0] + ' ' + x[1]).join(', ') }; })()`));
    r.load1 = load();
    // (the build's own timings from the console: the land's steps, the wood's preparing and dressing)
    r.logs = b.logs.filter((l) => /\b(land \w|boot forest|boot all|smoothing|shaders compiled)/.test(l)).map((l) => l.slice(0, 400)).slice(0, 80);
  } finally { await b.close(); await new Promise((res) => setTimeout(res, 1500)); }
  return r;
}

(async () => {
  const out = [];
  for (const q of arg("q", "low,medium,high").split(",")) {
    const glDir = GLC === "fresh" ? fs.mkdtempSync(path.join(os.tmpdir(), "ba-glcache-")) : null;
    try {
      for (let n = 1; n <= VISITS; n++) {
        const r = await visit(q, n, glDir); out.push(r);
        const s = (ms) => (ms == null ? "  -  " : (ms / 1000).toFixed(1).padStart(5));
        console.log(`${q.padEnd(6)} visit ${n}: still ${s(r.still)} s, live ${s(r.first)} s, all loaded ${s(r.all)} s, last >100 ms freeze ends ${s(r.lastFreeze)} s; ` +
          `before live worst ${r.preWorst} ms (${r.preOver100} over 100), after live worst ${r.postWorst} ms (${r.postOver100} over 100); ` +
          `programs ${r.progs} (${r.progsPre} before live, ${r.progsPost} after: ${r.progPostMs} ms), ${r.progMs} ms in all, longest ${r.progMax} ms; worker warmed ${r.warm ? r.warm.k : "-"}; ` +
          `${(r.bytes / 1048576).toFixed(1)} MB in ${r.files} files; peak PSS ${r.peakPss} MB, GPU ${r.peakGpu} MB; load ${r.load0} -> ${r.load1}${r.timeout ? "; TIMED OUT" : ""}${r.err ? "; ERROR " + r.err : ""}`);
      }
    } finally { if (glDir) fs.rmSync(glDir, { recursive: true, force: true }); }
  }
  if (arg("json")) fs.writeFileSync(arg("json"), JSON.stringify(out, null, 1));
})().catch((e) => { console.error(e); process.exit(1); });

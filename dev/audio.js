// Measures the game's sounds and music without ears: opens dev/audio.html in headless Firefox (dev/ffx.js), renders
// with OfflineAudioContext and prints the numbers. The repo must be served over http (python3 -m http.server).
//   node dev/audio.js [--base http://localhost:8000/] [--port 9301] <what> ...
//     sfx [name ...]   every sound (or the named ones): peak, loudest 100 ms (K-weighted), its family's target and
//                      how far off it is, spectral centroid, energy per band, length, node count
//     sizes            explosions and deaths across their sizes
//     levels           the LEVEL table for audio.js: the dB each sound needs to sit at its family's level
//     music            every section of the title and game arrangements (calm and battle) and the cues
//     layers           each layer alone in the fullest sections (for balancing LAYER trims in music.js)
//     seam             the loop points of both arrangements
//     drift [minutes]  ten minutes of the clock layer: are the last ticks where the tempo says?
//     mix              a big battle over battle music through the whole mix: clipping, and each bus's level
//     live [secs] [title|game] [heat]   the real-time engine: scheduling cost, sources alive (a leak shows as growth)
//     cost             what the audio thread pays: ms of rendering per second of sound for the music's states and for
//                      battles' effects (10 = 1% of a core), next to a yardstick
//     wav <dir>        writes title.wav, battle.wav, calm.wav, adaptive.wav, victory.wav, defeat.wav and sfx-*.wav
// Bands are the share of energy below 120 Hz / to 500 / to 2 kHz / to 6 kHz / above.
"use strict";
const { launch } = require("./ffx.js"), fs = require("fs"), path = require("path");

const pad = (v, n) => String(Array.isArray(v) ? v.join("/") : v).padEnd(n);
function table(rows, cols) {
  console.log(cols.map((c) => pad(c, c === "name" ? 32 : 10)).join(""));
  for (const r of rows) console.log(cols.map((c) => pad(r[c], c === "name" ? 32 : 10)).join(""));
}

(async () => {
  const a = process.argv.slice(2);
  let base = "http://localhost:8000/", port = 9301;
  const jobs = [];
  for (let i = 0; i < a.length; i++) {
    if (a[i] === "--base") base = a[++i]; else if (a[i] === "--port") port = Number(a[++i]);
    else { const job = [a[i]]; while (i + 1 < a.length && !/^(--|sfx$|sizes$|levels$|music$|layers$|seam$|drift$|mix$|live$|cost$|wav$)/.test(a[i + 1])) job.push(a[++i]); jobs.push(job); }
  }
  if (!jobs.length) { console.log(fs.readFileSync(__filename, "utf8").split("\n").slice(0, 17).join("\n")); return; }
  const b = await launch({ port, width: 1000, height: 700 });
  // never leave the browser behind (a timeout's SIGTERM would otherwise orphan it, still holding the port)
  for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => { b.close().then(() => setTimeout(() => process.exit(1), 600)); });
  let code = 0;
  try {
    await b.goto(base + "dev/audio.html");
    for (const [what, ...args] of jobs) {
      console.log("\n== " + what + " " + args.join(" "));
      if (what === "sfx") {
        const rows = await b.eval(`AUD.allSfx(${args.length ? JSON.stringify(args) : "undefined"})`);
        table(rows, ["name", "bus", "fam", "peak", "k100", "target", "off", "held", "centroid", "bands", "len", "nodes", "clip"]);
        // too loud, or too quiet without being held down by its own peak (or the 14 dB limit)
        const bad = rows.filter((r) => r.silent || r.clip || r.off > 3 || (r.off < -3 && !r.held) || r.peak > -3);
        console.log(bad.length ? "CHECK: " + bad.map((r) => r.name + (r.silent ? " silent" : r.clip ? " clips" : r.peak > -3 ? " peak " + r.peak : " off " + r.off)).join(", ") : "every sound within 3 dB of its family's level (or held at its peak limit), none silent or clipping");
      } else if (what === "sizes") table(await b.eval("AUD.sizes()"), ["name", "peak", "k100", "k400", "centroid", "bands", "len", "nodes"]);
      else if (what === "levels") {
        const rows = await b.eval("AUD.allSfx(undefined, 5)");
        console.log("  const LEVEL = " + JSON.stringify(Object.fromEntries(rows.filter((r) => !r.silent && r.level).map((r) => [r.name, r.level]))).replace(/"(\w+)":/g, "$1: ").replace(/,/g, ", ").replace(/(.{150,170}?, )/g, "$1\n    ") + ";");
      } else if (what === "music") {
        const rows = await b.eval("AUD.allMusic()");
        table(rows, ["name", "peak", "lufs", "k400", "lra", "centroid", "bands", "sources", "peakSources", "schedMs", "realtime", "clip"]);
      } else if (what === "layers") table(await b.eval("AUD.layers()"), ["name", "peak", "rms", "lufs", "centroid", "bands"]);
      else if (what === "seam") for (const f of ["title", "game"]) console.log(JSON.stringify(await b.eval(`AUD.seam("${f}")`)));
      else if (what === "drift") console.log(JSON.stringify(await b.eval(`AUD.drift(${Number(args[0]) || 10})`)));
      else if (what === "mix") { const r = await b.eval("AUD.mix()"); table(Object.entries(r).map(([k, v]) => Object.assign(v, { name: k })), ["name", "peak", "rms", "lufs", "k400", "centroid", "bands", "clip"]); }
      else if (what === "cost") console.log(JSON.stringify(await b.eval("AUD.cost()"), null, 1));
      else if (what === "live") console.log(JSON.stringify(await b.eval(`AUD.live(${Number(args[0]) || 30}, ${JSON.stringify(args[1] || "game")}, ${Number(args[2]) || 0})`)));
      else if (what === "wav") {
        const dir = args[0] || ".";
        fs.mkdirSync(dir, { recursive: true });
        const save = async (file, expr) => {
          const n = await b.eval(expr), size = 600000, parts = [];
          for (let i = 0; i * size < n; i++) parts.push(Buffer.from(await b.eval(`AUD.chunk(${i}, ${size})`), "base64"));
          fs.writeFileSync(path.join(dir, file), Buffer.concat(parts));
          console.log(path.join(dir, file) + "  " + (n / 1e6).toFixed(1) + " MB");
        };
        // the music files are louder than in the game (the music bus is turned up for listening on its own)
        const lap = await b.eval(`AUD.formLen("title")`);
        await save("title.wav", `AUD.musicWav({ form: "title", secs: ${Math.ceil(lap) + 4}, boost: 3 })`);
        await save("battle.wav", `AUD.musicWav({ form: "game", secs: 120, inten: 1, boost: 3 })`);
        await save("calm.wav", `AUD.musicWav({ form: "game", secs: 160, inten: 0, boost: 3 })`);
        await save("adaptive.wav", `AUD.musicWav({ form: "game", secs: 150, boost: 3, inten: (t) => (t < 30 ? 0 : t < 40 ? (t - 30) / 10 : t < 80 ? 1 : Math.max(0, 1 - (t - 80) / 20)) })`);
        await save("victory.wav", `AUD.musicWav({ cue: "victory", secs: 13, boost: 3 })`);
        await save("defeat.wav", `AUD.musicWav({ cue: "defeat", secs: 17, boost: 3 })`);
        const names = await b.eval("SFX.names()"), pick = (re) => names.filter((n) => re.test(n));
        await save("sfx-weapons.wav", `AUD.sfxWav(${JSON.stringify(names.filter((n) => !/^(sel|mov|chg|b|die|build|place|complete|ready|research|alarm)_/.test(n) && !/^(click|command|rally|good|complete|capture|error|poor|supply|alert|ping|count|go|chat|victory|defeat|ready|research)/.test(n)))}, 1.8)`);
        await save("sfx-deaths.wav", `AUD.sfxWav(${JSON.stringify(pick(/^die_/))}, 2.6)`);
        await save("sfx-voices-concord.wav", `AUD.sfxWav(${JSON.stringify(["engineer", "rifleman", "flamer", "rocketeer", "surgeon", "sniper", "mite", "spider", "walker", "ironclad", "mortar", "gyro", "dropship", "dreadnought", "balloon", "landship"].flatMap((k) => ["sel_" + k, "mov_" + k, "chg_" + k]))}, 1.4)`);
        await save("sfx-voices-court.wav", `AUD.sfxWav(${JSON.stringify(["sprig", "archer", "sentinel", "oracle", "veilblade", "stormcaller", "thornweaver", "glimmerwing", "wolf", "boar", "spitter", "swarm", "roc", "behemoth", "duskowl", "dragon"].flatMap((k) => ["sel_" + k, "mov_" + k, "chg_" + k]))}, 1.4)`);
        await save("sfx-buildings.wav", `AUD.sfxWav(${JSON.stringify(pick(/^(b_|build_|place_|complete_)/))}, 2)`);
        await save("sfx-interface.wav", `AUD.sfxWav(${JSON.stringify(pick(/^(click|command|rally|ready_|research_|good|capture|error|poor|supply|alarm_|alert|ping|count|go|chat|victory|defeat)/))}, 2.4)`);
      }
    }
    const errs = b.logs.filter((l) => /^\[(error|warn)/.test(l));
    if (errs.length) console.log("\nconsole:\n" + [...new Set(errs)].slice(0, 30).join("\n"));
  } catch (e) { console.error(String(e && e.stack || e)); console.log(b.logs.slice(-10).join("\n")); code = 1; }
  await b.close();
  setTimeout(() => process.exit(code), 500);
})();

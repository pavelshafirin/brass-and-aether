// Report on dev/r2_match.js output (round-2 game-design review and the faction redesign's stage gates).
//   node dev/r2_report.js out.json [more.json ...] [--data data.json] [--only CF|CC|FF|S] [--bystrat 1] [--brief 1]
// Prints win rates, the timeline (workers, halls, army, income), tech timings, units (made, dealt per made, damage
// soaked), worker kills, casts, compositions, scouting, then the sustain and utility tables (healing, value saved,
// fire denied, base attacks, fights, Relics, detection) and a summary of every measure of docs/faction_design_v2.md
// section 6A/6B. Scripted plans (r2_scripts.js) are reported by plan. --brief prints only the summary.
"use strict";
const fs = require("fs"), path = require("path");
const args = process.argv.slice(2);
const files = [], opt = {};
for (let i = 0; i < args.length; i++) if (args[i].startsWith("--")) opt[args[i].slice(2)] = args[++i]; else files.push(args[i]);
const D = JSON.parse(fs.readFileSync(opt.data || path.join(__dirname, "..", "data.json"), "utf8"));
const U = D.units, B = D.buildings;
let res = [].concat(...files.map((f) => JSON.parse(fs.readFileSync(f, "utf8"))));
const errs = res.filter((r) => r.error);
res = res.filter((r) => !r.error);
if (opt.only) res = res.filter((r) => (opt.only === "S" ? String(r.tag).startsWith("S:") : r.tag === opt.only));
const ALL = res;
const SCR = res.filter((r) => String(r.tag).startsWith("S:"));
if (res.length > SCR.length) res = res.filter((r) => !String(r.tag).startsWith("S:"));
const out = [];
const P = (...a) => out.push(a.join(" "));
const med = (a) => { const s = a.filter((x) => x != null && !Number.isNaN(x)).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const mmss = (s) => (Number.isFinite(s) ? Math.floor(s / 60) + ":" + String(Math.round(s % 60)).padStart(2, "0") : "-");
const pct = (a, b) => (b ? Math.round(a / b * 100) + "%" : "-");
const cost = (k) => { const d = U[k] || B[k]; return d ? (d.cost[0] + d.cost[1]) / (d.pack || 1) : 0; };
// a game that ran out of time goes to the side with clearly more left (units + buildings), else a draw
const outcome = (r) => (!r.timeout ? r.winner : r.score[0] > r.score[1] * 1.5 ? 0 : r.score[1] > r.score[0] * 1.5 ? 1 : -1);
const label = (r, i) => r.st[i].script || (r.facs[i] + "/" + r.st[i].strat);
if (errs.length) P(`!! ${errs.length} crashed:`, errs.map((e) => (e.error || "").split("\n")[0]).join(" | "));
P(`${res.length} games; ${res.filter((r) => r.timeout).length} reached the time limit`);

// ---------------------------------------------------------------------------------------------- win rates
function tally(title, keyf) {
  const t = {};
  for (const r of res) {
    const w = outcome(r);
    for (const i of [0, 1]) {
      const k = keyf(r, i); if (k == null) continue;
      t[k] = t[k] || { n: 0, w: 0, d: 0, ko: 0 };
      t[k].n++; if (w === i) { t[k].w++; if (!r.timeout) t[k].ko++; } else if (w < 0) t[k].d++;
    }
  }
  P("\n" + title);
  for (const k of Object.keys(t).sort()) P(`  ${k.padEnd(34)} ${String(t[k].w).padStart(3)} won (${t[k].ko} outright) of ${String(t[k].n).padStart(3)}${t[k].d ? ", " + t[k].d + " drawn" : ""}   ${pct(t[k].w + t[k].d / 2, t[k].n)}`);
}
const mixed = (r) => r.facs[0] !== r.facs[1];
tally("Win rate by faction (Concord v Court):", (r, i) => (mixed(r) ? r.facs[i] : null));
tally("... by map (CvF):", (r, i) => (mixed(r) ? r.map + " " + r.facs[i] : null));
tally("... by strategy / script (all games):", (r, i) => label(r, i) + (mixed(r) ? "" : " (mirror fac)"));
tally("... by seat:", (r, i) => "seat " + i);
// strategy pair matrix (CvF)
{
  const m = {};
  for (const r of res) if (mixed(r)) {
    const ci = r.facs[0] === "concord" ? 0 : 1, w = outcome(r);
    const k = r.st[ci].strat + " v " + r.st[1 - ci].strat;
    m[k] = m[k] || [0, 0, 0];
    m[k][w === ci ? 0 : w < 0 ? 1 : 2]++;
  }
  if (Object.keys(m).length) {
    P("\nConcord strategy v Court strategy: Concord wins / draws / Court wins");
    for (const k of Object.keys(m).sort()) P(`  ${k.padEnd(22)} ${m[k].join(" / ")}`);
  }
}

// ---------------------------------------------------------------------------------------------- game shape
const len = res.filter((r) => !r.timeout).map((r) => r.secs);
P(`\nGame length (decided): median ${mmss(med(len))}; under 10 min ${pct(len.filter((s) => s < 600).length, res.length)}, 10-15 ${pct(len.filter((s) => s >= 600 && s < 900).length, res.length)}, 15-20 ${pct(len.filter((s) => s >= 900).length, res.length)}, undecided at the limit ${pct(res.length - len.length, res.length)}`);
const fh = res.map((r) => Math.min(...r.st.map((s) => (s.firstHit == null ? 1e9 : s.firstHit))) / 30).filter((x) => x < 1e7);
P(`First blood on an army unit or building: median ${mmss(med(fh))}, 25% by ${mmss(fh.sort((a, b) => a - b)[Math.floor(fh.length / 4)])}`);
// first real fight: a 10 s bin where army damage dealt by both sides sums to >= 300 value
const ff = res.map((r) => { const n = Math.max(...r.st.map((s) => s.bins.length)); for (let b = 0; b < n; b++) { const v = r.st.reduce((s, x) => s + (x.bins[b] ? x.bins[b][0] : 0), 0); if (v >= 300) return b * 10; } return null; }).filter((x) => x != null);
P(`First fight (300+ army value destroyed in 10 s): median ${mmss(med(ff))}`);
// how games end. Army value curves per 10 s; a "decisive battle": in some 60 s window one side loses >= 55% of its army
// (>= 1500 value) while the other loses < 30% of its own; it "decides" if the game ended (or was judged) in favour of
// that side within 5 min, with no comeback (the loser never again has 70% of the winner's army)
function classify(r) {
  const w = outcome(r);
  const A = r.st.map((s) => s.samples.map((x) => x.army));
  const n = Math.min(A[0].length, A[1].length);
  const bigs = [];
  for (let k = 6; k < n; k++) {
    for (const i of [0, 1]) {
      const j = 1 - i;
      const pi = Math.max(...A[i].slice(k - 6, k - 2)), pj = Math.max(...A[j].slice(k - 6, k - 2));
      const li = (pi - A[i][k]) / Math.max(1, pi), lj = (pj - A[j][k]) / Math.max(1, pj);
      if (pi >= 1500 && li >= 0.55 && lj < 0.3) { bigs.push({ k, loser: i }); break; }
    }
  }
  const bl = r.st.map((s) => s.bl.filter((b) => b[2]).length);
  const blv = r.st.map((s) => s.bl.filter((b) => b[2]).reduce((a, b) => a + cost(b[1]), 0));
  let kind;
  if (w < 0) kind = "draw";
  else {
    const L = 1 - w;
    const last = bigs.filter((b) => b.loser === L).pop();
    const endT = r.secs;
    // base trade: the winner also lost 2+ finished buildings worth >= 600 in the last 6 min
    const wLate = r.st[w].bl.filter((b) => b[2] && b[0] > endT - 360).reduce((a, b) => a + cost(b[1]), 0);
    if (last && (endT - last.k * 10) <= 300) kind = wLate >= 600 ? "battle+trade" : "battle";
    else if (wLate >= 600) kind = "base trade";
    else kind = r.timeout ? "judged on points" : "attrition";
  }
  return { kind, bigs: bigs.length, bl, blv };
}
{
  const c = {};
  const bigN = [];
  for (const r of res) { const x = classify(r); c[x.kind] = (c[x.kind] || 0) + 1; bigN.push(x.bigs); r._cl = x; }
  P(`How games end: ` + Object.keys(c).map((k) => `${k} ${c[k]} (${pct(c[k], res.length)})`).join(", "));
  P(`Decisive swings (a side loses 55%+ of a 1500+ army in a minute, the other < 30%) per game: mean ${mean(bigN).toFixed(1)}, games with none ${pct(bigN.filter((x) => !x).length, res.length)}`);
}
// comebacks: the side behind in army value at 10 min (by 1.5x) that still won
{
  let behind = 0, cb = 0;
  for (const r of res) {
    const a = r.st.map((s) => (s.samples.find((x) => x.t === 600) || {}).army);
    if (a[0] == null || a[1] == null) continue;
    const w = outcome(r); if (w < 0) continue;
    for (const i of [0, 1]) if (a[i] * 1.5 < a[1 - i]) { behind++; if (w === i) cb++; }
  }
  P(`Comebacks: of ${behind} sides 1.5x behind in army value at 10:00, ${cb} won`);
  let ahead = 0, aw = 0;
  for (const r of res) {
    const h = r.st.map((s) => (s.samples.find((x) => x.t === 600) || {}).halls);
    const w = outcome(r); if (w < 0 || h[0] == null || h[0] === h[1]) continue;
    ahead++; if (h[w] > h[1 - w]) aw++;
  }
  P(`Bases: of ${ahead} games with a base-count lead at 10:00, the leader won ${aw} (${pct(aw, ahead)})`);
}

// ---------------------------------------------------------------------------------------------- timeline
P("\nTimeline (median over players of a faction still alive): workers, halls, army value, army supply, air value, income/min (2 min window)");
for (const fac of ["concord", "court"]) {
  const ps = res.flatMap((r) => r.st.filter((s) => s.fac === fac));
  if (!ps.length) continue;
  P(`  ${fac}`);
  for (const m of [2, 3, 4, 5, 6, 8, 10, 12, 15, 20]) {
    const rows = [];
    for (const s of ps) {
      const a = s.samples.find((x) => x.t === m * 60), b = s.samples.find((x) => x.t === (m - 2) * 60);
      if (a) rows.push([a.w, a.halls, a.army, a.sup, a.air, ((a.mined[0] + a.mined[1]) - (b ? b.mined[0] + b.mined[1] : 0)) / 2]);
    }
    if (rows.length < 2) continue;
    const c = (i) => Math.round(med(rows.map((x) => x[i])));
    P(`   ${String(m).padStart(3)}:00  w ${String(c(0)).padStart(3)}  halls ${c(1)}  army ${String(c(2)).padStart(6)}  sup ${String(c(3)).padStart(4)}  air ${String(c(4)).padStart(5)}  income ${String(c(5)).padStart(5)}   (${rows.length})`);
  }
}

// ---------------------------------------------------------------------------------------------- tech
P("\nFirst finished building (median, share of players):");
for (const fac of ["concord", "court"]) {
  const ps = res.flatMap((r) => r.st.filter((s) => s.fac === fac));
  if (!ps.length) continue;
  const kinds = Object.keys(B).filter((k) => B[k].faction === fac && ps.some((s) => s.first[k] != null));
  kinds.sort((a, b) => med(ps.map((s) => s.first[a])) - med(ps.map((s) => s.first[b])));
  P("  " + fac + ": " + kinds.map((k) => { const ts = ps.map((s) => s.first[k]).filter((x) => x != null); return `${k} ${mmss(med(ts))} (${pct(ts.length, ps.length)})`; }).join(", "));
  const ups = {};
  for (const s of ps) for (const k in s.ups) (ups[k] = ups[k] || []).push(s.ups[k]);
  P("  " + fac + " research: " + Object.keys(ups).sort((a, b) => med(ups[a]) - med(ups[b])).map((k) => `${k} ${mmss(med(ups[k]))} (${pct(ups[k].length, ps.length)})`).join(", "));
}

// ---------------------------------------------------------------------------------------------- units
function unitTable(fac, filt, title) {
  const ps = res.flatMap((r) => r.st.map((s, i) => Object.assign({ r, i }, s)).filter((s) => s.fac === fac && (!filt || filt(s))));
  if (!ps.length) return;
  P(`\n${title || fac} (${ps.length} player-games): made/game, %players, value made, lost, dealt, dealt/made, to workers, to bldgs, to air, dealt/lost`);
  const rows = [];
  for (const k of Object.keys(U).concat(Object.keys(B).filter((b) => B[b].dmg))) {
    const d = U[k] || B[k];
    if (d.faction !== fac) continue;
    const c = cost(k);
    const made = ps.reduce((s, p) => s + (p.made[k] || 0), 0) / ps.length;
    const share = ps.filter((p) => p.made[k]).length / ps.length;
    const lost = ps.reduce((s, p) => s + (p.lost[k] || 0), 0) / ps.length;
    const dealt = ps.reduce((s, p) => s + (p.dealt[k] || 0), 0) / ps.length;
    let toW = 0, toB = 0, toA = 0;
    for (const p of ps) {
      const row = p.vk[k] || {};
      for (const v in row) {
        if (B[v]) toB += row[v]; else if (U[v] && (U[v].tags || []).includes("worker")) toW += row[v]; else if (U[v] && (U[v].tags || []).includes("air")) toA += row[v];
      }
    }
    toW /= ps.length; toB /= ps.length; toA /= ps.length;
    if (!made && !dealt) { rows.push(`    ${k.padEnd(13)} never`); continue; }
    const mv = made * c;
    rows.push(`    ${k.padEnd(13)} ${made.toFixed(1).padStart(6)} ${pct(share, 1).padStart(5)} ${String(Math.round(mv)).padStart(6)} ${String(Math.round(lost)).padStart(6)} ${String(Math.round(dealt)).padStart(6)}  ${mv ? (dealt / mv).toFixed(2) : "  - "}  ${String(Math.round(toW)).padStart(5)} ${String(Math.round(toB)).padStart(5)} ${String(Math.round(toA)).padStart(5)}  ${lost ? (dealt / lost).toFixed(2) : "  - "}`);
  }
  P(rows.join("\n"));
}
for (const fac of ["concord", "court"]) unitTable(fac);
if (opt.bystrat) for (const r0 of [...new Set(res.flatMap((r) => r.st.map((s) => s.fac + "|" + (s.script || s.strat))))].sort()) {
  const [fac, st] = r0.split("|");
  unitTable(fac, (s) => (s.script || s.strat) === st, `${fac} / ${st}`);
}

// who hurts the air (value dealt to enemy aircraft, by attacker kind, per player-game)
P("\nDamage value dealt to enemy aircraft, by attacker kind (per player-game of the faction); and share of all damage to aircraft:");
for (const fac of ["concord", "court"]) {
  const ps = res.flatMap((r) => r.st.filter((s) => s.fac === fac));
  const t = {};
  for (const p of ps) for (const k in p.vk) for (const v in p.vk[k]) if (U[v] && (U[v].tags || []).includes("air")) t[k] = (t[k] || 0) + p.vk[k][v];
  const tot = Object.values(t).reduce((a, b) => a + b, 0);
  P(`  ${fac}: total ${Math.round(tot / ps.length)} / game: ` + Object.keys(t).sort((a, b) => t[b] - t[a]).map((k) => `${k} ${Math.round(t[k] / ps.length)} (${pct(t[k], tot)})`).join(", "));
}
// worker kills by attacker kind
P("\nWorkers killed (count per player-game), by killer kind; and when (median of the first worker kill):");
for (const fac of ["concord", "court"]) {
  const ps = res.flatMap((r) => r.st.filter((s) => s.fac === fac));
  const t = {};
  for (const p of ps) for (const k in p.wk) t[k] = (t[k] || 0) + p.wk[k];
  const tot = Object.values(t).reduce((a, b) => a + b, 0);
  const firsts = ps.map((p) => (p.wkT.length ? Math.min(...p.wkT) : null)).filter((x) => x != null);
  P(`  ${fac}: ${(tot / ps.length).toFixed(1)}/game (first kill median ${mmss(med(firsts))}, ${pct(firsts.length, ps.length)} of games kill any): ` + Object.keys(t).sort((a, b) => t[b] - t[a]).map((k) => `${k} ${(t[k] / ps.length).toFixed(1)}`).join(", "));
  const by5 = [0, 0, 0, 0, 0];
  for (const p of ps) for (const x of p.wkT) by5[Math.min(4, Math.floor(x / 300))]++;
  P(`     by 5-min period: ` + by5.map((x, i) => `${i * 5}-${i * 5 + 5}: ${(x / ps.length).toFixed(1)}`).join(", "));
}
// casts
P("\nAbility use per player-game (casts that went off):");
for (const fac of ["concord", "court"]) {
  const ps = res.flatMap((r) => r.st.filter((s) => s.fac === fac));
  const t = {};
  for (const p of ps) for (const k in p.casts) t[k] = (t[k] || 0) + p.casts[k];
  const cm = {};
  for (const p of ps) for (const k in p.cmds) if (["snipe", "stomp", "tonic", "boost", "mite", "veil", "burrow", "camo", "selfdestruct", "overdrive", "roar", "inferno", "flight", "hatch", "convert", "drop", "board", "unload"].includes(k)) cm[k] = (cm[k] || 0) + p.cmds[k];
  P(`  ${fac}: ` + Object.keys(t).sort((a, b) => t[b] - t[a]).map((k) => `${k} ${(t[k] / ps.length).toFixed(1)}`).join(", "));
  P(`  ${fac} commands: ` + Object.keys(cm).sort((a, b) => cm[b] - cm[a]).map((k) => `${k} ${(cm[k] / ps.length).toFixed(1)}`).join(", "));
}

// ---------------------------------------------------------------------------------------------- composition
P("\nArmy composition by value at 6, 10, 14, 18 min (share of army value, kinds >= 4%); 'eff' = effective number of kinds (exp entropy)");
const groups = {};
for (const r of res) for (const s of r.st) { const k = s.fac + "/" + (s.script || s.strat); (groups[k] = groups[k] || []).push(s); }
for (const k of Object.keys(groups).sort()) {
  const ps = groups[k];
  const line = [];
  for (const m of [6, 10, 14, 18]) {
    const tot = {}; let all = 0, ent = [];
    for (const s of ps) {
      const smp = s.samples.find((x) => x.t === m * 60);
      if (!smp || !smp.comp) continue;
      let pv = 0; const pvk = {};
      for (const u in smp.comp) { const v = smp.comp[u] * cost(u); tot[u] = (tot[u] || 0) + v; all += v; pv += v; pvk[u] = v; }
      if (pv > 0) { let h = 0; for (const u in pvk) { const q = pvk[u] / pv; if (q > 0) h -= q * Math.log(q); } ent.push(Math.exp(h)); }
    }
    if (!all) continue;
    line.push(`${m}m eff ${mean(ent).toFixed(1)}: ` + Object.keys(tot).sort((a, b) => tot[b] - tot[a]).filter((u) => tot[u] / all >= 0.04).map((u) => `${u} ${Math.round(tot[u] / all * 100)}`).join(" "));
  }
  P(`  ${k} (${ps.length})\n     ` + line.join("\n     "));
}

// ---------------------------------------------------------------------------------------------- scouting
P("\nScouting: when a player first saw each enemy tech building (median), and the delay after it was finished (median; share seen at all):");
for (const fac of ["concord", "court"]) {
  const pairs = [];
  for (const r of res) for (const i of [0, 1]) if (r.st[1 - i].fac === fac) pairs.push([r.st[i], r.st[1 - i]]);
  if (!pairs.length) continue;
  const kinds = Object.keys(B).filter((k) => B[k].faction === fac && !["mine", "bulb", "thornwall", "heavyfoundry", "mooneyrie", "cannontower"].includes(k));
  P(`  seeing ${fac} buildings: ` + kinds.map((k) => {
    const d = [], seen = [];
    let built = 0;
    for (const [me, them] of pairs) {
      if (them.first[k] == null) continue;
      built++;
      const s = me.seenB[k] ?? me.seenB[k + "*"];
      if (s != null) { seen.push(s); d.push(Math.max(-60, s - them.first[k])); }
    }
    return built ? `${k} built ${built}, seen ${pct(seen.length, built)} at ${mmss(med(seen))} (+${Math.round(med(d))}s)` : null;
  }).filter((x) => x).join("; "));
}
P("First sight of an enemy army unit kind (median time over games where seen):");
for (const fac of ["concord", "court"]) {
  const t = {};
  for (const r of res) for (const i of [0, 1]) if (r.st[1 - i].fac === fac) for (const k in r.st[i].seenU) (t[k] = t[k] || []).push(r.st[i].seenU[k]);
  P(`  ${fac} units: ` + Object.keys(t).filter((k) => U[k]).sort((a, b) => med(t[a]) - med(t[b])).map((k) => `${k} ${mmss(med(t[k]))}`).join(", "));
}
// attack waves: AI modes
P("\nAI army modes: first 'attack' (median), number of attack waves per game:");
for (const fac of ["concord", "court"]) {
  const ps = res.flatMap((r) => r.st.filter((s) => s.fac === fac));
  const fa = ps.map((s) => (s.modes.find((m) => m[1] === "attack") || [null])[0]).filter((x) => x != null);
  const nw = ps.map((s) => s.modes.filter((m) => m[1] === "attack").length);
  P(`  ${fac}: first attack ${mmss(med(fa))}, waves ${mean(nw).toFixed(1)}, timings used: ` + Object.entries(ps.reduce((o, s) => { o[s.timing] = (o[s.timing] || 0) + 1; return o; }, {})).map(([k, v]) => k + " " + v).join(", "));
}
// script notes
const notes = res.flatMap((r) => r.st.filter((s) => s.script).map((s) => [s.script, s.notes]));
if (notes.length) {
  P("\nScript notes (mean per game):");
  const g = {};
  for (const [k, n] of notes) { g[k] = g[k] || { n: 0 }; g[k].n++; for (const x in n) if (typeof n[x] === "number") g[k][x] = (g[k][x] || 0) + n[x]; }
  for (const k of Object.keys(g).sort()) P(`  ${k}: ` + Object.keys(g[k]).filter((x) => x !== "n").map((x) => `${x} ${(g[k][x] / g[k].n).toFixed(1)}`).join(", "));
}

// ============================================================================================== sustain and utility
const sum_ = (a) => a.reduce((x, y) => x + y, 0);
const players = (pred) => res.flatMap((r) => r.st.map((s, i) => Object.assign({ r, i }, s)).filter((s) => !pred || pred(s)));
const madeV = (s, k) => (s.made[k] || 0) * cost(k);
const plan = (s) => s.fac + "/" + (s.script || s.strat);
const HEALERS = { surgeon: "surgeon", bloomheal: "oracle", repair: "engineer" };
function sustainTables() {
  P("\n==== Sustain and utility (per player-game)");
  for (const fac of ["concord", "court"]) {
    const ps = players((s) => s.fac === fac && s.healed);
    if (!ps.length) continue;
    const srcs = [...new Set(ps.flatMap((s) => Object.keys(s.healed)))];
    P(`  ${fac}: health healed as value, by source: ` + srcs.map((k) => `${k} ${Math.round(sum_(ps.map((s) => s.healed[k] || 0)) / ps.length)} (saved ${Math.round(sum_(ps.map((s) => (s.saved || {})[k] || 0)) / ps.length)}, ${(sum_(ps.map((s) => (s.savedN || {})[k] || 0)) / ps.length).toFixed(1)} units)`).join(", "));
    for (const [src, k] of Object.entries(HEALERS)) {
      const users = ps.filter((s) => (s.made[k] || 0) > 0 && (k !== "engineer" || (s.healed[src] || 0) > 0));
      if (!users.length || k === "engineer") continue;
      const h = sum_(users.map((s) => s.healed[src] || 0)), m = sum_(users.map((s) => madeV(s, k)));
      P(`     ${k} (in ${users.length} games that made one): healed ${Math.round(h / users.length)} a game, ${(h / Math.max(1, m)).toFixed(2)} per value of ${k}s made; value saved ${(sum_(users.map((s) => s.saved[src] || 0)) / Math.max(1, m)).toFixed(2)} per value made`);
    }
    const den = {};
    for (const s of ps) for (const k in s.denied) den[k] = (den[k] || 0) + s.denied[k];
    P(`     enemy fire denied (value of the damage the enemy could not deal): ` + (Object.keys(den).length ? Object.keys(den).map((k) => `${k} ${Math.round(den[k] / ps.length)}`).join(", ") : "none"));
    // soaked
    const soak = Object.keys(U).filter((k) => U[k].faction === fac && sum_(ps.map((s) => s.made[k] || 0)) > 0 && !(U[k].tags || []).includes("worker"));
    P(`     damage soaked per value made (damage taken as value / value made): ` + soak.map((k) => [k, sum_(ps.map((s) => (s.taken || {})[k] || 0)) / Math.max(1, sum_(ps.map((s) => madeV(s, k))))]).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(", "));
  }
  // fights by plan: army value (health-weighted) kept at the end of each fight and 30 s later
  P("\n  Fights (a run of damage to a player's army; army value at the start >= 400, damage taken >= 150): count a game, value kept at the end / 30 s later (mean of fights), share near a Relic");
  const byPlan = {};
  for (const s of players((s) => s.fights)) (byPlan[plan(s)] = byPlan[plan(s)] || []).push(s);
  for (const k of Object.keys(byPlan).sort()) {
    const ps = byPlan[k], fs = ps.flatMap((s) => s.fights);
    if (!fs.length) continue;
    const kept = mean(fs.map((f) => f.end / f.start)), later = mean(fs.filter((f) => f.after != null).map((f) => f.after / f.start));
    const heal = ps.filter((s) => (s.made.surgeon || 0) >= 2 || (s.made.oracle || 0) >= 2);
    const hf = heal.flatMap((s) => s.fights), nf = ps.filter((s) => !heal.includes(s)).flatMap((s) => s.fights);
    const rec = (l) => (l.length ? `${Math.round(mean(l.map((f) => f.end / f.start)) * 100)}% / ${Math.round(mean(l.filter((f) => f.after != null).map((f) => f.after / f.start)) * 100)}% (${l.length})` : "-");
    P(`    ${k.padEnd(22)} ${(fs.length / ps.length).toFixed(1)} a game, kept ${Math.round(kept * 100)}% / ${Math.round(later * 100)}%, near a Relic ${pct(fs.filter((f) => f.relic).length, fs.length)};  with healers ${rec(hf)}, without ${rec(nf)}`);
  }
  // base attacks and towers
  P("\n  Attacks on a base (enemy armed units, 3+ supply, within 12 tiles of a building): a game, median length, value lost an attack; with towers firing v without");
  for (const fac of ["concord", "court"]) {
    const ps = players((s) => s.fac === fac && s.raids);
    const all = ps.flatMap((s) => s.raids);
    if (!all.length) continue;
    const tw = all.filter((a) => a.tsecs > 0), nt = all.filter((a) => !a.tsecs);
    const f = (l) => (l.length ? `${l.length} attacks: ${Math.round(med(l.map((a) => a.t1 - a.t0)))} s, lost ${Math.round(mean(l.map((a) => a.lost)))}, workers ${mean(l.map((a) => a.w)).toFixed(1)}` : "-");
    P(`    ${fac}: ${(all.length / ps.length).toFixed(1)} a game; towers firing (${Math.round(mean(tw.map((a) => a.tsecs)))} tower-seconds) ${f(tw)}; no tower firing ${f(nt)}`);
  }
  // relics, detection, scouting, raids, early losses
  P("");
  for (const fac of ["concord", "court"]) {
    const ps = players((s) => s.fac === fac && s.relic);
    if (!ps.length) continue;
    const inc = ps.map((s) => s.relic.income / Math.max(1, sum_(s.samples.length ? s.samples[s.samples.length - 1].mined : [0])));
    P(`  ${fac}: Relic captures ${mean(ps.map((s) => s.relic.caps)).toFixed(1)} a game (lost ${mean(ps.map((s) => s.relic.lost)).toFixed(1)}), Relic income ${Math.round(mean(ps.map((s) => s.relic.income)))} = ${(mean(inc) * 100).toFixed(1)}% of income`);
    const cl = ps.filter((s) => s.det.cloak != null);
    P(`     cloak first seen near own things in ${pct(cl.length, ps.length)} of games (median ${mmss(med(cl.map((s) => s.det.cloak)))}); first detector median ${mmss(med(ps.map((s) => s.det.first)))} (${pct(ps.filter((s) => s.det.first != null).length, ps.length)}); after the first cloak: detector ${mmss(med(cl.map((s) => (s.det.after == null ? null : s.det.after - s.det.cloak))))} later (${pct(cl.filter((s) => s.det.after != null).length, cl.length)} got one)`);
    P(`     workers lost a game: to cloaked killers ${mean(ps.map((s) => s.wkCloak)).toFixed(1)} (${mean(ps.map((s) => s.wkCloakBlind)).toFixed(1)} with no detector at all), to raids (<= 10 enemy supply near) ${mean(ps.map((s) => s.wkRaid)).toFixed(1)}, to armies ${mean(ps.map((s) => s.wkArmy)).toFixed(1)}`);
    const sc = ps.map((s) => s.scouts || []);
    P(`     scouting trips a game ${mean(sc.map((l) => l.length)).toFixed(1)}: before 3:00 ${mean(sc.map((l) => l.filter((x) => x[0] < 180).length)).toFixed(1)}, 3-6 ${mean(sc.map((l) => l.filter((x) => x[0] >= 180 && x[0] < 360).length)).toFixed(1)}, 6-10 ${mean(sc.map((l) => l.filter((x) => x[0] >= 360 && x[0] < 600).length)).toFixed(1)}, 10+ ${mean(sc.map((l) => l.filter((x) => x[0] >= 600).length)).toFixed(1)}`);
    P(`     lost before 5:00: army value ${Math.round(mean(ps.map((s) => s.lost5.army)))}, workers ${mean(ps.map((s) => s.lost5.w)).toFixed(1)}`);
  }
}
if (!opt.brief) sustainTables();

// ============================================================================================== scripted plans
function scriptTable() {
  if (!SCR.length) return;
  P("\n==== Scripted plans (the script's seat): games, win (draw half), workers killed by the seat a game, by kind");
  const by = {};
  for (const r of SCR) { const i = r.st.findIndex((s) => s.script); if (i >= 0) (by[r.st[i].script] = by[r.st[i].script] || []).push([r, i]); }
  for (const k of Object.keys(by).sort()) {
    const l = by[k];
    const win = mean(l.map(([r, i]) => { const w = outcome(r); return w === i ? 1 : w < 0 ? 0.5 : 0; }));
    const wk = {}; for (const [r, i] of l) for (const x in r.st[i].wk) wk[x] = (wk[x] || 0) + r.st[i].wk[x];
    P(`  ${k.padEnd(16)} ${String(l.length).padStart(3)} games  win ${Math.round(win * 100)}%  workers killed ${(sum_(Object.values(wk)) / l.length).toFixed(1)}: ` + Object.entries(wk).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([x, v]) => `${x} ${(v / l.length).toFixed(1)}`).join(", "));
  }
}
if (!opt.brief) scriptTable();

// ============================================================================================== section 6 summary
function summary() {
  P("\n==== Summary: docs/faction_design_v2.md section 6A and 6B");
  const cf = res.filter((r) => r.facs[0] !== r.facs[1] && r.facs.length === 2);
  const wr = (games, pick) => { let n = 0, w = 0; for (const r of games) { const i = pick(r); if (i == null || i < 0) continue; n++; const o = outcome(r); w += o === i ? 1 : o < 0 ? 0.5 : 0; } return n ? `${Math.round(w / n * 100)}% (${n})` : "-"; };
  P(`  A1 Concord v Court: Concord ${wr(cf, (r) => r.facs.indexOf("concord"))}, Court ${wr(cf, (r) => r.facs.indexOf("court"))}`);
  const strats = [...new Set(cf.flatMap((r) => r.st.map((s) => s.fac + "/" + s.strat)))].sort();
  P(`  A2 AI strategies v the other faction: ` + strats.map((k) => `${k} ${wr(cf, (r) => r.st.findIndex((s) => s.fac + "/" + s.strat === k))}`).join(", "));
  P(`  A3 greedy opening v default / rush: no such opening yet (stage 7)`);
  const ff = cf.map((r) => { const n = Math.max(...r.st.map((s) => s.bins.length)); for (let b = 0; b < n; b++) { const v = r.st.reduce((a, x) => a + (x.bins[b] ? x.bins[b][0] : 0), 0); if (v >= 300) return b * 10; } return null; }).filter((x) => x != null);
  P(`  A4 first real fight median ${mmss(med(ff))}; decided before 10:00 ${pct(cf.filter((r) => !r.timeout && r.secs < 600).length, cf.length)}`);
  const ps = cf.flatMap((r) => r.st);
  if (ps[0] && ps[0].lost5) P(`  A5 army value lost before 5:00 a side ${Math.round(mean(ps.map((s) => s.lost5.army)))} (workers ${mean(ps.map((s) => s.lost5.w)).toFixed(1)})`);
  if (ps[0] && ps[0].relic) {
    const fs = ps.flatMap((s) => s.fights || []);
    P(`  A6 Relic captures a game ${mean(cf.map((r) => sum_(r.st.map((s) => s.relic.caps)))).toFixed(1)}; share of income ${(mean(ps.map((s) => s.relic.income / Math.max(1, sum_(s.samples[s.samples.length - 1].mined)))) * 100).toFixed(1)}%; fights within 10 tiles of a Relic ${pct(fs.filter((f) => f.relic).length, fs.length)}`);
  }
  {
    let behind = 0, cb = 0, ahead = 0, aw = 0;
    for (const r of cf) {
      const a = r.st.map((s) => (s.samples.find((x) => x.t === 600) || {}).army), h = r.st.map((s) => (s.samples.find((x) => x.t === 600) || {}).halls);
      const w = outcome(r); if (w < 0) continue;
      if (a[0] != null && a[1] != null) for (const i of [0, 1]) if (a[i] * 1.5 < a[1 - i]) { behind++; if (w === i) cb++; }
      if (h[0] != null && h[1] != null && h[0] !== h[1]) { ahead++; if (h[w] > h[1 - w]) aw++; }
    }
    P(`  A7 1.5x behind in army at 10:00 and won ${cb} of ${behind} (${pct(cb, behind)}); base lead at 10:00 won ${pct(aw, ahead)} (${ahead})`);
  }
  {
    const kinds = {}; for (const r of cf) { const x = classify(r); kinds[x.kind] = (kinds[x.kind] || 0) + 1; }
    P(`  A8 undecided at the limit ${pct(cf.filter((r) => r.timeout).length, cf.length)}; ended by a decisive battle ${pct((kinds.battle || 0) + (kinds["battle+trade"] || 0), cf.length)}`);
  }
  {
    const TECH = ["academy", "foundry", "works", "lodge", "aerodrome", "dock", "slipway", "moonwell", "sanctum", "den", "eyrie", "shrine", "nightbower", "roost"];
    const row = [];
    let all = 0, ok = 0;
    for (const k of TECH) {
      let b = 0, s90 = 0;
      for (const r of cf) for (const i of [0, 1]) {
        const them = r.st[1 - i], me = r.st[i];
        if (them.first[k] == null) continue;
        b++; const sn = me.seenB[k] ?? me.seenB[k + "*"];
        if (sn != null && sn - them.first[k] <= 90) s90++;
      }
      if (b) { row.push(`${k} ${pct(s90, b)}`); all += b; ok += s90; }
    }
    P(`  A9 tech buildings seen within 90 s of finishing: ${pct(ok, all)} overall; ` + row.join(", "));
  }
  {
    const eff = {}, t1 = {};
    for (const r of cf) for (const s of r.st) {
      const k = s.fac + "/" + s.strat;
      const smp = s.samples.find((x) => x.t === 840);
      if (smp && smp.comp) {
        let pv = 0; const pvk = {};
        for (const u in smp.comp) { const v = smp.comp[u] * cost(u); pv += v; pvk[u] = v; }
        if (pv > 0) { let h = 0; for (const u in pvk) { const q = pvk[u] / pv; if (q > 0) h -= q * Math.log(q); } (eff[k] = eff[k] || []).push(Math.exp(h)); }
      }
      for (const m of [600, 840, 1080]) {
        const x = s.samples.find((y) => y.t === m);
        if (!x || !x.comp) continue;
        let pv = 0, r1 = 0;
        for (const u in x.comp) { const v = x.comp[u] * cost(u); pv += v; if (u === "rifleman" || u === "archer") r1 += v; }
        if (pv > 0) (t1[k] = t1[k] || []).push(r1 / pv);
      }
    }
    P(`  A10 effective kinds at 14:00: ` + Object.keys(eff).sort().map((k) => `${k} ${mean(eff[k]).toFixed(1)}`).join(", "));
    P(`      tier-1 ranged (Riflemen, Archers) share of army value at 10-18 min: ` + Object.keys(t1).sort().map((k) => `${k} ${Math.round(mean(t1[k]) * 100)}%`).join(", "));
  }
  if (SCR.length) {
    const by = {};
    for (const r of SCR) { const i = r.st.findIndex((s) => s.script); if (i >= 0) (by[r.st[i].script] = by[r.st[i].script] || []).push([r, i]); }
    const w = (k) => (by[k] ? `${Math.round(mean(by[k].map(([r, i]) => { const o = outcome(r); return o === i ? 1 : o < 0 ? 0.5 : 0; })) * 100)}% (${by[k].length})` : "-");
    const wk = (k) => (by[k] ? (mean(by[k].map(([r, i]) => sum_(Object.values(r.st[i].wk)))).toFixed(1)) : "-");
    P(`  A11 switches at 7:00 (scripted): ` + ["c_bio2air", "c_bio2mech", "f_fey2beast", "f_beast2fey"].map((k) => `${k} ${w(k)}`).join(", ") + "; at 12:00+ into an answer: not scripted yet (stage 8)");
    P(`  A12 raids: workers killed a game by the raiding seat, and its win rate: ` + ["f_veil_harass", "c_gyro_harass", "c_spider_harass", "f_wolf_harass", "c_drop", "f_owl_drop"].map((k) => `${k} ${wk(k)} (${w(k)})`).join(", "));
  } else P(`  A11/A12: no scripted games in this input`);
  {
    const out = [];
    for (const fac of ["concord", "court"]) {
      const fps = cf.flatMap((r) => r.st.filter((s) => s.fac === fac));
      for (const k of Object.keys(U).filter((k) => U[k].faction === fac && !(U[k].tags || []).includes("worker") && !U[k].boss && k !== "mite" && (U[k].dmg || U[k].lightning || U[k].heal || U[k].detect))) {
        const m = sum_(fps.map((s) => s.made[k] || 0)) * cost(k), d = sum_(fps.map((s) => s.dealt[k] || 0));
        out.push(`${k} ${pct(fps.filter((s) => s.made[k]).length, fps.length)} ${m ? (d / m).toFixed(2) : "-"}`);
      }
    }
    P(`  A13 units: share of player-games that made one, dealt per value made: ` + out.join(", "));
  }
  // 6B
  if (ps[0] && ps[0].healed) {
    const hp = (k, src) => { const u = ps.filter((s) => (s.made[k] || 0) > 0); const m = sum_(u.map((s) => madeV(s, k))); return u.length ? `${(sum_(u.map((s) => s.healed[src] || 0)) / Math.max(1, m)).toFixed(2)} per value (${u.length} games), saved ${(sum_(u.map((s) => s.saved[src] || 0)) / Math.max(1, m)).toFixed(2)}` : "none made"; };
    P(`  B1 healing per healer's value: Surgeon ${hp("surgeon", "surgeon")}; Oracle (Healing Bloom) ${hp("oracle", "bloomheal")}; Engineer repair ${Math.round(mean(ps.filter((s) => s.fac === "concord").map((s) => s.healed.repair || 0)))} value a Concord game; regrowth ${Math.round(mean(ps.filter((s) => s.fac === "court").map((s) => s.healed.regen || 0)))} a Court game`);
    const soak = (k) => { const m = sum_(ps.map((s) => madeV(s, k))); return m ? (sum_(ps.map((s) => s.taken[k] || 0)) / m).toFixed(2) : "-"; };
    P(`  B3 damage soaked per value made: ` + ["sentinel", "boar", "ironclad", "behemoth", "walker", "landship"].map((k) => `${k} ${soak(k)}`).join(", "));
    const deny = (cause, k) => { const m = sum_(ps.map((s) => madeV(s, k))); return m ? (sum_(ps.map((s) => s.denied[cause] || 0)) / m).toFixed(2) : "none made"; };
    P(`  B4 enemy fire denied per value made: Thornweaver (roots) ${deny("roots", "thornweaver")}, Oracle (Thornwall) ${deny("thornwall", "oracle")}, Flamer: no denial mechanic`);
    const at = ps.flatMap((s) => s.raids || []);
    const tw = at.filter((a) => a.tsecs > 0), nt = at.filter((a) => !a.tsecs);
    P(`  B5 time bought: base attacks with towers firing last ${Math.round(med(tw.map((a) => a.t1 - a.t0)))} s and cost ${Math.round(mean(tw.map((a) => a.lost)))} (${tw.length}); without ${Math.round(med(nt.map((a) => a.t1 - a.t0)))} s, ${Math.round(mean(nt.map((a) => a.lost)))} (${nt.length})`);
    const fh = ps.filter((s) => (s.made.surgeon || 0) >= 2 || (s.made.oracle || 0) >= 2).flatMap((s) => s.fights), fn = ps.filter((s) => !((s.made.surgeon || 0) >= 2 || (s.made.oracle || 0) >= 2)).flatMap((s) => s.fights);
    const kp = (l) => `${Math.round(mean(l.map((f) => f.end / f.start)) * 100)}% at the end, ${Math.round(mean(l.filter((f) => f.after != null).map((f) => f.after / f.start)) * 100)}% 30 s later (${l.length} fights)`;
    P(`  B6 army value kept across fights: players with healers ${kp(fh)}; without ${kp(fn)}`);
  }
  P(`  B7 dev/r2_sustain.js: run separately`);
}
summary();

console.log((opt.brief ? out.slice(out.findIndex((l) => l.startsWith("\n==== Summary"))) : out).join("\n"));

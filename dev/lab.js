// Composition battle lab for faction design: realistic armies (each faction's tech paths, mixed paths, what the
// computer players build) fought at equal value on varied terrain, with scripted micro compared against plain
// attack-move, plus timing attacks and worker raids on a real base. Built on dev/scen_lib.js; nothing here changes
// the sim. Every mode prints tables and, with --json FILE, writes every result for later comparison.
//
//   node dev/lab.js . matrix   [--sizes 1000,2500,5000] [--upsl 0,1,2]   every Concord composition against every
//                                                                         Court one, both attack-moving
//   node dev/lab.js . sub      substitution: a quarter of a base army's value swapped for one unit kind, against a
//                              panel of enemy armies (does the unit earn a place in that army?)
//   node dev/lab.js . air      Engine (mech) armies, with and without Walkers, against each air unit and air mix
//   node dev/lab.js . terrain  attackers into defenders: open, 4- and 8-tile chokes, a ramp up to high ground (with
//                              and without a spotter), a bridge, a river line, the Court's Bloom, behind towers
//   node dev/lab.js . affinity one-kind armies attacking into and defending against a standard army per terrain
//   node dev/lab.js . micro    scripted micro (kite, focus, dodge, spread, pull wounded, retreat, flank, air picking,
//                              mortars sieged, repair, casters on/off, Tonic on/off) against plain attack-move
//   node dev/lab.js . tempo    early timing attacks on a real base (16 workers mining, the defender's army at home,
//                              reinforcements, towers, pulled workers) at several defender budgets
//   node dev/lab.js . raid     worker raids: stay-and-fight or hit-and-run, against no answer, a tower, a rally
//   node dev/lab.js . one A B [--terr open] [--microA kite,focus] [--size 2500]    a single match-up, verbose
// Armies are composition names (see COMPS below) or duel.js-style specs with counts (rifleman:20+walker:4).
// Options: --jobs N (parallel processes, default 6), --reps N (default 4; seeds and positions jittered),
//   --size N (default 2500), --ups N (default 1), --patch FILE (a JSON patch merged into data.json before the sim
//   loads: prototype stat changes, see scen_lib.merge), --json FILE, --only a,b (run only cases whose label
//   contains one of these), -v.
"use strict";
const path = require("path"), fs = require("fs"), cp = require("child_process");
const S = require("./scen_lib.js");
const argv = process.argv.slice(2);
const flags = {}, pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === "-v") flags.v = true;
  else if (a.startsWith("--")) flags[a.slice(2)] = argv[++i];
  else pos.push(a);
}
const dir = path.resolve(pos[0] || path.join(__dirname, ".."));
const mode = pos[1] || "help";
const PATCH = flags.patch ? JSON.parse(fs.readFileSync(flags.patch, "utf8")) : null;
const L = S.init(dir, PATCH), U = L.U, T = L.T;
const REPS = Number(flags.reps || 4), SIZE = Number(flags.size || 2500), UPS = Number(flags.ups ?? 1);
const JOBS = Math.min(Number(flags.jobs || 6), 6);
const ONLY = flags.only ? flags.only.split(",") : null;
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const sd = (a) => { const m = avg(a); return Math.sqrt(avg(a.map((x) => (x - m) * (x - m)))); };
const out = (s) => { if (!process.env.LAB_CHILD) console.log(s); };
const pct = S.pct;

// ============================================================================================== compositions
// Value shares in per cent. Paths: Concord infantry (Regiment), mech (Engine), air; Court fey (Host), beast
// (Brood), air; mixes; and the armies dev/match.js shows the computer players building.
const COMPS = {
  "C.rifle": { rifleman: 100 },
  "C.regiment": { rifleman: 55, flamer: 15, rocketeer: 15, surgeon: 15 },
  "C.bio_tank": { rifleman: 50, rocketeer: 20, ironclad: 30 },
  "C.ai_bio": { rifleman: 45, rocketeer: 20, ironclad: 15, walker: 10, flamer: 10 },
  "C.rifle_walker": { rifleman: 55, walker: 45 },
  "C.ai_mech": { rifleman: 40, walker: 35, ironclad: 20, rocketeer: 5 },
  "C.engine": { walker: 35, ironclad: 45, mortar: 20 },
  "C.engine_raid": { spider: 30, walker: 40, ironclad: 30 },
  "C.heavy": { ironclad: 70, mortar: 30 },
  "C.siege": { rifleman: 45, walker: 25, mortar: 30 },
  "C.marks": { rifleman: 55, sniper: 20, rocketeer: 25 },
  "C.bio_air": { rifleman: 50, gyro: 30, rocketeer: 20 },
  "C.air": { gyro: 65, dreadnought: 35 },
  "F.archer": { archer: 100 },
  "F.host": { archer: 55, sentinel: 45 },
  "F.host_storm": { archer: 45, sentinel: 35, stormcaller: 20 },
  "F.host_weaver": { archer: 45, sentinel: 35, thornweaver: 20 },
  "F.host_oracle": { archer: 50, sentinel: 35, oracle: 15 },
  "F.ai_fey": { archer: 50, sentinel: 30, veilblade: 15, oracle: 5 },
  "F.brood": { wolf: 20, boar: 35, spitter: 45 },
  "F.ai_beast": { spitter: 35, boar: 30, wolf: 20, behemoth: 15 },
  "F.brood_heavy": { boar: 25, spitter: 40, behemoth: 35 },
  "F.beast_fey": { archer: 45, boar: 25, spitter: 30 },
  "F.arch_beh": { archer: 60, behemoth: 40 },
  "F.spit_swarm": { spitter: 50, swarm: 50 },
  "F.air": { roc: 40, swarm: 30, glimmerwing: 30 },
};
const C_COMPS = Object.keys(COMPS).filter((k) => k.startsWith("C.")), F_COMPS = Object.keys(COMPS).filter((k) => k.startsWith("F."));
// a composition at a budget: counts rounded from the shares, the first (core) kind absorbing the difference; null if a
// kind with a real share costs more than 60% of the budget (a Behemoth army at 1000 is not a real army)
function build(name, budget) {
  if (!COMPS[name]) {
    const l = S.parseArmy(name);
    return l.every((e) => e[1] != null) ? l : S.fill(l, budget);
  }
  const parts = Object.entries(COMPS[name]), tot = parts.reduce((s, p) => s + p[1], 0);
  const list = [];
  for (const [k, sh] of parts) {
    const c = S.unitCost(k);
    if (sh >= 15 && c > 0.6 * budget) return null;
    let n = Math.round((sh / tot) * budget / c);
    if (!n && sh >= 10 && c <= 0.5 * budget) n = 1;
    list.push([k, n]);
  }
  const core = list[0], diff = budget - S.armyValue(list);
  core[1] = Math.max(1, core[1] + Math.round(diff / S.unitCost(core[0])));
  return list.filter((e) => e[1] > 0);
}
const facOfList = (l) => (l.some(([k]) => S.facOf(k) === "court") ? "court" : "concord");
const kindsOf = (l) => l.map((e) => e[0]);

// ============================================================================================== parallel jobs
// Jobs are plain objects; with --jobs > 1 they go to forked copies of this script (each loads the sim once).
async function runJobs(jobs) {
  if (JOBS <= 1 || jobs.length < 4) return jobs.map(runJob);
  const res = new Array(jobs.length);
  let next = 0, done = 0;
  const t0 = Date.now();
  await new Promise((resolve, reject) => {
    const kids = [];
    for (let k = 0; k < Math.min(JOBS, jobs.length); k++) {
      const ch = cp.fork(__filename, argv, { env: { ...process.env, LAB_CHILD: "1" } });
      kids.push(ch);
      const feed = () => { if (next < jobs.length) { ch.send({ i: next, job: jobs[next] }); next++; } else ch.send({ quit: true }); };
      ch.on("message", (m) => {
        if (m.err) { for (const k of kids) k.kill(); reject(new Error(m.err)); return; }
        res[m.i] = m.r; done++;
        if (flags.v && done % 100 === 0) process.stderr.write(`  ${done}/${jobs.length} ${((Date.now() - t0) / 1000).toFixed(0)}s\n`);
        if (done === jobs.length) resolve();
        feed();
      });
      ch.on("error", reject);
      feed();
    }
  });
  return res;
}
if (process.env.LAB_CHILD) {
  process.on("message", (m) => {
    if (m.quit) { process.exit(0); }
    try { process.send({ i: m.i, r: runJob(m.job) }); } catch (e) { process.send({ err: e.stack }); }
  });
}
function runJob(job) {
  if (job.t === "battle") return battle(job);
  if (job.t === "tempo") return tempoOne(job);
  if (job.t === "raid") return raidOne(job);
  throw new Error("job " + job.t);
}

// ============================================================================================== battles
// jitter of start positions (its own generator, so the sim's Math.random sequence stays the seed's)
function jrand(seed) { let s = (seed * 2654435761) >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 - 0.5; }; }
const DEFEND_TERR = ["dopen", "choke4", "choke8", "ramp", "ramp+spot", "bridge", "static", "bloomd"];

// stats: value dealt (to the target's cost, by the share of its health taken) by attacker kind and side
function hookStats(g) {
  const st = { dealt: {}, ff: {} };
  const orig = g.damage;
  g.damage = function (t, amount, so, ap, attacker) {
    const hp0 = t.hp;
    const r = orig.call(this, t, amount, so, ap, attacker);
    const d = hp0 - Math.max(0, t.hp);
    if (d > 0 && t.owner >= 0 && !t.is_res && t.maxhp) {
      const v = (d / t.maxhp) * S.val(t);
      const k = so + ":" + (attacker ? attacker.kind : "cloud");
      const tab = t.owner === so ? st.ff : st.dealt;
      tab[k] = (tab[k] || 0) + v;
    }
    return r;
  };
  return st;
}

// The terrain: "open" (both attack-move from the start, 18 tiles apart); the rest have the attacker (side 0) start 16
// tiles before a line in the middle and the defender (side 1) wait 6 tiles behind it until half the attackers are
// across, one of its units is hurt, or 60 s have passed: "dopen" (no feature), "choke4"/"choke8" (a rock wall with a gap), "ramp" (the
// defenders on a plateau, a 3-tile ramp, no vision up the cliff), "ramp+spot" (the same with an elevated Observation
// Tower of the attacker's at the foot of the ramp, seeing the defenders), "bridge" (a 5-tile-wide river with a 5-tile bridge), "static" (dopen, the defender's list holds
// towers), "bloomd" (dopen on the Court's Bloom), "river" (both attack-move, a 4-tile river between them with the
// only bridge 24 tiles to the side: ranged units can shoot across), "bloom" (open on the Court's Bloom).
function setTerrain(g, terr) {
  const W = g.W, mid = Math.floor(W / 2);
  const geo = { lineX: mid, cross: mid + 1.5, defend: DEFEND_TERR.includes(terr) };
  if (terr === "choke4") { S.rock(g, mid, 1, mid + 1, mid - 3); S.rock(g, mid, mid + 2, mid + 1, W - 2); }
  if (terr === "choke8") { S.rock(g, mid, 1, mid + 1, mid - 5); S.rock(g, mid, mid + 4, mid + 1, W - 2); }
  if (terr.startsWith("ramp")) S.plateau(g, mid, W - 2, 3);
  if (terr === "bridge") { S.river(g, mid - 2, mid + 2, [[mid - 2, mid + 2]]); geo.cross = mid + 3; }
  if (terr === "river") S.river(g, mid - 2, mid + 1, [[mid + 22, mid + 26]]);
  return geo;
}

function battle(job) {
  S.reseed(job.seed);
  const jr = jrand(job.seed + 77);
  const A = job.A, B = job.B, terr = job.terr || "open";
  const fa = facOfList(A), fb = facOfList(B);
  const bl = terr === "bloom" || terr === "bloomd" || job.bloom;
  const bloomOwner = bl ? (fb === "court" ? 1 : fa === "court" ? 0 : -1) : -1;
  const g = S.arena(fa, fb, { map: "CF", bloom: bloomOwner >= 0 ? [bloomOwner] : [], seeAll: !!job.seeAll });
  if (!job.cloak) g.detected_by = () => true;          // cloaked units fight as if detected (the comps are battles, not raids)
  S.giveUps(g, 0, kindsOf(A), job.ups[0], job.skip ? job.skip[0] : []);
  S.giveUps(g, 1, kindsOf(B), job.ups[1], job.skip ? job.skip[1] : []);
  // the casters' own researches exist at every level (they make the unit what it is)
  for (const pi of [0, 1]) {
    const ks = kindsOf(pi ? B : A);
    if (ks.includes("thornweaver")) S.research(g, pi, ["blightbloom", "graspingRoots"]);
    if (ks.includes("oracle")) S.research(g, pi, ["wispLanterns", "bloomsong"]);
    if (job.res && job.res[pi]) S.research(g, pi, job.res[pi]);
    g.players[pi].coal = g.players[pi].aether = 20000;     // repair and mites cost money
  }
  const geo = setTerrain(g, terr);
  const mid = geo.lineX, cy = mid * T;
  let a, b;
  const jx = () => jr() * 3 * T, jy = () => jr() * 3 * T;
  if (geo.defend) {
    b = S.place(g, 1, B, (mid + (terr === "bridge" ? 8 : 6)) * T + jx(), cy + jy(), -1);
    a = S.place(g, 0, A, (mid - 16) * T + jx(), cy + jy(), 1, { spread: job.spreadA || 1 });
  } else {
    const gap = (job.gap || 18) * T;
    a = S.place(g, 0, A, mid * T - gap / 2 + jx(), cy + jy(), 1, { spread: job.spreadA || 1 });
    b = S.place(g, 1, B, mid * T + gap / 2 + jx(), cy + jy(), -1, { spread: job.spreadB || 1 });
  }
  if (terr === "ramp+spot") {
    // a spotter that sees up the cliff: an (elevated, unkillable) Observation Tower at the foot of the ramp, out of
    // the defenders' reach while they wait (a hovering balloon soaked up the defenders' fire and skewed the result)
    const sp = g.place_building("watchtower", 0, mid - 4, Math.floor(cy / T) - 1, true);
    sp.hp = sp.maxhp = 1e6;
  }
  const sides = [a, b];
  const st = hookStats(g);
  const ctl = [new Ctl(g, 0, a, b, job.micro ? job.micro[0] : [], job), new Ctl(g, 1, b, a, job.micro ? job.micro[1] : [], job)];
  let woke = !geo.defend;
  const r = S.fight(g, sides, {
    secs: job.secs || 180, quiet: 25,
    tick: (t) => {
      if (!woke && t % 10 === 0) {
        const la = S.alive(a).filter((u) => !u.is_bld);
        // ... or as soon as the defenders are being hurt (a real defender does not stand and take shells from range 11)
        if (la.filter((u) => u.x > geo.cross * T).length * 2 >= la.length || t > 60 * 30 || b.some((e) => !e.is_bld && (e.dead || e.hp < e.maxhp))) woke = true;
      }
      ctl[0].tick(t); ctl[1].tick(t);
      if (t % 90 === 0) S.amoveBoth(g, sides, [(u) => ctl[0].owns(u), woke ? (u) => ctl[1].owns(u) : () => true]);
      if (t % 15 === 3) { if (!ctl[0].has("nospell")) S.abilities(g, 0, ctl[0].abopt); if (!ctl[1].has("nospell")) S.abilities(g, 1, ctl[1].abopt); }
    },
  });
  // units that ran home (retreat micro) count as saved
  const left = r.left.slice();
  for (const i of [0, 1]) left[i] += ctl[i].saved / r.value[i];
  const score = left[0] - left[1];
  const fielded = [{}, {}], lost = [{}, {}];
  sides.forEach((s, i) => s.forEach((e) => {
    fielded[i][e.kind] = (fielded[i][e.kind] || 0) + S.val(e);
    if (!ctl[i].escaped.has(e.id)) lost[i][e.kind] = (lost[i][e.kind] || 0) + S.val(e) * (e.dead || e.hp <= 0 ? 1 : 1 - e.hp / e.maxhp);
  }));
  return { score, left, secs: r.secs, value: r.value, dealt: st.dealt, ff: st.ff, fielded, lost, extra: ctl.map((c) => c.note) };
}

// ============================================================================================== micro scripts
// One controller per side. Scripts own the units they steer (owns(u)), so the periodic attack-move leaves those alone.
class Ctl {
  constructor(g, pidx, mine, foes, micro, job) {
    Object.assign(this, { g, pidx, mine, foes, micro: new Set(micro), job });
    this.own = new Map();          // unit id -> tick until which a script steers it (Infinity: for good)
    this.escaped = new Set(); this.saved = 0;
    this.note = {};
    this.abopt = {};
    this.dir = pidx === 0 ? 1 : -1;        // the way this side faces
    this.home = pidx === 0 ? 3 * T : (g.W - 3) * T;
    this.state = {};
    if (this.micro.has("noroots")) this.abopt.noRoots = true;
  }
  has(m) { return this.micro.has(m); }
  owns(u) { const t = this.own.get(u.id); return t != null && t > this.g.tick; }
  take(u, ticks) { this.own.set(u.id, ticks === Infinity ? Infinity : this.g.tick + ticks); }
  release(u) { this.own.delete(u.id); }
  cmd(m) { this.g.handle_cmd(this.pidx, m); }
  vis() { return S.alive(this.foes).filter((e) => this.g.visible_to(this.pidx, e)); }
  // attack-move these units at the enemy's centre (nothing to do when the enemy is gone)
  charge(ids) { const l = S.alive(this.foes); if (!l.length || !ids.length) return; const [ex, ey] = S.centre(l); this.cmd({ c: "amove", ids, x: ex, y: ey }); }
  strength(list) { return S.alive(list).reduce((s, e) => s + S.val(e) * e.hp / e.maxhp, 0); }
  tick(t) {
    const g = this.g;
    if (t === 0) this.start();
    if (this.has("retreat") && t % 15 === 0) this.retreat();
    if (this.state.retreating) { this.escape(); return; }
    if (this.has("flank") && t % 10 === 0) this.flank(t);
    if (this.has("hold") && t % 15 === 0) this.hold();
    if (this.has("dodge") && t % 3 === 0) this.dodge();
    if (this.has("pull") && t % 15 === 5) this.pull();
    if (this.has("siege") && t % 10 === 2) this.siege();
    if (this.has("airpick") && t % 6 === 1) this.airpick();
    if (this.has("repair") && t % 15 === 7) this.repair();
    if (this.has("howdah") && t === 300) this.note.riders = S.alive(this.mine).filter((u) => u.inside).length;
    if (this.has("kite") && t % 3 === 1) {
      // ranged units that outrange the nearest threat stutter-step; the rest fight normally
      S.kiteScript(g, this.pidx, this.mine, this.foes, (u) => {
        if (this.owns(u) && !this.kiting(u)) return false;
        const ok = this.kiteCase(u);
        if (ok) this.take(u, 6); else if (this.kiting(u)) this.release(u);
        if (ok) (this.state.kiters ||= new Set()).add(u.id); else if (this.state.kiters) this.state.kiters.delete(u.id);
        return ok;
      });
    }
    if (this.has("focus") && t % 3 === 2) this.focus();
    if (this.has("spread") && t % 90 === 45) this.spreadMove();
  }
  kiting(u) { return this.state.kiters && this.state.kiters.has(u.id); }
  kiteCase(u) {
    const g = this.g, rng = g.stat_range(u) / T;
    if (u.air || rng < 3 || !u.data.dmg) return false;
    let near = null, nd = 1e9;
    for (const e of this.vis()) if (!e.is_bld && g.can_hit(e, u) !== false && e.data.dmg) { const d = g.edge_dist(u, e); if (d < nd) { nd = d; near = e; } }
    if (!near || nd > 10 * T) return false;
    const er = (near.data.range || 0.5);
    return rng > er + 0.9 && g.stat_speed(u) >= g.stat_speed(near) * 0.8;
  }
  start() {
    const g = this.g;
    if (this.has("howdah")) {
      // archers ride the Behemoths (two to a beast)
      const beasts = S.alive(this.mine).filter((u) => u.data.howdah);
      const arch = S.alive(this.mine).filter((u) => u.kind === "archer");
      beasts.forEach((b, i) => { const two = arch.slice(i * 2, i * 2 + 2); if (two.length) this.cmd({ c: "board", ids: two.map((u) => u.id), tid: b.id }); two.forEach((u) => this.take(u, Infinity)); });
    }
    if (this.has("flank")) {
      // the faster half of the army by value swings round one side; the rest waits for it
      const l = S.alive(this.mine).filter((u) => !u.is_bld).sort((x, y) => g.stat_speed(y) - g.stat_speed(x));
      const tot = l.reduce((s, u) => s + S.val(u), 0);
      let acc = 0;
      this.state.flankers = [];
      for (const u of l) { if (acc >= tot / 2) break; acc += S.val(u); this.state.flankers.push(u); }
      const [fx, fy] = S.centre(this.foes);
      const side = this.state.flankSide = fy < g.W * T / 2 ? 1 : -1;
      // out to the side first (16 tiles), then along to level with the enemy's centre: they come in from the flank
      const [ox, oy] = S.centre(l);
      this.state.fpt = [fx + this.dir * 1 * T, fy + side * 15 * T];
      const ids = this.state.flankers.map((u) => u.id);
      this.cmd({ c: "move", ids, x: ox + this.dir * 3 * T, y: oy + side * 16 * T });
      this.cmd({ c: "move", ids, x: this.state.fpt[0], y: this.state.fpt[1], q: true });
      for (const u of l) this.take(u, Infinity);
      this.cmd({ c: "stop", ids: l.filter((u) => !this.state.flankers.includes(u)).map((u) => u.id) });
      this.state.fphase = 0;
    }
  }
  flank(t) {
    if (this.state.fphase !== 0) return;
    const fl = S.alive(this.state.flankers);
    const [x, y] = fl.length ? S.centre(fl) : [0, 0];
    const foeNear = this.vis().some((e) => fl.some((u) => Math.hypot(e.x - u.x, e.y - u.y) < 5 * T));
    const main = S.alive(this.mine).filter((u) => !this.state.flankers.includes(u));
    const mainHit = main.some((u) => u.hp < u.maxhp);
    if (!fl.length || Math.hypot(x - this.state.fpt[0], y - this.state.fpt[1]) < 5 * T || foeNear || mainHit || t > 30 * 30) {
      this.state.fphase = 1;
      this.note.flankAt = t / 30;
      for (const u of S.alive(this.mine)) this.release(u);
      this.charge(S.alive(this.mine).map((u) => u.id));
    }
  }
  hold() {
    // stand until the enemy comes within 10 tiles of the army, then fight (a defensive posture)
    if (this.state.holdDone) return;
    const [cx, cy] = S.centre(this.mine);
    const close = this.vis().some((e) => Math.hypot(e.x - cx, e.y - cy) < 10 * T);
    for (const u of S.alive(this.mine)) if (close) this.release(u); else if (!u.data.groundAttack || !this.has("siege")) this.take(u, Infinity);
    if (close) this.state.holdDone = true;
  }
  retreat() {
    // give up a lost fight: everything runs for home once our strength is under 60% of what we can see of theirs
    if (this.state.retreating) return;
    const mine = this.strength(this.mine), theirs = this.strength(this.vis());
    const v0 = this.state.v0 ||= mine;
    if (mine < v0 * 0.95 && mine < 0.6 * theirs) {
      this.state.retreating = true;
      this.note.retreatAt = this.g.tick / 30;
      for (const u of S.alive(this.mine)) this.take(u, Infinity);
    }
  }
  escape() {
    for (const u of S.alive(this.mine)) {
      if (u.is_bld) continue;
      if (Math.abs(u.x - this.home) < 3 * T) {
        // home: out of the fight, its remaining value saved
        this.saved += S.val(u) * u.hp / u.maxhp;
        this.escaped.add(u.id);
        this.g.ents.delete(u.id);
        u.dead = true;
        continue;
      }
      if (this.g.tick % 30 === 0) this.cmd({ c: "move", ids: [u.id], x: this.home, y: u.y });
    }
  }
  dodge() {
    // step out of where a lightning bolt or a mortar shell is about to land, and out of Blight clouds
    const g = this.g;
    const threats = [];
    for (const p of g.projectiles) if (p.tid == null && p.owner !== this.pidx && p.splash > 0 && !p.air && p.t > 0.15) threats.push([p.x, p.y, p.splash]);
    for (const c of g.clouds) if (c.owner !== this.pidx) threats.push([c.x, c.y, c.r]);
    for (const s of g.storms || []) if (s.owner !== this.pidx) threats.push([s.x, s.y, s.r]);      // a storm, warned or breaking
    if (!threats.length) return;
    for (const u of S.alive(this.mine)) {
      if (u.air || u.is_bld || (u.order && u.order.t === "cast")) continue;
      for (const [x, y, r] of threats) {
        const d = Math.hypot(u.x - x, u.y - y);
        if (d < r + u.r + 4) {
          let vx = (u.x - x) / (d || 1), vy = (u.y - y) / (d || 1);
          if (d < 2) { vx = -this.dir; vy = 0; }
          const k = r + u.r + 0.7 * T;
          this.cmd({ c: "move", ids: [u.id], x: x + vx * k, y: y + vy * k });
          this.take(u, 24);
          (this.state.dodged ||= new Set()).add(u.id);
          this.note.dodges = (this.note.dodges || 0) + 1;
          break;
        }
      }
    }
    // dodgers whose time is up go back to fighting
    if (this.state.dodged) for (const id of [...this.state.dodged]) {
      const u = g.ents.get(id);
      if (!u || u.dead) { this.state.dodged.delete(id); continue; }
      if (!this.owns(u)) { this.state.dodged.delete(id); this.charge([id]); }
    }
  }
  pull() {
    // wounded units (under 30%) walk 7 tiles behind the army; back in at 80% (healed) or after 15 s
    const g = this.g, st = this.state;
    st.pulled ||= new Map();
    const healthy = S.alive(this.mine).filter((u) => !st.pulled.has(u.id) && !u.is_bld);
    if (!healthy.length) return;
    const [cx, cy] = S.centre(healthy);
    for (const u of S.alive(this.mine)) {
      if (u.is_bld || !u.data.dmg) continue;
      if (!st.pulled.has(u.id) && u.hp < u.maxhp * 0.3) {
        st.pulled.set(u.id, g.tick);
        this.take(u, Infinity);
        this.note.pulled = (this.note.pulled || 0) + 1;
      }
      if (st.pulled.has(u.id)) {
        const since = g.tick - st.pulled.get(u.id);
        if (u.hp > u.maxhp * 0.8 || since > 15 * 30) {
          st.pulled.delete(u.id); this.release(u);
          this.charge([u.id]);
        } else this.cmd({ c: "move", ids: [u.id], x: cx - this.dir * 7 * T, y: cy + (u.y - cy) * 0.5 });
      }
    }
    // healers follow the pulled-back group
    const pulled = [...st.pulled.keys()].map((id) => g.ents.get(id)).filter((u) => u && !u.dead);
    if (pulled.length >= 2) {
      const heal = S.alive(this.mine).filter((u) => u.data.heal);
      const [px, py] = S.centre(pulled);
      if (heal.length && this.note.pulled) this.cmd({ c: "move", ids: heal.slice(0, Math.ceil(heal.length / 2)).map((u) => u.id), x: px, y: py });
    }
  }
  focus() {
    // ranged units about to fire pick the target worth most per health left, not already doomed by others' shots
    const g = this.g;
    const fs = this.vis().filter((e) => !e.is_bld);
    const pend = new Map();
    for (const u of S.alive(this.mine)) {
      if (u.is_bld || !u.data.dmg || (u.data.range || 0) < 2.5 || (this.owns(u) && !this.state.focusers?.has(u.id))) continue;
      const rng = g.stat_range(u);
      const cands = fs.filter((e) => g.can_hit(u, e) && g.edge_dist(u, e) <= rng + 0.3 * T);
      (this.state.focusers ||= new Set());
      if (!cands.length) { if (this.state.focusers.has(u.id)) { this.state.focusers.delete(u.id); this.release(u); } continue; }
      this.state.focusers.add(u.id); this.take(u, 30);
      if (u.cd > 0.15 && u.target != null && cands.some((e) => e.id === u.target)) continue;
      const dmg = u.data.dmg * 1.2;
      let best = null, bs = -1;
      for (const e of cands) {
        const left = e.hp - (pend.get(e.id) || 0);
        if (left <= 0) continue;
        const s = S.unitCost(e.kind) / e.maxhp / Math.max(left, dmg) * e.maxhp;
        if (s > bs) { bs = s; best = e; }
      }
      if (!best) best = cands[0];
      pend.set(best.id, (pend.get(best.id) || 0) + dmg);
      if (!(u.order && u.order.t === "attack" && u.order.id === best.id)) this.cmd({ c: "attack", ids: [u.id], tid: best.id });
    }
  }
  spreadMove() {
    // keep the starting (wide) formation: each unit attack-moves to the enemy's centre plus its own place in the line
    const own = S.alive(this.mine).filter((u) => !u.is_bld && !(this.owns(u) && !this.state.spread?.has(u.id)));
    if (!own.length || !S.alive(this.foes).length) return;
    const [cx, cy] = S.centre(own), [ex, ey] = S.centre(this.foes);
    this.state.spread ||= new Set();
    for (const u of own) {
      this.state.spread.add(u.id); this.take(u, 95);
      if (u.target != null) continue;
      this.cmd({ c: "amove", ids: [u.id], x: ex + (u.x - cx), y: ey + (u.y - cy) });
    }
  }
  siege() {
    // mortars stay 8 tiles behind their own front (standing still while anything is in reach) and shell the most valuable enemy clump in reach, leading walkers,
    // never within reach of their own units
    const g = this.g;
    const morts = S.alive(this.mine).filter((u) => u.data.groundAttack);
    if (!morts.length) return;
    const rest = S.alive(this.mine).filter((u) => !u.data.groundAttack && !u.air && !u.is_bld);
    const fs = this.vis().filter((e) => !e.is_bld);
    const S2 = S;
    // the enemies' velocities (for leading the shot)
    for (const e of fs) { if (e._lt2 != null) { const dt = (g.tick - e._lt2) / 30; if (dt > 0) { e._vx2 = (e.x - e._lx2) / dt; e._vy2 = (e.y - e._ly2) / dt; } } e._lx2 = e.x; e._ly2 = e.y; e._lt2 = g.tick; }
    for (const u of morts) {
      this.take(u, Infinity);
      const d = u.data, rng = g.stat_range(u), minr = (d.minRange || 0) * T;
      const inReach = fs.some((e) => { const dd = Math.hypot(e.x - u.x, e.y - u.y); return dd <= rng + T && dd >= minr; });
      if (rest.length && !inReach) {
        const front = rest.reduce((m, e) => (this.dir > 0 ? Math.max(m, e.x) : Math.min(m, e.x)), this.dir > 0 ? -1e9 : 1e9);
        const want = front - this.dir * 8 * T;
        if ((u.x - want) * this.dir > 1.5 * T || (want - u.x) * this.dir > 4 * T) { this.cmd({ c: "move", ids: [u.id], x: want, y: S2.centre(rest)[1] + (u.y - S2.centre(morts)[1]) }); continue; }
      }
      if (u.cd > 0.1 || (u.order && u.order.t === "ground")) continue;
      let best = null, bv = 0;
      for (const e of fs) {
        const fl = Math.hypot(e.x - u.x, e.y - u.y) / (6 * T);
        const px = e.x + (e._vx2 || 0) * fl, py = e.y + (e._vy2 || 0) * fl;
        const dd = Math.hypot(px - u.x, py - u.y);
        if (dd > rng || dd < minr) continue;
        const r = g.stat_splash(u) || d.splash * T;
        let v = 0;
        for (const f of fs) { const fl2 = fl; if (Math.hypot(f.x + (f._vx2 || 0) * fl2 - px, f.y + (f._vy2 || 0) * fl2 - py) <= r) v += S.unitCost(f.kind); }
        for (const m of rest) if (Math.hypot(m.x - px, m.y - py) <= r + 0.7 * T) v -= S.unitCost(m.kind) * 2;
        if (v > bv) { bv = v; best = [px, py]; }
      }
      if (best) { this.cmd({ c: "ground", ids: [u.id], x: best[0], y: best[1] }); this.note.shells = (this.note.shells || 0) + 1; }
      else if (fs.some((e) => g.edge_dist(u, e) <= rng)) this.release(u);
    }
  }
  airpick() {
    // aircraft hit what stands outside the enemy's anti-air cover, keep out of it otherwise, and fly home hurt
    const g = this.g;
    const air = S.alive(this.mine).filter((u) => u.air);
    if (!air.length) return;
    const fs = this.vis();
    const aa = fs.filter((e) => !e.is_bld ? (e.data.targets === "both" || e.data.targets === "air" || g.aa_weapon(e)) : (e.data.targets === "both" || e.data.targets === "air"));
    const reach = (e) => ((g.aa_weapon(e)?.range ?? (e.data.range || 0)) + 1.5) * T;
    const covered = (x, y, pad = 0) => aa.some((e) => Math.hypot(e.x - x, e.y - y) < reach(e) + pad);
    for (const u of air) {
      this.take(u, Infinity);
      if (u.hp < u.maxhp * 0.3) { this.cmd({ c: "move", ids: [u.id], x: this.home, y: u.y }); continue; }
      const cands = fs.filter((e) => g.can_hit(u, e) && !covered(e.x, e.y, -g.stat_range(u) * 0.5));
      if (cands.length) {
        const e = cands.reduce((p, q) => (Math.hypot(p.x - u.x, p.y - u.y) < Math.hypot(q.x - u.x, q.y - u.y) ? p : q));
        if (!(u.order && u.order.t === "attack" && u.order.id === e.id)) this.cmd({ c: "attack", ids: [u.id], tid: e.id });
      } else if (covered(u.x, u.y)) {
        // nothing safe to hit and in danger: back off from the nearest anti-air
        const e = aa.reduce((p, q) => (Math.hypot(p.x - u.x, p.y - u.y) < Math.hypot(q.x - u.x, q.y - u.y) ? p : q));
        const d = Math.hypot(u.x - e.x, u.y - e.y) || 1;
        this.cmd({ c: "move", ids: [u.id], x: u.x + (u.x - e.x) / d * 3 * T, y: u.y + (u.y - e.y) / d * 3 * T });
      } else if (!aa.length || !fs.length) {
        this.release(u);
      } else {
        // wait near the edge of the cover, on the far side of the enemy army's centre
        const [ex, ey] = S.centre(fs);
        const ang = Math.atan2(u.y - ey, u.x - ex);
        const rr = Math.max(...aa.map((e) => Math.hypot(e.x - ex, e.y - ey) + reach(e))) + 1.5 * T;
        this.cmd({ c: "move", ids: [u.id], x: ex + Math.cos(ang) * rr, y: ey + Math.sin(ang) * rr });
      }
    }
  }
  repair() {
    // Engineers with the army mend the most damaged machine near the front
    const g = this.g;
    const eng = S.alive(this.mine).filter((u) => u.kind === "engineer");
    const mech = S.alive(this.mine).filter((u) => (u.data.tags || []).includes("mech") && u.hp < u.maxhp * 0.9);
    for (const e of eng) {
      this.take(e, Infinity);
      if (e.order && e.order.t === "repair") continue;
      if (!mech.length) { const rest = S.alive(this.mine).filter((u) => u.kind !== "engineer"); if (rest.length) { const [cx, cy] = S.centre(rest); this.cmd({ c: "move", ids: [e.id], x: cx - this.dir * 2 * T, y: cy }); } continue; }
      const m = mech.reduce((p, q) => (p.hp / p.maxhp < q.hp / q.maxhp ? p : q));
      this.cmd({ c: "repair", ids: [e.id], tid: m.id });
      this.note.repairs = (this.note.repairs || 0) + 1;
    }
  }
}


// ============================================================================================== a real base
// Copperfen with both players' starting bases; the defender (side 1) has its hall and 16 workers mining (Court: three
// to a vent, the rest on coal with Coal Roots grown). Returns the pieces the tempo and raid modes need.
function realBase(atkFac, defFac, seed) {
  S.reseed(seed);
  const g = new L.Game([["A", false, atkFac, null], ["D", false, defFac, null]], () => {}, () => {}, 7, "CF");
  g.check_end = () => {};
  g.W = Math.round(Math.sqrt(g.terrain.length));
  const hall = [...g.ents.values()].find((e) => e.is_bld && e.owner === 1 && e.data.townhall);
  const wk = defFac === "court" ? "sprig" : "engineer";
  for (const p of g.players) { p.cap = 200; }
  g.update_supply = () => {};
  const ws = [...g.ents.values()].filter((e) => e.owner === 1 && e.kind === wk);
  for (let i = 0; i < 10; i++) ws.push(g.spawn_unit(wk, 1, hall.x + (i % 5 - 2) * 14, hall.y + (i < 5 ? -1 : 1) * 3 * T));
  const near = (k) => [...g.ents.values()].filter((e) => e.kind === k && Math.hypot(e.x - hall.x, e.y - hall.y) < 14 * T);
  if (defFac === "court") {
    hall.addon = true;
    let k = 0;
    for (const v of near("vent")) { g.assign_gather(ws.slice(k, k + 3), v); k += 3; }
    const coal = near("coal");
    if (coal.length && k < ws.length) g.assign_gather(ws.slice(k), coal[0]);
  } else g.assign_gather(ws, near("coal")[0]);
  for (let t = 0; t < 300; t++) g.step();
  const [wx, wy] = S.centre(ws);
  const mx = g.W / 2 * T, my = g.W / 2 * T, dd = Math.hypot(mx - wx, my - wy);
  const ux = (mx - wx) / dd, uy = (my - wy) / dd;        // from the workers toward the map centre (where raids come from)
  const spot = (dist, side = 0) => {
    const x = wx + ux * dist * T - uy * side * T, y = wy + uy * dist * T + ux * side * T;
    const [fx, fy] = g.nearest_free(Math.floor(x / T), Math.floor(y / T), 12);
    return [(fx + 0.5) * T, (fy + 0.5) * T];
  };
  const bspot = (dist, size) => {
    // a free size x size building spot about `dist` tiles from the workers toward the raiders
    const tx = Math.round((wx + ux * dist * T) / T) - 1, ty = Math.round((wy + uy * dist * T) / T) - 1;
    for (let r = 0; r < 10; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      let ok = true;
      for (let yy = ty + dy; yy < ty + dy + size; yy++) for (let xx = tx + dx; xx < tx + dx + size; xx++) if (!g.tile_free(xx, yy)) ok = false;
      if (ok) return [tx + dx, ty + dy];
    }
    return null;
  };
  const tower = (kind, dist) => {
    const sz = L.B[kind].size, sp = bspot(dist, sz);
    if (defFac === "court") for (let yy = sp[1] - 2; yy < sp[1] + sz + 2; yy++) for (let xx = sp[0] - 2; xx < sp[0] + sz + 2; xx++) g.bloom[yy * g.W + xx] = 2;
    return g.place_building(kind, 1, sp[0], sp[1], true);
  };
  return { g, hall, ws, wk, wx, wy, ux, uy, spot, tower };
}
const incomeOf = (g) => g.players[1].coal + g.players[1].aether;

// ============================================================================================== tempo
// A timing attack: the attacker's army appears 30 tiles out from the defender's worker line and attack-moves on the
// hall (going for whatever defenders it sees first). The defender has `def` at home (6 tiles out, waiting until the
// attack comes within 14 tiles), optionally a tower in front of the workers, keeps producing one `reinf` unit every
// `every` seconds at the hall (its Barracks / Glade working; they gather in threes before joining), and with `pull`
// throws its workers in once the fight is at the worker line (otherwise workers run from attackers within 6 tiles). 120 s or until the attack is dead. "Held" = the attack
// is down to under a fifth of its value at the end.
function tempoOne(job) {
  const atkFac = facOfList(job.atk);
  const B = realBase(atkFac, job.defFac, job.seed);
  const { g, hall, ws } = B;
  S.giveUps(g, 0, kindsOf(job.atk), job.ups || 0);
  const [sx, sy] = B.spot(30);
  const atk = S.place(g, 0, job.atk, sx, sy, B.ux > 0 ? -1 : 1);
  const [dx, dy] = B.spot(6);
  const def = job.def.length ? S.place(g, 1, job.def, dx, dy, B.ux > 0 ? 1 : -1) : [];
  S.giveUps(g, 1, kindsOf(job.def).concat(job.reinf ? [job.reinf] : []), job.ups || 0);
  const twr = job.tower ? [B.tower(job.tower, 5)] : [];
  const st = hookStats(g);
  const inc0 = incomeOf(g);
  const v0a = S.armyValue(job.atk);
  const reinf = [];
  let woke = false, pulled = false, t = 0;
  const fled = new Map();
  const wv = S.unitCost(B.wk);
  const nW0 = S.alive(ws).length;
  for (; t < 120 * 30; t++) {
    const la = S.alive(atk);
    if (!la.length) break;
    const defArmy = S.alive(def.concat(reinf)).filter((e) => !e.is_bld && !e._wait);
    if (t % 30 === 0) {
      // the attackers: the nearest defender they can see (army, tower, worker), otherwise on to the hall
      const tg = S.alive(def.concat(reinf, twr, ws)).filter((e) => g.visible_to(0, e));
      for (const u of la) {
        if (u.target != null && !(u.order && u.order.t === "amove" && t % 90)) continue;
        if (tg.length) { const [cx, cy] = S.centre(tg); g.handle_cmd(0, { c: "amove", ids: [u.id], x: cx, y: cy }); }
        else g.handle_cmd(0, { c: "amove", ids: [u.id], x: hall.x, y: hall.y });
      }
      if (!woke && la.some((u) => Math.hypot(u.x - hall.x, u.y - hall.y) < 18 * T)) woke = true;
      if (woke && defArmy.length) {
        const vis = la.filter((u) => g.visible_to(1, u));
        if (vis.length) { const [cx, cy] = S.centre(vis); g.handle_cmd(1, { c: "amove", ids: defArmy.filter((u) => u.target == null || t % 90 === 0).map((u) => u.id), x: cx, y: cy }); }
      }
      if (job.pull && !pulled && la.some((u) => Math.hypot(u.x - B.wx, u.y - B.wy) < 8 * T)) {
        pulled = true;
        const [cx, cy] = S.centre(la);
        g.handle_cmd(1, { c: "amove", ids: S.alive(ws).map((w) => w.id), x: cx, y: cy });
      }
      if (!job.pull) {
        // workers not thrown in run behind the hall from attackers within 6 tiles, and go back to work after
        for (const w of S.alive(ws)) {
          const danger = la.some((u) => g.visible_to(1, u) && Math.hypot(u.x - w.x, u.y - w.y) < 6 * T);
          if (danger && !fled.has(w.id)) { fled.set(w.id, w.order ? w.order.id : null); g.handle_cmd(1, { c: "move", ids: [w.id], x: hall.x - B.ux * 9 * T, y: hall.y - B.uy * 9 * T }); }
          else if (!danger && fled.has(w.id) && !la.some((u) => g.visible_to(1, u) && Math.hypot(u.x - w.x, u.y - w.y) < 10 * T)) {
            const rid = fled.get(w.id); fled.delete(w.id);
            const r = rid != null && g.ents.get(rid);
            if (r) g.handle_cmd(1, { c: "gather", ids: [w.id], tid: r.id });
          }
        }
      }
      if (pulled && t % 60 === 0) { const [cx, cy] = S.centre(la); g.handle_cmd(1, { c: "amove", ids: S.alive(ws).filter((w) => w.target == null).map((w) => w.id), x: cx, y: cy }); }
    }
    if (job.reinf && t > 0 && t % (job.every * 30) === 0) {
      const u = g.spawn_unit(job.reinf, 1, hall.x + B.ux * 3 * T, hall.y + B.uy * 3 * T);
      reinf.push(u);
      u._wait = true;      // new units gather at the hall (fighting what comes into sight) until three are there
      const waiting = S.alive(reinf).filter((e) => e._wait);
      if (waiting.length >= 3) for (const e of waiting) e._wait = false;
    }
    if (t % 15 === 3) { S.abilities(g, 0); S.abilities(g, 1); }
    g.step();
  }
  const lostW = nW0 - S.alive(ws).length;
  const lossOf = (l) => l.reduce((s, e) => s + (e.dead || e.hp <= 0 ? S.val(e) : S.val(e) * (1 - e.hp / e.maxhp)), 0);
  const atkLeft = S.alive(atk).reduce((s, e) => s + S.val(e) * e.hp / e.maxhp, 0) / v0a;
  return { secs: t / 30, lostW, wLossV: lostW * wv, defLost: lossOf(def) + lossOf(reinf) + lossOf(twr), atkLost: v0a * (1 - atkLeft), atkLeft,
    hall: hall.dead ? 0 : hall.hp / hall.maxhp, mined: incomeOf(g) - inc0, reinf: reinf.length, held: atkLeft < 0.2 };
}

// ============================================================================================== raids
// Raiders appear 26 tiles out from a 16-worker line and hunt workers for 60 s. "stay": they fight on to the end;
// "hitrun": they go only for workers outside any tower's reach, and turn for home once a defending army unit is within
// 9 tiles of any raider, no uncovered worker is left in sight, or they are down to half their value; saved once 32
// tiles out. A transport in the raid (Dirigible,
// Dusk Owl) carries the rest and unloads them on the workers. Answers: none, pull (workers run behind the hall while
// a raider is within 7 tiles), tower (one tower 4 tiles in front of the workers; against aircraft the one that shoots
// up; against cloaked raiders a Concord defender gets an Observation Tower beside its Gatling Tower), army (an army of
// the raid's value, at least 300, rallies from 14 tiles behind the workers 3 s after the raid is seen), army+pull.
function raidOne(job) {
  const raid = job.raid, atkFac = facOfList(raid);
  const B = realBase(atkFac, job.defFac, job.seed);
  const { g, hall, ws } = B;
  S.giveUps(g, 0, kindsOf(raid), job.ups || 0);
  const [sx, sy] = B.spot(26);
  const all = S.place(g, 0, raid, sx, sy, B.ux > 0 ? -1 : 1);
  const ship = all.find((u) => u.data.capacity);
  if (ship) g.handle_cmd(0, { c: "board", ids: all.filter((u) => u !== ship).map((u) => u.id), tid: ship.id });
  const airRaid = raid.every(([k]) => (U[k].tags || []).includes("air"));
  const cloaked = raid.some(([k]) => U[k].cloaked);
  const twr = [];
  if (job.answer === "tower") {
    const tk = job.defFac === "court" ? (airRaid || cloaked ? "watcher" : "thornspitter") : "tower";
    twr.push(B.tower(tk, 4));
    if (cloaked && job.defFac === "concord") twr.push(B.tower("watchtower", 2));
  }
  const inc0 = incomeOf(g);
  const v0 = S.armyValue(raid);
  const def = [];
  let seenT = null, armyOut = false, saved = 0, home = false;
  const escaped = new Set();
  const pulled = new Map();
  const dk = job.defFac === "court" ? "archer" : "rifleman";
  const nW0 = S.alive(ws).length;
  let lost20 = null, t = 0;
  for (; t < 60 * 30; t++) {
    if (t === 20 * 30) lost20 = nW0 - S.alive(ws).length;
    const live = S.alive(all).filter((u) => !escaped.has(u.id));
    if (!live.length) break;
    // the transport: fly to the workers, unload on them
    if (ship && !ship.dead && ship.cargo && ship.cargo.length && t % 15 === 0) {
      const boarded = all.every((u) => u === ship || u.inside || u.dead);
      if (boarded) {
        const d = Math.hypot(ship.x - B.wx, ship.y - B.wy);
        if (d < 3 * T) g.handle_cmd(0, { c: "unload", ids: [ship.id], x: B.wx, y: B.wy });
        else if (!(ship.order && ship.order.t === "move")) g.handle_cmd(0, { c: "move", ids: [ship.id], x: B.wx, y: B.wy });
      }
    }
    const fighters = live.filter((u) => !u.inside && u.data.dmg);
    if (t % 15 === 0) {
      const threat = S.alive(def).filter((e) => !e.is_bld).some((e) => live.some((u) => Math.hypot(e.x - u.x, e.y - u.y) < 9 * T));
      const hurt = live.reduce((s, u) => s + S.val(u) * u.hp / u.maxhp, 0) < 0.5 * v0;
      if (job.style === "hitrun" && !home && (threat || hurt) && t > 60) home = true;
      if (home) {
        for (const u of live) {
          if (Math.hypot(u.x - B.wx, u.y - B.wy) > 32 * T) { escaped.add(u.id); saved += S.val(u) * u.hp / u.maxhp; g.ents.delete(u.id); u.dead = true; continue; }
          if (t % 30 === 0) g.handle_cmd(0, { c: "move", ids: [u.id], x: B.wx + B.ux * 40 * T, y: B.wy + B.uy * 40 * T });
        }
      } else if (t % 30 === 0) {
        // hit-and-run raiders go only for workers no tower covers, and leave when there are none
        const covered = (w) => twr.some((b) => !b.dead && b.data.dmg && g.visible_to(0, b) && Math.hypot(b.x - w.x, b.y - w.y) < ((b.data.range || 0) + 1.5) * T);
        const vis = S.alive(ws).filter((w) => g.visible_to(0, w) && (job.style !== "hitrun" || !covered(w)));
        if (job.style === "hitrun" && !vis.length && S.alive(ws).some((w) => g.visible_to(0, w))) home = true;
        for (const u of fighters) {
          if (vis.length) {
            const w = vis.reduce((a, b) => (Math.hypot(a.x - u.x, a.y - u.y) < Math.hypot(b.x - u.x, b.y - u.y) ? a : b));
            if (!(u.order && u.order.t === "attack" && u.order.id === w.id)) g.handle_cmd(0, { c: "attack", ids: [u.id], tid: w.id });
          } else g.handle_cmd(0, { c: "amove", ids: [u.id], x: B.wx, y: B.wy });
        }
      }
    }
    if (t % 10 === 0) {
      const seen = live.some((u) => !u.inside && g.visible_to(1, u) && Math.hypot(u.x - B.wx, u.y - B.wy) < 12 * T);
      if (seen && seenT == null) seenT = t;
      if (job.answer.startsWith("army") && seenT != null && !armyOut && t >= seenT + 90) {
        armyOut = true;
        const n = Math.max(1, Math.round(Math.max(300, v0) / S.unitCost(dk)));
        const arm = S.place(g, 1, [[dk, n]], B.wx - B.ux * 14 * T, B.wy - B.uy * 14 * T, B.ux > 0 ? 1 : -1);
        S.giveUps(g, 1, [dk], job.ups || 0);
        def.push(...arm);
      }
      if (armyOut && t % 30 === 0) {
        const vis = live.filter((u) => !u.inside && g.visible_to(1, u) && Math.hypot(u.x - B.wx, u.y - B.wy) < 20 * T);
        const ids = S.alive(def).filter((e) => !e.is_bld).map((e) => e.id);
        if (ids.length) {
          if (vis.length) { const [cx, cy] = S.centre(vis); g.handle_cmd(1, { c: "amove", ids, x: cx, y: cy }); }
          else g.handle_cmd(1, { c: "move", ids, x: B.wx + B.ux * 3 * T, y: B.wy + B.uy * 3 * T });
        }
      }
      if (job.answer === "pull" || job.answer === "army+pull") {
        for (const w of S.alive(ws)) {
          const danger = live.some((u) => !u.inside && g.visible_to(1, u) && Math.hypot(u.x - w.x, u.y - w.y) < 7 * T);
          if (danger && !pulled.has(w.id)) {
            pulled.set(w.id, w.order ? w.order.id : null);
            g.handle_cmd(1, { c: "move", ids: [w.id], x: hall.x - B.ux * 9 * T, y: hall.y - B.uy * 9 * T });
          } else if (!danger && pulled.has(w.id) && !live.some((u) => g.visible_to(1, u) && Math.hypot(u.x - w.x, u.y - w.y) < 11 * T)) {
            const rid = pulled.get(w.id); pulled.delete(w.id);
            const r = rid != null && g.ents.get(rid);
            if (r) g.handle_cmd(1, { c: "gather", ids: [w.id], tid: r.id });
          }
        }
      }
    }
    if (t % 15 === 3) S.abilities(g, 0);
    g.step();
  }
  const lostW = nW0 - S.alive(ws).length;
  const left = S.alive(all).filter((u) => !escaped.has(u.id)).reduce((s, e) => s + S.val(e) * e.hp / e.maxhp, 0) + saved;
  const defLost = def.concat(twr).reduce((s, e) => s + (e.dead || e.hp <= 0 ? S.val(e) : S.val(e) * (1 - e.hp / e.maxhp)), 0);
  return { lostW, lost20: lost20 ?? lostW, wLossV: lostW * S.unitCost(B.wk), raidLost: v0 - left, saved, defLost, mined: incomeOf(g) - inc0, v0, secs: t / 30 };
}

// ============================================================================================== reporting helpers
const SHORTC = (n) => n.replace(/^[CF]\./, "");
function group(jobs, res, keyf) {
  const m = new Map();
  jobs.forEach((j, i) => { const k = keyf(j); if (!m.has(k)) m.set(k, []); m.get(k).push(res[i]); });
  return m;
}
// value dealt per value fielded and share lost, by unit kind, over a set of battle results
function kindTable(rs) {
  const agg = {};
  for (const r of rs) for (const i of [0, 1]) {
    for (const [k, v] of Object.entries(r.fielded[i])) { const a = agg[k] ||= { f: 0, d: 0, l: 0, ff: 0, n: 0 }; a.f += v; a.l += r.lost[i][k] || 0; a.n++; }
  }
  for (const r of rs) {
    for (const [key, v] of Object.entries(r.dealt)) { const k = key.split(":")[1] === "cloud" ? "thornweaver" : key.split(":")[1]; (agg[k] ||= { f: 0, d: 0, l: 0, ff: 0, n: 0 }).d += v; }
    for (const [key, v] of Object.entries(r.ff)) { const k = key.split(":")[1] === "cloud" ? "thornweaver" : key.split(":")[1]; (agg[k] ||= { f: 0, d: 0, l: 0, ff: 0, n: 0 }).ff += v; }
  }
  return agg;
}
function printKinds(agg, title) {
  out(`\n${title}: value dealt per value fielded (to enemy units and buildings, by the share of their cost destroyed), friendly fire, share of own value lost`);
  out("kind".padEnd(13) + "fielded".padStart(9) + " dealt/f".padStart(9) + "  ff/f".padStart(7) + "  lost/f".padStart(8));
  for (const [k, a] of Object.entries(agg).filter(([, a]) => a.f > 0).sort((x, y) => y[1].d / y[1].f - x[1].d / x[1].f)) {
    out(k.padEnd(13) + String(Math.round(a.f)).padStart(9) + (a.d / a.f).toFixed(2).padStart(9) + (a.ff / a.f).toFixed(2).padStart(7) + (a.l / a.f).toFixed(2).padStart(8));
  }
}
function save(obj) {
  if (!flags.json) return;
  fs.writeFileSync(flags.json, JSON.stringify(obj));
  out(`(results written to ${flags.json})`);
}
const label = (j) => j.label;
const keep = (lbl) => !ONLY || ONLY.some((o) => lbl.includes(o));
function bjob(A, B, o = {}) {
  const lv = o.ups ?? UPS;
  return Object.assign({ t: "battle", A, B, terr: "open" }, o, { ups: [lv, lv] });
}
const fmtA = (l) => (l ? S.fmtArmy(l) : "n/a");

// ============================================================================================== modes
async function matrix() {
  const sizes = (flags.sizes || "1000,2500,5000").split(",").map(Number), upsl = (flags.upsl || "0,1,2").split(",").map(Number);
  const cc = flags.c ? flags.c.split(",") : C_COMPS, ff = flags.f ? flags.f.split(",") : F_COMPS;
  const jobs = [];
  for (const size of sizes) for (const ups of upsl) for (const c of cc) for (const f of ff) {
    const A = build(c, size), B = build(f, size);
    if (!A || !B) continue;
    for (let r = 0; r < REPS; r++) jobs.push(bjob(A, B, { ups, seed: r + 1, label: `${size}|${ups}|${c}|${f}`, size, c, f }));
  }
  const res = await runJobs(jobs);
  const by = group(jobs, res, label);
  const table = {};
  for (const size of sizes) for (const ups of upsl) {
    out(`\nComposition matrix, value ${size}, research ${ups}, ${REPS} reps: + = the Concord row wins (share of its value left, duel.js style)`);
    out("".padEnd(15) + ff.map((f) => SHORTC(f).slice(0, 7).padStart(8)).join("") + "    avg  beats/loses");
    const colv = ff.map(() => []);
    for (const c of cc) {
      const row = ff.map((f, j) => { const rs = by.get(`${size}|${ups}|${c}|${f}`); if (!rs) return null; const v = avg(rs.map((r) => r.score)); colv[j].push(v); table[`${size}|${ups}|${c}|${f}`] = { score: v, sd: sd(rs.map((r) => r.score)), secs: avg(rs.map((r) => r.secs)) }; return v; });
      const vals = row.filter((v) => v != null);
      if (!vals.length) continue;
      out(SHORTC(c).padEnd(15) + row.map((v) => (v == null ? "  n/a" : pct(v)).padStart(8)).join("") + pct(avg(vals)).padStart(7) + `  ${vals.filter((v) => v > 0.2).length}/${vals.filter((v) => v < -0.2).length}`);
    }
    out("avg".padEnd(15) + colv.map((c) => (c.length ? pct(avg(c)) : " n/a").padStart(8)).join(""));
    out("Court beats/loses".padEnd(15) + colv.map((c) => `${c.filter((v) => v < -0.2).length}/${c.filter((v) => v > 0.2).length}`.padStart(8)).join(""));
  }
  out("\nArmies at each size:");
  for (const n of cc.concat(ff)) out(`  ${n.padEnd(16)} ` + sizes.map((s) => `${s}: ${fmtA(build(n, s))}`).join("   "));
  for (const ups of upsl) printKinds(kindTable(res.filter((r, i) => jobs[i].ups[0] === ups)), `Unit kinds inside the matrix armies, research ${ups}`);
  save({ mode: "matrix", table, kinds: Object.fromEntries(upsl.map((u) => [u, kindTable(res.filter((r, i) => jobs[i].ups[0] === u))])) });
}

// a quarter of the base army's value moved to `kind`
function subComp(base, kind, share = 25) {
  const c = {};
  for (const [k, v] of Object.entries(COMPS[base])) c[k] = v * (100 - share) / 100;
  c[kind] = (c[kind] || 0) + share;
  const key = base + "~" + kind;
  COMPS[key] = c;
  return key;
}
const C_CANDS = ["rifleman", "flamer", "rocketeer", "surgeon", "sniper", "spider", "walker", "ironclad", "mortar", "gyro", "dreadnought"];
const F_CANDS = ["archer", "sentinel", "stormcaller", "thornweaver", "oracle", "veilblade", "wolf", "boar", "spitter", "swarm", "roc", "glimmerwing", "behemoth"];
async function sub() {
  const size = SIZE;
  const plan = [
    ["concord", ["C.rifle", "C.rifle_walker", "C.bio_tank"], C_CANDS, ["F.host", "F.host_storm", "F.brood", "F.ai_beast", "F.beast_fey", "F.air"]],
    ["court", ["F.host", "F.brood", "F.beast_fey"], F_CANDS, ["C.rifle", "C.regiment", "C.bio_tank", "C.rifle_walker", "C.engine", "C.air"]],
  ];
  const jobs = [];
  for (const [fac, bases, cands, panel] of plan) for (const base of bases) for (const cand of [null].concat(cands)) for (const en of panel) {
    const key = cand ? subComp(base, cand) : base;
    const mine = build(key, size), them = build(en, size);
    if (!mine || !them) continue;
    for (let r = 0; r < REPS; r++) {
      const j = fac === "concord" ? bjob(mine, them, { seed: r + 1 }) : bjob(them, mine, { seed: r + 1 });
      Object.assign(j, { label: `${fac}|${base}|${cand || "-"}|${en}`, sign: fac === "concord" ? 1 : -1 });
      jobs.push(j);
    }
  }
  const res = await runJobs(jobs);
  const by = group(jobs, res, label);
  const outj = {};
  for (const [fac, bases, cands, panel] of plan) {
    out(`\nSubstitution (${fac}): 25% of the base army's value moved to one kind; score change against each enemy army (value ${size}, research ${UPS}, ${REPS} reps). Positive = the swap helps.`);
    for (const base of bases) {
      const baseS = panel.map((en) => { const rs = by.get(`${fac}|${base}|-|${en}`); return rs ? avg(rs.map((r) => r.score)) * (fac === "concord" ? 1 : -1) : null; });
      out(`\n base ${base} (${fmtA(build(base, size))}); its own scores: ` + panel.map((en, i) => `${SHORTC(en)} ${pct(baseS[i])}`).join("  "));
      out("  +25% of".padEnd(16) + panel.map((p) => SHORTC(p).slice(0, 9).padStart(10)).join("") + "     mean   best");
      for (const cand of cands) {
        const d = panel.map((en, i) => { const rs = by.get(`${fac}|${base}|${cand}|${en}`); return rs && baseS[i] != null ? avg(rs.map((r) => r.score)) * (fac === "concord" ? 1 : -1) - baseS[i] : null; });
        const v = d.filter((x) => x != null);
        outj[`${fac}|${base}|${cand}`] = { d, mean: avg(v), best: Math.max(...v) };
        out(("  " + cand).padEnd(16) + d.map((x) => (x == null ? " n/a" : pct(x)).padStart(10)).join("") + pct(avg(v)).padStart(9) + pct(Math.max(...v)).padStart(7));
      }
    }
  }
  printKinds(kindTable(res), "Unit kinds over all substitution battles");
  save({ mode: "sub", sub: outj, kinds: kindTable(res) });
}

const AIR_ENEMIES = {
  "roc": { roc: 100 }, "swarm": { swarm: 100 }, "glimmer": { glimmerwing: 100 }, "roc+swarm": { roc: 50, swarm: 50 },
  "F.air": COMPS["F.air"], "brood+air": { boar: 20, spitter: 30, roc: 25, swarm: 25 }, "host+glimmer": { archer: 50, sentinel: 20, glimmerwing: 30 },
  "brood": COMPS["F.brood"], "host": COMPS["F.host"],
};
const MECH = {
  "W0 iron+spider": { ironclad: 70, spider: 30 }, "W0 iron+mortar": COMPS["C.heavy"], "W20": { ironclad: 60, walker: 20, mortar: 20 },
  "W35 engine": COMPS["C.engine"], "W40 raid": COMPS["C.engine_raid"], "W60": { ironclad: 30, walker: 60, mortar: 10 }, "W100": { walker: 100 },
  "rifle+walker": COMPS["C.rifle_walker"], "ai_mech": COMPS["C.ai_mech"], "rifle": COMPS["C.rifle"],
};
async function air() {
  for (const [k, v] of Object.entries(AIR_ENEMIES)) COMPS["A:" + k] = v;
  for (const [k, v] of Object.entries(MECH)) COMPS["M:" + k] = v;
  const sizes = (flags.sizes || "2500").split(",").map(Number);
  const jobs = [];
  for (const size of sizes) for (const m of Object.keys(MECH)) for (const a of Object.keys(AIR_ENEMIES)) {
    const A = build("M:" + m, size), B = build("A:" + a, size);
    if (!A || !B) continue;
    for (let r = 0; r < REPS; r++) jobs.push(bjob(A, B, { seed: r + 1, label: `${size}|${m}|${a}` }));
  }
  const res = await runJobs(jobs);
  const by = group(jobs, res, label);
  const table = {};
  for (const size of sizes) {
    out(`\nMech against air: value ${size}, research ${UPS}, ${REPS} reps, + = the mech row wins${flags.patch ? " [proto: " + path.basename(flags.patch) + "]" : ""}`);
    out("".padEnd(16) + Object.keys(AIR_ENEMIES).map((a) => a.slice(0, 10).padStart(11)).join(""));
    for (const m of Object.keys(MECH)) {
      const row = Object.keys(AIR_ENEMIES).map((a) => { const rs = by.get(`${size}|${m}|${a}`); if (!rs) return null; const v = avg(rs.map((r) => r.score)); table[`${size}|${m}|${a}`] = v; return v; });
      out(m.padEnd(16) + row.map((v) => (v == null ? " n/a" : pct(v)).padStart(11)).join(""));
    }
    for (const m of Object.keys(MECH)) out(`  ${m.padEnd(16)} ${fmtA(build("M:" + m, size))}`);
    for (const a of Object.keys(AIR_ENEMIES)) out(`  ${a.padEnd(16)} ${fmtA(build("A:" + a, size))}`);
  }
  printKinds(kindTable(res), "Unit kinds in the mech-vs-air battles");
  save({ mode: "air", table, kinds: kindTable(res) });
}

const TERR_PAIRS = [
  ["C.rifle", "F.host"], ["C.regiment", "F.host"], ["C.ai_bio", "F.ai_fey"], ["C.engine", "F.host"], ["C.engine", "F.brood"],
  ["C.siege", "F.host"], ["C.marks", "F.host_storm"], ["F.host", "C.rifle_walker"], ["F.brood", "C.regiment"], ["F.brood", "C.engine"],
  ["F.host_storm", "C.bio_tank"], ["F.beast_fey", "C.ai_mech"], ["F.arch_beh", "C.siege"], ["F.host_weaver", "C.rifle"],
  ["C.rifle", "F.archer"], ["F.archer", "C.rifle"],
];
const TERRS = ["dopen", "choke4", "choke8", "ramp", "ramp+spot", "bridge", "river", "bloomd", "static"];
// a defender's army with a fifth of its value in towers
function withTowers(name, size) {
  const fac = name.startsWith("F.") ? "court" : "concord", tk = fac === "court" ? "thornspitter" : "tower";
  const n = Math.max(1, Math.round(0.2 * size / S.bldCost(tk)));
  const l = build(name, size - n * S.bldCost(tk));
  return l && l.concat([[tk, n]]);
}
async function terrain() {
  const size = SIZE, terrs = flags.terrs ? flags.terrs.split(",") : TERRS;
  const jobs = [];
  for (const [a, b] of TERR_PAIRS) for (const terr of terrs) {
    if (terr === "bloomd" && !b.startsWith("F.")) continue;
    const A = build(a, size), B = terr === "static" ? withTowers(b, size) : build(b, size);
    if (!A || !B || !keep(`${a}>${b}`)) continue;
    for (let r = 0; r < REPS; r++) jobs.push(bjob(A, B, { seed: r + 1, terr, label: `${a}>${b}|${terr}` }));
  }
  const res = await runJobs(jobs);
  const by = group(jobs, res, label);
  const table = {};
  out(`\nTerrain: A attacks into B who waits (except "river": both attack-move across a river whose only bridge is 24 tiles aside). Value ${size}, research ${UPS}, ${REPS} reps. + = the attacker wins.`);
  out("attacker > defender".padEnd(30) + terrs.map((t) => t.padStart(10)).join(""));
  for (const [a, b] of TERR_PAIRS) {
    if (!keep(`${a}>${b}`)) continue;
    const row = terrs.map((terr) => { const rs = by.get(`${a}>${b}|${terr}`); if (!rs) return null; const v = avg(rs.map((r) => r.score)); table[`${a}>${b}|${terr}`] = { score: v, sd: sd(rs.map((r) => r.score)), secs: avg(rs.map((r) => r.secs)) }; return v; });
    out(`${SHORTC(a)} > ${SHORTC(b)}`.padEnd(30) + row.map((v) => (v == null ? "    -" : pct(v)).padStart(10)).join(""));
  }
  out("mean".padEnd(30) + terrs.map((terr) => pct(avg([...by.entries()].filter(([k]) => k.endsWith("|" + terr)).map(([, rs]) => avg(rs.map((r) => r.score))))).padStart(10)).join(""));
  save({ mode: "terrain", table });
}

const AFF_KINDS = ["rifleman", "flamer", "rocketeer", "sniper", "spider", "walker", "ironclad", "mortar", "gyro", "archer", "sentinel", "stormcaller",
  "thornweaver", "veilblade", "wolf", "boar", "spitter", "swarm", "roc", "glimmerwing", "behemoth"];
async function affinity() {
  const size = Number(flags.size || 1500), terrs = (flags.terrs || "dopen,choke4,ramp,ramp+spot,bridge,bloomd").split(",");
  const STD = { concord: "C.ai_bio", court: "F.beast_fey" };
  const jobs = [];
  for (const k of AFF_KINDS) {
    const fac = S.facOf(k), foe = STD[fac === "court" ? "concord" : "court"];
    const mine = S.fill([[k, null]], size), them = build(foe, size);
    for (const role of ["atk", "def"]) for (const terr of terrs) {
      if (terr === "bloomd" && !(role === "def" ? fac === "court" : foe.startsWith("F."))) continue;
      for (let r = 0; r < REPS; r++) {
        const j = role === "atk" ? bjob(mine, them, { seed: r + 1, terr }) : bjob(them, mine, { seed: r + 1, terr });
        j.label = `${k}|${role}|${terr}`; j.sign = role === "atk" ? 1 : -1;
        jobs.push(j);
      }
    }
  }
  const res = await runJobs(jobs);
  const by = group(jobs, res, label);
  const table = {};
  out(`\nTerrain affinity: a one-kind army of ${size} attacking into / defending against a standard army (Court: ${STD.court}, Concord: ${STD.concord}). Score for the one-kind army (+ = it wins); ${REPS} reps, research ${UPS}.`);
  out("kind".padEnd(13) + terrs.map((t) => ("A:" + t).padStart(11)).join("") + terrs.map((t) => ("D:" + t).padStart(11)).join(""));
  for (const k of AFF_KINDS) {
    const cell = (role, terr) => { const rs = by.get(`${k}|${role}|${terr}`); if (!rs) return null; const v = avg(rs.map((r) => r.score)) * (role === "atk" ? 1 : -1); table[`${k}|${role}|${terr}`] = v; return v; };
    out(k.padEnd(13) + terrs.map((t) => { const v = cell("atk", t); return (v == null ? "  -" : pct(v)).padStart(11); }).join("") + terrs.map((t) => { const v = cell("def", t); return (v == null ? "  -" : pct(v)).padStart(11); }).join(""));
  }
  save({ mode: "affinity", table });
}

// micro cases: [label, A, B, micro for A, micro for B, extra job fields]; each runs with the micro and without (both
// sides attack-move with the obvious spells), so the gain is the micro's alone
const MICRO = [
  ["kite: rifles v host", "C.rifle", "F.host", ["kite"], []],
  ["kite: rifles v brood", "C.rifle", "F.brood", ["kite"], []],
  ["kite: rifles v host on Bloom", "C.rifle", "F.host", ["kite"], [], { bloom: true }],
  ["kite: rifles v host+weaver", "C.rifle", "F.host_weaver", ["kite"], []],
  ["kite: rifles v host+storm", "C.rifle", "F.host_storm", ["kite"], []],
  ["kite: archers v regiment", "F.archer", "C.regiment", ["kite"], []],
  ["kite: archers v engine_raid", "F.archer", "C.engine_raid", ["kite"], []],
  ["kite: beast_fey v ai_bio", "F.beast_fey", "C.ai_bio", ["kite"], []],
  ["kite: rifle_walker v host", "C.rifle_walker", "F.host", ["kite"], []],
  ["kite: rifle_walker v brood", "C.rifle_walker", "F.brood", ["kite"], []],
  ["kite: marks v host", "C.marks", "F.host", ["kite"], []],
  ["kite: spitters v boar+wolf", "spitter", "boar:4+wolf:12", ["kite"], []],
  ["focus: rifles v host", "C.rifle", "F.host", ["focus"], []],
  ["focus: host v rifle_walker", "F.host", "C.rifle_walker", ["focus"], []],
  ["focus: bio_tank v brood", "C.bio_tank", "F.brood", ["focus"], []],
  ["focus: beast_fey v ai_bio", "F.beast_fey", "C.ai_bio", ["focus"], []],
  ["focus: marks v host_storm", "C.marks", "F.host_storm", ["focus"], []],
  ["focus: host_storm v marks", "F.host_storm", "C.marks", ["focus"], []],
  ["kite+focus: rifles v host", "C.rifle", "F.host", ["kite", "focus"], []],
  ["kite+focus: archers v ai_bio", "F.archer", "C.ai_bio", ["kite", "focus"], []],
  ["dodge: regiment v host_storm", "C.regiment", "F.host_storm", ["dodge"], []],
  ["dodge: rifle v host_storm", "C.rifle", "F.host_storm", ["dodge"], []],
  ["dodge: host v siege", "F.host", "C.siege", ["dodge"], []],
  ["dodge: rifle v host_weaver", "C.rifle", "F.host_weaver", ["dodge"], []],
  ["spread: host v engine", "F.host", "C.engine", ["spread"], [], { spreadA: 2.2 }],
  ["spread: host v siege", "F.host", "C.siege", ["spread"], [], { spreadA: 2.2 }],
  ["spread: archer v siege", "F.archer", "C.siege", ["spread"], [], { spreadA: 2.2 }],
  ["spread: rifle v host_storm", "C.rifle", "F.host_storm", ["spread"], [], { spreadA: 2.2 }],
  ["spread: rifle v brood_heavy", "C.rifle", "F.brood_heavy", ["spread"], [], { spreadA: 2.2 }],
  ["spread: rifle v regiment(flamer)", "C.rifle", "C.regiment", ["spread"], [], { spreadA: 2.2 }],
  ["spread+dodge: rifle v host_storm", "C.rifle", "F.host_storm", ["spread", "dodge"], [], { spreadA: 2.2 }],
  ["pull: regiment v host", "C.regiment", "F.host", ["pull"], []],
  ["pull: rifle v host (no healer)", "C.rifle", "F.host", ["pull"], []],
  ["pull: host_oracle v rifle", "F.host_oracle", "C.rifle", ["pull"], []],
  ["pull: brood_heavy v bio_tank", "F.brood_heavy", "C.bio_tank", ["pull"], []],
  ["retreat: rifle v brood", "C.rifle", "F.brood", ["retreat"], []],
  ["retreat: heavy v air", "C.heavy", "F.air", ["retreat"], []],
  ["retreat: engine v spit_swarm", "C.engine", "F.spit_swarm", ["retreat"], []],
  ["retreat: host v engine", "F.host", "C.engine", ["retreat"], []],
  ["retreat: brood v rifle_walker", "F.brood", "C.rifle_walker", ["retreat"], []],
  ["retreat: archer v regiment", "F.archer", "C.regiment", ["retreat"], []],
  ["retreat: regiment v host_storm", "C.regiment", "F.host_storm", ["retreat"], []],
  ["flank: rifle v host (holds)", "C.rifle", "F.host", ["flank"], ["hold"]],
  ["flank: brood v siege (holds)", "F.brood", "C.siege", ["flank"], ["hold"]],
  ["flank: host v rifle_walker (holds)", "F.host", "C.rifle_walker", ["flank"], ["hold"]],
  ["flank: engine_raid v host_storm (holds)", "C.engine_raid", "F.host_storm", ["flank"], ["hold"]],
  ["flank: beast_fey v engine (holds)", "F.beast_fey", "C.engine", ["flank"], ["hold"]],
  ["flank: brood v ai_mech (holds)", "F.brood", "C.ai_mech", ["flank"], ["hold"]],
  ["airpick: air v host", "C.air", "F.host", ["airpick"], []],
  ["airpick: air v brood", "C.air", "F.brood", ["airpick"], []],
  ["airpick: bio_air v brood", "C.bio_air", "F.brood", ["airpick"], []],
  ["airpick: F.air v ai_mech", "F.air", "C.ai_mech", ["airpick"], []],
  ["airpick: F.air v engine", "F.air", "C.engine", ["airpick"], []],
  ["airpick: F.air v rifle", "F.air", "C.rifle", ["airpick"], []],
  ["siege: siege v host", "C.siege", "F.host", ["siege"], []],
  ["siege: siege v brood", "C.siege", "F.brood", ["siege"], []],
  ["siege: engine v host", "C.engine", "F.host", ["siege"], []],
  ["siege+hold: siege v host", "C.siege", "F.host", ["siege", "hold"], []],
  ["siege+hold: engine v beast_fey", "C.engine", "F.beast_fey", ["siege", "hold"], []],
  ["hold (no siege): siege v host", "C.siege", "F.host", ["hold"], []],
  ["casters on: host_storm v regiment", "F.host_storm", "C.regiment", [], [], { base: ["nospell"] }],
  ["casters on: host_storm v rifle_walker", "F.host_storm", "C.rifle_walker", [], [], { base: ["nospell"] }],
  ["casters on: host_weaver v rifle", "F.host_weaver", "C.rifle", [], [], { base: ["nospell"] }],
  ["casters on: host_weaver v bio_air", "F.host_weaver", "C.bio_air", [], [], { base: ["nospell"] }],
  ["casters on: host_oracle v rifle", "F.host_oracle", "C.rifle", [], [], { base: ["nospell"] }],
  ["casters on: marks v host_storm", "C.marks", "F.host_storm", [], [], { base: ["nospell"] }],
  ["casters on: brood_heavy v bio_tank (stomp)", "F.brood_heavy", "C.bio_tank", [], [], { base: ["nospell"] }],
  ["tonic on: regiment v host", "C.regiment", "F.host", [], [], { skipBase: ["tonic"] }],
  ["tonic on: rifle v brood", "C.rifle", "F.brood", [], [], { skipBase: ["tonic"] }],
  ["howdah: arch_beh v bio_tank", "F.arch_beh", "C.bio_tank", ["howdah"], []],
  ["repair: engine+eng v host", "C.engine", "F.host", ["repair"], [], { engineers: 0.1 }],
  ["repair: engine+eng v brood", "C.engine", "F.brood", ["repair"], [], { engineers: 0.1 }],
  ["all: rifle v host", "C.rifle", "F.host", ["kite", "focus", "dodge", "pull"], []],
  ["all: regiment v host_storm", "C.regiment", "F.host_storm", ["kite", "focus", "dodge", "pull"], []],
  ["all: beast_fey v ai_bio", "F.beast_fey", "C.ai_bio", ["kite", "focus", "dodge", "pull"], []],
  ["both kite: rifle v archer", "C.rifle", "F.archer", ["kite", "focus"], ["kite", "focus"], { base2: [[], ["kite", "focus"]] }],
];
async function micro() {
  const size = SIZE, sizes = (flags.sizes || String(size)).split(",").map(Number);
  const jobs = [];
  for (const sz of sizes) for (const [lbl, a, b, ma, mb, ex = {}] of MICRO) {
    if (!keep(lbl)) continue;
    let A = build(a, sz), B = build(b, sz);
    if (!A || !B) continue;
    let A0 = A;
    if (ex.engineers) { A = build(a, sz * (1 - ex.engineers)).concat([["engineer", Math.round(sz * ex.engineers / 50)]]); }
    for (let r = 0; r < REPS; r++) {
      const common = { seed: r + 1, bloom: ex.bloom, spreadA: ex.spreadA };
      // without: plain (or the spell / research switched off for "on" cases)
      const base = ex.base2 || [ex.base || [], mb];
      jobs.push(bjob(ex.engineers ? A0 : A, B, Object.assign({}, common, { spreadA: 1, micro: base, label: `${sz}|${lbl}|0`, skip: ex.skipBase ? [ex.skipBase, []] : null })));
      jobs.push(bjob(A, B, Object.assign({}, common, { micro: [ma, mb], label: `${sz}|${lbl}|1` })));
    }
  }
  const res = await runJobs(jobs);
  const by = group(jobs, res, label);
  const table = {};
  for (const sz of sizes) {
    out(`\nMicro: A with the script against plain attack-move (B the same in both). Value ${sz}, research ${UPS}, ${REPS} reps. + = A wins.`);
    out("case".padEnd(44) + "   plain   micro    gain   A left  secs   notes");
    for (const [lbl, a, b] of MICRO) {
      const r0 = by.get(`${sz}|${lbl}|0`), r1 = by.get(`${sz}|${lbl}|1`);
      if (!r0 || !r1) continue;
      const s0 = avg(r0.map((r) => r.score)), s1 = avg(r1.map((r) => r.score));
      const notes = {};
      for (const r of r1) for (const [k, v] of Object.entries(r.extra[0] || {})) notes[k] = (notes[k] || 0) + v / r1.length;
      table[`${sz}|${lbl}`] = { plain: s0, micro: s1, gain: s1 - s0, sd0: sd(r0.map((r) => r.score)), sd1: sd(r1.map((r) => r.score)), leftA: avg(r1.map((r) => r.left[0])), notes };
      out(lbl.padEnd(44) + pct(s0).padStart(8) + pct(s1).padStart(8) + pct(s1 - s0).padStart(8) + `${(avg(r1.map((r) => r.left[0])) * 100).toFixed(0)}%`.padStart(9) + avg(r1.map((r) => r.secs)).toFixed(0).padStart(6) + "   " + Object.entries(notes).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(" "));
    }
  }
  save({ mode: "micro", table });
}

// timing attacks: [label, attacker army, defender faction, defender's home army kinds (filled to a share of the
// attacker's value), reinforcement kind, seconds per reinforcement, the defender's tower]
const TEMPO = [
  ["2:30 8 rifle > Court", "rifleman:8", "court", "archer:60+sentinel:40", "archer", 20, "thornspitter"],
  ["2:00 12 wolf > Concord", "wolf:12", "concord", "rifleman", "rifleman", 20, "tower"],
  ["3:00 4 boar+6 wolf > Concord", "boar:4+wolf:6", "concord", "rifleman", "rifleman", 20, "tower"],
  ["3:00 6 rifle+3 flamer > Court", "rifleman:6+flamer:3", "court", "archer:60+sentinel:40", "archer", 20, "thornspitter"],
  ["3:30 6 rifle+3 spider > Court", "rifleman:6+spider:3", "court", "archer:60+sentinel:40", "archer", 20, "thornspitter"],
  ["4:00 8 rifle+3 walker > Court", "rifleman:8+walker:3", "court", "archer:50+sentinel:20+spitter:30", "archer", 20, "thornspitter"],
  ["4:00 8 archer+4 spitter > Concord", "archer:8+spitter:4", "concord", "rifleman:60+walker:40", "rifleman", 20, "tower"],
  ["4:00 8 archer+6 spear+storm > Concord", "archer:8+sentinel:6+stormcaller:1", "concord", "rifleman:70+flamer:30", "rifleman", 20, "tower"],
  ["4:30 10 rifle+4 rocket > Court", "rifleman:10+rocketeer:4", "court", "archer:50+boar:20+spitter:30", "archer", 20, "thornspitter"],
];
async function tempo() {
  const fracs = (flags.fracs || "0.5,0.75,1").split(",").map(Number);
  const opts = ["army", "army+tower", "army+pull"];
  const jobs = [];
  for (const [lbl, atkS, defFac, defS, reinf, every, tower] of TEMPO) {
    if (!keep(lbl)) continue;
    const atk = S.parseArmy(atkS), v = S.armyValue(atk);
    for (const fr of fracs) for (const op of opts) {
      let budget = v * fr;
      const tw = op === "army+tower" ? tower : null;
      if (tw) budget -= S.bldCost(tw);
      // the share spec (archer:60+sentinel:40) as counts
      const parts = defS.split("+").map((x) => x.split(":"));
      const tot = parts.reduce((s, p) => s + Number(p[1] || 100), 0);
      const defL = parts.map(([k, sh]) => [k, Math.max(0, Math.round(budget * Number(sh || 100) / tot / S.unitCost(k)))]).filter((e) => e[1] > 0);
      for (let r = 0; r < REPS; r++) jobs.push({ t: "tempo", atk, defFac, def: budget > 20 ? defL : [], reinf, every, tower: tw, pull: op === "army+pull", seed: r + 1, ups: 0, label: `${lbl}|${fr}|${op}` });
    }
  }
  const res = await runJobs(jobs);
  const by = group(jobs, res, label);
  const table = {};
  out(`\nTiming attacks on a 16-worker base (CF), no research, ${REPS} reps. Defender's home army = a share of the attacker's value (a tower takes its cost out of it);`);
  out(`it keeps making one unit every 20 s. Cells: held? (share of reps where the attack died) / workers lost / trade = defender's losses (army, tower, workers) minus the attacker's, in resources.`);
  out("attack".padEnd(40) + fracs.flatMap((f) => opts.map((o) => `${f}${o.replace("army", "")}`.padStart(13))).join(""));
  for (const [lbl] of TEMPO) {
    if (!keep(lbl)) continue;
    const cells = fracs.flatMap((fr) => opts.map((op) => {
      const rs = by.get(`${lbl}|${fr}|${op}`);
      const held = avg(rs.map((r) => (r.held ? 1 : 0))), lw = avg(rs.map((r) => r.lostW)), trade = avg(rs.map((r) => r.defLost + r.wLossV - r.atkLost));
      table[`${lbl}|${fr}|${op}`] = { held, lostW: lw, trade, hall: avg(rs.map((r) => r.hall)), atkLeft: avg(rs.map((r) => r.atkLeft)), defLost: avg(rs.map((r) => r.defLost)), atkLost: avg(rs.map((r) => r.atkLost)) };
      return `${(held * 100).toFixed(0)}%/${lw.toFixed(0)}/${trade >= 0 ? "+" : ""}${trade.toFixed(0)}`.padStart(13);
    }));
    out(lbl.slice(0, 39).padEnd(40) + cells.join(""));
  }
  save({ mode: "tempo", table });
}

const RAIDS = [
  ["wolf:8", "concord"], ["spider:4", "court"], ["boar:3", "concord"], ["veilblade:2", "concord"], ["gyro:3", "court"],
  ["swarm:5", "concord"], ["roc:2", "concord"], ["rifleman:6", "court"], ["archer:6", "concord"], ["flamer:3", "court"],
  ["dropship:1+rifleman:6+flamer:2", "court"], ["duskowl:1+archer:8", "concord"], ["glimmerwing:2", "concord"],
];
async function raid() {
  const answers = ["none", "pull", "tower", "army", "army+pull"];
  const jobs = [];
  for (const [spec, defFac] of RAIDS) {
    if (!keep(spec)) continue;
    for (const style of ["stay", "hitrun"]) for (const answer of answers) for (let r = 0; r < REPS; r++) jobs.push({ t: "raid", raid: S.parseArmy(spec), defFac, style, answer, seed: r + 1, ups: 0, label: `${spec}|${style}|${answer}` });
  }
  const res = await runJobs(jobs);
  const by = group(jobs, res, label);
  const table = {};
  out(`\nWorker raids, 16 workers, 60 s, ${REPS} reps. Cells: workers killed / raid value lost / defender's value lost (tower or army). "stay" fights on; "hitrun" leaves when threatened or at half value.`);
  out("raid".padEnd(32) + "style   " + answers.map((a) => a.padStart(14)).join(""));
  for (const [spec, defFac] of RAIDS) {
    if (!keep(spec)) continue;
    for (const style of ["stay", "hitrun"]) {
      const cells = answers.map((a) => {
        const rs = by.get(`${spec}|${style}|${a}`);
        const w = avg(rs.map((r) => r.lostW)), rl = avg(rs.map((r) => r.raidLost)), dl = avg(rs.map((r) => r.defLost));
        table[`${spec}|${style}|${a}`] = { lostW: w, raidLost: rl, defLost: dl, mined: avg(rs.map((r) => r.mined)), v0: rs[0].v0 };
        return `${w.toFixed(1)}/${rl.toFixed(0)}/${dl.toFixed(0)}`.padStart(14);
      });
      out(`${spec} [${S.armyValue(S.parseArmy(spec))}] v ${defFac.slice(0, 4)}`.slice(0, 31).padEnd(32) + style.padEnd(8) + cells.join(""));
    }
  }
  save({ mode: "raid", table });
}

async function one() {
  const a = pos[2], b = pos[3];
  const A = build(a, SIZE), B = flags.terr === "static" ? withTowers(b, SIZE) : build(b, SIZE);
  const ma = flags.microA ? flags.microA.split(",") : [], mb = flags.microB ? flags.microB.split(",") : [];
  out(`${fmtA(A)} [${S.armyValue(A)}]  v  ${fmtA(B)} [${S.armyValue(B)}]   terrain ${flags.terr || "open"}, research ${UPS}, micro A [${ma}] B [${mb}]`);
  const jobs = [];
  for (let r = 0; r < REPS; r++) jobs.push(bjob(A, B, { seed: r + 1, terr: flags.terr || "open", micro: [ma, mb], bloom: !!flags.bloom }));
  const res = await runJobs(jobs);
  res.forEach((r, i) => out(`  rep ${i + 1}: ${pct(r.score)}  left ${r.left.map((x) => (x * 100).toFixed(0) + "%").join(" / ")}  ${r.secs.toFixed(0)} s  ${JSON.stringify(r.extra)}`));
  out(`  mean ${pct(avg(res.map((r) => r.score)))} (sd ${(sd(res.map((r) => r.score)) * 100).toFixed(0)})`);
  printKinds(kindTable(res), "Unit kinds");
}

module.exports = { COMPS, build, battle, tempoOne, raidOne, Ctl };
if (!process.env.LAB_CHILD && require.main === module) {
  out(`# node dev/lab.js ${argv.join(" ")}`);
  const modes = { matrix, sub, air, terrain, affinity, micro, tempo, raid, one };
  const t0 = Date.now();
  if (!modes[mode]) out("modes: " + Object.keys(modes).join(" | ") + "   (see the comment at the top of dev/lab.js)");
  else modes[mode]().then(() => out(`(${((Date.now() - t0) / 1000).toFixed(0)} s)`), (e) => { console.error(e); process.exit(1); });
}

// Sustain bench for the faction redesign (round 2): what healing is worth across a campaign, not inside one fight.
// One army meets several enemy waves, each a fraction of its own value, with a pause between them in which it stands
// still and heals (Surgeons, an Oracle's Healing Bloom, regrowth on its own Bloom) or does not. Equal-value armies
// with and without the healers are compared by what is left after the last wave, with the health healed, the value
// that healing stands for, and how many waves the army survived.
//   node dev/r2_sustain.js [dir] [--patch FILE] [--reps 4] [--waves 4] [--frac 0.45] [--pauses 0,20,45] [--size 2000]
//                          [--ups 1] [--case name]
// dir: the game folder (sim_bundle.js + data.json); --patch: a JSON patch merged into the data (see scen_lib.merge).
"use strict";
const path = require("path"), fs = require("fs");
const S = require("./scen_lib.js");
const argv = process.argv.slice(2), flags = {}, pos = [];
for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a.startsWith("--")) flags[a.slice(2)] = argv[++i]; else pos.push(a); }
const dir = path.resolve(pos[0] || path.join(__dirname, ".."));
const L = S.init(dir, flags.patch ? JSON.parse(fs.readFileSync(flags.patch, "utf8")) : null), T = L.T;
const REPS = Number(flags.reps || 4), WAVES = Number(flags.waves || 4), FRAC = Number(flags.frac || 0.45);
const PAUSES = (flags.pauses || "0,20,45").split(",").map(Number), SIZE = Number(flags.size || 2000), UPS = Number(flags.ups ?? 1);

// [name, the army without healers, the same value with healers, the enemy wave, options]
const CASES = [
  ["rifle + surgeon", "rifleman", "rifleman+surgeon:4", "archer+sentinel", {}],
  ["regiment + surgeon", "rifleman+rocketeer:4+flamer:4", "rifleman+rocketeer:4+flamer:4+surgeon:4", "archer+sentinel", {}],
  ["host + oracle", "archer+sentinel", "archer+sentinel+oracle:3", "rifleman", {}],
  ["host on its Bloom", "archer+sentinel", "archer+sentinel", "rifleman", { bloom: true }],
  ["brood on its Bloom", "wolf+boar+spitter", "wolf+boar+spitter", "rifleman", { bloom: true }],
  ["brood + oracle", "wolf+boar+spitter", "wolf+boar+spitter+oracle:3", "rifleman", {}],
  ["engine + repair", "walker+ironclad:2", "walker+ironclad:2+engineer:6", "archer+sentinel+spitter", { repair: true }],
];
const kinds = (l) => l.map((e) => e[0]);
function run(c, withHeal, pause, seed) {
  const [, plain, healed, foe, opt] = c;
  S.reseed(seed);
  const A = S.fill(S.parseArmy(withHeal ? healed : plain), SIZE), B = S.fill(S.parseArmy(foe), SIZE * FRAC);
  const fa = S.facOf(A[0][0]), fb = S.facOf(B[0][0]);
  const g = S.arena(fa, fb, { map: "CF", bloom: opt.bloom ? [0] : [] });
  g.detected_by = () => true;
  S.giveUps(g, 0, kinds(A), UPS); S.giveUps(g, 1, kinds(B), UPS);
  if (kinds(A).includes("oracle")) S.research(g, 0, ["wispLanterns", "bloomsong"]);
  for (const p of g.players) p.coal = p.aether = 20000;
  const cx = (g.W / 2) * T, cy = (g.W / 2) * T;
  const a = S.place(g, 0, A, cx - 6 * T, cy, 1, { energy: "start" });
  const v0 = a.reduce((s, e) => s + S.val(e), 0);
  let healedHp = 0, healedVal = 0, survived = 0;
  // health gained between ticks while no damage lands on that unit counts as healing
  const hpOf = new Map();
  const track = () => {
    for (const e of a) {
      if (e.dead || e.hp <= 0) continue;
      const was = hpOf.get(e.id);
      if (was != null && e.hp > was) { healedHp += e.hp - was; healedVal += (e.hp - was) / e.maxhp * S.val(e); }
      hpOf.set(e.id, e.hp);
    }
  };
  for (let w = 0; w < WAVES; w++) {
    if (!S.alive(a).length) break;
    const [ax, ay] = S.centre(a);
    const b = S.place(g, 1, B, ax + 20 * T, ay, -1);
    S.fight(g, [a, b], { secs: 90, tick(t) {
      if (t % 90 === 0) S.amoveBoth(g, [a, b], [(u) => u.kind === "engineer"]);
      if (t % 15 === 0) { S.abilities(g, 0); S.abilities(g, 1); }
      if (opt.repair && t % 60 === 0) repair(g, a);
      track();
    } });
    for (const e of b) if (!e.dead) { e.hp = 0; }            // leftovers of a wave leave the field
    if (S.alive(a).length) survived++;
    const ids = S.alive(a).map((e) => e.id);
    if (ids.length) g.handle_cmd(0, { c: "stop", ids });
    for (let t = 0; t < pause * 30 && w < WAVES - 1; t++) {
      if (t % 15 === 0) S.abilities(g, 0);
      if (opt.repair && t % 60 === 0) repair(g, a);
      g.step(); track();
    }
  }
  const left = S.alive(a).reduce((s, e) => s + S.val(e) * (e.hp / e.maxhp), 0) / v0;
  return { left, healedHp, healedVal: healedVal / v0, survived };
}
function repair(g, a) {
  const engs = S.alive(a).filter((e) => e.kind === "engineer"), hurt = S.alive(a).filter((e) => e.data.tags.includes("mech") && e.hp < e.maxhp);
  if (!engs.length || !hurt.length) return;
  hurt.sort((x, y) => x.hp / x.maxhp - y.hp / y.maxhp);
  engs.forEach((e, i) => { if (!(e.order && e.order.t === "repair")) g.handle_cmd(0, { c: "repair", ids: [e.id], tid: hurt[i % hurt.length].id }); });
}
const avg = (l) => l.reduce((s, x) => s + x, 0) / l.length;
const pc = (v) => (Math.round(v * 100) + "%").padStart(5);
console.log(`Sustain: an army of ${SIZE} meets ${WAVES} waves of ${Math.round(FRAC * 100)}% of its value, pausing between them; research ${UPS}, ${REPS} reps${flags.patch ? " [proto: " + path.basename(flags.patch) + "]" : ""}.`);
console.log("left = share of the army's value alive after the last wave; healed = value of health restored, as a share of the army; waves = waves survived");
console.log("case".padEnd(22) + "pause".padStart(6) + "  plain: left waves    with healers: left waves healed    gain");
for (const c of CASES) {
  if (flags.case && !c[0].includes(flags.case)) continue;
  for (const p of PAUSES) {
    const r0 = [], r1 = [];
    for (let s = 1; s <= REPS; s++) { r0.push(run(c, false, p, s)); r1.push(run(c, true, p, s)); }
    const f = (rs, k) => avg(rs.map((r) => r[k]));
    console.log(c[0].padEnd(22) + String(p).padStart(5) + "s" + "        " + pc(f(r0, "left")) + "  " + f(r0, "survived").toFixed(1)
      + (c[4].bloom ? `   (healed ${pc(f(r0, "healedVal"))})`.padEnd(30) : "                      " + pc(f(r1, "left")) + "  " + f(r1, "survived").toFixed(1) + " " + pc(f(r1, "healedVal")))
      + (c[4].bloom ? "" : "   " + ((f(r1, "left") - f(r0, "left")) >= 0 ? "+" : "") + Math.round((f(r1, "left") - f(r0, "left")) * 100)));
  }
}

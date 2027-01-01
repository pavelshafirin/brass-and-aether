// The development command's safety (handle_cmd "dev", Game opts.dev, the server's game_spec): it works only in a game
// the server started with the development flag, which it grants only to a room with exactly one human seat and no
// remote players; from every other seat or game it is refused and counted. No browser.
//   node dev/devcmd.js [dir]
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const dir = path.resolve(process.argv[2] || path.join(__dirname, ".."));
globalThis.GAME_DATA = JSON.parse(fs.readFileSync(path.join(dir, "data.json"), "utf8"));
globalThis.self = globalThis;
vm.runInThisContext(fs.readFileSync(path.join(dir, "sim_bundle.js"), "utf8"), { filename: "sim_bundle.js" });
const { LocalServer, Game } = globalThis.SIM;

let fails = 0;
const ok = (cond, what) => { console.log((cond ? "  ok   " : "  FAIL ") + what); if (!cond) fails++; };
const nop = () => {};

// ---- the Game alone
{
  const g = new Game([["A", false, "concord"], ["B", true, "court"]], nop, nop, 1, "CF", { dev: true });
  g.handle_cmd(0, { c: "dev", give: { coal: 1000, aether: 500 } });
  ok(g.players[0].coal === 1050 && g.players[0].aether === 500, "dev game, the human seat: resources given");
  const n0 = g.ents.size;
  g.handle_cmd(0, { c: "dev", spawn: "ironclad", n: 4, owner: 1 });
  ok(g.ents.size === n0 + 4 && [...g.ents.values()].filter(e => e.kind === "ironclad" && e.owner === 1).length === 4, "spawn: 4 Ironclads for the other seat");
  g.handle_cmd(0, { c: "dev", spawn: "landship" });
  ok(![...g.ents.values()].some(e => e.kind === "landship"), "a boss only with boss: true");
  { const h = [...g.ents.values()].find(e => e.owner === 1 && e.is_bld && e.data.townhall), nb = g.ents.size;
    g.handle_cmd(0, { c: "dev", place: "cannontower", owner: 1, x: h.x + 8 * 32, y: h.y - 8 * 32 });
    const tw = [...g.ents.values()].find(e => e.kind === "cannontower" && e.owner === 1);
    ok(g.ents.size === nb + 1 && tw && tw.done && tw.hp === tw.maxhp, "place: a finished Cannon Tower for the other seat");
    g.handle_cmd(0, { c: "dev", place: "cannontower", owner: 1, x: tw.x, y: tw.y });
    ok(g.ents.size === nb + 1, "place: not on top of another building"); }
  g.handle_cmd(0, { c: "dev", research: "infWeapons" });
  ok((g.players[0].lvl.infWeapons ?? 0) >= 1, "research: done at once");
  g.handle_cmd(1, { c: "dev", give: { coal: 1000 } });
  ok(g.players[1].coal === 0 + 0 + g.players[1].coal && g.dev_refused === 1, "the computer's seat is refused");
  g.handle_cmd(0, { c: "dev", give: { coal: "1e9" } });
  ok(g.players[0].coal === 1050 + 100000, "a huge gift is capped");
  const ids = [...g.ents.values()].filter(e => e.kind === "ironclad" && e.owner === 1).map(e => e.id);
  g.handle_cmd(0, { c: "dev", as: 1, cmd: { c: "amove", ids, x: 600, y: 600 } });
  ok(ids.every(i => g.ents.get(i).order && g.ents.get(i).order.t === "amove"), "as: the other seat's units take an order given as their seat");
  g.handle_cmd(0, { c: "dev", as: 1, cmd: { c: "dev", give: { coal: 1000 } } });
  ok(g.dev_refused === 1, "as: no dev command inside it");
  g.handle_cmd(0, { c: "dev", ai: false });
  ok(g.dev_ai_off === true, "ai false: the computer players stand down");
  g.handle_cmd(0, { c: "dev", ai: true });
  ok(g.dev_ai_off === false, "ai true: and wake");
}
{
  const g = new Game([["A", false, "concord"], ["B", true, "court"]], nop, nop, 1, "CF");
  g.handle_cmd(0, { c: "dev", give: { coal: 1000 } });
  ok(g.players[0].coal === 50 && g.dev_refused === 1, "no flag: refused and counted");
  const u = [...g.ents.values()].find(e => e.owner === 1 && !e.is_bld);
  g.handle_cmd(0, { c: "dev", ai: false, as: 1, cmd: { c: "move", ids: [u.id], x: 600, y: 600 } });
  ok(g.dev_ai_off === false && !(u.order && u.order.t === "move") && g.dev_refused === 2, "no flag: ai and as refused too");
}
{
  const g = new Game([["A", false, "concord"], ["B", false, "court"]], nop, nop, 1, "CF", { dev: true });
  g.handle_cmd(0, { c: "dev", give: { coal: 1000 } }); g.handle_cmd(1, { c: "dev", give: { coal: 1000 } });
  ok(g.players[0].coal === 50 && g.dev_refused === 2, "two human seats: refused even with the flag");
}

// ---- through the server: who gets the flag
function client(name, remote = false) {
  const c = { name, got: [], last: {} };
  c.srv = new LocalServer((m) => { c.got.push(m); c.last[m.t] = m; }, { remote });
  c.send = (m) => c.srv.receive(m);
  c.send({ t: "hello", name });
  return c;
}
const coal = (c) => { const s = c.got.filter(m => m.t === "s").pop(); return s ? s.p[c.last.start.you].coal : null; };
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const START = 4500;   // (commands are not taken during the start countdown)

(async () => {
  // 1. alone with a computer player, flag asked: granted
  const a = client("Solo");
  a.send({ t: "create", name: "dev" }); a.send({ t: "addAI" }); a.send({ t: "start", dev: true }); a.send({ t: "ready" });
  await wait(START);
  a.send({ t: "cmd", c: "dev", give: { coal: 5000 } });
  await wait(600);
  ok(coal(a) >= 5000, "a lone commander who asks gets a development game");
  a.send({ t: "leave" });
  // 2. alone, no flag asked: refused
  const b = client("Plain");
  b.send({ t: "create", name: "plain" }); b.send({ t: "addAI" }); b.send({ t: "start" }); b.send({ t: "ready" });
  await wait(START);
  b.send({ t: "cmd", c: "dev", give: { coal: 5000 } });
  await wait(600);
  ok(coal(b) < 1000, "without the flag the command does nothing");
  b.send({ t: "leave" });
  // 3. a second human seat (on the same machine): refused
  const c = client("Host"), d = client("Second");
  c.send({ t: "create", name: "two" }); d.send({ t: "join", id: c.last.room.id });
  c.send({ t: "start", dev: true }); c.send({ t: "ready" }); d.send({ t: "ready" });
  await wait(START);
  c.send({ t: "cmd", c: "dev", give: { coal: 5000 } }); d.send({ t: "cmd", c: "dev", give: { coal: 5000 } });
  await wait(600);
  ok(!!c.last.start && coal(c) < 1000 && coal(d) < 1000, "a second human seat: refused for both");
  c.send({ t: "leave" }); d.send({ t: "leave" });
  // 4. a remote guest (online play): refused, for the host and the guest
  const e = client("Host2"), f = client("Guest", true);
  e.send({ t: "create", name: "online" }); f.send({ t: "join", id: e.last.room.id });
  e.send({ t: "start", dev: true }); e.send({ t: "ready" }); f.send({ t: "ready" });
  await wait(START);
  e.send({ t: "cmd", c: "dev", give: { coal: 5000 } });
  await wait(800);
  ok(!!e.last.start && e.last.start.you === 0 && coal(e) < 1000, "a remote guest in the room: the host is refused");
  ok(!(f.last.start && f.last.start.ls && f.last.start.ls.spec && f.last.start.ls.spec.dev), "and the guest's copy of the game has no flag");
  e.send({ t: "leave" }); f.send({ t: "leave" });
  console.log(fails ? `${fails} FAILED` : "all passed");
  process.exit(fails ? 1 : 0);
})();

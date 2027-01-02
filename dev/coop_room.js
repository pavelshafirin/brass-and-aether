// Co-op room test: the lobby server with two human clients and a third knocking (as an online room has: the host's
// page plus guests relayed to the same LocalServer), no browser. Checks that the mode and difficulty are the host's
// alone, that a co-op room holds two commanders, that both get the same room and mission data, that the game
// starts for both with the hostile third seat and no Automaton when two humans play, and how a mission ends when its
// humans give up: one who surrenders while the other plays on drops out; with no human commander left (surrendered,
// or gone and replaced by an Automaton), the mission is lost.
//   node dev/coop_room.js [dir]
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const dir = path.resolve(process.argv[2] || path.join(__dirname, ".."));
globalThis.GAME_DATA = JSON.parse(fs.readFileSync(path.join(dir, "data.json"), "utf8"));
globalThis.self = globalThis;
vm.runInThisContext(fs.readFileSync(path.join(dir, "sim_bundle.js"), "utf8"), { filename: "sim_bundle.js" });
const { LocalServer } = globalThis.SIM;

let fails = 0;
const ok = (cond, what) => { console.log((cond ? "  ok   " : "  FAIL ") + what); if (!cond) fails++; };
function client(name) {
  const c = { name, got: [], last: {} };
  c.srv = new LocalServer((m) => { c.got.push(m); c.last[m.t] = m; });
  c.send = (m) => c.srv.receive(m);
  c.send({ t: "hello", name });
  return c;
}
const host = client("Ada"), guest = client("Brunel"), third = client("Cato");

host.send({ t: "create", name: "Night shift" });
const rid = host.last.room.id;
ok(host.last.room.coop === null, "a new room is a versus room");
guest.send({ t: "join", id: rid });
guest.send({ t: "mode", mode: "coop" });
ok(host.last.room.coop === null, "a guest cannot switch the mode");
host.send({ t: "mode", mode: "coop" });
ok(!!host.last.room.coop && host.last.room.map === "CX", "the host switches the room to co-op: the mission's map");
ok(JSON.stringify(host.last.room.coop) === JSON.stringify(guest.last.room.coop) && guest.last.room.map === "CX", "the guest sees the same mission");
ok(!host.last.room.maps.some((m) => m.id === "CX"), "the mission map is not in the versus map list");
guest.send({ t: "difficulty", level: "brutal" });
ok(host.last.room.coop.diff === "normal", "a guest cannot change the difficulty");
host.send({ t: "difficulty", level: "nonsense" });
ok(host.last.room.coop.diff === "normal", "an unknown difficulty is ignored");
host.send({ t: "difficulty", level: "hard" });
ok(guest.last.room.coop.diff === "hard" && guest.last.room.coop.need === 7, "the host's difficulty reaches the guest");
third.send({ t: "join", id: rid });
ok(!third.last.room && /two commanders/.test((third.last.msg || {}).text || ""), "a third commander cannot join");
host.send({ t: "addAI" });
ok(host.last.room.slots.length === 2, "no third seat for an Automaton");
host.send({ t: "map", id: "CF" });
ok(host.last.room.map === "CX", "the map cannot be changed in co-op mode");
guest.send({ t: "faction", i: 1, faction: "court" });
ok(host.last.room.slots[1].faction === "court", "each commander picks a faction");
guest.send({ t: "start" });
ok(!host.last.start, "a guest cannot start the mission");
// versus and back: the room returns to an ordinary map, then to the mission
host.send({ t: "mode", mode: "versus" });
ok(host.last.room.coop === null && host.last.room.map !== "CX", "back to versus: an ordinary map again");
host.send({ t: "mode", mode: "coop" });
ok(host.last.room.coop.diff === "hard", "and to co-op again (the difficulty is remembered)");
// the mission: the host's choice among them, the difficulty kept where the other mission has it too
ok(host.last.room.coop.missions.length >= 2 && host.last.room.coop.mission === "CX", "the missions are listed, the first chosen");
guest.send({ t: "mission", id: "CS" });
ok(host.last.room.coop.mission === "CX", "a guest cannot change the mission");
host.send({ t: "mission", id: "CF" });
ok(host.last.room.coop.mission === "CX", "a versus map is not a mission");
host.send({ t: "mission", id: "CS" });
ok(guest.last.room.coop.mission === "CS" && guest.last.room.map === "CS" && guest.last.room.coop.diff === "hard" && guest.last.room.coop.roads.length === 3,
   "the host's mission reaches the guest, with its roads and the same difficulty");
host.send({ t: "mode", mode: "versus" }); host.send({ t: "mode", mode: "coop" });
ok(host.last.room.coop.mission === "CS", "back from versus: the same mission");
host.send({ t: "mission", id: "CX" });
ok(host.last.room.coop.mission === "CX" && host.last.room.coop.goal[1][0] === 7, "and back to the Nightrail");

host.send({ t: "start" });
const sh = host.last.start, sg = guest.last.start;
ok(!!sh && !!sg && sh.you === 0 && sg.you === 1, "the mission starts for both commanders");
ok(sh.players.length === 3 && sh.players[0].team === sh.players[1].team && sh.players[2].team !== sh.players[0].team, "two allied commanders and a hostile third seat");
ok(sh.coop && sh.coop.level === "hard" && sh.coop.tracks.length === 2 && sh.map.id === "CX", "the start message carries the mission");
ok(sh.players[2].name === "Nightrail Syndicate" && sh.players[2].color !== sh.players[0].color, "the hostile force has its own name and colour");
host.send({ t: "ready" }); guest.send({ t: "ready" });
// let it run a moment: snapshots for both, with the mission state, and orders from the guest accepted
setTimeout(() => {
  const snaps = guest.got.filter((m) => m.t === "s");
  ok(snaps.length > 0 && snaps.some((m) => m.co), "the guest receives snapshots with the mission state");
  const co = snaps.filter((m) => m.co).pop().co;
  ok(co.d === 0 && co.x === 0 && co.nt > 0, "counters and the next train's time are in it");
  const n = snaps.length, withCo = snaps.filter((m) => m.co).length;
  ok(withCo * 10 < n + 30, `the mission state is sent sparingly (${withCo} of ${n} snapshots)`);
  const mine = snaps[snaps.length - 1].e.filter((e) => e[2] === 1 && e[1] === "sprig");
  ok(mine.length === 6, "the guest (Court) has its six Sprigs");
  // the guest leaves: an Automaton takes over that seat, and the host is told
  guest.send({ t: "leave" });
  setTimeout(() => {
    const say = host.got.filter((m) => m.t === "s").flatMap((m) => m.ev).filter((ev) => ev[0] === "coop" && ev[1] === "say").map((ev) => ev[2]);
    ok(say.some((t) => /Automaton takes over Brunel/.test(t)), "when the guest leaves, an Automaton takes over their forces");
    // the host, the last human commander, surrenders: the mission is lost at once, whatever the Automaton is doing
    host.send({ t: "cmd", c: "surrender" });
    setTimeout(() => {
      const ov = host.last.over;
      ok(!!ov && ov.coop && ov.coop.won === false && /No commander/.test(ov.coop.why), "the last human commander surrenders: the mission is lost");
      host.send({ t: "leave" });
      surrender_pair();
    }, 1600);          // (the end is checked once a second)
  }, 1500);
  return;
  console.log(fails ? `${fails} FAILED` : "all passed");
  process.exit(fails ? 1 : 0);
}, 6500);

// two humans: one surrenders and the mission goes on; the other surrenders too and it is lost
function surrender_pair() {
  const a = client("Dido"), b = client("Euclid");
  a.send({ t: "create", name: "Pair" }); b.send({ t: "join", id: a.last.room.id });
  a.send({ t: "mode", mode: "coop" }); a.send({ t: "start" }); a.send({ t: "ready" }); b.send({ t: "ready" });
  setTimeout(() => {
    b.send({ t: "cmd", c: "surrender" });
    setTimeout(() => {
      ok(!a.last.over, "one of two humans surrenders: the mission goes on");
      a.send({ t: "cmd", c: "surrender" });
      setTimeout(() => {
        ok(!!a.last.over && a.last.over.coop && a.last.over.coop.won === false, "the second surrenders too: the mission is lost");
        a.send({ t: "leave" }); b.send({ t: "leave" });
        console.log(fails ? `${fails} FAILED` : "all passed");
        process.exit(fails ? 1 : 0);
      }, 1600);
    }, 1600);
  }, 4500);
}

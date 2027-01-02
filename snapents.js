// snapents.js: the simulation's snapshots onto the page's entity map (G.ents), which every view draws from: the
// 2D views (game.js) and the 3D one (view3d/). Loaded before game.js; plain functions, so dev/snapdelta.js runs the
// very same code in Node.
//
// A snapshot's entity rows ([id, kind, owner, x, y, hp, face, fl, extra, det, tface, ab, tgt]: AGENTS.md) come
// whole, or as a delta (m.d = 1): only the rows that changed since the snapshot before, and m.rm, the ids gone
// (the simulation's snap_delta, server.js section; a whole one every five seconds and whenever asked). The page keeps
// the last row of every entity, so a delta says exactly what the whole list would: patch() leaves the entity map in
// the state a whole snapshot would have left it in, field for field, and place() draws it at the same points between
// snapshots. dev/snapdelta.js checks both over whole games.
"use strict";
const SNAPENTS = (function make() {
  const TILE = 32;                  // px per tile (the simulation's T)
  let rows = new Map(), n = null, broken = false;     // (one page's: make() gives another, for dev/snapdelta.js)
  // ids a delta removed (m.rm) -> that delta's number: take() runs as a message arrives, but the page applies it
  // later (game.js snapIn waits for the drawing clock), so while an earlier delta is applied a later one may already
  // have taken the row away. Such an entity is not gone yet: it goes with its own delta, which carries its 'die'.
  let later = new Map();

  // A snapshot as it arrives, in order, before it waits for the drawing clock: keep its rows. A delta that does not
  // follow the one before (none is lost between the worker and the page; this is only a guard) asks for a whole
  // snapshot (ask) and changes no entity until it comes; its events still play.
  function take(m, ask) {
    if (!m.d) {
      // (deltas taken before this whole one may still be waiting for the drawing clock, and the rows are now this
      // one's: an entity it no longer lists, or one a waiting delta removed, goes with this snapshot or that delta,
      // which carry its 'die', not with an earlier delta. So `later` is kept, and the gone are noted under this
      // one's number. Numbers that start over, or none, mean a new stream: nothing waiting belongs to it.)
      const old = rows, same = m.n != null && n != null && m.n > n;
      rows = new Map();
      for (const a of m.e) rows.set(a[0], a);
      if (!same) later = new Map();
      else {
        for (const [id, ln] of later) if (ln < m.n - 300) later.delete(id);    // (long applied: about 10 s of snapshots)
        for (const id of old.keys()) if (!rows.has(id)) later.set(id, m.n);
      }
      n = m.n ?? null; broken = false;
      return m;
    }
    if (broken || n == null || m.n !== n + 1) {
      if (!broken) ask();
      broken = true; m.e = []; m.rm = [];
      return m;
    }
    n = m.n;
    for (const a of m.e) rows.set(a[0], a);
    for (const id of m.rm) { rows.delete(id); later.set(id, m.n); }
    return m;
  }

  // the same snapshot as a whole one, from the rows kept: for an entity map that starts empty (a new game) while
  // deltas are already flowing. Only right at the moment take() has just seen m.
  function whole(m) { return { ...m, e: [...rows.values()], rm: null, d: 0 }; }

  // One snapshot onto the entity map. ctx: what the page knows that a row does not, and what it does on a change:
  //   now, hz, me (our seat), D (game data), info(kind), hpMul(owner), visible(x, y) (the fog
  //   as last computed), ownHit (ids hit by their own side in this snapshot's events), attacked(e) (one of ours
  //   hurt), debris(x, y, n), built(e) (a building finished), refit(e) (a refit finished), anim() (a random phase).
  // Returns the entities removed (id -> entity), for this snapshot's death events.
  function patch(ents, m, ctx) {
    const gone = new Map(), seen = new Set();
    for (const a of m.e) { row(ents, a, m.k, ctx); seen.add(a[0]); }
    // a mined-out patch out of sight stays on the map until it is looked at again
    const drop = (id, e) => {
      if (e.isRes && !ctx.visible(e.x, e.y)) return;
      ents.delete(id); gone.set(id, e);
    };
    if (!m.d) {
      for (const [id, e] of [...ents]) if (!seen.has(id)) drop(id, e);
      return gone;
    }
    // a delta: what a repeated row would have done to an entity that did not change. Its last two positions are
    // the same, so it stands still (velocity 0) as of this tick; a resource's amount, held while out of sight,
    // shows once it is in sight. One with no row any more (in m.rm now, or a patch kept out of sight) goes as above.
    for (const [id, e] of [...ents]) {
      if (seen.has(id)) continue;
      const a = rows.get(id);
      if (!a) {
        const ln = later.get(id);
        if (ln != null && m.n != null && ln > m.n) continue;       // (removed by a delta still waiting: not yet)
        later.delete(id); drop(id, e); continue;
      }
      if (!e.isBld && !e.isRes && m.k > e.tk) e.vx = e.vy = 0;
      e.tk = m.k;
      if (e.isRes && ctx.visible(e.x, e.y)) e.hp = a[5];
    }
    return gone;
  }

  // one entity's row: a new entity, or the fields of a known one
  function row(ents, a, k, ctx) {
    const [id, kind, owner, x, y, hp, face, fl, extra, det, tface, ab, tgt] = a, T = TILE, D = ctx.D;
    let e = ents.get(id);
    if (!e) {
      const info = ctx.info(kind);
      e = { id, kind, owner, x, y, tx: x, ty: y, tk: k, face, tf: face, hp, fl, extra, det: det || 0, ab: ab || null, anim: ctx.anim() };
      e.turret = tface == null ? null : tface; e.ttf = e.turret; e.tgt = tgt ?? null;
      e.isRes = kind === "coal" || kind === "vent";
      e.isBld = !!D.buildings[kind];
      e.neutral = !!(D.buildings[kind] && D.buildings[kind].neutral);
      if (e.isRes) { e.w = kind === "coal" ? 2 : 3; e.h = kind === "coal" ? 1 : 3; e.maxhp = Math.max(1, hp); }
      else if (e.isBld) { e.w = e.h = info.size; e.maxhp = info.hp; }
      else { e.r = info.radius * T; e.maxhp = Math.max(1, Math.round(info.hp * ctx.hpMul(owner))); e.air = info.tags.includes("air"); }
      ents.set(id, e);
    } else {
      if (!e.isBld && !e.isRes && k > e.tk) {
        // its velocity between the last two snapshots (px/s), carried on only while the next snapshot is late;
        // jumps (blink, unload) don't count
        const cap = (ctx.info(e.kind).speed || 0) * T * 1.6, ddt = (k - e.tk) / ctx.hz;
        let vx = (x - e.tx) / ddt, vy = (y - e.ty) / ddt;
        if (Math.hypot(vx, vy) > cap) vx = vy = 0;
        e.vx = vx; e.vy = vy;
      }
      e.tx = x; e.ty = y; e.tk = k; e.tf = face;
      if (tface != null) e.ttf = tface;
      if (owner === ctx.me && hp < e.hp && !e.isRes && !ctx.ownHit.has(id)) ctx.attacked(e);
      if (hp < e.hp && !e.isRes) { if (e.isBld && hp < e.hp - 8 && Math.random() < 0.5) ctx.debris(x + (Math.random() - 0.5) * e.w * T * 0.6, y + (Math.random() - 0.5) * e.h * T * 0.4, 3); }
      if (!e.isRes || ctx.visible(e.x, e.y)) e.hp = hp;     // remembered amount until scouted again
      const built = e.isBld && e.extra && e.extra.p !== undefined && !(extra && extra.p !== undefined) && e.kind === kind;
      e.fl = fl; e.extra = extra; e.owner = owner; e.det = det || 0;
      if (built) ctx.built(e);
      e.ab = ab || null;
      e.tgt = tgt ?? null;                      // the main gun's target (sim snapshot: kinds drawn aiming)
      if (e.kind !== kind) {
        const was = e.kind;
        e.kind = kind; const ni = ctx.info(kind); if (ni) e.maxhp = e.isBld ? ni.hp : Math.max(1, Math.round(ni.hp * ctx.hpMul(owner)));
        if (e.isBld && D.buildings[was] && D.buildings[was].convert && D.buildings[was].convert.to === kind) { e.refitT = ctx.now; ctx.refit(e); }   // a refit finished
      }
    }
    if (e.isBld || e.isRes) { e.x = x; e.y = y; e.ox = Math.round(x / T - e.w / 2); e.oy = Math.round(y / T - e.h / 2); }
    else { const inf = ctx.info(e.kind); e.air = inf.tags.includes("air") && !(e.fl & (1 << 29)); }
  }

  // the next waiting snapshot's rows by id (kept on it)
  function index(m) {
    if (m.idx) return m.idx;
    const ix = new Map();
    for (const a of m.e) ix.set(a[0], a);
    if (m.d) m.rmSet = new Set(m.rm);
    return (m.idx = ix);
  }

  // Where to draw an entity at drawing-clock tick kR (not resources): on the line between its last applied row and
  // its row in the next waiting snapshot nq (if any), else carried on along its velocity for up to two ticks. In a
  // delta, an entity with no row in nq and not removed by it is where it was: the same as the repeated row a whole
  // snapshot would carry. TAU: 2 pi.
  // (an angle eased toward another the short way round; a function of its own, not one made per entity per frame)
  function turn(a, b, f) { let da = b - a; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; return a + da * f; }
  function place(e, nq, kR, hz, TAU) {
    const nx = nq ? index(nq) : null, kB = nq ? nq.k : 0;
    const b = nx && kB > e.tk ? nx.get(e.id) : null;
    if (b) {
      const f = Math.max(0, Math.min(1, (kR - e.tk) / (kB - e.tk)));
      e.face = turn(e.tf, b[6], f);                               // tower turrets turn smoothly too
      if (e.ttf != null && b[10] != null) e.turret = turn(e.ttf, b[10], f);
      else if (e.ttf != null) e.turret = e.ttf;
      if (e.isBld) return;
      if (Math.abs(b[3] - e.tx) > 3 * TILE || Math.abs(b[4] - e.ty) > 3 * TILE) { e.x = f < 1 ? e.tx : b[3]; e.y = f < 1 ? e.ty : b[4]; }   // a jump (blink, unload)
      else { e.x = e.tx + (b[3] - e.tx) * f; e.y = e.ty + (b[4] - e.ty) * f; }
    } else {
      e.face = e.tf; if (e.ttf != null) e.turret = e.ttf;
      if (e.isBld) return;
      const still = nq && nq.d && kB > e.tk && !nq.rmSet.has(e.id);
      const ahead = still ? 0 : Math.max(0, Math.min(2, kR - e.tk)) / hz;
      e.x = e.tx + (e.vx || 0) * ahead; e.y = e.ty + (e.vy || 0) * ahead;
    }
  }

  // (a fresh start: a new connection)
  function reset() { rows = new Map(); n = null; broken = false; }

  return { take, whole, patch, place, index, reset, make };
})();
if (typeof module !== "undefined") module.exports = SNAPENTS;

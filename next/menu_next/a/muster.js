// The Codex's muster. Every unit and building of the two factions is shown in its own place in the menu's world (the
// soldiers on the drill yard, the machines in the gun park, the aircraft over the airfield, the Court's people at the
// forest's edge, its buildings half into the wood's edge with the trunks close behind), the kind on show alone there.
// The camera is fitted to what the model really covers on the screen (a silhouette of it drawn small, not its data's
// size), centred in the part of the view the interface leaves open (freeRect), from the bearing chosen for that kind
// (layout.js ANCHORS: the clearest line and the most contrast, dev/codexstage.js --search). The player can turn the view round it
// (orbit: drag, the arrow keys, a double-click back), and it stays framed so from every bearing. While it is on show it
// is lit by a key and a rim light with a backdrop behind it (codexstage.js), the camera sways slowly round it, it plays
// its attack now and then, and whatever of the scene still comes between (a figure, a tree, mist, another of its kind
// beside it) is left out. The Syndicate's kinds (not in the Codex any more) keep their old homes in the sidings. Models
// come from cast.js; a stand-in is marked so.
import * as THREE from 'three';
import { standIn } from '../../view3d/actors.js';
import { rigSource, UNFINISHED, unitScale } from './cast.js';
import { SITE, RAIL, STAGES, ANCHORS } from './layout.js';
import { makeStages } from './codexstage.js';
import { makeFader } from './fade.js';

// (the Court's in a deep moss green: its plum, 0x5e3a58, painted cloaks and harness a dusty mauve, and the game's outline
// of the owner's colour (view3d/rig.js: the team colour at full strength where the outline turns away) came out a pale
// lilac round every edge (owner's notes 182, 183); the wood's own archers, watchers.js, wear a dark green)
const TEAMS = { concord: 0x3a5a8c, court: 0x2a4a30, syndicate: 0x5a3a7a, neutral: 0x8a8070 };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), UP = V3(0, 1, 0);

export function makeMuster(ctx, rigs, data) {
  const H = ctx.heightAt, homes = {}, U = data.units, B = data.buildings;
  const stages = makeStages(ctx);
  const home = (id, x, z, yaw, where, o = {}) => { homes[id] = Object.assign({ id, x, z, yaw, where, building: !!B[id] }, o); };
  // ---- the two factions' kinds, each where it belongs in the menu's world (owner's note of 26 Dec: shown built into
  // its surroundings, but plainly the subject: in the middle of the open view, nothing in front of it, standing out
  // from what is behind). Only the kind on show is drawn there, so several kinds share a place. Each kind's place, the
  // camera's first bearing (dev/codexstage.js --search: the clearest line and the most contrast), its clear radius, a
  // flyer's height, the caption and how far the view may turn round it are one entry of layout.js ANCHORS.
  for (const [id, A] of Object.entries(ANCHORS)) if (U[id] || B[id]) home(id, A.x, A.z, A.yaw, A.where, { anchor: A });
  const V = SITE.showV;
  for (const id of [...Object.keys(U), ...Object.keys(B)]) { const d = U[id] || B[id]; if (!homes[id] && STAGES[d.faction]) home(id, d.faction === 'court' ? V.x : SITE.showC.x, d.faction === 'court' ? V.z : SITE.showC.z, 0, 'At the showing place'); }
  for (const h of Object.values(homes)) { const d = U[h.id] || B[h.id]; if (d && STAGES[d.faction]) h.world = true; }
  // ---- the Syndicate: in the sidings under the north hill; its courier over the tunnel mouth
  const rx = (z) => { for (let i = 0; i < RAIL.length - 1; i++) { const [ax, az] = RAIL[i], [bx, bz] = RAIL[i + 1]; if ((z - az) * (z - bz) <= 0) return ax + (bx - ax) * (z - az) / (bz - az); } return -10; };
  ['engine', 'wagon', 'gunwagon', 'hauler', 'colossus'].forEach((id, i) => { const z = -52 - i * 6.5; home(id, rx(z) - 4.2, z, Math.PI, 'In the Syndicate’s sidings under the north hill'); });
  { const c = homes.colossus, y = H(c.x, c.z); c.view = { p: { x: c.x - 13, y: y + 4.6, z: c.z + 6 }, t: { x: c.x, y: y + 3.4, z: c.z }, fov: 44, fx: 0.47 }; }
  home('courier', SITE.tunnel.x + 3, SITE.tunnel.z - 5, 0.6, 'Over the hill above the tunnel');
  // the Syndicate's buildings and the old ones along the railway north
  const NB = Object.keys(B).filter((k) => !homes[k]);
  let nz = -34;
  for (const id of NB) { const s = B[id].size; home(id, rx(nz) - 5 - s / 2 - (s > 5 ? 3 : 0), nz, Math.PI / 2, B[id].faction === 'syndicate' ? 'Beside the Syndicate’s line, north' : 'In the old ground by the line, north'); nz -= s + 2.5; }
  for (const id of Object.keys(U)) if (!homes[id]) home(id, SITE.showC.x, SITE.showC.z, 0, 'At the showing place');

  // place every home: the kind loads when the Codex first asks for it (ensure), its instance appears when baked
  const queue = [];
  for (const h of Object.values(homes)) {
    const d = U[h.id] || B[h.id], src = rigSource(h.id, data, standIn), air = !h.building && (d.tags || []).includes('air');
    h.air = air; h.model = src.model && !UNFINISHED.has(h.id); h.unfinished = UNFINISHED.has(h.id); h.r = h.building ? d.size / 2 : (d.radius || 0.4); h.team = TEAMS[d.faction] || TEAMS.neutral;
    h.y = H(h.x, h.z);
    // (a building stands at the lowest ground under its footprint, its base set into the slope on the high side rather than
    // standing off the ground on the low one: at its middle's height a building on a slope showed daylight under a corner)
    // (no more than 0.35 down: a kind on a steeper lot is for the plot's check, tools/check.mjs --codex, not for burying)
    if (h.building && h.world) { const s = d.size * 0.575, c = Math.cos(h.yaw), sn = Math.sin(h.yaw), y0 = h.y;
      for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) h.y = Math.min(h.y, H(h.x + s * (u * c + v * sn), h.z + s * (-u * sn + v * c)) - 0.02);
      h.y = Math.max(h.y, y0 - 0.35); }
    // (a Court building stands in a clearing of its own: the trees on its footprint are not grown)
    if (h.world && h.building && (U[h.id] || B[h.id]).faction === 'court' && ctx.trees && ctx.trees.clearAround) ctx.trees.clearAround(h.x, h.z, h.anchor ? h.anchor.clear : B[h.id].size * 0.75 + 1.2);
    // (the Foundry, the Grove, the Moonwell, the Shrine and the Behemoth already stand in the scene, life.js: the Codex
    // shows those, not a second copy in the same place)
    const live = h.world && ctx.life && { foundry: ctx.life.foundry, heartgrove: ctx.life.grove, moonwell: ctx.life.well, shrine: ctx.life.shrine, behemoth: ctx.life.behemoth }[h.id];
    h.job = () => rigs.load('m:' + h.id, src.load, { kind: src.kind, kindId: h.id, src: src.src, scale: h.building ? 1.15 : unitScale(h.id, data), lodPx: h.building ? [700, 150] : [240, 50], lazy0: true }).then((K) => {
      // (a kind the scene already draws elsewhere, the Foundry or the Grove, is the same batch: its finest level is the
      // scene's to keep, not the Codex's to give back)
      h.shared = !K.whole;
      // (the owl and the roc glide on the stage's air, wings held, rather than beat them in one place)
      const clip = SHOW_CLIP[h.id] || (h.air && K.kind.clips.fly ? 'fly' : 'idle');
      // (and never so low that what hangs under it goes through the floor: the Aerostat's Mite rack hung under the stage's
      // deck, hidden there, and it was framed as if seen)
      if (h.air) { const ds = K.kind.drawScale || 1, lo = K.kind.bound.box ? K.kind.bound.box.min.y * ds : 0;
        h.lift = Math.max(0.9, ((K.kind.bound.height > 0.05 ? K.kind.bound.height : 1) * ds) * 0.55, 0.12 - lo); }
      // (a flyer in the world flies at its height over the ground there: its anchor's fly, at least what keeps its
      // underside clear)
      if (h.air && h.world) h.lift = Math.max(h.lift, h.anchor && h.anchor.fly != null ? h.anchor.fly : 3.2);
      if (live && live.inst) { h.inst = live.inst; h.live = true; h.x = live.inst.x; h.y = live.inst.y; h.z = live.inst.z; h.yaw = live.inst.yaw; h.clip0 = live.inst.clip; }
      else { h.inst = rigs.add('m:' + h.id, { x: h.x, y: h.y + (h.lift || 0), z: h.z, yaw: h.yaw, team: h.team, clip, hidden: h.id !== shownId() }); h.own = true; h.clip0 = clip; }
      if (!h.inst.hidden && !h.shared) rigs.need0('m:' + h.id);
      { const z = K.kind.bound.size; h.long = !h.air && z.z > 1.4 * z.y && z.z > 1.25 * z.x; }
      const sc = K.kind.drawScale || 1, mt = K.kind.meta || {}; h.h = (K.kind.bound.height > 0.05 ? K.kind.bound.height : mt.height || 1) * sc; h.R = K.kind.bound.radius * sc;
      // (flat: a building much lower than it is wide, a plate on the ground, the Pressure Mine (height 0.71 of its radius;
      // the next lowest, the Dragon Roost, 0.79, the Sanctum 0.83); lit and set off as one, codexstage.js)
      h.flat = h.building && h.h < 0.75 * h.R;
      // (and shown a little proud of the ground, armed, so its ring of dug earth lies on its apron, not under it)
      if (h.flat && h.inst && h.own) { h.lift = 0.05; h.inst.y = h.y + h.lift; }
      h.fitted = false;
    }).catch((e) => { console.warn('muster: ' + h.id + ' failed', e); });
    if (!h.world) queue.push(h.job);
  }
  // The Syndicate's kinds (the old Codex's) load in the background after the first picture, four at a time; the two
  // factions' come when the Codex asks for one (ensure). done() is told when the background ones are in.
  let done = null, active = 0;
  const run = (job) => { active++; Promise.resolve(job()).finally(() => { active--; pump(); }); };
  const pump = () => { while (queue.length && active < 4) run(queue.shift()); if (!queue.length && !active && done) { const d = done; done = null; d(Object.values(homes).filter((h) => h.own && h.inst).map((h) => h.inst.key)); } };
  const start = (onDone) => { done = onDone; requestAnimationFrame(pump); };
  const ensure = (id) => { const h = homes[id]; if (!h) return Promise.resolve(null); if (h.inst) return Promise.resolve(h); const i = queue.indexOf(h.job); if (i >= 0) queue.splice(i, 1); return h.loading || (h.loading = Promise.resolve(h.job()).then(() => h)); };

  // ---------------------------------------------------------------- where the interface leaves the view open
  // The largest part of the window the interface leaves open, in fractions of it ({ x0, y0, x1, y1 }): the interface's
  // own answer (ui.freeRect, given as ctx.freeRect), the whole window without one.
  const freeRect = () => (ctx.freeRect ? ctx.freeRect() : { x0: 0, y0: 0, x1: 1, y1: 1 });

  // ---------------------------------------------------------------- the subject's silhouette, drawn small
  // The kind on show alone (the rest of the scene and every other figure hidden for the moment) into a small target,
  // its coverage read back: the box it covers on the screen in fractions, and how many pixels. With the camera's own
  // projection (the view offset the camera puts the subject's middle across the screen with).
  const SW = 240, sil = { rt: null, buf: null, cam: new THREE.PerspectiveCamera() };
  // (only what is above the ground counts, here and in the check: a building's footing sunk into a slope, or the
  // Moonwell's basin, is under the ground, not something to frame or to see; cut at the highest ground under it)
  function groundCut(h) {
    if (h.air) return null;
    // (but never more than a little over the ground at its middle: the Dragon Roost stands on a slope that rises 1.3 over
    // its corners, and a cut at its highest corner took away its whole front ring of stones, so it was framed by the
    // egg alone, the camera inside the ring)
    const gr = h.building ? h.r * 1.15 * 0.9 : 0, g0 = H(h.inst.x, h.inst.z), gy = Math.min(g0 + 0.3, Math.max(...[[0, 0], [gr, gr], [gr, -gr], [-gr, gr], [-gr, -gr]].map(([a, b]) => H(h.inst.x + a, h.inst.z + b))));
    // (a flat kind's own rim lies on the ground: the Mine's ring of dug earth is its outline, so it is kept, all of it
    // above its apron, codexstage.js)
    return h.flat ? H(h.inst.x, h.inst.z) + 0.012 : gy + 0.04;
  }
  // The cut is a wide level sheet drawn first into the depth alone (nothing of its colour): seen from above it, it hides
  // exactly what is below its height, as a clipping plane would. Not the renderer's clipping planes: with those every rig
  // material linked a clipped program of its own the first time the Codex was opened, seconds each on a first visit.
  // The sheet's own small program is compiled with the scene's at start-up (main.js warmUp finds it in the scene).
  const cutSheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ colorWrite: false, fog: false }));
  cutSheet.name = 'codex ground cut'; cutSheet.visible = false; cutSheet.frustumCulled = false; cutSheet.renderOrder = -1e6; cutSheet.matrixAutoUpdate = true;
  cutSheet.scale.set(4000, 1, 4000); ctx.scene.add(cutSheet);
  // (only while the eye is above it: from below, the sheet would hide everything above it instead)
  const cutOn = (h, cam) => { const y = groundCut(h); if (y == null || cam.position.y <= y + 0.02) return () => {};
    cutSheet.position.set(h.inst.x, y, h.inst.z); cutSheet.updateMatrixWorld(true); cutSheet.visible = true; return () => { cutSheet.visible = false; }; };
  // Everything but the rigs left out of a draw, the scene's lights kept (solo, undone by the function it returns):
  // with the lights hidden too, every rig material saw a different count of lights and linked an unlit program of
  // its own, eight heavy ones at 2.5 to 8 s each on a cold first visit. Hidden here: what draws, outside the rigs; a
  // drawn thing with children (a lamp's light under its post) is hidden by its material instead, its children kept.
  function solo(scene) {
    const undo = [];
    const walk = (o) => { for (const c of o.children) {
      if (c === rigs.root || c.isLight) continue;
      if (c.isMesh || c.isPoints || c.isLine || c.isSprite) {
        if (c.children.length) { const ms = [].concat(c.material || []), mv = ms.map((m) => m.visible); ms.forEach((m) => { m.visible = false; }); undo.push(() => ms.forEach((m, i) => { m.visible = mv[i]; })); walk(c); }
        else if (c.visible) { c.visible = false; undo.push(() => { c.visible = true; }); }
      } else walk(c); } };
    walk(scene);
    return () => { for (let i = undo.length - 1; i >= 0; i--) undo[i](); };
  }
  // A small target of the Codex's own drawn as the scene's target is: on Low the scene goes straight to the canvas, tone
  // mapped and in sRGB in the shader, and a program drawn into an ordinary target is made without either, so every rig
  // material linked a second program for the Codex alone. Marked as three marks the targets it treats as the canvas.
  function asScene(rt) { if (!ctx.sceneTarget || ctx.sceneTarget()) return rt; rt.isXRRenderTarget = true; rt.texture.colorSpace = ctx.renderer.outputColorSpace; return rt; }
  function silhouette(h, cam, yaws, now) {
    const r = ctx.renderer, scene = ctx.scene, W = r.domElement.width, Hh = r.domElement.height, sh = Math.max(32, Math.round(SW * Hh / W));
    if (!sil.rt || sil.rt.height !== sh) { if (sil.rt) sil.rt.dispose(); sil.rt = asScene(new THREE.WebGLRenderTarget(SW, sh)); sil.buf = new Uint8Array(SW * sh * 4); }
    const hid = rigs.list.map((a) => a.hidden), prevRT = r.getRenderTarget(), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), au = r.shadowMap.autoUpdate;
    const unsolo = solo(scene);
    rigs.list.forEach((a) => { a.hidden = a !== h.inst; }); h.inst.hidden = false;
    const uncut = cutOn(h, cam);
    r.shadowMap.autoUpdate = false; r.setClearColor(0x000000, 0);
    const box = [1, 1, 0, 0], outer = [1, 1, 0, 0], mid = [1, 1, 0, 0], reach = [1, 1, 0, 0]; let px = 0; const y0 = h.inst.yaw, c0 = h.inst.clip, p0 = h.inst.phase;
    const K = rigs.kinds.get('m:' + h.id), act = !h.building && !NO_ACT.has(h.id) && !h.noAct && K && ACT.find((a) => K.kind.clips[a]);
    // (drawn whole even while the kind is still fading in after it loaded: half see-through, a Roc's thin wings fell under
    // the coverage's threshold and it was framed a third too close)
    // (and at its finest level: the level a kind is drawn at steps one at a time as it comes near, and a Roc measured on
    // its coarsest had its wings a third short and was framed that much too close)
    const born = K ? K.born : 0, lod0 = h.inst.lod; if (K) K.born = 0; h.inst.lod = 0;
    try {
      // (standing, and through its action, which may reach out further: a lunge, a
      // rearing, a cast)
      // (a flyer's wingbeat through four phases too; the standing or flying poses make the box it is framed by, main, the
      // action's only have to stay in the picture, outer)
      // (not the Dragon's: its wings sweep three times its height, and framed for the whole sweep it is a speck between; its
      // wingbeat only has to stay in the open part, never under the interface, like an action)
      // (and a unit on the ground through its idle too: the Engineer shoulders and lowers his pick, a Rifleman shifts his
      // rifle, and framed on one moment of that it stood a seventh off the middle in a narrow window)
      const beat = [0, 0.25, 0.5, 0.75], rest = h.id !== 'dragon' && (h.air || !h.building) ? beat.map((f) => [h.clip0, f]) : [[h.clip0, null]];
      const poses = rest.map((p) => p.concat(true)).concat(h.id === 'dragon' ? beat.map((f) => [h.clip0, f, false]) : []).concat(act ? [0.1, 0.25, 0.4, 0.55, 0.7, 0.85].map((f) => [act, f, false]) : []);
      // (a unit on the ground through its idle: its box and its middle the mean of the poses', as the Codex's check takes
      // them, so it stands in the middle on the whole; their reach across goes into outer, so it never reaches under the
      // panel in a narrow window, and half their reach up and down: the Marksman brings his rifle up to scan once in
      // sixteen seconds, and kept whole in the picture that made him a third smaller. A flyer's wingbeat is framed to
      // its whole envelope.)
      const avgRest = !h.air && !h.building, bs = [0, 0, 0, 0], ms = [0, 0, 0, 0], idle = []; let nb = 0, nm = 0;
      const grow = (a, b) => { a[0] = Math.min(a[0], b[0]); a[1] = Math.min(a[1], b[1]); a[2] = Math.max(a[2], b[2]); a[3] = Math.max(a[3], b[3]); };
      for (const [yi, yaw] of yaws.entries()) for (const [clip, ph, isMain] of poses) {
        const md = isMain && yi === (yaws.length >> 1), pb = [1, 1, 0, 0];
        h.inst.yaw = yaw; h.inst.clip = clip; h.inst.phase = ph; rigs.update(now, cam, null, 0);
        r.setRenderTarget(sil.rt); r.clear(); r.render(scene, cam); r.readRenderTargetPixels(sil.rt, 0, 0, SW, sh, sil.buf);
        for (let j = 0; j < sh; j++) for (let i = 0; i < SW; i++) if (sil.buf[(j * SW + i) * 4 + 3] > 8) { px++; const x = i / SW, y = 1 - (j + 1) / sh;
          if (x < pb[0]) pb[0] = x; if (y < pb[1]) pb[1] = y; if (x + 1 / SW > pb[2]) pb[2] = x + 1 / SW; if (y + 1 / sh > pb[3]) pb[3] = y + 1 / sh; }
        if (pb[2] <= pb[0]) continue;
        if (!isMain) { grow(outer, pb); continue; }
        if (avgRest) { for (let q = 0; q < 4; q++) bs[q] += pb[q]; nb++; idle.push(pb); if (md) { for (let q = 0; q < 4; q++) ms[q] += pb[q]; nm++; } }
        else { grow(box, pb); if (md) grow(mid, pb); }
      }
      if (avgRest && nb) { for (let q = 0; q < 4; q++) box[q] = bs[q] / nb; if (nm) for (let q = 0; q < 4; q++) mid[q] = ms[q] / nm;
        for (const pb of idle) grow(reach, pb.map((v, q) => (q % 2 ? box[q] + (v - box[q]) * 0.5 : v))); }
    } finally {
      if (K) K.born = born; h.inst.lod = lod0; h.inst.yaw = y0; h.inst.clip = c0; h.inst.phase = p0; uncut(); unsolo(); rigs.list.forEach((a, i) => { a.hidden = hid[i]; });
      r.setRenderTarget(prevRT); r.setClearColor(cc, ca); r.shadowMap.autoUpdate = au;
    }
    if (!px) return null;
    // (touching the picture's edges all round: the lens is inside it or too near, so all that is known is that it is too big)
    if (box[2] - box[0] > 0.97 && box[3] - box[1] > 0.95) return { over: true };
    const o = [Math.min(box[0], outer[0]), Math.min(box[1], outer[1]), Math.max(box[2], outer[2]), Math.max(box[3], outer[3])];
    return { x0: box[0], y0: box[1], x1: box[2], y1: box[3], ox0: o[0], oy0: o[1], ox1: o[2], oy1: o[3], mx: (mid[0] + mid[2]) / 2, my: (mid[1] + mid[3]) / 2, px,
      rx0: Math.min(o[0], reach[0]), ry0: Math.min(o[1], reach[1]), rx1: Math.max(o[2], reach[2]), ry1: Math.max(o[3], reach[3]) };
  }
  // a camera at p looking so that the point c lands at (fx, fy) of the window (fy from the top): it looks along the way
  // to c, tilted by the angle that puts c above or below the middle; the view offset (cams.js) carries it across to fx
  function aim(p, c, fov, fy) {
    const d = c.clone().sub(p), L = d.length(); d.normalize();
    const right = new THREE.Vector3().crossVectors(d, UP).normalize(), a = Math.atan(Math.tan(fov * Math.PI / 360) * (1 - 2 * fy));
    return p.clone().addScaledVector(d.applyAxisAngle(right, -a), L);
  }
  function camAt(cam, p, t, fov, fx) {
    const W = ctx.renderer.domElement.width, Hh = ctx.renderer.domElement.height;
    cam.fov = fov; cam.aspect = W / Hh; cam.near = 0.1; cam.far = 600; cam.position.copy(p); cam.up.set(0, 1, 0); cam.lookAt(t);
    cam.setViewOffset(W, Hh, (0.5 - fx) * W, 0, W, Hh); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  // how the subject is taken: from its stage's side (az), a little above (el), with a lens for its kind; the fraction of
  // the open part's height it should fill, and how much of its width at most
  // (about 0.7 of the open part's limiting side, so the kind is plainly the subject and its surroundings still show)
  const FILL = { unit: 0.68, building: 0.7 }, WIDE = 0.8, BOB = 0.07;
  // (a kind's anchor may ask for its own lens and fill: the Aerostat, a wide view with the scene under it, plan.js)
  function lensFor(h) { if (h.anchor && h.anchor.lens) return h.anchor.lens; return h.building ? { fov: 34, el: 0.3 } : h.air ? { fov: 32, el: 0.16 } : { fov: h.h > 1.6 ? 32 : 30, el: h.h > 1.6 ? 0.26 : 0.2 }; }
  // Fitting the camera to the subject (fitAt below): start from its model's bounds, then draw its silhouette and move the
  // camera nearer or further and the aim up, down or across until it fills FILL of the open part's height (no more than
  // WIDE of its width) and its middle is the open part's middle. A flyer's box is grown by its bob (show: BOB up and
  // down), so it is framed to the envelope of its motion, not to the moment it was measured.
  // The camera's bearing (az: the way from the subject to the camera) and elevation for each kind, chosen by
  // dev/codexstage.js --search among a fan of bearings (search below): the clearest line of sight, then the most
  // contrast between the kind and what is just round it. A kind not in the table is seen from its side's default.
  function bearing(h) {
    if (h.try) return h.try;
    const A = h.anchor; if (A && A.az != null && !h.noAnchor) return { az: A.az, el: A.el };
    const d = U[h.id] || B[h.id], court = d && d.faction === 'court';
    return { az: h.building ? h.yaw + 0.5 : court ? 1.57 : -1.43, el: lensFor(h).el };
  }
  // (the kind stands still; the camera sways slowly round it instead, and the player can turn it: orbit below)
  const swayOf = () => 0;
  // One fit: from the bearing (az, el), the distance d and the point c the camera centres on so the kind fills `fill` of
  // the open part's height (no more than WIDE of its width) with its middle on the open part's middle: twice to four
  // times its silhouette drawn and the camera moved nearer or further and the aim across until it does. seed: a fit
  // from a bearing near by, to start from (then one or two rounds do).
  function fitAt(h, az, el, fr, now, seed) {
    const fx = (fr.x0 + fr.x1) / 2, fy = (fr.y0 + fr.y1) / 2, fw = fr.x1 - fr.x0, fh = fr.y1 - fr.y0, { fov } = lensFor(h);
    const ht = h.h || (h.building ? 2 : 0.8), R = Math.max(0.3, Math.hypot(h.R || h.r, ht / 2)), fill = h.anchor && h.anchor.fill || (h.building ? FILL.building : FILL.unit);
    let c = seed ? seed.c.clone() : V3(h.x, h.y + (h.lift || 0) + ht * 0.5, h.z), d = seed ? seed.d : R / Math.tan(fov * Math.PI / 360) / (fill * fh) * 1.1;
    const dir = V3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    let p = c.clone().addScaledVector(dir, d), t = aim(p, c, fov, fy), miss = !(h.inst && rigs.kinds.get('m:' + h.id) && rigs.kinds.get('m:' + h.id).main.length);
    if (!miss) {
      let over = 0;
      for (let it = 0; it < 4; it++) {
        camAt(sil.cam, p, t, fov, fx); const b = silhouette(h, sil.cam, [h.yaw], now); if (!b) { miss = true; break; }
        if (b.over) { d *= 2.2; p = c.clone().addScaledVector(dir, d); t = aim(p, c, fov, fy); it--; if (++over > 4) break; continue; }
        // (cut off by the picture's edge, its measure is short of what it covers: further off, and measured again)
        if (Math.min(b.ox0, b.oy0) < 0.003 || Math.max(b.ox1, b.oy1) > 0.997) { d *= 1.6; p = c.clone().addScaledVector(dir, d); t = aim(p, c, fov, fy); it--; if (++over > 6) break; continue; }
        const Hd = 2 * d * Math.tan(fov * Math.PI / 360), Wd = Hd * sil.cam.aspect, fwd = c.clone().sub(p).normalize(), right = new THREE.Vector3().crossVectors(fwd, UP).normalize(), up = new THREE.Vector3().crossVectors(right, fwd);
        if (h.air) { const bf = BOB / Hd; b.y0 -= bf; b.y1 += bf; b.oy0 = Math.min(b.oy0, b.y0); b.oy1 = Math.max(b.oy1, b.y1); }
        // (the rest poses fill `fill` of the open part's height, WIDE of its width at most, their middle on the open part's
        // middle; the action's reach, a lunge or a wingbeat, stays inside the open part about that middle: if it would
        // not, the subject is taken smaller rather than pushed off the middle)
        const mx = b.mx, my = b.my, bw = b.x1 - b.x0, bh = b.y1 - b.y0;
        const kRest = Math.max(bh / (fill * fh), bw / (WIDE * fw)), kAct = Math.max(Math.max(mx - b.ox0, b.ox1 - mx) / (0.46 * fw), Math.max(my - b.oy0, b.oy1 - my) / (0.47 * fh));
        // (an action that reaches so far that, kept in the picture, it would take the kind a ninth smaller than its rest
        // poses (the new Veilblade's leap, the Boar's charge) is not played in the Codex: the kind is the subject, taken
        // at its size, and its action is seen in play; measured, so a changed model decides for itself)
        // (a sixth until the open part narrowed between the list and the card: the Rifleman and the Rocketeer came out filling
        // 0.52 of its height instead of 0.68)
        if (!h.air && !h.noAct && kAct > kRest * 1.12) { h.noAct = true; it--; continue; }
        // (across, the reach is kept to 0.46 of the open part's width either side of its middle, not 0.485: with the list
        // and the card on either side the part is narrow, and the last few per cent were measured under a panel, the Wolf's
        // 0.04, the Dragon's and the Glimmerwing's)
        // (the idle's reach, rx: kept in the open part, across always (beyond it is the panel: a Dire Wolf's tail swept
        // under it in a narrow window), up and down taking the kind no more than a seventh smaller)
        const kIdle = Math.max(Math.max(mx - b.rx0, b.rx1 - mx) / (0.46 * fw), Math.min(kRest * 1.15, Math.max(my - b.ry0, b.ry1 - my) / (0.47 * fh)));
        const k = Math.max(kRest, kAct, kIdle);
        c.addScaledVector(right, (mx - fx) * Wd).addScaledVector(up, (fy - my) * Hd);
        if (Math.abs(k - 1) < 0.04 && Math.abs(mx - fx) < 0.01 && Math.abs(my - fy) < 0.01) break;
        d *= k; p = c.clone().addScaledVector(dir, d); t = aim(p, c, fov, fy);
      }
    }
    return { c, d, miss };
  }
  function frame(id, now = 0) {
    const h = homes[id]; if (!h) return null;
    if (h.view) return h.view;
    const fr = freeRect(), fx = (fr.x0 + fr.x1) / 2, fy = (fr.y0 + fr.y1) / 2, { fov } = lensFor(h), { az, el } = bearing(h);
    // (a unit turns three-quarters to the camera's first bearing; a building stands as it was built)
    // (a long-bodied kind, a Wolf, a Boar, a tank, turned further, about sixty degrees: at thirty it came almost head-on,
    // a long animal foreshortened to a big head on a stub of a body, not the beast the game shows from above and aside
    // (owner's note 185))
    if (!h.building && !h.live) h.yaw = az - (TURN[h.id] ?? (h.long ? 1.05 : 0.55));
    h.tries = h.tries || 0;
    // (its batches made now if they are not yet, so it is measured and framed in one go, not framed twice)
    if (h.inst && !h.shared) rigs.need0('m:' + id);
    // (a new open part of the view, or the first fit: the orbit's fits start again)
    const rk = [fr.x0, fr.y0, fr.x1, fr.y1].map((v) => v.toFixed(3)).join(',');
    if (!h.fits || h.fits.rk !== rk || h.try) h.fits = { rk, m: new Map() };
    const f = fitAt(h, az, el, fr, now, null);
    if (!f.miss && !h.try) h.fits.m.set('0|0', f);
    // (fitted once it has been measured; a kind whose frames had not come yet is tried again, a few times)
    h.fitRect = fr; if (h.inst && ready(id) && (!f.miss || ++h.tries > 20)) { if (!h.fitted) h.fitT = performance.now(); h.fitted = true; }
    const dir = V3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)), p = f.c.clone().addScaledVector(dir, f.d), t = aim(p, f.c, fov, fy);
    return { p: { x: p.x, y: p.y, z: p.z }, t: { x: t.x, y: t.y, z: t.z }, fov, fx };
  }

  // ---------------------------------------------------------------- turning the view round the kind (owner's note 50)
  // The player drags (or uses the arrow keys) to turn the camera round the kind on show: a whole circle of bearings, and
  // the eye from a little under its first height to about 57 degrees over the ground; let go, it runs on and slows, then
  // sways slowly about where it was left; a double-click takes it back. At every bearing the kind is framed as it is
  // from its first one (fitAt: centred in the open part, filling the same share of it), from a table of fits made round
  // it (AZN bearings at three heights, one a frame, the nearest first) and blended between, so turning never pops the
  // zoom; what comes between is left out as at the first bearing (keepClear, every frame); the key and rim lights and
  // the backdrop turn with the camera (codexstage.js). Where the scenery that never fades (the town's walls, the hills,
  // rock) would hide the kind, the turn stops short: a kind with an arc in layout.js ANCHORS turns only through it,
  // measured by dev/codexstage.js --arcs (at least 0.9 of it seen at every bearing of it, from the lowest eye and the
  // highest), and meets a soft stop at its ends: the last few degrees go more and more slowly, the drag pulls on past
  // the end like a rubber band and springs back when let go, and the view never passes the end. A kind with no arc
  // turns the whole circle.
  const AZN = 16, EL_TOP = 1.0, RUB = 0.09, ORB = { daz: 0, del: 0, vaz: 0, vel: 0, held: false, idle: 0, id: null, still: false, sm: null, unbound: false, g: null, moved: -9 };
  const arcOf = (h) => { const a = !ORB.unbound && h.anchor && h.anchor.arc; return a && a[1] - a[0] < TAU - 0.05 ? a : null; };
  // (near an end, the way it gives: the last RUB of the arc taken more and more slowly, the end never passed however far
  // it is dragged, since a wall or a slope may stand just past it: the Gatling Tower's lane wall is 15 degrees on)
  const soft = (v, lo, hi) => (v > hi - RUB ? hi - RUB * Math.exp(-(v - hi + RUB) / RUB) : v < lo + RUB ? lo + RUB * Math.exp(-(lo + RUB - v) / RUB) : v);
  const elsOf = (e0) => [e0, (e0 + EL_TOP) / 2, EL_TOP];
  const TAU = Math.PI * 2;
  function fitKey(h, ai, ei, fr, now) {
    const m = h.fits.m, key = ai + '|' + ei; if (m.has(key)) return m.get(key);
    const b = bearing(h), az = b.az + ai * TAU / AZN, el = elsOf(b.el)[ei];
    // (the seed: the nearest fit made, along the circle or up)
    let seed = null, best = 1e9; for (const [k, f] of m) { const [a, e] = k.split('|').map(Number), da = Math.min(Math.abs(a - ai), AZN - Math.abs(a - ai)) + Math.abs(e - ei) * 2; if (da < best) { best = da; seed = f; } }
    const f = fitAt(h, az, el, fr, now, seed); if (f.miss) return null; m.set(key, f); return f;
  }
  // the fit at (az, el): blended between the four fits round it; those not made yet: one made now (the nearest), the
  // others stood in for by the nearest made
  function fitBlend(h, az, el, fr, now, all) {
    const b = bearing(h), els = elsOf(b.el), u = ((az - b.az) / TAU * AZN % AZN + AZN) % AZN, a0 = Math.floor(u) % AZN, a1 = (a0 + 1) % AZN, fa = u - Math.floor(u);
    const ev = Math.max(els[0], Math.min(EL_TOP, el)), e0 = ev >= els[1] ? 1 : 0, e1 = e0 + 1, fe = Math.max(0, Math.min(1, (ev - els[e0]) / (els[e1] - els[e0])));
    const want = [[a0, e0, (1 - fa) * (1 - fe)], [a1, e0, fa * (1 - fe)], [a0, e1, (1 - fa) * fe], [a1, e1, fa * fe]].sort((x, y) => y[2] - x[2]);
    let made = 0; const m = h.fits.m, c = V3(0, 0, 0); let d = 0, wsum = 0;
    for (const [ai, ei, w] of want) {
      let f = m.get(ai + '|' + ei);
      if (!f && w > 1e-4 && (all || made < 1)) { f = fitKey(h, ai, ei, fr, now); made++; }
      if (!f) { let best = 1e9; for (const [k, g] of m) { const [x, y] = k.split('|').map(Number), da = Math.min(Math.abs(x - ai), AZN - Math.abs(x - ai)) + Math.abs(y - ei) * 2; if (da < best) { best = da; f = g; } } }
      if (!f) continue; c.addScaledVector(f.c, w); d += f.d * w; wsum += w;
    }
    if (!wsum) return null; c.divideScalar(wsum); d /= wsum;
    // (and one more of the table made in the background while there is time: round the circle at the first height
    // first, nearest the bearing now)
    if (!made && !all) for (let n = 1; n < AZN; n++) { const ai = (a0 + (n % 2 ? (n + 1) / 2 : AZN - n / 2)) % AZN; if (!m.has(ai + '|0')) { fitKey(h, ai, 0, fr, now); break; } }
    return { c, d };
  }
  const orbit = {
    // a drag by (dx, dy) of the window's height (turn right, eye up); dt the time it took
    drag(dx, dy, dt) { const k = 3.2; ORB.daz -= dx * k; ORB.del += dy * k * 0.6; if (dt > 0) { ORB.vaz = ORB.vaz * 0.5 + (-dx * k / dt) * 0.5; ORB.vel = ORB.vel * 0.5 + (dy * k * 0.6 / dt) * 0.5; } ORB.idle = 0; },
    grab() { ORB.held = true; ORB.vaz = ORB.vel = 0; ORB.idle = 0; },
    release() { ORB.held = false; ORB.idle = 0; },
    // a push from the keys: a turn per second
    push(vaz, vel) { ORB.vaz = vaz; ORB.vel = vel; ORB.idle = 0; },
    reset() { ORB.home = true; ORB.vaz = ORB.vel = 0; ORB.idle = 0; },
    // (the dev tool: a bearing at once, no sway, every fit round it made now)
    set(daz, del) { ORB.daz = daz; ORB.del = del; ORB.vaz = ORB.vel = 0; ORB.still = true; ORB.sm = null; ORB.home = false; },
    free() { ORB.still = false; },
    // (the dev tool measuring the arcs: every bearing, arcs or not)
    unbound(b) { ORB.unbound = !!b; },
    arcOf: (id) => (homes[id] ? arcOf(homes[id]) : null),
    // (for the interface's gauge: the arc, where the view is in it, and whether it is being turned now: muster.js
    // orbitStop sets it each frame)
    get gauge() { return ORB.g; },
    get state() { return { daz: ORB.daz, del: ORB.del, held: ORB.held }; },
  };
  // the camera's stop for the kind on show this frame: { p, t, fov, fx }, or null
  function orbitStop(sel, now, dt, reduced) {
    const id = shownId(), h = id && sel === shown && homes[id]; if (!h || h.view || !h.fitted || !h.fits || !h.fits.m.size) return null;
    if (ORB.id !== id) { ORB.id = id; ORB.daz = ORB.del = ORB.vaz = ORB.vel = 0; ORB.idle = 0; ORB.sm = null; ORB.home = false; }
    const fr = freeRect(), fy = (fr.y0 + fr.y1) / 2, { fov } = lensFor(h), b = bearing(h), arc = arcOf(h), elMin = Math.max(0.06, b.el - 0.1);
    dt = Math.min(dt || 0, 0.1);
    if (!ORB.held && !ORB.still) {
      if (ORB.home) { ORB.daz += (Math.atan2(Math.sin(-ORB.daz), Math.cos(-ORB.daz))) * Math.min(1, dt * 4); ORB.del -= ORB.del * Math.min(1, dt * 4); if (Math.abs(ORB.daz) + Math.abs(ORB.del) < 0.002) { ORB.daz = ORB.del = 0; ORB.home = false; } }
      // (let go: it runs on and slows; with reduced motion it stops where it was let go)
      if (reduced) ORB.vaz = ORB.vel = 0;
      ORB.daz += ORB.vaz * dt; ORB.del += ORB.vel * dt; const k = Math.exp(-dt * 3.2); ORB.vaz *= k; ORB.vel *= k;
      // (soft stops: past the end of an arc or the eye's range it is drawn back; running on into an end, it eases to a
      // stop there rather than striking it)
      const lo = arc ? arc[0] : -Infinity, hi = arc ? arc[1] : Infinity;
      if (arc && ORB.vaz) { const room = ORB.vaz > 0 ? hi - ORB.daz : ORB.daz - lo; if (room < 0.35) ORB.vaz *= Math.max(0, room) / 0.35; }
      if (ORB.daz < lo) { ORB.daz += (lo - ORB.daz) * Math.min(1, dt * 6); ORB.vaz = Math.max(0, ORB.vaz); }
      if (ORB.daz > hi) { ORB.daz += (hi - ORB.daz) * Math.min(1, dt * 6); ORB.vaz = Math.min(0, ORB.vaz); }
      const el = b.el + ORB.del; if (el < elMin) { ORB.del += (elMin - el) * Math.min(1, dt * 6); ORB.vel = Math.max(0, ORB.vel); } if (el > EL_TOP) { ORB.del += (EL_TOP - el) * Math.min(1, dt * 6); ORB.vel = Math.min(0, ORB.vel); }
      ORB.idle += dt;
    } else if (arc) ORB.daz = Math.max(arc[0] - RUB * 4, Math.min(arc[1] + RUB * 4, ORB.daz));
    if (ORB.held) ORB.del = Math.max(elMin - b.el - 0.08, Math.min(EL_TOP - b.el + 0.08, ORB.del));
    // (the slow sway once it has been left alone a moment: a little either way about where it was left, eased in;
    // none with reduced motion, nor in an arc's narrow end)
    const swayK = ORB.still || reduced ? 0 : Math.min(1, Math.max(0, ORB.idle - 1.5) / 3), sway = Math.sin(now * TAU / 26) * 0.22 * swayK;
    // (the sway kept inside the arc too, eased the same way)
    let daz = ORB.daz + sway; if (arc) daz = soft(daz, arc[0], arc[1]);
    let az = b.az + daz, el = Math.max(elMin, Math.min(EL_TOP, b.el + ORB.del));
    // (never in the ground: where the slope or a bank comes up behind, the eye is raised, and framed from there; the
    // ground is taken round the eye too, so the lens's near corners never dip into a slope beside it)
    const dirOf = (e) => V3(Math.sin(az) * Math.cos(e), Math.sin(e), Math.cos(az) * Math.cos(e));
    const clearOf = (q) => q.y >= Math.max(H(q.x, q.z), H(q.x + 0.5, q.z), H(q.x - 0.5, q.z), H(q.x, q.z + 0.5), H(q.x, q.z - 0.5)) + 0.4;
    let f = fitBlend(h, az, el, fr, now, ORB.still); if (!f) return null;
    for (let n = 0; n < 14; n++) { if (clearOf(f.c.clone().addScaledVector(dirOf(el), f.d))) break; el += 0.06; f = fitBlend(h, az, el, fr, now, ORB.still) || f; }
    // (smoothed: a fit that comes in later than the bearing it stands for eases in, never pops)
    if (!ORB.sm || ORB.still) ORB.sm = { c: f.c.clone(), d: f.d, el };
    else { const k = 1 - Math.exp(-(dt || 0.016) * 10); ORB.sm.c.lerp(f.c, k); ORB.sm.d += (f.d - ORB.sm.d) * k; ORB.sm.el += (el - ORB.sm.el) * k; }
    const p = ORB.sm.c.clone().addScaledVector(dirOf(ORB.sm.el), ORB.sm.d);
    // (and the eased eye checked again: lagging behind a raise it could still be in the slope for a frame or two)
    { const g = Math.max(H(p.x, p.z), H(p.x + 0.5, p.z), H(p.x - 0.5, p.z), H(p.x, p.z + 0.5), H(p.x, p.z - 0.5)) + 0.4; if (p.y < g) p.y = g; }
    const t = aim(p, ORB.sm.c, fov, fy);
    // (the interface's gauge: the arc and where in it the view is; turning: held, running on, or springing back)
    const moving = ORB.held || Math.abs(ORB.vaz) > 0.02 || (arc && (ORB.daz < arc[0] - 1e-3 || ORB.daz > arc[1] + 1e-3));
    if (moving && !ORB.still) ORB.moved = now;
    ORB.g = { arc: arc ? [arc[0], arc[1]] : null, at: daz, active: now - ORB.moved < 1.4 };
    return { p, t, fov, fx: (fr.x0 + fr.x1) / 2 };
  }

  // ---------------------------------------------------------------- on show
  // In the Codex only the kind on show stands in its place. show(sel, now, camera), every frame: sel is a kind's id (or
  // 'b:' and a building's), or null for none. While a kind is on show it stands at its three-quarter turn to its first
  // bearing, plays its attack now and then, and whatever of the scene comes between the camera and it is left out: figures
  // (rigs.js, inst.cx), trees and ferns (forest.js keepClear), the wood's mist (watchers.js keepClear).
  let shown = null, cone = null;
  const FADER = makeFader(); let faded = 0;
  const shownId = () => (shown && shown.startsWith('b:') ? shown.slice(2) : shown);
  const ACT = ['attack', 'cast', 'fire', 'shoot', 'work'];
  // (the Marksman shown kneeling on his aim, as he fights, rather than in his idle, which brings the rifle up to scan
  // and swings it wide once in sixteen seconds: framed to keep that in, he was a speck in a narrow window)
  const SHOW_CLIP = { duskowl: 'idle', roc: 'idle', sniper: 'ready' };
  // (a kind turned other than three-quarters to the camera: the Rifleman's idle has him bring his rifle up across his
  // body to look it over, and turned three-quarters that swing reached across the narrow open part between the list and
  // the card, so he was framed to half its height (0.49) to keep it clear of them; turned a little the other way the
  // swing goes towards the camera and he fills 0.66. The Veilblade's cape flares out across the same way: turned
  // further, side-on, it flares towards the camera and she fills 0.63-0.70 instead of 0.49)
  const TURN = { rifleman: -0.3, veilblade: 1.05 };
  // (the Stinger Swarm's and the Roc's attacks are dives, which on the stage went through the deck, and framed to stay in
  // the picture they made the bird a speck: they only fly)
  // (the Dragon's breath sweeps its whole body forward and down: framed to keep that in, the Dragon was a speck)
  const NO_ACT = new Set(['swarm', 'roc', 'dragon']);
  function show(sel, now = 0, camera = null) {
    if (sel !== shown) { shown = sel; const k = shownId();
      for (const h of Object.values(homes)) if (h.own && h.inst) { h.inst.hidden = h.id !== k; if (h.shared) continue; if (h.id === k) rigs.need0('m:' + h.id); else rigs.drop0('m:' + h.id); }
      // (the set piece standing on the kind's place, the Town Hall on the square, the airship shed on the airfield, is
      // put away while the kind is shown there, and back when it is not: city.js pieces, layout.js ANCHORS piece)
      const pcs = (ctx.city && ctx.city.pieces) || {}, own = k && homes[k] && homes[k].own && homes[k].anchor && homes[k].anchor.piece;
      for (const [id, inst] of Object.entries(pcs)) if (inst) inst.hidden = id === own;
      if (!k) { clearCone(); if (stages.key) stages.key(null); } }
    const h = shown && homes[shownId()]; if (!h || !h.inst || !camera) { fadeBack(now); return; }
    // the sway, and an action every eleven seconds (a flyer keeps its flying clip between)
    const K = rigs.kinds.get('m:' + h.id); if (!h.live) h.inst.yaw = h.yaw + Math.sin(now * 2 * Math.PI / 22) * swayOf(h);
    if (K && h.world && !h.live) { const C = K.kind.clips, act = !h.building && !NO_ACT.has(h.id) && !h.noAct && ACT.find((a) => C[a]), cyc = (now % 11), dur = act ? C[act].dur : 0;
      if (act && cyc > 6 && cyc < 6 + Math.min(3.2, dur * Math.max(1, Math.round(1.6 / dur)))) { h.inst.clip = act; h.inst.phase = ((cyc - 6) / dur) % 1; } else { h.inst.clip = h.clip0; h.inst.phase = null; }
      // (the dev tools' hold: one clip at one phase, to look at a pose close up)
      if (h.hold) { h.inst.clip = C[h.hold[0]] ? h.hold[0] : h.clip0; h.inst.phase = h.hold[1]; } }
    // (a flyer bobs a little on the air; the Concord's turntable turns with its subject)
    if (h.air) h.inst.y = h.y + (h.lift || 0) + Math.sin(now * 0.9) * 0.07;
    if (stages.key) stages.key(h.world ? h : null, Math.max(h.h || 1, (h.R || 0.5) * 2), ctx.look && ctx.look(), camera, (U[h.id] || B[h.id]).faction);
    // (framed again when the subject is first drawn, so its silhouette can be measured; a change of the open part of the
    // view comes from the interface as an event, main.js)
    if (!h.fitted && ready(h.id) && ctx.reframe) ctx.reframe();
    // (and once more a second after it first was, its fits made again: a kind just loaded is not yet drawn as it will be
    // in its first frames, and a Roc measured then was framed a third too close)
    else if (h.fitted && !h.settled && performance.now() - h.fitT > 1000 && ctx.reframe) { h.settled = true; h.fits = null; h.fitted = false; ctx.reframe(); }
    keepClear(h, camera, now);
  }
  // the line of sight: a cone from the camera to the subject's sphere (and a little past it), everything else of the
  // rigs whose sphere meets it is left out (cx), and the forest and the mist are told
  const _c = V3(0, 0, 0), _q = V3(0, 0, 0);
  function keepClear(h, camera, now) {
    const K = rigs.kinds.get('m:' + h.id); if (!K) return;
    const ds = K.kind.drawScale || 1, Bd = K.kind.bound, Rs = Bd.sphere.r * ds * 1.1 + 0.2;
    _c.set(h.inst.x, h.inst.y + Bd.sphere.y * ds, h.inst.z);
    const p = camera.position, ax = _c.clone().sub(p), L = ax.length(); ax.divideScalar(L);
    cone = { p: p.clone(), c: _c.clone(), r: Rs, L };
    FADER.begin(); const fnow = now; faded = 0;
    for (const a of rigs.list) {
      if (a === h.inst) { a.cx = false; a.fade = null; continue; }
      const Ka = rigs.kinds.get(a.key); if (!Ka) continue;
      const ba = Ka.kind.bound, da = Ka.kind.drawScale || 1, ra = ba.sphere.r * da;
      _q.set(a.x, a.y + ba.sphere.y * da, a.z).sub(p); const u = _q.dot(ax);
      // (in front of the subject, or close behind it: a figure just behind would stand out of its silhouette)
      // (faded out and back in over a quarter of a second, not popped, as the view turns: fade.js)
      let out = false;
      if (!(u < -ra || u > L + Rs * 2 + ra)) { const off = _q.addScaledVector(ax, -u).length(), rc = Rs * Math.max(0, Math.min(1, u / L)) + 0.25;
        out = off < rc + ra || (a.key === h.inst.key && Math.hypot(a.x - h.inst.x, a.z - h.inst.z) < Rs * 3 + ra); }
      if (out || a.fade != null) { a.fade = FADER.step(a, out, fnow); if (a.fade >= 1) a.fade = null; else faded++; }
    }
    FADER.end();
    if (ctx.trees && ctx.trees.keepClear) ctx.trees.keepClear(cone);
    // (the wood's mist is cleared on the way and for a while behind the kind too, wider: a bank of it just behind was the
    // pale wash the Court's kinds melted into; what is further off and low on the ground stays)
    if (ctx.watchers && ctx.watchers.keepClear) { const far = Rs * 4 + 3; ctx.watchers.keepClear({ p: cone.p, c: _c.clone().addScaledVector(ax, far), r: Rs * 1.6 + 0.6, L: L + far }); }
  }
  // (what was faded out comes back over the same quarter of a second)
  function fadeBack(fnow) { if (!faded) return; faded = 0; for (const a of rigs.list) if (a.fade != null) { a.fade = FADER.step(a, false, fnow); if (a.fade >= 1) a.fade = null; else faded++; } }
  function clearCone() { cone = null; for (const a of rigs.list) a.cx = false; if (ctx.trees && ctx.trees.keepClear) ctx.trees.keepClear(null); if (ctx.watchers && ctx.watchers.keepClear) ctx.watchers.keepClear(null); }

  // ---------------------------------------------------------------- the Codex's check (dev/codexstage.js)
  // Of the kind on show, as the window shows it now: how much of its silhouette is seen (not hidden by anything of the
  // scene nor under the interface), where its middle is against the open part's and how much of its height it fills,
  // and how bright it is, and whether it is in its action (act: a lunge or a dive, which only has to stay in the picture,
  // not in its middle). The scene drawn without the subject, then the subject alone over that picture's depth: what of it
  // comes through is the subject seen; its silhouette alone is drawn as frame() draws it. (Its solid pixels only count
  // for what is seen: an edge's or a rope's half-covered pixels are half the scene's, hidden or not.)
  function measure(camera, now) {
    const h = shown && homes[shownId()]; if (!h || !h.inst) return { err: 'nothing on show' };
    const r = ctx.renderer, scene = ctx.scene, W = Math.round(r.domElement.width / 2), Hh = Math.round(r.domElement.height / 2);
    const rt = asScene(new THREE.WebGLRenderTarget(W, Hh, { samples: 0 })), Vz = new Uint8Array(W * Hh * 4), S = new Uint8Array(W * Hh * 4), Sep = new Uint8Array(W * Hh * 4);
    const prevRT = r.getRenderTarget(), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
    const shot = (buf) => { rigs.update(now, camera, camera.position, 30); r.setRenderTarget(rt); r.clear(); r.render(scene, camera); r.readRenderTargetPixels(rt, 0, 0, W, Hh, buf); };
    try {
      // (the glows, sparks and fireflies left out of both: a lamp's glow over the subject is the same in both pictures)
      const pts = []; scene.traverse((o) => { if (o.isPoints && o.visible) pts.push(o); }); pts.forEach((o) => { o.visible = false; });
      // (how it stands out from the picture as shown; then the scene without it, the backdrop and the glows, kept in the
      // target for its depth)
      shot(Sep); if (stages.backdrop) stages.backdrop(false); h.inst.hidden = true; shot(Vz); h.inst.hidden = false; pts.forEach((o) => { o.visible = true; });
      const hid = rigs.list.map((a) => a.hidden), au = r.shadowMap.autoUpdate, ac = r.autoClear, unsolo = solo(scene);
      rigs.list.forEach((a) => { a.hidden = a !== h.inst; });
      // (its silhouette above the ground only: a building's footing sunk into a slope is under the ground from the uphill
      // side, which is not something in front of it)
      const uncut = cutOn(h, camera);
      r.shadowMap.autoUpdate = false; r.setClearColor(0, 0);
      try {
        // What is seen of it, by depth: the kind alone drawn over the depth the scene without it left, its colour cleared:
        // what of it comes through is in front of everything of the scene. (Not by the scene's colour with it and without
        // it: a dark part before something as dark, or seen through its own glass, the Airship Dock's vault, changed no
        // pixel and was taken for hidden.)
        rigs.update(now, camera, camera.position, 30); r.setRenderTarget(rt); r.clear(true, false, false); r.autoClear = false; r.render(scene, camera); r.autoClear = ac; r.readRenderTargetPixels(rt, 0, 0, W, Hh, Vz);
        shot(S);
      } finally { r.autoClear = ac; uncut(); }
      unsolo(); rigs.list.forEach((a, i) => { a.hidden = hid[i]; }); r.shadowMap.autoUpdate = au;
    } finally { r.setRenderTarget(prevRT); r.setClearColor(cc, ca); rt.dispose(); rigs.update(now, camera, camera.position, 30); }
    const fr = freeRect(); let n = 0, ns = 0, seen = 0, lum = 0, bx0 = 1, by0 = 1, bx1 = 0, by1 = 0;
    for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) { const o = (j * W + i) * 4; if (S[o + 3] <= 8) continue; const solid = S[o + 3] > 240;
      n++; if (solid) ns++; const x = (i + 0.5) / W, y = 1 - (j + 0.5) / Hh; bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y);
      if (solid && Vz[o + 3] > 240 && x >= fr.x0 && x <= fr.x1 && y >= fr.y0 && y <= fr.y1) { seen++; lum += 0.3 * Sep[o] + 0.59 * Sep[o + 1] + 0.11 * Sep[o + 2]; } }
    if (!n) return { err: 'no silhouette', id: h.id };
    // how plainly the subject stands out from what is round it (sep): along its outline, each of its edge pixels against
    // the scene's pixel a few pixels further out, the difference in lightness and in colour, averaged (0 the same, 1 black
    // against white)
    const D = Math.max(2, Math.round(W / 320)), Lm = (b, o) => 0.3 * b[o] + 0.59 * b[o + 1] + 0.11 * b[o + 2];
    let ne = 0, sl = 0, sc = 0;
    for (let j = D; j < Hh - D; j++) for (let i = D; i < W - D; i++) { const o = (j * W + i) * 4; if (S[o + 3] <= 240) continue;
      const x = (i + 0.5) / W, y = 1 - (j + 0.5) / Hh; if (x < fr.x0 || x > fr.x1 || y < fr.y0 || y > fr.y1) continue;
      for (const [di, dj] of [[D, 0], [-D, 0], [0, D], [0, -D]]) { const q = ((j + dj) * W + i + di) * 4; if (S[q + 3] > 8) continue;
        const li = Lm(Sep, o), lo = Lm(Sep, q); ne++; sl += Math.abs(li - lo);
        const ci = [Sep[o] - li, Sep[o + 1] - li, Sep[o + 2] - li], co = [Sep[q] - lo, Sep[q + 1] - lo, Sep[q + 2] - lo]; sc += Math.hypot(ci[0] - co[0], ci[1] - co[1], ci[2] - co[2]); break; } }
    const sep = ne ? (sl / ne + 0.5 * sc / ne) / 255 : 0;
    const fw = fr.x1 - fr.x0, fh = fr.y1 - fr.y0;
    return { id: h.id, sep, vis: seen / Math.max(1, ns), dx: ((bx0 + bx1) / 2 - (fr.x0 + fr.x1) / 2) / fw, dy: ((by0 + by1) / 2 - (fr.y0 + fr.y1) / 2) / fh, fill: (by1 - by0) / fh, wide: (bx1 - bx0) / fw, lum: seen ? lum / seen : 0, px: n, free: fr, box: [bx0, by0, bx1, by1], act: h.inst.clip !== h.clip0 };
  }
  // ---------------------------------------------------------------- choosing each kind's bearing (dev/codexstage.js --search)
  // A fan of bearings round the kind's default and two heights of the eye: each framed as the Codex would, the scene
  // drawn as the Codex would show it (what comes between left out), and scored: how much of the kind is seen, then how
  // plainly it stands out (sep), a little against straying far from the default. The best goes into layout.js ANCHORS (az, el).
  const evalCam = new THREE.PerspectiveCamera();
  function search(id, now = 0) {
    const h = homes[id]; if (!h || !ready(id)) return null;
    const prev = shown; show(B[id] ? 'b:' + id : id, now, null);
    h.try = null; h.noAnchor = true; const b0 = bearing(h); h.noAnchor = false;
    const out = [];
    try {
      for (const [k, de] of [[0, 0], [0, 0.2], [1, 0], [-1, 0], [2, 0], [-2, 0], [3, 0], [-3, 0], [5, 0], [-5, 0], [7, 0]]) {
        const az = b0.az + k * 0.45, el = b0.el + de; h.try = { az, el }; h.fitted = false;
        const f = frame(id, now); if (!f) continue;
        if (f.p.y < H(f.p.x, f.p.z) + 0.35) { out.push({ az, el, k, under: true, score: -9 }); continue; }
        camAt(evalCam, V3(f.p.x, f.p.y, f.p.z), V3(f.t.x, f.t.y, f.t.z), f.fov, f.fx);
        keepClear(h, evalCam); if (stages.key) stages.key(h, Math.max(h.h || 1, (h.R || 0.5) * 2), ctx.look && ctx.look(), evalCam, (U[id] || B[id]).faction);
        if (ctx.trees && ctx.trees.update) ctx.trees.update(evalCam, V3(f.t.x, f.t.y, f.t.z), now);
        const m = measure(evalCam, now); if (m.err) continue;
        const score = (m.vis >= 0.985 ? 1 : m.vis - 0.4) + Math.min(0.35, m.sep) * 1.5 - 0.02 * Math.abs(k) - de * 0.05;
        out.push({ az: +az.toFixed(3), el: +el.toFixed(2), k, vis: +m.vis.toFixed(3), sep: +m.sep.toFixed(3), fill: +m.fill.toFixed(2), score: +score.toFixed(3) });
      }
    } finally { h.try = null; h.fitted = false; show(prev, now, null); }
    out.sort((a, b) => b.score - a.score);
    return out;
  }
  const ready = (id) => { const h = homes[id]; return !!(h && h.inst && rigs.kinds.get('m:' + id) && rigs.kinds.get('m:' + id).main.length); };
  return { homes, frame, ensure, start, show, measure, search, ready, freeRect, orbit, orbitStop, bearingOf: (id) => bearing(homes[id]), get cone() { return cone; } };
}

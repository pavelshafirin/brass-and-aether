// The Codex's muster. Every unit and building of the two factions is shown on its side's Codex stage: the Concord's
// proving yard on the ridge, the Court's moon dais in its glade (layout.js STAGES, codexstage.js), places kept clear by
// construction for this one use. The kind on show stands there alone, turned three-quarters to the camera, swaying
// slowly on its spot and now and then playing its attack; a flyer hovers. The camera is fitted to what the model
// really covers on the screen (a silhouette of it drawn small, not its data's size), so a Sprig fills the open part of
// the view as a Landship does, centred in the part the interface leaves open (freeRect). Anything of the scene that
// still comes between, a figure walking past or a tree, is left out while the Codex looks. The Syndicate's kinds (not
// in the Codex any more) keep their old homes in the sidings. Models come from cast.js; a stand-in is marked so.
import * as THREE from 'three';
import { standIn } from '../../view3d/actors.js';
import { rigSource, UNFINISHED, unitScale } from './cast.js';
import { SITE, RAIL, STAGES } from './layout.js';
import { makeStages } from './codexstage.js';

const TEAMS = { concord: 0x3a5a8c, court: 0x5e3a58, syndicate: 0x5a3a7a, neutral: 0x8a8070 };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), UP = V3(0, 1, 0);

export function makeMuster(ctx, rigs, data) {
  const H = ctx.heightAt, homes = {}, U = data.units, B = data.buildings;
  const stages = makeStages(ctx);
  const home = (id, x, z, yaw, where, o = {}) => { homes[id] = Object.assign({ id, x, z, yaw, where, building: !!B[id] }, o); };
  // ---- the two factions' kinds: each on its side's Codex stage (layout.js STAGES, codexstage.js), a place kept clear
  // by construction for exactly this, where the camera can stand off as far as the biggest of them needs and nothing
  // grows, stands or flies between it and the subject. (Met in their homes about the scene, the Codex too often looked
  // at a tree, a lamp post or a tent: owner's note of 26 Dec.) The subject is turned three-quarters to the camera.
  for (const id of [...Object.keys(U), ...Object.keys(B)]) { const d = U[id] || B[id], st = STAGES[d.faction]; if (!st) continue;
    // (a flyer more side-on: its wings then run away from the lens and it is not all span and no height)
    home(id, st.x, st.z, st.az - (B[id] ? 0.62 : (d.tags || []).includes('air') && id !== 'dragon' ? 1.15 : 0.55), st.where, { stage: d.faction }); }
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
    // (on a stage: its floor, which codexstage.js lays level; a flyer hovers a little over it, lift)
    h.y = h.stage ? STAGES[h.stage].y : H(h.x, h.z);
    // (a pressure mine is modelled half buried: on a stage's boards it is set on them, not in them)
    if (h.id === 'mine' && h.stage) h.y += 0.07;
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
      h.inst = rigs.add('m:' + h.id, { x: h.x, y: h.y + (h.lift || 0), z: h.z, yaw: h.yaw, team: h.team, clip, hidden: h.id !== shownId() }); h.own = true; h.clip0 = clip;
      if (!h.inst.hidden && !h.shared) rigs.need0('m:' + h.id);
      const sc = K.kind.drawScale || 1, mt = K.kind.meta || {}; h.h = (K.kind.bound.height > 0.05 ? K.kind.bound.height : mt.height || 1) * sc; h.R = K.kind.bound.radius * sc;
      h.fitted = false;
    }).catch((e) => { console.warn('muster: ' + h.id + ' failed', e); });
    if (!h.stage) queue.push(h.job);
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
  // (the silhouettes are drawn with the rigs alone, no lights: only their coverage is read, and with the lights in a
  // picture where nothing lit is drawn the whole target came back covered, a driver's quirk seen in headless Firefox)
  function silhouette(h, cam, yaws, now) {
    const r = ctx.renderer, scene = ctx.scene, W = r.domElement.width, Hh = r.domElement.height, sh = Math.max(32, Math.round(SW * Hh / W));
    if (!sil.rt || sil.rt.height !== sh) { if (sil.rt) sil.rt.dispose(); sil.rt = new THREE.WebGLRenderTarget(SW, sh); sil.buf = new Uint8Array(SW * sh * 4); }
    const vis = scene.children.map((c) => c.visible), hid = rigs.list.map((a) => a.hidden), prevRT = r.getRenderTarget(), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), au = r.shadowMap.autoUpdate;
    scene.children.forEach((c) => { c.visible = c === rigs.root; });
    rigs.list.forEach((a) => { a.hidden = a !== h.inst; }); h.inst.hidden = false;
    r.shadowMap.autoUpdate = false; r.setClearColor(0x000000, 0);
    const box = [1, 1, 0, 0], outer = [1, 1, 0, 0], mid = [1, 1, 0, 0]; let px = 0; const y0 = h.inst.yaw, c0 = h.inst.clip, p0 = h.inst.phase;
    const K = rigs.kinds.get('m:' + h.id), act = !h.building && !NO_ACT.has(h.id) && K && ACT.find((a) => K.kind.clips[a]);
    try {
      // (each end of the sway and the middle, standing, and through its action, which may reach out further: a lunge, a
      // rearing, a cast)
      // (a flyer's wingbeat through four phases too; the standing or flying poses make the box it is framed by, main, the
      // action's only have to stay in the picture, outer)
      // (not the Dragon's: its wings sweep three times its height, and framed for the whole sweep it is a speck between)
      const rest = h.air && h.id !== 'dragon' ? [0, 0.25, 0.5, 0.75].map((f) => [h.clip0, f]) : [[h.clip0, null]];
      const poses = rest.map((p) => p.concat(true)).concat(act ? [0.1, 0.25, 0.4, 0.55, 0.7, 0.85].map((f) => [act, f, false]) : []);
      for (const [yi, yaw] of yaws.entries()) for (const [clip, ph, isMain] of poses) {
        const bx = isMain ? box : outer, md = isMain && yi === (yaws.length >> 1);
        h.inst.yaw = yaw; h.inst.clip = clip; h.inst.phase = ph; rigs.update(now, cam, null, 0);
        r.setRenderTarget(sil.rt); r.clear(); r.render(scene, cam); r.readRenderTargetPixels(sil.rt, 0, 0, SW, sh, sil.buf);
        for (let j = 0; j < sh; j++) for (let i = 0; i < SW; i++) if (sil.buf[(j * SW + i) * 4 + 3] > 8) { px++; const x = i / SW, y = 1 - (j + 1) / sh;
          if (x < bx[0]) bx[0] = x; if (y < bx[1]) bx[1] = y; if (x + 1 / SW > bx[2]) bx[2] = x + 1 / SW; if (y + 1 / sh > bx[3]) bx[3] = y + 1 / sh;
          if (md) { if (x < mid[0]) mid[0] = x; if (y < mid[1]) mid[1] = y; if (x + 1 / SW > mid[2]) mid[2] = x + 1 / SW; if (y + 1 / sh > mid[3]) mid[3] = y + 1 / sh; } }
      }
    } finally {
      h.inst.yaw = y0; h.inst.clip = c0; h.inst.phase = p0; scene.children.forEach((c, i) => { c.visible = vis[i]; }); rigs.list.forEach((a, i) => { a.hidden = hid[i]; });
      r.setRenderTarget(prevRT); r.setClearColor(cc, ca); r.shadowMap.autoUpdate = au;
    }
    if (!px) return null;
    // (touching the picture's edges all round: the lens is inside it or too near, so all that is known is that it is too big)
    if (box[2] - box[0] > 0.97 && box[3] - box[1] > 0.95) return { over: true };
    const o = [Math.min(box[0], outer[0]), Math.min(box[1], outer[1]), Math.max(box[2], outer[2]), Math.max(box[3], outer[3])];
    return { x0: box[0], y0: box[1], x1: box[2], y1: box[3], ox0: o[0], oy0: o[1], ox1: o[2], oy1: o[3], mx: (mid[0] + mid[2]) / 2, my: (mid[1] + mid[3]) / 2, px };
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
  // (units fill 0.7 of the open part's limiting side, buildings 0.8: at 0.56 most units read small in the free area)
  const SWAY = 0.32, FILL = { unit: 0.7, building: 0.8 }, WIDE = 0.86, BOB = 0.07;
  function lensFor(h) { return h.building ? { fov: 34, el: 0.3 } : h.air ? { fov: 32, el: 0.16 } : { fov: h.h > 1.6 ? 32 : 30, el: h.h > 1.6 ? 0.26 : 0.2 }; }
  // Fit the camera to the subject: start from its model's bounds, then twice draw its silhouette (at both ends of its
  // sway) and move the camera nearer or further and the aim up, down or across until it fills FILL of the open part's
  // height (no more than WIDE of its width) and its middle is the open part's middle. A flyer's box is grown by its bob
  // (show: BOB up and down), so it is framed to the envelope of its motion, not to the moment it was measured.
  function frame(id, now = 0) {
    const h = homes[id]; if (!h) return null;
    if (h.view) return h.view;
    const fr = freeRect(), fx = (fr.x0 + fr.x1) / 2, fy = (fr.y0 + fr.y1) / 2, fw = fr.x1 - fr.x0, fh = fr.y1 - fr.y0;
    const st = h.stage && STAGES[h.stage], az = st ? st.az : h.yaw + 0.5, { fov, el } = lensFor(h);
    const ht = h.h || (h.building ? 2 : 0.8), R = Math.max(0.3, Math.hypot(h.R || h.r, ht / 2));
    const fill = h.building ? FILL.building : FILL.unit;
    let c = V3(h.x, h.y + (h.lift || 0) + ht * 0.5, h.z), d = R / Math.tan(fov * Math.PI / 360) / (fill * fh) * 1.1;
    const dir = V3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    let p = c.clone().addScaledVector(dir, d), t = aim(p, c, fov, fy), miss = false; h.tries = h.tries || 0;
    // (its batches made now if they are not yet, so it is measured and framed in one go, not framed twice)
    if (h.inst && !h.shared) rigs.need0('m:' + id);
    if (h.inst && rigs.kinds.get('m:' + id) && rigs.kinds.get('m:' + id).main.length) {
      const yaws = [h.yaw - SWAY, h.yaw, h.yaw + SWAY];
      let over = 0;
      for (let it = 0; it < 4; it++) {
        camAt(sil.cam, p, t, fov, fx); const b = silhouette(h, sil.cam, yaws, now); if (!b) { miss = true; break; }
        if (b.over) { d *= 2.2; p = c.clone().addScaledVector(dir, d); t = aim(p, c, fov, fy); it--; if (++over > 4) break; continue; }
        const Hd = 2 * d * Math.tan(fov * Math.PI / 360), Wd = Hd * sil.cam.aspect, fwd = c.clone().sub(p).normalize(), right = new THREE.Vector3().crossVectors(fwd, UP).normalize(), up = new THREE.Vector3().crossVectors(right, fwd);
        if (h.air) { const bf = BOB / Hd; b.y0 -= bf; b.y1 += bf; b.oy0 = Math.min(b.oy0, b.y0); b.oy1 = Math.max(b.oy1, b.y1); }
        // (the rest poses fill `fill` of the open part's height, WIDE of its width at most, their middle on the open part's
        // middle; the action's reach, a lunge or a wingbeat, stays inside the open part about that middle: if it would
        // not, the subject is taken smaller rather than pushed off the middle)
        // (the middle of the subject as it stands at the middle of its sway: it swings to either side of the open part's middle)
        const mx = b.mx, my = b.my, bw = b.x1 - b.x0, bh = b.y1 - b.y0;
        const k = Math.max(bh / (fill * fh), bw / (WIDE * fw), Math.max(mx - b.ox0, b.ox1 - mx) / (0.485 * fw), Math.max(my - b.oy0, b.oy1 - my) / (0.47 * fh));
        c.addScaledVector(right, (mx - fx) * Wd).addScaledVector(up, (fy - my) * Hd);
        if (Math.abs(k - 1) < 0.04 && Math.abs(mx - fx) < 0.01 && Math.abs(my - fy) < 0.01) break;
        d *= k; p = c.clone().addScaledVector(dir, d); t = aim(p, c, fov, fy);
      }
    }
    // (fitted once it has been measured; a kind whose frames had not come yet is tried again, a few times)
    h.fitRect = fr; if (h.inst && ready(id) && (!miss || ++h.tries > 20)) h.fitted = true;
    return { p: { x: p.x, y: p.y, z: p.z }, t: { x: t.x, y: t.y, z: t.z }, fov, fx };
  }

  // ---------------------------------------------------------------- on show
  // In the Codex only the kind on show stands on its stage. show(sel, now, camera), every frame: sel is a kind's id (or
  // 'b:' and a building's), or null for none. While a kind is on show it sways slowly about its three-quarter turn,
  // plays its attack now and then, and whatever of the scene comes between the camera and it is left out: figures
  // (rigs.js, inst.cx), trees and ferns (forest.js keepClear), the wood's mist (watchers.js keepClear).
  let shown = null, cone = null;
  const shownId = () => (shown && shown.startsWith('b:') ? shown.slice(2) : shown);
  const ACT = ['attack', 'cast', 'fire', 'shoot', 'work'];
  const SHOW_CLIP = { duskowl: 'idle', roc: 'idle' };
  // (the Stinger Swarm's and the Roc's attacks are dives, which on the stage went through the deck, and framed to stay in
  // the picture they made the bird a speck: they only fly)
  const NO_ACT = new Set(['swarm', 'roc']);
  function show(sel, now = 0, camera = null) {
    if (sel !== shown) { shown = sel; const k = shownId();
      for (const h of Object.values(homes)) if (h.own && h.inst) { h.inst.hidden = h.id !== k; if (h.shared) continue; if (h.id === k) rigs.need0('m:' + h.id); else rigs.drop0('m:' + h.id); }
      if (!k) { clearCone(); if (stages.key) stages.key(null); } }
    const h = shown && homes[shownId()]; if (!h || !h.inst || !camera) return;
    // the sway, and an action every eleven seconds (a flyer keeps its flying clip between)
    const K = rigs.kinds.get('m:' + h.id); h.inst.yaw = h.yaw + Math.sin(now * 2 * Math.PI / 22) * SWAY;
    if (K && h.stage) { const C = K.kind.clips, act = !h.building && !NO_ACT.has(h.id) && ACT.find((a) => C[a]), cyc = (now % 11), dur = act ? C[act].dur : 0;
      if (act && cyc > 6 && cyc < 6 + Math.min(3.2, dur * Math.max(1, Math.round(1.6 / dur)))) { h.inst.clip = act; h.inst.phase = ((cyc - 6) / dur) % 1; } else { h.inst.clip = h.clip0; h.inst.phase = null; } }
    // (a flyer bobs a little on the air; the Concord's turntable turns with its subject)
    if (h.air) h.inst.y = h.y + (h.lift || 0) + Math.sin(now * 0.9) * 0.07;
    if (h.stage && stages[h.stage]) stages[h.stage].turn(h.inst.yaw - h.yaw);
    if (stages.key) stages.key(h.stage, Math.max(h.h || 1, (h.R || 0.5) * 2), ctx.look && ctx.look());
    // (framed again when the subject is first drawn, so its silhouette can be measured; a change of the open part of the
    // view comes from the interface as an event, main.js)
    if (!h.fitted && ready(h.id) && ctx.reframe) ctx.reframe();
    keepClear(h, camera);
  }
  // the line of sight: a cone from the camera to the subject's sphere (and a little past it), everything else of the
  // rigs whose sphere meets it is left out (cx), and the forest and the mist are told
  const _c = V3(0, 0, 0), _q = V3(0, 0, 0);
  function keepClear(h, camera) {
    const K = rigs.kinds.get('m:' + h.id); if (!K) return;
    const ds = K.kind.drawScale || 1, Bd = K.kind.bound, Rs = Bd.sphere.r * ds * 1.1 + 0.2;
    _c.set(h.inst.x, h.inst.y + Bd.sphere.y * ds, h.inst.z);
    const p = camera.position, ax = _c.clone().sub(p), L = ax.length(); ax.divideScalar(L);
    cone = { p: p.clone(), c: _c.clone(), r: Rs, L };
    for (const a of rigs.list) {
      if (a === h.inst) { a.cx = false; continue; }
      const Ka = rigs.kinds.get(a.key); if (!Ka) continue;
      const ba = Ka.kind.bound, da = Ka.kind.drawScale || 1, ra = ba.sphere.r * da;
      _q.set(a.x, a.y + ba.sphere.y * da, a.z).sub(p); const u = _q.dot(ax);
      // (in front of the subject, or close behind it: a figure just behind would stand out of its silhouette)
      if (u < -ra || u > L + Rs * 2 + ra) { a.cx = false; continue; }
      const off = _q.addScaledVector(ax, -u).length(), rc = Rs * Math.max(0, Math.min(1, u / L)) + 0.25;
      a.cx = off < rc + ra;
    }
    if (ctx.trees && ctx.trees.keepClear) ctx.trees.keepClear(cone);
    if (ctx.watchers && ctx.watchers.keepClear) ctx.watchers.keepClear(cone);
  }
  function clearCone() { cone = null; for (const a of rigs.list) a.cx = false; if (ctx.trees && ctx.trees.keepClear) ctx.trees.keepClear(null); if (ctx.watchers && ctx.watchers.keepClear) ctx.watchers.keepClear(null); }

  // ---------------------------------------------------------------- the Codex's check (dev/codexstage.js)
  // Of the kind on show, as the window shows it now: how much of its silhouette is seen (not hidden by anything of the
  // scene nor under the interface), where its middle is against the open part's and how much of its height it fills,
  // and how bright it is, and whether it is in its action (act: a lunge or a dive, which only has to stay in the picture,
  // not in its middle). The scene drawn whole, then without the subject: the pixels that differ are the subject seen;
  // its silhouette alone is drawn as frame() draws it. (Its solid pixels only count for what is seen: an edge's or a
  // rope's half-covered pixels hardly change the picture, hidden or not.)
  function measure(camera, now) {
    const h = shown && homes[shownId()]; if (!h || !h.inst) return { err: 'nothing on show' };
    const r = ctx.renderer, scene = ctx.scene, W = Math.round(r.domElement.width / 2), Hh = Math.round(r.domElement.height / 2);
    const rt = new THREE.WebGLRenderTarget(W, Hh, { samples: 0 }), A = new Uint8Array(W * Hh * 4), Bf = new Uint8Array(W * Hh * 4), S = new Uint8Array(W * Hh * 4);
    const prevRT = r.getRenderTarget(), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
    const shot = (buf) => { rigs.update(now, camera, camera.position, 30); r.setRenderTarget(rt); r.clear(); r.render(scene, camera); r.readRenderTargetPixels(rt, 0, 0, W, Hh, buf); };
    try {
      // (the glows, sparks and fireflies left out of both: a lamp's glow over the subject is the same in both pictures)
      const pts = []; scene.traverse((o) => { if (o.isPoints && o.visible) pts.push(o); }); pts.forEach((o) => { o.visible = false; });
      shot(A); h.inst.hidden = true; shot(Bf); h.inst.hidden = false; pts.forEach((o) => { o.visible = true; });
      const vis = scene.children.map((c) => c.visible), hid = rigs.list.map((a) => a.hidden), au = r.shadowMap.autoUpdate;
      scene.children.forEach((c) => { c.visible = c === rigs.root; }); rigs.list.forEach((a) => { a.hidden = a !== h.inst; });
      r.shadowMap.autoUpdate = false; r.setClearColor(0, 0); shot(S);
      scene.children.forEach((c, i) => { c.visible = vis[i]; }); rigs.list.forEach((a, i) => { a.hidden = hid[i]; }); r.shadowMap.autoUpdate = au;
    } finally { r.setRenderTarget(prevRT); r.setClearColor(cc, ca); rt.dispose(); rigs.update(now, camera, camera.position, 30); }
    const fr = freeRect(); let n = 0, ns = 0, seen = 0, lum = 0, bx0 = 1, by0 = 1, bx1 = 0, by1 = 0;
    for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) { const o = (j * W + i) * 4; if (S[o + 3] <= 8) continue; const solid = S[o + 3] > 240;
      n++; if (solid) ns++; const x = (i + 0.5) / W, y = 1 - (j + 0.5) / Hh; bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y);
      const dif = Math.abs(A[o] - Bf[o]) + Math.abs(A[o + 1] - Bf[o + 1]) + Math.abs(A[o + 2] - Bf[o + 2]);
      if (solid && dif > 0 && x >= fr.x0 && x <= fr.x1 && y >= fr.y0 && y <= fr.y1) { seen++; lum += 0.3 * A[o] + 0.59 * A[o + 1] + 0.11 * A[o + 2]; } }
    if (!n) return { err: 'no silhouette', id: h.id };
    const fw = fr.x1 - fr.x0, fh = fr.y1 - fr.y0;
    return { id: h.id, vis: seen / Math.max(1, ns), dx: ((bx0 + bx1) / 2 - (fr.x0 + fr.x1) / 2) / fw, dy: ((by0 + by1) / 2 - (fr.y0 + fr.y1) / 2) / fh, fill: (by1 - by0) / fh, wide: (bx1 - bx0) / fw, lum: seen ? lum / seen : 0, px: n, free: fr, box: [bx0, by0, bx1, by1], act: h.inst.clip !== h.clip0 };
  }
  const ready = (id) => { const h = homes[id]; return !!(h && h.inst && rigs.kinds.get('m:' + id) && rigs.kinds.get('m:' + id).main.length); };
  return { homes, frame, ensure, start, show, measure, ready, freeRect, get cone() { return cone; } };
}

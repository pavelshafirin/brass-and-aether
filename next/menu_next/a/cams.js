// The camera: one place per page, travel between them, and the interface's view of it (pins, focal shift).
//
// A stop is { p: camera, t: what it looks at, fov, fx, light }: fx is where on the screen the target sits (0 left,
// 1 right), so the subject is never under a panel; light is the allegiance mix (-1 Concord, +1 Court) the place is lit
// by, or 'side' for whichever allegiance the player has chosen. Travel eases out of one stop and into the next over a
// time that grows with the distance, rising in an arc when the way is long so the view lifts over the ridge rather than
// ploughing through it. A new destination mid-way starts from wherever the camera is, and a critically damped spring
// follows the path, so an interruption bends the motion instead of jerking it. With reduced motion the camera cuts
// (behind a short fade, which is not motion). Once arrived, the view breathes a little (a slow drift of a few
// centimetres of the scene), never more than a tenth of a tile.
import * as K from '../../view3d_demo/kit.js';
import { SITE } from './layout.js';
const THREE = K.THREE, V = (x, y, z) => new THREE.Vector3(x, y, z);

export function makeCams(stage, heightAt, extra) {
  const g = (x, z, dy = 0) => heightAt(x, z) + dy;      // ground height plus
  const kn = SITE.knoll, sg = SITE.signal, mw = SITE.moonwell, dr = SITE.drill, tu = SITE.tunnel, bn = extra.benchAt;
  const wg = SITE.warglade, lm = SITE.loom;
  // a stop in front of a place that faces yaw: d away, eye h up, a little to its side, looking at its middle at ty
  const at = (c, yaw, d, h, side, ty, fov) => { const fx = Math.sin(yaw), fz = Math.cos(yaw), sx = Math.cos(yaw), sz = -Math.sin(yaw), px = c.x + fx * d + sx * side, pz = c.z + fz * d + sz * side;
    return { p: V(px, g(px, pz, h), pz), t: V(c.x - fx * 1.0, g(c.x, c.z, 1.0 + ty), c.z - fz * 1.0), fov, fx: 0.36, light: 1 }; };
  const STOPS = {
    // (over the river at the vale's south end, the water leading the eye up the middle into the distance, the town on
    // the left and the wood on the right)
    // (one home view whatever side was last played: the Court's own, from in its wood, had nothing to do in it and is
    // gone, owner's note of 26 Dec; the Court's side has its places behind the pages: the lobby, Online, Co-op,
    // Tutorial, the Codex and Settings)
    home: { concord: { p: V(3, 24, 100), t: V(-6, 2, -20), fov: 42, fx: 0.55, light: 'half' } },
    skirmish: { concord: { p: V(kn.x + 6.5, g(kn.x, kn.z, 4.2), kn.z + 9), t: V(-14, 4, 12), fov: 44, fx: 0.36, light: -1 },
      // (the Court's: its war-glade, over the line of Thornspears to the war-stone and the Glade Court: glades.js)
      court: at(wg, wg.yaw, 7.6, 2.6, 0.9, -1.0, 46) },
    // (the Concord's Online: the Telegraph Office at the head of the cliff road, three-quarters from the road below its
    // lit counter window, the mast and its wires against the sky, the town's edge behind)
    online: { concord: { p: V(sg.x + 3.9, g(sg.x, sg.z, 2.3), sg.z + 5.8), t: V(sg.x - 0.2, g(sg.x, sg.z, 1.0), sg.z - 0.6), fov: 46, fx: 0.36, light: -1 },
      court: { p: V(mw.x - 3.9, g(mw.x, mw.z, 2.3), mw.z + 3.5), t: V(mw.x + 0.2, g(mw.x, mw.z, 0.55), mw.z - 0.2), fov: 44, fx: 0.36, light: 1, ev: 1.25 } },
    coop: { concord: { p: V(tu.x + 7, g(tu.x, tu.z + 26, 10), tu.z + 30), t: V(tu.x - 0.5, g(tu.x, tu.z + 10, 1.8), tu.z + 3), fov: 42, fx: 0.36, light: -0.3 },
      // (the Court's: from in its trees across the river, the cutting and the tunnel's mouth framed by its trunks)
      court: { p: V(SITE.coopEye.x, g(SITE.coopEye.x, SITE.coopEye.z, 2.6), SITE.coopEye.z), t: V(tu.x + 1, g(tu.x, tu.z + 8, 1.5), tu.z + 8), fov: 44, fx: 0.36, light: 0.7 } },
    // (low at the yard's south side: the column comes past close on the near leg and turns away to the butts)
    tutorial: { concord: { p: V(dr.x - 1.5, g(dr.x, dr.z, 1.9), dr.z + 7.2), t: V(dr.x + 3, g(dr.x, dr.z, 0.5), dr.z + 0.2), fov: 44, fx: 0.36, light: -1 },
      // (the Court's: its training ring, from the gap in the stones)
      court: { p: V(SITE.ring.x + 1.2, g(SITE.ring.x, SITE.ring.z + 7.5, 2.4), SITE.ring.z + 7.5), t: V(SITE.ring.x, g(SITE.ring.x, SITE.ring.z, 0.6), SITE.ring.z - 0.3), fov: 46, fx: 0.36, light: 1 } },
    // (the Codex's stages, layout.js STAGES: the empty turntable or dais, until an entry is chosen and muster.js frames it)
    // (before an entry is chosen: the Concord's showing place on the ridge, the Court's Bloom before the Grove;
    // muster.js frames each kind in its own place)
    codex: { concord: { p: V(SITE.showC.x + 5.5, g(SITE.showC.x, SITE.showC.z, 2.2), SITE.showC.z + 5), t: V(SITE.showC.x, g(SITE.showC.x, SITE.showC.z, 0.6), SITE.showC.z), fov: 34, fx: 0.5, light: -1 },
      court: { p: V(SITE.showV.x - 6, g(SITE.showV.x, SITE.showV.z, 2.2), SITE.showV.z + 4.5), t: V(SITE.showV.x, g(SITE.showV.x, SITE.showV.z, 0.6), SITE.showV.z), fov: 34, fx: 0.5, light: 1 } },
    // (inside the workshop's door, looking across to the bench under its lamp and the window beyond: workshop.js)
    settings: { concord: { p: extra.shopView.p.clone(), t: extra.shopView.t.clone(), fov: 50, fx: 0.36, light: -1 },
      // (the Court's: the Oracle at her loom, close)
      court: at(lm, lm.yaw, 4.6, 1.75, 0.9, 0.0, 46) },   // (layout.js COURT_EYES keeps the ferns off this spot)
  };

  const cam = stage.camera;
  const H0 = STOPS.home.concord, cur = { p: H0.p.clone(), t: H0.t.clone(), fov: H0.fov, fx: H0.fx };
  const vel = { p: V(0, 0, 0), t: V(0, 0, 0) };
  let from = null, to = null, t0 = 0, dur = 0, lift = 0, arrived = true, motion = 'full', fade = 0, fadeTo = null, override = null, lean = null;
  const ease = (k) => k * k * k * (k * (k * 6 - 15) + 10);
  function stopFor(page, side) { const s = STOPS[page]; return s.p ? s : s[side === 'court' ? 'court' : 'concord'] || s.concord; }
  const path = { p: V(), t: V() };
  const C = {
    STOPS, motion: (m) => { motion = m; },
    // go to a stop (or to { p, t, fov, fx } given directly)
    go(stop, now, o = {}) {
      to = stop; from = { p: path.p.clone(), t: path.t.clone(), fov: cur.fov, fx: cur.fx };
      // (before the first frame the camera is simply put there, in either motion: with reduced motion a stop asked for
      // before the first frame, as on the way back from a battle (#at=), was otherwise never reached)
      if (!C.started) { from = { p: stop.p.clone(), t: stop.t.clone(), fov: stop.fov, fx: stop.fx }; path.p.copy(stop.p); path.t.copy(stop.t); cur.p.copy(stop.p); cur.t.copy(stop.t); cur.fov = stop.fov; cur.fx = stop.fx; fadeTo = null; }
      const d = from.p.distanceTo(stop.p) + from.t.distanceTo(stop.t) * 0.5;
      dur = K.clamp(0.9 + d / 55, 1.1, 3.4); lift = d > 25 ? Math.min(14, d * 0.12) : 0; t0 = now; arrived = false;
      // a cut: with reduced motion always, and in any motion when asked (a faction changed in a lobby swaps the
      // backdrop behind the panel); a second cut during the dim only retargets it, so nothing queues up
      if ((motion === 'reduced' || o.cut) && C.started) { fade = fadeTo ? fade : 1e-4; fadeTo = stop; }
      else fadeTo = null;
    },
    stopFor,
    // follow a stop that moves every frame (the Codex's orbit, muster.js): the journey's end is moved with it, and once
    // there the camera is held on it (the spring rounds off what is left); with reduced motion it is put there at once
    follow(stop) {
      if (!to || fadeTo) return;
      to = stop; if (arrived) from = { p: stop.p.clone(), t: stop.t.clone(), fov: stop.fov, fx: stop.fx };
      if (motion === 'reduced') { path.p.copy(stop.p); path.t.copy(stop.t); cur.p.copy(stop.p); cur.t.copy(stop.t); cur.fov = stop.fov; cur.fx = stop.fx; }
    },
    // the window changed shape: the subject moves to the new middle of the open part of the view, at once
    refx(fx) { cur.fx = fx; if (to) to.fx = fx; if (from) from.fx = fx; },
    lean(p) { lean = p; },
    progress(now) { return motion === 'reduced' ? (fadeTo ? 0 : 1) : arrived ? 1 : K.clamp((now - t0) / dur, 0, 1); },
    update(now, dt) {
      C.started = true;
      if (motion === 'reduced' || fadeTo || fade > 0) {
        // a cut: the screen dims for 0.15 s, the camera jumps, and it comes back
        if (fadeTo) { fade += dt / 0.15; if (fade >= 1) { path.p.copy(fadeTo.p); path.t.copy(fadeTo.t); cur.p.copy(fadeTo.p); cur.t.copy(fadeTo.t); cur.fov = fadeTo.fov; cur.fx = fadeTo.fx; from = { p: fadeTo.p.clone(), t: fadeTo.t.clone(), fov: fadeTo.fov, fx: fadeTo.fx }; to = fadeTo; vel.p.set(0, 0, 0); vel.t.set(0, 0, 0); fadeTo = null; fade = 1; arrived = true; } }
        else fade = Math.max(0, fade - dt / 0.2);
      } else {
        fade = 0; fadeTo = null;
        const k = arrived ? 1 : K.clamp((now - t0) / dur, 0, 1), e = ease(k);
        path.p.lerpVectors(from.p, to.p, e); path.t.lerpVectors(from.t, to.t, e); path.p.y += Math.sin(Math.PI * e) * lift;
        cur.fov = K.lerp(from.fov, to.fov, e); cur.fx = K.lerp(from.fx, to.fx, e);
        if (k >= 1) arrived = true;
        // follow the path with a critically damped spring (about 0.12 s behind): it rounds off the corner when a
        // journey is interrupted
        const w = 9, step = (x, v, target) => { const d = x.clone().sub(target), a = d.multiplyScalar(-w * w).sub(v.clone().multiplyScalar(2 * w)); v.addScaledVector(a, Math.min(dt, 0.05)); x.addScaledVector(v, Math.min(dt, 0.05)); };
        if (dt > 0 && dt < 0.25) { step(cur.p, vel.p, path.p); step(cur.t, vel.t, path.t); } else { cur.p.copy(path.p); cur.t.copy(path.t); vel.p.set(0, 0, 0); vel.t.set(0, 0, 0); }
      }
      const tt = cur.t.clone();
      if (lean && motion !== 'reduced') tt.lerp(lean, 0.06);
      // the breath: a slow figure of eight a few centimetres across, only while standing
      const br = motion === 'reduced' ? 0 : 1;
      cam.position.set(cur.p.x + Math.sin(now * 0.21) * 0.06 * br, cur.p.y + Math.sin(now * 0.33) * 0.03 * br, cur.p.z + Math.sin(now * 0.17 + 1) * 0.05 * br);
      cam.fov = cur.fov; cam.lookAt(tt);
      const W = stage.W, H = stage.H; cam.setViewOffset(W, H, (0.5 - cur.fx) * W, 0, W, H); cam.updateProjectionMatrix();
      return fade;
    },
    // screen position of a world point (for the pins), with how visible it is (in front, inside the frame)
    project(v) { const q = v.clone().project(cam); if (q.z > 1) return null; const x = (q.x * 0.5 + 0.5) * innerWidth, y = (-q.y * 0.5 + 0.5) * innerHeight;
      const a = K.clamp(Math.min(x, innerWidth - x, y - 60, innerHeight - y) / 80, 0, 1); return { x, y, a }; },
    get cur() { return cur; },
  };
  return C;
}

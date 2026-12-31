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
import { STAGES, WATER_Y } from './layout.js';
import { STOPS as PS, stopCam, travelTime, TRAVEL } from './plan.js';
const THREE = K.THREE, V = (x, y, z) => new THREE.Vector3(x, y, z), ease = (k) => k * k * k * (k * (k * 6 - 15) + 10);

export function makeCams(stage, heightAt, extra) {
  // the stops of plan.js: each page's place on its side, the camera round its subject (or, for Multiplayer and Settings,
  // the home view drifted a little: plan.js), the Codex from its stage's own stop
  const fromPlan = (st, light, fx = 0.36) => { const c = stopCam(st); return { p: V(...c.p), t: V(...c.t), fov: c.fov, fx, light: st.light != null ? st.light : light, fxHome: !!st.fxHome }; };
  const stageStop = (s, light) => { const x = s.x + Math.sin(s.az) * 9, z = s.z + Math.cos(s.az) * 9; return { p: V(x, heightAt(s.x, s.z) + 3.5, z), t: V(s.x, heightAt(s.x, s.z) + 0.9, s.z), fov: 34, fx: 0.5, light }; };
  const STOPS = { home: { concord: fromPlan(PS.concord.home, 0, 0.6) } };   // (light 0: the two sides' airs met halfway)
  for (const page of ['skirmish', 'online', 'coop', 'tutorial', 'codex', 'settings']) STOPS[page] = { concord: fromPlan(PS.concord[page], -1), court: fromPlan(PS.court[page], 1) };
  STOPS.codex = { concord: stageStop(STAGES.concord, -1), court: stageStop(STAGES.court, 1) };
  // is a camera at (x, y, z) clear of the ground, the water and every building (a margin of a tile and a half)?
  const blocks = (extra.plan && extra.plan.blocks) || [];
  const clearAt = (x, y, z) => { if (y < Math.max(heightAt(x, z), WATER_Y) + 1.5) return false;
    for (const b of blocks) if (Math.abs(b.x - x) < b.w + b.d + 2 && Math.abs(b.z - z) < b.w + b.d + 2 && y < b.top + 1.5) { const c = Math.cos(b.yaw), sn = Math.sin(b.yaw), dx = x - b.x, dz = z - b.z; if (Math.abs(dx * c - dz * sn) < b.w / 2 + 0.6 && Math.abs(dx * sn + dz * c) < b.d / 2 + 0.6) return false; }
    return true; };
  // the least arc over the way that keeps every point of it clear (from the second twentieth on: the stops
  // themselves are allowed close to things)
  const arcLift = (from, to, d) => { let lift = d > 16 ? d * 0.04 : 0; const v = V(0, 0, 0);
    for (let it = 0; it < 30; it++) { let ok = true; for (let i = 2; i < 38; i++) { const e = ease(i / 40); v.lerpVectors(from.p, to.p, e); v.y += Math.sin(Math.PI * e) * lift; if (!clearAt(v.x, v.y, v.z)) { ok = false; break; } } if (ok) break; lift += 1.5; }
    return lift; };
  const cam = stage.camera;
  const H0 = STOPS.home.concord, cur = { p: H0.p.clone(), t: H0.t.clone(), fov: H0.fov, fx: H0.fx };
  const vel = { p: V(0, 0, 0), t: V(0, 0, 0) };
  let from = null, to = null, t0 = 0, dur = 0, lift = 0, dissolve = false, arrived = true, motion = 'full', fade = 0, fadeTo = null, override = null, lean = null;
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
      // the travel rule (plan.js TRAVEL): 0.5 s and a second for every 90 tiles of the way, between 0.6 and 1.6 s, on the
      // least arc that clears the ground and the buildings; farther than 150 tiles a half-second dissolve instead
      const d = from.p.distanceTo(stop.p) + from.t.distanceTo(stop.t) * 0.5;
      dur = travelTime(d); lift = arcLift(from, stop, d); t0 = now; arrived = false; dissolve = d > TRAVEL.cut;
      // a cut: with reduced motion always, and in any motion when asked (a faction changed in a lobby swaps the
      // backdrop behind the panel); a second cut during the dim only retargets it, so nothing queues up
      if ((motion === 'reduced' || o.cut || dissolve) && C.started) { fade = fadeTo ? fade : 1e-4; fadeTo = stop; }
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
        if (fadeTo) { fade += dt / (dissolve ? 0.25 : 0.15); if (fade >= 1) { path.p.copy(fadeTo.p); path.t.copy(fadeTo.t); cur.p.copy(fadeTo.p); cur.t.copy(fadeTo.t); cur.fov = fadeTo.fov; cur.fx = fadeTo.fx; from = { p: fadeTo.p.clone(), t: fadeTo.t.clone(), fov: fadeTo.fov, fx: fadeTo.fx }; to = fadeTo; vel.p.set(0, 0, 0); vel.t.set(0, 0, 0); fadeTo = null; fade = 1; arrived = true; } }
        else fade = Math.max(0, fade - dt / (dissolve ? 0.25 : 0.2));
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

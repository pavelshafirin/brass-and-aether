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
// The Codex's moves from one kind to the next (owner's notes 193, 194: "shifting between units in codex is glitchy, it
// zooms back and forth before settling the view", "it should also be faster"): about the new kind, its distance and its
// size on the screen changing one way only, in 0.4 s and a second for every 150 tiles of the way, at most 0.6 s; a
// way longer than 60 tiles (to the other side's stage, across the valley, or from the Court's archers to its dragon's
// crag) is a short dim instead, 0.15 s down and 0.2 s up, no slower than the flight and no sweep across the valley for
// a click in a list.
export const CODEX_TRAVEL = { base: 0.4, per: 150, max: 0.6, cut: 60 };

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
  // A Codex move about the new kind (at `about`, the middle it is framed on): the camera's bearing from it turned from
  // where the camera is to where it ends, and its distance taken so the kind's size on the screen (its distance times
  // the lens's half-height) goes from the one to the other by a constant ratio each moment: both change one way only, so
  // nothing zooms in and out again, as a straight line past the kind or an arc over the way did. Raised a little in the
  // middle where the way round would touch the ground or a building (the bearing lifted, never the distance).
  const _u0 = V(0, 0, 0), _u1 = V(0, 0, 0), _q = new THREE.Quaternion(), _q0 = new THREE.Quaternion(), _q1 = new THREE.Quaternion();
  const tanH = (fov) => Math.tan(fov * Math.PI / 360);
  function aboutAt(e, fov, out, lf) {
    _u0.copy(from.p).sub(about); _u1.copy(to.p).sub(about);
    const r0 = Math.max(0.05, _u0.length()), r1 = Math.max(0.05, _u1.length()); _u0.divideScalar(r0); _u1.divideScalar(r1);
    // (the turn between the two bearings, a part e of it)
    _q1.setFromUnitVectors(_u0, _u1); _q.copy(_q0.identity()).slerp(_q1, e); out.copy(_u0).applyQuaternion(_q);
    if (lf) { out.y += Math.sin(Math.PI * e) * lf; out.normalize(); }
    const s0 = r0 * tanH(from.fov), s1 = r1 * tanH(to.fov), r = s0 * Math.pow(s1 / s0, e) / tanH(fov);
    return out.multiplyScalar(r).add(about);
  }
  function aboutPath(e, fov, out) { return aboutAt(e, fov, out, lift); }
  function aboutLift(a, b) { let lf = 0; const v = V(0, 0, 0), keep = [from, to]; from = a; to = b;
    for (let it = 0; it < 12; it++) { let ok = true; for (let i = 2; i < 38; i++) { const e = ease(i / 40); aboutAt(e, K.lerp(a.fov, b.fov, e), v, lf); if (!clearAt(v.x, v.y, v.z)) { ok = false; break; } } if (ok) break; lf += 0.15; }
    [from, to] = keep; return lf; }
  const cam = stage.camera;
  const H0 = STOPS.home.concord, cur = { p: H0.p.clone(), t: H0.t.clone(), fov: H0.fov, fx: H0.fx };
  const vel = { p: V(0, 0, 0), t: V(0, 0, 0) };
  // (the camera's bearing from the Codex's kind and the log of its distance, each followed by its own spring: a spring
  // on the position cut inside the turn round the kind, the chord of the arc, and went in a third too near and out again)
  const orb = { u: V(0, 0, 1), vu: V(0, 0, 0), lr: 0, vr: 0 };
  let from = null, to = null, t0 = 0, dur = 0, lift = 0, dissolve = false, arrived = true, motion = 'full', fade = 0, fadeTo = null, override = null, lean = null, about = null;
    function stopFor(page, side) { const s = STOPS[page]; return s.p ? s : s[side === 'court' ? 'court' : 'concord'] || s.concord; }
  const path = { p: V(), t: V() };
  const C = {
    STOPS, motion: (m) => { motion = m; },
    // go to a stop (or to { p, t, fov, fx } given directly)
    go(stop, now, o = {}) {
      to = stop; from = { p: path.p.clone(), t: path.t.clone(), fov: cur.fov, fx: cur.fx }; about = o.about || null;
      // (a Codex move starts where the camera is, not where the path it was following had got to, and the camera follows
      // it round the new kind from there: orb)
      if (about && C.started) { from.p.copy(cur.p); orb.u.copy(cur.p).sub(about); orb.lr = Math.log(Math.max(0.05, orb.u.length())); orb.u.normalize(); orb.vu.set(0, 0, 0); orb.vr = 0; }
      // (before the first frame the camera is simply put there, in either motion: with reduced motion a stop asked for
      // before the first frame, as on the way back from a battle (#at=), was otherwise never reached)
      if (!C.started) { from = { p: stop.p.clone(), t: stop.t.clone(), fov: stop.fov, fx: stop.fx }; path.p.copy(stop.p); path.t.copy(stop.t); cur.p.copy(stop.p); cur.t.copy(stop.t); cur.fov = stop.fov; cur.fx = stop.fx; fadeTo = null; }
      // the travel rule (plan.js TRAVEL): 0.5 s and a second for every 90 tiles of the way, between 0.6 and 1.6 s, on the
      // least arc that clears the ground and the buildings; farther than 150 tiles a half-second dissolve instead
      const d = from.p.distanceTo(stop.p) + from.t.distanceTo(stop.t) * 0.5;
      dur = travelTime(d); lift = about ? 0 : arcLift(from, stop, d); t0 = now; arrived = false; dissolve = d > TRAVEL.cut;
      // (a Codex move: round the kind, quick; a long one a dim, CODEX_TRAVEL)
      if (about) { dissolve = false; dur = Math.min(CODEX_TRAVEL.max, CODEX_TRAVEL.base + d / CODEX_TRAVEL.per); lift = aboutLift(from, stop); if (d > CODEX_TRAVEL.cut) o = Object.assign({}, o, { cut: true }); }
      // a cut: with reduced motion always, and in any motion when asked (a faction changed in a lobby swaps the
      // backdrop behind the panel); a second cut during the dim only retargets it, so nothing queues up
      if ((motion === 'reduced' || o.cut || dissolve) && C.started) { fade = fadeTo ? fade : 1e-4; fadeTo = stop; }
      else fadeTo = null;
    },
    stopFor,
    // the end of the journey moved, the journey kept (the Codex's kind framed again as its model comes or the card
    // changes shape): in flight the path bends to the new end; arrived, a small change is eased in over a third of a
    // second, a large one is a journey of its own
    bend(stop, now, o = {}) {
      if (fadeTo) { fadeTo = stop; to = stop; return; }
      if (!to || !C.started) return C.go(stop, now, o);
      const d = to.p.distanceTo(stop.p) + to.t.distanceTo(stop.t) * 0.5, r = Math.max(0.5, to.p.distanceTo(to.t));
      // (with reduced motion a small change is simply made, as the orbit's are (follow), a large one is a cut)
      if (motion === 'reduced') { if (d > 0.25 * r) return C.go(stop, now, o); to = stop; from = { p: stop.p.clone(), t: stop.t.clone(), fov: stop.fov, fx: stop.fx }; path.p.copy(stop.p); path.t.copy(stop.t); cur.p.copy(stop.p); cur.t.copy(stop.t); cur.fov = stop.fov; cur.fx = stop.fx; return; }
      if (!arrived) { to = stop; if (o.about) about = o.about; return; }
      if (d < 1e-4) return;
      if (d > 0.25 * r) return C.go(stop, now, o);
      from = { p: path.p.clone(), t: path.t.clone(), fov: cur.fov, fx: cur.fx }; to = stop; if (o.about) about = o.about; t0 = now; dur = 0.35; lift = 0; arrived = false;
    },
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
        cur.fov = K.lerp(from.fov, to.fov, e); cur.fx = K.lerp(from.fx, to.fx, e);
        if (about && k < 1) aboutPath(e, cur.fov, path.p); else { path.p.lerpVectors(from.p, to.p, e); path.p.y += Math.sin(Math.PI * e) * lift; }
        path.t.lerpVectors(from.t, to.t, e);
        if (k >= 1) arrived = true;
        // follow the path with a critically damped spring (about 0.12 s behind): it rounds off the corner when a
        // journey is interrupted
        const w = 9, step = (x, v, target) => { const d = x.clone().sub(target), a = d.multiplyScalar(-w * w).sub(v.clone().multiplyScalar(2 * w)); v.addScaledVector(a, Math.min(dt, 0.05)); x.addScaledVector(v, Math.min(dt, 0.05)); };
        if (about && dt > 0 && dt < 0.25) {
          // (stiffer than the journeys' spring, about 0.05 s behind, in steps of a hundredth of a second: the move itself is
          // eased, and a lag of 0.12 s left the camera still closing in for 0.7 s after its 0.6 s move, owner's note 194)
          const off = path.p.clone().sub(about), lr = Math.log(Math.max(0.05, off.length())), W2 = 20, n = Math.ceil(Math.min(dt, 0.05) / 0.01), h = Math.min(dt, 0.05) / n;
          off.normalize();
          for (let i = 0; i < n; i++) { orb.vu.addScaledVector(orb.u.clone().sub(off).multiplyScalar(-W2 * W2).addScaledVector(orb.vu, -2 * W2), h); orb.u.addScaledVector(orb.vu, h);
            orb.vr += (-W2 * W2 * (orb.lr - lr) - 2 * W2 * orb.vr) * h; orb.lr += orb.vr * h;
            vel.t.addScaledVector(cur.t.clone().sub(path.t).multiplyScalar(-W2 * W2).addScaledVector(vel.t, -2 * W2), h); cur.t.addScaledVector(vel.t, h); }
          cur.p.copy(orb.u).normalize().multiplyScalar(Math.exp(orb.lr)).add(about); vel.p.set(0, 0, 0);
        } else if (dt > 0 && dt < 0.25) { step(cur.p, vel.p, path.p); step(cur.t, vel.t, path.t); } else { cur.p.copy(path.p); cur.t.copy(path.t); vel.p.set(0, 0, 0); vel.t.set(0, 0, 0); }
      }
      // (kept on the camera as it is, through a cut's jump too, so the springs go on from there)
      if (about) { orb.u.copy(cur.p).sub(about); orb.lr = Math.log(Math.max(0.05, orb.u.length())); orb.u.normalize(); if (fadeTo || fade > 0 || motion === 'reduced') { orb.vu.set(0, 0, 0); orb.vr = 0; } }
      const tt = cur.t.clone();
      if (lean && motion !== 'reduced') tt.lerp(lean, 0.06);
      // the breath: a slow figure of eight a few centimetres across, only while standing
      // (in the Codex no more than half a per cent of the way to the kind: a Rifleman or a Surgeon is seen from two or three
      // tiles, where the whole breath was three per cent of the distance, its size swelling and shrinking by that much for
      // twenty seconds after the move had ended, a late creep the owner reads as the view not settling, note 193)
      const br = motion === 'reduced' ? 0 : about ? Math.min(1, 0.005 * cur.p.distanceTo(cur.t) / 0.085) : 1;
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

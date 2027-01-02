// Small tasks with a beginning and an end, as pure functions of time, so any frame can be drawn on its own: walking
// a path, an errand (walk there, do something, walk back), turning to face, and breath in the cold morning air.
import * as K from '../../view3d_demo/kit.js';
const THREE = K.THREE, { clamp, lerp, smooth } = K;

export const yawTo = (dx, dz) => Math.atan2(dx, dz);
export function lerpYaw(a, b, k) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * k; }

// where a walker on the straight path a -> b is after walking `d` tiles (clamped), its heading and whether it has arrived
export function along(a, b, d) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1e-6, k = clamp(d / L);
  return { x: a[0] + dx * k, z: a[1] + dz * k, yaw: yawTo(dx, dz), done: d >= L, L };
}
// along a polyline
export function alongPath(pts, d) {
  let acc = 0;
  for (let i = 1; i < pts.length; i++) { const L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (d <= acc + L || i === pts.length - 1) { const r = along(pts[i - 1], pts[i], d - acc); r.done = d >= acc + L && i === pts.length - 1; return r; } acc += L; }
  return { x: pts[0][0], z: pts[0][1], yaw: 0, done: true };
}
export const pathLen = (pts) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);

// An errand, repeating every `period` s from `offset`: stand at home (homeAct, facing homeYaw), walk the path out,
// do awayAct for `dwell` s (facing awayYaw), walk back. Returns { x, z, yaw, act, dist, k (blend into the act), out }.
// Turns at either end are eased over a short moment so nobody spins on the spot.
export function errand(t, o) {
  const path = o.path || [o.home, o.away], back = path.slice().reverse(), L = pathLen(path), sp = o.speed || 0.9, tw = L / sp;
  const per = Math.max(o.period, tw * 2 + (o.dwell || 0) + 1), u = ((t + (o.offset || 0)) % per + per) % per, dw = o.dwell || 0;
  const turn = (from, to, k) => lerpYaw(from, to, smooth(k / 0.6));
  if (u < tw) { const p = alongPath(path, u * sp); return { x: p.x, z: p.z, yaw: u < 0.6 ? turn(o.homeYaw ?? p.yaw, p.yaw, u) : p.yaw, act: 'walk', dist: u * sp, out: true, phase: 'out' }; }
  if (u < tw + dw) { const p = alongPath(path, L), k = u - tw; return { x: p.x, z: p.z, yaw: turn(p.yaw, o.awayYaw ?? p.yaw, k), act: o.awayAct || 'idle', at: k, k: smooth(k / 0.4) * (1 - smooth((k - dw + 0.4) / 0.4)), phase: 'away' }; }
  if (u < tw * 2 + dw) { const k = u - tw - dw, p = alongPath(back, k * sp); return { x: p.x, z: p.z, yaw: k < 0.6 ? turn(o.awayYaw ?? p.yaw, p.yaw, k) : p.yaw, act: 'walk', dist: L + k * sp, out: false, phase: 'back' }; }
  const k = u - tw * 2 - dw, p = alongPath(back, L);
  return { x: p.x, z: p.z, yaw: turn(p.yaw, o.homeYaw ?? p.yaw, k), act: o.homeAct || 'idle', at: k, k: smooth(k / 0.4) * (1 - smooth((k - (per - tw * 2 - dw) + 0.4) / 0.4)), phase: 'home' };
}

// Breath: a small pale puff from each mouth every few seconds (it is a cold dawn). One sprite pool per muster; each
// breather is a function returning its mouth position and facing.
export function makeBreath(parent, mouths, o = {}) {
  const tex = K.tex('soft'), group = new THREE.Group(), sp = [];
  for (let i = 0; i < mouths.length * 2; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: o.color || 0xf4f0ea, transparent: true, depthWrite: false, opacity: 0 }));
    s.userData.noAO = true; group.add(s); sp.push(s);
  }
  parent.add(group);
  const pos = new THREE.Vector3();
  return {
    update(t) {
      mouths.forEach((m, i) => {
        const r = m();
        for (let j = 0; j < 2; j++) {
          const s = sp[i * 2 + j], per = 3.6 + (i % 3) * 0.5, u = ((t + i * 1.37 + j * 0.25) % per) / 1.6;
          if (!r || u > 1) { s.visible = false; continue; }
          s.visible = true;
          pos.set(r.x + Math.sin(r.yaw) * (0.05 + u * 0.12), r.y - 0.01 + u * 0.05, r.z + Math.cos(r.yaw) * (0.05 + u * 0.12));
          s.position.copy(pos); const sc = 0.03 + u * 0.12; s.scale.set(sc, sc, 1);
          s.material.opacity = (o.alpha || 0.22) * Math.sin(u * Math.PI) * (j ? 0.6 : 1);
        }
      });
    },
  };
}

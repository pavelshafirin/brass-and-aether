// Light on the ground at dusk and night (the owner, 26 Dec: "more noticeable lighting effects from windows, terrain
// features in darker settings"). Every lamp a building's model carries (K.light: lit windows and doorways, lanterns,
// forge mouths, the Court's lanterns, mushrooms, the Moonwell and the Heart Grove's pods) throws a pool of its own
// colour on the ground under it, and an aether vent with aether left lights the ground round it cyan. The pools are
// painted into one map-sized texture, PX texels a tile, which the ground's shader reads (terrain.js tNight) and adds as
// light falling on the ground's own colour, times the hour's darkness (stage.night: nothing by day). So they cost no
// draw call and no real light: the number and kind of the scene's lights never changes in play (that would make
// three.js compile every lit shader again: dev/hitch3d.js).
//
// The texture changes only when a lit building or a vent comes, goes or changes (finished, burning, its owner seen
// anew), and then only the texels round it are painted again and uploaded (the rows of its box: three.js
// updateRanges), a few kilobytes. Checked twice a second.
//
//   const NG = makeNightGlow(w, h, { heightAt });   terrain.setNightGlow(NG.tex);   NG.update(ents, actors, now);
import * as THREE from 'three';

const PX = 4;                 // texels a tile
const T = 32;                 // px a tile (the simulation's)
const EVERY = 500;            // ms between looks at what is lit
// a pool's radius (tiles) by the lamp's height over the ground and its sprite's size, and its strength
const poolR = (y, size) => Math.min(2.8, Math.max(0.9, 0.7 + y * 0.55 + size * 0.6));
const VENT = [0.25, 0.85, 1.0];

let RIG = null, bonePoint = null;
import('./rig.js').then((m) => { RIG = m; }).catch(() => {});
import('./actors.js').then((m) => { bonePoint = m.bonePoint; }).catch(() => {});

export function makeNightGlow(w, h, o = {}) {
  const W = w * PX, H = h * PX;
  const data = new Uint8Array(W * H * 4), acc = new Float32Array(W * H * 3);
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  const src = new Map();       // key -> { sig, pools: [[x, z, r, cr, cg, cb]], box: [x0, z0, x1, z1] (texels) }
  const v = new THREE.Vector3(), c = new THREE.Color(), tc = new THREE.Color();
  let at = -1e9, first = true;
  const queue = [], BUDGET = 3;
  const stats = { repaints: 0, texels: 0 };

  // the pools of one building: each of its model's steady lamps (not those lit only at a shot, nor the fires of its
  // damage), on the ground under the lamp
  function bldPools(e, a, K) {
    const kind = K.kind, out = [];
    if (!kind || !kind.lights || !kind.lights.length || !bonePoint) return out;
    const x = e.x / T, z = e.y / T, y = o.heightAt ? o.heightAt(x, z) : 0, yaw = a && a.face != null ? Math.PI / 2 - a.face : 0;
    const frame = RIG && RIG.frameOf && kind.clips && kind.clips.idle ? RIG.frameOf(kind, 'idle', 0) : 0;
    for (const L of kind.lights) {
      if ((L.when && L.when !== 'always') || L.damage || L.real || L.curve || !(L.night > 0.25)) continue;
      bonePoint(kind, frame, L.b, L.pos, x, y, z, yaw, null, v);
      const hy = Math.max(0, v.y - y);
      if (hy > 4) continue;
      c.set(L.color);
      if (L.team && a && a.team) c.lerp(tc.copy(a.team), L.team === true ? 1 : L.team);
      // (warm lamps a little warmer on the ground: light on earth reads redder than the flame)
      const k = Math.min(1.4, L.night) * (0.55 + 0.45 * Math.min(1, L.size || 0.5)) * Math.max(0.35, 1 - hy * 0.12);
      out.push([v.x, v.z, poolR(hy, L.size || 0.5), c.r * k, c.g * k, c.b * k]);
    }
    // (many lamps close together, a row of windows, would sum to a white blaze: each pool is weighted down by how many
    // its building has, so a big lit building is brighter than a small one, not ten times so)
    const wk = 1 / Math.sqrt(Math.max(1, out.length / 3));
    for (const p of out) { p[3] *= wk; p[4] *= wk; p[5] *= wk; }
    return out;
  }
  function boxOf(pools) {
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const [x, z, r] of pools) { x0 = Math.min(x0, x - r); z0 = Math.min(z0, z - r); x1 = Math.max(x1, x + r); z1 = Math.max(z1, z + r); }
    return [Math.max(0, Math.floor(x0 * PX)), Math.max(0, Math.floor(z0 * PX)), Math.min(W, Math.ceil(x1 * PX) + 1), Math.min(H, Math.ceil(z1 * PX) + 1)];
  }
  // paint the texels of a box again from every pool that touches it
  function repaint(b) {
    const [x0, z0, x1, z1] = b; if (x1 <= x0 || z1 <= z0) return;
    for (let tz = z0; tz < z1; tz++) acc.fill(0, (tz * W + x0) * 3, (tz * W + x1) * 3);
    for (const s of src.values()) {
      const B = s.box; if (B[2] <= x0 || B[0] >= x1 || B[3] <= z0 || B[1] >= z1) continue;
      for (const [px, pz, r, cr, cg, cb] of s.pools) {
        const ax = Math.max(x0, Math.floor((px - r) * PX)), bx = Math.min(x1, Math.ceil((px + r) * PX)), az = Math.max(z0, Math.floor((pz - r) * PX)), bz = Math.min(z1, Math.ceil((pz + r) * PX));
        for (let tz = az; tz < bz; tz++) for (let tx = ax; tx < bx; tx++) {
          const dx = (tx + 0.5) / PX - px, dz = (tz + 0.5) / PX - pz, q = 1 - (dx * dx + dz * dz) / (r * r); if (q <= 0) continue;
          const f = q * q, i = (tz * W + tx) * 3; acc[i] += cr * f; acc[i + 1] += cg * f; acc[i + 2] += cb * f;
        }
      }
    }
    // (stored as the square root, so the dim fringes of a pool keep their steps fine in 8 bits; the shader squares it)
    for (let tz = z0; tz < z1; tz++) {
      for (let tx = x0; tx < x1; tx++) { const i = (tz * W + tx) * 3, j = (tz * W + tx) * 4;
        data[j] = Math.min(255, Math.sqrt(acc[i] / 2) * 255) | 0; data[j + 1] = Math.min(255, Math.sqrt(acc[i + 1] / 2) * 255) | 0; data[j + 2] = Math.min(255, Math.sqrt(acc[i + 2] / 2) * 255) | 0; data[j + 3] = 255; }
      if (!first) tex.addUpdateRange((tz * W + x0) * 4, (x1 - x0) * 4);
    }
    stats.repaints++; stats.texels += (x1 - x0) * (z1 - z0);
    tex.needsUpdate = true;
  }

  return {
    tex, stats, PX,
    // ents: what the page shows (index.js visibleEnts); actors: the actor layer (for each building's model and team)
    update(ents, actors, now) {
      // (boxes left over from the last look painted first, a few milliseconds a frame: the first look paints every
      // lit building on the map at once, 70 ms in one frame at dusk on a busy machine, dev/hitch3d.js; it now runs by
      // day too, index.js, so dusk finds the texture painted)
      if (queue.length) { const t0 = performance.now(); while (queue.length && performance.now() - t0 < BUDGET) repaint(queue.shift()); return; }
      if (now - at < EVERY || !bonePoint) return;
      at = now;
      const seen = new Set(), dirty = [];
      for (const e of ents) {
        let key, sig, pools;
        if (e.isRes) {
          if (e.kind !== 'vent' || !(e.hp > 0)) continue;
          // (a vent with aether: cyan round it, dimmer as it runs low; spent: none, it is cold. Scenery's VENT_FULL)
          const k = 0.55 + 0.45 * Math.min(1, e.hp / Math.max(e.maxhp || 1, 2250) / 0.3);
          key = 'r' + e.id; sig = 'v' + Math.round(k * 4);
          if (src.has(key) && src.get(key).sig === sig) { seen.add(key); continue; }
          pools = [[e.x / T, e.y / T, 2.3, VENT[0] * k * 0.6, VENT[1] * k * 0.6, VENT[2] * k * 0.6]];
        } else if (e.isBld) {
          if (e.extra && e.extra.p != null && e.extra.p < 100) continue;              // (dark while it is built)
          const a = actors && actors.actor ? actors.actor(e.id) : null, K = (a && a.K) || (actors && actors.kinds && actors.kinds.get(e.kind));
          if (!K || !K.kind) continue;
          key = 'b' + (e.ghost ? 'g' : '') + e.id; sig = e.kind + ',' + e.x + ',' + e.y + ',' + e.owner + ',' + (a && a.team ? a.team.getHex() : 0);
          if (src.has(key) && src.get(key).sig === sig) { seen.add(key); continue; }
          pools = bldPools(e, a, K);
          if (!pools.length) continue;
        } else continue;
        seen.add(key);
        const old = src.get(key); if (old) dirty.push(old.box);
        const s = { sig, pools, box: boxOf(pools) }; src.set(key, s); dirty.push(s.box);
      }
      for (const [key, s] of src) if (!seen.has(key)) { src.delete(key); dirty.push(s.box); }
      const t0 = performance.now();
      for (const b of dirty) { if (performance.now() - t0 < BUDGET) repaint(b); else queue.push(b); }
      first = false;
    },
    dispose() { tex.dispose(); },
  };
}

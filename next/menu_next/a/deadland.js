// The dead land on the Concord's side of the river (layout.js HEAPS, PONDS, TIMBER): what the works leave of the
// country. Slag and spoil tips heaped against the foot of the cliff and on the ridge beyond the works, flat-topped
// ridges banded by what was tipped, ash run down them, with the tip rails on the big ones; tailings ponds lying stagnant on the
// valley floor, ochre-dark water with a scum at the edge, their shores wherever the ground rises out of them; felled
// timber stacked beside the line to go. The ground under all of it (cinder, oily mud, ruts) is ground.js's, the stumps
// and the dead trees forest.js's.
import * as THREE from 'three';
import { WIND } from '../../view3d_demo/kit.js';
import { HEAPS, PONDS, TIMBER } from './layout.js';
import { CRATERS, GRID } from './plan.js';
import { blobGeo } from './country.js';
const TAU = Math.PI * 2;
function rnd(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function makeDeadland(ctx) {
  const H = ctx.heightAt, R = rnd(41), group = new THREE.Group(); group.name = 'deadland';
  // ---- the tips: a ring grid round each centre. A spoil heap is built by tipping from a rail run out along its crown,
  // so it is a long flat-topped ridge with straight sides at the angle the spoil rests at (not a rounded mound), its
  // end a steep fan where the last loads went over; each season's tipping a band of its own colour (shale grey, burnt
  // red, black slag), pale ash run down the slopes in streaks, and rain gullies between. Coloured by height and slope.
  const RAILS = [];
  { const pos = [], col = [], idx = []; let base = 0;
    const cShale = new THREE.Color(0x4a4743), cBurnt = new THREE.Color(0x6a4632), cSlag = new THREE.Color(0x232120), cAsh = new THREE.Color(0x9a958a), cRust = new THREE.Color(0x6e4428), c = new THREE.Color();
    HEAPS.forEach(([hx, hz, hr0, hh0], hi) => {
      // (long and narrow, run out away from the works' yard along the line the tubs come up: seen across the valley a
      // round heap read as a cone, a volcano)
      const hr = hr0 * 0.68, hh = hh0 * 0.8, NR = 26, NA = 72, seed = R() * 100, yaw = Math.atan2(hz + 55, hx + 50) + Math.PI + (R() - 0.5) * 0.5, along = 2.2 + R() * 0.5, top = 0.34 + R() * 0.1;
      const lobes = [...Array(4)].map(() => [R() * TAU, 0.15 + R() * 0.2, 0.3 + R() * 0.4]);
      // (built up from the lowest ground under it: a heap at the cutting's edge stood on its middle's height and hung out
      // over the drop as a thin shell)
      let g0 = H(hx, hz); for (let k = 0; k < 16; k++) for (const f of [0.35, 0.7]) g0 = Math.min(g0, H(hx + Math.cos(k / 16 * TAU) * hr * f, hz + Math.sin(k / 16 * TAU) * hr * f));
      const bands = [...Array(5)].map(() => [cShale, cBurnt, cSlag, cShale, cSlag][(R() * 5) | 0]);
      // (stretched along the tipping line: an ellipse, its far end blunt, the near one, where the rail climbs, longer)
      const reach = (a) => { const ca = Math.cos(a - yaw), sa = Math.sin(a - yaw); let rr = 1 / Math.sqrt(sa * sa + (ca / along) * (ca / along)) * (ca > 0 ? 1 : 0.85);
        for (const [la, lw, lk] of lobes) rr += lk * 0.2 * Math.exp(-Math.pow(Math.atan2(Math.sin(a - la), Math.cos(a - la)) / lw, 2)); return rr; };
      const profile = (u) => { const sl = Math.min(1, Math.max(0, (1 - u) / (1 - top))); return sl * sl * (3 - 2 * sl) * 0.35 + sl * 0.65; };
      for (let i = 0; i <= NR; i++) for (let j = 0; j < NA; j++) {
        const a = j / NA * TAU, u = i / NR, rr = reach(a);
        const r = u * hr * rr, x = hx + Math.cos(a) * r, z = hz + Math.sin(a) * r;
        const groove = Math.sin(a * 29 + seed) * 0.55 + Math.sin(a * 53 + seed * 2) * 0.3 + Math.sin(a * 11 + seed * 3) * 0.15;
        // (flat crown out to `top`, then a straight slope to the foot, rounded a little at both breaks)
        const prof = profile(u);
        const gully = u > top ? Math.max(0, -groove) * 0.07 * hh * Math.sin(Math.PI * (u - top) / (1 - top)) : 0;
        const y = Math.max(H(x, z), g0) + hh * prof - gully - (u > 0.97 ? 0.25 : 0);
        pos.push(x, i === NR ? H(x, z) - 0.2 : y, z);
        // (the band by height on the heap; ash where it ran down a ridge between gullies; rust in the gullies' wet; the
        // crown trodden dark where the tubs run)
        const hb = Math.min(4, Math.floor(prof * 5 + Math.sin(a * 3 + seed) * 0.3)), ash = Math.max(0, groove - 0.25) * (u > top ? 1 : 0.3);
        c.copy(bands[Math.max(0, hb)]).lerp(cAsh, Math.min(0.75, ash * 1.1 + (u < top ? 0.15 : 0))).lerp(cRust, Math.min(0.5, gully / Math.max(0.01, hh) * 4)).multiplyScalar(0.88 + R() * 0.2);
        col.push(c.r, c.g, c.b);
      }
      // (wound to face out: the other way the near slopes were culled and the heap seen from outside was its far wall's
      // inside, a dark hollow arch)
      for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) { const a = base + i * NA + j, b = base + i * NA + (j + 1) % NA, cc = a + NA, d = b + NA; idx.push(a, b, cc, b, d, cc); }
      base += (NR + 1) * NA;
      // the tip rail: up the long end's slope from the foot to the crown's far edge, for the bigger heaps
      // (the heap's surface along the rail, from the same shape: the track lies on it)
      if (hr0 > 4.5) RAILS.push({ hx, hz, hh, yaw, g0, len: hr * reach(yaw), top, surf: (d) => Math.max(H(hx + Math.cos(yaw) * d, hz + Math.sin(yaw) * d), g0) + hh * profile(Math.abs(d) / (hr * reach(yaw))) });
    });
    // ---- the shell craters on the flats (plan.js CRATERS: the ground holds their bowls): the lip of earth thrown up
    // round each (a hand's height on a yard-wide crater: a big lip read as a toy's ring), highest just outside the bowl and ragged, more of it on the side away from the river the shells came
    // over, dark damp earth down its inner face, the churned spoil fading into the flats, and clods of it flung out
    // round (painted on the ground they read as flat dark ovals). Built into the tips' mesh: no draw call of its own.
    { const RC = rnd(1917), CLOD = blobGeo(17), c2 = new THREE.Color();
      const cIn = new THREE.Color(0x16130f), cMid = new THREE.Color(0x2b2723), cLip = new THREE.Color(0x45403a), cOut = new THREE.Color(0x3b3833);
      // (the ground mesh is a grid of 0.75 tiles on High, coarser below, too coarse for a bowl a yard or two across: the
      // crater is its own surface, never under the ground's: each point at least a hair over the ground mesh as it is drawn)
      const step = ctx.low ? 1.5 : ctx.q === 'medium' ? 1.0 : 0.75, gH = (i, j) => H(GRID.X0 + i * step, GRID.Z0 + j * step);
      const drawn = (x, z) => { const u = (x - GRID.X0) / step, v = (z - GRID.Z0) / step, i = Math.floor(u), j = Math.floor(v), fx = u - i, fz = v - j;
        return fx + fz <= 1 ? gH(i, j) + (gH(i + 1, j) - gH(i, j)) * fx + (gH(i, j + 1) - gH(i, j)) * fz : gH(i + 1, j + 1) + (gH(i, j + 1) - gH(i + 1, j + 1)) * (1 - fx) + (gH(i + 1, j) - gH(i + 1, j + 1)) * (1 - fz); };
      const UA = [0, 0.2, 0.4, 0.6, 0.8, 0.95, 1.08, 1.22, 1.38, 1.55], NA = 24;
      CRATERS.forEach(([cx, cz, r], ci) => { const wet = (ci * 0.618) % 1 < 0.42, U = wet ? UA.filter((u) => u >= 0.3) : UA, b0 = pos.length / 3, ph = [RC() * TAU, RC() * TAU, RC() * TAU];
        let G0 = 0; for (let k = 0; k < 12; k++) G0 += H(cx + Math.cos(k / 12 * TAU) * r * 1.7, cz + Math.sin(k / 12 * TAU) * r * 1.7) / 12;
        const D = Math.min(0.32, 0.22 * r), L = 0.065 * r;
        for (let i = 0; i < U.length; i++) for (let j = 0; j < NA; j++) { const a = j / NA * TAU, u = U[i], w = 1 + 0.09 * Math.sin(a * 3 + ph[0]) + 0.06 * Math.sin(a * 5 + ph[1]);
          // (more of the lip on the side away from the river, where the shells came from)
          const far = 1 + 0.35 * Math.max(0, -Math.cos(a)), rr = r * u * (u > 1 ? 1 + (far - 1) * 0.5 : 1) * w, x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
          const rag = 0.75 + 0.5 * (0.5 + 0.5 * Math.sin(a * 7 + ph[2]) * Math.sin(a * 2 + ph[0]));
          // (the bowl from the ground's mean level round it, the lip and the spoil from the ground under them: on a slope a lip
          // built on the mean stood off the falling side as a wall)
          const base = G0 + (drawn(x, z) - G0) * Math.min(1, Math.max(0, (u - 0.85) / 0.6));
          let y = u < 0.95 ? G0 - D * (1 - (u / 0.95) ** 2) : base + L * far * rag * Math.sin(Math.PI * Math.min(1, (u - 0.95) / 0.6)) ** 0.8;
          y = i === U.length - 1 ? drawn(x, z) - 0.03 : Math.max(y, drawn(x, z) + 0.015);
          pos.push(x, y, z);
          c2.copy(u < 0.5 ? cIn.clone().lerp(cMid, u / 0.5) : u < 1.05 ? cMid.clone().lerp(cLip, (u - 0.5) / 0.55) : cLip.clone().lerp(cOut, (u - 1.05) / 0.5)).multiplyScalar(0.75 + RC() * 0.5); col.push(c2.r, c2.g, c2.b); }
        for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < NA; j++) { const a = b0 + i * NA + j, b = b0 + i * NA + (j + 1) % NA, c = a + NA, d = b + NA; idx.push(a, b, c, b, d, c); }
        // the clods: lumps of earth and broken stone thrown out round it
        for (let k = 0; k < 6 + (r * 4 | 0); k++) { const a = RC() * TAU, rr = r * (1.2 + RC() * RC() * 1.5) * (1 + 0.35 * Math.max(0, -Math.cos(a))), x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr, s = 0.04 + RC() * 0.07, y = Math.max(H(x, z), drawn(x, z)) + s * 0.2;
          const l0 = pos.length / 3, lp = CLOD.attributes.position; c2.copy(RC() < 0.3 ? new THREE.Color(0x58534c) : cLip).multiplyScalar(0.7 + RC() * 0.4);
          const sx = s * (0.8 + RC() * 0.5), sy = s * (0.45 + RC() * 0.3), sz = s * (0.8 + RC() * 0.5);
          for (let q = 0; q < lp.count; q++) { pos.push(x + lp.getX(q) * sx, y + lp.getY(q) * sy, z + lp.getZ(q) * sz); col.push(c2.r, c2.g, c2.b); }
          for (const q of CLOD.index.array) idx.push(l0 + q); } }); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    // (a grit texture in the colour: lumps of clinker and ash, through the vertex colours)
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const q = cv.getContext('2d'), Rq = rnd(9);
    q.fillStyle = '#b0b0b0'; q.fillRect(0, 0, 256, 256); for (let i = 0; i < 2600; i++) { const v = 90 + Rq() * 150 | 0; q.fillStyle = `rgb(${v},${v},${v})`; q.beginPath(); q.arc(Rq() * 256, Rq() * 256, 0.6 + Rq() * 2.4, 0, TAU); q.fill(); }
    const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    // (world-planar uv: the grit the same size on every tip)
    const uv = []; for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] * 0.6, pos[i + 2] * 0.6 + pos[i + 1] * 0.4); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, bumpMap: tex, bumpScale: 1.2, roughness: 0.96 }));
    m.castShadow = true; m.receiveShadow = true; group.add(m);
  }
  // ---- the tip rails: a narrow track on sleepers climbing the heap's long end on a trestle where the slope falls away,
  // running out level along the crown to a stop block at the edge, a side-tipping tub standing tipped at the end
  { const wood = new THREE.MeshStandardMaterial({ color: 0x3e3226, roughness: 0.95 }), iron = new THREE.MeshStandardMaterial({ color: 0x3a3836, roughness: 0.6, metalness: 0.5 }), tubM = new THREE.MeshStandardMaterial({ color: 0x4a3e34, roughness: 0.75, metalness: 0.3 });
    const box = new THREE.BoxGeometry(1, 1, 1), parts = { wood: [], iron: [], tub: [] }, o = new THREE.Object3D();
    const put = (list, x, y, z, sx, sy, sz, ry, rx = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz, 'YXZ'); o.scale.set(sx, sy, sz); o.updateMatrix(); list.push(o.matrix.clone()); };
    for (const t of RAILS) {
      const dx = Math.cos(t.yaw), dz = Math.sin(t.yaw), L0 = t.len * 1.05, crown = t.len * t.top * 0.9, ry = Math.atan2(dx, dz);
      // from the foot (L0 out along the long end) up the slope to the crown's edge, then level to the far side of it
      const P = (d) => { const x = t.hx + dx * d, z = t.hz + dz * d; return [x, Math.max(t.surf(Math.max(d, crown)), H(x, z)) + 0.12, z]; };
      const N = 40; let last = null;
      for (let i = 0; i <= N; i++) { const d = L0 - (L0 + crown) * i / N, [x, y, z] = P(d);
        put(parts.wood, x, y, z, 0.9, 0.06, 0.14, ry + Math.PI / 2);
        if (last) { const [x0, y0, z0] = last, len = Math.hypot(x - x0, y - y0, z - z0), pitch = Math.atan2(y - y0, Math.hypot(x - x0, z - z0));
          for (const sd of [-0.28, 0.28]) put(parts.iron, (x + x0) / 2 + dz * sd, (y + y0) / 2 + 0.06, (z + z0) / 2 - dx * sd, 0.05, 0.06, len + 0.02, ry + Math.PI, pitch); }
        // (trestle legs where the track stands clear of the slope)
        const gy = H(x, z); if (y - gy > 0.5 && i % 3 === 0) for (const sd of [-0.4, 0.4]) put(parts.wood, x + dz * sd, (y + gy) / 2, z - dx * sd, 0.12, y - gy, 0.12, ry);
        last = [x, y, z]; }
      const [ex, ey, ez] = P(-crown);
      put(parts.wood, ex - dx * 0.2, ey + 0.2, ez - dz * 0.2, 1.0, 0.35, 0.3, ry + Math.PI / 2);
      // the tub, tipped toward the edge
      put(parts.tub, ex + dx * 0.8, ey + 0.55, ez + dz * 0.8, 0.9, 0.6, 1.2, ry, 0, 0.55);
      for (const sd of [-0.35, 0.35]) put(parts.iron, ex + dx * (0.8 + sd), ey + 0.22, ez + dz * (0.8 + sd), 0.75, 0.22, 0.22, ry + Math.PI / 2);
    }
    for (const [k, m] of [['wood', wood], ['iron', iron], ['tub', tubM]]) { const L = parts[k]; if (!L.length) continue; const im = new THREE.InstancedMesh(box, m, L.length); L.forEach((M, i) => im.setMatrixAt(i, M)); im.castShadow = im.receiveShadow = true; group.add(im); }
  }
  // ---- the ponds: flat water at a level between the lowest and the middling ground of the hollow, so the shore is
  // wherever the ground stands higher; ochre-brown, glassy, a dull olive scum drifting near the edge (a pale one read
  // as foam or ice)
  { const PU = { uTime: WIND };   // (the page's clock)
    for (const [px, pz, pr] of PONDS) {
      let lo = 1e9, sum = 0, n = 0; for (let i = 0; i < 40; i++) for (const k of [0.3, 0.6, 0.9]) { const a = i / 40 * TAU, y = H(px + Math.cos(a) * pr * k, pz + Math.sin(a) * pr * k); lo = Math.min(lo, y); sum += y; n++; }
      const lvl = lo + (sum / n - lo) * 0.55 + 0.04;
      const mat = new THREE.MeshStandardMaterial({ color: 0x3a2a18, roughness: 0.08, metalness: 0.0, transparent: true, opacity: 0.94 });
      mat.onBeforeCompile = (sh) => { sh.uniforms.uTime = PU.uTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPW = (modelMatrix * vec4(position, 1.0)).xz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPW; uniform float uTime;').replace('#include <color_fragment>', `#include <color_fragment>
          { vec2 p = vPW * 1.7 + vec2(uTime * 0.02, 0.0); float s = sin(p.x * 1.3 + sin(p.y * 0.7)) * sin(p.y * 1.1 + sin(p.x * 0.9) + 1.7); float d = length(vPW - vec2(${px.toFixed(2)}, ${pz.toFixed(2)})) / ${pr.toFixed(2)};
            float scum = smoothstep(0.6, 1.0, d) * smoothstep(0.15, 0.55, s); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.27, 0.15), scum * 0.7); }`); };
      const w = new THREE.Mesh(new THREE.CircleGeometry(pr * 1.25, 48).rotateX(-Math.PI / 2), mat); w.position.set(px, lvl, pz); w.receiveShadow = true; group.add(w);
    }
  }
  // ---- timber by the line: trunks stacked in a pyramid on bearers, cut ends pale, waiting for the wagons
  { const g = new THREE.CylinderGeometry(0.22, 0.25, 4.2, 10, 1).rotateZ(Math.PI / 2), bark = new THREE.MeshStandardMaterial({ color: 0x4a3a2c, roughness: 0.95 }), ends = new THREE.MeshStandardMaterial({ color: 0xb09670, roughness: 0.9 });
    const mats = [bark, ends, ends], n = TIMBER.length * 15, im = new THREE.InstancedMesh(g, mats, n), o = new THREE.Object3D(); let k = 0;
    for (const [tx, tz, yaw] of TIMBER) { const y0 = H(tx, tz) + 0.25;
      for (let row = 0; row < 5; row++) for (let i = 0; i < 5 - row; i++) { if (k >= n) break; const off = (i - (4 - row) / 2) * 0.46, s = 0.9 + R() * 0.25;
        o.position.set(tx + Math.sin(yaw) * off, y0 + row * 0.4, tz + Math.cos(yaw) * off); o.rotation.set(0, yaw + Math.PI / 2 + (R() - 0.5) * 0.06, 0); o.scale.set(1 + (R() - 0.5) * 0.15, s, s); o.updateMatrix(); im.setMatrixAt(k++, o.matrix); } }
    im.count = k; im.castShadow = true; im.receiveShadow = true; group.add(im); }
  ctx.scene.add(group);
  return { group };
}

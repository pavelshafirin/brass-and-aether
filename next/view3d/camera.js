// The 3D view's RTS camera and the exact mappings between the screen and the ground that the client's input needs.
//
// There is one camera state, the client's own G.cam (x, y: the map pixel at the screen's top-left in the 2D views;
// z: screen pixels per map pixel). Edge, key and drag scrolling, the wheel's zoom, the minimap and centerOn() keep
// driving it as before. The 3D camera is derived from it every frame: it looks north from the south at PITCH, with
// a narrow field of view so the ground stays close to the 2D framing, at the ground point that the 2D view would
// show in the middle of the play area (above the HUD), from the distance at which a tile there is MAG times as many
// pixels wide as in the 2D view. So switching views keeps the same place.
//
// MAG: at the 2D views' scale the 3D picture showed everything smaller than the oblique view does (that view draws
// the ground flat and every building and unit upright at full height, where the 3D camera sees heights shortened
// by its pitch and the ground packed toward the horizon). Measured at 1600x900 and the default zoom: a Town Hall
// 101 px wide against the oblique's 115, a Barracks 79 against 86, a Rifleman 12 px tall against an oblique figure
// of about 18, and 49 to 64 tiles across the screen against 56. At 1.25: 126 and 98 px, a Rifleman 13 px, 40 to 51
// tiles across (units stay smaller than the oblique's figures: their size is the models' and draw scale's).
//
// World units are tiles: x east, z south (map y), y up. Map pixels are tiles * T.
import * as THREE from 'three';

export const PITCH = 55 * Math.PI / 180, FOV = 30, MAG = 1.25;

export function makeCamera() {
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 400);
  const st = { W: 1, H: 1, hud: 0, tx: 0, tz: 0, ty: 0, dist: 50, ready: false, pitch: PITCH, mag: MAG, yaw: (() => { try { return (+new URLSearchParams(location.search).get('camyaw') || 0) * Math.PI / 180; } catch (e) { return 0; } })() };   // (pitch, mag: tunable, for comparisons)
  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), v3 = new THREE.Vector3();
  let heightAt = () => 0, hMin = 0, hMax = 0;
  let last = null;                                    // the latest screen point turned into a ground point (picking)

  // the camera from the client's state. groundY: the height (tiles) the camera aims at, smoothed by the caller so
  // the view does not bob over every cliff.
  function update(cam, W, H, hud, groundY) {
    st.W = W; st.H = H; st.hud = hud;
    const z = cam.z, T = 32;
    st.tx = (cam.x + W / 2 / z) / T;
    st.tz = (cam.y + (H - hud) / 2 / z) / T;
    st.ty = groundY;
    // the optical centre sits in the middle of the play area: a virtual frame hud px taller, cut at its top
    const fullH = H + hud, f = fullH / 2 / Math.tan(FOV * Math.PI / 360);
    st.dist = f / (z * T * st.mag);
    camera.fov = FOV; camera.aspect = W / fullH;
    camera.setViewOffset(W, fullH, 0, hud, W, H);
    camera.near = Math.max(1, st.dist * 0.35); camera.far = st.dist * 2.6 + 60;
    // (st.yaw: the camera swung round its aim point, from ?camyaw=degrees: a comparison switch like pitch and mag; 0
    // looks due north. Positive puts the camera west of south, so fronts that face south show turned to the right.)
    const gd = Math.cos(st.pitch) * st.dist;
    camera.position.set(st.tx - Math.sin(st.yaw) * gd, st.ty + Math.sin(st.pitch) * st.dist, st.tz + Math.cos(st.yaw) * gd);
    camera.lookAt(st.tx, st.ty, st.tz);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    st.ready = true;
  }
  function setGround(fn, lo, hi) { heightAt = fn; hMin = lo; hMax = hi; }

  // the ray through a screen pixel (CSS px)
  function rayAt(mx, my) {
    v2.set(mx / st.W * 2 - 1, -(my / st.H) * 2 + 1);
    ray.setFromCamera(v2, camera);
    return ray.ray;
  }
  // screen pixel -> the ground point under it (tiles, [x, z, y]): the ray marched down through the band of heights
  // the map has and refined by bisection, so a click on a cliff top, its face, a ramp or a bridge deck finds what is
  // drawn there. Off the map: the plane at height 0.
  function toGround(mx, my) {
    const r = rayAt(mx, my), o = r.origin, d = r.direction;
    if (d.y >= -1e-4) return [o.x, o.z, 0];
    // from where the ray enters the top of the band to where it leaves the bottom
    let t0 = (hMax + 0.05 - o.y) / d.y, t1 = (hMin - 0.05 - o.y) / d.y;
    if (t0 < 0) t0 = 0;
    const len = t1 - t0, n = Math.max(8, Math.ceil(len / 0.08));
    let pt = t0, pa = o.y + d.y * t0 - heightAt(o.x + d.x * t0, o.z + d.z * t0);
    for (let i = 1; i <= n; i++) {
      const t = t0 + len * i / n, x = o.x + d.x * t, z = o.z + d.z * t, a = o.y + d.y * t - heightAt(x, z);
      if (a <= 0) {
        let lo = pt, hi = t;
        for (let k = 0; k < 18; k++) {
          const m = (lo + hi) / 2, am = o.y + d.y * m - heightAt(o.x + d.x * m, o.z + d.z * m);
          if (am > 0) lo = m; else hi = m;
        }
        const tm = (lo + hi) / 2;
        return [o.x + d.x * tm, o.z + d.z * tm, o.y + d.y * tm];
      }
      pt = t; pa = a;
    }
    const t = -o.y / d.y;
    return [o.x + d.x * t, o.z + d.z * t, 0];
  }
  // the same, in map pixels, remembering which screen point gave which ground point: the client's entAt() is handed
  // the ground point, and the view picks by what is drawn under the screen point that gave it
  function toWorld(mx, my) {
    const g = toGround(mx, my), out = [g[0] * 32, g[1] * 32];
    last = { mx, my, wx: out[0], wy: out[1] };
    return out;
  }
  function screenOf(wx, wy) { return last && last.wx === wx && last.wy === wy ? [last.mx, last.my] : null; }
  // world (tiles) -> screen (CSS px) and whether it is in front of the camera
  function project(x, y, z, out = [0, 0, 0]) {
    v3.set(x, y, z).project(camera);
    out[0] = (v3.x + 1) / 2 * st.W; out[1] = (1 - v3.y) / 2 * st.H; out[2] = v3.z;
    return out;
  }
  // the ground the screen shows (the play area above the HUD, or the whole screen), as four [x, z] points in tiles:
  // top-left, top-right, bottom-right, bottom-left (a trapezoid, wide at the top), on the plane at height y
  function groundQuad(y = st.ty, play = true) {
    const H = play ? st.H - st.hud : st.H, pts = [];
    for (const [mx, my] of [[0, 0], [st.W, 0], [st.W, H], [0, H]]) {
      const r = rayAt(mx, my), o = r.origin, d = r.direction;
      const t = d.y < -1e-4 ? (y - o.y) / d.y : 400;
      pts.push([o.x + d.x * t, o.z + d.z * t]);
    }
    return pts;
  }
  return { camera, st, update, setGround, rayAt, toGround, toWorld, screenOf, project, groundQuad };
}

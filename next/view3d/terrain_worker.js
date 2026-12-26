// Works out the map's height field and painted ground off the page's thread (terrain.js asks through fieldInWorker).
import { buildField, paintGround, findBridges, themeOf } from './terrain_field.js';
onmessage = (e) => {
  const { map, extra } = e.data, t0 = performance.now();
  const bridges = findBridges(map, extra && extra.tracks), F = buildField(map, bridges), t1 = performance.now();
  const paint = paintGround(map, F, themeOf(map.theme), extra);
  const bufs = new Set();
  for (const o of [F, paint]) for (const v of Object.values(o)) if (ArrayBuffer.isView(v)) bufs.add(v.buffer);
  postMessage({ F, paint, bridges, times: { field: t1 - t0, paint: performance.now() - t1 } }, [...bufs]);
};

// The slowest programs of the menu's scene compiled and linked here, on a canvas of the worker's own, while the page
// builds the scene (boot.js starts it). Firefox links a program on the main thread's behalf and makes the page wait for
// it, two to six seconds for each of the kit's big programs on a first visit; done here first, the wait falls on this
// worker, and the browser keeps what it compiled, so the page's own compile of the same source later takes a fraction
// of that. The sources are the scene's own, shipped in baked/programs-<quality>.json (tools/programs.js); a source
// that no longer matches the page's (after a change to the kit or to three.js) only costs the page the old wait.
onmessage = async (e) => {
  if (e.data.close) { close(); return; }
  let list = [];
  try { const r = await fetch(e.data.url); if (r.ok) list = (await r.json()).programs || []; } catch (err) { }
  let gl = null; try { gl = new OffscreenCanvas(4, 4).getContext('webgl2'); } catch (err) { }
  if (!gl || !list.length) { postMessage({ done: true, n: 0, why: gl ? 'no list' : 'no context' }); return; }
  postMessage({ n: list.length });
  const keep = [], px = new Uint8Array(4);
  for (const s of list) {
    const t = performance.now(), p = gl.createProgram();
    for (const [ty, src] of [[gl.VERTEX_SHADER, s.vs], [gl.FRAGMENT_SHADER, s.fs]]) { const sh = gl.createShader(ty); gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(p, sh); }
    gl.linkProgram(p);
    // (the link waited for here, one program at a time, so the page hears how far it has got: the status alone comes
    // back at once, before the link is done, but a pixel read back waits for everything asked before it)
    const ok = gl.getProgramParameter(p, gl.LINK_STATUS); keep.push(p); gl.useProgram(p); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    postMessage({ ms: Math.round(performance.now() - t), ok, name: s.name });
  }
  postMessage({ done: true, n: list.length });
};

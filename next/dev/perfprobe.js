// Evaluated in the game page by dev/scene.js --probe: how the draw loop's time splits between the art functions
// (R.unit, R.unitDecor, R.hpBar, R.building, R.icon) and everything else over ~3 s, in ms per frame, plus the cost
// of R.unit per call by unit kind (microseconds), dearest first.
new Promise((res) => {
  const acc = {}, kinds = {}, orig = {};
  const names = ["unit", "unitDecor", "hpBar", "building", "icon", "airShadow"];
  for (const n of names) {
    const f = R[n]; if (!f) continue; orig[n] = f;
    R[n] = function () {
      const t0 = performance.now(); const v = f.apply(this, arguments); const dt = performance.now() - t0;
      acc[n] = (acc[n] || 0) + dt;
      if (n === "unit") { const k = kinds[arguments[1]] || (kinds[arguments[1]] = [0, 0]); k[0] += dt; k[1]++; }
      return v;
    };
  }
  let frames = 0, tot = 0; const of = frame;
  frame = function (now) { const t0 = performance.now(); of(now); tot += performance.now() - t0; frames++; };
  setTimeout(() => {
    frame = of; for (const n in orig) R[n] = orig[n];
    const out = { frames, frameMs: +(tot / frames).toFixed(2) };
    for (const n in acc) out[n] = +(acc[n] / frames).toFixed(2);
    out.perCallUs = Object.fromEntries(Object.entries(kinds).map(([k, [t, n]]) => [k, Math.round(t / n * 1000)]).sort((a, b) => b[1] - a[1]));
    res(out);
  }, 3000);
})

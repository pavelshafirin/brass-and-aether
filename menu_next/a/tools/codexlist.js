// The Codex's list measured and tried at several window sizes, in one headless Firefox (dev/ffx.js): the panel, each
// row's height, the name's type size, the portrait, the gaps, the list's share of the window; and it fails when a
// name is set under 13 px, when the panel runs out of the window, when a row that can be seen lies under the kind's
// card, or when the arrow keys or a click do not change the kind on show.
//   node menu_next/a/tools/codexlist.js [--base http://127.0.0.1:8520/] [--port 9650] [--sizes 2560x1440,1920x1080,1280x720]
//        [--sides concord,court] [--hours day,night] [--out dir (pictures: codex-<side>-<hour>-<w>x<h>.png)] [--json file]
"use strict";
const path = require("path"), fs = require("fs");
const { launch, crashExit } = require(path.join(__dirname, "..", "..", "..", "dev", "ffx.js"));
const a = process.argv.slice(2), o = {};
for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) { o[a[i].slice(2)] = a[i + 1]; i++; }
const BASE = o.base || "http://127.0.0.1:8520/", sizes = (o.sizes || "2560x1440,1920x1080,1280x720").split(",").map((s) => s.split("x").map(Number));
const sides = (o.sides || "concord,court").split(","), hours = (o.hours || "day").split(","), MIN_PX = 13;
const FIRST = { concord: "rifleman", court: "archer" };

// (run in the page: the list and the card measured in CSS pixels)
const MEASURE = `(() => {
  const W = innerWidth, H = innerHeight, q = (s) => document.querySelector(s), r = (e) => { const b = e.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height), r: Math.round(b.right), b: Math.round(b.bottom) }; };
  const panel = q('.panel.codex'), rows = [...document.querySelectorAll('.panel.codex .entry')], card = q('.codexcard');
  // (the rows' own scroller; the list before 31 Dec scrolled with the whole panel body)
  const scroller = q('.panel.codex .entries') && getComputedStyle(q('.panel.codex .entries')).overflowY !== 'visible' ? q('.panel.codex .entries') : q('.panel.codex .pb');
  const vis = scroller ? scroller.getBoundingClientRect() : null, cb = card && !card.classList.contains('empty') ? card.getBoundingClientRect() : null;
  const name = (e) => e.querySelector('b'), sub = (e) => e.querySelector('small, span'), pic = (e) => e.querySelector('.pic');
  const fs = (e) => e ? parseFloat(getComputedStyle(e).fontSize) : 0;
  const hs = rows.map((e) => e.getBoundingClientRect());
  const gaps = hs.slice(1).map((b, i) => Math.round(b.top - hs[i].bottom));
  // (a row is "seen" where it lies inside its scroller; seen rows must not lie under the card)
  let under = 0, seen = 0; for (const b of hs) { if (!vis) break; const t = Math.max(b.top, vis.top), bo = Math.min(b.bottom, vis.bottom); if (bo - t < 2) continue; seen++; if (cb && bo > cb.top + 1 && t < cb.bottom - 1 && b.right > cb.left && b.left < cb.right) under++; }
  const on = q('.panel.codex .entry.on'), p0 = rows[0] && pic(rows[0]);
  return { win: [W, H], rem: parseFloat(getComputedStyle(document.documentElement).fontSize), panel: panel && r(panel), list: scroller && r(scroller), card: cb && r(card),
    rows: rows.length, seen, under, rowH: hs.length ? [Math.round(Math.min(...hs.map((b) => b.height))), Math.round(Math.max(...hs.map((b) => b.height)))] : null, gap: gaps.length ? [Math.min(...gaps), Math.max(...gaps)] : null,
    nameFs: rows.length ? Math.min(...rows.map((e) => fs(name(e)))) : 0, subFs: rows.length && sub(rows[0]) ? Math.min(...rows.map((e) => fs(sub(e)))) : 0, subShown: rows.length && sub(rows[0]) ? getComputedStyle(sub(rows[0])).display !== 'none' : false,
    pic: p0 ? Math.round(p0.getBoundingClientRect().width) : 0, picLoaded: rows.filter((e) => { const p = pic(e); return p && /url\\(/.test(getComputedStyle(p).backgroundImage); }).length,
    cross: (() => { if (!panel || !cb) return 0; const a = panel.getBoundingClientRect(); return Math.max(0, Math.min(a.right, cb.right) - Math.max(a.left, cb.left)) * Math.max(0, Math.min(a.bottom, cb.bottom) - Math.max(a.top, cb.top)) > 0 && !panel.contains(card) ? 1 : 0; })(),
    share: panel ? +(panel.getBoundingClientRect().width / W).toFixed(3) : 0, listShare: scroller ? +(scroller.getBoundingClientRect().width * scroller.getBoundingClientRect().height / W / H).toFixed(3) : 0,
    cardFs: card && card.querySelector('.desc') ? fs(card.querySelector('.desc')) : 0, statFs: card && card.querySelector('.stats dt') ? fs(card.querySelector('.stats dt')) : 0,
    on: on ? (on.dataset.u || on.dataset.b) : null, shown: window.CODEX_SEL || (window.UI && UI.S.codexSel), free: window.UI && UI.freeRect() };
})()`;

(async () => {
  const [w0, h0] = sizes[0], out = o.out, res = [], fail = [];
  if (out) fs.mkdirSync(out, { recursive: true });
  const b = await launch({ port: +o.port || 9650, width: w0, height: h0 });
  b.onCrash(crashExit);       // (a crashed test browser: the line "TEST BROWSER CRASHED ...", exit code 75, see dev/ffx.js)
  try {
    for (const hour of hours) {
      await b.goto(BASE + "menu_next/a/index.html?time=" + hour + "&motion=reduced");
      let st = null; const t0 = Date.now();
      for (let i = 0; i < 2400 && !(st && st.live); i++) { await b.wait(250); st = await b.eval("window.ERR ? { err: window.ERR } : { live: document.body.classList.contains('live') }"); if (st.err) break; }
      if (!st || st.err || !st.live) { console.log("PAGE ERROR:", st && st.err || "the scene never came up"); process.exitCode = 2; return; }
      console.log(`${hour}: scene up in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
      for (const side of sides) {
        await b.eval(`(UI.setSide('${side}'), UI.codexOpen('${FIRST[side]}'), UI.S.codexFold && document.querySelector('.cfold').click(), 1)`);
        for (const [w, h] of sizes) {
          await b.viewport(w, h); await b.wait(3500);
          const m = await b.eval(MEASURE); m.side = side; m.hour = hour; res.push(m);
          const tag = `${side} ${hour} ${w}x${h}`;
          console.log(`${tag}: rem ${m.rem}px; panel ${m.panel.w}x${m.panel.h} at ${m.panel.x},${m.panel.y} (${(m.share * 100).toFixed(0)}% of the width); list ${m.list ? m.list.w + 'x' + m.list.h : '-'} (${(m.listShare * 100).toFixed(1)}% of the window); ` +
            `${m.rows} rows, ${m.seen} seen; row ${m.rowH && m.rowH.join('-')}px, gap ${m.gap && m.gap.join('..')}px; name ${m.nameFs}px, line ${m.subShown ? m.subFs + 'px' : 'hidden'}; portrait ${m.pic}px (${m.picLoaded} drawn); card ${m.card ? m.card.w + 'x' + m.card.h + ' at y ' + m.card.y : '-'}, its text ${m.cardFs}px, labels ${m.statFs}px`);
          if (m.nameFs < MIN_PX) fail.push(`${tag}: a name is set at ${m.nameFs}px (under ${MIN_PX})`);
          if (m.panel.r > w + 1 || m.panel.b > h + 1 || m.panel.x < 0 || m.panel.y < 0) fail.push(`${tag}: the panel runs out of the window`);
          if (m.cross) fail.push(`${tag}: the list's panel and the card's panel overlap`);
          if (m.card && (m.card.r > w + 1 || m.card.b > h + 1)) fail.push(`${tag}: the card runs out of the window`);
          if (m.rows && m.picLoaded < m.rows) fail.push(`${tag}: ${m.rows - m.picLoaded} rows without a portrait`);
          if (m.under) fail.push(`${tag}: ${m.under} seen rows lie under the card`);
          if (m.seen < 4) fail.push(`${tag}: only ${m.seen} rows can be seen`);
          if (out) { const f = path.join(out, `codex-${side}-${hour}-${w}x${h}.png`); await b.shot(f); console.log("  wrote " + f); }
        }
        // the keys and a click change the kind on show (on the last size)
        const before = (await b.eval(MEASURE)).on;
        await b.eval("(document.activeElement && document.activeElement.blur && document.activeElement.blur(), 1)");
        await b.key(""); await b.wait(600);           // (ArrowDown)
        const down = await b.eval(MEASURE);
        await b.key(""); await b.wait(600);           // (ArrowUp)
        const up = await b.eval(MEASURE);
        const third = await b.eval(`(() => { const e = document.querySelectorAll('.panel.codex .entry')[2]; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [Math.round(r.right - 24), Math.round(r.top + r.height / 2), e.dataset.u || e.dataset.b]; })()`);
        await b.click(third[0], third[1]); await b.wait(600);
        const clicked = await b.eval(MEASURE);
        console.log(`${side} keys: ${before} -> Down ${down.on} (stage ${down.shown}) -> Up ${up.on} (stage ${up.shown}); click near a row's right end -> ${clicked.on} (stage ${clicked.shown})`);
        if (down.on === before || String(down.shown).replace('b:', '') !== down.on) fail.push(`${side}: ArrowDown did not change the kind on show`);
        if (up.on !== before || String(up.shown).replace('b:', '') !== up.on) fail.push(`${side}: ArrowUp did not bring back the kind before`);
        if (clicked.on !== third[2] || String(clicked.shown).replace('b:', '') !== third[2]) fail.push(`${side}: a click near a row's right end did not choose it`);
        // the wheel over the list scrolls the list (the stage has no wheel of its own to take it)
        const at = await b.eval(`(() => { const e = document.querySelector('.panel.codex .entries'); e.scrollTop = 0; const r = e.getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2), e.scrollHeight > e.clientHeight + 2]; })()`);
        await b.act([{ type: "wheel", id: "w", actions: [{ type: "scroll", x: at[0], y: at[1], deltaX: 0, deltaY: 240 }] }]); await b.wait(700);
        const st = await b.eval("document.querySelector('.panel.codex .entries').scrollTop");
        console.log(`${side} wheel over the list: scrolled ${Math.round(st)} px${at[2] ? '' : ' (the list fits: nothing to scroll)'}`);
        if (at[2] && !(st > 0)) fail.push(`${side}: the wheel over the list did not scroll it`);
        await b.viewport(w0, h0);
      }
    }
    const e2 = await b.eval("window.ERR"); if (e2) fail.push("page error: " + e2);
    for (const l of b.logs) if (/error/i.test(l)) console.log("console: " + l.slice(0, 200));
  } finally { await b.close(); }
  if (o.json) fs.writeFileSync(o.json, JSON.stringify(res, null, 1));
  console.log(fail.length ? "FAIL\n  " + fail.join("\n  ") : "PASS");
  if (fail.length) process.exitCode = 1;
})();

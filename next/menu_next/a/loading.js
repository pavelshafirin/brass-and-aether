// The loading screen's behaviour, shared by the menu (menu_next/a/index.html, boot.js, main.js) and the game page
// (index.html's front door, launch.js, game.js): window.LOADING. The look and the states are loading.css; the markup is
// a twin block in each page, just before the script tag of this file, so the screen is there at the page's first paint.
// A classic script, run where it stands in the body: it puts the crests in at once (from this tab's sessionStorage,
// where the first page to draw them keeps their markup), so a page opened from another page's loading screen goes on
// showing the very same screen, crests and all, from its first frame.
//   LOADING.set(p, label)    the bar at p percent (0..100, never backwards: at most once a frame) and the step's name
//   LOADING.what(text)       the line under the step (what is being loaded; '' for none)
//   LOADING.reset(label)     a new load on the same screen: the bar back to 0 at once
//   LOADING.hide()           off, in a fade if it has shown (after standing at least MIN ms), at once if it never did;
//                            a promise of whether it had shown
//   LOADING.show()           up (fading in if it was not: a card put away, a new load on the page)
//   LOADING.cover(label, what)  fades in over the page (0.2 s), the bar at 0; the next page this tab opens shows the
//                            screen from its first paint with these words (sessionStorage ba_ld_cont, read in its head)
//   LOADING.leave(url, how, label, what)  cover(), then to url (how: 'replace' or 'assign')
//   LOADING.up()             whether it is showing now
"use strict";
(function () {
  const GRACE = 300, MIN = 500, FADE = 400;
  const el = document.querySelector(".loading");
  // (the screen came up with the page: it was opened from another page's loading screen, html.ld-cont)
  const cont = document.documentElement.classList.contains("ld-cont");
  let shownAt = cont ? 0 : null, hidden = false;
  // the crests (the same art as the flags: view3d/parts/crest.js), kept for this tab once drawn
  const box = el && el.querySelector(".ld-crests");
  // (kept ones are there from the first frame, not faded in: the page before showed them)
  const fill = (m, now) => { if (!box || box.classList.contains("on") || !m) return; const s = box.querySelectorAll("[data-crest]"); if (s.length === 2) { s[0].innerHTML = m[0]; s[1].innerHTML = m[1]; if (now) box.style.transition = "none"; box.classList.add("on"); } };
  let kept = null; try { kept = JSON.parse(sessionStorage.getItem("ba_crests") || "null"); } catch (e) { }
  if (Array.isArray(kept) && kept.length === 2 && kept.every((x) => typeof x === "string" && /^<svg[\s>]/.test(x))) fill(kept, true);
  // (else drawn here: by crest.js fetched now where the page's import map is already read (the menu's), or by logos.js
  // once the page is parsed (the game page, whose import map comes at its end: a module fetched before it would make
  // the browser ignore it))
  const keep = (k) => { fill(k); try { sessionStorage.setItem("ba_crests", JSON.stringify(k)); } catch (e) { } };
  if (box && !box.classList.contains("on")) {
    const src = document.currentScript && document.currentScript.src;
    if (document.querySelector("script[type=importmap]")) import(new URL("../../view3d/parts/crest.js", src || location.href).href).then((m) => keep([m.crestMarkup("concord", 64), m.crestMarkup("court", 64)])).catch(() => { });
    else addEventListener("DOMContentLoaded", () => { if (typeof LOGO === "function") keep([LOGO("concord", 64), LOGO("court", 64)]); });
  }
  // (and this file's style sheet kept for this tab as text, its fonts' addresses made whole, so the next page's head can
  // put it in before its first frame: Firefox may draw a page's first frame before its style sheets have come, and a
  // page opened from this screen must show it whole from that frame on)
  try { if (!sessionStorage.getItem("ba_ld_css")) { const base = new URL(".", (document.currentScript && document.currentScript.src) || location.href).href;
    fetch(base + "loading.css").then((r) => (r.ok ? r.text() : "")).then((t) => { if (t && t.length < 20000) sessionStorage.setItem("ba_ld_css", t.replace(/url\((?!data:)([^)"']+)\)/g, (m, u) => "url(" + base + u + ")")); }).catch(() => { }); } } catch (e) { }
  // the bar, written at most once a frame (the menu's land reports every pause it makes, a few hundred of them)
  let done = 0, want = null;
  const bar = el && el.querySelector(".bootbar"), stage = el && el.querySelector(".ld-stage"), whatEl = el && el.querySelector(".ld-what");
  if (bar) done = +bar.getAttribute("aria-valuenow") || 0;
  // (the words the page before left on the screen: they stay until this page has its own)
  const C = cont && window.LD_CONT;
  if (C && stage && typeof C.label === "string" && C.label) stage.querySelector("b").textContent = C.label.slice(0, 80);
  if (C && whatEl && typeof C.what === "string") whatEl.textContent = C.what.slice(0, 120);
  const draw = () => { const w = want; want = null; if (!w || !bar) return;
    bar.querySelector("i").style.width = w.p + "%"; bar.setAttribute("aria-valuenow", String(w.p));
    if (stage) { if (w.label != null) stage.querySelector("b").textContent = w.label; stage.querySelector("span").textContent = w.p + "%"; } };
  const api = {
    set(p, label) {
      p = Math.max(done, Math.min(100, Math.round(+p || 0))); done = p;
      const first = !want; want = { p, label: label != null ? label : want ? want.label : null }; if (first) requestAnimationFrame(draw);
    },
    get value() { return done; },
    what(t) { if (whatEl) whatEl.textContent = t || ""; },
    reset(label) {
      done = 0; want = null; if (!bar) return;
      bar.classList.add("ld-reset"); bar.querySelector("i").style.width = "0%"; bar.setAttribute("aria-valuenow", "0");
      if (stage) { if (label != null) stage.querySelector("b").textContent = label; stage.querySelector("span").textContent = "0%"; }
      getComputedStyle(bar.querySelector("i")).width; bar.classList.remove("ld-reset");
    },
    // showing now: up from the first paint, faded in, or past its grace
    up() { if (!el || hidden) return false; const cs = getComputedStyle(el); return cs.visibility !== "hidden" && +cs.opacity > 0.01; },
    show() {
      if (!el) return;
      // (already showing: it stays, as it is; else it fades in, 0.2 s)
      const up = api.up(); if (!up) shownAt = performance.now();
      hidden = false; el.classList.remove("ld-off", "ld-cut", up ? "ld-in" : "ld-now"); if (!up) getComputedStyle(el).opacity; el.classList.add(up ? "ld-now" : "ld-in");
    },
    hide() {
      return new Promise((res) => {
        if (!el) return res(false);
        const up = api.up();
        // (a screen that has shown stands at least MIN, counted from when it came (the end of its grace, if it came by
        // itself); one that never did goes at once, with no fade, so a page ready within the grace shows no screen at all)
        const wait = up ? Math.max(0, (shownAt != null ? shownAt : GRACE) + MIN - performance.now()) : 0;
        setTimeout(() => {
          hidden = true; el.classList.remove("ld-now", "ld-in"); document.documentElement.classList.remove("ld-cont");
          if (up) { getComputedStyle(el).opacity; el.classList.add("ld-off"); } else el.classList.add("ld-cut");
          shownAt = null; res(up);
        }, wait);
      });
    },
    // over the page in a short fade, the bar back to its start, and the next page told to open with the screen up and
    // these words on it (sessionStorage ba_ld_cont, read by a line in that page's head)
    cover(label, what) {
      if (!el) return;
      api.reset(label); if (what != null) api.what(what);
      hidden = false; el.classList.remove("ld-off", "ld-cut", "ld-now"); getComputedStyle(el).opacity; el.classList.add("ld-in");
      try { sessionStorage.setItem("ba_ld_cont", JSON.stringify({ t: Date.now(), label: label || "", what: what || "" })); } catch (e) { }
    },
    leave(url, how, label, what) {
      api.cover(label, what);
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      setTimeout(() => location[how === "assign" ? "assign" : "replace"](url), el && !reduced ? 220 : 30);
    },
    FADE,
  };
  // (a page left and then shown again from the back-forward cache: the screen put back as it was before leaving)
  addEventListener("pageshow", (e) => { if (e.persisted && el && el.classList.contains("ld-in")) { el.classList.remove("ld-in"); el.classList.add("ld-cut"); hidden = true; try { sessionStorage.removeItem("ba_ld_cont"); } catch (e2) { } } });
  window.LOADING = api;
})();

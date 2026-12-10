/* HEC reception display: the frame engine (owner, 10 Dec 2026: "use remotion
 * to rebuild all the screens of the tv").
 *
 * ES5 ONLY (Chromium 38, see app.js). The screens are designed in Remotion
 * (remotion/ at the repo root): every movement is a function of the frame
 * number, using Remotion's own spring() and interpolate() maths copied below.
 * The TV cannot run Remotion or its Player, and plays one media element at a
 * time, so it does not get videos of the screens: it draws the same scenes
 * live, with real names and the music still playing, and this file moves them
 * frame by frame. Remotion Studio drives the very same file through
 * HECFrames.seek(frame) (?frames=seek), so a preview is exactly what the TV
 * draws.
 *
 * What moves is marked in the scene's markup:
 *   .rise / .rise.d1-.d5     springs up into place, d1-d5 a little later each
 *   data-fx="count"           counts up to its whole number ("1,240", "96%"); a rating ("5.0★") stays as it is
 *   data-fx="grow"            grows up from its bottom edge (podium blocks)
 *   data-fx="pop"             springs in from small, with a little overshoot
 *   data-fx="bob"             floats gently up and down for as long as it is shown
 *   data-fx="pulse"           breathes a little (a QR code to scan)
 *   data-fx="words"           its words come in one after another
 *   data-fx="sheen"           a band of light passes over it now and then
 *   data-fx="slide"           slides in from the side (lists of names)
 *   data-at="N"               starts N frames later than its .dN says
 *
 * Only transform and opacity change (the TV's GPU moves them without
 * repainting), the loop stops by itself once nothing moves any more, and the
 * nodes are the scene's own: nothing is created per frame. If the TV cannot
 * keep up (fewer than 12 frames a second over the first two seconds), the
 * display goes back to the plain CSS rise for the rest of the day's page and
 * says so in its report ("css (slow N fps)").
 */
(function (w) {
  "use strict";

  var FPS = 30;
  var doc = w.document;

  // ------------------------------------------------------------ Remotion's maths
  // spring(): remotion/src/spring/spring-utils.ts (v4.0.549), the same closed
  // form for an under- or critically damped spring, stepped once per frame.
  function advance(a, now, c, m, k) {
    var dt = Math.min(now - a.t, 64);
    var v0 = -a.v, x0 = 1 - a.x;
    var zeta = c / (2 * Math.sqrt(k * m));
    var w0 = Math.sqrt(k / m);
    var t = dt / 1000;
    if (zeta < 1) {
      var w1 = w0 * Math.sqrt(1 - zeta * zeta);
      var sin1 = Math.sin(w1 * t), cos1 = Math.cos(w1 * t);
      var env = Math.exp(-zeta * w0 * t);
      var frag = env * (sin1 * ((v0 + zeta * w0 * x0) / w1) + x0 * cos1);
      return { t: now, x: 1 - frag, v: zeta * w0 * frag - env * (cos1 * (v0 + zeta * w0 * x0) - w1 * x0 * sin1) };
    }
    var e2 = Math.exp(-w0 * t);
    return { t: now, x: 1 - e2 * (x0 + (v0 + w0 * x0) * t), v: e2 * (v0 * (t * w0 - 1) + t * x0 * w0 * w0) };
  }
  var springTables = {};
  // A spring from 0 to 1, as Remotion's spring({ frame, fps: 30, config }).
  function spring(frame, cfg) {
    cfg = cfg || {};
    var c = cfg.damping || 10, m = cfg.mass || 1, k = cfg.stiffness || 100;
    if (frame <= 0) return 0;
    var key = c + "|" + m + "|" + k, tab = springTables[key];
    if (!tab) {
      tab = springTables[key] = [];
      var a = { t: 0, x: 0, v: 0 };
      // Remotion advances to frame 0 first (a step of 0 ms), then one per frame
      for (var f = 0; f <= 150; f++) { a = advance(a, (f / FPS) * 1000, c, m, k); tab.push(a.x); }
    }
    var i = Math.floor(frame);
    if (i >= tab.length - 1) return 1;
    var r = frame - i;
    return r ? tab[i] + (tab[i + 1] - tab[i]) * r : tab[i];
  }
  // interpolate(): Remotion's, with clamping on both sides (all we use).
  function interpolate(x, input, output, easing) {
    if (x <= input[0]) return output[0];
    var n = input.length - 1;
    if (x >= input[n]) return output[n];
    for (var i = 0; i < n; i++) {
      if (x <= input[i + 1]) {
        var t = (x - input[i]) / (input[i + 1] - input[i]);
        if (easing) t = easing(t);
        return output[i] + (output[i + 1] - output[i]) * t;
      }
    }
    return output[n];
  }
  var Easing = {
    out: function (t) { return 1 - Math.pow(1 - t, 3); },          // Easing.out(Easing.cubic)
    inOut: function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  };

  // ------------------------------------------------------------ the springs we use
  var SOFT = { damping: 200 };                  // no bounce: text and cards
  var SNAPPY = { damping: 14, stiffness: 140 }; // a small overshoot: medals, tiles
  var BOUNCY = { damping: 9, stiffness: 120 };  // the crown, Pip
  var STEP = 4;                                 // frames between .d1, .d2 ... (about 130 ms)

  // ------------------------------------------------------------ style writing
  var TF = "webkitTransform" in doc.documentElement.style ? "webkitTransform" : "transform";
  var TO = TF === "webkitTransform" ? "webkitTransformOrigin" : "transformOrigin";
  function put(el, tf, op) {
    // round, so an unchanged value writes nothing (no style work on the TV)
    if (el.__tf !== tf) { el.style[TF] = tf; el.__tf = tf; }
    var o = op >= 0.999 ? "" : (op <= 0 ? "0" : op.toFixed(3));
    if (el.__op !== o) { el.style.opacity = o; el.__op = o; }
  }
  function px(v) { return Math.round(v * 10) / 10; }

  function delayOf(el) {
    var m = /\bd(\d)\b/.exec(el.className || ""), d = m ? +m[1] * STEP : 0;
    var at = el.getAttribute && el.getAttribute("data-at");
    return d + (at ? +at : 0);
  }

  // A number inside text ("1,240", "96%", "5.0★") counted up; the rest of the text stays.
  function countPlan(el) {
    var text = el.textContent, m = /(\d[\d,]*)(\.\d+)?/.exec(text);
    // a rating ("5.0★") is not counted up: "3.6★" on the way would read as a real score
    if (!m || m[2]) return null;
    var whole = +m[1].replace(/,/g, ""), dec = m[2] ? m[2].length - 1 : 0;
    return { el: el, pre: text.slice(0, m.index), post: text.slice(m.index + m[0].length), to: whole + (dec ? +m[2] : 0), dec: dec, comma: m[1].indexOf(",") > 0 || whole >= 1000 };
  }
  function fmtCount(p, v) {
    var s = p.dec ? v.toFixed(p.dec) : String(Math.round(v));
    if (p.comma) s = s.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return p.pre + s + p.post;
  }

  // Words in their own spans, made once when the scene is built (not per frame).
  function splitWords(el) {
    var out = [], kids = el.childNodes, list = [];
    for (var i = 0; i < kids.length; i++) list.push(kids[i]);
    for (var j = 0; j < list.length; j++) {
      var n = list[j];
      if (n.nodeType === 3) {
        var parts = n.nodeValue.split(/(\s+)/), frag = doc.createDocumentFragment();
        for (var p = 0; p < parts.length; p++) {
          if (!parts[p]) continue;
          if (/^\s+$/.test(parts[p])) { frag.appendChild(doc.createTextNode(parts[p])); continue; }
          var s = doc.createElement("span"); s.className = "fx-w"; s.textContent = parts[p];
          frag.appendChild(s); out.push(s);
        }
        el.replaceChild(frag, n);
      } else if (n.nodeType === 1) {
        if (n.tagName === "BR") continue;
        n.className += " fx-w"; out.push(n);
      }
    }
    return out;
  }

  // ------------------------------------------------------------ one scene
  // Collects what moves in a scene once; frame(f) then only does arithmetic and
  // writes the values that changed.
  function plan(root) {
    var items = [], last = 0, forever = false, i, el;
    var rise = root.getElementsByClassName("rise");
    for (i = 0; i < rise.length; i++) {
      el = rise[i];
      if (el.getAttribute("data-fx")) continue; // its own movement
      items.push({ kind: "rise", el: el, at: delayOf(el) });
    }
    var fx = root.querySelectorAll("[data-fx]");
    for (i = 0; i < fx.length; i++) {
      el = fx[i];
      var kinds = el.getAttribute("data-fx").split(" ");
      for (var k = 0; k < kinds.length; k++) {
        var it = { kind: kinds[k], el: el, at: delayOf(el) };
        if (it.kind === "count") { it.p = countPlan(el); if (!it.p) continue; el.textContent = fmtCount(it.p, 0); }
        if (it.kind === "words") { it.words = splitWords(el); for (var q = 0; q < it.words.length; q++) put(it.words[q], "translateY(18px)", 0); }
        if (it.kind === "grow") el.style[TO] = "50% 100%";
        if (it.kind === "sheen") {
          var band = el.querySelector(".fx-sheen");
          if (!band) { band = doc.createElement("i"); band.className = "fx-sheen"; el.appendChild(band); }
          it.band = band;
        }
        if (it.kind === "bob" || it.kind === "pulse" || it.kind === "sheen") forever = true;
        items.push(it);
      }
    }
    for (i = 0; i < items.length; i++) last = Math.max(last, items[i].at + (items[i].kind === "count" ? 50 : items[i].kind === "words" ? 40 + 3 * (items[i].words ? items[i].words.length : 0) : 36));
    return { items: items, end: last, forever: forever };
  }

  function frame(pl, f) {
    var its = pl.items;
    for (var i = 0; i < its.length; i++) {
      var it = its[i], el = it.el, t = f - it.at, s;
      switch (it.kind) {
        case "rise":
          s = spring(t, SOFT);
          put(el, s >= 0.999 ? "" : "translate3d(0," + px((1 - s) * 34) + "px,0)", s);
          break;
        case "slide":
          s = spring(t, SOFT);
          put(el, s >= 0.999 ? "" : "translate3d(" + px((1 - s) * -60) + "px,0,0)", s);
          break;
        case "pop":
          s = spring(t, SNAPPY);
          put(el, s >= 0.999 && t > 40 ? "" : "scale(" + (0.6 + 0.4 * s).toFixed(4) + ")", Math.min(1, s * 1.6));
          break;
        case "grow":
          s = spring(t, SNAPPY);
          put(el, s >= 0.999 && t > 40 ? "" : "scaleY(" + Math.max(0.001, s).toFixed(4) + ")", 1);
          break;
        case "count":
          var v = interpolate(t, [6, 46], [0, it.p.to], Easing.out);
          var txt = fmtCount(it.p, v);
          if (it.el.__txt !== txt) { it.el.textContent = txt; it.el.__txt = txt; }
          break;
        case "words":
          for (var w2 = 0; w2 < it.words.length; w2++) {
            s = spring(t - w2 * 3, SOFT);
            put(it.words[w2], s >= 0.999 ? "" : "translate3d(0," + px((1 - s) * 18) + "px,0)", s);
          }
          break;
        case "bob":
          s = spring(t, BOUNCY);
          put(el, "translate3d(0," + px(Math.sin(Math.max(0, t) / 22) * 8 + (1 - s) * -60) + "px,0)", Math.min(1, s * 1.5));
          break;
        case "pulse":
          s = spring(t, SNAPPY);
          var b = 1 + 0.025 * Math.sin(Math.max(0, t - 30) / 12);
          put(el, "scale(" + ((0.85 + 0.15 * s) * b).toFixed(4) + ")", Math.min(1, s * 1.6));
          break;
        case "sheen":
          // every 6 seconds a band of light crosses, taking 1 second
          var c = (t - 30) % 180, x = interpolate(c, [0, 30], [-120, 220], Easing.inOut);
          put(it.band, "translate3d(" + x.toFixed(1) + "%,0,0) skewX(-20deg)", t < 30 ? 0 : (c < 30 ? 1 : 0));
          break;
      }
    }
  }

  // ------------------------------------------------------------ the loop
  var raf = w.requestAnimationFrame || w.webkitRequestAnimationFrame;
  var SEEK = /[?&]frames=seek/.test(w.location.search);
  var mode = (raf || SEEK) ? "frames" : "css";
  var state = "frames";
  var cur = null; // { root, plan, start, last }
  var gaps = [];

  function setMode(m, why) {
    mode = m;
    state = m === "css" ? "css" + (why ? " (" + why + ")" : "") : "frames";
    var b = doc.body;
    if (b) b.className = (b.className.replace(/\bfx-(frames|css)\b/g, "") + " fx-" + m).replace(/^\s+/, "");
  }

  function clear(pl) {
    for (var i = 0; i < pl.items.length; i++) {
      var it = pl.items[i];
      if (it.kind === "count") { it.el.textContent = fmtCount(it.p, it.p.to); continue; }
      if (it.words) for (var j = 0; j < it.words.length; j++) put(it.words[j], "", 1);
      if (it.band) put(it.band, "", 0);
      put(it.el, "", 1);
    }
  }

  function tick(now) {
    var c = cur;
    if (!c || mode !== "frames") return;
    if (c.start == null) c.start = now;
    if (c.prev != null && gaps.length < 60) {
      gaps.push(now - c.prev);
      if (gaps.length === 60) {
        var g = gaps.slice().sort(function (a, b) { return a - b; }), med = g[30];
        if (med > 1000 / 12) { // slower than 12 frames a second: the TV can't keep up
          clear(c.plan); cur = null; setMode("css", "slow " + Math.round(1000 / med) + " fps"); return;
        }
        state = "frames " + Math.round(1000 / med) + " fps";
      }
    }
    c.prev = now;
    var f = Math.floor((now - c.start) / (1000 / FPS));
    if (f !== c.last) {
      c.last = f;
      try { frame(c.plan, f); } catch (e) { clear(c.plan); cur = null; setMode("css", "error"); return; }
    }
    if (!c.plan.forever && f > c.plan.end) { cur = null; return; } // nothing moves any more: stop
    raf.call(w, tick);
  }

  // app.js calls start() as a scene comes on, stop() as it goes.
  function start(root) {
    if (mode !== "frames" || !root) return;
    var pl;
    try { pl = plan(root); } catch (e) { setMode("css", "error"); return; }
    if (!pl.items.length) { cur = null; return; }
    frame(pl, 0); // frame 0 before the scene becomes visible
    cur = { root: root, plan: pl, start: null, prev: null, last: 0 };
    if (!SEEK) raf.call(w, tick);
  }
  function stop(root) { if (cur && (!root || cur.root === root)) cur = null; }

  // Remotion Studio (and the preview script) set the frame themselves.
  function seek(f) { if (cur) frame(cur.plan, f); return !!cur; }

  if (doc.body) setMode(mode); else doc.addEventListener("DOMContentLoaded", function () { setMode(mode); });

  w.HECFrames = {
    FPS: FPS, spring: spring, interpolate: interpolate, Easing: Easing,
    start: start, stop: stop, seek: seek,
    state: function () { return state; },
    on: function () { return mode === "frames"; }
  };
})(window);

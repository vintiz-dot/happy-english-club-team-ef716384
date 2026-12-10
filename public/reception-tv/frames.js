/* HEC reception display: the frame engine (owner, 10 Dec 2026: "use remotion
 * to rebuild all the screens of the tv", then "i want premium animation
 * that's captivating").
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
 * Three layers move:
 *   1. The stage: soft gold and blue light drifting behind everything, and
 *      sparks of light rising slowly (#fx-ambient, made once).
 *   2. The change of scene: a band of gold light sweeps across, the old scene
 *      steps back and fades, the new one comes forward from behind it, and
 *      the title in the header slides up (#fx-wipe).
 *   3. The scene's own parts, marked in its markup:
 *   .rise / .rise.d1-.d5     tips up into place in depth, d1-d5 a little later each
 *   data-fx="count"           rolls its number like a scoreboard ("1,240", "96%"); a rating ("5.0★") stays as it is
 *   data-fx="grow"            grows up from its bottom edge (podium blocks)
 *   data-fx="pop"             a card swinging forward out of the screen, with a little overshoot
 *   data-fx="bob"             floats gently up and down for as long as it is shown
 *   data-fx="pulse"           turns to face you, then breathes a little (a QR code to scan)
 *   data-fx="words"           its words rise into view line by line from behind a mask
 *   data-fx="sheen"           a band of light passes over it now and then
 *   data-fx="slide"           swings in from the side (lists of names)
 *   data-fx="drop"            falls in from above and settles with a wobble (the crown)
 *   data-fx="halo"            a glow that swells behind it and keeps breathing
 *   data-fx="beams"           spotlights sweep over it (the podium)
 *   data-fx="confetti"        a burst of gold paper from it, once
 *   data-at="N"               starts N frames later than its .dN says
 *
 * Only transform and opacity change (the TV's GPU moves them without
 * repainting), and the nodes are made when a scene is built, never per frame.
 * During a video, a highlight or an album the engine stands still, so the one
 * video player has the TV to itself. If the TV cannot keep up (fewer than 12
 * frames a second over its first two seconds of moving), the display goes back
 * to the plain CSS rise for the page's life and says so in its report
 * ("css (slow N fps)").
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
    outQuint: function (t) { return 1 - Math.pow(1 - t, 5); },
    inOut: function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    "in": function (t) { return t * t * t; }
  };
  // A random number from a seed: the same every time, so a preview and the TV agree.
  function random(seed) {
    var x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  // ------------------------------------------------------------ the springs we use
  var SOFT = { damping: 200 };                    // no bounce: text
  var GLIDE = { damping: 26, stiffness: 90 };     // cards coming forward
  var SNAPPY = { damping: 14, stiffness: 140 };   // a small overshoot: medals, tiles
  var BOUNCY = { damping: 9, stiffness: 120 };    // the crown, Pip
  var STEP = 4;                                   // frames between .d1, .d2 ... (about 130 ms)
  var ENTER = 9;                                  // the new scene starts this many frames into the change

  // ------------------------------------------------------------ style writing
  var TF = "webkitTransform" in doc.documentElement.style ? "webkitTransform" : "transform";
  var TO = TF === "webkitTransform" ? "webkitTransformOrigin" : "transformOrigin";
  function put(el, tf, op) {
    // round, so an unchanged value writes nothing (no style work on the TV)
    if (el.__tf !== tf) { el.style[TF] = tf; el.__tf = tf; }
    var o = op >= 0.999 ? "" : (op <= 0 ? "0" : op.toFixed(3));
    if (el.__op !== o) { el.style.opacity = o; el.__op = o; }
  }
  function n1(v) { return Math.round(v * 10) / 10; }
  function n3(v) { return Math.round(v * 1000) / 1000; }
  function make(tag, cls, parent) { var e = doc.createElement(tag); e.className = cls; if (parent) parent.appendChild(e); return e; }

  function delayOf(el) {
    var m = /\bd(\d)\b/.exec(el.className || ""), d = m ? +m[1] * STEP : 0;
    var at = el.getAttribute && el.getAttribute("data-at");
    return d + (at ? +at : 0);
  }

  // ------------------------------------------------------------ a number that rolls
  // Each digit is a column of 0-9 (and 0 again) inside a window one digit high; the column
  // rolls to its digit, the left ones a little later and fewer turns, like a scoreboard.
  function odometer(el) {
    var text = el.textContent, m = /(\d[\d,]*)(\.\d+)?/.exec(text);
    // a rating ("5.0★") is not rolled: "3.6★" on the way would read as a real score
    if (!m || m[2]) return null;
    var digits = m[1], cols = [], frag = doc.createDocumentFragment();
    frag.appendChild(doc.createTextNode(text.slice(0, m.index)));
    var nd = digits.replace(/,/g, "").length, k = 0;
    for (var i = 0; i < digits.length; i++) {
      var ch = digits.charAt(i);
      if (ch === ",") { frag.appendChild(doc.createTextNode(",")); continue; }
      var win = make("span", "fx-od"), col = make("span", "fx-odc", win);
      col.innerHTML = "0<br>1<br>2<br>3<br>4<br>5<br>6<br>7<br>8<br>9<br>0";
      make("span", "fx-odw", win).textContent = ch; // keeps the window as wide as the real digit
      frag.appendChild(win);
      var place = nd - 1 - k++; // 0 = units
      cols.push({ col: col, to: +ch, turns: Math.min(place, 2) + 1, lag: (nd - 1 - place) * 2 });
    }
    frag.appendChild(doc.createTextNode(text.slice(m.index + m[0].length)));
    el.textContent = "";
    el.appendChild(frag);
    return cols;
  }
  function rollTo(c, t) {
    var p = interpolate(t - c.lag, [0, 38], [0, c.turns * 10 + c.to], Easing.outQuint) % 10;
    put(c.col, "translate3d(0," + n3(-p / 11 * 100) + "%,0)", 1);
  }

  // ------------------------------------------------------------ words behind a mask
  // Each word sits in a window as tall as its line; the word rises into it from below.
  function maskWords(el) {
    var out = [], kids = el.childNodes, list = [];
    for (var i = 0; i < kids.length; i++) list.push(kids[i]);
    for (var j = 0; j < list.length; j++) {
      var n = list[j];
      if (n.nodeType === 3) {
        var parts = n.nodeValue.split(/(\s+)/), frag = doc.createDocumentFragment();
        for (var p = 0; p < parts.length; p++) {
          if (!parts[p]) continue;
          if (/^\s+$/.test(parts[p])) { frag.appendChild(doc.createTextNode(parts[p])); continue; }
          var box = make("span", "fx-m", frag), s = make("span", "fx-w", box);
          s.textContent = parts[p];
          out.push(s);
        }
        el.replaceChild(frag, n);
      } else if (n.nodeType === 1 && n.tagName !== "BR") {
        var mb = make("span", "fx-m");
        el.replaceChild(mb, n);
        mb.appendChild(n);
        n.className += " fx-w";
        out.push(n);
      }
    }
    // the line of each word, read once the words are laid out: a new line starts a little later
    var top = null, line = -1;
    for (var q = 0; q < out.length; q++) {
      var y = out[q].parentNode.offsetTop;
      if (top === null || y > top + 4) { line++; top = y; }
      out[q].__line = line;
    }
    return out;
  }

  // ------------------------------------------------------------ the stage's light
  var ambient = null;
  function buildAmbient() {
    var stage = doc.getElementById("stage"), scenes = doc.getElementById("scenes");
    if (!stage || !scenes || doc.getElementById("fx-ambient")) return;
    var box = make("div", "", null);
    box.id = "fx-ambient";
    stage.insertBefore(box, stage.firstChild);
    var orbs = [], sparks = [], i;
    var ORB = [["gold", 300, 140, 1.7], ["blue", 1500, 700, 2.0], ["gold", 1350, 60, 1.2], ["blue", 200, 820, 1.4]];
    for (i = 0; i < ORB.length; i++) orbs.push({ el: make("div", "fx-orb fx-orb-" + ORB[i][0], box), x: ORB[i][1], y: ORB[i][2], s: ORB[i][3], seed: i });
    for (i = 0; i < 22; i++) {
      sparks.push({ el: make("div", "fx-spark" + (i % 3 ? "" : " big"), box),
        x: random(i * 7.1) * 1920, speed: 0.35 + random(i * 3.3) * 0.7, phase: random(i * 1.9) * 1100, sway: 10 + random(i) * 30, tw: 20 + random(i * 5) * 40 });
    }
    // the gold sweep that carries one scene into the next
    var wipe = make("div", "", null);
    wipe.id = "fx-wipe";
    make("div", "fx-wipe-band", wipe);
    make("div", "fx-wipe-line", wipe);
    stage.insertBefore(wipe, scenes.nextSibling);
    put(wipe, "translate3d(-3000px,0,0)", 0);
    ambient = { orbs: orbs, sparks: sparks, wipe: wipe, title: doc.getElementById("section-title") };
  }
  function drawAmbient(g) {
    if (!ambient) return;
    var i, o, s;
    for (i = 0; i < ambient.orbs.length; i++) {
      o = ambient.orbs[i];
      var t = g / FPS + o.seed * 9;
      put(o.el, "translate3d(" + n1(o.x - 320 + Math.sin(t / (7 + o.seed)) * 140) + "px," + n1(o.y - 320 + Math.cos(t / (9 + o.seed)) * 90) + "px,0) scale(" +
        n3(o.s * (1 + 0.08 * Math.sin(t / 5))) + ")", 1);
    }
    for (i = 0; i < ambient.sparks.length; i++) {
      s = ambient.sparks[i];
      var y = 1100 - ((g * s.speed + s.phase) % 1200);
      var x = s.x + Math.sin((g + s.phase) / (s.tw * 2)) * s.sway;
      var life = (1100 - y) / 1100, fade = Math.max(0, Math.min(1, life * 4, (1 - life) * 3));
      put(s.el, "translate3d(" + n1(x) + "px," + n1(y) + "px,0)", fade * (0.45 + 0.4 * Math.sin(g / s.tw)));
    }
  }
  // The change of scene, f frames into it: the old scene leaves over 0-12, the light
  // sweeps over 0-22, the new scene comes forward from ENTER.
  function drawChange(ch, f) {
    if (!ambient) return;
    var x = interpolate(f, [0, 22], [-1, 1], Easing.inOut);
    put(ambient.wipe, f >= 24 ? "translate3d(-3000px,0,0)" : "translate3d(" + n1(x * 2600) + "px,0,0) skewX(-18deg)", f >= 24 ? 0 : 1);
    if (ch.old) {
      var e = interpolate(f, [0, 12], [0, 1], Easing["in"]);
      if (f >= 13) {
        if (!ch.oldDone) { ch.oldDone = true; ch.old.style.visibility = ""; put(ch.old, "", 1); }
      } else {
        ch.oldDone = false;
        ch.old.style.visibility = "visible";
        put(ch.old, "translate3d(" + n1(-60 * e) + "px,0,0) scale(" + n3(1 - 0.06 * e) + ")", 1 - e);
      }
    }
    var s = spring(f - ENTER, GLIDE);
    if (ch.root) put(ch.root, s >= 0.999 ? "" : "scale(" + n3(1.045 - 0.045 * s) + ")", Math.min(1, s * 1.8));
    if (ambient.title) {
      var ts = spring(f - ENTER - 2, SOFT);
      put(ambient.title, ts >= 0.999 ? "" : "translate3d(0," + n1((1 - ts) * 34) + "px,0)", ts);
    }
  }

  // ------------------------------------------------------------ one scene
  // Collects what moves in a scene once; frame(f) then only does arithmetic and
  // writes the values that changed.
  function plan(root) {
    var items = [], last = 0, i, el;
    var rise = root.getElementsByClassName("rise");
    for (i = 0; i < rise.length; i++) {
      el = rise[i];
      if (el.getAttribute("data-fx")) continue; // its own movement
      el.style[TO] = "50% 100%";
      items.push({ kind: "rise", el: el, at: delayOf(el) });
    }
    var fx = root.querySelectorAll("[data-fx]");
    for (i = 0; i < fx.length; i++) {
      el = fx[i];
      var kinds = el.getAttribute("data-fx").split(" ");
      for (var k = 0; k < kinds.length; k++) {
        var it = { kind: kinds[k], el: el, at: delayOf(el), seed: i * 31 + k };
        if (it.kind === "count") { it.cols = odometer(el); if (!it.cols) continue; }
        if (it.kind === "words") it.words = maskWords(el);
        if (it.kind === "grow" || it.kind === "pop") el.style[TO] = "50% 100%";
        if (it.kind === "sheen") { it.band = el.querySelector(".fx-sheen") || make("i", "fx-sheen", el); put(it.band, "", 0); }
        if (it.kind === "halo") { it.glow = make("i", "fx-halo", null); el.insertBefore(it.glow, el.firstChild); put(it.glow, "", 0); }
        if (it.kind === "beams") {
          it.beams = [];
          for (var b = 0; b < 3; b++) { it.beams.push(make("i", "fx-beam", el)); put(it.beams[b], "", 0); }
        }
        if (it.kind === "confetti") {
          it.bits = [];
          var COL = ["#e2c078", "#f7f1e3", "#f3d58c", "#7fa6e8", "#c9a24f"];
          for (var c = 0; c < 48; c++) {
            var bit = make("i", "fx-bit" + (c % 4 ? "" : " round"), el);
            bit.style.backgroundColor = COL[c % COL.length];
            var a = -Math.PI / 2 + (random(it.seed + c) - 0.5) * 2.9, v = 7 + random(it.seed + c * 3) * 9;
            it.bits.push({ el: bit, vx: Math.cos(a) * v, vy: Math.sin(a) * v, spin: (random(c * 5.7) - 0.5) * 40, flut: 3 + random(c * 2.3) * 5, sz: 0.7 + random(c * 9.1) * 0.8 });
            put(bit, "translate3d(0,0,0)", 0);
          }
        }
        items.push(it);
      }
    }
    for (i = 0; i < items.length; i++) {
      var x = items[i], len = x.kind === "count" ? 60 : x.kind === "words" ? 45 + 4 * (x.words ? x.words.length : 0) : x.kind === "confetti" ? 125 : 45;
      last = Math.max(last, x.at + len);
    }
    return { items: items, end: last };
  }

  function frame(pl, f) {
    var its = pl.items;
    for (var i = 0; i < its.length; i++) {
      var it = its[i], el = it.el, t = f - it.at, s, q;
      switch (it.kind) {
        case "rise":
          s = spring(t, GLIDE);
          put(el, s >= 0.999 ? "" : "perspective(900px) translate3d(0," + n1((1 - s) * 46) + "px,0) rotateX(" + n1((1 - s) * 38) + "deg)", Math.min(1, s * 1.4));
          break;
        case "slide":
          s = spring(t, GLIDE);
          put(el, s >= 0.999 ? "" : "perspective(900px) translate3d(" + n1((1 - s) * -90) + "px,0,0) rotateY(" + n1((1 - s) * 28) + "deg)", Math.min(1, s * 1.5));
          break;
        case "pop":
          s = spring(t, SNAPPY);
          q = spring(t, GLIDE);
          put(el, s >= 0.999 && t > 45 ? "" : "perspective(1100px) translate3d(0," + n1((1 - q) * 80) + "px,0) rotateX(" + n1((1 - q) * 55) + "deg) scale(" + n3(0.72 + 0.28 * s) + ")", Math.min(1, q * 1.6));
          break;
        case "grow":
          s = spring(t, SNAPPY);
          put(el, s >= 0.999 && t > 45 ? "" : "scaleY(" + Math.max(0.001, n3(s)) + ")", 1);
          break;
        case "count":
          for (var c = 0; c < it.cols.length; c++) rollTo(it.cols[c], t);
          break;
        case "words":
          for (var w2 = 0; w2 < it.words.length; w2++) {
            s = spring(t - it.words[w2].__line * 6 - w2 * 1.2, GLIDE);
            put(it.words[w2], s >= 0.999 ? "" : "translate3d(0," + n1((1 - s) * 110) + "%,0) rotate(" + n1((1 - s) * 7) + "deg)", 1);
          }
          break;
        case "bob":
          s = spring(t, BOUNCY);
          put(el, "translate3d(0," + n1(Math.sin(Math.max(0, t) / 22) * 10 + (1 - s) * -80) + "px,0) rotate(" + n1(Math.sin(Math.max(0, t) / 31) * 2) + "deg)", Math.min(1, s * 1.5));
          break;
        case "drop":
          s = spring(t, BOUNCY);
          put(el, "translate3d(0," + n1((1 - s) * -260 + Math.sin(Math.max(0, t - 30) / 20) * 5) + "px,0) rotate(" + n1((1 - s) * -40) + "deg) scale(" + n3(0.6 + 0.4 * Math.min(1, s)) + ")", Math.min(1, s * 2));
          break;
        case "pulse":
          s = spring(t, SNAPPY);
          q = 1 + 0.03 * Math.sin(Math.max(0, t - 30) / 12);
          put(el, "perspective(1100px) rotateY(" + n1((1 - s) * -50) + "deg) scale(" + n3((0.8 + 0.2 * s) * q) + ")", Math.min(1, s * 1.6));
          break;
        case "halo":
          s = spring(t, SOFT);
          put(it.glow, "scale(" + n3(0.4 + 0.6 * s + 0.08 * Math.sin(Math.max(0, t) / 14)) + ")", s * (0.75 + 0.25 * Math.sin(Math.max(0, t) / 9)));
          break;
        case "beams":
          for (var b = 0; b < it.beams.length; b++) {
            var on = interpolate(t, [b * 6, b * 6 + 24], [0, 1], Easing.out);
            put(it.beams[b], "rotate(" + n1((b - 1) * 24 + Math.sin((Math.max(0, t) + b * 40) / 38) * 14) + "deg)", on * (0.55 + 0.2 * Math.sin((t + b * 17) / 23)));
          }
          break;
        case "confetti":
          for (var p = 0; p < it.bits.length; p++) {
            var bt = it.bits[p];
            if (t <= 0 || t > 120) { put(bt.el, "translate3d(0,0,0)", 0); continue; }
            // thrown up, slowed by the air, pulled down, fluttering side to side
            var drag = (1 - Math.pow(0.94, t)) / 0.06;
            var bx = bt.vx * drag * 1.6 + Math.sin(t / bt.flut) * 14, by = bt.vy * drag + 0.11 * t * t;
            put(bt.el, "translate3d(" + n1(bx) + "px," + n1(by) + "px,0) rotate(" + n1(bt.spin * t) + "deg) rotateX(" + n1(t * 17) + "deg) scale(" + n3(bt.sz) + ")",
              interpolate(t, [0, 4, 80, 120], [0, 1, 1, 0]));
          }
          break;
        case "sheen":
          // every 6 seconds a band of light crosses, taking 1 second
          var cy = (t - 30) % 180, x = interpolate(cy, [0, 30], [-120, 260], Easing.inOut);
          put(it.band, "translate3d(" + n1(x) + "%,0,0) skewX(-20deg)", t < 30 ? 0 : (cy < 30 ? 1 : 0));
          break;
      }
    }
  }

  // ------------------------------------------------------------ the loop
  var raf = w.requestAnimationFrame || w.webkitRequestAnimationFrame;
  var SEEK = /[?&]frames=seek/.test(w.location.search);
  var mode = (raf || SEEK) ? "frames" : "css";
  var state = "frames";
  var cur = null;      // the scene: { root, plan, f0 }
  var change = null;   // the change of scene: { old, root, f0 }
  var still = false;   // a video, a highlight or an album is on: nothing moves
  var g = 0;           // frames since the page started (the stage's light)
  var t0 = null, prev = null, running = false;
  var gaps = [];

  function setMode(m, why) {
    mode = m;
    state = m === "css" ? "css" + (why ? " (" + why + ")" : "") : "frames";
    var b = doc.body;
    if (b) b.className = (b.className.replace(/\bfx-(frames|css)\b/g, "") + " fx-" + m).replace(/^\s+/, "");
  }

  function settle(pl) {
    for (var i = 0; i < pl.items.length; i++) {
      var it = pl.items[i];
      if (it.cols) for (var c = 0; c < it.cols.length; c++) put(it.cols[c].col, "translate3d(0," + n3(-it.cols[c].to / 11 * 100) + "%,0)", 1);
      if (it.words) for (var j = 0; j < it.words.length; j++) put(it.words[j], "", 1);
      if (it.band) put(it.band, "", 0);
      if (it.bits) for (var k = 0; k < it.bits.length; k++) put(it.bits[k].el, "", 0);
      if (it.beams) for (var b = 0; b < it.beams.length; b++) put(it.beams[b], "", 0);
      if (it.glow) put(it.glow, "", 0);
      put(it.el, "", 1);
    }
  }
  function fallBack(why) {
    if (cur) settle(cur.plan);
    if (change) { if (change.old) { change.old.style.visibility = ""; put(change.old, "", 1); } if (change.root) put(change.root, "", 1); }
    if (ambient) { put(ambient.wipe, "translate3d(-3000px,0,0)", 0); if (ambient.title) put(ambient.title, "", 1); }
    cur = null; change = null; running = false;
    setMode("css", why);
  }

  // One step: the stage's light, the change of scene, the scene itself.
  function draw(f) {
    if (!still) drawAmbient(f);
    if (change) {
      var cf = f - change.f0;
      drawChange(change, cf);
      if (cf > 40) change = null;
    }
    if (cur) frame(cur.plan, f - cur.f0);
  }

  function tick(now) {
    if (mode !== "frames") { running = false; return; }
    if (t0 === null) t0 = now;
    if (prev !== null && gaps.length < 60 && !still) {
      gaps.push(now - prev);
      if (gaps.length === 60) {
        var srt = gaps.slice().sort(function (a, b) { return a - b; }), med = srt[30];
        if (med > 1000 / 12) { fallBack("slow " + Math.round(1000 / med) + " fps"); return; } // the TV can't keep up
        state = "frames " + Math.round(1000 / med) + " fps";
      }
    }
    prev = now;
    var f = Math.floor((now - t0) / (1000 / FPS));
    if (f !== g) {
      g = f;
      try { draw(f); } catch (e) { fallBack("error"); return; }
    }
    // during a video or an album, stop once the change of scene is over
    if (still && !change) { running = false; prev = null; return; }
    raf.call(w, tick);
  }
  function wake() { if (!running && !SEEK && mode === "frames") { running = true; prev = null; raf.call(w, tick); } }

  // app.js calls enter() as a scene is built: root the new scene, old the one leaving,
  // moving false for a video, a highlight or an album (they move by themselves).
  function enter(root, old, moving) {
    if (mode !== "frames" || !root) return;
    if (!ambient) buildAmbient();
    if (cur && cur.root !== root) settle(cur.plan);
    if (change && change.old && change.old !== old) { change.old.style.visibility = ""; put(change.old, "", 1); }
    var pl = null;
    if (moving) { try { pl = plan(root); } catch (e) { fallBack("error"); return; } }
    var f0 = SEEK ? 0 : g;
    still = !moving;
    var leaving = old && old.innerHTML ? old : null;
    change = { old: leaving, root: root, f0: f0, oldDone: false };
    cur = pl && pl.items.length ? { root: root, plan: pl, f0: f0 + ENTER } : null;
    try { draw(f0); } catch (e) { fallBack("error"); return; }
    wake();
  }
  function start(root) { enter(root, null, true); }
  function stop(root) { if (cur && (!root || cur.root === root)) cur = null; }

  // Remotion Studio (and the preview script) set the frame themselves: the scene as it
  // comes on after the change, f frames in.
  function seek(f) {
    if (!change && !cur) return false;
    g = f;
    drawAmbient(f);
    if (change) drawChange(change, f);
    if (cur) frame(cur.plan, f - ENTER);
    return true;
  }

  if (doc.body) setMode(mode); else doc.addEventListener("DOMContentLoaded", function () { setMode(mode); });

  w.HECFrames = {
    FPS: FPS, spring: spring, interpolate: interpolate, Easing: Easing, random: random,
    enter: enter, start: start, stop: stop, seek: seek,
    state: function () { return state; },
    on: function () { return mode === "frames"; }
  };
})(window);

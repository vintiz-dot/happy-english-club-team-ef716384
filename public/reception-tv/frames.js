/* HEC reception display: the frame engine (owner, 10 Dec 2026: "use remotion
 * to rebuild all the screens of the tv", then "i want premium animation
 * that's captivating", then "add more animations for emphasis ... elements on
 * the right look wonky").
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
 *      steps back and fades, the new one comes forward, the title in the
 *      header slides up and a gold line draws under it (#fx-wipe).
 *   3. The scene's own parts, marked in its markup (data-fx, several allowed).
 *
 * How a part comes in (one of these):
 *   .rise / .rise.d1-.d5   rises into place, d1-d5 a little later each
 *   slide                  slides in: from the left on the left of the screen, from the right
 *                          on the right, from below in the middle (cards)
 *   row                    a line of a list: a short rise inside its card
 *   pop                    a card springing up with a little overshoot
 *   grow                   grows up from its bottom edge (podium blocks)
 *   stamp                  lands from big to its size, like a rubber stamp (ranks, badges)
 *   drop                   falls in from above and settles with a wobble (the crown)
 *   bob                    drops in, then floats gently for as long as it is shown (Pip)
 *   pulse                  comes in from its side, then breathes a little (a QR code to scan)
 * What draws the eye to it (any of these, with or without the above):
 *   count                  a big number counts up, lands with a punch and a glint; a small one
 *                          only gets the punch; a rating ("5.0★") stays as it is
 *   countup                the same, and it counts up even when small (the podium's points)
 *   words                  its words rise line by line from behind a mask; a gold phrase
 *                          gets a line drawn under it
 *   letters                its characters pop in one after another (rating stars)
 *   sheen                  a band of light passes over it now and then
 *   ring                   rings of gold pulse out from it (scan here)
 *   glint                  small stars twinkle around it
 *   halo                   a glow that swells behind it and keeps breathing
 *   beams                  soft spotlights sweep over it (the podium)
 *   confetti               a burst of gold paper from it, once
 *   bar                    a progress bar fills
 *   nudge                  two small beats every five seconds (a call to act)
 *   hop                    a little jump, then again every seven seconds (faces, as a wave)
 *   data-at="N"            starts N frames later than its .dN says
 *   data-from="1.6"        how big a stamp starts (2.6 if not said; less for a wide part)
 *
 * Nothing tilts in 3D: on a wall of cards the last ones to land (on the right)
 * were caught leaning, and it read as a fault (owner, 10 Dec 2026). Entrances
 * are straight moves, mirrored left and right.
 *
 * Only transform and opacity change per frame (the TV's GPU moves them without
 * repainting), except the few big numbers that count up. Nodes are made when a
 * scene is built, never per frame, and a scene is measured once, after all its
 * nodes are made. Nothing that keeps moving is ever drawn small and grown (this
 * TV blurs that): a QR code only ever breathes around its own size. During a
 * video or a highlight the engine does not touch the scene and stops, so the
 * one video player has the TV to itself. If the TV cannot keep up (fewer than
 * 12 frames a second), the display goes back to the plain CSS rise for the
 * page's life and says so in its report ("css (slow N fps)").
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
  var GLIDE = { damping: 26, stiffness: 90 };     // cards and rows coming in
  var SNAPPY = { damping: 14, stiffness: 140 };   // a small overshoot: tiles, blocks
  var BOUNCY = { damping: 9, stiffness: 120 };    // the crown, Pip, stars
  var PUNCH = { damping: 8, stiffness: 180 };     // a number landing
  var STEP = 4;                                   // frames between .d1, .d2 ... (about 130 ms)
  var ENTER = 9;                                  // the new scene starts this many frames into the change
  // How fast the choreography runs: the change of scene and everything a scene's parts do
  // are written at 30 frames a second and played at TEMPO times that. Owner, 10 Dec 2026,
  // on the preview: "running too fast", so every move takes about half as long again
  // (a card lands in about 0.8 s, a big number counts for 2 s, the gold sweep takes 1.2 s).
  // The stage's light and falling paper keep real time. ?tempo=1 tries another speed.
  var TEMPO = 0.65;
  (function () {
    var m = /[?&]tempo=([\d.]+)/.exec(w.location.search);
    if (m && +m[1] >= 0.2 && +m[1] <= 2) TEMPO = +m[1];
  })();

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
  function hidden(tag, cls, parent) { var e = make(tag, cls, parent); put(e, "", 0); return e; }

  function delayOf(el) {
    var m = /\bd(\d)\b/.exec(el.className || ""), d = m ? +m[1] * STEP : 0;
    var at = el.getAttribute && el.getAttribute("data-at");
    return d + (at ? +at : 0);
  }

  // ------------------------------------------------------------ a number that counts
  // The number goes into its own box (.fx-num), which is given the width of the final number
  // so nothing beside it moves while it counts.
  function wrapNumber(el) {
    if (el.children && el.children.length) return null;
    var text = el.textContent, m = /(\d[\d,]*)(\.\d+)?/.exec(text);
    // a rating ("5.0★") is not counted: "3.6★" on the way would read as a real score
    if (!m || m[2]) return null;
    var pre = text.slice(0, m.index), post = text.slice(m.index + m[0].length);
    el.textContent = "";
    if (pre) el.appendChild(doc.createTextNode(pre));
    var num = make("span", "fx-num", el);
    num.textContent = m[1];
    if (post) el.appendChild(doc.createTextNode(post));
    return { num: num, text: m[1], to: +m[1].replace(/,/g, ""), comma: m[1].indexOf(",") > 0,
      alone: !/\S/.test(pre + post), after: /\S/.test(post) };
  }
  function fmtNumber(n, v) {
    var s = String(Math.round(v));
    return n.comma ? s.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : s;
  }

  // ------------------------------------------------------------ words behind a mask
  // Each word sits in a window as tall as its line; the word rises into it from below.
  // A gold phrase (an element inside the headline) also gets a line to draw under it.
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
        if (/\bgold\b/.test(n.className)) n.__ul = hidden("i", "fx-ul", mb);
        out.push(n);
      }
    }
    return out;
  }
  function splitLetters(el) {
    var text = el.textContent, out = [];
    el.textContent = "";
    for (var i = 0; i < text.length; i++) {
      if (/\s/.test(text.charAt(i))) { el.appendChild(doc.createTextNode(text.charAt(i))); continue; }
      var s = make("span", "fx-l", el);
      s.textContent = text.charAt(i);
      out.push(s);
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
    var orbs = [], sparks = [], rays = [], bokeh = [], i;
    var ORB = [["gold", 300, 140, 1.7], ["blue", 1500, 700, 2.0], ["gold", 1350, 60, 1.2], ["blue", 200, 820, 1.4]];
    for (i = 0; i < ORB.length; i++) orbs.push({ el: make("div", "fx-orb fx-orb-" + ORB[i][0], box), x: ORB[i][1], y: ORB[i][2], s: ORB[i][3], seed: i });
    for (i = 0; i < 3; i++) {
      rays.push({ el: make("div", "fx-ray", box), x: 260 + i * 540, speed: 6 + i * 1.5, phase: i * 2.1 });
    }
    for (i = 0; i < 8; i++) {
      bokeh.push({ el: make("div", "fx-bokeh", box), x: random(i * 11.3) * 1840, y: random(i * 5.7) * 980, s: 0.7 + random(i * 2.9) * 0.9, phase: random(i * 4.1) * 12 });
    }
    for (i = 0; i < 22; i++) {
      sparks.push({ el: make("div", "fx-spark" + (i % 3 ? "" : " big"), box),
        x: random(i * 7.1) * 1920, speed: 0.35 + random(i * 3.3) * 0.7, phase: random(i * 1.9) * 1100, sway: 10 + random(i) * 30, tw: 20 + random(i * 5) * 40 });
    }
    // the gold sweep that carries one scene into the next; it crosses the scenes only, so
    // the header and the ticker stay steady
    var wipe = make("div", "", null);
    wipe.id = "fx-wipe";
    var move = make("div", "fx-wipe-move", wipe);
    make("div", "fx-wipe-band", move);
    make("div", "fx-wipe-glint", move);
    make("div", "fx-wipe-line", move);
    stage.insertBefore(wipe, scenes.nextSibling);
    put(move, "translate3d(-3000px,0,0)", 0);
    // the line that draws under the title in the header
    var line = make("div", "", null);
    line.id = "fx-titleline";
    stage.appendChild(line);
    put(line, "scaleX(0)", 0);
    ambient = { orbs: orbs, sparks: sparks, rays: rays, bokeh: bokeh, wipe: move, line: line, title: doc.getElementById("section-title") };
  }
  function drawAmbient(g) {
    if (!ambient) return;
    var i, o, s, r, b;
    for (i = 0; i < ambient.orbs.length; i++) {
      o = ambient.orbs[i];
      var t = g / FPS + o.seed * 9;
      put(o.el, "translate3d(" + n1(o.x - 320 + Math.sin(t / (7 + o.seed)) * 140) + "px," + n1(o.y - 320 + Math.cos(t / (9 + o.seed)) * 90) + "px,0) scale(" +
        n3(o.s * (1 + 0.08 * Math.sin(t / 5))) + ")", 1);
    }
    for (i = 0; i < ambient.rays.length; i++) {
      r = ambient.rays[i];
      var rt = g / FPS / r.speed + r.phase;
      put(r.el, "translate3d(" + n1(r.x + Math.sin(rt) * 110) + "px,-120px,0) skewX(-18deg)", 0.35 + 0.25 * Math.sin(rt * 1.4));
    }
    for (i = 0; i < ambient.bokeh.length; i++) {
      b = ambient.bokeh[i];
      var bt = g / FPS * 0.35 + b.phase;
      put(b.el, "translate3d(" + n1(b.x + Math.cos(bt) * 45) + "px," + n1(b.y + Math.sin(bt * 0.8) * 30) + "px,0) scale(" + n3(b.s * (0.95 + 0.1 * Math.sin(bt * 1.3))) + ")",
        0.18 + 0.16 * Math.sin(bt * 1.7));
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
  // sweeps over 0-24, the new scene comes forward from ENTER. ch.how: "move" (a scene
  // this engine moves), "still" (an album: it only fades in) or "video" (not touched).
  function drawChange(ch, f) {
    if (!ambient) return;
    if (ch.how !== "video") {
      // at one steady speed: eased, it crossed the screen in four frames and nobody saw it
      var x = interpolate(f, [0, 24], [-1, 1]);
      put(ambient.wipe, f >= 24 ? "translate3d(-3000px,0,0)" : "translate3d(" + n1(x * 1750) + "px,0,0) skewX(-18deg)", f >= 24 ? 0 : 1);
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
      if (ch.root) put(ch.root, s >= 0.999 || ch.how === "still" ? "" : "scale(" + n3(1.045 - 0.045 * s) + ")", Math.min(1, s * 1.8));
    }
    var ts = spring(f - ENTER - 2, SOFT);
    if (ambient.title) put(ambient.title, ts >= 0.999 ? "" : "translate3d(0," + n1((1 - ts) * 34) + "px,0)", ts);
    // the line under the title closes with the old scene, then draws again
    put(ambient.line, "scaleX(" + n3(f <= 9 ? 1 - f / 9 : spring(f - ENTER - 8, GLIDE)) + ")", 0.9);
  }

  // ------------------------------------------------------------ one scene
  var PRIMARY = { rise: 1, slide: 1, row: 1, pop: 1, grow: 1, stamp: 1, drop: 1, bob: 1, pulse: 1 };
  var MOD = { nudge: 1, hop: 1 };

  // Collects what moves in a scene once: makes every node it needs, then measures, then
  // sets sizes. frame(f) afterwards only does arithmetic and writes the values that changed.
  function plan(root) {
    var items = [], i, k, el, it;
    var rise = root.getElementsByClassName("rise"), fx = root.querySelectorAll("[data-fx]"), els = [];
    for (i = 0; i < rise.length; i++) if (!rise[i].getAttribute("data-fx")) els.push([rise[i], ["rise"]]);
    for (i = 0; i < fx.length; i++) {
      var kinds = fx[i].getAttribute("data-fx").split(/\s+/);
      // .rise with only eye-catchers (a sheen, a nudge) still rises
      if (/\brise\b/.test(fx[i].className)) { var has = false; for (k = 0; k < kinds.length; k++) if (PRIMARY[kinds[k]]) has = true; if (!has) kinds.unshift("rise"); }
      els.push([fx[i], kinds]);
    }
    // 1. make the nodes
    for (i = 0; i < els.length; i++) {
      el = els[i][0];
      var ks = els[i][1], at = delayOf(el), mods = [], b, c;
      for (k = 0; k < ks.length; k++) if (MOD[ks[k]]) mods.push(ks[k]);
      for (k = 0; k < ks.length; k++) {
        var kind = ks[k];
        if (!kind || MOD[kind]) continue;
        it = { kind: kind === "countup" ? "count" : kind, el: el, at: at, seed: i * 31 + k, dir: -1, up: kind === "countup" };
        kind = it.kind;
        if (PRIMARY[kind]) { it.mods = mods; mods = []; }
        if (kind === "count") { it.n = wrapNumber(el); if (!it.n) continue; it.star = hidden("i", "fx-star", it.n.num); }
        if (kind === "words") it.words = maskWords(el);
        if (kind === "letters") it.letters = splitLetters(el);
        if (kind === "stamp") it.from = +(el.getAttribute("data-from") || 2.6); // how big it starts (less for a wide part)
        if (kind === "grow") el.style[TO] = "50% 100%";
        if (kind === "bar") el.style[TO] = "0 50%";
        if (kind === "sheen") it.band = el.querySelector(".fx-sheen") || hidden("i", "fx-sheen", el);
        if (kind === "halo") { it.glow = hidden("i", "fx-halo", null); el.insertBefore(it.glow, el.firstChild); }
        if (kind === "ring") it.rings = [hidden("i", "fx-ring", el), hidden("i", "fx-ring", el)];
        if (kind === "beams") { it.beams = []; for (b = 0; b < 3; b++) it.beams.push(hidden("i", "fx-beam", el)); }
        if (kind === "glint") {
          it.stars = []; // around the upper half only: a star over the name below would smudge it
          var R = +(el.getAttribute("data-r") || 120);
          for (b = 0; b < 4; b++) {
            var ang = (195 + b * 42 + random(it.seed + b) * 24) * Math.PI / 180, rr = R * (0.85 + random(it.seed + b * 7) * 0.4);
            it.stars.push({ el: hidden("i", "fx-star" + (b % 2 ? " small" : ""), el), x: Math.cos(ang) * rr, y: Math.sin(ang) * rr });
          }
        }
        if (kind === "confetti") {
          it.bits = [];
          var COL = ["#e2c078", "#f7f1e3", "#f3d58c", "#7fa6e8", "#c9a24f"];
          for (c = 0; c < 48; c++) {
            var bit = hidden("i", "fx-bit" + (c % 4 ? "" : " round"), el);
            bit.style.backgroundColor = COL[c % COL.length];
            var a = -Math.PI / 2 + (random(it.seed + c) - 0.5) * 2.9, v = 7 + random(it.seed + c * 3) * 9;
            it.bits.push({ el: bit, vx: Math.cos(a) * v, vy: Math.sin(a) * v, spin: (random(c * 5.7) - 0.5) * 40, flut: 3 + random(c * 2.3) * 5, sz: 0.7 + random(c * 9.1) * 0.8 });
          }
        }
        items.push(it);
      }
      // a nudge or a hop on a part with no entrance of its own
      if (mods.length) items.push({ kind: "none", el: el, at: at, mods: mods, seed: i, dir: -1 });
    }
    // 2. measure (one layout): which side of the screen, how wide the numbers end, the lines of the words
    var stage = doc.getElementById("stage"), sr = stage && stage.getBoundingClientRect ? stage.getBoundingClientRect() : null;
    for (i = 0; i < items.length; i++) {
      it = items[i];
      if ((it.kind === "slide" || it.kind === "pulse") && sr && sr.width) {
        var r = it.el.getBoundingClientRect(), cx = (r.left + r.width / 2 - sr.left) / sr.width;
        it.dir = it.kind === "pulse" ? (cx > 0.5 ? 1 : -1) : (cx < 0.4 ? -1 : cx > 0.6 ? 1 : 0);
      }
      if (it.mods && it.mods.length) it.amp = Math.min(0.06, 16 / (it.el.offsetWidth || 400));
      if (it.n) {
        var cs = w.getComputedStyle ? w.getComputedStyle(it.el) : null, fs = cs ? parseFloat(cs.fontSize) : NaN;
        it.big = it.up || !(fs < 40); // only the big numbers count up (and a small one that asks: countup); a wall of small ones only lands
        it.wide = 0;
        it.align = !it.n.alone ? (it.n.after ? "right" : "left") : (cs && cs.textAlign === "center" ? "center" : cs && (cs.textAlign === "right" || cs.textAlign === "end") ? "right" : "left");
      }
      if (it.words) {
        var top = null, line = -1;
        for (k = 0; k < it.words.length; k++) {
          var y = it.words[k].parentNode.offsetTop;
          if (top === null || y > top + 4) { line++; top = y; }
          it.words[k].__line = line;
        }
      }
    }
    // a web font still on its way would give the wrong widths: frame() sizes the numbers then
    var late = fontsBusy();
    if (!late) sizeNumbers(items);
    // 3. set the sizes
    var last = 0;
    for (i = 0; i < items.length; i++) {
      it = items[i];
      if (it.n && it.big) {
        it.n.num.style.textAlign = it.align; // its width is set while it counts (frame)
        // the punch grows away from the word beside the number ("980 pts"), not into it
        if (it.align !== "center") it.n.num.style[TO] = it.align === "right" ? "100% 50%" : "0 50%";
      }
      var len = it.kind === "count" ? 70 : it.kind === "words" ? 60 + 4 * it.words.length : it.kind === "confetti" ? 125 : 45;
      last = Math.max(last, it.at + len);
    }
    return { items: items, end: last, late: late };
  }
  function fontsBusy() { var fs = doc.fonts; return !!(fs && fs.status === "loading"); }
  // How wide the box of each counting number must be. Digits differ in width, so a number on
  // its way up can be wider than the one it ends on and run into the word beside it
  // ("484pts"): the box takes the widest the number can get. Four layouts, once a scene.
  function sizeNumbers(items) {
    var pass = [null, "8", "0", "4"], p, i, it, tn, list = [];
    for (i = 0; i < items.length; i++) {
      it = items[i];
      if (!it.n || !it.big || !it.n.num.firstChild || it.n.num.firstChild.nodeType !== 3) continue;
      it.n.num.style.width = ""; it.held = null; it.wide = 0;
      list.push(it);
    }
    for (p = 0; p < pass.length; p++) {
      for (i = 0; i < list.length; i++) list[i].n.num.firstChild.nodeValue = pass[p] ? list[i].n.text.replace(/\d/g, pass[p]) : list[i].n.text;
      for (i = 0; i < list.length; i++) list[i].wide = Math.max(list[i].wide, list[i].n.num.offsetWidth || 0);
    }
    for (i = 0; i < list.length; i++) { tn = list[i].n.num; tn.firstChild.nodeValue = tn.__txt || list[i].n.text; }
  }

  // The eye-catchers that ride on a part's own movement: a transform to add, or "".
  function modsOf(it, t) {
    var out = "", m = it.mods, c;
    if (!m) return out;
    for (var i = 0; i < m.length; i++) {
      if (m[i] === "nudge" && t >= 60) {
        // two quick beats, like a heart; it grows by the same few pixels whatever its
        // width and never turns (a wide card that turned looked crooked at its right end)
        c = (t - 60) % 150;
        if (c < 26) out += " scale(" + n3(1 + it.amp * (c < 13 ? Math.sin(Math.PI * c / 13) : 0.6 * Math.sin(Math.PI * (c - 13) / 13))) + ")";
      }
      if (m[i] === "hop" && t >= 70) {
        c = (t - 70) % 210;
        if (c < 16) out += " translate3d(0," + n1(-18 * Math.sin(Math.PI * c / 16)) + "px,0)";
      }
    }
    return out;
  }
  function star(el, x, y, k, turn) {
    put(el, "translate3d(" + n1(x) + "px," + n1(y) + "px,0) scale(" + n3(k) + ") rotate(" + n1(turn) + "deg)", k);
  }

  function frame(pl, f) {
    var its = pl.items;
    if (pl.late && !fontsBusy()) { pl.late = false; sizeNumbers(its); }
    for (var i = 0; i < its.length; i++) {
      var it = its[i], el = it.el, t = f - it.at, s, q, c, j, tf = null, op = 1;
      switch (it.kind) {
        case "none":
          tf = "";
          break;
        case "rise":
          s = spring(t, GLIDE);
          tf = s >= 0.999 ? "" : "translate3d(0," + n1((1 - s) * 44) + "px,0)";
          op = Math.min(1, s * 1.5);
          break;
        case "slide":
          s = spring(t, GLIDE);
          tf = s >= 0.999 ? "" : "translate3d(" + n1((1 - s) * 80 * it.dir) + "px," + (it.dir ? 0 : n1((1 - s) * 44)) + "px,0)";
          op = Math.min(1, s * 1.6);
          break;
        case "row":
          // a line of a list: a short rise inside its card, so it never crosses the card's edge
          s = spring(t, GLIDE);
          tf = s >= 0.999 ? "" : "translate3d(0," + n1((1 - s) * 22) + "px,0)";
          op = Math.min(1, s * 1.6);
          break;
        case "pop":
          s = spring(t, SNAPPY);
          q = spring(t, GLIDE);
          tf = s >= 0.999 && t > 45 ? "" : "translate3d(0," + n1((1 - q) * 56) + "px,0) scale(" + n3(0.86 + 0.14 * s) + ")";
          op = Math.min(1, q * 1.7);
          break;
        case "grow":
          s = spring(t, SNAPPY);
          tf = s >= 0.999 && t > 45 ? "" : "scaleY(" + Math.max(0.001, n3(s)) + ")";
          break;
        case "stamp":
          // lands from big in 7 frames, then a small settle
          q = interpolate(t, [0, 7], [0, 1], Easing["in"]);
          s = spring(t - 7, PUNCH);
          tf = t > 45 ? "" : "scale(" + n3(t < 7 ? it.from - (it.from - 1) * q : 1 + 0.1 * (1 - s)) + ")";
          op = Math.min(1, q * 2.5);
          break;
        case "drop":
          s = spring(t, BOUNCY);
          tf = "translate3d(0," + n1((1 - s) * -260 + Math.sin(Math.max(0, t - 30) / 20) * 5) + "px,0) rotate(" + n1((1 - s) * -40) + "deg)";
          op = Math.min(1, s * 2);
          break;
        case "bob":
          s = spring(t, BOUNCY);
          tf = "translate3d(0," + n1(Math.sin(Math.max(0, t) / 22) * 10 + (1 - s) * -80) + "px,0) rotate(" + n1(Math.sin(Math.max(0, t) / 31) * 2) + "deg)";
          op = Math.min(1, s * 1.5);
          break;
        case "pulse":
          // comes in from its side at its own size, then breathes 2% (never drawn small and grown)
          q = spring(t, GLIDE);
          tf = "translate3d(" + n1((1 - q) * 110 * it.dir) + "px,0,0) scale(" + n3(1 + 0.02 * Math.sin(Math.max(0, t - 30) / 12)) + ")";
          op = Math.min(1, q * 1.6);
          break;
        case "count":
          var n = it.n, land = it.big ? 44 : 12, txt = n.text;
          if (it.big && t < land) txt = fmtNumber(n, interpolate(t, [4, land], [0, n.to], Easing.out));
          if (n.num.__txt !== txt) {
            n.num.__txt = txt;
            if (n.num.firstChild && n.num.firstChild.nodeType === 3) n.num.firstChild.nodeValue = txt; else n.num.insertBefore(doc.createTextNode(txt), n.num.firstChild);
          }
          // the landing: a punch, and on a big number a glint at its corner
          q = t - land;
          // the box keeps the final number's width only while it counts: a font that loads
          // late must not leave the number in a box measured with another font
          if (it.big && it.wide && it.held !== (q <= 40)) { it.held = q <= 40; n.num.style.width = it.held ? it.wide + "px" : ""; }
          c = q < 0 || q > 40 ? 0 : interpolate(q, [0, 3], [0, 1]) * (1 - spring(q - 3, PUNCH));
          put(n.num, c ? "scale(" + n3(1 + (it.big ? 0.16 : 0.1) * c) + ")" : "", 1);
          if (it.big) {
            c = q < 0 || q > 22 ? 0 : Math.sin(Math.PI * q / 22);
            star(it.star, 0, 0, c, q * 6);
          }
          break;
        case "words":
          for (j = 0; j < it.words.length; j++) {
            var wd = it.words[j], wt = t - wd.__line * 6 - j * 1.2;
            s = spring(wt, GLIDE);
            put(wd, s >= 0.999 ? "" : "translate3d(0," + n1((1 - s) * 110) + "%,0) rotate(" + n1((1 - s) * 6) + "deg)", wt > 0 ? 1 : 0);
            if (wd.__ul) put(wd.__ul, "scaleX(" + n3(spring(wt - 16, GLIDE)) + ")", wt > 16 ? 1 : 0);
          }
          break;
        case "letters":
          for (j = 0; j < it.letters.length; j++) {
            s = spring(t - j * 3, BOUNCY);
            put(it.letters[j], s >= 0.999 && t - j * 3 > 60 ? "" : "scale(" + n3(0.2 + 0.8 * s) + ") rotate(" + n1((1 - s) * -70) + "deg)", Math.min(1, s * 2));
          }
          break;
        case "bar":
          s = spring(t, GLIDE);
          put(el, s >= 0.999 ? "" : "scaleX(" + Math.max(0.001, n3(s)) + ")", 1);
          break;
        case "ring":
          for (j = 0; j < 2; j++) {
            q = t - 24 - j * 36;
            c = q < 0 ? 0 : (q % 72) / 72;
            put(it.rings[j], "scale(" + n3(1 + 0.2 * c) + ")", q < 0 ? 0 : (1 - c) * 0.75);
          }
          break;
        case "glint":
          for (j = 0; j < it.stars.length; j++) {
            q = t - j * 20;
            c = q < 0 ? 0 : (q % 80) / 80;
            star(it.stars[j].el, it.stars[j].x, it.stars[j].y, c < 0.5 ? Math.sin(Math.PI * c / 0.5) : 0, c * 180);
          }
          break;
        case "halo":
          s = spring(t, SOFT);
          put(it.glow, "scale(" + n3(0.4 + 0.6 * s + 0.08 * Math.sin(Math.max(0, t) / 14)) + ")", s * (0.75 + 0.25 * Math.sin(Math.max(0, t) / 9)));
          break;
        case "beams":
          for (j = 0; j < it.beams.length; j++) {
            q = interpolate(t, [j * 6, j * 6 + 24], [0, 1], Easing.out);
            put(it.beams[j], "rotate(" + n1((j - 1) * 22 + Math.sin((Math.max(0, t) + j * 40) / 38) * 12) + "deg)", q * (0.8 + 0.2 * Math.sin((t + j * 17) / 23)));
          }
          break;
        case "confetti":
          // paper falls at its real speed whatever the tempo: slowed, it hung in the air
          var ct = t / TEMPO;
          for (j = 0; j < it.bits.length; j++) {
            var bt = it.bits[j];
            if (ct <= 0 || ct > 120) { put(bt.el, "translate3d(0,0,0)", 0); continue; }
            // thrown up, slowed by the air, pulled down, fluttering side to side
            var drag = (1 - Math.pow(0.94, ct)) / 0.06;
            var bx = bt.vx * drag * 1.6 + Math.sin(ct / bt.flut) * 14, by = bt.vy * drag + 0.11 * ct * ct;
            put(bt.el, "translate3d(" + n1(bx) + "px," + n1(by) + "px,0) rotate(" + n1(bt.spin * ct) + "deg) rotateX(" + n1(ct * 17) + "deg) scale(" + n3(bt.sz) + ")",
              interpolate(ct, [0, 4, 80, 120], [0, 1, 1, 0]));
          }
          break;
        case "sheen":
          // every 6 seconds a band of light crosses, taking 1 second
          c = (t - 30) % 180;
          put(it.band, "translate3d(" + n1(interpolate(c, [0, 30], [-120, 260], Easing.inOut)) + "%,0,0) skewX(-20deg)", t < 30 ? 0 : (c < 30 ? 1 : 0));
          break;
      }
      if (tf !== null) put(el, (tf + modsOf(it, t)).replace(/^ /, ""), op);
    }
  }

  // ------------------------------------------------------------ the loop
  var raf = w.requestAnimationFrame || w.webkitRequestAnimationFrame;
  var SEEK = /[?&]frames=seek/.test(w.location.search);
  var mode = (raf || SEEK) ? "frames" : "css";
  var state = "frames";
  var cur = null;      // the scene: { root, plan, f0 }
  var change = null;   // the change of scene: { old, root, f0, how }
  var still = false;   // a video, a highlight or an album is on: nothing of ours moves
  var g = 0;           // frames since the page started (the stage's light)
  var t0 = null, prev = null, running = false;
  var gaps = [], slow = 0;

  function setMode(m, why) {
    mode = m;
    state = m === "css" ? "css" + (why ? " (" + why + ")" : "") : "frames";
    var b = doc.body;
    if (b) b.className = (b.className.replace(/\bfx-(frames|css)\b/g, "") + " fx-" + m).replace(/^\s+/, "");
  }

  // Everything in its final place, the extras gone (when the display goes back to CSS).
  function settle(pl) {
    var i, j, it;
    for (i = 0; i < pl.items.length; i++) {
      it = pl.items[i];
      if (it.n) { if (it.n.num.firstChild) it.n.num.firstChild.nodeValue = it.n.text; it.n.num.style.width = ""; put(it.n.num, "", 1); put(it.star, "", 0); }
      if (it.words) for (j = 0; j < it.words.length; j++) { put(it.words[j], "", 1); if (it.words[j].__ul) put(it.words[j].__ul, "", 1); }
      if (it.letters) for (j = 0; j < it.letters.length; j++) put(it.letters[j], "", 1);
      if (it.band) put(it.band, "", 0);
      if (it.glow) put(it.glow, "", 0);
      if (it.rings) for (j = 0; j < it.rings.length; j++) put(it.rings[j], "", 0);
      if (it.beams) for (j = 0; j < it.beams.length; j++) put(it.beams[j], "", 0);
      if (it.stars) for (j = 0; j < it.stars.length; j++) put(it.stars[j].el, "", 0);
      if (it.bits) for (j = 0; j < it.bits.length; j++) put(it.bits[j].el, "", 0);
      put(it.el, "", 1);
    }
  }
  function fallBack(why) {
    if (cur) settle(cur.plan);
    if (change) { if (change.old) { change.old.style.visibility = ""; put(change.old, "", 1); } if (change.root && change.how !== "video") put(change.root, "", 1); }
    if (ambient) { put(ambient.wipe, "translate3d(-3000px,0,0)", 0); put(ambient.line, "", 0); if (ambient.title) put(ambient.title, "", 1); }
    cur = null; change = null; running = false;
    setMode("css", why);
  }

  // One step: the stage's light, the change of scene, the scene itself.
  function draw(f) {
    if (!still) drawAmbient(f);
    if (change) {
      var cf = (f - change.f0) * TEMPO;
      drawChange(change, cf);
      if (cf > 50) change = null;
    }
    if (cur) frame(cur.plan, (f - cur.f0) * TEMPO - ENTER);
  }

  function tick(now) {
    if (mode !== "frames") { running = false; return; }
    if (t0 === null) t0 = now;
    var gap = prev === null ? 0 : now - prev;
    prev = now;
    // a hidden tab or a paused page is not a slow TV
    if (gap > 0 && gap < 1000 && !still) {
      if (gaps.length < 60) {
        gaps.push(gap);
        if (gaps.length === 60) {
          var srt = gaps.slice().sort(function (a, b) { return a - b; }), med = srt[30];
          if (med > 1000 / 12) { fallBack("slow " + Math.round(1000 / med) + " fps"); return; } // the TV can't keep up
          state = "frames " + Math.round(1000 / med) + " fps";
        }
      } else {
        // later scenes too: three seconds of frames slower than 11 a second
        slow = gap > 90 ? slow + 1 : Math.max(0, slow - 1);
        if (slow > 33) { fallBack("slow scene"); return; }
      }
    }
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

  // app.js calls enter() as a scene is built: root the new scene, old the one leaving, how
  // "move" (the engine moves its parts), "still" (an album: it moves by itself) or "video"
  // (a video or a highlight: the scene is not touched at all).
  function enter(root, old, how) {
    if (mode !== "frames" || !root) return;
    how = how === true || how === undefined ? "move" : how === false ? "still" : how;
    if (!ambient) buildAmbient();
    if (change && change.old && change.old !== old) { change.old.style.visibility = ""; put(change.old, "", 1); }
    var pl = null;
    if (how === "move") { try { pl = plan(root); } catch (e) { fallBack("error"); return; } }
    var f0 = SEEK ? 0 : g;
    still = how !== "move";
    change = { old: old && old.innerHTML && how !== "video" ? old : null, root: root, f0: f0, how: how, oldDone: false };
    // the scene before keeps the pose it has while it leaves; only the new one is moved
    cur = pl && pl.items.length ? { root: root, plan: pl, f0: f0 } : null;
    try { draw(f0); } catch (e2) { fallBack("error"); return; }
    wake();
  }
  function start(root) { enter(root, null, "move"); }
  function stop(root) { if (cur && (!root || cur.root === root)) cur = null; }

  // Remotion Studio (and the preview script) set the frame themselves: the scene as it
  // comes on after the change, f frames in.
  function seek(f) {
    if (!change && !cur) return false;
    g = f;
    drawAmbient(f);
    if (change) drawChange(change, f * TEMPO);
    if (cur) frame(cur.plan, f * TEMPO - ENTER);
    return true;
  }

  if (doc.body) setMode(mode); else doc.addEventListener("DOMContentLoaded", function () { setMode(mode); });

  w.HECFrames = {
    FPS: FPS, TEMPO: TEMPO, spring: spring, interpolate: interpolate, Easing: Easing, random: random,
    enter: enter, start: start, stop: stop, seek: seek,
    state: function () { return state; },
    on: function () { return mode === "frames"; }
  };
})(window);

/* HEC reception display: twenty 10-second animations, shuffled into the loop
 * (owner, 9 Dec 2026: "10 seconds animations, 20 different types, then
 * shuffle it. I want to keep eyes longer on the TV").
 *
 * ES5 ONLY (Chromium 38 on the reception TV; `npx acorn@8.14.0 --ecma5`).
 *
 * No media element. This TV plays ONE video or audio at a time, so every
 * animation is plain HTML moved by CSS animations of transform and opacity,
 * which the TV's compositor runs smoothly. music.js and #keepawake are never
 * touched, so the music keeps playing under them.
 *
 * How it moves (Remotion's rule, for an old browser): every animation is a
 * pure function of time. Each moving element gets keys [time, value, easing]
 * per property; Clip compiles them once into one @-webkit-keyframes rule per
 * element spanning the whole 10 s, sampling springs and curves at 30 Hz and
 * dropping every sample a straight line already gives. The same timeline can
 * be frozen at any instant, which is how scripts/reception-motion-render.mjs
 * records the previews frame by frame.
 *
 * Springs follow the repo's apple-design skill: critically damped (no
 * overshoot) for anything that simply appears; bounce only where something
 * is dropped, thrown or hops. Pip only moves as a whole: never rotated or
 * stretched (docs/MASCOT.md).
 *
 * The words, puzzles and lines are in motion-content.js.
 */
(function (root) {
  "use strict";

  var W = 1920, H = 880, DUR = 10, STEP = 1 / 30;
  var C = root.HEC_MOTION_CONTENT || {};
  var seq = 0;

  // ------------------------------------------------------------ easing
  function bezier(x1, y1, x2, y2) {
    function A(a, b) { return 1 - 3 * b + 3 * a; }
    function B(a, b) { return 3 * b - 6 * a; }
    function calc(t, a, b) { return ((A(a, b) * t + B(a, b)) * t + 3 * a) * t; }
    function slope(t, a, b) { return 3 * A(a, b) * t * t + 2 * B(a, b) * t + 3 * a; }
    return function (x) {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      var t = x, i, d, s;
      for (i = 0; i < 8; i++) {
        d = calc(t, x1, x2) - x;
        if (Math.abs(d) < 1e-6) break;
        s = slope(t, x1, x2);
        if (Math.abs(s) < 1e-6) break;
        t -= d / s;
      }
      if (t < 0 || t > 1 || Math.abs(calc(t, x1, x2) - x) > 1e-4) {
        var lo = 0, hi = 1;
        t = x;
        for (i = 0; i < 40; i++) {
          d = calc(t, x1, x2);
          if (Math.abs(d - x) < 1e-6) break;
          if (d < x) lo = t; else hi = t;
          t = (lo + hi) / 2;
        }
      }
      return calc(t, y1, y2);
    };
  }
  function lin(u) { return u; }
  // A spring released from rest, damping ratio z, stretched so it has
  // settled (within 0.2 %) at the end of its segment.
  function spring(z) {
    var x = function (t) {
      if (z >= 1) return 1 - Math.exp(-t) * (1 + t);
      var wd = Math.sqrt(1 - z * z);
      return 1 - Math.exp(-z * t) * (Math.cos(wd * t) + (z / wd) * Math.sin(wd * t));
    };
    var T = 0, t;
    for (t = 0; t < 60; t += 0.02) if (Math.abs(1 - x(t)) > 0.002) T = t;
    T += 0.02;
    return function (u) { return u <= 0 ? 0 : u >= 1 ? 1 : x(u * T); };
  }
  // Something dropped on a floor: it never goes through it.
  function bounce(u) {
    var n = 7.5625, d = 2.75;
    if (u < 1 / d) return n * u * u;
    if (u < 2 / d) { u -= 1.5 / d; return n * u * u + 0.75; }
    if (u < 2.5 / d) { u -= 2.25 / d; return n * u * u + 0.9375; }
    u -= 2.625 / d;
    return n * u * u + 0.984375;
  }
  var EO = bezier(0.16, 1, 0.3, 1);         // quick start, long soft landing
  var EIO = bezier(0.65, 0, 0.35, 1);       // from rest to rest
  var EI = bezier(0.55, 0, 0.9, 0.4);       // gathers speed: things leaving
  var UP = bezier(0.25, 0.46, 0.45, 0.94);  // thrown up: slows at the top
  var DOWN = bezier(0.55, 0.085, 0.68, 0.53); // falling: speeds up
  var SP = spring(1);       // critically damped: settles, no overshoot
  var SPB = spring(0.72);   // a little bounce: hops, throws, landings
  var SPP = spring(0.45);   // a playful pop

  // ------------------------------------------------------------ the compiler
  var PROPS = ["x", "y", "s", "sx", "sy", "r", "rx", "ry", "o"];
  var TOL = { x: 0.6, y: 0.6, s: 0.003, sx: 0.003, sy: 0.003, r: 0.25, rx: 0.4, ry: 0.4, o: 0.008 };
  var BASE = { x: 0, y: 0, s: 1, sx: 1, sy: 1, r: 0, rx: 0, ry: 0, o: 1 };

  // stable: equal times keep their order (a jump is two keys at one time)
  function isort(a) {
    for (var i = 1; i < a.length; i++) {
      var v = a[i], j = i - 1;
      while (j >= 0 && a[j][0] > v[0]) { a[j + 1] = a[j]; j--; }
      a[j + 1] = v;
    }
    return a;
  }
  function valueAt(keys, t) {
    var n = keys.length, i, a, b;
    if (t < keys[0][0]) return keys[0][1];
    for (i = 1; i < n; i++) {
      if (t < keys[i][0]) {
        a = keys[i - 1]; b = keys[i];
        return a[1] + (b[1] - a[1]) * (b[2] || lin)((t - a[0]) / (b[0] - a[0]));
      }
    }
    return keys[n - 1][1];
  }
  function r2(v) { return Math.round(v * 100) / 100; }
  function r4(v) { return Math.round(v * 10000) / 10000; }

  // One element's keys -> the body of its @-webkit-keyframes rule.
  function compileItem(tr, dur) {
    var props = [], keys = {}, ts = [0, dur], i, j, k, p, ks, list;
    for (i = 0; i < PROPS.length; i++) {
      p = PROPS[i];
      if (!tr[p] || !tr[p].length) continue;
      list = [];
      for (j = 0; j < tr[p].length; j++) list.push([Math.max(0, Math.min(dur, tr[p][j][0])), tr[p][j][1], tr[p][j][2]]);
      keys[p] = isort(list);
      props.push(p);
    }
    if (!props.length) return "";
    for (i = 0; i < props.length; i++) {
      ks = keys[props[i]];
      for (j = 0; j < ks.length; j++) {
        ts.push(ks[j][0]);
        if (!j) continue;
        if (ks[j][0] === ks[j - 1][0]) { ts.push(Math.max(0, ks[j][0] - 0.002)); continue; } // a jump
        if (ks[j][2] && ks[j][2] !== lin && ks[j][1] !== ks[j - 1][1]) {
          for (k = ks[j - 1][0] + STEP; k < ks[j][0] - 1e-6; k += STEP) ts.push(k);
        }
      }
    }
    ts.sort(function (a, b) { return a - b; });
    var uniq = [];
    for (i = 0; i < ts.length; i++) if (!uniq.length || ts[i] - uniq[uniq.length - 1] > 0.0005) uniq.push(ts[i]);
    ts = uniq;
    var vals = {};
    for (i = 0; i < props.length; i++) {
      p = props[i]; vals[p] = [];
      for (j = 0; j < ts.length; j++) vals[p].push(valueAt(keys[p], ts[j]));
    }
    // keep only the samples a straight line between kept ones would miss
    var keep = [0], a = 0, n = ts.length, ok, u, v, q;
    for (j = 2; j < n; j++) {
      ok = j - a <= 90;
      for (i = a + 1; ok && i < j; i++) {
        u = (ts[i] - ts[a]) / (ts[j] - ts[a]);
        for (q = 0; q < props.length; q++) {
          p = props[q];
          v = vals[p][a] + (vals[p][j] - vals[p][a]) * u;
          if (Math.abs(v - vals[p][i]) > TOL[p]) { ok = false; break; }
        }
      }
      if (!ok) { keep.push(j - 1); a = j - 1; }
    }
    if (n > 1) keep.push(n - 1);
    var moves = false, three = !!(keys.rx || keys.ry), out = "";
    for (i = 0; i < props.length; i++) if (props[i] !== "o") moves = true;
    for (k = 0; k < keep.length; k++) {
      j = keep[k];
      var g = function (name) { return vals[name] ? vals[name][j] : BASE[name]; };
      var d = [];
      if (moves) {
        var s = g("s");
        d.push("-webkit-transform:" + (three ? "perspective(1400px) " : "") + "translate3d(" + r2(g("x")) + "px," + r2(g("y")) + "px,0)" +
          (three ? " rotateX(" + r2(g("rx")) + "deg) rotateY(" + r2(g("ry")) + "deg)" : "") +
          " rotate(" + r2(g("r")) + "deg) scale(" + r4(g("sx") * s) + "," + r4(g("sy") * s) + ")");
      }
      if (vals.o) d.push("opacity:" + r4(Math.max(0, Math.min(1, vals.o[j]))));
      out += r4(ts[j] / dur * 100) + "%{" + d.join(";") + "}";
    }
    return out;
  }

  // A clip: the moving elements of one animation and their keys.
  function Clip(rootEl, dur) {
    this.root = rootEl; this.dur = dur || DUR; this.items = []; this.ticks = [];
    this.id = "hm" + (++seq) + "x" + Math.floor(Math.random() * 1e6).toString(36);
    this.timer = null; this.style = null;
  }
  Clip.prototype.a = function (el, tr) { if (el && tr) this.items.push({ el: el, tr: tr }); return el; };
  // Words that change with time (counters): fn(t) runs 20 times a second.
  Clip.prototype.tick = function (fn) { this.ticks.push(fn); };
  Clip.prototype.run = function (t) {
    for (var i = 0; i < this.ticks.length; i++) { try { this.ticks[i](t); } catch (e) {} }
  };
  Clip.prototype.css = function () {
    var css = [], i, body;
    this.names = [];
    for (i = 0; i < this.items.length; i++) {
      body = compileItem(this.items[i].tr, this.dur);
      this.names.push(body ? this.id + "_" + i : null);
      if (body) css.push("@-webkit-keyframes " + this.id + "_" + i + "{" + body + "}");
    }
    return css.join("\n");
  };
  // at: start that many seconds in (the admin preview joining the TV part-way).
  // manual: no clock of its own (previews are recorded frame by frame).
  Clip.prototype.start = function (at, manual) {
    at = Math.max(0, Math.min(this.dur, at || 0));
    var st = document.createElement("style"), i, v, es, self = this;
    st.type = "text/css";
    st.appendChild(document.createTextNode(this.css()));
    (document.head || document.getElementsByTagName("head")[0]).appendChild(st);
    this.style = st;
    for (i = 0; i < this.items.length; i++) {
      if (!this.names[i]) continue;
      v = this.names[i] + " " + this.dur + "s linear " + (-at) + "s 1 normal both";
      es = this.items[i].el.style;
      es.webkitAnimation = v;
      es.animation = v;
    }
    this.run(at);
    if (!manual && this.ticks.length) {
      var t0 = Date.now() - at * 1000;
      this.timer = setInterval(function () { self.run((Date.now() - t0) / 1000); }, 50);
    }
  };
  Clip.prototype.stop = function () {
    clearInterval(this.timer);
    this.timer = null;
    var st = this.style;
    this.style = null;
    // the scene fades out for 0.9 s after this: keep it moving until it has gone
    if (st) setTimeout(function () { if (st.parentNode) st.parentNode.removeChild(st); }, 1600);
  };

  // ------------------------------------------------------------ keys, quickly
  function merge() {
    var out = {}, i, p, j;
    for (i = 0; i < arguments.length; i++) {
      var tr = arguments[i];
      if (!tr) continue;
      for (p in tr) {
        if (!tr.hasOwnProperty(p)) continue;
        if (!out[p]) out[p] = [];
        for (j = 0; j < tr[p].length; j++) out[p].push(tr[p][j]);
      }
    }
    return out;
  }
  // in: rise and fade (critically damped)
  function fadeUp(t, d, dy) { d = d || 0.6; return { o: [[t, 0], [t + d * 0.6, 1, EO]], y: [[t, dy == null ? 34 : dy], [t + d, 0, EO]] }; }
  function fadeIn(t, d) { return { o: [[t, 0], [t + (d || 0.5), 1, EO]] }; }
  function fadeOut(t, d) { return { o: [[t, 1], [t + (d || 0.4), 0, EI]] }; }
  // pop: grows from `from` with a spring
  function pop(t, d, ease, from) {
    return { s: [[t, from == null ? 0.4 : from], [t + (d || 0.6), 1, ease || SPB]], o: [[t, 0], [t + 0.16, 1, EO]] };
  }
  function hop(t, h, d) { d = d || 0.6; return { y: [[t, 0], [t + d * 0.32, -h, UP], [t + d, 0, SPB]] }; }

  // ------------------------------------------------------------ elements
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function mk(parent, cls, css, html, tag) {
    var e = document.createElement(tag || "div");
    if (cls) e.className = cls;
    if (css) e.style.cssText = css;
    if (html != null) e.innerHTML = html;
    parent.appendChild(e);
    return e;
  }
  function px(x, y, w, h) {
    return "left:" + Math.round(x) + "px;top:" + Math.round(y) + "px" + (w != null ? ";width:" + Math.round(w) + "px" : "") + (h != null ? ";height:" + Math.round(h) + "px" : "");
  }
  // A centred line of words, each word its own element so it can move.
  function words(c, parent, text, y, css, cls, t0, stepS, gold) {
    var line = mk(parent, "ab mo-line " + (cls || ""), "top:" + Math.round(y) + "px;" + (css || ""));
    var ws = String(text).split(" "), out = [], i;
    for (i = 0; i < ws.length; i++) {
      var g = gold && gold(ws[i], i);
      var s = mk(line, "mw" + (g ? " gold" : ""), "", esc(ws[i]), "span");
      if (i < ws.length - 1) line.appendChild(document.createTextNode(" "));
      if (t0 != null) c.a(s, fadeUp(t0 + i * (stepS || 0.08), 0.6, 26));
      out.push(s);
    }
    return { line: line, words: out };
  }
  // English line and its Vietnamese line, rising together
  function say(c, parent, en, vi, y, t, sizeEn, sizeVi, w) {
    var x = w ? (W - w) / 2 : 0;
    var box = mk(parent, "ab mo-say", px(x, y, w || W) + ";text-align:center");
    var a = mk(box, "en", "font-size:" + (sizeEn || 44) + "px", esc(en));
    var b = vi ? mk(box, "vi", "font-size:" + (sizeVi || 30) + "px", esc(vi)) : null;
    c.a(a, fadeUp(t, 0.6));
    if (b) c.a(b, fadeUp(t + 0.3, 0.6));
    return box;
  }
  // a full-screen layer: sparks made into it fly behind what is built after it
  function layer(parent) { return mk(parent, "ab", px(0, 0, W, H)); }

  // The quiet backdrop every animation stands on: two soft glows drifting
  // and a little gold dust rising. Big things move slowly (apple-design:
  // no fast full-screen motion).
  function backdrop(c, rootEl, rnd) {
    var g1 = mk(rootEl, "ab mo-glow gold", px(-260, -320, 1100, 1100));
    var g2 = mk(rootEl, "ab mo-glow blue", px(1100, 160, 1100, 1100));
    c.a(g1, { x: [[0, 0], [DUR, 160]], y: [[0, 0], [DUR, 70]], o: [[0, 0], [1.2, 1, EO]] });
    c.a(g2, { x: [[0, 0], [DUR, -140]], y: [[0, 0], [DUR, -90]], o: [[0, 0], [1.2, 1, EO]] });
    for (var i = 0; i < 10; i++) {
      var d = mk(rootEl, "ab mo-dust", px(rnd() * W, 300 + rnd() * 600, 0, 0));
      var t = rnd() * 3, life = 5 + rnd() * 4, rise = 160 + rnd() * 220;
      d.style.width = d.style.height = Math.round(4 + rnd() * 6) + "px";
      c.a(d, { y: [[t, 0], [Math.min(DUR, t + life), -rise]], o: [[t, 0], [t + 1, 0.7], [Math.min(DUR, t + life), 0, EI]] });
    }
  }
  // 3, 2, 1 in a gold ring
  function countdown(c, parent, cx, cy, t0, n) {
    var ring = mk(parent, "ab mo-cd", px(cx - 70, cy - 70, 140, 140));
    c.a(ring, merge(pop(t0 - 0.35, 0.55, SP, 0.6), { s: [[t0 + n, 1], [t0 + n + 0.35, 0.6, EI]], o: [[t0 + n, 1], [t0 + n + 0.35, 0, EI]] }));
    for (var i = 0; i < n; i++) {
      var num = mk(ring, "mo-cdn", "", String(n - i));
      var ti = t0 + i;
      c.a(num, { s: [[ti, 0.3], [ti + 0.5, 1, SPB]], o: [[ti, 0], [ti + 0.1, 1], [ti + 0.75, 1], [ti + 0.98, 0, EI]] });
    }
    return ring;
  }
  // sparks flying out of a point
  function burst(c, parent, cx, cy, n, t0, rnd, o) {
    o = o || {};
    var cls = o.cls || "mo-spark", dur = o.dur || 1.1, g = o.gravity || 0;
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2 + rnd() * 0.5, sp = (o.speed || 520) * (0.55 + rnd() * 0.6);
      var vx = Math.cos(a) * sp, vy = Math.sin(a) * sp - (o.up || 0) * (0.6 + rnd() * 0.6);
      var p = mk(parent, "ab " + cls + (o.colors ? " " + o.colors[i % o.colors.length] : ""), px(cx - 9, cy - 9));
      var life = dur * (0.75 + rnd() * 0.5), spin = (rnd() - 0.5) * 900, xs = [], ys = [], rs = [], k;
      for (k = 0; k <= 10; k++) {
        var tau = life * k / 10, tt = t0 + tau;
        // air slows the sideways drift; gravity pulls down
        xs.push([tt, vx * (1 - Math.exp(-2.2 * tau)) / 2.2]);
        ys.push([tt, vy * (1 - Math.exp(-2.2 * tau)) / 2.2 + 0.5 * g * tau * tau]);
        rs.push([tt, spin * tau + (o.tilt ? 45 : 0)]);
      }
      c.a(p, { x: xs, y: ys, r: rs, s: [[t0, 0.4], [t0 + 0.2, 1, EO], [t0 + life * 0.7, 1], [t0 + life, 0.3, EI]],
        o: [[t0, 0], [t0 + 0.05, 1], [t0 + life * 0.6, 1], [t0 + life, 0, EI]] });
    }
  }
  // a child's photo, or their initials when there is none (as app.js photo())
  function initials(name) {
    var p = String(name || "?").replace(/^\s+|\s+$/g, "").split(/\s+/);
    var a = p[p.length - 1] || "?";
    return (p.length > 1 ? p[0].charAt(0) : "") + a.charAt(0);
  }
  function bgUrl(u) { return "url(" + String(u || "").replace(/["'()\\s]/g, function (ch) { return encodeURIComponent(ch); }) + ")"; }
  function face(person, size) {
    var pic = person && person.photo ? '<div class="pic" style="background-image:' + bgUrl(person.photo) + '"></div>' : "";
    return '<div class="ini" style="font-size:' + Math.round(size * 0.36) + 'px">' + esc(initials(person && person.name)) + "</div>" + pic;
  }
  // drawn, not typed: the TV's fonts may not have a crown character
  var CROWN = '<svg viewBox="0 0 120 100" width="100%" height="100%"><path d="M12 78 L18 30 L42 56 L60 18 L78 56 L102 30 L108 78 Z" fill="#e2c078" stroke="#b8893d" stroke-width="4" stroke-linejoin="round"/>' +
    '<rect x="12" y="78" width="96" height="14" rx="4" fill="#d9b469" stroke="#b8893d" stroke-width="3"/>' +
    '<circle cx="18" cy="27" r="8" fill="#f7f1e3"/><circle cx="60" cy="15" r="8" fill="#f7f1e3"/><circle cx="102" cy="27" r="8" fill="#f7f1e3"/></svg>';
  function fmt(n) { return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  function ranked(f) {
    var out = [], l = (f && f.leaderboard) || [];
    for (var i = 0; i < l.length; i++) if (l[i] && l[i].rank != null && l[i].name) out.push(l[i]);
    return out;
  }
  // a seeded random number generator, so a preview and the TV agree
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul ? Math.imul(t ^ (t >>> 15), t | 1) : ((t ^ (t >>> 15)) * (t | 1)) >>> 0;
      t ^= t + (Math.imul ? Math.imul(t ^ (t >>> 7), t | 61) : ((t ^ (t >>> 7)) * (t | 61)) >>> 0);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0; } return h; }

  // Hanoi wall clock (UTC+7) at ms, or at the preview's ?at=HH:MM
  function hanoi(ms) {
    var d = new Date((ms || Date.now()) + 7 * 3600 * 1000);
    var at = typeof location !== "undefined" && /[?&]at=(\d{1,2}):(\d{2})/.exec(location.search || "");
    var h = d.getUTCHours(), m = d.getUTCMinutes();
    if (at) { h = parseInt(at[1], 10) % 24; m = parseInt(at[2], 10) % 60; }
    return { h: h, m: m, y: d.getUTCFullYear(), mo: d.getUTCMonth(), d: d.getUTCDate(), wd: d.getUTCDay(), ms: d.getTime() };
  }

  // ------------------------------------------------------------ words for numbers, days and times
  var ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen",
    "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  var TENS = ["", "", "twenty", "thirty", "forty", "fifty"];
  function num(n) { return n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? "-" + ONES[n % 10] : ""); }
  var ORD = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth",
    "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth", "twentieth"];
  function ordinal(n) {
    if (n <= 20) return ORD[n];
    if (n === 30) return "thirtieth";
    return TENS[Math.floor(n / 10)] + "-" + ORD[n % 10];
  }
  function suffix(n) { var t = n % 100; if (t > 10 && t < 14) return "th"; return ["th", "st", "nd", "rd"][n % 10] || "th"; }
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var DAYS_VI = ["Chủ nhật", "thứ Hai", "thứ Ba", "thứ Tư", "thứ Năm", "thứ Sáu", "thứ Bảy"];
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  // "It's twenty past five." and "Five twenty in the afternoon."
  function timeWords(h24, m) {
    var h = h24 % 12 || 12, nx = (h24 + 1) % 12 || 12, main, back = 60 - m;
    if (m === 0) main = "It's " + num(h) + " o'clock.";
    else if (m === 15) main = "It's quarter past " + num(h) + ".";
    else if (m === 30) main = "It's half past " + num(h) + ".";
    else if (m === 45) main = "It's quarter to " + num(nx) + ".";
    else if (m < 30) main = "It's " + num(m) + (m % 5 ? (m === 1 ? " minute" : " minutes") : "") + " past " + num(h) + ".";
    else main = "It's " + num(back) + (back % 5 ? (back === 1 ? " minute" : " minutes") : "") + " to " + num(nx) + ".";
    var part = h24 < 12 ? "in the morning" : h24 < 18 ? "in the afternoon" : "in the evening";
    var digital = num(h) + " " + (m === 0 ? "o'clock" : m < 10 ? "oh " + num(m) : num(m));
    if (h24 === 12 && m === 0) part = "noon";
    return [main, cap(digital) + " " + part + "."];
  }
  function timeVi(h24, m) {
    var h = h24 % 12 || 12, part = h24 < 11 ? "sáng" : h24 < 13 ? "trưa" : h24 < 18 ? "chiều" : "tối";
    return "Bây giờ là " + h + " giờ " + (m ? m + " phút " : "") + part + ".";
  }
  function hello(h24) {
    return h24 < 12 ? ["Good morning", "Chào buổi sáng"] : h24 < 18 ? ["Good afternoon", "Chào buổi chiều"] : ["Good evening", "Chào buổi tối"];
  }

  // ------------------------------------------------------------ letter tiles
  function tileRow(parent, word, y, maxSize, cls) {
    var n = word.length, size = Math.min(maxSize || 150, Math.floor(1640 / n) - 14), gap = Math.round(size * 0.12);
    var h = Math.round(size * 1.18), total = n * size + (n - 1) * gap, x0 = (W - total) / 2, out = [];
    for (var i = 0; i < n; i++) {
      var t = mk(parent, "ab mo-tile" + (cls ? " " + cls : ""), px(x0 + i * (size + gap), y, size, h) + ";font-size:" + Math.round(size * 0.7) + "px;line-height:" + h + "px");
      t.innerHTML = '<span class="ch">' + esc(word.charAt(i)) + '</span><div class="gl">' + esc(word.charAt(i)) + "</div>";
      out.push(t);
    }
    return { tiles: out, size: size, gap: gap, h: h, x0: x0, total: total };
  }
  function glowOf(tile) { return tile.getElementsByClassName("gl")[0]; }

  // ------------------------------------------------------------ the twenty
  // Each: id, t (the screen's title [en, vi]), list (its content, rotating),
  // ok(feed) (false when the feed lacks what it shows), build(c, root, item, ctx).
  var TYPES = [];
  function type(id, t, list, build, ok) { TYPES.push({ id: id, t: t, list: list, build: build, ok: ok || null }); }

  // 1. Word of the day: the letters drop in and bounce on the floor.
  type("word-drop", ["Word of the day", "Từ vựng hôm nay"], C.words, function (c, rootEl, it, ctx) {
    var top = 150, row = tileRow(rootEl, it[0], top, 170), i;
    for (i = 0; i < row.tiles.length; i++) {
      var td = 0.3 + i * 0.13, tw = 6.6 + i * 0.07;
      c.a(row.tiles[i], { y: [[td, -760], [td + 1.05, 0, bounce], [tw, 0], [tw + 0.22, -36, UP], [tw + 0.75, 0, SPB]], o: [[td, 0], [td + 0.06, 1]] });
      c.a(glowOf(row.tiles[i]), { o: [[tw, 0], [tw + 0.2, 1, EO], [tw + 0.9, 0, EIO]] });
    }
    var ul = mk(rootEl, "ab mo-uline", px(row.x0, top + row.h + 26, row.total, 8));
    c.a(ul, { sx: [[2.4, 0], [3.1, 1, EO]], o: [[2.4, 0], [2.5, 1]] });
    var mean = mk(rootEl, "ab mo-line mo-mean", "top:" + (top + row.h + 60) + "px", esc(it[1]));
    c.a(mean, fadeUp(2.8, 0.7));
    var target = it[0].toLowerCase();
    words(c, rootEl, it[2], top + row.h + 200, "", "mo-ex", 3.7, 0.09, function (w) { return w.toLowerCase().replace(/[^a-z]/g, "") === target; });
    var vi = mk(rootEl, "ab mo-line mo-vi", "top:" + (top + row.h + 285) + "px", esc(it[3]));
    c.a(vi, fadeUp(5.0, 0.7));
  });

  // 2. Unscramble: the letters jump over each other into place.
  function scramble(word, seed) {
    var r = rng(seed), best = null, bestScore = -1, n = word.length;
    for (var tries = 0; tries < 300; tries++) {
      var order = [], i;
      for (i = 0; i < n; i++) order.push(i);
      for (i = n - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), tmp = order[i]; order[i] = order[j]; order[j] = tmp; }
      var score = 0;
      for (i = 0; i < n; i++) if (word.charAt(order[i]) !== word.charAt(i)) score++;
      if (score > bestScore) { best = order; bestScore = score; }
      if (score === n) break;
    }
    return best;
  }
  type("unscramble", ["Unscramble the word", "Sắp xếp lại chữ cái"], C.scrambles, function (c, rootEl, it, ctx) {
    var word = it[0], order = scramble(word, hash(word)), shown = "", i;
    for (i = 0; i < order.length; i++) shown += word.charAt(order[i]);
    say(c, rootEl, "Can you unscramble it?", "Con sắp xếp lại được không?", 50, 0.2, 58, 32);
    var hint = mk(rootEl, "ab mo-line", "top:200px", '<span class="mo-pill">Hint: ' + esc(it[2]) + ' <span class="pv">· Gợi ý: ' + esc(it[3]) + "</span></span>");
    c.a(hint, fadeUp(1.0, 0.6));
    var ty = 330, fx = layer(rootEl), row = tileRow(rootEl, shown, ty, 160), step = row.size + row.gap;
    for (i = 0; i < row.tiles.length; i++) {
      var to = order[i], dx = (to - i) * step, t1 = 5.15 + i * 0.05, lift = dx > 0 ? -120 : dx < 0 ? 120 : -40;
      c.a(row.tiles[i], merge(pop(0.35 + i * 0.08, 0.6, SPB, 0.5), {
        x: [[t1 + 0.15, 0], [t1 + 1.05, dx, SPB]],
        y: [[t1, 0], [t1 + 0.5, lift, EO], [t1 + 1.15, 0, SPB]]
      }));
      c.a(glowOf(row.tiles[i]), { o: [[6.55 + to * 0.05, 0], [6.8 + to * 0.05, 1, EO]] });
    }
    countdown(c, rootEl, W / 2, ty + row.h + 130, 2.0, 3);
    burst(c, fx, W / 2, ty + row.h / 2, 18, 6.7, ctx.rnd, { speed: 700 });
    var ans = mk(rootEl, "ab mo-line mo-mean", "top:" + (ty + row.h + 70) + "px", esc(word) + ' <span class="sep">=</span> ' + esc(it[1]));
    c.a(ans, fadeUp(7.0, 0.7));
  });

  // 3. Missing letter: the empty tile spins like a slot machine.
  type("missing-letter", ["Missing letter", "Tìm chữ cái còn thiếu"], C.missing, function (c, rootEl, it, ctx) {
    var word = it[0], k = it[1], ans = word.charAt(k), i;
    say(c, rootEl, "Which letter is missing?", "Chữ cái nào còn thiếu?", 50, 0.2, 58, 32);
    var ty = 260, fx = layer(rootEl), row = tileRow(rootEl, word, ty, 160);
    for (i = 0; i < row.tiles.length; i++) {
      var tile = row.tiles[i], th = 6.25 + i * 0.05;
      c.a(tile, merge(pop(0.4 + i * 0.06, 0.6, SPB, 0.5), hop(th, 30, 0.7)));
      if (i !== k) { c.a(glowOf(tile), { o: [[th, 0], [th + 0.2, 1, EO], [th + 1.0, 0, EIO]] }); continue; }
      tile.className += " blank";
      tile.innerHTML = "";
      var reel = mk(tile, "ab mo-reel", "left:0;top:0;width:100%;height:" + row.h + "px;line-height:" + row.h + "px");
      var letters = "?", AZ = "ABCDEFGHIJKLMNOPQRSTUVWXYZ", n = 18;
      for (var j = 0; j < n; j++) { var ch = AZ.charAt(Math.floor(ctx.rnd() * 26)); letters += ch === ans ? AZ.charAt((AZ.indexOf(ch) + 3) % 26) : ch; }
      letters += ans;
      var strip = mk(reel, "ab mo-strip", "left:0;top:0;width:100%");
      for (j = 0; j < letters.length; j++) mk(strip, "ab" + (j === letters.length - 1 ? " ans" : j === 0 ? " q" : ""), "left:0;width:100%;top:" + (j * row.h) + "px;height:" + row.h + "px", esc(letters.charAt(j)));
      c.a(strip, { y: [[2.5, 0], [6.0, -(letters.length - 1) * row.h, bezier(0.3, 0.05, 0.1, 1)]] });
      var flash = mk(tile, "ab mo-flash", "left:0;top:0;width:100%;height:100%");
      c.a(flash, { o: [[6.0, 0], [6.12, 1], [6.9, 0, EO]] });
    }
    burst(c, fx, row.x0 + k * (row.size + row.gap) + row.size / 2, ty + row.h / 2, 16, 6.05, ctx.rnd, { speed: 600 });
    var mean = mk(rootEl, "ab mo-line mo-mean", "top:" + (ty + row.h + 90) + "px", esc(word) + ' <span class="sep">=</span> ' + esc(it[2]));
    c.a(mean, fadeUp(6.7, 0.7));
    var lab = mk(rootEl, "ab mo-line mo-vi", "top:" + (ty + row.h + 200) + "px", "The missing letter is <b>" + esc(ans) + "</b> · Chữ còn thiếu là <b>" + esc(ans) + "</b>");
    c.a(lab, fadeUp(7.3, 0.6));
  });

  // 4. Odd one out: four cards, a countdown, three step back.
  type("odd-one-out", ["Odd one out", "Từ nào khác nhóm?"], C.odd, function (c, rootEl, it, ctx) {
    say(c, rootEl, "Which one is different?", "Từ nào không cùng nhóm với các từ còn lại?", 50, 0.2, 58, 32);
    var cw = 380, ch = 210, gap = 40, x0 = (W - 4 * cw - 3 * gap) / 2, y = 250, i, fx = layer(rootEl);
    for (i = 0; i < 4; i++) {
      var card = mk(rootEl, "ab mo-wcard", px(x0 + i * (cw + gap), y, cw, ch), '<div class="w">' + esc(it[0][i]) + '</div><div class="gl"></div>');
      var odd = i === it[1];
      c.a(card, merge(pop(0.5 + i * 0.14, 0.7, SPB, 0.6), odd ? { y: [[5.4, 0], [6.0, -34, SPB]], s: [[5.4, 1], [6.0, 1.1, SPB]] } : { o: [[5.4, 1], [5.9, 0.3, EO]], s: [[5.4, 1], [5.9, 0.92, EO]] }));
      if (odd) c.a(card.getElementsByClassName("gl")[0], { o: [[5.4, 0], [5.8, 1, EO]] });
    }
    countdown(c, rootEl, W / 2, 610, 2.2, 3);
    burst(c, fx, x0 + it[1] * (cw + gap) + cw / 2, y + ch / 2 - 30, 22, 5.6, ctx.rnd, { speed: 700 });
    say(c, rootEl, it[2], it[3], 580, 6.1, 50, 34, 1600);
  });

  // 5. Say it in English: a card shows the Vietnamese, then turns over.
  type("flip-card", ["Say it in English", "Nói bằng tiếng Anh"], C.flips, function (c, rootEl, it, ctx) {
    say(c, rootEl, "How do you say it in English?", "Tiếng Anh nói thế nào nhỉ?", 26, 0.2, 54, 30);
    var cw = 980, chh = 400, x = (W - cw) / 2, y = 190, fx = layer(rootEl);
    var card = mk(rootEl, "ab", px(x, y, cw, chh));
    c.a(card, merge(fadeIn(0.4, 0.5), { y: [[0.4, 140], [1.3, 0, SP]] }));
    var front = mk(card, "ab mo-face front", px(0, 0, cw, chh), '<div class="lab">Tiếng Việt</div><div class="big">' + esc(it[0]) + "</div>");
    var back = mk(card, "ab mo-face back", px(0, 0, cw, chh), '<div class="lab">English</div><div class="big">' + esc(it[1]) + "</div>");
    c.a(front, { ry: [[5.0, 0], [5.45, 90, EI]], o: [[5.44, 1], [5.45, 0]] });
    c.a(back, { ry: [[5.45, -90], [6.25, 0, SPB]], o: [[5.44, 0], [5.45, 1]] });
    countdown(c, rootEl, W / 2, 680, 1.9, 3);
    burst(c, fx, W / 2, y + chh / 2, 24, 5.9, ctx.rnd, { speed: 900 });
    say(c, rootEl, it[2], it[3], 640, 6.5, 46, 32, 1600);
  });

  // 6. Opposites: a seesaw. One word lands and tips it; its opposite lands and balances it.
  type("opposites", ["Opposites", "Từ trái nghĩa"], C.opposites, function (c, rootEl, it, ctx) {
    var cx = W / 2, plankY = 520;
    var base = mk(rootEl, "ab mo-fulcrum", px(cx - 90, plankY + 18, 180, 150));
    c.a(base, fadeUp(0.2, 0.6, 40));
    var beam = mk(rootEl, "ab", px(cx - 700, plankY - 200, 1400, 230));
    beam.style.webkitTransformOrigin = beam.style.transformOrigin = "50% 210px";
    var plank = mk(beam, "ab mo-plank", px(0, 200, 1400, 22));
    c.a(beam, merge(fadeIn(0.2, 0.5), { r: [[1.45, 0], [2.25, -11, SPB], [3.65, -11], [5.2, 0, spring(0.4)], [7.4, 0], [7.7, -3, EO], [8.6, 0, SPB]] }));
    var boxes = [[it[0], it[2], 60], [it[1], it[3], 1400 - 60 - 380]];
    for (var i = 0; i < 2; i++) {
      var b = mk(beam, "ab mo-wbox", px(boxes[i][2], 200 - 170, 380, 170), '<div class="w">' + esc(boxes[i][0]) + '</div><div class="v">' + esc(boxes[i][1]) + "</div>");
      var td = i ? 2.75 : 0.55;
      c.a(b, merge({ y: [[td, -720], [td + 0.95, 0, bounce]], o: [[td, 0], [td + 0.05, 1]] }, hop(7.9 + i * 0.12, 40, 0.7)));
    }
    var sent = it[0].charAt(0) + it[0].slice(1).toLowerCase() + " is the opposite of " + it[1].toLowerCase() + ".";
    say(c, rootEl, sent, "“" + it[2] + "” trái nghĩa với “" + it[3] + "”", 700, 5.4, 50, 34);
  });

  // 7. Rhyme time: a ball bounces from word to word; each one lights its rhyme.
  type("rhymes", ["Rhyme time", "Những từ cùng vần"], C.rhymes, function (c, rootEl, it, ctx) {
    var end = it[0], ws = it[1], i;
    say(c, rootEl, "Words that rhyme: -" + end, "Những từ cùng vần “-" + end + "”", 26, 0.2, 54, 30);
    var top = 250, cxs = [], spacing = 440, x0 = W / 2 - spacing * 1.5;
    function wordEl(w, x, y, size) {
      var stem = w.slice(0, w.length - end.length), tail = w.slice(w.length - end.length);
      var ok = w.slice(-end.length) === end;
      var e = mk(rootEl, "ab mo-rw", px(x - 220, y, 440, size * 1.3) + ";font-size:" + size + "px;line-height:" + Math.round(size * 1.3) + "px",
        esc(w) + '<div class="ab gl" style="left:0;top:0;width:100%">' + (ok ? '<span class="ghost">' + esc(stem) + "</span>" + esc(tail) : esc(w)) + "</div>");
      return e;
    }
    var landY = top - 52;
    var ball = mk(rootEl, "ab mo-ball", px(-120, landY, 56, 56));
    var bx = [[0.3, 0]], by = [[0.3, landY - 380 - landY]], bsx = [], bsy = [];
    var prevX = -120, T = 1.1;
    for (i = 0; i < 4; i++) {
      var cx = x0 + i * spacing;
      cxs.push(cx);
      var e = wordEl(ws[i], cx, top, 120);
      c.a(e, merge(fadeUp(0.4 + i * 0.12, 0.6, 30), { s: [[T, 1], [T + 0.1, 1.16, EO], [T + 0.6, 1, SPB], [4.6, 1], [4.7, 1.08, EO], [5.2, 1, SPB]] }));
      c.a(e.getElementsByClassName("gl")[0], { o: [[T, 0], [T + 0.18, 1, EO]] });
      var tx = cx - 28 - (-120);
      var mid = (bx[bx.length - 1][0] + T) / 2;
      bx.push([T, tx]);
      by.push([mid, -230, UP]);
      by.push([T, 0, DOWN]);
      bsx.push([T - 0.04, 1], [T, 1.3, EO], [T + 0.12, 1, SPB]);
      bsy.push([T - 0.04, 1], [T, 0.72, EO], [T + 0.12, 1, SPB]);
      prevX = tx;
      T += 0.85;
    }
    // little hops on the last word while everyone thinks
    var lastX = bx[bx.length - 1][1];
    var hops = [4.35, 5.1, 5.85];
    var t0 = T - 0.85;
    for (i = 0; i < hops.length; i++) {
      by.push([(t0 + hops[i]) / 2, -110, UP]);
      by.push([hops[i], 0, DOWN]);
      t0 = hops[i];
    }
    // the bonus word, under the row
    var bonusY = 600, bonus = wordEl(it[2], W / 2, bonusY, 104);
    var q = mk(rootEl, "ab mo-rw q", px(W / 2 - 220, bonusY, 440, 135) + ";font-size:104px;line-height:135px", "?");
    c.a(q, merge(pop(5.6, 0.6, SPB, 0.4), { s: [[7.25, 1], [7.45, 0, EI]], o: [[7.3, 1], [7.45, 0]] }));
    c.a(bonus, merge(pop(7.45, 0.7, SPP, 0.3)));
    c.a(bonus.getElementsByClassName("gl")[0], { o: [[7.5, 0], [7.7, 1, EO]] });
    var bonusLand = W / 2 - 28 - (-120);
    bx.push([t0, lastX]);
    bx.push([7.45, bonusLand]);
    by.push([(t0 + 7.45) / 2, -260, UP]);
    by.push([7.45, bonusY - top, DOWN]);
    bsx.push([7.41, 1], [7.45, 1.3, EO], [7.6, 1, SPB]);
    bsy.push([7.41, 1], [7.45, 0.72, EO], [7.6, 1, SPB]);
    // and away
    bx.push([8.6, bonusLand + 1100]);
    by.push([8.0, bonusY - top - 300, UP]);
    by.push([8.6, bonusY - top + 500, DOWN]);
    c.a(ball, { x: bx, y: by, sx: bsx, sy: bsy, o: [[0.3, 0], [0.4, 1], [8.3, 1], [8.6, 0]] });
    var p = mk(rootEl, "ab mo-line mo-vi", "top:" + (bonusY - 70) + "px", "Can you think of one more? · Con nghĩ thêm được một từ không?");
    c.a(p, merge(fadeUp(4.9, 0.6), fadeOut(7.2, 0.3)));
    burst(c, rootEl, W / 2, bonusY + 60, 16, 7.5, ctx.rnd, { speed: 600 });
    var fin = mk(rootEl, "ab mo-line mo-vi", "top:" + (bonusY + 160) + "px", "Say them all out loud! · Con đọc to tất cả các từ nhé!");
    c.a(fin, fadeUp(8.1, 0.6));
  });

  // 8. Tongue twister: a gold light runs over the words, slowly, then fast.
  type("tongue-twister", ["Tongue twister", "Thử thách uốn lưỡi"], C.twisters, function (c, rootEl, it, ctx) {
    var l1 = mk(rootEl, "ab mo-line mo-cue", "top:60px", "Read it slowly · Đọc chậm thôi nào");
    c.a(l1, merge(fadeUp(0.2, 0.5), fadeOut(4.4, 0.3)));
    var l2 = mk(rootEl, "ab mo-line mo-cue hot", "top:60px", "Now faster! · Nhanh hơn nào!");
    c.a(l2, merge(pop(4.75, 0.6, SPP, 0.5), fadeOut(7.0, 0.3)));
    var l3 = mk(rootEl, "ab mo-line mo-cue", "top:60px", "Say it three times! · Đọc liền ba lần nhé!");
    c.a(l3, pop(7.3, 0.6, SPP, 0.5));
    var box = mk(rootEl, "ab mo-tw", px(160, 200, 1600, 420));
    var ws = String(it).split(" "), els = [], i, n = ws.length;
    for (i = 0; i < n; i++) {
      var s = mk(box, "mw", "", esc(ws[i]) + '<span class="g">' + esc(ws[i]) + "</span>", "span");
      if (i < n - 1) box.appendChild(document.createTextNode(" "));
      els.push(s);
      c.a(s, fadeUp(0.5 + i * 0.05, 0.6, 20));
      var a = 1.3 + i * (2.8 / n), b = 5.1 + i * (1.5 / n), w = 7.6 + i * 0.06;
      c.a(s, { s: [[a, 1], [a + 0.08, 1.1, EO], [a + 0.4, 1, SP], [b, 1], [b + 0.06, 1.1, EO], [b + 0.3, 1, SP]], y: [[w, 0], [w + 0.2, -22, UP], [w + 0.65, 0, SPB]] });
      c.a(s.getElementsByTagName("span")[0], { o: [[a, 0], [a + 0.1, 1], [4.4, 1], [4.7, 0, EIO], [b, 0], [b + 0.08, 1]] });
    }
    var badge = mk(rootEl, "ab mo-badge3", px(W / 2 - 80, 660, 160, 160), "3×");
    c.a(badge, merge(pop(7.5, 0.7, SPP, 0.2), { r: [[7.5, -20], [8.3, 0, SPP]] }));
  });

  // 9. Build a sentence: scattered words fly into order.
  type("sentence-builder", ["Build a sentence", "Ghép câu"], C.sentences, function (c, rootEl, it, ctx) {
    say(c, rootEl, "Put the words in order", "Sắp xếp các từ thành câu đúng", 26, 0.2, 54, 30);
    var ws = it[0], n = ws.length, chips = [], widths = [], i, total = 0, gap = 22;
    for (i = 0; i < n; i++) {
      var chip = mk(rootEl, "ab mo-chip", "left:0;top:0", esc(ws[i]) + '<div class="gl">' + esc(ws[i]) + "</div>");
      chips.push(chip);
      widths.push(chip.offsetWidth || (ws[i].length * 34 + 70));
      total += widths[i] + (i ? gap : 0);
    }
    var lineY = 400, x = (W - total) / 2, placed = [], r = ctx.rnd;
    for (i = 0; i < n; i++) {
      var fx = x, fy = lineY;
      chips[i].style.left = Math.round(fx) + "px";
      chips[i].style.top = fy + "px";
      x += widths[i] + gap;
      // a free spot for the scattered start
      var sx = 0, sy = 0, tries = 0, good = false;
      while (!good && tries++ < 40) {
        sx = 80 + r() * (W - 160 - widths[i]);
        sy = 180 + r() * 500;
        good = true;
        for (var j = 0; j < placed.length; j++) if (Math.abs(placed[j][0] - sx) < (widths[i] + placed[j][2]) / 2 + 30 && Math.abs(placed[j][1] - sy) < 110) good = false;
      }
      placed.push([sx, sy, widths[i]]);
      var dx = sx - fx, dy = sy - fy, rot = (r() - 0.5) * 26, tin = 0.45 + r() * 0.8, tf = 2.6 + i * 0.32;
      c.a(chips[i], merge(pop(tin, 0.6, SPB, 0.5), {
        x: [[tf, dx], [tf + 0.8, 0, SPB]],
        y: [[tin, dy], [1.6, dy + (r() - 0.5) * 24], [tf, dy + (r() - 0.5) * 24, EIO], [tf + 0.8, 0, SPB]],
        r: [[tin, rot], [tf, rot * 0.8], [tf + 0.8, 0, SPB]]
      }));
      c.a(chips[i].getElementsByClassName("gl")[0], { o: [[5.6 + i * 0.06, 0], [5.85 + i * 0.06, 1, EO]] });
    }
    var vi = mk(rootEl, "ab mo-line mo-mean", "top:560px", esc(it[1]));
    c.a(vi, fadeUp(6.2, 0.7));
    var tip = mk(rootEl, "ab mo-line mo-vi", "top:690px", "Read it out loud! · Con đọc to câu này nhé!");
    c.a(tip, fadeUp(7.2, 0.6));
  });

  // 10. Talk in English at home: a chat between a parent and a child.
  type("chat", ["Talk in English at home", "Nói tiếng Anh ở nhà"], C.chats, function (c, rootEl, it, ctx) {
    var colX = 330, colW = 1260, y = 26, i, times = [0.9, 2.55, 4.2, 5.85];
    for (i = 0; i < it.length; i++) {
      var kid = it[i][0] === "c";
      var b = mk(rootEl, "ab mo-bub " + (kid ? "kid" : "par"), "top:" + y + "px;max-width:900px",
        '<div class="who">' + (kid ? "Con · Child" : "Ba mẹ · Parent") + '</div><div class="en">' + esc(it[i][1]) + '</div><div class="v">' + esc(it[i][2]) + "</div>");
      var bw = b.offsetWidth || 700, bh = b.offsetHeight || 150;
      b.style.left = Math.round(kid ? colX + colW - bw : colX) + "px";
      b.style.webkitTransformOrigin = b.style.transformOrigin = kid ? "100% 100%" : "0 100%";
      c.a(b, merge(pop(times[i], 0.6, SPB, 0.35)));
      var dots = mk(rootEl, "ab mo-typing " + (kid ? "kid" : "par"), px(kid ? colX + colW - 150 : colX, y + bh - 70, 150, 64));
      c.a(dots, { o: [[Math.max(0.2, times[i] - 0.75), 0], [times[i] - 0.6, 1, EO], [times[i] - 0.05, 1], [times[i] + 0.05, 0]] });
      for (var d = 0; d < 3; d++) {
        var dot = mk(dots, "ab mo-tdot", px(30 + d * 34, 24, 18, 18));
        var t0 = Math.max(0.2, times[i] - 0.75) + d * 0.12;
        c.a(dot, { y: [[t0, 0], [t0 + 0.18, -12, UP], [t0 + 0.36, 0, DOWN], [t0 + 0.4, 0], [t0 + 0.58, -12, UP], [t0 + 0.76, 0, DOWN]] });
      }
      y += bh + 22;
    }
    var tip = mk(rootEl, "ab mo-line mo-vi", "top:" + Math.min(800, y + 16) + "px", "Try it with your child on the way home! · Ba mẹ thử nói cùng con trên đường về nhé!");
    c.a(tip, fadeUp(7.4, 0.6));
  });

  // 11. What time is it? The hands spin to the real time, then the words.
  type("clock", ["What time is it?", "Bây giờ là mấy giờ?"], null, function (c, rootEl, it, ctx) {
    var h = ctx.now.h, m = ctx.now.m, cx = 470, cy = 440, R = 300, i;
    var faceEl = mk(rootEl, "ab mo-clock", px(cx - R, cy - R, 2 * R, 2 * R));
    for (i = 0; i < 12; i++) {
      var tk = mk(faceEl, "ab mo-tick" + (i % 3 ? "" : " big"), px(R - 4, 18, 8, i % 3 ? 26 : 44));
      tk.style.webkitTransformOrigin = tk.style.transformOrigin = "50% " + (R - 18) + "px";
      tk.style.webkitTransform = tk.style.transform = "rotate(" + i * 30 + "deg)";
    }
    var nums = [[12, 0, -1], [3, 1, 0], [6, 0, 1], [9, -1, 0]];
    for (i = 0; i < 4; i++) mk(faceEl, "ab mo-cnum", px(R + nums[i][1] * (R - 118) - 60, R + nums[i][2] * (R - 118) - 45, 120, 90), String(nums[i][0]));
    c.a(faceEl, merge(pop(0.25, 0.8, SP, 0.7)));
    var hh = mk(rootEl, "ab mo-hand hour", px(cx - 10, cy - 165, 20, 175));
    var mh = mk(rootEl, "ab mo-hand min", px(cx - 6, cy - 245, 12, 255));
    hh.style.webkitTransformOrigin = hh.style.transformOrigin = "50% 165px";
    mh.style.webkitTransformOrigin = mh.style.transformOrigin = "50% 245px";
    mk(rootEl, "ab mo-cap", px(cx - 20, cy - 20, 40, 40));
    c.a(hh, { r: [[0.9, 0], [3.5, (h % 12) * 30 + m * 0.5, EIO]], o: [[0.3, 0], [0.6, 1]] });
    c.a(mh, { r: [[0.9, 0], [3.5, 720 + m * 6, EIO]], o: [[0.3, 0], [0.6, 1]] });
    var tw = timeWords(h, m), col = mk(rootEl, "ab mo-tcol", px(880, 150, 960));
    var digital = mk(col, "mo-digital", "", (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m);
    digital.style.webkitTransformOrigin = digital.style.transformOrigin = "0 60%";
    c.a(digital, merge(pop(3.6, 0.7, SPB, 0.5)));
    var phrase = mk(col, "mo-phrase");
    var ws = tw[0].split(" ");
    for (i = 0; i < ws.length; i++) {
      var s = mk(phrase, "mw", "", esc(ws[i]), "span");
      if (i < ws.length - 1) phrase.appendChild(document.createTextNode(" "));
      c.a(s, fadeUp(4.2 + i * 0.12, 0.6, 26));
    }
    var dl = mk(col, "mo-tline gold", "", esc(tw[1]));
    c.a(dl, fadeUp(5.4, 0.6));
    var vi = mk(col, "mo-tline", "", esc(timeVi(h, m)));
    c.a(vi, fadeUp(6.1, 0.6));
    burst(c, rootEl, cx, cy, 14, 3.55, ctx.rnd, { speed: 560 });
  });

  // 12. Today's date: yesterday's page flips over, then today in words.
  type("date", ["Today's date in English", "Ngày hôm nay bằng tiếng Anh"], null, function (c, rootEl, it, ctx) {
    var n = ctx.now, x = 210, y = 150, w = 440, h = 520;
    var yd = new Date(Date.UTC(n.y, n.mo, n.d) - 86400000), tm = new Date(Date.UTC(n.y, n.mo, n.d) + 86400000);
    function page(dd, mo, wd) {
      return '<div class="band">' + esc(MONTHS[mo].toUpperCase()) + '</div><div class="day">' + dd + '</div><div class="wd">' + esc(DAYS[wd]) + "</div>";
    }
    var under = mk(rootEl, "ab mo-cal", px(x, y, w, h), page(n.d, n.mo, n.wd));
    c.a(under, fadeUp(0.2, 0.6, 40));
    var over = mk(rootEl, "ab mo-cal", px(x, y, w, h), page(yd.getUTCDate(), yd.getUTCMonth(), yd.getUTCDay()));
    over.style.webkitTransformOrigin = over.style.transformOrigin = "50% 0";
    c.a(over, merge(fadeUp(0.2, 0.6, 40), { rx: [[1.1, 0], [1.95, 100, EI]], o: [[1.8, 1], [1.95, 0]] }));
    var right = 780;
    var l1 = mk(rootEl, "ab mo-dl", px(right, 150, 1060, 80), "Today is");
    c.a(l1, fadeUp(2.2, 0.6));
    var l2 = mk(rootEl, "ab mo-dl big gold", px(right, 230, 1060, 130), esc(DAYS[n.wd]) + ",");
    c.a(l2, merge(pop(2.6, 0.7, SPB, 0.6)));
    var l3 = mk(rootEl, "ab mo-dl big", px(right, 360, 1060, 130), esc(MONTHS[n.mo]) + ' <span class="gold">' + esc(ordinal(n.d)) + "</span>.");
    c.a(l3, merge(pop(3.2, 0.7, SPB, 0.6)));
    var l4 = mk(rootEl, "ab mo-dl small", px(right, 520, 1060, 60), "We write: <b>" + esc(DAYS[n.wd] + ", " + MONTHS[n.mo] + " " + n.d + ", " + n.y) + "</b>");
    c.a(l4, fadeUp(4.4, 0.6));
    var l5 = mk(rootEl, "ab mo-dl small", px(right, 590, 1060, 60), "We say: <b>" + esc(MONTHS[n.mo] + " " + ordinal(n.d)) + "</b> (" + n.d + suffix(n.d) + ")");
    c.a(l5, fadeUp(5.0, 0.6));
    var l6 = mk(rootEl, "ab mo-dl vi", px(right, 670, 1060, 60), "Hôm nay là " + esc(DAYS_VI[n.wd]) + ", ngày " + n.d + " tháng " + (n.mo + 1) + " năm " + n.y + ".");
    c.a(l6, fadeUp(5.8, 0.6));
    var l7 = mk(rootEl, "ab mo-dl small", px(right, 750, 1060, 60), "Tomorrow is <b>" + esc(DAYS[tm.getUTCDay()]) + "</b>. · Ngày mai là " + esc(DAYS_VI[tm.getUTCDay()]) + ".");
    c.a(l7, fadeUp(6.9, 0.6));
  });

  // 13. HEC this month: the centre's figures roll up like a counter, then confetti.
  function figures(f) {
    var s = (f && f.stats) || {}, out = [];
    if (s.students > 0) out.push([s.students, "children learning with us", "học sinh đang theo học"]);
    if (s.homework_this_month > 0) out.push([s.homework_this_month, "homework handed in this month", "bài tập đã nộp tháng này"]);
    if (s.points_this_month > 0) out.push([s.points_this_month, "stars earned this month", "điểm thưởng các con nhận tháng này"]);
    if (out.length < 3 && s.attendance_rate > 0) out.push([s.attendance_rate, "% attendance this month", "% chuyên cần tháng này"]);
    return out.slice(0, 3);
  }
  type("numbers", ["HEC this month", "HEC tháng này"], null, function (c, rootEl, it, ctx) {
    var figs = figures(ctx.feed), n = figs.length, colW = 600, i, j, top = 150;
    for (i = 0; i < n; i++) {
      var cx = W / 2 + (i - (n - 1) / 2) * colW, t0 = 0.5 + i * 1.0;
      var str = fmt(figs[i][0]), cellH = 200, digits0 = str.replace(/,/g, "").length, commas = str.length - digits0;
      var digitW = Math.min(112, Math.floor((colW - 60 - commas * 44) / digits0)), totalW = digits0 * digitW + commas * 44;
      var od = mk(rootEl, "ab mo-odo", px(cx - totalW / 2, top, totalW, cellH) + ";font-size:" + Math.round(digitW * 1.5) + "px");
      c.a(od, fadeUp(t0 - 0.2, 0.6, 30));
      var x = 0, digits = 0;
      for (j = 0; j < str.length; j++) if (str.charAt(j) !== ",") digits++;
      var di = 0;
      for (j = 0; j < str.length; j++) {
        var ch = str.charAt(j);
        if (ch === ",") { mk(od, "ab mo-comma", px(x, 0, 44, cellH), ","); x += 44; continue; }
        var win = mk(od, "ab mo-dwin", px(x, 0, digitW, cellH)), d = parseInt(ch, 10);
        // the last digit spins twice, the others once: short strips keep the TV's video memory small
        var fromRight = digits - 1 - di, spins = fromRight < 1 ? 2 : 1, cells = spins * 10 + d, html = "";
        for (var k = 0; k <= cells; k++) html += '<div class="ab" style="' + px(0, k * cellH, digitW, cellH) + '">' + (k % 10) + "</div>";
        var strip = mk(win, "ab mo-dstrip", px(0, 0, digitW));
        strip.innerHTML = html;
        c.a(strip, { y: [[t0, 0], [t0 + 1.5 + di * 0.12, -cells * cellH, bezier(0.2, 0.6, 0.15, 1)]] });
        x += digitW; di++;
      }
      var lab = mk(rootEl, "ab mo-flab", px(cx - colW / 2 + 16, top + cellH + 30, colW - 32, 130), esc(figs[i][1]) + '<div class="v">' + esc(figs[i][2]) + "</div>");
      c.a(lab, fadeUp(t0 + 0.4, 0.6));
    }
    burst(c, rootEl, W / 2, 20, 46, 4.7, ctx.rnd, { cls: "mo-conf", colors: ["c1", "c2", "c3", "c4"], speed: 1100, up: 300, gravity: 900, dur: 3.4 });
    say(c, rootEl, "Thank you for learning with us!", "Cảm ơn ba mẹ đã đồng hành cùng các con!", 620, 5.2, 60, 36);
  }, function (f) { return figures(f).length >= 2; });

  // 14. Star of the month: a spotlight searches the room, then finds them.
  type("spotlight", ["Star of the month", "Ngôi sao của tháng"], null, function (c, rootEl, it, ctx) {
    var list = ranked(ctx.feed), who = list[it % Math.min(3, list.length)], cx = W / 2, i;
    var shade = mk(rootEl, "ab mo-shade", px(0, 0, W, H));
    c.a(shade, { o: [[0, 0], [0.6, 1, EO]] });
    var spot = mk(rootEl, "ab mo-spot", px(cx - 420, 20, 840, 840));
    c.a(spot, { x: [[0.3, -1100], [1.4, 700, EIO], [2.3, -500, EIO], [3.0, 0, SPB]], y: [[0.3, 40], [1.4, -30, EIO], [2.3, 60, EIO], [3.0, 0, SPB]], o: [[0.2, 0], [0.5, 1]] });
    var rays = mk(rootEl, "ab mo-rays", px(cx - 380, 60, 760, 760));
    for (i = 0; i < 12; i++) {
      var ray = mk(rays, "ab mo-ray", px(370, 0, 20, 380));
      ray.style.webkitTransformOrigin = ray.style.transformOrigin = "50% 380px";
      ray.style.webkitTransform = ray.style.transform = "rotate(" + i * 30 + "deg)";
    }
    c.a(rays, { r: [[3.0, 0], [DUR, 50]], o: [[3.0, 0], [3.6, 1, EO]], s: [[3.0, 0.6], [3.8, 1, SP]] });
    var ph = mk(rootEl, "ab ph mo-ph", px(cx - 140, 300, 280, 280), face(who, 280));
    c.a(ph, merge(pop(3.05, 0.8, SPP, 0.2)));
    if (who.rank === 1) {
      var crown = mk(rootEl, "ab mo-crown", px(cx - 66, 186, 132, 110), CROWN);
      c.a(crown, merge({ y: [[3.7, -160], [4.5, 0, bounce]], o: [[3.7, 0], [3.8, 1]] }));
    } else {
      var medal = mk(rootEl, "ab mo-medal", px(cx + 70, 300, 90, 90), String(who.rank));
      c.a(medal, merge(pop(3.7, 0.6, SPP, 0.2)));
    }
    burst(c, rootEl, cx, 440, 22, 3.15, ctx.rnd, { speed: 760 });
    var nm = mk(rootEl, "ab mo-line mo-name", "top:600px", esc(who.name));
    c.a(nm, fadeUp(3.5, 0.7));
    var sub = mk(rootEl, "ab mo-line", "top:712px", '<span class="mo-pill">' + esc(who.class_name || "HEC") + ' · <b>★ ' + fmt(who.points) + " points</b></span>");
    c.a(sub, fadeUp(4.0, 0.6));
    var line = who.rank === 1 ? ["Top of the leaderboard this month!", "Dẫn đầu bảng xếp hạng tháng này!"] : ["Number " + who.rank + " on the leaderboard this month!", "Hạng " + who.rank + " bảng xếp hạng tháng này!"];
    var tag = mk(rootEl, "ab mo-line mo-vi", "top:800px", esc(line[0]) + " · " + esc(line[1]));
    c.a(tag, fadeUp(4.8, 0.6));
  }, function (f) { return ranked(f).length >= 1; });

  // 15. Points race: the top five race to their points this month.
  var RACE_EASE = [bezier(0.7, 0, 0.3, 1), bezier(0.2, 0.9, 0.4, 1), bezier(0.45, 0.05, 0.2, 1), bezier(0.15, 0.55, 0.5, 1), bezier(0.85, 0.05, 0.25, 1)];
  type("race", ["Points race", "Đường đua điểm thưởng"], null, function (c, rootEl, it, ctx) {
    var list = ranked(ctx.feed).slice(0, 5), n = list.length, max = 0, i;
    for (i = 0; i < n; i++) max = Math.max(max, list[i].points || 0);
    var q = mk(rootEl, "ab mo-line mo-cue", "top:22px", "Who will be first? · Ai sẽ về nhất?");
    c.a(q, merge(fadeUp(0.2, 0.5), fadeOut(5.9, 0.3)));
    var done = mk(rootEl, "ab mo-line mo-cue", "top:22px", "Every star counts! · Mỗi ngôi sao đều đáng quý!");
    c.a(done, fadeUp(6.3, 0.6));
    var top = 120, laneH = 126, trackX = 600, trackW = 1150, barMax = 990;
    for (i = 0; i < n; i++) {
      var p = list[i], y = top + i * (laneH + 12), finish = 5.0 + (n - 1 - i) * 0.12;
      var lane = mk(rootEl, "ab mo-lane", px(64, y, W - 128, laneH));
      c.a(lane, fadeUp(0.3 + i * 0.1, 0.6, 24));
      var rk = mk(rootEl, "ab mo-rk", px(84, y, 70, laneH), String(p.rank));
      c.a(rk, merge(pop(5.6 + i * 0.08, 0.6, SPP, 0.3)));
      var phEl = mk(rootEl, "ab ph mo-rph", px(164, y + 21, 84, 84), face(p, 84));
      c.a(phEl, fadeUp(0.4 + i * 0.1, 0.6, 24));
      var nm = mk(rootEl, "ab mo-rname", px(268, y + 22, 320, 84), esc(p.name) + '<div class="cls">' + esc(p.class_name || "") + "</div>");
      c.a(nm, fadeUp(0.45 + i * 0.1, 0.6, 24));
      var track = mk(rootEl, "ab mo-track", px(trackX, y + 36, trackW, 54));
      c.a(track, fadeIn(0.5 + i * 0.1, 0.5));
      var bw = Math.max(40, Math.round((p.points || 0) / (max || 1) * barMax));
      var bar = mk(track, "ab mo-bar", px(-trackW, 0, trackW, 54));
      c.a(bar, { x: [[1.0, 0], [finish, bw, RACE_EASE[i % RACE_EASE.length]]] });
      var pts = mk(rootEl, "ab mo-pts", px(trackX + 18, y + 36, 200, 54), "0");
      c.a(pts, { x: [[1.0, 0], [finish, bw, RACE_EASE[i % RACE_EASE.length]]], o: [[0.9, 0], [1.2, 1]] });
      (function (el, total, ease, end) {
        c.tick(function (t) {
          var u = Math.max(0, Math.min(1, (t - 1.0) / (end - 1.0)));
          el.innerHTML = fmt(total * ease(u));
        });
      })(pts, p.points || 0, RACE_EASE[i % RACE_EASE.length], finish);
      if (i === 0) {
        var glow = mk(rootEl, "ab mo-lanegl", px(64, y, W - 128, laneH));
        c.a(glow, { o: [[5.9, 0], [6.3, 1, EO]] });
        var cr = mk(rootEl, "ab mo-crown sm", px(176, y - 40, 60, 50), CROWN);
        c.a(cr, { y: [[6.0, -90], [6.7, 0, bounce]], o: [[6.0, 0], [6.1, 1]] });
      }
    }
  }, function (f) { return ranked(f).length >= 3; });

  // 16. Our stars: every child's name twinkles in a night sky.
  function skyNames(f) {
    var all = (f && (f.everyone || f.leaderboard)) || [], seen = {}, out = [], i;
    for (i = 0; i < all.length; i++) {
      // "Vũ Bảo Yến (Sushi)" -> "Bảo Yến": the bracket holds a class nickname
      var p = String((all[i] && all[i].name) || "").replace(/\([^)]*\)/g, " ").replace(/^\s+|\s+$/g, "").split(/\s+/);
      if (!p[0]) continue;
      var short = p.length >= 3 ? p[p.length - 2] + " " + p[p.length - 1] : p[p.length - 1];
      if (seen[short]) continue;
      seen[short] = 1;
      out.push(short);
    }
    return out;
  }
  type("galaxy", ["Our stars", "Những ngôi sao của HEC"], null, function (c, rootEl, it, ctx) {
    var all = skyNames(ctx.feed), r = ctx.rnd, i, s = (ctx.feed && ctx.feed.stats) || {};
    for (i = 0; i < 34; i++) {
      var st = mk(rootEl, "ab mo-star", px(r() * W, r() * H, 0, 0));
      st.style.width = st.style.height = Math.round(2 + r() * 4) + "px";
      var ph = r() * 1.6, keys = [[0, 0]], t;
      for (t = 0.3 + ph; t < DUR; t += 1.6) { keys.push([t, 1, EIO]); keys.push([Math.min(DUR, t + 0.8), 0.25, EIO]); }
      c.a(st, { o: keys });
    }
    // names in the cells round a clear middle (the title's), a different set of children each time
    var cols = 7, rows = 6, cw = W / cols, rh = H / rows, cells = [], y, x, j, tmp;
    for (y = 0; y < rows; y++) for (x = 0; x < cols; x++) if (!(y >= 2 && y <= 4 && x >= 1 && x <= 5)) cells.push([x, y]);
    for (i = cells.length - 1; i > 0; i--) { j = Math.floor(r() * (i + 1)); tmp = cells[i]; cells[i] = cells[j]; cells[j] = tmp; }
    var shown = Math.min(all.length, cells.length), from = all.length > shown ? (ctx.n * shown) % all.length : 0, sky = [];
    for (i = 0; i < shown; i++) {
      var name = all[(from + i) % all.length], cell = cells[i], size = Math.round(30 + r() * 16), estW = name.length * size * 0.52;
      var nx = cell[0] * cw + 12 + r() * Math.max(0, cw - 24 - estW), ny = cell[1] * rh + 10 + r() * Math.max(0, rh - 20 - size * 1.3);
      var nm = mk(rootEl, "ab mo-sname" + (i % 4 === 0 ? " gold" : ""), px(nx, ny) + ";font-size:" + size + "px", esc(name));
      var nw = nm.offsetWidth || estW;
      if (nx + nw > W - 16) { nx = W - 16 - nw; nm.style.left = Math.round(nx) + "px"; }
      estW = nw;
      var tin = 0.3 + r() * 3.4, dx = (r() - 0.5) * 30, dy = (r() - 0.5) * 20;
      c.a(nm, { o: [[tin, 0], [tin + 0.8, 1, EO]], s: [[tin, 0.6], [tin + 0.9, 1, SP]], x: [[0, 0], [DUR, dx]], y: [[0, 0], [DUR, dy]] });
      if (cell[1] <= 1) sky.push([nx + Math.min(estW, cw - 24) / 2, ny + size * 0.65]);
    }
    // a constellation across the top, left to right
    sky.sort(function (a, b) { return a[0] - b[0]; });
    for (i = 0; i + 1 < Math.min(7, sky.length); i++) {
      var a = sky[i], b = sky[i + 1], ddx = b[0] - a[0], ddy = b[1] - a[1], len = Math.sqrt(ddx * ddx + ddy * ddy);
      var ln = mk(rootEl, "ab mo-cline", px(a[0], a[1], len, 2));
      ln.style.webkitTransformOrigin = ln.style.transformOrigin = "0 50%";
      c.a(ln, { r: [[0, Math.atan2(ddy, ddx) * 180 / Math.PI]], sx: [[4.2 + i * 0.25, 0], [4.7 + i * 0.25, 1, EO]], o: [[4.2 + i * 0.25, 0], [4.3 + i * 0.25, 0.7]] });
    }
    var count = s.students > 0 ? s.students : all.length;
    var big = mk(rootEl, "ab mo-line mo-skyn", "top:305px", fmt(count) + " stars");
    c.a(big, merge(pop(4.9, 0.8, SPB, 0.6)));
    var sub = mk(rootEl, "ab mo-line mo-mean", "top:455px", "learning English at HEC");
    c.a(sub, fadeUp(5.4, 0.6));
    var vi = mk(rootEl, "ab mo-line mo-vi", "top:535px", fmt(count) + " ngôi sao nhỏ đang học tiếng Anh tại HEC");
    c.a(vi, fadeUp(5.8, 0.6));
    var find = mk(rootEl, "ab mo-line", "top:612px", '<span class="mo-pill">Can you find your name? · Con tìm thấy tên mình chưa?</span>');
    c.a(find, fadeUp(6.6, 0.6));
  }, function (f) { return skyNames(f).length >= 8; });

  // 17. Letter of the day: the alphabet does a wave, then one letter steps forward.
  var AZ = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  type("alphabet", ["Letter of the day", "Chữ cái hôm nay"], AZ.split(""), function (c, rootEl, L, ctx) {
    var cell = 128, x0 = (W - 13 * cell) / 2, y0 = 40, i, li = AZ.indexOf(L);
    var bigX = 150, bigY = 400;
    for (i = 0; i < 26; i++) {
      var row = Math.floor(i / 13), col = i % 13, x = x0 + col * cell, y = y0 + row * 150;
      var tin = 0.2 + i * 0.03, tw = 1.2 + i * 0.055, e;
      if (i === li) {
        // Made 3.4 times bigger and shown small in the row: text drawn small and
        // grown would be blurred on the TV. It steps to the front, centre (bigX + 160, bigY + 170).
        var Z = 3.4, bw = Math.round(cell * Z), bh = Math.round(140 * Z), bcx = bigX + 160, bcy = bigY + 170;
        e = mk(rootEl, "ab mo-abc big", px(bcx - bw / 2, bcy - bh / 2, bw, bh), AZ.charAt(i) + '<div class="gl">' + AZ.charAt(i) + "</div>");
        var gx = x + cell / 2 - bcx, gy = y + 70 - bcy;
        c.a(e, {
          x: [[0, gx], [3.1, gx], [4.0, 0, SP]],
          y: [[tw, gy], [tw + 0.2, gy - 42, UP], [tw + 0.7, gy, SPB], [3.1, gy], [4.0, 0, SP]],
          s: [[tin, 0.3 / Z], [tin + 0.5, 1 / Z, SPB], [3.1, 1 / Z], [4.0, 1, SP]],
          o: [[tin, 0], [tin + 0.16, 1, EO]]
        });
        c.a(e.getElementsByClassName("gl")[0], { o: [[tw, 0], [tw + 0.15, 1], [tw + 0.8, 0, EIO], [3.1, 0], [3.6, 1, EO]] });
      } else {
        e = mk(rootEl, "ab mo-abc", px(x, y, cell, 140), AZ.charAt(i) + '<div class="gl">' + AZ.charAt(i) + "</div>");
        c.a(e, merge(pop(tin, 0.5, SPB, 0.3), { y: [[tw, 0], [tw + 0.2, -42, UP], [tw + 0.7, 0, SPB]], o: [[tin, 0], [tin + 0.16, 1, EO], [3.1, 1], [3.6, 0.22, EO]] }));
        c.a(e.getElementsByClassName("gl")[0], { o: [[tw, 0], [tw + 0.15, 1], [tw + 0.8, 0, EIO]] });
      }
    }
    var list = (C.alphabet && C.alphabet[L]) || [];
    for (i = 0; i < list.length; i++) {
      var w = list[i][0], k = w.toUpperCase().indexOf(L);
      var html = esc(w.slice(0, k)) + '<span class="gold">' + esc(w.charAt(k)) + "</span>" + esc(w.slice(k + 1));
      var card = mk(rootEl, "ab mo-lword", px(760, 360 + i * 140, 1000, 120), '<span class="w">' + html + '</span><span class="v">' + esc(list[i][1]) + "</span>");
      c.a(card, merge(fadeUp(4.2 + i * 0.45, 0.6, 30), { x: [[4.2 + i * 0.45, 60], [4.9 + i * 0.45, 0, EO]] }));
    }
    var first = list[0] ? list[0][0] : "";
    var tip = mk(rootEl, "ab mo-line mo-vi", "top:800px", "Say it: " + esc(L) + ", " + esc(L.toLowerCase()) + (first ? ", " + esc(first) : "") + "! · Con đọc theo nhé!");
    c.a(tip, fadeUp(6.4, 0.6));
  });

  // 18. English idiom: the words pop in with a wobble; a card turns to its meaning.
  type("idiom", ["English idiom", "Thành ngữ tiếng Anh"], C.idioms, function (c, rootEl, it, ctx) {
    var r = ctx.rnd, i;
    if (it[4] === "rain") {
      for (i = 0; i < 30; i++) {
        var drop = mk(rootEl, "ab mo-rain", px(r() * (W + 300) - 150, -120, 3, 70 + r() * 50));
        var keysY = [], keysX = [], t = r() * 1.2, fall = 0.9 + r() * 0.5;
        while (t < DUR) {
          keysY.push([t, 0]); keysX.push([t, 0]);
          keysY.push([Math.min(DUR, t + fall), 1080]); keysX.push([Math.min(DUR, t + fall), -170]);
          t += fall + 0.001;
        }
        drop.style.webkitTransform = drop.style.transform = "rotate(9deg)";
        c.a(drop, { y: keysY, x: keysX, r: [[0, 9]], o: [[0, 0], [0.8, 1]] });
      }
    }
    var box = mk(rootEl, "ab mo-idiom", px(160, 90, 1600, 260));
    var ws = it[0].split(" ");
    for (i = 0; i < ws.length; i++) {
      var s = mk(box, "mw", "", esc(ws[i]), "span");
      if (i < ws.length - 1) box.appendChild(document.createTextNode(" "));
      var ti = 0.35 + i * 0.22;
      c.a(s, { s: [[ti, 0], [ti + 0.8, 1, SPP]], r: [[ti, (i % 2 ? 1 : -1) * 14], [ti + 0.9, 0, SPP]], o: [[ti, 0], [ti + 0.12, 1]] });
    }
    var cw = 1160, chh = 240, x = (W - cw) / 2, y = 400;
    var front = mk(rootEl, "ab mo-face front", px(x, y, cw, chh), '<div class="lab">What does it mean?</div><div class="mid">Nghĩa là gì nhỉ?</div>');
    var back = mk(rootEl, "ab mo-face back", px(x, y, cw, chh), '<div class="lab">It means</div><div class="mid">' + esc(it[1]) + '</div><div class="sub">' + esc(it[2]) + "</div>");
    c.a(front, merge(fadeUp(2.3, 0.6, 40), { rx: [[4.4, 0], [4.85, -90, EI]], o: [[4.84, 1], [4.85, 0]] }));
    c.a(back, { rx: [[4.85, 90], [5.6, 0, SPB]], o: [[0, 0], [4.84, 0], [4.85, 1]] });
    var ex = mk(rootEl, "ab mo-line mo-vi", "top:720px", "“" + esc(it[3]) + "”");
    c.a(ex, fadeUp(6.6, 0.6));
  });

  // 19. Did you know? A hanging sign swings in, the fact appears word by word.
  type("fact", ["Did you know?", "Con có biết?"], C.facts, function (c, rootEl, it, ctx) {
    var sign = mk(rootEl, "ab mo-sign", px(W / 2 - 330, 30, 660, 150), '<div class="en">Did you know?</div><div class="v">Con có biết?</div>');
    sign.style.webkitTransformOrigin = sign.style.transformOrigin = "50% -60px";
    c.a(sign, { y: [[0.15, -260], [0.75, 0, EO]], r: [[0.15, 16], [2.0, 0, SPP]], o: [[0.15, 0], [0.3, 1]] });
    var ws = it[0].split(" "), stepS = Math.min(0.16, 2.6 / ws.length);
    words(c, rootEl, it[0], 240, "padding:0 210px", "mo-fact", 1.2, stepS);
    var focus = mk(rootEl, "ab mo-line mo-focus", "top:470px", esc(it[1]));
    c.a(focus, merge(pop(4.6, 0.8, SPP, 0.2)));
    burst(c, rootEl, W / 2, 560, 20, 4.7, ctx.rnd, { speed: 820 });
    var vi = mk(rootEl, "ab mo-line mo-vi", "top:700px;padding:0 200px", esc(it[2]));
    c.a(vi, fadeUp(6.0, 0.7));
  });

  // 20. Say hello with Pip: Pip hops in and chats, in speech bubbles beside him.
  type("pip-hello", ["Say hello with Pip", "Chào hỏi cùng Pip"], C.pip, function (c, rootEl, it, ctx) {
    var hi = hello(ctx.now.h), i;
    var wrap = mk(rootEl, "ab mo-pipw", px(170, 170, 480, 480), '<div class="pipmoon"><img class="pip" src="assets/pip.svg" alt=""></div>');
    var times = [1.3, 3.9, 6.5];
    var ys = [[0.2, 620], [1.05, 0, SPB]];
    for (i = 0; i < times.length; i++) { ys.push([times[i], 0]); ys.push([times[i] + 0.2, -44, UP]); ys.push([times[i] + 0.7, 0, SPB]); }
    c.a(wrap, { y: ys, o: [[0.2, 0], [0.35, 1]] });
    for (i = 0; i < 3; i++) {
      var en = it[i][0].replace("{hello}", hi[0]), vi = it[i][1].replace("{hello_vi}", hi[1]);
      var b = mk(rootEl, "ab mo-pbub", px(780, 190, 1060, 330), '<div class="en"' + (en.length > 26 ? ' style="font-size:56px"' : "") + ">" + esc(en) + '</div><div class="v">' + esc(vi) + "</div>");
      b.style.webkitTransformOrigin = b.style.transformOrigin = "0 80%";
      var t0 = times[i], t1 = i < 2 ? times[i + 1] - 0.3 : DUR + 1;
      c.a(b, merge(pop(t0 + 0.1, 0.7, SPB, 0.3), t1 < DUR ? { s: [[t1, 1], [t1 + 0.25, 0.85, EI]], o: [[t1, 1], [t1 + 0.25, 0, EI]] } : null));
    }
    var tip = mk(rootEl, "ab mo-line mo-mean", "top:720px", "Say it with Pip! · Con nói cùng Pip nhé!");
    c.a(tip, fadeUp(8.2, 0.6));
  });

  // 21. Quick riddle: a pulsing question mark badge, word-by-word riddle, countdown and golden reveal.
  type("riddle", ["Quick riddle", "Câu đố vui"], C.riddles, function (c, rootEl, it, ctx) {
    var fx = layer(rootEl);
    var qBadge = mk(rootEl, "ab mo-rid-q", px(W / 2 - 58, 42, 116, 116), "?");
    c.a(qBadge, merge(pop(0.15, 0.7, SPB, 0.3), { s: [[2.5, 1], [3.3, 1.12, EIO], [4.1, 1, EIO], [5.8, 0.85, EI]], o: [[5.8, 1], [6.2, 0, EI]] }));
    words(c, rootEl, it[0], 190, "font-family:'Playfair Display',Georgia,serif;font-size:58px;font-weight:700", "", 0.4, 0.08);
    var viQ = mk(rootEl, "ab mo-line mo-vi", "top:295px", esc(it[1]));
    c.a(viQ, fadeUp(1.1, 0.6));
    countdown(c, rootEl, W / 2, 510, 2.2, 3);
    burst(c, fx, W / 2, 530, 24, 5.6, ctx.rnd, { speed: 760, cls: "mo-conf", colors: ["c1", "c2", "c3", "c4"], gravity: 380, up: 200 });
    var ansBox = mk(rootEl, "ab mo-rid-ans", px(W / 2 - 460, 440, 920, 190),
      '<div class="en">' + esc(it[2]) + '</div><div class="vi">' + esc(it[3]) + "</div>");
    c.a(ansBox, merge(pop(5.65, 0.7, SPB, 0.55), hop(6.6, 16, 0.6)));
  });

  // 22. Level up your English: swap a plain phrase for a vivid word with upward arrow and burst.
  type("upgrade", ["Level up your English", "Nâng cấp tiếng Anh"], C.upgrades, function (c, rootEl, it, ctx) {
    var fx = layer(rootEl);
    say(c, rootEl, "Instead of saying...", "Thay vì nói đơn giản...", 50, 0.15, 50, 30);
    var oldCard = mk(rootEl, "ab mo-up-old", px(W / 2 - 420, 195, 840, 108), esc(it[0]));
    c.a(oldCard, merge(pop(0.5, 0.6, SP, 0.7), { y: [[3.2, 0], [3.8, -14, EO]], s: [[3.2, 1], [3.8, 0.9, EO]], o: [[3.2, 1], [3.8, 0.42, EO]] }));
    var arr = mk(rootEl, "ab mo-up-arr", px(W / 2 - 36, 318, 72, 64), "&#9650;");
    c.a(arr, merge(pop(2.5, 0.5, SPB, 0.4), { y: [[3.1, 0], [3.7, -14, SPB], [4.3, 0, EIO]] }));
    burst(c, fx, W / 2, 470, 20, 3.6, ctx.rnd, { speed: 680 });
    var newCard = mk(rootEl, "ab mo-up-new", px(W / 2 - 480, 392, 960, 154), esc(it[1]));
    c.a(newCard, merge(pop(3.55, 0.75, SPB, 0.45), hop(5.2, 18, 0.65)));
    words(c, rootEl, it[2], 585, "", "mo-ex", 4.7, 0.08, function (w) {
      return w.toLowerCase().replace(/[^a-z]/g, "") === it[1].toLowerCase().replace(/[^a-z]/g, "");
    });
    var vi = mk(rootEl, "ab mo-line mo-vi", "top:705px", esc(it[3]));
    c.a(vi, fadeUp(5.8, 0.6));
  });

  // 23. Spot the fix: sentence with mistake, 3-2-1, red cross-out and gold correction drop-in.
  type("spotfix", ["Spot the fix", "Sửa lỗi nhanh"], C.spotfixes, function (c, rootEl, it, ctx) {
    var fx = layer(rootEl);
    say(c, rootEl, "Spot the mistake!", "Tìm chỗ cần sửa nhé!", 52, 0.15, 56, 32);
    var sent = mk(rootEl, "ab mo-line mo-fix-sent", "top:220px",
      esc(it[0]) + '<span class="mo-fix-bad">' + esc(it[1]) + '<i class="mo-fix-bar"></i></span>' + esc(it[3]));
    c.a(sent, fadeUp(0.45, 0.65));
    var badSpan = sent.getElementsByClassName("mo-fix-bad")[0];
    var bar = sent.getElementsByClassName("mo-fix-bar")[0];
    c.a(bar, { sx: [[0, 0], [4.95, 0], [5.4, 1, EO]], o: [[4.9, 0], [5.0, 1]] });
    c.a(badSpan, { o: [[5.1, 1], [5.6, 0.45, EO]] });
    countdown(c, rootEl, W / 2, 415, 2.0, 3);
    burst(c, fx, W / 2, 535, 18, 5.4, ctx.rnd, { speed: 620 });
    var fixPill = mk(rootEl, "ab mo-fix-good", px(W / 2 - 310, 460, 620, 122),
      '<small>SAY INSTEAD</small><b>' + esc(it[2]) + "</b>");
    c.a(fixPill, { y: [[5.25, -90], [6.0, 0, bounce]], o: [[5.25, 0], [5.4, 1]] });
    var tip = mk(rootEl, "ab mo-line mo-vi", "top:650px", esc(it[4]));
    c.a(tip, fadeUp(6.3, 0.65));
  });

  // 24. Sound spotlight: giant phoneme badge, halo rings and three hopping example words.
  type("phonics", ["Sound spotlight", "Âm tiếng Anh hôm nay"], C.phonics, function (c, rootEl, it, ctx) {
    var fx = layer(rootEl);
    say(c, rootEl, "Listen for the sound", "Chú ý âm nổi bật hôm nay", 44, 0.15, 52, 30);
    var ring1 = mk(rootEl, "ab mo-ph-ring", px(W / 2 - 140, 175, 280, 280));
    var ring2 = mk(rootEl, "ab mo-ph-ring outer", px(W / 2 - 175, 140, 350, 350));
    c.a(ring1, { s: [[0.3, 0.6], [1.1, 1, SP], [3.5, 1.07, EIO], [6.0, 1, EIO]], o: [[0.3, 0], [0.9, 0.75, EO]] });
    c.a(ring2, { s: [[0.5, 0.7], [1.4, 1, EO], [4.0, 1.06, EIO], [7.0, 1, EIO]], o: [[0.5, 0], [1.2, 0.45, EO]] });
    var badge = mk(rootEl, "ab mo-ph-badge", px(W / 2 - 115, 200, 230, 230), esc(it[0]));
    c.a(badge, merge(pop(0.3, 0.75, SPB, 0.35), hop(4.8, 22, 0.6)));
    burst(c, fx, W / 2, 315, 18, 0.75, ctx.rnd, { speed: 560 });
    var cw = 360, gap = 44, x0 = (W - 3 * cw - 2 * gap) / 2, i, re = new RegExp("(" + it[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "i");
    for (i = 0; i < it[3].length; i++) {
      var wHtml = esc(it[3][i]).replace(re, '<span class="gold">$1</span>');
      var card = mk(rootEl, "ab mo-ph-card", px(x0 + i * (cw + gap), 510, cw, 132), wHtml);
      c.a(card, merge(pop(1.6 + i * 0.25, 0.7, SPB, 0.55), hop(4.9 + i * 0.14, 24, 0.6)));
    }
    say(c, rootEl, it[1], it[2], 695, 2.7, 42, 28, 1560);
  });

  // 25. Hello around the world: spinning ring crest, country pill, big greeting and pronunciation guide.
  type("greetings", ["Hello around the world", "Xin chào khắp thế giới"], C.greetings, function (c, rootEl, it, ctx) {
    var fx = layer(rootEl);
    var crest = mk(rootEl, "ab mo-greet-ring", px(W / 2 - 180, 145, 360, 360));
    c.a(crest, { r: [[0, 0], [DUR, 90]], o: [[0.2, 0], [1.0, 0.5, EO]], s: [[0.2, 0.7], [1.1, 1, SP]] });
    var tag = mk(rootEl, "ab mo-line", "top:70px", '<span class="mo-pill">' + esc(it[0]) + ' <span class="pv">· ' + esc(it[1]) + "</span></span>");
    c.a(tag, fadeUp(0.25, 0.65));
    var greet = mk(rootEl, "ab mo-greet-word", "top:245px", esc(it[2]));
    c.a(greet, merge(pop(0.85, 0.8, SPB, 0.35), hop(4.2, 18, 0.6)));
    burst(c, fx, W / 2, 325, 20, 1.35, ctx.rnd, { speed: 700, cls: "mo-conf", colors: ["c1", "c2", "c3", "c4"], gravity: 320, up: 180 });
    var sayWay = mk(rootEl, "ab mo-line mo-ex", "top:470px", 'Say: <b>"' + esc(it[3]) + '"</b>');
    c.a(sayWay, fadeUp(2.3, 0.65));
    var mean = mk(rootEl, "ab mo-line mo-mean", "top:575px", esc(it[4]));
    c.a(mean, fadeUp(3.1, 0.65));
    var tryIt = mk(rootEl, "ab mo-line mo-vi", "top:705px", "Try saying it to someone next to you! · Thử chào bạn bên cạnh nhé!");
    c.a(tryIt, fadeUp(4.1, 0.6));
  });

  // 26. Lobby challenge: "TRY IT NOW" pill, speaking prompt word-by-word, sentence starter and example.
  type("challenge", ["Lobby challenge", "Thử thách sảnh chờ"], C.challenges, function (c, rootEl, it, ctx) {
    var fx = layer(rootEl);
    var pill = mk(rootEl, "ab mo-line", "top:58px", '<span class="mo-pill mo-ch-badge">TRY IT NOW! · THỬ NGAY!</span>');
    c.a(pill, merge(pop(0.2, 0.65, SPB, 0.6), hop(3.8, 12, 0.5)));
    words(c, rootEl, it[0], 175, "font-family:'Playfair Display',Georgia,serif;font-size:60px;font-weight:700", "", 0.45, 0.08);
    var vi = mk(rootEl, "ab mo-line mo-vi", "top:280px", esc(it[1]));
    c.a(vi, fadeUp(1.1, 0.6));
    var starter = mk(rootEl, "ab mo-ch-start", px(W / 2 - 440, 365, 880, 110),
      '<small>START WITH</small><b>"' + esc(it[2]) + '"</b>');
    c.a(starter, pop(2.0, 0.7, SP, 0.6));
    countdown(c, rootEl, W / 2, 575, 2.8, 3);
    burst(c, fx, W / 2, 590, 16, 6.0, ctx.rnd, { speed: 620 });
    var ex = mk(rootEl, "ab mo-ch-ex", px(W / 2 - 540, 560, 1080, 130), esc(it[3]));
    c.a(ex, pop(6.05, 0.75, SPB, 0.65));
  });

  // ------------------------------------------------------------ choosing, in turn
  var BY = {}, IDS = [], i0;
  for (i0 = 0; i0 < TYPES.length; i0++) { BY[TYPES[i0].id] = TYPES[i0]; IDS.push(TYPES[i0].id); }
  var STORE = "hec-motion-v1";
  function loadState() { try { return JSON.parse(localStorage.getItem(STORE) || "{}") || {}; } catch (e) { return {}; } }
  function saveState(s) { try { localStorage.setItem(STORE, JSON.stringify(s)); } catch (e) {} }
  function usable(id, feed) { var T = BY[id]; return !!T && (!T.ok || !!T.ok(feed || {})); }
  // All twenty in a shuffled order, each once, then a new order; never the
  // same one twice running, across the turn of the bag too.
  function shuffled(last, rand) {
    var a = IDS.slice(0), i, j, t;
    for (i = a.length - 1; i > 0; i--) { j = Math.floor(rand() * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t; }
    if (a[0] === last && a.length > 1) { j = 1 + Math.floor(rand() * (a.length - 1)); t = a[0]; a[0] = a[j]; a[j] = t; }
    return a;
  }
  function nextPick(feed, rand) {
    var st = loadState(), bag = st.bag || [], off = st.off || {}, guard = 0, id;
    rand = rand || Math.random;
    while (guard++ < 3 * IDS.length) {
      if (!bag.length) bag = shuffled(st.last, rand);
      id = bag.shift();
      if (!usable(id, feed)) continue;
      var item = off[id] || 0;
      off[id] = item + 1;
      st.bag = bag; st.off = off; st.last = id;
      saveState(st);
      return { id: id, item: item };
    }
    return { id: "word-drop", item: 0 };
  }
  function itemOf(T, n) {
    if (!T.list || !T.list.length) return n || 0;
    return T.list[((n || 0) % T.list.length + T.list.length) % T.list.length];
  }
  function build(rootEl, id, n, feed, opts) {
    var T = BY[id] || BY["word-drop"];
    var c = new Clip(rootEl, DUR);
    var ctx = { feed: feed || {}, now: hanoi(opts && opts.nowMs), rnd: rng(hash(T.id) + (n || 0) * 7919), n: n || 0 };
    backdrop(c, rootEl, rng(hash(T.id) * 31 + (n || 0)));
    T.build(c, rootEl, itemOf(T, n), ctx);
    return c;
  }

  // For the previews: the clip on screen, held still at a time.
  var current = null;
  var MANUAL = typeof location !== "undefined" && /[?&]capture=1/.test(location.search || "");

  // A scene for app.js's loop. Picks its animation when it comes on screen
  // (or plays the one given: the admin preview following the TV, ?motion=).
  function scene(feed, id, n) {
    var fixed = id ? { id: id, item: n || 0 } : null, clip = null, timer = null, pick = null;
    var sc = {
      t: fixed && BY[fixed.id] ? BY[fixed.id].t : ["Animation", "Hoạt hình"], k: fixed ? "m:" + fixed.id + ":" + fixed.item : "m:next", kind: "motion", maxMs: (DUR + 4) * 1000, at: 0,
      html: function () {
        pick = fixed || nextPick(feed);
        var T = BY[pick.id] || BY["word-drop"];
        sc.t = T.t;
        sc.k = "m:" + T.id + ":" + pick.item;
        return '<div class="mo"></div>';
      },
      play: function (el, done) {
        var rootEl = el.getElementsByClassName("mo")[0];
        if (!rootEl || !pick) { done(); return; }
        try {
          clip = build(rootEl, pick.id, pick.item, feed);
          clip.start(sc.at, MANUAL);
          current = clip;
        } catch (e) { clip = null; done(); return; }
        if (!MANUAL) timer = setTimeout(done, Math.max(500, (DUR - (sc.at || 0)) * 1000));
      },
      stop: function () {
        clearTimeout(timer);
        if (clip) clip.stop();
        if (current === clip) current = null;
        clip = null;
      }
    };
    return sc;
  }

  root.HEC_MOTION = {
    ids: IDS,
    types: TYPES,
    seconds: DUR,
    scene: scene,
    usable: usable,
    nextPick: nextPick,
    build: build,
    // previews: run the clip's word changes at t (CSS is frozen by the recorder)
    seek: function (t) { if (current) current.run(t); },
    _: { Clip: Clip, compileItem: compileItem, spring: spring, bezier: bezier, bounce: bounce, timeWords: timeWords, timeVi: timeVi,
      ordinal: ordinal, scramble: scramble, shuffled: shuffled, skyNames: skyNames, figures: figures, hello: hello, rng: rng }
  };
})(typeof window !== "undefined" ? window : this);

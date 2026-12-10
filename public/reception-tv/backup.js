/*
 * HEC reception TV: the backup for a class highlight the TV cannot play
 * (owner, 10 Dec 2026). ES5 ONLY (Chromium 38 on webOS 3.0).
 *
 * The lesson monitor server makes each approved clip's backup
 * (scripts/lesson-monitor/highlight_backup.py): its best still, its sound
 * cleaned, the sound's loudness ten times a second, and what is said with
 * each word's time. When the clip will not play here (an error, no picture in
 * 8 s, or a picture that stopped while the clock ran on: app.js videoScene),
 * the video is emptied and removed, and this holds the still with a slow
 * drift, plays the sound, moves sound bars with the real loudness, and shows
 * the words as they are said, each lighting up in turn.
 *
 * The sound plays through a hidden <video> made only after the clip's own
 * <video> is gone, so there is still ONE media element (the TV plays one at a
 * time), and music.js and the keep-awake watchdog treat it as the video it
 * replaced: the music stays off, the black keep-awake clip stays away.
 *
 * A clip that failed here is remembered for 3 days (localStorage
 * hec-bad-clips-v1): next time its backup starts at once, without a black
 * pause first.
 */
(function (root) {
  "use strict";
  var BARS = 28, TICK_MS = 100, BAD_KEY = "hec-bad-clips-v1", BAD_DAYS = 3;
  // the bars' shape: tall in the middle, like a voice
  var SHAPE = [];
  for (var i = 0; i < BARS; i++) { var x = (i + 0.5) / BARS - 0.5; SHAPE.push(0.35 + 0.65 * Math.exp(-x * x * 9)); }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  // single quotes: it goes inside a style="..." attribute
  function cssUrl(u) { return "url('" + String(u).replace(/["'\\\n\r<>]/g, "") + "')"; }

  function readBad() {
    var b = {};
    try { b = JSON.parse(root.localStorage.getItem(BAD_KEY) || "{}") || {}; } catch (e) { b = {}; }
    var now = Date.now(), out = {};
    for (var k in b) if (b.hasOwnProperty(k) && b[k] > now) out[k] = b[k];
    return out;
  }
  function isBad(id) { return !!(id && readBad()[id]); }
  function markBad(id) {
    if (!id) return;
    var b = readBad();
    b[id] = Date.now() + BAD_DAYS * 86400000;
    try { root.localStorage.setItem(BAD_KEY, JSON.stringify(b)); } catch (e) {}
  }

  function lineAt(lines, t) {
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      // a line comes in a moment early and stays a moment after its last word
      if (t >= l.s - 0.15 && t < l.e + 0.7 && (i + 1 >= lines.length || t < lines[i + 1].s - 0.15)) return i;
    }
    return -1;
  }

  function lineHtml(l) {
    if (!l.w || !l.w.length) return '<span class="w on">' + esc(l.t) + "</span>";
    var h = "";
    for (var i = 0; i < l.w.length; i++) h += (i ? " " : "") + '<span class="w">' + esc(l.w[i][2]) + "</span>";
    return h;
  }

  // The scene's picture and panel. b: the feed's backup; info: titles for the panel.
  function html(b, info) {
    var bars = "";
    for (var i = 0; i < BARS; i++) bars += "<i></i>";
    var title = info.title_vi || info.title_en || "";
    return '<div class="hlback' + (b.portrait ? " portrait" : "") + '">' +
      (b.bg ? '<div class="hb-bg" style="background-image:' + cssUrl(b.bg) + '"></div>' : "") +
      '<div class="hb-shade"></div>' +
      (b.poster_url ? '<div class="hb-pic"><div class="hb-img" style="background-image:' + cssUrl(b.poster_url) + '"></div></div>' : "") +
      '<div class="hb-panel">' +
        '<div class="hb-chip"><span class="hb-dot"></span>Nghe các con nói · <em>Listen to the children</em></div>' +
        (title ? '<div class="hb-title">' + esc(title) + "</div>" : "") +
        '<div class="hb-bars">' + bars + "</div>" +
        '<div class="hb-sub"><div class="hb-line"></div></div>' +
        '<div class="hb-prog"><i></i></div>' +
      "</div></div>";
  }

  // Put the backup into `box` (the scene's .videoscene) and play it from `from`
  // seconds. cb(state) is called with "playing", then once with "ended" or
  // "failed". Returns { stop }.
  function start(box, b, info, from, cb) {
    var wrap = document.createElement("div");
    wrap.innerHTML = html(b, info);
    var scene = wrap.firstChild;
    box.appendChild(scene);
    box.className += " hb-on";
    var bars = scene.querySelector(".hb-bars").getElementsByTagName("i");
    var lineEl = scene.querySelector(".hb-line");
    var prog = scene.querySelector(".hb-prog i");
    var lines = b.lines || [], level = b.level || "", shown = -2, spans = [];
    var snd = document.createElement("video");
    snd.className = "hb-snd";
    snd.setAttribute("preload", "auto");
    snd.src = b.audio_url;
    box.appendChild(snd);
    var over = false, started = false, tick = null, wait = null, lastT = -1, still = 0;
    if (!lines.length) {
      // no subtitles (no consent to send the sound out): the clip's own caption stays
      lineEl.innerHTML = '<span class="w on">' + esc(info.title_en || info.title_vi || "") + "</span>";
      lineEl.className = "hb-line quiet";
    }
    function finish(why) {
      if (over) return; over = true;
      clearInterval(tick); clearTimeout(wait);
      try { snd.pause(); snd.removeAttribute("src"); snd.load(); } catch (e) {}
      cb(why);
    }
    function frame() {
      var t = snd.currentTime || 0, d = snd.duration || b.secs || 0;
      var k = Math.floor(t * 10), lv = k < level.length ? (+level.charAt(k)) / 9 : 0;
      for (var i = 0; i < bars.length; i++) {
        var wob = 0.72 + 0.28 * Math.sin(t * 7.3 + i * 1.7);
        var h = Math.max(0.05, lv * SHAPE[i] * wob);
        bars[i].style.webkitTransform = bars[i].style.transform = "scaleY(" + h.toFixed(3) + ")";
      }
      if (d > 0) prog.style.webkitTransform = prog.style.transform = "scaleX(" + Math.min(1, t / d).toFixed(4) + ")";
      if (lines.length) {
        var li = lineAt(lines, t);
        if (li !== shown) {
          shown = li;
          lineEl.className = "hb-line" + (li < 0 ? " gone" : "");
          if (li >= 0) { lineEl.innerHTML = lineHtml(lines[li]); spans = lineEl.getElementsByTagName("span"); }
        }
        if (li >= 0 && lines[li].w && lines[li].w.length) {
          var ws = lines[li].w;
          for (var j = 0; j < spans.length && j < ws.length; j++) {
            var on = t >= ws[j][0] - 0.05;
            if ((spans[j].className === "w on") !== on) spans[j].className = on ? "w on" : "w";
          }
        }
      }
      // the sound itself stopped moving for 6 s: give up on this one
      if (started && !snd.paused) {
        if (t === lastT) { if (++still >= 60) finish("failed"); } else still = 0;
        lastT = t;
      }
    }
    snd.onplaying = function () { if (!started) { started = true; cb("playing"); } };
    snd.onended = function () { finish("ended"); };
    snd.onerror = function () { finish("failed"); };
    snd.onloadedmetadata = function () { try { if (from > 0.5 && from < snd.duration - 1) snd.currentTime = from; } catch (e) {} };
    wait = setTimeout(function () { if (!started) finish("failed"); }, 10000);
    tick = setInterval(frame, TICK_MS);
    try { var pr = snd.play(); if (pr && pr["catch"]) pr["catch"](function () {}); } catch (e) {}
    return { stop: function () { finish("stopped"); } };
  }

  root.HEC_BACKUP = { start: start, html: html, isBad: isBad, markBad: markBad, lineAt: lineAt };
})(this);

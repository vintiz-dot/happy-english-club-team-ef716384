/* HEC reception display: live Hanoi weather simulator (ES5 only, Chromium 38 / webOS 3.0 safe).
 * Reads current Hanoi weather from Open-Meteo every 15 minutes (no API key, cached in localStorage),
 * simulates matching falling snow / rain / storm / mist / sun motes / starlight, accumulates a snowdrift
 * or rain shimmer ridge along the top of the bottom ticker bar, and adds subtle frosted glass corners.
 * Supports ?weather=snow|rain|storm|fog|cloudy|clear-day|clear-night|off for instant preview.
 * Pauses automatically while a highlight <video> plays so the single-media TV keeps full smoothness.
 */
(function (w) {
  "use strict";
  var doc = w.document;
  if (!doc) return;

  var CACHE_KEY = "hec-tv-weather-v1";
  var TTL_MS = 15 * 60 * 1000;
  var URL = "https://api.open-meteo.com/v1/forecast?latitude=21.0285&longitude=105.8542&current=weather_code,temperature_2m,wind_speed_10m,is_day&timezone=Asia%2FHo_Chi_Minh";
  var CAPTURE = /[?&]capture=1/.test((w.location && w.location.search) || "");
  var TF = "webkitTransform" in doc.documentElement.style ? "webkitTransform" : "transform";

  function queryOverride() {
    var m = /[?&]weather=([a-z-]+)/i.exec((w.location && w.location.search) || "");
    if (!m) return "";
    var v = m[1].toLowerCase();
    if (v === "sun" || v === "sunny") return "clear-day";
    if (v === "night" || v === "clear") return "clear-night";
    return v;
  }

  function classify(code, isDay) {
    var c = Math.round(code || 0);
    if (c === 71 || c === 73 || c === 75 || c === 77 || c === 85 || c === 86) return "snow";
    if (c === 95 || c === 96 || c === 99) return "storm";
    if ((c >= 51 && c <= 67) || c === 80 || c === 81 || c === 82) return "rain";
    if (c === 45 || c === 48) return "fog";
    if (c === 2 || c === 3) return "cloudy";
    return isDay ? "clear-day" : "clear-night";
  }

  function labelFor(kind) {
    if (kind === "snow") return ["Snowfall", "Tuyết rơi"];
    if (kind === "storm") return ["Thunderstorm", "Mưa dông"];
    if (kind === "rain") return ["Rain", "Trời mưa"];
    if (kind === "fog") return ["Misty", "Sương mù"];
    if (kind === "cloudy") return ["Cloudy", "Nhiều mây"];
    if (kind === "clear-day") return ["Sunny", "Nắng đẹp"];
    return ["Clear night", "Đêm quang"];
  }

  function isHanoiDay() {
    var h = new Date(Date.now() + 7 * 3600 * 1000).getUTCHours();
    return h >= 6 && h < 18;
  }

  function seedRand(s) {
    var x = Math.sin(s * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  function put(el, tf, op) {
    if (el.__tf !== tf) { el.style[TF] = tf; el.__tf = tf; }
    var o = op >= 0.999 ? "" : (op <= 0 ? "0" : op.toFixed(3));
    if (el.__op !== o) { el.style.opacity = o; el.__op = o; }
  }

  function crestSvg(kind) {
    if (kind === "snow") {
      return '<svg viewBox="0 0 1920 26" width="1920" height="26">' +
        '<defs><linearGradient id="tv-snow" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="#f5faff"/><stop offset="70%" stop-color="#d8ebff"/><stop offset="100%" stop-color="#b4d5f7"/>' +
        '</linearGradient></defs>' +
        '<path d="M0 26 Q55 8 140 12 Q240 17 340 8 Q460 2 590 11 Q720 18 860 8 Q980 2 1120 11 Q1260 18 1400 7 Q1540 2 1680 12 Q1810 18 1920 10 L1920 26 Z" fill="url(#tv-snow)"/>' +
        '</svg>';
    }
    if (kind === "rain" || kind === "storm") {
      return '<svg viewBox="0 0 1920 26" width="1920" height="26">' +
        '<path d="M0 26 Q220 15 440 20 Q680 24 940 16 Q1200 12 1460 20 Q1700 24 1920 16 L1920 26 Z" fill="rgba(168,216,255,0.40)"/>' +
        '<circle cx="280" cy="14" r="4" fill="rgba(224,244,255,0.85)"/><circle cx="760" cy="12" r="3.5" fill="rgba(224,244,255,0.8)"/>' +
        '<circle cx="1290" cy="14" r="4.2" fill="rgba(224,244,255,0.85)"/><circle cx="1640" cy="13" r="3.2" fill="rgba(224,244,255,0.75)"/>' +
        '</svg>';
    }
    if (kind === "fog" || kind === "cloudy") {
      return '<svg viewBox="0 0 1920 26" width="1920" height="26">' +
        '<path d="M0 26 Q220 4 440 12 Q680 20 960 6 Q1260 2 1540 13 Q1740 8 1920 26 Z" fill="rgba(215,232,252,0.44)"/>' +
        '</svg>';
    }
    var col = kind === "clear-day" ? "rgba(255,228,152,0.72)" : "rgba(208,232,255,0.58)";
    return '<svg viewBox="0 0 1920 26" width="1920" height="26">' +
      '<rect x="60" y="21" width="1800" height="4" rx="2" fill="' + col + '"/>' +
      '</svg>';
  }

  function frostCornerSvg(kind) {
    var col = kind === "clear-day" ? "#f5d388" : (kind === "rain" || kind === "storm") ? "#a6d5ff" : "#dceeff";
    var fill = kind === "clear-day" ? "rgba(245,211,136,0.16)" : (kind === "rain" || kind === "storm") ? "rgba(155,208,255,0.18)" : "rgba(220,238,255,0.22)";
    return '<svg viewBox="0 0 260 160" width="260" height="160">' +
      '<defs><radialGradient id="tv-fr-' + kind + '" cx="0%" cy="100%" r="92%">' +
      '<stop offset="0%" stop-color="' + fill + '"/><stop offset="65%" stop-color="' + fill + '" stop-opacity="0.22"/><stop offset="100%" stop-color="' + fill + '" stop-opacity="0"/>' +
      '</radialGradient></defs>' +
      '<rect x="0" y="0" width="260" height="160" fill="url(#tv-fr-' + kind + ')"/>' +
      '<g stroke="' + col + '" stroke-linecap="round" fill="none" opacity="0.58">' +
      '<path d="M0 158 L78 102 M24 158 L120 128 M4 124 L52 74 M0 90 L36 52 M56 158 L164 144" stroke-width="1.8"/>' +
      '<path d="M40 128 L32 108 M40 128 L60 128 M76 138 L68 124 M76 138 L94 136" stroke-width="1.3"/>' +
      '</g></svg>';
  }

  function cloudSvg() {
    return '<svg viewBox="0 0 240 88" width="420" height="150">' +
      '<defs><linearGradient id="tv-cl" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#e3f0ff" stop-opacity="0.46"/><stop offset="100%" stop-color="#8eb2de" stop-opacity="0.14"/>' +
      '</linearGradient></defs>' +
      '<path d="M36 74 H204 C220 74 230 64 230 52 C230 40 220 31 206 31 C204 16 190 6 172 6 C158 6 146 13 140 24 C133 14 120 8 104 8 C82 8 64 22 60 40 C56 38 50 37 44 37 C24 37 10 49 10 61 C10 69 21 74 36 74 Z" fill="url(#tv-cl)"/>' +
      '</svg>';
  }

  var state = { kind: isHanoiDay() ? "clear-day" : "clear-night", tempC: null, loaded: false };
  var box = null, crest = null, frostL = null, frostR = null, pill = null, particles = [], clouds = [];
  var frame = 0, timer = null, startAt = Date.now();

  function buildDom() {
    var stage = doc.getElementById("stage");
    var bottom = doc.getElementById("bottom");
    var topBar = doc.getElementById("top");
    if (!stage || !bottom) return false;
    if (doc.getElementById("fx-weather")) return true;

    box = doc.createElement("div");
    box.id = "fx-weather";
    stage.insertBefore(box, bottom);

    for (var i = 0; i < 28; i++) {
      var el = doc.createElement("div");
      el.className = "wx-p" + (i % 4 === 0 ? " big" : "");
      box.appendChild(el);
      particles.push({
        el: el,
        x: seedRand(i * 7.3 + 1) * 1900,
        y: seedRand(i * 3.7 + 2) * 860,
        speed: 0.7 + seedRand(i * 5.1 + 3) * 1.1,
        sway: 16 + seedRand(i * 2.3 + 4) * 36,
        phase: seedRand(i * 9.1 + 5) * 600
      });
    }

    for (var j = 0; j < 5; j++) {
      var cel = doc.createElement("div");
      cel.className = "wx-cloud";
      cel.innerHTML = cloudSvg();
      box.appendChild(cel);
      clouds.push({ el: cel, x: j * 440, y: 40 + j * 145, speed: 0.7 + (j % 3) * 0.35 });
    }

    frostL = doc.createElement("div");
    frostL.className = "wx-frost-bl";
    box.appendChild(frostL);

    frostR = doc.createElement("div");
    frostR.className = "wx-frost-br";
    box.appendChild(frostR);

    crest = doc.createElement("div");
    crest.id = "wx-crest";
    box.appendChild(crest);

    if (topBar && !doc.getElementById("wx-pill")) {
      pill = doc.createElement("div");
      pill.id = "wx-pill";
      topBar.appendChild(pill);
    }
    return true;
  }

  function applyKind(kind, tempC) {
    if (!box) return;
    if (kind === "off") {
      box.style.display = "none";
      if (pill) pill.style.display = "none";
      return;
    }
    box.style.display = "";
    box.className = "wx-" + kind;
    crest.innerHTML = crestSvg(kind);
    frostL.innerHTML = frostCornerSvg(kind);
    frostR.innerHTML = frostCornerSvg(kind);
    if (pill) {
      var lab = labelFor(kind);
      pill.style.display = "";
      pill.innerHTML = "Hanoi" + (tempC != null ? " · <b>" + tempC + "\u00b0C</b>" : "") + " · " + lab[0];
    }
    startAt = Date.now();
  }

  function videoActive() {
    var sc = doc.getElementById("scenes");
    if (!sc) return false;
    var vids = sc.getElementsByTagName("video");
    return vids && vids.length > 0;
  }

  function step() {
    if (!box || state.kind === "off" || videoActive()) return;
    frame++;
    var k = state.kind, i, p, x, y, op;
    var elapsed = (Date.now() - startAt) / 1000;
    if (k === "snow" && crest) {
      var grow = Math.min(1, 0.25 + elapsed / 18 * 0.75);
      put(crest, "scaleY(" + grow.toFixed(3) + ")", 0.96);
    } else if (crest) {
      put(crest, "scaleY(1)", 0.85 + 0.12 * Math.sin(frame * 0.08));
    }

    for (i = 0; i < clouds.length; i++) {
      var cl = clouds[i];
      if (k === "cloudy" || k === "fog") {
        x = ((cl.x + frame * 1.1 * cl.speed) % 2400) - 440;
        put(cl.el, "translate3d(" + Math.round(x) + "px," + Math.round(cl.y + Math.sin(frame * 0.02 + i) * 10) + "px,0)", k === "fog" ? 0.62 : 0.48);
      } else {
        put(cl.el, "translate3d(-999px,0,0)", 0);
      }
    }

    for (i = 0; i < particles.length; i++) {
      p = particles[i];
      if (k === "snow") {
        y = ((frame * 1.6 * p.speed + p.phase) % 920) - 20;
        x = p.x + Math.sin((frame + p.phase) * 0.03) * p.sway;
        op = y < 40 ? y / 40 : (y > 820 ? Math.max(0, (880 - y) / 60) : 0.82);
        put(p.el, "translate3d(" + Math.round(x) + "px," + Math.round(y) + "px,0)", op);
      } else if (k === "rain" || k === "storm") {
        var mult = k === "storm" ? 22 : 16;
        y = ((frame * mult * p.speed + p.phase * 4) % 960) - 50;
        x = (p.x - y * 0.22 + 1920) % 1920;
        op = y < 20 || y > 840 ? 0 : 0.65;
        put(p.el, "translate3d(" + Math.round(x) + "px," + Math.round(y) + "px,0) rotate(13deg)", op);
      } else if (k === "fog" || k === "cloudy") {
        if (i >= 18) { put(p.el, "translate3d(-999px,0,0)", 0); continue; }
        x = ((p.x + frame * 3.2 * p.speed) % 2060) - 100;
        y = (p.y + frame * 0.35 * p.speed) % 860;
        put(p.el, "translate3d(" + Math.round(x) + "px," + Math.round(y) + "px,0)", 0.58);
      } else if (k === "clear-day") {
        if (i >= 18) { put(p.el, "translate3d(-999px,0,0)", 0); continue; }
        x = p.x + Math.sin((frame + p.phase) * 0.018) * 32;
        y = p.y - Math.cos((frame + p.phase) * 0.015) * 24;
        op = 0.28 + 0.32 * (0.5 + 0.5 * Math.sin((frame + p.phase) * 0.04));
        put(p.el, "translate3d(" + Math.round(x) + "px," + Math.round(y) + "px,0)", op);
      } else {
        if (i >= 20) { put(p.el, "translate3d(-999px,0,0)", 0); continue; }
        op = 0.2 + 0.65 * (0.5 + 0.5 * Math.sin((frame + p.phase) * 0.05));
        put(p.el, "translate3d(" + Math.round(p.x) + "px," + Math.round(p.y * 0.72) + "px,0)", op);
      }
    }
  }

  function fetchLive() {
    if (CAPTURE || typeof XMLHttpRequest === "undefined") return;
    try {
      var cached = JSON.parse(w.localStorage.getItem(CACHE_KEY) || "null");
      if (cached && cached.kind && (Date.now() - cached.at) < TTL_MS) {
        state.kind = cached.kind;
        state.tempC = cached.tempC;
        applyKind(state.kind, state.tempC);
        return;
      }
    } catch (e) {}

    try {
      var xhr = new XMLHttpRequest();
      xhr.open("GET", URL, true);
      xhr.timeout = 8000;
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4 || xhr.status !== 200) return;
        try {
          var data = JSON.parse(xhr.responseText);
          var cur = data && data.current;
          if (!cur) return;
          var isDay = typeof cur.is_day === "number" ? cur.is_day === 1 : isHanoiDay();
          state.kind = classify(cur.weather_code, isDay);
          state.tempC = typeof cur.temperature_2m === "number" ? Math.round(cur.temperature_2m) : null;
          applyKind(state.kind, state.tempC);
          try {
            w.localStorage.setItem(CACHE_KEY, JSON.stringify({ kind: state.kind, tempC: state.tempC, at: Date.now() }));
          } catch (e2) {}
        } catch (e1) {}
      };
      xhr.send();
    } catch (e) {}
  }

  function start() {
    var ov = queryOverride();
    if (ov === "off") return;
    if (!buildDom()) return;
    if (ov) {
      state.kind = ov;
      applyKind(ov, null);
    } else {
      applyKind(state.kind, state.tempC);
      fetchLive();
      if (!CAPTURE) setInterval(fetchLive, TTL_MS);
    }
    step();
    if (!CAPTURE) timer = setInterval(step, 50);
  }

  w.HECWeather = {
    classify: classify,
    labelFor: labelFor,
    setPreview: function (kind) { state.kind = kind; applyKind(kind, state.tempC); step(); },
    stop: function () { if (timer) { clearInterval(timer); timer = null; } }
  };

  if (doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})(window);

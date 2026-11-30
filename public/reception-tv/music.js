/* HEC reception display: background music.
 *
 * ES5 ONLY (Chromium 38 on the reception TV): no arrow functions, let/const,
 * template strings, fetch or Promise-only APIs.
 *
 * Owner, 30 Nov 2026: kids' music plays in reception whenever no lesson is
 * running (before the first lesson, between lessons, after the last one) and
 * stops for every lesson. It also gives way to a video playing with sound,
 * and stops when the display app is not the one in front.
 *
 * Reads the reception-music edge function (same display token as the feed)
 * every 5 minutes: on/off, volume, the songs and today's lesson times. Plays
 * through ONE <audio> element: never #keepawake and never another <video>
 * (a 2016 webOS TV may have a single video decoder). While a song plays, its
 * credit (title, artist, licence) shows above the ticker: CC BY songs need it.
 *
 * The packaged app (screen "tv") plays. A browser preview stays silent unless
 * its address has ?music=1. The decisions are pure and exported as HEC_MUSIC,
 * so `scripts/pgtest/reception-music.test.mjs` runs them in Node.
 */
(function (root) {
  "use strict";

  // "17:10" or "17:10:00" -> minutes after midnight; anything else -> null.
  function mins(s) {
    var m = /^(\d{1,2}):(\d{2})/.exec(String(s || ""));
    return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : null;
  }

  // Hanoi wall clock (UTC+7, no daylight saving) from a UTC timestamp in ms.
  function hanoiNow(ms) {
    var d = new Date(ms + 7 * 3600 * 1000);
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return { day: d.getUTCFullYear() + "-" + p(d.getUTCMonth() + 1) + "-" + p(d.getUTCDate()), minutes: d.getUTCHours() * 60 + d.getUTCMinutes() };
  }

  /**
   * Is a lesson running? lessons: [{ start, end }] for `day`. A lesson runs
   * from its start up to (not including) its end. null when the list is for
   * another day: the times are unknown then.
   */
  function inLesson(lessons, day, now) {
    if (!now || !day || day !== now.day) return null;
    var t = now.minutes, i, a, b;
    for (i = 0; i < (lessons || []).length; i++) {
      if (!lessons[i]) continue;
      a = mins(lessons[i].start); b = mins(lessons[i].end);
      if (a == null || b == null) continue;
      if (b < a) b = a;
      if (t >= a && t < b) return true;
    }
    return false;
  }

  /**
   * What the player should do now: "play", or why it is quiet.
   * s: { loaded, enabled, tracks, lessons, day, hidden, videoSound }
   */
  function decide(s, now) {
    if (!s || !s.loaded) return "loading";
    if (!s.enabled) return "off";
    if (!s.tracks || !s.tracks.length) return "no-songs";
    if (s.hidden) return "hidden";
    var lesson = inLesson(s.lessons, s.day, now);
    if (lesson === null) return "stale"; // an old list (no Wi-Fi since yesterday): stay quiet rather than play over a lesson
    if (lesson) return "lesson";
    if (s.videoSound) return "video";
    return "play";
  }

  // A play order: every song once, shuffled (rnd() in [0, 1)), and not
  // starting with `avoid` (the song that just ended) when there is a choice.
  function shuffle(n, rnd, avoid) {
    var order = [], i, j, tmp;
    for (i = 0; i < n; i++) order.push(i);
    for (i = n - 1; i > 0; i--) { j = Math.floor(rnd() * (i + 1)); tmp = order[i]; order[i] = order[j]; order[j] = tmp; }
    if (n > 1 && order[0] === avoid) { tmp = order[0]; order[0] = order[1]; order[1] = tmp; }
    return order;
  }

  // The credit line for a song: "Title · Artist · Licence".
  function credit(t) {
    if (!t) return "";
    return String(t.title || "") + (t.artist ? " · " + t.artist : "") + (t.licence ? " · " + t.licence : "");
  }

  /**
   * The songs with where to play each from: the copy bundled in the TV app
   * (local: storage name -> "music/<file>", from music/local.js, written by
   * scripts/reception-tv-music.mjs at install) or, for a song added since the
   * last install, its Supabase URL. Bundled songs cost no download at all.
   */
  function withLocal(tracks, local) {
    var out = [], i, t, k, c;
    for (i = 0; i < (tracks || []).length; i++) {
      t = tracks[i]; c = {};
      for (k in t) if (t.hasOwnProperty(k)) c[k] = t[k];
      c.local = !!(local && t.name && local.hasOwnProperty(t.name));
      c.src = c.local ? local[t.name] : t.url;
      out.push(c);
    }
    return out;
  }

  root.HEC_MUSIC = { mins: mins, hanoiNow: hanoiNow, inLesson: inLesson, decide: decide, shuffle: shuffle, credit: credit, withLocal: withLocal };

  // ------------------------------------------------------------ the player
  if (typeof document === "undefined" || !document.createElement || !root.HEC_RECEPTION || typeof location === "undefined") return;
  var CFG = root.HEC_RECEPTION;
  var FORCE = /[?&]music=1/.test(location.search);
  if (!FORCE && (CFG.screen !== "tv" || /[?&]demo=1/.test(location.search))) return;
  var MUSIC_URL = CFG.musicUrl || String(CFG.feedUrl || "").replace(/reception-feed.*$/, "reception-music");
  if (!MUSIC_URL) return;
  // The songs bundled in the packaged app (absent in a browser preview: everything streams).
  (function () {
    var s = document.createElement("script");
    s.src = "music/local.js";
    s.onerror = function () {};
    (document.head || document.body).appendChild(s);
  })();

  var FETCH_MS = 5 * 60 * 1000, CHECK_MS = 2000, FADE_MS = 2500, QUICK_FADE_MS = 400, STEP_MS = 100, STUCK_MS = 30000;
  var state = { loaded: false, enabled: false, volume: 35, tracks: [], lessons: [], day: "", hidden: false, videoSound: false };
  var audio = null, pill = null, order = [], pos = -1, current = null, fading = null, stopping = false;
  var failures = 0, lastKey = "", target = 0.35, lastT = -1, stuckFor = 0;

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function fetchMusic() {
    var xhr = new XMLHttpRequest();
    xhr.open("POST", MUSIC_URL, true);
    xhr.setRequestHeader("Content-Type", "application/json");
    if (CFG.apiKey) { xhr.setRequestHeader("apikey", CFG.apiKey); xhr.setRequestHeader("Authorization", "Bearer " + CFG.apiKey); }
    xhr.timeout = 20000;
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      var d = null;
      if (xhr.status === 200) { try { d = JSON.parse(xhr.responseText); } catch (e) { d = null; } }
      if (d && !d.error) apply(d);
      // On a failure the last list stays; decide() goes quiet once its day has passed.
    };
    var tok = CFG.token;
    if (!tok) { try { tok = localStorage.getItem("hec-reception-token") || ""; } catch (e) { tok = ""; } }
    xhr.send(JSON.stringify({ token: tok, screen: CFG.screen || "browser" }));
  }

  function apply(d) {
    var tracks = withLocal(d.tracks || [], root.HEC_MUSIC_LOCAL || null), urls = [], i;
    for (i = 0; i < tracks.length; i++) urls.push(tracks[i].url);
    state.loaded = true;
    state.enabled = d.enabled !== false;
    state.volume = typeof d.volume === "number" ? d.volume : 35;
    state.tracks = tracks;
    state.lessons = d.lessons || [];
    state.day = d.today || "";
    target = Math.max(0, Math.min(1, state.volume / 100));
    failures = 0;
    if (urls.join("|") !== lastKey) {
      lastKey = urls.join("|");
      order = shuffle(tracks.length, Math.random, -1);
      pos = -1;
      // A song an admin removed stops now; one still listed plays on.
      if (current && urls.join("|").indexOf(current.url) < 0) { current = null; if (audio) { audio.pause(); hideCredit(); } }
    }
  }

  function playSafe(a) {
    try { var p = a.play(); if (p && p["catch"]) p["catch"](function () {}); } catch (e) {}
  }

  function fadeTo(v, ms, then) {
    if (fading) { clearInterval(fading); fading = null; }
    var a = audio, from = a.volume, steps = Math.max(1, Math.round(ms / STEP_MS)), k = 0;
    fading = setInterval(function () {
      k++;
      try { a.volume = Math.max(0, Math.min(1, from + (v - from) * (k / steps))); } catch (e) {}
      if (k >= steps) { clearInterval(fading); fading = null; if (then) then(); }
    }, STEP_MS);
  }

  function ensureAudio() {
    if (audio) return audio;
    audio = document.createElement("audio");
    audio.preload = "auto";
    audio.style.display = "none";
    audio.addEventListener("ended", function () { current = null; failures = 0; tick(); }, false);
    audio.addEventListener("error", function () {
      if (!current) return;
      // A bundled file that will not play: stream that song from now on.
      if (current.local) { current.local = false; current.src = current.url; audio.src = current.url; try { audio.load(); } catch (e) {} playSafe(audio); return; }
      current = null; failures++;
    }, false);
    document.body.appendChild(audio);
    return audio;
  }

  function startNext() {
    var n = state.tracks.length;
    pos++;
    if (pos >= order.length || order.length !== n) { order = shuffle(n, Math.random, order[pos - 1]); pos = 0; }
    current = state.tracks[order[pos]];
    var a = ensureAudio();
    stopping = false; lastT = -1; stuckFor = 0;
    a.volume = 0;
    a.src = current.src || current.url;
    try { a.load(); } catch (e) {}
    playSafe(a);
    fadeTo(target, FADE_MS);
    showCredit(current);
  }

  // Fade out and pause, keeping the place in the song for later.
  function quiet(ms) {
    if (!audio || audio.paused || stopping) return;
    stopping = true;
    fadeTo(0, ms, function () { audio.pause(); stopping = false; hideCredit(); });
  }

  function videoWithSound() {
    var vids = document.getElementsByTagName("video"), i, v;
    for (i = 0; i < vids.length; i++) {
      v = vids[i];
      if (v.id === "keepawake") continue;
      if (!v.muted && !v.paused && !v.ended && v.volume > 0) return true;
    }
    return false;
  }

  function showCredit(t) {
    if (!pill) {
      pill = document.createElement("div");
      pill.id = "music-credit";
      pill.style.cssText = "position:absolute;right:64px;bottom:92px;max-width:900px;padding:8px 20px;border-radius:22px;" +
        "background:rgba(7,19,48,0.8);border:1px solid rgba(226,192,120,0.45);color:#dfe6f5;font-size:18px;line-height:24px;" +
        "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;z-index:50;";
      (document.getElementById("stage") || document.body).appendChild(pill);
    }
    pill.innerHTML = '<span style="color:#e2c078">♫</span> ' + esc(credit(t));
    pill.style.display = "block";
  }
  function hideCredit() { if (pill) pill.style.display = "none"; }

  function tick() {
    state.hidden = !!(document.hidden || document.webkitHidden);
    state.videoSound = videoWithSound();
    var d = decide(state, hanoiNow(Date.now()));
    if (d !== "play") { quiet(d === "video" ? QUICK_FADE_MS : FADE_MS); return; }
    if (failures >= state.tracks.length) return; // every song failed: wait for the next list
    if (!current) { startNext(); return; }
    if (audio.paused || stopping) {
      stopping = false;
      playSafe(audio);
      fadeTo(target, FADE_MS);
      showCredit(current);
      return;
    }
    if (!fading && Math.abs(audio.volume - target) > 0.01) audio.volume = target; // the admin changed the volume
    // A song that stops moving for 30 s (a dropped download) is skipped.
    if (audio.currentTime === lastT) {
      stuckFor += CHECK_MS;
      if (stuckFor >= STUCK_MS) { current = null; failures++; stuckFor = 0; }
    } else { lastT = audio.currentTime; stuckFor = 0; }
  }

  function begin() {
    fetchMusic();
    setInterval(fetchMusic, FETCH_MS);
    setInterval(tick, CHECK_MS);
    document.addEventListener("visibilitychange", tick, false);
    document.addEventListener("webkitvisibilitychange", tick, false);
  }
  // Let the display draw its first scene before the music starts.
  setTimeout(begin, 3000);
})(typeof window !== "undefined" ? window : this);

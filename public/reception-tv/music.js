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
   * What the player should do now: "play", or why it is quiet. "video": a
   * video is on screen. The music stops for every video, muted or not, and
   * lets go of the TV's sound output (9 Dec 2026: with the music playing
   * underneath, a highlight played for a second and then froze).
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
   * A song with a TV copy (tv_url: 24 kHz, one channel, made by
   * scripts/reception-tv-songs.mjs) streams that copy: unpacking it needs about
   * a quarter of the memory (10 Dec 2026). `bytes` stays the song's own size,
   * so MAX_BYTES still skips a song by its length.
   */
  function withLocal(tracks, local) {
    var out = [], i, t, k, c;
    for (i = 0; i < (tracks || []).length; i++) {
      t = tracks[i]; c = {};
      for (k in t) if (t.hasOwnProperty(k)) c[k] = t[k];
      if (t.tv_url) c.url = t.tv_url;
      c.local = !!(local && t.name && local.hasOwnProperty(t.name));
      c.src = c.local ? local[t.name] : c.url;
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

  // Songs play through the Web Audio API, NEVER an <audio> element (8 Dec
  // 2026). This TV plays one HTML media element at a time: an <audio>
  // element playing music took the media pipeline from every <video>, so
  // class highlights showed black while the music played, and the black
  // keep-awake clip stopped too, so the screensaver came on. LG's answer:
  // "only one video or audio can play at a time; use the Web Audio API for
  // background music". A song is downloaded, decoded into memory and played
  // from there; the one media element stays free for #keepawake and the
  // videos. One song is held at a time (a 4-minute song is about 90 MB
  // decoded), and a file over MAX_BYTES is skipped.
  var FETCH_MS = 5 * 60 * 1000, CHECK_MS = 2000, FADE_MS = 2500, QUICK_FADE_MS = 400, STEP_MS = 100;
  // 6 MB is about 6 minutes of these songs (128 kbps AAC; the longest is 4 MB).
  // Decoding needs the whole song at its own rate for a moment (about 90 MB
  // for 4 minutes), so a longer file is skipped (10 Dec 2026, memory).
  var LOAD_MS = 90000, MAX_BYTES = 6 * 1024 * 1024;
  // A page the TV has just restarted (app.js sets HEC_RESTARTED from restarts.js) loads the feed and builds its first
  // scenes; decoding a song on top of that is the biggest single use of memory, so its first song waits HOLD_MS
  // (10 Dec 2026: three restarts in 30 s at the 21:00 pick-up, each about 12 s after the page started).
  var HOLD_MS = CFG.musicHoldMs != null ? +CFG.musicHoldMs : 60 * 1000, holdUntil = 0;
  var state = { loaded: false, enabled: false, volume: 35, tracks: [], lessons: [], day: "", hidden: false, videoSound: false };
  var AC = root.AudioContext || root.webkitAudioContext;
  var OAC = root.OfflineAudioContext || root.webkitOfflineAudioContext;
  var ctx = null, gain = null, pill = null, order = [], pos = -1, current = null, fading = null;
  var failures = 0, lastKey = "", target = 0.35;
  // The Web Audio context lives in a hidden iframe: removing the iframe is the
  // only way Chromium 38 (no AudioContext.close) lets go of the sound output,
  // which every video needs to itself.
  var frame = null;
  // Memory (10 Dec 2026: "closing this app to free up memory"; webOS closed the
  // display 5 times on 9 Dec, each time at a video while the song was decoded
  // again). A song is decoded ONCE, by an offline context of this window (it
  // holds no sound output, so it never goes away for a video), at half the
  // output's rate and in mono: about 23 MB for a 4-minute song instead of
  // about 90 MB. That buffer stays through every video; after a video the
  // new iframe context plays the same buffer on from where it stopped.
  var decoder = null, decodeRate = 0;
  // The song in memory: buffer, the playing source, where it is (offset s),
  // when it (re)started on ctx's clock, and a counter that tells a stale
  // callback (a song that was dropped while it downloaded) from a live one.
  // `local`: a copy of buffer made in ctx, only if ctx will not play a buffer
  // made by another context (it goes with ctx at the next video).
  var buffer = null, local = null, source = null, offset = 0, startedAt = 0, loading = false, gen = 0;
  // What the player is doing, for Admin > Reception ("Now on the TV").
  root.HEC_MUSIC_STATE = AC ? "starting" : "no-web-audio";
  function say(s) { root.HEC_MUSIC_STATE = s; }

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
      if (current && urls.join("|").indexOf(current.url) < 0) { dropSong(); }
    }
  }

  function ensureCtx() {
    if (ctx) return ctx;
    if (!AC) return null;
    try {
      var A = AC;
      if (document.body && document.body.appendChild) {
        frame = document.createElement("iframe");
        frame.style.display = "none";
        document.body.appendChild(frame);
        var w = frame.contentWindow;
        if (w && (w.AudioContext || w.webkitAudioContext)) A = w.AudioContext || w.webkitAudioContext;
      }
      ctx = new A();
      gain = ctx.createGain ? ctx.createGain() : ctx.createGainNode();
      gain.gain.value = 0;
      gain.connect(ctx.destination);
    } catch (e) { ctx = null; say("no-web-audio"); }
    return ctx;
  }

  // The offline context that decodes every song, made once by this window
  // (never in the iframe, so its buffers outlive every video). Half the
  // output's rate (24000 for a 48 kHz TV), never under 22050, the lowest
  // rate Chromium 38 accepts. null without OfflineAudioContext: then songs
  // decode in ctx as before, and are loaded again after a video.
  function ensureDecoder() {
    if (decoder) return decoder;
    if (!OAC || !ctx) return null;
    try {
      decodeRate = Math.max(22050, Math.round((ctx.sampleRate || 44100) / 2));
      decoder = new OAC(1, 1, decodeRate);
      if (!decoder.decodeAudioData) decoder = null;
    } catch (e) { decoder = null; }
    return decoder;
  }

  // Let go of the sound output for a video: stop, keep the place in the
  // song. The decoded song stays (it belongs to the offline decoder), so
  // nothing is decoded again afterwards; only a song decoded in ctx itself
  // (no offline decoder) goes, and is loaded again after the video.
  function releaseCtx() {
    if (fading) { clearInterval(fading); fading = null; }
    quieting = false;
    halt();
    if (!decoder) { gen++; buffer = null; loading = false; } // a decode still running for the old context is ignored
    local = null;
    try { if (gain) gain.disconnect(); } catch (e) {}
    ctx = null; gain = null;
    if (frame && frame.parentNode) frame.parentNode.removeChild(frame);
    frame = null;
    hideCredit();
  }

  function fadeTo(v, ms, then) {
    if (fading) { clearInterval(fading); fading = null; }
    if (!gain) { if (then) then(); return; }
    var from = gain.gain.value, steps = Math.max(1, Math.round(ms / STEP_MS)), k = 0;
    fading = setInterval(function () {
      k++;
      try { gain.gain.value = Math.max(0, Math.min(1, from + (v - from) * (k / steps))); } catch (e) {}
      if (k >= steps) { clearInterval(fading); fading = null; if (then) then(); }
    }, STEP_MS);
  }

  // Stop the source, keeping the place in the song.
  function halt() {
    if (!source) return;
    offset = Math.max(0, ctx.currentTime - startedAt);
    var s = source; source = null;
    s.onended = null;
    try { s.stop ? s.stop(0) : s.noteOff(0); } catch (e) {}
    try { s.disconnect(); } catch (e) {}
  }

  // The buffer ctx plays: the decoded song itself, or (only if ctx refuses a
  // buffer another context made) a copy made in ctx, which goes with ctx.
  function playable(s) {
    try { s.buffer = local || buffer; } catch (e) {}
    if (s.buffer) return true;
    try {
      var n = buffer.numberOfChannels, c;
      local = ctx.createBuffer(n, buffer.length, buffer.sampleRate);
      for (c = 0; c < n; c++) local.getChannelData(c).set(buffer.getChannelData(c));
      s.buffer = local;
    } catch (e) { local = null; }
    return !!s.buffer;
  }

  // Play the song in memory from `offset`.
  function resume() {
    if (!buffer || source || !ensureCtx()) return;
    if (offset >= buffer.duration - 0.5) offset = 0;
    var s = ctx.createBufferSource(), mine = gen;
    if (!playable(s)) { dropSong(); failures++; return; }
    s.connect(gain);
    s.onended = function () {
      if (mine !== gen || source !== s) return; // stopped on purpose, or an older song
      source = null; dropSong(); failures = 0; tick();
    };
    startedAt = ctx.currentTime - offset;
    try { s.start ? s.start(0, offset) : s.noteGrainOn(0, offset, buffer.duration - offset); } catch (e) { s.disconnect(); return; }
    source = s;
    say("playing");
    fadeTo(target, FADE_MS);
    showCredit(current);
  }

  // Forget the song (it ended, failed, or an admin removed it).
  function dropSong() {
    gen++;
    halt();
    buffer = null; local = null; current = null; offset = 0; loading = false;
    hideCredit();
  }

  // Download and decode the next song, then play it.
  function startNext() {
    var n = state.tracks.length;
    if (!n || loading || !ensureCtx()) return;
    ensureDecoder();
    pos++;
    if (pos >= order.length || order.length !== n) { order = shuffle(n, Math.random, order[pos - 1]); pos = 0; }
    dropSong();
    current = state.tracks[order[pos]];
    loading = true;
    say("loading");
    load(current, gen);
  }

  // keep: carry on from `offset` (the same song again after a video, only
  // without an offline decoder); otherwise from the start.
  function load(song, mine, keep) {
    var failed = function (why) {
      if (mine !== gen) return;
      // A bundled file that will not load: stream that song from now on.
      if (song.local && song.url) { song.local = false; song.src = song.url; load(song, mine, keep); return; }
      loading = false; current = null; failures++;
      say("failed: " + why);
    };
    if (song.bytes && song.bytes > MAX_BYTES) { failed("too big"); return; }
    var xhr = new XMLHttpRequest();
    try {
      xhr.open("GET", song.src || song.url, true);
      xhr.responseType = "arraybuffer";
      xhr.timeout = LOAD_MS;
    } catch (e) { failed("open"); return; }
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4 || mine !== gen) return;
      // A packaged app's own file answers with status 0.
      var data = xhr.response;
      if ((xhr.status !== 200 && xhr.status !== 0) || !data || !data.byteLength) { failed("download " + xhr.status); return; }
      if (data.byteLength > MAX_BYTES) { failed("too big"); return; }
      if (!keep) offset = 0;
      decode(data, mine, function () { failed("decode"); });
    };
    xhr.ontimeout = function () { failed("timeout"); };
    try { xhr.send(); } catch (e) { failed("send"); }
  }

  // Decode the song's file, once: in the offline decoder, or in ctx when
  // there is none. The file itself is not kept.
  function decode(data, mine, bad) {
    var dec = decoder || ctx;
    if (!dec) { loading = false; return; } // the video took ctx first: tick() loads it again afterwards
    var ok = function (b) {
      if (mine !== gen) return;
      mono(b, mine, function (m) {
        if (mine !== gen) return;
        loading = false; buffer = m;
        tick();
      });
    };
    try {
      var p = dec.decodeAudioData(data, ok, function () { if (mine === gen) bad(); });
      if (p && p["catch"]) p["catch"](function () {});
    } catch (e) { bad(); }
  }

  // A stereo song mixed down to one channel (half the memory), 200000
  // samples a step so the screen never waits; the stereo copy then goes.
  function mono(b, mine, done) {
    if (!b || !decoder || !decoder.createBuffer || !(b.numberOfChannels >= 2)) { done(b); return; }
    var m, out, l, r, i = 0, n = b.length;
    try { m = decoder.createBuffer(1, n, b.sampleRate); out = m.getChannelData(0); l = b.getChannelData(0); r = b.getChannelData(1); }
    catch (e) { done(b); return; }
    b = null;
    (function step() {
      if (mine !== gen) { l = r = out = m = null; return; }
      var end = Math.min(n, i + 200000);
      for (; i < end; i++) out[i] = (l[i] + r[i]) * 0.5;
      if (i < n) { setTimeout(step, 0); return; }
      l = r = null;
      done(m);
    })();
  }

  // Fade out and stop, keeping the place in the song for later.
  var quieting = false;
  function quiet(ms, why) {
    say("quiet: " + why);
    if (!source || quieting) return;
    quieting = true;
    fadeTo(0, ms, function () { quieting = false; halt(); hideCredit(); });
  }

  // A video on screen (loading or playing, muted or not), other than the black keep-awake clip.
  function videoOnScreen() {
    var vids = document.getElementsByTagName("video"), i, v;
    for (i = 0; i < vids.length; i++) {
      v = vids[i];
      if (v.id === "keepawake") continue;
      if ((v.getAttribute ? v.getAttribute("src") : v.src) && !v.ended) return true;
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
    state.videoSound = videoOnScreen();
    var d = decide(state, hanoiNow(Date.now()));
    if (d === "video") { say("off for a video"); if (ctx) releaseCtx(); return; }
    if (d !== "play") { quiet(FADE_MS, d); return; }
    if (!AC) return;
    if (failures >= state.tracks.length) { say("every song failed"); return; } // wait for the next list
    if (loading) return;
    if (!buffer && current) {
      // Back from a video on a TV without an offline decoder: the song went
      // with its context, so load it again (a bundled song costs no
      // download) and carry on from offset. With the decoder the song is
      // still here, and resume() below plays it on in the new context.
      if (!ensureCtx()) return;
      loading = true; say("loading");
      load(current, gen, true);
      return;
    }
    if (!buffer && Date.now() < holdUntil) { say("waiting: just started"); return; }
    if (!buffer) { startNext(); return; }
    if (!source || quieting) { quieting = false; if (fading) { clearInterval(fading); fading = null; } resume(); return; }
    say("playing");
    if (!fading && gain && Math.abs(gain.gain.value - target) > 0.01) gain.gain.value = target; // the admin changed the volume
  }

  function begin() {
    if (root.HEC_RESTARTED) holdUntil = Date.now() + HOLD_MS;
    fetchMusic();
    setInterval(fetchMusic, FETCH_MS);
    setInterval(tick, CHECK_MS);
    document.addEventListener("visibilitychange", tick, false);
    document.addEventListener("webkitvisibilitychange", tick, false);
    // Media events do not bubble: catch them on the way down, so the music
    // lets go the moment a video starts loading rather than up to 2 s later.
    document.addEventListener("loadstart", tick, true);
    document.addEventListener("playing", tick, true);
    document.addEventListener("pause", tick, true);
    document.addEventListener("ended", tick, true);
  }
  // Let the display draw its first scene before the music starts.
  setTimeout(begin, 3000);
})(typeof window !== "undefined" ? window : this);

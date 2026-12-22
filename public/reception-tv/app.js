/* HEC reception display.
 *
 * ES5 ONLY. The LG 43UH610T runs webOS 3.0, whose browser engine is
 * Chromium 38: no arrow functions, let/const, template strings, fetch,
 * Object.assign, Array.prototype.find/includes or CSS variables.
 *
 * Reads the reception-feed edge function with the display token from
 * config.js, keeps the last good feed in localStorage so a Wi-Fi drop never
 * blanks the screen, and rotates through the scenes for ever.
 * `?demo=1` loads demo-feed.js instead (made-up names; for previews only).
 */
(function () {
  "use strict";

  var CFG = window.HEC_RECEPTION || {};
  // A browser (not the packaged app) gets its token from the admin's link,
  // #token=..., and keeps it on that device so a reload still works.
  (function () {
    var m = location.hash.match(/token=([a-f0-9]{48})/);
    try {
      if (m) localStorage.setItem("hec-reception-token", m[1]);
      if (!CFG.token) CFG.token = (m && m[1]) || localStorage.getItem("hec-reception-token") || "";
    } catch (e) { if (!CFG.token && m) CFG.token = m[1]; }
  })();
  var DEMO = /[?&]demo=1/.test(location.search);
  var HOLD = (location.search.match(/[?&]scene=(\d+)/) || [])[1]; // previews: stay on one scene
  // Admin > Reception > Screen: show what the TV reports it is showing, not a loop of its own.
  var FOLLOW = !DEMO && !HOLD && /[#&?]follow=1/.test(location.search + location.hash);
  // Previews of the animations (motion.js): ?motion=word-drop plays only that one
  // (&item=2 starts at its third word), ?motion=all only the animations, shuffled;
  // &capture=1 (scripts/reception-motion-render.mjs) never moves on by itself.
  var MOTION_ONLY = (location.search.match(/[?&]motion=([a-z-]+)/) || [])[1] || "";
  var MOTION_ITEM = +((location.search.match(/[?&]item=(\d+)/) || [])[1] || 0);
  var CAPTURE = /[?&]capture=1/.test(location.search);
  // Remotion Studio and the preview script pick a scene by its title: ?pick=Leaderboard
  var PICK = decodeURIComponent((location.search.match(/[?&]pick=([^&]+)/) || [])[1] || "");
  var FX = window.HECFrames || null;
  var HOLIDAYS = window.HECHolidays || null;
  var HOLIDAY_PREVIEW = (location.search.match(/[?&]holiday=([a-z0-9_-]+)/i) || [])[1] || "";
  var REFRESH_MS = 3 * 60 * 1000;
  var RELOAD_MS = 6 * 60 * 60 * 1000; // a fresh page every 6h keeps a 2016 TV's memory in check
  var CACHE_KEY = "hec-reception-feed-v1";

  var feed = null;
  var scenes = [];
  var idx = -1;
  var timer = null;
  var front = "scene-a";

  // ------------------------------------------------------------ helpers
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function fmt(n) { return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  // Children with points (a rank); the others are listed after them with "–".
  function ranked(list) { return filter(list || [], function (p) { return p && p.rank != null; }); }
  function rankText(p) { return p && p.rank != null ? String(p.rank) : "\u2013"; }
  var EVERYONE_PER_PAGE = 30;
  var BOARD_LINES = 10;
  function chunk(list, n) { var out = []; for (var i = 0; i < list.length; i += n) out.push(list.slice(i, i + n)); return out; }
  function filter(list, fn) { var out = []; for (var i = 0; i < (list || []).length; i++) if (fn(list[i])) out.push(list[i]); return out; }
  function initials(name) {
    // a note in brackets after a name ("Lan Anh (demo)") is not part of the name
    var p = String(name || "?").replace(/\s*\([^)]*\)\s*/g, " ").replace(/^\s+|\s+$/g, "").split(/\s+/);
    // Vietnamese names put the given name last; show it with the family initial.
    var a = p[p.length - 1] || "?";
    return (p.length > 1 ? p[0].charAt(0) : "") + a.charAt(0);
  }
  // ------------------------------------------------------------ pictures
  // The TV's browser (Chromium 38 on webOS) ignores object-fit, so an <img>
  // sized to a box is STRETCHED. Pictures are background images instead,
  // and each one is measured once: its shape decides the layout, and how
  // bright and busy it is under the words decides how deep the shade is.
  var picInfo = {};
  function bgUrl(u) {
    return "url(" + String(u || "").replace(/["'()\\s]/g, function (c) { return encodeURIComponent(c); }) + ")";
  }
  function measure(url, cb) {
    if (!url) return;
    var info = picInfo[url];
    if (info) { if (cb) { if (info.ready) cb(info); else info.waiting.push(cb); } return; }
    info = picInfo[url] = { ready: false, waiting: cb ? [cb] : [] };
    var img = new Image();
    var finish = function () {
      info.ready = true;
      var w = info.waiting; info.waiting = [];
      for (var i = 0; i < w.length; i++) { try { w[i](info); } catch (e) {} }
    };
    img.onload = function () {
      info.w = img.naturalWidth; info.h = img.naturalHeight;
      sample(img, info);
      img.onload = img.onerror = null; img = null;
      finish();
    };
    img.onerror = function () {
      img.onload = img.onerror = null;
      if (img.crossOrigin) {
        // the host does not allow reading pixels: take the shape only
        img = new Image();
        img.onload = function () { info.w = img.naturalWidth; info.h = img.naturalHeight; img.onload = img.onerror = null; img = null; finish(); };
        img.onerror = function () { img = null; info.failed = true; finish(); };
        img.src = url;
      } else { img = null; info.failed = true; finish(); }
    };
    if (!/^data:/.test(url)) img.crossOrigin = "anonymous";
    img.src = url;
  }
  // Mean brightness (0-1) and busyness (spread) of the lower-left of the
  // picture, where the words sit.
  function sample(img, info) {
    try {
      var c = document.createElement("canvas"); c.width = 48; c.height = 27;
      var x = c.getContext("2d");
      x.drawImage(img, 0, 0, 48, 27);
      var d = x.getImageData(0, 12, 34, 15).data, sum = 0, sq = 0, n = 0;
      for (var i = 0; i < d.length; i += 4) {
        var l = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
        sum += l; sq += l * l; n++;
      }
      info.lum = sum / n;
      info.busy = Math.sqrt(Math.max(0, sq / n - info.lum * info.lum));
    } catch (e) { /* unreadable: the deepest shade is used */ }
  }
  // How dark the shade behind the words must be (0-1). An unmeasured picture
  // gets the deepest one, so words are readable whatever the picture.
  function shadeFor(info) {
    if (!info || info.lum == null) return 0.93;
    return Math.max(0.62, Math.min(0.95, 0.5 + info.lum * 0.5 + info.busy * 0.9));
  }
  function navy(a) { return "rgba(7,19,48," + (Math.round(a * 100) / 100) + ")"; }

  // One picture filling a 1920x880 frame, never stretched or squashed.
  //  - close to the screen's shape: it fills the screen with a slow pan, and
  //    the words sit on a shade fitted to that picture;
  //  - any other shape (portraits, 3:2 photos): the WHOLE picture, framed,
  //    over a soft blurred copy of itself, with the words beside it.
  var FW = 1920, FH = 880;
  function picFrame(url, capHtml, pan) {
    var info = picInfo[url];
    var a = info && info.w && info.h ? info.w / info.h : 0;
    var shade = shadeFor(info);
    var bg = bgUrl(url);
    if (a >= 1.78) {
      return '<div class="pf full"><div class="kb ' + (pan || "") + '" style="background-image:' + bg + '"></div>' +
        '<div class="scrim" style="background:linear-gradient(180deg,' + navy(0) + ' 30%,' + navy(shade) + ' 100%),linear-gradient(90deg,' +
          navy(shade * 0.8) + ' 0%,' + navy(0) + ' 62%)"></div>' +
        '<div class="pcap low">' + capHtml + "</div></div>";
    }
    var maxH = 772, maxW = 1120, h = maxH, w = a ? Math.round(maxH * a) : maxW;
    if (w > maxW) { w = maxW; h = Math.round(maxW / a); }
    var veil = Math.max(0.55, shade - 0.05);
    return '<div class="pf gallery"><div class="blur" style="background-image:' + bg + '"></div>' +
      '<div class="veil" style="background:linear-gradient(90deg,' + navy(Math.min(0.94, veil + 0.25)) + ' 0%,' + navy(veil) + ' 48%,' + navy(veil * 0.55) + ' 100%)"></div>' +
      '<div class="frame' + (a ? "" : " loose") + (pan ? " float" : "") + '" style="width:' + w + "px;height:" + h + "px;top:" + Math.round((FH - h) / 2) +
        "px;background-image:" + bg + ";background-size:" + (a ? "cover" : "contain") + '"></div>' +
      '<div class="pcap side" style="width:' + (FW - w - 64 * 3) + 'px">' + capHtml + "</div></div>";
  }

  function photo(person, size) {
    var px = size + "px";
    // a picture that fails to load leaves the initials showing underneath
    var inner = person && person.photo ? '<div class="pic" style="background-image:' + bgUrl(person.photo) + '"></div>' : "";
    return '<div class="ph" style="width:' + px + ";height:" + px + '"><div class="ini" style="font-size:' +
      Math.round(size * 0.36) + 'px">' + esc(initials(person && person.name)) + "</div>" + inner + "</div>";
  }
  function bi(en, vi, cls) {
    return '<div class="' + (cls || "") + '">' + esc(en) + (vi ? '<span class="vi" style="display:block;font-size:0.62em;margin-top:6px">' + esc(vi) + "</span>" : "") + "</div>";
  }
  function stars(n) { var s = ""; for (var i = 0; i < 5; i++) s += i < n ? "★" : "☆"; return s; }
  var MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function monthName(ym) { if (!ym) return ""; var m = parseInt(ym.slice(5, 7), 10); return MONTHS_EN[m - 1] + " " + ym.slice(0, 4); }
  function monthVi(ym) { if (!ym) return ""; return "Tháng " + parseInt(ym.slice(5, 7), 10) + "/" + ym.slice(0, 4); }

  // ------------------------------------------------------------ stage scaling
  function fit() {
    var s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    var st = $("stage");
    var t = "scale(" + s + ")";
    st.style.webkitTransform = t; st.style.transform = t;
    st.style.left = Math.round((window.innerWidth - 1920 * s) / 2) + "px";
    st.style.top = Math.round((window.innerHeight - 1080 * s) / 2) + "px";
  }

  // ------------------------------------------------------------ clock (Hanoi)
  var DAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var DAYS_VI = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];
  function tick() {
    var d = new Date(Date.now() + 7 * 3600 * 1000); // Hanoi, whatever the TV's zone
    var hh = d.getUTCHours(), mm = d.getUTCMinutes();
    $("clock-time").innerHTML = (hh < 10 ? "0" : "") + hh + ":" + (mm < 10 ? "0" : "") + mm;
    $("clock-date").innerHTML = esc(DAYS_EN[d.getUTCDay()] + ", " + d.getUTCDate() + " " + MONTHS_EN[d.getUTCMonth()]) +
      " · " + esc(DAYS_VI[d.getUTCDay()] + ", " + d.getUTCDate() + "/" + (d.getUTCMonth() + 1));
  }

  // ------------------------------------------------------------ data
  function load(done) {
    if (DEMO) { done(window.HEC_DEMO_FEED || null); return; }
    var xhr = new XMLHttpRequest();
    xhr.open("POST", CFG.feedUrl, true);
    xhr.setRequestHeader("Content-Type", "application/json");
    if (CFG.apiKey) { xhr.setRequestHeader("apikey", CFG.apiKey); xhr.setRequestHeader("Authorization", "Bearer " + CFG.apiKey); }
    xhr.timeout = 20000;
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      var data = null;
      if (xhr.status === 200) { try { data = JSON.parse(xhr.responseText); } catch (e) { data = null; } }
      done(data && !data.error ? data : null);
    };
    xhr.ontimeout = function () { done(null); };
    xhr.send(JSON.stringify({ token: CFG.token || "", screen: CFG.screen || "browser" }));
  }
  function refresh() {
    load(function (data) {
      var online = !!data;
      $("status").className = online ? "" : "off";
      if (data) {
        try { localStorage.setItem(CACHE_KEY, JSON.stringify(data)); } catch (e) {}
      } else {
        try { data = JSON.parse(localStorage.getItem(CACHE_KEY) || "null"); } catch (e) { data = null; }
      }
      if (!data) { if (!feed) showSetup(); return; }
      var first = !feed;
      feed = data;
      scenes = build(feed);
      ticker(feed);
      holApply(feed);
      if (first && FOLLOW) { followTick(); setInterval(followTick, 4000); }
      else if (first) next();
    });
  }

  // ------------------------------------------------------------ scenes
  function on(sec) { return !feed || !feed.settings || !feed.settings.sections || feed.settings.sections[sec] !== false; }
  function holHelpers() { return { photo: photo, esc: esc, fmt: fmt, initials: initials, chunk: chunk }; }
  function holApply(f) {
    if (!HOLIDAYS || !HOLIDAYS.applyStage) return;
    if (f && on("holidays")) HOLIDAYS.applyStage(f, holHelpers(), focusNow);
    else HOLIDAYS.applyStage(null, holHelpers(), []);
  }
  function withHolidayOverride(f, ov) {
    if (!f) return null;
    var copy = {}, s = {}, sec = {}, k;
    for (k in f) if (f.hasOwnProperty(k)) copy[k] = f[k];
    if (f.settings) { for (k in f.settings) if (f.settings.hasOwnProperty(k)) s[k] = f.settings[k]; }
    if (s.sections) { for (k in s.sections) if (s.sections.hasOwnProperty(k)) sec[k] = s.sections[k]; }
    sec.holidays = true;
    s.sections = sec;
    s.holiday_override = ov;
    copy.settings = s;
    return copy;
  }

  // ------------------------------------------------------------ animations between scenes
  // motion.js: twenty 10-second animations, shuffled, each one different from
  // the last (owner, 9 Dec 2026: "I want to keep eyes longer on the TV").
  // One comes after every MOTION_EVERY scenes. They are HTML moved by CSS, not
  // video files, so the music plays on and the TV's one media player stays
  // free for the highlights. Admin > Reception > "Short animations" turns them off.
  var MOTION = window.HEC_MOTION || null;
  var MOTION_EVERY = 2;
  function motionOn() { return !!MOTION && !HOLD && on("motion"); }
  // list with an animation after every MOTION_EVERY scenes, counting from `from`
  // (a class's drop-off and pick-up: only after its own card, lesson cards, clips and board)
  function withMotion(list, from) {
    if (!motionOn() || !list.length) return list;
    var out = [], n = 0;
    for (var i = 0; i < list.length; i++) {
      out.push(list[i]);
      if (i >= (from || 0) && ++n % MOTION_EVERY === 0) out.push(MOTION.scene(feed));
    }
    return out;
  }
  function motionPreview(f) {
    if (MOTION_ONLY === "all") return [MOTION.scene(f)];
    var out = [];
    for (var i = 0; i < 3; i++) out.push(MOTION.scene(f, MOTION_ONLY, MOTION_ITEM + i));
    return out;
  }

  // ------------------------------------------------------------ class time
  // From 10 minutes before a lesson to 20 after (drop-off), and for 15 after
  // it ends (pick-up), the screen is about THAT class: its welcome or its
  // well-done card, its board, its highlights, then the asks that matter
  // most while the parents are standing here (focus.js decides the windows).
  var FOCUS = window.HEC_FOCUS || null;
  var focusNow = [], focusKeyNow = "";
  function currentFocus(f) {
    if (!FOCUS || !f || HOLD) return [];
    var at = /[?&]at=(\d{1,2}):(\d{2})/.exec(location.search); // previews: ?at=17:05
    var now = FOCUS.hanoiNow(Date.now());
    if (at) now = { day: f.today || now.day, minutes: parseInt(at[1], 10) * 60 + parseInt(at[2], 10) };
    return FOCUS.classesInFocus(f.today_sessions || [], f.today || "", now);
  }
  function boardOf(f, name) {
    var cb = f.class_boards || [];
    for (var i = 0; i < cb.length; i++) if (cb[i].class_name === name) return cb[i];
    return null;
  }
  function highlightsOf(f, name) { return filter(f.highlights || [], function (h) { return h && h.video_url && (!name || h.class_name === name); }); }
  var highlightOffset = {};
  function takeHighlights(f, name, n) {
    var hs = highlightsOf(f, name), out = [], key = name || "*";
    if (!hs.length) return out;
    var start = highlightOffset[key] || 0;
    for (var i = 0; i < Math.min(n, hs.length); i++) out.push(hs[(start + i) % hs.length]);
    highlightOffset[key] = (start + out.length) % hs.length;
    return out;
  }

  // The clips the feed linked to this lesson: the class's own, the other
  // classes of the children coming today, their brothers' and sisters'
  // (reception-feed, _lib/reception-highlight-links.ts). An older feed sends
  // no links: then the class's own clips. Rotates a few per pass.
  function linkedHighlights(f, c, n) {
    if (!c.highlight_ids) return takeHighlights(f, c.class_name, n);
    var byId = {}, all = highlightsOf(f, null), list = [], out = [], i;
    for (i = 0; i < all.length; i++) byId[all[i].id] = all[i];
    for (i = 0; i < c.highlight_ids.length; i++) if (byId[c.highlight_ids[i]]) list.push(byId[c.highlight_ids[i]]);
    if (!list.length) return out;
    var key = "focus:" + c.class_name, start = highlightOffset[key] || 0;
    for (i = 0; i < Math.min(n, list.length); i++) out.push(list[(start + i) % list.length]);
    highlightOffset[key] = (start + out.length) % list.length;
    return out;
  }

  function buildFocus(f, fc) {
    var list = [], i, c, b, hs, j;
    for (i = 0; i < fc.length; i++) {
      c = fc[i];
      b = boardOf(f, c.class_name);
      list.push({ t: c.mode === "arrive" ? ["Welcome, " + c.class_name, "Chào mừng lớp " + c.class_name] : ["Great work, " + c.class_name, "Lớp " + c.class_name + " giỏi lắm"],
        html: classCard(f, c, b), secs: 1.3 });
      // Lesson highlights (WP3): pick-up shows the lesson just finished (recap, star sentences, numbers, stars),
      // drop-off shows the class's last lesson. Only while an admin switched the section on.
      var ls = lhOn() ? lessonOf(f, c) : null;
      if (ls) {
        var lhs = c.mode === "arrive" ? lastLessonScenes(c, ls) : leaveScenes(c, ls);
        for (j = 0; j < lhs.length; j++) list.push(lhs[j]);
      }
      hs = linkedHighlights(f, c, 4);
      for (j = 0; j < hs.length; j++) list.push(highlightScene(hs[j]));
      if (b && (b.everyone || b.top || []).length) {
        var pieces = chunk(b.everyone || b.top, BOARD_LINES);
        list.push({ t: ["Class Stars · " + c.class_name, "Ngôi sao lớp " + c.class_name], html: boards([{ class_name: b.class_name, curriculum: b.curriculum, students: b.students, top: pieces[0] }]) });
      }
    }
    if (on("holidays") && HOLIDAYS && HOLIDAYS.scene) {
      var fhsc = HOLIDAYS.scene(f, holHelpers(), fc);
      if (fhsc) list.push(fhsc);
    }
    // Parents are here and proud: the asks that turn that into word of mouth.
    var classBlock = list.length;
    if (on("feedback") && f.qr && f.qr.google && f.qr.google.svg && fc[0].mode === "leave") list.push({ t: ["Proud of today?", "Ba mẹ tự hào về con?"], html: reviewAsk(f), secs: 1.2 });
    if (on("parents") && f.qr && f.qr.zalo && f.qr.zalo.svg) list.push({ t: ["Bring a friend", "Rủ bạn cùng học"], html: friendAsk(f, fc), secs: 1.2 });
    // News and events (a class's play, a holiday) also show while families are here
    // at drop-off and pick-up, not only in the quiet loop (owner, 9 Dec 2026: "Sky 1's play" never showed).
    if (on("announcements")) {
      var notes = filter(f.items || [], function (x) { return x.kind === "announcement" || x.kind === "event"; });
      if (notes.length) list.push({ t: ["News & Events", "Tin tức & Sự kiện"], html: announcements(notes.slice(0, 3)), secs: 1.2 });
    }
    // Other classes' highlights when this class has none yet.
    if (!(fc[0].highlight_ids ? fc[0].highlight_ids.length : highlightsOf(f, fc[0].class_name).length)) {
      var other = takeHighlights(f, null, 2);
      for (j = 0; j < other.length; j++) list.push(highlightScene(other[j]));
    }
    if (on("feedback") && (f.feedback || []).length) list.push({ t: ["Families Say", "Phụ huynh nói gì"], html: feedback(f, (f.feedback || []).slice(0, 2)), secs: 1.2 });
    if (on("parents")) list.push({ t: ["Why families choose HEC", "Vì sao ba mẹ chọn HEC"], html: whyHec(f), secs: 1.3 });
    return withMotion(list, classBlock);
  }

  // ------------------------------------------------------------ lesson highlights
  // The feed (reception-feed, _lib/reception-lesson-cards.ts) sends, per lesson in today_sessions and only when an
  // admin switched "Lesson highlights at pick-up" on: recap (A), cards (B), numbers (C), stars (D) and, for the
  // next drop-off, last (the class's previous lesson's cards). All optional: an older feed has none of them.
  // Opt-in: unlike the other sections, this one plays only when the setting is exactly true.
  function lhOn() {
    return !!(feed && feed.settings && feed.settings.sections && feed.settings.sections.lesson_highlights === true);
  }
  function lessonOf(f, c) {
    var ss = f.today_sessions || [];
    for (var i = 0; i < ss.length; i++) if (ss[i] && ss[i].class_name === c.class_name && ss[i].start === c.start) return ss[i];
    return null;
  }
  var LH_TAGS = {
    target_word: ["used today's word", "dùng từ của bài"],
    full_sentence: ["said a full sentence", "nói được cả câu"],
    question: ["asked a great question", "hỏi một câu hỏi hay"],
    own_idea: ["shared an idea of their own", "nói ý của riêng mình"],
    long_answer: ["gave a long answer", "trả lời thật dài"],
    teacher_star: ["teacher's star", "ngôi sao của thầy cô"]
  };
  function tagLine(card) {
    if (!card || !LH_TAGS.hasOwnProperty(card.tag)) return "";
    var t = LH_TAGS[card.tag], w = card.tag === "target_word" && card.tag_word ? " “" + card.tag_word + "”" : "";
    return '<span class="lh-tag">' + esc(t[1] + w) + '<span class="lh-tag-en"> · ' + esc(t[0] + w) + "</span></span>";
  }
  // A rotating window over a list, so a long list is seen across the passes of the playlist.
  var lhOffset = {};
  function rotate(list, key, n) {
    var out = [], start = lhOffset[key] || 0, i;
    if (!list.length) return out;
    n = Math.min(n, list.length);
    for (i = 0; i < n; i++) out.push(list[(start + i) % list.length]);
    lhOffset[key] = (start + n) % list.length;
    return out;
  }
  // Two or three cards to a scene.
  function groupsOf(list) {
    var n = list.length;
    if (n <= 3) return [list];
    if (n === 4) return [list.slice(0, 2), list.slice(2)];
    if (n === 5) return [list.slice(0, 3), list.slice(3)];
    return [list.slice(0, 3), list.slice(3, 6)];
  }
  // A quote is at most 220 characters and shows on at most three lines: the type gets smaller as it gets longer
  // (and bigger when a card has the scene to itself), and the box cuts at three lines whatever happens.
  function quoteSize(len, n) {
    var base = len <= 70 ? 40 : len <= 120 ? 36 : len <= 170 ? 33 : 30;
    return Math.floor(base * (n === 1 ? 1.25 : n === 2 ? 1.2 : 1.08));
  }
  function lhCard(c, n, i) {
    var q = String(c.quote_en || ""), size = quoteSize(q.length, n), line = Math.round(size * 1.28);
    var vi = c.quote_vi ? '<div class="lh-vi">' + esc(c.quote_vi) + "</div>" : "";
    return '<div class="lh-card card row rise d' + ((i % 5) + 1) + '">' + photo(c, n === 1 ? 180 : n === 2 ? 160 : 128) +
      '<div class="lh-body grow"><div class="lh-name"><span class="lh-nm">' + esc(c.name) + "</span>" + tagLine(c) + "</div>" +
      '<div class="lh-q" style="font-size:' + size + "px;line-height:" + line + "px;max-height:" + line * 3 + 'px">“' + esc(q) + "”</div>" + vi + "</div></div>";
  }
  function lhCards(list) {
    var html = "";
    for (var i = 0; i < list.length; i++) html += lhCard(list[i], list.length, i);
    return '<div class="col lh-list" style="height:100%">' + html + "</div>";
  }
  function cardScenes(list, key, title) {
    var out = [], cs = filter(list || [], function (x) { return x && x.quote_en; });
    if (!cs.length) return out;
    var gs = groupsOf(rotate(cs, key, 6));
    for (var g = 0; g < gs.length; g++) out.push({ t: title, html: lhCards(gs[g]), secs: 1.6 });
    return out;
  }
  function leaveScenes(c, ls) {
    var out = [], g;
    if (ls.recap) out.push({ t: ["Today we learned", "Hôm nay con đã học"], html: recapHtml(ls.recap), secs: 1.5 });
    var cs = cardScenes(ls.cards, "lh:" + c.class_name + c.start, ["Star sentences · " + c.class_name, "Câu nói hay của lớp " + c.class_name]);
    for (g = 0; g < cs.length; g++) out.push(cs[g]);
    var nh = ls.numbers ? numbersHtml(ls.numbers) : "";
    if (nh) out.push({ t: ["Our class today", "Lớp mình hôm nay"], html: nh, secs: 1.2 });
    var st = filter(ls.stars || [], function (x) { return x && x.name; }), pages = chunk(st, 8);
    for (g = 0; g < pages.length; g++) {
      out.push({ t: ["Stars of the lesson" + (pages.length > 1 ? " (" + (g + 1) + "/" + pages.length + ")" : ""), "Ngôi sao của buổi học"], html: starsHtml(pages[g]), secs: 1.3 });
    }
    return out;
  }
  function lastLessonScenes(c, ls) {
    if (!ls.last || !ls.last.cards) return [];
    return cardScenes(ls.last.cards, "lhlast:" + c.class_name + c.start, ["Last lesson in " + c.class_name, "Buổi trước lớp " + c.class_name]);
  }
  // A. Today we learned
  function recapHtml(r) {
    var words = "", i;
    for (i = 0; i < (r.words || []).length && i < 5; i++) words += '<div class="lh-word" data-fx="pop" data-at="' + (14 + i * 4) + '">' + esc(r.words[i]) + "</div>";
    var grammar = r.grammar ? '<div class="lead rise d3" style="margin-top:26px"><span class="gold">Ngữ pháp · Grammar:</span> ' + esc(r.grammar) + "</div>" : "";
    var ask = r.ask_en ? '<div class="lh-ask card rise d4" data-fx="sheen nudge"><div class="eyebrow">Ba mẹ hỏi con · Ask your child</div>' +
      '<div class="h-md" style="margin-top:12px">' + esc(r.ask_en) + "</div>" +
      (r.ask_vi ? '<div class="vi-strong" style="margin-top:10px;font-size:28px">' + esc(r.ask_vi) + "</div>" : "") + "</div>" : "";
    return '<div class="col" style="height:100%;-webkit-justify-content:center;justify-content:center">' +
      '<div class="eyebrow rise">Hôm nay con đã học · Today we learned</div>' +
      '<div class="h-xl" data-fx="words" data-at="4" style="margin-top:14px;font-size:80px">' + esc(r.lesson) + "</div>" +
      (words ? '<div class="row wrap lh-words">' + words + "</div>" : "") + grammar + ask + "</div>";
  }
  // C. Our class today: class-level figures only
  function numbersHtml(n) {
    var cells = [], html = "", i;
    if (n.children_spoke > 0) cells.push([n.children_spoke, "children spoke English today", "bạn đã nói tiếng Anh hôm nay"]);
    if (n.english_lines > 0) cells.push([n.english_lines, "English sentences found", "câu tiếng Anh đã nói"]);
    var words = n.words || [];
    var wordCount = n.words_count > 0 ? n.words_count : words.length; // the real count; the chips below show at most six
    if (wordCount > 0) cells.push([wordCount, "of today's words used", "từ của bài đã được dùng"]);
    if (!cells.length) return "";
    for (i = 0; i < cells.length; i++) {
      html += '<div class="bignum card d' + (i + 1) + '" data-fx="pop"><div class="n" data-fx="count" data-at="' + (6 + i * 4) + '">' + esc(fmt(cells[i][0])) + '</div><div class="l">' + esc(cells[i][2]) +
        '<span class="en-s">' + esc(cells[i][1]) + "</span></div></div>";
    }
    var chips = "";
    for (i = 0; i < words.length && i < 6; i++) chips += '<div class="lh-word small" data-fx="pop" data-at="' + (24 + i * 3) + '">' + esc(words[i]) + "</div>";
    return '<div class="col" style="height:100%;-webkit-justify-content:center;justify-content:center">' +
      '<div class="h-md rise" style="text-align:center">Cả lớp đã cùng nói tiếng Anh!</div>' +
      '<div class="lead rise d1" style="text-align:center;margin:6px 0 10px;color:#aebbd6">Our class spoke English together today</div>' +
      '<div class="row bignums lh-nums" style="-webkit-justify-content:center;justify-content:center">' + html + "</div>" +
      (chips ? '<div class="row wrap lh-words" style="-webkit-justify-content:center;justify-content:center;margin-top:40px">' + chips + "</div>" : "") + "</div>";
  }
  // D. Stars of the lesson: what each child earned in this lesson, in name order (never a ranking)
  function starsHtml(list) {
    var html = "";
    for (var i = 0; i < list.length; i++) {
      var k = list[i], sk = "";
      for (var j = 0; j < (k.skills || []).length && j < 2; j++) sk += '<span class="lh-skill">' + esc(k.skills[j].vi) + ' <span class="en">· ' + esc(k.skills[j].en) + "</span></span>";
      html += '<div class="lh-star card col" data-fx="pop" data-at="' + (8 + i * 3) + '">' + photo(k, 96) + '<div class="lh-sn">' + esc(k.name) + "</div>" +
        '<div class="cc-star" data-fx="count" data-at="' + (16 + i * 3) + '">★ +' + fmt(k.points) + "</div>" + (sk ? '<div class="lh-skills">' + sk + "</div>" : "") + "</div>";
    }
    return '<div class="col" style="height:100%;-webkit-justify-content:center;justify-content:center">' +
      '<div class="h-md rise" style="text-align:center">Các ngôi sao của buổi học hôm nay</div>' +
      '<div class="lead rise d1" style="text-align:center;margin:6px 0 30px;color:#aebbd6">Stars earned in today\'s lesson</div>' +
      '<div class="row wrap lh-stars" style="-webkit-justify-content:center;justify-content:center">' + html + "</div></div>";
  }

  // The class's own card: who is in it, and a line for the parent.
  var ARRIVE_LINES = [
    ["Chúc các con một buổi học thật vui!", "Have a wonderful lesson, everyone!"],
    ["Hôm nay con sẽ nói tiếng Anh cả buổi đấy!", "Today we speak English all lesson long!"],
    ["Ba mẹ yên tâm, thầy cô đã sẵn sàng đón con.", "Your teachers are ready and waiting."]
  ];
  var LEAVE_LINES = [
    ["Trên đường về, ba mẹ hỏi con: “Hôm nay con nói được câu gì mới?”", "On the way home, ask: “What new sentence did you say today?”"],
    ["Một lời khen của ba mẹ hôm nay là động lực lớn nhất của con.", "Your praise today is your child's biggest motivation."],
    ["Hỏi con: “Hôm nay ai được nhiều sao nhất lớp?”", "Ask: “Who earned the most stars today?”"]
  ];
  var cardTurn = 0;
  function classCard(f, c, b) {
    var arrive = c.mode === "arrive";
    var line = (arrive ? ARRIVE_LINES : LEAVE_LINES)[cardTurn++ % 3];
    var kids = b ? (b.everyone || b.top || []) : [];
    var faces = "";
    for (var i = 0; i < kids.length && i < 12; i++) {
      faces += '<div class="cc-kid" data-fx="pop hop" data-at="' + (16 + i * 2) + '">' + photo(kids[i], 112) + '<div class="cc-nm">' + esc(kids[i].name) + "</div>" +
        (!arrive && kids[i].rank != null && kids[i].rank <= 3 ? '<div class="cc-star">★ ' + fmt(kids[i].points) + "</div>" : "") + "</div>";
    }
    var when = arrive ? "Lesson " + c.start + (c.end ? "–" + c.end : "") + " · Bắt đầu lúc " + c.start : "Lesson finished · Tan học lúc " + (c.end || c.start);
    var holBanner = (on("holidays") && HOLIDAYS && HOLIDAYS.classBannerHtml) ? (HOLIDAYS.classBannerHtml(f, c, holHelpers()) || "") : "";
    return '<div class="col classcard" style="height:100%">' +
      '<div class="eyebrow rise">' + esc(when) + "</div>" +
      (holBanner ? '<div class="hol-cc-wrap" style="margin-top:12px">' + holBanner + "</div>" : "") +
      '<div class="h-xl" data-fx="words" data-at="4" style="margin-top:' + (holBanner ? "10px;font-size:80px" : "16px;font-size:88px") + '">' + (arrive ? 'Welcome, <span class="gold">' + esc(c.class_name) + "</span>!" : 'Great work, <span class="gold">' + esc(c.class_name) + "</span>!") + "</div>" +
      '<div class="vi-strong rise d2">' + esc(line[0]) + '</div><div class="lead rise d2" style="margin-top:6px;color:#aebbd6">' + esc(line[1]) + "</div>" +
      (faces ? '<div class="row wrap cc-kids"' + (holBanner ? ' style="margin-top:24px"' : "") + ">" + faces + "</div>" : "") +
    "</div>";
  }
  function reviewAsk(f) {
    var g = f.qr.google;
    return '<div class="row ask" style="height:100%;-webkit-align-items:center;align-items:center"><div class="grow">' +
      '<div class="eyebrow rise">Ba mẹ tự hào về con? · Proud of today?</div>' +
      '<div class="h-xl" data-fx="words" data-at="4" style="margin-top:22px;font-size:80px">Một đánh giá <span class="gold">5★</span><br>giúp thêm nhiều bạn<br>tìm thấy HEC.</div>' +
      '<div class="lead rise d2" style="margin-top:22px;color:#aebbd6">One review helps another family find a class like this one. It takes 30 seconds.</div></div>' +
      '<div class="bigqr col center d2" data-fx="pulse ring"><div class="code">' + g.svg + '</div><div class="a">Đánh giá HEC trên Google</div><div class="b">Review us on Google</div></div></div>';
  }
  function friendAsk(f, fc) {
    var z = f.qr.zalo;
    return '<div class="row ask" style="height:100%;-webkit-align-items:center;align-items:center"><div class="grow">' +
      '<div class="eyebrow rise">Rủ bạn cùng học · Learn together</div>' +
      '<div class="h-xl" data-fx="words" data-at="4" style="margin-top:22px;font-size:80px">Bạn của con cũng<br>muốn <span class="gold">nói tiếng Anh</span><br>tự tin như thế?</div>' +
      '<div class="vi-strong rise d2" style="max-width:1000px">Nhắn Zalo cho HEC: thầy cô tư vấn lớp phù hợp cho bạn của con, có thể học cùng lớp ' + esc(fc[0].class_name) + ".</div>" +
      '<div class="lead rise d3" style="margin-top:10px;color:#aebbd6">Does a friend want to speak English like this? Message us and we will find the right class.</div>' +
      '<div class="hotline rise d4" data-fx="nudge">Zalo / Hotline <b>0975 679 889</b></div></div>' +
      '<div class="bigqr col center d2" data-fx="pulse ring"><div class="code">' + z.svg + '</div><div class="a">Quét mã để nhắn Zalo</div><div class="b">Scan to chat on Zalo</div></div></div>';
  }
  // A teacher's clip from a lesson, approved by an admin. With sound, so
  // families hear the children (owner, 9 Dec 2026); music.js plays the
  // background music softly under it.
  function highlightScene(h, at) {
    var sc = videoScene({ video_url: h.video_url, sound: true, play_seconds: null, at: at || 0, clip: h.id,
      backup: h.backup && h.backup.audio_url && root_BACKUP() ? h.backup : null,
      title_vi: h.caption_vi || h.title || ("Khoảnh khắc lớp " + h.class_name), title_en: h.caption_en || (h.caption_vi ? "" : "Moments from " + h.class_name),
      badge: "#HECmoments · " + h.class_name + (h.lesson_date ? " · " + h.lesson_date.split("-").reverse().slice(0, 2).join("/") : "") });
    sc.t = ["Class highlights · " + h.class_name, "Khoảnh khắc lớp " + h.class_name];
    // + the 8 s a clip may take to fail before its backup plays from the start
    sc.maxMs = ((h.duration_seconds || 90) + 45) * 1000;
    sc.k = "h:" + h.id; sc.kind = "highlight";
    return sc;
  }

  function build(f) {
    var fc = currentFocus(f);
    focusNow = fc; focusKeyNow = FOCUS ? FOCUS.focusKey(fc) : "";
    if (MOTION_ONLY && MOTION) return keyScenes(motionPreview(f));
    if (fc.length) { var fl = buildFocus(f, fc); if (fl.length) return keyScenes(fl); }
    var list = [];
    var items = f.items || [];
    var ofKind = function (k) { return filter(items, function (i) { return i.kind === k; }); };

    var holFirst = !!(HOLIDAY_PREVIEW && HOLIDAY_PREVIEW.toLowerCase() !== "off");
    var hsc = (on("holidays") && HOLIDAYS && HOLIDAYS.scene) ? HOLIDAYS.scene(f, holHelpers(), focusNow) : null;
    if (hsc && holFirst) list.push(hsc);
    if (on("welcome")) list.push({ t: ["Welcome", "Chào mừng ba mẹ và các con"], html: welcome(f), secs: 1.2 });
    if (hsc && !holFirst) list.push(hsc);
    // Pip, the mascot: today's phrase for a child to say out loud. A function,
    // so the phrase is the day's when the scene comes round.
    if (on("welcome") && on("mascot")) list.push({ t: ["Say it with Pip", "Nói cùng Pip"], html: sayWithPip });
    if (on("parents")) list.push({ t: ["Why families choose HEC", "Vì sao ba mẹ chọn HEC"], html: whyHec(f), secs: 1.5 });
    if (on("leaderboard") && ranked(f.leaderboard).length) list.push({ t: ["Leaderboard · " + monthName(f.month), "Bảng xếp hạng · " + monthVi(f.month)], html: leaderboard(f), secs: 1.4 });
    // Speaking games: each class's top speaker of the week (speakers.js; owner, 10 Dec 2026). No scene until a class has one.
    if (on("leaderboard") && window.HEC_SPEAKERS) {
      var sp = window.HEC_SPEAKERS.scenes(f.top_speakers, { photo: photo, esc: esc, fmt: fmt, chunk: chunk });
      for (var si = 0; si < sp.length; si++) list.push(sp[si]);
    }
    // Every student and their points, EVERYONE_PER_PAGE to a page (owner,
    // 17 Nov 2026: "show every student in the reception tv").
    var all = f.everyone || f.leaderboard || [];
    if (on("leaderboard") && all.length) {
      var ev = chunk(all, EVERYONE_PER_PAGE);
      for (var e = 0; e < ev.length; e++) {
        list.push({ t: ["Every Student · " + monthName(f.month) + (ev.length > 1 ? " (" + (e + 1) + "/" + ev.length + ")" : ""),
          "Tất cả học sinh · " + monthVi(f.month)], html: everyone(ev[e], e * EVERYONE_PER_PAGE), secs: 1.3 });
      }
    }
    if (on("classes")) {
      // A class longer than one board carries on on the next ("2/2").
      var parts = [];
      var cb = f.class_boards || [];
      for (var ci = 0; ci < cb.length; ci++) {
        var pieces = chunk(cb[ci].everyone || cb[ci].top || [], BOARD_LINES);
        for (var pi = 0; pi < pieces.length; pi++) {
          parts.push({ class_name: cb[ci].class_name + (pieces.length > 1 ? " (" + (pi + 1) + "/" + pieces.length + ")" : ""),
            curriculum: cb[ci].curriculum, students: cb[ci].students, top: pieces[pi] });
        }
      }
      var bc = chunk(parts, 3);
      for (var i = 0; i < bc.length; i++) list.push({ t: ["Class Stars", "Ngôi sao của lớp"], html: boards(bc[i]) });
    }
    if (on("awards")) {
      var ch = chunk(f.champions || [], 6);
      for (var c = 0; c < ch.length; c++) list.push({ t: ["Champions of " + monthName(f.champions_month), "Quán quân " + monthVi(f.champions_month)], html: champions(ch[c]) });
      var aw = ofKind("award");
      for (var a = 0; a < aw.length; a++) list.push({ t: ["Student Awards", "Giải thưởng học sinh"], html: feature(aw[a], "Award · Giải thưởng") });
    }
    if (on("success")) list.push({ t: ["Our Success", "Thành tích của HEC"], html: success(f, ofKind("success")), secs: 1.2 });
    if (on("courses")) {
      var cc = chunk(f.courses || [], 6);
      for (var k = 0; k < cc.length; k++) list.push({ t: ["Our Programmes", "Chương trình học"], html: courses(cc[k]), secs: 1.3 });
      var extra = ofKind("course");
      for (var x = 0; x < extra.length; x++) list.push({ t: ["Our Programmes", "Chương trình học"], html: feature(extra[x], "Khoá học · Programme") });
    }
    if (on("parents") && f.qr && f.qr.zalo && f.qr.zalo.svg) list.push({ t: ["Talk to us", "Tư vấn cho con"], html: askZalo(f), secs: 1.2 });
    // Albums and videos are spread through the loop (see the end of build).
    // Videos take turns: VIDEOS_PER_LOOP a loop, moving on each time round.
    var media = [];
    if (on("albums")) {
      var al = filter(ofKind("album"), function (x) { return x.images && x.images.length; });
      for (var ai = 0; ai < al.length; ai++) media.push(albumScene(al[ai]));
    }
    var vids = [];
    if (on("videos")) {
      var vs = filter(ofKind("video"), function (x) { return !!x.video_url; });
      var take = Math.min(VIDEOS_PER_LOOP, vs.length);
      for (var vi = 0; vi < take; vi++) vids.push(videoScene(vs[(videoOffset + vi) % vs.length]));
      videoCount = vs.length;
    }
    // Teachers' class highlights take turns with the other videos.
    if (on("videos")) {
      var hl = takeHighlights(f, null, 3);
      for (var hi = 0; hi < hl.length; hi++) vids.push(highlightScene(hl[hi]));
    }
    if (on("photos")) {
      var ph = filter(ofKind("photo"), function (p) { return !!p.image_url; });
      for (var p = 0; p < ph.length; p++) list.push({ t: ["Life at HEC", "Cuộc sống tại HEC"], html: photoHtml(ph[p]) });
    }
    if (on("announcements")) {
      var notes = ofKind("announcement").concat(ofKind("event"));
      var nc = chunk(notes, 3);
      for (var n = 0; n < nc.length; n++) list.push({ t: ["News & Events", "Tin tức & Sự kiện"], html: announcements(nc[n]) });
    }
    if (on("feedback")) {
      var fb = chunk(f.feedback || [], 2);
      if (!fb.length) fb = [[]];
      for (var q = 0; q < fb.length; q++) list.push({ t: ["Families Say", "Phụ huynh nói gì"], html: feedback(f, fb[q]), secs: 1.3 });
    }
    // Short messages for parents over a picture from the albums.
    var moms = [];
    if (on("parents")) {
      var pool = [];
      var albs = filter(ofKind("album"), function (x) { return x.images && x.images.length; });
      for (var pa = 0; pa < albs.length; pa++) for (var pb = 0; pb < albs[pa].images.length; pb++) pool.push(albs[pa].images[pb].url);
      for (var mo = 0; mo < MOMENTS.length; mo++) {
        moms.push({ t: ["Happy English Club", "Happy English Club"], html: momentHtml(MOMENTS[(momentOffset + mo) % MOMENTS.length], pool.length ? pool[(momentOffset * 7 + mo * 13) % pool.length] : null), secs: 0.8 });
      }
      momentOffset++;
    }
    // Mix: albums, videos and messages take turns, one after every few other scenes.
    var mix = [], mi = 0, vj = 0, mk = 0;
    while (mi < media.length || vj < vids.length || mk < moms.length) {
      if (mk < moms.length) mix.push(moms[mk++]);
      if (mi < media.length) mix.push(media[mi++]);
      if (vj < vids.length) mix.push(vids[vj++]);
    }
    if (mix.length) {
      var core = list, out = [], gap = Math.max(1, Math.floor(core.length / (mix.length + 1))), k = 0;
      for (var ci = 0; ci < core.length; ci++) {
        out.push(core[ci]);
        if ((ci + 1) % gap === 0 && k < mix.length && ci > 0) out.push(mix[k++]);
      }
      while (k < mix.length) out.push(mix[k++]);
      list = out;
    }
    if (!list.length) list.push({ t: ["Welcome", "Chào mừng"], html: welcome(f) });
    return keyScenes(withMotion(list, 0));
  }

  // Every scene gets a key the admin screen can follow: a clip, video or
  // album by its id, any other scene by its title and how many of that title
  // came before it ("Class Stars#2").
  function keyScenes(list) {
    var seen = {};
    for (var i = 0; i < list.length; i++) {
      var sc = list[i];
      if (!sc.k) { var n = seen[sc.t[0]] = (seen[sc.t[0]] || 0) + 1; sc.k = sc.t[0] + "#" + n; }
      if (!sc.kind) sc.kind = "scene";
    }
    return list;
  }

  function welcome(f) {
    var s = f.stats || {};
    return '<div class="row welcome center">' +
      '<div class="left">' +
        '<div class="eyebrow rise">English the ELA way · Hanoi</div>' +
        '<div class="h-xl" data-fx="words" data-at="4" style="margin-top:22px">Use it,<br>don’t just <span class="gold">memorise</span> it.</div>' +
        '<div class="lead rise d2" style="margin-top:26px">US Common Core ELA with a US-licensed teacher and foreign &amp; Vietnamese TAs. Never more than 12 in a class.' +
          '<span class="vi-strong">Dùng tiếng Anh, không chỉ học thuộc. Chuẩn ELA Hoa Kỳ, giáo viên tốt nghiệp tại Mỹ, tối đa 12 học sinh mỗi lớp.</span></div>' +
        '<div class="row stats rise d3">' +
          stat(s.students, "Students learning now", "Học sinh đang theo học") +
          stat(s.classes, "Classes this term", "Lớp học") +
          stat((s.review_score || "5.0") + "★", (s.review_count || 47) + " parent reviews", (s.review_count || 47) + " đánh giá của phụ huynh") +
        "</div>" +
      "</div>" +
      '<div class="col center pipcol"><div data-fx="bob" data-at="10">' + pip("") + "</div>" +
        '<div class="piphello rise d3" data-fx="nudge">Xin chào! Hello!</div><div class="pipname rise d4">Pip · linh vật của HEC</div></div>' +
    "</div>";
  }
  // ------------------------------------------------------------ Pip, the mascot
  // assets/pip.svg is made by scripts/mascot/build-pip.mjs (SVG 1.1 + SMIL,
  // which this TV's Chromium 38 plays; a browser that does not shows him still).
  // He stands in a cream moon so the dark crest reads on the navy stage.
  function pip(cls) { return '<div class="pipmoon' + (cls ? " " + cls : "") + '"><img class="pip" src="assets/pip.svg" alt=""></div>'; }
  // One phrase a day, Sunday first. Ours, short enough for a six-year-old.
  var PIP_PHRASES = [
    ["I did my best today.", "Hôm nay con đã cố gắng hết sức."],
    ["How was your weekend?", "Cuối tuần của bạn thế nào?"],
    ["Nice to see you!", "Rất vui được gặp bạn!"],
    ["What are you reading?", "Bạn đang đọc gì thế?"],
    ["Can you help me, please?", "Bạn giúp mình với được không?"],
    ["Have a great weekend!", "Cuối tuần vui vẻ nhé!"],
    ["I love learning English.", "Con thích học tiếng Anh."]
  ];
  function sayWithPip() {
    var p = PIP_PHRASES[new Date().getDay()];
    return '<div class="row center" style="height:100%">' +
      '<div class="col center pipcol" data-fx="bob">' + pip("lg") + "</div>" +
      '<div class="grow" style="padding-left:70px">' +
        '<div class="eyebrow rise d1">Today’s phrase<span class="en-s">Câu nói hôm nay</span></div>' +
        '<div class="h-lg gold" data-fx="words" data-at="8" style="margin-top:22px">“' + esc(p[0]) + "”</div>" +
        '<div class="lead rise d3" style="margin-top:18px">' + esc(p[1]) + "</div>" +
        '<div class="lead rise d4" style="margin-top:44px">Say it to Pip, then say it to your teacher.' +
          '<span class="vi-strong">Con nói với Pip, rồi nói với thầy cô nhé.</span></div>' +
        '<div class="pipwho rise d5">Pip là chú chim chào mào của HEC. Tên của Pip bắt đầu bằng “chào”!' +
          '<span class="en-s">Pip is HEC’s chào mào: the bird whose name begins with hello.</span></div>' +
      "</div></div>";
  }

  function stat(n, en, vi) { return '<div class="stat"><div class="n" data-fx="count" data-at="16">' + esc(typeof n === "number" ? fmt(n) : n) + '</div><div class="l">' + esc(vi) + '<span class="en-s">' + esc(en) + "</span></div></div>"; }

  // ------------------------------------------------------------ for parents
  // Four reasons, each one a fact about how HEC teaches, in the parents'
  // language first, with the centre's live figures underneath as proof.
  var PILLARS = [
    ["ELA", "Chuẩn ELA Hoa Kỳ", "Con học đọc hiểu, viết và thuyết trình theo chuẩn Common Core ELA của Mỹ, không chỉ từ vựng và ngữ pháp.", "US Common Core ELA"],
    ["US", "Giáo viên tốt nghiệp tại Mỹ", "Cùng trợ giảng nước ngoài và Việt Nam: con nói tiếng Anh cả buổi, ba mẹ luôn có người trao đổi bằng tiếng Việt.", "US-licensed teacher, foreign & Vietnamese TAs"],
    ["12", "Tối đa 12 học sinh", "Lớp nhỏ để thầy cô biết tên, hiểu điểm mạnh và kèm sát từng con.", "Never more than 12 in a class"],
    ["App", "Ba mẹ theo dõi mỗi ngày", "Điểm thưởng, bài tập, video bài nói và báo cáo tiến bộ của con, ngay trên app HEC.", "Follow your child's progress in the HEC app"]
  ];
  function whyHec(f) {
    var s = f.stats || {}, cards = "";
    for (var i = 0; i < PILLARS.length; i++) {
      var p = PILLARS[i];
      cards += '<div class="pillar card col d' + (i + 1) + '" data-fx="pop" data-at="6"><div class="pk" data-fx="stamp" data-at="' + (18 + i * 4) + '">' + esc(p[0]) + '</div><div class="pt">' + esc(p[1]) +
        '</div><div class="pd">' + esc(p[2]) + '</div><div class="pe grow">' + esc(p[3]) + "</div></div>";
    }
    var proof = [];
    if (s.students) proof.push('<b data-fx="count" data-at="24">' + fmt(s.students) + "</b> học sinh đang theo học");
    proof.push("<b>" + esc(s.review_score || "5.0") + "★</b> từ " + esc(s.review_count || 47) + " phụ huynh");
    if (s.homework_this_month) proof.push('<b data-fx="count" data-at="24">' + fmt(s.homework_this_month) + "</b> bài tập đã nộp tháng này");
    return '<div class="col" style="height:100%">' +
      '<div class="h-lg rise" style="text-align:center">Vì sao ba mẹ <span class="gold">tin chọn</span> HEC?</div>' +
      '<div class="lead rise d1" style="text-align:center;margin-top:6px;color:#aebbd6">Why families choose Happy English Club</div>' +
      '<div class="row pillars">' + cards + "</div>" +
      '<div class="proof rise d5">' + proof.join('<span class="sep">·</span>') + "</div></div>";
  }

  function askZalo(f) {
    var z = f.qr.zalo;
    return '<div class="row ask" style="height:100%;-webkit-align-items:center;align-items:center">' +
      '<div class="grow">' +
        '<div class="eyebrow rise">Tư vấn lộ trình · Talk to us</div>' +
        '<div class="h-xl" data-fx="words" data-at="4" style="margin-top:22px;font-size:84px">Con nhà mình<br>hợp với <span class="gold">lớp nào</span>?</div>' +
        '<div class="vi-strong rise d2" style="margin-top:28px;max-width:1000px">Nhắn Zalo cho HEC: thầy cô tư vấn lộ trình học phù hợp với độ tuổi và trình độ của con.</div>' +
        '<div class="lead rise d3" style="margin-top:14px;color:#aebbd6">Which class suits your child? Message us on Zalo and we will suggest the right path.</div>' +
        '<div class="hotline rise d4" data-fx="nudge">Zalo / Hotline <b>0975 679 889</b></div>' +
      "</div>" +
      '<div class="bigqr col center d2" data-fx="pulse ring"><div class="code">' + z.svg + '</div><div class="a">Quét mã để nhắn Zalo</div><div class="b">Scan to chat on Zalo</div></div>' +
    "</div>";
  }

  // A short line over a picture. Vietnamese first and large.
  var MOMENTS = [
    ["Mỗi buổi học, con tự tin hơn một chút.", "A little more confident, every lesson."],
    ["Con không chỉ học thuộc tiếng Anh, con dùng tiếng Anh.", "Use it, don't just memorise it."],
    ["Ở HEC, thầy cô biết tên và hiểu từng con.", "Here, every child is known by name."],
    ["Trên đường về, ba mẹ hỏi con nhé: “Hôm nay con nói được gì bằng tiếng Anh?”", "On the way home, ask: “What did you say in English today?”"],
    ["Tiếng Anh hôm nay, cánh cửa rộng mở cho con ngày mai.", "English today opens doors tomorrow."],
    ["Một lời khen của ba mẹ là động lực lớn nhất của con.", "Your praise is your child's biggest motivation."]
  ];
  var momentOffset = 0;
  function momentHtml(m, url) { measure(url); return function () { return moment(m, url); }; }
  function moment(m, url) {
    var cap = '<div class="eyebrow rise">Happy English Club</div>' +
      '<div class="t-quote" data-fx="words" data-at="6">' + esc(m[0]) + "</div>" +
      '<div class="b-en rise d2" style="font-style:italic">' + esc(m[1]) + "</div>";
    if (!url) return '<div class="col center" style="height:100%;text-align:center;padding:0 160px">' + cap + "</div>";
    measure(url);
    return picFrame(url, cap, "pan-b");
  }

  function obsStarSvg(sz) {
    var s = sz || 46;
    return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" class="obs-star-svg" aria-hidden="true">' +
      '<defs><linearGradient id="tvGem" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0%" stop-color="#6de3ff"/><stop offset="48%" stop-color="#9b72cb"/><stop offset="100%" stop-color="#ffffff"/>' +
      '</linearGradient></defs>' +
      '<path d="M12 1.2 C12.95 7.9 16.1 11.05 22.8 12 C16.1 12.95 12.95 16.1 12 22.8 C11.05 16.1 7.9 12.95 1.2 12 C7.9 11.05 11.05 7.9 12 1.2 Z" fill="url(#tvGem)"/></svg>';
  }

  function padRk(n) {
    if (n == null) return "\u2013";
    return n < 10 ? "0" + n : String(n);
  }

  function leaderboard(f) {
    var top = ranked(f.leaderboard).slice(0, 10);
    var maxPts = Math.max(1, (top[0] && top[0].points) || 1);
    var order = [top[1], top[0], top[2]];
    var heights = [166, 212, 134];
    var tiers = ["pod-r2", "pod-r1", "pod-r3"];
    var pods = "";
    for (var i = 0; i < 3; i++) {
      var p = order[i];
      if (!p) { pods += '<div class="pod"></div>'; continue; }
      var isFirst = p.rank === 1;
      var pct = Math.max(18, Math.round(((p.points || 0) / maxPts) * 100));
      pods += '<div class="pod ' + tiers[i] + ' rise d' + (i + 1) + '">' +
        (isFirst ? '<div class="fx-glow" data-fx="halo" data-at="34"></div><div class="fx-burst" data-fx="confetti" data-at="34"></div><div class="fx-glint" data-fx="glint" data-r="138" data-at="44"></div><div class="crown obs-crown" data-fx="drop" data-at="24">' + obsStarSvg(58) + '</div>' : "") +
        photo(p, isFirst ? 168 : 136) +
        '<div class="name">' + esc(p.name) + '</div><div class="cls">' + esc(p.class_name || "") + "</div>" +
        '<div class="block obs-block" data-fx="grow' + (isFirst ? " sheen" : "") + '" data-at="' + [10, 4, 16][i] + '" style="height:' + heights[i] + 'px">' +
          '<div class="obs-rail"></div>' +
          '<div class="rk" data-fx="stamp" data-at="' + [20, 14, 26][i] + '">' + padRk(p.rank) + "</div>" +
          '<div class="pts" data-fx="row countup" data-at="' + [18, 12, 24][i] + '">' + fmt(p.points) + " pts</div>" +
          '<div class="obs-pod-bar"><div class="obs-pod-fill" style="width:' + pct + '%"></div></div>' +
        "</div></div>";
    }
    var rest = "";
    for (var j = 3; j < top.length; j++) {
      var r = top[j];
      var rpct = Math.max(14, Math.round(((r.points || 0) / maxPts) * 100));
      rest += '<div class="item obs-item card row" data-fx="slide" data-at="' + (24 + (j - 3) * 3) + '" style="-webkit-align-items:center;align-items:center">' +
        '<div class="rk">' + padRk(r.rank) + "</div>" + photo(r, 56) +
        '<div style="margin-left:14px;min-width:0" class="grow">' +
          '<div class="row obs-item-head"><div class="nm grow">' + esc(r.name) + '</div><div class="pt">' + fmt(r.points) + " pts</div></div>" +
          '<div class="obs-bar"><div class="obs-fill" data-fx="bar" data-at="' + (28 + (j - 3) * 3) + '" style="width:' + rpct + '%"></div></div>' +
        "</div></div>";
    }
    return '<div class="obs-stage"><div class="obs-aura"></div><div class="row podium" data-fx="beams" data-at="2">' + pods + '</div><div class="row wrap rest">' + rest + "</div></div>";
  }

  function boards(list) {
    var html = "";
    for (var i = 0; i < list.length; i++) {
      var b = list[i], lines = "";
      var dense = b.top.length > 6;
      var topPts = Math.max(1, (b.top[0] && b.top[0].points) || 1);
      for (var j = 0; j < b.top.length; j++) {
        var s = b.top[j];
        var at = 8 + i * 6 + j * 2;
        var spct = Math.max(12, Math.round(((s.points || 0) / topPts) * 100));
        lines += '<div class="line row' + (j === 0 && s.rank === 1 ? " obs-lead" : "") + '" data-fx="row" data-at="' + at + '">' +
          '<div class="rk">' + (s.rank != null ? padRk(s.rank) : "\u2013") + "</div>" + photo(s, dense ? 46 : 70) +
          '<div class="obs-bcol grow">' +
            '<div class="row obs-bhead"><div class="nm grow">' + esc(s.name) + '</div><div class="pt" data-fx="count" data-at="' + (at + 4) + '">' + fmt(s.points) + "</div></div>" +
            '<div class="obs-bar"><div class="obs-fill" style="width:' + spct + '%"></div></div>' +
          "</div></div>";
      }
      html += '<div class="board obs-board card col rise d' + (i + 1) + (dense ? " dense" : "") + '">' +
        '<div class="obs-rail"></div>' +
        '<div class="bh">' + esc(b.class_name) + '</div><div class="bs">' +
        esc((b.curriculum || "") + (b.students ? " · " + b.students + " students" : "")) + "</div>" + lines + "</div>";
    }
    return '<div class="obs-stage obs-stage-pad"><div class="obs-aura"></div><div class="row boards">' + html + "</div></div>";
  }

  function everyone(list, offset) {
    var cols = chunk(list, 10), html = "";
    for (var c = 0; c < cols.length; c++) {
      var lines = "";
      for (var j = 0; j < cols[c].length; j++) {
        var p = cols[c][j];
        lines += '<div class="ev-line row' + (p.rank && p.rank <= 3 ? " obs-ev-top" : "") + '" data-fx="row" data-at="' + (6 + c * 5 + j * 2) + '">' +
          '<div class="rk">' + (p.rank != null ? padRk(p.rank) : "\u2013") + "</div>" + photo(p, 44) +
          '<div class="grow ev-who"><div class="nm">' + esc(p.name) + '</div><div class="cls">' + esc(p.class_name || "") + "</div></div>" +
          '<div class="pt">' + fmt(p.points) + "</div></div>";
      }
      html += '<div class="ev-col obs-ev card col rise d' + (c + 1) + '">' + lines + "</div>";
    }
    return '<div class="obs-stage obs-stage-pad"><div class="obs-aura"></div><div class="findme obs-findme rise" data-fx="nudge">Ba mẹ tìm tên con trên bảng nhé! <span class="en-s">Find your child on the board</span></div><div class="row everyone">' + html + "</div></div>";
  }

  function champions(list) {
    var html = "";
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      html += '<div class="tile card row" data-fx="pop sheen" data-at="' + (8 + i * 4) + '">' + photo(c, 130) + '<div class="txt grow"><div class="nm">' + esc(c.name) +
        '</div><div class="sub">' + esc(c.class_name || "") + '</div><div class="badge" data-fx="count" data-at="' + (16 + i * 4) + '">♛ ' + fmt(c.points) + " pts</div></div></div>";
    }
    return '<div class="col center" style="height:100%"><div class="h-md rise" style="text-align:center">Chúc mừng các con <span class="gold">dẫn đầu lớp</span> tháng trước!</div>' +
      '<div class="lead rise d1" style="text-align:center;margin:6px 0 30px;color:#aebbd6">Top of their class last month</div>' +
      '<div class="row wrap tiles">' + html + "</div></div>";
  }

  function feature(item, label) {
    var media = item.image_url
      ? '<div class="pic" style="background-image:' + bgUrl(item.image_url) + '"></div>'
      : (item.student ? photo(item.student, 500) : '<div class="pic" style="background-image:url(assets/logo-gold.png);background-size:60%"></div>');
    return '<div class="row feature">' +
      '<div class="media rise">' + media + "</div>" +
      '<div class="copy">' +
        '<div class="ribbon" data-fx="stamp" data-from="1.6" data-at="8">' + esc(label) + "</div>" +
        (item.student ? '<div class="h-md rise d2" style="margin-top:30px;color:#e2c078">' + esc(item.student.name) + "</div>" : "") +
        '<div class="h-lg" data-fx="words" data-at="8" style="margin-top:' + (item.student ? 10 : 30) + 'px">' + esc(item.title_en) + "</div>" +
        (item.title_vi ? '<div class="vi rise d3" style="font-size:32px;margin-top:10px">' + esc(item.title_vi) + "</div>" : "") +
        (item.body_en ? '<div class="lead rise d3" style="margin-top:30px">' + esc(item.body_en) + "</div>" : "") +
        (item.body_vi ? '<div class="vi rise d4" style="font-size:24px;margin-top:14px;line-height:1.45">' + esc(item.body_vi) + "</div>" : "") +
      "</div></div>";
  }

  function success(f, wins) {
    var s = f.stats || {};
    var nums = [
      [fmt(s.students), "Students learning", "Học sinh đang theo học"],
      [s.attendance_rate != null ? s.attendance_rate + "%" : "≤ 12", s.attendance_rate != null ? "Attendance this month" : "Students per class", s.attendance_rate != null ? "Tỉ lệ đi học tháng này" : "Học sinh mỗi lớp"],
      [fmt(s.homework_this_month), "Homework handed in this month", "Bài tập đã nộp tháng này"],
      [fmt(s.points_this_month), "Points earned this month", "Điểm thưởng tháng này"]
    ];
    var html = "";
    for (var i = 0; i < nums.length; i++) {
      html += '<div class="bignum card d' + (i + 1) + '" data-fx="pop"><div class="n" data-fx="count" data-at="' + (6 + i * 4) + '">' + esc(nums[i][0]) + '</div><div class="l">' + esc(nums[i][2]) + '<span class="en-s">' + esc(nums[i][1]) + "</span></div></div>";
    }
    var w = "";
    for (var j = 0; j < wins.length && j < 6; j++) {
      w += '<div class="win card row" data-fx="slide" data-at="' + (22 + j * 3) + '" style="-webkit-align-items:center;align-items:center"><div class="wv" data-fx="stamp" data-from="1.6" data-at="' + (30 + j * 3) + '">' + esc(wins[j].stat_value || "★") +
        '</div><div class="grow"><div class="wt">' + esc(wins[j].title_en) + "</div>" + (wins[j].title_vi ? '<div class="vi" style="font-size:20px;margin-top:4px">' + esc(wins[j].title_vi) + "</div>" : "") + "</div></div>";
    }
    return '<div class="row bignums">' + html + '</div><div class="row wrap wins">' + w + "</div>";
  }

  function courses(list) {
    var html = "";
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      var pct = c.seats_max ? Math.min(100, Math.round((c.seats_taken / c.seats_max) * 100)) : 0;
      var left = Math.max(0, (c.seats_max || 0) - (c.seats_taken || 0));
      html += '<div class="course card col rise d' + ((i % 5) + 1) + '">' +
        '<div class="cn">' + esc(c.name) + '</div><div class="cc">' + esc(filter([c.curriculum, c.age_range], function (x) { return !!x; }).join(" · ")) + "</div>" +
        '<div class="cd">' + esc(c.description_en || "") + '</div><div class="cdv">' + esc(c.description_vi || "") + "</div>" +
        // Seats left only when 3 or fewer, like hanoienglish.com (8 Dec 2026); otherwise how many children learn in it.
        '<div class="seats grow col" style="-webkit-justify-content:flex-end;justify-content:flex-end">' +
        (left <= 3 ? '<div class="bar"><div data-fx="bar" data-at="' + (16 + (i % 5) * 4) + '" style="width:' + pct + '%"></div></div>' : "") +
        '<div class="st">' + (left <= 0
          ? "Đã đủ chỗ, đăng ký danh sách chờ · Full, join the waiting list"
          : left <= 3
            ? '<b class="hot" data-fx="nudge">' + (left === 1 ? "Còn 1 chỗ cuối!" : "Chỉ còn " + left + " chỗ!") + "</b> · " + (left === 1 ? "Last place" : "Only " + left + " places left")
            : (c.seats_taken ? "<b>" + c.seats_taken + "</b> học sinh đang theo học · " + c.seats_taken + (c.seats_taken === 1 ? " child" : " children") + " already learning here" : "Đang nhận học sinh · Now enrolling")) +
        "</div></div></div>";
    }
    return '<div class="row wrap courses">' + html + "</div>";
  }

  // ------------------------------------------------------------ albums
  // A slideshow: up to 12 pictures a pass (an album keeps its place between
  // passes), about 6 s each with a slow pan, captions along the bottom.
  var albumOffset = {};
  var VIDEOS_PER_LOOP = 4, videoOffset = 0, videoCount = 0;
  var PANS = ["pan-a", "pan-b", "pan-c", "pan-d"];
  // A line for parents under each album picture, in turn.
  var ALBUM_LINES = [
    ["Khoảnh khắc con tự tin nói tiếng Anh", "Confidence you can see"],
    ["Học mà chơi, chơi mà học", "Learning through play"],
    ["Mỗi buổi học là một kỷ niệm đẹp", "Every lesson, a memory"],
    ["Bạn bè, thầy cô và tiếng Anh mỗi ngày", "Friends, teachers and English every day"],
    ["Con lớn lên cùng HEC", "Growing up with HEC"],
    ["Niềm vui học tập của con", "The joy of learning"]
  ];
  function albumCap(a, pic, k, total) {
    var line = ALBUM_LINES[(k + (a.sort_order || 0)) % ALBUM_LINES.length];
    return '<div class="eyebrow">' + esc(a.title_vi || a.title_en) + (a.title_vi && a.title_en ? ' &middot; <span class="en-s">' + esc(a.title_en) + "</span>" : "") + "</div>" +
      '<div class="t-vi">' + esc(line[0]) + "</div>" +
      '<div class="b-en">' + esc(line[1]) + "</div>" +
      ((pic.caption || a.body_en) ? '<div class="note-s">' + esc(pic.caption || a.body_en) + "</div>" : "") +
      '<div class="count">' + (k + 1) + " / " + total + "</div>";
  }
  function albumScene(a) {
    var all = a.images, per = Math.min(12, all.length);
    var start = albumOffset[a.id] || 0;
    var pics = [];
    for (var i = 0; i < per; i++) { pics.push(all[(start + i) % all.length]); measure(pics[i].url); }
    var nextStart = (start + per) % all.length;
    var slide = function (k) { return picFrame(pics[k].url, albumCap(a, pics[k], k, pics.length), PANS[k % PANS.length]); };
    var slides = "";
    for (var j = 0; j < pics.length; j++) {
      slides += '<div class="slide' + (j === 0 ? " show " + PANS[0] : "") + '"></div>';
    }
    var html = function () { return '<div class="album">' + slides.replace("></div>", ">" + slide(0) + "</div>") + "</div>"; };
    var t;
    return {
      t: ["Life at HEC", "Cuộc sống tại HEC"], html: html, maxMs: (pics.length * 7 + 6) * 1000, k: "a:" + a.id, kind: "album",
      play: function (el, done) {
        albumOffset[a.id] = nextStart; // the next pass shows the next pictures
        var k = 0, slidesEl = el.getElementsByClassName("slide");
        // build a picture ahead; if it is still being measured, build it again
        // when it is, as long as it has not come on screen yet
        var ahead = function (n) {
          if (!slidesEl[n]) return;
          slidesEl[n].innerHTML = slide(n);
          var info = picInfo[pics[n].url];
          if (info && !info.ready) measure(pics[n].url, function () { if (n > k && slidesEl[n]) slidesEl[n].innerHTML = slide(n); });
        };
        ahead(1);
        var step = pics.length === 1 ? 9000 : 7000;
        t = setInterval(function () {
          k++;
          if (k >= pics.length) { clearInterval(t); done(); return; }
          for (var m = 0; m < slidesEl.length; m++) {
            slidesEl[m].className = "slide" + (m === k ? " show " + PANS[k % PANS.length] : (m === k - 1 ? " leaving " + PANS[(k - 1) % PANS.length] : ""));
          }
          // build the next picture ahead, free the one two back (a 2016 TV's memory)
          ahead(k + 1);
          if (k >= 2 && slidesEl[k - 2]) slidesEl[k - 2].innerHTML = "";
        }, step);
      },
      stop: function () { clearInterval(t); }
    };
  }

  // ------------------------------------------------------------ videos
  // Uploaded and Drive videos play here; YouTube ones go to the helper (the
  // feed leaves them out). play_seconds, or to the end; muted unless the
  // admin switched sound on. A video that will not play is skipped.
  function videoScene(v) {
    var html = '<div class="videoscene"><video preload="auto"' + (v.sound ? "" : " muted") + ' src="' + esc(v.video_url) + '"></video>' +
      (v.badge ? '<div class="vbadge">' + esc(v.badge) + "</div>" : "") +
      ((v.title_en || v.title_vi) ? '<div class="cap">' + (v.title_vi ? '<div class="t-vi">' + esc(v.title_vi) + "</div>" : "") +
        (v.title_en ? '<div class="b-en">' + esc(v.title_en) + "</div>" : "") + "</div>" : "") + "</div>";
    var cut, stall, frozen, vid, back = null;
    return {
      t: ["Life at HEC", "Cuộc sống tại HEC"], html: html, k: v.id ? "v:" + v.id : null, kind: "video",
      maxMs: (v.play_seconds ? v.play_seconds + 30 : 20 * 60) * 1000,
      play: function (el, done) {
        vid = el.getElementsByTagName("video")[0];
        var box = vid.parentNode;
        keepAwake(false); // one decoder for the real video
        var finished = false, lastT = -1, still = 0, began = false;
        var frames = -1, framesSeen = false, noNewFrames = 0, goodT = 0, midSaid = false;
        var end = function (why) {
          if (finished) return; finished = true; clearTimeout(cut); clearTimeout(stall); clearInterval(frozen);
          if (why) report(why); done();
        };
        // The clip will not play here (owner, 10 Dec 2026): with a backup, empty and remove the video, then hold
        // its best still, play its cleaned sound and show what is said (backup.js). Without one, move on.
        var fail = function (why) {
          if (finished || back) return;
          clearTimeout(cut); clearTimeout(stall); clearInterval(frozen);
          if (!v.backup) { end(why); return; }
          // a clip whose picture stops part-way still plays its good part first next time
          if (why !== "picture-end") root_BACKUP().markBad(v.clip);
          clipInfo = why;
          if (vid) {
            vid.onended = vid.onerror = vid.onplaying = vid.onloadedmetadata = null;
            try { vid.pause(); vid.removeAttribute("src"); vid.load(); } catch (e) {}
            if (vid.parentNode) vid.parentNode.removeChild(vid);
            vid = null;
          }
          report("backup:" + why);
          // a moment for the TV to let go of the decoder before the sound takes it
          var from = why === "known" ? 0 : why === "picture-end" ? goodT : Math.max(0, goodT - 0.5);
          setTimeout(function () {
            if (finished) return;
            back = root_BACKUP().start(box, v.backup, v, from, function (st) {
              if (st === "playing") report("backup:playing");
              else if (st !== "stopped") end(st === "ended" ? "" : "backup:failed");
            });
          }, 400);
        };
        if (v.backup && root_BACKUP().isBad(v.clip)) { fail("known"); return; }
        vid.muted = !v.sound;
        if (FOLLOW && v.at > 2) vid.onloadedmetadata = function () { try { if (v.at < vid.duration) vid.currentTime = v.at; } catch (e) {} };
        vid.onended = function () { end(); };
        vid.onerror = function () { if (v.backup) fail("error"); else setTimeout(function () { end("failed"); }, 1500); };
        vid.onplaying = function () {
          clearTimeout(stall);
          began = true;
          report("playing");
          if (v.play_seconds) { clearTimeout(cut); cut = setTimeout(function () { end(); }, v.play_seconds * 1000); }
        };
        // Never started (network, a format this TV cannot play): to the backup after 8 s, or move on after 15 s
        // rather than leave a black screen.
        stall = setTimeout(function () { fail("no-start"); }, v.backup ? 8000 : 15000);
        // Every second: is the clock moving, and is the picture? "playing" alone proved nothing on 9 Dec 2026
        // (the picture stood still after a second while the clock ran to the end). The browser's count of
        // decoded frames must keep rising while the clock moves; it is trusted only once it has counted
        // something, since a TV that never counts must not send every clip to its backup.
        frozen = setInterval(function () {
          if (!vid || vid.paused || vid.readyState === 0) return;
          var t = vid.currentTime, f = vid.webkitDecodedFrameCount;
          // the file's own picture ends here (found on the server, 10 Dec 2026): carry on with the backup
          if (v.backup && v.backup.picture_end && t >= v.backup.picture_end - 0.3) { goodT = v.backup.picture_end; fail("picture-end"); return; }
          if (t === lastT) { if (++still >= (v.backup ? 6 : 12)) fail("stalled"); } else still = 0;
          if (typeof f === "number") {
            if (f > 0) framesSeen = true;
            if (began && framesSeen && t > lastT + 0.3 && f === frames) { if (++noNewFrames >= 2) fail("frozen"); }
            else if (f !== frames || !framesSeen) { noNewFrames = 0; goodT = t; }
            frames = f;
          } else if (t !== lastT) goodT = t;
          clipInfo = "t=" + t.toFixed(1) + " f=" + (typeof f === "number" ? f : "-");
          // one report 5 s in, so the admin can see whether this TV counts decoded frames at all (10 Dec 2026)
          if (!midSaid && t >= 5) { midSaid = true; report("playing"); }
          lastT = t;
        }, 1000);
        try { var pr = vid.play(); if (pr && pr["catch"]) pr["catch"](function () {}); } catch (e) {}
      },
      stop: function () {
        clearTimeout(cut); clearTimeout(stall); clearInterval(frozen);
        if (back) { back.stop(); back = null; }
        if (vid) { vid.onended = null; vid.onerror = null; vid.onplaying = null; vid.onloadedmetadata = null; }
        clipInfo = "";
        keepAwake(true);
      }
    };
  }
  function root_BACKUP() { return window.HEC_BACKUP || null; }

  function photoHtml(p) { measure(p.image_url); return function () { return photoScene(p); }; }
  function photoScene(p) {
    return picFrame(p.image_url,
      (p.title_vi ? '<div class="t-vi rise">' + esc(p.title_vi) + "</div>" : "") +
      '<div class="t-en rise d1">' + esc(p.title_en) + "</div>" +
      (p.body_vi ? '<div class="b-vi rise d2">' + esc(p.body_vi) + "</div>" : "") +
      (p.body_en ? '<div class="b-en rise d2">' + esc(p.body_en) + "</div>" : ""), "pan-a");
  }

  function announcements(list) {
    var html = "";
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      var when = a.kind === "event" && a.starts_on ? "Event · " + a.starts_on.split("-").reverse().join("/") : (a.kind === "event" ? "Event" : "Notice · Thông báo");
      html += '<div class="note card col rise d' + (i + 1) + '">' + (a.image_url ? '<div class="pic" style="background-image:' + bgUrl(a.image_url) + '"></div>' : "") +
        '<div class="when">' + esc(when) + '</div><div class="h-md" style="margin-top:14px">' + esc(a.title_en) + "</div>" +
        (a.title_vi ? '<div class="vi" style="font-size:24px;margin-top:6px">' + esc(a.title_vi) + "</div>" : "") +
        (a.body_en ? '<div class="lead" style="font-size:24px;margin-top:18px">' + esc(a.body_en) + "</div>" : "") +
        (a.body_vi ? '<div class="vi" style="font-size:20px;margin-top:10px;line-height:1.4">' + esc(a.body_vi) + "</div>" : "") + "</div>";
    }
    return '<div class="row notes">' + html + "</div>";
  }

  var RELATION = { parent: "Phụ huynh", student: "Học sinh", visitor: "Khách", other: "" };
  function feedback(f, quotes) {
    var q = "";
    for (var i = 0; i < quotes.length; i++) {
      var x = quotes[i];
      q += '<div class="quote card rise d' + (i + 1) + '">' + (x.rating ? '<div class="stars" data-fx="letters" data-at="' + (12 + i * 6) + '">' + stars(x.rating) + "</div>" : "") +
        '<div class="q">“' + esc(x.message) + '”</div><div class="who">' + esc(x.name || "Phụ huynh HEC") +
        (RELATION[x.relation] ? " · " + esc(RELATION[x.relation]) : "") + "</div></div>";
    }
    if (!quotes.length) {
      q = '<div class="rise"><div class="eyebrow">HEC luôn lắng nghe · We are listening</div>' +
        '<div class="h-lg" style="margin-top:24px">Mỗi góp ý của ba mẹ giúp<br>HEC dạy con <span class="gold">tốt hơn</span>.</div>' +
        '<div class="vi-strong" style="margin-top:24px">Quét mã để góp ý, nhắn Zalo hoặc đánh giá HEC trên Google.</div>' +
        '<div class="lead" style="margin-top:12px;color:#aebbd6">Your words help us teach better: share feedback, chat on Zalo or leave a review.</div></div>';
    }
    var codes = f.qr || {};
    var qrs = qrBox(codes.feedback, "Góp ý cho HEC", "Share feedback", 1) +
      qrBox(codes.zalo, "Nhắn Zalo · 0975 679 889", "Chat on Zalo", 2) +
      qrBox(codes.google, "Đánh giá 5★ trên Google", "Review us on Google", 3);
    return '<div class="row" style="height:100%;-webkit-align-items:center;align-items:center"><div class="quotes">' + q + '</div><div class="qrs col">' + qrs + "</div></div>";
  }
  function qrBox(code, en, vi, d) {
    if (!code || !code.svg) return "";
    return '<div class="qr card row d' + d + '" data-fx="slide"><div class="code">' + code.svg + '</div><div class="qt"><div class="a">' + esc(en) + '</div><div class="b">' + esc(vi) + "</div></div></div>";
  }

  function ticker(f) {
    var bits = [];
    if (on("holidays") && HOLIDAYS && HOLIDAYS.tickerBits) {
      var hbits = HOLIDAYS.tickerBits(f, holHelpers(), focusNow) || [];
      for (var hb = 0; hb < hbits.length; hb++) if (hbits[hb]) bits.push(hbits[hb]);
    }
    var top = ranked(f.leaderboard)[0];
    if (top) bits.push("<b>Dẫn đầu tháng này:</b> " + esc(top.name) + " · " + fmt(top.points) + " điểm");
    var champs = f.champions || [];
    for (var c = 0; c < champs.length && c < 8; c++) bits.push("<b>Chúc mừng</b> " + esc(champs[c].name) + " dẫn đầu lớp " + esc(champs[c].class_name || ""));
    var notes = filter(f.items || [], function (i) { return i.kind === "announcement" || i.kind === "event"; });
    for (var i = 0; i < notes.length; i++) bits.push("<b>" + esc(notes[i].title_en) + "</b>" + (notes[i].title_vi ? " · " + esc(notes[i].title_vi) : ""));
    bits.push("<b>Tư vấn lộ trình cho con · Zalo / Hotline:</b> 0975 679 889");
    bits.push("<b>Ba mẹ theo dõi</b> điểm thưởng, bài tập và báo cáo tiến bộ của con trên app HEC");
    bits.push("<b>25 Ngõ 242 Láng, Đống Đa, Hà Nội</b> · hanoienglish.com");
    var track = $("ticker-track");
    track.innerHTML = "<span>" + bits.join("</span><span>") + "</span><span>" + bits.join("</span><span>") + "</span>";
  }
  var tickX = 0;
  function scrollTicker() {
    var track = $("ticker-track");
    var half = track.scrollWidth / 2;
    tickX -= 1.5;
    if (half > 0 && -tickX >= half) tickX = 0;
    var t = "translateX(" + tickX + "px)";
    track.style.webkitTransform = t; track.style.transform = t;
  }

  // One dot per scene; an animation lights the dot of the scene before it.
  function dots() {
    var html = "", lit = -1, n = 0, i;
    for (i = 0; i <= idx && i < scenes.length; i++) if (scenes[i].kind !== "motion") lit++;
    for (i = 0; i < scenes.length; i++) {
      if (scenes[i].kind === "motion") continue;
      html += '<span class="d' + (n === Math.max(0, lit) ? " on" : "") + '"></span>';
      n++;
    }
    $("dots").innerHTML = html;
  }

  // A scene may bring its own player (albums, videos): sc.play(el, done)
  // runs once the scene is in and calls done() when it has finished;
  // sc.stop() runs when the scene leaves. A safety timer always moves on.
  var playing = null;
  function stopPlaying() {
    if (playing && playing.stop) { try { playing.stop(); } catch (e) {} }
    playing = null;
  }
  function next() {
    if (!scenes.length || FOLLOW) return;
    stopPlaying();
    if (!HOLD && feed && FOCUS && FOCUS.focusKey(currentFocus(feed)) !== focusKeyNow) {
      // a class's drop-off or pick-up window opened or closed: start its playlist
      scenes = build(feed);
      ticker(feed);
      holApply(feed);
      idx = -1;
    } else if (!HOLD && idx + 1 >= scenes.length && (videoCount > VIDEOS_PER_LOOP || focusNow.length || (feed && feed.highlights && feed.highlights.length)) && feed) {
      // round again: the next videos take their turn
      videoOffset = (videoOffset + VIDEOS_PER_LOOP) % videoCount;
      scenes = build(feed);
      holApply(feed);
      idx = -1;
    } else if (feed) {
      holApply(feed);
    }
    idx = HOLD ? Math.min(scenes.length, +HOLD) - 1 : (idx + 1) % scenes.length;
    if (PICK) { for (var pk = 0; pk < scenes.length; pk++) if (scenes[pk].t[0].indexOf(PICK) === 0) { idx = pk; break; } }
    show(scenes[idx]);
  }

  // Put one scene on screen. The display's own loop (next) and the admin
  // preview following the TV (followTick) both come through here.
  var shown = null, shownAt = 0;
  function show(sc) {
    var back = front === "scene-a" ? "scene-b" : "scene-a";
    var el = $(back), old = $(front);
    releaseMedia(old);
    // a scene with pictures lays itself out now, when its pictures have been measured
    el.innerHTML = typeof sc.html === "function" ? sc.html() : sc.html;
    // frames.js moves the new scene frame by frame (screens designed in Remotion, 10 Dec 2026)
    // (an album moves by itself: the engine only brings it in; a video or a highlight it does not touch)
    if (FX) FX.enter(el, old, sc.kind === "video" || sc.kind === "highlight" ? "video" : (sc.play && sc.kind !== "motion" ? "still" : "move"));
    $("section-title").innerHTML = '<div class="vi-t">' + esc(sc.t[1]) + "</div>" + (sc.t[0] !== sc.t[1] ? '<div class="en-t">' + esc(sc.t[0]) + "</div>" : "");
    // let the new content lay out before fading it in
    setTimeout(function () { old.className = "scene"; el.className = "scene on"; }, 30);
    setTimeout(function () { if (old.className === "scene") old.innerHTML = ""; }, 1200);
    front = back;
    dots();
    shown = sc; shownAt = Date.now();
    report(sc.kind === "video" || sc.kind === "highlight" ? "loading" : "");
    var base = ((feed && feed.settings && feed.settings.scene_seconds) || 14) * 1000;
    clearTimeout(timer);
    var mine = idx, own = !HOLD && !PICK && !FOLLOW && !CAPTURE;
    if (sc.play) {
      playing = sc;
      sc.play(el, function () { if (idx === mine && own && shown === sc) { clearTimeout(timer); next(); } });
      if (own) timer = setTimeout(next, sc.maxMs || 20 * 60 * 1000);
    } else if (own) {
      timer = setTimeout(next, Math.round(base * (sc.secs || 1)));
    }
  }

  // ------------------------------------------------------------ what is on now
  // The packaged TV app tells reception-feed what it is showing each time the
  // scene changes (and when a video starts or fails), so Admin > Reception >
  // Screen can say what the TV is showing and its preview can follow it
  // (owner, 3 Dec 2026). Only the TV reports; a browser showing the page does not.
  var lastVideo = "";
  function post(body, cb) {
    try {
      var xhr = new XMLHttpRequest();
      xhr.open("POST", CFG.feedUrl, true);
      xhr.setRequestHeader("Content-Type", "application/json");
      if (CFG.apiKey) { xhr.setRequestHeader("apikey", CFG.apiKey); xhr.setRequestHeader("Authorization", "Bearer " + CFG.apiKey); }
      xhr.timeout = 15000;
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4 || !cb) return;
        var data = null;
        if (xhr.status === 200) { try { data = JSON.parse(xhr.responseText); } catch (e) { data = null; } }
        cb(data);
      };
      body.token = CFG.token || "";
      body.screen = CFG.screen || "browser";
      xhr.send(JSON.stringify(body));
    } catch (e) { if (cb) cb(null); }
  }
  // video: "" = not a video, else "loading" | "playing" | "failed" | "stalled", or "backup:<why>" /
  // "backup:playing" when a highlight's backup took over (backup.js). clip: the clip's clock and decoded
  // frames at the last check ("t=4.0 f=96"), or why it went to its backup.
  var clipInfo = "";

  // Restarts the TV made (restarts.js; 10 Dec 2026: three in 30 s at the 21:00 pick-up, cause unseen). The packaged
  // app notes what it is doing every NOTE_MS; after a restart, its last note rides on every report, with how long
  // the page had run and its script memory.
  var RESTARTS = window.HEC_RESTARTS || null, NOTE_MS = 5000, pageStart = Date.now(), restarts = [];
  function traced() { return !!RESTARTS && CFG.screen === "tv" && !DEMO; }
  function upSeconds() { return Math.max(0, Math.round((Date.now() - pageStart) / 1000)); }
  function heapMb() {
    try { var m = window.performance && window.performance.memory; return m && m.usedJSHeapSize ? Math.round(m.usedJSHeapSize / 1048576) : null; }
    catch (e) { return null; }
  }
  function noteState(planned) {
    if (!traced()) return;
    try {
      RESTARTS.note(window.localStorage, Date.now(), { up: upSeconds(), t: shown && shown.t ? shown.t[0] : "", kind: shown ? shown.kind || "scene" : "",
        music: window.HEC_MUSIC_STATE || "", video: lastVideo || "", clip: clipInfo || "", heap: heapMb(), build: CFG.build || "", planned: planned });
    } catch (e) {}
  }

  function report(video) {
    if (CFG.screen !== "tv" || DEMO || !shown) return;
    lastVideo = video;
    var list = [], i, f = [];
    for (i = 0; i < scenes.length && i < 100; i++) list.push([scenes[i].k, scenes[i].t[0]]);
    for (i = 0; i < focusNow.length; i++) f.push({ c: focusNow[i].class_name, m: focusNow[i].mode });
    noteState(false);
    post({ op: "now", now: { k: shown.k, i: idx, n: scenes.length, t: shown.t, kind: shown.kind || "scene", video: lastVideo || null,
      started: new Date(shownAt).toISOString(), build: CFG.build || null, focus: f, list: list,
      music: window.HEC_MUSIC_STATE || null, awake: awakeState(), clip: clipInfo || null,
      up: upSeconds(), heap: heapMb(), restarts: restarts,
      fx: FX ? FX.state() : "none" } });
  }

  // Admin preview (#follow=1): no loop of its own. Every 4 s it asks what the
  // TV reported and shows that scene; a video is started where the TV is in it.
  var followSeen = "";
  function followTick() {
    post({ op: "now-get" }, function (d) {
      var now = d && d.now, at = d && d.at ? Date.parse(d.at) : 0;
      var server = d && d.server ? Date.parse(d.server) : Date.now();
      if (!now || !now.k || server - at > 3 * 60 * 1000) { followIdle(at); return; }
      var sig = now.k + "|" + now.started;
      if (sig === followSeen) return;
      followSeen = sig;
      var sc = followFind(now);
      if (!sc) {
        scenes = build(feed); // the TV may be in a class's window this page has not rebuilt for
        sc = followFind(now);
      }
      if (!sc) sc = { t: now.t || ["On the TV", "Trên TV"], k: now.k, html: '<div class="col center" style="height:100%;text-align:center">' +
        '<div class="h-md">' + esc((now.t || [])[1] || "") + '</div><div class="lead" style="margin-top:16px">' + esc((now.t || [])[0] || "") + "</div></div>" };
      if (sc.play && now.started) {
        var into = (server - Date.parse(now.started)) / 1000;
        if (into > 2) sc = followAt(sc, into);
      }
      stopPlaying();
      for (var i = 0; i < scenes.length; i++) if (scenes[i] === sc) idx = i;
      show(sc);
    });
  }
  function followFind(now) {
    var i, m = /^(h|v|a):(.+)$/.exec(now.k), mo = /^m:([a-z-]+):(\d+)$/.exec(now.k), hol = /^hol:([a-z0-9_-]+)(?::([a-z]+))?$/i.exec(now.k);
    // an animation: the same one, with the same words
    if (mo) return MOTION ? MOTION.scene(feed, mo[1], +mo[2]) : null;
    if (hol && HOLIDAYS && feed) {
      for (i = 0; i < scenes.length; i++) if (scenes[i].k === now.k) { holApply(feed); return scenes[i]; }
      var hf = withHolidayOverride(feed, hol[1] + (hol[2] ? ":" + hol[2] : ""));
      if (HOLIDAYS.applyStage) HOLIDAYS.applyStage(hf, holHelpers(), focusNow);
      var hsc = HOLIDAYS.scene ? HOLIDAYS.scene(hf, holHelpers(), focusNow) : null;
      if (hsc) return hsc;
    }
    for (i = 0; i < scenes.length; i++) if (scenes[i].k === now.k) return scenes[i];
    if (!m || !feed) return null;
    // A clip, video or album this page's rotation has not reached: make it.
    if (m[1] === "h") { var hs = highlightsOf(feed, null); for (i = 0; i < hs.length; i++) if (hs[i].id === m[2]) return highlightScene(hs[i]); }
    var items = feed.items || [];
    for (i = 0; i < items.length; i++) {
      if (items[i].id !== m[2]) continue;
      if (m[1] === "v" && items[i].video_url) return videoScene(items[i]);
      if (m[1] === "a" && items[i].images && items[i].images.length) return albumScene(items[i]);
    }
    return null;
  }
  // A video joined part-way: the same scene, started `into` seconds in.
  function followAt(sc, into) {
    var m = /^(h|v):(.+)$/.exec(sc.k || ""), i;
    if (sc.kind === "motion") { sc.at = into; return sc; }
    if (!m) return sc;
    if (m[1] === "h") {
      var hs = highlightsOf(feed, null);
      for (i = 0; i < hs.length; i++) if (hs[i].id === m[2]) return highlightScene(hs[i], into);
    } else {
      var items = feed.items || [];
      for (i = 0; i < items.length; i++) {
        if (items[i].id !== m[2]) continue;
        var v = {}, key;
        for (key in items[i]) if (items[i].hasOwnProperty(key)) v[key] = items[i][key];
        v.at = into;
        return videoScene(v);
      }
    }
    return sc;
  }
  function followIdle(at) {
    if (followSeen === "idle") return;
    followSeen = "idle";
    stopPlaying();
    var when = at ? new Date(at + 7 * 3600 * 1000).toISOString().slice(11, 16) : "";
    show({ t: ["The TV is not reporting", "TV chưa báo"], k: "idle", html: '<div class="col center" style="height:100%;text-align:center">' +
      '<div class="h-md">The TV is off or not reporting</div><div class="lead" style="margin-top:16px">' +
      (when ? "Last report at " + when + " (Hanoi)." : "It has not reported yet: it needs the latest app installed.") + "</div></div>" });
  }

  // Free a video's decoder: a 2016 TV has few, and a paused video keeps one.
  function releaseMedia(root) {
    var vids = root.getElementsByTagName("video");
    for (var i = 0; i < vids.length; i++) {
      try { vids[i].pause(); vids[i].removeAttribute("src"); vids[i].load(); } catch (e) {}
    }
  }

  function showSetup() {
    $("section-title").innerHTML = '<div class="en">Setting up</div><div class="vi">Đang cài đặt</div>';
    $("scene-a").className = "scene on";
    $("scene-a").innerHTML = '<div class="col center" style="height:100%;text-align:center"><img src="assets/logo-gold.png" style="width:360px" alt="">' +
      '<div class="h-md" style="margin-top:40px">Connecting to Happy English Club…</div>' +
      '<div class="lead" style="margin-top:16px">If this stays, check the Wi-Fi and the display token in Admin › Reception.</div></div>';
  }

  // ------------------------------------------------------------ keep the TV awake
  // assets/keepawake.mp4 is 640x360 H.264 Main, 10 s, with a silent track. The
  // first one was 16x16: this TV never loaded it (readyState 0 for good, found
  // 30 Nov 2026), so nothing was keeping the screen awake.
  // Consumer webOS shows its screensaver after a few idle minutes and denies a
  // developer app the call that would refuse it. It does not start one while a
  // video plays, so a 2-second black clip loops invisibly in a corner. It
  // pauses while a real video plays (the TV may have one video decoder).
  // While a real video plays, the black clip lets go of its decoder entirely
  // (no src), not just pauses: on this TV a paused video keeps the one
  // decoder, and every class highlight stayed black behind it (found on the
  // TV 3 Dec 2026: with the clip paused no highlight got a picture; with its
  // src taken away they all played).
  // For the "now" report: is the black clip moving ("playing"), handed its
  // decoder to a real video ("video"), or stuck ("stopped")?
  function awakeState() {
    var k = $("keepawake");
    if (!k) return null;
    if (!k.getAttribute("src")) return "video";
    return !k.paused && !k.ended && k.readyState > 0 ? "playing" : "stopped";
  }
  var awakeWanted = true, awakeLastT = -1, awakeStuck = 0, awakeSrc = null;
  function keepAwake(on) {
    var k = $("keepawake");
    awakeWanted = on;
    if (!k) return;
    if (awakeSrc === null) awakeSrc = k.getAttribute("src") || "assets/keepawake.mp4";
    try {
      if (on) {
        if (!k.getAttribute("src")) { k.setAttribute("src", awakeSrc); k.load(); }
        var pr = k.play(); if (pr && pr["catch"]) pr["catch"](function () {});
      } else {
        k.pause(); k.removeAttribute("src"); k.load();
      }
    } catch (e) {}
  }
  // Watchdog (owner, 29 Nov 2026: the screensaver still came on). Every 15 s:
  // when no real video is playing, the black clip must be playing AND moving;
  // a clip that stopped, ended or froze is restarted, after two frozen checks
  // reloaded from its file. A real video scene that froze hands back to it.
  function awakeWatch() {
    var k = $("keepawake");
    if (!k) return;
    var el = $(front);
    // A real video owns the decoder; its scene moves on by itself if it stalls (30 s).
    if (el && el.getElementsByTagName("video").length) { awakeLastT = -1; awakeStuck = 0; return; }
    awakeWanted = true;
    try {
      if (k.ended || k.paused) { k.currentTime = 0; keepAwake(true); }
      if (k.currentTime === awakeLastT) {
        if (++awakeStuck >= 2) { awakeStuck = 0; k.load(); keepAwake(true); }
      } else awakeStuck = 0;
      awakeLastT = k.currentTime;
    } catch (e) {}
  }
  // A class's window opening mid-scene: cut over within 30 s, but never in
  // the middle of a video or an album.
  function focusWatch() {
    if (!feed || HOLD || !FOCUS || playing) return;
    if (FOCUS.focusKey(currentFocus(feed)) !== focusKeyNow) { clearTimeout(timer); next(); }
    else holApply(feed);
  }

  // ------------------------------------------------------------ start
  // For checking the loop from the inspector: the scene titles in order.
  window.__hecSceneTitles = function () { var o = []; for (var i = 0; i < scenes.length; i++) o.push(scenes[i].t[0]); return o; };
  window.addEventListener("resize", fit);
  fit();
  tick();
  setInterval(tick, 10 * 1000);
  setInterval(scrollTicker, 33);
  keepAwake(true);
  setInterval(awakeWatch, 15 * 1000);
  setInterval(focusWatch, 30 * 1000);
  if (traced()) {
    try {
      var began = RESTARTS.start(window.localStorage, Date.now(), CFG.build || "");
      restarts = began.list;
      // the TV has just restarted this page: music.js lets the first scenes settle before it decodes a song
      window.HEC_RESTARTED = began.fresh;
    } catch (e) { restarts = []; }
    // noted at once, so a page that dies before its first scene still counts (as "starting up")
    noteState(false);
    setInterval(function () { noteState(false); }, NOTE_MS);
  }
  refresh();
  setInterval(refresh, REFRESH_MS);
  // noted as planned first, so the fresh page never counts it as a restart
  setTimeout(function () { noteState(true); location.reload(); }, RELOAD_MS);
  // webOS: the Back key must not close the display.
  document.addEventListener("keydown", function (e) { if (e.keyCode === 461 || e.keyCode === 8) { e.preventDefault(); } }, false);
})();

/* HEC reception display: holiday context resolver & stage ambient engine.
 *
 * STRICT ES5 ONLY (LG 43UH610T webOS 3.0 / Chromium 38).
 * Reads holiday worlds registered on window.HEC_HOLIDAY_PACKS, resolves the
 * active Hanoi holiday (or ?holiday=<id>&phase=... / feed.settings.holiday_override),
 * builds the rich live student/parent ctx object, and runs a lightweight 50ms
 * transform+opacity particle loop on #fx-holiday (paused during CAPTURE or any
 * active <video> inside #scenes). Never creates <audio>, <video>, or <canvas>.
 */
(function (root) {
  "use strict";

  root.HEC_HOLIDAY_PACKS = root.HEC_HOLIDAY_PACKS || [];

  var doc = root.document || null;
  var TF = doc && doc.documentElement && ("webkitTransform" in doc.documentElement.style)
    ? "webkitTransform"
    : "transform";

  var MOTE_COUNT = 18;
  var DEMO_FALLBACK_STARS = [
    { name: "Nguy\u1ec5n Minh Anh", class_name: "Jupiter", photo: null, points: 980, said: 64, badge: "Class Champion" },
    { name: "Tr\u1ea7n Gia B\u1ea3o", class_name: "SKY 1", photo: null, points: 940, said: 51, badge: "Top Speaker" },
    { name: "L\u00ea Kh\u00e1nh Linh", class_name: "Mars", photo: null, points: 905, said: 47, badge: "Star Reader" },
    { name: "Ph\u1ea1m \u0110\u1ee9c Huy", class_name: "Venus", photo: null, points: 870, said: 38, badge: "Top Speaker" },
    { name: "Ho\u00e0ng Thu H\u00e0", class_name: "Neptune", photo: null, points: 850, said: 29, badge: "Star Reader" },
    { name: "V\u0169 Qu\u1ed1c Kh\u00e1nh", class_name: "Sun (IELTS)", photo: null, points: 820, said: 34, badge: "Class Champion" },
    { name: "\u0110\u1eb7ng B\u1ea3o Ng\u1ecdc", class_name: "Jupiter", photo: null, points: 790, said: 26, badge: "Star Reader" },
    { name: "B\u00f9i Tu\u1ea5n Ki\u1ec7t", class_name: "SKY 1", photo: null, points: 760, said: 24, badge: "Star Reader" }
  ];

  var FALLBACK_QUOTE = {
    name: "HEC Families \u00b7 Ph\u1ee5 huynh HEC",
    relation: "Hanoi family",
    message: "Children read real books, write with clear rubrics, and speak English with confidence every lesson.",
    rating: 5
  };

  /* ------------------------------------------------------------------
   * Safe ES5 HTML & Formatting Helpers (matches app.js when helpers omitted)
   * ------------------------------------------------------------------ */
  function defaultEsc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function defaultFmt(n) {
    return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function defaultInitials(name) {
    var p = String(name || "?")
      .replace(/\s*\([^)]*\)\s*/g, " ")
      .replace(/^\s+|\s+$/g, "")
      .split(/\s+/);
    var a = p[p.length - 1] || "?";
    return (p.length > 1 ? p[0].charAt(0) : "") + a.charAt(0);
  }

  function bgUrl(u) {
    return "url(" + String(u || "").replace(/["'()\\\s]/g, function (c) { return encodeURIComponent(c); }) + ")";
  }

  function defaultPhoto(person, size) {
    var sz = Math.max(24, parseInt(size, 10) || 96);
    var px = sz + "px";
    var inner = person && person.photo
      ? '<div class="pic" style="background-image:' + bgUrl(person.photo) + '"></div>'
      : "";
    return '<div class="ph" style="width:' + px + ";height:" + px + '"><div class="ini" style="font-size:' +
      Math.round(sz * 0.36) + 'px">' + defaultEsc(defaultInitials(person && person.name)) + "</div>" + inner + "</div>";
  }

  /* ------------------------------------------------------------------
   * Query & Pack Lookup
   * ------------------------------------------------------------------ */
  function getSearch() {
    return (root.location && root.location.search) ? String(root.location.search) : "";
  }

  function isCaptureMode() {
    return /[?&]capture=1\b/.test(getSearch());
  }

  function parseQuery() {
    var s = getSearch();
    var mh = /[?&]holiday=([a-z0-9_:-]+)/i.exec(s);
    var mp = /[?&]phase=(buildup|peak|return)\b/i.exec(s);
    var md = /[?&]hdate=(\d{4}-\d{2}-\d{2})\b/.exec(s);
    var mo = /[?&]ongtao=(1|true)\b/i.exec(s);
    var ma = /[?&]at=(\d{1,2}):(\d{2})\b/.exec(s);
    var hol = mh ? mh[1].toLowerCase() : "";
    var inlinePhase = "";
    if (hol.indexOf(":") > 0) {
      var parts = hol.split(":");
      hol = parts[0];
      if (/^(buildup|peak|return)$/.test(parts[1])) inlinePhase = parts[1];
    }
    return {
      holiday: hol,
      phase: mp ? mp[1].toLowerCase() : inlinePhase,
      hdate: md ? md[1] : "",
      ongTao: !!mo,
      atHour: ma ? parseInt(ma[1], 10) : null
    };
  }

  function listPacks() {
    return (root.HEC_HOLIDAY_PACKS || []).slice();
  }

  function findPack(id) {
    var list = root.HEC_HOLIDAY_PACKS || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === id) return list[i];
    }
    return null;
  }

  function calApi() {
    return root.HEC_HOLIDAY_CALENDAR || null;
  }

  function calendarForYear(y) {
    var cal = calApi();
    return cal ? cal.calendarForYear(y) : [];
  }

  function resolveDate(ymd) {
    var cal = calApi();
    return cal ? cal.resolveDate(ymd) : null;
  }

  /* ------------------------------------------------------------------
   * Feed Student, Parent Quote & Centre Figures Pickers
   * ------------------------------------------------------------------ */
  function hashStr(s) {
    var str = String(s || "");
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24);
    }
    return Math.abs(h >>> 0);
  }

  function pickStars(feed, count, focusClass) {
    var n = parseInt(count, 10);
    if (n === 0) return [];
    if (isNaN(n) || n < 0) n = 4;
    if (n > 12) n = 12;

    var f = feed || {};
    var byKey = {};
    var order = [];
    var i, j, item, key, rec, cb, list, clsName;

    function normKey(name) {
      return String(name || "").replace(/^\s+|\s+$/g, "").toLowerCase();
    }

    function upsert(person, cls, badge, isSpeaker) {
      if (!person || !person.name) return;
      var k = normKey(person.name);
      if (!k) return;
      var ex = byKey[k];
      if (!ex) {
        ex = {
          name: String(person.name),
          class_name: String(cls || person.class_name || "HEC"),
          photo: person.photo || null,
          points: typeof person.points === "number" ? person.points : 0,
          said: typeof person.said === "number" ? person.said : 0,
          badge: badge
        };
        byKey[k] = ex;
        order.push(ex);
      } else {
        if (!ex.photo && person.photo) ex.photo = person.photo;
        if ((!ex.class_name || ex.class_name === "HEC") && (cls || person.class_name)) {
          ex.class_name = String(cls || person.class_name);
        }
        if (typeof person.points === "number" && person.points > ex.points) ex.points = person.points;
        if (typeof person.said === "number" && person.said > ex.said) ex.said = person.said;
        if (isSpeaker && ex.badge === "Star Reader") ex.badge = badge;
      }
    }

    var champs = f.champions || [];
    for (i = 0; i < champs.length; i++) upsert(champs[i], champs[i] && champs[i].class_name, "Class Champion", false);

    var spk = f.top_speakers || [];
    for (i = 0; i < spk.length; i++) upsert(spk[i], spk[i] && spk[i].class_name, "Top Speaker", true);

    var lb = f.leaderboard || [];
    for (i = 0; i < lb.length; i++) {
      item = lb[i];
      if (item && (item.rank != null || (item.points || 0) > 0 || order.length < n)) {
        upsert(item, item.class_name, "Star Reader", false);
      }
    }

    var boards = f.class_boards || [];
    for (i = 0; i < boards.length; i++) {
      cb = boards[i];
      if (!cb) continue;
      clsName = cb.class_name || "HEC";
      list = cb.top || cb.everyone || [];
      for (j = 0; j < list.length; j++) {
        upsert(list[j], clsName, "Class Star", false);
      }
    }

    if (focusClass && focusClass.class_name && order.length > 1) {
      var target = focusClass.class_name;
      var inFocus = [];
      var rest = [];
      for (i = 0; i < order.length; i++) {
        if (order[i].class_name === target) inFocus.push(order[i]);
        else rest.push(order[i]);
      }
      order = inFocus.concat(rest);
    }

    for (i = 0; order.length < n && i < DEMO_FALLBACK_STARS.length; i++) {
      rec = DEMO_FALLBACK_STARS[i];
      key = normKey(rec.name);
      if (!byKey[key]) {
        byKey[key] = rec;
        order.push({
          name: rec.name,
          class_name: rec.class_name,
          photo: rec.photo,
          points: rec.points,
          said: rec.said,
          badge: rec.badge
        });
      }
    }

    return order.slice(0, n);
  }

  function pickQuote(feed, holidayId, ymd) {
    var f = feed || {};
    var fb = f.feedback || [];
    var valid = [];
    for (var i = 0; i < fb.length; i++) {
      if (fb[i] && fb[i].message) valid.push(fb[i]);
    }
    if (!valid.length) {
      return {
        name: FALLBACK_QUOTE.name,
        relation: FALLBACK_QUOTE.relation,
        message: FALLBACK_QUOTE.message,
        rating: FALLBACK_QUOTE.rating
      };
    }
    var idx = hashStr(String(holidayId || "") + ":" + String(ymd || "").slice(0, 7)) % valid.length;
    var q = valid[idx];
    return {
      name: String(q.name || "Ph\u1ee5 huynh HEC"),
      relation: String(q.relation || "parent"),
      message: String(q.message),
      rating: typeof q.rating === "number" && q.rating > 0 ? q.rating : 5
    };
  }

  function getCentreStats(feed, ymd) {
    var f = feed || {};
    var s = f.stats || {};
    var lbLen = (f.everyone || f.leaderboard || []).length;
    var cbLen = (f.class_boards || f.courses || []).length;
    var chLen = (f.champions || []).length;
    var spLen = (f.top_speakers || []).length;
    return {
      students: (typeof s.students === "number" && s.students > 0) ? s.students : (lbLen > 0 ? lbLen : 64),
      classes: (typeof s.classes === "number" && s.classes > 0) ? s.classes : (cbLen > 0 ? cbLen : 8),
      champions: chLen > 0 ? chLen : 6,
      topSpeakers: spLen > 0 ? spLen : 5,
      month: String(f.month || String(ymd || "2026-12").slice(0, 7)),
      pointsThisMonth: typeof s.points_this_month === "number" ? s.points_this_month : 12840,
      homeworkThisMonth: typeof s.homework_this_month === "number" ? s.homework_this_month : 312,
      maxClassSize: typeof s.max_class_size === "number" ? s.max_class_size : 12,
      reviewScore: String(s.review_score || "5.0"),
      reviewCount: typeof s.review_count === "number" ? s.review_count : 47
    };
  }

  /* ------------------------------------------------------------------
   * Core Context Resolver
   * ------------------------------------------------------------------ */
  function buildForcedMatch(cal, id, forcedPhase, ymd, forceOngTao) {
    var live = cal.resolveDate(ymd);
    if (live && live.matches) {
      for (var i = 0; i < live.matches.length; i++) {
        var m = live.matches[i];
        if (m.id === id && (!forcedPhase || m.phase === forcedPhase)) {
          if (forceOngTao && id === "tet") m.isOngTaoWeek = true;
          return m;
        }
      }
    }

    var entry = cal.entryForHoliday(id, ymd);
    if (!entry) {
      var lun = cal.lunarForYear(parseInt(ymd.slice(0, 4), 10));
      var ph0 = forcedPhase || "peak";
      return {
        id: id,
        tier: 2,
        nameEn: id,
        nameVi: id,
        phase: ph0,
        date: ymd,
        today: ymd,
        year: lun.year,
        holidayDate: ymd,
        startDate: ymd,
        endDate: ymd,
        daysToPeak: ph0 === "buildup" ? 3 : 0,
        dayOfSeason: 1,
        totalDays: 5,
        isOngTaoWeek: !!(id === "tet" && forceOngTao),
        lunarYearNameVi: lun.yearVi,
        lunarAnimalEn: lun.animalEn
      };
    }

    var inWindow = ymd >= entry.startDate && ymd <= entry.endDate;
    var naturalPhase = "peak";
    if (inWindow) {
      if (entry.buildupStart && ymd >= entry.buildupStart && ymd <= entry.buildupEnd) naturalPhase = "buildup";
      else if (entry.returnStart && ymd >= entry.returnStart && ymd <= entry.returnEnd) naturalPhase = "return";
      else naturalPhase = "peak";
    }

    var phase = forcedPhase || naturalPhase;
    var daysToPeak = 0;
    var dayOfSeason = 1;
    var isOngTao = false;

    if (phase === "buildup") {
      if (inWindow && naturalPhase === "buildup") {
        daysToPeak = Math.max(1, cal.diffDays(ymd, entry.holidayDate));
        dayOfSeason = Math.max(1, cal.diffDays(entry.startDate, ymd) + 1);
        isOngTao = !!(id === "tet" && entry.ongTaoDate && ymd >= entry.ongTaoDate);
      } else {
        var bSpan = entry.buildupStart ? Math.max(1, cal.diffDays(entry.buildupStart, entry.buildupEnd) + 1) : 3;
        daysToPeak = Math.min(3, bSpan);
        dayOfSeason = Math.max(1, bSpan - daysToPeak + 1);
        isOngTao = !!(id === "tet" && (forceOngTao || daysToPeak <= 6));
      }
      if (forceOngTao && id === "tet") isOngTao = true;
    } else if (phase === "return") {
      daysToPeak = 0;
      if (inWindow && naturalPhase === "return") {
        dayOfSeason = Math.max(1, cal.diffDays(entry.startDate, ymd) + 1);
      } else if (entry.returnStart) {
        dayOfSeason = Math.max(1, cal.diffDays(entry.startDate, entry.returnStart) + 1);
      } else {
        dayOfSeason = entry.totalDays;
      }
    } else {
      daysToPeak = 0;
      if (inWindow && naturalPhase === "peak") {
        dayOfSeason = Math.max(1, cal.diffDays(entry.startDate, ymd) + 1);
      } else {
        dayOfSeason = Math.max(1, cal.diffDays(entry.startDate, entry.holidayDate) + 1);
      }
    }

    return {
      id: entry.id,
      tier: entry.tier,
      nameEn: entry.nameEn,
      nameVi: entry.nameVi,
      phase: phase,
      date: ymd,
      today: ymd,
      year: entry.year,
      holidayDate: entry.holidayDate,
      startDate: entry.startDate,
      endDate: entry.endDate,
      buildupStart: entry.buildupStart,
      buildupEnd: entry.buildupEnd,
      peakStart: entry.peakStart,
      peakEnd: entry.peakEnd,
      returnStart: entry.returnStart,
      returnEnd: entry.returnEnd,
      daysToPeak: daysToPeak,
      dayOfSeason: dayOfSeason,
      totalDays: entry.totalDays,
      isOngTaoWeek: isOngTao,
      ongTaoDate: entry.ongTaoDate,
      lunarYearNameVi: entry.lunarYearNameVi,
      lunarAnimalEn: entry.lunarAnimalEn
    };
  }

  function resolve(feed, helpers, focusList) {
    var cal = calApi();
    if (!cal) return null;

    var q = parseQuery();
    if (q.holiday === "off" || q.holiday === "none" || q.holiday === "0" || q.holiday === "false") {
      return null;
    }

    var settings = (feed && feed.settings) ? feed.settings : null;
    if (settings && settings.sections && settings.sections.holidays === false) {
      return null;
    }

    var rawOverride = settings && settings.holiday_override ? String(settings.holiday_override).replace(/^\s+|\s+$/g, "").toLowerCase() : "";
    if (rawOverride === "off" || rawOverride === "none" || rawOverride === "false") {
      return null;
    }

    var nowInfo = cal.hanoiNow();
    var todayYmd = q.hdate || nowInfo.ymd;
    var hour = q.atHour != null && !isNaN(q.atHour) ? q.atHour : nowInfo.hour;
    var timeOfDay = hour >= 5 && hour < 12 ? "morning" : (hour >= 12 && hour < 17 ? "afternoon" : "evening");

    var forcedId = q.holiday;
    var forcedPhase = q.phase;
    if (!forcedId && rawOverride) {
      if (rawOverride.indexOf(":") > 0) {
        var sp = rawOverride.split(":");
        forcedId = sp[0];
        if (/^(buildup|peak|return)$/.test(sp[1])) forcedPhase = sp[1];
      } else {
        forcedId = rawOverride;
      }
    }

    var match = null;
    if (forcedId) {
      match = buildForcedMatch(cal, forcedId, forcedPhase, todayYmd, q.ongTao);
    } else {
      match = cal.resolveDate(todayYmd);
      if (match && forcedPhase) {
        match = buildForcedMatch(cal, match.id, forcedPhase, todayYmd, q.ongTao);
      }
    }
    if (!match) return null;

    var pack = findPack(match.id);
    if (!pack) return null;

    var h = helpers || {};
    var escFn = typeof h.esc === "function" ? h.esc : defaultEsc;
    var fmtFn = typeof h.fmt === "function" ? h.fmt : defaultFmt;
    var photoFn = typeof h.photo === "function" ? h.photo : defaultPhoto;
    var initialsFn = typeof h.initials === "function" ? h.initials : defaultInitials;

    var fc = (focusList && focusList.length && focusList[0]) ? focusList[0] : null;
    var focusMode = fc && (fc.mode === "arrive" || fc.mode === "leave") ? fc.mode : "";

    var fObj = feed || {};
    var matchId = match.id;
    var ctx = {
      id: match.id,
      tier: typeof pack.tier === "number" ? pack.tier : match.tier,
      nameEn: pack.nameEn || match.nameEn,
      nameVi: pack.nameVi || match.nameVi,
      phase: match.phase,
      daysToPeak: match.daysToPeak,
      dayOfSeason: match.dayOfSeason,
      totalDays: match.totalDays,
      isOngTaoWeek: !!match.isOngTaoWeek,
      year: match.year,
      lunarYearNameVi: match.lunarYearNameVi,
      lunarAnimalEn: match.lunarAnimalEn,
      holidayDate: match.holidayDate,
      startDate: match.startDate,
      endDate: match.endDate,
      today: todayYmd,
      hour: hour,
      timeOfDay: timeOfDay,
      focusMode: focusMode,
      focusClass: fc,
      feed: fObj,
      esc: escFn,
      fmt: fmtFn,
      photo: photoFn,
      initials: initialsFn,
      starsPick: function (n) { return pickStars(fObj, n, fc); },
      quotePick: function () { return pickQuote(fObj, matchId, todayYmd); },
      centreStats: function () { return getCentreStats(fObj, todayYmd); }
    };

    return { pack: pack, ctx: ctx };
  }

  /* ------------------------------------------------------------------
   * Scene, Class Ribbon & Ticker Builders
   * ------------------------------------------------------------------ */
  function scene(feed, helpers, focusList) {
    var res = resolve(feed, helpers, focusList);
    if (!res) return null;
    var pack = res.pack;
    var ctx = res.ctx;
    var title = typeof pack.sceneTitle === "function"
      ? pack.sceneTitle(ctx)
      : ["Seasonal Celebration \u00b7 " + ctx.nameEn, ctx.nameVi];
    if (!title || !title.length) {
      title = ["Seasonal Celebration \u00b7 " + ctx.nameEn, ctx.nameVi];
    } else if (title.length === 1) {
      title = [title[0], ctx.nameVi];
    }
    return {
      t: [String(title[0]), String(title[1])],
      html: function () {
        return typeof pack.sceneHtml === "function" ? pack.sceneHtml(ctx) : "";
      },
      secs: typeof pack.secs === "number" && pack.secs > 0 ? pack.secs : 1.35,
      k: "hol:" + ctx.id + ":" + ctx.phase
    };
  }

  function classBannerHtml(feed, c, helpers) {
    var cls = typeof c === "string"
      ? { class_name: c, mode: "arrive" }
      : (c || { class_name: "HEC", mode: "arrive" });
    var res = resolve(feed, helpers, [cls]);
    if (!res || typeof res.pack.classBannerHtml !== "function") return "";
    return res.pack.classBannerHtml(res.ctx, cls) || "";
  }

  function tickerBits(feed, helpers, focusList) {
    var res = resolve(feed, helpers, focusList);
    if (!res || typeof res.pack.tickerBits !== "function") return [];
    var bits = res.pack.tickerBits(res.ctx);
    return (bits && bits.length) ? bits : [];
  }

  /* ------------------------------------------------------------------
   * Stage Ambient Overlay (#fx-holiday + #hol-pill) & 50ms Loop
   * ------------------------------------------------------------------ */
  var fxBox = null;
  var tintEl = null;
  var decorEl = null;
  var motesBox = null;
  var pillEl = null;
  var motes = [];
  var activeSig = "";
  var activeStageCls = "";
  var currentMotion = "drift-down";
  var tickFrame = 0;
  var tickTimer = null;
  var isActive = false;

  function seedRand(s) {
    var x = Math.sin(s * 12.9898 + 78.233) * 43758.5453;
    return x - Math.floor(x);
  }

  function put(el, tf, op) {
    if (!el) return;
    if (el.__tf !== tf) {
      el.style[TF] = tf;
      el.__tf = tf;
    }
    var o = op >= 0.999 ? "" : (op <= 0 ? "0" : op.toFixed(3));
    if (el.__op !== o) {
      el.style.opacity = o;
      el.__op = o;
    }
  }

  function videoActive() {
    if (!doc) return false;
    var sc = doc.getElementById("scenes");
    if (!sc) return false;
    var vids = sc.getElementsByTagName("video");
    return !!(vids && vids.length > 0);
  }

  function ensureStageDom() {
    if (!doc) return false;
    var stage = doc.getElementById("stage");
    var bottom = doc.getElementById("bottom");
    var topBar = doc.getElementById("top");
    if (!stage || !bottom) return false;

    var existing = doc.getElementById("fx-holiday");
    if (!existing) {
      fxBox = doc.createElement("div");
      fxBox.id = "fx-holiday";
      fxBox.className = "hol-fx";

      tintEl = doc.createElement("div");
      tintEl.className = "hol-tint";
      fxBox.appendChild(tintEl);

      decorEl = doc.createElement("div");
      decorEl.className = "hol-decor";
      fxBox.appendChild(decorEl);

      motesBox = doc.createElement("div");
      motesBox.className = "hol-motes";
      fxBox.appendChild(motesBox);

      motes = [];
      for (var i = 0; i < MOTE_COUNT; i++) {
        var mel = doc.createElement("div");
        mel.className = "hol-mote" + (i % 5 === 0 ? " lg" : (i % 3 === 1 ? " sm" : ""));
        motesBox.appendChild(mel);
        motes.push({
          el: mel,
          x: 40 + seedRand(i * 11.7 + 1) * 1840,
          y: 30 + seedRand(i * 5.3 + 2) * 810,
          speed: 0.65 + seedRand(i * 7.9 + 3) * 0.95,
          sway: 18 + seedRand(i * 3.1 + 4) * 38,
          phase: seedRand(i * 13.3 + 5) * 720,
          rot: (seedRand(i * 4.7 + 6) - 0.5) * 28
        });
      }

      stage.insertBefore(fxBox, bottom);
    } else if (!fxBox) {
      fxBox = existing;
      tintEl = fxBox.querySelector(".hol-tint");
      decorEl = fxBox.querySelector(".hol-decor");
      motesBox = fxBox.querySelector(".hol-motes");
    }

    if (topBar) {
      pillEl = doc.getElementById("hol-pill");
      if (!pillEl) {
        pillEl = doc.createElement("div");
        pillEl.id = "hol-pill";
        topBar.appendChild(pillEl);
      }
    }
    return true;
  }

  function removeClassToken(el, token) {
    if (!el || !token || !el.className) return;
    var parts = el.className.split(/\s+/);
    var out = [];
    for (var i = 0; i < parts.length; i++) {
      if (parts[i] && parts[i] !== token) out.push(parts[i]);
    }
    el.className = out.join(" ");
  }

  function addClassToken(el, token) {
    if (!el || !token) return;
    var cur = " " + (el.className || "") + " ";
    if (cur.indexOf(" " + token + " ") === -1) {
      el.className = el.className ? (el.className + " " + token) : token;
    }
  }

  function stopTimer() {
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  }

  function clearStage() {
    isActive = false;
    activeSig = "";
    stopTimer();
    if (!doc) return;
    var stage = doc.getElementById("stage");
    var topBar = doc.getElementById("top");
    var box = fxBox || doc.getElementById("fx-holiday");
    var pill = pillEl || doc.getElementById("hol-pill");
    if (box) box.style.display = "none";
    if (pill) pill.style.display = "none";
    if (topBar) removeClassToken(topBar, "hol-top-on");
    if (stage) {
      removeClassToken(stage, "hol-active");
      if (activeStageCls) removeClassToken(stage, activeStageCls);
    }
    activeStageCls = "";
  }

  function defaultMoteSvg(i) {
    var col = i % 2 === 0 ? "#e2c078" : "#f7f1e3";
    return '<svg viewBox="0 0 24 24" width="24" height="24">' +
      '<path d="M12 2 L14.5 9.5 L22 12 L14.5 14.5 L12 22 L9.5 14.5 L2 12 L9.5 9.5 Z" fill="' + col + '" opacity="0.78"/>' +
      "</svg>";
  }

  function stepMotes() {
    if (!isActive || !fxBox || !motes.length) return;
    if (videoActive()) return;

    tickFrame++;
    var f = tickFrame;
    var m = currentMotion;
    var i, p, x, y, op, ang, sc;

    for (i = 0; i < motes.length; i++) {
      p = motes[i];
      if (m === "float-up") {
        y = 880 - ((f * 1.35 * p.speed + p.phase) % 920);
        x = p.x + Math.sin((f + p.phase) * 0.026) * (p.sway * 0.65);
        op = y < 60 ? Math.max(0, y / 60) * 0.68 : (y > 800 ? Math.max(0, (880 - y) / 80) * 0.68 : 0.68);
        put(p.el, "translate3d(" + Math.round(x) + "px," + Math.round(y) + "px,0)", op);
      } else if (m === "lantern-rise") {
        y = 900 - ((f * 1.05 * p.speed + p.phase) % 950);
        x = p.x + Math.sin((f + p.phase) * 0.018) * (p.sway * 0.8);
        ang = Math.sin((f + p.phase) * 0.022) * 5;
        op = y < 70 ? Math.max(0, y / 70) * 0.76 : (y > 810 ? Math.max(0, (900 - y) / 90) * 0.76 : 0.76);
        put(p.el, "translate3d(" + Math.round(x) + "px," + Math.round(y) + "px,0) rotate(" + Math.round(ang * 10) / 10 + "deg)", op);
      } else if (m === "petal-breeze") {
        y = ((f * 1.55 * p.speed + p.phase) % 920) - 25;
        x = (p.x + f * 1.15 * p.speed + Math.sin((f + p.phase) * 0.032) * p.sway) % 1940;
        if (x < -30) x += 1940;
        ang = p.rot + Math.sin((f + p.phase) * 0.04) * 24;
        op = y < 40 ? Math.max(0, y / 40) * 0.72 : (y > 815 ? Math.max(0, (885 - y) / 70) * 0.72 : 0.72);
        put(p.el, "translate3d(" + Math.round(x) + "px," + Math.round(y) + "px,0) rotate(" + Math.round(ang) + "deg)", op);
      } else if (m === "sway") {
        x = p.x + Math.sin((f + p.phase) * 0.024) * (p.sway * 0.75);
        y = p.y + Math.cos((f + p.phase) * 0.019) * 16;
        ang = Math.sin((f + p.phase) * 0.024) * 9;
        op = 0.42 + 0.28 * (0.5 + 0.5 * Math.sin((f + p.phase) * 0.03));
        put(p.el, "translate3d(" + Math.round(x) + "px," + Math.round(y) + "px,0) rotate(" + Math.round(ang * 10) / 10 + "deg)", op);
      } else if (m === "twinkle") {
        var wave = 0.5 + 0.5 * Math.sin((f + p.phase) * 0.055);
        sc = 0.78 + 0.32 * wave;
        op = 0.16 + 0.66 * wave;
        put(p.el, "translate3d(" + Math.round(p.x) + "px," + Math.round(p.y) + "px,0) scale(" + (Math.round(sc * 100) / 100) + ")", op);
      } else {
        /* Default: "drift-down" */
        y = ((f * 1.45 * p.speed + p.phase) % 920) - 25;
        x = p.x + Math.sin((f + p.phase) * 0.028) * p.sway;
        op = y < 45 ? Math.max(0, y / 45) * 0.72 : (y > 815 ? Math.max(0, (885 - y) / 70) * 0.72 : 0.72);
        put(p.el, "translate3d(" + Math.round(x) + "px," + Math.round(y) + "px,0)", op);
      }
    }
  }

  function applyStage(feed, helpers, focusList) {
    if (arguments.length >= 1 && feed === null) {
      clearStage();
      return null;
    }
    var res = resolve(feed, helpers, focusList);
    if (!res) {
      clearStage();
      return null;
    }
    if (!ensureStageDom()) return res;

    var pack = res.pack;
    var ctx = res.ctx;
    var amb = typeof pack.ambient === "function" ? (pack.ambient(ctx) || {}) : {};
    var stageCls = amb.stageClass ? String(amb.stageClass) : ("hol-stage-" + ctx.id);
    var motion = amb.motion && /^(drift-down|float-up|sway|twinkle|lantern-rise|petal-breeze)$/.test(amb.motion)
      ? amb.motion
      : "drift-down";
    var sig = ctx.id + ":" + ctx.phase + ":" + (ctx.isOngTaoWeek ? "ot" : "std");

    var stage = doc.getElementById("stage");
    var topBar = doc.getElementById("top");

    if (stage) {
      if (activeStageCls && activeStageCls !== stageCls) removeClassToken(stage, activeStageCls);
      addClassToken(stage, "hol-active");
      addClassToken(stage, stageCls);
      activeStageCls = stageCls;
    }

    currentMotion = motion;
    isActive = true;
    fxBox.style.display = "";

    if (sig !== activeSig) {
      activeSig = sig;
      fxBox.className = "hol-fx " + stageCls + " hol-motion-" + motion + " hol-phase-" + ctx.phase;

      if (tintEl) {
        tintEl.style.backgroundImage = amb.tintCss ? String(amb.tintCss) : "";
      }
      if (decorEl) {
        var dh = typeof amb.decorHtml === "function" ? amb.decorHtml(ctx) : (amb.decorHtml || "");
        decorEl.innerHTML = dh;
      }

      for (var i = 0; i < motes.length; i++) {
        var svgHtml = "";
        if (typeof amb.particleSvg === "function") {
          svgHtml = amb.particleSvg(i, ctx) || "";
        } else if (amb.particleSvg instanceof Array && amb.particleSvg.length) {
          svgHtml = String(amb.particleSvg[i % amb.particleSvg.length] || "");
        } else if (typeof amb.particleSvg === "string" && amb.particleSvg) {
          svgHtml = amb.particleSvg;
        } else {
          svgHtml = defaultMoteSvg(i);
        }
        motes[i].el.innerHTML = svgHtml;
      }
      tickFrame = 12;
      stepMotes();
    }

    if (pillEl) {
      var ph = typeof pack.pillHtml === "function"
        ? pack.pillHtml(ctx)
        : ("<b>" + ctx.esc(ctx.nameVi) + "</b> \u00b7 " + ctx.esc(ctx.nameEn));
      if (ph) {
        pillEl.innerHTML = ph;
        pillEl.style.display = "";
        if (topBar) addClassToken(topBar, "hol-top-on");
      } else {
        pillEl.style.display = "none";
        if (topBar) removeClassToken(topBar, "hol-top-on");
      }
    }

    if (isCaptureMode()) {
      stopTimer();
    } else if (!tickTimer) {
      tickTimer = setInterval(stepMotes, 50);
    }

    return res;
  }

  root.HECHolidays = {
    resolve: resolve,
    scene: scene,
    classBannerHtml: classBannerHtml,
    tickerBits: tickerBits,
    applyStage: applyStage,
    clearStage: clearStage,
    listPacks: listPacks,
    calendarForYear: calendarForYear,
    resolveDate: resolveDate
  };
})(typeof window !== "undefined" ? window : this);

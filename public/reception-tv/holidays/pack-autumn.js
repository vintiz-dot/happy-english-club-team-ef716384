/* HEC Reception TV — Hanoi Autumn & Mid-Autumn Holiday Worlds (ES5 ONLY, Chromium 38 / webOS 3.0).
 * Registers 4 bespoke Hanoi autumn celebrations onto window.HEC_HOLIDAY_PACKS:
 *   1. "vn_national_day" — Vietnam National Day (Quoc khanh 2/9, Tier 2)
 *   2. "khai_giang"      — National School Opening / Back to School (Ngay Khai Giang 5/9, Tier 2)
 *   3. "mid_autumn"      — Mid-Autumn Lantern Festival (Tet Trung Thu 15/8 AL, Tier 1 Flagship)
 *   4. "vn_womens_day"   — Vietnamese Women's Day (Ngay Phu nu Viet Nam 20/10, Tier 2)
 */
(function (w) {
  "use strict";

  var packs = w.HEC_HOLIDAY_PACKS = w.HEC_HOLIDAY_PACKS || [];

  // ---------------------------------------------------------------------------
  // Safe ES5 helpers wrapping ctx methods
  // ---------------------------------------------------------------------------
  function esc(ctx, s) {
    if (ctx && ctx.esc) return ctx.esc(s);
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fmt(ctx, n) {
    if (ctx && ctx.fmt) return ctx.fmt(n);
    return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function initialsOf(ctx, name) {
    if (ctx && ctx.initials) return ctx.initials(name);
    var p = String(name || "?").replace(/\s*\([^)]*\)\s*/g, " ").replace(/^\s+|\s+$/g, "").split(/\s+/);
    var a = p[p.length - 1] || "?";
    return (p.length > 1 ? p[0].charAt(0) : "") + a.charAt(0);
  }

  function photo(ctx, person, size) {
    if (ctx && ctx.photo) return ctx.photo(person, size);
    var px = size + "px";
    return '<div class="ph" style="width:' + px + ";height:" + px + '"><div class="ini" style="font-size:' +
      Math.round(size * 0.36) + 'px">' + esc(ctx, initialsOf(ctx, person && person.name)) + "</div></div>";
  }

  var FALLBACK_STARS = [
    { name: "Nguyễn Minh Anh", class_name: "Jupiter", points: 980, badge: "ELA Star" },
    { name: "Trần Gia Bảo", class_name: "SKY 1", points: 940, badge: "Top Speaker" },
    { name: "Lê Khánh Linh", class_name: "Mars", points: 905, badge: "ELA Star" },
    { name: "Hoàng Thu Hà", class_name: "Neptune", points: 850, badge: "Reader" },
    { name: "Đặng Bảo Ngọc", class_name: "Jupiter", points: 790, badge: "Speaker" },
    { name: "Đỗ Mai Chi", class_name: "Mars", points: 745, badge: "Writer" }
  ];

  function pickStars(ctx, n) {
    var list = (ctx && ctx.starsPick) ? (ctx.starsPick(n) || []) : [];
    var out = [], seen = {}, i, item;
    for (i = 0; i < list.length && out.length < n; i++) {
      item = list[i];
      if (item && item.name && !seen[item.name]) {
        seen[item.name] = 1;
        out.push(item);
      }
    }
    for (i = 0; out.length < n && i < FALLBACK_STARS.length; i++) {
      item = FALLBACK_STARS[i];
      if (!seen[item.name]) {
        seen[item.name] = 1;
        out.push(item);
      }
    }
    return out;
  }

  var FEMALE_TOKEN_RE = /\b(Thị|Ngọc|Linh|Anh|Hà|Chi|Mai|Lan|Uyên|Thảo|Dung|Yến|Vy|Hương|Trang|Phương|Quỳnh|Châu|Ngân|Nhi|My|Khuê|Hân|Diệp|Giang|Vân|Trâm|Thư)\b/i;

  function pickFemaleFirstStars(ctx, n) {
    var pool = (ctx && ctx.starsPick) ? (ctx.starsPick(14) || []) : [];
    var out = [], seen = {}, i, item;
    for (i = 0; i < pool.length && out.length < n; i++) {
      item = pool[i];
      if (item && item.name && !seen[item.name] && FEMALE_TOKEN_RE.test(item.name)) {
        seen[item.name] = 1;
        out.push(item);
      }
    }
    for (i = 0; i < pool.length && out.length < n; i++) {
      item = pool[i];
      if (item && item.name && !seen[item.name]) {
        seen[item.name] = 1;
        out.push(item);
      }
    }
    for (i = 0; out.length < n && i < FALLBACK_STARS.length; i++) {
      item = FALLBACK_STARS[i];
      if (!seen[item.name] && (FEMALE_TOKEN_RE.test(item.name) || i >= 2)) {
        seen[item.name] = 1;
        out.push(item);
      }
    }
    while (out.length < n) {
      out.push(FALLBACK_STARS[out.length % FALLBACK_STARS.length]);
    }
    return out;
  }

  function pickQuote(ctx) {
    var q = (ctx && ctx.quotePick) ? ctx.quotePick() : null;
    var msg = q && (q.message || q.quote || q.text || "");
    if (msg) {
      return {
        name: q.name || "Phụ huynh HEC",
        relation: q.relation || "Phụ huynh tại Đống Đa, Hà Nội",
        message: msg
      };
    }
    return {
      name: "Phụ huynh học sinh HEC",
      relation: "Gia đình tại Đống Đa, Hà Nội",
      message: "Mỗi tuần thấy con hào hứng kể lại bài đọc và mạnh dạn nói tiếng Anh cả câu trên đường về, gia đình thực sự ấm lòng."
    };
  }

  function getStats(ctx) {
    var s = (ctx && ctx.centreStats) ? (ctx.centreStats() || {}) : {};
    var fs = (ctx && ctx.feed && ctx.feed.stats) ? ctx.feed.stats : {};
    return {
      students: s.students || fs.students || 64,
      classes: s.classes || fs.classes || 8,
      maxClass: fs.max_class_size || 12
    };
  }

  function starTag(ctx, s, fallbackVi) {
    var cls = s && s.class_name ? ("Lớp " + esc(ctx, s.class_name)) : "HEC Hanoi";
    if (s && s.points > 0) return cls + " · ★ " + esc(ctx, fmt(ctx, s.points));
    if (s && s.said > 0) return cls + " · " + esc(ctx, fmt(ctx, s.said)) + " câu nói";
    if (s && s.badge) return cls + " · " + esc(ctx, s.badge);
    return cls + (fallbackVi ? (" · " + esc(ctx, fallbackVi)) : "");
  }

  // ===========================================================================
  // 1. VIETNAM NATIONAL DAY (Quoc khanh 2/9) — Tier 2 (Aug 28 - Sep 2)
  // ===========================================================================
  function natDayColonnadeSvg() {
    var cols = "", i, x;
    for (i = 0; i < 5; i++) {
      x = 84 + i * 114;
      cols +=
        '<rect x="' + (x - 8) + '" y="168" width="46" height="10" rx="3" fill="#f7dba0"/>' +
        '<rect x="' + (x - 4) + '" y="178" width="38" height="8" rx="2" fill="#d9ab62"/>' +
        '<rect x="' + x + '" y="186" width="30" height="196" fill="url(#nd29-pillar)"/>' +
        '<line x1="' + (x + 8) + '" y1="190" x2="' + (x + 8) + '" y2="378" stroke="rgba(120,68,24,0.34)" stroke-width="2"/>' +
        '<line x1="' + (x + 15) + '" y1="190" x2="' + (x + 15) + '" y2="378" stroke="rgba(120,68,24,0.34)" stroke-width="2"/>' +
        '<line x1="' + (x + 22) + '" y1="190" x2="' + (x + 22) + '" y2="378" stroke="rgba(120,68,24,0.34)" stroke-width="2"/>' +
        '<rect x="' + (x - 7) + '" y="382" width="44" height="12" rx="2" fill="#e5be79"/>';
    }
    return '<svg viewBox="0 0 644 452" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
        '<linearGradient id="nd29-sky" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0%" stop-color="#9e1b22"/>' +
          '<stop offset="52%" stop-color="#6e1119"/>' +
          '<stop offset="100%" stop-color="#19284c"/>' +
        '</linearGradient>' +
        '<linearGradient id="nd29-ray" x1="0" y1="0" x2="0.8" y2="1">' +
          '<stop offset="0%" stop-color="#ffe79e" stop-opacity="0.45"/>' +
          '<stop offset="100%" stop-color="#ffe79e" stop-opacity="0"/>' +
        '</linearGradient>' +
        '<linearGradient id="nd29-pillar" x1="0" y1="0" x2="1" y2="0">' +
          '<stop offset="0%" stop-color="#f9e6bc"/>' +
          '<stop offset="55%" stop-color="#e4bb72"/>' +
          '<stop offset="100%" stop-color="#b9873d"/>' +
        '</linearGradient>' +
        '<linearGradient id="nd29-gold" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="#fff3be"/>' +
          '<stop offset="52%" stop-color="#ffd25a"/>' +
          '<stop offset="100%" stop-color="#d69524"/>' +
        '</linearGradient>' +
      '</defs>' +
      '<rect x="0" y="0" width="644" height="452" fill="url(#nd29-sky)"/>' +
      /* Diagonal Hanoi late-August golden morning sunbeams */
      '<polygon points="0,0 210,0 470,452 160,452" fill="url(#nd29-ray)"/>' +
      '<polygon points="180,0 350,0 620,452 410,452" fill="url(#nd29-ray)" opacity="0.65"/>' +
      /* Luminous aura behind colonnade & star */
      '<circle cx="322" cy="196" r="168" fill="#ffd978" opacity="0.11"/>' +
      '<circle cx="322" cy="196" r="118" fill="#ffe7a4" opacity="0.14"/>' +
      /* Classical Ba Dinh architectural pediment & entablature */
      '<polygon points="52,146 322,74 592,146" fill="#d9ab62" stroke="#fff0c4" stroke-width="2"/>' +
      '<polygon points="84,140 322,86 560,140" fill="#8c161e"/>' +
      '<rect x="56" y="146" width="532" height="22" rx="3" fill="#f3d28e"/>' +
      '<rect x="66" y="152" width="512" height="10" fill="#c79548"/>' +
      /* Crimson silk ceremonial backdrop drape between columns */
      '<rect x="98" y="186" width="448" height="196" fill="#7c1118" opacity="0.72"/>' +
      '<path d="M108 186 Q215 224 322 186 Q429 224 536 186" fill="none" stroke="#ffd875" stroke-width="2.5" opacity="0.75"/>' +
      cols +
      /* Stepped sandstone terrace plinth */
      '<rect x="52" y="394" width="540" height="16" rx="3" fill="#f0cf8c"/>' +
      '<rect x="34" y="410" width="576" height="18" rx="3" fill="#cfa058"/>' +
      '<rect x="18" y="428" width="608" height="24" fill="#9c7032"/>' +
      /* Hanging ceremonial crimson & gold banner in central bay */
      '<path d="M242 156 H402 V332 L322 368 L242 332 Z" fill="#b81722" stroke="#ffe194" stroke-width="3"/>' +
      '<path d="M252 166 H392 V325 L322 356 L252 325 Z" fill="none" stroke="#ffd66b" stroke-width="1.4" stroke-dasharray="5,4"/>' +
      /* Monumental faceted 5-pointed Vietnamese Golden Star */
      '<polygon points="322,188 339,240 394,240 349,272 366,324 322,292 278,324 295,272 250,240 305,240" fill="url(#nd29-gold)" stroke="#fff6d4" stroke-width="2"/>' +
      '<polygon points="322,188 339,240 322,262" fill="#fff8dc" opacity="0.55"/>' +
      '<polygon points="394,240 349,272 322,262" fill="#e09f28" opacity="0.5"/>' +
      '<polygon points="250,240 305,240 322,262" fill="#fff5cc" opacity="0.42"/>' +
      /* Lotus spire finials & drifting Hanoi autumn la bang leaves */
      '<path d="M322 46 C331 58 334 68 322 76 C310 68 313 58 322 46 Z" fill="#ffe294"/>' +
      '<path d="M44 92 C64 82 82 94 74 112 C58 118 42 108 44 92 Z" fill="#e59a38" opacity="0.88"/>' +
      '<path d="M46 94 L71 109" stroke="#fff0c2" stroke-width="1.3"/>' +
      '<path d="M568 78 C588 70 604 84 594 100 C578 106 564 94 568 78 Z" fill="#d96b2b" opacity="0.88"/>' +
      '<path d="M570 80 L592 98" stroke="#ffe6a8" stroke-width="1.3"/>' +
      '<path d="M582 346 C600 338 614 350 605 364 C590 368 578 358 582 346 Z" fill="#efb64c" opacity="0.85"/>' +
    '</svg>';
  }

  function natDayMiniStarSvg(sz) {
    var s = sz || 18;
    return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" style="vertical-align:-3px;margin-right:7px">' +
      '<rect x="1" y="3" width="22" height="18" rx="4" fill="#c41924" stroke="#ffd875" stroke-width="1.5"/>' +
      '<polygon points="12,5.5 13.9,10.2 19,10.2 14.9,13.2 16.4,18 12,15 7.6,18 9.1,13.2 5,10.2 10.1,10.2" fill="#ffd875"/>' +
    '</svg>';
  }

  packs.push({
    id: "vn_national_day",
    tier: 2,
    nameEn: "Vietnam National Day",
    nameVi: "Quốc khánh 2/9",
    secs: 1.4,

    sceneTitle: function (ctx) {
      if (ctx && ctx.phase === "peak") {
        return ["Independence Day · Sep 2", "Chào Mừng Quốc Khánh 2/9"];
      }
      return ["Vietnam National Day · Sep 2", "Mùa Thu Độc Lập · Quốc Khánh 2/9"];
    },

    pillHtml: function (ctx) {
      var d = ctx && ctx.phase === "buildup" && ctx.daysToPeak > 0 ? " · " + ctx.daysToPeak + "d" : "";
      return natDayMiniStarSvg(18) + "<b>Quốc khánh 2/9</b>" + esc(ctx, d);
    },

    ambient: function () {
      return {
        stageClass: "hol-stage-natday29",
        tintCss: "radial-gradient(ellipse at 18% 10%, rgba(255,214,112,0.22) 0%, rgba(186,28,36,0.16) 42%, rgba(11,27,58,0) 74%)",
        decorHtml:
          '<svg viewBox="0 0 1920 880" width="1920" height="880">' +
            '<path d="M16 40 V14 H140" fill="none" stroke="#ffd875" stroke-width="2" opacity="0.55"/>' +
            '<polygon points="32,20 35,28 44,28 37,33 39,41 32,36 25,41 27,33 20,28 29,28" fill="#ffd875" opacity="0.72"/>' +
            '<path d="M1904 40 V14 H1780" fill="none" stroke="#ffd875" stroke-width="2" opacity="0.55"/>' +
            '<polygon points="1888,20 1891,28 1900,28 1893,33 1895,41 1888,36 1881,41 1883,33 1876,28 1885,28" fill="#ffd875" opacity="0.72"/>' +
            '<path d="M16 844 V868 H120 M1904 844 V868 H1800" fill="none" stroke="#ffd875" stroke-width="1.6" opacity="0.4"/>' +
          '</svg>',
        particleSvg: function (i) {
          if (i % 2 === 0) {
            return '<svg viewBox="0 0 24 24" width="18" height="18">' +
              '<polygon points="12,2 14.9,8.8 22,9.2 16.5,14 18.2,21 12,17.2 5.8,21 7.5,14 2,9.2 9.1,8.8" fill="#ffd978" opacity="0.85"/>' +
            '</svg>';
          }
          return '<svg viewBox="0 0 26 20" width="20" height="16">' +
            '<path d="M2 12 C7 3 18 3 24 10 C19 18 8 18 2 12 Z" fill="#e58934" opacity="0.82"/>' +
            '<path d="M4 12 L21 10" stroke="#ffe7a6" stroke-width="1.2"/>' +
          '</svg>';
        },
        motion: "drift-down"
      };
    },

    classBannerHtml: function (ctx, c) {
      var cls = esc(ctx, (c && c.class_name) || "HEC");
      var arrive = !c || c.mode === "arrive";
      var msg = arrive
        ? "Chào đón lớp <b>" + cls + "</b> trong nắng thu tháng Tám — chúc các con một buổi học thật hứng khởi trước kỳ nghỉ lễ 2/9!"
        : "Tạm biệt lớp <b>" + cls + "</b> — chúc các con và gia đình kỳ nghỉ Quốc khánh 2/9 bình an, sum vầy!";
      return '<div class="hol-class-ribbon hol-natday29-ribbon rise d1">' +
        '<span class="hol-natday29-ribbon-ico">' + natDayMiniStarSvg(24) + "</span>" +
        "<span>" + msg + "</span></div>";
    },

    tickerBits: function (ctx) {
      if (ctx && ctx.phase === "peak") {
        return [
          "<b>QUỐC KHÁNH 2/9</b> Chúc các gia đình HEC ngày Tết Độc Lập ngập tràn niềm vui và tự hào dưới nắng thu Hà Nội",
          "<b>PROUD ROOTS · GLOBAL VOICES</b> Tự hào tiếng Việt, vững vàng tiếng Anh chuẩn ELA Mỹ tại Đống Đa, Hà Nội"
        ];
      }
      return [
        "<b>CHÀO ĐÓN QUỐC KHÁNH 2/9</b> Kính chúc ba mẹ và các con kỳ nghỉ lễ bình an, ấm áp bên gia đình",
        "<b>MÙA THU HÀ NỘI TẠI HEC</b> Mỗi buổi học là một bước trưởng thành trong đọc hiểu, viết và thuyết trình tiếng Anh"
      ];
    },

    sceneHtml: function (ctx) {
      var isPeak = ctx && ctx.phase === "peak";
      var days = (ctx && ctx.daysToPeak > 0) ? ctx.daysToPeak : 0;
      var stars = pickStars(ctx, 4);
      var stats = getStats(ctx);

      var countdownHtml = (!isPeak && days > 0)
        ? '<span class="hol-natday29-countdown">CÒN ' + esc(ctx, days) + " NGÀY · " + esc(ctx, days) + (days === 1 ? " DAY" : " DAYS") + "</span>"
        : '<span class="hol-natday29-countdown">2/9 · TẾT ĐỘC LẬP</span>';

      var headlineHtml = isPeak
        ? 'Tự hào cội nguồn Việt, vững tiếng nói <span class="gold">vươn xa</span>'
        : 'Nắng thu Ba Đình rực rỡ, đón <span class="gold">Tết Độc Lập</span> bình an';

      var leadText = isPeak
        ? "Happy Vietnam National Day — deep Vietnamese pride gives every HEC reader the confidence to speak to the wide world."
        : "Golden late-August Hanoi sunlight — celebrating proud roots and brave English voices as families prepare for the National Day break.";

      var blessPill = isPeak ? "Mừng Tết Độc Lập 2/9 · Independence Day" : "Lời chúc trước kỳ nghỉ lễ · Holiday Break Wish";
      var blessVi = isPeak
        ? "Kính chúc mọi gia đình HEC một ngày Quốc khánh 2/9 sum vầy, ngập tràn niềm tự hào và tiếng cười bên mâm cơm thu Hà Nội."
        : "Trước thềm kỳ nghỉ lễ 2/9, thầy cô HEC kính chúc ba mẹ và các con những ngày nghỉ thảnh thơi, bình an trên mọi nẻo đường.";
      var blessEn = isPeak
        ? "Wishing every HEC family a joyful, sun-filled National Day together in Hanoi."
        : "Thank you for a wonderful week of reading and speaking — enjoy a restful National Day holiday break with your loved ones.";

      var medalsHtml = "", i, st;
      for (i = 0; i < stars.length; i++) {
        st = stars[i];
        medalsHtml +=
          '<div class="hol-natday29-medal' + (i === stars.length - 1 ? " hol-natday29-medal-last" : "") + '" data-fx="pop" data-at="' + (12 + i * 6) + '">' +
            '<div class="hol-natday29-avatar-wrap">' + photo(ctx, st, 64) + '<div class="hol-natday29-star-pin">★</div></div>' +
            '<div class="hol-natday29-st-name">' + esc(ctx, st.name) + "</div>" +
            '<div class="hol-natday29-st-cls">' + starTag(ctx, st, "Đại sứ nhỏ") + "</div>" +
          "</div>";
      }

      return '<div class="hol-natday29">' +
        '<div class="hol-natday29-frieze">' +
          '<div class="hol-natday29-frieze-tag">2 · IX · QUỐC KHÁNH VIỆT NAM</div>' +
          '<div class="hol-natday29-frieze-orn">★ MÙA THU HÀ NỘI · HANOI AUTUMN COLONNADE ★</div>' +
          '<div class="hol-natday29-frieze-tag">HAPPY ENGLISH CLUB · ĐỐNG ĐA</div>' +
        "</div>" +
        '<div class="hol-natday29-body">' +
          '<div class="hol-natday29-colonnade">' +
            '<div class="hol-natday29-art" data-fx="pop" data-at="4">' + natDayColonnadeSvg() + "</div>" +
            '<div class="hol-natday29-blessing" data-fx="slide sheen" data-at="14">' +
              '<div class="hol-natday29-pill">' + esc(ctx, blessPill) + "</div>" +
              '<div class="hol-natday29-bless-vi">' + esc(ctx, blessVi) + "</div>" +
              '<div class="hol-natday29-bless-en">' + esc(ctx, blessEn) + "</div>" +
            "</div>" +
          "</div>" +
          '<div class="hol-natday29-ledger">' +
            '<div class="hol-natday29-head">' +
              '<div class="hol-natday29-eyebrow rise">' +
                '<span>VIETNAM NATIONAL DAY · TẾT ĐỘC LẬP</span>' + countdownHtml +
              "</div>" +
              '<div class="hol-natday29-title" data-fx="words" data-at="4">' + headlineHtml + "</div>" +
              '<div class="hol-natday29-lead rise d2">' + esc(ctx, leadText) + "</div>" +
            "</div>" +
            '<div class="hol-natday29-ambassadors rise d2">' +
              '<div class="hol-natday29-amb-hdr">' +
                "<span>★ Gương mặt tự tin mùa thu độc lập</span>" +
                "<span>Young Voices of Hanoi</span>" +
              "</div>" +
              '<div class="hol-natday29-amb-row">' + medalsHtml + "</div>" +
            "</div>" +
            '<div class="hol-natday29-footer">' +
              '<div class="hol-natday29-stats" data-fx="slide" data-at="18">' +
                '<div class="hol-natday29-stat-col">' +
                  '<div class="hol-natday29-stat-num" data-fx="count" data-at="22">' + esc(ctx, fmt(ctx, stats.students)) + "</div>" +
                  '<div class="hol-natday29-stat-lbl">Học sinh đang đọc<span class="hol-natday29-stat-sub">Active ELA readers</span></div>' +
                "</div>" +
                '<div class="hol-natday29-stat-col">' +
                  '<div class="hol-natday29-stat-num" data-fx="count" data-at="26">' + esc(ctx, fmt(ctx, stats.classes)) + "</div>" +
                  '<div class="hol-natday29-stat-lbl">Lớp nhỏ tại Đống Đa<span class="hol-natday29-stat-sub">Small classes (≤' + esc(ctx, stats.maxClass) + ")</span></div>" +
                "</div>" +
              "</div>" +
              '<div class="hol-natday29-spark" data-fx="slide nudge" data-at="22">' +
                '<div class="hol-natday29-spark-kicker">Câu chuyện trên đường về · Tonight\'s Ride-Home Spark</div>' +
                '<div class="hol-natday29-spark-en">“If you guided a friend around Hanoi in autumn, where would we go first?”</div>' +
                '<div class="hol-natday29-spark-vi">Ba mẹ hỏi con bằng tiếng Anh nhé: Nếu đón một người bạn quốc tế tới Hà Nội mùa thu, con sẽ dẫn bạn đi đâu trước tiên?</div>' +
              "</div>" +
            "</div>" +
          "</div>" +
        "</div>" +
      "</div>";
    }
  });

  // ===========================================================================
  // 2. KHAI GIANG / NATIONAL SCHOOL OPENING (5/9) — Tier 2 (Sep 3 - 10)
  // ===========================================================================
  function khaiGiangBellSvg() {
    return '<svg viewBox="0 0 208 224" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
        '<linearGradient id="kg59-brass" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0%" stop-color="#fff0b8"/>' +
          '<stop offset="45%" stop-color="#eab94e"/>' +
          '<stop offset="100%" stop-color="#9e6d19"/>' +
        '</linearGradient>' +
        '<linearGradient id="kg59-rib" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="#db4634"/>' +
          '<stop offset="100%" stop-color="#992316"/>' +
        '</linearGradient>' +
      '</defs>' +
      /* Chapter-One Vermilion Bookmark Ribbon hanging behind bell */
      '<path d="M126 6 H188 V186 L157 166 L126 186 Z" fill="url(#kg59-rib)" stroke="#f6d588" stroke-width="1.8"/>' +
      '<text x="157" y="42" text-anchor="middle" fill="#fff5df" font-family="Georgia, serif" font-size="13" font-weight="bold">5 / 9</text>' +
      '<text x="157" y="62" text-anchor="middle" fill="#ffd980" font-family="Arial, sans-serif" font-size="10" font-weight="bold" letter-spacing="1.5">CH. 1</text>' +
      /* Chalk acoustic sound-wave arcs */
      '<path d="M26 102 C14 122 16 146 30 164" fill="none" stroke="#f5f7f0" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="5,5"/>' +
      '<path d="M14 92 C-2 120 0 154 18 178" fill="none" stroke="#f5cd6e" stroke-width="2" stroke-linecap="round" opacity="0.75"/>' +
      '<path d="M150 112 C164 128 164 150 150 166" fill="none" stroke="#f5f7f0" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="5,5"/>' +
      /* Turned teakwood bell handle */
      '<rect x="78" y="18" width="22" height="44" rx="9" fill="#8b5326" stroke="#f5d487" stroke-width="1.8"/>' +
      '<circle cx="89" cy="18" r="9" fill="#d9a441"/>' +
      '<rect x="73" y="56" width="32" height="10" rx="4" fill="#d9a441"/>' +
      /* Gleaming brass school bell dome */
      '<path d="M89 64 C56 64 46 98 40 140 L28 160 H150 L138 140 C132 98 122 64 89 64 Z" fill="url(#kg59-brass)" stroke="#fff4c8" stroke-width="2"/>' +
      '<ellipse cx="89" cy="160" rx="61" ry="11" fill="#8b5e14" stroke="#fbe09c" stroke-width="1.8"/>' +
      /* Bell highlight & swinging brass clapper */
      '<path d="M64 82 C56 102 52 126 48 146" fill="none" stroke="#fff9de" stroke-width="4" stroke-linecap="round" opacity="0.65"/>' +
      '<circle cx="95" cy="172" r="12" fill="#ffd978" stroke="#8b5e14" stroke-width="2"/>' +
    '</svg>';
  }

  function khaiGiangChalkMuralSvg() {
    return '<svg viewBox="0 0 1012 252" xmlns="http://www.w3.org/2000/svg">' +
      /* Subtle chalk grid ticks */
      '<line x1="34" y1="214" x2="978" y2="214" stroke="rgba(244,246,238,0.25)" stroke-width="1.5" stroke-dasharray="6,6"/>' +
      /* Left: Chalk Drafting Compass & Protractor Arc */
      '<path d="M64 198 A92 92 0 0 1 248 198" fill="none" stroke="#f5cd6e" stroke-width="2.2" stroke-dasharray="7,5"/>' +
      '<path d="M94 198 A62 62 0 0 1 218 198" fill="none" stroke="rgba(244,246,238,0.55)" stroke-width="1.5"/>' +
      '<line x1="156" y1="48" x2="108" y2="202" stroke="#f6f7f1" stroke-width="3.2" stroke-linecap="round"/>' +
      '<line x1="156" y1="48" x2="204" y2="202" stroke="#f5cd6e" stroke-width="3.2" stroke-linecap="round"/>' +
      '<circle cx="156" cy="48" r="9" fill="#184031" stroke="#f5cd6e" stroke-width="3"/>' +
      '<line x1="124" y1="142" x2="188" y2="142" stroke="#cde3d8" stroke-width="2"/>' +
      '<text x="156" y="236" text-anchor="middle" fill="#cde3d8" font-family="Arial, sans-serif" font-size="14" letter-spacing="2">CURIOSITY · TÒ MÒ</text>' +
      /* Center: Open Chapter-One Hardcover Storybook & Paper Airplane Flight Path */
      '<path d="M332 192 C382 176 444 180 492 198 C540 180 602 176 652 192 L638 86 C590 72 536 78 492 98 C448 78 394 72 346 86 Z" fill="rgba(248,249,244,0.1)" stroke="#f7f8f2" stroke-width="2.8" stroke-linejoin="round"/>' +
      '<line x1="492" y1="98" x2="492" y2="198" stroke="#f5cd6e" stroke-width="2.5"/>' +
      /* Chalk text lines on book pages */
      '<line x1="368" y1="112" x2="466" y2="118" stroke="#cde3d8" stroke-width="2" stroke-linecap="round"/>' +
      '<line x1="364" y1="132" x2="466" y2="138" stroke="#cde3d8" stroke-width="2" stroke-linecap="round"/>' +
      '<line x1="360" y1="152" x2="452" y2="158" stroke="#cde3d8" stroke-width="2" stroke-linecap="round"/>' +
      '<line x1="518" y1="118" x2="616" y2="112" stroke="#f5cd6e" stroke-width="2" stroke-linecap="round"/>' +
      '<line x1="518" y1="138" x2="620" y2="132" stroke="#cde3d8" stroke-width="2" stroke-linecap="round"/>' +
      '<line x1="518" y1="158" x2="604" y2="152" stroke="#cde3d8" stroke-width="2" stroke-linecap="round"/>' +
      /* Flight trail & Chalk Paper Airplane rising from Page One */
      '<path d="M492 88 Q545 36 638 44" fill="none" stroke="#f5cd6e" stroke-width="2" stroke-dasharray="5,5"/>' +
      '<polygon points="646,36 686,26 660,60 656,46" fill="none" stroke="#fff8e4" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<text x="492" y="54" text-anchor="middle" fill="#f5cd6e" font-family="Georgia, serif" font-size="18" font-style="italic">Chapter One · Read, Write &amp; Debate</text>' +
      '<text x="492" y="236" text-anchor="middle" fill="#cde3d8" font-family="Arial, sans-serif" font-size="14" letter-spacing="2">US COMMON CORE ELA · SÁCH THẬT, TƯ DUY THẬT</text>' +
      /* Right: Chalkboard Confidence Formula & Hand-drawn Star Apple */
      '<rect x="726" y="54" width="244" height="138" rx="14" fill="rgba(255,255,255,0.04)" stroke="rgba(245,205,110,0.55)" stroke-width="2" stroke-dasharray="8,5"/>' +
      '<text x="848" y="88" text-anchor="middle" fill="#f5cd6e" font-family="Georgia, serif" font-size="18" font-weight="bold">HEC Page-One Rule</text>' +
      '<text x="848" y="118" text-anchor="middle" fill="#f6f8f2" font-family="Arial, sans-serif" font-size="16">1 Real Book + 1 Brave Sentence</text>' +
      '<text x="848" y="144" text-anchor="middle" fill="#cde3d8" font-family="Arial, sans-serif" font-size="15">= A Confident Reader All Year</text>' +
      '<text x="848" y="172" text-anchor="middle" fill="#f5cd6e" font-family="Arial, sans-serif" font-size="15">★ ★ ★ ★ ★</text>' +
      '<text x="848" y="236" text-anchor="middle" fill="#cde3d8" font-family="Arial, sans-serif" font-size="14" letter-spacing="2">NGÕ 242 LÁNG · ĐỐNG ĐA</text>' +
    '</svg>';
  }

  function khaiGiangChalkTraySvg() {
    return '<svg class="hol-khaigiang-ledge-svg" viewBox="0 0 460 24" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="10" y="10" width="54" height="10" rx="3" fill="#f7f7f0"/>' +
      '<rect x="78" y="11" width="46" height="9" rx="3" fill="#f4cf72"/>' +
      '<rect x="138" y="11" width="42" height="9" rx="3" fill="#e98c7a"/>' +
      '<rect x="206" y="4" width="74" height="16" rx="3" fill="#3a2c22"/>' +
      '<rect x="206" y="4" width="74" height="6" rx="2" fill="#c94b3b"/>' +
      '<rect x="298" y="11" width="48" height="9" rx="3" fill="#9bd4c3"/>' +
    '</svg>';
  }

  function khaiGiangBellIcon(sz) {
    var s = sz || 18;
    return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" style="vertical-align:-3px;margin-right:7px">' +
      '<path d="M12 3 C8 3 6.5 6.5 5.5 13 L3.5 16 H20.5 L18.5 13 C17.5 6.5 16 3 12 3 Z" fill="#f5cd6e" stroke="#fff7dc" stroke-width="1.4"/>' +
      '<circle cx="12" cy="18.5" r="2.5" fill="#ffd978"/>' +
    '</svg>';
  }

  packs.push({
    id: "khai_giang",
    tier: 2,
    nameEn: "Back to School · Khai Giảng",
    nameVi: "Ngày Khai Giảng 5/9",
    secs: 1.4,

    sceneTitle: function (ctx) {
      var ph = (ctx && ctx.phase) || "peak";
      if (ph === "buildup") return ["National School Opening · Sep 5", "Đón Ngày Hội Khai Giảng 5/9"];
      if (ph === "return") return ["Chapter One · New School Year", "Khởi Đầu Năm Học Mới Tại HEC"];
      return ["First Bell of Autumn · Sep 5", "Chào Mừng Ngày Khai Giảng 5/9"];
    },

    pillHtml: function (ctx) {
      var lbl = (ctx && ctx.phase === "return") ? "Mùa Tựu Trường" : "Khai giảng 5/9";
      return khaiGiangBellIcon(18) + "<b>" + esc(ctx, lbl) + "</b>";
    },

    ambient: function () {
      return {
        stageClass: "hol-stage-khaigiang",
        tintCss: "radial-gradient(ellipse at 20% 15%, rgba(44,122,92,0.24) 0%, rgba(235,194,102,0.14) 45%, rgba(11,27,58,0) 75%)",
        decorHtml:
          '<svg viewBox="0 0 1920 880" width="1920" height="880">' +
            '<path d="M18 42 V14 H136" fill="none" stroke="#f5cd6e" stroke-width="2" stroke-dasharray="6,4" opacity="0.55"/>' +
            '<polygon points="24,6 46,6 46,38 35,30 24,38" fill="#c93b2b" opacity="0.78"/>' +
            '<path d="M1902 42 V14 H1784" fill="none" stroke="#f5cd6e" stroke-width="2" stroke-dasharray="6,4" opacity="0.55"/>' +
            '<circle cx="1886" cy="24" r="7" fill="#f5cd6e" opacity="0.68"/>' +
          '</svg>',
        particleSvg: function (i) {
          if (i % 3 === 0) {
            return '<svg viewBox="0 0 26 20" width="22" height="17">' +
              '<polygon points="2,10 24,2 15,18 12,12" fill="#f7f8f2" opacity="0.85"/>' +
            '</svg>';
          }
          if (i % 3 === 1) {
            return '<svg viewBox="0 0 20 20" width="16" height="16">' +
              '<polygon points="10,1 12.6,7.2 19,7.6 14,12 15.6,18.5 10,15 4.4,18.5 6,12 1,7.6 7.4,7.2" fill="#f5cd6e" opacity="0.85"/>' +
            '</svg>';
          }
          return '<svg viewBox="0 0 24 18" width="19" height="14">' +
            '<path d="M2 10 C8 2 17 2 22 9 C17 16 8 16 2 10 Z" fill="#e5a644" opacity="0.78"/>' +
          '</svg>';
        },
        motion: "sway"
      };
    },

    classBannerHtml: function (ctx, c) {
      var cls = esc(ctx, (c && c.class_name) || "HEC");
      var arrive = !c || c.mode === "arrive";
      var msg = arrive
        ? "Chào mùa tựu trường cùng lớp <b>" + cls + "</b> — mở trang vở mới với thật nhiều câu tiếng Anh tự tin nhé!"
        : "Hoan hô lớp <b>" + cls + "</b> đã hoàn thành buổi học đầu thu thật xuất sắc — Every great reader starts with page one!";
      return '<div class="hol-class-ribbon hol-khaigiang-ribbon rise d1">' +
        '<span class="hol-khaigiang-ribbon-ico">' + khaiGiangBellIcon(24) + "</span>" +
        "<span>" + msg + "</span></div>";
    },

    tickerBits: function (ctx) {
      if (ctx && ctx.phase === "return") {
        return [
          "<b>TUẦN ĐẦU NĂM HỌC MỚI</b> Every great reader starts with page one — Chúc các con năm học mới ngập tràn cảm hứng đọc sách!",
          "<b>CHUẨN ELA HOA KỲ TẠI HEC</b> Lớp nhỏ tối đa 12 học sinh để thầy cô biết tên, hiểu điểm mạnh và kèm sát từng con"
        ];
      }
      return [
        "<b>CHÀO MỪNG NGÀY KHAI GIẢNG 5/9</b> Tiếng chuông mùa thu ngân vang — Chúc các bạn nhỏ Hà Nội một năm học mới rực rỡ!",
        "<b>BACK TO SCHOOL AT HEC</b> Đọc sách thật, viết bài có rubric và tự tin thuyết trình tiếng Anh từ những trang vở đầu năm"
      ];
    },

    sceneHtml: function (ctx) {
      var ph = (ctx && ctx.phase) || "peak";
      var stars = pickStars(ctx, 5);
      var stats = getStats(ctx);

      var tagText = ph === "buildup"
        ? "TRƯỚC THỀM NGÀY HỘI 5/9 · EVE OF KHAI GIẢNG"
        : (ph === "return"
          ? "TUẦN ĐẦU NĂM HỌC MỚI · CHAPTER-ONE MOMENTUM"
          : "NGÀY TOÀN DÂN ĐƯA TRẺ ĐẾN TRƯỜNG · 5/9");

      var headlineHtml = ph === "buildup"
        ? 'Háo hức đón tiếng chuông <span class="gold">Khai Giảng</span> mùa thu!'
        : (ph === "return"
          ? 'Every great reader starts with <span class="gold">page one</span>.'
          : 'Chào mừng Ngày Khai Giảng — Mở <span class="gold">trang sách mới</span>!');

      var subText = ph === "buildup"
        ? "Fresh notebooks, autumn sunlight on Láng Street, and brave English voices ready for September 5th."
        : (ph === "return"
          ? "Mỗi người đọc xuất sắc đều bắt đầu từ trang sách đầu tiên — chúc các con tuần đầu năm học thật hứng khởi!"
          : "Wishing every Hanoi student a joyful new school year filled with real books, curiosity, and confident speaking.");

      var rowsHtml = "", i, st, numStr, stampTxt;
      for (i = 0; i < stars.length; i++) {
        st = stars[i];
        numStr = "0" + (i + 1);
        stampTxt = st.points > 0 ? ("★ " + fmt(ctx, st.points)) : (st.said > 0 ? (fmt(ctx, st.said) + " câu") : "★ Page One");
        rowsHtml +=
          '<div class="hol-khaigiang-row" data-fx="row" data-at="' + (12 + i * 5) + '">' +
            '<div class="hol-khaigiang-idx">' + numStr + "</div>" +
            photo(ctx, st, 52) +
            '<div class="hol-khaigiang-who">' +
              '<div class="hol-khaigiang-name">' + esc(ctx, st.name) + "</div>" +
              '<div class="hol-khaigiang-cls">Lớp ' + esc(ctx, st.class_name || "HEC") + "</div>" +
            "</div>" +
            '<div class="hol-khaigiang-stamp">' + esc(ctx, stampTxt) + "</div>" +
          "</div>";
      }

      return '<div class="hol-khaigiang">' +
        '<div class="hol-khaigiang-stage">' +
          '<div class="hol-khaigiang-board">' +
            '<div class="hol-khaigiang-top">' +
              '<div class="hol-khaigiang-copy">' +
                '<div class="hol-khaigiang-tag rise">' + esc(ctx, tagText) + "</div>" +
                '<div class="hol-khaigiang-headline" data-fx="words" data-at="4">' + headlineHtml + "</div>" +
                '<div class="hol-khaigiang-sub rise d2">' + esc(ctx, subText) + "</div>" +
              "</div>" +
              '<div class="hol-khaigiang-bell-box" data-fx="bob" data-at="6">' + khaiGiangBellSvg() + "</div>" +
            "</div>" +
            '<div class="hol-khaigiang-diagram" data-fx="slide" data-at="12">' + khaiGiangChalkMuralSvg() + "</div>" +
            '<div class="hol-khaigiang-stats">' +
              '<div class="hol-khaigiang-chalkbox" data-fx="pop" data-at="16">' +
                '<div class="hol-khaigiang-num" data-fx="count" data-at="20">' + esc(ctx, fmt(ctx, stats.students)) + "</div>" +
                '<div class="hol-khaigiang-lbl-vi">Bạn nhỏ đang theo học</div>' +
                '<div class="hol-khaigiang-lbl-en">Active young readers at HEC</div>' +
              "</div>" +
              '<div class="hol-khaigiang-chalkbox" data-fx="pop" data-at="22">' +
                '<div class="hol-khaigiang-num" data-fx="count" data-at="26">' + esc(ctx, fmt(ctx, stats.classes)) + "</div>" +
                '<div class="hol-khaigiang-lbl-vi">Lớp học chuẩn ELA Mỹ</div>' +
                '<div class="hol-khaigiang-lbl-en">US Common Core ELA classes</div>' +
              "</div>" +
              '<div class="hol-khaigiang-chalkbox hol-khaigiang-chalkbox-last" data-fx="pop" data-at="28">' +
                '<div class="hol-khaigiang-num" data-fx="count" data-at="32">' + esc(ctx, fmt(ctx, stats.maxClass)) + "</div>" +
                '<div class="hol-khaigiang-lbl-vi">Sĩ số tối đa mỗi lớp</div>' +
                '<div class="hol-khaigiang-lbl-en">Small classes, known by name</div>' +
              "</div>" +
            "</div>" +
          "</div>" +
          '<div class="hol-khaigiang-notebook" data-fx="slide" data-at="10">' +
            '<div class="hol-khaigiang-margin-rule"></div>' +
            '<div class="hol-khaigiang-nb-head">' +
              '<div class="hol-khaigiang-nb-kicker">SỔ VÀNG ĐẦU NĂM · CHAPTER-ONE HONOR ROLL</div>' +
              '<div class="hol-khaigiang-nb-title">Những Trang Vở Tỏa Sáng Mùa Thu</div>' +
            "</div>" +
            '<div class="hol-khaigiang-nb-list">' + rowsHtml + "</div>" +
            '<div class="hol-khaigiang-note" data-fx="sheen nudge" data-at="28">' +
              '<div class="hol-khaigiang-note-vi">Cảm ơn ba mẹ đã đồng hành cùng con từ những buổi học chiều thu đầu tiên tại ngõ 242 Láng!</div>' +
              '<div class="hol-khaigiang-note-en">Ask tonight: “Which new English word will you teach me this week?”</div>' +
            "</div>" +
          "</div>" +
        "</div>" +
        khaiGiangChalkTraySvg() +
        '<div class="hol-khaigiang-ledge"></div>' +
      "</div>";
    }
  });

  // ===========================================================================
  // 3. MID-AUTUMN FESTIVAL / TET TRUNG THU (15/8 AL) — Tier 1 FLAGSHIP!
  // ===========================================================================
  function midAutumnSkyRooftopsSvg() {
    return '<svg viewBox="0 0 1792 800" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
        '<radialGradient id="ma815-moon" cx="45%" cy="42%" r="58%">' +
          '<stop offset="0%" stop-color="#fffbe0"/>' +
          '<stop offset="55%" stop-color="#ffe28a"/>' +
          '<stop offset="100%" stop-color="#f0b643"/>' +
        '</radialGradient>' +
        '<radialGradient id="ma815-halo" cx="50%" cy="50%" r="50%">' +
          '<stop offset="0%" stop-color="#ffe394" stop-opacity="0.35"/>' +
          '<stop offset="55%" stop-color="#f4b342" stop-opacity="0.11"/>' +
          '<stop offset="100%" stop-color="#f4b342" stop-opacity="0"/>' +
        '</radialGradient>' +
        '<linearGradient id="ma815-carp" x1="0" y1="0" x2="1" y2="0.4">' +
          '<stop offset="0%" stop-color="#ffe494"/>' +
          '<stop offset="50%" stop-color="#ff7e3e"/>' +
          '<stop offset="100%" stop-color="#d63227"/>' +
        '</linearGradient>' +
      '</defs>' +
      /* Twinkling celestial autumn stars */
      '<circle cx="120" cy="64" r="2.2" fill="#fff6d4" opacity="0.8"/>' +
      '<circle cx="310" cy="44" r="1.8" fill="#fff6d4" opacity="0.65"/>' +
      '<circle cx="520" cy="88" r="2.5" fill="#ffe49c" opacity="0.85"/>' +
      '<circle cx="760" cy="52" r="2.2" fill="#fff6d4" opacity="0.8"/>' +
      '<circle cx="940" cy="112" r="1.8" fill="#fff6d4" opacity="0.7"/>' +
      '<circle cx="1140" cy="58" r="2.6" fill="#ffe49c" opacity="0.9"/>' +
      '<circle cx="1690" cy="84" r="2.2" fill="#fff6d4" opacity="0.75"/>' +
      '<circle cx="1720" cy="310" r="2" fill="#ffe49c" opacity="0.7"/>' +
      /* Giant Full Harvest Moon & Cay Da Chu Cuoi Banyan Silhouette */
      '<circle cx="1496" cy="196" r="256" fill="url(#ma815-halo)"/>' +
      '<circle cx="1496" cy="196" r="178" fill="#ffd978" opacity="0.14"/>' +
      '<circle cx="1496" cy="196" r="132" fill="url(#ma815-moon)" stroke="#fff8dc" stroke-width="3"/>' +
      /* Delicate Banyan tree (Cay Da) & Chu Cuoi silhouette etched inside Harvest Moon */
      '<g fill="#c98827" opacity="0.34">' +
        '<path d="M1432 292 C1458 274 1528 274 1564 294 A130 130 0 0 1 1432 292 Z"/>' +
        '<path d="M1486 282 C1488 250 1480 228 1466 212 L1476 208 C1492 224 1498 246 1502 282 Z"/>' +
        '<circle cx="1458" cy="194" r="28"/>' +
        '<circle cx="1490" cy="178" r="34"/>' +
        '<circle cx="1524" cy="196" r="26"/>' +
        /* Chu Cuoi seated under banyan & Jade Rabbit */
        '<circle cx="1516" cy="258" r="7"/>' +
        '<path d="M1506 282 C1506 266 1526 266 1528 282 Z"/>' +
        '<ellipse cx="1460" cy="274" rx="9" ry="6"/>' +
        '<path d="M1454 270 L1450 258 M1458 269 L1457 257" stroke="#c98827" stroke-width="2.5" stroke-linecap="round"/>' +
      '</g>' +
      /* Golden swirling autumn moon-clouds (Van May Thu) */
      '<path d="M1260 218 Q1310 198 1358 214 Q1396 228 1442 212" fill="none" stroke="#ffe59e" stroke-width="3" stroke-linecap="round" opacity="0.52"/>' +
      '<path d="M1558 264 Q1612 246 1664 262 Q1704 274 1748 258" fill="none" stroke="#ffe59e" stroke-width="2.5" stroke-linecap="round" opacity="0.48"/>' +
      /* Glowing Carp Lantern (Den Ca Chep) swimming above Hanoi Old-Quarter rooftops */
      '<g transform="translate(1548, 558)">' +
        '<ellipse cx="64" cy="36" rx="52" ry="24" fill="url(#ma815-carp)" stroke="#fff0b8" stroke-width="2"/>' +
        '<path d="M114 36 L148 14 L140 36 L148 58 Z" fill="#ff9c4a" stroke="#fff0b8" stroke-width="1.6"/>' +
        '<path d="M52 13 Q72 -4 92 16 Z" fill="#ffd978" opacity="0.85"/>' +
        '<circle cx="32" cy="31" r="4.5" fill="#fffbe0"/>' +
        '<circle cx="31" cy="31" r="2" fill="#18244a"/>' +
        '<path d="M54 24 Q64 36 54 48 M74 22 Q84 36 74 50 M92 25 Q100 36 92 47" fill="none" stroke="#fff2bf" stroke-width="1.6" opacity="0.75"/>' +
      '</g>' +
      /* Panoramic Moonlit Hanoi Old-Quarter Terracotta Tile Rooftops (Mai Ngoi Pho Co) */
      '<path d="M0 800 V716 L76 682 L158 716 L246 674 L348 714 L452 686 L556 720 L674 676 L792 718 L904 680 L1022 718 L1144 672 L1272 716 L1388 678 L1510 718 L1634 674 L1736 712 L1792 690 V800 Z" fill="#091330" stroke="#eab955" stroke-width="1.6" stroke-opacity="0.45"/>' +
      /* Curved traditional temple/communal eaves & warm glowing Hanoi attic windows */
      '<path d="M214 688 Q246 660 278 688" fill="none" stroke="#ffd978" stroke-width="2.5" opacity="0.7"/>' +
      '<path d="M1110 686 Q1144 656 1178 686" fill="none" stroke="#ffd978" stroke-width="2.5" opacity="0.7"/>' +
      '<path d="M1600 688 Q1634 658 1668 688" fill="none" stroke="#ffd978" stroke-width="2.5" opacity="0.7"/>' +
      /* Warm amber family windows glowing across Hanoi Old Quarter */
      '<rect x="104" y="732" width="16" height="22" rx="3" fill="#ffd470" opacity="0.82"/>' +
      '<rect x="128" y="732" width="16" height="22" rx="3" fill="#ffd470" opacity="0.65"/>' +
      '<rect x="278" y="724" width="20" height="26" rx="3" fill="#ffbe55" opacity="0.85"/>' +
      '<rect x="486" y="734" width="16" height="20" rx="2" fill="#ffd470" opacity="0.78"/>' +
      '<rect x="708" y="724" width="18" height="24" rx="3" fill="#ffd470" opacity="0.86"/>' +
      '<rect x="734" y="724" width="18" height="24" rx="3" fill="#ff9e44" opacity="0.76"/>' +
      '<rect x="942" y="732" width="20" height="22" rx="3" fill="#ffd470" opacity="0.82"/>' +
      '<rect x="1174" y="722" width="18" height="26" rx="3" fill="#ffd470" opacity="0.88"/>' +
      '<rect x="1200" y="722" width="18" height="26" rx="3" fill="#ffd470" opacity="0.7"/>' +
      '<rect x="1426" y="730" width="20" height="22" rx="3" fill="#ffbe55" opacity="0.84"/>' +
      '<rect x="1656" y="724" width="18" height="24" rx="3" fill="#ffd470" opacity="0.86"/>' +
      /* String of tiny glowing festival lanterns strung from eave to eave */
      '<path d="M246 676 Q460 726 674 678 Q908 728 1144 674 Q1388 726 1634 676" fill="none" stroke="rgba(255,217,120,0.42)" stroke-width="1.4"/>' +
      '<circle cx="355" cy="701" r="5" fill="#ff6a3d"/>' +
      '<circle cx="460" cy="706" r="5" fill="#ffd978"/>' +
      '<circle cx="568" cy="700" r="5" fill="#27c29a"/>' +
      '<circle cx="790" cy="701" r="5" fill="#ffd978"/>' +
      '<circle cx="908" cy="707" r="5" fill="#ff6a3d"/>' +
      '<circle cx="1026" cy="700" r="5" fill="#ffd978"/>' +
      '<circle cx="1266" cy="700" r="5" fill="#27c29a"/>' +
      '<circle cx="1388" cy="706" r="5" fill="#ff6a3d"/>' +
      '<circle cx="1510" cy="700" r="5" fill="#ffd978"/>' +
    '</svg>';
  }

  function denOngSaoSvg(idx) {
    var tipColors = [
      ["#e63b29", "#f59d2a"],
      ["#d93426", "#1fa383"],
      ["#e65325", "#eab949"],
      ["#cf2e3a", "#f29b30"],
      ["#1d997b", "#e63b29"]
    ];
    var pair = tipColors[idx % tipColors.length];
    var gid = "ma815-st-" + idx;
    return '<svg viewBox="0 0 132 164" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
        '<radialGradient id="' + gid + '" cx="50%" cy="50%" r="52%">' +
          '<stop offset="0%" stop-color="#fff6cc" stop-opacity="0.95"/>' +
          '<stop offset="58%" stop-color="' + pair[0] + '" stop-opacity="0.92"/>' +
          '<stop offset="100%" stop-color="#8c1713" stop-opacity="0.95"/>' +
        '</radialGradient>' +
      '</defs>' +
      /* Warm outer lantern glow */
      '<circle cx="66" cy="66" r="62" fill="#ffd978" opacity="0.18"/>' +
      /* Traditional bamboo outer hoop of Den Ong Sao */
      '<circle cx="66" cy="66" r="52" fill="none" stroke="#f5cf76" stroke-width="2.6" opacity="0.92"/>' +
      '<circle cx="66" cy="66" r="47" fill="none" stroke="rgba(255,238,186,0.35)" stroke-width="1" stroke-dasharray="3,3"/>' +
      /* Five-pointed cellophane star body */
      '<polygon points="66,6 81,45 123,47 90,73 101,114 66,90 31,114 42,73 9,47 51,45" fill="url(#' + gid + ')" stroke="#ffe59c" stroke-width="2.2" stroke-linejoin="round"/>' +
      /* Alternating colored cellophane star points (authentic Hanoi Den Ong Sao craft!) */
      '<polygon points="81,45 123,47 90,73" fill="' + pair[1] + '" opacity="0.78"/>' +
      '<polygon points="31,114 42,73 66,90" fill="' + pair[1] + '" opacity="0.78"/>' +
      /* Bamboo cross-rib struts & central golden ring framing student face */
      '<circle cx="66" cy="66" r="33" fill="rgba(255,244,200,0.22)" stroke="#ffe7a3" stroke-width="2"/>' +
      /* Fluttering red & gold silk tassel tails below lantern */
      '<line x1="66" y1="118" x2="66" y2="158" stroke="#ffd978" stroke-width="2.2" stroke-linecap="round"/>' +
      '<path d="M58 122 Q52 140 48 156" fill="none" stroke="#ff6242" stroke-width="2" stroke-linecap="round"/>' +
      '<path d="M74 122 Q80 140 84 156" fill="none" stroke="#ff6242" stroke-width="2" stroke-linecap="round"/>' +
      '<circle cx="66" cy="121" r="4" fill="#ffd978"/>' +
    '</svg>';
  }

  function midAutumnMiniIcon(sz) {
    var s = sz || 18;
    return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" style="vertical-align:-3px;margin-right:7px">' +
      '<circle cx="12" cy="12" r="9.5" fill="none" stroke="#ffd978" stroke-width="1.6"/>' +
      '<polygon points="12,3 14.3,9 20.8,9.3 15.7,13.2 17.4,19.5 12,15.8 6.6,19.5 8.3,13.2 3.2,9.3 9.7,9" fill="#e63e2b" stroke="#ffe59c" stroke-width="1.1"/>' +
    '</svg>';
  }

  packs.push({
    id: "mid_autumn",
    tier: 1,
    nameEn: "Mid-Autumn Lantern Festival",
    nameVi: "Tết Trung Thu",
    secs: 1.45,

    sceneTitle: function (ctx) {
      if (ctx && ctx.phase === "peak") {
        return ["Full Harvest Moon · Trung Thu", "Đêm Hội Trăng Rằm · Tết Đoàn Viên"];
      }
      return ["Mid-Autumn Lantern Season", "Mùa Trăng Rằm Trung Thu"];
    },

    pillHtml: function (ctx) {
      var d = ctx && ctx.phase === "buildup" && ctx.daysToPeak > 0 ? " · " + ctx.daysToPeak + "d" : "";
      var lbl = (ctx && ctx.phase === "peak") ? "Đêm Rằm Trung Thu" : "Tết Trung Thu";
      return midAutumnMiniIcon(18) + "<b>" + esc(ctx, lbl) + "</b>" + esc(ctx, d);
    },

    ambient: function () {
      return {
        stageClass: "hol-stage-midautumn",
        tintCss: "radial-gradient(ellipse at 82% 16%, rgba(255,222,128,0.25) 0%, rgba(227,62,43,0.12) 42%, rgba(7,15,43,0) 75%)",
        decorHtml:
          '<svg viewBox="0 0 1920 880" width="1920" height="880">' +
            '<path d="M0 10 Q110 38 220 8" fill="none" stroke="#ffd978" stroke-width="1.5" opacity="0.55"/>' +
            '<circle cx="34" cy="26" r="11" fill="none" stroke="#ffd978" stroke-width="1.2" opacity="0.72"/>' +
            '<polygon points="34,15 36.6,22.5 44.5,22.8 38.2,27.5 40.3,35 34,30.6 27.7,35 29.8,27.5 23.5,22.8 31.4,22.5" fill="#e63e2b" opacity="0.78"/>' +
            '<path d="M1700 8 Q1810 38 1920 10" fill="none" stroke="#ffd978" stroke-width="1.5" opacity="0.55"/>' +
            '<circle cx="1886" cy="26" r="11" fill="none" stroke="#ffd978" stroke-width="1.2" opacity="0.72"/>' +
            '<polygon points="1886,15 1888.6,22.5 1896.5,22.8 1890.2,27.5 1892.3,35 1886,30.6 1879.7,35 1881.8,27.5 1875.5,22.8 1883.4,22.5" fill="#1fa383" opacity="0.78"/>' +
          '</svg>',
        particleSvg: function (i) {
          if (i % 2 === 0) {
            return '<svg viewBox="0 0 24 28" width="20" height="23">' +
              '<circle cx="12" cy="11" r="9" fill="none" stroke="#ffd978" stroke-width="1.3"/>' +
              '<polygon points="12,2.5 14.2,8.4 20.5,8.7 15.5,12.5 17.1,18.6 12,15 6.9,18.6 8.5,12.5 3.5,8.7 9.8,8.4" fill="#e63e2b" stroke="#ffe69e" stroke-width="0.9"/>' +
              '<line x1="12" y1="20" x2="12" y2="27" stroke="#ffd978" stroke-width="1.3"/>' +
            '</svg>';
          }
          return '<svg viewBox="0 0 20 24" width="16" height="20">' +
            '<rect x="4" y="3" width="12" height="15" rx="5" fill="#ffb84d" opacity="0.88"/>' +
            '<circle cx="10" cy="11" r="3.5" fill="#fff8d6"/>' +
          '</svg>';
        },
        motion: "lantern-rise"
      };
    },

    classBannerHtml: function (ctx, c) {
      var cls = esc(ctx, (c && c.class_name) || "HEC");
      var arrive = !c || c.mode === "arrive";
      var msg = arrive
        ? "Đón mùa trăng Trung Thu cùng lớp <b>" + cls + "</b> — chúc các con thắp sáng buổi học hôm nay bằng thật nhiều câu tiếng Anh hay!"
        : "Chúc mừng lớp <b>" + cls + "</b> vừa tỏa sáng như những chiếc đèn Ông Sao — chúc cả nhà mùa Trăng Rằm đoàn viên ấm áp!";
      return '<div class="hol-class-ribbon hol-midautumn-ribbon rise d1">' +
        '<span class="hol-midautumn-ribbon-ico">' + midAutumnMiniIcon(24) + "</span>" +
        "<span>" + msg + "</span></div>";
    },

    tickerBits: function (ctx) {
      if (ctx && ctx.phase === "peak") {
        return [
          "<b>CHÚC MỪNG TẾT TRUNG THU 15/8 ÂL</b> Kính chúc mọi gia đình HEC một Đêm Hội Trăng Rằm đoàn viên, trọn vẹn tiếng cười trẻ thơ!",
          "<b>ĐÈN ÔNG SAO TRI THỨC</b> Mỗi câu tiếng Anh con tự tin cất lời là ánh đèn sáng nhất của ba mẹ mùa thu này"
        ];
      }
      return [
        "<b>MÙA TRĂNG RẰM ĐANG VỀ TẠI HEC</b> Rước đèn tri thức dưới ánh trăng thu Hà Nội cùng các bạn nhỏ Đống Đa",
        "<b>HAPPY MID-AUTUMN SEASON</b> Real books, joyful stories, and glowing confidence in every evening lesson on Láng Street"
      ];
    },

    sceneHtml: function (ctx) {
      var isPeak = ctx && ctx.phase === "peak";
      var days = (ctx && ctx.daysToPeak > 0) ? ctx.daysToPeak : 0;
      var stars = pickStars(ctx, 5);
      var stats = getStats(ctx);

      var pillTxt = isPeak
        ? "ĐÊM HỘI TRĂNG RẰM 15/8 ÂL · TẾT ĐOÀN VIÊN"
        : ("MÙA TRĂNG RẰM ĐANG VỀ TẠI HEC" + (days > 0 ? (" · CÒN " + days + " ĐÊM") : ""));

      var titleHtml = isPeak
        ? 'Đêm Hội <span class="gold">Trăng Rằm</span> · Tết Đoàn Viên ấm áp'
        : 'Rước đèn <span class="gold">Ông Sao</span> dưới trăng thu Hà Nội';

      var leadTxt = isPeak
        ? "Under Hanoi's glowing Full Harvest Moon, we celebrate childhood wonder, family reunion, and the bright English stories our children share."
        : "As star lanterns light up Hanoi's autumn evenings, every curious reader at HEC adds another warm beam to our Mid-Autumn sky.";

      var lanternsHtml = "", i, st, fxAttr, lbl;
      for (i = 0; i < stars.length; i++) {
        st = stars[i];
        fxAttr = i === 0 ? 'data-fx="bob" data-at="6"' : ('data-fx="pop" data-at="' + (8 + i * 7) + '"');
        lbl = st.points > 0 ? ("★ " + fmt(ctx, st.points) + " pts") : (st.said > 0 ? (fmt(ctx, st.said) + " câu nói") : "Đèn Sao HEC");
        lanternsHtml +=
          '<div class="hol-midautumn-lantern hol-midautumn-pos-' + i + '" ' + fxAttr + ">" +
            '<div class="hol-midautumn-star-art">' +
              denOngSaoSvg(i) +
              '<div class="hol-midautumn-face">' + photo(ctx, st, 58) + "</div>" +
            "</div>" +
            '<div class="hol-midautumn-card">' +
              '<div class="hol-midautumn-badge">ĐÈN SAO #' + (i + 1) + " · " + esc(ctx, lbl) + "</div>" +
              '<div class="hol-midautumn-name">' + esc(ctx, st.name) + "</div>" +
              '<div class="hol-midautumn-cls">Lớp ' + esc(ctx, st.class_name || "HEC") + "</div>" +
            "</div>" +
          "</div>";
      }

      return '<div class="hol-midautumn">' +
        '<div class="hol-midautumn-sky">' + midAutumnSkyRooftopsSvg() + "</div>" +
        '<div class="hol-midautumn-stage">' +
          '<div class="hol-midautumn-pavilion">' +
            "<div>" +
              '<div class="hol-midautumn-pill rise">' + esc(ctx, pillTxt) + "</div>" +
              '<div class="hol-midautumn-title" data-fx="words" data-at="4">' + titleHtml + "</div>" +
              '<div class="hol-midautumn-lead rise d2">' + esc(ctx, leadTxt) + "</div>" +
            "</div>" +
            '<div class="hol-midautumn-heart" data-fx="slide sheen" data-at="14">' +
              '<div class="hol-midautumn-heart-vi">Trăng rằm đẹp nhất khi cả nhà sum vầy; ánh đèn sáng nhất tại HEC chính là ánh mắt tự tin khi con cất lời tiếng Anh.</div>' +
              '<div class="hol-midautumn-heart-en">Thank you, parents, for walking beside your child\'s curiosity every autumn evening on Láng Street.</div>' +
            "</div>" +
            '<div class="hol-midautumn-spark" data-fx="pop nudge" data-at="22">' +
              '<div class="hol-midautumn-spark-kicker">Đố vui đêm trăng · Moonlit Ride-Home Spark</div>' +
              '<div class="hol-midautumn-spark-en">“If you visited Chú Cuội on the Moon, which three books would you pack?”</div>' +
              '<div class="hol-midautumn-spark-vi">Trên đường về ngắm phố đèn lồng, ba mẹ hỏi con câu này bằng tiếng Anh nhé!</div>' +
            "</div>" +
          "</div>" +
          '<div class="hol-midautumn-procession">' +
            lanternsHtml +
            '<div class="hol-midautumn-bridge" data-fx="slide" data-at="28">' +
              '<div class="hol-midautumn-br-stat">' +
                '<div class="hol-midautumn-br-num" data-fx="count" data-at="32">' + esc(ctx, fmt(ctx, stats.students)) + "</div>" +
                '<div class="hol-midautumn-br-txt">Ngôi sao nhỏ rước đèn tri thức<span class="hol-midautumn-br-sub">Young readers shining under Hanoi\'s moon</span></div>' +
              "</div>" +
              '<div class="hol-midautumn-br-stat">' +
                '<div class="hol-midautumn-br-num" data-fx="count" data-at="36">' + esc(ctx, fmt(ctx, stats.classes)) + "</div>" +
                '<div class="hol-midautumn-br-txt">Lớp học ấm áp mùa Đoàn Viên<span class="hol-midautumn-br-sub">Small US Common Core ELA classes</span></div>' +
              "</div>" +
            "</div>" +
          "</div>" +
        "</div>" +
      "</div>";
    }
  });

  // ===========================================================================
  // 4. VIETNAMESE WOMEN'S DAY (Ngay Phu nu Viet Nam 20/10) — Tier 2 (Oct 14-20)
  // ===========================================================================
  function cucHoaMiFlowerSvg(cx, cy, r, isGold) {
    var petals = "", a, px, py, rot;
    var pCol = isGold ? "#f4b949" : "#ffffff";
    var cCol = isGold ? "#9c4418" : "#e8a534";
    for (a = 0; a < 12; a++) {
      rot = a * 30;
      px = cx;
      py = cy - r * 0.58;
      petals += '<ellipse cx="' + px + '" cy="' + py + '" rx="' + (r * 0.22) + '" ry="' + (r * 0.52) + '" fill="' + pCol + '" transform="rotate(' + rot + " " + cx + " " + cy + ')"/>';
    }
    return '<g>' + petals +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r * 0.3) + '" fill="' + cCol + '"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r * 0.16) + '" fill="#ffe596" opacity="0.7"/>' +
    '</g>';
  }

  function womens2010SilkBackdropSvg() {
    return '<svg viewBox="0 0 1792 800" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
        '<linearGradient id="vw2010-silk1" x1="0" y1="0" x2="1" y2="0.5">' +
          '<stop offset="0%" stop-color="#fbe9cc" stop-opacity="0.22"/>' +
          '<stop offset="50%" stop-color="#f3c078" stop-opacity="0.12"/>' +
          '<stop offset="100%" stop-color="#fbe9cc" stop-opacity="0.24"/>' +
        '</linearGradient>' +
        '<linearGradient id="vw2010-silk2" x1="1" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="#f5b864" stop-opacity="0.2"/>' +
          '<stop offset="100%" stop-color="#fff4e2" stop-opacity="0.06"/>' +
        '</linearGradient>' +
      '</defs>' +
      /* Flowing Hanoi silk-ribbon Bezier curves weaving behind the poetry scroll */
      '<path d="M-40 120 C360 -20 740 240 1160 80 C1440 -20 1650 70 1832 24 L1832 130 C1620 170 1420 70 1140 170 C720 320 350 70 -40 210 Z" fill="url(#vw2010-silk1)"/>' +
      '<path d="M-40 690 C380 570 780 790 1240 640 C1500 555 1680 620 1832 590 L1832 700 C1660 730 1490 660 1220 742 C760 880 360 670 -40 780 Z" fill="url(#vw2010-silk2)"/>' +
      '<path d="M-20 432 Q460 360 920 444 Q1380 524 1812 422" fill="none" stroke="rgba(247,214,158,0.26)" stroke-width="2.2"/>' +
      /* Delicate corner clusters of Hanoi October white cuc hoa mi & golden cuc thu */
      cucHoaMiFlowerSvg(34, 756, 22, false) +
      cucHoaMiFlowerSvg(72, 774, 16, true) +
      cucHoaMiFlowerSvg(1756, 44, 22, false) +
      cucHoaMiFlowerSvg(1718, 28, 16, true) +
    '</svg>';
  }

  function daisyBasketSvg() {
    return '<svg viewBox="0 0 124 154" xmlns="http://www.w3.org/2000/svg">' +
      /* Woven Hanoi rattan autumn flower basket */
      '<path d="M32 74 C32 26 92 26 92 74" fill="none" stroke="#d89d58" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M20 82 H104 L92 140 C90 145 84 148 78 148 H46 C40 148 34 145 32 140 Z" fill="#c78846" stroke="#f6d59e" stroke-width="2"/>' +
      '<line x1="25" y1="98" x2="99" y2="98" stroke="#8f5722" stroke-width="2"/>' +
      '<line x1="29" y1="116" x2="95" y2="116" stroke="#8f5722" stroke-width="2"/>' +
      '<line x1="32" y1="132" x2="92" y2="132" stroke="#8f5722" stroke-width="2"/>' +
      /* Flowing silk bow tied to basket handle */
      '<path d="M88 68 C106 62 116 74 104 84 C96 84 92 76 88 68 Z" fill="#e89a48"/>' +
      '<path d="M90 74 L110 104 M86 76 L98 108" stroke="#f7cf86" stroke-width="3" stroke-linecap="round"/>' +
      /* Sage-olive foliage leaves */
      '<ellipse cx="30" cy="70" rx="14" ry="7" fill="#5e8756" transform="rotate(-28 30 70)"/>' +
      '<ellipse cx="94" cy="68" rx="14" ry="7" fill="#5e8756" transform="rotate(26 94 68)"/>' +
      '<ellipse cx="62" cy="46" rx="10" ry="18" fill="#4d7346"/>' +
      /* Bouquet of pure white Cuc Hoa Mi & golden Cuc Thu */
      cucHoaMiFlowerSvg(38, 66, 18, false) +
      cucHoaMiFlowerSvg(84, 64, 17, true) +
      cucHoaMiFlowerSvg(62, 52, 21, false) +
      cucHoaMiFlowerSvg(50, 80, 16, true) +
      cucHoaMiFlowerSvg(74, 80, 17, false) +
    '</svg>';
  }

  function daisyPinSvg(sz) {
    var s = sz || 28;
    return '<svg viewBox="0 0 32 32" width="' + s + '" height="' + s + '">' +
      cucHoaMiFlowerSvg(16, 16, 13, false) +
    '</svg>';
  }

  function floralSprigSvg() {
    return '<svg viewBox="0 0 56 26" width="56" height="26">' +
      '<path d="M4 18 Q28 8 52 16" fill="none" stroke="#5e8756" stroke-width="2" stroke-linecap="round"/>' +
      cucHoaMiFlowerSvg(18, 13, 10, false) +
      cucHoaMiFlowerSvg(39, 13, 9, true) +
    '</svg>';
  }

  packs.push({
    id: "vn_womens_day",
    tier: 2,
    nameEn: "Vietnamese Women's Day",
    nameVi: "Ngày Phụ nữ Việt Nam 20/10",
    secs: 1.4,

    sceneTitle: function (ctx) {
      if (ctx && ctx.phase === "peak") {
        return ["Honouring Vietnamese Women · 20/10", "Chúc Mừng Ngày Phụ Nữ Việt Nam 20/10"];
      }
      return ["Vietnamese Women's Day · Oct 20", "Tháng Mười Tri Ân Mẹ, Bà & Cô"];
    },

    pillHtml: function (ctx) {
      var d = ctx && ctx.phase === "buildup" && ctx.daysToPeak > 0 ? " · " + ctx.daysToPeak + "d" : "";
      return daisyPinSvg(17) + "<b>Phụ nữ VN 20/10</b>" + esc(ctx, d);
    },

    ambient: function () {
      return {
        stageClass: "hol-stage-womens2010",
        tintCss: "radial-gradient(ellipse at 20% 15%, rgba(247,208,138,0.22) 0%, rgba(128,46,56,0.18) 45%, rgba(11,27,58,0) 75%)",
        decorHtml:
          '<svg viewBox="0 0 1920 880" width="1920" height="880">' +
            '<path d="M0 14 Q95 36 190 8" fill="none" stroke="rgba(252,240,218,0.45)" stroke-width="2"/>' +
            cucHoaMiFlowerSvg(28, 24, 13, false) +
            cucHoaMiFlowerSvg(58, 20, 10, true) +
            '<path d="M1730 8 Q1825 36 1920 14" fill="none" stroke="rgba(252,240,218,0.45)" stroke-width="2"/>' +
            cucHoaMiFlowerSvg(1892, 24, 13, false) +
            cucHoaMiFlowerSvg(1862, 20, 10, true) +
          '</svg>',
        particleSvg: function (i) {
          if (i % 2 === 0) {
            return '<svg viewBox="0 0 28 28" width="20" height="20">' + cucHoaMiFlowerSvg(14, 14, 11, false) + '</svg>';
          }
          return '<svg viewBox="0 0 24 24" width="17" height="17">' + cucHoaMiFlowerSvg(12, 12, 9.5, true) + '</svg>';
        },
        motion: "petal-breeze"
      };
    },

    classBannerHtml: function (ctx, c) {
      var cls = esc(ctx, (c && c.class_name) || "HEC");
      var arrive = !c || c.mode === "arrive";
      var msg = arrive
        ? "Mùa cúc họa mi tháng Mười chào đón lớp <b>" + cls + "</b> — gửi lời tri ân dịu dàng nhất tới các mẹ và các bà đang đưa con đi học!"
        : "Lớp <b>" + cls + "</b> tan học rồi — tối nay các con nhớ ôm mẹ, bà và tặng một lời chúc 20/10 thật ngọt ngào bằng tiếng Anh nhé!";
      return '<div class="hol-class-ribbon hol-womens2010-ribbon rise d1">' +
        '<span class="hol-womens2010-ribbon-ico">' + daisyPinSvg(24) + "</span>" +
        "<span>" + msg + "</span></div>";
    },

    tickerBits: function (ctx) {
      if (ctx && ctx.phase === "peak") {
        return [
          "<b>CHÚC MỪNG NGÀY PHỤ NỮ VIỆT NAM 20/10</b> Tri ân những người mẹ, người bà và các cô giáo luôn thắp lửa kiên nhẫn sau mỗi buổi học của con!",
          "<b>MÙA CÚC THU HÀ NỘI</b> Mỗi câu tiếng Anh tự tin của con hôm nay là bó hoa 20/10 đẹp nhất dành tặng mẹ và bà"
        ];
      }
      return [
        "<b>HƯỚNG VỀ NGÀY PHỤ NỮ VIỆT NAM 20/10</b> Cảm ơn các mẹ, các bà luôn âm thầm đồng hành đưa đón con mỗi chiều thu trên phố Láng",
        "<b>OCTOBER GRATITUDE AT HEC</b> Encouraging every student to share a warm English thank-you with Mum and Grandma tonight"
      ];
    },

    sceneHtml: function (ctx) {
      var isPeak = ctx && ctx.phase === "peak";
      var days = (ctx && ctx.daysToPeak > 0) ? ctx.daysToPeak : 0;
      var stars = pickFemaleFirstStars(ctx, 4);
      var q = pickQuote(ctx);

      var eyebrowTxt = isPeak
        ? "NGÀY PHỤ NỮ VIỆT NAM 20/10 · TRI ÂN MẸ, BÀ & CÔ GIÁO"
        : ("HƯỚNG VỀ NGÀY PHỤ NỮ VIỆT NAM 20/10" + (days > 0 ? (" · CÒN " + days + " NGÀY") : ""));

      var leadTxt = isPeak
        ? "To the Vietnamese mothers and grandmothers waiting quietly after work on Láng Street — every confident English sentence begins with your love and patience."
        : "As October daisies bloom across Hanoi, we honour the mothers, grandmothers, and female educators whose daily devotion nurtures every young reader.";

      var cameosHtml = "", i, st;
      for (i = 0; i < stars.length; i++) {
        st = stars[i];
        cameosHtml +=
          '<div class="hol-womens2010-cameo' + (i === stars.length - 1 ? " hol-womens2010-cameo-last" : "") + '" data-fx="pop" data-at="' + (14 + i * 6) + '">' +
            '<div class="hol-womens2010-cam-pic">' +
              photo(ctx, st, 68) +
              '<div class="hol-womens2010-daisy-pin">' + daisyPinSvg(28) + "</div>" +
            "</div>" +
            '<div class="hol-womens2010-cam-name">' + esc(ctx, st.name) + "</div>" +
            '<div class="hol-womens2010-cam-cls">' + starTag(ctx, st, "Bông cúc nhỏ") + "</div>" +
          "</div>";
      }

      return '<div class="hol-womens2010">' +
        '<div class="hol-womens2010-silk-bg">' + womens2010SilkBackdropSvg() + "</div>" +
        '<div class="hol-womens2010-inner">' +
          '<div class="hol-womens2010-scroll-wrap" data-fx="pop" data-at="4">' +
            '<div class="hol-womens2010-roller"></div>' +
            '<div class="hol-womens2010-scroll">' +
              '<div class="hol-womens2010-poem">' +
                "<div>" +
                  '<div class="hol-womens2010-eyebrow rise">' + esc(ctx, eyebrowTxt) + "</div>" +
                  '<div class="hol-womens2010-headline" data-fx="words" data-at="6">Người thắp lửa <span class="gold">kiên nhẫn</span> sau mỗi buổi học của con</div>' +
                  '<div class="hol-womens2010-lead rise d2">' + esc(ctx, leadTxt) + "</div>" +
                "</div>" +
                '<div class="hol-womens2010-floralline rise d3">' +
                  floralSprigSvg() +
                  "<span>Hương cúc thu Hà Nội · Kính chúc Mẹ, Bà và các Cô luôn bình an, rạng rỡ niềm vui</span>" +
                "</div>" +
              "</div>" +
              '<div class="hol-womens2010-quote-col">' +
                '<div class="hol-womens2010-q-kicker">TIẾNG LÒNG GIA ĐÌNH HEC · PARENT VOICE</div>' +
                '<div class="hol-womens2010-q-stars">★★★★★</div>' +
                '<div class="hol-womens2010-q-body">“' + esc(ctx, q.message) + "”</div>" +
                '<div class="hol-womens2010-q-who">— ' + esc(ctx, q.name) + ' <span class="hol-womens2010-q-rel">· ' + esc(ctx, q.relation) + "</span></div>" +
              "</div>" +
            "</div>" +
            '<div class="hol-womens2010-roller"></div>' +
          "</div>" +
          '<div class="hol-womens2010-lower">' +
            '<div class="hol-womens2010-cameos rise d2">' +
              '<div class="hol-womens2010-cam-hdr">' +
                "<span>✿ Những bông cúc nhỏ tỏa sáng tại HEC</span>" +
                "<span>Shining Voices Making Mum Proud</span>" +
              "</div>" +
              '<div class="hol-womens2010-cam-row">' + cameosHtml + "</div>" +
            "</div>" +
            '<div class="hol-womens2010-gift" data-fx="slide sheen nudge" data-at="20">' +
              '<div class="hol-womens2010-basket">' + daisyBasketSvg() + "</div>" +
              '<div class="hol-womens2010-gift-copy">' +
                '<div class="hol-womens2010-gift-kicker">Món quà tối nay · Say It to Mum &amp; Grandma</div>' +
                '<div class="hol-womens2010-gift-en">“Thank you for always believing in me. Happy Women’s Day!”</div>' +
                '<div class="hol-womens2010-gift-vi">Ra tới quầy lễ tân tối nay, con hãy ôm mẹ hoặc bà và tặng câu tiếng Anh thật ấm áp này nhé!</div>' +
              "</div>" +
            "</div>" +
          "</div>" +
        "</div>" +
      "</div>";
    }
  });

})(typeof window !== "undefined" ? window : this);

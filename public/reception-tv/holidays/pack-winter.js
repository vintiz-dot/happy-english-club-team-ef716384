/* HEC Reception TV — Winter & New-Year Bespoke Holiday Worlds (pack-winter.js)
 *
 * Strictly ES5 ONLY for LG 43UH610T webOS 3.0 (Chromium 38).
 * Registers 4 completely distinct exhibition worlds on window.HEC_HOLIDAY_PACKS:
 *   1. "christmas"       (Tier 1, Dec 10-26) — Candlelit Storybook Hearth & Living HEC Tree of Voices
 *   2. "solar_new_year"  (Tier 1, Dec 27-Jan 6) — Midnight-to-Dawn Gala Chronometer & 3-Pillar Monument
 *   3. "tet"             (Tier 1, Tet-14d..Mung 12) — Three-Act Hanoi Spring Courtyard & Hanging Cau Doi Do
 *   4. "valentines"      (Tier 3, Feb 12-14) — Handwritten Wax-Sealed Stationery Desk ("Letters of Kindness")
 */
(function (w) {
  "use strict";

  var packs = w.HEC_HOLIDAY_PACKS = w.HEC_HOLIDAY_PACKS || [];

  // ------------------------------------------------------------ defensive ES5 helpers
  function esc(ctx, s) {
    if (ctx && typeof ctx.esc === "function") return ctx.esc(s);
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fmt(ctx, n) {
    if (ctx && typeof ctx.fmt === "function") return ctx.fmt(n);
    return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function initialsOf(ctx, name) {
    if (ctx && typeof ctx.initials === "function") return ctx.initials(name);
    var p = String(name || "?").replace(/\s*\([^)]*\)\s*/g, " ").replace(/^\s+|\s+$/g, "").split(/\s+/);
    var last = p[p.length - 1] || "?";
    return (p.length > 1 ? p[0].charAt(0) : "") + last.charAt(0);
  }

  function photo(ctx, person, size) {
    if (ctx && typeof ctx.photo === "function") return ctx.photo(person, size);
    var px = size + "px";
    return '<div class="ph" style="width:' + px + ";height:" + px + '"><div class="ini" style="font-size:' +
      Math.round(size * 0.36) + 'px">' + esc(ctx, initialsOf(ctx, person && person.name)) + "</div></div>";
  }

  function shortGivenName(fullName) {
    var clean = String(fullName || "HEC Star").replace(/\s*\([^)]*\)\s*/g, " ").replace(/^\s+|\s+$/g, "");
    var parts = clean.split(/\s+/);
    if (parts.length <= 2) return clean;
    return parts[parts.length - 2] + " " + parts[parts.length - 1];
  }

  var FALLBACK_STARS = [
    { name: "Nguyễn Minh Anh", class_name: "Jupiter", points: 980 },
    { name: "Trần Gia Bảo", class_name: "SKY 1", points: 940 },
    { name: "Lê Khánh Linh", class_name: "Mars", points: 905 },
    { name: "Phạm Đức Huy", class_name: "Venus", points: 870 },
    { name: "Hoàng Thu Hà", class_name: "Neptune", points: 850 }
  ];

  function pickStars(ctx, n) {
    var raw = (ctx && typeof ctx.starsPick === "function" && ctx.starsPick(n)) || [];
    var out = [];
    var i;
    for (i = 0; i < raw.length && out.length < n; i++) {
      if (raw[i] && raw[i].name) out.push(raw[i]);
    }
    for (i = 0; out.length < n; i++) {
      out.push(FALLBACK_STARS[i % FALLBACK_STARS.length]);
    }
    return out;
  }

  function pickStats(ctx) {
    var cs = (ctx && typeof ctx.centreStats === "function" && ctx.centreStats()) || {};
    var fs = (ctx && ctx.feed && ctx.feed.stats) || {};
    return {
      students: cs.students || fs.students || 64,
      classes: cs.classes || fs.classes || 8,
      points: fs.points_this_month || 0,
      homework: fs.homework_this_month || 0,
      reviewCount: fs.review_count || 47,
      maxClassSize: fs.max_class_size || 12
    };
  }

  function pickQuote(ctx) {
    var q = (ctx && typeof ctx.quotePick === "function" && ctx.quotePick()) || null;
    if (q && q.message) return q;
    var fb = (ctx && ctx.feed && ctx.feed.feedback) || [];
    if (fb.length && fb[0] && fb[0].message) return fb[0];
    return null;
  }

  function classInfo(ctx, c) {
    var mode = (c && c.mode) || (ctx && ctx.focusMode) || "arrive";
    var rawName = (c && (c.class_name || c.name)) ||
      (ctx && typeof ctx.focusClass === "string" ? ctx.focusClass : (ctx && ctx.focusClass && ctx.focusClass.class_name)) ||
      "HEC";
    return {
      leave: mode === "leave",
      name: esc(ctx, rawName)
    };
  }

  // ==========================================================================
  // 1. CHRISTMAS SEASON ("christmas" — Tier 1, Dec 10-26)
  //    Candlelit Storybook Hearth & Living HEC Tree of Voices
  // ==========================================================================
  function xmasTreeSvg() {
    return '<svg class="xmas-tree-art" viewBox="0 0 716 800" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<defs>' +
        '<linearGradient id="xmasArchBrass" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0%" stop-color="#ffe7a8"/><stop offset="50%" stop-color="#d8a74a"/><stop offset="100%" stop-color="#8b601c"/>' +
        '</linearGradient>' +
        '<linearGradient id="xmasBoughDeep" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="#1e6b50"/><stop offset="100%" stop-color="#0b3628"/>' +
        '</linearGradient>' +
        '<linearGradient id="xmasBoughMid" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="#2a8665"/><stop offset="100%" stop-color="#124a37"/>' +
        '</linearGradient>' +
        '<radialGradient id="xmasStarHalo" cx="50%" cy="50%" r="50%">' +
          '<stop offset="0%" stop-color="#fff4c8" stop-opacity="0.9"/><stop offset="45%" stop-color="#f5c96b" stop-opacity="0.32"/><stop offset="100%" stop-color="#f5c96b" stop-opacity="0"/>' +
        '</radialGradient>' +
      '</defs>' +
      /* Gothic brass cathedral arch frame */
      '<path d="M18,782 L18,360 A340,340 0 0,1 698,360 L698,782" fill="none" stroke="url(#xmasArchBrass)" stroke-width="3" stroke-opacity="0.52"/>' +
      '<path d="M34,772 L34,362 A324,324 0 0,1 682,362 L682,772" fill="none" stroke="#f5d488" stroke-width="1" stroke-dasharray="6,6" stroke-opacity="0.35"/>' +
      /* Hanging Victorian brass lanterns left & right */
      '<line x1="118" y1="92" x2="118" y2="176" stroke="#e9c16d" stroke-width="2"/>' +
      '<circle cx="118" cy="198" r="46" fill="url(#xmasStarHalo)"/>' +
      '<polygon points="104,176 132,176 138,214 98,214" fill="#ffb84d" fill-opacity="0.38" stroke="#f5d282" stroke-width="2"/>' +
      '<rect x="108" y="170" width="20" height="6" rx="2" fill="#e5ba62"/>' +
      '<circle cx="118" cy="197" r="7" fill="#fff6d6"/>' +
      '<line x1="598" y1="92" x2="598" y2="176" stroke="#e9c16d" stroke-width="2"/>' +
      '<circle cx="598" cy="198" r="46" fill="url(#xmasStarHalo)"/>' +
      '<polygon points="584,176 612,176 618,214 578,214" fill="#ffb84d" fill-opacity="0.38" stroke="#f5d282" stroke-width="2"/>' +
      '<rect x="588" y="170" width="20" height="6" rx="2" fill="#e5ba62"/>' +
      '<circle cx="598" cy="197" r="7" fill="#fff6d6"/>' +
      /* Trunk & stacked English storybooks at base */
      '<rect x="328" y="618" width="60" height="84" rx="8" fill="#522c1b" stroke="#8a5636" stroke-width="2"/>' +
      '<rect x="174" y="672" width="136" height="24" rx="5" fill="#8b1e24" stroke="#f0c873" stroke-width="1.5"/>' +
      '<rect x="190" y="650" width="114" height="22" rx="5" fill="#1d4d73" stroke="#f0c873" stroke-width="1.5"/>' +
      '<rect x="408" y="668" width="142" height="26" rx="5" fill="#21573f" stroke="#f0c873" stroke-width="1.5"/>' +
      '<rect x="422" y="646" width="116" height="22" rx="5" fill="#7a283b" stroke="#f0c873" stroke-width="1.5"/>' +
      /* Sculpted 4-layer Evergreen Fir Silhouette */
      '<polygon points="358,340 82,638 634,638" fill="url(#xmasBoughDeep)" stroke="#389b76" stroke-width="1.5"/>' +
      '<polygon points="358,244 122,520 594,520" fill="url(#xmasBoughMid)" stroke="#47ad86" stroke-width="1.5"/>' +
      '<polygon points="358,158 172,392 544,392" fill="url(#xmasBoughDeep)" stroke="#52ba92" stroke-width="1.5"/>' +
      '<polygon points="358,92 232,262 484,262" fill="url(#xmasBoughMid)" stroke="#68cc9f" stroke-width="1.5"/>' +
      /* Sweeping golden bead garlands across boughs */
      '<path d="M238,252 Q358,302 478,252" fill="none" stroke="#f6d588" stroke-width="3" stroke-dasharray="4,8"/>' +
      '<path d="M178,382 Q358,452 538,382" fill="none" stroke="#f6d588" stroke-width="3.2" stroke-dasharray="4,9"/>' +
      '<path d="M126,512 Q358,596 590,512" fill="none" stroke="#f6d588" stroke-width="3.5" stroke-dasharray="5,9"/>' +
      /* Tiny warm candle lights nestled in branches */
      '<circle cx="288" cy="242" r="5" fill="#fff2c2"/><circle cx="430" cy="240" r="5" fill="#fff2c2"/>' +
      '<circle cx="256" cy="378" r="5.5" fill="#ffdf8e"/><circle cx="462" cy="378" r="5.5" fill="#ffdf8e"/>' +
      '<circle cx="282" cy="526" r="6" fill="#fff2c2"/><circle cx="434" cy="526" r="6" fill="#fff2c2"/>' +
      '<circle cx="358" cy="456" r="6" fill="#ff6b6b"/><circle cx="212" cy="456" r="5" fill="#ff6b6b"/><circle cx="504" cy="456" r="5" fill="#ff6b6b"/>' +
      /* Bethlehem Brass Star crowning the tree */
      '<circle cx="358" cy="96" r="54" fill="url(#xmasStarHalo)"/>' +
      '<polygon points="358,52 368,84 402,96 368,108 358,140 348,108 314,96 348,84" fill="#ffe79e" stroke="#d89e38" stroke-width="2"/>' +
      '<polygon points="358,70 365,89 384,96 365,103 358,122 351,103 332,96 351,89" fill="#ffffff"/>' +
    '</svg>';
  }

  function xmasHollySvg(size) {
    var s = size || 44;
    return '<svg viewBox="0 0 64 64" width="' + s + '" height="' + s + '" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<path d="M12,38 C14,22 26,18 32,28 C26,38 18,44 12,38 Z" fill="#2a8c65" stroke="#f5d17f" stroke-width="2"/>' +
      '<path d="M52,38 C50,22 38,18 32,28 C38,38 46,44 52,38 Z" fill="#1f6e4f" stroke="#f5d17f" stroke-width="2"/>' +
      '<circle cx="32" cy="30" r="7" fill="#d9383f" stroke="#ffe7ad" stroke-width="1.5"/>' +
      '<circle cx="25" cy="38" r="6" fill="#b8232a" stroke="#ffe7ad" stroke-width="1.5"/>' +
      '<circle cx="39" cy="38" r="6" fill="#c92d35" stroke="#ffe7ad" stroke-width="1.5"/>' +
    '</svg>';
  }

  packs.push({
    id: "christmas",
    tier: 1,
    nameEn: "Christmas Season",
    nameVi: "Mùa Giáng Sinh",
    secs: 1.4,
    sceneTitle: function (ctx) {
      var ph = (ctx && ctx.phase) || "buildup";
      if (ph === "peak") return ["Merry Christmas · Peace & Story", "Giáng Sinh An Lành Tại HEC"];
      if (ph === "return") return ["Boxing Day Glow · Winter Reading", "Dư Âm Mùa Giáng Sinh"];
      return ["Yuletide Hearth · Hanoi Winter", "Mùa Giáng Sinh Ấm Áp"];
    },
    pillHtml: function (ctx) {
      var ph = (ctx && ctx.phase) || "buildup";
      var star = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12,1 15,9 23,12 15,15 12,23 9,15 1,12 9,9" fill="#ffd984"/></svg>';
      if (ph === "peak") return '<span class="hol-christmas hol-pill">' + star + "<b>Giáng Sinh An Lành</b> &middot; Noel</span>";
      if (ph === "return") return '<span class="hol-christmas hol-pill">' + star + "<b>Boxing Day</b> &middot; 26/12</span>";
      var d = ctx && typeof ctx.daysToPeak === "number" && ctx.daysToPeak > 0 ? " &middot; " + ctx.daysToPeak + "d" : "";
      return '<span class="hol-christmas hol-pill">' + star + "<b>Mùa Giáng Sinh</b>" + d + "</span>";
    },
    ambient: function () {
      return {
        stageClass: "hol-stage-christmas",
        tintCss: "radial-gradient(ellipse at 18% 15%, rgba(24,102,71,0.34) 0%, rgba(11,27,58,0) 56%), radial-gradient(ellipse at 85% 16%, rgba(196,48,54,0.24) 0%, rgba(226,192,120,0.14) 38%, rgba(11,27,58,0) 66%)",
        decorHtml: '<svg viewBox="0 0 1920 180" width="1920" height="180" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<path d="M0,0 Q130,68 270,12 Q160,18 0,0 Z" fill="#185a43" fill-opacity="0.55"/>' +
          '<path d="M1920,0 Q1790,68 1650,12 Q1760,18 1920,0 Z" fill="#185a43" fill-opacity="0.55"/>' +
          '<circle cx="48" cy="24" r="6" fill="#d9383f" fill-opacity="0.8"/><circle cx="64" cy="20" r="5" fill="#f5cf7b" fill-opacity="0.85"/>' +
          '<circle cx="1872" cy="24" r="6" fill="#d9383f" fill-opacity="0.8"/><circle cx="1856" cy="20" r="5" fill="#f5cf7b" fill-opacity="0.85"/>' +
        '</svg>',
        particleSvg: function (i) {
          if (i % 3 === 0) {
            return '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><polygon points="10,1 12.5,7.5 19,10 12.5,12.5 10,19 7.5,12.5 1,10 7.5,7.5" fill="#ffe7a3" fill-opacity="0.82"/></svg>';
          }
          return '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">' +
            '<g stroke="#eef7ff" stroke-width="1.8" stroke-linecap="round" opacity="0.8">' +
              '<line x1="12" y1="2" x2="12" y2="22"/><line x1="3.3" y1="7" x2="20.7" y2="17"/><line x1="20.7" y1="7" x2="3.3" y2="17"/>' +
            '</g><circle cx="12" cy="12" r="2.2" fill="#ffffff"/></svg>';
        },
        motion: "drift-down"
      };
    },
    classBannerHtml: function (ctx, c) {
      var ci = classInfo(ctx, c);
      var ph = (ctx && ctx.phase) || "buildup";
      var tag = ph === "peak" ? "Merry Christmas" : (ph === "return" ? "Boxing Day" : "Yuletide Warmth");
      var vi = ci.leave
        ? "Lớp " + ci.name + " hoàn thành buổi học thật ấm áp — ba mẹ và con mặc ấm trên đường về nhé!"
        : "Chào đón lớp " + ci.name + " bước vào không gian Giáng Sinh ấm áp tiếng Anh tại HEC!";
      var en = ci.leave
        ? "Warm winter applause, Class " + ci.name + "! Bundle up warm & share one English Christmas wish on the ride home."
        : "Warm seasonal greetings, Class " + ci.name + "! Step out of the Hanoi chill into stories and lively English.";
      return '<div class="hol-class-ribbon hol-christmas hol-banner rise d1">' +
        '<div class="xmas-ban-left"><div class="xmas-ban-ico">' + xmasHollySvg(44) + '</div>' +
          '<div class="xmas-ban-txt"><div class="xmas-ban-vi">' + vi + '</div><div class="xmas-ban-en">' + en + '</div></div></div>' +
        '<div class="xmas-ban-tag">' + esc(ctx, tag) + '</div></div>';
    },
    tickerBits: function (ctx) {
      var ph = (ctx && ctx.phase) || "buildup";
      if (ph === "peak") {
        return [
          "<b>Giáng Sinh An Lành</b> Chúc mọi gia đình HEC một mùa Noel ấm áp tiếng cười và những trang sách hay",
          "<b>Merry Christmas</b> Every confident English sentence your child speaks is the brightest gift of the season"
        ];
      }
      if (ph === "return") {
        return [
          "<b>Boxing Day Glow</b> Giữ ấm niềm vui đọc sách tiếng Anh trong những ngày cuối tháng 12 tại Đống Đa",
          "<b>Winter Reading</b> Small Common Core ELA classes where every child is heard by name"
        ];
      }
      return [
        "<b>Mùa Giáng Sinh HEC</b> Cảm ơn ba mẹ giữa tối đông Hà Nội se lạnh vẫn bền bỉ đồng hành cùng con đến lớp",
        "<b>Ride-Home Spark</b> Hỏi con tối nay: “Nếu tặng một lời chúc Giáng Sinh bằng tiếng Anh, con muốn tặng ai?”"
      ];
    },
    sceneHtml: function (ctx) {
      var ph = (ctx && ctx.phase) || "buildup";
      var stars = pickStars(ctx, 5);
      var st = pickStats(ctx);
      var days = ctx && typeof ctx.daysToPeak === "number" ? Math.max(1, ctx.daysToPeak) : 2;

      var ornaments = "";
      for (var i = 0; i < 5; i++) {
        var s = stars[i];
        ornaments += '<div class="xmas-orn xmas-orn-' + i + '" data-fx="pop hop" data-at="' + (10 + i * 4) + '">' +
          '<div class="xmas-orn-cord"></div><div class="xmas-orn-cap"></div>' +
          '<div class="xmas-orn-ball">' + photo(ctx, s, 64) + '</div>' +
          '<div class="xmas-orn-plate">' +
            '<div class="xmas-orn-nm">' + esc(ctx, shortGivenName(s.name)) + '</div>' +
            '<div class="xmas-orn-cls">' + esc(ctx, s.class_name || "HEC") + '</div>' +
          '</div></div>';
      }

      var chapterTag, titleHtml, subLine, bellHtml, proseVi, proseEn, signTxt, sparkVi, sparkEn;
      if (ph === "peak") {
        chapterTag = "24–25 December · Đêm Hội Giáng Sinh";
        titleHtml = 'Giáng Sinh <span class="gold">An Lành</span> Bên Mọi Mái Nhà HEC';
        subLine = "Merry Christmas to our Hanoi readers, speakers, and devoted families";
        bellHtml = '<div class="xmas-bell-seal" data-fx="stamp" data-from="1.6" data-at="14">' +
          '<div class="xmas-bell-num">25</div><div class="xmas-bell-lbl">December</div><div class="xmas-bell-vi">Lễ Giáng Sinh</div></div>';
        proseVi = "Món quà Giáng Sinh lấp lánh nhất không nằm dưới gốc thông, mà là khoảnh khắc con tự tin mở trang sách, cất tiếng thảo luận và kể lại câu chuyện của riêng mình bằng tiếng Anh.";
        proseEn = "The brightest gift under any tree is hearing your child open a real book and speak their own thoughts aloud with warmth and courage.";
        signTxt = "Thân gửi từng gia đình HEC tại 242 Đường Láng · With holiday gratitude";
        sparkVi = "Tối nay cả nhà cùng chúc nhau: “Merry Christmas! May our home be warm with stories and laughter!”";
        sparkEn = "Say tonight's Christmas blessing together on the ride home along Láng Street.";
      } else if (ph === "return") {
        chapterTag = "26 December · Boxing Day Story Glow";
        titleHtml = 'Dư Âm Giáng Sinh Bên <span class="gold">Trang Sách</span> Mở';
        subLine = "Cozy Boxing Day reading and unhurried winter curiosity at HEC";
        bellHtml = '<div class="xmas-bell-seal" data-fx="stamp" data-from="1.6" data-at="14">' +
          '<div class="xmas-bell-num">26</div><div class="xmas-bell-lbl">Boxing Day</div><div class="xmas-bell-vi">Ấm Áp Đọc Sách</div></div>';
        proseVi = "Sau đêm hội rộn ràng, những buổi học cuối tháng Chạp là khoảng lặng ấm áp để các con đọc sâu hơn, viết chắc hơn và khép lại năm cũ bằng niềm vui thật sự với ngôn từ.";
        proseEn = "At Great British and American hearths, Dec 26 is for unwrapping new books — right how our young Hanoi scholars spend their winter evening.";
        signTxt = "Chuẩn Common Core ELA Hoa Kỳ · Đọc hiểu, viết và phản biện";
        sparkVi = "Trên xe về nhà, ba mẹ hỏi con: “What was your favourite moment of this Christmas week?”";
        sparkEn = "One warm question turns the ride home into effortless real-life English.";
      } else {
        chapterTag = "Hanoi Winter Hearth · Tháng 12 Ấm Áp";
        titleHtml = 'Ánh Đèn Ấm Giữa <span class="gold">Đêm Đông</span> Hà Nội';
        subLine = "Warm classroom light & grateful hearts for our Láng Street families";
        bellHtml = '<div class="xmas-bell-seal" data-fx="pop" data-at="12">' +
          '<div class="xmas-bell-num" data-fx="count" data-at="16">' + esc(ctx, String(days)) + '</div>' +
          '<div class="xmas-bell-lbl">' + (days === 1 ? "Sleep to Noel" : "Sleeps to Noel") + '</div>' +
          '<div class="xmas-bell-vi">Đếm ngược Giáng Sinh</div></div>';
        proseVi = "Cảm ơn ba mẹ giữa gió lạnh tháng 12 trên đường Láng vẫn kiên nhẫn mặc ấm, chở con đến từng buổi học. Vòng tay ấm của mẹ cha hôm nay chính là đôi cánh để con tự tin bước ra thế giới.";
        proseEn = "To every parent waiting in reception on chilly Hanoi evenings: your quiet devotion is the truest gift behind every brave English word your child speaks.";
        signTxt = "Lời tri ân từ thầy cô HEC gửi tới ba mẹ và ông bà · 242 Đường Láng";
        sparkVi = "Trên đường về tối nay, ba mẹ thử hỏi con: “If you gave one gift of kindness in English, who would it be for?”";
        sparkEn = "Ask your child on the motorbike ride home — hear their English come alive!";
      }

      var cornerHolly = '<svg class="xmas-book-filigree" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
        '<path d="M110,10 Q60,12 18,10" fill="none" stroke="#f0c873" stroke-width="1.5" stroke-opacity="0.5"/>' +
        '<path d="M110,10 Q108,60 110,102" fill="none" stroke="#f0c873" stroke-width="1.5" stroke-opacity="0.5"/>' +
        '<circle cx="104" cy="16" r="5" fill="#d9383f"/><circle cx="94" cy="14" r="4" fill="#f5cf7b"/><circle cx="106" cy="26" r="4" fill="#f5cf7b"/>' +
      '</svg>';

      return '<div class="hol-christmas hol-scene">' +
        /* Left Wing: Living Evergreen Tree of Voices */
        '<div class="xmas-tree-wing" data-fx="slide" data-at="4">' +
          xmasTreeSvg() +
          '<div class="xmas-arch-crown"><span class="xmas-arch-pill">HEC Tree of Voices &middot; Cây Thông Giọng Nói</span></div>' +
          ornaments +
          '<div class="xmas-tree-plaque rise d3">' +
            '<div><div class="xmas-plaque-t">Mỗi Ngôi Sao Là Một Giọng Đọc</div><div class="xmas-plaque-s">Live HEC readers shining on our winter boughs</div></div>' +
            xmasHollySvg(38) +
          '</div>' +
        '</div>' +
        /* Right Wing: Open Mahogany & Emerald Storybook Spread */
        '<div class="xmas-book-wing" data-fx="slide" data-at="8">' +
          cornerHolly +
          '<div class="xmas-book-head">' +
            '<div class="xmas-head-copy">' +
              '<div class="xmas-chapter-tag rise d1">' + esc(ctx, chapterTag) + '</div>' +
              '<div class="xmas-title" data-fx="words" data-at="10">' + titleHtml + '</div>' +
              '<div class="xmas-sub rise d2">' + esc(ctx, subLine) + '</div>' +
            '</div>' +
            bellHtml +
          '</div>' +
          '<div class="xmas-rule"></div>' +
          '<div class="xmas-folio">' +
            '<div class="xmas-page-left rise d2">' +
              '<div>' +
                '<div class="xmas-kicker">Gửi Ba Mẹ Đón Đưa Mùa Đông &middot; For Our Families</div>' +
                '<div class="xmas-prose-vi">' + esc(ctx, proseVi) + '</div>' +
                '<div class="xmas-prose-en">' + esc(ctx, proseEn) + '</div>' +
              '</div>' +
              '<div class="xmas-sign">' + esc(ctx, signTxt) + '</div>' +
            '</div>' +
            '<div class="xmas-page-right rise d3">' +
              '<div class="xmas-kicker">Sổ Tay Mùa Đông &middot; Hearth Ledger</div>' +
              '<div class="xmas-ledger-row">' +
                '<div class="xmas-ledger-n" data-fx="count" data-at="18">' + fmt(ctx, st.students) + '</div>' +
                '<div class="xmas-ledger-l">Học sinh đang theo học<span>Active young readers in Hanoi</span></div>' +
              '</div>' +
              '<div class="xmas-ledger-row">' +
                '<div class="xmas-ledger-n" data-fx="count" data-at="22">' + fmt(ctx, st.maxClassSize) + '</div>' +
                '<div class="xmas-ledger-l">Sĩ số tối đa mỗi lớp<span>Small US Common Core ELA circles</span></div>' +
              '</div>' +
              '<div class="xmas-ledger-row last">' +
                '<div class="xmas-ledger-n">5.0&#9733;</div>' +
                '<div class="xmas-ledger-l">' + fmt(ctx, st.reviewCount) + ' đánh giá phụ huynh<span>Verified family trust on KiddiHub</span></div>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<div class="xmas-mantel-spark" data-fx="pop sheen" data-at="24">' +
            '<div class="xmas-spark-badge">' + xmasHollySvg(52) + '</div>' +
            '<div class="xmas-spark-body">' +
              '<div class="xmas-spark-eyebrow">Câu Chuyện Nhỏ Trên Đường Về &middot; Ride-Home Family Spark</div>' +
              '<div class="xmas-spark-vi">' + esc(ctx, sparkVi) + '</div>' +
              '<div class="xmas-spark-en">' + esc(ctx, sparkEn) + '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    }
  });

  // ==========================================================================
  // 2. SOLAR NEW YEAR ("solar_new_year" — Tier 1, Dec 27-Jan 6)
  //    Midnight-to-Dawn Gala Chronometer & Three-Pillar Monument of Milestones
  // ==========================================================================
  function snyTargetYear(ctx) {
    var y = (ctx && ctx.year) || 2027;
    var today = (ctx && ctx.today) || "";
    if (today && today.slice(5, 7) === "12") return parseInt(today.slice(0, 4), 10) + 1;
    if (today && today.slice(5, 7) === "01") return parseInt(today.slice(0, 4), 10);
    return (ctx && ctx.phase === "buildup" && y <= 2026) ? y + 1 : y;
  }

  function snyHorizonSvg() {
    return '<svg class="sny-skyline-svg" viewBox="0 0 1792 294" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<defs>' +
        '<radialGradient id="snyDawnGlow" cx="62%" cy="96%" r="58%">' +
          '<stop offset="0%" stop-color="#ffe196" stop-opacity="0.46"/><stop offset="48%" stop-color="#6cc6ff" stop-opacity="0.14"/><stop offset="100%" stop-color="#06112b" stop-opacity="0"/>' +
        '</radialGradient>' +
        '<linearGradient id="snyBridgeGold" x1="0" y1="0" x2="1" y2="0">' +
          '<stop offset="0%" stop-color="#f6d688" stop-opacity="0.08"/><stop offset="50%" stop-color="#f6d688" stop-opacity="0.42"/><stop offset="100%" stop-color="#9fe0ff" stop-opacity="0.12"/>' +
        '</linearGradient>' +
      '</defs>' +
      '<rect x="0" y="0" width="1792" height="294" fill="url(#snyDawnGlow)"/>' +
      /* Geometric champagne starburst fireworks over Hanoi */
      '<g stroke="#ffe39c" stroke-width="1.6" stroke-opacity="0.58">' +
        '<line x1="930" y1="24" x2="930" y2="96"/><line x1="894" y1="60" x2="966" y2="60"/>' +
        '<line x1="905" y1="35" x2="955" y2="85"/><line x1="955" y1="35" x2="905" y2="85"/>' +
      '</g>' +
      '<circle cx="930" cy="60" r="6" fill="#fff7dc"/>' +
      '<g stroke="#9fe0ff" stroke-width="1.5" stroke-opacity="0.5">' +
        '<line x1="1180" y1="34" x2="1180" y2="114"/><line x1="1140" y1="74" x2="1220" y2="74"/>' +
        '<line x1="1152" y1="46" x2="1208" y2="102"/><line x1="1208" y1="46" x2="1152" y2="102"/>' +
      '</g>' +
      '<circle cx="1180" cy="74" r="5.5" fill="#e6f7ff"/>' +
      '<g stroke="#f6d688" stroke-width="1.4" stroke-opacity="0.45">' +
        '<line x1="1390" y1="18" x2="1390" y2="78"/><line x1="1360" y1="48" x2="1420" y2="48"/>' +
        '<line x1="1369" y1="27" x2="1411" y2="69"/><line x1="1411" y1="27" x2="1369" y2="69"/>' +
      '</g>' +
      /* Hanoi architectural horizon: Long Bien arches & Thap Rua silhouette */
      '<path d="M0,276 Q140,224 280,276 Q420,224 560,276 Q700,224 840,276" fill="none" stroke="url(#snyBridgeGold)" stroke-width="2.5"/>' +
      '<polygon points="1030,278 1068,278 1062,248 1036,248" fill="#142952" stroke="#f6d688" stroke-width="1.2" stroke-opacity="0.55"/>' +
      '<polygon points="1033,248 1065,248 1058,228 1040,228" fill="#183263" stroke="#f6d688" stroke-width="1.2" stroke-opacity="0.55"/>' +
      '<polygon points="1049,212 1030,228 1068,228" fill="#f6d688" fill-opacity="0.55"/>' +
      '<line x1="0" y1="278" x2="1792" y2="278" stroke="#f6d688" stroke-width="1.5" stroke-opacity="0.38"/>' +
    '</svg>';
  }

  function snyDialSvg(yr, isBuildup) {
    /* Buildup: hands at 11:57 approaching midnight; Peak/Return: radiant 12:00 dawn sun */
    var minHand = isBuildup ? '<line x1="119" y1="119" x2="104" y2="54" stroke="#9fe0ff" stroke-width="3" stroke-linecap="round"/>' :
      '<line x1="119" y1="119" x2="119" y2="48" stroke="#ffe59e" stroke-width="3.5" stroke-linecap="round"/>';
    var hrHand = '<line x1="119" y1="119" x2="119" y2="68" stroke="#ffe094" stroke-width="4.5" stroke-linecap="round"/>';
    return '<svg viewBox="0 0 238 238" width="238" height="238" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<circle cx="119" cy="119" r="110" fill="#071636" fill-opacity="0.88" stroke="#f6d688" stroke-width="2.5"/>' +
      '<circle cx="119" cy="119" r="96" fill="none" stroke="#9fe0ff" stroke-width="1.2" stroke-dasharray="4,8" stroke-opacity="0.65"/>' +
      '<circle cx="119" cy="119" r="82" fill="none" stroke="#f6d688" stroke-width="1" stroke-opacity="0.4"/>' +
      '<line x1="119" y1="16" x2="119" y2="30" stroke="#ffe39e" stroke-width="3"/>' +
      '<line x1="119" y1="208" x2="119" y2="222" stroke="#f6d688" stroke-width="2"/>' +
      '<line x1="16" y1="119" x2="30" y2="119" stroke="#f6d688" stroke-width="2"/>' +
      '<line x1="208" y1="119" x2="222" y2="119" stroke="#f6d688" stroke-width="2"/>' +
      hrHand + minHand +
      '<circle cx="119" cy="119" r="7" fill="#ffe59e" stroke="#071636" stroke-width="2"/>' +
      '<rect x="59" y="144" width="120" height="36" rx="18" fill="#102959" stroke="#f6d688" stroke-width="1.6"/>' +
      '<text x="119" y="169" text-anchor="middle" fill="#ffe39e" font-family="Playfair Display, Georgia, serif" font-size="22" font-weight="800">' + yr + '</text>' +
    '</svg>';
  }

  function snyStarburstIcon(size) {
    var s = size || 44;
    return '<svg viewBox="0 0 48 48" width="' + s + '" height="' + s + '" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<polygon points="24,2 28,18 44,24 28,30 24,46 20,30 4,24 20,18" fill="#ffe094"/>' +
      '<polygon points="24,10 27,21 38,24 27,27 24,38 21,27 10,24 21,21" fill="#9fe0ff"/>' +
    '</svg>';
  }

  packs.push({
    id: "solar_new_year",
    tier: 1,
    nameEn: "New Year Celebration",
    nameVi: "Tết Dương Lịch",
    secs: 1.4,
    sceneTitle: function (ctx) {
      var yr = snyTargetYear(ctx);
      var ph = (ctx && ctx.phase) || "peak";
      if (ph === "buildup") return ["Year-End Chronicle · Toward " + yr, "Tự Hào Hành Trình Cuối Năm"];
      if (ph === "return") return ["New Year Chapter · " + yr, "Khởi Đầu Mới Rực Rỡ " + yr];
      return ["Happy New Year " + yr + " · First Dawn", "Chúc Mừng Năm Mới " + yr];
    },
    pillHtml: function (ctx) {
      var yr = snyTargetYear(ctx);
      var ph = (ctx && ctx.phase) || "peak";
      var ico = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12,1 14.8,9.2 23,12 14.8,14.8 12,23 9.2,14.8 1,12 9.2,9.2" fill="#ffe094"/></svg>';
      if (ph === "buildup") return '<span class="hol-solar-ny hol-pill">' + ico + "<b>Đón Năm Mới " + esc(ctx, String(yr)) + "</b></span>";
      return '<span class="hol-solar-ny hol-pill">' + ico + "<b>Happy New Year " + esc(ctx, String(yr)) + "</b></span>";
    },
    ambient: function () {
      return {
        stageClass: "hol-stage-solar-ny",
        tintCss: "radial-gradient(ellipse at 50% 0%, rgba(246,214,136,0.28) 0%, rgba(127,216,255,0.14) 42%, rgba(11,27,58,0) 68%)",
        decorHtml: '<svg viewBox="0 0 1920 160" width="1920" height="160" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<g stroke="#f6d688" stroke-opacity="0.32" stroke-width="1.4" fill="none">' +
            '<path d="M0,120 A120,120 0 0,0 120,0"/><path d="M0,84 A84,84 0 0,0 84,0"/>' +
            '<path d="M1920,120 A120,120 0 0,1 1800,0"/><path d="M1920,84 A84,84 0 0,1 1836,0"/>' +
          '</g>' +
        '</svg>',
        particleSvg: function (i) {
          if (i % 2 === 0) {
            return '<svg viewBox="0 0 18 18" width="15" height="15" aria-hidden="true"><polygon points="9,1 11.4,6.6 17,9 11.4,11.4 9,17 6.6,11.4 1,9 6.6,6.6" fill="#ffe39c" fill-opacity="0.86"/></svg>';
          }
          return '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><circle cx="8" cy="8" r="5" fill="none" stroke="#9fe0ff" stroke-width="1.6" stroke-opacity="0.78"/></svg>';
        },
        motion: "float-up"
      };
    },
    classBannerHtml: function (ctx, c) {
      var ci = classInfo(ctx, c);
      var yr = snyTargetYear(ctx);
      var ph = (ctx && ctx.phase) || "peak";
      var vi, en;
      if (ph === "buildup") {
        vi = ci.leave
          ? "Lớp " + ci.name + " khép lại buổi học cuối năm thật tự hào — sẵn sàng đón năm " + yr + "!"
          : "Chào lớp " + ci.name + " — cùng hoàn thành những bài đọc và câu nói xuất sắc cuối năm!";
        en = ci.leave
          ? "Proud year-end finish, Class " + ci.name + "! Stepping into " + yr + " taller in confidence."
          : "Year-end lessons, Class " + ci.name + " — celebrate how far your English came this year!";
      } else {
        vi = ci.leave
          ? "Chúc mừng lớp " + ci.name + " mở màn năm " + yr + " đầy hứng khởi và tự tin!"
          : "Chúc Mừng Năm Mới " + yr + ", lớp " + ci.name + " — buổi học đầu năm bứt phá tiếng Anh!";
        en = ci.leave
          ? "Brilliant start to " + yr + ", Class " + ci.name + "! Keep this New Year reading momentum."
          : "Happy New Year " + yr + ", Class " + ci.name + "! First bold English discussions of the year.";
      }
      return '<div class="hol-class-ribbon hol-solar-ny hol-banner rise d1">' +
        '<div class="sny-ban-left"><div class="sny-ban-ico">' + snyStarburstIcon(44) + '</div>' +
          '<div><div class="sny-ban-vi">' + vi + '</div><div class="sny-ban-en">' + en + '</div></div></div>' +
        '<div class="sny-ban-yr">' + esc(ctx, String(yr)) + '</div></div>';
    },
    tickerBits: function (ctx) {
      var yr = snyTargetYear(ctx);
      var ph = (ctx && ctx.phase) || "peak";
      if (ph === "buildup") {
        return [
          "<b>Khép Lại Năm Cũ</b> Nhìn lại hành trình một năm con đọc sách thật, viết bài luận và tự tin thuyết trình tại HEC",
          "<b>Toward " + esc(ctx, String(yr)) + "</b> Cảm ơn từng gia đình Đống Đa đã tin tưởng lộ trình Common Core ELA bền vững"
        ];
      }
      return [
        "<b>Happy New Year " + esc(ctx, String(yr)) + "</b> Chúc các con và gia đình năm mới bình an, bền bỉ và rực rỡ trên hành trình ngôn ngữ",
        "<b>First Lessons of " + esc(ctx, String(yr)) + "</b> Mở đầu năm mới bằng thói quen đọc sách và đặt câu hỏi bằng tiếng Anh mỗi tuần"
      ];
    },
    sceneHtml: function (ctx) {
      var ph = (ctx && ctx.phase) || "peak";
      var isBuildup = ph === "buildup";
      var yr = snyTargetYear(ctx);
      var prevYr = yr - 1;
      var st = pickStats(ctx);
      var stars = pickStars(ctx, 3);
      var q = pickQuote(ctx);

      var eyebrow, headHtml, leadVi, leadEn, sparkVi, sparkEn;
      if (isBuildup) {
        eyebrow = "Year-End Gala Chronometer · Nhìn Lại Năm " + prevYr;
        headHtml = 'Nhìn Lại Một Năm Con <span class="gold">Lớn Lên</span> Từng Trang Sách';
        leadVi = "Trước thềm năm " + yr + ", niềm tự hào lớn nhất của ba mẹ và thầy cô HEC là thấy con đọc trọn những cuốn sách năm ngoái còn bỡ ngỡ.";
        leadEn = "As " + prevYr + " draws to a close in Hanoi, look how far our young readers, writers, and debaters have travelled.";
        sparkVi = "Tối nay ba mẹ hỏi con: “Chủ đề tiếng Anh nào đầu năm còn khó mà nay con đã nói trôi chảy?”";
        sparkEn = "Ask tonight: “What English book or skill felt hard in January that feels natural today?”";
      } else if (ph === "return") {
        eyebrow = "First Week of " + yr + " · Nhịp Bước Đầu Năm";
        headHtml = 'Những Trang Viết Đầu Tiên Của <span class="gold">Năm ' + esc(ctx, String(yr)) + '</span>';
        leadVi = "Chào đón các con trở lại lớp học đầu tháng Giêng — khởi đầu năm mới bằng sự đều đặn, tò mò và tiếng Anh dùng thật mỗi ngày.";
        leadEn = "Welcoming our Hanoi scholars into their first English discussions and essays of " + yr + ".";
        sparkVi = "Câu hỏi mở đầu năm " + yr + ": “Năm nay con muốn tự tin thuyết trình về chủ đề gì nhất?”";
        sparkEn = "New Year spark: “What brave new topic do you want to present in English in " + yr + "?”";
      } else {
        eyebrow = "1 January " + yr + " · Bình Minh Năm Mới Tại Hà Nội";
        headHtml = 'Chúc Mừng Năm Mới <span class="gold">' + esc(ctx, String(yr)) + '</span> &middot; Vững Bước Vươn Xa';
        leadVi = "Kính chúc mọi gia đình HEC một năm mới sức khỏe, ấm êm — nơi mỗi buổi học mở thêm cho con một chân trời tri thức rộng mở.";
        leadEn = "Happy New Year " + yr + " to every HEC student, parent, and grandparent walking this journey with us.";
        sparkVi = "Tối đầu năm cả nhà thử nói: “In " + yr + ", I am excited to read and discover more!”";
        sparkEn = "Share one exciting English wish together as " + yr + " begins.";
      }

      var starRows = "";
      for (var i = 0; i < 3; i++) {
        var s = stars[i];
        var pillTxt = s.said ? fmt(ctx, s.said) + " spoken" : (s.points ? fmt(ctx, s.points) + " pts" : "HEC Star");
        starRows += '<div class="sny-star-row" data-fx="row" data-at="' + (16 + i * 5) + '">' +
          photo(ctx, s, 54) +
          '<div class="sny-star-info">' +
            '<div class="sny-star-nm">' + esc(ctx, s.name) + '</div>' +
            '<div class="sny-star-cls">' + esc(ctx, s.class_name || "Common Core ELA") + '</div>' +
          '</div>' +
          '<div class="sny-star-pill">' + esc(ctx, pillTxt) + '</div>' +
        '</div>';
      }

      var quoteHtml;
      if (q && q.message) {
        quoteHtml = '<div class="sny-quote-box">' +
          '<div class="sny-quote-txt">&ldquo;' + esc(ctx, q.message) + '&rdquo;</div>' +
          '<div class="sny-quote-who">' + esc(ctx, q.name || "Phụ huynh HEC") + ' &middot; Phụ huynh Hà Nội</div>' +
        '</div>';
      } else {
        quoteHtml = '<div class="sny-quote-box">' +
          '<div class="sny-quote-txt">5.0&#9733; từ ' + fmt(ctx, st.reviewCount) + ' đánh giá phụ huynh trên KiddiHub — lớp học tối đa ' + fmt(ctx, st.maxClassSize) + ' học sinh theo chuẩn ELA Hoa Kỳ tại Đống Đa.</div>' +
          '<div class="sny-quote-who">Niềm tin từ các gia đình HEC &middot; 242 Đường Láng</div>' +
        '</div>';
      }

      return '<div class="hol-solar-ny hol-scene">' +
        /* Top Panoramic Horizon & Gala Chronometer */
        '<div class="sny-horizon" data-fx="pop" data-at="4">' +
          snyHorizonSvg() +
          '<div class="sny-hor-copy">' +
            '<div class="sny-eyebrow rise d1">' + esc(ctx, eyebrow) + '</div>' +
            '<div class="sny-headline" data-fx="words" data-at="8">' + headHtml + '</div>' +
            '<div class="sny-hor-lead rise d2">' + esc(ctx, leadVi) + '<span class="sny-hor-en">' + esc(ctx, leadEn) + '</span></div>' +
          '</div>' +
          '<div class="sny-dial-wrap rise d2">' + snyDialSvg(esc(ctx, String(yr)), isBuildup) + '</div>' +
        '</div>' +
        /* Lower 3-Pillar Monument of Milestones */
        '<div class="sny-monument">' +
          /* Pillar I */
          '<div class="sny-pillar" data-fx="slide" data-at="10">' +
            '<div class="sny-cap"><div class="sny-roman">I</div><div><div class="sny-cap-t">Dấu Ấn Cộng Đồng Đọc</div><div class="sny-cap-s">Our Growing Hanoi Chorus</div></div></div>' +
            '<div class="sny-hero-stat">' +
              '<div class="sny-big-n" data-fx="count" data-at="16">' + fmt(ctx, st.students) + '</div>' +
              '<div class="sny-big-u">Học sinh đang theo học<span>Scholars reading &amp; debating</span></div>' +
            '</div>' +
            '<div class="sny-mini-grid">' +
              '<div class="sny-mini-box"><div class="sny-mini-n" data-fx="countup" data-at="20">' + fmt(ctx, st.classes) + '</div><div class="sny-mini-l">Lớp ELA &amp; IELTS đang mở</div></div>' +
              '<div class="sny-mini-box last"><div class="sny-mini-n">&le; ' + fmt(ctx, st.maxClassSize) + '</div><div class="sny-mini-l">Học sinh mỗi lớp nhỏ</div></div>' +
            '</div>' +
            '<div class="sny-ela-foot">Đọc sách thật, viết luận có rubric, thảo luận &amp; thuyết trình cùng giáo viên bản ngữ có chứng chỉ giảng dạy Hoa Kỳ.</div>' +
          '</div>' +
          /* Pillar II */
          '<div class="sny-pillar" data-fx="pop" data-at="14">' +
            '<div class="sny-cap"><div class="sny-roman">II</div><div><div class="sny-cap-t">Gương Mặt Bền Bỉ Tỏa Sáng</div><div class="sny-cap-s">Steady Weekly Trailblazers</div></div></div>' +
            '<div class="sny-stars-list">' + starRows + '</div>' +
            '<div class="sny-habit-note">Sự tự tin đến từ thói quen đều đặn mỗi tuần &middot; Fluency built week by week</div>' +
          '</div>' +
          /* Pillar III */
          '<div class="sny-pillar last" data-fx="slide sheen" data-at="18">' +
            '<div class="sny-cap"><div class="sny-roman">III</div><div><div class="sny-cap-t">Tiếng Lòng Phụ Huynh &amp; Ước Hẹn</div><div class="sny-cap-s">Family Voice &amp; Tonight\'s Spark</div></div></div>' +
            quoteHtml +
            '<div class="sny-spark-card">' +
              '<div class="sny-spark-tag">Gợi Mở Đầu Năm &middot; New Year Conversation</div>' +
              '<div class="sny-spark-vi">' + esc(ctx, sparkVi) + '</div>' +
              '<div class="sny-spark-en">' + esc(ctx, sparkEn) + '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    }
  });

  // ==========================================================================
  // 3. TET NGUYEN DAN & KHAI XUAN ("tet" — Tier 1, Tet-14d .. Mung 12)
  //    Three-Act Hanoi Spring Courtyard (San Xuan Ha Noi) & Cau Doi Do
  // ==========================================================================
  function tetPeachPavilionSvg() {
    return '<svg class="tet-blossom-art" viewBox="0 0 1292 428" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<defs>' +
        '<radialGradient id="tetLanternGlow" cx="50%" cy="50%" r="50%">' +
          '<stop offset="0%" stop-color="#ffe28c" stop-opacity="0.55"/><stop offset="100%" stop-color="#ffe28c" stop-opacity="0"/>' +
        '</radialGradient>' +
      '</defs>' +
      /* Sweeping Nhat Tan Peach Blossom (Hoa Dao) branch from top-right */
      '<path d="M1292,28 Q1140,54 1030,118 Q978,148 932,142" fill="none" stroke="#5b281c" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M1146,58 Q1090,12 1034,26" fill="none" stroke="#5b281c" stroke-width="3.2" stroke-linecap="round"/>' +
      '<path d="M1066,94 Q1092,142 1146,162" fill="none" stroke="#5b281c" stroke-width="3" stroke-linecap="round"/>' +
      /* Blooming 5-petal pink Hoa Dao clusters */
      '<g fill="#ff9eb5" stroke="#ffd8e2" stroke-width="1">' +
        '<circle cx="1032" cy="116" r="11"/><circle cx="1044" cy="108" r="9"/><circle cx="1024" cy="104" r="9"/>' +
        '<circle cx="1138" cy="56" r="12"/><circle cx="1152" cy="48" r="10"/><circle cx="1128" cy="44" r="9"/>' +
        '<circle cx="1042" cy="26" r="10"/><circle cx="1142" cy="160" r="10"/><circle cx="940" cy="142" r="9"/>' +
      '</g>' +
      '<circle cx="1034" cy="111" r="4" fill="#ffe282"/><circle cx="1140" cy="51" r="4.5" fill="#ffe282"/>' +
      '<circle cx="1042" cy="26" r="3.5" fill="#ffe282"/><circle cx="1142" cy="160" r="3.5" fill="#ffe282"/>' +
      /* Hanging red silk lantern on upper-right */
      '<line x1="1212" y1="0" x2="1212" y2="54" stroke="#f5cb6e" stroke-width="2"/>' +
      '<circle cx="1212" cy="86" r="56" fill="url(#tetLanternGlow)"/>' +
      '<ellipse cx="1212" cy="84" rx="28" ry="24" fill="#d92429" stroke="#f5cb6e" stroke-width="2.2"/>' +
      '<rect x="1198" y="56" width="28" height="6" rx="2" fill="#f5cb6e"/>' +
      '<rect x="1198" y="106" width="28" height="6" rx="2" fill="#f5cb6e"/>' +
      '<line x1="1212" y1="112" x2="1212" y2="142" stroke="#f5cb6e" stroke-width="2.5"/>' +
      /* Subtle imperial fretwork corners */
      '<path d="M18,54 L18,18 L54,18" fill="none" stroke="#f4ca6c" stroke-width="2" stroke-opacity="0.5"/>' +
      '<path d="M18,374 L18,410 L54,410" fill="none" stroke="#f4ca6c" stroke-width="2" stroke-opacity="0.5"/>' +
      '<path d="M1274,374 L1274,410 L1238,410" fill="none" stroke="#f4ca6c" stroke-width="2" stroke-opacity="0.5"/>' +
    '</svg>';
  }

  function tetZodiacMedallionSvg(lunarVi, animalEn) {
    var crest = String(lunarVi || "Xuân").split(/\s+/);
    var branch = crest[crest.length - 1] || "Xuân";
    return '<svg class="tet-zodiac-svg" viewBox="0 0 196 196" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<defs>' +
        '<radialGradient id="tetGoldSeal" cx="38%" cy="32%" r="65%">' +
          '<stop offset="0%" stop-color="#fff0b3"/><stop offset="52%" stop-color="#e5b34c"/><stop offset="100%" stop-color="#9b6918"/>' +
        '</radialGradient>' +
      '</defs>' +
      '<circle cx="98" cy="98" r="92" fill="#6b0d10" stroke="url(#tetGoldSeal)" stroke-width="4"/>' +
      '<circle cx="98" cy="98" r="80" fill="none" stroke="#f6d584" stroke-width="1.5" stroke-dasharray="5,5"/>' +
      '<circle cx="98" cy="98" r="66" fill="url(#tetGoldSeal)"/>' +
      '<circle cx="98" cy="98" r="56" fill="#7c1013" stroke="#ffe59c" stroke-width="1.8"/>' +
      '<text x="98" y="92" text-anchor="middle" fill="#ffe69e" font-family="Playfair Display, Georgia, serif" font-size="28" font-weight="800">' + branch + '</text>' +
      '<text x="98" y="118" text-anchor="middle" fill="#fff6df" font-family="Be Vietnam Pro, Arial, sans-serif" font-size="13" font-weight="700" letter-spacing="1.5">' + String(animalEn || "SPRING").toUpperCase() + '</text>' +
    '</svg>';
  }

  function tetTasselSvg() {
    return '<svg class="tet-tassel" viewBox="0 0 60 48" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<line x1="30" y1="0" x2="30" y2="12" stroke="#f4ca6c" stroke-width="3"/>' +
      '<polygon points="30,8 40,18 30,28 20,18" fill="none" stroke="#f4ca6c" stroke-width="2.2"/>' +
      '<line x1="24" y1="26" x2="20" y2="46" stroke="#f4ca6c" stroke-width="2"/>' +
      '<line x1="30" y1="28" x2="30" y2="47" stroke="#ffe39b" stroke-width="2.4"/>' +
      '<line x1="36" y1="26" x2="40" y2="46" stroke="#f4ca6c" stroke-width="2"/>' +
    '</svg>';
  }

  function tetLixiFlapSvg() {
    return '<svg class="tet-lixi-flap" viewBox="0 0 305 68" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<path d="M0,0 L305,0 L305,22 Q152.5,68 0,22 Z" fill="#630a0d" fill-opacity="0.55" stroke="#f4ca6c" stroke-width="1.6"/>' +
    '</svg>';
  }

  function tetBlossomIcon(size) {
    var s = size || 46;
    return '<svg viewBox="0 0 48 48" width="' + s + '" height="' + s + '" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<circle cx="24" cy="12" r="8" fill="#ff9eb5"/><circle cx="35" cy="20" r="8" fill="#ffb0c4"/>' +
      '<circle cx="31" cy="33" r="8" fill="#ff9eb5"/><circle cx="17" cy="33" r="8" fill="#ffb0c4"/>' +
      '<circle cx="13" cy="20" r="8" fill="#ff9eb5"/><circle cx="24" cy="23" r="5.5" fill="#ffe082"/>' +
    '</svg>';
  }

  function tetScrollHtml(ctx, coins, viLine, enLine, atFrame) {
    var cHtml = "";
    for (var i = 0; i < coins.length; i++) {
      cHtml += '<div class="tet-char-coin">' + esc(ctx, coins[i]) + '</div>';
    }
    return '<div class="tet-scroll-col" data-fx="slide" data-at="' + atFrame + '">' +
      '<div class="tet-roller"></div>' +
      '<div class="tet-scroll-body">' +
        '<div class="tet-scroll-medallions">' + cHtml + '</div>' +
        '<div><div class="tet-couplet-vi">' + esc(ctx, viLine) + '</div><div class="tet-couplet-en">' + esc(ctx, enLine) + '</div></div>' +
      '</div>' +
      '<div class="tet-roller"></div>' +
      tetTasselSvg() +
    '</div>';
  }

  packs.push({
    id: "tet",
    tier: 1,
    nameEn: "Lunar New Year & Khai Xuân",
    nameVi: "Tết Nguyên Đán & Khai Xuân",
    secs: 1.45,
    sceneTitle: function (ctx) {
      var ph = (ctx && ctx.phase) || "peak";
      var lunarVi = (ctx && ctx.lunarYearNameVi) || "Mới";
      if (ph === "buildup") {
        return [
          ctx && ctx.isOngTaoWeek ? "Kitchen Gods Week · Pre-Tết Reunion" : "Hanoi Spring Courtyard · Pre-Tết",
          ctx && ctx.isOngTaoWeek ? "Ông Công Ông Táo · Sum Họp" : "Sân Xuân Hà Nội · Đón Tết"
        ];
      }
      if (ph === "return") {
        return ["Khai Xuân Như Ý · First Words of Spring", "Khai Xuân · Khai Bút Đầu Năm"];
      }
      return ["Lunar New Year · Xuân " + lunarVi, "Tết Đoàn Viên · Xuân " + lunarVi];
    },
    pillHtml: function (ctx) {
      var ph = (ctx && ctx.phase) || "peak";
      var lunarVi = esc(ctx, (ctx && ctx.lunarYearNameVi) || "Mới");
      var fl = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="6" r="4" fill="#ff9eb5"/><circle cx="18" cy="10" r="4" fill="#ffb3c6"/><circle cx="15.5" cy="17" r="4" fill="#ff9eb5"/><circle cx="8.5" cy="17" r="4" fill="#ffb3c6"/><circle cx="6" cy="10" r="4" fill="#ff9eb5"/><circle cx="12" cy="12" r="3" fill="#ffe07d"/></svg>';
      if (ph === "buildup") {
        return '<span class="hol-tet hol-pill">' + fl + "<b>" + (ctx && ctx.isOngTaoWeek ? "23 Tháng Chạp" : "Đón Xuân " + lunarVi) + "</b></span>";
      }
      if (ph === "return") {
        return '<span class="hol-tet hol-pill">' + fl + "<b>Khai Xuân " + lunarVi + "</b></span>";
      }
      return '<span class="hol-tet hol-pill">' + fl + "<b>Xuân " + lunarVi + "</b></span>";
    },
    ambient: function () {
      return {
        stageClass: "hol-stage-tet",
        tintCss: "radial-gradient(ellipse at 50% 8%, rgba(196,28,32,0.36) 0%, rgba(226,192,120,0.20) 44%, rgba(11,27,58,0) 70%)",
        decorHtml: '<svg viewBox="0 0 1920 180" width="1920" height="180" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<line x1="74" y1="0" x2="74" y2="38" stroke="#f5cb6e" stroke-width="2"/>' +
          '<ellipse cx="74" cy="58" rx="22" ry="18" fill="#c91e23" stroke="#f5cb6e" stroke-width="2"/>' +
          '<line x1="74" y1="76" x2="74" y2="98" stroke="#f5cb6e" stroke-width="2"/>' +
          '<line x1="1846" y1="0" x2="1846" y2="38" stroke="#f5cb6e" stroke-width="2"/>' +
          '<ellipse cx="1846" cy="58" rx="22" ry="18" fill="#c91e23" stroke="#f5cb6e" stroke-width="2"/>' +
          '<line x1="1846" y1="76" x2="1846" y2="98" stroke="#f5cb6e" stroke-width="2"/>' +
        '</svg>',
        particleSvg: function (i) {
          if (i % 3 === 0) {
            return '<svg viewBox="0 0 18 18" width="15" height="15" aria-hidden="true"><circle cx="9" cy="9" r="6" fill="#ffd966" fill-opacity="0.82"/><rect x="6.5" y="6.5" width="5" height="5" fill="#9c1b1f"/></svg>';
          }
          var col = i % 2 === 0 ? "#ff9eb5" : "#ffd966";
          return '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M10,2 C14,6 15,12 10,18 C5,12 6,6 10,2 Z" fill="' + col + '" fill-opacity="0.84"/></svg>';
        },
        motion: "petal-breeze"
      };
    },
    classBannerHtml: function (ctx, c) {
      var ci = classInfo(ctx, c);
      var ph = (ctx && ctx.phase) || "peak";
      var lunarVi = esc(ctx, (ctx && ctx.lunarYearNameVi) || "Mới");
      var seal, vi, en;
      if (ph === "buildup") {
        seal = ctx && ctx.isOngTaoWeek ? "23 Tháng Chạp" : "Đón Xuân " + lunarVi;
        vi = ci.leave
          ? "Chúc gia đình lớp " + ci.name + " chuẩn bị Tết đầm ấm, về quê sum họp vạn dặm bình an!"
          : "Chào lớp " + ci.name + " trong những buổi học ấm áp khép lại năm âm lịch tại HEC!";
        en = ci.leave
          ? "Warm pre-Tết applause, Class " + ci.name + "! Wishing every family safe travels and joyful reunion."
          : "Warm year-end welcome, Class " + ci.name + "! Finishing the lunar year proud and confident.";
      } else if (ph === "return") {
        seal = "Khai Xuân " + lunarVi;
        vi = ci.leave
          ? "Lộc tri thức đầu xuân, lớp " + ci.name + " — mang những câu tiếng Anh khai bút đầy hứng khởi về nhà!"
          : "Khai Xuân Như Ý, lớp " + ci.name + "! Chào đón các con khai bút những lời tiếng Anh đầu tiên của mùa xuân!";
        en = ci.leave
          ? "Joyful Khai Xuân, Class " + ci.name + "! Carrying the first bright English words of spring home tonight."
          : "Happy Khai Xuân, Class " + ci.name + "! Welcome back for your first inspired English words of Spring " + lunarVi + ".";
      } else {
        seal = "Xuân " + lunarVi;
        vi = "Chúc Mừng Năm Mới Xuân " + lunarVi + ", lớp " + ci.name + " — An Khang, Thịnh Vượng, Học Giỏi!";
        en = "Happy Lunar New Year, Class " + ci.name + "! Wishing your family health, harmony, and bright stories.";
      }
      return '<div class="hol-class-ribbon hol-tet hol-banner rise d1">' +
        '<div class="tet-ban-left"><div class="tet-ban-ico">' + tetBlossomIcon(46) + '</div>' +
          '<div><div class="tet-ban-vi">' + vi + '</div><div class="tet-ban-en">' + en + '</div></div></div>' +
        '<div class="tet-ban-seal">' + seal + '</div></div>';
    },
    tickerBits: function (ctx) {
      var ph = (ctx && ctx.phase) || "peak";
      var lunarVi = esc(ctx, (ctx && ctx.lunarYearNameVi) || "Mới");
      if (ph === "buildup") {
        return [
          "<b>Tri Ân Cuối Năm Âm Lịch</b> Cảm ơn ba mẹ suốt một năm qua đã kiên nhẫn đồng hành cùng từng trang sách của con tại HEC",
          "<b>Về Quê Bình An</b> Kính chúc mọi gia đình sắp xếp Tết thảnh thơi, về quê sum họp ấm áp bên ông bà"
        ];
      }
      if (ph === "return") {
        return [
          "<b>Khai Xuân Như Ý · Xuân " + lunarVi + "</b> Chào mừng các con trở lại 242 Đường Láng khai bút những câu tiếng Anh đầu năm!",
          "<b>Lì Xì Tri Thức</b> Mỗi câu hỏi hay và mỗi trang sách đọc hiểu là lộc xuân đi cùng con suốt cả năm mới"
        ];
      }
      return [
        "<b>Chúc Mừng Năm Mới · Xuân " + lunarVi + "</b> Kính chúc đại gia đình HEC An Khang Thịnh Vượng, Vạn Sự Như Ý!",
        "<b>Tết Đoàn Viên</b> Gốc Việt ấm áp nuôi dưỡng đôi cánh tiếng Anh đưa con tự tin bước ra thế giới"
      ];
    },
    sceneHtml: function (ctx) {
      var ph = (ctx && ctx.phase) || "peak";
      var lunarViRaw = (ctx && ctx.lunarYearNameVi) || "Đinh Mùi";
      var animalEnRaw = (ctx && ctx.lunarAnimalEn) || "Goat";
      var st = pickStats(ctx);
      var stars = pickStars(ctx, 4);

      var leftCoins, leftVi, leftEn, rightCoins, rightVi, rightEn;
      var actPill, headHtml, msgVi, msgEn, sparkVi, sparkEn;

      if (ph === "buildup") {
        leftCoins = ["XUÂN", "TRI", "ÂN"];
        leftVi = "Trọn năm đồng hành cùng con trẻ";
        leftEn = "A full lunar year beside every child";
        rightCoins = ["TẾT", "ĐOÀN", "VIÊN"];
        rightVi = "Sum họp quê nhà vạn dặm vui";
        rightEn = "Safe travels home to warm family tables";
        actPill = ctx && ctx.isOngTaoWeek
          ? "23 Tháng Chạp · Tuần Ông Công Ông Táo"
          : "Sân Xuân Hà Nội · Lời Tri Ân Trước Thềm Năm Mới";
        headHtml = 'Cảm Ơn Ba Mẹ Một Năm <span class="gold">Bền Bỉ</span> Cùng Con';
        msgVi = "Khép lại một năm âm lịch trên phố Láng, HEC trân trọng cảm ơn ba mẹ và ông bà đã luôn kiên nhẫn đưa đón. Kính chúc gia đình những ngày cuối Chạp ấm êm và hành trình về quê sum họp bình an!";
        msgEn = "Thank you, parents and grandparents, for a whole lunar year of faithful evening rides. Wishing every family peaceful preparations and safe travels home for Tết.";
        sparkVi = "Trên đường về, ba mẹ đố con: “Nếu giới thiệu Bánh Chưng hay Tết Ông Táo bằng tiếng Anh, con sẽ kể thế nào?”";
        sparkEn = "Pre-Tết spark: “How would you explain Bánh Chưng or Ông Táo to an American friend in English?”";
      } else if (ph === "return") {
        leftCoins = ["KHAI", "BÚT", "XUÂN"];
        leftVi = "Đầu năm mở sách lời thêm vững";
        leftEn = "Open a book in spring, speak with grace";
        rightCoins = ["KHAI", "TRÍ", "SÁNG"];
        rightVi = "Mỗi câu con nói nở hoa đào";
        rightEn = "Every brave sentence blooms like spring";
        actPill = "Mùng 6–12 Tết · Lễ Khai Xuân Đầu Năm";
        headHtml = 'Khai Xuân Như Ý &middot; <span class="gold">Khai Bút</span> Đầu Năm';
        msgVi = "Chào đón các con bước qua cổng HEC trong nắng xuân Hà Nội! Truyền thống khai bút đầu năm của người Việt nay tiếp nối bằng những câu nói, trang đọc và bài viết tiếng Anh đầy hứng khởi.";
        msgEn = "Welcome back for the first English lessons of Spring " + lunarViRaw + "! Honouring Vietnam's cherished Khai Bút tradition with lively voices and fresh curiosity.";
        sparkVi = "Tối nay ba mẹ hỏi con: “Kỷ niệm Tết nào vừa qua con thích kể nhất bằng tiếng Anh cho thầy cô nghe?”";
        sparkEn = "Khai Xuân spark: “What was your favourite Tết memory to tell your teacher in English today?”";
      } else {
        leftCoins = ["TẾT", "AN", "KHANG"];
        leftVi = "Xuân an khang gõ từng ngõ nhỏ";
        leftEn = "Peace and blessing fill every Hanoi home";
        rightCoins = ["CHÍ", "VƯƠN", "XA"];
        rightVi = "Tiếng Anh chắp cánh vươn thế giới";
        rightEn = "Deep Vietnamese roots, bright wings abroad";
        actPill = "Giao Thừa & Tân Niên · Xuân " + lunarViRaw;
        headHtml = 'Chúc Mừng Năm Mới &middot; <span class="gold">An Khang</span> Thịnh Vượng';
        msgVi = "Nhân dịp Xuân " + lunarViRaw + ", Happy English Club kính chúc ông bà, ba mẹ và các con một năm mới dồi dào sức khỏe, gia đạo sum vầy và tràn ngập niềm vui khám phá tri thức mới!";
        msgEn = "Wishing every HEC family radiant health, harmony, and fearless curiosity in the Lunar Year of the " + animalEnRaw + ".";
        sparkVi = "Lời chúc đầu xuân cả nhà cùng nói: “Wishing our family peace, health, and joyful stories this Lunar New Year!”";
        sparkEn = "Speak a warm bilingual New Year blessing together with grandparents and parents.";
      }

      var LIXI_TITLES = [
        ["Lộc Tự Tin", "Fearless Voice"],
        ["Lộc Tri Thức", "Deep Reading"],
        ["Lộc Bền Bỉ", "Steady Habit"],
        ["Lộc Sáng Tạo", "Bright Ideas"]
      ];
      var lixiHtml = "";
      for (var i = 0; i < 4; i++) {
        var s = stars[i];
        var lt = LIXI_TITLES[i];
        lixiHtml += '<div class="tet-lixi' + (i === 3 ? " last" : "") + '" data-fx="pop sheen" data-at="' + (14 + i * 4) + '">' +
          tetLixiFlapSvg() +
          '<div class="tet-lixi-seal">' + esc(ctx, lt[0]) + '</div>' +
          '<div class="tet-lixi-avatar">' + photo(ctx, s, 60) + '</div>' +
          '<div class="tet-lixi-who">' +
            '<div class="tet-lixi-nm">' + esc(ctx, shortGivenName(s.name)) + '</div>' +
            '<div class="tet-lixi-cls">' + esc(ctx, s.class_name || "HEC Scholar") + '</div>' +
            '<div class="tet-lixi-wish">Lì xì ' + esc(ctx, lt[1]) + '</div>' +
          '</div>' +
        '</div>';
      }

      return '<div class="hol-tet hol-scene">' +
        /* Left Calligraphy Scroll */
        tetScrollHtml(ctx, leftCoins, leftVi, leftEn, 6) +
        /* Center Hanoi Spring Courtyard */
        '<div class="tet-courtyard">' +
          '<div class="tet-pavilion" data-fx="pop" data-at="4">' +
            tetPeachPavilionSvg() +
            '<div class="tet-zodiac-col rise d2">' +
              tetZodiacMedallionSvg(esc(ctx, lunarViRaw), esc(ctx, animalEnRaw)) +
              '<div class="tet-zodiac-vi">Xuân ' + esc(ctx, lunarViRaw) + '</div>' +
              '<div class="tet-zodiac-en">Year of the ' + esc(ctx, animalEnRaw) + '</div>' +
            '</div>' +
            '<div class="tet-decree">' +
              '<div class="tet-act-pill rise d1">' + esc(ctx, actPill) + '</div>' +
              '<div class="tet-headline" data-fx="words" data-at="10">' + headHtml + '</div>' +
              '<div class="tet-msg-vi rise d2">' + esc(ctx, msgVi) + '</div>' +
              '<div class="tet-msg-en rise d3">' + esc(ctx, msgEn) + '</div>' +
              '<div class="tet-courtyard-proof rise d3">' +
                '<b data-fx="countup" data-at="20">' + fmt(ctx, st.students) + '</b> học sinh HEC' +
                '<span class="tet-dot">&bull;</span>' +
                '<b>&le; ' + fmt(ctx, st.maxClassSize) + '</b> em mỗi lớp ELA' +
                '<span class="tet-dot">&bull;</span>' +
                'Số 25 Ngõ 242 Đường Láng, Đống Đa' +
              '</div>' +
            '</div>' +
          '</div>' +
          /* 4 Opened Li Xi Tri Thuc Envelopes */
          '<div class="tet-lixi-row">' + lixiHtml + '</div>' +
          /* Bottom Jade & Gold Spring Family Spark */
          '<div class="tet-spark-bar rise d4">' +
            '<div class="tet-spark-tag">Lộc Lời Hay &middot; Tết Spark</div>' +
            '<div class="tet-spark-txt">' +
              '<div class="tet-spark-vi">' + esc(ctx, sparkVi) + '</div>' +
              '<div class="tet-spark-en">' + esc(ctx, sparkEn) + '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        /* Right Calligraphy Scroll */
        tetScrollHtml(ctx, rightCoins, rightVi, rightEn, 8) +
      '</div>';
    }
  });

  // ==========================================================================
  // 4. VALENTINE'S / KINDNESS & FAMILY LOVE DAY ("valentines" — Tier 3, Feb 12-14)
  //    Handwritten Wax-Sealed Stationery Desk ("Letters of Kindness")
  // ==========================================================================
  function valWaxSealSvg(size) {
    var s = size || 62;
    return '<svg class="val-wax-svg" viewBox="0 0 68 68" width="' + s + '" height="' + s + '" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<defs>' +
        '<radialGradient id="valWaxRed" cx="35%" cy="30%" r="65%">' +
          '<stop offset="0%" stop-color="#cf3c5c"/><stop offset="60%" stop-color="#8c1d38"/><stop offset="100%" stop-color="#580e20"/>' +
        '</radialGradient>' +
      '</defs>' +
      '<path d="M34,3 C43,2 51,7 57,13 C64,20 66,28 65,37 C64,47 59,56 50,61 C41,66 29,66 20,62 C10,58 4,49 3,38 C2,27 6,17 14,10 C20,5 26,4 34,3 Z" fill="url(#valWaxRed)" stroke="#f5c6b3" stroke-width="1.4"/>' +
      '<circle cx="34" cy="34" r="21" fill="none" stroke="#f7d3c4" stroke-width="1.4" stroke-opacity="0.75"/>' +
      '<path d="M34,45 C34,45 21,36 21,27.5 C21,23.5 24.2,21 27.8,21 C30.4,21 32.7,22.5 34,24.8 C35.3,22.5 37.6,21 40.2,21 C43.8,21 47,23.5 47,27.5 C47,36 34,45 34,45 Z" fill="#fde5dc"/>' +
    '</svg>';
  }

  function valPenCrestSvg() {
    return '<svg class="val-crest-svg" viewBox="0 0 92 92" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<circle cx="46" cy="46" r="43" fill="#46152b" stroke="#f2bfa9" stroke-width="2"/>' +
      '<circle cx="46" cy="46" r="36" fill="none" stroke="#f2bfa9" stroke-width="1" stroke-dasharray="4,5" stroke-opacity="0.6"/>' +
      /* Open letter & fountain nib */
      '<rect x="24" y="34" width="44" height="30" rx="4" fill="#fdf2ec" stroke="#c87b88" stroke-width="1.6"/>' +
      '<polyline points="25,35 46,51 67,35" fill="none" stroke="#9e2240" stroke-width="2"/>' +
      '<path d="M46,32 C46,32 38,26.5 38,22 C38,19.5 40,18 42.2,18 C43.8,18 45.2,19 46,20.5 C46.8,19 48.2,18 49.8,18 C52,18 54,19.5 54,22 C54,26.5 46,32 46,32 Z" fill="#e56b86"/>' +
    '</svg>';
  }

  function valPostmarkSvg() {
    return '<svg viewBox="0 0 268 48" width="268" height="48" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<circle cx="24" cy="24" r="20" fill="none" stroke="#f2bfa9" stroke-width="1.6" stroke-opacity="0.72"/>' +
      '<circle cx="24" cy="24" r="15" fill="none" stroke="#f2bfa9" stroke-width="1" stroke-dasharray="3,3" stroke-opacity="0.6"/>' +
      '<text x="24" y="28" text-anchor="middle" fill="#ffd9c7" font-family="Playfair Display, Georgia, serif" font-size="12" font-weight="700">14 II</text>' +
      '<path d="M52,14 Q74,8 96,14 T140,14 T184,14 T228,14" fill="none" stroke="#f2bfa9" stroke-width="1.4" stroke-opacity="0.55"/>' +
      '<path d="M52,24 Q74,18 96,24 T140,24 T184,24 T228,24" fill="none" stroke="#f2bfa9" stroke-width="1.4" stroke-opacity="0.55"/>' +
      '<path d="M52,34 Q74,28 96,34 T140,34 T184,34 T228,34" fill="none" stroke="#f2bfa9" stroke-width="1.4" stroke-opacity="0.55"/>' +
    '</svg>';
  }

  packs.push({
    id: "valentines",
    tier: 3,
    nameEn: "Kindness & Family Love Day",
    nameVi: "Ngày Trao Gửi Yêu Thương",
    secs: 1.38,
    sceneTitle: function (ctx) {
      var ph = (ctx && ctx.phase) || "peak";
      if (ph === "buildup") return ["Letters of Kindness · Family & Friends", "Những Lá Thư Yêu Thương"];
      return ["Kindness & Family Love Day · Feb 14", "Ngày Trao Gửi Yêu Thương"];
    },
    pillHtml: function () {
      var h = '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M12,21 C12,21 3,14.8 3,8.6 C3,5.6 5.4,3.5 8.1,3.5 C9.9,3.5 11.3,4.5 12,6 C12.7,4.5 14.1,3.5 15.9,3.5 C18.6,3.5 21,5.6 21,8.6 C21,14.8 12,21 12,21 Z" fill="#ff9eb5"/></svg>';
      return '<span class="hol-valentines hol-pill">' + h + "<b>Lời Tử Tế</b> &middot; 14/2</span>";
    },
    ambient: function () {
      return {
        stageClass: "hol-stage-valentines",
        tintCss: "radial-gradient(ellipse at 22% 14%, rgba(226,110,138,0.26) 0%, rgba(11,27,58,0) 56%), radial-gradient(ellipse at 82% 82%, rgba(239,184,169,0.20) 0%, rgba(11,27,58,0) 60%)",
        decorHtml: '<svg viewBox="0 0 1920 150" width="1920" height="150" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
          '<path d="M0,26 Q90,64 176,16" fill="none" stroke="#f2bfa9" stroke-width="1.5" stroke-dasharray="5,6" stroke-opacity="0.45"/>' +
          '<path d="M1920,26 Q1830,64 1744,16" fill="none" stroke="#f2bfa9" stroke-width="1.5" stroke-dasharray="5,6" stroke-opacity="0.45"/>' +
        '</svg>',
        particleSvg: function (i) {
          var fill = i % 2 === 0 ? "#ffb6c6" : "#f7d4bc";
          return '<svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true">' +
            '<path d="M10,17.5 C10,17.5 2.5,12.2 2.5,7.2 C2.5,4.8 4.4,3 6.7,3 C8.2,3 9.4,3.8 10,5 C10.6,3.8 11.8,3 13.3,3 C15.6,3 17.5,4.8 17.5,7.2 C17.5,12.2 10,17.5 10,17.5 Z" fill="' + fill + '" fill-opacity="0.78"/></svg>';
        },
        motion: "sway"
      };
    },
    classBannerHtml: function (ctx, c) {
      var ci = classInfo(ctx, c);
      var vi = ci.leave
        ? "Lớp " + ci.name + " học thật vui — tối nay con nhớ dành tặng ba mẹ một câu cảm ơn bằng tiếng Anh nhé!"
        : "Chào lớp " + ci.name + " trong Ngày Trao Gửi Yêu Thương — cùng khích lệ bạn bè bằng những lời tử tế!";
      var en = ci.leave
        ? "Warm applause, Class " + ci.name + "! Share one kind English thank-you with Mum or Dad on the ride home."
        : "Happy Kindness Day, Class " + ci.name + "! Cheer on every classmate and share warm words today.";
      return '<div class="hol-class-ribbon hol-valentines hol-banner rise d1">' +
        '<div class="val-ban-left"><div class="val-ban-ico">' + valWaxSealSvg(44) + '</div>' +
          '<div><div class="val-ban-vi">' + vi + '</div><div class="val-ban-en">' + en + '</div></div></div>' +
        '<div class="val-ban-wax">Kind Words</div></div>';
    },
    tickerBits: function () {
      return [
        "<b>Ngày Trao Gửi Yêu Thương 14/2</b> Tôn vinh tình yêu thương gia đình, sự tận tâm của thầy cô và tình bạn ấm áp trong từng lớp học nhỏ",
        "<b>Say One Kind Sentence Tonight</b> Khuyến khích con nói một lời cảm ơn thật ấm áp bằng tiếng Anh với ba mẹ trên đường về"
      ];
    },
    sceneHtml: function (ctx) {
      var ph = (ctx && ctx.phase) || "peak";
      var stars = pickStars(ctx, 4);
      var st = pickStats(ctx);
      var q = pickQuote(ctx);

      var headTitle = ph === "buildup"
        ? 'Những Lá Thư <span class="gold">Tử Tế</span> &middot; Lời Ấm Áp Nuôi Dưỡng Con'
        : 'Ngày Trao Gửi <span class="gold">Yêu Thương</span> &middot; Gia Đình &amp; Thầy Cô';

      var parentNoteHtml;
      if (q && q.message) {
        parentNoteHtml = '<div class="val-parent-note">' +
          '<div class="val-parent-q">&ldquo;' + esc(ctx, q.message) + '&rdquo;</div>' +
          '<div class="val-parent-who">&mdash; ' + esc(ctx, q.name || "Phụ huynh HEC") + ' &middot; Phụ huynh Hà Nội</div>' +
        '</div>';
      } else {
        parentNoteHtml = '<div class="val-parent-note">' +
          '<div class="val-parent-q">5.0&#9733; từ ' + fmt(ctx, st.reviewCount) + ' gia đình Hà Nội trên KiddiHub — nơi mỗi học sinh được thầy cô biết tên và nâng niu từng bước tiến bộ.</div>' +
          '<div class="val-parent-who">&mdash; Niềm thương mến từ cộng đồng phụ huynh HEC</div>' +
        '</div>';
      }

      var STAMP_ROLES = ["Kind Voice", "Story Friend", "Brave Reader", "Warm Helper"];
      function stampCard(idx, isLast) {
        var s = stars[idx];
        return '<div class="val-stamp-card' + (isLast ? " last" : "") + '">' +
          photo(ctx, s, 56) +
          '<div style="width:100%">' +
            '<div class="val-stamp-nm">' + esc(ctx, shortGivenName(s.name)) + '</div>' +
            '<div class="val-stamp-cls">' + esc(ctx, s.class_name || "HEC") + '</div>' +
          '</div>' +
          '<div class="val-stamp-badge">&#9829; ' + STAMP_ROLES[idx] + '</div>' +
        '</div>';
      }

      return '<div class="hol-valentines hol-scene">' +
        /* Top Fountain-Pen & Postmark Masthead */
        '<div class="val-desk-head">' +
          '<div class="val-head-left">' +
            '<div class="rise">' + valPenCrestSvg() + '</div>' +
            '<div>' +
              '<div class="val-kicker rise d1">Letters of Kindness &middot; Hòm Thư Yêu Thương 242 Đường Láng</div>' +
              '<div class="val-title" data-fx="words" data-at="6">' + headTitle + '</div>' +
              '<div class="val-sub rise d2">Celebrating parent devotion, teacher encouragement, and kind classmates</div>' +
            '</div>' +
          '</div>' +
          '<div class="val-postmark rise d2">' +
            valPostmarkSvg() +
            '<div class="val-stamp-pills">' +
              '<span class="val-virtue">Gia Đình</span>' +
              '<span class="val-virtue">Thầy Cô</span>' +
              '<span class="val-virtue">Bạn Bè</span>' +
            '</div>' +
          '</div>' +
        '</div>' +
        /* Three Tactile Stationery Artifacts on Velvet Desk */
        '<div class="val-desk-body">' +
          /* Left Artifact: Wax-Sealed Parent Appreciation Postcard (static tilt on inner .val-paper ONLY!) */
          '<div class="val-slot-side" data-fx="slide" data-at="8">' +
            '<div class="val-paper val-tilt-left">' +
              '<div>' +
                '<div class="val-letter-top">' +
                  '<div><div class="val-letter-label">Postcard No. 01 &middot; Gửi Ba Mẹ</div><div class="val-letter-sub">Hanoi Evening Pick-Up</div></div>' +
                  valWaxSealSvg(58) +
                '</div>' +
                '<div class="val-salutation">Thân gửi Ba Mẹ &amp; Ông Bà,</div>' +
                '<div class="val-devotion-vi">Tình yêu thương bền bỉ nhất chính là bóng dáng ba mẹ đợi con nơi quầy lễ tân sau mỗi giờ tan lớp, lắng nghe con kể từng từ mới.</div>' +
                '<div class="val-devotion-en">Everyday love is waiting faithfully after class and cheering every brave new sentence your child tries.</div>' +
              '</div>' +
              parentNoteHtml +
            '</div>' +
          '</div>' +
          /* Center Artifact: Collector Stamp Sheet of Kind Classmates */
          '<div class="val-slot-mid" data-fx="pop" data-at="14">' +
            '<div class="val-folio-sheet">' +
              '<div class="val-sheet-head">' +
                '<span class="val-sheet-tag">HEC Friendship Folio &middot; Lớp Nhỏ Ấm Áp</span>' +
                '<div class="val-sheet-title">Những Giọng Nói Truyền Cảm Hứng</div>' +
              '</div>' +
              '<div>' +
                '<div class="val-stamps-row">' + stampCard(0, false) + stampCard(1, true) + '</div>' +
                '<div class="val-stamps-row">' + stampCard(2, false) + stampCard(3, true) + '</div>' +
              '</div>' +
              '<div class="val-sheet-foot">Lớp tối đa <b>' + fmt(ctx, st.maxClassSize) + ' học sinh</b> để các con biết lắng nghe và cổ vũ nhau</div>' +
            '</div>' +
          '</div>' +
          /* Right Artifact: Handwritten Kind English Sentences Card (static tilt on inner .val-paper ONLY!) */
          '<div class="val-slot-side" data-fx="slide sheen" data-at="20">' +
            '<div class="val-paper val-tilt-right">' +
              '<div>' +
                '<span class="val-env-ribbon">Say Tonight &middot; Thử Nói Cùng Ba Mẹ</span>' +
                '<div class="val-prompt-title">Một Câu Tiếng Anh Yêu Thương Tối Nay</div>' +
                '<div class="val-lines-list">' +
                  '<div class="val-kind-item">' +
                    '<div class="val-kind-en">&ldquo;Thank you for always waiting for me after class.&rdquo;</div>' +
                    '<div class="val-kind-vi">Cảm ơn ba mẹ luôn đợi đón con sau mỗi giờ học.</div>' +
                  '</div>' +
                  '<div class="val-kind-item">' +
                    '<div class="val-kind-en">&ldquo;I love reading stories with you at home!&rdquo;</div>' +
                    '<div class="val-kind-vi">Con rất thích được đọc truyện cùng ba mẹ ở nhà!</div>' +
                  '</div>' +
                  '<div class="val-kind-item last">' +
                    '<div class="val-kind-en">&ldquo;Thank you, teacher, for helping me speak clearly.&rdquo;</div>' +
                    '<div class="val-kind-vi">Con cảm ơn thầy cô đã giúp con tự tin cất lời.</div>' +
                  '</div>' +
                '</div>' +
              '</div>' +
              '<div class="val-ride-foot">Trên xe về nhà tối nay, con chọn 1 trong 3 câu trên để tặng ba mẹ hoặc ông bà nhé!</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    }
  });

})(typeof window !== "undefined" ? window : this);

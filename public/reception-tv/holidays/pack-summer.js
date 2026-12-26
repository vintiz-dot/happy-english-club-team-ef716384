/* HEC Reception TV — Late-Spring & Summer Bespoke Holiday Worlds (pack-summer.js).
 * Strict ES5 for LG 43UH610T webOS 3.0 (Chromium 38).
 * Registers 6 bespoke holiday packs onto window.HEC_HOLIDAY_PACKS:
 *   1. reunification_labour (Tier 2 · Apr 25–May 1 · .hol-reunif)
 *   2. mothers_day          (Tier 3 · 2nd Sun May  · .hol-mothers)
 *   3. childrens_day        (Tier 2 · May 25–Jun 1 · .hol-childrens16)
 *   4. fathers_day          (Tier 3 · 3rd Sun Jun  · .hol-fathers)
 *   5. vn_family_day        (Tier 3 · Jun 25–28    · .hol-vnfamily)
 *   6. us_independence      (Tier 3 · Jul 2–4      · .hol-july4)
 */
(function (w) {
  "use strict";

  var packs = w.HEC_HOLIDAY_PACKS = w.HEC_HOLIDAY_PACKS || [];

  var FALLBACK_STARS = [
    { name: "Nguyễn Minh Anh", class_name: "Jupiter", points: 980 },
    { name: "Trần Gia Bảo", class_name: "SKY 1", points: 940 },
    { name: "Lê Khánh Linh", class_name: "Mars", points: 905 },
    { name: "Phạm Đức Huy", class_name: "Venus", points: 870 },
    { name: "Hoàng Thu Hà", class_name: "Neptune", points: 850 },
    { name: "Vũ Quốc Khánh", class_name: "Sun (IELTS)", points: 820 }
  ];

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
    var a = p[p.length - 1] || "?";
    return (p.length > 1 ? p[0].charAt(0) : "") + a.charAt(0);
  }

  function photo(ctx, person, size) {
    if (ctx && typeof ctx.photo === "function") return ctx.photo(person, size);
    var px = size + "px";
    return '<div class="ph" style="width:' + px + ";height:" + px + '"><div class="ini" style="font-size:' +
      Math.round(size * 0.36) + 'px">' + esc(ctx, initialsOf(ctx, person && person.name)) + "</div></div>";
  }

  function pickStars(ctx, count) {
    var raw = (ctx && typeof ctx.starsPick === "function") ? (ctx.starsPick(count) || []) : [];
    var out = [], i;
    for (i = 0; i < raw.length && out.length < count; i++) {
      if (raw[i] && raw[i].name) out.push(raw[i]);
    }
    for (i = 0; out.length < count; i++) {
      out.push(FALLBACK_STARS[i % FALLBACK_STARS.length]);
    }
    return out;
  }

  function pickQuote(ctx) {
    var q = (ctx && typeof ctx.quotePick === "function") ? ctx.quotePick() : null;
    if (q && q.message) return q;
    return {
      name: "Phụ huynh học sinh HEC",
      relation: "Đống Đa, Hà Nội",
      message: "Con về nhà tự giác mở sách tiếng Anh đọc thành tiếng — thấy con hào hứng và tự tin nói hơn mỗi tuần."
    };
  }

  function getStats(ctx) {
    var st = (ctx && typeof ctx.centreStats === "function") ? ctx.centreStats() : null;
    var fs = (ctx && ctx.feed && ctx.feed.stats) ? ctx.feed.stats : {};
    return {
      students: (st && st.students) || fs.students || 64,
      classes: (st && st.classes) || fs.classes || 8
    };
  }

  function isLeave(ctx, c) {
    var m = (c && c.mode) || (ctx && ctx.focusMode) || "";
    return m === "leave";
  }

  function classNameOf(ctx, c) {
    return esc(ctx, (c && c.class_name) || (ctx && ctx.focusClass) || "HEC");
  }

  /* ==========================================================================
   * 1. REUNIFICATION & LABOUR DAY BREAK (30/4 & 1/5) — "reunification_labour"
   *    Vintage Vietnamese Golden-Hour Travel Postcard & Brass Compass Route
   * ========================================================================== */
  function reunifMapSvg() {
    return '<svg viewBox="0 0 1014 220" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
        '<linearGradient id="hrSky" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="#3c180e"/>' +
          '<stop offset="52%" stop-color="#8e371c"/>' +
          '<stop offset="100%" stop-color="#e39a49"/>' +
        '</linearGradient>' +
        '<radialGradient id="hrSun" cx="34%" cy="58%" r="36%">' +
          '<stop offset="0%" stop-color="#fff3c4" stop-opacity="0.95"/>' +
          '<stop offset="45%" stop-color="#f5b358" stop-opacity="0.55"/>' +
          '<stop offset="100%" stop-color="#c85a32" stop-opacity="0"/>' +
        '</radialGradient>' +
      '</defs>' +
      '<rect width="1014" height="220" fill="url(#hrSky)"/>' +
      '<rect width="1014" height="220" fill="url(#hrSun)"/>' +
      '<circle cx="346" cy="126" r="46" fill="#ffe7a3" opacity="0.92"/>' +
      '<path d="M0 166 Q110 112 220 152 T450 144 T690 156 T1014 140 L1014 220 L0 220 Z" fill="#5b2213" opacity="0.78"/>' +
      '<path d="M410 162 Q435 104 462 162 Z M474 164 Q496 118 520 164 Z M548 164 Q566 126 586 164 Z" fill="#3e160c" opacity="0.85"/>' +
      '<path d="M0 182 L660 182 L660 220 L0 220 Z" fill="#270f08"/>' +
      '<g stroke="#e8be6e" stroke-width="2" fill="none" opacity="0.78">' +
        '<line x1="24" y1="168" x2="636" y2="168"/>' +
        '<path d="M40 168 Q70 138 100 168 Q130 138 160 168 Q190 138 220 168 Q250 138 280 168 Q310 138 340 168"/>' +
        '<path d="M48 182 L48 168 M108 182 L108 168 M168 182 L168 168 M228 182 L228 168 M288 182 L288 168"/>' +
      '</g>' +
      '<g fill="#f6cf7d">' +
        '<rect x="132" y="156" width="38" height="11" rx="3"/>' +
        '<rect x="174" y="157" width="32" height="10" rx="2"/>' +
        '<rect x="210" y="157" width="32" height="10" rx="2"/>' +
        '<polygon points="124,167 132,158 132,167"/>' +
      '</g>' +
      '<path d="M84 134 C198 68, 360 76, 488 118 C584 148, 668 96, 756 96" stroke="#fff0c8" stroke-width="3" stroke-dasharray="8 7" fill="none"/>' +
      '<circle cx="84" cy="134" r="8" fill="#b8252b" stroke="#fff0c8" stroke-width="2.5"/>' +
      '<circle cx="488" cy="118" r="7" fill="#c85a32" stroke="#fff0c8" stroke-width="2"/>' +
      '<circle cx="756" cy="96" r="8" fill="#e5b962" stroke="#27120c" stroke-width="2.5"/>' +
      '<rect x="44" y="96" width="142" height="24" rx="12" fill="#27120c" stroke="#f0c978" stroke-width="1.2"/>' +
      '<text x="115" y="113" text-anchor="middle" fill="#ffe7ad" font-size="11" font-weight="700" font-family="Be Vietnam Pro, Arial, sans-serif">ĐỐNG ĐA · HÀ NỘI</text>' +
      '<rect x="424" y="82" width="136" height="22" rx="11" fill="#27120c" stroke="#f0c978" stroke-width="1.2"/>' +
      '<text x="492" y="97" text-anchor="middle" fill="#ffe7ad" font-size="11" font-weight="700" font-family="Be Vietnam Pro, Arial, sans-serif">BIỂN &amp; NÚI · COAST</text>' +
      '<g transform="translate(888,110)">' +
        '<circle cx="0" cy="0" r="78" fill="#23100a" fill-opacity="0.76" stroke="#e5b962" stroke-width="2"/>' +
        '<circle cx="0" cy="0" r="66" fill="none" stroke="#e5b962" stroke-width="1" stroke-dasharray="4 4"/>' +
        '<polygon points="0,-58 11,-11 58,0 11,11 0,58 -11,11 -58,0 -11,-11" fill="#f2ca78"/>' +
        '<polygon points="0,-36 7,-7 36,0 7,7 0,36 -7,7 -36,0 -7,-7" fill="#c85a32"/>' +
        '<circle cx="0" cy="0" r="8" fill="#fff4d6"/>' +
        '<text x="0" y="-62" text-anchor="middle" fill="#ffe6a8" font-size="11" font-weight="700">N</text>' +
        '<text x="66" y="4" text-anchor="middle" fill="#ffe6a8" font-size="11" font-weight="700">E</text>' +
        '<text x="0" y="73" text-anchor="middle" fill="#ffe6a8" font-size="11" font-weight="700">S</text>' +
        '<text x="-66" y="4" text-anchor="middle" fill="#ffe6a8" font-size="11" font-weight="700">W</text>' +
      '</g>' +
      '<g transform="translate(706,158) rotate(-8)">' +
        '<rect x="-78" y="-22" width="156" height="44" rx="8" fill="none" stroke="#ffcf87" stroke-width="2" stroke-dasharray="6 3"/>' +
        '<text x="0" y="-3" text-anchor="middle" fill="#ffe6ad" font-size="12" font-weight="800" letter-spacing="2">30/4 · 1/5 HÀ NỘI</text>' +
        '<text x="0" y="14" text-anchor="middle" fill="#f5b47c" font-size="11" font-weight="700" letter-spacing="1.5">BON VOYAGE ★ HEC</text>' +
      '</g>' +
    '</svg>';
  }

  packs.push({
    id: "reunification_labour",
    tier: 2,
    nameEn: "Reunification & Labour Day Break",
    nameVi: "Nghỉ lễ 30/4 & 1/5",
    secs: 1.4,
    sceneTitle: function (ctx) {
      if (ctx && ctx.phase === "peak") {
        return ["30/4 & 1/5 Break", "Mừng Lễ 30/4 & 1/5"];
      }
      return ["30/4 & 1/5 Postcard", "Đón Lễ 30/4 & 1/5"];
    },
    pillHtml: function (ctx) {
      var lbl = (ctx && ctx.phase === "peak") ? "Lễ 30/4 &amp; 1/5" : "Đón kỳ nghỉ lễ";
      return '<span class="hol-reunif-pill">' +
        '<svg width="16" height="16" viewBox="0 0 16 16" style="vertical-align:-2px;margin-right:6px"><circle cx="8" cy="8" r="7" fill="none" stroke="#f6cf82" stroke-width="1.5"/><polygon points="8,2 10,6.5 14,8 10,9.5 8,14 6,9.5 2,8 6,6.5" fill="#f6cf82"/></svg>' +
        '<b>30/4–1/5</b> · ' + lbl + '</span>';
    },
    ambient: function () {
      return {
        stageClass: "hol-reunif-stage",
        tintCss: "radial-gradient(ellipse at 80% 10%, rgba(229,165,84,0.22) 0%, rgba(184,37,43,0.10) 44%, rgba(11,27,58,0) 72%)",
        decorHtml: '<svg width="1920" height="880" viewBox="0 0 1920 880" xmlns="http://www.w3.org/2000/svg" opacity="0.24">' +
          '<g transform="translate(1816,96)" stroke="#f2ca78" fill="none">' +
            '<circle cx="0" cy="0" r="58" stroke-width="1.5" stroke-dasharray="5 5"/>' +
            '<polygon points="0,-42 8,-8 42,0 8,8 0,42 -8,8 -42,0 -8,-8" fill="#f2ca78" fill-opacity="0.35"/>' +
          '</g>' +
        '</svg>',
        particleSvg: function (i) {
          if (i % 2 === 0) {
            return '<svg width="20" height="20" viewBox="0 0 20 20"><polygon points="10,1 12.5,7.5 19,10 12.5,12.5 10,19 7.5,12.5 1,10 7.5,7.5" fill="#f5cd79" opacity="0.82"/></svg>';
          }
          return '<svg width="22" height="22" viewBox="0 0 24 24"><path d="M2 12 L22 4 L15 20 L11 13 Z" fill="#f2a365" opacity="0.78"/></svg>';
        },
        motion: "petal-breeze"
      };
    },
    classBannerHtml: function (ctx, c) {
      var cname = classNameOf(ctx, c);
      var leave = isLeave(ctx, c);
      var peak = ctx && ctx.phase === "peak";
      var icon = '<svg width="26" height="26" viewBox="0 0 26 26" style="margin-right:12px;-webkit-flex-shrink:0;flex-shrink:0"><circle cx="13" cy="13" r="11" fill="#b8252b" stroke="#f5cd79" stroke-width="1.8"/><polygon points="13,4 15.5,10.5 22,13 15.5,15.5 13,22 10.5,15.5 4,13 10.5,10.5" fill="#fff3d6"/></svg>';
      if (leave) {
        return '<div class="hol-class-ribbon hol-reunif-ribbon rise d3">' + icon +
          '<span>Chúc tập thể lớp <b>' + cname + '</b> và ba mẹ kỳ nghỉ <b>30/4 &amp; 1/5</b> thật thư thái, thượng lộ bình an! · Wishing <b>' + cname + '</b> families a restful holiday journey!</span></div>';
      }
      return '<div class="hol-class-ribbon hol-reunif-ribbon rise d3">' + icon +
        '<span>' + (peak ? 'Mừng lễ <b>30/4 &amp; 1/5</b> cùng lớp <b>' + cname + '</b>!' : 'Chào đón lớp <b>' + cname + '</b> trước kỳ nghỉ lễ <b>30/4 &amp; 1/5</b>!') +
        ' · Thank you, hardworking Hanoi parents, for every evening ride!</span></div>';
    },
    tickerBits: function (ctx) {
      if (ctx && ctx.phase === "peak") {
        return [
          "<b>Chào mừng 30/4 &amp; 1/5</b> Chúc ba mẹ và các con kỳ nghỉ lễ thật thư thái, ngập tràn niềm vui khám phá",
          "<b>Holiday English Spark</b> Thử nói 3 câu tiếng Anh du lịch cùng ba mẹ trong chuyến đi chơi lễ này nhé!"
        ];
      }
      return [
        "<b>Đón kỳ nghỉ 30/4 &amp; 1/5</b> Cảm ơn ba mẹ Hà Nội đã kiên trì đồng hành cùng con suốt những tuần học vừa qua",
        "<b>Bon Voyage · Thượng lộ bình an</b> Chúc các gia đình HEC một kỳ nghỉ lễ 30/4 – 1/5 an lành và nhiều kỷ niệm đẹp"
      ];
    },
    sceneHtml: function (ctx) {
      var peak = ctx && ctx.phase === "peak";
      var evening = ctx && ctx.timeOfDay === "evening";
      var stars = pickStars(ctx, 3);
      var stampsHtml = "", i, s;
      var stopLabels = ["ROUTE STAMP 01 · COASTAL EXPRESS", "ROUTE STAMP 02 · HIGHLAND COMPASS", "ROUTE STAMP 03 · GOLDEN BAY"];
      for (i = 0; i < 3; i++) {
        s = stars[i];
        stampsHtml += '<div class="hol-reunif-stamp" data-fx="slide" data-at="' + (8 + i * 5) + '">' +
          photo(ctx, s, 72) +
          '<div class="hol-reunif-stamp-meta">' +
            '<div class="hol-reunif-stamp-kicker">' + stopLabels[i] + '</div>' +
            '<div class="hol-reunif-stamp-name">' + esc(ctx, s.name) + '</div>' +
            '<div class="hol-reunif-stamp-cls">Young Explorer · Class ' + esc(ctx, s.class_name || "HEC") + '</div>' +
          '</div>' +
          '<div class="hol-reunif-cancel">30/4 ★ 1/5<br>HÀ NỘI</div>' +
        '</div>';
      }

      var badgeTxt = peak ? "30/4 &amp; 1/5 · Holiday Celebration Postcard" : "Apr 25–29 · Pre-Holiday Golden-Hour Send-Off";
      var headHtml = peak
        ? 'Happy 30/4 &amp; 1/5 Break — <span class="gold">rested parents</span> &amp; curious young travellers!'
        : 'Wishing hardworking Hanoi parents <span class="gold">a well-earned rest</span> &amp; joyful miles.';
      var viLine = peak
        ? "Chào mừng ngày 30/4 & Quốc tế Lao động 1/5! Chúc ba mẹ những ngày nghỉ thật thảnh thơi và ngập tràn tiếng cười bên các con."
        : (evening
            ? "Trước kỳ nghỉ lễ dài, cảm ơn ba mẹ đã vượt phố đông mỗi tối sau giờ làm để đưa đón con. Chúc cả nhà kỳ nghỉ 30/4 – 1/5 thật thư thái, thượng lộ bình an!"
            : "Trước thềm kỳ nghỉ 30/4 – 1/5, HEC kính chúc ba mẹ một kỳ nghỉ nạp đầy năng lượng và những chuyến đi sum vầy thật đáng nhớ bên con.");
      var enLine = peak
        ? "Every journey becomes an English classroom when children look out the window and share what they discover."
        : "After months of busy workdays and dedicated class drop-offs on Láng Street, may every family enjoy peaceful roads and warm memories.";

      return '<div class="hol-reunif">' +
        '<div class="hol-reunif-inner">' +
          '<div class="hol-reunif-top">' +
            '<div class="hol-reunif-left">' +
              '<div>' +
                '<div class="hol-reunif-kicker-row rise">' +
                  '<span class="hol-reunif-badge">' + badgeTxt + '</span>' +
                  '<span class="hol-reunif-route-tag">25 Ngõ 242 Láng, Đống Đa → Family Journeys</span>' +
                '</div>' +
                '<div class="hol-reunif-headline" data-fx="words" data-at="4">' + headHtml + '</div>' +
                '<div class="hol-reunif-vi rise d1">' + esc(ctx, viLine) + '</div>' +
                '<div class="hol-reunif-en rise d2">' + esc(ctx, enLine) + '</div>' +
              '</div>' +
              '<div class="hol-reunif-map rise d2">' + reunifMapSvg() + '</div>' +
            '</div>' +
            '<div class="hol-reunif-right">' +
              '<div class="hol-reunif-stamp-head rise d1">' +
                '<div>' +
                  '<div class="hol-reunif-stamp-title">Air-Mail Explorer Stamps</div>' +
                  '<div class="hol-reunif-stamp-sub">Những nhà thám hiểm nhí sẵn sàng lên đường</div>' +
                '</div>' +
                '<svg width="46" height="46" viewBox="0 0 46 46"><circle cx="23" cy="23" r="21" fill="none" stroke="#f0c978" stroke-width="1.8" stroke-dasharray="4 3"/><text x="23" y="21" text-anchor="middle" fill="#ffe6a8" font-size="10" font-weight="800">30/4</text><text x="23" y="33" text-anchor="middle" fill="#f09c67" font-size="10" font-weight="800">1/5</text></svg>' +
              '</div>' +
              '<div class="hol-reunif-stamps">' + stampsHtml + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="hol-reunif-strip rise d3" data-fx="sheen">' +
            '<div class="hol-reunif-strip-hd">' +
              '<span>★ 3 English Travel Phrases to Try on Holiday · 3 Câu Tiếng Anh Thử Nói Cùng Ba Mẹ Khi Đi Chơi Lễ</span>' +
              '<span>Read Aloud Together!</span>' +
            '</div>' +
            '<div class="hol-reunif-tickets">' +
              '<div class="hol-reunif-ticket">' +
                '<div class="hol-reunif-tk-stop">Stop 01 · On the Road</div>' +
                '<div class="hol-reunif-tk-en">“Look out the window — what an incredible view!”</div>' +
                '<div class="hol-reunif-tk-vi">Nhìn ra cửa sổ kìa — khung cảnh tuyệt đẹp quá!</div>' +
              '</div>' +
              '<div class="hol-reunif-ticket">' +
                '<div class="hol-reunif-tk-stop">Stop 02 · Local Dishes</div>' +
                '<div class="hol-reunif-tk-en">“This tastes amazing! May we try one more dish?”</div>' +
                '<div class="hol-reunif-tk-vi">Món này ngon tuyệt! Nhà mình thử thêm một món nữa nhé ạ?</div>' +
              '</div>' +
              '<div class="hol-reunif-ticket">' +
                '<div class="hol-reunif-tk-stop">Stop 03 · Family Gratitude</div>' +
                '<div class="hol-reunif-tk-en">“Thank you, Mum and Dad, for this happy trip!”</div>' +
                '<div class="hol-reunif-tk-vi">Con cảm ơn ba mẹ đã đưa cả nhà đi chơi kỳ nghỉ này!</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    }
  });

  /* ==========================================================================
   * 2. MOTHER'S DAY — "mothers_day"
   *    Intimate Open Storybook & Bedside Reading Lamp ("Her Quiet Patience")
   * ========================================================================== */
  function mothersLampSvg() {
    return '<svg viewBox="0 0 230 146" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
        '<linearGradient id="hmBrass" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0%" stop-color="#f5d2a4"/>' +
          '<stop offset="55%" stop-color="#c98b6b"/>' +
          '<stop offset="100%" stop-color="#8a523c"/>' +
        '</linearGradient>' +
        '<linearGradient id="hmShade" x1="0" y1="0" x2="0" y2="1">' +
          '<stop offset="0%" stop-color="#e7a69e"/>' +
          '<stop offset="100%" stop-color="#b45d68"/>' +
        '</linearGradient>' +
      '</defs>' +
      '<path d="M12 8 Q56 2 92 26 Q118 44 134 56" fill="none" stroke="url(#hmBrass)" stroke-width="9" stroke-linecap="round"/>' +
      '<circle cx="14" cy="10" r="10" fill="url(#hmBrass)"/>' +
      '<ellipse cx="152" cy="96" rx="54" ry="22" fill="#ffe7ab" opacity="0.42"/>' +
      '<circle cx="150" cy="86" r="13" fill="#fff5d1"/>' +
      '<path d="M114 56 L184 56 L204 92 Q150 104 96 92 Z" fill="url(#hmShade)" stroke="#f8d8c6" stroke-width="2"/>' +
      '<path d="M126 56 L114 94 M142 56 L138 96 M158 56 L162 96 M174 56 L186 94" stroke="#f7d5cb" stroke-width="1.2" opacity="0.55"/>' +
      '<circle cx="149" cy="52" r="7" fill="url(#hmBrass)"/>' +
    '</svg>';
  }

  function mothersBookmarkSvg() {
    return '<svg viewBox="0 0 60 676" xmlns="http://www.w3.org/2000/svg">' +
      '<path d="M30 0 Q34 26 28 54" fill="none" stroke="#c75c6c" stroke-width="3.5" stroke-linecap="round"/>' +
      '<rect x="10" y="48" width="40" height="540" rx="18" fill="#fcf3e6" stroke="#d58b92" stroke-width="1.6" opacity="0.96"/>' +
      '<circle cx="30" cy="66" r="5" fill="#4a2638" stroke="#d58b92" stroke-width="1.5"/>' +
      '<path d="M30 120 Q24 230 31 340 Q36 440 29 535" fill="none" stroke="#6c8f6e" stroke-width="2.2"/>' +
      '<g fill="#7fa37c">' +
        '<ellipse cx="22" cy="186" rx="8" ry="4" transform="rotate(-28 22 186)"/>' +
        '<ellipse cx="38" cy="242" rx="8" ry="4" transform="rotate(26 38 242)"/>' +
        '<ellipse cx="22" cy="316" rx="8" ry="4" transform="rotate(-24 22 316)"/>' +
        '<ellipse cx="38" cy="396" rx="8" ry="4" transform="rotate(25 38 396)"/>' +
        '<ellipse cx="23" cy="472" rx="8" ry="4" transform="rotate(-25 23 472)"/>' +
      '</g>' +
      '<g transform="translate(30,152)">' +
        '<circle cx="-7" cy="-5" r="9" fill="#e6929b"/>' +
        '<circle cx="7" cy="-5" r="9" fill="#dc7d88"/>' +
        '<circle cx="-8" cy="6" r="9" fill="#d97582"/>' +
        '<circle cx="8" cy="6" r="9" fill="#e89aa2"/>' +
        '<circle cx="0" cy="-9" r="9" fill="#efaab1"/>' +
        '<circle cx="0" cy="1" r="5" fill="#f5cf82"/>' +
      '</g>' +
      '<g transform="translate(30,282)">' +
        '<circle cx="-5" cy="-4" r="6" fill="#89a9d9"/>' +
        '<circle cx="5" cy="-4" r="6" fill="#7c9ed1"/>' +
        '<circle cx="-5" cy="5" r="6" fill="#7c9ed1"/>' +
        '<circle cx="5" cy="5" r="6" fill="#89a9d9"/>' +
        '<circle cx="0" cy="1" r="3.5" fill="#f6d588"/>' +
      '</g>' +
      '<g transform="translate(30,432)">' +
        '<circle cx="-6" cy="-4" r="8" fill="#e38893"/>' +
        '<circle cx="6" cy="-4" r="8" fill="#d4707d"/>' +
        '<circle cx="0" cy="6" r="8" fill="#ea9ca5"/>' +
        '<circle cx="0" cy="0" r="4.5" fill="#f5cf82"/>' +
      '</g>' +
      '<path d="M30 588 L30 624 M30 624 L20 666 M30 624 L30 670 M30 624 L40 666" stroke="#c75c6c" stroke-width="2.6" stroke-linecap="round"/>' +
      '<circle cx="30" cy="622" r="5" fill="#e2a39c"/>' +
    '</svg>';
  }

  packs.push({
    id: "mothers_day",
    tier: 3,
    nameEn: "Mother's Day",
    nameVi: "Ngày của Mẹ",
    secs: 1.38,
    sceneTitle: function (ctx) {
      if (ctx && ctx.phase === "peak") {
        return ["Mother's Day", "Ngày của Mẹ"];
      }
      return ["Mother's Day Tribute", "Tri ân Ngày của Mẹ"];
    },
    pillHtml: function () {
      return '<span class="hol-mothers-pill">' +
        '<svg width="16" height="16" viewBox="0 0 16 16" style="vertical-align:-2px;margin-right:6px"><circle cx="8" cy="5" r="3.2" fill="#f4b7af"/><circle cx="5.2" cy="8.5" r="3.2" fill="#e4938b"/><circle cx="10.8" cy="8.5" r="3.2" fill="#e4938b"/><circle cx="8" cy="8" r="2.2" fill="#ffe09c"/></svg>' +
        '<b>Mother’s Day</b> · Ngày của Mẹ</span>';
    },
    ambient: function () {
      return {
        stageClass: "hol-mothers-stage",
        tintCss: "radial-gradient(ellipse at 20% 10%, rgba(244,183,175,0.22) 0%, rgba(246,207,134,0.10) 42%, rgba(11,27,58,0) 72%)",
        decorHtml: '<svg width="1920" height="880" viewBox="0 0 1920 880" xmlns="http://www.w3.org/2000/svg" opacity="0.24">' +
          '<g transform="translate(1828,84)" fill="#f2b2aa">' +
            '<circle cx="-10" cy="-6" r="12"/><circle cx="10" cy="-6" r="12"/><circle cx="0" cy="10" r="12"/><circle cx="0" cy="0" r="6" fill="#ffe3a3"/>' +
          '</g>' +
        '</svg>',
        particleSvg: function (i) {
          if (i % 2 === 0) {
            return '<svg width="18" height="18" viewBox="0 0 20 20"><path d="M10 2 C15 5, 17 11, 10 18 C3 11, 5 5, 10 2 Z" fill="#f2b0a8" opacity="0.78"/></svg>';
          }
          return '<svg width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="4.5" fill="#ffe2a4" opacity="0.75"/></svg>';
        },
        motion: "float-up"
      };
    },
    classBannerHtml: function (ctx, c) {
      var cname = classNameOf(ctx, c);
      var leave = isLeave(ctx, c);
      var icon = '<svg width="26" height="26" viewBox="0 0 26 26" style="margin-right:12px;-webkit-flex-shrink:0;flex-shrink:0"><circle cx="13" cy="13" r="11" fill="#593047" stroke="#f6c2ba" stroke-width="1.6"/><circle cx="10" cy="11" r="4" fill="#f4b7af"/><circle cx="16" cy="11" r="4" fill="#e59790"/><circle cx="13" cy="16" r="4" fill="#f4b7af"/><circle cx="13" cy="13" r="2.5" fill="#ffe3a1"/></svg>';
      if (leave) {
        return '<div class="hol-class-ribbon hol-mothers-ribbon rise d3">' + icon +
          '<span>Mừng <b>Ngày của Mẹ</b> · Tối nay các bạn lớp <b>' + cname + '</b> hãy đọc tặng Mẹ một trang sách tiếng Anh thật hay nhé!</span></div>';
      }
      return '<div class="hol-class-ribbon hol-mothers-ribbon rise d3">' + icon +
        '<span>Tri ân những người Mẹ của lớp <b>' + cname + '</b> · Thank you, Mums, for every packed bag and patient evening!</span></div>';
    },
    tickerBits: function (ctx) {
      if (ctx && ctx.phase === "peak") {
        return [
          "<b>Happy Mother’s Day · Chúc mừng Ngày của Mẹ</b> Cảm ơn Mẹ — người lắng nghe đầu tiên phía sau mỗi giọng đọc tự tin tại HEC",
          "<b>Tonight’s Gift for Mum</b> Đọc vang tặng Mẹ một đoạn văn tiếng Anh con yêu thích trước giờ đi ngủ nhé!"
        ];
      }
      return [
        "<b>Chủ nhật này là Ngày của Mẹ</b> Tri ân từng buổi chiều Mẹ chuẩn bị cặp sách, đưa đón và kiên nhẫn đồng hành cùng con",
        "<b>Her Quiet Patience</b> Mỗi học sinh tự tin nói tiếng Anh đều lớn lên từ sự dịu dàng và bền bỉ của Mẹ"
      ];
    },
    sceneHtml: function (ctx) {
      var peak = ctx && ctx.phase === "peak";
      var q = pickQuote(ctx);
      var stars = pickStars(ctx, 3);
      var platesHtml = "", i, s;
      for (i = 0; i < 3; i++) {
        s = stars[i];
        platesHtml += '<div class="hol-mothers-plate" data-fx="pop" data-at="' + (12 + i * 4) + '">' +
          '<div class="hol-mothers-plate-ex">Ex Libris ★ Reader</div>' +
          photo(ctx, s, 62) +
          '<div class="hol-mothers-plate-nm">' + esc(ctx, s.name) + '</div>' +
          '<div class="hol-mothers-plate-cls">Class ' + esc(ctx, s.class_name || "HEC") + '</div>' +
        '</div>';
      }

      var titleHtml = peak
        ? 'Happy Mother’s Day — to the <span class="gold">first listener</span> of every brave voice.'
        : 'Behind every confident reader is <span class="gold">a mother’s quiet patience</span>.';
      var proseTxt = peak
        ? "Hôm nay, HEC xin viết lời cảm ơn dịu dàng nhất gửi tới những người Mẹ Hà Nội — người đã chọn lớp, nhắn từng dòng Zalo hỏi thăm, và lặng lẽ mỉm cười ngoài khung cửa lớp."
        : "Trước thềm Ngày của Mẹ Chủ nhật này, chúng con tri ân hàng trăm khoảnh khắc thầm lặng Mẹ dành cho con mỗi tuần — từ chiếc cặp sách gọn gàng tới trang sách đọc chung dưới ánh đèn.";

      return '<div class="hol-mothers">' +
        '<div class="hol-mothers-lamp">' + mothersLampSvg() + '</div>' +
        '<div class="hol-mothers-lamp-glow" data-fx="halo"></div>' +
        '<div class="hol-mothers-book">' +
          '<div class="hol-mothers-spread">' +
            '<div class="hol-mothers-bookmark">' + mothersBookmarkSvg() + '</div>' +
            '<div class="hol-mothers-page hol-mothers-page-left">' +
              '<div>' +
                '<div class="hol-mothers-runhead rise">' +
                  '<span>Chapter I · Her Unseen Hours</span>' +
                  '<span>Ngày của Mẹ</span>' +
                '</div>' +
                '<div class="hol-mothers-title" data-fx="words" data-at="4">' + titleHtml + '</div>' +
                '<div class="hol-mothers-lede rise d1">' +
                  '<div class="hol-mothers-dropcap">M</div>' +
                  '<div class="hol-mothers-prose">' + esc(ctx, proseTxt) + '</div>' +
                '</div>' +
                '<div class="hol-mothers-acts">' +
                  '<div class="hol-mothers-act" data-fx="row" data-at="10">' +
                    '<div class="hol-mothers-act-time">17:15</div>' +
                    '<div class="hol-mothers-act-txt">Packing schoolbags &amp; a warm snack right after her own workday.<span class="hol-mothers-act-vi">Chuẩn bị cặp sách, bữa xế và đưa con qua phố Láng sau giờ làm.</span></div>' +
                  '</div>' +
                  '<div class="hol-mothers-act" data-fx="row" data-at="14">' +
                    '<div class="hol-mothers-act-time">19:00</div>' +
                    '<div class="hol-mothers-act-txt">Reading monthly progress notes &amp; cheering every small step forward.<span class="hol-mothers-act-vi">Kiên nhẫn dõi theo từng nhận xét của thầy cô, không tạo áp lực.</span></div>' +
                  '</div>' +
                  '<div class="hol-mothers-act" data-fx="row" data-at="18">' +
                    '<div class="hol-mothers-act-time">21:15</div>' +
                    '<div class="hol-mothers-act-txt">Listening by the bedside lamp as her child reads an English book aloud.<span class="hol-mothers-act-vi">Mỉm cười lắng nghe con đọc vang trang sách tiếng Anh trước giờ ngủ.</span></div>' +
                  '</div>' +
                '</div>' +
              '</div>' +
              '<div class="hol-mothers-folio rise d3">— Page I · Dedicated to Every Mother at Happy English Club, Đống Đa —</div>' +
            '</div>' +
            '<div class="hol-mothers-page hol-mothers-page-right">' +
              '<div>' +
                '<div class="hol-mothers-runhead rise">' +
                  '<span>Chapter II · Voices She Helped Grow</span>' +
                  '<span>Tiếng Đọc Tặng Mẹ</span>' +
                '</div>' +
                '<div class="hol-mothers-quote" data-fx="pop" data-at="8">' +
                  '<div class="hol-mothers-quote-txt">“' + esc(ctx, q.message) + '”</div>' +
                  '<div class="hol-mothers-quote-by">— ' + esc(ctx, q.name) + (q.relation ? ' · ' + esc(ctx, q.relation) : '') + '</div>' +
                '</div>' +
                '<div class="hol-mothers-plates-lbl rise d2">Young Readers Growing in Her Warmth · Những Giọng Đọc Lớn Lên Bên Mẹ</div>' +
                '<div class="hol-mothers-plates">' + platesHtml + '</div>' +
              '</div>' +
              '<div class="hol-mothers-gift rise d4" data-fx="sheen">' +
                '<div class="hol-mothers-gift-kicker">★ Bedside Storybook Gift · Món Quà Nhỏ Tối Nay Tặng Mẹ</div>' +
                '<div class="hol-mothers-gift-en">Read one favourite English paragraph aloud to Mum &amp; say: “Thank you for always believing in me, Mum!”</div>' +
                '<div class="hol-mothers-gift-vi">Tối nay con hãy đọc tặng Mẹ một đoạn tiếng Anh thật hay và ôm Mẹ thật chặt nhé!</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    }
  });

  /* ==========================================================================
   * 3. INTERNATIONAL CHILDREN'S DAY (1/6) — "childrens_day"
   *    Grand Sky-Atlas of Hot-Air Balloons & Origami Paper Airplanes
   * ========================================================================== */
  function childrensSkySvg() {
    return '<svg viewBox="0 0 1792 800" xmlns="http://www.w3.org/2000/svg">' +
      '<g fill="none" stroke="#ffe49e" stroke-opacity="0.22" stroke-width="1.4" stroke-dasharray="8 8">' +
        '<path d="M560 660 Q1140 450 1770 530"/>' +
        '<path d="M580 410 Q1160 220 1770 290"/>' +
        '<path d="M620 170 Q1180 30 1760 95"/>' +
      '</g>' +
      '<text x="1038" y="38" text-anchor="middle" fill="#ffe7a8" fill-opacity="0.58" font-size="11" font-weight="700" letter-spacing="2.4">ALT 1,200M · IMAGINATION</text>' +
      '<text x="694" y="388" fill="#ffe7a8" fill-opacity="0.52" font-size="11" font-weight="700" letter-spacing="2.4">ALTITUDE 800M · CURIOSITY &amp; BOOKS</text>' +
      '<circle cx="1540" cy="88" r="56" fill="#fff1b8" opacity="0.26"/>' +
      '<circle cx="1540" cy="88" r="32" fill="#fff7d6" opacity="0.42"/>' +
      '<g fill="#ffffff" opacity="0.18">' +
        '<path d="M0 756 Q90 690 190 732 Q290 676 410 728 Q530 684 650 738 Q780 680 910 734 Q1050 672 1190 730 Q1330 678 1470 732 Q1620 674 1792 728 L1792 800 L0 800 Z"/>' +
      '</g>' +
      '<path d="M460 230 C560 150, 650 165, 718 118" fill="none" stroke="#fff3c4" stroke-width="2.2" stroke-dasharray="6 6" opacity="0.72"/>' +
      '<g transform="translate(724,112) rotate(-18)">' +
        '<polygon points="0,0 -34,-10 -24,3" fill="#ffffff"/>' +
        '<polygon points="0,0 -24,3 -27,13" fill="#cfe6ff"/>' +
        '<polygon points="0,0 -27,13 -16,7" fill="#ffd978"/>' +
      '</g>' +
      '<path d="M980 510 C1070 462, 1140 472, 1216 426" fill="none" stroke="#fff3c4" stroke-width="2" stroke-dasharray="6 6" opacity="0.65"/>' +
      '<g transform="translate(1224,420) rotate(-22)">' +
        '<polygon points="0,0 -30,-9 -21,3" fill="#ffffff"/>' +
        '<polygon points="0,0 -21,3 -24,11" fill="#cfe6ff"/>' +
      '</g>' +
    '</svg>';
  }

  var BALLOON_PALETTES = [
    { a: "#ff6b4a", b: "#ffb347", c: "#fff3d6", band: "#ffe082" },
    { a: "#18b2a6", b: "#4fd1c5", c: "#fff8e7", band: "#ffd56b" },
    { a: "#3b6ef5", b: "#6ea8fe", c: "#fff5db", band: "#ffd978" },
    { a: "#2fb36d", b: "#7be0a8", c: "#fff9e8", band: "#ffd86e" },
    { a: "#e04666", b: "#ff8fa3", c: "#fff4e0", band: "#ffe08a" },
    { a: "#7c52d9", b: "#b18cff", c: "#fff5e4", band: "#ffd978" }
  ];

  function balloonCanopySvg(idx) {
    var p = BALLOON_PALETTES[idx % BALLOON_PALETTES.length];
    return '<svg viewBox="0 0 172 144" xmlns="http://www.w3.org/2000/svg">' +
      '<line x1="68" y1="114" x2="72" y2="138" stroke="#ffe09c" stroke-width="2"/>' +
      '<line x1="104" y1="114" x2="100" y2="138" stroke="#ffe09c" stroke-width="2"/>' +
      '<line x1="86" y1="116" x2="86" y2="138" stroke="#ffe09c" stroke-width="1.6"/>' +
      '<ellipse cx="86" cy="123" rx="6" ry="8" fill="#ffdf85" opacity="0.85"/>' +
      '<path d="M86 8 C34 8, 20 56, 44 94 L66 116 L106 116 L128 94 C152 56, 138 8, 86 8 Z" fill="' + p.a + '" stroke="#fff5dc" stroke-width="2"/>' +
      '<path d="M86 8 C54 8, 44 56, 60 94 L74 116 L98 116 L112 94 C128 56, 118 8, 86 8 Z" fill="' + p.b + '"/>' +
      '<path d="M86 8 C72 8, 68 56, 75 94 L81 116 L91 116 L97 94 C104 56, 100 8, 86 8 Z" fill="' + p.c + '"/>' +
      '<path d="M33 56 Q86 68 139 56" fill="none" stroke="' + p.band + '" stroke-width="5"/>' +
      '<rect x="64" y="113" width="44" height="6" rx="3" fill="#c98a4b" stroke="#ffe6a6" stroke-width="1.2"/>' +
      '<rect x="62" y="135" width="48" height="8" rx="3" fill="#b87638" stroke="#ffe6a6" stroke-width="1.2"/>' +
    '</svg>';
  }

  packs.push({
    id: "childrens_day",
    tier: 2,
    nameEn: "International Children's Day",
    nameVi: "Quốc tế Thiếu nhi 1/6",
    secs: 1.42,
    sceneTitle: function (ctx) {
      if (ctx && ctx.phase === "peak") {
        return ["Children's Day 1/6", "Quốc tế Thiếu nhi 1/6"];
      }
      return ["Summer Sky-Atlas · 1/6", "Đón Thiếu nhi 1/6"];
    },
    pillHtml: function (ctx) {
      var lbl = (ctx && ctx.phase === "peak") ? "Mừng Thiếu nhi 1/6" : "Đón ngày 1/6";
      return '<span class="hol-childrens16-pill">' +
        '<svg width="16" height="16" viewBox="0 0 16 16" style="vertical-align:-2px;margin-right:6px"><path d="M8 1 C4 1, 3 5.5, 5 9 L6.5 11.5 L9.5 11.5 L11 9 C13 5.5, 12 1, 8 1 Z" fill="#ff7a45" stroke="#ffe08a" stroke-width="1.2"/><rect x="6.3" y="12.5" width="3.4" height="2.4" rx="1" fill="#ffd978"/></svg>' +
        '<b>1/6</b> · ' + lbl + '</span>';
    },
    ambient: function () {
      return {
        stageClass: "hol-childrens16-stage",
        tintCss: "radial-gradient(ellipse at 78% 12%, rgba(255,217,120,0.24) 0%, rgba(47,134,201,0.18) 45%, rgba(11,27,58,0) 74%)",
        decorHtml: '<svg width="1920" height="880" viewBox="0 0 1920 880" xmlns="http://www.w3.org/2000/svg" opacity="0.26">' +
          '<g transform="translate(1820,92)">' +
            '<path d="M0 -34 C-22 -34, -28 -10, -16 10 L-8 22 L8 22 L16 10 C28 -10, 22 -34, 0 -34 Z" fill="#ff8352" stroke="#ffe194" stroke-width="1.5"/>' +
            '<rect x="-8" y="26" width="16" height="9" rx="3" fill="#ffd978"/>' +
          '</g>' +
        '</svg>',
        particleSvg: function (i) {
          if (i % 3 === 0) {
            return '<svg width="22" height="22" viewBox="0 0 24 24"><polygon points="22,3 2,11 10,14 13,21" fill="#ffffff" opacity="0.82"/><polygon points="22,3 10,14 13,21" fill="#ffd978" opacity="0.82"/></svg>';
          }
          if (i % 3 === 1) {
            return '<svg width="20" height="20" viewBox="0 0 20 20"><polygon points="10,1 12.5,7.5 19,10 12.5,12.5 10,19 7.5,12.5 1,10 7.5,7.5" fill="#ffe18c" opacity="0.85"/></svg>';
          }
          return '<svg width="24" height="16" viewBox="0 0 24 16"><path d="M4 13 Q2 13 2 10.5 Q2 8 5 8 Q6 4 10.5 4 Q14.5 4 16 7 Q19.5 7 20 10 Q20.5 13 17.5 13 Z" fill="#ffffff" opacity="0.65"/></svg>';
        },
        motion: "float-up"
      };
    },
    classBannerHtml: function (ctx, c) {
      var cname = classNameOf(ctx, c);
      var leave = isLeave(ctx, c);
      var icon = '<svg width="26" height="26" viewBox="0 0 26 26" style="margin-right:12px;-webkit-flex-shrink:0;flex-shrink:0"><path d="M13 2 C7.5 2, 6 8, 9 13 L10.8 16.5 L15.2 16.5 L17 13 C20 8, 18.5 2, 13 2 Z" fill="#ff7a45" stroke="#ffe18c" stroke-width="1.5"/><rect x="10.2" y="18.5" width="5.6" height="4.2" rx="1.5" fill="#ffd978"/></svg>';
      if (leave) {
        return '<div class="hol-class-ribbon hol-childrens16-ribbon rise d3">' + icon +
          '<span>Chúc mừng <b>Quốc tế Thiếu nhi 1/6</b> tới các phi hành gia nhí lớp <b>' + cname + '</b>! · Keep flying high with curious questions!</span></div>';
      }
      return '<div class="hol-class-ribbon hol-childrens16-ribbon rise d3">' + icon +
        '<span>Mừng mùa <b>Thiếu nhi 1/6</b> &amp; khởi động mùa hè rực rỡ cùng lớp <b>' + cname + '</b>! · Ready for brave voices today!</span></div>';
    },
    tickerBits: function (ctx) {
      if (ctx && ctx.phase === "peak") {
        return [
          "<b>Chúc mừng Quốc tế Thiếu nhi 1/6!</b> Chúc các bạn nhỏ tại HEC luôn giữ trọn trí tò mò, niềm vui đọc sách và dũng khí nói tiếng Anh thật to",
          "<b>Summer Reading Spirit</b> Câu lạc bộ Đọc sách Thứ Bảy miễn phí (14:00–16:00) luôn rộng cửa đón các bạn nhỏ mê khám phá!"
        ];
      }
      return [
        "<b>Đếm ngược tới Quốc tế Thiếu nhi 1/6</b> Cùng ngắm khinh khí cầu vinh danh những gương mặt học viên tự tin của HEC!",
        "<b>Growing Curious Minds (Age 4 to Grade 12)</b> Đọc sách thật, viết sáng tạo và tự tin thuyết trình mỗi tuần tại Đống Đa, Hà Nội"
      ];
    },
    sceneHtml: function (ctx) {
      var peak = ctx && ctx.phase === "peak";
      var stats = getStats(ctx);
      var stars = pickStars(ctx, 6);
      var altLabels = ["ALT 1,250M · PILOT", "ALT 1,180M · READER", "ALT 1,220M · SPEAKER", "ALT 920M · EXPLORER", "ALT 880M · BUILDER", "ALT 940M · THINKER"];

      function balloonHtml(idx) {
        var s = stars[idx];
        var fx = (idx % 2 === 0) ? "bob" : "pop";
        return '<div class="hol-childrens16-balloon" data-fx="' + fx + '" data-at="' + (6 + idx * 3) + '">' +
          '<div class="hol-childrens16-canopy">' + balloonCanopySvg(idx) + '</div>' +
          '<div class="hol-childrens16-basket">' +
            photo(ctx, s, 64) +
            '<div class="hol-childrens16-bmeta">' +
              '<span class="hol-childrens16-btag">' + altLabels[idx] + '</span>' +
              '<div class="hol-childrens16-bname">' + esc(ctx, s.name) + '</div>' +
              '<div class="hol-childrens16-bcls">Class ' + esc(ctx, s.class_name || "HEC") + '</div>' +
            '</div>' +
          '</div>' +
        '</div>';
      }

      var pillTxt = peak ? "1/6 · Happy International Children's Day!" : "May 25–Jun 1 · Children's Day &amp; Summer Lift-Off";
      var headHtml = peak
        ? 'Happy Children’s Day 1/6 — <span class="gold">fly high</span>, brave young thinkers!'
        : 'Counting down to 1/6 — watch <span class="gold">young imaginations</span> soar into summer!';
      var viTxt = peak
        ? "Chúc mừng Quốc tế Thiếu nhi 1/6! Chúc các bạn nhỏ từ 4 đến 15 tuổi tại HEC một mùa hè ngập tràn tiếng cười, sách hay và sự tự tin cất cao tiếng nói."
        : "Đón chào ngày Quốc tế Thiếu nhi 1/6 và mùa hè khám phá! Mỗi câu tiếng Anh con mạnh dạn nói ra trên lớp là một chuyến bay cao của trí tưởng tượng.";

      return '<div class="hol-childrens16">' +
        '<div class="hol-childrens16-sky">' + childrensSkySvg() + '</div>' +
        '<div class="hol-childrens16-stage">' +
          '<div class="hol-childrens16-left">' +
            '<div class="hol-childrens16-charter" data-fx="slide">' +
              '<span class="hol-childrens16-pill-tag">' + pillTxt + '</span>' +
              '<div class="hol-childrens16-headline" data-fx="words" data-at="4">' + headHtml + '</div>' +
              '<div class="hol-childrens16-vi">' + esc(ctx, viTxt) + '</div>' +
              '<div class="hol-childrens16-en">Celebrating every child who raises a hand, reads real books, and dares to test big ideas out loud every week.</div>' +
              '<div class="hol-childrens16-dials">' +
                '<div class="hol-childrens16-dial">' +
                  '<div class="hol-childrens16-dial-n" data-fx="count">' + fmt(ctx, stats.students) + '</div>' +
                  '<div class="hol-childrens16-dial-l">Flyers · Học viên</div>' +
                '</div>' +
                '<div class="hol-childrens16-dial">' +
                  '<div class="hol-childrens16-dial-n" data-fx="count">' + fmt(ctx, stats.classes) + '</div>' +
                  '<div class="hol-childrens16-dial-l">Classes · Lớp học</div>' +
                '</div>' +
                '<div class="hol-childrens16-dial">' +
                  '<div class="hol-childrens16-dial-n">4–G12</div>' +
                  '<div class="hol-childrens16-dial-l">Common Core ELA</div>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div class="hol-childrens16-spark rise d3" data-fx="sheen">' +
              '<div class="hol-childrens16-spark-hd">✈ 1/6 Sky-Atlas Question for Kids · Câu Hỏi Bay Cao Ngày 1/6</div>' +
              '<div class="hol-childrens16-spark-q">“If your hot-air balloon could land anywhere in the world this summer, where would you go first?”</div>' +
              '<div class="hol-childrens16-spark-vi">Nếu chiếc khinh khí cầu này đưa con tới bất cứ nơi nào mùa hè này, con sẽ chọn đáp xuống đâu?</div>' +
            '</div>' +
          '</div>' +
          '<div class="hol-childrens16-fleet">' +
            '<div class="hol-childrens16-col">' + balloonHtml(0) + balloonHtml(3) + '</div>' +
            '<div class="hol-childrens16-col hol-childrens16-col-mid">' + balloonHtml(1) + balloonHtml(4) + '</div>' +
            '<div class="hol-childrens16-col">' + balloonHtml(2) + balloonHtml(5) + '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    }
  });

  /* ==========================================================================
   * 4. FATHER'S DAY — "fathers_day"
   *    Harbour Lighthouse & Navigator's Brass Study ("For the Dads at Pick-Up")
   * ========================================================================== */
  function fathersCoastSvg() {
    return '<svg viewBox="0 0 1792 800" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
        '<linearGradient id="hfBeam" x1="1" y1="0.2" x2="0" y2="0.55">' +
          '<stop offset="0%" stop-color="#ffe7a6" stop-opacity="0.46"/>' +
          '<stop offset="45%" stop-color="#f2c46d" stop-opacity="0.16"/>' +
          '<stop offset="100%" stop-color="#f2c46d" stop-opacity="0"/>' +
        '</linearGradient>' +
        '<linearGradient id="hfTower" x1="0" y1="0" x2="1" y2="0">' +
          '<stop offset="0%" stop-color="#efe5cf"/>' +
          '<stop offset="55%" stop-color="#d4c3a3"/>' +
          '<stop offset="100%" stop-color="#9e8a6b"/>' +
        '</linearGradient>' +
      '</defs>' +
      '<g stroke="#9ec0dc" stroke-opacity="0.10" stroke-width="1" fill="none">' +
        '<line x1="0" y1="200" x2="1792" y2="200"/>' +
        '<line x1="0" y1="420" x2="1792" y2="420"/>' +
        '<line x1="600" y1="0" x2="600" y2="800"/>' +
        '<line x1="1220" y1="0" x2="1220" y2="800"/>' +
        '<circle cx="1526" cy="162" r="210" stroke="#e8be6b" stroke-opacity="0.18" stroke-dasharray="6 6"/>' +
        '<circle cx="1526" cy="162" r="340" stroke="#e8be6b" stroke-opacity="0.12" stroke-dasharray="4 8"/>' +
      '</g>' +
      '<g fill="#fff4d2" opacity="0.72">' +
        '<circle cx="1290" cy="64" r="2.5"/><circle cx="1356" cy="96" r="2"/><circle cx="1418" cy="52" r="3.2"/>' +
        '<circle cx="1660" cy="78" r="2.4"/><circle cx="1720" cy="128" r="2"/>' +
      '</g>' +
      '<polygon points="1508,162 180,34 180,456" fill="url(#hfBeam)"/>' +
      '<rect x="0" y="548" width="1792" height="252" fill="#061320" opacity="0.58"/>' +
      '<g stroke="#f4cd7c" stroke-opacity="0.32" stroke-width="2" fill="none">' +
        '<path d="M1260 584 Q1380 576 1500 584 T1740 584"/>' +
        '<path d="M1310 612 Q1430 604 1550 612 T1760 612"/>' +
        '<path d="M1360 642 Q1480 636 1600 642"/>' +
      '</g>' +
      '<path d="M1320 574 Q1420 512 1530 516 Q1650 518 1792 564 L1792 610 L1320 610 Z" fill="#132538" stroke="#45617d" stroke-width="1.5"/>' +
      '<g>' +
        '<polygon points="1484,522 1500,214 1552,214 1568,522" fill="url(#hfTower)" stroke="#5b4b36" stroke-width="1.5"/>' +
        '<polygon points="1495,310 1557,310 1560,362 1492,362" fill="#1c3b59"/>' +
        '<polygon points="1488,424 1564,424 1566,476 1486,476" fill="#1c3b59"/>' +
        '<rect x="1517" y="250" width="18" height="28" rx="9" fill="#0d2236" stroke="#d9a84e" stroke-width="1.5"/>' +
        '<rect x="1517" y="380" width="18" height="26" rx="9" fill="#0d2236" stroke="#d9a84e" stroke-width="1.5"/>' +
        '<rect x="1488" y="202" width="76" height="14" rx="4" fill="#d9a84e" stroke="#fff0c4" stroke-width="1.2"/>' +
        '<rect x="1500" y="136" width="52" height="66" rx="6" fill="#fff2c2" stroke="#d9a84e" stroke-width="2.5"/>' +
        '<line x1="1517" y1="136" x2="1517" y2="202" stroke="#b58331" stroke-width="2"/>' +
        '<line x1="1535" y1="136" x2="1535" y2="202" stroke="#b58331" stroke-width="2"/>' +
        '<circle cx="1526" cy="168" r="18" fill="#ffffff"/>' +
        '<path d="M1494 136 Q1526 98 1558 136 Z" fill="#b88430" stroke="#ffe7a6" stroke-width="1.5"/>' +
        '<line x1="1526" y1="84" x2="1526" y2="108" stroke="#ffe7a6" stroke-width="2.2"/>' +
        '<circle cx="1526" cy="82" r="4" fill="#ffe7a6"/>' +
      '</g>' +
    '</svg>';
  }

  packs.push({
    id: "fathers_day",
    tier: 3,
    nameEn: "Father's Day",
    nameVi: "Ngày của Cha",
    secs: 1.38,
    sceneTitle: function (ctx) {
      if (ctx && ctx.phase === "peak") {
        return ["Father's Day", "Ngày của Cha"];
      }
      return ["Father's Day Tribute", "Tri ân Ngày của Cha"];
    },
    pillHtml: function () {
      return '<span class="hol-fathers-pill">' +
        '<svg width="16" height="16" viewBox="0 0 16 16" style="vertical-align:-2px;margin-right:6px"><polygon points="6,14 7,5 9,5 10,14" fill="#f4cc7b"/><circle cx="8" cy="3.5" r="2.2" fill="#fff4cf"/><path d="M8 3.5 L1 1.5 L1 5.5 Z" fill="#ffe29a" opacity="0.7"/></svg>' +
        '<b>Father’s Day</b> · Ngày của Cha</span>';
    },
    ambient: function () {
      return {
        stageClass: "hol-fathers-stage",
        tintCss: "radial-gradient(ellipse at 84% 16%, rgba(244,204,123,0.22) 0%, rgba(18,49,77,0.22) 48%, rgba(11,27,58,0) 74%)",
        decorHtml: '<svg width="1920" height="880" viewBox="0 0 1920 880" xmlns="http://www.w3.org/2000/svg" opacity="0.24">' +
          '<g transform="translate(1824,90)" stroke="#e8be6b" fill="none">' +
            '<circle cx="0" cy="0" r="46" stroke-width="1.5"/>' +
            '<line x1="0" y1="-54" x2="0" y2="54" stroke-width="1.2"/>' +
            '<line x1="-54" y1="0" x2="54" y2="0" stroke-width="1.2"/>' +
          '</g>' +
        '</svg>',
        particleSvg: function (i) {
          if (i % 2 === 0) {
            return '<svg width="18" height="18" viewBox="0 0 20 20"><polygon points="10,2 12,8 18,10 12,12 10,18 8,12 2,10 8,8" fill="#f5cf80" opacity="0.8"/></svg>';
          }
          return '<svg width="14" height="14" viewBox="0 0 14 14"><circle cx="7" cy="7" r="3.5" fill="#bfe0f7" opacity="0.7"/></svg>';
        },
        motion: "twinkle"
      };
    },
    classBannerHtml: function (ctx, c) {
      var cname = classNameOf(ctx, c);
      var leave = isLeave(ctx, c);
      var icon = '<svg width="26" height="26" viewBox="0 0 26 26" style="margin-right:12px;-webkit-flex-shrink:0;flex-shrink:0"><circle cx="13" cy="13" r="11" fill="#102a42" stroke="#f5ce7e" stroke-width="1.6"/><polygon points="11,21 12,9 14,9 15,21" fill="#f5ce7e"/><circle cx="13" cy="7" r="2.6" fill="#fff6d6"/></svg>';
      if (leave) {
        return '<div class="hol-class-ribbon hol-fathers-ribbon rise d3">' + icon +
          '<span>Mừng <b>Ngày của Cha</b> · Cảm ơn những người Bố đang đón lớp <b>' + cname + '</b>! Các con đừng quên đập tay cảm ơn Bố nhé!</span></div>';
      }
      return '<div class="hol-class-ribbon hol-fathers-ribbon rise d3">' + icon +
        '<span>Tri ân những người Cha của lớp <b>' + cname + '</b> · Thank you, Dads, for being the steady anchor behind every lesson!</span></div>';
    },
    tickerBits: function (ctx) {
      if (ctx && ctx.phase === "peak") {
        return [
          "<b>Happy Father’s Day · Chúc mừng Ngày của Cha</b> Gửi lời cảm ơn sâu sắc tới những người Bố lặng lẽ đưa đón và làm điểm tựa vững chãi cho con",
          "<b>Ride-Home High-Five</b> Khi Bố đón tan học tối nay, các con hãy nói: “Thanks for always having my back, Dad!”"
        ];
      }
      return [
        "<b>Chủ nhật tuần này là Ngày của Cha</b> Cảm ơn những người Bố kiên nhẫn đợi con lúc 20:30 sau một ngày dài làm việc",
        "<b>Steady Harbour Light</b> Sự đồng hành trầm lặng của Bố giúp con thêm vững tâm nói lớn và thử thách bản thân mỗi tuần"
      ];
    },
    sceneHtml: function (ctx) {
      var peak = ctx && ctx.phase === "peak";
      var evening = (ctx && ctx.timeOfDay === "evening") || (ctx && ctx.focusMode === "leave");
      var stars = pickStars(ctx, 3);
      var q = pickQuote(ctx);
      var bearings = ["BEARING 01 · NORTH STAR", "BEARING 02 · STEADY COMPASS", "BEARING 03 · VOYAGER"];
      var dialsHtml = "", i, s;
      for (i = 0; i < 3; i++) {
        s = stars[i];
        dialsHtml += '<div class="hol-fathers-dial" data-fx="pop" data-at="' + (10 + i * 4) + '">' +
          photo(ctx, s, 66) +
          '<div class="hol-fathers-dial-meta">' +
            '<div class="hol-fathers-dial-brg">' + bearings[i] + '</div>' +
            '<div class="hol-fathers-dial-nm">' + esc(ctx, s.name) + '</div>' +
            '<div class="hol-fathers-dial-cls">Class ' + esc(ctx, s.class_name || "HEC") + '</div>' +
          '</div>' +
        '</div>';
      }

      var badgeTxt = peak ? "Father's Day · Celebrating Hanoi Fathers" : "Father's Day Tribute · For the Dads at Pick-Up";
      var headHtml = peak
        ? 'Happy Father’s Day — to the <span class="gold">steady lighthouse</span> behind every confident child.'
        : 'For the dads waiting at pick-up — <span class="gold">the quiet anchor</span> behind every brave voice.';
      var viTxt = evening
        ? "20:30 tối ở ngõ 242 Láng, có những người Bố vẫn lặng lẽ dựng xe máy đợi con sau một ngày dài làm việc, mũ bảo hiểm cầm sẵn trên tay. Ít khi Bố được vinh danh trên màn hình — hôm nay, HEC xin gửi lời tri ân ấm áp nhất tới Bố!"
        : "Việt Nam có 8/3 và 20/10 thật rực rỡ cho Mẹ, còn những người Bố kiên nhẫn đưa đón con dưới nắng mưa lại hiếm khi nhận lời cảm ơn trên màn hình. Nhân Ngày của Cha, cảm ơn Bố đã luôn là ngọn hải đăng vững chãi của con.";

      return '<div class="hol-fathers">' +
        '<div class="hol-fathers-coast">' + fathersCoastSvg() + '</div>' +
        '<div class="hol-fathers-lantern-halo" data-fx="halo"></div>' +
        '<div class="hol-fathers-body">' +
          '<div class="hol-fathers-left">' +
            '<div class="hol-fathers-log" data-fx="slide">' +
              '<div class="hol-fathers-log-top">' +
                '<span class="hol-fathers-badge">' + badgeTxt + '</span>' +
                '<span class="hol-fathers-coords">21°01\'N · 105°48\'E · LÁNG HARBOUR LOG</span>' +
              '</div>' +
              '<div class="hol-fathers-headline" data-fx="words" data-at="4">' + headHtml + '</div>' +
              '<div class="hol-fathers-vi">' + esc(ctx, viTxt) + '</div>' +
              '<div class="hol-fathers-en">Fathers Waiting on Motorbikes or in Reception Never Ask for Applause — Yet Every Question You Ask on the Ride Home Fuels Your Child’s Confidence.</div>' +
            '</div>' +
            '<div class="hol-fathers-dials">' + dialsHtml + '</div>' +
            '<div class="hol-fathers-prompt rise d4" data-fx="sheen">' +
              '<div class="hol-fathers-prompt-hd">⚓ Motorbike Ride-Home High-Five · Lời Nhắn Tặng Bố Tối Nay</div>' +
              '<div class="hol-fathers-prompt-en">Give Dad a big high-five at pick-up and say: “Thanks for always having my back, Dad!”</div>' +
              '<div class="hol-fathers-prompt-vi">Khi Bố đón về tối nay, các con hãy đập tay thật kêu với Bố và nói câu tiếng Anh này nhé!</div>' +
            '</div>' +
          '</div>' +
          '<div class="hol-fathers-right">' +
            '<div class="hol-fathers-keeper" data-fx="slide" data-at="14">' +
              '<div class="hol-fathers-keeper-lbl">★ Harbour Family Note · Tiếng Nói Phụ Huynh</div>' +
              '<div class="hol-fathers-keeper-q">“' + esc(ctx, q.message) + '”</div>' +
              '<div class="hol-fathers-keeper-by">— ' + esc(ctx, q.name) + (q.relation ? ' · ' + esc(ctx, q.relation) : '') + '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    }
  });

  /* ==========================================================================
   * 5. VIETNAMESE FAMILY DAY (28/6) — "vn_family_day"
   *    Warm Hanoi Evening Hearth Window Triptych (Khung Cửa Sổ Gia Đình)
   * ========================================================================== */
  function vnFamilyHearthSvg() {
    return '<svg viewBox="0 0 406 332" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
        '<radialGradient id="hvfGlow" cx="50%" cy="28%" r="60%">' +
          '<stop offset="0%" stop-color="#ffe5a3" stop-opacity="0.95"/>' +
          '<stop offset="48%" stop-color="#f09c42" stop-opacity="0.45"/>' +
          '<stop offset="100%" stop-color="#2c170d" stop-opacity="0"/>' +
        '</radialGradient>' +
      '</defs>' +
      '<rect width="406" height="332" fill="#2a160c"/>' +
      '<rect width="406" height="332" fill="url(#hvfGlow)"/>' +
      '<path d="M44 332 L44 94 Q203 18 362 94 L362 332 Z" fill="none" stroke="#87502e" stroke-width="4" opacity="0.55"/>' +
      '<line x1="203" y1="0" x2="203" y2="54" stroke="#d9a15b" stroke-width="2.5"/>' +
      '<path d="M165 84 Q203 44 241 84 Z" fill="#e59e46" stroke="#fff0c4" stroke-width="2"/>' +
      '<circle cx="203" cy="87" r="10" fill="#fff8dc"/>' +
      '<g fill="#4a2615">' +
        '<circle cx="116" cy="172" r="21"/>' +
        '<circle cx="99" cy="166" r="8"/>' +
        '<path d="M84 252 Q116 196 146 252 Z"/>' +
        '<circle cx="290" cy="164" r="22"/>' +
        '<path d="M256 252 Q290 190 324 252 Z"/>' +
        '<circle cx="203" cy="192" r="18"/>' +
        '<path d="M174 254 Q203 210 232 254 Z"/>' +
      '</g>' +
      '<path d="M166 232 L201 242 L201 218 L166 208 Z" fill="#fff5e0" stroke="#c88842" stroke-width="1.5"/>' +
      '<path d="M240 232 L205 242 L205 218 L240 208 Z" fill="#f7e4be" stroke="#c88842" stroke-width="1.5"/>' +
      '<rect x="34" y="252" width="338" height="80" fill="#3a1e10"/>' +
      '<rect x="78" y="264" width="250" height="14" rx="6" fill="#9c6234"/>' +
      '<path d="M142 264 Q142 238 168 238 Q194 238 194 264 Z" fill="#7ec4a8" stroke="#d9f2e6" stroke-width="1.5"/>' +
      '<circle cx="168" cy="235" r="4" fill="#d9f2e6"/>' +
      '<path d="M194 248 Q208 246 202 260" fill="none" stroke="#7ec4a8" stroke-width="3"/>' +
      '<path d="M126 248 Q114 250 120 262" fill="none" stroke="#7ec4a8" stroke-width="3"/>' +
      '<rect x="216" y="251" width="20" height="13" rx="3" fill="#7ec4a8"/>' +
      '<rect x="244" y="251" width="20" height="13" rx="3" fill="#7ec4a8"/>' +
      '<rect x="272" y="251" width="20" height="13" rx="3" fill="#7ec4a8"/>' +
      '<g stroke="#ffe8b8" stroke-width="1.6" fill="none" opacity="0.7">' +
        '<path d="M226 246 Q223 238 228 231"/>' +
        '<path d="M254 246 Q251 238 256 231"/>' +
        '<path d="M282 246 Q279 238 284 231"/>' +
      '</g>' +
      '<g fill="#e06d85" opacity="0.88">' +
        '<circle cx="48" cy="244" r="9"/><circle cx="62" cy="236" r="8"/><circle cx="38" cy="232" r="7"/>' +
        '<circle cx="354" cy="242" r="9"/><circle cx="340" cy="235" r="8"/>' +
      '</g>' +
    '</svg>';
  }

  packs.push({
    id: "vn_family_day",
    tier: 3,
    nameEn: "Vietnamese Family Day",
    nameVi: "Ngày Gia đình Việt Nam 28/6",
    secs: 1.36,
    sceneTitle: function (ctx) {
      if (ctx && ctx.phase === "peak") {
        return ["Vietnamese Family Day", "Ngày Gia đình VN 28/6"];
      }
      return ["Family Day · 28/6", "Đón Ngày Gia đình 28/6"];
    },
    pillHtml: function () {
      return '<span class="hol-vnfamily-pill">' +
        '<svg width="16" height="16" viewBox="0 0 16 16" style="vertical-align:-2px;margin-right:6px"><rect x="2" y="2" width="12" height="12" rx="2" fill="#4a2816" stroke="#ffcf77" stroke-width="1.4"/><rect x="4" y="4" width="3.3" height="8" fill="#ffe29e"/><rect x="8.7" y="4" width="3.3" height="8" fill="#ffe29e"/></svg>' +
        '<b>28/6</b> · Ngày Gia đình VN</span>';
    },
    ambient: function () {
      return {
        stageClass: "hol-vnfamily-stage",
        tintCss: "radial-gradient(ellipse at 50% 12%, rgba(255,202,112,0.22) 0%, rgba(126,196,168,0.08) 46%, rgba(11,27,58,0) 74%)",
        decorHtml: '<svg width="1920" height="880" viewBox="0 0 1920 880" xmlns="http://www.w3.org/2000/svg" opacity="0.22">' +
          '<g transform="translate(1826,88)" stroke="#ffcf77" fill="none">' +
            '<rect x="-26" y="-26" width="52" height="52" rx="8" stroke-width="2"/>' +
            '<line x1="0" y1="-26" x2="0" y2="26" stroke-width="1.5"/>' +
            '<line x1="-26" y1="0" x2="26" y2="0" stroke-width="1.5"/>' +
          '</g>' +
        '</svg>',
        particleSvg: function (i) {
          if (i % 2 === 0) {
            return '<svg width="18" height="18" viewBox="0 0 20 20"><circle cx="10" cy="10" r="5" fill="#ffd27d" opacity="0.78"/></svg>';
          }
          return '<svg width="18" height="18" viewBox="0 0 20 20"><path d="M10 3 C14 6, 15 12, 10 17 C5 12, 6 6, 10 3 Z" fill="#7ec4a8" opacity="0.76"/></svg>';
        },
        motion: "lantern-rise"
      };
    },
    classBannerHtml: function (ctx, c) {
      var cname = classNameOf(ctx, c);
      var leave = isLeave(ctx, c);
      var icon = '<svg width="26" height="26" viewBox="0 0 26 26" style="margin-right:12px;-webkit-flex-shrink:0;flex-shrink:0"><rect x="3" y="3" width="20" height="20" rx="4" fill="#4a2816" stroke="#ffd382" stroke-width="1.6"/><rect x="6" y="6" width="5.8" height="14" fill="#ffe4a8"/><rect x="14.2" y="6" width="5.8" height="14" fill="#ffe4a8"/></svg>';
      if (leave) {
        return '<div class="hol-class-ribbon hol-vnfamily-ribbon rise d3">' + icon +
          '<span>Mừng <b>Ngày Gia đình Việt Nam 28/6</b> · Chúc các gia đình lớp <b>' + cname + '</b> bữa cơm tối nay thật ấm áp tiếng cười!</span></div>';
      }
      return '<div class="hol-class-ribbon hol-vnfamily-ribbon rise d3">' + icon +
        '<span>Chào đón đại gia đình lớp <b>' + cname + '</b> nhân dịp <b>Ngày Gia đình Việt Nam 28/6</b> · Home &amp; school cheering together!</span></div>';
    },
    tickerBits: function (ctx) {
      if (ctx && ctx.phase === "peak") {
        return [
          "<b>Chúc mừng Ngày Gia đình Việt Nam 28/6!</b> Khi gia đình và nhà trường cùng khích lệ, mỗi bài học tiếng Anh đều trở thành niềm vui chung",
          "<b>28/6 Dinner-Table Spark</b> Tối nay cả nhà hãy thử hỏi nhau bằng tiếng Anh: “What was your favourite family moment this month?”"
        ];
      }
      return [
        "<b>Hướng tới Ngày Gia đình Việt Nam 28/6</b> Kính chúc mọi tổ ấm HEC luôn đầm ấm bên mâm cơm tối và những trang sách mở",
        "<b>Open Family Partnership</b> Báo cáo tiến độ hằng tháng, cổng thông tin gia đình và CLB Đọc sách Thứ Bảy miễn phí (14:00–16:00)"
      ];
    },
    sceneHtml: function (ctx) {
      var peak = ctx && ctx.phase === "peak";
      var q = pickQuote(ctx);
      var stars = pickStars(ctx, 3);
      var kidsHtml = "", i, s;
      for (i = 0; i < 3; i++) {
        s = stars[i];
        kidsHtml += '<div class="hol-vnfamily-kid" data-fx="pop" data-at="' + (12 + i * 4) + '">' +
          photo(ctx, s, 60) +
          '<div class="hol-vnfamily-kid-meta">' +
            '<div class="hol-vnfamily-kid-nm">' + esc(ctx, s.name) + '</div>' +
            '<div class="hol-vnfamily-kid-cls">' + esc(ctx, s.class_name || "HEC") + '</div>' +
          '</div>' +
        '</div>';
      }

      var headHtml = peak
        ? 'Happy Vietnamese Family Day 28/6 — <span class="gold">one warm table</span>, many brave voices.'
        : 'Honouring 28/6 — where <span class="gold">home and classroom</span> cheer side by side.';

      return '<div class="hol-vnfamily">' +
        '<div class="hol-vnfamily-shutter"></div>' +
        '<div class="hol-vnfamily-casement">' +
          '<div class="hol-vnfamily-pane hol-vnfamily-pane-left" data-fx="slide">' +
            '<div>' +
              '<div class="hol-vnfamily-transom">Pane I · 28/6 Khung Cửa Ấm Áp</div>' +
              '<div class="hol-vnfamily-hearth-art">' + vnFamilyHearthSvg() + '</div>' +
            '</div>' +
            '<div class="hol-vnfamily-left-note rise d2">' +
              '<div class="hol-vnfamily-left-vi">Bên ấm trà sen và trang sách mở, sự lắng nghe của ông bà, ba mẹ chính là món quà nuôi dưỡng lòng tự tin của con.</div>' +
              '<div class="hol-vnfamily-left-en">Three generations cheering one curious reader — how learning thrives in Hanoi homes.</div>' +
            '</div>' +
          '</div>' +
          '<div class="hol-vnfamily-pane hol-vnfamily-pane-mid">' +
            '<div>' +
              '<div class="hol-vnfamily-transom rise">Pane II · Gia Đình &amp; Nhà Trường Đồng Hành</div>' +
              '<div class="hol-vnfamily-headline" data-fx="words" data-at="4">' + headHtml + '</div>' +
              '<div class="hol-vnfamily-quote" data-fx="pop" data-at="8">' +
                '<div class="hol-vnfamily-quote-tag">● Chia sẻ từ Phụ huynh HEC · Hanoi Family Voice</div>' +
                '<div class="hol-vnfamily-quote-txt">“' + esc(ctx, q.message) + '”</div>' +
                '<div class="hol-vnfamily-quote-by">— ' + esc(ctx, q.name) + (q.relation ? ' · ' + esc(ctx, q.relation) : '') + '</div>' +
              '</div>' +
              '<div class="hol-vnfamily-sill-lbl rise d2">Readers Growing with Family Encouragement · Lớn Lên Từ Yêu Thương</div>' +
              '<div class="hol-vnfamily-kids">' + kidsHtml + '</div>' +
              '<div class="hol-vnfamily-pillars rise d3">' +
                '<div class="hol-vnfamily-pillar">' +
                  '<div class="hol-vnfamily-pillar-en">Real Books</div>' +
                  '<div class="hol-vnfamily-pillar-vi">Cùng con đọc sách thật mỗi tối</div>' +
                '</div>' +
                '<div class="hol-vnfamily-pillar">' +
                  '<div class="hol-vnfamily-pillar-en">Zalo Updates</div>' +
                  '<div class="hol-vnfamily-pillar-vi">Báo cáo tiến độ rõ ràng hằng tháng</div>' +
                '</div>' +
                '<div class="hol-vnfamily-pillar">' +
                  '<div class="hol-vnfamily-pillar-en">Open Visits</div>' +
                  '<div class="hol-vnfamily-pillar-vi">Ba mẹ luôn được mời dự giờ</div>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div class="hol-vnfamily-club rise d4">Monthly Reports · Family Portal · Free Saturday Reading Club (14:00–16:00)</div>' +
          '</div>' +
          '<div class="hol-vnfamily-pane hol-vnfamily-pane-right" data-fx="slide" data-at="10">' +
            '<div>' +
              '<div class="hol-vnfamily-transom">Pane III · Bữa Cơm Gia Đình 28/6</div>' +
              '<div class="hol-vnfamily-tea-head">' +
                '<svg width="48" height="48" viewBox="0 0 48 48"><circle cx="24" cy="24" r="22" fill="#233d33" stroke="#7ec4a8" stroke-width="1.8"/><rect x="14" y="22" width="18" height="12" rx="4" fill="#7ec4a8"/><path d="M32 24 Q38 24 35 31" fill="none" stroke="#7ec4a8" stroke-width="2.4"/><path d="M19 18 Q17 13 21 10 M26 18 Q24 13 28 10" fill="none" stroke="#ffe4a8" stroke-width="1.8"/></svg>' +
                '<div class="hol-vnfamily-tea-title">Tonight’s Family Table Question</div>' +
              '</div>' +
              '<div class="hol-vnfamily-question" data-fx="pop sheen" data-at="14">' +
                '<div class="hol-vnfamily-q-en">“What was your favourite moment together as a family this month?”</div>' +
                '<div class="hol-vnfamily-q-vi">“Khoảnh khắc vui nhất của cả nhà mình trong tháng này là gì?”</div>' +
              '</div>' +
              '<div class="hol-vnfamily-steps">' +
                '<div class="hol-vnfamily-step" data-fx="row" data-at="16">' +
                  '<div class="hol-vnfamily-step-n">1</div>' +
                  '<div class="hol-vnfamily-step-t">Con đặt câu hỏi bằng tiếng Anh cho ba mẹ hoặc ông bà quanh mâm cơm tối.</div>' +
                '</div>' +
                '<div class="hol-vnfamily-step" data-fx="row" data-at="20">' +
                  '<div class="hol-vnfamily-step-n">2</div>' +
                  '<div class="hol-vnfamily-step-t">Mỗi thành viên chia sẻ 1 kỷ niệm ấm áp nhất (bằng tiếng Anh hoặc tiếng Việt!).</div>' +
                '</div>' +
                '<div class="hol-vnfamily-step" data-fx="row" data-at="24">' +
                  '<div class="hol-vnfamily-step-n">3</div>' +
                  '<div class="hol-vnfamily-step-t">Cùng nâng chén trà và nói: “Happy Family Day — I love our family!”</div>' +
                '</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="hol-vnfamily-shutter"></div>' +
      '</div>';
    }
  });

  /* ==========================================================================
   * 6. AMERICAN ELA HERITAGE / JULY 4TH — "us_independence"
   *    Classic Washington D.C. Reading Room & Star-Spangled Literary Almanac
   * ========================================================================== */
  function july4SealSvg() {
    var pts = "", i, ang, r = 24, x, y;
    for (i = 0; i < 13; i++) {
      ang = (i * 360 / 13 - 90) * Math.PI / 180;
      x = Math.round((34 + Math.cos(ang) * r) * 10) / 10;
      y = Math.round((34 + Math.sin(ang) * r) * 10) / 10;
      pts += '<circle cx="' + x + '" cy="' + y + '" r="2.1" fill="#f0ca78"/>';
    }
    return '<svg viewBox="0 0 68 68" xmlns="http://www.w3.org/2000/svg">' +
      '<circle cx="34" cy="34" r="32" fill="#0b1c38" stroke="#cfa24c" stroke-width="2.2"/>' +
      '<circle cx="34" cy="34" r="28" fill="none" stroke="#a62630" stroke-width="1.5"/>' +
      pts +
      '<text x="34" y="32" text-anchor="middle" fill="#fff6e3" font-size="11" font-weight="800" font-family="Playfair Display, Georgia, serif">ELA</text>' +
      '<text x="34" y="44" text-anchor="middle" fill="#f0ca78" font-size="9" font-weight="700">4 JULY</text>' +
    '</svg>';
  }

  function july4CrestSvg() {
    return '<svg viewBox="0 0 392 236" xmlns="http://www.w3.org/2000/svg">' +
      '<rect width="392" height="236" fill="#0c1e3c"/>' +
      '<g stroke="#cfa24c" stroke-opacity="0.24" stroke-width="1" fill="none">' +
        '<circle cx="196" cy="116" r="96"/>' +
        '<circle cx="196" cy="116" r="118" stroke-dasharray="5 5"/>' +
      '</g>' +
      '<path d="M96 134 Q196 34 296 134 Z" fill="#17325e" stroke="#e5c172" stroke-width="2"/>' +
      '<path d="M132 134 Q196 56 260 134" fill="none" stroke="#cfa24c" stroke-width="1.2"/>' +
      '<line x1="196" y1="36" x2="196" y2="62" stroke="#f0ca78" stroke-width="2.5"/>' +
      '<circle cx="196" cy="33" r="4.5" fill="#f0ca78"/>' +
      '<rect x="78" y="132" width="236" height="10" rx="2" fill="#e8ddc5" stroke="#0b1c38" stroke-width="1"/>' +
      '<g fill="#e8ddc5">' +
        '<rect x="92" y="142" width="12" height="44"/><rect x="130" y="142" width="12" height="44"/>' +
        '<rect x="168" y="142" width="12" height="44"/><rect x="212" y="142" width="12" height="44"/>' +
        '<rect x="250" y="142" width="12" height="44"/><rect x="288" y="142" width="12" height="44"/>' +
      '</g>' +
      '<rect x="148" y="148" width="20" height="34" rx="10" fill="#f6d58e" opacity="0.72"/>' +
      '<rect x="186" y="148" width="20" height="34" rx="10" fill="#f6d58e" opacity="0.72"/>' +
      '<rect x="228" y="148" width="20" height="34" rx="10" fill="#f6d58e" opacity="0.72"/>' +
      '<g>' +
        '<path d="M126 196 L194 206 L194 172 L126 162 Z" fill="#fbf3e1" stroke="#cfa24c" stroke-width="1.8"/>' +
        '<path d="M266 196 L198 206 L198 172 L266 162 Z" fill="#efe1c2" stroke="#cfa24c" stroke-width="1.8"/>' +
        '<line x1="138" y1="174" x2="184" y2="181" stroke="#0b1c38" stroke-width="1.4"/>' +
        '<line x1="138" y1="183" x2="184" y2="190" stroke="#a62630" stroke-width="1.4"/>' +
        '<line x1="254" y1="174" x2="208" y2="181" stroke="#0b1c38" stroke-width="1.4"/>' +
        '<line x1="254" y1="183" x2="208" y2="190" stroke="#0b1c38" stroke-width="1.4"/>' +
        '<path d="M214 198 C236 166, 266 138, 294 118 C278 144, 256 170, 224 194 Z" fill="#f2cb76"/>' +
        '<line x1="204" y1="206" x2="294" y2="118" stroke="#fff4d6" stroke-width="1.6"/>' +
      '</g>' +
      '<rect x="34" y="206" width="324" height="22" rx="11" fill="#a62630" stroke="#f0ca78" stroke-width="1.4"/>' +
      '<text x="196" y="221" text-anchor="middle" fill="#fff7e6" font-size="11" font-weight="800" letter-spacing="2">WASHINGTON, D.C. · ELA READING ROOM</text>' +
    '</svg>';
  }

  packs.push({
    id: "us_independence",
    tier: 3,
    nameEn: "American ELA Heritage Day",
    nameVi: "Tinh thần Ngữ văn Mỹ ELA · 4/7",
    secs: 1.4,
    sceneTitle: function (ctx) {
      if (ctx && ctx.phase === "peak") {
        return ["July 4th · ELA Heritage", "Tinh thần ELA Mỹ 4/7"];
      }
      return ["July 4th ELA Almanac", "Ngữ văn Mỹ ELA 4/7"];
    },
    pillHtml: function () {
      return '<span class="hol-july4-pill">' +
        '<svg width="16" height="16" viewBox="0 0 16 16" style="vertical-align:-2px;margin-right:6px"><circle cx="8" cy="8" r="7" fill="#0b1c38" stroke="#f2cb78" stroke-width="1.4"/><polygon points="8,2.5 9.6,6.2 13.6,6.5 10.5,9.1 11.5,13 8,10.8 4.5,13 5.5,9.1 2.4,6.5 6.4,6.2" fill="#f2cb78"/></svg>' +
        '<b>July 4th</b> · American ELA</span>';
    },
    ambient: function () {
      return {
        stageClass: "hol-july4-stage",
        tintCss: "radial-gradient(ellipse at 82% 10%, rgba(207,162,76,0.22) 0%, rgba(166,38,48,0.12) 44%, rgba(11,27,58,0) 74%)",
        decorHtml: '<svg width="1920" height="880" viewBox="0 0 1920 880" xmlns="http://www.w3.org/2000/svg" opacity="0.24">' +
          '<g transform="translate(1826,88)" fill="#f0ca78">' +
            '<polygon points="0,-24 6,-7 24,-7 10,4 15,21 0,11 -15,21 -10,4 -24,-7 -6,-7"/>' +
          '</g>' +
        '</svg>',
        particleSvg: function (i) {
          var col = (i % 3 === 0) ? "#f2cb78" : (i % 3 === 1 ? "#f8f1e1" : "#d95b64");
          return '<svg width="18" height="18" viewBox="0 0 20 20"><polygon points="10,1.5 12.4,7.4 18.8,7.8 13.8,11.9 15.4,18.2 10,14.7 4.6,18.2 6.2,11.9 1.2,7.8 7.6,7.4" fill="' + col + '" opacity="0.8"/></svg>';
        },
        motion: "twinkle"
      };
    },
    classBannerHtml: function (ctx, c) {
      var cname = classNameOf(ctx, c);
      var leave = isLeave(ctx, c);
      var icon = '<svg width="26" height="26" viewBox="0 0 26 26" style="margin-right:12px;-webkit-flex-shrink:0;flex-shrink:0"><circle cx="13" cy="13" r="11" fill="#0b1c38" stroke="#f3cd7a" stroke-width="1.6"/><polygon points="13,4.5 15.3,10 21.2,10.4 16.6,14.2 18.1,20 13,16.8 7.9,20 9.4,14.2 4.8,10.4 10.7,10" fill="#f3cd7a"/></svg>';
      if (leave) {
        return '<div class="hol-class-ribbon hol-july4-ribbon rise d3">' + icon +
          '<span><b>July 4th · American ELA Spirit</b> · Bravo, class <b>' + cname + '</b> — reading real books, writing clearly &amp; debating big ideas!</span></div>';
      }
      return '<div class="hol-class-ribbon hol-july4-ribbon rise d3">' + icon +
        '<span><b>July 4th · US Common Core ELA</b> · Chào mừng các học giả nhí lớp <b>' + cname + '</b> bước vào giờ học Ngữ văn Mỹ!</span></div>';
    },
    tickerBits: function () {
      return [
        "<b>July 4th · American ELA Heritage</b> Tiếng Anh theo đúng cách trường học Mỹ giảng dạy (US Common Core ELA, từ 4 tuổi đến Lớp 12) ngay tại Đống Đa, Hà Nội",
        "<b>Washington, D.C. Teaching Craft</b> Đọc sách thật, viết bài luận chấm theo Rubric rõ ràng, thảo luận và tranh biện trong lớp tối đa 12 học viên"
      ];
    },
    sceneHtml: function (ctx) {
      var peak = ctx && ctx.phase === "peak";
      var stars = pickStars(ctx, 4);
      var rollHtml = "", i, s;
      for (i = 0; i < 4; i++) {
        s = stars[i];
        rollHtml += '<div class="hol-july4-scholar" data-fx="row" data-at="' + (10 + i * 3) + '">' +
          photo(ctx, s, 54) +
          '<div class="hol-july4-smeta">' +
            '<div class="hol-july4-sname">' + esc(ctx, s.name) + '</div>' +
            '<div class="hol-july4-scls">ELA Scholar · Class ' + esc(ctx, s.class_name || "HEC") + '</div>' +
          '</div>' +
          '<div class="hol-july4-sstar">★</div>' +
        '</div>';
      }

      var overTxt = peak
        ? "July 4th Cultural Edition · From Washington, D.C. Classrooms to Đống Đa, Hanoi"
        : "American Literary Almanac · July 4th Preview · Đống Đa, Hanoi";

      return '<div class="hol-july4">' +
        '<div class="hol-july4-sheet">' +
          '<div class="hol-july4-masthead rise">' +
            '<div class="hol-july4-mast-seal">' + july4SealSvg() + '</div>' +
            '<div class="hol-july4-mast-center">' +
              '<div class="hol-july4-mast-over">' + overTxt + '</div>' +
              '<div class="hol-july4-mast-title">THE HAPPY ENGLISH LITERARY ALMANAC</div>' +
            '</div>' +
            '<div class="hol-july4-mast-vol">Vol. IV · July 4<span>US Common Core ELA</span></div>' +
          '</div>' +
          '<div class="hol-july4-cols">' +
            '<div class="hol-july4-col-left" data-fx="slide">' +
              '<div>' +
                '<div class="hol-july4-sec-hd">I · D.C. Teaching Craft &amp; Standards</div>' +
                '<div class="hol-july4-crest">' + july4CrestSvg() + '</div>' +
              '</div>' +
              '<div class="hol-july4-ledger">' +
                '<div class="hol-july4-fact"><b>Washington, D.C. Licence:</b> Lead teacher holds a Washington, D.C. (USA) teaching licence alongside degree-qualified foreign &amp; Vietnamese TAs.</div>' +
                '<div class="hol-july4-fact"><b>Age 4 to Grade 12 + IELTS:</b> Licensed by Hanoi DOET · Small seminar classes (at most 12 per term class).</div>' +
                '<div class="hol-july4-fact"><b>Saturday Reading Club:</b> Free drop-in reading every Saturday 14:00–16:00 for all ages.</div>' +
              '</div>' +
            '</div>' +
            '<div class="hol-july4-col-mid">' +
              '<div>' +
                '<div class="hol-july4-sec-hd rise">II · ELA Rather Than Rote ESL · Ngữ Văn Mỹ Thay Vì Học Vẹt</div>' +
                '<div class="hol-july4-headline" data-fx="words" data-at="4">English the way <span class="gold">American schools</span> teach it — for children in Đống Đa, Hanoi.</div>' +
                '<div class="hol-july4-sub rise d1">Tại HEC, các con không học thuộc lòng danh sách từ rời rạc — trẻ đọc sách thật, viết đoạn văn &amp; bài luận có thang chấm Rubric và tranh biện tự tin như một lớp học tại Mỹ.</div>' +
              '</div>' +
              '<div class="hol-july4-pillars">' +
                '<div class="hol-july4-pillar" data-fx="row" data-at="10">' +
                  '<div class="hol-july4-roman">I</div>' +
                  '<div class="hol-july4-ptxt">' +
                    '<div class="hol-july4-ptitle">Real Books &amp; Literature<span>· Đọc sách &amp; tác phẩm thật</span></div>' +
                    '<div class="hol-july4-pdesc">Building rich vocabulary and comprehension through complete stories, chapter books, and non-fiction texts.</div>' +
                  '</div>' +
                '</div>' +
                '<div class="hol-july4-pillar" data-fx="row" data-at="14">' +
                  '<div class="hol-july4-roman">II</div>' +
                  '<div class="hol-july4-ptxt">' +
                    '<div class="hol-july4-ptitle">Rubric-Guided Writing<span>· Viết đoạn văn &amp; luận theo Rubric</span></div>' +
                    '<div class="hol-july4-pdesc">Structuring clear arguments, paragraphs, and essays marked with transparent American school rubrics.</div>' +
                  '</div>' +
                '</div>' +
                '<div class="hol-july4-pillar" data-fx="row" data-at="18">' +
                  '<div class="hol-july4-roman">III</div>' +
                  '<div class="hol-july4-ptxt">' +
                    '<div class="hol-july4-ptitle">Discussion, Debate &amp; Presentation<span>· Thảo luận &amp; thuyết trình</span></div>' +
                    '<div class="hol-july4-pdesc">Speaking up with evidence and poise — making school English easier and keeping study abroad wide open.</div>' +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div class="hol-july4-col-right" data-fx="slide" data-at="8">' +
              '<div>' +
                '<div class="hol-july4-sec-hd">III · Hanoi Young Scholars Roll</div>' +
                '<div class="hol-july4-roll">' + rollHtml + '</div>' +
                '<div class="hol-july4-motto rise d3">' +
                  '<div class="hol-july4-motto-en">“Read deeply. Write clearly. Speak with courage.”</div>' +
                  '<div class="hol-july4-motto-vi">Đọc sâu · Viết mạch lạc · Nói tự tin</div>' +
                '</div>' +
              '</div>' +
              '<div class="hol-july4-debate rise d4" data-fx="sheen">' +
                '<div class="hol-july4-debate-hd">★ July 4th Ride-Home Mini-Debate</div>' +
                '<div class="hol-july4-debate-en">“Would you rather explore outer space or the deep ocean — and what are your TWO reasons?”</div>' +
                '<div class="hol-july4-debate-vi">Thử tranh biện kiểu lớp học Mỹ trên đường về nhà: Chọn khám phá vũ trụ hay đại dương và nêu 2 lý do bằng tiếng Anh!</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    }
  });

})(typeof window !== "undefined" ? window : this);

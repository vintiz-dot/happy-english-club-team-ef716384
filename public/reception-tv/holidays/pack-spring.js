/* HEC Reception TV — Spring Cultural & Heritage Holiday Worlds (pack-spring.js)
 * Strict ES5 (webOS 3.0 / Chromium 38 safe). Zero media elements.
 * Registers 5 bespoke Spring Holiday Worlds onto window.HEC_HOLIDAY_PACKS:
 *   1. "womens_day_intl" (International Women's Day 8/3, Tier 2)
 *   2. "st_patricks"     (St. Patrick's Literary Day 17/3, Tier 3)
 *   3. "easter"          (Easter & Spring Renewal, Tier 3)
 *   4. "hung_kings"      (Hung Kings' Commemoration 10/3 AL, Tier 2)
 *   5. "earth_day"       (Earth Day 22/4, Tier 3)
 */
(function (w) {
  "use strict";

  var packs = w.HEC_HOLIDAY_PACKS = w.HEC_HOLIDAY_PACKS || [];

  function fallbackEsc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fallbackFmt(n) {
    return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function fallbackInitials(name) {
    var p = String(name || "?").replace(/\s*\([^)]*\)\s*/g, " ").replace(/^\s+|\s+$/g, "").split(/\s+/);
    var last = p[p.length - 1] || "?";
    return (p.length > 1 ? p[0].charAt(0) : "") + last.charAt(0);
  }

  function fallbackPhoto(person, px) {
    var sz = (px || 72) + "px";
    var ini = fallbackEsc(fallbackInitials(person && person.name));
    return '<div class="ph" style="width:' + sz + ";height:" + sz + '"><div class="ini" style="font-size:' +
      Math.round((px || 72) * 0.36) + 'px">' + ini + "</div></div>";
  }

  var DEMO_STARS = [
    { name: "Nguy\u1ec5n Minh Anh", class_name: "Jupiter", points: 980, badge: "980 pts" },
    { name: "L\u00ea Kh\u00e1nh Linh", class_name: "Mars", points: 905, badge: "905 pts" },
    { name: "Tr\u1ea7n Gia B\u1ea3o", class_name: "SKY 1", points: 940, badge: "940 pts" },
    { name: "Ho\u00e0ng Thu H\u00e0", class_name: "Neptune", points: 850, badge: "850 pts" }
  ];

  function getEsc(ctx) { return (ctx && ctx.esc) ? ctx.esc : fallbackEsc; }
  function getFmt(ctx) { return (ctx && ctx.fmt) ? ctx.fmt : fallbackFmt; }
  function getPhoto(ctx) { return (ctx && ctx.photo) ? ctx.photo : fallbackPhoto; }

  function pickStars(ctx, n) {
    var raw = (ctx && ctx.starsPick) ? ctx.starsPick(n) : [];
    var out = [], i;
    for (i = 0; i < (raw ? raw.length : 0) && out.length < n; i++) {
      if (raw[i] && raw[i].name) out.push(raw[i]);
    }
    for (i = 0; out.length < n; i++) {
      out.push(DEMO_STARS[i % DEMO_STARS.length]);
    }
    return out;
  }

  function pickQuote(ctx) {
    var q = (ctx && ctx.quotePick) ? ctx.quotePick() : null;
    if (q && q.message) return q;
    return {
      name: "Ph\u1ee5 huynh HEC \u00b7 \u0110\u1ed1ng \u0110a",
      relation: "parent",
      message: "M\u1ed7i t\u1ed1i \u0111\u00f3n con \u1edf ng\u00f5 242 L\u00e1ng, nghe con k\u1ec3 chuy\u1ec7n l\u1edbp b\u1eb1ng ti\u1ebfng Anh l\u00e0 m\u1ecdi m\u1ec7t nh\u1ecdc tan bi\u1ebfn.",
      rating: 5
    };
  }

  function pickStats(ctx) {
    var st = (ctx && ctx.centreStats) ? ctx.centreStats() : null;
    return {
      students: (st && st.students) ? st.students : 64,
      classes: (st && st.classes) ? st.classes : 8,
      champions: (st && st.champions) ? st.champions : 6,
      topSpeakers: (st && st.topSpeakers) ? st.topSpeakers : 6
    };
  }

  function starBadgeText(s, fmt) {
    if (s && s.said && s.said >= 5) return fmt(s.said) + " spoken";
    if (s && s.points) return fmt(s.points) + " pts";
    if (s && s.badge) return String(s.badge);
    return "HEC Star";
  }

  function truncate(str, max) {
    var s = String(str || "");
    if (s.length <= max) return s;
    return s.slice(0, max - 1).replace(/\s+\S*$/, "") + "\u2026";
  }

  /* =========================================================================
   * 1. INTERNATIONAL WOMEN'S DAY · QUOC TE PHU NU 8/3 (Tier 2, Mar 2-8)
   * Visual Architecture: Hanoi Botanical Flower-Salon Editorial Spread
   * ========================================================================= */
  function w83FloralArchSvg() {
    return '<svg viewBox="0 0 552 318" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
        '<linearGradient id="w83ArchG" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0%" stop-color="#d49b4b"/><stop offset="50%" stop-color="#f3d28e"/><stop offset="100%" stop-color="#b97a32"/>' +
        '</linearGradient>' +
        '<radialGradient id="w83Camellia" cx="45%" cy="40%" r="60%">' +
          '<stop offset="0%" stop-color="#fff4f7"/><stop offset="48%" stop-color="#f7a8be"/><stop offset="100%" stop-color="#c94b72"/>' +
        '</radialGradient>' +
        '<radialGradient id="w83Lotus" cx="50%" cy="35%" r="65%">' +
          '<stop offset="0%" stop-color="#ffeef3"/><stop offset="55%" stop-color="#f288a8"/><stop offset="100%" stop-color="#a83259"/>' +
        '</radialGradient>' +
      '</defs>' +
      /* Gilt conservatory salon arch lines */
      '<path d="M36 306 C36 118 144 22 276 22 C408 22 516 118 516 306" fill="none" stroke="url(#w83ArchG)" stroke-width="3.5"/>' +
      '<path d="M56 306 C56 134 154 42 276 42 C398 42 496 134 496 306" fill="none" stroke="#dfa860" stroke-width="1.4" stroke-dasharray="5 5"/>' +
      /* Flowing silk ribbon */
      '<path d="M68 252 C142 218 206 266 276 244 C346 222 412 264 484 238" fill="none" stroke="#d86b8c" stroke-width="4" opacity="0.45"/>' +
      /* Botanical emerald foliage sprays */
      '<g fill="#2e6b54" opacity="0.9">' +
        '<path d="M110 132 C82 114 74 86 98 78 C118 86 126 110 110 132 Z"/>' +
        '<path d="M158 90 C134 64 138 36 164 36 C182 50 180 74 158 90 Z"/>' +
        '<path d="M394 90 C418 64 414 36 388 36 C370 50 372 74 394 90 Z"/>' +
        '<path d="M442 132 C470 114 478 86 454 78 C434 86 426 110 442 132 Z"/>' +
        '<path d="M232 58 C212 34 222 10 248 16 C258 30 250 48 232 58 Z"/>' +
        '<path d="M320 58 C340 34 330 10 304 16 C294 30 302 48 320 58 Z"/>' +
      '</g>' +
      /* Golden Mimosa 8/3 clusters (left & right sprays) */
      '<g fill="#f4be37">' +
        '<circle cx="94" cy="156" r="8"/><circle cx="108" cy="146" r="7"/><circle cx="84" cy="140" r="6.5"/><circle cx="102" cy="168" r="6.5"/><circle cx="76" cy="162" r="6"/>' +
        '<circle cx="198" cy="54" r="7.5"/><circle cx="212" cy="44" r="6.5"/><circle cx="186" cy="42" r="6"/><circle cx="210" cy="62" r="5.5"/>' +
        '<circle cx="354" cy="54" r="7.5"/><circle cx="340" cy="44" r="6.5"/><circle cx="366" cy="42" r="6"/><circle cx="342" cy="62" r="5.5"/>' +
        '<circle cx="458" cy="156" r="8"/><circle cx="444" cy="146" r="7"/><circle cx="468" cy="140" r="6.5"/><circle cx="450" cy="168" r="6.5"/><circle cx="476" cy="162" r="6"/>' +
      '</g>' +
      /* Central Hanoi Pink Lotus (Hoa Sen) */
      '<g transform="translate(276,96)">' +
        '<path d="M0 -56 C18 -30 22 4 0 24 C-22 4 -18 -30 0 -56 Z" fill="url(#w83Lotus)"/>' +
        '<path d="M-8 -44 C26 -36 44 -4 14 22 C-4 10 -12 -18 -8 -44 Z" fill="url(#w83Lotus)" opacity="0.92"/>' +
        '<path d="M8 -44 C-26 -36 -44 -4 -14 22 C4 10 12 -18 8 -44 Z" fill="url(#w83Lotus)" opacity="0.92"/>' +
        '<path d="M-14 -26 C38 -28 62 4 24 26 C0 18 -14 -4 -14 -26 Z" fill="#f7a8be" opacity="0.88"/>' +
        '<path d="M14 -26 C-38 -28 -62 4 -24 26 C0 18 14 -4 14 -26 Z" fill="#f7a8be" opacity="0.88"/>' +
        '<circle cx="0" cy="6" r="11" fill="#f5c542"/>' +
      '</g>' +
      /* Left Blush Camellia (Hoa Tra) */
      '<g transform="translate(144,116)">' +
        '<circle cx="0" cy="-16" r="17" fill="url(#w83Camellia)"/><circle cx="16" cy="-5" r="17" fill="url(#w83Camellia)"/>' +
        '<circle cx="10" cy="14" r="17" fill="url(#w83Camellia)"/><circle cx="-10" cy="14" r="17" fill="url(#w83Camellia)"/>' +
        '<circle cx="-16" cy="-5" r="17" fill="url(#w83Camellia)"/><circle cx="0" cy="0" r="12" fill="#ffe6ee"/>' +
        '<circle cx="0" cy="0" r="6" fill="#f2b840"/>' +
      '</g>' +
      /* Right Blush Camellia (Hoa Tra) */
      '<g transform="translate(408,116)">' +
        '<circle cx="0" cy="-16" r="17" fill="url(#w83Camellia)"/><circle cx="16" cy="-5" r="17" fill="url(#w83Camellia)"/>' +
        '<circle cx="10" cy="14" r="17" fill="url(#w83Camellia)"/><circle cx="-10" cy="14" r="17" fill="url(#w83Camellia)"/>' +
        '<circle cx="-16" cy="-5" r="17" fill="url(#w83Camellia)"/><circle cx="0" cy="0" r="12" fill="#ffe6ee"/>' +
        '<circle cx="0" cy="0" r="6" fill="#f2b840"/>' +
      '</g>' +
      /* Editorial Emblem inside Arch */
      '<rect x="156" y="166" width="240" height="44" rx="22" fill="#3a1636" stroke="#e4b062" stroke-width="1.6"/>' +
      '<text x="276" y="195" text-anchor="middle" font-family="Playfair Display, Georgia, serif" font-size="22" font-weight="700" fill="#fce5b8" letter-spacing="2">08 \u00b7 03 \u00b7 HANOI</text>' +
      '<text x="276" y="242" text-anchor="middle" font-family="Playfair Display, Georgia, serif" font-style="italic" font-size="27" font-weight="700" fill="#7a2144">G\u1eedi M\u1eb9, B\u00e0 v\u00e0 C\u00f4</text>' +
      '<text x="276" y="272" text-anchor="middle" font-family="Be Vietnam Pro, Segoe UI, sans-serif" font-size="16" font-weight="600" fill="#6b3c54" letter-spacing="1.5">QUIET RIDES \u00b7 BRAVE VOICES</text>' +
    '</svg>';
  }

  function w83SprigSvg() {
    return '<svg viewBox="0 0 96 26" xmlns="http://www.w3.org/2000/svg">' +
      '<path d="M12 18 Q48 6 84 18" fill="none" stroke="#e5b869" stroke-width="1.6"/>' +
      '<circle cx="32" cy="13" r="4.5" fill="#f4be42"/><circle cx="64" cy="13" r="4.5" fill="#f4be42"/>' +
      '<circle cx="48" cy="11" r="6.5" fill="#f79bb6"/><circle cx="48" cy="11" r="2.6" fill="#fff3d1"/>' +
    '</svg>';
  }

  function w83BouquetSealSvg() {
    return '<svg viewBox="0 0 64 64" width="64" height="64" xmlns="http://www.w3.org/2000/svg">' +
      '<circle cx="32" cy="32" r="30" fill="rgba(247,201,126,0.18)" stroke="#f7c97e" stroke-width="2"/>' +
      '<path d="M22 44 L32 24 L42 44 Z" fill="#e6b062"/>' +
      '<circle cx="25" cy="24" r="7" fill="#f69cb6"/><circle cx="39" cy="24" r="7" fill="#f69cb6"/>' +
      '<circle cx="32" cy="18" r="8" fill="#ffd2df"/><circle cx="32" cy="18" r="3.5" fill="#f4be42"/>' +
    '</svg>';
  }

  packs.push({
    id: "womens_day_intl",
    tier: 2,
    nameEn: "International Women's Day",
    nameVi: "Qu\u1ed1c t\u1ebf Ph\u1ee5 n\u1eef 8/3",
    secs: 1.42,
    sceneTitle: function (ctx) {
      var peak = !ctx || ctx.phase === "peak";
      if (peak) {
        return ["March 8 Salon \u00b7 For Mum, Grandma & Teachers", "G\u1eedi M\u1eb9, B\u00e0 v\u00e0 C\u00f4 \u00b7 Qu\u1ed1c t\u1ebf Ph\u1ee5 n\u1eef 8/3"];
      }
      return ["Road to March 8 \u00b7 Flowers of Gratitude", "H\u01b0\u1edbng t\u1edbi 8/3 \u00b7 L\u1eddi C\u1ea3m \u01a0n G\u1eedi M\u1eb9 & C\u00f4"];
    },
    pillHtml: function (ctx) {
      var peak = !ctx || ctx.phase === "peak";
      var d = (ctx && ctx.daysToPeak) ? ctx.daysToPeak : 1;
      return '<svg viewBox="0 0 18 18"><circle cx="9" cy="9" r="6.5" fill="#f79bb6"/><circle cx="9" cy="9" r="2.8" fill="#f6cb6c"/></svg>' +
        '<b>8/3</b> \u00b7 ' + (peak ? "Qu\u1ed1c t\u1ebf Ph\u1ee5 n\u1eef" : ("C\u00f2n " + d + " ng\u00e0y t\u1edbi 8/3"));
    },
    ambient: function () {
      return {
        stageClass: "hol-stage-womens83",
        tintCss: "radial-gradient(ellipse at 18% 12%, rgba(247,168,194,0.22) 0%, rgba(11,27,58,0) 58%), radial-gradient(ellipse at 85% 88%, rgba(244,198,118,0.18) 0%, rgba(11,27,58,0) 60%)",
        decorHtml: '<svg viewBox="0 0 1920 880" width="1920" height="880" xmlns="http://www.w3.org/2000/svg">' +
          '<path d="M12 110 C22 44 64 16 172 12" fill="none" stroke="rgba(246,198,142,0.42)" stroke-width="2"/>' +
          '<circle cx="42" cy="38" r="8" fill="rgba(247,158,184,0.52)"/><circle cx="42" cy="38" r="3.2" fill="#f6cb72"/>' +
          '<path d="M1908 770 C1898 836 1856 864 1748 868" fill="none" stroke="rgba(246,198,142,0.42)" stroke-width="2"/>' +
          '<circle cx="1878" cy="842" r="8" fill="rgba(247,158,184,0.52)"/><circle cx="1878" cy="842" r="3.2" fill="#f6cb72"/>' +
        '</svg>',
        particleSvg: function (i) {
          if (i % 3 === 0) {
            return '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M12 2 C18 7 19 16 12 22 C5 16 6 7 12 2 Z" fill="#f8a5be" opacity="0.82"/></svg>';
          }
          if (i % 3 === 1) {
            return '<svg viewBox="0 0 20 20" width="15" height="15"><circle cx="10" cy="10" r="6" fill="#f6c65b" opacity="0.85"/></svg>';
          }
          return '<svg viewBox="0 0 20 20" width="16" height="16"><path d="M10 1 L12 8 L19 10 L12 12 L10 19 L8 12 L1 10 L8 8 Z" fill="#ffe9c8" opacity="0.8"/></svg>';
        },
        motion: "petal-breeze"
      };
    },
    classBannerHtml: function (ctx, c) {
      var esc = getEsc(ctx);
      var cls = esc((c && c.class_name) ? c.class_name : "HEC");
      var leave = c && c.mode === "leave";
      if (leave) {
        return '<div class="hol-class-ribbon hol-womens83 w83-rib rise d2">' +
          '<span class="w83-rib-badge">8/3 \u00b7 G\u1eedi M\u1eb9 &amp; B\u00e0</span>' +
          '<span class="w83-rib-txt">Well done, <b>' + cls + '</b>! Hug Mum or Grandma at the gate and thank her in English tonight.</span>' +
          '<span class="w83-rib-vi">\u00d4m M\u1eb9 v\u00e0 n\u00f3i l\u1eddi c\u1ea3m \u01a1n b\u1eb1ng ti\u1ebfng Anh nh\u00e9!</span>' +
        '</div>';
      }
      return '<div class="hol-class-ribbon hol-womens83 w83-rib rise d2">' +
        '<span class="w83-rib-badge">8/3 \u00b7 Hoa Th\u00e1ng Ba</span>' +
        '<span class="w83-rib-txt">Happy 8/3 to every Mother &amp; Grandmother bringing <b>' + cls + '</b> to Alley 242 L\u00e1ng today!</span>' +
        '<span class="w83-rib-vi">K\u00ednh ch\u00fac M\u1eb9, B\u00e0 v\u00e0 C\u00f4 lu\u00f4n r\u1ea1ng r\u1ee1!</span>' +
      '</div>';
    },
    tickerBits: function (ctx) {
      var peak = !ctx || ctx.phase === "peak";
      return [
        peak
          ? "<b>Ch\u00fac m\u1eebng 8/3</b> HEC k\u00ednh ch\u00fac c\u00e1c B\u00e0, c\u00e1c M\u1eb9, c\u00e1c C\u00f4 v\u00e0 c\u00e1c b\u1ea1n n\u1eef ng\u00e0y Qu\u1ed1c t\u1ebf Ph\u1ee5 n\u1eef ng\u1eadp tr\u00e0n y\u00eau th\u01b0\u01a1ng"
          : "<b>H\u01b0\u1edbng t\u1edbi 8/3</b> C\u1ea3m \u01a1n nh\u1eefng chuy\u1ebfn xe \u00e2m th\u1ea7m c\u1ee7a M\u1eb9 v\u00e0 B\u00e0 tr\u00ean \u0111\u01b0\u1eddng L\u00e1ng \u0111\u01b0a con \u0111\u1ebfn l\u1edbp m\u1ed7i tu\u1ea7n",
        "<b>M\u00f3n qu\u00e0 t\u1eb7ng M\u1eb9 t\u1ed1i nay</b> H\u00e3y n\u00f3i v\u1edbi M\u1eb9: \u201cThank you, Mum, for helping me grow confident every lesson!\u201d"
      ];
    },
    sceneHtml: function (ctx) {
      var esc = getEsc(ctx), fmt = getFmt(ctx), photo = getPhoto(ctx);
      var peak = !ctx || ctx.phase === "peak";
      var days = (ctx && ctx.daysToPeak) ? ctx.daysToPeak : 2;
      var evening = ctx && (ctx.timeOfDay === "evening" || ctx.focusMode === "leave");
      var stars = pickStars(ctx, 4);
      var quote = pickQuote(ctx);

      var issueTxt = peak
        ? "HANOI BOTANICAL EDITION \u00b7 MARCH 8 CELEBRATION"
        : ("HANOI BOTANICAL EDITION \u00b7 " + days + (days === 1 ? " DAY" : " DAYS") + " TO MARCH 8");
      var pillTxt = evening
        ? "Evening Drop-off & Pick-up Tribute \u00b7 Ng\u00f5 242 L\u00e1ng"
        : "Honouring Mothers, Grandmothers & Educators";

      var headHtml = peak
        ? 'Behind every brave English word<br>is <span class="w83-accent gold">her quiet ride</span> through Hanoi.'
        : 'Preparing a springtime <span class="w83-accent gold">thank-you</span><br>for Mum, Grandma &amp; our teachers.';

      var subVi = peak
        ? "Ch\u00fac m\u1eebng 8/3 t\u1edbi ng\u01b0\u1eddi M\u1eb9, ng\u01b0\u1eddi B\u00e0 \u0111ang \u0111\u1ee3i con n\u01a1i s\u1ea3nh v\u00e0 c\u00e1c C\u00f4 gi\u00e1o lu\u00f4n t\u1eadn t\u00e2m t\u1eebng bu\u1ed5i h\u1ecdc."
        : "C\u00f2n " + days + " ng\u00e0y t\u1edbi 8/3 \u2014 c\u00e1c con \u0111ang g\u00f3p t\u1eebng c\u00e2u ti\u1ebfng Anh t\u1ef1 tin nh\u1ea5t l\u00e0m b\u00f3 hoa t\u1eb7ng M\u1eb9 v\u00e0 B\u00e0.";

      var cameosHtml = "";
      for (var i = 0; i < 4; i++) {
        var s = stars[i];
        var slotCls = "w83-cameo-slot" + (i % 2 === 1 ? " w83-low" : "") + (i === 3 ? " w83-last" : "");
        cameosHtml += '<div class="' + slotCls + '">' +
          '<div class="w83-cameo" data-fx="pop sheen" data-at="' + (14 + i * 5) + '">' +
            '<div class="w83-sprig">' + w83SprigSvg() + '</div>' +
            '<div class="w83-av">' + photo(s, 82) + '</div>' +
            '<div class="w83-nm">' + esc(s.name) + '</div>' +
            '<div class="w83-cls">' + esc(s.class_name || "HEC") + '</div>' +
            '<div class="w83-tag">' + esc(starBadgeText(s, fmt)) + '</div>' +
          '</div>' +
        '</div>';
      }

      return '<div class="hol-womens83 hol-w83-stage">' +
        '<div class="w83-frame-line"></div>' +
        '<div class="w83-left" data-fx="slide" data-at="4">' +
          '<div class="w83-arch-art">' + w83FloralArchSvg() + '</div>' +
          '<div class="w83-tribute-card">' +
            '<div class="w83-tribute-kicker">Unsung Heroines of Reception \u00b7 L\u1eddi Tri \u00c2n</div>' +
            '<div class="w83-tribute-vi">C\u1ea3m \u01a1n M\u1eb9 v\u00e0 B\u00e0 n\u01a1i gh\u1ebf \u0111\u1ee3i ng\u00f5 242 L\u00e1ng.</div>' +
            '<div class="w83-tribute-en">Rain or Hanoi chill, your patient evenings in this waiting room turn every 90-minute ELA lesson into lifelong confidence.</div>' +
            '<div class="w83-quote-box">' +
              '<div class="w83-quote-txt">\u201c' + esc(truncate(quote.message, 118)) + '\u201d</div>' +
              '<div class="w83-quote-who">\u2014 ' + esc(quote.name || "Ph\u1ee5 huynh HEC") + '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="w83-right">' +
          '<div>' +
            '<div class="w83-mast rise">' +
              '<div class="w83-issue">' + esc(issueTxt) + '</div>' +
              '<div class="w83-pill">' + esc(pillTxt) + '</div>' +
            '</div>' +
            '<div class="w83-head" data-fx="words" data-at="6">' + headHtml + '</div>' +
            '<div class="w83-sub-vi rise d2">' + esc(subVi) + '</div>' +
            '<div class="w83-sub-en rise d2">We celebrate the mothers &amp; grandmothers who guide our families, alongside HEC\u2019s dedicated female TAs, teachers &amp; bright young readers.</div>' +
          '</div>' +
          '<div>' +
            '<div class="w83-cameo-hed rise d3">' +
              '<div class="w83-cameo-title">Shining Voices in Bloom \u00b7 G\u01b0\u01a1ng M\u1eb7t To\u1ea3 S\u00e1ng</div>' +
              '<div class="w83-ta-note">With gratitude to every HEC female educator &amp; TA</div>' +
            '</div>' +
            '<div class="w83-cameos">' + cameosHtml + '</div>' +
          '</div>' +
          '<div class="w83-prompt" data-fx="slide sheen" data-at="26">' +
            '<div class="w83-prompt-icon" data-fx="nudge" data-at="34">' + w83BouquetSealSvg() + '</div>' +
            '<div class="w83-prompt-body">' +
              '<div class="w83-prompt-kicker">Ride-Home Gift for Mum Tonight \u00b7 C\u00e2u Ti\u1ebfng Anh T\u1eb7ng M\u1eb9 Tr\u00ean \u0110\u01b0\u1eddng V\u1ec1</div>' +
              '<div class="w83-prompt-say">\u201cThank you, Mum, for bringing me to class \u2014 Happy Women\u2019s Day!\u201d</div>' +
              '<div class="w83-prompt-vi">Ba m\u1eb9 nh\u1eafc con n\u00f3i to c\u00e2u n\u00e0y v\u1edbi M\u1eb9 ho\u1eb7c B\u00e0 ngay khi tan h\u1ecdc t\u1ed1i nay nh\u00e9!</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    }
  });

  /* =========================================================================
   * 2. ST. PATRICK'S LITERARY DAY · LE THANH PATRICK (Tier 3, Mar 15-17)
   * Visual Architecture: Emerald Folklore & Idiom Curiosity Cabinet
   * ========================================================================= */
  function stpCelticMedallionSvg() {
    return '<svg viewBox="0 0 636 344" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
        '<linearGradient id="stpBrass" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0%" stop-color="#f7de8e"/><stop offset="50%" stop-color="#d5a648"/><stop offset="100%" stop-color="#f1cf76"/>' +
        '</linearGradient>' +
        '<radialGradient id="stpLeaf" cx="40%" cy="35%" r="65%">' +
          '<stop offset="0%" stop-color="#7ef2b1"/><stop offset="55%" stop-color="#289e60"/><stop offset="100%" stop-color="#0f5c35"/>' +
        '</radialGradient>' +
      '</defs>' +
      /* Illuminated manuscript outer brass frame & Celtic corner knots */
      '<rect x="12" y="12" width="612" height="320" rx="18" fill="none" stroke="url(#stpBrass)" stroke-width="2.2"/>' +
      '<rect x="22" y="22" width="592" height="300" rx="12" fill="none" stroke="rgba(231,195,106,0.34)" stroke-width="1.2" stroke-dasharray="6 4"/>' +
      /* Left & Right Celtic Interlace Medallion Rings */
      '<g fill="none" stroke="url(#stpBrass)" stroke-width="2.4" opacity="0.72">' +
        '<circle cx="96" cy="172" r="44"/><circle cx="96" cy="172" r="30"/>' +
        '<path d="M96 128 C120 150 120 194 96 216 C72 194 72 150 96 128 Z"/>' +
        '<path d="M52 172 C74 148 118 148 140 172 C118 196 74 196 52 172 Z"/>' +
        '<circle cx="540" cy="172" r="44"/><circle cx="540" cy="172" r="30"/>' +
        '<path d="M540 128 C564 150 564 194 540 216 C516 194 516 150 540 128 Z"/>' +
        '<path d="M496 172 C518 148 562 148 584 172 C562 196 518 196 496 172 Z"/>' +
      '</g>' +
      /* Center Illuminated Concentric Celtic Ring */
      '<circle cx="318" cy="168" r="134" fill="rgba(14,72,48,0.55)" stroke="url(#stpBrass)" stroke-width="3"/>' +
      '<circle cx="318" cy="168" r="120" fill="none" stroke="#66db9c" stroke-width="1.3" stroke-dasharray="4 6"/>' +
      '<circle cx="318" cy="168" r="106" fill="none" stroke="rgba(231,195,106,0.45)" stroke-width="1.5"/>' +
      /* Three-leaf & subtle fourth gold-luck leaf Shamrock of ELA Craft */
      '<g transform="translate(318,164)">' +
        /* Stem */
        '<path d="M0 14 C2 52 14 78 28 96" fill="none" stroke="url(#stpBrass)" stroke-width="5.5" stroke-linecap="round"/>' +
        /* Top Leaf: READ */
        '<path d="M0 4 C-46 -34 -50 -86 -16 -92 C-4 -94 0 -80 0 -72 C0 -80 4 -94 16 -92 C50 -86 46 -34 0 4 Z" fill="url(#stpLeaf)" stroke="url(#stpBrass)" stroke-width="2.2"/>' +
        /* Left Leaf: DEBATE */
        '<path d="M-4 6 C-42 46 -94 42 -96 8 C-98 -4 -84 -10 -74 -8 C-84 -12 -96 -20 -90 -32 C-76 -62 -28 -44 -4 6 Z" fill="url(#stpLeaf)" stroke="url(#stpBrass)" stroke-width="2.2"/>' +
        /* Right Leaf: WRITE */
        '<path d="M4 6 C42 46 94 42 96 8 C98 -4 84 -10 74 -8 C84 -12 96 -20 90 -32 C76 -62 28 -44 4 6 Z" fill="url(#stpLeaf)" stroke="url(#stpBrass)" stroke-width="2.2"/>' +
        /* Hidden Golden 4th Leaf of Earned Confidence */
        '<path d="M-2 12 C-26 38 -36 72 -18 82 C-8 86 -2 76 0 68 C2 76 8 86 18 82 C36 72 26 38 2 12 Z" fill="rgba(241,206,116,0.28)" stroke="#f3d483" stroke-width="1.6"/>' +
        '<circle cx="0" cy="6" r="11" fill="url(#stpBrass)"/>' +
        '<text x="0" y="-48" text-anchor="middle" font-family="Be Vietnam Pro, sans-serif" font-size="14" font-weight="800" fill="#fff9e8" letter-spacing="1.5">READ</text>' +
        '<text x="-54" y="-2" text-anchor="middle" font-family="Be Vietnam Pro, sans-serif" font-size="13" font-weight="800" fill="#fff9e8" letter-spacing="1">SPEAK</text>' +
        '<text x="54" y="-2" text-anchor="middle" font-family="Be Vietnam Pro, sans-serif" font-size="13" font-weight="800" fill="#fff9e8" letter-spacing="1">WRITE</text>' +
        '<text x="0" y="58" text-anchor="middle" font-family="Playfair Display, Georgia, serif" font-style="italic" font-size="14" font-weight="700" fill="#ffe6a3">Craft</text>' +
      '</g>' +
      '<text x="96" y="246" text-anchor="middle" font-size="14" font-weight="700" fill="#9de6be" letter-spacing="2">FOLKLORE</text>' +
      '<text x="540" y="246" text-anchor="middle" font-size="14" font-weight="700" fill="#9de6be" letter-spacing="2">ELOQUENCE</text>' +
    '</svg>';
  }

  packs.push({
    id: "st_patricks",
    tier: 3,
    nameEn: "St. Patrick's Literary Day",
    nameVi: "Ng\u00e0y V\u0103n h\u00f3a & Ng\u00f4n ng\u1eef 17/3",
    secs: 1.36,
    sceneTitle: function (ctx) {
      var peak = !ctx || ctx.phase === "peak";
      if (peak) {
        return ["March 17 Literary Cabinet \u00b7 Craft Makes Its Own Luck", "Ng\u00e0y Ng\u00f4n Ng\u1eef 17/3 \u00b7 T\u1ef1 Tin T\u1ea1o May M\u1eafn"];
      }
      return ["Emerald Folklore Week \u00b7 Idioms & Storytelling", "Tu\u1ea7n L\u1ec5 Th\u00e0nh Ng\u1eef & K\u1ec3 Chuy\u1ec7n Ti\u1ebfng Anh"];
    },
    pillHtml: function (ctx) {
      var peak = !ctx || ctx.phase === "peak";
      return '<svg viewBox="0 0 18 18"><circle cx="9" cy="5.5" r="3.4" fill="#52d995"/><circle cx="5.6" cy="10.5" r="3.4" fill="#52d995"/><circle cx="12.4" cy="10.5" r="3.4" fill="#52d995"/></svg>' +
        '<b>17/3</b> \u00b7 ' + (peak ? "Emerald Literary Day" : "Folklore &amp; Idioms");
    },
    ambient: function () {
      return {
        stageClass: "hol-stage-stpatricks",
        tintCss: "radial-gradient(ellipse at 16% 15%, rgba(62,196,128,0.20) 0%, rgba(11,27,58,0) 56%), radial-gradient(ellipse at 86% 85%, rgba(231,195,106,0.18) 0%, rgba(11,27,58,0) 58%)",
        decorHtml: '<svg viewBox="0 0 1920 880" width="1920" height="880" xmlns="http://www.w3.org/2000/svg">' +
          '<path d="M14 96 L14 14 L136 14" fill="none" stroke="rgba(231,195,106,0.4)" stroke-width="2"/>' +
          '<circle cx="28" cy="28" r="8" fill="none" stroke="rgba(104,226,158,0.48)" stroke-width="1.8"/>' +
          '<path d="M1906 784 L1906 866 L1784 866" fill="none" stroke="rgba(231,195,106,0.4)" stroke-width="2"/>' +
          '<circle cx="1892" cy="852" r="8" fill="none" stroke="rgba(104,226,158,0.48)" stroke-width="1.8"/>' +
        '</svg>',
        particleSvg: function (i) {
          if (i % 2 === 0) {
            return '<svg viewBox="0 0 24 24" width="18" height="18"><circle cx="12" cy="7" r="4.5" fill="#52d995" opacity="0.8"/><circle cx="7.5" cy="13.5" r="4.5" fill="#52d995" opacity="0.8"/><circle cx="16.5" cy="13.5" r="4.5" fill="#52d995" opacity="0.8"/><path d="M12 14 L14 21" stroke="#e7c36a" stroke-width="1.8"/></svg>';
          }
          return '<svg viewBox="0 0 20 20" width="15" height="15"><path d="M10 2 L12.2 7.8 L18 10 L12.2 12.2 L10 18 L7.8 12.2 L2 10 L7.8 7.8 Z" fill="#f1ce74" opacity="0.8"/></svg>';
        },
        motion: "sway"
      };
    },
    classBannerHtml: function (ctx, c) {
      var esc = getEsc(ctx);
      var cls = esc((c && c.class_name) ? c.class_name : "HEC");
      var leave = c && c.mode === "leave";
      if (leave) {
        return '<div class="hol-class-ribbon hol-stpatricks stp-rib rise d2">' +
          '<span class="stp-rib-badge">17/3 \u00b7 Golden Tongue</span>' +
          '<span class="stp-rib-txt">Bravo, <b>' + cls + '</b>! Every sentence spoken today built your own good fortune.</span>' +
          '<span class="stp-rib-vi">M\u1ed7i c\u00e2u n\u00f3i h\u00f4m nay l\u00e0 m\u1ed9t b\u01b0\u1edbc t\u1ef1 tin!</span>' +
        '</div>';
      }
      return '<div class="hol-class-ribbon hol-stpatricks stp-rib rise d2">' +
        '<span class="stp-rib-badge">17/3 \u00b7 Literary Craft</span>' +
        '<span class="stp-rib-txt">Top of the lesson to <b>' + cls + '</b> \u2014 brave readers &amp; speakers make their own luck!</span>' +
        '<span class="stp-rib-vi">Ch\u00fac l\u1edbp m\u1ed9t bu\u1ed5i k\u1ec3 chuy\u1ec7n &amp; tranh bi\u1ec7n s\u00f4i n\u1ed5i!</span>' +
      '</div>';
    },
    tickerBits: function () {
      return [
        "<b>St. Patrick\u2019s Literary Day 17/3</b> Confident English speakers don\u2019t wait for luck \u2014 they read, discuss &amp; practise every week",
        "<b>Idiom of the Day</b> \u201cHave the gift of the gab\u201d = n\u00f3i ti\u1ebfng Anh tr\u00f4i ch\u1ea3y, t\u1ef1 nhi\u00ean v\u00e0 thuy\u1ebft ph\u1ee5c!"
      ];
    },
    sceneHtml: function (ctx) {
      var esc = getEsc(ctx), fmt = getFmt(ctx), photo = getPhoto(ctx);
      var peak = !ctx || ctx.phase === "peak";
      var days = (ctx && ctx.daysToPeak) ? ctx.daysToPeak : 1;
      var stats = pickStats(ctx);
      var stars = pickStars(ctx, 3);

      var mastRight = peak
        ? "MARCH 17 \u00b7 DUBLIN TO HANOI ELA EDITION"
        : (days + (days === 1 ? " DAY" : " DAYS") + " TO MARCH 17 \u00b7 IDIOM WEEK");

      var drawersHtml = "";
      for (var i = 0; i < 3; i++) {
        var s = stars[i];
        drawersHtml += '<div class="stp-drawer" data-fx="slide sheen" data-at="' + (14 + i * 6) + '">' +
          '<div class="stp-drawer-av">' + photo(s, 72) + '</div>' +
          '<div class="stp-drawer-info">' +
            '<div class="stp-drawer-nm">' + esc(s.name) + '</div>' +
            '<div class="stp-drawer-cls">Class ' + esc(s.class_name || "HEC") + '</div>' +
          '</div>' +
          '<div class="stp-drawer-pt">' + esc(starBadgeText(s, fmt)) + '</div>' +
        '</div>';
      }

      return '<div class="hol-stpatricks hol-stp-stage">' +
        '<div class="stp-topbar rise">' +
          '<div class="stp-top-left">Emerald Literary Cabinet</div>' +
          '<div class="stp-top-mid">\u2726 THE HANOI ENGLISH BROADSIDE \u00b7 FOLKLORE &amp; ELOQUENCE \u2726</div>' +
          '<div class="stp-top-right">' + esc(mastRight) + '</div>' +
        '</div>' +
        '<div class="stp-cols">' +
          '<div class="stp-col-story" data-fx="slide" data-at="4">' +
            '<div>' +
              '<div class="stp-kicker">Storytelling Heritage \u00b7 G\u00f3c V\u0103n Ch\u01b0\u01a1ng</div>' +
              '<div class="stp-head" data-fx="words" data-at="8">Great speakers<br>make their <span class="stp-gold gold">own luck</span>.</div>' +
              '<div class="stp-vi-lead">Trong ti\u1ebfng Anh, s\u1ef1 tr\u00f4i ch\u1ea3y kh\u00f4ng \u0111\u1ebfn t\u1eeb c\u1ecf b\u1ed1n l\u00e1 may m\u1eafn \u2014 m\u00e0 n\u1ea3y m\u1ea7m t\u1eeb nh\u1eefng trang s\u00e1ch con \u0111\u1ecdc, nh\u1eefng \u0111o\u1ea1n v\u0103n con vi\u1ebft v\u00e0 t\u1eebng l\u1ea7n d\u00e1m gi\u01a1 tay ph\u00e1t bi\u1ec3u.</div>' +
              '<div class="stp-en-lead">From classic Irish storytellers to HEC\u2019s US Common Core ELA classrooms (max 12 per class), fluency is a craft built sentence by sentence.</div>' +
            '</div>' +
            '<div class="stp-stat-seal">' +
              '<div class="stp-stat-num" data-fx="count" data-at="20">' + esc(fmt(stats.students)) + '</div>' +
              '<div class="stp-stat-lbl">Young storytellers reading &amp; debating<span class="stp-stat-sub">Across ' + esc(fmt(stats.classes)) + ' small-group ELA &amp; IELTS classes</span></div>' +
            '</div>' +
          '</div>' +
          '<div class="stp-col-medallion">' +
            '<div class="stp-knot-box" data-fx="pop" data-at="10">' + stpCelticMedallionSvg() + '</div>' +
            '<div class="stp-riddle" data-fx="pop sheen" data-at="18">' +
              '<div class="stp-riddle-kicker">Waiting-Room Idiom Puzzle \u00b7 \u0110\u1ed1 Vui Th\u00e0nh Ng\u1eef C\u00f9ng Con</div>' +
              '<div class="stp-riddle-q">What does \u201cto have the gift of the gab\u201d mean?</div>' +
              '<div class="stp-riddle-opts">' +
                '<div class="stp-opt">A) To find a lucky gold coin under a rainbow</div>' +
                '<div class="stp-opt stp-ans"><span class="stp-ans-gold">\u2713 B)</span> To speak with ease, warmth &amp; persuasion!</div>' +
              '</div>' +
              '<div class="stp-riddle-vi">H\u1ecfi th\u1eed con tr\u01b0\u1edbc gi\u1edd v\u00e0o l\u1edbp: \u201cGift of the gab\u201d = Kh\u1ea3 n\u0103ng \u0103n n\u00f3i l\u01b0u lo\u00e1t, t\u1ef1 tin &amp; cu\u1ed1n h\u00fat!</div>' +
            '</div>' +
          '</div>' +
          '<div class="stp-col-guild">' +
            '<div>' +
              '<div class="stp-guild-title">Speakers\u2019 Guild</div>' +
              '<div class="stp-guild-sub">Nh\u1eefng gi\u1ecdng n\u00f3i &amp; c\u00e2y b\u00fat ch\u0103m ch\u1ec9 tu\u1ea7n n\u00e0y</div>' +
            '</div>' +
            drawersHtml +
            '<div class="stp-guild-foot rise d4" data-fx="nudge">Saturday Reading Club (14:00\u201316:00) \u00b7 Free real-book reading!</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    }
  });

  /* =========================================================================
   * 3. EASTER & SPRING RENEWAL · LE PHUC SINH (Tier 3, Easter-4d .. Easter)
   * Visual Architecture: Sunlit Conservatory Arch & Painted Story-Egg Promenade
   * ========================================================================= */
  function estConservatoryArchSvg() {
    return '<svg viewBox="0 0 1792 220" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
        '<linearGradient id="estIron" x1="0" y1="0" x2="1" y2="0">' +
          '<stop offset="0%" stop-color="rgba(255,228,156,0.12)"/><stop offset="50%" stop-color="rgba(255,228,156,0.45)"/><stop offset="100%" stop-color="rgba(255,228,156,0.12)"/>' +
        '</linearGradient>' +
      '</defs>' +
      '<path d="M0 190 Q896 -20 1792 190" fill="none" stroke="url(#estIron)" stroke-width="2.5"/>' +
      '<path d="M120 210 Q896 14 1672 210" fill="none" stroke="rgba(166,238,216,0.22)" stroke-width="1.5" stroke-dasharray="8 8"/>' +
      '<line x1="448" y1="0" x2="520" y2="200" stroke="rgba(255,235,176,0.12)" stroke-width="28"/>' +
      '<line x1="896" y1="0" x2="896" y2="200" stroke="rgba(255,235,176,0.14)" stroke-width="36"/>' +
      '<line x1="1344" y1="0" x2="1272" y2="200" stroke="rgba(255,235,176,0.12)" stroke-width="28"/>' +
    '</svg>';
  }

  function estPaintedEggSvg(idx) {
    if (idx === 0) {
      /* Egg 1: Robin's-Egg Mint & Gold Laurel Filigree */
      return '<svg viewBox="0 0 154 184" xmlns="http://www.w3.org/2000/svg">' +
        '<defs><radialGradient id="eggG0" cx="38%" cy="32%" r="68%">' +
          '<stop offset="0%" stop-color="#d4fbf2"/><stop offset="55%" stop-color="#6bd1bc"/><stop offset="100%" stop-color="#228678"/>' +
        '</radialGradient></defs>' +
        '<ellipse cx="77" cy="172" rx="44" ry="7" fill="rgba(20,54,60,0.16)"/>' +
        '<path d="M77 10 C116 10 140 66 140 112 C140 152 113 170 77 170 C41 170 14 152 14 112 C14 66 38 10 77 10 Z" fill="url(#eggG0)" stroke="#d9a648" stroke-width="3"/>' +
        '<path d="M20 92 Q77 74 134 92" fill="none" stroke="#fff6d6" stroke-width="3"/>' +
        '<path d="M16 114 L38 102 L58 116 L77 98 L96 116 L116 102 L138 114" fill="none" stroke="#f5cb6e" stroke-width="3.2" stroke-linejoin="round"/>' +
        '<circle cx="77" cy="54" r="16" fill="rgba(255,250,232,0.88)" stroke="#d9a648" stroke-width="2"/>' +
        '<path d="M77 43 L80 51 L88 54 L80 57 L77 65 L74 57 L66 54 L74 51 Z" fill="#d99b38"/>' +
        '<path d="M28 138 Q77 154 126 138" fill="none" stroke="#fff6d6" stroke-width="2.2" stroke-dasharray="5 5"/>' +
      '</svg>';
    }
    if (idx === 1) {
      /* Egg 2: Apricot-Rose & Botanical Tulip Scallop */
      return '<svg viewBox="0 0 154 184" xmlns="http://www.w3.org/2000/svg">' +
        '<defs><radialGradient id="eggG1" cx="38%" cy="32%" r="68%">' +
          '<stop offset="0%" stop-color="#fff0e8"/><stop offset="55%" stop-color="#f79d8c"/><stop offset="100%" stop-color="#c9564c"/>' +
        '</radialGradient></defs>' +
        '<ellipse cx="77" cy="172" rx="44" ry="7" fill="rgba(20,54,60,0.16)"/>' +
        '<path d="M77 10 C116 10 140 66 140 112 C140 152 113 170 77 170 C41 170 14 152 14 112 C14 66 38 10 77 10 Z" fill="url(#eggG1)" stroke="#d9a648" stroke-width="3"/>' +
        '<path d="M26 76 C44 90 60 62 77 76 C94 90 110 62 128 76" fill="none" stroke="#ffe9a8" stroke-width="3"/>' +
        '<path d="M16 108 L42 96 L64 112 L77 94 L92 112 L114 96 L138 108" fill="none" stroke="#fff8ea" stroke-width="3.2"/>' +
        '<circle cx="52" cy="134" r="7" fill="#ffe79e"/><circle cx="77" cy="138" r="8" fill="#fff6df"/><circle cx="102" cy="134" r="7" fill="#ffe79e"/>' +
        '<circle cx="77" cy="46" r="11" fill="#ffe79e"/>' +
      '</svg>';
    }
    if (idx === 2) {
      /* Egg 3: Lilac-Amethyst & Starburst Faberge Lattice */
      return '<svg viewBox="0 0 154 184" xmlns="http://www.w3.org/2000/svg">' +
        '<defs><radialGradient id="eggG2" cx="38%" cy="32%" r="68%">' +
          '<stop offset="0%" stop-color="#f5ecff"/><stop offset="55%" stop-color="#b992f0"/><stop offset="100%" stop-color="#6e46ad"/>' +
        '</radialGradient></defs>' +
        '<ellipse cx="77" cy="172" rx="44" ry="7" fill="rgba(20,54,60,0.16)"/>' +
        '<path d="M77 10 C116 10 140 66 140 112 C140 152 113 170 77 170 C41 170 14 152 14 112 C14 66 38 10 77 10 Z" fill="url(#eggG2)" stroke="#d9a648" stroke-width="3"/>' +
        '<path d="M77 62 L102 96 L77 130 L52 96 Z" fill="rgba(255,247,222,0.24)" stroke="#ffe599" stroke-width="2.6"/>' +
        '<path d="M16 96 L52 96 M102 96 L138 96" stroke="#ffe599" stroke-width="2.6"/>' +
        '<circle cx="77" cy="96" r="10" fill="#ffe599"/>' +
        '<circle cx="77" cy="40" r="6" fill="#fff7e2"/><circle cx="77" cy="148" r="6" fill="#fff7e2"/>' +
      '</svg>';
    }
    /* Egg 4: Sunlit Buttercream-Gold & Meadow Jade Ribbon */
    return '<svg viewBox="0 0 154 184" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><radialGradient id="eggG3" cx="38%" cy="32%" r="68%">' +
        '<stop offset="0%" stop-color="#fffdf0"/><stop offset="55%" stop-color="#f6cf70"/><stop offset="100%" stop-color="#c68d2c"/>' +
      '</radialGradient></defs>' +
      '<ellipse cx="77" cy="172" rx="44" ry="7" fill="rgba(20,54,60,0.16)"/>' +
      '<path d="M77 10 C116 10 140 66 140 112 C140 152 113 170 77 170 C41 170 14 152 14 112 C14 66 38 10 77 10 Z" fill="url(#eggG3)" stroke="#237a68" stroke-width="3"/>' +
      '<path d="M18 96 Q77 116 136 96" fill="none" stroke="#1f7a64" stroke-width="10" opacity="0.82"/>' +
      '<path d="M22 72 L46 60 L77 76 L108 60 L132 72" fill="none" stroke="#fff9e8" stroke-width="3.2"/>' +
      '<circle cx="48" cy="100" r="4.5" fill="#fff9e8"/><circle cx="77" cy="104" r="5.5" fill="#fff9e8"/><circle cx="106" cy="100" r="4.5" fill="#fff9e8"/>' +
      '<path d="M32 136 Q77 122 122 136" fill="none" stroke="#1f7a64" stroke-width="2.5"/>' +
    '</svg>';
  }

  var EASTER_GEMS = [
    ["BLOSSOM", "/\u02c8bl\u0252s.\u0259m/ \u00b7 verb", "N\u1edf r\u1ed9, v\u01b0\u01a1n m\u00ecnh", "\u201cShy voices blossom in small classes of 12.\u201d"],
    ["CURIOUS", "/\u02c8kj\u028a\u0259.ri.\u0259s/ \u00b7 adj", "Ham h\u1ecdc h\u1ecfi, t\u00f2 m\u00f2", "\u201cCurious readers ask the bravest questions.\u201d"],
    ["FLOURISH", "/\u02c8fl\u028cr.\u026a\u0283/ \u00b7 verb", "Ph\u00e1t tri\u1ec3n r\u1ef1c r\u1ee1", "\u201cGood reading habits help young writers flourish.\u201d"],
    ["RENEW", "/r\u026a\u02c8nju\u02d0/ \u00b7 verb", "L\u00e0m m\u1edbi m\u1ed7i ng\u00e0y", "\u201cEvery spring lesson renews our confidence.\u201d"]
  ];

  packs.push({
    id: "easter",
    tier: 3,
    nameEn: "Easter & Spring Renewal",
    nameVi: "L\u1ec5 Ph\u1ee5c Sinh & M\u00f9a Xu\u00e2n M\u1edbi",
    secs: 1.38,
    sceneTitle: function (ctx) {
      var peak = !ctx || ctx.phase === "peak";
      if (peak) {
        return ["Easter Conservatory \u00b7 Voices Breaking Out of Their Shell", "L\u1ec5 Ph\u1ee5c Sinh \u00b7 T\u1ef1 Tin V\u01b0\u01a1n M\u00ecnh N\u1edf R\u1ed9"];
      }
      return ["Spring Renewal Promenade \u00b7 Four Story-Eggs of Growth", "\u0110\u00f3n M\u00f9a Ph\u1ee5c Sinh \u00b7 B\u1ed1n T\u1eeb V\u1ef1ng N\u1edf Hoa"];
    },
    pillHtml: function (ctx) {
      var peak = !ctx || ctx.phase === "peak";
      return '<svg viewBox="0 0 18 18"><path d="M9 2 C13 2 15 8 15 12 C15 15.2 12.4 16.5 9 16.5 C5.6 16.5 3 15.2 3 12 C3 8 5 2 9 2 Z" fill="#8ee3d0" stroke="#ffe294" stroke-width="1.3"/></svg>' +
        '<b>Easter</b> \u00b7 ' + (peak ? "Spring Renewal" : "Story-Egg Gallery");
    },
    ambient: function () {
      return {
        stageClass: "hol-stage-easter",
        tintCss: "radial-gradient(ellipse at 50% 0%, rgba(255,228,154,0.22) 0%, rgba(11,27,58,0) 56%), radial-gradient(ellipse at 14% 92%, rgba(132,226,198,0.20) 0%, rgba(11,27,58,0) 58%)",
        decorHtml: '<svg viewBox="0 0 1920 880" width="1920" height="880" xmlns="http://www.w3.org/2000/svg">' +
          '<path d="M14 98 Q46 22 154 14" fill="none" stroke="rgba(255,226,154,0.4)" stroke-width="2"/>' +
          '<ellipse cx="38" cy="38" rx="6" ry="8" fill="rgba(142,227,208,0.5)"/>' +
          '<path d="M1906 782 Q1874 858 1766 866" fill="none" stroke="rgba(255,226,154,0.4)" stroke-width="2"/>' +
          '<ellipse cx="1882" cy="842" rx="6" ry="8" fill="rgba(255,196,168,0.5)"/>' +
        '</svg>',
        particleSvg: function (i) {
          var cols = ["#8ee3d0", "#ffe294", "#f9b2a4", "#d3b5ff"];
          var c = cols[i % cols.length];
          return '<svg viewBox="0 0 20 24" width="16" height="19"><path d="M10 2 C15 2 18 10 18 15 C18 20 14.5 22 10 22 C5.5 22 2 20 2 15 C2 10 5 2 10 2 Z" fill="' + c + '" opacity="0.78"/></svg>';
        },
        motion: "float-up"
      };
    },
    classBannerHtml: function (ctx, c) {
      var esc = getEsc(ctx);
      var cls = esc((c && c.class_name) ? c.class_name : "HEC");
      var leave = c && c.mode === "leave";
      if (leave) {
        return '<div class="hol-class-ribbon hol-easter est-rib rise d2">' +
          '<span class="est-rib-badge">Spring Bloom</span>' +
          '<span class="est-rib-txt">Wonderful growth today, <b>' + cls + '</b> \u2014 another shy shell cracked open in English!</span>' +
          '<span class="est-rib-vi">M\u1ed7i bu\u1ed5i h\u1ecdc con th\u00eam t\u1ef1 tin n\u1edf r\u1ed9!</span>' +
        '</div>';
      }
      return '<div class="hol-class-ribbon hol-easter est-rib rise d2">' +
        '<span class="est-rib-badge">Easter Renewal</span>' +
        '<span class="est-rib-txt">Bright spring energy to <b>' + cls + '</b> \u2014 spot a new vocabulary gem before class begins!</span>' +
        '<span class="est-rib-vi">Ch\u00fac c\u1ea3 l\u1edbp m\u1ed9t bu\u1ed5i h\u1ecdc t\u01b0\u01a1i m\u1edbi!</span>' +
      '</div>';
    },
    tickerBits: function () {
      return [
        "<b>Easter &amp; Spring Renewal</b> Watch shy voices crack out of their shell \u2014 4 spring vocabulary gems on screen today",
        "<b>Ride-Home Word Game</b> Ask your child to build an English sentence with Blossom, Curious, Flourish or Renew!"
      ];
    },
    sceneHtml: function (ctx) {
      var esc = getEsc(ctx), fmt = getFmt(ctx), photo = getPhoto(ctx);
      var peak = !ctx || ctx.phase === "peak";
      var days = (ctx && ctx.daysToPeak) ? ctx.daysToPeak : 2;
      var stats = pickStats(ctx);
      var stars = pickStars(ctx, 3);

      var kicker = peak
        ? "SUNLIT CONSERVATORY GALLERY \u00b7 HAPPY EASTER SUNDAY"
        : ("SPRING RENEWAL PROMENADE \u00b7 " + days + (days === 1 ? " DAY" : " DAYS") + " TO EASTER");

      var headHtml = peak
        ? 'Every child\u2019s voice <span class="est-accent gold">cracks open</span> into spring.'
        : 'Four painted story-eggs of <span class="est-accent gold">blossoming</span> English.';

      var eggsHtml = "";
      for (var i = 0; i < 4; i++) {
        var g = EASTER_GEMS[i];
        eggsHtml += '<div class="est-egg-card' + (i === 3 ? " est-last" : "") + '" data-fx="pop sheen" data-at="' + (8 + i * 5) + '">' +
          '<div class="est-egg-svg">' + estPaintedEggSvg(i) + '</div>' +
          '<div class="est-word">' + esc(g[0]) + '</div>' +
          '<div class="est-phon">' + esc(g[1]) + '</div>' +
          '<div class="est-meaning">' + esc(g[2]) + '</div>' +
          '<div class="est-ex">' + esc(g[3]) + '</div>' +
        '</div>';
      }

      var chipsHtml = "";
      for (var j = 0; j < 3; j++) {
        var s = stars[j];
        chipsHtml += '<div class="est-star-chip' + (j === 2 ? " est-last" : "") + '" data-fx="row" data-at="' + (24 + j * 4) + '">' +
          '<div class="est-star-av">' + photo(s, 64) + '</div>' +
          '<div class="est-star-info">' +
            '<div class="est-star-nm">' + esc(s.name) + '</div>' +
            '<div class="est-star-cls">' + esc(s.class_name || "HEC") + '</div>' +
            '<div class="est-star-pt">' + esc(starBadgeText(s, fmt)) + '</div>' +
          '</div>' +
        '</div>';
      }

      return '<div class="hol-easter hol-est-stage">' +
        '<div class="est-arch-bg">' + estConservatoryArchSvg() + '</div>' +
        '<div class="est-top">' +
          '<div class="est-top-copy">' +
            '<div class="est-kicker rise">' + esc(kicker) + '</div>' +
            '<div class="est-head" data-fx="words" data-at="5">' + headHtml + '</div>' +
            '<div class="est-sub rise d2">M\u00f9a xu\u00e2n l\u00e0 m\u00f9a nh\u1eefng gi\u1ecdng n\u00f3i r\u1ee5t r\u00e8 b\u01b0\u1edbc ra kh\u1ecfi v\u1ecf k\u00e9n \u2014 t\u1ef1 tin \u0111\u1ecdc s\u00e1ch, vi\u1ebft v\u0103n v\u00e0 thuy\u1ebft tr\u00ecnh.</div>' +
          '</div>' +
          '<div class="est-stats">' +
            '<div class="est-stat-pill" data-fx="pop" data-at="12">' +
              '<div class="est-stat-n" data-fx="count" data-at="18">' + esc(fmt(stats.students)) + '</div>' +
              '<div class="est-stat-l">Readers in Bloom<span class="est-stat-vi">H\u1ecdc sinh \u0111ang theo h\u1ecdc</span></div>' +
            '</div>' +
            '<div class="est-stat-pill" data-fx="pop" data-at="16">' +
              '<div class="est-stat-n" data-fx="count" data-at="22">' + esc(fmt(stats.classes)) + '</div>' +
              '<div class="est-stat-l">Small ELA Classes<span class="est-stat-vi">T\u1ed1i \u0111a 12 b\u1ea1n / l\u1edbp</span></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="est-promenade">' + eggsHtml + '</div>' +
        '<div class="est-meadow">' +
          '<div class="est-stars-strip" data-fx="slide" data-at="22">' +
            '<div class="est-stars-lbl">' +
              '<div class="est-stars-kicker">Meadow Stars</div>' +
              '<div class="est-stars-vi">N\u1edf hoa tu\u1ea7n n\u00e0y</div>' +
            '</div>' +
            chipsHtml +
          '</div>' +
          '<div class="est-hunt" data-fx="slide sheen" data-at="28">' +
            '<div class="est-hunt-kicker">Spring Word Hunt \u00b7 Th\u1eed Th\u00e1ch C\u00f9ng Ba M\u1eb9</div>' +
            '<div class="est-hunt-txt">Pick 1 of the 4 Egg Words above &amp; share a sentence on the ride home!</div>' +
            '<div class="est-hunt-vi">\u0110\u1ed1 con ch\u1ecdn 1 t\u1eeb tr\u00ean v\u00e0 \u0111\u1eb7t c\u00e2u k\u1ec3 v\u1ec1 bu\u1ed5i h\u1ecdc h\u00f4m nay!</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    }
  });

  /* =========================================================================
   * 4. HUNG KINGS' COMMEMORATION · GIO TO HUNG VUONG 10/3 AL (Tier 2)
   * Visual Architecture: Dong Son Bronze Drum & Chim Lac Concentric Sanctuary
   * ========================================================================= */
  function hkTrongDongSvg() {
    var rays = "", teeth = "", i, a1, a2, a3, x1, y1, x2, y2, x3, y3;
    /* 14-ray Dong Son central sunburst star */
    for (i = 0; i < 14; i++) {
      a1 = (i * 2 * Math.PI) / 14;
      a2 = ((i + 0.36) * 2 * Math.PI) / 14;
      a3 = ((i - 0.36) * 2 * Math.PI) / 14;
      x1 = (250 + Math.cos(a1) * 58).toFixed(1);
      y1 = (250 + Math.sin(a1) * 58).toFixed(1);
      x2 = (250 + Math.cos(a2) * 22).toFixed(1);
      y2 = (250 + Math.sin(a2) * 22).toFixed(1);
      x3 = (250 + Math.cos(a3) * 22).toFixed(1);
      y3 = (250 + Math.sin(a3) * 22).toFixed(1);
      rays += "M250 250 L" + x3 + " " + y3 + " L" + x1 + " " + y1 + " L" + x2 + " " + y2 + " Z ";
    }
    /* Geometric sawtooth ring (36 teeth between r=196 and r=214) */
    for (i = 0; i < 36; i++) {
      a1 = (i * 2 * Math.PI) / 36;
      a2 = ((i + 0.5) * 2 * Math.PI) / 36;
      a3 = ((i + 1) * 2 * Math.PI) / 36;
      x1 = (250 + Math.cos(a1) * 196).toFixed(1);
      y1 = (250 + Math.sin(a1) * 196).toFixed(1);
      x2 = (250 + Math.cos(a2) * 214).toFixed(1);
      y2 = (250 + Math.sin(a2) * 214).toFixed(1);
      x3 = (250 + Math.cos(a3) * 196).toFixed(1);
      y3 = (250 + Math.sin(a3) * 196).toFixed(1);
      teeth += "M" + x1 + " " + y1 + " L" + x2 + " " + y2 + " L" + x3 + " " + y3 + " ";
    }

    /* Stylized Dong Son Chim Lac silhouette placed at top of ring (y ~ 112), rotated 4x */
    var chimLac = '<g fill="#f4d182" stroke="#8a561a" stroke-width="0.8">' +
      '<path d="M206 114 L244 108 L266 90 L256 110 L296 104 L274 116 L246 118 L230 134 L236 117 L206 118 Z"/>' +
      '<path d="M244 108 L232 88 L252 96 Z"/>' +
      '<circle cx="264" cy="109" r="2.2" fill="#2b1408"/>' +
    '</g>';

    return '<svg viewBox="0 0 500 500" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
        '<radialGradient id="hkBronze" cx="46%" cy="42%" r="58%">' +
          '<stop offset="0%" stop-color="#6b4822"/><stop offset="48%" stop-color="#3e2612"/><stop offset="82%" stop-color="#27170b"/><stop offset="100%" stop-color="#1b1008"/>' +
        '</radialGradient>' +
        '<linearGradient id="hkGold" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0%" stop-color="#fae09e"/><stop offset="50%" stop-color="#d7a246"/><stop offset="100%" stop-color="#f2cc78"/>' +
        '</linearGradient>' +
      '</defs>' +
      /* Outer ceremonial jade-patina & bronze drum rim */
      '<circle cx="250" cy="250" r="244" fill="url(#hkBronze)" stroke="url(#hkGold)" stroke-width="4"/>' +
      '<circle cx="250" cy="250" r="232" fill="none" stroke="#64c4a8" stroke-width="2" opacity="0.62"/>' +
      '<circle cx="250" cy="250" r="220" fill="none" stroke="url(#hkGold)" stroke-width="2"/>' +
      /* Geometric sawtooth ring */
      '<path d="' + teeth + '" fill="none" stroke="#e4b65e" stroke-width="1.6" opacity="0.82"/>' +
      '<circle cx="250" cy="250" r="192" fill="none" stroke="url(#hkGold)" stroke-width="2.2"/>' +
      '<circle cx="250" cy="250" r="176" fill="none" stroke="#c93b2b" stroke-width="6" opacity="0.48"/>' +
      '<circle cx="250" cy="250" r="168" fill="none" stroke="url(#hkGold)" stroke-width="1.8"/>' +
      /* Concentric Chim Lac flight band (r = 90..164) */
      chimLac +
      '<g transform="rotate(90 250 250)">' + chimLac + '</g>' +
      '<g transform="rotate(180 250 250)">' + chimLac + '</g>' +
      '<g transform="rotate(270 250 250)">' + chimLac + '</g>' +
      /* 4 cardinal Dong Son concentric circle motifs between Chim Lac birds */
      '<g fill="none" stroke="#e6bb67" stroke-width="1.6" opacity="0.8">' +
        '<circle cx="348" cy="152" r="11"/><circle cx="348" cy="152" r="5"/>' +
        '<circle cx="348" cy="348" r="11"/><circle cx="348" cy="348" r="5"/>' +
        '<circle cx="152" cy="348" r="11"/><circle cx="152" cy="348" r="5"/>' +
        '<circle cx="152" cy="152" r="11"/><circle cx="152" cy="152" r="5"/>' +
      '</g>' +
      /* Inner rings framing the 14-ray Dong Son sunburst */
      '<circle cx="250" cy="250" r="88" fill="rgba(164,42,30,0.28)" stroke="url(#hkGold)" stroke-width="2.4"/>' +
      '<circle cx="250" cy="250" r="72" fill="none" stroke="#e6bb67" stroke-width="1.4" stroke-dasharray="4 4"/>' +
      '<path d="' + rays + '" fill="url(#hkGold)"/>' +
      '<circle cx="250" cy="250" r="16" fill="#a82c22" stroke="#fbe3a4" stroke-width="2.5"/>' +
      '<circle cx="250" cy="250" r="6" fill="#fbe3a4"/>' +
    '</svg>';
  }

  packs.push({
    id: "hung_kings",
    tier: 2,
    nameEn: "Hung Kings' Commemoration",
    nameVi: "Gi\u1ed7 T\u1ed5 H\u00f9ng V\u01b0\u01a1ng 10/3 \u00c2L",
    secs: 1.44,
    sceneTitle: function (ctx) {
      var peak = !ctx || ctx.phase === "peak";
      if (peak) {
        return ["Hung Kings\u2019 Day 10/3 Lunar \u00b7 Roots That Give Wings", "Gi\u1ed7 T\u1ed5 H\u00f9ng V\u01b0\u01a1ng 10/3 \u00c2L \u00b7 C\u1ed9i Ngu\u1ed3n N\u00e2ng B\u01b0\u1edbc Con"];
      }
      return ["Towards 10/3 Lunar \u00b7 \u0110\u00f4ng S\u01a1n Heritage & Global Voices", "H\u01b0\u1edbng V\u1ec1 Gi\u1ed7 T\u1ed5 10/3 \u00c2L \u00b7 T\u1ef1 H\u00e0o C\u1ed9i Ngu\u1ed3n Vi\u1ec7t"];
    },
    pillHtml: function (ctx) {
      var peak = !ctx || ctx.phase === "peak";
      var d = (ctx && ctx.daysToPeak) ? ctx.daysToPeak : 1;
      return '<svg viewBox="0 0 18 18"><circle cx="9" cy="9" r="7" fill="none" stroke="#f2cc78" stroke-width="1.6"/><circle cx="9" cy="9" r="3" fill="#e6b456"/></svg>' +
        '<b>10/3 \u00c2L</b> \u00b7 ' + (peak ? "Gi\u1ed7 T\u1ed5 H\u00f9ng V\u01b0\u01a1ng" : ("C\u00f2n " + d + " ng\u00e0y t\u1edbi Gi\u1ed7 T\u1ed5"));
    },
    ambient: function () {
      return {
        stageClass: "hol-stage-hungkings",
        tintCss: "radial-gradient(ellipse at 50% 20%, rgba(226,175,86,0.22) 0%, rgba(11,27,58,0) 58%), radial-gradient(ellipse at 85% 88%, rgba(176,48,36,0.20) 0%, rgba(11,27,58,0) 60%)",
        decorHtml: '<svg viewBox="0 0 1920 880" width="1920" height="880" xmlns="http://www.w3.org/2000/svg">' +
          '<path d="M12 96 L12 12 L156 12" fill="none" stroke="rgba(232,184,96,0.45)" stroke-width="2"/>' +
          '<path d="M1908 784 L1908 868 L1764 868" fill="none" stroke="rgba(232,184,96,0.45)" stroke-width="2"/>' +
        '</svg>',
        particleSvg: function (i) {
          if (i % 2 === 0) {
            return '<svg viewBox="0 0 28 16" width="24" height="14"><path d="M2 10 L12 8 L19 2 L16 9 L26 7 L19 12 L11 12 L7 15 L9 11 Z" fill="#f0c874" opacity="0.8"/></svg>';
          }
          return '<svg viewBox="0 0 20 20" width="15" height="15"><circle cx="10" cy="10" r="6" fill="none" stroke="#e4b45c" stroke-width="2" opacity="0.75"/><circle cx="10" cy="10" r="2.2" fill="#82dec2"/></svg>';
        },
        motion: "lantern-rise"
      };
    },
    classBannerHtml: function (ctx, c) {
      var esc = getEsc(ctx);
      var cls = esc((c && c.class_name) ? c.class_name : "HEC");
      var leave = c && c.mode === "leave";
      if (leave) {
        return '<div class="hol-class-ribbon hol-hungkings hk-rib rise d2">' +
          '<span class="hk-rib-badge">10/3 \u00c2L \u00b7 C\u1ed9i Ngu\u1ed3n</span>' +
          '<span class="hk-rib-txt">Proud work, <b>' + cls + '</b>! Wishing every family a peaceful Hung Kings\u2019 Commemoration.</span>' +
          '<span class="hk-rib-vi">K\u00ednh ch\u00fac gia \u0111\u00ecnh ngh\u1ec9 l\u1ec5 Gi\u1ed7 T\u1ed5 \u0111\u1ea7m \u1ea5m!</span>' +
        '</div>';
      }
      return '<div class="hol-class-ribbon hol-hungkings hk-rib rise d2">' +
        '<span class="hk-rib-badge">10/3 \u00c2L \u00b7 Chim L\u1ea1c</span>' +
        '<span class="hk-rib-txt">Deep Vietnamese roots give <b>' + cls + '</b> wings to speak proudly to the world!</span>' +
        '<span class="hk-rib-vi">C\u1ed9i ngu\u1ed3n v\u1eefng ch\u00e3i n\u00e2ng b\u01b0\u1edbc con ra th\u1ebf gi\u1edbi!</span>' +
      '</div>';
    },
    tickerBits: function (ctx) {
      var peak = !ctx || ctx.phase === "peak";
      return [
        peak
          ? "<b>Gi\u1ed7 T\u1ed5 H\u00f9ng V\u01b0\u01a1ng 10/3 \u00c2L</b> C\u1ed9i ngu\u1ed3n v\u1eefng ch\u00e3i n\u00e2ng b\u01b0\u1edbc con t\u1ef1 tin k\u1ec3 c\u00e2u chuy\u1ec7n Vi\u1ec7t Nam v\u1edbi th\u1ebf gi\u1edbi"
          : "<b>H\u01b0\u1edbng v\u1ec1 Gi\u1ed7 T\u1ed5 10/3 \u00c2L</b> T\u1ea1i HEC, h\u1ecdc ph\u00ed lu\u00f4n t\u00ednh theo s\u1ed1 bu\u1ed5i th\u1ef1c t\u1ebf l\u1edbp h\u1ecdc \u2014 an t\u00e2m trong m\u1ecdi k\u1ef3 ngh\u1ec9 l\u1ec5",
        "<b>G\u1ee3i \u00fd c\u00f9ng con</b> H\u1ecfi con c\u00e1ch gi\u1edbi thi\u1ec7u ng\u00e0y Gi\u1ed7 T\u1ed5 H\u00f9ng V\u01b0\u01a1ng b\u1eb1ng ti\u1ebfng Anh cho m\u1ed9t ng\u01b0\u1eddi b\u1ea1n qu\u1ed1c t\u1ebf!"
      ];
    },
    sceneHtml: function (ctx) {
      var esc = getEsc(ctx), fmt = getFmt(ctx), photo = getPhoto(ctx);
      var peak = !ctx || ctx.phase === "peak";
      var days = (ctx && ctx.daysToPeak) ? ctx.daysToPeak : 2;
      var stars = pickStars(ctx, 3);

      var friezeRight = peak
        ? "M\u00d9NG 10 TH\u00c1NG 3 \u00c2M L\u1ecaCH \u00b7 NGH\u0128A L\u0128NH, PH\u00da TH\u1ecc"
        : ("C\u00d2N " + days + " NG\u00c0Y T\u1edaI 10/3 \u00c2M L\u1ecaCH");

      var noteTitle = peak
        ? "L\u1eddi Ch\u00fac Sum H\u1ecdp \u00b7 Family Blessing"
        : "An T\u00e2m L\u1ecbch Ngh\u1ec9 L\u1ec5 \u00b7 Fair Lesson Billing";
      var noteBody = peak
        ? "K\u00ednh ch\u00fac c\u00e1c gia \u0111\u00ecnh HEC m\u1ed9t ng\u00e0y Gi\u1ed7 T\u1ed5 b\u00ecnh an, \u1ea5m \u00e1p b\u00ean \u00f4ng b\u00e0 v\u00e0 ng\u01b0\u1eddi th\u00e2n."
        : "T\u1ea1i HEC, ba m\u1eb9 ch\u1ec9 thanh to\u00e1n cho nh\u1eefng bu\u1ed5i l\u1edbp th\u1ef1c s\u1ef1 h\u1ecdc \u2014 m\u1ecdi bu\u1ed5i ngh\u1ec9 l\u1ec5 \u0111\u1ec1u r\u00f5 r\u00e0ng tr\u00ean c\u1ed5ng gia \u0111\u00ecnh.";

      var ambHtml = "";
      for (var i = 0; i < 3; i++) {
        var s = stars[i];
        ambHtml += '<div class="hk-amb-row" data-fx="row" data-at="' + (16 + i * 5) + '">' +
          '<div class="hk-amb-av">' + photo(s, 66) + '</div>' +
          '<div class="hk-amb-info">' +
            '<div class="hk-amb-nm">' + esc(s.name) + '</div>' +
            '<div class="hk-amb-cls">L\u1edbp ' + esc(s.class_name || "HEC") + '</div>' +
          '</div>' +
          '<div class="hk-amb-badge">' + esc(starBadgeText(s, fmt)) + '</div>' +
        '</div>';
      }

      return '<div class="hol-hungkings hol-hk-stage">' +
        '<div class="hk-frieze rise">' +
          '<div class="hk-frieze-tag">\u0110\u00f4ng S\u01a1n Heritage</div>' +
          '<div class="hk-frieze-mid">\u25c6 U\u1ed0NG N\u01af\u1edaC NH\u1eda NGU\u1ed2N \u00b7 ROOTS &amp; GLOBAL WINGS \u25c6</div>' +
          '<div class="hk-frieze-rt">' + esc(friezeRight) + '</div>' +
        '</div>' +
        '<div class="hk-sanctuary">' +
          '<div class="hk-wing-left" data-fx="slide" data-at="4">' +
            '<div>' +
              '<span class="hk-seal">Gi\u1ed7 T\u1ed5 H\u00f9ng V\u01b0\u01a1ng \u00b7 10/3 \u00c2L</span>' +
              '<div class="hk-head-vi" data-fx="words" data-at="8">C\u1ed9i ngu\u1ed3n v\u1eefng ch\u00e3i<br><span class="hk-gold gold">n\u00e2ng b\u01b0\u1edbc con</span> ra th\u1ebf gi\u1edbi.</div>' +
              '<div class="hk-head-en">\u201cDeep Vietnamese roots give our children wings to speak to the world.\u201d</div>' +
              '<div class="hk-prose-vi">Khi con hi\u1ec3u v\u00e0 t\u1ef1 h\u00e0o v\u1ec1 ngu\u1ed3n c\u1ed9i Vi\u1ec7t Nam, ti\u1ebfng Anh kh\u00f4ng c\u00f2n l\u00e0 m\u00f4n h\u1ecdc xa l\u1ea1 \u2014 m\u00e0 tr\u1edf th\u00e0nh \u0111\u00f4i c\u00e1nh \u0111\u1ec3 con k\u1ec3 c\u00e2u chuy\u1ec7n qu\u00ea h\u01b0\u01a1ng v\u1edbi b\u1ea1n b\u00e8 n\u0103m ch\u00e2u.</div>' +
              '<div class="hk-prose-en">In HEC\u2019s ELA debates &amp; essays, children bring Hanoi\u2019s history, warmth, and values into confident English expression.</div>' +
            '</div>' +
            '<div class="hk-note-box">' +
              '<div class="hk-note-title">' + esc(noteTitle) + '</div>' +
              '<div class="hk-note-body">' + esc(noteBody) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="hk-drum-col">' +
            '<div class="hk-drum-wrap" data-fx="pop halo" data-at="8">' + hkTrongDongSvg() + '</div>' +
            '<div class="hk-drum-plaque" data-fx="pop sheen" data-at="18">' +
              '<div class="hk-plaque-vi">\u201cD\u00f9 ai \u0111i ng\u01b0\u1ee3c v\u1ec1 xu\u00f4i \u00b7 Nh\u1edb ng\u00e0y Gi\u1ed7 T\u1ed5 m\u00f9ng M\u01b0\u1eddi th\u00e1ng Ba\u201d</div>' +
              '<div class="hk-plaque-en">Tr\u1ed1ng \u0110\u1ed3ng \u0110\u00f4ng S\u01a1n &amp; Chim L\u1ea1c \u00b7 Four Millennia of Heritage</div>' +
            '</div>' +
          '</div>' +
          '<div class="hk-wing-right">' +
            '<div class="hk-amb-box" data-fx="slide" data-at="12">' +
              '<div>' +
                '<div class="hk-amb-hdr">Nh\u1eefng C\u00e1nh Chim L\u1ea1c Tr\u1ebb</div>' +
                '<div class="hk-amb-sub">Young Hanoi Ambassadors Growing at HEC</div>' +
              '</div>' +
              ambHtml +
            '</div>' +
            '<div class="hk-spark-box" data-fx="slide sheen" data-at="24">' +
              '<div class="hk-spark-kicker">Tell Vietnam\u2019s Story Tonight \u00b7 C\u00f9ng Con N\u00f3i Ti\u1ebfng Anh</div>' +
              '<div class="hk-spark-say">\u201cOn Hung Kings\u2019 Day, we honour the ancestors who founded Vietnam!\u201d</div>' +
              '<div class="hk-spark-vi">Tr\u00ean \u0111\u01b0\u1eddng v\u1ec1, ba m\u1eb9 r\u1ee7 con th\u1eed gi\u1edbi thi\u1ec7u ng\u00e0y Gi\u1ed7 T\u1ed5 b\u1eb1ng m\u1ed9t c\u00e2u ti\u1ebfng Anh th\u1eadt t\u1ef1 h\u00e0o nh\u00e9!</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    }
  });

  /* =========================================================================
   * 5. EARTH DAY · NGAY TRAI DAT 22/4 (Tier 3, Apr 20-22)
   * Visual Architecture: Orbital Blue-Marble Observatory & Field Journal
   * ========================================================================= */
  function edOrbitalSvg() {
    return '<svg viewBox="0 0 1792 800" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
        '<radialGradient id="edAtmos" cx="72%" cy="112%" r="72%">' +
          '<stop offset="0%" stop-color="#1d9ec9" stop-opacity="0.72"/>' +
          '<stop offset="52%" stop-color="#0d5b86" stop-opacity="0.48"/>' +
          '<stop offset="76%" stop-color="#4be4ff" stop-opacity="0.32"/>' +
          '<stop offset="84%" stop-color="#3be0ff" stop-opacity="0"/>' +
        '</radialGradient>' +
        '<linearGradient id="edLimb" x1="0" y1="0" x2="1" y2="0">' +
          '<stop offset="0%" stop-color="rgba(59,224,255,0.08)"/>' +
          '<stop offset="45%" stop-color="rgba(110,242,255,0.68)"/>' +
          '<stop offset="85%" stop-color="rgba(121,242,192,0.58)"/>' +
          '<stop offset="100%" stop-color="rgba(59,224,255,0.2)"/>' +
        '</linearGradient>' +
      '</defs>' +
      /* Subtle starlight constellation field */
      '<g fill="#dff8ff" opacity="0.55">' +
        '<circle cx="140" cy="78" r="2"/><circle cx="290" cy="54" r="1.6"/><circle cx="468" cy="96" r="2.2"/>' +
        '<circle cx="640" cy="48" r="1.8"/><circle cx="820" cy="84" r="2.4"/><circle cx="1010" cy="60" r="1.7"/>' +
        '<circle cx="1210" cy="92" r="2"/><circle cx="1520" cy="70" r="2.2"/><circle cx="1690" cy="126" r="1.8"/>' +
        '<line x1="140" y1="78" x2="290" y2="54" stroke="rgba(126,240,255,0.18)" stroke-width="1"/>' +
        '<line x1="290" y1="54" x2="468" y2="96" stroke="rgba(126,240,255,0.18)" stroke-width="1"/>' +
      '</g>' +
      /* Orbital telemetry tracking arcs */
      '<path d="M-80 680 Q860 350 1860 450" fill="none" stroke="rgba(126,240,255,0.18)" stroke-width="1.5" stroke-dasharray="8 8"/>' +
      '<path d="M120 790 Q980 420 1840 520" fill="none" stroke="url(#edLimb)" stroke-width="3.5"/>' +
      /* Curved Blue-Marble Planetary Horizon in lower-right */
      '<circle cx="1290" cy="1220" r="760" fill="url(#edAtmos)"/>' +
      /* Stylized Emerald Continent / Red River Delta Biosphere silhouette on Earth curve */
      '<path d="M980 640 C1080 578 1210 562 1320 594 C1410 620 1510 590 1620 636 C1540 704 1390 742 1210 738 C1090 734 1012 690 980 640 Z" fill="rgba(60,214,144,0.22)" stroke="rgba(121,242,192,0.34)" stroke-width="1.5"/>' +
      /* Hanoi Orbital Beacon Pin */
      '<circle cx="1310" cy="574" r="18" fill="none" stroke="#f3cf7a" stroke-width="1.6" opacity="0.75"/>' +
      '<circle cx="1310" cy="574" r="5" fill="#f3cf7a"/>' +
    '</svg>';
  }

  function edBiomeIconSvg(idx) {
    if (idx === 0) {
      /* Ocean & Coral */
      return '<svg viewBox="0 0 38 38" width="38" height="38"><circle cx="19" cy="19" r="17" fill="rgba(59,224,255,0.16)" stroke="#63e6ff" stroke-width="1.6"/><path d="M8 21 Q13.5 15 19 21 T30 21" fill="none" stroke="#7ef0ff" stroke-width="2.2"/><path d="M8 26 Q13.5 20 19 26 T30 26" fill="none" stroke="#79f2c0" stroke-width="1.8"/></svg>';
    }
    if (idx === 1) {
      /* Rainforest Canopy */
      return '<svg viewBox="0 0 38 38" width="38" height="38"><circle cx="19" cy="19" r="17" fill="rgba(60,214,144,0.16)" stroke="#79f2c0" stroke-width="1.6"/><path d="M19 8 C27 12 28 22 19 29 C10 22 11 12 19 8 Z" fill="rgba(121,242,192,0.45)" stroke="#93f7cc" stroke-width="1.6"/><line x1="19" y1="13" x2="19" y2="30" stroke="#eafff5" stroke-width="1.5"/></svg>';
    }
    if (idx === 2) {
      /* Atmosphere & Climate */
      return '<svg viewBox="0 0 38 38" width="38" height="38"><circle cx="19" cy="19" r="17" fill="rgba(243,207,122,0.16)" stroke="#f3cf7a" stroke-width="1.6"/><circle cx="19" cy="19" r="7" fill="#f3cf7a"/><circle cx="19" cy="19" r="12" fill="none" stroke="#7ef0ff" stroke-width="1.4" stroke-dasharray="3 3"/></svg>';
    }
    /* Hanoi Lakes & Urban Trees */
    return '<svg viewBox="0 0 38 38" width="38" height="38"><circle cx="19" cy="19" r="17" fill="rgba(99,230,255,0.16)" stroke="#79f2c0" stroke-width="1.6"/><circle cx="19" cy="19" r="9" fill="none" stroke="#84efff" stroke-width="1.8"/><ellipse cx="19" cy="19" rx="4.5" ry="9" fill="none" stroke="#93f7cc" stroke-width="1.3"/><line x1="10" y1="19" x2="28" y2="19" stroke="#84efff" stroke-width="1.3"/></svg>';
  }

  function edGlobeBadgeSvg() {
    return '<svg viewBox="0 0 68 68" width="68" height="68" xmlns="http://www.w3.org/2000/svg">' +
      '<circle cx="34" cy="34" r="31" fill="rgba(59,224,255,0.15)" stroke="#63e6ff" stroke-width="2"/>' +
      '<circle cx="34" cy="34" r="20" fill="#0d4e6b" stroke="#79f2c0" stroke-width="1.8"/>' +
      '<path d="M22 28 C27 22 36 23 40 28 C44 33 39 43 31 44 C24 44 19 35 22 28 Z" fill="#4ad998"/>' +
      '<ellipse cx="34" cy="34" rx="26" ry="9" fill="none" stroke="#f3cf7a" stroke-width="1.4" transform="rotate(-18 34 34)"/>' +
    '</svg>';
  }

  var EARTH_NOTES = [
    ["OCEANS & RIVERS", "\u0110\u1ecdc s\u00e1ch khoa h\u1ecdc v\u1ec1 \u0111\u1ea1i d\u01b0\u01a1ng &amp; d\u00f2ng s\u00f4ng", "Exploring non-fiction texts on living oceans."],
    ["LIVING FORESTS", "T\u1eadp vi\u1ebft \u0111o\u1ea1n v\u0103n b\u1ea3o v\u1ec7 r\u1eebng xanh", "Writing evidence-based paragraphs on habitats."],
    ["CLEAN SKIES", "Th\u1ea3o lu\u1eadn &amp; \u0111\u1eb7t c\u00e2u h\u1ecfi nh\u01b0 nh\u00e0 khoa h\u1ecdc nh\u00ed", "Debating real-world ideas in Common Core ELA."],
    ["GREEN HANOI", "Y\u00eau c\u00e2y xanh &amp; m\u1eb7t h\u1ed3 H\u00e0 N\u1ed9i quanh con", "Connecting global science to everyday Hanoi life."]
  ];

  packs.push({
    id: "earth_day",
    tier: 3,
    nameEn: "Earth Day \u00b7 Blue Marble",
    nameVi: "Ng\u00e0y Tr\u00e1i \u0110\u1ea5t 22/4",
    secs: 1.38,
    sceneTitle: function (ctx) {
      var peak = !ctx || ctx.phase === "peak";
      if (peak) {
        return ["Earth Day April 22 \u00b7 Young Naturalists\u2019 Observatory", "Ng\u00e0y Tr\u00e1i \u0110\u1ea5t 22/4 \u00b7 Tr\u1ea1m Quan S\u00e1t H\u00e0nh Tinh Xanh"];
      }
      return ["Earth Week Expedition \u00b7 Reading Our Living Planet", "Tu\u1ea7n L\u1ec5 Tr\u00e1i \u0110\u1ea5t \u00b7 \u0110\u1ecdc & Kh\u00e1m Ph\u00e1 Th\u1ebf Gi\u1edbi S\u1ed1ng"];
    },
    pillHtml: function (ctx) {
      var peak = !ctx || ctx.phase === "peak";
      return '<svg viewBox="0 0 18 18"><circle cx="9" cy="9" r="6.8" fill="#18779e" stroke="#63e6ff" stroke-width="1.4"/><path d="M6 7 C8 5 11 6 12 8 C13 10 11 13 8 13 C6 13 5 10 6 7 Z" fill="#6be8a8"/></svg>' +
        '<b>22/4</b> \u00b7 ' + (peak ? "Ng\u00e0y Tr\u00e1i \u0110\u1ea5t" : "Earth Week");
    },
    ambient: function () {
      return {
        stageClass: "hol-stage-earthday",
        tintCss: "radial-gradient(ellipse at 82% 88%, rgba(59,224,255,0.24) 0%, rgba(11,27,58,0) 60%), radial-gradient(ellipse at 16% 16%, rgba(60,214,144,0.18) 0%, rgba(11,27,58,0) 56%)",
        decorHtml: '<svg viewBox="0 0 1920 880" width="1920" height="880" xmlns="http://www.w3.org/2000/svg">' +
          '<path d="M12 96 A92 92 0 0 1 142 14" fill="none" stroke="rgba(99,230,255,0.38)" stroke-width="1.8" stroke-dasharray="6 5"/>' +
          '<path d="M1908 784 A92 92 0 0 1 1778 866" fill="none" stroke="rgba(121,242,192,0.38)" stroke-width="1.8" stroke-dasharray="6 5"/>' +
        '</svg>',
        particleSvg: function (i) {
          if (i % 3 === 0) {
            return '<svg viewBox="0 0 20 20" width="16" height="16"><path d="M10 2 C16 5 17 13 10 18 C3 13 4 5 10 2 Z" fill="#6be8a8" opacity="0.8"/></svg>';
          }
          if (i % 3 === 1) {
            return '<svg viewBox="0 0 18 18" width="14" height="14"><circle cx="9" cy="9" r="5.5" fill="#63e6ff" opacity="0.78"/></svg>';
          }
          return '<svg viewBox="0 0 18 18" width="14" height="14"><path d="M9 1 L11 7 L17 9 L11 11 L9 17 L7 11 L1 9 L7 7 Z" fill="#e6fbff" opacity="0.82"/></svg>';
        },
        motion: "twinkle"
      };
    },
    classBannerHtml: function (ctx, c) {
      var esc = getEsc(ctx);
      var cls = esc((c && c.class_name) ? c.class_name : "HEC");
      var leave = c && c.mode === "leave";
      if (leave) {
        return '<div class="hol-class-ribbon hol-earthday ed-rib rise d2">' +
          '<span class="ed-rib-badge">22/4 \u00b7 Earth Explorers</span>' +
          '<span class="ed-rib-txt">Great thinking today, <b>' + cls + '</b>! Share one idea to protect our planet on the ride home.</span>' +
          '<span class="ed-rib-vi">K\u1ec3 cho ba m\u1eb9 1 \u00fd t\u01b0\u1edfng b\u1ea3o v\u1ec7 Tr\u00e1i \u0110\u1ea5t nh\u00e9!</span>' +
        '</div>';
      }
      return '<div class="hol-class-ribbon hol-earthday ed-rib rise d2">' +
        '<span class="ed-rib-badge">22/4 \u00b7 Blue Marble</span>' +
        '<span class="ed-rib-txt">Earth Day curiosity for <b>' + cls + '</b> \u2014 brave readers ask how our living world works!</span>' +
        '<span class="ed-rib-vi">Ch\u00fac c\u00e1c nh\u00e0 kh\u00e1m ph\u00e1 nh\u00ed m\u1ed9t bu\u1ed5i h\u1ecdc s\u00f4i n\u1ed5i!</span>' +
      '</div>';
    },
    tickerBits: function () {
      return [
        "<b>Earth Day 22/4 \u00b7 Ng\u00e0y Tr\u00e1i \u0110\u1ea5t</b> At HEC, children read real science &amp; literature books, discuss big questions, and present solutions",
        "<b>Ask Your Child Tonight</b> \u201cIf you could protect one river, forest, or animal on Earth, which would you choose \u2014 and why?\u201d"
      ];
    },
    sceneHtml: function (ctx) {
      var esc = getEsc(ctx), fmt = getFmt(ctx), photo = getPhoto(ctx);
      var peak = !ctx || ctx.phase === "peak";
      var days = (ctx && ctx.daysToPeak) ? ctx.daysToPeak : 1;
      var stats = pickStats(ctx);
      var stars = pickStars(ctx, 4);

      var coordsTxt = peak
        ? "ORBITAL OBSERVATORY \u00b7 HANOI 21.0285\u00b0N, 105.8542\u00b0E \u00b7 APRIL 22"
        : ("EARTH EXPEDITION \u00b7 " + days + (days === 1 ? " DAY" : " DAYS") + " TO APRIL 22 \u00b7 HANOI");

      var headHtml = peak
        ? 'One Blue Planet,<br><span class="ed-cyan gold">Many Curious Young Thinkers</span>.'
        : 'Reading Our Living Planet:<br><span class="ed-cyan gold">Young Naturalists</span> in Action.';

      var cardsHtml = "";
      var slotMods = ["", " ed-s1", " ed-s2", " ed-s3 ed-last"];
      for (var i = 0; i < 4; i++) {
        var s = stars[i];
        var note = EARTH_NOTES[i];
        cardsHtml += '<div class="ed-slot' + slotMods[i] + '">' +
          '<div class="ed-card" data-fx="pop sheen" data-at="' + (10 + i * 5) + '">' +
            '<div class="ed-card-top">' +
              '<span class="ed-biome-tag">' + esc(note[0]) + '</span>' +
              '<div class="ed-biome-ico">' + edBiomeIconSvg(i) + '</div>' +
            '</div>' +
            '<div class="ed-explorer">' +
              '<div class="ed-exp-av">' + photo(s, 72) + '</div>' +
              '<div class="ed-exp-info">' +
                '<div class="ed-exp-nm">' + esc(s.name) + '</div>' +
                '<div class="ed-exp-cls">' + esc(s.class_name || "HEC") + '</div>' +
                '<div class="ed-exp-pt">' + esc(starBadgeText(s, fmt)) + '</div>' +
              '</div>' +
            '</div>' +
            '<div>' +
              '<div class="ed-note-vi">' + note[1] + '</div>' +
              '<div class="ed-note-en">' + esc(note[2]) + '</div>' +
            '</div>' +
          '</div>' +
        '</div>';
      }

      return '<div class="hol-earthday hol-ed-stage">' +
        '<div class="ed-planet-bg">' + edOrbitalSvg() + '</div>' +
        '<div class="ed-fg">' +
          '<div class="ed-top">' +
            '<div class="ed-mast">' +
              '<span class="ed-coords rise">' + esc(coordsTxt) + '</span>' +
              '<div class="ed-head" data-fx="words" data-at="5">' + headHtml + '</div>' +
              '<div class="ed-sub-vi rise d2">Theo chu\u1ea9n ELA Hoa K\u1ef3 t\u1ea1i HEC, c\u00e1c con \u0111\u1ecdc s\u00e1ch khoa h\u1ecdc th\u1eadt, \u0111\u1eb7t c\u00e2u h\u1ecfi l\u1edbn v\u00e0 thuy\u1ebft tr\u00ecnh v\u1ec1 th\u1ebf gi\u1edbi quanh m\u00ecnh.</div>' +
              '<div class="ed-sub-en rise d2">US Common Core ELA + STEAM curiosity: reading real non-fiction, reasoning with evidence, and speaking up.</div>' +
            '</div>' +
            '<div class="ed-telemetry" data-fx="slide" data-at="8">' +
              '<div class="ed-tel-hdr">HEC Expedition Readout \u00b7 \u0110\u1ed1ng \u0110a</div>' +
              '<div class="ed-tel-row">' +
                '<div class="ed-tel-cell">' +
                  '<div class="ed-tel-n" data-fx="count" data-at="16">' + esc(fmt(stats.students)) + '</div>' +
                  '<div class="ed-tel-l">Young Explorers</div>' +
                '</div>' +
                '<div class="ed-tel-cell ed-last">' +
                  '<div class="ed-tel-n" data-fx="count" data-at="20">' + esc(fmt(stats.classes)) + '</div>' +
                  '<div class="ed-tel-l">ELA &amp; IELTS Classes</div>' +
                '</div>' +
              '</div>' +
              '<div class="ed-tel-club">Free Saturday Reading Club (14:00\u201316:00) &amp; STEAM Exploration</div>' +
            '</div>' +
          '</div>' +
          '<div class="ed-journal-row">' + cardsHtml + '</div>' +
          '<div class="ed-bottom">' +
            '<div class="ed-inquiry" data-fx="slide sheen" data-at="26">' +
              '<div class="ed-inq-icon" data-fx="bob" data-at="18">' + edGlobeBadgeSvg() + '</div>' +
              '<div class="ed-inq-body">' +
                '<div class="ed-inq-kicker">Ask Your Child Tonight \u00b7 C\u00e2u H\u1ecfi Kh\u00e1m Ph\u00e1 Tr\u00ean \u0110\u01b0\u1eddng V\u1ec1</div>' +
                '<div class="ed-inq-q">\u201cIf you could protect one river, forest, or animal on Earth, which would you choose \u2014 and why?\u201d</div>' +
                '<div class="ed-inq-vi">R\u1ee7 con tr\u1ea3 l\u1eddi b\u1eb1ng ti\u1ebfng Anh v\u00e0 n\u00eau l\u00fd do (\u201cI would protect\u2026 because\u2026\u201d) nh\u01b0 m\u1ed9t nh\u00e0 khoa h\u1ecdc nh\u00ed!</div>' +
              '</div>' +
            '</div>' +
            '<div class="ed-beacon" data-fx="slide" data-at="30">' +
              '<div class="ed-beacon-kicker">Hanoi Beacon \u00b7 Alley 242 L\u00e1ng</div>' +
              '<div class="ed-beacon-vi">T\u01b0 duy l\u1edbn b\u1eaft \u0111\u1ea7u t\u1eeb l\u1edbp h\u1ecdc nh\u1ecf 12 b\u1ea1n.</div>' +
              '<div class="ed-beacon-en">Big planetary questions begin in warm classrooms where every voice is heard.</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
    }
  });

})(typeof window !== "undefined" ? window : this);

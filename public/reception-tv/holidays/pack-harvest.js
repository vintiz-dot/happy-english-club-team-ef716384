/* HEC reception display — Late-Autumn Flagship & Gratitude Holiday Packs (ES5 only).
 * Owns 3 bespoke October/November worlds on window.HEC_HOLIDAY_PACKS:
 *   1. "halloween"       (Tier 1 · Oct 21-31 · Enchanted Midnight Library & Jack-o'-Lantern Theatre)
 *   2. "vn_teachers_day" (Tier 2 · Nov 13-20 · Golden Fountain-Pen & Nguoi Lai Do Honor Roll)
 *   3. "thanksgiving"    (Tier 3 · Nov 21+   · Autumn Harvest Long-Table & Maple Gratitude Ledger)
 * Chromium 38 / LG webOS 3.0 safe: strict ES5, zero media/canvas elements.
 */
(function (w) {
  "use strict";

  var packs = w.HEC_HOLIDAY_PACKS = w.HEC_HOLIDAY_PACKS || [];

  function rawEsc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function esc(ctx, s) {
    return ctx && typeof ctx.esc === "function" ? ctx.esc(s) : rawEsc(s);
  }

  function rawFmt(n) {
    return String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function fmt(ctx, n) {
    return ctx && typeof ctx.fmt === "function" ? ctx.fmt(n) : rawFmt(n);
  }

  function rawInitials(name) {
    var clean = String(name || "?").replace(/\s*\([^)]*\)\s*/g, " ").replace(/^\s+|\s+$/g, "");
    var parts = clean ? clean.split(/\s+/) : ["?"];
    var last = parts[parts.length - 1] || "?";
    return (parts.length > 1 ? parts[0].charAt(0) : "") + last.charAt(0);
  }

  function photo(ctx, person, size) {
    if (ctx && typeof ctx.photo === "function") return ctx.photo(person, size);
    var ini = ctx && typeof ctx.initials === "function"
      ? ctx.initials(person && person.name)
      : rawInitials(person && person.name);
    var px = size + "px";
    return '<div class="ph" style="width:' + px + ";height:" + px + '">' +
      '<div class="ini" style="font-size:' + Math.round(size * 0.36) + 'px">' + esc(ctx, ini) + "</div></div>";
  }

  var FALLBACK_STARS = [
    { name: "Minh Anh", class_name: "Jupiter", points: 980, said: 0, badge: "ELA Reader" },
    { name: "Gia Bảo", class_name: "SKY 1", points: 940, said: 0, badge: "Story Speaker" },
    { name: "Khánh Linh", class_name: "Mars", points: 905, said: 0, badge: "Word Explorer" },
    { name: "Đức Huy", class_name: "Venus", points: 870, said: 0, badge: "Bold Debater" },
    { name: "Thu Hà", class_name: "Neptune", points: 850, said: 0, badge: "Creative Writer" }
  ];

  function starsOf(ctx, count) {
    var raw = (ctx && typeof ctx.starsPick === "function" ? ctx.starsPick(count) : null) || [];
    var out = [];
    var i;
    for (i = 0; i < raw.length && out.length < count; i++) {
      if (raw[i] && raw[i].name) out.push(raw[i]);
    }
    for (i = 0; out.length < count; i++) {
      out.push(FALLBACK_STARS[i % FALLBACK_STARS.length]);
    }
    return out;
  }

  function starMetricText(ctx, st, fallbackLabel) {
    if (st && typeof st.said === "number" && st.said >= 5) {
      return fmt(ctx, st.said) + " spoken";
    }
    if (st && typeof st.points === "number" && st.points > 0) {
      return "\u2605 " + fmt(ctx, st.points) + " pts";
    }
    if (st && st.badge) {
      return String(st.badge);
    }
    return fallbackLabel || "\u2605 Active voice";
  }

  function relationLabel(ctx, rel) {
    if (!rel || rel === "parent") return "Ph\u1ee5 huynh HEC \u00b7 HEC Parent";
    if (rel === "student") return "H\u1ecdc sinh HEC \u00b7 HEC Student";
    return esc(ctx, rel);
  }

  function quoteOf(ctx) {
    var q = ctx && typeof ctx.quotePick === "function" ? ctx.quotePick() : null;
    if (q && q.message) {
      return {
        message: String(q.message),
        name: q.name ? String(q.name) : "Ph\u1ee5 huynh HEC",
        relation: q.relation || "parent",
        rating: typeof q.rating === "number" && q.rating > 0 ? Math.min(5, Math.round(q.rating)) : 5
      };
    }
    return {
      message: "Children read real books, write with clear rubrics, and grow confident speaking English every week.",
      name: "Happy English Club \u00b7 \u0110\u1ed1ng \u0110a",
      relation: "Hanoi ELA Community",
      rating: 5
    };
  }

  function ratingStars(n) {
    var count = typeof n === "number" && n > 0 ? Math.min(5, Math.round(n)) : 5;
    var s = "";
    for (var i = 0; i < 5; i++) s += i < count ? "\u2605" : "\u2606";
    return s;
  }

  function statsOf(ctx) {
    var cs = (ctx && typeof ctx.centreStats === "function" ? ctx.centreStats() : null) || {};
    var fs = (ctx && ctx.feed && ctx.feed.stats) || {};
    return {
      students: cs.students || fs.students || 0,
      classes: cs.classes || fs.classes || 0,
      homework: fs.homework_this_month || 0,
      maxClassSize: fs.max_class_size || 12,
      reviewScore: fs.review_score || "5.0",
      reviewCount: fs.review_count || 47
    };
  }

  function daySeed(ctx) {
    if (ctx && typeof ctx.dayOfSeason === "number" && ctx.dayOfSeason >= 0) {
      return Math.floor(ctx.dayOfSeason);
    }
    var t = (ctx && ctx.today) ? String(ctx.today) : "";
    var m = /(\d{4})-(\d{2})-(\d{2})/.exec(t);
    if (m) return parseInt(m[3], 10) + parseInt(m[2], 10) * 31;
    return 1;
  }

  function modeOf(ctx, c) {
    var m = (c && c.mode) || (ctx && ctx.focusMode) || "arrive";
    return m === "leave" ? "leave" : "arrive";
  }

  function classNameOf(ctx, c) {
    return (c && c.class_name) || (ctx && ctx.focusClass) || "HEC";
  }

  /* ==========================================================================
     WORLD 1: HALLOWEEN (Oct 21-31 · Tier 1 Flagship)
     The Enchanted Midnight Library & Friendly Jack-o'-Lantern Theatre
     ========================================================================== */

  var HALLOWEEN_RIDDLES = [
    {
      q: "I am round and orange, I wear a big friendly smile, and I glow like a warm lantern on October 31st. What am I?",
      vi: "M\u00ecnh tr\u00f2n m\u00e0u cam, c\u01b0\u1eddi th\u1eadt t\u01b0\u01a1i v\u00e0 t\u1ecfa s\u00e1ng \u1ea5m \u00e1p trong \u0111\u00eam l\u1ec5 h\u1ed9i 31/10. \u0110\u1ed1 con m\u00ecnh l\u00e0 g\u00ec?",
      ansEn: "A Jack-o\u2019-Lantern!",
      ansVi: "Qu\u1ea3 b\u00ed ng\u00f4 l\u1ed3ng \u0111\u00e8n Halloween!"
    },
    {
      q: "I have two covers and hundreds of pages. Open me in class and a whole magical world speaks English! What am I?",
      vi: "M\u00ecnh c\u00f3 hai b\u00eca v\u00e0 h\u00e0ng tr\u0103m trang gi\u1ea5y. Khi con m\u1edf ra, c\u1ea3 th\u1ebf gi\u1edbi k\u1ef3 di\u1ec7u c\u1ea5t ti\u1ebfng Anh! M\u00ecnh l\u00e0 g\u00ec?",
      ansEn: "A Storybook!",
      ansVi: "Cu\u1ed1n truy\u1ec7n ti\u1ebfng Anh k\u1ef3 di\u1ec7u!"
    },
    {
      q: "Pip wears me on top of his head tonight \u2014 I am tall, purple, pointed, and decorated with a golden star! What am I?",
      vi: "T\u1ed1i nay Pip \u0111\u1ed9i m\u00ecnh tr\u00ean \u0111\u1ea7u \u2014 m\u00ecnh cao, m\u00e0u t\u00edm, ch\u00f3p nh\u1ecdn v\u00e0 c\u00f3 ng\u00f4i sao v\u00e0ng l\u1ea5p l\u00e1nh! M\u00ecnh l\u00e0 g\u00ec?",
      ansEn: "A Wizard Hat!",
      ansVi: "Chi\u1ebfc m\u0169 ph\u00f9 th\u1ee7y c\u1ee7a Pip!"
    },
    {
      q: "Children knock gently and say these three cheerful words for a Halloween smile \u2014 they rhyme with \u2018pick or sweet\u2019!",
      vi: "Ba t\u1eeb ti\u1ebfng Anh vui nh\u1ed9n c\u00e1c b\u1ea1n nh\u1ecf h\u00e1o h\u1ee9c h\u00f4 vang m\u1ed7i \u0111\u00eam l\u1ec5 h\u1ed9i Halloween l\u00e0 g\u00ec nh\u1ec9?",
      ansEn: "\u201cTrick or Treat!\u201d",
      ansVi: "C\u00e2u ch\u00e0o vui \u0111\u00eam Halloween!"
    },
    {
      q: "I shine high above Hanoi like a giant silver coin while wise owls read bedtime stories. What am I?",
      vi: "M\u00ecnh t\u1ecfa s\u00e1ng tr\u00ean b\u1ea7u tr\u1eddi H\u00e0 N\u1ed9i nh\u01b0 \u0111\u1ed3ng xu b\u1ea1c kh\u1ed5ng l\u1ed3 khi chim c\u00fa \u0111\u1ecdc truy\u1ec7n \u0111\u00eam. M\u00ecnh l\u00e0 g\u00ec?",
      ansEn: "The Full Moon!",
      ansVi: "M\u1eb7t tr\u0103ng r\u1eb1m t\u1ecfa s\u00e1ng!"
    }
  ];

  function hwPillIconSvg() {
    return '<svg class="hw-pill-ico" viewBox="0 0 24 24" width="20" height="20">' +
      '<ellipse cx="12" cy="14" rx="8.5" ry="7" fill="#ff9a2e"/>' +
      '<path d="M10.5 7 C10.5 4.5 12.5 3.5 14 4" stroke="#7ec850" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
      '<circle cx="9.2" cy="12.5" r="1.4" fill="#1b1035"/>' +
      '<circle cx="14.8" cy="12.5" r="1.4" fill="#1b1035"/>' +
      '<path d="M8.6 15.6 Q12 18.4 15.4 15.6" stroke="#1b1035" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +
      "</svg>";
  }

  function hwBannerCrestSvg() {
    return '<svg class="hw-ban-emblem" viewBox="0 0 48 48" width="44" height="44">' +
      '<circle cx="24" cy="24" r="22" fill="#2a1752" stroke="#ffb347" stroke-width="2"/>' +
      '<ellipse cx="24" cy="27" rx="12.5" ry="10" fill="#ff9829"/>' +
      '<ellipse cx="24" cy="27" rx="7.5" ry="10" fill="#ffad42"/>' +
      '<path d="M22.5 17 C22.5 13.5 25 12 27.5 12.5" stroke="#8ad458" stroke-width="2.8" fill="none" stroke-linecap="round"/>' +
      '<circle cx="19.8" cy="25" r="2" fill="#1c0e36"/>' +
      '<circle cx="28.2" cy="25" r="2" fill="#1c0e36"/>' +
      '<path d="M18.8 29.8 Q24 34 29.2 29.8" stroke="#1c0e36" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
      "</svg>";
  }

  function hwDecorSvg() {
    return '<svg viewBox="0 0 1920 880" width="1920" height="880">' +
      '<g opacity="0.34" fill="none">' +
      '<path d="M0 0 Q130 96 290 18" stroke="#c3a6ff" stroke-width="2"/>' +
      '<path d="M1920 0 Q1790 96 1630 18" stroke="#ffb657" stroke-width="2"/>' +
      '<line x1="92" y1="0" x2="92" y2="54" stroke="#ffb657" stroke-width="2"/>' +
      '<rect x="78" y="54" width="28" height="36" rx="7" fill="#ffb657" opacity="0.45"/>' +
      '<line x1="1828" y1="0" x2="1828" y2="54" stroke="#ffb657" stroke-width="2"/>' +
      '<rect x="1814" y="54" width="28" height="36" rx="7" fill="#ffb657" opacity="0.45"/>' +
      '<circle cx="152" cy="36" r="3" fill="#ffe6a8"/>' +
      '<circle cx="1768" cy="36" r="3" fill="#ffe6a8"/>' +
      "</g></svg>";
  }

  function hwParticleSvg(i) {
    var k = i % 3;
    if (k === 0) {
      return '<svg viewBox="0 0 28 28" width="24" height="24">' +
        '<rect x="8" y="8" width="12" height="15" rx="4" fill="#ffa83b" opacity="0.88"/>' +
        '<rect x="10.5" y="11" width="7" height="9" rx="2" fill="#fff0b8"/>' +
        '<path d="M10 8 Q14 3 18 8" stroke="#ffd584" stroke-width="1.8" fill="none"/>' +
        "</svg>";
    }
    if (k === 1) {
      return '<svg viewBox="0 0 28 28" width="22" height="22">' +
        '<path d="M14 2 L16.8 11.2 L26 14 L16.8 16.8 L14 26 L11.2 16.8 L2 14 L11.2 11.2 Z" fill="#ffe39f" opacity="0.9"/>' +
        "</svg>";
    }
    return '<svg viewBox="0 0 28 28" width="22" height="22">' +
      '<path d="M18.5 4.5 A10 10 0 1 0 23.5 18.5 A7.8 7.8 0 1 1 18.5 4.5 Z" fill="#dcd2ff" opacity="0.86"/>' +
      "</svg>";
  }

  function halloweenArchSvg() {
    return '<svg viewBox="0 0 516 672" width="516" height="672">' +
      "<defs>" +
      '<radialGradient id="hw-moon-g" cx="50%" cy="45%" r="55%">' +
      '<stop offset="0%" stop-color="#fffdf4"/>' +
      '<stop offset="68%" stop-color="#e3e8ff"/>' +
      '<stop offset="100%" stop-color="#b8c4f5"/>' +
      "</radialGradient>" +
      '<radialGradient id="hw-halo-g" cx="50%" cy="50%" r="50%">' +
      '<stop offset="0%" stop-color="#ffe7a8" stop-opacity="0.52"/>' +
      '<stop offset="60%" stop-color="#ff9d33" stop-opacity="0.18"/>' +
      '<stop offset="100%" stop-color="#ff9d33" stop-opacity="0"/>' +
      "</radialGradient>" +
      '<linearGradient id="hw-pk-body" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#ffb84d"/>' +
      '<stop offset="55%" stop-color="#f5841f"/>' +
      '<stop offset="100%" stop-color="#c95b0c"/>' +
      "</linearGradient>" +
      "</defs>" +

      /* Gothic library stone arch & moonlit sky */
      '<path d="M22 668 L22 252 C22 112 132 18 258 18 C384 18 494 112 494 252 L494 668 Z" fill="#130b2b" stroke="#856bc2" stroke-width="3" opacity="0.95"/>' +
      '<path d="M40 660 L40 256 C40 128 140 38 258 38 C376 38 476 128 476 256 L476 660 Z" fill="none" stroke="#ffb85c" stroke-width="1.4" opacity="0.45"/>' +

      /* Moon & constellations */
      '<circle cx="258" cy="144" r="118" fill="url(#hw-halo-g)"/>' +
      '<circle cx="258" cy="144" r="72" fill="url(#hw-moon-g)"/>' +
      '<circle cx="234" cy="124" r="10" fill="#cbd3f6" opacity="0.45"/>' +
      '<circle cx="282" cy="162" r="14" fill="#cbd3f6" opacity="0.38"/>' +
      '<circle cx="268" cy="116" r="6" fill="#cbd3f6" opacity="0.42"/>' +
      '<path d="M138 102 L141 110 L149 113 L141 116 L138 124 L135 116 L127 113 L135 110 Z" fill="#ffe7a6"/>' +
      '<path d="M382 96 L384.5 103 L391.5 105.5 L384.5 108 L382 115 L379.5 108 L372.5 105.5 L379.5 103 Z" fill="#ffe7a6"/>' +
      '<circle cx="164" cy="74" r="2.6" fill="#e5ddff"/>' +
      '<circle cx="352" cy="68" r="2.8" fill="#e5ddff"/>' +
      '<circle cx="116" cy="168" r="2.4" fill="#ffe29a"/>' +
      '<circle cx="404" cy="176" r="2.5" fill="#ffe29a"/>' +

      /* Left & right library bookshelves inside the gothic arch */
      '<g opacity="0.88">' +
      '<rect x="44" y="252" width="76" height="260" rx="6" fill="#23133d" stroke="#5b418c" stroke-width="1.5"/>' +
      '<line x1="44" y1="336" x2="120" y2="336" stroke="#7858b0" stroke-width="3"/>' +
      '<line x1="44" y1="422" x2="120" y2="422" stroke="#7858b0" stroke-width="3"/>' +
      '<rect x="52" y="274" width="14" height="59" rx="2" fill="#8b46c7"/>' +
      '<rect x="68" y="282" width="13" height="51" rx="2" fill="#d97228"/>' +
      '<rect x="83" y="270" width="15" height="63" rx="2" fill="#3a8a78"/>' +
      '<rect x="100" y="286" width="12" height="47" rx="2" fill="#cfa044"/>' +
      '<rect x="52" y="356" width="16" height="63" rx="2" fill="#c75436"/>' +
      '<rect x="70" y="364" width="14" height="55" rx="2" fill="#6344b5"/>' +
      '<rect x="86" y="350" width="16" height="69" rx="2" fill="#d99a38"/>' +

      '<rect x="396" y="252" width="76" height="260" rx="6" fill="#23133d" stroke="#5b418c" stroke-width="1.5"/>' +
      '<line x1="396" y1="336" x2="472" y2="336" stroke="#7858b0" stroke-width="3"/>' +
      '<line x1="396" y1="422" x2="472" y2="422" stroke="#7858b0" stroke-width="3"/>' +
      '<rect x="404" y="276" width="14" height="57" rx="2" fill="#d48c32"/>' +
      '<rect x="420" y="268" width="16" height="65" rx="2" fill="#6e3fb8"/>' +
      '<rect x="438" y="282" width="13" height="51" rx="2" fill="#3e8c76"/>' +
      '<rect x="453" y="274" width="12" height="59" rx="2" fill="#cc5a2e"/>' +
      '<rect x="406" y="354" width="15" height="65" rx="2" fill="#497ea8"/>' +
      '<rect x="423" y="362" width="15" height="57" rx="2" fill="#8b46c7"/>' +
      '<rect x="440" y="348" width="18" height="71" rx="2" fill="#e0882d"/>' +
      "</g>" +

      /* Two hanging brass candle-lanterns */
      '<g>' +
      '<line x1="96" y1="92" x2="96" y2="178" stroke="#e4b869" stroke-width="2.2"/>' +
      '<circle cx="96" cy="204" r="46" fill="url(#hw-halo-g)"/>' +
      '<polygon points="82,178 110,178 116,190 76,190" fill="#d8a24a"/>' +
      '<rect x="80" y="190" width="32" height="36" rx="6" fill="#2b1747" stroke="#f0be67" stroke-width="2.2"/>' +
      '<rect x="91" y="204" width="10" height="18" rx="2" fill="#fff4d2"/>' +
      '<path d="M96 193 C92 198 92 203 96 205 C100 203 100 198 96 193 Z" fill="#ffb638"/>' +

      '<line x1="420" y1="92" x2="420" y2="178" stroke="#e4b869" stroke-width="2.2"/>' +
      '<circle cx="420" cy="204" r="46" fill="url(#hw-halo-g)"/>' +
      '<polygon points="406,178 434,178 440,190 400,190" fill="#d8a24a"/>' +
      '<rect x="404" y="190" width="32" height="36" rx="6" fill="#2b1747" stroke="#f0be67" stroke-width="2.2"/>' +
      '<rect x="415" y="204" width="10" height="18" rx="2" fill="#fff4d2"/>' +
      '<path d="M420 193 C416 198 416 203 420 205 C424 203 424 198 420 193 Z" fill="#ffb638"/>' +
      "</g>" +

      /* Stacked enchanted ELA spellbooks pedestal (underneath Wizard-Pip) */
      '<ellipse cx="258" cy="602" rx="212" ry="32" fill="#ff9e32" opacity="0.18"/>' +
      '<g>' +
      /* Bottom spellbook 1 */
      '<rect x="116" y="556" width="284" height="40" rx="10" fill="#4f2268" stroke="#eab560" stroke-width="2.4"/>' +
      '<rect x="128" y="563" width="260" height="8" rx="3" fill="#f7ebd2" opacity="0.88"/>' +
      '<rect x="188" y="575" width="140" height="14" rx="4" fill="#36144a" stroke="#eab560" stroke-width="1"/>' +
      /* Middle spellbook 2 */
      '<rect x="132" y="514" width="252" height="42" rx="10" fill="#8c3222" stroke="#f2c06b" stroke-width="2.4"/>' +
      '<rect x="146" y="521" width="224" height="8" rx="3" fill="#faeed7" opacity="0.9"/>' +
      '<path d="M332 522 L332 552 L342 545 L352 552 L352 522 Z" fill="#ffb845"/>' +
      /* Top spellbook 3 */
      '<rect x="152" y="472" width="212" height="42" rx="10" fill="#235c54" stroke="#f4c775" stroke-width="2.4"/>' +
      '<rect x="166" y="479" width="184" height="8" rx="3" fill="#fbf0da" opacity="0.92"/>' +
      '<circle cx="258" cy="498" r="7" fill="#ffd27a"/>' +
      "</g>" +

      /* Friendly smiling carved Jack-o'-Lantern left */
      '<g transform="translate(88,554)">' +
      '<path d="M44 8 C44 -4 53 -9 60 -6" stroke="#7bc74d" stroke-width="5" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="46" cy="46" rx="46" ry="38" fill="url(#hw-pk-body)" stroke="#5c2404" stroke-width="2"/>' +
      '<ellipse cx="46" cy="46" rx="28" ry="38" fill="none" stroke="#d96712" stroke-width="2"/>' +
      '<polygon points="28,36 36,24 42,36" fill="#fff3b0"/>' +
      '<polygon points="50,36 58,24 64,36" fill="#fff3b0"/>' +
      '<path d="M24 50 Q46 68 68 50 Q58 62 46 62 Q34 62 24 50 Z" fill="#fff3b0"/>' +
      "</g>" +

      /* Friendly smiling baby pumpkin right */
      '<g transform="translate(348,566)">' +
      '<path d="M36 8 C37 -2 44 -6 50 -3" stroke="#7bc74d" stroke-width="4.5" fill="none" stroke-linecap="round"/>' +
      '<ellipse cx="38" cy="38" rx="38" ry="31" fill="url(#hw-pk-body)" stroke="#5c2404" stroke-width="2"/>' +
      '<circle cx="25" cy="31" r="5.2" fill="#fff4b8"/>' +
      '<circle cx="51" cy="31" r="5.2" fill="#fff4b8"/>' +
      '<path d="M23 44 Q38 56 53 44" stroke="#fff4b8" stroke-width="4" fill="none" stroke-linecap="round"/>' +
      "</g>" +
      "</svg>";
  }

  function wizardPipSvg() {
    /* HEC's red-whiskered bulbul Pip wearing an amethyst & gold wizard hat + star wand */
    return '<svg viewBox="0 0 240 262" width="240" height="262">' +
      /* Golden aura behind Pip */
      '<circle cx="120" cy="146" r="92" fill="#ffb84d" opacity="0.16"/>' +

      /* Little gold legs & claws perched on the top spellbook */
      '<path d="M98 232 L98 248 M88 248 Q98 242 108 248" stroke="#e9bc52" stroke-width="5.5" fill="none" stroke-linecap="round"/>' +
      '<path d="M142 232 L142 248 M132 248 Q142 242 152 248" stroke="#e9bc52" stroke-width="5.5" fill="none" stroke-linecap="round"/>' +

      /* Plump cream body & brown wings */
      '<ellipse cx="120" cy="192" rx="54" ry="48" fill="#fffdf6" stroke="#131d35" stroke-width="4.5"/>' +
      '<path d="M72 168 C50 182 50 218 72 232 C84 222 86 192 78 170 Z" fill="#8a5a38" stroke="#131d35" stroke-width="4"/>' +
      '<path d="M166 172 C188 156 204 140 212 130 C220 134 218 154 202 174 C188 190 176 200 164 202 Z" fill="#8a5a38" stroke="#131d35" stroke-width="4"/>' +

      /* Star wand held by Pip's right wing */
      '<line x1="196" y1="146" x2="226" y2="96" stroke="#f0c068" stroke-width="4.5" stroke-linecap="round"/>' +
      '<path d="M226 82 L229.5 91 L239 92 L231.5 98 L234 107 L226 102 L218 107 L220.5 98 L213 92 L222.5 91 Z" fill="#ffe494" stroke="#ff9c2a" stroke-width="1.5"/>' +

      /* Pip's green scarf with gold star */
      '<path d="M74 154 C96 176 144 176 166 154 C170 164 166 174 156 180 C134 194 106 194 84 180 C74 174 70 164 74 154 Z" fill="#8bc63f" stroke="#131d35" stroke-width="4"/>' +
      '<path d="M138 176 L154 202 L140 203 L136 214 L126 182 Z" fill="#8bc63f" stroke="#131d35" stroke-width="3.8" stroke-linejoin="round"/>' +
      '<circle cx="136" cy="172" r="6" fill="#e9bc52" stroke="#131d35" stroke-width="2"/>' +

      /* Pip's round head, dark cap, rosy coral whiskers, sparkling eyes & golden beak */
      '<circle cx="120" cy="116" r="56" fill="#fffdf6" stroke="#131d35" stroke-width="4.5"/>' +
      '<path d="M66 102 C78 66 162 66 174 102 Q120 66 66 102 Z" fill="#131d35"/>' +
      '<ellipse cx="82" cy="138" rx="13" ry="9" fill="#f0604f"/>' +
      '<ellipse cx="158" cy="138" rx="13" ry="9" fill="#f0604f"/>' +
      '<ellipse cx="98" cy="118" rx="10" ry="12.5" fill="#131d35"/>' +
      '<circle cx="95" cy="113" r="4" fill="#ffffff"/>' +
      '<ellipse cx="142" cy="118" rx="10" ry="12.5" fill="#131d35"/>' +
      '<circle cx="139" cy="113" r="4" fill="#ffffff"/>' +
      '<path d="M110 132 Q120 152 130 132 Z" fill="#b8352f" stroke="#131d35" stroke-width="3"/>' +
      '<path d="M107 129 Q120 120 133 129 Q126 136 120 137 Q114 136 107 129 Z" fill="#e9bc52" stroke="#131d35" stroke-width="3"/>' +

      /* Whimsical crooked amethyst Wizard Hat with pumpkin-gold ribbon & buckle */
      '<g transform="rotate(-6 120 72)">' +
      '<ellipse cx="120" cy="76" rx="76" ry="16" fill="#3c1d7a" stroke="#131d35" stroke-width="4"/>' +
      '<path d="M68 73 C78 38 102 12 148 4 C136 22 142 44 172 73 Z" fill="#5b2fb3" stroke="#131d35" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M72 62 Q120 74 168 62 L172 73 Q120 85 68 73 Z" fill="#ff9c2e" stroke="#131d35" stroke-width="3"/>' +
      '<rect x="111" y="59" width="18" height="16" rx="3" fill="#ffe08c" stroke="#131d35" stroke-width="2.5"/>' +
      '<rect x="116" y="63" width="8" height="8" rx="1" fill="#5b2fb3"/>' +
      '<circle cx="152" cy="8" r="6.5" fill="#ffe394" stroke="#131d35" stroke-width="2"/>' +
      "</g>" +
      "</svg>";
  }

  var WAND_TITLES = [
    "Spell I \u00b7 Story Voice",
    "Spell II \u00b7 Bold Word",
    "Spell III \u00b7 Book Hero",
    "Spell IV \u00b7 Bright Spark",
    "Spell V \u00b7 Magic Line"
  ];

  packs.push({
    id: "halloween",
    tier: 1,
    nameEn: "Halloween Enchanted Library",
    nameVi: "L\u1ec5 h\u1ed9i H\u00f3a trang Halloween 31/10",
    secs: 1.45,

    sceneTitle: function (ctx) {
      var isPeak = ctx && ctx.phase === "peak";
      if (isPeak) {
        return ["Enchanted Library \u00b7 Happy Halloween", "L\u1ec5 H\u1ed9i H\u00f3a Trang Halloween 31/10"];
      }
      return ["Enchanted Library \u00b7 Oct 31", "Th\u01b0 Vi\u1ec7n Ph\u00e9p Thu\u1eadt Halloween"];
    },

    pillHtml: function (ctx) {
      var isPeak = ctx && ctx.phase === "peak";
      var days = ctx && typeof ctx.daysToPeak === "number" ? ctx.daysToPeak : 0;
      var tail = isPeak ? "Happy 31/10!" : (days > 0 ? "C\u00f2n " + days + " ng\u00e0y" : "31/10");
      return '<span class="hol-halloween hol-hw-pill">' +
        hwPillIconSvg() +
        "<b>Halloween</b> \u00b7 " + esc(ctx, tail) +
        "</span>";
    },

    ambient: function () {
      return {
        stageClass: "hol-stage-halloween",
        tintCss: "radial-gradient(ellipse at 16% 14%, rgba(146, 92, 236, 0.24) 0%, rgba(11, 27, 58, 0) 56%), " +
                 "radial-gradient(ellipse at 86% 86%, rgba(255, 152, 42, 0.20) 0%, rgba(11, 27, 58, 0) 54%)",
        decorHtml: hwDecorSvg(),
        particleSvg: hwParticleSvg,
        motion: "lantern-rise"
      };
    },

    classBannerHtml: function (ctx, c) {
      var mode = modeOf(ctx, c);
      var cn = esc(ctx, classNameOf(ctx, c));
      var isPeak = ctx && ctx.phase === "peak";
      if (mode === "leave") {
        return '<div class="hol-class-ribbon hol-halloween hol-hw-banner">' +
          '<div class="hw-ban-left">' + hwBannerCrestSvg() +
          '<div class="hw-ban-copy">' +
          '<div class="hw-ban-en">Magical lesson, Class <span class="hw-cn">' + cn + "</span>! Share tonight\u2019s English Halloween riddle on the ride home.</div>" +
          '<div class="hw-ban-vi">L\u1edbp ' + cn + " tan h\u1ecdc th\u1eadt xu\u1ea5t s\u1eafc \u2014 tr\u00ean \u0111\u01b0\u1eddng v\u1ec1 con \u0111\u1ed1 ba m\u1eb9 c\u00e2u \u0111\u1ed1 ti\u1ebfng Anh Halloween nh\u00e9!</div>" +
          "</div></div>" +
          '<div class="hw-ban-tag">' + (isPeak ? "Happy Halloween" : "Word Treat") + "</div>" +
          "</div>";
      }
      return '<div class="hol-class-ribbon hol-halloween hol-hw-banner">' +
        '<div class="hw-ban-left">' + hwBannerCrestSvg() +
        '<div class="hw-ban-copy">' +
        '<div class="hw-ban-en">Step into the Enchanted Library, Class <span class="hw-cn">' + cn + "</span>! Every brave English sentence is pure magic.</div>" +
        '<div class="hw-ban-vi">Ch\u00e0o m\u1eebng l\u1edbp ' + cn + " b\u01b0\u1edbc v\u00e0o m\u00f9a L\u1ec5 h\u1ed9i Halloween \u1ea5m \u00e1p v\u00e0 \u0111\u1ea7y \u1eafp truy\u1ec7n k\u1ec3 t\u1ea1i HEC!</div>" +
        "</div></div>" +
        '<div class="hw-ban-tag">' + (isPeak ? "Oct 31 Magic" : "Oct 21\u201331") + "</div>" +
        "</div>";
    },

    tickerBits: function (ctx) {
      var stars = starsOf(ctx, 2);
      var isPeak = ctx && ctx.phase === "peak";
      return [
        "<b>" + (isPeak ? "Happy Halloween 31/10:" : "Th\u01b0 vi\u1ec7n Ph\u00e9p thu\u1eadt Halloween:") + "</b> C\u00f9ng Pip v\u00e0 c\u00e1c con kh\u00e1m ph\u00e1 nh\u1eefng trang truy\u1ec7n ELA k\u1ef3 th\u00fa",
        "<b>Spellcasters of the Week:</b> Ch\u00fac m\u1eebng " + esc(ctx, stars[0].name) + " (" + esc(ctx, stars[0].class_name || "HEC") + ") &amp; " + esc(ctx, stars[1].name),
        "<b>\u0110\u1ed1 vui Halloween c\u00f9ng ba m\u1eb9:</b> C\u00f9ng \u0111o\u00e1n t\u1eeb v\u1ef1ng ti\u1ebfng Anh tr\u00ean m\u00e0n h\u00ecnh tr\u01b0\u1edbc gi\u1edd v\u00e0o l\u1edbp!"
      ];
    },

    sceneHtml: function (ctx) {
      var isPeak = ctx && ctx.phase === "peak";
      var days = ctx && typeof ctx.daysToPeak === "number" && ctx.daysToPeak > 0 ? ctx.daysToPeak : 0;
      var casters = starsOf(ctx, 5);
      var rIdx = daySeed(ctx) % HALLOWEEN_RIDDLES.length;
      var riddle = HALLOWEEN_RIDDLES[rIdx];

      var alcovesHtml = "";
      for (var i = 0; i < casters.length; i++) {
        var st = casters[i];
        alcovesHtml += '<div class="hw-alcove' + (i === casters.length - 1 ? " last" : "") + '" data-fx="pop sheen" data-at="' + (8 + i * 4) + '">' +
          '<div class="hw-alc-wand">' + esc(ctx, WAND_TITLES[i % WAND_TITLES.length]) + "</div>" +
          '<div class="hw-alc-avatar">' + photo(ctx, st, 82) + "</div>" +
          '<div class="hw-alc-name">' + esc(ctx, st.name) + "</div>" +
          '<div class="hw-alc-cls">' + esc(ctx, st.class_name || "ELA Class") + "</div>" +
          '<div class="hw-alc-pts">' + esc(ctx, starMetricText(ctx, st, "\u2605 Spellcaster")) + "</div>" +
          "</div>";
      }

      var headlineHtml = isPeak
        ? 'Happy <span class="gold">Halloween</span> at the Library!'
        : 'Where Every Story Casts a <span class="gold">Spell</span>';
      var subVi = isPeak
        ? "Ch\u00fac c\u00e1c con v\u00e0 gia \u0111\u00ecnh \u0111\u00eam L\u1ec5 h\u1ed9i H\u00f3a trang 31/10 vui t\u01b0\u01a1i, \u1ea5m \u00e1p v\u00e0 r\u1ed9n r\u00e0ng ti\u1ebfng Anh!"
        : "Th\u01b0 vi\u1ec7n Ph\u00e9p thu\u1eadt HEC \u2014 n\u01a1i m\u1ed7i trang s\u00e1ch v\u00e0 c\u00e2u n\u00f3i ti\u1ebfng Anh c\u1ee7a con l\u00e0 m\u1ed9t ph\u00e9p m\u00e0u!";

      var footBadge = isPeak
        ? '<div class="hw-fl-badge">31/10</div>'
        : '<div class="hw-fl-badge" data-fx="countup" data-at="14">' + (days > 0 ? days : 1) + "d</div>";

      var footEn = isPeak
        ? "Happy Halloween Night \u00b7 Storybook Magic for Ages 4\u201315"
        : (days > 0 ? (days + (days === 1 ? " sleep" : " sleeps") + " until Halloween Night!") : "Halloween Storybook Celebration!");
      var footVi = isPeak
        ? "\u0110\u00eam h\u1ed9i b\u00ed ng\u00f4 th\u00e2n thi\u1ec7n \u00b7 Vui h\u1ecdc ti\u1ebfng Anh c\u00f9ng Pip"
        : (days > 0 ? ("C\u00f2n " + days + " \u0111\u00eam n\u1eefa t\u1edbi L\u1ec5 h\u1ed9i H\u00f3a trang 31/10") : "S\u1eb5n s\u00e0ng \u0111\u00f3n \u0111\u00eam h\u1ed9i Halloween 31/10!");

      return '<div class="hol-halloween">' +
        '<div class="hw-theatre">' +
          /* Left Wing: Gothic Library Window + Wizard-Pip on Stacked ELA Spellbooks */
          '<div class="hw-arch-wing" data-fx="slide" data-at="2">' +
            '<div class="hw-arch-art">' + halloweenArchSvg() + "</div>" +
            '<div class="hw-pip-float" data-fx="bob" data-at="10">' + wizardPipSvg() + "</div>" +
            '<div class="hw-footlight rise d2">' +
              footBadge +
              '<div class="hw-fl-text">' +
                '<div class="hw-fl-en">' + esc(ctx, footEn) + "</div>" +
                '<div class="hw-fl-vi">' + esc(ctx, footVi) + "</div>" +
              "</div>" +
            "</div>" +
          "</div>" +

          /* Right Wing: Header + 5 Spellcaster Alcoves + Family Riddle Theatre */
          '<div class="hw-right-wing">' +
            '<div class="hw-head-box rise">' +
              '<div class="hw-head-main">' +
                '<div class="hw-eyebrow">Enchanted Midnight Library \u00b7 Th\u01b0 Vi\u1ec7n Ph\u00e9p Thu\u1eadt HEC</div>' +
                '<div class="hw-title" data-fx="words" data-at="4">' + headlineHtml + "</div>" +
                '<div class="hw-sub-vi">' + esc(ctx, subVi) + "</div>" +
              "</div>" +
              '<div class="hw-moon-chip" data-fx="pop" data-at="10">' +
                '<div class="hw-mc-top">' + (isPeak ? "Festival Night" : "October Magic") + "</div>" +
                '<div class="hw-mc-val">' + (isPeak ? "Trick or Treat!" : "Oct 21 \u2013 31") + "</div>" +
                '<div class="hw-mc-bot">Friendly ELA Story World</div>' +
              "</div>" +
            "</div>" +

            '<div class="hw-casters-wrap">' +
              '<div class="hw-shelf-hdr rise d1">' +
                '<div class="hw-sh-t">\u2726 Spellcasters of the Week \u00b7 Brave English Voices</div>' +
                '<div class="hw-sh-vi">Nh\u1eefng ph\u00f9 th\u1ee7y ng\u00f4n ng\u1eef t\u1ecfa s\u00e1ng tu\u1ea7n n\u00e0y t\u1ea1i HEC</div>' +
              "</div>" +
              '<div class="hw-alcoves">' + alcovesHtml + "</div>" +
            "</div>" +

            '<div class="hw-riddle-stage">' +
              '<div class="hw-riddle-scroll" data-fx="slide" data-at="16">' +
                '<div class="hw-rd-top">' +
                  '<div class="hw-rd-kicker">Waiting-Room Word Treat \u00b7 \u0110\u1ed1 Vui C\u00f9ng Ba M\u1eb9</div>' +
                  '<div class="hw-rd-num">Riddle #' + (rIdx + 1) + "</div>" +
                "</div>" +
                '<div>' +
                  '<div class="hw-rd-q">\u201c' + esc(ctx, riddle.q) + "\u201d</div>" +
                  '<div class="hw-rd-vi">' + esc(ctx, riddle.vi) + "</div>" +
                "</div>" +
                '<div class="hw-rd-foot">Read the clue together, then check Pip\u2019s glowing pumpkin seal \u2192</div>' +
              "</div>" +

              '<div class="hw-answer-seal" data-fx="pop sheen" data-at="22">' +
                '<div class="hw-as-lbl">Pip\u2019s Golden Pumpkin Answer</div>' +
                '<div class="hw-as-word" data-fx="nudge" data-at="26">' + esc(ctx, riddle.ansEn) + "</div>" +
                '<div class="hw-as-vi">' + esc(ctx, riddle.ansVi) + "</div>" +
                '<div class="hw-as-try">Say the English answer out loud to Mom or Dad for a high-five!<br>Con \u0111\u1ecdc to \u0111\u00e1p \u00e1n ti\u1ebfng Anh cho ba m\u1eb9 nghe nh\u00e9!</div>' +
              "</div>" +
            "</div>" +
          "</div>" +
        "</div>" +
      "</div>";
    }
  });


  /* ==========================================================================
     WORLD 2: VIETNAMESE TEACHERS' DAY 20/11 (Nov 13-20 · Tier 2 Sacred Tribute)
     Golden Fountain-Pen & Nguoi Lai Do Tri Thuc (Honor Roll of Mentorship)
     ========================================================================== */

  function tdPillIconSvg() {
    return '<svg class="td-pill-ico" viewBox="0 0 24 24" width="20" height="20">' +
      '<path d="M12 2 L17.5 11 L15 19 L9 19 L6.5 11 Z" fill="#f3ca74"/>' +
      '<line x1="12" y1="2" x2="12" y2="12" stroke="#471222" stroke-width="1.6"/>' +
      '<circle cx="12" cy="12.5" r="1.8" fill="#471222"/>' +
      '<rect x="8.5" y="19" width="7" height="2.6" rx="1" fill="#d99b38"/>' +
      "</svg>";
  }

  function tdBannerCrestSvg() {
    return '<svg class="td-ban-emblem" viewBox="0 0 48 48" width="44" height="44">' +
      '<circle cx="24" cy="24" r="22" fill="#4e1324" stroke="#eab95c" stroke-width="2"/>' +
      '<path d="M24 9 L32 22 L28.5 34 L19.5 34 L16 22 Z" fill="#f4cb76"/>' +
      '<line x1="24" y1="9" x2="24" y2="23" stroke="#4e1324" stroke-width="2"/>' +
      '<circle cx="24" cy="24" r="2.5" fill="#4e1324"/>' +
      '<rect x="18" y="34.5" width="12" height="4" rx="1.5" fill="#d69c3c"/>' +
      "</svg>";
  }

  function tdDecorSvg() {
    return '<svg viewBox="0 0 1920 880" width="1920" height="880">' +
      '<g opacity="0.30" fill="none" stroke="#eab95c">' +
      '<path d="M18 64 L18 18 L96 18" stroke-width="2.5"/>' +
      '<path d="M1902 64 L1902 18 L1824 18" stroke-width="2.5"/>' +
      '<path d="M18 816 L18 862 L96 862" stroke-width="2.5"/>' +
      '<path d="M1902 816 L1902 862 L1824 862" stroke-width="2.5"/>' +
      "</g></svg>";
  }

  function tdParticleSvg(i) {
    var k = i % 3;
    if (k === 0) {
      /* Golden origami paper boat (Con do tri thuc) */
      return '<svg viewBox="0 0 28 28" width="24" height="24">' +
        '<polygon points="3,17 25,17 20,23 8,23" fill="#eab95c" opacity="0.88"/>' +
        '<polygon points="14,6 19,17 9,17" fill="#fff1cc" opacity="0.92"/>' +
        "</svg>";
    }
    if (k === 1) {
      /* Golden laurel leaf */
      return '<svg viewBox="0 0 28 28" width="22" height="22">' +
        '<path d="M6 22 C8 11 15 6 23 5 C22 14 16 20 6 22 Z" fill="#f3cb78" opacity="0.85"/>' +
        "</svg>";
    }
    return '<svg viewBox="0 0 28 28" width="20" height="20">' +
      '<path d="M14 3 L16.4 11.6 L25 14 L16.4 16.4 L14 25 L11.6 16.4 L3 14 L11.6 11.6 Z" fill="#fbe3a8" opacity="0.88"/>' +
      "</svg>";
  }

  function teachersRiverSvg() {
    return '<svg viewBox="0 0 668 356" width="668" height="356">' +
      "<defs>" +
      '<linearGradient id="td-nib-gold" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0%" stop-color="#ffe7a8"/>' +
      '<stop offset="48%" stop-color="#dfa844"/>' +
      '<stop offset="100%" stop-color="#9e6716"/>' +
      "</linearGradient>" +
      '<linearGradient id="td-river-gold" x1="0" y1="0" x2="1" y2="0">' +
      '<stop offset="0%" stop-color="#c98826"/>' +
      '<stop offset="50%" stop-color="#f5ce74"/>' +
      '<stop offset="100%" stop-color="#b8771c"/>' +
      "</linearGradient>" +
      "</defs>" +

      /* Ornamental vellum inner frame & subtle manuscript lines */
      '<rect x="10" y="10" width="648" height="336" rx="16" fill="none" stroke="#c9953c" stroke-width="1.5" opacity="0.55"/>' +
      '<line x1="48" y1="74" x2="620" y2="74" stroke="#d8c098" stroke-width="1" opacity="0.6"/>' +
      '<line x1="48" y1="114" x2="620" y2="114" stroke="#d8c098" stroke-width="1" opacity="0.6"/>' +
      '<line x1="48" y1="154" x2="620" y2="154" stroke="#d8c098" stroke-width="1" opacity="0.6"/>' +
      '<line x1="48" y1="194" x2="620" y2="194" stroke="#d8c098" stroke-width="1" opacity="0.6"/>' +

      /* Crimson & gold 20/11 wax seal top-right */
      '<g transform="translate(580,58)">' +
      '<circle cx="0" cy="0" r="32" fill="#6b172c" stroke="#dca543" stroke-width="2.5"/>' +
      '<circle cx="0" cy="0" r="25" fill="none" stroke="#f5d48a" stroke-width="1" stroke-dasharray="3,2"/>' +
      '<text x="0" y="-2" text-anchor="middle" font-family="Georgia, serif" font-size="14" font-weight="bold" fill="#fbe2a4">20/11</text>' +
      '<text x="0" y="13" text-anchor="middle" font-family="Arial, sans-serif" font-size="8.5" font-weight="bold" fill="#f2cfa0">TRI \u00c2N</text>' +
      "</g>" +

      /* Open illuminated Book of Knowledge at lower-left */
      '<g transform="translate(42,226)">' +
      '<path d="M12 78 Q88 58 158 76 Q228 58 304 78 L304 94 Q228 76 158 92 Q88 76 12 94 Z" fill="#5e1629"/>' +
      '<path d="M18 72 Q88 50 158 70 L158 24 Q88 6 18 26 Z" fill="#fffaf0" stroke="#b98732" stroke-width="2"/>' +
      '<path d="M158 70 Q228 50 298 72 L298 26 Q228 6 158 24 Z" fill="#fff6e4" stroke="#b98732" stroke-width="2"/>' +
      '<line x1="40" y1="36" x2="136" y2="30" stroke="#c8a878" stroke-width="2"/>' +
      '<line x1="40" y1="50" x2="132" y2="44" stroke="#c8a878" stroke-width="2"/>' +
      '<line x1="180" y1="30" x2="276" y2="36" stroke="#c8a878" stroke-width="2"/>' +
      '<line x1="184" y1="44" x2="276" y2="50" stroke="#c8a878" stroke-width="2"/>' +
      "</g>" +

      /* Sculpted Golden Fountain-Pen Nib rising from the manuscript */
      '<g transform="translate(152,26) rotate(-18 48 140)">' +
      '<rect x="30" y="0" width="36" height="44" rx="5" fill="#531325" stroke="#d59d3e" stroke-width="2"/>' +
      '<rect x="26" y="42" width="44" height="14" rx="3" fill="url(#td-nib-gold)" stroke="#7a4c0d" stroke-width="1.5"/>' +
      '<path d="M28 56 L68 56 L82 126 L48 198 L14 126 Z" fill="url(#td-nib-gold)" stroke="#7a4c0d" stroke-width="2" stroke-linejoin="round"/>' +
      '<line x1="48" y1="122" x2="48" y2="196" stroke="#531325" stroke-width="2.6"/>' +
      '<circle cx="48" cy="118" r="7.5" fill="#531325" stroke="#fff0c2" stroke-width="1.5"/>' +
      '<path d="M32 78 Q48 90 64 78" fill="none" stroke="#7a4c0d" stroke-width="1.6"/>' +
      "</g>" +

      /* Flowing River of Gold Ink (Dong Song Tri Thuc) across the canvas */
      '<path d="M164 218 C236 248 286 196 364 212 C446 228 512 288 632 252 L632 292 C506 332 434 268 354 250 C278 234 228 272 158 232 Z" fill="url(#td-river-gold)" opacity="0.92"/>' +
      '<path d="M188 230 C256 254 304 212 378 228 C452 244 516 296 618 268" fill="none" stroke="#fff8df" stroke-width="2.5" opacity="0.8"/>' +

      /* Origami Paper Boat (Con Do Tri Thuc) sailing on the golden river */
      '<g transform="translate(352,132)">' +
      '<ellipse cx="86" cy="96" rx="76" ry="12" fill="#b6781b" opacity="0.34"/>' +
      '<polygon points="10,66 164,66 132,96 42,96" fill="#fffdf7" stroke="#8f5c14" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<polygon points="87,6 126,66 48,66" fill="#fff7e2" stroke="#8f5c14" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<polygon points="87,6 126,66 87,66" fill="#f2dec0" stroke="#8f5c14" stroke-width="1.8" stroke-linejoin="round"/>' +
      '<polygon points="10,66 87,44 87,66" fill="#f6ead2" stroke="#8f5c14" stroke-width="1.8"/>' +
      '<polygon points="164,66 87,44 87,66" fill="#ebd3a9" stroke="#8f5c14" stroke-width="1.8"/>' +
      "</g>" +

      /* Smaller companion student paper boat following behind */
      '<g transform="translate(248,180) scale(0.52)">' +
      '<polygon points="10,66 164,66 132,96 42,96" fill="#fffdf7" stroke="#8f5c14" stroke-width="3"/>' +
      '<polygon points="87,8 126,66 48,66" fill="#fff4d6" stroke="#8f5c14" stroke-width="3"/>' +
      "</g>" +

      /* Blooming golden lotus & English ELA pillars rising like lanterns */
      '<g font-family="Georgia, serif" font-weight="bold" font-size="14" fill="#5b1528">' +
      '<rect x="252" y="42" width="68" height="26" rx="13" fill="#fff9eb" stroke="#cf993a" stroke-width="1.6"/>' +
      '<text x="286" y="60" text-anchor="middle">Read</text>' +
      '<rect x="334" y="28" width="74" height="26" rx="13" fill="#fff9eb" stroke="#cf993a" stroke-width="1.6"/>' +
      '<text x="371" y="46" text-anchor="middle">Think</text>' +
      '<rect x="422" y="42" width="78" height="26" rx="13" fill="#fff9eb" stroke="#cf993a" stroke-width="1.6"/>' +
      '<text x="461" y="60" text-anchor="middle">Speak</text>' +
      '<rect x="498" y="80" width="72" height="26" rx="13" fill="#fff9eb" stroke="#cf993a" stroke-width="1.6"/>' +
      '<text x="534" y="98" text-anchor="middle">Write</text>' +
      "</g>" +

      /* Caption engraved in calligraphy along bottom of vellum */
      '<text x="334" y="332" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-size="17" fill="#5e172a">' +
      "Ng\u01b0\u1eddi L\u00e1i \u0110\u00f2 Tri Th\u1ee9c \u00b7 Guiding Every Young Voice Across the River of Language" +
      "</text>" +
      "</svg>";
  }

  packs.push({
    id: "vn_teachers_day",
    tier: 2,
    nameEn: "Vietnamese Teachers' Day 20/11",
    nameVi: "Ng\u00e0y Nh\u00e0 gi\u00e1o Vi\u1ec7t Nam 20/11",
    secs: 1.45,

    sceneTitle: function (ctx) {
      var isPeak = ctx && ctx.phase === "peak";
      if (isPeak) {
        return ["Mentors\u2019 Tribute \u00b7 Teachers\u2019 Day", "Ng\u00e0y Nh\u00e0 Gi\u00e1o Vi\u1ec7t Nam 20/11"];
      }
      return ["Honor Roll \u00b7 Teachers\u2019 Week 20/11", "Tri \u00c2n Th\u1ea7y C\u00f4 \u00b7 M\u00f9a L\u1ec5 20/11"];
    },

    pillHtml: function (ctx) {
      var isPeak = ctx && ctx.phase === "peak";
      return '<span class="hol-teachers2011 hol-td-pill">' +
        tdPillIconSvg() +
        "<b>Nh\u00e0 gi\u00e1o VN</b> \u00b7 " + (isPeak ? "Ch\u00fac m\u1eebng 20/11" : "20/11") +
        "</span>";
    },

    ambient: function () {
      return {
        stageClass: "hol-stage-teachers2011",
        tintCss: "radial-gradient(ellipse at 50% 8%, rgba(235, 190, 104, 0.22) 0%, rgba(11, 27, 58, 0) 58%), " +
                 "radial-gradient(ellipse at 14% 88%, rgba(138, 30, 58, 0.24) 0%, rgba(11, 27, 58, 0) 56%)",
        decorHtml: tdDecorSvg(),
        particleSvg: tdParticleSvg,
        motion: "float-up"
      };
    },

    classBannerHtml: function (ctx, c) {
      var mode = modeOf(ctx, c);
      var cn = esc(ctx, classNameOf(ctx, c));
      var isPeak = ctx && ctx.phase === "peak";
      if (mode === "leave") {
        return '<div class="hol-class-ribbon hol-teachers2011 hol-td-banner">' +
          '<div class="td-ban-left">' + tdBannerCrestSvg() +
          '<div class="td-ban-copy">' +
          '<div class="td-ban-en">Wonderful work, Class <span class="td-cn">' + cn + "</span>! Before heading home, tell your teacher: \u201cThank you for helping me grow!\u201d</div>" +
          '<div class="td-ban-vi">Ch\u00fac m\u1eebng l\u1edbp ' + cn + " \u2014 tr\u01b0\u1edbc khi v\u1ec1 con nh\u1edb n\u00f3i l\u1eddi c\u1ea3m \u01a1n th\u1ea7y c\u00f4 nh\u00e2n d\u1ecbp 20/11 nh\u00e9!</div>" +
          "</div></div>" +
          '<div class="td-ban-tag">Tri \u00c2n 20/11</div>' +
          "</div>";
      }
      return '<div class="hol-class-ribbon hol-teachers2011 hol-td-banner">' +
        '<div class="td-ban-left">' + tdBannerCrestSvg() +
        '<div class="td-ban-copy">' +
        '<div class="td-ban-en">' + (isPeak ? "Happy Teachers\u2019 Day 20/11" : "Teachers\u2019 Tribute Week") + ", Class <span class=" + '"td-cn"' + ">" + cn + "</span>! Your teachers &amp; TAs are proud to guide you.</div>" +
        '<div class="td-ban-vi">M\u1eebng ng\u00e0y Nh\u00e0 gi\u00e1o Vi\u1ec7t Nam 20/11 \u2014 th\u1ea7y c\u00f4 HEC h\u00e2n hoan \u0111\u00f3n c\u00e1c con l\u1edbp ' + cn + " v\u00e0o l\u1edbp!</div>" +
        "</div></div>" +
        '<div class="td-ban-tag">20 \u00b7 11</div>' +
        "</div>";
    },

    tickerBits: function (ctx) {
      var isPeak = ctx && ctx.phase === "peak";
      return [
        "<b>" + (isPeak ? "Ch\u00fac m\u1eebng Ng\u00e0y Nh\u00e0 gi\u00e1o Vi\u1ec7t Nam 20/11:" : "Tu\u1ea7n l\u1ec5 Tri \u00e2n Nh\u00e0 gi\u00e1o 20/11:") + "</b> T\u00f4n vinh th\u1ea7y c\u00f4, tr\u1ee3 gi\u1ea3ng v\u00e0 ba m\u1eb9 \u2014 nh\u1eefng ng\u01b0\u1eddi th\u1ea7y \u0111\u1ea7u ti\u00ean c\u1ee7a con",
        "<b>C\u00e2u ti\u1ebfng Anh t\u1eb7ng th\u1ea7y c\u00f4 t\u1ed1i nay:</b> \u201cThank you for helping me grow!\u201d",
        "<b>L\u1edbp nh\u1ecf t\u1ed1i \u0111a 12 h\u1ecdc sinh:</b> Th\u1ea7y c\u00f4 bi\u1ebft t\u00ean, hi\u1ec3u \u0111i\u1ec3m m\u1ea1nh v\u00e0 \u0111\u1ed3ng h\u00e0nh s\u00e1t sao c\u00f9ng t\u1eebng con"
      ];
    },

    sceneHtml: function (ctx) {
      var isPeak = ctx && ctx.phase === "peak";
      var days = ctx && typeof ctx.daysToPeak === "number" && ctx.daysToPeak > 0 ? ctx.daysToPeak : 0;
      var q = quoteOf(ctx);
      var st = statsOf(ctx);
      var scholars = starsOf(ctx, 4);

      var rowsHtml = "";
      for (var i = 0; i < scholars.length; i++) {
        var sc = scholars[i];
        rowsHtml += '<div class="td-hr-row" data-fx="row" data-at="' + (10 + i * 4) + '">' +
          '<div class="td-hr-av">' + photo(ctx, sc, 66) + "</div>" +
          '<div class="td-hr-info">' +
            '<div class="td-hr-name">' + esc(ctx, sc.name) + "</div>" +
            '<div class="td-hr-cls">L\u1edbp ' + esc(ctx, sc.class_name || "ELA") + "</div>" +
          "</div>" +
          '<div class="td-hr-medal">' + esc(ctx, starMetricText(ctx, sc, "\u2605 Growing")) + "</div>" +
        "</div>";
      }

      var friezeTitle = isPeak
        ? 'Ch\u00fac M\u1eebng <span class="gold">Ng\u00e0y Nh\u00e0 Gi\u00e1o Vi\u1ec7t Nam</span> 20/11'
        : 'Tri \u00c2n Nh\u1eefng <span class="gold">Ng\u01b0\u1eddi L\u00e1i \u0110\u00f2</span> Th\u1ea7m L\u1eb7ng';
      var friezeSub = "Honoring HEC\u2019s US-licensed lead teacher, foreign &amp; Vietnamese TAs, and parents \u2014 every child\u2019s first teacher at home.";

      var stuVal = st.students > 0 ? fmt(ctx, st.students) : ("\u2264" + fmt(ctx, st.maxClassSize));
      var stuLbl = st.students > 0 ? "Active Readers" : "Per Small Class";
      var clsVal = st.classes > 0 ? fmt(ctx, st.classes) : ("\u2264" + fmt(ctx, st.maxClassSize));
      var clsLbl = st.classes > 0 ? "ELA Classes" : "Max Class Size";

      return '<div class="hol-teachers2011">' +
        '<div class="td-monument">' +
          /* Top Classical Engraved Frieze */
          '<div class="td-frieze rise">' +
            '<div class="td-date-crest" data-fx="pop" data-at="4">' +
              '<div class="td-dc-num">20/11</div>' +
              '<div class="td-dc-sub">T\u00f4n S\u01b0</div>' +
            "</div>" +
            '<div class="td-frieze-mid">' +
              '<div class="td-frieze-t" data-fx="words" data-at="4">' + friezeTitle + "</div>" +
              '<div class="td-frieze-sub">' + friezeSub + "</div>" +
            "</div>" +
            '<div class="td-frieze-pill">' +
              '<div class="td-fp-a">' + (isPeak ? "Sacred Hanoi School Day" : "Tribute Week \u00b7 Nov 13\u201320") + "</div>" +
              '<div class="td-fp-b">' + (isPeak ? "Ng\u00e0y h\u1ed9i Tri \u00e2n Th\u1ea7y C\u00f4" : (days > 0 ? ("C\u00f2n " + days + " ng\u00e0y t\u1edbi l\u1ec5 20/11") : "Ch\u00e0o m\u1eebng l\u1ec5 20/11")) + "</div>" +
            "</div>" +
          "</div>" +

          /* Symmetrical 3-Wing Triptych */
          '<div class="td-triptych">' +
            /* Left Wing: Approved Parent Gratitude Plaque */
            '<div class="td-plaque" data-fx="slide sheen" data-at="8">' +
              '<div>' +
                '<div class="td-pq-hdr">Parent Gratitude \u00b7 L\u1eddi Tri \u00c2n T\u1eeb Gia \u0110\u00ecnh</div>' +
                '<div class="td-pq-sub">Ni\u1ec1m tin c\u1ee7a ba m\u1eb9 l\u00e0 m\u00f3n qu\u00e0 20/11 tr\u00e2n qu\u00fd nh\u1ea5t</div>' +
              "</div>" +
              '<div class="td-pq-body">' +
                '<div class="td-pq-stars" data-fx="letters" data-at="14">' + ratingStars(q.rating) + "</div>" +
                '<div class="td-pq-quote">\u201c' + esc(ctx, q.message) + "\u201d</div>" +
                '<div class="td-pq-who">\u2014 ' + esc(ctx, q.name) + " \u00b7 " + relationLabel(ctx, q.relation) + "</div>" +
              "</div>" +
              '<div class="td-pq-stats">' +
                '<div class="td-pqs-item">' +
                  '<div class="td-pqs-n">' + esc(ctx, stuVal) + "</div>" +
                  '<div class="td-pqs-l">' + esc(ctx, stuLbl) + "</div>" +
                "</div>" +
                '<div class="td-pqs-item">' +
                  '<div class="td-pqs-n">' + esc(ctx, clsVal) + "</div>" +
                  '<div class="td-pqs-l">' + esc(ctx, clsLbl) + "</div>" +
                "</div>" +
                '<div class="td-pqs-item">' +
                  '<div class="td-pqs-n">' + esc(ctx, st.reviewScore) + "\u2605</div>" +
                  '<div class="td-pqs-l">' + esc(ctx, fmt(ctx, st.reviewCount)) + " Reviews</div>" +
                "</div>" +
              "</div>" +
            "</div>" +

            /* Center Monument: Sunlit Vellum Manuscript + Golden Fountain-Pen & Boat SVG */
            '<div class="td-vellum" data-fx="pop" data-at="6">' +
              '<div class="td-vl-kicker">Honor Roll of Mentorship \u00b7 T\u00f4n S\u01b0 Tr\u1ecdng \u0110\u1ea1o</div>' +
              '<div class="td-vl-art">' + teachersRiverSvg() + "</div>" +
              '<div class="td-vl-prompt" data-fx="nudge" data-at="20">' +
                '<div class="td-vlp-top">Gift Your Teacher One English Sentence After Class</div>' +
                '<div class="td-vlp-say">\u201cThank you for helping me grow!\u201d</div>' +
                '<div class="td-vlp-vi">Tr\u01b0\u1edbc khi ra v\u1ec1 t\u1ed1i nay, con h\u00e3y n\u00f3i c\u00e2u ti\u1ebfng Anh \u1ea5m \u00e1p n\u00e0y v\u1edbi th\u1ea7y c\u00f4 nh\u00e9!</div>' +
              "</div>" +
            "</div>" +

            /* Right Wing: Live Student Growth Honor Roll */
            '<div class="td-honor-roll" data-fx="slide" data-at="10">' +
              '<div>' +
                '<div class="td-hr-hdr">Voices Growing Bright \u00b7 Tr\u00e1i Ng\u1ecdt Tr\u00ean B\u1ee5c Gi\u1ea3ng</div>' +
                '<div class="td-hr-sub">M\u1ed7i b\u01b0\u1edbc ti\u1ebfn c\u1ee7a con l\u00e0 ni\u1ec1m t\u1ef1 h\u00e0o c\u1ee7a th\u1ea7y c\u00f4</div>' +
              "</div>" +
              '<div class="td-hr-list">' + rowsHtml + "</div>" +
              '<div class="td-hr-foot">Thank you, Mom &amp; Dad, for partnering with HEC every lesson \u00b7 C\u1ea3m \u01a1n ba m\u1eb9 lu\u00f4n \u0111\u1ed3ng h\u00e0nh c\u00f9ng th\u1ea7y c\u00f4!</div>' +
            "</div>" +
          "</div>" +
        "</div>" +
      "</div>";
    }
  });


  /* ==========================================================================
     WORLD 3: US THANKSGIVING & COMMUNITY GRATITUDE (Nov 21 .. 4th Thu+1d · Tier 3)
     Autumn Harvest Long-Table & Golden Maple Gratitude Ledger
     ========================================================================== */

  var DINNER_QUESTIONS = [
    {
      en: "Who is one person you want to say \u201cI am thankful for you\u201d to tonight \u2014 and why?",
      vi: "Tr\u00ean \u0111\u01b0\u1eddng v\u1ec1, ba m\u1eb9 h\u1ecfi con: \u201cT\u1ed1i nay con mu\u1ed1n n\u00f3i \u2018I am thankful for you\u2019 v\u1edbi ai nh\u1ea5t, v\u00e0 v\u00ec sao?\u201d"
    },
    {
      en: "What was the best English story, word, or laugh in your classroom this week?",
      vi: "C\u00e2u h\u1ecfi b\u00e0n \u0103n t\u1ed1i nay: \u201cTu\u1ea7n n\u00e0y \u1edf l\u1edbp c\u00f3 c\u00e2u chuy\u1ec7n hay t\u1eeb ti\u1ebfng Anh n\u00e0o l\u00e0m con vui nh\u1ea5t?\u201d"
    },
    {
      en: "If our family made a Thankful Jar tonight, what three little joys would you put inside?",
      vi: "C\u00f9ng tr\u00f2 chuy\u1ec7n v\u1edbi con: \u201cN\u1ebfu nh\u00e0 m\u00ecnh c\u00f3 Chi\u1ebfc l\u1ecd Bi\u1ebft \u01a1n, con s\u1ebd b\u1ecf v\u00e0o 3 ni\u1ec1m vui n\u00e0o trong ng\u00e0y h\u00f4m nay?\u201d"
    }
  ];

  function tgPillIconSvg() {
    return '<svg class="tg-pill-ico" viewBox="0 0 24 24" width="20" height="20">' +
      '<path d="M12 2 L14.5 7.5 L20 6 L17.5 11.5 L22 14.5 L16 16 L17 20 L12 17.5 L7 20 L8 16 L2 14.5 L6.5 11.5 L4 6 L9.5 7.5 Z" fill="#ec8b38"/>' +
      '<line x1="12" y1="17" x2="12" y2="23" stroke="#f7cf86" stroke-width="2" stroke-linecap="round"/>' +
      "</svg>";
  }

  function tgBannerCrestSvg() {
    return '<svg class="tg-ban-emblem" viewBox="0 0 48 48" width="44" height="44">' +
      '<circle cx="24" cy="24" r="22" fill="#3c1d0e" stroke="#ee9f4a" stroke-width="2"/>' +
      '<path d="M24 9 L27.8 17.2 L36 15 L32.2 23 L39 27.5 L30 29.8 L31.5 36 L24 32.2 L16.5 36 L18 29.8 L9 27.5 L15.8 23 L12 15 L20.2 17.2 Z" fill="#e87e2c"/>' +
      '<line x1="24" y1="31" x2="24" y2="40" stroke="#f5cb7e" stroke-width="2.4" stroke-linecap="round"/>' +
      "</svg>";
  }

  function tgDecorSvg() {
    return '<svg viewBox="0 0 1920 880" width="1920" height="880">' +
      '<g opacity="0.28" fill="none">' +
      '<path d="M0 44 Q90 8 180 34" stroke="#eb9646" stroke-width="2"/>' +
      '<path d="M1920 44 Q1830 8 1740 34" stroke="#9ab86a" stroke-width="2"/>' +
      '<circle cx="52" cy="24" r="5" fill="#e87e2c"/>' +
      '<circle cx="1868" cy="24" r="5" fill="#9ab86a"/>' +
      "</g></svg>";
  }

  function tgParticleSvg(i) {
    var k = i % 3;
    if (k === 0) {
      /* Copper maple leaf */
      return '<svg viewBox="0 0 28 28" width="24" height="24">' +
        '<path d="M14 3 L16.8 9 L23 7.5 L20.2 13.5 L25 16.8 L18.4 18.4 L19.5 23 L14 20.2 L8.5 23 L9.6 18.4 L3 16.8 L7.8 13.5 L5 7.5 L11.2 9 Z" fill="#e47c2c" opacity="0.88"/>' +
        "</svg>";
    }
    if (k === 1) {
      /* Autumn olive-gold leaf */
      return '<svg viewBox="0 0 28 28" width="22" height="22">' +
        '<path d="M6 22 C7 11 14 5 23 6 C22 15 15 21 6 22 Z" fill="#a5c070" opacity="0.86"/>' +
        '<path d="M6 22 Q14 14 22 7" stroke="#5b7034" stroke-width="1.4" fill="none"/>' +
        "</svg>";
    }
    return '<svg viewBox="0 0 28 28" width="20" height="20">' +
      '<circle cx="14" cy="14" r="5" fill="#f7c974" opacity="0.86"/>' +
      "</svg>";
  }

  function thanksgivingWreathSvg() {
    return '<svg viewBox="0 0 300 208" width="300" height="208">' +
      "<defs>" +
      '<radialGradient id="tg-hearth-g" cx="50%" cy="50%" r="50%">' +
      '<stop offset="0%" stop-color="#fff1c4" stop-opacity="0.72"/>' +
      '<stop offset="55%" stop-color="#f29b38" stop-opacity="0.28"/>' +
      '<stop offset="100%" stop-color="#f29b38" stop-opacity="0"/>' +
      "</radialGradient>" +
      "</defs>" +

      /* Warm hearth radiance */
      '<circle cx="150" cy="104" r="98" fill="url(#tg-hearth-g)"/>' +

      /* Woven harvest grapevine outer & inner rings */
      '<circle cx="150" cy="104" r="78" fill="none" stroke="#8c5428" stroke-width="7"/>' +
      '<circle cx="150" cy="104" r="73" fill="none" stroke="#c88746" stroke-width="2" stroke-dasharray="10,6"/>' +

      /* Olive-sage foliage around the harvest wreath */
      '<g fill="#87a958" stroke="#3b4d20" stroke-width="1.2">' +
      '<ellipse cx="82" cy="64" rx="16" ry="7" transform="rotate(-38 82 64)"/>' +
      '<ellipse cx="218" cy="64" rx="16" ry="7" transform="rotate(38 218 64)"/>' +
      '<ellipse cx="74" cy="132" rx="16" ry="7" transform="rotate(28 74 132)"/>' +
      '<ellipse cx="226" cy="132" rx="16" ry="7" transform="rotate(-28 226 132)"/>' +
      '<ellipse cx="116" cy="32" rx="15" ry="6.5" transform="rotate(-16 116 32)"/>' +
      '<ellipse cx="184" cy="32" rx="15" ry="6.5" transform="rotate(16 184 32)"/>' +
      "</g>" +

      /* Golden wheat sheaves arching left & right */
      '<g fill="#f4c76c" stroke="#8c5d18" stroke-width="1">' +
      '<ellipse cx="66" cy="96" rx="5" ry="10" transform="rotate(-12 66 96)"/>' +
      '<ellipse cx="68" cy="80" rx="5" ry="10" transform="rotate(-4 68 80)"/>' +
      '<ellipse cx="73" cy="112" rx="5" ry="10" transform="rotate(-24 73 112)"/>' +
      '<ellipse cx="234" cy="96" rx="5" ry="10" transform="rotate(12 234 96)"/>' +
      '<ellipse cx="232" cy="80" rx="5" ry="10" transform="rotate(4 232 80)"/>' +
      '<ellipse cx="227" cy="112" rx="5" ry="10" transform="rotate(24 227 112)"/>' +
      "</g>" +

      /* Sculpted copper & crimson sugar-maple leaves on the wreath */
      '<g stroke="#542008" stroke-width="1.3">' +
      '<path d="M150 10 L155 21 L167 18 L161 29 L170 35 L158 38 L160 46 L150 41 L140 46 L142 38 L130 35 L139 29 L133 18 L145 21 Z" fill="#e46e24"/>' +
      '<path d="M92 146 L96 155 L106 153 L101 162 L108 167 L98 169 L100 176 L92 172 L84 176 L86 169 L76 167 L83 162 L78 153 L88 155 Z" fill="#c9461e"/>' +
      '<path d="M208 146 L212 155 L222 153 L217 162 L224 167 L214 169 L216 176 L208 172 L200 176 L202 169 L192 167 L199 162 L194 153 L204 155 Z" fill="#e47c28"/>' +
      "</g>" +

      /* Plump harvest gourd/pumpkin & acorns at bottom center of wreath */
      '<g transform="translate(150,176)">' +
      '<ellipse cx="0" cy="4" rx="22" ry="16" fill="#eb8226" stroke="#5e2808" stroke-width="1.8"/>' +
      '<ellipse cx="0" cy="4" rx="12" ry="16" fill="#f59b3c" stroke="#5e2808" stroke-width="1.4"/>' +
      '<path d="M-2 -12 C-2 -18 4 -20 8 -18" stroke="#8ab054" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      '<circle cx="-28" cy="2" r="7" fill="#b56727" stroke="#4d2407" stroke-width="1.5"/>' +
      '<circle cx="28" cy="2" r="7" fill="#b56727" stroke="#4d2407" stroke-width="1.5"/>' +
      "</g>" +

      /* Glowing brass hearth lantern in the center of the wreath */
      '<g transform="translate(150,104)">' +
      '<circle cx="0" cy="0" r="44" fill="#32170b" stroke="#f0b35c" stroke-width="2.2"/>' +
      '<polygon points="-14,-22 14,-22 18,-12 -18,-12" fill="#e0a24a"/>' +
      '<rect x="-15" y="-12" width="30" height="32" rx="5" fill="#4d2512" stroke="#f5c472" stroke-width="2"/>' +
      '<rect x="-5" y="2" width="10" height="16" rx="2" fill="#fff6da"/>' +
      '<path d="M0 -9 C-5 -3 -5 2 0 4 C5 2 5 -3 0 -9 Z" fill="#ffb838"/>' +
      '<rect x="-19" y="20" width="38" height="6" rx="3" fill="#d4933b"/>' +
      "</g>" +
      "</svg>";
  }

  packs.push({
    id: "thanksgiving",
    tier: 3,
    nameEn: "Thanksgiving & Community Gratitude",
    nameVi: "L\u1ec5 T\u1ea1 \u01a0n \u00b7 M\u00f9a Tri \u00c2n Gia \u0110\u00ecnh HEC",
    secs: 1.4,

    sceneTitle: function (ctx) {
      var isPeak = ctx && ctx.phase === "peak";
      if (isPeak) {
        return ["Harvest Table \u00b7 Thanksgiving", "M\u00f9a L\u1ec5 T\u1ea1 \u01a0n \u00b7 Tri \u00c2n C\u00f9ng HEC"];
      }
      return ["Autumn Harvest \u00b7 Gratitude Week", "B\u00e0n Ti\u1ec7c M\u00f9a Thu \u00b7 L\u1eddi Tri \u00c2n"];
    },

    pillHtml: function (ctx) {
      var isPeak = ctx && ctx.phase === "peak";
      return '<span class="hol-thanksgiving hol-tg-pill">' +
        tgPillIconSvg() +
        "<b>L\u1ec5 T\u1ea1 \u01a0n</b> \u00b7 " + (isPeak ? "Happy Thanksgiving" : "Thanksgiving") +
        "</span>";
    },

    ambient: function () {
      return {
        stageClass: "hol-stage-thanksgiving",
        tintCss: "radial-gradient(ellipse at 16% 18%, rgba(226, 120, 42, 0.22) 0%, rgba(11, 27, 58, 0) 56%), " +
                 "radial-gradient(ellipse at 86% 82%, rgba(124, 154, 76, 0.18) 0%, rgba(11, 27, 58, 0) 54%)",
        decorHtml: tgDecorSvg(),
        particleSvg: tgParticleSvg,
        motion: "petal-breeze"
      };
    },

    classBannerHtml: function (ctx, c) {
      var mode = modeOf(ctx, c);
      var cn = esc(ctx, classNameOf(ctx, c));
      if (mode === "leave") {
        return '<div class="hol-class-ribbon hol-thanksgiving hol-tg-banner">' +
          '<div class="tg-ban-left">' + tgBannerCrestSvg() +
          '<div class="tg-ban-copy">' +
          '<div class="tg-ban-en">Thankful for Class <span class="tg-cn">' + cn + "</span> tonight! Ride-home prompt: name one person you are grateful for in English.</div>" +
          '<div class="tg-ban-vi">HEC tr\u00e2n qu\u00fd n\u1ed7 l\u1ef1c c\u1ee7a l\u1edbp ' + cn + " \u2014 tr\u00ean xe v\u1ec1 nh\u00e0, con k\u1ec3 1 ng\u01b0\u1eddi con mu\u1ed1n n\u00f3i l\u1eddi c\u1ea3m \u01a1n t\u1ed1i nay nh\u00e9!</div>" +
          "</div></div>" +
          '<div class="tg-ban-tag">Gratitude</div>' +
          "</div>";
      }
      return '<div class="hol-class-ribbon hol-thanksgiving hol-tg-banner">' +
        '<div class="tg-ban-left">' + tgBannerCrestSvg() +
        '<div class="tg-ban-copy">' +
        '<div class="tg-ban-en">Warm Thanksgiving welcome, Class <span class="tg-cn">' + cn + "</span>! Tonight we celebrate every curious voice in your room.</div>" +
        '<div class="tg-ban-vi">M\u00f9a L\u1ec5 T\u1ea1 \u01a0n \u1ea5m \u00e1p \u2014 ch\u00e0o \u0111\u00f3n c\u00e1c con l\u1edbp ' + cn + " v\u00e0o bu\u1ed5i h\u1ecdc \u0111\u1ea7y \u1eafp ni\u1ec1m vui!</div>" +
        "</div></div>" +
        '<div class="tg-ban-tag">Thanksgiving</div>' +
        "</div>";
    },

    tickerBits: function (ctx) {
      var isPeak = ctx && ctx.phase === "peak";
      return [
        "<b>" + (isPeak ? "Happy Thanksgiving \u00b7 L\u1ec5 T\u1ea1 \u01a0n:" : "M\u00f9a Tri \u00c2n M\u00f9a Thu \u00b7 Thanksgiving Week:") + "</b> Bi\u1ebft \u01a1n c\u00e1c con d\u0169ng c\u1ea3m c\u1ea5t ti\u1ebfng n\u00f3i v\u00e0 ba m\u1eb9 ki\u00ean tr\u00ec \u0111\u01b0a \u0111\u00f3n con m\u1ed7i tu\u1ea7n",
        "<b>Saturday Reading Club (14:00\u201316:00):</b> Mi\u1ec5n ph\u00ed th\u1ee9 B\u1ea3y h\u1eb1ng tu\u1ea7n cho m\u1ecdi l\u1ee9a tu\u1ed5i t\u1ea1i th\u01b0 vi\u1ec7n HEC",
        "<b>C\u00e2u h\u1ecfi b\u00e0n \u0103n t\u1ed1i nay:</b> \u201cWho do you want to say \u2018I am thankful for you\u2019 to tonight?\u201d"
      ];
    },

    sceneHtml: function (ctx) {
      var isPeak = ctx && ctx.phase === "peak";
      var brave = starsOf(ctx, 3);
      var q = quoteOf(ctx);
      var st = statsOf(ctx);
      var dq = DINNER_QUESTIONS[daySeed(ctx) % DINNER_QUESTIONS.length];

      var trioHtml = "";
      for (var i = 0; i < brave.length; i++) {
        var b = brave[i];
        trioHtml += '<div class="tg-medallion" data-fx="pop" data-at="' + (12 + i * 4) + '">' +
          photo(ctx, b, 70) +
          '<div class="tg-med-nm">' + esc(ctx, b.name) + "</div>" +
          '<div class="tg-med-cl">' + esc(ctx, b.class_name || "ELA Class") + "</div>" +
          '<div class="tg-med-pt">' + esc(ctx, starMetricText(ctx, b, "\u2605 Brave Voice")) + "</div>" +
          "</div>";
      }

      var heroHeadline = isPeak
        ? 'Three Things We Are <span class="gold">Thankful For</span> Tonight'
        : 'Gathering Around Our <span class="gold">Table of Gratitude</span>';

      var c1Num = st.students > 0 ? st.students : st.maxClassSize;
      var c1En = st.students > 0 ? "Curious Readers" : "Max Class Size";
      var c1Vi = st.students > 0 ? "H\u1ecdc sinh \u0111ang theo h\u1ecdc" : "S\u0129 s\u1ed1 t\u1ed1i \u0111a m\u1ed7i l\u1edbp";

      var c2Num = st.homework > 0 ? st.homework : (st.classes > 0 ? st.classes : st.reviewCount);
      var c2En = st.homework > 0 ? "Stories &amp; Tasks This Month" : (st.classes > 0 ? "Active ELA Classrooms" : "5.0\u2605 Parent Reviews");
      var c2Vi = st.homework > 0 ? "B\u00e0i \u0111\u1ecdc &amp; vi\u1ebft th\u00e1ng n\u00e0y" : (st.classes > 0 ? "L\u1edbp ELA \u0111ang h\u1ecdc" : "\u0110\u00e1nh gi\u00e1 5 sao t\u1eeb ph\u1ee5 huynh");

      return '<div class="hol-thanksgiving">' +
        '<div class="tg-hearth">' +
          /* Band 1: Radial Harvest Wreath Hero + American-to-Hanoi Cultural Bridge */
          '<div class="tg-hero-band rise">' +
            '<div class="tg-wreath-box" data-fx="pop" data-at="4">' + thanksgivingWreathSvg() + "</div>" +
            '<div class="tg-hero-copy">' +
              '<div class="tg-eyebrow">' + (isPeak ? "Happy Thanksgiving \u00b7 L\u1ec5 T\u1ea1 \u01a0n Hoa K\u1ef3 T\u1ea1i Ng\u00f4i Nh\u00e0 HEC" : "American ELA Tradition \u00b7 Hanoi Community Gratitude") + "</div>" +
              '<div class="tg-headline" data-fx="words" data-at="4">' + heroHeadline + "</div>" +
              '<div class="tg-bridge-en">In American schools, Thanksgiving week is when everyone pauses to thank the people beside them. Tonight on L\u00e1ng Street, here are the three gifts HEC treasures most.</div>' +
              '<div class="tg-bridge-vi">Trong l\u1edbp h\u1ecdc M\u1ef9, m\u00f9a L\u1ec5 T\u1ea1 \u01a0n l\u00e0 d\u1ecbp g\u1ecdi t\u00ean nh\u1eefng \u0111i\u1ec1u \u0111\u00e1ng tr\u00e2n qu\u00fd \u2014 v\u00e0 \u0111\u00e2y l\u00e0 3 \u0111i\u1ec1u HEC bi\u1ebft \u01a1n nh\u1ea5t.</div>' +
            "</div>" +
          "</div>" +

          /* Band 2: Three-Chapter Walnut & Brass Harvest Long-Table Ledger */
          '<div class="tg-ledger-table rise d1">' +
            /* Chapter I: Curious Children */
            '<div class="tg-chapter">' +
              '<div class="tg-ch-top">' +
                '<div class="tg-ch-num">I</div>' +
                '<div class="tg-ch-titles">' +
                  '<div class="tg-ch-en">Curious Children Brave Enough to Speak</div>' +
                  '<div class="tg-ch-vi">Nh\u1eefng \u0111\u1ee9a tr\u1ebb d\u0169ng c\u1ea3m \u0111\u1ecdc s\u00e1ch, vi\u1ebft &amp; tranh bi\u1ec7n</div>' +
                "</div>" +
              "</div>" +
              '<div class="tg-trio">' + trioHtml + "</div>" +
              '<div class="tg-ch-note">Every raised hand and newly tried sentence makes our classrooms come alive.</div>' +
            "</div>" +

            /* Chapter II: Parents Who Show Up Rain or Shine */
            '<div class="tg-chapter ch-mid">' +
              '<div class="tg-ch-top">' +
                '<div class="tg-ch-num">II</div>' +
                '<div class="tg-ch-titles">' +
                  '<div class="tg-ch-en">Parents Who Show Up Rain or Shine</div>' +
                  '<div class="tg-ch-vi">Ba m\u1eb9 ki\u00ean tr\u00ec \u0111\u01b0a \u0111\u00f3n con qua n\u1eafng m\u01b0a H\u00e0 N\u1ed9i</div>' +
                "</div>" +
              "</div>" +
              '<div class="tg-linen-card" data-fx="pop sheen" data-at="14">' +
                '<div class="tg-lc-q">\u201c' + esc(ctx, q.message) + "\u201d</div>" +
                '<div class="tg-lc-foot">' +
                  '<div class="tg-lc-who">' + esc(ctx, q.name) + " \u00b7 " + relationLabel(ctx, q.relation) + "</div>" +
                  '<div class="tg-lc-stars">' + ratingStars(q.rating) + "</div>" +
                "</div>" +
              "</div>" +
            "</div>" +

            /* Chapter III: Every Shared Story in Our Classrooms */
            '<div class="tg-chapter ch-last">' +
              '<div class="tg-ch-top">' +
                '<div class="tg-ch-num">III</div>' +
                '<div class="tg-ch-titles">' +
                  '<div class="tg-ch-en">Every Shared Story in Our Classrooms</div>' +
                  '<div class="tg-ch-vi">M\u1ed7i trang s\u00e1ch &amp; c\u00e2u chuy\u1ec7n s\u1ebb chia d\u01b0\u1edbi m\u00e1i nh\u00e0 HEC</div>' +
                "</div>" +
              "</div>" +
              '<div class="tg-counters">' +
                '<div class="tg-brass-box" data-fx="pop" data-at="16">' +
                  '<div class="tg-bb-n" data-fx="count" data-at="18">' + esc(ctx, fmt(ctx, c1Num)) + "</div>" +
                  '<div class="tg-bb-en">' + c1En + "</div>" +
                  '<div class="tg-bb-vi">' + c1Vi + "</div>" +
                "</div>" +
                '<div class="tg-brass-box" data-fx="pop" data-at="20">' +
                  '<div class="tg-bb-n" data-fx="count" data-at="22">' + esc(ctx, fmt(ctx, c2Num)) + "</div>" +
                  '<div class="tg-bb-en">' + c2En + "</div>" +
                  '<div class="tg-bb-vi">' + c2Vi + "</div>" +
                "</div>" +
              "</div>" +
              '<div class="tg-story-strip"><b>US Common Core ELA</b> (\u226412 per class) + free <b>Saturday Reading Club</b> (14:00\u201316:00) for every child who loves books.</div>' +
            "</div>" +
          "</div>" +

          /* Band 3: Ride-Home Dinner-Table Gratitude Question */
          '<div class="tg-dinner-bar" data-fx="slide sheen" data-at="18">' +
            '<div class="tg-db-badge" data-fx="nudge" data-at="24">Ride-Home Spark<span>C\u00e2u H\u1ecfi B\u00e0n \u0102n</span></div>' +
            '<div class="tg-db-copy">' +
              '<div class="tg-db-en">Ask tonight: <span class="gold">\u201c' + esc(ctx, dq.en) + "\u201d</span></div>" +
              '<div class="tg-db-vi">' + esc(ctx, dq.vi) + "</div>" +
            "</div>" +
          "</div>" +
        "</div>" +
      "</div>";
    }
  });

})(typeof window !== "undefined" ? window : this);

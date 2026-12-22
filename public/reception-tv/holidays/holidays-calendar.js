/* HEC reception display: Hanoi (UTC+7) 22-holiday calendar & overlap resolver.
 *
 * STRICT ES5 ONLY (LG 43UH610T webOS 3.0 / Chromium 38).
 * Pure module: no DOM access, no timers, no media elements. Runs identically
 * on the TV browser, in Admin previews, and in Node.js test suites.
 */
(function (root) {
  "use strict";

  var DAY_MS = 86400000;
  var HANOI_OFFSET_MS = 7 * 3600 * 1000;
  var PI = Math.PI;

  var CAN_VI = ["Gi\u00e1p", "\u1ea4t", "B\u00ednh", "\u0110inh", "M\u1eadu", "K\u1ef7", "Canh", "T\u00e2n", "Nh\u00e2m", "Qu\u00fd"];
  var CHI_VI = ["T\u00fd", "S\u1eedu", "D\u1ea7n", "M\u00e3o", "Th\u00ecn", "T\u1ef5", "Ng\u1ecd", "M\u00f9i", "Th\u00e2n", "D\u1eadu", "Tu\u1ea5t", "H\u1ee3i"];
  var ANIMALS_EN = ["Rat", "Buffalo", "Tiger", "Cat", "Dragon", "Snake", "Horse", "Goat", "Monkey", "Rooster", "Dog", "Pig"];

  var CANONICAL_IDS = [
    "christmas",
    "solar_new_year",
    "tet",
    "valentines",
    "womens_day_intl",
    "st_patricks",
    "easter",
    "hung_kings",
    "earth_day",
    "reunification_labour",
    "mothers_day",
    "childrens_day",
    "fathers_day",
    "vn_family_day",
    "us_independence",
    "vn_national_day",
    "khai_giang",
    "mid_autumn",
    "vn_womens_day",
    "halloween",
    "vn_teachers_day",
    "thanksgiving"
  ];

  /* Verified Vietnamese (UTC+7 Hanoi meridian) lunar dates for 2024..2036:
   * - ongTao:    23/12 Am lich (leading into Tet of that year)
   * - tet:       1/1 Am lich (Mung 1 Tet Nguyen Dan)
   * - hungKings: 10/3 Am lich (Gio To Hung Vuong)
   * - midAutumn: 15/8 Am lich (Ram Trung Thu)
   */
  var LUNAR_TABLE = {
    2024: { yearVi: "Gi\u00e1p Th\u00ecn", animalEn: "Dragon", ongTao: "2024-02-02", tet: "2024-02-10", hungKings: "2024-04-18", midAutumn: "2024-09-17" },
    2025: { yearVi: "\u1ea4t T\u1ef5", animalEn: "Snake", ongTao: "2025-01-22", tet: "2025-01-29", hungKings: "2025-04-07", midAutumn: "2025-10-06" },
    2026: { yearVi: "B\u00ednh Ng\u1ecd", animalEn: "Horse", ongTao: "2026-02-10", tet: "2026-02-17", hungKings: "2026-04-26", midAutumn: "2026-09-25" },
    2027: { yearVi: "\u0110inh M\u00f9i", animalEn: "Goat", ongTao: "2027-01-30", tet: "2027-02-06", hungKings: "2027-04-16", midAutumn: "2027-09-15" },
    2028: { yearVi: "M\u1eadu Th\u00e2n", animalEn: "Monkey", ongTao: "2028-01-19", tet: "2028-01-26", hungKings: "2028-04-04", midAutumn: "2028-10-03" },
    2029: { yearVi: "K\u1ef7 D\u1eadu", animalEn: "Rooster", ongTao: "2029-02-06", tet: "2029-02-13", hungKings: "2029-04-23", midAutumn: "2029-09-22" },
    2030: { yearVi: "Canh Tu\u1ea5t", animalEn: "Dog", ongTao: "2030-01-26", tet: "2030-02-02", hungKings: "2030-04-12", midAutumn: "2030-09-12" },
    2031: { yearVi: "T\u00e2n H\u1ee3i", animalEn: "Pig", ongTao: "2031-01-16", tet: "2031-01-23", hungKings: "2031-04-01", midAutumn: "2031-10-01" },
    2032: { yearVi: "Nh\u00e2m T\u00fd", animalEn: "Rat", ongTao: "2032-02-04", tet: "2032-02-11", hungKings: "2032-04-19", midAutumn: "2032-09-19" },
    2033: { yearVi: "Qu\u00fd S\u1eedu", animalEn: "Buffalo", ongTao: "2033-01-23", tet: "2033-01-31", hungKings: "2033-04-09", midAutumn: "2033-09-08" },
    2034: { yearVi: "Gi\u00e1p D\u1ea7n", animalEn: "Tiger", ongTao: "2034-02-11", tet: "2034-02-19", hungKings: "2034-04-28", midAutumn: "2034-09-26" },
    2035: { yearVi: "\u1ea4t M\u00e3o", animalEn: "Cat", ongTao: "2035-01-31", tet: "2035-02-08", hungKings: "2035-04-17", midAutumn: "2035-09-16" },
    2036: { yearVi: "B\u00ednh Th\u00ecn", animalEn: "Dragon", ongTao: "2036-01-20", tet: "2036-01-28", hungKings: "2036-04-06", midAutumn: "2036-10-04" }
  };

  function pad2(n) {
    return (n < 10 ? "0" : "") + n;
  }

  function makeYmd(y, m, d) {
    return y + "-" + pad2(m) + "-" + pad2(d);
  }

  function parseYmdMs(ymd) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ""));
    if (!m) return NaN;
    return Date.UTC(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
  }

  function msToYmd(ms) {
    var d = new Date(ms);
    return makeYmd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }

  function addDays(ymd, delta) {
    var ms = parseYmdMs(ymd);
    if (isNaN(ms)) return ymd;
    return msToYmd(ms + Math.round(delta || 0) * DAY_MS);
  }

  function diffDays(fromYmd, toYmd) {
    var a = parseYmdMs(fromYmd);
    var b = parseYmdMs(toYmd);
    if (isNaN(a) || isNaN(b)) return 0;
    return Math.round((b - a) / DAY_MS);
  }

  function maxYmd(a, b) {
    return a >= b ? a : b;
  }

  function hanoiNow(nowMs) {
    var base = typeof nowMs === "number" && !isNaN(nowMs) ? nowMs : Date.now();
    var d = new Date(base + HANOI_OFFSET_MS);
    var y = d.getUTCFullYear();
    var m = d.getUTCMonth() + 1;
    var day = d.getUTCDate();
    var hour = d.getUTCHours();
    var minute = d.getUTCMinutes();
    var tod = hour >= 5 && hour < 12 ? "morning" : (hour >= 12 && hour < 17 ? "afternoon" : "evening");
    return {
      ymd: makeYmd(y, m, day),
      year: y,
      month: m,
      day: day,
      hour: hour,
      minute: minute,
      timeOfDay: tod
    };
  }

  /* ------------------------------------------------------------------
   * Astronomical UTC+7 Vietnamese Lunar Fallback (Ho Ngoc Duc / Meeus)
   * Used automatically for any year outside the 2024..2036 lookup table.
   * ------------------------------------------------------------------ */
  function intFloor(x) {
    return Math.floor(x);
  }

  function jdFromDate(dd, mm, yy) {
    var a = intFloor((14 - mm) / 12);
    var y = yy + 4800 - a;
    var m = mm + 12 * a - 3;
    var jd = dd + intFloor((153 * m + 2) / 5) + 365 * y + intFloor(y / 4) - intFloor(y / 100) + intFloor(y / 400) - 32045;
    if (jd < 2299161) {
      jd = dd + intFloor((153 * m + 2) / 5) + 365 * y + intFloor(y / 4) - 32083;
    }
    return jd;
  }

  function jdToYmd(jd) {
    var a, b, c, d, e, m, day, month, year;
    if (jd > 2299160) {
      a = jd + 32044;
      b = intFloor((4 * a + 3) / 146097);
      c = a - intFloor((b * 146097) / 4);
    } else {
      b = 0;
      c = jd + 32082;
    }
    d = intFloor((4 * c + 3) / 1461);
    e = c - intFloor((1461 * d) / 4);
    m = intFloor((5 * e + 2) / 153);
    day = e - intFloor((153 * m + 2) / 5) + 1;
    month = m + 3 - 12 * intFloor(m / 10);
    year = b * 100 + d - 4800 + intFloor(m / 10);
    return makeYmd(year, month, day);
  }

  function newMoonJd(k) {
    var T = k / 1236.85;
    var T2 = T * T;
    var T3 = T2 * T;
    var dr = PI / 180;
    var jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
    jd1 = jd1 + 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
    var M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
    var Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
    var F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
    var C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
    C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr) - 0.0004 * Math.sin(dr * 3 * Mpr);
    C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
    C1 = C1 - 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
    C1 = C1 - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
    C1 = C1 + 0.0010 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
    var dt = T < -11
      ? (0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3)
      : (-0.000278 + 0.000265 * T + 0.000262 * T2);
    return jd1 + C1 - dt;
  }

  function sunLongitudeSector(jdn) {
    var utcJdn = jdn - 0.5 - 7 / 24;
    var T = (utcJdn - 2451545.0) / 36525;
    var T2 = T * T;
    var dr = PI / 180;
    var M = 357.52910 + 35999.05030 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
    var L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
    var DL = (1.914600 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
    DL = DL + (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.000290 * Math.sin(dr * 3 * M);
    var L = (L0 + DL) * dr;
    L = L - PI * 2 * intFloor(L / (PI * 2));
    return intFloor(L / PI * 6);
  }

  function newMoonDayHanoi(k) {
    return intFloor(newMoonJd(k) + 0.5 + 7 / 24);
  }

  function lunarMonth11Hanoi(yy) {
    var off = jdFromDate(31, 12, yy) - 2415021;
    var k = intFloor(off / 29.530588853);
    var nm = newMoonDayHanoi(k);
    if (sunLongitudeSector(nm) >= 9) nm = newMoonDayHanoi(k - 1);
    return nm;
  }

  function leapMonthOffsetHanoi(a11) {
    var k = intFloor((a11 - 2415021.076998695) / 29.530588853 + 0.5);
    var last = 0;
    var i = 1;
    var arc = sunLongitudeSector(newMoonDayHanoi(k + i));
    while (arc !== last && i < 14) {
      last = arc;
      i++;
      arc = sunLongitudeSector(newMoonDayHanoi(k + i));
    }
    return i - 1;
  }

  function lunarToSolarHanoi(lunarDay, lunarMonth, lunarYear, useLastOfDup) {
    var a11 = lunarMonth < 11 ? lunarMonth11Hanoi(lunarYear - 1) : lunarMonth11Hanoi(lunarYear);
    var b11 = lunarMonth < 11 ? lunarMonth11Hanoi(lunarYear) : lunarMonth11Hanoi(lunarYear + 1);
    var off = lunarMonth - 11;
    if (off < 0) off += 12;
    if (b11 - a11 > 365) {
      var leapOff = leapMonthOffsetHanoi(a11);
      var leapM = leapOff - 2;
      if (leapM < 0) leapM += 12;
      if ((useLastOfDup && lunarMonth === leapM) || off >= leapOff) {
        off += 1;
      }
    }
    var k = intFloor(0.5 + (a11 - 2415021.076998695) / 29.530588853);
    var monthStart = newMoonDayHanoi(k + off);
    return jdToYmd(monthStart + lunarDay - 1);
  }

  function lunarForYear(year) {
    var y = parseInt(year, 10);
    if (LUNAR_TABLE.hasOwnProperty(y)) {
      var row = LUNAR_TABLE[y];
      return {
        year: y,
        yearVi: row.yearVi,
        animalEn: row.animalEn,
        ongTao: row.ongTao,
        tet: row.tet,
        hungKings: row.hungKings,
        midAutumn: row.midAutumn
      };
    }
    var canIdx = ((y + 6) % 10 + 10) % 10;
    var chiIdx = ((y + 8) % 12 + 12) % 12;
    return {
      year: y,
      yearVi: CAN_VI[canIdx] + " " + CHI_VI[chiIdx],
      animalEn: ANIMALS_EN[chiIdx],
      ongTao: lunarToSolarHanoi(23, 12, y - 1, true),
      tet: lunarToSolarHanoi(1, 1, y, false),
      hungKings: lunarToSolarHanoi(10, 3, y, false),
      midAutumn: lunarToSolarHanoi(15, 8, y, false)
    };
  }

  /* ------------------------------------------------------------------
   * Floating Western Holidays (Anonymous Gregorian Easter + Nth weekday)
   * ------------------------------------------------------------------ */
  function easter(year) {
    var y = parseInt(year, 10);
    var a = y % 19;
    var b = Math.floor(y / 100);
    var c = y % 100;
    var d = Math.floor(b / 4);
    var e = b % 4;
    var f = Math.floor((b + 8) / 25);
    var g = Math.floor((b - f + 1) / 3);
    var h = (19 * a + b - d - g + 15) % 30;
    var i = Math.floor(c / 4);
    var k = c % 4;
    var l = (32 + 2 * e + 2 * i - h - k) % 7;
    var m = Math.floor((a + 11 * h + 22 * l) / 451);
    var month = Math.floor((h + l - 7 * m + 114) / 31);
    var day = ((h + l - 7 * m + 114) % 31) + 1;
    return makeYmd(y, month, day);
  }

  function nthWeekdayOfMonth(year, month1, weekday0Sun, nth) {
    var firstDow = new Date(Date.UTC(year, month1 - 1, 1)).getUTCDay();
    var offset = (weekday0Sun - firstDow + 7) % 7;
    var day = 1 + offset + (nth - 1) * 7;
    return makeYmd(year, month1, day);
  }

  function mothersDay(year) {
    return nthWeekdayOfMonth(parseInt(year, 10), 5, 0, 2);
  }

  function fathersDay(year) {
    return nthWeekdayOfMonth(parseInt(year, 10), 6, 0, 3);
  }

  function thanksgiving(year) {
    return nthWeekdayOfMonth(parseInt(year, 10), 11, 4, 4);
  }

  /* ------------------------------------------------------------------
   * Full 22-Holiday Season Builder per Year
   * ------------------------------------------------------------------ */
  var yearCache = {};

  function buildEntry(cfg, lunar) {
    var bStart = cfg.buildupStart || null;
    var bEnd = cfg.buildupEnd || null;
    if (bStart && bEnd && bStart > bEnd) {
      bStart = null;
      bEnd = null;
    }
    var pStart = cfg.peakStart;
    var pEnd = cfg.peakEnd;
    var rStart = cfg.returnStart || null;
    var rEnd = cfg.returnEnd || null;
    if (rStart && rEnd && rStart > rEnd) {
      rStart = null;
      rEnd = null;
    }
    var startDate = bStart || pStart;
    var endDate = rEnd || pEnd;
    return {
      id: cfg.id,
      tier: cfg.tier,
      nameEn: cfg.nameEn,
      nameVi: cfg.nameVi,
      year: cfg.year,
      holidayDate: cfg.holidayDate || pStart,
      startDate: startDate,
      endDate: endDate,
      buildupStart: bStart,
      buildupEnd: bEnd,
      peakStart: pStart,
      peakEnd: pEnd,
      returnStart: rStart,
      returnEnd: rEnd,
      buildup: bStart ? [bStart, bEnd] : null,
      peak: [pStart, pEnd],
      returnWindow: rStart ? [rStart, rEnd] : null,
      totalDays: diffDays(startDate, endDate) + 1,
      ongTaoDate: cfg.ongTaoDate || null,
      lunarYearNameVi: lunar.yearVi,
      lunarAnimalEn: lunar.animalEn
    };
  }

  function calendarForYear(year) {
    var y = parseInt(year, 10);
    if (isNaN(y)) y = hanoiNow().year;
    if (yearCache.hasOwnProperty(y)) return yearCache[y].slice();

    var lun = lunarForYear(y);
    var tetDate = lun.tet;
    var hkDate = lun.hungKings;
    var maDate = lun.midAutumn;
    var easterDate = easter(y);
    var mDay = mothersDay(y);
    var fDay = fathersDay(y);
    var tgDate = thanksgiving(y);

    var list = [
      buildEntry({
        id: "solar_new_year",
        tier: 1,
        nameEn: "Solar New Year",
        nameVi: "T\u1ebft D\u01b0\u01a1ng L\u1ecbch",
        year: y,
        holidayDate: makeYmd(y, 1, 1),
        buildupStart: makeYmd(y - 1, 12, 27),
        buildupEnd: makeYmd(y - 1, 12, 31),
        peakStart: makeYmd(y, 1, 1),
        peakEnd: makeYmd(y, 1, 2),
        returnStart: makeYmd(y, 1, 3),
        returnEnd: makeYmd(y, 1, 6)
      }, lun),

      buildEntry({
        id: "tet",
        tier: 1,
        nameEn: "Lunar New Year (T\u1ebft)",
        nameVi: "T\u1ebft Nguy\u00ean \u0110\u00e1n",
        year: y,
        holidayDate: tetDate,
        ongTaoDate: lun.ongTao,
        buildupStart: addDays(tetDate, -14),
        buildupEnd: addDays(tetDate, -2),
        peakStart: addDays(tetDate, -1),
        peakEnd: addDays(tetDate, 4),
        returnStart: addDays(tetDate, 5),
        returnEnd: addDays(tetDate, 11)
      }, lun),

      buildEntry({
        id: "valentines",
        tier: 3,
        nameEn: "Valentine's & Kindness Day",
        nameVi: "Ng\u00e0y Trao G\u1eedi Y\u00eau Th\u01b0\u01a1ng 14/2",
        year: y,
        holidayDate: makeYmd(y, 2, 14),
        buildupStart: makeYmd(y, 2, 12),
        buildupEnd: makeYmd(y, 2, 13),
        peakStart: makeYmd(y, 2, 14),
        peakEnd: makeYmd(y, 2, 14)
      }, lun),

      buildEntry({
        id: "womens_day_intl",
        tier: 2,
        nameEn: "International Women's Day",
        nameVi: "Qu\u1ed1c t\u1ebf Ph\u1ee5 n\u1eef 8/3",
        year: y,
        holidayDate: makeYmd(y, 3, 8),
        buildupStart: makeYmd(y, 3, 2),
        buildupEnd: makeYmd(y, 3, 6),
        peakStart: makeYmd(y, 3, 7),
        peakEnd: makeYmd(y, 3, 8)
      }, lun),

      buildEntry({
        id: "st_patricks",
        tier: 3,
        nameEn: "St. Patrick's Day",
        nameVi: "L\u1ec5 Th\u00e1nh Patrick 17/3",
        year: y,
        holidayDate: makeYmd(y, 3, 17),
        buildupStart: makeYmd(y, 3, 15),
        buildupEnd: makeYmd(y, 3, 16),
        peakStart: makeYmd(y, 3, 17),
        peakEnd: makeYmd(y, 3, 17)
      }, lun),

      buildEntry({
        id: "easter",
        tier: 3,
        nameEn: "Easter Sunday",
        nameVi: "L\u1ec5 Ph\u1ee5c Sinh",
        year: y,
        holidayDate: easterDate,
        buildupStart: addDays(easterDate, -4),
        buildupEnd: addDays(easterDate, -1),
        peakStart: easterDate,
        peakEnd: easterDate
      }, lun),

      buildEntry({
        id: "hung_kings",
        tier: 2,
        nameEn: "Hung Kings' Commemoration",
        nameVi: "Gi\u1ed7 T\u1ed5 H\u00f9ng V\u01b0\u01a1ng 10/3",
        year: y,
        holidayDate: hkDate,
        buildupStart: addDays(hkDate, -4),
        buildupEnd: addDays(hkDate, -1),
        peakStart: hkDate,
        peakEnd: hkDate
      }, lun),

      buildEntry({
        id: "earth_day",
        tier: 3,
        nameEn: "Earth Day",
        nameVi: "Ng\u00e0y Tr\u00e1i \u0110\u1ea5t 22/4",
        year: y,
        holidayDate: makeYmd(y, 4, 22),
        buildupStart: makeYmd(y, 4, 20),
        buildupEnd: makeYmd(y, 4, 21),
        peakStart: makeYmd(y, 4, 22),
        peakEnd: makeYmd(y, 4, 22)
      }, lun),

      buildEntry({
        id: "reunification_labour",
        tier: 2,
        nameEn: "Reunification & Labour Day",
        nameVi: "Ng\u00e0y Th\u1ed1ng nh\u1ea5t & Qu\u1ed1c t\u1ebf Lao \u0111\u1ed9ng 30/4 \u2013 1/5",
        year: y,
        holidayDate: makeYmd(y, 4, 30),
        buildupStart: makeYmd(y, 4, 25),
        buildupEnd: makeYmd(y, 4, 29),
        peakStart: makeYmd(y, 4, 30),
        peakEnd: makeYmd(y, 5, 1)
      }, lun),

      buildEntry({
        id: "mothers_day",
        tier: 3,
        nameEn: "Mother's Day",
        nameVi: "Ng\u00e0y c\u1ee7a M\u1eb9",
        year: y,
        holidayDate: mDay,
        buildupStart: addDays(mDay, -3),
        buildupEnd: addDays(mDay, -1),
        peakStart: mDay,
        peakEnd: mDay
      }, lun),

      buildEntry({
        id: "childrens_day",
        tier: 2,
        nameEn: "International Children's Day",
        nameVi: "Qu\u1ed1c t\u1ebf Thi\u1ebfu nhi 1/6",
        year: y,
        holidayDate: makeYmd(y, 6, 1),
        buildupStart: makeYmd(y, 5, 25),
        buildupEnd: makeYmd(y, 5, 30),
        peakStart: makeYmd(y, 5, 31),
        peakEnd: makeYmd(y, 6, 1)
      }, lun),

      buildEntry({
        id: "fathers_day",
        tier: 3,
        nameEn: "Father's Day",
        nameVi: "Ng\u00e0y c\u1ee7a Cha",
        year: y,
        holidayDate: fDay,
        buildupStart: addDays(fDay, -3),
        buildupEnd: addDays(fDay, -1),
        peakStart: fDay,
        peakEnd: fDay
      }, lun),

      buildEntry({
        id: "vn_family_day",
        tier: 3,
        nameEn: "Vietnamese Family Day",
        nameVi: "Ng\u00e0y Gia \u0111\u00ecnh Vi\u1ec7t Nam 28/6",
        year: y,
        holidayDate: makeYmd(y, 6, 28),
        buildupStart: makeYmd(y, 6, 25),
        buildupEnd: makeYmd(y, 6, 27),
        peakStart: makeYmd(y, 6, 28),
        peakEnd: makeYmd(y, 6, 28)
      }, lun),

      buildEntry({
        id: "us_independence",
        tier: 3,
        nameEn: "US Independence & ELA Heritage",
        nameVi: "Qu\u1ed1c kh\u00e1nh M\u1ef9 4/7",
        year: y,
        holidayDate: makeYmd(y, 7, 4),
        buildupStart: makeYmd(y, 7, 2),
        buildupEnd: makeYmd(y, 7, 3),
        peakStart: makeYmd(y, 7, 4),
        peakEnd: makeYmd(y, 7, 4)
      }, lun),

      buildEntry({
        id: "vn_national_day",
        tier: 2,
        nameEn: "Vietnam National Day",
        nameVi: "Qu\u1ed1c kh\u00e1nh Vi\u1ec7t Nam 2/9",
        year: y,
        holidayDate: makeYmd(y, 9, 2),
        buildupStart: makeYmd(y, 8, 28),
        buildupEnd: makeYmd(y, 9, 1),
        peakStart: makeYmd(y, 9, 2),
        peakEnd: makeYmd(y, 9, 2)
      }, lun),

      buildEntry({
        id: "khai_giang",
        tier: 2,
        nameEn: "Back to School (Khai Gi\u1ea3ng)",
        nameVi: "Ng\u00e0y Khai Gi\u1ea3ng 5/9",
        year: y,
        holidayDate: makeYmd(y, 9, 5),
        buildupStart: makeYmd(y, 9, 3),
        buildupEnd: makeYmd(y, 9, 4),
        peakStart: makeYmd(y, 9, 5),
        peakEnd: makeYmd(y, 9, 5),
        returnStart: makeYmd(y, 9, 6),
        returnEnd: makeYmd(y, 9, 10)
      }, lun),

      buildEntry({
        id: "mid_autumn",
        tier: 1,
        nameEn: "Mid-Autumn Lantern Festival",
        nameVi: "T\u1ebft Trung Thu",
        year: y,
        holidayDate: maDate,
        buildupStart: maxYmd(makeYmd(y, 9, 6), addDays(maDate, -12)),
        buildupEnd: addDays(maDate, -2),
        peakStart: maxYmd(makeYmd(y, 9, 6), addDays(maDate, -1)),
        peakEnd: maDate
      }, lun),

      buildEntry({
        id: "vn_womens_day",
        tier: 2,
        nameEn: "Vietnamese Women's Day",
        nameVi: "Ng\u00e0y Ph\u1ee5 n\u1eef Vi\u1ec7t Nam 20/10",
        year: y,
        holidayDate: makeYmd(y, 10, 20),
        buildupStart: makeYmd(y, 10, 14),
        buildupEnd: makeYmd(y, 10, 18),
        peakStart: makeYmd(y, 10, 19),
        peakEnd: makeYmd(y, 10, 20)
      }, lun),

      buildEntry({
        id: "halloween",
        tier: 1,
        nameEn: "Halloween",
        nameVi: "L\u1ec5 h\u1ed9i Halloween 31/10",
        year: y,
        holidayDate: makeYmd(y, 10, 31),
        buildupStart: makeYmd(y, 10, 21),
        buildupEnd: makeYmd(y, 10, 29),
        peakStart: makeYmd(y, 10, 30),
        peakEnd: makeYmd(y, 10, 31)
      }, lun),

      buildEntry({
        id: "vn_teachers_day",
        tier: 2,
        nameEn: "Vietnamese Teachers' Day",
        nameVi: "Ng\u00e0y Nh\u00e0 gi\u00e1o Vi\u1ec7t Nam 20/11",
        year: y,
        holidayDate: makeYmd(y, 11, 20),
        buildupStart: makeYmd(y, 11, 13),
        buildupEnd: makeYmd(y, 11, 18),
        peakStart: makeYmd(y, 11, 19),
        peakEnd: makeYmd(y, 11, 20)
      }, lun),

      buildEntry({
        id: "thanksgiving",
        tier: 3,
        nameEn: "Thanksgiving",
        nameVi: "L\u1ec5 T\u1ea1 \u01a0n",
        year: y,
        holidayDate: tgDate,
        buildupStart: maxYmd(makeYmd(y, 11, 21), addDays(tgDate, -4)),
        buildupEnd: addDays(tgDate, -1),
        peakStart: tgDate,
        peakEnd: addDays(tgDate, 1)
      }, lun),

      buildEntry({
        id: "christmas",
        tier: 1,
        nameEn: "Christmas Season",
        nameVi: "M\u00f9a Gi\u00e1ng Sinh",
        year: y,
        holidayDate: makeYmd(y, 12, 25),
        buildupStart: makeYmd(y, 12, 10),
        buildupEnd: makeYmd(y, 12, 23),
        peakStart: makeYmd(y, 12, 24),
        peakEnd: makeYmd(y, 12, 25),
        returnStart: makeYmd(y, 12, 26),
        returnEnd: makeYmd(y, 12, 26)
      }, lun)
    ];

    list.sort(function (a, b) {
      return a.holidayDate < b.holidayDate ? -1 : (a.holidayDate > b.holidayDate ? 1 : (a.tier - b.tier));
    });

    yearCache[y] = list;
    return list.slice();
  }

  var PHASE_RANK = { peak: 3, "return": 2, buildup: 1 };

  function evaluateEntryOnDate(entry, ymd) {
    if (ymd < entry.startDate || ymd > entry.endDate) return null;
    var phase = null;
    if (ymd >= entry.peakStart && ymd <= entry.peakEnd) {
      phase = "peak";
    } else if (entry.returnStart && ymd >= entry.returnStart && ymd <= entry.returnEnd) {
      phase = "return";
    } else if (entry.buildupStart && ymd >= entry.buildupStart && ymd <= entry.buildupEnd) {
      phase = "buildup";
    }
    if (!phase) return null;

    var daysToPeak = phase === "buildup" ? Math.max(1, diffDays(ymd, entry.holidayDate)) : 0;
    var dayOfSeason = Math.max(1, diffDays(entry.startDate, ymd) + 1);
    var isOngTaoWeek = !!(entry.id === "tet" && phase === "buildup" && entry.ongTaoDate && ymd >= entry.ongTaoDate);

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
      isOngTaoWeek: isOngTaoWeek,
      ongTaoDate: entry.ongTaoDate,
      lunarYearNameVi: entry.lunarYearNameVi,
      lunarAnimalEn: entry.lunarAnimalEn
    };
  }

  function compareCandidates(a, b) {
    if (a.tier !== b.tier) return a.tier - b.tier;
    var pa = PHASE_RANK[a.phase] || 0;
    var pb = PHASE_RANK[b.phase] || 0;
    if (pa !== pb) return pb - pa;
    if (a.daysToPeak !== b.daysToPeak) return a.daysToPeak - b.daysToPeak;
    return a.holidayDate < b.holidayDate ? -1 : (a.holidayDate > b.holidayDate ? 1 : 0);
  }

  function resolveDate(ymdStr) {
    var ymd = ymdStr ? String(ymdStr).slice(0, 10) : hanoiNow().ymd;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
    var y = parseInt(ymd.slice(0, 4), 10);
    var pools = [calendarForYear(y - 1), calendarForYear(y), calendarForYear(y + 1)];
    var hits = [];
    var p, i, cand;
    for (p = 0; p < pools.length; p++) {
      for (i = 0; i < pools[p].length; i++) {
        cand = evaluateEntryOnDate(pools[p][i], ymd);
        if (cand) hits.push(cand);
      }
    }
    if (!hits.length) return null;
    hits.sort(compareCandidates);
    var win = hits[0];
    win.matches = hits;
    return win;
  }

  function entryForHoliday(id, aroundYmd) {
    var ymd = aroundYmd && /^\d{4}-\d{2}-\d{2}$/.test(aroundYmd) ? aroundYmd : hanoiNow().ymd;
    var y = parseInt(ymd.slice(0, 4), 10);
    var years = [y, y + 1, y - 1];
    var fallback = null;
    var yi, list, i, e;
    for (yi = 0; yi < years.length; yi++) {
      list = calendarForYear(years[yi]);
      for (i = 0; i < list.length; i++) {
        e = list[i];
        if (e.id !== id) continue;
        if (!fallback) fallback = e;
        if (ymd >= e.startDate && ymd <= e.endDate) return e;
        if (e.endDate >= ymd && years[yi] >= y) return e;
      }
    }
    return fallback;
  }

  root.HEC_HOLIDAY_CALENDAR = {
    IDS: CANONICAL_IDS,
    LUNAR_TABLE: LUNAR_TABLE,
    lunarForYear: lunarForYear,
    easter: easter,
    mothersDay: mothersDay,
    fathersDay: fathersDay,
    thanksgiving: thanksgiving,
    hanoiNow: hanoiNow,
    addDays: addDays,
    diffDays: diffDays,
    calendarForYear: calendarForYear,
    resolveDate: resolveDate,
    entryForHoliday: entryForHoliday
  };
})(typeof window !== "undefined" ? window : this);

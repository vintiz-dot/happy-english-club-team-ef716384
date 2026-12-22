/**
 * Reception TV Holiday Worlds: Hanoi (UTC+7) calendar resolver, 22-holiday
 * season map, and live preview URL builders for Admin > Reception > The screen.
 *
 * Mirrors public/reception-tv/holidays/holidays-calendar.js (tested for exact
 * date-by-date parity across 2026..2028 by scripts/pgtest/reception-holidays.test.mjs).
 * Pure TypeScript with zero runtime dependencies.
 */

export type HolidayId =
  | "christmas"
  | "solar_new_year"
  | "tet"
  | "valentines"
  | "womens_day_intl"
  | "st_patricks"
  | "easter"
  | "hung_kings"
  | "earth_day"
  | "reunification_labour"
  | "mothers_day"
  | "childrens_day"
  | "fathers_day"
  | "vn_family_day"
  | "us_independence"
  | "vn_national_day"
  | "khai_giang"
  | "mid_autumn"
  | "vn_womens_day"
  | "halloween"
  | "vn_teachers_day"
  | "thanksgiving";

export type HolidayTier = 1 | 2 | 3;
export type HolidayPhase = "buildup" | "peak" | "return";
export type HolidayGroup = "winter" | "spring" | "summer" | "autumn" | "harvest";

export interface HolidayCatalogEntry {
  id: HolidayId;
  tier: HolidayTier;
  group: HolidayGroup;
  nameEn: string;
  nameVi: string;
  worldSummary: string;
  hasReturnPhase: boolean;
}

export interface HolidayWindow {
  id: HolidayId;
  tier: HolidayTier;
  group: HolidayGroup;
  nameEn: string;
  nameVi: string;
  worldSummary: string;
  hasReturnPhase: boolean;
  year: number;
  startYmd: string;
  endYmd: string;
  buildupStartYmd: string;
  buildupEndYmd: string;
  peakStartYmd: string;
  peakEndYmd: string;
  returnStartYmd: string | null;
  returnEndYmd: string | null;
  ongTaoYmd: string | null;
  lunarYearNameVi: string | null;
  lunarAnimalEn: string | null;
  windowShort: string;
  windowFull: string;
}

export interface ResolvedHoliday {
  window: HolidayWindow;
  id: HolidayId;
  tier: HolidayTier;
  phase: HolidayPhase;
  phaseLabel: string;
  dateYmd: string;
  daysToPeak: number;
  dayOfSeason: number;
  totalDays: number;
  isOngTaoWeek: boolean;
  overriddenIds: HolidayId[];
}

export const HOLIDAY_PHASE_LABEL: Record<HolidayPhase, string> = {
  buildup: "Build-up",
  peak: "Peak",
  return: "Return",
};

export const HOLIDAY_TIER_SHORT: Record<HolidayTier, string> = {
  1: "Tier 1 · Flagship",
  2: "Tier 2 · Major",
  3: "Tier 3 · Cultural",
};

export const HOLIDAY_GROUP_LABEL: Record<HolidayGroup, { title: string; subtitle: string }> = {
  winter: {
    title: "Winter & New Year Worlds",
    subtitle: "December to February · Christmas, Solar New Year, Tết Nguyên Đán & Khai Xuân, Kindness Day",
  },
  spring: {
    title: "Spring Cultural & Heritage Worlds",
    subtitle: "March to April · Quốc tế Phụ nữ 8/3, St. Patrick's, Easter, Giỗ Tổ Hùng Vương, Earth Day",
  },
  summer: {
    title: "Late-Spring & Summer Family Worlds",
    subtitle: "Late April to July · 30/4–1/5, Mother's Day, Thiếu nhi 1/6, Father's Day, Gia đình VN 28/6, American ELA 4/7",
  },
  autumn: {
    title: "Hanoi Autumn & Mid-Autumn Worlds",
    subtitle: "Late August to October · Quốc khánh 2/9, Khai Giảng 5/9, Tết Trung Thu, Phụ nữ VN 20/10",
  },
  harvest: {
    title: "Late-Autumn & Gratitude Worlds",
    subtitle: "Late October to November · Halloween Library, Nhà giáo VN 20/11, Thanksgiving",
  },
};

export const HOLIDAY_CATALOG: readonly HolidayCatalogEntry[] = [
  {
    id: "christmas",
    tier: 1,
    group: "winter",
    nameEn: "Christmas Season",
    nameVi: "Mùa Giáng Sinh",
    worldSummary: "Candlelit storybook hearth & living HEC tree of student ornaments",
    hasReturnPhase: true,
  },
  {
    id: "solar_new_year",
    tier: 1,
    group: "winter",
    nameEn: "Solar New Year",
    nameVi: "Tết Dương Lịch",
    worldSummary: "Midnight-to-dawn gala chronometer & monument of reading milestones",
    hasReturnPhase: true,
  },
  {
    id: "tet",
    tier: 1,
    group: "winter",
    nameEn: "Tết Nguyên Đán & Khai Xuân",
    nameVi: "Tết Nguyên Đán & Khai Xuân",
    worldSummary: "Three-act Hanoi spring courtyard, Câu Đối Đỏ, Hoa Đào & Lì Xì Tri Thức",
    hasReturnPhase: true,
  },
  {
    id: "valentines",
    tier: 3,
    group: "winter",
    nameEn: "Kindness & Family Love Day",
    nameVi: "Ngày Trao Gửi Yêu Thương 14/2",
    worldSummary: "Handwritten wax-sealed stationery desk celebrating family & classmate kindness",
    hasReturnPhase: false,
  },
  {
    id: "womens_day_intl",
    tier: 2,
    group: "spring",
    nameEn: "International Women's Day",
    nameVi: "Quốc tế Phụ nữ 8/3",
    worldSummary: "Hanoi botanical flower-salon spread honouring mothers, grandmothers & female teachers",
    hasReturnPhase: false,
  },
  {
    id: "st_patricks",
    tier: 3,
    group: "spring",
    nameEn: "St. Patrick's Literary Day",
    nameVi: "Ngày Văn hóa & Thành ngữ Tiếng Anh 17/3",
    worldSummary: "Emerald folklore & English idiom curiosity cabinet",
    hasReturnPhase: false,
  },
  {
    id: "easter",
    tier: 3,
    group: "spring",
    nameEn: "Easter & Spring Renewal",
    nameVi: "Lễ Phục Sinh & Mùa Xuân Mới",
    worldSummary: "Sunlit conservatory arch & painted story-egg promenade",
    hasReturnPhase: false,
  },
  {
    id: "hung_kings",
    tier: 2,
    group: "spring",
    nameEn: "Hung Kings' Commemoration",
    nameVi: "Giỗ Tổ Hùng Vương 10/3 ÂL",
    worldSummary: "Đông Sơn Trống Đồng & Chim Lạc bronze medallion — Vietnamese roots, global wings",
    hasReturnPhase: false,
  },
  {
    id: "earth_day",
    tier: 3,
    group: "spring",
    nameEn: "Earth Day",
    nameVi: "Ngày Trái Đất 22/4",
    worldSummary: "Orbital blue-marble observatory & young naturalists' Common Core field journal",
    hasReturnPhase: false,
  },
  {
    id: "reunification_labour",
    tier: 2,
    group: "summer",
    nameEn: "Reunification & Labour Day Break",
    nameVi: "Kỳ nghỉ Lễ 30/4 & 1/5",
    worldSummary: "Vintage Vietnamese golden-hour travel postcard & holiday English travel phrases",
    hasReturnPhase: false,
  },
  {
    id: "mothers_day",
    tier: 3,
    group: "summer",
    nameEn: "Mother's Day",
    nameVi: "Ngày của Mẹ",
    worldSummary: "Intimate open storybook & bedside reading lamp honouring a mother's quiet patience",
    hasReturnPhase: false,
  },
  {
    id: "childrens_day",
    tier: 2,
    group: "summer",
    nameEn: "International Children's Day",
    nameVi: "Quốc tế Thiếu nhi 1/6",
    worldSummary: "Grand sky-atlas of hot-air balloons carrying student voices into summer clouds",
    hasReturnPhase: false,
  },
  {
    id: "fathers_day",
    tier: 3,
    group: "summer",
    nameEn: "Father's Day",
    nameVi: "Ngày của Cha",
    worldSummary: "Harbour lighthouse & navigator's brass study thanking dads waiting at pick-up",
    hasReturnPhase: false,
  },
  {
    id: "vn_family_day",
    tier: 3,
    group: "summer",
    nameEn: "Vietnamese Family Day",
    nameVi: "Ngày Gia đình Việt Nam 28/6",
    worldSummary: "Warm Hanoi evening hearth window & three-generation learning tribute",
    hasReturnPhase: false,
  },
  {
    id: "us_independence",
    tier: 3,
    group: "summer",
    nameEn: "American ELA Heritage Day",
    nameVi: "Ngày Di sản Ngữ văn Hoa Kỳ 4/7",
    worldSummary: "Washington, D.C. reading room & star-spangled literary almanac",
    hasReturnPhase: false,
  },
  {
    id: "vn_national_day",
    tier: 2,
    group: "autumn",
    nameEn: "Vietnam National Day",
    nameVi: "Quốc khánh 2/9",
    worldSummary: "Hanoi autumn sunlight colonnade & golden star banner",
    hasReturnPhase: false,
  },
  {
    id: "khai_giang",
    tier: 2,
    group: "autumn",
    nameEn: "National School Opening",
    nameVi: "Ngày Khai Giảng 5/9",
    worldSummary: "Slate-green chalkboard, ringing brass school bell & Chapter-One ribbon",
    hasReturnPhase: true,
  },
  {
    id: "mid_autumn",
    tier: 1,
    group: "autumn",
    nameEn: "Mid-Autumn Lantern Festival",
    nameVi: "Tết Trung Thu 15/8 ÂL",
    worldSummary: "Moonlit Hanoi rooftops & glowing Đèn Ông Sao star-lantern procession",
    hasReturnPhase: false,
  },
  {
    id: "vn_womens_day",
    tier: 2,
    group: "autumn",
    nameEn: "Vietnamese Women's Day",
    nameVi: "Ngày Phụ nữ Việt Nam 20/10",
    worldSummary: "Hanoi October cúc họa mi daisy & silk poetry scroll for mothers and grandmothers",
    hasReturnPhase: false,
  },
  {
    id: "halloween",
    tier: 1,
    group: "harvest",
    nameEn: "Halloween Enchanted Library",
    nameVi: "Lễ hội Hóa trang Halloween 31/10",
    worldSummary: "Storybook midnight library, wizard-hat Pip, friendly pumpkins & English riddles",
    hasReturnPhase: false,
  },
  {
    id: "vn_teachers_day",
    tier: 2,
    group: "harvest",
    nameEn: "Vietnamese Teachers' Day",
    nameVi: "Ngày Nhà giáo Việt Nam 20/11",
    worldSummary: "Golden fountain-pen & Người Lái Đò Tri Thức mentorship honour roll",
    hasReturnPhase: false,
  },
  {
    id: "thanksgiving",
    tier: 3,
    group: "harvest",
    nameEn: "Thanksgiving & Community Gratitude",
    nameVi: "Lễ Tạ Ơn & Tri Ân Cộng Đồng",
    worldSummary: "Autumn harvest long-table & golden maple gratitude ledger",
    hasReturnPhase: false,
  },
];

interface LunarYearRow {
  tet: string;
  ongTao: string;
  hungKings: string;
  midAutumn: string;
  lunarYearNameVi: string;
  lunarAnimalEn: string;
}

/** Vietnamese (UTC+7 Hanoi meridian) astronomical lunar table for 2025..2035. */
const LUNAR_TABLE: Record<number, LunarYearRow> = {
  2025: {
    ongTao: "2025-01-22",
    tet: "2025-01-29",
    hungKings: "2025-04-07",
    midAutumn: "2025-10-06",
    lunarYearNameVi: "Ất Tỵ",
    lunarAnimalEn: "Snake",
  },
  2026: {
    ongTao: "2026-02-10",
    tet: "2026-02-17",
    hungKings: "2026-04-26",
    midAutumn: "2026-09-25",
    lunarYearNameVi: "Bính Ngọ",
    lunarAnimalEn: "Horse",
  },
  2027: {
    ongTao: "2027-01-30",
    tet: "2027-02-06",
    hungKings: "2027-04-16",
    midAutumn: "2027-09-15",
    lunarYearNameVi: "Đinh Mùi",
    lunarAnimalEn: "Goat",
  },
  2028: {
    ongTao: "2028-01-19",
    tet: "2028-01-26",
    hungKings: "2028-04-04",
    midAutumn: "2028-10-03",
    lunarYearNameVi: "Mậu Thân",
    lunarAnimalEn: "Monkey",
  },
  2029: {
    ongTao: "2029-02-06",
    tet: "2029-02-13",
    hungKings: "2029-04-23",
    midAutumn: "2029-09-22",
    lunarYearNameVi: "Kỷ Dậu",
    lunarAnimalEn: "Rooster",
  },
  2030: {
    ongTao: "2030-01-26",
    tet: "2030-02-02",
    hungKings: "2030-04-12",
    midAutumn: "2030-09-12",
    lunarYearNameVi: "Canh Tuất",
    lunarAnimalEn: "Dog",
  },
  2031: {
    ongTao: "2031-01-16",
    tet: "2031-01-23",
    hungKings: "2031-04-01",
    midAutumn: "2031-10-01",
    lunarYearNameVi: "Tân Hợi",
    lunarAnimalEn: "Pig",
  },
  2032: {
    ongTao: "2032-02-04",
    tet: "2032-02-11",
    hungKings: "2032-04-19",
    midAutumn: "2032-09-19",
    lunarYearNameVi: "Nhâm Tý",
    lunarAnimalEn: "Rat",
  },
  2033: {
    ongTao: "2033-01-23",
    tet: "2033-01-31",
    hungKings: "2033-04-09",
    midAutumn: "2033-09-08",
    lunarYearNameVi: "Quý Sửu",
    lunarAnimalEn: "Buffalo",
  },
  2034: {
    ongTao: "2034-02-11",
    tet: "2034-02-19",
    hungKings: "2034-04-28",
    midAutumn: "2034-09-26",
    lunarYearNameVi: "Giáp Dần",
    lunarAnimalEn: "Tiger",
  },
  2035: {
    ongTao: "2035-01-31",
    tet: "2035-02-08",
    hungKings: "2035-04-17",
    midAutumn: "2035-09-16",
    lunarYearNameVi: "Ất Mão",
    lunarAnimalEn: "Cat",
  },
};

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function ymd(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function parseYmdUtc(s: string): number {
  const [y, m, d] = s.split("-").map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

export function addDaysYmd(s: string, delta: number): string {
  const dt = new Date(parseYmdUtc(s) + delta * 86400000);
  return ymd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function diffDaysYmd(fromYmd: string, toYmd: string): number {
  return Math.round((parseYmdUtc(toYmd) - parseYmdUtc(fromYmd)) / 86400000);
}

/** Current date in Hanoi (UTC+7) formatted as YYYY-MM-DD. */
export function hanoiTodayYmd(nowMs = Date.now()): string {
  const d = new Date(nowMs + 7 * 3600 * 1000);
  return ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/** Anonymous Gregorian Easter Sunday for `year`. */
export function easterSundayYmd(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return ymd(year, month, day);
}

/** Nth weekday of a month (`weekday`: 0 = Sun .. 6 = Sat, `nth`: 1-based). */
function nthWeekdayOfMonthYmd(year: number, month: number, weekday: number, nth: number): string {
  const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const day = 1 + ((weekday - firstDow + 7) % 7) + (nth - 1) * 7;
  return ymd(year, month, day);
}

export function mothersDayYmd(year: number): string {
  return nthWeekdayOfMonthYmd(year, 5, 0, 2); // 2nd Sunday of May
}

export function fathersDayYmd(year: number): string {
  return nthWeekdayOfMonthYmd(year, 6, 0, 3); // 3rd Sunday of June
}

export function thanksgivingYmd(year: number): string {
  return nthWeekdayOfMonthYmd(year, 11, 4, 4); // 4th Thursday of November
}

/** House-style Hanoi date range ("10–26 Dec", "23 Jan – 17 Feb", "27 Dec 2026 – 6 Jan 2027"). */
export function formatHolidayRange(startYmd: string, endYmd: string, includeYear = false): string {
  const [y1, m1, d1] = startYmd.split("-").map(Number);
  const [y2, m2, d2] = endYmd.split("-").map(Number);
  const mon1 = MONTHS_SHORT[(m1 || 1) - 1];
  const mon2 = MONTHS_SHORT[(m2 || 1) - 1];
  if (y1 === y2 && m1 === m2) {
    const base = d1 === d2 ? `${d1} ${mon1}` : `${d1}–${d2} ${mon1}`;
    return includeYear ? `${base} ${y1}` : base;
  }
  if (y1 === y2) {
    const base = `${d1} ${mon1} – ${d2} ${mon2}`;
    return includeYear ? `${base} ${y1}` : base;
  }
  return includeYear ? `${d1} ${mon1} ${y1} – ${d2} ${mon2} ${y2}` : `${d1} ${mon1} – ${d2} ${mon2}`;
}

function getLunarRow(year: number): LunarYearRow {
  if (LUNAR_TABLE[year]) return LUNAR_TABLE[year];
  const clamped = Math.max(2025, Math.min(2035, year));
  return LUNAR_TABLE[clamped];
}

function byId(id: HolidayId): HolidayCatalogEntry {
  const found = HOLIDAY_CATALOG.find((c) => c.id === id);
  if (!found) throw new Error(`Unknown holiday id: ${id}`);
  return found;
}

function makeWindow(
  id: HolidayId,
  year: number,
  buildupStartYmd: string,
  buildupEndYmd: string,
  peakStartYmd: string,
  peakEndYmd: string,
  returnStartYmd: string | null = null,
  returnEndYmd: string | null = null,
  extra?: { ongTaoYmd?: string | null; lunarYearNameVi?: string | null; lunarAnimalEn?: string | null },
): HolidayWindow {
  const meta = byId(id);
  const startYmd = buildupStartYmd;
  const endYmd = returnEndYmd || peakEndYmd;
  return {
    ...meta,
    year,
    startYmd,
    endYmd,
    buildupStartYmd,
    buildupEndYmd,
    peakStartYmd,
    peakEndYmd,
    returnStartYmd,
    returnEndYmd,
    ongTaoYmd: extra?.ongTaoYmd ?? null,
    lunarYearNameVi: extra?.lunarYearNameVi ?? null,
    lunarAnimalEn: extra?.lunarAnimalEn ?? null,
    windowShort: formatHolidayRange(startYmd, endYmd, false),
    windowFull: formatHolidayRange(startYmd, endYmd, true),
  };
}

/**
 * Builds all 22 canonical holiday windows for `year` (in chronological order).
 * Note: `solar_new_year` for `year` starts `(year - 1)-12-27` and ends `year-01-06`.
 */
export function calendarForYear(year: number): HolidayWindow[] {
  const lunar = getLunarRow(year);
  const easter = easterSundayYmd(year);
  const mothers = mothersDayYmd(year);
  const fathers = fathersDayYmd(year);
  const thanks = thanksgivingYmd(year);

  const midAutumnBuildupStart =
    addDaysYmd(lunar.midAutumn, -12) > ymd(year, 9, 6)
      ? addDaysYmd(lunar.midAutumn, -12)
      : ymd(year, 9, 6);

  const thanksBuildupStart =
    addDaysYmd(thanks, -4) > ymd(year, 11, 21)
      ? addDaysYmd(thanks, -4)
      : ymd(year, 11, 21);

  const windows: HolidayWindow[] = [
    makeWindow(
      "solar_new_year",
      year,
      ymd(year - 1, 12, 27),
      ymd(year - 1, 12, 31),
      ymd(year, 1, 1),
      ymd(year, 1, 2),
      ymd(year, 1, 3),
      ymd(year, 1, 6),
    ),
    makeWindow(
      "tet",
      year,
      addDaysYmd(lunar.tet, -14),
      addDaysYmd(lunar.tet, -2),
      addDaysYmd(lunar.tet, -1),
      addDaysYmd(lunar.tet, 4),
      addDaysYmd(lunar.tet, 5),
      addDaysYmd(lunar.tet, 11),
      {
        ongTaoYmd: lunar.ongTao,
        lunarYearNameVi: lunar.lunarYearNameVi,
        lunarAnimalEn: lunar.lunarAnimalEn,
      },
    ),
    makeWindow("valentines", year, ymd(year, 2, 12), ymd(year, 2, 13), ymd(year, 2, 14), ymd(year, 2, 14)),
    makeWindow("womens_day_intl", year, ymd(year, 3, 2), ymd(year, 3, 6), ymd(year, 3, 7), ymd(year, 3, 8)),
    makeWindow("st_patricks", year, ymd(year, 3, 15), ymd(year, 3, 16), ymd(year, 3, 17), ymd(year, 3, 17)),
    makeWindow("easter", year, addDaysYmd(easter, -4), addDaysYmd(easter, -1), easter, easter),
    makeWindow(
      "hung_kings",
      year,
      addDaysYmd(lunar.hungKings, -4),
      addDaysYmd(lunar.hungKings, -1),
      lunar.hungKings,
      lunar.hungKings,
    ),
    makeWindow("earth_day", year, ymd(year, 4, 20), ymd(year, 4, 21), ymd(year, 4, 22), ymd(year, 4, 22)),
    makeWindow(
      "reunification_labour",
      year,
      ymd(year, 4, 25),
      ymd(year, 4, 29),
      ymd(year, 4, 30),
      ymd(year, 5, 1),
    ),
    makeWindow("mothers_day", year, addDaysYmd(mothers, -3), addDaysYmd(mothers, -1), mothers, mothers),
    makeWindow("childrens_day", year, ymd(year, 5, 25), ymd(year, 5, 30), ymd(year, 5, 31), ymd(year, 6, 1)),
    makeWindow("fathers_day", year, addDaysYmd(fathers, -3), addDaysYmd(fathers, -1), fathers, fathers),
    makeWindow("vn_family_day", year, ymd(year, 6, 25), ymd(year, 6, 27), ymd(year, 6, 28), ymd(year, 6, 28)),
    makeWindow("us_independence", year, ymd(year, 7, 2), ymd(year, 7, 3), ymd(year, 7, 4), ymd(year, 7, 4)),
    makeWindow("vn_national_day", year, ymd(year, 8, 28), ymd(year, 9, 1), ymd(year, 9, 2), ymd(year, 9, 2)),
    makeWindow(
      "khai_giang",
      year,
      ymd(year, 9, 3),
      ymd(year, 9, 4),
      ymd(year, 9, 5),
      ymd(year, 9, 5),
      ymd(year, 9, 6),
      ymd(year, 9, 10),
    ),
    makeWindow(
      "mid_autumn",
      year,
      midAutumnBuildupStart,
      addDaysYmd(lunar.midAutumn, -2),
      addDaysYmd(lunar.midAutumn, -1),
      lunar.midAutumn,
    ),
    makeWindow("vn_womens_day", year, ymd(year, 10, 14), ymd(year, 10, 18), ymd(year, 10, 19), ymd(year, 10, 20)),
    makeWindow("halloween", year, ymd(year, 10, 21), ymd(year, 10, 29), ymd(year, 10, 30), ymd(year, 10, 31)),
    makeWindow("vn_teachers_day", year, ymd(year, 11, 13), ymd(year, 11, 18), ymd(year, 11, 19), ymd(year, 11, 20)),
    makeWindow(
      "thanksgiving",
      year,
      thanksBuildupStart,
      addDaysYmd(thanks, -1),
      thanks,
      addDaysYmd(thanks, 1),
    ),
    makeWindow(
      "christmas",
      year,
      ymd(year, 12, 10),
      ymd(year, 12, 23),
      ymd(year, 12, 24),
      ymd(year, 12, 25),
      ymd(year, 12, 26),
      ymd(year, 12, 26),
    ),
  ];

  return windows.sort((a, b) => (a.startYmd < b.startYmd ? -1 : a.startYmd > b.startYmd ? 1 : a.tier - b.tier));
}

function phaseInWindow(w: HolidayWindow, dateYmd: string): HolidayPhase | null {
  if (dateYmd < w.startYmd || dateYmd > w.endYmd) return null;
  if (dateYmd >= w.peakStartYmd && dateYmd <= w.peakEndYmd) return "peak";
  if (w.returnStartYmd && w.returnEndYmd && dateYmd >= w.returnStartYmd && dateYmd <= w.returnEndYmd) return "return";
  if (dateYmd >= w.buildupStartYmd && dateYmd <= w.buildupEndYmd) return "buildup";
  return null;
}

const PHASE_RANK: Record<HolidayPhase, number> = {
  peak: 0,
  return: 1,
  buildup: 2,
};

/**
 * Resolves the active holiday (if any) on `dateYmd` (YYYY-MM-DD in Hanoi).
 * Overlap rule: lower `tier` wins (Tier 1 > Tier 2 > Tier 3); on equal tier,
 * `peak` beats `return` beats `buildup`.
 */
export function resolveHolidayForDate(dateYmd: string): ResolvedHoliday | null {
  const year = Number(dateYmd.slice(0, 4));
  if (!year || Number.isNaN(year)) return null;
  const candidates: { window: HolidayWindow; phase: HolidayPhase }[] = [];
  for (const y of [year - 1, year, year + 1]) {
    for (const w of calendarForYear(y)) {
      const ph = phaseInWindow(w, dateYmd);
      if (ph) candidates.push({ window: w, phase: ph });
    }
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => {
    if (a.window.tier !== b.window.tier) return a.window.tier - b.window.tier;
    return PHASE_RANK[a.phase] - PHASE_RANK[b.phase];
  });
  const best = candidates[0];
  const w = best.window;
  const daysToPeak = best.phase === "buildup" ? Math.max(0, diffDaysYmd(dateYmd, w.peakStartYmd)) : 0;
  const dayOfSeason = diffDaysYmd(w.startYmd, dateYmd) + 1;
  const totalDays = diffDaysYmd(w.startYmd, w.endYmd) + 1;
  const isOngTaoWeek =
    w.id === "tet" && !!w.ongTaoYmd && dateYmd >= w.ongTaoYmd && dateYmd <= w.buildupEndYmd;
  const overriddenIds = candidates
    .slice(1)
    .map((c) => c.window.id)
    .filter((id, idx, arr) => id !== w.id && arr.indexOf(id) === idx);

  return {
    window: w,
    id: w.id,
    tier: w.tier,
    phase: best.phase,
    phaseLabel: HOLIDAY_PHASE_LABEL[best.phase],
    dateYmd,
    daysToPeak,
    dayOfSeason,
    totalDays,
    isOngTaoWeek,
    overriddenIds,
  };
}

/** Returns the next `limit` upcoming holiday windows starting strictly after `dateYmd`. */
export function upcomingHolidays(dateYmd: string, limit = 4): HolidayWindow[] {
  const year = Number(dateYmd.slice(0, 4)) || 2026;
  const all = [...calendarForYear(year), ...calendarForYear(year + 1)];
  const active = resolveHolidayForDate(dateYmd);
  const out: HolidayWindow[] = [];
  const seen = new Set<string>();
  for (const w of all) {
    const key = `${w.id}:${w.year}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (w.startYmd > dateYmd && (!active || w.id !== active.id || w.year !== active.window.year)) {
      out.push(w);
      if (out.length >= limit) break;
    }
  }
  return out;
}

/**
 * Builds the 22-holiday rolling season map starting from the current/upcoming
 * cycle around `dateYmd` (or for an explicit `selectedYear` when chosen).
 */
export function seasonMapForYear(selectedYear: number, todayYmd: string): {
  window: HolidayWindow;
  status: "active" | "upcoming" | "past";
  activePhase: HolidayPhase | null;
}[] {
  const active = resolveHolidayForDate(todayYmd);
  return calendarForYear(selectedYear).map((w) => {
    const isActive = !!active && active.id === w.id && active.window.startYmd === w.startYmd;
    const status = isActive ? "active" : w.endYmd < todayYmd ? "past" : "upcoming";
    return {
      window: w,
      status,
      activePhase: isActive ? active!.phase : null,
    };
  });
}

/** 1-click Live Preview link opening the Reception TV display in demo mode on a bespoke holiday & phase. */
export function holidayPreviewUrl(id: HolidayId, phase: HolidayPhase = "peak"): string {
  return `/reception-tv/index.html?demo=1&holiday=${encodeURIComponent(id)}&phase=${encodeURIComponent(phase)}`;
}

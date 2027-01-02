// Calendar sync (owner, 11 Dec 2026): the calendar file (src/lib/calendarFeed/ics.ts, the same file the edge function
// calendar-feed runs as supabase/functions/_lib/calendar-ics.ts) and the addresses and words that add a link to a
// person's calendar app (src/lib/calendarFeed/add.ts). The database side is scripts/pgtest/calendar-feeds.test.mjs,
// the site's /cal/<token> function scripts/pgtest/calendar-link.test.mjs.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  FEED_TOKEN, SCHOOL, SITE, buildCalendar, calendarName, dayValue, escapeText, eventTitle, fold, hanoiToUtc, nameInFile, sameTag,
  sequenceOf, stamp, takesGzip, type Feed, type FeedEvent,
} from "../src/lib/calendarFeed/ics";
import {
  agoWords, classMessage, deviceOf, feedUrl, googleAddUrl, inAppBrowser, outlookAddUrl, pageUrl, webcalUrl,
} from "../src/lib/calendarFeed/add";

const repo = join(import.meta.dir, "..");
const read = (p: string) => readFileSync(join(repo, p), "utf8");
const T = "0123456789abcdef0123456789abcdef";
const NOW = Date.UTC(2026, 11, 11, 20, 0, 0);
const bytes = (s: string) => new TextEncoder().encode(s).length;

const lesson = (over: Partial<Extract<FeedEvent, { k: "lesson" }>> = {}): FeedEvent => ({
  k: "lesson", id: "a1", class: "Venus", date: "2026-12-12", start: "17:30", end: "19:00", off: false, teacher: "Victor", changed: 1797004800, ...over,
});
const homework = (over: Partial<Extract<FeedEvent, { k: "homework" }>> = {}): FeedEvent => ({
  k: "homework", id: "h1", class: "Venus", date: "2026-12-31", title: "Unit 3 review quiz", changed: 1797004800, ...over,
});
/** The file as logical lines (folds undone). */
const lines = (feed: Feed) => buildCalendar(feed, NOW).replace(/\r\n[ \t]/g, "").split("\r\n");
const block = (feed: Feed, uid: string) => {
  const all = lines(feed);
  const at = all.indexOf(`UID:${uid}`);
  return all.slice(all.lastIndexOf("BEGIN:VEVENT", at), all.indexOf("END:VEVENT", at) + 1);
};

describe("the same file on both sides", () => {
  test("the page's file and the edge function's file are one file", () => {
    expect(read("supabase/functions/_lib/calendar-ics.ts")).toBe(read("src/lib/calendarFeed/ics.ts"));
  });
  test("it imports nothing", () => {
    expect(read("src/lib/calendarFeed/ics.ts")).not.toMatch(/^\s*import\s/m);
  });
  test("the edge function writes the file with it and is open to a calendar app (no session)", () => {
    expect(read("supabase/functions/calendar-feed/index.ts")).toMatch(/from "\.\.\/_lib\/calendar-ics\.ts"/);
    expect(read("supabase/config.toml")).toMatch(/\[functions\.calendar-feed\]\nverify_jwt = false/);
  });
});

describe("a closed day", () => {
  const closed = (over = {}): FeedEvent => ({ k: "closed", id: "c1", date: "2026-12-31", name_vi: "Tết Dương lịch", name_en: "New Year", changed: 1797004800, ...over });
  test("is an all-day entry that blocks no time, in the link's own language", () => {
    const vi = block({ lang: "vi", events: [closed()] }, "closed-c1@hanoienglish.com");
    expect(vi).toContain("DTSTART;VALUE=DATE:20261231");
    expect(vi).toContain("DTEND;VALUE=DATE:20270101");
    expect(vi).toContain("TRANSP:TRANSPARENT");
    expect(vi).toContain("SUMMARY:Trung tâm nghỉ: Tết Dương lịch");
    expect(block({ lang: "en", events: [closed()] }, "closed-c1@hanoienglish.com")).toContain("SUMMARY:School closed: New Year");
  });
  test("nothing in it comes from the clock, and no class or child is named", () => {
    const feed: Feed = { lang: "en", events: [closed()] };
    expect(buildCalendar(feed, NOW)).toBe(buildCalendar(feed, NOW + 5_000_000));
    expect(buildCalendar(feed, NOW)).not.toMatch(/undefined|Homework|For:/);
  });
});

describe("times and days", () => {
  test("Hanoi time is written in UTC, seven hours earlier", () => {
    expect(hanoiToUtc("2026-12-12", "17:30")).toBe("20261212T103000Z");
    expect(hanoiToUtc("2026-12-12", "17:30:00")).toBe("20261212T103000Z");
  });
  test("an early lesson falls on the day before in UTC, and a year can turn", () => {
    expect(hanoiToUtc("2026-12-12", "06:00")).toBe("20261211T230000Z");
    expect(hanoiToUtc("2027-01-01", "05:15")).toBe("20261231T221500Z");
  });
  test("minutes can be added (the end of a lesson)", () => {
    expect(hanoiToUtc("2026-12-12", "17:30", 90)).toBe("20261212T120000Z");
  });
  test("what is not a date or a time gives nothing", () => {
    expect(hanoiToUtc("12/12/2026", "17:30")).toBe("");
    expect(hanoiToUtc("2026-12-12", "half past five")).toBe("");
    expect(dayValue("soon")).toBe("");
  });
  test("an all-day entry ends on the next day, across a month and a year", () => {
    expect(dayValue("2026-12-31")).toBe("20261231");
    expect(dayValue("2026-12-31", 1)).toBe("20270101");
  });
  test("a stamp", () => {
    expect(stamp(NOW)).toBe("20261211T200000Z");
  });
  test("an entry's version number only grows with its change time (minutes since 2020)", () => {
    expect(sequenceOf(Date.UTC(2020, 0, 1, 0, 1))).toBe(1);
    expect(sequenceOf(1797004800000)).toBe(3652800);
    expect(sequenceOf(1797008400000)).toBeGreaterThan(sequenceOf(1797004800000));
    expect(sequenceOf(1797004800000 + 59_000)).toBe(3652800);
    expect(sequenceOf(Date.UTC(2019, 5, 1))).toBe(0);
    expect(sequenceOf(NaN)).toBe(0);
    expect(sequenceOf(Date.UTC(2100, 0, 1))).toBeLessThan(2 ** 31);
  });
});

describe("text in a calendar line", () => {
  test("backslash, semicolon, comma and line breaks are escaped; control characters go", () => {
    expect(escapeText("a\\b; c, d\ne\r\nf\u0007")).toBe("a\\\\b\\; c\\, d\\ne\\nf");
  });
  test("a long line is folded at 75 bytes with a leading space, and unfolding gives it back", () => {
    const long = `SUMMARY:${"Hạn nộp bài tập: bài ôn tập số ba của lớp ".repeat(6)}`;
    const folded = fold(long);
    const parts = folded.split("\r\n");
    expect(parts.length).toBeGreaterThan(3);
    for (const p of parts) expect(bytes(p)).toBeLessThanOrEqual(75);
    for (const p of parts.slice(1)) expect(p.startsWith(" ")).toBe(true);
    expect(folded.replace(/\r\n /g, "")).toBe(long);
  });
  test("a Vietnamese letter is never cut in half", () => {
    const folded = fold(`X:${"ệ".repeat(100)}`);
    for (const p of folded.split("\r\n")) expect(new TextDecoder("utf-8", { fatal: true }).decode(new TextEncoder().encode(p))).toBe(p);
    expect(folded.replace(/\r\n /g, "")).toBe(`X:${"ệ".repeat(100)}`);
  });
  test("a short line is left alone", () => {
    expect(fold("VERSION:2.0")).toBe("VERSION:2.0");
  });
});

describe("the file", () => {
  const feed: Feed = { kind: "class", lang: "en", name: "Venus", events: [lesson(), homework()] };
  test("it is a calendar: CRLF line ends, the header a calendar app needs, one END", () => {
    const file = buildCalendar(feed, NOW);
    expect(file.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:")).toBe(true);
    expect(file.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(file.replace(/\r\n/g, "")).not.toMatch(/[\r\n]/);
    for (const l of file.split("\r\n")) expect(bytes(l)).toBeLessThanOrEqual(75);
    expect(lines(feed)).toEqual(expect.arrayContaining(["METHOD:PUBLISH", "X-WR-CALNAME:HEC Venus", "NAME:HEC Venus", "X-WR-TIMEZONE:Asia/Ho_Chi_Minh"]));
  });
  test("a lesson: its own id, UTC start and end, the class in the title, the teacher in the notes", () => {
    expect(block(feed, "lesson-a1@hanoienglish.com")).toEqual([
      "BEGIN:VEVENT", "UID:lesson-a1@hanoienglish.com", "DTSTAMP:20261211T160000Z", "LAST-MODIFIED:20261211T160000Z", "SEQUENCE:3652800",
      "DTSTART:20261212T103000Z", "DTEND:20261212T120000Z", `LOCATION:${SCHOOL}`, "TRANSP:OPAQUE",
      "SUMMARY:HEC Venus", "DESCRIPTION:Teacher: Victor", "STATUS:CONFIRMED", "END:VEVENT",
    ]);
  });
  test("a homework date: an all-day entry that does not block the day", () => {
    expect(block(feed, "homework-h1@hanoienglish.com")).toEqual([
      "BEGIN:VEVENT", "UID:homework-h1@hanoienglish.com", "DTSTAMP:20261211T160000Z", "LAST-MODIFIED:20261211T160000Z", "SEQUENCE:3652800",
      "DTSTART;VALUE=DATE:20261231", "DTEND;VALUE=DATE:20270101", "TRANSP:TRANSPARENT",
      "SUMMARY:Homework due: Unit 3 review quiz", `DESCRIPTION:Homework for Venus\\nOpen the app: ${SITE}`, "STATUS:CONFIRMED", "END:VEVENT",
    ]);
  });
  test("a cancelled lesson stays and says so; it is never sent as STATUS:CANCELLED (apps then drop it without a word)", () => {
    const off = block({ ...feed, events: [lesson({ off: true })] }, "lesson-a1@hanoienglish.com");
    expect(off).toContain("SUMMARY:Cancelled: HEC Venus");
    expect(off).toContain("TRANSP:TRANSPARENT");
    expect(off).toContain("DESCRIPTION:This lesson is cancelled.\\nTeacher: Victor");
    expect(buildCalendar({ ...feed, events: [lesson({ off: true })] }, NOW)).not.toMatch(/STATUS:CANCELLED/);
  });
  test("a moved lesson keeps its id, so it moves in the calendar instead of appearing twice", () => {
    const before = block(feed, "lesson-a1@hanoienglish.com");
    const after = block({ ...feed, events: [lesson({ date: "2026-12-14", start: "18:00", end: "19:30", changed: 1797008400 })] }, "lesson-a1@hanoienglish.com");
    expect(after[1]).toBe(before[1]);
    expect(after).toContain("DTSTART:20261214T110000Z");
    expect(after).toContain("LAST-MODIFIED:20261211T170000Z");
    expect(after).toContain("SEQUENCE:3652860");
  });
  test("a family's own children are named when the database sent their names, and only then", () => {
    const mine: Feed = { kind: "user", lang: "en", events: [lesson({ kids: ["An", "Bao"] }), homework({ kids: ["An"] }), lesson({ id: "a2", kids: null })] };
    expect(block(mine, "lesson-a1@hanoienglish.com")).toEqual(expect.arrayContaining(["SUMMARY:HEC Venus (An\\, Bao)", "DESCRIPTION:Teacher: Victor\\nFor: An\\, Bao"]));
    expect(block(mine, "homework-h1@hanoienglish.com")).toContain("SUMMARY:Homework due: Unit 3 review quiz (An)");
    expect(block(mine, "lesson-a2@hanoienglish.com")).toContain("SUMMARY:HEC Venus");
  });
  test("Vietnamese is the default, English when chosen", () => {
    const vi: Feed = { kind: "user", events: [lesson({ off: true }), homework()] };
    expect(lines(vi)).toEqual(expect.arrayContaining([
      "X-WR-CALNAME:Happy English Club (lịch học)", "SUMMARY:Nghỉ học: HEC Venus", "DESCRIPTION:Buổi học này được nghỉ.\\nGiáo viên: Victor",
      "SUMMARY:Hạn nộp bài tập: Unit 3 review quiz",
    ]));
    expect(calendarName({ kind: "user", lang: "en" })).toBe("Happy English Club (class calendar)");
    expect(calendarName({ kind: "class", name: " Venus ", lang: "vi" })).toBe("HEC Venus");
    expect(eventTitle(lesson(), "vi")).toBe("HEC Venus");
  });
  test("a lesson with no end, or an end before its start, is shown as 90 minutes rather than left out", () => {
    expect(block({ ...feed, events: [lesson({ end: "" })] }, "lesson-a1@hanoienglish.com")).toContain("DTEND:20261212T120000Z");
    expect(block({ ...feed, events: [lesson({ end: "17:00" })] }, "lesson-a1@hanoienglish.com")).toContain("DTEND:20261212T120000Z");
  });
  test("an entry without a real date, a second copy of an entry and anything that is not an entry are left out", () => {
    const odd = { kind: "class", lang: "en", name: "Venus", events: [lesson(), lesson(), lesson({ id: "bad", date: "" }), homework({ id: "nodate", date: "x" }), null, { k: "party", id: "p" }] } as unknown as Feed;
    expect(lines(odd).filter((l) => l === "BEGIN:VEVENT").length).toBe(1);
  });
  test("an entry without a change time is stamped now; an empty calendar is still a calendar", () => {
    expect(block({ ...feed, events: [lesson({ changed: null })] }, "lesson-a1@hanoienglish.com")).toContain("DTSTAMP:20261211T200000Z");
    const empty = buildCalendar({ kind: "user", events: [] }, NOW);
    expect(empty).toMatch(/^BEGIN:VCALENDAR\r\n[\s\S]*END:VCALENDAR\r\n$/);
    expect(empty).not.toMatch(/VEVENT/);
  });
  test("a title with commas, semicolons and a line break cannot break the file", () => {
    const b = block({ ...feed, events: [homework({ title: "Read; write, and\nEND:VCALENDAR" })] }, "homework-h1@hanoienglish.com");
    expect(b).toContain("SUMMARY:Homework due: Read\\; write\\, and\\nEND:VCALENDAR");
    expect(lines({ ...feed, events: [homework({ title: "x\nEND:VCALENDAR" })] }).filter((l) => l === "END:VCALENDAR").length).toBe(1);
  });
  test("the file is the same, byte for byte, an hour later when nothing changed, and differs when a lesson moved", () => {
    const file = buildCalendar(feed, NOW);
    expect(buildCalendar(feed, NOW + 3_600_000)).toBe(file);
    expect(buildCalendar({ ...feed, events: [lesson({ start: "18:00", changed: 1797008400 }), homework()] }, NOW)).not.toBe(file);
  });
  test("there is no alarm: a calendar app strips a subscription's alarms, so none is promised", () => {
    expect(buildCalendar(feed, NOW)).not.toMatch(/VALARM/);
  });
  test("the page reads the calendar's name back out of the file, long Vietnamese names too", () => {
    expect(nameInFile(buildCalendar(feed, NOW))).toBe("HEC Venus");
    expect(nameInFile(buildCalendar({ kind: "user", events: [] }, NOW))).toBe("Happy English Club (lịch học)");
    expect(nameInFile(buildCalendar({ kind: "class", name: "Lớp tiếng Anh thiếu nhi buổi tối thứ ba và thứ năm, phòng 2; nhóm B", events: [] }, NOW)))
      .toBe("HEC Lớp tiếng Anh thiếu nhi buổi tối thứ ba và thứ năm, phòng 2; nhóm B");
    expect(nameInFile("<html>not a calendar</html>")).toBe("");
  });
});

describe("small answers: 'you have it already' and a packed file", () => {
  const tag = 'W/"0a1b2c3d4e5f0a1b2c3d4e5f"';
  test("the tag a calendar app sends back matches, weak or strong, alone or in a list", () => {
    expect(sameTag(tag, tag)).toBe(true);
    expect(sameTag('"0a1b2c3d4e5f0a1b2c3d4e5f"', tag)).toBe(true);
    expect(sameTag(`"older", ${tag}`, tag)).toBe(true);
    expect(sameTag("*", tag)).toBe(true);
  });
  test("another version, nothing, or no tag of our own does not", () => {
    expect(sameTag('W/"ffffffffffffffffffffffff"', tag)).toBe(false);
    expect(sameTag(null, tag)).toBe(false);
    expect(sameTag("", tag)).toBe(false);
    expect(sameTag(tag, "")).toBe(false);
  });
  test("a caller that takes gzip, and one that does not", () => {
    for (const yes of ["gzip", "br, gzip", "gzip, deflate, br", "GZIP;q=0.5", "x-gzip", "deflate;q=0, gzip ; q=1"]) expect(takesGzip(yes)).toBe(true);
    for (const no of [null, undefined, "", "br", "identity", "gzip;q=0", "gzip; q=0.0, br", "gzipped", "deflate"]) expect(takesGzip(no)).toBe(false);
  });
  test("the edge function reads the token from a header, never from the address (the platform logs addresses)", () => {
    const fn = read("supabase/functions/calendar-feed/index.ts");
    expect(fn).toContain('req.headers.get("X-Calendar-Token")');
    expect(fn).not.toMatch(/searchParams[^;]*get[(]"t"[)]|asked[.]get[(]"t"[)]/);
    expect(fn).toContain('"X-Calendar-Link": "unknown"');
    expect(fn).not.toMatch(/console[.](log|error|warn)[(][^)]*token/i);
  });
  test("the app leaves calendar links to the network: a stopped link is never answered from a kept copy", () => {
    expect(read("public/service-worker.js")).toContain('url.pathname.startsWith("/cal/")');
    expect(read("src/pages/CalendarLink.tsx")).toContain('cache: "no-store"');
  });
});

describe("a link's two addresses and the buttons", () => {
  test("the token is 32 lowercase hex characters", () => {
    expect(FEED_TOKEN.test(T)).toBe(true);
    for (const bad of ["", T.toUpperCase(), `${T}0`, T.slice(1), "../../etc/passwd", `${T.slice(0, 31)}g`]) expect(FEED_TOKEN.test(bad)).toBe(false);
  });
  test("the page (posted in Zalo) and the file (read by a calendar app)", () => {
    expect(pageUrl(T)).toBe(`https://user.hanoienglish.com/cal/${T}`);
    expect(feedUrl(T)).toBe(`https://user.hanoienglish.com/cal/${T}.ics`);
    expect(feedUrl(T, "https://preview.pages.dev/")).toBe(`https://preview.pages.dev/cal/${T}.ics`);
  });
  test("nothing for a token that is not one", () => {
    for (const bad of [null, undefined, "", "abc", `${T}/../x`]) {
      expect(pageUrl(bad)).toBe("");
      expect(feedUrl(bad)).toBe("");
    }
    expect(classMessage("Venus", "nope")).toBe("");
  });
  test("Apple: the same address with webcal:, which offers Subscribe", () => {
    expect(webcalUrl(feedUrl(T))).toBe(`webcal://user.hanoienglish.com/cal/${T}.ics`);
    expect(webcalUrl("http://localhost:8080/cal/x.ics")).toBe("webcal://localhost:8080/cal/x.ics");
  });
  test("Google and Outlook: their own add pages, with the address encoded", () => {
    const webcal = encodeURIComponent(`webcal://user.hanoienglish.com/cal/${T}.ics`);
    expect(googleAddUrl(feedUrl(T))).toBe(`https://calendar.google.com/calendar/r?cid=${webcal}`);
    expect(outlookAddUrl(feedUrl(T), "HEC Venus & co")).toBe(`https://outlook.live.com/calendar/0/addfromweb/?url=${webcal}&name=HEC%20Venus%20%26%20co`);
    expect(googleAddUrl("")).toBe("");
    expect(outlookAddUrl("", "x")).toBe("");
  });
  test("the Apple button is drawn on an iPhone, iPad or Mac only (its address opens nothing elsewhere)", () => {
    const buttons = read("src/components/schedule/CalendarAddButtons.tsx");
    expect(buttons).toContain("{onApple ? [apple, google, outlook, copy] : [google, outlook, copy]}");
    expect(buttons).toContain('const onApple = device === "apple";');
    expect(buttons).toContain("[ADD_WORDS.stepGoogle, ADD_WORDS.stepOutlook, ADD_WORDS.stepAppleElsewhere]");
  });
  test("which button goes first", () => {
    expect(deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 Version/27.2 Mobile Safari/604.1")).toBe("apple");
    expect(deviceOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/27.2 Safari/605.1.15")).toBe("apple");
    expect(deviceOf("Mozilla/5.0 (Linux; Android 15; SM-A556E) AppleWebKit/537.36 Chrome/142.0 Mobile Safari/537.36")).toBe("android");
    expect(deviceOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/142.0 Safari/537.36")).toBe("computer");
    expect(deviceOf("")).toBe("computer");
  });
  test("Zalo's own browser is noticed (a calendar button may do nothing there)", () => {
    expect(inAppBrowser("Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/142.0 Mobile Safari/537.36 Zalo android/25.11")).toBe(true);
    expect(inAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) Mobile/15E148 Safari/604.1")).toBe(false);
  });
  test("the message for a class's Zalo group carries the PAGE, never the file, and names no child", () => {
    const m = classMessage(" Venus ", T);
    expect(m).toContain(`https://user.hanoienglish.com/cal/${T}\n`);
    expect(m).not.toContain(".ics");
    expect(m.split("\n")[0]).toBe("Lịch học lớp Venus (Happy English Club) ngay trong lịch trên điện thoại của ba mẹ:");
    expect(m).toContain("Venus's lessons in your own phone calendar");
  });
  test("when a calendar app last read a link", () => {
    expect(agoWords(null, NOW)).toBe("");
    expect(agoWords("not a time", NOW)).toBe("");
    expect(agoWords(new Date(NOW - 30_000).toISOString(), NOW)).toBe("just now");
    expect(agoWords(new Date(NOW - 25 * 60_000).toISOString(), NOW)).toBe("25 minutes ago");
    expect(agoWords(new Date(NOW - 60 * 60_000).toISOString(), NOW)).toBe("1 hour ago");
    expect(agoWords(new Date(NOW - 5 * 3600_000).toISOString(), NOW)).toBe("5 hours ago");
    expect(agoWords(new Date(NOW - 72 * 3600_000).toISOString(), NOW)).toBe("3 days ago");
    expect(agoWords(new Date(NOW - 30_000).toISOString(), NOW, "vi")).toBe("vừa xong");
    expect(agoWords(new Date(NOW - 25 * 60_000).toISOString(), NOW, "vi")).toBe("25 phút trước");
    expect(agoWords(new Date(NOW - 60 * 60_000).toISOString(), NOW, "vi")).toBe("1 giờ trước");
    expect(agoWords(new Date(NOW - 72 * 3600_000).toISOString(), NOW, "vi")).toBe("3 ngày trước");
    expect(agoWords(null, NOW, "vi")).toBe("");
  });
});

describe("where it shows and what it may not do", () => {
  test("the card is on the staff calendar and on the family's, and the page is public", () => {
    expect(read("src/pages/Schedule.tsx")).toMatch(/<CalendarSync family=\{role === "student"\} \/>/);
    expect(read("src/pages/StudentDashboard.tsx")).toMatch(/<CalendarSync family \/>/);
    expect(read("src/App.tsx")).toMatch(/<Route path="\/cal\/:token" element=\{<CalendarLink \/>\} \/>/);
    expect(read("src/lib/publicPaths.ts")).toContain('"/cal/:token"');
  });
  test("the page a parent opens shows the calendar's name and nothing else from it, and marks its look as its own", () => {
    const page = read("src/pages/CalendarLink.tsx");
    expect(page).toContain("?peek=1");
    expect(page).not.toMatch(/supabase/);
    expect(page).not.toMatch(/VEVENT|SUMMARY/);
  });
  test("the family's card says in Vietnamese first whether a calendar app has read the link", () => {
    const card = read("src/components/schedule/CalendarSync.tsx");
    expect(card).toContain("<ReadBadge link={mine} parent={family} />");
    expect(card).toContain('agoWords(link.last_read_at, now, "vi")');
  });
  test("the family's card never offers a class's link", () => {
    expect(read("src/components/schedule/CalendarSync.tsx")).toMatch(/!family && data\.classes\.length > 0 \? <ClassLinks/);
  });
  test("replacing or stopping a link is asked twice in the card itself, with no box over the screen", () => {
    const card = read("src/components/schedule/CalendarSync.tsx");
    expect(card).toMatch(/setAsk\("reset"\)/);
    expect(card).toMatch(/setAsk\("stop"\)/);
    expect(card).not.toMatch(/components\/ui\/(alert-dialog|dialog|sheet|drawer)|window\.confirm/);
  });
});

// Parents sign up from the lesson report link (owner, 10 Dec 2026): the pure rules on both sides.
//   src/lib/parentSignup.ts            the page: this browser's id, where to go after the sign-in, what an answer means
//   supabase/functions/_lib/parent-pin.ts        the family's 4-digit PIN
//   supabase/functions/_lib/student-account.ts   which account a child's link opens
//   src/lib/reportClips.ts             the lesson's class clips in a report
//   src/lib/parentLinkGroups.ts        Fix it's list by family and class, and what a bulk send sends
//   src/lib/iosHomeScreen.ts           which "Add to Home Screen" steps an iPhone needs
//   src/lib/parentAlerts.ts            the alerts card's step for that phone, the hand-over out of Zalo, the message
// The database's side is scripts/pgtest/parent-link-signup.test.mjs.
import { describe, expect, test } from "bun:test";
import {
  DEVICE_KEY, deviceId, failureWords, forgetLinks, inviteText, nextPath, pinIsEasy, rememberLink, rememberedLink, reportsPath,
  signupFailure, toParentSummary,
} from "../src/lib/parentSignup.ts";
import { pinHash, pinProblem, randomSalt, sameHex } from "../supabase/functions/_lib/parent-pin.ts";
import { chooseAccount, defaultHandle, STAFF_ROLES } from "../supabase/functions/_lib/student-account.ts";
import { clipLength, clipsByReport, toReportClips } from "../src/lib/reportClips.ts";
import { batchOpened, byClass, byFamily, namesList, sendBatches, type LinkRow } from "../src/lib/parentLinkGroups.ts";
import {
  appleDevice, CLIP_MS, clipAt, ease, homeScreenSteps, homeScreenVariant, iosLabels, phoneLang, safariVersion, tooOldForAlerts,
} from "../src/lib/iosHomeScreen.ts";
import { alertsSetup, browserHandover, familyShareText } from "../src/lib/parentAlerts.ts";

const TOKEN = "0123456789abcdef0123456789abcdef";
const CHILD = "11111111-1111-4111-8111-111111111111";

function store(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m };
}

describe("the page's side of the sign-up", () => {
  test("a browser keeps one id; storage that refuses still gets an id", () => {
    const s = store();
    const first = deviceId(s, (n) => new Uint8Array(n).fill(0xab));
    expect(first).toBe("ab".repeat(16));
    expect(s.m.get(DEVICE_KEY)).toBe(first);
    expect(deviceId(s, (n) => new Uint8Array(n).fill(0x01))).toBe(first);
    expect(deviceId(store({ [DEVICE_KEY]: "not an id" }), (n) => new Uint8Array(n).fill(0x02))).toBe("02".repeat(16));
    const refuses = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("no"); } };
    expect(deviceId(refuses, (n) => new Uint8Array(n).fill(0x03))).toBe("03".repeat(16));
    expect(deviceId(null, (n) => new Uint8Array(n).fill(0x04))).toBe("04".repeat(16));
  });

  test("the child's link is remembered per child, and only a real link for a real child", () => {
    const s = store();
    rememberLink(s, CHILD, TOKEN);
    expect(rememberedLink(s, CHILD)).toBe(TOKEN);
    expect(rememberedLink(s, CHILD.toUpperCase())).toBe(TOKEN);
    expect(rememberedLink(s, "22222222-2222-4222-8222-222222222222")).toBeNull();
    rememberLink(s, "nobody", TOKEN);
    rememberLink(s, CHILD, "javascript:alert(1)");
    expect(s.m.size).toBe(1);
    expect(rememberedLink(store({ [`hec.parentLink.${CHILD}`]: "tampered" }), CHILD)).toBeNull();
    expect(rememberedLink(null, CHILD)).toBeNull();
  });

  test("signing out forgets every child's link and nothing else; storage that refuses does no harm", () => {
    const m = new Map([[`hec.parentLink.${CHILD}`, TOKEN], ["hec.device", TOKEN], ["hec.parentLink.22222222-2222-4222-8222-222222222222", TOKEN], ["theme", "ivory"]]);
    const s = { get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null, removeItem: (k: string) => { m.delete(k); } };
    forgetLinks(s);
    expect([...m.keys()]).toEqual(["hec.device", "theme"]);
    forgetLinks(null);
    forgetLinks({ get length(): number { throw new Error("refused"); }, key: () => null, removeItem: () => {} });
  });

  test("after the sign-in the phone goes to a page inside the app, never elsewhere", () => {
    expect(nextPath("/student/assignments?homework=abc-123", CHILD)).toBe("/student/assignments?homework=abc-123");
    for (const bad of ["https://evil.example/x", "//evil.example/x", "/\\evil.example", "javascript:alert(1)", "", null, undefined, "/r/" + TOKEN, "/auth", "/a b", "/x#y"]) {
      expect(nextPath(bad as string, CHILD)).toBe(reportsPath(CHILD));
    }
    expect(reportsPath(CHILD)).toBe(`/student/lesson-reports?student=${CHILD}`);
  });

  test("what the server's answer means", () => {
    expect(signupFailure(401, { why: "set_pin" })).toEqual({ kind: "setPin", weak: false });
    expect(signupFailure(400, { why: "weak_pin" })).toEqual({ kind: "setPin", weak: true });
    expect(signupFailure(401, { why: "pin" })).toEqual({ kind: "pin", wrong: false, left: null });
    expect(signupFailure(401, { why: "wrong_pin", left: 3 })).toEqual({ kind: "pin", wrong: true, left: 3 });
    expect(signupFailure(403, { why: "locked" })).toEqual({ kind: "locked" });
    expect(signupFailure(403, { why: "full", phones: 4 })).toEqual({ kind: "full", phones: 4 });
    expect(signupFailure(403, { why: "off" })).toEqual({ kind: "off" });
    expect(signupFailure(404, { why: "no_link" })).toEqual({ kind: "noLink" });
    expect(signupFailure(403, { why: "ask_school" })).toEqual({ kind: "askSchool" });
    expect(signupFailure(429, { retryAfter: 125 })).toEqual({ kind: "wait", minutes: 3 });
    expect(signupFailure(429, null)).toEqual({ kind: "wait", minutes: null });
    expect(signupFailure(500, { why: "try_again" })).toEqual({ kind: "tryAgain" });
    expect(signupFailure(null, null)).toEqual({ kind: "tryAgain" });
  });

  test("every answer has words in both languages, and a wrong PIN says how many tries are left", () => {
    const all = [
      signupFailure(401, { why: "set_pin" }), signupFailure(400, { why: "weak_pin" }), signupFailure(401, { why: "pin" }),
      signupFailure(401, { why: "wrong_pin", left: 1 }), signupFailure(403, { why: "locked" }), signupFailure(403, { why: "full", phones: 4 }),
      signupFailure(403, { why: "off" }), signupFailure(404, { why: "no_link" }), signupFailure(403, { why: "ask_school" }),
      signupFailure(429, { retryAfter: 60 }), signupFailure(null, null),
    ];
    for (const f of all) {
      const w = failureWords(f);
      expect(w.en.length).toBeGreaterThan(10);
      expect(w.vi.length).toBeGreaterThan(10);
    }
    expect(failureWords({ kind: "pin", wrong: true, left: 1 }).en).toContain("1 try left");
    expect(failureWords({ kind: "pin", wrong: true, left: 3 }).vi).toContain("3");
  });

  test("the page refuses the same easy PINs the server refuses", () => {
    for (const p of ["0000", "1111", "1234", "4321", "2580", "1212", "6969", "0123"]) {
      expect(pinIsEasy(p)).toBe(true);
      expect(pinProblem(p)).toBe("easy");
    }
    for (const p of ["4071", "9302", "1470"]) {
      expect(pinIsEasy(p)).toBe(false);
      expect(pinProblem(p)).toBeNull();
    }
  });

  test("the summary's numbers: only what the reports hold, nothing below zero", () => {
    expect(toParentSummary({ name: " Jessica ", classes: ["SKY 1", "", 3], lessons: 14, month_lessons: 3, month_points: 21.4 }))
      .toEqual({ name: "Jessica", classes: ["SKY 1"], lessons: 14, monthLessons: 3, monthPoints: 21 });
    expect(toParentSummary({ name: "An", lessons: -2, month_points: "many" })).toEqual({ name: "An", classes: [], lessons: 0, monthLessons: 0, monthPoints: 0 });
    expect(toParentSummary(null)).toBeNull();
    expect(toParentSummary({ name: "  " })).toBeNull();
  });

  test("the invitation a parent passes on carries the public site only, never a private link or a name", () => {
    const t = inviteText();
    expect(t).toContain("https://hanoienglish.com");
    expect(t).not.toMatch(/\/r\//);
    expect(t).toMatch(/học thử miễn phí/);
    expect(t).not.toMatch(/Giáo viên Mỹ|American teacher/i);
  });
});

describe("the family's PIN", () => {
  test("four digits only", () => {
    for (const bad of ["", "123", "12345", "12a4", " 1234", "１２３４"]) expect(pinProblem(bad)).toBe("shape");
  });

  test("the hash: the same digits and salt agree, another salt or digit does not; nothing readable is kept", async () => {
    const salt = randomSalt();
    expect(salt).toMatch(/^[0-9a-f]{32}$/);
    expect(randomSalt()).not.toBe(salt);
    const h = await pinHash("4071", salt);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).not.toContain("4071");
    expect(sameHex(await pinHash("4071", salt), h)).toBe(true);
    expect(sameHex(await pinHash("4072", salt), h)).toBe(false);
    expect(sameHex(await pinHash("4071", randomSalt()), h)).toBe(false);
    expect(sameHex(h, h.slice(1))).toBe(false);
    expect(sameHex("", "")).toBe(false);
  });
});

describe("which account a child's link opens", () => {
  test("the child's own, then a brother's or sister's, then the family's login, else a new one", () => {
    expect(chooseAccount({ own: "u1", siblings: ["u2"], familyPrimary: "u3" })).toEqual({ userId: "u1", from: "own" });
    expect(chooseAccount({ own: null, siblings: [null, "u2", "u9"], familyPrimary: "u3" })).toEqual({ userId: "u2", from: "sibling" });
    expect(chooseAccount({ own: null, siblings: [], familyPrimary: "u3" })).toEqual({ userId: "u3", from: "family" });
    expect(chooseAccount({ own: null, siblings: [null], familyPrimary: null })).toBe("new");
  });

  test("a new account's address is made from the name, in plain letters; staff roles are named", () => {
    const h = defaultHandle("Nguyễn Hạnh");
    expect(h.email).toMatch(/^[a-z0-9]+@[a-z0-9]+\.com$/);
    expect([...h.email].every((c) => c.charCodeAt(0) < 128)).toBe(true);
    expect(defaultHandle("  ").email).toMatch(/@/);
    expect(STAFF_ROLES).toEqual(["admin", "teacher"]);
  });
});

describe("class clips in a report", () => {
  const R = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const C1 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const C2 = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  test("rows are narrowed, a repeat is dropped, the child's own clip comes first", () => {
    const clips = toReportClips([
      { report_id: R, clip_id: C1, title: " Song ", caption_en: "", caption_vi: "Bài hát", duration_seconds: 47.2, mine: false },
      { report_id: R, clip_id: C2, title: null, caption_en: "Reading", caption_vi: "Đọc", duration_seconds: 0, mine: true },
      { report_id: R, clip_id: C1, title: "again" },
      { report_id: "x", clip_id: C1 },
      null,
    ]);
    expect(clips).toEqual([
      { reportId: R, clipId: C1, title: "Song", caption: { en: "Bài hát", vi: null }, seconds: 47, mine: false },
      { reportId: R, clipId: C2, title: "", caption: { en: "Reading", vi: "Đọc" }, seconds: null, mine: true },
    ]);
    expect(clipsByReport(clips).get(R)!.map((c) => c.clipId)).toEqual([C2, C1]);
    expect(toReportClips("nope")).toEqual([]);
  });
  test("a clip's length", () => {
    expect(clipLength(47)).toBe("0:47");
    expect(clipLength(65)).toBe("1:05");
    expect(clipLength(null)).toBe("");
  });
});

describe("Fix it: the list by family and class, and a bulk send", () => {
  const row = (o: Partial<LinkRow> & { student_id: string; full_name: string }): LinkRow => ({
    family_name: null, class_names: null, token: null, last_seen_at: null, phones: 0, last_alert_at: null, ...o,
  });
  const rows = [
    row({ student_id: "bao", full_name: "Bảo Trần", family_id: "f2", family_name: "Trần", classes: [{ id: "c1", name: "Jupiter" }], last_seen_at: "2026-12-10T04:00:00Z" }),
    row({ student_id: "an", full_name: "An Nguyễn", family_id: "f1", family_name: "Nguyễn", classes: [{ id: "c1", name: "Jupiter" }, { id: "c2", name: "Mars" }] }),
    row({ student_id: "chi", full_name: "Chi Trần", family_id: "f2", family_name: "Trần", classes: [{ id: "c1", name: "Jupiter" }] }),
    row({ student_id: "dung", full_name: "Dũng Lê", classes: [] }),
  ];
  test("by family: families by name, children by name, no family last", () => {
    const g = byFamily(rows);
    expect(g.map((x) => [x.title, x.rows.map((r) => r.student_id), x.named])).toEqual([
      ["Nguyễn", ["an"], true], ["Trần", ["bao", "chi"], true], ["No family on record", ["dung"], false],
    ]);
  });
  test("by class: a child in two classes is under both; no class last", () => {
    const g = byClass(rows);
    expect(g.map((x) => [x.title, x.rows.map((r) => r.student_id)])).toEqual([
      ["Jupiter", ["an", "bao", "chi"]], ["Mars", ["an"]], ["No class now", ["dung"]],
    ]);
  });
  test("the older answer (names only) still groups", () => {
    const old = [row({ student_id: "a", full_name: "A", family_name: "Lê", class_names: "Jupiter, Mars" }), row({ student_id: "b", full_name: "B", family_name: "lê", class_names: "Mars" })];
    expect(byFamily(old).map((g) => g.rows.length)).toEqual([2]);
    expect(byClass(old).map((g) => [g.title, g.rows.length])).toEqual([["Jupiter", 1], ["Mars", 2]]);
  });
  test("a bulk send is one message per family, brothers and sisters together, nobody twice", () => {
    const b = sendBatches([...byClass(rows)[0].rows, rows[0]]);
    expect(b.map((x) => x.map((r) => r.student_id))).toEqual([["an"], ["bao", "chi"]]);
    expect(sendBatches([rows[3], rows[3]]).length).toBe(1);
    expect(batchOpened(b[1])).toBe(false);
    expect(batchOpened([rows[0]])).toBe(true);
    expect(batchOpened([])).toBe(false);
  });
  test("names in a sentence", () => {
    expect(namesList(["An"])).toBe("An");
    expect(namesList(["An", "Bảo"])).toBe("An and Bảo");
    expect(namesList(["An", "Bảo", "Chi"])).toBe("An, Bảo and Chi");
  });
  test("the family message: one child as before; several children, one message with each page; the app line only while sign-up is on", () => {
    const u = (n: number) => `https://user.hanoienglish.com/r/${String(n).repeat(32)}`;
    const one = familyShareText("Bảo Trần", u(1));
    expect(one).toContain("bé Bảo Trần");
    expect(one).not.toMatch(/Mở ứng dụng/);
    const many = familyShareText([{ name: "Bảo Trần", url: u(1) }, { name: "Chi Trần", url: u(2) }], undefined, { signup: "pin" });
    expect(many).toContain(`Bé Bảo Trần: ${u(1)}`);
    expect(many).toContain(`Bé Chi Trần: ${u(2)}`);
    expect(many).toMatch(/Mở ứng dụng/);
    expect(many).toMatch(/PIN 4 số/);
    expect(familyShareText("An", u(3), { signup: "link" })).not.toMatch(/PIN/);
    expect(familyShareText("An", u(3), { signup: "off" })).not.toMatch(/Mở ứng dụng/);
  });
});

describe("an iPhone and its Add to Home Screen steps", () => {
  // The owner's own phone, 10 Dec 2026 (the server's record of the visit): an iPhone whose Safari says it is a Mac.
  const OWNER = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Safari/605.1.15";
  const IOS26 = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1";
  const IOS17 = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
  const IOS15 = "Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1";
  const CHROME_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1";
  const ZALO_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Zalo iOS/261102804 ZaloTheme/light ZaloLanguage/en";
  const MAC = OWNER;
  const ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
  const can = { push: false, standalone: false, permission: "default" as NotificationPermission };

  test("an iPhone that says it is a Mac is known by its touch screen; a real Mac is not an iPhone", () => {
    expect(appleDevice(OWNER, 5, 440)).toEqual({ kind: "iphone", safari: true, version: 27.2, saysMac: true });
    expect(appleDevice(MAC, 0, 900)).toBeNull();
    expect(appleDevice(OWNER, 5, 834)!.kind).toBe("ipad");
    expect(appleDevice(ANDROID, 5, 412)).toBeNull();
    expect(appleDevice(CHROME_IOS, 5, 393)).toEqual({ kind: "iphone", safari: false, version: null, saysMac: false });
  });

  test("the software's number is Safari's own, not the frozen iPhone OS 18", () => {
    expect(safariVersion(IOS26)).toBe(26.1);
    expect(safariVersion(OWNER)).toBe(27.2);
    expect(safariVersion(CHROME_IOS)).toBeNull();
    expect(homeScreenVariant(appleDevice(OWNER, 5, 440)!)).toBe("ios27");
    expect(homeScreenVariant(appleDevice(IOS26, 5, 393)!)).toBe("ios26");
    expect(homeScreenVariant(appleDevice(IOS17, 5, 393)!)).toBe("ios18");
    expect(homeScreenVariant(appleDevice(OWNER, 5, 834)!)).toBe("ipad");
    expect(tooOldForAlerts(appleDevice(IOS15, 5, 375)!)).toBe(true);
    expect(tooOldForAlerts(appleDevice(IOS17, 5, 393)!)).toBe(false);
  });

  test("the alerts card: the owner's phone gets Add to Home Screen, not 'this browser cannot show alerts'", () => {
    const owner = alertsSetup(OWNER, { ...can, touchPoints: 5, screenShort: 440 });
    expect(owner.step).toBe("add-to-home-screen");
    expect(owner.ios).toBe(true);
    // from the home-screen icon, where push exists: turn on
    expect(alertsSetup(OWNER, { ...can, push: true, standalone: true, touchPoints: 5, screenShort: 440 }).step).toBe("turn-on");
    // a real Mac with no push support: a computer browser that cannot show alerts
    expect(alertsSetup(MAC, { ...can, touchPoints: 0, screenShort: 900 })).toMatchObject({ step: "unsupported", ios: false, tooOld: false });
    // another browser on the iPhone: over to Safari; inside Zalo: out of Zalo
    expect(alertsSetup(CHROME_IOS, { ...can, touchPoints: 5, screenShort: 393 })).toMatchObject({ step: "open-in-browser", inApp: false, ios: true });
    expect(alertsSetup(ZALO_IOS, { ...can, touchPoints: 5, screenShort: 393 })).toMatchObject({ step: "open-in-browser", inApp: true, ios: true });
    // too old for any web alert
    expect(alertsSetup(IOS15, { ...can, touchPoints: 5, screenShort: 375 })).toMatchObject({ step: "unsupported", tooOld: true });
  });

  test("the steps per iOS version: where the first tap is, then Share, Add to Home Screen, Add, open the icon", () => {
    expect(homeScreenSteps("ios27", "en").map((s) => s.act)).toEqual(["page-menu", "menu-share", "sheet-add", "confirm-add", "open-icon"]);
    expect(homeScreenSteps("ios26", "en").map((s) => s.act)).toEqual(["more-menu", "menu-share", "sheet-add", "confirm-add", "open-icon"]);
    expect(homeScreenSteps("ios18", "en").map((s) => s.act)).toEqual(["share-button", "sheet-add", "confirm-add", "open-icon"]);
    expect(homeScreenSteps("ios27", "en")[0].en).toMatch(/three lines at the left/);
    expect(homeScreenSteps("ios26", "en")[0].en).toMatch(/three dots .* at the right/);
    expect(homeScreenSteps("ios18", "en")[0].en).toMatch(/Share button .* bottom bar/);
    // the other Safari layout, which a page cannot see, is said in words on the first step
    expect(homeScreenSteps("ios27", "en")[0].noteEn).toMatch(/Share button .* step 3/);
    expect(homeScreenSteps("ios26", "vi")[0].noteVi).toMatch(/bước 3/);
  });

  test("the sentences use the words on the phone's own buttons, in the phone's language", () => {
    expect(phoneLang("vi-VN")).toBe("vi");
    expect(phoneLang("en-US")).toBe("en");
    expect(phoneLang(undefined)).toBe("en");
    expect(iosLabels("ios27", "vi").addToHome).toBe("Thêm vào Màn hình chính");
    expect(iosLabels("ios27", "en").addToHome).toBe("Add to Home Screen");
    for (const v of ["ios27", "ios26", "ios18", "ipad"] as const) {
      for (const lang of ["vi", "en"] as const) {
        const L = iosLabels(v, lang);
        const all = homeScreenSteps(v, lang).map((s) => `${s.vi} ${s.en}`).join(" ");
        expect(all).toContain(L.addToHome);
        expect(all).toContain(`“${L.add}”`);
        if (v === "ios27" || v === "ios26") expect(all).toContain(L.share);
      }
    }
    // an English-language phone: the Vietnamese sentence still names the button as the phone writes it
    expect(homeScreenSteps("ios27", "en")[1].vi).toContain("“Share”");
  });

  test("the clips' clock: one clip after another, round again", () => {
    expect(clipAt(0, 5)).toEqual({ step: 0, t: 0 });
    expect(clipAt(CLIP_MS * 1.5, 5)).toEqual({ step: 1, t: 0.5 });
    expect(clipAt(CLIP_MS * 5 + CLIP_MS / 4, 5)).toEqual({ step: 0, t: 0.25 });
    expect(clipAt(-5, 5)).toEqual({ step: 0, t: 0 });
    expect(clipAt(100, 0)).toEqual({ step: 0, t: 0 });
    expect(ease(-1)).toBe(0);
    expect(ease(2)).toBe(1);
    expect(ease(0.5)).toBe(0.5);
  });

  test("the hand-over out of Zalo: Chrome's intent on Android, Safari's scheme on an iPhone, nothing for a non-https page", () => {
    const url = `https://user.hanoienglish.com/r/${TOKEN}`;
    expect(browserHandover(ZALO_IOS, url)).toBe(`x-safari-https://user.hanoienglish.com/r/${TOKEN}`);
    const a = browserHandover(ANDROID, url)!;
    expect(a.startsWith(`intent://user.hanoienglish.com/r/${TOKEN}#Intent;scheme=https;package=com.android.chrome;`)).toBe(true);
    expect(a).toContain(`S.browser_fallback_url=${encodeURIComponent(url)}`);
    expect(a.endsWith(";end")).toBe(true);
    expect(browserHandover(ZALO_IOS, "http://user.hanoienglish.com/r/x")).toBeNull();
    expect(browserHandover(ZALO_IOS, "javascript:alert(1)")).toBeNull();
    expect(browserHandover(ZALO_IOS, "https://user:pw@evil.example/")).toBeNull();
    expect(browserHandover("Mozilla/5.0 (Windows NT 10.0)", url)).toBeNull();
  });
});

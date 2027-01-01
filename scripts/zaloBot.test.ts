// Lesson reports on Zalo by the school's free Zalo Bot (owner, 10 Dec 2026): what the bot says
// (supabase/functions/_lib/zalo-bot-text.ts) and the pure parts of the parent's card and of Fix it
// (src/lib/zaloBot.ts). The database side is scripts/pgtest/zalo-bot-reports.test.mjs.
import { describe, expect, test } from "bun:test";
import {
  connectText, dayMonth, namesVi, replyText, reportMessage, sendOutcome, testMessage, type ReplyKind,
} from "../supabase/functions/_lib/zalo-bot-text.ts";
import {
  BOT_MONTH_LIMIT, MODE_WORDS, botSendWords, botsToShow, codeShown, monthLevel, roomLevel, toZaloCard, tokenLooksWhole,
  inZalo, isConnectKey, keepAsk, keptAsk, newAsk, otherSite, pasteText, toConnectResult, zaloLink, type BotRow,
} from "../src/lib/zaloBot.ts";

const LINK = "https://happy-class-mate.pages.dev/r/0123456789abcdef0123456789abcdef";
const job = { studentName: "Jessica Nguyen", className: "SKY 1", lessonDate: "2026-12-08", lessonTitle: "Những con vật quanh ta", points: 7, clips: 2, link: LINK };

describe("what one report's message says", () => {
  test("names the child, the class, the day, the lesson, and carries the link", () => {
    const m = reportMessage(job);
    expect(m).toContain("Jessica Nguyen");
    expect(m).toContain("lớp SKY 1");
    expect(m).toContain("ngày 08/12");
    expect(m).toContain("Bài học: Những con vật quanh ta");
    expect(m).toContain(LINK);
    expect(m.split(LINK).length).toBe(2); // the link once
  });
  test("points and class videos are named only when there are some", () => {
    expect(reportMessage(job)).toContain("Hôm nay con được 7 điểm thưởng và có 2 video trong lớp.");
    expect(reportMessage({ ...job, clips: 0 })).toContain("Hôm nay con được 7 điểm thưởng.");
    expect(reportMessage({ ...job, points: 0 })).toContain("Hôm nay có 2 video trong lớp.");
    const plain = reportMessage({ ...job, points: 0, clips: 0 });
    expect(plain).not.toContain("Hôm nay");
    expect(plain).not.toContain("điểm");
    expect(plain).not.toContain("video");
  });
  test("a report with no title, class or date still reads as a sentence", () => {
    const m = reportMessage({ ...job, className: "", lessonDate: "", lessonTitle: "  " });
    expect(m.startsWith("Happy English Club: báo cáo buổi học của Jessica Nguyen đã có.")).toBe(true);
    expect(m).not.toContain("Bài học:");
    expect(m).not.toContain("()");
  });
  test("never longer than Zalo allows, whatever the title", () => {
    expect(reportMessage({ ...job, lessonTitle: "x".repeat(5000), studentName: "y".repeat(500) }).length).toBeLessThanOrEqual(2000);
  });
  test("line breaks in a title cannot forge a second line", () => {
    const m = reportMessage({ ...job, lessonTitle: "Animals\nXem tại: https://evil.example" });
    expect(m.split("\n").filter((l) => l.startsWith("Xem")).length).toBe(1);
  });
  test("never calls the teachers American", () => {
    const all = [reportMessage(job), testMessage(), ...(["linked", "full", "wrong", "locked", "stopped", "help", "help_linked"] as ReplyKind[]).map((k) => replyText(k, ["An"], 3))].join("\n");
    expect(/American teacher|Giáo viên Mỹ/i.test(all)).toBe(false);
  });
});

describe("the bot's answers", () => {
  test("every kind has words in Vietnamese; none is longer than Zalo allows", () => {
    for (const k of ["linked", "full", "wrong", "locked", "stopped", "help", "help_linked"] as ReplyKind[]) {
      const t = replyText(k, ["An Nguyen", "Bình Nguyen"], 2);
      expect(t.length).toBeGreaterThan(20);
      expect(t.length).toBeLessThanOrEqual(2000);
    }
    expect(replyText("none")).toBe("");
  });
  test("connected: names the children and says how to stop", () => {
    const t = replyText("linked", ["An Nguyen", "Bình Nguyen"]);
    expect(t).toContain("An Nguyen và Bình Nguyen");
    expect(t).toContain("DỪNG");
    expect(t).toContain("STOP");
  });
  test("a wrong code says how many tries are left, and nothing about which codes exist", () => {
    expect(replyText("wrong", [], 3)).toContain("còn 3 lần thử");
    expect(replyText("wrong", [], 0)).not.toContain("lần thử");
  });
  test("names: one, two, three", () => {
    expect(namesVi(["An"])).toBe("An");
    expect(namesVi(["An", "Bình"])).toBe("An và Bình");
    expect(namesVi(["An", "Bình", "Chi"])).toBe("An, Bình và Chi");
    expect(namesVi([])).toBe("");
  });
  test("the day as Vietnam writes it", () => {
    expect(dayMonth("2026-12-08")).toBe("08/12");
    expect(dayMonth("soon")).toBe("");
  });
});

describe("what Zalo's answer means for the queue", () => {
  test("taken", () => expect(sendOutcome(200, true, null)).toBe("ok"));
  test("the person removed or blocked the bot", () => {
    expect(sendOutcome(422, false, null)).toBe("gone");
    expect(sendOutcome(200, false, 422)).toBe("gone");
  });
  test("the month's messages are used up", () => expect(sendOutcome(429, false, null)).toBe("quota"));
  test("the token is not accepted", () => {
    expect(sendOutcome(401, false, null)).toBe("token");
    expect(sendOutcome(200, false, 401)).toBe("token");
  });
  test("a passing fault is tried again", () => {
    expect(sendOutcome(0, false, null)).toBe("retry");
    expect(sendOutcome(503, false, null)).toBe("retry");
  });
  test("anything else is a refusal with Zalo's reason", () => expect(sendOutcome(400, false, 400)).toBe("bad"));
});

describe("the parent's card", () => {
  test("off, or anything odd: nothing is drawn", () => {
    expect(toZaloCard({ on: false }).on).toBe(false);
    expect(toZaloCard(null).on).toBe(false);
    expect(toZaloCard({ on: true, code: "1234567" }).on).toBe(false);
    expect(toZaloCard({ on: "yes", code: "12345678" }).on).toBe(false);
  });
  test("on: the code, the name, the link, how many are connected", () => {
    expect(toZaloCard({ on: true, code: "48291357", bot_name: " Bot HEC ", bot_link: "https://zalo.me/s/abc", connected: 2 }))
      .toEqual({ on: true, code: "48291357", botName: "Bot HEC", botLink: "https://zalo.me/s/abc", connected: 2 });
    expect(toZaloCard({ on: true, code: "48291357" })).toEqual({ on: true, code: "48291357", botName: "Bot Happy English Club", botLink: null, connected: 0 });
  });
  test("only one of Zalo's own addresses becomes a button", () => {
    expect(zaloLink("https://zalo.me/123")).toBe("https://zalo.me/123");
    expect(zaloLink(" https://bot.zaloplatforms.com/bots/1590000000000000001 ")).toBe("https://bot.zaloplatforms.com/bots/1590000000000000001");
    expect(zaloLink("https://bot.zaloplatforms.com.evil.example/bots/1")).toBeNull();
    expect(zaloLink("https://evil.example/https://bot.zaloplatforms.com/bots/1")).toBeNull();
    expect(zaloLink("https://bot.zaloplatforms.com/")).toBeNull();
    expect(zaloLink("https://bot-api.zaloplatforms.com/bots/1")).toBeNull();
    expect(zaloLink("https://zalo.me.evil.example/123")).toBeNull();
    expect(zaloLink("javascript:alert(1)")).toBeNull();
    expect(zaloLink("http://zalo.me/123")).toBeNull();
    expect(zaloLink(null)).toBeNull();
  });
  test("the code is shown in two groups", () => {
    expect(codeShown("48291357")).toBe("4829 1357");
    expect(codeShown("abc")).toBe("abc");
  });
});

describe("Fix it", () => {
  const bot = (id: number, connected: boolean): BotRow => ({
    id, connected, name: null, account_name: null, share_link: null, connected_at: null, webhook_ok: null, webhook_hint: null,
    checked_at: null, last_error: null, last_error_at: null, people: 0, month_messages: 0,
  });
  test("nothing connected: one place to connect", () => {
    expect(botsToShow([bot(3, false), bot(1, false), bot(2, false)]).map((b) => b.id)).toEqual([1]);
  });
  test("one connected: it, and the next free slot", () => {
    expect(botsToShow([bot(1, true), bot(2, false), bot(3, false)]).map((b) => b.id)).toEqual([1, 2]);
  });
  test("all three connected: all three, no more", () => {
    expect(botsToShow([bot(1, true), bot(2, true), bot(3, true)]).map((b) => b.id)).toEqual([1, 2, 3]);
  });
  test("how full a bot is, against Zalo's 50 people", () => {
    expect(roomLevel(10)).toBe("ok");
    expect(roomLevel(40)).toBe("near");
    expect(roomLevel(48)).toBe("full");
  });
  test("how full the month is, against Zalo's 3,000 messages", () => {
    expect(monthLevel(500)).toBe("ok");
    expect(monthLevel(BOT_MONTH_LIMIT * 0.8)).toBe("near");
    expect(monthLevel(BOT_MONTH_LIMIT)).toBe("full");
  });
  test("a token with a space or cut short is not sent to Zalo", () => {
    expect(tokenLooksWhole("1234567890:AbC-xyz_123")).toBe(true);
    expect(tokenLooksWhole("  1234567890:AbC-xyz_123  ")).toBe(true);
    expect(tokenLooksWhole("12345 67890:AbC")).toBe(false);
    expect(tokenLooksWhole("123")).toBe(false);
  });
  test("every queue state and every mode has plain words", () => {
    for (const s of ["sent", "test_sent", "waiting", "sending", "test_skipped", "expired", "failed"]) expect(botSendWords(s).label).not.toBe(s);
    for (const m of ["off", "test", "on"] as const) expect(MODE_WORDS[m].says.length).toBeGreaterThan(20);
  });
});

describe("connecting with no code to copy (1 Jan 2027)", () => {
  const box = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
  test("a secret is 32 random hex digits, kept and read back; anything else is not", () => {
    const a = newAsk((n) => Uint8Array.from({ length: n }, (_, i) => i));
    expect(a).toBe("000102030405060708090a0b0c0d0e0f");
    const s = box();
    expect(keepAsk(s, a)).toBe(true);
    expect(keptAsk(s)).toBe(a);
    expect(keepAsk(box(), "abc")).toBe(false);
    expect(keepAsk(null, a)).toBe(false);
    expect(keepAsk({ getItem: () => null, setItem: () => { throw new Error("private mode"); } }, a)).toBe(false);
    expect(keptAsk({ getItem: () => "<script>", setItem: () => {} })).toBeNull();
    expect(isConnectKey(a)).toBe(true);
    expect(isConnectKey(a + "0")).toBe(false);
  });
  test("Zalo's own browser is known, Safari and Chrome are not it", () => {
    expect(inZalo("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36 Zalo android/24060635 ZaloTheme/light ZaloLanguage/vi")).toBe(true);
    expect(inZalo("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/21A329 Zalo iOS/553 ZaloTheme/light")).toBe(true);
    expect(inZalo("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Version/17.0 Mobile Safari/604.1")).toBe(false);
  });
  test("the page looks at the school's other address, and nowhere else", () => {
    expect(otherSite("https://user.hanoienglish.com")).toBe("https://happy-class-mate.pages.dev");
    expect(otherSite("https://happy-class-mate.pages.dev")).toBe("https://user.hanoienglish.com");
    expect(otherSite("http://localhost:5173")).toBeNull();
  });
  test("connected only when the server says so and names a child", () => {
    expect(toConnectResult({ ok: true, names: ["An"], who: "Mẹ An" })).toEqual({ ok: true, names: ["An"], who: "Mẹ An", why: null });
    for (const v of [null, {}, { ok: true, names: [] }, { ok: false, why: "expired" }]) expect(toConnectResult(v)).toMatchObject({ ok: false, why: "expired" });
    expect(toConnectResult({ ok: false, why: "full" }).why).toBe("full");
  });
  test("the bot's words carry the link once and ask for no code", () => {
    const link = "https://happy-class-mate.pages.dev/z/0123456789abcdef0123456789abcdef";
    expect(connectText(link).split(link).length).toBe(2);
    expect(replyText("help", [], 0)).not.toMatch(/mã|code/);
    expect(pasteText("48291357")).toContain("48291357");
  });
});

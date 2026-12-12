import { describe, expect, test } from "bun:test";
import { botFoldWords, groupWords, linksFoldWords, reportsFoldWords } from "../src/lib/fixitFolds";
import type { BotStatus } from "../src/lib/zaloBot";

// src/lib/fixitFolds.ts: what each parent-report part of Fix it says while folded (owner, 12 Dec 2026).
const row = (o: Record<string, unknown>) => ({ student_id: "s", full_name: "An", family_name: null, class_names: null, token: null, last_seen_at: null, phones: 0, last_alert_at: null, ...o }) as never;

describe("Parent report pages", () => {
  test("counts pages opened and phones with alerts", () => {
    const w = linksFoldWords([row({ student_id: "a", last_seen_at: "x", phones: 1 }), row({ student_id: "b" })]);
    expect(w.summary).toBe("1 of 2 children's pages opened by a parent · 1 with phone alerts on");
    expect(w.problems).toEqual([]);
  });
  test("a locked PIN counts once per family and stays in sight; a full link warns", () => {
    const w = linksFoldWords([
      row({ student_id: "a", full_name: "An", family_id: "f1", pin_locked: true }),
      row({ student_id: "b", full_name: "Bình", family_id: "f1", pin_locked: true }),
      row({ student_id: "c", full_name: "Chi", link_full: true }),
    ]);
    expect(w.problems.map((p) => p.tone)).toEqual(["danger", "warn"]);
    expect(w.problems[0].text).toContain("An's family PIN is locked");
    expect(w.problems[0].text).toContain("Reset PIN");
    expect(w.problems[1].text).toContain("Allow 2 more phones");
  });
  test("a family's line names its children", () => {
    const g = { key: "f", title: "Gia đình Phạm", named: true, rows: [row({ student_id: "a", full_name: "Huy", last_seen_at: "x" }), row({ student_id: "b", full_name: "Hân" })] };
    expect(groupWords(g, "family").line).toBe("Huy and Hân · 1 of 2 opened");
    expect(groupWords(g, "class").line).toBe("2 children · 1 of 2 opened");
  });
});

const bot = (o: Record<string, unknown> = {}) => ({ id: 1, connected: true, name: "Bot HEC", account_name: null, share_link: null, connected_at: null, webhook_ok: true, webhook_hint: null, checked_at: null, last_error: null, last_error_at: null, people: 3, month_messages: 10, ...o });
const status = (o: Partial<BotStatus> = {}): BotStatus => ({ mode: "test", link_base: "", last_run_at: null, test_chat: null, bots: [bot()], waiting: 0, sent_7d: 2, failed_7d: 0, children: 59, children_connected: 0, chats: [], ...o }) as BotStatus;

describe("free Zalo bot", () => {
  test("the line as today", () => {
    expect(botFoldWords(status()).summary).toBe("Test: your Zalo only · 0 of 59 children have a parent connected · last 7 days: 2 sent");
    expect(botFoldWords(status()).problems).toEqual([]);
  });
  test("no bot: says so, no problem", () => {
    const w = botFoldWords(status({ bots: [bot({ connected: false })], mode: "off", sent_7d: 0 }));
    expect(w.summary).toBe("Off · No bot connected");
    expect(w.problems).toEqual([]);
  });
  test("every problem stays in sight", () => {
    const w = botFoldWords(status({ failed_7d: 2, bots: [bot({ webhook_ok: false, last_error: "Zalo no longer accepts this bot's token.", people: 49, month_messages: 2500 })], chats: [{ id: "c", bot: 1, name: "X", last_in_at: "", blocked: false, locked: true, children: [] }] }));
    expect(w.problems.map((p) => p.key)).toEqual(["bot-1-hook", "bot-1-error", "bot-1-room", "bot-1-month", "failed", "locked"]);
  });
});

describe("paid Zalo route", () => {
  const s = { mode: "off" as const, connected: false, families: 33, families_with_number: 0, sent_7d: 0, failed_7d: 0, waiting: 0, last_error: null, last_error_at: null };
  test("the line as today", () => {
    expect(reportsFoldWords(s, () => "")).toEqual({ summary: "Off · Zalo not connected · 0 of 33 families have a Zalo number", problems: [] });
  });
  test("on without Zalo, an error and failures are problems", () => {
    const w = reportsFoldWords({ ...s, mode: "live", last_error: "Token expired", last_error_at: "t", failed_7d: 1 }, () => "11 Dec 10:00");
    expect(w.problems.map((p) => p.key)).toEqual(["not-connected", "error", "failed"]);
    expect(w.problems[1].text).toBe("11 Dec 10:00: Token expired");
  });
});

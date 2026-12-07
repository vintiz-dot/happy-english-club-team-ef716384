// Lesson highlights, the teacher's review page (src/lib/lessonHighlights.ts, 1 Dec 2026; WP2 of
// docs/LESSON_HIGHLIGHTS_BUILD.md). Held here: the tag sentences in both languages, the card order (steady while
// a teacher taps), the one tap's two lists (a DRAFT card is decided in one call, a decided card never goes back to
// draft), the run states in words, the "On the reception TV until HH:MM" time (lesson end + 15 min, Hanoi), the
// refusal wording, the missing-table check and the staff-only "why" lines. Made-up data.
import { build } from "esbuild";
import { mkdtempSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const out = await build({ entryPoints: [resolve(repo, "src/lib/lessonHighlights.ts")], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
const file = join(mkdtempSync(join(tmpdir(), "lh-view-")), "m.mjs");
writeFileSync(file, out.outputFiles[0].text);
const V = await import(pathToFileURL(file).href);

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, got, want) => ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want) ? "" : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

const card = (id, o = {}) => ({ id, student_id: "s-" + id, quote_en: "I like the giraffe", tag: "full_sentence", status: "draft", t_start_ms: null, ...o });

// ---------------------------------------------------------------- 0. the lib imports nothing
ok("the lib imports nothing", !/^\s*import\s/m.test(await (await import("node:fs")).promises.readFile(resolve(repo, "src/lib/lessonHighlights.ts"), "utf8")));

// ---------------------------------------------------------------- 1. tags
for (const t of ["target_word", "full_sentence", "question", "own_idea", "long_answer", "teacher_star", "something_new", null]) {
  const l = V.tagLine(t, "enormous");
  ok(`tag ${t}: English and Vietnamese`, l.en.length > 3 && l.vi.length > 3);
}
eq("target word names the word", V.tagLine("target_word", "enormous").en, 'Used today\'s word "enormous"');
ok("target word, Vietnamese names it too", V.tagLine("target_word", "enormous").vi.includes("enormous"));
eq("target word with no word", V.tagLine("target_word", null).en, "Used one of today's words");
eq("an unknown tag is still a sentence", V.tagLine("zzz").en, "A great moment");
ok("other tags ignore a word", !V.tagLine("question", "enormous").en.includes("enormous"));

// ---------------------------------------------------------------- 2. order: by when, then name, then id; never by status
const cs = [card("c", { t_start_ms: 300 }), card("a", { t_start_ms: 100 }), card("b", { t_start_ms: 100 }), card("z", { t_start_ms: null }), card("y", { t_start_ms: 200 })];
const names = { "s-a": "Mai", "s-b": "An", "s-c": "Bo", "s-y": "Cu", "s-z": "Di" };
eq("by time, then name, nulls last", V.orderCards(cs, (id) => names[id]).map((c) => c.id), ["b", "a", "y", "c", "z"]);
eq("same order whatever the statuses", V.orderCards(cs.map((c, i) => ({ ...c, status: ["draft", "approved", "removed"][i % 3] })), (id) => names[id]).map((c) => c.id), ["b", "a", "y", "c", "z"]);
eq("input array is not changed", cs.map((c) => c.id), ["c", "a", "b", "z", "y"]);
eq("no names: id breaks the tie", V.orderCards([card("b", { t_start_ms: 1 }), card("a", { t_start_ms: 1 })]).map((c) => c.id), ["a", "b"]);

// ---------------------------------------------------------------- 3. the one tap (drops are by CHILD: student id "s-<card id>")
const set = (...ids) => new Set(ids);
const three = [card("a"), card("b"), card("c")];
eq("nothing dropped: approve all", V.planDecision(three, set()), { approve: ["a", "b", "c"], remove: [] });
eq("one dropped draft goes in remove", V.planDecision(three, set("s-b")), { approve: ["a", "c"], remove: ["b"] });
eq("every card dropped", V.planDecision(three, set("s-a", "s-b", "s-c")), { approve: [], remove: ["a", "b", "c"] });
eq("a decided card is never in the lists", V.planDecision([card("a", { status: "approved" }), card("b", { status: "removed" }), card("c")], set("s-a", "s-b")), { approve: ["c"], remove: [] });
eq("a drop for a child with no card is ignored", V.planDecision(three, set("s-nope")), { approve: ["a", "b", "c"], remove: [] });
eq("no cards", V.planDecision([], set()), { approve: [], remove: [] });
{ const p = V.planDecision(three, set("s-a")); ok("no card in both lists", !p.approve.some((x) => p.remove.includes(x))); }

// A card someone else removed meanwhile (the server says 'removed'): planned from the fresh read it is NOT in p_approve.
eq("a card removed meanwhile is left out of approve", V.planDecision([card("a"), card("b", { status: "removed" })], set()), { approve: ["a"], remove: [] });
// A judge rerun replaces an undecided draft with a NEW id for the same child: the drop follows the child.
{
  const before = [card("old1", { student_id: "kid-1" }), card("old2", { student_id: "kid-2" })];
  const after = [card("new1", { student_id: "kid-1" }), card("new2", { student_id: "kid-2" })];
  const d = set("kid-1");
  eq("rerun: the dropped child's new card is still dropped", V.planDecision(after, d), { approve: ["new2"], remove: ["new1"] });
  ok("rerun: shown as dropped", V.isDropped(after[0], d) && !V.isDropped(after[1], d));
  eq("same plan before the rerun, by the child", V.planDecision(before, d), { approve: ["old2"], remove: ["old1"] });
}
eq("pruneDropped keeps a child with a draft", [...V.pruneDropped([card("a")], set("s-a"))], ["s-a"]);
eq("pruneDropped drops a settled child", [...V.pruneDropped([card("a", { status: "approved" })], set("s-a"))], []);
eq("pruneDropped drops a child with no card", [...V.pruneDropped([card("a")], set("s-zz"))], []);

eq("button, nothing dropped", V.primaryAction(three, set()), { label: "Show all on TV", labelVi: "Hiện tất cả lên TV", hint: "Nothing is on the TV until you press this.", disabled: false });
eq("button, one dropped", V.primaryAction(three, set("s-a")).label, "Show 2 on TV");
eq("button, all dropped sends the removals", V.primaryAction(three, set("s-a", "s-b", "s-c")).label, "Show none on TV");
ok("button, all dropped is still pressable", V.primaryAction(three, set("s-a", "s-b", "s-c")).disabled === false);
eq("button, nothing left to decide", V.primaryAction([card("a", { status: "approved" })], set()).disabled, true);
eq("button, new draft after an approval", V.primaryAction([card("a", { status: "approved" }), card("b")], set()).label, "Show 1 new on TV");
ok("button hint no longer says 'nothing is on the TV' once something was decided", !/Nothing is on the TV/.test(V.primaryAction([card("a", { status: "approved" }), card("b")], set()).hint));
eq("button, no cards", V.primaryAction([], set()).disabled, true);

ok("a draft is dropped by the local set", V.isDropped(card("a"), set("s-a")) && !V.isDropped(card("a"), set()));
ok("a removed card is dropped whatever the set", V.isDropped(card("a", { status: "removed" }), set()));
ok("an approved card is not dropped, even if the set holds its child", !V.isDropped(card("a", { status: "approved" }), set("s-a")));
eq("counts", V.countCards([card("a"), card("b", { status: "approved" }), card("c", { status: "removed" }), card("d", { status: "approved" })]), { draft: 1, approved: 2, removed: 1 });

// ---------------------------------------------------------------- 4. run states in words
eq("no run, no cards", V.runView(null, { draft: 0, approved: 0, removed: 0 }).kind, "none");
ok("no run, no cards: says how it fills", /star|tap/i.test(V.runView(null, { draft: 0, approved: 0, removed: 0 }).body));
eq("live, 4 moments", V.runView({ status: "live", moments: 4 }, { draft: 0, approved: 0, removed: 0 }).body, "Listening: 4 moments so far.");
eq("live, 1 moment", V.runView({ status: "live", moments: 1 }, { draft: 0, approved: 0, removed: 0 }).body, "Listening: 1 moment so far.");
eq("live, none yet", V.runView({ status: "live", moments: 0 }, { draft: 0, approved: 0, removed: 0 }).body, "Listening: no moments yet.");
eq("live with a missing count", V.runView({ status: "live" }, { draft: 0, approved: 0, removed: 0 }).body, "Listening: no moments yet.");
eq("judging", V.runView({ status: "judging" }, { draft: 0, approved: 0, removed: 0 }).kind, "judging");
ok("ready with cards says nothing is on the TV yet", /Nothing is on the TV until you show it/.test(V.runView({ status: "ready" }, { draft: 5, approved: 0, removed: 0 }).body));
eq("ready, five cards", V.runView({ status: "ready" }, { draft: 5, approved: 0, removed: 0 }).title, "Highlights are ready");
// After the teacher showed some: the box must not keep saying "to check / nothing is on the TV".
{
  const all = V.runView({ status: "ready" }, { draft: 0, approved: 5, removed: 0 });
  eq("all shown: checked, in words", all.body, "All checked: 5 on the TV list.");
  eq("all shown: title", all.title, "Highlights checked");
  ok("all shown: no 'nothing is on the TV'", !/Nothing is on the TV|to check/.test(all.body));
  const some = V.runView({ status: "ready" }, { draft: 2, approved: 3, removed: 0 });
  eq("some shown, some to decide", some.body, "2 more to check. The 3 you showed are on the TV list.");
  eq("shown and removed", V.runView({ status: "ready" }, { draft: 0, approved: 4, removed: 1 }).body, "All checked: 4 on the TV list, 1 removed.");
  eq("all removed", V.runView({ status: "ready" }, { draft: 0, approved: 0, removed: 2 }).body, "All checked: none will be shown (2 removed).");
  eq("no run row but cards: the same words", V.runView(null, { draft: 0, approved: 1, removed: 0 }).body, "All checked: 1 on the TV list.");
}
eq("ready with no cards", V.runView({ status: "ready" }, { draft: 0, approved: 0, removed: 0 }).title, "Nothing to show from this lesson");
{ const f = V.runView({ status: "failed", reason: "consent_missing" }, { draft: 0, approved: 0, removed: 0 });
  eq("failed: a known code is worded", f.body, "A child's family has not agreed to the lesson being listened to. Nothing was sent to the TV.");
  eq("failed: the raw reason is kept for Details", f.detail, "consent_missing");
  eq("failed tone", f.tone, "danger"); }
eq("failed: an unknown code is not shown as the body", V.runView({ status: "failed", reason: "E_WEIRD_42" }, { draft: 0, approved: 0, removed: 0 }).body, "Nothing was sent to the TV.");
eq("failed: a plain sentence is kept", V.runView({ status: "failed", reason: "The assistant was busy" }, { draft: 0, approved: 0, removed: 0 }).body, "The assistant was busy. Nothing was sent to the TV.");
eq("failed with no reason", V.runView({ status: "failed" }, { draft: 0, approved: 0, removed: 0 }).body, "Nothing was sent to the TV.");
eq("skipped: class off", V.runView({ status: "skipped", reason: "class_off" }, { draft: 0, approved: 0, removed: 0 }).body, "Lesson listening is switched off for this class.");
eq("skipped with no reason", V.runView({ status: "skipped" }, { draft: 0, approved: 0, removed: 0 }).body, "This lesson was left out. Nothing goes on the TV.");
for (const st of ["live", "judging", "ready", "failed", "skipped"]) ok(`${st}: a title`, V.runView({ status: st }, { draft: 0, approved: 0, removed: 0 }).title.length > 3);

eq("polls while live", V.pollMs({ status: "live" }, 0), 15000);
eq("polls while judging", V.pollMs({ status: "judging" }, 0), 15000);
eq("does not poll once ready", V.pollMs({ status: "ready" }, 3), 0);
eq("does not poll once failed", V.pollMs({ status: "failed" }, 0), 0);
eq("polls while there is no run yet", V.pollMs(null, 0), 15000);
eq("does not poll with cards and no run row", V.pollMs(null, 2), 0);
eq("a lesson of today with no run and no card polls", V.pollMs(null, 0, "2026-12-01", "2026-12-01"), 15000);
eq("a lesson of an earlier day with no run never polls", V.pollMs(null, 0, "2026-11-30", "2026-12-01"), 0);
eq("a lesson of an earlier day with no run, no card, no date known: polls (unknown)", V.pollMs(null, 0, null, "2026-12-01"), 15000);
eq("a live run polls even on a later day", V.pollMs({ status: "live" }, 0, "2026-11-30", "2026-12-01"), 15000);
eq("ready never polls, cards or not", V.pollMs({ status: "ready" }, 0, "2026-12-01", "2026-12-01"), 0);

eq("class figures", V.classFigures({ status: "ready", stats: { children_spoke: 6, english_lines: 14, target_words_used: ["a", "b", "c"] } }), ["6 children spoke English", "14 English sentences found", "3 of today's words used"]);
eq("class figures, singular", V.classFigures({ status: "ready", stats: { children_spoke: 1, english_lines: 1, target_words_used: ["a"] } }), ["1 child spoke English", "1 English sentence found", "1 of today's word used"]);
eq("class figures, none", V.classFigures({ status: "live", stats: {} }), []);
eq("class figures, no stats", V.classFigures(null), []);

// ---------------------------------------------------------------- 5. the lesson header and the TV window
eq("header today", V.headerTitle("Jupiter", "2026-12-01", "17:10:00", "2026-12-01"), "Today's highlights - Jupiter, 17:10");
eq("header another day", V.headerTitle("Jupiter", "2026-11-30", "17:10:00", "2026-12-01"), "Highlights - Jupiter, Mon 30 Nov, 17:10");
eq("header with no time", V.headerTitle("Jupiter", "2026-12-01", null, "2026-12-01"), "Today's highlights - Jupiter");
eq("header with no class", V.headerTitle("", "2026-12-01", "09:05", "2026-12-01"), "Today's highlights - Class, 09:05");
eq("day label", V.dayLabel("2026-12-01"), "Tue 1 Dec");
eq("Hanoi today, before midnight in Hanoi", V.hanoiToday(Date.UTC(2026, 11, 1, 16, 59)), "2026-12-01");
eq("Hanoi today, after midnight in Hanoi", V.hanoiToday(Date.UTC(2026, 11, 1, 17, 0)), "2026-12-02");

// The lesson ends 18:30 in Hanoi (11:30 UTC): the pick-up window closes at 18:45 (11:45 UTC).
const end = Date.UTC(2026, 11, 1, 11, 30);
const closes = end + 15 * 60000;
eq("TV until: lesson end + 15", V.tvWindow("2026-12-01", "18:30:00", end).until, "18:45");
eq("TV window knows when it closes", V.tvWindow("2026-12-01", "18:30:00", end).untilMs, closes);
eq("TV window open at the lesson's end", V.tvWindow("2026-12-01", "18:30:00", end).over, false);
eq("TV window open at 18:45 exactly", V.tvWindow("2026-12-01", "18:30:00", closes).over, false);
eq("TV window over a minute later", V.tvWindow("2026-12-01", "18:30:00", closes + 1).over, true);
eq("TV until, across the hour", V.tvWindow("2026-12-01", "17:55", end).until, "18:10");
eq("TV until, across midnight", V.tvWindow("2026-12-01", "23:50:00", end).until, "00:05");
eq("TV window with no end time", V.tvWindow("2026-12-01", null, end), null);

const open = V.tvWindow("2026-12-01", "18:30:00", end);
const over = V.tvWindow("2026-12-01", "18:30:00", closes + 3600000);
eq("TV sentence while open", V.onTvSentence(open).en, "On the reception TV until 18:45, and at the next drop-off.");
ok("TV sentence, Vietnamese names the time", V.onTvSentence(open).vi.includes("18:45"));
eq("TV sentence with the last day", V.onTvSentence(open, { showUntil: "2026-12-08", todayIso: "2026-12-01" }).en, "On the reception TV until 18:45, and at the next drop-off (until Tue 8 Dec).");
ok("TV sentence with no lesson times still says something", /pick-up/.test(V.onTvSentence(null).en));
// Approved BEFORE the window closed: it really was on the TV.
{
  const s1 = V.onTvSentence(over, { showUntil: "2026-12-08", todayIso: "2026-12-01", approvedAtMs: closes - 60000 });
  eq("approved in time, window over: was on the TV", s1.en, "It was on the reception TV until 18:45. It shows again at the next drop-off (until Tue 8 Dec).");
  ok("approved in time: Vietnamese too", s1.vi.includes("18:45"));
  eq("approved at the very end still counts", /was on the reception TV/.test(V.onTvSentence(over, { approvedAtMs: closes }).en), true);
}
// Approved AFTER the window closed: never shown at pick-up, so it must not say it was.
{
  const s2 = V.onTvSentence(over, { showUntil: "2026-12-08", todayIso: "2026-12-01", approvedAtMs: closes + 60000 });
  ok("approved late: never says it was on the TV", !/was on the reception TV/.test(s2.en) && !/Đã hiện trên TV/.test(s2.vi));
  ok("approved late: says it shows at the next drop-off", /next drop-off/.test(s2.en) && /pick-up time \(18:45\) has passed/.test(s2.en));
  const s3 = V.onTvSentence(over, { approvedAtMs: null });
  ok("approval time unknown: does not claim it was on the TV", !/was on the reception TV/.test(s3.en));
}
// show_until has passed: no drop-off promise.
{
  const s4 = V.onTvSentence(open, { showUntil: "2026-11-30", todayIso: "2026-12-01" });
  ok("show_until past: no 'next drop-off'", !/drop-off/.test(s4.en) && /has ended/.test(s4.en));
  const s5 = V.onTvSentence(over, { showUntil: "2026-11-30", todayIso: "2026-12-01", approvedAtMs: 0 });
  ok("show_until past, window over: still no drop-off promise", !/drop-off/.test(s5.en));
  ok("show_until today is not past", /next drop-off/.test(V.onTvSentence(open, { showUntil: "2026-12-01", todayIso: "2026-12-01" }).en));
}
eq("earliest approval time", V.earliestApprovedMs([{ status: "approved", decided_at: "2026-12-01T11:50:00Z" }, { status: "approved", decided_at: "2026-12-01T11:40:00Z" }, { status: "removed", decided_at: "2026-12-01T10:00:00Z" }]), Date.UTC(2026, 11, 1, 11, 40));
eq("earliest approval: none approved", V.earliestApprovedMs([{ status: "draft" }]), null);
eq("earliest approval: an approved card with no time is unknown", V.earliestApprovedMs([{ status: "approved", decided_at: null }]), null);

// ---------------------------------------------------------------- 6. the RPC's answer, and the refusals
eq("decision read", V.readDecision({ approved: 4, removed: 1, refused: 1, refused_cards: [{ card_id: "x", reason: "opted_out" }] }),
  { approved: 4, removed: 1, refused: 1, refusedCards: [{ card_id: "x", reason: "opted_out" }] });
eq("decision: junk reads as zeros", V.readDecision(null), { approved: 0, removed: 0, refused: 0, refusedCards: [] });
eq("decision: an unknown reason is 'not enrolled'", V.readDecision({ refused_cards: [{ card_id: "x", reason: "??" }] }).refusedCards, [{ card_id: "x", reason: "not_enrolled" }]);
eq("decision: a refusal without an id is dropped", V.readDecision({ refused_cards: [{ reason: "opted_out" }] }).refusedCards, []);
eq("decision: the refused count is at least the list", V.readDecision({ refused: 0, refused_cards: [{ card_id: "x", reason: "opted_out" }] }).refused, 1);
ok("refusal: opted out is in plain words, both languages", /family said no/.test(V.refusalWords("opted_out").en) && V.refusalWords("opted_out").vi.length > 10);
ok("refusal: not enrolled is in plain words, both languages", /no longer in the class/.test(V.refusalWords("not_enrolled").en) && V.refusalWords("not_enrolled").vi.length > 10);
eq("summary", V.decisionSummary({ approved: 4, removed: 1, refused: 1, refusedCards: [] }), "4 cards are on the TV list, 1 removed, 1 could not be shown.");
eq("summary, one card", V.decisionSummary({ approved: 1, removed: 0, refused: 0, refusedCards: [] }), "1 card is on the TV list.");
eq("summary, nothing", V.decisionSummary({ approved: 0, removed: 0, refused: 0, refusedCards: [] }), "Nothing changed.");

// ---------------------------------------------------------------- 7. the tables are not installed yet
ok("42P01 is 'not switched on'", V.isMissingHighlights({ code: "42P01", message: 'relation "lesson_highlight_runs" does not exist' }));
ok("PGRST205 is 'not switched on'", V.isMissingHighlights({ code: "PGRST205", message: "Could not find the table 'public.lesson_highlight_cards' in the schema cache" }));
ok("a missing function is 'not switched on'", V.isMissingHighlights({ code: "PGRST202", message: "Could not find the function public.lesson_highlights_decide" }));
ok("a schema-cache message with no code", V.isMissingHighlights({ message: "relation lesson_highlight_cards does not exist" }));
ok("another error is an error", !V.isMissingHighlights({ code: "42501", message: "permission denied for table lesson_highlight_cards" }));
ok("no error is no error", !V.isMissingHighlights(null) && !V.isMissingHighlights(undefined));

// ---------------------------------------------------------------- 8. the staff-only why
ok("the lib no longer carries its own name rule (the app has src/lib/givenName.ts)", V.firstName === undefined);

{
  const w = V.whyLines({ score: 7.123, evidence: "Used the new word on her own", word_count: 6, target_hit: true, agreed_words: ["i", "like"], deep: { a: 1 }, empty: "", nothing: null, fn: undefined });
  eq("why: the assistant's note comes first", w[0], { key: "evidence", label: "The assistant's note", value: "Used the new word on her own" });
  ok("why: numbers rounded", w.some((l) => l.label === "Score" && l.value === "7.12"));
  ok("why: booleans in words", w.some((l) => l.label === "Today's word used" && l.value === "yes"));
  ok("why: short lists joined", w.some((l) => l.label === "Agreed words" && l.value === "i, like"));
  ok("why: objects and empties left out", !w.some((l) => ["Deep", "Empty", "Nothing", "Fn"].includes(l.label)));
}
eq("why: not an object", V.whyLines("x"), []);
eq("why: null", V.whyLines(null), []);
eq("why: an array is not an object", V.whyLines([1, 2]), []);
eq("why: capped", V.whyLines(Object.fromEntries(Array.from({ length: 20 }, (_, i) => ["k" + i, "v"])), 3).length, 3);
{
  const dup = V.whyLines({ words: "a b", word_count: 2 });
  eq("why: two fields with one label have different keys", dup.map((l) => l.label), ["Words", "Words"]);
  ok("why: keys are unique", new Set(dup.map((l) => l.key)).size === dup.length);
}
ok("why: a long note is cut", V.whyLines({ evidence: "x".repeat(500) })[0].value.length <= 280);
ok("why: where a line came from is named", V.whyLines({ attributed: "seat" }).some((w) => w.label === "Tied to the child by" && w.value === "seat"));

// ---- the fill-in (owner, 7 Dec 2026): a highlight for every child present
{
  const A = "aaaaaaaa-0000-4000-8000-000000000001", B = "bbbbbbbb-0000-4000-8000-000000000002", C = "cccccccc-0000-4000-8000-000000000003";
  ok("fill-in: nothing to offer when every child present has a card", V.fillInPanel([A, B], [B, A.toUpperCase()]) === null);
  const one = V.fillInPanel([A, B, A], [B]);
  ok("fill-in: one child waiting, counted once, in English and Vietnamese",
    one?.waiting === 1 && one.title === "1 child in the lesson has no highlight yet" && /1 bạn/.test(one.titleVi) && one.button === "Find a highlight");
  const two = V.fillInPanel([A, B, C], [B]);
  ok("fill-in: two waiting", two?.waiting === 2 && two.title === "2 children in the lesson have no highlight yet" && two.button === "Find their highlights");
  ok("fill-in: a card of a child not present does not count", V.fillInPanel([A], [C])?.waiting === 1);
  const res = (x) => V.fillInResult(x);
  ok("fill-in result: drafts added", res({ status: "ready", cards: 2 }).tone === "success" && res({ status: "ready", cards: 2 }).text === "2 new drafts added. Check them above.");
  ok("fill-in result: one draft", res({ status: "ready", cards: 1 }).text === "1 new draft added. Check it above.");
  ok("fill-in result: nothing found says why", res({ status: "skipped", reason: "No line long enough." }).tone === "info" && res({ status: "skipped", reason: "No line long enough." }).text === "No line long enough.");
  ok("fill-in result: a failure keeps the server's reason", res({ status: "failed", reason: "Take the register first, then try again." }).tone === "error");
  ok("fill-in result: a refusal without a body", res({ error: "Not permitted" }).text === "Not permitted" && res(null).tone === "error");
}

console.log(`\nlesson-highlights-view: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

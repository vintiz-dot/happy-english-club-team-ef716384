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

// ---------------------------------------------------------------- 3. the one tap
const set = (...ids) => new Set(ids);
const three = [card("a"), card("b"), card("c")];
eq("nothing dropped: approve all", V.planDecision(three, set()), { approve: ["a", "b", "c"], remove: [] });
eq("one dropped draft goes in remove", V.planDecision(three, set("b")), { approve: ["a", "c"], remove: ["b"] });
eq("every card dropped", V.planDecision(three, set("a", "b", "c")), { approve: [], remove: ["a", "b", "c"] });
eq("a decided card is never in the lists", V.planDecision([card("a", { status: "approved" }), card("b", { status: "removed" }), card("c")], set("a", "b")), { approve: ["c"], remove: [] });
eq("a drop id that is no card is ignored", V.planDecision(three, set("nope")), { approve: ["a", "b", "c"], remove: [] });
eq("no cards", V.planDecision([], set()), { approve: [], remove: [] });
// "remove wins" is the server's rule; the page never puts a card in both lists
{ const p = V.planDecision(three, set("a")); ok("no card in both lists", !p.approve.some((x) => p.remove.includes(x))); }

eq("button, nothing dropped", V.primaryAction(three, set()), { label: "Show all on TV", labelVi: "Hiện tất cả lên TV", disabled: false });
eq("button, one dropped", V.primaryAction(three, set("a")).label, "Show 2 on TV");
eq("button, all dropped sends the removals", V.primaryAction(three, set("a", "b", "c")).label, "Show none on TV");
ok("button, all dropped is still pressable", V.primaryAction(three, set("a", "b", "c")).disabled === false);
eq("button, nothing left to decide", V.primaryAction([card("a", { status: "approved" })], set()).disabled, true);
eq("button, new draft after an approval", V.primaryAction([card("a", { status: "approved" }), card("b")], set()).label, "Show 1 new on TV");
eq("button, no cards", V.primaryAction([], set()).disabled, true);

ok("a draft is dropped by the local set", V.isDropped(card("a"), set("a")) && !V.isDropped(card("a"), set()));
ok("a removed card is dropped whatever the set", V.isDropped(card("a", { status: "removed" }), set()));
ok("an approved card is not dropped, even if the set holds its id", !V.isDropped(card("a", { status: "approved" }), set("a")));
eq("counts", V.countCards([card("a"), card("b", { status: "approved" }), card("c", { status: "removed" }), card("d", { status: "approved" })]), { draft: 1, approved: 2, removed: 1 });

// ---------------------------------------------------------------- 4. run states in words
eq("no run, no cards", V.runView(null, 0).kind, "none");
ok("no run, no cards: says how it fills", /star|tap/i.test(V.runView(null, 0).body));
eq("live, 4 moments", V.runView({ status: "live", moments: 4 }, 0).body, "Listening: 4 moments so far.");
eq("live, 1 moment", V.runView({ status: "live", moments: 1 }, 0).body, "Listening: 1 moment so far.");
eq("live, none yet", V.runView({ status: "live", moments: 0 }, 0).body, "Listening: no moments yet.");
eq("live with a missing count", V.runView({ status: "live" }, 0).body, "Listening: no moments yet.");
eq("judging", V.runView({ status: "judging" }, 0).kind, "judging");
ok("ready with cards says nothing is on the TV yet", /Nothing is on the TV until you show it/.test(V.runView({ status: "ready" }, 5).body));
eq("ready, five cards", V.runView({ status: "ready" }, 5).title, "Highlights are ready");
eq("ready with no cards", V.runView({ status: "ready" }, 0).title, "Nothing to show from this lesson");
{ const f = V.runView({ status: "failed", reason: "consent_missing" }, 0);
  eq("failed: a known code is worded", f.body, "A child's family has not agreed to the lesson being listened to. Nothing was sent to the TV.");
  eq("failed: the raw reason is kept for Details", f.detail, "consent_missing");
  eq("failed tone", f.tone, "danger"); }
eq("failed: an unknown code is not shown as the body", V.runView({ status: "failed", reason: "E_WEIRD_42" }, 0).body, "Nothing was sent to the TV.");
eq("failed: a plain sentence is kept", V.runView({ status: "failed", reason: "The assistant was busy" }, 0).body, "The assistant was busy. Nothing was sent to the TV.");
eq("failed with no reason", V.runView({ status: "failed" }, 0).body, "Nothing was sent to the TV.");
eq("skipped: class off", V.runView({ status: "skipped", reason: "class_off" }, 0).body, "Lesson listening is switched off for this class.");
eq("skipped with no reason", V.runView({ status: "skipped" }, 0).body, "This lesson was left out. Nothing goes on the TV.");
for (const st of ["live", "judging", "ready", "failed", "skipped"]) ok(`${st}: a title`, V.runView({ status: st }, 0).title.length > 3);

eq("polls while live", V.pollMs({ status: "live" }, 0), 15000);
eq("polls while judging", V.pollMs({ status: "judging" }, 0), 15000);
eq("does not poll once ready", V.pollMs({ status: "ready" }, 3), 0);
eq("does not poll once failed", V.pollMs({ status: "failed" }, 0), 0);
eq("polls while there is no run yet", V.pollMs(null, 0), 15000);
eq("does not poll with cards and no run row", V.pollMs(null, 2), 0);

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
eq("TV until: lesson end + 15", V.tvWindow("2026-12-01", "18:30:00", end).until, "18:45");
eq("TV window open at the lesson's end", V.tvWindow("2026-12-01", "18:30:00", end).over, false);
eq("TV window open at 18:45 exactly", V.tvWindow("2026-12-01", "18:30:00", end + 15 * 60000).over, false);
eq("TV window over a minute later", V.tvWindow("2026-12-01", "18:30:00", end + 15 * 60000 + 1).over, true);
eq("TV until, across the hour", V.tvWindow("2026-12-01", "17:55", end).until, "18:10");
eq("TV until, across midnight", V.tvWindow("2026-12-01", "23:50:00", end).until, "00:05");
eq("TV window with no end time", V.tvWindow("2026-12-01", null, end), null);
eq("TV sentence while open", V.onTvSentence({ until: "18:45", over: false }).en, "On the reception TV until 18:45, and at the next drop-off.");
ok("TV sentence, Vietnamese names the time", V.onTvSentence({ until: "18:45", over: false }).vi.includes("18:45"));
eq("TV sentence after the window", V.onTvSentence({ until: "18:45", over: true }).en, "It was on the reception TV until 18:45. It shows again at the next drop-off.");
eq("TV sentence with the last day", V.onTvSentence({ until: "18:45", over: false }, "2026-12-08").en, "On the reception TV until 18:45, and at the next drop-off (until Tue 8 Dec).");
ok("TV sentence with no lesson times still says something", /pick-up/.test(V.onTvSentence(null).en));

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

// ---------------------------------------------------------------- 8. names, and the staff-only why
eq("first name", V.firstName("Minh Khoi"), "Minh");
eq("first name, one word", V.firstName("Potato"), "Potato");
eq("first name, padded", V.firstName("  Lan  Anh "), "Lan");
eq("first name, unknown", V.firstName(null), "A child");

{
  const w = V.whyLines({ score: 7.123, evidence: "Used the new word on her own", word_count: 6, target_hit: true, agreed_words: ["i", "like"], deep: { a: 1 }, empty: "", nothing: null, fn: undefined });
  eq("why: the assistant's note comes first", w[0], { label: "The assistant's note", value: "Used the new word on her own" });
  ok("why: numbers rounded", w.some((l) => l.label === "Score" && l.value === "7.12"));
  ok("why: booleans in words", w.some((l) => l.label === "Today's word used" && l.value === "yes"));
  ok("why: short lists joined", w.some((l) => l.label === "Agreed words" && l.value === "i, like"));
  ok("why: objects and empties left out", !w.some((l) => ["Deep", "Empty", "Nothing", "Fn"].includes(l.label)));
}
eq("why: not an object", V.whyLines("x"), []);
eq("why: null", V.whyLines(null), []);
eq("why: an array is not an object", V.whyLines([1, 2]), []);
eq("why: capped", V.whyLines(Object.fromEntries(Array.from({ length: 20 }, (_, i) => ["k" + i, "v"])), 3).length, 3);
ok("why: a long note is cut", V.whyLines({ evidence: "x".repeat(500) })[0].value.length <= 280);

console.log(`\nlesson-highlights-view: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

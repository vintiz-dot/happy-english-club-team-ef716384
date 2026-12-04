// Lesson reports, stage A, without a database:
//   - src/lib/lessonReportApproval.ts: what the review screen sends to
//     approve_lesson_report. Families read class_part and their own child's
//     part, so nothing staff-only (gaps, name moments, evidence, sources) may
//     reach either, another child's work never reaches a child's part, and
//     only ticked photos of this lesson are shared.
//   - supabase/functions/_lib/lesson-report-draft.ts: the AI reply checked
//     against the records before it is saved (children, work, photos and
//     quoted lines must be real; attendance and points are the records').
// Made-up ids and words only.
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import { transform } from "esbuild";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };
const eq = (n, g, w) => { const a = JSON.stringify(g), b = JSON.stringify(w); ok(n, a === b, a === b ? "" : `got ${a}, want ${b}`); };

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const dir = mkdtempSync(join(tmpdir(), "lr-approval-"));
async function load(rel, name) {
  const src = readFileSync(resolve(repo, rel), "utf8");
  ok(`${rel} imports nothing`, !/^\s*import\s/m.test(src));
  const out = join(dir, name);
  writeFileSync(out, (await transform(src, { loader: "ts", format: "esm" })).code);
  return import(pathToFileURL(out).href);
}
const A = await load("src/lib/lessonReportApproval.ts", "approval.mjs");
const D = await load("supabase/functions/_lib/lesson-report-draft.ts", "draft.mjs");

const hasKey = (v, keys) => {
  if (Array.isArray(v)) return v.some((x) => hasKey(x, keys));
  if (v && typeof v === "object") return Object.entries(v).some(([k, x]) => keys.includes(k) || hasKey(x, keys));
  return false;
};
const STAFF_ONLY = ["gaps", "name_moments", "name_moments_accepted", "evidence", "sources", "speaking", "speaking_end"];

// ---------------------------------------------------------------- the draft check (edge function)
const K1 = "k1", K2 = "k2", OUTSIDER = "k9";
const ctx = {
  enrolled: new Set([K1, K2]),
  workOwner: new Map([["w1", K1], ["w2", K2]]),
  photos: new Map([["p1", { kind: "whiteboard", caption: null }], ["p2", { kind: "class", caption: "staff note" }]]),
  attendance: new Map([[K1, "Present"], [K2, "Absent"]]),
  points: new Map([[K1, 5]]),
  homework: [{ homework_id: "h1", title: "Workbook p.4", due_date: "2026-11-25" }],
  transcript: [{ t: 61, text: "Two cat are sleeping", teacher: false }, { t: 90, text: "Well done, Bee, that is right", teacher: true }],
  transcriptNote: null,
  workCount: 2,
};
const workText = new Map([["w1", "I has a dog"], ["w2", ""]]);
const reply = {
  lesson: { title: "Animals", title_vi: "Động vật", summary: "We learned animals.", summary_vi: "Chúng tôi học về động vật." },
  objectives: [{ text: "Name animals", text_vi: "", met: "yes", evidence: "e" }, { text: "Plurals", text_vi: "", met: "maybe", evidence: "" }],
  gaps: [
    { issue: "Plural -s", kind: "grammar", who: "some", evidence: [{ t: 10, quote: "two cat are sleeping" }], suggestion: "" },
    { issue: "Invented", kind: "gap", who: "class", evidence: [{ t: 5, quote: "a line nobody said" }], suggestion: "" },
    { issue: "Has/have", kind: "grammar", who: "some", evidence: [{ t: 0, quote: "I has a dog" }], suggestion: "" },
  ],
  students: [
    { student_id: K1, highlight: "Good", highlight_vi: "", focus_next: "", focus_next_vi: "", work_ids: ["w1", "w2", "wX"],
      name_moments: [{ t: 88, quote: "Well done, Bee", why: "praise" }, { t: 3, quote: "Bee said something", why: "made up" }] },
    { student_id: OUTSIDER, highlight: "Not in this class", highlight_vi: "", focus_next: "", focus_next_vi: "", work_ids: [], name_moments: [] },
  ],
  photos: [{ photo_id: "p1", caption: "The board", caption_vi: "Bảng" }, { photo_id: "pX", caption: "Other lesson", caption_vi: "" }],
  quiz: { title: "Review", questions: [
    { id: "a", kind: "choice", prompt: "A cat is ...", prompt_vi: "", options: ["an animal", "a fruit"], answer: "an animal", accept: [], explain: "", explain_vi: "", objective: 0 },
    { id: "b", kind: "choice", prompt: "Bad", prompt_vi: "", options: ["x", "y"], answer: "z", accept: [], explain: "", explain_vi: "", objective: 0 },
    { id: "c", kind: "order", prompt: "Order it", prompt_vi: "", options: ["are", "two cats", "sleeping"], answer: "two cats are sleeping", accept: [], explain: "", explain_vi: "", objective: 9 },
  ] },
};
const body = D.cleanDraft(reply, ctx, workText);
eq("a child not enrolled gets no part; every enrolled child does", body.students.map((s) => s.student_id), [K1, K2]);
eq("attendance and points are the records', not the reply's", body.students.map((s) => [s.attendance, s.points]), [["Present", 5], ["Absent", 0]]);
eq("work ids: only that child's own", body.students.map((s) => s.work_ids), [["w1"], ["w2"]]);
eq("a name moment stays only if the transcript has it, at the line's time",
  body.students[0].name_moments.map((m) => [m.t, m.quote]), [[90, "Well done, Bee"]]);
eq("gaps: an invented quote is dropped; kept quotes carry the line's time (or -1 from work)",
  body.gaps.map((g) => [g.issue, g.evidence.map((e) => e.t)]), [["Plural -s", [61]], ["Has/have", [-1]]]);
eq("photos: only this lesson's, class photos not shared by default",
  body.photos.map((p) => [p.photo_id, p.share, p.caption]), [["p1", true, "The board"], ["p2", false, "staff note"]]);
eq("quiz: a broken question is dropped, the rest renumbered, objective bounded",
  body.quiz.questions.map((q) => [q.id, q.kind, q.objective]), [["q1", "choice", 0], ["q2", "order", 0]]);
eq("objective met outside the list reads unknown", body.objectives.map((o) => o.met), ["yes", "unknown"]);
eq("homework is the records'", body.homework, [{ homework_id: "h1", title: "Workbook p.4", due_date: "2026-11-25" }]);
{
  const none = D.cleanDraft(reply, { ...ctx, transcript: null, transcriptNote: "Not read" }, workText);
  eq("without a transcript there are no name moments", none.students.flatMap((s) => s.name_moments).length, 0);
  eq("...and sources says why", [none.sources.transcript, none.sources.transcript_note], [false, "Not read"]);
}
eq("a lesson at 17:30-19:00 in Hanoi reads work from 10:30Z to 12:30Z",
  D.lessonWindow("2026-11-21", "17:30:00", "19:00:00"), { from: "2026-11-21T10:30:00.000Z", to: "2026-11-21T12:30:00.000Z" });
ok("the reply schema closes every object (structured outputs)", !JSON.stringify(D.DRAFT_JSON_SCHEMA).includes('"additionalProperties":true'));

// ---------------------------------------------------------------- the approval mapping (review screen)
const draft = A.readDraft(body);
draft.students[0].name_moments[0].decision = null;
const review = { comments: { [K1]: "  Lovely work today.  " }, excluded: [], quiz: { include: true, due_date: "2026-11-28", points: 10, body: null } };
eq("a name suggestion still undecided blocks approval", A.approvalProblems(draft, review), ["Accept or delete 1 name suggestion."]);
draft.students[0].name_moments[0].decision = "accepted";
eq("decided, it may be approved", A.approvalProblems(draft, review), []);

const rec = { sessionId: "s1", enrolled: [K1, K2], workOwner: { w1: K1, w2: K2 }, lessonPhotoIds: ["p1", "p2"], model: "claude-opus-5-5" };
draft.students[0].work_ids.push("w2");             // another child's work slipped in
draft.photos.push({ photo_id: "pX", share: true, caption: "x", caption_vi: "" }); // not this lesson's
draft.students.push({ ...draft.students[1], student_id: OUTSIDER });
const args = A.buildApproval(draft, review, rec);
eq("class_part has exactly the documented fields", Object.keys(args.p_class_part).sort(),
  ["activities", "class_focus", "homework", "lesson", "objectives", "parents", "photo_captions", "schema", "structures", "taught", "words"]);
ok("class_part holds nothing staff-only", !hasKey(args.p_class_part, STAFF_ONLY));
ok("no child's part holds anything staff-only", !hasKey(args.p_students, STAFF_ONLY));
eq("objectives keep text, text_vi and met only", Object.keys(args.p_class_part.objectives[0]), ["text", "text_vi", "met"]);
eq("parts only for enrolled children", args.p_students.map((s) => s.student_id), [K1, K2]);
eq("a child's work_ids are only their own", args.p_students.map((s) => s.part.work_ids), [["w1"], ["w2"]]);
eq("a child's part has the documented fields", Object.keys(args.p_students[0].part).sort(),
  ["attendance", "focus_next", "focus_next_vi", "highlight", "highlight_vi", "points", "teacher_comment", "work_ids"]);
eq("the teacher's line is carried, trimmed", args.p_students[0].part.teacher_comment, "Lovely work today.");
eq("staff_part: gaps, accepted name moments, sources, model",
  [Object.keys(args.p_staff_part).sort(), args.p_staff_part.name_moments_accepted],
  [["gaps", "model", "name_moments_accepted", "sources"], [{ student_id: K1, t: 90, quote: "Well done, Bee" }]]);
eq("shared photos: ticked and this lesson's only", args.p_photo_ids, ["p1"]);
eq("captions only for shared photos", Object.keys(args.p_class_part.photo_captions), ["p1"]);
eq("the quiz carries title, body (the questions as text), due date, points and questions", Object.keys(args.p_quiz), ["title", "body", "due_date", "points", "questions"]);
ok("the body lists the questions and never an answer", /1. /.test(args.p_quiz.body) && !args.p_quiz.questions.some((q) => q.answer && args.p_quiz.body.includes(q.answer) && !(q.options || []).includes(q.answer)));
{
  const d2 = A.readDraft(body);
  d2.students[0].name_moments[0].decision = "deleted";
  const a2 = A.buildApproval(d2, { ...review, excluded: [K2], quiz: { ...review.quiz, include: false } }, rec);
  eq("a deleted name moment is not stored", a2.p_staff_part.name_moments_accepted, []);
  eq("an excluded child gets no part", a2.p_students.map((s) => s.student_id), [K1]);
  eq("no quiz when the teacher leaves it out", a2.p_quiz, null);
  d2.quiz.questions[0].answer = "a vegetable";
  eq("a choice whose answer is not a choice is refused",
    A.approvalProblems(d2, review), ["Question 1 its answer is not one of the choices."]);
  d2.objectives = d2.objectives.slice(0, 1);
  ok("one objective is not enough", A.approvalProblems(d2, review).includes("Keep 2 to 4 objectives."));
}

// ---------------------------------------------------------------- a pasted transcript feeds the draft like the monitor's
{
  const meet = ["Victor Moronu: Good morning everyone", "Anna: Good morning teacher", "Victor Moronu: Open your books", "Anna: Page ten", "Victor Moronu: Read it", "Anna: Okay"].join("\n");
  const l = D.readPastedTranscript(meet, ["Victor Moronu"]);
  eq("a labelled paste is read line by line", l.length, 6);
  eq("the teacher's lines are the teacher's, nobody else's", l.map((x) => x.teacher), [true, false, true, false, true, false]);
  ok("no speaker name rides along", !l.some((x) => "speaker" in x || "who" in x));
  const vtt = "WEBVTT\n\n00:00:05.000 --> 00:00:08.000\n<v Teacher>Hello class</v>\n\n00:00:09.000 --> 00:00:12.000\n<v Mai>Hello</v>";
  eq("WebVTT keeps its clock", D.readPastedTranscript(vtt).map((x) => [x.t, x.text, x.teacher]), [[5, "Hello class", true], [9, "Hello", false]]);
  eq("plain text is read line by line, in order", D.readPastedTranscript("one two\nthree four").map((x) => [x.t, x.text]), [[0, "one two"], [1, "three four"]]);
  eq("a summary of 'Heading: text' lines is not a conversation", D.readPastedTranscript("Lesson Review: Day and Night\nClass type: Young learners").every((x) => !x.teacher), true);
  const long = "x".repeat(250);
  const rows = [
    { id: "a", transcript_date: "2026-11-20", raw_text: long, analysis: {} },
    { id: "b", transcript_date: "2026-11-20", raw_text: long, session_id: "S2", analysis: {} },
    { id: "c", transcript_date: "2026-11-21", raw_text: long, analysis: { session_match: { session_id: "S1" } } },
    { id: "d", transcript_date: "2026-11-20", raw_text: "short", analysis: {} },
  ];
  eq("filed under another lesson is not this lesson's", D.pickPastedTranscript([rows[1]], "S1", "2026-11-20", 1), null);
  eq("a person's choice wins over the date", D.pickPastedTranscript([rows[2]], "S1", "2026-11-20", 2)?.id, "c");
  eq("the same day with one lesson matches", D.pickPastedTranscript([rows[0]], "S1", "2026-11-20", 1)?.id, "a");
  eq("two lessons that day and no choice: nothing is guessed", D.pickPastedTranscript([rows[0]], "S1", "2026-11-20", 2), null);
  eq("a stub is not a transcript", D.pickPastedTranscript([rows[3]], "S1", "2026-11-20", 1), null);
  // 30 Nov 2026 (Mars): the recorder started late; the start was recorded on a phone and filed under the lesson.
  eq("with no same-day guess (0 lessons), only a person's filing counts", D.pickPastedTranscript([rows[0], rows[2]], "S1", "2026-11-20", 0)?.id, "c");
  eq("late start: the first sample's time less the pre-start, after the lesson's start",
    D.lateStartSeconds({ started_at: "2026-11-30T13:04:45Z", pre_start_ms: 0, scheduled_start: "2026-11-30T12:30:00Z" }), 2085);
  eq("on time (a pre-roll before the start) is 0", D.lateStartSeconds({ started_at: "2026-11-30T12:26:00Z", pre_start_ms: 1000, scheduled_start: "2026-11-30T12:30:00Z" }), 0);
  eq("unknown times are 0", D.lateStartSeconds({ started_at: null, scheduled_start: "2026-11-30T12:30:00Z" }), 0);
  ok("the threshold is 5 minutes", D.LATE_START_S === 300);
  const phone = [{ t: 3, text: "Good evening Mars", teacher: true }, { t: 40, text: "Open your books", teacher: true }];
  const rec = [{ t: 2, text: "Page twelve please", teacher: true }, { t: 9, text: "I have a cat", teacher: false }];
  const j = D.joinLateStart(phone, rec);
  eq("joined: the uploaded part first, then the recorder's, each on its own clock", j.lines.map((l) => [l.t, l.text]), [[3, "Good evening Mars"], [40, "Open your books"], [2, "Page twelve please"], [9, "I have a cat"]]);
  eq("joined: how many lines are the uploaded part", j.before, 2);
  eq("joined: the recorder's lines are kept whole when lines must be cut", D.joinLateStart(phone, rec, 3).lines.map((l) => l.text), ["Good evening Mars", "Page twelve please", "I have a cat"]);
  const txt = D.joinedTranscriptText(j.lines, j.before, 2085);
  ok("the prompt names both parts and the late start", /^PART 1 - recorded separately/.test(txt) && /PART 2 - the class recorder, which started about 35 minutes into the lesson/.test(txt) && txt.indexOf("Open your books") < txt.indexOf("PART 2"), txt);
}

// ---------------------------------------------------------------- sending it (Aurelia C8, R11 Major 1, the lead's addition)
// The approval goes through approve_lesson_report_if_unchanged (migrations 20261202130000 and 20261202160000, live since
// 4 Dec 2026) with the approval time the page just read, exactly as PostgREST gave it. Its refusal (APPROVAL_CHANGED,
// 40001 or PT409) is thrown and never retried; any other refusal too. C11 (R14-LI-AUTH Minor 1), an intended change: there
// is no fallback any more. PGRST202 used to send approve_lesson_report; signed-in accounts can no longer run it, so the
// page never calls it, whatever the guard answers.
console.log("=== sending the approval: guarded only, no fallback, the refusals ===");
{
  const AT = "2026-12-01T14:00:00.123456+00:00";
  const pgError = (code, message) => ({ code, message, details: null, hint: null });
  const fakeRpc = (answers) => {
    const calls = [];
    const rpc = (fn, a) => { calls.push([fn, JSON.parse(JSON.stringify(a))]); return Promise.resolve(answers[calls.length - 1]); };
    return { rpc, calls };
  };
  const sentArgs = JSON.parse(JSON.stringify(args));
  // 1. The guard is installed and the approval is still the one read: one call, the time as read, its answer.
  {
    const f = fakeRpc([{ data: { report_id: "r1", homework_id: null, approved_at: "2026-12-01T15:30:00+00:00" }, error: null }]);
    const out = await A.sendApproval(f.rpc, args, AT);
    eq("guarded: one call, to approve_lesson_report_if_unchanged", f.calls.map((c) => c[0]), ["approve_lesson_report_if_unchanged"]);
    eq("guarded: the same arguments plus the approval time read, exactly as PostgREST gave it", f.calls[0][1], { ...sentArgs, p_expected_approved_at: AT });
    eq("guarded: answers the report and its approval time", [out.report_id, out.approved_at], ["r1", "2026-12-01T15:30:00+00:00"]);
    ok("guarded: the answer no longer says which function answered (there is only one)", !("guarded" in out));
    const g = fakeRpc([{ data: { report_id: "r1", homework_id: null, approved_at: AT }, error: null }]);
    await A.sendApproval(g.rpc, args, null);
    eq("guarded: a page that saw no approval says so (null)", g.calls[0][1].p_expected_approved_at, null);
  }
  // 2. C11 (R14-LI-AUTH Minor 1): PostgREST says it has no such function (PGRST202, a schema cache being reloaded): the
  // error is thrown as it came, and nothing else is called. approve_lesson_report is never asked for, so nothing can
  // approve around the guard, even if the old function were callable again.
  {
    const missing = pgError("PGRST202", "Could not find the function public.approve_lesson_report_if_unchanged in the schema cache");
    const f = fakeRpc([{ data: null, error: missing }, { data: { report_id: "r1", homework_id: "hw1" }, error: null }]);
    let thrown = null;
    try { await A.sendApproval(f.rpc, args, AT); } catch (e) { thrown = e; }
    ok("PGRST202: thrown as it came, not taken for a changed approval", thrown === missing && !A.isApprovalChanged(thrown));
    eq("PGRST202: one call only, to the guard; approve_lesson_report is never called (no fallback)", f.calls.map((c) => c[0]), ["approve_lesson_report_if_unchanged"]);
    ok("no fallback is left in the module: no isMissingFunction, no APPROVE_RPC", !("isMissingFunction" in A) && !("APPROVE_RPC" in A));
  }
  // 3. Approved elsewhere since the page read it: thrown, nothing else called.
  {
    const refusal = pgError("40001", "APPROVAL_CHANGED: this report was approved again at 2026-12-01 14:20:00+00");
    const f = fakeRpc([{ data: null, error: refusal }]);
    let thrown = null;
    try { await A.sendApproval(f.rpc, args, AT); } catch (e) { thrown = e; }
    ok("APPROVAL_CHANGED: thrown as it came, recognised as such", thrown === refusal && A.isApprovalChanged(thrown));
    eq("APPROVAL_CHANGED: one call only: never retried, never sent through the old function", f.calls.map((c) => c[0]), ["approve_lesson_report_if_unchanged"]);
  }
  // 3b. Aurelia C9: the same refusal as PT409 (HTTP 409), once 20261202160000 is pasted: the same message, one refusal.
  {
    const refusal = pgError("PT409", "APPROVAL_CHANGED: this report was approved again at 2026-12-01 14:20:00+00");
    const f = fakeRpc([{ data: null, error: refusal }]);
    let thrown = null;
    try { await A.sendApproval(f.rpc, args, AT); } catch (e) { thrown = e; }
    ok("APPROVAL_CHANGED as PT409: thrown as it came, recognised as such", thrown === refusal && A.isApprovalChanged(thrown));
    eq("APPROVAL_CHANGED as PT409: one call only: never retried, never sent through the old function", f.calls.map((c) => c[0]), ["approve_lesson_report_if_unchanged"]);
  }
  // 4. Any other refusal: thrown, no fallback.
  {
    const refusal = pgError("42501", "Only a teacher of this class or an admin can approve its lesson report");
    const f = fakeRpc([{ data: null, error: refusal }]);
    let thrown = null;
    try { await A.sendApproval(f.rpc, args, AT); } catch (e) { thrown = e; }
    ok("another refusal: thrown, not taken for a changed approval, no fallback", thrown === refusal && !A.isApprovalChanged(thrown) && f.calls.length === 1);
  }
  eq("isApprovalChanged",
    [A.isApprovalChanged({ code: "40001", message: "APPROVAL_CHANGED" }), A.isApprovalChanged({ message: "APPROVAL_CHANGED: x" }), A.isApprovalChanged({ code: "40001", message: "could not serialize access" }),
      A.isApprovalChanged(null), A.isApprovalChanged({ code: "PGRST202", message: "Could not find the function" })],
    [true, true, false, false, false]);
  // Aurelia C9: PT409 with the words is the refusal; PT409 without them (another function's conflict) is not.
  eq("isApprovalChanged: PT409", [A.isApprovalChanged({ code: "PT409", message: "APPROVAL_CHANGED: x" }), A.isApprovalChanged({ code: "PT409", message: "conflict" })], [true, false]);
  const hook = readFileSync(resolve(repo, "src/hooks/useLessonReport.ts"), "utf8").replace(/\r\n/g, "\n");
  // The callback writes the guarded name out (scripts/pgtest/money-write-paths.test.mjs pins every rpc by its literal
  // name), once, inside the callback sendApproval receives. C11 (R14-LI-AUTH Minor 1), an intended change: the old name is
  // gone from the hook and the module, so nothing approves around the guard.
  const lib = readFileSync(resolve(repo, "src/lib/lessonReportApproval.ts"), "utf8").replace(/\r\n/g, "\n");
  ok("the page's approval goes through sendApproval, as the caller, to the guarded function only",
    /mutationFn: \(v: \{ args: ApprovalArgs; expectedApprovedAt: string \| null \}\) =>[\s\S]{0,300}?sendApproval\(\(_fn, a\) => db\.rpc\("approve_lesson_report_if_unchanged", a\), v\.args, v\.expectedApprovedAt\),/.test(hook)
    && (hook.match(/db\.rpc\("approve_lesson_report_if_unchanged"/g) ?? []).length === 1
    && !/["']approve_lesson_report["']/.test(hook) && !/["']approve_lesson_report["']/.test(lib)
    && !/PGRST202/.test(lib.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "")));
  ok("no approval hook reads the approver's name on render any more (useApproverName is gone)", !/export function useApproverName\b/.test(hook));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

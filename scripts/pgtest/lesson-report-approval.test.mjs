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
    { id: "a", kind: "choice", prompt: "A cat is ...", prompt_vi: "", options: ["an animal", "a fruit", "a toy"], answer: "an animal", accept: [], explain: "", explain_vi: "", objective: 0 },
    { id: "b", kind: "choice", prompt: "Bad", prompt_vi: "", options: ["x", "y"], answer: "z", accept: [], explain: "", explain_vi: "", objective: 0 },
    { id: "c", kind: "order", prompt: "Order it", prompt_vi: "", options: ["are", "two", "cats", "sleeping", "on", "beds"], answer: "two cats are sleeping on beds", accept: [], explain: "", explain_vi: "", objective: 9 },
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
{
  const withTeacherGap = D.cleanDraft({
    ...reply,
    gaps: [{ issue: "Teacher talk misread as child gap", kind: "grammar", who: "class", evidence: [{ t: 90, quote: "Well done, Bee, that is right" }], suggestion: "" }],
  }, ctx, workText);
  eq("gaps: a line spoken by the teacher (T:) is refused as evidence of a student gap", withTeacherGap.gaps, []);
  const tr = D.readTranscript({
    mics: { teacher_worn: true },
    lines: [
      { t: 10, text: "Good evening everyone", who: "T", src: "teacher" },
      { t: 15, text: "Only the winning team gets a sticker", src: "teacher" },
      { t: 20, text: "Move one step to the left", src: "mic3", g: "G2" },
      { t: 25, text: "They will get two points", src: "mic4", adult: true },
      { t: 30, text: "It is an orange!", src: "mic1", g: "G1" },
      { t: 35, text: "A zebra", src: "mic2", m: "k1" },
      { t: 40, text: "Plus five stars for team two", src: "mic4" },
    ],
  }, 2500, { G1: "child", G2: "teacher" });
  eq("readTranscript & transcriptText: T: for lapel/teacher-group/adult-veto, S: only for tapped or child-group, ?: for unverified mic/room lines",
    D.transcriptText(tr).split("\n"), [
      "[0:10 t=10] T: Good evening everyone",
      "[0:15 t=15] T: Only the winning team gets a sticker",
      "[0:20 t=20] T: Move one step to the left",
      "[0:25 t=25] T: They will get two points",
      "[0:30 t=30] S: It is an orange!",
      "[0:35 t=35] S: A zebra",
      "[0:40 t=40] ?: Plus five stars for team two",
    ]);
}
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
  ["attendance", "focus_next", "focus_next_vi", "highlight", "highlight_vi", "home", "home_vi", "points", "progress", "progress_vi", "teacher_comment", "work_ids"]);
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

// ---------------------------------------------------------------- grammar and writing items (owner, 9 Dec 2026)
{
  const W = { id: "w", kind: "write", prompt: "Write about your pet.", prompt_vi: "", options: ["junk"], answer: "I have a dog. It is brown. I love it because it is funny.",
    accept: [], explain: "", explain_vi: "", objective: 0, start: "", frames: ["I have ...", "It is ..."], min_words: 12, min_sentences: 3,
    checks: [{ label: "Use because", label_vi: "", any: ["because"] }, { label: "", label_vi: "", any: ["x"] }, { label: "Empty", label_vi: "", any: [] }], recycled_from: "" };
  const qs = [
    { id: "1", kind: "fix", prompt: "Two cat are sleeping.", prompt_vi: "", options: [], answer: "Two cats are sleeping.", accept: ["Two cats sleep."], explain: "", explain_vi: "", objective: 0, start: "", recycled_from: "2026-11-20" },
    { id: "2", kind: "fix", prompt: "I has a dog.", prompt_vi: "", options: [], answer: "I has a dog", accept: [], explain: "", explain_vi: "", objective: 0, start: "", recycled_from: "" },
    { id: "3", kind: "transform", prompt: "Question: She likes cats.", prompt_vi: "", options: [], answer: "Does she like cats?", accept: [], explain: "", explain_vi: "", objective: 0, start: "Does", recycled_from: "" },
    { id: "4", kind: "transform", prompt: "Past: I go.", prompt_vi: "", options: [], answer: "I went.", accept: [], explain: "", explain_vi: "", objective: 0, start: "Yesterday", recycled_from: "" },
    { id: "5", kind: "combine", prompt: "Join with because: I ran. I was late.", prompt_vi: "", options: [], answer: "I ran because I was late.", accept: [], explain: "", explain_vi: "", objective: 0, start: "", recycled_from: "" },
    W, { ...W, id: "w2" },
    ...["c1", "c2", "c3"].map((id) => ({ id, kind: "choice", prompt: "A cat is", prompt_vi: "", options: ["an animal", "a fruit"], answer: "an animal", accept: [], explain: "", explain_vi: "", objective: 0 })),
  ];
  const b = D.cleanDraft({ ...reply, quiz: { title: "Grill", questions: qs } }, ctx, workText);
  eq("grill: a fix with nothing to fix, a transform whose answer misses its start, a second write and choices with 2 options are dropped",
    b.quiz.questions.map((q) => q.kind), ["fix", "transform", "combine", "write"]);
  eq("grill: what was left out goes to the teacher with the reason",
    b.quiz.level.left_out.map((x) => x.why), ["it had nothing to fix", "its answer does not begin with its start words",
      "a choice needs 3 or more different options", "a choice needs 3 or more different options", "a choice needs 3 or more different options",
      "more of this kind than the level asks for"]);
  const [fix, tr, , wr] = b.quiz.questions;
  eq("grill: a fix keeps its accepted rewrites and where it was brought back from", [fix.accept, fix.recycled_from, fix.options], [["Two cats sleep."], "2026-11-20", []]);
  eq("grill: a transform keeps its start words", tr.start, "Does");
  eq("grill: a write keeps starters, length and only checks with a label and words",
    // 12 words asked, raised to the level's 24 (level 3 when no plan is given): never shorter than the level.
    [wr.frames, wr.min_words, wr.min_sentences, wr.checks.map((c) => c.label), wr.options], [["I have ...", "It is ..."], 24, 3, ["Use because"], []]);
  ok("grill: the reply schema names the new kinds and fields", ["fix", "transform", "combine", "write", "min_words", "checks", "recycled_from"].every((k) => JSON.stringify(D.DRAFT_JSON_SCHEMA).includes(k)));
  ok("grill: the instructions ask for the class's own mistakes, rewrites, joins, a paragraph and spaced recall",
    /kind "fix"/.test(D.DRAFT_SYSTEM) && /kind "transform"/.test(D.DRAFT_SYSTEM) && /kind "combine"/.test(D.DRAFT_SYSTEM) && /kind "write"/.test(D.DRAFT_SYSTEM) && /earlier_lessons/.test(D.DRAFT_SYSTEM));

  const reports = Array.from({ length: 9 }, (_, k) => ({ date: `2026-11-${String(28 - k).padStart(2, "0")}`,
    gaps: [{ issue: `issue ${k + 1}`, kind: k === 3 ? "pronunciation" : "grammar", evidence: [{ t: 1, quote: `quote ${k + 1}` }] }] }));
  eq("grill: spaced recall takes lessons 2, 8 back (4 back had only a pronunciation gap)",
    D.earlierLessons(reports).map((l) => [l.date, l.gaps[0].issue, l.gaps[0].quotes]), [["2026-11-27", "issue 2", ["quote 2"]], ["2026-11-21", "issue 8", ["quote 8"]]]);
  eq("grill: a class with three earlier lessons recalls lessons 2 and 3", D.earlierLessons(reports.slice(0, 3)).map((l) => l.date), ["2026-11-27", "2026-11-26"]);
  eq("grill: no earlier reports, no recall", D.earlierLessons([]), null);

  // The review screen: reading the draft back, checking it and mapping it for approval.
  const d = A.readDraft(b);
  eq("grill: the review screen reads every new field back", [d.quiz.questions[1].start, d.quiz.questions[3].min_words, d.quiz.questions[3].checks[0].any, d.quiz.questions[0].recycled_from],
    ["Does", 24, ["because"], "2026-11-20"]);
  const probs = (q) => A.questionProblem({ ...d.quiz.questions[0], ...q });
  eq("grill: the review screen refuses a fix with nothing to fix, a transform off its start, a write without length or with a broken check",
    [probs({ answer: "Two cat are sleeping" }), probs({ kind: "transform", start: "Do", answer: "Does she?" }),
      probs({ kind: "write", min_words: 0, checks: [] }), probs({ kind: "write", min_words: 10, checks: [{ label: "Use but", label_vi: "", any: [""] }] }),
      probs({ kind: "write", min_words: 10, checks: [{ label: "Use but", label_vi: "", any: ["but"] }] })],
    ["has the same sentence as its answer: nothing to fix", "has an answer that does not begin with its start words", "needs a number of words",
      "has a check without a label or words to look for", null]);
  const args = A.buildApproval(d, { comments: {}, excluded: [], quiz: { include: true, due_date: "2026-12-16", points: 10, body: null } },
    rec);
  const sent = args.p_quiz.questions;
  eq("grill: approval sends the sentence kinds' accepts and start, and the write's parts",
    [sent[0].accept, sent[1].start, sent[3].frames, sent[3].min_sentences, sent[3].checks.length], [["Two cats sleep."], "Does", ["I have ...", "It is ..."], 3, 1]);
  ok("grill: the assignment text gives the starters and the length, never a model answer",
    /Starters: I have \.\.\. \/ It is \.\.\./.test(args.p_quiz.body) && /At least 3 sentences and 24 words/.test(args.p_quiz.body)
      && !args.p_quiz.body.includes("I love it because") && !args.p_quiz.body.includes("Does she like cats"));
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

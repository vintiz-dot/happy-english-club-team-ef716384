// Aurelia C1 LI: the lesson workspace, the lesson monitor (pilot reader) and Admin > Voices in every state the
// unit's checks need. Built on the teacher-lesson-report and admin-voices screens (reused by import, then
// changed), so the made-up school, teacher, lesson and children are the same. Nobody here is real; no audio file
// is added (the preview's files.download answers a stub: see "Needs the lead" in docs/project-aurelia/status/C1-LI.md).
//
//   c1li-lesson   /teacher/lesson-report/ses-lr-1, &viewer=own|admin|other (as teacher-lesson-report),
//                 &view=report|recording|noticed|who|processing, &t=<seconds or m:ss> (a moment), &group=G4,
//                 &case=
//                   audio       (default) a linked lesson, 31 ten-second room parts covering the lesson, a
//                               speaker-labelled transcript with times (suggested, confirmed, unknown, several)
//                   deleted     the recording's audio deleted, the transcript kept
//                   noaudio     a recording with no room audio (teacher track only)
//                   partsfail   the list of the recording's parts cannot be read
//                   untimed     some transcript lines have no start time, some no end time
//                   processing  recorded, no report yet (waiting to be transcribed)
//                   uploading   still uploading
//                   failed      the recorder abandoned the recording
//                   reportfail  the monitor report read fails
//                   recordfail  (C2) the reads behind "What was recorded" fail: class list, attendance, points, taps,
//                               saved transcripts (see it as the office: &viewer=admin, then scroll to "What was recorded")
//                   planfail    (C3) only the lesson plan's read fails: What was recorded raises no alert (it shows no
//                               plan); the Report region's "What this lesson covered" says it could not be loaded
//                 &report= (C3, R6 Major 1; with &view=report) the Report region's states:
//                   none        no draft yet ("No draft yet ... press Build report", Build report filled)
//                   loading     the draft's read never answers (shaped skeleton)
//                   loadfail    the draft's read fails (error with Try again)
//                   building    the draft is being written (said in words, Build busy in words, no spinner)
//                   failed      the build failed with no earlier draft (house words, the server's behind Details)
//                   problems    a draft with an undecided name suggestion and an empty quiz (two things to fix; the
//                               phone bar shows the first and "Show me")
//                   ready       nothing to fix (Approve opens the dialog listing what goes out)
//                   approved    as ready, and approved yesterday (the header badge in Hanoi time; Approve again)
//                 &approve=refuse  the approval is refused (the dialog stays open: "It did not work." + house words; on
//                                  closing, the page's error with Details holding the database's words)
//                 &build=refuse    building again is refused (the same, for Build a new draft / Build report)
//   c1li-monitor  /teacher/lesson-reports: one report linked to the lesson, one recording linked to none;
//                 &report=lmr-1 | lmr-2 opens it (the page's own ?report=)
//   c1li-voices   /admin?tab=voices, &diag=populated (default) | stale | missing | partial | engine-quiet | fail (C2)
//                 (+ #voice-models etc. to land on a region)
import { ME } from "../fixtures";
import { STUDENTS } from "../adminFixtures";
import { day, hanoiDay, iso, param } from "../helpers";
import { BODY, GROUPS } from "../lessonMonitorSample";
import { ADMIN_SCREENS } from "./admin";
import { LONG } from "./adminWorld";
import { LESSON_ID, TEACHER_SCREENS } from "./teacher";
import type { DbPart, ScreenDef } from "./types";

const REC = "rec-lr-1";
const CLASS2 = "cls-t2";

/** Room parts of ten seconds from the recording's start to 310 s (the lesson is 300 s, offset 4.5 s). */
function roomChunks(recordingId: string, confirmedAt: string) {
  return Array.from({ length: 31 }, (_, k) => ({
    id: `chunk-room-${k}`, recording_id: recordingId, track: "room", seq: k, t_start_ms: k * 10_000, t_end_ms: (k + 1) * 10_000,
    confirmed_at: confirmedAt, storage_path: `class-recorder-audio/${recordingId}/room/${k}.flac`, byte_size: 30_000, stored_size: 30_000,
  }));
}

/** The same lesson monitor body with some lines' times taken away (missing timestamps, said by the page). */
function untimedBody() {
  return {
    ...BODY,
    lines: (BODY.lines as unknown as Array<Record<string, unknown>>).map((l, i) => {
      if (i === 3 || i === 12) { const { t: _t, ...rest } = l; return rest; }
      if (i === 5 || i === 9) { const { e: _e, ...rest } = l; return rest; }
      return l;
    }),
  };
}

function lessonCase(): DbPart {
  const base = TEACHER_SCREENS["teacher-lesson-report"].build();
  const t = { ...(base.tables ?? {}) };
  const c = param("case") ?? "audio";
  const date = hanoiDay(-1);
  const end = `${date}T19:00:00+07:00`;
  const rec = (over: Record<string, unknown>) => (t.class_recordings ?? []).map((r) => ({ ...r, ...over }));
  t.lesson_monitor_settings = [{ id: 1, report_days: 14 }];
  // A teacher-track part, so a recording with no room audio still has audio saved.
  const teacherPart = { id: "chunk-teacher-0", recording_id: REC, track: "teacher", seq: 0, t_start_ms: 0, t_end_ms: 310_000, confirmed_at: end, storage_path: `class-recorder-audio/${REC}/teacher/0.flac`, byte_size: 30_000, stored_size: 30_000 };
  const fail: string[] = [...(base.fail ?? [])];

  t.class_recording_chunks = [teacherPart, ...roomChunks(REC, end)];
  if (c === "deleted") {
    t.class_recordings = rec({ status: "deleted", audio_deleted_at: iso(0, 1) });
  } else if (c === "noaudio") {
    t.class_recording_chunks = [teacherPart];
  } else if (c === "partsfail") {
    fail.push("class_recording_chunks");
  } else if (c === "untimed") {
    t.lesson_monitor_reports = (t.lesson_monitor_reports ?? []).map((r) => ({ ...r, body: untimedBody() }));
  } else if (c === "processing") {
    t.lesson_monitor_reports = [];
    t.lesson_monitor_voice_groups = [];
  } else if (c === "uploading") {
    t.class_recordings = rec({ status: "uploading", completed_at: null });
    t.lesson_monitor_reports = [];
    t.lesson_monitor_voice_groups = [];
  } else if (c === "failed") {
    t.class_recordings = rec({ status: "abandoned", abandon_reason: "switch_off", abandoned_at: end, completed_at: null });
    t.class_recording_chunks = [{ ...teacherPart, t_end_ms: 1_260_000 }];
    t.lesson_monitor_reports = [];
    t.lesson_monitor_voice_groups = [];
  } else if (c === "reportfail") {
    fail.push("lesson_monitor_reports");
  } else if (c === "recordfail") {
    // C2 (R5 Major 3): the reads behind "What was recorded" fail (the class list, attendance, points, taps, saved
    // transcripts); the lesson, the workspace and the monitor's report still read. Never "none" on the page.
    fail.push("enrollments", "attendance", "point_transactions", "lesson_speaker_marks", "class_transcripts");
  } else if (c === "planfail") {
    // C3 (R6 Minor 3): only the lesson plan fails. The record names no read it does not show.
    fail.push("session_lesson_plans");
  }

  // C3 (R6 Major 1): the Report region's states (&report=), the approval's and the build's answers.
  const pause: string[] = [...(base.pause ?? [])];
  const report = param("report");
  const draft0 = (t.lesson_report_drafts ?? [])[0];
  const body0 = (draft0?.body ?? {}) as Record<string, any>;
  const withBody = (patch: Record<string, unknown>) => (draft0 ? [{ ...draft0, body: { ...body0, ...patch } }] : []);
  const QUIZ = {
    title: "Sea animals quiz",
    questions: [
      { id: "q1", kind: "choice", prompt: "A dolphin can ___.", prompt_vi: "", options: ["swim", "fly"], answer: "swim", explain: "Dolphins swim.", explain_vi: "", objective: 0 },
      { id: "q2", kind: "gap", prompt: "A penguin can't ___.", prompt_vi: "", options: [], answer: "fly", accept: [], explain: "Penguins swim, they do not fly.", explain_vi: "", objective: 1 },
    ],
  };
  if (report === "none") t.lesson_report_drafts = [];
  else if (report === "loading") pause.push("lesson_report_drafts");
  else if (report === "loadfail") fail.push("lesson_report_drafts");
  else if (report === "building") t.lesson_report_drafts = draft0 ? [{ ...draft0, status: "building", finished_at: null }] : [];
  else if (report === "failed") {
    t.lesson_report_drafts = draft0 ? [{ ...draft0, status: "failed", body: null, error: "upstream model overloaded (529); stopped after 3 tries" }] : [];
  } else if (report === "problems") {
    const kids = Array.isArray(body0.students) ? body0.students : [];
    t.lesson_report_drafts = withBody({
      students: kids.map((s: Record<string, unknown>, i: number) => (i === 0
        ? { ...s, name_moments: [{ t: 312, quote: "Can a dolphin fly? No, it can't!", why: "the teacher said the child's name just before", decision: null }] }
        : s)),
    });
  } else if (report === "ready" || report === "approved") t.lesson_report_drafts = withBody({ quiz: QUIZ });
  if (report === "approved") {
    t.lesson_reports = [{ id: "lr-preview-1", session_id: LESSON_ID, approved_at: iso(-1, 21), review_homework_id: null, photo_ids: [] }];
  }

  return {
    ...base,
    tables: t,
    fail,
    pause,
    rpcs: {
      ...(base.rpcs ?? {}),
      // approve_lesson_report answers { report_id, homework_id }; &approve=refuse answers as the database would refuse.
      approve_lesson_report: () => (param("approve") === "refuse"
        ? { __error: { message: "new row violates row-level security policy for table \"lesson_reports\"", code: "42501" } }
        : { report_id: "lr-preview-1", homework_id: null }),
      // C8 LI (the lead's addition to R11 Major 1): the guarded approval (migration 20261202130000). The fake answers it
      // only once preview/visual-ux/build-schema.mjs has read that migration; before, the page falls back to the one above
      // (PGRST202), as the live app does until the owner pastes it. &approve=refuse refuses the same way; &guard=changed
      // refuses as the guard does when the report was approved in between (screens/c8li.ts puts that approval in place).
      approve_lesson_report_if_unchanged: () => (param("approve") === "refuse"
        ? { __error: { message: "new row violates row-level security policy for table \"lesson_reports\"", code: "42501" } }
        : param("guard") === "changed"
          ? (((globalThis as { __c8liApprovedInBetween?: () => void }).__c8liApprovedInBetween?.()),
            { __error: { message: "APPROVAL_CHANGED: the report was approved again since this page read it", code: "40001" } })
          : { report_id: "lr-preview-1", homework_id: null, approved_at: new Date().toISOString() }),
    },
    functions: {
      ...(base.functions ?? {}),
      // lesson-report-draft answers { status, run }; &build=refuse answers a 429 with the function's own sentence.
      "lesson-report-draft": () => (param("build") === "refuse"
        ? { httpError: [429, { error: "This lesson already had 3 draft runs today. Try again tomorrow." }] }
        : { data: { status: "building", run: 2 }, error: null }),
    },
  };
}

function monitorCase(): DbPart {
  const base = TEACHER_SCREENS["teacher-lesson-report"].build();
  const t = { ...(base.tables ?? {}) };
  const date = hanoiDay(-1);
  const end = `${date}T19:00:00+07:00`;
  const linked = (t.lesson_monitor_reports ?? [])[0];
  // A recording made with no lesson attached (the recorder was started outside a scheduled lesson).
  const unlinkedRec = { ...(t.class_recordings ?? [])[0], id: "rec-lr-2", session_id: null, session_date: hanoiDay(-3), status: "complete", audio_deleted_at: null };
  const unlinked = linked ? {
    ...linked, id: "lmr-2", session_id: null, recording_id: "rec-lr-2", session_date: hanoiDay(-3), made_at: iso(-3, 21), first_opened_at: iso(-2, 8),
    reading_minutes: 6, used_something: "yes",
  } : null;
  t.class_recordings = [...(t.class_recordings ?? []), unlinkedRec];
  t.lesson_monitor_reports = [...(t.lesson_monitor_reports ?? []), ...(unlinked ? [unlinked] : [])];
  t.lesson_monitor_voice_groups = [
    ...(t.lesson_monitor_voice_groups ?? []),
    ...GROUPS.map((g) => ({ ...g, report_id: "lmr-2", recording_id: "rec-lr-2", class_id: CLASS2, session_date: hanoiDay(-3), answered_at: g.answer ? iso(-2, 8) : null, answered_by: g.answer ? ME.userId : null, learned_at: null })),
  ];
  t.class_recording_chunks = [...roomChunks(REC, end), ...roomChunks("rec-lr-2", end)];
  return {
    ...base,
    tables: t,
    rpcs: {
      ...(base.rpcs ?? {}),
      lesson_monitor_my_classes: () => [{ class_id: CLASS2, class_name: "Flyers Comets", enabled: true, starts_on: day(-40), ends_on: null }],
      lesson_monitor_my_lessons: () => [],
    },
  };
}

// ---- Admin > Voices: one made-up overview, its snapshot dated or left out per &diag ---------------------------
function voiceOverview() {
  const diag = param("diag") ?? "populated";
  const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
  const published = diag === "stale" ? hoursAgo(80) : hoursAgo(2);
  const T = (s: number, n: number, r: number, w: number) => ({ seconds: s, named_s: n, right_s: r, wrong_s: w, precision: n ? r / n : null, coverage: s ? n / s : null, wrong_share: s ? w / s : null });
  const health = {
    engine: "lark/1",
    last_run: diag === "engine-quiet" ? hoursAgo(24 * 10) : hoursAgo(3),
    lessons: [
      { date: day(-1), at: hoursAgo(20), tracks: ["mic1", "mic2", "mic4"], residual_ms: { mic1: 4.1, mic2: 15.2, mic4: 3.3 }, rejected: { mic3: "claps_off_the_line" }, processing_s: 1260 },
      { date: day(-3), at: hoursAgo(70), tracks: ["mic1", "mic2"], residual_ms: { mic1: 5.0, mic2: 6.2 }, rejected: {}, processing_s: 1100 },
    ],
    precision: {
      basis: "blind" as const, model: "wespeaker-resnet34",
      chosen: { ...T(1800, 1100, 1084, 16), threshold: 0.62 },
      buckets: { "<1.2 s": T(200, 40, 39, 1), "1.2-3 s": T(500, 300, 296, 4), "3-8 s": T(900, 640, 632, 8), "8 s+": T(200, 120, 117, 3) },
      best: "wespeaker-resnet34", min_precision: 0.98,
    },
  };
  const weeks = [-63, -49, -35, -21, -14, -7, 0].map((d, i) => ({ week: day(d), groups: [6, 0, 14, 22, 30, 41, 12][i], answered: [4, 0, 9, 18, 21, 33, 5][i] }));
  return {
    children: [
      { student_id: STUDENTS.han.id, name: STUDENTS.han.full_name, status: "granted", recorded_at: iso(-30) },
      { student_id: STUDENTS.my.id, name: STUDENTS.my.full_name, status: "granted", recorded_at: iso(-30) },
      { student_id: LONG.id, name: LONG.full_name, status: "withdrawn", recorded_at: iso(-12) },
    ],
    reports: { total: 22, with_voice_groups: 17 },
    groups: { total: 125, answered: 90, child: 66, several: 9, teacher: 7, unknown: 8, suggested: 71, suggested_answered_child: 50, suggested_right: 46, learned: 44, waiting_to_learn: 6 },
    by_class: [{ class_id: "cls-a3", class_name: "Flyers Comets", groups: 80, answered: 61, suggested_answered_child: 35, suggested_right: 32, last_lesson: day(-1) }],
    by_week: weeks,
    snapshot: diag === "missing" ? null : {
      published_at: published,
      stats: {
        enrolment: [{ student_id: STUDENTS.han.id, seconds: 74, samples: 9 }, { student_id: STUDENTS.my.id, seconds: 12, samples: 2 }],
        settings: { shown_model: "wespeaker-resnet34", thresholds: { "wespeaker-resnet34": 0.62, ecapa: 0.7 }, margin: 0.05, group_min_s: 1.2, enrol_min_s: 20, models: ["wespeaker-resnet34", "ecapa"] },
        accuracy: {
          "wespeaker-resnet34": { n: 90, threshold: 0.62, named_correct: 70, named_wrong: 1, not_sure: 19, named_correct_pct: 77.8, named_wrong_pct: 1.1, not_sure_pct: 21.1,
            sweep: [0.5, 0.55, 0.6, 0.62, 0.65, 0.7].map((th, i) => ({ threshold: th, named: [84, 80, 74, 71, 60, 44][i], wrong: [6, 4, 2, 1, 1, 0][i] })) },
          ecapa: { n: 90, threshold: 0.7, named_correct: 62, named_wrong: 4, not_sure: 24, named_correct_pct: 68.9, named_wrong_pct: 4.4, not_sure_pct: 26.7,
            sweep: [0.6, 0.65, 0.7, 0.75].map((th, i) => ({ threshold: th, named: [78, 72, 66, 50][i], wrong: [8, 6, 4, 2][i] })) },
        },
        ...(diag === "partial" ? {} : { health }),
      },
    },
  };
}

function voicesCase(): DbPart {
  const base = ADMIN_SCREENS["admin-voices"].build();
  // C2: &diag=fail makes the overview read fail (the failed state's words and its Details disclosure).
  const fail = param("diag") === "fail" ? [...(base.fail ?? []), "rpc:lesson_monitor_voice_overview"] : base.fail;
  return { ...base, fail, rpcs: { ...(base.rpcs ?? {}), lesson_monitor_voice_overview: voiceOverview } };
}

const viewer = param("viewer");
const TEACHER = "Cô Trần Thu Hà";

export const C1LI_SCREENS: Record<string, ScreenDef> = {
  "c1li-lesson": {
    role: viewer === "admin" ? "admin" : "teacher",
    path: `/teacher/lesson-report/${LESSON_ID}`,
    name: viewer === "admin" ? "Cô Nguyễn Thị Lan (admin)" : viewer === "other" ? "Thầy Phạm Văn Sơn" : TEACHER,
    query: { view: "recording" },
    fixQuery: (q) => { if (q.get("view") === "who") q.set("view", "speakers"); },
    build: lessonCase,
  },
  "c1li-monitor": { role: "teacher", path: "/teacher/lesson-reports", name: TEACHER, build: monitorCase },
  "c1li-voices": { role: "admin", path: "/admin", query: { tab: "voices" }, name: "Cô Nguyễn Thị Lan (admin)", build: voicesCase },
};

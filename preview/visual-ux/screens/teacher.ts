// Teacher screens. The signed-in teacher (teachers.user_id = the preview user) teaches three classes; the
// lesson report's lesson is one of Flyers Comets', with the made-up monitor report of LI-WORKSPACE
// (lessonMonitorSample.ts), whose invented children are that class's roster.
//   teacher-assignments    &tab=grade|create|calendar   &waiting=N (grade tab: N pieces waiting, default 4; 0 = none)
//   teacher-class          &tab=calendar|roster|leaderboard|materials|settings (pressed after load: not in the URL)
//   teacher-lesson-report  &view=report|recording|noticed|who|processing (who = the page's "speakers")
//                          &viewer=own|admin|other   &audio=present|deleted
import { ME } from "../fixtures";
import { EMPTY, day, hanoiDay, hanoiHm, hanoiToday, iso, nowIso, param } from "../helpers";
import { BODY, GROUPS, KID, NAMES } from "../lessonMonitorSample";
import { stubPicture } from "../fakeFiles";
import { boardOf } from "./common";
import type { DbPart, ScreenDef } from "./types";

const TEACHER = "Cô Trần Thu Hà";
export const TEACHER_ID = "teacher-ha";
const C1 = { id: "cls-t1", name: "Movers Sparks (Tue/Thu)" };
const C2 = { id: "cls-t2", name: "Flyers Comets" };
const C3 = { id: "cls-t3", name: "Kindy Sunbeams" };
export const LESSON_ID = "ses-lr-1";

const KIDS1: Array<[string, string]> = [
  ["kid-an", "Nguyễn Minh Anh"], ["kid-binh", "Trần Gia Bình"], ["kid-chi", "Lê Bảo Chi"], ["kid-dung", "Phạm Hoàng Dũng"],
  ["kid-giang", "Vũ Hương Giang"], ["kid-hai", "Đỗ Quang Hải"], ["kid-nguyen", "Nguyễn Hoàng Phương Thảo Nguyên"], ["kid-linh", "Hoàng Thuỳ Linh"],
];
const KIDS2: Array<[string, string]> = Object.values(KID).map((id) => [id, NAMES[id]]);

const classRow = (c: { id: string; name: string }, minutes = 90) => ({
  ...c, is_active: true, default_teacher_id: TEACHER_ID, session_rate_vnd: 300_000, default_session_length_minutes: minutes,
  schedule_template: { weeklySlots: [] }, curriculum: c.id === C2.id ? "Oxford Discover 2nd edition, Level 3" : "Oxford Discover 2nd edition, Level 1",
  age_range: "7-10", description: null, visibility_settings: null, economy_mode: false, points_to_cash_rate: 0, leaderboard_style: null,
  max_students: 12, typical_start_times: null, class_notes: null, allow_teacher_override: false, teacher_lock_window_hours: 24,
  created_at: "2025-08-15T08:00:00Z", updated_at: "2026-10-01T08:00:00Z", created_by: null, updated_by: null,
});

/** The teacher, the three classes, their children, lessons from two weeks ago to next week, marks and points. */
function teacherWorld(): Required<Pick<DbPart, "tables" | "rpcs" | "functions">> {
  const classes = [classRow(C1), classRow(C2), classRow(C3, 60)];
  const studentRow = (id: string, full_name: string) => ({ id, full_name, avatar_url: null, is_active: true, linked_user_id: null, family_id: null, date_of_birth: "2016-05-04" });
  const enrollments = [
    ...KIDS1.map(([id, name], i) => ({ id: `enr-t1-${i}`, student_id: id, class_id: C1.id, start_date: "2026-01-05", end_date: null, students: studentRow(id, name), classes: { id: C1.id, name: C1.name } })),
    ...KIDS2.map(([id, name], i) => ({ id: `enr-t2-${i}`, student_id: id, class_id: C2.id, start_date: "2026-01-05", end_date: null, students: studentRow(id, name), classes: { id: C2.id, name: C2.name } })),
  ];
  const roster = (cid: string) => (cid === C1.id ? KIDS1 : cid === C2.id ? KIDS2 : []);
  const sessions: any[] = [];
  const attendance: any[] = [];
  const mk = (id: string, c: { id: string; name: string }, date: string, start: string, end: string, status: string) => {
    const marks = status === "Held" ? roster(c.id).map(([sid], i) => ({ student_id: sid, status: i === 2 ? "Absent" : "Present" })) : [];
    sessions.push({
      id, class_id: c.id, teacher_id: TEACHER_ID, date, start_time: start, end_time: end, status, notes: null, rate_override_vnd: null,
      is_manual: false, manual_reason: null, canceled_at: null, canceled_by: null, canceled_reason: null, created_at: iso(-30), updated_at: iso(-1), created_by: null, updated_by: null,
      classes: { id: c.id, name: c.name, is_active: true, default_session_length_minutes: 90, schedule_template: { weeklySlots: [] } },
      class: { name: c.name }, teachers: { id: TEACHER_ID, full_name: TEACHER }, teacher: { full_name: TEACHER }, attendance: marks,
    });
    for (const m of marks) attendance.push({ id: `att-${id}-${m.student_id}`, session_id: id, student_id: m.student_id, status: m.status, notes: null, marked_by: ME.userId, marked_at: `${date}T19:05:00+07:00`, sessions: { date, status } });
  };
  for (let d = -14; d <= 7; d++) {
    if (d === 0) continue;
    const date = hanoiDay(d);
    const dow = new Date(`${date}T12:00:00`).getDay();
    if (dow === 2 || dow === 4) mk(`ses-t1-${d}`, C1, date, "17:30:00", "19:00:00", d < 0 ? "Held" : "Scheduled");
    if (dow === 6 && d !== -1) mk(`ses-t2-${d}`, C2, date, "09:00:00", "10:30:00", d < 0 ? "Held" : "Scheduled");
  }
  // today, on the school's clock: one lesson in progress and one later
  mk("ses-t-now", C1, hanoiToday(), hanoiHm(-30), hanoiHm(45), "Scheduled");
  mk("ses-t-later", C3, hanoiToday(), hanoiHm(120), hanoiHm(180), "Scheduled");
  // the lesson of the lesson report: yesterday, Flyers Comets, held
  mk(LESSON_ID, C2, hanoiDay(-1), "17:30:00", "19:00:00", "Held");

  const kidsOf = (cid: string): Array<[string, string, number]> => roster(cid).map(([id, name], i) => [id, name, 90 - i * 9]);
  return {
    tables: {
      teachers: [{ id: TEACHER_ID, user_id: ME.userId, full_name: TEACHER, email: null, phone: null, avatar_url: null, bio: "Loves stories and songs.", is_active: true, hourly_rate_vnd: 180_000, pay_rate_type: "hourly", per_session_rate_vnd: null, archived_at: null, archived_by: null, created_at: "2025-08-01T08:00:00Z", updated_at: "2026-10-01T08:00:00Z", created_by: null, updated_by: null }],
      teaching_assistants: [],
      session_participants: [],
      class_teaching_assistants: [],
      classes,
      enrollments,
      students: [...KIDS1, ...KIDS2].map(([id, name]) => studentRow(id, name)),
      sessions,
      attendance,
      point_transactions: KIDS1.slice(0, 4).map(([id], i) => ({ id: `pt-t-${i}`, student_id: id, class_id: C1.id, points: 5 * (i + 1), type: "participation", date: hanoiToday(), month: hanoiToday().slice(0, 7), notes: null, homework_id: null, homework_title: null, session_id: "ses-t-now", created_at: nowIso(), created_by: ME.userId })),
      class_monitors: [{ id: "mon-t1", class_id: C1.id, student_id: "kid-an", assigned_at: iso(-10), assigned_by: ME.userId, students: { full_name: "Nguyễn Minh Anh", avatar_url: null } }],
      school_terms: [],
      economy_transactions: [],
      homeworks: [
        { id: "hw-t-1", class_id: C1.id, title: "Unit 6 reading log", body: "Read pages 52-55 and write the ending in your own words.", due_date: day(-3), created_at: iso(-10), created_by: ME.userId, student_ids: null, submission_type: null, video_max_seconds: null, classes: { name: C1.name }, homework_files: [] },
        { id: "hw-t-2", class_id: C2.id, title: "Sea animals poster", body: "Make a poster of three sea animals with one fact each.", due_date: day(4), created_at: iso(-2), created_by: ME.userId, student_ids: null, submission_type: null, video_max_seconds: null, classes: { name: C2.name }, homework_files: [{ id: "hf-1", file_name: "poster-template.pdf", storage_key: "homework/hw-t-2/poster-template.pdf", size_bytes: 82_000 }] },
      ],
      homework_submissions: [],
      video_submissions: [],
      video_analyses: [],
      video_homework_rubrics: [],
      early_submission_rewards: [],
      resources: [],
      resource_class_access: [],
    },
    rpcs: {
      leaderboard_board: (a: any) => boardOf(a?.p_class ?? C1.id, kidsOf(a?.p_class ?? C1.id)),
      lesson_monitor_my_classes: () => [{ class_id: C2.id }],
    },
    functions: {
      "class-leaderboard": (b: any) => ({ data: { board: boardOf(b?.classId ?? C1.id, kidsOf(b?.classId ?? C1.id)), currentStudentId: null }, error: null }),
    },
  };
}

function withWorld(extra: (w: ReturnType<typeof teacherWorld>) => DbPart = () => ({})): DbPart {
  const w = teacherWorld();
  const e = extra(w);
  return { ...e, tables: { ...w.tables, ...(e.tables ?? {}) }, rpcs: { ...w.rpcs, ...(e.rpcs ?? {}) }, functions: { ...w.functions, ...(e.functions ?? {}) } };
}

// ---- the grading tab: work handed in and waiting, the oldest first --------------------------------------------
function gradingTables(): Record<string, any[]> {
  const n = Math.max(0, Number(param("waiting") ?? 4));
  const hw = { title: "Unit 6 reading log", class_id: C1.id, classes: { name: C1.name } };
  const sub = (i: number, [sid, name]: [string, string], daysAgo: number, extra: Record<string, unknown> = {}) => ({
    id: `sub-t-${i}`, homework_id: "hw-t-1", student_id: sid, status: "submitted", submitted_at: iso(-daysAgo, 18), grade: null, graded_at: null,
    teacher_feedback: null, submission_text: "I read the story and wrote a new ending where the fox helps the hen.", storage_key: null, file_name: null, file_size: null,
    assignment_instructions: null, celebration_seen_at: null, created_at: iso(-daysAgo, 18), updated_at: iso(-daysAgo, 18),
    students: { full_name: name }, homeworks: hw, ...extra,
  });
  const waiting = [
    sub(0, KIDS1[0], 21, { submission_text: "My ending: the fox and the hen become friends." }),
    sub(1, KIDS1[6], 6, { storage_key: "submissions/hw-t-1/reading-log.jpg", file_name: "reading-log.jpg", file_size: 180_000, submission_text: null }),
    sub(2, KIDS1[1], 3, { assignment_instructions: "Write five sentences, not three." }),
    sub(3, KIDS1[2], 1),
    sub(4, KIDS1[3], 0),
  ].slice(0, n);
  const graded = [
    sub(10, KIDS1[4], 5, { status: "graded", grade: "A", graded_at: iso(-4), teacher_feedback: "Lovely ending, Giang." }),
    sub(11, KIDS1[5], 5, { status: "graded", grade: "B+", graded_at: iso(-4) }),
  ];
  return { homework_submissions: [...waiting, ...graded] };
}

// ---- the lesson report: the monitor report body of LI-WORKSPACE on this lesson ---------------------------------
function lessonReport(): DbPart {
  const viewer = param("viewer") ?? "own";
  const deleted = param("audio") === "deleted";
  const recId = "rec-lr-1";
  const date = hanoiDay(-1);
  const start = `${date}T17:30:00+07:00`;
  const end = `${date}T19:00:00+07:00`;
  const own = viewer === "own";
  return withWorld((w) => ({
    tables: {
      // viewer=other: the signed-in teacher is someone else (Thầy Sơn), the lesson stays Cô Hà's
      teachers: own ? w.tables.teachers : [
        { ...w.tables.teachers[0], user_id: "user-teacher-ha" },
        { ...w.tables.teachers[0], id: "teacher-son", full_name: "Thầy Phạm Văn Sơn", user_id: viewer === "other" ? ME.userId : "user-teacher-son" },
      ],
      class_recordings: [{
        id: recId, session_id: LESSON_ID, class_id: C2.id, session_date: date, purpose: "lesson", status: deleted ? "deleted" : "complete",
        scheduled_start: start, scheduled_end: end, started_at: start, ended_at: end, completed_at: end, abandon_reason: null, abandoned_at: null,
        audio_deleted_at: deleted ? iso(0, 1) : null, delete_after: null, format: "flac", chunk_ms: 10_000, created_at: start, updated_at: end,
      }],
      class_recording_chunks: [{ id: "chunk-last", recording_id: recId, track: "room", seq: 539, t_start_ms: 5_390_000, t_end_ms: 5_400_000, confirmed_at: end, storage_path: `class-recorder-audio/${recId}/room/539.flac`, byte_size: 30_000, stored_size: 30_000 }],
      class_recording_tracks: ["teacher", "room", "mic1", "mic2", "mic4"].map((track) => ({ recording_id: recId, track, import_state: "complete", source: track.startsWith("mic") ? "lark" : "browser", total_ms: 5_400_000, chunk_count: 540 })),
      // RLS: only the lesson's own teacher reads the monitor report; an admin or another teacher reads none.
      lesson_monitor_reports: own ? [{
        id: "lmr-1", session_id: LESSON_ID, recording_id: recId, class_id: C2.id, session_date: date, body: BODY, made_at: iso(-1, 21), made_by: "user-monitor-vm",
        job_version: "lark-1", teacher_user_id: ME.userId, first_opened_at: null, feedback_at: null, reading_minutes: null, used_something: null,
      }] : [],
      lesson_monitor_voice_groups: own ? GROUPS.map((g) => ({ ...g, report_id: "lmr-1", recording_id: recId, class_id: C2.id, session_date: date, answered_at: g.answer ? iso(0, 8) : null, answered_by: g.answer ? ME.userId : null, learned_at: null })) : [],
      lesson_monitor_runs: viewer === "admin" ? [{ recording_id: recId, class_id: C2.id, outcome: "report_made", reason: null, at: iso(-1, 21), audio_seconds: 5400, processing_seconds: 1260, by_user: "user-monitor-vm" }] : [],
      lesson_report_drafts: [{
        session_id: LESSON_ID, class_id: C2.id, status: param("draft") === "building" ? "building" : "ready", run: 1, runs_today: 1, runs_day: hanoiToday(), model: "claude (preview)",
        started_at: iso(-1, 21), started_by: ME.userId, finished_at: iso(-1, 21), error: null, usage: null,
        body: {
          schema: "hec-lesson-report/1",
          lesson: { title: "Sea animals", title_vi: "Động vật biển", summary: "We named sea animals and said what they can and can't do.", summary_vi: "Chúng ta gọi tên động vật biển và nói chúng có thể và không thể làm gì." },
          objectives: [{ text: "Name six sea animals", text_vi: "Gọi tên sáu con vật biển", met: "yes", evidence: "Most children named a dolphin, a whale and a penguin." }, { text: "Use can / can't", text_vi: "Dùng can / can't", met: "partly", evidence: "Four sentences with can or can't were heard." }],
          taught: [{ topic: "Sea animals", detail: "dolphin, whale, penguin, octopus", detail_vi: "cá heo, cá voi, chim cánh cụt, bạch tuộc" }],
          words: [{ en: "dolphin", vi: "cá heo", example: "A dolphin can swim fast." }],
          structures: [{ pattern: "It can / can't ...", example: "A penguin can't fly." }],
          activities: [{ name: "Can or can't?", description: "Pairs said what an animal can and can't do.", description_vi: "Từng cặp nói con vật có thể và không thể làm gì." }],
          gaps: [], class_focus: [{ en: "Say a full sentence", vi: "Nói cả câu" }],
          students: KIDS2.map(([id], i) => ({ student_id: id, highlight: i === 0 ? "Named the dolphin first." : "", highlight_vi: "", focus_next: "", focus_next_vi: "", work_ids: [], points: 5, attendance: i === 2 ? "Absent" : "Present", name_moments: [] })),
          speaking: null,
          parents: { tips: [{ en: "Ask which animals can swim.", vi: "Hỏi con những con vật nào biết bơi." }], ask_your_child: [{ en: "Can a penguin fly?", vi: "Chim cánh cụt có bay được không?" }], next_lesson: { en: "Next: animals on land.", vi: "Buổi sau: động vật trên cạn." } },
          homework: [{ homework_id: "hw-t-2", title: "Sea animals poster", due_date: day(4) }],
          photos: [], quiz: { title: "Sea animals quiz", questions: [] }, sources: {},
        },
      }],
      lesson_reports: [],
      lesson_report_students: [],
      lesson_report_photos: [{ id: "photo-1", session_id: LESSON_ID, class_id: C2.id, storage_path: "lesson-photos/ses-lr-1/board.jpg", kind: "board", caption: "The board at the end of the lesson", uploaded_by: ME.userId, created_at: iso(-1, 19) }],
      session_lesson_plans: [],
      curriculum_lessons: [],
      lesson_speaker_marks: [],
      class_transcripts: [],
      student_work: [],
    },
    rpcs: {
      // The admin's "Families read reports on their child's report page" line (UX audit, Dec 2026):
      // &viewer=admin&reach=none | some (2 opened, 1 with alerts) | all. Without &reach the list is not answered and the line hides.
      ...(viewer === "admin" && param("reach") ? {
        parent_links_overview: () => KIDS2.map(([student_id, full_name], i) => {
          const opened = param("reach") === "all" || (param("reach") === "some" && i < 2);
          return {
            student_id, full_name, family_id: `fam-${student_id}`, family_name: `Gia đình ${full_name.split(" ").slice(-1)[0]}`,
            classes: [C2], class_names: C2.name, token: opened ? `tok-${i}` : null, last_seen_at: opened ? iso(-2) : null,
            phones: opened && i === 0 ? 1 : 0, last_alert_at: null,
          };
        }),
      } : {}),
      lesson_report_teacher_can: () => viewer !== "other",
      lesson_speaker_roster: () => (own ? KIDS2.map(([student_id, full_name]) => ({ student_id, full_name })) : []),
      lesson_monitor_report_feedback: () => null,
    },
  }));
}

const TEACHER_SCREEN = (path: string, build: () => DbPart, extra: Partial<ScreenDef> = {}): ScreenDef => ({ role: "teacher", path, name: TEACHER, build, ...extra });

export const TEACHER_SCREENS: Record<string, ScreenDef> = {
  "teacher-assignments": TEACHER_SCREEN("/teacher/assignments", () => withWorld(() => ({ tables: gradingTables() }))),
  "teacher-class": TEACHER_SCREEN(`/teacher/classes/${C1.id}`, () => withWorld(), { pressTab: "tab" }),
  "teacher-lesson-report": {
    role: param("viewer") === "admin" ? "admin" : "teacher",
    path: `/teacher/lesson-report/${LESSON_ID}`,
    name: param("viewer") === "admin" ? "Cô Nguyễn Thị Lan (admin)" : param("viewer") === "other" ? "Thầy Phạm Văn Sơn" : TEACHER,
    fixQuery: (q) => { if (q.get("view") === "who") q.set("view", "speakers"); },
    build: lessonReport,
  },
  "teacher-class-reports": TEACHER_SCREEN("/teacher/class-reports", () => lessonReport()),
  // Lesson decks & books (1 Dec 2026): opens on today's class; two class books and one shared book.
  "teacher-books": TEACHER_SCREEN("/teacher/books", () => withWorld(() => ({
    tables: {
      teacher_flipbooks: EMPTY ? [] : [
        { id: "fb-1", title: "Oxford Discover 1 Student Book", url: "https://example.com/book-1/", teacher_id: TEACHER_ID, class_id: C1.id, edition: "2e", page_offset: 0, created_at: iso(-30), updated_at: iso(-30) },
        { id: "fb-2", title: "Oxford Discover 3 Student Book", url: "https://example.com/book-3/", teacher_id: TEACHER_ID, class_id: C2.id, edition: "2e", page_offset: 0, created_at: iso(-20), updated_at: iso(-20) },
        { id: "fb-3", title: "Shared phonics book", url: "https://example.com/phonics/", teacher_id: TEACHER_ID, class_id: null, edition: null, page_offset: 0, created_at: iso(-10), updated_at: iso(-10) },
      ],
    },
  }))),
  "teacher-resources": TEACHER_SCREEN("/teacher/resources", () => withWorld(() => ({
    tables: {
      resources: EMPTY ? [] : [
        { id: "r-t-1", title: "Sea animals flashcards", description: "Twelve cards with the Unit 7 animals.", file_name: "sea-animals.pdf", file_size: 420_000, file_type: "application/pdf", storage_key: "resources/sea-animals.pdf", external_url: null, thumbnail_url: null, visibility: "shared", blooms_levels: ["remember"], pyp_themes: [], vocab_tags: ["dolphin", "whale", "octopus"], uploaded_by: ME.userId, created_at: iso(-4), updated_at: iso(-4) },
        { id: "r-t-2", title: "Can / can't song", description: "A short song to practise can and can't.", file_name: null, file_size: null, file_type: null, storage_key: null, external_url: "https://example.com/can-cant-song", thumbnail_url: null, visibility: "private", blooms_levels: [], pyp_themes: [], vocab_tags: ["can", "can't"], uploaded_by: ME.userId, created_at: iso(-9), updated_at: iso(-9) },
      ],
      resource_class_access: EMPTY ? [] : [{ id: "rca-1", resource_id: "r-t-1", class_id: C2.id }],
    },
  }))),
  "teacher-journal": TEACHER_SCREEN("/teacher/journal", () => withWorld(() => ({
    tables: {
      journals: [
        { id: "j-1", owner_user_id: ME.userId, type: "student", title: "Minh Anh: reading has improved", content_rich: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "She now reads a full page without stopping." }] }] }, student_id: "kid-an", class_id: C1.id, is_deleted: false, created_at: iso(-2), updated_at: iso(-2) },
        { id: "j-2", owner_user_id: ME.userId, type: "class", title: "Movers Sparks: noisy after the break", content_rich: null, student_id: null, class_id: C1.id, is_deleted: false, created_at: iso(-8), updated_at: iso(-8) },
      ],
      journal_members: [],
    },
  }))),
  "teacher-exam-reports": TEACHER_SCREEN("/teacher/exam-reports", () => withWorld(() => ({
    tables: {
      exam_reports: [{ id: "er-t-1", title: "Unit 1-6 progress test", content_html: "<p>Made-up: listening 9/10, reading 7/10, writing 6/10.</p>", file_storage_key: null, file_name: null, file_size: null, exam_date: day(-12), class_id: C1.id, student_id: "kid-nguyen", created_by: ME.userId, created_at: iso(-11), updated_at: iso(-11), students: { full_name: "Nguyễn Hoàng Phương Thảo Nguyên" }, classes: { name: C1.name } }],
    },
  }))),
  "teacher-language-support": TEACHER_SCREEN("/teacher/language-support", () => withWorld(() => {
    const cell = (text: string, i: number) => ({ tokens: [i], start: i, text, kind: "entity", concept: text, pictogram: 2000 + i, url: stubPicture(text) });
    const sentence = (text: string) => { const words = text.replace(/[.?]/g, "").split(" "); return { text, tokens: words, cells: words.map(cell), approved: day(-1) }; };
    return {
      tables: {
        language_support_sets: [{ id: "lss-1", owner_user_id: ME.userId, title: "Sea animals", description: "Sentences for Unit 7.", sentences: [sentence("A dolphin can swim."), sentence("A penguin can't fly.")], created_at: iso(-5), updated_at: iso(-1) }],
        language_support_set_classes: [{ set_id: "lss-1", class_id: C2.id, active: true, created_at: iso(-1), created_by: ME.userId }],
        language_support_overrides: [],
      },
    };
  })),
  "teacher-vocab-audit": TEACHER_SCREEN("/teacher/vocabulary-audit", () => withWorld(() => ({
    tables: {
      vocab_activity_log: [
        { id: "va-1", user_id: null, student_id: "kid-an", class_id: C1.id, word: "octopus", activity_type: "save_word", points_awarded: 2, created_at: iso(0, 9) },
        { id: "va-2", user_id: null, student_id: "kid-nguyen", class_id: C1.id, word: "whale", activity_type: "quiz_correct", points_awarded: 1, created_at: iso(-1, 16) },
      ],
      student_vocabulary_entries: [
        { id: "sve-1", user_id: null, student_id: "kid-an", class_id: C1.id, word: "octopus", root_word: "octopus", cefr: "A2", definition_en: "a sea animal with eight arms", definition_vi: "bạch tuộc", user_examples: ["An octopus has eight arms."], image_url: null, enrichment: null, mastery_level: 1, times_reviewed: 1, times_correct: 1, last_reviewed_at: iso(0), next_review_date: day(2), created_at: iso(0, 9), updated_at: iso(0, 9) },
      ],
    },
  }))),
  "teacher-leaderboards": TEACHER_SCREEN("/teacher/leaderboards", () => withWorld()),
};

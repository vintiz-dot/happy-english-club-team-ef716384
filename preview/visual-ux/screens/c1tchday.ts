// C1 TCH-DAY: the teacher's day and the register, in every state the round asks to see. Made-up people only.
// Registered by the lead in screens/index.ts (`...C1_TCH_DAY_SCREENS`).
//
//   c1-home        /teacher/dashboard
//   c1-attendance  /teacher/attendance                      (the queue; tap a row to open its register)
//   c1-register    /teacher/attendance?session=ses-c1-done  (the finished register, open on arrival)
//
// Parameters (any screen):
//   &save=ok|slow|fail|failonce   mark-attendance answers at once (default), after 6 s, always 503, or 503 once
//                                 then ok (Try again succeeds). A save that is answered writes the marks and holds
//                                 a started lesson, in memory AND in this tab's sessionStorage, so a reload shows
//                                 the saved marks from the "server".
//   &lessons=mix|soon             mix (default): held, cancelled, finished-not-marked (16 children), in progress
//                                 (register open), starting in 3 min. soon: only the held one and the one starting.
//   &login=teacher|ta             ta: the signed-in person is a teaching assistant on two of today's lessons.
//   &read=fail                    the register's read (enrollments) fails: no list, no Save, Retry.
//   &draft=1                      two marks of the finished register kept on this device, not saved.
//   &draft=other                  the same two marks kept by ANOTHER teacher on this tab (and an old v1 draft): never shown.
//   &outcome=saving|failed|saved  this tab's last save of the finished register, as if one had just happened.
//   &reset=1                      forget what earlier previews saved in this tab.
import { hanoiHm, hanoiToday, iso, nowIso, param } from "../helpers";
import { ME } from "../fixtures";
import { draftKey, setOutcome } from "@/lib/registerDraft";
import { TEACHER_ID, TEACHER_SCREENS } from "./teacher";
import type { DbPart, ScreenDef } from "./types";

const TEACHER = "Cô Trần Thu Hà";
const TA_NAME = "Lê Thị Hồng Nhung";
const TA_ID = "ta-c1-nhung";

const SUN = { id: "cls-c1-sun", name: "Sunflowers (Tue/Thu evening)" };
const STAR = { id: "cls-c1-star", name: "Starlight Readers" };
const PEB = { id: "cls-c1-peb", name: "Pebbles Kindy" };
const MOON = { id: "cls-c1-moon", name: "Moonbeam Movers" };
const SUNBEAMS = { id: "cls-t3", name: "Kindy Sunbeams" };

// Sixteen children, so some start below the Save bar; one long Vietnamese name that must never be cut.
const SUN_KIDS: Array<[string, string]> = [
  ["kid-c1-01", "Nguyễn Hoàng Phương Thảo Nguyên Khánh Linh"], ["kid-c1-02", "Trần Gia Bảo"], ["kid-c1-03", "Lê Minh Châu"],
  ["kid-c1-04", "Phạm Đức Duy"], ["kid-c1-05", "Vũ Ngọc Hà"], ["kid-c1-06", "Đỗ Quang Huy"], ["kid-c1-07", "Bùi Thanh Hương"],
  ["kid-c1-08", "Hoàng Gia Khánh"], ["kid-c1-09", "Ngô Bảo Ngọc"], ["kid-c1-10", "Đặng Minh Khôi"], ["kid-c1-11", "Tôn Nữ Diệp Anh"],
  ["kid-c1-12", "Lý Hải Đăng"], ["kid-c1-13", "Trịnh Thu Trang"], ["kid-c1-14", "Mai Anh Tuấn"], ["kid-c1-15", "Cao Tường Vy"],
  ["kid-c1-16", "Phan Nhật Minh"],
];
const STAR_KIDS: Array<[string, string]> = [
  ["kid-c1-21", "Đinh Ngọc Ánh"], ["kid-c1-22", "Lâm Gia Hân"], ["kid-c1-23", "Hồ Minh Quân"], ["kid-c1-24", "Kiều Bảo Trâm"],
  ["kid-c1-25", "Tạ Quốc Việt"], ["kid-c1-26", "Lương Thảo My"],
];
const PEB_KIDS: Array<[string, string]> = [
  ["kid-c1-31", "Châu Ngọc Lan"], ["kid-c1-32", "Quách Gia Phúc"], ["kid-c1-33", "Hà Minh Thư"], ["kid-c1-34", "Âu Bảo Long"],
];
const MOON_KIDS: Array<[string, string]> = [["kid-c1-41", "Thái Hoàng Nam"], ["kid-c1-42", "Doãn Khánh Vy"], ["kid-c1-43", "Mạc Thiên Ân"]];

/** The child whose in-class points lock Absent / Excused on the finished register (attendance proof). */
const LOCKED_KID = "kid-c1-03";
/** A mark stored as Late (shown, never offered). */
const LATE_KID = "kid-c1-07";

const SAVED_KEY = (sessionId: string) => `c1tchday-preview-saved:${sessionId}`;
// C2 TCH (QA-ENGINEERING-2): the kept marks are the signed-in person's, keyed by their user id.
const DRAFT_KEY = (userId: string, sessionId: string) => draftKey(userId, sessionId);

const store = (): Storage | null => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

const classRow = (c: { id: string; name: string }, minutes: number) => ({
  ...c, is_active: true, default_teacher_id: TEACHER_ID, session_rate_vnd: 300_000, default_session_length_minutes: minutes,
  schedule_template: { weeklySlots: [] }, curriculum: "Oxford Discover 2nd edition, Level 1",
  age_range: "7-10", description: null, visibility_settings: null, economy_mode: false, points_to_cash_rate: 0, leaderboard_style: null,
  max_students: 16, typical_start_times: null, class_notes: null, allow_teacher_override: false, teacher_lock_window_hours: 24,
  created_at: "2025-08-15T08:00:00Z", updated_at: "2026-10-01T08:00:00Z", created_by: null, updated_by: null,
});
const studentRow = (id: string, full_name: string) => ({ id, full_name, avatar_url: null, is_active: true, linked_user_id: null, family_id: null, date_of_birth: "2016-05-04" });

function build(): DbPart {
  if (param("reset") === "1") {
    try {
      const s = store();
      if (s) for (const k of Object.keys(s)) if (k.startsWith("c1tchday-preview-") || k.startsWith("hec-register-draft:")) s.removeItem(k);
    } catch {
      /* nothing kept */
    }
  }
  const ta = param("login") === "ta";
  const world = TEACHER_SCREENS["teacher-class"].build();
  const wt = world.tables ?? {};
  const today = hanoiToday();

  // ---- today's lessons (the world's own lessons of today are replaced) ----
  const sessions: any[] = (wt.sessions ?? []).filter((s: any) => s.date !== today);
  const attendance: any[] = (wt.attendance ?? []).filter((a: any) => !String(a.session_id).startsWith("ses-t-now") && !String(a.session_id).startsWith("ses-t-later"));
  const mk = (id: string, c: { id: string; name: string }, a: number, b: number, status: string) => {
    const row = {
      id, class_id: c.id, teacher_id: TEACHER_ID, date: today, start_time: hanoiHm(a), end_time: hanoiHm(b), status, notes: null, rate_override_vnd: null,
      is_manual: false, manual_reason: null, canceled_at: null, canceled_by: null, canceled_reason: null, created_at: iso(-30), updated_at: iso(-1), created_by: null, updated_by: null,
      classes: { id: c.id, name: c.name, is_active: true, default_session_length_minutes: 90, schedule_template: { weeklySlots: [] } },
      class: { name: c.name }, teachers: { id: TEACHER_ID, full_name: TEACHER }, teacher: { full_name: TEACHER },
    };
    sessions.push(row);
    return row;
  };
  const soon = param("lessons") === "soon";
  const held = mk("ses-c1-held", PEB, -300, -240, "Held");
  if (!soon) mk("ses-c1-cancel", SUNBEAMS, -240, -180, "Canceled");
  const done = soon ? null : mk("ses-c1-done", SUN, -150, -60, "Scheduled");
  const live = soon ? null : mk("ses-c1-now", STAR, -20, 70, "Scheduled");
  mk("ses-c1-soon", MOON, 3, 63, "Scheduled");

  // ---- marks: the held lesson's were saved; the others are seeded Present with nobody's name, as the app seeds them ----
  const seed = (sessionId: string, kids: Array<[string, string]>, saved: boolean) => {
    kids.forEach(([sid], i) => {
      attendance.push({
        id: `att-${sessionId}-${sid}`, session_id: sessionId, student_id: sid,
        status: saved && i === 1 ? "Absent" : sid === LATE_KID ? "Late" : "Present", notes: null,
        marked_by: saved || sid === LATE_KID ? ME.userId : null, marked_at: saved || sid === LATE_KID ? iso(0, 8) : null,
        created_at: iso(0, 6), updated_at: iso(0, 6),
      });
    });
  };
  seed(held.id, PEB_KIDS, true);
  if (done) seed(done.id, SUN_KIDS, false);
  if (live) seed(live.id, STAR_KIDS, false);

  const kidsOf: Record<string, Array<[string, string]>> = { [SUN.id]: SUN_KIDS, [STAR.id]: STAR_KIDS, [PEB.id]: PEB_KIDS, [MOON.id]: MOON_KIDS };
  const started = (s: any) => `${s.date} ${s.start_time}` <= `${today} ${hanoiHm(0)}`;

  // ---- a save the "server" answered: marks written, a started lesson held (and kept for a reload in this tab) ----
  const participants: any[] = [];
  const applySave = (sessionId: string, batch: Array<{ studentId: string; status: string }>) => {
    const s = sessions.find((x) => x.id === sessionId);
    if (!s) return;
    for (const { studentId, status } of batch) {
      const row = attendance.find((a) => a.session_id === sessionId && a.student_id === studentId);
      if (row) Object.assign(row, { status, marked_by: ME.userId, marked_at: nowIso(), updated_at: nowIso() });
    }
    if (started(s) && s.status === "Scheduled") s.status = "Held";
  };
  for (const s of sessions) {
    if (s.date !== today) continue;
    try {
      const raw = store()?.getItem(SAVED_KEY(s.id));
      if (raw) applySave(s.id, JSON.parse(raw));
    } catch {
      /* nothing kept */
    }
  }

  // ---- the teacher or the TA ----
  const teachers = (wt.teachers ?? []).map((t: any) => (ta ? { ...t, user_id: "user-c1-other-teacher" } : t));
  const teachingAssistants = ta
    ? [{
        id: TA_ID, user_id: ME.userId, full_name: TA_NAME, email: null, phone: null, avatar_url: null, bio: null, is_active: true,
        hourly_rate_vnd: 90_000, pay_rate_type: "hourly", per_session_rate_vnd: null, archived_at: null, archived_by: null,
        created_at: "2025-09-01T08:00:00Z", updated_at: "2026-10-01T08:00:00Z", created_by: null, updated_by: null,
      }]
    : [];
  if (ta) {
    // The TA assists the finished lesson and the one in progress (the embed is the session row itself, so a save shows).
    for (const s of [done, live]) {
      if (!s) continue;
      participants.push({
        id: `sp-c1-${s.id}`, session_id: s.id, participant_type: "teaching_assistant", teaching_assistant_id: TA_ID, teacher_id: null,
        attended: true, absence_note: null, created_at: iso(-7), created_by: null, sessions: s,
      });
    }
  }

  // ---- a draft kept on this device, and this tab's last save, when asked for ----
  // &draft=other: the same marks kept by ANOTHER teacher on this tab (a shared classroom tab). They must not show:
  // the register opens with the stored marks and no row says "changes not saved" (C2 TCH, QA-ENGINEERING-2).
  // A first-version draft (v1, no user) is seeded beside it and must be removed when the register opens.
  const draftParam = param("draft");
  if ((draftParam === "1" || draftParam === "other") && done) {
    const owner = draftParam === "other" ? "user-c2-previous-teacher" : ME.userId;
    try {
      if (draftParam === "other") {
        store()?.setItem(`hec-register-draft:v1:${done.id}`, JSON.stringify({
          v: 1, sessionId: done.id, at: Date.now() - 4 * 60_000,
          marks: { "kid-c1-05": "Absent", "kid-c1-12": "Excused" }, base: { "kid-c1-05": "Present", "kid-c1-12": "Present" },
        }));
      }
      store()?.setItem(DRAFT_KEY(owner, done.id), JSON.stringify({
        v: 2, userId: owner, sessionId: done.id, at: Date.now() - 4 * 60_000,
        marks: { "kid-c1-05": "Absent", "kid-c1-12": "Excused" }, base: { "kid-c1-05": "Present", "kid-c1-12": "Present" },
      }));
    } catch {
      /* storage blocked: no draft */
    }
  }
  const outcome = param("outcome");
  if (done && outcome === "saving") setOutcome(done.id, { kind: "saving", since: Date.now() - 5000 });
  if (done && outcome === "failed") setOutcome(done.id, { kind: "failed", at: Date.now() - 60_000, message: "The server did not answer in time. Nothing was saved" });
  if (done && outcome === "saved") setOutcome(done.id, { kind: "saved", at: Date.now() - 60_000, heldRefused: false });

  // ---- homework: three handed in and not graded, one graded, and two VIDEO pieces (graded in the video review) ----
  const homeworks = [
    { id: "hw-c1-text", class_id: SUN.id, title: "Unit 3 diary", body: "Write five sentences about your weekend.", due_date: today, created_at: iso(-6), created_by: ME.userId, student_ids: null, submission_type: null, video_max_seconds: null, classes: { name: SUN.name }, homework_files: [] },
    { id: "hw-c1-video", class_id: SUN.id, title: "Talk about your pet", body: "A one-minute video.", due_date: today, created_at: iso(-6), created_by: ME.userId, student_ids: null, submission_type: "video", video_max_seconds: 60, classes: { name: SUN.name }, homework_files: [] },
  ];
  // C4 N2: each submission carries its homework as PostgREST nests it, so the home's counted read (joined
  // `homeworks!inner(class_id, submission_type)`, filtered on the embed) and the grading list can narrow on it.
  const nestedHw = (hw: string) => {
    const h = homeworks.find((x) => x.id === hw)!;
    return { id: h.id, title: h.title, class_id: h.class_id, submission_type: h.submission_type, classes: { name: h.classes.name } };
  };
  const sub = (i: number, hw: string, sid: string, graded: boolean) => ({
    homeworks: nestedHw(hw),
    students: { full_name: SUN_KIDS.find(([id]) => id === sid)?.[1] ?? "Student" },
    id: `sub-c1-${i}`, homework_id: hw, student_id: sid, status: graded ? "graded" : "submitted", submitted_at: iso(-1, 18), grade: graded ? "A" : null,
    graded_at: graded ? iso(0, 8) : null, teacher_feedback: null, submission_text: hw === "hw-c1-text" ? "On Saturday I went to the park." : null,
    storage_key: null, file_name: null, file_size: null, assignment_instructions: null, celebration_seen_at: null, created_at: iso(-1, 18), updated_at: iso(-1, 18),
  });
  const homeworkSubmissions = [
    sub(1, "hw-c1-text", "kid-c1-01", false), sub(2, "hw-c1-text", "kid-c1-02", false), sub(3, "hw-c1-text", "kid-c1-04", false),
    sub(4, "hw-c1-text", "kid-c1-05", true), sub(5, "hw-c1-video", "kid-c1-06", false), sub(6, "hw-c1-video", "kid-c1-08", false),
  ];

  let saves = 0;
  const mode = param("save") ?? "ok";
  return {
    ...world,
    tables: {
      ...wt,
      teachers,
      teaching_assistants: teachingAssistants,
      session_participants: participants,
      classes: [...(wt.classes ?? []), classRow(SUN, 90), classRow(STAR, 90), classRow(PEB, 60), classRow(MOON, 60)],
      enrollments: [
        ...(wt.enrollments ?? []),
        ...Object.entries(kidsOf).flatMap(([cid, kids]) => kids.map(([sid, name], i) => ({
          id: `enr-${cid}-${i}`, student_id: sid, class_id: cid, start_date: "2026-01-05", end_date: null, students: studentRow(sid, name), classes: { id: cid, name: [SUN, STAR, PEB, MOON].find((c) => c.id === cid)?.name },
        }))),
      ],
      students: [...(wt.students ?? []), ...Object.values(kidsOf).flat().map(([id, name]) => studentRow(id, name))],
      sessions,
      attendance,
      homeworks,
      homework_submissions: homeworkSubmissions,
      video_submissions: [],
    },
    rpcs: {
      ...(world.rpcs ?? {}),
      // In-class points for one child of the finished lesson: proof, so Absent and Excused are locked for them.
      attendance_proof_for_session: (a: any) => (a?.p_session_id === "ses-c1-done"
        ? [{ student_id: LOCKED_KID, strength: "proof", kinds: ["individual_points"], summary: "5 points for speaking, given in the lesson" }]
        : []),
    },
    functions: {
      ...(world.functions ?? {}),
      "mark-attendance": (body: any) => {
        saves += 1;
        if (mode === "fail" || (mode === "failonce" && saves === 1)) {
          return { httpError: [503, { error: "The server did not answer in time. Nothing was saved." }] };
        }
        const batch: Array<{ studentId: string; status: string }> = Array.isArray(body?.batch) ? body.batch : [];
        // The proof guard: a locked child is never set Absent or Excused; the stored mark stays and is reported.
        const refused = batch.filter((b) => b.studentId === LOCKED_KID && body?.sessionId === "ses-c1-done" && (b.status === "Absent" || b.status === "Excused"));
        const kept = batch.filter((b) => !refused.includes(b));
        const write = () => {
          applySave(body?.sessionId, kept);
          try {
            const s = store();
            const before = JSON.parse(s?.getItem(SAVED_KEY(body?.sessionId)) ?? "[]") as Array<{ studentId: string; status: string }>;
            const merged = new Map(before.map((b) => [b.studentId, b.status]));
            for (const b of kept) merged.set(b.studentId, b.status);
            s?.setItem(SAVED_KEY(body?.sessionId), JSON.stringify([...merged].map(([studentId, status]) => ({ studentId, status }))));
          } catch {
            /* the save still shows until a reload */
          }
        };
        const data = { success: true, saved: kept.length, refused: refused.map((r) => ({ student_id: r.studentId, summary: "5 points for speaking, given in the lesson", kinds: ["individual_points"] })) };
        if (mode === "slow") {
          // Written when the answer arrives (scheduled first, so the page's re-read after the answer sees it).
          const ms = Number(param("slowms")) || 6000;
          window.setTimeout(write, ms);
          return { data, error: null, delay: ms };
        }
        write();
        return { data, error: null };
      },
      "calculate-payroll": () => ({
        data: {
          locked: false,
          payrollData: ta ? [] : [{
            teacherId: TEACHER_ID, staffType: "teacher", payRateType: "hourly", hourlyRate: 180_000, sessionsCountActual: 12, sessionsCountProjected: 16,
            totalHoursActual: 18, totalMinutesActual: 1080, totalAmountActual: 3_240_000, totalAmountProjected: 4_320_000,
            sessionDetailsActual: [], sessionDetailsProjected: [], lostIncome: { sessionsCount: 0, totalMinutes: 0, totalAmount: 0, quantityLabel: "0 h" },
          }],
        },
        error: null,
      }),
    },
    // The register's read fails on its own (a dropped connection while the sheet loads).
    fail: param("read") === "fail" ? ["enrollments"] : [],
    errorOn: ["sessions", "session_participants"],
    emptyOn: ["sessions", "session_participants"],
  };
}

const SCREEN = (path: string, extra: Partial<ScreenDef> = {}): ScreenDef => ({
  role: "teacher",
  path,
  name: param("login") === "ta" ? TA_NAME : TEACHER,
  build,
  ...extra,
});

export const C1_TCH_DAY_SCREENS: Record<string, ScreenDef> = {
  "c1-home": SCREEN("/teacher/dashboard"),
  "c1-attendance": SCREEN("/teacher/attendance"),
  "c1-register": SCREEN("/teacher/attendance", { query: { session: "ses-c1-done" } }),
};

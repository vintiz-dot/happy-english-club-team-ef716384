// Voice (1 Dec 2026): the daily voice reading, its action on the teacher's day, the lesson report's voice part and the
// header's voice points. Made-up people only; nobody here is real. Registered in screens/index.ts (`...VOICE_SCREENS`);
// main.tsx mounts the roll-call page's route and, for these voice-* screens only, the app's VoiceAwardProvider.
//
//   voice-daily   /teacher/voice-roll-call/<lesson>?mode=daily, the lesson in progress now
//                 &band=picture|junior|teen   the class's course label: Look 1 / Oxford Discover 3 (default) / IELTS Y1
//                 &rec=off                    the recorder is not running for the lesson (Start is disabled, the warning)
//                 &mics=silent|quiet|behind   "Before you start": the teacher's microphone silent / quiet just now / the laptop behind
//                 &run=reading                presses the first "Start reading" (the reading runner, turned to the child)
//                 &mode=full                  the full roll call instead of the daily reading (the page's own parameter)
//                 Children: 7 with voiceprint consent and one without; Present, Late, Absent and one not marked (the
//                 register is taken); Lark mics 1-4 and none; prints none / some / usable / ready / renew; readings that
//                 learn by themselves (since 3 Dec), wait (1 of 2 confirmed) or are paused. Two have read today and one
//                 did the full roll call, so the lesson's count is 3.
//   voice-now     /teacher/dashboard (the c1-home day): the lesson in progress has "Daily voice reading · 3 of 7 done"
//                 on the NOW card; a second lesson running at the same time (Flyers Comets) shows the timeline's quiet
//                 "Voice reading 1/5" (the NOW card's own lesson says "Shown above" there). &overlap=0: one lesson only
//   voice-report  /teacher/lesson-report/ses-lr-1?view=speakers (the c1li lesson): the report body's mics.enrol.roll_call
//                 has five daily readings (script junior-07) and one full roll call (read + talk); the voice groups:
//                 learned by itself (answer_source auto), waiting for the first readings (1 of 2 confirmed), sounds like
//                 another child, no other print, a spot check (no reason stored), and the roll call to confirm
//   voice-shell   /teacher/dashboard with the account menu opened by the preview: its Voice points section
//                 &menu=closed                leave the menu closed (the header alone)
//                 &menu=end                   open it and scroll it to its end (Sign out on a short phone screen)
//                 &print=none|ready|outdated  the voiceprint on this device (default none: the pill renders nothing).
//                                             A made-up profile is written to this origin's IndexedDB; nothing is real.
//
// Every screen takes &state=error|empty|loading and &theme=dark; at phone width use the frame:
// /phone.html?w=390&h=844&q=screen%3Dvoice-daily
import { ME } from "../fixtures";
import { EMPTY, day, hanoiDay, hanoiHm, hanoiToday, iso, param, params, uuid } from "../helpers";
import { BODY, KID } from "../lessonMonitorSample";
import { C1_TCH_DAY_SCREENS } from "./c1tchday";
import { C1LI_SCREENS } from "./c1li";
import { TEACHER_ID, TEACHER_SCREENS } from "./teacher";
import type { DbPart, ScreenDef } from "./types";

const SCREEN = params.get("screen") ?? "";
const TEACHER = "Cô Trần Thu Hà";

// ---------------------------------------------------------------- the daily reading's lesson
const BAND = param("band") === "picture" || param("band") === "teen" ? (param("band") as "picture" | "teen") : "junior";
const CLASS_OF = {
  picture: { name: "Pebble Sprouts", curriculum: "Look 1", age_range: null as string | null },
  junior: { name: "Comet Readers", curriculum: "Oxford Discover 3", age_range: null as string | null },
  teen: { name: "Sun Debaters", curriculum: "IELTS Y1", age_range: null as string | null },
}[BAND];
const VC = uuid(1, 7700);
const VS = uuid(2, 7700);
const VREC = uuid(3, 7700);
const PREV = uuid(4, 7700); // an earlier lesson of the class (the status rows' session)

const k = (n: number) => uuid(n, 7701);
interface Kid { id: string; name: string; consent: string | null; attendance: string | null; mic: number | null; seconds: number; lessons: number; newest: string | null }
// Seven with voiceprint consent and one without; the prints: ready, usable, ready, none, some, usable, renew.
const KIDS: Kid[] = [
  { id: k(1), name: "Anya Quill", consent: "granted", attendance: "Present", mic: 1, seconds: 62, lessons: 3, newest: day(-2) },
  { id: k(2), name: "Bo Thistle", consent: "granted", attendance: "Present", mic: 2, seconds: 31, lessons: 1, newest: day(-2) },
  { id: k(3), name: "Cai Marrow", consent: "granted", attendance: "Late", mic: 3, seconds: 54, lessons: 2, newest: day(-2) },
  { id: k(4), name: "Dao Pebble", consent: "granted", attendance: "Present", mic: 4, seconds: 0, lessons: 0, newest: null },
  { id: k(5), name: "Tôn Nữ Hoàng Phương Thảo Nguyên Khánh", consent: "granted", attendance: "Present", mic: null, seconds: 12, lessons: 1, newest: day(-4) },
  { id: k(6), name: "Fynn Harrow", consent: "granted", attendance: "Absent", mic: 2, seconds: 28, lessons: 1, newest: day(-9) },
  { id: k(7), name: "Gia Tumble", consent: "granted", attendance: null, mic: null, seconds: 50, lessons: 2, newest: day(-130) },
  { id: k(8), name: "Hal Brindle", consent: null, attendance: "Present", mic: 1, seconds: 0, lessons: 0, newest: null },
];
const [ANYA, BO, CAI, DAO, LONGKID, FYNN] = KIDS;
const PUBLISHED = iso(-1, 22);

/** What the class's status RPC answers for each child's reading trust (lesson_monitor_voice_print_status `reading`). */
function readingOf(id: string) {
  const base = { needed: 2, confirmed: 0, auto_since: null as string | null, paused_at: null as string | null, paused_reason: null as string | null, auto_learned: 0, waiting: 0 };
  if (id === ANYA.id) return { ...base, confirmed: 2, auto_since: "2026-12-03T19:40:00+07:00", auto_learned: 4 };
  if (id === BO.id) return { ...base, confirmed: 1, waiting: 1 };
  if (id === CAI.id) return { ...base, confirmed: 1, paused_at: iso(-3, 20), paused_reason: "teacher_corrected" };
  return base;
}

/** Each child's newest roll-call rows as the status RPC sends them (newest first, ids and figures only). */
function rollCallsOf(id: string) {
  const d = day(-2);
  const script = { date: d, session_id: PREV, part: "script", script_id: "junior-05" };
  if (id === ANYA.id) return [{ ...script, outcome: "group", mic: "mic1", group: "G3", clean_s: 15.2, answer: "child", answered_child: ANYA.id, source: "auto", confirmed: false, auto: true, learned: true, wait_reason: null }];
  if (id === BO.id) return [{ ...script, outcome: "group", mic: "mic2", group: "G4", clean_s: 13.1, answer: null, answered_child: null, source: null, confirmed: false, auto: false, learned: false, wait_reason: "first_readings" }];
  if (id === CAI.id) return [{ ...script, outcome: "group", mic: "mic3", group: "G5", clean_s: 11.4, answer: "unknown", answered_child: null, source: "teacher", confirmed: false, auto: false, learned: false, wait_reason: null }];
  if (id === DAO.id) return [
    { date: d, session_id: PREV, part: "read", outcome: "refused", reason: "no_mic_heard", seconds: 41, heard_s: 1.5, teacher_s: 30.2 },
    { date: d, session_id: PREV, part: "talk", outcome: "refused", reason: "too_little_speech", seconds: 46, clean_s: 6.4 },
  ];
  if (id === LONGKID.id) return [{ date: day(-4), session_id: PREV, part: "read", outcome: "refused", reason: "mic_unclear", seconds: 35, share: 0.44, lead_db: 2.6 }];
  if (id === FYNN.id) return [{ ...script, date: day(-9), outcome: "refused", reason: "too_little_speech", seconds: 20, clean_s: 5.1 }];
  return [];
}

function printStatus() {
  return {
    published_at: PUBLISHED, min_s: 20, readings_needed: 2,
    children: [...KIDS].sort((a, b) => a.name.localeCompare(b.name)).map((c) => ({
      student_id: c.id, name: c.name, consent: c.consent,
      seconds: c.consent === "granted" ? c.seconds : null, samples: c.seconds ? Math.round(c.seconds / 7) : 0,
      lessons: c.consent === "granted" ? c.lessons : null, newest: c.newest, roll_call_s: c.id === DAO.id ? 0 : null,
      roll_calls_done: c.id === DAO.id ? 1 : 0,
      reading: readingOf(c.id),
      roll_calls: c.consent === "granted" ? rollCallsOf(c.id) : [],
    })),
  };
}

function dailyCase(): DbPart {
  const base = TEACHER_SCREENS["teacher-leaderboards"].build();
  const t = { ...(base.tables ?? {}) };
  const today = hanoiToday();
  const recordingOff = param("rec") === "off";
  const cls = {
    id: VC, name: CLASS_OF.name, is_active: true, default_teacher_id: TEACHER_ID, session_rate_vnd: 300_000, default_session_length_minutes: 90,
    schedule_template: { weeklySlots: [] }, curriculum: CLASS_OF.curriculum, age_range: CLASS_OF.age_range, description: null,
    visibility_settings: null, economy_mode: false, points_to_cash_rate: 0, leaderboard_style: null, max_students: 12, typical_start_times: null,
    class_notes: null, allow_teacher_override: false, teacher_lock_window_hours: 24, created_at: "2025-08-15T08:00:00Z", updated_at: "2026-10-01T08:00:00Z",
    created_by: null, updated_by: null,
  };
  const lesson = {
    id: VS, class_id: VC, teacher_id: TEACHER_ID, date: today, start_time: hanoiHm(-25), end_time: hanoiHm(65), status: "Scheduled", notes: null,
    rate_override_vnd: null, is_manual: false, manual_reason: null, canceled_at: null, canceled_by: null, canceled_reason: null,
    created_at: iso(-30), updated_at: iso(-1), created_by: null, updated_by: null,
    classes: { id: VC, name: CLASS_OF.name, curriculum: CLASS_OF.curriculum, age_range: CLASS_OF.age_range, is_active: true },
  };
  t.classes = [...(t.classes ?? []), cls];
  t.sessions = [...(t.sessions ?? []), lesson];
  const studentRow = (c: Kid) => ({ id: c.id, full_name: c.name, avatar_url: null, is_active: true, linked_user_id: null, family_id: null, date_of_birth: null });
  t.students = [...(t.students ?? []), ...KIDS.map(studentRow)];
  t.enrollments = [...(t.enrollments ?? []), ...KIDS.map((c, i) => ({ id: `enr-v-${i}`, student_id: c.id, class_id: VC, start_date: "2026-09-01", end_date: null, students: studentRow(c), classes: { id: VC, name: CLASS_OF.name } }))];
  // Today in this lesson: Anya and Bo read; Dao (no voice yet) did the full roll call, read then talk.
  const mark = (n: number, student: string | null, part: string | null, script: string | null, minutesAgo: number) => ({
    id: `lsm-v-${n}`, session_id: VS, class_id: VC, recording_id: recordingOff ? null : VREC, kind: student ? "student" : "stop",
    student_ids: student ? [student] : [], roll_call_part: part, script_id: script, at: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
    client_at: new Date(Date.now() - minutesAgo * 60_000).toISOString(), created_at: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
    made_by: ME.userId, offset_ms: null,
  });
  t.lesson_speaker_marks = [
    mark(1, ANYA.id, "script", "junior-07", 14), mark(2, null, null, null, 13.5),
    mark(3, BO.id, "script", "junior-07", 13), mark(4, null, null, null, 12.5),
    mark(5, DAO.id, "read", null, 11), mark(6, DAO.id, "talk", null, 10.4), mark(7, null, null, null, 9.6),
  ];
  t.lesson_mic_seats = [];
  const present = KIDS.filter((c) => c.consent === "granted" && (c.attendance === "Present" || c.attendance === "Late")).length;
  // &state=empty: the rpcs answer too, with no child (the tables are emptied by the harness).
  const kids = EMPTY ? [] : KIDS;
  return {
    ...base,
    tables: t,
    rpcs: {
      ...(base.rpcs ?? {}),
      lesson_voice_reading_today: () => ({
        applies: true, why_not: null, class_id: VC, curriculum: CLASS_OF.curriculum, age_range: CLASS_OF.age_range,
        ordinal: 7, present: EMPTY ? 0 : present, done: EMPTY ? 0 : 2, turns: EMPTY ? 0 : 3, register_taken: !EMPTY,
      }),
      lesson_voice_roll_call_roster: () => kids.map((c) => ({
        student_id: c.id, full_name: c.name, avatar_url: null, age_years: null, consent: c.consent, attendance: c.attendance, mic: c.mic,
        seconds: c.consent === "granted" ? c.seconds : null, samples: c.seconds ? Math.round(c.seconds / 7) : 0,
        lessons: c.consent === "granted" ? c.lessons : null, newest: c.newest, roll_call_s: null,
        published_at: c.consent === "granted" ? PUBLISHED : null, min_s: 20,
      })),
      lesson_monitor_voice_print_status: () => (EMPTY ? { ...printStatus(), children: [] } : printStatus()),
      lesson_speaker_recording: () => (recordingOff ? [] : [{ recording_id: VREC, status: "recording", started_at: iso(0, 0), pre_start_ms: 0 }]),
      // "Before you start" (11 Dec 2026): &mics=silent (the teacher's microphone sends nothing), &mics=quiet (it went
      // quiet just now), &mics=behind (the laptop is behind); default: both microphones sending sound.
      lesson_recording_live_check: () => {
        const track = (quiet: number, newest_quiet: boolean, last_s_ago = 9) => ({ pieces: 4, quiet, newest_quiet, last_s_ago });
        const mics = param("mics");
        if (recordingOff) return { status: null, running_s: null, window: 4, tracks: {} };
        return {
          status: "recording", running_s: 780, window: 4,
          tracks: {
            teacher: mics === "silent" ? track(4, true) : mics === "quiet" ? track(1, true) : mics === "behind" ? track(0, false, 400) : track(0, false),
            room: mics === "behind" ? track(0, false, 400) : track(0, false),
          },
        };
      },
    },
  };
}

// ---------------------------------------------------------------- the teacher's day: the lesson in progress
function nowCase(): DbPart {
  const base = C1_TCH_DAY_SCREENS["c1-home"].build();
  const t = { ...(base.tables ?? {}) };
  // A second lesson running at the same time (another room), so the day's timeline shows its quiet "Voice reading"
  // link: the NOW card's own lesson says "Shown above" on the timeline. &overlap=0 leaves it out.
  const now = (t.sessions ?? []).find((s) => s.id === "ses-c1-now");
  if (now && param("overlap") !== "0") {
    t.sessions = [...(t.sessions ?? []), {
      ...now, id: "ses-voice-overlap", class_id: "cls-t2", start_time: hanoiHm(-10), end_time: hanoiHm(50),
      classes: { ...now.classes, id: "cls-t2", name: "Flyers Comets" }, class: { name: "Flyers Comets" },
    }];
  }
  const answer = { applies: true, why_not: null, class_id: null, curriculum: "Oxford Discover 3", age_range: null, ordinal: 12, register_taken: true };
  return {
    ...base,
    tables: t,
    rpcs: {
      ...(base.rpcs ?? {}),
      // The lessons in progress: the lesson monitor is on and Lark mics are in use. ses-c1-now: 7 here, 3 have had their
      // turn; the overlapping one: 5 here, 1 has.
      lesson_voice_reading_today: (a: { p_session?: string }) => (a?.p_session === "ses-c1-now"
        ? { ...answer, present: 7, done: 2, turns: 3 }
        : a?.p_session === "ses-voice-overlap" ? { ...answer, present: 5, done: 1, turns: 1 }
        : { applies: false, why_not: "no_monitor", class_id: null, curriculum: null, age_range: null, ordinal: 0, present: 0, done: 0, turns: 0, register_taken: false }),
      // The voice points provider asks whether today's classes are this teacher's.
      is_teacher_of_class: () => true,
    },
  };
}

// ---------------------------------------------------------------- the lesson report's voice part
const JUNO = "66666666-0000-4000-8000-000000000006";
function reportCase(): DbPart {
  const base = C1LI_SCREENS["c1li-lesson"].build();
  const t = { ...(base.tables ?? {}) };
  const date = hanoiDay(-1);
  const reading = (child: string, group: string, mic: string, clean: number, extra: Record<string, unknown> = {}) => ({
    child, part: "script", script_id: "junior-07", outcome: "group", seconds: 27, clean_s: clean, heard_s: clean + 3, teacher_s: 0, share: 0.86, lead_db: 9.4, mic, group, ...extra,
  });
  const rollCall = [
    reading(KID.pip, "G8", "mic1", 15.4),
    reading(KID.rue, "G9", "mic2", 12.8),
    reading(KID.tam, "G10", "mic3", 11.6, { sounds_like: KID.ivo }),
    reading(KID.ivo, "G11", "mic4", 13.9),
    reading(KID.lin, "G12", "mic4", 14.3),
    { child: JUNO, part: "read", outcome: "group", seconds: 33, clean_s: 22.1, heard_s: 25, teacher_s: 0, share: 0.91, lead_db: 11.2, mic: "mic2", group: "G13" },
    { child: JUNO, part: "talk", outcome: "group", seconds: 46, clean_s: 30.5, heard_s: 34, teacher_s: 1.2, share: 0.88, lead_db: 10.1, mic: "mic2", group: "G13" },
  ];
  const body = {
    ...BODY,
    // The engine writes each group's moments to listen to (spans, lesson seconds), as multimic.py does.
    voice: {
      groups: [
        ...BODY.voice.groups,
        { key: "G8", mic: "mic1", spans: [[20, 35]] }, { key: "G9", mic: "mic2", spans: [[40, 54]] },
        { key: "G10", mic: "mic3", spans: [[60, 73]] }, { key: "G11", mic: "mic4", spans: [[80, 95]] },
        { key: "G12", mic: "mic4", spans: [[100, 115]] }, { key: "G13", mic: "mic2", spans: [[120, 152], [154, 200]] },
      ],
    },
    mics: { ...BODY.mics, enrol: { turns: 6, groups: [], refused: [], roll_call: rollCall } },
  };
  t.lesson_monitor_reports = (t.lesson_monitor_reports ?? []).map((r) => ({ ...r, body }));
  const row = (group_key: string, suggested: string, over: Record<string, unknown>) => ({
    group_key, seconds: 14, line_count: 0, suggested_student: suggested, suggested_score: 0.74, answer: null, student_id: null,
    report_id: "lmr-1", recording_id: "rec-lr-1", class_id: "cls-t2", session_date: date, answered_at: null, answered_by: null, learned_at: null,
    kind: "reading", answer_source: null, wait_reason: null, auto_detail: null, ...over,
  });
  t.lesson_monitor_voice_groups = [
    ...(t.lesson_monitor_voice_groups ?? []).map((g) => ({ ...g, kind: "voice", answer_source: g.answer ? "teacher" : null, wait_reason: null, auto_detail: null })),
    row("G8", KID.pip, { answer: "child", student_id: KID.pip, answer_source: "auto", answered_at: iso(-1, 22), learned_at: iso(-1, 23) }),
    row("G9", KID.rue, { wait_reason: "first_readings" }),
    row("G10", KID.tam, { wait_reason: "sounds_like" }),
    row("G11", KID.ivo, { wait_reason: "no_others" }),
    row("G12", KID.lin, { wait_reason: null }), // a spot check: stored with no reason
    row("G13", JUNO, { kind: "roll_call", seconds: 52.6 }),
  ];
  const juno = { id: JUNO, full_name: "Juno Pell", avatar_url: null, is_active: true, linked_user_id: null, family_id: null, date_of_birth: null };
  t.students = [...(t.students ?? []), juno];
  t.enrollments = [...(t.enrollments ?? []), { id: "enr-t2-juno", student_id: JUNO, class_id: "cls-t2", start_date: "2026-01-05", end_date: null, students: juno, classes: { id: "cls-t2", name: "Flyers Comets" } }];
  const status = () => ({
    published_at: iso(-1, 23), min_s: 20, readings_needed: 2,
    children: [
      [KID.pip, "Pip Lantern", { confirmed: 2, auto_since: iso(-12, 20), auto_learned: 3 }],
      [KID.rue, "Rue Marlow", { confirmed: 1, waiting: 1 }],
      [KID.tam, "Tam Okoro", { confirmed: 2, auto_since: iso(-8, 20), waiting: 1 }],
      [KID.ivo, "Ivo Brandt", { confirmed: 2, auto_since: iso(-6, 20), waiting: 1 }],
      [KID.lin, "Lin Sato", { confirmed: 2, auto_since: iso(-10, 20), waiting: 1 }],
      [JUNO, "Juno Pell", { confirmed: 0, waiting: 1 }],
    ].map(([id, name, reading]) => ({
      student_id: id, name, consent: "granted", seconds: 48, samples: 7, lessons: 2, newest: date, roll_call_s: null, roll_calls_done: 0,
      reading: { needed: 2, confirmed: 0, auto_since: null, paused_at: null, paused_reason: null, auto_learned: 0, waiting: 0, ...(reading as object) },
      roll_calls: [],
    })),
  });
  return {
    ...base,
    tables: t,
    rpcs: {
      ...(base.rpcs ?? {}),
      lesson_speaker_roster: () => [
        ...Object.values(KID).map((id) => ({ student_id: id, full_name: ({ [KID.pip]: "Pip Lantern", [KID.rue]: "Rue Marlow", [KID.tam]: "Tam Okoro", [KID.ivo]: "Ivo Brandt", [KID.lin]: "Lin Sato" } as Record<string, string>)[id] })),
        { student_id: JUNO, full_name: "Juno Pell" },
      ],
      lesson_monitor_voice_print_status: status,
    },
  };
}

// ---------------------------------------------------------------- the header's voice points
function shellCase(): DbPart {
  return nowCase();
}

// ---------------------------------------------------------------- the voice test set (made-up turns and answers)
function goldCase(): DbPart {
  const base = dailyCase();
  const kids = KIDS.filter((c) => c.consent === "granted").slice(0, 5).map((c) => ({ id: c.id, name: c.name }));
  const noMic = param("mic") === "none";
  const turn = (n: number, a: number, len: number, mic: string) => ({
    id: uuid(n, 7702), recording_id: VREC, session_id: VS, class_name: "Comet Readers", session_date: hanoiToday(), mic,
    a_s: a, e_s: a + len, mic_a_s: noMic ? null : a + 120.4, mic_e_s: noMic ? null : a + 120.4 + len, offset_s: 0, duration_s: 5400, children: kids,
  });
  return {
    ...base,
    rpcs: {
      ...(base.rpcs ?? {}),
      voice_gold_progress: () => (EMPTY
        ? { target: 300, turns: 0, final: 0, agreed: 0, third: 0, disputed: 0, one: 0, none: 0, mine: 0, for_me: 0, audio_gone_open: 0, final_one_voice: 0 }
        : { target: 300, turns: 450, final: 122, agreed: 113, third: 9, disputed: 4, one: 86, none: 238, mine: 160, for_me: 290, audio_gone_open: 0, final_one_voice: 97 }),
      voice_gold_next: () => ({ turn: EMPTY ? null : turn(1, 754.2, 3.7, "mic3") }),
      voice_gold_third_next: () => (EMPTY ? { turn: null } : {
        turn: turn(2, 1312.0, 1.1, "mic1"),
        answers: [{ kind: "child", student_id: kids[0]?.id ?? null, among: [] }, { kind: "several", student_id: null, among: kids.slice(0, 2).map((k) => k.id) }],
      }),
      voice_gold_label: () => ({ ok: true }),
      voice_gold_decide: () => ({ ok: true }),
    },
  };
}

/** The shell's own reads (the profile name, the family switcher, the bell), answered so they log nothing. */
const withShell = (build: () => DbPart) => (): DbPart => {
  const p = build();
  const t = { ...(p.tables ?? {}) };
  t.profiles ??= [{ id: ME.userId, display_name: TEACHER, avatar_url: null, cefr_level: null, school_class: null, created_at: "2025-08-01T08:00:00Z", updated_at: "2026-01-01T08:00:00Z" }];
  t.families ??= [];
  t.notifications ??= [];
  return { ...p, tables: t };
};

export const VOICE_SCREENS: Record<string, ScreenDef> = {
  "voice-daily": {
    role: "teacher", path: `/teacher/voice-roll-call/${VS}`, name: TEACHER, query: { mode: "daily" },
    // &mode=full shows the full roll call (the page's own parameter has no value for it: drop it)
    fixQuery: (q) => { if (q.get("mode") === "full") q.delete("mode"); },
    build: withShell(dailyCase),
  },
  "voice-now": { role: "teacher", path: "/teacher/dashboard", name: TEACHER, build: withShell(nowCase) },
  "voice-report": {
    role: "teacher", path: C1LI_SCREENS["c1li-lesson"].path, name: TEACHER, query: { view: "speakers" },
    fixQuery: (q) => { if (q.get("view") === "who") q.set("view", "speakers"); },
    build: withShell(reportCase),
  },
  "voice-shell": { role: "teacher", path: "/teacher/dashboard", name: TEACHER, build: withShell(shellCase) },
  // The hand-checked test set (11 Dec 2026): &state=empty (no turn waits), &mic=none (only the room can be played).
  "voice-test-set": { role: "admin", path: "/admin/voice-test-set", name: "Admin", build: withShell(goldCase) },
};

// ---------------------------------------------------------------- the voiceprint on this device (voice-shell)
// &print=ready | outdated writes a made-up profile (no real voice: a flat vector) to this origin's IndexedDB under the
// preview user's id, before the provider reads it; &print=none (default) deletes it.
if (typeof window !== "undefined" && SCREEN.startsWith("voice-") && typeof indexedDB !== "undefined") {
  const print = param("print") ?? "none";
  try {
    const req = indexedDB.open("hec-voice-award", 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains("profiles")) req.result.createObjectStore("profiles"); };
    req.onsuccess = () => {
      const db = req.result;
      const tx = db.transaction("profiles", "readwrite");
      const store = tx.objectStore("profiles");
      if (print === "ready" || print === "outdated") {
        store.put({
          version: print === "ready" ? 2 : 1, userId: ME.userId, createdAt: iso(-5, 9), embedding: Array.from({ length: 256 }, () => 0.0625),
          threshold: 0.5, shortThreshold: 0.45, wakeTemplates: [[[0, 0, 0]]], wakeThreshold: 10, micLabel: "Preview microphone (made up)",
        }, ME.userId);
      } else {
        store.delete(ME.userId);
      }
      tx.oncomplete = () => db.close();
    };
  } catch {
    console.error(`[preview:${SCREEN}] could not set the made-up voiceprint (&print=${print})`);
  }
}

// ---------------------------------------------------------------- presses the preview makes by itself
type Step = { press: string } | { openMenu: true } | { menuEnd: true };
const DRIVE: Record<string, Step[]> = {
  ...(param("run") === "reading" ? { "voice-daily": [{ press: "Start reading" }] } : {}),
  ...(param("menu") === "closed" ? {} : { "voice-shell": [{ openMenu: true }, ...(param("menu") === "end" ? [{ menuEnd: true } as Step] : [])] }),
};
const visible = (el: HTMLElement) => el.getClientRects().length > 0;
function act(step: Step): boolean {
  if ("menuEnd" in step) {
    // The open menu, scrolled to its last item (it scrolls inside the screen when it is taller than it).
    const menu = Array.from(document.querySelectorAll<HTMLElement>('[role="menu"]')).find(visible);
    if (!menu || !/Sign out/.test(menu.textContent ?? "")) return false;
    menu.scrollTop = menu.scrollHeight;
    return true;
  }
  if ("press" in step) {
    const b = Array.from(document.querySelectorAll<HTMLButtonElement>("button")).find((x) => x.textContent?.trim() === step.press && !x.disabled && visible(x));
    if (!b) return false;
    b.click();
    return true;
  }
  // Radix opens the account menu on a primary pointerdown (as a person's tap does).
  const trigger = Array.from(document.querySelectorAll<HTMLButtonElement>('button[aria-label^="Account menu"]')).find(visible);
  if (!trigger) return false;
  trigger.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, pointerType: "mouse" }));
  return true;
}
if (typeof window !== "undefined" && SCREEN.startsWith("voice-") && DRIVE[SCREEN]?.length) {
  const steps = DRIVE[SCREEN];
  let i = 0;
  const started = Date.now();
  const timer = window.setInterval(() => {
    if (i < steps.length && act(steps[i])) i++;
    if (i >= steps.length) window.clearInterval(timer);
    else if (Date.now() - started > 15_000) {
      window.clearInterval(timer);
      console.error(`[preview:${SCREEN}] could not do step ${i + 1}: ${JSON.stringify(steps[i])}`);
    }
  }, 300);
}

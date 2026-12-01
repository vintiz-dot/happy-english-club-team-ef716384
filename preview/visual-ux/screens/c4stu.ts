// C4 STU (1 Dec 2026, R7-STUDENT): screens for the states this round built or touched, each reachable by its URL with
// no click (the URLs and what each shows: docs/project-aurelia/status/C4-STU.md). Made-up data only.
//
//   c4stu-video      /student/assignments?homework=hw-video: the homework sheet open on a VIDEO homework
//                    (&born=2009 teen: the plain recorder; &born=2018 young / 2020 early: the easy one)
//                      &video=sent       handed in two hours ago: the saved result ("Handed in <day>, <time>",
//                                        the video, Record again) and "Next homework" at the foot
//                      &video=returned   the teacher sent it back with a note: the recorder again
//                      &video=approved   the teacher's approved report, the video, the family share
//                      &drive=send       the page picks a made-up video and presses "Send this one" by itself:
//                                        the moment, then the saved result (the read-back holds the new video)
//                        &vupload=hang         ...and the upload never answers: the sending state
//                        &vupload=fail         ...and every upload fails: the calm failure with Try again
//                        &vupload=fail-first   ...the first send fails, Try again (same recording) goes through
//   c4stu-record     /student/record: "Record my video" with the same video homework and the same &video / &drive
//   c4stu-catalog    a child whose classes ended (InactiveStudentLanding + the class catalogue)
//                      &req=failed    the child's own requests could not be read: the note with Retry above the
//                                     cards, every "Request to join" waiting (disabled)
//                      &req=pending   one class already asked for: that card says "Request sent"
//                      &req=loading   the requests read never answers: the request buttons wait
//   c4stu-schedule-later  /student/dashboard?tab=schedule after this month's last lesson (every lesson of the month
//                    is before today). In the last two weeks of a month the next class is in the next month and is
//                    found by the look-ahead; earlier in a month the page says "No more classes this month."
//                      &next=none     no lesson in the next two weeks either: "No class is planned in the next two
//                                     weeks." (in the last two weeks of a month)
//
// &drive=send also works on the original student-homework screen: it picks a made-up PDF and presses "Send to my
// teacher", so `screen=student-homework&homework=hw-soon&drive=send` shows the written hand-in's saved result with
// its early-bonus line ("Handed in early: 5 bonus points."), and `&hw=today&homework=hw-today&drive=send` the
// "Handed in on time" line.
import { STUDENT_ID } from "../fixtures";
import { day, param } from "../helpers";
import type { DbPart, ScreenDef } from "./types";

const CLS = { id: "cls-1", name: "Starters Stars (Mon/Wed)" };
const CHILD = "Nguyễn Hoàng Phương Quỳnh Trâm Anh";
const SCREEN = param("screen") ?? "";
const MINE = SCREEN.startsWith("c4stu-");

// ---- the video homework ----------------------------------------------------------------------------------------
const VIDEO = param("video");
const HOURS = 3_600_000;
/** set when the page's own send reached the analysis call (the last write of a hand-in): the read-back then holds it */
let sentAt: number | null = null;

const videoSubmission = (status: "uploaded" | "with_teacher" | "approved" | "returned", at: number, note: string | null = null) => ({
  id: "vs-c4-1",
  status,
  video_path: `${STUDENT_ID}/hw-video/${at}/video.webm`,
  frame_paths: [],
  attempt: 1,
  share_with_class: true,
  teacher_note: note,
  submitted_at: new Date(at).toISOString(),
});

/** get_video_homework_for_student, as the real rpc answers it (only the teacher's final words in the report). */
function videoState(homeworkId: string) {
  if (homeworkId !== "hw-video") return null;
  const earlier = Date.now() - 2 * HOURS;
  const submission = sentAt !== null
    ? videoSubmission("uploaded", sentAt)
    : VIDEO === "sent"
      ? videoSubmission("with_teacher", earlier)
      : VIDEO === "returned"
        ? videoSubmission("returned", earlier, "Lovely smile. Please say your age too, then send it again.")
        : VIDEO === "approved"
          ? videoSubmission("approved", earlier)
          : null;
  return {
    submission_type: "video",
    max_seconds: 120,
    title: "Say hello to your class (video)",
    // C6 STU (R9-STUDENT W2): as production answers it. The rpc's prompt IS the homework's body ('prompt', h.body in
    // 20261109090000_video_homework.sql), so this is hw-video's body in the homework list (fixtures.ts, the student
    // block's default body), word for word. The sheet prints it as "1 What to do"; the cue card must not print it again.
    prompt: "Do the pages in your book and be ready to read aloud.",
    looking_for: {
      summary: "Say hello: your name, your age and one thing you like.",
      criteria: ["Says their name and age", "One thing they like, with a reason", "Speaks clearly"],
      vocabulary: ["hello", "my name is", "I am ... years old", "I like"],
    },
    submission,
    report: VIDEO === "approved" && sentAt === null
      ? {
          score: 86, grade: "Great Job",
          feedback: "You said your name and age clearly, and told us why you like football. Next time, look at the camera.",
          parent_note: "Bé giới thiệu bản thân rõ ràng và tự tin.",
          strengths: ["Clear voice", "A reason for what you like"], focus_points: ["Look at the camera"],
          criteria: [
            { label: "Says their name and age", score: 3, max: 3 },
            { label: "One thing they like, with a reason", score: 3, max: 3, comment: "Football, because it is fun with friends." },
            { label: "Speaks clearly", score: 2, max: 3 },
          ],
          approved_at: new Date(Date.now() - HOURS).toISOString(),
        }
      : null,
  };
}

function videoHomework(): DbPart {
  return {
    tables: { homework_submissions: [], video_submissions: [] },
    rpcs: {
      get_video_homework_for_student: (args: { p_homework: string }) => videoState(args.p_homework),
      get_lesson_review_quiz: () => null,
    },
    functions: {
      // the last call of a hand-in: from here the read-back holds the new video (a path the school did not hold before)
      "analyze-video-submission": () => {
        sentAt = Date.now();
        return { data: { ok: true }, error: null };
      },
    },
  };
}

/**
 * The preview's video files: a short SILENT clip (no picture, no sound in it, made up here) for a video path on these
 * screens, so the saved result shows a player rather than the "can't play this recording" line an empty link gives.
 * fakeSupabase asks for it before its own answer (createSignedUrl); null leaves every other screen as it was.
 */
let silentClip: string | null = null;
export function c4stuVideoUrl(path: string): string | null {
  if (!MINE || !/\.(webm|mp4|mov|m4v)$/i.test(path)) return null;
  if (silentClip) return silentClip;
  const rate = 8000;
  const n = rate * 2;
  const b = new ArrayBuffer(44 + n * 2);
  const v = new DataView(b);
  const w = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, "data"); v.setUint32(40, n * 2, true);
  silentClip = URL.createObjectURL(new Blob([b], { type: "audio/wav" }));
  return silentClip;
}

// ---- &drive=send: the page hands in by itself, so the moment and the saved result need no click ----------------------
if (param("drive") === "send" && typeof window !== "undefined") {
  const started = Date.now();
  let picked = false;
  const timer = window.setInterval(() => {
    if (Date.now() - started > 20_000) {
      window.clearInterval(timer);
      console.error(`[preview:${SCREEN}] &drive=send found nothing to send`);
      return;
    }
    if (!picked) {
      const video = document.querySelector<HTMLInputElement>('input[type="file"][accept="video/*"]');
      const written = document.querySelector<HTMLInputElement>('input[type="file"][id^="submission-file-"]');
      const input = video ?? written;
      if (!input || input.disabled) return;
      // made-up bytes: a "video" no player can read (the recorder then reads its length as 0) or a one-line PDF
      const file = video
        ? new File([new Uint8Array(4096)], "my-video.webm", { type: "video/webm" })
        : new File(["%PDF-1.4 made-up answer"], "my-answer.pdf", { type: "application/pdf" });
      const list = new DataTransfer();
      list.items.add(file);
      input.files = list.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      picked = true;
      return;
    }
    const send = Array.from(document.querySelectorAll<HTMLButtonElement>("button")).find(
      (b) => !b.disabled && /Send this one|Send to my teacher|Send again/.test(b.textContent ?? ""),
    );
    if (send) {
      send.click();
      window.clearInterval(timer);
    }
  }, 200);
}

// ---- the class catalogue ---------------------------------------------------------------------------------------
const REQ = param("req");
function catalogue(): DbPart {
  return {
    tables: {
      classes: [
        { id: "cls-cat-1", name: "Movers Sparks (Tue/Thu)", is_active: true, description: "Speaking and reading for ages 8-10.", age_range: "8-10", default_teacher_id: "teacher-cat-1", schedule_template: { weeklySlots: [{ dayOfWeek: 2, startTime: "17:30", endTime: "19:00" }, { dayOfWeek: 4, startTime: "17:30", endTime: "19:00" }] }, max_students: 12, session_rate_vnd: 300_000, curriculum: "Oxford Discover 2nd edition, Level 2", visibility_settings: null, default_session_length_minutes: 90, created_at: "2025-08-15T08:00:00Z" },
        { id: "cls-cat-2", name: "Flyers Comets", is_active: true, description: "Exam practice for Cambridge A2 Flyers.", age_range: "10-12", default_teacher_id: "teacher-cat-2", schedule_template: { weeklySlots: [{ dayOfWeek: 6, startTime: "09:00", endTime: "10:30" }] }, max_students: 12, session_rate_vnd: 300_000, curriculum: "Oxford Discover 2nd edition, Level 3", visibility_settings: null, default_session_length_minutes: 90, created_at: "2025-08-15T08:00:00Z" },
      ],
      teachers: [
        { id: "teacher-cat-1", full_name: "Cô Trần Thu Hà", avatar_url: null, bio: "Loves stories and songs.", is_active: true, user_id: null },
        { id: "teacher-cat-2", full_name: "Thầy Phạm Văn Sơn", avatar_url: null, bio: null, is_active: true, user_id: null },
      ],
      enrollment_requests: REQ === "pending"
        ? [{ id: "req-c4-1", student_id: STUDENT_ID, class_id: "cls-cat-1", status: "pending", message: null, created_at: new Date(Date.now() - 26 * HOURS).toISOString() }]
        : [],
      enrollments: [{ id: "enr-1", student_id: STUDENT_ID, class_id: CLS.id, start_date: day(-300), end_date: day(-30), classes: { ...CLS, economy_mode: false, points_to_cash_rate: 0 } }],
    },
    ...(REQ === "failed" ? { fail: ["enrollment_requests"] } : REQ === "loading" ? { pause: ["enrollment_requests"] } : {}),
  };
}

// ---- the schedule after this month's last lesson -----------------------------------------------------------------
function scheduleLater(): DbPart {
  const pad = (k: number) => String(k).padStart(2, "0");
  const now = new Date();
  const monthEnd = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate())}`;
  const sessions: any[] = [];
  const lesson = (d: number, held: boolean) => {
    const date = day(d);
    sessions.push({
      id: `ses-c4-${d}`, class_id: CLS.id, date, start_time: "17:30:00", end_time: "19:00:00", status: held ? "Held" : "Scheduled",
      class: { name: CLS.name }, classes: { name: CLS.name }, teacher: { full_name: "Cô Trần Thu Hà", avatar_url: null },
    });
  };
  for (let d = -24; d <= 20; d++) {
    const date = day(d);
    const dow = new Date(`${date}T12:00:00`).getDay();
    if (dow !== 1 && dow !== 3) continue;
    if (d < 0) lesson(d, true);
    // none from today to the month's end; the next ones only after it (and none at all with &next=none)
    else if (date > monthEnd && param("next") !== "none") lesson(d, false);
  }
  const held = sessions.filter((s) => s.status === "Held");
  return {
    tables: {
      enrollments: [{ id: "enr-1", student_id: STUDENT_ID, class_id: CLS.id, start_date: day(-120), end_date: null, classes: { ...CLS, economy_mode: false, points_to_cash_rate: 0 } }],
      sessions,
      attendance: held.map((s, i) => ({ id: `att-c4-${i}`, session_id: s.id, student_id: STUDENT_ID, status: "Present", sessions: { date: s.date, status: s.status } })),
      point_transactions: [],
      homeworks: [],
      homework_submissions: [],
    },
  };
}

export const C4_STU_SCREENS: Record<string, ScreenDef> = {
  "c4stu-video": { role: "student", path: "/student/assignments", name: CHILD, query: { homework: "hw-video" }, build: videoHomework },
  "c4stu-record": { role: "student", path: "/student/record", name: CHILD, build: videoHomework },
  "c4stu-catalog": { role: "student", path: "/student/dashboard", name: CHILD, build: catalogue },
  "c4stu-schedule-later": { role: "student", path: "/student/dashboard", name: CHILD, query: { tab: "schedule" }, build: scheduleLater },
};

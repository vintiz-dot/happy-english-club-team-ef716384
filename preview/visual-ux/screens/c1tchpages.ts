// C1 TCH-PAGES (30 Nov 2026): the teacher's grading filters in the address, a child's video by id, and pages
// opened for a class or a lesson. Built on the teacher world of screens/teacher.ts (its own screens' fixtures,
// reused by import), with the rows these screens need on top. Every name and id is made up.
//
//   c1-grading           /teacher/assignments?tab=grade   24 pieces waiting in two classes, Vietnamese names, one
//                        attachment; try &class=cls-t1 &q=nguyen &sort=newest &page=2 &view=graded, and
//                        &submission=sub-c1-5 (opens the panel) or &submission=sub-gone (said, not opened)
//                        (C2 TCH: a typed search is never written to the address; &q= is read once on arrival,
//                        as an old link would carry it, and then removed. At 390 px Show class and Order fold
//                        behind one "Filters" button.)
//   c1-grading-twins     /teacher/assignments?tab=grade   two children both named Nguyễn Minh Anh in Movers Sparks;
//                        the video homework of the second one is waiting: Review the video marks only her video
//   c1-grading-fail      /teacher/assignments?tab=grade   the teachers read fails: one failure, one Try again
//   c1-assign-link       /teacher/assignments?tab=grade&session=ses-lr-1   a lesson link (Flyers Comets, yesterday)
//                        try &session=ses-missing (not found), &class=cls-elsewhere (not yours), &tab=create
//   c1-board-link        /teacher/leaderboards?session=ses-t-now   the lesson running now: Live on Movers Sparks
//                        try ?class=cls-t2 (Standard on Flyers Comets) or ?session=ses-lr-1 (yesterday's lesson)
//   c1-smart-link        /teacher/smart-upload?session=ses-lr-1    step 1 starts on Flyers Comets and says why
//   c1-vocab-link        /teacher/vocabulary-audit?class=cls-t2
//   c1-journal-link      /teacher/journal?class=cls-t2               opens Class journals on Flyers Comets
import { iso, param } from "../helpers";
import { LESSON_ID, TEACHER_SCREENS } from "./teacher";
import type { DbPart, ScreenDef } from "./types";

const TEACHER = "Cô Trần Thu Hà";
const C1 = { id: "cls-t1", name: "Movers Sparks (Tue/Thu)" };
const C2 = { id: "cls-t2", name: "Flyers Comets" };

/** The teacher world as teacher-assignments builds it (classes, lessons, the two homeworks), nothing waiting. */
function world(): DbPart {
  return TEACHER_SCREENS["teacher-assignments"].build();
}

function merged(extra: DbPart): DbPart {
  const w = world();
  return {
    ...w,
    ...extra,
    tables: { ...(w.tables ?? {}), ...(extra.tables ?? {}) },
    rpcs: { ...(w.rpcs ?? {}), ...(extra.rpcs ?? {}) },
    functions: { ...(w.functions ?? {}), ...(extra.functions ?? {}) },
  };
}

type Hw = { id: string; title: string; class_id: string; submission_type: string | null; classes: { name: string } };
const HW_READ: Hw = { id: "hw-t-1", title: "Unit 6 reading log", class_id: C1.id, submission_type: null, classes: { name: C1.name } };
const HW_POSTER: Hw = { id: "hw-t-2", title: "Sea animals poster", class_id: C2.id, submission_type: null, classes: { name: C2.name } };
const HW_VIDEO: Hw = { id: "hw-c1-v", title: "My weekend (video)", class_id: C1.id, submission_type: "video", classes: { name: C1.name } };

function sub(id: string, hw: Hw, studentId: string, name: string, daysAgo: number, hour: number, extra: Record<string, unknown> = {}) {
  return {
    id, homework_id: hw.id, student_id: studentId, status: "submitted", submitted_at: iso(-daysAgo, hour), grade: null, graded_at: null,
    teacher_feedback: null, submission_text: "I wrote five sentences about the story.", storage_key: null, file_name: null, file_size: null,
    assignment_instructions: null, celebration_seen_at: null, created_at: iso(-daysAgo, hour), updated_at: iso(-daysAgo, hour),
    students: { full_name: name }, homeworks: { ...hw }, ...extra,
  };
}

// ---- c1-grading: enough work waiting for search, order and two pages ------------------------------------------
const NAMES1: Array<[string, string]> = [
  ["kid-an", "Nguyễn Minh Anh"], ["kid-binh", "Trần Gia Bình"], ["kid-chi", "Lê Bảo Chi"], ["kid-dung", "Phạm Hoàng Dũng"],
  ["kid-giang", "Vũ Hương Giang"], ["kid-hai", "Đỗ Quang Hải"], ["kid-nguyen", "Nguyễn Hoàng Phương Thảo Nguyên"], ["kid-linh", "Hoàng Thuỳ Linh"],
];
const NAMES2: Array<[string, string]> = [
  ["kid-c2-1", "Nguyễn Đức Mạnh"], ["kid-c2-2", "Bùi Ngọc Khánh"], ["kid-c2-3", "Đặng Thu Trang"], ["kid-c2-4", "Phan Gia Huy"],
];

function gradingRows() {
  const rows: any[] = [];
  let n = 0;
  // 16 in Movers Sparks (two homeworks' worth), 8 in Flyers Comets; days ago from 30 down to 1
  for (let i = 0; i < 16; i++) {
    const [sid, name] = NAMES1[i % NAMES1.length];
    rows.push(sub(`sub-c1-${n++}`, HW_READ, sid, name, 30 - i, 17, i === 3 ? { storage_key: "submissions/hw-t-1/log.jpg", file_name: "log.jpg", submission_text: null } : {}));
  }
  for (let i = 0; i < 8; i++) {
    const [sid, name] = NAMES2[i % NAMES2.length];
    rows.push(sub(`sub-c1-${n++}`, HW_POSTER, sid, name, 14 - i, 9));
  }
  // graded ones, for &view=graded
  rows.push(sub("sub-c1-g1", HW_READ, "kid-giang", "Vũ Hương Giang", 9, 17, { status: "graded", grade: "A", graded_at: iso(-8), teacher_feedback: "Lovely ending." }));
  rows.push(sub("sub-c1-g2", HW_POSTER, "kid-c2-2", "Bùi Ngọc Khánh", 6, 9, { status: "graded", grade: "B+", graded_at: iso(-5) }));
  return rows;
}

// ---- c1-grading-twins: two children with one full name ------------------------------------------------------
function twinsPart(): DbPart {
  const w = world();
  const twinA = "kid-an";       // Nguyễn Minh Anh, the one already in the world
  const twinB = "kid-an-twin";  // another child with the same full name, same class
  const studentRow = (id: string, full_name: string) => ({ id, full_name, avatar_url: null, is_active: true, linked_user_id: null, family_id: null, date_of_birth: "2016-09-12" });
  const enrollments = [
    ...((w.tables?.enrollments as any[]) ?? []),
    { id: "enr-twin", student_id: twinB, class_id: C1.id, start_date: "2026-09-01", end_date: null, students: studentRow(twinB, "Nguyễn Minh Anh"), classes: { id: C1.id, name: C1.name } },
  ];
  const students = [...((w.tables?.students as any[]) ?? []), studentRow(twinB, "Nguyễn Minh Anh")];
  const homeworks = [
    ...((w.tables?.homeworks as any[]) ?? []),
    { id: HW_VIDEO.id, class_id: C1.id, title: HW_VIDEO.title, body: "Tell us about your weekend in one minute.", due_date: iso(2).slice(0, 10), created_at: iso(-5), created_by: null, student_ids: null, submission_type: "video", video_max_seconds: 60, classes: { name: C1.name }, homework_files: [] },
  ];
  const video = (id: string, studentId: string, daysAgo: number, hour: number, score: number) => ({
    id, homework_id: HW_VIDEO.id, class_id: C1.id, student_id: studentId, status: "ready_for_review", processing_stage: null, attempt: 1,
    submitted_at: iso(-daysAgo, hour), updated_at: iso(-daysAgo, hour), video_path: `incoming/${id}.mp4`, frame_paths: [], duration_seconds: 52,
    students: { full_name: "Nguyễn Minh Anh" }, homeworks: { title: HW_VIDEO.title },
    video_analyses: [{ overall_score: score, teacher_attention: null }],
  });
  return merged({
    tables: {
      enrollments,
      students,
      homeworks,
      homework_submissions: [
        // twin A's video was reviewed already; twin B's waits. The waiting row names twin B by id.
        sub("sub-twin-b", HW_VIDEO, twinB, "Nguyễn Minh Anh", 1, 18, { submission_text: null }),
        sub("sub-c1-text", HW_READ, "kid-binh", "Trần Gia Bình", 3, 17),
      ],
      video_submissions: [video("vs-twin-a", twinA, 2, 8, 81), video("vs-twin-b", twinB, 1, 18, 64)],
      video_analyses: [],
    },
  });
}

const SCREEN = (path: string, build: () => DbPart, query: Record<string, string>): ScreenDef => ({ role: "teacher", path, name: TEACHER, query, build });

export const C1_TCH_PAGES_SCREENS: Record<string, ScreenDef> = {
  "c1-grading": SCREEN("/teacher/assignments", () => merged({ tables: { homework_submissions: gradingRows() } }), { tab: "grade" }),
  "c1-grading-twins": SCREEN("/teacher/assignments", twinsPart, { tab: "grade" }),
  // The `teachers` read fails for every caller (the class picker and the grading list both start from it).
  "c1-grading-fail": SCREEN("/teacher/assignments", () => ({ ...merged({ tables: { homework_submissions: gradingRows() } }), fail: ["teachers"] }), { tab: "grade" }),
  "c1-assign-link": SCREEN("/teacher/assignments", () => merged({ tables: { homework_submissions: gradingRows() } }), { tab: "grade", session: LESSON_ID }),
  "c1-board-link": SCREEN("/teacher/leaderboards", () => world(), param("class") ? {} : { session: "ses-t-now" }),
  "c1-smart-link": SCREEN("/teacher/smart-upload", () => merged({ tables: { student_work: [] } }), { session: LESSON_ID }),
  "c1-vocab-link": SCREEN("/teacher/vocabulary-audit", () => merged({ tables: { vocab_activity_log: [], student_vocabulary_entries: [] } }), { class: C2.id }),
  "c1-journal-link": SCREEN("/teacher/journal", () => merged({ tables: { journals: [], journal_members: [] } }), { class: C2.id }),
};

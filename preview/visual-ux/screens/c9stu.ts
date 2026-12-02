// C9 STU (2 Dec 2026, R12-STUDENT): the states this round changed and the ones R12 could not judge, each at first paint
// from its ?screen= alone (the page presses what a child would within the first seconds, like C5's drivers). Made-up
// data only; nothing in the app is changed for them. The URLs, sizes and what each shows: docs/project-aurelia/status/
// C9-STU.md.
//
// Imported by c8stu.ts as its FIRST import (c8stu is imported first by c7stu, which is first in screens/index.ts), so
// its flags are written before c4stu, c5stu, c6stu, c8stu and fixtures.ts read theirs. A flag in the link wins.
//
//   id                              what it shows
//   c9stu-grade-long-dark           the young grade moment with the 400-character comment, folded (Z1), in the dark tokens
//   c9stu-grade-long-teen-dark      the teen's Seal moment with the same comment, dark
//   c9stu-grade-long-early-open     the early band, "Read all" pressed: the comment's box at the top of the words (Z1)
//   c9stu-grade-long-early-200      the early band at 200 % text: See it at the end of the words, Close alone (Z8)
//                                   (c8stu-grade-long-early is the one with a second marked homework)
//   c9stu-grade-early               the early band with a SHORT comment (not folded): Pip beside the medallion once
//                                   the words would scroll (812 px), large where they fit
//   c9stu-level-up-young / -early / -teen / -young-dark
//                                   the level moment on the home (the device last saw level 3; the points say 4)
//   c9stu-list-young[-dark]         the young list cards, each state: to do, due today, due tomorrow, handed in, graded
//   c9stu-sheet-young[-dark]        the young sheet on "Spelling list 12": "Due tomorrow / Hạn ngày mai" in the header
//   c9stu-sheet-graded-young        the young sheet on a marked homework: "Graded / Đã chấm" in the header (seen)
//   c9stu-home-young-dark           the young home, dark
//   c9stu-catalog-young[-dark]      the class catalogue (a child whose classes ended), young; c9stu-catalog-teen
//   c9stu-readback-fail-young       the young written hand-in whose list read then fails: the header says "Handed in /
//                                   Đã nộp" over the body's "Handed in" (Z2)
//   c9stu-file-fail[-young]         a teacher's attached file pressed, its read fails: the line under the row with Try
//                                   again (Z6)
//   c9stu-file-opening-young        the same file while it is read: "Opening… / Đang mở…" on the row (Z6)
//   c9stu-own-file-fail[-young]     the child's own handed-in file pressed, its read fails: the line under it, no toast (Z7)
//   c9stu-record-camera-fail-young  the Record page after "Open camera" failed on the device: "Choose a video" first,
//                                   "Try the camera again" second (Z5 on the Record page)
//
// Flags (any screen): &drive=opencamera (presses "Open camera"), &drive=file (presses the sheet's first teacher file),
// &drive=ownfile (presses the child's own file), &file=fail | wait (a homework file's read fails, or never answers).
//
// C10 STU: c10stu.ts (R13-STUDENT's captures) is imported FIRST here, so its flags (&show=, which brings each state
// into view and sets <html data-preview-ready>) are written before anything reads them; its ids are listed with these.
import { C10_STU_SCREENS } from "./c10stu";
import { STUDENT_ID } from "../fixtures";
import { files } from "../fakeFiles";
import { day, params } from "../helpers";
import { SCREENS } from "./index";
import type { DbPart, ScreenDef } from "./types";

const CHILD = "Nguyễn Hoàng Phương Quỳnh Trâm Anh";
const SCREEN = params.get("screen") ?? "";
const HOURS = 3_600_000;

/** The flags each id brings (the link's own value wins). */
const PRESETS: Record<string, Record<string, string>> = {
  "c9stu-grade-long-dark": { born: "2018", theme: "dark" },
  "c9stu-grade-long-teen-dark": { born: "2009", theme: "dark" },
  "c9stu-grade-long-early-open": { born: "2020", drive: "readall" },
  "c9stu-grade-long-early-200": { born: "2020", text: "200" },
  "c9stu-grade-early": { born: "2020", hw: "grade-new" },
  "c9stu-level-up-young": { born: "2018", level: "up" },
  "c9stu-level-up-early": { born: "2020", level: "up" },
  "c9stu-level-up-teen": { born: "2009", level: "up" },
  "c9stu-level-up-young-dark": { born: "2018", level: "up", theme: "dark" },
  "c9stu-list-young": { born: "2018" },
  "c9stu-list-young-dark": { born: "2018", theme: "dark" },
  "c9stu-sheet-young": { born: "2018" },
  "c9stu-sheet-young-dark": { born: "2018", theme: "dark" },
  "c9stu-sheet-graded-young": { born: "2018" },
  "c9stu-home-young-dark": { born: "2018", theme: "dark" },
  "c9stu-catalog-young": { born: "2018" },
  "c9stu-catalog-young-dark": { born: "2018", theme: "dark" },
  "c9stu-catalog-teen": { born: "2009" },
  "c9stu-readback-fail-young": { born: "2018", drive: "send", readback: "fail" },
  "c9stu-file-fail": { born: "2009", drive: "file", file: "fail" },
  "c9stu-file-fail-young": { born: "2018", drive: "file", file: "fail" },
  "c9stu-file-opening-young": { born: "2018", drive: "file", file: "wait" },
  "c9stu-own-file-fail": { born: "2009", drive: "ownfile", file: "fail" },
  "c9stu-own-file-fail-young": { born: "2018", drive: "ownfile", file: "fail" },
  "c9stu-record-camera-fail-young": { born: "2018", camera: "fail", drive: "opencamera" },
};

const preset = PRESETS[SCREEN];
if (preset) {
  for (const [k, v] of Object.entries(preset)) if (!params.has(k)) params.set(k, v);
}

// ---- &file=fail | wait: a homework file's read (the store's download) fails, or is never answered ---------------------
// The file store is the preview's fakeFiles (the app's @/lib/files in the preview); only the homework bucket changes.
const FILE = params.get("file");
if (FILE === "fail" || FILE === "wait") {
  const download = files.download.bind(files);
  files.download = async (bucket: string, path: string) => {
    if (bucket !== "homework") return download(bucket, path);
    if (FILE === "wait") return new Promise<Blob>(() => undefined);
    await new Promise((r) => setTimeout(r, 250));
    throw new Error(`Could not open the file (preview: &file=fail, ${path})`);
  };
}

/** Presses what `find` returns, once it is drawn, every 300 ms for up to 20 s. */
function drive(label: string, find: () => HTMLElement | null) {
  const started = Date.now();
  const timer = window.setInterval(() => {
    const target = find();
    if (target) {
      window.clearInterval(timer);
      target.click();
    } else if (Date.now() - started > 20_000) {
      window.clearInterval(timer);
      console.error(`[preview:${SCREEN}] &drive=${label} found nothing to press`);
    }
  }, 300);
}
const buttonWith = (scope: string, text: RegExp): HTMLElement | null =>
  Array.from(document.querySelectorAll<HTMLButtonElement>(`${scope} button`)).find(
    (b) => !b.disabled && text.test((b.textContent ?? "").trim()),
  ) ?? null;

const DRIVE = params.get("drive");
if (typeof window !== "undefined" && DRIVE === "opencamera") {
  drive("opencamera", () => buttonWith("main", /^Open camera/) ?? buttonWith("body", /^Open camera/));
}
if (typeof window !== "undefined" && DRIVE === "file") {
  drive("file", () => buttonWith('[role="dialog"]', /Unit 6 picture worksheet/));
}
if (typeof window !== "undefined" && DRIVE === "ownfile") {
  drive("ownfile", () => buttonWith('[role="dialog"]', /my-family-poster\.pdf/));
}

// ---- fixtures -------------------------------------------------------------------------------------------------------
/** Another screen's fixture, read when the page first asks (SCREENS is complete by then). */
const from = (id: string, extra?: () => void) => (): DbPart => {
  extra?.();
  const def = SCREENS[id];
  if (!def) {
    console.error(`[preview:${SCREEN}] c9stu: no screen "${id}" to build on`);
    return {};
  }
  return def.build();
};

/** This device has already celebrated these marked homeworks (so a sheet or a list shows without the moment). */
function markSeen(...submissionIds: string[]) {
  try {
    const key = `celebration_seen_${STUDENT_ID}`;
    const seen: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    const list = Array.isArray(seen) ? seen.filter((x): x is string => typeof x === "string") : [];
    localStorage.setItem(key, JSON.stringify([...list, ...submissionIds.filter((id) => !list.includes(id))]));
  } catch {
    /* storage blocked: a sheet holds the moment back anyway while it is open */
  }
}

const CLS = { id: "cls-1", name: "Starters Stars (Mon/Wed)" };
const hw = (id: string, title: string, due: string | null, extra: Record<string, unknown> = {}) => ({
  id, title, due_date: due, body: "<p>Do the pages in your book and be ready to read aloud.</p>", class_id: CLS.id,
  classes: { name: CLS.name }, homework_files: [], created_at: new Date(Date.now() - 6 * 24 * HOURS).toISOString(), ...extra,
});
const BASE_PART: DbPart = {
  tables: { feedback_reactions: [], early_submission_rewards: [], homework_submissions: [], video_submissions: [] },
  rpcs: { get_video_homework_for_student: () => null, get_lesson_review_quiz: () => null },
};

/** The young list with one card in each state. The graded one was marked five days ago (no moment, seen anyway). */
function listYoung(): DbPart {
  markSeen("sub-c9-graded");
  return {
    ...BASE_PART,
    homeworkRpc: {
      homeworks: [
        hw("hw-c9-today", "Spelling list 13", day(0)),
        hw("hw-soon", "Spelling list 12", day(1)),
        hw("hw-c9-todo", "Poster: healthy food", day(6)),
        hw("hw-c9-handed", "Unit 5 reading log", day(-1)),
        hw("hw-c9-graded", "Colours poster", day(-6)),
      ],
      submissions: [
        { id: "sub-c9-handed", homework_id: "hw-c9-handed", status: "submitted", submitted_at: new Date(Date.now() - 20 * HOURS).toISOString(), grade: null, submission_text: "<p>I read pages 40 to 43.</p>" },
        {
          id: "sub-c9-graded", homework_id: "hw-c9-graded", status: "graded", submitted_at: new Date(Date.now() - 7 * 24 * HOURS).toISOString(),
          graded_at: new Date(Date.now() - 5 * 24 * HOURS).toISOString(), grade: "A", teacher_feedback: "Lovely colours.", submission_text: "<p>Red is my bag.</p>",
        },
      ],
    },
  };
}

/** A homework with a teacher's attached file (its read fails or waits with &file=), and one the child handed in with a file. */
function withFiles(): DbPart {
  return {
    ...BASE_PART,
    homeworkRpc: {
      homeworks: [
        hw("hw-c9-file", "Unit 6: my family", day(2), {
          homework_files: [{ id: "hwf-c9-1", file_name: "Unit 6 picture worksheet.pdf", storage_key: "homeworks/hw-c9-file/unit-6-picture-worksheet.pdf", size_bytes: 482_000 }],
        }),
        hw("hw-c9-own", "Poster: my family", day(3)),
      ],
      submissions: [{
        id: "sub-c9-own", homework_id: "hw-c9-own", status: "submitted", submitted_at: new Date(Date.now() - 3 * HOURS).toISOString(), grade: null,
        submission_text: "<p>This is my family poster.</p>", file_name: "my-family-poster.pdf",
        storage_key: `submissions/hw-c9-own/${STUDENT_ID}/my-family-poster.pdf`, file_size: 210_000,
      }],
    },
  };
}

const page = (path: string, build: () => DbPart, query?: Record<string, string>): ScreenDef => ({
  role: "student", path, name: CHILD, ...(query ? { query } : {}), build,
});
const gradeLong = page("/student/assignments", from("c8stu-grade-long"));
const homeworkList = page("/student/assignments", () => ({}));
const home = page("/student/dashboard", () => ({}));
const catalog = page("/student/dashboard", from("c4stu-catalog"));
const graded = page("/student/assignments", from("c5stu-thanks", () => markSeen("sub-c5-graded")), { homework: "hw-c5-graded" });

export const C9_STU_SCREENS: Record<string, ScreenDef> = {
  "c9stu-grade-long-dark": gradeLong,
  "c9stu-grade-long-teen-dark": gradeLong,
  // (one marked homework: c8stu adds the second for its own early id only)
  "c9stu-grade-long-early-open": gradeLong,
  "c9stu-grade-long-early-200": gradeLong,
  "c9stu-grade-early": homeworkList,
  "c9stu-level-up-young": home,
  "c9stu-level-up-early": home,
  "c9stu-level-up-teen": home,
  "c9stu-level-up-young-dark": home,
  "c9stu-list-young": page("/student/assignments", listYoung),
  "c9stu-list-young-dark": page("/student/assignments", listYoung),
  "c9stu-sheet-young": page("/student/assignments", listYoung, { homework: "hw-soon" }),
  "c9stu-sheet-young-dark": page("/student/assignments", listYoung, { homework: "hw-soon" }),
  "c9stu-sheet-graded-young": graded,
  "c9stu-home-young-dark": home,
  "c9stu-catalog-young": catalog,
  "c9stu-catalog-young-dark": catalog,
  "c9stu-catalog-teen": catalog,
  "c9stu-readback-fail-young": page("/student/assignments", from("c4stu-video"), { homework: "hw-soon" }),
  "c9stu-file-fail": page("/student/assignments", withFiles, { homework: "hw-c9-file" }),
  "c9stu-file-fail-young": page("/student/assignments", withFiles, { homework: "hw-c9-file" }),
  "c9stu-file-opening-young": page("/student/assignments", withFiles, { homework: "hw-c9-file" }),
  "c9stu-own-file-fail": page("/student/assignments", withFiles, { homework: "hw-c9-own" }),
  "c9stu-own-file-fail-young": page("/student/assignments", withFiles, { homework: "hw-c9-own" }),
  "c9stu-record-camera-fail-young": page("/student/record", from("c4stu-record")),
  ...C10_STU_SCREENS,
};

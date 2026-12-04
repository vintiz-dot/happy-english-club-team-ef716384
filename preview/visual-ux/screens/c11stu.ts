// C11 STU (4 Dec 2026, R14-STUDENT): the states this round changed and the ones R14 could not judge, each brought to its
// state and SAID ready (c10stu's &show= driver: <html data-preview-plan>, then data-preview-ready or data-preview-error).
// Made-up data only; nothing in the app is changed for them. The shot lines: docs/project-aurelia/status/C11-STU.md.
//
// Imported by c10stu.ts as its FIRST import (c10stu is first in c9stu, c9stu in c8stu, c8stu in c7stu, c7stu in
// screens/index.ts), so these flags are written before c10stu reads `show` and before c9stu ... fixtures.ts read theirs.
// screens/index.ts needs no new line: the ids are spread into C10_STU_SCREENS. A flag in the link wins.
//
//   id                              built on                        shows
//   c11stu-list-young-top           c9stu-list-young                the young list from its top: the title, the ONE
//                                                                     sentence (R14 could not see it: the list capture
//                                                                     scrolls to a card) and the tabs, whose counts sit
//                                                                     after "To do" / "Done" (B7)
//   c11stu-sheet-young-200          c9stu-sheet-young, 200 % text   a written-answer sheet at 200 % text, scrolled to its
//                                                                     end: "Back to my homework" the last thing on the
//                                                                     page, the foot holding "Write my answer" alone (B3)
//   c11stu-video-sheet-young-200    c10stu-no-recorder-box-young    the video sheet R14 measured (B3), at 200 % text,
//                                                                     scrolled to the end of the page as above
//   c11stu-lessons-fail-young       base student fixture            My lessons whose read failed: "Try again / Thử lại"
//                                                                     under the words (PageError)
//   c11stu-lesson-fail-young        base student fixture            a lesson whose read failed, the same
//   c11stu-record-fail-young        c4stu-record                    the Record page whose read failed, the same
//
// R14's captures it could not judge, now with a ready mark: c7stu-camera-fail-young (&show=camerafail: the line under
// the camera box in the middle, the foot's "Choose a video" and "Try the camera again" under it).
import { params } from "../helpers";
import { SCREENS } from "./index";
import type { DbPart, ScreenDef } from "./types";

const CHILD = "Nguyễn Hoàng Phương Quỳnh Trâm Anh";

/** The flags each id brings (the link's own value wins). */
export const C11_STU_PRESETS: Record<string, Record<string, string>> = {
  "c11stu-list-young-top": { born: "2018", show: "pagehead" },
  "c11stu-sheet-young-200": { born: "2018", text: "200", show: "wayback" },
  "c11stu-video-sheet-young-200": { born: "2018", record: "no", text: "200", show: "wayback" },
  "c11stu-lessons-fail-young": { born: "2018", show: "pageerror" },
  "c11stu-lesson-fail-young": { born: "2018", show: "pageerror" },
  "c11stu-record-fail-young": { born: "2018", record: "no", show: "pageerror" },
  // R14 could not judge it (the line and the foot's two buttons): now said ready once the line is drawn
  "c7stu-camera-fail-young": { show: "camerafail" },
};

const SCREEN = params.get("screen") ?? "";
const preset = C11_STU_PRESETS[SCREEN];
if (preset) {
  for (const [k, v] of Object.entries(preset)) if (!params.has(k)) params.set(k, v);
}

/** Another screen's fixture, read when the page first asks (SCREENS is complete by then). */
const from = (id: string, extra: DbPart = {}) => (): DbPart => {
  const def = SCREENS[id];
  if (!def) {
    console.error(`[preview:${SCREEN}] c11stu: no screen "${id}" to build on`);
    return extra;
  }
  const base = def.build();
  return { ...base, ...extra, fail: [...(base.fail ?? []), ...(extra.fail ?? [])] };
};
const page = (path: string, build: () => DbPart, query?: Record<string, string>): ScreenDef => ({
  role: "student", path, name: CHILD, ...(query ? { query } : {}), build,
});
/** The base student fixture (the child, the class) with one read that always fails. */
const failing = (table: string) => (): DbPart => ({ tables: { lesson_overviews: [] }, fail: [table] });

export const C11_STU_SCREENS: Record<string, ScreenDef> = {
  "c11stu-list-young-top": page("/student/assignments", from("c9stu-list-young")),
  "c11stu-sheet-young-200": page("/student/assignments", from("c9stu-list-young"), { homework: "hw-soon" }),
  "c11stu-video-sheet-young-200": page("/student/assignments", from("c4stu-video"), { homework: "hw-video" }),
  "c11stu-lessons-fail-young": page("/student/lessons", failing("lesson_overviews")),
  "c11stu-lesson-fail-young": page("/student/lessons/les-1", failing("lesson_overviews")),
  "c11stu-record-fail-young": page("/student/record", from("c4stu-record", { fail: ["rpc:get_student_homeworks"] })),
};

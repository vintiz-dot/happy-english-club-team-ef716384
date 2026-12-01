// C7 STU (2 Dec 2026, R10-STUDENT section 7): every state the student round built, at first paint from its ?screen=
// alone. R10's capture used URLs that left out a flag (the camera never pressed, a read-back that worked, the grade
// moment shot instead of the thank-you), so five of twelve pictures showed the resting sheet. Each id below names one
// state and brings every flag it needs; nothing has to be added to the URL and nothing is pressed by hand. The pages
// press what a child would (C5 STU's &drive=..., by themselves, within the first seconds), so a capture with a
// virtual-time budget (the lead's 30 s) shows the state. Made-up data only; nothing in the app is changed for them.
//
// How: this file is imported FIRST by screens/index.ts, so it runs before c4stu, c5stu and c6stu read their flags
// (they read them once, as they load). For its own ids it writes the flags into the preview's parameters (helpers.ts
// `params`) unless the link already gives them; fixtures.ts reads `born` and `hw` afterwards too. A flag given in the
// link wins (e.g. &born=2020 for the early band). The one flag read before this file can run (fakeFiles' &upload) is
// stood in for here directly.
//
//   id                              base                      what it shows
//   c7stu-camera-ask[-young]        c4stu-video               "Record my video" pressed, the browser still asking: the foot's
//                                                             primary "Opening the camera…", disabled; after 0.7 s the box
//                                                             "Your browser is asking to use the camera. Choose Allow."
//   c7stu-camera-blocked[-young]    c4stu-video               refused: "The camera is blocked. Allow ... in your browser"
//                                                             (young: "Ask a grown-up ...", with its Vietnamese)
//   c7stu-camera-fail[-young]       c4stu-video               no camera: "We couldn't open the camera on this device. ..."
//   c7stu-no-recorder[-young]       c4stu-video               no MediaRecorder: the primary "Choose a video", the box's upload
//                                                             mark and "This browser cannot record. ..." (R10 X3); young: the
//                                                             middle step "2. Choose"
//   c7stu-readback-fail             written hw-soon           handed in, then the list cannot be read: "Handed in" and the
//                                                             bare note "It is handed in, but it could not be shown yet."
//                                                             with Try again, inside the leaf box (R10 X5)
//   c7stu-readback-fail-video       c4stu-video               the same for a video
//   c7stu-thanks-fail[-young]       c5stu-thanks              "Say thank you" pressed and refused: the line under the button,
//                                                             which stays; the app's toaster mounted (no toast rises)
//   c7stu-handin-young              written hw-soon, 2018     the hand-in moment held up: Pip's card at the young scale
//   c7stu-grade-young / -teen       the homework list         the grade moment (R10 X1, X2): over the assistant's bubble, which
//                                                             has stepped out; the date on its own line, "Your teacher says"
//   c7stu-upload-fail               written hw-soon           a file only, its upload fails: "Your file did not upload." /
//                                                             "The file you chose is still here. ...", the chip neutral
//   c7stu-upload-fail-video         c4stu-video               every video upload fails: the calm failure, Try again at the foot
//   c7stu-catalog-join[-young]      c4stu-catalog             the catalogue's request dialog, focus on Cancel (R10 X6), the
//                                                             description's Vietnamese in the caption beneath
// Teen ids are born 2009 and -young ids 2018 unless the link says otherwise.
//
// C8 STU: c8stu.ts (R11-STUDENT's states: the grade moment with a long comment, 200 % text, the no-recorder box in
// view) is imported FIRST here, so its flags are written before anything reads them, as this file's are; its ids are
// listed with these (C7_STU_SCREENS), so screens/index.ts needs no new line.
import { C8_STU_SCREENS } from "./c8stu";
import { STUDENT_ID } from "../fixtures";
import { files } from "../fakeFiles";
import { params } from "../helpers";
import { SCREENS } from "./index";
import type { DbPart, ScreenDef } from "./types";

const CHILD = "Nguyễn Hoàng Phương Quỳnh Trâm Anh";
const SCREEN = params.get("screen") ?? "";

/** The flags each id brings (the link's own value wins). */
const PRESETS: Record<string, Record<string, string>> = {
  "c7stu-camera-ask": { born: "2009", camera: "ask", drive: "camera" },
  "c7stu-camera-ask-young": { born: "2018", camera: "ask", drive: "camera" },
  "c7stu-camera-blocked": { born: "2009", camera: "blocked", drive: "camera" },
  "c7stu-camera-blocked-young": { born: "2018", camera: "blocked", drive: "camera" },
  "c7stu-camera-fail": { born: "2009", camera: "fail", drive: "camera" },
  "c7stu-camera-fail-young": { born: "2018", camera: "fail", drive: "camera" },
  "c7stu-no-recorder": { born: "2009", record: "no" },
  "c7stu-no-recorder-young": { born: "2018", record: "no" },
  "c7stu-readback-fail": { born: "2009", drive: "send", readback: "fail" },
  "c7stu-readback-fail-video": { born: "2009", drive: "send", readback: "fail" },
  "c7stu-thanks-fail": { born: "2009", drive: "thanks", thanks: "fail", toast: "show" },
  "c7stu-thanks-fail-young": { born: "2018", drive: "thanks", thanks: "fail", toast: "show" },
  "c7stu-handin-young": { born: "2018", drive: "send", moment: "hold" },
  "c7stu-grade-young": { born: "2018", hw: "grade-new" },
  "c7stu-grade-teen": { born: "2009", hw: "grade-new" },
  "c7stu-upload-fail": { born: "2009", drive: "send", upload: "fail" },
  "c7stu-upload-fail-video": { born: "2009", drive: "send", vupload: "fail" },
  "c7stu-catalog-join": { born: "2009", drive: "join" },
  "c7stu-catalog-join-young": { born: "2018", drive: "join" },
};

const preset = PRESETS[SCREEN];
if (preset) {
  for (const [k, v] of Object.entries(preset)) if (!params.has(k)) params.set(k, v);
}

// ---- c7stu-upload-fail: every upload of the written hand-in throws ---------------------------------------------------
// fakeFiles reads &upload when it loads, which can be before this file; so the upload is stood in for here, the way
// the real files.upload fails (it throws). The send's other steps are untouched.
if (SCREEN === "c7stu-upload-fail") {
  files.upload = async (_bucket: string, path: string) => {
    throw new Error(`Upload failed (preview: ${SCREEN}, ${path})`);
  };
}

// ---- c7stu-thanks-fail*: the grade is already celebrated on this device, so nothing but the sheet is in the picture ----
function markGradeSeen(submissionId: string) {
  try {
    const key = `celebration_seen_${STUDENT_ID}`;
    const seen: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    const list = Array.isArray(seen) ? seen.filter((x): x is string => typeof x === "string") : [];
    if (!list.includes(submissionId)) localStorage.setItem(key, JSON.stringify([...list, submissionId]));
  } catch {
    /* storage blocked: the sheet holds the moment back anyway while it is open */
  }
}

/** Another screen's fixture, read when the page first asks (SCREENS is complete by then). */
const from = (id: string, extra?: () => void) => (): DbPart => {
  extra?.();
  const def = SCREENS[id];
  if (!def) {
    console.error(`[preview:${SCREEN}] c7stu: no screen "${id}" to build on`);
    return {};
  }
  return def.build();
};

/** The homework page; `homework` opens that one's sheet (none: the list). Built on c4stu-video's fixture. */
const homeworkPage = (homework?: string): ScreenDef => ({
  role: "student",
  path: "/student/assignments",
  name: CHILD,
  ...(homework ? { query: { homework } } : {}),
  build: from("c4stu-video"),
});
const thanksPage: ScreenDef = {
  role: "student",
  path: "/student/assignments",
  name: CHILD,
  query: { homework: "hw-c5-graded" },
  build: from("c5stu-thanks", () => markGradeSeen("sub-c5-graded")),
};
const catalogPage: ScreenDef = { role: "student", path: "/student/dashboard", name: CHILD, build: from("c4stu-catalog") };

export const C7_STU_SCREENS: Record<string, ScreenDef> = {
  "c7stu-camera-ask": homeworkPage("hw-video"),
  "c7stu-camera-ask-young": homeworkPage("hw-video"),
  "c7stu-camera-blocked": homeworkPage("hw-video"),
  "c7stu-camera-blocked-young": homeworkPage("hw-video"),
  "c7stu-camera-fail": homeworkPage("hw-video"),
  "c7stu-camera-fail-young": homeworkPage("hw-video"),
  "c7stu-no-recorder": homeworkPage("hw-video"),
  "c7stu-no-recorder-young": homeworkPage("hw-video"),
  "c7stu-readback-fail": homeworkPage("hw-soon"),
  "c7stu-readback-fail-video": homeworkPage("hw-video"),
  "c7stu-thanks-fail": thanksPage,
  "c7stu-thanks-fail-young": thanksPage,
  "c7stu-handin-young": homeworkPage("hw-soon"),
  "c7stu-grade-young": homeworkPage(),
  "c7stu-grade-teen": homeworkPage(),
  "c7stu-upload-fail": homeworkPage("hw-soon"),
  "c7stu-upload-fail-video": homeworkPage("hw-video"),
  "c7stu-catalog-join": catalogPage,
  "c7stu-catalog-join-young": catalogPage,
  ...C8_STU_SCREENS,
};

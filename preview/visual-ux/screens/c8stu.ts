// C8 STU (2 Dec 2026, R11-STUDENT): the states this round built or that R11 could not see, each at first paint from its
// URL alone (the page presses or scrolls what it needs within the first seconds, like C5's drivers). Made-up data
// only; nothing in the app is changed for them. The URLs and what each shows: docs/project-aurelia/status/C8-STU.md.
//
// Imported by c7stu.ts as its FIRST import, so this file runs before c4stu, c5stu and c6stu read their flags (they
// read them once, as they load; c7stu is itself first in screens/index.ts). For its own ids it writes the flags into
// the preview's parameters unless the link already gives them; a flag in the link wins (e.g. &born=2020).
//
//   id                            what it shows
//   c8stu-grade-long              the young grade moment (born 2018) with a 400-character teacher comment: the comment
//                                 folded to four lines with "Read all / Đọc hết", Close in the card's foot (R11 Y1)
//   c8stu-grade-long-open         the same with "Read all" pressed: the comment whole, the card's words scrolling under
//                                 a hairline, Close still in view
//   c8stu-grade-long-early        the early band (born 2020): Pip at 168 px (88 px on a screen 740 px tall or less),
//                                 the long comment and "1 more homework was marked."
//   c8stu-grade-long-teen         the teen's Seal moment with the long comment
//   c8stu-grade-long-200          the young moment at 200 % text (&text=200: the root font size, so every rem doubles)
//   c8stu-grade-long-teen-200     the teen moment at 200 % text
//
// Flags (any screen):
//   &text=<percent>     the page's root font size in percent (200 = WCAG's 200 % text); every hec size is in rem
//   &drive=readall      presses the grade moment's "Read all"
//   &drive=recorder     once a homework sheet holds the video recorder, scrolls the recorder (its step pills, the
//                       words to use and the camera box) to the top of the sheet. c7stu-no-recorder[-young] now imply
//                       it, so R10 X3's box and pills are in the picture (R11 section 7: both shots stopped above them)
//
// C9 STU: c9stu.ts (R12-STUDENT's states) is imported FIRST here, so its flags are written before anything reads them;
// its ids are listed with these (C8_STU_SCREENS), so screens/index.ts needs no new line.
import { C9_STU_SCREENS } from "./c9stu";
import { STUDENT_ID } from "../fixtures";
import { day, params } from "../helpers";
import type { DbPart, ScreenDef } from "./types";

const CHILD = "Nguyễn Hoàng Phương Quỳnh Trâm Anh";
const SCREEN = params.get("screen") ?? "";
const HOURS = 3_600_000;

/** The flags each id brings (the link's own value wins). */
const PRESETS: Record<string, Record<string, string>> = {
  "c8stu-grade-long": { born: "2018" },
  "c8stu-grade-long-open": { born: "2018", drive: "readall" },
  "c8stu-grade-long-early": { born: "2020" },
  "c8stu-grade-long-teen": { born: "2009" },
  "c8stu-grade-long-200": { born: "2018", text: "200" },
  "c8stu-grade-long-teen-200": { born: "2009", text: "200" },
  // R11 section 7: the no-recorder captures stopped above the camera box; the page now scrolls it into view
  "c7stu-no-recorder": { drive: "recorder" },
  "c7stu-no-recorder-young": { drive: "recorder" },
};

const preset = PRESETS[SCREEN];
if (preset) {
  for (const [k, v] of Object.entries(preset)) if (!params.has(k)) params.set(k, v);
}

// ---- &text=<percent>: the root font size (200 % text without a browser setting) ----------------------------------------
const TEXT = Number(params.get("text"));
if (typeof document !== "undefined" && Number.isFinite(TEXT) && TEXT >= 50 && TEXT <= 400) {
  document.documentElement.style.fontSize = `${TEXT}%`;
}

/** Presses or scrolls what `step` looks for every 300 ms, until it says it is done, for up to 20 s. */
function drive(label: string, step: () => boolean) {
  const started = Date.now();
  const timer = window.setInterval(() => {
    if (step()) {
      window.clearInterval(timer);
    } else if (Date.now() - started > 20_000) {
      window.clearInterval(timer);
      console.error(`[preview:${SCREEN}] &drive=${label} found nothing`);
    }
  }, 300);
}

// ---- &drive=readall: the grade moment's "Read all" ---------------------------------------------------------------------
if (typeof window !== "undefined" && params.get("drive") === "readall") {
  drive("readall", () => {
    const button = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-hec-moment-card] button")).find((b) =>
      /^Read all/.test((b.textContent ?? "").trim()),
    );
    if (!button) return false;
    button.click();
    return true;
  });
}

// ---- &drive=recorder: the recorder at the top of the sheet --------------------------------------------------------------
// Scrolled on six ticks in a row (about 2 s), so a late change above it (the file list, a font) does not leave it low.
if (typeof window !== "undefined" && params.get("drive") === "recorder") {
  let ticks = 0;
  drive("recorder", () => {
    const box = document.querySelector<HTMLElement>('[role="dialog"] [data-hec-camera-box]');
    const recorder = box?.parentElement;
    if (!recorder) return false;
    recorder.scrollIntoView({ block: "start", inline: "nearest" });
    ticks += 1;
    return ticks >= 6;
  });
}

// ---- the long comment ---------------------------------------------------------------------------------------------------
/** A teacher's approved comment as long as a video's feedback paragraph (made up; about 400 characters). */
const LONG_COMMENT =
  "You said your name, your age and what you like, and your voice was clear from the first word to the last. " +
  "I liked how you told us why you love football: you play it with your brother every Sunday. Next time, look at " +
  "the camera while you speak, and try to say one more sentence about your family. Keep practising the 'th' sound " +
  "in 'brother' and 'Thursday'. Well done for speaking without your notes.";

const GRADED = ["sub-c8-long", "sub-c8-second"];

/** The homework list behind the moment: two open, one (or, for the early band, two) marked in the last hours. */
function gradeLong(): DbPart {
  // the device has not celebrated these yet: cleared once per tab, so a reload in the same tab does not replay it
  try {
    if (!sessionStorage.getItem("hec-preview-c8stu-grade-armed")) {
      sessionStorage.setItem("hec-preview-c8stu-grade-armed", "1");
      const key = `celebration_seen_${STUDENT_ID}`;
      const seen: unknown = JSON.parse(localStorage.getItem(key) || "[]");
      localStorage.setItem(key, JSON.stringify((Array.isArray(seen) ? seen : []).filter((id) => !GRADED.includes(id))));
    }
  } catch {
    /* storage blocked: the moment shows as the device allows */
  }
  const cls = { id: "cls-1", name: "Starters Stars (Mon/Wed)" };
  const hw = (id: string, title: string, due: string, extra: Record<string, unknown> = {}) => ({
    id, title, due_date: due, body: "Do the pages in your book and be ready to read aloud.", class_id: cls.id,
    classes: { name: cls.name }, homework_files: [], ...extra,
  });
  const two = SCREEN === "c8stu-grade-long-early";
  return {
    tables: { feedback_reactions: [], early_submission_rewards: [], homework_submissions: [], video_submissions: [] },
    rpcs: {
      get_video_homework_for_student: () => null,
      get_lesson_review_quiz: () => null,
    },
    homeworkRpc: {
      homeworks: [
        hw("hw-c8-soon", "Spelling list 12", day(1)),
        hw("hw-c8-later", "Poster: healthy food", day(7)),
        hw("hw-c8-long", "Say hello to your class (video)", day(-1)),
        ...(two ? [hw("hw-c8-second", "Unit 5 reading log", day(-2))] : []),
      ],
      submissions: [
        {
          id: GRADED[0], homework_id: "hw-c8-long", status: "graded",
          submitted_at: new Date(Date.now() - 26 * HOURS).toISOString(), graded_at: new Date(Date.now() - 2 * HOURS).toISOString(),
          grade: "A", teacher_feedback: LONG_COMMENT, submission_text: "<p>Hello, my name is Trâm Anh.</p>",
        },
        ...(two
          ? [{
              id: GRADED[1], homework_id: "hw-c8-second", status: "graded",
              submitted_at: new Date(Date.now() - 30 * HOURS).toISOString(), graded_at: new Date(Date.now() - 3 * HOURS).toISOString(),
              grade: "B+", teacher_feedback: "Good reading. Read the long words slowly.", submission_text: "<p>I read pages 40 to 43.</p>",
            }]
          : []),
      ],
    },
  };
}

const gradePage: ScreenDef = { role: "student", path: "/student/assignments", name: CHILD, build: gradeLong };

export const C8_STU_SCREENS: Record<string, ScreenDef> = {
  "c8stu-grade-long": gradePage,
  "c8stu-grade-long-open": gradePage,
  "c8stu-grade-long-early": gradePage,
  "c8stu-grade-long-teen": gradePage,
  "c8stu-grade-long-200": gradePage,
  "c8stu-grade-long-teen-200": gradePage,
  ...C9_STU_SCREENS,
};

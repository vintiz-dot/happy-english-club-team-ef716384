// C5 STU (1 Dec 2026, R8-STUDENT): what this round made capturable with no click. Made-up data only. The URLs and what
// each shows: docs/project-aurelia/status/C5-STU.md. The video and written hand-in screens are C4's (c4stu.ts and the
// original student-homework); this file adds one screen and four preview flags that work on any of them.
//
//   c5stu-thanks   /student/assignments?homework=hw-c5-graded: a marked homework with the teacher's words; the page
//                  presses "Say thank you" by itself. Since C6 STU (R9 W3) no toast rises: "You said thank you" takes
//                  the button's place (with &thanks=fail, c6stu.ts, the refusal line under the button instead).
//
// Flags (any screen):
//   &toast=show | hold   mounts the app's own toaster (components/ui/sonner, as App.tsx does; the preview has only the
//                        dialog toaster), so a toast the page sends is drawn where the app draws it. hold: it stays
//                        (duration Infinity) for a capture. c5stu-thanks mounts it without the flag.
//   &moment=hold         the hand-in moment stays up (Pip's card, the junior tick, or the teen's Seal) instead of going
//                        after its 0.9-1.2 s. With &drive=send on c4stu-video or student-homework it is the moment
//                        after a hand-in, with nothing pressed. The page under it moves on to its saved result.
//   &drive=camera        presses the video sheet's foot primary, "Record my video": the camera comes into view and the
//                        browser is asked for it. What the browser answers is set by &camera=blocked | fail | ask
//                        (c6stu.ts); without it a capture browser may leave the request pending.
//   &drive=bigvideo      picks a made-up video of 150 MB in the recorder: its line under the camera, "This video is too
//                        big (over 100 MB) ...", and no toast.
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "@/components/ui/sonner";
import { day, param } from "../helpers";
import type { DbPart, ScreenDef } from "./types";

const CLS = { id: "cls-1", name: "Starters Stars (Mon/Wed)" };
const CHILD = "Nguyễn Hoàng Phương Quỳnh Trâm Anh";
const SCREEN = param("screen") ?? "";
const HOURS = 3_600_000;

// ---- &toast=show | hold: the app's own toaster ---------------------------------------------------------------------
const TOAST = param("toast");
if ((TOAST === "show" || TOAST === "hold" || SCREEN === "c5stu-thanks") && typeof document !== "undefined" && !document.getElementById("c5stu-toaster")) {
  const host = document.createElement("div");
  host.id = "c5stu-toaster";
  document.body.appendChild(host);
  createRoot(host).render(createElement(Toaster, TOAST === "hold" ? { duration: Infinity } : {}));
}

// ---- &moment=hold: the hand-in moment stays up ---------------------------------------------------------------------
// HandInMoment ends itself with a window.setTimeout of its band's time (900, 1000 or 1200 ms) and the teen's Seal host
// removes itself after 2200 ms (fx/showSeal.tsx). While that card or Seal is on the page, those two timers are not
// started; every other timer runs as usual. Nothing in the app is changed for this.
if (param("moment") === "hold" && typeof window !== "undefined") {
  const HOLD_MS = new Set([900, 1000, 1200, 2200]);
  const realSetTimeout = window.setTimeout.bind(window);
  const held = ((handler: TimerHandler, ms?: number, ...rest: unknown[]) => {
    if (typeof ms === "number" && HOLD_MS.has(ms) && document.querySelector('[data-hec-moment="hand-in"], [data-hec-seal]')) {
      return realSetTimeout(() => undefined, 0);
    }
    return realSetTimeout(handler, ms, ...rest);
  }) as typeof window.setTimeout;
  window.setTimeout = held;
}

// ---- &drive=thanks | camera | bigvideo: presses what a child would, once the page has drawn it ------------------------
const DRIVE = param("drive") ?? (SCREEN === "c5stu-thanks" ? "thanks" : null);
const byText = (selector: string, text: RegExp): HTMLElement | null =>
  Array.from(document.querySelectorAll<HTMLElement>(selector)).find(
    (el) => text.test(el.textContent ?? "") && !(el as HTMLButtonElement).disabled,
  ) ?? null;

/** Tries `step` every 300 ms until it has pressed what it looks for (once), for up to 20 s. */
function drive(label: string, step: () => boolean) {
  const started = Date.now();
  const timer = window.setInterval(() => {
    if (step()) {
      window.clearInterval(timer);
    } else if (Date.now() - started > 20_000) {
      window.clearInterval(timer);
      console.error(`[preview:${SCREEN}] &drive=${label} found nothing to press`);
    }
  }, 300);
}

if (typeof window !== "undefined" && DRIVE === "thanks") {
  drive("thanks", () => {
    const b = byText('[role="dialog"] button', /^Say thank you/);
    if (!b) return false;
    b.click();
    return true;
  });
}
if (typeof window !== "undefined" && DRIVE === "camera") {
  drive("camera", () => {
    const b = byText('[role="dialog"] button', /^Record my video/);
    if (!b) return false;
    b.click();
    return true;
  });
}
if (typeof window !== "undefined" && DRIVE === "bigvideo") {
  drive("bigvideo", () => {
    const input = document.querySelector<HTMLInputElement>('input[type="file"][accept="video/*"]');
    if (!input) return false;
    // made-up bytes that SAY they are 150 MB (no such buffer is made): the recorder refuses it by its size
    const file = new File([new Uint8Array(16)], "long-video.mp4", { type: "video/mp4" });
    Object.defineProperty(file, "size", { value: 150 * 1024 * 1024 });
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    input.dispatchEvent(new Event("change", { bubbles: true }));
    delete (input as { files?: unknown }).files;
    return true;
  });
}

// ---- c5stu-thanks: a marked homework with the teacher's words ------------------------------------------------------
function thanks(): DbPart {
  const hw = (id: string, title: string, due: string) => ({
    id, title, due_date: due, body: "Make a poster of five colours and write one sentence about each.", class_id: CLS.id,
    classes: { name: CLS.name }, homework_files: [],
  });
  return {
    tables: { feedback_reactions: [], early_submission_rewards: [] },
    rpcs: {
      // a written homework: no video, no lesson quiz
      get_video_homework_for_student: () => null,
      get_lesson_review_quiz: () => null,
    },
    homeworkRpc: {
      homeworks: [hw("hw-c5-graded", "Colours poster", day(-3)), hw("hw-c5-next", "Spelling list 12", day(2))],
      submissions: [{
        id: "sub-c5-graded", homework_id: "hw-c5-graded", status: "graded",
        submitted_at: new Date(Date.now() - 50 * HOURS).toISOString(), graded_at: new Date(Date.now() - 2 * HOURS).toISOString(),
        grade: "A-", submission_text: "<p>Red is the colour of my bag.</p>",
        teacher_feedback: "You wrote a clear sentence for every colour. Next time, add one more word about each one.",
      }],
    },
  };
}

export const C5_STU_SCREENS: Record<string, ScreenDef> = {
  "c5stu-thanks": { role: "student", path: "/student/assignments", name: CHILD, query: { homework: "hw-c5-graded" }, build: thanks },
};

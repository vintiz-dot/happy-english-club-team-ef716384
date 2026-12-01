// C6 STU (2 Dec 2026, R9-STUDENT): preview flags for the states this round built, each reachable by its URL with no
// click. Made-up data only; nothing in the app is changed for them. The URLs and what each shows:
// docs/project-aurelia/status/C6-STU.md. The screens are C4's and C5's (c4stu-video, c4stu-catalog, c5stu-thanks) and
// the original student-homework; this file adds no screen, only these flags:
//
//   &camera=blocked | fail | ask   what the browser answers when the recorder asks for the camera (press it with
//                                  &drive=camera). blocked: refused (NotAllowedError), so the line under the camera
//                                  says how to allow it (born=2018: "Ask a grown-up ..."; born=2009: "... in your
//                                  browser"). fail: no camera (NotFoundError). ask: the browser never answers, so the
//                                  box says "Your browser is asking to use the camera. Choose Allow." and the foot's
//                                  primary reads "Opening the camera…", disabled.
//   &record=no                     this browser cannot record (no MediaRecorder): the primary is "Choose a video", and
//                                  with &drive=bigvideo the too-big line has no "You can also record it here."
//   &readback=fail                 once the page's own hand-in is pressed (&drive=send), reading it back fails: the
//                                  saved answer's quiet note "It is handed in, but it could not be shown yet." with
//                                  Try again (written: the homework list; video: the video homework read)
//   &thanks=fail                   on c5stu-thanks the thank-you is refused: one line under "Say thank you", which stays
//   &drive=join                    on c4stu-catalog, presses the first "Request to join": the catalogue's request dialog
//                                  (with &born=2018 at the young scale)
import { buildDb } from "../fixtures";
import { supabase } from "../fakeSupabase";
import { param } from "../helpers";
import type { ScreenDef } from "./types";

const SCREEN = param("screen") ?? "";

// ---- &camera=blocked | fail | ask: the browser's answer to the camera request -----------------------------------------
const CAMERA = param("camera");
if (typeof navigator !== "undefined" && (CAMERA === "blocked" || CAMERA === "fail" || CAMERA === "ask")) {
  const answer = (): Promise<MediaStream> =>
    CAMERA === "ask"
      ? new Promise<MediaStream>(() => undefined) // the question stays up: nobody presses Allow
      : Promise.reject(
          new DOMException(
            CAMERA === "blocked" ? "preview: permission denied (&camera=blocked)" : "preview: no camera (&camera=fail)",
            CAMERA === "blocked" ? "NotAllowedError" : "NotFoundError",
          ),
        );
  try {
    if (navigator.mediaDevices) {
      Object.defineProperty(navigator.mediaDevices, "getUserMedia", { value: answer, configurable: true, writable: true });
    } else {
      Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: answer }, configurable: true });
    }
  } catch (e) {
    console.error(`[preview:${SCREEN}] &camera=${CAMERA} could not stand in for the camera`, e);
  }
}

// ---- &record=no: a browser that cannot record (canRecordHere() is false) -----------------------------------------------
if (param("record") === "no" && typeof window !== "undefined") {
  try {
    delete (window as { MediaRecorder?: unknown }).MediaRecorder;
  } catch (e) {
    console.error(`[preview:${SCREEN}] &record=no could not take MediaRecorder away`, e);
  }
}

// ---- &readback=fail: the hand-in is saved, reading it back fails --------------------------------------------------------
// The send itself goes through (the written send's own list read answers with an error, which it already tolerates:
// it then saves no instructions); every read after the press fails, as on a phone that lost its connection.
if (param("readback") === "fail" && typeof document !== "undefined") {
  document.addEventListener(
    "click",
    (e) => {
      const button = (e.target as Element | null)?.closest?.("button");
      const words = button?.textContent ?? "";
      const name = /Send this one/.test(words)
        ? "rpc:get_video_homework_for_student"
        : /Send to my teacher|Send again/.test(words)
          ? "rpc:get_student_homeworks"
          : null;
      const fail = name ? buildDb().fail : null;
      if (name && fail && !fail.includes(name)) fail.push(name);
    },
    true,
  );
}

// ---- &thanks=fail: the thank-you insert is refused ----------------------------------------------------------------
// Done after this module's imports have settled (the fake client and this file import each other through fixtures).
if (param("thanks") === "fail" && typeof window !== "undefined") {
  window.setTimeout(() => {
    const realFrom = supabase.from;
    supabase.from = (table: string) => {
      const query = realFrom(table);
      if (table === "feedback_reactions") {
        query.insert = () =>
          Promise.resolve({ data: null, error: { message: "preview: the thank you was refused (&thanks=fail)", code: "PREVIEW" } });
      }
      return query;
    };
  }, 0);
}

// ---- &drive=join: the catalogue's request dialog, opened as a child would ----------------------------------------------
if (param("drive") === "join" && typeof window !== "undefined") {
  const started = Date.now();
  const timer = window.setInterval(() => {
    const join = Array.from(document.querySelectorAll<HTMLButtonElement>("button")).find(
      (b) => !b.disabled && /^Request to join/.test((b.textContent ?? "").trim()),
    );
    if (join) {
      join.click();
      window.clearInterval(timer);
    } else if (Date.now() - started > 20_000) {
      window.clearInterval(timer);
      console.error(`[preview:${SCREEN}] &drive=join found nothing to press`);
    }
  }, 300);
}

/** No screens of its own: the flags above work on the screens C4 and C5 added and on the original student-homework. */
export const C6_STU_SCREENS: Record<string, ScreenDef> = {};

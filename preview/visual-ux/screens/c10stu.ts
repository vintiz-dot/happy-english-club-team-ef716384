// C10 STU (2 Dec 2026, R13-STUDENT): the captures R13 could not judge, each brought to its state and SAID ready. Made-up
// data only; nothing in the app is changed for them. The URLs, sizes and what each shows: docs/project-aurelia/status/
// C10-STU.md.
//
// Imported by c9stu.ts as its FIRST import (c9stu is first in c8stu, c8stu in c7stu, c7stu in screens/index.ts), so
// its flags are written before c9stu, c8stu, c7stu, c6stu, c5stu, c4stu and fixtures.ts read theirs; screens/index.ts
// needs no new line (its ids are listed with C9_STU_SCREENS). A flag in the link wins.
//
// R13's six pictures that did not show their state (and the young list's other cards) were taken at first paint with
// the thing they are about below the sheet's foot or the bottom bar. Each id now brings `&show=<what>`: once that
// thing is drawn, the page scrolls it into view (on six ticks in a row, about 2 s, so a late scroll of the app's own
// does not leave it low), waits for the fonts, and sets <html data-preview-ready>. If it never appears (20 s) the page
// sets <html data-preview-error="<why>">, which the lead's capture draws into the frame, so a failed preview never
// looks like a result. From the start it sets <html data-preview-plan="<what>">, so a capture can tell the page will
// say when it is ready.
//
//   &show=header          the homework sheet's header (its badge), scrolled to the top of the sheet
//   &show=readback        the sheet's "It is handed in, but it could not be shown yet." note, in the middle
//   &show=filefail        the line under a file that could not be opened (a teacher's file or the child's own)
//   &show=fileopening     the file row that says "Opening…"
//   &show=recordbuttons   the Record page's recorder buttons after the camera failed, above the bottom bar
//   &show=card:<title>    the homework card with that title (the Done tab is opened first when it is there)
//   &show=camerabox       the whole camera box of the recorder, in the middle of the sheet
//   &show=moment          the grade or level moment (nothing to scroll: ready once it is up and the fonts are in)
//   &show=readall         the grade moment once "Read all" is pressed (with &drive=readall)
//
//   id                                   built on                      shows
//   c10stu-readback-fail-young-note      c9stu-readback-fail-young     the body's note with Try again (the header id is
//                                                                       c9stu-readback-fail-young, now &show=header)
//   c10stu-list-young-tomorrow / -todo / -handed / -graded
//                                        c9stu-list-young              each young card in view: "Due tomorrow / Hạn
//                                                                       ngày mai", "To do / Cần làm", "Handed in / Đã
//                                                                       nộp", "Graded / Đã chấm"
//   c10stu-no-recorder-box-young         c7stu-no-recorder-young       R13 A1: the whole camera box (mark and every
//                                                                       line inside it); shoot at 320 x 640 and 375 x 812
//   c10stu-record-no-recorder-young      c4stu-record (&record=no)     A1 on the Record page: the box with no recorder
//
// A3 (the level moment's title with its Vietnamese) is c9stu-level-up-young / -early, now with &show=moment.
//
// C11 STU (R14-STUDENT): c11stu.ts is imported FIRST here, so its flags are written before `show` is read below; its ids
// are listed with these. New &show= targets:
//   &show=pagehead        the page's title (nothing to scroll: the page is at its top), ready once it and the fonts are in
//   &show=wayback         the homework sheet's way back at the END of the page (200 % text, R14 B3), in the middle
//   &show=pageerror       a page's failure (role="alert" in <main>) with its Try again, in the middle
//   &show=camerafail      the sheet's line under the camera box after the device could not open the camera
import { C11_STU_SCREENS } from "./c11stu";
import { params } from "../helpers";
import { SCREENS } from "./index";
import type { DbPart, ScreenDef } from "./types";

const CHILD = "Nguyễn Hoàng Phương Quỳnh Trâm Anh";
const SCREEN = params.get("screen") ?? "";

/** The flags each id brings (the link's own value wins). R13's six get only `show`; c9stu adds the rest. */
const PRESETS: Record<string, Record<string, string>> = {
  // R13's six (their other flags are c9stu's)
  "c9stu-readback-fail-young": { show: "header" },
  "c9stu-file-fail-young": { show: "filefail" },
  "c9stu-file-opening-young": { show: "fileopening" },
  "c9stu-own-file-fail": { show: "filefail" },
  "c9stu-own-file-fail-young": { show: "filefail" },
  "c9stu-record-camera-fail-young": { show: "recordbuttons" },
  // and their teen twins and the young list, the same way
  "c9stu-file-fail": { show: "filefail" },
  "c9stu-list-young": { show: "card:Spelling list 13" },
  // R13 A2's reshoots: ready once the moment is up and the fonts are in
  "c8stu-grade-long": { show: "moment" },
  "c8stu-grade-long-early": { show: "moment" },
  "c8stu-grade-long-open": { show: "readall" },
  "c8stu-grade-long-200": { show: "moment" },
  "c8stu-grade-long-teen": { show: "moment" },
  "c8stu-grade-long-teen-200": { show: "moment" },
  "c9stu-grade-early": { show: "moment" },
  "c9stu-grade-long-early-open": { show: "readall" },
  "c9stu-grade-long-early-200": { show: "moment" },
  "c9stu-grade-long-dark": { show: "moment" },
  "c9stu-grade-long-teen-dark": { show: "moment" },
  "c9stu-level-up-young": { show: "moment" },
  "c9stu-level-up-early": { show: "moment" },
  "c9stu-level-up-teen": { show: "moment" },
  "c9stu-level-up-young-dark": { show: "moment" },
  // this round's ids
  "c10stu-readback-fail-young-note": { born: "2018", drive: "send", readback: "fail", show: "readback" },
  "c10stu-list-young-tomorrow": { born: "2018", show: "card:Spelling list 12" },
  "c10stu-list-young-todo": { born: "2018", show: "card:Poster: healthy food" },
  "c10stu-list-young-handed": { born: "2018", show: "card:Unit 5 reading log" },
  "c10stu-list-young-graded": { born: "2018", show: "card:Colours poster" },
  "c10stu-no-recorder-box-young": { born: "2018", record: "no", show: "camerabox" },
  "c10stu-record-no-recorder-young": { born: "2018", record: "no", show: "camerabox" },
};

const preset = PRESETS[SCREEN];
if (preset) {
  for (const [k, v] of Object.entries(preset)) if (!params.has(k)) params.set(k, v);
}

// ---- &show=<what>: bring the state into view, then say it is ready ----------------------------------------------------
const textOf = (n: Element | null | undefined) => (n?.textContent ?? "").replace(/\s+/g, " ").trim();
const inDialog = (selector: string) => Array.from(document.querySelectorAll<HTMLElement>(`[role="dialog"] ${selector}`));
const alertWith = (scope: string, text: RegExp) =>
  Array.from(document.querySelectorAll<HTMLElement>(`${scope} [role="alert"]`)).find((n) => text.test(textOf(n))) ?? null;
const buttonWith = (scope: string, text: RegExp) =>
  Array.from(document.querySelectorAll<HTMLButtonElement>(`${scope} button`)).find((b) => text.test(textOf(b))) ?? null;

/** Opens a tab (Radix: a press, then focus, activates it). */
function openTab(label: RegExp): boolean {
  const tab = Array.from(document.querySelectorAll<HTMLElement>('[role="tab"]')).find((t) => label.test(textOf(t)));
  if (!tab) return false;
  if (tab.getAttribute("aria-selected") === "true") return true;
  tab.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
  tab.focus();
  tab.click();
  return false;
}

interface Target {
  /** the element to bring into view, or null while it is not drawn yet */
  find: () => HTMLElement | null;
  /** where it goes in its scroller (none: nothing to scroll) */
  block: ScrollLogicalPosition | "none";
}

function targetFor(what: string): Target | null {
  if (what === "header") {
    // the badge's header, once the hand-in's read-back failed (the note is the sign the state is reached)
    return {
      find: () => (alertWith('[role="dialog"]', /could not be shown yet/) ? inDialog("header")[0] ?? null : null),
      block: "start",
    };
  }
  if (what === "readback") return { find: () => alertWith('[role="dialog"]', /could not be shown yet/), block: "center" };
  if (what === "filefail") return { find: () => alertWith('[role="dialog"]', /could not be opened/), block: "center" };
  if (what === "fileopening") {
    return { find: () => inDialog('button[aria-busy="true"]').find((b) => /Opening…/.test(textOf(b))) ?? null, block: "center" };
  }
  if (what === "recordbuttons") {
    // the line says the camera could not be opened, and "Choose a video" leads: the row of buttons, above the bar
    return {
      find: () => (alertWith("main", /couldn't open the camera/) ? buttonWith("main", /^Choose a video/)?.parentElement ?? null : null),
      block: "center",
    };
  }
  if (what.startsWith("card:")) {
    const title = what.slice(5);
    return {
      find: () => {
        const card = Array.from(document.querySelectorAll<HTMLElement>("article")).find((a) => textOf(a.querySelector("h3")) === title) ?? null;
        if (card) return card;
        openTab(/^Done/); // a handed-in or graded card is under Done
        return null;
      },
      block: "center",
    };
  }
  if (what === "camerabox") return { find: () => document.querySelector<HTMLElement>("[data-hec-camera-box]"), block: "center" };
  // C11 STU
  if (what === "pagehead") return { find: () => document.querySelector<HTMLElement>("main h1"), block: "none" };
  if (what === "wayback") return { find: () => inDialog('[data-hec-way-back="page"]')[0] ?? null, block: "center" };
  if (what === "pageerror") return { find: () => document.querySelector<HTMLElement>('main [role="alert"]'), block: "center" };
  if (what === "camerafail") return { find: () => alertWith('[role="dialog"]', /couldn't open the camera/), block: "center" };
  if (what === "moment") return { find: () => document.querySelector<HTMLElement>("[data-hec-moment-card]"), block: "none" };
  if (what === "readall") {
    return {
      find: () =>
        Array.from(document.querySelectorAll<HTMLElement>('[data-hec-moment-card] button[aria-expanded="true"]')).find((b) =>
          /^Show less/.test(textOf(b)),
        ) ?? null,
      block: "none",
    };
  }
  return null;
}

const SHOW = params.get("show");
if (typeof window !== "undefined" && SHOW) {
  const html = document.documentElement;
  html.setAttribute("data-preview-plan", SHOW);
  const target = targetFor(SHOW);
  if (!target) {
    html.setAttribute("data-preview-error", `c10stu: no &show=${SHOW}`);
  } else {
    const started = Date.now();
    let ticks = 0;
    const timer = window.setInterval(() => {
      const el = target.find();
      if (!el) {
        if (Date.now() - started > 20_000) {
          window.clearInterval(timer);
          html.setAttribute("data-preview-error", `c10stu: ${SHOW} never appeared on ${SCREEN || "this screen"}`);
          console.error(`[preview:${SCREEN}] &show=${SHOW} found nothing`);
        }
        return;
      }
      if (target.block !== "none") el.scrollIntoView({ block: target.block, inline: "nearest" });
      ticks += 1;
      if (ticks < 6) return;
      window.clearInterval(timer);
      const fonts: Promise<unknown> = (document as { fonts?: { ready?: Promise<unknown> } }).fonts?.ready ?? Promise.resolve();
      void fonts.then(() =>
        window.requestAnimationFrame(() =>
          window.requestAnimationFrame(() => {
            if (target.find()) html.setAttribute("data-preview-ready", "");
            else html.setAttribute("data-preview-error", `c10stu: ${SHOW} went away before the picture`);
          }),
        ),
      );
    }, 300);
  }
}

// ---- the ids ----------------------------------------------------------------------------------------------------------
/** Another screen's fixture, read when the page first asks (SCREENS is complete by then). */
const from = (id: string) => (): DbPart => {
  const def = SCREENS[id];
  if (!def) {
    console.error(`[preview:${SCREEN}] c10stu: no screen "${id}" to build on`);
    return {};
  }
  return def.build();
};
const page = (path: string, base: string, query?: Record<string, string>): ScreenDef => ({
  role: "student", path, name: CHILD, ...(query ? { query } : {}), build: from(base),
});

export const C10_STU_SCREENS: Record<string, ScreenDef> = {
  "c10stu-readback-fail-young-note": page("/student/assignments", "c4stu-video", { homework: "hw-soon" }),
  "c10stu-list-young-tomorrow": page("/student/assignments", "c9stu-list-young"),
  "c10stu-list-young-todo": page("/student/assignments", "c9stu-list-young"),
  "c10stu-list-young-handed": page("/student/assignments", "c9stu-list-young"),
  "c10stu-list-young-graded": page("/student/assignments", "c9stu-list-young"),
  "c10stu-no-recorder-box-young": page("/student/assignments", "c4stu-video", { homework: "hw-video" }),
  "c10stu-record-no-recorder-young": page("/student/record", "c4stu-record"),
  ...C11_STU_SCREENS, // C11 STU (R14-STUDENT): c11stu.ts
};

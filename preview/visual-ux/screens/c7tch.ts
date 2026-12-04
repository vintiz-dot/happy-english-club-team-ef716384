// C7 TCH (R10-TEACHER): capturable states for this round, each reachable by URL with no click. Made-up people only.
// Registered in screens/index.ts with one line (`...C7_TCH_SCREENS`).
//
// Every screen is an existing teacher screen (c1tchday / c1finpayrep) with parameters preset, plus where a state
// needs presses a small autopilot that presses what a person would, once the page has drawn it. It changes no data
// of its own: the fake client answers the save, as in c1tchday.ts. The app's own toaster (`@/components/ui/sonner`,
// not sonner's raw one) is mounted on the register screens, so a toast, if any is made, is seen in the app's skin.
//
//   c7-register-failed      /teacher/attendance?session=ses-c1-done   the register, two kept marks sent, the save fails:
//                                                                     no toast over Try again. Since C8 (&fail=network,
//                                                                     the default) the re-read fails too: the rows, marks,
//                                                                     search and Save bar stay, one note above them
//   c7-class-next-failed    /teacher/classes/cls-c1-sun?tab=calendar  the register opened from the calendar, the save
//                                                                     fails, then the sheet is closed keeping the marks
//                                                                     ("Close without saving"): Next lessons' row says
//                                                                     "Not saved" and "Open and try again"
//   c7-class-uuid           /teacher/classes/<uuid-like id>           the class page under a class id of UUID shape, so
//                                                                     the phone bar's "level above a record" rule applies
//   c7-teacher-payroll-unavailable  /teacher/payroll                 calculate-payroll sends no earned total: "Figure
//                                                                     unavailable", at body size, never 0
//   c7-home-links-before    /teacher/dashboard (&lessons=soon)       the NOW card's four links before a lesson
//   c7-home-links-during    /teacher/dashboard (&lessons=mix)        ...and while one runs (Leaderboard in Resources' place)
//
// C8 TCH (R11-TEACHER) adds, in this file so screens/index.ts needs no new line:
//   c8-register-marking     /teacher/attendance?session=ses-c1-done   the register with two marks just tapped (nothing
//                                                                     kept from earlier): "2 changes not saved"
//   c8-register-saved-open  /teacher/attendance?session=ses-c1-done   saved (the server answered), then the lesson's row
//                                                                     opened again: "Lesson held", "Saved at … from this device"
//   c8-hud-between          /teacher/classes/cls-c1-sun?tab=calendar  Live engagement's chips shown, no lesson running:
//                                                                     still chips with the day's points, Absent and
//                                                                     Excused in the register's looks (R10 N5, N6)
//   c8-hud-second-lesson    /teacher/classes/cls-c1-sun?tab=calendar  the class's SECOND lesson of the day running, chips
//                                                                     shown: the first lesson's takers are not amber,
//                                                                     a point given 2 minutes ago is (R11 N6)
// and two flags: &fail=network now drops the CONNECTION (the save and the reads after it get no answer, R11 N1), and
// &pointer=coarse (c8tch-pointer.ts, any screen) makes the page take its touch layout inside the phone frame (R11 N7).
//
// C9 TCH (R12-TEACHER) adds, here too:
//   c9-register-discard     /teacher/attendance?session=ses-c1-done   two marks tapped, then "Discard changes": the question
//                                                                     open ("Discard your 2 changes?", Keep my changes
//                                                                     focused), nothing discarded yet (R12 N6)
//   c9-hud-quiet            /teacher/classes/cls-c1-sun?tab=calendar  the class's second lesson 20 minutes in, chips shown:
//                                                                     a point 2 min ago (hot), 7 min ago (warm), 18 min ago
//                                                                     (quiet, filled amber dot) and the children with no
//                                                                     point yet, quiet too (amber ring), not neutral (R12 N1).
//                                                                     Since C10 (R13 N6) the same lesson shows no amber: nine of
//                                                                     twelve without a point is the class, not a few; the chips
//                                                                     are in order of need, the counts in the sentence
//
// C10 TCH (R13-TEACHER) adds, here too:
//   c10-attendance-refused  /teacher/attendance                         the server refuses the save (403), the sheet is closed
//                                                                     keeping the marks: the page uncovered, the row "Not
//                                                                     saved" with "Open the register" (R13 N2)
//   c10-hud-few-quiet       /teacher/classes/cls-c1-sun?tab=calendar  most of the class took part lately; the quiet few amber
//                                                                     and first, the key, the meter's own colour (R13 N6)
//   c10-hud-register-not-taken  (same)                                the running lesson's register half taken: unmarked
//                                                                     children neutral, counted in the sentence (R13 N1)
//   c10-journal-outside-child  /teacher/journal?student=kid-c10-elsewhere  an invitation's child outside the teacher's
//                                                                     classes: "Not in your classes" (R13 N7)
//
// C11 TCH (R14-TEACHER) adds, here too. The two focus screens set <html data-preview-plan>, then data-preview-ready once
// the row holds the focus (data-preview-error with the reason if it never does), so a capture waits for the ring:
//   c11-attendance-focus-later  /teacher/attendance                      the keyboard focus on "Later today"'s one row
//                                                                     (Moonbeam Movers): the ring whole, inside the row,
//                                                                     round at the list's four corners (R14 N2)
//   c11-attendance-focus-needs  (same)                                the focus on the first "Needs you" row: the ring
//                                                                     round at the list's top corners only (R14 N2)
//   c11-hud-two-here    /teacher/classes/cls-c1-sun?tab=calendar  the second lesson 20 minutes in with two children
//                                                                     marked here: Hoàng Gia Khánh green (a point 2 min
//                                                                     ago), Phạm Đức Duy amber (none yet): the small-class
//                                                                     rule; the other fourteen wear "Not marked" (R14 N4)
//   c11-journal-invited-outside  /teacher/journal?student=kid-c10-elsewhere  the invitation's child outside the teacher's
//                                                                     classes, with the journal entry the teacher was
//                                                                     invited to listed under the note, Read on it (R14 N7)
//
// Parameters:
//   &fail=network|server|refusal  (register screens) how the save fails: no answer at all (default; "the save did not
//                                 go through: No answer came back from the server..."), the function's own sentence
//                                 ("the server said: This lesson is more than a week old..."), or the old made-up 503.
//                                 network: from that failed save on, the register's reads (enrollments, attendance) and
//                                 the proof read get no answer either, as on a classroom Wi-Fi with no internet (R11 N1).
//   &read=ok                      with &fail=network, the reads keep answering: only the save failed (a blip; C7's capture).
//   &earned=none|sent             (payroll) none (default): every row of the answer loses its earned total.
//   &holdtoast=0                  let a toast time out as in the app (held otherwise: a capture's moment is unknown).
//   &autosave=0                   leave the register open and unpressed.
//   &pointer=coarse               (any screen) the touch layout: see c8tch-pointer.ts.
// At phone width use the frame: /phone.html?w=390&h=844&q=screen%3Dc7-class-next-failed
import "./c8tch-pointer";
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "@/components/ui/sonner";
import { hanoiHm, hanoiToday, param, params, uuid } from "../helpers";
import { ME, buildDb } from "../fixtures";
import { C1_TCH_DAY_SCREENS } from "./c1tchday";
import { C1_FIN_PAY_REP_SCREENS } from "./c1finpayrep";
import { C1_TCH_PAGES_SCREENS } from "./c1tchpages";
import type { DbPart, ScreenDef } from "./types";

const CLASS_SUN = "cls-c1-sun";
/** A made-up class id of UUID shape: 36 characters with digits, as real class ids are (the phone bar's endsInId rule). */
const CLASS_SUN_UUID = uuid(1, 7107);

/** The app's own toaster, once (the preview mounts only the dialog toaster). */
function mountAppToaster() {
  if (typeof document === "undefined" || document.getElementById("c7tch-toaster")) return;
  const host = document.createElement("div");
  host.id = "c7tch-toaster";
  document.body.appendChild(host);
  createRoot(host).render(createElement(Toaster, { duration: param("holdtoast") === "0" ? 4000 : Number.POSITIVE_INFINITY }));
}

/** Presses each step's element in turn, once the page has drawn it (found on two ticks in a row, so it is settled). */
let piloted = false;
function autopilot(label: string, steps: Array<() => HTMLElement | null>) {
  if (piloted || typeof window === "undefined") return;
  piloted = true;
  const started = Date.now();
  let i = 0;
  let seen: HTMLElement | null = null;
  const timer = window.setInterval(() => {
    if (i >= steps.length) {
      window.clearInterval(timer);
      return;
    }
    if (Date.now() - started > 30_000) {
      window.clearInterval(timer);
      console.error(`[preview:${label}] autopilot: step ${i + 1} never appeared`);
      return;
    }
    const el = steps[i]();
    if (el && el === seen) {
      el.click();
      i += 1;
      seen = null;
    } else {
      seen = el;
    }
  }, 300);
}

const buttonByText = (root: ParentNode, text: RegExp): HTMLElement | null =>
  Array.from(root.querySelectorAll<HTMLElement>("button")).find((el) => text.test((el.textContent ?? "").trim()) && !(el as HTMLButtonElement).disabled) ?? null;
const sheet = (): HTMLElement | null => document.querySelector<HTMLElement>('[role="dialog"]');
const saveButton = () => {
  const s = sheet();
  return s ? buttonByText(s, /^Save the register$/) : null;
};
// The sheet's own X, once the failure is on screen (Try again is the footer's button then).
const closeAfterFailure = () => {
  const s = sheet();
  if (!s || !buttonByText(s, /^Try again$/)) return null;
  return buttonByText(s, /^Close$/);
};
// Changed marks: the register asks once; "Close without saving" keeps them on this device.
const closeWithoutSaving = () => buttonByText(document, /^Close without saving$/);
const lessonBlock = () => (sheet() ? null : document.querySelector<HTMLElement>('[data-event-id="ses-c1-done"]'));

/** mark-attendance fails, as &fail= says. The fake client turns `rawError` / `httpError` into supabase-js's errors. */
function failingSave(): (body: any) => any {
  const kind = param("fail") ?? "network";
  if (kind === "server") {
    // One of mark-attendance's own sentences (supabase/functions/mark-attendance): the server's words, as sent.
    return () => ({ httpError: [403, { error: "This lesson is more than a week old. Please ask an administrator to change it." }] });
  }
  if (kind === "refusal") return () => ({ httpError: [503, { error: "The server did not answer in time. Nothing was saved." }] });
  // No answer at all (functions-js FunctionsFetchError). A dropped classroom connection takes the reads too: from this
  // save on, the register's re-read and the proof read get no answer either (R11 N1; C7's capture failed only the save,
  // which a dropped connection does not allow). &read=ok keeps the reads answering: the blip C7 captured.
  return () => {
    dropTheConnection();
    return { rawError: { name: "FunctionsFetchError", message: "Failed to send a request to the Edge Function", context: {} } };
  };
}

/**
 * What the dropped connection fails from the failed save on: the register's two reads and the proof read. The day's
 * lessons (`sessions`) are left answering, so c7-class-next-failed still shows Next lessons' row after the sheet closes
 * (nothing re-reads them meanwhile in the app either). The fake client checks its `fail` list on every read.
 */
const DROPPED_READS = ["enrollments", "attendance", "rpc:attendance_proof_for_session"];
function dropTheConnection() {
  if (param("read") === "ok") return;
  const fail = buildDb().fail;
  for (const name of DROPPED_READS) if (!fail.includes(name)) fail.push(name);
}

function derive(base: ScreenDef, preset: Record<string, string>, extra: Partial<ScreenDef> = {}, shape?: (part: DbPart) => DbPart, before?: () => void): ScreenDef {
  return {
    ...base,
    ...extra,
    build: (): DbPart => {
      // c1tchday.ts reads its parameters once from the address; set the ones this screen presets.
      for (const [k, v] of Object.entries(preset)) if (!params.has(k)) params.set(k, v);
      before?.();
      const part = base.build();
      return shape ? shape(part) : part;
    },
  };
}

const withFailingSave = (part: DbPart): DbPart => ({ ...part, functions: { ...(part.functions ?? {}), "mark-attendance": failingSave() } });

/** Every string equal to `from` in the made-up rows becomes `to` (ids only; functions and rpcs are left as they are). */
function renameId(value: any, from: string, to: string): any {
  if (value === from) return to;
  if (Array.isArray(value)) return value.map((v) => renameId(v, from, to));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, renameId(v, from, to)]));
  return value;
}
const withUuidClass = (part: DbPart): DbPart => ({ ...part, tables: renameId(part.tables ?? {}, CLASS_SUN, CLASS_SUN_UUID) });

/** calculate-payroll's answer with no earned total in any row (&earned=sent keeps it). */
function withoutEarned(part: DbPart): DbPart {
  const real = part.functions?.["calculate-payroll"];
  if (!real || param("earned") === "sent") return part;
  const strip = (row: any) => {
    if (!row || typeof row !== "object") return row;
    const copy: any = { ...row };
    delete copy.totalAmountActual;
    delete copy.liveTotalAmountActual;
    if (copy.live && typeof copy.live === "object") {
      copy.live = { ...copy.live };
      delete copy.live.totalAmountActual;
    }
    return copy;
  };
  return {
    ...part,
    functions: {
      ...part.functions,
      "calculate-payroll": (body: any) => {
        const out = real(body);
        const rows = out?.data?.payrollData;
        return Array.isArray(rows) ? { ...out, data: { ...out.data, payrollData: rows.map(strip) } } : out;
      },
    },
  };
}

const REGISTER = C1_TCH_DAY_SCREENS["c1-register"];
const HOME = C1_TCH_DAY_SCREENS["c1-home"];
const ATTENDANCE = C1_TCH_DAY_SCREENS["c1-attendance"];

// ---- C8 TCH helpers -----------------------------------------------------------------------------------------------
/** One child's mark in the open register: the radio with that word in the child's group ("<name>: mark"). */
const markOf = (name: string, mark: string) => (): HTMLElement | null => {
  const s = sheet();
  const group = s ? Array.from(s.querySelectorAll<HTMLElement>('[role="radiogroup"]')).find((g) => g.getAttribute("aria-label") === `${name}: mark`) : null;
  return group ? Array.from(group.querySelectorAll<HTMLElement>('[role="radio"]')).find((r) => (r.textContent ?? "").trim() === mark) ?? null : null;
};
/** The attendance page's row of a lesson, once the sheet has closed. */
const lessonRow = (id: string) => (): HTMLElement | null => (sheet() ? null : document.querySelector<HTMLElement>(`[data-register-row="${id}"]`));
const showChildren = (): HTMLElement | null => buttonByText(document, /^Show the children/);

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
/** A point of today for a child of the Sunflowers class (point_transactions' own columns only). */
const sunPoint = (i: number, studentId: string, points: number, ago: number, sessionId: string) => ({
  id: `pt-c8-${i}`, student_id: studentId, class_id: CLASS_SUN, points, type: "participation", date: hanoiToday(), month: hanoiToday().slice(0, 7),
  notes: null, homework_id: null, homework_title: null, session_id: sessionId, created_at: minutesAgo(ago), created_by: ME.userId,
});
const ABSENT_KID = "kid-c1-02"; // Trần Gia Bảo
const EXCUSED_KID = "kid-c1-05"; // Vũ Ngọc Hà
const SECOND_LESSON = "ses-c8-sun-now";

/** The finished Sunflowers lesson (the first of the day) with one child Absent and one Excused, and points given in it. */
function withSunMorning(part: DbPart): DbPart {
  const t = part.tables ?? {};
  const attendance = (t.attendance ?? []).map((a: any) =>
    a.session_id === "ses-c1-done" && a.student_id === ABSENT_KID ? { ...a, status: "Absent", marked_by: ME.userId }
      : a.session_id === "ses-c1-done" && a.student_id === EXCUSED_KID ? { ...a, status: "Excused", marked_by: ME.userId }
        : a);
  const points = [
    sunPoint(1, "kid-c1-01", 5, 120, "ses-c1-done"), sunPoint(2, "kid-c1-03", 3, 110, "ses-c1-done"),
    sunPoint(3, "kid-c1-04", 4, 95, "ses-c1-done"), sunPoint(4, "kid-c1-06", 2, 80, "ses-c1-done"),
  ];
  return { ...part, tables: { ...t, attendance, point_transactions: [...(t.point_transactions ?? []), ...points] } };
}

/** ...and the class's second lesson of the day running now: the same Absent and Excused, one point 2 minutes ago. */
function withSunSecondLesson(part: DbPart): DbPart {
  const p = withSunMorning(part);
  const t = p.tables ?? {};
  const first = (t.sessions ?? []).find((s: any) => s.id === "ses-c1-done");
  if (!first) return p;
  const second = { ...first, id: SECOND_LESSON, start_time: hanoiHm(-20), end_time: hanoiHm(70), status: "Scheduled" };
  const marks = (t.attendance ?? [])
    .filter((a: any) => a.session_id === "ses-c1-done")
    .map((a: any) => ({ ...a, id: `att-${SECOND_LESSON}-${a.student_id}`, session_id: SECOND_LESSON }));
  return {
    ...p,
    tables: {
      ...t,
      sessions: [...(t.sessions ?? []), second],
      attendance: [...(t.attendance ?? []), ...marks],
      point_transactions: [...(t.point_transactions ?? []), sunPoint(9, "kid-c1-08", 5, 2, SECOND_LESSON)],
    },
  };
}

/** C9 TCH (R12 N1): the second lesson 20 minutes in, with points 7 and 18 minutes ago beside C8's 2-minute one. */
function withSunQuietLesson(part: DbPart): DbPart {
  const p = withSunSecondLesson(part);
  const t = p.tables ?? {};
  return {
    ...p,
    tables: {
      ...t,
      point_transactions: [
        ...(t.point_transactions ?? []),
        sunPoint(10, "kid-c1-01", 2, 18, SECOND_LESSON), // took part early: quiet now, a filled amber dot
        sunPoint(11, "kid-c1-03", 1, 7, SECOND_LESSON), // warm
      ],
    },
  };
}
/**
 * C10 TCH (R13 N6): the second lesson 20 minutes in, and most of the class has had a point in the last ten minutes. Two
 * children here have none yet (Phạm Đức Duy, Trịnh Thu Trang) and Nguyễn Hoàng Phương Thảo Nguyên Khánh Linh's last was 18
 * minutes ago: the class's quiet few, amber, first in the order of need.
 */
function withSunFewQuiet(part: DbPart): DbPart {
  const p = withSunQuietLesson(part);
  const t = p.tables ?? {};
  const recent: Array<[string, number]> = [
    ["kid-c1-06", 1], ["kid-c1-07", 3], ["kid-c1-09", 4], ["kid-c1-10", 5], ["kid-c1-11", 6],
    ["kid-c1-12", 8], ["kid-c1-14", 2], ["kid-c1-15", 9], ["kid-c1-16", 4],
  ];
  return {
    ...p,
    tables: {
      ...t,
      point_transactions: [...(t.point_transactions ?? []), ...recent.map(([kid, ago], i) => sunPoint(20 + i, kid, 1 + (i % 3), ago, SECOND_LESSON))],
    },
  };
}

/**
 * C10 TCH (R13 N1): the second lesson 20 minutes in with its register only half taken: six children have a mark for it
 * (one Absent, one Excused), the rest none yet. The unmarked children are never amber; the sentence says how many.
 */
function withSunRegisterNotTaken(part: DbPart): DbPart {
  const p = withSunQuietLesson(part);
  const t = p.tables ?? {};
  const marked = new Set(["kid-c1-01", "kid-c1-02", "kid-c1-03", "kid-c1-04", "kid-c1-05", "kid-c1-06"]);
  return {
    ...p,
    tables: {
      ...t,
      attendance: (t.attendance ?? []).filter((a: any) => a.session_id !== SECOND_LESSON || marked.has(a.student_id)),
    },
  };
}

/** The open register's "Discard changes" (R12 N6: it asks first). */
const discardLink = (): HTMLElement | null => {
  const s = sheet();
  return s ? buttonByText(s, /^Discard changes$/) : null;
};

// ---- C11 TCH helpers ----------------------------------------------------------------------------------------------
/**
 * Puts the keyboard focus on an element once the page has drawn it (found on two ticks in a row), as a teacher's Tab or
 * a closed register's focus return would, and says so: <html data-preview-plan> from the start, data-preview-ready once
 * the element holds the focus, data-preview-error with the reason if it never appears (25 s) or will not take it.
 */
let focused = false;
function focusWhenDrawn(label: string, find: () => HTMLElement | null) {
  if (focused || typeof window === "undefined") return;
  focused = true;
  const html = document.documentElement;
  html.setAttribute("data-preview-plan", `focus:${label}`);
  const started = Date.now();
  let seen: HTMLElement | null = null;
  const timer = window.setInterval(() => {
    const el = find();
    if (el && el === seen) {
      window.clearInterval(timer);
      el.scrollIntoView({ block: "center", inline: "nearest" });
      el.focus({ preventScroll: true });
      window.requestAnimationFrame(() =>
        window.requestAnimationFrame(() => {
          if (document.activeElement === el) html.setAttribute("data-preview-ready", "");
          else html.setAttribute("data-preview-error", `c7tch: ${label} did not keep the focus`);
        }),
      );
      return;
    }
    seen = el;
    if (Date.now() - started > 25_000) {
      window.clearInterval(timer);
      html.setAttribute("data-preview-error", `c7tch: ${label} never appeared`);
      console.error(`[preview:${label}] focus: the element never appeared`);
    }
  }, 300);
}
const attendanceRow = (id: string) => (): HTMLElement | null => document.querySelector<HTMLElement>(`[data-register-row="${id}"]`);

/** R14 N4: the second lesson 20 minutes in with only two children marked here (the rest not marked yet). */
function withSunTwoHere(part: DbPart): DbPart {
  const p = withSunSecondLesson(part);
  const t = p.tables ?? {};
  const here = new Set(["kid-c1-08", "kid-c1-04"]); // Hoàng Gia Khánh (a point 2 min ago), Phạm Đức Duy (none yet)
  return {
    ...p,
    tables: {
      ...t,
      attendance: (t.attendance ?? [])
        .filter((a: any) => a.session_id !== SECOND_LESSON || here.has(a.student_id))
        .map((a: any) => (a.session_id === SECOND_LESSON ? { ...a, status: "Present", marked_by: ME.userId } : a)),
    },
  };
}

/** R14 N7: a child's journal about a child outside the teacher's classes, to which the teacher was invited (viewer). */
const OUTSIDE_KID = "kid-c10-elsewhere";
function withInvitedJournal(part: DbPart): DbPart {
  const t = part.tables ?? {};
  const at = new Date(Date.now() - 26 * 3_600_000).toISOString();
  return {
    ...part,
    tables: {
      ...t,
      journals: [
        ...(t.journals ?? []),
        {
          id: "jr-c11-invited", type: "student", student_id: OUTSIDE_KID, class_id: null, owner_user_id: "user-c11-other-teacher",
          title: "Reading at home: notes for the new teacher", is_deleted: false, created_at: at, updated_at: at,
          content_rich: "<p>She reads every evening with her grandmother. Short chapter books work best; she likes to retell the story afterwards.</p>",
        },
      ],
      journal_members: [
        ...(t.journal_members ?? []),
        { id: "jm-c11-invited", journal_id: "jr-c11-invited", user_id: ME.userId, role: "viewer", status: "active", invited_at: at, accepted_at: at },
      ],
    },
  };
}

export const C7_TCH_SCREENS: Record<string, ScreenDef> = {
  "c7-register-failed": derive(REGISTER, { draft: "1" }, {}, withFailingSave, () => {
    mountAppToaster();
    if (param("autosave") !== "0") autopilot("c7-register-failed", [saveButton]);
  }),
  "c7-class-next-failed": derive(
    REGISTER,
    { draft: "1" },
    { path: `/teacher/classes/${CLASS_SUN}`, query: { tab: "calendar" } },
    withFailingSave,
    () => {
      mountAppToaster();
      if (param("autosave") !== "0") autopilot("c7-class-next-failed", [lessonBlock, saveButton, closeAfterFailure, closeWithoutSaving]);
    },
  ),
  "c7-class-uuid": derive(REGISTER, {}, { path: `/teacher/classes/${CLASS_SUN_UUID}`, query: { tab: "calendar" } }, withUuidClass),
  "c7-teacher-payroll-unavailable": derive(C1_FIN_PAY_REP_SCREENS["c1-teacher-payroll"], {}, {}, withoutEarned),
  "c7-home-links-before": derive(HOME, { lessons: "soon" }),
  "c7-home-links-during": derive(HOME, { lessons: "mix" }),

  // ---- C8 TCH (R11-TEACHER) ----
  // Two marks tapped as a teacher would, nothing kept from earlier: the Save bar's "2 changes not saved", the two
  // "Changed" lines and "Discard changes" on its own line (R11 N5).
  "c8-register-marking": derive(REGISTER, {}, {}, undefined, () => {
    if (param("autosave") !== "0") autopilot("c8-register-marking", [markOf("Trần Gia Bảo", "Absent"), markOf("Vũ Ngọc Hà", "Excused")]);
  }),
  // Saved: the server answers, the sheet closes and the row says "Saved at"; then the row is opened again, so the sheet
  // itself shows a saved register ("Lesson held", "Saved at … from this device").
  "c8-register-saved-open": derive(REGISTER, { draft: "1", save: "ok" }, {}, undefined, () => {
    if (param("autosave") !== "0") autopilot("c8-register-saved-open", [saveButton, lessonRow("ses-c1-done")]);
  }),
  // Live engagement with its chips shown. Between lessons (R10 N5, N6): every chip still, its words the day's points;
  // Absent and Excused as the register draws them.
  "c8-hud-between": derive(REGISTER, {}, { path: `/teacher/classes/${CLASS_SUN}`, query: { tab: "calendar" } }, withSunMorning, () => {
    if (param("autosave") !== "0") autopilot("c8-hud-between", [showChildren]);
  }),
  // The class's second lesson of the day is running (R11 N6): the first lesson's takers (Nguyễn Hoàng Phương Thảo…, Lê
  // Minh Châu, Phạm Đức Duy, Đỗ Quang Huy) read "No activity yet this lesson" like the children with no point, not amber;
  // Hoàng Gia Khánh's point 2 minutes ago is hot.
  "c8-hud-second-lesson": derive(REGISTER, {}, { path: `/teacher/classes/${CLASS_SUN}`, query: { tab: "calendar" } }, withSunSecondLesson, () => {
    if (param("autosave") !== "0") autopilot("c8-hud-second-lesson", [showChildren]);
  }),

  // ---- C9 TCH (R12-TEACHER) ----
  // Two marks tapped, then "Discard changes": the question is open, naming the count; nothing is discarded (R12 N6).
  "c9-register-discard": derive(REGISTER, {}, {}, undefined, () => {
    if (param("autosave") !== "0") autopilot("c9-register-discard", [markOf("Trần Gia Bảo", "Absent"), markOf("Vũ Ngọc Hà", "Excused"), discardLink]);
  }),
  // The second lesson 20 minutes in (R12 N1): Hoàng Gia Khánh hot (2 min), Lê Minh Châu warm (7 min), Nguyễn Hoàng Phương
  // Thảo Nguyên Khánh Linh quiet (18 min, filled amber dot), and every child with no point yet quiet too (amber ring).
  "c9-hud-quiet": derive(REGISTER, {}, { path: `/teacher/classes/${CLASS_SUN}`, query: { tab: "calendar" } }, withSunQuietLesson, () => {
    if (param("autosave") !== "0") autopilot("c9-hud-quiet", [showChildren]);
  }),

  // ---- C10 TCH (R13-TEACHER) ----
  // R13 N2: the server REFUSES the save (403, its own sentence), then the sheet is closed keeping the marks: the attendance
  // page itself, uncovered, with that lesson's row saying "Not saved" and "Open the register" (not "Open and try again").
  // The sheet in the same state, before the close: c7-register-failed&fail=server.
  "c10-attendance-refused": derive(REGISTER, { draft: "1", fail: "server" }, {}, withFailingSave, () => {
    mountAppToaster();
    if (param("autosave") !== "0") autopilot("c10-attendance-refused", [saveButton, closeAfterFailure, closeWithoutSaving]);
  }),
  // R13 N6: most of the class took part lately; the quiet few (two with no point yet, one whose last was 18 minutes ago)
  // are amber and first; the key under the chips; the meter in its own data colour.
  "c10-hud-few-quiet": derive(REGISTER, {}, { path: `/teacher/classes/${CLASS_SUN}`, query: { tab: "calendar" } }, withSunFewQuiet, () => {
    if (param("autosave") !== "0") autopilot("c10-hud-few-quiet", [showChildren]);
  }),
  // R13 N1: the register of the lesson running now is only half taken: the unmarked children are neutral ("Not marked
  // yet"), never amber, and the sentence counts them.
  "c10-hud-register-not-taken": derive(REGISTER, {}, { path: `/teacher/classes/${CLASS_SUN}`, query: { tab: "calendar" } }, withSunRegisterNotTaken, () => {
    if (param("autosave") !== "0") autopilot("c10-hud-register-not-taken", [showChildren]);
  }),
  // R13 N7: a journal invitation about a child outside this teacher's classes (`?student=` names a child the page does not
  // list): "Not in your classes", said why, in place of "Choose a student".
  "c10-journal-outside-child": { ...C1_TCH_PAGES_SCREENS["c1-journal-link"], query: { student: "kid-c10-elsewhere" } },

  // ---- C11 TCH (R14-TEACHER) ----
  // R14 N2: the keyboard focus on a row. "Later today" has one row (Moonbeam Movers): its ring was cut entirely.
  "c11-attendance-focus-later": derive(ATTENDANCE, {}, {}, undefined, () => {
    focusWhenDrawn("attendance-later-row", attendanceRow("ses-c1-soon"));
  }),
  // ...and the first of the two "Needs you" rows (the finished Sunflowers lesson).
  "c11-attendance-focus-needs": derive(ATTENDANCE, {}, {}, undefined, () => {
    focusWhenDrawn("attendance-needs-row", attendanceRow("ses-c1-done"));
  }),
  // R14 N4: two children marked here: one green, one amber (the small-class rule); the unmarked wear "Not marked".
  "c11-hud-two-here": derive(REGISTER, {}, { path: `/teacher/classes/${CLASS_SUN}`, query: { tab: "calendar" } }, withSunTwoHere, () => {
    if (param("autosave") !== "0") autopilot("c11-hud-two-here", [showChildren]);
  }),
  // R14 N7: the invitation's child outside the teacher's classes, with the journal the teacher was invited to listed.
  "c11-journal-invited-outside": derive(C1_TCH_PAGES_SCREENS["c1-journal-link"], {}, { query: { student: OUTSIDE_KID } }, withInvitedJournal),
};

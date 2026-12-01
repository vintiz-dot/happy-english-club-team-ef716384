// Aurelia C6 LI (R9-LI-AUTH): the states R9 could not see, each CAPTURED AT FIRST PAINT. R9's c5li-record-jump and
// c5li-report-refused-approve came out as one blank image: those screens scrolled themselves on arrival (scrollIntoView),
// and the capture did not follow. Here nothing scrolls: the page is LIFTED instead (a negative top margin on #root, the
// window and <main> stay at 0), so the state is on the first screen whatever the capture tool does with scrolling. Sticky
// parts resolve as they would after a real scroll (the shell's phone header stays at the top; the phone approval bar
// pins to the bottom once Layout's <main> is no longer a scroll container, which is the point of capturing it).
//
// When everything is in place the page sets <html data-preview-ready>. Built on the c1li / c5li screens: the same
// made-up school, teacher, lesson and children; nobody here is real.
//
// The Report region (/teacher/lesson-report/ses-lr-1?view=report):
//   c6li-report-refused-approve    Approve, refused, "Not yet": the Approve and share section on the first screen (the
//                                  error with Details, no retry of its own; the strip above says "See why")
//   c6li-report-rebuilt            approved yesterday, the draft rebuilt this morning: "Rebuilt since it was approved:
//                                  approve again to share it", never the green "Approved" (R9 Minor 1)
//   c6li-phone-bar                 PHONE (390 x 844): mid-draft ("Objectives" at the top): the approval bar pinned to the
//                                  bottom with Approve, the classroom-tools tab above it (R9 Major 1; 768 x 1024 too)
//   c6li-phone-bar-problems        the same with two things to fix: "2 to fix" in warn (not red) + Show me
//   c6li-phone-bar-refused         the same after a refusal: "Not approved yet" + Try again
//   c6li-go-to-approve             PHONE: "Go to Approve" pressed on the strip: the Approve section and the bar under it
// The lesson's recording and processing:
//   c6li-record-jump               Recording, "What was recorded" at the top of the first screen (no blank paper)
//   c6li-processing-saved-privacy  Processing, the "Where the audio goes" line in view: where + the 3-hour deletion
//   c6li-processing-waiting-privacy                                          all three, each with its condition
//   c6li-processing-stopped-privacy  a stopped recording: a stop mark, "Recording in class: stopped", only the no-report line
//   c6li-processing-off-privacy                                              the class switched off: the no-report line
//   c6li-processing-deleted-privacy                                          only where the audio went
//   c6li-processing-retry          the office (admin) on a lesson whose last run failed: "Now: the last attempt did not
//                                  finish: it took too long." (the run's code in words, R9 Minor 5)
//
// Parameters, on these screens and on ANY other preview screen:
//   &lift=<element id> | @audio-privacy | h:<heading words> | scroll | none   what to bring to the first screen instead
//                     ("scroll": whatever the page scrolled to by itself, as a lift); &place=<0..1> where on the screen
//                     it lands (a share of the screen's height below the shell's header; default 0). On another screen
//                     the lift waits 2.5 s, so that screen's own presses and scrolls run first.
// Every screen takes &theme=dark and the phone frame: /phone.html?w=390&h=844&q=screen%3Dc6li-phone-bar.
import { iso, params } from "../helpers";
import { C1LI_SCREENS } from "./c1li";
import type { DbPart, ScreenDef } from "./types";

const SCREEN = params.get("screen") ?? "";

/** The fixture parameters each screen stands for, set before any fixture reads them (a URL parameter still wins). */
const PRESETS: Record<string, Record<string, string>> = {
  "c6li-report-refused-approve": { report: "ready", approve: "refuse" },
  "c6li-report-rebuilt": { report: "approved" },
  "c6li-phone-bar": { report: "ready" },
  "c6li-phone-bar-problems": { report: "problems" },
  "c6li-phone-bar-refused": { report: "ready", approve: "refuse" },
  "c6li-go-to-approve": { report: "ready" },
  "c6li-record-jump": { case: "audio" },
  "c6li-processing-saved-privacy": { case: "audio" },
  "c6li-processing-waiting-privacy": { case: "processing" },
  "c6li-processing-stopped-privacy": { case: "failed" },
  "c6li-processing-off-privacy": { case: "processing" },
  "c6li-processing-deleted-privacy": { case: "deleted" },
  "c6li-processing-retry": { case: "processing", viewer: "admin" },
};
for (const [k, v] of Object.entries(PRESETS[SCREEN] ?? {})) if (!params.has(k)) params.set(k, v);

const lesson = C1LI_SCREENS["c1li-lesson"];
const TEACHER = "Cô Trần Thu Hà";

/** The lesson workspace on one region (as its own teacher), its fixture changed by `change`. */
function lessonScreen(view: string, change?: (p: DbPart) => DbPart, extra: Partial<ScreenDef> = {}): ScreenDef {
  return {
    role: "teacher",
    path: lesson.path,
    name: TEACHER,
    query: { view },
    build: () => (change ? change(lesson.build()) : lesson.build()),
    ...extra,
  };
}

const withTables = (fn: (t: Record<string, any[]>) => void) => (p: DbPart): DbPart => {
  const tables = { ...(p.tables ?? {}) };
  fn(tables);
  return { ...p, tables };
};
/** The draft was rebuilt this morning, after yesterday evening's approval. */
const rebuiltToday = withTables((t) => {
  t.lesson_report_drafts = (t.lesson_report_drafts ?? []).map((d) => ({ ...d, run: 2, started_at: iso(0, 8), finished_at: iso(0, 9) }));
});
/** The lesson's class as the teacher's pilot classes list it, switched OFF (lesson_monitor_my_classes' own shape). */
const classSwitchedOff = (p: DbPart): DbPart => ({
  ...p,
  rpcs: {
    ...(p.rpcs ?? {}),
    lesson_monitor_my_classes: () => [{ class_id: "cls-t2", class_name: "Flyers Comets", enabled: false, starts_on: null, ends_on: null }],
  },
});
/** The last processing run failed (the office reads the run log): its code is error_timeouterror. */
const runTimedOut = withTables((t) => {
  t.lesson_monitor_runs = (t.lesson_monitor_runs ?? []).map((r) => ({ ...r, outcome: "failed", reason: "error_timeouterror", audio_seconds: null, processing_seconds: null }));
});

export const C6LI_SCREENS: Record<string, ScreenDef> = {
  "c6li-report-refused-approve": lessonScreen("report"),
  "c6li-report-rebuilt": lessonScreen("report", rebuiltToday),
  "c6li-phone-bar": lessonScreen("report"),
  "c6li-phone-bar-problems": lessonScreen("report"),
  "c6li-phone-bar-refused": lessonScreen("report"),
  "c6li-go-to-approve": lessonScreen("report"),
  "c6li-record-jump": lessonScreen("recording"),
  "c6li-processing-saved-privacy": lessonScreen("processing"),
  "c6li-processing-waiting-privacy": lessonScreen("processing"),
  "c6li-processing-stopped-privacy": lessonScreen("processing"),
  "c6li-processing-off-privacy": lessonScreen("processing", classSwitchedOff),
  "c6li-processing-deleted-privacy": lessonScreen("processing"),
  "c6li-processing-retry": lessonScreen("processing", runTimedOut, { role: "admin", name: "Cô Nguyễn Thị Lan (admin)" }),
};

// ---- the presses a state needs, then the lift --------------------------------------------------------------------
type Step =
  /** Press the visible, enabled button whose own words are `press` (inside `within` when given). */
  | { press: string; within?: string }
  /** Wait until the page says `waitText`. */
  | { waitText: string }
  /** Wait until an element matches `waitFor`. */
  | { waitFor: string }
  /** Wait this many milliseconds (the page's own smooth jump, a toast). */
  | { pause: number };

/** What to bring to the first screen: an element id, a selector ("@" + data attribute), a heading's words, or the scroll. */
type Lift = { id: string } | { attr: string } | { heading: string } | "scroll" | "none";

interface Plan { steps: Step[]; lift: Lift; at?: number }

const DIALOG = '[role="alertdialog"]';
const REFUSED: Step[] = [
  { press: "Approve and share with families" }, { press: "Approve and share", within: DIALOG }, { waitText: "It did not work." },
  { press: "Not yet", within: DIALOG }, { pause: 300 },
];
const PRIVACY: Plan = { steps: [{ waitFor: "[data-audio-privacy]" }, { pause: 400 }], lift: { attr: "data-audio-privacy" }, at: 0.45 };

const PLANS: Record<string, Plan> = {
  "c6li-report-refused-approve": { steps: REFUSED, lift: { id: "lr-approve" } },
  "c6li-report-rebuilt": { steps: [{ waitText: "Rebuilt since it was approved" }], lift: "none" },
  "c6li-phone-bar": { steps: [{ waitFor: "#lr-objectives" }, { pause: 400 }], lift: { id: "lr-objectives" } },
  "c6li-phone-bar-problems": { steps: [{ waitFor: "#lr-objectives" }, { pause: 400 }], lift: { id: "lr-objectives" } },
  "c6li-phone-bar-refused": { steps: REFUSED, lift: { id: "lr-objectives" } },
  // The page's own jump (scrollIntoView, then focus on the heading) becomes a lift.
  "c6li-go-to-approve": { steps: [{ waitText: "Ready to approve" }, { press: "Go to Approve" }, { pause: 600 }], lift: "scroll" },
  "c6li-record-jump": { steps: [{ waitText: "What was recorded" }, { pause: 400 }], lift: { heading: "What was recorded" } },
  "c6li-processing-saved-privacy": PRIVACY,
  "c6li-processing-waiting-privacy": PRIVACY,
  "c6li-processing-stopped-privacy": PRIVACY,
  "c6li-processing-off-privacy": PRIVACY,
  "c6li-processing-deleted-privacy": PRIVACY,
  "c6li-processing-retry": { steps: [{ waitText: "The last attempt did not finish" }], lift: "none" },
};

/** `&lift=` as a Lift; null when not given. */
function liftParam(raw: string | null): Lift | null {
  if (raw === null || raw === "") return null;
  if (raw === "scroll" || raw === "none") return raw;
  if (raw.startsWith("@")) return { attr: raw.slice(1) };
  if (raw.startsWith("h:")) return { heading: raw.slice(2) };
  return { id: raw };
}

const visible = (el: Element) => el.getClientRects().length > 0;

function act(step: Step): boolean {
  if ("press" in step) {
    const root: ParentNode = step.within ? document.querySelector(step.within) ?? document.createElement("div") : document;
    const button = Array.from(root.querySelectorAll<HTMLButtonElement>("button"))
      .find((b) => b.textContent?.trim() === step.press && !b.disabled && visible(b));
    if (!button) return false;
    button.click();
    return true;
  }
  if ("waitText" in step) return document.body.textContent?.includes(step.waitText) ?? false;
  if ("waitFor" in step) return !!document.querySelector(step.waitFor);
  return true; // pause: timed by the runner
}

function targetOf(lift: Lift): HTMLElement | null {
  if (lift === "scroll" || lift === "none") return null;
  if ("id" in lift) return document.getElementById(lift.id);
  if ("attr" in lift) return document.querySelector<HTMLElement>(`[${lift.attr}]`);
  return Array.from(document.querySelectorAll<HTMLElement>("h1, h2, h3")).find((h) => h.textContent?.trim() === lift.heading) ?? null;
}

const rootEl = () => document.getElementById("root");
const mainEl = () => document.querySelector<HTMLElement>("main");
const liftNow = () => Number(rootEl()?.dataset.previewLift ?? 0) || 0;

function setLift(px: number) {
  const root = rootEl();
  if (!root) return;
  const n = Math.max(0, Math.round(px));
  root.style.marginTop = n ? `${-n}px` : "";
  root.dataset.previewLift = String(n);
}

/** Everything back at 0: the window, <main> (a scroll container until Layout's change lands). */
function unscroll() {
  window.scrollTo(0, 0);
  const main = mainEl();
  if (main) main.scrollTop = 0;
}

/** The bottom of whatever stays fixed or sticky at the top of the screen (the shell's phone header), in px. */
function topClearance(): number {
  const x = Math.round(document.documentElement.clientWidth * 0.6);
  let bottom = 0;
  for (const el of document.elementsFromPoint(x, 2)) {
    for (let n: Element | null = el; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
      const pos = getComputedStyle(n).position;
      if (pos === "fixed" || pos === "sticky") { bottom = Math.max(bottom, n.getBoundingClientRect().bottom); break; }
    }
  }
  return bottom;
}

/** Bring `lift` onto the first screen with nothing scrolled. True when done. */
function doLift(lift: Lift, at: number): boolean {
  if (lift === "none") { unscroll(); return true; }
  if (lift === "scroll") {
    const main = mainEl();
    const moved = window.scrollY + (main?.scrollTop ?? 0);
    unscroll();
    setLift(liftNow() + moved);
    return true;
  }
  const el = targetOf(lift);
  if (!el || !visible(el)) return false;
  setLift(0);
  unscroll();
  const clear = topClearance();
  const room = window.innerHeight - clear;
  setLift(el.getBoundingClientRect().top - clear - 16 - Math.max(0, Math.min(1, at)) * room);
  return true;
}

function finish() {
  // Anything that measures on scroll or resize (the classroom-tools tab rises above a bar along the bottom) measures again.
  window.dispatchEvent(new Event("resize"));
  window.dispatchEvent(new Event("scroll"));
  document.documentElement.setAttribute("data-preview-ready", "");
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  const own = PLANS[SCREEN] ?? null;
  const asked = liftParam(params.get("lift"));
  // `&place=`, not `&at=`: c4li / c5li / c5fam already read `&at=<element id>` as their own scroll target.
  const placeParam = Number(params.get("place"));
  const at = params.has("place") && Number.isFinite(placeParam) ? placeParam : own?.at ?? 0;
  // Another screen's own presses and scrolls run first (c4li / c5li tick every 150 ms): wait for them before lifting.
  const plan: Plan | null = own
    ? { ...own, lift: asked ?? own.lift }
    : asked ? { steps: [{ pause: 2500 }], lift: asked } : null;
  if (plan) {
    let i = 0;
    let pausedUntil = 0;
    let lifted = false;
    const started = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      if (now < pausedUntil) return;
      if (i < plan.steps.length) {
        const step = plan.steps[i];
        if ("pause" in step) { pausedUntil = now + step.pause; i++; return; }
        if (act(step)) i++;
      } else if (!lifted) {
        lifted = doLift(plan.lift, at);
        if (lifted) {
          // Once more a moment later: a late layout change (an image, a font) or a jump the page made after the steps.
          window.setTimeout(() => { if (plan.lift === "scroll") doLift("scroll", at); else doLift(plan.lift, at); finish(); }, 300);
          window.clearInterval(timer);
          return;
        }
      }
      if (now - started > 15_000) {
        window.clearInterval(timer);
        console.error(`[preview:${SCREEN}] could not ${i < plan.steps.length ? `do step ${i + 1}: ${JSON.stringify(plan.steps[i])}` : `lift to ${JSON.stringify(plan.lift)}`}`);
      }
    }, 150);
  }
}

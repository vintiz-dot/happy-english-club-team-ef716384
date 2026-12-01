/**
 * Classroom tools — one panel, every tool on it.
 *
 * This used to be eleven tabs in a 384px drawer. Two problems with that,
 * both of them things a teacher hit every lesson: you could only see one
 * tool at a time (the timer disappeared the moment you went to pick a
 * name), and the tab strip itself was a horizontally scrolling row of
 * 9px labels, which is not a target you hit while facing a class.
 *
 * Now it is a wide sheet with every tool laid out as a card. The jump bar
 * at the top scrolls to one; nothing hides anything else. The tools that
 * need data wait until they are nearly on screen (see Deferred) so
 * opening the panel does not fire eight queries at once.
 */
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  Bell,
  Bot,
  ClipboardCheck,
  CircleDollarSign,
  Dices,
  Disc3,
  HelpCircle,
  LayoutGrid,
  Mic,
  Music4,
  TrafficCone,
  Timer as TimerIcon,
  Trophy,
  Users,
  Volume2,
  type LucideIcon,
} from "lucide-react";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { AssistantChat } from "@/components/chat/AssistantChat";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { lazyRetry } from "@/lib/lazyRetry";
import { useTimer } from "@/contexts/TimerContext";
import { useNoiseMeter } from "@/contexts/NoiseMeterContext";
import { OPEN_VOICE_TOOL_EVENT, useVoiceAward } from "@/contexts/VoiceAwardContext";
import { useMotionLevel } from "@/components/fx/motion";

// Each tool is its own chunk: it loads when the panel renders it, not on
// every page the launcher sits on. lazyRetry retries once after a deploy.
const VisualTimer = lazyRetry(() => import("./VisualTimer").then((m) => ({ default: m.VisualTimer })));
const WheelSpinner = lazyRetry(() => import("./WheelSpinner").then((m) => ({ default: m.WheelSpinner })));
const NoiseMeter = lazyRetry(() => import("./NoiseMeter").then((m) => ({ default: m.NoiseMeter })));
const FocusChime = lazyRetry(() => import("./FocusChime").then((m) => ({ default: m.FocusChime })));
const TeamMaker = lazyRetry(() => import("./TeamMaker").then((m) => ({ default: m.TeamMaker })));
const DiceRoller = lazyRetry(() => import("./DiceRoller").then((m) => ({ default: m.DiceRoller })));
const TrafficLight = lazyRetry(() => import("./TrafficLight").then((m) => ({ default: m.TrafficLight })));
const RandomPicker = lazyRetry(() => import("./RandomPicker").then((m) => ({ default: m.RandomPicker })));
const CoinFlip = lazyRetry(() => import("./RandomPicker").then((m) => ({ default: m.CoinFlip })));
const AttendanceTool = lazyRetry(() => import("./AttendanceTool").then((m) => ({ default: m.AttendanceTool })));
const LeaderboardTool = lazyRetry(() => import("./LeaderboardTool").then((m) => ({ default: m.LeaderboardTool })));
const VoiceAwardTool = lazyRetry(() => import("./VoiceAwardTool").then((m) => ({ default: m.VoiceAwardTool })));
const BackgroundMusic = lazyRetry(() => import("./BackgroundMusic").then((m) => ({ default: m.BackgroundMusic })));
import { Deferred } from "./studio/Deferred";
import { ClassScreenContainerContext, keepOpenForClassScreen } from "./studio/ClassScreen";
import {
  ToolCard,
} from "./studio/StudioKit";

interface ToolEntry {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Data-backed tools wait until they are nearly in view. */
  defer?: boolean;
  wide?: boolean;
  render: () => JSX.Element;
}

const TOOLS: ToolEntry[] = [
  { id: "timer", label: "Timer", icon: TimerIcon, render: () => <VisualTimer /> },
  { id: "dice", label: "Dice", icon: Dices, render: () => <DiceRoller /> },
  { id: "number", label: "Pick a number", icon: HelpCircle, render: () => <RandomPicker /> },
  { id: "music", label: "Music", icon: Music4, render: () => <BackgroundMusic /> },
  { id: "spinner", label: "Spinner", icon: Disc3, render: () => <WheelSpinner /> },
  { id: "coin", label: "Coin", icon: CircleDollarSign, render: () => <CoinFlip /> },
  { id: "voice", label: "Voice level", icon: TrafficCone, render: () => <TrafficLight /> },
  { id: "chime", label: "Chime", icon: Bell, render: () => <FocusChime /> },
  { id: "noise", label: "Noise meter", icon: Volume2, render: () => <NoiseMeter /> },
  { id: "voiceaward", label: "Voice points", icon: Mic, wide: true, render: () => <VoiceAwardTool /> },
  { id: "teams", label: "Team maker", icon: Users, wide: true, defer: true, render: () => <TeamMaker /> },
  {
    id: "attendance",
    label: "Attendance",
    icon: ClipboardCheck,
    wide: true,
    defer: true,
    render: () => <AttendanceTool />,
  },
  {
    id: "board",
    label: "Board",
    icon: Trophy,
    wide: true,
    defer: true,
    render: () => <LeaderboardTool />,
  },
  {
    id: "assistant",
    label: "Ask AI",
    icon: Bot,
    wide: true,
    defer: true,
    render: () => <AssistantTool />,
  },
];

/** Admins open the assistant from here too, and it answers for the whole school. */
function AssistantTool() {
  const { role } = useAuth();
  return (
    <ToolCard
      icon={Bot}
      tone="lilac"
      title="Ask AI"
      description={
        role === "admin"
          ? "Any student, class, lesson or tuition balance in the school."
          : "Lesson ideas, quick explanations, anything about your own classes."
      }
      wide
    >
      <div className="h-[420px] overflow-hidden rounded-hec-md border border-hec-line bg-hec-raised p-4">
        <AssistantChat className="h-full" />
      </div>
    </ToolCard>
  );
}

function formatCompact(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

// C4 TCH (R7 N4): where the button sits so that it never covers content or a control.
//  1. It is an EDGE TAB (44 x 56 px), flush to the right edge, not a round button. It is wider than a page's 16 px
//     gutter, so it may cover up to 28 px of a wide page's content column and 12 px of a phone's (32 px gutter),
//     never a control: measure() below finds anything pressable under it and slides the tab off it.
//  2. It rises above a fixed or sticky bar at the bottom of the screen (the phone approval bar, a Save bar, the
//     family bottom bar): any such bar found under it, or any element a page marks with data-tools-clear.
//  3. It slides up, a lesser step at a time, off any link, button or field it would sit on (arrival, resize,
//     scrolling that has stopped). It never moves while a dialog is open.
//  4. Where no tool is used (payroll, tuition, finance, reports) it peeks 24 px from the edge, from every width,
//     and comes out on hover, focus or when a tool is live.
// Always reachable: a visible tab at every width; the keyboard brings it fully back. Transform only, 140 ms.
// R8 N2: 44 px wide, the contract's target. clearAt below proves nothing pressable is under it, plus a 4 px margin to
// its left (C6 R9 N8: this comment used to say the extra width is the page's own gutter; it is not, on a phone).
const TAB_W = 44;
const TAB_PEEK = 24;
const TAB_MARGIN = 4;
const TAB_H = 56;
const DODGE_STEP = 72;
const DODGE_STEPS = 4;
const CONTROL =
  'a[href],button,input,select,textarea,summary,[role="button"],[role="link"],[role="tab"],[role="menuitem"],[role="switch"],[role="checkbox"],[role="radio"]';
const NOT_PAGE = '[role="dialog"],[data-radix-popper-content-wrapper],[data-sonner-toaster]';

interface Place {
  /** px above the resting place (a bottom bar's height). */
  lift: number;
  /** px further up, off a control. */
  dodge: number;
  /** Nowhere clear: peek from the edge instead. */
  blocked: boolean;
}
const IN_PLACE: Place = { lift: 0, dodge: 0, blocked: false };

/** The place for the tab right now. Pure reads; any failure leaves it where it was. */
export function measurePlace(btn: HTMLElement | null): Place | null {
  if (typeof window === "undefined" || typeof document.elementsFromPoint !== "function") return null;
  // A modal is open: its scrim covers the button, and the page behind it is not what the tab sits on.
  if (document.querySelector('[role="dialog"][data-state="open"]')) return null;
  const vh = window.innerHeight;
  // The layout viewport without a scrollbar: the tab is fixed against it.
  const vw = document.documentElement.clientWidth || window.innerWidth;
  const baseBottom = btn ? Number.parseFloat(getComputedStyle(btn).bottom) || 16 : 16;
  const mine = (el: Element) => !!btn && (el === btn || btn.contains(el));
  // 2. A bar along the bottom edge.
  let lift = 0;
  const barOf = (el: Element | null) => {
    for (let n: Element | null = el; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
      if (mine(n) || n.matches(NOT_PAGE)) return;
      const pos = getComputedStyle(n).position;
      if (pos !== "fixed" && pos !== "sticky") continue;
      const r = n.getBoundingClientRect();
      if (r.bottom >= vh - 2 && r.height <= vh * 0.4 && r.width >= vw * 0.5) lift = Math.max(lift, Math.round(vh - r.top));
      return;
    }
  };
  for (const x of [vw / 2, vw - 8]) for (const el of document.elementsFromPoint(x, vh - 6)) barOf(el);
  for (const el of Array.from(document.querySelectorAll<HTMLElement>("[data-tools-clear]"))) {
    const r = el.getBoundingClientRect();
    if (r.height > 0 && r.bottom >= vh - 2 && r.top < vh) lift = Math.max(lift, Math.round(vh - r.top));
  }
  // 3. Off every control: the first of a few places up the edge where nothing to press is underneath.
  const clearAt = (up: number) => {
    const bottom = vh - baseBottom - up;
    for (let k = 0; k < 5; k++) {
      const y = bottom - 4 - k * ((TAB_H - 8) / 4);
      if (y < 60) return false;
      for (const x of [vw - TAB_W - TAB_MARGIN, vw - TAB_W + 3, vw - 3]) {
        for (const el of document.elementsFromPoint(x, y)) {
          if (mine(el) || el.closest(NOT_PAGE)) continue;
          if (el.closest(CONTROL)) return false;
        }
      }
    }
    return true;
  };
  for (let i = 0; i <= DODGE_STEPS; i++) {
    if (clearAt(lift + i * DODGE_STEP)) return { lift, dodge: i * DODGE_STEP, blocked: false };
  }
  return { lift, dodge: 0, blocked: true };
}

export function ClassroomToolsLauncher() {
  const [open, setOpen] = useState(false);
  const { running, alarming, remaining, dismiss } = useTimer();
  const { status: noiseStatus, level: noiseLevel } = useNoiseMeter();
  const noiseLive = noiseStatus === "running";
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [panelEl, setPanelEl] = useState<HTMLDivElement | null>(null);
  // DESIGN_SYSTEM s.10: the one focus ring (listed routes only).
  const FOCUS =
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

  const jumpTo = useCallback((id: string) => {
    const el = scrollRef.current?.querySelector<HTMLElement>(`[data-tool="${id}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  // Voice points: staff only; the status pill opens the panel on it.
  const { allowed: voiceAllowed } = useVoiceAward();
  const tools = voiceAllowed ? TOOLS : TOOLS.filter((t) => t.id !== "voiceaward");
  useEffect(() => {
    const h = () => {
      setOpen(true);
      window.setTimeout(() => jumpTo("voiceaward"), 300);
    };
    window.addEventListener(OPEN_VOICE_TOOL_EVENT, h);
    return () => window.removeEventListener(OPEN_VOICE_TOOL_EVENT, h);
  }, [jumpTo]);

  // A ringing timer opens the panel on the timer, wherever the teacher is.
  useEffect(() => {
    if (!alarming) return;
    setOpen(true);
    const t = window.setTimeout(() => jumpTo("timer"), 260);
    return () => window.clearTimeout(t);
  }, [alarming, jumpTo]);

  // C2 TCH (R5 Minor 9): on a phone the round button sat over whatever was at the bottom right (a row's action, a
  // figure, the grading count). Below md it now steps out of the way while the page scrolls DOWN and comes back the
  // moment it scrolls up, near the top, or at the end (where the page's own bottom padding already keeps the last
  // row clear of it). Never while the timer runs or rings or the noise meter listens (its badge is the news), never
  // while the panel is open, and a keyboard focus brings it back. Only the page's own scrolling counts, not a
  // sheet's or a dialog's. Transform only, 140 ms, none at reduced motion or motion Off.
  const motionLevel = useMotionLevel();
  const [tucked, setTucked] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const phone = window.matchMedia("(max-width: 767.98px)");
    const lastTop = new WeakMap<Element, number>();
    const onScroll = (e: Event) => {
      if (!phone.matches) {
        setTucked(false);
        return;
      }
      const target = e.target;
      const el = target === document ? document.scrollingElement : target instanceof Element ? target : null;
      // The page itself only: the document, or the layout's <main> (which scrolls on its own). Never a menu, an
      // inner list or a dialog, which could leave the button tucked on a page that cannot scroll back up.
      if (!el || (el !== document.scrollingElement && el.tagName !== "MAIN") || el.closest('[role="dialog"]')) return;
      const top = el.scrollTop;
      const before = lastTop.get(el) ?? top;
      lastTop.set(el, top);
      const nearEnd = el.scrollHeight - el.clientHeight - top < 96;
      if (top < 24 || nearEnd) setTucked(false);
      else if (top - before > 4) setTucked(true);
      else if (before - top > 4) setTucked(false);
    };
    // C4 review: tucked on a phone, then the window widens without a scroll: it must come back.
    const onWidth = () => {
      if (!phone.matches) setTucked(false);
    };
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    phone.addEventListener?.("change", onWidth);
    return () => {
      window.removeEventListener("scroll", onScroll, { capture: true });
      phone.removeEventListener?.("change", onWidth);
    };
  }, []);
  // Money pages (payroll, finance, tuition, reports) hold right-aligned amounts, and no classroom tool is used
  // there: the tab peeks from the edge at every width unless a tool is live (R7 N4: it covered money from 768 px).
  const location = useLocation();
  const tab = new URLSearchParams(location.search).get("tab");
  const moneyPage = location.pathname.startsWith("/teacher/payroll") || location.pathname.startsWith("/tuition")
    || (location.pathname === "/admin" && (tab === "finance" || tab === "payroll" || tab === "reports" || tab === "tuition"));
  const [hasFocus, setHasFocus] = useState(false);
  const [hovering, setHovering] = useState(false);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const [place, setPlace] = useState<Place>(IN_PLACE);
  // Measured again when the route changes (the page settles over a second), on resize, once scrolling has stopped
  // and when the page's content column changes size (a bar or a control that arrives late moves it). No interval
  // (R8 N2) and no watch on every DOM change (R9 N8: a page that adds and removes nodes all the time, a meter, a
  // list, would have been measured four times a second). Cache reads only, no write.
  useEffect(() => {
    let timer: number | undefined;
    const run = () => {
      try {
        const next = measurePlace(btnRef.current);
        if (next) setPlace((prev) => (prev.lift === next.lift && prev.dodge === next.dodge && prev.blocked === next.blocked ? prev : next));
      } catch {
        /* leave it where it is */
      }
    };
    const soon = (ms: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(run, ms);
    };
    const first = [150, 700, 1600].map((ms) => window.setTimeout(run, ms));
    const onScroll = () => soon(160);
    // The content column's size, at most one measure per 400 ms (the first change sets the timer, later ones within it
    // add nothing). Bars outside <main> are fixed to the screen: the route change and the resize find them.
    let changed: number | undefined;
    const column = document.querySelector("main") ?? document.body;
    const observer = typeof ResizeObserver === "function"
      ? new ResizeObserver(() => {
          if (changed !== undefined) return;
          changed = window.setTimeout(() => {
            changed = undefined;
            run();
          }, 400);
        })
      : null;
    // <main> keeps its own box while its page grows, so its direct children (the page, its wrappers) are watched too.
    observer?.observe(column);
    Array.from(column.children).slice(0, 8).forEach((child) => observer?.observe(child));
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    phone.addEventListener?.("change", onWidth);
    return () => {
      window.removeEventListener("scroll", onScroll, { capture: true });
      phone.removeEventListener?.("change", onWidth);
    };
  }, []);
  // Money pages (payroll, finance, tuition, reports) hold right-aligned amounts, and no classroom tool is used
  // there: the tab peeks from the edge at every width unless a tool is live (R7 N4: it covered money from 768 px).
  const location = useLocation();
  const tab = new URLSearchParams(location.search).get("tab");
  const moneyPage = location.pathname.startsWith("/teacher/payroll") || location.pathname.startsWith("/tuition")
    || (location.pathname === "/admin" && (tab === "finance" || tab === "payroll" || tab === "reports" || tab === "tuition"));
  const [hasFocus, setHasFocus] = useState(false);
  const [hovering, setHovering] = useState(false);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const [place, setPlace] = useState<Place>(IN_PLACE);
  // Measured again when the route changes (the page settles over a second), on resize, once scrolling has stopped
  // and when the page's content column changes size (a bar or a control that arrives late moves it). No interval
  // (R8 N2) and no watch on every DOM change (R9 N8: a page that adds and removes nodes all the time, a meter, a
  // list, would have been measured four times a second). Cache reads only, no write.
  useEffect(() => {
    let timer: number | undefined;
    const run = () => {
      try {
        const next = measurePlace(btnRef.current);
        if (next) setPlace((prev) => (prev.lift === next.lift && prev.dodge === next.dodge && prev.blocked === next.blocked ? prev : next));
      } catch {
        /* leave it where it is */
      }
    };
    const soon = (ms: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(run, ms);
    };
    const first = [150, 700, 1600].map((ms) => window.setTimeout(run, ms));
    const onScroll = () => soon(160);
    // The page's own additions and removals, at most one measure per 400 ms (the first change sets the timer, later
    // ones within it add nothing); the tab's own changes and the toasts are not the page.
    let changed: number | undefined;
    const observer = typeof MutationObserver === "function"
      ? new MutationObserver((records) => {
          if (changed !== undefined) return;
          const mine = (n: Node | null) => {
            const el = n instanceof Element ? n : n?.parentElement ?? null;
            return !!el && (!!btnRef.current?.contains(el) || !!el.closest(NOT_PAGE));
          };
          if (records.every((r) => mine(r.target))) return;
          changed = window.setTimeout(() => {
            changed = undefined;
            run();
          }, 400);
        })
      : null;
    observer?.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      first.forEach((t) => window.clearTimeout(t));
      observer?.disconnect();
      window.clearTimeout(changed);
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", onScroll);
    };
  }, [location.pathname, location.search, open]);
  const live = alarming || running || noiseLive;
  const peek = (moneyPage || place.blocked) && !hasFocus && !hovering && !open && !live;
  const up = place.lift + place.dodge;
  // Below md the tab also goes off the bottom while the page scrolls down (above).
  const transform = tucked && !hasFocus && !open && !live
    ? "translateY(calc(100% + 2rem))"
    : `translate(${peek ? TAB_W - TAB_PEEK : 0}px, ${-up}px)`;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        data-classroom-tools-tab
        onClick={() => {
          // While ringing, the button is a stop button — the fastest way
          // to silence it is the thing already under your thumb.
          if (alarming) {
            dismiss();
            return;
          }
          setOpen(true);
        }}
        aria-label={alarming ? "Stop the timer alarm" : "Open classroom tools"}
        onFocus={() => { setTucked(false); setHasFocus(true); }}
        onBlur={() => setHasFocus(false)}
        onPointerEnter={() => setHovering(true)}
        onPointerLeave={() => setHovering(false)}
        style={{ transform, bottom: "calc(1rem + env(safe-area-inset-bottom, 0px))" }}
        className={cn(
          // An edge tab (see the note above measurePlace). Ink, no hover zoom, no bounce: a ringing alarm is the
          // danger fill and the bell icon (and the label says "Stop the timer alarm").
          "fixed right-0 z-40 [body:has([data-deck-player])_&]:z-[60] grid h-14 w-11 place-items-center rounded-l-2xl shadow-hec-2 transition-[color,background-color,transform] duration-hec-hover ease-hec motion-reduce:transition-none",
          motionLevel === "off" && "transition-none",
          FOCUS,
          alarming
            ? "bg-hec-danger-fill text-hec-on-danger shadow-hec-3 hover:bg-hec-danger-fill/90"
            : "bg-hec-action text-hec-on-action hover:bg-hec-action/90",
        )}
      >
        {alarming ? (
          <Bell className="h-5 w-5" aria-hidden />
        ) : (
          <LayoutGrid className="h-5 w-5" strokeWidth={2.2} aria-hidden />
        )}

        {running && !alarming && (
          <span className="pointer-events-none absolute -left-9 top-0 min-w-9 rounded-full border border-hec-line bg-hec-raised px-2 py-1 text-hec-caption font-semibold leading-none tabular-nums text-hec-ink shadow-hec-1">
            {formatCompact(remaining)}
          </span>
        )}

        {noiseLive && !alarming && !running && (
          <span
            className={cn(
              // Loud is a caution (warn), never a pulse.
              "pointer-events-none absolute -left-8 bottom-0 min-w-8 rounded-full border px-2 py-1 text-hec-caption font-semibold leading-none tabular-nums shadow-hec-1",
              noiseLevel > 65
                ? "border-hec-warn/30 bg-hec-warn-tint text-hec-warn"
                : "border-hec-line bg-hec-raised text-hec-ink",
            )}
          >
            {noiseLevel}
          </span>
        )}
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          ref={setPanelEl}
          side="right"
          onInteractOutside={keepOpenForClassScreen}
          onPointerDownOutside={keepOpenForClassScreen}
          onFocusOutside={keepOpenForClassScreen}
          className="flex w-full flex-col gap-0 border-l border-hec-line bg-hec-paper p-0 text-hec-ink sm:max-w-[min(100vw-2rem,82rem)]"
        >
          <ClassScreenContainerContext.Provider value={panelEl}>
          <header className="shrink-0 border-b border-hec-line bg-hec-surface px-4 pb-3 pt-4 sm:px-8">
            <div className="flex items-start justify-between gap-3 pr-10">
              <div className="min-w-0">
                <SheetTitle className="font-display text-hec-h1 font-medium text-hec-ink">Classroom tools</SheetTitle>
                <SheetDescription className="mt-1 text-hec-small text-hec-ink-soft">
                  Everything on one page. Closing this panel does not stop the timer or the noise meter.
                </SheetDescription>
              </div>
              {/* A visible, labelled way out (the corner icon is still there). */}
              <SheetClose asChild>
                <button
                  type="button"
                  className={cn("inline-flex min-h-hec-target shrink-0 items-center rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-small font-medium text-hec-ink transition-colors duration-hec-press ease-hec hover:bg-hec-sunken", FOCUS)}
                >
                  Close
                </button>
              </SheetClose>
            </div>

            <nav
              aria-label="Jump to a tool"
              // One row that scrolls on a phone; from md every tool fits and wraps.
              className="scrollbar-hide -mx-1 mt-3 flex gap-2 overflow-x-auto px-1 py-1 md:flex-wrap md:overflow-visible"
            >
              {tools.map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => jumpTo(tool.id)}
                  className={cn("inline-flex min-h-hec-target shrink-0 items-center gap-2 rounded-full border border-hec-line-strong bg-hec-raised px-4 text-hec-small font-medium text-hec-ink transition-colors duration-hec-press ease-hec hover:bg-hec-sunken", FOCUS)}
                >
                  <tool.icon className="h-4 w-4 text-hec-ink-soft" aria-hidden />
                  {tool.label}
                </button>
              ))}
            </nav>
          </header>

          <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8">
            {/* Three across only from xl. At lg the sheet is barely 1000px, and
                three columns there squeezed every card title onto two lines
                and truncated the controls. */}
            <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
              {tools.map((tool) => (
                <div
                  key={tool.id}
                  data-tool={tool.id}
                  className={cn(
                    "scroll-mt-4",
                    tool.wide && "md:col-span-2 xl:col-span-3",
                  )}
                >
                  <Suspense
                    fallback={
                      <div
                        aria-hidden
                        className="animate-pulse motion-reduce:animate-none rounded-hec-lg border border-hec-line bg-hec-surface"
                        style={{ minHeight: tool.wide ? 300 : 260 }}
                      />
                    }
                  >
                    {tool.defer ? (
                      <Deferred wide={tool.wide} minHeight={tool.wide ? 300 : 260}>
                        {tool.render()}
                      </Deferred>
                    ) : (
                      tool.render()
                    )}
                  </Suspense>
                </div>
              ))}
            </div>
          </div>
          </ClassScreenContainerContext.Provider>
        </SheetContent>
      </Sheet>
    </>
  );
}

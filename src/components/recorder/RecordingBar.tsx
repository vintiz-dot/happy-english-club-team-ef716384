/**
 * The recording bar fixed to the bottom of the recorder screen, and the
 * "not being recorded" notice. Presentational only, so they can be rendered
 * in a test (scripts/recorder/screens.test.mjs): while calm (`recording`,
 * `starting`) it folds into a small corner button (red dot while recording,
 * quiet clock otherwise) and opens on tap with Stop and Hide; `stalled`
 * (`alert: true`) opens by itself and says NOT RECORDING.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AlertTriangle, CircleDot, Clock, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { RecorderState } from "@/lib/recorder";
import { Notice } from "./pieces";
import {
  EMPTY_BAR_FOLD,
  floatingBarFold,
  foldedClearBottomPx,
  watchFoldedObstacles,
  type BarFoldEvent,
  type BarFoldMemory,
} from "./session";

const useIsoLayoutEffect: typeof useEffect = (effect, deps) =>
  (typeof window !== "undefined" ? useLayoutEffect : useEffect)(effect, deps);

export function RecordingBar({ state, startingLong, elapsed, className, bothMicsGone, onStop }: {
  state: RecorderState; startingLong: boolean; elapsed: string; className?: string | null; bothMicsGone?: boolean; onStop: () => void;
}) {
  // 8 Dec 2026 (laptop first): waiting for the school server is not a problem the teacher can fix -
  // the audio is being saved on this laptop and sent later - so it is said calmly, never as a warning.
  const loud = state === "stalled";
  const text = state === "recording" ? "Recording"
    : state === "stalled" ? (bothMicsGone ? "Interrupted - NOT RECORDING - both microphones are gone" : "Interrupted - NOT RECORDING - restarting the audio")
    : startingLong ? "Recording on this laptop - it is sent to the school server by itself" : "Starting...";
  const barModel = { show: true, alert: loud, redDot: state === "recording", text };
  const [mem, setMem] = useState<BarFoldMemory>(EMPTY_BAR_FOLD);
  const [, setTick] = useState(0);
  const [bottomPx, setBottomPx] = useState(12);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  const focusNext = useRef<"toggle" | "bar" | null>(null);

  const decision = floatingBarFold(barModel, mem, Date.now());

  useIsoLayoutEffect(() => {
    const next = decision.memory;
    if (next.touchedAt !== mem.touchedAt || next.alertKey !== mem.alertKey || next.hiddenAt !== mem.hiddenAt) {
      setMem(next);
    }
  }, [decision.memory, mem]);

  useIsoLayoutEffect(() => {
    if (decision.changeAt === null) return;
    const id = setTimeout(() => setTick((n) => n + 1), Math.max(0, decision.changeAt - Date.now()));
    return () => clearTimeout(id);
  }, [decision.changeAt]);

  useIsoLayoutEffect(() => {
    if (!decision.folded) return;
    const update = () => {
      const next = foldedClearBottomPx(boxRef.current);
      setBottomPx((prev) => (prev === next ? prev : next));
    };
    update();
    return watchFoldedObstacles(update);
  }, [decision.folded]);

  useIsoLayoutEffect(() => {
    if (!focusNext.current) return;
    const target = focusNext.current;
    focusNext.current = null;
    if (target === "toggle") toggleRef.current?.focus();
    else boxRef.current?.querySelector<HTMLElement>("button")?.focus();
  });

  const act = (ev: BarFoldEvent, moveFocus?: "toggle" | "bar") => {
    if (moveFocus) focusNext.current = moveFocus;
    setMem((prev) => floatingBarFold(barModel, prev, Date.now(), ev).memory);
  };

  if (decision.folded) {
    return (
      <div
        ref={boxRef}
        className="fixed left-3 z-50 flex items-center justify-center mb-[env(safe-area-inset-bottom,0px)]"
        style={{ width: "44px", height: "44px", bottom: `${bottomPx}px` }}
        role={loud ? "alert" : "status"}
        aria-live={loud ? "assertive" : "polite"}
        data-recorder-bar={state}
        data-recorder-folded={decision.icon}
      >
        <button
          ref={toggleRef}
          type="button"
          data-recorder-fold-toggle={decision.icon}
          aria-expanded={false}
          aria-label={`${text}${className ? ` - ${className}` : ""}. Show recording controls`}
          style={{ width: "44px", height: "44px" }}
          className="group h-11 w-11 rounded-full inline-flex items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
          onClick={() => act("open", typeof document !== "undefined" && document.activeElement === toggleRef.current ? "bar" : undefined)}
        >
          <span
            style={{ width: "32px", height: "32px" }}
            className={cn(
              "h-8 w-8 rounded-full inline-flex items-center justify-center shadow-hec-2 transition-transform group-hover:scale-105 motion-reduce:transition-none",
              decision.icon === "warning"
                ? "border-2 border-hec-surface bg-hec-danger-fill text-hec-on-danger"
                : decision.icon === "dot"
                  ? "border border-hec-line-strong bg-hec-surface text-hec-ink"
                  : "border border-hec-line-strong bg-hec-surface text-hec-ink-soft",
            )}
          >
            {decision.icon === "warning"
              ? <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden data-warning-sign="" />
              : decision.icon === "dot"
                ? <span className="h-3 w-3 rounded-full bg-hec-danger motion-safe:animate-pulse" aria-hidden data-red-dot="" />
                : <Clock className="h-4 w-4 shrink-0" aria-hidden data-quiet-clock="" />}
          </span>
        </button>
      </div>
    );
  }

  return (
    <div
      ref={boxRef}
      className={cn("fixed inset-x-0 bottom-0 z-50 border-t-2 bg-hec-surface text-hec-ink shadow-hec-2", state === "recording" ? "border-hec-danger" : "border-hec-warn")}
      role={loud ? "alert" : "status"}
      aria-live={loud ? "assertive" : "polite"}
      aria-label={state === "recording" ? "Recording in progress" : state === "stalled" ? "Not recording" : "Waiting for the school server"}
      data-recorder-bar={state}
      onPointerDown={() => act("touch")}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          act("hide", "toggle");
        } else {
          act("touch");
        }
      }}
    >
      <div className={cn("max-w-3xl mx-auto flex items-center gap-x-3 px-3 py-1", loud && "flex-wrap gap-y-1")}>
        {/* Small while all is well; a warning (NOT RECORDING) still wraps and is read out in full. */}
        <span className={cn("inline-flex items-center gap-1.5 text-sm font-semibold min-w-0", loud ? "break-words" : "truncate")}>
          {state === "recording"
            ? <CircleDot className="h-3.5 w-3.5 shrink-0 text-hec-danger fill-hec-danger motion-safe:animate-pulse" aria-hidden data-red-dot="" />
            : loud
              ? <AlertTriangle className="h-4 w-4 shrink-0 text-hec-warn" aria-hidden data-warning-sign="" />
              // A calm state (starting, under 5 s) needs no action: no warning sign (C2 review 5).
              : <Clock className="h-4 w-4 shrink-0" aria-hidden />}
          {text}
        </span>
        <span className="tabular-nums text-sm">{elapsed}</span>
        <span className="min-w-0 truncate text-sm opacity-80 hidden sm:inline">{className}</span>
        <Button size="sm" className="ml-auto h-8 min-h-8 px-3 text-sm bg-hec-action text-hec-on-action hover:bg-hec-action/90 font-semibold" onClick={onStop}>
          <Square className="h-3 w-3 mr-1.5" aria-hidden /> Stop
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-expanded={true}
          className="h-8 min-h-8 px-3 text-sm font-semibold"
          onClick={() => act("hide", typeof document !== "undefined" && boxRef.current?.contains(document.activeElement) ? "toggle" : undefined)}
        >
          Hide
        </Button>
      </div>
    </div>
  );
}

/** The `error` state: the server refused to start (or the recording cannot be sent). */
export function NotRecordedNotice({ body }: { body?: string | null }) {
  return (
    <Notice tone="error" title="This lesson is not being recorded" role="alert">
      {body ?? "The school server did not start the recording. What was captured is kept on this laptop."}
    </Notice>
  );
}

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { EmptyState, Section, StatusBadge, type HeadingLevel } from "@/components/aurelia";
import { FOCUS } from "@/components/aurelia/shared";
import { useMotionLevel } from "@/components/fx";
import { WORDING, duration, mmss } from "@/lib/lessonMonitor";
import { activeLineIndex, type MonitorView, type WorkspaceBand, type WorkspaceLine } from "@/lib/lessonWorkspace";
import type { MonitorAccess } from "@/hooks/useLessonWorkspace";
import { MonitorNotice, SpeakerChip } from "./speakerKinds";

/**
 * The monitor's transcript as lines, following the audio: the line being spoken is highlighted and kept in
 * view inside the list's own scroll box (focus never moves). A time is a button that plays from there when
 * audio can be played, plain text when it cannot. Each line shows its speaker KIND (icon + word); grey and
 * faded lines say so in words. Line-level only: no word timings are stored.
 */
export interface TranscriptPlayerProps {
  /** monitorView(...) of the report, or null when the caller has none. */
  view: MonitorView | null;
  access: MonitorAccess;
  /** Lesson seconds of the playhead (useLessonAudio().position). */
  position: number | null;
  /** True while audio (or the preview timer) is playing: only then does the list follow it. */
  playing: boolean;
  /** Times are buttons only when a moment can be played. */
  canSeek: boolean;
  onSeek: (t: number) => void;
  /** Default "Transcript". */
  title?: string;
  headingAs?: HeadingLevel;
  divided?: boolean;
  /** Lines shown before "Show the whole transcript". Default 400. */
  initialLimit?: number;
  className?: string;
}

type Item = { kind: "line"; line: WorkspaceLine } | { kind: "band"; band: WorkspaceBand };

/** Not the pilot reader's read-only line ("...you can delete it"): this page cannot delete a report; the lesson monitor can. */
const READ_ONLY_HERE = "This is the computer's draft; it cannot be edited here.";

const Row = memo(function Row({
  line, active, canSeek, onSeek, register,
}: { line: WorkspaceLine; active: boolean; canSeek: boolean; onSeek: (t: number) => void; register: (i: number, el: HTMLLIElement | null) => void }) {
  return (
    <li
      ref={(el) => register(line.i, el)}
      aria-current={active ? "true" : undefined}
      className={cn(
        "flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 rounded-hec-sm border-l-2 px-2 py-1.5 text-hec-small",
        active ? "border-hec-brass bg-hec-sunken" : "border-transparent",
        line.uncertain ? "text-hec-ink-faint" : "text-hec-ink",
      )}
    >
      {canSeek ? (
        <button
          type="button"
          onClick={() => onSeek(line.t)}
          aria-label={`Play from ${mmss(line.t)}`}
          className={cn("min-h-hec-target min-w-[3.5rem] shrink-0 rounded-hec-sm text-left tabular-nums text-hec-brass underline-offset-2 hover:underline", FOCUS)}
        >
          {mmss(line.t)}
        </button>
      ) : (
        <span className="min-w-[3.5rem] shrink-0 tabular-nums text-hec-ink-soft">{mmss(line.t)}</span>
      )}
      <SpeakerChip speaker={line.speaker} />
      <span className={cn("min-w-0 flex-1 basis-48 break-words", line.faded && "opacity-60")}>
        {line.text}
        {line.uncertain ? <span className="ml-1 text-hec-caption text-hec-ink-soft">(unsure)<span className="sr-only"> {WORDING.uncertainLine}</span></span> : null}
        {line.faded ? <span className="ml-1 text-hec-caption text-hec-ink-soft">(may not be speech)<span className="sr-only"> {WORDING.fadedLine}</span></span> : null}
      </span>
      {active ? <span className="sr-only">Playing now</span> : null}
    </li>
  );
});

export function TranscriptPlayer({
  view, access, position, playing, canSeek, onSeek, title = "Transcript", headingAs = "h3", divided = true, initialLimit = 400, className,
}: TranscriptPlayerProps) {
  const motion = useMotionLevel();
  const box = useRef<HTMLDivElement>(null);
  const rows = useRef(new Map<number, HTMLLIElement>());
  const userScrolledAt = useRef(0);
  const seekRef = useRef(onSeek);
  seekRef.current = onSeek;
  const stableSeek = useCallback((t: number) => seekRef.current(t), []);
  const [all, setAll] = useState(false);
  const register = useCallback((i: number, el: HTMLLIElement | null) => {
    if (el) rows.current.set(i, el);
    else rows.current.delete(i);
  }, []);

  const sorted = useMemo(() => (view ? [...view.lines].sort((a, b) => a.t - b.t) : []), [view]);
  const activeSorted = activeLineIndex(sorted, position);
  const active = activeSorted >= 0 ? sorted[activeSorted].i : -1;

  const items = useMemo<Item[]>(() => {
    if (!view) return [];
    const list: Item[] = [
      ...view.lines.map((line) => ({ kind: "line" as const, line })),
      ...view.bands.map((band) => ({ kind: "band" as const, band })),
    ];
    return list.sort((a, b) => (a.kind === "line" ? a.line.t : a.band.t) - (b.kind === "line" ? b.line.t : b.band.t));
  }, [view]);

  const limit = all ? items.length : initialLimit;
  const shown = useMemo(() => items.slice(0, limit), [items, limit]);

  // The playing line is beyond the shown part: show everything rather than lose it.
  useEffect(() => {
    if (active < 0 || all) return;
    const at = items.findIndex((it) => it.kind === "line" && it.line.i === active);
    if (at >= limit) setAll(true);
  }, [active, all, items, limit]);

  // Keep the playing line in view inside the box. Never moves focus; pauses for 4 s after the person scrolls.
  useEffect(() => {
    if (!playing || active < 0) return;
    if (Date.now() - userScrolledAt.current < 4000) return;
    const c = box.current, r = rows.current.get(active);
    if (!c || !r) return;
    // Below lg the box does not scroll (the page does, LI-INTEGRATION): bring the line into the page's view.
    if (c.scrollHeight <= c.clientHeight + 1) {
      const lr = r.getBoundingClientRect();
      if (lr.top >= 0 && lr.bottom <= window.innerHeight) return;
      r.scrollIntoView({ block: "center", behavior: motion === "full" ? "smooth" : "auto" });
      return;
    }
    const cr = c.getBoundingClientRect(), rr = r.getBoundingClientRect();
    const top = rr.top - cr.top;
    if (top >= 0 && top + rr.height <= cr.height) return;
    c.scrollTo({ top: c.scrollTop + top - cr.height / 3, behavior: motion === "full" ? "smooth" : "auto" });
  }, [active, playing, motion]);

  const markScroll = () => { userScrolledAt.current = Date.now(); };
  // The page scrolls the transcript on a phone, so a scroll anywhere on the page counts as the person's.
  useEffect(() => {
    const mark = () => { userScrolledAt.current = Date.now(); };
    window.addEventListener("wheel", mark, { passive: true });
    window.addEventListener("touchmove", mark, { passive: true });
    return () => {
      window.removeEventListener("wheel", mark);
      window.removeEventListener("touchmove", mark);
    };
  }, []);
  // Rebuilt only when the playing line changes, not on every playhead tick.
  const listItems = useMemo(() => (
    shown.map((it, k) => it.kind === "band" ? (
                <li key={`b${k}`} className="rounded-hec-sm border border-dashed border-hec-line-strong px-2 py-1 text-hec-caption text-hec-ink-soft">
                  <span className="tabular-nums">{mmss(it.band.t)}-{mmss(it.band.e)}</span> · {WORDING.unwritten(duration(it.band.seconds))}
                </li>
              ) : (
                <Row
                  key={`l${it.line.i}`}
                  line={it.line}
                  active={it.line.i === active}
                  canSeek={canSeek}
                  onSeek={stableSeek}
                  register={register}
                />
              ))
  ), [shown, active, canSeek, stableSeek, register]);

  if (access !== "visible") {
    return (
      <Section title={title} as={headingAs} size="md" divided={divided} className={className}>
        <MonitorNotice access={access} what="transcript" />
      </Section>
    );
  }
  if (!view || view.status === "refused") {
    return (
      <Section title={title} as={headingAs} size="md" divided={divided} className={className}>
        <EmptyState compact kind="forbidden" title="This report cannot be shown"
          body="The report carries a field that could point at a child, so the screen shows none of it. Tell the school's admin." />
      </Section>
    );
  }

  return (
    <Section
      title={title}
      as={headingAs}
      size="md"
      divided={divided}
      className={className}
      description={`${view.lines.length} line${view.lines.length === 1 ? "" : "s"}${view.durationS ? `, ${duration(view.durationS)}` : ""}. ${READ_ONLY_HERE}`}
    >
      {view.status === "unknown_shape" ? (
        <p className="mb-3 rounded-hec-md border border-hec-warn/40 bg-hec-warn-tint p-3 text-hec-small text-hec-warn">
          This report is in a shape this screen does not know; some parts may be missing.
        </p>
      ) : null}
      {!view.lines.length ? (
        <EmptyState compact kind="none" title="No lines in this transcript" body="The report has no written lines for this lesson." />
      ) : (
        <>
          <p className="mb-2 text-hec-caption text-hec-ink-soft">
            Grey and "(unsure)": {WORDING.uncertainLine} "(may not be speech)": {WORDING.fadedLine}
          </p>
          {canSeek ? null : <StatusBadge className="mb-2">Times cannot be played</StatusBadge>}
          <div
            ref={box}
            onWheel={markScroll}
            onTouchMove={markScroll}
            className="rounded-hec-md border border-hec-line bg-hec-surface p-1 lg:max-h-[32rem] lg:overflow-y-auto lg:overscroll-contain"
          >
            <ol className="space-y-0.5" aria-label="Transcript lines">
              {listItems}
            </ol>
          </div>
          {items.length > limit ? (
            <button type="button" onClick={() => setAll(true)}
              className={cn("mt-2 min-h-hec-target rounded-hec-md px-2 text-hec-small font-medium text-hec-brass hover:underline", FOCUS)}>
              Show the whole transcript ({items.length - limit} more)
            </button>
          ) : null}
          {view.unwrittenSeconds > 0 ? (
            <p className="mt-2 text-hec-caption text-hec-ink-soft">About {duration(view.unwrittenSeconds)} of room speech was not written down (an estimate). {WORDING.notWrittenMeaning}</p>
          ) : null}
        </>
      )}
    </Section>
  );
}

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, MessageSquareQuote } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmptyState, Section, StatusBadge, type HeadingLevel } from "@/components/aurelia";
import { FOCUS } from "@/components/aurelia/shared";
import { useMotionLevel } from "@/components/fx";
import { FADED_LINE_CLASS, WORDING, duration, mmss } from "@/lib/lessonMonitor";
import {
  CLASS_WORD, SPEAKER_CLASSES, activeLineIndex, canAnswerLine, classCounts, speakerClassOf,
  type MonitorView, type SpeakerClass, type WorkspaceBand, type WorkspaceLine,
} from "@/lib/lessonWorkspace";
import type { MonitorAccess } from "@/hooks/useLessonWorkspace";
import { ClassMark, MonitorNotice, SpeakerChip, SpeakerClassLegend } from "./speakerKinds";

/**
 * The monitor's transcript as lines, following the audio: the line being spoken is highlighted and kept in
 * view inside the list's own scroll box (focus never moves). A time is a button that plays from there when
 * audio can be played, plain text when it cannot (with the reason). Each line shows its speaker KIND (icon +
 * word) and its CLASS (confirmed by a person, the computer's, not known, overlapping) in its edge and in words;
 * grey and faded lines say so in words. Line-level only: no word timings are stored.
 *
 * Aurelia C1 LI: a filter by class finds the computer's suggestions to answer; an unanswered voice group's
 * line offers "Answer this voice", which opens Who spoke at that group. A `?t=` link with no playable audio
 * marks the line it points at ("linked moment"), never a playhead. Lines the report stores without a start
 * time are listed apart, with "no time", and can never be sought.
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
  /** Why times cannot be played, in words (useLessonAudio().blockedReason). Default "Times cannot be played". */
  noSeekReason?: string | null;
  /** A moment from a `?t=` link when no audio can play: its line is marked, nothing moves. */
  linkedAt?: number | null;
  /** Bring the line at `t` into view once each time `key` changes (a cue, or a seek from another region). */
  revealAt?: { t: number; key: number } | null;
  /** Opens Who spoke at a voice group (lines whose group nobody has answered). Omit to hide the button. */
  onAnswer?: (group: string) => void;
  /** The voice groups Who spoke can answer now (read, with a row, no answer). Given: only their lines offer it. */
  answerable?: ReadonlySet<string>;
  /** Default "Transcript". */
  title?: string;
  headingAs?: HeadingLevel;
  divided?: boolean;
  /** Lines shown before "Show the whole transcript". Default 400. */
  initialLimit?: number;
  className?: string;
}

type Item = { kind: "line"; line: WorkspaceLine } | { kind: "band"; band: WorkspaceBand };
type Filter = "all" | SpeakerClass;
type Marker = "playing" | "head" | "linked" | null;

/** Not the pilot reader's read-only line ("...you can delete it"): this page cannot delete a report; the lesson monitor can. */
const READ_ONLY_HERE = "This is the computer's draft; it cannot be edited here.";

const MARKER_WORD: Record<Exclude<Marker, null>, string> = {
  playing: "Playing now",
  head: "At the playhead",
  linked: "The moment this link opens at",
};

/** A heading one level under the section's own. */
function SubHeading({ parent, children }: { parent: HeadingLevel; children: string }) {
  const level = Math.min(6, Number(String(parent).slice(1)) + 1);
  const Tag = `h${Number.isFinite(level) ? level : 4}` as HeadingLevel;
  return <Tag className="text-hec-small font-semibold text-hec-ink">{children}</Tag>;
}

/** The line covering `t`, else the last line starting before it; -1 when none. Lines in time order. */
function lineNear(lines: WorkspaceLine[], t: number | null): number {
  if (t === null) return -1;
  const at = activeLineIndex(lines, t);
  if (at >= 0) return at;
  let k = -1;
  for (let i = 0; i < lines.length && lines[i].t <= t; i++) k = i;
  return k;
}

const Row = memo(function Row({
  line, marker, canSeek, onSeek, onAnswer, open, register,
}: {
  line: WorkspaceLine; marker: Marker; canSeek: boolean; onSeek: (t: number) => void;
  onAnswer?: (group: string) => void; open?: ReadonlySet<string>; register: (i: number, el: HTMLLIElement | null) => void;
}) {
  const answerable = !!onAnswer && canAnswerLine(line.speaker) && (!open || (!!line.speaker.group && open.has(line.speaker.group)));
  return (
    <li
      ref={(el) => register(line.i, el)}
      aria-current={marker === "playing" || marker === "head" ? "true" : undefined}
      className={cn(
        "flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 rounded-hec-sm border-l-2 px-2 py-1.5 text-hec-small",
        marker === "playing" || marker === "head" ? "border-hec-brass bg-hec-sunken"
          : marker === "linked" ? "border-dashed border-hec-brass bg-hec-sunken" : "border-transparent",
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
      {/* C11 (owner's review of checkpoint 13): a line that may not be speech is set in italics in the secondary ink, never
          faded by opacity (60 % took the line to 4.4:1 and its caption to 3.0:1); every low-confidence word reaches 4.5:1
          in both themes (lesson-workspace holds the tokens). */}
      <span className={cn("min-w-0 flex-1 basis-48 break-words", line.faded && FADED_LINE_CLASS)}>
        {line.text}
        {line.uncertain ? <span className="ml-1 text-hec-caption text-hec-ink-soft">(unsure)<span className="sr-only"> {WORDING.uncertainLine}</span></span> : null}
        {line.faded ? <span className="ml-1 text-hec-caption not-italic text-hec-ink-soft">(may not be speech)<span className="sr-only"> {WORDING.fadedLine}</span></span> : null}
      </span>
      {answerable && line.speaker.group ? (
        <button
          type="button"
          onClick={() => onAnswer?.(line.speaker.group as string)}
          aria-label={`Answer who said this: voice ${line.speaker.group.slice(1)}, in Who spoke`}
          className={cn("inline-flex min-h-hec-target shrink-0 items-center gap-1 rounded-hec-sm px-1 text-hec-caption font-medium text-hec-brass underline-offset-2 hover:underline", FOCUS)}
        >
          <MessageSquareQuote aria-hidden="true" className="h-3.5 w-3.5" />
          Answer this voice
        </button>
      ) : null}
      {marker ? <span className="sr-only">{MARKER_WORD[marker]}</span> : null}
    </li>
  );
});

export function TranscriptPlayer({
  view, access, position, playing, canSeek, onSeek, noSeekReason, linkedAt = null, revealAt = null, onAnswer, answerable,
  title = "Transcript", headingAs = "h3", divided = true, initialLimit = 400, className,
}: TranscriptPlayerProps) {
  const motion = useMotionLevel();
  const box = useRef<HTMLDivElement>(null);
  const rows = useRef(new Map<number, HTMLLIElement>());
  const userScrolledAt = useRef(0);
  const seekRef = useRef(onSeek);
  seekRef.current = onSeek;
  const stableSeek = useCallback((t: number) => seekRef.current(t), []);
  const answerRef = useRef(onAnswer);
  answerRef.current = onAnswer;
  const stableAnswer = useCallback((g: string) => answerRef.current?.(g), []);
  const [all, setAll] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const register = useCallback((i: number, el: HTMLLIElement | null) => {
    if (el) rows.current.set(i, el);
    else rows.current.delete(i);
  }, []);

  const sorted = useMemo(() => (view ? [...view.lines].sort((a, b) => a.t - b.t) : []), [view]);
  const activeSorted = activeLineIndex(sorted, position);
  const active = activeSorted >= 0 ? sorted[activeSorted].i : -1;
  // A link's moment, marked only when nothing plays (no position): never a made-up playhead.
  const linkedSorted = position === null && canSeek === false ? lineNear(sorted, linkedAt) : -1;
  const linked = linkedSorted >= 0 ? sorted[linkedSorted].i : -1;
  // Every line the transcript shows, timed or not, is counted in the legend and the filter.
  const counts = useMemo(() => classCounts([...(view?.lines ?? []), ...(view?.untimed ?? [])]), [view]);

  const items = useMemo<Item[]>(() => {
    if (!view) return [];
    const lines = filter === "all" ? view.lines : view.lines.filter((l) => speakerClassOf(l.speaker) === filter);
    const list: Item[] = [
      ...lines.map((line) => ({ kind: "line" as const, line })),
      // The unwritten bands belong to no speaker: shown with every class, hidden by a filter.
      ...(filter === "all" ? view.bands.map((band) => ({ kind: "band" as const, band })) : []),
    ];
    return list.sort((a, b) => (a.kind === "line" ? a.line.t : a.band.t) - (b.kind === "line" ? b.line.t : b.band.t));
  }, [view, filter]);

  const limit = all ? items.length : initialLimit;
  const shown = useMemo(() => items.slice(0, limit), [items, limit]);

  // The playing (or linked, or revealed) line is beyond the shown part: show everything rather than lose it.
  const revealLine = revealAt ? lineNear(sorted, revealAt.t) : -1;
  const revealIndex = revealLine >= 0 ? sorted[revealLine].i : -1;
  useEffect(() => {
    if (all) return;
    const want = [active, linked, revealIndex].filter((i) => i >= 0);
    if (!want.length) return;
    if (want.some((i) => {
      const at = items.findIndex((it) => it.kind === "line" && it.line.i === i);
      return at >= limit;
    })) setAll(true);
  }, [active, linked, revealIndex, all, items, limit]);

  /** Bring line `i` into view inside the box (or the page below lg). Never moves focus. */
  const bringIntoView = useCallback((i: number) => {
    const c = box.current, r = rows.current.get(i);
    if (!c || !r) return;
    const smooth = motion === "full" ? "smooth" : "auto";
    // Below lg the box does not scroll (the page does, LI-INTEGRATION): bring the line into the page's view.
    if (c.scrollHeight <= c.clientHeight + 1) {
      const lr = r.getBoundingClientRect();
      if (lr.top >= 0 && lr.bottom <= window.innerHeight) return;
      r.scrollIntoView({ block: "center", behavior: smooth });
      return;
    }
    const cr = c.getBoundingClientRect(), rr = r.getBoundingClientRect();
    const top = rr.top - cr.top;
    if (top >= 0 && top + rr.height <= cr.height) return;
    c.scrollTo({ top: c.scrollTop + top - cr.height / 3, behavior: smooth });
  }, [motion]);

  // Keep the playing line in view. Pauses for 4 s after the person scrolls.
  useEffect(() => {
    if (!playing || active < 0) return;
    if (Date.now() - userScrolledAt.current < 4000) return;
    bringIntoView(active);
  }, [active, playing, bringIntoView]);

  // A cue or a link: show that line ONCE per request. The row may mount a frame later (or after "show the whole
  // transcript"), so this waits for it, and never scrolls again for the same request (a filter change does not).
  const revealKey = revealAt?.key ?? null;
  const revealed = useRef<number | null>(null);
  useEffect(() => {
    if (revealKey === null || revealed.current === revealKey || revealIndex < 0) return;
    const id = requestAnimationFrame(() => {
      if (!rows.current.has(revealIndex)) return;
      revealed.current = revealKey;
      bringIntoView(revealIndex);
    });
    return () => cancelAnimationFrame(id);
  }, [revealKey, revealIndex, shown, bringIntoView]);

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

  const answer = onAnswer ? stableAnswer : undefined;
  // Rebuilt only when the marked line changes, not on every playhead tick.
  const listItems = useMemo(() => (
    shown.map((it, k) => it.kind === "band" ? (
      <li key={`b${k}`} className="rounded-hec-sm border border-dashed border-hec-line-strong px-2 py-1 text-hec-caption text-hec-ink-soft">
        <span className="tabular-nums">{mmss(it.band.t)}-{mmss(it.band.e)}</span> · {WORDING.unwritten(duration(it.band.seconds))}
      </li>
    ) : (
      <Row
        key={`l${it.line.i}`}
        line={it.line}
        marker={it.line.i === active ? (playing ? "playing" : "head") : it.line.i === linked ? "linked" : null}
        canSeek={canSeek}
        onSeek={stableSeek}
        onAnswer={answer}
        open={answerable}
        register={register}
      />
    ))
  ), [shown, active, linked, playing, canSeek, stableSeek, answer, answerable, register]);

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

  const allUntimed = view.untimed ?? [];
  // The filter applies to the lines with no time too, so its counts and what it shows agree.
  const untimed = filter === "all" ? allUntimed : allUntimed.filter((l) => speakerClassOf(l.speaker) === filter);
  const filters: { value: Filter; label: string; n: number }[] = [
    { value: "all", label: "All lines", n: view.lines.length + allUntimed.length },
    ...SPEAKER_CLASSES.filter((c) => counts[c] > 0).map((c) => ({ value: c as Filter, label: CLASS_WORD[c], n: counts[c] })),
  ];
  const linkedLine = linked >= 0 ? view.lines.find((l) => l.i === linked) ?? null : null;

  return (
    <Section
      title={title}
      as={headingAs}
      size="md"
      divided={divided}
      className={className}
      description={`${view.lines.length} line${view.lines.length === 1 ? "" : "s"}${allUntimed.length ? ` with times, ${allUntimed.length} without` : ""}${view.durationS ? `, ${duration(view.durationS)}` : ""}. ${READ_ONLY_HERE}`}
    >
      {view.status === "unknown_shape" ? (
        <p className="mb-3 rounded-hec-md border border-hec-warn/40 bg-hec-warn-tint p-3 text-hec-small text-hec-warn">
          This report is in a shape this screen does not know; some parts may be missing.
        </p>
      ) : null}
      {!view.lines.length && !allUntimed.length ? (
        <EmptyState compact kind="none" title="No lines in this transcript" body="The report has no written lines for this lesson." />
      ) : (
        <>
          {view.lines.length ? (
            <>
              {/* One legend, not three (R5 Minor 7): the filter row below names each kind with its mark and its count;
                  what the kinds mean, and what grey and faded lines mean, open on request. */}
              <details className="group mb-3">
                <summary className={cn("inline-flex min-h-hec-target cursor-pointer list-none items-center gap-1 rounded-hec-sm px-1 text-hec-small font-medium text-hec-brass underline-offset-2 hover:underline [&::-webkit-details-marker]:hidden", FOCUS)}>
                  {/* The chevron turns only while the app's motion is on (C3: the app's Off, not only the device's). */}
                  <ChevronRight aria-hidden="true" className={cn("h-4 w-4 group-open:rotate-90",
                    motion !== "off" && "transition-transform duration-hec-hover ease-hec motion-reduce:transition-none")} />
                  What the kinds of speaker mean
                </summary>
                <div className="mt-2 space-y-3 border-l-2 border-hec-line pl-4">
                  <SpeakerClassLegend />
                  <p className="text-hec-caption text-hec-ink">
                    Grey and "(unsure)": {WORDING.uncertainLine} In italics and "(may not be speech)": {WORDING.fadedLine}
                  </p>
                </div>
              </details>
              {filters.length > 1 ? (
                <div role="group" aria-label="Kinds of speaker: show lines of one kind" className="mb-3 flex flex-wrap gap-2">
                  {filters.map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      aria-pressed={filter === f.value}
                      onClick={() => { setFilter(f.value); setAll(false); }}
                      className={cn(
                        "inline-flex min-h-hec-target items-center gap-2 rounded-hec-md border px-3 text-hec-small transition-colors duration-hec-hover ease-hec",
                        filter === f.value ? "border-hec-ink bg-hec-sunken font-semibold text-hec-ink" : "border-hec-line-strong bg-hec-raised text-hec-ink hover:bg-hec-sunken",
                        FOCUS,
                      )}
                    >
                      {f.value !== "all" ? <ClassMark cls={f.value} /> : null}
                      <span>{f.label}</span>
                      <span className="tabular-nums text-hec-ink-soft">{f.n}</span>
                    </button>
                  ))}
                </div>
              ) : null}
              {canSeek ? null : <StatusBadge className="mb-2">{noSeekReason ?? "Times cannot be played"}</StatusBadge>}
              {linkedAt !== null && position === null && !canSeek ? (
                <p className="mb-2 text-hec-caption text-hec-ink-soft" role="status">
                  This link points at {mmss(linkedAt)}.{" "}
                  {linkedLine ? `The line it falls in, or the last one before it, is marked (${mmss(linkedLine.t)}).` : "No line was written before that moment."}{" "}
                  The recording cannot be played, so nothing moves.
                </p>
              ) : null}
              {view.endsMissing > 0 ? (
                <p className="mb-2 text-hec-caption text-hec-ink-soft">
                  {view.endsMissing} line{view.endsMissing === 1 ? " has" : "s have"} no end time stored, so the highlight marks only where {view.endsMissing === 1 ? "it starts" : "they start"}.
                </p>
              ) : null}
              {/* `relative` (C5, R8 capture note): the lines' screen-reader words (`sr-only`, absolutely positioned) are then
                  clipped by this box. Without it their containing block was outside the box, so the lines scrolled out of
                  it still stretched the page: a jump (scrollIntoView) on the Recording region ran past the end of the
                  shell into blank paper (measured in Chromium: 274 px past it; `c4li-record-failed`'s 467 px shift). */}
              <div
                ref={box}
                onWheel={markScroll}
                onTouchMove={markScroll}
                className="relative rounded-hec-md border border-hec-line bg-hec-surface p-1 lg:max-h-[32rem] lg:overflow-y-auto lg:overscroll-contain"
              >
                {items.length ? (
                  <ol className="space-y-0.5" aria-label={filter === "all" ? "Transcript lines" : `Transcript lines: ${CLASS_WORD[filter as SpeakerClass].toLowerCase()}`}>
                    {listItems}
                  </ol>
                ) : (
                  <p className="p-2 text-hec-small text-hec-ink-soft">No line of this kind.</p>
                )}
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
          ) : null}
          {untimed.length ? (
            <div className="mt-6 space-y-2">
              <SubHeading parent={headingAs}>Lines with no time</SubHeading>
              <p className="text-hec-caption text-hec-ink-soft">
                The report stores {untimed.length === 1 ? "this line" : `these ${untimed.length} lines`} without a start time, so {untimed.length === 1 ? "it cannot" : "they cannot"} be played or followed with the recording. No time is guessed for {untimed.length === 1 ? "it" : "them"}.
              </p>
              <ul className="space-y-0.5 rounded-hec-md border border-hec-line bg-hec-surface p-1" aria-label="Transcript lines with no time">
                {untimed.map((l, k) => (
                  <li key={k} className={cn("flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 px-2 py-1.5 text-hec-small", l.uncertain ? "text-hec-ink-faint" : "text-hec-ink")}>
                    <span className="min-w-[3.5rem] shrink-0 text-hec-caption text-hec-ink-soft">no time</span>
                    <SpeakerChip speaker={l.speaker} />
                    <span className={cn("min-w-0 flex-1 basis-48 break-words", l.faded && FADED_LINE_CLASS)}>
                      {l.text}
                      {l.uncertain ? <span className="ml-1 text-hec-caption text-hec-ink-soft">(unsure)<span className="sr-only"> {WORDING.uncertainLine}</span></span> : null}
                      {l.faded ? <span className="ml-1 text-hec-caption not-italic text-hec-ink-soft">(may not be speech)<span className="sr-only"> {WORDING.fadedLine}</span></span> : null}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      )}
    </Section>
  );
}

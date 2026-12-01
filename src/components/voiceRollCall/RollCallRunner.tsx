import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PART_MAX_S, PART_TARGET_S, type Card, type Part } from "@/lib/voiceRollCall";

/**
 * One child's turn, shown big enough to turn the tablet towards the child (or put on the class screen): their card,
 * a seconds counter towards the part's target, and the teacher's three buttons. The child reads the questions
 * themselves: the teacher stays two steps back and quiet, because the teacher's voice would cut the turn up and
 * a child next to the teacher is taken for the teacher.
 */
export function RollCallRunner({
  name, mic, card, part, startedAt, busy, onNext, onDone, onCancel,
}: {
  name: string;
  mic: number | null;
  card: Card;
  /** The full roll call's two parts; a daily reading has its own runner (ReadingRunner). */
  part: Exclude<Part, "script">;
  startedAt: number;
  busy: boolean;
  onNext: () => void;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, []);
  // On a phone the page's header pushed the turn below the fold: bring it to the top and move focus to its heading.
  const boxRef = useRef<HTMLElement>(null);
  const headRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    boxRef.current?.scrollIntoView?.({ block: "start" });
    headRef.current?.focus({ preventScroll: true });
  }, []);
  const secs = Math.max(0, Math.floor((now - startedAt) / 1000));
  const target = PART_TARGET_S[part];
  const enough = secs >= target;
  const over = secs >= PART_MAX_S;
  // The part stops itself at PART_MAX_S: a forgotten "Done" must not run into the next activity.
  useEffect(() => {
    if (over && !busy) (part === "read" ? onNext : onDone)();
  }, [over]); // eslint-disable-line react-hooks/exhaustive-deps
  const pct = Math.min(100, Math.round((100 * secs) / target));
  const younger = card.band === "younger";

  return (
    <section ref={boxRef} aria-label={`${name}'s voice roll call`} className="scroll-mt-20 space-y-5 rounded-hec-lg border border-hec-line-strong bg-hec-raised p-4 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-hec-body text-hec-ink-soft">
          <span className="font-semibold text-hec-ink">{name}</span>
          {mic ? <> at <span className="font-semibold text-hec-ink">Lark mic {mic}</span></> : null}
          {" · "}{part === "read" ? "Part 1 of 2: read" : "Part 2 of 2: talk"}
        </p>
        <p className="text-hec-small text-hec-ink-soft" aria-live="off">Stand back. Stay quiet. Classmates quiet too.</p>
      </div>

      {part === "read" ? (
        <div>
          <h2 ref={headRef} tabIndex={-1} className="font-serif text-2xl text-hec-ink outline-none sm:text-3xl">{card.read.title}</h2>
          <ol className={cn("mt-4 space-y-3", younger ? "text-3xl leading-snug sm:text-4xl" : "text-2xl leading-relaxed sm:text-3xl")}>
            {card.read.lines.map((l, i) => (
              <li key={i} className="flex items-start gap-3 text-hec-ink">
                {l.picture ? <span aria-hidden className="shrink-0">{l.picture}</span> : null}
                <span>{l.text}</span>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <div className="space-y-4">
          <h2 className="font-serif text-2xl text-hec-ink sm:text-3xl">{card.talk.title}</h2>
          <p aria-hidden className={cn("flex flex-wrap gap-3", younger ? "text-6xl" : "text-5xl")}>
            {card.talk.pictures.map((p, i) => <span key={i}>{p}</span>)}
          </p>
          <ul className={cn("space-y-2 text-hec-ink", younger ? "text-2xl sm:text-3xl" : "text-xl sm:text-2xl")}>
            {card.talk.questions.map((q, i) => <li key={i}>{q}</li>)}
          </ul>
          <p className={cn("text-hec-ink-soft", younger ? "text-xl" : "text-lg")}>
            {card.talk.starters.join("   ·   ")}
          </p>
        </div>
      )}

      <div className="space-y-2">
        <div className="h-3 w-full overflow-hidden rounded-full bg-hec-sunken" role="progressbar" aria-valuemin={0} aria-valuemax={target}
          aria-valuenow={Math.min(secs, target)} aria-label={`${secs} of ${target} seconds`}>
          <div className={cn("h-full rounded-full transition-[width]", enough ? "bg-hec-leaf" : "bg-hec-brass")} style={{ width: `${pct}%` }} />
        </div>
        <p className="text-hec-small tabular-nums text-hec-ink-soft">
          {secs} s{enough ? ` - that's enough${part === "read" ? ", go on to talking" : ", thank you"}` : ` of about ${target} s`}
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        {part === "read" ? (
          <Button className="min-h-14 flex-1 text-lg" disabled={busy} onClick={onNext}>Next: talk</Button>
        ) : (
          <Button className="min-h-14 flex-1 text-lg" disabled={busy} onClick={onDone}>Done</Button>
        )}
        <Button variant="outline" className="min-h-14" disabled={busy} onClick={onCancel}>Cancel this child</Button>
      </div>
    </section>
  );
}

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SCRIPT_MAX_S, SCRIPT_TARGET_S, type DailyScript } from "@/lib/voiceScripts";

/**
 * One child's daily reading (owner, 1 Dec 2026), big enough to turn the tablet or phone towards the child: today's
 * text in large type (the picture band with its pictures and the Vietnamese line under the English), a bar to about
 * 25 seconds, and the teacher's buttons. The part stops itself at a minute, so a forgotten Done cannot run into the
 * next activity. The teacher stays two steps back and quiet, as in the full roll call.
 */
export function ReadingRunner({
  name, mic, script, startedAt, busy, next, onDoneNext, onDone, onCancel,
}: {
  name: string;
  mic: number | null;
  script: DailyScript;
  startedAt: number;
  busy: boolean;
  /** Who reads next (name and board mic), or null when nobody is left. */
  next: { name: string; mic: number | null } | null;
  onDoneNext: () => void;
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
  const enough = secs >= SCRIPT_TARGET_S;
  const over = secs >= SCRIPT_MAX_S;
  // A minute is long for one reading: the part ends itself (plain Done, never the next child without the teacher).
  useEffect(() => {
    if (over && !busy) onDone();
  }, [over]); // eslint-disable-line react-hooks/exhaustive-deps
  const pct = Math.min(100, Math.round((100 * secs) / SCRIPT_TARGET_S));
  const picture = script.band === "picture";
  const vi = typeof script.vi === "string" && script.vi.trim() ? script.vi : picture ? "Con đọc to, rõ từng dòng nhé." : null;

  return (
    <section ref={boxRef} aria-label={`${name}'s daily reading`} className="scroll-mt-20 space-y-4 rounded-hec-lg border border-hec-line-strong bg-hec-raised p-4 sm:space-y-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-hec-body text-hec-ink-soft">
          <span className="font-semibold text-hec-ink">{name}</span>
          {mic ? <> at <span className="font-semibold text-hec-ink">Lark mic {mic}</span></> : null}
          {" · "}Daily reading
        </p>
        <p className="text-hec-small text-hec-ink-soft" aria-live="off">Stand back. Stay quiet. Classmates quiet too.</p>
      </div>

      <div>
        <h2 ref={headRef} tabIndex={-1} className="font-serif text-xl text-hec-ink outline-none sm:text-3xl">{script.title}</h2>
        {vi ? <p lang="vi" className="mt-1 text-base text-hec-ink-soft sm:text-xl">{vi}</p> : null}
        {/* A size smaller on a phone, so Done stays on the screen for most texts; tablets keep the big type. */}
        <ol className={cn("mt-3 space-y-2 sm:mt-4 sm:space-y-3", picture ? "text-2xl leading-snug sm:text-4xl" : "text-xl leading-normal sm:text-3xl sm:leading-relaxed")}>
          {script.lines.map((l, i) => (
            <li key={i} className="flex items-start gap-3 text-hec-ink">
              {l.picture ? <span aria-hidden="true" className="shrink-0">{l.picture}</span> : null}
              <span>{l.text}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="space-y-2">
        <div className="h-3 w-full overflow-hidden rounded-full bg-hec-sunken" role="progressbar" aria-valuemin={0} aria-valuemax={SCRIPT_TARGET_S}
          aria-valuenow={Math.min(secs, SCRIPT_TARGET_S)} aria-label={`${secs} of ${SCRIPT_TARGET_S} seconds`}>
          <div className={cn("h-full rounded-full transition-[width]", enough ? "bg-hec-leaf" : "bg-hec-brass")} style={{ width: `${pct}%` }} />
        </div>
        <p className="text-hec-small tabular-nums text-hec-ink-soft">
          {secs} s{enough ? " - that's enough when the text is finished" : ` of about ${SCRIPT_TARGET_S} s`}
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        {next ? (
          <>
            <Button className="min-h-14 flex-1 text-lg" disabled={busy} onClick={onDoneNext}>
              Done, next: {next.name}{next.mic ? ` at mic ${next.mic}` : ""}
            </Button>
            <Button variant="outline" className="min-h-14" disabled={busy} onClick={onDone}>Done</Button>
          </>
        ) : (
          <Button className="min-h-14 flex-1 text-lg" disabled={busy} onClick={onDone}>Done</Button>
        )}
        <Button variant="outline" className="min-h-14" disabled={busy} onClick={onCancel}>Cancel this child</Button>
      </div>
    </section>
  );
}

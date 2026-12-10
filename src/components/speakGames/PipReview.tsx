/**
 * Teach Pip, the teacher's side (owner, 10 Dec 2026): the class's talks to read, and the approval that makes a
 * talk's result exist for the child.
 *
 * A talk arrives with what was said and a DRAFT from the model: for each of the unit's ideas whether the child
 * explained it, with the child's own words quoted, and a note to send. The draft is the teacher's working paper.
 * It ticks nothing by itself for the child: only "Approve" saves which ideas were explained and the note, and
 * only then do the child and the family see them (pip_review).
 *
 * An admin also sees the switch. Teach Pip is off until it is switched on, because every talk spends the school's
 * Claude credit; the month's real use is shown beside it.
 */
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, MessageCircleQuestion } from "lucide-react";
import { ErrorState, SkeletonRows } from "@/components/aurelia";
import { FOCUS } from "@/components/aurelia/shared";
import { BADGE_NEUTRAL, BADGE_SUCCESS, BADGE_WARN, BUTTON_BRASS, BUTTON_SECONDARY, CARD } from "@/components/student/nova/ivory";
import { pipDollars, pipStaff, type IdeaState, type PipQueueTalk } from "@/lib/speakGames/pip";
import { cn } from "@/lib/utils";

const STATE: Record<IdeaState, { label: string; badge: string }> = {
  explained: { label: "Draft: explained", badge: BADGE_SUCCESS },
  partly: { label: "Draft: partly", badge: BADGE_WARN },
  not_yet: { label: "Draft: not yet", badge: BADGE_NEUTRAL },
};

function Talk({ talk, onSaved }: { talk: PipQueueTalk; onSaved: () => void }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState(talk.draft);
  const start = () => (talk.status === "reviewed" ? talk.covered : (talk.draft?.ideas ?? []).filter((i) => i.state === "explained").map((i) => i.n));
  const [covered, setCovered] = useState<number[]>(start);
  const [note, setNote] = useState(talk.note ?? talk.draft?.note ?? "");
  useEffect(() => { setDraft(talk.draft); setCovered(start()); setNote(talk.note ?? talk.draft?.note ?? ""); /* a different talk */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [talk.id]);

  const redraft = useMutation({
    mutationFn: () => pipStaff.draft(talk.id),
    onSuccess: (d) => {
      setDraft(d);
      if (d && talk.status !== "reviewed") {
        setCovered(d.ideas.filter((i) => i.state === "explained").map((i) => i.n));
        setNote((n) => n || d.note);
      }
      void qc.invalidateQueries({ queryKey: ["pip-queue"] });
    },
  });
  const approve = useMutation({ mutationFn: () => pipStaff.review(talk.id, covered, note), onSuccess: onSaved });

  return (
    <div className="space-y-5 border-t border-hec-line pt-5" data-pip-review={talk.id}>
      {talk.concern && (
        <p role="alert" className="flex items-start gap-2 rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-small text-hec-ink">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-hec-danger" aria-hidden="true" />
          Pip stopped this talk because of something the child said. Please read it today and speak to the child.
        </p>
      )}

      <div>
        <h4 className="text-hec-small font-medium text-hec-ink">What was said{talk.unfinished ? " (the child left before the end)" : ""}</h4>
        <ol className="mt-2 max-w-2xl space-y-2 text-hec-body">
          {talk.turns.map((t, i) => (
            <li key={i} className={cn("rounded-hec-md px-3 py-2", t.who === "child" ? "bg-hec-sunken text-hec-ink" : "text-hec-ink-soft")}>
              <span className="mr-2 text-hec-caption font-medium uppercase tracking-wider">{t.who === "child" ? talk.studentName.split(" ")[0] : "Pip"}</span>
              {t.said}
            </li>
          ))}
        </ol>
        <p className="mt-2 text-hec-caption text-hec-ink-soft">The child's lines are what the microphone's speech engine wrote, so a word may be misheard.</p>
      </div>

      <div className="space-y-2">
        <h4 className="text-hec-small font-medium text-hec-ink">The AI's draft, for you only</h4>
        {draft ? (
          <>
            {draft.summary && <p className="max-w-2xl text-hec-body text-hec-ink-soft">{draft.summary}</p>}
            {draft.nextQuestion && <p className="max-w-2xl text-hec-small text-hec-ink-soft">A question for next time: {draft.nextQuestion}</p>}
          </>
        ) : (
          <p className="text-hec-small text-hec-ink-soft">No draft yet. It is made a moment after a talk ends.</p>
        )}
        <button type="button" className={cn(BUTTON_SECONDARY, "min-h-0 px-4 py-2 text-hec-small")} disabled={redraft.isPending} onClick={() => redraft.mutate()}>
          {redraft.isPending ? "Drafting…" : draft ? "Draft it again" : "Make the draft now"}
        </button>
        {redraft.isError && <p role="alert" className="text-hec-small text-hec-danger">The draft could not be made. You can still read the talk and approve it yourself.</p>}
      </div>

      <fieldset className="space-y-3">
        <legend className="text-hec-small font-medium text-hec-ink">Tick the ideas {talk.studentName.split(" ")[0]} explained. Your ticks are what counts.</legend>
        {talk.ideas.map((idea, i) => {
          const n = i + 1;
          const d = draft?.ideas.find((x) => x.n === n);
          return (
            <label key={n} className="flex max-w-2xl cursor-pointer items-start gap-3 rounded-hec-md border border-hec-line bg-hec-raised p-3">
              <input
                type="checkbox" className={cn("mt-1 h-5 w-5 shrink-0 accent-hec-brass", FOCUS)} checked={covered.includes(n)}
                onChange={(e) => setCovered((c) => (e.target.checked ? [...c, n].sort((a, b) => a - b) : c.filter((x) => x !== n)))}
              />
              <span className="min-w-0 space-y-1">
                <span className="block text-hec-body text-hec-ink">{idea}</span>
                {d && <span className={STATE[d.state].badge}>{STATE[d.state].label}</span>}
                {d?.evidence && <span className="block text-hec-small italic text-hec-ink-soft">“{d.evidence}”</span>}
              </span>
            </label>
          );
        })}
      </fieldset>

      <label className="block max-w-2xl space-y-1">
        <span className="text-hec-small font-medium text-hec-ink">Your note to {talk.studentName.split(" ")[0]} (the child and the family read this)</span>
        <textarea
          value={note} onChange={(e) => setNote(e.target.value.slice(0, 600))} rows={3}
          className={cn("w-full rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 py-3 text-hec-body text-hec-ink", FOCUS)}
        />
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={BUTTON_BRASS} disabled={approve.isPending} onClick={() => approve.mutate()} data-pip-approve>
          <Check className="h-5 w-5" aria-hidden="true" />{talk.status === "reviewed" ? "Save the changes" : "Approve and show the child"}
        </button>
        {approve.isError && <p role="alert" className="text-hec-small text-hec-danger">That could not be saved. Please try again.</p>}
      </div>
    </div>
  );
}

export function PipReview({ classId, isAdmin, names }: { classId: string; isAdmin: boolean; names: Map<string, string> }) {
  const qc = useQueryClient();
  const queue = useQuery({ queryKey: ["pip-queue", classId], queryFn: () => pipStaff.queue(classId), staleTime: 30_000 });
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => setOpen(null), [classId]);
  const flip = useMutation({
    mutationFn: (on: boolean) => pipStaff.setEnabled(on),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["pip-queue"] }); },
  });

  const talks = useMemo(() => queue.data?.talks ?? [], [queue.data]);
  const waiting = talks.filter((t) => t.status !== "reviewed");
  const read = talks.filter((t) => t.status === "reviewed");
  const m = queue.data?.month;
  const dollars = m ? pipDollars(m.tokensIn, m.tokensOut) : 0;

  return (
    <section className={cn(CARD, "space-y-5")} data-pip-staff>
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="inline-flex h-12 w-12 items-center justify-center rounded-hec-md bg-hec-brass-fill text-hec-on-brass"><MessageCircleQuestion className="h-7 w-7" /></span>
        <h2 className="font-display text-hec-h2 font-medium text-hec-ink">Teach Pip</h2>
      </div>
      <p className="max-w-2xl text-hec-body text-hec-ink-soft">
        Homework where the child teaches Pip the unit's big idea out loud. Pip only asks questions and never marks. You read each talk here and approve what the child explained; the child sees nothing about how it went until you do.
      </p>

      {queue.isLoading ? <SkeletonRows rows={3} label="Loading the talks" /> : queue.isError || !queue.data ? (
        <ErrorState title="The talks could not be loaded" onRetry={() => { void queue.refetch(); }} retrying={queue.isFetching} />
      ) : (
        <>
          <div className="rounded-hec-md border border-hec-line bg-hec-sunken p-4 text-hec-small text-hec-ink" data-pip-switch>
            <p className="font-medium">
              Teach Pip is {queue.data.enabled ? "on: children see it on their games page, one talk a day." : "off: children do not see it."}
            </p>
            <p className="mt-1 text-hec-ink-soft">
              Each talk uses the school's Claude credit: about 10 to 20 US cents for a full talk of ten questions with its draft.
              {m && m.talks > 0 ? ` This class this month: ${m.talks} talk${m.talks === 1 ? "" : "s"} by ${m.children} child${m.children === 1 ? "" : "ren"}, about $${dollars.toFixed(2)} at list price.` : " No talks yet this month in this class."}
            </p>
            {isAdmin ? (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button type="button" className={queue.data.enabled ? BUTTON_SECONDARY : BUTTON_BRASS} disabled={flip.isPending} onClick={() => flip.mutate(!queue.data!.enabled)} data-pip-flip>
                  {queue.data.enabled ? "Switch Teach Pip off" : "Switch Teach Pip on for every class"}
                </button>
                {flip.isError && <span role="alert" className="text-hec-danger">That could not be saved.</span>}
              </div>
            ) : !queue.data.enabled ? (
              <p className="mt-1 text-hec-ink-soft">An admin switches it on.</p>
            ) : null}
          </div>

          <div className="space-y-3">
            <h3 className="font-display text-hec-h3 font-medium text-hec-ink">Talks to read ({waiting.length})</h3>
            {waiting.length === 0 && <p className="text-hec-small text-hec-ink-soft">Nothing is waiting for you.</p>}
            <ul className="space-y-3">
              {[...waiting, ...read].map((t, i) => (
                <li key={t.id} className="rounded-hec-md border border-hec-line bg-hec-raised p-4">
                  {i === waiting.length && read.length > 0 && <p className="mb-3 text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">Already read (last 30 days)</p>}
                  <button
                    type="button" aria-expanded={open === t.id} onClick={() => setOpen((o) => (o === t.id ? null : t.id))}
                    className={cn("flex w-full flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-left", FOCUS)}
                  >
                    <span className="text-hec-body font-medium text-hec-ink">
                      {t.concern && <AlertTriangle className="mr-2 inline h-4 w-4 text-hec-danger" aria-label="Read first" />}
                      {names.get(t.studentId) ?? t.studentName}
                      <span className="ml-2 font-normal text-hec-ink-soft">{t.unitTitle}</span>
                    </span>
                    <span className="text-hec-small tabular-nums text-hec-ink-soft">
                      {t.day} · spoke {t.childTurns} time{t.childTurns === 1 ? "" : "s"}{t.status === "reviewed" ? ` · ${t.covered.length} of ${t.ideas.length} ideas approved` : ""}
                    </span>
                  </button>
                  {open === t.id && (
                    <Talk talk={t} onSaved={() => { setOpen(null); void qc.invalidateQueries({ queryKey: ["pip-queue"] }); }} />
                  )}
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}

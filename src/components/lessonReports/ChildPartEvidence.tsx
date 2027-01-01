import { Check, Hourglass, Info, Lock, Plus, RefreshCw, TriangleAlert } from "lucide-react";
import { ErrorState, StatusBadge, TextLink } from "@/components/aurelia";
import { ServerDetails } from "@/components/lessonWorkspace/ServerDetails";
import { Button } from "@/components/ui/button";
import {
  CHILD_PARTS_NOT_YET, OLD_PARTS_LINE, howWords, lineAdded, micsLine, nobodyNamedWords, partsSummary, quoteText, readTrouble, writtenBy, type ChildrenMeta, type PartsFreshness,
} from "@/lib/childPartEvidence";
import type { ChildEvidence, ChildEvidenceUse } from "@/lib/lessonReportApproval";
import { mmss } from "@/lib/lessonMonitor";
import { hanoiDateTime, seekParamOf } from "@/lib/lessonWorkspace";

/**
 * Each child's part of the lesson report, for the teacher who checks it (owner, 11 Dec 2026: "it must contain real
 * details from the class"). supabase/functions/_lib/child-highlights.ts writes a child's highlight from that child's
 * own lines of the recording; these three pieces show, staff only, what it stood on:
 *   WriteChildPartsButton  "Write the children's parts again" (the section's one action): the teacher names voices
 *                          after the first draft is built, and this takes them in without rebuilding the rest.
 *   ChildPartsStatus       how many parts quote a child's own words, why the AI did not write them when it did not,
 *                          and what changed in the recording since they were written.
 *   ChildPartEvidence      one child's quoted lines with their moments (each opens the recording there, in a new
 *                          tab, so the page's edits stay), why there is little when there is little, and the lines
 *                          heard at the child's mic that the app would not quote by itself: the teacher, who was in
 *                          the room, may add one.
 * Presentational: the page owns the draft, the edits and the calls. Nothing here is shown to a family.
 */

const StaffOnly = () => <StatusBadge tone="neutral" icon={Lock}>Staff only</StatusBadge>;

/** The recording at a moment, for a new tab (the workspace cues its player from the address once, when it opens). */
const momentHref = (t: number) => `${typeof window === "undefined" ? "" : window.location.pathname}?view=recording&t=${seekParamOf(t)}`;

/** A line's moment: opens the recording there in a new tab. */
function MomentLink({ t, name }: { t: number; name: string }) {
  return (
    <TextLink href={momentHref(t)} external className="shrink-0 tabular-nums">
      <span className="sr-only">Open the recording at </span>{mmss(t)}<span className="sr-only">, a line of {name}, in a new tab</span>
    </TextLink>
  );
}

export function WriteChildPartsButton({ busy, running, onClick }: {
  /** A draft run of any kind is starting or under way: nothing new may start. */
  busy: boolean;
  /** The run under way is this one. */
  running: boolean;
  onClick: () => void;
}) {
  return (
    <Button type="button" variant="outline" size="sm" className="whitespace-normal text-left" onClick={onClick} disabled={busy} aria-busy={running || undefined}>
      {running ? <Hourglass aria-hidden="true" className="h-4 w-4" /> : <RefreshCw aria-hidden="true" className="hidden h-4 w-4 sm:block" />}
      {running ? "Writing the children's parts…" : "Write the children's parts again"}
    </Button>
  );
}

export function ChildPartsStatus({ meta, freshness, stale, canEdit, failure, onRetry, retrying }: {
  /** `draft.sources.children` (null: a draft built before the engine). */
  meta: ChildrenMeta | null;
  /** Live freshness & naming diagnosis from the lesson monitor report, when readable by this login. */
  freshness?: PartsFreshness | null;
  /** What changed in the recording since the parts were written (staleReasons), one sentence each. */
  stale: string[];
  canEdit: boolean;
  /** The last "Write the children's parts again" was refused: the server's own words go behind Details. */
  failure: { detail: string | null } | null;
  onRetry: () => void;
  retrying: boolean;
}) {
  const trouble = meta ? readTrouble(meta) : null;
  const mics = meta ? micsLine(meta) : null;
  const zeroNamed = !!meta && meta.lines === "ok" && meta.byModel + meta.byRules === 0;
  const whyNone = zeroNamed
    ? nobodyNamedWords(meta.whyNone ?? freshness?.whyNone ?? null, meta.unansweredVoices ?? freshness?.waiting ?? 0)
    : null;
  return (
    <div className="mb-4 space-y-3">
      <div className="space-y-1 border-l-2 border-hec-line pl-3 text-hec-caption text-hec-ink-soft">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-medium text-hec-ink">Where the children's parts come from</span>
          <StaffOnly />
        </div>
        <p>
          {meta ? partsSummary(meta) : OLD_PARTS_LINE}
          {meta?.at ? <> Written <span className="tabular-nums">{hanoiDateTime(meta.at)}</span>.</> : null}
        </p>
        {trouble ? <p className="text-hec-ink">{trouble}</p> : null}
        {mics ? <p>{mics}</p> : null}
      </div>
      {whyNone && (
        <div role="status" data-why-nobody-named=""
          className="flex items-start gap-3 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-4 text-hec-small text-hec-ink">
          <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" />
          <div className="min-w-0 space-y-1">
            <p className="font-medium text-hec-ink">{whyNone.reason}</p>
            {whyNone.reminder ? <p className="text-hec-ink-soft">{whyNone.reminder}</p> : null}
          </div>
        </div>
      )}
      {stale.length > 0 && (
        <div role="status" aria-live="polite" aria-atomic="true"
          className="flex items-start gap-3 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-4 text-hec-small text-hec-ink">
          <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" />
          <p className="min-w-0">
            {stale.join(" ")} {canEdit ? "Write the children's parts again to take that in." : "The class's teacher can write the children's parts again to take that in."}
          </p>
        </div>
      )}
      {failure && (
        <ErrorState title="The children's parts were not started"
          // The site ahead of the function (minutes after an update): said as it is, with nothing to look up.
          body={failure.detail === CHILD_PARTS_NOT_YET ? <p>{CHILD_PARTS_NOT_YET} Families see what they saw before.</p>
            : <><p>Nothing was changed, and families see what they saw before. Try again; if it keeps failing, tell the office.</p><ServerDetails detail={failure.detail} /></>}
          onRetry={canEdit ? onRetry : undefined} retrying={retrying} retryingLabel="Starting…" />
      )}
    </div>
  );
}

function UsedLine({ u, name }: { u: ChildEvidenceUse; name: string }) {
  if (u.how === "points") return <li className="text-hec-ink">{u.quote}, given in this lesson.</li>;
  if (u.how === "work") {
    return <li className="min-w-0 break-words text-hec-ink"><span className="text-hec-ink-soft">Handed-in work: </span>“{u.quote}”</li>;
  }
  return (
    <li className="flex items-start gap-3">
      {u.t >= 0 ? <MomentLink t={u.t} name={name} /> : null}
      <div className="min-w-0 space-y-0.5 py-2.5">
        <p className="break-words text-hec-ink">“{u.quote}” <span className="text-hec-caption text-hec-ink-soft">({howWords(u.how)})</span></p>
        {u.after ? <p className="break-words text-hec-caption text-hec-ink-soft">Just before: “{u.after}”</p> : null}
      </div>
    </li>
  );
}

export function ChildPartEvidence({ evidence, name, highlight, canAdd, onAdd }: {
  evidence: ChildEvidence;
  /** The child's official name as the page shows it. */
  name: string;
  /** The highlight as it stands on the page, to mark a line already in it. */
  highlight: string;
  /** Whether a line may be added now (the class list has the child's name, and the person may edit). */
  canAdd: boolean;
  onAdd: (text: string) => void;
}) {
  return (
    <div className="space-y-2 border-l-2 border-hec-line pl-3 text-hec-small">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-hec-small font-semibold text-hec-ink">Where this comes from</h3>
        <StaffOnly />
      </div>
      <p className="text-hec-caption text-hec-ink-soft">{writtenBy(evidence)}</p>
      {evidence.used.length > 0 && (
        <ul className="space-y-1">
          {evidence.used.map((u, i) => <UsedLine key={`${u.how}-${u.t}-${i}`} u={u} name={name} />)}
        </ul>
      )}
      {evidence.note ? (
        <p className="flex items-start gap-2 text-hec-caption text-hec-ink">
          <Info aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-hec-ink-soft" />
          <span className="min-w-0">{evidence.note}</span>
        </p>
      ) : null}
      {evidence.recall.length > 0 && (
        <div className="space-y-1">
          <p className="text-hec-caption text-hec-ink-soft">To remember the lesson by. Families never see this: tap what you saw {name} do.</p>
          <ul className="space-y-1">
            {evidence.recall.map((m, i) => (
              <li key={`${m.how}-${m.t}-${i}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                {m.t >= 0 ? <MomentLink t={m.t} name={name} /> : null}
                <span className="min-w-0 flex-1 basis-48 break-words text-hec-ink">{m.how === "work" ? "Written work" : "The teacher said"}: “{quoteText(m.text)}”</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {evidence.maybe.length > 0 && (
        <div className="space-y-1">
          <p className="text-hec-caption text-hec-ink-soft">
            Heard at {name}'s mic, but it may be another voice, so the app did not quote it. Add a line only if you know {name} said it.
          </p>
          <ul className="divide-y divide-hec-line">
            {evidence.maybe.map((m, i) => {
              const added = lineAdded(highlight, m.text);
              return (
                <li key={`${m.t}-${i}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1">
                  {m.t >= 0 ? <MomentLink t={m.t} name={name} /> : null}
                  <span className="min-w-0 flex-1 basis-48 break-words text-hec-ink">“{quoteText(m.text)}”</span>
                  <Button type="button" size="sm" variant="outline" disabled={!canAdd || added}
                    aria-label={added ? `Added to ${name}'s highlight: the line at ${mmss(Math.max(0, m.t))}` : `Add the line at ${mmss(Math.max(0, m.t))} to ${name}'s highlight`}
                    onClick={() => onAdd(m.text)}>
                    {added ? <Check aria-hidden="true" className="h-4 w-4" /> : <Plus aria-hidden="true" className="h-4 w-4" />}
                    {added ? "Added" : "Add to the highlight"}
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

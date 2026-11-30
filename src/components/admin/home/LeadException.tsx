/**
 * Admin home > "Start here": the one decision the home leads with (brief s.4, Administrator: "Lead with the most
 * important verified exception, the affected record, the reason and its action").
 *
 * Which row it is: home/leadChoice.ts (`chooseLead`, through useDecisions): the first verified row in the list's
 * order of importance (the biggest balance to check, then Reports > Checks, the review queues, admissions, teaching,
 * front desk), held as a skeleton while a read that could outrank it is still running, and saying so when a read
 * that could have outranked it failed. The list below leaves this row out (`AdminAlerts leadShownAbove`), so it is
 * said once.
 *
 * It names the record in full (a family, a child, a queue), gives the reason in the row's own words and figures (a
 * balance's amount through `Money`, as the server gave it), and its action opens the exact record at once.
 *
 * Motion ("Executive Pulse", MOTION_SYSTEM s.6): on the day's first arrival a brass rule draws down its left edge
 * once (`data` duration), a quiet shift of emphasis to this row; "calm" fades the rule in, "off" shows it at once,
 * and every other visit it is simply there. Only the rule moves (transform / opacity); the words, the amount and the
 * action are on screen and usable from the first frame, and a new lead (another row) does not replay it the same day.
 *
 * C2 ADM (R5): a balance's lead says the amount, the period and who owes it, never "unpaid since" (H1); it says when
 * its answer was read and "Checking again…" while the home reads it afresh on return (H3); its link carries the way
 * back to Home; the skeleton waits only for a read that could outrank the row, not for the slowest read (Minor).
 */
import { useId } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EYEBROW, NAME } from "@/components/aurelia";
import { useFirstArrival } from "@/components/fx/Arrive";
import { ease, motionDur, useMotionLevel } from "@/components/fx/motion";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import {
  BalancesDefinition,
  HOME_RETURN,
  ReadAt,
  groupTitle,
  readAtOfRow,
  rowName,
  useDecisionsFromHome,
  type DecisionRow,
} from "@/components/admin/AdminAlerts";
import { joinNames } from "./leadChoice";

/** The same frame in every state, so nothing jumps when the lead arrives. */
const FRAME = "relative min-w-0 border-y border-hec-line py-5 pl-5 sm:pl-6";

function LeadSkeleton() {
  return (
    <div role="status" aria-live="polite" className={FRAME}>
      <span className="sr-only">Finding what needs a decision first</span>
      <span aria-hidden="true" className="absolute bottom-0 left-0 top-0 w-1 rounded-full bg-hec-line" />
      <div aria-hidden="true" className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-8">
        <div className="min-w-0 flex-1 space-y-3">
          <span className="hec-skeleton block h-3 w-28 rounded-hec-sm bg-hec-sunken" />
          <span className="hec-skeleton block h-8 w-64 max-w-full rounded-hec-sm bg-hec-sunken" />
          <span className="hec-skeleton block h-4 w-80 max-w-full rounded-hec-sm bg-hec-sunken" />
        </div>
        <span className="hec-skeleton block h-11 w-full rounded-hec-md bg-hec-sunken sm:w-44" />
      </div>
    </div>
  );
}

function LeadBlock({
  row,
  skipped,
  definitionMonth,
  readAt,
  announceReadAt = true,
}: {
  row: DecisionRow;
  skipped: string[];
  /** The month the balances are counted before, when this block must say what a balance is; else null. */
  definitionMonth: string | null;
  readAt: { at: number; refreshing: boolean } | null;
  /** False when the list below already announces "Checking again…" (one live region per screen). */
  announceReadAt?: boolean;
}) {
  const { user } = useAuth();
  const titleId = useId();
  // Its own once-a-day record (the greeting's Welcome keeps "admin-home"), so the emphasis plays on the first day's
  // arrival of the lead itself, which may come a moment after the header.
  const first = useFirstArrival("admin-home-lead", user?.id);
  const level = useMotionLevel();
  const play = first && level !== "off";
  const calm = level === "calm";
  const showFigure = !row.single && row.figure !== undefined;
  const others = skipped.length === 1 ? "it" : "they";

  return (
    <section aria-labelledby={titleId} className={FRAME}>
      <motion.span
        aria-hidden="true"
        className="absolute bottom-0 left-0 top-0 w-1 origin-top rounded-full bg-hec-brass"
        initial={play ? (calm ? { opacity: 0 } : { scaleY: 0 }) : false}
        animate={{ opacity: 1, scaleY: 1 }}
        transition={play ? { duration: motionDur.data, ease } : { duration: 0 }}
      />
      <div className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-8">
        <div className="min-w-0 space-y-2">
          <p className={EYEBROW}>Start here · {groupTitle(row.group)}</p>
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
            <h2 id={titleId} className={cn(NAME, "font-display text-hec-h1 font-medium text-hec-ink")}>
              {row.title}
            </h2>
            {showFigure ? (
              <span className="whitespace-nowrap text-hec-h2 font-semibold tabular-nums text-hec-brass">{row.figure}</span>
            ) : null}
            {row.leadBadge ?? row.badge}
          </div>
          {row.detail ? <div className="max-w-prose text-hec-body tabular-nums text-hec-ink-soft">{row.detail}</div> : null}
          {definitionMonth ? <BalancesDefinition thisMonth={definitionMonth} /> : null}
          {readAt ? <ReadAt at={readAt.at} refreshing={readAt.refreshing} announce={announceReadAt} /> : null}
          {skipped.length > 0 ? (
            <p className="max-w-prose text-hec-small text-hec-ink-soft">
              Put first without {joinNames(skipped)}: {others} could not be read, so something more urgent may be
              missing (see below).
            </p>
          ) : null}
        </div>
        {row.link ? (
          <Button asChild className="h-auto w-full whitespace-normal py-3 sm:w-auto lg:shrink-0">
            <Link to={row.link} state={HOME_RETURN} aria-label={rowName(row)}>
              {row.action ?? "Open"}
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        ) : null}
      </div>
    </section>
  );
}

/** The "Start here" block, read from the home's DecisionsProvider. Nothing at all when nothing is waiting. */
export function LeadException() {
  const d = useDecisionsFromHome();
  if (!d) return null;
  // Only a read that could outrank the first candidate holds the block (chooseLead answers "pending" then); the
  // slowest read below it no longer does (R5 Minor: the balances' row waited for the attendance read).
  if (d.lead.state === "pending") return <LeadSkeleton />;
  if (d.lead.state === "none") return null;
  const lead = d.lead.row;
  // What a balance is, said ONCE on the page: here when the lead is the only balance (the list says it under its
  // Money caption whenever another balance is listed there).
  const listShowsBalances = d.rows.some((r) => (r.balance || r.id === "balance-none") && r.id !== lead.id);
  const definitionMonth = lead.balance && !listShowsBalances ? d.thisMonth : null;
  // When it was read, also once per read (C3, R6 Minor): a balance's time is the list's when the list shows balances
  // (the same read), so the lead leaves it out; another read's time stays here but silent, since the list's Money
  // line is already the screen's one "Checking again…" announcement.
  const ownReadAt = readAtOfRow(d, lead);
  const readAt = lead.balance && listShowsBalances ? null : ownReadAt;
  // keyed by the row: a different lead is a new block (its emphasis does not replay the same day: useFirstArrival)
  return (
    <LeadBlock
      key={lead.id}
      row={lead}
      skipped={d.lead.skipped}
      definitionMonth={definitionMonth}
      readAt={readAt}
      announceReadAt={!listShowsBalances}
    />
  );
}

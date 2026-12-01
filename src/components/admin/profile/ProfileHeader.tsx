/**
 * The one header shape of the three administrator profiles (student, teacher,
 * family): the way back to the directory, the full name in the serif (never
 * cut), the role and the status in words, the key facts as a quiet StatRow,
 * the page's own actions (at most one filled), and a "Needs a decision" line
 * built only from what the page has already read.
 * Aurelia C1 ADM-PROFILES. Presentational: it takes data and callbacks and
 * never fetches or writes.
 *
 * Motion (admin: precise and subtle): the first time a record's profile is
 * shown in this page load, the header's parts and then the page body arrive in
 * reading order (opacity and an 8 px rise, 240 ms each, the whole group inside
 * 320 ms: `stagger` of src/components/fx/motion.ts). A second visit to the same
 * record, a tab change, a refetch or any re-render shows everything at once.
 * Motion level "calm" fades the parts together with no rise; "off" (and the
 * device's reduced-motion request) shows everything at once. Nothing is hidden
 * from input: no part sets pointer-events, and content is usable from the first
 * frame. Nothing here animates a money figure.
 */
import * as React from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { carry } from "@/components/fx/Carry";
import { dur, ease, stagger, useMotionLevel } from "@/components/fx/motion";
import { FOCUS, PageHeader, Stat, StatRow, StatusBadge, type Tone } from "@/components/aurelia";
import type { Decision, DecisionAction } from "./profileDecisions";

// ---------------------------------------------------------------- arrival (once per record per page load)

interface ArrivalState {
  play: boolean;
  calm: boolean;
}

const ArrivalContext = React.createContext<ArrivalState>({ play: false, calm: false });

/** Records whose profile has already been shown in this page load (module memory; nothing is stored). */
const arrived = new Set<string>();

/**
 * Decides, once when it mounts, whether this profile's parts arrive in order.
 * Renders no element of its own, so the Page's spacing between its children
 * stays as it is. Give it a `key` of the record id, so a different record
 * starts fresh.
 */
export function ProfileArrival({ id, children }: { id: string; children: React.ReactNode }) {
  const level = useMotionLevel();
  const reduced = useReducedMotion();
  const [first] = React.useState(() => !arrived.has(id));
  React.useEffect(() => {
    arrived.add(id);
  }, [id]);
  const value = React.useMemo<ArrivalState>(
    () => ({ play: first && level !== "off" && reduced !== true, calm: level === "calm" }),
    [first, level, reduced],
  );
  return <ArrivalContext.Provider value={value}>{children}</ArrivalContext.Provider>;
}

/**
 * One part of the arrival, in reading order (`index` 0, 1, 2 ...). On every
 * visit but the first it renders at its final state; `initial` is read only
 * when it mounts, so a later re-render never replays it.
 */
export function ArrivalBeat({
  index,
  className,
  children,
}: {
  index: number;
  className?: string;
  children: React.ReactNode;
}) {
  const { play, calm } = React.useContext(ArrivalContext);
  return (
    <motion.div
      className={className}
      initial={play ? (calm ? { opacity: 0 } : { opacity: 0, y: 8 }) : false}
      animate={{ opacity: 1, y: 0 }}
      transition={play ? { duration: dur.reveal, delay: calm ? 0 : stagger(index), ease } : { duration: 0 }}
    >
      {children}
    </motion.div>
  );
}

// ---------------------------------------------------------------- pieces

/**
 * "Back to students (filtered)": a quiet link above the header, 44 px tall, with the focus ring. The one way-back
 * recipe of the record pages (the profiles and the class page, C2). `state` hands the directory its search
 * (never in the address).
 */
export function BackLink({ to, label, state }: { to: string; label: string; state?: unknown }) {
  return (
    <Link
      to={to}
      state={state}
      className={cn(
        "inline-flex min-h-hec-target items-center gap-2 rounded-hec-sm text-hec-small font-medium text-hec-ink-soft underline-offset-4 transition-colors duration-hec-hover ease-hec hover:text-hec-ink hover:underline",
        FOCUS,
      )}
    >
      <ArrowLeft aria-hidden="true" className="h-4 w-4 shrink-0" />
      <span className="min-w-0 whitespace-normal break-words">{label}</span>
    </Link>
  );
}

/**
 * A fact's value at body size inside a Stat (whose own figure size is for
 * numbers): it wraps, whole, instead of running out of its column. `breakAll`
 * for an e-mail address, which has no space to wrap at.
 */
export function FactValue({
  children,
  breakAll = false,
  quiet = false,
}: {
  children: React.ReactNode;
  breakAll?: boolean;
  quiet?: boolean;
}) {
  return (
    <span
      className={cn(
        "block min-w-0 whitespace-normal text-hec-body [hyphens:none] [overflow-wrap:anywhere]",
        quiet ? "font-normal text-hec-ink-soft" : "font-medium text-hec-ink",
        breakAll && "break-all",
      )}
    >
      {children}
    </span>
  );
}

/** A link inside a fact (a class, a family): ink, underlined on hover, with the focus ring. */
export const FACT_LINK = cn("rounded-hec-sm text-hec-ink underline-offset-4 hover:underline", FOCUS);

/**
 * The linked sign-in, in words. The page looks the address up with the one
 * call it always made (`manage-admin-users` listUsers); when that call failed
 * the fact says so instead of reading as "not linked".
 */
export function SignInValue({
  linked,
  email,
  lookupFailed,
  sameAsLabel,
}: {
  /** The record has a linked user id. */
  linked: boolean;
  /** The address found for it, if any. */
  email?: string | null;
  /** The lookup itself failed (not "no such user"). */
  lookupFailed?: boolean;
  /** Words to show instead of the address when it is the one already shown on the page. */
  sameAsLabel?: string;
}) {
  if (!linked) return <FactValue quiet>Not linked</FactValue>;
  if (email) return sameAsLabel ? <FactValue>{sameAsLabel}</FactValue> : <FactValue breakAll>{email}</FactValue>;
  if (lookupFailed) return <FactValue quiet>Linked; the address could not be loaded</FactValue>;
  return <FactValue quiet>Linked; the address was not found</FactValue>;
}

/** One key fact of the header. */
export interface ProfileFact {
  id: string;
  label: string;
  /** Already worded (a FactValue). When it cannot be computed, words that say so, never 0. */
  value: React.ReactNode;
  hint?: React.ReactNode;
}

/**
 * TextLink's own look, for a decision's action. C4 (R7-ADMIN Minor): the 44 px target is kept by padding with an
 * equal negative margin (as the home's "How this is worked out"), so a link that wraps under its sentence sits one
 * small gap below it instead of 42 px, and every item is the same distance from the next. The item's row gap (12 px)
 * is as tall as the target's reach above the link, so the target never covers the sentence's last line.
 */
const DECISION_LINK = cn(
  "-my-3 inline-flex min-h-hec-target items-center rounded-hec-sm text-hec-small font-medium text-hec-brass underline-offset-4 transition-colors duration-hec-hover ease-hec hover:underline",
  FOCUS,
);

/**
 * A decision link's words with its arrow in the same run of text, joined to the last word by a no-break space, so a
 * label that wraps keeps "→" after its last word ("Open <child>'s / bills →"), never alone at the row's far edge.
 */
function DecisionLinkWords({ label }: { label: string }) {
  return (
    <span className="min-w-0 whitespace-normal break-words [hyphens:none]">
      {label}
      <span aria-hidden="true">{" →"}</span>
    </span>
  );
}

/**
 * "Needs a decision": one line per item, each with its sentence and one action.
 * Renders nothing when there is nothing to decide. Status is never colour
 * alone: the heading's words and an icon carry it.
 */
export function DecisionLine({
  items,
  onAction,
  words,
}: {
  items: Decision[];
  onAction: (action: DecisionAction) => void;
  /**
   * A decision's sentence drawn richer than its plain `text`, by the decision's id (C4: the family's balance with
   * its figure and each child's name kept whole). Same words as `text`.
   */
  words?: Partial<Record<string, React.ReactNode>>;
}) {
  const headingId = React.useId();
  if (items.length === 0) return null;
  return (
    <section aria-labelledby={headingId} className="min-w-0 border-l-2 border-hec-warn pl-4">
      <h2 id={headingId} className="flex items-center gap-2 text-hec-small font-medium text-hec-ink">
        <TriangleAlert aria-hidden="true" className="h-4 w-4 shrink-0 text-hec-warn" />
        <span>
          Needs a decision <span className="tabular-nums text-hec-ink-soft">({items.length})</span>
        </span>
      </h2>
      <ul className="mt-1 space-y-0">
        {items.map((item) => (
          <li key={item.id} className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-3 py-2">
            <span className="min-w-0 whitespace-normal break-words text-hec-body text-hec-ink">
              {words?.[item.id] ?? item.text}
            </span>
            {item.action ? (
              item.action.kind === "route" ? (
                // A route may hand its page something in the history state (a search, never in the address).
                <Link to={item.action.to} state={item.action.state} className={DECISION_LINK}>
                  <DecisionLinkWords label={item.action.label} />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => onAction(item.action as DecisionAction)}
                  className={DECISION_LINK}
                >
                  <DecisionLinkWords label={item.action.label} />
                </button>
              )
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------- the header

export interface ProfileHeaderProps {
  /** The way back (`useProfileReturn` / `returnLink` in ./returnPath): where, its words, and its history state. */
  back: { to: string; label: string; state?: unknown };
  /** The role in words: "Student", "Teacher", "Family". */
  eyebrow: string;
  /** The full name. Wraps, never truncates. */
  name: string;
  /** The view-transition name the directory row carries (`student-<id>`). */
  carryName?: string;
  /** The photo, and its quiet action when it has one. */
  avatar?: React.ReactNode;
  /** The record's state in words: "Active", "Inactive since 3 Mar 2026". */
  status: { tone: Tone; label: string };
  /** Words after the status: "In 2 classes now". */
  summary?: React.ReactNode;
  /** Quiet contact facts under the status line. */
  meta?: React.ReactNode;
  /** Key facts, in a quiet StatRow. */
  facts?: ProfileFact[];
  /** The page's own actions, the one filled button first. */
  actions?: React.ReactNode;
  /** What needs a decision (profileDecisions.ts); nothing shown when empty. */
  decisions?: Decision[];
  onDecision?: (action: DecisionAction) => void;
  /** A decision's sentence drawn richer than its plain text, by its id (DecisionLine's `words`). */
  decisionWords?: Partial<Record<string, React.ReactNode>>;
}

/** Column count of the facts row from `lg`. */
function factColumns(n: number): 2 | 3 | 4 {
  // Full rows where possible: 4 as one row, 5 and 6 as rows of three.
  if (n === 4 || n >= 7) return 4;
  if (n === 3 || n === 5 || n === 6) return 3;
  return 2;
}

export function ProfileHeader({
  back,
  eyebrow,
  name,
  carryName,
  avatar,
  status,
  summary,
  meta,
  facts,
  actions,
  decisions,
  onDecision,
  decisionWords,
}: ProfileHeaderProps) {
  const factList = facts ?? [];
  const decisionList = decisions ?? [];
  // C2 (R5 Minor): on a phone "Needs a decision" comes before the facts (it sat at the fold); from sm, after them.
  // Flex order with a gap, not space-y, so the spacing follows the order shown.
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="order-1 min-w-0 space-y-2">
        <ArrivalBeat index={0}>
          <BackLink to={back.to} label={back.label} state={back.state} />
        </ArrivalBeat>
        <ArrivalBeat index={1} className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start">
          {avatar ? <div className="shrink-0 sm:mt-2">{avatar}</div> : null}
          <PageHeader
            className="min-w-0 flex-1"
            eyebrow={eyebrow}
            title={
              <span
                style={carryName ? { viewTransitionName: carry(carryName) } : undefined}
                className="inline-block max-w-full"
              >
                {name}
              </span>
            }
            description={
              <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
                <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                {summary ? <span className="min-w-0 text-hec-body text-hec-ink-soft">{summary}</span> : null}
              </span>
            }
            meta={meta}
            actions={actions}
            // C2 (R5 Major P1): the actions on their own row under the status line, so the full name has the
            // header's whole measure at 1280 px instead of three serif lines beside the buttons.
            actionsPlacement="below"
          />
        </ArrivalBeat>
      </div>
      {factList.length > 0 ? (
        <ArrivalBeat index={2} className="order-3 sm:order-2">
          <StatRow columns={factColumns(factList.length)} phoneColumns={2} className="gap-y-6" aria-label="Key facts">
            {factList.map((fact) => (
              <Stat key={fact.id} label={fact.label} value={fact.value} hint={fact.hint} />
            ))}
          </StatRow>
        </ArrivalBeat>
      ) : null}
      {decisionList.length > 0 && onDecision ? (
        <ArrivalBeat index={3} className="order-2 sm:order-3">
          <DecisionLine items={decisionList} onAction={onDecision} words={decisionWords} />
        </ArrivalBeat>
      ) : null}
    </div>
  );
}

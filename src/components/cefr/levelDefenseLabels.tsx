/**
 * The three kinds of level a staff screen of Level Defence shows, and the one
 * way each of them looks (Aurelia ADM-TEACHING round 2, review R1 finding 7).
 *
 *   APPROVED   a teacher approved it (cefr_assessments): the child and the
 *              family can see it. The ONLY kind in the success tone and the
 *              only one worded "Approved".
 *   CASE       the defence outcome the system calculated from the whole case
 *              (cefr_level_claims.status defended / not_defended,
 *              case_summary.defended): brass when it reaches the claim,
 *              neutral when not, worded "Case" and never "Approved".
 *   ASSISTANT  an AI estimate or draft (the evidence audit's verdict and
 *              recommendation, the test grader's estimate, a level draft):
 *              quiet, dashed outline, worded "Assistant's ...", never green or red.
 *
 * Presentational only: no reads, no writes.
 */
import type { ReactNode } from "react";
import { Scale, Sparkles } from "lucide-react";
import { StatusBadge } from "@/components/aurelia";
import { cn } from "@/lib/utils";

/** An AI estimate or draft: a quiet dashed chip. Never a success or danger tone. */
export function AssistantBadge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <StatusBadge
      tone="neutral"
      icon={Sparkles}
      className={cn("whitespace-nowrap border-dashed border-hec-ink-faint bg-transparent text-hec-ink-soft", className)}
    >
      {children}
    </StatusBadge>
  );
}

/** The system's calculated outcome from the whole case: waiting for a teacher, never "Approved". */
export function CaseBadge({ defended, children, className }: { defended: boolean; children: ReactNode; className?: string }) {
  return (
    <StatusBadge tone={defended ? "brass" : "neutral"} icon={Scale} className={cn("whitespace-nowrap", className)}>
      {children}
    </StatusBadge>
  );
}

/** A level a teacher approved: the child and the family see it. */
export function ApprovedBadge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <StatusBadge tone="success" className={cn("whitespace-nowrap", className)}>
      {children}
    </StatusBadge>
  );
}

/** The key to the three kinds, said once where they appear together. */
export function LevelKindsKey({ className }: { className?: string }) {
  return (
    <dl className={cn("grid gap-x-4 gap-y-2 text-hec-small sm:grid-cols-[auto_1fr]", className)}>
      <dt><ApprovedBadge>Approved</ApprovedBadge></dt>
      <dd className="text-hec-ink-soft">A teacher approved it. The child and the family see it.</dd>
      <dt><CaseBadge defended>Case</CaseBadge></dt>
      <dd className="text-hec-ink-soft">The system's calculation from the whole case. Waiting for a teacher; the child does not see it.</dd>
      <dt><AssistantBadge>Assistant's draft</AssistantBadge></dt>
      <dd className="text-hec-ink-soft">An estimate the assistant (AI) made. Staff only until a teacher approves a level.</dd>
    </dl>
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-10-20..." -> "20 Oct 2026", read from the string itself (no time-zone shift). */
export function dayLabel(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ""));
  if (!m) return String(iso ?? "");
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
}

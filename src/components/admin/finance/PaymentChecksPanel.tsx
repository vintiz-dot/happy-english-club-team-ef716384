/**
 * The early-warning list for one month: every finding from
 * src/lib/finance/paymentChecks.ts, grouped by what kind of problem it is,
 * worst first. Shared by Finance > Recorded and Reports > Executive, so both
 * show the same faults in the same words. Render only.
 */
import { useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Info, OctagonAlert } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatVND } from "@/lib/money";
import { FOCUS } from "@/components/aurelia";
import {
  CHECK_INFO,
  SEVERITY_ORDER,
  type CheckKind,
  type CheckResult,
  type Finding,
  type Severity,
} from "@/lib/finance/paymentChecks";

export const SEVERITY_LABEL: Record<Severity, string> = { error: "Must fix", warning: "Check", note: "Note" };
/** A count in words ("2 must fix", "5 to check", "1 note", "0 notes"; R6 Minor 10: "0 note"). */
function countWords(s: Severity, n: number): string {
  return s === "error" ? `${n} must fix` : s === "warning" ? `${n} to check` : `${n} note${n === 1 ? "" : "s"}`;
}
export const SEVERITY_BADGE: Record<Severity, "destructive" | "warning" | "secondary"> = {
  error: "destructive",
  warning: "warning",
  note: "secondary",
};
const ICON: Record<Severity, typeof OctagonAlert> = { error: OctagonAlert, warning: AlertTriangle, note: Info };

interface Props {
  checks: CheckResult;
  names: Map<string, string>;
  monthLabel: string;
  /** Collapse notes by default (the Executive view only wants the count). */
  compact?: boolean;
  onSelectStudent?: (studentId: string) => void;
}

export function PaymentChecksPanel({ checks, names, monthLabel, compact, onSelectStudent }: Props) {
  const groups = new Map<CheckKind, Finding[]>();
  for (const f of checks.findings) groups.set(f.kind, [...(groups.get(f.kind) ?? []), f]);
  const ordered = [...groups.entries()].sort(
    ([a], [b]) => SEVERITY_ORDER.indexOf(CHECK_INFO[a].severity) - SEVERITY_ORDER.indexOf(CHECK_INFO[b].severity),
  );
  const serious = checks.counts.error + checks.counts.warning;
  const notInstalled = checks.notInstalled ?? [];
  const failed = checks.unavailable.filter((k) => !notInstalled.includes(k));

  return (
    <Card className={checks.counts.error ? "border-hec-danger/40" : undefined}>
      <CardHeader className="pb-3">
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          {serious === 0 ? (
            <CheckCircle2 className="h-5 w-5 text-hec-leaf" aria-hidden />
          ) : (
            <OctagonAlert className={`h-5 w-5 ${checks.counts.error ? "text-hec-danger" : "text-hec-warn"}`} aria-hidden />
          )}
          Discrepancy checks · {monthLabel}
          {/* Only the kinds that were found (C4, R7: a "0 notes" chip sat beside "2 must fix"); with
              none at all the icon and the sentence below say every check passed. */}
          <span className="ml-auto flex flex-wrap gap-1.5">
            {SEVERITY_ORDER.filter((s) => checks.counts[s] > 0).map((s) => (
              <Badge key={s} variant={SEVERITY_BADGE[s]} className="tabular-nums">
                {countWords(s, checks.counts[s])}
              </Badge>
            ))}
          </span>
        </CardTitle>
        <CardDescription>
          {serious === 0
            ? "Every bill matches its payments, every payment is in the ledger, and every label follows the rule."
            : "Bills against their payments, payments against the cash and bank ledger, labels against the rule, bills against the register."}
          {/* How these relate to Reports > Checks (R6 Minor 10: two lists called checks, no sentence). */}
          <span className="mt-1 block">
            These checks cover {monthLabel} only. Reports &gt; Checks is the separate list of problems to work across
            months; its count is the red number on Reports in the menu.
          </span>
          {failed.length > 0 && (
            <span className="mt-1 block text-hec-warn">
              Not checked (the data did not load): {[...new Set(failed.map((k) => CHECK_INFO[k].title))].join("; ")}.
            </span>
          )}
          {notInstalled.length > 0 && (
            <span className="mt-1 block text-hec-warn">
              Not checked (not installed yet): {notInstalled.map((k) => CHECK_INFO[k].title).join("; ")}. Its database migration has not been pasted.
            </span>
          )}
        </CardDescription>
      </CardHeader>
      {ordered.length > 0 && (
        <CardContent className="space-y-2 pt-0">
          {ordered.map(([kind, list]) => (
            <Group
              key={kind}
              kind={kind}
              list={list}
              names={names}
              defaultOpen={!compact && CHECK_INFO[kind].severity === "error"}
              onSelectStudent={onSelectStudent}
            />
          ))}
        </CardContent>
      )}
    </Card>
  );
}

function Group({
  kind, list, names, defaultOpen, onSelectStudent,
}: { kind: CheckKind; list: Finding[]; names: Map<string, string>; defaultOpen: boolean; onSelectStudent?: (id: string) => void }) {
  const [open, setOpen] = useState(defaultOpen);
  const info = CHECK_INFO[kind];
  const Icon = ICON[info.severity];
  const total = list.reduce((s, f) => s + Math.abs(f.amount), 0);
  return (
    <div className="rounded-lg border border-hec-line">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className={`flex min-h-hec-target w-full flex-wrap items-center gap-2 px-3 py-2 text-left text-hec-small ${FOCUS}`}
      >
        {open ? <ChevronDown className="h-4 w-4 shrink-0" aria-hidden /> : <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />}
        <Icon className={`h-4 w-4 shrink-0 ${info.severity === "error" ? "text-hec-danger" : info.severity === "warning" ? "text-hec-warn" : "text-hec-ink-soft"}`} aria-hidden />
        <span className="font-semibold">{info.title}</span>
        <Badge variant={SEVERITY_BADGE[info.severity]} className="tabular-nums">{list.length}</Badge>
        {total > 0 && <span className="ml-auto whitespace-nowrap tabular-nums text-hec-ink-soft">{formatVND(total)}</span>}
      </button>
      {open && (
        <ul className="divide-y divide-hec-line border-t border-hec-line text-hec-small">
          {list.map((f, i) => {
            const name = f.studentId ? names.get(f.studentId) ?? "Unknown student" : "Ledger only";
            return (
              <li key={`${f.kind}-${f.billId ?? f.paymentId ?? i}-${i}`} className="flex flex-col gap-0.5 px-3 py-2 sm:flex-row sm:items-baseline sm:gap-3">
                {/* A name is never cut: it wraps inside its column (DESIGN_SYSTEM s.13). */}
                {f.studentId && onSelectStudent ? (
                  <button type="button" className={`min-h-hec-target shrink-0 whitespace-normal break-words text-left font-medium text-hec-action underline-offset-2 hover:underline sm:w-48 ${FOCUS}`} onClick={() => onSelectStudent(f.studentId!)}>
                    {name}
                  </button>
                ) : (
                  <span className="shrink-0 whitespace-normal break-words font-medium sm:w-48">{name}</span>
                )}
                <span className="min-w-0 text-hec-ink-soft">{f.detail}</span>
                {f.paymentId && <span className="font-mono text-hec-caption text-hec-ink-soft sm:ml-auto">payment {f.paymentId.slice(0, 8)}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

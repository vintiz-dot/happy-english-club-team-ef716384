import { DoorClosed } from "lucide-react";
import { closedName, closedRuns, closedWord, runDates, type ClosedDay } from "@/lib/closedDays";

/** The closed days of a period in words: for a view with no room for the name, or with no grid to put it in. */
export function ClosedDayList({ days, family }: { days: ClosedDay[]; family: boolean }) {
  const runs = closedRuns(days);
  if (!runs.length) return null;
  return (
    <ul aria-label={family ? "Ngày nghỉ (closed days)" : "Closed days"} className="mb-2 space-y-1">
      {runs.map((run) => (
        <li key={run.from} className="flex items-start gap-2 rounded-hec-md border border-hec-line bg-hec-sunken px-3 py-2 text-hec-small text-hec-ink">
          <DoorClosed aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-hec-ink-soft" />
          <span className="min-w-0 break-words">
            <span className="font-semibold">{closedWord(family)}: {closedName(run, family)}</span>{" "}
            <span className="tabular-nums text-hec-ink-soft">{runDates(run)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

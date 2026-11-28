/**
 * Sync one chosen month's lessons with the timetable (the Schedule page).
 *
 * This is the same writing function as Automation > Schedule's "Sync lessons..."
 * (`schedule-sessions`, mode "future-only"), for a month the admin chooses. For
 * lessons dated today or later and not added by hand it may create missing
 * timetable lessons, change a scheduled lesson's teacher to the timetable's,
 * and DELETE scheduled lessons no longer on the timetable; then it asks
 * calculate-payroll to recalculate the month (review R2 M3: it used to be
 * described as "safe to run again", which says nothing of deletions).
 *
 * The function sends `created`, `updated`, `removed` as NUMBERS (the rows are
 * in `createdSessions` / `updatedSessions` / `removedSessions`); this report
 * read `.length` of them and always showed nothing (review R2 M4).
 * The call itself (`invoke("schedule-sessions", { body: { month, mode } })`) is unchanged.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { RefreshCw } from "lucide-react";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { Stat, StatRow, StatusBadge } from "@/components/aurelia";

interface GenerationReport {
  success: boolean;
  month: string;
  normalized: number;
  /** Counts (numbers) from the function; a list is also read, by its length. */
  created: number | unknown[];
  updated?: number | unknown[];
  removed?: number | unknown[];
  refresh?: { payroll?: string; tuition?: string };
  skippedConflicts: any[];
  attention: {
    noTeacherExpected: any[];
    noTeacherExisting: any[];
    heldTimeRefused?: any[];
  };
  perTeacher: any[];
}

/** A count the function may send as a number or as a list (the same rule as ScheduleStatusCard). */
const countOf = (v: number | unknown[] | undefined | null): number =>
  typeof v === "number" ? v : Array.isArray(v) ? v.length : 0;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthWords = (ym: string | undefined): string => {
  const m = /^(\d{4})-(\d{2})$/.exec(ym ?? "");
  return m ? `${MONTHS[Number(m[2]) - 1] ?? m[2]} ${m[1]}` : "the chosen month";
};

export function SessionGenerator({ onSuccess }: { onSuccess?: () => void }) {
  const { toast } = useToast();
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });
  const [isGenerating, setIsGenerating] = useState(false);
  const [report, setReport] = useState<GenerationReport | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);

  // D4 3A: always "future-only"; the include-held mode is retired from this screen.
  const handleGenerate = async (mode: "future-only") => {
    setShowConfirm(false);
    setIsGenerating(true);
    setReport(null);
    try {
      const { data, error } = await supabase.functions.invoke("schedule-sessions", {
        body: { month, mode },
      });

      if (error) throw error;

      if (!data.success) {
        throw new Error(data.reason || data.error || 'Generation failed');
      }

      setReport(data);

      const summary = [
        `Created ${countOf(data.created)}`,
        `teacher changed ${countOf(data.updated)}`,
        `removed ${countOf(data.removed)}`,
      ].join(" · ");

      toast({
        title: `${monthWords(data.month)}: lessons synced`,
        description: summary,
      });

      onSuccess?.();
    } catch (error: any) {
      toast({
        title: "The lessons were not synced",
        description: `${error.message} Some lessons may have changed before it stopped: check the calendar before running it again.`,
        variant: "destructive",
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const which = monthWords(month);
  const payrollNote = report?.refresh?.payroll && report.refresh.payroll !== "ok" ? report.refresh.payroll : null;
  const noTeacherExpected = report?.attention?.noTeacherExpected ?? [];
  const noTeacherExisting = report?.attention?.noTeacherExisting ?? [];

  return (
    <div className="space-y-4">
      <div>
        <Button
          variant="outline"
          className="min-h-hec-target"
          onClick={() => setPanelOpen((v) => !v)}
          aria-expanded={panelOpen}
          aria-controls="session-generator-panel"
        >
          <RefreshCw aria-hidden="true" />
          Sync lessons for a month
        </Button>
      </div>

      {panelOpen && (
        <div id="session-generator-panel" className="space-y-4 border-t border-hec-line pt-4">
          <h2 className="text-hec-h3 font-semibold text-hec-ink">Sync a month's lessons with the timetable</h2>
          <p className="max-w-prose text-hec-small text-hec-ink-soft">
            For the month you choose, lessons from today on that were not added by hand are brought in line with each
            class's weekly timetable: missing lessons are created, a scheduled lesson's teacher is changed to the
            timetable's, and scheduled lessons no longer on the timetable are deleted. Then the month's payroll is
            recalculated. Held, cancelled and hand-added lessons are not changed. It asks first.
          </p>
          <div className="max-w-xs space-y-2">
            <Label htmlFor="month" className="text-hec-small font-medium text-hec-ink">Month</Label>
            <Input
              id="month"
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="min-h-hec-target text-base tabular-nums"
            />
          </div>
          <Button onClick={() => setShowConfirm(true)} disabled={isGenerating} className="min-h-hec-target w-full sm:w-auto">
            {isGenerating ? "Syncing lessons…" : `Sync ${which}'s lessons…`}
          </Button>
        </div>
      )}

      <ConfirmDestructiveDialog
        open={showConfirm}
        onOpenChange={setShowConfirm}
        title={`Sync ${which}'s lessons with the timetable?`}
        description={
          <span className="block space-y-2">
            <span className="block">For lessons from today on that were not added by hand, it may:</span>
            <span className="block">· create lessons that are on a class's weekly timetable but missing;</span>
            <span className="block">· change a scheduled lesson's teacher to the timetable's teacher;</span>
            <span className="block">· delete scheduled lessons that are no longer on the timetable.</span>
            <span className="block">Held, cancelled and hand-added lessons are not changed, and nothing before today is created. Then it recalculates the month's payroll. How many lessons change is known only when it has run: the report says.</span>
          </span>
        }
        keepLabel="Keep the schedule as it is"
        actionLabel="Sync the lessons"
        busyLabel="Syncing…"
        onConfirm={() => handleGenerate("future-only")}
      />

      {report && (
        <section aria-labelledby="generation-report-title" aria-live="polite" className="space-y-4 border-t border-hec-line pt-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="generation-report-title" className="text-hec-h3 font-semibold text-hec-ink">
              {`What the sync did: ${monthWords(report.month)}`}
            </h2>
            <StatusBadge tone="success">Finished</StatusBadge>
          </div>

          <StatRow columns={4} phoneColumns={2}>
            <Stat label="Lessons created" value={countOf(report.created)} />
            <Stat label="Teacher changed" value={countOf(report.updated)} />
            <Stat label="Lessons removed" value={countOf(report.removed)} />
            <Stat label="Skipped: teacher busy" value={report.skippedConflicts?.length || 0} />
          </StatRow>
          {report.normalized > 0 ? (
            <p className="text-hec-small tabular-nums text-hec-ink-soft">
              {`${report.normalized} future lesson${report.normalized === 1 ? " was" : "s were"} marked Held and set back to Scheduled.`}
            </p>
          ) : null}

          {payrollNote ? (
            <p role="alert" className="rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-4 text-hec-small text-hec-ink">
              {`The lessons were synced, but the payroll was not recalculated: ${payrollNote}`}
            </p>
          ) : null}

          {report.skippedConflicts && report.skippedConflicts.length > 0 && (
            <div className="rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-4">
              <p className="mb-1 font-medium text-hec-ink">{`Not created, the teacher is busy: ${report.skippedConflicts.length}`}</p>
              <ul className="space-y-1">
                {report.skippedConflicts.map((conflict: any, idx: number) => (
                  <li key={idx} className="break-words text-hec-small text-hec-ink">
                    <strong>{conflict.class}</strong> on {conflict.date} at {conflict.time}: {conflict.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(noTeacherExpected.length > 0 || noTeacherExisting.length > 0) && (
            <div className="space-y-3 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-4">
              <p className="font-medium text-hec-ink">{`Needs a teacher: ${noTeacherExpected.length + noTeacherExisting.length}`}</p>
              {noTeacherExpected.length > 0 && (
                <div className="space-y-1">
                  <p className="text-hec-small text-hec-ink">
                    {`${noTeacherExpected.length} timetable slot${noTeacherExpected.length === 1 ? " has" : "s have"} no teacher (or an archived one), so no lesson was created:`}
                  </p>
                  <ul className="space-y-1">
                    {noTeacherExpected.map((session: any, idx: number) => (
                      <li key={idx} className="break-words text-hec-small tabular-nums text-hec-ink">
                        <strong>{session.className}</strong> on {session.date} at {session.startTime}–{session.endTime}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {noTeacherExisting.length > 0 && (
                <div className="space-y-1">
                  <p className="text-hec-small text-hec-ink">
                    {`${noTeacherExisting.length} existing lesson${noTeacherExisting.length === 1 ? " has" : "s have"} no teacher:`}
                  </p>
                  <ul className="space-y-1">
                    {noTeacherExisting.map((session: any, idx: number) => (
                      <li key={idx} className="text-hec-small tabular-nums text-hec-ink">
                        Lesson on {session.date} at {session.start_time}–{session.end_time}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {report.perTeacher && report.perTeacher.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-hec-body font-semibold text-hec-ink">Hours per teacher</h3>
              <ul className="divide-y divide-hec-line border-y border-hec-line">
                {report.perTeacher.map((teacher: any, idx: number) => (
                  <li key={idx} className="flex items-start justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="whitespace-normal break-words font-medium text-hec-ink">{teacher.teacher_name}</p>
                      <p className="text-hec-small tabular-nums text-hec-ink-soft">
                        {teacher.sessions.length} lessons · {Math.round(teacher.scheduled_minutes / 60 * 10) / 10} h scheduled
                      </p>
                    </div>
                    <span className="shrink-0 whitespace-nowrap text-hec-small tabular-nums text-hec-ink">
                      {Math.round(teacher.held_minutes / 60 * 10) / 10} h held
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

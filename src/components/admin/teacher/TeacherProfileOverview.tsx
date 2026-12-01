import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ErrorState, SkeletonRows, Stat, StatRow } from "@/components/aurelia";
import { nowBangkok } from "@/lib/date";

/** The figure as the payroll calculation sent it, or null when it did not send one (never NaN, never a silent 0). */
const figure = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

const UNAVAILABLE = "Figure unavailable";
/** The same words in a tile: body size, so it wraps in a phone's two columns instead of running out of the tile. */
const unavailableTile = <span className="whitespace-normal text-hec-body font-normal text-hec-ink-soft">{UNAVAILABLE}</span>;

interface TeacherProfileOverviewProps {
  teacherId: string;
  selectedMonth: string;
  onMonthChange: (month: string) => void;
}

export function TeacherProfileOverview({ teacherId, selectedMonth, onMonthChange }: TeacherProfileOverviewProps) {
  const {
    data: payrollData,
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["teacher-payroll-overview", teacherId, selectedMonth],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("calculate-payroll", {
        body: { month: selectedMonth, teacherId },
      });
      if (error) throw error;
      return data?.payrollData?.[0];
    },
  });

  // Generate month options
  const monthOptions = [];
  // The school's months (Hanoi), not UTC's, and no day-31 overflow (checkpoint 7 review).
  for (let i = -3; i <= 3; i++) monthOptions.push(nowBangkok().startOf("month").add(i, "month").format("YYYY-MM"));

  const monthName = new Date(selectedMonth + "-01").toLocaleDateString("en-US", { year: "numeric", month: "long" });

  // Ruling 7 (Aurelia ADM r2): a field the response lacks reads "Figure
  // unavailable", as on the teacher's own page. Presentation only: the same
  // two divisions as before, made only when both of their figures arrived.
  const projected = figure(payrollData?.sessionsCountProjected);
  const actual = figure(payrollData?.sessionsCountActual);
  const hoursProjected = figure(payrollData?.totalHoursProjected);
  const hoursActual = figure(payrollData?.totalHoursActual);
  const completion =
    projected !== null && actual !== null ? (projected ? ((actual / projected) * 100).toFixed(1) + "%" : "0%") : UNAVAILABLE;
  const averageMinutes =
    actual !== null && hoursActual !== null
      ? actual
        ? ((hoursActual / actual) * 60).toFixed(0) + " min"
        : "0 min"
      : UNAVAILABLE;

  return (
    <div className="space-y-8">
      {/* Round 3 (review finding 19): the month is said once, beside its picker, not on every figure. */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-hec-small text-hec-ink-soft">
          Figures for <span className="font-medium text-hec-ink">{monthName}</span>, from the payroll calculation.
        </p>
        <Select value={selectedMonth} onValueChange={onMonthChange}>
          <SelectTrigger className="w-full sm:w-48" aria-label="Month">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {monthOptions.map((month) => (
              <SelectItem key={month} value={month}>
                {new Date(month + "-01").toLocaleDateString("en-US", { year: "numeric", month: "long" })}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <SkeletonRows rows={4} label="Loading the month's figures" />
      ) : isError ? (
        <ErrorState
          title="The month's figures could not be loaded"
          body="They come from the payroll calculation. Nothing was changed."
          onRetry={() => void refetch()}
          retrying={isFetching}
        />
      ) : (
        <>
          {/* The six figures in one row of facts (the two summary figures used to be a second section). */}
          <StatRow columns={3} phoneColumns={2}>
            <Stat label="Scheduled sessions" value={projected ?? unavailableTile} hint="Total sessions planned" />
            <Stat label="Held sessions" value={actual ?? unavailableTile} hint="Sessions completed" />
            <Stat
              label="Completion rate"
              value={completion === UNAVAILABLE ? unavailableTile : completion}
              hint="Held of scheduled"
            />
            <Stat
              label="Scheduled hours"
              value={hoursProjected !== null ? hoursProjected.toFixed(1) : unavailableTile}
              hint="Total hours planned"
            />
            <Stat
              label="Held hours"
              value={hoursActual !== null ? hoursActual.toFixed(1) : unavailableTile}
              hint="Hours completed"
            />
            <Stat
              label="Average session"
              value={averageMinutes === UNAVAILABLE ? unavailableTile : averageMinutes}
              hint="Held hours per held session"
            />
          </StatRow>
        </>
      )}
    </div>
  );
}

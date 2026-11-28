import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ErrorState, Section, SkeletonRows, Stat, StatRow } from "@/components/aurelia";
import { Fact, FactList } from "@/components/admin/profile/profileKit";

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
  for (let i = -3; i <= 3; i++) {
    const d = new Date();
    d.setMonth(d.getMonth() + i);
    monthOptions.push(d.toISOString().slice(0, 7));
  }

  const monthName = new Date(selectedMonth + "-01").toLocaleDateString("en-US", { year: "numeric", month: "long" });

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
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
          <StatRow columns={4} phoneColumns={2}>
            <Stat
              label="Scheduled sessions"
              value={payrollData?.sessionsCountProjected || 0}
              period={monthName}
              hint="Total sessions planned"
            />
            <Stat
              label="Held sessions"
              value={payrollData?.sessionsCountActual || 0}
              period={monthName}
              hint="Sessions completed"
            />
            <Stat
              label="Scheduled hours"
              value={payrollData?.totalHoursProjected?.toFixed(1) || 0}
              period={monthName}
              hint="Total hours planned"
            />
            <Stat
              label="Held hours"
              value={payrollData?.totalHoursActual?.toFixed(1) || 0}
              period={monthName}
              hint="Hours completed"
            />
          </StatRow>

          <Section title="Monthly summary" description={monthName} size="md">
            <FactList>
              <Fact label="Completion rate" numeric>
                {payrollData?.sessionsCountProjected
                  ? ((payrollData.sessionsCountActual / payrollData.sessionsCountProjected) * 100).toFixed(1)
                  : 0}
                %
              </Fact>
              <Fact label="Average session duration" numeric>
                {payrollData?.sessionsCountActual
                  ? ((payrollData.totalHoursActual / payrollData.sessionsCountActual) * 60).toFixed(0)
                  : 0}{" "}
                min
              </Fact>
            </FactList>
          </Section>
        </>
      )}
    </div>
  );
}

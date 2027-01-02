import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { motion } from "framer-motion";
import { Book, Pencil, Headphones, MessageSquare, Users, Shield, Trophy, Crown, TrendingUp, TrendingDown, Minus } from "lucide-react";
import { RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, Tooltip } from "recharts";
import { dayjs } from "@/lib/date";
import { ChartFrame, EmptyState, SkeletonRows, chartTheme } from "@/components/aurelia";
import { DataReveal } from "@/components/fx";
import { fetchClassSkillFigures } from "@/lib/classSkillPoints";
import { useAuth } from "@/hooks/useAuth";
import { PageError } from "@/components/student/looking/PageError";

// A skill's mark colour comes from the chart tokens (a category, not good or bad: the icon and the name say which).
const SKILL_COLORS: Record<string, string> = {
  reading: "hsl(var(--hec-chart-1))",
  writing: "hsl(var(--hec-chart-3))",
  listening: "hsl(var(--hec-chart-2))",
  speaking: "hsl(var(--hec-chart-4))",
  teamwork: "hsl(var(--hec-chart-5))",
  focus: "hsl(var(--hec-ink-soft))",
};

interface RadarChartTabProps {
  studentId: string;
  classId: string;
  selectedMonth?: string;
}

const SKILLS = ["reading", "writing", "listening", "speaking", "teamwork", "focus"] as const;
const SKILL_LABELS: Record<string, string> = {
  reading: "Reading",
  writing: "Writing",
  listening: "Listening",
  speaking: "Speaking",
  teamwork: "Teamwork",
  focus: "Focus",
};

const SKILL_ICONS: Record<string, React.ReactNode> = {
  reading: <Book className="h-5 w-5" />,
  writing: <Pencil className="h-5 w-5" />,
  listening: <Headphones className="h-5 w-5" />,
  speaking: <MessageSquare className="h-5 w-5" />,
  teamwork: <Users className="h-5 w-5" />,
  focus: <Shield className="h-5 w-5" />,
};

export function RadarChartTab({ studentId, classId, selectedMonth }: RadarChartTabProps) {
  const { role: viewerRole } = useAuth();
  const viewerIsStaff = viewerRole === "teacher" || viewerRole === "admin";
  // Determine current and previous month boundaries
  const currentMonthStart = selectedMonth 
    ? dayjs(selectedMonth).startOf('month').format('YYYY-MM-DD')
    : dayjs().startOf('month').format('YYYY-MM-DD');
  const currentMonthEnd = selectedMonth
    ? dayjs(selectedMonth).endOf('month').format('YYYY-MM-DD')
    : dayjs().endOf('month').format('YYYY-MM-DD');
  const lastMonthStart = dayjs(currentMonthStart).subtract(1, 'month').startOf('month').format('YYYY-MM-DD');
  const lastMonthEnd = dayjs(currentMonthStart).subtract(1, 'month').endOf('month').format('YYYY-MM-DD');

  // Fetch student's total skill points (no averaging, just sum)
  const { data: studentSkills, isLoading: loadingSkills, isError: skillsFailed, refetch: refetchSkills } = useQuery({
    queryKey: ["student-skills-total", studentId, classId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("skill_assessments")
        .select("skill, score")
        .eq("student_id", studentId)
        .eq("class_id", classId);

      if (error) throw error;
      
      // Calculate total per skill (no cap)
      const skillTotals: Record<string, number> = {};
      SKILLS.forEach(skill => {
        skillTotals[skill] = 0;
      });
      
      data?.forEach((entry) => {
        if (skillTotals[entry.skill] !== undefined) {
          skillTotals[entry.skill] += entry.score;
        }
      });
      
      return skillTotals;
    },
  });

  // Fetch current month's skill scores for trend comparison
  const { data: currentMonthSkills } = useQuery({
    queryKey: ["student-skills-current-month", studentId, classId, currentMonthStart],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("skill_assessments")
        .select("skill, score")
        .eq("student_id", studentId)
        .eq("class_id", classId)
        .gte("date", currentMonthStart)
        .lte("date", currentMonthEnd);

      if (error) throw error;
      
      const skillTotals: Record<string, number> = {};
      SKILLS.forEach(skill => { skillTotals[skill] = 0; });
      data?.forEach((entry) => {
        if (skillTotals[entry.skill] !== undefined) {
          skillTotals[entry.skill] += entry.score;
        }
      });
      return skillTotals;
    },
  });

  // Fetch last month's skill scores for trend comparison
  const { data: lastMonthSkills } = useQuery({
    queryKey: ["student-skills-last-month", studentId, classId, lastMonthStart],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("skill_assessments")
        .select("skill, score")
        .eq("student_id", studentId)
        .eq("class_id", classId)
        .gte("date", lastMonthStart)
        .lte("date", lastMonthEnd);

      if (error) throw error;
      
      const skillTotals: Record<string, number> = {};
      SKILLS.forEach(skill => { skillTotals[skill] = 0; });
      data?.forEach((entry) => {
        if (skillTotals[entry.skill] !== undefined) {
          skillTotals[entry.skill] += entry.score;
        }
      });
      return skillTotals;
    },
  });

  // Calculate trend for each skill
  const getSkillTrend = (skill: string): 'up' | 'down' | 'stable' => {
    const current = currentMonthSkills?.[skill] ?? 0;
    const last = lastMonthSkills?.[skill] ?? 0;
    
    // If no data last month and have data this month = improving
    if (last === 0 && current > 0) return 'up';
    // If no data either month = stable
    if (last === 0 && current === 0) return 'stable';
    
    const diff = current - last;
    const percentChange = (diff / last) * 100;
    
    // Consider >10% change as significant
    if (percentChange > 10) return 'up';
    if (percentChange < -10) return 'down';
    return 'stable';
  };

  // Fetch class highest for each skill (compare vs the best, not average)
  const { data: classHighest } = useQuery({
    queryKey: ["class-skill-highest", classId, viewerIsStaff],
    queryFn: async () => {
      // A summary per skill, not rows and not classmates' totals: those are
      // private to each child's family (src/lib/classSkillPoints.ts).
      const figures = await fetchClassSkillFigures(classId, { staff: viewerIsStaff });

      const maxPerSkill: Record<string, number> = {};
      const sumPerSkill: Record<string, number> = {};
      SKILLS.forEach(skill => {
        maxPerSkill[skill] = figures.bySkill[skill]?.best ?? 0;
        sumPerSkill[skill] = figures.bySkill[skill]?.total ?? 0;
      });

      return { maxPerSkill, sumPerSkill, studentCount: figures.classStudents };
    },
  });

  // Class average: each skill's sum over every child with any assessment.
  const classAverage = classHighest
    ? (() => {
        const studentCount = classHighest.studentCount || 1;
        const avgPerSkill: Record<string, number> = {};
        SKILLS.forEach(skill => {
          avgPerSkill[skill] = Math.round(classHighest.sumPerSkill[skill] / studentCount);
        });
        return avgPerSkill;
      })()
    : null;

  const hasData = studentSkills && Object.values(studentSkills).some(v => v > 0);

  // Calculate total points
  const studentTotal = studentSkills ? Object.values(studentSkills).reduce((a, b) => a + b, 0) : 0;
  const classHighestTotal = classHighest?.maxPerSkill ? Object.values(classHighest.maxPerSkill).reduce((a, b) => a + b, 0) : 0;
  // A family is given no class figure for a skill that fewer than three other
  // children were assessed in (get_class_skill_summary). Then there is no
  // "best" to compare with: say so rather than show the child as the leader.
  const classFigureFor = (skill: string) => (classHighest?.maxPerSkill?.[skill] ?? 0) > 0;
  const classFiguresComplete = SKILLS.every(skill => (studentSkills?.[skill] ?? 0) === 0 || classFigureFor(skill));

  // Find skills where student is the leader
  const leaderSkills = SKILLS.filter(skill => {
    const score = studentSkills?.[skill] ?? 0;
    const highest = classHighest?.maxPerSkill?.[skill] ?? 0;
    return highest > 0 && score >= highest && score > 0;
  });

  const hasLeaderSkills = leaderSkills.length > 0;
  const t = chartTheme();

  // Prepare chart data for the radar (values exactly as computed above)
  const chartData = SKILLS.map(skill => ({
    skill: SKILL_LABELS[skill],
    student: studentSkills?.[skill] ?? 0,
    classAvg: classAverage?.[skill] ?? 0,
    classBest: classHighest?.maxPerSkill?.[skill] ?? 0,
  }));

  const summary =
    `Your skill totals: ${SKILLS.map((skill) => `${SKILL_LABELS[skill]} ${studentSkills?.[skill] ?? 0}`).join(", ")}.` +
    (classFiguresComplete ? ` The class best total is ${classHighestTotal}.` : "") +
    (hasLeaderSkills ? ` You lead the class in ${leaderSkills.length} ${leaderSkills.length > 1 ? "skills" : "skill"}.` : "");

  if (loadingSkills) return <SkeletonRows rows={4} figure={false} label="Loading the skills" />;
  if (skillsFailed) {
    return (
      <PageError
        title="The skills could not be loaded."
        body="Nothing was changed. Check the connection and try again."
        onRetry={() => { void refetchSkills(); }}
      />
    );
  }

  return (
    <div className="space-y-8">
      {hasData ? (
        <>
          {/* Radar chart: the series are the chart tokens; the table below says every figure in words */}
          <DataReveal id={`radar-${studentId}-${classId}`}>
            <ChartFrame
              title="Skill comparison"
              unit="points"
              period="All lessons so far"
              summary={summary}
              height={288}
              legend={[
                { label: "Your score", series: 1 },
                { label: "Class best", series: 2 },
                { label: "Class average", series: 5, dashed: true },
              ]}
            >
              <RadarChart data={chartData} cx="50%" cy="50%" outerRadius="75%">
                <PolarGrid stroke={t.grid} gridType="polygon" />
                <PolarAngleAxis dataKey="skill" tick={{ fill: t.ink, fontSize: 13, fontWeight: 600 }} />
                <PolarRadiusAxis angle={30} domain={[0, "auto"]} tick={{ fontSize: 13, fill: t.axis }} tickCount={4} axisLine={false} />
                <Radar name="Class Best" dataKey="classBest" stroke={t.series[1]} fill={t.series[1]} fillOpacity={0.1} strokeWidth={2} {...t.animationProps} />
                <Radar name="Class Avg" dataKey="classAvg" stroke={t.series[4]} fill={t.series[4]} fillOpacity={0.08} strokeWidth={2} strokeDasharray="6 3" {...t.animationProps} />
                <Radar name="Your Score" dataKey="student" stroke={t.series[0]} fill={t.series[0]} fillOpacity={0.3} strokeWidth={2.5} {...t.animationProps} />
                <Tooltip {...t.tooltipProps} />
              </RadarChart>
            </ChartFrame>
          </DataReveal>

          {hasLeaderSkills && (
            <p className="flex items-center gap-2 text-hec-small font-semibold text-hec-ink">
              <Crown className="h-4 w-4 text-hec-brass" aria-hidden="true" />
              Leading in {leaderSkills.length} skill{leaderSkills.length > 1 ? "s" : ""}
            </p>
          )}

          {/* Skills Breakdown header */}
          <div className="flex items-center justify-between border-t border-hec-line pt-6">
            <h3 className="flex items-center gap-2 font-display text-hec-h2 font-medium text-hec-ink">
              <Trophy className="h-5 w-5 text-hec-brass" aria-hidden="true" />Skills Breakdown
            </h3>
            <div className="text-hec-caption tabular-nums text-hec-ink-soft">
              Total: <span className="font-semibold text-hec-ink">{studentTotal}</span>
              {classFiguresComplete && (
                <>
                  <span className="mx-1">/</span>
                  <span className="text-hec-ink">{classHighestTotal}</span>
                </>
              )}
            </div>
          </div>

          {/* Skill rows */}
          <ul className="divide-y divide-hec-line">
            {SKILLS.map((skill) => {
              const score = studentSkills?.[skill] ?? 0;
              const highest = classHighest?.maxPerSkill?.[skill] ?? 1;
              const avg = classAverage?.[skill] ?? 0;
              const hasClassFigure = classFigureFor(skill);
              const percentage = highest > 0 ? Math.round((score / highest) * 100) : score > 0 ? 100 : 0;
              const isLeader = hasClassFigure && score >= highest && score > 0;
              const aboveAvg = score > avg;
              const trend = getSkillTrend(skill);

              return (
                <li key={skill} className="py-4">
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-hec-md bg-hec-sunken"
                      style={{ color: SKILL_COLORS[skill] }}
                    >
                      {SKILL_ICONS[skill]}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-hec-ink">{SKILL_LABELS[skill]}</span>
                          {isLeader && (
                            <span className="inline-flex items-center gap-1 text-hec-caption font-medium text-hec-brass">
                              <Crown className="h-4 w-4" aria-hidden="true" />Class leader
                            </span>
                          )}
                          {/* Trend: icon and word; a lower month is a plain fact in ink, never red */}
                          <span className="inline-flex items-center gap-1 text-hec-caption text-hec-ink-soft">
                            {trend === "up" ? <TrendingUp className="h-3 w-3 text-hec-leaf" aria-hidden="true" />
                              : trend === "down" ? <TrendingDown className="h-3 w-3" aria-hidden="true" />
                              : <Minus className="h-3 w-3" aria-hidden="true" />}
                            {trend === "up" ? "Up on last month" : trend === "down" ? "Down on last month" : "Same as last month"}
                          </span>
                        </div>
                        <div className="flex items-baseline gap-2 tabular-nums">
                          <span className="text-hec-h3 font-semibold text-hec-ink">{score}</span>
                          <span className="text-hec-caption text-hec-ink-soft">/ {hasClassFigure ? highest : "–"}</span>
                        </div>
                      </div>

                      {/* Bar with the class average marker */}
                      <div className="relative h-2 overflow-hidden rounded-full bg-hec-sunken">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.min(percentage, 100)}%` }}
                          transition={{ duration: 0.56, ease: "easeOut" }}
                          className="absolute inset-y-0 left-0 rounded-full"
                          style={{ background: SKILL_COLORS[skill] }}
                        />
                        {highest > 0 && avg > 0 && (
                          <div
                            className="absolute bottom-0 top-0 w-0.5 bg-hec-ink-soft"
                            style={{ left: `${Math.min((avg / highest) * 100, 100)}%` }}
                            title={`Class avg: ${avg}`}
                          />
                        )}
                      </div>

                      <div className="mt-1 flex justify-between text-hec-caption tabular-nums">
                        <span className={percentage >= 80 ? "font-medium text-hec-leaf" : "font-medium text-hec-ink-soft"}>
                          {percentage}% of best
                        </span>
                        <span className="text-hec-ink-soft">
                          Avg: {avg} {aboveAvg && score > 0 && <span className="text-hec-leaf">(you are above)</span>}
                        </span>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Key to the marks */}
          <ul className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-hec-small text-hec-ink">
            <li className="flex items-center gap-1.5"><Crown className="h-4 w-4 text-hec-brass" aria-hidden="true" />Class leader</li>
            <li className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-hec-ink-soft" aria-hidden="true" />Class average</li>
            <li className="flex items-center gap-1.5"><TrendingUp className="h-4 w-4 text-hec-leaf" aria-hidden="true" />Up on last month</li>
            <li className="flex items-center gap-1.5"><TrendingDown className="h-4 w-4 text-hec-ink-soft" aria-hidden="true" />Down on last month</li>
          </ul>
        </>
      ) : (
        <EmptyState kind="none" compact title="No skill data yet" body="Assessments will appear here as your teacher adds them." />
      )}
    </div>
  );
}

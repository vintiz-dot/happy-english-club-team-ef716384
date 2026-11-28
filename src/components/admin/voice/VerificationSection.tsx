/**
 * Region 2 of Admin > Voices: what teachers have confirmed (Aurelia VOICE, 29 Nov 2026).
 * Source: the overview's groups, by_week and by_class (20261126090000), counted by the database from
 * lesson_monitor_voice_groups. Counts only. The database stores whether a group carried a suggested child; it does
 * not store which groups were blind on purpose, so "no suggestion" holds both.
 */
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import {
  ChartFrame,
  EmptyState,
  RowItem,
  RowList,
  Section,
  Stat,
  StatRow,
  Table,
  Tbody,
  Td,
  TdNum,
  Th,
  Thead,
  Tr,
  chartTheme,
} from "@/components/aurelia";
import { DataReveal } from "@/components/fx";
import { dayjs } from "@/lib/date";
import { verificationView, type Overview, type VerificationView } from "@/lib/voiceAdmin";
import { Note, count, day, gateFigure, gateSample } from "./voiceKit";

function WeekChart({ v }: { v: VerificationView }) {
  const t = chartTheme();
  const rows = v.weeks.map((w) => ({ week: dayjs(w.week).format("D MMM"), groups: w.groups, answered: w.answered }));
  const made = v.weeks.reduce((s, w) => s + w.groups, 0);
  const answered = v.weeks.reduce((s, w) => s + w.answered, 0);
  // The latest week that had any group (empty weeks are drawn as zero so the axis is time, R1 finding 18).
  const withGroups = v.weeks.filter((w) => w.groups > 0);
  const last = withGroups.length ? withGroups[withGroups.length - 1] : null;
  const summary =
    v.weeksWithGroups === 0
      ? "No voice groups from lessons in the last 12 weeks."
      : `Over the last ${v.weeks.length} weeks, ${v.weeksWithGroups} had voice groups: ${made} voice groups were made and ${answered} of them answered by teachers. The latest with any, the week of ${day(last ? last.week : null) ?? "–"}, had ${last ? last.groups : 0} made and ${last ? last.answered : 0} answered.`;
  return (
    <DataReveal id="voice-verification-weeks">
      <ChartFrame
        title="Voice groups, by week of the lesson"
        unit="groups"
        period="Last 12 weeks; a week with no voice groups shows as zero"
        legend={[
          { label: "Made", series: 1 },
          { label: "Answered by a teacher", series: 4 },
        ]}
        summary={summary}
        empty={v.weeksWithGroups === 0}
        emptyTitle="No lessons with voice groups in the last 12 weeks"
      >
        <BarChart data={rows} barGap={4} margin={{ top: 8, right: 0, bottom: 0, left: -16 }}>
          <CartesianGrid {...t.gridProps} />
          <XAxis dataKey="week" {...t.axisProps} />
          <YAxis {...t.axisProps} allowDecimals={false} />
          <Tooltip {...t.tooltipProps} />
          <Bar dataKey="groups" name="Made" fill={t.series[0]} radius={[4, 4, 0, 0]} {...t.animationProps} />
          <Bar dataKey="answered" name="Answered" fill={t.series[3]} radius={[4, 4, 0, 0]} {...t.animationProps} />
        </BarChart>
      </ChartFrame>
    </DataReveal>
  );
}

function shownGuess(answeredChild: number, right: number): string {
  return answeredChild > 0 ? `${count(right)} of ${count(answeredChild)}` : "none answered yet";
}

function ByClass({ o }: { o: Overview }) {
  if (o.by_class.length === 0) return null;
  return (
    <div className="space-y-4">
      <h3 className="font-display text-hec-h2 font-medium text-hec-ink">By class</h3>
      <div className="hidden sm:block">
        <Table caption="Voice groups by class">
          <Thead>
            <tr>
              <Th>Class</Th>
              <Th numeric>Groups</Th>
              <Th numeric>Answered</Th>
              <Th numeric>Shown guess matched the answer</Th>
              <Th>Last lesson</Th>
            </tr>
          </Thead>
          <Tbody>
            {o.by_class.map((c) => (
              <Tr key={c.class_id}>
                <Td className="font-medium">{c.class_name ?? "Class without a name"}</Td>
                <TdNum>{count(c.groups)}</TdNum>
                <TdNum>{count(c.answered)}</TdNum>
                <TdNum>{shownGuess(c.suggested_answered_child, c.suggested_right)}</TdNum>
                <Td>{day(c.last_lesson) ?? "–"}</Td>
              </Tr>
            ))}
          </Tbody>
        </Table>
      </div>
      <RowList className="sm:hidden">
        {o.by_class.map((c) => (
          <RowItem
            key={c.class_id}
            title={c.class_name ?? "Class without a name"}
            description={c.last_lesson ? `Last lesson ${day(c.last_lesson)}` : undefined}
            fields={[
              { label: "Groups", value: count(c.groups), numeric: true },
              { label: "Answered", value: count(c.answered), numeric: true },
              { label: "Shown guess matched", value: shownGuess(c.suggested_answered_child, c.suggested_right) },
            ]}
          />
        ))}
      </RowList>
    </div>
  );
}

export function VerificationSection({ o }: { o: Overview }) {
  // `now` fills the 12 weeks up to this one, empty weeks as zero (the overview counts the last 84 days).
  const v = verificationView(o, new Date());
  return (
    <Section
      title="What teachers have confirmed"
      description="Teachers' answers to voice groups are the ground truth: every model is scored against them, and they are the only thing that teaches the system a child's voice."
    >
      {v.total === 0 ? (
        <EmptyState
          kind="none"
          compact
          title="No voice groups yet"
          body="Voice groups appear here once the lesson monitor has processed a recorded lesson and grouped the children's speech by voice."
        />
      ) : (
        <div className="space-y-10">
          <StatRow columns={4}>
            <Stat
              label="Voice groups made"
              value={count(v.total)}
              hint={`In ${count(o.reports.with_voice_groups)} of ${count(o.reports.total)} lesson monitor reports`}
            />
            <Stat
              label="Answered by teachers"
              value={count(v.answered)}
              hint={`${count(v.child)} one child, ${count(v.several)} several voices, ${count(v.teacher)} the teacher, ${count(v.unknown)} don't know`}
            />
            <Stat label="Waiting for an answer" value={count(v.waiting)} />
            <Stat
              label="Learned from"
              value={count(v.learned)}
              hint={`${count(v.waitingToLearn)} answered and not learned from yet`}
            />
          </StatRow>

          <div className="space-y-4">
            <StatRow columns={3}>
              <Stat label="Shown with a suggested child" value={count(v.withSuggestion)} hint="The teacher saw a guess while answering." />
              <Stat
                label="Shown with no suggestion"
                value={count(v.withoutSuggestion)}
                hint="Blind groups and groups with no guess good enough. The database does not record which is which."
              />
              <Stat
                label="Shown guess matched the answer"
                value={gateFigure(v.shownAgreement)}
                hint={`${gateSample(v.shownAgreement, "answers")}, over groups answered as one child that carried a guess`}
              />
            </StatRow>
            <Note>
              The match rate counts answers given while the guess was on screen, so it can be led by the guess. It is not the reliability
              figure: that one uses blind answers only.
            </Note>
          </div>

          <WeekChart v={v} />
          <ByClass o={o} />
        </div>
      )}
    </Section>
  );
}

import { useMemo } from "react";
import { Bar, CartesianGrid, ComposedChart, Line, Tooltip, XAxis, YAxis } from "recharts";
import { ChartFrame, Stat, StatRow, StatusBadge, chartTheme, type Tone } from "@/components/aurelia";
import { lessonDay } from "@/lib/lessonWorkspace";
import {
  CONFIDENCE_WORDS, DIRECTION_WORDS, compare, one, pct, summarize, talkTime, trendOf, trendSentence,
  type Confidence, type JourneyRow, type Range,
} from "@/lib/speakingJourney";

export const CONFIDENCE_TONE: Record<Confidence, Tone> = { high: "success", medium: "brass", low: "warn", none: "neutral" };

const shortDay = (iso: string) => lessonDay(iso).replace(/\s\d{4}$/, "");

/**
 * One child's speaking journey over a period: the key figures with how sure they are, talk time lesson by lesson with
 * each lesson's coverage, and the lessons as a list. Staff see the voice engine's guess apart; a family never does
 * (their rows do not carry it). Words only from src/lib/speakingJourney.ts.
 */
export function JourneyDetail({
  rows, beforeRows, range, audience, viFirst = false, classNameOf,
}: {
  rows: JourneyRow[];
  beforeRows: JourneyRow[];
  range: Range;
  audience: "staff" | "family";
  viFirst?: boolean;
  classNameOf?: (id: string) => string;
}) {
  const s = useMemo(() => summarize(rows), [rows]);
  const before = useMemo(() => summarize(beforeRows), [beforeRows]);
  const trend = trendOf(s);
  const cmp = compare(s, before);
  const family = audience === "family";
  const conf = CONFIDENCE_WORDS[s.confidence];
  const t = chartTheme();
  const period = `${lessonDay(range.from)} to ${lessonDay(range.to)}`;
  const data = s.points.map((p) => ({
    day: shortDay(p.date),
    named: Math.round(p.named),
    tapped: Math.round(p.tapped),
    seat: family ? 0 : Math.round(p.seat),
    coverage: p.coverage === null ? null : Math.round(p.coverage * 100),
  }));
  const maxS = Math.max(60, ...data.map((d) => d.named + d.tapped + d.seat));
  const summary = s.points.length
    ? `${s.lessonsObserved} recorded lessons, ${talkTime(s.seconds)} of speaking tied to the child in all, ${talkTime(s.secondsPerLesson)} a lesson on average. ${trendSentence(trend)} Coverage ${pct(s.coverage.share)}.`
    : "No recorded lesson in this period.";

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={CONFIDENCE_TONE[s.confidence]}>
          {family ? (viFirst ? `${conf.vi} · ${conf.label}` : `${conf.label} · ${conf.vi}`) : conf.label}
        </StatusBadge>
        <span className="text-hec-small text-hec-ink-soft">
          {pct(s.coverage.share)} of the children's speech in these lessons was tied to a child. {conf.meaning}
        </span>
      </div>

      <StatRow columns={4}>
        <Stat label={family ? (viFirst ? "Thời gian nói · Speaking time" : "Speaking time · Thời gian nói") : "Talk time a lesson"} value={talkTime(s.secondsPerLesson)}
          period={`${s.lessonsObserved} recorded lesson${s.lessonsObserved === 1 ? "" : "s"}`}
          comparison={cmp ? `${DIRECTION_WORDS[cmp.direction].label}: ${talkTime(cmp.before)} a lesson the period before` : undefined}
          direction={cmp ? (cmp.direction === "steady" ? "same" : cmp.direction) : undefined}
          hint={`${talkTime(s.seconds)} in all`} />
        <Stat label={family ? (viFirst ? "Lượt nói mỗi buổi · Turns a lesson" : "Turns a lesson · Lượt nói mỗi buổi") : "Turns a lesson"} value={one(s.turnsPerLesson)}
          hint={`${s.turns} turns in all, longest ${talkTime(s.longestTurn)}`} />
        <Stat label={family ? (viFirst ? "Số từ mỗi lượt · Words per turn" : "Words per turn · Số từ mỗi lượt") : "Words per turn"} value={one(s.wordsPerTurn)}
          hint={s.wordsPerTurn === null ? "Shown from 10 turns" : `${s.words} words; about ${one(s.distinctPerLesson)} different words a lesson`} />
        <Stat label={family ? (viFirst ? "Câu hỏi · Questions asked" : "Questions asked · Câu hỏi") : "Questions asked"} value={String(s.questions)}
          hint={s.englishShare === null ? "No turns yet" : `${pct(s.englishShare)} of turns in English (other languages undercounted)`} />
      </StatRow>

      <p className="text-hec-body text-hec-ink">
        {trend ? (
          <>
            <strong>
              {family && viFirst
                ? `${DIRECTION_WORDS[trend.direction].vi} · ${DIRECTION_WORDS[trend.direction].label}`
                : `${DIRECTION_WORDS[trend.direction].label}${family ? ` · ${DIRECTION_WORDS[trend.direction].vi}` : ""}`}
              .
            </strong>{" "}
          </>
        ) : null}
        {trendSentence(trend)}
      </p>

      <ChartFrame title={family ? (viFirst ? "Từng buổi học · Speaking, lesson by lesson" : "Speaking, lesson by lesson · Từng buổi học") : "Talk time, lesson by lesson"}
        unit="seconds" period={period} summary={summary} empty={s.points.length === 0}
        emptyTitle={family ? "No recorded lessons in this period" : "No recorded lesson in this period"}
        legend={[
          { label: "Named by the teacher", series: 1 },
          { label: "Tapped during the lesson", series: 2 },
          ...(!family ? [{ label: "Seated alone at a mic (unverified)", series: 3 as const }] : []),
          { label: "Lesson coverage (%)", series: 5, dashed: true },
        ]}>
        <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
          <CartesianGrid {...t.gridProps} />
          <XAxis dataKey="day" {...t.axisProps} />
          <YAxis yAxisId="s" {...t.axisProps} domain={[0, Math.ceil(maxS / 30) * 30]} allowDecimals={false} />
          <YAxis yAxisId="c" orientation="right" {...t.axisProps} domain={[0, 100]} tickFormatter={(v: number) => `${v}%`} />
          <Tooltip {...t.tooltipProps} />
          <Bar yAxisId="s" stackId="a" dataKey="named" name="Named (s)" fill={t.series[0]} {...t.animationProps} />
          <Bar yAxisId="s" stackId="a" dataKey="tapped" name="Tapped (s)" fill={t.series[1]} radius={family ? [4, 4, 0, 0] : undefined} {...t.animationProps} />
          {!family ? <Bar yAxisId="s" stackId="a" dataKey="seat" name="Mic seat, unverified (s)" fill={t.series[2]} radius={[4, 4, 0, 0]} {...t.animationProps} /> : null}
          <Line yAxisId="c" dataKey="coverage" name="Coverage (%)" stroke={t.series[4]} strokeDasharray="4 4" dot={false} connectNulls {...t.animationProps} />
        </ComposedChart>
      </ChartFrame>

      {s.points.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-hec-small">
            <caption className="sr-only">Each recorded lesson in the period</caption>
            <thead className="text-hec-ink-soft">
              <tr className="border-b border-hec-line">
                <th scope="col" className="py-2 pr-3 font-medium">Lesson</th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">Talk time</th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">Turns</th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">Words</th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">Questions</th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">Coverage</th>
                {!family ? <th scope="col" className="py-2 text-right font-medium">Engine's guess</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-hec-line text-hec-ink">
              {[...s.points].reverse().map((p) => (
                <tr key={p.reportId}>
                  <td className="py-2 pr-3">
                    {lessonDay(p.date)}{classNameOf ? <span className="text-hec-ink-soft"> · {classNameOf(p.classId)}</span> : null}
                    {!p.attended && p.seconds === 0 ? <span className="text-hec-ink-soft"> · not marked present</span> : null}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">{talkTime(p.seconds)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{p.turns}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{p.words}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{p.questions}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{pct(p.coverage)}</td>
                  {!family ? <td className="py-2 text-right tabular-nums text-hec-ink-soft">{p.likely ? `${talkTime(p.likely)}?` : "-"}</td> : null}
                </tr>
              ))}
            </tbody>
          </table>
          {!family ? (
            <p className="mt-2 text-hec-small text-hec-ink-soft">
              "Engine's guess" is the voice engine's own naming, not checked by a person. It is never added to the figures above.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

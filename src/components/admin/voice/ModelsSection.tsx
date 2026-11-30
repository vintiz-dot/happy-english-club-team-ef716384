/**
 * Region 4 of Admin > Voices: the models the lesson monitor really reports on (Aurelia VOICE, 29 Nov 2026).
 * Source: the snapshot's accuracy part (voice_admin.py accuracy: per model, the groups teachers answered as one
 * child, at that model's threshold, with a threshold sweep and, for the shown model, shown-versus-blind) and its
 * settings part. Every rate carries its sample; under 30 answers a model gets no rate. No model is called
 * accurate: the table says what was measured and on how many answers. Only models in the data appear.
 */
import { CartesianGrid, Line, LineChart, ReferenceLine, Tooltip, XAxis, YAxis } from "recharts";
import {
  ChartFrame,
  EmptyState,
  NAME,
  RowItem,
  RowList,
  Section,
  StatusBadge,
  Table,
  Tbody,
  Td,
  TdNum,
  Th,
  Thead,
  Tr,
  chartTheme,
  type ChartSeries,
} from "@/components/aurelia";
import { cn } from "@/lib/utils";
import {
  VOICE_RULES,
  modelComparison,
  readyToChoose,
  reliabilityView,
  shownVsBlindView,
  sweepChart,
  type ModelComparisonRow,
  type Overview,
  type SectionDiagnostic,
  type Verdict,
} from "@/lib/voiceAdmin";
import { ANCHOR_CLASS, Definition, Note, SectionFacts, anchorOf, count, gateSample, gateText, when } from "./voiceKit";

const VERDICT: Record<Verdict, { label: string; tone: "neutral" | "success" | "danger" }> = {
  usable: { label: "Usable", tone: "success" },
  "too-many-wrong": { label: "Names the wrong child too often", tone: "danger" },
  "too-few": { label: "Too few answers to judge", tone: "neutral" },
  "no-answers": { label: "No answers yet", tone: "neutral" },
};

function ModelName({ m }: { m: ModelComparisonRow }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className={cn(NAME, "font-medium")}>{m.model}</span>
      {m.shown ? <StatusBadge tone="neutral">Shown to teachers</StatusBadge> : null}
    </span>
  );
}

function SweepCurve({ o }: { o: Overview }) {
  const s = sweepChart(o);
  const t = chartTheme();
  const most = modelComparison(o).reduce((m, r) => Math.max(m, r.n), 0);
  const values = s.points.flatMap((p) => s.models.map((m) => p[m])).filter((v): v is number => typeof v === "number");
  const top = values.reduce((m, v) => Math.max(m, v), 0);
  const yMax = Math.max(VOICE_RULES.wrongPctLimit * 2, Math.ceil(top * 1.1));
  const describe = (model: string): string => {
    const pts = s.points.filter((p) => typeof p[model] === "number");
    if (pts.length === 0) return `${model}: fewer than 5 groups named at every threshold`;
    const a = pts[0], b = pts[pts.length - 1];
    return `${model}: ${(a[model] as number).toFixed(1)}% at threshold ${a.threshold.toFixed(2)}, ${(b[model] as number).toFixed(1)}% at ${b.threshold.toFixed(2)}`;
  };
  // Enough answers but no sweep published is its own case (R1 finding 9): never "no model has 30 answers yet"
  // beside a table showing 48.
  const enoughButNoSweep = s.models.length === 0 && most >= VOICE_RULES.fewAnswers;
  const noSweepLine = "The lesson monitor published no threshold sweep for these models, so no curve is drawn.";
  const summary =
    s.models.length === 0
      ? enoughButNoSweep
        ? noSweepLine
        : `No model has ${VOICE_RULES.fewAnswers} answers yet (the most is ${most} of ${VOICE_RULES.fewAnswers}), so no curve is drawn.`
      : `Wrong among named at each threshold, against the ${VOICE_RULES.wrongPctLimit}% bar. ${s.models.map(describe).join("; ")}.`;
  return (
    // Visible as soon as its data is ready (owner, 30 Nov 2026: no section looks empty while its data is ready);
    // the lines still draw in place through the kit's own transition (chartTheme().animationProps).
    <div>
      <ChartFrame
        title="Wrong among named, by threshold"
        unit="% of groups named"
        period="All answers so far, shown and blind"
        legend={[
          ...s.models.map((m, i) => ({ label: m, series: (i + 1) as ChartSeries })),
          { label: `The ${VOICE_RULES.wrongPctLimit}% bar`, series: 5 as ChartSeries, dashed: true },
        ]}
        summary={summary}
        empty={s.models.length === 0}
        emptyTitle={enoughButNoSweep
          ? "No threshold sweep was published for these models"
          : `Not enough answers yet to draw a curve (${most} of ${VOICE_RULES.fewAnswers})`}
      >
        <LineChart data={s.points} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
          <CartesianGrid {...t.gridProps} />
          <XAxis dataKey="threshold" type="number" domain={["dataMin", "dataMax"]} {...t.axisProps} tickFormatter={(v: number) => v.toFixed(2)} />
          <YAxis {...t.axisProps} domain={[0, yMax]} tickFormatter={(v: number) => `${v}%`} allowDecimals={false} />
          <Tooltip
            {...t.tooltipProps}
            labelFormatter={(v: number) => `Threshold ${Number(v).toFixed(2)}`}
            formatter={(v: number | null) => (v === null || v === undefined ? "fewer than 5 named" : `${Number(v).toFixed(1)}%`)}
          />
          <ReferenceLine
            y={VOICE_RULES.wrongPctLimit}
            stroke={t.series[4]}
            strokeDasharray="4 4"
            label={{ value: `${VOICE_RULES.wrongPctLimit}% bar`, position: "insideTopRight", fill: t.inkSoft, fontSize: 13 }}
          />
          {s.models.map((m, i) => (
            <Line
              key={m}
              type="linear"
              dataKey={m}
              name={m}
              stroke={t.series[i]}
              strokeWidth={2}
              dot={{ r: 3 }}
              connectNulls={false}
              {...t.animationProps}
            />
          ))}
        </LineChart>
      </ChartFrame>
      {s.omitted.length > 0 ? (
        <Note className="mt-2">Not drawn (five lines at most): {s.omitted.join(", ")}. Their figures are in the table above.</Note>
      ) : null}
      {s.models.length > 0 ? (
        <Note className="mt-2">A point is left out where fewer than 5 groups would be named at that threshold.</Note>
      ) : null}
    </div>
  );
}

/**
 * The sample under "wrong, of those named": groups named, or what is still needed - answers while the model has
 * fewer than 30, then groups named while it would name fewer than 30 (the rate's own denominator, finding 17).
 */
function namedSample(m: ModelComparisonRow): string {
  if (m.wrongAmongNamed.kind === "too-few") return gateSample(m.wrongAmongNamed, m.n < VOICE_RULES.fewAnswers ? "answers" : "groups named");
  return gateSample(m.wrongAmongNamed, "named");
}

/** The existing hint: the lowest swept threshold at which wrong stays within the bar (modelRows' saferThreshold). */
function saferLine(m: ModelComparisonRow): string | null {
  if (m.verdict !== "too-many-wrong" || m.saferThreshold === null) return null;
  return `Wrong stays within 1 in 50 of those named from threshold ${m.saferThreshold.toFixed(2)} (at least 5 named).`;
}

function ModelTable({ rows }: { rows: ModelComparisonRow[] }) {
  return (
    <>
      <div className="hidden sm:block">
        <Table caption="Each model scored against teachers' answers">
          <Thead>
            <tr>
              <Th>Model</Th>
              <Th numeric>Answers</Th>
              <Th numeric>Would name</Th>
              <Th numeric>Wrong, of those named</Th>
              <Th numeric>Threshold</Th>
              <Th>Verdict</Th>
            </tr>
          </Thead>
          <Tbody>
            {rows.map((m) => (
              <Tr key={m.model}>
                <Td>
                  <ModelName m={m} />
                </Td>
                <TdNum>{count(m.n)}</TdNum>
                {/* Td, not TdNum: a shortfall is words and must wrap rather than be clipped */}
                <Td className="text-right tabular-nums">
                  <span className="block">{gateText(m.coverage)}</span>
                  <span className="block text-hec-caption text-hec-ink-faint">{gateSample(m.coverage, "answers")}</span>
                </Td>
                <Td className="text-right tabular-nums">
                  <span className="block">{gateText(m.wrongAmongNamed)}</span>
                  <span className="block text-hec-caption text-hec-ink-faint">{namedSample(m)}</span>
                </Td>
                <TdNum>{m.threshold.toFixed(3)}</TdNum>
                <Td>
                  <StatusBadge tone={VERDICT[m.verdict].tone}>{VERDICT[m.verdict].label}</StatusBadge>
                  {saferLine(m) ? <span className="mt-1 block text-hec-caption text-hec-ink-soft">{saferLine(m)}</span> : null}
                </Td>
              </Tr>
            ))}
          </Tbody>
        </Table>
      </div>
      <RowList className="sm:hidden">
        {rows.map((m) => (
          <RowItem
            key={m.model}
            title={<ModelName m={m} />}
            description={<StatusBadge tone={VERDICT[m.verdict].tone}>{VERDICT[m.verdict].label}</StatusBadge>}
            fields={[
              { label: "Answers", value: count(m.n), numeric: true },
              { label: "Threshold", value: m.threshold.toFixed(3), numeric: true },
              { label: "Would name", value: `${gateText(m.coverage)} (${gateSample(m.coverage, "answers")})` },
              { label: "Wrong, of those named", value: `${gateText(m.wrongAmongNamed)} (${namedSample(m)})` },
            ]}
            actions={saferLine(m) ? <span className="text-hec-caption text-hec-ink-soft">{saferLine(m)}</span> : undefined}
          />
        ))}
      </RowList>
    </>
  );
}

function ShownVsBlind({ o }: { o: Overview }) {
  const v = shownVsBlindView(o);
  if (!v) return null;
  return (
    <div className="space-y-3">
      <h3 className="font-display text-hec-h2 font-medium text-hec-ink">Shown guesses against blind ones ({v.model})</h3>
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        <Definition term="Guess shown to the teacher">
          The model's best guess matched the teacher's answer: {gateText(v.shown)} ({gateSample(v.shown, "groups")}).
        </Definition>
        <Definition term="Blind: no guess shown">
          The model's best guess matched the teacher's answer: {gateText(v.blind)} ({gateSample(v.blind, "groups")}).
        </Definition>
      </dl>
      <Note>
        If teachers agree more often when they see the guess, the shown figure is being led by it. Both count the model's best guess whatever
        its score, so neither is the wrong-among-named rate.
      </Note>
    </div>
  );
}

function Settings({ o }: { o: Overview }) {
  const s = o.snapshot?.stats.settings;
  if (!s) return null;
  const thresholds = s.thresholds ? Object.entries(s.thresholds) : [];
  return (
    <div className="space-y-3">
      <h3 className="font-display text-hec-h2 font-medium text-hec-ink">Settings the lesson monitor reported</h3>
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        <Definition term="Model shown to teachers">{s.shown_model ?? "Not reported"}</Definition>
        <Definition term="Models scored">{s.models && s.models.length ? s.models.join(", ") : "Not reported"}</Definition>
        <Definition term="Thresholds">
          {thresholds.length ? thresholds.map(([m, v]) => `${m} ${Number(v).toFixed(3)}`).join(", ") : "Not reported"}
        </Definition>
        <Definition term="Margin over the second guess">{s.margin === undefined || s.margin === null ? "Not reported" : String(s.margin)}</Definition>
        <Definition term="Shortest group scored">{s.group_min_s === undefined || s.group_min_s === null ? "Not reported" : `${s.group_min_s} s`}</Definition>
        <Definition term="Voice needed to enrol">{s.enrol_min_s === undefined || s.enrol_min_s === null ? "Not reported" : `${s.enrol_min_s} s`}</Definition>
      </dl>
      <Note>
        These are read only. Changing the shown model or a threshold is one line in <code>scripts/lesson-monitor/voice.py</code> on the lesson
        monitor's computer (<code>shown_model</code>, <code>thresholds</code>).
      </Note>
    </div>
  );
}

export function ModelsSection({ o, diag }: { o: Overview; diag?: SectionDiagnostic }) {
  const rows = modelComparison(o);
  const choose = readyToChoose(o);
  const rel = reliabilityView(o);
  const published = when(o.snapshot?.published_at);

  return (
    <Section
      id={anchorOf("models")}
      tabIndex={-1}
      className={ANCHOR_CLASS}
      title="Models"
      description="Each model the lesson monitor scores, against the teachers' answers to voice groups answered as one child, at that model's own threshold. All answers, shown and blind together."
    >
      <SectionFacts d={diag} />
      {!o.snapshot ? (
        // The facts above already say "Not reported"; this says why, once.
        <EmptyState kind="none" compact title="No figures published yet" body="The lesson monitor has not published any figures yet, so no model has been scored here." />
      ) : rows.length === 0 ? (
        <EmptyState
          kind="none"
          compact
          title="No model has been scored yet"
          body="Each teacher's answer to a voice group scores every model. The latest figures hold no scored answer."
        />
      ) : (
        <div className="space-y-10">
          <div className="space-y-4">
            {rows.length === 1 ? (
              <Note>
                One model is reported: {rows[0].model}. A comparison needs figures for more than one model, which this snapshot does not carry.
              </Note>
            ) : null}
            <ModelTable rows={rows} />
            <Note>
              Measured on teachers' answers to voice groups in recorded lessons{published ? `, as published on ${published}` : ""}. No
              synthetic-test figure is published to this page. "Would name" is the share of answered groups the model would have named at its
              threshold; the verdict counts its wrong names against every answered group, more than {VOICE_RULES.wrongPctLimit}% being too
              many. Below {VOICE_RULES.fewAnswers} answers a model has no rate.
            </Note>
            <p className="text-hec-small text-hec-ink">
              {choose.ready
                ? `Enough answers to choose (${count(choose.answers)}). On the figures so far, ${choose.best} is the most often right among the models that are not wrong too often.`
                : `${count(choose.answers)} of about ${VOICE_RULES.judgeAfter} answered groups needed before the models can be compared fairly.`}
            </p>
          </div>

          <SweepCurve o={o} />
          <ShownVsBlind o={o} />

          {rel.engine ? (
            <Note>
              The four-mic engine ({rel.engine}) publishes its precision figures for one model only ({rel.model ?? "not named"}); they are in
              the first part of this page.
              {rel.best && rel.state !== "not-reported" && rel.state !== "too-few-blind"
                ? ` Its own report names ${rel.best} as the model that covers most while within the bar, on blind answers.`
                : ""}
            </Note>
          ) : null}

          <Settings o={o} />
        </div>
      )}
    </Section>
  );
}

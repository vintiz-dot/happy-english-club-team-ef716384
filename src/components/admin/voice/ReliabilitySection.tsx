/**
 * Region 1 of Admin > Voices: is the engine meeting its own bar? (Aurelia VOICE, 29 Nov 2026)
 * Source: the snapshot's health.precision part (20261128190000; voice_admin.py precision_report), read by
 * reliabilityView. The bar is VOICE_RULES.wrongPctLimit (2 % wrong among what is named). The figures are in
 * SECONDS of child speech teachers answered as one child; the number of blind groups is not published, only
 * whether there were 30 or more (basis "blind"). Below that no rate is shown.
 */
import { Bar, BarChart, CartesianGrid, ReferenceLine, Tooltip, XAxis, YAxis } from "recharts";
import { Clock } from "lucide-react";
import {
  ChartFrame,
  EmptyState,
  RowItem,
  RowList,
  Section,
  Stat,
  StatRow,
  StatusBadge,
  Table,
  Tbody,
  Td,
  TdNum,
  Th,
  Thead,
  Tr,
  chartTheme,
} from "@/components/aurelia";
import {
  BUCKET_MIN_NAMED_S, VOICE_RULES, ageWords, modelComparison, reliabilityVerdict, reliabilityView, type Overview, type ReliabilityView, type SectionDiagnostic,
} from "@/lib/voiceAdmin";
import { ANCHOR_CLASS, Note, SectionFacts, anchorOf, day, secs, when } from "./voiceKit";

const pctText = (x: number | null): string => (x === null ? "–" : `${x.toFixed(1)}%`);

/** A band's wrong share, or why there is none: nothing named, or under the engine's 60 s named (R1 finding 17). */
function bandWrong(b: { wrongPct: number | null; namedS: number }): string {
  if (b.wrongPct !== null) return pctText(b.wrongPct);
  return b.namedS > 0 ? `under ${BUCKET_MIN_NAMED_S} s named` : "nothing named";
}

/**
 * The region's verdict. On out-of-date figures it is a past verdict, dated and never green, with the age beside it
 * (C4, R7 Minor 8: the page said green "Meets the bar" on figures 80 hours old).
 */
function Verdict({ r, diag }: { r: ReliabilityView; diag?: SectionDiagnostic }) {
  const stale = diag?.state === "stale";
  const v = reliabilityVerdict(r.state, { stale, on: day(r.publishedAt) });
  const age = v.dated ? ageWords(diag?.ageHours) : null;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <StatusBadge tone={v.tone} icon={v.dated ? Clock : undefined}>{v.text}</StatusBadge>
      {v.dated ? <span className="text-hec-caption text-hec-warn">Out of date{age ? `: published ${age}` : ""}</span> : null}
    </span>
  );
}

function BucketChart({ r }: { r: ReliabilityView }) {
  const t = chartTheme();
  const rows = r.buckets.map((b) => ({ label: b.label, wrong: b.wrongPct }));
  const drawn = r.buckets.filter((b) => b.wrongPct !== null);
  const top = drawn.reduce((m, b) => Math.max(m, b.wrongPct as number), 0);
  const yMax = Math.max(r.limitPct * 2, Math.ceil(top * 1.2));
  const parts = r.buckets.map((b) =>
    b.wrongPct === null
      ? b.namedS > 0
        ? `${b.label}: ${secs(b.namedS)} named, under the ${BUCKET_MIN_NAMED_S} s a share needs`
        : `${b.label}: nothing named of ${secs(b.seconds)}`
      : `${b.label}: ${b.wrongPct.toFixed(1)}% wrong of ${secs(b.namedS)} named`,
  );
  const summary =
    drawn.length === 0
      ? `At threshold ${r.threshold === null ? "–" : r.threshold.toFixed(2)} no length band has ${BUCKET_MIN_NAMED_S} s named yet.`
      : `Wrong among named, by length of speech, against the ${r.limitPct}% bar. ${parts.join("; ")}.`;
  return (
    // Visible as soon as its data is ready (owner, 30 Nov 2026: no section looks empty while its data is ready);
    // the bars still grow in place through the kit's own transition (chartTheme().animationProps).
    <div>
      <ChartFrame
        title="Wrong among named, by length of speech"
        unit="% of named seconds"
        period={`Blind answers so far, at threshold ${r.threshold === null ? "–" : r.threshold.toFixed(2)}`}
        legend={[
          { label: "Wrong among named", series: 1 },
          { label: `The ${r.limitPct}% bar`, series: 4, dashed: true },
        ]}
        summary={summary}
        empty={drawn.length === 0}
        emptyTitle={`No length band has ${BUCKET_MIN_NAMED_S} s named yet`}
      >
        <BarChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
          <CartesianGrid {...t.gridProps} />
          <XAxis dataKey="label" {...t.axisProps} />
          <YAxis {...t.axisProps} domain={[0, yMax]} tickFormatter={(v: number) => `${v}%`} allowDecimals={false} />
          <Tooltip
            {...t.tooltipProps}
            formatter={(v: number | null) => (v === null || v === undefined ? `no share (under ${BUCKET_MIN_NAMED_S} s named)` : `${Number(v).toFixed(1)}%`)}
          />
          <ReferenceLine
            y={r.limitPct}
            stroke={t.series[3]}
            strokeDasharray="4 4"
            label={{ value: `${r.limitPct}% bar`, position: "insideTopRight", fill: t.inkSoft, fontSize: 13 }}
          />
          <Bar dataKey="wrong" name="Wrong among named" fill={t.series[0]} radius={[4, 4, 0, 0]} {...t.animationProps} />
        </BarChart>
      </ChartFrame>
    </div>
  );
}

function BucketTable({ r }: { r: ReliabilityView }) {
  if (r.buckets.length === 0) return null;
  return (
    <>
      <div className="hidden sm:block">
        <Table caption="The bar by length of speech, blind answers">
          <Thead>
            <tr>
              <Th>Length of speech</Th>
              <Th numeric>Answered</Th>
              <Th numeric>Named</Th>
              <Th numeric>Wrong among named</Th>
              <Th numeric>Covered</Th>
            </tr>
          </Thead>
          <Tbody>
            {r.buckets.map((b) => (
              <Tr key={b.label}>
                <Td>{b.label}</Td>
                <TdNum>{secs(b.seconds)}</TdNum>
                <TdNum>{secs(b.namedS)}</TdNum>
                <TdNum>{bandWrong(b)}</TdNum>
                <TdNum>{pctText(b.coveragePct)}</TdNum>
              </Tr>
            ))}
          </Tbody>
        </Table>
      </div>
      <RowList className="sm:hidden">
        {r.buckets.map((b) => (
          <RowItem
            key={b.label}
            title={b.label}
            fields={[
              { label: "Answered", value: secs(b.seconds), numeric: true },
              { label: "Named", value: secs(b.namedS), numeric: true },
              { label: "Wrong among named", value: bandWrong(b), numeric: true },
              { label: "Covered", value: pctText(b.coveragePct), numeric: true },
            ]}
          />
        ))}
      </RowList>
    </>
  );
}

export function ReliabilitySection({ o, diag }: { o: Overview; diag?: SectionDiagnostic }) {
  const r = reliabilityView(o);
  const published = when(r.publishedAt);
  const engineLine = [r.engine ? `Engine ${r.engine}` : null, r.model ? `model ${r.model}` : null].filter(Boolean).join(", ");
  // When this part has no verdict but the Models part below does, say how the two relate (R1 hierarchy note):
  // a pointer, not a verdict of its own.
  const modelsScored = modelComparison(o).length > 0;
  const pointer = modelsScored && (r.state === "not-reported" || r.state === "too-few-blind")
    ? "The Models part below gives each model its own verdict, on every answer so far with shown and blind together; this bar is judged on blind answers only, so the two can differ."
    : null;

  return (
    <Section
      id={anchorOf("reliability")}
      tabIndex={-1}
      className={ANCHOR_CLASS}
      divided={false}
      title="Is it meeting its bar?"
      description={`The bar: of everything the engine names, at most ${VOICE_RULES.wrongPctLimit}% may be the wrong child (at least ${100 - VOICE_RULES.wrongPctLimit}% right). It is judged on blind answers only, where the teacher saw no guess, so a guess cannot lead the answer.`}
      // Beside the title from sm up; on a phone it sits under the description instead, so the title and the
      // description keep the full width (R2 finding 13b).
      action={<span className="hidden sm:inline-flex"><Verdict r={r} diag={diag} /></span>}
    >
      <div className="mb-4 sm:hidden"><Verdict r={r} diag={diag} /></div>
      {/* The verdict above is this region's state; the facts add what it rests on, without saying it again. */}
      <SectionFacts d={diag} showState={false} />
      {r.state === "not-reported" ? (
        // The badge already says "Not reported"; this says why, once (R2 finding 13c). No migration id.
        <EmptyState
          kind="none"
          compact
          title={o.snapshot ? "No precision figures in the latest snapshot" : "No figures published yet"}
          body={
            o.snapshot
              ? "The lesson monitor's latest figures carry no precision report: the four-mic engine has not run since, or the database did not accept its health part."
              : "The lesson monitor has not published any figures yet, so nothing is known about how often it names the right child."
          }
        />
      ) : null}

      {r.state === "too-few-blind" ? (
        <div className="space-y-4">
          <StatRow columns={2} phoneColumns={1}>
            <Stat
              label="Wrong among named"
              value="Not enough yet"
              hint={`Not enough answers yet: fewer than ${VOICE_RULES.fewAnswers} blind groups have been answered by teachers. The exact number is not published.`}
            />
            <Stat label="Coverage" value="Not enough yet" hint="Shown once the bar can be judged on blind answers." />
          </StatRow>
          <Note>
            The engine also scores itself on all answers, shown and blind together. That figure is not shown here: a teacher who saw a guess may
            have followed it, so it can look better than the engine is.
          </Note>
        </div>
      ) : null}

      {r.state === "no-threshold" ? (
        <div className="space-y-4">
          <StatRow columns={2} phoneColumns={1}>
            <Stat
              label="Wrong among named"
              value="Not met"
              hint={`On blind answers, no threshold kept wrong at or under ${r.limitPct}% with at least 60 seconds named.`}
            />
            <Stat label="Coverage" value="None" hint="Nothing would be named to a teacher at this bar on the answers so far." />
          </StatRow>
          <Note>
            This can mean the engine names the wrong child too often, or that too little has been named yet to reach 60 seconds: the published
            figures do not say which, nor how many seconds were answered.
          </Note>
        </div>
      ) : null}

      {r.state === "meets" || r.state === "does-not-meet" ? (
        <div className="space-y-8">
          <StatRow columns={3} phoneColumns={1}>
            <Stat
              label="Wrong among named"
              value={pctText(r.wrongPct)}
              period="Blind answers, all so far"
              hint={`${secs(r.wrongS)} named as the wrong child, of ${secs(r.namedS)} named`}
            />
            <Stat
              label="Coverage it buys"
              value={pctText(r.coveragePct)}
              period="Blind answers, all so far"
              hint={`${secs(r.namedS)} named, of ${secs(r.seconds)} of child speech teachers answered as one child`}
            />
            <Stat
              label="Threshold"
              value={r.threshold === null ? "–" : r.threshold.toFixed(2)}
              hint="The engine's own choice: the most coverage while within the bar."
            />
          </StatRow>
          {r.buckets.length > 0 ? (
            <div className="space-y-4">
              <BucketChart r={r} />
              <BucketTable r={r} />
            </div>
          ) : (
            <EmptyState kind="none" compact title="No figures by length of speech" body="The latest figures carry no breakdown by length." />
          )}
        </div>
      ) : null}

      {pointer ? <Note className="mt-4">{pointer}</Note> : null}

      {r.state !== "not-reported" ? (
        <Note className="mt-6">
          {engineLine ? `${engineLine}. ` : ""}Measured on teachers' answers to voice groups in recorded lessons, counted in seconds of speech
          {published ? `, as published on ${published}` : ""}. The number of blind groups behind these figures is not published, only that
          there were at least {VOICE_RULES.fewAnswers} when a rate is shown. No synthetic-test figure is part of this page.
        </Note>
      ) : null}
    </Section>
  );
}

/**
 * Region 3 of Admin > Voices: consent and enrolment (Aurelia VOICE, 29 Nov 2026).
 * Source: the overview's consent list (lesson_monitor_voiceprint_consents: name, status, recorded_at) and the
 * lesson monitor's published enrolment list (seconds of voice on file and number of samples per child), read by
 * enrolmentView / childTableRows. The table lists children by name: nobody is ranked, and nothing here says how
 * often a child is recognised. Consent is recorded on the lesson monitor's computer; this page only reads it.
 */
import * as React from "react";
import {
  EmptyState,
  FilterBar,
  FOCUS,
  NAME,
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
} from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  childTableRows,
  enrolmentView,
  filterChildRows,
  type ChildRow,
  type ChildState,
  type Overview,
  type SectionDiagnostic,
} from "@/lib/voiceAdmin";
import { ANCHOR_CLASS, Definition, Note, SectionFacts, anchorOf, count, day, secs } from "./voiceKit";

const STATE_WORDS: Record<ChildState, string> = {
  compared: "Enrolled",
  learning: "Waiting: some voice on file",
  "no-voice": "Waiting: no voice on file",
  withdrawn: "Consent withdrawn",
};

const FILTERS: { value: ChildState | "all"; label: string }[] = [
  { value: "all", label: "Every child" },
  { value: "compared", label: "Enrolled" },
  { value: "learning", label: "Waiting: some voice on file" },
  { value: "no-voice", label: "Waiting: no voice on file" },
  { value: "withdrawn", label: "Consent withdrawn" },
];

function Consent({ row }: { row: ChildRow }) {
  return row.state === "withdrawn" ? (
    <StatusBadge tone="warn">Withdrawn</StatusBadge>
  ) : (
    <StatusBadge tone="neutral">Granted</StatusBadge>
  );
}

function voiceOnFile(row: ChildRow, reported: boolean): string {
  if (!reported || row.seconds === null) return "Not reported";
  return row.seconds > 0 ? secs(row.seconds) : "None";
}

function samples(row: ChildRow, reported: boolean): string {
  if (!reported) return "Not reported";
  return count(row.samples);
}

export function EnrolmentSection({ o, diag }: { o: Overview; diag?: SectionDiagnostic }) {
  const e = enrolmentView(o);
  const all = React.useMemo(() => childTableRows(o), [o]);
  const [query, setQuery] = React.useState("");
  const [state, setState] = React.useState<ChildState | "all">("all");
  const rows = React.useMemo(() => filterChildRows(all, query, state), [all, query, state]);
  const filtered = query.trim() !== "" || state !== "all";
  const reset = () => {
    setQuery("");
    setState("all");
  };
  const selectId = React.useId();
  // Without published figures every granted child would read "no voice on file", which is not known: offer only what is.
  const options = e.reported ? FILTERS : FILTERS.filter((f) => f.value === "all" || f.value === "withdrawn");

  return (
    <Section
      id={anchorOf("enrolment")}
      tabIndex={-1}
      className={ANCHOR_CLASS}
      title="Consent and enrolment"
      description="Only children with a voiceprint consent record are listed. Consent is recorded on the lesson monitor's computer; this page only reads it."
    >
      <SectionFacts d={diag} />
      <div className="space-y-10">
        <div className="space-y-6">
          <StatRow columns={4}>
            <Stat label="Consent granted" value={count(e.consented)} />
            <Stat label="Enrolled" value={e.enrolled === null ? "Not reported" : count(e.enrolled)} />
            <Stat label="Waiting for voice" value={e.waiting === null ? "Not reported" : count(e.waiting)} />
            <Stat label="Consent withdrawn" value={count(e.withdrawn)} />
          </StatRow>
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <Definition term="Consent granted">The child's voiceprint consent record says granted.</Definition>
            <Definition term="Enrolled">
              Consent granted and at least {e.minS} seconds of the child's voice on file, as the lesson monitor last reported. About a minute is
              better.
            </Definition>
            <Definition term="Waiting for voice">Consent granted and fewer than {e.minS} seconds on file.</Definition>
            <Definition term="Consent withdrawn">The child's voiceprint consent record says withdrawn.</Definition>
          </dl>
          {!e.reported ? (
            <Note>
              The lesson monitor has not published its figures yet, so nobody's voice on file is known: enrolled and waiting read "Not
              reported", not zero.
            </Note>
          ) : null}
        </div>

        {all.length === 0 ? (
          <EmptyState
            kind="none"
            compact
            title="No voiceprint consent recorded yet"
            body="Consent is recorded class by class on the lesson monitor's computer. To start, tell the developer which classes have given consent."
          />
        ) : (
          <div className="space-y-4">
            <FilterBar
              query={query}
              onQueryChange={setQuery}
              searchLabel="Find a child"
              placeholder="Full name"
              resultCount={rows.length}
              formatResultCount={(n) => (n === 1 ? "1 child" : `${n.toLocaleString("en-US")} children`)}
              onReset={filtered ? reset : undefined}
            >
              <div className="min-w-0 space-y-2">
                <label htmlFor={selectId} className="block text-hec-small font-medium text-hec-ink">
                  Show
                </label>
                <select
                  id={selectId}
                  value={state}
                  onChange={(ev) => setState(ev.target.value as ChildState | "all")}
                  className={cn(
                    "min-h-hec-target w-full rounded-hec-md border border-hec-line-strong bg-hec-raised px-3 text-hec-body text-hec-ink sm:w-auto",
                    FOCUS,
                  )}
                >
                  {options.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
            </FilterBar>

            {rows.length === 0 ? (
              <EmptyState
                kind="filtered"
                compact
                title="No child matches"
                action={
                  <Button variant="outline" onClick={reset}>
                    Clear the search and filter
                  </Button>
                }
              />
            ) : (
              <>
                <div className="hidden sm:block">
                  <Table caption="Children with a voiceprint consent record, by name">
                    <Thead>
                      <tr>
                        <Th>Child</Th>
                        <Th>Consent</Th>
                        <Th>Consent recorded</Th>
                        <Th numeric>Voice on file</Th>
                        <Th numeric>Samples</Th>
                        <Th>Enrolment</Th>
                      </tr>
                    </Thead>
                    <Tbody>
                      {rows.map((r) => (
                        <Tr key={r.id}>
                          <Td className={cn(NAME, "font-medium")}>{r.name}</Td>
                          <Td>
                            <Consent row={r} />
                          </Td>
                          <Td>{day(r.recordedAt) ?? "–"}</Td>
                          <TdNum>{voiceOnFile(r, e.reported)}</TdNum>
                          <TdNum>{samples(r, e.reported)}</TdNum>
                          <Td>{e.reported || r.state === "withdrawn" ? STATE_WORDS[r.state] : "Not reported"}</Td>
                        </Tr>
                      ))}
                    </Tbody>
                  </Table>
                </div>
                <RowList className="sm:hidden">
                  {rows.map((r) => (
                    <RowItem
                      key={r.id}
                      title={r.name}
                      trailing={<Consent row={r} />}
                      description={e.reported || r.state === "withdrawn" ? STATE_WORDS[r.state] : "Enrolment not reported"}
                      fields={[
                        { label: "Voice on file", value: voiceOnFile(r, e.reported), numeric: true },
                        { label: "Samples", value: samples(r, e.reported), numeric: true },
                        { label: "Consent recorded", value: day(r.recordedAt) ?? "–" },
                      ]}
                    />
                  ))}
                </RowList>
              </>
            )}
          </div>
        )}
      </div>
    </Section>
  );
}

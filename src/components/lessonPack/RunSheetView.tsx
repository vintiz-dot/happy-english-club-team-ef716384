/**
 * One lesson's run sheet on the page (owner, 10 Dec 2026: "a concise run sheet"). It draws what buildRunSheet
 * (src/lib/lessonPack/runSheet.ts) worked out by fixed rules and decides nothing itself; the same sheet goes to the
 * teacher's Zalo at 20:00 and, when the school keeps it on paper, on top of the printed pile.
 */
import { Section, StatusBadge, Surface, Table, Tbody, Td, TdNum, Th, Thead, Tr } from "@/components/aurelia";
import { recallWords, shortenedWords, type RunSheet } from "@/lib/lessonPack/runSheet";

const list = (xs: string[]) => xs.join(", ");

export function RunSheetView({ sheet }: { sheet: RunSheet }) {
  const p = sheet.people;
  return (
    <div className="space-y-8">
      <Section title="Who is coming" size="md">
        <p className="text-hec-body text-hec-ink">
          <span className="font-medium tabular-nums">{p.expected}</span> {p.expected === 1 ? "child" : "children"} expected
          {p.names.length ? <>: <span className="text-hec-ink-soft">{list(p.names)}</span></> : null}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {p.fresh.length ? <StatusBadge tone="brass" nowrap={false}>New in the last two weeks: {list(p.fresh)}</StatusBadge> : null}
          {p.away.length ? <StatusBadge tone="neutral" nowrap={false}>On a break: {list(p.away)}</StatusBadge> : null}
          {sheet.staff.length ? <StatusBadge tone="neutral" nowrap={false}>With you: {list(sheet.staff)}</StatusBadge> : null}
        </div>
      </Section>

      <Section title={`From last lesson${sheet.last.day ? ` (${sheet.last.day})` : ""}`} description={sheet.last.title || undefined} size="md">
        {sheet.last.mistakes.length ? (
          <ol className="list-decimal space-y-2 pl-5 text-hec-body text-hec-ink">
            {sheet.last.mistakes.map((m) => (
              <li key={m.issue}>
                {m.issue}
                {m.fix ? <span className="block text-hec-small text-hec-ink-soft">Try: {m.fix}</span> : null}
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-hec-body text-hec-ink-soft">{sheet.last.note || "The last report lists no mistakes to work on."}</p>
        )}
        {sheet.last.mistakes.length && sheet.last.note ? <p className="mt-2 text-hec-small text-hec-ink-soft">{sheet.last.note}</p> : null}
        {sheet.last.homework ? <p className="mt-3 text-hec-body text-hec-ink">{sheet.last.homework}</p> : null}
        {sheet.recall.on ? (
          <p className="mt-1 text-hec-small text-hec-ink-soft">
            {recallWords(sheet.recall)}
          </p>
        ) : null}
      </Section>

      <Section title="Plan" size="md">
        {sheet.shortened > 0 ? <p className="mb-3 text-hec-small text-hec-muted">{shortenedWords(sheet.shortened)}</p> : null}
        {sheet.over > 0 ? (
          <p role="status" className="mb-3 text-hec-small font-medium text-hec-danger">This plan is {sheet.over} minutes longer than the lesson: cut a step.</p>
        ) : null}
        {sheet.timeline.length ? (
          <Table caption="The lesson's steps by the clock">
            <Thead>
              <Tr><Th>Time</Th><Th numeric>Min</Th><Th>What</Th><Th>Book and audio</Th></Tr>
            </Thead>
            <Tbody>
              {sheet.timeline.map((r, i) => (
                <Tr key={`${r.at}-${i}`}>
                  <Td className="whitespace-nowrap tabular-nums">{r.at}</Td>
                  <TdNum>{r.m}</TdNum>
                  <Td>
                    {r.g && r.g !== "Activity" ? <span className="text-hec-ink-soft">{r.g}: </span> : null}
                    {r.t}
                  </Td>
                  <Td className="text-hec-ink-soft">{r.w}</Td>
                </Tr>
              ))}
            </Tbody>
          </Table>
        ) : (
          <Surface tone="quiet" padding="sm"><p className="text-hec-body text-hec-ink-soft">{sheet.lessonNote || "No plan to show."}</p></Surface>
        )}
      </Section>

      {sheet.prepare.length ? (
        <Section title="Prepare" size="md">
          <ul className="list-disc space-y-1 pl-5 text-hec-body text-hec-ink">{sheet.prepare.map((x) => <li key={x}>{x}</li>)}</ul>
        </Section>
      ) : null}
      {sheet.homework.length ? (
        <Section title="Homework to set today" size="md">
          <ul className="list-disc space-y-1 pl-5 text-hec-body text-hec-ink">{sheet.homework.map((x) => <li key={x}>{x}</li>)}</ul>
        </Section>
      ) : null}
    </div>
  );
}

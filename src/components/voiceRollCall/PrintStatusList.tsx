import { useQuery } from "@tanstack/react-query";
import { EmptyState, ErrorState, Section, SkeletonCard, StatusBadge } from "@/components/aurelia";
import { supabase } from "@/integrations/supabase/client";
import { ServerDetails } from "@/components/lessonWorkspace/ServerDetails";
import { dayLabel, PRINT_WORDS, printState, readStatus, resultWords, trustWords, type RollCallResult, type StatusChild } from "@/lib/voiceRollCall";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

const hanoiToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
const notInstalled = (m: string) => /does not exist|schema cache|Could not find the function/i.test(m);

export function useVoicePrintStatus(classId: string | null | undefined) {
  return useQuery({
    queryKey: ["voice-print-status", classId],
    enabled: !!classId,
    queryFn: async () => {
      const { data, error } = await db.rpc("lesson_monitor_voice_print_status", { p_class: classId });
      if (error) throw new Error(error.message);
      return readStatus(data);
    },
    retry: false,
    staleTime: 60_000,
  });
}

function secs(n: number | null) {
  return n === null ? "not reported" : n >= 60 ? `${Math.floor(n / 60)} min ${Math.round(n % 60)} s` : `${Math.round(n)} s`;
}

/** "Daily reading Thu 3 Dec (junior-07)" or "Roll call Tue 1 Dec, reading". */
function rowLabel(r: RollCallResult) {
  const day = dayLabel(r.date);
  if (r.part === "script") return `Daily reading${day ? ` ${day}` : ""}${r.scriptId ? ` (${r.scriptId})` : ""}`;
  return `Roll call${day ? ` ${day}` : ""}${r.part ? `, ${r.part === "read" ? "reading" : "talking"}` : ""}`;
}

/**
 * Who in the class has a usable voiceprint, whether their daily readings teach by themselves (owner, 1 Dec 2026),
 * and why their latest roll call or reading was or was not usable. For the class's teachers and admins
 * (lesson_monitor_voice_print_status). Children by name: nobody is ranked.
 */
export function PrintStatusList({ classId, nameOf, divided = true }: { classId: string; nameOf?: (id: string) => string; divided?: boolean }) {
  const q = useVoicePrintStatus(classId);
  const today = hanoiToday();
  const name = (id: string, kids: StatusChild[]) => nameOf?.(id) ?? kids.find((k) => k.id === id)?.name ?? "another child";

  return (
    <Section title="Voiceprints in this class" size="md" divided={divided}
      description="Usable: the lesson monitor compares the child in every lesson. Ready: enough voice from two or more lessons. Once a teacher has confirmed 2 of a child's daily readings, a clear reading teaches by itself. Only children whose families agreed have a voiceprint.">
      {q.isLoading ? <SkeletonCard lines={4} label="Loading the voiceprints" /> : q.error ? (
        notInstalled((q.error as Error).message)
          ? <EmptyState compact kind="none" title="Not switched on yet" body="The database change for the voice roll call is still to be pasted." />
          : <ErrorState title="The voiceprints could not be loaded" onRetry={() => void q.refetch()} retrying={q.isFetching}
              body={<><p>Check the connection, then try again.</p><ServerDetails className="mt-1" detail={(q.error as Error).message} /></>} />
      ) : !q.data?.children.length ? (
        <EmptyState compact kind="none" title="No children in this class" />
      ) : (
        <ul className="divide-y divide-hec-line">
          {q.data.children.map((c) => {
            const st = printState(c, today);
            const w = PRINT_WORDS[st];
            const last = c.rollCalls.filter((r) => r.date === c.rollCalls[0]?.date);
            const trust = c.consent === "granted" ? trustWords(c.reading, c.name) : null;
            return (
              <li key={c.id} className="space-y-1 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-hec-body font-semibold text-hec-ink">{c.name}</span>
                  <StatusBadge tone={w.tone}>{w.label}</StatusBadge>
                </div>
                <p className="text-hec-small text-hec-ink-soft">
                  {w.say}
                  {c.consent === "granted" && c.publishedAt && (c.seconds ?? 0) > 0 ? ` Voice on file: ${secs(c.seconds)}${c.lessons !== null ? ` from ${c.lessons} lesson${c.lessons === 1 ? "" : "s"}` : ""}${c.newest ? `, newest ${dayLabel(c.newest)}` : ""}.` : ""}
                </p>
                {trust ? <p className="text-hec-small text-hec-ink">{trust.line}</p> : null}
                {last.length ? (
                  <ul className="space-y-1 pl-3">
                    {last.map((r, i) => {
                      const rw = resultWords(r, (id) => name(id, q.data!.children), { childName: c.name, confirmedSoFar: c.reading?.confirmed ?? null });
                      return (
                        <li key={i} className="text-hec-small text-hec-ink">
                          <span className="text-hec-ink-soft">{rowLabel(r)}: </span>
                          <span className="font-medium">{rw.title}.</span> {rw.why}{rw.next ? ` ${rw.next}` : ""}
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

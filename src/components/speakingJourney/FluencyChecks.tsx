import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { EmptyState, ErrorState, FOCUS, Section, SkeletonRows } from "@/components/aurelia";
import { supabase } from "@/integrations/supabase/client";
import { childChecks, measuresOf, TREND_WORDS, type ChildChecks, type FluencyCheckRow, type Trend } from "@/lib/fluencyChecks";
import { cn } from "@/lib/utils";

/**
 * Class speaking > Fluency checks (fluency revamp, owner 9 Dec 2026): each child's one-minute Big Question talks over
 * the year, with the three timing measures the app took from each recording. Posted from Lesson Decks with "Set
 * fluency check" (the last lesson of every second unit). Reads homeworks and video_submissions as the caller, so a
 * teacher sees their own classes. The arithmetic is src/lib/fluencyChecks.ts.
 */
// The tables' generated types lag the migrations; the rows are typed here instead.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;
type Hw = { id: string; title: string };
type Sub = { student_id: string; homework_id: string; pronunciation: unknown; submitted_at: string };
type Kid = { id: string; full_name: string | null };

const TONE: Record<Trend, string> = { better: "text-hec-leaf", steady: "text-hec-ink-soft", worse: "text-hec-danger" };

export function FluencyChecks({ classId, studentId, nameOf }: { classId?: string; studentId?: string; nameOf: (id: string) => string }) {
  const q = useQuery({
    queryKey: ["fluency-checks", classId ?? "all", studentId ?? "all"],
    queryFn: async () => {
      let hq = db.from("homeworks").select("id, title, class_id").ilike("title", "Fluency check%").eq("submission_type", "video").limit(500);
      if (classId) hq = hq.eq("class_id", classId);
      const { data: hws, error } = await hq;
      if (error) throw error;
      if (!hws?.length) return { rows: [] as FluencyCheckRow[], names: new Map<string, string>() };
      const titles = new Map<string, string>((hws as Hw[]).map((h) => [h.id, h.title]));
      let sq = db.from("video_submissions")
        .select("student_id, homework_id, pronunciation, submitted_at").in("homework_id", [...titles.keys()]);
      if (studentId) sq = sq.eq("student_id", studentId);
      const { data: subs, error: e2 } = await sq.limit(5000);
      if (e2) throw e2;
      const rows: FluencyCheckRow[] = ((subs ?? []) as Sub[]).map((s) => ({
        student_id: s.student_id, homework_id: s.homework_id, title: titles.get(s.homework_id) ?? "Fluency check",
        submitted_at: s.submitted_at, measures: measuresOf(s.pronunciation),
      }));
      const ids = studentId ? [] : [...new Set(rows.map((r) => r.student_id))];
      const { data: kids } = ids.length ? await db.from("students").select("id, full_name").in("id", ids) : { data: [] };
      return { rows, names: new Map<string, string>(((kids ?? []) as Kid[]).map((k) => [k.id, k.full_name ?? "A child"])) };
    },
  });
  const name = (id: string) => q.data?.names.get(id) ?? nameOf(id);
  const kids: ChildChecks[] = q.data ? childChecks(q.data.rows).sort((a, b) => name(a.studentId).localeCompare(name(b.studentId))) : [];

  return (
    <Section title="Fluency checks" as="h2"
      description="Each child's one-minute Big Question talk, recorded once every two units. The app measures words per minute, long pauses (a second or more) per minute and words between pauses. Fewer long pauses and longer runs usually come first; speed can dip while a child tries longer sentences. Compare a child only with their own earlier checks.">
      {q.isLoading ? (
        <SkeletonRows rows={3} label="Loading fluency checks" />
      ) : q.error ? (
        <ErrorState title="The fluency checks could not be loaded" body="Nothing was changed." onRetry={() => void q.refetch()} retrying={q.isFetching} />
      ) : kids.length === 0 ? (
        <EmptyState kind="none" title="No fluency checks recorded yet"
          body="In Lesson Decks, the last lesson of every second unit has a Set fluency check button. Once children record it, their numbers appear here." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[44rem] text-left text-hec-small">
            <caption className="sr-only">Each child's fluency checks, oldest first, and the change from the first to the latest.</caption>
            <thead className="text-hec-ink-soft">
              <tr className="border-b border-hec-line">
                {!studentId && <th scope="col" className="py-2 pr-3 font-medium">Child</th>}
                <th scope="col" className="py-2 pr-3 font-medium">Checks (words a minute · long pauses a minute · runs)</th>
                <th scope="col" className="py-2 font-medium">First to latest</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hec-line text-hec-ink">
              {kids.map((k) => (
                <tr key={k.studentId} className="align-top">
                  {!studentId && (
                    <td className="py-2 pr-3">
                      <Link to={`/students/${k.studentId}?tab=journey`} className={cn("inline-flex min-h-hec-target items-center font-medium underline-offset-4 hover:underline", FOCUS)}>{name(k.studentId)}</Link>
                    </td>
                  )}
                  <td className="py-2 pr-3">
                    <ol className="space-y-1">
                      {k.checks.map((c) => (
                        <li key={c.homework_id} className="tabular-nums">
                          <span className="text-hec-ink-soft">{c.title.replace(/^Fluency check:\s*/, "")}: </span>
                          {c.measures
                            ? c.measures.words_per_minute > 0
                              ? `${c.measures.words_per_minute} · ${c.measures.long_pauses_per_minute} · ${c.measures.mean_run_words}`
                              : `${c.measures.speaking_seconds}s speech · ${c.measures.long_pauses_per_minute} pauses/min · ${c.measures.mean_run_seconds ?? c.measures.mean_run_words}s runs`
                            : "not measured (no speech or pause scores on this recording)"}
                        </li>
                      ))}
                    </ol>
                  </td>
                  <td className="py-2">
                    {k.change ? (
                      <ul className="space-y-0.5">
                        <li className={TONE[k.change.pauses]}>Long pauses: {TREND_WORDS[k.change.pauses]} ({k.change.from.long_pauses_per_minute} → {k.change.to.long_pauses_per_minute})</li>
                        <li className={TONE[k.change.runs]}>Words between pauses: {TREND_WORDS[k.change.runs]} ({k.change.from.mean_run_words} → {k.change.to.mean_run_words})</li>
                        <li className={TONE[k.change.speed]}>Speed: {TREND_WORDS[k.change.speed]} ({k.change.from.words_per_minute} → {k.change.to.words_per_minute})</li>
                      </ul>
                    ) : <span className="text-hec-ink-soft">Two measured checks are needed to compare</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

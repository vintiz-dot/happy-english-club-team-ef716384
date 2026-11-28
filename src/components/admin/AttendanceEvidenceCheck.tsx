import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  ErrorState, RowItem, RowList, Section, SkeletonRows, Table, Tbody, Td, Th, Thead, Tr,
} from "@/components/aurelia";
import { ConfirmApply, Notice, Step } from "@/components/admin/reports/checkParts";
import { dayjs } from "@/lib/date";
import { toast } from "sonner";
import { Loader2, RefreshCw } from "lucide-react";
import { functionRefusalText } from "@/lib/moneyGuard";
import { fetchAttendanceGaps } from "@/hooks/useCheckProblems";
import {
  GAP_KINDS, GAP_LABEL, GAP_NEEDS_PERSON, firstRows, groupGaps, isNotInstalled, monthsOf, parseApplyResult,
  type ApplyResult, type GapRow,
} from "@/lib/attendanceProof";

/** "2026-11" as a person reads it: "November 2026". Display only; the key stays as it is in every call. */
const monthWords = (m: string) => dayjs(`${m}-01`).format("MMMM YYYY");
/** "2026-11-05" as "5 Nov 2026". Display only. */
const dayWords = (d: string | null | undefined) => (d ? dayjs(d).format("D MMM YYYY") : "-");

/**
 * Does the register agree with the evidence that a child was in the room? The database lists
 * (attendance_evidence_gaps) and fills in (attendance_apply_evidence); this card only shows.
 * Sits beside the bill check: a lesson without a mark is not billed.
 */
export function AttendanceEvidenceCheck() {
  const queryClient = useQueryClient();
  const [sinceStart, setSinceStart] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [plan, setPlan] = useState<ApplyResult | null>(null);
  const [done, setDone] = useState<ApplyResult | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [showNoProof, setShowNoProof] = useState(false);
  const [shownPeople, setShownPeople] = useState(50);
  const [shownNoProof, setShownNoProof] = useState(50);
  // What happened to the bill after "Mark present" on an Excused mark, by row.
  const [billNote, setBillNote] = useState<Record<string, string>>({});

  const to = dayjs().tz().format("YYYY-MM-DD");
  const from = sinceStart ? "2020-01-01" : dayjs().tz().subtract(60, "day").format("YYYY-MM-DD");

  const gaps = useQuery({
    queryKey: ["attendance-evidence-gaps", from, to],
    retry: false,
    queryFn: () => fetchAttendanceGaps(from, to),
  });

  const reload = () => queryClient.invalidateQueries({ queryKey: ["attendance-evidence-gaps"] });

  const markPresent = async (g: GapRow) => {
    setBusy(g.session_id + g.student_id);
    try {
      const { data, error } = await supabase.functions.invoke("mark-attendance", {
        body: { sessionId: g.session_id, studentId: g.student_id, status: "Present" },
      });
      if (error) throw new Error(await functionRefusalText(error, "The mark could not be saved"));
      if (data?.error) throw new Error(data.error);
      toast.success(`${g.student_name} marked present`);
      // An Excused lesson was not billed; Present is. Refresh that child's bill for that month, as the admin.
      if (g.current_status === "Excused" && g.lesson_date) {
        const key = g.session_id + g.student_id;
        const month = g.lesson_date.slice(0, 7);
        try {
          const { data: bill, error: billError } = await supabase.functions.invoke("calculate-tuition", {
            body: { studentId: g.student_id, month },
          });
          if (billError || bill?.error) throw new Error(billError?.message || bill?.error);
          setBillNote((p) => ({
            ...p,
            [key]: bill?.tuitionFrozen === true || bill?.held
              ? `${g.student_name}: the ${monthWords(month)} bill is held or frozen, so it was left as it is.`
              : `${g.student_name}: the ${monthWords(month)} bill was refreshed.`,
          }));
        } catch {
          setBillNote((p) => ({ ...p, [key]: `${g.student_name}: the ${monthWords(month)} bill could not be refreshed. Use the bill check to refresh it.` }));
        }
      }
    } catch (e: any) {
      toast.error(e?.message || "The mark could not be saved");
    } finally {
      setBusy(null);
      await reload();
    }
  };

  const callApply = async (dryRun: boolean) => {
    const { data, error } = await (supabase as any).rpc("attendance_apply_evidence", { p_from: from, p_to: to, p_dry_run: dryRun });
    if (error) throw error;
    return parseApplyResult(data);
  };

  const preview = async () => {
    setBusy("apply");
    setDone(null);
    try {
      setPlan(await callApply(true));
    } catch (e: any) {
      toast.error(e?.message || "The check could not run");
    } finally {
      setBusy(null);
    }
  };

  const apply = async () => {
    setBusy("apply");
    try {
      const r = await callApply(false);
      setDone(r);
      setPlan(null);
      toast.success(`${r?.inserted ?? 0} marks added, ${r?.corrected ?? 0} corrected.`);
    } catch (e: any) {
      toast.error(e?.message || "The marks could not be filled in");
    } finally {
      setBusy(null);
      await reload();
    }
  };

  const refreshMonth = async (month: string) => {
    setBusy("month" + month);
    try {
      const { data, error } = await supabase.functions.invoke("refresh-month-bills", { body: { month } });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success(`Bills for ${monthWords(month)} refreshed.`);
    } catch (e: any) {
      toast.error(e?.message || `Bills for ${monthWords(month)} could not be refreshed`);
    } finally {
      setBusy(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["tuition-bill-gaps"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-tuition-list"] }),
      ]);
    }
  };

  const shell = (body: ReactNode, extra?: ReactNode) => (
    <Section
      title="Attendance and evidence"
      description="A lesson is billed only when the child has a mark. This compares the marks with proof that a child was in the lesson, such as points given to them by their teacher."
    >
      {/* The range switch is the first line of the body, not the heading's action slot:
          beside the heading on a phone it squeezed the title until a word broke. */}
      {extra ? <div className="mb-6">{extra}</div> : null}
      {body}
    </Section>
  );

  if (gaps.isError) {
    const err = gaps.error as any;
    if (isNotInstalled(err, "attendance_evidence_gaps")) {
      return shell(
        <Notice tone="neutral">
          <p>This check is not installed yet.</p>
        </Notice>,
      );
    }
    return shell(
      <ErrorState
        title="The attendance check could not run"
        body={String(err?.message ?? "unknown error")}
        onRetry={() => { void gaps.refetch(); }}
        retrying={gaps.isFetching}
      />,
    );
  }

  if (gaps.isLoading) {
    return shell(<SkeletonRows rows={4} label="Checking the register against the evidence" />);
  }

  const rows = gaps.data ?? [];
  const grouped = groupGaps(rows);
  const fixable = grouped.proof_no_mark.length + grouped.proof_contradicts_system.length;
  const needPerson = GAP_NEEDS_PERSON.flatMap((k) => grouped[k]);
  const current = dayjs().tz().format("YYYY-MM");
  const previous = dayjs().tz().subtract(1, "month").format("YYYY-MM");
  const months = monthsOf(done);

  const rangeControl = (
    <div className="flex flex-col gap-2 text-hec-small text-hec-ink-soft sm:flex-row sm:flex-wrap sm:items-center">
      <span>
        <span className="font-medium text-hec-ink">Range: </span>
        {sinceStart ? "since the start" : "the last 60 days"}
      </span>
      <Button variant="outline" size="sm" className="min-h-hec-target w-full sm:w-auto" onClick={() => { setSinceStart((v) => !v); setPlan(null); setDone(null); }}>
        {sinceStart ? "Show last 60 days" : "Show since the start"}
      </Button>
    </div>
  );

  if (rows.length === 0 && !done) {
    return shell(
      <Notice tone="success">
        <p>The register agrees with the evidence for every lesson in this range.</p>
      </Notice>,
      rangeControl,
    );
  }

  const markButton = (g: GapRow) =>
    g.kind === "proof_contradicts_person" ? (
      <Button size="sm" variant="outline" className="min-h-hec-target" disabled={busy !== null} onClick={() => markPresent(g)}>
        {busy === g.session_id + g.student_id ? (
          <Loader2 aria-hidden className="h-4 w-4 motion-safe:animate-spin" />
        ) : (
          <>
            Mark present<span className="sr-only"> for {g.student_name}</span>
          </>
        )}
      </Button>
    ) : null;

  const fillLabel = plan ? `Add ${plan.inserted} and correct ${plan.corrected}` : "Fill in";

  return shell(
    <div className="space-y-8">
      <div className="space-y-3">
        <h3 className="text-hec-body font-semibold text-hec-ink">What the check found</h3>
        <dl className="max-w-xl divide-y divide-hec-line rounded-hec-md border border-hec-line bg-hec-surface text-hec-small">
          {GAP_KINDS.map((k) => (
            <div key={k} className="flex items-baseline justify-between gap-4 px-4 py-2">
              <dt className="min-w-0 text-hec-ink">{GAP_LABEL[k]}</dt>
              <dd className="shrink-0 whitespace-nowrap font-medium tabular-nums text-hec-ink">{grouped[k].length}</dd>
            </div>
          ))}
        </dl>
      </div>

      {Object.keys(billNote).length > 0 && (
        <ul className="space-y-1 text-hec-small text-hec-ink-soft">
          {Object.values(billNote).map((t) => <li key={t}>{t}</li>)}
        </ul>
      )}

      {needPerson.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-hec-body font-semibold text-hec-ink">Lessons that need a person</h3>
          <div className="hidden sm:block">
            <Table caption="Lessons where the mark and the evidence disagree">
              <Thead>
                <Tr className="text-left text-hec-caption uppercase tracking-wider text-hec-ink-soft">
                  <Th>Child</Th>
                  <Th>Class</Th>
                  <Th>Date</Th>
                  <Th>Mark</Th>
                  <Th>Evidence</Th>
                  <Th><span className="sr-only">Action</span></Th>
                </Tr>
              </Thead>
              <Tbody>
                {firstRows(needPerson, shownPeople).map((g) => (
                  <Tr key={g.kind + g.session_id + g.student_id}>
                    <Td>{g.student_name}</Td>
                    <Td>{g.class_name ?? "-"}</Td>
                    <Td className="whitespace-nowrap tabular-nums">{dayWords(g.lesson_date)}</Td>
                    <Td>{g.current_status ?? "None"}</Td>
                    <Td>
                      {GAP_LABEL[g.kind]}
                      {g.summary && <div className="text-hec-ink-soft">{g.summary}</div>}
                    </Td>
                    <Td className="text-right">{markButton(g)}</Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </div>
          <RowList className="sm:hidden">
            {firstRows(needPerson, shownPeople).map((g) => (
              <RowItem
                key={g.kind + g.session_id + g.student_id}
                title={g.student_name}
                description={`${g.class_name ?? "-"} · ${dayWords(g.lesson_date)}`}
                fields={[
                  { label: "Mark", value: g.current_status ?? "None" },
                  {
                    label: "Evidence",
                    value: (
                      <>
                        {GAP_LABEL[g.kind]}
                        {g.summary && <span className="block text-hec-ink-soft">{g.summary}</span>}
                      </>
                    ),
                  },
                ]}
                actions={markButton(g)}
              />
            ))}
          </RowList>
        </div>
      )}

      {needPerson.length > shownPeople && (
        <Button variant="ghost" size="sm" className="min-h-hec-target" onClick={() => setShownPeople((n) => n + 50)}>
          Show more ({needPerson.length - shownPeople} left)
        </Button>
      )}

      {grouped.no_mark_no_proof.length > 0 && (
        <div className="text-hec-small">
          <Button variant="ghost" size="sm" className="min-h-hec-target" aria-expanded={showNoProof} onClick={() => setShowNoProof((v) => !v)}>
            {showNoProof ? "Hide" : "Show"} the {grouped.no_mark_no_proof.length} lessons with no mark and no proof
          </Button>
          {showNoProof && (
            <ul className="mt-2 space-y-1 text-hec-ink-soft">
              {firstRows(grouped.no_mark_no_proof, shownNoProof).map((g) => (
                <li key={g.session_id + g.student_id}>
                  {g.student_name}, {g.class_name ?? "class"}, {dayWords(g.lesson_date)}
                </li>
              ))}
              {grouped.no_mark_no_proof.length > shownNoProof && (
                <li>
                  <Button variant="ghost" size="sm" className="min-h-hec-target" onClick={() => setShownNoProof((n) => n + 50)}>
                    Show more ({grouped.no_mark_no_proof.length - shownNoProof} left)
                  </Button>
                </li>
              )}
            </ul>
          )}
        </div>
      )}

      {fixable > 0 && (
        <div className="space-y-8">
          <Step n={1} title="Check what would be filled in">
            <p className="text-hec-small text-hec-ink-soft">
              This only looks: it works out which marks the proof would add or correct and changes nothing.
            </p>
            {!plan && (
              <Button onClick={preview} disabled={busy !== null} variant="outline" className="min-h-hec-target w-full gap-2 sm:w-auto">
                {busy === "apply" && <Loader2 aria-hidden className="h-4 w-4 motion-safe:animate-spin" />}
                Check what proof would fill in
              </Button>
            )}
            {plan && (
              <div className="space-y-3 rounded-hec-md border border-hec-line bg-hec-sunken p-4 text-hec-small">
                <p>
                  This would add {plan.inserted} {plan.inserted === 1 ? "mark" : "marks"} and correct {plan.corrected}.
                  {plan.left_for_admin > 0 && ` ${plan.left_for_admin} would be left for you to check.`} Marks a person made
                  are never changed.
                </p>
                <Button variant="ghost" className="min-h-hec-target" onClick={() => setPlan(null)} disabled={busy !== null}>Discard this check</Button>
              </div>
            )}
          </Step>

          {plan && (
            <Step n={2} title="Fill in the marks">
              <p className="text-hec-small text-hec-ink-soft">Nothing is changed until you confirm.</p>
              <Button className="min-h-hec-target w-full sm:w-auto" onClick={() => setConfirming(true)} disabled={busy !== null || (plan.inserted + plan.corrected === 0)}>
                {fillLabel} {plan.inserted + plan.corrected === 1 ? "mark" : "marks"}
              </Button>
              <ConfirmApply
                open={confirming}
                onOpenChange={setConfirming}
                title={`${fillLabel} ${plan.inserted + plan.corrected === 1 ? "mark" : "marks"} from proof?`}
                description={
                  <>
                    <p>
                      {plan.inserted} {plan.inserted === 1 ? "mark is" : "marks are"} added and {plan.corrected} corrected, where the
                      proof shows the child was in the lesson. Marks a person made are never changed.
                    </p>
                    <p>A lesson with a mark is billed, so the bills of the months it touches need refreshing afterwards.</p>
                  </>
                }
                keepLabel="Do not fill in"
                actionLabel={`${fillLabel} ${plan.inserted + plan.corrected === 1 ? "mark" : "marks"}`}
                busyLabel="Filling in..."
                onConfirm={apply}
              />
            </Step>
          )}
        </div>
      )}

      {done && (
        <Notice tone="success">
          <p className="font-medium">Done: {done.inserted} marks added, {done.corrected} corrected.</p>
          {months.length > 0 ? (
            <>
              <p>The bills for these months need refreshing so they count the new marks: {months.map(monthWords).join(", ")}.</p>
              <div className="flex flex-wrap gap-2 pt-1">
                {months.filter((m) => m === current || m === previous).map((m) => (
                  <Button key={m} size="sm" variant="outline" className="min-h-hec-target gap-2" disabled={busy !== null} onClick={() => refreshMonth(m)}>
                    {busy === "month" + m ? <Loader2 aria-hidden className="h-4 w-4 motion-safe:animate-spin" /> : <RefreshCw aria-hidden className="h-4 w-4" />}
                    Refresh bills for {monthWords(m)}
                  </Button>
                ))}
              </div>
              {months.some((m) => m !== current && m !== previous) && (
                <p className="text-hec-ink-soft">
                  Earlier months are not refreshed automatically. Recalculate those children one by one
                  (Automation &gt; Manual Tuition Recalculation).
                </p>
              )}
            </>
          ) : (
            <p>No bills are affected.</p>
          )}
        </Notice>
      )}
    </div>,
    rangeControl,
  );
}

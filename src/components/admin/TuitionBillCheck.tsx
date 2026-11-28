import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  ErrorState, RowItem, RowList, Section, SkeletonRows, Table, Tbody, Td, TdNum, Th, Thead, Tr,
} from "@/components/aurelia";
import { ConfirmApply, Notice, Step } from "@/components/admin/reports/checkParts";
import { dayjs } from "@/lib/date";
import { toast } from "sonner";
import { Loader2, RefreshCw } from "lucide-react";
import { formatVND } from "@/lib/money";
import { fetchBillGaps, fetchBillRun } from "@/hooks/useCheckProblems";
import { heldBillMessages, wrongBills, type BillGap as Gap } from "@/lib/checkProblems";

/**
 * Does every child with lessons this month have a bill, and does it match the
 * register? Reads public.tuition_bill_gaps (20261123090000) - the database lists,
 * this screen only shows - and the last run of refresh-month-bills, which saves
 * the bills every hour. November 2026 had seven children with no bill or a bill
 * of 0 and nothing said so; this card is that something.
 */
const vnd = (n: number | null | undefined) => (n == null ? "-" : formatVND(n));
const PROBLEM: Record<Gap["problem"], string> = {
  missing: "No bill",
  zero: "Bill is 0",
  differs: "Bill does not match the register",
};

export function TuitionBillCheck({ month }: { month: string }) {
  const queryClient = useQueryClient();
  const [running, setRunning] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const current = dayjs().tz().format("YYYY-MM");
  const previous = dayjs().tz().subtract(1, "month").format("YYYY-MM");
  const canRecalculate = month === current || month === previous;
  const future = month > current;
  // What a person reads; `month` itself stays the key in every call and query.
  const monthLabel = dayjs(`${month}-01`).format("MMMM YYYY");

  const gaps = useQuery({
    queryKey: ["tuition-bill-gaps", month],
    enabled: !future,
    queryFn: () => fetchBillGaps(month),
  });

  const lastRun = useQuery({
    queryKey: ["tuition-bill-check-run", month],
    enabled: !future,
    queryFn: () => fetchBillRun(month),
  });

  const recalculate = async () => {
    setRunning(true);
    try {
      const { data, error } = await supabase.functions.invoke("refresh-month-bills", { body: { month } });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const r = data?.months?.[0];
      const failed = r?.failed?.length ?? 0;
      const held = r?.held?.length ?? 0;
      const priced = r?.priced?.length ?? 0;
      const open = (r?.still_open?.length ?? 0) - held - priced;
      if (!failed && open <= 0 && !held && priced) toast.success(`Saved ${r?.recalculated ?? 0} bill(s). ${priced} had lessons with no mark, charged as before.`);
      else if (!failed && open <= 0 && !held) toast.success(`Saved ${r?.recalculated ?? 0} bill(s). Every bill now matches the register.`);
      else if (!failed && open <= 0) toast.info(`Saved ${r?.recalculated ?? 0} bill(s). ${held} ${held === 1 ? "bill is" : "bills are"} held: lessons have no mark in the register.`);
      else toast.warning(`Saved ${r?.recalculated ?? 0} bill(s); ${Math.max(open, 0)} still need attention${held ? `, ${held} held` : ""}${failed ? `, ${failed} failed` : ""}.`);
    } catch (e: any) {
      toast.error(e?.message || "The bills could not be recalculated");
    } finally {
      setRunning(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["tuition-bill-gaps", month] }),
        queryClient.invalidateQueries({ queryKey: ["tuition-bill-check-run", month] }),
        queryClient.invalidateQueries({ queryKey: ["admin-tuition-list"] }),
      ]);
    }
  };

  if (future) return null;

  const shell = (body: ReactNode) => (
    <Section
      title="Bills against the register"
      description="Checks that every child with lessons this month has a saved bill and that it matches the register. The database lists the gaps; this screen only shows them."
    >
      {body}
    </Section>
  );

  if (gaps.isError) {
    const msg = String((gaps.error as any)?.message ?? "");
    const notInstalled = /tuition_bill_gaps|PGRST202|schema cache/i.test(msg) || (gaps.error as any)?.code === "PGRST202";
    return shell(
      notInstalled ? (
        <Notice tone="warn" alert>
          <p>The bill check is not installed yet: migration 20261123090000_tuition_bill_check.sql still has to be pasted into the Supabase SQL editor.</p>
        </Notice>
      ) : (
        <ErrorState
          title="The bill check could not run"
          body={msg}
          onRetry={() => { void gaps.refetch(); }}
          retrying={gaps.isFetching}
        />
      ),
    );
  }

  const rows = gaps.data ?? [];
  const run = lastRun.data;
  const runLine = run
    ? `Last automatic check ${dayjs(run.ran_at).tz().format("D MMM HH:mm")}${run.started_by === "admin" ? " (by an admin)" : ""}: ${run.found} found, ${run.recalculated} saved${run.failed?.length ? `, ${run.failed.length} failed` : ""}.`
    : "No automatic check has run for this month yet.";

  if (gaps.isLoading) {
    return shell(<SkeletonRows rows={4} label={`Checking every bill for ${monthLabel} against the register`} />);
  }

  if (rows.length === 0) {
    return shell(
      <Notice tone="success">
        <p>Every child with lessons in {monthLabel} has a bill that matches the register.</p>
        <p className="text-hec-ink-soft">{runLine}</p>
      </Notice>,
    );
  }

  const failedById = new Map((run?.failed ?? []).map((f) => [f.student_id, f.error]));
  const heldById = heldBillMessages(run);
  const wrong = wrongBills(rows, run);
  if (wrong.length === 0) {
    // Every listed child is held: the bill stays as charged until the register is fixed.
    return shell(
      <Notice tone="warn">
        <p className="font-medium">
          {rows.length} {rows.length === 1 ? "bill has" : "bills have"} lessons with no mark in the register for {monthLabel}.
        </p>
        <ul className="list-disc space-y-1 pl-5 text-hec-ink-soft">
          {rows.map((g) => (
            <li key={g.student_id}>
              {g.full_name}: {heldById.get(g.student_id)}
            </li>
          ))}
        </ul>
        <p className="text-hec-ink-soft">{runLine}</p>
      </Notice>,
    );
  }

  const problemCell = (g: Gap) => (
    <>
      {PROBLEM[g.problem]}
      {g.confirmation_status === "confirmed" && <span className="text-hec-ink-soft"> - confirmed</span>}
      {heldById.has(g.student_id) && <div className="text-hec-warn">{heldById.get(g.student_id)}</div>}
      {failedById.has(g.student_id) && <div className="text-hec-danger">Last try: {failedById.get(g.student_id)}</div>}
    </>
  );
  const recalcLabel = `Recalculate ${wrong.length === 1 ? "this bill" : `these ${wrong.length} bills`}`;

  return shell(
    <div className="space-y-8">
      <Notice tone="danger" alert>
        <p className="font-medium">
          {wrong.length} {wrong.length === 1 ? "bill is" : "bills are"} missing or wrong for {monthLabel}
        </p>
        <p className="text-hec-ink-soft">
          These children have lessons the register says are owed for, and their saved bill is missing or does not
          match. Families see and pay the saved bill, so until it is saved they are not charged and any credit they
          paid ahead is not used. {runLine}
          {!canRecalculate && " This is an earlier month: it is never recalculated automatically. Check each child and recalculate them one by one (Automation > Manual Tuition Recalculation) if the register is right."}
        </p>
      </Notice>

      <Step n={1} title="What the check found">
        <div className="hidden sm:block">
          <Table caption={`Bills missing or wrong for ${monthLabel}`}>
            <Thead>
              <Tr className="text-left text-hec-caption uppercase tracking-wider text-hec-ink-soft">
                <Th>Child</Th>
                <Th>Problem</Th>
                <Th numeric>Lessons</Th>
                <Th numeric>Register says</Th>
                <Th numeric>Saved bill</Th>
              </Tr>
            </Thead>
            <Tbody>
              {rows.map((g) => (
                <Tr key={g.student_id}>
                  <Td>
                    {g.full_name}
                    {!g.is_active && <span className="text-hec-ink-soft"> (inactive)</span>}
                  </Td>
                  <Td>{problemCell(g)}</Td>
                  <TdNum>{g.billable_lessons}</TdNum>
                  <TdNum>{vnd(g.expected_base)}</TdNum>
                  <TdNum>{g.saved_base == null ? "none" : vnd(g.saved_base)}</TdNum>
                </Tr>
              ))}
            </Tbody>
          </Table>
        </div>
        <RowList className="sm:hidden">
          {rows.map((g) => (
            <RowItem
              key={g.student_id}
              title={
                <>
                  {g.full_name}
                  {!g.is_active && <span className="text-hec-ink-soft"> (inactive)</span>}
                </>
              }
              description={problemCell(g)}
              fields={[
                { label: "Lessons", value: g.billable_lessons, numeric: true },
                { label: "Register says", value: vnd(g.expected_base), numeric: true },
                { label: "Saved bill", value: g.saved_base == null ? "none" : vnd(g.saved_base), numeric: true },
              ]}
            />
          ))}
        </RowList>
        <p className="text-hec-caption text-hec-ink-soft">
          Amounts are before discounts (the lessons at the class fee). Recalculating applies every discount, keeps
          payments, and leaves frozen bills as they are; a confirmed bill whose figures change goes back to review.
        </p>
      </Step>

      {canRecalculate && (
        <Step n={2} title="Save the bills again">
          <p className="text-hec-small text-hec-ink-soft">
            Nothing is saved until you confirm. The list above is what it will work on.
          </p>
          <Button onClick={() => setConfirming(true)} disabled={running} className="min-h-hec-target w-full gap-2 sm:w-auto">
            {running ? <Loader2 aria-hidden className="h-4 w-4 motion-safe:animate-spin" /> : <RefreshCw aria-hidden className="h-4 w-4" />}
            {running ? "Recalculating (about 2 seconds a child)..." : recalcLabel}
          </Button>
          <ConfirmApply
            open={confirming}
            onOpenChange={setConfirming}
            title={`${recalcLabel} for ${monthLabel}?`}
            description={
              <>
                <p>
                  Each bill is worked out again from the register with every discount. Payments are kept and frozen
                  bills are left as they are.
                </p>
                <p>A confirmed bill whose figures change goes back to review.</p>
              </>
            }
            keepLabel="Keep the bills as they are"
            actionLabel={recalcLabel}
            busyLabel="Recalculating..."
            onConfirm={recalculate}
          />
        </Step>
      )}
    </div>,
  );
}

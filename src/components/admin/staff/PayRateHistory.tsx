/**
 * Pay rate, as a history rather than a single number.
 *
 * Two things an admin needs to do, which used to be the same edit and are
 * now deliberately different:
 *
 *   A RAISE, or a move between hourly and per-session from a date. Dated
 *   today or later. Months already paid keep the figures they were paid on,
 *   because calculate-payroll prices every session at the rate in force on
 *   its own date.
 *
 *   A CORRECTION - "they have always been per-session, we recorded it
 *   wrong". Dated in the past, and it re-prices everything from that date.
 *   That is the point of it, and it is also why this screen will not let it
 *   happen quietly: below the date box it names the months that already
 *   have payroll on record and would change.
 *
 * WHY BACKDATING IS ALLOWED HERE WHEN RecurringSessionsManager FORBIDS IT.
 * A backdated timetable would re-describe lessons that have already been
 * taught - it would be a claim about the past that is simply false. A
 * backdated rate is a claim about the past that may well be true, and when
 * the rate was recorded wrongly it is the only way to make the books right.
 * The two cases differ, so the two screens differ, and the warning is what
 * carries the weight here instead of a disabled input.
 */
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { History, TriangleAlert } from "lucide-react";
import { ErrorState, SkeletonRows } from "@/components/aurelia";
import { toast } from "sonner";
import { dayjs } from "@/lib/date";
import { DEFAULT_SESSION_MINUTES } from "@/lib/sessionDuration";
import { PayRateFields } from "@/components/admin/staff/PayRateFields";
import { describeRate, payRateError, payRateTypeOf, type PayRateType } from "@/lib/payRate";
import {
  byEffectiveFromDesc,
  monthsRepricedBy,
  pendingRecords,
  rateOnDate,
  recordEndsOn,
  type PayRateRecord,
} from "@/lib/payHistory";
import { useMoneyInput } from "@/components/admin/money-guard/useMoneyInput";
import { MoneyInputDialog } from "@/components/admin/money-guard/MoneyInputDialog";

export interface PayRateHistoryProps {
  staffId: string;
  staffType: "teacher" | "assistant";
  /** The staff row, used as the fallback rate and kept in step on save. */
  staff: { pay_rate_type?: string | null; hourly_rate_vnd?: number | null; per_session_rate_vnd?: number | null };
  previewMinutes?: number;
}

/** 1900-01-01 is the backfill baseline, not a date anyone chose. */
const BASELINE = "1900-01-01";
const fmt = (d: string) => (d <= BASELINE ? "From the start" : dayjs(d).format("D MMM YYYY"));

export function PayRateHistory({ staffId, staffType, staff, previewMinutes = DEFAULT_SESSION_MINUTES }: PayRateHistoryProps) {
  const queryClient = useQueryClient();
  // Captured once per render so a page left open overnight does not start
  // disagreeing with itself about what "today" means mid-edit.
  const [today] = useState(() => dayjs().format("YYYY-MM-DD"));
  const [effectiveFrom, setEffectiveFrom] = useState(today);
  const [payRateType, setPayRateType] = useState<PayRateType>(() => payRateTypeOf(staff));
  const [rate, setRate] = useState("");
  const [note, setNote] = useState("");

  const subject = staffType === "teacher" ? "teacher_id" : "assistant_id";

  const { data: records = [], isLoading: recordsLoading, isError: recordsFailed, refetch: refetchRecords, isFetching: recordsFetching } = useQuery({
    queryKey: ["staff-pay-rates", staffType, staffId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("staff_pay_rates")
        .select("id, teacher_id, assistant_id, effective_from, pay_rate_type, hourly_rate_vnd, per_session_rate_vnd, note, created_at")
        .eq(subject, staffId);
      if (error) throw error;
      return (data ?? []) as PayRateRecord[];
    },
    enabled: !!staffId,
  });

  // Which months would a backdated change actually move. Only teachers have
  // payroll_summaries rows, so for a TA the list is empty and the warning
  // below says "months from X" instead of naming them - better than naming
  // the wrong set.
  const { data: monthsOnRecord = [] } = useQuery({
    queryKey: ["payroll-months", staffId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payroll_summaries")
        .select("month")
        .eq("teacher_id", staffId);
      if (error) throw error;
      return [...new Set((data ?? []).map((r) => String(r.month).slice(0, 7)))];
    },
    enabled: !!staffId && staffType === "teacher",
  });

  const sorted = useMemo(() => [...records].sort(byEffectiveFromDesc), [records]);
  const upcoming = pendingRecords(sorted, today);
  const inForce = rateOnDate(sorted, today, staff);
  const isBackdated = effectiveFrom < today;
  const reprices = isBackdated ? monthsRepricedBy(effectiveFrom, monthsOnRecord) : [];
  const error = payRateError(payRateType, rate);

  // D4 step 3B (G-17): a rate is recorded through the checked path as the
  // signed-in admin - a plain insert, or an update of the row for the same
  // date, plus the staff row's "rate now", in one transaction. From today on
  // it is tier 0. A rate dated before lessons that were already taught asks
  // for a reason; one that reaches a closed payroll month asks for two and is
  // reviewed. (The upsert this replaces named a conflict target.)
  const saved = () => {
    toast.success(
      isBackdated
        ? `Recorded from ${fmt(effectiveFrom)} — re-run payroll for the affected months to apply it`
        : effectiveFrom === today
          ? "Pay rate updated"
          : `Saved — this takes effect on ${fmt(effectiveFrom)}`,
    );
    setRate("");
    setNote("");
    queryClient.invalidateQueries({ queryKey: ["staff-pay-rates", staffType, staffId] });
    queryClient.invalidateQueries({ queryKey: ["teachers"] });
    queryClient.invalidateQueries({ queryKey: ["teaching-assistants"] });
  };
  const money = useMoneyInput(saved);

  const save = useMutation({
    mutationFn: async () => {
      const amount = Number(rate) || 0;
      const r = await money.run({
        entity: "pay_rate",
        op: "set",
        args: {
          [subject]: staffId,
          effective_from: effectiveFrom,
          pay_rate_type: payRateType,
          hourly_rate_vnd: payRateType === "hourly" ? amount : 0,
          per_session_rate_vnd: payRateType === "per_session" ? amount : 0,
          note: note.trim() || null,
        },
      });
      if (r.status === "refused") throw new Error(r.message);
      return r;
    },
    onSuccess: (r) => {
      if (r.status === "done" && r.unchanged) toast.message("That rate is already recorded from that date");
      else if (r.status === "done") saved();
      // "dialog": the reason dialog is open; confirming it calls saved()
    },
    onError: (e: unknown) =>
      toast.error(e instanceof Error ? e.message : "Could not record the rate change"),
  });

  return (
    <div className="space-y-3">
      <div className="rounded-hec-md border border-hec-line bg-hec-sunken p-3">
        <p className="text-hec-caption text-hec-ink-soft">On right now</p>
        <p className="text-hec-small font-semibold tabular-nums text-hec-ink">{describeRate(inForce)}</p>
        {recordsFailed && (
          <p className="mt-1 text-hec-caption text-hec-ink-soft">
            From the staff record: the rate history could not be read.
          </p>
        )}
      </div>

      <PayRateFields
        payRateType={payRateType}
        onPayRateTypeChange={setPayRateType}
        rate={rate}
        onRateChange={setRate}
        previewMinutes={previewMinutes}
        idPrefix={`payhist-${staffId}`}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`payhist-from-${staffId}`} className="block">Takes effect from</Label>
          <Input
            id={`payhist-from-${staffId}`}
            type="date"
            className="text-base tabular-nums"
            value={effectiveFrom}
            onChange={(e) => setEffectiveFrom(e.target.value || today)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`payhist-note-${staffId}`} className="block">
            Why <span className="font-normal text-hec-ink-soft">(optional)</span>
          </Label>
          <Input
            id={`payhist-note-${staffId}`}
            className="text-base"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={isBackdated ? "Correcting a mis-recorded rate" : "Annual review"}
          />
        </div>
      </div>

      {isBackdated ? (
        <div className="flex gap-2 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint p-3 text-hec-small text-hec-ink">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" />
          <div className="min-w-0 space-y-1">
            <p className="font-semibold">This is backdated — it changes what past months cost.</p>
            {reprices.length > 0 ? (
              <p>
                {reprices.length} month{reprices.length === 1 ? "" : "s"} already have payroll on record and
                would be re-priced: {reprices.map((m) => dayjs(`${m}-01`).format("MMM YYYY")).join(", ")}.
                Re-run payroll for each to apply it.
              </p>
            ) : (
              <p>
                Everything from {fmt(effectiveFrom)} onwards will be re-priced the next time payroll is run for
                those months.
              </p>
            )}
            <p className="text-hec-ink-soft">
              Use this to correct a rate that was recorded wrongly. For a raise, set the date to today or later
              and nothing already paid will move.
            </p>
          </div>
        </div>
      ) : (
        <p className="text-hec-small text-hec-ink-soft">
          {effectiveFrom === today
            ? "Applies from today. Months already paid keep the rate they were paid at."
            : `Saved now, applies on ${fmt(effectiveFrom)}. Nothing changes until then.`}
        </p>
      )}

      {/* The backdating warning and the months it names are worked out from the history:
          with no history on screen they would read as harmless, so no rate is recorded then. */}
      {recordsFailed && (
        <p role="status" className="text-hec-small text-hec-ink">
          Load the history before changing the rate.
        </p>
      )}
      <Button
        onClick={() => save.mutateAsync().catch(() => {})}
        disabled={recordsLoading || recordsFailed || !rate || !!error || save.isPending}
        className="min-h-hec-target w-full"
      >
        {save.isPending ? "Saving…" : "Record rate change"}
      </Button>

      {upcoming.length > 0 && (
        <div className="rounded-hec-md border border-hec-line bg-hec-sunken p-3">
          <p className="text-hec-small font-semibold text-hec-ink">Scheduled change{upcoming.length === 1 ? "" : "s"}</p>
          {upcoming.map((r) => (
            <p key={r.id ?? r.effective_from} className="mt-1 text-hec-small tabular-nums text-hec-ink">
              <span className="font-medium">{fmt(r.effective_from)}</span> — {describeRate(r)}
              {r.note ? ` · ${r.note}` : ""}
            </p>
          ))}
          <p className="mt-1 text-hec-caption text-hec-ink-soft">Not in force yet.</p>
        </div>
      )}

      <section aria-labelledby={`payhist-title-${staffId}`}>
        <h3 id={`payhist-title-${staffId}`} className="flex items-center gap-2 text-hec-small font-semibold text-hec-ink">
          <History className="h-3.5 w-3.5 text-hec-ink-soft" aria-hidden="true" /> Rate history
        </h3>
        <p className="mb-2 text-hec-caption text-hec-ink-soft">
          For this {staffType === "teacher" ? "teacher" : "assistant"} only. Payroll prices every session at the rate in force on its own date.
        </p>
        {recordsLoading ? (
          <SkeletonRows rows={2} label="Loading the rate history" />
        ) : recordsFailed ? (
          <ErrorState
            title="The rate history could not be loaded"
            body="Nothing is shown rather than a history that may be incomplete."
            onRetry={() => { void refetchRecords(); }}
            retrying={recordsFetching}
          />
        ) : (
          <ol className="space-y-1">
            {sorted.length === 0 && <li className="text-hec-small text-hec-ink-soft">Nothing recorded yet.</li>}
            {sorted.map((r) => {
              const until = recordEndsOn(sorted, r);
              const current = !until && r.effective_from <= today;
              return (
                <li key={r.id ?? r.effective_from} className="flex flex-wrap items-start justify-between gap-2 rounded-hec-sm border border-hec-line px-3 py-2 text-hec-small text-hec-ink">
                  <div className="min-w-0">
                    <p className="font-medium tabular-nums">
                      {fmt(r.effective_from)} {until ? `– ${fmt(until)}` : "– now"}
                    </p>
                    {r.note && <p className="break-words text-hec-ink-soft">{r.note}</p>}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="whitespace-nowrap tabular-nums">{describeRate(r)}</span>
                    {current && <Badge variant="secondary">Current</Badge>}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>
      <MoneyInputDialog guard={money.guard} />
    </div>
  );
}

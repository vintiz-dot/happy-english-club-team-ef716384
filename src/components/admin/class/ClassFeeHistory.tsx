import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { formatVnd } from "@/lib/sessionGuard";
import { moneyErrorText } from "@/lib/moneyGuard";
import {
  CLASS_FEE_COPY,
  CLASS_FEE_REFUSALS,
  feeDialogIntro,
  feeMonthAllowed,
  feeMonthMin,
  feeNeedsDialog,
  feeRowsForList,
  firstOfMonth,
  nextMonth,
  parseFee,
  type FeeRow,
} from "@/lib/classFee";
import { confirmMoneyChange, previewMoneyChange, refreshMoneyChange } from "@/components/admin/money-guard/api";
import { useMoneyChange, type MoneyRequest } from "@/components/admin/money-guard/useMoneyChange";
import { MoneyGuardDialog } from "@/components/admin/money-guard/MoneyGuardDialog";
import {
  ErrorState,
  RowItem,
  RowList,
  Section,
  SkeletonRows,
  StatusBadge,
  Surface,
  Table,
  Tbody,
  Td,
  TdNum,
  Th,
  Thead,
  Tr,
} from "@/components/aurelia";
import { useIsPhone } from "./useIsPhone";

/**
 * A class's fee as a HISTORY (D4 step 2): one fee per month it changed, plus
 * the fee the class started with. Every change goes through the money guard
 * as ('class_fee', 'set' | 'remove'). The preview decides (feeNeedsDialog):
 * a new fee that reaches no bill at all is saved at once (still one recorded
 * change); every Remove, and every change that reaches a bill already worked
 * out - whatever its tier - opens the guard's dialog with those bills (and,
 * from tier 1, a reason and a tick). The wording comes from the plan, never
 * from the browser's calendar. No figure is worked out here: the tier and the
 * reached bills come from money_change_preview; the bills are worked out
 * again on the server.
 */
const feeTable = () => (supabase as any).from("class_fee_history");
const todayHanoi = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);

export default function ClassFeeHistory({ classId }: { classId: string }) {
  const queryClient = useQueryClient();
  const today = todayHanoi();
  const [month, setMonth] = useState(nextMonth(today));
  const [feeText, setFeeText] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [dialogText, setDialogText] = useState<{ title: string; intro: string; submit: string; done: string } | null>(null);

  const history = useQuery({
    queryKey: ["class-fee-history", classId],
    queryFn: async () => {
      const { data, error } = await feeTable()
        .select("effective_from, session_rate_vnd, note, created_at")
        .eq("class_id", classId)
        .order("effective_from", { ascending: true });
      if (error) {
        const missing = error.code === "42P01" || error.code === "PGRST205";
        return { rows: [] as FeeRow[], missing, failed: !missing };
      }
      return { rows: (data ?? []) as FeeRow[], missing: false, failed: false };
    },
  });

  // The box's earliest month: the class's first lesson or creation (decision 7).
  const bounds = useQuery({
    queryKey: ["class-fee-min", classId],
    queryFn: async () => {
      const [c, s] = await Promise.all([
        supabase.from("classes").select("created_at").eq("id", classId).maybeSingle(),
        supabase.from("sessions").select("date").eq("class_id", classId).order("date", { ascending: true }).limit(1),
      ]);
      return feeMonthMin((c.data as any)?.created_at ?? null, (s.data as any)?.[0]?.date ?? null);
    },
  });
  const minMonth = bounds.data ?? "2000-01";

  const afterChange = (text: string) => {
    setMessage(text);
    queryClient.invalidateQueries({ queryKey: ["class-fee-history", classId] });
    queryClient.invalidateQueries({ queryKey: ["class", classId] });
    queryClient.invalidateQueries({ queryKey: ["classes"] });
    // Round 3 (ruling M1a): with every ["classes"] refresh in the class workspace.
    queryClient.invalidateQueries({ queryKey: ["class-enrolled-today", classId] });
  };

  const guard = useMoneyChange(() => {
    if (dialogText) {
      afterChange(dialogText.done);
      toast.success(dialogText.done);
    }
    setFeeText("");
    setNote("");
  });

  const refusal = (code: string | null | undefined, kind?: string | null, fallback?: string) =>
    (code && CLASS_FEE_REFUSALS[code]) || (kind && CLASS_FEE_REFUSALS[kind]) || moneyErrorText(code, kind, fallback);

  const loadNames = async (ids: string[]) => {
    if (!ids.length) return;
    const { data } = await supabase.from("students").select("id, full_name").in("id", ids);
    setNames(Object.fromEntries((data ?? []).map((s: any) => [s.id, s.full_name])));
  };

  /** Preview; straight through only when the plan reaches no bill at all (feeNeedsDialog); else the dialog. */
  const run = async (req: MoneyRequest, text: { title: string; submit: string; done: string }) => {
    setBusy(true);
    setMessage(null);
    try {
      const p = await previewMoneyChange(req.entity, req.op, req.args);
      if ("error" in p) {
        setMessage(refusal(p.error.code, p.error.kind, p.error.message));
        return;
      }
      const plan: any = p.plan;
      if (!plan.allowed) {
        setMessage(refusal(plan.refuse_code));
        return;
      }
      if (!feeNeedsDialog(req.op, plan)) {
        const r = await confirmMoneyChange(req.entity, req.op, req.args, { reason: null, token: plan.token, confirm: false, correction_reason: null });
        if ("error" in r) {
          setMessage(refusal(r.error.code, r.error.kind, r.error.message));
          return;
        }
        let done = `${text.done} ${CLASS_FEE_COPY.noBillReached}`;
        if (r.result?.override_id && Array.isArray(r.result?.refresh_pairs) && r.result.refresh_pairs.length > 0) {
          const t = await refreshMoneyChange(r.result.override_id);
          done += ` ${"tuition" in t && t.tuition?.status === "refreshed" ? CLASS_FEE_COPY.refreshed : CLASS_FEE_COPY.refreshPartial}`;
        }
        afterChange(done);
        toast.success(done);
        setFeeText("");
        setNote("");
        return;
      }
      await loadNames(Array.isArray(plan.student_ids) ? plan.student_ids : []);
      setDialogText({ ...text, intro: feeDialogIntro(plan, formatVnd) });
      guard.open(req, plan);
    } finally {
      setBusy(false);
    }
  };

  const fee = parseFee(feeText);
  const canSave = !busy && feeMonthAllowed(month, minMonth) && fee !== null && !history.data?.missing;

  const save = () => {
    if (fee === null) return;
    if (!feeMonthAllowed(month, minMonth)) {
      setMessage(CLASS_FEE_COPY.beforeStart(firstOfMonth(minMonth)));
      return;
    }
    const from = firstOfMonth(month);
    run(
      { entity: "class_fee", op: "set", args: { class_id: classId, effective_from: from, session_rate_vnd: fee, note: note.trim() || null } },
      { title: CLASS_FEE_COPY.setTitle, submit: CLASS_FEE_COPY.submitSet, done: CLASS_FEE_COPY.saved(from) },
    );
  };
  const remove = (effectiveFrom: string) => {
    const from = effectiveFrom.slice(0, 10);
    run(
      { entity: "class_fee", op: "remove", args: { class_id: classId, effective_from: from } },
      { title: CLASS_FEE_COPY.removeTitle, submit: CLASS_FEE_COPY.submitRemove, done: CLASS_FEE_COPY.removed(from) },
    );
  };

  const rows = feeRowsForList(history.data?.rows ?? [], today);
  const phone = useIsPhone();

  const removeButton = (r: (typeof rows)[number]) =>
    r.baseline ? null : (
      <Button
        variant="outline"
        className="min-h-hec-target"
        disabled={busy}
        onClick={() => remove(r.effective_from)}
        aria-label={`Remove the fee from ${r.from}`}
      >
        Remove this fee
      </Button>
    );

  const stateBadges = (r: (typeof rows)[number]) =>
    r.now || r.upcoming ? (
      <span className="inline-flex flex-wrap gap-2">
        {r.now ? <StatusBadge tone="success">In force now</StatusBadge> : null}
        {r.upcoming ? <StatusBadge tone="neutral">Not in force yet</StatusBadge> : null}
      </span>
    ) : null;

  return (
    <Section title={CLASS_FEE_COPY.heading} description={CLASS_FEE_COPY.explain} size="md" as="h3" divided={false}>
      <div className="space-y-6">
        {history.isLoading && <SkeletonRows rows={3} avatar={false} figure={false} label="Loading the fee history" />}
        {history.data?.missing && <p className="text-hec-small text-hec-ink-soft">{CLASS_FEE_COPY.notInstalled}</p>}
        {history.data?.failed && (
          <ErrorState
            title={CLASS_FEE_COPY.loadFailed}
            body="This is not an empty history: the fees did not arrive. Nothing was changed."
            onRetry={() => { void history.refetch(); }}
            retrying={history.isFetching}
          />
        )}

        {rows.length > 0 &&
          (phone ? (
            <RowList aria-label="Fee history">
              {rows.map((r) => (
                <RowItem
                  key={r.effective_from}
                  title={`From ${r.from}`}
                  description={r.untilNext ? `Until ${r.untilNext}` : "No end date"}
                  trailing={stateBadges(r)}
                  fields={[
                    { label: "Fee per lesson", value: <span>{formatVnd(r.session_rate_vnd)}</span>, numeric: true },
                    ...(r.note ? [{ label: "Note", value: r.note }] : []),
                  ]}
                  actions={removeButton(r)}
                />
              ))}
            </RowList>
          ) : (
            <Table caption="Fee history: one fee per month it changed">
              <Thead>
                <tr>
                  <Th>From</Th>
                  <Th>Until</Th>
                  <Th numeric>Fee per lesson</Th>
                  <Th>Status</Th>
                  <Th>Note</Th>
                  <Th><span className="sr-only">Actions</span></Th>
                </tr>
              </Thead>
              <Tbody>
                {rows.map((r) => (
                  <Tr key={r.effective_from}>
                    <Td className="tabular-nums">{r.from}</Td>
                    <Td className="tabular-nums">{r.untilNext ?? "No end date"}</Td>
                    <TdNum>{formatVnd(r.session_rate_vnd)}</TdNum>
                    <Td>{stateBadges(r)}</Td>
                    <Td className="whitespace-normal break-words">{r.note ?? ""}</Td>
                    <Td>
                      <div className="flex justify-end">{removeButton(r)}</div>
                    </Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          ))}

        {!history.data?.missing && (
          <div className="space-y-4">
            <h4 className="font-display text-hec-h3 font-medium text-hec-ink">Set a new fee</h4>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor={`fee-month-${classId}`}>From the month</Label>
                <Input
                  id={`fee-month-${classId}`}
                  type="month"
                  min={minMonth}
                  value={month}
                  onChange={(e) => setMonth(e.target.value || nextMonth(today))}
                  className="min-h-hec-target tabular-nums"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`fee-amount-${classId}`}>Fee per lesson (VND)</Label>
                <Input
                  id={`fee-amount-${classId}`}
                  inputMode="numeric"
                  value={feeText}
                  onChange={(e) => setFeeText(e.target.value)}
                  placeholder="e.g. 220000"
                  className="min-h-hec-target tabular-nums"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor={`fee-note-${classId}`}>Note <span className="font-normal text-hec-ink-soft">(optional)</span></Label>
              <Input
                id={`fee-note-${classId}`}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="New term"
                maxLength={500}
                className="min-h-hec-target"
              />
            </div>
            <p className="text-hec-small text-hec-ink-soft">{CLASS_FEE_COPY.checkedFirst}</p>
            <Button onClick={save} disabled={!canSave} className="min-h-hec-target w-full sm:w-auto">
              {busy ? "Checking..." : CLASS_FEE_COPY.newFee(firstOfMonth(month))}
            </Button>
          </div>
        )}

        {message && (
          <Surface tone="sunken" padding="sm" role="status" className="whitespace-normal break-words text-hec-small text-hec-ink">
            {message}
          </Surface>
        )}

        <MoneyGuardDialog
          guard={guard}
          names={names}
          title={dialogText?.title}
          intro={dialogText?.intro}
          submitLabel={dialogText?.submit}
        />
      </div>
    </Section>
  );
}

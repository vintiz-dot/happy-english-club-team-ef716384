import { Fragment, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { RowItem, RowList, Section, Table, Tbody, Td, TdNum, Th, Thead, Tr } from "@/components/aurelia";
import { ConfirmApply, Notice, Step } from "@/components/admin/reports/checkParts";
import { dayjs } from "@/lib/date";
import { formatVND } from "@/lib/money";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { heldRows, heldTotals, monthsBefore, sortHeldRows, type HeldBillRow } from "@/lib/closedMonthChanges";
import { approveClosedBill } from "@/components/admin/reports/approveClosedBill";

/**
 * Closed months whose bill no longer matches today's pricing (Reports > Checks).
 *
 * A closed month's saved bill never changes on its own: calculate-tuition keeps
 * it and answers `held` (supabase/functions/_lib/past-month-hold.ts). This card
 * asks calculate-tuition-bulk, which saves nothing, about every closed month
 * that has bills, lists the held ones with both sets of figures, and lets an
 * admin approve one at a time with a reason. Approving calls calculate-tuition
 * with force + reason, which records who and why on the bill. Not approving is
 * the default and needs no click: the bill stays as charged.
 */
const BULK_CHUNK = 200;

const MARK_WORD: Record<string, string> = { excused: "Excused", cancelled: "Cancelled", free: "No charge" };

const CAP = "text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft";
const CHIP = "rounded-hec-sm border border-hec-line px-1.5 py-0.5 text-hec-caption tabular-nums";

/**
 * One held bill, opened: the saved bill beside today's pricing, two columns from `md`, stacked on a
 * phone. Every figure is the function's (`held.changes`), shown as given.
 */
function WhatChanged({ row }: { row: HeldBillRow }) {
  const c = row.changes;
  if (!c) {
    return (
      <p className="text-hec-small text-hec-ink-soft">
        The breakdown is not available for this bill yet. Check again in a minute.
      </p>
    );
  }
  const day = (d: string) => dayjs(d).format("D MMM");
  return (
    <div className="space-y-4 text-hec-small text-hec-ink">
      <div>
        <div className="font-medium">Why the figure differs</div>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          {c.reasons.map((r, i) => (
            <li key={i}>{r}</li>
          ))}
        </ul>
      </div>

      {c.classes.map((cl, i) => (
        <div key={`${cl.class_id ?? cl.class_name}-${i}`} className="rounded-hec-md border border-hec-line bg-hec-surface p-4">
          <div className="font-medium">{cl.class_name}</div>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <div>
              <div className={CAP}>Charged</div>
              {cl.charged ? (
                <div className="tabular-nums">
                  {cl.charged.lessons} lesson{cl.charged.lessons === 1 ? "" : "s"} at <span className="whitespace-nowrap">{formatVND(cl.charged.rate_vnd)}</span> ={" "}
                  <span className="whitespace-nowrap">{formatVND(cl.charged.amount_vnd)}</span>
                  {cl.charged.net_amount_vnd !== cl.charged.amount_vnd && (
                    <div className="text-hec-ink-soft">
                      <span className="whitespace-nowrap">{formatVND(cl.charged.net_amount_vnd)}</span> after the enrolment's own discount
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-hec-ink-soft">
                  {c.has_saved_lines ? "Not on the saved bill." : "The saved bill lists no classes."}
                </div>
              )}
            </div>
            <div>
              <div className={CAP}>Today's pricing</div>
              {cl.today ? (
                <div className="tabular-nums">
                  {cl.today.prices.length === 0 && <div>No lesson is billed.</div>}
                  {cl.today.prices.map((p, j) => (
                    <div key={j}>
                      {p.lessons} lesson{p.lessons === 1 ? "" : "s"} at <span className="whitespace-nowrap">{formatVND(p.price_vnd)}</span>
                      {p.custom_rate && (
                        <span className="text-hec-ink-soft"> (custom rate; class fee <span className="whitespace-nowrap">{formatVND(p.class_fee_vnd)}</span>)</span>
                      )}
                    </div>
                  ))}
                  {cl.today.prices.length > 0 && <div>= <span className="whitespace-nowrap">{formatVND(cl.today.amount_vnd)}</span></div>}
                  {cl.today.net_amount_vnd !== cl.today.amount_vnd && (
                    <div className="text-hec-ink-soft">
                      <span className="whitespace-nowrap">{formatVND(cl.today.net_amount_vnd)}</span> after the enrolment's own discount
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-hec-ink-soft">No lesson of this class is inside the enrolment for this month.</div>
              )}
            </div>
          </div>
          {cl.today && (cl.today.billed.length > 0 || cl.today.not_billed.length > 0) && (
            <div className="mt-3 space-y-2">
              {cl.today.billed.length > 0 && (
                <div>
                  <div className="text-hec-caption text-hec-ink-soft">Lessons billed today</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {cl.today.billed.map((l, j) => (
                      <span
                        key={j}
                        className={`${CHIP} ${l.held && !l.mark ? "border-hec-warn/30 bg-hec-warn-tint text-hec-ink" : "text-hec-ink"}`}
                      >
                        {day(l.date)} {l.mark ?? (l.held ? "no mark" : "coming")}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {cl.today.not_billed.length > 0 && (
                <div>
                  <div className="text-hec-caption text-hec-ink-soft">Not billed today</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {cl.today.not_billed.map((l, j) => (
                      <span key={j} className={`${CHIP} text-hec-ink-soft`}>
                        {day(l.date)} {MARK_WORD[l.state] ?? l.state}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ))}

      <div className="rounded-hec-md border border-hec-line bg-hec-surface p-4">
        <div className="font-medium">Discounts</div>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          <div>
            <div className={CAP}>Charged</div>
            <div className="tabular-nums"><span className="whitespace-nowrap">{formatVND(c.discounts.charged_total_vnd)}</span> taken off</div>
            {c.discounts.charged_names.length > 0 ? (
              <div className="text-hec-ink-soft">
                {c.discounts.charged_names.join(", ")} (the bill saved the names and the total, not each amount)
              </div>
            ) : (
              c.discounts.charged_total_vnd > 0 && (
                <div className="text-hec-ink-soft">The saved bill does not name its discounts.</div>
              )
            )}
          </div>
          <div>
            <div className={CAP}>Today's pricing</div>
            <div className="tabular-nums"><span className="whitespace-nowrap">{formatVND(c.discounts.today_total_vnd)}</span> taken off</div>
            {c.discounts.today.map((d, j) => (
              <div key={j} className="tabular-nums text-hec-ink-soft">
                {d.name}
                {d.type === "percent" ? ` ${d.value}%` : ""}
                {d.class_name ? ` on ${d.class_name}` : ""}: <span className="whitespace-nowrap">{formatVND(d.amount_vnd)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="tabular-nums">
          <span className="text-hec-ink-soft">Charged: </span>
          <span className="whitespace-nowrap">{formatVND(c.charged.base_vnd)}</span> of lessons, less <span className="whitespace-nowrap">{formatVND(c.charged.discount_vnd)}</span> = <span className="whitespace-nowrap">{formatVND(c.charged.total_vnd)}</span>
        </div>
        <div className="tabular-nums">
          <span className="text-hec-ink-soft">Today: </span>
          <span className="whitespace-nowrap">{formatVND(c.today.base_vnd)}</span> of lessons, less <span className="whitespace-nowrap">{formatVND(c.today.discount_vnd)}</span> = <span className="whitespace-nowrap">{formatVND(c.today.total_vnd)}</span>
        </div>
      </div>
    </div>
  );
}

export function ClosedMonthChanges() {
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<HeldBillRow[] | null>(null);
  const [checking, setChecking] = useState(false);
  const [progress, setProgress] = useState("");
  const [reason, setReason] = useState("");
  const [approving, setApproving] = useState<string | null>(null);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [confirmRow, setConfirmRow] = useState<HeldBillRow | null>(null);
  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const check = async () => {
    setChecking(true);
    setProgress("Reading the bills...");
    try {
      const current = dayjs().tz().format("YYYY-MM");
      // Every unfrozen bill of an earlier month, a page at a time.
      const bills: Array<{ student_id: string; month: string }> = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase
          .from("invoices")
          .select("id, student_id, month")
          .lt("month", current)
          .eq("tuition_frozen", false)
          .order("id", { ascending: true })
          .range(from, from + 999);
        if (error) throw error;
        bills.push(...(data ?? []));
        if (!data || data.length < 1000) break;
      }
      if (bills.length === 0) {
        setRows([]);
        setCheckedAt(dayjs().tz().format("D MMM HH:mm"));
        return;
      }
      const byMonth = new Map<string, string[]>();
      for (const b of bills) byMonth.set(b.month, [...(byMonth.get(b.month) ?? []), b.student_id]);
      const first = [...byMonth.keys()].sort()[0];
      const months = monthsBefore(first, current).filter((m) => byMonth.has(m));

      const ids = [...new Set(bills.map((b) => b.student_id))];
      const names = new Map<string, string>();
      for (let i = 0; i < ids.length; i += 200) {
        const { data, error } = await supabase.from("students").select("id, full_name").in("id", ids.slice(i, i + 200));
        if (error) throw error;
        for (const s of data ?? []) names.set(s.id, s.full_name);
      }

      const found: HeldBillRow[] = [];
      const failed: string[] = [];
      for (const [i, month] of months.entries()) {
        setProgress(`Checking ${dayjs(`${month}-01`).format("MMMM YYYY")} (${i + 1} of ${months.length})...`);
        const students = [...new Set(byMonth.get(month) ?? [])];
        for (let j = 0; j < students.length; j += BULK_CHUNK) {
          const { data, error } = await supabase.functions.invoke("calculate-tuition-bulk", {
            body: { studentIds: students.slice(j, j + BULK_CHUNK), month },
          });
          if (error || !Array.isArray(data?.results)) {
            failed.push(month);
            continue;
          }
          found.push(...heldRows(data.results, month, names));
        }
      }
      setRows(sortHeldRows(found));
      setCheckedAt(dayjs().tz().format("D MMM HH:mm"));
      if (failed.length > 0) toast.warning(`Could not check ${[...new Set(failed)].join(", ")}. Check again.`);
    } catch (e: any) {
      toast.error(e?.message || "Could not check the closed months");
    } finally {
      setChecking(false);
      setProgress("");
    }
  };

  const approve = async (row: HeldBillRow) => {
    const why = reason.trim();
    if (why.length < 3) {
      toast.error("Write why the bill should change");
      return;
    }
    const key = `${row.studentId}|${row.month}`;
    setApproving(key);
    try {
      const r = await approveClosedBill(row, why);
      if (!r.changed) toast.info(r.message);
      else toast.success(`${row.name}, ${dayjs(`${row.month}-01`).format("MMMM YYYY")}: now ${formatVND(r.total)}`);
      setRows((prev) => (prev ?? []).filter((r) => `${r.studentId}|${r.month}` !== key));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-tuition-list"] }),
        queryClient.invalidateQueries({ queryKey: ["closed-bill-verdicts"] }),
      ]);
    } catch (e: any) {
      toast.error(e?.message || "The bill was not changed");
    } finally {
      setApproving(null);
    }
  };

  const totals = heldTotals(rows ?? []);
  const monthWord = (r: HeldBillRow) => dayjs(`${r.month}-01`).format("MMMM YYYY");
  const diffText = (r: HeldBillRow) => `${r.difference > 0 ? "+" : "-"}${formatVND(Math.abs(r.difference))}`;
  const detailId = (key: string, phone = false) => `closed-change-${phone ? "phone-" : ""}${key.replace(/[^a-zA-Z0-9]/g, "-")}`;

  return (
    <Section
      title="Closed months that price differently now"
      description="A closed month keeps the bill it was charged. When the register, a discount or the pricing rules would give another figure today, the bill is held as charged and listed here."
    >
      <div className="space-y-8">
        <Step n={1} title="Check the closed months (changes nothing)">
          <p className="text-hec-small text-hec-ink-soft">
            This reads every closed month's bills and asks the calculator what it would charge today. It saves nothing.
            Leaving a line alone keeps the bill as it is.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <Button onClick={check} disabled={checking} variant="outline" className="min-h-hec-target gap-2">
              {checking && <Loader2 aria-hidden className="h-4 w-4 motion-safe:animate-spin" />}
              {checking ? progress || "Checking..." : rows === null ? "Check the closed months" : "Check again"}
            </Button>
            {rows !== null && !checking && (
              <span role="status" className="text-hec-small text-hec-ink-soft">
                {rows.length === 0
                  ? `Checked ${checkedAt}: every closed month matches its bill.`
                  : `Checked ${checkedAt}: ${totals.bills} bill(s). Approving all would charge ${formatVND(totals.up)} more and ${formatVND(totals.down)} less.`}
              </span>
            )}
          </div>
        </Step>

        {rows !== null && rows.length > 0 && (
          <Step n={2} title="Approve a bill, one at a time">
            <Notice tone="warn">
              <p>
                Approve a line only if the new figure is what the family should be charged. The payment already recorded
                stays, and the difference becomes credit or a balance owed. "What changed" on a line shows the lessons, the
                lesson price (custom rates included) and the discounts, as charged and as priced today.
              </p>
            </Notice>
            <div className="max-w-xl space-y-2">
              <label htmlFor="closed-month-reason" className="text-hec-small font-medium text-hec-ink">
                Why should the bill change? (recorded on each bill you approve)
              </label>
              <Textarea
                id="closed-month-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Write the reason"
              />
            </div>

            <div className="hidden sm:block">
              <Table caption="Closed-month bills held as charged">
                <Thead>
                  <Tr className="text-left text-hec-caption uppercase tracking-wider text-hec-ink-soft">
                    <Th>Student</Th>
                    <Th>Month</Th>
                    <Th numeric>Charged</Th>
                    <Th numeric>Recorded</Th>
                    <Th numeric>Today's pricing</Th>
                    <Th numeric>Difference</Th>
                    <Th><span className="sr-only">Actions</span></Th>
                  </Tr>
                </Thead>
                <Tbody>
                  {rows.map((r) => {
                    const key = `${r.studentId}|${r.month}`;
                    return (
                      <Fragment key={key}>
                        <Tr>
                          <Td className="font-medium">{r.name}</Td>
                          <Td className="whitespace-nowrap">{monthWord(r)}</Td>
                          <TdNum>{formatVND(r.savedTotal)}</TdNum>
                          <TdNum>{formatVND(r.paid)}</TdNum>
                          <TdNum>{formatVND(r.newTotal)}</TdNum>
                          <TdNum>{diffText(r)}</TdNum>
                          <Td className="whitespace-nowrap text-right">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="min-h-hec-target"
                              aria-expanded={open.has(key)}
                              aria-controls={detailId(key)}
                              onClick={() => toggle(key)}
                            >
                              {open.has(key) ? "Hide" : "What changed"}
                              <span className="sr-only"> for {r.name}, {monthWord(r)}</span>
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="min-h-hec-target"
                              disabled={approving !== null || reason.trim().length < 3}
                              onClick={() => setConfirmRow(r)}
                            >
                              {approving === key ? "Saving..." : "Approve"}
                              <span className="sr-only"> {r.name}, {monthWord(r)}</span>
                            </Button>
                          </Td>
                        </Tr>
                        {open.has(key) && (
                          <Tr>
                            <Td colSpan={7} className="bg-hec-sunken" id={detailId(key)}>
                              <WhatChanged row={r} />
                            </Td>
                          </Tr>
                        )}
                      </Fragment>
                    );
                  })}
                </Tbody>
              </Table>
            </div>

            <RowList className="sm:hidden">
              {rows.map((r) => {
                const key = `${r.studentId}|${r.month}`;
                return (
                  <RowItem
                    key={key}
                    title={r.name}
                    description={monthWord(r)}
                    trailing={diffText(r)}
                    fields={[
                      { label: "Charged", value: formatVND(r.savedTotal), numeric: true },
                      { label: "Recorded", value: formatVND(r.paid), numeric: true },
                      { label: "Today's pricing", value: formatVND(r.newTotal), numeric: true },
                    ]}
                    actions={
                      <>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="min-h-hec-target"
                          aria-expanded={open.has(key)}
                          aria-controls={detailId(key, true)}
                          onClick={() => toggle(key)}
                        >
                          {open.has(key) ? "Hide" : "What changed"}
                          <span className="sr-only"> for {r.name}, {monthWord(r)}</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="min-h-hec-target"
                          disabled={approving !== null || reason.trim().length < 3}
                          onClick={() => setConfirmRow(r)}
                        >
                          {approving === key ? "Saving..." : "Approve"}
                          <span className="sr-only"> {r.name}, {monthWord(r)}</span>
                        </Button>
                      </>
                    }
                  />
                );
              })}
            </RowList>
            {rows.some((r) => open.has(`${r.studentId}|${r.month}`)) && (
              <div className="space-y-4 sm:hidden">
                {rows
                  .filter((r) => open.has(`${r.studentId}|${r.month}`))
                  .map((r) => {
                    const key = `${r.studentId}|${r.month}`;
                    return (
                      <div key={key} id={detailId(key, true)} className="space-y-2 rounded-hec-md bg-hec-sunken p-4">
                        <div className="font-medium text-hec-ink">{r.name}, {monthWord(r)}</div>
                        <WhatChanged row={r} />
                      </div>
                    );
                  })}
              </div>
            )}

            <ConfirmApply
              open={confirmRow !== null}
              onOpenChange={(o) => {
                if (!o) setConfirmRow(null);
              }}
              title={confirmRow ? `Charge ${confirmRow.name} ${formatVND(confirmRow.newTotal)} for ${monthWord(confirmRow)}?` : "Change this bill?"}
              description={
                confirmRow ? (
                  <>
                    <p>
                      The closed bill changes from <span className="whitespace-nowrap">{formatVND(confirmRow.savedTotal)}</span> to <span className="whitespace-nowrap">{formatVND(confirmRow.newTotal)}</span> ({diffText(confirmRow)}).
                      The <span className="whitespace-nowrap">{formatVND(confirmRow.paid)}</span> already recorded stays; the difference becomes credit or a balance owed.
                    </p>
                    <p>Your reason is recorded on the bill with your name: "{reason.trim()}".</p>
                  </>
                ) : (
                  ""
                )
              }
              keepLabel="Keep the bill as charged"
              actionLabel="Change the bill"
              busyLabel="Saving..."
              onConfirm={() => (confirmRow ? approve(confirmRow) : undefined)}
            />
          </Step>
        )}
      </div>
    </Section>
  );
}

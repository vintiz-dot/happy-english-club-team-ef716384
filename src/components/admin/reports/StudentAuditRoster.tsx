/**
 * Every student's account on one screen, one line each.
 *
 * The point of the condensed row is triage: you should be able to find
 * the family that owes money, or the one that has quietly built up
 * credit, without opening anything. Only when a row is worth a closer
 * look does it unfold into the full audit — and only then does it cost
 * a query, because the per-student history is expensive and almost all
 * of it is never asked for.
 *
 * The roster itself is built from `invoices` alone, read in bulk. That
 * is a deliberate choice over calling the tuition engine per student:
 * `calculate-tuition` WRITES the invoice row it returns, so fanning it
 * across a roster would have this screen silently rewriting the data it
 * claims to be reporting. A report must not move what it measures.
 *
 * The cost of that choice, stated plainly in the UI: a month that has
 * never been calculated has no invoice row and so is invisible here.
 */
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState, ErrorState, FilterBar, Section, SkeletonRows, StatusBadge } from "@/components/aurelia";
import { formatVND } from "@/lib/money";
import { dayjs } from "@/lib/date";
import { cn } from "@/lib/utils";
import { StudentAuditPanel } from "./StudentAuditPanel";
import type { StudentAudit } from "@/hooks/useStudentAudit";

interface RosterRow {
  id: string;
  name: string;
  isActive: boolean;
  classes: string[];
  charged: number;
  paid: number;
  balance: number;
  months: number;
  lastMonth: string | null;
}

type SortKey = "name" | "balance" | "charged" | "paid";

function useRoster() {
  return useQuery<RosterRow[]>({
    queryKey: ["audit-roster"],
    staleTime: 2 * 60 * 1000,
    queryFn: async () => {
      const [studentsRes, invoicesRes, enrollmentsRes] = await Promise.all([
        supabase.from("students").select("id, full_name, is_active").order("full_name"),
        // Every invoice, every month. One query rather than one per
        // student: a waterfall over a few hundred students is what made
        // the old finance screens slow.
        supabase.from("invoices").select("student_id, month, total_amount, recorded_payment"),
        supabase.from("enrollments").select("student_id, classes(name)"),
      ]);

      if (studentsRes.error) throw studentsRes.error;
      if (invoicesRes.error) throw invoicesRes.error;

      const classesByStudent = new Map<string, string[]>();
      for (const e of enrollmentsRes.data ?? []) {
        const name = (e.classes as unknown as { name?: string } | null)?.name;
        if (!name) continue;
        const list = classesByStudent.get(e.student_id) ?? [];
        if (!list.includes(name)) list.push(name);
        classesByStudent.set(e.student_id, list);
      }

      interface Agg {
        charged: number;
        paid: number;
        months: number;
        lastMonth: string | null;
      }
      const agg = new Map<string, Agg>();
      for (const inv of invoicesRes.data ?? []) {
        const a = agg.get(inv.student_id) ?? { charged: 0, paid: 0, months: 0, lastMonth: null };
        a.charged += Number(inv.total_amount ?? 0);
        a.paid += Number(inv.recorded_payment ?? 0);
        a.months += 1;
        if (!a.lastMonth || inv.month > a.lastMonth) a.lastMonth = inv.month;
        agg.set(inv.student_id, a);
      }

      return (studentsRes.data ?? []).map((s) => {
        const a = agg.get(s.id);
        return {
          id: s.id,
          name: s.full_name,
          isActive: s.is_active,
          classes: classesByStudent.get(s.id) ?? [],
          charged: a?.charged ?? 0,
          paid: a?.paid ?? 0,
          balance: (a?.paid ?? 0) - (a?.charged ?? 0),
          months: a?.months ?? 0,
          lastMonth: a?.lastMonth ?? null,
        };
      });
    },
  });
}

export function StudentAuditRoster({ onPrint }: { onPrint?: (audit: StudentAudit) => void }) {
  const { data: rows, isLoading, error, refetch, isFetching } = useRoster();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("balance");
  const [show, setShow] = useState<"owing" | "active" | "all">("active");
  const [openId, setOpenId] = useState<string | null>(null);

  const visible = useMemo(() => {
    let list = rows ?? [];

    if (show === "owing") list = list.filter((r) => r.balance < 0);
    else if (show === "active") list = list.filter((r) => r.isActive);

    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.classes.some((c) => c.toLowerCase().includes(q)),
      );
    }

    return [...list].sort((a, b) => {
      switch (sort) {
        // Most negative first: the people who owe are the reason to open
        // this screen, so they should not need to be hunted for.
        case "balance":
          return a.balance - b.balance;
        case "charged":
          return b.charged - a.charged;
        case "paid":
          return b.paid - a.paid;
        default:
          return a.name.localeCompare(b.name);
      }
    });
  }, [rows, query, sort, show]);

  const owing = (rows ?? []).filter((r) => r.balance < 0);
  const totalOwed = owing.reduce((s, r) => s + r.balance, 0);

  const filtered = query !== "" || show !== "active" || sort !== "balance";
  const reset = () => {
    setQuery("");
    setShow("active");
    setSort("balance");
  };

  return (
    <Section
      title="Student accounts"
      description="One line each, in VND. Open a student for the full history: sessions billed, excused lessons, discounts, carry balances, and who recorded each payment. “Recorded” is the money recorded on the bills, opening balances included; it is not a count of cash received."
      divided={false}
      action={
        owing.length > 0 ? (
          <StatusBadge tone="danger" className="whitespace-nowrap tabular-nums">
            {owing.length} owing · {formatVND(Math.abs(totalOwed))}
          </StatusBadge>
        ) : undefined
      }
    >
      <div className="space-y-6">
        {/* -------------------------------------------------- controls */}
        <FilterBar
          query={query}
          onQueryChange={setQuery}
          searchLabel="Search a student or class"
          placeholder="Name or class"
          resultCount={!isLoading && !error ? visible.length : undefined}
          formatResultCount={(n) => `Showing ${n.toLocaleString("en-US")} of ${(rows?.length ?? 0).toLocaleString("en-US")} students`}
          onReset={filtered ? reset : undefined}
        >
          <div className="space-y-2">
            <label htmlFor="audit-roster-show" className="block text-hec-small font-medium text-hec-ink">Show</label>
            <Select value={show} onValueChange={(v) => setShow(v as typeof show)}>
              <SelectTrigger id="audit-roster-show" className="min-h-hec-target w-full sm:w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Active students</SelectItem>
                <SelectItem value="owing">Owing money</SelectItem>
                <SelectItem value="all">Everyone</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <label htmlFor="audit-roster-sort" className="block text-hec-small font-medium text-hec-ink">Sort by</label>
            <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
              <SelectTrigger id="audit-roster-sort" className="min-h-hec-target w-full sm:w-[200px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="balance">Most owed first</SelectItem>
                <SelectItem value="name">Name</SelectItem>
                <SelectItem value="charged">Most charged</SelectItem>
                <SelectItem value="paid">Most recorded</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </FilterBar>

        {isLoading ? (
          <SkeletonRows rows={6} avatar label="Loading the student accounts" />
        ) : error ? (
          <ErrorState
            title="The student accounts could not be loaded"
            body={(error as Error).message}
            onRetry={() => { void refetch(); }}
            retrying={isFetching}
          />
        ) : visible.length === 0 ? (
          filtered ? (
            <EmptyState
              kind="filtered"
              title="Nobody matches"
              body={query ? "Nobody matches that search with these filters." : "Nobody matches these filters."}
              action={<Button variant="outline" className="min-h-hec-target" onClick={reset}>Reset filters</Button>}
            />
          ) : (
            <EmptyState kind="none" title="No students to show" body="Students appear here once they have a record." />
          )
        ) : (
          <ul className="divide-y divide-hec-line rounded-hec-lg border border-hec-line bg-hec-surface shadow-hec-1">
            {visible.map((r) => {
              const open = openId === r.id;
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={`audit-${r.id}`}
                    className={cn(
                      "flex min-h-hec-target w-full items-start gap-3 px-4 py-3 text-left transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken/60 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-hec-ring",
                      open && "bg-hec-sunken/60",
                    )}
                    onClick={() => setOpenId(open ? null : r.id)}
                  >
                    {open ? (
                      <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden />
                    ) : (
                      <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden />
                    )}

                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-start gap-2">
                        <span className="min-w-0 whitespace-normal break-words hyphens-none text-balance text-hec-body font-medium text-hec-ink">{r.name}</span>
                        {!r.isActive && <StatusBadge tone="neutral" icon={null}>Inactive</StatusBadge>}
                      </span>
                      <span className="block break-words text-hec-small text-hec-ink-soft">
                        {r.classes.length > 0 ? r.classes.join(" · ") : "No class"}
                        {r.months > 0 && r.lastMonth && (
                          <> · {r.months} month{r.months === 1 ? "" : "s"} to {dayjs(`${r.lastMonth}-01`).format("MMM YYYY")}</>
                        )}
                      </span>
                    </span>

                    <span className="hidden shrink-0 text-right sm:block">
                      <span className="block text-hec-caption text-hec-ink-soft">charged</span>
                      <span className="block whitespace-nowrap text-hec-small tabular-nums text-hec-ink">{formatVND(r.charged)}</span>
                    </span>

                    <span className="hidden shrink-0 text-right md:block">
                      <span className="block text-hec-caption text-hec-ink-soft">recorded</span>
                      <span className="block whitespace-nowrap text-hec-small tabular-nums text-hec-ink">{formatVND(r.paid)}</span>
                    </span>

                    <span className="min-w-[7rem] shrink-0 text-right">
                      <span className="block text-hec-caption text-hec-ink-soft">
                        balance{r.balance < 0 ? " · owes" : r.balance > 0 ? " · credit" : ""}
                      </span>
                      <span
                        className={cn(
                          "block whitespace-nowrap text-hec-small font-semibold tabular-nums",
                          r.balance < 0 ? "text-hec-danger" : "text-hec-ink",
                        )}
                      >
                        {r.balance === 0
                          ? "0 ₫"
                          : `${r.balance > 0 ? "+" : "−"}${formatVND(Math.abs(r.balance))}`}
                      </span>
                    </span>
                  </button>

                  {open && (
                    <div id={`audit-${r.id}`} className="border-t border-hec-line bg-hec-sunken/40 px-4 py-4">
                      <StudentAuditPanel studentId={r.id} onPrint={onPrint} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {!isLoading && !error && (
          <p className="text-hec-caption text-hec-ink-soft">
            Totals cover every month that has an invoice — a month tuition was never calculated
            for does not appear.
          </p>
        )}
      </div>
    </Section>
  );
}

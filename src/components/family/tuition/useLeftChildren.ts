/**
 * This family's children who have LEFT and their bills in the months Tuition offers (Aurelia C3 FAM, R6 Major 2).
 *
 * The header roster (useShellQueries) lists `is_active = true` children only and is not changed: who it lists decides
 * the switcher, the picker and every other page. Tuition alone also reads, as the caller (RLS deciding):
 *  1. `families` `id` where `primary_user_id` = this login (the shell's own first read);
 *  2. `students` `id, full_name` of that family with `is_active = false`;
 *  3. `invoices` `student_id, month, total_amount, base_amount, recorded_payment, carry_out_debt` of those
 *     children, months in range (C4 FAM: `carry_out_debt` is trigger-maintained; read, never computed).
 * The page keeps a child whose bill holds a charge or a payment (childSelection.leftChildrenWithBills with
 * lib/finance/monthRoster billShownInMonth). A login that is not a family's primary user has none. Any read refused
 * or failed: `isError`, and the page says nothing and adds nobody. No figure is read here: a left child's statement is
 * calculate-tuition's, as for every child.
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface LeftChildrenAnswer {
  students: Array<{ id: string; full_name: string | null }>;
  bills: Array<{ student_id: string; month: string; total_amount: number | null; base_amount: number | null; recorded_payment: number | null; carry_out_debt: number | null }>;
}

/**
 * C5 FAM (R8 Minor 5): the users (this session, memory only) for whom a read already found a child who has left. Only
 * for them is a failed read worth a note on the page; for the many families that never had a child leave it would be
 * news ("which child has left?") on a read that failed. Ids only, never a name.
 */
const knownLeft = new Set<string>();
export const leftKnownFor = (userId: string | undefined): boolean => !!userId && knownLeft.has(userId);
export const rememberLeftChildren = (userId: string): void => {
  knownLeft.add(userId);
};

export function useLeftChildren(opts: { userId: string | undefined; first: string | null; last: string | null; enabled: boolean }) {
  const { userId, first, last } = opts;
  const enabled = opts.enabled && !!userId && !!first && !!last;
  return useQuery({
    queryKey: ["family-left-children", userId ?? "", first ?? "", last ?? ""],
    enabled,
    staleTime: 60_000,
    // The window widens when the address names a month older than the picker's twelve: the answer for the narrower
    // window (the same login's, never another's) stays while the wider one is read, so a left child on screen does
    // not blink back to a placeholder.
    placeholderData: (previous, previousQuery) => (previousQuery && previousQuery.queryKey[1] === (userId ?? "") ? previous : undefined),
    queryFn: async (): Promise<LeftChildrenAnswer> => {
      const fam = await supabase.from("families").select("id").eq("primary_user_id", userId!).maybeSingle();
      if (fam.error) throw fam.error;
      if (!fam.data) return { students: [], bills: [] };
      const st = await supabase
        .from("students")
        .select("id, full_name")
        .eq("family_id", fam.data.id)
        .eq("is_active", false)
        .order("full_name");
      if (st.error) throw st.error;
      const students = (st.data ?? []).filter((s) => !!s && typeof s.id === "string");
      if (!students.length) return { students: [], bills: [] };
      knownLeft.add(userId!);
      const inv = await supabase
        .from("invoices")
        .select("student_id, month, total_amount, base_amount, recorded_payment, carry_out_debt")
        .in("student_id", students.map((s) => s.id))
        .gte("month", first!)
        .lte("month", last!);
      if (inv.error) throw inv.error;
      return { students, bills: inv.data ?? [] };
    },
  });
}

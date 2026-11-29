-- One server answer for "who may owe the school money" on the admin home (owner, 29 Nov 2026), replacing the browser
-- downloading every past bill and netting them itself. Closing balance of each child's LATEST past month, from the
-- trigger-kept carry columns (checked 29 Nov 2026: carry_out_debt / carry_out_credit equal total + carry_in_debt -
-- carry_in_credit - recorded_payment on all 651 past bills), netted per family so a sibling's credit offsets a debt.
-- Admin only. STABLE: it reads, it never writes. Paste into the Supabase SQL editor. Idempotent.

CREATE OR REPLACE FUNCTION public.admin_balances_to_check()
RETURNS TABLE (
  family_id uuid,
  student_id uuid,
  display_name text,
  child_names text,
  payable_vnd numeric,
  months_unpaid integer,
  oldest_unpaid_month text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  WITH guard AS (SELECT public.has_role(auth.uid(), 'admin'::app_role) AS ok),
  this_month AS (SELECT to_char(now() AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM') AS m),
  past AS (
    SELECT i.student_id, i.month,
           COALESCE(i.carry_out_debt, 0) - COALESCE(i.carry_out_credit, 0) AS closing,
           row_number() OVER (PARTITION BY i.student_id ORDER BY i.month DESC) AS rn
    FROM public.invoices i, this_month t
    WHERE i.month < t.m
  ),
  latest AS (SELECT student_id, closing FROM past WHERE rn = 1),
  unpaid_months AS (
    SELECT i.student_id, count(*) FILTER (WHERE COALESCE(i.total_amount,0) + COALESCE(i.carry_in_debt,0) - COALESCE(i.carry_in_credit,0) - COALESCE(i.recorded_payment,0) > 0)::int AS n,
           min(i.month) FILTER (WHERE COALESCE(i.total_amount,0) + COALESCE(i.carry_in_debt,0) - COALESCE(i.carry_in_credit,0) - COALESCE(i.recorded_payment,0) > 0) AS oldest
    FROM public.invoices i, this_month t WHERE i.month < t.m GROUP BY i.student_id
  ),
  per_child AS (
    SELECT s.id AS student_id, s.family_id, s.full_name, l.closing, u.n, u.oldest
    FROM latest l
    JOIN public.students s ON s.id = l.student_id
    LEFT JOIN unpaid_months u ON u.student_id = l.student_id
  ),
  fam AS (
    SELECT p.family_id, NULL::uuid AS student_id, f.name AS display_name,
           string_agg(p.full_name, ', ' ORDER BY p.full_name) FILTER (WHERE p.closing > 0) AS child_names,
           sum(p.closing) AS payable_vnd, max(COALESCE(p.n, 0)) AS months_unpaid, min(p.oldest) AS oldest_unpaid_month
    FROM per_child p JOIN public.families f ON f.id = p.family_id
    WHERE p.family_id IS NOT NULL
    GROUP BY p.family_id, f.name
  ),
  solo AS (
    SELECT NULL::uuid AS family_id, p.student_id, p.full_name AS display_name, p.full_name AS child_names,
           p.closing AS payable_vnd, COALESCE(p.n, 0) AS months_unpaid, p.oldest AS oldest_unpaid_month
    FROM per_child p WHERE p.family_id IS NULL
  )
  SELECT x.family_id, x.student_id, x.display_name, x.child_names, x.payable_vnd, x.months_unpaid, x.oldest_unpaid_month
  FROM (SELECT * FROM fam UNION ALL SELECT * FROM solo) x, guard g
  WHERE g.ok AND x.payable_vnd > 0
  ORDER BY x.payable_vnd DESC;
$$;

REVOKE ALL ON FUNCTION public.admin_balances_to_check() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_balances_to_check() TO authenticated;

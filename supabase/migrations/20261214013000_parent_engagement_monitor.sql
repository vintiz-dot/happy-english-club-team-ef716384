-- Parent Link Engagement Monitor (owner, 14 Dec 2026: "add a monitor to show which parents
-- are using the user links and how often they check in, like an engagement measurement dashboard").
--
-- Extends report_parent_links (20261209230000) with total check-in counts and a lightweight
-- visit log (throttled to at most one check-in per child per 10 minutes inside parent_link_seen)
-- so Admin > Control center can show who opens their link, how often they check in (7d / 30d / all-time),
-- phone alerts, and app sign-ins.
--
-- Privacy & security:
--   - parent_link_visits is admin-read only (service_role writes through SECURITY DEFINER parent_link_seen).
--   - parent_engagement_overview() checks public.has_role(auth.uid(), 'admin') before returning any row.
--   - Non-admins (teachers, students, families, anon) cannot read parent_link_visits or call the overview.

-- 1. Aggregate visit counters on report_parent_links
ALTER TABLE public.report_parent_links
  ADD COLUMN IF NOT EXISTS open_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS first_seen_at timestamptz;

-- Backfill existing opened links cleanly once
UPDATE public.report_parent_links
   SET first_seen_at = COALESCE(first_seen_at, last_seen_at),
       open_count = GREATEST(open_count, 1)
 WHERE last_seen_at IS NOT NULL
   AND (first_seen_at IS NULL OR open_count = 0);

-- 2. Lightweight visit history for 7-day / 30-day check-in frequency
CREATE TABLE IF NOT EXISTS public.parent_link_visits (
  id bigserial PRIMARY KEY,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'report' CHECK (kind IN ('report', 'video', 'calendar')),
  visited_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_parent_link_visits_student_at
  ON public.parent_link_visits (student_id, visited_at DESC);

CREATE INDEX IF NOT EXISTS idx_parent_link_visits_at
  ON public.parent_link_visits (visited_at DESC);

ALTER TABLE public.parent_link_visits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS parent_link_visits_admin_read ON public.parent_link_visits;
CREATE POLICY parent_link_visits_admin_read ON public.parent_link_visits
  FOR SELECT TO authenticated
  USING (COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false));

REVOKE ALL ON public.parent_link_visits FROM anon;
GRANT SELECT ON public.parent_link_visits TO authenticated;
GRANT ALL ON public.parent_link_visits TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.parent_link_visits_id_seq TO service_role;

-- 3. Update parent_link_seen to record each check-in (throttled to 1 per 10 minutes per child)
CREATE OR REPLACE FUNCTION public.parent_link_seen(p_token text, p_endpoint text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $f$
DECLARE
  v_student uuid := public.parent_link_student(p_token);
  v_recorded boolean := false;
BEGIN
  IF v_student IS NULL THEN RETURN jsonb_build_object('ok', false); END IF;

  UPDATE public.report_parent_links
     SET last_seen_at = now(),
         first_seen_at = COALESCE(first_seen_at, now()),
         open_count = COALESCE(open_count, 0) + 1
   WHERE student_id = v_student
     AND (last_seen_at IS NULL OR last_seen_at < now() - interval '10 minutes');

  IF FOUND THEN
    v_recorded := true;
    INSERT INTO public.parent_link_visits (student_id, kind, visited_at)
    VALUES (v_student, 'report', now());
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'recorded', v_recorded,
    'alerts_on', p_endpoint IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.parent_push_subs
       WHERE student_id = v_student AND endpoint = p_endpoint
    )
  );
END $f$;
REVOKE ALL ON FUNCTION public.parent_link_seen(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.parent_link_seen(text, text) TO anon, authenticated, service_role;

-- 4. Admin-only engagement measurement RPC (read-only)
CREATE OR REPLACE FUNCTION public.parent_engagement_overview()
RETURNS TABLE (
  student_id uuid,
  full_name text,
  family_id uuid,
  family_name text,
  class_names text,
  has_link boolean,
  link_created_at timestamptz,
  first_seen_at timestamptz,
  last_seen_at timestamptz,
  open_count integer,
  visits_7d integer,
  visits_30d integer,
  alert_phones integer,
  signed_phones integer,
  app_sign_ins integer,
  last_signup_at timestamptz,
  has_account boolean
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $f$
#variable_conflict use_column
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
BEGIN
  IF NOT COALESCE(public.has_role(auth.uid(), 'admin'::public.app_role), false) THEN
    RAISE EXCEPTION 'Only an admin can view parent engagement metrics' USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  SELECT
    s.id,
    s.full_name::text,
    s.family_id,
    f.name::text,
    (SELECT string_agg(DISTINCT c.name::text, ', ')
       FROM public.enrollments e
       JOIN public.classes c ON c.id = e.class_id
      WHERE e.student_id = s.id
        AND e.start_date <= v_today
        AND (e.end_date IS NULL OR e.end_date >= v_today)),
    l.token IS NOT NULL,
    l.created_at,
    l.first_seen_at,
    l.last_seen_at,
    COALESCE(l.open_count, 0)::integer,
    COALESCE(v.v7, 0)::integer,
    COALESCE(v.v30, 0)::integer,
    COALESCE(p.n, 0)::integer,
    COALESCE(d.phones, 0)::integer,
    COALESCE(d.sign_ins, 0)::integer,
    d.last_at,
    (s.linked_user_id IS NOT NULL)
  FROM public.students s
  LEFT JOIN public.families f ON f.id = s.family_id
  LEFT JOIN public.report_parent_links l ON l.student_id = s.id
  LEFT JOIN LATERAL (
    SELECT
      count(*) FILTER (WHERE visited_at >= now() - interval '7 days')::integer AS v7,
      count(*) FILTER (WHERE visited_at >= now() - interval '30 days')::integer AS v30
    FROM public.parent_link_visits pv
    WHERE pv.student_id = s.id
      AND pv.visited_at >= now() - interval '30 days'
  ) v ON true
  LEFT JOIN LATERAL (
    SELECT count(*)::integer AS n
    FROM public.parent_push_subs ps
    WHERE ps.student_id = s.id
  ) p ON true
  LEFT JOIN LATERAL (
    SELECT
      count(*)::integer AS phones,
      COALESCE(sum(rd.sign_ins), 0)::integer AS sign_ins,
      max(rd.last_at) AS last_at
    FROM public.report_link_devices rd
    WHERE rd.student_id = s.id
  ) d ON true
  WHERE s.is_active
  ORDER BY
    COALESCE(v.v7, 0) DESC,
    COALESCE(l.open_count, 0) DESC,
    l.last_seen_at DESC NULLS LAST,
    f.name NULLS LAST,
    s.full_name;
END $f$;

REVOKE ALL ON FUNCTION public.parent_engagement_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.parent_engagement_overview() TO authenticated, service_role;

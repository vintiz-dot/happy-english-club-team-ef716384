-- Pay the two points the app has always promised and never recorded (owner, 29 Nov 2026):
--   * +5 for handing homework in early (early_submission_rewards)
--   * +1 for the daily check-in (daily_login_rewards)
-- Why they were never paid: the browser tried to INSERT into point_transactions as the child, which only staff may do
-- (and the check-in insert named a column that does not exist). Live, 29 Nov 2026: 12 early rewards, 0 points rows;
-- 548 check-ins, 0 points rows. The points are now written by triggers on the reward rows themselves (SECURITY DEFINER),
-- after checking the child really earned them. Paste into the Supabase SQL editor. Idempotent.

CREATE OR REPLACE FUNCTION public.pay_early_submission_reward()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_hw   record;
  v_tx   uuid;
BEGIN
  IF NEW.point_transaction_id IS NOT NULL OR NEW.reversed_at IS NOT NULL THEN
    RETURN NEW;
  END IF;
  SELECT h.class_id, h.title, h.due_date INTO v_hw FROM public.homeworks h WHERE h.id = NEW.homework_id;
  IF v_hw.class_id IS NULL OR v_hw.due_date IS NULL THEN
    RETURN NEW;                      -- nothing to attach the points to: the marker stays, no points
  END IF;
  -- The child must really have handed this homework in, on or before its due day.
  IF NOT EXISTS (
    SELECT 1 FROM public.homework_submissions s
    WHERE s.homework_id = NEW.homework_id AND s.student_id = NEW.student_id
      AND s.submitted_at IS NOT NULL
      AND s.submitted_at <= (v_hw.due_date::timestamp + interval '23 hours 59 minutes 59 seconds') AT TIME ZONE 'Asia/Ho_Chi_Minh'
  ) THEN
    RETURN NEW;
  END IF;
  INSERT INTO public.point_transactions (student_id, class_id, points, type, notes, date, month, homework_id, homework_title)
  VALUES (NEW.student_id, v_hw.class_id, NEW.points_awarded, 'early_submission', 'Early submission bonus',
          v_hw.due_date, to_char(v_hw.due_date, 'YYYY-MM'), NEW.homework_id, v_hw.title)
  RETURNING id INTO v_tx;
  UPDATE public.early_submission_rewards SET point_transaction_id = v_tx WHERE id = NEW.id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS pay_early_submission_reward ON public.early_submission_rewards;
CREATE TRIGGER pay_early_submission_reward
  AFTER INSERT ON public.early_submission_rewards
  FOR EACH ROW EXECUTE FUNCTION public.pay_early_submission_reward();

CREATE OR REPLACE FUNCTION public.pay_daily_checkin_point()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_class uuid;
BEGIN
  -- Only the child's own login earns it (a parent's visit never counts: owner, 29 Nov 2026).
  IF NOT EXISTS (SELECT 1 FROM public.students s WHERE s.id = NEW.student_id AND s.linked_user_id = auth.uid()) THEN
    RETURN NEW;
  END IF;
  SELECT e.class_id INTO v_class FROM public.enrollments e
   WHERE e.student_id = NEW.student_id AND e.end_date IS NULL ORDER BY e.start_date DESC LIMIT 1;
  IF v_class IS NULL THEN
    RETURN NEW;
  END IF;
  IF EXISTS (SELECT 1 FROM public.point_transactions p
              WHERE p.student_id = NEW.student_id AND p.type = 'engagement' AND p.date = NEW.reward_date
                AND p.notes = 'Daily check-in') THEN
    RETURN NEW;
  END IF;
  INSERT INTO public.point_transactions (student_id, class_id, points, type, notes, date, month)
  VALUES (NEW.student_id, v_class, COALESCE(NEW.xp_awarded, 1), 'engagement', 'Daily check-in',
          NEW.reward_date, to_char(NEW.reward_date, 'YYYY-MM'));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS pay_daily_checkin_point ON public.daily_login_rewards;
CREATE TRIGGER pay_daily_checkin_point
  AFTER INSERT ON public.daily_login_rewards
  FOR EACH ROW EXECUTE FUNCTION public.pay_daily_checkin_point();

-- Past early rewards (12 on 29 Nov 2026, 2 of them reversed): pay the ones that still stand and were really earned.
DO $$
DECLARE r record; v_tx uuid;
BEGIN
  FOR r IN
    SELECT e.id, e.student_id, e.homework_id, e.points_awarded, h.class_id, h.title, h.due_date
    FROM public.early_submission_rewards e
    JOIN public.homeworks h ON h.id = e.homework_id
    WHERE e.point_transaction_id IS NULL AND e.reversed_at IS NULL
      AND h.class_id IS NOT NULL AND h.due_date IS NOT NULL
      AND EXISTS (SELECT 1 FROM public.homework_submissions s
                   WHERE s.homework_id = e.homework_id AND s.student_id = e.student_id AND s.submitted_at IS NOT NULL
                     AND s.submitted_at <= (h.due_date::timestamp + interval '23 hours 59 minutes 59 seconds') AT TIME ZONE 'Asia/Ho_Chi_Minh')
  LOOP
    INSERT INTO public.point_transactions (student_id, class_id, points, type, notes, date, month, homework_id, homework_title)
    VALUES (r.student_id, r.class_id, r.points_awarded, 'early_submission', 'Early submission bonus',
            r.due_date, to_char(r.due_date, 'YYYY-MM'), r.homework_id, r.title)
    RETURNING id INTO v_tx;
    UPDATE public.early_submission_rewards SET point_transaction_id = v_tx WHERE id = r.id;
  END LOOP;
END $$;

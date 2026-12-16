-- Rescue unsent laptop audio from non-withdrawn abandoned recordings (owner, 16 Dec 2026).
--
-- Why: when the internet fails during or after a lesson and the laptop reconnects hours later,
-- two paths previously stranded unsent chunks on the laptop untranscribed:
--   1. a late Stop (or the stale-upload sweep / device takeover) left the server row 'abandoned'
--      ('stopped after the lesson window', 'never finished', 'replaced by another device'), and
--      recorder_late_begin only accepted an existing row while it was 'armed';
--   2. once marked 'abandoned', recorder_register_chunk refused every remaining unsent chunk on
--      the laptop ("This recording is abandoned and takes no more audio").
--
-- What changes:
--   1. recorder__recording_before_update lets recorder_late_begin's transaction-local write
--      (recorder.server_write = 'import:<recording>') reopen an 'abandoned' row as well as an
--      'armed' row when NEW.imported_at IS NOT NULL.
--   2. recorder_late_begin reopens the caller's own 'abandoned' row (status -> 'uploading',
--      imported_at stamped, abandoned_at / abandon_reason cleared) within the 7-day late-send
--      window, PROVIDED it was NOT withdrawn on purpose:
--        * deletion_requested_at IS NULL AND audio_deleted_at IS NULL;
--        * abandon_reason is NOT 'switch_off', 'session_canceled' or 'deletion requested';
--        * stop_request_reason is NOT 'switch_off' or 'session_canceled'.
--      When the row had already started on the server before being abandoned (started_at IS NOT
--      NULL, so earlier chunks 0..k may already sit confirmed in class_recording_chunks anchored
--      to v_origin = started_at - pre_start_ms), started_at and pre_start_ms are preserved so
--      existing and remaining chunks share the exact same t = 0 timeline, and ended_at /
--      capture_closes_at are set to cover the full audio span.
--   3. recorder_session_evidence explicitly requires r.imported_at IS NULL for
--      recording_ran_evidence: an imported or rescued recording (even one that had >50% live
--      chunks before an outage) is NEVER live attendance or payroll evidence.
--
-- Applied automatically on merge (deploy workflow). Idempotent.

BEGIN;

DO $pre$
BEGIN
  IF to_regprocedure('public.recorder__recording_before_update()') IS NULL
     OR to_regprocedure('public.recorder__may_record(uuid,uuid,uuid)') IS NULL
     OR to_regprocedure('public.recorder__children_without_consent(uuid,date)') IS NULL
     OR to_regclass('public.recorder_session_evidence') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: the class recorder (20261112100000) is not installed';
  END IF;
  IF to_regprocedure('public.recorder_late_begin(uuid,uuid,text,integer,timestamptz,bigint,jsonb,uuid,jsonb)') IS NULL
     OR to_regprocedure('public.recorder__late_send_check(uuid,uuid,timestamptz,timestamptz,timestamptz)') IS NULL THEN
    RAISE EXCEPTION 'Refusing to install: the late send (20261209000000 / 20261210233000) is not installed';
  END IF;
END
$pre$;

-- ================================================================ 1. the update trigger
DO $patch$
DECLARE
  v_upd text := pg_get_functiondef('public.recorder__recording_before_update()'::regprocedure);
  v_old text := 'IF v_flag = ''import:'' || OLD.id::text AND (OLD.imported_at IS NOT NULL OR (OLD.status = ''armed'' AND NEW.imported_at IS NOT NULL)) AND NEW.id = OLD.id THEN';
  v_new text := 'IF v_flag = ''import:'' || OLD.id::text AND (OLD.imported_at IS NOT NULL OR (OLD.status IN (''armed'', ''abandoned'') AND NEW.imported_at IS NOT NULL)) AND NEW.id = OLD.id THEN';
BEGIN
  IF position(v_new IN v_upd) > 0 THEN
    NULL;   -- installed already
  ELSIF (length(v_upd) - length(replace(v_upd, v_old, ''))) / length(v_old) <> 1 THEN
    RAISE EXCEPTION 'Refusing to install: the recording update trigger is not the one this file was written against';
  ELSE
    EXECUTE replace(v_upd, v_old, v_new);
  END IF;
END
$patch$;

-- ================================================================ 2. recorder_late_begin: rescue non-withdrawn abandoned rows
CREATE OR REPLACE FUNCTION public.recorder_late_begin(
  p_recording uuid, p_session uuid, p_format text, p_chunk_ms integer,
  p_started_at timestamptz, p_duration_ms bigint, p_tracks jsonb,
  p_device_profile uuid DEFAULT NULL, p_client_info jsonb DEFAULT '{}'::jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_now timestamptz := now();
  v_set public.recorder_settings%ROWTYPE;
  v_sess record;
  v_switch public.class_recording_settings%ROWTYPE;
  v_missing integer;
  v_start timestamptz;
  v_end timestamptz;
  v_opens timestamptz;
  v_closes timestamptz;
  v_file_end timestamptz;
  v_old public.class_recordings%ROWTYPE;
  v_keep_started timestamptz;
  v_keep_pre bigint;
  v_origin timestamptz;
  v_max_chunk_ms bigint;
  v_target_end timestamptz;
  v_was_abandoned boolean := false;
  v_t jsonb;
  v_note text := 'recorded on the laptop while the school server did not answer; sent after the lesson';
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in first: audio is sent by the teacher who recorded it' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_recording IS NULL OR p_session IS NULL OR p_started_at IS NULL OR p_duration_ms IS NULL THEN
    RAISE EXCEPTION 'Say which recording, which lesson, when the audio started and how long it is';
  END IF;
  IF p_format IS NULL OR p_format NOT IN ('flac', 'pcm-wav') THEN
    RAISE EXCEPTION 'Only FLAC or WAV audio recorded on the laptop can be sent late';
  END IF;
  IF p_duration_ms <= 0 OR p_duration_ms > 4 * 3600000 THEN
    RAISE EXCEPTION 'A lesson recording is at most 4 hours long (this one is % s)', p_duration_ms / 1000;
  END IF;

  SELECT * INTO v_set FROM public.recorder_settings WHERE id = 1;
  IF NOT FOUND OR v_set.consent_wording_version IS NULL THEN
    RAISE EXCEPTION 'Recorder settings are missing: recording is refused';
  END IF;
  SELECT s.id, s.class_id, s.date, s.start_time, s.end_time, s.status
    INTO v_sess FROM public.sessions s WHERE s.id = p_session FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'No such session'; END IF;
  IF v_sess.status = 'Canceled'::public.session_status THEN
    RAISE EXCEPTION 'This lesson is cancelled: it cannot be recorded';
  END IF;
  IF v_sess.date IS NULL OR v_sess.start_time IS NULL OR v_sess.end_time IS NULL THEN
    RAISE EXCEPTION 'This lesson has no time: it cannot be recorded';
  END IF;
  v_start := (v_sess.date + v_sess.start_time) AT TIME ZONE 'Asia/Ho_Chi_Minh';
  v_end := (v_sess.date + v_sess.end_time) AT TIME ZONE 'Asia/Ho_Chi_Minh';
  IF v_end <= v_start THEN v_end := v_end + INTERVAL '1 day'; END IF;
  v_opens := v_start - make_interval(mins => v_set.pre_roll_minutes);
  v_closes := v_end + make_interval(mins => v_set.grace_minutes);

  IF NOT public.recorder__may_record(v_uid, v_sess.id, v_sess.class_id) THEN
    RAISE EXCEPTION 'Only a teacher of this class can record it' USING ERRCODE = 'insufficient_privilege';
  END IF;
  SELECT * INTO v_switch FROM public.class_recording_settings WHERE class_id = v_sess.class_id FOR SHARE;
  IF NOT FOUND OR v_switch.recording_enabled IS NOT TRUE THEN
    RAISE EXCEPTION 'Recording is switched off for this class' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF v_switch.consent_confirmed_by IS NULL OR v_switch.consent_confirmed_at IS NULL
     OR v_switch.consent_wording_version IS DISTINCT FROM v_set.consent_wording_version THEN
    RAISE EXCEPTION 'Recording is refused: no parental consent confirmation under the current wording is on record for this class'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  v_missing := public.recorder__children_without_consent(v_sess.class_id, v_sess.date);
  IF v_missing IS NULL OR v_missing > 0 THEN
    RAISE EXCEPTION 'Recording is refused: % child(ren) in this class have no consent on record under wording %',
      COALESCE(v_missing, -1), v_set.consent_wording_version USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_file_end := p_started_at + p_duration_ms * INTERVAL '1 millisecond';
  IF v_file_end > v_now + make_interval(secs => v_set.clock_tolerance_seconds) THEN
    RAISE EXCEPTION 'The audio cannot end in the future';
  END IF;
  IF p_started_at < v_opens - make_interval(secs => v_set.clock_tolerance_seconds)
     OR v_file_end > v_closes + INTERVAL '10 minutes' THEN
    RAISE EXCEPTION 'This audio (% to %) is not from the lesson''s recording time (% to %)', p_started_at, v_file_end, v_opens, v_closes;
  END IF;
  IF v_end + INTERVAL '7 days' < v_now THEN
    RAISE EXCEPTION 'This lesson ended more than 7 days ago: ask an admin to import the audio';
  END IF;

  PERFORM public.recorder__late_send_check(p_recording, v_sess.id, p_started_at, v_file_end, v_now);
  SELECT * INTO v_old FROM public.class_recordings WHERE id = p_recording FOR UPDATE;
  IF FOUND THEN
    IF v_old.started_by IS DISTINCT FROM v_uid OR v_old.armed_session_id IS DISTINCT FROM v_sess.id THEN
      RAISE EXCEPTION 'Not your recording' USING ERRCODE = 'insufficient_privilege';
    END IF;
    IF v_old.deletion_requested_at IS NOT NULL
       OR v_old.audio_deleted_at IS NOT NULL
       OR lower(btrim(COALESCE(v_old.abandon_reason, ''))) IN ('switch_off', 'session_canceled', 'deletion requested')
       OR lower(btrim(COALESCE(v_old.stop_request_reason, ''))) IN ('switch_off', 'session_canceled') THEN
      RAISE EXCEPTION 'This recording was withdrawn (%) and takes no more audio',
        COALESCE(NULLIF(btrim(v_old.abandon_reason), ''), NULLIF(btrim(v_old.stop_request_reason), ''), 'deletion requested');
    END IF;
    IF v_old.imported_at IS NOT NULL AND v_old.status IN ('uploading', 'complete') THEN
      -- Sent already (an answer that was lost): carry on with it.
      RETURN jsonb_build_object('recording_id', v_old.id, 'resumed', true);
    END IF;
    IF v_old.status NOT IN ('armed', 'abandoned') THEN
      RAISE EXCEPTION 'This recording is % and takes no more audio', v_old.status;
    END IF;

    v_was_abandoned := (v_old.status = 'abandoned');
    IF v_was_abandoned THEN
      v_note := 'recorded on the laptop during an internet outage; remaining audio sent after the lesson';
    END IF;

    IF v_old.started_at IS NOT NULL THEN
      -- Already started before being abandoned: keep started_at and pre_start_ms unchanged so
      -- v_origin = started_at - pre_start_ms stays identical for chunks already in storage.
      v_keep_started := v_old.started_at;
      v_keep_pre := COALESCE(v_old.pre_start_ms, 0);
      v_origin := v_keep_started - (v_keep_pre * INTERVAL '1 millisecond');
      SELECT COALESCE(max(c.t_end_ms), 0) INTO v_max_chunk_ms
        FROM public.class_recording_chunks c WHERE c.recording_id = p_recording;
      v_target_end := GREATEST(v_file_end, v_origin + (GREATEST(p_duration_ms, v_max_chunk_ms) * INTERVAL '1 millisecond'));
    ELSE
      v_keep_started := p_started_at;
      v_keep_pre := 0;
      v_origin := p_started_at;
      v_target_end := v_file_end;
    END IF;

    PERFORM set_config('recorder.server_write', 'import:' || p_recording::text, true);
    UPDATE public.class_recordings SET
      status = 'uploading',
      started_at = v_keep_started,
      ended_at = v_target_end,
      stopped_by = COALESCE(v_old.stopped_by, v_uid),
      stop_reason = COALESCE(v_old.stop_reason, 'manual'),
      pre_start_ms = v_keep_pre,
      abandoned_at = NULL,
      abandon_reason = NULL,
      manifest_path = NULL,
      manifest_sha256 = NULL,
      completed_at = NULL,
      client_started_at = COALESCE(v_old.client_started_at, p_started_at),
      client_ended_at = v_target_end,
      capture_opens_at = LEAST(capture_opens_at, v_origin, p_started_at),
      capture_closes_at = GREATEST(capture_closes_at, v_target_end),
      max_duration_ms = floor(extract(epoch FROM (GREATEST(capture_closes_at, v_target_end) - LEAST(capture_opens_at, v_origin, p_started_at))) * 1000)::bigint,
      imported_at = v_now,
      import_note = v_note,
      client_info = COALESCE(client_info, '{}'::jsonb) || jsonb_build_object('sent_late', true, 'rescued_from_abandoned', v_was_abandoned)
    WHERE id = p_recording;
    PERFORM set_config('recorder.server_write', '', true);

    IF v_was_abandoned THEN
      UPDATE public.class_recording_tracks
         SET chunk_count = NULL
       WHERE recording_id = p_recording AND track IN ('teacher', 'room') AND chunk_count IS NOT NULL;
    END IF;
  ELSE
    IF p_device_profile IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.recorder_device_profiles d WHERE d.id = p_device_profile AND d.user_id = v_uid) THEN
      p_device_profile := NULL;
    END IF;
    v_target_end := v_file_end;
    PERFORM set_config('recorder.server_write', 'import:' || p_recording::text, true);
    INSERT INTO public.class_recordings (
      id, class_id, session_id, armed_session_id, session_date, scheduled_start, scheduled_end,
      capture_opens_at, capture_closes_at, purpose, status, format, chunk_ms, max_duration_ms,
      min_bytes_per_sec, clock_tolerance_ms, late_after_ms, evidence_min_fraction, started_by,
      device_profile_id, client_info, armed_at, started_at, ended_at, client_started_at, client_ended_at,
      stopped_by, stop_reason, pre_start_ms, delete_after, created_at, updated_at, imported_at, import_note)
    VALUES (
      p_recording, v_sess.class_id, v_sess.id, v_sess.id, v_sess.date, v_start, v_end,
      LEAST(v_opens, p_started_at), GREATEST(v_closes, v_file_end), 'lesson', 'uploading', p_format,
      LEAST(60000, GREATEST(10000, COALESCE(p_chunk_ms, 30000))),
      floor(extract(epoch FROM (GREATEST(v_closes, v_file_end) - LEAST(v_opens, p_started_at))) * 1000)::bigint,
      CASE p_format WHEN 'flac' THEN v_set.min_bytes_per_sec_flac ELSE v_set.min_bytes_per_sec_wav END,
      v_set.clock_tolerance_seconds * 1000, v_set.late_after_minutes * 60000, v_set.evidence_min_fraction, v_uid,
      p_device_profile, COALESCE(p_client_info, '{}'::jsonb) || jsonb_build_object('sent_late', true),
      v_now, p_started_at, v_file_end, p_started_at, v_file_end, v_uid, 'manual', 0,
      v_end + make_interval(days => v_set.retention_days), v_now, v_now, v_now, v_note);
    PERFORM set_config('recorder.server_write', '', true);
  END IF;

  FOR v_t IN SELECT * FROM jsonb_array_elements(COALESCE(p_tracks, '[]'::jsonb)) LOOP
    IF v_t ->> 'track' NOT IN ('teacher', 'room') THEN
      RAISE EXCEPTION 'The track is teacher or room';
    END IF;
    INSERT INTO public.class_recording_tracks (recording_id, track, device_label, device_hash, sample_rate, channel_count, codec, applied_settings)
    VALUES (p_recording, v_t ->> 'track', v_t ->> 'device_label', v_t ->> 'device_hash',
            COALESCE((v_t ->> 'sample_rate')::int, 16000), 1,
            CASE p_format WHEN 'flac' THEN 'flac' ELSE 'pcm_s16le' END, jsonb_build_object('sent_late', true))
    ON CONFLICT (recording_id, track) DO NOTHING;
  END LOOP;

  PERFORM public.recorder__audit('imported', v_sess.class_id, v_sess.id, p_recording, NULL,
    jsonb_build_object('sent_late', true, 'rescued_from_abandoned', v_was_abandoned,
                       'audio_started_at', COALESCE(v_keep_started, p_started_at), 'audio_ended_at', v_target_end, 'note', v_note));
  RETURN jsonb_build_object('recording_id', p_recording, 'resumed', false);
END;
$$;

REVOKE ALL ON FUNCTION public.recorder_late_begin(uuid, uuid, text, integer, timestamptz, bigint, jsonb, uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recorder_late_begin(uuid, uuid, text, integer, timestamptz, bigint, jsonb, uuid, jsonb) TO authenticated;

-- ================================================================ 3. imported / rescued rows are never evidence
CREATE OR REPLACE VIEW public.recorder_session_evidence
WITH (security_invoker = true) AS
SELECT
  r.session_id,
  r.armed_session_id,
  r.id AS recording_id,
  r.class_id,
  r.status,
  r.purpose,
  r.completed_at IS NOT NULL AS was_completed,
  COALESCE(r.completed_at IS NOT NULL
           AND r.imported_at IS NULL
           AND r.deletion_requested_at IS NULL
           AND r.ended_at <= r.capture_closes_at + (r.late_after_ms * INTERVAL '1 millisecond')
           AND m.tracks_with_audio > 0
           AND LEAST(m.verified_lesson_ms, w.lesson_overlap_ms) >= w.evidence_threshold_ms, false)
    AS recording_ran_evidence,
  NOT COALESCE(LEAST(m.verified_lesson_ms, w.lesson_overlap_ms) >= w.evidence_threshold_ms, false) AS too_short,
  r.audio_deleted_at,
  (r.status = 'deleted' AND r.deletion_requested_at IS NULL) AS deleted_by_retention,
  r.deletion_requested_at,
  r.deletion_requested_by,
  r.stop_requested_at,
  r.stop_request_reason,
  r.stop_reason,
  r.stopped_by,
  r.abandon_reason,
  r.started_by,
  r.armed_at,
  r.started_at,
  r.ended_at,
  r.completed_at,
  r.client_started_at,
  r.client_ended_at,
  r.scheduled_start,
  r.scheduled_end,
  w.server_capture_ms,
  w.lesson_overlap_ms,
  w.evidence_threshold_ms,
  r.late_after_ms,
  COALESCE(m.claimed_audio_ms, 0)::bigint AS claimed_audio_ms,
  COALESCE(m.late_audio_ms, 0)::bigint AS late_audio_ms,
  COALESCE(m.stored_bytes, 0)::bigint AS stored_bytes,
  COALESCE(m.verified_audio_ms, 0)::bigint AS verified_audio_ms,
  LEAST(COALESCE(m.verified_lesson_ms, 0), w.lesson_overlap_ms)::bigint AS verified_lesson_ms,
  COALESCE(m.tracks_with_audio, 0)::integer AS tracks_with_audio,
  c.first_chunk_registered_at,
  c.last_chunk_registered_at,
  c.first_chunk_confirmed_at,
  c.last_chunk_confirmed_at,
  COALESCE(m.below_floor_ms, 0)::bigint AS below_floor_ms,
  r.pre_start_ms,
  COALESCE(m.padded_ms, 0)::bigint AS padded_audio_ms
FROM public.class_recordings r
CROSS JOIN LATERAL (
  SELECT
    CASE WHEN r.started_at IS NOT NULL AND r.ended_at IS NOT NULL
         THEN GREATEST(0, floor(extract(epoch FROM (r.ended_at - r.started_at)) * 1000))::bigint
         ELSE 0::bigint END AS server_capture_ms,
    CASE WHEN r.started_at IS NOT NULL AND r.ended_at IS NOT NULL
         THEN GREATEST(0, floor(extract(epoch FROM (LEAST(r.ended_at, r.scheduled_end)
                                                    - GREATEST(r.started_at, r.scheduled_start))) * 1000))::bigint
         ELSE 0::bigint END AS lesson_overlap_ms,
    ceil(r.evidence_min_fraction * extract(epoch FROM (r.scheduled_end - r.scheduled_start)) * 1000)::bigint
      AS evidence_threshold_ms
) w
LEFT JOIN LATERAL (
  SELECT max(t.claimed_ms) AS claimed_audio_ms,
         max(t.late_ms) AS late_audio_ms,
         sum(t.stored_bytes) AS stored_bytes,
         max(LEAST(GREATEST(0, t.live_ms - t.padded_ms), w.server_capture_ms,
                   floor(t.live_bytes * 1000 / r.min_bytes_per_sec)::bigint)) AS verified_audio_ms,
         max(LEAST(GREATEST(0, t.lesson_ms - t.padded_ms), w.server_capture_ms,
                   floor(t.lesson_bytes * 1000 / r.min_bytes_per_sec)::bigint)) AS verified_lesson_ms,
         count(*) FILTER (WHERE t.claimed_ms > t.below_floor_ms) AS tracks_with_audio,
         max(t.below_floor_ms) AS below_floor_ms,
         max(t.padded_ms) AS padded_ms
  FROM (
    SELECT k.track,
           COALESCE(max(tr.padded_ms), 0)::bigint AS padded_ms,
           sum(k.t_end_ms - k.t_start_ms)::bigint AS claimed_ms,
           sum(k.stored_size)::bigint AS stored_bytes,
           COALESCE(sum(k.t_end_ms - k.t_start_ms) FILTER (WHERE o.live), 0)::bigint AS live_ms,
           COALESCE(sum(k.stored_size) FILTER (WHERE o.live), 0)::bigint AS live_bytes,
           COALESCE(sum(k.t_end_ms - k.t_start_ms) FILTER (WHERE NOT o.live AND NOT k.below_floor), 0)::bigint AS late_ms,
           COALESCE(sum(k.t_end_ms - k.t_start_ms) FILTER (WHERE k.below_floor), 0)::bigint AS below_floor_ms,
           COALESCE(sum(o.in_lesson_ms) FILTER (WHERE o.live), 0)::bigint AS lesson_ms,
           COALESCE(sum(k.stored_size * o.in_lesson_ms / (k.t_end_ms - k.t_start_ms)) FILTER (WHERE o.live), 0)::bigint
             AS lesson_bytes
    FROM public.class_recording_chunks k
    CROSS JOIN LATERAL (
      SELECT GREATEST(r.pre_start_ms, ceil(extract(epoch FROM (r.scheduled_start - r.started_at)) * 1000)::bigint + r.pre_start_ms) AS start_ms,
             floor(extract(epoch FROM (r.scheduled_end - r.started_at)) * 1000)::bigint + r.pre_start_ms AS end_ms
    ) ls
    CROSS JOIN LATERAL (
      SELECT COALESCE(NOT k.below_floor
                      AND k.t_start_ms >= r.pre_start_ms
                      AND k.registered_at <= r.started_at - (r.pre_start_ms * INTERVAL '1 millisecond')
                        + ((k.t_end_ms + r.late_after_ms) * INTERVAL '1 millisecond')
                      AND k.confirmed_at <= r.started_at - (r.pre_start_ms * INTERVAL '1 millisecond')
                        + ((k.t_end_ms + r.late_after_ms) * INTERVAL '1 millisecond'), false) AS live,
             COALESCE(GREATEST(0, LEAST(k.t_end_ms, ls.end_ms) - GREATEST(k.t_start_ms, ls.start_ms)), 0)::bigint
               AS in_lesson_ms
    ) o
    LEFT JOIN public.class_recording_tracks tr ON tr.recording_id = k.recording_id AND tr.track = k.track
    WHERE k.recording_id = r.id AND k.confirmed_at IS NOT NULL AND k.stored_size IS NOT NULL
    GROUP BY k.track
  ) t
) m ON true
LEFT JOIN LATERAL (
  SELECT min(k.registered_at) AS first_chunk_registered_at,
         max(k.registered_at) AS last_chunk_registered_at,
         min(k.confirmed_at) AS first_chunk_confirmed_at,
         max(k.confirmed_at) AS last_chunk_confirmed_at
  FROM public.class_recording_chunks k
  WHERE k.recording_id = r.id
) c ON true;

REVOKE ALL ON public.recorder_session_evidence FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.recorder_session_evidence TO authenticated, service_role;

DO $post$
BEGIN
  IF pg_get_functiondef('public.recorder__recording_before_update()'::regprocedure) NOT LIKE '%OLD.status IN (''armed'', ''abandoned'') AND NEW.imported_at IS NOT NULL%' THEN
    RAISE EXCEPTION 'The recording update trigger was not patched as expected: nothing installed';
  END IF;
  IF pg_get_viewdef('public.recorder_session_evidence'::regclass, true) NOT LIKE '%imported_at IS NULL%' THEN
    RAISE EXCEPTION 'recorder_session_evidence does not exclude imported recordings from evidence: nothing installed';
  END IF;
END
$post$;

COMMIT;

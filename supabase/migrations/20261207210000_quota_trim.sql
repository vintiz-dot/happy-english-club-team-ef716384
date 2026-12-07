-- Supabase free-plan quota (7 Dec 2026). "Recorded in class" on the classroom laptop read the last
-- confirmed chunk of each of its 30 recordings with one request per recording, every minute, all day:
-- ~6,000 requests (and log lines) on a Sunday. This answers all of them in one request.
-- SECURITY INVOKER: the caller's own row policy on class_recording_chunks decides what is counted, exactly
-- as the per-recording reads did. Teacher and room only: a Lark mic's times are on its own clock.
-- Safe to paste more than once.

create or replace function public.recording_last_chunk_ends(p_recordings uuid[])
returns table (recording_id uuid, t_end_ms bigint)
language sql
stable
security invoker
set search_path = public
as $$
  select c.recording_id, max(c.t_end_ms)::bigint as t_end_ms
  from public.class_recording_chunks c
  where c.recording_id = any(p_recordings[1:60])
    and c.track in ('teacher', 'room')
    and c.confirmed_at is not null
  group by c.recording_id
$$;

revoke all on function public.recording_last_chunk_ends(uuid[]) from public, anon;
grant execute on function public.recording_last_chunk_ends(uuid[]) to authenticated;

notify pgrst, 'reload schema';

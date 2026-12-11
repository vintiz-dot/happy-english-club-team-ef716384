/**
 * Admin > Fix it, recording checks (owner, 11 Dec 2026, the outside review of the voice work: "recording health
 * first"). The last lessons that have a lesson monitor report, each with its verdict (Ready, Warning, Not ready:
 * src/lib/recordingHealth.ts) and what was missing, and a link to the lesson's Processing tab, where every check
 * is spelled out. Reads as the signed-in person: only lessons whose report this login may open are listed, and only
 * the parts of each report the check needs. Says nothing when no report can be read.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { StatusBadge, Surface } from "@/components/aurelia";
import { supabase } from "@/integrations/supabase/client";
import {
  bodyFromParts, HEALTH_PARTS_SELECT, healthSummary, LEVEL_WORD, recordingHealth, type HealthLevel, type HealthParts, type RecordingHealth,
} from "@/lib/recordingHealth";

const LESSONS = 8;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

interface Row { sessionId: string; className: string; date: string; health: RecordingHealth }

async function readChecks(): Promise<Row[] | null> {
  const rep = await db.from("lesson_monitor_reports")
    .select(`recording_id, session_id, made_at, ${HEALTH_PARTS_SELECT}`)
    .order("made_at", { ascending: false }).limit(LESSONS * 2);
  if (rep.error) return null;
  const seen = new Set<string>();
  const reports = ((rep.data ?? []) as (HealthParts & { recording_id: string; session_id: string | null })[])
    .filter((r) => r.session_id && !seen.has(r.recording_id) && seen.add(r.recording_id)).slice(0, LESSONS);
  if (!reports.length) return [];
  const recIds = reports.map((r) => r.recording_id), sesIds = reports.map((r) => r.session_id as string);
  const [recs, trks, seats, sess] = await Promise.all([
    db.from("class_recordings").select("id, scheduled_start, scheduled_end, started_at").in("id", recIds),
    db.from("class_recording_tracks").select("recording_id, track, import_state").in("recording_id", recIds),
    db.from("lesson_mic_seats").select("session_id, mic").in("session_id", sesIds),
    db.from("sessions").select("id, date, classes(name)").in("id", sesIds),
  ]);
  return reports.map((r) => {
    const rec = recs.error ? null : (recs.data ?? []).find((x: { id: string }) => x.id === r.recording_id) ?? null;
    const ses = sess.error ? null : (sess.data ?? []).find((x: { id: string }) => x.id === r.session_id) ?? null;
    const health = recordingHealth({
      body: bodyFromParts(r),
      recording: rec ? { scheduledStart: rec.scheduled_start ?? null, scheduledEnd: rec.scheduled_end ?? null, startedAt: rec.started_at ?? null } : null,
      tracks: trks.error ? null : (trks.data ?? []).filter((t: { recording_id: string }) => t.recording_id === r.recording_id)
        .map((t: { track: string; import_state: string | null }) => ({ track: t.track, importState: t.import_state })),
      seatedMics: seats.error ? null : [...new Set((seats.data ?? []).filter((s: { session_id: string }) => s.session_id === r.session_id).map((s: { mic: number }) => `mic${s.mic}`))] as string[],
    });
    return health ? { sessionId: r.session_id as string, className: ses?.classes?.name ?? "A class", date: ses?.date ?? "", health } : null;
  }).filter((x): x is Row => x !== null);
}

const TONE: Record<HealthLevel, "success" | "warn" | "danger"> = { ready: "success", warning: "warn", not_ready: "danger" };
const day = (iso: string) => (iso ? new Date(`${iso}T12:00:00+07:00`).toLocaleDateString("en-GB", { timeZone: "Asia/Ho_Chi_Minh", weekday: "short", day: "numeric", month: "short" }) : "");

export function RecordingChecks() {
  const [open, setOpen] = useState(false);
  const q = useQuery({ queryKey: ["fix-it", "recording-checks"], queryFn: readChecks, staleTime: 2 * 60_000, retry: false, refetchOnWindowFocus: false });
  if (q.isLoading || q.isError || q.data == null || !q.data.length) return null;
  const rows = q.data;
  const sum = healthSummary(rows.map((r) => r.health.level));
  const newest = rows[0];
  const missing = (h: RecordingHealth) => h.checks.filter((c) => c.level === "not_ready" || c.level === "warning");
  return (
    <Surface padding="sm" className="mb-6" role={sum.level === "not_ready" ? "alert" : "status"} aria-label="Recording checks">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={sum.level ? TONE[sum.level] : "neutral"}>{sum.level ? LEVEL_WORD[sum.level] : "Nothing to judge yet"}</StatusBadge>
        <span className="font-medium">Lesson recordings</span>
        <span className="text-sm text-hec-ink-soft">{sum.title}</span>
      </div>
      {missing(newest.health).length ? (
        <ul className="mt-1 space-y-1 text-sm" aria-label="What the newest lesson was missing">
          {missing(newest.health).map((c) => (
            <li key={c.id}><span className="text-hec-ink-soft">{newest.className}, {day(newest.date)}: </span>{c.found}{c.todo ? ` ${c.todo}` : ""}</li>
          ))}
        </ul>
      ) : null}
      <div className="mt-2 flex flex-wrap gap-2">
        <Button variant="outline" size="sm" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? "Hide the lessons" : `Show the last ${rows.length === 1 ? "lesson" : `${rows.length} lessons`}`}
        </Button>
        <Button variant="outline" size="sm" disabled={q.isFetching} onClick={() => q.refetch()}>
          {q.isFetching ? "Checking…" : "Check again"}
        </Button>
      </div>
      {open ? (
        <ul className="mt-2 divide-y divide-hec-line text-sm" aria-label="Recording check of the last lessons">
          {rows.map((r) => (
            <li key={r.sessionId} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1.5">
              <span className="font-medium">{r.className}</span>
              <span className="tabular-nums text-hec-ink-soft">{day(r.date)}</span>
              <StatusBadge tone={TONE[r.health.level]}>{LEVEL_WORD[r.health.level]}</StatusBadge>
              <span className="min-w-0 text-hec-ink-soft">
                {r.health.level === "ready" ? "Everything was recorded." : missing(r.health).map((c) => c.title).join("; ") || "Some checks could not be made."}
              </span>
              <Link to={`/teacher/lesson-report/${r.sessionId}?view=processing`} className="underline underline-offset-2">Open the lesson</Link>
            </li>
          ))}
        </ul>
      ) : null}
    </Surface>
  );
}

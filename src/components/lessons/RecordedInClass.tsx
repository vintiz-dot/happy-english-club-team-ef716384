import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Clock, Mic } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  canAddLarkMics, recordedLessonState, startNowMessage, withoutEmptyFailedAttempts,
  type RecordedLessonAction, type RecordedLessonInput, type RecordedLessonMonitor, type RecordedLessonState,
} from "@/lib/recordedLessonState";
import { LarkImport } from "@/components/recorder/LarkImport";
import { MicMapBoard } from "@/components/recorder/MicMapBoard";
import { NotRecordingNow } from "@/components/lessons/NotRecordingNow";

/**
 * "Recorded in class": every lesson the Class recorder has touched in the last three weeks, with
 * what happened to it - how much was recorded, whether the recording failed, whether it is waiting
 * for the lesson monitor (on the school's server, which takes a lesson within a few minutes of its
 * recording finishing) or being transcribed now, and whether the transcript is ready (owner, 25 and
 * 30 Nov 2026). Read through the teacher's own session, so the recorder's own policy decides what is
 * listed (an admin, the class's standing teacher, the teacher of that lesson). It never touches the
 * audio. Every source is read untyped and is optional: a table or function the person may not read
 * leaves its part out (for a teacher the monitor's refusals are not readable, so a lesson that was
 * refused shows as waiting).
 *
 * Lark mics (20261130190000): opening "Add Lark mics" holds the lesson (lesson_monitor_hold), so the
 * monitor waits for the mics; "Done, transcribe now" releases it (lesson_monitor_start_now). When the
 * report was made before the mics were added, "Transcribe again with the mics" replaces it, after the
 * teacher confirms. Without that migration the buttons are simply not shown.
 * The decisions are in src/lib/recordedLessonState.ts (pure, tested).
 */
interface Row {
  id: string; class_id: string; session_id: string | null; session_date: string; status: string;
  scheduled_start: string | null; scheduled_end: string | null; started_at: string | null; completed_at: string | null;
  abandon_reason: string | null; audio_deleted_at: string | null; className: string;
  recordedS: number | null; state: RecordedLessonState;
}

const TONE: Record<RecordedLessonState["tone"], { icon: typeof Clock; cls: string }> = {
  good: { icon: CheckCircle2, cls: "text-emerald-700" },
  wait: { icon: Clock, cls: "text-sky-700" },
  bad: { icon: AlertTriangle, cls: "text-rose-700" },
};

const ACTION_LABEL: Record<RecordedLessonAction, string> = {
  done: "Done, transcribe now",
  now: "Transcribe now",
  again: "Transcribe again with the mics",
};

// Same rule as the server (recorder__mic_target_ok): a complete recording, or one stopped late that holds the lesson.
const larkOffered = (r: Row) => {
  if (!r.scheduled_start || !r.scheduled_end) return false;
  const input: RecordedLessonInput = {
    status: r.status, abandonReason: r.abandon_reason, audioDeleted: !!r.audio_deleted_at, hasReport: false, run: null,
    recordedS: r.recordedS, lessonS: Math.round((Date.parse(r.scheduled_end) - Date.parse(r.scheduled_start)) / 1000),
  };
  return canAddLarkMics(input);
};

const minutes = (s: number | null) => (s == null ? "" : `${Math.round(s / 60)} min`);

export function RecordedInClass({ userId, onAddTranscript }: { userId: string; onAddTranscript: (classId: string, sessionId: string | null) => void }) {
  const [larkFor, setLarkFor] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const q = useQuery<Row[]>({
    queryKey: ["recorded-in-class", userId],
    // Every minute only while a lesson is moving (recording, uploading, waiting, transcribing); otherwise every 5 minutes.
    // This list stays open all day on the classroom laptop, and each read is several requests (Supabase quota, 7 Dec 2026).
    refetchInterval: (query) => {
      const data = (query.state.data ?? []) as Row[];
      const busy = data.some((r) => ["recording", "uploading", "queued", "held", "retry", "running"].includes(r.state?.key));
      return busy ? 60_000 : 5 * 60_000;
    },
    queryFn: async () => {
      const c: any = supabase;
      const from = new Date(Date.now() + 7 * 3600_000 - 21 * 86400_000).toISOString().slice(0, 10);
      const { data, error } = await c.from("class_recordings")
        .select("id, class_id, session_id, session_date, status, scheduled_start, scheduled_end, started_at, completed_at, abandon_reason, audio_deleted_at")
        .eq("purpose", "lesson").neq("status", "armed").gte("session_date", from)
        .order("session_date", { ascending: false }).limit(30);
      if (error) throw new Error(String(error.message ?? error));
      const rows: any[] = data ?? [];
      if (!rows.length) return [];
      const ids = rows.map((r) => r.id);
      const classIds = [...new Set(rows.map((r) => r.class_id))];
      const soft = async (p: PromiseLike<{ data: any[] | null; error: unknown }>) => { try { const r = await p; return r.error ? null : r.data ?? []; } catch { return null; } };
      // One read per recording for its LAST confirmed chunk: a single read of every chunk of 30
      // recordings is thousands of rows, past PostgREST's 1000-row cap, and the newest lesson then
      // read as "no audio was saved" (28 Nov 2026, SKY 1 with all 364 chunks on the server).
      const lastChunks = async () => {
        // One read for all of them (20261207210000_quota_trim.sql); before that migration, one read per recording.
        const one = await soft(c.rpc("recording_last_chunk_ends", { p_recordings: ids }));
        if (one) return one;
        const per = await Promise.all(ids.map((id) => soft(
          // Teacher and room only: a Lark mic's chunk times are on that transmitter's own clock.
          c.from("class_recording_chunks").select("recording_id, t_end_ms").eq("recording_id", id)
            .in("track", ["teacher", "room"]).not("confirmed_at", "is", null)
            .order("t_end_ms", { ascending: false }).limit(1),
        )));
        return per.some((x) => x === null) ? null : per.flat();
      };
      const [cls, chunks, reports, runs, states] = await Promise.all([
        soft(c.from("classes").select("id, name").in("id", classIds)),
        lastChunks(),
        soft(c.from("lesson_monitor_reports").select("recording_id").in("recording_id", ids)),
        soft(c.from("lesson_monitor_runs").select("recording_id, outcome, reason").in("recording_id", ids)),
        // The caller's own lessons only; absent before 20261130190000 (then no hold or start buttons).
        soft(c.rpc("lesson_monitor_recording_states", { p_recordings: ids })),
      ]);
      const name = new Map<string, string>((cls ?? []).map((x: any) => [x.id, x.name]));
      const endMs = new Map<string, number>();
      for (const k of chunks ?? []) endMs.set(k.recording_id, Math.max(endMs.get(k.recording_id) ?? 0, Number(k.t_end_ms) || 0));
      const reported = new Set<string>((reports ?? []).map((x: any) => x.recording_id));
      for (const s of states ?? []) if (s.has_report) reported.add(s.recording_id);
      const run = new Map<string, { outcome: string; reason: string | null }>((runs ?? []).map((x: any) => [x.recording_id, x]));
      const monitor = new Map<string, RecordedLessonMonitor>((states ?? []).map((s: any) => [s.recording_id, {
        holdUntil: s.hold_until ?? null, running: !!s.running, importing: !!s.importing,
        micTracks: Number(s.mic_tracks) || 0, reportMicTracks: Number(s.report_mic_tracks) || 0, monitorOn: s.monitor_on !== false,
      }]));
      return withoutEmptyFailedAttempts(rows.map((r) => {
        const recordedS = chunks ? (endMs.has(r.id) ? Math.round(endMs.get(r.id)! / 1000) : 0) : null;
        const lessonS = r.scheduled_start && r.scheduled_end ? Math.round((Date.parse(r.scheduled_end) - Date.parse(r.scheduled_start)) / 1000) : null;
        return {
          ...r, className: name.get(r.class_id) ?? "A class", recordedS,
          state: recordedLessonState({
            status: r.status, abandonReason: r.abandon_reason, audioDeleted: !!r.audio_deleted_at,
            hasReport: reported.has(r.id), run: run.get(r.id) ?? null, recordedS, lessonS, monitor: monitor.get(r.id) ?? null,
          }),
        } as Row;
      }));
    },
  });
  const rows = q.data ?? [];
  // 30 Nov 2026 (Mars): a lesson armed and NOT recording is said first, with "Start recording now".
  const notRecording = <NotRecordingNow userId={userId} />;
  if (q.isError || !rows.length) return notRecording; // no recordings (or none readable): nothing else to say

  const waiting = rows.filter((r) => ["queued", "held", "retry"].includes(r.state.key)).length;
  const note = (id: string, text: string | null) => setNotes((n) => {
    const next = { ...n };
    if (text) next[id] = text; else delete next[id];
    return next;
  });

  // Opening "Add Lark mics" holds the lesson so the monitor waits for the mics (best effort: without the
  // migration, or when it fails, the import still opens and the monitor behaves as before). The row's own
  // words then say what happens next, also when it is being transcribed already.
  const openLark = async (id: string) => {
    setLarkFor(id);
    note(id, null);
    try { await (supabase as any).rpc("lesson_monitor_hold", { p_recording: id }); } catch { /* no hold: nothing to undo */ }
    void q.refetch();
  };

  const start = async (r: Row, action: RecordedLessonAction) => {
    if (action === "again" && !window.confirm(
      "Transcribe this lesson again with the Lark mics?\n\nThe current report, and any voices you named in it, will be replaced. "
      + "The new report is usually ready within two hours.")) return;
    setBusy(r.id);
    try {
      const { data, error } = await (supabase as any).rpc("lesson_monitor_start_now", { p_recording: r.id, p_replace_report: action === "again" });
      // A plain start needs no note: the row then reads "In the queue: transcription starts within a few minutes."
      note(r.id, error ? `It could not be started: ${String(error.message ?? error).slice(0, 160)}`
        : data?.ok && !data.replaced ? null : startNowMessage(data));
      if (!error && data?.ok && larkFor === r.id) setLarkFor(null);
    } catch {
      note(r.id, startNowMessage(null));
    } finally {
      setBusy(null);
      void q.refetch();
    }
  };

  return (
    <>
    {notRecording}
    <Card data-recorded-in-class="">
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2"><Mic className="h-4 w-4" aria-hidden /> Recorded in class</CardTitle>
        <p className="text-sm text-muted-foreground">
          Lesson audio is secured end to end: it is sent only over encrypted connections, kept in the school's private storage, and used only to make the transcript. {waiting > 0
            ? `${waiting} lesson${waiting === 1 ? " is" : "s are"} waiting to be transcribed.`
            : "Nothing is waiting to be transcribed."} A lesson is transcribed within a few minutes of its recording finishing, and its audio is deleted from the server a few hours after the transcript is saved.
          Using Lark mics? A class that used them last time waits for them by itself and starts about 10 minutes after the last transmitter is in (or after 6 hours). No mics for a lesson? Press "Done, transcribe now".
          If a lesson failed or is not transcribed, paste a transcript yourself.
        </p>
      </CardHeader>
      <CardContent>
        <ul className="divide-y text-sm">
          {rows.map((r) => {
            const T = TONE[r.state.tone];
            const action = r.state.action;
            return (
              <li key={r.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0">
                  <span className="font-medium">{r.className}</span>
                  <span className="text-muted-foreground"> · {r.session_date}</span>
                  <span className={`flex items-center gap-1.5 ${T.cls}`}><T.icon className="h-4 w-4 shrink-0" aria-hidden />{r.state.text}</span>
                  {r.recordedS != null && r.recordedS > 0 && <span className="block text-xs text-muted-foreground">{minutes(r.recordedS)} recorded{r.state.lessonMin ? ` of a ${r.state.lessonMin} min lesson` : ""}</span>}
                  {notes[r.id] && <span className="block text-xs text-foreground mt-0.5" role="status">{notes[r.id]}</span>}
                </span>
                <span className="flex flex-wrap gap-2">
                  {larkOffered(r) && larkFor !== r.id && (
                    <Button size="sm" variant="outline" className="min-h-9" onClick={() => void openLark(r.id)}>Add Lark mics</Button>
                  )}
                  {action && (
                    <Button size="sm" variant={action === "now" ? "outline" : "default"} className="min-h-9" disabled={busy === r.id}
                      onClick={() => void start(r, action)}>
                      {busy === r.id ? "Starting..." : ACTION_LABEL[action]}
                    </Button>
                  )}
                  {r.state.canPaste && (
                    <Button size="sm" variant="outline" className="min-h-9" onClick={() => onAddTranscript(r.class_id, r.session_id)}>Paste a transcript</Button>
                  )}
                </span>
                {larkFor === r.id && r.scheduled_start && r.scheduled_end && (
                  <div className="basis-full space-y-3">
                    {/* Owner, 30 Nov 2026: the seating chart beside the mics - as set in class, or set here if it was not. */}
                    {r.session_id && <MicMapBoard sessionId={r.session_id} classId={r.class_id} afterClass />}
                    <LarkImport recordingId={r.id} label={`${r.className}, ${r.session_date}`} scheduledStart={r.scheduled_start} scheduledEnd={r.scheduled_end} onClose={() => { setLarkFor(null); void q.refetch(); }} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
    </>
  );
}

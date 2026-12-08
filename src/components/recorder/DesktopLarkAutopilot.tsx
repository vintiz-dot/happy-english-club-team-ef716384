import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronUp, Mic } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { desktop, recordedHere, type DesktopDrive } from "@/lib/desktop";
import { useLarkImports } from "@/lib/larkImports";
import { pickTargets, shouldStartNow, unknownDrives, type LessonRow } from "@/lib/larkImports/autopilot";
import { lessonWindow } from "@/lib/larkImports/drives";
import { lessonCutAt } from "@/lib/larkImports/lessonCut";
import { larkPanelIsOpen, subscribeLarkPanel } from "@/lib/larkImports/panelOpen";
import { LARK_PAGE } from "@/lib/larkImports/words";
import { LarkAutoImport } from "./LarkAutoImport";

/**
 * The classroom laptop's background Lark import (owner, 5 Dec 2026). Mounted once in App, inside the auth provider;
 * draws nothing anywhere but the desktop app (classroom-laptop/), and nothing there until a transmitter is plugged
 * in. The app reads the drive letters itself (window closed or not) and hands this the drives holding a
 * transmitter's number file. Then this:
 *   - picks the lessons: EVERY one recorded on THIS laptop that ended within 12 hours (autopilot.ts), each taking
 *     only the files recorded during it (Venus and Mars, 7 Dec 2026: one transmitter recorded both);
 *   - holds that lesson for the mics (lesson_monitor_hold, as opening "Add Lark mics" does);
 *   - runs the same "Plug in, and it uploads" panel (LarkAutoImport.tsx) for it, in a small card at the corner,
 *     so every check, the queue, the clearing of the transmitter and the words are the existing ones;
 *   - once all four mics are on the server and checked, releases the lesson to the monitor ("Done, transcribe now").
 * It steps aside while an "Add Lark mics" panel is open in the app (both would start the same upload).
 */

const DONE_REFRESH_MS = 20_000;
const STALL_MS = 15 * 60_000;

async function loadLessons(ids: string[]): Promise<LessonRow[]> {
  if (!ids.length) return [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the table is not in the generated types
  const c: any = supabase;
  const { data, error } = await c.from("class_recordings")
    .select("id, status, audio_deleted_at, scheduled_start, scheduled_end, started_at, ended_at, session_date, class_id").in("id", ids);
  if (error) throw new Error(String(error.message ?? error));
  const rows: { id: string; status: string; audio_deleted_at: string | null; scheduled_start: string | null; scheduled_end: string | null; started_at: string | null; ended_at: string | null; session_date: string; class_id: string }[] = data ?? [];
  const classIds = [...new Set(rows.map((r) => r.class_id))];
  const names = new Map<string, string>();
  if (classIds.length) {
    const { data: cls } = await c.from("classes").select("id, name").in("id", classIds);
    for (const x of cls ?? []) names.set(x.id, x.name);
  }
  return rows.map((r) => ({ ...r, label: `${names.get(r.class_id) ?? "A class"}, ${r.session_date}` }));
}

async function completeMics(recordingId: string): Promise<number[]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the table is not in the generated types
  const { data } = await (supabase as any).from("class_recording_tracks").select("track, import_state").eq("recording_id", recordingId).like("track", "mic%");
  return ((data ?? []) as { track: string; import_state: string | null }[])
    .filter((t) => t.import_state === "complete" && /^mic[1-8]$/.test(t.track)).map((t) => Number(t.track.slice(3)));
}

type Seen = { tagIds: string[]; lines: string[]; needsTeacher: boolean };
const NOTHING: Seen = { tagIds: [], lines: [], needsTeacher: false };

export function DesktopLarkAutopilot() {
  const app = desktop();
  const { user, role, loading } = useAuth();
  const staff = !loading && !!user && (role === "teacher" || role === "admin");
  const [drives, setDrives] = useState<DesktopDrive[]>([]);
  const [targets, setTargets] = useState<ReturnType<typeof pickTargets>>({ go: [], wait: null });
  const [seenBy, setSeenBy] = useState<Record<string, Seen>>({});
  const [open, setOpen] = useState(true);
  const panelOpen = useSyncExternalStore(subscribeLarkPanel, larkPanelIsOpen, larkPanelIsOpen);
  const jobs = useLarkImports();
  const shown = useRef(false);

  useEffect(() => (app && staff ? app.onDrives(setDrives) : undefined), [app, staff]);

  const plugged = drives.filter((d) => d.tag && d.wavs > 0);
  // A transmitter with recordings and no number file (7 Dec 2026: transmitter 4 was never numbered, so it was never
  // seen): the teacher names it from its sticker, once. Only in an app that can write the number file.
  const unnumbered = app?.numberDrive ? drives.filter((d) => !d.tag && d.unnumbered && d.wavs > 0) : [];
  const goIds = targets.go.map((l) => l.id);
  const jobGoing = jobs.some((j) => goIds.includes(j.recordingId) && j.phase !== "done");
  const active = staff && !!app && (plugged.length > 0 || jobGoing || unnumbered.length > 0);

  // Which lessons: asked again when transmitters appear, and every minute while any is plugged in.
  const pluggedKey = plugged.map((d) => d.tag!.id).sort().join(",");
  useEffect(() => {
    if (!active) return;
    let stop = false;
    const look = async () => {
      const here = recordedHere();
      const rows = await loadLessons(here.map((r) => r.id)).catch(() => null);
      if (!stop && rows) setTargets(pickTargets(rows, here, Date.now()));
    };
    void look();
    const t = setInterval(() => void look(), 60_000);
    return () => { stop = true; clearInterval(t); };
  }, [active, pluggedKey]);

  const onScan = useCallback((id: string, s: Seen) => setSeenBy((o) => ({ ...o, [id]: s })), []);
  const seen = useMemo<Seen>(() => {
    const all = targets.go.map((l) => ({ l, s: seenBy[l.id] ?? NOTHING }));
    return {
      tagIds: [...new Set(all.flatMap((x) => x.s.tagIds))],
      lines: all.flatMap((x) => x.s.lines.map((line) => (targets.go.length > 1 ? `${x.l.label}: ${line}` : line))),
      needsTeacher: all.some((x) => x.s.needsTeacher),
    };
  }, [targets.go, seenBy]);
  const strangers = unknownDrives(plugged, seen.tagIds);
  const none = !targets.go.length && !targets.wait;
  // An upload of this laptop's that cannot go on without the teacher (Venus, 7 Dec 2026, sat for hours): the window
  // comes up and the tray says so, instead of waiting quietly.
  const waitingJobs = jobs.filter((j) => goIds.includes(j.recordingId)
    && (j.phase === "needs_permission" || j.phase === "needs_files" || (j.phase === "paused" && j.wanted === "run")));
  // How far each running upload is, and whether it has moved in the last STALL_MS (for the tray and the app's log).
  const progress = jobs.filter((j) => goIds.includes(j.recordingId) && j.phase === "running").map((j) => {
    let done = 0, total = 0;
    for (const st of Object.values(j.states)) { const x = st as { done?: number; total?: number }; done += x.done ?? 0; total += x.total ?? 0; }
    return { id: j.recordingId, label: j.label, done, total };
  });
  const moved = useRef(new Map<string, { done: number; at: number }>());
  const [tick, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 60_000); return () => clearInterval(t); }, []);
  const now = Date.now();
  for (const p of progress) {
    const m = moved.current.get(p.id);
    if (!m || m.done !== p.done) moved.current.set(p.id, { done: p.done, at: now });
  }
  const stalled = progress.filter((p) => now - (moved.current.get(p.id)?.at ?? now) > STALL_MS);
  const needsTeacher = seen.needsTeacher || strangers.length > 0 || (plugged.length > 0 && none) || waitingJobs.length > 0 || stalled.length > 0 || unnumbered.length > 0;

  // Tell the app (tray words), and bring the window up once when the teacher is needed.
  useEffect(() => {
    if (!app) return;
    const lines = [
      ...unnumbered.map((d) => `A transmitter at ${d.root} has ${d.wavs} recording${d.wavs === 1 ? "" : "s"} but no number. Open HEC Classroom and choose the number on its sticker.`),
      ...progress.map((p) => stalled.includes(p)
        ? `${p.label}: the Lark upload has not moved for ${Math.round(STALL_MS / 60000)} minutes (${p.done} of ${p.total} parts). Check the internet, or press Pause then Continue.`
        : `${p.label}: Lark upload ${p.done} of ${p.total} parts sent.`),
      ...waitingJobs.map((j) => `${j.label}: the Lark upload is waiting for you. Open HEC Classroom and press ${j.phase === "needs_permission" ? "Allow" : j.phase === "needs_files" ? "the button to choose the files" : "Continue"}.`), ...seen.lines, ...strangers.map((d) => `Transmitter ${d.tag!.transmitter} at ${d.root}: this computer has not been shown that drive yet.`)];
    try { app.reportLark({ lesson: targets.go.length ? targets.go.map((l) => l.label).join(" + ") : null, seenTags: seen.tagIds, lines }); } catch { /* older app */ }
    if (needsTeacher && active && !shown.current) { shown.current = true; setOpen(true); try { app.show(); } catch { /* older app */ } }
    if (!needsTeacher) shown.current = false;
  }, [app, active, needsTeacher, seen, strangers.length, targets, waitingJobs.length, tick, progress.map((p) => p.done).join(), stalled.length, unnumbered.map((d) => d.root).join()]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!active || panelOpen) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[60] w-[min(28rem,calc(100vw-2rem))] max-h-[70vh] overflow-y-auto rounded-lg border bg-background shadow-lg text-sm" data-desktop-lark="">
      <button type="button" className="w-full flex items-center gap-2 px-3 py-2 font-medium text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <Mic className="h-4 w-4" aria-hidden />
        <span className="flex-1">Lark mics{targets.go.length ? `: ${targets.go.map((l) => l.label).join(" + ")}` : ""}</span>
        {open ? <ChevronDown className="h-4 w-4" aria-hidden /> : <ChevronUp className="h-4 w-4" aria-hidden />}
      </button>
      {/* Hidden, never unmounted: the panels inside keep looking at the drives and starting the uploads. */}
      <div className={open ? "px-3 pb-3 space-y-2" : "hidden"}>
          {unnumbered.map((d) => (
            <NumberDrive key={d.root} drive={d} taken={plugged.map((p) => p.tag!.transmitter)} />
          ))}
          {none && plugged.length > 0 && (
            <p>
              A transmitter is plugged in, but no lesson was recorded on this laptop in the last 12 hours, so the app
              does not know which lesson it belongs to. Choose the lesson in{" "}
              <Link className="underline" to={LARK_PAGE}>Recorded in class</Link> and press "Add Lark mics".
            </p>
          )}
          {targets.wait && <p>Transmitters found for {targets.wait.lesson.label}. They upload by themselves once {targets.wait.why}; keep them plugged in.</p>}
          {targets.go.length > 0 && (
            <p className="text-xs text-muted-foreground">
              You may leave: the upload carries on with this window closed, as long as the laptop stays on, plugged in
              to power, with the transmitters in. Each recording goes to the lesson it was recorded in, and each
              transmitter is cleared and announced only when the server has checked everything on it.
            </p>
          )}
          {targets.go.length > 0 && strangers.map((d) => (
            <p key={d.root} className="text-amber-700">
              Transmitter {d.tag!.transmitter} is at {d.root}, a drive this computer has not been shown yet: press
              "Add a transmitter to this computer" below and choose {d.root} (once for that drive letter).
            </p>
          ))}
          {targets.go.map((l) => (
            <LessonMics key={l.id} lesson={l} plugged={plugged.length > 0} titled={targets.go.length > 1} onScan={onScan} />
          ))}
          <Button size="sm" variant="ghost" className="min-h-9" onClick={() => setOpen(false)}>Hide</Button>
      </div>
    </div>
  );
}

/** "Which mic is this?" for a transmitter with recordings and no number file: the sticker's number, once. */
function NumberDrive({ drive, taken }: { drive: DesktopDrive; taken: number[] }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pick = async (n: number) => {
    const app = desktop();
    if (!app?.numberDrive) return;
    setBusy(true); setError(null);
    try {
      const r = await app.numberDrive(drive.root, n);
      if (!r.ok) setError(r.error ?? "It could not be numbered");
    } catch (e) { setError(String((e as Error)?.message ?? e)); }
    finally { setBusy(false); }
  };
  return (
    <div className="rounded-md border border-amber-300 bg-amber-50 p-2 space-y-2" data-lark-unnumbered={drive.root}>
      <p>
        A Lark transmitter at {drive.root} has {drive.wavs} recording{drive.wavs === 1 ? "" : "s"} but no number yet.
        Which number is on its sticker?
      </p>
      <div className="flex gap-2">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
          <Button key={n} size="sm" variant="outline" className="min-h-9 min-w-9" disabled={busy || taken.includes(n)}
            title={taken.includes(n) ? `Transmitter ${n} is already plugged in` : undefined} onClick={() => void pick(n)}>{n}</Button>
        ))}
      </div>
      {error && <p className="text-red-700">{error}</p>}
    </div>
  );
}

/** One lesson's mics: its hold, what the server holds, its release, and its own "Plug in, and it uploads" panel. */
function LessonMics({ lesson, plugged, titled, onScan }: { lesson: LessonRow; plugged: boolean; titled: boolean; onScan: (id: string, s: Seen) => void }) {
  const jobs = useLarkImports();
  const job = jobs.find((j) => j.recordingId === lesson.id);
  const jobGoing = !!job && job.phase !== "done";
  const [done, setDone] = useState<number[]>([]);
  const held = useRef(false);
  const released = useRef(false);

  // Hold the lesson for the mics (once; best effort, as "Add Lark mics" does).
  useEffect(() => {
    if (!plugged || held.current) return;
    held.current = true;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the rpc is not in the generated types
    void (async () => { try { await (supabase as any).rpc("lesson_monitor_hold", { p_recording: lesson.id }); } catch { /* no hold: the import still runs */ } })();
  }, [plugged, lesson.id]);

  const refreshDone = useCallback(async () => { setDone(await completeMics(lesson.id).catch(() => [])); }, [lesson.id]);
  useEffect(() => {
    void refreshDone();
    const t = setInterval(() => void refreshDone(), DONE_REFRESH_MS);
    return () => clearInterval(t);
  }, [refreshDone, job?.phase]);
  const doneSet = useMemo(() => new Set(done), [done]);

  // All four on the server and checked: the lesson goes to the monitor now, as "Done, transcribe now" does.
  useEffect(() => {
    if (!shouldStartNow(done, jobGoing, released.current)) return;
    released.current = true;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the rpc is not in the generated types
    void (async () => { try { await (supabase as any).rpc("lesson_monitor_start_now", { p_recording: lesson.id, p_replace_report: false }); } catch { /* the hold lapses by itself */ } })();
  }, [lesson.id, done, jobGoing]);

  const scan = useCallback((s: Seen) => onScan(lesson.id, s), [onScan, lesson.id]);
  return (
    <div className="space-y-1">
      {titled && <p className="font-medium">{lesson.label}</p>}
      <LarkAutoImport recordingId={lesson.id} label={lesson.label} doneOnServer={doneSet} onScan={scan} window={lessonWindow(lesson)} cutAt={lessonCutAt(lesson.scheduled_end)}
        lessonMs={Date.parse(lesson.scheduled_end!) - Date.parse(lesson.scheduled_start!)} />
      {doneSet.size === 4 && <p className="text-emerald-700">All four mics are on the server; the lesson goes to the transcription now.</p>}
    </div>
  );
}

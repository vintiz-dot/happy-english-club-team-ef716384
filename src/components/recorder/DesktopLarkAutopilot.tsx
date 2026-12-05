import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronUp, Mic } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { desktop, recordedHere, type DesktopDrive } from "@/lib/desktop";
import { useLarkImports } from "@/lib/larkImports";
import { pickTarget, shouldStartNow, unknownDrives, type LessonRow, type Target } from "@/lib/larkImports/autopilot";
import { larkPanelIsOpen, subscribeLarkPanel } from "@/lib/larkImports/panelOpen";
import { LARK_PAGE } from "@/lib/larkImports/words";
import { LarkAutoImport } from "./LarkAutoImport";

/**
 * The classroom laptop's background Lark import (owner, 5 Dec 2026). Mounted once in App, inside the auth provider;
 * draws nothing anywhere but the desktop app (classroom-laptop/), and nothing there until a transmitter is plugged
 * in. The app reads the drive letters itself (window closed or not) and hands this the drives holding a
 * transmitter's number file. Then this:
 *   - picks the lesson: the newest one recorded on THIS laptop that ended within 12 hours (autopilot.ts);
 *   - holds that lesson for the mics (lesson_monitor_hold, as opening "Add Lark mics" does);
 *   - runs the same "Plug in, and it uploads" panel (LarkAutoImport.tsx) for it, in a small card at the corner,
 *     so every check, the queue, the clearing of the transmitter and the words are the existing ones;
 *   - once all four mics are on the server and checked, releases the lesson to the monitor ("Done, transcribe now").
 * It steps aside while an "Add Lark mics" panel is open in the app (both would start the same upload).
 */

const DONE_REFRESH_MS = 20_000;

async function loadLessons(ids: string[]): Promise<LessonRow[]> {
  if (!ids.length) return [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the table is not in the generated types
  const c: any = supabase;
  const { data, error } = await c.from("class_recordings")
    .select("id, status, audio_deleted_at, scheduled_start, scheduled_end, session_date, class_id").in("id", ids);
  if (error) throw new Error(String(error.message ?? error));
  const rows: { id: string; status: string; audio_deleted_at: string | null; scheduled_start: string | null; scheduled_end: string | null; session_date: string; class_id: string }[] = data ?? [];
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
    .filter((t) => t.import_state === "complete" && /^mic[1-4]$/.test(t.track)).map((t) => Number(t.track.slice(3)));
}

export function DesktopLarkAutopilot() {
  const app = desktop();
  const { user, role, loading } = useAuth();
  const staff = !loading && !!user && (role === "teacher" || role === "admin");
  const [drives, setDrives] = useState<DesktopDrive[]>([]);
  const [target, setTarget] = useState<Target>({ kind: "none" });
  const [done, setDone] = useState<number[]>([]);
  const [seen, setSeen] = useState<{ tagIds: string[]; lines: string[]; needsTeacher: boolean }>({ tagIds: [], lines: [], needsTeacher: false });
  const [open, setOpen] = useState(true);
  const panelOpen = useSyncExternalStore(subscribeLarkPanel, larkPanelIsOpen, larkPanelIsOpen);
  const jobs = useLarkImports();
  const held = useRef(new Set<string>());
  const released = useRef(new Set<string>());
  const shown = useRef(false);

  useEffect(() => (app && staff ? app.onDrives(setDrives) : undefined), [app, staff]);

  const plugged = drives.filter((d) => d.tag && d.wavs > 0);
  const lessonId = target.kind === "go" ? target.lesson.id : null;
  const job = lessonId ? jobs.find((j) => j.recordingId === lessonId) : undefined;
  const jobGoing = !!job && job.phase !== "done";
  const active = staff && !!app && (plugged.length > 0 || jobGoing);

  // Which lesson: asked again when transmitters appear, and every minute while any is plugged in.
  const pluggedKey = plugged.map((d) => d.tag!.id).sort().join(",");
  useEffect(() => {
    if (!active) return;
    let stop = false;
    const look = async () => {
      const here = recordedHere();
      const rows = await loadLessons(here.map((r) => r.id)).catch(() => null);
      if (!stop && rows) setTarget(pickTarget(rows, here, Date.now()));
    };
    void look();
    const t = setInterval(() => void look(), 60_000);
    return () => { stop = true; clearInterval(t); };
  }, [active, pluggedKey]);

  // Hold the lesson for the mics (once per lesson; best effort, as "Add Lark mics" does).
  useEffect(() => {
    if (!lessonId || !plugged.length || held.current.has(lessonId)) return;
    held.current.add(lessonId);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the rpc is not in the generated types
    void (async () => { try { await (supabase as any).rpc("lesson_monitor_hold", { p_recording: lessonId }); } catch { /* no hold: the import still runs */ } })();
  }, [lessonId, plugged.length]);

  // What the server holds for this lesson's mics (the panel's "already added", and the release below).
  const refreshDone = useCallback(async () => { if (lessonId) setDone(await completeMics(lessonId).catch(() => [])); }, [lessonId]);
  useEffect(() => {
    if (!active || !lessonId) return;
    void refreshDone();
    const t = setInterval(() => void refreshDone(), DONE_REFRESH_MS);
    return () => clearInterval(t);
  }, [active, lessonId, refreshDone, job?.phase]);
  const doneSet = useMemo(() => new Set(done), [done]);

  // All four on the server and checked: the lesson goes to the monitor now, as "Done, transcribe now" does.
  useEffect(() => {
    if (!lessonId || !shouldStartNow(done, jobGoing, released.current.has(lessonId))) return;
    released.current.add(lessonId);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the rpc is not in the generated types
    void (async () => { try { await (supabase as any).rpc("lesson_monitor_start_now", { p_recording: lessonId, p_replace_report: false }); } catch { /* the hold lapses by itself */ } })();
  }, [lessonId, done, jobGoing]);

  const onScan = useCallback((s: { tagIds: string[]; lines: string[]; needsTeacher: boolean }) => setSeen(s), []);
  const strangers = unknownDrives(plugged, seen.tagIds);
  const needsTeacher = seen.needsTeacher || strangers.length > 0 || (plugged.length > 0 && target.kind === "none");

  // Tell the app (tray words), and bring the window up once when the teacher is needed.
  useEffect(() => {
    if (!app) return;
    const lines = [...seen.lines, ...strangers.map((d) => `Transmitter ${d.tag!.transmitter} at ${d.root}: this computer has not been shown that drive yet.`)];
    try { app.reportLark({ lesson: target.kind === "go" ? target.lesson.label : null, seenTags: seen.tagIds, lines }); } catch { /* older app */ }
    if (needsTeacher && active && !shown.current) { shown.current = true; setOpen(true); try { app.show(); } catch { /* older app */ } }
    if (!needsTeacher) shown.current = false;
  }, [app, active, needsTeacher, seen, strangers.length, target]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!active || panelOpen) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[60] w-[min(28rem,calc(100vw-2rem))] rounded-lg border bg-background shadow-lg text-sm" data-desktop-lark="">
      <button type="button" className="w-full flex items-center gap-2 px-3 py-2 font-medium text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <Mic className="h-4 w-4" aria-hidden />
        <span className="flex-1">Lark mics{target.kind !== "none" ? `: ${target.lesson.label}` : ""}</span>
        {open ? <ChevronDown className="h-4 w-4" aria-hidden /> : <ChevronUp className="h-4 w-4" aria-hidden />}
      </button>
      {/* Hidden, never unmounted: the panel inside keeps looking at the drives and starting the upload. */}
      <div className={open ? "px-3 pb-3 space-y-2" : "hidden"}>
          {target.kind === "none" && (
            <p>
              A transmitter is plugged in, but no lesson was recorded on this laptop in the last 12 hours, so the app
              does not know which lesson it belongs to. Choose the lesson in{" "}
              <Link className="underline" to={LARK_PAGE}>Recorded in class</Link> and press "Add Lark mics".
            </p>
          )}
          {target.kind === "wait" && <p>Transmitters found for {target.lesson.label}. They upload by themselves once {target.why}; keep them plugged in.</p>}
          {target.kind === "go" && (
            <>
              <p className="text-xs text-muted-foreground">
                You may leave: the upload carries on with this window closed, as long as the laptop stays on, plugged in
                to power, with the transmitters in. Each transmitter is cleared and announced when the server has checked it.
              </p>
              {strangers.map((d) => (
                <p key={d.root} className="text-amber-700">
                  Transmitter {d.tag!.transmitter} is at {d.root}, a drive this computer has not been shown yet: press
                  "Add a transmitter to this computer" below and choose {d.root} (once for that drive letter).
                </p>
              ))}
              <LarkAutoImport recordingId={target.lesson.id} label={target.lesson.label} doneOnServer={doneSet} onScan={onScan}
                lessonMs={Date.parse(target.lesson.scheduled_end!) - Date.parse(target.lesson.scheduled_start!)} />
              {doneSet.size === 4 && <p className="text-emerald-700">All four mics are on the server; the lesson goes to the transcription now.</p>}
            </>
          )}
          <Button size="sm" variant="ghost" className="min-h-9" onClick={() => setOpen(false)}>Hide</Button>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronUp, Mic } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { desktop, recordedHere, type DesktopDrive } from "@/lib/desktop";
import { useLarkImports } from "@/lib/larkImports";
import { larkPanelIsOpen, subscribeLarkPanel } from "@/lib/larkImports/panelOpen";
import { LOOK_BACK_MS, pickLessons } from "@/lib/larkImports/selectUpload";
import { loadLessons, serverTakesEarlyMics } from "@/lib/larkImports/serverMics";
import { larkWatchOn } from "@/lib/larkImports/watch";
import { LARK_PAGE } from "@/lib/larkImports/words";
import { LarkDrivesUpload, type LessonsNow } from "./LarkDrivesUpload";

/**
 * The classroom laptop's Lark mics card (owner, 10 Dec 2026: "remove automatic upload. i plug the drives, then
 * select all the drives ..."). Mounted once in App, inside the auth provider; draws nothing anywhere but the HEC
 * Classroom app (classroom-laptop/), and nothing there until a transmitter with recordings is plugged in or an upload
 * is going (after a press it stays up while a numbered transmitter is plugged in: the after summary).
 *
 * It only hosts the tick-read-upload panel (LarkDrivesUpload.tsx) for the lessons recorded on THIS laptop in the
 * last 36 hours (selectUpload.ts pickLessons), and repeats what the panel says to the app's tray and log.
 * It starts nothing and never brings the window to the front (10 Dec 2026: nothing the laptop shows by itself may
 * cover the screen or take focus): the card sits at the corner and the teacher opens the window when they plug in.
 * It steps aside while an "Add Lark mics" panel is open (that panel shows the same transmitters for its one lesson).
 */

const HOURS = Math.round(LOOK_BACK_MS / 3600_000);
export const NO_LESSON_HERE = `No lesson was recorded on this laptop in the last ${HOURS} hours, so nothing here says which lesson these transmitters belong to. Open the lesson in Recorded in class and press "Add Lark mics".`;

async function lessonsRecordedHere(): Promise<LessonsNow> {
  const here = recordedHere();
  const rows = await loadLessons(here.map((r) => r.id));
  const lessons = pickLessons(rows, here, Date.now(), await serverTakesEarlyMics());
  return { lessons, none: lessons.length ? null : NO_LESSON_HERE };
}

export function DesktopLarkMics() {
  const app = desktop();
  const { user, role, loading } = useAuth();
  const staff = !loading && !!user && (role === "teacher" || role === "admin");
  const [drives, setDrives] = useState<DesktopDrive[]>([]);
  const [open, setOpen] = useState(true);
  const panelOpen = useSyncExternalStore(subscribeLarkPanel, larkPanelIsOpen, larkPanelIsOpen);
  const jobs = useLarkImports();

  useEffect(() => (app && staff ? app.onDrives(setDrives) : undefined), [app, staff]);

  const withRecordings = drives.filter((d) => d.wavs > 0 && (d.tag || d.unnumbered));
  const going = jobs.filter((j) => j.phase !== "done" && j.phase !== "elsewhere");
  // After a press the card stays while a numbered transmitter is plugged in, emptied or not: it is the after summary.
  const afterPress = drives.some((d) => d.tag) && larkWatchOn();
  const active = staff && !!app && (withRecordings.length > 0 || going.length > 0 || afterPress);
  const unnumbered = drives.filter((d) => !d.tag && d.unnumbered && d.wavs > 0);
  const unnumberedKey = unnumbered.map((d) => d.root).join();

  // The tray and the app's log say what the card says. Nothing while the card is away: "Add Lark mics" says its own.
  const [said, setSaid] = useState<{ lesson: string | null; lines: string[] }>({ lesson: null, lines: [] });
  const onLines = useCallback((r: { lesson: string | null; lines: string[] }) => setSaid(r), []);
  const saidKey = `${said.lesson}|${said.lines.join("|")}`;
  useEffect(() => {
    if (!app || !staff) return;
    const lines = active && !panelOpen ? [
      ...unnumbered.map((d) => `A transmitter at ${d.root} has ${d.wavs} recording${d.wavs === 1 ? "" : "s"} but no number. Open HEC Classroom and choose the number on its sticker.`),
      ...said.lines,
    ] : [];
    try { app.reportLark({ lesson: active && !panelOpen ? said.lesson : null, seenTags: [], lines }); } catch { /* older app */ }
  }, [app, staff, active, panelOpen, saidKey, unnumberedKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!active || panelOpen) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[60] w-[min(30rem,calc(100vw-2rem))] max-h-[75vh] overflow-y-auto rounded-lg border bg-background shadow-lg text-sm" data-desktop-lark="">
      <button type="button" className="w-full flex items-center gap-2 px-3 py-2 font-medium text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <Mic className="h-4 w-4" aria-hidden />
        <span className="flex-1">Lark mics{said.lesson ? `: ${said.lesson}` : ""}</span>
        {open ? <ChevronDown className="h-4 w-4" aria-hidden /> : <ChevronUp className="h-4 w-4" aria-hidden />}
      </button>
      {/* Hidden, never unmounted: after a press the panel keeps reading what the server has checked. */}
      <div className={open ? "px-3 pb-3 space-y-2" : "hidden"}>
        <LarkDrivesUpload getLessons={lessonsRecordedHere} onLines={onLines} />
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="ghost" className="min-h-9" onClick={() => setOpen(false)}>Hide</Button>
          <Link className="underline text-xs text-muted-foreground" to={LARK_PAGE}>Another lesson? Recorded in class</Link>
        </div>
      </div>
    </div>
  );
}

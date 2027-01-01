import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, HardDrive, Loader2, RotateCcw, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { desktop, desktopLark, type DesktopDrive } from "@/lib/desktop";
import { larkImports, useLarkImports } from "@/lib/larkImports";
import { headerOf, openDriveFiles, type AppFileRef } from "@/lib/larkImports/appFiles";
import { clearSig, fileSig } from "@/lib/larkImports/drives";
import { txEnded, type LarkJobItem, type PickedFile } from "@/lib/larkImports/queue";
import {
  clearTotal, clock, heldLines, leftOutLines, micLine, micTone, planLine, planUpload, readyOf, uploadButton,
  type PlanLesson, type ReadDrive, type ReadFile, type UploadPlan,
} from "@/lib/larkImports/selectUpload";
import { checkedElsewhere, holdForMics, loadServerMics, sentElsewhere } from "@/lib/larkImports/serverMics";
import { startWatch, WATCH_FOR_MS, watchUntil } from "@/lib/larkImports/watch";
import { jobLine } from "@/lib/larkImports/words";
import type { WavInfo } from "@/lib/recorder/larkImport";

/**
 * Lark mics: tick the drives, read them, upload (owner, 10 Dec 2026: "remove automatic upload. i plug the drives,
 * then select all the drives the app reads the drives finds the transmitter numbers by the json file ignores the
 * files that dont belong to that class and then uploads all valid files"). Only in the HEC Classroom app, which
 * lists the drives and hands over their recordings with no folder dialog (src/lib/desktop.ts `lark`).
 *
 * NOTHING here starts an upload by itself: the teacher presses Read (the before summary: what goes to which lesson,
 * what is left out and why), then Upload. The upload itself is the app's one queue (src/lib/larkImports), unchanged.
 * After the press this keeps reading the same plan now and then, which is the after summary (sent, on the server,
 * checked), and deletes from each transmitter the recordings the server has checked.
 *
 * The rules are src/lib/larkImports/selectUpload.ts (pure, tested); this file only asks, shows and presses.
 */

/** The lessons the panel may send to now, and the sentence to show when there is none. */
export interface LessonsNow { lessons: (PlanLesson & { why?: string | null })[]; none: string | null }

/** After a press: every 30 s for the first 10 minutes, then every 2 minutes (each look is four small reads of the server). */
const watchEvery = (sincePressMs: number) => (sincePressMs < 10 * 60_000 ? 30_000 : 120_000);

const errText = (e: unknown) => String((e as { message?: string } | null)?.message ?? e ?? "error");
const driveKey = (d: { root: string; tag: { id: string } | null }) => d.tag?.id ?? d.root;
const TONE: Record<string, string> = { go: "", wait: "text-muted-foreground", done: "text-emerald-700", warn: "text-amber-700", stop: "text-rose-700" };
type Header = { info: WavInfo } | { error: { code: string | null; message: string } };

export function LarkDrivesUpload({ getLessons, onLines }: {
  /** Asked at every read: the lessons these transmitters may belong to. */
  getLessons: () => Promise<LessonsNow>;
  /** What the panel says, for the app's tray and log. */
  onLines?: (r: { lesson: string | null; lines: string[] }) => void;
}) {
  const app = desktop();
  const bridge = desktopLark();
  const jobs = useLarkImports();
  const [drives, setDrives] = useState<DesktopDrive[]>([]);
  const [unticked, setUnticked] = useState<Set<string>>(new Set());
  const [plan, setPlan] = useState<UploadPlan | null>(null);
  const [none, setNone] = useState<string | null>(null);
  const [busy, setBusy] = useState<"read" | "upload" | "clear" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [said, setSaid] = useState<string[]>([]);
  const [renumber, setRenumber] = useState<string | null>(null);
  const [pressedAt, setPressedAt] = useState<number>(() => (watchUntil() > Date.now() ? watchUntil() - WATCH_FOR_MS : 0));
  const headers = useRef(new Map<string, Header>());
  const sent = useRef(new Map<string, boolean>());
  const checked = useRef(new Map<string, boolean>());
  const working = useRef(false);

  useEffect(() => (app ? app.onDrives(setDrives) : undefined), [app]);

  const byNumber = (a: DesktopDrive, b: DesktopDrive) => a.tag!.transmitter - b.tag!.transmitter || a.root.localeCompare(b.root);
  const numbered = drives.filter((d) => d.tag && d.wavs > 0).sort(byNumber);
  /** Numbered transmitters with nothing on them: listed, never read (after a clearing, every one of them). */
  const emptied = drives.filter((d) => d.tag && d.wavs === 0).sort(byNumber);
  const unnumbered = drives.filter((d) => !d.tag && d.unnumbered && d.wavs > 0);
  const ticked = numbered.filter((d) => !unticked.has(driveKey(d)));
  const tickedKey = ticked.map((d) => `${driveKey(d)}@${d.root}`).sort().join(",");

  /** Read the ticked drives and the server, and lay out the plan. Never uploads. */
  const read = useCallback(async (): Promise<UploadPlan | null> => {
    if (!bridge) return null;
    const roots = ticked.map((d) => d.root);
    // With every transmitter emptied the plan is still read: it says what the server holds (the after summary).
    if (!roots.length && !emptied.length) { setPlan(null); return null; }
    const raw = roots.length ? await bridge.read(roots) : [];
    const reads: ReadDrive[] = [];
    for (const d of raw) {
      if (d.gone) continue;
      const hk = (f: { rel: string; bytes: number; lastModified: number }) => `${d.tag?.id ?? d.root}|${f.rel}|${f.bytes}|${f.lastModified}`;
      const need = d.files.filter((f) => !headers.current.has(hk(f)));
      const unread = new Map<string, string>();
      // Only good reads are remembered: a fault is read again the next time Read is pressed.
      const faults = new Map<string, Header>();
      if (need.length) {
        try {
          const files = await openDriveFiles(bridge, d.root, need);
          for (const [i, f] of need.entries()) {
            const file = files[i];
            if (!file) { unread.set(hk(f), "it changed on the transmitter while it was read"); continue; }
            try { headers.current.set(hk(f), { info: await headerOf(file) }); }
            catch (e) { faults.set(hk(f), { error: { code: (e as { code?: string } | null)?.code ?? null, message: errText(e) } }); }
          }
        } catch (e) { for (const f of need) unread.set(hk(f), errText(e)); }
      }
      reads.push({
        root: d.root, tag: d.tag,
        files: d.files.map((f): ReadFile => {
          const h = headers.current.get(hk(f)) ?? faults.get(hk(f));
          if (!h) return { ...f, error: { code: null, message: unread.get(hk(f)) ?? "it could not be read" } };
          return "info" in h ? { ...f, info: h.info } : { ...f, error: h.error };
        }),
      });
    }

    const now = await getLessons();
    setNone(now.lessons.length ? null : now.none);
    const ids = now.lessons.map((l) => l.id);
    const server = await loadServerMics(ids);
    const inFlight = new Map<string, Set<number>>();
    const queued = new Map<string, Set<number>>();
    for (const j of larkImports.snapshot()) {
      if (j.phase === "done" || j.phase === "elsewhere") continue;
      const open = j.layouts.filter((l) => !txEnded(j.states[l.transmitter])).map((l) => l.transmitter);
      const going = j.phase === "running" || j.phase === "checking_files";
      (going ? inFlight : queued).set(j.recordingId, new Set([...open, ...(going ? larkImports.joiningOf(j.recordingId) : [])]));
    }
    const make = () => planUpload({
      drives: reads, lessons: now.lessons, server, inFlight, queued,
      sentElsewhere: new Set([...sent.current].filter(([, v]) => v).map(([k]) => k)),
      checkedElsewhere: new Set([...checked.current].filter(([, v]) => v).map(([k]) => k)),
    });
    let next = make();
    // Asked once per file: does another lesson hold it, and may it be deleted from the transmitter?
    const candidates = next.lessons.flatMap((x) => x.mics).filter((m) => m.status === "ready" || m.status === "waits" || m.status === "queued").flatMap((m) => m.files);
    const askSent = candidates.filter((f) => !sent.current.has(fileSig(f)));
    const old = [
      ...next.leftOut.filter((x) => x.why === "outside" && x.transmitter != null),
      ...next.lessons.flatMap((x) => x.mics).filter((m) => m.status === "old_files").flatMap((m) => m.files),
    ].filter((f) => !checked.current.has(clearSig(f)));
    if (askSent.length) {
      const found = await sentElsewhere(ids, askSent);
      for (const f of askSent) sent.current.set(fileSig(f), found.has(fileSig(f)));
    }
    if (old.length) {
      const found = await checkedElsewhere(ids, old);
      for (const f of old) if (found.has(clearSig(f))) checked.current.set(clearSig(f), true);
    }
    if (askSent.length || old.length) next = make();
    setPlan(next);
    return next;
  }, [bridge, tickedKey, emptied.length, getLessons]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Delete from the transmitters what the server has checked. Only ever called after a press, or while watching one. */
  const clear = useCallback(async (p: UploadPlan): Promise<number> => {
    if (!bridge) return 0;
    let cleared = 0;
    for (const c of p.clear) {
      const r = await bridge.clear(c.root, c.files.map((f) => ({ rel: f.rel, bytes: f.bytes, lastModified: f.lastModified })));
      cleared += r.cleared;
      if (r.cleared) {
        const line = `Transmitter ${c.transmitter}: ${r.cleared} recording${r.cleared === 1 ? "" : "s"} the server has checked (${Math.round(r.bytes / 1048576)} MB) deleted from it.`;
        setSaid((o) => [...o.filter((x) => !x.startsWith(`Transmitter ${c.transmitter}:`)), line]);
        toast.success(line, { duration: 15000 });
      }
      if (r.failed.length) setSaid((o) => [...o, `Transmitter ${c.transmitter}: ${r.failed.length} checked recording${r.failed.length === 1 ? "" : "s"} could not be deleted from it (is it write-protected?).`]);
    }
    return cleared;
  }, [bridge]);

  const run = async (what: "read" | "upload" | "clear") => {
    if (working.current) return;
    working.current = true;
    setBusy(what);
    setProblem(null);
    try {
      let p = await read();
      if (!p) return;
      if (what === "read") return;
      if (what === "upload") {
        const problems: string[] = [];
        for (const { lesson, mics } of readyOf(p)) {
          const picked: PickedFile[] = [];
          const good: typeof mics = [];
          for (const m of mics) {
            const files = await openDriveFiles(bridge!, m.root, m.files).catch((e) => { problems.push(`Transmitter ${m.transmitter}: ${errText(e)}`); return null; });
            if (!files) continue;
            if (files.some((f) => !f)) { problems.push(`Transmitter ${m.transmitter}: a recording changed while it was read. Press Read again.`); continue; }
            good.push(m);
            m.files.forEach((f, i) => {
              const ref: AppFileRef = { hecApp: true, tagId: m.tagId, transmitter: m.transmitter, rel: f.rel, bytes: f.bytes, lastModified: f.lastModified };
              picked.push({ key: f.key, file: files[i]!, name: f.name, relativePath: f.relativePath, bytes: f.bytes, lastModified: f.lastModified, transmitter: m.transmitter, device: `hec-tag=${m.tagId}`, handle: ref });
            });
          }
          if (!good.length) continue;
          void holdForMics(lesson.id);
          try { await larkImports.add({ recordingId: lesson.id, label: lesson.label, layouts: good.map((m) => m.layout!), files: picked }); }
          catch (e) { problems.push(`${lesson.label}: ${errText(e)}`); }
        }
        if (problems.length) setProblem(problems.join(" "));
      }
      // The press also frees the transmitters of what the server has already checked, and starts the watch.
      setPressedAt(startWatch());
      if (await clear(p)) p = await read();
      if (what === "upload") await read();
    } catch (e) {
      setProblem(errText(e));
    } finally {
      working.current = false;
      setBusy(null);
    }
  };

  // After a press: the same plan read again now and then is the after summary, and checked recordings are cleared.
  // It never uploads. It ends 12 hours after the press, or when no numbered transmitter is plugged in.
  const watching = pressedAt > 0 && Date.now() - pressedAt < WATCH_FOR_MS && ticked.length + emptied.length > 0 && !!bridge;
  useEffect(() => {
    if (!watching) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const look = async () => {
      if (stop) return;
      if (!working.current) {
        working.current = true;
        try { const p = await read(); if (p && !stop && (await clear(p))) await read(); }
        catch { /* the next look tries again */ }
        finally { working.current = false; }
      }
      if (!stop) timer = setTimeout(() => void look(), watchEvery(Date.now() - pressedAt));
    };
    timer = setTimeout(() => void look(), plan ? watchEvery(Date.now() - pressedAt) : 1500);
    return () => { stop = true; clearTimeout(timer); };
  }, [watching, pressedAt, read, clear, !plan]); // eslint-disable-line react-hooks/exhaustive-deps

  // A transmitter unplugged before its upload finished, plugged back in: the upload the teacher started carries on.
  const waitingFiles = jobs.filter((j) => j.phase === "needs_files").map((j) => j.id).join(",");
  useEffect(() => {
    if (!waitingFiles || !numbered.length) return;
    for (const id of waitingFiles.split(",")) larkImports.resume(id);
  }, [waitingFiles, numbered.map((d) => d.tag!.id).sort().join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  const lessonJobs = useMemo(() => new Map(jobs.map((j) => [j.recordingId, j])), [jobs]);
  const shownJobs: LarkJobItem[] = plan ? plan.lessons.map((x) => lessonJobs.get(x.lesson.id)).filter((j): j is LarkJobItem => !!j) : jobs.filter((j) => j.phase !== "done");
  const lines = useMemo(() => [
    ...(plan ? [planLine(plan)] : []),
    ...shownJobs.filter((j) => j.phase !== "done").map((j) => jobLine(j)),
    ...said,
  ], [plan, shownJobs.map((j) => jobLine(j)).join("|"), said]); // eslint-disable-line react-hooks/exhaustive-deps
  const lessonNames = plan ? plan.lessons.filter((x) => x.mics.length).map((x) => x.lesson.label).join(" + ") : "";
  useEffect(() => { onLines?.({ lesson: lessonNames || null, lines }); }, [lines, lessonNames]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!app) return null;
  if (!bridge) {
    return (
      <p className="rounded border border-amber-300 bg-amber-50 p-2 text-sm" data-lark-drives="old-app">
        Reading the transmitters needs the newer HEC Classroom on this laptop. Right-click its icon beside the clock,
        choose "Check for a new version", then "Restart to update". Until then, add the mics by hand: Recorded in
        class, "Add Lark mics", "Pick a folder".
      </p>
    );
  }

  const button = plan ? uploadButton(plan) : null;
  const toClear = plan ? clearTotal(plan) : { files: 0, megabytes: 0 };
  const left = plan ? leftOutLines(plan.leftOut) : [];
  const anyMic = !!plan && plan.lessons.some((x) => x.mics.length);
  const anyHeld = !!plan && plan.lessons.some((x) => x.held.added.length + x.held.onServer.length > 0);
  const allTicked = numbered.length > 0 && ticked.length === numbered.length;

  return (
    <div className="space-y-2 text-sm" data-lark-drives="">
      <div className="font-medium flex items-center gap-1.5"><HardDrive className="h-4 w-4" aria-hidden /> Transmitters plugged in</div>
      {!numbered.length && !unnumbered.length && !emptied.length && <p className="text-muted-foreground">None yet. Plug the transmitters in with their USB cables; each appears here within a few seconds.</p>}
      {numbered.length > 1 && (
        <label className="flex items-center gap-2 min-h-9 cursor-pointer">
          <input type="checkbox" className="h-4 w-4" checked={allTicked} disabled={!!busy}
            onChange={(e) => setUnticked(e.target.checked ? new Set() : new Set(numbered.map(driveKey)))} />
          <span className="font-medium">Select all</span>
        </label>
      )}
      <ul className="space-y-1">
        {numbered.map((d) => {
          const k = driveKey(d);
          const twice = numbered.filter((x) => x.tag!.transmitter === d.tag!.transmitter).length > 1;
          return (
            <li key={k} data-lark-drive={d.tag!.transmitter}>
              <label className="flex items-center gap-2 min-h-9 cursor-pointer">
                <input type="checkbox" className="h-4 w-4" checked={!unticked.has(k)} disabled={!!busy}
                  onChange={(e) => setUnticked((o) => { const n = new Set(o); if (e.target.checked) n.delete(k); else n.add(k); return n; })} />
                <span>
                  <span className="font-medium">Transmitter {d.tag!.transmitter}</span>
                  <span className="text-muted-foreground"> · drive {d.root.replace(/[\\/]+$/, "")} · {d.wavs} recording{d.wavs === 1 ? "" : "s"}</span>
                </span>
                {app.numberDrive && renumber !== k && (
                  <button type="button" className="ml-auto underline text-xs text-muted-foreground min-h-9" onClick={(e) => { e.preventDefault(); setRenumber(k); }}>Wrong number?</button>
                )}
              </label>
              {twice && <p className="text-rose-700 pl-6">Another plugged-in transmitter also says it is number {d.tag!.transmitter}. Press "Wrong number?" on the one whose sticker says otherwise.</p>}
              {renumber === k && <NumberDrive drive={d} replace taken={numbered.filter((x) => x !== d).map((x) => x.tag!.transmitter)} onDone={() => { setRenumber(null); setPlan(null); }} />}
            </li>
          );
        })}
        {emptied.map((d) => (
          <li key={driveKey(d)} className="min-h-9 flex items-center pl-6 text-muted-foreground" data-lark-emptied={d.tag!.transmitter}>
            <span><span className="font-medium">Transmitter {d.tag!.transmitter}</span> · drive {d.root.replace(/[\\/]+$/, "")} · no recordings on it</span>
          </li>
        ))}
      </ul>
      {app.numberDrive && unnumbered.map((d) => (
        <NumberDrive key={d.root} drive={d} taken={numbered.map((x) => x.tag!.transmitter)} onDone={() => setPlan(null)} />
      ))}

      {numbered.length + emptied.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant={plan ? "outline" : "default"} className="min-h-9" disabled={!!busy || !(ticked.length + emptied.length)} onClick={() => void run("read")} data-lark-read="">
            {busy === "read" ? <Loader2 className="h-4 w-4 mr-1 animate-spin" aria-hidden /> : <RotateCcw className="h-4 w-4 mr-1" aria-hidden />}
            {plan ? "Read again" : ticked.length ? `Read ${ticked.length} transmitter${ticked.length === 1 ? "" : "s"}` : emptied.length ? "See what the server has" : "Tick a transmitter first"}
          </Button>
          {!plan && numbered.length > 0 && <span className="text-xs text-muted-foreground">Nothing is uploaded until you press Upload.</span>}
        </div>
      )}

      {plan && (
        <div className="space-y-2" data-lark-plan="">
          {none && <p className="text-amber-700">{none}</p>}
          {plan.lessons.filter((x) => x.mics.length || x.held.added.length || x.held.onServer.length || (lessonJobs.has(x.lesson.id) && lessonJobs.get(x.lesson.id)!.phase !== "done")).map(({ lesson, mics, held }) => {
            const job = lessonJobs.get(lesson.id);
            return (
              <div key={lesson.id} className="rounded border p-2 space-y-1" data-lark-lesson={lesson.id}>
                <div className="font-medium">
                  {lesson.label}
                  {lesson.scheduled_start && lesson.scheduled_end && <span className="font-normal text-muted-foreground"> · {clock(Date.parse(lesson.scheduled_start))} to {clock(Date.parse(lesson.scheduled_end))}</span>}
                </div>
                {!lesson.ready && mics.length > 0 && <p className="text-amber-700">Not yet: {(lesson as { why?: string | null }).why ?? "the lesson is not saved yet"}. Press Read again when it is over.</p>}
                {job && job.phase !== "done" && <JobLine job={job} />}
                <ul className="space-y-1">
                  {mics.map((m) => (
                    <li key={`${m.transmitter}-${m.root}`} className={TONE[micTone(m.status)]} data-lark-mic={m.status}>
                      {m.status === "added" && <CheckCircle2 className="inline h-4 w-4 mr-1 -mt-0.5" aria-hidden />}
                      {micLine(m)}
                      {(m.status === "ready" || m.status === "queued" || m.status === "waits") && m.notes.map((n) => <span key={n} className="block text-xs text-muted-foreground">{n}</span>)}
                    </li>
                  ))}
                  {heldLines(held).map((l, i) => (
                    <li key={l} className={i === 0 && held.added.length ? TONE.done : TONE.wait} data-lark-held={i === 0 && held.added.length ? "added" : "on_server"} data-lark-held-mics={(i === 0 && held.added.length ? held.added : held.onServer).join(",")}>
                      {i === 0 && held.added.length > 0 && <CheckCircle2 className="inline h-4 w-4 mr-1 -mt-0.5" aria-hidden />}
                      {l}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          {!none && !anyMic && !anyHeld && <p className="text-amber-700">No recording on the ticked transmitters was made during {plan.lessons.length === 1 ? "this lesson" : "a lesson recorded on this laptop"}.</p>}
          {!none && !anyMic && anyHeld && <p className="text-emerald-700" data-lark-nothing-left="">Nothing on the plugged-in transmitters is left to send.</p>}
          {left.length > 0 && (
            <div className="rounded border border-dashed p-2 space-y-1" data-lark-left-out="">
              <div className="font-medium">Left out</div>
              <ul className="space-y-1 text-muted-foreground">{left.map((l) => <li key={l}>{l}</li>)}</ul>
            </div>
          )}
          {toClear.files > 0 && (
            <p className="text-xs text-muted-foreground" data-lark-clear={toClear.files}>
              {toClear.files} recording{toClear.files === 1 ? "" : "s"} on the transmitters ({toClear.megabytes} MB) {toClear.files === 1 ? "is" : "are"} already on the server and checked:
              {button ? " pressing Upload also deletes them from the transmitters." : " they can be deleted from the transmitters."}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {button && (
              <Button size="sm" className="min-h-9" disabled={!!busy} onClick={() => void run("upload")} data-lark-upload="">
                {busy === "upload" ? <Loader2 className="h-4 w-4 mr-1 animate-spin" aria-hidden /> : <Upload className="h-4 w-4 mr-1" aria-hidden />} {button}
              </Button>
            )}
            {!button && toClear.files > 0 && (
              <Button size="sm" variant="outline" className="min-h-9" disabled={!!busy} onClick={() => void run("clear")} data-lark-clear-now="">
                {busy === "clear" ? <Loader2 className="h-4 w-4 mr-1 animate-spin" aria-hidden /> : null} Delete the checked recordings from the transmitters
              </Button>
            )}
          </div>
          {pressedAt > 0 && plan.lessons.some((x) => x.mics.some((m) => m.status !== "added")) && (
            <p className="text-xs text-muted-foreground">
              You may leave once every line says "on the server" or "added": the laptop has nothing more to send then.
              Leave it on with the transmitters plugged in and each one is cleared when the server has checked it.
            </p>
          )}
        </div>
      )}
      {!plan && shownJobs.map((j) => <JobLine key={j.id} job={j} />)}
      {said.map((l) => <p key={l} className="text-emerald-700">{l}</p>)}
      {problem && <p className="text-rose-700" role="alert">{problem}</p>}
    </div>
  );
}

/** One lesson's upload as the queue reports it, with Pause and Continue. */
function JobLine({ job }: { job: LarkJobItem }) {
  const waitsForDrive = job.phase === "needs_files";
  return (
    <div className="space-y-1" data-lark-job={job.phase}>
      <p role="status" className={job.phase === "paused" && job.error ? "text-amber-700" : ""}>
        {waitsForDrive
          ? `The Lark mics for ${job.label} stopped: a transmitter was unplugged before its recordings were sent. Plug it back in; the upload carries on by itself.`
          : jobLine(job)}
      </p>
      <div className="flex flex-wrap gap-2">
        {job.phase === "running" && <Button size="sm" variant="outline" className="min-h-9" disabled={job.pausing} onClick={() => larkImports.pause(job.id)}>Pause</Button>}
        {(job.phase === "paused" || waitsForDrive) && <Button size="sm" className="min-h-9" onClick={() => larkImports.resume(job.id)}><RotateCcw className="h-4 w-4 mr-1" aria-hidden /> Continue</Button>}
        {job.phase === "needs_permission" && <Button size="sm" className="min-h-9" onClick={() => void larkImports.allow(job.id)}>Allow reading the files</Button>}
      </div>
    </div>
  );
}

/** "Which mic is this?": the sticker's number, written on the transmitter by the app. */
function NumberDrive({ drive, taken, replace = false, onDone }: { drive: DesktopDrive; taken: number[]; replace?: boolean; onDone?: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pick = async (n: number) => {
    const app = desktop();
    if (!app?.numberDrive) return;
    setBusy(true); setError(null);
    try {
      const r = await app.numberDrive(drive.root, n, replace);
      if (!r.ok) setError(r.error ?? "It could not be numbered"); else onDone?.();
    } catch (e) { setError(errText(e)); }
    finally { setBusy(false); }
  };
  return (
    <div className="rounded-md border border-amber-300 bg-amber-50 p-2 space-y-2" data-lark-unnumbered={drive.root}>
      <p>
        {replace
          ? `Which number is on the sticker of the transmitter at ${drive.root}?`
          : `A Lark transmitter at ${drive.root} has ${drive.wavs} recording${drive.wavs === 1 ? "" : "s"} but no number yet. Which number is on its sticker?`}
      </p>
      <div className="flex flex-wrap gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <Button key={n} size="sm" variant="outline" className="min-h-9 min-w-9" disabled={busy || taken.includes(n)}
            title={taken.includes(n) ? `Transmitter ${n} is already plugged in` : undefined} onClick={() => void pick(n)}>{n}</Button>
        ))}
        {replace && <Button size="sm" variant="ghost" className="min-h-9" disabled={busy} onClick={() => onDone?.()}>Cancel</Button>}
      </div>
      {error && <p className="text-red-700">{error}</p>}
    </div>
  );
}

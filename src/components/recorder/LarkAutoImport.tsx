import { useCallback, useEffect, useRef, useState } from "react";
import { HardDrive, Loader2, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  WAV_HEAD_BYTES, checkLength, layoutTransmitter, parseTrailingChunks, parseWavHeader, type LarkFile, type TransmitterLayout,
} from "@/lib/recorder/larkImport";
import { larkImports, useLarkImports } from "@/lib/larkImports";
import { txEnded } from "@/lib/larkImports/queue";
import { cutAfterLesson, cutNote } from "@/lib/larkImports/lessonCut";
import { toast } from "sonner";
import {
  allowDrives, allowWriting, canWrite, clearFiles, clearSig, decideDrives, fileSig, filesToClear, holdsNoSound, sourceSigs, listPlaces, probeDrive, readDrive, readySignature, recordedInLesson, rememberPlace, verdictLine, writeTag,
  type DirEntry, type DriveRead, type DriveVerdict, type Place, type SeenDrive,
} from "@/lib/larkImports/drives";

/**
 * "Plug in, and it uploads" (owner, 5 Dec 2026). Mounted at the top of "Add Lark mics" (LarkImport.tsx).
 *
 * Every few seconds while the panel is open, each place this computer has seen a transmitter at (src/lib/larkImports/
 * drives.ts) is read. A transmitter with its number file is matched to its sticker number; its WAV files are checked
 * like picked ones (layout, length) and against files already sent to ANOTHER lesson; and once two scans in a row see
 * the same transmitters (so four plugged in one after another go as one import), the upload starts by itself through
 * the app's queue. The dropdown path below it stays for anything this one cannot do.
 */

const SCAN_MS = 4000;
type PickerWindow = { showDirectoryPicker?: (o: { id: string; mode: "read" | "readwrite" }) => Promise<DirEntry> };
const pickerWindow = (): PickerWindow | null => (typeof window !== "undefined" ? (window as unknown as PickerWindow) : null);
const supported = () => !!pickerWindow()?.showDirectoryPicker;
/** A drive's name worth showing: the top of a drive on Windows is called "\\" (8 Dec 2026 showed "\\: Transmitter 3"). */
export const driveLabel = (name: string) => (/^[\\/.:\s]*$/.test(name) ? "" : name);
const errText = (e: unknown) => String((e as { message?: string } | null)?.message ?? e ?? "error");

async function headerOf(file: File): Promise<LarkFile["info"]> {
  const head = new Uint8Array(await file.slice(0, Math.min(file.size, WAV_HEAD_BYTES)).arrayBuffer());
  const info = parseWavHeader(head, file.size);
  if (info.afterDataOffset != null && !info.meta.timeReferenceSamples && !info.meta.ixml) {
    parseTrailingChunks(info, new Uint8Array(await file.slice(info.afterDataOffset, Math.min(file.size, info.afterDataOffset + (256 << 10))).arrayBuffer()));
  }
  return info;
}

interface Read { slot: string; drive: DriveRead; files: (LarkFile & { file: File; handle: unknown })[]; layout: TransmitterLayout | null; problems: string[] }

/** Files already sent to another lesson (a transmitter that was not wiped), by `name|bytes`. */
async function usedElsewhere(recordingId: string, files: { name: string; bytes: number }[]): Promise<Set<string>> {
  const out = new Set<string>();
  for (const f of files) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the table is not in the generated types
    const { data } = await (supabase as any).from("class_recording_tracks").select("recording_id")
      .like("track", "mic%").neq("recording_id", recordingId)
      .contains("source", { files: [{ name: f.name, bytes: f.bytes }] }).limit(1);
    if (data?.length) out.add(fileSig(f));
  }
  return out;
}

/** Of these files, the ones another lesson holds in a track the server CHECKED COMPLETE (name, size and time): clearSigs. */
async function completeElsewhere(recordingId: string, files: { name: string; bytes: number; lastModified: number }[]): Promise<Set<string>> {
  const out = new Set<string>();
  for (const f of files) {
    const last_modified = new Date(f.lastModified).toISOString();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the table is not in the generated types
    const { data } = await (supabase as any).from("class_recording_tracks").select("recording_id")
      .like("track", "mic%").neq("recording_id", recordingId).eq("import_state", "complete")
      .contains("source", { files: [{ name: f.name, bytes: f.bytes, last_modified }] }).limit(1);
    if (data?.length) out.add(clearSig(f));
  }
  return out;
}

/** This lesson's mic tracks the server checked complete: transmitter -> the fileSigs its source lists. */
async function completeHere(recordingId: string): Promise<Map<number, Set<string>>> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the table is not in the generated types
  const { data, error } = await (supabase as any).from("class_recording_tracks").select("track, import_state, source")
    .eq("recording_id", recordingId).like("track", "mic%");
  if (error) throw new Error(String(error.message ?? error));
  const out = new Map<number, Set<string>>();
  for (const t of (data ?? []) as { track: string; import_state: string | null; source: unknown }[]) {
    if (t.import_state === "complete" && /^mic[1-8]$/.test(t.track)) out.set(Number(t.track.slice(3)), new Set(sourceSigs(t.source)));
  }
  return out;
}

/** "Done" on the computer too: a system notification where the teacher allowed them, besides the in-app toast. */
function tellTeacher(text: string) {
  toast.success(text, { duration: 15000 });
  try {
    if (typeof Notification !== "undefined" && Notification.permission === "granted") new Notification("Lark mics", { body: text });
  } catch { /* some browsers refuse page notifications */ }
}

export function LarkAutoImport({ recordingId, lessonMs, label, doneOnServer, onScan, window: lessonTime = null, cutAt = null }: {
  recordingId: string; lessonMs: number; label: string; doneOnServer: Set<number>;
  /** Audio after this (ms since 1970; lessonCut.ts lessonCutAt: scheduled end + 15 min) is not sent (owner, 8 Dec 2026). */
  cutAt?: number | null;
  /** The lesson's time (drives.ts lessonWindow): only files recorded during it are taken (Venus and Mars, 7 Dec 2026). */
  window?: { start: number; end: number } | null;
  /** After each look at the drives: the tag ids read and the teacher's line per drive (the desktop app's tray). */
  onScan?: (seen: { tagIds: string[]; lines: string[]; needsTeacher: boolean }) => void;
}) {
  const jobs = useLarkImports();
  const job = jobs.find((j) => j.recordingId === recordingId);
  const [places, setPlaces] = useState<Place[]>([]);
  const [needsAllow, setNeedsAllow] = useState(false);
  const [verdicts, setVerdicts] = useState<{ slot: string; name: string; v: DriveVerdict }[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [needsWrite, setNeedsWrite] = useState<number[]>([]);
  const [numberFor, setNumberFor] = useState<Record<string, string>>({});
  /** The drive whose number the teacher is correcting ("Wrong number?"). */
  const [renumber, setRenumber] = useState<string | null>(null);
  const lastSig = useRef("");
  const headers = useRef(new Map<string, LarkFile["info"] | Error>());
  const elsewhere = useRef(new Map<string, boolean>());          // fileSig -> sent to another lesson
  const doneElsewhere = useRef(new Map<string, boolean>());      // clearSig -> in another lesson's complete track
  const busy = useRef(false);

  const loadPlaces = useCallback(async () => { setPlaces(await listPlaces().catch(() => [])); }, []);
  useEffect(() => { void loadPlaces(); }, [loadPlaces]);

  const inFlight = new Set([
    ...(job && job.phase !== "done" ? job.layouts.filter((l) => !txEnded(job.states[l.transmitter])).map((l) => l.transmitter) : []),
    ...larkImports.joiningOf(recordingId),
  ]);
  const jobBusy = !!job && job.phase !== "done";
  const jobRuns = job?.phase === "running" || job?.phase === "checking_files";
  // See the effect below the scan: an upload carrying files recorded during another lesson.
  const staleJob = !!job && job.phase !== "done" && !!lessonTime
    && job.layouts.some((l) => !txEnded(job.states[l.transmitter]) && l.files.some((f) => !recordedInLesson(f, lessonTime)));

  const scan = useCallback(async () => {
    if (busy.current || !places.length) return;
    busy.current = true;
    try {
      let allow = false;
      const reads: Read[] = [];
      const writeWanted: number[] = [];
      const here = await completeHere(recordingId).catch(() => new Map<number, Set<string>>());
      for (const p of places) {
        const probe = await probeDrive(p.handle);
        if (probe.kind === "needs_allow") { allow = true; continue; }
        if (probe.kind !== "found") continue;
        // Free the transmitter: only files the server holds, checked, in a complete track (this lesson's own mic,
        // or another lesson's), are deleted; everything else stays.
        if (probe.drive.tag && probe.drive.wavs.length) {
          const tx = probe.drive.tag.transmitter;
          const mine = probe.drive.wavs.map((w) => ({ name: w.file.name, bytes: w.file.size, lastModified: w.file.lastModified }));
          const unknown = mine.filter((f) => !doneElsewhere.current.has(clearSig(f)));
          if (unknown.length) {
            const found = await completeElsewhere(recordingId, unknown).catch(() => null);
            if (found) for (const f of unknown) doneElsewhere.current.set(clearSig(f), found.has(clearSig(f)));
          }
          const clearable = new Set([...(here.get(tx) ?? []), ...[...doneElsewhere.current].filter(([, v]) => v).map(([k]) => k)]);
          const gone = filesToClear(probe.drive.wavs, clearable);
          if (gone.length) {
            if (await canWrite(p.handle)) {
              const r = await clearFiles(gone);
              const mb = Math.round(r.bytes / 1048576);
              if (r.cleared) tellTeacher(`Transmitter ${tx} is uploaded and checked, and its ${r.cleared} file${r.cleared === 1 ? "" : "s"} (${mb} MB) were deleted from it. You can unplug it.`);
              if (r.failed.length) setProblem(`Transmitter ${tx}: ${r.failed.length} uploaded file${r.failed.length === 1 ? "" : "s"} could not be deleted from it; wipe it from the Hollyland app.`);
              const left = new Set(gone.map((w) => w.relativePath));
              probe.drive.wavs = probe.drive.wavs.filter((w) => !left.has(w.relativePath) || r.failed.includes(w.relativePath));
            } else writeWanted.push(tx);
          }
        }
        const files: Read["files"] = [];
        const problems: string[] = [];
        for (const w of probe.drive.wavs) {
          const key = `${w.relativePath}|${w.file.size}|${w.file.lastModified}`;
          let info = headers.current.get(key);
          if (!info) { info = await headerOf(w.file).catch((e) => (e instanceof Error ? e : new Error(errText(e)))); headers.current.set(key, info); }
          if (info instanceof Error) {
            // A file the transmitter began and never wrote holds no recording: left out, the real ones still go.
            if (holdsNoSound(w.file.size, (info as { code?: string }).code)) continue;
            problems.push(`${w.file.name}: ${info.message}`); continue;
          }
          // Recorded during another lesson (one transmitter recording two lessons in a row): not this lesson's.
          if (!recordedInLesson({ lastModified: w.file.lastModified, info }, lessonTime)) continue;
          files.push({ key, name: w.file.name, relativePath: w.relativePath, bytes: w.file.size, lastModified: w.file.lastModified, info, file: w.file, handle: w.handle });
        }
        // A transmitter left on after class: everything after the lesson's end + 15 min stays off the upload.
        const cut = cutAfterLesson(files, cutAt, lessonTime?.start ?? null);
        files.splice(0, files.length, ...cut.files);
        let layout: TransmitterLayout | null = null;
        if (probe.drive.tag && files.length) {
          layout = layoutTransmitter(probe.drive.tag.transmitter, files);
          const note = cutNote(cut);
          if (note) layout.notes.push(note);
          const len = checkLength(layout.durationMs, lessonMs);
          problems.push(...layout.problems, ...(len ? [len] : []));
        }
        reads.push({ slot: p.slot, drive: probe.drive, files, layout, problems });
      }
      setNeedsAllow(allow);
      setNeedsWrite(writeWanted);
      // Which files went to another lesson: asked once per file per panel.
      const ask = reads.flatMap((r) => r.files).filter((f) => !elsewhere.current.has(fileSig(f)));
      if (ask.length) {
        const found = await usedElsewhere(recordingId, ask).catch(() => new Set<string>());
        for (const f of ask) elsewhere.current.set(fileSig(f), found.has(fileSig(f)));
      }
      const used = new Set([...elsewhere.current].filter(([, v]) => v).map(([k]) => k));
      const seen: SeenDrive[] = reads.map((r) => ({ slot: r.slot, name: r.drive.name, tag: r.drive.tag, files: r.files.map((f) => ({ key: f.key, name: f.name, bytes: f.bytes })), problems: r.problems }));
      const decided = decideDrives(seen, doneOnServer, inFlight, used);
      setVerdicts(reads.map((r) => ({ slot: r.slot, name: r.drive.name, v: decided.get(r.slot)! })));
      onScan?.({
        tagIds: reads.flatMap((r) => (r.drive.tag ? [r.drive.tag.id] : [])),
        lines: reads.map((r) => verdictLine(decided.get(r.slot)!)),
        needsTeacher: allow || writeWanted.length > 0 || [...decided.values()].some((v) => v.kind === "needs_number" || v.kind === "clash" || v.kind === "refused"),
      });

      // Start once two scans agree. A transmitter found while this lesson's upload runs joins it (the queue lets the
      // parts on their way land, then goes on with all of them together), instead of waiting for it to end.
      const sig = readySignature(decided);
      const steady = sig && sig === lastSig.current;
      lastSig.current = sig;
      if (!steady) return;
      // Paused, queued or waiting for the teacher: a new import would replace that one, so wait (as before).
      if (jobBusy && !jobRuns) return;
      if (staleJob) return;
      const ready = reads.flatMap((r) => {
        const v = decided.get(r.slot);
        if (v?.kind !== "ready" || !r.drive.tag) return [];
        const keep = new Set(v.keys);
        const files = r.files.filter((f) => keep.has(f.key));
        return [{ tx: v.transmitter, tagId: r.drive.tag.id, files, layout: files.length === r.files.length ? r.layout! : layoutTransmitter(v.transmitter, files) }];
      });
      if (!ready.length) return;
      setProblem(null);
      await larkImports.add({
        recordingId, label,
        layouts: ready.map((x) => x.layout),
        files: ready.flatMap((x) => x.files.map((f) => ({
          key: f.key, file: f.file, name: f.name, relativePath: f.relativePath ?? f.name, bytes: f.bytes, lastModified: f.file.lastModified,
          transmitter: x.tx, device: `hec-tag=${x.tagId}`, handle: f.handle,
        }))),
      });
      lastSig.current = "";
    } catch (e) {
      setProblem(errText(e));
    } finally {
      busy.current = false;
    }
  }, [places, recordingId, lessonMs, label, doneOnServer, jobBusy, jobRuns, inFlight.size, onScan, lessonTime?.start, lessonTime?.end, cutAt, staleJob]); // eslint-disable-line react-hooks/exhaustive-deps

  // An upload begun before files were matched to their lesson by time (Venus and Mars, 7 Dec 2026) that carries
  // files recorded during ANOTHER lesson: stopped and taken off this device, so the next look starts it again with
  // only this lesson's files (the server's lark_raw_begin then replaces that transmitter's file list). What the server
  // already holds complete is not touched.
  useEffect(() => {
    if (!staleJob || !job) return;
    if (job.phase === "running" || job.phase === "checking_files") { larkImports.pause(recordingId); return; }
    void larkImports.dismiss(recordingId).then(() => { lastSig.current = ""; });
  }, [staleJob, job?.phase, recordingId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!places.length) return;
    void scan();
    const t = setInterval(() => void scan(), SCAN_MS);
    return () => clearInterval(t);
  }, [scan, places.length]);

  /** One tap per transmitter and USB port, ever: choose the drive, and number it if it has no number yet. */
  const addPlace = async () => {
    setProblem(null);
    // The teacher hears "done" even when this window is behind another: ask once, inside this tap.
    try { if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission(); } catch { /* not offered */ }
    try {
      const dir = await pickerWindow()!.showDirectoryPicker!({ id: "hec-lark-drive", mode: "readwrite" });
      await rememberPlace(dir);
      await loadPlaces();
      const d = await readDrive(dir);
      if (!d.tag) setProblem(`${driveLabel(d.name) ? `"${driveLabel(d.name)}"` : "This transmitter"} has no number yet: choose its sticker number below.`);
    } catch (e) {
      if ((e as { name?: string } | null)?.name !== "AbortError") setProblem(errText(e));
    }
  };

  const giveNumber = async (slot: string) => {
    const n = Number(numberFor[slot]);
    const place = places.find((p) => p.slot === slot);
    if (!place || !(n >= 1 && n <= 8)) return;
    setProblem(null);
    try {
      const id = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
      await writeTag(place.handle, n, id);
      setRenumber(null);
      setNumberFor((o) => ({ ...o, [slot]: "" }));
      lastSig.current = "";
      void scan();
    } catch (e) { setProblem(errText(e)); }
  };

  if (!supported()) {
    return <p className="text-xs text-muted-foreground" data-lark-auto="unsupported">Plug-in-and-go needs Chrome or Edge on a computer; pick the files below instead.</p>;
  }

  return (
    <div className="rounded border bg-muted/30 p-2 space-y-2" data-lark-auto="">
      <div className="font-medium flex items-center gap-1.5"><HardDrive className="h-4 w-4" aria-hidden /> Plug in, and it uploads</div>
      {!places.length ? (
        <p className="text-xs text-muted-foreground">
          Once per transmitter: plug it in with its USB cable, press "Add a transmitter to this computer" and choose its drive.
          After that, plugging it in with this panel open is enough: its files upload, and once the server has checked
          every part they are deleted from the transmitter to free its space.
        </p>
      ) : verdicts.length ? (
        <ul className="space-y-1">
          {verdicts.map(({ slot, name, v }) => (
            <li key={slot} data-lark-drive={v.kind} className={v.kind === "refused" || v.kind === "clash" ? "text-rose-700" : v.kind === "old_files" ? "text-amber-700" : ""}>
              {driveLabel(name) && <span className="text-muted-foreground">{driveLabel(name)}: </span>}
              {v.kind === "ready" && jobRuns ? `Transmitter ${v.transmitter}: found. It joins the upload under way in a moment; keep it plugged in.`
                : v.kind === "ready" && jobBusy ? `Transmitter ${v.transmitter}: found. It starts when this lesson's upload carries on; keep it plugged in.`
                : (v.kind === "already" || v.kind === "old_files") && needsWrite.includes(v.transmitter)
                  ? `Transmitter ${v.transmitter}: uploaded and checked. Press "Free the space" below to delete its files from it.`
                  : verdictLine(v)}
              {"transmitter" in v && v.transmitter && v.kind !== "uploading" && renumber !== slot && (
                <button type="button" className="ml-2 underline text-xs text-muted-foreground min-h-9" onClick={() => setRenumber(slot)}>
                  Wrong number?
                </button>
              )}
              {(v.kind === "needs_number" || renumber === slot) && (
                <span className="ml-2 inline-flex gap-1 items-center">
                  <select aria-label={`Sticker number for ${name}`} className="border rounded px-2 min-h-9" value={numberFor[slot] ?? ""}
                    onChange={(e) => setNumberFor((o) => ({ ...o, [slot]: e.target.value }))}>
                    <option value="">{v.kind === "needs_number" ? "Number?" : "Right number?"}</option>
                    {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                  <Button size="sm" className="min-h-9" disabled={!numberFor[slot]} onClick={() => void giveNumber(slot)}>Save on the transmitter</Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground flex items-center gap-1">
          {needsAllow ? null : <Loader2 className="h-3 w-3 animate-spin" aria-hidden />} Waiting for a transmitter to be plugged in.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {needsAllow && (
          <Button size="sm" className="min-h-9" onClick={() => void allowDrives(places.map((p) => p.handle)).then(() => { lastSig.current = ""; void scan(); })}>
            Allow reading the transmitters
          </Button>
        )}
        {needsWrite.length > 0 && (
          <Button size="sm" className="min-h-9" onClick={() => void allowWriting(places.map((p) => p.handle)).then(() => { lastSig.current = ""; void scan(); })}>
            Free the space on transmitter{needsWrite.length === 1 ? "" : "s"} {needsWrite.join(", ")}
          </Button>
        )}
        <Button size="sm" variant="outline" className="min-h-9" onClick={() => void addPlace()}>
          <Plus className="h-4 w-4 mr-1" aria-hidden /> Add a transmitter to this computer
        </Button>
      </div>
      {problem && <p className="text-rose-700" role="alert">{problem}</p>}
    </div>
  );
}

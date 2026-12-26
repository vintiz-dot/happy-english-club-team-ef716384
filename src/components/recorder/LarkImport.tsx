import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, FolderOpen, Loader2, Mic, RotateCcw, Upload, XCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  WAV_HEAD_BYTES, LarkFileError, checkLength, deviceIdentity, deviceWarning, guessTransmitter, layoutTransmitter,
  parseTrailingChunks, parseWavHeader, rememberedTransmitter, transmittersLeftOut, type DeviceMemory, type LarkFile,
  type TransmitterLayout,
} from "@/lib/recorder/larkImport";
import { PAUSED_BY_TEACHER, type TxState } from "@/lib/recorder/larkPipeline";
import { larkImports, loadLarkMemory, useLarkImports } from "@/lib/larkImports";
import { txEnded, type LarkJobItem } from "@/lib/larkImports/queue";
import { LARK_KEEP_APP_OPEN, jobLine } from "@/lib/larkImports/words";
import { LarkDrivesUpload, type LessonsNow } from "./LarkDrivesUpload";
import { cutAfterLesson, cutNote, lessonCutAt } from "@/lib/larkImports/lessonCut";
import { lessonReady } from "@/lib/larkImports/selectUpload";
import { loadLessons, serverTakesEarlyMics } from "@/lib/larkImports/serverMics";
import { lastPartText, mbitText, timeLeftText, uploadMeter } from "@/lib/uploadMeter";
import { LARK_RAW_PART_BYTES } from "@/lib/recorder/larkRaw";
import { larkPanelOpened } from "@/lib/larkImports/panelOpen";

/**
 * "Add the Lark microphones" (owner, 28 Nov 2026): after class the lesson's teacher adds the four transmitters'
 * own recordings to the lesson's recording, as tracks mic1..mic4 (supabase/migrations/20261128120000_recorder_lark_tracks.sql).
 * The files never leave the browser as WAV: each 4-minute piece is decoded, resampled to 16 kHz and encoded FLAC
 * in a Worker (src/lib/recorder/larkWorker.ts, File.slice: nothing is held whole), registered, uploaded through the
 * one file store, read back and confirmed by the server; the server then checks every piece's byte count before the
 * page says a transmitter may be wiped. Picking the same files again after a dropped connection carries on.
 * Every transmitter goes at the same time (owner, 30 Nov 2026): src/lib/recorder/larkPipeline.ts schedules the pieces.
 *
 * Since 2 Dec 2026 this panel only picks the files and SHOWS the import: the import itself is a job of the app's
 * queue (src/lib/larkImports), so closing the panel, another page, a reload or a deploy no longer stops it.
 */

interface Picked { key: string; file: File; relativePath: string; info?: LarkFile["info"]; error?: string; tx: number | null; device: string | null; handle?: unknown }

interface ServerTrack { track: string; import_state: string | null; import_completed_at: string | null; total_ms: number | null }

const errText = (e: unknown) => String((e as any)?.message ?? e ?? "error");

async function readHeader(file: File): Promise<LarkFile["info"]> {
  const head = new Uint8Array(await file.slice(0, Math.min(file.size, WAV_HEAD_BYTES)).arrayBuffer());
  const info = parseWavHeader(head, file.size);
  if (info.afterDataOffset != null && (!info.meta.timeReferenceSamples && !info.meta.ixml)) {
    const tail = new Uint8Array(await file.slice(info.afterDataOffset, Math.min(file.size, info.afterDataOffset + (256 << 10))).arrayBuffer());
    parseTrailingChunks(info, tail);
  }
  return info;
}

/** A file as the browser gave it, with a handle where the picker gives one (Chrome, Edge): kept for a reload. */
interface Chosen { file: File; relativePath: string; handle?: unknown }

const pickerWindow = () => (typeof window !== "undefined" ? (window as any) : null);
/** Chrome's and Edge's file pickers give handles a reload can read again; elsewhere the plain inputs are used. */
const hasHandlePicker = () => !!pickerWindow()?.showOpenFilePicker && !!pickerWindow()?.showDirectoryPicker;

async function walk(dir: any, prefix: string, out: Chosen[]) {
  for await (const entry of dir.values()) {
    const path = `${prefix}/${entry.name}`;
    if (entry.kind === "directory") await walk(entry, path, out);
    else out.push({ file: await entry.getFile(), relativePath: path, handle: entry });
  }
}

async function pickWithHandles(folder: boolean): Promise<Chosen[]> {
  const w = pickerWindow();
  try {
    if (folder) {
      const dir = await w.showDirectoryPicker({ id: "hec-lark", mode: "read" });
      const out: Chosen[] = [];
      await walk(dir, dir.name, out);
      return out;
    }
    const hs = await w.showOpenFilePicker({ id: "hec-lark", multiple: true, types: [{ description: "WAV", accept: { "audio/wav": [".wav", ".WAV", ".bwf"] } }] });
    return Promise.all(hs.map(async (h: any) => { const f = await h.getFile(); return { file: f, relativePath: f.name, handle: h }; }));
  } catch (e) {
    if ((e as any)?.name === "AbortError") return []; // the teacher closed the picker
    throw e;
  }
}

const fromInput = (list: FileList | null): Chosen[] =>
  Array.from(list ?? []).map((file) => ({ file, relativePath: (file as any).webkitRelativePath || file.name }));

function PickButtons({ disabled, onPick }: { disabled?: boolean; onPick: (c: Chosen[]) => void }) {
  if (hasHandlePicker()) {
    const go = (folder: boolean) => { void pickWithHandles(folder).then(onPick, (e) => console.warn("lark pick", e)); };
    return (
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" className="min-h-9" disabled={disabled} onClick={() => go(false)}><Upload className="h-4 w-4 mr-1" aria-hidden /> Pick files</Button>
        <Button type="button" size="sm" variant="outline" className="min-h-9" disabled={disabled} onClick={() => go(true)}><FolderOpen className="h-4 w-4 mr-1" aria-hidden /> Pick a folder</Button>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      <label className="inline-flex">
        <input type="file" multiple accept=".wav,.WAV,audio/wav,audio/x-wav" className="sr-only" disabled={disabled}
          onChange={(e) => { onPick(fromInput(e.target.files)); e.target.value = ""; }} />
        <span className="inline-flex items-center gap-1.5 rounded-md border px-3 min-h-9 cursor-pointer"><Upload className="h-4 w-4" aria-hidden /> Pick files</span>
      </label>
      <label className="inline-flex">
        <input type="file" multiple className="sr-only" disabled={disabled} {...({ webkitdirectory: "", directory: "" } as any)}
          onChange={(e) => { onPick(fromInput(e.target.files)); e.target.value = ""; }} />
        <span className="inline-flex items-center gap-1.5 rounded-md border px-3 min-h-9 cursor-pointer"><FolderOpen className="h-4 w-4" aria-hidden /> Pick a folder</span>
      </label>
    </div>
  );
}

/** One transmitter's progress as the queue reports it. */
function TxRow({ l, s, already }: { l: TransmitterLayout; s: TxState; already: boolean }) {
  return (
    <li className="rounded border p-2" data-transmitter={l.transmitter}>
      <div className="font-medium">Transmitter {l.transmitter}: {l.files.length} file{l.files.length === 1 ? "" : "s"}, {Math.round(l.durationMs / 60000)} min</div>
      {l.notes.map((n) => <div key={n} className="text-xs text-muted-foreground">{n}</div>)}
      {already && s.kind !== "done" && <div className="text-emerald-700">Already added to this lesson.</div>}
      {(s.kind === "working" || s.kind === "paused") && (
        <div className="mt-1 space-y-1">
          <Progress value={s.total ? (100 * s.done) / s.total : 0} />
          <div className="text-xs text-muted-foreground">{s.done} of {s.total} parts on the server{s.kind === "working" && s.note ? ` · ${s.note}` : ""}</div>
          {s.kind === "paused" && <div className="text-amber-700">Paused{s.error === PAUSED_BY_TEACHER ? "" : `: ${s.error}`}. Press Continue; nothing is lost.</div>}
        </div>
      )}
      {s.kind === "refused" && <div className="text-rose-700 flex items-center gap-1"><XCircle className="h-4 w-4" aria-hidden /> {s.error}</div>}
      {s.kind === "done" && (
        <div className="text-emerald-700 flex items-center gap-1 font-medium" data-wipe-ok={l.transmitter}>
          <CheckCircle2 className="h-4 w-4" aria-hidden /> {s.raw
            ? `Transmitter ${l.transmitter}'s files are on the server, whole. The server makes the mic track; you can go.`
            : `Uploaded and checked: you can now wipe transmitter ${l.transmitter}.`}
        </div>
      )}
    </li>
  );
}

/** A 4-minute 16 kHz FLAC part is about 3.7 MB; a part of a whole file is 16 MB. */
const FLAC_PART_BYTES = 3.7e6;

/** The upload speed of this computer now, and the time left at that speed (owner, 5 Dec 2026). */
export function LarkUploadSpeed({ job }: { job: LarkJobItem }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 5000); return () => clearInterval(t); }, []);
  const rate = uploadMeter.rate();
  const whole = job.lanes?.encoders === 0 || Object.keys(job.raw ?? {}).length > 0;
  let left = 0;
  for (const l of job.layouts) {
    const s = job.states[l.transmitter];
    if (s && (s.kind === "working" || s.kind === "paused")) left += Math.max(0, s.total - s.done);
  }
  const bytesLeft = left * (whole ? LARK_RAW_PART_BYTES : FLAC_PART_BYTES);
  const eta = timeLeftText(bytesLeft, rate);
  return (
    <p className="text-sm font-medium" data-lark-speed="">
      {rate == null
        ? "Upload speed: measuring (shown once the first part has landed)."
        : `Upload speed: ${mbitText(rate)} over the last few minutes${eta ? ` · ${eta}` : ""}${lastPartText(uploadMeter.last())}.`}
    </p>
  );
}

export function LarkImport({ recordingId, scheduledStart, scheduledEnd, onClose, label }: {
  recordingId: string; scheduledStart: string; scheduledEnd: string; onClose?: () => void;
  /** "Jupiter, 1 Dec": how the toast on other pages names this lesson. */
  label?: string;
}) {
  const lessonMs = Date.parse(scheduledEnd) - Date.parse(scheduledStart);
  const jobs = useLarkImports();
  // The classroom laptop's Lark mics card steps aside while this panel is open (it lists the same transmitters).
  useEffect(() => larkPanelOpened(recordingId), [recordingId]);
  // In the HEC Classroom app: the plugged-in transmitters, for THIS lesson only (chosen by hand, so it need not have
  // been recorded on this laptop). Only the recordings made during it go up; the rest are listed as left out.
  const lessonNow = useCallback(async (): Promise<LessonsNow> => {
    const row = (await loadLessons([recordingId]))[0];
    const state = row ? lessonReady(row, Date.now(), await serverTakesEarlyMics()) : { ready: true, why: null };
    return {
      lessons: [{
        id: recordingId, label: label ?? row?.label ?? "this lesson", scheduled_start: scheduledStart, scheduled_end: scheduledEnd,
        started_at: row?.started_at ?? null, ended_at: row?.ended_at ?? null, ...state,
      }],
      none: null,
    };
  }, [recordingId, label, scheduledStart, scheduledEnd]);
  const job: LarkJobItem | undefined = jobs.find((j) => j.recordingId === recordingId);
  const [picked, setPicked] = useState<Picked[]>([]);
  const [server, setServer] = useState<ServerTrack[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [memory, setMemory] = useState<DeviceMemory>(loadLarkMemory);
  /** The mics the lesson's board seats a child at (empty when it cannot be read): a worn mic must not be left out. */
  const [seated, setSeated] = useState<number[]>([]);
  /** Files skipped as the same name, size and date as one already picked (two transmitters can write identical ones). */
  const [skipped, setSkipped] = useState<string[]>([]);

  const loadServer = useCallback(async () => {
    const { data } = await (supabase as any).from("class_recording_tracks")
      .select("track, import_state, import_completed_at, total_ms").eq("recording_id", recordingId);
    setServer((data ?? []).filter((t: ServerTrack) => /^mic[1-8]$/.test(t.track)));
    try {
      const { data: rec } = await (supabase as any).from("class_recordings").select("session_id").eq("id", recordingId).maybeSingle();
      if (!rec?.session_id) return;
      const { data: seats } = await (supabase as any).from("lesson_mic_seats").select("mic").eq("session_id", rec.session_id);
      setSeated([...new Set<number>((seats ?? []).map((r: { mic: number }) => Number(r.mic)))].filter((n) => n >= 1 && n <= 8));
    } catch { /* a hint only */ }
  }, [recordingId]);
  useEffect(() => { void loadServer(); }, [loadServer]);
  // A transmitter finished, or the import ended: the server's line is read again.
  const finishedCount = job ? job.layouts.filter((l) => txEnded(job.states[l.transmitter])).length : 0;
  useEffect(() => { void loadServer(); setMemory(loadLarkMemory()); }, [finishedCount, job?.phase, loadServer]);

  const toPicked = async (chosen: Chosen[]): Promise<Picked[]> => {
    const fresh: Picked[] = [];
    for (const { file, relativePath, handle } of chosen) {
      if (/^\./.test(file.name)) continue;                       // macOS ._ files on the card
      const p: Picked = { key: `${relativePath}|${file.size}|${file.lastModified}`, file, relativePath, tx: guessTransmitter(file.name, relativePath), device: null, handle };
      try {
        if (!/\.(wav|wave|bwf)$/i.test(file.name)) throw new LarkFileError("not_wav", "Not a WAV file");
        p.info = await readHeader(file);
        p.device = deviceIdentity(p.info, file.name);
        // The device remembered from an earlier upload wins over a guess from the name.
        p.tx = rememberedTransmitter(loadLarkMemory(), p.device) ?? p.tx;
      } catch (e) { p.error = errText(e); p.tx = null; }
      fresh.push(p);
    }
    return fresh;
  };

  const onPick = async (chosen: Chosen[]) => {
    if (!chosen.length) return;
    const fresh = await toPicked(chosen);
    const seen = new Set(picked.map((x) => x.key));
    const dup: string[] = [];
    const add: Picked[] = [];
    for (const x of fresh) { if (seen.has(x.key)) dup.push(x.relativePath); else { seen.add(x.key); add.push(x); } }
    if (dup.length) setSkipped((s) => [...s, ...dup]);
    setPicked((old) => {
      const had = new Set(old.map((x) => x.key));
      return [...old, ...add.filter((x) => !had.has(x.key))];
    });
  };

  /** Files chosen again for an import whose files this browser could not keep. */
  const onPickAgain = (chosen: Chosen[]) => {
    if (!job) return;
    larkImports.provide(job.id, chosen.map((c) => ({ file: c.file, name: c.file.name, bytes: c.file.size })));
  };

  const layouts: TransmitterLayout[] = [1, 2, 3, 4, 5, 6, 7, 8].map((tx) => {
    const fs = picked.filter((p) => p.tx === tx && p.info).map((p): LarkFile => ({
      key: p.key, name: p.file.name, relativePath: p.relativePath, bytes: p.file.size, lastModified: p.file.lastModified, info: p.info!,
    }));
    if (!fs.length) return null;
    // A transmitter left on after class: everything after the lesson's end + 15 min stays off the upload (owner, 8 Dec 2026).
    const cut = cutAfterLesson(fs, lessonCutAt(scheduledEnd), Date.parse(scheduledStart));
    const l = layoutTransmitter(tx, cut.files);
    const note = cutNote(cut);
    if (note) l.notes.push(note);
    return l;
  }).filter((x): x is TransmitterLayout => !!x);
  const problemsOf = (l: TransmitterLayout) => {
    const len = checkLength(l.durationMs, lessonMs);
    return len ? [...l.problems, len] : l.problems;
  };
  const doneOnServer = (tx: number) => server.find((t) => t.track === `mic${tx}`)?.import_state === "complete";
  const doneKey = [1, 2, 3, 4, 5, 6, 7, 8].filter(doneOnServer).join(",");
  const doneSet = useMemo(() => new Set(doneKey ? doneKey.split(",").map(Number) : []), [doneKey]);

  const left = transmittersLeftOut(layouts.map((l) => l.transmitter), [1, 2, 3, 4, 5, 6, 7, 8].filter(doneOnServer), seated);
  const notUsed = picked.filter((p) => p.info && p.tx == null).length;
  const leftOutLine = left.missing.length
    ? `No files are set to transmitter ${left.missing.join(", ")}${left.seatedMissing.length ? ` (the mic board seats a child at mic ${left.seatedMissing.join(", ")})` : ""}`
      + `${notUsed ? `, and ${notUsed} file${notUsed === 1 ? " is" : "s are"} set to "Not used"` : ""}: it will be missing from the lesson.`
    : null;
  const warnings = [
    ...picked.map((p) => deviceWarning(memory, p.device, p.tx)).filter((w): w is string => !!w),
    ...(leftOutLine && (left.seatedMissing.length || notUsed) ? [leftOutLine] : []),
  ];
  const ready = layouts.filter((l) => !doneOnServer(l.transmitter) && !problemsOf(l).length);
  const live = job && job.phase !== "done";
  const working = job?.phase === "running" || job?.phase === "checking_files";

  const run = async () => {
    if (warnings.length && !window.confirm(`${warnings.join("\n")}\n\nUpload with these numbers anyway?`)) return;
    if (!ready.length) return;
    const txs = new Set(ready.map((l) => l.transmitter));
    setProblem(null);
    try {
      await larkImports.add({
        recordingId,
        label: label ?? "this lesson",
        layouts: ready,
        files: picked.filter((p) => p.tx != null && txs.has(p.tx) && p.info).map((p) => ({
          key: p.key, file: p.file, name: p.file.name, relativePath: p.relativePath, bytes: p.file.size, lastModified: p.file.lastModified,
          transmitter: p.tx!, device: p.device, handle: p.handle,
        })),
      });
      setPicked([]);
      setSkipped([]);
    } catch (e) { setProblem(errText(e)); }
  };

  const startOver = async () => { if (job) await larkImports.dismiss(job.id); setPicked([]); setSkipped([]); };

  return (
    <div className="rounded-md border p-3 space-y-3 text-sm" data-lark-import="">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium flex items-center gap-1.5"><Mic className="h-4 w-4" aria-hidden /> Add the Lark microphones</span>
        {onClose && <Button size="sm" variant="ghost" onClick={onClose}>Close</Button>}
      </div>
      <LarkDrivesUpload getLessons={lessonNow} />
      {server.length > 0 && (
        <p className="text-xs">On the server: {server.map((t) => `mic ${t.track.slice(3)} ${t.import_state === "complete" ? "added" : "unfinished"}`).join(", ")}</p>
      )}

      {job ? (
        <div className="space-y-2" data-lark-job={job.phase}>
          <p role="status">{jobLine(job)}</p>
          {working && <p className="text-xs text-muted-foreground" data-lark-keep-open="">{LARK_KEEP_APP_OPEN}</p>}
          <ul className="space-y-2">
            {job.layouts.map((l) => (
              <TxRow key={l.transmitter} l={l} s={job.states[l.transmitter] ?? { kind: "idle" }} already={doneOnServer(l.transmitter)} />
            ))}
          </ul>
          {job.phase === "running" && <LarkUploadSpeed job={job} />}
          {job.phase === "running" && job.lanes && (
            <p className="text-xs text-muted-foreground" data-lark-lanes="">
              {job.pausing
                ? "Pausing: the parts already on their way finish first."
                : `All transmitters at the same time: up to ${job.lanes.encoders} part${job.lanes.encoders === 1 ? "" : "s"} made and ${job.lanes.uploads} uploaded together.`}
            </p>
          )}
          {job.phase === "needs_files" && (
            <div className="space-y-2" data-lark-missing="">
              <p className="text-amber-700">Choose these files again (the same files: matched by name and size):</p>
              <ul className="list-disc pl-5 text-xs break-all">{job.missing.map((m) => <li key={m}>{m}</li>)}</ul>
              <PickButtons onPick={onPickAgain} />
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {job.phase === "running" && (
              <Button size="sm" variant="outline" className="min-h-9" disabled={job.pausing} onClick={() => larkImports.pause(job.id)}>
                {job.pausing ? <Loader2 className="h-4 w-4 animate-spin mr-1" aria-hidden /> : null} Pause
              </Button>
            )}
            {job.phase === "needs_permission" && (
              <Button size="sm" className="min-h-9" onClick={() => void larkImports.allow(job.id)}>Allow reading the files</Button>
            )}
            {job.phase === "paused" && (
              <Button size="sm" className="min-h-9" onClick={() => larkImports.resume(job.id)}><RotateCcw className="h-4 w-4 mr-1" aria-hidden /> Continue</Button>
            )}
            {(job.phase === "done" || (live && !working && job.phase !== "elsewhere")) && (
              <Button size="sm" variant="ghost" className="min-h-9" onClick={() => void startOver()}>
                {job.phase === "done" ? "Clear" : "Start over with other files"}
              </Button>
            )}
          </div>
        </div>
      ) : null}

      {(!job || job.phase === "done") && (
        <>
          <p className="text-muted-foreground">
            Plug in each transmitter and pick its recordings (a folder or the files). The number is the sticker on the transmitter:
            check it below. Once you press Upload you can close this panel or move to other pages: the upload carries on while the
            app stays open on this computer, until every transmitter says it may be wiped.
          </p>
          <PickButtons onPick={(c) => void onPick(c)} />

          {picked.length > 0 && (
            <ul className="divide-y">
              {picked.map((p) => (
                <li key={p.key} className="py-1.5 flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 break-all">
                    {p.relativePath}
                    {p.info && <span className="text-muted-foreground"> · {Math.round(p.info.durationMs / 60000)} min, {p.info.sampleRate / 1000} kHz {p.info.bitDepth}-bit{p.info.isFloat ? " float" : ""}</span>}
                    {p.error && <span className="block text-rose-700">Refused: {p.error}</span>}
                    {deviceWarning(memory, p.device, p.tx) && <span className="block text-amber-700">{deviceWarning(memory, p.device, p.tx)}</span>}
                  </span>
                  {p.info && (
                    <select aria-label={`Transmitter for ${p.file.name}`} className="border rounded px-2 min-h-9"
                      value={p.tx ?? ""} onChange={(e) => {
                        const tx = e.target.value ? Number(e.target.value) : null;
                        setPicked((o) => o.map((x) => (x.key === p.key ? { ...x, tx } : x)));
                      }}>
                      <option value="">Not used</option>
                      {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>Transmitter {n}</option>)}
                    </select>
                  )}
                </li>
              ))}
            </ul>
          )}

          {layouts.length > 0 && (
            <ul className="space-y-2">
              {layouts.map((l) => (
                <li key={l.transmitter} className="rounded border p-2" data-transmitter={l.transmitter}>
                  <div className="font-medium">Transmitter {l.transmitter}: {l.files.length} file{l.files.length === 1 ? "" : "s"}, {Math.round(l.durationMs / 60000)} min</div>
                  {l.notes.map((n) => <div key={n} className="text-xs text-muted-foreground">{n}</div>)}
                  {doneOnServer(l.transmitter) && <div className="text-emerald-700">Already added to this lesson.</div>}
                  {problemsOf(l).map((n) => <div key={n} className="text-rose-700">Refused: {n}</div>)}
                </li>
              ))}
            </ul>
          )}
          {skipped.length > 0 && (
            <p className="text-amber-700" data-lark-skipped="">
              {skipped.length} file{skipped.length === 1 ? " was" : "s were"} skipped: the same name, size and date as a file already picked
              ({skipped.slice(0, 3).join(", ")}{skipped.length > 3 ? ", ..." : ""}). Two transmitters can write files like that: pick each
              transmitter&apos;s folder instead of loose files.
            </p>
          )}
          {leftOutLine && <p className="text-amber-700" data-lark-left-out={left.missing.join(",")}>{leftOutLine}</p>}
          {problem && <p className="text-rose-700" role="alert">{problem}</p>}
          {ready.length > 0 && (
            <div className="flex gap-2">
              <Button size="sm" className="min-h-9" onClick={() => void run()}>
                <Upload className="h-4 w-4 mr-1" aria-hidden /> Upload {ready.length} transmitter{ready.length === 1 ? "" : "s"}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

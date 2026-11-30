import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, FolderOpen, Loader2, Mic, RotateCcw, Upload, XCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { files as fileStore } from "@/lib/files";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { sha256Hex } from "@/lib/recorder/hash";
import {
  WAV_HEAD_BYTES, LarkFileError, checkLength, chunkPlan, deviceIdentity, deviceWarning, guessTransmitter, layoutTransmitter,
  parseTrailingChunks, parseWavHeader, rememberDevice, rememberedTransmitter, sourceForServer, type DeviceMemory, type LarkFile,
  type TransmitterLayout,
} from "@/lib/recorder/larkImport";
import { encodePlan, type EncodePlan } from "@/lib/recorder/larkEncode";
import { PAUSED_BY_TEACHER, larkConcurrency, runLarkPipeline, type LarkPipelineIO, type TxState } from "@/lib/recorder/larkPipeline";
import { LarkWorkerPool } from "@/lib/recorder/larkWorkerPool";

/**
 * "Add the Lark microphones" (owner, 28 Nov 2026): after class the lesson's teacher adds the four transmitters'
 * own recordings to the lesson's recording, as tracks mic1..mic4 (supabase/migrations/20261128120000_recorder_lark_tracks.sql).
 * The files never leave the browser as WAV: each 4-minute piece is decoded, resampled to 16 kHz and encoded FLAC
 * in a Worker (src/lib/recorder/larkWorker.ts, File.slice: nothing is held whole), registered, uploaded through the
 * one file store, read back and confirmed by the server; the server then checks every piece's byte count before the
 * page says a transmitter may be wiped. Picking the same files again after a dropped connection carries on.
 * Every transmitter goes at the same time (owner, 30 Nov 2026): src/lib/recorder/larkPipeline.ts schedules the
 * pieces, one encode Worker per transmitter (as many as the device has cores for) and a shared pool of uploads.
 */

const BUCKET = "class-recorder-audio";

interface Picked { key: string; file: File; relativePath: string; info?: LarkFile["info"]; error?: string; tx: number | null; device: string | null }

// Which device identity was which sticker number, in this browser (identities and numbers only, never a name).
const MEMORY_KEY = "hec.lark.deviceTransmitters";
const loadMemory = (): DeviceMemory => { try { return JSON.parse(localStorage.getItem(MEMORY_KEY) || "{}") || {}; } catch { return {}; } };
const saveMemory = (m: DeviceMemory) => { try { localStorage.setItem(MEMORY_KEY, JSON.stringify(m)); } catch { /* private mode */ } };

interface ServerTrack { track: string; import_state: string | null; import_completed_at: string | null; total_ms: number | null }

const errText = (e: unknown) => String((e as any)?.message ?? e ?? "error");

async function rpc<T = any>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await (supabase as any).rpc(fn, args);
  if (error) throw new Error(String(error.message ?? error));
  return data as T;
}

async function readHeader(file: File): Promise<LarkFile["info"]> {
  const head = new Uint8Array(await file.slice(0, Math.min(file.size, WAV_HEAD_BYTES)).arrayBuffer());
  const info = parseWavHeader(head, file.size);
  if (info.afterDataOffset != null && (!info.meta.timeReferenceSamples && !info.meta.ixml)) {
    const tail = new Uint8Array(await file.slice(info.afterDataOffset, Math.min(file.size, info.afterDataOffset + (256 << 10))).arrayBuffer());
    parseTrailingChunks(info, tail);
  }
  return info;
}

export function LarkImport({ recordingId, scheduledStart, scheduledEnd, onClose }: {
  recordingId: string; scheduledStart: string; scheduledEnd: string; onClose?: () => void;
}) {
  const lessonMs = Date.parse(scheduledEnd) - Date.parse(scheduledStart);
  const [picked, setPicked] = useState<Picked[]>([]);
  const [server, setServer] = useState<ServerTrack[]>([]);
  const [state, setState] = useState<Record<number, TxState>>({});
  const [busy, setBusy] = useState(false);
  const [pausing, setPausing] = useState(false);
  const [lanes, setLanes] = useState<{ encoders: number; uploads: number } | null>(null);
  const stop = useRef(false);
  const pool = useRef<LarkWorkerPool | null>(null);
  const [memory] = useState<DeviceMemory>(loadMemory);

  const loadServer = useCallback(async () => {
    const { data } = await (supabase as any).from("class_recording_tracks")
      .select("track, import_state, import_completed_at, total_ms").eq("recording_id", recordingId);
    setServer((data ?? []).filter((t: ServerTrack) => /^mic[1-4]$/.test(t.track)));
  }, [recordingId]);
  useEffect(() => { void loadServer(); }, [loadServer]);
  useEffect(() => () => { stop.current = true; pool.current?.terminate(); }, []);
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const onPick = async (list: FileList | null) => {
    if (!list?.length) return;
    const fresh: Picked[] = [];
    for (const file of Array.from(list)) {
      const relativePath = (file as any).webkitRelativePath || file.name;
      if (/^\./.test(file.name)) continue;                       // macOS ._ files on the card
      const p: Picked = { key: `${relativePath}|${file.size}|${file.lastModified}`, file, relativePath, tx: guessTransmitter(file.name, relativePath), device: null };
      try {
        if (!/\.(wav|wave|bwf)$/i.test(file.name)) throw new LarkFileError("not_wav", "Not a WAV file");
        p.info = await readHeader(file);
        p.device = deviceIdentity(p.info, file.name);
        // The device remembered from an earlier upload wins over a guess from the name.
        p.tx = rememberedTransmitter(loadMemory(), p.device) ?? p.tx;
      } catch (e) { p.error = errText(e); p.tx = null; }
      fresh.push(p);
    }
    setPicked((old) => {
      const seen = new Set(old.map((x) => x.key));
      return [...old, ...fresh.filter((x) => !seen.has(x.key))];
    });
  };

  const layouts: TransmitterLayout[] = [1, 2, 3, 4].map((tx) => {
    const fs = picked.filter((p) => p.tx === tx && p.info).map((p): LarkFile => ({
      key: p.key, name: p.file.name, relativePath: p.relativePath, bytes: p.file.size, lastModified: p.file.lastModified, info: p.info!,
    }));
    return fs.length ? layoutTransmitter(tx, fs) : null;
  }).filter((x): x is TransmitterLayout => !!x);
  const problemsOf = (l: TransmitterLayout) => {
    const len = checkLength(l.durationMs, lessonMs);
    return len ? [...l.problems, len] : l.problems;
  };
  const doneOnServer = (tx: number) => server.find((t) => t.track === `mic${tx}`)?.import_state === "complete";

  const warnings = picked.map((p) => deviceWarning(memory, p.device, p.tx)).filter((w): w is string => !!w);
  const run = async () => {
    if (warnings.length && !window.confirm(`${warnings.join("\n")}\n\nUpload with these numbers anyway?`)) return;
    const todo = layouts.filter((l) => !doneOnServer(l.transmitter) && !problemsOf(l).length && state[l.transmitter]?.kind !== "done");
    if (!todo.length) return;
    stop.current = false;
    setPausing(false);
    setBusy(true);
    // Every transmitter at once: one encode Worker each (fewer on a small device), a shared pool of uploads.
    const c = larkConcurrency(typeof navigator !== "undefined" ? (navigator as any) : undefined, todo.length);
    setLanes({ encoders: c.encoders, uploads: c.uploads });
    const workers = new LarkWorkerPool(c.encoders, () => new Worker(new URL("../../lib/recorder/larkWorker.ts", import.meta.url), { type: "module" }));
    pool.current = workers;
    const byTx = new Map<number, { layout: TransmitterLayout; plan: EncodePlan; files: Record<string, Blob> }>();
    for (const l of todo) {
      const files: Record<string, Blob> = {};
      for (const p of picked) if (p.tx === l.transmitter) files[p.key] = p.file;
      byTx.set(l.transmitter, { layout: l, plan: encodePlan(l), files });
    }
    const io: LarkPipelineIO = {
      begin: (tx) => {
        const l = byTx.get(tx)!.layout;
        return rpc("recorder_lark_begin", { p_recording: recordingId, p_transmitter: tx, p_duration_ms: l.durationMs, p_source: sourceForServer(l) });
      },
      encode: (tx, span) => workers.encode({ plan: byTx.get(tx)!.plan, span, files: byTx.get(tx)!.files }),
      register: (tx, span, made) => rpc("recorder_lark_chunk", {
        p_recording: recordingId, p_transmitter: tx, p_seq: span.seq, p_byte_size: made.bytes.length, p_sha256: made.sha256,
        p_t_start_ms: made.tStartMs, p_t_end_ms: made.tEndMs,
      }),
      upload: (path, bytes) => fileStore.upload(BUCKET, path, new Blob([bytes as BlobPart], { type: "audio/flac" }), "audio/flac"),
      readBack: async (path) => new Uint8Array(await (await fileStore.download(BUCKET, path)).arrayBuffer()),
      confirm: (chunkId, sha) => rpc("recorder_lark_confirm", { p_chunk: chunkId, p_readback_sha256: sha }),
      finish: (tx) => rpc("recorder_lark_finish", { p_recording: recordingId, p_transmitter: tx }),
      sha256: (bytes) => sha256Hex(bytes),
      online: () => navigator.onLine,
    };
    try {
      await runLarkPipeline(todo.map((l) => ({ transmitter: l.transmitter, spans: chunkPlan(l.outFrames) })), io, {
        encoders: c.encoders, uploads: c.uploads, lanes: c.lanes,
        shouldStop: () => stop.current,
        onState: (tx, s) => setState((o) => ({ ...o, [tx]: s })),
        onDone: (tx) => {
          let mem = loadMemory();
          for (const p of picked) if (p.tx === tx) mem = rememberDevice(mem, p.device, tx);
          saveMemory(mem);
        },
      });
    } catch (e) {
      // runLarkPipeline settles every transmitter itself; this only guards against a bug in it.
      setState((o) => {
        const n = { ...o };
        for (const l of todo) {
          const s = o[l.transmitter];
          if (s?.kind === "working") n[l.transmitter] = { kind: "paused", done: s.done, total: s.total, error: errText(e) };
        }
        return n;
      });
    } finally {
      workers.terminate();
      if (pool.current === workers) pool.current = null;
      setBusy(false);
      setPausing(false);
      void loadServer();
    }
  };

  const ready = layouts.filter((l) => !doneOnServer(l.transmitter) && !problemsOf(l).length && state[l.transmitter]?.kind !== "done");

  return (
    <div className="rounded-md border p-3 space-y-3 text-sm" data-lark-import="">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium flex items-center gap-1.5"><Mic className="h-4 w-4" aria-hidden /> Add the Lark microphones</span>
        {onClose && <Button size="sm" variant="ghost" onClick={onClose} disabled={busy}>Close</Button>}
      </div>
      <p className="text-muted-foreground">
        Plug in each transmitter and pick its recordings (a folder or the files). The number is the sticker on the transmitter:
        check it below. Keep this page open until every transmitter says it may be wiped.
      </p>
      {server.length > 0 && (
        <p className="text-xs">On the server: {server.map((t) => `mic ${t.track.slice(3)} ${t.import_state === "complete" ? "added" : "unfinished"}`).join(", ")}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <label className="inline-flex">
          <input type="file" multiple accept=".wav,.WAV,audio/wav,audio/x-wav" className="sr-only" disabled={busy}
            onChange={(e) => { void onPick(e.target.files); e.target.value = ""; }} />
          <span className="inline-flex items-center gap-1.5 rounded-md border px-3 min-h-9 cursor-pointer"><Upload className="h-4 w-4" aria-hidden /> Pick files</span>
        </label>
        <label className="inline-flex">
          <input type="file" multiple className="sr-only" disabled={busy} {...({ webkitdirectory: "", directory: "" } as any)}
            onChange={(e) => { void onPick(e.target.files); e.target.value = ""; }} />
          <span className="inline-flex items-center gap-1.5 rounded-md border px-3 min-h-9 cursor-pointer"><FolderOpen className="h-4 w-4" aria-hidden /> Pick a folder</span>
        </label>
      </div>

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
                <select aria-label={`Transmitter for ${p.file.name}`} className="border rounded px-2 min-h-9" disabled={busy}
                  value={p.tx ?? ""} onChange={(e) => {
                    const tx = e.target.value ? Number(e.target.value) : null;
                    setPicked((o) => o.map((x) => (x.key === p.key ? { ...x, tx } : x)));
                  }}>
                  <option value="">Not used</option>
                  {[1, 2, 3, 4].map((n) => <option key={n} value={n}>Transmitter {n}</option>)}
                </select>
              )}
            </li>
          ))}
        </ul>
      )}

      {layouts.length > 0 && (
        <ul className="space-y-2">
          {layouts.map((l) => {
            const s = state[l.transmitter] ?? { kind: "idle" };
            const probs = problemsOf(l);
            return (
              <li key={l.transmitter} className="rounded border p-2" data-transmitter={l.transmitter}>
                <div className="font-medium">Transmitter {l.transmitter}: {l.files.length} file{l.files.length === 1 ? "" : "s"}, {Math.round(l.durationMs / 60000)} min</div>
                {l.notes.map((n) => <div key={n} className="text-xs text-muted-foreground">{n}</div>)}
                {doneOnServer(l.transmitter) && s.kind !== "done" && <div className="text-emerald-700">Already added to this lesson.</div>}
                {probs.map((n) => <div key={n} className="text-rose-700">Refused: {n}</div>)}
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
                    <CheckCircle2 className="h-4 w-4" aria-hidden /> Uploaded and checked: you can now wipe transmitter {l.transmitter}.
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {busy && lanes && (
        <p className="text-xs text-muted-foreground" data-lark-lanes="">
          {pausing
            ? "Pausing: the parts already on their way finish first."
            : `All transmitters at the same time: up to ${lanes.encoders} part${lanes.encoders === 1 ? "" : "s"} made and ${lanes.uploads} uploaded together.`}
        </p>
      )}
      {(ready.length > 0 || busy) && (
        <div className="flex gap-2">
          <Button size="sm" className="min-h-9" onClick={() => void run()} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin mr-1" aria-hidden /> : Object.values(state).some((s) => s.kind === "paused") ? <RotateCcw className="h-4 w-4 mr-1" aria-hidden /> : <Upload className="h-4 w-4 mr-1" aria-hidden />}
            {busy ? "Uploading…" : Object.values(state).some((s) => s.kind === "paused") ? "Continue" : `Upload ${ready.length} transmitter${ready.length === 1 ? "" : "s"}`}
          </Button>
          {busy && <Button size="sm" variant="outline" className="min-h-9" disabled={pausing} onClick={() => { stop.current = true; setPausing(true); }}>Pause</Button>}
        </div>
      )}
    </div>
  );
}

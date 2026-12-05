import { useCallback, useEffect, useRef, useState } from "react";
import { HardDrive, Loader2, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  WAV_HEAD_BYTES, checkLength, layoutTransmitter, parseTrailingChunks, parseWavHeader, type LarkFile, type TransmitterLayout,
} from "@/lib/recorder/larkImport";
import { larkImports, useLarkImports } from "@/lib/larkImports";
import { txEnded } from "@/lib/larkImports/queue";
import {
  allowDrives, decideDrives, fileSig, listPlaces, probeDrive, readDrive, readySignature, rememberPlace, verdictLine, writeTag,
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

/** Files already sent to another lesson (a transmitter that was not wiped): their `name|bytes`. */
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

export function LarkAutoImport({ recordingId, lessonMs, label, doneOnServer }: {
  recordingId: string; lessonMs: number; label: string; doneOnServer: Set<number>;
}) {
  const jobs = useLarkImports();
  const job = jobs.find((j) => j.recordingId === recordingId);
  const [places, setPlaces] = useState<Place[]>([]);
  const [needsAllow, setNeedsAllow] = useState(false);
  const [verdicts, setVerdicts] = useState<{ slot: string; name: string; v: DriveVerdict }[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [numberFor, setNumberFor] = useState<Record<string, string>>({});
  const lastSig = useRef("");
  const headers = useRef(new Map<string, LarkFile["info"] | Error>());
  const elsewhere = useRef(new Map<string, boolean>());
  const busy = useRef(false);

  const loadPlaces = useCallback(async () => { setPlaces(await listPlaces().catch(() => [])); }, []);
  useEffect(() => { void loadPlaces(); }, [loadPlaces]);

  const inFlight = new Set(job && job.phase !== "done" ? job.layouts.filter((l) => !txEnded(job.states[l.transmitter])).map((l) => l.transmitter) : []);
  const jobBusy = !!job && job.phase !== "done";

  const scan = useCallback(async () => {
    if (busy.current || !places.length) return;
    busy.current = true;
    try {
      let allow = false;
      const reads: Read[] = [];
      for (const p of places) {
        const probe = await probeDrive(p.handle);
        if (probe.kind === "needs_allow") { allow = true; continue; }
        if (probe.kind !== "found") continue;
        const files: Read["files"] = [];
        const problems: string[] = [];
        for (const w of probe.drive.wavs) {
          const key = `${w.relativePath}|${w.file.size}|${w.file.lastModified}`;
          let info = headers.current.get(key);
          if (!info) { info = await headerOf(w.file).catch((e) => (e instanceof Error ? e : new Error(errText(e)))); headers.current.set(key, info); }
          if (info instanceof Error) { problems.push(`${w.file.name}: ${info.message}`); continue; }
          files.push({ key, name: w.file.name, relativePath: w.relativePath, bytes: w.file.size, lastModified: w.file.lastModified, info, file: w.file, handle: w.handle });
        }
        let layout: TransmitterLayout | null = null;
        if (probe.drive.tag && files.length) {
          layout = layoutTransmitter(probe.drive.tag.transmitter, files);
          const len = checkLength(layout.durationMs, lessonMs);
          problems.push(...layout.problems, ...(len ? [len] : []));
        }
        reads.push({ slot: p.slot, drive: probe.drive, files, layout, problems });
      }
      setNeedsAllow(allow);
      // Which files went to another lesson: asked once per file per panel.
      const ask = reads.flatMap((r) => r.files).filter((f) => !elsewhere.current.has(fileSig(f)));
      if (ask.length) {
        const used = await usedElsewhere(recordingId, ask).catch(() => new Set<string>());
        for (const f of ask) elsewhere.current.set(fileSig(f), used.has(fileSig(f)));
      }
      const used = new Set([...elsewhere.current].filter(([, v]) => v).map(([k]) => k));
      const seen: SeenDrive[] = reads.map((r) => ({ slot: r.slot, name: r.drive.name, tag: r.drive.tag, files: r.files.map((f) => ({ key: f.key, name: f.name, bytes: f.bytes })), problems: r.problems }));
      const decided = decideDrives(seen, doneOnServer, inFlight, used);
      setVerdicts(reads.map((r) => ({ slot: r.slot, name: r.drive.name, v: decided.get(r.slot)! })));

      // Start once two scans agree, and nothing of this lesson is on its way (one job per lesson).
      const sig = readySignature(decided);
      const steady = sig && sig === lastSig.current;
      lastSig.current = sig;
      if (!steady || jobBusy) return;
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
  }, [places, recordingId, lessonMs, label, doneOnServer, jobBusy, inFlight.size]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!places.length) return;
    void scan();
    const t = setInterval(() => void scan(), SCAN_MS);
    return () => clearInterval(t);
  }, [scan, places.length]);

  /** One tap per transmitter and USB port, ever: choose the drive, and number it if it has no number yet. */
  const addPlace = async () => {
    setProblem(null);
    try {
      const dir = await pickerWindow()!.showDirectoryPicker!({ id: "hec-lark-drive", mode: "readwrite" });
      await rememberPlace(dir);
      await loadPlaces();
      const d = await readDrive(dir);
      if (!d.tag) setProblem(`"${d.name}" has no number yet: choose its sticker number below.`);
    } catch (e) {
      if ((e as { name?: string } | null)?.name !== "AbortError") setProblem(errText(e));
    }
  };

  const giveNumber = async (slot: string) => {
    const n = Number(numberFor[slot]);
    const place = places.find((p) => p.slot === slot);
    if (!place || !(n >= 1 && n <= 4)) return;
    setProblem(null);
    try {
      const id = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
      await writeTag(place.handle, n, id);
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
          After that, plugging it in with this panel open is enough.
        </p>
      ) : verdicts.length ? (
        <ul className="space-y-1">
          {verdicts.map(({ slot, name, v }) => (
            <li key={slot} data-lark-drive={v.kind} className={v.kind === "refused" || v.kind === "clash" ? "text-rose-700" : v.kind === "old_files" ? "text-amber-700" : ""}>
              <span className="text-muted-foreground">{name}: </span>
              {v.kind === "ready" && jobBusy ? `Transmitter ${v.transmitter}: found. It starts when the upload under way finishes; keep it plugged in.` : verdictLine(v)}
              {v.kind === "needs_number" && (
                <span className="ml-2 inline-flex gap-1 items-center">
                  <select aria-label={`Sticker number for ${name}`} className="border rounded px-2 min-h-9" value={numberFor[slot] ?? ""}
                    onChange={(e) => setNumberFor((o) => ({ ...o, [slot]: e.target.value }))}>
                    <option value="">Number?</option>
                    {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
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
        <Button size="sm" variant="outline" className="min-h-9" onClick={() => void addPlace()}>
          <Plus className="h-4 w-4 mr-1" aria-hidden /> Add a transmitter to this computer
        </Button>
      </div>
      {problem && <p className="text-rose-700" role="alert">{problem}</p>}
    </div>
  );
}

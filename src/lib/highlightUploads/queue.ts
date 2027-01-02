/**
 * Class highlights: clips that upload in the background (owner, 1 Dec 2026).
 *
 * Why: a teacher films several clips in a row on an iPhone. The page used to hold ONE clip, shrink it, upload
 * it and block until the upload ended ("keep this page open"), so clip 2 had to wait for clip 1. Now a clip is
 * added in an instant and this queue does the rest, outside any page: it makes the clip ready for the TV
 * (shrinkForTv, one at a time), uploads it (two at a time), and, once the teacher has filled in the details
 * and ticked the box, records it for approval. Moving to another page does not stop it; a reload or a closed
 * browser does not lose it (store.ts keeps each clip on the device until the server has it).
 *
 * A clip's work is split into three steps that only depend on each other in this order:
 *   prepare  ->  upload  ->  send (the class_highlights row, which an admin then approves)
 * The row is made only when the clip is uploaded AND the teacher pressed Send (with the consent box ticked):
 * a teacher cannot edit a row afterwards (only an admin may update it), so the details must be settled first.
 * Uploading does not wait for the details, so the teacher fills them in while the clip is on its way.
 *
 * Pure on purpose: the video work, the file store, the database and the clock are passed in (queue.test:
 * scripts/pgtest/highlight-uploads.test.mjs), and nothing here imports the app, so node can run it.
 *
 * Failures: a dropped connection is tried again by itself (5 s, 15 s, 45 s, 2 min, 5 min), at once when the
 * browser is back online (retryAll). A refusal that retrying cannot fix (not your class, a child not enrolled,
 * a video that is too big, a video lost on a reload) stops the clip and says why; the teacher fixes or removes it.
 * The row's id is made here and kept, so a send whose answer was lost, sent again, is recognised (23505) and
 * counts as done: never two rows for one clip.
 */
import type { ClipStore } from "./store";

export const MAX_CLIP_BYTES = 40 * 1024 * 1024; // the class-highlights bucket's real 40 MB limit (41,943,040 bytes)
/** An original at most this big is also kept on the device the moment it is added (a bigger one only once it is shrunk). */
export const KEEP_ORIGINAL_BELOW = 40 * 1024 * 1024;
export const RETRY_DELAYS_MS = [5_000, 15_000, 45_000, 120_000, 300_000];

export type ClipStep = "prepare" | "upload" | "send";
export type ClipSource = "camera" | "library";
/** A key of the copy file (src/lib/copy/classHighlights.ts) and its numbers. */
export interface ClipNote { key: string; vars?: Record<string, string | number> }

export interface ClipDetails {
  title: string;
  captionVi: string;
  captionEn: string;
  studentIds: string[];
  /** "Every child in the clip is happy to be filmed" - needed before a clip is sent. */
  consent: boolean;
}

/** What is saved on the device for a clip. */
export interface ClipRecord {
  /** Also the id of its class_highlights row. */
  id: string;
  userId: string;
  classId: string;
  sessionId: string | null;
  name: string;
  ext: string;
  mime: string;
  originalBytes: number;
  /** The size of the video now held (the original, then the shrunk one). */
  bytes: number;
  durationSeconds: number | null;
  prepared: boolean;
  uploaded: boolean;
  storagePath: string | null;
  /** The teacher pressed Send: the row is made once the clip is uploaded. */
  sendRequested: boolean;
  details: ClipDetails;
  /** What the shrink did, for the card (words.ts / the copy file make the sentence). */
  note: ClipNote | null;
  /** Where the video came from: the in-app camera (small) or a file chosen from the device (may be 4K, needs a real shrink). */
  source?: ClipSource;
  addedAt: number;
}

/** A clip as the screens see it: the record and what is happening to it now. */
export interface ClipItem extends ClipRecord {
  busy: ClipStep | null;
  /** 0..1 while it is being made ready for the TV. */
  progress: number | null;
  error: string | null;
  errorStep: ClipStep | null;
  /** Trying again will not help: the teacher has to act. */
  permanent: boolean;
  /** Automatic tries are used up (or it is permanent): nothing runs until the teacher presses Try again. */
  halted: boolean;
  attempts: number;
  retryAt: number | null;
}

export interface PreparedClip { blob: Blob; ext: string; note: ClipNote | null }
export interface RowError { code?: string | null; message: string }
export interface SentEvent { id: string; classId: string }

export interface QueueDeps {
  store: ClipStore;
  /** Make the clip ready for the TV. Resolves with the video to upload (the original when it is already fine). */
  prepare(blob: Blob, name: string, onProgress: (fraction: number) => void): Promise<PreparedClip>;
  upload(path: string, blob: Blob, type: string): Promise<unknown>;
  removeFile(path: string): Promise<void>;
  /** Make the pending row. null = made. */
  insertRow(row: Record<string, unknown>): Promise<RowError | null>;
  deleteRow(id: string): Promise<void>;
  /** One queue per person per browser: false when another tab already holds it (it resumes saved clips; this one does not). */
  tryLock?(userId: string): Promise<boolean>;
  /** Signed out: another tab may run this person's queue now. */
  unlock?(userId: string): void;
  /** How big the file stored at this address is; null when it cannot be told. */
  sizeAt?(path: string): Promise<number | null>;
  now?(): number;
  uuid?(): string;
  setTimer?(fn: () => void, ms: number): unknown;
  clearTimer?(handle: unknown): void;
  maxBytes?: number;
  uploadConcurrency?: number;
  retryDelaysMs?: number[];
  /** How long one upload may run before it counts as stalled (an iPhone that was put away can leave one hanging). */
  uploadTimeoutMs?(bytes: number): number;
}

export interface AddInput {
  file: Blob;
  name: string;
  /** mp4 | mov | webm (the caller has checked it is a video we accept). */
  ext: string;
  classId: string;
  sessionId?: string | null;
  durationSeconds?: number | null;
  details?: Partial<ClipDetails>;
  /** Default "library". */
  source?: ClipSource;
}

/**
 * What a clip's `error` holds: one of these codes for what the queue itself found, else the raw message of the
 * file service or the database. Nothing here is shown as it is: words.ts turns it into a sentence of the copy file.
 */
export const ERR_LOST = "clip_lost"; // the video was not on the device any more (a reload before it was shrunk)
export const ERR_TOO_BIG = "clip_too_big"; // over 40 MB even after the shrink
export const ERR_STALLED = "upload_stalled"; // an upload that never answered

export function mimeOf(ext: string): string {
  return ext === "mov" ? "video/quicktime" : ext === "webm" ? "video/webm" : "video/mp4";
}

export function messageOf(e: unknown): string {
  const m = e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : String(e ?? "");
  return m || "unknown_error";
}

/** An error the teacher has to act on: retrying the same request would only fail the same way. */
function permanentError(message: string): Error & { permanent: true } {
  return Object.assign(new Error(message), { permanent: true as const });
}

/** True when a refusal message is specifically about exceeding the bucket's 40 MB size limit. */
export function isTooBigUploadMessage(message: string): boolean {
  return (
    /file is \d+ bytes; .+ allows \d+/i.test(message) ||
    /exceeded the maximum allowed size|payload too large|entity too large|file too large|\(413\)/i.test(message)
  );
}

/** A refusal by the file service or storage policy: not yours / too big / not a video. Never retried automatically. */
export function isPermanentUploadMessage(message: string, status?: number | null): boolean {
  if (typeof status === "number" && [400, 401, 403, 404, 413, 415, 422].includes(status)) {
    return true;
  }
  return (
    /\((400|401|403|404|413|415|422)\)/.test(message) ||
    isTooBigUploadMessage(message) ||
    /sign in again/i.test(message) ||
    /not allowed to upload/i.test(message) ||
    /does not take .+ files/i.test(message) ||
    /no bucket called/i.test(message) ||
    /invalid mime type|mime type .+ is not supported/i.test(message) ||
    /row-level security|permission denied/i.test(message)
  );
}

/** A refusal by the database (an RLS, check or foreign-key error) rather than a connection problem. */
export function isPermanentRowCode(code: string | null | undefined): boolean {
  return !!code && /^(23|42|22|P0|PGRST)/.test(code);
}

function clampDetails(d: ClipDetails): ClipDetails {
  return {
    title: d.title.slice(0, 120),
    captionVi: d.captionVi.slice(0, 300),
    captionEn: d.captionEn.slice(0, 300),
    studentIds: [...new Set(d.studentIds)],
    consent: d.consent === true,
  };
}

export function makeHighlightQueue(deps: QueueDeps) {
  const nowFn = deps.now ?? (() => Date.now());
  const uuid = deps.uuid ?? (() => crypto.randomUUID());
  const setTimer = deps.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>));
  const maxBytes = deps.maxBytes ?? MAX_CLIP_BYTES;
  const uploadSlots = deps.uploadConcurrency ?? 2;
  const delays = deps.retryDelaysMs ?? RETRY_DELAYS_MS;
  const timeoutFor = deps.uploadTimeoutMs ?? ((bytes: number) => Math.max(120_000, Math.ceil(bytes / 50_000) * 1000));
  const SLOTS: Record<ClipStep, number> = { prepare: 1, upload: uploadSlots, send: 2 };

  let userId: string | null = null;
  let active = false;
  let gen = 0; // a new sign-in (or sign-out) makes every job still running from before ignore its own result
  let items: ClipItem[] = [];
  const blobs = new Map<string, Blob>(); // the video in hand: works even where the device cannot keep it
  const cancelled = new Set<string>(); // removed while uploading: its file is cleaned up when the upload ends
  const listeners = new Set<() => void>();
  const sentListeners = new Set<(e: SentEvent) => void>();
  let chain: Promise<unknown> = Promise.resolve(); // device writes, in the order they were asked
  let timer: unknown = null;
  let heavyHeld = false; // a take is being filmed in the app: a real shrink would make it stutter and heat the phone

  const emit = () => { for (const l of [...listeners]) l(); };
  const setItems = (next: ClipItem[]) => { items = next; emit(); };
  const get = (id: string) => items.find((i) => i.id === id);
  const patch = (id: string, p: Partial<ClipItem>): ClipItem | null => {
    const cur = get(id);
    if (!cur) return null;
    const next = { ...cur, ...p };
    setItems(items.map((i) => (i.id === id ? next : i)));
    return next;
  };
  const fresh = (r: ClipRecord): ClipItem => ({
    ...r, busy: null, progress: null, error: null, errorStep: null, permanent: false, halted: false, attempts: 0, retryAt: null,
  });
  const toRecord = (i: ClipRecord): ClipRecord => ({
    id: i.id, userId: i.userId, classId: i.classId, sessionId: i.sessionId, name: i.name, ext: i.ext, mime: i.mime,
    originalBytes: i.originalBytes, bytes: i.bytes, durationSeconds: i.durationSeconds, prepared: i.prepared, uploaded: i.uploaded,
    storagePath: i.storagePath, sendRequested: i.sendRequested, details: { ...i.details, studentIds: [...i.details.studentIds] },
    note: i.note ? { key: i.note.key, vars: i.note.vars ? { ...i.note.vars } : undefined } : null, source: i.source, addedAt: i.addedAt,
  });
  const persist = (i: ClipRecord, blob?: Blob | null) => {
    const rec = toRecord(i);
    chain = chain.then(() => deps.store.put(rec, blob)).catch((e) => console.warn("highlight upload: could not save a clip on this device", e));
    return chain;
  };
  const forget = (id: string) => {
    chain = chain.then(() => deps.store.delete(id)).catch((e) => console.warn("highlight upload: could not forget a clip", e));
    return chain;
  };

  /** The row an admin will approve. `bare` is the row made only to delete a file again (no children, no words). */
  function rowFor(i: ClipRecord, bare = false): Record<string, unknown> {
    const d = i.details;
    const dur = i.durationSeconds && i.durationSeconds > 0 ? Math.min(600, Math.max(1, Math.round(i.durationSeconds))) : null;
    return {
      id: i.id,
      class_id: i.classId,
      session_id: bare ? null : i.sessionId,
      storage_path: i.storagePath,
      title: bare ? null : d.title.trim() || null,
      caption_vi: bare ? null : d.captionVi.trim() || null,
      caption_en: bare ? null : d.captionEn.trim() || null,
      student_ids: bare ? [] : [...new Set(d.studentIds)],
      duration_seconds: dur,
      uploaded_by: i.userId,
    };
  }

  /** What a teacher can delete is a file some PENDING row of theirs names; so an unwanted, uploaded clip gets a row for a moment. */
  async function discard(i: ClipRecord) {
    if (!i.storagePath) return;
    try {
      const err = await deps.insertRow(rowFor(i, true));
      if (err && err.code !== "23505") throw new Error(err.message);
      await deps.removeFile(i.storagePath);
      await deps.deleteRow(i.id);
    } catch (e) {
      console.warn("highlight upload: could not clean up a clip that was taken out", e);
    }
  }

  function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const t = setTimer(() => reject(new Error(ERR_STALLED)), ms);
      p.then((v) => { clearTimer(t); resolve(v); }, (e) => { clearTimer(t); reject(e); });
    });
  }

  // ---- the three steps -------------------------------------------------------------------------------

  async function sourceOf(id: string): Promise<Blob> {
    const held = blobs.get(id);
    if (held) return held;
    const saved = await deps.store.getBlob(id).catch(() => undefined);
    if (!saved) throw permanentError(ERR_LOST);
    blobs.set(id, saved);
    return saved;
  }

  async function doPrepare(id: string, g: number) {
    const it = get(id)!;
    const src = await sourceOf(id);
    const out = await deps.prepare(src, it.name, (f) => {
      const p = Math.round(Math.min(1, Math.max(0, f)) * 100) / 100;
      const cur = get(id);
      if (g === gen && cur && cur.progress !== p) patch(id, { progress: p });
    });
    if (out.blob.size > maxBytes) throw permanentError(ERR_TOO_BIG);
    if (g !== gen || !get(id)) return; // taken out, or signed out: the result is not wanted
    blobs.set(id, out.blob);
    const next = patch(id, {
      prepared: true, bytes: out.blob.size, ext: out.ext, mime: mimeOf(out.ext), storagePath: `${it.classId}/${uuid()}.${out.ext}`,
      note: out.note, busy: null, progress: null, error: null, errorStep: null, attempts: 0, retryAt: null, halted: false, permanent: false,
    });
    if (next) await persist(next, out.blob);
    pump();
  }

  const isConflict = (e: unknown) => (e as { status?: unknown })?.status === 409 || /\(409\)|already there|holds that name/i.test(messageOf(e));

  async function doUpload(id: string, g: number) {
    const it = get(id)!;
    const blob = await sourceOf(id);
    try {
      await withTimeout(deps.upload(it.storagePath!, blob, it.mime), timeoutFor(blob.size));
    } catch (e) {
      // "Already there" at the clip's own address, and as big as the clip: an earlier try whose answer was lost.
      if (!isConflict(e) || (await deps.sizeAt?.(it.storagePath!).catch(() => null)) !== blob.size) throw e;
    }
    if (cancelled.delete(id)) { await discard({ ...it, uploaded: true }); return; }
    const cur = get(id);
    if (g !== gen || !cur) {
      // signed out meanwhile: remember that it is up, so the next sign-in does not upload it again
      chain = chain.then(() => deps.store.put(toRecord({ ...(cur ?? it), uploaded: true }), null)).catch(() => {});
      return;
    }
    blobs.delete(id);
    const next = patch(id, { uploaded: true, busy: null, error: null, errorStep: null, attempts: 0, retryAt: null, halted: false, permanent: false });
    if (next) await persist(next, null);
    pump();
  }

  async function doSend(id: string, g: number) {
    const it = get(id)!;
    const err = await deps.insertRow(rowFor(it));
    // 23505: the row is already there (an earlier send whose answer was lost). That is a send that worked.
    if (err && err.code !== "23505") {
      throw Object.assign(new Error(err.message), { permanent: isPermanentRowCode(err.code) });
    }
    if (g === gen) setItems(items.filter((i) => i.id !== id));
    blobs.delete(id);
    await forget(id);
    for (const l of [...sentListeners]) l({ id, classId: it.classId });
    pump();
  }

  function failed(id: string, step: ClipStep, e: unknown, g: number) {
    if (g !== gen) return;
    const cur = get(id);
    if (!cur) { cancelled.delete(id); return; } // taken out while it ran: nothing to report
    const message = messageOf(e);
    const status = typeof (e as { status?: unknown })?.status === "number" ? (e as { status: number }).status : null;
    const conflict = step === "upload" && isConflict(e); // the name is taken: use a new one
    const permanent =
      !conflict &&
      ((e as { permanent?: boolean })?.permanent === true ||
        (step === "upload" && isPermanentUploadMessage(message, status)));
    const attempts = cur.attempts + 1;
    const giveUp = permanent || attempts > delays.length;
    const next = patch(id, {
      busy: null, progress: null, error: message, errorStep: step, attempts, permanent,
      halted: giveUp,
      retryAt: giveUp ? null : nowFn() + (conflict ? 0 : delays[attempts - 1]),
      ...(conflict ? { storagePath: `${cur.classId}/${uuid()}.${cur.ext}` } : {}),
    });
    if (next && conflict) persist(next);
    pump();
  }

  function run(id: string, step: ClipStep) {
    const g = gen;
    patch(id, { busy: step, progress: step === "prepare" ? 0 : null });
    const job = step === "prepare" ? doPrepare(id, g) : step === "upload" ? doUpload(id, g) : doSend(id, g);
    job.catch((e) => failed(id, step, e, g));
  }

  function nextStep(i: ClipItem): ClipStep | null {
    if (!i.prepared) return "prepare";
    if (!i.uploaded) return "upload";
    if (i.sendRequested && i.details.consent) return "send";
    return null;
  }

  function pump() {
    if (!active) return;
    const now = nowFn();
    const running: Record<ClipStep, number> = { prepare: 0, upload: 0, send: 0 };
    for (const i of items) if (i.busy) running[i.busy]++;
    for (const i of items) {
      if (i.busy || i.halted || (i.retryAt != null && i.retryAt > now)) continue;
      const step = nextStep(i);
      if (!step || running[step] >= SLOTS[step]) continue;
      if (step === "prepare" && heavyHeld && i.source !== "camera") continue; // a clip from the in-app camera is already small: it is never held
      running[step]++;
      run(i.id, step);
    }
    // wake up for the earliest automatic retry
    if (timer != null) { clearTimer(timer); timer = null; }
    let at = Infinity;
    const after = nowFn();
    for (const i of items) if (!i.busy && !i.halted && i.retryAt != null && i.retryAt > after) at = Math.min(at, i.retryAt);
    if (at !== Infinity) timer = setTimer(() => { timer = null; pump(); }, at - after);
  }

  function stopInternal() {
    gen++;
    active = false;
    if (userId) deps.unlock?.(userId); // another tab of theirs may go on with the clips
    userId = null;
    items = [];
    blobs.clear();
    cancelled.clear();
    if (timer != null) { clearTimer(timer); timer = null; }
    emit();
  }

  // ---- what the screens call -------------------------------------------------------------------------

  /** Begin for a signed-in person: saved clips of theirs are picked up again (by the one tab that holds the queue). */
  async function start(uid: string): Promise<void> {
    if (active && userId === uid) return;
    stopInternal();
    userId = uid;
    active = true;
    const g = ++gen;
    const holder = deps.tryLock ? await deps.tryLock(uid).catch(() => true) : true;
    if (g !== gen) { if (userId !== uid) deps.unlock?.(uid); return; }
    if (holder) {
      let rows: ClipRecord[] = [];
      try { rows = await deps.store.list(uid); } catch (e) { console.warn("highlight upload: could not read the saved clips", e); }
      if (g !== gen) return;
      const known = new Set(items.map((i) => i.id));
      const loaded = rows.filter((r) => !known.has(r.id)).map(fresh);
      if (loaded.length) setItems([...items, ...loaded].sort((a, b) => a.addedAt - b.addedAt));
    }
    pump();
  }

  /**
   * While a take is being filmed in the app (the countdown and the recording), shrinks of clips chosen from the device
   * wait (they would make the take stutter and heat the phone). Clips from the in-app camera, uploads and sends carry on.
   * A shrink already running is not stopped.
   */
  function holdHeavyPrepare(on: boolean) {
    heavyHeld = on;
    if (!on) pump();
  }

  /** Sign-out: nothing of this person stays in memory (what is saved on the device stays for their next sign-in). */
  function stop() { stopInternal(); }

  /** Add a clip. Returns at once; its work happens in the background. */
  async function add(input: AddInput): Promise<string> {
    if (!active || !userId) throw new Error("Please sign in again. Hãy đăng nhập lại.");
    const id = uuid();
    const rec: ClipRecord = {
      id, userId, classId: input.classId, sessionId: input.sessionId ?? null, name: input.name, ext: input.ext, mime: mimeOf(input.ext),
      originalBytes: input.file.size, bytes: input.file.size, durationSeconds: input.durationSeconds ?? null,
      prepared: false, uploaded: false, storagePath: null, sendRequested: false,
      details: clampDetails({ title: "", captionVi: "", captionEn: "", studentIds: [], consent: false, ...input.details }),
      note: null, source: input.source ?? "library", addedAt: nowFn(),
    };
    blobs.set(id, input.file);
    setItems([...items, fresh(rec)]);
    const saved = persist(rec, input.file.size <= KEEP_ORIGINAL_BELOW ? input.file : undefined);
    pump();
    await saved;
    return id;
  }

  /** The teacher's words and choices for a clip (any of them). Ignored for a clip being sent. */
  function update(id: string, p: Partial<ClipDetails>) {
    const cur = get(id);
    if (!cur || cur.busy === "send") return;
    const next = patch(id, { details: clampDetails({ ...cur.details, ...p }) });
    if (next) persist(next);
    pump(); // ticking the consent box may free a send that was asked for
  }

  /** Name a child in a clip, or take them out again. Worked out from the clip as it is NOW, so two quick taps both count. */
  function toggleStudent(id: string, studentId: string) {
    const cur = get(id);
    if (!cur) return;
    const ids = cur.details.studentIds;
    update(id, { studentIds: ids.includes(studentId) ? ids.filter((x) => x !== studentId) : [...ids, studentId] });
  }

  /** "Send for approval": false (and nothing happens) until the consent box is ticked. */
  function send(id: string): boolean {
    const cur = get(id);
    if (!cur || !cur.details.consent) return false;
    const again = cur.errorStep === "send";
    const next = patch(id, { sendRequested: true, ...(again ? { error: null, errorStep: null, halted: false, permanent: false, attempts: 0, retryAt: null } : {}) });
    if (next) persist(next);
    pump();
    return true;
  }

  /** Take a send back, while the clip is still on its way. */
  function unsend(id: string) {
    const cur = get(id);
    if (!cur || cur.busy === "send" || !cur.sendRequested) return;
    const next = patch(id, { sendRequested: false });
    if (next) persist(next);
  }

  const reset: Partial<ClipItem> = { error: null, errorStep: null, halted: false, permanent: false, attempts: 0, retryAt: null };

  /** "Try again" on one clip. */
  function retry(id: string) {
    const cur = get(id);
    if (!cur || cur.busy) return;
    patch(id, reset);
    pump();
  }

  /** The connection is back: every clip waiting for a retry, or that gave up for a connection problem, goes again now. */
  function retryAll() {
    let any = false;
    const next = items.map((i) => {
      if (i.busy || i.permanent || (i.retryAt == null && !i.halted)) return i;
      any = true;
      return { ...i, ...reset };
    });
    if (any) setItems(next);
    pump();
  }

  /** Take a clip out. A clip already uploaded has its file deleted too. */
  async function remove(id: string): Promise<void> {
    const cur = get(id);
    if (!cur || cur.busy === "send") return;
    if (cur.busy === "upload") cancelled.add(id);
    setItems(items.filter((i) => i.id !== id));
    blobs.delete(id);
    await forget(id);
    if (cur.uploaded) await discard(cur);
    pump();
  }

  return {
    start,
    stop,
    add,
    update,
    toggleStudent,
    send,
    unsend,
    retry,
    retryAll,
    remove,
    holdHeavyPrepare,
    snapshot: (): readonly ClipItem[] => items,
    subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    onSent(fn: (e: SentEvent) => void) { sentListeners.add(fn); return () => { sentListeners.delete(fn); }; },
  };
}

export type HighlightQueue = ReturnType<typeof makeHighlightQueue>;

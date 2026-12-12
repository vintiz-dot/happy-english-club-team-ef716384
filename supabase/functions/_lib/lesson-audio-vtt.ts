/**
 * The small pure parts of transcribe-lesson-audio: the time written on each line of the transcript, and the order
 * in which a recording's segments go to the speaker labeller. Kept apart from the function so they run under node
 * (scripts/pgtest/phone-recording-upload.test.mjs). Pure: imports nothing.
 */

/**
 * Seconds from the start of the recording as a WebVTT time, HH:MM:SS.mmm.
 *
 * 12 Dec 2026: the whole time is rounded to milliseconds once and every part comes from that number. Before, the
 * seconds were cut down and the fraction was rounded on its own, so 754.9997 s was written 00:12:34.1000: four
 * digits after the dot and a second short, a time no VTT reader takes.
 */
export function formatVttTimestamp(totalSeconds: number): string {
  const total = Number.isFinite(totalSeconds) && totalSeconds > 0 ? Math.round(totalSeconds * 1000) : 0;
  const h = Math.floor(total / 3_600_000);
  const m = Math.floor((total % 3_600_000) / 60_000);
  const s = Math.floor((total % 60_000) / 1000);
  const ms = total % 1000;
  const pad = (n: number, len = 2) => String(n).padStart(len, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}.${pad(ms, 3)}`;
}

export interface LabelWaves {
  /** Segments in one labelling call. */
  batchSize: number;
  /** The most calls in all, or null for as many as the segments need. */
  maxBatches: number | null;
  /** Calls made at the same time. */
  concurrency: number;
  /** How many of the lines just before a batch are shown to its call. */
  contextTail: number;
  /** All the time the labelling may take, in ms, or null for no clock. */
  budgetMs: number | null;
  /** A new wave starts only while this much of the budget is left. */
  waveMs: number;
}

export interface LabelledWaves<S> {
  labelById: Map<number, string>;
  /** Segments the cap or the clock left out: no call was made for them, or their call was cut off. */
  skipped: number;
  /** The first of them, or null when every segment's call was made and left to finish. */
  firstSkipped: S | null;
}

/**
 * Sends the segments to the labeller in waves of `concurrency` calls and gathers the speakers by segment id.
 *
 * 12 Dec 2026: this was a fixed 20 calls (2,400 segments), right for a Whisper upload (25 MB cannot hold more) but
 * not for the lesson monitor's own transcript of a long recording, which can hold up to 20,000: everything after
 * the 2,400th line was left "Unknown" and nothing said so. Now the caller chooses. With `maxBatches: null` every
 * batch is planned and the clock decides: no wave starts once less than `waveMs` of `budgetMs` is left, and each
 * call is told how long it has (`leftMs`), so the transcript is still saved inside the function's time. `label`
 * answers null for a call the clock cut off. The lines no call was made for and the lines of a cut-off call are
 * counted and handed back, for the caller to say in the transcript. (A call that failed for another reason
 * answers an empty list, as before: its lines say Unknown and the log says why.)
 */
export async function labelInWaves<S extends { id: number; text: string }>(
  segments: S[],
  o: LabelWaves,
  label: (batch: S[], context: string, leftMs: number | null) => Promise<Map<number, string> | null>,
  now: () => number = Date.now,
): Promise<LabelledWaves<S>> {
  const all: S[][] = [];
  for (let i = 0; i < segments.length; i += o.batchSize) all.push(segments.slice(i, i + o.batchSize));
  const batches = o.maxBatches === null ? all : all.slice(0, o.maxBatches);

  // The lines just before a batch are known from the start, so the calls do not wait on each other.
  const jobs = batches.map((batch, i) => ({
    batch,
    context: i === 0 ? "" : batches[i - 1].slice(-o.contextTail).map((s) => s.text).join("\n"),
  }));

  const labelById = new Map<number, string>();
  const started = now();
  let sent = 0; // segments a call was made for
  let cutOff = 0; // of those, segments whose call the clock cut off
  let firstSkipped: S | null = null;
  for (let i = 0; i < jobs.length; i += o.concurrency) {
    const left = o.budgetMs === null ? null : o.budgetMs - (now() - started);
    // The first wave always runs: a recording is never left wholly unlabelled by the clock.
    if (left !== null && i > 0 && left < o.waveMs) break;
    const wave = jobs.slice(i, i + o.concurrency);
    const results = await Promise.all(wave.map((j) => label(j.batch, j.context, left)));
    for (let k = 0; k < wave.length; k++) {
      const { batch } = wave[k];
      const labels = results[k];
      sent += batch.length;
      if (labels === null) {
        cutOff += batch.length;
        firstSkipped ??= batch[0] ?? null;
        continue;
      }
      for (const [id, speaker] of labels) labelById.set(id, speaker);
    }
  }
  if (sent < segments.length) firstSkipped ??= segments[sent];
  return { labelById, skipped: segments.length - sent + cutOff, firstSkipped };
}

/**
 * One line for the top of the transcript when part of it was not labelled, or "" when all of it was. A WebVTT
 * NOTE: every reader of these transcripts skips a line that starts with NOTE (analyze-transcript,
 * _lib/lesson-report-draft.ts, src/lib/sessionClassReport.ts), and a person reading the text sees it.
 */
export function unlabelledNote(skipped: number, total: number, firstSkippedStart: number | null): string {
  if (skipped <= 0) return "";
  const first = firstSkippedStart === null ? "" : `, the first at ${formatVttTimestamp(firstSkippedStart).slice(0, 8)}`;
  return `NOTE The speakers were not worked out for ${skipped} of ${total} lines${first}: this recording is too long to do in one go. Those lines say Unknown.`;
}

/** What `p` answers, or null when `ms` pass first (null = no clock). A late refusal of `p` is nobody's business then. */
export async function withinMs<T>(p: Promise<T>, ms: number | null): Promise<T | null> {
  if (ms === null) return await p;
  let timer: ReturnType<typeof setTimeout> | undefined;
  p.catch(() => {});
  try {
    return await Promise.race([p, new Promise<null>((r) => { timer = setTimeout(() => r(null), Math.max(1000, ms)); })]);
  } finally {
    clearTimeout(timer);
  }
}

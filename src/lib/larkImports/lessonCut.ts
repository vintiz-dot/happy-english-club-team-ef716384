// Lark audio is cut 15 minutes after the lesson ends (owner, 8 Dec 2026: "CUT 15 mins after lesson ends").
//
// Why: a teacher who forgets to stop a transmitter leaves it recording after class. All of that was sent up whole
// (about 11 MB a minute of 32-bit 48 kHz audio over the school line), and a transmitter more than 90 minutes over
// the lesson was refused outright ("these files are not this lesson"), so the lesson lost that mic entirely.
// The report and the voice work already listen only to the scheduled lesson (nightly.py cuts the room track to
// scheduled_start..scheduled_end and every mic is lined up onto it), so audio after the cut was never used.
//
// Now, before anything is laid out or sent, each file is placed in real time by its last-written time and length
// (the same times drives.ts recordedInLesson uses to tell Venus's files from Mars's): a file that began after the
// cut is left out, and a file running past it keeps only its audio up to the cut. Only the bytes up to the cut are
// uploaded (keepBytes); the file on the transmitter keeps its own name, size and time (bytes, lastModified), so
// "already sent elsewhere" and clearing the transmitter after a checked track work as before.
//
// Nothing is cut when the times cannot be trusted: a file with no time, or a transmitter none of whose files
// overlaps the lesson (its clock is wrong), is sent as it is.
//
// Pure: no browser, no network (scripts/pgtest/lark-lesson-cut.test.mjs).

/** How long after the scheduled end the Lark audio is kept. */
export const AFTER_LESSON_MS = 15 * 60_000;

/** The cut (ms since 1970): scheduled end + 15 minutes, or null without a usable end. */
export function lessonCutAt(scheduledEnd: string | null | undefined): number | null {
  const t = scheduledEnd ? Date.parse(scheduledEnd) : NaN;
  return Number.isFinite(t) ? t + AFTER_LESSON_MS : null;
}

interface CutInfo { frames: number; sampleRate: number; dataOffset: number; blockAlign: number; dataBytes: number; durationMs: number }
interface CuttableFile { lastModified?: number; bytes: number; info: CutInfo; keepBytes?: number; startMs?: number }

/** When the file was recorded, from its last-written time and its length (or the start kept when it was cut). */
function span(f: CuttableFile): { start: number; end: number } | null {
  if (!(f.info.sampleRate > 0) || !(f.info.frames >= 0)) return null;
  const len = (f.info.frames / f.info.sampleRate) * 1000;
  if (f.startMs != null && Number.isFinite(f.startMs)) return { start: f.startMs, end: f.startMs + len };
  if (!f.lastModified) return null;
  return { start: f.lastModified - len, end: f.lastModified };
}

export interface LessonCut<T> {
  files: T[];
  /** Files that began after the cut, left out. */
  droppedFiles: number;
  /** Files shortened at the cut. */
  cutFiles: number;
  /** Minutes of audio not sent. */
  droppedMinutes: number;
}

/**
 * One transmitter's files with everything after `cutAt` taken off. `lessonStart` (ms) is used to check the clock:
 * at least one file must overlap lessonStart..cutAt, or nothing is cut.
 */
export function cutAfterLesson<T extends CuttableFile>(files: T[], cutAt: number | null, lessonStart: number | null = null): LessonCut<T> {
  const none: LessonCut<T> = { files, droppedFiles: 0, cutFiles: 0, droppedMinutes: 0 };
  if (cutAt == null || !Number.isFinite(cutAt) || !files.length) return none;
  const spans = files.map(span);
  if (spans.some((s) => !s)) return none;
  const from = lessonStart != null && Number.isFinite(lessonStart) && lessonStart < cutAt ? lessonStart : cutAt - 6 * 3600_000;
  if (!spans.some((s) => s!.start < cutAt && s!.end > from)) return none;   // the transmitter's clock is not the lesson's

  const out: T[] = [];
  let droppedFiles = 0, cutFiles = 0, droppedMs = 0;
  files.forEach((f, i) => {
    const s = spans[i]!;
    if (s.end <= cutAt) { out.push(f); return; }
    const sr = f.info.sampleRate;
    const frames = Math.max(0, Math.min(f.info.frames, Math.floor(((cutAt - s.start) * sr) / 1000)));
    if (frames < sr) {                                   // began after the cut (or less than a second before it)
      droppedFiles++;
      droppedMs += s.end - s.start;
      return;
    }
    cutFiles++;
    droppedMs += ((f.info.frames - frames) * 1000) / sr;
    const dataBytes = frames * f.info.blockAlign;
    out.push({
      ...f,
      info: { ...f.info, frames, dataBytes, durationMs: Math.round((frames * 1000) / sr) },
      keepBytes: f.info.dataOffset + dataBytes,
      startMs: s.start,
    });
  });
  if (!out.length) return none;                          // never cut a transmitter down to nothing
  return { files: out, droppedFiles, cutFiles, droppedMinutes: Math.round(droppedMs / 60000) };
}

/** A line for the teacher, or null when nothing was cut. */
export function cutNote(c: { droppedFiles: number; cutFiles: number; droppedMinutes: number }): string | null {
  if (!c.droppedFiles && !c.cutFiles) return null;
  return `${c.droppedMinutes} min recorded more than 15 min after the lesson ended is not sent (the transmitter was left on)`;
}

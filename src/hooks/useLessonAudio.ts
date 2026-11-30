import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { downloadChunk, useRoomChunks } from "@/hooks/useLessonMonitor";
import { chunkIndexAt, lessonTimeOf, type RoomChunk } from "@/lib/lessonWorkspace";

/**
 * Plays one lesson's room audio while it still exists (Project Aurelia, LI-WORKSPACE).
 *
 * A COPY, extended, of `usePlayer` in src/pages/TeacherLessonReports.tsx (that file is not edited): the
 * room track is stored as consecutive chunks, so this plays the chunk that holds a moment, seeks inside it,
 * and moves on to the next chunk when one ends. Positions are LESSON seconds (the transcript's clock):
 * chunk time minus the report's `lesson.offset_s`.
 *
 * Audio deleted by retention is a state of its own ("deleted"), not an error: the transcript remains and
 * its times are plain text. Downloads go through `downloadChunk` (files.download as the signed-in person),
 * so the recorder's own listen policy decides; nothing is written.
 *
 * `simulate` is for the preview only: no audio, and a timer moves the playhead so the highlighted line can
 * be seen moving. The panels label that mode; the app never passes it.
 *
 * Aurelia C1 LI: the position follows the audio element's own `currentTime` while it plays (one animation
 * frame loop). A seek moves the position to the requested moment at once, as a media element's `currentTime`
 * does, before the chunk has loaded; if the moment cannot be played, the error says so. `cue(t)` places the
 * head without downloading anything (a `?t=` link): the first Play starts there. While the list of the
 * recording's parts is still loading, or when it could not be read, nothing can be sought, and the mode says
 * which ("loading" / "unreadable", with `retry`), never "no audio".
 */
export interface LessonAudioOptions {
  recordingId: string | null;
  /** The report's lesson.offset_s (seconds from the recording's start to the lesson's 0:00). */
  offsetS: number;
  /** The lesson's length in seconds when known (the report's lesson.duration_s). */
  durationS: number | null;
  /** The recording's audio has been deleted. */
  deleted: boolean;
  /** Preview only: a timer instead of audio. */
  simulate?: boolean;
}

/**
 * "loading": the list of the recording's parts is being read; "unreadable": that read failed (not "no audio").
 */
export type LessonAudioMode = "audio" | "simulated" | "deleted" | "none" | "loading" | "unreadable";
export type LessonAudioStatus = "idle" | "loading" | "playing" | "paused" | "error";

export interface LessonAudio {
  ref: RefObject<HTMLAudioElement>;
  mode: LessonAudioMode;
  /** The audio was deleted (true also in the preview's simulated mode when it says so). */
  deleted: boolean;
  status: LessonAudioStatus;
  /** Lesson seconds, or null before anything was played or sought. */
  position: number | null;
  duration: number | null;
  rate: number;
  error: string | null;
  /** A time can be played (audio present or simulated). */
  canSeek: boolean;
  play: () => void;
  pause: () => void;
  toggle: () => void;
  /**
   * Go to lesson second `t`; plays from there when `autoplay` (default: keep playing if it was). With `until`,
   * playback pauses at that lesson second (a voice group's span, as the lesson monitor plays it).
   */
  seek: (t: number, autoplay?: boolean, until?: number) => void;
  /** Place the head at lesson second `t` without loading or playing anything (a `?t=` link). */
  cue: (t: number) => void;
  setRate: (rate: number) => void;
  /** Read the list of the recording's parts again (mode "unreadable"). */
  retry: () => void;
  /** Why times cannot be played, in words, or null when they can. */
  blockedReason: string | null;
}

export const AUDIO_WORDS = {
  deleted: "The recording has been deleted; the transcript remains.",
  notKept: "The recording of this moment is not kept.",
  failed: "The recording of this moment could not be played. Its audio may already have been deleted.",
  noChunks: "No room audio was found for this recording.",
} as const;

/** Why a time is plain text instead of a button, per mode (Aurelia C1 LI). */
export const BLOCKED_WORDS: Record<LessonAudioMode, string | null> = {
  audio: null,
  simulated: null,
  deleted: "The recording has been deleted, so times cannot be played.",
  none: "No audio exists for this recording, so times cannot be played.",
  loading: "Loading the recording's parts; times can be played in a moment.",
  unreadable: "The recording's parts could not be read, so times cannot be played.",
};

const clamp = (t: number, max: number | null) => Math.max(0, max != null ? Math.min(t, max) : t);

function waitForMetadata(el: HTMLAudioElement): Promise<void> {
  if (el.readyState >= 1) return Promise.resolve();
  return new Promise((resolveIt, rejectIt) => {
    const done = () => { cleanup(); resolveIt(); };
    const fail = () => { cleanup(); rejectIt(new Error("load")); };
    const cleanup = () => { el.removeEventListener("loadedmetadata", done); el.removeEventListener("error", fail); };
    el.addEventListener("loadedmetadata", done);
    el.addEventListener("error", fail);
  });
}

export function useLessonAudio({ recordingId, offsetS, durationS, deleted, simulate = false }: LessonAudioOptions): LessonAudio {
  const ref = useRef<HTMLAudioElement>(null);
  const url = useRef<string | null>(null);
  const loaded = useRef<number>(-1);
  const token = useRef(0);
  const raf = useRef<number | null>(null);
  const simClock = useRef<{ at: number; pos: number } | null>(null);
  /** Lesson second to pause at (a voice group's span), or null. */
  const stopAt = useRef<number | null>(null);
  /** The head was placed by `cue` (or a seek that could not load): the next Play goes there, not to the element's old spot. */
  const needsSeek = useRef(false);
  const [status, setStatus] = useState<LessonAudioStatus>("idle");
  const [position, setPosition] = useState<number | null>(null);
  const [rate, setRateState] = useState(1);
  const [error, setError] = useState<string | null>(null);

  const chunksQ = useRoomChunks(recordingId && !deleted && !simulate ? recordingId : null);
  const chunks: RoomChunk[] = (chunksQ.data ?? []) as RoomChunk[];

  // The list of parts still loading, or its first read failed, is said as such: never "no audio" (Aurelia C1 LI).
  // A list already read stays in use when a later refetch fails (react-query keeps the data beside the error).
  const mode: LessonAudioMode = simulate
    ? "simulated"
    : deleted
      ? "deleted"
      : !recordingId
        ? "none"
        : chunksQ.data
          ? (chunks.length === 0 ? "none" : "audio")
          : chunksQ.isError
            ? "unreadable"
            : "loading";
  const lastEnd = chunks.length ? chunks[chunks.length - 1].t_end_ms / 1000 - offsetS : null;
  const duration = durationS ?? (lastEnd != null && lastEnd > 0 ? lastEnd : null);

  // Keep the latest values for event handlers without re-binding them.
  const live = useRef({ chunks, offsetS, duration, rate, mode });
  live.current = { chunks, offsetS, duration, rate, mode };

  const stopLoop = () => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    raf.current = null;
  };

  // While playing, the position is the element's own currentTime, read once a frame.
  const startAudioLoop = useCallback(() => {
    stopLoop();
    const tick = () => {
      const el = ref.current;
      const { chunks: cs, offsetS: off } = live.current;
      if (el && loaded.current >= 0) {
        const p = lessonTimeOf(cs, off, loaded.current, el.currentTime);
        setPosition((old) => (old === null || Math.abs(old - p) >= 0.05 ? p : old));
        if (stopAt.current !== null && p >= stopAt.current) {
          stopAt.current = null;
          el.pause();
          raf.current = null;
          setStatus("paused");
          return;
        }
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, []);

  const startSimLoop = useCallback(() => {
    stopLoop();
    const tick = (now: number) => {
      const c = simClock.current;
      if (!c) return;
      const { rate: r, duration: d } = live.current;
      const p = clamp(c.pos + ((now - c.at) / 1000) * r, d);
      setPosition(p);
      const end = stopAt.current !== null ? Math.min(stopAt.current, d ?? Infinity) : d;
      if (end != null && p >= end) {
        simClock.current = null;
        stopAt.current = null;
        setStatus("paused");
        raf.current = null;
        return;
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, []);

  /** Load chunk `index` and place the head `at` seconds into it. */
  const loadChunk = useCallback(async (index: number, at: number, autoplay: boolean) => {
    const el = ref.current;
    const { chunks: cs } = live.current;
    if (!el || !cs[index]) { setError(AUDIO_WORDS.notKept); setStatus("error"); return; }
    const mine = ++token.current;
    try {
      if (loaded.current !== index) {
        // The old part must not keep playing (and moving the head) while the new one downloads.
        el.pause();
        stopLoop();
        setStatus("loading");
        const blob = await downloadChunk(cs[index].storage_path);
        if (mine !== token.current) return; // a later seek won
        if (url.current) URL.revokeObjectURL(url.current);
        url.current = URL.createObjectURL(blob);
        el.src = url.current;
        loaded.current = index;
        await waitForMetadata(el);
        if (mine !== token.current) return;
      }
      el.defaultPlaybackRate = live.current.rate;
      el.playbackRate = live.current.rate;
      el.currentTime = Math.max(0, at);
      needsSeek.current = false;
      setPosition(lessonTimeOf(cs, live.current.offsetS, index, Math.max(0, at)));
      if (autoplay) {
        await el.play();
        if (mine !== token.current) return;
        setStatus("playing");
        startAudioLoop();
      } else {
        setStatus("paused");
      }
    } catch {
      if (mine !== token.current) return;
      loaded.current = -1;
      setError(AUDIO_WORDS.failed);
      setStatus("error");
      stopLoop();
    }
  }, [startAudioLoop]);

  const seek = useCallback((t: number, autoplay?: boolean, until?: number) => {
    setError(null);
    const { mode: m, duration: d, offsetS: off, chunks: cs } = live.current;
    const target = clamp(t, d);
    const play = autoplay ?? status === "playing";
    stopAt.current = until !== undefined && Number.isFinite(until) ? Math.max(target + 0.5, until) : null;
    if (m === "simulated") {
      setPosition(target);
      if (play) {
        simClock.current = { at: performance.now(), pos: target };
        setStatus("playing");
        startSimLoop();
      } else {
        simClock.current = null;
        stopLoop();
        setStatus("paused");
      }
      return;
    }
    if (m !== "audio") return;
    // The head goes to the requested moment at once, as a media element's currentTime does on a seek.
    setPosition(target);
    const hit = chunkIndexAt(cs, off, target);
    if (!hit) {
      needsSeek.current = true;
      ref.current?.pause();
      stopLoop();
      setError(AUDIO_WORDS.notKept);
      setStatus("error");
      return;
    }
    void loadChunk(hit.index, hit.at, play);
  }, [loadChunk, startSimLoop, status]);

  const cue = useCallback((t: number) => {
    const { mode: m, duration: d } = live.current;
    if (m !== "audio" && m !== "simulated") return;
    token.current++; // a load still under way does not move the head afterwards
    stopLoop();
    ref.current?.pause();
    simClock.current = null;
    stopAt.current = null;
    needsSeek.current = true;
    setError(null);
    setPosition(clamp(t, d));
    setStatus("paused");
  }, []);

  const play = useCallback(() => {
    const { mode: m } = live.current;
    setError(null);
    stopAt.current = null;
    if (m === "simulated") {
      const start = position ?? 0;
      const d = live.current.duration;
      seek(d != null && start >= d ? 0 : start, true);
      return;
    }
    if (m !== "audio") return;
    const el = ref.current;
    if (el && loaded.current >= 0 && el.src && !needsSeek.current) {
      el.play().then(() => { setStatus("playing"); startAudioLoop(); }).catch(() => { setError(AUDIO_WORDS.failed); setStatus("error"); });
    } else {
      seek(position ?? 0, true);
    }
  }, [position, seek, startAudioLoop]);

  const pause = useCallback(() => {
    stopAt.current = null;
    if (live.current.mode === "simulated") {
      simClock.current = null;
      stopLoop();
      setStatus("paused");
      return;
    }
    ref.current?.pause();
    stopLoop();
    setStatus((s) => (s === "playing" || s === "loading" ? "paused" : s));
  }, []);

  const toggle = useCallback(() => {
    if (status === "playing" || status === "loading") pause();
    else play();
  }, [pause, play, status]);

  const setRate = useCallback((r: number) => {
    const next = r > 0 && r <= 3 ? r : 1;
    setRateState(next);
    const el = ref.current;
    if (el) { el.defaultPlaybackRate = next; el.playbackRate = next; }
    const c = simClock.current;
    if (c) {
      // Re-anchor the timer so the head does not jump when the speed changes.
      const now = performance.now();
      simClock.current = { at: now, pos: c.pos + ((now - c.at) / 1000) * live.current.rate };
    }
  }, []);

  const refetchChunks = chunksQ.refetch;
  const retry = useCallback(() => { void refetchChunks(); }, [refetchChunks]);

  // At the end of a chunk, carry on with the next one.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onEnded = () => {
      const { chunks: cs } = live.current;
      const next = loaded.current + 1;
      if (next < cs.length) void loadChunk(next, 0, true);
      else { stopLoop(); setStatus("paused"); }
    };
    el.addEventListener("ended", onEnded);
    return () => el.removeEventListener("ended", onEnded);
  }, [loadChunk]);

  // Leaving the page: stop, release the downloaded chunk.
  useEffect(() => () => {
    token.current++;
    stopLoop();
    if (url.current) URL.revokeObjectURL(url.current);
  }, []);

  // A new recording (or the audio going away) resets the player.
  useEffect(() => {
    token.current++;
    stopLoop();
    simClock.current = null;
    stopAt.current = null;
    needsSeek.current = false;
    loaded.current = -1;
    setStatus("idle");
    setError(null);
    setPosition(null);
  }, [recordingId, deleted, simulate]);

  return {
    ref,
    mode,
    deleted,
    status,
    position,
    duration,
    rate,
    error,
    canSeek: mode === "audio" || mode === "simulated",
    play,
    pause,
    toggle,
    seek,
    cue,
    setRate,
    retry,
    blockedReason: BLOCKED_WORDS[mode],
  };
}

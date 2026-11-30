import { useCallback, useEffect, useRef, useState } from "react";
import { downloadChunk, useRoomChunks } from "@/hooks/useLessonMonitor";
import {
  MEDIA_EVENTS, chunkIndexAt, lessonTimeOf, mediaEventReaction, playFrom, playRejection, type MediaEventName, type RoomChunk,
} from "@/lib/lessonWorkspace";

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
 *
 * Aurelia C2 (R5 Major 1): the `<audio>` element is mounted by RecordingPanel only once the workspace's data has
 * arrived, after this hook's first render. So `ref` is a callback ref that keeps the element in state, and the
 * element's events (`ended`, `pause`, `playing`, `waiting`, `stalled`, `error`) are bound in an effect keyed on that
 * element: whenever it appears or changes, its listeners are there. The status follows the element's real state
 * (`mediaEventReaction`, lessonWorkspace.ts): a part that ends carries on into the next, a pause from a headset or
 * the operating system shows Play, buffering shows as loading. Play resumes where the element stopped (`playFrom`).
 *
 * Aurelia C3 (R6 Minor 5): a Play the browser refuses (NotAllowedError: the first Play downloads before it plays, so a
 * strict mobile browser may not count the tap) is said as "Press Play again", the part stays loaded and the next Play
 * starts it; only a download, decode or playback failure is said as audio that may have been deleted. An AbortError
 * (the player's own pause or a new part) says nothing. `play` no longer changes on every frame (it reads the head
 * from a ref), so what holds it does not re-render with the playhead.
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
  /** A callback ref for the one `<audio>` element (RecordingPanel): its events are bound whenever it mounts. */
  ref: (el: HTMLAudioElement | null) => void;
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
  held: "The browser held the sound back. Press Play again.",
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
  /** The mounted `<audio>`, for the handlers; `el` (state) re-binds the element's listeners when it changes. */
  const elRef = useRef<HTMLAudioElement | null>(null);
  const [el, setEl] = useState<HTMLAudioElement | null>(null);
  const ref = useCallback((node: HTMLAudioElement | null) => {
    elRef.current = node;
    setEl(node);
  }, []);
  const url = useRef<string | null>(null);
  const loaded = useRef<number>(-1);
  const token = useRef(0);
  /** The token of a part download under way (the player paused the element for it), or 0. */
  const inFlight = useRef(0);
  const raf = useRef<number | null>(null);
  const simClock = useRef<{ at: number; pos: number } | null>(null);
  /** Lesson second to pause at (a voice group's span), or null. */
  const stopAt = useRef<number | null>(null);
  /** The span's end kept while the browser held a start back (C3): the Play that follows still stops there. */
  const heldStop = useRef<number | null>(null);
  /** The head was placed by `cue` (or a seek that could not load): the next Play goes there, not to the element's old spot. */
  const needsSeek = useRef(false);
  const [status, setStatusState] = useState<LessonAudioStatus>("idle");
  // The status as last set, read by the element's event handlers (state lags a render behind).
  const statusRef = useRef<LessonAudioStatus>("idle");
  const setStatus = useCallback((next: LessonAudioStatus | ((s: LessonAudioStatus) => LessonAudioStatus)) => {
    const v = typeof next === "function" ? next(statusRef.current) : next;
    statusRef.current = v;
    setStatusState(v);
  }, []);
  const [position, setPosition] = useState<number | null>(null);
  // The head as last drawn, for `play` (C3): reading it here keeps `play` the same function from frame to frame.
  const positionRef = useRef<number | null>(null);
  positionRef.current = position;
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
      const a = elRef.current;
      const { chunks: cs, offsetS: off } = live.current;
      if (a && loaded.current >= 0) {
        const p = lessonTimeOf(cs, off, loaded.current, a.currentTime);
        setPosition((old) => (old === null || Math.abs(old - p) >= 0.05 ? p : old));
        if (stopAt.current !== null && p >= stopAt.current) {
          stopAt.current = null;
          raf.current = null;
          setStatus("paused"); // before the element's own `pause` event, which then changes nothing
          a.pause();
          return;
        }
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, [setStatus]);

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
  }, [setStatus]);

  /** Load chunk `index` and place the head `at` seconds into it. */
  const loadChunk = useCallback(async (index: number, at: number, autoplay: boolean) => {
    const a = elRef.current;
    const { chunks: cs } = live.current;
    if (!a || !cs[index]) { setError(AUDIO_WORDS.notKept); setStatus("error"); return; }
    const mine = ++token.current;
    try {
      if (loaded.current !== index || !a.src) {
        // The old part must not keep playing (and moving the head) while the new one downloads. The status is
        // set first, and the download is marked as under way, so the element's own `pause` changes nothing.
        inFlight.current = mine;
        stopLoop();
        setStatus("loading");
        a.pause();
        const blob = await downloadChunk(cs[index].storage_path);
        if (mine !== token.current) return; // a later seek won
        if (url.current) URL.revokeObjectURL(url.current);
        url.current = URL.createObjectURL(blob);
        a.src = url.current;
        loaded.current = index;
        await waitForMetadata(a);
        if (mine !== token.current) return;
      }
      a.defaultPlaybackRate = live.current.rate;
      a.playbackRate = live.current.rate;
      a.currentTime = Math.max(0, at);
      needsSeek.current = false;
      setPosition(lessonTimeOf(cs, live.current.offsetS, index, Math.max(0, at)));
      if (autoplay) {
        inFlight.current = mine;
        try {
          await a.play();
        } catch (refused) {
          // The part arrived and the head is placed; only the start was refused (C3, R6 Minor 5).
          const why = playRejection(refused);
          if (why === "failed") throw refused;
          if (mine !== token.current) return;
          inFlight.current = 0;
          // Held by the browser: said, and the next Play starts the loaded part (playFrom resumes it), still
          // stopping at a voice's span end.
          if (why === "held") { setError(AUDIO_WORDS.held); heldStop.current = stopAt.current; }
          setStatus("paused");
          return;
        }
        if (mine !== token.current) return;
        inFlight.current = 0;
        setStatus("playing");
        startAudioLoop();
      } else {
        inFlight.current = 0;
        setStatus("paused");
      }
    } catch {
      if (mine !== token.current) return;
      inFlight.current = 0;
      loaded.current = -1;
      setError(AUDIO_WORDS.failed);
      setStatus("error");
      stopLoop();
    }
  }, [setStatus, startAudioLoop]);

  const seek = useCallback((t: number, autoplay?: boolean, until?: number) => {
    setError(null);
    heldStop.current = null;
    const { mode: m, duration: d, offsetS: off, chunks: cs } = live.current;
    const target = clamp(t, d);
    const play = autoplay ?? statusRef.current === "playing";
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
      token.current++; // a part still downloading does not start playing afterwards
      stopLoop();
      setError(AUDIO_WORDS.notKept);
      setStatus("error");
      elRef.current?.pause();
      return;
    }
    void loadChunk(hit.index, hit.at, play);
  }, [loadChunk, setStatus, startSimLoop]);

  const cue = useCallback((t: number) => {
    const { mode: m, duration: d } = live.current;
    if (m !== "audio" && m !== "simulated") return;
    token.current++; // a load still under way does not move the head afterwards
    stopLoop();
    simClock.current = null;
    stopAt.current = null;
    heldStop.current = null;
    needsSeek.current = true;
    setError(null);
    setPosition(clamp(t, d));
    setStatus("paused");
    elRef.current?.pause();
  }, [setStatus]);

  const play = useCallback(() => {
    const { mode: m } = live.current;
    const head = positionRef.current;
    setError(null);
    // A Play after the browser held a span's start back still stops at the span's end; any other Play plays on.
    stopAt.current = heldStop.current;
    heldStop.current = null;
    if (m === "simulated") {
      const start = head ?? 0;
      const d = live.current.duration;
      seek(d != null && start >= d ? 0 : start, true);
      return;
    }
    if (m !== "audio") return;
    const a = elRef.current;
    const from = playFrom({
      loaded: loaded.current, hasSrc: !!a?.src, needsSeek: needsSeek.current, ended: !!a?.ended,
      hasNext: loaded.current >= 0 && loaded.current + 1 < live.current.chunks.length,
      position: head, duration: live.current.duration,
    });
    if (a && from.resume) {
      // Where the element stopped (a pause, a headset, the end of a voice's span): its own currentTime.
      const mine = token.current;
      a.play().then(() => {
        if (mine !== token.current) return;
        setStatus("playing");
        startAudioLoop();
      }).catch((refused: unknown) => {
        if (mine !== token.current) return;
        const why = playRejection(refused);
        // Interrupted by the player's own pause: that pause has already said where it stands.
        if (why === "aborted") return;
        // Held by the browser (C3): said as such; the element still holds its part, so the next Play resumes it.
        if (why === "held") { setError(AUDIO_WORDS.held); heldStop.current = stopAt.current; setStatus("paused"); return; }
        setError(AUDIO_WORDS.failed);
        setStatus("error");
      });
    } else {
      seek("at" in from ? from.at : head ?? 0, true);
    }
  }, [seek, setStatus, startAudioLoop]);

  const pause = useCallback(() => {
    stopAt.current = null;
    heldStop.current = null;
    if (live.current.mode === "simulated") {
      simClock.current = null;
      stopLoop();
      setStatus("paused");
      return;
    }
    // A part still downloading must not start playing once it arrives; the next Play loads the head's moment.
    if (statusRef.current === "loading") { token.current++; needsSeek.current = true; }
    stopLoop();
    setStatus((s) => (s === "playing" || s === "loading" ? "paused" : s));
    elRef.current?.pause();
  }, [setStatus]);

  const toggle = useCallback(() => {
    if (status === "playing" || status === "loading") pause();
    else play();
  }, [pause, play, status]);

  const setRate = useCallback((r: number) => {
    const next = r > 0 && r <= 3 ? r : 1;
    setRateState(next);
    const a = elRef.current;
    if (a) { a.defaultPlaybackRate = next; a.playbackRate = next; }
    const c = simClock.current;
    if (c) {
      // Re-anchor the timer so the head does not jump when the speed changes.
      const now = performance.now();
      simClock.current = { at: now, pos: c.pos + ((now - c.at) / 1000) * live.current.rate };
    }
  }, []);

  const refetchChunks = chunksQ.refetch;
  const retry = useCallback(() => { void refetchChunks(); }, [refetchChunks]);

  // The element's own events, bound to the element itself whenever it mounts or changes (R5 Major 1: an effect
  // that ran once, before the element existed, never bound them, so playback stopped at the end of the first part
  // while the button still said Pause). At the end of a part, carry on with the next one.
  useEffect(() => {
    if (!el) return;
    // A new element holds none of the parts: the next Play or seek loads the head's moment into it.
    if (!el.src) loaded.current = -1;
    const handlers = MEDIA_EVENTS.map((name: MediaEventName) => {
      const handler = () => {
        const { chunks: cs } = live.current;
        const r = mediaEventReaction(name, statusRef.current, {
          paused: el.paused,
          ended: el.ended,
          readyState: el.readyState,
          hasNext: loaded.current >= 0 && loaded.current + 1 < cs.length,
          switching: inFlight.current !== 0 && inFlight.current === token.current,
        });
        if (r.loop === "stop") stopLoop();
        if (r.next) { void loadChunk(loaded.current + 1, 0, true); return; }
        // A part that broke mid-play is not resumed: the next Play loads the head's moment again.
        if (r.failed) { setError(AUDIO_WORDS.failed); loaded.current = -1; }
        if (r.status) setStatus(r.status);
        if (r.loop === "start") startAudioLoop();
      };
      el.addEventListener(name, handler);
      return [name, handler] as const;
    });
    return () => { for (const [name, handler] of handlers) el.removeEventListener(name, handler); };
  }, [el, loadChunk, setStatus, startAudioLoop]);

  // Leaving the page: stop, release the downloaded chunk.
  useEffect(() => () => {
    token.current++;
    stopLoop();
    if (url.current) URL.revokeObjectURL(url.current);
  }, []);

  // A new recording (or the audio going away) resets the player; the old recording stops sounding too.
  useEffect(() => {
    token.current++;
    inFlight.current = 0;
    stopLoop();
    simClock.current = null;
    stopAt.current = null;
    heldStop.current = null;
    needsSeek.current = false;
    loaded.current = -1;
    setStatus("idle");
    setError(null);
    setPosition(null);
    elRef.current?.pause();
  }, [recordingId, deleted, simulate, setStatus]);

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

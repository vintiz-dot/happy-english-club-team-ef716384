import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { downloadChunk } from "@/hooks/useLessonMonitor";
import { clipPlan, type ClipPlan, type TrackChunk } from "@/lib/voiceGold";

/**
 * Plays a few seconds of ONE stored track of a recording: the room, or a child's Lark mic (the voice test set's
 * labelling page; owner, 11 Dec 2026). Times are seconds on that track's own clock (its parts' t_start_ms).
 *
 * The parts are read and downloaded as the signed-in person (class_recording_chunks and files.download), so the
 * recorder's own listen rule decides; nothing is written and nothing is kept past the page (object URLs are revoked).
 * One `Audio` object is reused across turns, with an LRU chunk-blob cache and deduplicated `prefetch()` so consecutive
 * turns sharing a 4-minute chunk play without re-downloading. Supports optional looping with a short pause between
 * repeats (`loop`, `loopGapMs`).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export type ClipStatus = "idle" | "loading" | "playing" | "error";
export interface ClipRequest {
  recordingId: string;
  track: string;
  fromS: number;
  toS: number;
  aroundS?: number;
  key: string;
  /** Replay the slice on repeat until `stop()` or another `play()`. */
  loop?: boolean;
  /** Pause in milliseconds between repeats (default 350, minimum 150). */
  loopGapMs?: number;
}

export const CLIP_WORDS = {
  notKept: "The audio of this moment is not kept.",
  failed: "This could not be played. The lesson's audio may already have been deleted.",
  held: "Press Play once to start listening; after that, the next clip plays on repeat automatically.",
} as const;

const MAX_BLOBS = 16;
const DEFAULT_LOOP_GAP_MS = 350;

export function useTrackClip() {
  const [status, setStatus] = useState<ClipStatus>("idle");
  const [playing, setPlaying] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const chunks = useRef(new Map<string, TrackChunk[]>());
  const inflightChunks = useRef(new Map<string, Promise<TrackChunk[]>>());
  const blobs = useRef(new Map<string, string>());
  const inflightBlobs = useRef(new Map<string, Promise<string>>());
  const activePath = useRef<string | null>(null);
  const disposed = useRef(false);
  const run = useRef(0);
  const raf = useRef(0);
  const timer = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    cancelAnimationFrame(raf.current);
    raf.current = 0;
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    run.current += 1;
    clearTimers();
    audio.current?.pause();
    setPlaying(null);
    setStatus((s) => (s === "error" ? s : "idle"));
  }, [clearTimers]);

  useEffect(() => {
    disposed.current = false;
    const urls = blobs.current;
    return () => {
      disposed.current = true;
      run.current += 1;
      clearTimers();
      audio.current?.pause();
      audio.current = null;
      activePath.current = null;
      for (const u of urls.values()) URL.revokeObjectURL(u);
      urls.clear();
    };
  }, [clearTimers]);

  const getChunks = useCallback(async (recordingId: string, track: string): Promise<TrackChunk[]> => {
    const listKey = `${recordingId}:${track}`;
    const cached = chunks.current.get(listKey);
    if (cached) return cached;
    const pending = inflightChunks.current.get(listKey);
    if (pending) return pending;
    const reqP = (async () => {
      const { data, error: e } = await db.from("class_recording_chunks").select("storage_path, t_start_ms, t_end_ms")
        .eq("recording_id", recordingId).eq("track", track).order("seq");
      if (e) throw new Error(e.message);
      const list = ((data ?? []) as TrackChunk[]).map((c) => ({
        storage_path: c.storage_path,
        t_start_ms: Number(c.t_start_ms),
        t_end_ms: Number(c.t_end_ms),
      }));
      chunks.current.set(listKey, list);
      return list;
    })();
    inflightChunks.current.set(listKey, reqP);
    try { return await reqP; } finally { inflightChunks.current.delete(listKey); }
  }, []);

  const getBlobUrl = useCallback(async (path: string): Promise<string> => {
    const cached = blobs.current.get(path);
    if (cached) {
      // Refresh LRU position.
      blobs.current.delete(path);
      blobs.current.set(path, cached);
      return cached;
    }
    const pending = inflightBlobs.current.get(path);
    if (pending) return pending;
    const reqP = (async () => {
      const blob = await downloadChunk(path);
      const url = URL.createObjectURL(blob);
      if (disposed.current) {
        URL.revokeObjectURL(url);
        throw new Error("disposed");
      }
      blobs.current.set(path, url);
      if (blobs.current.size > MAX_BLOBS) {
        for (const [oldPath, oldUrl] of blobs.current.entries()) {
          if (blobs.current.size <= MAX_BLOBS) break;
          if (oldPath === activePath.current) continue;
          blobs.current.delete(oldPath);
          URL.revokeObjectURL(oldUrl);
        }
      }
      return url;
    })();
    inflightBlobs.current.set(path, reqP);
    try { return await reqP; } finally { inflightBlobs.current.delete(path); }
  }, []);

  const prepare = useCallback(async (req: ClipRequest): Promise<{ plan: ClipPlan; url: string } | null> => {
    const list = await getChunks(req.recordingId, req.track);
    const plan = clipPlan(list, req.fromS, req.toS, req.aroundS ?? 0);
    if (!plan) return null;
    const url = await getBlobUrl(plan.path);
    return { plan, url };
  }, [getChunks, getBlobUrl]);

  const prefetch = useCallback((req: ClipRequest) => {
    void prepare(req).catch(() => undefined);
  }, [prepare]);

  const play = useCallback(async (req: ClipRequest) => {
    const mine = ++run.current;
    clearTimers();
    audio.current?.pause();
    setError(null);
    setPlaying(req.key);
    setStatus("loading");
    const fail = (msg: string) => {
      if (run.current === mine) {
        setError(msg);
        setStatus("error");
        setPlaying(null);
      }
    };
    try {
      const prepared = await prepare(req);
      if (run.current !== mine) return;
      if (!prepared) return fail(CLIP_WORDS.notKept);
      const { plan, url } = prepared;
      const el = audio.current ?? (audio.current = new Audio());
      el.preload = "auto";
      activePath.current = plan.path;
      if (el.src !== url) el.src = url;
      if (el.readyState < 1) {
        await new Promise<void>((done, bad) => {
          const ok = () => { off(); done(); };
          const no = () => { off(); bad(new Error("load")); };
          const off = () => { el.removeEventListener("loadedmetadata", ok); el.removeEventListener("error", no); };
          el.addEventListener("loadedmetadata", ok);
          el.addEventListener("error", no);
        });
      }
      if (run.current !== mine) return;
      const startAt = plan.startAt;
      const stopAt = Math.max(plan.stopAt, startAt + 0.05);
      const gapMs = Math.max(150, req.loopGapMs ?? DEFAULT_LOOP_GAP_MS);
      const startOnce = async (): Promise<boolean> => {
        if (run.current !== mine) return false;
        el.currentTime = startAt;
        try {
          await el.play();
        } catch (e) {
          const name = (e as { name?: string } | null)?.name;
          if (name === "AbortError") return false;
          fail(name === "NotAllowedError" ? CLIP_WORDS.held : CLIP_WORDS.failed);
          return false;
        }
        if (run.current !== mine) { el.pause(); return false; }
        return true;
      };
      if (!(await startOnce())) return;
      setStatus("playing");
      const watch = () => {
        if (run.current !== mine) return;
        if (el.paused && !el.ended && el.currentTime < stopAt - 0.02) {
          setStatus("idle");
          setPlaying(null);
          return;
        }
        if (el.currentTime >= stopAt || el.ended) {
          el.pause();
          if (req.loop) {
            timer.current = window.setTimeout(() => {
              timer.current = null;
              if (run.current !== mine) return;
              void startOnce().then((ok) => {
                if (ok && run.current === mine) raf.current = requestAnimationFrame(watch);
              });
            }, gapMs);
            return;
          }
          setStatus("idle");
          setPlaying(null);
          return;
        }
        raf.current = requestAnimationFrame(watch);
      };
      raf.current = requestAnimationFrame(watch);
    } catch {
      fail(CLIP_WORDS.failed);
    }
  }, [clearTimers, prepare]);

  return { status, playing, error, play, stop, prefetch };
}

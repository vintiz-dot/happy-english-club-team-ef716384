import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { downloadChunk } from "@/hooks/useLessonMonitor";
import { clipPlan, type TrackChunk } from "@/lib/voiceGold";

/**
 * Plays a few seconds of ONE stored track of a recording: the room, or a child's Lark mic (the voice test set's
 * labelling page; owner, 11 Dec 2026). Times are seconds on that track's own clock (its parts' t_start_ms).
 *
 * The parts are read and downloaded as the signed-in person (class_recording_chunks and files.download), so the
 * recorder's own listen rule decides; nothing is written and nothing is kept past the page (object URLs are revoked).
 * One `Audio` object, never in the page: a new play stops the one before.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export type ClipStatus = "idle" | "loading" | "playing" | "error";
export interface ClipRequest { recordingId: string; track: string; fromS: number; toS: number; aroundS?: number; key: string }

export const CLIP_WORDS = {
  notKept: "The audio of this moment is not kept.",
  failed: "This could not be played. The lesson's audio may already have been deleted.",
  held: "The browser held the sound back. Press Play again.",
} as const;

const MAX_BLOBS = 4;

export function useTrackClip() {
  const [status, setStatus] = useState<ClipStatus>("idle");
  const [playing, setPlaying] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const chunks = useRef(new Map<string, TrackChunk[]>());
  const blobs = useRef(new Map<string, string>());
  const run = useRef(0);
  const raf = useRef(0);

  const stop = useCallback(() => {
    run.current += 1;
    cancelAnimationFrame(raf.current);
    audio.current?.pause();
    setPlaying(null);
    setStatus((s) => (s === "error" ? s : "idle"));
  }, []);

  useEffect(() => {
    const urls = blobs.current;
    return () => {
      run.current += 1;
      cancelAnimationFrame(raf.current);
      audio.current?.pause();
      for (const u of urls.values()) URL.revokeObjectURL(u);
      urls.clear();
    };
  }, []);

  const play = useCallback(async (req: ClipRequest) => {
    const mine = ++run.current;
    cancelAnimationFrame(raf.current);
    audio.current?.pause();
    setError(null);
    setPlaying(req.key);
    setStatus("loading");
    const fail = (msg: string) => { if (run.current === mine) { setError(msg); setStatus("error"); setPlaying(null); } };
    try {
      const listKey = `${req.recordingId}:${req.track}`;
      let list = chunks.current.get(listKey);
      if (!list) {
        const { data, error: e } = await db.from("class_recording_chunks").select("storage_path, t_start_ms, t_end_ms")
          .eq("recording_id", req.recordingId).eq("track", req.track).order("seq");
        if (e) throw new Error(e.message);
        list = ((data ?? []) as TrackChunk[]).map((c) => ({ storage_path: c.storage_path, t_start_ms: Number(c.t_start_ms), t_end_ms: Number(c.t_end_ms) }));
        chunks.current.set(listKey, list);
      }
      const plan = clipPlan(list, req.fromS, req.toS, req.aroundS ?? 0);
      if (!plan) return fail(CLIP_WORDS.notKept);
      let url = blobs.current.get(plan.path);
      if (!url) {
        const blob = await downloadChunk(plan.path);
        if (run.current !== mine) return;
        url = URL.createObjectURL(blob);
        blobs.current.set(plan.path, url);
        while (blobs.current.size > MAX_BLOBS) {
          const [oldPath, oldUrl] = blobs.current.entries().next().value as [string, string];
          blobs.current.delete(oldPath);
          URL.revokeObjectURL(oldUrl);
        }
      }
      if (run.current !== mine) return;
      const el = audio.current ?? (audio.current = new Audio());
      if (el.src !== url) {
        el.src = url;
        await new Promise<void>((done, bad) => {
          const ok = () => { off(); done(); };
          const no = () => { off(); bad(new Error("load")); };
          const off = () => { el.removeEventListener("loadedmetadata", ok); el.removeEventListener("error", no); };
          el.addEventListener("loadedmetadata", ok);
          el.addEventListener("error", no);
        });
      }
      if (run.current !== mine) return;
      el.currentTime = plan.startAt;
      try {
        await el.play();
      } catch (e) {
        const name = (e as { name?: string } | null)?.name;
        if (name === "AbortError") return;
        return fail(name === "NotAllowedError" ? CLIP_WORDS.held : CLIP_WORDS.failed);
      }
      if (run.current !== mine) { el.pause(); return; }
      setStatus("playing");
      const watch = () => {
        if (run.current !== mine) return;
        if (el.currentTime >= plan.stopAt || el.ended || el.paused) {
          el.pause();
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
  }, []);

  return { status, playing, error, play, stop };
}

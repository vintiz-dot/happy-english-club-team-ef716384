/**
 * Admin > Fix it, voice points (owner, 10 Dec 2026: "Every try is recorded").
 *
 * Reads the record of tries (public.voice_point_tries, written by each teacher's browser; numbers and
 * the sentence on screen, never sound) for the last seven days and says in one line whether voice
 * points works, and when it does not, the most frequent reason and what to do. The list under it is
 * the last tries, newest first. The words are in src/lib/voiceAward/tryLog.ts (summariseTries,
 * countTries, triesWords, triesWordsSince). Says nothing until the table exists.
 *
 * 11 Dec 2026: the verdict is on the tries made since the last change to voice points (TRY_RULES), so
 * a fault that was fixed is not shown as a fault for seven more days; and the "listening" rows say how
 * long it listened, how much speech its microphone heard and how often a spoken HEC command was heard.
 * Under it, "In lessons": the class figures (classFigures): commands that worked, times the room set it
 * off, points taken back and likely wrong child, the talk key from another window, before and after
 * the register was saved, and points waiting for a child marked absent.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { StatusBadge, Surface } from "@/components/aurelia";
import { supabase } from "@/integrations/supabase/client";
import { classFigureLines, classFigures, listeningWords, sumListening, summariseTries, triesWordsSince, TRY_RULES, type StoredTry, type TrySummary } from "@/lib/voiceAward/tryLog";

const DAYS = 7;
const TRIGGER_WORDS: Record<string, string> = { phrase: "Said HEC", samples: "Said HEC (old way)", key: "Talk key", button: "Talk button" };
const OUTCOME_WORDS: Record<TrySummary["outcome"], string> = {
  saved: "Saved",
  undone: "Undone",
  cancelled: "Cancelled",
  not_understood: "Not understood",
  refused: "Refused",
  dropped: "Not sent",
  error: "Failed",
  open: "Unfinished",
};

async function readTries(): Promise<{ rows: StoredTry[]; lastListening: StoredTry | null } | null> {
  const since = new Date(Date.now() - DAYS * 86_400_000).toISOString();
  // voice_point_tries is newer than the generated types.
  const { data, error } = await (supabase as any)
    .from("voice_point_tries")
    .select("user_id, try_id, step, trigger, class_id, session_id, happened_at, detail")
    .gte("happened_at", since)
    .order("happened_at", { ascending: false })
    .limit(2000);
  if (error) return null; // not there yet (the database change comes with the same update), or not readable
  const rows = (data ?? []) as StoredTry[];
  return { rows, lastListening: rows.find((r) => r.step === "listening") ?? null };
}

function when(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Ho_Chi_Minh", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function VoicePointsTries() {
  const [open, setOpen] = useState(false);
  const q = useQuery({ queryKey: ["fix-it", "voice-point-tries"], queryFn: readTries, staleTime: 2 * 60_000, retry: false, refetchOnWindowFocus: false });
  if (q.isLoading || q.isError || q.data == null) return null;
  const tries = summariseTries(q.data.rows);
  // Judged by the tries made since the last change to voice points; older ones stay in the list below.
  const w = triesWordsSince(tries, DAYS);
  const heardLine = listeningWords(sumListening(q.data.rows));
  // In lessons (11 Dec 2026, the outside review's measures): works, false triggers, wrong child, late register.
  const figures = classFigureLines(classFigures(tries, q.data.rows));
  const tone = w.level === "ok" ? "success" : w.level === "act" ? "danger" : "neutral";
  const last = q.data.lastListening;
  const d = (last?.detail ?? {}) as { mic?: string; clipOn?: boolean; mode?: string };
  return (
    <Surface padding="sm" className="mb-6" role={w.level === "act" ? "alert" : "status"} aria-label="Voice points">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={tone}>{w.level === "ok" ? "Working" : w.level === "act" ? "Needs a look" : "Nothing to judge yet"}</StatusBadge>
        <span className="font-medium">{w.title}</span>
        <span className="text-sm text-hec-ink-soft">{w.why}</span>
      </div>
      {w.fix ? <p className="mt-1 text-sm"><span className="text-hec-ink-soft">What to do: </span>{w.fix}</p> : null}
      {last ? (
        <p className="mt-1 text-xs text-hec-ink-soft">
          Last listened {when(last.happened_at)}{d.mic ? ` with "${d.mic}"` : ""}
          {d.clipOn === true ? " (the clip-on)" : d.clipOn === false ? " (not a clip-on: every card waits for a tap unless the teacher set up their voice)" : ""}
          {d.mode === "key" ? ". The listening model did not load there: only the talk key worked." : d.mode === "samples" ? ". The listening model did not load there: the old way of hearing HEC was used." : "."}
          {heardLine ? ` ${heardLine}` : ""}
        </p>
      ) : null}
      {figures.length ? (
        <div className="mt-2 text-sm" data-voice-class-figures>
          <p className="font-medium">In lessons, last {DAYS} days</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {figures.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="mt-2 flex flex-wrap gap-2">
        {tries.length ? (
          <Button variant="outline" size="sm" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            {open ? "Hide the tries" : `Show the last ${Math.min(tries.length, 30)} tries`}
          </Button>
        ) : null}
        <Button variant="outline" size="sm" disabled={q.isFetching} onClick={() => q.refetch()}>
          {q.isFetching ? "Checking…" : "Check again"}
        </Button>
      </div>
      {open ? (
        <ul className="mt-2 space-y-1 text-sm" aria-label="Last voice point tries">
          {tries.slice(0, 30).map((t) => (
            <li key={`${t.userId}:${t.tryId}`} className="flex flex-wrap gap-x-2">
              <span className="tabular-nums text-hec-ink-soft">{when(t.at)}</span>
              <span className="text-hec-ink-soft">{t.trigger ? TRIGGER_WORDS[t.trigger] ?? t.trigger : ""}</span>
              <span className={t.outcome === "saved" ? "font-medium" : undefined}>{OUTCOME_WORDS[t.outcome]}:</span>
              <span>{t.why}</span>
              {t.v < TRY_RULES ? <span className="text-hec-ink-soft">(before the last update)</span> : !t.counts ? <span className="text-hec-ink-soft">(not counted)</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </Surface>
  );
}

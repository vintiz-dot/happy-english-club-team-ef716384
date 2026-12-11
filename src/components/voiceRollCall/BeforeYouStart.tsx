import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Section, StatusBadge } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { CHECK_PANEL, CHECK_TONE } from "@/components/lessonWorkspace/checkLook";
import { LEVEL_WORD } from "@/lib/recordingHealth";
import { parseLiveCheck, rollCallReady } from "@/lib/rollCallReady";

/**
 * "Before you start" on the voice roll call and the daily reading (owner, 11 Dec 2026, the outside review of the
 * voice work: recording health first, checked BEFORE the voice work). One verdict, Ready / Warning / Not ready, and
 * the checks behind it: the recorder runs, the teacher's and the room's microphone are sending sound (the server's
 * own count of quiet half-minute pieces, lesson_recording_live_check, read again every 15 seconds), and the teacher's
 * own confirmation that every Lark transmitter is on, because those record on themselves and nothing can see them
 * until they are plugged in after the lesson. The rule is src/lib/rollCallReady.ts.
 *
 * It never blocks a button: the teacher decides. Where the function is not installed yet, or its read fails, the
 * page keeps what it showed before (`fallback`: the "recorder is not running" notice).
 *
 * The confirmation is kept for this lesson on this device (sessionStorage); it is a reminder, not a record.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

const micsKey = (sessionId: string) => `hec.rollCallReady.mics.${sessionId}`;
function readMicsOn(sessionId: string): boolean {
  try {
    return window.sessionStorage.getItem(micsKey(sessionId)) === "1";
  } catch {
    return false;
  }
}
function saveMicsOn(sessionId: string, on: boolean) {
  try {
    if (on) window.sessionStorage.setItem(micsKey(sessionId), "1");
    else window.sessionStorage.removeItem(micsKey(sessionId));
  } catch {
    // Private mode or blocked storage: the confirmation lasts for this visit only.
  }
}

const liveCheckKey = (sessionId: string) => ["vrc-live-check", sessionId] as const;

export interface BeforeYouStartProps {
  sessionId: string;
  /** The word the sentences use. */
  what: "roll call" | "reading";
  /** Shown instead while the live check cannot be read (not installed yet, a failed read). */
  fallback?: ReactNode;
}

export function BeforeYouStart({ sessionId, what, fallback = null }: BeforeYouStartProps) {
  const [micsOn, setMicsOn] = useState(false);
  useEffect(() => setMicsOn(readMicsOn(sessionId)), [sessionId]);
  const live = useQuery({
    queryKey: liveCheckKey(sessionId),
    queryFn: async () => {
      const { data, error } = await db.rpc("lesson_recording_live_check", { p_session: sessionId });
      if (error) throw new Error(error.message);
      return parseLiveCheck(data);
    },
    refetchInterval: 15_000,
    retry: false,
  });
  const ready = useMemo(() => (live.data ? rollCallReady(live.data, { what, micsOn }) : null), [live.data, what, micsOn]);
  if (!ready) return <>{fallback}</>;

  const confirm = (on: boolean) => {
    saveMicsOn(sessionId, on);
    setMicsOn(on);
  };
  return (
    <Section title="Before you start" size="md" divided={false}>
      <div className="space-y-3">
        <p role={ready.level === "not_ready" ? "alert" : "status"}
          className={`rounded-hec-md border p-3 text-hec-small font-semibold ${CHECK_PANEL[ready.level]}`}>
          {ready.headline}
        </p>
        <ul className="divide-y divide-hec-line" aria-label="What was checked">
          {ready.checks.map((c) => (
            <li key={c.id} className="flex min-w-0 flex-wrap items-start gap-x-3 gap-y-1 py-2.5">
              <span className="min-w-0 text-hec-body font-medium text-hec-ink">{c.title}</span>
              <StatusBadge tone={CHECK_TONE[c.level]}>{c.id === "child_mics" && c.level === "warning" ? "Check them" : LEVEL_WORD[c.level]}</StatusBadge>
              <span className="min-w-0 basis-full text-hec-small text-hec-ink-soft">
                {c.found}{c.todo ? <> <span className="text-hec-ink">{c.todo}</span></> : null}
              </span>
              {c.id === "child_mics" ? (
                <span className="basis-full">
                  {micsOn
                    ? <Button size="sm" variant="ghost" onClick={() => confirm(false)}>Not sure any more</Button>
                    : <Button size="sm" variant="outline" onClick={() => confirm(true)}>All mics are on</Button>}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}

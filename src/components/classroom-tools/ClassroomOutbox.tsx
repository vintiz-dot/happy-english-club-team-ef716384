/**
 * Taps kept on this device while the server does not answer (src/lib/classroomOutbox.ts), sent by themselves.
 *
 * Mounted once in App, after sign-in. While the person signed in has kept taps it sends them every
 * RETRY_EVERY_MS, when the browser comes back online and when the tab is shown again, and shows a small
 * note at the bottom left: how many are kept, that they are sent by themselves, and a "Send now" button.
 * When they are sent, the class pages read again and a toast says so. A tap the server refused is listed
 * with the server's words until the teacher dismisses it (nothing sends it again).
 *
 * Draws nothing when nothing is kept.
 */
import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CloudOff, Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import {
  OUTBOX_PREFIX,
  RETRY_EVERY_MS,
  dropRefused,
  readOutbox,
  refusedTaps,
  refusedWords,
  sentWords,
  waitingTaps,
  waitingWords,
  type DrainResult,
  type Tap,
} from "@/lib/classroomOutbox";
import { OUTBOX_EVENT, notifyOutbox, outboxStorage, sendWaitingTaps } from "@/lib/classroomOutboxLive";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

/** What the class pages read, refreshed once kept taps have reached the server. */
const CLASS_READS = [
  "class-board",
  "live-hud",
  "live-assessment-students",
  "student-live-context",
  "attendance",
  "attendance-proof",
  "student-points",
  "point-history",
  "monthly-leader",
];

export function ClassroomOutbox() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const queryClient = useQueryClient();
  const [taps, setTaps] = useState<Tap[]>(() => readOutbox(outboxStorage(), userId));
  const [sending, setSending] = useState(false);

  const reread = useCallback(() => setTaps(readOutbox(outboxStorage(), userId)), [userId]);
  useEffect(() => {
    reread();
  }, [reread]);

  useEffect(() => {
    const onChange = (e: Event) => {
      reread();
      const r = (e as CustomEvent<DrainResult | undefined>).detail;
      if (!r) return;
      if (r.sent.length > 0) {
        for (const key of CLASS_READS) void queryClient.invalidateQueries({ queryKey: [key] });
        toast.success(sentWords(r.sent.length));
      }
      if (r.refused.length > 0) {
        toast.error(r.refused.length === 1 ? "The server did not take a tap saved on this device" : `The server did not take ${r.refused.length} taps saved on this device`, {
          description: "Why is in the note at the bottom left of the screen.",
        });
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key.startsWith(OUTBOX_PREFIX)) reread();
    };
    window.addEventListener(OUTBOX_EVENT, onChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(OUTBOX_EVENT, onChange);
      window.removeEventListener("storage", onStorage);
    };
  }, [reread, queryClient]);

  const waiting = waitingTaps(taps).length;
  const refused = refusedTaps(taps);

  // Kept taps from before (a reload, a sign-in): try once now.
  useEffect(() => {
    if (userId && waitingTaps(readOutbox(outboxStorage(), userId)).length > 0) void sendWaitingTaps();
  }, [userId]);

  const anyWaiting = waiting > 0;
  useEffect(() => {
    if (!userId || !anyWaiting) return;
    const kick = () => {
      void sendWaitingTaps();
    };
    // Every RETRY_EVERY_MS after the last try ENDED (a try can itself wait on a quiet server), checked often.
    const tick = () => {
      void sendWaitingTaps({ unlessRecent: RETRY_EVERY_MS });
    };
    const fresh = () => {
      void sendWaitingTaps({ fresh: true });
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") kick();
    };
    const timer = window.setInterval(tick, 3_000);
    window.addEventListener("online", fresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", fresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [userId, anyWaiting]);

  const sendNow = useCallback(async () => {
    setSending(true);
    try {
      await sendWaitingTaps({ fresh: true });
    } finally {
      setSending(false);
    }
  }, []);

  const dismiss = useCallback(() => {
    const s = outboxStorage();
    if (s && userId) dropRefused(s, userId);
    notifyOutbox();
  }, [userId]);

  if (!userId || (waiting === 0 && refused.length === 0)) return null;

  const words = waitingWords(waiting, { sending });
  return (
    <section
      role="status"
      aria-live="polite"
      aria-label="Taps saved on this device"
      className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-4 z-[60] w-[min(22rem,calc(100vw-2rem))] rounded-hec-lg border border-hec-warn/40 bg-hec-raised p-3 text-hec-ink shadow-hec-2"
    >
      {waiting > 0 && (
        <div className="flex items-start gap-2">
          <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-hec-small font-semibold">{words.title}</p>
            <p className="mt-0.5 text-hec-small text-hec-ink-soft">{words.body}</p>
            <button
              type="button"
              onClick={() => void sendNow()}
              disabled={sending}
              className={`mt-2 inline-flex min-h-hec-target items-center gap-2 rounded-hec-md border border-hec-line-strong bg-hec-surface px-3 text-hec-small font-semibold hover:bg-hec-sunken disabled:opacity-60 ${FOCUS}`}
            >
              {sending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {sending ? "Sending" : "Send now"}
            </button>
          </div>
        </div>
      )}
      {refused.length > 0 && (
        <div className={waiting > 0 ? "mt-3 border-t border-hec-line pt-3" : undefined}>
          <p className="text-hec-small font-semibold text-hec-danger">
            {refused.length === 1 ? "The server did not take 1 tap" : `The server did not take ${refused.length}\u00a0taps`}
          </p>
          <ul className="mt-1 space-y-1 text-hec-small text-hec-ink-soft">
            {refused.slice(0, 5).map((t) => (
              <li key={t.id} className="break-words">{refusedWords(t)}</li>
            ))}
          </ul>
          {refused.length > 5 && <p className="mt-1 text-hec-small text-hec-ink-soft">And {refused.length - 5} more.</p>}
          <p className="mt-1 text-hec-small text-hec-ink-soft">Give them again from the class page if they are still needed.</p>
          <button
            type="button"
            onClick={dismiss}
            className={`mt-2 inline-flex min-h-hec-target items-center rounded-hec-md px-3 text-hec-small font-semibold text-hec-ink hover:bg-hec-sunken ${FOCUS}`}
          >
            Dismiss
          </button>
        </div>
      )}
    </section>
  );
}

export default ClassroomOutbox;

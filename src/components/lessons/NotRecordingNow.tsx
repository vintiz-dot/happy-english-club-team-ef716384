import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Loader2, Mic } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { sessionState, startRecordingNow } from "@/components/recorder/session";

/** How long after its window opens an armed lesson that has not started is called out (the recorder's own START_OVERDUE_MS). */
const LATE_MS = 30_000;

interface ArmedNow { id: string; class_id: string; session_id: string | null; className: string }

/**
 * Owner, 30 Nov 2026 (Mars): a lesson the Class recorder armed, whose recording window is open, and that is NOT
 * recording. Recorded in class lists only recordings that started, so the armed Mars lesson was shown nowhere
 * while 35 minutes went unrecorded. One button starts it: in this tab when the recorder runs here
 * (session.startRecordingNow, the click lets the sound run), else on the recorder page, which needs its own click.
 * Read as the caller: the recorder's own policy decides which armed lessons are listed.
 */
export function NotRecordingNow({ userId }: { userId: string }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const q = useQuery<ArmedNow[]>({
    queryKey: ["not-recording-now", userId],
    refetchInterval: 30_000,
    queryFn: async () => {
      const c: any = supabase;
      const now = Date.now();
      const { data, error } = await c.from("class_recordings")
        .select("id, class_id, session_id, capture_opens_at, capture_closes_at")
        .eq("purpose", "lesson").eq("status", "armed")
        .lte("capture_opens_at", new Date(now - LATE_MS).toISOString()).gt("capture_closes_at", new Date(now).toISOString())
        .limit(5);
      if (error || !data?.length) return [];
      const { data: cls } = await c.from("classes").select("id, name").in("id", [...new Set(data.map((r: any) => r.class_id))]);
      const name = new Map<string, string>((cls ?? []).map((x: any) => [x.id, x.name]));
      return data.map((r: any) => ({ id: r.id, class_id: r.class_id, session_id: r.session_id, className: name.get(r.class_id) ?? "A lesson" }));
    },
  });
  const rows = q.data ?? [];
  if (!rows.length) return null;

  const start = async () => {
    // The recorder runs in another tab or on another device: its page starts it (one click there).
    if (sessionState()?.userId !== userId) { navigate("/teacher/recorder"); return; }
    setBusy(true); setNote(null);
    try { setNote(await startRecordingNow()); }
    catch { setNote("Not started: open the recorder to see why."); }
    finally { setBusy(false); void q.refetch(); }
  };

  return (
    <div role="alert" data-not-recording-now="" className="rounded-hec-lg border-2 border-rose-600 bg-rose-50 p-4 space-y-3 text-rose-900">
      <p className="flex items-start gap-2 font-semibold">
        <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" aria-hidden />
        <span className="break-words">{rows.map((r) => r.className).join(", ")} {rows.length === 1 ? "is" : "are"} on now and NOT being recorded.</span>
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="lg" variant="destructive" className="min-h-12 text-base" disabled={busy} onClick={() => void start()}>
          {busy ? <Loader2 className="h-5 w-5 mr-2 motion-safe:animate-spin" aria-hidden /> : <Mic className="h-5 w-5 mr-2" aria-hidden />}
          Start recording now
        </Button>
        <span className="text-sm break-words min-w-0" role="status">{note ?? "Press it on the laptop that records the class: the browser opens the microphones only when you click."}</span>
      </div>
    </div>
  );
}

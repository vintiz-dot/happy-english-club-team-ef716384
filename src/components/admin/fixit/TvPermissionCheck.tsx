/**
 * Admin > Fix it, the reception TV's permission line (owner, 11 Dec 2026). The TV lets our display run for 50 hours
 * at a time; the server renews that twice a day (edge function reception-tv-permission) once the laptop has handed
 * in the TV's code. This line says how long is left, why a renewal failed, and offers "Renew now". The words are in
 * src/lib/ops/tvPermissionCheck.ts. Says nothing until migration 20261211161500 is in.
 */
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, RefreshCw } from "lucide-react";
import { StatusBadge, Surface } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { tvPermissionWords } from "@/lib/ops/tvPermissionCheck";
import { readTvPermission, renewTvPermission } from "./tvPermissionData";

const BADGE = { ok: "Kept", soon: "Running out", act: "Needs a look", unknown: "Not yet" } as const;
const TONE = { ok: "success", soon: "warn", act: "danger", unknown: "neutral" } as const;

export function TvPermissionCheck() {
  const q = useQuery({ queryKey: ["fix-it", "tv-permission"], queryFn: readTvPermission, staleTime: 5 * 60_000, refetchOnWindowFocus: true, retry: false });
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  // The hours left are said in words, so the clock has to move while the page stays open.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5 * 60_000);
    return () => clearInterval(t);
  }, []);
  if (q.isLoading || q.isError || q.data == null) return null;
  const w = tvPermissionWords(q.data, now);

  async function renew() {
    setBusy(true);
    setSaid(null);
    try {
      const r = await renewTvPermission();
      setSaid(r.ok ? { ok: true, text: "Renewed. The TV has 50 hours again." } : { ok: false, text: `Not renewed: ${r.why ?? "the renewal did not go through."}` });
    } catch (e) {
      setSaid({ ok: false, text: `Not renewed: ${e instanceof Error ? e.message : "the server could not be reached"}` });
    } finally {
      setBusy(false);
      setNow(Date.now());
      q.refetch();
    }
  }

  return (
    <Surface padding="sm" className="mb-6" role={w.level === "act" ? "alert" : "status"} aria-label="Reception TV permission">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={TONE[w.level]}>{BADGE[w.level]}</StatusBadge>
        <span className="font-medium">{w.title}</span>
        <span className="text-sm text-hec-ink-soft">{w.why}</span>
      </div>
      {w.fix ? <p className="mt-1 text-sm"><span className="text-hec-ink-soft">What to do: </span>{w.fix}</p> : null}
      {w.canRenew && w.level !== "ok" ? (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Button size="sm" variant="outline" onClick={renew} disabled={busy} aria-busy={busy || undefined}>
            {busy ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <RefreshCw aria-hidden="true" className="h-4 w-4" />}
            {busy ? "Renewing…" : "Renew now"}
          </Button>
        </div>
      ) : null}
      {said ? <p className={`mt-1 text-sm ${said.ok ? "text-hec-ink-soft" : "text-destructive"}`} role="status">{said.text}</p> : null}
    </Surface>
  );
}

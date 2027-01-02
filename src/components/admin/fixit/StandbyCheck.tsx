/**
 * Admin > Fix it, the backup database line (owner, 8 Dec 2026). Reads public.ops_standby (20261209120000, written by
 * the lesson server's standby_sync.py); the words are in src/lib/ops/standbyCheck.ts. Says nothing until that table is in.
 */
import { useQuery } from "@tanstack/react-query";
import { onOwnServer } from "../../../../supabase/functions/_lib/app-host";
import { StatusBadge, Surface } from "@/components/aurelia";
import { standbyWords } from "@/lib/ops/standbyCheck";
import { readStandby } from "./standbyData";

/** That copy follows the hosted project we left: on our own server it says nothing true, and our copies are in BackupCheck. */
export function StandbyCheck() {
  return onOwnServer() ? null : <HostedStandbyCheck />;
}

function HostedStandbyCheck() {
  const q = useQuery({ queryKey: ["fix-it", "standby"], queryFn: readStandby, staleTime: 60_000, refetchInterval: 60_000, retry: false });
  if (q.isLoading || q.isError || q.data === undefined) return null;
  const w = standbyWords(q.data.row, Date.now());
  const tone = w.level === "ok" ? "success" : w.level === "act" ? "danger" : "neutral";
  const badge = w.level === "ok" ? "Live" : w.level === "act" ? "Needs a look" : w.level === "wait" ? "Catching up" : "Not yet";
  return (
    <Surface padding="sm" className="mb-6" role={w.level === "act" ? "alert" : "status"} aria-label="Backup database">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={tone}>{badge}</StatusBadge>
        <span className="font-medium">{w.title}</span>
        <span className="text-sm text-hec-ink-soft">{w.why}</span>
      </div>
      {w.fix ? <p className="mt-1 text-sm"><span className="text-hec-ink-soft">What to do: </span>{w.fix}</p> : null}
    </Surface>
  );
}

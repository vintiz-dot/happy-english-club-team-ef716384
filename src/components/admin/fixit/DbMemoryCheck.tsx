/**
 * Admin > Fix it, the database server's memory line (owner, 8 Dec 2026). Reads ops-db-memory; the words are in
 * src/lib/ops/dbMemoryCheck.ts. Says nothing until the function is deployed or when it cannot read.
 */
import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { StatusBadge, Surface } from "@/components/aurelia";
import { RESTART_URL, dbMemoryWords, restartWords } from "@/lib/ops/dbMemoryCheck";
import { readDbMemory, readLastRestart } from "./dbMemoryData";

export function DbMemoryCheck() {
  const q = useQuery({ queryKey: ["fix-it", "db-memory"], queryFn: readDbMemory, staleTime: 2 * 60_000, retry: false });
  const rq = useQuery({ queryKey: ["fix-it", "db-restart"], queryFn: readLastRestart, staleTime: 10 * 60_000, retry: false });
  if (q.isLoading || q.isError || q.data == null) return null;
  const w = dbMemoryWords(q.data);
  const nightly = restartWords(rq.data ?? null, Date.now());
  const tone = w.level === "ok" ? "success" : w.level === "act" ? "danger" : "warn";
  return (
    <Surface padding="sm" className="mb-6" role={w.level === "act" ? "alert" : "status"} aria-label="Database server memory">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={tone}>{w.level === "ok" ? "Enough memory" : w.level === "act" ? "Needs a restart" : "Short of memory"}</StatusBadge>
        <span className="font-medium">{w.title}</span>
        <span className="text-sm text-hec-ink-soft">{w.why}</span>
      </div>
      {w.fix ? <p className="mt-1 text-sm"><span className="text-hec-ink-soft">What to do: </span>{w.fix}</p> : null}
      {nightly ? <p className={`mt-1 text-sm ${nightly.ok ? "text-hec-ink-soft" : "text-destructive"}`}>{nightly.text}</p> : null}
      {w.level !== "ok" ? (
        <a className="mt-1 inline-flex items-center gap-1 text-xs text-hec-ink-soft underline" href={RESTART_URL} target="_blank" rel="noreferrer">
          <ExternalLink aria-hidden="true" className="h-3 w-3" />Restart project in Supabase
        </a>
      ) : null}
    </Surface>
  );
}

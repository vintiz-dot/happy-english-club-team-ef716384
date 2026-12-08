/**
 * Admin > Fix it, the database backup line (owner, 8 Dec 2026). Reads the newest public.ops_backups rows
 * (20261208235000, written by .github/workflows/db-backup.yml); the words are in src/lib/ops/backupCheck.ts.
 * Says nothing until that table is in.
 */
import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { StatusBadge, Surface } from "@/components/aurelia";
import { backupWords } from "@/lib/ops/backupCheck";
import { readBackups } from "./backupData";

export function BackupCheck() {
  const q = useQuery({ queryKey: ["fix-it", "backups"], queryFn: readBackups, staleTime: 10 * 60_000, retry: false });
  if (q.isLoading || q.isError || q.data == null) return null;
  const w = backupWords(q.data, Date.now());
  const tone = w.level === "ok" ? "success" : w.level === "act" ? "danger" : "neutral";
  return (
    <Surface padding="sm" className="mb-6" role={w.level === "act" ? "alert" : "status"} aria-label="Database backup">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={tone}>{w.level === "ok" ? "Backed up" : w.level === "act" ? "Needs a look" : "Not yet"}</StatusBadge>
        <span className="font-medium">{w.title}</span>
        <span className="text-sm text-hec-ink-soft">{w.why}</span>
      </div>
      {w.fix ? <p className="mt-1 text-sm"><span className="text-hec-ink-soft">What to do: </span>{w.fix}</p> : null}
      {w.level === "act" && w.runUrl ? (
        <a className="mt-1 inline-flex items-center gap-1 text-xs text-hec-ink-soft underline" href={w.runUrl} target="_blank" rel="noreferrer">
          <ExternalLink aria-hidden="true" className="h-3 w-3" />The backup run
        </a>
      ) : null}
    </Surface>
  );
}

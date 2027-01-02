/**
 * Admin > Fix it, the database server's memory line (owner, 8 Dec 2026). Reads ops-db-memory every minute while the
 * page is open and says when (10 Dec 2026: it used to read once, and showed a reading from before the owner's
 * restart). The words are in src/lib/ops/dbMemoryCheck.ts, the "last days" sentence in dbMemoryHistory.ts. Says
 * nothing until the function is deployed or before its first answer.
 */
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { onOwnServer } from "../../../../supabase/functions/_lib/app-host";
import { StatusBadge, Surface } from "@/components/aurelia";
import { RESTART_URL, dbMemoryWords, readWords, restartWords } from "@/lib/ops/dbMemoryCheck";
import { historyWords } from "@/lib/ops/dbMemoryHistory";
import { readDbMemoryNow } from "./dbMemoryLive";
import { readMemoryHistory } from "./dbMemoryHistoryData";
import { readLastRestart } from "./dbMemoryData";

const EVERY_MS = 60_000;

/** Its levels were measured on the hosted project's small server (dbMemoryCheck.ts): our own server is not judged by them. */
export function DbMemoryCheck() {
  return onOwnServer() ? null : <HostedMemoryCheck />;
}

function HostedMemoryCheck() {
  const q = useQuery({ queryKey: ["fix-it", "db-memory-now"], queryFn: readDbMemoryNow, staleTime: 0, refetchInterval: EVERY_MS, refetchOnWindowFocus: true, retry: false });
  const hq = useQuery({ queryKey: ["fix-it", "db-memory-history"], queryFn: readMemoryHistory, staleTime: 10 * 60_000, refetchInterval: 10 * 60_000, retry: false });
  const rq = useQuery({ queryKey: ["fix-it", "db-restart"], queryFn: readLastRestart, staleTime: 10 * 60_000, retry: false });
  // The age of the reading is said in words, so the clock has to move even when no new reading comes.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  if (q.data == null) return null;
  const w = dbMemoryWords(q.data.memory);
  const read = readWords(q.data.at, Math.max(now, Date.parse(q.data.at)), q.isError);
  const history = historyWords(hq.data ?? [], now);
  const nightly = restartWords(rq.data ?? null, now);
  const tone = w.level === "ok" ? "success" : w.level === "act" ? "danger" : "warn";
  return (
    <Surface padding="sm" className="mb-6" role={w.level === "act" ? "alert" : "status"} aria-label="Database server memory">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={tone}>{w.level === "ok" ? "Usual level" : w.level === "act" ? "Needs a restart" : "Filling up"}</StatusBadge>
        <span className="font-medium">{w.title}</span>
        <span className="text-sm text-hec-ink-soft">{w.why}</span>
      </div>
      {w.fix ? <p className="mt-1 text-sm"><span className="text-hec-ink-soft">What to do: </span>{w.fix}</p> : null}
      <p className="mt-1 text-xs text-hec-ink-soft">{[read, history].filter(Boolean).join(" ")}</p>
      {nightly ? <p className={`mt-1 text-sm ${nightly.ok ? "text-hec-ink-soft" : "text-destructive"}`}>{nightly.text}</p> : null}
      {w.level !== "ok" ? (
        <a className="mt-1 inline-flex items-center gap-1 text-xs text-hec-ink-soft underline" href={RESTART_URL} target="_blank" rel="noreferrer">
          <ExternalLink aria-hidden="true" className="h-3 w-3" />Restart project in Supabase
        </a>
      ) : null}
    </Surface>
  );
}

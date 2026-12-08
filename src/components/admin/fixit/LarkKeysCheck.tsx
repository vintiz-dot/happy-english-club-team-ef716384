/**
 * Admin > Fix it, the fast Lark upload line (8 Dec 2026): asks the file service whether it can get the upload keys
 * the HEC Classroom app uses; the words are in src/lib/ops/larkKeysCheck.ts. Says nothing when the file service
 * cannot be reached (the versions panel says that).
 */
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { StatusBadge, Surface } from "@/components/aurelia";
import { keysWords } from "@/lib/ops/larkKeysCheck";
import { readKeysCheck } from "./larkKeysData";

export function LarkKeysCheck() {
  const q = useQuery({ queryKey: ["fix-it", "lark-keys"], queryFn: () => readKeysCheck(), staleTime: 10 * 60_000, retry: false, refetchOnWindowFocus: false });
  const w = keysWords(q.data ?? null);
  if (!w) return null;
  const tone = w.level === "ok" ? "success" : w.level === "act" ? "danger" : "neutral";
  return (
    <Surface padding="sm" className="mb-6" role={w.level === "act" ? "alert" : "status"} aria-label="Fast Lark upload">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={tone}>{w.level === "ok" ? "Working" : w.level === "act" ? "Needs a look" : "Slower way"}</StatusBadge>
        <span className="font-medium">{w.title}</span>
        <span className="text-sm text-hec-ink-soft">{w.why}</span>
      </div>
      {w.fix ? <p className="mt-1 text-sm"><span className="text-hec-ink-soft">What to do: </span>{w.fix}</p> : null}
      {w.level !== "ok" ? (
        <Button variant="outline" size="sm" className="mt-2" disabled={q.isFetching} onClick={() => q.refetch()}>
          {q.isFetching ? "Checking…" : "Check again"}
        </Button>
      ) : null}
    </Surface>
  );
}

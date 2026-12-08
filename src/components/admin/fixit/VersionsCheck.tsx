/**
 * Admin > Fix it, "Is everything on main's code?" (owner, 8 Dec 2026): the website, the file service Worker, the
 * lesson server and the classroom laptop's app, each with whether it runs main's code and, when not, the step that
 * brings it up (reload, a command to paste on Victor, the laptop's tray). The rules are in src/lib/ops/versions.ts;
 * the reads in ./versionsData.ts. The lesson server's address is typed once and kept in this browser only.
 */
import { useMemo, useState } from "react";
import { Copy, ExternalLink, RefreshCw } from "lucide-react";
import { StatusBadge, Surface } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ServerCheckin } from "@/lib/ops/lessonHealth";
import { cleanVm, serverUpdateCommand, versionLines, versionsSummary, type VersionLevel, type VersionLine } from "@/lib/ops/versions";
import type { VersionsRead } from "./versionsData";

const VM_KEY = "hec-fixit-vm";
const errText = (e: unknown) => String((e as { message?: string } | null)?.message ?? e ?? "Something went wrong");

const TONE: Record<VersionLevel, "success" | "danger" | "neutral"> = { ok: "success", act: "danger", wait: "neutral", info: "neutral" };
const BADGE: Record<VersionLevel, string> = { ok: "Up to date", act: "Behind", wait: "Catching up", info: "Not known" };

function readVm(): string {
  try { return localStorage.getItem(VM_KEY) ?? ""; } catch { return ""; }
}

export function VersionsCheck({ data, loading, error, server }: {
  data: VersionsRead | undefined; loading: boolean; error: unknown; server: ServerCheckin | null | undefined;
}) {
  const [vm, setVm] = useState(readVm);
  const [said, setSaid] = useState<Record<string, string>>({});
  const lines = useMemo(
    () => (data ? versionLines({ ...data, server, vm, now: Date.now() }) : []),
    [data, server, vm],
  );
  const summary = versionsSummary(lines);
  const needsVm = lines.some((l) => l.action?.needsVm && l.level !== "ok");

  const saveVm = (v: string) => {
    setVm(v);
    try { localStorage.setItem(VM_KEY, v.trim()); } catch { /* kept for this visit only */ }
  };
  const copy = async (l: VersionLine) => {
    const text = l.action?.needsVm ? serverUpdateCommand(vm) : l.action?.text ?? "";
    try {
      await navigator.clipboard.writeText(text);
      setSaid((m) => ({ ...m, [l.key]: "Copied. Paste it in PowerShell on Victor, in the repo folder, and press Enter. Then press Check again here." }));
    } catch (e) {
      setSaid((m) => ({ ...m, [l.key]: `Could not copy: ${errText(e)}` }));
    }
  };

  if (loading) {
    return (
      <Surface padding="sm" className="mb-6" role="status" aria-label="Versions">
        <p className="text-sm text-hec-ink-soft">Checking whether every part runs main's code…</p>
      </Surface>
    );
  }
  if (error || !data) {
    return (
      <Surface padding="sm" className="mb-6" role="status" aria-label="Versions">
        <p className="text-sm"><span className="font-medium">The versions could not be checked.</span> <span className="text-hec-ink-soft">{error ? errText(error) : ""} Press Check again.</span></p>
      </Surface>
    );
  }

  return (
    <Surface padding="sm" className="mb-6" role={summary.level === "act" ? "alert" : "status"} aria-label="Versions">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={TONE[summary.level]}>{summary.level === "ok" ? "Up to date" : summary.level === "act" ? "Behind" : summary.level === "wait" ? "Catching up" : "Partly known"}</StatusBadge>
        <span className="font-medium">{summary.title}</span>
      </div>
      <ul className="mt-3 divide-y divide-hec-line">
        {lines.map((l) => (
          <li key={l.key} className="py-2.5 first:pt-0 last:pb-0">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 space-y-0.5">
                <p className="flex flex-wrap items-center gap-2">
                  <StatusBadge tone={TONE[l.level]} icon={null}>{BADGE[l.level]}</StatusBadge>
                  <span className="text-sm font-medium">{l.title}</span>
                </p>
                {l.why ? <p className="text-sm text-hec-ink-soft">{l.why}</p> : null}
                {l.fix && l.level !== "ok" ? <p className="text-sm"><span className="text-hec-ink-soft">What to do: </span>{l.fix}</p> : null}
                {said[l.key] ? <p className="text-sm font-medium" role="status">{said[l.key]}</p> : null}
              </div>
              {l.action && l.level !== "ok" ? <LineAction line={l} vmOk={!!cleanVm(vm)} onCopy={() => copy(l)} /> : null}
            </div>
          </li>
        ))}
      </ul>
      {needsVm ? (
        <div className="mt-3 max-w-sm space-y-1">
          <Label htmlFor="fixit-vm">The lesson server's address, for the update command</Label>
          <Input id="fixit-vm" value={vm} onChange={(e) => saveVm(e.target.value)} placeholder="ubuntu@…" autoComplete="off" spellCheck={false} />
          <p className="text-xs text-hec-ink-soft">
            {cleanVm(vm) ? "Kept in this browser only." : "As in your earlier commands: ubuntu@ and the server's public IP (Oracle Cloud, Compute, Instances). Kept in this browser only."}
          </p>
        </div>
      ) : null}
    </Surface>
  );
}

function LineAction({ line, vmOk, onCopy }: { line: VersionLine; vmOk: boolean; onCopy: () => void }) {
  const a = line.action!;
  if (a.kind === "reload") {
    return (
      <Button size="sm" className="shrink-0 self-start" onClick={() => window.location.reload()}>
        <RefreshCw aria-hidden="true" className="h-4 w-4" />{a.label}
      </Button>
    );
  }
  if (a.kind === "link") {
    return (
      <Button size="sm" variant="outline" className="shrink-0 self-start" asChild>
        <a href={a.href} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" className="h-4 w-4" />{a.label}</a>
      </Button>
    );
  }
  const blocked = !!a.needsVm && !vmOk;
  return (
    <Button size="sm" className="shrink-0 self-start" onClick={onCopy} disabled={blocked} title={blocked ? "Type the server's address below first" : undefined}>
      <Copy aria-hidden="true" className="h-4 w-4" />{blocked ? "Type the address below" : a.label}
    </Button>
  );
}

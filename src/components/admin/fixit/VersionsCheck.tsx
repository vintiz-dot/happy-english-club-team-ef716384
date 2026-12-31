/**
 * Admin > Fix it, "Is everything on main's code?" (owner, 8 Dec 2026): the website, the file service Worker, the
 * lesson server and the classroom laptop's app, each with whether it runs main's code and, when not, the step that
 * brings it up (reload, the automatic updates on GitHub, a command to paste on Victor, the laptop's tray), in plain
 * words. The rules are in src/lib/ops/versions.ts; the reads in ./versionsData.ts. The lesson server updates itself
 * from the "Update the server" button (refused while it is busy); a server without its updater yet gets the command
 * for Victor, filled in with the address it checked in from: nothing is typed here.
 */
import { useMemo, useState } from "react";
import { Copy, Download, ExternalLink, RefreshCw } from "lucide-react";
import { StatusBadge, Surface } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { updateAnswerWords, type ServerCheckin, type ServerUpdate, type ServerUpdateAnswer } from "@/lib/ops/lessonHealth";
import { LEVEL_WORDS, versionLines, versionsSummary, type VersionLevel, type VersionLine } from "@/lib/ops/versions";
import type { VersionsRead } from "./versionsData";

const errText = (e: unknown) => String((e as { message?: string } | null)?.message ?? e ?? "Something went wrong");

const TONE: Record<VersionLevel, "success" | "danger" | "neutral"> = { ok: "success", act: "danger", wait: "neutral", info: "neutral" };

export function VersionsCheck({ data, loading, error, server, update, onUpdate }: {
  data: VersionsRead | undefined; loading: boolean; error: unknown; server: ServerCheckin | null | undefined;
  /** The newest "Update the server" ask; undefined when it could not be read. */
  update?: ServerUpdate | null;
  onUpdate?: () => Promise<ServerUpdateAnswer>;
}) {
  const [said, setSaid] = useState<Record<string, string>>({});
  const [pressing, setPressing] = useState(false);
  const lines = useMemo(
    () => (data ? versionLines({ ...data, server, update, now: Date.now() }) : []),
    [data, server, update],
  );

  const press = async (l: VersionLine) => {
    if (!onUpdate) return;
    setPressing(true);
    try {
      const text = updateAnswerWords(await onUpdate()).text;
      setSaid((m) => ({ ...m, [l.key]: text }));
    } catch (e) {
      setSaid((m) => ({ ...m, [l.key]: `It could not be asked: ${errText(e)}` }));
    } finally {
      setPressing(false);
    }
  };
  const summary = versionsSummary(lines);

  const copy = async (l: VersionLine) => {
    try {
      await navigator.clipboard.writeText(l.action?.text ?? "");
      setSaid((m) => ({ ...m, [l.key]: "Copied. Paste it in PowerShell on Victor, in the HEC folder, and press Enter. Then press Check again here." }));
    } catch (e) {
      setSaid((m) => ({ ...m, [l.key]: `Could not copy: ${errText(e)}` }));
    }
  };

  if (loading) {
    return (
      <Surface padding="sm" className="mb-6" role="status" aria-label="Versions">
        <p className="text-sm text-hec-ink-soft">Checking whether every part has the newest version…</p>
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
    <Surface
      padding="sm"
      className={summary.level === "act" ? "mb-6 border-hec-danger/30 bg-hec-danger-tint" : "mb-6"}
      role={summary.level === "act" ? "alert" : "status"}
      aria-label="Versions"
    >
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={TONE[summary.level]}>{LEVEL_WORDS[summary.level]}</StatusBadge>
        <span className="font-medium">{summary.title}</span>
      </div>
      <ul className="mt-3 divide-y divide-hec-line">
        {lines.map((l) => (
          <li key={l.key} className="py-2.5 first:pt-0 last:pb-0">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 space-y-0.5">
                <p className="flex flex-wrap items-center gap-2">
                  <StatusBadge tone={TONE[l.level]} icon={null}>{LEVEL_WORDS[l.level]}</StatusBadge>
                  <span className="text-sm font-medium">{l.title}</span>
                </p>
                {l.why ? <p className="text-sm text-hec-ink-soft">{l.why}</p> : null}
                {l.fix && l.level !== "ok" ? <p className="text-sm"><span className="text-hec-ink-soft">What to do: </span>{l.fix}</p> : null}
                {said[l.key] ? <p className="text-sm font-medium" role="status">{said[l.key]}</p> : null}
              </div>
              {l.action && l.level !== "ok" ? <LineAction line={l} onCopy={() => copy(l)} onUpdate={() => press(l)} pressing={pressing} /> : null}
            </div>
          </li>
        ))}
      </ul>
    </Surface>
  );
}

function LineAction({ line, onCopy, onUpdate, pressing }: { line: VersionLine; onCopy: () => void; onUpdate: () => void; pressing: boolean }) {
  const a = line.action!;
  if (a.kind === "update") {
    return (
      <Button size="sm" className="shrink-0 self-start" onClick={onUpdate} disabled={pressing} aria-busy={pressing || undefined}>
        <Download aria-hidden="true" className="h-4 w-4" />{pressing ? "Asking…" : a.label}
      </Button>
    );
  }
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
  return (
    <Button size="sm" className="shrink-0 self-start" onClick={onCopy}>
      <Copy aria-hidden="true" className="h-4 w-4" />{a.label}
    </Button>
  );
}

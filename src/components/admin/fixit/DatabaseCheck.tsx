/**
 * Admin > Fix it, the database line (owner, 8 Dec 2026): whether every database change is in. Since the automatic
 * update applies them (data.auto), a missing one is on its way and nothing is offered for pasting; the file names are
 * kept in a details list for a developer. Before that, each missing file came with Copy SQL, in the order to paste
 * them. The rules are in src/lib/ops/dbCheck.ts (pure); the read is readDbCheck in ./data.ts. Copy SQL loads only the
 * file asked for.
 */
import { useState } from "react";
import { Copy, ExternalLink } from "lucide-react";
import { onOwnServer } from "../../../../supabase/functions/_lib/app-host";
import { StatusBadge, Surface } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { dbCheckWords, fileDay, makesWords, partlyWords, recentUnchecked, type FileCheck } from "@/lib/ops/dbCheck";
import { LEVEL_WORDS } from "@/lib/ops/versions";
import { migrationSql, SQL_EDITOR_URL, type DbCheckRead } from "./data";

const errText = (e: unknown) => String((e as { message?: string } | null)?.message ?? e ?? "Something went wrong");

export function DatabaseCheck({ data, loading, error, heldBack = false }: { data: DbCheckRead | undefined; loading: boolean; error: unknown; heldBack?: boolean }) {
  const [said, setSaid] = useState<string | null>(null);
  const copy = async (file: string) => {
    try {
      await navigator.clipboard.writeText(await migrationSql(file));
      setSaid(`Copied ${file}. Paste it in the SQL editor and press Run, then press Check again.`);
    } catch (e) {
      setSaid(`Could not copy ${file}: ${errText(e)}`);
    }
  };

  if (loading) {
    return (
      <Surface padding="sm" className="mb-6" role="status" aria-label="Database">
        <p className="text-sm text-hec-ink-soft">Checking which database updates are in…</p>
      </Surface>
    );
  }
  if (error) {
    return (
      <Surface padding="sm" className="mb-6" role="status" aria-label="Database">
        <p className="text-sm"><span className="font-medium">The database could not be checked.</span> <span className="text-hec-ink-soft">{errText(error)}. Press Check again.</span></p>
      </Surface>
    );
  }
  if (!data) return null;
  if (data.missing || !data.check) {
    return (
      <Surface padding="sm" className="mb-6" role="status" aria-label="Database">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone="neutral">Not known yet</StatusBadge>
          <span className="font-medium">Database updates</span>
          <span className="text-sm text-hec-ink-soft">The check needs its own update first: see the note above.</span>
        </div>
      </Surface>
    );
  }

  const check = data.check;
  // Our own server installs its updates by itself, always: nothing is ever pasted there.
  const auto = !!data.auto || onOwnServer();
  const w = dbCheckWords(check, auto, heldBack);
  const recent = recentUnchecked(check, Date.now());
  const tone = w.level === "ok" ? "success" : w.level === "act" ? "danger" : "neutral";
  const head = (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={tone}>{LEVEL_WORDS[w.level]}</StatusBadge>
        <span className="font-medium">{w.title}</span>
        <span className="text-sm text-hec-ink-soft">{w.why}</span>
      </div>
      {w.fix ? <p className="mt-1 text-sm"><span className="text-hec-ink-soft">What to do: </span>{w.fix}</p> : null}
    </>
  );

  if (auto) {
    // Nothing here is for pasting: the automatic update applies what is missing, and a pasted file would make it stop.
    const listed = [...check.missing.map((f) => ({ f, words: f.makes.length ? `on its way; adds ${makesWords(f.makes)}` : "on its way" })),
      ...check.partly.map((f) => ({ f, words: partlyWords(f) }))];
    return (
      <Surface
        padding="sm"
        className={w.level === "act" ? "mb-6 border-hec-danger/30 bg-hec-danger-tint" : "mb-6"}
        role={w.level === "act" ? "alert" : "status"}
        aria-label="Database"
      >
        {head}
        {listed.length ? (
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-hec-ink-soft">Details, for a developer</summary>
            <ul className="mt-2 space-y-1">
              {listed.map(({ f, words }) => (
                <li key={f.file}><span className="break-all font-medium">{f.file}</span> <span className="text-hec-ink-soft">({fileDay(f.version)}): {words}</span></li>
              ))}
            </ul>
          </details>
        ) : null}
      </Surface>
    );
  }

  return (
    <Surface padding="sm" className="mb-6" role={w.level === "act" ? "alert" : "status"} aria-label="Database">
      {head}

      {check.missing.length ? (
        <ol className="mt-3 space-y-2">
          {check.missing.map((f) => <FileRow key={f.file} f={f} words={f.makes.length ? `adds ${makesWords(f.makes)}` : ""} onCopy={copy} />)}
        </ol>
      ) : null}

      {check.partly.length ? (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-hec-ink-soft">Details, for a developer: partly in the database</summary>
          <ul className="mt-2 space-y-2">
            {check.partly.map((f) => <FileRow key={f.file} f={f} words={partlyWords(f)} onCopy={copy} quiet={!f.absent.length} />)}
          </ul>
        </details>
      ) : null}

      {check.missing.length ? (
        <div className="mt-3">
          <Button size="sm" variant="outline" asChild>
            <a href={SQL_EDITOR_URL} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" className="h-4 w-4" />Open SQL editor</a>
          </Button>
        </div>
      ) : null}

      {recent.length ? (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-hec-ink-soft">
            {recent.length === 1 ? "1 recent change" : `${recent.length} recent changes`} only change{recent.length === 1 ? "s" : ""} data or permissions, which leaves nothing to check here
          </summary>
          <p className="mt-1 text-hec-ink-soft">Paste one of these only if you know it was never pasted: some change data that must change only once.</p>
          <ul className="mt-2 space-y-2">
            {recent.map((f) => <FileRow key={f.file} f={f} words="" onCopy={copy} quiet />)}
          </ul>
        </details>
      ) : null}

      {said ? <p className="mt-2 text-sm" role="status">{said}</p> : null}
    </Surface>
  );
}

function FileRow({ f, words, onCopy, quiet = false }: { f: FileCheck; words: string; onCopy: (file: string) => void; quiet?: boolean }) {
  return (
    <li className="flex flex-col-reverse gap-1 sm:flex-row sm:items-start sm:gap-3">
      <Button size="sm" variant={quiet ? "ghost" : "default"} className="shrink-0 self-start" onClick={() => onCopy(f.file)} aria-label={`Copy SQL of ${f.file}`}>
        <Copy aria-hidden="true" className="h-4 w-4" />Copy SQL
      </Button>
      <span className="min-w-0 text-sm">
        <span className="break-all font-medium">{f.file}</span>
        <span className="text-hec-ink-soft"> ({fileDay(f.version)}){words ? `: ${words}` : ""}</span>
      </span>
    </li>
  );
}

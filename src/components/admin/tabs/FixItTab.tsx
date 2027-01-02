/**
 * Admin > Fix it (owner, 8 Dec 2026: "i need every fix available through the app. a failed upload needs a reason and
 * a solution on the app").
 *
 * Every recent lesson with a problem, worst first: what happened, why, what to do, and one button. The rules are in
 * src/lib/ops/lessonHealth.ts (pure); the reads and calls in src/components/admin/fixit/data.ts. Every button is a
 * server function that checks everything again when pressed; none deletes audio, a mic track or a report it was not
 * asked to replace, or touches a transmitter. The one that replaces a report asks first, because the old report and
 * its voice answers go. "Delete leftover files" deletes only a COMPLETE mic track's original WAVs, as the server does
 * after making a track. Every press and its answer is logged (ops_fix_log) and listed at the bottom.
 */
import { useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, ExternalLink, Loader2, RefreshCw, Wrench } from "lucide-react";
import { EmptyState, ErrorState, Page, PageHeader, Section, SkeletonRows, StatusBadge, Surface } from "@/components/aurelia";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import {
  actionResultWords, dayLabel, fixLogWords, lessonHealth, serverHealth, sizeWords, versionWords, type FixLogRow, type Issue, type IssueLevel, type ServerCheckin,
} from "@/lib/ops/lessonHealth";
import { heldBackUpdateLine, LEVEL_WORDS, type VersionLine } from "@/lib/ops/versions";
import {
  FIX_IT_DAYS, MIGRATIONS, MIGRATION_OF, SQL_EDITOR_URL, consentGaps, deleteKeptFiles, grantConsent, isMissingFunction,
  larkHandToServer, larkResend, larkRetry, larkTidy, noteFix, readDbCheck, readFixIt, readFixLog, readServer, readServerUpdate, requestServerUpdate, retryRefused, startNow, type ConsentGap, type FixItMigration,
} from "@/components/admin/fixit/data";
import { BackupCheck } from "@/components/admin/fixit/BackupCheck";
import { StandbyCheck } from "@/components/admin/fixit/StandbyCheck";
import { LarkKeysCheck } from "@/components/admin/fixit/LarkKeysCheck";
import { TvPermissionCheck } from "@/components/admin/fixit/TvPermissionCheck";
import { onOwnServer } from "../../../../supabase/functions/_lib/app-host";
import { DbMemoryCheck } from "@/components/admin/fixit/DbMemoryCheck";
import { DatabaseCheck } from "@/components/admin/fixit/DatabaseCheck";
import { VersionsCheck } from "@/components/admin/fixit/VersionsCheck";
import { BankTransfers } from "@/components/admin/fixit/BankTransfers";
import { PaymentGaps } from "@/components/admin/fixit/PaymentGaps";
import { ZaloReports } from "@/components/admin/fixit/ZaloReports";
import { ParentLinks } from "@/components/admin/fixit/ParentLinks";
import { LessonNotices } from "@/components/admin/fixit/LessonNotices";
import { ZaloBot } from "@/components/admin/fixit/ZaloBot";
import { VoicePointsTries } from "@/components/admin/fixit/VoicePointsTries";
import { RecordingChecks } from "@/components/admin/fixit/RecordingChecks";
import { readVersions, serverForVersions } from "@/components/admin/fixit/versionsData";

const db = supabase as unknown;
const KEY = ["fix-it", "lessons"] as const;
const LOG_KEY = ["fix-it", "log"] as const;
const SERVER_KEY = ["fix-it", "server"] as const;
const DB_KEY = ["fix-it", "database"] as const;
const VERSIONS_KEY = ["fix-it", "versions"] as const;
const UPDATE_KEY = ["fix-it", "server-update"] as const;

const errText = (e: unknown) => String((e as { message?: string } | null)?.message ?? e ?? "Something went wrong");

type Note = { ok: boolean; text: string };

const GROUPS: { level: IssueLevel; title: string; description: string }[] = [
  { level: "act", title: "Needs you", description: "Each of these is fixed by its button or by the step it names." },
  { level: "wait", title: "Waiting on the laptop or the server", description: "These carry on by themselves once the laptop or the server is back." },
  { level: "tidy", title: "Tidy up", description: "Nothing is wrong with these mics: their tracks are made. Their original files are still kept on the server; deleting them frees space." },
  { level: "info", title: "For your information", description: "Nothing on this page can fix these; they explain what happened." },
];

export default function FixItTab() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: () => readFixIt(db, Date.now()), staleTime: 30_000, refetchInterval: 60_000, retry: false });
  const log = useQuery({ queryKey: LOG_KEY, queryFn: () => readFixLog(db), staleTime: 30_000, retry: false });
  const server = useQuery({ queryKey: SERVER_KEY, queryFn: () => readServer(db), staleTime: 30_000, refetchInterval: 60_000, retry: false });
  // "Update the server": looked at every 20 s while an update is on its way, else every 2 minutes.
  const upd = useQuery({
    queryKey: UPDATE_KEY, queryFn: () => readServerUpdate(db), staleTime: 15_000, retry: false,
    refetchInterval: (query) => (["waiting", "taken"].includes(String(query.state.data?.state)) ? 20_000 : 120_000),
  });
  const askUpdate = async () => {
    const a = await requestServerUpdate(db);
    await Promise.all([qc.invalidateQueries({ queryKey: UPDATE_KEY }), qc.invalidateQueries({ queryKey: SERVER_KEY }), qc.invalidateQueries({ queryKey: LOG_KEY })]);
    return a;
  };
  // The database changes only when someone pastes: checked on opening and on Check again, not every minute.
  const dbq = useQuery({ queryKey: DB_KEY, queryFn: () => readDbCheck(db), staleTime: 5 * 60_000, retry: false });
  // GitHub allows 60 reads an hour without signing in: on opening and on Check again only.
  const vq = useQuery({ queryKey: VERSIONS_KEY, queryFn: () => readVersions(db), staleTime: 10 * 60_000, retry: false, refetchOnWindowFocus: false });
  const health = useMemo(() => (q.data ? lessonHealth({ ...q.data, now: Date.now() }) : null), [q.data]);
  const heldBack = useMemo(
    () => (vq.data ? heldBackUpdateLine({ ...vq.data, now: Date.now() }) : null),
    [vq.data],
  );
  const [notes, setNotes] = useState<Record<string, Note>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [asked, setAsked] = useState<Set<FixItMigration>>(new Set());
  const needSql = (m: FixItMigration | undefined) => { if (m) setAsked((s) => (s.has(m) ? s : new Set(s).add(m))); };
  const needsSql = useMemo(() => {
    const s = new Set(asked);
    if (log.data?.missing) s.add("uploads");
    if (server.data?.missing) s.add("server");
    if (dbq.data?.missing) s.add("schema");
    if (vq.data?.devicesMissing) s.add("devices");
    const order: FixItMigration[] = ["lessons", "uploads", "server", "schema", "devices"];
    return order.filter((m) => s.has(m));
  }, [asked, log.data?.missing, server.data?.missing, dbq.data?.missing, vq.data?.devicesMissing]);
  const stopAll = useRef(false);
  const [remake, setRemake] = useState<Issue | null>(null);
  const [consentFor, setConsentFor] = useState<Issue | null>(null);

  const note = (key: string, n: Note) => setNotes((m) => ({ ...m, [key]: n }));
  const refresh = () => { qc.invalidateQueries({ queryKey: KEY }); qc.invalidateQueries({ queryKey: LOG_KEY }); qc.invalidateQueries({ queryKey: SERVER_KEY }); };
  const failedCall = (issue: Issue, e: unknown) => {
    if (isMissingFunction(e)) {
      needSql(MIGRATION_OF[issue.action?.kind ?? ""]);
      note(issue.key, { ok: false, text: "This button needs a database update first: see the note at the top of the page." });
    } else {
      note(issue.key, { ok: false, text: errText(e) });
    }
  };

  /** The upload is closed; delete the files it answered, and say how many went. */
  const tidy = async (issue: Issue, uploadId: string): Promise<Note> => {
    const j = await larkTidy(db, uploadId);
    if (!j?.ok) return actionResultWords("lark_tidy", j, issue.mic);
    const paths = j.paths ?? [];
    if (!paths.length) return { ok: true, text: "Closed. It had no files left to delete." };
    const d = await deleteKeptFiles(db, paths);
    await noteFix(db, "lark_tidy_files", issue.recordingId, issue.mic ?? null, { ok: d.deleted === d.of, deleted: d.deleted, of: d.of });
    return d.deleted === d.of
      ? { ok: true, text: `Closed, and its ${d.of} file${d.of === 1 ? "" : "s"} (${sizeWords(j.bytes ?? 0)}) deleted.` }
      : { ok: false, text: `Closed, but only ${d.deleted} of ${d.of} files could be deleted. Press the button again in a minute.` };
  };

  const run = async (issue: Issue): Promise<Note> => {
    const a = issue.action!;
    if (a.kind === "lark_tidy") return tidy(issue, a.uploadId!);
    if (a.kind === "lark_resend") return actionResultWords(a.kind, await larkResend(db, a.uploadId!), issue.mic);
    if (a.kind === "lark_retry") return actionResultWords(a.kind, await larkRetry(db, a.uploadId!), issue.mic);
    if (a.kind === "lark_hand_to_server") return actionResultWords(a.kind, await larkHandToServer(db, a.uploadId!), issue.mic);
    const j = a.kind === "retry_refused" ? await retryRefused(db, issue.recordingId) : await startNow(db, issue.recordingId, false);
    await noteFix(db, a.kind, issue.recordingId, null, { ok: !!j?.ok, reason: j?.reason ?? null });
    return actionResultWords(a.kind, j);
  };

  const press = async (issue: Issue) => {
    const a = issue.action;
    if (!a) return;
    if (a.kind === "remake") { setRemake(issue); return; }
    if (a.kind === "consent") { setConsentFor(issue); return; }
    setBusy(issue.key);
    try {
      note(issue.key, await run(issue));
    } catch (e) {
      failedCall(issue, e);
    } finally {
      setBusy(null);
      refresh();
    }
  };

  /** "Delete all": each tidy card in turn; stops at the first one that needs the database update. */
  const tidyAll = async (list: Issue[]) => {
    stopAll.current = false;
    setBusy("tidy-all");
    try {
      for (const i of list) {
        if (stopAll.current || !i.action?.uploadId) continue;
        try {
          note(i.key, await tidy(i, i.action.uploadId));
        } catch (e) {
          failedCall(i, e);
          if (isMissingFunction(e)) stopAll.current = true;
        }
      }
    } finally {
      setBusy(null);
      refresh();
    }
  };

  const doRemake = async () => {
    const issue = remake;
    if (!issue) return;
    const j = await startNow(db, issue.recordingId, true); // a rejection keeps the dialog open and says so
    await noteFix(db, "remake", issue.recordingId, null, { ok: !!j?.ok, reason: j?.reason ?? null });
    note(issue.key, actionResultWords("remake", j));
    refresh();
  };

  const issues = health?.issues ?? [];
  const working = health?.working ?? [];
  // Opened from a lesson report's "Send families their page" (?links=<class id>, UX audit 12 Dec 2026): the parent
  // report pages come first, on that class, so nothing above them has to load or be scrolled past.
  const [params] = useSearchParams();
  const linksFirst = !!params.get("links");
  const lessonNames = useMemo(() => {
    const m: Record<string, string> = {};
    for (const i of issues) m[i.recordingId] = i.lesson;
    for (const w of working) m[w.recordingId] = w.lesson;
    for (const r of q.data?.recordings ?? []) m[r.id] ??= `${r.className}, ${dayLabel(r.sessionDate)}`;
    return m;
  }, [issues, working, q.data?.recordings]);

  return (
    <Page variant="workspace" enter={false}>
      <PageHeader
        eyebrow="Admin"
        title="Fix it"
        description={`Problems with lessons from the last ${FIX_IT_DAYS} days: what happened, why, and the button that fixes each. Every button checks again before it acts; none touches a transmitter or a finished mic track.`}
        actionsPlacement="title"
        actions={(
          <div className="flex">
            <Button variant="outline" size="sm" onClick={() => { q.refetch(); dbq.refetch(); server.refetch(); upd.refetch(); vq.refetch(); }} disabled={q.isFetching || dbq.isFetching || vq.isFetching} aria-busy={q.isFetching || dbq.isFetching || vq.isFetching || undefined}>
              <RefreshCw aria-hidden="true" className="h-4 w-4" />
              {(q.isFetching && !q.isLoading) || (dbq.isFetching && !dbq.isLoading) || (vq.isFetching && !vq.isLoading) ? "Checking…" : "Check again"}
            </Button>
          </div>
        )}
      />

      {linksFirst ? (
        <div className="mb-10">
          <ParentLinks />
        </div>
      ) : null}
      {heldBack ? <HeldBackUpdateWarning line={heldBack} /> : null}
      {needsSql.length ? <MigrationNote which={needsSql} auto={!!dbq.data?.auto || onOwnServer()} heldBack={!!heldBack} /> : null}
      {server.data && !server.data.missing ? <ServerLine row={server.data.row} /> : null}
      <DbMemoryCheck />
      <BackupCheck />
      <StandbyCheck />
      <LarkKeysCheck />
      {/* The reception TV's 50-hour permission, renewed by the server (owner, 11 Dec 2026). */}
      <TvPermissionCheck />
      {/* Voice points: did commands save in the last seven days, and when not, why (owner, 10 Dec 2026). */}
      <VoicePointsTries />
      {/* Lesson recordings: was everything the voice work needs recorded in the last lessons (owner, 11 Dec 2026). */}
      <RecordingChecks />
      <DatabaseCheck data={dbq.data} loading={dbq.isLoading} error={dbq.isError ? dbq.error : null} heldBack={!!heldBack} />
      <VersionsCheck data={vq.data} loading={vq.isLoading} error={vq.isError ? vq.error : null} server={serverForVersions(server.data, server.isError)}
        update={upd.isError ? undefined : upd.data} onUpdate={askUpdate} />
      {/* Money: bank transfers waiting to be recorded, and bills paid short (owner, 8 Dec 2026). */}
      <div className="mb-10 space-y-10">
        <BankTransfers />
        <PaymentGaps />
      </div>
      {/* Lesson reports to parents, each part folded to one line (owner, 12 Dec 2026: "the zalo list ... too long"):
          each child's page once by Zalo, then free phone alerts (9 Dec); the free Zalo Bot (10 Dec); Zalo template
          messages (9 Dec; parked: needs the paid OA plan). */}
      <div className="mb-10">
        {linksFirst ? null : <ParentLinks />}
        <LessonNotices />
        <ZaloBot />
        <ZaloReports />
      </div>

      {q.isLoading ? (
        <SkeletonRows rows={4} label="Checking recent lessons" />
      ) : q.isError ? (
        <ErrorState title="The lessons could not be checked" body={errText(q.error)} onRetry={() => q.refetch()} retrying={q.isFetching} />
      ) : (
        <div className="space-y-10">
          {q.data?.failed.length ? (
            <p className="text-sm text-hec-ink-soft" role="status">
              Some checks could not be read ({q.data.failed.join(", ")}), so their problems are not listed. Press Check again.
            </p>
          ) : null}
          {!issues.length ? (
            <EmptyState icon={Wrench} title="Nothing needs fixing" body="Every lesson from the last two weeks has its report, or is on its way to one." />
          ) : null}
          {GROUPS.filter((g) => issues.some((i) => i.level === g.level)).map((g, gi) => {
            const list = issues.filter((i) => i.level === g.level);
            const tidyList = g.level === "tidy" ? list.filter((i) => i.action?.kind === "lark_tidy") : [];
            const action = tidyList.length > 1 ? (
              <Button size="sm" variant="outline" onClick={() => tidyAll(tidyList)} disabled={busy !== null} aria-busy={busy === "tidy-all" || undefined}>
                {busy === "tidy-all" ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
                {busy === "tidy-all" ? "Tidying…" : `Tidy all ${tidyList.length}`}
              </Button>
            ) : undefined;
            return (
              <Section key={g.level} title={g.title} description={g.description} divided={gi > 0} action={action}>
                <ul className="space-y-3">
                  {list.map((i) => (
                    <li key={i.key}>
                      <IssueCard issue={i} note={notes[i.key]} busy={busy === i.key} disabled={busy !== null} onPress={() => press(i)} />
                    </li>
                  ))}
                </ul>
              </Section>
            );
          })}
          {working.length ? (
            <Section title="Working now" description="Fine, just busy. No need to press anything.">
              <ul className="space-y-2">
                {working.map((w) => (
                  <li key={w.recordingId} className="text-sm"><span className="font-medium">{w.lesson}:</span> {w.text}</li>
                ))}
              </ul>
            </Section>
          ) : null}
          {log.data?.rows.length ? (
            <Section title="Recent presses" description="Every button pressed on this page, newest first, with what the server answered.">
              <History rows={log.data.rows} lessons={lessonNames} />
            </Section>
          ) : null}
        </div>
      )}

      <ConfirmDestructiveDialog
        open={!!remake}
        onOpenChange={(o) => { if (!o) setRemake(null); }}
        title={remake ? `Make the report for ${remake.lesson} again?` : "Make the report again?"}
        description="The old report is deleted, with any voice groups a teacher already named in it, and a new one is made with every mic. It usually takes up to two hours."
        keepLabel="Keep the old report"
        actionLabel="Make it again"
        busyLabel="Starting…"
        tone="confirm"
        onConfirm={doRemake}
      />
      {consentFor ? (
        <ConsentDialog
          issue={consentFor}
          onClose={() => setConsentFor(null)}
          onDone={(n) => { note(consentFor.key, n); setConsentFor(null); refresh(); }}
          onMissingSql={() => needSql("lessons")}
        />
      ) : null}
    </Page>
  );
}

function IssueCard({ issue, note, busy, disabled, onPress }: { issue: Issue; note?: Note; busy: boolean; disabled: boolean; onPress: () => void }) {
  return (
    <Surface padding="sm" as="article" aria-label={`${issue.lesson}: ${issue.title}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <p className="flex flex-wrap items-center gap-2 text-sm text-hec-ink-soft">
            <span className="font-medium text-foreground">{issue.lesson}</span>
            {issue.mic ? <StatusBadge tone="neutral" icon={null}>Mic {issue.mic}</StatusBadge> : null}
          </p>
          <h3 className="text-base font-semibold leading-snug">{issue.title}</h3>
          <p className="text-sm"><span className="text-hec-ink-soft">Why: </span>{issue.why}</p>
          <p className="text-sm"><span className="text-hec-ink-soft">What to do: </span>{issue.fix}</p>
          {note ? (
            <p role="status" className={`text-sm font-medium ${note.ok ? "text-emerald-700" : "text-red-700"}`}>{note.text}</p>
          ) : null}
        </div>
        {issue.action ? (
          <Button size="sm" className="shrink-0" onClick={onPress} disabled={disabled} aria-busy={busy || undefined}>
            {busy ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
            {busy ? "Working…" : issue.action.label}
          </Button>
        ) : null}
      </div>
    </Surface>
  );
}

/** Is the lesson server running, and which code? (ops_server_checkins) */
function ServerLine({ row }: { row: ServerCheckin | null }) {
  const now = Date.now();
  const h = serverHealth(row, now);
  const tone = h.level === "ok" ? "success" : h.level === "act" ? "danger" : "neutral";
  return (
    <Surface padding="sm" className="mb-6" role={h.level === "act" ? "alert" : "status"} aria-label="Lesson server">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={tone}>{h.level === "ok" ? "Running" : h.level === "act" ? "Not running" : "Not known yet"}</StatusBadge>
        <span className="font-medium">{h.title}</span>
        <span className="text-sm text-hec-ink-soft">{h.why}</span>
      </div>
      {h.fix ? <p className="mt-1 text-sm"><span className="text-hec-ink-soft">What to do: </span>{h.fix}</p> : null}
      {row?.version ? <p className="mt-1 text-xs text-hec-ink-soft">It runs {versionWords(row.version, now)}.</p> : null}
    </Surface>
  );
}

/** Every press, newest first (ops_fix_log). */
function History({ rows, lessons }: { rows: FixLogRow[]; lessons: Record<string, string> }) {
  const now = Date.now();
  return (
    <ul className="divide-y divide-hec-line text-sm">
      {rows.map((r, i) => {
        const w = fixLogWords(r, lessons, now);
        return (
          <li key={`${r.at}-${i}`} className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-baseline sm:gap-4">
            <span className="shrink-0 text-hec-ink-soft sm:w-64">{w.when}</span>
            <span className="font-medium sm:w-56">{w.what}</span>
            <span className={w.ok ? "text-emerald-700" : "text-hec-ink-soft"}>{w.result}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Red warning right at the top of Fix it whenever server/database updates are held back. */
function HeldBackUpdateWarning({ line }: { line: VersionLine }) {
  return (
    <Surface padding="sm" className="mb-6 border-hec-danger/30 bg-hec-danger-tint" role="alert" aria-label="Held-back update">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <p className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="danger">{LEVEL_WORDS.act}</StatusBadge>
            <span className="font-semibold text-hec-danger">{line.title}</span>
          </p>
          {line.why ? <p className="text-sm">{line.why}</p> : null}
          {line.fix ? <p className="text-sm"><span className="text-hec-ink-soft">What to do: </span>{line.fix}</p> : null}
        </div>
        {line.action?.kind === "link" && line.action.href ? (
          <Button size="sm" variant="outline" className="shrink-0 self-start border-hec-danger/40" asChild>
            <a href={line.action.href} target="_blank" rel="noreferrer">
              <ExternalLink aria-hidden="true" className="h-4 w-4" />{line.action.label}
            </a>
          </Button>
        ) : null}
      </div>
    </Surface>
  );
}

/** A button's server function is not in the database yet: how to add it, without anyone's help. */
function MigrationNote({ which, auto, heldBack = false }: { which: FixItMigration[]; auto: boolean; heldBack?: boolean }) {
  const [said, setSaid] = useState<string | null>(null);
  const copy = async (m: FixItMigration) => {
    try {
      await navigator.clipboard.writeText(await MIGRATIONS[m].sql());
      setSaid(`Copied ${MIGRATIONS[m].file}. Paste it in the SQL editor and press Run, then come back and press Check again.`);
    } catch (e) {
      setSaid(`Could not copy: ${errText(e)}`);
    }
  };
  if (auto && heldBack) return (
    <Surface padding="sm" className="mb-6 border-hec-danger/30 bg-hec-danger-tint" role="alert">
      <p className="font-medium text-hec-danger">Some of this page's buttons are waiting for a database update that is held back.</p>
      <p className="mt-1 text-sm">See the red Automatic updates warning above. Please don't paste anything by hand.</p>
    </Surface>
  );
  if (auto) return (
    // The automatic update applies them; pasting would make it stop (8 Dec 2026).
    <Surface tone="honey" padding="sm" className="mb-6" role="status">
      <p className="font-medium">Some of this page's buttons are waiting for a database change that is going in by itself.</p>
      <p className="mt-1 text-sm">Nothing to do: it goes in about 10 minutes after it was made. Press Check again then.</p>
    </Surface>
  );
  return (
    <Surface tone="honey" padding="sm" className="mb-6" role="alert">
      <p className="font-medium">{which.length === 1 ? "One database update is" : `${which.length} database updates are`} needed for some of this page's buttons.</p>
      <p className="mt-1 text-sm">Copy {which.length === 1 ? "it" : "each"}, open the Supabase SQL editor, paste and press Run. {which.length === 1 ? "It" : "They"} only add{which.length === 1 ? "s" : ""} what the buttons need and change nothing else{which.length === 1 ? "" : "; paste them in the order shown"}.</p>
      <ul className="mt-3 space-y-2">
        {which.map((m) => (
          <li key={m} className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => copy(m)}><Copy aria-hidden="true" className="h-4 w-4" />Copy SQL</Button>
            <span className="text-sm">{MIGRATIONS[m].file}: {MIGRATIONS[m].adds}.</span>
          </li>
        ))}
      </ul>
      <div className="mt-3">
        <Button size="sm" variant="outline" asChild>
          <a href={SQL_EDITOR_URL} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" className="h-4 w-4" />Open SQL editor</a>
        </Button>
      </div>
      {said ? <p className="mt-2 text-sm" role="status">{said}</p> : null}
    </Surface>
  );
}

const STATE_WORDS: Record<ConsentGap["state"], string> = {
  missing: "no consent on record",
  old_wording: "agreed to an older consent wording",
  withdrawn: "the parents WITHDREW consent earlier: tick only if they have agreed again",
};

function ConsentDialog({ issue, onClose, onDone, onMissingSql }: {
  issue: Issue; onClose: () => void; onDone: (n: Note) => void; onMissingSql: () => void;
}) {
  const gaps = useQuery({ queryKey: ["fix-it", "consent", issue.recordingId], queryFn: () => consentGaps(db, issue.recordingId), retry: false });
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [how, setHow] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const missingSql = gaps.isError && isMissingFunction(gaps.error);
  const list = gaps.data ?? [];
  const untickedLeft = list.length - ticked.size;

  const submit = async () => {
    setBusy(true);
    setProblem(null);
    try {
      for (const id of ticked) await grantConsent(db, id, how.trim());
      const j = await retryRefused(db, issue.recordingId);
      await noteFix(db, "consent", issue.recordingId, null, { ok: !!j?.ok, reason: j?.reason ?? null, granted: ticked.size });
      const words = actionResultWords("consent", j);
      if (words.ok) onDone({ ok: true, text: `Consent recorded for ${ticked.size} child${ticked.size === 1 ? "" : "ren"}. ${words.text}` });
      else { setProblem(words.text); gaps.refetch(); setTicked(new Set()); }
    } catch (e) {
      if (isMissingFunction(e)) onMissingSql();
      setProblem(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Record consent: {issue.lesson}</DialogTitle>
          <DialogDescription>
            Tick only the children whose parents agreed to the lesson recording. Then the report is made again.
          </DialogDescription>
        </DialogHeader>
        {gaps.isLoading ? <SkeletonRows rows={3} label="Finding the children without consent" /> : null}
        {missingSql ? <p className="text-sm">This needs the database update named at the top of the page first. Close this and paste it.</p> : null}
        {gaps.isError && !missingSql ? <p className="text-sm text-red-700">{errText(gaps.error)}</p> : null}
        {gaps.data ? (
          list.length ? (
            <ul className="max-h-72 space-y-2 overflow-y-auto">
              {list.map((g) => (
                <li key={g.studentId} className="flex items-start gap-3">
                  <Checkbox id={`fixit-consent-${g.studentId}`} checked={ticked.has(g.studentId)} disabled={busy}
                    onCheckedChange={(v) => setTicked((s) => { const n = new Set(s); if (v === true) n.add(g.studentId); else n.delete(g.studentId); return n; })} />
                  <Label htmlFor={`fixit-consent-${g.studentId}`} className="font-normal leading-snug">
                    <span className="font-medium">{g.name}</span>
                    <span className={`block text-xs ${g.state === "withdrawn" ? "text-red-700" : "text-hec-ink-soft"}`}>{STATE_WORDS[g.state]}</span>
                  </Label>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm">Every child in this lesson has consent now. Press the button to make the report.</p>
          )
        ) : null}
        {list.length ? (
          <div className="space-y-1">
            <Label htmlFor="fixit-consent-how">How did the parents agree?</Label>
            <Input id="fixit-consent-how" value={how} onChange={(e) => setHow(e.target.value)} placeholder="For example: Zalo message, 8 Dec" disabled={busy} maxLength={300} />
          </div>
        ) : null}
        {list.length && ticked.size && untickedLeft > 0 ? (
          <p className="text-sm text-hec-ink-soft">{untickedLeft} child{untickedLeft === 1 ? " is" : "ren are"} not ticked, so the report still cannot be made for this lesson.</p>
        ) : null}
        {problem ? <p role="alert" className="text-sm text-red-700">{problem}</p> : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={submit} aria-busy={busy || undefined}
            disabled={busy || !gaps.data || (list.length > 0 && (ticked.size === 0 || !how.trim()))}>
            {busy ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
            {list.length ? `Record consent (${ticked.size}) and make the report` : "Make the report"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

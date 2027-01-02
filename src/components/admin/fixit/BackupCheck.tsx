/**
 * Admin > Fix it, the database backup & encrypted Google Drive backup panel (8 Dec 2026; Admin UI actions 17 Dec 2026).
 * Reads public.ops_backups, ops_storage_backup_status, ops_gdrive_backup_status, and the lesson server's command state
 * so an admin can configure Google Drive credentials, update the server if needed, and run an encrypted Drive upload
 * or full database backup without leaving this page.
 */
import { useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CloudUpload, DatabaseBackup, Download, ExternalLink, Loader2, Settings2 } from "lucide-react";
import { onOwnServer } from "../../../../supabase/functions/_lib/app-host";
import { StatusBadge, Surface } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { BACKUP_BY_HAND_URL, backupWords, filesWords, gdriveWords, restoreWords, type LineWords } from "@/lib/ops/backupCheck";
import { commandAnswerWords, commandProgress, updateProgress, type ServerCommand } from "@/lib/ops/controlCenter";
import { SERVER_IDLE_STALE_MS, updateAnswerWords } from "@/lib/ops/lessonHealth";
import { readCommand, requestCommand } from "@/components/admin/control/data";
import { readBackups, readFilesBackup, readGdriveConfig } from "./backupData";
import { readServer, readServerUpdate, requestServerUpdate } from "./data";
import { GdriveSetupSheet } from "./GdriveSetupSheet";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

function SubLine({ w, label, actions, note }: { w: LineWords; label: string; actions?: ReactNode; note?: { ok: boolean; text: string } | null }) {
  const tone = w.level === "ok" ? "success" : w.level === "act" ? "danger" : "neutral";
  return (
    <div className="mt-3 border-t border-hec-line/60 pt-3" aria-label={label}>
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={tone}>{w.level === "ok" ? "Checked" : w.level === "act" ? "Needs a look" : "Not yet"}</StatusBadge>
        <span className="font-medium">{w.title}</span>
        <span className="text-sm text-hec-ink-soft">{w.why}</span>
      </div>
      {w.fix ? <p className="mt-1 text-sm"><span className="text-hec-ink-soft">What to do: </span>{w.fix}</p> : null}
      {actions ? <div className="mt-2 flex flex-wrap items-center gap-2">{actions}</div> : null}
      {note ? (
        <p role="status" className={`mt-1.5 text-sm font-medium ${note.ok ? "text-hec-ink" : "text-hec-danger"}`}>{note.text}</p>
      ) : null}
    </div>
  );
}

/** On our own server the GitHub run would copy the hosted project we left: it is not offered. */
const own = onOwnServer();

export function BackupCheck() {
  const qc = useQueryClient();
  const [setupOpen, setSetupOpen] = useState(false);
  const [busy, setBusy] = useState<ServerCommand | "update" | null>(null);
  const [mainNote, setMainNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [gdriveNote, setGdriveNote] = useState<{ ok: boolean; text: string } | null>(null);

  const command = useQuery({
    queryKey: ["control", "command"],
    queryFn: readCommand,
    staleTime: 3_000,
    retry: false,
    refetchInterval: (cq) => (["waiting", "taken"].includes(String(cq.state.data?.state)) ? 5_000 : 60_000),
  });
  const backupJobRecent = !!command.data
    && ["run_backup", "sync_gdrive", "test_backup"].includes(command.data.command)
    && (command.data.state === "waiting" || command.data.state === "taken"
      || (Date.now() - Date.parse(command.data.finishedAt ?? command.data.askedAt)) < 6 * 60_000);

  const q = useQuery({
    queryKey: ["fix-it", "backups"],
    queryFn: readBackups,
    staleTime: backupJobRecent ? 5_000 : 10 * 60_000,
    refetchInterval: backupJobRecent ? 10_000 : false,
    retry: false,
  });
  const files = useQuery({ queryKey: ["fix-it", "files-backup"], queryFn: readFilesBackup, staleTime: 10 * 60_000, retry: false });
  const gdriveConfig = useQuery({ queryKey: ["fix-it", "gdrive-config"], queryFn: readGdriveConfig, staleTime: 60_000, retry: false });
  const server = useQuery({ queryKey: ["fix-it", "server"], queryFn: () => readServer(db), staleTime: 30_000, retry: false });
  const upd = useQuery({
    queryKey: ["fix-it", "server-update"],
    queryFn: () => readServerUpdate(db),
    staleTime: 15_000,
    retry: false,
    refetchInterval: (uq) => (["waiting", "taken"].includes(String(uq.state.data?.state)) ? 15_000 : 120_000),
  });

  if (q.isLoading || q.isError || q.data == null) return null;
  const now = Date.now();
  const cfg = gdriveConfig.data ?? null;
  const w = backupWords(q.data, now);
  const restored = restoreWords(q.data, now);
  const gdriveLine = gdriveWords(q.data, now, gdriveConfig.data !== undefined ? cfg : undefined);
  const filesLine = files.data ? filesWords(files.data, now) : null;

  const srv = server.data?.row ?? null;
  const srvOnline = !!srv && srv.state !== "stopping" && (now - Date.parse(srv.lastSeen)) <= SERVER_IDLE_STALE_MS;
  const srvBusy = srv?.state === "working";
  const hasControl = srv?.detail?.control === true;
  const hasGdriveSupport = srv?.detail?.gdrive === true;
  const cmdOpen = !!command.data && (command.data.state === "waiting" || command.data.state === "taken");
  const updOpen = !!upd.data && (upd.data.state === "waiting" || upd.data.state === "taken");
  const canCommand = srvOnline && !srvBusy && hasControl && !cmdOpen && !updOpen;

  const runServerCmd = async (cmd: ServerCommand, target: "main" | "gdrive") => {
    const setNote = target === "main" ? setMainNote : setGdriveNote;
    setBusy(cmd);
    setNote(null);
    try {
      const ans = commandAnswerWords(await requestCommand(cmd));
      setNote({ ok: ans.ok, text: ans.text });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["control", "command"] }),
        qc.invalidateQueries({ queryKey: ["control", "log"] }),
      ]);
    } catch (e) {
      setNote({ ok: false, text: String((e as Error)?.message ?? e) });
    } finally {
      setBusy(null);
    }
  };

  const askServerUpdate = async () => {
    setBusy("update");
    setGdriveNote(null);
    try {
      const ans = updateAnswerWords(await requestServerUpdate(db));
      setGdriveNote({ ok: ans.ok, text: ans.text });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["fix-it", "server-update"] }),
        qc.invalidateQueries({ queryKey: ["fix-it", "server"] }),
      ]);
    } catch (e) {
      setGdriveNote({ ok: false, text: String((e as Error)?.message ?? e) });
    } finally {
      setBusy(null);
    }
  };

  const progress = commandProgress(command.data, now);
  const updProg = updateProgress(upd.data, now);
  const mainProgress = progress && command.data?.command === "run_backup"
    ? { ok: progress.level !== "act", text: progress.text }
    : mainNote;
  const gdriveProgress = progress && command.data?.command === "sync_gdrive"
    ? { ok: progress.level !== "act", text: progress.text }
    : updProg && !hasGdriveSupport
      ? { ok: updProg.level !== "act", text: updProg.text }
      : gdriveNote;

  const needsServerUpdateForGdrive = srvOnline && hasControl && !hasGdriveSupport;
  const tone = w.level === "ok" ? "success" : w.level === "act" ? "danger" : "neutral";

  return (
    <Surface padding="sm" className="mb-6" role={w.level === "act" || gdriveLine?.level === "act" ? "alert" : "status"} aria-label="Database backup">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={tone}>{w.level === "ok" ? "Backed up" : w.level === "act" ? "Needs a look" : "Not yet"}</StatusBadge>
        <span className="font-medium">{w.title}</span>
        <span className="text-sm text-hec-ink-soft">{w.why}</span>
      </div>
      {w.fix ? <p className="mt-1 text-sm"><span className="text-hec-ink-soft">What to do: </span>{w.fix}</p> : null}
      {w.level === "act" ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {hasControl ? (
            <Button size="sm" variant="outline" disabled={!canCommand || busy !== null} onClick={() => void runServerCmd("run_backup", "main")}>
              {busy === "run_backup" ? <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" /> : <DatabaseBackup aria-hidden="true" className="h-3.5 w-3.5" />}
              {busy === "run_backup" ? "Asking…" : "Back up on lesson server"}
            </Button>
          ) : null}
          {own ? null : (
            <Button size="sm" variant="outline" asChild>
              <a href={w.link?.url ?? BACKUP_BY_HAND_URL} target="_blank" rel="noreferrer">
                <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />{w.link?.label ?? "Make the copy on GitHub"}
              </a>
            </Button>
          )}
          {w.runUrl ? (
            <a className="inline-flex items-center gap-1 text-xs text-hec-ink-soft underline" href={w.runUrl} target="_blank" rel="noreferrer">
              <ExternalLink aria-hidden="true" className="h-3 w-3" />The backup run
            </a>
          ) : null}
        </div>
      ) : null}
      {mainProgress ? (
        <p role="status" className={`mt-1.5 text-sm font-medium ${mainProgress.ok ? "text-hec-ink" : "text-hec-danger"}`}>{mainProgress.text}</p>
      ) : null}

      {restored ? <SubLine w={restored} label="Restore test" /> : null}

      {gdriveLine ? (
        <SubLine
          w={gdriveLine}
          label="Google Drive backup"
          note={gdriveProgress}
          actions={(
            <>
              <Button size="sm" variant={cfg?.configured ? "outline" : "default"} onClick={() => setSetupOpen(true)} disabled={busy !== null}>
                <Settings2 aria-hidden="true" className="h-3.5 w-3.5" />
                {cfg?.configured ? "Drive settings" : "Set up Google Drive"}
              </Button>
              {needsServerUpdateForGdrive ? (
                <Button size="sm" variant="outline" onClick={() => void askServerUpdate()} disabled={srvBusy || updOpen || busy !== null}>
                  {busy === "update" ? <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" /> : <Download aria-hidden="true" className="h-3.5 w-3.5" />}
                  {updOpen ? "Updating server…" : "Update server to enable upload"}
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant={gdriveLine.level === "act" && cfg?.configured ? "default" : "outline"}
                  disabled={!canCommand || busy !== null}
                  onClick={() => void runServerCmd("sync_gdrive", "gdrive")}
                >
                  {busy === "sync_gdrive" ? <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" /> : <CloudUpload aria-hidden="true" className="h-3.5 w-3.5" />}
                  {busy === "sync_gdrive" ? "Asking…" : "Upload to Drive now"}
                </Button>
              )}
              {gdriveLine.level !== "ok" && !own ? (
                <Button size="sm" variant="ghost" asChild>
                  <a href={BACKUP_BY_HAND_URL} target="_blank" rel="noreferrer">
                    <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />Run on GitHub
                  </a>
                </Button>
              ) : null}
            </>
          )}
        />
      ) : null}

      {filesLine ? <SubLine w={filesLine} label="Stored files backup" /> : null}

      <GdriveSetupSheet
        open={setupOpen}
        onOpenChange={setSetupOpen}
        config={cfg}
        canSyncNow={canCommand && !needsServerUpdateForGdrive}
        onSaved={async (_next, uploadNow) => {
          await qc.invalidateQueries({ queryKey: ["fix-it", "gdrive-config"] });
          if (uploadNow) {
            await runServerCmd("sync_gdrive", "gdrive");
          } else {
            setGdriveNote({
              ok: true,
              text: needsServerUpdateForGdrive
                ? "Saved. Press Update server to enable upload, then Upload to Drive now."
                : "Google Drive settings saved. Press Upload to Drive now to send an encrypted copy immediately.",
            });
          }
        }}
      />
    </Surface>
  );
}

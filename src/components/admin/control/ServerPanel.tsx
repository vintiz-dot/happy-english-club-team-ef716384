/**
 * Admin > Control center, the lesson server's card (the Oracle Cloud machine that makes the lesson reports and keeps
 * the backup copy of the database). It checks in every few minutes (ops_server_checkins, with its CPU, memory and
 * disk in detail.vm) and takes its buttons from the database between lessons (ops_server_commands,
 * 20261210010000): the page asks, the server's monitor picks the ask up within a minute when it is not working on a
 * lesson, and a small root helper on the machine does it (scripts/lesson-monitor/control.py, server/control.sh).
 *
 * Only the two that interrupt or replace something ask first (Restart the whole server, Make a fresh backup copy);
 * the rest are refused while a lesson is being worked on, so a press can never stop a report half-way.
 *
 * "Test last night's backup" (12 Dec 2026, owner: "how can i test to see that i can run the site safely if superbase
 * goes down or locks me out?") has its own group, Nightly backup: it acts on the nightly copy, not on the live backup
 * copy above it. Its result shows in Admin > Fix it, under the database backup.
 */
import { useState } from "react";
import { CloudUpload, DatabaseBackup, ExternalLink, Power, RefreshCw, RotateCcw, Server, Settings2, ShieldCheck } from "lucide-react";
import { onOwnServer } from "../../../../supabase/functions/_lib/app-host";
import { StatusBadge, Surface } from "@/components/aurelia";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { LineWords } from "@/lib/ops/backupCheck";
import { updateAnswerWords, versionWhen, type ServerCheckin, type ServerUpdate, type ServerUpdateAnswer } from "@/lib/ops/lessonHealth";
import { standbyWords, type StandbyRow } from "@/lib/ops/standbyCheck";
import {
  COMMAND_TEXT, agoWords, commandAnswerWords, commandProgress, durationWords, levelTone, serverPlace, standbyFixWords, updateProgress,
  type CommandAnswer, type CommandRow, type Gauge, type Level, type ServerCommand, type ServerVitals, type StateWords,
} from "@/lib/ops/controlCenter";
import { CardIcon, ControlRow, Facts, Group, NoteLine, Rings } from "./parts";

export const ORACLE_URL = "https://cloud.oracle.com/compute/instances?region=ap-singapore-1";

type Note = { level: Level | "error"; text: string };
type Where = "monitor" | "backup" | "nightly" | "server";
const WHERE: Record<ServerCommand, Where> = {
  restart_monitor: "monitor",
  restart_backup: "backup",
  fresh_copy: "backup",
  run_backup: "nightly",
  sync_gdrive: "nightly",
  test_backup: "nightly",
  reboot: "server",
};

const STANDBY_DOT: Record<string, string> = { ok: "bg-hec-leaf", wait: "bg-hec-warn", act: "bg-hec-danger", unknown: "bg-hec-line-strong" };

export function ServerPanel({
  row, state, gauges, vitals, command, update, standby, gdrive, gdriveConfigured, dbSilent, now, onCommand, onUpdate, onOpenGdriveSetup,
}: {
  row: ServerCheckin | null | undefined;
  state: StateWords;
  gauges: Gauge[];
  vitals: ServerVitals | null;
  /** The newest button press; undefined before its table is in. */
  command: CommandRow | null | undefined;
  /** The newest "Update the server"; undefined when it could not be read. */
  update: ServerUpdate | null | undefined;
  /** The backup copy's row; undefined before its table is in. */
  standby: { row: StandbyRow | null } | undefined;
  /** Google Drive encrypted copy status line, when backups have been read. */
  gdrive?: LineWords | null;
  /** Whether Google Drive credentials are saved in ops_gdrive_backup_config. */
  gdriveConfigured?: boolean;
  /** The main database is not answering: the buttons go through it, so they wait. */
  dbSilent: boolean;
  now: number;
  onCommand: (c: ServerCommand) => Promise<CommandAnswer>;
  onUpdate: () => Promise<ServerUpdateAnswer>;
  onOpenGdriveSetup?: () => void;
}) {
  // The sheet keeps its command while it fades out, so its words never flash empty.
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirming, setConfirming] = useState<ServerCommand>("reboot");
  const [pressing, setPressing] = useState<ServerCommand | "update" | null>(null);
  const [notes, setNotes] = useState<Partial<Record<Where, Note>>>({});

  const reporting = state.badge === "Running" || state.badge === "Working";
  const working = state.badge === "Working";
  const control = row?.detail && (row.detail as Record<string, unknown>).control === true;
  const commandOpen = !!command && (command.state === "waiting" || command.state === "taken");
  const updateOpen = !!update && (update.state === "waiting" || update.state === "taken");
  const commandsOff = dbSilent || !reporting || working || !control || commandOpen || updateOpen || command === undefined;
  const updateOff = dbSilent || !reporting || working || updateOpen;

  const run = async (c: ServerCommand) => {
    setPressing(c);
    try {
      const w = commandAnswerWords(await onCommand(c));
      setNotes((n) => ({ ...n, [WHERE[c]]: { level: w.ok ? "ok" : "watch", text: w.text } }));
    } catch (e) {
      setNotes((n) => ({ ...n, [WHERE[c]]: { level: "error", text: String((e as Error)?.message ?? e) } }));
    } finally {
      setPressing(null);
    }
  };
  const press = (c: ServerCommand) => {
    setNotes((n) => ({ ...n, [WHERE[c]]: undefined }));
    if (COMMAND_TEXT[c].confirm) { setConfirming(c); setConfirmOpen(true); }
    else void run(c);
  };
  const confirmRun = async () => {
    const c = confirming;
    const w = commandAnswerWords(await onCommand(c)); // a failed request throws: the sheet stays open and says so
    setNotes((n) => ({ ...n, [WHERE[c]]: { level: w.ok ? "ok" : "watch", text: w.text } }));
  };
  const pressUpdate = async () => {
    setPressing("update");
    setNotes((n) => ({ ...n, monitor: undefined }));
    try {
      const w = updateAnswerWords(await onUpdate());
      setNotes((n) => ({ ...n, monitor: { level: w.ok ? "ok" : "watch", text: w.text } }));
    } catch (e) {
      setNotes((n) => ({ ...n, monitor: { level: "error", text: String((e as Error)?.message ?? e) } }));
    } finally {
      setPressing(null);
    }
  };

  const progress = commandProgress(command, now);
  const progressAt: Where | null = command && progress && command.command in WHERE ? WHERE[command.command as ServerCommand] : null;
  const upd = updateProgress(update, now);
  const sb = standby ? standbyWords(standby.row, now) : null;
  const sbFix = sb ? standbyFixWords(sb.level) : null;

  const offWhy = dbSilent
    ? "Its buttons go through the main database, so they wait until it answers again."
    : !row
    ? null
    : !reporting
      ? null // the state line above says why
      : working
        ? "The buttons wait until the server finishes the lesson it is working on."
        : updateOpen
          ? "The buttons wait until the update is done."
          : !control && command !== undefined
            ? "The other buttons start working after one update: press Update the server first, between lessons."
            : null;

  const footer = (where: Where, extra?: Note | null) => {
    const lines: Note[] = [];
    if (where === "monitor" && upd) lines.push({ level: upd.level, text: upd.text });
    if (progress && progressAt === where) lines.push({ level: progress.level, text: progress.text });
    if (extra) lines.push(extra);
    const n = notes[where];
    if (n) lines.push(n);
    return lines.length ? <div className="space-y-1">{lines.map((l, i) => <NoteLine key={i} level={l.level} text={l.text} />)}</div> : null;
  };

  const button = (c: ServerCommand, label: string, Icon: typeof RotateCcw, danger = false) => (
    <Button
      size="sm" variant="outline"
      className={cn(danger && "border-hec-danger/40 text-hec-danger hover:bg-hec-danger-tint hover:text-hec-danger")}
      onClick={() => press(c)} disabled={commandsOff || pressing !== null} aria-busy={pressing === c || undefined}
      aria-label={COMMAND_TEXT[c].label}
    >
      <Icon aria-hidden="true" className="h-4 w-4" />{pressing === c ? "Asking…" : label}
    </Button>
  );

  const upFor = vitals?.upS != null ? `${durationWords(vitals.upS)}` : "After its next update";
  const versionAt = row ? versionWhen(row.version, now) : "";

  return (
    <Surface as="section" aria-label="Lesson server" className="flex flex-col gap-6">
      <header className="flex items-start gap-3">
        <CardIcon><Server className="h-5 w-5" /></CardIcon>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-display text-hec-h2 font-medium leading-tight">Lesson server</h2>
            <StatusBadge tone={levelTone(state.level)}>{state.badge}</StatusBadge>
          </div>
          <p className="text-hec-caption text-hec-ink-soft">{serverPlace(vitals)}</p>
        </div>
      </header>

      <div role={state.level === "act" ? "alert" : "status"} className="space-y-1">
        <p className="text-hec-h3 font-semibold leading-snug">{state.title}</p>
        {state.why ? <p className="text-hec-small text-hec-ink-soft">{state.why}</p> : null}
      </div>

      <Rings gauges={gauges} />

      <Facts
        label="About the lesson server"
        rows={[
          { label: "Running without a restart for", value: upFor },
          { label: "Last checked in", value: row ? agoWords(row.lastSeen, now) || "Not known" : "Never" },
          { label: "Its version", value: row ? (versionAt ? `From ${versionAt}` : "An older one") : "Not known" },
        ]}
      />

      {offWhy ? <p className="text-hec-small text-hec-ink-soft">{offWhy}</p> : null}

      <Group title="Lesson reports" footer={footer("monitor")}>
        <ControlRow label="Update the server" description="Installs the newest version between lessons. Lessons are not interrupted.">
          <Button size="sm" variant="outline" onClick={pressUpdate} disabled={updateOff || pressing !== null} aria-busy={pressing === "update" || undefined}>
            <RefreshCw aria-hidden="true" className="h-4 w-4" />{pressing === "update" ? "Asking…" : "Update"}
          </Button>
        </ControlRow>
        <ControlRow label={COMMAND_TEXT.restart_monitor.label} description={COMMAND_TEXT.restart_monitor.description}>
          {button("restart_monitor", "Restart", RotateCcw)}
        </ControlRow>
      </Group>

      {/* Not on our own server: that copy follows the hosted project we left, so it says nothing true about ours. */}
      {onOwnServer() ? null : <Group title="Backup copy of the database" footer={footer("backup", sbFix ? { level: "act", text: sbFix } : null)}>
        {sb ? (
          <div className="flex items-start gap-3 px-4 py-3" role={sb.level === "act" ? "alert" : "status"}>
            <span aria-hidden="true" className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", STANDBY_DOT[sb.level] ?? STANDBY_DOT.unknown)} />
            <div className="min-w-0">
              <p className="text-hec-small font-medium">{sb.title}</p>
              <p className="text-hec-caption text-hec-ink-soft">{sb.why}</p>
            </div>
          </div>
        ) : null}
        <ControlRow label={COMMAND_TEXT.restart_backup.label} description={COMMAND_TEXT.restart_backup.description}>
          {button("restart_backup", "Restart", RotateCcw)}
        </ControlRow>
        <ControlRow label={COMMAND_TEXT.fresh_copy.label} description={COMMAND_TEXT.fresh_copy.description}>
          {button("fresh_copy", "Make a copy…", DatabaseBackup)}
        </ControlRow>
      </Group>}

      <Group title="Nightly backup" footer={footer("nightly")}>
        {gdrive ? (
          <div className="flex items-start gap-3 px-4 py-3" role={gdrive.level === "act" ? "alert" : "status"}>
            <span aria-hidden="true" className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", STANDBY_DOT[gdrive.level] ?? STANDBY_DOT.unknown)} />
            <div className="min-w-0 space-y-0.5">
              <p className="text-hec-small font-medium">{gdrive.title}</p>
              <p className="text-hec-caption text-hec-ink-soft">{gdrive.why}</p>
            </div>
          </div>
        ) : null}
        <ControlRow label={COMMAND_TEXT.run_backup.label} description={COMMAND_TEXT.run_backup.description}>
          {button("run_backup", "Back up now", DatabaseBackup)}
        </ControlRow>
        <ControlRow label={COMMAND_TEXT.sync_gdrive.label} description={COMMAND_TEXT.sync_gdrive.description}>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenGdriveSetup ? (
              <Button size="sm" variant="outline" onClick={onOpenGdriveSetup} disabled={dbSilent}>
                <Settings2 aria-hidden="true" className="h-4 w-4" />
                {gdriveConfigured ? "Drive settings" : "Set up Drive"}
              </Button>
            ) : null}
            {button("sync_gdrive", "Upload to Drive", CloudUpload)}
          </div>
        </ControlRow>
        <ControlRow label={COMMAND_TEXT.test_backup.label} description={COMMAND_TEXT.test_backup.description}>
          {button("test_backup", "Test now", ShieldCheck)}
        </ControlRow>
      </Group>

      <Group title="The whole machine" footer={footer("server")}>
        <ControlRow label={COMMAND_TEXT.reboot.label} description={COMMAND_TEXT.reboot.description}>
          {button("reboot", "Restart…", Power, true)}
        </ControlRow>
        <ControlRow label="Oracle Cloud" description="When the server does not answer at all: Compute, Instances, the lesson server, Reboot.">
          <Button asChild size="sm" variant="outline">
            <a href={ORACLE_URL} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" className="h-4 w-4" />Open Oracle Cloud</a>
          </Button>
        </ControlRow>
      </Group>

      <ConfirmDestructiveDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={COMMAND_TEXT[confirming].confirmTitle}
        description={COMMAND_TEXT[confirming].confirmBody}
        keepLabel="Not now"
        actionLabel={COMMAND_TEXT[confirming].confirmAction}
        busyLabel={COMMAND_TEXT[confirming].busy}
        tone={COMMAND_TEXT[confirming].tone}
        onConfirm={confirmRun}
      />
    </Surface>
  );
}

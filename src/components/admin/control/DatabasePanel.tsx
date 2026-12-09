/**
 * Admin > Control center, the main database's card (Supabase). What it shows comes from two places: the database's
 * own figures (ops_db_vitals, every 20 s, timed in the browser) and Supabase's view of it (ops-control: running or
 * restarting, each service, the server's memory). Its one button restarts it; the sheets that ask first (the whole
 * app is offline for about 4 minutes; a second time while a lesson is recording) are the page's, because the line at
 * the top of the page offers the same restart when the database needs it.
 */
import { Database, ExternalLink, RotateCcw, Settings2 } from "lucide-react";
import { StatusBadge, Surface } from "@/components/aurelia";
import { Button } from "@/components/ui/button";
import { RESTART_URL } from "@/lib/ops/dbMemoryCheck";
import { whenWords, type BackupRow, type BackupWords } from "@/lib/ops/backupCheck";
import {
  DB_RESTART_TEXT, SLOW_MS, bytesWords, databasePlace, lessonNowWords, levelTone, runningForWords, setupWords,
  type DbVitals, type Gauge, type StateWords,
} from "@/lib/ops/controlCenter";
import type { ViewRead } from "./data";
import { CardIcon, ControlRow, Facts, Group, NoteLine, Rings, Services, Spark } from "./parts";

const PROJECT_URL = "https://supabase.com/dashboard/project/aswgmbefikhsnhogtryv";

export type RestartNote = { level: "ok" | "watch" | "act" | "error"; text: string };

export function DatabasePanel({
  state, gauges, pings, silent, vitals, vitalsNote, view, backup, backupRows, now, restartNote, onAskRestart, onSetup,
}: {
  state: StateWords;
  gauges: Gauge[];
  pings: number[];
  /** Its last read did not answer. */
  silent: boolean;
  vitals: DbVitals | null;
  /** A line when the database's own figures cannot be shown (not installed yet, or refused). */
  vitalsNote: string | null;
  view: ViewRead | undefined;
  backup: BackupWords | null;
  backupRows: BackupRow[] | null;
  now: number;
  /** How the last restart press went. */
  restartNote: RestartNote | null;
  /** Opens the page's "Restart the database?" sheet. */
  onAskRestart: () => void;
  onSetup: () => void;
}) {
  const v = view?.kind === "view" ? view.view : null;
  const setup = setupWords(v);
  const canRestartHere = !!v?.mgmt;
  const restarting = state.badge === "Restarting";

  const lastGood = (backupRows ?? []).find((r) => r.ok) ?? null;
  const backupFact = !backup
    ? "Not known"
    : backup.level === "act"
      ? <span className="text-hec-danger">{backup.title}</span>
      : lastGood
        ? `${whenWords(lastGood.at, now).replace(/^./, (c) => c.toUpperCase())}${lastGood.bytes ? `, ${bytesWords(lastGood.bytes)}` : ""}`
        : backup.title;

  const viewLine = (() => {
    if (!view) return null;
    switch (view.kind) {
      case "missing": return "Supabase's own view starts a few minutes after this page's update goes in.";
      case "db_silent": return "Supabase's own view needs the database to check who you are, and it is not answering. The Set up steps make it work even then.";
      case "signed_out": return "You were signed out. Sign in again to see Supabase's own view.";
      case "no_answer": return "Supabase did not answer this minute. The page tries again by itself.";
      case "error": return view.text;
      default: return null;
    }
  })();

  return (
    <Surface as="section" aria-label="Main database" className="flex flex-col gap-6">
      <header className="flex items-start gap-3">
        <CardIcon><Database className="h-5 w-5" /></CardIcon>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-display text-hec-h2 font-medium leading-tight">Main database</h2>
            <StatusBadge tone={levelTone(state.level)} icon={restarting ? RotateCcw : undefined}>{state.badge}</StatusBadge>
          </div>
          <p className="text-hec-caption text-hec-ink-soft">{databasePlace(v)}</p>
        </div>
      </header>

      <div role={state.level === "act" ? "alert" : "status"} className="space-y-1">
        <p className="text-hec-h3 font-semibold leading-snug">{state.title}</p>
        {state.why ? <p className="text-hec-small text-hec-ink-soft">{state.why}</p> : null}
        {vitalsNote ? <p className="text-hec-small text-hec-ink-soft">{vitalsNote}</p> : null}
      </div>

      <Rings gauges={gauges} />

      <Spark pings={pings} label="How fast it answers" slowMs={SLOW_MS} silent={silent} />

      {v?.services?.length ? <Services list={v.services} /> : null}
      {viewLine ? <p className="text-hec-caption text-hec-ink-soft">{viewLine}</p> : null}

      <Facts
        label="About the main database"
        rows={[
          { label: "Running since its last restart", value: runningForWords(vitals?.startedAt, now) },
          { label: "Lessons using it now", value: lessonNowWords(vitals) },
          { label: "Nightly backup", value: backupFact },
          {
            label: "Restart button",
            value: setup.ready ? setup.text : (
              <span className="inline-flex flex-wrap items-center justify-end gap-x-2">
                <span className={v ? "text-hec-warn" : undefined}>{setup.text}</span>
                {v ? <button type="button" onClick={onSetup} className="font-medium text-hec-ink underline underline-offset-2">Set up</button> : null}
              </span>
            ),
          },
        ]}
      />

      <Group title="Controls" footer={restartNote ? <NoteLine level={restartNote.level} text={restartNote.text} /> : null}>
        <ControlRow label={DB_RESTART_TEXT.label} description={DB_RESTART_TEXT.description}>
          {canRestartHere ? (
            <Button size="sm" variant="outline" className="border-hec-danger/40 text-hec-danger hover:bg-hec-danger-tint hover:text-hec-danger"
              onClick={onAskRestart} disabled={restarting} aria-label={DB_RESTART_TEXT.label}>
              <RotateCcw aria-hidden="true" className="h-4 w-4" />{restarting ? "Restarting…" : "Restart…"}
            </Button>
          ) : (
            <Button asChild size="sm" variant="outline">
              <a href={RESTART_URL} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" className="h-4 w-4" />Restart in Supabase</a>
            </Button>
          )}
        </ControlRow>
        {!setup.ready && v ? (
          <ControlRow label="Restart from this page" description="Two settings in Supabase, added once. Then the button above works here, even while the database is frozen.">
            <Button size="sm" variant="outline" onClick={onSetup}><Settings2 aria-hidden="true" className="h-4 w-4" />Set up</Button>
          </ControlRow>
        ) : null}
        <ControlRow label="Supabase" description="Its own pages: logs, settings, the SQL editor.">
          <Button asChild size="sm" variant="outline">
            <a href={PROJECT_URL} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" className="h-4 w-4" />Open Supabase</a>
          </Button>
        </ControlRow>
      </Group>

    </Surface>
  );
}

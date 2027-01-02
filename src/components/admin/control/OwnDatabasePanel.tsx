/**
 * Admin > Control center, the main database's card on our own server. Everything on it is measured: the database's own
 * figures (ops_db_vitals, timed in the browser), the newest hourly copy as the file store holds it, the nightly copy
 * and its restore test (ops_backups). No button: nothing here can restart the database, and nothing links to the
 * hosted project the app left on 1 Jan 2027. The words are in src/lib/ops/ownServer.ts.
 */
import { Database } from "lucide-react";
import type { ReactNode } from "react";
import { StatusBadge, Surface } from "@/components/aurelia";
import { newestTested, restoreWords, testedAt, whenWords, type BackupRow } from "@/lib/ops/backupCheck";
import { SLOW_MS, bytesWords, lessonNowWords, levelTone, runningForWords, type DbVitals, type Level, type StateWords } from "@/lib/ops/controlCenter";
import { hourlyWords, type HourlyCopy } from "@/lib/ops/ownServer";
import { CardIcon, Facts, Spark } from "./parts";

const cap = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

function Toned({ level, children }: { level: Level; children: ReactNode }) {
  const tone = level === "act" ? "text-hec-danger" : level === "watch" ? "text-hec-warn" : undefined;
  return <span className={tone} data-level={level}>{children}</span>;
}

export function OwnDatabasePanel({ state, pings, silent, vitals, vitalsNote, hourly, backupRows, now }: {
  state: StateWords;
  pings: number[];
  /** Its last read did not answer. */
  silent: boolean;
  vitals: DbVitals | null;
  /** A line when the database's own figures cannot be shown (not installed yet, or refused). */
  vitalsNote: string | null;
  hourly: HourlyCopy;
  /** ops_backups, newest first; null while it is read or when it cannot be. */
  backupRows: BackupRow[] | null;
  now: number;
}) {
  const hour = hourlyWords(hourly, now);
  const lastGood = backupRows?.find((r) => r.ok) ?? null;
  const nightly = !backupRows
    ? "Not known"
    : lastGood
      ? `${cap(whenWords(lastGood.at, now))}${lastGood.bytes ? `, ${bytesWords(lastGood.bytes)}` : ""}`
      : <Toned level="act">No backup seen</Toned>;
  const tested = backupRows ? newestTested(backupRows) : null;
  const test = backupRows ? restoreWords(backupRows, now) : null;
  const restore = !backupRows
    ? "Not known"
    : tested && test
      ? <Toned level={test.level}>{`${test.level === "ok" ? "Passed" : test.title}, ${whenWords(testedAt(tested), now)}`}</Toned>
      : "No test seen";

  return (
    <Surface as="section" aria-label="Main database" className="flex flex-col gap-6">
      <header className="flex items-start gap-3">
        <CardIcon><Database className="h-5 w-5" /></CardIcon>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-display text-hec-h2 font-medium leading-tight">Main database</h2>
            <StatusBadge tone={levelTone(state.level)}>{state.badge}</StatusBadge>
          </div>
          <p className="text-hec-caption text-hec-ink-soft">Our own server, the same machine as the lesson server</p>
        </div>
      </header>

      <div role={state.level === "act" ? "alert" : "status"} className="space-y-1">
        <p className="text-hec-h3 font-semibold leading-snug">{state.title}</p>
        {state.why ? <p className="text-hec-small text-hec-ink-soft">{state.why}</p> : null}
        {vitalsNote ? <p className="text-hec-small text-hec-ink-soft">{vitalsNote}</p> : null}
      </div>

      <Spark pings={pings} label="How fast it answers" slowMs={SLOW_MS} silent={silent} />

      <Facts
        label="About the main database"
        rows={[
          { label: "Hourly backup", value: <Toned level={hour.level}>{hour.figure}</Toned> },
          { label: "Nightly backup", value: nightly },
          { label: "Last restore test", value: restore },
          { label: "Lessons using it now", value: lessonNowWords(vitals) },
          { label: "Size", value: vitals ? bytesWords(vitals.sizeBytes) : "Not known" },
          { label: "Connections", value: vitals ? `${vitals.connections} of ${vitals.maxConnections}` : "Not known" },
          { label: "Running for", value: runningForWords(vitals?.startedAt, now) },
        ]}
      />
    </Surface>
  );
}

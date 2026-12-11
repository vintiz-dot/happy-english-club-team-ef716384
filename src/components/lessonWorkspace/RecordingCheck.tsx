import { Section, StatusBadge, type HeadingLevel } from "@/components/aurelia";
import { LEVEL_WORD, type CheckLevel, type RecordingHealth } from "@/lib/recordingHealth";

/**
 * "Recording check": the one verdict on a lesson's recording (Ready, Warning, Not ready) and the checks behind it,
 * each with what was found and what to do before the next lesson (src/lib/recordingHealth.ts; owner, 11 Dec 2026,
 * the outside review: recording health first). Shown only where the report was read; the Microphones panel below
 * keeps the engine's own figures.
 */
export interface RecordingCheckProps {
  health: RecordingHealth | null;
  loading?: boolean;
  headingAs?: HeadingLevel;
  divided?: boolean;
  className?: string;
}

const TONE: Record<CheckLevel, "success" | "warn" | "danger" | "neutral"> = {
  ready: "success", warning: "warn", not_ready: "danger", unknown: "neutral",
};
const PANEL: Record<"ready" | "warning" | "not_ready", string> = {
  ready: "border-hec-line bg-hec-surface text-hec-ink",
  warning: "border-hec-warn/40 bg-hec-warn-tint text-hec-warn",
  not_ready: "border-hec-danger/40 bg-hec-danger-tint text-hec-danger",
};

export function RecordingCheck({ health, loading, headingAs = "h3", divided = true, className }: RecordingCheckProps) {
  if (!health && !loading) return null;
  return (
    <Section title="Recording check" as={headingAs} size="md" divided={divided} className={className}
      description="Whether everything the naming of children needs was recorded in this lesson. Judged from the report and the recording's own records.">
      {!health ? (
        <p className="text-hec-small text-hec-ink-soft" role="status">Checking the recording…</p>
      ) : (
        <div className="space-y-4">
          <p role={health.level === "ready" ? "status" : "alert"}
            className={`rounded-hec-md border p-3 text-hec-small font-semibold ${PANEL[health.level]}`}>
            {health.headline}
          </p>
          <ul className="divide-y divide-hec-line" aria-label="What was checked">
            {health.checks.map((c) => (
              <li key={c.id} className="flex min-w-0 flex-wrap items-start gap-x-3 gap-y-1 py-2.5">
                <span className="min-w-0 text-hec-body font-medium text-hec-ink">{c.title}</span>
                <StatusBadge tone={TONE[c.level]}>{LEVEL_WORD[c.level]}</StatusBadge>
                <span className="min-w-0 basis-full text-hec-small text-hec-ink-soft">
                  {c.found}{c.todo ? <> <span className="text-hec-ink">{c.todo}</span></> : null}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Section>
  );
}

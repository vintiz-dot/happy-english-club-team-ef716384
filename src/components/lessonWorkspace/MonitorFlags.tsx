import { Flag, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmptyState, Section, type HeadingLevel } from "@/components/aurelia";
import { FOCUS } from "@/components/aurelia/shared";
import { WORDING, mmss } from "@/lib/lessonMonitor";
import type { MonitorView } from "@/lib/lessonWorkspace";
import type { MonitorAccess } from "@/hooks/useLessonWorkspace";
import { MonitorNotice } from "./speakerKinds";

/**
 * What the monitor noticed: its own notes and its flags, each with the moment it points at. The text is
 * the report's; the screen only adds a short word for the flag kinds it knows, and plays a moment when
 * audio can be played.
 */
export interface MonitorFlagsProps {
  view: MonitorView | null;
  access: MonitorAccess;
  canSeek: boolean;
  onSeek: (t: number) => void;
  /** Default "What the monitor noticed". */
  title?: string;
  headingAs?: HeadingLevel;
  divided?: boolean;
  className?: string;
}

const KIND_WORDS: Record<string, string> = {
  room_quiet: "Quiet room",
  targets_not_written: "Target words",
  room_missing: "Microphone missing",
  teacher_missing: "Microphone missing",
  teacher_mic_loud: "Microphone level",
  recorder_gap: "Recorder gap",
};

export function TimeLink({ t, canSeek, onSeek }: { t: number; canSeek: boolean; onSeek: (t: number) => void }) {
  if (!canSeek) return <span className="tabular-nums text-hec-ink-soft">{mmss(t)}</span>;
  return (
    <button type="button" onClick={() => onSeek(t)} aria-label={`Play from ${mmss(t)}`}
      className={cn("inline-flex min-h-hec-target items-center rounded-hec-sm px-1 tabular-nums text-hec-brass hover:underline", FOCUS)}>
      {mmss(t)}
    </button>
  );
}

export function MonitorFlags({ view, access, canSeek, onSeek, title = "What the monitor noticed", headingAs = "h3", divided = true, className }: MonitorFlagsProps) {
  if (access !== "visible") {
    return (
      <Section title={title} as={headingAs} size="md" divided={divided} className={className}>
        <MonitorNotice access={access} what="notes and flags" />
      </Section>
    );
  }
  if (!view || view.status === "refused") return null;
  const none = !view.notes.length && !view.flags.length;
  return (
    <Section title={title} as={headingAs} size="md" divided={divided} className={className}
      description="Written by the computer. It can be wrong; nothing here is a judgement of a child.">
      {none ? (
        <EmptyState compact kind="none" title="Nothing noted" body="The report has no notes or flags for this lesson." />
      ) : (
        <div className="space-y-4">
          {view.notes.length ? (
            <ul className="list-disc space-y-1 pl-5 text-hec-small text-hec-ink-soft" aria-label="Notes">
              {view.notes.map((n, i) => <li key={i}>{n}</li>)}
            </ul>
          ) : null}
          {view.flags.length ? (
            <ul className="space-y-2" aria-label="Flags">
              {view.flags.map((f, i) => (
                <li key={i} className="flex min-w-0 items-start gap-2 text-hec-small text-hec-ink">
                  {KIND_WORDS[f.kind]
                    ? <TriangleAlert aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-hec-warn" />
                    : <Flag aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-hec-ink-soft" />}
                  <span className="min-w-0 flex-1">
                    {KIND_WORDS[f.kind] ? <span className="font-medium">{KIND_WORDS[f.kind]}: </span> : null}
                    {f.text}
                    {f.t !== null ? <> <TimeLink t={f.t} canSeek={canSeek} onSeek={onSeek} /></> : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
      {view.uncertainCount > 0 ? (
        <p className="mt-3 text-hec-caption text-hec-ink-soft">
          {view.uncertainCount} line{view.uncertainCount === 1 ? "" : "s"} marked unsure: {WORDING.uncertainLine.toLowerCase()}
        </p>
      ) : null}
    </Section>
  );
}

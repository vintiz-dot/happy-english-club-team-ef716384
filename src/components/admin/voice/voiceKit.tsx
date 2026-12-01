/**
 * Small shared pieces of Admin > Voices (Aurelia VOICE, 29 Nov 2026). Presentation only: every figure comes
 * from src/lib/voiceAdmin.ts readers over lesson_monitor_voice_overview(). A rate is only ever written with its
 * sample; below the code's own minimum (VOICE_RULES.fewAnswers) it is a shortfall in words, never a percentage.
 */
import * as React from "react";
import { ChevronDown, CircleCheck, CircleDashed, Clock, Database, FileCode, type LucideIcon } from "lucide-react";
import { FOCUS, StatusBadge, type Tone } from "@/components/aurelia";
import { Disclosure, useMotionLevel } from "@/components/fx";
import { dayjs } from "@/lib/date";
import { cn } from "@/lib/utils";
import { VOICE_SECTIONS, ageWords, type Gate, type SectionDiagnostic, type VoiceSectionId } from "@/lib/voiceAdmin";

/** The figure for a Stat or a cell: "4.2%", or why there is none. */
export function gateText(g: Gate): string {
  if (g.kind === "rate") return `${g.pct.toFixed(1)}%`;
  if (g.kind === "too-few") return "Not enough answers yet";
  return "No answers yet";
}

/** The same for a Stat, whose figure never wraps: short words, the full sentence goes in gateSample. */
export function gateFigure(g: Gate): string {
  if (g.kind === "rate") return `${g.pct.toFixed(1)}%`;
  if (g.kind === "too-few") return "Not enough yet";
  return "None yet";
}

/** The sample beside a rate: "6 of 156 groups named", "12 of the 30 answers needed", "no answers". */
export function gateSample(g: Gate, noun: string): string {
  if (g.kind === "rate") return `${g.num.toLocaleString("en-US")} of ${g.n.toLocaleString("en-US")} ${noun}`;
  if (g.kind === "too-few") return `${g.n.toLocaleString("en-US")} of the ${g.need} ${noun} needed`;
  return `no ${noun}`;
}

/** "28 Nov 2026, 09:00", or null for no time. */
export function when(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = dayjs(iso);
  return d.isValid() ? d.format("D MMM YYYY, HH:mm") : null;
}

/** "28 Nov 2026", or null. */
export function day(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = dayjs(iso);
  return d.isValid() ? d.format("D MMM YYYY") : null;
}

/** Seconds as the data gives them, rounded to whole seconds: "1,234 s". */
export function secs(s: number | null | undefined): string {
  if (s === null || s === undefined || !Number.isFinite(s)) return "–";
  return `${Math.round(s).toLocaleString("en-US")} s`;
}

/** A plain count with thousands separators. */
export function count(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "–";
  return n.toLocaleString("en-US");
}

/** One quiet sentence under a region: a caveat, a definition, where a figure comes from. */
export function Note({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={["max-w-prose text-hec-small text-hec-ink-soft", className].filter(Boolean).join(" ")}>{children}</p>;
}

// ------------------------------------------------------------------ Aurelia C1 LI: anchors and what a region rests on

/** The anchor a region carries (VOICE_SECTIONS), for the section links and a shared `#voice-models` link. */
export function anchorOf(id: VoiceSectionId): string {
  return VOICE_SECTIONS.find((s) => s.id === id)?.anchor ?? `voice-${id}`;
}

/** A region that the links jump to: focusable (so focus can follow the jump), clear of the sticky header. */
export const ANCHOR_CLASS = "scroll-mt-24 focus:outline-none";

/** Each state with its own icon AND word (never colour alone). */
export const DIAGNOSTIC_STATE: Record<SectionDiagnostic["state"], { word: string; tone: Tone; icon: LucideIcon }> = {
  missing: { word: "Not reported", tone: "neutral", icon: CircleDashed },
  stale: { word: "Out of date", tone: "warn", icon: Clock },
  populated: { word: "Up to date", tone: "neutral", icon: CircleCheck },
  // C2 (R5 Minor 11): the engine has not run for a week; neutral, never "out of date" by itself.
  quiet: { word: "No recent run", tone: "neutral", icon: Clock },
  live: { word: "Counted live", tone: "neutral", icon: Database },
  // C4 (R7): short enough for a region tile on one line ("From the code" wrapped); the region holds no figures.
  static: { word: "No figures", tone: "neutral", icon: FileCode },
};

/**
 * The state a region's link and facts show: DIAGNOSTIC_STATE, except a live region whose published part is out of
 * date (Enrolment: the consent list is live, the seconds of voice on file are not), which says so in the warn tone.
 * C4 (R7 Minor 8): "Partly out of date", short enough for a tile; the region's facts say which part.
 */
export function diagnosticState(d: SectionDiagnostic): { word: string; tone: Tone; icon: LucideIcon } {
  if (d.state === "live" && d.published?.stale) return { word: "Partly out of date", tone: "warn", icon: Clock };
  return DIAGNOSTIC_STATE[d.state];
}

/**
 * What the page's figures rest on, said ONCE under the page header (C2, R5 Minor 10: it was repeated under every
 * region). Each region's facts keep to its state, its sample and its age.
 */
export const BASIS_NOTE =
  "Reliability, Verification and Models are classroom validation: teachers' answers to voice groups in recorded lessons. Enrolment and Health are counts the lesson monitor and the database keep, not a benchmark. No synthetic benchmark is published to this page.";

/**
 * One thing a press away on this page ("What these figures are", "Details for the developer"), on the kit's Disclosure
 * (grid rows, `tab` duration, instant at motion level "off"; the chevron turns only while motion is on). Admin's own,
 * so the page no longer borrows a lesson workspace part for it (Aurelia C6, R9 Minor 10). Nothing when there is no text.
 */
export function VoiceDisclosure({ label, text, className }: { label: string; text: string | null | undefined; className?: string }) {
  const [open, setOpen] = React.useState(false);
  const id = React.useId();
  const level = useMotionLevel();
  if (!text) return null;
  return (
    <div className={cn("min-w-0", className)}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}
        className={cn("inline-flex min-h-hec-target items-center gap-1 rounded-hec-md px-1 text-hec-small font-medium text-hec-ink underline-offset-4 hover:underline", FOCUS)}>
        <ChevronDown aria-hidden="true"
          className={cn("h-4 w-4 shrink-0", level !== "off" && "transition-transform duration-hec-tab ease-hec motion-reduce:transition-none", open && "rotate-180")} />
        {label}
      </button>
      <Disclosure id={id} open={open}>
        <p className="mt-1 whitespace-pre-wrap break-words rounded-hec-sm bg-hec-sunken px-3 py-2 text-hec-caption text-hec-ink-soft">{text}</p>
      </Disclosure>
    </div>
  );
}

/** "N hours" or "N days" for a freshness rule. */
function ruleWords(h: number): string {
  return h % 24 === 0 && h >= 48 ? `${h / 24} days` : `${h} hours`;
}

/**
 * When a region's figures were made, as an AGE (the page header already gives the publish time once, C2 Minor 10).
 * The engine's last run, which is not the publish time, keeps its date.
 */
function updatedWords(d: SectionDiagnostic): string {
  if (d.state === "live") {
    const p = d.published;
    if (!p) return "Counted by the database each time this page is read.";
    const age = ageWords(p.ageHours);
    const seconds = !p.at ? "The seconds of voice on file are not published yet."
      : !p.inSnapshot ? `The seconds of voice on file are not in the figures published ${age ?? "at an unknown time"}.`
        : `The seconds of voice on file were published ${age ?? "at an unknown time"}${p.stale ? ", out of date" : ""}.`;
    return `Consent counted by the database each time this page is read. ${seconds}`;
  }
  if (d.state === "static") return "Changes only when the page's code does.";
  if (!d.updatedAt || !when(d.updatedAt)) return "Never: nothing has been published yet.";
  const age = ageWords(d.ageHours);
  // A snapshot exists but this part is not in it: say that, never as if the part were updated then.
  if (d.state === "missing") return `Not in the figures published ${age ?? "at an unknown time"}.`;
  if (d.state === "quiet") return `The engine last ran ${when(d.updatedAt)}, ${age ?? "at an unknown time"}. That is not out of date by itself: a week with no recorded lesson has nothing to process.`;
  const rule = d.staleAfterHours !== null ? ruleWords(d.staleAfterHours) : null;
  const by = d.source === "published" ? "Published by the lesson monitor" : "Made";
  return `${by} ${age ?? "at an unknown time"}${rule ? `. Out of date after ${rule}.` : "."}`;
}

/**
 * Under a region's heading: its state (missing / out of date / up to date / quiet / live / from the code), the
 * sample its figures rest on, and how old they are (C2: what the page's figures rest on is said once, at the top).
 */
export function SectionFacts({ d, showState = true }: {
  d: SectionDiagnostic | undefined;
  /** Off where the region's own verdict already says the state (Region 1's badge): said once, not twice. */
  showState?: boolean;
}) {
  if (!d) return null;
  const s = diagnosticState(d);
  return (
    <dl className={cn("mb-6 grid min-w-0 gap-x-8 gap-y-3 border-y border-hec-line py-3 sm:grid-cols-2", showState ? "xl:grid-cols-3" : "xl:grid-cols-2")}>
      {showState ? (
        <div className="min-w-0">
          <dt className="text-hec-caption text-hec-ink-soft">State of these figures</dt>
          <dd className="mt-1"><StatusBadge tone={s.tone} icon={s.icon}>{s.word}</StatusBadge></dd>
        </div>
      ) : null}
      <div className="min-w-0">
        <dt className="text-hec-caption text-hec-ink-soft">Sample</dt>
        <dd className="text-hec-small text-hec-ink">{d.sample ?? (d.state === "static" ? "None: this region holds no figures." : "None published")}</dd>
      </div>
      <div className="min-w-0">
        <dt className="text-hec-caption text-hec-ink-soft">Last update</dt>
        <dd className="text-hec-small text-hec-ink">{updatedWords(d)}</dd>
      </div>
    </dl>
  );
}

/** A term and its one-line definition, in a list of definitions. */
export function Definition({ term, children }: { term: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-hec-small font-medium text-hec-ink">{term}</dt>
      <dd className="text-hec-small text-hec-ink-soft">{children}</dd>
    </div>
  );
}

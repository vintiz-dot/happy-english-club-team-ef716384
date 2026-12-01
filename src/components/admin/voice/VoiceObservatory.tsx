/**
 * Admin > Voices, "The Voice Observatory" (Aurelia VOICE, 29 Nov 2026). The page frame and its four states; the
 * six regions are their own files. Presentation only: VoicesTab owns the one read
 * (lesson_monitor_voice_overview, admin only) and hands it in. Nothing here writes, and nothing here is
 * rendered for anyone but an administrator.
 */
import { useEffect, useMemo, useRef } from "react";
import { Clock, RefreshCw } from "lucide-react";
import { ErrorState, FOCUS, Page, PageHeader, SkeletonCard, SkeletonRows, SkeletonText, StatusBadge } from "@/components/aurelia";
import { useMotionLevel } from "@/components/fx";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { VOICE_RULES, VOICE_SECTIONS, sectionDiagnostics, snapshotAge, type Overview, type VoiceSectionId } from "@/lib/voiceAdmin";
import { EnrolmentSection } from "./EnrolmentSection";
import { HealthSection } from "./HealthSection";
import { ModelsSection } from "./ModelsSection";
import { PrivacySection } from "./PrivacySection";
import { ReliabilitySection } from "./ReliabilitySection";
import { VerificationSection } from "./VerificationSection";
import { BackToRegions, VoiceSectionLinks, goToSection } from "./VoiceSectionLinks";
import { BASIS_NOTE, when } from "./voiceKit";

export interface VoiceObservatoryProps {
  overview: Overview | undefined;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  isFetching: boolean;
  onRefresh: () => void;
}

function errorMessage(e: unknown): string | null {
  if (e && typeof e === "object" && "message" in e) {
    const m = (e as { message?: unknown }).message;
    return typeof m === "string" && m.trim() ? m : null;
  }
  return null;
}

/**
 * The published line under the header, with its badge AND, when the figures are missing or out of date, the one
 * sentence that says what that means (C4, R7 Minor 8: it used to be a second unheaded paragraph above the tiles).
 */
function Freshness({ o }: { o: Overview }) {
  const age = snapshotAge(o, new Date());
  const why = "The lesson monitor publishes them after each run. If none arrives, tell the developer.";
  if (!o.snapshot) {
    return (
      <>
        <StatusBadge tone="warn">Lesson monitor figures not published yet</StatusBadge>
        <span className="basis-full max-w-prose">
          So the seconds of voice, the models' figures and the engine's health are not known. {why}
        </span>
      </>
    );
  }
  const published = when(o.snapshot.published_at);
  return (
    <>
      <span>Lesson monitor figures published {published ?? "at an unknown time"}</span>
      {age.stale ? <StatusBadge tone="warn" icon={Clock}>Out of date: {Math.round(age.hours ?? 0)} hours old</StatusBadge> : null}
      {age.stale ? (
        <span className="basis-full max-w-prose">
          They are older than {VOICE_RULES.staleHours} hours, so the seconds of voice, the models' figures and the engine's health may be out
          of date. {why}
        </span>
      ) : null}
    </>
  );
}

export function VoiceObservatory({ overview, isLoading, isError, error, isFetching, onRefresh }: VoiceObservatoryProps) {
  const o = overview;
  const ready = !isLoading && !isError && !!o;
  // What each region rests on, once per read (Aurelia C1 LI): the links and every region's facts line.
  const diags = useMemo(() => (o ? sectionDiagnostics(o, new Date()) : []), [o]);
  const diag = (id: VoiceSectionId) => diags.find((x) => x.id === id);

  // A shared link to a region (#voice-models): go there once the regions are on the page.
  const level = useMotionLevel();
  const jumped = useRef(false);
  useEffect(() => {
    if (!ready || jumped.current || typeof window === "undefined") return;
    const anchor = window.location.hash.slice(1);
    if (!VOICE_SECTIONS.some((s) => s.anchor === anchor)) { jumped.current = true; return; }
    // Marked done only once the jump happened: a cancelled frame (a re-run of this effect) tries again.
    const id = requestAnimationFrame(() => { if (goToSection(anchor, level === "full")) jumped.current = true; });
    return () => cancelAnimationFrame(id);
  }, [ready, level]);

  return (
    <Page variant="workspace" enter={false}>
      <PageHeader
        eyebrow="Voice recognition"
        title="Voices"
        description="How reliably the lesson monitor tells children apart by voice, what teachers have confirmed, who has consented, and whether lessons are being processed. Only administrators can open this page."
        meta={ready ? <Freshness o={o} /> : undefined}
        actions={
          <Button variant="outline" onClick={onRefresh} disabled={isFetching || isLoading} aria-busy={(isFetching && !isLoading) || undefined}>
            <RefreshCw aria-hidden="true" className="h-4 w-4" />
            {isFetching && !isLoading ? "Refreshing…" : "Refresh"}
          </Button>
        }
      />

      {isLoading ? (
        <div className="space-y-10">
          <SkeletonCard figure lines={2} label="Loading the voice figures" />
          <SkeletonText heading lines={3} label="Loading what teachers have confirmed" />
          <SkeletonRows rows={5} label="Loading the consent list" />
        </div>
      ) : null}

      {!isLoading && (isError || !o) ? (
        // C2 (R5 Minor 12): what to do in words; the database's own message behind "Details" for the developer; the
        // set-up instruction lives in the docs (docs/project-aurelia/status/C2-LI-AUTH.md), not on the page.
        <ErrorState
          title="The voice figures could not be read"
          body={
            <>
              <span className="block">Nothing was changed. Try again; if it keeps failing, tell the developer.</span>
              {errorMessage(error) ? (
                <details className="mt-2">
                  <summary className={cn("inline-flex min-h-hec-target cursor-pointer items-center rounded-hec-sm text-hec-small font-medium text-hec-ink", FOCUS)}>
                    Details for the developer
                  </summary>
                  <span className="mt-1 block break-words">The database said: {errorMessage(error)}</span>
                </details>
              ) : null}
            </>
          }
          onRetry={onRefresh}
          retrying={isFetching}
        />
      ) : null}

      {ready ? (
        <>
          {/* What the figures rest on, said once for the page (C2, R5 Minor 10), not under every region. Missing or out-of-date
              figures are said in the published line under the header (C4, R7 Minor 8): one paragraph here, not two.
              C3 (R6 Minor 7): no command line on the page; the command is in docs/project-aurelia/status/C3-LI.md. */}
          <p className="max-w-prose text-hec-small text-hec-ink-soft">{BASIS_NOTE}</p>
          <VoiceSectionLinks diagnostics={diags} />
          {/* Each region ends with a way back to the list of regions (C2, R5 Minor 10), each named by its region (C4). */}
          <div><ReliabilitySection o={o} diag={diag("reliability")} /><BackToRegions from="Reliability" /></div>
          <div><VerificationSection o={o} diag={diag("verification")} /><BackToRegions from="Verification" /></div>
          <div><EnrolmentSection o={o} diag={diag("enrolment")} /><BackToRegions from="Enrolment" /></div>
          <div><ModelsSection o={o} diag={diag("models")} /><BackToRegions from="Models" /></div>
          <div><HealthSection o={o} diag={diag("health")} /><BackToRegions from="Health" /></div>
          <div><PrivacySection /><BackToRegions from="Privacy" /></div>
        </>
      ) : null}
    </Page>
  );
}

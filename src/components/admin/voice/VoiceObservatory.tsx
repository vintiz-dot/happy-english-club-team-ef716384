/**
 * Admin > Voices, "The Voice Observatory" (Aurelia VOICE, 29 Nov 2026). The page frame and its four states; the
 * six regions are their own files. Presentation only: VoicesTab owns the one read
 * (lesson_monitor_voice_overview, admin only) and hands it in. Nothing here writes, and nothing here is
 * rendered for anyone but an administrator.
 */
import { useEffect, useMemo, useRef } from "react";
import { ErrorState, Page, PageHeader, SkeletonCard, SkeletonRows, SkeletonText, StatusBadge } from "@/components/aurelia";
import { useMotionLevel } from "@/components/fx";
import { Button } from "@/components/ui/button";
import { VOICE_RULES, VOICE_SECTIONS, sectionDiagnostics, snapshotAge, type Overview, type VoiceSectionId } from "@/lib/voiceAdmin";
import { EnrolmentSection } from "./EnrolmentSection";
import { HealthSection } from "./HealthSection";
import { ModelsSection } from "./ModelsSection";
import { PrivacySection } from "./PrivacySection";
import { ReliabilitySection } from "./ReliabilitySection";
import { VerificationSection } from "./VerificationSection";
import { VoiceSectionLinks, goToSection } from "./VoiceSectionLinks";
import { when } from "./voiceKit";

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

function Freshness({ o }: { o: Overview }) {
  const age = snapshotAge(o, new Date());
  if (!o.snapshot) return <StatusBadge tone="warn">Lesson monitor figures not published yet</StatusBadge>;
  const published = when(o.snapshot.published_at);
  return (
    <>
      <span>Lesson monitor figures published {published ?? "at an unknown time"}</span>
      {age.stale ? <StatusBadge tone="warn">Out of date: {Math.round(age.hours ?? 0)} hours old</StatusBadge> : null}
    </>
  );
}

export function VoiceObservatory({ overview, isLoading, isError, error, isFetching, onRefresh }: VoiceObservatoryProps) {
  const o = overview;
  const ready = !isLoading && !isError && !!o;
  const stale = ready ? snapshotAge(o, new Date()).stale : false;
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
          <Button variant="outline" onClick={onRefresh} disabled={isFetching || isLoading}>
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
        <ErrorState
          title="The voice figures could not be read"
          body={
            <>
              <span className="block">
                Nothing was changed. If this page has never worked, paste <code>supabase/migrations/20261126090000_voice_admin_overview.sql</code>{" "}
                in the Supabase SQL editor (after 20261124120000), then try again.
              </span>
              {errorMessage(error) ? <span className="mt-1 block">The database said: {errorMessage(error)}</span> : null}
            </>
          }
          onRetry={onRefresh}
          retrying={isFetching}
        />
      ) : null}

      {ready ? (
        <>
          {!o.snapshot || stale ? (
            <p className="max-w-prose text-hec-small text-hec-ink-soft">
              {o.snapshot
                ? `The lesson monitor's figures are older than ${VOICE_RULES.staleHours} hours, so the seconds of voice, the models' figures and the engine's health may be out of date.`
                : "The lesson monitor has not published its figures yet, so the seconds of voice, the models' figures and the engine's health are not known."}{" "}
              To publish them, run <code>voice_admin.py publish</code> on the lesson monitor's computer (each processing run also does it).
            </p>
          ) : null}
          <VoiceSectionLinks diagnostics={diags} />
          <ReliabilitySection o={o} diag={diag("reliability")} />
          <VerificationSection o={o} diag={diag("verification")} />
          <EnrolmentSection o={o} diag={diag("enrolment")} />
          <ModelsSection o={o} diag={diag("models")} />
          <HealthSection o={o} diag={diag("health")} />
          <PrivacySection />
        </>
      ) : null}
    </Page>
  );
}

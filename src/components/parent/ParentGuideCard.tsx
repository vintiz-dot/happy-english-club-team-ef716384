/**
 * Single dynamic onboarding slot at the top of the parent lesson report flow (owner, 21 Dec 2026).
 * Only ONE card ever displays here at a time, driven by resolveGuideStep() so parents get the
 * smoothest, highest-loyalty path without a wall of cards:
 *   1. In-app browser (Zalo / Facebook) -> Open in Safari / Chrome first.
 *   2. iPhone / iPad Safari (not installed) -> Translated Add to Home Screen animation FIRST
 *      (with a quiet "skip for now" link so parents are never blocked), avoiding double PIN login.
 *   3. Not logged into the app yet -> Step 1: Open the HEC app (1 tap + 4-digit PIN).
 *   4. Logged in, alerts not on -> Step 2: Turn on alerts (with optional Zalo Bot alternative).
 *   5. All done -> renders nothing; Homework owns the very top of the screen!
 */
import { useState } from "react";
import { ArrowRight, MessageCircle } from "lucide-react";
import { Surface } from "@/components/aurelia";
import { FOCUS } from "@/components/aurelia/shared";
import { guideProgress, type GuideStep } from "@/lib/parentReportFlow";
import { cn } from "@/lib/utils";
import { ParentAlerts } from "./ParentAlerts";
import { ParentSignup, type SignupRequest } from "./ParentSignup";
import { ParentZalo } from "./ParentZalo";
import type { AlertsSetup } from "@/lib/parentAlerts";

export function ParentGuideCard({
  step,
  token,
  name,
  signupRequest,
  signedIn,
  hasAppLogin,
  thisPhoneAlertsOn,
  zaloConnected,
  zaloBotOn,
  onSkipInstall,
  onSignupStart,
  onAlertsStatus,
}: {
  step: GuideStep;
  token: string;
  name: string;
  signupRequest?: SignupRequest | null;
  signedIn: boolean;
  hasAppLogin: boolean;
  thisPhoneAlertsOn: boolean;
  zaloConnected: number;
  zaloBotOn: boolean;
  onSkipInstall: () => void;
  onSignupStart?: () => void;
  onAlertsStatus: (status: { setup: AlertsSetup; on: boolean }) => void;
}) {
  const [choice, setChoice] = useState<boolean | null>(null);
  // Inside Zalo's own browser connecting Zalo is the short way, so it comes first there (owner, 1 Jan 2027).
  const preferZalo = choice ?? (step === "open-in-browser" && zaloBotOn && zaloConnected === 0);
  const setPreferZalo = (next: (v: boolean) => boolean) => setChoice(next(preferZalo));

  if (step === "none") return null;

  const progress = guideProgress(step, { signedIn, hasAppLogin, thisPhoneAlertsOn, zaloConnected });

  return (
    <Surface
      as="section"
      tone="raised"
      padding="md"
      className="space-y-4 border-hec-brass-fill/80"
      aria-label={progress ? progress.vi : "Hướng dẫn cài đặt"}
    >
      {progress && step !== "app-login" && !(step === "open-in-browser" && preferZalo) ? (
        <div className="flex items-center justify-between gap-2">
          <span className="text-hec-caption font-semibold text-hec-brass" lang="vi">
            {progress.vi}
          </span>
          <span className="flex gap-1" aria-hidden="true">
            <span className={cn("h-1.5 rounded-full", progress.current === 1 ? "w-5 bg-hec-brass-fill" : "w-2 bg-hec-leaf")} />
            <span className={cn("h-1.5 rounded-full", progress.current === 2 ? "w-5 bg-hec-brass-fill" : "w-2 bg-hec-line")} />
          </span>
        </div>
      ) : null}

      {step === "app-login" ? (
        <ParentSignup
          token={token}
          name={name}
          request={signupRequest}
          embedded
          stepLabel={progress?.vi}
          onSignupStart={onSignupStart}
        />
      ) : step === "add-to-home-screen" ? (
        <div className="space-y-4">
          {preferZalo && zaloBotOn ? (
            <ParentZalo token={token} embedded />
          ) : (
            <ParentAlerts
              token={token}
              embedded
              compactSteps
              onStatusChange={onAlertsStatus}
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hec-line pt-3">
            {!signedIn ? (
              <button
                type="button"
                onClick={onSkipInstall}
                className={cn(
                  "inline-flex min-h-11 items-center gap-1.5 rounded-hec-md px-1 text-hec-small font-medium text-hec-ink underline underline-offset-4",
                  FOCUS,
                )}
              >
                <span lang="vi">Để sau · Mở ứng dụng luôn</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : <span />}

            {zaloBotOn && zaloConnected === 0 ? (
              <button
                type="button"
                onClick={() => setPreferZalo((v) => !v)}
                className={cn(
                  "inline-flex min-h-11 items-center gap-1.5 rounded-hec-md px-1 text-hec-caption font-medium text-hec-ink-soft underline underline-offset-4",
                  FOCUS,
                )}
              >
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span lang="vi">
                  {preferZalo ? "Xem lại hướng dẫn thêm vào MH chính" : "Hoặc nhận qua Zalo Bot"}
                </span>
              </button>
            ) : null}
          </div>
        </div>
      ) : step === "open-in-browser" ? (
        <div className="space-y-3">
          {preferZalo && zaloBotOn ? (
            <ParentZalo token={token} embedded />
          ) : (
            <ParentAlerts
              token={token}
              embedded
              compactSteps
              onStatusChange={onAlertsStatus}
            />
          )}
          {zaloBotOn && zaloConnected === 0 ? (
            <div className="border-t border-hec-line pt-3">
              <button
                type="button"
                onClick={() => setPreferZalo((v) => !v)}
                className={cn(
                  "inline-flex min-h-11 items-center gap-1.5 rounded-hec-md px-1 text-hec-small font-medium text-hec-ink-soft underline underline-offset-4",
                  FOCUS,
                )}
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span lang="vi">
                  {preferZalo ? "Hoặc bật thông báo trên điện thoại" : "Hoặc nhận báo cáo qua Zalo"}
                </span>
              </button>
            </div>
          ) : null}
        </div>
      ) : step === "turn-on-alerts" ? (
        <div className="space-y-3">
          {preferZalo && zaloBotOn ? (
            <ParentZalo token={token} embedded />
          ) : (
            <ParentAlerts
              token={token}
              embedded
              compactSteps
              onStatusChange={onAlertsStatus}
            />
          )}
          {zaloBotOn && zaloConnected === 0 ? (
            <div className="border-t border-hec-line pt-2">
              <button
                type="button"
                onClick={() => setPreferZalo((v) => !v)}
                className={cn(
                  "inline-flex min-h-11 items-center gap-1.5 rounded-hec-md px-1 text-hec-caption font-medium text-hec-ink-soft underline underline-offset-4",
                  FOCUS,
                )}
              >
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span lang="vi">
                  {preferZalo ? "Quay lại bật thông báo điện thoại" : "Thích nhận qua Zalo hơn? Kết nối Bot"}
                </span>
              </button>
            </div>
          ) : null}
        </div>
      ) : step === "zalo-bot" ? (
        <ParentZalo token={token} embedded />
      ) : (
        <ParentAlerts
          token={token}
          embedded
          compactSteps
          onStatusChange={onAlertsStatus}
        />
      )}
    </Surface>
  );
}

/**
 * "Add this page to the Home Screen", shown as short animated clips for the parent's own iPhone (owner, 10 Dec 2026:
 * "build the step as a series of animated motion clip, check the type and version of iphone being used and make sure
 * the steps match what's in the animation"). One clip per step: a drawn iPhone (HomeScreenScene) with Safari's bar as
 * that iOS version has it, a finger pressing the button, and the same step in words beside it, with the phone's own
 * button words. Which steps: src/lib/iosHomeScreen.ts (from Apple's iPhone guide).
 *
 * The clips play one after another and start again; the step being shown is lit in the list. A parent can press a
 * step to see it again, or pause. With reduced motion the clips do not move: each step shows its last frame (the
 * button pressed, its result open) and the parent steps through with the numbers.
 *
 * A page cannot see everything about a phone (Safari's Tabs layout; an iPhone that will not say its version), so the
 * card says which iPhone software the steps are for and lets the parent choose another.
 */
import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { FOCUS } from "@/components/aurelia/shared";
import { cn } from "@/lib/utils";
import { CLIP_MS, clipAt, homeScreenSteps, variantName, type HomeScreenVariant, type PhoneLang } from "@/lib/iosHomeScreen";
import { HomeScreenScene } from "./HomeScreenScene";

const CHOICES: HomeScreenVariant[] = ["ios27", "ios26", "ios18"];

function reducedMotion(): boolean {
  try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
}

export function HomeScreenSteps({ variant: detected, lang: detectedLang, compact = false }: {
  variant: HomeScreenVariant;
  lang: PhoneLang;
  /** Compact mode when featured right at the top of the report page. */
  compact?: boolean;
}) {
  const [variant, setVariant] = useState<HomeScreenVariant>(detected);
  // Let parents toggle the animation language to match their iPhone's system language (e.g. a Vietnamese parent on an English iPhone).
  const [uiLang, setUiLang] = useState<PhoneLang>(detectedLang);
  const steps = homeScreenSteps(variant, uiLang);
  const still = useRef(reducedMotion()).current;
  const [playing, setPlaying] = useState(!still);
  const [clock, setClock] = useState({ step: 0, t: still ? 1 : 0 });
  // The run's elapsed time, kept across pauses; a press on a step sets it to that clip's start.
  const elapsed = useRef(0);

  useEffect(() => {
    if (!playing || still) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      // A tab that was hidden comes back with one long gap: it is not played through.
      elapsed.current += Math.min(now - last, 100);
      last = now;
      setClock(clipAt(elapsed.current, steps.length));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, still, steps.length]);

  function show(i: number) {
    elapsed.current = i * CLIP_MS;
    setClock({ step: i, t: still ? 1 : 0 });
  }
  function choose(v: HomeScreenVariant) {
    setVariant(v);
    elapsed.current = 0;
    setClock({ step: 0, t: still ? 1 : 0 });
  }

  const activeIdx = Math.min(clock.step, steps.length - 1);
  const step = steps[activeIdx];
  const name = variantName(variant);

  return (
    <div className="space-y-4">
      {/* Header row: detected iOS version + live animation language toggle so button labels match the parent's iPhone */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-hec-small text-hec-ink-soft">
          <span lang="vi" className="block font-medium text-hec-ink">
            {name.vi} · Bước {activeIdx + 1}/{steps.length}
          </span>
          <span className="block text-hec-caption">
            {name.en} · Step {activeIdx + 1} of {steps.length}
          </span>
        </p>
        <div role="group" aria-label="Ngôn ngữ màn hình iPhone · iPhone screen language" className="inline-flex rounded-hec-md border border-hec-line bg-hec-sunken p-0.5">
          {(["vi", "en"] as const).map((code) => (
            <button
              key={code}
              type="button"
              aria-pressed={uiLang === code}
              onClick={() => setUiLang(code)}
              className={cn(
                "min-h-11 rounded-hec-sm px-3 text-hec-caption font-semibold transition-colors",
                uiLang === code ? "bg-hec-action text-hec-on-action" : "text-hec-ink-soft hover:text-hec-ink",
                FOCUS,
              )}
            >
              {code === "vi" ? "Tiếng Việt" : "English"}
            </button>
          ))}
        </div>
      </div>

      {variant !== "ipad" ? (
        <div className={cn("flex flex-col items-center gap-2", compact && "sm:flex-row sm:items-start sm:gap-5")}>
          <div className="flex flex-col items-center gap-2 shrink-0">
            <div className={cn("w-full", compact ? "max-w-[11.5rem]" : "max-w-[13.5rem]")}>
              <HomeScreenScene variant={variant} lang={uiLang} act={step.act} t={clock.t} />
            </div>
            {!still ? (
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className={cn("inline-flex min-h-hec-target items-center gap-2 rounded-hec-md px-3 text-hec-small font-medium text-hec-ink", FOCUS)}
              >
                {playing ? <Pause aria-hidden="true" className="h-4 w-4" /> : <Play aria-hidden="true" className="h-4 w-4" />}
                {playing ? "Tạm dừng · Pause" : "Phát tiếp · Play"}
              </button>
            ) : null}
          </div>

          {compact ? (
            <div className="w-full min-w-0 flex-1 space-y-2">
              <div className="rounded-hec-md bg-hec-honey px-3.5 py-2.5">
                <p className="text-hec-caption font-semibold text-hec-brass">
                  <span lang="vi">Bước {activeIdx + 1}/{steps.length}</span> · Step {activeIdx + 1}
                </p>
                <p lang="vi" className="mt-0.5 text-hec-body font-medium text-hec-ink">{step.vi}</p>
                <p className="text-hec-small text-hec-ink-soft">{step.en}</p>
                {step.noteVi ? (
                  <p className="mt-1.5 text-hec-caption text-hec-ink-soft">
                    <span lang="vi" className="block">{step.noteVi}</span>
                    <span className="block">{step.noteEn}</span>
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Chọn bước · Choose step">
                {steps.map((s, i) => {
                  const on = i === activeIdx;
                  return (
                    <button
                      key={`${variant}-chip-${i}`}
                      type="button"
                      role="tab"
                      aria-selected={on}
                      aria-label={`Bước ${i + 1}: ${s.vi}`}
                      onClick={() => show(i)}
                      className={cn(
                        "inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border text-hec-small font-semibold tabular-nums transition-colors",
                        on ? "border-hec-ink bg-hec-action text-hec-on-action" : "border-hec-line bg-hec-raised text-hec-ink-soft hover:text-hec-ink",
                        FOCUS,
                      )}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {!compact || variant === "ipad" ? (
      <ol className="space-y-1">
        {steps.map((s, i) => {
          const on = variant !== "ipad" && i === clock.step;
          return (
            <li key={`${variant}-${i}`}>
              <button
                type="button"
                onClick={() => show(i)}
                aria-current={on ? "step" : undefined}
                aria-label={`Step ${i + 1}: ${s.en}`}
                disabled={variant === "ipad"}
                className={cn(
                  "flex min-h-hec-target w-full items-start gap-3 rounded-hec-md px-2 py-2 text-left",
                  on ? "bg-hec-sunken" : "bg-transparent",
                  FOCUS,
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-hec-caption font-semibold tabular-nums",
                    on ? "bg-hec-ink text-hec-paper" : "border border-hec-line text-hec-ink-soft",
                  )}
                >
                  {i + 1}
                </span>
                <span className="min-w-0">
                  <span lang="vi" className="block text-hec-body text-hec-ink">{s.vi}</span>
                  <span className="block text-hec-small text-hec-ink-soft">{s.en}</span>
                  {s.noteVi && (on || variant === "ipad") ? (
                    <span className="mt-1 block text-hec-caption text-hec-ink-soft">
                      <span lang="vi" className="block">{s.noteVi}</span>
                      <span className="block">{s.noteEn}</span>
                    </span>
                  ) : null}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      ) : null}

      {variant !== "ipad" ? (
        <div className="space-y-1.5 border-t border-hec-line pt-3">
          <p className="text-hec-caption text-hec-ink-soft">
            <span lang="vi" className="block">Điện thoại của phụ huynh trông khác? Chọn phiên bản iPhone:</span>
            <span className="block">Does your phone look different? Choose your iPhone software:</span>
          </p>
          <div role="group" aria-label="iPhone software" className="flex flex-wrap gap-2">
            {CHOICES.map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={variant === v}
                onClick={() => choose(v)}
                className={cn(
                  "min-h-11 rounded-hec-md border px-3 text-hec-small",
                  variant === v ? "border-hec-ink bg-hec-action text-hec-on-action" : "border-hec-line text-hec-ink",
                  FOCUS,
                )}
              >
                {v === "ios18" ? "iOS 18 −" : variantName(v).en.replace("iPhone · ", "")}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

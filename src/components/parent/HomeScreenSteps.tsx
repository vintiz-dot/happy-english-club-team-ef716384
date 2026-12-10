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

export function HomeScreenSteps({ variant: detected, lang }: { variant: HomeScreenVariant; lang: PhoneLang }) {
  const [variant, setVariant] = useState<HomeScreenVariant>(detected);
  const steps = homeScreenSteps(variant, lang);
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

  const step = steps[Math.min(clock.step, steps.length - 1)];
  const name = variantName(variant);

  return (
    <div className="space-y-4">
      <p className="text-hec-small text-hec-ink-soft">
        <span lang="vi" className="block">Các bước cho {name.vi}</span>
        <span className="block text-hec-caption">Steps for {name.en}</span>
      </p>

      {variant !== "ipad" ? (
        <div className="flex flex-col items-center gap-2">
          <div className="w-full max-w-[13.5rem]">
            <HomeScreenScene variant={variant} lang={lang} act={step.act} t={clock.t} />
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
      ) : null}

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
                  "flex w-full items-start gap-3 rounded-hec-md px-2 py-2 text-left",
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

      {variant !== "ipad" ? (
        <div className="space-y-1 border-t border-hec-line pt-3">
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
                  "min-h-9 rounded-hec-md border px-3 text-hec-small",
                  variant === v ? "border-hec-ink bg-hec-ink text-hec-paper" : "border-hec-line text-hec-ink",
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

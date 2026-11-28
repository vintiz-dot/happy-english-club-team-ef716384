import { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { ChevronRight, ChevronLeft, X, Sparkles, Rocket, BookOpen } from "lucide-react";
import { useCopy } from "@/lib/copy/useCopy";
import { useMotionLevel } from "@/components/fx/motion";
import { Bi } from "@/components/student/band/Bi";
import type { StudentCopyKey } from "@/lib/copy/student";

/**
 * The first-visit tour of the not-yet-enrolled home (DemoDashboard). Aurelia STU-HOME: it describes what the child
 * can DO here (hand in homework, record videos, read about lessons, join a class), with no competition ("Compete
 * with classmates for the top spot" is gone: brief E4, E7) and no emoji. Words come from the student dictionary.
 */
interface TourStep {
  targetId: string;
  title: StudentCopyKey;
  description: StudentCopyKey;
  icon: React.ReactNode;
  position: "top" | "bottom" | "left" | "right";
}

const TOUR_STEPS: TourStep[] = [
  {
    targetId: "demo-hero",
    title: "tour.page.title",
    description: "tour.page.body",
    icon: <Sparkles className="h-5 w-5 text-hec-ink-soft" aria-hidden />,
    position: "bottom",
  },
  {
    targetId: "demo-find",
    title: "tour.find.title",
    description: "tour.find.body",
    icon: <BookOpen className="h-5 w-5 text-hec-ink-soft" aria-hidden />,
    position: "bottom",
  },
  {
    targetId: "demo-enroll",
    title: "tour.join.title",
    description: "tour.join.body",
    icon: <Rocket className="h-5 w-5 text-hec-ink-soft" aria-hidden />,
    position: "top",
  },
];

const STORAGE_KEY = "demo_tour_completed";

export function WelcomeTour() {
  const { en } = useCopy();
  const motionLevel = useMotionLevel();
  const [currentStep, setCurrentStep] = useState(0);
  const [isActive, setIsActive] = useState(false);
  const [tooltipPos, setTooltipPos] = useState({ top: 0, left: 0 });
  const [arrowDir, setArrowDir] = useState<"top" | "bottom" | "left" | "right">("bottom");
  const nextRef = useRef<HTMLButtonElement>(null);
  // The entrance follows the chosen motion level (round 3, R2 finding 11): full rises, Calm fades, Off is instant.
  const fade = motionLevel === "off" ? { initial: false as const, animate: { opacity: 1 }, transition: { duration: 0 } } : null;
  const tipEnter =
    motionLevel === "full"
      ? { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] as const } }
      : motionLevel === "calm"
        ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.24 } }
        : { initial: false as const, animate: { opacity: 1 }, transition: { duration: 0 } };

  useEffect(() => {
    // Blocked storage throws: then the tour cannot remember being closed, so it is not started at all (it would
    // otherwise come back on every visit). A throw here used to take the page down (R1 finding 18).
    let completed: string | null = "true";
    try {
      completed = localStorage.getItem(STORAGE_KEY);
    } catch {
      completed = "true";
    }
    if (!completed) {
      const timer = setTimeout(() => setIsActive(true), 1200);
      return () => clearTimeout(timer);
    }
  }, []);

  const positionTooltip = useCallback((step: TourStep) => {
    const el = document.getElementById(step.targetId);
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const scrollY = window.scrollY;
    const scrollX = window.scrollX;
    const tooltipW = 320;
    const tooltipH = 180;
    const gap = 16;

    let top = 0;
    let left = 0;
    let arrow: typeof arrowDir = "top";

    switch (step.position) {
      case "bottom":
        top = rect.bottom + scrollY + gap;
        left = rect.left + scrollX + rect.width / 2 - tooltipW / 2;
        arrow = "top";
        break;
      case "top":
        top = rect.top + scrollY - tooltipH - gap;
        left = rect.left + scrollX + rect.width / 2 - tooltipW / 2;
        arrow = "bottom";
        break;
      case "right":
        top = rect.top + scrollY + rect.height / 2 - tooltipH / 2;
        left = rect.right + scrollX + gap;
        arrow = "left";
        break;
      case "left":
        top = rect.top + scrollY + rect.height / 2 - tooltipH / 2;
        left = rect.left + scrollX - tooltipW - gap;
        arrow = "right";
        break;
    }

    // Clamp to viewport
    left = Math.max(16, Math.min(left, window.innerWidth - tooltipW - 16));
    top = Math.max(scrollY + 16, top);

    setTooltipPos({ top, left });
    setArrowDir(arrow);
  }, []);

  useEffect(() => {
    if (!isActive) return;
    const step = TOUR_STEPS[currentStep];
    const el = document.getElementById(step.targetId);

    if (el) {
      // smooth only at the motion level "full"; Calm, Off and reduced motion jump (R1 e)
      const smooth = motionLevel === "full";
      el.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "center" });
      // Wait for scroll to settle
      const timer = setTimeout(() => positionTooltip(step), smooth ? 400 : 0);
      return () => clearTimeout(timer);
    }
  }, [currentStep, isActive, positionTooltip, motionLevel]);

  useEffect(() => {
    if (!isActive) return;
    const handler = () => positionTooltip(TOUR_STEPS[currentStep]);
    window.addEventListener("resize", handler);
    window.addEventListener("scroll", handler);
    return () => {
      window.removeEventListener("resize", handler);
      window.removeEventListener("scroll", handler);
    };
  }, [isActive, currentStep, positionTooltip]);

  const closeTour = useCallback(() => {
    setIsActive(false);
    try {
      localStorage.setItem(STORAGE_KEY, "true");
    } catch {
      /* not remembered on this device */
    }
  }, []);

  // A dialog that takes the eye takes the focus too (round 3, R2 finding 11): each step puts the keyboard on its
  // main button (without scrolling the page under it), and Escape closes the tour, as the close button does.
  useEffect(() => {
    if (!isActive) return;
    const t = setTimeout(() => nextRef.current?.focus({ preventScroll: true }), 0);
    return () => clearTimeout(t);
  }, [isActive, currentStep]);

  // Round 4 (R3 finding 13): Tab stays inside the tour while it is open, and focus goes back to where it was when the
  // tour closes.
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isActive) return;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      if (before && document.contains(before)) before.focus({ preventScroll: true });
    };
  }, [isActive]);

  useEffect(() => {
    if (!isActive) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeTour();
        return;
      }
      if (e.key !== "Tab") return;
      const root = dialogRef.current;
      if (!root) return;
      const items = Array.from(
        root.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'),
      );
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !root.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !root.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isActive, closeTour]);

  const nextStep = () => {
    if (currentStep < TOUR_STEPS.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      closeTour();
    }
  };

  const prevStep = () => {
    if (currentStep > 0) setCurrentStep(currentStep - 1);
  };

  if (!isActive) return null;

  const step = TOUR_STEPS[currentStep];
  const isLast = currentStep === TOUR_STEPS.length - 1;

  const arrowClasses: Record<string, string> = {
    top: "left-1/2 -translate-x-1/2 -top-2 border-b-hec-raised border-l-transparent border-r-transparent border-t-transparent",
    bottom: "left-1/2 -translate-x-1/2 -bottom-2 border-t-hec-raised border-l-transparent border-r-transparent border-b-transparent",
    left: "top-1/2 -translate-y-1/2 -left-2 border-r-hec-raised border-t-transparent border-b-transparent border-l-transparent",
    right: "top-1/2 -translate-y-1/2 -right-2 border-l-hec-raised border-t-transparent border-b-transparent border-r-transparent",
  };

  return (
    <>
      {/* Backdrop overlay */}
      <motion.div
        initial={fade ? fade.initial : { opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={fade ? fade.transition : undefined}
        className="fixed inset-0 z-[998] bg-hec-scrim/40"
        onClick={closeTour}
      />

      {/* Highlight ring on the target element */}
      <HighlightRing targetId={step.targetId} instant={motionLevel === "off"} />

      {/* Tooltip */}
      <AnimatePresence mode="wait">
        <motion.div
          key={currentStep}
          initial={tipEnter.initial}
          animate={tipEnter.animate}
          exit={{ opacity: 0 }}
          transition={tipEnter.transition}
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={en(step.title)}
          className="fixed z-[1000] w-[320px] max-w-[calc(100vw-2rem)]"
          style={{ top: tooltipPos.top, left: tooltipPos.left, position: "absolute" }}
        >
          {/* Arrow */}
          <div
            className={`absolute w-0 h-0 border-[8px] ${arrowClasses[arrowDir]}`}
          />

          <div className="overflow-hidden rounded-hec-lg border border-hec-line bg-hec-raised shadow-hec-3">
            {/* Header */}
            <div className="flex items-start justify-between gap-2 border-b border-hec-line px-5 py-3">
              <div className="flex min-w-0 items-start gap-2">
                <span className="mt-0.5 shrink-0">{step.icon}</span>
                <span className="min-w-0 text-hec-small font-semibold text-hec-ink">
                  <Bi k={step.title} />
                </span>
              </div>
              <Button variant="ghost" size="icon" className="min-h-hec-target min-w-hec-target shrink-0" aria-label={en("tour.close")} onClick={closeTour}>
                <X className="h-5 w-5" />
              </Button>
            </div>

            <div className="px-5 py-4 space-y-4">
              <p className="text-hec-small text-hec-ink-soft">
                <Bi k={step.description} />
              </p>

              <div className="flex items-center justify-between">
                {/* Step dots */}
                <div className="flex gap-1.5">
                  {TOUR_STEPS.map((_, i) => (
                    <div
                      key={i}
                      className={`h-1.5 rounded-full ${
                        i === currentStep
                          ? "w-6 bg-hec-brass"
                          : i < currentStep
                          ? "w-1.5 bg-hec-ink-soft"
                          : "w-1.5 bg-hec-line-strong"
                      }`}
                    />
                  ))}
                </div>

                {/* Nav buttons */}
                <div className="flex gap-2">
                  {currentStep > 0 && (
                    <Button variant="ghost" size="sm" onClick={prevStep} className="min-h-hec-target px-2" aria-label={en("tour.back")}>
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                  )}
                  <Button ref={nextRef} size="sm" onClick={nextStep} className="min-h-hec-target gap-1">
                    {isLast ? en("tour.start") : en("tour.next")}
                    {!isLast && <ChevronRight className="h-4 w-4" />}
                  </Button>
                </div>
              </div>

              <button
                onClick={closeTour}
                className="min-h-hec-target w-full text-center text-hec-small text-hec-ink-soft transition-colors duration-hec-1 ease-hec hover:text-hec-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
              >
                {en("tour.skip")}
              </button>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </>
  );
}

function HighlightRing({ targetId, instant = false }: { targetId: string; instant?: boolean }) {
  const [rect, setRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    const update = () => {
      const el = document.getElementById(targetId);
      if (el) setRect(el.getBoundingClientRect());
    };
    update();
    const timer = setTimeout(update, 400);
    window.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [targetId]);

  if (!rect) return null;

  return (
    <motion.div
      initial={instant ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: instant ? 0 : 0.24 }}
      className="pointer-events-none fixed z-[999] rounded-hec-lg"
      style={{
        top: rect.top - 8,
        left: rect.left - 8,
        width: rect.width + 16,
        height: rect.height + 16,
        border: "2px solid hsl(var(--hec-ring))",
      }}
    />
  );
}

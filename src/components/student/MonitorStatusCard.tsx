import { Shield } from "lucide-react";
import { cn } from "@/lib/utils";
import { Bi } from "@/components/student/band/Bi";
import { BADGE_BRASS, CARD, CARD_TITLE } from "@/components/student/nova/ivory";

interface MonitorStatusCardProps {
  classNames: string[];
}

/**
 * The class-monitor honour, in the "Ivory" design system: one card edged in brass (the honour is a reward), an ink
 * seal, and each class as a brass badge. No particles, no sweeps, no crowns or emoji (Aurelia STU-HOME: the teen
 * band carries none); the words come from the student dictionary.
 */
export function MonitorStatusCard({ classNames }: MonitorStatusCardProps) {
  if (classNames.length === 0) return null;

  return (
    <section aria-labelledby="monitor-title" className={cn(CARD, "border-hec-brass/40")}>
      <div className="flex items-start gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-hec-action text-hec-on-action">
          <Shield className="h-6 w-6" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="monitor-title" className={CARD_TITLE}>
            <Bi k="monitor.title" />
          </h2>
          <p className="mt-1 text-hec-small text-hec-ink-soft">
            <Bi k="monitor.body" />
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {classNames.map((name) => (
              <span key={name} className={cn(BADGE_BRASS, "whitespace-normal break-words")}>
                {name}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

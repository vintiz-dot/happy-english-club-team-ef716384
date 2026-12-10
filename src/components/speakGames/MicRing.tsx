/**
 * The listening ring: it swells with the child's voice, so they can see the game hears them. The level is read
 * from the microphone on every frame and written straight to the ring's transform (no React render, compositor
 * only). With motion off or calm the ring is still and only its colour says "listening".
 */
import { useEffect, useRef } from "react";
import { Mic } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMotionLevel } from "@/components/fx/motion";

export function MicRing({ level, listening, size = 88 }: { level: () => number; listening: boolean; size?: number }) {
  const ring = useRef<HTMLSpanElement>(null);
  const motion = useMotionLevel();

  useEffect(() => {
    const el = ring.current;
    if (!el) return;
    if (!listening || motion !== "full") { el.style.transform = "scale(1)"; el.style.opacity = listening ? "0.5" : "0"; return; }
    let raf = 0;
    let shown = 0;
    const tick = () => {
      // follow the voice quickly up and slowly down, so the ring breathes instead of flickering
      const now = level();
      shown = now > shown ? shown + (now - shown) * 0.5 : shown + (now - shown) * 0.12;
      el.style.transform = `scale(${(1 + shown * 0.55).toFixed(3)})`;
      el.style.opacity = (0.35 + shown * 0.5).toFixed(2);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [level, listening, motion]);

  return (
    <span className="relative inline-flex items-center justify-center" style={{ width: size, height: size }} aria-hidden="true">
      <span ref={ring} className="absolute inset-0 rounded-full bg-hec-brass-fill will-change-transform" style={{ opacity: 0 }} />
      <span
        className={cn(
          "relative inline-flex items-center justify-center rounded-full border transition-colors duration-hec-2 ease-hec",
          listening ? "border-hec-brass bg-hec-brass-fill text-hec-on-brass" : "border-hec-line-strong bg-hec-raised text-hec-ink-faint",
        )}
        style={{ width: size * 0.68, height: size * 0.68 }}
      >
        <Mic style={{ width: size * 0.3, height: size * 0.3 }} />
      </span>
    </span>
  );
}

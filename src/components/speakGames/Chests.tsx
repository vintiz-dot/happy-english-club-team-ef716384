/**
 * Treasure Talk's reward: three chests for an answer said right, and the child chooses one. Every chest holds
 * coins (games.ts chestHand: never an empty one, and a better-said answer draws from richer chests), so the
 * choice is a small thrill and never a punishment.
 *
 * The chest is drawn here in the page's own colours; it is game furniture, not a picture that teaches a word.
 * Motion: a chest answers the press at once, the chosen lid springs open with a bounce (a reward moment), the
 * other two open quietly a beat later so the child sees what they held.
 *
 * Game feel (11 Dec 2026): the lid creaks open and the coins clink in, more clinks for a richer chest. After a run
 * of right answers one chest is golden (games.ts goldenHand): it glows, and choosing it is the biggest win a
 * right answer can bring. Which chest is golden is shown, so the choice is the child's, not luck.
 */
import { useState } from "react";
import { motion } from "framer-motion";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { reward, soft, useMotionLevel } from "@/components/fx/motion";
import { FOCUS } from "@/components/student/nova/ivory";
import { sfx } from "@/lib/speakGames/sfx";
import { T } from "./text";

function Chest({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 96 80" width="96" height="80" aria-hidden="true" className="h-16 w-20 sm:h-20 sm:w-24">
      <rect x="10" y="36" width="76" height="36" rx="5" className="fill-hec-brass-fill" />
      <rect x="10" y="36" width="76" height="36" rx="5" className="fill-none stroke-hec-ink/40" strokeWidth="2" />
      <rect x="22" y="36" width="6" height="36" className="fill-hec-ink/25" />
      <rect x="68" y="36" width="6" height="36" className="fill-hec-ink/25" />
      <g style={{ transformOrigin: "48px 36px", transform: open ? "rotate(-28deg) translateY(-6px)" : "none", transition: "transform 320ms cubic-bezier(0.22,1,0.36,1)" }}>
        <path d="M10 36 V26 a16 16 0 0 1 16 -16 h44 a16 16 0 0 1 16 16 V36 Z" className="fill-hec-brass" />
        <path d="M10 36 V26 a16 16 0 0 1 16 -16 h44 a16 16 0 0 1 16 16 V36 Z" className="fill-none stroke-hec-ink/40" strokeWidth="2" />
      </g>
      <rect x="42" y="40" width="12" height="14" rx="3" className="fill-hec-paper" />
      <circle cx="48" cy="46" r="2.5" className="fill-hec-ink/60" />
    </svg>
  );
}

export function Chests({ hand, golden = null, onPicked }: { hand: [number, number, number]; golden?: number | null; onPicked: (coins: number, golden: boolean) => void }) {
  const level = useMotionLevel();
  const still = level !== "full";
  const [picked, setPicked] = useState<number | null>(null);

  const pick = (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    try { navigator.vibrate?.(i === golden ? [18, 40, 18] : 18); } catch { /* no buzzer */ }
    sfx.chest();
    if (i === golden) sfx.golden();
    sfx.coins(hand[i]);
    setTimeout(() => onPicked(hand[i], i === golden), still ? 900 : 1500);
  };

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <p className="text-hec-body font-medium text-hec-ink"><T k="chest.pick" /></p>
      <div className="flex items-end justify-center gap-3 sm:gap-6">
        {hand.map((coins, i) => {
          const mine = picked === i;
          const shown = picked !== null;
          const gold = golden === i;
          return (
            <motion.button
              key={i} type="button" disabled={shown} onClick={() => pick(i)}
              aria-label={shown ? `${coins} coins` : gold ? `Golden chest ${i + 1}` : `Chest ${i + 1}`}
              initial={still ? false : { y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: shown && !mine ? 0.55 : 1, scale: mine ? 1.12 : 1 }}
              transition={mine ? reward : { ...soft, delay: still ? 0 : i * 0.06 }}
              whileTap={still || shown ? undefined : { scale: 0.94 }}
              className={cn(
                "relative flex flex-col items-center gap-1 rounded-hec-lg border p-2 sm:p-3", FOCUS,
                gold ? "border-hec-brass bg-hec-brass/10 shadow-hec-2" : "border-transparent",
                !shown && !gold && "hover:border-hec-line-strong hover:bg-hec-raised",
              )}
              data-speak-golden={gold || undefined}
            >
              {gold && (
                <motion.span
                  aria-hidden="true" className="absolute -top-3 inline-flex text-hec-brass"
                  animate={still || shown ? undefined : { scale: [1, 1.25, 1], rotate: [0, 12, 0] }}
                  transition={{ duration: 1.1, repeat: still || shown ? 0 : Infinity, ease: "easeInOut" }}
                >
                  <Sparkles className="h-6 w-6" />
                </motion.span>
              )}
              <Chest open={shown} />
              <span className={cn("min-h-[1.75rem] text-hec-h3 font-semibold tabular-nums", mine ? "text-hec-brass" : "text-hec-ink-soft")}>
                {shown ? (mine ? <T k={gold ? "golden.won" : "chest.won"} vars={{ n: coins }} noVi /> : coins) : ""}
              </span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

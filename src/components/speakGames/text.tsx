/**
 * Speaking games: one line of the games' words (src/lib/speakGames/copy.ts), English with the Vietnamese beneath
 * when the reader gets both (the child's band or a family login; the page says which through SpeakWords).
 */
import { createContext, useContext, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { sw, type SpeakCopyKey } from "@/lib/speakGames/copy";

const ViContext = createContext(false);

/** `vi`: show the Vietnamese beneath every line inside. */
export function SpeakWords({ vi, children }: { vi: boolean; children: ReactNode }) {
  return <ViContext.Provider value={vi}>{children}</ViContext.Provider>;
}

export const useSpeakVi = () => useContext(ViContext);

export function T({ k, vars, className, viClassName, noVi }: { k: SpeakCopyKey; vars?: Record<string, string | number>; className?: string; viClassName?: string; noVi?: boolean }) {
  const vi = useContext(ViContext);
  const line = sw(k, vars);
  return (
    <span className={cn("inline-block", className)}>
      <span>{line.en}</span>
      {vi && !noVi && <span lang="vi" className={cn("block text-hec-small font-normal text-hec-ink-soft", viClassName)}>{line.vi}</span>}
    </span>
  );
}

/** The English alone, for an aria-label. */
export const en = (k: SpeakCopyKey, vars?: Record<string, string | number>) => sw(k, vars).en;

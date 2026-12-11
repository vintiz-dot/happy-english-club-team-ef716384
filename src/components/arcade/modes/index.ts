/**
 * Every mode of the arcade, found by file name: any `<id>.mode.ts` in this folder (mode.ts says what it holds).
 * A mode whose id is not a plain lowercase word, or that repeats another's, is left out rather than breaking the page.
 */
import { HOME_GAMES } from "@/lib/arcade/types";
import type { Mode } from "./mode";

export type { Mode, ModePlayer, ModeProps, ModeSummary } from "./mode";

const found = import.meta.glob<{ default: Mode }>("./*.mode.ts", { eager: true });

/** The same rule the database holds for a game's id (arcade_assignments.game). */
export const MODE_ID = /^[a-z][a-z0-9_]{1,30}$/;

export function listModes(all: (Mode | undefined)[]): Mode[] {
  const seen = new Set(HOME_GAMES.map((g) => g.id));
  const out: Mode[] = [];
  for (const m of [...all].filter((x): x is Mode => !!x && typeof x.load === "function").sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))) {
    if (!MODE_ID.test(m.id) || seen.has(m.id)) continue;
    seen.add(m.id);
    out.push(m);
  }
  return out;
}

export const MODES: Mode[] = listModes(Object.values(found).map((f) => f.default));
export const modeOf = (id: string): Mode | undefined => MODES.find((m) => m.id === id);

// Loads lesson-deck units one file at a time (catalog.generated.ts), so opening slides downloads only the
// units on screen, not the whole library.
import { useQueries, useQuery } from "@tanstack/react-query";
import { CATALOG, type UnitEntry } from "@/lib/lessonDecks/catalog.generated";
import { unitKey } from "./unitLabel";
import type { Unit } from "./types";

const unitQuery = (e: UnitEntry) => ({
  queryKey: ["lesson-deck-unit", e.curriculum, unitKey(e)],
  queryFn: e.load,
  staleTime: Infinity,
  gcTime: 30 * 60_000,
});

/** The catalog entry holding a deck id (a grammar-only view "<deck>-grammar" belongs to its deck's unit). */
export function entryForDeck(deckId: string | null | undefined): UnitEntry | null {
  if (!deckId) return null;
  const id = deckId.replace(/-grammar$/, "");
  return CATALOG.find((e) => e.deckIds.includes(id)) ?? null;
}

/** One unit, or null while it loads (or when there is no entry). */
export function useUnit(entry: UnitEntry | null | undefined): Unit | null {
  const q = useQuery({ ...(entry ? unitQuery(entry) : { queryKey: ["lesson-deck-unit", "none"], queryFn: async () => null }), enabled: !!entry });
  return entry ? (q.data ?? null) : null;
}

/** Several units in the entries' order; null until every one has loaded. */
export function useUnits(entries: UnitEntry[]): Unit[] | null {
  const qs = useQueries({ queries: entries.map(unitQuery) });
  if (qs.some((q) => !q.data)) return null;
  return qs.map((q) => q.data as Unit);
}

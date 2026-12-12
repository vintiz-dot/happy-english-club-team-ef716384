import type { Curriculum } from "@/lib/lessonDecks/types";
import type { QuestionSet } from "@/lib/arcade/types";
import { OD1_SETS } from "./od1";
import { OD2_SETS } from "./od2";
import { OD3_SETS } from "./od3";
import { OD4_SETS } from "./od4";
import { RH3_SETS } from "./rh3";

export type ReadyBookKey = "od1" | "od2" | "od3" | "od4" | "rh3";

export interface ReadyBookMeta {
  key: ReadyBookKey;
  label: string;
  shortLabel: string;
  curriculum: Curriculum;
  level: number;
  band: 1 | 2 | 3;
  unitCount: number;
}

export const READY_BOOKS: readonly ReadyBookMeta[] = [
  { key: "od1", label: "Oxford Discover 1", shortLabel: "OD1", curriculum: "oxford-discover-2e", level: 1, band: 1, unitCount: OD1_SETS.length },
  { key: "od2", label: "Oxford Discover 2", shortLabel: "OD2", curriculum: "oxford-discover-2e", level: 2, band: 2, unitCount: OD2_SETS.length },
  { key: "od3", label: "Oxford Discover 3", shortLabel: "OD3", curriculum: "oxford-discover-2e", level: 3, band: 3, unitCount: OD3_SETS.length },
  { key: "od4", label: "Oxford Discover 4", shortLabel: "OD4", curriculum: "oxford-discover-2e", level: 4, band: 3, unitCount: OD4_SETS.length },
  { key: "rh3", label: "Reach Higher 3", shortLabel: "RH3", curriculum: "reach-higher", level: 3, band: 3, unitCount: RH3_SETS.length },
] as const;

export const READY_SETS_BY_BOOK: Record<ReadyBookKey, QuestionSet[]> = {
  od1: OD1_SETS,
  od2: OD2_SETS,
  od3: OD3_SETS,
  od4: OD4_SETS,
  rh3: RH3_SETS,
};

export const READY_SETS: QuestionSet[] = READY_BOOKS.flatMap((b) => READY_SETS_BY_BOOK[b.key]);

/** Async wrapper so callers can migrate to split chunks without changing signatures. */
export function loadBookSets(book: ReadyBookKey): Promise<QuestionSet[]> {
  return Promise.resolve(READY_SETS_BY_BOOK[book] ?? []);
}

// A unit's key and its label, kept apart from content/lessonDecks/index.ts so the screens can use them
// without importing every unit (they read catalog.generated.ts and load a unit only when it is opened).
import type { Unit } from "./types";
import { unitLabel as courseUnitLabel } from "./curricula";

// Oxford Discover keys stay as they were ("L3 U12"); Reach Higher's are prefixed so
// the two books' unit numbers never collide.
export const unitKey = (u: Pick<Unit, "level" | "unit"> & { curriculum?: Unit["curriculum"] }) =>
  `${u.curriculum === "reach-higher" ? "RH " : u.curriculum === "hec-ielts-sl" ? "IELTS " : ""}L${u.level} U${u.unit}`;

export const unitLabel = (u: Pick<Unit, "curriculum" | "level" | "unit" | "title" | "book">) =>
  u.curriculum === "reach-higher"
    ? `Reach Higher ${u.book ?? u.level} · Unit ${u.unit}: ${u.title}`
    : courseUnitLabel(u);

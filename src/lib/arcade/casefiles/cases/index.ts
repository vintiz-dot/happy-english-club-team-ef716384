/**
 * The cases of Case Files. A case is data (../types.ts); this is the list the screen and the suite read.
 * A new case: one file here that builds a CaseFile for a band and a cover, one line below, and check.ts must pass
 * for every band and cover it is written for (scripts/pgtest/arcade-casefiles.test.mjs runs it).
 */
import type { Band } from "../../levels";
import type { CaseFile, Cover } from "../types";
import { cake } from "./cake";
import { lightsOut } from "./lightsOut";

/** The case a class of this band plays. `cover` is only honoured where the case allows it (never below band 2). */
export function caseFor(band: Band, cover: Cover = "theft"): CaseFile {
  return band === 0 ? cake() : lightsOut(band, cover);
}

/** Every case as it can be played: for the checker. */
export function everyCase(): CaseFile[] {
  return [cake(), lightsOut(1), lightsOut(2), lightsOut(2, "murder"), lightsOut(3), lightsOut(3, "murder")];
}

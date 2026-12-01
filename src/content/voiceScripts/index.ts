// Every daily reading script, by band (owner, 1 Dec 2026, O3). The rules for which band
// and which script a lesson reads are in src/lib/voiceScripts.ts; this file only lists
// the content. scripts/pgtest/voice-scripts.test.mjs checks every script.
import type { DailyScript, ScriptBand } from "@/lib/voiceScripts";
import { PICTURE_SCRIPTS } from "./picture";
import { JUNIOR_SCRIPTS } from "./junior";
import { TEEN_SCRIPTS } from "./teen";

export const SCRIPTS: Record<ScriptBand, DailyScript[]> = {
  picture: PICTURE_SCRIPTS,
  junior: JUNIOR_SCRIPTS,
  teen: TEEN_SCRIPTS,
};

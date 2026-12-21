/**
 * Browser re-export of the ONE canonical brand and wake-phrase config file
 * (`supabase/functions/_lib/pinky-config.ts`).
 *
 * Do not define or duplicate assistantName, wakePhrase, or appName anywhere else.
 */
export {
  BRAND_DISPLAY_NAME,
  PINKY_CONFIG,
  WAKE_PARTIAL_HOLD,
  normalizeWakeText,
  wakeWordsOf,
  wakeGreetingVariants,
  wakeNameVariants,
  buildWakeDecoys,
  buildWakeGrammar,
  evaluateVoskWake,
  matchWakeTranscript,
  isWakeCutAtEnd,
  stripWakePrefix,
  formatWakeDisplay,
  pinkyCopy,
  type AssistantBrandConfig,
} from "../../../supabase/functions/_lib/pinky-config";

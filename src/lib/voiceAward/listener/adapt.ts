/**
 * Learning from a Confirm (owner, 5 Dec 2026: "Heard HEC, but it did not sound like you", six
 * times in two minutes). A command that scored just under the teacher check is not dropped: its
 * card waits for the teacher's Confirm (engine.ts NEAR_MISS_MARGIN). A Confirm is the teacher
 * saying "that was me", so the voiceprint moves towards that clip:
 *   - the speaker centre takes 15% of the clip's embedding (the microphone, the room and the
 *     command voice it actually hears in class, not only the quiet reading it was made from);
 *   - the threshold for a clip of that length comes down to just under the clip's score, never
 *     below LEARN_FLOOR, so the next command like it passes on its own.
 * Learning never makes the check stricter. createdAt stays, so the listener is not restarted.
 *
 * Pure: imports only dsp and the profile type.
 */
import type { VoiceprintProfile } from "../listenerApi";
import { l2normalise } from "./dsp";

/** Share of the confirmed clip in the new centre. */
export const LEARN_WEIGHT = 0.15;
/** The threshold lands this far under the confirmed clip's score. */
export const LEARN_MARGIN = 0.03;
/** Learning never takes a threshold below this. */
export const LEARN_FLOOR = 0.25;

const r4 = (v: number) => Math.round(v * 1e4) / 1e4;

export function learnFromConfirmed(
  profile: VoiceprintProfile,
  clip: { embedding: number[]; score: number; seconds: number },
): VoiceprintProfile {
  const e = clip.embedding;
  if (!Array.isArray(e) || e.length !== profile.embedding.length || !Number.isFinite(clip.score)) return profile;
  const mixed = new Float32Array(e.length);
  for (let i = 0; i < e.length; i++) mixed[i] = (1 - LEARN_WEIGHT) * profile.embedding[i] + LEARN_WEIGHT * e[i];
  const centre = l2normalise(mixed);
  const target = Math.max(LEARN_FLOOR, clip.score - LEARN_MARGIN);
  const long = profile.threshold;
  const short = typeof profile.shortThreshold === "number" && Number.isFinite(profile.shortThreshold) ? Math.min(profile.shortThreshold, long) : long;
  // A short command teaches the short threshold; a long one (3 s or more) both.
  const newShort = r4(Math.min(short, target));
  const newLong = r4(clip.seconds >= 3 ? Math.min(long, target) : long);
  return {
    ...profile,
    embedding: Array.from(centre, (v) => Math.round(v * 1e6) / 1e6),
    threshold: Math.max(newLong, newShort),
    shortThreshold: newShort,
    learned: (profile.learned ?? 0) + 1,
  };
}

/**
 * A two-channel kit (7 Dec 2026, src/lib/recorder/twoChannel.ts): the side of the receiver that is the teacher's,
 * as the class recorder's microphone check saved it on this laptop. Voice points and the voice set-up then hear the
 * teacher's side only, never the students' mic mixed in.
 */
import { loadProfile } from "@/lib/recorder/devices";
import { sameMicLabel } from "./listener/closeMic";

export function teacherSideFor(userId: string | null) {
  return (label: string | null): 0 | 1 | null => {
    const rec = userId && label ? loadProfile(userId) : null;
    if (!rec?.twoChannel || rec.teacherOnPhone || !sameMicLabel(label, rec.teacher?.label)) return null;
    return rec.twoChannel.teacherChannel;
  };
}

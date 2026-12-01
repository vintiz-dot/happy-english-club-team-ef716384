import { cn } from "@/lib/utils";

/**
 * VoiceGroups (src/components/lessonMonitor/VoiceGroups.tsx) is another session's file. Until its owner changes it
 * (docs/project-aurelia/status/C5-LI.md, "Needs the lead"), both of its homes reach it from outside with the same
 * classes, so they agree (Aurelia C5, R8 Minor 6: the pilot reader drew it unframed, at 36 px and spinning):
 *
 * - VOICE_GROUPS_TARGETS: its "Another child" list, each group's Play buttons and each line's Play are 44 px tall, and
 *   its saving mark stands still (no spin under any motion setting; it keeps its name "Saving").
 * - VOICE_GROUPS_FRAME: the same, and inside the workspace's Section its outer card goes and each group's bordered box
 *   becomes a hairline row, so Who spoke reads like the regions around it. Nothing is hidden.
 */
export const VOICE_GROUPS_TARGETS = cn(
  "[&_select]:min-h-hec-target [&_[data-group-spans]_button]:min-h-hec-target [&_[data-voice-group]_li>button]:min-h-hec-target",
  "[&_.animate-spin]:animate-none",
);

export const VOICE_GROUPS_FRAME = cn(
  "[&>section]:rounded-none [&>section]:border-0 [&>section]:bg-transparent [&>section]:p-0 [&>section]:shadow-none",
  "[&_[data-voice-group]]:rounded-none [&_[data-voice-group]]:border-x-0 [&_[data-voice-group]]:border-t-0 [&_[data-voice-group]]:border-b",
  "[&_[data-voice-group]]:border-hec-line [&_[data-voice-group]]:bg-transparent [&_[data-voice-group]]:px-0 [&_[data-voice-group]]:pb-4",
  VOICE_GROUPS_TARGETS,
);

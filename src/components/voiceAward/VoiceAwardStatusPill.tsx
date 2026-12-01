/**
 * The floating voice points pill (owner, 27 Nov 2026): the mic state, so a
 * teacher never wonders whether it is listening.
 *
 * Since 1 Dec 2026 the pill lives in the header beside the bell
 * (VoiceStatusPill). The provider draws this floating one ONLY while no header
 * pill is on screen (a page without the app's header), fixed bottom-left,
 * clear of the tools button (bottom-right) and the card (bottom-centre). Same
 * button, same words.
 */
import { VoicePillButton } from "@/components/voiceAward/VoiceStatusPill";
import { useVoiceAward } from "@/contexts/VoiceAwardContext";

export function VoiceAwardStatusPill() {
  const { pill } = useVoiceAward();
  if (pill.state === "hidden") return null;
  return (
    <div
      className={
        "fixed bottom-4 left-4 z-40 rounded-full border shadow-hec-2 md:bottom-6 md:left-6 " +
        (pill.tone === "bad" ? "border-hec-danger/40 bg-hec-danger-tint" : "border-hec-line-strong bg-hec-raised")
      }
    >
      <VoicePillButton alwaysLabel />
    </div>
  );
}

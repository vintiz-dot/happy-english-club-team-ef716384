/**
 * Voice points in the account menu (owner, 1 Dec 2026, decision O6).
 *
 * The teacher's own switch for this device and the voice set-up:
 *   VOICE POINTS
 *   (o) Listening for HEC   ( ) Off          always (10 Dec 2026: no voiceprint is needed to switch it on)
 *   Not listening yet. / Start listening now  while it waits for a tap (menuText: the menu's own words)
 *   Set up my voice (optional)... / Redo my voice set-up...
 *   Forget my voice on this device           (chosen twice: the first asks)
 *
 * The menu stays open when the switch is changed (like Appearance and Sound).
 * "Set up my voice..." calls `onSetUp`; the account menu opens the set-up once
 * it has closed (`openSetup()` from useVoiceAward, in onCloseAutoFocus), and
 * the dialog itself is owned by the provider, so the closing menu cannot
 * unmount it. Renders nothing for anyone who is not a teacher or an admin.
 */
import { useState } from "react";
import { AudioLines, Globe, Mic, MicOff, Sparkles, Trash2 } from "lucide-react";
import {
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useVoiceAward } from "@/contexts/VoiceAwardContext";
import { PINKY_CONFIG, pinkyCopy } from "@/lib/pinky/brand";
import { updatePinkyPrefs, usePinkyPrefs } from "@/lib/pinky/prefs";
import { menuText } from "@/lib/voiceAward/alwaysOn";

export function VoiceMenuSection({ onSetUp }: { onSetUp: () => void }) {
  const { allowed, profileState, pref, setPref, forgetVoice, pill, start, wrongMic } = useVoiceAward();
  const prefs = usePinkyPrefs();
  const copy = pinkyCopy(prefs.lang, PINKY_CONFIG);
  const vi = prefs.lang === "vi";
  const [confirmForget, setConfirmForget] = useState(false);
  if (!allowed) return null;
  const ready = profileState === "ready";
  const stored = ready || profileState === "outdated";
  // The menu's own words: the pill's "tap here" has no "here" in a menu (menuText), and a start item instead.
  const menu = pill.state !== "hidden" && pill.state !== "listening" ? menuText(pill.state, pill.detail) : null;
  return (
    <>
      <DropdownMenuLabel id="hec-voice" className="px-3 pb-1 pt-2 text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
        {copy.sectionTitle}
      </DropdownMenuLabel>
      {(
        <DropdownMenuRadioGroup aria-labelledby="hec-voice" value={pref ? "on" : "off"} onValueChange={(v) => setPref(v === "on")}>
          <DropdownMenuRadioItem value="on" onSelect={(e) => e.preventDefault()}>
            <Mic className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
            {copy.listeningForWake}
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="off" onSelect={(e) => e.preventDefault()}>
            <MicOff className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
            {vi ? "Tắt" : "Off"}
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      )}
      {pref && menu && (
        <>
          <p className="whitespace-normal px-3 pb-2 text-hec-caption text-hec-ink-soft">{menu.line}</p>
          {menu.start ? (
            // The same as a tap on the pill: a menu choice is a tap, so the browser lets the microphone start.
            <DropdownMenuItem onSelect={() => start()}>
              <Mic className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
              {menu.start}
            </DropdownMenuItem>
          ) : null}
        </>
      )}
      {pref && wrongMic && (
        <p data-voice-wrong-mic className="whitespace-normal px-3 pb-2 text-hec-caption font-medium text-hec-danger">
          {vi
            ? `Đang nghe bằng “${wrongMic.used}”, không phải “${wrongMic.wanted}”. Hãy cắm lại micro của thầy cô.`
            : `Listening with “${wrongMic.used}”, not “${wrongMic.wanted}”. Plug your microphone back in.`}
        </p>
      )}
      <DropdownMenuItem
        onSelect={(e) => {
          e.preventDefault();
          updatePinkyPrefs({ barOpen: !prefs.barOpen });
        }}
      >
        <Sparkles className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
        {prefs.barOpen
          ? copy.closeBar
          : vi
            ? `Mở thanh hỏi ${copy.assistantName}`
            : `Open Ask ${copy.assistantName} bar`}
      </DropdownMenuItem>
      <DropdownMenuItem
        onSelect={(e) => {
          e.preventDefault();
          updatePinkyPrefs({ lang: vi ? "en" : "vi" });
        }}
      >
        <Globe className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
        {vi
          ? `Ngôn ngữ ${copy.assistantName}: Tiếng Việt (đổi sang EN)`
          : `${copy.assistantName} language: English (switch to VI)`}
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={onSetUp}>
        <AudioLines className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
        {ready
          ? vi
            ? "Thu lại mẫu giọng của tôi…"
            : "Redo my voice set-up…"
          : vi
            ? "Cài đặt mẫu giọng (tùy chọn)…"
            : "Set up my voice (optional)…"}
      </DropdownMenuItem>
      {stored && (
        <DropdownMenuItem
          onSelect={(e) => {
            if (!confirmForget) {
              // First choice: ask, and keep the menu open.
              e.preventDefault();
              setConfirmForget(true);
              return;
            }
            setConfirmForget(false);
            void forgetVoice();
          }}
        >
          <Trash2 className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
          {confirmForget
            ? vi
              ? "Xác nhận xóa mẫu giọng trên thiết bị này"
              : "Yes, forget my voice on this device"
            : vi
              ? "Xóa mẫu giọng trên thiết bị này"
              : "Forget my voice on this device"}
        </DropdownMenuItem>
      )}
      {confirmForget && (
        <p className="whitespace-normal px-3 pb-2 text-hec-caption text-hec-ink-soft" aria-live="polite">
          {vi
            ? "Thao tác này xóa mẫu giọng khỏi trình duyệt này. Bấm lại lần nữa để xác nhận."
            : "This deletes your voiceprint from this browser. Choose it again to confirm."}
        </p>
      )}
      <DropdownMenuSeparator />
    </>
  );
}

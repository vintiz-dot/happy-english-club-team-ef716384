/**
 * Floating Pinky classroom assistant overlays (Ivory / Project Aurelia tokens):
 *  - Pending mutating plan confirmation strip ("Do it" / "Cancel" when `autoDo` is off or voice is unsure)
 *  - "That was me" one-tap voiceprint adaptation banner when a wake clip was rejected
 *  - Answer card when Pinky answers a classroom, student, or HEC LMS question
 *  - Optional floating Ask Pinky bar (`prefs.barOpen`) to type or trigger classroom commands
 *
 * Every assistant name, wake phrase, and app name is read from `PINKY_CONFIG` (`@/lib/pinky/brand`).
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, Loader2, Mic, Send, Sparkles, Volume2, X } from "lucide-react";
import "@/styles/pinky.css";
import { ease, motionDur, useMotionLevel } from "@/components/fx/motion";
import { PINKY_CONFIG, pinkyCopy } from "@/lib/pinky/brand";
import { updatePinkyPrefs, usePinkyPrefs } from "@/lib/pinky/prefs";
import { speakPinkyReply, stopPinkySpeech } from "@/lib/pinky/speech";
import {
  cancelPinkyPendingPlan,
  claimPinkyRejectedVoice,
  confirmPinkyPendingPlan,
  patchPinkyUiState,
  submitPinkyInstruction,
  usePinkyUiState,
} from "@/lib/pinky/state";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring";

export function PinkyAssistant({ onTalk }: { onTalk?: () => void }) {
  const prefs = usePinkyPrefs();
  const ui = usePinkyUiState();
  const motionLevel = useMotionLevel();
  const copy = pinkyCopy(prefs.lang, PINKY_CONFIG);
  const vi = prefs.lang === "vi";
  const [draft, setDraft] = useState("");
  const [copied, setCopied] = useState(false);

  // Auto-expire the "That was me" learning prompt after 9 seconds
  useEffect(() => {
    if (!ui.rejectedVoice) return;
    const t = window.setTimeout(() => {
      patchPinkyUiState({ rejectedVoice: null });
    }, 9000);
    return () => window.clearTimeout(t);
  }, [ui.rejectedVoice]);

  if (typeof document === "undefined") return null;

  const full = motionLevel === "full";
  const off = motionLevel === "off";
  const enter = off ? false : full ? { opacity: 0, y: 8 } : { opacity: 0 };
  const exit = off
    ? { opacity: 0, transition: { duration: 0 } }
    : full
      ? { opacity: 0, y: 6, transition: { duration: motionDur.menu, ease } }
      : { opacity: 0, transition: { duration: motionDur.menu, ease } };
  const trans = off ? { duration: 0 } : { duration: motionDur.tab, ease };

  const quickChips = vi
    ? [
        "Hẹn giờ 3 phút",
        "Chọn ngẫu nhiên một bạn",
        "Ai nhiều điểm nhất tháng này?",
        "Mở điểm danh",
      ]
    : [
        "Start a 3 minute timer",
        "Pick a student",
        "Who has the most points this month?",
        "Open attendance",
      ];

  const onSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || ui.askBusy) return;
    setDraft("");
    await submitPinkyInstruction(text);
  };

  return createPortal(
    <>
      {/* 1. Pending mutating plan confirmation strip (shown only for DB/point mutations when autoDo is off or unsure) */}
      <div className="pointer-events-none fixed bottom-24 left-1/2 z-[10004] -translate-x-1/2">
        <AnimatePresence>
          {ui.pendingPlan && (
            <motion.div
              key="pinky-plan-strip"
              role="alertdialog"
              aria-label={`${copy.assistantName} plan`}
              className="pk-strip pk-strip-active"
              style={{ pointerEvents: "auto" }}
              onMouseDown={(e) => e.preventDefault()}
              onPointerDown={(e) => e.stopPropagation()}
              data-pinky-plan-strip
              initial={enter}
              animate={{ opacity: 1, y: 0 }}
              exit={exit}
              transition={trans}
            >
              <span className="pk-strip-orb pk-strip-orb-brass" aria-hidden>
                <Sparkles className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1 pr-1">
                <p className="whitespace-normal break-words text-hec-caption font-medium text-hec-ink-soft">
                  {copy.assistantName}: &ldquo;{ui.pendingPlan.heardText}&rdquo;
                </p>
                <p className="whitespace-normal break-words text-hec-small font-semibold leading-snug text-hec-ink">
                  {ui.pendingPlan.summary}
                </p>
                {ui.pendingPlan.notSaved && (
                  <p className="mt-0.5 text-hec-caption font-semibold text-hec-danger" role="alert">
                    {vi ? "Chưa lưu được" : "Not saved"}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void confirmPinkyPendingPlan()}
                  className={`inline-flex min-h-hec-target min-w-hec-target items-center justify-center gap-1.5 rounded-hec-md bg-hec-action px-3.5 text-hec-small font-semibold text-hec-on-action transition-colors duration-hec-hover hover:bg-hec-action/90 ${FOCUS}`}
                >
                  <Check className="h-4 w-4" aria-hidden />
                  {vi ? "Làm luôn" : "Do it"}
                </button>
                <button
                  type="button"
                  onClick={() => cancelPinkyPendingPlan()}
                  aria-label={copy.cancelledSpoken}
                  className={`grid min-h-hec-target min-w-hec-target place-items-center rounded-hec-md border border-hec-line-strong bg-hec-raised text-hec-ink transition-colors duration-hec-hover hover:bg-hec-sunken ${FOCUS}`}
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 2. "That was me" one-tap voiceprint adaptation banner */}
      <div className="pointer-events-none fixed bottom-24 left-1/2 z-[10004] -translate-x-1/2">
        <AnimatePresence>
          {ui.rejectedVoice && !ui.pendingPlan && (
            <motion.div
              key="pinky-rejected-voice"
              role="status"
              aria-live="polite"
              className="pk-strip"
              style={{ pointerEvents: "auto" }}
              onMouseDown={(e) => e.preventDefault()}
              onPointerDown={(e) => e.stopPropagation()}
              data-pinky-rejected-voice
              initial={enter}
              animate={{ opacity: 1, y: 0 }}
              exit={exit}
              transition={trans}
            >
              <span className="pk-strip-orb" aria-hidden>
                <Mic className="h-4 w-4" />
              </span>
              <p className="min-w-0 flex-1 whitespace-normal break-words text-hec-small font-medium leading-snug text-hec-ink">
                {copy.rejectedNotYou}
              </p>
              <button
                type="button"
                onClick={() => void claimPinkyRejectedVoice()}
                className={`inline-flex min-h-hec-target shrink-0 items-center justify-center rounded-hec-md bg-hec-action px-3.5 text-hec-small font-semibold text-hec-on-action transition-colors duration-hec-hover hover:bg-hec-action/90 ${FOCUS}`}
              >
                {copy.thatWasMe}
              </button>
              <button
                type="button"
                onClick={() => patchPinkyUiState({ rejectedVoice: null })}
                aria-label={vi ? "Đóng" : "Dismiss"}
                className={`grid min-h-hec-target min-w-hec-target shrink-0 place-items-center rounded-hec-md text-hec-ink-soft transition-colors duration-hec-hover hover:bg-hec-sunken hover:text-hec-ink ${FOCUS}`}
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 3. Pinky Q&A Answer Card */}
      <div
        className={
          "pointer-events-none fixed left-1/2 z-[10002] w-[min(94vw,40rem)] -translate-x-1/2 " +
          (prefs.barOpen ? "bottom-36" : "bottom-6")
        }
      >
        <AnimatePresence>
          {ui.answerCard && (
            <motion.div
              key={ui.answerCard.at}
              role="region"
              aria-label={`${copy.assistantName} answer`}
              onPointerDown={(e) => e.stopPropagation()}
              style={{ pointerEvents: "auto" }}
              data-pinky-answer-card
              initial={enter}
              animate={{ opacity: 1, y: 0 }}
              exit={exit}
              transition={trans}
              className="rounded-hec-lg border border-hec-line-strong bg-hec-raised p-4 text-hec-ink shadow-hec-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="pk-strip-orb !h-8 !w-8" aria-hidden>
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-hec-caption font-semibold uppercase tracking-wider text-hec-brass">
                      {copy.assistantName} • {copy.appName}
                    </p>
                    {ui.answerCard.question && (
                      <p className="whitespace-normal break-words text-hec-caption text-hec-ink-soft">
                        &ldquo;{ui.answerCard.question}&rdquo;
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      void speakPinkyReply(ui.answerCard!.answer, { force: true, lang: prefs.lang })
                    }
                    title={vi ? "Đọc to" : "Read aloud"}
                    aria-label={vi ? "Đọc to" : "Read aloud"}
                    className={`grid min-h-hec-target min-w-hec-target place-items-center rounded-hec-md text-hec-ink-soft transition-colors duration-hec-hover hover:bg-hec-sunken hover:text-hec-ink ${FOCUS}`}
                  >
                    <Volume2 className="h-4 w-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(ui.answerCard!.answer);
                      setCopied(true);
                      window.setTimeout(() => setCopied(false), 1500);
                    }}
                    title={copied ? (vi ? "Đã sao chép" : "Copied") : vi ? "Sao chép" : "Copy"}
                    aria-label={copied ? (vi ? "Đã sao chép" : "Copied") : vi ? "Sao chép" : "Copy"}
                    className={`grid min-h-hec-target min-w-hec-target place-items-center rounded-hec-md text-hec-ink-soft transition-colors duration-hec-hover hover:bg-hec-sunken hover:text-hec-ink ${FOCUS}`}
                  >
                    {copied ? (
                      <Check className="h-4 w-4 text-hec-leaf" aria-hidden />
                    ) : (
                      <Copy className="h-4 w-4" aria-hidden />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopPinkySpeech();
                      patchPinkyUiState({ answerCard: null });
                    }}
                    aria-label={vi ? "Đóng câu trả lời" : "Close answer"}
                    className={`grid min-h-hec-target min-w-hec-target place-items-center rounded-hec-md text-hec-ink-soft transition-colors duration-hec-hover hover:bg-hec-sunken hover:text-hec-ink ${FOCUS}`}
                  >
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                </div>
              </div>
              <p className="mt-2.5 whitespace-pre-line break-words text-hec-body leading-relaxed text-hec-ink">
                {ui.answerCard.answer}
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 4. Floating Ask Pinky Bar */}
      <div className="pointer-events-none fixed bottom-5 left-1/2 z-[10001] -translate-x-1/2">
        <AnimatePresence>
          {prefs.barOpen && (
            <motion.div
              key="pinky-aibar"
              role="region"
              aria-label={copy.barTitle}
              className="pk-aibar p-3"
              style={{ pointerEvents: "auto" }}
              onPointerDown={(e) => e.stopPropagation()}
              data-pinky-aibar
              initial={enter}
              animate={{ opacity: 1, y: 0 }}
              exit={exit}
              transition={trans}
            >
              <form onSubmit={(e) => void onSend(e)} className="flex items-center gap-2">
                <span className="pk-strip-orb !h-9 !w-9" aria-hidden>
                  {ui.askBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                </span>
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={copy.barPlaceholderWide}
                  aria-label={copy.barTitle}
                  disabled={ui.askBusy}
                  className={`min-h-hec-target min-w-0 flex-1 rounded-hec-md bg-transparent px-2 text-hec-small text-hec-ink placeholder:text-hec-ink-soft ${FOCUS}`}
                />
                <button
                  type="button"
                  onClick={() => updatePinkyPrefs({ lang: prefs.lang === "vi" ? "en" : "vi" })}
                  title={vi ? "Đổi ngôn ngữ EN / VI" : "Toggle EN / VI language"}
                  className={`inline-flex min-h-hec-target min-w-hec-target items-center justify-center rounded-hec-md border border-hec-line-strong bg-hec-raised px-2.5 text-hec-caption font-semibold uppercase text-hec-ink transition-colors duration-hec-hover hover:bg-hec-sunken ${FOCUS}`}
                >
                  {prefs.lang.toUpperCase()}
                </button>
                {onTalk && (
                  <button
                    type="button"
                    onClick={onTalk}
                    title={copy.sayWakeHint}
                    aria-label={vi ? `Nói với ${copy.assistantName}` : `Talk to ${copy.assistantName}`}
                    className={`grid min-h-hec-target min-w-hec-target shrink-0 place-items-center rounded-hec-md border border-hec-line-strong bg-hec-raised text-hec-ink transition-colors duration-hec-hover hover:bg-hec-sunken ${FOCUS}`}
                  >
                    <Mic className="h-4 w-4" aria-hidden />
                  </button>
                )}
                <button
                  type="submit"
                  disabled={!draft.trim() || ui.askBusy}
                  aria-label={
                    vi ? `Gửi tới ${copy.assistantName}` : `Send to ${copy.assistantName}`
                  }
                  className={`grid min-h-hec-target min-w-hec-target shrink-0 place-items-center rounded-hec-md bg-hec-action text-hec-on-action transition-colors duration-hec-hover hover:bg-hec-action/90 disabled:opacity-40 ${FOCUS}`}
                >
                  <Send className="h-4 w-4" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => updatePinkyPrefs({ barOpen: false })}
                  aria-label={copy.closeBar}
                  title={copy.closeBar}
                  className={`grid min-h-hec-target min-w-hec-target shrink-0 place-items-center rounded-hec-md text-hec-ink-soft transition-colors duration-hec-hover hover:bg-hec-sunken hover:text-hec-ink ${FOCUS}`}
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </form>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {quickChips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={ui.askBusy}
                    onClick={() => void submitPinkyInstruction(chip)}
                    className={`min-h-hec-target rounded-hec-md border border-hec-line bg-hec-sunken px-3 text-hec-caption font-medium text-hec-ink transition-colors duration-hec-hover hover:border-hec-brass hover:bg-hec-surface ${FOCUS}`}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>,
    document.body,
  );
}

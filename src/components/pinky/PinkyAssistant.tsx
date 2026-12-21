/**
 * Floating Pinky classroom assistant overlays:
 *  - Pending multi-step plan confirmation strip ("Do it" / "Cancel" when `autoDo` is off)
 *  - "That was me" one-tap voiceprint adaptation banner when a wake clip was rejected
 *  - Answer card when Pinky answers a classroom, student, or HEC LMS question
 *  - Optional floating Ask Pinky bar (`prefs.barOpen`) to type or trigger classroom commands
 *
 * Every assistant name, wake phrase, and app name is read from `PINKY_CONFIG` (`@/lib/pinky/brand`).
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Copy, Loader2, Mic, Send, Sparkles, Volume2, X } from "lucide-react";
import "@/styles/pinky.css";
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

export function PinkyAssistant({ onTalk }: { onTalk?: () => void }) {
  const prefs = usePinkyPrefs();
  const ui = usePinkyUiState();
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
      {/* 1. Pending multi-step plan confirmation strip (shown when autoDo is off) */}
      {ui.pendingPlan && (
        <div
          role="alertdialog"
          aria-label={`${copy.assistantName} plan`}
          className="pk-strip bottom-24"
          onMouseDown={(e) => e.preventDefault()}
          onPointerDown={(e) => e.stopPropagation()}
          data-pinky-plan-strip
        >
          <span className="pk-strip-orb" aria-hidden>
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1 pr-1">
            <p className="truncate text-xs font-medium opacity-75">
              {copy.assistantName}: &ldquo;{ui.pendingPlan.heardText}&rdquo;
            </p>
            <p className="truncate text-sm font-semibold">{ui.pendingPlan.summary}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => void confirmPinkyPendingPlan()}
              className="inline-flex min-h-9 items-center gap-1 rounded-full bg-pink-600 px-3.5 text-xs font-semibold text-white hover:bg-pink-500"
            >
              <Check className="h-3.5 w-3.5" aria-hidden />
              {vi ? "Làm luôn" : "Do it"}
            </button>
            <button
              type="button"
              onClick={() => cancelPinkyPendingPlan()}
              aria-label={copy.cancelledSpoken}
              className="grid h-9 w-9 place-items-center rounded-full border border-slate-300/70 bg-white/80 text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
      )}

      {/* 2. "That was me" one-tap voiceprint adaptation banner */}
      {ui.rejectedVoice && !ui.pendingPlan && (
        <div
          role="status"
          aria-live="polite"
          className="pk-strip bottom-24"
          onMouseDown={(e) => e.preventDefault()}
          onPointerDown={(e) => e.stopPropagation()}
          data-pinky-rejected-voice
        >
          <span className="pk-strip-orb" aria-hidden>
            <Mic className="h-4 w-4" />
          </span>
          <p className="min-w-0 flex-1 text-xs font-medium sm:text-sm">
            {copy.rejectedNotYou}
          </p>
          <button
            type="button"
            onClick={() => void claimPinkyRejectedVoice()}
            className="shrink-0 rounded-full bg-pink-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-pink-500"
          >
            {copy.thatWasMe}
          </button>
          <button
            type="button"
            onClick={() => patchPinkyUiState({ rejectedVoice: null })}
            aria-label={vi ? "Đóng" : "Dismiss"}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-700/60"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      )}

      {/* 3. Pinky Q&A Answer Card */}
      {ui.answerCard && (
        <div
          role="region"
          aria-label={`${copy.assistantName} answer`}
          onPointerDown={(e) => e.stopPropagation()}
          style={{ pointerEvents: "auto" }}
          data-pinky-answer-card
          className={
            "fixed left-1/2 z-[10002] w-[min(94vw,40rem)] -translate-x-1/2 rounded-2xl border border-slate-200/90 bg-white/95 p-4 text-slate-900 shadow-2xl backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-100 " +
            (prefs.barOpen ? "bottom-36" : "bottom-6")
          }
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="pk-strip-orb !h-7 !w-7" aria-hidden>
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-pink-600 dark:text-pink-400">
                  {copy.assistantName} • {copy.appName}
                </p>
                {ui.answerCard.question && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    &ldquo;{ui.answerCard.question}&rdquo;
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void speakPinkyReply(ui.answerCard!.answer, { force: true, lang: prefs.lang })}
                title={vi ? "Đọc to" : "Read aloud"}
                className="grid h-8 w-8 place-items-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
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
                className="grid h-8 w-8 place-items-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-600" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopPinkySpeech();
                  patchPinkyUiState({ answerCard: null });
                }}
                aria-label={vi ? "Đóng câu trả lời" : "Close answer"}
                className="grid h-8 w-8 place-items-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>
          <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed">
            {ui.answerCard.answer}
          </p>
        </div>
      )}

      {/* 4. Floating Ask Pinky Bar */}
      {prefs.barOpen && (
        <div
          role="region"
          aria-label={copy.barTitle}
          className="pk-aibar p-3"
          onPointerDown={(e) => e.stopPropagation()}
          data-pinky-aibar
        >
          <form onSubmit={(e) => void onSend(e)} className="flex items-center gap-2">
            <span className="pk-strip-orb !h-8 !w-8" aria-hidden>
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
              className="min-w-0 flex-1 bg-transparent px-1.5 py-1.5 text-sm outline-none placeholder:text-slate-400"
            />
            <button
              type="button"
              onClick={() => updatePinkyPrefs({ lang: prefs.lang === "vi" ? "en" : "vi" })}
              title={vi ? "Đổi ngôn ngữ EN / VI" : "Toggle EN / VI language"}
              className="rounded-full border border-slate-300/80 px-2.5 py-1 text-xs font-bold uppercase text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {prefs.lang.toUpperCase()}
            </button>
            {onTalk && (
              <button
                type="button"
                onClick={onTalk}
                title={copy.sayWakeHint}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-slate-300/80 text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Mic className="h-4 w-4" aria-hidden />
              </button>
            )}
            <button
              type="submit"
              disabled={!draft.trim() || ui.askBusy}
              aria-label={vi ? `Gửi tới ${copy.assistantName}` : `Send to ${copy.assistantName}`}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-pink-600 text-white hover:bg-pink-500 disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => updatePinkyPrefs({ barOpen: false })}
              aria-label={copy.closeBar}
              title={copy.closeBar}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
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
                className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-pink-50 hover:text-pink-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>
      )}
    </>,
    document.body,
  );
}

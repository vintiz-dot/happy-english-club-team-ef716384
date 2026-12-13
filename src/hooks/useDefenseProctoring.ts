/**
 * useDefenseProctoring — Gold-standard, transparent, kid-safe exam proctoring hook
 * for Defend My Level (both adaptive CAT and 3-stage tests).
 *
 * Industry-standard integrity & live-stage signals:
 *   1. Window minimize / tab switch (`visibilitychange`) with exact away-duration tracking
 *   2. Window focus loss (`blur` — split-screen / alt-tab / side translator)
 *   3. Paste & text-drop prevention (`paste`, `drop`, `beforeinput` insertFromPaste)
 *   4. Question copy & right-click menu blocking (prevents "Translate" / "Search Google")
 *   5. DevTools shortcut blocking (`F12`, `Ctrl/Cmd+Shift+I/J/C`, `Ctrl/Cmd+U`)
 *   6. Optional full-screen mode with exit detection (encouraged, never traps a child)
 *   7. Live 18s heartbeat + immediate stage-change updates so the Teacher Live View
 *      always shows every student's exact current question, skill, and focus state.
 *
 * Every event goes through `cefr-defense` (`action: "proctor_event"`), which verifies
 * the student owns the active test. Never crashes or blocks submission on network hiccups.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { ProctorEventType } from "@/lib/levelDefense/proctoring";

export interface ProctoringStageInfo {
  label: string;
  phase: string;
  questionNum: number;
  skill: string | null;
}

export interface UseDefenseProctoringOptions {
  enabled: boolean;
  testId: string | null;
  stage: ProctoringStageInfo;
  viBeneath?: boolean;
  invoke: (body: Record<string, unknown>) => Promise<unknown>;
}

export interface UseDefenseProctoringResult {
  isFullscreen: boolean;
  canFullscreen: boolean;
  enterFullscreen: () => Promise<void>;
  awayCount: number;
  pasteBlockedCount: number;
  lastNotice: string | null;
}

const HEARTBEAT_MS = 18_000;
const DEBOUNCE_MS = 2_000;

export function useDefenseProctoring({
  enabled,
  testId,
  stage,
  viBeneath = false,
  invoke,
}: UseDefenseProctoringOptions): UseDefenseProctoringResult {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [awayCount, setAwayCount] = useState(0);
  const [pasteBlockedCount, setPasteBlockedCount] = useState(0);
  const [lastNotice, setLastNotice] = useState<string | null>(null);

  const stageRef = useRef(stage);
  stageRef.current = stage;
  const invokeRef = useRef(invoke);
  invokeRef.current = invoke;

  const awaySinceRef = useRef<number | null>(null);
  const lastEventAtRef = useRef<Record<string, number>>({});
  const enteredFsRef = useRef(false);
  const startedTestIdRef = useRef<string | null>(null);
  const blurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const sendEvent = useCallback(
    (eventType: ProctorEventType, focused: boolean, details: Record<string, unknown> = {}) => {
      if (!enabled || !testId) return;
      const now = Date.now();
      if (eventType !== "heartbeat" && eventType !== "session_start") {
        const prev = lastEventAtRef.current[eventType] ?? 0;
        if (now - prev < DEBOUNCE_MS) return;
        lastEventAtRef.current[eventType] = now;
      }
      const st = stageRef.current;
      void invokeRef
        .current({
          action: "proctor_event",
          test_id: testId,
          event_type: eventType,
          stage_label: st.label,
          phase: st.phase,
          question_num: st.questionNum,
          skill: st.skill,
          focused,
          details,
        })
        .catch(() => {
          // Telemetry must never interrupt or crash a student's active test.
        });
    },
    [enabled, testId],
  );

  const warnChild = useCallback(
    (enMsg: string, viMsg: string) => {
      setLastNotice(enMsg);
      toast.warning(enMsg, viBeneath ? { description: viMsg } : undefined);
    },
    [viBeneath],
  );

  // 1. Session start + immediate sync whenever the student moves to a new question/stage
  useEffect(() => {
    if (!enabled || !testId) return;
    if (startedTestIdRef.current !== testId) {
      startedTestIdRef.current = testId;
      sendEvent("session_start", !document.hidden, {
        screen: `${window.innerWidth}x${window.innerHeight}`,
      });
    } else {
      sendEvent("heartbeat", !document.hidden);
    }
  }, [enabled, testId, stage.label, stage.phase, stage.questionNum, sendEvent]);

  // 2. Periodic 18s heartbeat while active
  useEffect(() => {
    if (!enabled || !testId) return;
    const timer = setInterval(() => {
      sendEvent("heartbeat", !document.hidden && document.hasFocus());
    }, HEARTBEAT_MS);
    return () => clearInterval(timer);
  }, [enabled, testId, sendEvent]);

  // 3. Visibility (minimize / tab switch), focus/blur, paste/drop/copy/contextmenu/devtools/fullscreen listeners
  useEffect(() => {
    if (!enabled || !testId) return;

    const handleVisibility = () => {
      if (blurTimerRef.current) {
        clearTimeout(blurTimerRef.current);
        blurTimerRef.current = null;
      }
      if (document.hidden) {
        awaySinceRef.current = Date.now();
        setAwayCount((n) => n + 1);
        sendEvent("tab_switch", false, { reason: "visibility_hidden" });
      } else {
        const awaySec = awaySinceRef.current ? Math.max(1, Math.round((Date.now() - awaySinceRef.current) / 1000)) : 0;
        awaySinceRef.current = null;
        sendEvent("heartbeat", true, awaySec ? { returned_after_seconds: awaySec } : {});
        if (awaySec > 0) {
          warnChild(
            `You left the test window for ${awaySec}s — your teacher was notified. Please stay on this page.`,
            `Con vừa rời khỏi màn hình bài kiểm tra ${awaySec} giây — giáo viên đã nhận được thông báo. Hãy ở lại trang này nhé.`,
          );
        }
      }
    };

    const handleBlur = () => {
      // Wait 350ms so a real tab-switch / minimize fires `visibilitychange` first without double-logging.
      if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
      blurTimerRef.current = setTimeout(() => {
        if (document.hidden) return;
        awaySinceRef.current = Date.now();
        setAwayCount((n) => n + 1);
        sendEvent("window_blur", false, { reason: "window_blur" });
      }, 350);
    };

    const handleFocus = () => {
      if (blurTimerRef.current) {
        clearTimeout(blurTimerRef.current);
        blurTimerRef.current = null;
      }
      if (awaySinceRef.current && !document.hidden) {
        const awaySec = Math.max(1, Math.round((Date.now() - awaySinceRef.current) / 1000));
        awaySinceRef.current = null;
        sendEvent("heartbeat", true, { returned_after_seconds: awaySec });
        warnChild(
          "Please keep your cursor inside the test window — your teacher can see when you click away.",
          "Con hãy giữ cửa sổ bài kiểm tra ở phía trước — giáo viên sẽ thấy khi con bấm ra ngoài.",
        );
      }
    };

    const blockPaste = (e: ClipboardEvent) => {
      e.preventDefault();
      const pastedText = e.clipboardData?.getData("text") ?? "";
      setPasteBlockedCount((n) => n + 1);
      sendEvent("paste_attempt", true, {
        pasted_chars: pastedText.length,
        target: (e.target as HTMLElement | null)?.tagName?.toLowerCase() ?? "document",
      });
      warnChild(
        "Pasting is disabled during Level Defence — please type your own words. Your teacher was notified.",
        "Không được dán văn bản trong khi làm bài — con hãy tự viết câu trả lời. Giáo viên đã nhận được thông báo.",
      );
    };

    const blockBeforeInput = (e: Event) => {
      const ie = e as InputEvent;
      if (ie.inputType === "insertFromPaste" || ie.inputType === "insertFromDrop") {
        e.preventDefault();
        setPasteBlockedCount((n) => n + 1);
        sendEvent("paste_attempt", true, {
          pasted_chars: typeof ie.data === "string" ? ie.data.length : 0,
          method: ie.inputType,
        });
        warnChild(
          "Pasting or dropping text is disabled during Level Defence — please type your own words.",
          "Không được dán hoặc kéo thả văn bản trong bài kiểm tra — con hãy tự gõ nhé.",
        );
      }
    };

    const blockDrop = (e: DragEvent) => {
      const txt = e.dataTransfer?.getData("text") ?? "";
      if (txt) {
        e.preventDefault();
        setPasteBlockedCount((n) => n + 1);
        sendEvent("paste_attempt", true, { pasted_chars: txt.length, method: "drag_drop" });
        warnChild(
          "Dragging text into the test is disabled — please type your own words.",
          "Không được kéo thả văn bản vào bài — con hãy tự gõ nhé.",
        );
      }
    };

    const blockCopy = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable = target && (target.tagName === "TEXTAREA" || target.tagName === "INPUT");
      if (inEditable) return; // Allow child to edit their own writing draft if needed; block copying prompts/passages
      e.preventDefault();
      sendEvent("copy_attempt", true, { target: target?.tagName?.toLowerCase() ?? "document" });
      warnChild(
        "Copying test questions is disabled during Level Defence.",
        "Không được sao chép câu hỏi trong khi làm bài kiểm tra.",
      );
    };

    const blockContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      sendEvent("context_menu", true);
    };

    const blockShortcuts = (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (
        e.key === "F12" ||
        (ctrl && e.shiftKey && ["i", "j", "c"].includes(k)) ||
        (ctrl && k === "u")
      ) {
        e.preventDefault();
        const shortcut = e.key === "F12" ? "F12" : `${e.metaKey ? "Cmd" : "Ctrl"}${e.shiftKey ? "+Shift" : ""}+${k.toUpperCase()}`;
        sendEvent("devtools_shortcut", true, { shortcut });
        warnChild(
          "Developer shortcuts are disabled during Level Defence.",
          "Phím tắt công cụ nhà phát triển bị khóa trong khi làm bài.",
        );
      }
    };

    const handleFullscreen = () => {
      const nowFs = !!document.fullscreenElement;
      setIsFullscreen(nowFs);
      if (nowFs) {
        enteredFsRef.current = true;
      } else if (enteredFsRef.current) {
        sendEvent("fullscreen_exit", !document.hidden);
        warnChild(
          "You left full-screen mode — your teacher was notified.",
          "Con vừa thoát chế độ toàn màn hình — giáo viên đã nhận được thông báo.",
        );
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("blur", handleBlur);
    window.addEventListener("focus", handleFocus);
    document.addEventListener("paste", blockPaste, true);
    document.addEventListener("beforeinput", blockBeforeInput, true);
    document.addEventListener("drop", blockDrop, true);
    document.addEventListener("copy", blockCopy, true);
    document.addEventListener("contextmenu", blockContextMenu, true);
    window.addEventListener("keydown", blockShortcuts, true);
    document.addEventListener("fullscreenchange", handleFullscreen);

    return () => {
      if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("blur", handleBlur);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("paste", blockPaste, true);
      document.removeEventListener("beforeinput", blockBeforeInput, true);
      document.removeEventListener("drop", blockDrop, true);
      document.removeEventListener("copy", blockCopy, true);
      document.removeEventListener("contextmenu", blockContextMenu, true);
      window.removeEventListener("keydown", blockShortcuts, true);
      document.removeEventListener("fullscreenchange", handleFullscreen);
    };
  }, [enabled, testId, sendEvent, warnChild]);

  const canFullscreen = typeof document !== "undefined" && typeof document.documentElement?.requestFullscreen === "function";

  const enterFullscreen = useCallback(async () => {
    try {
      if (document.documentElement?.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Some mobile browsers (iOS Safari) disallow requestFullscreen; ignore gracefully
    }
  }, []);

  return {
    isFullscreen,
    canFullscreen,
    enterFullscreen,
    awayCount,
    pasteBlockedCount,
    lastNotice,
  };
}

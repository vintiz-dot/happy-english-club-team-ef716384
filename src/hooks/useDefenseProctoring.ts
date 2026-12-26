/**
 * useDefenseProctoring — Gold-standard, transparent, kid-safe exam proctoring hook
 * for Defend My Level on BOTH Phones (iOS Safari, Android Chrome, iPad, Zalo) AND PC/Mac.
 *
 * Mobile-grade guaranteed delivery (fixes mobile OS suspension of async fetches):
 *   - Caches the active session's access token synchronously so `visibilitychange` (hidden),
 *     `pagehide`, `freeze` (Android Chrome Page Lifecycle), `blur`, and in-app route leave
 *     fire `fetch(..., { keepalive: true })` IMMEDIATELY with zero `await` before transmission.
 *   - Persists every away-event (`eventId`, `startedAt`, `stage`) synchronously to `localStorage`.
 *     When the student returns (`visibilitychange` visible, `pageshow`, `focus`, or page reload),
 *     we flush the exact `away_seconds` using the same `client_event_id`. The server deduplicates
 *     by `client_event_id` — so whether the phone delivered `keepalive` in the background OR froze
 *     the network until return, the event is recorded 100% of the time with ZERO double-counting.
 *
 * Integrity signals:
 *   1. Window minimize / app switch / phone home swipe / screen lock (`visibilitychange`, `pagehide`, `freeze`)
 *   2. Window focus loss (`blur` — split-screen / alt-tab / side translator)
 *   3. In-app navigation away from the test page while an active test is open
 *   4. Paste & text-drop blocking (`paste`, `beforeinput` insertFromPaste/Drop, `drop`)
 *   5. Question copy & right-click menu blocking (prevents "Translate" / "Search Google")
 *   6. DevTools shortcut blocking (`F12`, `Ctrl/Cmd+Shift+I/J/C`, `Ctrl/Cmd+U`)
 *   7. Full-screen mode encouragement with exit detection
 *   8. Live 18s heartbeat + immediate stage/word-count sync to the Teacher Live Monitor
 */
import { getSupabaseBaseUrl } from "@/lib/supabaseUrl";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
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
  /** Edge function endpoint for synchronous background keepalive fetches (defaults to "cefr-defense"). */
  functionName?: "cefr-defense" | "cefr-diagnostic";
  /** Optional mapper for keepalive/invoke payloads (e.g. token_proctor / student_proctor). */
  transformPayload?: (payload: Record<string, unknown>) => Record<string, unknown>;
  /** Allow keepalive using the publishable key when no user session exists (for /diagnostic/:token). */
  allowAnonKeepalive?: boolean;
  /** Expected pathname while active; navigating away in-app logs a leave event. */
  expectedPathname?: string;
}

export interface UseDefenseProctoringResult {
  isFullscreen: boolean;
  canFullscreen: boolean;
  enterFullscreen: () => Promise<void>;
  awayCount: number;
  pasteBlockedCount: number;
  lastNotice: string | null;
}

interface PendingAway {
  eventId: string;
  eventType: "tab_switch" | "window_blur";
  startedAt: number;
  stageLabel: string;
  phase: string;
  questionNum: number;
  skill: string | null;
  reason: string;
}

const HEARTBEAT_MS = 18_000;
const DEBOUNCE_MS = 1_500;
const SUPABASE_URL = getSupabaseBaseUrl() || undefined;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

const pendingKeyFor = (testId: string) => `hec-defend-proctor-away:${testId}`;
const makeEventId = () => `ev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

function readPendingAway(testId: string): PendingAway | null {
  try {
    const raw = localStorage.getItem(pendingKeyFor(testId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingAway;
    return parsed && parsed.eventId && parsed.startedAt ? parsed : null;
  } catch {
    return null;
  }
}

function writePendingAway(testId: string, item: PendingAway | null) {
  try {
    if (!item) localStorage.removeItem(pendingKeyFor(testId));
    else localStorage.setItem(pendingKeyFor(testId), JSON.stringify(item));
  } catch {
    /* private mode / storage full */
  }
}

export function useDefenseProctoring({
  enabled,
  testId,
  stage,
  viBeneath = false,
  invoke,
  functionName = "cefr-defense",
  transformPayload,
  allowAnonKeepalive = false,
  expectedPathname = "/student/defend-level",
}: UseDefenseProctoringOptions): UseDefenseProctoringResult {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [awayCount, setAwayCount] = useState(0);
  const [pasteBlockedCount, setPasteBlockedCount] = useState(0);
  const [lastNotice, setLastNotice] = useState<string | null>(null);

  const stageRef = useRef(stage);
  stageRef.current = stage;
  const invokeRef = useRef(invoke);
  invokeRef.current = invoke;
  const transformRef = useRef(transformPayload);
  transformRef.current = transformPayload;
  const accessTokenRef = useRef<string | null>(null);

  const lastEventAtRef = useRef<Record<string, number>>({});
  const enteredFsRef = useRef(false);
  const startedTestIdRef = useRef<string | null>(null);
  const blurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Cache the active JWT synchronously so background/unload keepalive fetches need ZERO `await`
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (alive) accessTokenRef.current = data.session?.access_token ?? null;
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_ev, session) => {
      accessTokenRef.current = session?.access_token ?? null;
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [enabled]);

  /** Synchronous keepalive POST directly to edge function so iOS/Android transmit even after app backgrounding. */
  const sendKeepalive = useCallback((payload: Record<string, unknown>): boolean => {
    const token = accessTokenRef.current ?? (allowAnonKeepalive ? SUPABASE_KEY : null);
    if (!token || !SUPABASE_URL || !SUPABASE_KEY) return false;
    try {
      void fetch(`${SUPABASE_URL}/functions/v1/${functionName}`, {
        method: "POST",
        keepalive: true,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          apikey: SUPABASE_KEY,
        },
        body: JSON.stringify(payload),
      }).catch(() => {
        /* localStorage recovery queue guarantees delivery when student returns */
      });
      return true;
    } catch {
      return false;
    }
  }, [allowAnonKeepalive, functionName]);

  const sendEvent = useCallback(
    (
      eventType: ProctorEventType,
      focused: boolean,
      details: Record<string, unknown> = {},
      opts: { useKeepalive?: boolean; clientEventId?: string; bypassDebounce?: boolean; stageOverride?: ProctoringStageInfo } = {},
    ) => {
      if (!enabled || !testId) return;
      const now = Date.now();
      if (!opts.bypassDebounce && eventType !== "heartbeat" && eventType !== "session_start") {
        const prev = lastEventAtRef.current[eventType] ?? 0;
        if (now - prev < DEBOUNCE_MS) return;
        lastEventAtRef.current[eventType] = now;
      }
      const st = opts.stageOverride ?? stageRef.current;
      const rawPayload: Record<string, unknown> = {
        action: "proctor_event",
        test_id: testId,
        event_type: eventType,
        stage_label: st.label,
        phase: st.phase,
        question_num: st.questionNum,
        skill: st.skill,
        focused,
        ...(opts.clientEventId ? { client_event_id: opts.clientEventId } : {}),
        details: {
          ...details,
          ...(opts.clientEventId ? { client_event_id: opts.clientEventId } : {}),
        },
      };
      const payload = transformRef.current ? transformRef.current(rawPayload) : rawPayload;

      if (opts.useKeepalive && sendKeepalive(payload)) return;
      void invokeRef.current(payload).catch(() => {
        /* Telemetry must never interrupt a student's active test */
      });
    },
    [enabled, testId, sendKeepalive],
  );

  const warnChild = useCallback(
    (enMsg: string, viMsg: string) => {
      setLastNotice(enMsg);
      toast.warning(enMsg, viBeneath ? { description: viMsg } : undefined);
    },
    [viBeneath],
  );

  /** Records an away departure synchronously (localStorage + keepalive fetch). */
  const recordLeave = useCallback(
    (eventType: "tab_switch" | "window_blur", reason: string) => {
      if (!enabled || !testId) return;
      // Avoid duplicate leave if already tracked as away (e.g., visibilitychange -> pagehide -> freeze)
      const existing = readPendingAway(testId);
      if (existing) return;

      const st = stageRef.current;
      const item: PendingAway = {
        eventId: makeEventId(),
        eventType,
        startedAt: Date.now(),
        stageLabel: st.label,
        phase: st.phase,
        questionNum: st.questionNum,
        skill: st.skill,
        reason,
      };
      writePendingAway(testId, item);
      setAwayCount((n) => n + 1);
      sendEvent(
        eventType,
        false,
        { reason },
        { useKeepalive: true, clientEventId: item.eventId, bypassDebounce: true },
      );
    },
    [enabled, testId, sendEvent],
  );

  /** Flushes any pending away-departure when student returns or reopens the test page. */
  const flushReturn = useCallback(
    (showToast: boolean) => {
      if (!enabled || !testId) return;
      const pending = readPendingAway(testId);
      if (!pending) return;
      writePendingAway(testId, null);
      setAwayCount((n) => Math.max(n, 1));
      const awaySec = Math.max(1, Math.round((Date.now() - pending.startedAt) / 1000));
      // Send with the SAME client_event_id:
      // - If keepalive already reached the server, server updates away_seconds + live_focused=true (NO double count).
      // - If mobile OS froze keepalive, server records the event right now with exact away_seconds!
      sendEvent(
        pending.eventType,
        true,
        { reason: pending.reason, away_seconds: awaySec },
        {
          clientEventId: pending.eventId,
          bypassDebounce: true,
          stageOverride: {
            label: pending.stageLabel,
            phase: pending.phase,
            questionNum: pending.questionNum,
            skill: pending.skill,
          },
        },
      );
      if (showToast) {
        warnChild(
          `You left the test screen for ${awaySec}s — your teacher was notified. Please stay on this page.`,
          `Con vừa rời khỏi màn hình bài kiểm tra ${awaySec} giây — giáo viên đã nhận được thông báo. Hãy ở lại trang này nhé.`,
        );
      }
    },
    [enabled, testId, sendEvent, warnChild],
  );

  // 1. Session start, pending-away recovery on reopen/reload, and immediate stage updates
  useEffect(() => {
    if (!enabled || !testId) return;
    if (startedTestIdRef.current !== testId) {
      startedTestIdRef.current = testId;
      // If the student closed the tab or navigated away earlier and came back, flush that away event immediately!
      if (readPendingAway(testId)) {
        flushReturn(true);
      }
      sendEvent("session_start", !document.hidden, {
        screen: `${window.innerWidth}x${window.innerHeight}`,
        mobile: /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || ""),
      });
    } else {
      sendEvent("heartbeat", !document.hidden);
    }
  }, [enabled, testId, stage.label, stage.phase, stage.questionNum, sendEvent, flushReturn]);

  // 2. Periodic 18s heartbeat while active
  useEffect(() => {
    if (!enabled || !testId) return;
    const timer = setInterval(() => {
      if (!document.hidden && readPendingAway(testId)) {
        flushReturn(false);
      } else {
        sendEvent("heartbeat", !document.hidden && document.hasFocus());
      }
    }, HEARTBEAT_MS);
    return () => clearInterval(timer);
  }, [enabled, testId, sendEvent, flushReturn]);

  // 3. Mobile + Desktop listeners: visibilitychange, pagehide/pageshow, freeze/resume, blur/focus, paste/drop/copy/contextmenu/devtools/fullscreen
  useEffect(() => {
    if (!enabled || !testId) return;

    const handleVisibility = () => {
      if (blurTimerRef.current) {
        clearTimeout(blurTimerRef.current);
        blurTimerRef.current = null;
      }
      if (document.hidden) {
        recordLeave("tab_switch", "visibility_hidden");
      } else {
        flushReturn(true);
      }
    };

    const handlePageHide = () => {
      recordLeave("tab_switch", "pagehide");
    };

    const handlePageShow = () => {
      if (!document.hidden) flushReturn(true);
    };

    const handleFreeze = () => {
      recordLeave("tab_switch", "mobile_freeze");
    };

    const handleResume = () => {
      if (!document.hidden) flushReturn(true);
    };

    const handleBlur = () => {
      // Wait 350ms so a real tab-switch / phone home swipe fires visibilitychange/pagehide first without double-logging.
      if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
      blurTimerRef.current = setTimeout(() => {
        if (document.hidden) return;
        recordLeave("window_blur", "window_blur");
      }, 350);
    };

    const handleFocus = () => {
      if (blurTimerRef.current) {
        clearTimeout(blurTimerRef.current);
        blurTimerRef.current = null;
      }
      if (!document.hidden) flushReturn(true);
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
      if (inEditable) return;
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
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("pageshow", handlePageShow);
    document.addEventListener("freeze", handleFreeze);
    document.addEventListener("resume", handleResume);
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
      // If the student navigated to another in-app page while the test is still active, record that leave!
      if (enabled && testId && window.location.pathname !== expectedPathname) {
        recordLeave("tab_switch", "navigated_away");
      }
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("pageshow", handlePageShow);
      document.removeEventListener("freeze", handleFreeze);
      document.removeEventListener("resume", handleResume);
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
  }, [enabled, testId, expectedPathname, sendEvent, warnChild, recordLeave, flushReturn]);

  const canFullscreen = typeof document !== "undefined" && typeof document.documentElement?.requestFullscreen === "function";

  const enterFullscreen = useCallback(async () => {
    try {
      if (document.documentElement?.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      /* mobile browsers may disallow requestFullscreen */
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

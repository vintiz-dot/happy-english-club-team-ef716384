/**
 * Reactive UI store bridging `VoiceAwardContext`, `VoiceListeningStrip`, `VoiceAwardTool`,
 * and `PinkyAssistant` (answers, pending multi-step confirmations, "That was me" learning,
 * and typed/chip Ask Pinky requests).
 */
import { useSyncExternalStore } from "react";

export const PINKY_PLAN_TTL_MS = 60_000;

export interface PinkyAnswerCard {
  question: string;
  answer: string;
  at: number;
  userId?: string | null;
}

export interface PinkyPendingPlan {
  summary: string;
  steps: any[];
  heardText: string;
  at: number;
  ttlMs?: number;
  userId?: string | null;
  notSaved?: boolean;
}

export interface PinkyRejectedVoice {
  embedding: number[];
  score: number;
  seconds: number;
  at: number;
  userId?: string | null;
}

export interface PinkyUiState {
  askBusy: boolean;
  answerCard: PinkyAnswerCard | null;
  pendingPlan: PinkyPendingPlan | null;
  rejectedVoice: PinkyRejectedVoice | null;
}

const EMPTY_UI_STATE: PinkyUiState = {
  askBusy: false,
  answerCard: null,
  pendingPlan: null,
  rejectedVoice: null,
};

let uiState: PinkyUiState = { ...EMPTY_UI_STATE };
let activeOwnerUserId: string | null = null;
let planExpiryTimer: ReturnType<typeof setTimeout> | null = null;

const subs = new Set<() => void>();

function notify(): void {
  subs.forEach((fn) => fn());
}

function clearPlanExpiryTimer(): void {
  if (planExpiryTimer !== null) {
    clearTimeout(planExpiryTimer);
    planExpiryTimer = null;
  }
}

export function isPinkyPlanExpired(
  plan: PinkyPendingPlan | null | undefined,
  now = Date.now(),
): boolean {
  if (!plan || !Number.isFinite(plan.at)) return true;
  const ttl = Number.isFinite(plan.ttlMs) && (plan.ttlMs ?? 0) > 0 ? Number(plan.ttlMs) : PINKY_PLAN_TTL_MS;
  return now - plan.at >= ttl;
}

function schedulePlanExpiry(plan: PinkyPendingPlan | null): void {
  clearPlanExpiryTimer();
  if (!plan) return;
  const ttl = Number.isFinite(plan.ttlMs) && (plan.ttlMs ?? 0) > 0 ? Number(plan.ttlMs) : PINKY_PLAN_TTL_MS;
  const remaining = Math.max(0, plan.at + ttl - Date.now());
  planExpiryTimer = setTimeout(() => {
    planExpiryTimer = null;
    if (uiState.pendingPlan && isPinkyPlanExpired(uiState.pendingPlan)) {
      uiState = { ...uiState, pendingPlan: null };
      notify();
    }
  }, remaining);
}

/**
 * Binds the UI store to the currently signed-in teacher/admin and immediately clears any
 * previous teacher's answer card, pending plan, or voice rejection prompt on account switch.
 */
export function setPinkyUiOwner(userId: string | null): void {
  const nextOwner = userId ?? null;
  if (activeOwnerUserId === nextOwner) return;
  activeOwnerUserId = nextOwner;
  clearPlanExpiryTimer();
  const hadVisibleState =
    uiState.askBusy ||
    uiState.answerCard !== null ||
    uiState.pendingPlan !== null ||
    uiState.rejectedVoice !== null;
  uiState = { ...EMPTY_UI_STATE };
  if (hadVisibleState) notify();
}

export function getPinkyUiOwner(): string | null {
  return activeOwnerUserId;
}

export function resetPinkyUiState(): void {
  clearPlanExpiryTimer();
  uiState = { ...EMPTY_UI_STATE };
  notify();
}

export function getPinkyUiState(): PinkyUiState {
  if (uiState.pendingPlan && isPinkyPlanExpired(uiState.pendingPlan)) {
    clearPlanExpiryTimer();
    uiState = { ...uiState, pendingPlan: null };
  }
  return uiState;
}

export function patchPinkyUiState(patch: Partial<PinkyUiState>): void {
  // Reject stale async patches belonging to a teacher who has already signed out
  if (activeOwnerUserId !== null) {
    if (patch.answerCard?.userId && patch.answerCard.userId !== activeOwnerUserId) return;
    if (patch.pendingPlan?.userId && patch.pendingPlan.userId !== activeOwnerUserId) return;
    if (patch.rejectedVoice?.userId && patch.rejectedVoice.userId !== activeOwnerUserId) return;
  }
  const nextPlan =
    patch.pendingPlan !== undefined
      ? patch.pendingPlan && !isPinkyPlanExpired(patch.pendingPlan)
        ? patch.pendingPlan
        : null
      : uiState.pendingPlan && !isPinkyPlanExpired(uiState.pendingPlan)
        ? uiState.pendingPlan
        : null;
  uiState = { ...uiState, ...patch, pendingPlan: nextPlan };
  if (patch.pendingPlan !== undefined) {
    schedulePlanExpiry(nextPlan);
  }
  notify();
}

export function subscribePinkyUiState(fn: () => void): () => void {
  subs.add(fn);
  return () => {
    subs.delete(fn);
  };
}

export function usePinkyUiState(): PinkyUiState {
  return useSyncExternalStore(subscribePinkyUiState, getPinkyUiState, getPinkyUiState);
}

interface PinkyActionsRegistry {
  submitText?: (text: string) => Promise<void>;
  confirmPlan?: () => Promise<void>;
  cancelPlan?: () => void;
  claimRejectedVoice?: () => Promise<void>;
}

let actions: PinkyActionsRegistry = {};

export function registerPinkyActions(next: PinkyActionsRegistry): () => void {
  actions = next;
  return () => {
    if (actions === next) actions = {};
  };
}

export async function submitPinkyInstruction(text: string): Promise<void> {
  if (!text.trim() || !actions.submitText) return;
  await actions.submitText(text.trim());
}

export async function confirmPinkyPendingPlan(): Promise<void> {
  await actions.confirmPlan?.();
}

export function cancelPinkyPendingPlan(): void {
  actions.cancelPlan?.();
}

export async function claimPinkyRejectedVoice(): Promise<void> {
  await actions.claimRejectedVoice?.();
}

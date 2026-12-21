/**
 * Reactive UI store bridging `VoiceAwardContext`, `VoiceListeningStrip`, `VoiceAwardTool`,
 * and `PinkyAssistant` (answers, pending multi-step confirmations, "That was me" learning,
 * and typed/chip Ask Pinky requests).
 */
import { useSyncExternalStore } from "react";

export interface PinkyAnswerCard {
  question: string;
  answer: string;
  at: number;
}

export interface PinkyPendingPlan {
  summary: string;
  steps: any[];
  heardText: string;
  at: number;
}

export interface PinkyRejectedVoice {
  embedding: number[];
  score: number;
  seconds: number;
  at: number;
}

export interface PinkyUiState {
  askBusy: boolean;
  answerCard: PinkyAnswerCard | null;
  pendingPlan: PinkyPendingPlan | null;
  rejectedVoice: PinkyRejectedVoice | null;
}

let uiState: PinkyUiState = {
  askBusy: false,
  answerCard: null,
  pendingPlan: null,
  rejectedVoice: null,
};

const subs = new Set<() => void>();

function notify(): void {
  subs.forEach((fn) => fn());
}

export function getPinkyUiState(): PinkyUiState {
  return uiState;
}

export function patchPinkyUiState(patch: Partial<PinkyUiState>): void {
  uiState = { ...uiState, ...patch };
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

/**
 * Every question a class game asks reports here when it ends (QuestionGate), with the name of the child who
 * answered. The teacher's Games page listens and keeps the answers with the game (lib/arcade/record.ts): that is
 * what brings missed questions back next lesson and what the teacher's own "each child" view is made of. A mode
 * needs nothing for this. Where no page listens (a mission at home, a preview), nothing is kept.
 *
 * Also carries the live Phase 2 classroom session context (simultaneous all-crews mode, cooperative final round,
 * and class goal) so every arcade mode gets them automatically without editing each mode file.
 */
import { createContext, useContext } from "react";
import type { ClassGoal, SimultaneousMode } from "@/lib/arcade/phase2";
import type { SpeakKind } from "@/lib/speakGames/hear";
import type { ModePlayer } from "./modes/mode";
import type { GateResult } from "./QuestionGate";

export type GateReport = (r: GateResult, who: { name: string; group: string }) => void;

export const GateLog = createContext<GateReport | null>(null);
export const useGateLog = () => useContext(GateLog);

export interface VoiceTurnReport {
  qType: string;
  kind: SpeakKind;
  scripted: boolean;
  together: boolean;
  tryNo: number;
  matched: boolean;
  outcome: "matched" | "teacher_right" | "teacher_miss" | "skipped" | "unheard" | "time" | "tap";
  why: string;
  utterances: number;
  heardWords: number;
  ms: number;
  error?: string | null;
}

export interface ArcadeSessionState {
  simultaneous: SimultaneousMode;
  crewNames: string[];
  cooperativeNow: boolean;
  goal: ClassGoal | null;
  onVoiceTurn?: (turn: VoiceTurnReport) => void;
  players?: readonly ModePlayer[];
}

export const ArcadeSessionCtx = createContext<ArcadeSessionState | null>(null);
export const useArcadeSession = () => useContext(ArcadeSessionCtx);

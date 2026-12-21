/**
 * What a game mode of the arcade is (owner, 11 Dec 2026: "build more styles and themes like that so I can rotate
 * the options"; every question set must play in every mode).
 *
 * A mode is one screen for the class board that takes ModeProps. It asks every question through QuestionGate
 * (so think time, the ways of answering, the teacher's keys, the retry, and the answer with its explanation are
 * the same everywhere), prices a right answer with crews.ts, ranks crews and never children, and hands back one
 * summary at the end. A mode adds itself with ONE new file beside this one, `<id>.mode.ts`, whose default export
 * is a Mode; index.ts finds it. Nothing else is edited, so two people can add modes on the same day.
 */
import type { ComponentType } from "react";
import type { Plan } from "@/lib/arcade/levels";
import type { GameAnswers, GameInfo, Question } from "@/lib/arcade/types";
import type { Ear } from "@/lib/speakGames/listen";

export interface ModePlayer { id: string; name: string; avatarUrl?: string | null }

/** What is kept of a finished class game (arcade_plays.summary): JSON, under 60 KB, no ranking of children. */
export interface ModeSummary {
  /** questions asked, counted once each */
  asked: number;
  /** of those, right on the first try */
  right: number;
  crews: { name: string; gems: number }[];
}

export interface ModeProps {
  /** the question set's name */
  title: string;
  /** the class playing, when the page knows it (a mode may keep something for the class under it; never per child) */
  classId?: string;
  /** the children who are here today; a mode shares them out into crews itself */
  players: ModePlayer[];
  questions: Question[];
  /** the class's level as rules (levels.ts), already with the teacher's choices */
  plan: Plan;
  /** which look of the city (lib/arcade/looks.ts), for the modes that play in it; a mode with its own scene ignores it */
  look?: string;
  /** how many crews, 1 to 4 */
  crews: number;
  /** how many questions the game asks before its finale */
  gates: number;
  answers: GameAnswers;
  /** words/questions from earlier units of a ready-made book set (passed by TeacherGames for Spell Vault). */
  earlier?: Question[];
  /** optional full game customization imported from the Master Custom Game Template (.xlsx) */
  custom?: Record<string, unknown> | null;
  /** a microphone opened on the teacher's tap, or null to play without one */
  ear: Ear | null;
  /** keep the finished game; a rejection is shown on the last screen in its own words */
  onSave?: (summary: ModeSummary, seconds: number) => Promise<void>;
  onClose: () => void;
  /** the pictures and the tests fix these; a real game leaves them out */
  quality?: "low" | "medium" | "high";
  seed?: number;
}

export interface Mode extends GameInfo {
  /** place in the teacher's list, low first (Crew Run is 10; leave gaps) */
  order: number;
  /** plays in the Hushbreakers city, so the teacher may pick its look (lib/arcade/looks.ts) */
  looks?: boolean;
  /**
   * Never listens: every answer is typed or tapped (Spell Vault). The Games page then opens no microphone and hides
   * the choices about spoken answers, and a mission at home opens none either.
   */
  noMic?: boolean;
  /** the teacher's "Length" choices when they are not questions (Spell Vault counts words); `gates` gets the value */
  lengths?: { value: number; label: string }[];
  /** the lowest band (levels.ts) the mode can be played at; the Games page says so and does not start it below */
  minBand?: number;
  /** the screen, loaded only when a game starts */
  load: () => Promise<ComponentType<ModeProps>>;
}

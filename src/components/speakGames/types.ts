import type { SpeakItem } from "@/lib/speakGames/bank";
import type { SpeakStore } from "@/lib/speakGames/api";
import type { GameLog } from "@/lib/speakGames/games";
import type { MasteryMap } from "@/lib/speakGames/ladder";
import type { Ear } from "@/lib/speakGames/listen";

/** What a home game is handed, and what it hands back when it ends (or is stopped: what was said is kept). */
export interface GameProps {
  bank: SpeakItem[];
  skill: number;
  mastery: MasteryMap;
  focusUnit: number | null;
  /** the class is still learning to read: tasks are read aloud first */
  readAloud: boolean;
  ear: Ear;
  /** coins already saved, for power-ups */
  savedCoins: number;
  store: SpeakStore;
  /** the child's best score in this game so far (0 or absent: none yet), to race against while playing */
  best?: number;
  onEnd: (log: GameLog, seconds: number) => void;
}

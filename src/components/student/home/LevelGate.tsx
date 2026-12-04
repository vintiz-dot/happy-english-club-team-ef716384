/**
 * The level moment (docs/EXPERIENCE_DESIGN_BRIEF.md I3, Phase 9): shown when the child's level, from the points
 * engine the home already reads, is higher than the last level this device saw for this child. The record is the
 * student id and a number, in localStorage. Nothing is computed: the level is the one on the screen already.
 *
 * Today's StudentDashboard had a "level up" overlay whose switch was never turned on anywhere, so there was no
 * trigger to keep; this one is the data-true version of it. A child's first visit only records where they are.
 * One moment per visit: it asks momentGate first, and when another moment holds the slot it waits (nothing is
 * recorded) and plays on a later visit. The form by band is RewardMoment's.
 *
 * Seen = shown (C1 STU-HW, 30 Nov 2026), as BirthdayGate does: the level is written to `hec-level-seen:<id>` (same
 * key, same meaning: the last level this device showed) AS the moment is shown, not when it is closed, so a reload
 * during or after it never replays it; momentGate's page-load memory covers a device that cannot store it. Nothing is
 * awarded here: the level is the server's.
 */
import { useEffect, useState } from "react";
import { RewardMoment } from "@/components/student/RewardMoment";
import { Bi } from "@/components/student/band/Bi";
import { useAgeBand } from "@/hooks/useAgeBand";
import { levelTitleFor, levelTitleViFor } from "@/components/student/levelTitle";
import { useCopy } from "@/lib/copy/useCopy";
import { claimMoment, markMomentShown, momentShown } from "@/lib/momentGate";
import { soundManager } from "@/lib/soundManager";

export const levelSeenKey = (studentId: string) => `hec-level-seen:${studentId}`;

function readLevel(studentId: string): number | null {
  try {
    const raw = window.localStorage.getItem(levelSeenKey(studentId));
    if (raw === null) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

function writeLevel(studentId: string, level: number) {
  try {
    window.localStorage.setItem(levelSeenKey(studentId), String(level));
  } catch {
    /* storage blocked: the moment may play again next visit */
  }
}

function LevelMoment({ level, onClose }: { level: number; onClose: () => void }) {
  const { band } = useAgeBand();
  const { en, beneath } = useCopy();
  // the one rule (levelTitle.ts): a teen's moment says "You reached Level N" and nothing else (R2 finding 3)
  const title = levelTitleFor(level, band);
  // C10 STU (R13 A3): the title's Vietnamese beneath it where the band reads Vietnamese (always for the young and
  // early bands, the device's switch for the others), as the home's ribbon prints it ("Quiz Warrior / Chiến binh đố vui")
  const titleVi = beneath ? levelTitleViFor(level, band) : null;
  useEffect(() => {
    soundManager.play("levelUp");
  }, []);
  return (
    <RewardMoment label={en("level.reached", { level })} onClose={onClose}>
      {band !== "teen" && (
        <p className="text-hec-small text-hec-ink-soft"><Bi k="level.moment" /></p>
      )}
      <p className="mt-2 break-words font-display text-hec-h1 font-medium text-hec-ink">
        <Bi k="level.reached" vars={{ level }} />
      </p>
      {title ? (
        <p className="mt-1 break-words text-balance text-hec-small text-hec-ink-soft">
          <span className="block">{title}</span>
          {titleVi ? (
            <span lang="vi" className="block text-hec-caption">
              {titleVi}
            </span>
          ) : null}
        </p>
      ) : null}
    </RewardMoment>
  );
}

export function LevelGate({ studentId, level, ready }: { studentId: string; level: number; ready: boolean }) {
  const [shown, setShown] = useState<{ studentId: string; level: number } | null>(null);

  useEffect(() => {
    if (!ready || !studentId || !Number.isFinite(level) || level < 1) return;
    const seen = readLevel(studentId);
    if (seen === null) {
      writeLevel(studentId, level);
    } else if (level > seen) {
      const key = `level:${studentId}:${level}`;
      if (momentShown(key)) return;
      if (claimMoment("level")) {
        // recorded as it is shown: a reload during or after it never plays it again
        markMomentShown(key);
        writeLevel(studentId, level);
        setShown({ studentId, level });
      }
    } else if (level < seen) {
      writeLevel(studentId, level); // a corrected figure: follow it, no moment
    }
  }, [ready, studentId, level]);

  if (!shown || shown.studentId !== studentId) return null;
  return <LevelMoment level={shown.level} onClose={() => setShown(null)} />;
}

/**
 * A game the teacher set for home, on the child's home (UX audit, 12 Dec 2026). Before this, a game set for home
 * showed only on the Speak & Play page, which is under More (under Grown-ups for the youngest), so a child had no
 * way to know it was there. Only the teacher sets a game (owner, 11 Dec 2026): nothing is drawn when nothing is set,
 * so the home never points at an empty games page.
 *
 *   early                   a door, like "Make my video": a big link with two or three words and a Listen button
 *   young, junior, teen     a card under the next thing: the game's name (and the teacher's question set), the
 *                           "finish by" date in a neutral badge, "Played" once this child has finished a mission,
 *                           and one Play button to the games page on that game's class
 *
 * Reads `arcade_assigned` with the games page's own query key, so the two share one answer. A failed or missing read
 * draws nothing here: the games page under More still says what went wrong.
 */
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Gamepad2, Volume2 } from "lucide-react";
import { EYEBROW } from "@/components/aurelia";
import { MODES } from "@/components/arcade/modes";
import { pressClass } from "@/components/fx/Pressable";
import { useSpeech } from "@/components/lessonDecks/speech";
import { Bi } from "@/components/student/band/Bi";
import { dayLine } from "@/components/student/homework/homeworkLook";
import { BADGE_NEUTRAL, BADGE_SUCCESS, BUTTON, CARD, FOCUS } from "@/components/student/nova/ivory";
import { assignedFor, notReady } from "@/lib/arcade/api";
import { homeGameLines, homeGamesHref, type GameName, type HomeGameLine } from "@/lib/arcade/homeGames";
import { HOME_GAMES } from "@/lib/arcade/types";
import { useCopy } from "@/lib/copy/useCopy";
import type { AgeBand } from "@/lib/ageBand";
import { cn } from "@/lib/utils";

/** Every game a child can be set for home, by id: the older speaking games and the arcade's modes that play at home. */
const GAME_NAMES: Record<string, GameName> = Object.fromEntries([
  ...HOME_GAMES.map((g) => [g.id, { name: g.name, usesSet: g.usesSet }] as const),
  ...MODES.filter((m) => m.places.includes("home")).map((m) => [m.id, { name: m.name, usesSet: m.usesSet }] as const),
]);

/** The games set for this child's classes for home, as the home lists them (lib/arcade/homeGames.ts). */
export function useHomeGames(studentId: string | null | undefined): HomeGameLine[] {
  const assigned = useQuery({
    // the games page's key (StudentGames), so a visit there and back reads once
    queryKey: ["arcade-assigned", studentId],
    enabled: !!studentId,
    retry: false,
    staleTime: 60_000,
    queryFn: async () => {
      try { return await assignedFor(studentId!); }
      catch (e) { if (notReady(e)) return null; throw e; } // a database before missions: nothing set
    },
  });
  return useMemo(() => homeGameLines(assigned.data ?? [], GAME_NAMES), [assigned.data]);
}

/** Listen: the word "Listen" beside the speaker on the card, as on the next thing; the speaker alone on the door. */
function ListenButton({ text, label }: { text: string; label?: boolean }) {
  const { speak, supported } = useSpeech();
  const { en } = useCopy();
  if (!supported) return null;
  return (
    <button
      type="button"
      onClick={() => speak(text)}
      aria-label={`${en("listen")}: ${text}`}
      className={cn(
        "inline-flex min-h-hec-target min-w-hec-target shrink-0 items-center justify-center gap-2 rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-body font-medium text-hec-ink hover:bg-hec-sunken",
        pressClass,
        FOCUS,
      )}
    >
      <Volume2 className="h-5 w-5" aria-hidden />
      {label && <Bi k="listen" />}
    </button>
  );
}

/** "Finish by Fri 18 Dec", the Vietnamese beneath when the band reads it; neutral whatever the date (never "late"). */
function ByBadge({ due }: { due: string }) {
  const { en, vi, beneath } = useCopy();
  const line = dayLine("game.by", due);
  if (!line) return null;
  return (
    <span className={cn(BADGE_NEUTRAL, beneath && "rounded-hec-md py-1.5")}>
      <span className="inline-block">
        <span>{en(line.key, line.vars)}</span>
        {beneath && <span lang="vi" className="block font-normal">{vi(line.key, line.viVars)}</span>}
      </span>
    </span>
  );
}

/** The youngest band's door: one big link to the games, with Listen (they cannot read the name of the game yet). */
export function HomeGameDoor({ lines }: { lines: HomeGameLine[] }) {
  const { en } = useCopy();
  if (lines.length === 0) return null;
  return (
    <div className={cn(CARD, "flex items-center gap-3")} data-home-games="door">
      <Link to={homeGamesHref(lines)} className={cn("flex min-h-[4.5rem] min-w-0 flex-1 items-center gap-4 text-hec-h3 font-bold text-hec-ink", FOCUS)}>
        <Gamepad2 className="h-10 w-10 shrink-0 text-hec-ink" aria-hidden />
        <Bi k="door.game" />
      </Link>
      <ListenButton text={en("door.game")} />
    </div>
  );
}

/** Young, junior and teen: the card under the next thing. */
export function HomeGameCard({ lines, band }: { lines: HomeGameLine[]; band: AgeBand }) {
  const { en } = useCopy();
  if (lines.length === 0) return null;
  const young = band === "young";
  const allPlayed = lines.every((l) => l.played);
  return (
    <section aria-labelledby="home-games-title" className={cn(CARD, "space-y-4 sm:p-8")} data-home-games="card">
      <p className={EYEBROW} id="home-games-title">
        <Bi k={lines.length === 1 ? "game.label" : "game.labelMany"} />
      </p>
      <ul className="space-y-4">
        {lines.map((l) => (
          <li key={l.key} className="min-w-0 space-y-2">
            <h2 className={cn("whitespace-normal break-words text-balance font-display text-hec-ink [hyphens:none]", young ? "text-hec-h2 font-bold" : "text-hec-h2 font-medium")}>
              {l.name}
            </h2>
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
              {l.set && <p className="min-w-0 whitespace-normal break-words text-hec-body text-hec-ink-soft">{l.set}</p>}
              {l.dueOn && <ByBadge due={l.dueOn} />}
              {l.played && (
                <span className={BADGE_SUCCESS}>
                  <Bi k="game.played" viClassName="text-hec-leaf" />
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-3">
        <Link
          to={homeGamesHref(lines)}
          className={cn(BUTTON, pressClass, "w-full bg-hec-action text-hec-on-action hover:bg-hec-action/90 sm:w-auto")}
        >
          <Bi k={allPlayed ? "game.playAgain" : "game.play"} viClassName="text-hec-on-action/80" />
          <ChevronRight className="h-5 w-5" aria-hidden />
        </Link>
        {young && <ListenButton label text={`${en(lines.length === 1 ? "game.label" : "game.labelMany")}. ${lines.map((l) => l.name).join(". ")}`} />}
      </div>
    </section>
  );
}

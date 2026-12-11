/**
 * The home of the youngest band: pre-school and Grade 1 (docs/EXPERIENCE_DESIGN_BRIEF.md G2). A child who cannot yet
 * read English, on a parent's phone, often with the parent beside them. Pip greets by first name; at most three
 * doors, each big, with two or three English words, the Vietnamese beneath and a Listen button:
 *   the next homework ("My homework": one piece, never a list), "Make my video" and "My stars".
 * A door with nothing behind it today is not drawn. Below them: this week's stickers and one line about the class.
 * Not here: countdowns, streak numbers, ranks, percentages, red, the word "late". Money is behind Grown-ups.
 * Aurelia STU-HOME: the same forms inside the centred reading column (BandHome), the greeting under the Welcome
 * (school mark, date, "Hello, {name}"). Round 2: Pip (80 px) sits beside the greeting and the speaker button ends
 * that row; Pip's line drops below the next thing, so "Open my homework" is on the first screen of a phone
 * (R1 finding 5). The star jar waits for an answered points read (finding 8).
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { SkeletonCard } from "@/components/aurelia";
import { SoundToggle } from "@/components/student/home/SoundToggle";
import { Video, Volume2 } from "lucide-react";
import { Bi } from "@/components/student/band/Bi";
import { MascotCompanion } from "@/components/student/MascotCompanion";
import { NextThing } from "@/components/student/home/NextThing";
import { HomeGameDoor, useHomeGames } from "@/components/student/home/HomeGames";
import { gameWaiting } from "@/lib/arcade/homeGames";
import { StarJar } from "@/components/student/home/StarJar";
import { WeekStrip } from "@/components/student/home/WeekStrip";
import { ClassBlocks } from "@/components/student/home/ClassBlocks";
import { ClassWallets } from "@/components/student/home/ClassWallets";
import { CARD, FOCUS } from "@/components/student/nova/ivory";
import { useSpeech } from "@/components/lessonDecks/speech";
import { useCopy } from "@/lib/copy/useCopy";
import { cn } from "@/lib/utils";
import { dayjs } from "@/lib/date";
import { HomeGreeting } from "./HomeGreeting";
import type { HomeData } from "./types";
import { PageError } from "@/components/student/looking/PageError";

function VideoDoor() {
  const { speak, supported } = useSpeech();
  const { en } = useCopy();
  return (
    <div className={cn(CARD, "flex items-center gap-3")}>
      <Link to="/student/record" className={cn("flex min-h-[4.5rem] min-w-0 flex-1 items-center gap-4 text-hec-h3 font-bold text-hec-ink", FOCUS)}>
        <Video className="h-10 w-10 shrink-0 text-hec-ink" aria-hidden />
        <Bi k="door.video" />
      </Link>
      {supported && (
        <button
          type="button"
          onClick={() => speak(en("door.video"))}
          aria-label={`${en("listen")}: ${en("door.video")}`}
          className={cn("inline-flex min-h-hec-target min-w-hec-target shrink-0 items-center justify-center rounded-hec-md border border-hec-line-strong bg-hec-raised text-hec-ink hover:bg-hec-sunken", FOCUS)}
        >
          <Volume2 className="h-5 w-5" aria-hidden />
        </button>
      )}
    </div>
  );
}

/** "My stars" only from an answered points read: its shape while reading, a failure with Retry, never "0 stars". */
function Stars({ data }: { data: HomeData }) {
  const { en } = useCopy();
  if (data.levelError) {
    return (
      <PageError
        title={<Bi k="progress.error" />}
        body={<Bi k="progress.errorBody" />}
        onRetry={data.onRetryLevel}
        retrying={!!data.levelRetrying}
        retryLabel={en("next.retry")}
        retryingLabel={en("next.retrying")}
      />
    );
  }
  if (!data.levelAnswered) return <SkeletonCard figure lines={2} label={en("progress.loading")} />;
  // answered: the server's figures (a child with no points row yet really has 0 stars)
  return <StarJar id={data.studentId} progress={data.progress} totalXp={data.totalXp} level={data.level} />;
}

export function EarlyHome({ data }: { data: HomeData }) {
  // A game the teacher set for home (UX audit, 12 Dec 2026): a door of its own, and Pip does not wave goodbye while
  // it waits.
  const games = useHomeGames(data.studentId);
  const waiting = gameWaiting(games);
  // Nothing left to do today: Pip waves goodbye instead of cheering on the next thing.
  const finished = !waiting && data.homework.ready && !data.homework.next && !data.sessions.some((x) => x.status === "Scheduled" && dayjs(x.date).isSame(dayjs(), "day"));
  const hasVideoHomework = data.homework.all.some((h) => h.submission_type === "video");
  // Pip's line lands under the next thing, so "Open my homework" is on the first screen of a 375 x 812 phone.
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  return (
    <>
      <HomeGreeting
        data={data}
        band="early"
        leading={<MascotCompanion pendingHomework={data.homework.ready ? data.homework.todo : null} wave={finished} size={80} messageSlot={slot} />}
        trailing={<SoundToggle />}
      />

      <NextThing data={data} band="early" gameWaiting={waiting} />
      <div ref={setSlot} />

      <HomeGameDoor lines={games} />

      {hasVideoHomework && <VideoDoor />}

      <Stars data={data} />
      <WeekStrip
        week={data.weekActivity}
        big
        ready={data.streakReady}
        failed={data.streakFailed}
        retrying={data.streakRetrying}
        onRetry={data.onRetryStreak}
      />
      <ClassBlocks band="early" enrolledClasses={data.enrolledClasses} studentId={data.studentId} />
      <ClassWallets studentId={data.studentId} enrolledClasses={data.enrolledClasses} classPoints={data.classPoints} pointsFailed={data.classPointsFailed} />
    </>
  );
}

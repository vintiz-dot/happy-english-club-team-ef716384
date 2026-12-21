/**
 * Missions on a child's Speak & Play page: the arcade's games on the teacher's own question sets, at home (owner,
 * 11 Dec 2026). A child sees a mission only while the teacher has set it for their class on the Games page, and
 * the database hands out its questions and keeps a finished game only then (arcade_mission, arcade_mission_finish;
 * migration 20261211140000_arcade_missions.sql).
 *
 * One child plays alone, so the game is the only judge (lib/arcade/mission.ts, levels.ts soloPlan, ask.ts soloWay):
 * it is asked only what it can check, the microphone never marks an answer wrong, and with no microphone (none on
 * the device, the teacher chose quiet, or the day's listening time is used up) every answer is tapped, built or
 * typed. What is kept is the game, the questions asked, those right first time and the gems: no ranking, no class
 * points.
 */
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { useQuery } from "@tanstack/react-query";
import { Rocket } from "lucide-react";
import { ArcadeSessionCtx } from "@/components/arcade/GateLog";
import { MODES, type Mode, type ModeProps, type ModeSummary } from "@/components/arcade/modes";
import { BADGE_NEUTRAL, BADGE_SUCCESS, BUTTON_BRASS, CARD } from "@/components/student/nova/ivory";
import { finishMission, openMission, type Assigned, type Mission } from "@/lib/arcade/api";
import { fetchStudentGameProfile } from "@/lib/arcade/gameProfilesApi";
import { chooseLook } from "@/lib/arcade/looks";
import { missionSetup, missionWantsMic, type MissionSetup } from "@/lib/arcade/mission";
import { buildHomeMissionPlayers, resolveStudentGameFace } from "@/lib/arcade/playerAvatars";
import { classLevel } from "@/lib/speakGames/level";
import { openEar, type Ear } from "@/lib/speakGames/listen";
import { cn } from "@/lib/utils";

/** The modes a child can play alone at home. */
export const HOME_MODES: Mode[] = MODES.filter((m) => m.places.includes("home"));

/** Of what the teacher has set for this child, the missions for this class: an arcade mode, for home, with a question set. */
export function missionsOf(assigned: Assigned[] | null | undefined, classId: string | undefined): Assigned[] {
  return (assigned ?? []).filter((a) => a.place === "home" && a.classId === classId && !!a.id && !!a.title && HOME_MODES.some((m) => m.id === a.game));
}

const WORDS = {
  title: { en: "Missions from your teacher", vi: "Nhiệm vụ thầy cô giao" },
  solo: { en: "Solo (only you)", vi: "Một mình con" },
  play: { en: "Play", vi: "Chơi" },
  again: { en: "Play again", vi: "Chơi lại" },
  fresh: { en: "New", vi: "Mới" },
  played: { en: "Played", vi: "Đã chơi" },
  by: { en: "Finish by", vi: "Hoàn thành trước" },
  opening: { en: "Getting the mission ready", vi: "Đang chuẩn bị nhiệm vụ" },
  loading: { en: "Loading the game", vi: "Đang tải trò chơi" },
  noFit: { en: "This mission needs a microphone or your teacher. Play it in class, or try again on a device with a microphone.", vi: "Nhiệm vụ này cần micro hoặc có thầy cô. Hãy chơi ở lớp, hoặc thử lại trên thiết bị có micro." },
  failed: { en: "The mission could not be opened. Try once more.", vi: "Không mở được nhiệm vụ. Hãy thử lại." },
} as const;

const screens = new Map<string, ComponentType<ModeProps>>();
const screenOf = (m: Mode) => {
  let s = screens.get(m.id);
  if (!s) { s = lazy(() => m.load().then((C) => ({ default: C }))); screens.set(m.id, s); }
  return s;
};

const shortName = (m: Mode) => m.name.replace(/^Hushbreakers:\s*/i, "");
const dateLabel = (iso: string) => {
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
};

interface Running { mode: Mode; mission: Mission; setup: MissionSetup; ear: Ear | null; look?: string }

export interface MissionsProps {
  /** the child playing */
  studentId: string;
  /** the name the game calls the child by */
  name: string;
  /** ONLY this child's own uploaded/saved avatar_url (never any classmate's) */
  avatarUrl?: string | null;
  cls: { id: string; curriculum: string | null; ageRange?: string | null };
  /** missionsOf(...) for this class */
  missions: Assigned[];
  /** show the Vietnamese beneath */
  vi?: boolean;
  /** show Vietnamese first and English beneath (for family viewers) */
  viFirst?: boolean;
  /** a game was kept, or the list may have changed */
  onChanged?: () => void;
  /** the tests: a stand-in for the microphone (the typed ear), or false for none */
  earFor?: () => Promise<Ear | null>;
  seed?: number;
  quality?: ModeProps["quality"];
}

export function Missions(p: MissionsProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<{ id: string; en: string; vi: string } | null>(null);
  const [running, setRunning] = useState<Running | null>(null);
  const gameProfile = useQuery({
    queryKey: ["student-game-profile", p.studentId],
    enabled: !!p.studentId,
    queryFn: () => fetchStudentGameProfile(p.studentId),
  });
  const soloPlayers = useMemo(
    () =>
      buildHomeMissionPlayers({
        studentId: p.studentId,
        name: p.name || "You",
        uploadedOrDbAvatarUrl: p.avatarUrl,
        profile: gameProfile.data,
      }),
    [p.studentId, p.name, p.avatarUrl, gameProfile.data],
  );
  const soloFace = useMemo(
    () =>
      resolveStudentGameFace({
        id: p.studentId,
        name: p.name || "You",
        uploadedOrDbAvatarUrl: p.avatarUrl,
        profile: gameProfile.data,
        context: "home_mission",
      }),
    [p.studentId, p.name, p.avatarUrl, gameProfile.data],
  );
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  // leaving the page with a game open closes its microphone
  const runningRef = useRef<Running | null>(null);
  runningRef.current = running;
  useEffect(() => () => { runningRef.current?.ear?.close(); }, []);

  const L = (w: { en: string; vi: string }, extra = "") =>
    p.viFirst && p.vi ? (
      <>
        <span lang="vi">{w.vi}{extra}</span>
        <span className="block text-hec-small font-normal opacity-80">{w.en}{extra}</span>
      </>
    ) : (
      <>
        <span>{w.en}{extra}</span>
        {p.vi && <span lang="vi" className="block text-hec-small font-normal opacity-80">{w.vi}{extra}</span>}
      </>
    );

  const play = async (a: Assigned) => {
    const mode = HOME_MODES.find((m) => m.id === a.game);
    if (!mode || !a.id || busy) return;
    setBusy(a.id); setSaid(null);
    let ear: Ear | null = null;
    try {
      const mission = await openMission(p.studentId, a.id);
      const level = classLevel(p.cls.curriculum, p.cls.ageRange);
      if (!mode.noMic && missionWantsMic(level, mission, mission.micLeft)) {
        const e = p.earFor ? await p.earFor() : await openEar();
        // no microphone here is not an error at home: the mission is played by hand
        ear = e && typeof e !== "string" ? e : null;
      }
      const setup = missionSetup(level, mission, mission.questions, !!ear);
      if (!alive.current) { ear?.close(); return; }
      if (!setup.playable) { ear?.close(); setSaid({ id: a.id, ...WORDS.noFit }); return; }
      let last: string | null = null;
      try { last = localStorage.getItem("hush-look-last"); } catch { /* no memory of the last game: any look will do */ }
      const look = mode.looks ? chooseLook("surprise", last, Math.random()).id : undefined;
      if (look) try { localStorage.setItem("hush-look-last", look); } catch { /* as above */ }
      setRunning({ mode, mission, setup, ear, look });
    } catch (e) {
      ear?.close();
      const msg = e instanceof Error && e.message && !/fetch|network/i.test(e.message) ? e.message : WORDS.failed.en;
      if (alive.current) setSaid({ id: a.id, en: msg, vi: msg === WORDS.failed.en ? WORDS.failed.vi : "" });
    } finally {
      if (alive.current) setBusy(null);
    }
  };

  const keep = useCallback(async (summary: ModeSummary, seconds: number) => {
    const r = runningRef.current;
    if (!r) return;
    await finishMission({
      studentId: p.studentId, assignmentId: r.mission.id, seconds, micSeconds: r.ear ? seconds : 0,
      asked: summary.asked, right: summary.right, gems: summary.crews.reduce((n, c) => n + (Number.isFinite(c.gems) ? c.gems : 0), 0),
    });
  }, [p.studentId]);

  const close = useCallback(() => {
    setRunning((r) => { r?.ear?.close(); return null; });
    p.onChanged?.();
  }, [p.onChanged]); // eslint-disable-line react-hooks/exhaustive-deps

  if (running) {
    const Screen = screenOf(running.mode);
    return (
      <ArcadeSessionCtx.Provider
        value={{
          simultaneous: "off",
          crewNames: [],
          cooperativeNow: false,
          goal: null,
          players: soloPlayers,
        }}
      >
        <Suspense fallback={<div className="fixed inset-0 z-[70] grid place-items-center bg-[#1c2230] text-white" role="status">{WORDS.loading.en}</div>}>
          <Screen
            title={running.mission.title} classId={p.cls.id} players={soloPlayers} questions={running.setup.questions}
            plan={running.setup.plan} look={running.look} crews={1} gates={running.mode.lengths?.[1]?.value ?? running.setup.gates} answers={running.setup.answers} ear={running.ear}
            onSave={keep} onClose={close} seed={p.seed} quality={p.quality}
          />
        </Suspense>
      </ArcadeSessionCtx.Provider>
    );
  }

  if (p.missions.length === 0) return null;
  return (
    <section className="space-y-3" aria-labelledby="arcade-missions-title" data-arcade-missions>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="arcade-missions-title" className="font-display text-hec-h2 font-medium text-hec-ink">{L(WORDS.title)}</h2>
        <div className="inline-flex items-center gap-2 rounded-full border border-hec-line bg-hec-raised px-3 py-1 text-hec-caption text-hec-ink" data-home-mission-only-child>
          <span className="grid h-7 w-7 place-items-center overflow-hidden rounded-full border border-hec-brass bg-hec-sunken font-semibold">
            {soloFace.src ? <img src={soloFace.src} alt="" className="h-full w-full object-cover" /> : soloFace.initials}
          </span>
          <span className="font-medium">{soloPlayers[0].name}</span>
          <span className="text-hec-ink-soft">
            · {p.viFirst && p.vi ? <span lang="vi">{WORDS.solo.vi}</span> : WORDS.solo.en}
          </span>
        </div>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {p.missions.map((a) => {
          const mode = HOME_MODES.find((m) => m.id === a.game)!;
          const note = said?.id === a.id ? said : null;
          return (
            <li key={a.id} className={cn(CARD, "flex flex-col gap-3")} data-arcade-mission={a.game}>
              <div className="flex items-start gap-3">
                <span aria-hidden="true" className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-hec-md bg-hec-brass-fill text-hec-on-brass"><Rocket className="h-7 w-7" /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-hec-body font-medium text-hec-ink">{shortName(mode)}</p>
                  <p className="text-hec-small text-hec-ink-soft">{a.title}</p>
                </div>
                <span className={a.done > 0 ? BADGE_SUCCESS : BADGE_NEUTRAL}>
                  {p.viFirst && p.vi
                    ? a.done > 0
                      ? <><span lang="vi">{WORDS.played.vi}</span> {a.done}×</>
                      : <span lang="vi">{WORDS.fresh.vi}</span>
                    : a.done > 0
                      ? `${WORDS.played.en} ${a.done}×`
                      : WORDS.fresh.en}
                </span>
              </div>
              {a.dueOn && <p className="text-hec-small text-hec-ink-soft">{L(WORDS.by, ` ${dateLabel(a.dueOn)}`)}</p>}
              <button type="button" className={cn(BUTTON_BRASS, "flex-col self-start")} disabled={!!busy} onClick={() => void play(a)} data-arcade-mission-play={a.id}>
                {busy === a.id ? L(WORDS.opening) : L(a.done > 0 ? WORDS.again : WORDS.play)}
              </button>
              {note && (
                <p role="alert" className="text-hec-small text-hec-ink">
                  {p.viFirst && p.vi && note.vi ? (
                    <>
                      <span lang="vi">{note.vi}</span>
                      <span className="block text-hec-ink-soft">{note.en}</span>
                    </>
                  ) : (
                    <>
                      {note.en}
                      {p.vi && note.vi && <span lang="vi" className="block text-hec-ink-soft">{note.vi}</span>}
                    </>
                  )}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

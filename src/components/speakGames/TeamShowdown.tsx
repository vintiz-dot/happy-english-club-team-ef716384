/**
 * Team Showdown on the class's big screen (rules: src/lib/speakGames/showdown.ts). The teacher's laptop runs it:
 * the teams, a board of sixteen squares, the child whose go it is named on screen, the task, and two big buttons.
 *
 * The microphone only suggests (its words and a highlighted button); the teacher's tap, or Y / N on the
 * keyboard, is the answer. So the game also runs with no microphone at all. The right words are shown to the
 * class only when a square closes, never while the other team may still steal it.
 *
 * Game feel (11 Dec 2026): the room hears every moment (a square picked, a right answer, a steal chance, a twist
 * turned over, the winner) and sees it: a won square's points pop over the board, a twist is announced in a
 * banner, and the board says who leads and how many squares are left. Sounds play only after the teacher's
 * decision or between turns, never while the microphone listens.
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Check, Shuffle, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { reward, soft, useMotionLevel } from "@/components/fx/motion";
import { BUTTON_BRASS, BUTTON_SECONDARY, FOCUS } from "@/components/student/nova/ivory";
import type { SpeakItem } from "@/lib/speakGames/bank";
import { newPlayId, type SpeakAnswer } from "@/lib/speakGames/api";
import type { SpeakCopyKey } from "@/lib/speakGames/copy";
import { modelAnswer } from "@/lib/speakGames/games";
import type { Ear } from "@/lib/speakGames/listen";
import {
  classResults, confirmAnswer, isOver, makeBoard, makeTeams, pickSquare, speaker, speakingTeam, startShowdown, winner,
  type Player, type Showdown, type TeamIndex,
} from "@/lib/speakGames/showdown";
import { getAvatarUrl } from "@/lib/avatars";
import { studentInitials } from "@/lib/arcade/playerAvatars";
import { sfx } from "@/lib/speakGames/sfx";
import { Cheer, ScorePop, type CheerLine, type Pop } from "./Juice";
import { BarFigure, Stage } from "./Stage";
import { TaskTurn, type TurnResult } from "./TaskTurn";
import { T, en } from "./text";

const WinPlayer = lazy(() => import("./remotion/WinPlayer"));

const TEAM: Record<TeamIndex, { name: SpeakCopyKey; fill: string; text: string; ring: string }> = {
  0: { name: "team.0", fill: "bg-hec-brass-fill text-hec-on-brass", text: "text-hec-brass", ring: "border-hec-brass" },
  1: { name: "team.1", fill: "bg-hec-leaf text-hec-paper", text: "text-hec-leaf", ring: "border-hec-leaf" },
};

export interface ShowdownSave { saved: number; skipped: number }

export function TeamShowdown({
  players, bank, skill, focusUnit, readAloud, ear, onVoiceTurn, onSave, onClose,
}: {
  /** the children in the room */
  players: Player[];
  bank: SpeakItem[];
  /** the class's level on the ladder (the average of its children's, or the start) */
  skill: number;
  focusUnit: number | null;
  readAloud: boolean;
  ear: Ear;
  onVoiceTurn?: (turn: { kind: string; matched: boolean; why: string; hasText: boolean; hasError: boolean; error?: string | null }) => void;
  onSave: (seconds: number, results: { student_id: string; score: number; answers: SpeakAnswer[] }[], playId?: string) => Promise<ShowdownSave>;
  onClose: () => void;
}) {
  const level = useMotionLevel();
  const still = level !== "full";
  const [seed, setSeed] = useState(() => Date.now() % 100000);
  const teams = useMemo(() => makeTeams(players, seed), [players, seed]);
  const [game, setGame] = useState<Showdown | null>(null);
  const [heard, setHeard] = useState<TurnResult | null>(null);
  const [ended, setEnded] = useState(false);
  const [save, setSave] = useState<{ state: "saving" | "saved" | "failed"; n?: number }>({ state: "saving" });
  const started = useRef(0);
  const [pop, setPop] = useState<Pop | null>(null);
  const [cheer, setCheer] = useState<CheerLine | null>(null);
  const cheers = useRef(0);
  const say = useCallback((content: ReactNode, tone?: CheerLine["tone"]) => setCheer({ id: ++cheers.current, content, tone }), []);

  // what the teacher's decision did, heard and seen once
  const lastSeen = useRef<Showdown["last"]>(null);
  useEffect(() => {
    const last = game?.last ?? null;
    if (!last || last === lastSeen.current) return;
    lastSeen.current = last;
    if (last.ok) {
      setPop({ id: ++cheers.current, text: `+${last.gained}` });
      if (last.twist) {
        sfx.twist();
        say(<T k={last.twist === "double" ? "showdown.twist.double" : last.twist === "lucky" ? "showdown.twist.lucky" : "showdown.twist.steal"} noVi />, last.team === 1 ? "leaf" : "brass");
      } else {
        sfx.right(3);
      }
    } else if (game?.playing?.stealing) {
      sfx.steal();
    } else {
      sfx.miss();
    }
  }, [game, say]);

  const start = () => {
    started.current = performance.now();
    setEnded(false);
    setHeard(null);
    setGame(startShowdown(teams, makeBoard(bank, { skill, focusUnit, seed })));
    sfx.go();
  };

  const confirm = useCallback((ok: boolean) => {
    setGame((g) => (g && g.playing ? confirmAnswer(g, ok, heard?.verdict.ok ? heard.verdict.stars : 2) : g));
    setHeard(null);
  }, [heard]);

  // "End the game" keeps every confirmed answer; a square still in play is simply left.
  const endNow = useCallback(() => {
    setGame((g) => (g ? { ...g, playing: null } : g));
    setHeard(null);
    setEnded(true);
  }, []);

  const playing = game?.playing ?? null;
  // Y / N for the teacher at the keyboard
  useEffect(() => {
    if (!playing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "y" || e.key === "Y") { e.preventDefault(); confirm(true); }
      if (e.key === "n" || e.key === "N") { e.preventDefault(); confirm(false); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [playing, confirm]);

  const over = !!game && (ended || isOver(game)) && !game.playing;
  useEffect(() => { if (over) setTimeout(() => sfx.win(), 400); }, [over]);
  // one id for each finished game, the same when it is saved again
  const playIds = useRef(new WeakMap<Showdown, string>());
  const doSave = useCallback(async (g: Showdown) => {
    setSave({ state: "saving" });
    if (!playIds.current.has(g)) playIds.current.set(g, newPlayId());
    try {
      const r = await onSave((performance.now() - started.current) / 1000, classResults(g), playIds.current.get(g));
      setSave({ state: "saved", n: r.saved });
    } catch {
      setSave({ state: "failed" });
    }
  }, [onSave]);
  const savedFor = useRef<Showdown | null>(null);
  useEffect(() => {
    if (!over || !game || savedFor.current === game) return;
    savedFor.current = game;
    if (classResults(game).length === 0) { setSave({ state: "saved", n: 0 }); return; }
    void doSave(game);
  }, [over, game, doSave]);

  const teamName = (t: TeamIndex) => en(TEAM[t].name);
  const scores = game?.scores ?? [0, 0];
  const overlay = <><ScorePop pop={pop} /><Cheer cheer={cheer} onDone={() => setCheer(null)} /></>;
  const bar = game ? (
    <>
      {([0, 1] as TeamIndex[]).map((t) => (
        <motion.span key={`${t}:${scores[t]}`} initial={still ? false : { scale: 0.85 }} animate={{ scale: 1 }} transition={reward}>
          <BarFigure tone={t === 0 ? "brass" : "ink"} icon={<span className={cn("h-3 w-3 rounded-full", t === 0 ? "bg-hec-brass-fill" : "bg-hec-leaf")} />} value={scores[t]} label={`${teamName(t)}: ${scores[t]}`} />
        </motion.span>
      ))}
    </>
  ) : null;

  // ------------------------------------------------------------ the teams, before the game
  if (!game) {
    return (
      <Stage title={en("showdown.name")} onQuit={onClose}>
        <div className="mx-auto flex w-full max-w-4xl flex-col items-center gap-6 text-center">
          <p className="max-w-prose text-hec-h3 text-hec-ink-soft"><T k="showdown.body" /></p>
          <div className="grid w-full gap-4 sm:grid-cols-2">
            {([0, 1] as TeamIndex[]).map((t) => (
              <section key={t} className={cn("rounded-hec-lg border-2 bg-hec-surface p-5 text-left", TEAM[t].ring)}>
                <h2 className={cn("font-display text-hec-h2 font-medium", TEAM[t].text)}><T k={TEAM[t].name} /></h2>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {teams[t].map((p) => (
                    <li key={p.id} className="inline-flex items-center gap-2 rounded-full border border-hec-line-strong bg-hec-raised py-1 pl-1.5 pr-3 text-hec-body text-hec-ink">
                      <span className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full border border-hec-line bg-hec-sunken text-hec-caption font-bold text-hec-ink">
                        {p.avatarUrl ? <img src={getAvatarUrl(p.avatarUrl)} alt="" className="h-full w-full object-cover" /> : studentInitials(p.label)}
                      </span>
                      <span>{p.label}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          {players.length < 2 || bank.length === 0 ? (
            <p role="alert" className="text-hec-body text-hec-ink-soft"><T k="showdown.few" /></p>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button type="button" className={BUTTON_SECONDARY} onClick={() => setSeed((s) => s + 1)}><Shuffle className="h-5 w-5" aria-hidden="true" /><T k="showdown.shuffle" /></button>
              <button type="button" className={BUTTON_BRASS} onClick={start} data-showdown-start><T k="showdown.start" viClassName="text-hec-on-brass/80" /></button>
            </div>
          )}
        </div>
      </Stage>
    );
  }

  // ------------------------------------------------------------ the end
  if (over) {
    const w = winner(game);
    const said = Object.values(game.answers).flat().filter((a) => a.ok).length;
    const all = Object.values(game.answers).flat().length;
    const line = en("showdown.said", { n: said });
    return (
      <Stage title={en("showdown.name")} onQuit={onClose} bar={bar}>
        <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-5 text-center">
          <h2 className={cn("font-display text-hec-h1 font-medium sm:text-5xl", w === null ? "text-hec-ink" : TEAM[w].text)}>
            {w === null ? <T k="showdown.draw" /> : <T k="showdown.wins" vars={{ team: teamName(w) }} noVi />}
          </h2>
          <Suspense fallback={<div className="w-full rounded-hec-lg border border-hec-line bg-hec-surface" style={{ aspectRatio: "800 / 450" }} />}>
            <WinPlayer score={Math.max(scores[0], scores[1])} rights={said} tasks={all} coins={said * 10} label={w === null ? en("end.score") : teamName(w)} line={line} />
          </Suspense>
          <p className="sr-only" role="status">{teamName(0)} {scores[0]}, {teamName(1)} {scores[1]}. {line}.</p>
          {save.state === "saved" && (save.n ?? 0) > 0 && <p className="text-hec-body text-hec-ink-soft" data-showdown-saved><T k="showdown.saved" vars={{ n: save.n ?? 0 }} /></p>}
          {save.state === "failed" && (
            <div role="alert" className="flex flex-col items-center gap-2 rounded-hec-md border border-hec-warn/40 bg-hec-warn-tint p-4 text-hec-small text-hec-ink">
              <T k="end.save.fail" />
              <button type="button" className={BUTTON_SECONDARY} onClick={() => void doSave(game)}><T k="end.save.retry" /></button>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button type="button" className={BUTTON_BRASS} disabled={save.state === "saving"} onClick={() => { setSeed((s) => s + 1); setGame(null); }}><T k="end.again" viClassName="text-hec-on-brass/80" /></button>
            <button type="button" className={BUTTON_SECONDARY} disabled={save.state === "saving"} onClick={onClose}><T k="end.home" /></button>
          </div>
        </div>
      </Stage>
    );
  }

  const who = speaker(game);
  const team = speakingTeam(game);
  const last = game.last;

  // ------------------------------------------------------------ a square in play
  if (playing) {
    const q = game.squares[playing.square];
    const suggestion = heard ? heard.verdict.ok : null;
    return (
      <Stage title={en("showdown.name")} onQuit={endNow} bar={bar} overlay={overlay}>
        <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-4">
          <div className={cn("inline-flex items-center gap-3 rounded-full border-2 py-1.5 pl-2 pr-5 text-center text-hec-h3 font-medium", TEAM[team].ring, TEAM[team].text)}>
            <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full border border-hec-line-strong bg-hec-sunken text-hec-small font-bold text-hec-ink">
              {who?.avatarUrl ? <img src={getAvatarUrl(who.avatarUrl)} alt="" className="h-full w-full object-cover" /> : studentInitials(who?.label ?? "")}
            </span>
            <p>
              {playing.stealing
                ? <T k="showdown.steal.go" vars={{ team: teamName(team), name: who?.label ?? "" }} noVi />
                : <T k="showdown.speaks" vars={{ name: who?.label ?? "" }} noVi />}
              <span className="ml-2 tabular-nums text-hec-ink-soft">{playing.stealing ? Math.round(q.points / 2) : q.points}</span>
            </p>
          </div>
          <TaskTurn key={`${playing.square}:${playing.stealing}`} item={q.item} ear={ear} readAloud={readAloud} plain onVerdict={(r) => {
            setHeard(r);
            onVoiceTurn?.({
              kind: q.item.kind,
              matched: r.verdict.ok,
              why: r.verdict.why,
              hasText: r.heard.text.trim().length > 0,
              hasError: !!r.heard.error,
              ...(r.heard.error ? { error: r.heard.error } : {}),
            });
          }}>
            <div className="flex w-full flex-col items-center gap-3">
              {heard?.heard.text.trim() ? (
                <p className="max-w-prose text-center text-hec-small text-hec-ink-soft"><T k="showdown.mic.says" noVi /> <span className="italic text-hec-ink">{heard.heard.text}</span></p>
              ) : null}
              <div className="flex flex-wrap items-center justify-center gap-4">
                <button
                  type="button" onClick={() => confirm(true)} data-showdown-right
                  className={cn("inline-flex min-h-[4rem] min-w-[10rem] items-center justify-center gap-2 rounded-hec-lg border-2 px-6 text-hec-h3 font-semibold transition-colors duration-hec-1 ease-hec motion-safe:active:scale-[0.97]", FOCUS,
                    suggestion === true ? "border-hec-leaf bg-hec-leaf text-hec-paper" : "border-hec-leaf text-hec-leaf hover:bg-hec-leaf-tint")}
                >
                  <Check className="h-6 w-6" aria-hidden="true" /><T k="showdown.right" noVi />
                </button>
                <button
                  type="button" onClick={() => confirm(false)} data-showdown-notyet
                  className={cn("inline-flex min-h-[4rem] min-w-[10rem] items-center justify-center gap-2 rounded-hec-lg border-2 px-6 text-hec-h3 font-semibold transition-colors duration-hec-1 ease-hec motion-safe:active:scale-[0.97]", FOCUS,
                    suggestion === false ? "border-hec-ink-soft bg-hec-raised text-hec-ink" : "border-hec-line-strong text-hec-ink-soft hover:bg-hec-raised")}
                >
                  <X className="h-6 w-6" aria-hidden="true" /><T k="showdown.notyet" noVi />
                </button>
              </div>
              <p className="text-hec-caption text-hec-ink-faint"><T k="showdown.judge" noVi /></p>
            </div>
          </TaskTurn>
        </div>
      </Stage>
    );
  }

  // ------------------------------------------------------------ the board
  const lastSquare = last ? game.squares[last.square] : null;
  const lastLine = !last ? null : last.ok
    ? <T k={last.twist === "double" ? "showdown.double" : last.twist === "lucky" ? "showdown.lucky" : last.twist === "steal" ? "showdown.stolen" : "showdown.won"} vars={{ n: last.gained, team: teamName(last.team), stolen: last.stolen }} noVi />
    : lastSquare?.state === "closed"
    ? <><T k="showdown.closed" noVi /> <span className="font-display text-hec-ink">{modelAnswer(lastSquare.item) ?? ""}</span></>
    : null;

  const lead = scores[0] - scores[1];
  const leftSquares = game.squares.filter((q) => q.state === "open").length;
  return (
    <Stage title={en("showdown.name")} onQuit={endNow} bar={bar} overlay={overlay}>
      <div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-3">
        <p className="min-h-[2rem] text-center text-hec-h3 text-hec-ink-soft" role="status" aria-live="polite">{lastLine}</p>
        <p className="text-center text-hec-small tabular-nums text-hec-ink-soft" data-showdown-lead>
          {lead === 0 ? <T k="showdown.level" noVi /> : <T k="showdown.lead" vars={{ team: teamName(lead > 0 ? 0 : 1), n: Math.abs(lead) }} noVi />}
          {" · "}<T k="showdown.left" vars={{ n: leftSquares }} noVi />
        </p>
        <p className={cn("rounded-full border-2 px-5 py-2 text-center text-hec-h2 font-medium", TEAM[game.turn].ring, TEAM[game.turn].text)}>
          <T k="showdown.pick" vars={{ name: who?.label ?? "" }} noVi />
        </p>
        <div className="grid w-full grid-cols-4 gap-2 sm:gap-3" data-showdown-board>
          {game.squares.map((q, i) => {
            const open = q.state === "open";
            return (
              <motion.button
                key={i} type="button" disabled={!open} onClick={() => { sfx.pick(); setGame((g) => (g ? pickSquare(g, i) : g)); }}
                aria-label={open ? `Square ${i + 1}, ${q.points} points` : `Square ${i + 1}, done`}
                initial={still ? false : { opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ ...soft, delay: still ? 0 : (i % 4) * 0.03 + Math.floor(i / 4) * 0.03 }}
                whileTap={still || !open ? undefined : { scale: 0.95 }}
                className={cn(
                  "flex aspect-[4/3] flex-col items-center justify-center rounded-hec-lg border-2 font-display sm:aspect-[5/2]", FOCUS,
                  open ? "border-hec-line-strong bg-hec-surface text-hec-ink hover:border-hec-brass hover:bg-hec-raised"
                    : q.state === "won" && q.by !== null ? cn("border-transparent", TEAM[q.by].fill)
                    : "border-hec-line bg-hec-sunken text-hec-ink-faint",
                )}
              >
                <span className="text-hec-h1 font-semibold tabular-nums sm:text-4xl">{open ? i + 1 : q.state === "won" ? <Check className="h-8 w-8" aria-hidden="true" /> : <X className="h-8 w-8" aria-hidden="true" />}</span>
                {open && <span className="text-hec-small tabular-nums text-hec-ink-soft">{q.points}</span>}
              </motion.button>
            );
          })}
        </div>
        <button type="button" className={cn(BUTTON_SECONDARY, "mt-2")} onClick={endNow}><T k="showdown.end" /></button>
      </div>
    </Stage>
  );
}

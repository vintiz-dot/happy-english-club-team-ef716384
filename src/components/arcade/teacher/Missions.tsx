/**
 * Missions on the teachers' Games page: set one of your question sets as a game the class plays AT HOME (owner,
 * 11 Dec 2026: "all games must be accessible by the teacher and only the teacher can assign a game"). A mission is
 * an assignment for home with a question set; a child sees it on their own page only while it is set here, and the
 * database hands out its questions only then (migration 20261211140000_arcade_missions.sql).
 *
 * The teacher is told, before setting one, how many of the set's questions a child can be asked alone: something
 * acted out needs a person watching, and reading aloud or a talk needs a microphone (lib/arcade/mission.ts).
 * What comes back is who has played, never a ranking of children.
 */
import { useMemo, useState } from "react";
import { FOCUS } from "@/components/aurelia/shared";
import type { Mode } from "@/components/arcade/modes";
import { BADGE_SUCCESS, BUTTON_QUIET, BUTTON_SECONDARY } from "@/components/student/nova/ivory";
import type { Assignment, MissionPlayed } from "@/lib/arcade/api";
import type { Shift } from "@/lib/arcade/levels";
import { missionFit, MISSION } from "@/lib/arcade/mission";
import { wordsFrom } from "@/lib/arcade/spellVault";
import type { GameAnswers, QuestionSet } from "@/lib/arcade/types";
import { cn } from "@/lib/utils";

const SELECT = cn("min-h-hec-target w-full rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-body text-hec-ink", FOCUS);
const PILL = (on: boolean) => cn("min-h-hec-target rounded-full border px-4 py-2 text-hec-small font-medium transition-colors duration-hec-hover ease-hec", FOCUS,
  on ? "border-hec-action bg-hec-action text-hec-on-action" : "border-hec-line-strong bg-hec-raised text-hec-ink hover:bg-hec-sunken");
const short = (m: Mode | undefined, id: string) => (m ? m.name.replace(/^Hushbreakers:\s*/i, "") : id);

export interface MissionsPanelProps {
  className: string;
  /** the modes a child can play alone at home */
  modes: Mode[];
  /** the teacher's saved question sets (one read on this visit cannot be sent home) */
  sets: QuestionSet[];
  /** ready-made sets of the class's own book; the page keeps a copy as the teacher's own when one is sent home */
  ready?: QuestionSet[];
  /** the class's open assignments */
  assignments: Assignment[];
  /** the mission games this class's children have kept */
  plays: MissionPlayed[];
  /** children's names by id, where the page knows them */
  names: Map<string, string>;
  onSet: (m: { game: string; setId: string; dueOn: string | null; shift: Shift; answers: GameAnswers }) => Promise<void>;
  onDue: (id: string, dueOn: string | null) => Promise<void>;
  onEnd: (id: string) => Promise<void>;
}

/** "Played by 3 children: An, Bao, Chi" for one mission, names in A-Z order, never an order of merit. */
export function playedLine(plays: MissionPlayed[], assignmentId: string, names: Map<string, string>): string {
  const mine = plays.filter((g) => g.assignmentId === assignmentId);
  const kids = [...new Set(mine.map((g) => g.studentId))];
  if (kids.length === 0) return "Nobody has played it yet.";
  const known = kids.map((k) => names.get(k)).filter((n): n is string => !!n).sort((a, b) => a.localeCompare(b));
  const rest = kids.length - known.length;
  const who = known.length ? `: ${known.join(", ")}${rest > 0 ? ` and ${rest} more` : ""}` : "";
  return `Played by ${kids.length} ${kids.length === 1 ? "child" : "children"}${who}. ${mine.length} ${mine.length === 1 ? "game" : "games"} in all.`;
}

export function MissionsPanel(p: MissionsPanelProps) {
  const open = useMemo(() => p.assignments.filter((a) => a.place === "home" && !!a.setId && p.modes.some((m) => m.id === a.game)), [p.assignments, p.modes]);
  const [game, setGame] = useState(p.modes[0]?.id ?? "");
  const [setId, setSetId] = useState("");
  const [answers, setAnswers] = useState<GameAnswers>("question");
  const [shift, setShift] = useState<Shift>(0);
  const [due, setDue] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");

  const mode = p.modes.find((m) => m.id === game) ?? p.modes[0];
  const ready = p.ready ?? [];
  const set = [...p.sets, ...ready].find((s) => s.id === setId) ?? p.sets[0] ?? ready[0];
  const taken = !!mode && open.some((a) => a.game === mode.id);
  const fit = set ? missionFit(answers, set.questions) : null;
  const most = fit ? Math.max(fit.quiet, fit.aloud ?? 0) : 0;
  const tooFew = !mode?.noMic && !!fit && most < MISSION.fewest;
  // Spell Vault hides words, not questions: the one-word answers of the set
  const words = mode?.noMic && set ? wordsFrom(set.questions).length : null;

  const act = async (work: () => Promise<void>, done: string) => {
    setBusy(true); setSaid("");
    try { await work(); setSaid(done); } catch (e) { setSaid(e instanceof Error ? e.message : "That did not work. Try once more."); } finally { setBusy(false); }
  };

  if (p.modes.length === 0) return null;
  return (
    <section className="space-y-4" aria-labelledby="arcade-missions-title" data-arcade-missions-panel>
      <div>
        <h2 id="arcade-missions-title" className="font-display text-hec-h3 font-medium text-hec-ink">Missions: your questions at home</h2>
        <p className="mt-1 max-w-3xl text-hec-small text-hec-ink-soft">
          Send one of your question sets, or a ready-made one for the class's book, home as a game. A child in {p.className} plays it alone on a phone or a computer: the game checks each answer, then shows the right answer and your explanation.
          The microphone never marks a child wrong; with no microphone every answer is tapped, built or typed. Nothing is recorded, and no class points are given.
        </p>
      </div>

      {!set ? (
        <p className="text-hec-small text-hec-ink">Keep a question set first (above, under "Your questions"). A sample set cannot be sent home.</p>
      ) : (
        <div className="space-y-4 rounded-hec-md border border-hec-line bg-hec-surface p-4">
          <fieldset>
            <legend className="mb-2 text-hec-small font-medium text-hec-ink">Game</legend>
            <div className="flex flex-wrap gap-2">
              {p.modes.map((m) => <button key={m.id} type="button" aria-pressed={mode?.id === m.id} className={PILL(mode?.id === m.id)} onClick={() => setGame(m.id)} data-arcade-mission-mode={m.id}>{short(m, m.id)}</button>)}
            </div>
          </fieldset>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="block text-hec-small font-medium text-hec-ink" htmlFor="arcade-mission-set">Questions</label>
              <select id="arcade-mission-set" className={cn(SELECT, "mt-1")} value={set?.id ?? ""} onChange={(e) => setSetId(e.target.value)}>
                {p.sets.length > 0 && <optgroup label="Your question sets">{p.sets.map((s) => <option key={s.id} value={s.id}>{s.title} ({s.questions.length})</option>)}</optgroup>}
                {ready.length > 0 && <optgroup label="Ready-made, this class's book">{ready.map((s) => <option key={s.id} value={s.id}>{s.title} ({s.questions.length})</option>)}</optgroup>}
              </select>
            </div>
            <label className="block text-hec-small font-medium text-hec-ink">
              Finish by (optional)
              <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={cn(SELECT, "mt-1")} />
            </label>
            {!mode?.noMic && (
            <fieldset>
              <legend className="mb-2 text-hec-small font-medium text-hec-ink">Answers</legend>
              <div className="flex flex-wrap gap-2">
                {([["question", "As each question says"], ["say", "Everything aloud"], ["quiet", "Quiet: tap, build, type"]] as [GameAnswers, string][]).map(([v, label]) => (
                  <button key={v} type="button" aria-pressed={answers === v} className={PILL(answers === v)} onClick={() => setAnswers(v)}>{label}</button>
                ))}
              </div>
            </fieldset>
            )}
            <fieldset>
              <legend className="mb-2 text-hec-small font-medium text-hec-ink">Level</legend>
              <div className="flex flex-wrap gap-2">
                {([[-1, "Easier"], [0, "The class's level"], [1, "Harder"]] as [Shift, string][]).map(([v, label]) => (
                  <button key={v} type="button" aria-pressed={shift === v} className={PILL(shift === v)} onClick={() => setShift(v)}>{label}</button>
                ))}
              </div>
            </fieldset>
          </div>
          {words != null ? (
            <p className="text-hec-small text-hec-ink-soft" data-arcade-mission-fit>
              {words === 0 ? "None of these answers is one word, so a child gets words from the class's word list." : `${words} of these answers ${words === 1 ? "is one word" : "are one word"}: they are the hidden words, and the questions are the clues.`}
              {words > 0 && words < 4 && " A game has 4 words, so the rest come from the class's word list."} Typed only: no microphone is used.
            </p>
          ) : fit && (
            <p className="text-hec-small text-hec-ink-soft" data-arcade-mission-fit>
              At home a child can be asked {fit.quiet} of these {fit.all} questions without a microphone{fit.aloud != null ? ` and ${fit.aloud} with one` : ""}.
              {(fit.quiet < fit.all || (fit.aloud != null && fit.aloud < fit.all)) && " Acting needs you watching, and reading aloud or a talk needs a microphone, so those are left out there."}
              {tooFew && ` A mission needs at least ${MISSION.fewest} questions a child can be asked alone.`}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className={BUTTON_SECONDARY} disabled={busy || !mode || !set || taken || tooFew} data-arcade-mission-set
              onClick={() => { if (mode && set) void act(() => p.onSet({ game: mode.id, setId: set.id, dueOn: due || null, shift, answers }), `${short(mode, mode.id)} with "${set.title}" is set for ${p.className}. The children see it on their page now.`); }}>
              Set for home
            </button>
            {taken && mode && <p className="text-hec-small text-hec-ink-soft">{short(mode, mode.id)} is already set for home. Take it away below to send other questions.</p>}
          </div>
        </div>
      )}

      {open.length > 0 && (
        <ul className="divide-y divide-hec-line border-y border-hec-line">
          {open.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3" data-arcade-mission-open={a.game}>
              <div className="min-w-0 flex-1 basis-64">
                <p className="text-hec-body font-medium text-hec-ink">
                  {short(p.modes.find((m) => m.id === a.game), a.game)}: {p.sets.find((s) => s.id === a.setId)?.title ?? "a question set"}
                  <span className={cn("ml-2 align-middle", BADGE_SUCCESS)}>Set for home</span>
                </p>
                <p className="text-hec-small text-hec-ink-soft">{playedLine(p.plays, a.id, p.names)}</p>
              </div>
              <label className="flex items-center gap-2 text-hec-small text-hec-ink">
                Finish by
                <input type="date" value={a.dueOn ?? ""} disabled={busy} onChange={(e) => { const v = e.target.value; void act(() => p.onDue(a.id, v || null), v ? "Date saved." : "Date cleared."); }}
                  className={cn("min-h-hec-target rounded-hec-md border border-hec-line-strong bg-hec-raised px-3 text-hec-small text-hec-ink", FOCUS)} />
              </label>
              <button type="button" className={BUTTON_QUIET} disabled={busy} onClick={() => void act(() => p.onEnd(a.id), `Taken away from ${p.className}. The games already played are kept.`)}>Take it away</button>
            </li>
          ))}
        </ul>
      )}
      {said && <p role="status" className="text-hec-small text-hec-ink">{said}</p>}
    </section>
  );
}

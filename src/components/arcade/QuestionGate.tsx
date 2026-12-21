/**
 * One whole question, for any game of the arcade: mount it when your game wants a question answered and it does
 * the rest the way every game must (ask.ts and QuestionPanel.tsx): think time, the way of answering, one more
 * try after a hint, "say it together" in the classes that have it, the teacher's keys, then the answer with its
 * explanation. It calls `onDone` once, after the class has seen the answer and the teacher pressed Next (or
 * skipped the question).
 *
 * A game scores from `onDone` only. `credit` is how much of the question's worth the rules give:
 * 1 right first time, 0.5 right after the hint, 0.25 said together, 0 not answered or skipped.
 *
 *   <QuestionGate key={q.id} q={q} set={questions} plan={plan} answers={answers} ear={ear}
 *     who={{ name: "Lan", group: "Tigers", colour: "#39e6ff" }} label="Wave 2" onDone={(r) => ...} />
 *
 * It draws the right-hand panel (hush.css, sized in --u), so it must sit inside an element with class "hb-root".
 */
import { useMemo, useRef, useState } from "react";
import { afterMiss, openAsk, type Answer, type Ask } from "@/lib/arcade/ask";
import { rng } from "@/lib/arcade/judge";
import type { Plan } from "@/lib/arcade/levels";
import type { AnswerBy, GameAnswers, Question } from "@/lib/arcade/types";
import type { Ear } from "@/lib/speakGames/listen";
import { useArcadeSession, useGateLog } from "./GateLog";
import { QuestionPanel, usable, type AskFx } from "./QuestionPanel";

export interface GateResult {
  q: Question;
  ok: boolean;
  /** the try the question ended on */
  tryNo: number;
  /** it ended with everyone saying the answer together */
  together: boolean;
  by: AnswerBy;
  /** the teacher's key decided it */
  teacher: boolean;
  skipped: boolean;
  /** 1, 0.5, 0.25 or 0: the share of the question's worth the rules give */
  credit: number;
  /** seconds spent on this question (Phase 2 item 2.10 pacing telemetry) */
  elapsedSec?: number;
  /** true when answered in simultaneous all-crews mode (Phase 2 item 2.7) */
  simultaneous?: boolean;
}

export interface QuestionGateProps {
  q: Question;
  /** the whole set: wrong options for a tapped answer are borrowed from it */
  set: Question[];
  plan: Plan;
  answers: GameAnswers;
  ear: Ear | null;
  who: { id?: string; name: string; group: string; colour: string; avatarUrl?: string | null };
  label: string;
  paused?: boolean;
  fx?: AskFx;
  /** the tests fix it; a real game leaves it out */
  seed?: number;
  /** headlines on the answer card; the defaults suit any game */
  words?: { right?: string; together?: string; missed?: string; missedNote?: string; say?: string };
  /** each answer as it comes in, before the rules act on it (for a flash or a sound) */
  onAnswer?: (a: Answer, ask: Ask) => void;
  onDone: (r: GateResult) => void;
}

export function QuestionGate(p: QuestionGateProps) {
  const rand = useMemo(() => rng(p.seed ?? Math.floor(Math.random() * 1e9) + 1), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [ask, setAsk] = useState<Ask>(() => openAsk(p.q, p.plan, p.answers, p.set, rand, usable(p.ear) && p.plan.mic));
  const [end, setEnd] = useState<GateResult | null>(null);
  const [shake, setShake] = useState(false);
  const sent = useRef(false);
  const startedAt = useRef(Date.now());
  const log = useGateLog();
  const session = useArcadeSession();

  const finish = (r: GateResult) => { if (sent.current) return; sent.current = true; log?.(r, p.who); p.onDone(r); };
  const result = (ok: boolean, a: Answer, skipped = false): GateResult => {
    const rawSec = (Date.now() - startedAt.current) / 1000;
    const elapsedSec = Math.round(Math.max(0.5, Math.min(300, rawSec)) * 10) / 10;
    return {
      q: ask.q, ok, tryNo: ask.tryNo, together: ask.together, by: a.by ?? ask.way.by, teacher: !!a.teacher, skipped,
      credit: !ok ? 0 : ask.together ? 0.25 : ask.tryNo > 1 ? 0.5 : 1,
      elapsedSec,
      ...(session?.simultaneous && session.simultaneous !== "off" && !p.plan.solo ? { simultaneous: true } : {}),
    };
  };

  const onAnswer = (a: Answer) => {
    if (end) return;
    p.onAnswer?.(a, ask);
    // "say it together": everyone said it with the screen, and that ends the question as right
    if (ask.together || a.ok) { setEnd(result(true, a)); return; }
    const next: Ask = { ...ask, struck: [...ask.struck] };
    if (afterMiss(next, p.plan, a, rand)) { setAsk(next); setShake(true); setTimeout(() => setShake(false), 650); return; }
    setEnd(result(false, a));
  };

  const w = p.words ?? {};
  return (
    <QuestionPanel
      ask={ask} phase={end ? "echo" : "ask"} askKey={ask.q.id}
      echo={end ? { ok: end.ok, together: end.together, headline: end.ok ? (end.together ? w.together ?? "TOGETHER!" : w.right ?? "RIGHT!") : w.missed ?? "NOT THIS TIME", note: end.ok ? undefined : w.missedNote ?? "Listen to the answer." } : null}
      who={p.who} label={p.label} sayLabel={w.say ?? "say it"} plan={p.plan} ear={p.ear} paused={p.paused} shake={shake} fx={p.fx}
      onAnswer={onAnswer}
      onSkip={() => finish(result(false, { ok: false }, true))}
      onNext={() => { if (end) finish(end); }}
    />
  );
}

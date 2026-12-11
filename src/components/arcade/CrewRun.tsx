/**
 * Hushbreakers, Crew Run: the class-screen game (owner, 11 Dec 2026). The rules are crewRun.ts, the city is
 * world/HushWorld.ts; this file is the screen between them: who is up, the question, the way it is answered,
 * the answer and its explanation, the crates, the fight, the podium.
 *
 * Things this screen must always do (the evidence report's rules, named in levels.ts):
 *   - the TEACHER is the last judge: Space = right, X = not yet, at every gate and for every way of answering.
 *     The microphone only ever says "right" by itself; it never marks a child wrong (no red cross): when it does
 *     not hear the answer it shows what it heard and waits for the teacher;
 *   - think time before answers open, and no countdown where the class's plan has none;
 *   - after EVERY question the right answer is shown and said, with the teacher's explanation; a Fix it ends on
 *     the right sentence;
 *   - only crews are ranked; praise names the crew and what it did.
 *
 * Nothing is recorded: the microphone's sound goes to the speech engine the speaking games already use
 * (src/lib/speakGames/listen.ts) and only its words come back.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { answer, arrive, begin, pick, proceed, riderOf, shouted, skip, standings, start, summary, SHOUT, type RunState, type RunSummary, type RiderIn } from "@/lib/arcade/crewRun";
import { judgeBuilt, judgeSaid, judgeTap, judgeTyped, tilesOf } from "@/lib/arcade/judge";
import type { Plan } from "@/lib/arcade/levels";
import { rightOption } from "@/lib/arcade/sheet";
import type { GameAnswers, Question } from "@/lib/arcade/types";
import type { SpeakKind } from "@/lib/speakGames/hear";
import { spokenWords } from "@/lib/speakGames/hear";
import type { Ear } from "@/lib/speakGames/listen";
import { sayAloud, stopVoice } from "@/lib/speakGames/voice";
import { Clock, Gem, MicDot, Shield, Wave, tint } from "./HudBits";
import { HushAudio, type SoundMode } from "./world/audio";
import { HushWorld, type Quality } from "./world/HushWorld";
import "./hush.css";

export interface CrewRunProps {
  /** the question set's name */
  title: string;
  players: RiderIn[];
  questions: Question[];
  plan: Plan;
  crews: number;
  gates: number;
  answers: GameAnswers;
  /** a microphone opened on the teacher's tap, or null to play without one */
  ear: Ear | null;
  /** keep the finished game; a rejection is shown on the podium in its own words */
  onSave?: (summary: RunSummary, seconds: number) => Promise<void>;
  onClose: () => void;
  /** the pictures and the tests fix these; a real game leaves them out */
  quality?: Quality;
  seed?: number;
}

const wait = (ms: number, signal: AbortSignal) => new Promise<void>((resolve) => {
  if (signal.aborted) { resolve(); return; }
  const t = setTimeout(resolve, ms);
  signal.addEventListener("abort", () => { clearTimeout(t); resolve(); }, { once: true });
});

/** The answer as the class should see it: a Choose with a gap is shown as the whole sentence. */
function shownAnswer(q: Question): string {
  if (q.type === "choose") {
    const right = rightOption(q) ?? q.answer;
    return /_{2,}/.test(q.q) && spokenWords(q.answer).length < 3 ? q.q.replace(/_{2,}/g, right) : q.answer || right;
  }
  return q.answer;
}

const LETTERS = ["A", "B", "C", "D"];
/** A typed ear (the tests' stand-in for a microphone) counts as one; "none" is the teacher judging alone. */
const usable = (ear: Ear | null): ear is Ear => !!ear && ear.name !== "none";

export function CrewRun(p: CrewRunProps) {
  const micOn = usable(p.ear);
  const [run, setRun] = useState<RunState>(() => start({ players: p.players, crews: p.crews, questions: p.questions, plan: p.plan, gates: p.gates, answers: p.answers, mic: micOn, seed: p.seed ?? Math.floor(Math.random() * 1e9) + 1 }));
  const runRef = useRef(run);
  runRef.current = run;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const waveRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<HushWorld | null>(null);
  const audioRef = useRef<HushAudio | null>(null);
  const tryAbort = useRef<AbortController | null>(null);
  const startedAt = useRef(0);

  const [open, setOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [thinkLeft, setThinkLeft] = useState(0);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [heard, setHeard] = useState("");
  const [note, setNote] = useState("");
  const [typed, setTyped] = useState("");
  const [placed, setPlaced] = useState<number[]>([]);
  const [shake, setShake] = useState(false);
  const [paused, setPaused] = useState(false);
  const [sound, setSound] = useState<SoundMode>("all");
  const [meter, setMeter] = useState(0);
  const [saved, setSaved] = useState<"" | "saving" | "saved" | string>("");
  const [podiumShown, setPodiumShown] = useState(false);
  const [side, setSide] = useState(true);

  const t = run.current;
  const plan = run.plan;
  const crew = t ? run.crews[t.crew] : null;
  const rider = t ? riderOf(run, t.rider) : null;
  const colours = useMemo(() => run.crews.map((c) => c.colour), [run.crews]);

  // ------------------------------------------------------------------ the world and the sound

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const calm = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const world = new HushWorld(canvas, { crews: colours, quality: p.quality, calm });
    worldRef.current = world;
    const audio = new HushAudio();
    audioRef.current = audio;
    setSound(audio.mode);
    (window as unknown as { __hush?: unknown }).__hush = { stats: () => world.stats(), state: () => runRef.current, world };
    const fit = () => { const s = window.innerWidth / window.innerHeight >= 1; setSide(s); world.setSideHud(s); };
    fit();
    window.addEventListener("resize", fit);
    return () => {
      window.removeEventListener("resize", fit);
      tryAbort.current?.abort();
      stopVoice();
      world.dispose();
      audio.dispose();
      worldRef.current = null; audioRef.current = null;
      delete (window as unknown as { __hush?: unknown }).__hush;
    };
    // the world is built once for the game's crews
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { worldRef.current?.setPaused(paused); if (paused) { tryAbort.current?.abort(); stopVoice(); } }, [paused]);

  // the voice on screen: rings in the city and the wave in the panel
  useEffect(() => {
    if (!micOn || !listening) { worldRef.current?.voice(0); return; }
    const id = setInterval(() => {
      const level = Math.min(1, (p.ear?.level() ?? 0) * 2.4);
      worldRef.current?.voice(level);
      const bars = waveRef.current?.children;
      if (bars) for (let i = 0; i < bars.length; i++) (bars[i] as HTMLElement).style.height = `${8 + level * (40 + 52 * Math.abs(Math.sin(i * 1.7 + performance.now() / 130)))}%`;
    }, 70);
    return () => { clearInterval(id); worldRef.current?.voice(0); };
  }, [micOn, listening, p.ear]);

  // ------------------------------------------------------------------ moves

  const submit = useCallback((a: { ok: boolean; teacher?: boolean; picked?: string }) => {
    const before = runRef.current;
    if (before.phase !== "gate" || !before.current) return;
    tryAbort.current?.abort();
    stopVoice();
    const next = answer(before, a);
    const world = worldRef.current, audio = audioRef.current;
    const boss = before.current.boss;
    if (next.phase === "echo" && next.last?.ok) {
      if (boss) { world?.bossHit(next.boss?.hp ?? 0, next.boss?.max ?? 1); audio?.bossHit(); }
      else { world?.smash(); audio?.smash(); }
      audio?.hush(false);
    } else {
      if (boss) world?.bossMiss(); else world?.hold();
      audio?.notYet();
      if (next.phase === "gate") { setShake(true); setTimeout(() => setShake(false), 650); }
    }
    runRef.current = next;
    setRun(next);
  }, []);

  const goOn = useCallback(() => {
    const before = runRef.current;
    if (before.phase !== "echo" && before.phase !== "prize") return;
    stopVoice();
    const next = proceed(before);
    if (next.phase === "crate") { worldRef.current?.setCrates(true); audioRef.current?.crateDrop(); }
    runRef.current = next;
    setRun(next);
  }, []);

  const choose = useCallback((i: number) => {
    const before = runRef.current;
    if (before.phase !== "crate") return;
    tryAbort.current?.abort();
    const next = pick(before, i);
    if (next === before || !next.prize) return;
    const good = next.prize.kind !== "trap" && !next.prize.blocked;
    worldRef.current?.openCrate(i, good);
    audioRef.current?.crateOpen(good);
    runRef.current = next;
    setRun(next);
  }, []);

  const wake = useCallback(() => {
    const before = runRef.current;
    if (before.phase !== "shout") return;
    const next = shouted(before);
    worldRef.current?.bossBreak();
    audioRef.current?.win();
    audioRef.current?.hush(false);
    runRef.current = next;
    setRun(next);
  }, []);

  const go = useCallback(() => {
    const before = runRef.current;
    if (before.phase !== "ready") return;
    audioRef.current?.start();
    startedAt.current = Date.now();
    const next = begin(before);
    runRef.current = next;
    setRun(next);
  }, []);

  const pass = useCallback(() => {
    const before = runRef.current;
    if (before.phase !== "gate") return;
    tryAbort.current?.abort();
    stopVoice();
    audioRef.current?.hush(false);
    const next = skip(before);
    runRef.current = next;
    setRun(next);
  }, []);

  // ------------------------------------------------------------------ what each phase starts

  // the ride to the next gate
  useEffect(() => {
    if (run.phase !== "ride" || !run.current) return;
    const world = worldRef.current;
    world?.setActive(run.current.crew);
    audioRef.current?.hush(false);
    let done = false;
    const arriveNow = () => { if (done) return; done = true; const next = arrive(runRef.current); runRef.current = next; setRun(next); };
    world?.ride(arriveNow, run.current.boss);
    // the world calls back when the riders stop; this is only for a tab that was hidden the whole way
    const guard = setTimeout(arriveNow, 12000);
    return () => clearTimeout(guard);
  }, [run.phase, run.gate, run.current?.q.id, run.log.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // a try at the gate: read, think, open, listen
  useEffect(() => {
    if (run.phase !== "gate" || !t || paused) return;
    const ac = new AbortController();
    tryAbort.current = ac;
    const { signal } = ac;
    const q = t.q;
    const audio = audioRef.current;
    setOpen(false); setListening(false); setHeard(""); setTyped(""); setPlaced([]); setTimeLeft(null);
    setNote(t.together ? "" : t.tryNo > 1 ? "Not yet. One more try!" : "");
    audio?.hush(true);
    let clock: ReturnType<typeof setInterval> | null = null;

    const listen = async (kind: SpeakKind, say: string | null, phrases: string[], seconds: number, accept: (text: string) => boolean, onMatch: () => void) => {
      if (!usable(p.ear)) return;
      const ear = p.ear;
      const since = Date.now();
      let tries = 0;
      setListening(true);
      audio?.duck(true);
      while (!signal.aborted) {
        const got = await ear.hear({
          kind, say, phrases, seconds,
          onPartial: (text) => { setHeard(text); const v = judgeSaid(q, { text }, plan); worldRef.current?.charge(v.marks?.length ? v.marks.filter((m) => m.heard).length / v.marks.length : Math.min(0.8, spokenWords(text).length / 4)); },
          enough: accept, signal,
        });
        if (signal.aborted) break;
        if (accept(got.text) || (kind === "talk" && judgeSaid(q, got, plan).ok)) { onMatch(); break; }
        if (got.text.trim()) { tries++; setHeard(got.text); }
        // the microphone never marks a child wrong: after two goes it steps back and the teacher decides
        if (tries >= 2 || kind === "talk" || Date.now() - since > 25000) { setNote("Teacher decides: SPACE = right, X = not yet"); break; }
      }
      setListening(false);
      audio?.duck(false);
    };

    void (async () => {
      if (t.together) {
        setNote("Say it together!");
        audio?.duck(true);
        await sayAloud(q.answer, { slow: true, signal });
        audio?.duck(false);
        if (signal.aborted) return;
        setOpen(true);
        void listen("echo", q.answer, [], 10, (text) => spokenWords(text).length > 0, () => submit({ ok: true }));
        return;
      }
      const thinkS = t.tryNo === 1 ? plan.think : 1;
      setThinkLeft(thinkS);
      const tick = setInterval(() => setThinkLeft((n) => Math.max(0, n - 1)), 1000);
      const read = plan.readAloud && t.tryNo === 1 && q.type !== "read" ? (async () => { audio?.duck(true); await sayAloud(q.type === "fix" ? `Fix it. ${q.q}` : q.q, { signal }); audio?.duck(false); })() : Promise.resolve();
      await Promise.all([read, wait(thinkS * 1000, signal)]);
      clearInterval(tick);
      if (signal.aborted) return;
      setThinkLeft(0);
      setOpen(true);
      const judged = !t.way.teacherOnly;
      if (t.seconds != null) {
        const ends = Date.now() + t.seconds * 1000;
        setTimeLeft(t.seconds);
        clock = setInterval(() => {
          const left = (ends - Date.now()) / 1000;
          setTimeLeft(Math.max(0, left));
          if (left <= 5 && left > 0 && Math.abs(left - Math.round(left)) < 0.13) audio?.tick();
          if (left <= 0) {
            if (clock) clearInterval(clock);
            // time is a miss only where the game itself can judge; a talk or an acted answer just ends
            if (judged && q.type !== "talk") submit({ ok: false }); else setNote("Time! Teacher decides: SPACE = right, X = not yet");
          }
        }, 250);
      }
      if (t.way.by === "say" && judged) {
        const accept = (text: string) => judgeSaid(q, { text }, plan).ok;
        const kind: SpeakKind = q.type === "talk" ? "talk" : q.type === "read" ? "echo" : q.type === "fix" || q.type === "order" ? "fix" : q.type === "choose" || spokenWords(q.answer).length <= 3 ? "name" : "recall";
        const say = kind === "echo" || kind === "recall" ? q.answer || q.q : null;
        const phrases = q.type === "choose" ? q.options : kind === "name" ? [q.answer, ...q.accept] : q.type === "talk" ? q.keywords : [];
        void listen(kind, say, phrases, q.type === "talk" ? t.seconds ?? plan.talkSeconds : Math.min(15, t.seconds ?? 12), accept, () => submit({ ok: true }));
      }
    })();

    return () => { ac.abort(); if (clock) clearInterval(clock); audio?.duck(false); };
  }, [run.phase, t?.q.id, t?.tryNo, t?.together, run.gate, run.log.length, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // the answer and its explanation, said aloud
  useEffect(() => {
    if (run.phase !== "echo" || !t || paused) return;
    const ac = new AbortController();
    const q = t.q;
    const ans = shownAnswer(q);
    const audio = audioRef.current;
    void (async () => {
      await wait(run.last?.ok ? 900 : 500, ac.signal);
      if (ac.signal.aborted) return;
      audio?.duck(true);
      if (ans && !run.last?.together) await sayAloud(ans, { signal: ac.signal });
      if (plan.readAloud && q.explain && !ac.signal.aborted) await sayAloud(q.explain, { signal: ac.signal });
      audio?.duck(false);
    })();
    return () => { ac.abort(); stopVoice(); audio?.duck(false); };
  }, [run.phase, run.log.length, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // crates: a number said aloud picks one too
  useEffect(() => {
    if (run.phase !== "crate" || paused || !usable(p.ear) || !plan.mic) return;
    const ac = new AbortController();
    tryAbort.current = ac;
    const which = (text: string) => { const w = spokenWords(text); return w.includes("one") || w.includes("left") || w.includes("first") ? 0 : w.includes("two") || w.includes("middle") || w.includes("second") ? 1 : w.includes("three") || w.includes("right") || w.includes("third") ? 2 : -1; };
    void (async () => {
      await wait(900, ac.signal);
      if (ac.signal.aborted || !usable(p.ear)) return;
      const got = await p.ear.hear({ kind: "name", phrases: ["one", "two", "three", "left", "middle", "right"], seconds: 12, enough: (text) => which(text) >= 0, signal: ac.signal });
      if (!ac.signal.aborted && which(got.text) >= 0) choose(which(got.text));
    })();
    return () => ac.abort();
  }, [run.phase, run.log.length, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // the prize is seen for a moment, then the ride goes on by itself
  useEffect(() => {
    if (run.phase !== "prize" || paused) return;
    const id = setTimeout(goOn, 2800);
    return () => clearTimeout(id);
  }, [run.phase, run.log.length, paused, goOn]);

  // the shout: the class's own noise fills the meter (or the teacher's key does)
  useEffect(() => {
    if (run.phase !== "shout" || paused) return;
    setMeter(0);
    audioRef.current?.hush(true);
    if (!usable(p.ear)) return;
    const ear = p.ear;
    let m = 0;
    const id = setInterval(() => {
      const level = Math.min(1, ear.level() * 2.4);
      worldRef.current?.voice(level);
      m = Math.max(0, Math.min(1, m + (level > 0.3 ? 0.045 * (0.5 + level) : -0.012)));
      setMeter(m);
      if (m >= 1) { clearInterval(id); wake(); }
    }, 80);
    setListening(true);
    return () => { clearInterval(id); setListening(false); };
  }, [run.phase, paused, p.ear, wake]);

  // the podium, and keeping the game
  useEffect(() => {
    if (run.phase !== "podium") return;
    const order = standings(run).map((s) => s.crew.id);
    const id = setTimeout(() => { worldRef.current?.podium(order); setPodiumShown(true); }, run.boss ? 2600 : 200);
    if (p.onSave && saved === "") {
      setSaved("saving");
      p.onSave(summary(run), Math.round((Date.now() - (startedAt.current || Date.now())) / 1000)).then(() => setSaved("saved"), (e: unknown) => setSaved(e instanceof Error ? e.message : "The game could not be saved."));
    }
    return () => clearTimeout(id);
  }, [run.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------------ answering by hand

  const tap = (option: string) => {
    if (!t || !open || t.struck.includes(option)) return;
    audioRef.current?.tap(); worldRef.current?.pulse();
    submit({ ok: judgeTap(t.q, option).ok, picked: option });
  };
  const sendTyped = () => {
    if (!t || !open || !typed.trim()) return;
    submit({ ok: judgeTyped(t.q, typed, plan).ok });
  };
  const tiles = t?.way.tiles ?? [];
  const sendBuilt = () => {
    if (!t || !open || placed.length !== tiles.length) return;
    submit({ ok: judgeBuilt(t.q, placed.map((i) => tiles[i])).ok });
  };
  const place = (i: number, before?: number) => {
    if (!open) return;
    audioRef.current?.tap(); worldRef.current?.pulse();
    setPlaced((cur) => {
      const rest = cur.filter((x) => x !== i);
      if (before === undefined) return cur.includes(i) ? rest : [...cur, i];
      const at = rest.indexOf(before);
      return at < 0 ? [...rest, i] : [...rest.slice(0, at), i, ...rest.slice(at)];
    });
    worldRef.current?.charge(Math.min(1, (placed.length + 1) / Math.max(1, tiles.length)));
  };

  // ------------------------------------------------------------------ keys

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const inField = (e.target as HTMLElement | null)?.tagName === "INPUT";
      const k = e.key.toLowerCase();
      const s = runRef.current;
      if (k === "escape") { setPaused((v) => !v); return; }
      if (inField) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (k === "m") { const mode = audioRef.current?.cycle(); if (mode) setSound(mode); return; }
      if (k === "f") { void toggleFull(rootRef.current); return; }
      if (paused) return;
      const space = k === " " || k === "enter";
      if (space) e.preventDefault();
      if (s.phase === "ready" && space) go();
      else if (s.phase === "gate") {
        const cur = s.current;
        if (k === " ") submit({ ok: true, teacher: true });
        else if (k === "x") submit({ ok: false, teacher: true });
        else if (k === "s") pass();
        else if (k === "enter" && cur?.way.by === "build") sendBuilt();
        else if (cur?.way.by === "tap" && cur.way.options) {
          const i = ["1", "2", "3", "4"].indexOf(k) >= 0 ? Number(k) - 1 : ["a", "b", "c", "d"].indexOf(k);
          if (i >= 0 && i < cur.way.options.length) tap(cur.way.options[i]);
        }
      } else if ((s.phase === "echo" || s.phase === "prize") && (space || k === "arrowright")) goOn();
      else if (s.phase === "crate" && ["1", "2", "3"].includes(k)) choose(Number(k) - 1);
      else if (s.phase === "shout" && space) wake();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ------------------------------------------------------------------ the screen

  const boss = !!t?.boss || run.phase === "shout";
  const nextUp = useMemo(() => {
    if (!t || run.crews.length < 2) return null;
    const c = run.crews[(t.crew + 1) % run.crews.length];
    return { name: c.riders[c.next]?.name ?? c.name, colour: c.colour };
  }, [t, run.crews]);
  const lastCrew = run.last ? run.crews[run.last.crew] : null;
  const praise = !run.last || !t || !lastCrew ? "" : run.last.together ? "Everyone together!" : run.last.tryNo > 1 ? `Second try, well done, ${lastCrew.name}!` : t.q.type === "fix" ? `You fixed it, ${lastCrew.name}!` : t.way.by === "say" ? `Clear voice, ${lastCrew.name}!` : `Great teamwork, ${lastCrew.name}!`;
  const firsts = run.log.filter((l) => l.tryNo === 1 && !l.together);
  const soundLabel = sound === "all" ? "Sound: on" : sound === "effects" ? "Sound: effects" : "Sound: off";

  return (
    <div className="hb-root" ref={rootRef} role="application" aria-label="Hushbreakers, Crew Run">
      <canvas className="hb-canvas" ref={canvasRef} />
      <div className="hb-hud">
        {run.phase !== "ready" && (
          <>
            <div className="hb-crews" aria-label="Crews">
              {run.crews.map((c) => (
                <div key={c.id} className="hb-glass hb-chip" style={{ ...tint(c.colour), borderColor: c.colour }} data-on={crew?.id === c.id && run.phase !== "podium" ? "true" : "false"}>
                  <span className="hb-d">{c.name.toUpperCase()}</span><Gem colour={c.colour} /><span className="hb-d">{c.gems.toLocaleString("en")}</span>
                  {c.shield && <Shield />}
                </div>
              ))}
            </div>
            {run.phase !== "podium" && (
              <div className="hb-track">
                {boss && run.boss ? (
                  <>
                    <div className="hb-track-top"><span>The Hush</span><span>{run.boss.hp} of {run.boss.max}</span></div>
                    <div className="hb-boss-bar" role="progressbar" aria-valuemin={0} aria-valuemax={run.boss.max} aria-valuenow={run.boss.hp}><b style={{ width: `${(run.boss.hp / run.boss.max) * 100}%` }} /></div>
                  </>
                ) : (
                  <>
                    <div className="hb-track-top"><span>Neon Harbour</span><span>Gate {run.gate} of {run.gates}</span></div>
                    <div className="hb-track-bar">
                      <div className="hb-track-fill" style={{ width: `${(Math.max(0, run.gate - (run.phase === "echo" || run.phase === "crate" || run.phase === "prize" ? 0 : 1)) / run.gates) * 100}%` }} />
                      {Array.from({ length: run.gates }, (_, i) => <i key={i} style={{ left: `${((i + 1) / run.gates) * 100}%` }} data-done={i + 1 < run.gate ? "true" : "false"} />)}
                    </div>
                  </>
                )}
              </div>
            )}
            <div className="hb-tools">
              <button type="button" className="hb-tool" onClick={() => setPaused(true)}>Pause (Esc)</button>
              <button type="button" className="hb-tool" onClick={() => { const m = audioRef.current?.cycle(); if (m) setSound(m); }}>{soundLabel} (M)</button>
              <button type="button" className="hb-tool" onClick={() => void toggleFull(rootRef.current)}>Full screen (F)</button>
            </div>
          </>
        )}

        {run.phase === "ready" && (
          <div className="hb-center">
            <div className="hb-d hb-title">HUSHBREAKERS</div>
            <div className="hb-sub">Crew Run · {p.title}</div>
            <div className="hb-roster">
              {run.crews.map((c) => (
                <div key={c.id} className="hb-glass" style={tint(c.colour)}>
                  <h3 className="hb-d">{c.name.toUpperCase()}</h3>
                  <p>{c.riders.filter((r) => !r.id.startsWith("crew-")).map((r) => r.name).join(" · ") || "Everyone"}</p>
                </div>
              ))}
            </div>
            <button type="button" className="hb-d hb-cta" onClick={go} autoFocus>START</button>
            <div className="hb-keys" style={{ marginTop: "calc(var(--u) * 22)" }}>
              {run.gates} gates · {plan.name} · {micOn && plan.mic ? "microphone on" : "no microphone: the teacher confirms spoken answers"} · Teacher: <kbd>Space</kbd> right · <kbd>X</kbd> not yet · <kbd>S</kbd> skip · <kbd>M</kbd> sound
            </div>
            <button type="button" className="hb-ghost" style={{ marginTop: "calc(var(--u) * 18)" }} onClick={p.onClose}>Back</button>
          </div>
        )}

        {run.phase === "ride" && t && crew && rider && (
          <div className="hb-ready" style={tint(crew.colour)}>
            <small>{t.boss ? "Hit the Hush" : `Gate ${t.gate}`} · {crew.name}</small>
            <div className="hb-name">{rider.name}</div>
            <small style={{ color: "#fff" }}>get ready!</small>
          </div>
        )}

        {(run.phase === "gate" || run.phase === "echo") && t && crew && rider && (
          <div className={`hb-glass hb-panel${shake ? " hb-shake" : ""}`} style={tint(crew.colour)}>
            <div className="hb-who">
              <div className="hb-face hb-d">{rider.name.trim().charAt(0).toUpperCase()}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="hb-name hb-who-name">{rider.name}</div>
                <div className="hb-who-crew">{crew.name} · {t.together ? "everyone" : "your turn"}</div>
              </div>
              {run.phase === "gate" && (thinkLeft > 0 ? <Clock left={thinkLeft} of={plan.think} label="Think" colour="#5eeaff" /> : timeLeft != null && t.seconds ? <Clock left={timeLeft} of={t.seconds} /> : null)}
            </div>
            <div className="hb-rule" />
            {t.q.picture && <img className="hb-pic" src={t.q.picture} alt="" />}

            {run.phase === "gate" ? (
              <>
                <div>
                  <div className="hb-lab">{t.boss ? "Hit the Hush" : `Gate ${t.gate}`} · {t.together ? "say it together" : t.q.type === "fix" ? "fix it" : t.q.type === "read" ? "read it aloud" : t.q.type === "act" ? "act it out" : t.q.type === "talk" ? "talk" : t.way.by === "tap" ? "tap the answer" : t.way.by === "type" ? "type the answer" : t.way.by === "build" ? "build the answer" : "say it to break it"}</div>
                  <div className="hb-d hb-q" data-long={t.q.q.length > 70 ? "true" : "false"}>{t.together ? t.q.answer : t.q.q}</div>
                  {t.frame && !t.together && <div className="hb-frame">{t.frame}</div>}
                </div>
                <div className="hb-note" role="status">{note}</div>

                {!t.together && t.way.by === "tap" && t.way.options && (
                  <div className="hb-opts" role="group" aria-label="Options">
                    {t.way.options.map((o, i) => (
                      <button key={o} type="button" className="hb-opt" disabled={!open || t.struck.includes(o)} data-struck={t.struck.includes(o) ? "true" : "false"} onClick={() => tap(o)}>
                        <b className="hb-d">{LETTERS[i]}</b><span>{o}</span>
                      </button>
                    ))}
                  </div>
                )}
                {!t.together && t.way.by === "type" && (
                  <form onSubmit={(e) => { e.preventDefault(); sendTyped(); }}>
                    <input className="hb-type" value={typed} onChange={(e) => { setTyped(e.target.value); worldRef.current?.pulse(); }} disabled={!open} placeholder={open ? "Type the answer" : "Think first"} autoFocus autoComplete="off" autoCapitalize="off" spellCheck={false} aria-label="Type the answer" />
                    <button type="submit" className="hb-d hb-go" disabled={!open || !typed.trim()}>CHECK</button>
                  </form>
                )}
                {!t.together && t.way.by === "build" && (
                  <div>
                    <div className="hb-slots" aria-label="Your sentence" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const i = Number(e.dataTransfer.getData("text/plain")); if (Number.isInteger(i)) place(i, -1); }}>
                      {placed.map((i) => (
                        <button key={i} type="button" className="hb-tile" data-placed="true" draggable={open} onDragStart={(e) => e.dataTransfer.setData("text/plain", String(i))} onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => { e.preventDefault(); e.stopPropagation(); const from = Number(e.dataTransfer.getData("text/plain")); if (Number.isInteger(from) && from !== i) place(from, i); }} onClick={() => place(i)}>{tiles[i]}</button>
                      ))}
                    </div>
                    <div className="hb-tiles" aria-label="Words">
                      {tiles.map((w, i) => placed.includes(i) ? null : (
                        <button key={i} type="button" className="hb-tile" disabled={!open} draggable={open} onDragStart={(e) => e.dataTransfer.setData("text/plain", String(i))} onClick={() => place(i)}>{w}</button>
                      ))}
                    </div>
                    <button type="button" className="hb-d hb-go" disabled={!open || placed.length !== tiles.length} onClick={sendBuilt}>CHECK</button>
                  </div>
                )}

                <div className="hb-grow">
                  {(t.together || t.way.by === "say") && (
                    <>
                      <div className="hb-lab">{micOn && !t.way.teacherOnly ? (listening ? "We hear you" : open ? "The teacher decides" : "Get ready") : "The teacher listens"}</div>
                      <div className="hb-mic" style={{ margin: "calc(var(--u) * 10) 0 calc(var(--u) * 6)" }}>
                        <MicDot off={!micOn || !!t.way.teacherOnly || !listening} />
                        <Wave ref={waveRef} />
                      </div>
                      <div className="hb-heard" aria-live="polite">{heard ? `“${heard}”` : ""}</div>
                    </>
                  )}
                  <div className="hb-keys">Teacher: <kbd>Space</kbd> right · <kbd>X</kbd> not yet · <kbd>S</kbd> skip</div>
                  <div style={{ display: "flex", gap: "calc(var(--u) * 10)", marginTop: "calc(var(--u) * 10)" }}>
                    <button type="button" className="hb-tool" style={{ flex: 1 }} onClick={() => submit({ ok: true, teacher: true })}>Right</button>
                    <button type="button" className="hb-tool" style={{ flex: 1 }} onClick={() => submit({ ok: false, teacher: true })}>Not yet</button>
                    <button type="button" className="hb-tool" style={{ flex: 1 }} onClick={pass}>Skip</button>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <div className="hb-d hb-echo-head" style={{ color: run.last?.ok ? "#b9ffb0" : "#d9b8ff" }}>{run.last?.ok ? (t.boss ? "A HIT!" : run.last.together ? "TOGETHER!" : "GATE BROKEN!") : t.boss ? "THE HUSH HOLDS" : "THE GATE HELD"}</div>
                  {!run.last?.ok && !t.boss && <div className="hb-note">This one comes back later.</div>}
                </div>
                {shownAnswer(t.q) && (
                  <div>
                    <div className="hb-lab">The answer</div>
                    <div className="hb-d hb-echo-ans">{shownAnswer(t.q)}</div>
                  </div>
                )}
                {t.q.explain && (
                  <div>
                    <div className="hb-lab">Why</div>
                    <div className="hb-echo-why">{t.q.explain}</div>
                  </div>
                )}
                <div className="hb-grow">
                  <button type="button" className="hb-d hb-go" onClick={goOn} autoFocus>NEXT</button>
                  <div className="hb-keys" style={{ marginTop: "calc(var(--u) * 10)" }}>Teacher: <kbd>Space</kbd> next</div>
                </div>
              </>
            )}
          </div>
        )}

        {run.phase === "echo" && run.last && lastCrew && (
          <div className="hb-banner" style={tint(lastCrew.colour)} key={run.log.length}>
            {run.last.ok ? (
              <>
                <div className="hb-d">+{run.last.gems}</div>
                <small className="hb-d">{praise}{run.last.fullCrew ? " Every rider has had a turn: +100" : ""}</small>
              </>
            ) : <small className="hb-d" style={{ color: "#d9b8ff" }}>Nearly. Listen to the answer.</small>}
          </div>
        )}

        {(run.phase === "crate" || run.phase === "prize") && lastCrew && (
          <>
            <div className="hb-crate-top" style={tint(lastCrew.colour)} key={run.phase}>
              {run.phase === "crate" ? (
                <>
                  <div className="hb-d">{lastCrew.name.toUpperCase()}, PICK A CRATE!</div>
                  <small>{micOn && plan.mic ? "Say one, two or three" : "Tap one, or press 1, 2 or 3"}</small>
                </>
              ) : <div className="hb-d hb-prize" role="status">{run.prize?.text}</div>}
            </div>
            {run.phase === "crate" && (
              <div className="hb-crates">
                {[0, 1, 2].map((i) => (
                  <button key={i} type="button" className="hb-crate" style={tint(["#39e6ff", "#ffd166", "#ff4fd8"][i])} onClick={() => choose(i)} aria-label={`Crate ${i + 1}`}>
                    <b className="hb-d">{i + 1}</b>
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {run.phase === "shout" && (
          <div className="hb-center">
            <div className="hb-sub">Everyone together, as loud as you can</div>
            <div className="hb-d hb-title" style={{ fontSize: "calc(var(--u) * 120)" }}>{SHOUT.toUpperCase()}</div>
            {micOn ? <div className="hb-meter" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(meter * 100)}><b style={{ width: `${meter * 100}%` }} /></div> : null}
            <button type="button" className="hb-d hb-cta" onClick={wake}>{micOn ? "WE SAID IT!" : "WE SAID IT!"}</button>
            <div className="hb-keys" style={{ marginTop: "calc(var(--u) * 14)" }}>Teacher: <kbd>Space</kbd> when the class has shouted</div>
          </div>
        )}

        {run.phase === "podium" && podiumShown && (
          <div className="hb-center" style={{ justifyContent: "flex-start", paddingTop: "calc(var(--u) * 120)" }}>
            <div className="hb-d hb-title" style={{ fontSize: "calc(var(--u) * 96)" }}>ECHO CITY IS AWAKE!</div>
            <div className="hb-sub">{firsts.filter((l) => l.ok).length} of {firsts.length} right first time · well played, everyone</div>
            <div className="hb-podium">
              {standings(run).map((s) => (
                <div key={s.crew.id} className="hb-glass" style={tint(s.crew.colour)}>
                  <small>{["1st", "2nd", "3rd", "4th"][s.place - 1]}</small>
                  <h3 className="hb-d">{s.crew.name.toUpperCase()}</h3>
                  <div className="hb-d hb-gems">{s.crew.gems.toLocaleString("en")}</div>
                </div>
              ))}
            </div>
            <div className="hb-keys" style={{ marginTop: "calc(var(--u) * 20)" }} role="status">
              {saved === "saving" ? "Saving the game..." : saved === "saved" ? "This game is saved for the class." : saved ? `Not saved: ${saved}` : ""}
            </div>
            <button type="button" className="hb-d hb-cta" onClick={p.onClose}>DONE</button>
          </div>
        )}

        {run.phase !== "ready" && run.phase !== "podium" && run.phase !== "shout" && (
          <div className="hb-foot">
            {crew && crew.streak >= 2 && <div className="hb-glass hb-streak"><div className="hb-d">x{crew.streak}</div><small>STREAK</small></div>}
            {nextUp && <div className="hb-glass hb-chip hb-next"><span style={{ opacity: 0.7 }}>NEXT RIDER</span><span className="hb-name" style={{ color: nextUp.colour }}>{nextUp.name}</span></div>}
          </div>
        )}

        {paused && (
          <div className="hb-paused" role="dialog" aria-label="Paused">
            <div className="hb-d hb-title" style={{ fontSize: "calc(var(--u) * 90)" }}>PAUSED</div>
            <button type="button" className="hb-d hb-cta" onClick={() => setPaused(false)} autoFocus>GO ON</button>
            <button type="button" className="hb-ghost" onClick={p.onClose}>Leave the game</button>
          </div>
        )}
      </div>
    </div>
  );
}

async function toggleFull(el: HTMLElement | null) {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await el?.requestFullscreen?.();
  } catch { /* the browser said no: the game still fills the window */ }
}

export { tilesOf };

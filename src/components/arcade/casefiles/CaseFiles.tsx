/**
 * Case Files: the investigation game's screen (owner, 11 Dec 2026: "an interactive classroom investigation game,
 * rather than simply putting a murder mystery story on a website ... students become detective teams. They receive
 * a case, investigate suspects, discover evidence, interrogate witnesses, reconstruct events and eventually submit
 * an accusation").
 *
 * The rules are src/lib/arcade/casefiles/engine.ts and the case is data (cases/*.ts); this file is Hotel Midnight
 * around them, in the look of The Midnight Guest (its portraits, sounds, voices and CSS are reused). The left of
 * the screen is the CASE BOARD: the suspects, and under them every piece of evidence, face up once found and
 * sealed before. The right is one card at a time: the case, a question (the arcade's own QuestionGate, so
 * questions are asked exactly as in every other game), what a lead is spent on, the thing to read, the report.
 * Long lists to choose from (statements, the report's lines) open as a sheet over the board, so the whole class
 * can read them.
 *
 * Things this screen must always do:
 *   - no piece of evidence ends without what a careful reader takes from it, shown (and said, in the classes
 *     still learning to read);
 *   - a lie that is caught is followed at once by what it proves and what the suspect says now;
 *   - nothing ranks a child: crews score, the class writes ONE report, and the report is marked on its reasoning;
 *   - the fright is by age (a giggle in the dark for the youngest, thunder and a blackout above), never anybody
 *     hurt; the story where a guest is found dead is offered only by the same rule as The Midnight Guest
 *     (storyFor: the class's OWN level in the two top bands), and can be switched off on the first card.
 *
 * ONE CHILD AT HOME (plan.solo, a Home Mission the teacher set): one detective, no crews, no teacher's keys;
 * every choice is a button, the accusation is built from its words, and an upright phone gets the board on top
 * with the card under it.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { motion } from "framer-motion";
import { reward, stagger, useMotionLevel } from "@/components/fx/motion";
import { caseFor } from "@/lib/arcade/casefiles/cases";
import {
  ask as askMove, available, awards, begin, challenge, contradictionOf, detectiveOf, evidenceAsk, evidenceOf, linesOf, minutesLeft, open as openMove, pass, proceed,
  publicOf, resolve, said, sayQuestion, shown as shownOrder, standings, start, statementOf, summary, suspectOf, timelineAsk, write, type FileState,
} from "@/lib/arcade/casefiles/engine";
import type { CaseFile, CaseSuspect, Cover, Evidence, ReportLine, Statement } from "@/lib/arcade/casefiles/types";
import { storyFor } from "@/lib/arcade/mystery/case";
import type { Suspect } from "@/lib/arcade/mystery/cast";
import { bandFor, type Band } from "@/lib/arcade/levels";
import { classLevel } from "@/lib/speakGames/level";
import { SKILL_LABEL, type Skill } from "@/lib/arcade/types";
import { parseCustomConfig } from "@/lib/arcade/customTemplate";
import { checkCase } from "@/lib/arcade/casefiles/check";
import {
  BLOOM_GOALS,
  blueprintFromCaseEntries,
  compileBlueprintToCaseFile,
  type MysteryBlueprint,
} from "@/lib/arcade/mysteryStudio";
import type { ModeProps, ModeSummary } from "../modes/mode";
import { QuestionGate } from "../QuestionGate";
import { CrewAvatarStack, GameAvatar, lookupPlayerAvatar } from "../GameAvatar";
import { Gem, tint } from "../HudBits";
import { Portrait, PortraitDefs, type Mood } from "../mystery/Portrait";
import { MysteryAudio, type SoundMode } from "../mystery/sound";
import { hush, speak, wait } from "../mystery/voices";
import { ClueVideoPlayer } from "../mystery/ClueVideoPlayer";
import { StepIcon } from "../mystery/ClueVisuals";
import { EvidenceCard, EvidenceDoc, docText } from "./Paper";
import "../hush.css";
import "../mystery/midnight.css";
import "./casefiles.css";

// ------------------------------------------------------------------ the stage

/** The board's box in stage units, and how big a portrait hangs on it. `tall`: an upright phone or tablet. */
interface Stage { tall: boolean; px: number; x: number; y: number; w: number; pw: number }
const WIDE: Stage = { tall: false, px: 0, x: 40, y: 150, w: 1250, pw: 150 };
function stageNow(): Stage {
  if (typeof window === "undefined") return WIDE;
  const W = window.innerWidth, H = window.innerHeight;
  if (!(W > 0 && H > 0) || W > H) return WIDE;
  // one unit: 625 of them across a phone, and never fewer than 1352 down (the same figures as The Midnight Guest)
  const px = Math.min(W * 0.0016, H * 0.00074);
  return { tall: true, px, x: 14, y: 122, w: W / px - 28, pw: 74 };
}
const RATIO = 130 / 100;
const u = (n: number) => `calc(var(--u) * ${Math.round(n * 100) / 100})`;

type Light = "on" | "dim" | "out" | "flicker";
type Peek = { kind: "evidence"; id: string } | { kind: "suspect"; id: string } | { kind: "notebook" } | null;
/** A challenge being put together: the statement, and the evidence that proves it false. */
interface Pin { statement: string | null; evidence: string | null }

const LINE_NAME: Record<ReportLine, string> = { culprit: "Who did it", motive: "Why", evidence: "The evidence", alibi: "The alibi", timeline: "The order of the night", say: "The accusation" };

const InspectorShield = () => (
  <svg viewBox="0 0 40 40" aria-hidden="true">
    <path d="M20 3 33 8v11c0 9.400-5.600 15.600-13 18.500C12.600 34.600 7 28.400 7 19V8l13-5Z" fill="#d9ad52" stroke="#2d2112" strokeWidth="2.400" strokeLinejoin="round" />
    <path d="M20 6.500 29.800 10.200V19c0 7.100-4.200 12.100-9.800 14.600-5.600-2.500-9.800-7.500-9.800-14.600v-8.800L20 6.500Z" fill="#f7e3a8" stroke="#6e4e1c" strokeWidth="1.200" />
    <circle cx="18.500" cy="18.500" r="5.200" fill="none" stroke="#2d2112" strokeWidth="2.300" />
    <path d="M22.400 22.400 27 27" stroke="#2d2112" strokeWidth="2.600" strokeLinecap="round" />
  </svg>
);

const BrassPaperclip = () => (
  <svg className="cf-paperclip" viewBox="0 0 32 68" aria-hidden="true">
    <path d="M10 16v34a8 8 0 0 0 16 0V13a10 10 0 0 0-20 0v35" fill="none" stroke="#3a2810" strokeWidth="4.400" strokeLinecap="round" opacity="0.28" transform="translate(1.5 2)" />
    <path d="M10 16v34a8 8 0 0 0 16 0V13a10 10 0 0 0-20 0v35" fill="none" stroke="#c9973c" strokeWidth="3.400" strokeLinecap="round" />
    <path d="M10 16v34a8 8 0 0 0 16 0V13" fill="none" stroke="#fbe4a6" strokeWidth="1.100" strokeLinecap="round" />
  </svg>
);

function ManilaFolderTabs({ phase, hasPin }: { phase: FileState["phase"]; hasPin: boolean }) {
  const active = hasPin || phase === "caught" ? 2 : phase === "brief" || phase === "scene" || phase === "lineup" ? 0 : phase === "report" || phase === "say" || phase === "reveal" || phase === "handover" ? 3 : 1;
  const tabs = ["01 · Dossier", "02 · Leads", "03 · Pin Lie", "04 · Verdict"];
  return (
    <div className="cf-folder-tabs" aria-hidden="true">
      {tabs.map((label, idx) => (
        <span key={label} className="cf-folder-tab" data-on={active === idx ? "true" : "false"}>{label}</span>
      ))}
    </div>
  );
}
const Star = ({ on, i }: { on: boolean; i: number }) => (
  <svg viewBox="0 0 40 40" style={{ animationDelay: `${0.3 + i * 0.25}s` }} aria-hidden="true">
    <path d="M20 3l5.300 10.700 11.800 1.700-8.500 8.300 2 11.700L20 29.900 9.400 35.400l2-11.700-8.500-8.300 11.800-1.700Z" fill={on ? "#e2a434" : "rgba(92,68,34,.16)"} stroke={on ? "#6b4310" : "rgba(92,68,34,.42)"} strokeWidth="1.800" />
  </svg>
);
function ClockFace({ left, strike }: { left: number; strike: boolean }) {
  return (
    <div className="mg-clock" data-strike={strike ? "true" : "false"} data-late={left <= 3 ? "true" : "false"} role="img" aria-label={`${left} minutes to midnight`}>
      <svg viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="47" fill="#3a2710" /><circle cx="50" cy="50" r="42" fill="#d8a94a" /><circle className="mg-face" cx="50" cy="50" r="37" fill="#1b1430" />
        {Array.from({ length: 12 }, (_, i) => <rect key={i} x="49" y="16" width="2" height={i % 3 === 0 ? 8 : 4} fill="#f3e6c4" transform={`rotate(${i * 30} 50 50)`} />)}
        <path d="M50 14 46 22h8Z" fill="#ff5a4d" />
        <g className="mg-hand" style={{ transform: `rotate(${-left * 30}deg)` }}><rect x="48" y="20" width="4" height="32" rx="2" fill="#ffcf7a" /></g>
        <circle cx="50" cy="50" r="4" fill="#ffcf7a" />
      </svg>
      <small>{left <= 0 ? "midnight" : `${left} min to 12`}</small>
    </div>
  );
}

export function CaseFiles(p: ModeProps) {
  const still = useMotionLevel() !== "full";
  const seedRef = useRef(p.seed ?? Math.floor(Math.random() * 1e9) + 1);
  const band = p.plan.band;
  const customCfg = useMemo(() => parseCustomConfig(p.custom), [p.custom]);
  const customBlueprint = useMemo<MysteryBlueprint | null>(
    () => customCfg?.mysteryBlueprint ?? blueprintFromCaseEntries(customCfg?.setup, customCfg?.caseEntries),
    [customCfg],
  );
  const resolveFile = useCallback(
    (cover: Cover): CaseFile => {
      if (customBlueprint) {
        const compiled = compileBlueprintToCaseFile(customBlueprint, band, cover);
        if (checkCase(compiled).length === 0) return compiled;
      }
      return caseFor(band, cover);
    },
    [customBlueprint, band],
  );
  const fresh = useCallback((cover: Cover): FileState =>
    start({ players: p.players, crews: p.crews, questions: p.questions, plan: p.plan, file: resolveFile(cover), gates: p.gates, seed: seedRef.current }), [resolveFile]); // eslint-disable-line react-hooks/exhaustive-deps
  const [cs, setCs] = useState<FileState>(() => fresh("theft"));
  const csRef = useRef(cs);
  csRef.current = cs;
  const phaseAt = useRef(0);
  const set = useCallback((next: FileState) => { if (next !== csRef.current) { phaseAt.current = Date.now(); csRef.current = next; setCs(next); } }, []);

  /** one child at home: no crews, no teacher, the child presses everything */
  const solo = !!p.plan.solo;
  const customMaskedLabels = useMemo(() => {
    if (customBlueprint?.evidence?.length) {
      return customBlueprint.evidence.filter((e) => e.batch > 0).slice(0, 4).map((e) => `${e.title.toUpperCase()} · SEALED`);
    }
    const ev = customCfg?.caseEntries?.filter((item) => item.recordType === "evidence");
    return ev?.length ? ev.slice(0, 4).map((item) => `${item.title.toUpperCase()} · SEALED`) : undefined;
  }, [customCfg, customBlueprint]);
  const me = (p.players[0]?.name ?? "").trim();
  const named = solo && !!me && me.toLowerCase() !== "you";
  const [stage, setStage] = useState<Stage>(stageNow);
  useEffect(() => {
    const on = () => setStage((cur) => { const now = stageNow(); return now.tall === cur.tall && now.px === cur.px && now.w === cur.w ? cur : now; });
    window.addEventListener("resize", on);
    window.addEventListener("orientationchange", on);
    return () => { window.removeEventListener("resize", on); window.removeEventListener("orientationchange", on); };
  }, []);

  // The story where a guest is found dead (owner, 11 Dec 2026: "Real murder, oldest classes only") is offered only
  // to a class whose OWN level is in the two top bands, whatever level the teacher set for this game.
  // undefined: still finding out; anything unknown or slow counts as a young class.
  const [ownBand, setOwnBand] = useState<Band | null | undefined>(() => (band >= 2 ? undefined : null));
  useEffect(() => {
    if (ownBand !== undefined) return;
    let live = true;
    const done = (b: Band | null) => {
      if (!live) return;
      live = false;
      setOwnBand(b);
      if (storyFor(band, b) === "murder" && csRef.current.phase === "brief") set(fresh("murder"));
    };
    const forced = (window as unknown as { __mg?: { ownLevel?: number } }).__mg?.ownLevel;
    if (typeof forced === "number") { done(bandFor(forced)); return; }
    if (!p.classId) { done(null); return; }
    const timer = setTimeout(() => done(null), 2500);
    void (async () => {
      try {
        const { supabase } = await import("@/integrations/supabase/client");
        const { data } = await supabase.from("classes").select("curriculum, age_range").eq("id", p.classId!).maybeSingle();
        done(data ? bandFor(classLevel(data.curriculum, data.age_range)) : null);
      } catch { done(null); }
    })();
    return () => { live = false; clearTimeout(timer); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const finding = ownBand === undefined;
  const findingRef = useRef(finding);
  findingRef.current = finding;
  const mayMurder = storyFor(band, ownBand ?? null) === "murder";
  const chooseStory = useCallback((cover: Cover) => {
    if (csRef.current.phase !== "brief" || csRef.current.file.cover === cover) return;
    hush();
    set(fresh(cover));
  }, [set, fresh]);

  const f: CaseFile = cs.file;
  /** a line of the case as one child alone reads it: there is one detective, so nothing says "detectives" */
  const own = useCallback((text: string) => (solo ? text.replace(/\bDetectives\b/g, "Detective").replace(/\bdetectives\b/g, "detective") : text), [solo]);
  /** the words of the screen itself, plainer for the two youngest bands ("catch out" is hard English) */
  const W = band <= 1
    ? { ask: "Did somebody lie?", askMore: "Did anybody else lie?", askSaid: "Is that a lie?", yes: "somebody lied", pinLab: "A lie!", pinWords: "Who lied? Tap the words.", pinCard: "Which card shows it?", pinHelpWords: "Tap the words that are not true.", pinHelpCard: "Tap the card that shows it.", sure: "YES, IT IS A LIE", found: "We found a lie!", cards: (k: number) => (k === 1 ? "Which card shows it?" : `Which ${k} cards show it?`), cardsHelp: (k: number) => (k === 1 ? "Tap the card that shows who did it." : `Tap the ${k} cards that show who did it.`) }
    : { ask: "Does this catch somebody out?", askMore: "Does it catch anybody else out?", askSaid: "Does any evidence prove this false?", yes: "somebody lied", pinLab: "Catch somebody out", pinWords: "Which words are not true?", pinCard: "Which evidence proves it?", pinHelpWords: "Choose the words that the evidence proves false.", pinHelpCard: "Choose the card that proves those words false.", sure: "YES, CATCH THEM OUT", found: "We can catch somebody out!", cards: (k: number) => (k === 1 ? "Which card proves it?" : `Which ${k} cards prove it?`), cardsHelp: (k: number) => (k === 1 ? "Choose the card that shows who did it." : `Choose the ${k} cards that show who did it.`) };
  /** how hard the hotel frightens: a giggle for the youngest, the whole storm only in the oldest classes' story */
  const fright: 1 | 2 | 3 = band === 0 ? 1 : f.cover === "murder" ? 3 : 2;
  const audioRef = useRef<MysteryAudio | null>(null);
  const seq = useRef<AbortController | null>(null);
  const startedAt = useRef(0);
  const calm = useMemo(() => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches, []);

  const [light, setLight] = useState<Light>("on");
  const [flash, setFlash] = useState<{ n: number; kind: "true" | "long" | "soft" }>({ n: 0, kind: "true" });
  const [eyes, setEyes] = useState(false);
  const [msg, setMsg] = useState<{ text: string; level: 1 | 2 | 3 } | null>(null);
  const [says, setSays] = useState<{ by: string; text: string } | null>(null);
  const [line, setLine] = useState("");
  const [moods, setMoods] = useState<Record<string, Mood>>({});
  const [striking, setStriking] = useState(false);
  const [spot, setSpot] = useState<string | null>(null);
  const [stamp, setStamp] = useState<{ id: string; word: string } | null>(null);
  const [gone, setGone] = useState(false);
  const [ready, setReady] = useState(false);
  const [briefAt, setBriefAt] = useState(0);
  const [sceneAt, setSceneAt] = useState(0);
  const [lineAt, setLineAt] = useState(-1);
  const [handAt, setHandAt] = useState(0);
  const [revealAt, setRevealAt] = useState<0 | 1 | 2 | 3>(0);
  const [nightAt, setNightAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const [sound, setSound] = useState<SoundMode>("all");
  const [saved, setSaved] = useState<"" | "saving" | "saved" | string>("");
  const [plus, setPlus] = useState<Record<number, { n: number; k: number }>>({});
  const [peek, setPeek] = useState<Peek>(null);
  const [pin, setPin] = useState<Pin | null>(null);
  const [one, setOne] = useState<string | null>(null);
  const [many, setMany] = useState<string[]>([]);
  const [newest, setNewest] = useState<string[]>([]);

  /** what the screen itself holds, for the tests */
  const uiRef = useRef<Record<string, unknown>>({});
  uiRef.current = { pin, peek, ready, sceneAt, handAt, revealAt, one, many };

  const t = cs.current;
  const crew = t ? cs.crews[t.crew] : null;
  const rider = t ? detectiveOf(cs, t.rider) : null;
  const soloPlayer = p.players[0];
  const soloAvatar = soloPlayer ? lookupPlayerAvatar(p.players, soloPlayer) : null;
  const riderAvatar = rider ? lookupPlayerAvatar(p.players, solo && soloPlayer ? soloPlayer : rider) : soloAvatar;
  const activeDetectiveName = solo ? (named ? me : "Detective") : (rider && !rider.id.startsWith("crew-") ? rider.name : (crew?.name ?? "Detective"));
  const left = minutesLeft(cs);

  /** the suspects as the hotel's portraits draw them */
  const faces = useMemo(() => {
    const out: Record<string, Suspect> = {};
    f.suspects.forEach((s: CaseSuspect, i) => { out[s.id] = { id: 900 + i, name: s.name, job: s.face.job, bits: s.face.bits, look: s.face.look, voice: s.face.voice }; });
    return out;
  }, [f.id, f.suspects.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = f.suspects.length;
  const pw = stage.tall ? stage.pw : n <= 3 ? 180 : stage.pw;
  const ph = pw * RATIO;
  const centre = (id: string) => { const i = Math.max(0, f.suspects.findIndex((s) => s.id === id)); return stage.x + ((i + 0.5) / n) * stage.w; };
  /** statements a caught contradiction has proved false */
  const lies = useMemo(() => new Set(cs.caught.map((id) => f.contradictions.find((c) => c.id === id)?.statement ?? "")), [cs.caught, f]);

  // ------------------------------------------------------------------ sound, and leaving

  useEffect(() => {
    const audio = new MysteryAudio();
    audioRef.current = audio;
    (window as unknown as { __cfGame?: unknown }).__cfGame = { state: () => csRef.current, ui: () => uiRef.current };
    return () => {
      seq.current?.abort();
      hush();
      audio.dispose();
      audioRef.current = null;
      delete (window as unknown as { __cfGame?: unknown }).__cfGame;
    };
  }, []);
  useEffect(() => { audioRef.current?.setTension(Math.min(1, cs.done / Math.max(1, cs.turns))); }, [cs.done, cs.turns]);

  const gemsBefore = useRef<number[]>(cs.crews.map((c) => c.gems));
  useEffect(() => {
    const now = cs.crews.map((c) => c.gems);
    const ups: Record<number, { n: number; k: number }> = {};
    now.forEach((g, i) => { if (g > (gemsBefore.current[i] ?? 0)) ups[i] = { n: g - gemsBefore.current[i], k: Date.now() + i }; });
    gemsBefore.current = now;
    if (Object.keys(ups).length) setPlus((cur) => ({ ...cur, ...ups }));
  }, [cs.crews]);

  // a card that has just come to the board glows for a moment
  const foundBefore = useRef<string[]>([]);
  useEffect(() => {
    const added = cs.found.filter((id) => !foundBefore.current.includes(id));
    foundBefore.current = cs.found;
    if (!added.length) return;
    setNewest(added);
    const id = setTimeout(() => setNewest([]), 2600);
    return () => clearTimeout(id);
  }, [cs.found]);

  const bolt = useCallback((kind: "true" | "long" | "soft", size = 1) => {
    if (!calm) setFlash((x) => ({ n: x.n + 1, kind }));
    if (fright === 1 && kind !== "soft") audioRef.current?.rumble(); else audioRef.current?.thunder(kind === "soft" ? 0.35 : size);
  }, [calm, fright]);

  const seqBusy = useRef(false);
  /** Run one scene; a new scene (or leaving) ends the one before. */
  const scene = useCallback((run: (signal: AbortSignal) => Promise<void>) => {
    seq.current?.abort();
    const ac = new AbortController();
    seq.current = ac;
    seqBusy.current = true;
    void run(ac.signal).finally(() => { if (seq.current === ac) seqBusy.current = false; });
    return ac;
  }, []);

  // far lightning now and then, while nobody is answering
  useEffect(() => {
    if (paused || fright === 1) return;
    const id = setInterval(() => {
      const ph = csRef.current.phase;
      if ((ph === "pick" || ph === "read" || ph === "brief") && Math.random() < 0.5 && !seqBusy.current) bolt("soft");
    }, 19000);
    return () => clearInterval(id);
  }, [paused, fright, bolt]);

  const inspector = useCallback(async (text: string, signal?: AbortSignal, aloud = true) => {
    setLine(text);
    if (aloud) { audioRef.current?.duck(true); await speak(text, { signal, rate: 0.95 }); audioRef.current?.duck(false); }
  }, []);
  const readOut = useCallback(async (text: string, signal?: AbortSignal) => {
    audioRef.current?.duck(true); await speak(text, { signal, rate: 0.85 }); audioRef.current?.duck(false);
  }, []);
  const guestSays = useCallback(async (by: string, text: string, signal?: AbortSignal, mood: Mood = "talk") => {
    const s = suspectOf(csRef.current.file, by);
    setSays({ by, text });
    setMoods((m) => ({ ...m, [by]: mood }));
    audioRef.current?.duck(true);
    await speak(text, { signal, pitch: s?.face.voice.pitch, rate: s?.face.voice.rate });
    audioRef.current?.duck(false);
    setMoods((m) => { const { [by]: _, ...rest } = m; return rest; });
  }, []);

  // ------------------------------------------------------------------ what each phase starts

  // the case is told
  useEffect(() => {
    if (cs.phase !== "brief" || paused || finding) return;
    const ac = scene(async (signal) => {
      setReady(false); setBriefAt(0);
      setLine(n === 3 ? "Three guests. One of them did it." : `${n} suspects. One of them did it.`);
      await wait(600, signal);
      for (let i = 0; i < f.brief.length && !signal.aborted; i++) {
        setBriefAt(i + 1);
        if (i === 1) bolt("true", 0.8);
        await readOut(f.brief[i], signal);
        await wait(250, signal);
      }
      setBriefAt(9);
      setReady(true);
    });
    return () => ac.abort();
  }, [cs.phase, paused, finding, f.cover]); // eslint-disable-line react-hooks/exhaustive-deps

  // what lay at the scene, one piece at a time
  useEffect(() => {
    if (cs.phase !== "scene" || paused) return;
    const e = evidenceOf(f, cs.found[sceneAt] ?? "");
    if (!e) return;
    const ac = scene(async (signal) => {
      setReady(false);
      audioRef.current?.paper();
      await inspector(sceneAt === 0 ? "This is what we found at the scene. Look carefully." : "And this.", signal, sceneAt === 0);
      if (cs.plan.readAloud && !signal.aborted) await readOut(docText(e), signal);
      setReady(true);
      if (cs.plan.readAloud && !signal.aborted) await readOut(e.gist, signal);
    });
    return () => ac.abort();
  }, [cs.phase, sceneAt, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // the suspects, and what each of them says
  useEffect(() => {
    if (cs.phase !== "lineup" || paused) return;
    const ac = scene(async (signal) => {
      setReady(false); setLineAt(-1);
      audioRef.current?.sting(fright);
      await inspector(solo ? "These are the suspects. Listen. One of them is not telling the truth." : "Detectives, these are the suspects. Listen. One of them is not telling the truth.", signal);
      for (let i = 0; i < f.suspects.length && !signal.aborted; i++) {
        const st = publicOf(f, f.suspects[i].id);
        setLineAt(i);
        if (st) await guestSays(st.by, st.text, signal);
        await wait(250, signal);
      }
      setSays(null);
      setLineAt(99);
      await inspector(solo ? "Answer a question to earn a lead. Then open evidence, or question a guest." : "Answer a question to earn a lead. Spend it on evidence, or on a question to a guest.", signal);
      setReady(true);
    });
    return () => ac.abort();
  }, [cs.phase, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // a question for a lead
  useEffect(() => {
    if (cs.phase !== "lock" || !t || paused) return;
    setSays(null); setPin(null);
    setLine(solo ? "Answer to earn a lead." : `${crew?.name}, answer to earn a lead.`);
  }, [cs.phase, cs.asked, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // a lead to spend
  useEffect(() => {
    if (cs.phase !== "pick" || paused) return;
    setSays(null);
    setLine(solo ? "A lead! Open a sealed card, or tap a guest to question them." : `A lead for ${crew?.name}! Open a sealed card, or tap a guest to question them.`);
  }, [cs.phase, cs.asked, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // everybody reads what the lead bought
  useEffect(() => {
    if (cs.phase !== "read" || !cs.reading || paused) return;
    const r = cs.reading;
    // back from a lie that was caught: the card is still there, nothing is read again
    if (cs.lastCatch) { setSays(null); setReady(true); setLine(W.askMore); return; }
    const ac = scene(async (signal) => {
      setReady(false); setSays(null); setPin(null); setPeek(null);
      if (r.kind === "evidence") {
        const e = evidenceOf(f, r.id);
        if (!e) return;
        audioRef.current?.paper();
        await wait(500, signal);
        await inspector("New evidence. Read it carefully.", signal);
        if (cs.plan.readAloud && !signal.aborted) await readOut(docText(e), signal);
        setReady(true);
        setLine(W.ask);
        if (cs.plan.readAloud && !signal.aborted) await readOut(e.gist, signal);
      } else {
        const st = statementOf(f, r.id);
        if (!st) return;
        setLine(`“${st.ask}”`);
        await wait(400, signal);
        await guestSays(st.by, st.text, signal);
        setReady(true);
        setLine(band <= 1 ? "Is that true?" : "Is that true? Does any evidence say something else?");
      }
    });
    return () => ac.abort();
  }, [cs.phase, cs.reading?.id, cs.lastCatch, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // a lie is caught
  useEffect(() => {
    if (cs.phase !== "caught" || !cs.lastCatch || paused) return;
    const c = f.contradictions.find((x) => x.id === cs.lastCatch);
    const st = c ? statementOf(f, c.statement) : null;
    if (!c || !st) return;
    const audio = audioRef.current;
    const ac = scene(async (signal) => {
      setReady(false); setSays(null); setPin(null); setPeek(null);
      audio?.stamp(); audio?.good();
      setStamp({ id: st.by, word: band === 0 ? "NOT TRUE!" : "A LIE!" });
      setMoods({ [st.by]: "shock" });
      await inspector(solo ? "You caught a lie!" : `${crew?.name ?? "Detectives"} caught a lie!`, signal, false);
      await wait(900, signal);
      if (cs.plan.readAloud && !signal.aborted) await readOut(c.why, signal);
      if (!signal.aborted) await guestSays(st.by, c.reply, signal, "sad");
      setMoods({});
      setReady(true);
    });
    return () => { ac.abort(); setStamp(null); setMoods({}); };
  }, [cs.phase, cs.lastCatch, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // the fright: a challenge that proves nothing
  useEffect(() => {
    if (cs.phase !== "scare" || !cs.scare || paused) return;
    const audio = audioRef.current;
    const text = band === 0 ? "Oops! That is not it. Look again!" : fright === 3 ? "THAT PROVES NOTHING." : "That proves nothing!";
    const ac = scene(async (signal) => {
      setReady(false); setSays(null); setPin(null); setPeek(null);
      if (fright === 1) {
        audio?.rumble(); audio?.sting(1);
        setLight("dim"); setEyes(true);
        await wait(500, signal);
        audio?.giggle();
        setMsg({ text, level: 1 });
        audio?.duck(true); await speak(text, { signal, pitch: 1.5, rate: 1 }); audio?.duck(false);
        await wait(1100, signal);
      } else {
        audio?.sting(fright);
        setLight("flicker");
        await wait(350, signal);
        bolt("true", 1);
        await wait(420, signal);
        setLight("out"); setEyes(true);
        if (fright === 3) audio?.heart(4);
        await wait(900, signal);
        setMsg({ text, level: fright });
        audio?.duck(true); await speak(text, { signal, pitch: 0.5, rate: 0.75 }); audio?.duck(false);
        await wait(fright === 3 ? 900 : 1300, signal);
        if (fright === 3 && !signal.aborted) { bolt("long", 1); audio?.whoosh(); await wait(650, signal); audio?.bang(); await wait(600, signal); }
      }
      setMsg(null); setEyes(false);
      setLight(fright === 1 ? "on" : "flicker");
      setStriking(true); audio?.bell(); await wait(900, signal); setStriking(false);
      setLight("on");
      await inspector(band === 0 ? "Not that one. Look again!" : own("Careful, detectives. A wrong guess costs time. The clock has moved."), signal, band > 0);
      if (!signal.aborted) set(proceed(csRef.current));
    });
    return () => { ac.abort(); setMsg(null); setEyes(false); setLight("on"); setStriking(false); };
  }, [cs.phase, cs.strikes, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // half way: new evidence arrives
  useEffect(() => {
    if (cs.phase !== "twist" || paused) return;
    const ac = scene(async (signal) => {
      setReady(false); setSays(null); setPin(null); setPeek(null);
      audioRef.current?.door();
      bolt("true", 0.9);
      if (!calm && fright > 1) { setLight("flicker"); setTimeout(() => setLight("on"), 750); }
      await wait(700, signal);
      await inspector(own(f.twist) || "New evidence has arrived!", signal);
      setReady(true);
    });
    return () => ac.abort();
  }, [cs.phase, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // the Inspector hands over what the detectives still need
  const handed = useMemo(() => [...cs.given.map((id) => ({ kind: "evidence" as const, id })), ...cs.told.map((id) => ({ kind: "statement" as const, id }))], [cs.given, cs.told]);
  useEffect(() => {
    if (cs.phase !== "handover" || paused) return;
    const item = handed[handAt];
    if (!item) return;
    const ac = scene(async (signal) => {
      setReady(false); setSays(null); setPin(null); setPeek(null);
      if (handAt === 0) {
        if (cs.ended === "midnight") { for (let i = 0; i < 2 && !signal.aborted; i++) { setStriking(true); audioRef.current?.bell(); await wait(800, signal); setStriking(false); await wait(150, signal); } }
        await inspector(cs.ended === "midnight" ? "The clock has run out. Before you write your report, you will need this." : "No more leads. Before you write your report, you will need this.", signal);
      }
      audioRef.current?.paper();
      if (item.kind === "evidence") {
        const e = evidenceOf(f, item.id);
        if (e && cs.plan.readAloud && !signal.aborted) await readOut(docText(e), signal);
      } else {
        const st = statementOf(f, item.id);
        if (st && !signal.aborted) await guestSays(st.by, st.text, signal);
      }
      setReady(true);
    });
    return () => ac.abort();
  }, [cs.phase, handAt, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // the report, line by line
  useEffect(() => {
    if (cs.phase !== "report" || !cs.step || paused) return;
    setSays(null); setPin(null); setPeek(null); setOne(null); setMany([]);
    const k = evidenceAsk(cs);
    const text = cs.step === "culprit" ? (solo ? "Now write your report. Who did it?" : "Now write your report, detectives. Who did it?")
      : cs.step === "motive" ? "Why did they do it?"
        : cs.step === "evidence" ? W.cards(k)
          : cs.step === "alibi" ? f.alibi.ask
            : "Put the night in order.";
    const ac = scene(async (signal) => { if (cs.step === "culprit") audioRef.current?.sting(fright); await inspector(text, signal, cs.plan.readAloud || cs.step === "culprit"); });
    return () => ac.abort();
  }, [cs.phase, cs.step, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (cs.phase !== "say" || paused) return;
    setLine(solo ? "Finish your report: build your accusation." : "Now say it aloud, detectives. Use the frame.");
  }, [cs.phase, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // the truth
  useEffect(() => {
    if (cs.phase !== "reveal" || paused || revealAt !== 0) return;
    const accused = cs.report.culprit ?? f.culprit;
    const audio = audioRef.current;
    const who = suspectOf(f, f.culprit)!;
    const ac = scene(async (signal) => {
      setReady(false); setSays(null); setPin(null); setPeek(null);
      setSpot(accused);
      setMoods({ [accused]: "nervous" });
      setLine(`You accuse ${suspectOf(f, accused)?.name}...`);
      audio?.roll(1.7);
      await wait(1900, signal);
      if (cs.ending === "caught") {
        audio?.stamp(); audio?.win();
        setStamp({ id: accused, word: "CAUGHT!" });
        setMoods({ [accused]: "shock" });
        setLine(`${who.name}, ${who.role}!`);
        await wait(1400, signal);
        await guestSays(who.id, f.confession, signal, "talk");
        setMoods({ [who.id]: "sad" });
        setSays(null);
        await inspector(own(f.caught), signal);
      } else {
        await guestSays(accused, "It wasn't me!", signal, "sad");
        setSays(null); setSpot(null);
        if (fright > 1) {
          setLight("out"); setEyes(true);
          await wait(700, signal);
          audio?.bang(); bolt("long", 1); audio?.whoosh();
          await wait(1200, signal);
          setEyes(false); setLight("flicker");
        } else { audio?.giggle(); await wait(700, signal); }
        setGone(true);
        audio?.lose();
        await wait(700, signal);
        setLight("on");
        await inspector(own(f.escaped), signal);
      }
      setReady(true);
    });
    return () => { ac.abort(); setLight("on"); setEyes(false); };
  }, [cs.phase, paused, revealAt]); // eslint-disable-line react-hooks/exhaustive-deps

  // the night, in order
  useEffect(() => {
    if (cs.phase !== "reveal" || paused || revealAt !== 1) return;
    const ac = scene(async (signal) => {
      setReady(false); setSpot(null); setSays(null); setNightAt(0);
      setLine("This is what happened that night.");
      for (let i = 0; i < f.timeline.length && !signal.aborted; i++) {
        setNightAt(i + 1);
        audioRef.current?.tick();
        if (cs.plan.readAloud) await readOut(f.timeline[i].text, signal); else await wait(1000, signal);
      }
      setNightAt(99);
      setReady(true);
    });
    return () => ac.abort();
  }, [cs.phase, paused, revealAt]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (cs.phase !== "reveal" || revealAt !== 2) return;
    seq.current?.abort(); hush();
    audioRef.current?.paper();
    setLine(`Your report: ${cs.score?.total ?? 0} out of ${cs.score?.of ?? 40}.`);
    setReady(true);
  }, [cs.phase, revealAt]); // eslint-disable-line react-hooks/exhaustive-deps

  // the podium: keep the game
  useEffect(() => {
    if (cs.phase !== "podium") return;
    seq.current?.abort();
    hush();
    setSpot(null); setSays(null); setPeek(null);
    if (cs.ending === "caught") audioRef.current?.win();
    if (p.onSave && saved === "") {
      setSaved("saving");
      p.onSave(summary(cs) as unknown as ModeSummary, Math.round((Date.now() - (startedAt.current || Date.now())) / 1000)).then(() => setSaved("saved"), (e: unknown) => setSaved(e instanceof Error ? e.message : "The game could not be saved."));
    }
  }, [cs.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (paused) { seq.current?.abort(); hush(); } }, [paused]);

  // ------------------------------------------------------------------ moves

  const quiet = () => { seq.current?.abort(); hush(); };

  const go = useCallback(() => {
    const s = csRef.current;
    if (s.phase !== "brief" || findingRef.current) return;
    audioRef.current?.start();
    setSound(audioRef.current?.mode ?? "all");
    startedAt.current = Date.now();
    quiet();
    setSceneAt(0);
    set(begin(s));
  }, [set]);

  const next = useCallback(() => {
    const s = csRef.current;
    if (s.phase === "brief") { go(); return; }
    if (s.phase === "scene") {
      quiet();
      if (sceneAt + 1 < s.found.length) { phaseAt.current = Date.now(); setSceneAt(sceneAt + 1); return; }
      set(proceed(s));
      return;
    }
    if (s.phase === "handover") {
      quiet(); setSays(null);
      if (handAt + 1 < handed.length) { phaseAt.current = Date.now(); setHandAt(handAt + 1); return; }
      set(proceed(s));
      return;
    }
    if (s.phase === "reveal") {
      quiet(); setSays(null); setStamp(null); setSpot(null); setMoods({});
      phaseAt.current = Date.now();
      if (revealAt === 0) { setRevealAt(s.file.timeline.length > 1 ? 1 : 2); return; }
      if (revealAt === 1) { setRevealAt(2); return; }
      set(proceed(s));
      return;
    }
    if (s.phase !== "lineup" && s.phase !== "caught" && s.phase !== "twist") return;
    quiet();
    setSays(null); setStamp(null); setMoods({});
    set(proceed(s));
  }, [go, set, sceneAt, handAt, handed.length, revealAt]);

  const doOpen = useCallback((id: string) => {
    const s = csRef.current;
    const after = openMove(s, id);
    if (after === s) return;
    quiet(); audioRef.current?.tap();
    setPeek(null);
    set(after);
  }, [set]);
  const doAsk = useCallback((id: string) => {
    const s = csRef.current;
    const after = askMove(s, id);
    if (after === s) return;
    quiet(); audioRef.current?.tap();
    setPeek(null);
    set(after);
  }, [set]);
  const doPass = useCallback(() => {
    const s = csRef.current;
    if (s.phase !== "read") return;
    quiet(); setSays(null); setPin(null);
    set(pass(s));
  }, [set]);
  /** start to catch somebody out: from the card being read, or from the notebook before a lead is spent */
  const startPin = useCallback(() => {
    const s = csRef.current;
    if ((s.phase !== "read" && s.phase !== "pick") || s.challenged) return;
    quiet(); audioRef.current?.tap(); setPeek(null);
    if (s.phase === "read" && s.reading) setPin(s.reading.kind === "evidence" ? { evidence: s.reading.id, statement: null } : { statement: s.reading.id, evidence: null });
    else setPin({ statement: null, evidence: null });
  }, []);
  const doChallenge = useCallback(() => {
    const s = csRef.current;
    if (!pin?.statement || !pin.evidence) return;
    const after = challenge(s, pin.statement, pin.evidence);
    setPin(null);
    if (after === s) { setLine("That lie is already caught. Look for another."); return; }
    quiet(); audioRef.current?.tap();
    set(after);
  }, [pin, set]);

  const k = evidenceAsk(cs);
  const order = useMemo(() => timelineAsk(cs), [cs.rs, f.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const draftOk = cs.phase === "report" && (cs.step === "evidence" ? many.length === k : cs.step === "timeline" ? many.length === order.length : !!one);
  const doWrite = useCallback(() => {
    const s = csRef.current;
    if (s.phase !== "report" || !s.step) return;
    const after = write(s, s.step === "evidence" || s.step === "timeline" ? many : one ?? "");
    if (after === s) return;
    quiet(); audioRef.current?.stamp();
    if (after.phase === "reveal") { setRevealAt(0); setGone(false); }
    set(after);
  }, [many, one, set]);
  const doSaid = useCallback((r: { ok: boolean; tryNo: number }) => {
    const s = csRef.current;
    if (s.phase !== "say") return;
    quiet(); audioRef.current?.tap();
    setRevealAt(0); setGone(false);
    set(said(s, r));
  }, [set]);
  const toggle = (id: string, most: number) => { audioRef.current?.tap(); setMany((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= most ? cur : [...cur, id])); };
  const hear = useCallback(() => {
    const s = csRef.current;
    const r = s.phase === "read" ? s.reading : s.phase === "scene" ? { kind: "evidence" as const, id: s.found[sceneAt] } : null;
    if (!r) return;
    const text = r.kind === "evidence" ? docText(evidenceOf(s.file, r.id) ?? ({} as Evidence)) : statementOf(s.file, r.id)?.text ?? "";
    if (text) void readOut(text);
  }, [readOut, sceneAt]);

  // a lead that is earned, or a clock that moves
  const gateDone = useCallback((r: { ok: boolean; tryNo: number; together: boolean; by: "say" | "tap" | "type" | "build"; teacher: boolean; skipped: boolean }) => {
    const before = csRef.current;
    const after = resolve(before, r);
    if (after.strikes > before.strikes) {
      audioRef.current?.forced();
      setStriking(true);
      setTimeout(() => { audioRef.current?.bell(); }, 250);
      setTimeout(() => setStriking(false), 1100);
      if (!calm && fright > 1) { setLight("flicker"); setTimeout(() => setLight("on"), 750); }
    } else if (r.ok) audioRef.current?.unlock();
    set(after);
  }, [set, calm, fright]);

  const avail = useMemo(() => available(cs), [cs]);
  const picking = cs.phase === "pick" && cs.lead && !pin;
  /** the numbered choices on the screen now, for the teacher's number keys */
  const numbered = useRef<(() => void)[]>([]);
  numbered.current = [];
  const num = (fn: () => void): number | undefined => { if (numbered.current.length >= 9) return undefined; numbered.current.push(fn); return numbered.current.length; };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const inField = (e.target as HTMLElement | null)?.tagName === "INPUT";
      if (inField || e.metaKey || e.ctrlKey || e.altKey) return;
      if (key === "p") { setPaused((v) => !v); return; }
      if (key === "m") { setSound(audioRef.current?.nextMode() ?? "all"); return; }
      if (paused) return;
      const s = csRef.current;
      if (key === "escape") { if (peek) setPeek(null); else if (pin) setPin(null); return; }
      // the question card has its own keys while it is open
      if (s.phase === "lock" || (s.phase === "say" && solo)) return;
      if (key === "n") { setPeek((cur) => (cur?.kind === "notebook" ? null : { kind: "notebook" })); return; }
      if (Date.now() - phaseAt.current < 350) return;
      const space = key === " " || key === "enter" || key === "arrowright";
      if (space) e.preventDefault();
      if (peek) { if (space) setPeek(null); return; }
      if (/^[1-9]$/.test(key)) { numbered.current[Number(key) - 1]?.(); return; }
      if (pin) { if (space && pin.statement && pin.evidence) doChallenge(); return; }
      if (s.phase === "read") { if (key === "h") hear(); else if (key === "c") startPin(); else if (space && ready) doPass(); return; }
      if (s.phase === "pick") { if (key === "c") startPin(); return; }
      if (s.phase === "scene" && key === "h") { hear(); return; }
      if (s.phase === "report") { if (space && draftOk) doWrite(); return; }
      if (s.phase === "say") { if (space) doSaid({ ok: true, tryNo: 1 }); else if (key === "h") doSaid({ ok: true, tryNo: 2 }); else if (key === "x") doSaid({ ok: false, tryNo: 2 }); return; }
      if (space) next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paused, peek, pin, ready, draftOk, solo, next, doChallenge, doPass, doSaid, doWrite, hear, startPin]);

  // ------------------------------------------------------------------ pieces of the screen

  const face = (id: string, mood?: Mood) => (faces[id] ? <span className="cf-face"><Portrait s={faces[id]} mood={mood} /></span> : null);
  const nameOf = (id: string | null) => suspectOf(f, id ?? "")?.name ?? "";
  const keys = (node: ReactNode) => (solo ? null : <div className="hb-keys cf-keys">{node}</div>);
  const whoDecides = solo ? "" : cs.phase === "report" || cs.phase === "say" ? "The whole class decides." : `${crew?.name ?? "The crew"} decide together.`;

  /** What the suspects have said so far, by suspect. With `pick`, each line is a button. */
  const statements = (pick?: (id: string) => void, chosen?: string | null) => (
    <div className="cf-said" data-many={cs.heard.length > 9 ? "true" : "false"}>
      {f.suspects.map((s) => {
        const mine = cs.heard.map((id) => statementOf(f, id)).filter((x): x is Statement => !!x && x.by === s.id);
        if (!mine.length) return null;
        return (
          <div key={s.id} className="cf-said-by">
            <div className="cf-said-who">{face(s.id)}<b>{s.name}</b><small>{s.role}</small></div>
            {mine.map((st) => {
              const lie = lies.has(st.id);
              const inner = <>{st.ask && <small>{st.ask}</small>}<span>“{st.text}”</span>{lie && <i className="cf-lie">{band === 0 ? "not true" : "a lie"}</i>}</>;
              return pick
                ? <button key={st.id} type="button" className="cf-line" data-on={chosen === st.id ? "true" : "false"} data-st={st.id} onClick={() => pick(st.id)}>{!solo && <b className="cf-n hb-d">{num(() => pick(st.id))}</b>}{inner}</button>
                : <div key={st.id} className="cf-line" data-lie={lie ? "true" : "false"}>{inner}</div>;
            })}
          </div>
        );
      })}
    </div>
  );

  const reading = cs.reading;
  const readEv = reading?.kind === "evidence" ? evidenceOf(f, reading.id) : null;
  const readSt = reading?.kind === "statement" ? statementOf(f, reading.id) : null;
  const pinSt = pin?.statement ? statementOf(f, pin.statement) : null;
  const pinEv = pin?.evidence ? evidenceOf(f, pin.evidence) : null;

  // the card on the right: a head, a body that opens as a sheet over the board on a wide screen, and a foot
  let head: ReactNode = null, body: ReactNode = null, foot: ReactNode = null;
  const gateOpen = cs.phase === "lock" && !!t?.q;
  const sayGate = cs.phase === "say" && solo;

  if (pin && (cs.phase === "read" || cs.phase === "pick")) {
    const both = !!pinSt && !!pinEv;
    head = (
      <>
        <div className="cf-id-strip" style={crew ? tint(crew.colour) : undefined}>
          <GameAvatar name={activeDetectiveName} avatarUrl={riderAvatar} colour={crew?.colour} className="hb-face hb-face-sm cf-id-photo" />
          <div className="cf-id-copy">
            <b className="hb-name">{activeDetectiveName}</b>
            <small>{solo ? "Detective · Contradiction Pin" : `${crew?.name ?? "Squad"} · Contradiction Pin`}</small>
          </div>
          <span className="cf-ink-stamp" data-tone="red">EXHIBIT PIN</span>
        </div>
        <div className="hb-lab">{W.pinLab}</div>
        <h2 className="mg-t">{both ? "Are you sure?" : !pinSt ? W.pinWords : W.pinCard}</h2>
        <div className="hb-rule" />
        {pinSt && <div className="mg-says cf-quote" data-long={pinSt.text.length > 60 ? "true" : "false"}><b>{nameOf(pinSt.by)} said</b>“{pinSt.text}”</div>}
        {pinEv && <div className="cf-proof"><small>{band <= 1 ? "this shows it is not true" : "proved false by"}</small><b>{pinEv.title}</b><span>{pinEv.gist}</span></div>}
        {!both && <p data-soft="true">{!pinSt ? W.pinHelpWords : W.pinHelpCard} A wrong guess moves the clock.</p>}
      </>
    );
    body = both ? null : !pinSt
      ? statements((id) => { audioRef.current?.tap(); setPin({ ...pin, statement: id }); }, pin.statement)
      : (
        <div className="cf-grid">
          {cs.found.map((id) => { const e = evidenceOf(f, id); if (!e) return null; const choose = () => { audioRef.current?.tap(); setPin({ ...pin, evidence: id }); }; return <EvidenceCard key={id} e={e} n={solo ? undefined : num(choose)} onClick={choose} />; })}
        </div>
      );
    foot = (
      <>
        {both && <button type="button" className="hb-d hb-go" data-act="challenge" onClick={doChallenge} autoFocus>{W.sure}</button>}
        <button type="button" className="hb-tool cf-wide" data-act="back" onClick={() => setPin(null)}>Back</button>
        {keys(<>{whoDecides} Teacher: tap it{both ? <>, or <kbd>Space</kbd></> : null} · <kbd>Esc</kbd> back</>)}
      </>
    );
  } else if (cs.phase === "brief") {
    head = (
      <>
        <div className="cf-stamp-row">
          <div className="hb-lab">{customBlueprint ? `${customBlueprint.setting} · ${customBlueprint.topic}` : `Inspector's Desk · ${p.title}`}</div>
          <span className="cf-ink-stamp">CASE FILE</span>
        </div>
        <h2 className="mg-t" data-big="true">{customCfg?.setup.gameTitle || customBlueprint?.title || "Case Files"}</h2>
        <h2 className="mg-t">{finding ? "Opening the case file..." : f.title}</h2>
        {solo ? (
          <div className="cf-id-strip" style={tint(cs.crews[0]?.colour ?? "#c9973c")}>
            <GameAvatar name={named ? me : "Detective"} avatarUrl={soloAvatar} colour={cs.crews[0]?.colour} className="hb-face hb-face-sm cf-id-photo" />
            <div className="cf-id-copy">
              <b className="hb-name">{named ? me : "Detective"}</b>
              <small>Assigned Detective · Desk Investigation</small>
            </div>
          </div>
        ) : (
          <div className="cf-brief-squads">
            {cs.crews.map((c) => (
              <div key={c.id} className="cf-brief-squad" style={tint(c.colour)}>
                <small>{c.name}</small>
                <CrewAvatarStack members={c.riders} players={p.players} colour={c.colour} max={4} />
              </div>
            ))}
          </div>
        )}
        <div className="hb-rule" />
        {!finding && customBlueprint && (
          <div className="cf-cer-badge">
            <small>{BLOOM_GOALS.find((g) => g.id === customBlueprint.bloomLevel)?.label ?? "Higher-Order Thinking"}</small>
            <span>{customBlueprint.languageFocus}</span>
          </div>
        )}
        {!finding && f.brief.slice(0, briefAt).map((b) => <p key={b}>{own(b)}</p>)}
        {!finding && briefAt >= 9 && <p data-soft="true">{own(f.mission)} {band === 0 ? "" : "Every right answer earns a lead. Then write your report."}</p>}
        {!finding && (
          <ClueVideoPlayer
            clip={{
              kind: "casefiles-howto",
              props: {
                solo,
                gameKind: "casefiles",
                isMurder: f.cover === "murder",
                storyTitle: customCfg?.setup.gameTitle,
                storyTagline: customCfg?.setup.storyTagline,
                setting: customCfg?.setup.setting,
                blackoutTitle: customCfg?.setup.blackoutTitle,
                blackoutLine: customCfg?.setup.blackoutLine,
                goalTitle: customCfg?.setup.goalTitle,
                introActs: customCfg?.setup.introActs,
                maskedLabels: customMaskedLabels,
              },
            }}
            label="Case briefing trailer"
          />
        )}
      </>
    );
    foot = (
      <>
        {mayMurder && (
          <div className="mg-story" role="group" aria-label={solo ? "The story" : "The story for this class"}>
            <small>{solo ? "The story" : "Teacher: the story"}</small>
            <button type="button" className="hb-tool" aria-pressed={f.cover === "murder"} onClick={() => chooseStory("murder")}>A murder</button>
            <button type="button" className="hb-tool" aria-pressed={f.cover !== "murder"} onClick={() => chooseStory("theft")}>Nobody is hurt</button>
          </div>
        )}
        <button type="button" className="hb-d hb-go" data-act="go" onClick={go} disabled={finding} autoFocus>OPEN THE CASE</button>
        {keys(<>Teacher: <kbd>Space</kbd> start · <kbd>P</kbd> pause · <kbd>M</kbd> sound · <kbd>N</kbd> notebook</>)}
        <button type="button" className="hb-tool cf-wide" onClick={p.onClose}>Leave</button>
      </>
    );
  } else if (cs.phase === "scene") {
    const e = evidenceOf(f, cs.found[sceneAt] ?? "");
    head = (
      <>
        <div className="hb-lab">At the scene · {sceneAt + 1} of {cs.found.length}</div>
        {e && <EvidenceDoc key={e.id} e={e} gist={ready} />}
      </>
    );
    foot = (
      <>
        {solo && <button type="button" className="hb-tool cf-wide" data-solo="hear" onClick={hear}>Hear it</button>}
        <button type="button" className="hb-d hb-go" data-act="next" onClick={next} autoFocus>{ready ? "NEXT" : "SKIP"}</button>
        {keys(<>Teacher: <kbd>Space</kbd> next · <kbd>H</kbd> hear it</>)}
      </>
    );
  } else if (cs.phase === "lineup") {
    head = (
      <>
        <div className="hb-lab">The suspects</div>
        <h2 className="mg-t">Where were you?</h2>
        <div className="hb-rule" />
        <div className="mg-pleas cf-lineup">
          {f.suspects.map((s, i) => { const st = publicOf(f, s.id); return i <= lineAt && st ? <div key={s.id} data-on={i === lineAt || lineAt >= 99 ? "true" : "false"}><b>{s.name}, {s.role}:</b> “{st.text}”</div> : null; })}
        </div>
      </>
    );
    foot = (
      <>
        <button type="button" className="hb-d hb-go" data-act="next" onClick={next} autoFocus>{ready ? "START THE INVESTIGATION" : "SKIP"}</button>
        {keys(<>Teacher: <kbd>Space</kbd> next</>)}
      </>
    );
  } else if (cs.phase === "pick") {
    const byGuest = f.suspects.map((s) => ({ s, qs: avail.questions.filter((q) => q.by === s.id) })).filter((x) => x.qs.length);
    head = (
      <>
        <div className="cf-steps" aria-hidden="true">
          <span className="cf-step" data-on="true"><StepIcon kind="folder" size={18} /> 1. Open Lead</span>
          <span className="cf-step"><StepIcon kind="compare" size={18} /> 2. Check Truth</span>
          <span className="cf-step"><StepIcon kind="accuse" size={18} /> 3. Catch a Lie</span>
        </div>
        <div className="cf-id-strip" style={crew ? tint(crew.colour) : undefined}>
          <GameAvatar name={activeDetectiveName} avatarUrl={riderAvatar} colour={crew?.colour} className="hb-face hb-face-sm cf-id-photo" />
          <div className="cf-id-copy">
            <b className="hb-name">{activeDetectiveName}</b>
            <small>{solo ? "Detective · 1 lead to spend" : `${crew?.name ?? "Squad"} · 1 lead to spend`}</small>
          </div>
          <span className="cf-ink-stamp">LEAD OPEN</span>
        </div>
        <div className="hb-rule" />
        <div className="cf-tip"><StepIcon kind="clue" size={20} /> <span>Tap a glowing envelope for proof, or tap a guest to ask where they were.</span></div>
        <p className="cf-row-head"><StepIcon kind="folder" size={20} /> <b className="cf-amber">Open a sealed card</b>{stage.tall ? "" : " on the board"}{avail.evidence.length ? (stage.tall ? ":" : ` (${avail.evidence.length}).`) : ": none left."}</p>
        {/* on a phone the board's cards are too small to read, so the sealed ones are listed here */}
        {stage.tall && avail.evidence.length > 0 && (
          <div className="cf-seals">
            {avail.evidence.map((e) => <button key={e.id} type="button" className="cf-line cf-seal" data-open={e.id} onClick={() => doOpen(e.id)}>{e.title}</button>)}
          </div>
        )}
        {byGuest.length > 0 && <p className="cf-row-head"><StepIcon kind="chat" size={20} /> <b className="cf-amber">Or question a guest:</b></p>}
        <div className="cf-guests">
          {byGuest.map(({ s, qs }) => (
            <button key={s.id} type="button" className="cf-guest" data-guest={s.id} onClick={() => setPeek({ kind: "suspect", id: s.id })}>
              {face(s.id)}<span>{s.name}<small>{qs.length} {qs.length === 1 ? "question" : "questions"}</small></span>
            </button>
          ))}
        </div>
      </>
    );
    foot = (
      <>
        {!cs.challenged && cs.found.length > 0 && <button type="button" className="hb-tool cf-wide" data-act="catch" onClick={startPin}>{W.found}</button>}
        {keys(<>{whoDecides} Teacher: tap it, or <kbd>1</kbd>-<kbd>9</kbd> for a sealed card · <kbd>C</kbd> a lie · <kbd>N</kbd> notebook</>)}
      </>
    );
  } else if (cs.phase === "read" && reading) {
    head = (
      <>
        <div className="cf-steps" aria-hidden="true">
          <span className="cf-step"><StepIcon kind="folder" size={18} /> 1. Open Lead</span>
          <span className="cf-step" data-on="true"><StepIcon kind="compare" size={18} /> 2. Check Truth</span>
          <span className="cf-step"><StepIcon kind="accuse" size={18} /> 3. Catch a Lie</span>
        </div>
        {crew && (
          <div className="cf-id-strip" style={tint(crew.colour)}>
            <GameAvatar name={activeDetectiveName} avatarUrl={riderAvatar} colour={crew.colour} className="hb-face hb-face-xs cf-id-photo" />
            <div className="cf-id-copy">
              <b className="hb-name">{activeDetectiveName}</b>
              <small>{solo ? "Inspecting record" : `${crew.name} · Inspecting record`}</small>
            </div>
            <span className="cf-ink-stamp">{readEv ? "EVIDENCE" : "STATEMENT"}</span>
          </div>
        )}
        <div className="hb-lab">{readEv ? "New evidence" : `${nameOf(readSt?.by ?? "")} answers`}</div>
        {readEv && <EvidenceDoc key={readEv.id} e={readEv} gist={ready} still={!!cs.lastCatch} />}
        {readSt && (
          <>
            <div className="cf-asked">“{readSt.ask}”</div>
            <div className="mg-says cf-quote" data-long={readSt.text.length > 60 ? "true" : "false"}><b>{nameOf(readSt.by)} says</b>“{readSt.text}”</div>
            {ready && readSt.focus && band > 0 && <div><span className="mg-focus">{readSt.focus}</span></div>}
          </>
        )}
        <div className="cf-tip"><StepIcon kind="compare" size={20} /> <span>Compare what guests said vs. evidence cards. Does anything disagree?</span></div>
      </>
    );
    foot = (
      <>
        <div className="hb-lab cf-q">{cs.lastCatch ? W.askMore : readEv ? W.ask : W.askSaid}</div>
        <div className="mg-two">
          <button type="button" className="hb-d mg-big" data-k="trick" data-act="catch" disabled={!ready || cs.challenged} onClick={startPin}>YES!<small>{solo ? "somebody lied" : "C · somebody lied"}</small></button>
          <button type="button" className="hb-d mg-big" data-k="trust" data-act="pass" disabled={!ready} onClick={doPass}>NO<small>{solo ? "go on" : "Space · next crew"}</small></button>
        </div>
        {solo && <button type="button" className="hb-tool cf-wide" data-solo="hear" onClick={hear}>Hear it</button>}
        {keys(<>{whoDecides} Teacher: <kbd>C</kbd> or <kbd>Space</kbd> · <kbd>H</kbd> hear it · <kbd>N</kbd> notebook</>)}
      </>
    );
  } else if (cs.phase === "caught" && cs.lastCatch) {
    const c = f.contradictions.find((x) => x.id === cs.lastCatch)!;
    const st = statementOf(f, c.statement)!;
    const e = evidenceOf(f, c.evidence)!;
    head = (
      <>
        <div className="cf-steps" aria-hidden="true">
          <span className="cf-step"><StepIcon kind="folder" size={18} /> 1. Open Lead</span>
          <span className="cf-step"><StepIcon kind="compare" size={18} /> 2. Check Truth</span>
          <span className="cf-step" data-on="true"><StepIcon kind="accuse" size={18} /> 3. Catch a Lie</span>
        </div>
        <div className="hb-d hb-echo-head cf-caught-stamp">{band === 0 ? "YOU SAW IT!" : band === 1 ? "A LIE!" : "CAUGHT OUT!"}</div>
        <ClueVideoPlayer clip={{ kind: "casefiles-proof", props: { who: nameOf(st.by), said: st.text, evidenceTitle: e.title, why: c.why } }} label="Why this proves a lie" />
        <div><div className="hb-lab">{nameOf(st.by)} said</div><div className="mg-why cf-struck">“{st.text}”</div></div>
        <div><div className="hb-lab">{e.title} shows</div><div className="mg-why">{c.why}</div></div>
        {ready && <div className="mg-says cf-quote" data-long={c.reply.length > 60 ? "true" : "false"}><b>{nameOf(st.by)} says now</b>“{c.reply}”</div>}
        {ready && band > 0 && <p data-soft="true">A lie is not always the crime. Why did {nameOf(st.by)} lie?</p>}
      </>
    );
    foot = (
      <>
        <button type="button" className="hb-d hb-go" data-act="next" onClick={next} autoFocus={ready}>{ready ? "NEXT" : "SKIP"}</button>
        {keys(<>Teacher: <kbd>Space</kbd> next</>)}
      </>
    );
  } else if (cs.phase === "scare") {
    head = (<><div className="hb-lab">The clock moves</div><h2 className="mg-t">{left <= 0 ? "Midnight" : `${left} minutes to midnight`}</h2></>);
  } else if (cs.phase === "twist") {
    const fresh2 = f.evidence.filter((e) => e.batch === 2);
    head = (
      <>
        <div className="hb-lab">Half way</div>
        <h2 className="mg-t" data-big="true">New evidence!</h2>
        <div className="hb-rule" />
        <p>{own(f.twist)}</p>
        <div className="cf-grid" data-small="true">{fresh2.map((e) => <EvidenceCard key={e.id} e={e} sealed disabled />)}</div>
        <p data-soft="true">They are sealed. A lead opens one.</p>
      </>
    );
    foot = (
      <>
        <button type="button" className="hb-d hb-go" data-act="next" onClick={next} autoFocus>{ready ? "GO ON" : "SKIP"}</button>
        {keys(<>Teacher: <kbd>Space</kbd> next</>)}
      </>
    );
  } else if (cs.phase === "handover") {
    const item = handed[handAt];
    const e = item?.kind === "evidence" ? evidenceOf(f, item.id) : null;
    const st = item?.kind === "statement" ? statementOf(f, item.id) : null;
    head = (
      <>
        <div className="hb-lab">From Inspector Wick{handed.length > 1 ? ` · ${handAt + 1} of ${handed.length}` : ""}</div>
        {handAt === 0 && <p data-soft="true">{cs.ended === "midnight" ? "The clock has run out." : "No more leads."} You will need this for your report. It earns no gems.</p>}
        {e && <EvidenceDoc key={e.id} e={e} gist={ready} />}
        {st && <><div className="cf-asked">“{st.ask}”</div><div className="mg-says cf-quote"><b>{nameOf(st.by)} says</b>“{st.text}”</div></>}
      </>
    );
    foot = (
      <>
        <button type="button" className="hb-d hb-go" data-act="next" onClick={next} autoFocus>{ready ? (handAt + 1 < handed.length ? "NEXT" : "WRITE THE REPORT") : "SKIP"}</button>
        {keys(<>Teacher: <kbd>Space</kbd> next</>)}
      </>
    );
  } else if (cs.phase === "report" && cs.step) {
    const lines = linesOf(f);
    const at = lines.indexOf(cs.step) + 1;
    const r = cs.report;
    const title = cs.step === "culprit" ? "Who did it?" : cs.step === "motive" ? "Why?" : cs.step === "evidence" ? W.cards(k) : cs.step === "alibi" ? f.alibi.ask : "Put the night in order.";
    head = (
      <>
        <div className="hb-lab">The report · line {at} of {lines.length}</div>
        <h2 className="mg-t" data-long={title.length > 30 ? "true" : "false"}>{title}</h2>
        <div className="hb-rule" />
        <div className="cf-sofar">
          {r.culprit && <div><small>Who</small>{nameOf(r.culprit)}</div>}
          {r.motive && <div><small>Why</small>{f.motives.find((m) => m.id === r.motive)?.text}</div>}
          {r.evidence.length > 0 && <div><small>Proof</small>{r.evidence.map((id) => evidenceOf(f, id)?.title).join(" · ")}</div>}
          {r.alibi && <div><small>Alibi</small>{f.alibi.options.find((o) => o.id === r.alibi)?.text}</div>}
        </div>
        {cs.step === "evidence" && <p data-soft="true">{W.cardsHelp(k)} {many.length} of {k} chosen.</p>}
        {cs.step === "timeline" && <p data-soft="true">Tap what happened first, then what happened next. {many.length} of {order.length} placed.</p>}
        {cs.step === "culprit" && band > 0 && <p data-soft="true">The name is only {f.rubric.culprit} of the 40 points. The rest is how you prove it.</p>}
      </>
    );
    if (cs.step === "culprit") {
      body = (
        <div className="cf-accuse">
          {f.suspects.map((s) => { const choose = () => { audioRef.current?.tap(); setOne(s.id); }; return (
            <button key={s.id} type="button" className="cf-accuse-one" data-on={one === s.id ? "true" : "false"} data-pick={s.id} onClick={choose}>
              {!solo && <b className="cf-n hb-d">{num(choose)}</b>}{face(s.id, one === s.id ? "nervous" : "calm")}<span>{s.name}<small>{s.role}</small></span>
            </button>
          ); })}
        </div>
      );
    } else if (cs.step === "motive" || cs.step === "alibi") {
      const opts = shownOrder(cs, cs.step === "motive" ? f.motives : f.alibi.options, cs.step === "motive" ? 11 : 23);
      body = (
        <div className="cf-opts">
          {opts.map((o) => { const choose = () => { audioRef.current?.tap(); setOne(o.id); }; return (
            <button key={o.id} type="button" className="cf-line" data-on={one === o.id ? "true" : "false"} data-pick={o.id} onClick={choose}>{!solo && <b className="cf-n hb-d">{num(choose)}</b>}<span>{o.text}</span></button>
          ); })}
        </div>
      );
    } else if (cs.step === "evidence") {
      body = (
        <div className="cf-grid">
          {cs.found.map((id) => { const e = evidenceOf(f, id); if (!e) return null; const choose = () => toggle(id, k); return <EvidenceCard key={id} e={e} picked={many.includes(id)} n={solo ? undefined : num(choose)} onClick={choose} />; })}
        </div>
      );
    } else {
      body = (
        <div className="cf-opts">
          {order.map((ev) => { const i = many.indexOf(ev.id); const choose = () => toggle(ev.id, order.length); return (
            <button key={ev.id} type="button" className="cf-line cf-time" data-on={i >= 0 ? "true" : "false"} data-pick={ev.id} onClick={choose}>
              <b className="cf-order hb-d" data-set={i >= 0 ? "true" : "false"}>{i >= 0 ? i + 1 : ""}</b><span>{ev.text}</span>
            </button>
          ); })}
        </div>
      );
    }
    foot = (
      <>
        <button type="button" className="hb-d hb-go" data-act="write" onClick={doWrite} disabled={!draftOk}>WRITE IT IN THE REPORT</button>
        {(cs.step === "evidence" || cs.step === "timeline") && many.length > 0 && <button type="button" className="hb-tool cf-wide" onClick={() => setMany([])}>Start this line again</button>}
        {keys(<>{whoDecides} Teacher: tap it, then <kbd>Space</kbd> · <kbd>N</kbd> notebook</>)}
      </>
    );
  } else if (cs.phase === "say" && !solo) {
    const r = cs.report;
    head = (
      <>
        <div className="hb-lab">The report · the last line</div>
        <h2 className="mg-t">Say it aloud</h2>
        <div className="hb-rule" />
        <div className="mg-note mg-type cf-frame" style={{ animation: "none" }}>{f.say.frame}</div>
        <div className="cf-sofar">
          {r.culprit && <div><small>Who</small>{nameOf(r.culprit)}</div>}
          {r.motive && <div><small>Why</small>{f.motives.find((m) => m.id === r.motive)?.text}</div>}
          {r.evidence.length > 0 && <div><small>Proof</small>{r.evidence.map((id) => evidenceOf(f, id)?.title).join(" · ")}</div>}
        </div>
        <p data-soft="true">One detective from each crew says the accusation in a full sentence.</p>
      </>
    );
    foot = (
      <>
        <button type="button" className="hb-d hb-go" data-act="said" onClick={() => doSaid({ ok: true, tryNo: 1 })} autoFocus>WELL SAID</button>
        <div className="mg-two" style={{ marginTop: u(10) }}>
          <button type="button" className="hb-tool" style={{ flex: 1 }} data-act="said-help" onClick={() => doSaid({ ok: true, tryNo: 2 })}>Said with help</button>
          <button type="button" className="hb-tool" style={{ flex: 1 }} data-act="said-no" onClick={() => doSaid({ ok: false, tryNo: 2 })}>Not yet</button>
        </div>
        {keys(<>Teacher: <kbd>Space</kbd> well said · <kbd>H</kbd> with help · <kbd>X</kbd> not yet</>)}
      </>
    );
  } else if (cs.phase === "reveal" && cs.score) {
    const who = suspectOf(f, f.culprit)!;
    const r = cs.report;
    if (revealAt === 0) {
      head = (
        <>
          <div className="hb-lab">{f.title}</div>
          <h2 className="mg-t" data-big="true">{!ready && !stamp && !gone ? "The report is in..." : cs.ending === "caught" ? "Caught!" : "Wrong guest."}</h2>
          <div className="hb-rule" />
          {(stamp || gone) && <p>It was <b className="cf-amber">{who.name}</b>, {who.role}.</p>}
          {ready && cs.ending === "caught" && <div className="mg-says cf-quote" data-long={f.confession.length > 60 ? "true" : "false"}><b>{who.name} says</b>“{f.confession}”</div>}
          {ready && <p data-soft="true">{own(cs.ending === "caught" ? f.caught : f.escaped)}</p>}
        </>
      );
    } else if (revealAt === 1) {
      head = (<><div className="hb-lab">The truth</div><h2 className="mg-t">What happened that night</h2><div className="hb-rule" /><p data-soft="true">Why: {f.motives.find((m) => m.suspect === f.culprit)?.text}</p></>);
      body = (
        <div className="cf-night">
          {f.timeline.map((ev, i) => (i < nightAt ? <div key={ev.id} data-on={i + 1 === nightAt || nightAt >= 99 ? "true" : "false"}><b className="mg-t">{ev.time}</b><span>{ev.text}</span></div> : null))}
        </div>
      );
    } else {
      const wrote = (l: ReportLine): string => l === "culprit" ? nameOf(r.culprit) : l === "motive" ? f.motives.find((m) => m.id === r.motive)?.text ?? ""
        : l === "evidence" ? r.evidence.map((id) => evidenceOf(f, id)?.title).join(" · ")
          : l === "alibi" ? f.alibi.options.find((o) => o.id === r.alibi)?.text ?? ""
            : l === "timeline" ? (cs.score!.marks.find((m) => m.line === "timeline")?.right ? "In the right order." : "Not quite in order.")
              : r.said?.ok ? (r.said.tryNo <= 1 ? "Said in a full sentence." : "Said with help.") : "Not said yet.";
      const truth = (l: ReportLine): string => l === "culprit" ? who.name : l === "motive" ? f.motives.find((m) => m.suspect === f.culprit)?.text ?? ""
        : l === "evidence" ? `Proof: ${f.supports.map((id) => evidenceOf(f, id)).filter((e): e is Evidence => !!e && cs.found.includes(e.id)).slice(0, 4).map((e) => e.title).join(" · ")}`
          : l === "alibi" ? f.alibi.options.find((o) => o.id === f.alibi.right)?.text ?? "" : "";
      head = (
        <>
          <div className="hb-lab">The report, marked</div>
          <div className="cf-total"><span className="mg-t">{cs.score.total}</span><small>out of {cs.score.of}</small></div>
          <div className="mg-stars cf-stars" role="img" aria-label={`${cs.score.stars} of 3 stars`}>{[0, 1, 2].map((i) => <Star key={i} i={i} on={i < cs.score!.stars} />)}</div>
          <p data-soft="true">{cs.ending === "caught" ? "Points are for how well you proved it, not for how fast." : "The name was wrong, but good reasoning still earns points."}</p>
        </>
      );
      body = (
        <div className="cf-marks">
          {cs.score.marks.map((m, i) => (
            <div key={m.line} data-right={m.right ? "true" : m.got > 0 ? "part" : "false"} style={{ animationDelay: `${i * 0.18}s` }}>
              <i>{m.right ? "✓" : m.got > 0 ? "~" : "✗"}</i>
              <span><small>{LINE_NAME[m.line]}</small>{wrote(m.line)}{!m.right && truth(m.line) && <em>{m.line === "evidence" ? truth(m.line) : `Answer: ${truth(m.line)}`}</em>}</span>
              <b className="hb-d">{m.got}<small>/{m.of}</small></b>
            </div>
          ))}
        </div>
      );
    }
    foot = (
      <>
        <button type="button" className="hb-d hb-go" data-act="next" onClick={next} autoFocus={ready}>{!ready ? "SKIP" : revealAt === 0 ? "WHAT HAPPENED?" : revealAt === 1 ? "MARK THE REPORT" : solo ? "SEE YOUR GEMS" : "SEE THE CREWS"}</button>
        {keys(<>Teacher: <kbd>Space</kbd> next</>)}
      </>
    );
  }

  // a second look at something: over the board (wide) or over everything (tall)
  let over: ReactNode = null;
  if (peek?.kind === "evidence") {
    const e = evidenceOf(f, peek.id);
    over = e ? <div className="cf-peek-doc"><EvidenceDoc e={e} gist still /></div> : null;
  } else if (peek?.kind === "suspect") {
    const s = suspectOf(f, peek.id);
    const mine = cs.heard.map((id) => statementOf(f, id)).filter((x): x is Statement => !!x && x.by === peek.id);
    const qs = avail.questions.filter((q) => q.by === peek.id);
    over = s ? (
      <div className="cf-dossier">
        <div className="cf-dossier-top">
          {face(s.id)}
          <div><h3 className="mg-t">{s.name}</h3><small>{s.role}</small><p>{s.about}</p><p className="cf-amber">{s.link}</p></div>
        </div>
        {mine.length > 0 && <div className="hb-lab">What {s.name} has said</div>}
        {mine.map((st) => <div key={st.id} className="cf-line" data-lie={lies.has(st.id) ? "true" : "false"}>{st.ask && <small>{st.ask}</small>}<span>“{st.text}”</span>{lies.has(st.id) && <i className="cf-lie">{band === 0 ? "not true" : "a lie"}</i>}</div>)}
        {picking && qs.length > 0 && <div className="hb-lab">Spend the lead on a question</div>}
        {picking && qs.map((q) => <button key={q.id} type="button" className="cf-line cf-askq" data-q={q.id} onClick={() => doAsk(q.id)}>{!solo && <b className="cf-n hb-d">{num(() => doAsk(q.id))}</b>}<span>{q.ask}</span></button>)}
        {!picking && qs.length > 0 && <p className="cf-soft">{qs.length} more {qs.length === 1 ? "question" : "questions"} to ask, with a lead.</p>}
      </div>
    ) : null;
  } else if (peek?.kind === "notebook") {
    over = (
      <div className="cf-notebook">
        <div>
          <div className="hb-lab">What they said</div>
          {cs.heard.length ? statements() : <p className="cf-soft">Nothing yet.</p>}
        </div>
        <div>
          <div className="hb-lab">What we know</div>
          {cs.found.length === 0 && <p className="cf-soft">Nothing yet.</p>}
          {cs.found.map((id) => { const e = evidenceOf(f, id); return e ? <button key={id} type="button" className="cf-line cf-fact" onClick={() => setPeek({ kind: "evidence", id })}><small>{e.title}</small><span>{e.gist}</span></button> : null; })}
          {cs.caught.length > 0 && <div className="hb-lab" style={{ marginTop: u(14) }}>Lies caught</div>}
          {cs.caught.map((id) => { const c = f.contradictions.find((x) => x.id === id); return c ? <div key={id} className="cf-line" data-lie="true"><small>{nameOf(statementOf(f, c.statement)?.by ?? "")}</small><span>{c.why}</span></div> : null; })}
        </div>
      </div>
    );
  }

  // the board
  const investigating = cs.phase === "lock" || cs.phase === "pick" || cs.phase === "read" || cs.phase === "caught" || cs.phase === "scare" || cs.phase === "twist";
  const sealed = f.evidence.filter((e) => !cs.found.includes(e.id) && e.batch > 0 && (e.batch === 1 || cs.twisted) && cs.phase !== "brief" && cs.phase !== "scene");
  const onBoard = [...cs.found.map((id) => evidenceOf(f, id)).filter((e): e is Evidence => !!e), ...sealed];
  const cols = Math.max(4, onBoard.length <= 7 ? onBoard.length : Math.ceil(onBoard.length / 2));
  const speaker = says ? says.by : null;
  const bubble = (() => {
    if (!says || !suspectOf(f, says.by)) return null;
    const w = Math.min(stage.tall ? stage.w : 760, Math.max(stage.tall ? 300 : 420, says.text.length * (stage.tall ? 9 : 13)));
    const cx = centre(says.by);
    const x = Math.max(stage.x, Math.min(stage.x + stage.w - w, cx - w / 2));
    return (
      <div className="mg-bubble cf-bubble" data-long={says.text.length > 70 ? "true" : "false"} style={{ left: u(x), top: u(stage.y + ph + (stage.tall ? 44 : 84)), width: u(w), ["--tail" as string]: `${Math.round(((cx - x) / w) * 100)}%` } as CSSProperties}>
        <b>{nameOf(says.by)}</b>“{says.text}”
      </div>
    );
  })();
  const showSheet = !!body && !stage.tall;
  const panel = !gateOpen && !sayGate && cs.phase !== "podium" && (head || foot);

  return (
    <div className="hb-root mg-root cf-root" role="application" aria-label="Case Files" data-theme={customBlueprint?.themeId ?? "hotel"} data-light={light} data-spot={spot ? "true" : "false"} data-phase={cs.phase} data-solo={solo ? "true" : "false"} data-tall={stage.tall ? "true" : "false"} data-band={band}
      style={{ ...(stage.tall ? { ["--u" as string]: `${stage.px}px` } : {}), ["--pw" as string]: u(pw), ["--cols" as string]: cols } as CSSProperties}>
      <PortraitDefs />
      <div className="mg-hall" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => <i key={i} className="mg-mote" style={{ left: `${6 + ((i * 53) % 62)}%`, top: `${30 + ((i * 37) % 55)}%`, animationDelay: `${-i * 1.3}s` }} />)}
      </div>

      {/* the case board: the suspects, and the evidence under them */}
      <div className="cf-board" data-picking={picking ? "true" : "false"} data-under={showSheet || !!over ? "true" : "false"}>
        <div className="cf-suspects mg-wall" data-few="true">
          {f.suspects.map((s, i) => {
            // one statement proved false by two cards is still one lie
            const lied = f.statements.filter((st) => st.by === s.id && lies.has(st.id)).length;
            const empty = gone && s.id === f.culprit;
            const canAsk = picking && avail.questions.some((q) => q.by === s.id);
            return (
              <button key={s.id} type="button" className="cf-suspect" data-suspect={s.id} data-speaking={speaker === s.id ? "true" : "false"} data-canask={canAsk ? "true" : "false"} data-empty={empty ? "true" : "false"}
                onClick={() => setPeek({ kind: "suspect", id: s.id })} aria-label={`${s.name}, ${s.role}`}>
                <span className="mg-cell cf-hang" data-speaking={speaker === s.id ? "true" : "false"} data-lit={speaker === s.id || stamp?.id === s.id ? "true" : "false"} data-empty={empty ? "true" : "false"} style={{ ["--b" as string]: (i * 1617) % 5000 } as CSSProperties}>
                  <span className="mg-hang">
                    {faces[s.id] && <Portrait s={faces[s.id]} mood={moods[s.id] ?? "calm"} />}
                    {stamp?.id === s.id && <span className="mg-stampword mg-t cf-stamp">{stamp.word}</span>}
                  </span>
                </span>
                <span className="cf-plate hb-name">{empty ? "Gone!" : s.name}<small>{s.role}</small></span>
                {lied > 0 && <i className="cf-lie cf-tag">{band === 0 ? "not true" : lied > 1 ? `${lied} lies` : "lied"}</i>}
              </button>
            );
          })}
        </div>
        <div className="cf-evidence" data-n={onBoard.length}>
          {onBoard.map((e) => {
            const isSealed = !cs.found.includes(e.id);
            const can = isSealed ? picking && avail.evidence.some((x) => x.id === e.id) : true;
            const act = isSealed ? () => doOpen(e.id) : () => setPeek({ kind: "evidence", id: e.id });
            return <EvidenceCard key={e.id} e={e} sealed={isSealed} fresh={newest.includes(e.id)} disabled={!can} n={isSealed && can && !solo && !peek && !pin ? num(act) : undefined} onClick={act} />;
          })}
        </div>
      </div>
      {bubble}

      {/* crews, the turns left, the clock */}
      <div className="mg-top">
        {cs.crews.map((c) => {
          const isActive = crew?.id === c.id && investigating;
          return (
            <div key={c.id} className="mg-crew cf-crew-tag" style={tint(c.colour)} data-on={isActive ? "true" : "false"}>
              {solo ? (
                <GameAvatar name={named ? me : "Detective"} avatarUrl={soloAvatar} colour={c.colour} className="hb-face hb-face-xs cf-id-photo" />
              ) : isActive && rider && !rider.id.startsWith("crew-") ? (
                <GameAvatar name={rider.name} avatarUrl={riderAvatar} colour={c.colour} className="hb-face hb-face-xs cf-id-photo" />
              ) : (
                <i />
              )}
              <b>{solo ? (named ? me : "Your gems") : c.name}</b><span className="hb-d">{c.gems}</span>
              {plus[c.id] && <em key={plus[c.id].k}>+{plus[c.id].n}</em>}
            </div>
          );
        })}
        {investigating && (
          <div className="mg-count cf-leads-left" aria-live="polite">
            <span className="mg-type">{Math.max(0, cs.turns - cs.done)}</span>
            <small>{cs.turns - cs.done === 1 ? "turn left" : "turns left"}</small>
          </div>
        )}
        {!investigating && <div className="mg-count cf-leads-empty" />}
        <ClockFace left={left} strike={striking} />
      </div>

      {/* the Inspector's line, the tools */}
      <div className="mg-foot">
        <div className="mg-badge cf-shield-badge" aria-hidden="true"><InspectorShield /></div>
        <div className="mg-line" role="status"><b>Inspector Wick · Desk Dispatch</b><span key={line}>{line}</span></div>
        <div className="mg-tools">
          {cs.phase !== "brief" && cs.phase !== "podium" && <button type="button" className="hb-tool" data-act="notebook" onClick={() => setPeek(peek?.kind === "notebook" ? null : { kind: "notebook" })} aria-label="Notebook (N)">Notebook</button>}
          <button type="button" className="hb-tool" onClick={() => setPaused(true)} aria-label="Pause (P)">Pause</button>
          <button type="button" className="hb-tool" onClick={() => setSound(audioRef.current?.nextMode() ?? "all")} aria-label="Sound (M)">{sound === "all" ? "Sound: all" : sound === "effects" ? "Sound: effects" : "Sound: off"}</button>
        </div>
      </div>

      <div className="mg-shade" aria-hidden="true" />
      <div className="mg-dark" aria-hidden="true" />
      <div className="mg-spot" aria-hidden="true" style={spot ? ({ ["--sx" as string]: u(centre(spot)), ["--sy" as string]: u(stage.y + ph / 2) } as CSSProperties) : undefined} />
      {eyes && (
        <div className="mg-eyes-dark" data-cute={fright === 1 ? "true" : "false"} aria-hidden="true">
          {f.suspects.map((s, i) => <i key={s.id} style={{ left: u(centre(s.id)), top: u(stage.y + ph * 0.41), ["--w" as string]: u(pw), ["--b" as string]: (i * 331) % 1900 } as CSSProperties} />)}
        </div>
      )}
      <div key={flash.n} className="mg-flash" data-on={flash.n ? flash.kind : "false"} aria-hidden="true" />
      {msg && <div className={`mg-msg ${msg.level === 1 ? "" : "mg-type"}`} data-level={msg.level} role="alert">{msg.text}</div>}

      {/* ---------------------------------------------------------------- the card, and its sheet over the board */}

      {showSheet && <div className="cf-sheet" data-step={cs.phase}>{body}</div>}

      {panel && (
        <div className="hb-glass hb-panel mg-card cf-card" data-scare={cs.phase === "scare" ? "true" : "false"} style={cs.phase === "pick" && crew ? tint(crew.colour) : undefined} aria-hidden={cs.phase === "scare" ? true : undefined}>
          <BrassPaperclip />
          <ManilaFolderTabs phase={cs.phase} hasPin={!!pin} />
          {head}
          {body && stage.tall && <div className="cf-scroll">{body}</div>}
          {foot && <div className="hb-grow">{foot}</div>}
        </div>
      )}

      {gateOpen && t?.q && crew && rider && (
        <QuestionGate key={`${t.q.id}-${cs.asked}`} q={t.q} set={cs.questions} plan={cs.plan} answers={p.answers} ear={p.ear} paused={paused}
          who={{ id: solo ? (soloPlayer?.id ?? rider.id) : rider.id, name: solo && !named ? "Detective" : rider.name, group: solo ? "Detective" : crew.name, colour: crew.colour, avatarUrl: riderAvatar }}
          label={`For a lead · turn ${cs.done + 1} of ${cs.turns}`}
          words={{ right: "A LEAD!", together: "TOGETHER!", missed: "NO LEAD", missedNote: "Listen to the answer. The clock moves.", say: "say it to earn a lead" }}
          fx={{ duck: (on) => audioRef.current?.duck(on), hush: (on) => audioRef.current?.duck(on), tick: () => audioRef.current?.tick(), tap: () => audioRef.current?.tap() }}
          onDone={gateDone} />
      )}

      {sayGate && (
        <QuestionGate key="report-say" q={sayQuestion(f, cs.report.culprit)} set={cs.questions} plan={cs.plan} answers={p.answers} ear={null} paused={paused}
          who={{ id: soloPlayer?.id, name: named ? me : "Detective", group: "Your report", colour: cs.crews[0]?.colour ?? "#ffcf7a", avatarUrl: soloAvatar }}
          label="The last line of your report"
          words={{ right: "WELL SAID!", together: "TOGETHER!", missed: "NOT QUITE", missedNote: "This is the sentence.", say: "say it" }}
          fx={{ duck: (on) => audioRef.current?.duck(on), hush: (on) => audioRef.current?.duck(on), tick: () => audioRef.current?.tick(), tap: () => audioRef.current?.tap() }}
          onDone={(r) => doSaid({ ok: r.ok, tryNo: r.tryNo })} />
      )}

      {over && (
        <div className="cf-over" role="dialog" aria-label={peek?.kind === "notebook" ? "The notebook" : "A closer look"}>
          <div className="cf-over-head">
            <div className="hb-lab">{peek?.kind === "notebook" ? "The detective's notebook" : peek?.kind === "suspect" ? "Suspect" : "Evidence"}</div>
            <button type="button" className="hb-tool" data-act="close" onClick={() => setPeek(null)} autoFocus={stage.tall}>Close</button>
          </div>
          <div className="cf-over-body">{over}</div>
        </div>
      )}

      {cs.phase === "podium" && cs.score && (() => {
        const sum = summary(cs);
        const skills = Object.entries(sum.skills);
        const who = suspectOf(f, f.culprit)!;
        const prizes = awards(cs);
        return (
          <div className="mg-podium">
            <div className="hb-lab">{f.title}</div>
            <h1 className="mg-t" data-lost={cs.ending === "caught" ? "false" : "true"}>{cs.ending === "caught" ? "Case closed" : "The case stays open"}</h1>
            <div className="mg-stars" role="img" aria-label={`${cs.score.stars} of 3 stars`}>{[0, 1, 2].map((i) => <Star key={i} i={i} on={i < cs.score!.stars} />)}</div>
            <p style={{ margin: 0, fontSize: u(28), textAlign: "center" }}>
              {cs.ending === "caught" ? `${solo ? "You" : "The whole class"} proved it was ${who.name}: ${cs.score.total} out of ${cs.score.of} for the report.` : `It was ${who.name}. The report scored ${cs.score.total} out of ${cs.score.of}. Next time, ${solo ? "detective" : "detectives"}!`}
            </p>
            <div className="mg-ranks">
              {standings(cs).map(({ crew: c, place }, idx) => (
                <motion.div
                  key={c.id}
                  initial={still ? false : { opacity: 0, y: 24, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ ...reward, delay: still ? 0 : stagger(idx) }}
                  className="hb-glass mg-rank"
                  style={tint(c.colour)}
                  data-place={place}
                >
                  <small>{solo ? "your gems" : place === 1 ? "Top detectives" : `Place ${place}`}</small>
                  {solo ? (
                    <GameAvatar name={named ? me : "Detective"} avatarUrl={soloAvatar} colour={c.colour} className="hb-face hb-face-lg cf-id-photo" />
                  ) : (
                    <CrewAvatarStack members={c.riders} players={p.players} colour={c.colour} max={6} />
                  )}
                  <h3 className="hb-d">{solo ? (named ? me : "Detective") : c.name}</h3>
                  <div className="hb-d hb-gems"><span style={{ display: "inline-block", width: u(34), height: u(40), verticalAlign: "middle", marginRight: u(8) }}><Gem colour={c.colour} /></span>{c.gems}</div>
                  {prizes.filter((a) => a.crew === c.id).map((a, _i, mine) => <div key={a.title} className="cf-award" data-many={mine.length > 2 ? "true" : "false"}><b>{a.title}</b>{mine.length <= 2 && <small>{a.why}</small>}</div>)}
                </motion.div>
              ))}
            </div>
            <div className="mg-report">
              <div className="hb-glass">
                <h4>The report</h4>
                <ul className={cs.score.marks.length > 3 ? "cf-two" : "cf-one"}>
                  {cs.score.marks.map((m) => <li key={m.line}><i data-t={m.right ? 1 : m.got > 0 ? 2 : 0}>{m.got} of {m.of}</i><span>{LINE_NAME[m.line]}</span></li>)}
                </ul>
              </div>
              <div className="hb-glass">
                <h4>The investigation</h4>
                <ul className={skills.length > 1 ? "cf-two" : "cf-one"}>
                  <li><i data-t="1">{sum.right} of {sum.asked}</i><span>questions right first time</span></li>
                  <li><i data-t="2">{sum.found}</i><span>pieces of evidence found{sum.given ? `, ${sum.given} from the Inspector` : ""}</span></li>
                  <li><i data-t="2">{sum.caught.length}</i><span>{sum.caught.length === 1 ? "lie caught" : "lies caught"}</span></li>
                  {skills.map(([key, v]) => <li key={key}><i data-t="2">{v.right} of {v.asked}</i><span>{SKILL_LABEL[key as Skill] ?? key}</span></li>)}
                </ul>
              </div>
            </div>
            {customBlueprint && (
              <div className="hb-glass cf-cer-debrief">
                <small>Claim · Evidence · Reasoning ({customBlueprint.topic})</small>
                <p>{customBlueprint.cerPrompt}</p>
                <b>{customBlueprint.cerFrame}</b>
              </div>
            )}
            <div className="hb-keys" role="status">{saved === "saving" ? "Saving the game..." : saved === "saved" ? (solo ? "Saved. Your teacher can see that you played." : "Saved for this class.") : saved ? saved : ""}</div>
            <button type="button" className="hb-d hb-go" style={{ width: u(420) }} data-act="close-game" onClick={p.onClose} autoFocus>CLOSE</button>
          </div>
        );
      })()}

      {paused && (
        <div className="mg-leave">
          <h2 className="mg-t" style={{ fontSize: u(80), margin: 0, color: "var(--amber)", fontWeight: 400 }}>Paused</h2>
          <button type="button" className="hb-d hb-go" style={{ width: u(420) }} onClick={() => setPaused(false)} autoFocus>GO ON</button>
          <button type="button" className="hb-tool" onClick={p.onClose}>Leave the game</button>
          {!solo && <div className="hb-keys">Teacher: <kbd>P</kbd> go on</div>}
        </div>
      )}
    </div>
  );
}

export default CaseFiles;

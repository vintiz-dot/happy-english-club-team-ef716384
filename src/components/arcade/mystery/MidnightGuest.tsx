/**
 * The Midnight Guest: the class-screen mystery (owner, 11 Dec 2026: "a murder mystery game. highly animated ...
 * make it very dramatic so if the class tries to eliminate the wrong suspect something scary happens ... have the
 * suspects pleading their case when it's down to 4 suspects. have them try to trick the students").
 *
 * The rules are src/lib/arcade/mystery/case.ts; this file is the hotel around them. The left of the screen is the
 * hall: a wall of portraits that empties by half with each clue while the guests left grow, the hotel's clock on
 * its way to midnight, the crews. The right is one card at a time: the case, a question (the arcade's own
 * QuestionGate, so questions are asked exactly as in every other game), a guest's shouted answer to trust or call
 * a trick, the clue, what the clue meant, the pleas, the ending.
 *
 * Things this screen must always do (the evidence report's rules):
 *   - a clue never ends without what it meant and why, shown and (in the classes still learning to read) said;
 *   - a wrong answer a guest pushed is never left standing: the right answer and its reason follow at once;
 *   - nothing here ranks a child: crews score, and the class reads the clues together;
 *   - the fright is by age (case.ts TONES): a giggle in the dark for the youngest, thunder and a blackout above,
 *     never anybody hurt. With calm motion asked for (prefers-reduced-motion) there is no lightning flash at all.
 *
 * Child-safe by design: the "crime" is a missing cake, a missing diamond, or a professor who is found safe.
 *
 * ONE CHILD AT HOME (owner, 11 Dec 2026: "also build for solo players"; plan.solo, a Home Mission the teacher set).
 * The same case with one detective: no crews, no teacher's keys, nothing that says "class". Every choice is a
 * button the child presses and the game itself judges (which guests go home, trust or trick, the accusation), and
 * every question still goes through QuestionGate, which has its own rules for a child alone. The hotel is the
 * small one (32 guests), and on an upright phone the hall is on top with the card under it (stageNow below).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { motion } from "framer-motion";
import { reward, stagger, useMotionLevel } from "@/components/fx/motion";
import { accuse, begin, classStars, crossExam, culpritOf, detectiveOf, fitGates, JOB_NAME, minutesLeft, proceed, release, resolve, rule, standings, start, storyFor, summary, toneFor, toneOf, type CaseState, type Clue, type Tone } from "@/lib/arcade/mystery/case";
import type { Suspect } from "@/lib/arcade/mystery/cast";
import { bandFor, type Band } from "@/lib/arcade/levels";
import { classLevel } from "@/lib/speakGames/level";
import { groupName, groupShort } from "@/lib/arcade/mystery/clues";
import { SKILL_LABEL, type Skill } from "@/lib/arcade/types";
import { parseCustomConfig } from "@/lib/arcade/customTemplate";
import type { ModeProps, ModeSummary } from "../modes/mode";
import { QuestionGate } from "../QuestionGate";
import { shownAnswer } from "../QuestionPanel";
import { CrewAvatarStack, GameAvatar, lookupPlayerAvatar } from "../GameAvatar";
import { Gem, tint } from "../HudBits";
import { Portrait, PortraitDefs, type Mood } from "./Portrait";
import { MysteryAudio, type SoundMode } from "./sound";
import { hush, speak, wait } from "./voices";
import { ClueVideoPlayer } from "./ClueVideoPlayer";
import { TraitIcon, traitTag } from "./ClueVisuals";
import "../hush.css";
import "./midnight.css";

// ------------------------------------------------------------------ where each portrait hangs

const WALL = { x: 40, y: 150, w: 1250, h: 790 };
const RATIO = 100 / 130;

interface Spot { x: number; y: number; w: number; h: number }

interface Wall { x: number; y: number; w: number; h: number }
/** The screen as the hall sees it. `tall`: an upright phone or tablet, the hall on top and the card under it. */
interface Stage { tall: boolean; px: number; wall: Wall }
const WIDE: Stage = { tall: false, px: 0, wall: WALL };
/** Where the card begins on a tall screen, as a share of its height (midnight.css uses the same figure). */
const TALL_CARD = 0.44;
function stageNow(): Stage {
  if (typeof window === "undefined") return WIDE;
  const W = window.innerWidth, H = window.innerHeight;
  if (!(W > 0 && H > 0) || W > H) return WIDE;
  // one unit: 625 of them across a phone, and never fewer than 1352 down, so a squarer tablet keeps room for both
  const px = Math.min(W * 0.0016, H * 0.00074);
  const w = W / px, h = H / px;
  return { tall: true, px, wall: { x: 14, y: 142, w: w - 28, h: Math.max(200, h * TALL_CARD - 142 - 98) } };
}

/** The wall for `n` guests: as big as they can be. Four or fewer stand in one row, with room above for speech. */
function layout(n: number, wall: Wall, tall = false): Spot[] {
  if (n <= 0) return [];
  const top = n <= 4 ? (tall ? 120 : 200) : 0;
  const plate = n <= 8 ? (tall ? 60 : 62) : 0;
  let best = { cols: n, w: 0 };
  for (let cols = 1; cols <= n; cols++) {
    if (n <= 4 && cols !== n) continue;
    const rows = Math.ceil(n / cols);
    const gap = n > 64 ? 5 : n > 16 ? 9 : tall ? 14 : 22;
    const w = Math.min(wall.w / cols - gap, ((wall.h - top) / rows - gap - plate) * RATIO);
    if (w > best.w) best = { cols, w };
  }
  const { cols, w } = best;
  const rows = Math.ceil(n / cols);
  const h = w / RATIO;
  const cw = wall.w / cols, ch = (wall.h - top) / rows;
  return Array.from({ length: n }, (_, i) => {
    const r = Math.floor(i / cols), c = i % cols;
    const inRow = r === rows - 1 ? n - cols * (rows - 1) : cols;
    const shift = ((cols - inRow) * cw) / 2;
    return { x: wall.x + shift + c * cw + (cw - w) / 2, y: wall.y + top + r * ch + (ch - plate - h) / 2, w, h };
  });
}

const u = (n: number) => `calc(var(--u) * ${Math.round(n * 100) / 100})`;

// ------------------------------------------------------------------ small drawn pieces

const Padlock = ({ s }: { s: "shut" | "now" | "open" | "forced" }) => (
  <svg className="mg-lock" viewBox="0 0 40 48" data-s={s === "forced" ? "open" : s} aria-hidden="true">
    <path className="mg-shackle" d="M11 22v-7a9 9 0 0 1 18 0v7" fill="none" stroke={s === "forced" ? "#d97757" : "#e3be74"} strokeWidth="5" strokeLinecap="round" />
    <rect x="5" y="20" width="30" height="24" rx="6" fill={s === "open" ? "#3f9e68" : s === "forced" ? "#9e2b22" : s === "now" ? "#e5b24d" : "#78582a"} stroke="#362009" strokeWidth="2" />
    <circle cx="20" cy="29.500" r="3.400" fill="#231307" /><path d="M18.300 31h3.400l1 7.500h-5.400Z" fill="#231307" />
  </svg>
);

const BrassKeyhole = () => (
  <svg className="mg-keyhole-icon" viewBox="0 0 36 46" aria-hidden="true">
    <ellipse cx="18" cy="23" rx="15" ry="20" fill="#d8a448" stroke="#4a2c0a" strokeWidth="2.500" />
    <ellipse cx="18" cy="23" rx="11.500" ry="16" fill="none" stroke="#fbe6b4" strokeWidth="1.200" opacity="0.7" />
    <circle cx="18" cy="9" r="1.600" fill="#4a2c0a" />
    <circle cx="18" cy="37" r="1.600" fill="#4a2c0a" />
    <circle cx="18" cy="19" r="4.400" fill="#201006" />
    <path d="M15.600 21.500h4.800l1.800 10.500h-8.400Z" fill="#201006" />
  </svg>
);

const WaxSeal = () => (
  <svg className="mg-wax-seal" viewBox="0 0 48 48" aria-hidden="true">
    <path d="M24 3c4 0 6 2.5 9.5 3.5S40 7 42 10.5s1 6.5 2.5 9.5S46 26 44 29.5s-1.5 6.5-4 9-6 2-9.5 3.5S27 45 24 45s-5-1.5-8.5-3-7-1-9.5-3.5-2-5.5-4-9 .5-6.5 2-9.5.5-6 2.5-9.5 5-3 8.5-4S20 3 24 3Z" fill="#a82018" stroke="#5e0d08" strokeWidth="1.800" />
    <circle cx="24" cy="24" r="13.500" fill="#8f1811" stroke="#e8907e" strokeWidth="1.400" />
    <circle cx="21" cy="24" r="3.600" fill="none" stroke="#ffd8c4" strokeWidth="2" />
    <path d="M24.600 24H32m-2.500 0v3.200M32 24v2.600" stroke="#ffd8c4" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

function ManorLedgerTabs({ phase, accuse }: { phase: CaseState["phase"]; accuse?: boolean }) {
  const step = phase === "brief" ? 0 : phase === "lock" || phase === "echo" ? 1 : phase === "unmask" || phase === "escape" || accuse ? 3 : 2;
  const items = ["I · Ledger", "II · Keyhole", "III · Wax Clue", "IV · Unmask"];
  return (
    <div className="mg-ledger-tabs" aria-hidden="true">
      {items.map((label, idx) => (
        <span key={label} className="mg-ledger-tab" data-on={step === idx ? "true" : "false"}>{label}</span>
      ))}
    </div>
  );
}

const Lantern = () => (
  <svg viewBox="0 0 40 40" aria-hidden="true">
    <path d="M20 4v5M14 9h12l3 5H11Z" stroke="#3a2710" strokeWidth="2.500" fill="#3a2710" strokeLinejoin="round" />
    <rect x="12" y="14" width="16" height="18" rx="3" fill="#fff3c4" stroke="#3a2710" strokeWidth="2.500" />
    <path d="M20 29c-4-2-3-7 0-10 3 3 4 8 0 10Z" fill="#ff8a2a" />
    <rect x="10" y="31" width="20" height="5" rx="2" fill="#3a2710" />
  </svg>
);

const Star = ({ on, i }: { on: boolean; i: number }) => (
  <svg viewBox="0 0 40 40" style={{ animationDelay: `${0.3 + i * 0.25}s` }} aria-hidden="true">
    <path d="M20 3l5.300 10.700 11.800 1.700-8.500 8.300 2 11.700L20 29.900 9.400 35.400l2-11.700-8.500-8.300 11.800-1.700Z" fill={on ? "#ffcf7a" : "rgba(255,255,255,.14)"} stroke={on ? "#fff3c4" : "rgba(255,255,255,.25)"} strokeWidth="1.500" />
  </svg>
);

function ClockFace({ left, strike }: { left: number; strike: boolean }) {
  // twelve minutes to midnight at the start; the hand reaches the top when the culprit gets away
  const angle = -left * 30;
  return (
    <div className="mg-clock" data-strike={strike ? "true" : "false"} data-late={left <= 3 ? "true" : "false"} role="img" aria-label={`${left} minutes to midnight`}>
      <svg viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="47" fill="#3a2710" />
        <circle cx="50" cy="50" r="42" fill="#d8a94a" />
        <circle className="mg-face" cx="50" cy="50" r="37" fill="#1b1430" />
        {Array.from({ length: 12 }, (_, i) => <rect key={i} x="49" y="16" width="2" height={i % 3 === 0 ? 8 : 4} fill="#f3e6c4" transform={`rotate(${i * 30} 50 50)`} />)}
        <path d="M50 14 46 22h8Z" fill="#ff5a4d" />
        <rect x="48.500" y="50" width="3" height="20" rx="1.500" fill="#f3e6c4" transform="rotate(180 50 50)" opacity=".55" />
        <g className="mg-hand" style={{ transform: `rotate(${angle}deg)` }}><rect x="48" y="20" width="4" height="32" rx="2" fill="#ffcf7a" /></g>
        <circle cx="50" cy="50" r="4" fill="#ffcf7a" />
      </svg>
      <small>{left <= 0 ? "midnight" : `${left} min to 12`}</small>
    </div>
  );
}

const Figure = () => (
  <svg className="mg-shadow" viewBox="0 0 310 510" aria-hidden="true">
    <path fill="#020108" d="M150 20c26 0 46 10 52 34h34c8 0 12 8 6 13-22 12-56 17-92 17s-70-5-92-17c-6-5-2-13 6-13h34c6-24 26-34 52-34Zm-34 74h68c6 22 6 40-4 54 44 12 80 40 96 96l34 150c4 18-18 26-26 10l-40-96v198H56V312l-40 96c-8 16-30 8-26-10l34-150c16-56 52-84 96-96-10-14-10-32-4-54Z" />
  </svg>
);

/** A sentence with its deciding words lit. */
function Lit({ text, words }: { text: string; words: string[] }) {
  if (!words.length) return <>{text}</>;
  const parts: (string | JSX.Element)[] = [];
  let rest = text, k = 0;
  while (rest) {
    let at = -1, hit = "";
    for (const w of words) { const i = rest.indexOf(w); if (i >= 0 && (at < 0 || i < at)) { at = i; hit = w; } }
    if (at < 0) { parts.push(rest); break; }
    if (at > 0) parts.push(rest.slice(0, at));
    parts.push(<mark key={k++}>{hit}</mark>);
    rest = rest.slice(at + hit.length);
  }
  return <>{parts}</>;
}

type Light = "on" | "dim" | "out" | "flicker";
interface Says { by: number | "inspector"; text: string }

export function MidnightGuest(p: ModeProps) {
  const still = useMotionLevel() !== "full";
  const seedRef = useRef(p.seed ?? Math.floor(Math.random() * 1e9) + 1);
  const fresh = useCallback((tone: Tone | null): CaseState => {
    const f = fitGates(p.questions.length, p.gates, p.plan.band, !!p.plan.solo);
    return start({ players: p.players, crews: p.crews, questions: p.questions, plan: p.plan, seed: seedRef.current, size: f.size, locks: f.locks, tone });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [cs, setCs] = useState<CaseState>(() => fresh(null));
  /** one child at home: no crews, no teacher, the child presses everything */
  const solo = !!p.plan.solo;
  const customCfg = useMemo(() => parseCustomConfig(p.custom), [p.custom]);
  const customMaskedLabels = useMemo(
    () =>
      customCfg?.mysteryClues?.length
        ? customCfg.mysteryClues.slice(0, 4).map((item) => `${item.trait.toUpperCase()} · MASKED`)
        : undefined,
    [customCfg],
  );
  const me = (p.players[0]?.name ?? "").trim();
  const named = solo && !!me && me.toLowerCase() !== "you";
  const [stage, setStage] = useState<Stage>(stageNow);
  useEffect(() => {
    const on = () => setStage((cur) => { const now = stageNow(); return now.tall === cur.tall && now.px === cur.px && now.wall.w === cur.wall.w && now.wall.h === cur.wall.h ? cur : now; });
    window.addEventListener("resize", on);
    window.addEventListener("orientationchange", on);
    return () => { window.removeEventListener("resize", on); window.removeEventListener("orientationchange", on); };
  }, []);
  // The murder story (owner, 11 Dec 2026: "Real murder, oldest classes only") is offered only to a class whose OWN
  // level is in the two top bands, whatever level the teacher set for this game. undefined: still finding out.
  const [ownBand, setOwnBand] = useState<Band | null | undefined>(() => (p.plan.band >= 2 ? undefined : null));
  const csRef = useRef(cs);
  csRef.current = cs;
  const set = useCallback((next: CaseState) => { if (next !== csRef.current) { phaseAt.current = Date.now(); csRef.current = next; setCs(next); } }, []);

  // the class's own level, read once before the case is told; anything unknown or slow counts as a young class
  useEffect(() => {
    if (ownBand !== undefined) return;
    let live = true;
    const done = (b: Band | null) => {
      if (!live) return;
      live = false;
      setOwnBand(b);
      const story = storyFor(p.plan.band, b);
      if (csRef.current.phase === "brief" && story !== csRef.current.tone) set(fresh(story));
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
  const mayMurder = p.plan.band >= 2 && ownBand != null && ownBand >= 2;
  /** the teacher's choice on the first card, before the case opens */
  const chooseStory = useCallback((t: Tone) => {
    if (csRef.current.phase !== "brief" || csRef.current.tone === t) return;
    hush();
    set(fresh(t));
  }, [set, fresh]);

  const audioRef = useRef<MysteryAudio | null>(null);
  const seq = useRef<AbortController | null>(null);
  const phaseAt = useRef(0);
  const startedAt = useRef(0);
  const calm = useMemo(() => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches, []);

  // what the wall shows: the guests hanging now, and the ones on their way out
  const [shown, setShown] = useState<number[]>(() => cs.still);
  const [leaving, setLeaving] = useState<number[]>([]);
  const [count, setCount] = useState(cs.still.length);
  const [light, setLight] = useState<Light>("on");
  const [flash, setFlash] = useState<{ n: number; kind: "true" | "long" | "soft" }>({ n: 0, kind: "true" });
  const [eyes, setEyes] = useState(false);
  const [shadow, setShadow] = useState(0);
  const [msg, setMsg] = useState<{ text: string; level: 1 | 2 | 3 } | null>(null);
  const [says, setSays] = useState<Says | null>(null);
  const [line, setLine] = useState<string>("");
  const [moods, setMoods] = useState<Record<number, Mood>>({});
  const [lit, setLit] = useState<number[] | null>(null);
  const [striking, setStriking] = useState(false);
  const [spot, setSpot] = useState(false);
  const [stamp, setStamp] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const [ready, setReady] = useState(false);
  const [briefAt, setBriefAt] = useState(0);
  const [pleaAt, setPleaAt] = useState(-1);
  const [paused, setPaused] = useState(false);
  const [sound, setSound] = useState<SoundMode>("all");
  const [asking, setAsking] = useState(false);
  const [showClueVideo, setShowClueVideo] = useState(false);
  const [saved, setSaved] = useState<"" | "saving" | "saved" | string>("");
  const [plus, setPlus] = useState<Record<number, { n: number; k: number }>>({});

  const tone = toneOf(cs);
  const t = cs.current;
  const crew = t ? cs.crews[t.crew] : null;
  const rider = t ? detectiveOf(cs, t.rider) : null;
  const lastTurn = cs.current ?? cs.last;
  const leadTeam = lastTurn ? cs.crews[lastTurn.crew] ?? cs.crews[0] : cs.crews[0];
  const leadDetective = lastTurn ? detectiveOf(cs, lastTurn.rider) ?? leadTeam?.riders[0] ?? null : leadTeam?.riders[0] ?? null;
  const soloPlayer = p.players[0];
  const soloAvatar = soloPlayer ? lookupPlayerAvatar(p.players, soloPlayer) : null;
  const riderAvatar = rider ? lookupPlayerAvatar(p.players, solo && soloPlayer ? soloPlayer : rider) : soloAvatar;
  const leadAvatar = solo ? soloAvatar : (leadDetective ? lookupPlayerAvatar(p.players, leadDetective) : null);
  const suspects = cs.cast.suspects;
  const spots = useMemo(() => layout(shown.length, stage.wall, stage.tall), [shown.length, stage]);
  const spotOf = useCallback((id: number): Spot | null => { const i = shown.indexOf(id); return i >= 0 ? spots[i] : null; }, [shown, spots]);

  // ------------------------------------------------------------------ sound, and leaving

  useEffect(() => {
    const audio = new MysteryAudio();
    audioRef.current = audio;
    (window as unknown as { __mgGame?: unknown }).__mgGame = { state: () => csRef.current };
    return () => {
      seq.current?.abort();
      hush();
      audio.dispose();
      audioRef.current = null;
      delete (window as unknown as { __mgGame?: unknown }).__mgGame;
    };
  }, []);

  useEffect(() => { audioRef.current?.setTension(1 - Math.log2(Math.max(2, cs.still.length)) / Math.log2(cs.size)); }, [cs.still.length, cs.size]);

  // a crew's gems going up
  const gemsBefore = useRef<number[]>(cs.crews.map((c) => c.gems));
  useEffect(() => {
    const now = cs.crews.map((c) => c.gems);
    const ups: Record<number, { n: number; k: number }> = {};
    now.forEach((g, i) => { if (g > (gemsBefore.current[i] ?? 0)) ups[i] = { n: g - gemsBefore.current[i], k: Date.now() + i }; });
    gemsBefore.current = now;
    if (Object.keys(ups).length) setPlus((cur) => ({ ...cur, ...ups }));
  }, [cs.crews]);

  // ------------------------------------------------------------------ the storm

  const bolt = useCallback((kind: "true" | "long" | "soft", size = 1) => {
    if (!calm) setFlash((f) => ({ n: f.n + 1, kind }));
    if (tone.scare === 1 && kind !== "soft") audioRef.current?.rumble(); else audioRef.current?.thunder(kind === "soft" ? 0.35 : size);
  }, [calm, tone.scare]);

  // far lightning now and then, while nobody is answering
  useEffect(() => {
    if (paused || tone.scare === 1) return;
    const id = setInterval(() => {
      const ph = csRef.current.phase;
      if ((ph === "clue" || ph === "sweep" || ph === "brief") && Math.random() < 0.5 && !seqBusy.current) bolt("soft");
    }, 17000);
    return () => clearInterval(id);
  }, [paused, tone.scare, bolt]);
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

  const inspector = useCallback(async (text: string, signal?: AbortSignal, aloud = true) => {
    setLine(text);
    if (aloud) { audioRef.current?.duck(true); await speak(text, { signal, rate: 0.95 }); audioRef.current?.duck(false); }
  }, []);

  const guestSays = useCallback(async (by: number, text: string, signal?: AbortSignal, mood: Mood = "talk") => {
    const s = csRef.current.cast.suspects[by];
    setSays({ by, text });
    setMoods((m) => ({ ...m, [by]: mood }));
    audioRef.current?.duck(true);
    await speak(text, { signal, pitch: s.voice.pitch, rate: s.voice.rate });
    audioRef.current?.duck(false);
    setMoods((m) => { const { [by]: _, ...rest } = m; return rest; });
  }, []);

  // ------------------------------------------------------------------ what each phase starts

  // the case is told
  useEffect(() => {
    if (cs.phase !== "brief" || paused || finding) return;
    const ac = scene(async (signal) => {
      setReady(false); setBriefAt(0);
      setLine(`${cs.size} guests. One of them did it.`);
      await wait(600, signal);
      for (let i = 0; i < tone.brief.length && !signal.aborted; i++) {
        setBriefAt(i + 1);
        if (i === 1) bolt("true", 0.8);
        audioRef.current?.duck(true);
        await speak(tone.brief[i], { signal, rate: 0.9 });
        audioRef.current?.duck(false);
        await wait(250, signal);
      }
      setBriefAt(9);
      setReady(true);
    });
    return () => ac.abort();
  }, [cs.phase, paused, finding, cs.tone]); // eslint-disable-line react-hooks/exhaustive-deps

  // a lock: who is up, and (final rounds) a guest shouts an answer first
  useEffect(() => {
    if (cs.phase !== "lock" || !t || paused) return;
    setLit(null);
    if (t.claim && !t.claim.ruled) {
      const claim = t.claim;
      const ac = scene(async (signal) => {
        setAsking(false);
        setLine(solo ? "Can you trust this answer?" : `${crew?.name}: can you trust this answer?`);
        await wait(500, signal);
        if (signal.aborted) return;
        setAsking(true);
        await guestSays(claim.by, `${claim.text} Trust me!`, signal);
      });
      return () => ac.abort();
    }
    setSays(null);
    const up = solo ? "" : crew?.name ?? "";
    setLine(t.claim ? (solo ? "A trick! Now set it right." : `A trick! ${up}, set it right.`) : solo ? `Clue ${cs.round} is locked. Answer to open it.` : `Clue ${cs.round} is locked. ${up}, it is your turn.`);
    return undefined;
  }, [cs.phase, t?.q.id, t?.claim?.ruled, cs.asked, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // the clue arrives
  useEffect(() => {
    if (cs.phase !== "clue" || !cs.clue || paused) return;
    const clue = cs.clue;
    const again = cs.clueTries > 0;
    setShowClueVideo(band <= 1 || again);
    const ac = scene(async (signal) => {
      setReady(false); setSays(null); setMsg(null);
      if (!again) { audioRef.current?.paper(); await wait(650, signal); }
      await inspector(again ? "Read the clue again. Look at the yellow words." : clue.accuse ? `The last clue. Who is ${tone.culprit}?` : "A clue! Read it. Who can go home?", signal, !again);
      if (signal.aborted) return;
      // the classes still learning to read hear every clue; the others read it (H says it)
      if (cs.plan.readAloud) { audioRef.current?.duck(true); await speak(clue.text, { signal, rate: 0.85 }); audioRef.current?.duck(false); }
      setReady(true);
      if (clue.heckle && !again && !signal.aborted) {
        await wait(700, signal);
        if (!signal.aborted) await guestSays(clue.heckle.by, clue.heckle.text, signal);
      }
    });
    return () => ac.abort();
  }, [cs.phase, cs.round, cs.clueTries, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // the fright
  useEffect(() => {
    if (cs.phase !== "scare" || !cs.scare || paused) return;
    // alone at home there is one detective, so the hotel does not say "detectives"
    const sc = solo ? { ...cs.scare, line: cs.scare.line.replace(/\bdetectives\b/g, "detective").replace(/\bDETECTIVES\b/g, "DETECTIVE") } : cs.scare;
    const audio = audioRef.current;
    const ac = scene(async (signal) => {
      setReady(false); setLit(null);
      const done = () => { if (!signal.aborted) set(proceed(csRef.current)); };
      const strikeClock = async () => { setStriking(true); audio?.bell(); await wait(900, signal); setStriking(false); };
      if (sc.kind === "false-alarm") {
        audio?.rumble();
        if (sc.by != null) await guestSays(sc.by, sc.line, signal, "sad");
        await strikeClock();
        setSays(null);
        return done();
      }
      if (sc.kind === "fooled" && sc.by != null) {
        setMoods((m) => ({ ...m, [sc.by!]: "smug" }));
        audio?.giggle(sc.level > 1);
        if (sc.level > 1) { bolt("true", 0.7); setLight("flicker"); }
        await guestSays(sc.by, sc.line, signal, "smug");
        await strikeClock();
        setLight("on"); setSays(null);
        return done();
      }
      // the class sent the wrong guests home, or pointed at the wrong one
      setSays(null);
      if (sc.level === 1) {
        audio?.rumble(); audio?.sting(1);
        setLight("dim"); setEyes(true);
        await wait(500, signal);
        audio?.giggle();
        setMsg({ text: sc.line, level: 1 });
        audio?.duck(true); await speak(sc.line, { signal, pitch: 1.5, rate: 1 }); audio?.duck(false);
        await wait(1300, signal);
        audio?.giggle();
      } else {
        audio?.sting(sc.level);
        setLight("flicker");
        await wait(350, signal);
        bolt("true", 1);
        await wait(420, signal);
        setLight("out"); setEyes(true);
        if (sc.level === 3) audio?.heart(4);
        await wait(900, signal);
        setMsg({ text: sc.line, level: sc.level });
        audio?.duck(true); await speak(sc.line, { signal, pitch: 0.5, rate: 0.75 }); audio?.duck(false);
        await wait(sc.level === 3 ? 900 : 1500, signal);
        if (sc.level === 3 && !signal.aborted) {
          bolt("long", 1); audio?.whoosh();
          if (!calm) setShadow((n) => n + 1);
          await wait(650, signal);
          audio?.bang();
          await wait(800, signal);
        }
      }
      setMsg(null); setEyes(false);
      setLight(sc.level === 1 ? "on" : "flicker");
      await strikeClock();
      setLight("on");
      if (sc.kind === "wrong-accuse" && sc.by != null && sc.level < 3) { await guestSays(sc.by, "It wasn't me!", signal, "sad"); setSays(null); }
      await inspector(sc.level === 1 ? "Oops! Not those friends. Look again!" : "Stop! Nobody leaves. The clock has moved.", signal);
      done();
    });
    return () => { ac.abort(); setMsg(null); setEyes(false); setLight("on"); setStriking(false); };
  }, [cs.phase, cs.scare?.kind, cs.strikes, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // the innocent go home
  useEffect(() => {
    if (cs.phase !== "sweep" || !cs.sweep) return;
    const sw = cs.sweep;
    const audio = audioRef.current;
    const ac = scene(async (signal) => {
      setReady(false); setSays(null); setLit(null);
      if (!sw.forced) audio?.good();
      setLeaving(sw.gone);
      const moodsOut: Record<number, Mood> = {};
      for (const id of sw.gone) moodsOut[id] = "happy";
      setMoods(moodsOut);
      // the count runs down as they go
      const from = csRef.current.still.length + sw.gone.length, to = csRef.current.still.length;
      const steps = Math.min(sw.gone.length, 16);
      for (let i = 1; i <= steps && !signal.aborted; i++) {
        audio?.leave(i, steps);
        setCount(Math.round(from - ((from - to) * i) / steps));
        await wait(Math.max(45, 900 / steps), signal);
      }
      setCount(to);
      await wait(900, signal);
      audio?.door();
      setShown(csRef.current.still);
      setLeaving([]);
      setMoods({});
      await inspector(sw.forced ? "I will read this one for you. Look." : to === 1 ? "Only one guest is left!" : `${sw.gone.length === 1 ? "One guest goes" : `${sw.gone.length} guests go`} home. ${to} left.`, signal, false);
      if (cs.plan.readAloud && cs.clue && !signal.aborted) { audio?.duck(true); await speak(cs.clue.explain, { signal, rate: 0.9 }); audio?.duck(false); }
      setReady(true);
    });
    return () => { ac.abort(); setShown(csRef.current.still); setLeaving([]); setCount(csRef.current.still.length); };
  }, [cs.phase, cs.round]); // eslint-disable-line react-hooks/exhaustive-deps

  // the last four plead
  useEffect(() => {
    if (cs.phase !== "pleas" || !cs.pleas || paused) return;
    const pleas = cs.pleas;
    const ac = scene(async (signal) => {
      setReady(false); setPleaAt(-1);
      audioRef.current?.sting(tone.scare);
      await inspector("Four guests are left. Listen to them. But be careful...", signal);
      for (let i = 0; i < pleas.length && !signal.aborted; i++) {
        setPleaAt(i);
        await guestSays(pleas[i].by, pleas[i].text, signal);
        await wait(250, signal);
      }
      setSays(null);
      setPleaAt(9);
      await inspector("From now on THEY shout the answers. Some are true. Some are tricks!", signal);
      setReady(true);
    });
    return () => ac.abort();
  }, [cs.phase, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // caught
  useEffect(() => {
    if (cs.phase !== "unmask" || paused) return;
    const who = culpritOf(cs);
    const audio = audioRef.current;
    const ac = scene(async (signal) => {
      setReady(false); setSays(null);
      setSpot(true);
      setLine(`${tone.culprit.charAt(0).toUpperCase() + tone.culprit.slice(1)} is...`);
      audio?.roll(1.7);
      await wait(1800, signal);
      audio?.stamp(); audio?.win();
      setStamp("CAUGHT!");
      setMoods({ [who.id]: "shock" });
      setLine(`${who.name}, ${JOB_NAME[who.job]}!`);
      await wait(1500, signal);
      await guestSays(who.id, tone.confession, signal, "talk");
      setMoods({ [who.id]: "sad" });
      setSays(null);
      await inspector(tone.caught, signal);
      setReady(true);
    });
    return () => ac.abort();
  }, [cs.phase, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // midnight: the culprit gets away
  useEffect(() => {
    if (cs.phase !== "escape" || paused) return;
    const audio = audioRef.current;
    const ac = scene(async (signal) => {
      setReady(false); setSays(null); setLit(null);
      setLine("The clock strikes twelve...");
      for (let i = 0; i < 3 && !signal.aborted; i++) { setStriking(true); audio?.bell(); await wait(800, signal); setStriking(false); await wait(150, signal); }
      setLight("out"); setEyes(true);
      await wait(700, signal);
      audio?.bang(); bolt("long", 1); audio?.whoosh();
      if (!calm && tone.scare > 1) setShadow((n) => n + 1);
      await wait(1300, signal);
      setEyes(false); setGone(true);
      setLight("flicker");
      audio?.lose();
      await wait(700, signal);
      setLight("on");
      await inspector(tone.escaped, signal);
      setReady(true);
    });
    return () => { ac.abort(); setLight("on"); setEyes(false); setStriking(false); };
  }, [cs.phase, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // the podium: keep the game
  useEffect(() => {
    if (cs.phase !== "podium") return;
    seq.current?.abort();
    hush();
    setSpot(false); setSays(null);
    if (cs.ending === "caught") audioRef.current?.win();
    if (p.onSave && saved === "") {
      setSaved("saving");
      p.onSave(summary(cs) as unknown as ModeSummary, Math.round((Date.now() - (startedAt.current || Date.now())) / 1000)).then(() => setSaved("saved"), (e: unknown) => setSaved(e instanceof Error ? e.message : "The game could not be saved."));
    }
  }, [cs.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (paused) { seq.current?.abort(); hush(); } }, [paused]);

  // ------------------------------------------------------------------ moves

  const go = useCallback(() => {
    const s = csRef.current;
    if (s.phase !== "brief" || findingRef.current) return;
    audioRef.current?.start();
    setSound(audioRef.current?.mode ?? "all");
    startedAt.current = Date.now();
    seq.current?.abort(); hush();
    set(begin(s));
  }, [set]);

  const next = useCallback(() => {
    const s = csRef.current;
    if (s.phase === "brief") { go(); return; }
    if (s.phase !== "echo" && s.phase !== "sweep" && s.phase !== "pleas" && s.phase !== "unmask" && s.phase !== "escape") return;
    seq.current?.abort(); hush();
    if (s.phase === "sweep") { setShown(s.still); setLeaving([]); setCount(s.still.length); setMoods({}); }
    setSays(null); setStamp(null); setSpot(false);
    set(proceed(s));
  }, [go, set]);

  const decide = useCallback((verdict: "trust" | "trick") => {
    const s = csRef.current;
    if (s.phase !== "lock" || !s.current?.claim || s.current.claim.ruled) return;
    seq.current?.abort(); hush();
    audioRef.current?.tap();
    const after = rule(s, verdict);
    if (after.current?.claim?.ruled === "trick" && after.phase === "lock") { audioRef.current?.good(); setSays(null); }
    set(after);
  }, [set]);

  const send = useCallback((value: boolean) => {
    const s = csRef.current;
    if (s.phase !== "clue" || !s.clue || s.clue.accuse) return;
    seq.current?.abort(); hush();
    audioRef.current?.tap();
    set(release(s, value));
  }, [set]);

  const point = useCallback((id: number) => {
    const s = csRef.current;
    if (s.phase !== "clue" || !s.clue?.accuse) return;
    seq.current?.abort(); hush();
    audioRef.current?.tap();
    set(accuse(s, id));
  }, [set]);

  const hear = useCallback(() => {
    const s = csRef.current;
    if (s.phase !== "clue" || !s.clue) return;
    audioRef.current?.duck(true);
    void speak(s.clue.text, { rate: 0.85 }).then(() => audioRef.current?.duck(false));
  }, []);

  // a lock that ends: the padlock, or the clock
  const gateDone = useCallback((r: { ok: boolean; tryNo: number; together: boolean; by: "say" | "tap" | "type" | "build"; teacher: boolean; skipped: boolean }) => {
    const before = csRef.current;
    const after = resolve(before, r);
    if (after.strikes > before.strikes) {
      audioRef.current?.forced();
      setStriking(true);
      setTimeout(() => { audioRef.current?.bell(); }, 250);
      setTimeout(() => setStriking(false), 1100);
      if (!calm && toneOf(before).scare > 1) { setLight("flicker"); setTimeout(() => setLight("on"), 750); }
    } else if (r.ok) audioRef.current?.unlock();
    set(after);
  }, [set, calm]);

  // the teacher's keys (the question card has its own while it is open)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const inField = (e.target as HTMLElement | null)?.tagName === "INPUT";
      if (inField || e.metaKey || e.ctrlKey || e.altKey) return;
      if (k === "p") { setPaused((v) => !v); return; }
      if (k === "m") { setSound(audioRef.current?.nextMode() ?? "all"); return; }
      if (paused) return;
      const s = csRef.current;
      if (Date.now() - phaseAt.current < 350) return;
      const space = k === " " || k === "enter" || k === "arrowright";
      const gateOpen = s.phase === "lock" && !(s.current?.claim && !s.current.claim.ruled);
      if (gateOpen) return;
      if (space) e.preventDefault();
      if (s.phase === "lock") { if (k === "1") decide("trust"); else if (k === "2") decide("trick"); return; }
      if (s.phase === "clue" && s.clue) {
        if (k === "h") hear();
        else if (k === "1" || k === "2") { if (s.clue.accuse) point(s.still[Number(k) - 1]); else send(s.clue.groups[Number(k) - 1].value); }
        return;
      }
      if (space) next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paused, decide, send, point, hear, next]);

  // ------------------------------------------------------------------ the screen

  const few = shown.length <= 32;
  const big = shown.length <= 8;
  const culprit = culpritOf(cs);
  const band = cs.plan.band;
  const clue: Clue | null = cs.clue;
  const showClue = cs.phase === "clue" && clue;
  const gateOpen = cs.phase === "lock" && t && !(t.claim && !t.claim.ruled);
  const claimOpen = cs.phase === "lock" && t?.claim && !t.claim.ruled;
  const speaker = says && says.by !== "inspector" ? spotOf(says.by) : null;
  const left = minutesLeft(cs);
  const who = culprit;
  const locks = Array.from({ length: cs.locks }, (_, i) => i);

  const moodOf = (id: number): Mood => moods[id] ?? (shown.length <= 4 && cs.phase !== "podium" ? "nervous" : "calm");

  const bubble = (() => {
    if (!says || says.by === "inspector" || !speaker) return null;
    const s = suspects[says.by];
    if (shown.length > 4) return null;
    const wl = stage.wall;
    const w = Math.min(620, wl.w, Math.max(380, says.text.length * 13));
    const cx = speaker.x + speaker.w / 2;
    const x = Math.max(wl.x, Math.min(wl.x + wl.w - w, cx - w / 2));
    return (
      <div className="mg-bubble" data-long={says.text.length > 70 ? "true" : "false"} style={{ left: u(x), bottom: `calc(100% - ${u(speaker.y - (stage.tall ? 16 : 26))})`, width: u(w), ["--tail" as string]: `${Math.round(((cx - x) / w) * 100)}%` } as CSSProperties}>
        <b>{s.name}, {JOB_NAME[s.job]}</b>
        “{says.text}”
      </div>
    );
  })();

  const faces = (ids: number[], n = 3) => (
    <div className="mg-faces">{ids.slice(0, n).map((id) => <div key={id}><Portrait s={suspects[id]} /></div>)}</div>
  );

  return (
    <div className="hb-root mg-root" role="application" aria-label="The Midnight Guest" data-light={light} data-spot={spot ? "true" : "false"} data-tone={cs.tone} data-phase={cs.phase} data-solo={solo ? "true" : "false"} data-tall={stage.tall ? "true" : "false"}
      style={stage.tall ? ({ ["--u" as string]: `${stage.px}px` } as CSSProperties) : undefined}>
      <PortraitDefs />
      <div className="mg-hall" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => <i key={i} className="mg-mote" style={{ left: `${6 + ((i * 53) % 62)}%`, top: `${30 + ((i * 37) % 55)}%`, animationDelay: `${-i * 1.3}s` }} />)}
      </div>

      {/* the wall */}
      <div className="mg-wall" data-few={few ? "true" : "false"} data-n={shown.length}>
        {shown.map((id, i) => {
          const sp = spots[i];
          const s = suspects[id];
          const out = leaving.includes(id);
          const isCulpritGone = gone && id === who.id;
          return (
            <div key={id} className="mg-cell" data-leaving={out ? "true" : "false"} data-dim={lit && !lit.includes(id) && !out ? "true" : "false"} data-lit={(says?.by === id) || (stamp && id === who.id) ? "true" : "false"}
              data-speaking={says?.by === id ? "true" : "false"} data-empty={isCulpritGone ? "true" : "false"}
              style={{ left: u(sp.x), top: u(sp.y), width: u(sp.w), height: u(sp.h), ["--i" as string]: i % 24, ["--o" as string]: out ? Math.round((leaving.indexOf(id) / Math.max(1, leaving.length)) * 800) : 0, ["--tilt" as string]: id % 2 ? 1 : -1, ["--b" as string]: (id * 617) % 5000 } as CSSProperties}>
              <div className="mg-hang">
                <Portrait s={s} mood={moodOf(id)} />
                {out && <svg className="mg-tickmark" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="#2fb36a" stroke="#eafff2" strokeWidth="3" /><path d="M11 21l6 6 12-13" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                {stamp && id === who.id && <div className="mg-stampword mg-t">{stamp}</div>}
              </div>
              {big && !out && <div className="mg-plate hb-name" data-small={shown.length > 4 ? "true" : "false"}>{isCulpritGone ? "Gone!" : s.name}<small>{JOB_NAME[s.job]}</small></div>}
            </div>
          );
        })}
      </div>
      {bubble}

      {/* crews, the count, the clock */}
      <div className="mg-top">
        {cs.crews.map((c) => {
          const isActive = crew?.id === c.id && cs.phase === "lock";
          return (
            <div key={c.id} className="mg-crew" style={tint(c.colour)} data-on={isActive ? "true" : "false"}>
              {solo ? (
                <GameAvatar name={named ? me : "Detective"} avatarUrl={soloAvatar} colour={c.colour} className="hb-face hb-face-xs mg-face-medallion" />
              ) : isActive && rider && !rider.id.startsWith("crew-") ? (
                <GameAvatar name={rider.name} avatarUrl={riderAvatar} colour={c.colour} className="hb-face hb-face-xs mg-face-medallion" />
              ) : (
                <i />
              )}
              <b>{solo ? (named ? me : "Your gems") : c.name}</b><span className="hb-d">{c.gems}</span>
              {plus[c.id] && <em key={plus[c.id].k}>+{plus[c.id].n}</em>}
            </div>
          );
        })}
        <div className="mg-count" data-bump={leaving.length ? "true" : "false"} aria-live="polite">
          <BrassKeyhole />
          <div className="mg-count-copy">
            <span className="mg-t">{count}</span>
            <small>{count === 1 ? "guest left" : "guests left"}</small>
          </div>
        </div>
        <ClockFace left={left} strike={striking} />
      </div>

      {/* the Inspector's line, this clue's locks, the tools */}
      <div className="mg-foot">
        <div className="mg-badge" aria-hidden="true"><Lantern /></div>
        <div className="mg-line" role="status"><b>Inspector Wick</b><span key={line}>{line}</span></div>
        {(cs.phase === "lock" || cs.phase === "echo" || cs.phase === "clue") && cs.round > 0 && (
          <div className="mg-locks" aria-label={`Clue ${cs.round}: ${cs.lock} of ${cs.locks} locks open`}>
            <small>Clue {cs.round}/{cs.rounds}</small>
            {locks.map((i) => <Padlock key={i} s={i < cs.lock || cs.phase === "clue" ? "open" : i === cs.lock ? "now" : "shut"} />)}
          </div>
        )}
        <div className="mg-tools">
          <button type="button" className="hb-tool" onClick={() => setPaused(true)} aria-label="Pause (P)">Pause</button>
          <button type="button" className="hb-tool" onClick={() => setSound(audioRef.current?.nextMode() ?? "all")} aria-label="Sound (M)">{sound === "all" ? "Sound: all" : sound === "effects" ? "Sound: effects" : "Sound: off"}</button>
        </div>
      </div>

      <div className="mg-shade" aria-hidden="true" />
      <div className="mg-dark" aria-hidden="true" />
      <div className="mg-spot" aria-hidden="true" style={(() => { const sp = spotOf(who.id); return sp ? ({ ["--sx" as string]: u(sp.x + sp.w / 2), ["--sy" as string]: u(sp.y + sp.h / 2) } as CSSProperties) : undefined; })()} />
      {eyes && (
        <div className="mg-eyes-dark" data-cute={tone.scare === 1 ? "true" : "false"} aria-hidden="true">
          {shown.map((id, i) => (tone.scare === 1 && i % Math.max(1, Math.floor(shown.length / 7)) !== 0 ? null : (
            <i key={id} style={{ left: u(spots[i].x + spots[i].w / 2), top: u(spots[i].y + spots[i].h * 0.41), ["--w" as string]: u(spots[i].w), ["--b" as string]: (id * 331) % 1900 } as CSSProperties} />
          )))}
        </div>
      )}
      <div key={flash.n} className="mg-flash" data-on={flash.n ? flash.kind : "false"} aria-hidden="true" />
      {shadow > 0 && <Figure key={shadow} />}
      {msg && <div className={`mg-msg ${msg.level === 1 ? "" : "mg-type"}`} data-level={msg.level} role="alert">{msg.text}</div>}

      {/* ---------------------------------------------------------------- the card on the right */}

      {cs.phase === "brief" && (
        <div className="hb-glass hb-panel mg-card mg-brief">
          <ManorLedgerTabs phase={cs.phase} />
          <div className="hb-lab">Hotel Midnight · {p.title}</div>
          <h2 className="mg-t" data-big="true">{customCfg?.setup.gameTitle || "The Midnight Guest"}</h2>
          <h2 className="mg-t">{finding ? "Opening the case file..." : tone.title}</h2>
          {solo ? (
            <div className="mg-turn-banner" style={tint(cs.crews[0]?.colour ?? "#d8a448")}>
              <GameAvatar name={named ? me : "Detective"} avatarUrl={soloAvatar} colour={cs.crews[0]?.colour} className="hb-face hb-face-sm mg-face-medallion" />
              <div className="mg-turn-banner-copy">
                <b className="hb-name">{named ? me : "Detective"}</b>
                <small>Guest Ledger · Detective on duty</small>
              </div>
            </div>
          ) : (
            <div className="mg-brief-roster">
              {cs.crews.map((team) => (
                <div key={team.id} className="mg-brief-team" style={tint(team.colour)}>
                  <small>{solo ? "Detective" : team.name}</small>
                  <CrewAvatarStack members={team.riders} players={p.players} colour={team.colour} max={4} />
                </div>
              ))}
            </div>
          )}
          <div className="hb-rule" />
          {!finding && tone.brief.slice(0, briefAt).map((b) => <p key={b}>{b}</p>)}
          {!finding && briefAt >= 9 && <p data-soft="true">Answer the questions to open each clue. Read the clue. Send the innocent guests home. Catch {tone.culprit} before midnight!</p>}
          {!finding && (
            <ClueVideoPlayer
              clip={{
                kind: "midnight-howto",
                props: {
                  solo,
                  gameKind: "midnight",
                  isMurder: cs.tone === "murder",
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
          <div className="hb-grow">
            {mayMurder && (
              <div className="mg-story" role="group" aria-label={solo ? "The story" : "The story for this class"}>
                <small>{solo ? "The story" : "Teacher: the story"}</small>
                <button type="button" className="hb-tool" aria-pressed={cs.tone === "murder"} onClick={() => chooseStory("murder")}>A murder</button>
                <button type="button" className="hb-tool" aria-pressed={cs.tone !== "murder"} onClick={() => chooseStory(toneFor(p.plan.band))}>Nobody is hurt</button>
              </div>
            )}
            <button type="button" className="hb-d hb-go" onClick={go} disabled={finding} autoFocus>OPEN THE CASE</button>
            {!solo && <div className="hb-keys" style={{ marginTop: u(10) }}>Teacher: <kbd>Space</kbd> start · <kbd>P</kbd> pause · <kbd>M</kbd> sound</div>}
            <button type="button" className="hb-tool" style={{ marginTop: u(12), width: "100%" }} onClick={p.onClose}>Leave</button>
          </div>
        </div>
      )}

      {gateOpen && t && crew && rider && (
        <QuestionGate key={`${t.q.id}-${cs.asked}`} q={t.q} set={cs.questions} plan={cs.plan} answers={p.answers} ear={p.ear} paused={paused}
          who={{ id: solo ? (soloPlayer?.id ?? rider.id) : rider.id, name: solo && !named ? "Detective" : rider.name, group: solo ? "Detective" : crew.name, colour: crew.colour, avatarUrl: riderAvatar }}
          label={t.claim ? "Set it right" : `Clue ${cs.round} · lock ${cs.lock + 1} of ${cs.locks}`}
          words={t.claim ? { right: "TRICK BEATEN!", missed: "THE LOCK IS FORCED", missedNote: "Listen to the answer. The clock moves.", say: "say it right" } : { right: "LOCK OPEN!", together: "TOGETHER!", missed: "THE LOCK IS FORCED", missedNote: "Listen to the answer. The clock moves.", say: "say it to open it" }}
          fx={{ duck: (on) => audioRef.current?.duck(on), hush: (on) => audioRef.current?.duck(on), tick: () => audioRef.current?.tick(), tap: () => audioRef.current?.tap() }}
          onDone={gateDone} />
      )}

      {claimOpen && t?.claim && crew && rider && (
        <div className="hb-glass hb-panel mg-card" style={tint(crew.colour)}>
          <ManorLedgerTabs phase={cs.phase} />
          <div className="hb-who">
            <GameAvatar name={solo && !named ? "Detective" : rider.name} avatarUrl={riderAvatar} colour={crew.colour} className="hb-face mg-face-medallion" />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="hb-name hb-who-name">{solo && !named ? "Detective" : rider.name}</div>
              <div className="hb-who-crew">{solo ? "Detective" : crew.name} · trust or trick?</div>
            </div>
          </div>
          <div className="hb-rule" />
          {t.q.picture && <img className="hb-pic" src={t.q.picture} alt="" />}
          <div>
            <div className="hb-lab">The question{t.q.type === "fix" ? " · fix it" : ""}</div>
            <div className="hb-d mg-ask" data-long={t.q.q.length > 60 ? "true" : "false"}>{t.q.q}</div>
          </div>
          {asking && (
            <div className="mg-says" data-long={t.claim.text.length > 50 ? "true" : "false"}>
              <b>{suspects[t.claim.by].name} says</b>
              “{t.claim.text}”
            </div>
          )}
          <div className="hb-grow">
            <div className="mg-two">
              <button type="button" className="hb-d mg-big" data-k="trust" disabled={!asking} onClick={() => decide("trust")}>TRUST<small>{solo ? "it is right" : "1 · it is right"}</small></button>
              <button type="button" className="hb-d mg-big" data-k="trick" disabled={!asking} onClick={() => decide("trick")}>TRICK!<small>{solo ? "it is wrong" : "2 · it is wrong"}</small></button>
            </div>
            <div className="hb-keys" style={{ marginTop: u(12) }}>{solo ? "You decide. Is the guest's answer right?" : <>The crew decides together. Teacher: <kbd>1</kbd> trust · <kbd>2</kbd> trick</>}</div>
          </div>
        </div>
      )}

      {cs.phase === "echo" && t && cs.last && (
        <div className="hb-glass hb-panel mg-card">
          <ManorLedgerTabs phase={cs.phase} />
          <div>
            <div className="hb-d hb-echo-head" style={{ color: cs.last.ok ? "#b9ffb0" : "#d9b8ff" }}>{cs.last.ok ? "TRUE! WELL TRUSTED." : cs.last.fooled ? "IT WAS A TRICK!" : "IT WAS TRUE!"}</div>
            {!cs.last.ok && <div className="hb-note">{cs.last.fooled ? "The guest's answer was wrong. Here is the right one." : "The guest was right this time. The clock moves."}</div>}
          </div>
          {t.claim && cs.last.fooled && (
            <div>
              <div className="hb-lab">The trick</div>
              <div className="mg-why" style={{ textDecoration: "line-through", opacity: 0.7 }}>{t.claim.text}</div>
            </div>
          )}
          <div>
            <div className="hb-lab">The answer</div>
            <div className="hb-d mg-ans" data-long={shownAnswer(t.q).length > 50 ? "true" : "false"}>{shownAnswer(t.q)}</div>
          </div>
          {(t.q.explain || (cs.last.fooled && t.q.trapWhy)) && (
            <div>
              <div className="hb-lab">Why</div>
              <div className="mg-why">{cs.last.fooled && t.q.trapWhy ? `${t.q.trapWhy} ` : ""}{t.q.explain}</div>
            </div>
          )}
          <div className="hb-grow">
            <button type="button" className="hb-d hb-go" onClick={next} autoFocus>NEXT</button>
            {!solo && <div className="hb-keys" style={{ marginTop: u(10) }}>Teacher: <kbd>Space</kbd> next</div>}
          </div>
        </div>
      )}

      {showClue && clue && (
        <div className="hb-glass hb-panel mg-card">
          <ManorLedgerTabs phase={cs.phase} accuse={clue.accuse} />
          <div className="mg-turn-banner" style={tint(leadTeam?.colour ?? "#d8a448")}>
            <GameAvatar
              name={solo ? (named ? me : "Detective") : (leadDetective && !leadDetective.id.startsWith("crew-") ? leadDetective.name : "All")}
              avatarUrl={leadAvatar}
              colour={leadTeam?.colour}
              badgeText={!solo && (!leadDetective || leadDetective.id.startsWith("crew-")) ? "ALL" : undefined}
              className="hb-face hb-face-sm mg-face-medallion"
            />
            <div className="mg-turn-banner-copy">
              <b className="hb-name">{solo ? (named ? me : "Detective") : (leadDetective && !leadDetective.id.startsWith("crew-") ? leadDetective.name : "Parlour Council")}</b>
              <small>{clue.accuse ? (solo ? "Detective · Final accusation" : `${leadTeam?.name ?? "Parlour"} · Final accusation`) : (solo ? `Clue ${clue.round} of ${cs.rounds} · Unlocked` : `Clue ${clue.round} of ${cs.rounds} · Unlocked with ${leadTeam?.name ?? "crew"}`)}</small>
            </div>
            {cs.clueTries > 0 && <span className="mg-focus">{clue.focus}</span>}
          </div>
          <div className={`mg-note ${band === 0 ? "" : "mg-type"}`} data-pic={band === 0 ? "true" : "false"} data-long={clue.text.length > 78 ? "true" : "false"}>
            <WaxSeal />
            <small>{band === 0 ? "Look and listen" : "Wax-sealed note under the door"}</small>
            <Lit text={clue.text} words={cs.clueTries > 0 ? clue.key : []} />
          </div>
          {!clue.accuse && (
            <div className="mg-guide">
              <span>WHO IS SAFE? Tap the group that does NOT match the clue.</span>
              <button type="button" className="hb-tool" onClick={() => setShowClueVideo((v) => !v)}>
                {showClueVideo ? "Hide video" : "Watch clue video"}
              </button>
            </div>
          )}
          {!clue.accuse && showClueVideo && (
            <ClueVideoPlayer
              clip={{
                kind: "midnight-clue",
                props: {
                  trait: clue.trait,
                  value: clue.value,
                  clueText: clue.text,
                  keepLabel: groupName(clue.trait, clue.value, band),
                  sendLabel: groupName(clue.trait, !clue.value, band),
                  band,
                },
              }}
              label="Clue visual guide"
            />
          )}
          <div className="hb-lab">{clue.accuse ? `Who is ${tone.culprit}? Point!` : band === 0 ? "Who can go home?" : "Who is innocent? Send them home."}</div>
          <div className="mg-groups" role="group">
            {clue.accuse
              ? cs.still.map((id, i) => (
                <button key={id} type="button" className="mg-group" data-accuse="true" disabled={!ready} onClick={() => point(id)} onMouseEnter={() => setLit([id])} onMouseLeave={() => setLit(null)} onFocus={() => setLit([id])} onBlur={() => setLit(null)}>
                  <b className="hb-d">{i + 1}</b>{faces([id], 1)}
                  <span>{suspects[id].name}<small>{JOB_NAME[suspects[id].job]} · {groupShort(clue.trait, suspects[id].bits[clue.trait], band)}</small></span>
                </button>
              ))
              : clue.groups.map((g, i) => (
                <button key={String(g.value)} type="button" className="mg-group" disabled={!ready} onClick={() => send(g.value)} onMouseEnter={() => setLit(g.ids)} onMouseLeave={() => setLit(null)} onFocus={() => setLit(g.ids)} onBlur={() => setLit(null)}>
                  <b className="hb-d">{i + 1}</b>{faces(g.ids)}
                  <TraitIcon trait={clue.trait} value={g.value} size={44} />
                  <span><em className="mg-tag">{traitTag(clue.trait, g.value, band)}</em> {g.name}<small>{g.ids.length} {g.ids.length === 1 ? "guest" : "guests"} go home</small></span>
                </button>
              ))}
          </div>
          <div className="hb-grow">
            {solo && <button type="button" className="hb-tool" style={{ width: "100%" }} disabled={!ready} onClick={hear} data-solo="hear">Hear the clue</button>}
            {!solo && <div className="hb-keys">The whole class decides. Teacher: <kbd>1</kbd> or <kbd>2</kbd> · <kbd>H</kbd> hear the clue</div>}
          </div>
        </div>
      )}

      {cs.phase === "sweep" && clue && cs.sweep && (
        <div className="hb-glass hb-panel mg-card">
          <ManorLedgerTabs phase={cs.phase} accuse={clue.accuse} />
          <div>
            <div className="hb-d hb-echo-head" style={{ color: cs.sweep.forced ? "#d9b8ff" : "#b9ffb0" }}>{cs.sweep.forced ? "THE INSPECTOR READS IT" : clue.accuse ? "YOU FOUND THEM!" : cs.sweep.tries > 1 ? "RIGHT THIS TIME!" : "RIGHT!"}</div>
            <div className="hb-note">{cs.sweep.gone.length === 1 ? "1 guest is innocent." : `${cs.sweep.gone.length} guests are innocent.`} {cs.still.length} left.</div>
          </div>
          <div className={`mg-note ${band === 0 ? "" : "mg-type"}`} data-pic={band === 0 ? "true" : "false"} data-long={clue.text.length > 78 ? "true" : "false"} style={{ animation: "none" }}>
            <WaxSeal />
            <Lit text={clue.text} words={clue.key} />
          </div>
          {!clue.accuse && (
            <div className="mg-sweep-vis">
              <div className="mg-sweep-chip" data-kind="stay">
                <TraitIcon trait={clue.trait} value={clue.value} size={38} />
                <div><small>STAYS ON WALL</small><b>{traitTag(clue.trait, clue.value, band)}</b></div>
              </div>
              <div className="mg-sweep-chip" data-kind="safe">
                <TraitIcon trait={clue.trait} value={!clue.value} size={38} />
                <div><small>SAFE — WENT HOME</small><b>{traitTag(clue.trait, !clue.value, band)}</b></div>
              </div>
            </div>
          )}
          <div>
            <div className="hb-lab">What it means</div>
            <div className="mg-why">{clue.explain}</div>
          </div>
          {band > 0 && <div><span className="mg-focus">{clue.focus}</span></div>}
          <div className="hb-grow">
            <button type="button" className="hb-d hb-go" onClick={next} autoFocus={ready}>NEXT</button>
            {!solo && <div className="hb-keys" style={{ marginTop: u(10) }}>Teacher: <kbd>Space</kbd> next</div>}
          </div>
        </div>
      )}

      {cs.phase === "scare" && (
        <div className="hb-glass hb-panel mg-card" style={{ opacity: 0.35 }} aria-hidden="true">
          <div className="hb-lab">The clock moves</div>
          <h2 className="mg-t">{left <= 0 ? "Midnight" : `${left} minutes to midnight`}</h2>
        </div>
      )}

      {cs.phase === "pleas" && cs.pleas && (
        <div className="hb-glass hb-panel mg-card">
          <ManorLedgerTabs phase={cs.phase} />
          <div className="hb-lab">Four guests left</div>
          <h2 className="mg-t" data-big="true">The last four</h2>
          <div className="hb-rule" />
          <div className="mg-pleas">
            {cs.pleas.map((pl, i) => i <= pleaAt && (
              <div key={pl.by} data-on={i === pleaAt || pleaAt >= 9 ? "true" : "false"}><b>{suspects[pl.by].name}:</b> “{pl.text}”</div>
            ))}
          </div>
          {pleaAt >= 9 && <p data-soft="true">Now the guests shout the answers. TRUST a right answer. Call a wrong one a TRICK, then set it right.</p>}
          <div className="hb-grow">
            <button type="button" className="hb-d hb-go" onClick={next}>{ready ? "NEXT" : "SKIP"}</button>
            {!solo && <div className="hb-keys" style={{ marginTop: u(10) }}>Teacher: <kbd>Space</kbd> next</div>}
          </div>
        </div>
      )}

      {(cs.phase === "unmask" || cs.phase === "escape") && (
        <div className="hb-glass hb-panel mg-card">
          <ManorLedgerTabs phase={cs.phase} />
          <div className="hb-lab">{tone.title}</div>
          <h2 className="mg-t" data-big="true">{cs.phase === "unmask" ? "Caught!" : "Midnight."}</h2>
          <div className="hb-rule" />
          {(cs.phase === "unmask" ? !!stamp : gone) && (
            <>
              <p>{cs.phase === "unmask" ? "It was" : "It was"} <b style={{ color: "var(--amber)" }}>{who.name}</b>, {JOB_NAME[who.job]}.</p>
              {cs.phase === "unmask" && ready && <div className="mg-says"><b>{who.name} says</b>“{tone.confession}”</div>}
              {ready && <p data-soft="true">{cs.phase === "unmask" ? tone.caught : tone.escaped}</p>}
              {ready && cs.phase === "escape" && <p data-soft="true">Play again and read each clue twice. You were {cs.still.length === 2 ? "one clue" : `${Math.ceil(Math.log2(cs.still.length))} clues`} away!</p>}
            </>
          )}
          <div className="hb-grow">
            <button type="button" className="hb-d hb-go" onClick={next}>{ready ? (solo ? "SEE YOUR GEMS" : "SEE THE CREWS") : "SKIP"}</button>
            {!solo && <div className="hb-keys" style={{ marginTop: u(10) }}>Teacher: <kbd>Space</kbd> next</div>}
          </div>
        </div>
      )}

      {cs.phase === "podium" && (() => {
        const stars = classStars(cs);
        const sum = summary(cs);
        const skills = Object.entries(sum.skills);
        return (
          <div className="mg-podium">
            <div className="hb-lab">{tone.title}</div>
            <h1 className="mg-t" data-lost={cs.ending === "caught" ? "false" : "true"}>{cs.ending === "caught" ? "Case closed" : "The case stays open"}</h1>
            {cs.ending === "caught" && <div className="mg-stars" role="img" aria-label={`${stars} of 3 stars`}>{[0, 1, 2].map((i) => <Star key={i} i={i} on={i < stars} />)}</div>}
            <p style={{ margin: 0, fontSize: u(28), textAlign: "center" }}>
              {cs.ending === "caught"
                ? `${solo ? "You" : "The whole class"} caught ${who.name} with ${left} ${left === 1 ? "minute" : "minutes"} to spare.`
                : `${who.name} got away at midnight. Next time, ${solo ? "detective" : "detectives"}!`}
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
                    <GameAvatar name={named ? me : "Detective"} avatarUrl={soloAvatar} colour={c.colour} className="hb-face hb-face-lg mg-face-medallion" />
                  ) : (
                    <CrewAvatarStack members={c.riders} players={p.players} colour={c.colour} max={6} />
                  )}
                  <h3 className="hb-d">{solo ? (named ? me : "Detective") : c.name}</h3>
                  <div className="hb-d hb-gems"><span style={{ display: "inline-block", width: u(34), height: u(40), verticalAlign: "middle", marginRight: u(8) }}><Gem colour={c.colour} /></span>{c.gems}</div>
                </motion.div>
              ))}
            </div>
            <div className="mg-report">
              <div className="hb-glass">
                <h4>{solo ? "How you read the clues" : "How the class read the clues"}</h4>
                <ul>
                  {cs.reads.map((r) => (
                    <li key={r.round}><i data-t={r.ok ? r.tries : 0}>{r.ok ? (r.tries === 1 ? "first try" : "second try") : "read for you"}</i><span>{r.focus}</span></li>
                  ))}
                </ul>
              </div>
              <div className="hb-glass">
                <h4>The questions</h4>
                <ul style={{ columns: 1 }}>
                  <li><i data-t="1">{sum.right} of {sum.asked}</i><span>right first time</span></li>
                  {skills.map(([k, v]) => <li key={k}><i data-t="2">{v.right} of {v.asked}</i><span>{SKILL_LABEL[k as Skill] ?? k}</span></li>)}
                </ul>
              </div>
            </div>
            <div className="hb-keys" role="status">{saved === "saving" ? "Saving the game..." : saved === "saved" ? (solo ? "Saved. Your teacher can see that you played." : "Saved for this class.") : saved ? saved : ""}</div>
            <button type="button" className="hb-d hb-go" style={{ width: u(420) }} onClick={p.onClose} autoFocus>CLOSE</button>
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

export default MidnightGuest;

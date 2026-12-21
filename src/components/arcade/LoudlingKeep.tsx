/**
 * Hushbreakers, Loudling Keep: the tower-defence game for the class screen (owner, 11 Dec 2026: "kids love
 * monsters, so build around that. then something like a tower defense ... i need the game to give the students
 * dopamine rush"). The rules are lib/arcade/modes/keep.ts and the island is monsters/KeepWorld.ts; this file is
 * the screen between them.
 *
 * The question is asked by the card every game of the arcade shows (QuestionGate), so think time, the ways of
 * answering, the teacher's keys, the one retry and the answer with its explanation are the same as everywhere.
 * What is this screen's own is the adventure around it (owner, 11 Dec 2026: "answer 5 questions get points for
 * correct answers, then use the money to buy a defence item, offer 15 defense items with different cost and
 * powers"): a round of questions fills each crew's purse, the shop opens with its fifteen defences, every crew
 * spends (the crew that is behind first), each Loudling bought hatches with its name on a card and takes a tower,
 * and then the class watches its towers sing a wave of sleepy Hushlings awake, one rising note for each. Nobody is
 * hurt and nobody loses: only crews are ranked, and the ending is always the whole class waking the Big Hush.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { reward, soft, stagger, useMotionLevel } from "@/components/fx/motion";
import { ITEMS, KEEP, answered, begin, buy, leaveShop, memberOf, offers, preview, roarDone, shopper, shouted, shown, standings, start, stars, summary, waveDone, type Bought, type Item, type KeepState } from "@/lib/arcade/modes/keep";
import { addToAlbum, readAlbum } from "@/lib/arcade/monsters/album";
import { RARITY_NAME, loudling } from "@/lib/arcade/monsters/roster";
import { stopVoice } from "@/lib/speakGames/voice";
import { CrewAvatarStack, GameAvatar, lookupPlayerAvatar } from "./GameAvatar";
import { Gem, tint } from "./HudBits";
import type { ModeProps } from "./modes/mode";
import { Album, AlbumButton, Stars, thumb, toggleFull, useShout } from "./monsters/Bits";
import { KeepWorld } from "./monsters/KeepWorld";
import { LoudSong } from "./monsters/LoudSong";
import { QuestionGate, type GateResult } from "./QuestionGate";
import { usable } from "./QuestionPanel";
import { HushAudio, type SoundMode } from "./world/audio";
import "./hush.css";
import "./monsters/monsters.css";

/** Loudling Keep takes what every mode takes. `classId`, where the page gives it, keeps one album of Loudlings per class. */
export type LoudlingKeepProps = ModeProps;

/** What the whole class shouts at the end. */
export const KEEP_SHOUT = "Wake up!";

/** How many defences stand in one row of the shop: the arrow keys move by it. */
const SHOP_COLS = 5;

interface Tally { n: number; of: number; woken: number; slipped: number; done: boolean; drum: boolean }

const Coin = () => (
  <svg viewBox="0 0 32 32" className="kp-coin" aria-hidden="true">
    <circle cx="16" cy="16" r="14.5" fill="#ffc93c" stroke="#a86a00" strokeWidth="2" />
    <circle cx="16" cy="16" r="9.5" fill="none" stroke="#fff3c4" strokeWidth="2.4" />
    <path d="M16 9.5l2 4.4 4.6.5-3.4 3.2.9 4.7-4.1-2.4-4.1 2.4.9-4.7-3.4-3.2 4.6-.5z" fill="#a86a00" />
  </svg>
);

/** The three defences that are not Loudlings, drawn here. */
function ItemArt({ item }: { item: Item }) {
  if (item.kind === "loudling") return <img src={thumb(item.monster!)} alt="" draggable={false} />;
  if (item.kind === "egg") return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <path d="M50 8C31 8 18 36 18 58c0 20 14 34 32 34s32-14 32-34C82 36 69 8 50 8z" fill="#f0e6ff" stroke="#8f5bff" strokeWidth="4" />
      <path d="M21 50l10-8 10 9 9-9 9 9 10-9 10 8" fill="none" stroke="#8f5bff" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />
      <text x="50" y="82" textAnchor="middle" fontSize="30" fontWeight="900" fill="#8f5bff">?</text>
    </svg>
  );
  if (item.kind === "bell") return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <path d="M50 14c-16 0-25 13-25 31v17l-9 12h68l-9-12V45c0-18-9-31-25-31z" fill="#ffd166" stroke="#a86a00" strokeWidth="4" strokeLinejoin="round" />
      <circle cx="50" cy="82" r="8" fill="#a86a00" />
      <circle cx="50" cy="11" r="6" fill="#a86a00" />
      <path d="M8 40c-3 8-3 16 0 24M92 40c3 8 3 16 0 24" fill="none" stroke="#fff3c4" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <path d="M12 38v34c0 9 17 16 38 16s38-7 38-16V38" fill="#e63946" stroke="#7a1420" strokeWidth="4" />
      <ellipse cx="50" cy="38" rx="38" ry="15" fill="#fff3dc" stroke="#a86a00" strokeWidth="4" />
      <path d="M22 62l14 14 14-14 14 14 14-14" fill="none" stroke="#ffd166" strokeWidth="4" strokeLinejoin="round" />
      <path d="M30 8l16 24M70 8L54 32" stroke="#8a5a3a" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}

export function LoudlingKeep(p: LoudlingKeepProps) {
  const still = useMotionLevel() !== "full";
  const micOn = usable(p.ear);
  const seed = useMemo(() => p.seed ?? Math.floor(Math.random() * 1e9) + 1, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [run, setRun] = useState<KeepState>(() => start({ players: p.players, crews: p.crews, questions: p.questions, plan: p.plan, gates: p.gates, seed, known: readAlbum(p.classId) }));
  const runRef = useRef(run);
  runRef.current = run;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<KeepWorld | null>(null);
  const audioRef = useRef<HushAudio | null>(null);
  const songRef = useRef<LoudSong | null>(null);
  const startedAt = useRef(0);
  const bossUp = useRef(false);
  const alive = useRef(true);

  const [loaded, setLoaded] = useState(false);
  const [paused, setPaused] = useState(false);
  const [sound, setSound] = useState<SoundMode>("all");
  const [wide, setWide] = useState(true);
  const [saved, setSaved] = useState<"" | "saving" | "saved" | string>("");
  const [podiumShown, setPodiumShown] = useState(false);
  const [album, setAlbum] = useState<string[]>(() => run.known);
  const [albumOpen, setAlbumOpen] = useState(false);
  /** the beat this lead-in belongs to, and how far it has got: the Big Hush rising, who is up, then the question */
  const [lead, setLead] = useState<{ beat: string; stage: "boss" | "who" | "open" | "go" } | null>(null);
  const [card, setCard] = useState<Bought | null>(null);
  const [tally, setTally] = useState<Tally | null>(null);
  /** the coins the last right answer paid, shown for a moment */
  const [paid, setPaid] = useState<{ crew: number; coins: number; n: number } | null>(null);
  /** the defence the keys are on, in the shop */
  const [sel, setSel] = useState(0);
  const shopRound = useRef(0);

  const t = run.current;
  const plan = run.plan;
  const crew = t ? run.crews[t.crew] : null;
  const child = t ? memberOf(run, t.member) : null;
  const colours = useMemo(() => run.crews.map((c) => c.colour), [run.crews]);
  /** one string that changes whenever the game moves on to something the island must show */
  const beat = `${run.phase}|${run.round}|${run.gate}|${run.log.length}|${run.boss?.asked ?? "-"}|${run.buys.length}|${run.shop?.at ?? "-"}`;
  const asking = run.phase === "ask" && lead?.beat === beat && lead.stage === "go";
  const shopping = run.phase === "shop" && lead?.beat === beat && lead.stage === "go";
  const buyer = run.phase === "shop" || run.phase === "bought" ? shopper(run) : -1;
  const shoppingRef = useRef(false);
  shoppingRef.current = shopping;
  const selRef = useRef(0);
  selRef.current = sel;

  const apply = useCallback((fn: (s: KeepState) => KeepState) => {
    const next = fn(runRef.current);
    if (next !== runRef.current) { runRef.current = next; setRun(next); }
    return next;
  }, []);

  // ------------------------------------------------------------------ the island and the sound

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    alive.current = true;
    const calm = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const world = new KeepWorld(canvas, { crews: colours, padsPer: runRef.current.padsPer, seed, quality: p.quality, calm });
    worldRef.current = world;
    const audio = new HushAudio();
    audioRef.current = audio;
    const song = new LoudSong();
    songRef.current = song;
    song.on = audio.mode !== "off";
    setSound(audio.mode);
    let mine = true;
    void world.ready.then(() => { if (mine) setLoaded(true); });
    (window as unknown as { __keep?: unknown }).__keep = { stats: () => world.stats(), state: () => runRef.current, census: () => world.census(), world };
    const fit = () => setWide(window.innerWidth / window.innerHeight >= 1);
    fit();
    window.addEventListener("resize", fit);
    return () => {
      mine = false;
      alive.current = false;
      window.removeEventListener("resize", fit);
      stopVoice();
      world.dispose();
      audio.dispose();
      song.dispose();
      worldRef.current = null; audioRef.current = null; songRef.current = null;
      delete (window as unknown as { __keep?: unknown }).__keep;
    };
    // the island is built once for the game's crews
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { worldRef.current?.setPaused(paused); if (paused) stopVoice(); }, [paused]);

  // the island keeps to the left only while the question card is on the right
  const panel = wide && run.phase === "ask";
  useEffect(() => { worldRef.current?.setSideHud(panel); }, [panel, loaded]);

  const cycleSound = useCallback(() => {
    const mode = audioRef.current?.cycle();
    if (!mode) return;
    setSound(mode);
    if (songRef.current) songRef.current.on = mode !== "off";
  }, []);

  // ------------------------------------------------------------------ moves

  const go = useCallback(() => {
    if (runRef.current.phase !== "ready" || !worldRef.current) return;
    audioRef.current?.start();
    songRef.current?.start();
    startedAt.current = Date.now();
    apply(begin);
  }, [apply]);

  const done = useCallback((r: GateResult) => {
    if (runRef.current.phase !== "ask") return;
    stopVoice();
    audioRef.current?.hush(false);
    const next = apply((s) => answered(s, { ok: r.ok, tryNo: r.tryNo, together: r.together, by: r.by, skipped: r.skipped, teacher: r.teacher }));
    if (next.last && next.lastCoins > 0) {
      audioRef.current?.gem();
      setPaid({ crew: next.last.crew, coins: next.lastCoins, n: next.log.length });
    }
  }, [apply]);

  const purchase = useCallback((id: string) => {
    const s = runRef.current;
    if (s.phase !== "shop") return;
    const next = apply((v) => buy(v, id));
    if (next === s) audioRef.current?.notYet(); else audioRef.current?.tap();
  }, [apply]);

  const leave = useCallback(() => {
    if (runRef.current.phase !== "shop") return;
    audioRef.current?.tap();
    apply(leaveShop);
  }, [apply]);

  const wake = useCallback(() => {
    if (runRef.current.phase !== "shout") return;
    const next = apply(shouted);
    audioRef.current?.win();
    audioRef.current?.hush(false);
    setAlbum(addToAlbum(next.hatched, p.classId));
    const world = worldRef.current;
    if (!world) { setPodiumShown(true); return; }
    void world.wakeAll().then(() => { if (alive.current) setPodiumShown(true); });
  }, [apply, p.classId]);

  // what the question card tells the island and the music
  const fx = useMemo(() => ({
    hush: (on: boolean) => audioRef.current?.hush(on),
    duck: (on: boolean) => audioRef.current?.duck(on),
    tick: () => audioRef.current?.tick(),
    tap: () => audioRef.current?.tap(),
  }), []);

  // ------------------------------------------------------------------ what each step of the game starts on the island

  useEffect(() => {
    const world = worldRef.current;
    if (!world) return;
    const audio = audioRef.current, song = songRef.current;
    const s = runRef.current;
    let live = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (ms: number, fn: () => void) => { timers.push(setTimeout(() => { if (live) fn(); }, ms)); };

    if (s.phase === "ask" && s.current) {
      world.setActive(s.current.crew);
      const who = () => { setLead({ beat, stage: "who" }); later(1500, () => setLead({ beat, stage: "go" })); };
      if (s.current.boss) {
        if (!bossUp.current) {
          bossUp.current = true;
          setLead({ beat, stage: "boss" });
          audio?.bossHit();
          void world.bossRise().then(() => { if (live) later(900, who); });
        } else { world.view("boss"); who(); }
      } else { world.view("map"); who(); }
    } else if (s.phase === "shop" && s.shop) {
      world.setActive(shopper(s));
      world.view("map");
      setCard(null);
      if (shopRound.current !== s.round) {
        // the shop has just opened: say so before the first crew chooses
        shopRound.current = s.round;
        setSel(0);
        setLead({ beat, stage: "open" });
        song?.cheer();
        later(1900, () => setLead({ beat, stage: "go" }));
      } else setLead({ beat, stage: "go" });
    } else if (s.phase === "bought" && s.bought) {
      const b = s.bought;
      const after = () => { if (live) { setCard(null); later(350, () => apply(shown)); } };
      if (b.monster) {
        const m = b.monster;
        const landing = b.tower >= 0 ? { index: b.tower, t: s.towers[b.tower], grew: b.went === "grew", swap: b.went === "swap" } : null;
        audio?.crateDrop();
        void world.deliver(b.look, m, landing, {
          onPop: () => { if (!live) return; setCard(b); audio?.crateOpen(true); song?.hatch(b.rarity ?? 1, b.isNew); },
          onLeave: () => { if (live) setCard(null); },
        }, b.isNew || (b.rarity ?? 1) > 1 ? 2.2 : 1.3).then(() => {
          if (!live) return;
          if (b.went === "grew") song?.grow(); else audio?.gem();
          after();
        });
      } else if (b.kind === "bell") {
        setCard(b);
        later(600, () => audio?.bell(s.bells));
        void world.addBell().then(after);
      } else {
        setCard(b);
        later(600, () => audio?.bossHit());
        void world.addDrum().then(after);
      }
    } else if (s.phase === "wave" && s.wave) {
      const w = s.wave;
      let woke = 0, slept = 0;
      world.setActive(-1);
      setCard(null);
      setTally({ n: w.n, of: w.hush.length, woken: 0, slipped: 0, done: false, drum: w.drum });
      void world.runWave(w, {
        onWake: () => { woke++; song?.wake(woke); setTally((v) => (v ? { ...v, woken: woke } : v)); },
        onSleep: () => { slept++; song?.tiptoe(); setTally((v) => (v ? { ...v, slipped: slept } : v)); },
      }).then(() => {
        if (!live) return;
        setTally((v) => (v ? { ...v, woken: w.woken, slipped: w.slipped, done: true } : v));
        if (w.slipped === 0) song?.cheer();
        later(w.woken > 0 ? 2600 : 1500, () => { setTally(null); apply(waveDone); });
      });
    } else if (s.phase === "roar" && s.last) {
      const last = s.last;
      if (last.ok) audio?.bossHit();
      void world.bossSing(last.ok, last.crew, 0.85 / Math.max(1, s.boss?.rounds ?? 1)).then(() => { if (live) later(500, () => apply(roarDone)); });
    } else if (s.phase === "shout") {
      world.setActive(-1);
      if (!bossUp.current) { bossUp.current = true; void world.bossRise(); } else world.view("boss");
    }
    return () => {
      live = false;
      timers.forEach(clearTimeout);
    };
    // one run for every beat of the game, and once more when the island has loaded
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat]);

  // the coins of the last answer stay on the screen for a moment
  useEffect(() => {
    if (!paid) return;
    const id = setTimeout(() => setPaid(null), 2200);
    return () => clearTimeout(id);
  }, [paid]);

  // the shout: the class's own noise fills the meter (or the teacher's key does)
  useEffect(() => { if (run.phase === "shout" && !paused) audioRef.current?.hush(true); }, [run.phase, paused]);
  const meter = useShout(run.phase === "shout" && !paused, p.ear, (level) => worldRef.current?.voice(level), wake);

  // the last screen: the stars ring one by one, and the game is kept
  useEffect(() => {
    if (run.phase !== "podium" || !podiumShown) return;
    const n = stars(run);
    const ids = Array.from({ length: n }, (_, i) => setTimeout(() => songRef.current?.star(i + 1), 500 + i * 450));
    return () => ids.forEach(clearTimeout);
  }, [run.phase, podiumShown]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (run.phase !== "podium" || !p.onSave || saved !== "") return;
    setSaved("saving");
    p.onSave(summary(run), Math.round((Date.now() - (startedAt.current || Date.now())) / 1000)).then(() => setSaved("saved"), (e: unknown) => setSaved(e instanceof Error ? e.message : "The game could not be saved."));
  }, [run.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------------ keys

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const inField = (e.target as HTMLElement | null)?.tagName === "INPUT";
      const k = e.key.toLowerCase();
      const s = runRef.current;
      if (k === "escape") { if (albumOpen) setAlbumOpen(false); else setPaused((v) => !v); return; }
      if (inField) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (k === "m") { cycleSound(); return; }
      if (k === "f") { void toggleFull(rootRef.current); return; }
      if (paused || albumOpen) return;
      const space = k === " " || k === "enter";
      if (s.phase === "ready" && space) { e.preventDefault(); if (loaded) go(); }
      else if (s.phase === "shop" && shoppingRef.current) {
        const move = k === "arrowright" ? 1 : k === "arrowleft" ? -1 : k === "arrowdown" ? SHOP_COLS : k === "arrowup" ? -SHOP_COLS : 0;
        if (move) { e.preventDefault(); setSel((v) => { const n = v + move; return n < 0 || n >= ITEMS.length ? v : n; }); }
        else if (space) { e.preventDefault(); purchase(ITEMS[selRef.current].id); }
        else if (k === "d") leave();
      }
      else if (s.phase === "shout" && space) { e.preventDefault(); wake(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ------------------------------------------------------------------ the screen

  const boss = !!t?.boss || run.phase === "roar" || run.phase === "shout";
  const lastCrew = run.last ? run.crews[run.last.crew] : null;
  const nextUp = useMemo(() => {
    if (!t || run.crews.length < 2) return null;
    const c = run.crews[(t.crew + 1) % run.crews.length];
    return { name: c.members[c.next]?.name ?? c.name, colour: c.colour };
  }, [t, run.crews]);
  const soundLabel = sound === "all" ? "Sound: on" : sound === "effects" ? "Sound: effects" : "Sound: off";
  const have = useMemo(() => new Set([...album, ...run.hatched]), [album, run.hatched]);
  const fresh = useMemo(() => run.hatched.filter((id, i, all) => all.indexOf(id) === i && !run.known.includes(id)), [run.hatched, run.known]);
  const starCount = stars(run);
  const cardMonster = card?.monster ? loudling(card.monster) : null;
  const cardItem = card ? ITEMS.find((i) => i.id === card.item) ?? null : null;
  const movedOut = card?.moved ? loudling(card.moved) : null;
  // where the class is in the game: the round, and the question inside it
  const roundNo = Math.min(run.round, run.rounds.length);
  const roundSize = run.rounds[roundNo - 1] ?? KEEP.round;
  const before = run.rounds.slice(0, roundNo - 1).reduce((n, v) => n + v, 0);
  const questionNo = Math.min(roundSize, run.asked + 1);
  const progress = Math.min(1, (before + (run.phase === "ask" ? run.asked : roundSize)) / Math.max(1, run.gates));
  // the shop, as the crew that is choosing sees it
  const buyerCrew = buyer >= 0 ? run.crews[buyer] : null;
  const shelf = useMemo(() => (shopping ? offers(run) : []), [shopping, run]);
  const coming = useMemo(() => (shopping ? preview(run) : null), [shopping, run]);
  const own = buyer >= 0 ? run.towers.filter((tw) => tw.crew === buyer) : [];
  const ownChoir = buyer >= 0 ? run.choir.filter((c) => c.crew === buyer).length : 0;
  // the rules count a wave the moment it starts; the screen counts each Hushling as the class sees it wake or sit down
  const pending = run.phase === "wave" && run.wave && tally && !tally.done ? { woken: run.wave.woken - tally.woken, slipped: run.wave.slipped - tally.slipped } : { woken: 0, slipped: 0 };
  const awakeNow = Math.max(0, run.woken - pending.woken), asleepNow = Math.max(0, run.asleep - pending.slipped);
  const paidCrew = paid ? run.crews[paid.crew] : null;

  return (
    <div className="hb-root kp-root" ref={rootRef} role="application" aria-label="Hushbreakers, Loudling Keep" data-crews={run.crews.length}>
      <canvas className="hb-canvas" ref={canvasRef} />
      <div className="hb-hud">
        {run.phase !== "ready" && !(run.phase === "podium" && podiumShown) && (
          <>
            <div className="hb-crews" aria-label="Crews">
              {run.crews.map((c) => (
                <div key={c.id} className="hb-glass hb-chip kp-chip" style={{ ...tint(c.colour), borderColor: c.colour }} data-on={(crew?.id === c.id && run.phase === "ask") || buyer === c.id ? "true" : "false"}>
                  <span className="hb-d">{c.name.toUpperCase()}</span><Gem colour={c.colour} /><span className="hb-d">{c.gems.toLocaleString("en")}</span>
                  <span className="kp-purse" aria-label={`${run.purse[c.id]} coins`}><Coin /><b className="hb-d" key={run.purse[c.id]}>{run.purse[c.id].toLocaleString("en")}</b></span>
                </div>
              ))}
            </div>
            {run.phase !== "podium" && (
              <div className="hb-track">
                {boss && run.boss ? (
                  <>
                    <div className="hb-track-top"><span>The Big Hush</span><span>{run.boss.hits} of {run.boss.rounds} songs</span></div>
                    <div className="hb-track-bar"><div className="hb-track-fill" style={{ width: `${(run.boss.hits / Math.max(1, run.boss.rounds)) * 100}%` }} /></div>
                  </>
                ) : (
                  <>
                    <div className="hb-track-top">
                      <span>Round {roundNo} of {run.rounds.length}</span>
                      <span>{run.phase === "ask" ? `Question ${questionNo} of ${roundSize}, then the shop` : run.phase === "wave" ? `Wave ${roundNo}` : "The shop"}</span>
                    </div>
                    <div className="hb-track-bar">
                      <div className="hb-track-fill" style={{ width: `${progress * 100}%` }} />
                      {run.rounds.map((_, i) => { const upTo = run.rounds.slice(0, i + 1).reduce((n, v) => n + v, 0); return <i key={i} style={{ left: `${(upTo / run.gates) * 100}%` }} data-done={i + 1 < roundNo ? "true" : "false"} />; })}
                    </div>
                  </>
                )}
              </div>
            )}
            <div className="hb-tools">
              <button type="button" className="hb-tool" onClick={() => setPaused(true)}>Pause (Esc)</button>
              <button type="button" className="hb-tool" onClick={cycleSound}>{soundLabel} (M)</button>
              <button type="button" className="hb-tool" onClick={() => void toggleFull(rootRef.current)}>Full screen (F)</button>
            </div>
          </>
        )}

        {run.phase === "ready" && !albumOpen && (
          <div className="hb-center kp-ready">
            <div className="hb-sub">Hushbreakers · {p.title}</div>
            <div className="hb-d hb-title kp-title">LOUDLING KEEP</div>
            <div className="kp-story">Sleepy grey Hushlings are walking to the Echo Heart. Answer to earn coins, buy Loudlings in the shop, and let them sing the Hushlings awake!</div>
            <div className="hb-roster">
              {run.crews.map((c) => (
                <div key={c.id} className="hb-glass" style={tint(c.colour)}>
                  <h3 className="hb-d">{c.name.toUpperCase()}</h3>
                  <CrewAvatarStack members={c.members} players={p.players} colour={c.colour} />
                  <p>{c.members.filter((m) => !m.id.startsWith("crew-")).map((m) => m.name).join(" · ") || "Everyone"}</p>
                </div>
              ))}
            </div>
            <button type="button" className="hb-d hb-cta" onClick={go} disabled={!loaded} autoFocus>{loaded ? "START" : "THE ISLAND IS WAKING..."}</button>
            <AlbumButton have={have} faces={[...have].slice(-5)} onOpen={() => setAlbumOpen(true)} />
            <div className="hb-keys" style={{ marginTop: "calc(var(--u) * 18)" }}>
              {run.gates} questions in {run.rounds.length} rounds, a shop and a wave after each · {plan.name} · {micOn && plan.mic ? "microphone on" : "no microphone: the teacher confirms spoken answers"} · Teacher: <kbd>Space</kbd> right · <kbd>X</kbd> not yet · <kbd>S</kbd> skip · <kbd>M</kbd> sound
            </div>
            <button type="button" className="hb-ghost" style={{ marginTop: "calc(var(--u) * 14)" }} onClick={p.onClose}>Back</button>
          </div>
        )}

        {albumOpen && <Album have={have} onClose={() => setAlbumOpen(false)} />}

        {run.phase === "ask" && lead?.beat === beat && lead.stage === "boss" && (
          <motion.div initial={still ? false : { opacity: 0, scale: 0.9, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={soft} className="hb-ready kp-boss-in">
            <small>The last round</small>
            <div className="hb-d kp-boss-name">THE BIG HUSH!</div>
            <small style={{ color: "var(--hb-white)" }}>Sing it awake, crews!</small>
          </motion.div>
        )}

        {run.phase === "ask" && lead?.beat === beat && lead.stage === "who" && t && crew && child && (
          <motion.div initial={still ? false : { opacity: 0, scale: 0.9, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={soft} className="hb-ready" style={tint(crew.colour)}>
            <GameAvatar name={child.name} avatarUrl={lookupPlayerAvatar(p.players, child)} colour={crew.colour} className="hb-face hb-face-lg" />
            <small>{t.boss ? "Sing to the Big Hush" : `Question ${questionNo} of ${roundSize}`} · {crew.name}</small>
            <div className="hb-name">{child.name}</div>
            <small style={{ color: "var(--hb-white)" }}>{t.boss ? "get ready!" : "answer for coins!"}</small>
          </motion.div>
        )}

        {asking && t && crew && child && (
          <QuestionGate
            key={`${run.gate}:${run.log.length}:${t.q.id}`}
            q={t.q} set={run.questions} plan={plan} answers={p.answers} ear={p.ear}
            who={{ id: child.id, name: child.name, avatarUrl: lookupPlayerAvatar(p.players, child), group: crew.name, colour: crew.colour }}
            label={t.boss ? "Sing to the Big Hush" : `Round ${roundNo} · question ${questionNo} of ${roundSize}`}
            paused={paused} fx={fx} seed={p.seed === undefined ? undefined : p.seed + run.log.length * 7 + run.gate}
            words={t.boss ? { right: "A BIG SONG!", missed: "STILL SLEEPY", missedNote: "Everyone will wake it together." } : { right: "COINS!", together: "TOGETHER!", missed: "NO COINS THIS TIME", missedNote: "This one comes back later. Your Loudlings sing on!" }}
            onAnswer={(a) => { if (a.ok) songRef.current?.right(); else audioRef.current?.notYet(); }}
            onDone={done}
          />
        )}

        {paid && paidCrew && run.phase !== "podium" && (
          <div className="kp-paid" style={tint(paidCrew.colour)} key={paid.n} role="status">
            <Coin /><b className="hb-d">+{paid.coins}</b><span>coins for {paidCrew.name}</span>
          </div>
        )}

        {run.phase === "shop" && lead?.beat === beat && lead.stage === "open" && (
          <motion.div initial={still ? false : { opacity: 0, scale: 0.9, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={soft} className="hb-ready kp-open">
            <small>Round {roundNo} is answered</small>
            <div className="hb-d kp-open-name">THE SHOP IS OPEN!</div>
            <small style={{ color: "var(--hb-white)" }}>{KEEP.pocket} coins of pocket money for every crew{buyerCrew && run.crews.length > 1 ? ` · first to choose: ${buyerCrew.name}` : ""}</small>
          </motion.div>
        )}

        {shopping && buyerCrew && (
          <div className="kp-shop" style={tint(buyerCrew.colour)} role="dialog" aria-label={`The shop: ${buyerCrew.name} is choosing`}>
            <div className="kp-shop-head">
              <div>
                <div className="hb-d kp-shop-who">{buyerCrew.name.toUpperCase()}, SPEND YOUR COINS!</div>
                {coming && (
                  <div className="kp-coming">
                    Wave {roundNo} is coming: <b>{coming.walk} Hushlings</b>
                    {coming.big > 0 && <> · {coming.big} big</>}{coming.fly > 0 && <> · {coming.fly} fly</>}{coming.snorers > 0 && <> · a Snorer</>}{coming.depth > 1 && <> · deep sleepers: {coming.depth} songs each</>}
                    <span className="kp-would" data-all={coming.woken >= coming.walk ? "true" : "false"}>The class's Loudlings would wake <b>{coming.woken} of {coming.walk}</b> now.</span>
                  </div>
                )}
              </div>
              <div className="kp-shop-own">
                <div className="kp-own-row" aria-label="Your towers">
                  {Array.from({ length: run.padsPer }, (_, i) => {
                    const tw = own[i];
                    return tw ? (
                      <span key={i} className="kp-own" data-level={tw.level}><img src={thumb(tw.monster)} alt={loudling(tw.monster)?.name ?? ""} /><i>{tw.level}</i></span>
                    ) : <span key={i} className="kp-own" data-free="true" />;
                  })}
                </div>
                <small>{own.length} of {run.padsPer} towers{ownChoir > 0 ? ` · ${ownChoir} in the choir` : ""}{run.bells > 0 ? ` · ${run.bells} ${run.bells === 1 ? "bell" : "bells"}` : ""}{run.drum ? " · drum ready" : ""}</small>
              </div>
              <div className="kp-wallet"><Coin /><b className="hb-d" key={run.purse[buyerCrew.id]}>{run.purse[buyerCrew.id].toLocaleString("en")}</b></div>
            </div>
            <div className="kp-shelf">
              {shelf.map((o, i) => (
                <button
                  key={o.item.id} type="button" className="kp-item" tabIndex={-1} data-item={o.item.id} data-ok={o.ok ? "true" : "false"} data-sel={sel === i ? "true" : "false"} data-kind={o.item.kind}
                  aria-disabled={!o.ok} aria-label={`${o.item.name}, ${o.item.cost} coins. ${o.item.line}${o.note ? ` ${o.note}.` : ""}`}
                  onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setSel(i)} onClick={() => { setSel(i); purchase(o.item.id); }}
                >
                  <span className="kp-item-art"><ItemArt item={o.item} /></span>
                  <span className="kp-item-text">
                    <b className="hb-d">{o.item.name}</b>
                    <span>{o.item.line}</span>
                  </span>
                  <span className="kp-price"><Coin /><b className="hb-d">{o.item.cost}</b></span>
                  {o.note && <span className="kp-note" data-ok={o.ok ? "true" : "false"}>{o.note}</span>}
                </button>
              ))}
            </div>
            <div className="kp-shop-foot">
              <span className="hb-keys">Tap a defence to buy it · <kbd>←</kbd> <kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd> and <kbd>Space</kbd> · coins you keep are yours for the next shop</span>
              <button type="button" className="hb-d hb-cta kp-done" tabIndex={-1} data-done="true" onMouseDown={(e) => e.preventDefault()} onClick={leave}>DONE (D)</button>
            </div>
          </div>
        )}

        {card && cardItem && (
          <div className="kp-card" data-rarity={card.rarity ?? 1} style={tint(cardMonster?.colour ?? "#ffd166")} role="status" key={run.buys.length}>
            <div className="kp-card-top">
              <span className="kp-rarity">{cardMonster && card.rarity ? RARITY_NAME[card.rarity] : run.crews[card.crew].name}</span>
              {card.isNew && <span className="hb-d kp-new">NEW!</span>}
            </div>
            <div className="hb-d kp-card-name">{cardMonster ? cardMonster.name : cardItem.name}</div>
            {cardMonster && <div className="kp-card-says">“{cardMonster.sound}”</div>}
            <div className="kp-card-what">
              {card.gems > 0 && <><Gem colour="#ffd166" /><b className="hb-d">+{card.gems}</b></>}
              <span>
                {card.kind === "bell" ? "rings by the keep: it wakes two that slip past, every wave"
                  : card.kind === "drum" ? "is ready: in the next wave every Loudling sings double"
                  : card.went === "grew" ? `grows to size ${card.level} for ${run.crews[card.crew].name}!`
                  : card.went === "swap" ? `takes the tower. ${movedOut?.name ?? "The other one"} joins the choir`
                  : card.went === "choir" ? "joins the choir on the castle wall"
                  : `takes a new tower for ${run.crews[card.crew].name}`}
              </span>
            </div>
          </div>
        )}

        {run.phase === "wave" && tally && run.wave && (
          <div className="kp-tally" data-done={tally.done ? "true" : "false"} key={`w${tally.n}`}>
            <small>Wave {tally.n}{tally.drum ? " · the Double Drum: every Loudling sings double!" : ""}</small>
            {tally.done ? (
              <div className="hb-d kp-tally-big">{tally.slipped === 0 ? "ALL AWAKE!" : tally.woken === 0 ? "SHHH... STILL ASLEEP" : `${tally.woken} AWAKE!`}</div>
            ) : (
              <div className="hb-d kp-tally-big"><span key={tally.woken} className="kp-tick">{tally.woken}</span> of {tally.of} awake</div>
            )}
            {tally.done && tally.slipped > 0 && <small style={{ color: "var(--hb-white)" }}>{tally.slipped} tiptoed past, fast asleep. You will wake them at the end.</small>}
            {tally.done && tally.slipped === 0 && <small style={{ color: "var(--hb-white)" }}>Every Hushling got its colour back.</small>}
            {tally.done && tally.woken > 0 && (
              <div className="kp-woke">
                {run.wave.crews.map((c, i) => (c.woke > 0 ? (
                  <span key={i} className="hb-glass" style={{ ...tint(run.crews[i].colour), borderColor: run.crews[i].colour }}>
                    <b className="hb-d">{run.crews[i].name}</b> woke {c.woke} <Gem colour={run.crews[i].colour} /><b className="hb-d">+{c.gems}</b>{c.coins > 0 && <><Coin /><b className="hb-d">+{c.coins}</b></>}
                  </span>
                ) : null))}
              </div>
            )}
          </div>
        )}

        {run.phase === "roar" && run.last && lastCrew && (
          <motion.div initial={still ? false : { opacity: 0, scale: 0.88 }} animate={{ opacity: 1, scale: 1 }} transition={reward} className="hb-banner kp-roar" style={{ ...tint(lastCrew.colour), right: 0 }} key={run.log.length}>
            {run.last.ok ? (
              <>
                <div className="hb-d">+{run.last.gems}</div>
                <small className="hb-d">{lastCrew.name} sang to the Big Hush!{run.last.fullCrew ? " Everyone has had a turn: +100" : ""}</small>
              </>
            ) : <small className="hb-d" style={{ color: "var(--hb-soft-violet)" }}>Still sleepy. Everyone will wake it together!</small>}
          </motion.div>
        )}

        {run.phase === "shout" && (
          <div className="hb-center kp-shout">
            <div className="hb-sub">Everyone together, as loud as you can</div>
            <div className="hb-d hb-title" style={{ fontSize: "calc(var(--u) * 150)" }}>{KEEP_SHOUT.toUpperCase()}</div>
            {micOn ? <div className="hb-meter" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(meter * 100)}><b style={{ width: `${meter * 100}%` }} /></div> : null}
            <button type="button" className="hb-d hb-cta" onClick={wake}>WE SAID IT!</button>
            <div className="hb-keys" style={{ marginTop: "calc(var(--u) * 14)" }}>Teacher: <kbd>Space</kbd> when the class has shouted</div>
          </div>
        )}

        {run.phase === "podium" && podiumShown && !albumOpen && (
          <div className="hb-center kp-end">
            <div className="hb-d hb-title" style={{ fontSize: "calc(var(--u) * 92)" }}>THE ISLAND IS AWAKE!</div>
            <Stars count={starCount} />
            <div className="hb-sub">Your Loudlings woke {run.woken} of {run.walked} Hushlings · you woke the rest together</div>
            <div className="kp-end-row">
              {standings(run).map((s, idx) => (
                <motion.div
                  key={s.crew.id}
                  initial={still ? false : { opacity: 0, y: 24, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ ...reward, delay: still ? 0 : stagger(idx) }}
                  className="hb-glass kp-place"
                  style={tint(s.crew.colour)}
                >
                  <small>{["1st", "2nd", "3rd", "4th"][s.place - 1]}</small>
                  <h3 className="hb-d">{s.crew.name.toUpperCase()}</h3>
                  <div className="hb-d hb-gems">{s.crew.gems.toLocaleString("en")}</div>
                </motion.div>
              ))}
            </div>
            <AlbumButton have={have} faces={fresh.length ? fresh : [...have].slice(-5)} fresh={fresh.length} onOpen={() => setAlbumOpen(true)} />
            <div className="hb-keys" style={{ marginTop: "calc(var(--u) * 14)" }} role="status">
              {saved === "saving" ? "Saving the game..." : saved === "saved" ? "This game is saved for the class." : saved ? `Not saved: ${saved}` : ""}
            </div>
            <button type="button" className="hb-d hb-cta" onClick={p.onClose}>DONE</button>
          </div>
        )}

        {run.phase !== "ready" && run.phase !== "podium" && run.phase !== "shout" && !shopping && (
          <div className="hb-foot">
            <div className="hb-glass hb-chip kp-count"><span style={{ opacity: 0.7 }}>AWAKE</span><b className="hb-d" key={awakeNow}>{awakeNow}</b>{asleepNow > 0 && <><span style={{ opacity: 0.7 }}>ASLEEP</span><b className="hb-d" style={{ color: "var(--hb-muted)" }}>{asleepNow}</b></>}</div>
            {nextUp && run.phase === "ask" && <div className="hb-glass hb-chip hb-next"><span style={{ opacity: 0.7 }}>NEXT UP</span><span className="hb-name" style={{ color: nextUp.colour }}>{nextUp.name}</span></div>}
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

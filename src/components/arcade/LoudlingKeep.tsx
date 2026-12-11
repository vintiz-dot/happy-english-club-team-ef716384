/**
 * Hushbreakers, Loudling Keep: the tower-defence game for the class screen (owner, 11 Dec 2026: "kids love
 * monsters, so build around that. then something like a tower defense ... i need the game to give the students
 * dopamine rush"). The rules are lib/arcade/modes/keep.ts and the island is monsters/KeepWorld.ts; this file is
 * the screen between them.
 *
 * The question is asked by the card every game of the arcade shows (QuestionGate), so think time, the ways of
 * answering, the teacher's keys, the one retry and the answer with its explanation are the same as everywhere.
 * What is this screen's own is the reward: a right answer lets the crew pick an egg, a Loudling hatches with its
 * name on a card, takes a tower (or makes one grow), and then the class watches its towers sing a wave of sleepy
 * Hushlings awake, one rising note for each. Nobody is hurt and nobody loses: only crews are ranked, and the
 * ending is always the whole class waking the Big Hush together.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { answered, begin, memberOf, pick, proceed, roarDone, shouted, standings, start, stars, summary, waveDone, type Hatch, type KeepState } from "@/lib/arcade/modes/keep";
import { addToAlbum, readAlbum } from "@/lib/arcade/monsters/album";
import { LOUDLINGS, RARITY_NAME, loudling } from "@/lib/arcade/monsters/roster";
import { spokenWords } from "@/lib/speakGames/hear";
import { stopVoice } from "@/lib/speakGames/voice";
import { Gem, tint } from "./HudBits";
import type { ModeProps } from "./modes/mode";
import { KeepWorld } from "./monsters/KeepWorld";
import { LoudSong } from "./monsters/LoudSong";
import { QuestionGate, type GateResult } from "./QuestionGate";
import { usable } from "./QuestionPanel";
import { HushAudio, type SoundMode } from "./world/audio";
import "./hush.css";
import "./monsters/keep.css";

/** Loudling Keep takes what every mode takes; `classId`, where the page gives it, keeps one album per class. */
export type LoudlingKeepProps = ModeProps & { classId?: string };

/** What the whole class shouts at the end. */
export const KEEP_SHOUT = "Wake up!";

const wait = (ms: number, signal: AbortSignal) => new Promise<void>((resolve) => {
  if (signal.aborted) { resolve(); return; }
  const t = setTimeout(resolve, ms);
  signal.addEventListener("abort", () => { clearTimeout(t); resolve(); }, { once: true });
});

const thumb = (id: string) => `/arcade/monsters/thumbs/${id}.webp`;

interface Tally { n: number; of: number; woken: number; slipped: number; done: boolean; noEgg: boolean }

export function LoudlingKeep(p: LoudlingKeepProps) {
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
  const tryAbort = useRef<AbortController | null>(null);
  const startedAt = useRef(0);
  const bossUp = useRef(false);
  const alive = useRef(true);

  const [loaded, setLoaded] = useState(false);
  const [paused, setPaused] = useState(false);
  const [sound, setSound] = useState<SoundMode>("all");
  const [wide, setWide] = useState(true);
  const [meter, setMeter] = useState(0);
  const [saved, setSaved] = useState<"" | "saving" | "saved" | string>("");
  const [podiumShown, setPodiumShown] = useState(false);
  const [album, setAlbum] = useState<string[]>(() => run.known);
  const [albumOpen, setAlbumOpen] = useState(false);
  /** the beat this lead-in belongs to, and how far it has got: the Big Hush rising, who is up, then the question */
  const [lead, setLead] = useState<{ beat: string; stage: "boss" | "who" | "go" } | null>(null);
  const [spots, setSpots] = useState<({ x: number; y: number } | null)[]>([]);
  const [card, setCard] = useState<Hatch | null>(null);
  const [tally, setTally] = useState<Tally | null>(null);

  const t = run.current;
  const plan = run.plan;
  const crew = t ? run.crews[t.crew] : null;
  const child = t ? memberOf(run, t.member) : null;
  const colours = useMemo(() => run.crews.map((c) => c.colour), [run.crews]);
  /** one string that changes whenever the game moves on to something the island must show */
  const beat = `${run.phase}|${run.gate}|${run.log.length}|${run.boss?.asked ?? "-"}|${run.picked ?? "-"}`;
  const asking = run.phase === "ask" && lead?.beat === beat && lead.stage === "go";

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
      tryAbort.current?.abort();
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

  useEffect(() => { worldRef.current?.setPaused(paused); if (paused) { tryAbort.current?.abort(); stopVoice(); } }, [paused]);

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
    tryAbort.current?.abort();
    stopVoice();
    audioRef.current?.hush(false);
    apply((s) => answered(s, { ok: r.ok, tryNo: r.tryNo, together: r.together, by: r.by, skipped: r.skipped, teacher: r.teacher }));
  }, [apply]);

  const choose = useCallback((i: number) => {
    if (runRef.current.phase !== "eggs") return;
    tryAbort.current?.abort();
    audioRef.current?.tap();
    apply((s) => pick(s, i));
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
    let poll: ReturnType<typeof setInterval> | null = null;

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
    } else if (s.phase === "eggs" && s.eggs) {
      world.setActive(-1);
      song?.right();
      audio?.crateDrop();
      void world.showEggs(s.eggs.map((e) => e.look));
      const read = () => setSpots([0, 1, 2].map((i) => world.eggOnScreen(i)));
      read();
      poll = setInterval(read, 90);
    } else if (s.phase === "hatched" && s.hatch && s.picked !== null) {
      const h = s.hatch;
      const tower = h.tower >= 0 ? { index: h.tower, t: s.towers[h.tower], grew: h.grew } : null;
      void world.hatch(s.picked, h.monster, tower, {
        onPop: () => { if (!live) return; setCard(h); audio?.crateOpen(true); song?.hatch(h.rarity, h.isNew); },
        onLeave: () => { if (live) setCard(null); },
      }, h.isNew || h.rarity > 1 ? 3 : 2).then(() => {
        if (!live) return;
        if (h.grew) song?.grow(); else audio?.gem();
        later(450, () => apply(proceed));
      });
    } else if (s.phase === "wave" && s.wave) {
      const w = s.wave;
      let woke = 0, slept = 0;
      world.setActive(-1);
      setCard(null);
      setTally({ n: w.n, of: w.hush.length, woken: 0, slipped: 0, done: false, noEgg: !s.last?.ok });
      void world.runWave(w, {
        onWake: () => { woke++; song?.wake(woke); setTally((v) => (v ? { ...v, woken: woke } : v)); },
        onSleep: () => { slept++; song?.tiptoe(); setTally((v) => (v ? { ...v, slipped: slept } : v)); },
      }).then(() => {
        if (!live) return;
        setTally((v) => (v ? { ...v, woken: w.woken, slipped: w.slipped, done: true } : v));
        if (w.slipped === 0) song?.cheer();
        later(1300, () => { setTally(null); apply(waveDone); });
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
      if (poll) clearInterval(poll);
    };
    // one run for every beat of the game, and once more when the island has loaded
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat]);

  // eggs: a number said aloud picks one too
  useEffect(() => {
    if (run.phase !== "eggs" || paused || !usable(p.ear) || !plan.mic) return;
    const ear = p.ear;
    const ac = new AbortController();
    tryAbort.current = ac;
    const which = (text: string) => { const w = spokenWords(text); return w.includes("one") || w.includes("left") || w.includes("first") ? 0 : w.includes("two") || w.includes("middle") || w.includes("second") ? 1 : w.includes("three") || w.includes("right") || w.includes("third") ? 2 : -1; };
    void (async () => {
      await wait(900, ac.signal);
      if (ac.signal.aborted) return;
      const got = await ear.hear({ kind: "name", phrases: ["one", "two", "three", "left", "middle", "right"], seconds: 12, enough: (text) => which(text) >= 0, signal: ac.signal });
      if (!ac.signal.aborted && which(got.text) >= 0) choose(which(got.text));
    })();
    return () => ac.abort();
  }, [run.phase, run.log.length, paused]); // eslint-disable-line react-hooks/exhaustive-deps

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
    return () => { clearInterval(id); worldRef.current?.voice(0); };
  }, [run.phase, paused, p.ear, wake]);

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
      else if (s.phase === "eggs" && ["1", "2", "3"].includes(k)) choose(Number(k) - 1);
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
  const hatchedMonster = card ? loudling(card.monster) : null;
  const hatchTower = card && card.tower >= 0 ? run.towers[card.tower] : null;
  const hatchHost = hatchTower ? loudling(hatchTower.monster) : null;
  const waveNo = Math.min(run.gate, run.gates);

  return (
    <div className="hb-root kp-root" ref={rootRef} role="application" aria-label="Hushbreakers, Loudling Keep">
      <canvas className="hb-canvas" ref={canvasRef} />
      <div className="hb-hud">
        {run.phase !== "ready" && !(run.phase === "podium" && podiumShown) && (
          <>
            <div className="hb-crews" aria-label="Crews">
              {run.crews.map((c) => (
                <div key={c.id} className="hb-glass hb-chip" style={{ ...tint(c.colour), borderColor: c.colour }} data-on={crew?.id === c.id && run.phase !== "podium" && run.phase !== "shout" ? "true" : "false"}>
                  <span className="hb-d">{c.name.toUpperCase()}</span><Gem colour={c.colour} /><span className="hb-d">{c.gems.toLocaleString("en")}</span>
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
                    <div className="hb-track-top"><span>Loudling Keep</span><span>Wave {waveNo} of {run.gates}</span></div>
                    <div className="hb-track-bar">
                      <div className="hb-track-fill" style={{ width: `${(Math.max(0, waveNo - (run.phase === "ask" ? 1 : 0)) / run.gates) * 100}%` }} />
                      {Array.from({ length: run.gates }, (_, i) => <i key={i} style={{ left: `${((i + 1) / run.gates) * 100}%` }} data-done={i + 1 < waveNo ? "true" : "false"} />)}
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
            <div className="kp-story">Sleepy grey Hushlings are walking to the Echo Heart. Answer, hatch a Loudling, and let it sing them awake!</div>
            <div className="hb-roster">
              {run.crews.map((c) => (
                <div key={c.id} className="hb-glass" style={tint(c.colour)}>
                  <h3 className="hb-d">{c.name.toUpperCase()}</h3>
                  <p>{c.members.filter((m) => !m.id.startsWith("crew-")).map((m) => m.name).join(" · ") || "Everyone"}</p>
                </div>
              ))}
            </div>
            <button type="button" className="hb-d hb-cta" onClick={go} disabled={!loaded} autoFocus>{loaded ? "START" : "THE ISLAND IS WAKING..."}</button>
            <button type="button" className="hb-glass kp-album-open" onClick={() => setAlbumOpen(true)}>
              <span className="kp-faces">{LOUDLINGS.filter((m) => have.has(m.id)).slice(0, 5).map((m) => <img key={m.id} src={thumb(m.id)} alt="" />)}</span>
              <span>Our Loudlings: <b className="hb-d">{have.size} of {LOUDLINGS.length}</b></span>
            </button>
            <div className="hb-keys" style={{ marginTop: "calc(var(--u) * 18)" }}>
              {run.gates} waves · {plan.name} · {micOn && plan.mic ? "microphone on" : "no microphone: the teacher confirms spoken answers"} · Teacher: <kbd>Space</kbd> right · <kbd>X</kbd> not yet · <kbd>S</kbd> skip · <kbd>M</kbd> sound
            </div>
            <button type="button" className="hb-ghost" style={{ marginTop: "calc(var(--u) * 14)" }} onClick={p.onClose}>Back</button>
          </div>
        )}

        {albumOpen && (
          <div className="kp-album" role="dialog" aria-label="Our Loudlings">
            <div className="hb-d kp-album-head">OUR LOUDLINGS <span>{have.size} of {LOUDLINGS.length}</span></div>
            <div className="kp-grid">
              {LOUDLINGS.map((m) => {
                const got = have.has(m.id);
                return (
                  <div key={m.id} className="hb-glass kp-cell" data-got={got ? "true" : "false"} data-rarity={m.rarity} style={tint(m.colour)}>
                    <img src={thumb(m.id)} alt={got ? m.name : "A Loudling the class has not hatched yet"} draggable={false} />
                    <b className="hb-d">{got ? m.name : "???"}</b>
                    <small>{RARITY_NAME[m.rarity]}{got ? ` · ${m.sound}` : ""}</small>
                  </div>
                );
              })}
            </div>
            <button type="button" className="hb-d hb-cta" onClick={() => setAlbumOpen(false)} autoFocus>BACK</button>
          </div>
        )}

        {run.phase === "ask" && lead?.beat === beat && lead.stage === "boss" && (
          <div className="hb-ready kp-boss-in">
            <small>The last round</small>
            <div className="hb-d kp-boss-name">THE BIG HUSH!</div>
            <small style={{ color: "#fff" }}>Sing it awake, crews!</small>
          </div>
        )}

        {run.phase === "ask" && lead?.beat === beat && lead.stage === "who" && t && crew && child && (
          <div className="hb-ready" style={tint(crew.colour)}>
            <small>{t.boss ? "Sing to the Big Hush" : `Wave ${t.gate}`} · {crew.name}</small>
            <div className="hb-name">{child.name}</div>
            <small style={{ color: "#fff" }}>{t.boss ? "get ready!" : "answer for an egg!"}</small>
          </div>
        )}

        {asking && t && crew && child && (
          <QuestionGate
            key={`${run.gate}:${run.log.length}:${t.q.id}`}
            q={t.q} set={run.questions} plan={plan} answers={p.answers} ear={p.ear}
            who={{ name: child.name, group: crew.name, colour: crew.colour }}
            label={t.boss ? "Sing to the Big Hush" : `Wave ${t.gate}`}
            paused={paused} fx={fx} seed={p.seed === undefined ? undefined : p.seed + run.log.length * 7 + run.gate}
            words={t.boss ? { right: "A BIG SONG!", missed: "STILL SLEEPY", missedNote: "Everyone will wake it together." } : { right: "AN EGG!", together: "TOGETHER!", missed: "NO EGG THIS TIME", missedNote: "This one comes back later. Your Loudlings sing on!" }}
            onAnswer={(a) => { if (a.ok) songRef.current?.right(); else audioRef.current?.notYet(); }}
            onDone={done}
          />
        )}

        {run.phase === "eggs" && lastCrew && run.last && (
          <>
            <div className="hb-crate-top kp-egg-top" style={tint(lastCrew.colour)}>
              <div className="hb-d kp-plus">+{run.last.gems}</div>
              <div className="hb-d">{lastCrew.name.toUpperCase()}, PICK AN EGG!</div>
              <small>{micOn && plan.mic ? "Say one, two or three" : "Tap one, or press 1, 2 or 3"}{run.last.fullCrew ? " · Everyone has had a turn: +100" : ""}</small>
            </div>
            {[0, 1, 2].map((i) => {
              const at = spots[i];
              return (
                <button key={i} type="button" className="kp-egg" style={{ ...tint(lastCrew.colour), left: `${(at?.x ?? 0.5 + (i - 1) * 0.17) * 100}%`, top: `${(at?.y ?? 0.6) * 100}%` }} onClick={() => choose(i)} aria-label={`Egg ${i + 1}`}>
                  <b className="hb-d">{i + 1}</b>
                </button>
              );
            })}
          </>
        )}

        {card && hatchedMonster && (
          <div className="kp-card" data-rarity={card.rarity} style={tint(hatchedMonster.colour)} role="status" key={run.hatched.length}>
            <div className="kp-card-top">
              <span className="kp-rarity">{RARITY_NAME[card.rarity]}</span>
              {card.isNew && <span className="hb-d kp-new">NEW!</span>}
            </div>
            <div className="hb-d kp-card-name">{hatchedMonster.name}</div>
            <div className="kp-card-says">“{hatchedMonster.sound}”</div>
            <div className="kp-card-what">
              <Gem colour="#ffd166" /><b className="hb-d">+{card.gems}</b>
              <span>
                {card.tower < 0 ? "joins the choir on the castle wall"
                  : card.grew ? `joins ${hatchHost?.name ?? "a Loudling"}: the tower GROWS to size ${card.level}!`
                  : `takes a new tower for ${run.crews[card.crew].name}`}
              </span>
            </div>
          </div>
        )}

        {run.phase === "wave" && tally && (
          <div className="kp-tally" data-done={tally.done ? "true" : "false"} key={`w${tally.n}`}>
            <small>Wave {tally.n}{tally.noEgg && !tally.done ? " · your Loudlings sing on" : ""}</small>
            {tally.done ? (
              <div className="hb-d kp-tally-big">{tally.slipped === 0 ? "ALL AWAKE!" : tally.woken === 0 ? "SHHH... STILL ASLEEP" : `${tally.woken} AWAKE!`}</div>
            ) : (
              <div className="hb-d kp-tally-big"><span key={tally.woken} className="kp-tick">{tally.woken}</span> of {tally.of} awake</div>
            )}
            {tally.done && tally.slipped > 0 && <small style={{ color: "#fff" }}>{tally.slipped} tiptoed past, fast asleep. You will wake them at the end.</small>}
            {tally.done && tally.slipped === 0 && <small style={{ color: "#fff" }}>Every Hushling got its colour back.</small>}
          </div>
        )}

        {run.phase === "roar" && run.last && lastCrew && (
          <div className="hb-banner kp-roar" style={{ ...tint(lastCrew.colour), right: 0 }} key={run.log.length}>
            {run.last.ok ? (
              <>
                <div className="hb-d">+{run.last.gems}</div>
                <small className="hb-d">{lastCrew.name} sang to the Big Hush!{run.last.doubled ? " Double for the crew that was behind." : ""}{run.last.fullCrew ? " Everyone has had a turn: +100" : ""}</small>
              </>
            ) : <small className="hb-d" style={{ color: "#d9b8ff" }}>Still sleepy. Everyone will wake it together!</small>}
          </div>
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

        {run.phase === "podium" && podiumShown && (
          <div className="hb-center kp-end">
            <div className="hb-d hb-title" style={{ fontSize: "calc(var(--u) * 92)" }}>THE ISLAND IS AWAKE!</div>
            <div className="kp-stars" role="img" aria-label={`${starCount} of 3 stars`}>
              {[1, 2, 3].map((n) => <Star key={n} on={n <= starCount} delay={0.5 + (n - 1) * 0.45} />)}
            </div>
            <div className="hb-sub">Your Loudlings woke {run.woken} of {run.walked} Hushlings · you woke the rest together</div>
            <div className="kp-end-row">
              {standings(run).map((s) => (
                <div key={s.crew.id} className="hb-glass kp-place" style={tint(s.crew.colour)}>
                  <small>{["1st", "2nd", "3rd", "4th"][s.place - 1]}</small>
                  <h3 className="hb-d">{s.crew.name.toUpperCase()}</h3>
                  <div className="hb-d hb-gems">{s.crew.gems.toLocaleString("en")}</div>
                </div>
              ))}
            </div>
            <button type="button" className="hb-glass kp-album-open" onClick={() => setAlbumOpen(true)}>
              <span className="kp-faces">{fresh.slice(0, 6).map((id) => <img key={id} src={thumb(id)} alt="" />)}</span>
              <span>{fresh.length > 0 ? <><b className="hb-d">{fresh.length} new</b> · </> : null}Our Loudlings: <b className="hb-d">{have.size} of {LOUDLINGS.length}</b></span>
            </button>
            <div className="hb-keys" style={{ marginTop: "calc(var(--u) * 14)" }} role="status">
              {saved === "saving" ? "Saving the game..." : saved === "saved" ? "This game is saved for the class." : saved ? `Not saved: ${saved}` : ""}
            </div>
            <button type="button" className="hb-d hb-cta" onClick={p.onClose}>DONE</button>
          </div>
        )}

        {run.phase !== "ready" && run.phase !== "podium" && run.phase !== "shout" && (
          <div className="hb-foot">
            <div className="hb-glass hb-chip kp-count"><span style={{ opacity: 0.7 }}>AWAKE</span><b className="hb-d" key={run.woken}>{run.woken}</b>{run.asleep > 0 && <><span style={{ opacity: 0.7 }}>ASLEEP</span><b className="hb-d" style={{ color: "#b9b4d6" }}>{run.asleep}</b></>}</div>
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

function Star({ on, delay }: { on: boolean; delay: number }) {
  return (
    <svg viewBox="0 0 100 100" className="kp-star" data-on={on ? "true" : "false"} style={{ animationDelay: `${delay}s` }} aria-hidden="true">
      <path d="M50 6 62.5 35.5 94 38.5 70 59.5 77.5 91 50 74 22.5 91 30 59.5 6 38.5 37.5 35.5Z" />
    </svg>
  );
}

async function toggleFull(el: HTMLElement | null) {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await el?.requestFullscreen?.();
  } catch { /* the browser said no: the game still fills the window */ }
}

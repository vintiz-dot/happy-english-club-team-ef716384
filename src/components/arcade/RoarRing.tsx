/**
 * Hushbreakers, Roar Ring: the monster-arena game for the class screen (owner, 11 Dec 2026: "kids love monsters,
 * so build around that"; "i need the game to give the students dopamine rush"). The rules are
 * lib/arcade/modes/ring.ts and the ring is monsters/RingWorld.ts; this file is the screen between them.
 *
 * World aesthetic: Festival Tournament Ring & Brass Gong Arena (`data-monster-theme="ring"`). Festival pennant
 * bunting & lacquered wooden ring-post framing, crimson-terracotta & championship-gold ticket/scoreboard cards,
 * a hammered brass gong round badge, active corner-champion `<GameAvatar>` on turn cards, and `<CrewAvatarStack>`
 * on the final Ring podium.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { reward, soft, stagger, useMotionLevel } from "@/components/fx/motion";
import { albumOf, answered, begin, memberOf, met, roarDone, shouted, standings, start, stars, summary, wokeDone, RING, type RingState, type Woke } from "@/lib/arcade/modes/ring";
import { addToAlbum, readAlbum } from "@/lib/arcade/monsters/album";
import { RARITY_NAME, loudling } from "@/lib/arcade/monsters/roster";
import { stopVoice } from "@/lib/speakGames/voice";
import { CrewAvatarStack, GameAvatar, lookupPlayerAvatar } from "./GameAvatar";
import { Gem, tint } from "./HudBits";
import type { ModeProps } from "./modes/mode";
import { Album, AlbumButton, RaritySeal, RingGongBadge, RingPennantBunting, ShoutMeter, Stars, thumb, toggleFull, useShout } from "./monsters/Bits";
import { LoudSong } from "./monsters/LoudSong";
import { RingWorld } from "./monsters/RingWorld";
import { QuestionGate, type GateResult } from "./QuestionGate";
import { usable } from "./QuestionPanel";
import { HushAudio, type SoundMode } from "./world/audio";
import "./hush.css";
import "./monsters/monsters.css";

/** Roar Ring takes what every mode takes. `classId`, where the page gives it, keeps one album of Loudlings per class. */
export type RoarRingProps = ModeProps;

/** What the whole class shouts at the end. */
export const RING_SHOUT = "Wake up!";

type Lead = { beat: string; stage: "giant" | "boss" | "who" | "go" };

export function RoarRing(p: RoarRingProps) {
  const still = useMotionLevel() !== "full";
  const micOn = usable(p.ear);
  const seed = useMemo(() => p.seed ?? Math.floor(Math.random() * 1e9) + 1, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [run, setRun] = useState<RingState>(() => start({ players: p.players, crews: p.crews, questions: p.questions, plan: p.plan, gates: p.gates, seed, known: readAlbum(p.classId) }));
  const runRef = useRef(run);
  runRef.current = run;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<RingWorld | null>(null);
  const audioRef = useRef<HushAudio | null>(null);
  const songRef = useRef<LoudSong | null>(null);
  const startedAt = useRef(0);
  const bossUp = useRef(false);
  const giantOn = useRef(0);
  const alive = useRef(true);

  const [loaded, setLoaded] = useState(false);
  const [paused, setPaused] = useState(false);
  const [sound, setSound] = useState<SoundMode>("all");
  const [wide, setWide] = useState(true);
  const [saved, setSaved] = useState<"" | "saving" | "saved" | string>("");
  const [podiumShown, setPodiumShown] = useState(false);
  const [album, setAlbum] = useState<string[]>(() => run.known);
  const [albumOpen, setAlbumOpen] = useState(false);
  const [lead, setLead] = useState<Lead | null>(null);
  /** champions whose egg has cracked, in the opening */
  const [out, setOut] = useState<number[]>([]);
  /** roars of the one being watched that have landed, and whether its champion has been seen to grow */
  const [hits, setHits] = useState(0);
  const [grown, setGrown] = useState(false);
  const [card, setCard] = useState<Woke | null>(null);

  const t = run.current;
  const plan = run.plan;
  const crew = t ? run.crews[t.crew] : null;
  const child = t ? memberOf(run, t.member) : null;
  const colours = useMemo(() => run.crews.map((c) => c.colour), [run.crews]);
  const beat = `${run.phase}|${run.gate}|${run.log.length}|${run.boss?.asked ?? "-"}|${run.giant?.n ?? "-"}`;
  const asking = run.phase === "ask" && lead?.beat === beat && lead.stage === "go";

  const apply = useCallback((fn: (s: RingState) => RingState) => {
    const next = fn(runRef.current);
    if (next !== runRef.current) { runRef.current = next; setRun(next); }
    return next;
  }, []);

  // ------------------------------------------------------------------ the ring and the sound

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    alive.current = true;
    const calm = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const world = new RingWorld(canvas, { crews: colours, seed, quality: p.quality, calm });
    worldRef.current = world;
    const audio = new HushAudio();
    audioRef.current = audio;
    const song = new LoudSong();
    songRef.current = song;
    song.on = audio.mode !== "off";
    setSound(audio.mode);
    let mine = true;
    void world.ready.then(() => { if (mine) setLoaded(true); });
    (window as unknown as { __ring?: unknown }).__ring = { stats: () => world.stats(), state: () => runRef.current, census: () => world.census(), world };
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
      delete (window as unknown as { __ring?: unknown }).__ring;
    };
    // the ring is built once for the game's crews
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { worldRef.current?.setPaused(paused); if (paused) stopVoice(); }, [paused]);

  // the ring keeps to the left only while the question card is on the right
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
    setHits(0); setGrown(false);
    apply((s) => answered(s, { ok: r.ok, tryNo: r.tryNo, together: r.together, by: r.by, skipped: r.skipped, teacher: r.teacher }));
  }, [apply]);

  const wake = useCallback(() => {
    if (runRef.current.phase !== "shout") return;
    const next = apply(shouted);
    audioRef.current?.win();
    audioRef.current?.hush(false);
    setAlbum(addToAlbum(albumOf(next), p.classId));
    const world = worldRef.current;
    if (!world) { setPodiumShown(true); return; }
    void world.wakeAll().then(() => { if (alive.current) setPodiumShown(true); });
  }, [apply, p.classId]);

  const fx = useMemo(() => ({
    hush: (on: boolean) => audioRef.current?.hush(on),
    duck: (on: boolean) => audioRef.current?.duck(on),
    tick: () => audioRef.current?.tick(),
    tap: () => audioRef.current?.tap(),
  }), []);

  // ------------------------------------------------------------------ what each step of the game starts in the ring

  useEffect(() => {
    const world = worldRef.current;
    if (!world) return;
    const audio = audioRef.current, song = songRef.current;
    const s = runRef.current;
    let live = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (ms: number, fn: () => void) => { timers.push(setTimeout(() => { if (live) fn(); }, ms)); };

    if (s.phase === "meet") {
      setOut([]);
      void world.meet(s.champs.map((c) => ({ crew: c.crew, monster: c.monster })), (c) => {
        if (!live) return;
        setOut((v) => [...v, c]);
        audio?.crateOpen(true); song?.hatch(1, false);
      }).then(() => { if (live) later(900, () => apply(met)); });
    } else if (s.phase === "ask" && s.current) {
      world.setActive(s.current.crew);
      setCard(null);
      const who = () => { setLead({ beat, stage: "who" }); later(1500, () => setLead({ beat, stage: "go" })); };
      if (s.current.boss) {
        if (!bossUp.current) {
          bossUp.current = true;
          setLead({ beat, stage: "boss" });
          audio?.bossHit();
          void world.bossRise().then(() => { if (live) later(900, who); });
        } else { world.view("boss"); who(); }
      } else if (s.giant && giantOn.current !== s.giant.n) {
        giantOn.current = s.giant.n;
        setLead({ beat, stage: "giant" });
        audio?.crateDrop();
        void world.dropGiant(s.giant.look, s.giant.got / s.giant.need).then(() => { if (live) later(1100, who); });
      } else { world.view("ring"); who(); }
    } else if (s.phase === "roar" && s.roar) {
      const r = s.roar;
      world.setActive(-1);
      if (r.boss) {
        if (r.power > 0) audio?.bossHit();
        void (async () => {
          if (r.grew) await world.growChampion(r.crew, r.level, () => { if (!live) return; setGrown(true); song?.grow(); });
          await world.bossRoar(r.power > 0, r.crew, 0.85 / Math.max(1, s.boss?.rounds ?? 1));
          if (live) later(500, () => apply(roarDone));
        })();
      } else if (r.power > 0 && s.giant) {
        const base = s.giant.got - r.power;
        void world.roar({ crew: r.crew, power: r.power, grew: r.grew, level: r.level }, s.giant.got / s.giant.need, {
          onGrow: () => { if (!live) return; setGrown(true); song?.grow(); },
          onHit: (k) => { if (!live) return; setHits(k + 1); song?.wake(base + k + 1); audio?.gem(); },
        }).then(() => { if (live) later(r.woke ? 150 : 700, () => apply(roarDone)); });
      } else {
        song?.tiptoe();
        void world.snore().then(() => { if (live) later(600, () => apply(roarDone)); });
      }
    } else if (s.phase === "woke" && s.woke) {
      const w = s.woke;
      void world.reveal(() => { if (!live) return; setCard(w); audio?.crateOpen(true); song?.hatch(Math.max(2, w.rarity), w.isNew); })
        .then(() => new Promise<void>((res) => { later(w.isNew || w.rarity > 1 ? 3200 : 2500, res); }))
        .then(() => { if (!live) return; setCard(null); return world.toStands(); })
        .then(() => { if (live) apply(wokeDone); });
    } else if (s.phase === "shout") {
      world.setActive(-1);
      audio?.hush(true);
      if (!bossUp.current) { bossUp.current = true; void world.bossRise(); } else world.view("boss");
    }
    return () => { live = false; timers.forEach(clearTimeout); };
    // one run for every beat of the game
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat]);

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
      else if (s.phase === "shout" && space) { e.preventDefault(); wake(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ------------------------------------------------------------------ the screen

  const boss = !!t?.boss || (run.phase === "roar" && !!run.roar?.boss) || run.phase === "shout";
  const roar = run.phase === "roar" ? run.roar : null;
  const roarCrew = roar ? run.crews[roar.crew] : null;
  const roarChamp = roar ? loudling(run.champs[roar.crew].monster) : null;
  const activeChamp = t ? loudling(run.champs[t.crew]?.monster ?? "") : null;
  const nextUp = useMemo(() => {
    if (!t || run.crews.length < 2) return null;
    const c = run.crews[(t.crew + 1) % run.crews.length];
    const m = c.members[c.next];
    return { id: m && !m.id.startsWith("crew-") ? m.id : undefined, name: m?.name ?? c.name, colour: c.colour, isReal: !!m && !m.id.startsWith("crew-") };
  }, [t, run.crews]);
  const soundLabel = sound === "all" ? "Sound: on" : sound === "effects" ? "Sound: effects" : "Sound: off";
  const have = useMemo(() => new Set(album), [album]);
  const fresh = useMemo(() => (run.phase === "podium" ? albumOf(run).filter((id) => !run.known.includes(id)) : []), [run]);
  const starCount = stars(run);
  const woken = card ? loudling(card.monster) : null;
  const turnNo = Math.min(run.gate, run.gates);
  // the giant's meter shows a roar as it lands, not when the rules counted it
  const shownGot = run.giant ? Math.max(0, run.giant.got - (roar && !roar.boss ? Math.max(0, roar.power - hits) : 0)) : 0;
  const showLevel = (c: number) => (roar && roar.crew === c && roar.grew && !grown ? roar.level - 1 : run.champs[c].level);

  return (
    <div className="hb-root kp-root rr-root" data-monster-theme="ring" ref={rootRef} role="application" aria-label="Hushbreakers, Roar Ring" data-crews={run.crews.length}>
      <canvas className="hb-canvas" ref={canvasRef} />
      <div className="hb-hud">
        <div className="rr-bunting-bar" aria-hidden="true">
          <RingPennantBunting />
        </div>

        {run.phase !== "ready" && !(run.phase === "podium" && podiumShown) && (
          <>
            <div className="hb-crews" aria-label="Crews">
              {run.crews.map((c) => {
                const champ = run.champs[c.id];
                const shown = run.phase !== "meet" || out.includes(c.id);
                return (
                  <div key={c.id} className="hb-glass hb-chip rr-chip" style={{ ...tint(c.colour), borderColor: c.colour }} data-on={crew?.id === c.id && run.phase === "ask" ? "true" : "false"}>
                    {shown && <img className="rr-face" src={thumb(champ.monster)} alt="" />}
                    <span className="hb-d">{c.name.toUpperCase()}</span><Gem colour={c.colour} /><span className="hb-d">{c.gems.toLocaleString("en")}</span>
                    {shown && <span className="rr-size" aria-label={`Champion size ${showLevel(c.id)}`}>{[1, 2, 3].map((n) => <i key={n} data-on={n <= showLevel(c.id) ? "true" : "false"} />)}</span>}
                  </div>
                );
              })}
            </div>
            {run.phase !== "podium" && run.phase !== "meet" && (
              <div className="hb-track rr-gong-track">
                <RingGongBadge turn={turnNo} totalTurns={run.gates} boss={boss} />
                <div className="rr-track-body">
                  {boss && run.boss ? (
                    <>
                      <div className="hb-track-top"><span>Grand Finale · The Big Hush</span><span>{run.boss.hits} of {run.boss.rounds} gong roars</span></div>
                      <div className="hb-track-bar"><div className="hb-track-fill" style={{ width: `${(run.boss.hits / Math.max(1, run.boss.rounds)) * 100}%` }} /></div>
                    </>
                  ) : (
                    <>
                      <div className="hb-track-top">
                        <span>Brass Gong Boutique · Bout {turnNo} of {run.gates}</span>
                        <span>{run.wokenGiants.length} {run.wokenGiants.length === 1 ? "Giant" : "Giants"} Woken</span>
                      </div>
                      <div className="hb-track-bar">
                        <div className="hb-track-fill" style={{ width: `${(Math.max(0, turnNo - (run.phase === "ask" ? 1 : 0)) / run.gates) * 100}%` }} />
                        {Array.from({ length: run.gates }, (_, i) => <i key={i} style={{ left: `${((i + 1) / run.gates) * 100}%` }} data-done={i + 1 < turnNo ? "true" : "false"} />)}
                      </div>
                    </>
                  )}
                </div>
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
          <div className="hb-center kp-ready rr-ready">
            <div className="rr-ready-emblem">
              <RingGongBadge turn={1} totalTurns={run.gates} />
            </div>
            <div className="hb-sub">Festival Tournament Ring &amp; Brass Gong Arena · {p.title}</div>
            <div className="hb-d hb-title kp-title rr-title">ROAR RING</div>
            <div className="kp-story rr-story">A sleepy giant is snoring inside the wooden ring posts! Strike the brass gong with right answers so your corner champion roars it back to colour. Who is hiding under the grey?</div>
            <div className="hb-roster rr-ring-roster">
              {run.crews.map((c, idx) => (
                <div key={c.id} className="hb-glass rr-ticket-card" style={tint(c.colour)}>
                  <div className="rr-ticket-head">
                    <span>Corner #{idx + 1} · Ring Contenders</span>
                    <h3 className="hb-d">{c.name.toUpperCase()}</h3>
                  </div>
                  <CrewAvatarStack members={c.members} players={p.players} colour={c.colour} />
                  <p>{c.members.filter((m) => !m.id.startsWith("crew-")).map((m) => m.name).join(" · ") || "Everyone"}</p>
                </div>
              ))}
            </div>
            <button type="button" className="hb-d hb-cta" onClick={go} disabled={!loaded} autoFocus>{loaded ? "START" : "THE RING IS WAKING..."}</button>
            <AlbumButton theme="ring" have={have} faces={album.slice(-5)} onOpen={() => setAlbumOpen(true)} />
            <div className="hb-keys" style={{ marginTop: "calc(var(--u) * 16)" }}>
              {run.gates} tournament turns · {plan.name} · {micOn && plan.mic ? "microphone on" : "no microphone: the teacher confirms spoken answers"} · Teacher: <kbd>Space</kbd> right · <kbd>X</kbd> not yet · <kbd>S</kbd> skip · <kbd>M</kbd> sound
            </div>
            <button type="button" className="hb-ghost" style={{ marginTop: "calc(var(--u) * 12)" }} onClick={p.onClose}>Back</button>
          </div>
        )}

        {albumOpen && <Album theme="ring" have={have} onClose={() => setAlbumOpen(false)} />}

        {run.phase === "meet" && (
          <>
            <div className="hb-crate-top rr-meet-banner">
              <div className="hb-d">MEET YOUR CORNER CHAMPIONS!</div>
              <small>Sound the gong: they grow at 2 and 4 right answers</small>
            </div>
            <div className="rr-meet">
              {run.crews.filter((c) => out.includes(c.id)).map((c, idx) => {
                const m = loudling(run.champs[c.id].monster);
                return (
                  <motion.div
                    key={c.id}
                    initial={still ? false : { opacity: 0, y: 20, scale: 0.9 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ ...reward, delay: still ? 0 : stagger(idx) }}
                    className="hb-glass rr-meet-card rr-ticket-card"
                    style={{ ...tint(c.colour), borderColor: c.colour }}
                  >
                    <small>{c.name} Corner</small>
                    {m && <img className="rr-meet-thumb" src={thumb(m.id)} alt="" draggable={false} />}
                    <b className="hb-d">{m?.name ?? "?"}</b>
                    <span>“{m?.sound ?? ""}”</span>
                  </motion.div>
                );
              })}
            </div>
          </>
        )}

        {run.phase === "ask" && lead?.beat === beat && lead.stage === "giant" && run.giant && (
          <motion.div initial={still ? false : { opacity: 0, scale: 0.9, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={soft} className="hb-ready kp-boss-in rr-giant-in">
            <small>{run.giant.n === 1 ? "Into the tournament ring" : `Ring Bout · Giant ${run.giant.n}`}</small>
            <div className="hb-d kp-boss-name">{run.giant.n === 1 ? "A SNORER!" : "ANOTHER SNORER!"}</div>
            <small className="kp-lead-note">{run.giant.need} gong roars will wake it. Who is it?</small>
          </motion.div>
        )}

        {run.phase === "ask" && lead?.beat === beat && lead.stage === "boss" && (
          <motion.div initial={still ? false : { opacity: 0, scale: 0.9, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={soft} className="hb-ready kp-boss-in rr-giant-in">
            <small>Championship Finale</small>
            <div className="hb-d kp-boss-name">THE BIG HUSH!</div>
            <small className="kp-lead-note">Sound every gong &amp; roar it awake, crews!</small>
          </motion.div>
        )}

        {run.phase === "ask" && lead?.beat === beat && lead.stage === "who" && t && crew && child && (
          <motion.div initial={still ? false : { opacity: 0, scale: 0.92, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={soft} className="hb-ready rr-turn-wrap" style={tint(crew.colour)}>
            <div className="rr-turn-ticket rr-ticket-card">
              <div className="rr-ticket-head">
                <span>{t.boss ? "Grand Gong Finale" : `Corner Contender · Turn ${t.gate} of ${run.gates}`}</span>
              </div>
              <div className="rr-turn-body">
                <GameAvatar name={child.name} avatarUrl={lookupPlayerAvatar(p.players, child)} colour={crew.colour} className="hb-face hb-face-lg" />
                <div className="rr-turn-meta">
                  <small>{crew.name} Corner</small>
                  <div className="hb-name">{child.name}</div>
                  <span className="rr-turn-cta">{t.boss ? "roar at the Big Hush!" : "answer to sound the brass gong!"}</span>
                </div>
                {activeChamp && (
                  <div className="rr-corner-champ" aria-hidden="true">
                    <img src={thumb(activeChamp.id)} alt="" draggable={false} />
                    <b className="hb-d">{activeChamp.name} · Lv.{showLevel(t.crew)}</b>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {(run.phase === "ask" || run.phase === "roar") && run.giant && !boss && !(lead?.beat === beat && lead.stage === "giant") && (
          <div className="rr-meter" data-side={asking ? "true" : "false"} aria-label={`The giant has ${shownGot} of ${run.giant.need} roars`}>
            <div className="rr-meter-top">
              <small>Snorer #{run.giant.n} · Gong Resonance</small>
              <b className="hb-d">{shownGot}/{run.giant.need}</b>
            </div>
            <div className="rr-pips">{Array.from({ length: run.giant.need }, (_, i) => <i key={i} data-on={i < shownGot ? "true" : "false"} />)}</div>
          </div>
        )}

        {asking && t && crew && child && (
          <QuestionGate
            key={`${run.gate}:${run.log.length}:${t.q.id}`}
            q={t.q} set={run.questions} plan={plan} answers={p.answers} ear={p.ear}
            who={{ id: child.id, name: child.name, avatarUrl: lookupPlayerAvatar(p.players, child), group: crew.name, colour: crew.colour }}
            label={t.boss ? "Roar at the Big Hush" : `Turn ${t.gate}`}
            paused={paused} fx={fx} seed={p.seed === undefined ? undefined : p.seed + run.log.length * 7 + run.gate}
            words={t.boss ? { right: "A BIG ROAR!", missed: "STILL SLEEPY", missedNote: "Everyone will wake it together." } : { right: "ROAR!", together: "TOGETHER!", missed: "NO ROAR THIS TIME", missedNote: "This one comes back later." }}
            onAnswer={(a) => { if (a.ok) songRef.current?.right(); else audioRef.current?.notYet(); }}
            onDone={done}
          />
        )}

        {roar && roarCrew && run.last && (
          <motion.div initial={still ? false : { opacity: 0, scale: 0.88 }} animate={{ opacity: 1, scale: 1 }} transition={reward} className="hb-banner kp-roar rr-roar-banner" style={{ ...tint(roarCrew.colour), right: 0 }} key={`${run.log.length}:${grown ? "g" : ""}`}>
            {roar.power > 0 ? (
              <>
                <div className="hb-d">+{run.last.gems}</div>
                <small className="hb-d">
                  {roar.grew && grown ? `${roarChamp?.name ?? "The champion"} GREW! ` : ""}
                  {roar.boss ? `${roarCrew.name} struck the gong at the Big Hush!` : `${roarChamp?.name ?? roarCrew.name} roars${roar.power > 1 ? ` x${roar.power}` : ""} for ${roarCrew.name}!`}
                  {run.last.fullCrew ? " Everyone has had a turn: +100" : ""}
                </small>
              </>
            ) : <small className="hb-d" style={{ color: "var(--hb-soft-violet)" }}>{roar.boss ? "Still sleepy. Everyone will wake it together!" : "Snore... the gong stays still. That question comes back later."}</small>}
          </motion.div>
        )}

        {card && woken && (
          <motion.div initial={still ? false : { opacity: 0, y: 28, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={reward} className="kp-card rr-woke-card" data-rarity={card.rarity} style={tint(woken.colour)} role="status" key={card.n}>
            <div className="kp-card-top">
              <RaritySeal rarity={card.rarity} />
              <span className="kp-rarity">{RARITY_NAME[card.rarity]} Ring Giant</span>
              {card.isNew && <span className="hb-d kp-new">NEW!</span>}
            </div>
            <div className="kp-card-hero">
              <img className="kp-card-thumb" src={thumb(woken.id)} alt="" draggable={false} />
              <div>
                <div className="hb-d kp-card-name">{woken.name}</div>
                <div className="kp-card-says">“{woken.sound}”</div>
              </div>
            </div>
            <div className="kp-card-what">
              <Gem colour="var(--hb-gold)" /><b className="hb-d">+{RING.wakeBonus}</b>
              <span>championship bonus for every corner: you woke it together!</span>
            </div>
          </motion.div>
        )}

        {run.phase === "shout" && (
          <div className="hb-center kp-shout rr-shout">
            <RingGongBadge turn={run.gates} totalTurns={run.gates} boss />
            <div className="hb-sub">Sound the Grand Gong together, as loud as you can</div>
            <div className="hb-d hb-title" style={{ fontSize: "calc(var(--u) * 144)" }}>{RING_SHOUT.toUpperCase()}</div>
            {micOn ? <ShoutMeter meter={meter} theme="ring" /> : null}
            <button type="button" className="hb-d hb-cta" onClick={wake}>WE SAID IT!</button>
            <div className="hb-keys" style={{ marginTop: "calc(var(--u) * 14)" }}>Teacher: <kbd>Space</kbd> when the class has shouted</div>
          </div>
        )}

        {run.phase === "podium" && podiumShown && !albumOpen && (
          <div className="hb-center kp-end rr-end">
            <div className="hb-d hb-title kp-end-title rr-title">THE RING IS AWAKE!</div>
            <Stars count={starCount} theme="ring" />
            <div className="hb-sub">Your corner champions woke {run.wokenGiants.length} {run.wokenGiants.length === 1 ? "giant" : "giants"} · you roared the Big Hush awake together</div>
            <div className="kp-end-row rr-end-row">
              {standings(run).map((s, idx) => {
                const champ = run.champs[s.crew.id];
                return (
                  <motion.div
                    key={s.crew.id}
                    initial={still ? false : { opacity: 0, y: 24, scale: 0.94 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ ...reward, delay: still ? 0 : stagger(idx) }}
                    className="hb-glass kp-place rr-place rr-ticket-card"
                    style={tint(s.crew.colour)}
                  >
                    <div className="rr-ticket-head">
                      <small>{["1st Corner", "2nd Corner", "3rd Corner", "4th Corner"][s.place - 1]}</small>
                      <h3 className="hb-d">{s.crew.name.toUpperCase()}</h3>
                    </div>
                    <div className="rr-podium-champ">
                      {champ && <img src={thumb(champ.monster)} alt="" draggable={false} />}
                      <CrewAvatarStack members={s.crew.members} players={p.players} colour={s.crew.colour} max={5} />
                    </div>
                    <div className="kp-place-gems">
                      <Gem colour={s.crew.colour} />
                      <span className="hb-d hb-gems">{s.crew.gems.toLocaleString("en")}</span>
                    </div>
                  </motion.div>
                );
              })}
            </div>
            <AlbumButton theme="ring" have={have} faces={fresh.length ? fresh : run.wokenGiants} fresh={fresh.length} onOpen={() => setAlbumOpen(true)} />
            <div className="hb-keys" style={{ marginTop: "calc(var(--u) * 12)" }} role="status">
              {saved === "saving" ? "Saving the game..." : saved === "saved" ? "This game is saved for the class." : saved ? `Not saved: ${saved}` : ""}
            </div>
            <button type="button" className="hb-d hb-cta" onClick={p.onClose}>DONE</button>
          </div>
        )}

        {run.phase === "ask" && nextUp && (
          <div className="hb-foot">
            <div className="hb-glass hb-chip hb-next rr-next-contender" style={tint(nextUp.colour)}>
              <span className="kp-foot-kicker">NEXT CONTENDER</span>
              {nextUp.isReal && <GameAvatar name={nextUp.name} avatarUrl={lookupPlayerAvatar(p.players, nextUp)} colour={nextUp.colour} className="hb-face hb-face-xs" />}
              <span className="hb-name" style={{ color: nextUp.colour }}>{nextUp.name}</span>
            </div>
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

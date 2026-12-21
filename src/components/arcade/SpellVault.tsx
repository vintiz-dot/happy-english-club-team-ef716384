/**
 * Hushbreakers: Spell Vault, the word grid (owner, 11 Dec 2026). The rules are lib/arcade/spellVault.ts; the word
 * list that says whether a try is a real English word is lib/arcade/words.ts.
 *
 * The screen: the clue (the teacher's question, its picture) on the left, the grid in the middle (one column for
 * each letter, one row for each try), the letters below it. The child whose turn it is types on the keyboard or
 * taps the letters; TRY lights the row. A try that is not a real word, spelled right, is handed back with the
 * reason and costs no row. In class the teacher may let a word count that the list does not know (the teacher's
 * word is final, as in every mode), show the clue early, or open the vault to move on. When the word is found or
 * the rows run out, the word is spelled out with the explanation, and said aloud.
 *
 * The lit letters are this game's own: a gold tile with a dot for the right place, a blue tile with a ring for a
 * letter that is in the word somewhere else, a dark tile for a letter that is not in it. Shape as well as colour,
 * so no child needs to tell the colours apart.
 */
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PipImage } from "@/components/fx/PipImage";
import { VAULT, keysOf, nextWord, over, showClue, speller, standings, startVault, tryWord, vaultSummary, type Mark, type TryResult, type VaultState } from "@/lib/arcade/spellVault";
import { loadWords } from "@/lib/arcade/words";
import { sayAloud, stopVoice } from "@/lib/speakGames/voice";
import { safeHttpUrl } from "@/lib/safeUrl";
import { GameAvatar, lookupPlayerAvatar } from "./GameAvatar";
import { Gem, tint } from "./HudBits";
import { useGateLog } from "./GateLog";
import type { ModeProps } from "./modes/mode";
import type { Question } from "@/lib/arcade/types";
import "./hush.css";
import "./spellVault.css";
import type { VaultScene } from "./vault/VaultPlayer";

// Remotion and the scenes load only when a Spell Vault game is open
const VaultPlayer = lazy(() => import("./vault/VaultPlayer"));

const KEYS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
const MARK_WORD: Record<Mark, string> = { here: "right place", near: "in the word, another place", out: "not in the word" };

type Phase = "ready" | "play" | "reveal" | "podium";

/** A picture from the set: a path on this site, or an https link (lib/safeUrl). */
const pictureSrc = (p: string) => (p.startsWith("/") && !p.startsWith("//") ? p : safeHttpUrl(p) ?? "");

/** A short chime made in the browser: nothing to download, and quiet when the sound is off. */
function chime(on: boolean, notes: number[], gap = 0.09) {
  if (!on || typeof window === "undefined") return;
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    notes.forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "triangle"; o.frequency.value = f;
      const t = ctx.currentTime + i * gap;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.4);
    });
    setTimeout(() => { void ctx.close(); }, notes.length * gap * 1000 + 600);
  } catch { /* no sound on this device: the game plays the same */ }
}

export function SpellVault(p: ModeProps) {
  const seed = useMemo(() => p.seed ?? Math.floor(Math.random() * 1e9) + 1, [p.seed]);
  // the class screen plays in crews, or one child alone (owner: "solo and team mode"); at home it is always one child
  const [style, setStyle] = useState<"team" | "solo">(p.plan.solo || p.players.length <= 1 ? "solo" : "team");
  const [soloId, setSoloId] = useState<string>(p.players[0]?.id ?? "");
  // a ready-made book set in play: the words of the earlier units of the same book (the Games page passes them;
  // read defensively, a mission at home and a teacher's own set have none)
  const given = (p as ModeProps & { earlier?: Question[] }).earlier;
  const earlier = Array.isArray(given) ? given : undefined;
  const build = useCallback((st: "team" | "solo", who: string) => {
    const one = p.players.find((x) => x.id === who) ?? p.players[0];
    return st === "solo"
      ? startVault({ players: one ? [one] : [], crews: 1, questions: p.questions, plan: p.plan, gates: p.gates, seed, earlier })
      : startVault({ players: p.players, crews: p.crews, questions: p.questions, plan: p.plan, gates: p.gates, seed, earlier });
  }, [p.players, p.crews, p.questions, p.plan, p.gates, seed, earlier]);
  const [game, setGame] = useState<VaultState>(() => build(style, soloId));
  const gameRef = useRef(game);
  gameRef.current = game;
  const set = useCallback((g: VaultState) => { gameRef.current = g; setGame(g); }, []);

  const [phase, setPhase] = useState<Phase>("ready");
  const [typed, setTyped] = useState("");
  const [note, setNote] = useState<{ text: string; notWord?: string } | null>(null);
  const [shake, setShake] = useState(0);
  const [words, setWords] = useState<Set<string> | null>(null);
  const [wordsFailed, setWordsFailed] = useState(false);
  const [sound, setSound] = useState(true);
  const [paused, setPaused] = useState(false);
  const [saved, setSaved] = useState("");
  const rootRef = useRef<HTMLDivElement | null>(null);
  // a tall phone stacks the parts (spellVault.css), so the grid has more height to fill
  const [tall, setTall] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.("(orientation: portrait)").matches);
  useEffect(() => {
    const mq = window.matchMedia?.("(orientation: portrait)");
    if (!mq) return;
    const on = () => setTall(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  const startedAt = useRef(0);
  const voice = useRef<AbortController | null>(null);

  const plan = game.plan;
  /** one child plays: at home, or the class screen's solo game */
  const solo = !!plan.solo || style === "solo";
  const [intro, setIntro] = useState<VaultScene | null>(null);
  const [lastGems, setLastGems] = useState(0);
  const r = game.round;
  const n = r?.target.word.length ?? 0;
  const crew = r ? game.crews[r.crew] : null;
  const keys = useMemo(() => (r ? keysOf(r.rows) : {}), [r]);

  // the word list, fetched once
  const loadList = useCallback(() => {
    setWordsFailed(false);
    loadWords().then(setWords).catch(() => setWordsFailed(true));
  }, []);
  useEffect(() => { loadList(); }, [loadList]);

  const speak = useCallback(async (lines: string[]) => {
    voice.current?.abort();
    const ac = new AbortController();
    voice.current = ac;
    for (const l of lines) { if (ac.signal.aborted) return; if (l) await sayAloud(l, { signal: ac.signal }); }
  }, []);
  useEffect(() => () => { voice.current?.abort(); stopVoice(); }, []);

  // a test can read the game and type into it (scripts drive it headless)
  useEffect(() => {
    (window as unknown as { __vault?: unknown }).__vault = { state: () => gameRef.current, phase: () => phaseRef.current };
  }, []);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const openWord = useCallback((g: VaultState) => {
    const next = nextWord(g);
    set(next);
    setTyped(""); setNote(null);
    if (over(next)) { setPhase("podium"); return; }
    setPhase("play");
    const t = next.round!;
    const first = next.crews[t.crew];
    setIntro({ kind: "intro", props: { letters: t.target.word.length, tries: t.of, index: next.at + 1, total: next.words.length,
      who: next.crews.length === 1 ? (first.members[0] ? `${first.members[0]}, go!` : "Your turn") : `${first.name} start`, colour: first.colour } });
    if (next.plan.readAloud && t.clue && t.target.clue) void speak([t.target.clue]);
  }, [set, speak]);

  const go = () => { startedAt.current = Date.now(); openWord(gameRef.current); };

  const submit = useCallback((force = false, text?: string) => {
    const g = gameRef.current;
    if (phaseRef.current !== "play" || !g.round || g.round.done || !words) return;
    const tried = text ?? typed;
    const { state, result } = tryWord(g, tried, force ? () => true : (w) => words.has(w));
    set(state);
    if (!result.ok) {
      const bad = result as Extract<TryResult, { ok: false }>;
      setNote({ text: bad.say, notWord: bad.why === "notword" && !plan.solo ? tried.toLowerCase() : undefined });
      setShake((x) => x + 1);
      chime(sound, [196, 165], 0.12);
      return;
    }
    const good = result as Extract<TryResult, { ok: true }>;
    setLastGems(good.gems);
    setTyped(""); setNote(null);
    if (good.solved) {
      chime(sound, [523, 659, 784, 1047]);
      setTimeout(() => setPhase("reveal"), 900);
    } else if (good.locked) {
      chime(sound, [330, 262, 196], 0.16);
      setTimeout(() => setPhase("reveal"), 900);
    } else {
      chime(sound, good.marks.map((m) => (m === "here" ? 784 : m === "near" ? 587 : 330)), 0.11);
      const was = g.round.clue, now = state.round!.clue;
      if (!was && now && state.plan.readAloud) void speak([state.round!.target.clue]);
    }
  }, [typed, words, set, plan.solo, sound, speak]);

  // each finished word from the teacher's set is kept with the game (GateLog: missed words come back next lesson).
  // Spare words from the class list have no question behind them and are not kept.
  const gateLog = useGateLog();
  useEffect(() => {
    if (phase !== "reveal" || !r || !gateLog || !r.target.from) return;
    const q = p.questions.find((x) => x.id === r.target.from) ?? (r.target.src === "earlier" ? earlier?.find((x) => x.id === r.target.from) : undefined);
    if (!q) return;
    const solved = r.done === "solved";
    const last = r.rows[r.rows.length - 1];
    const crew = game.crews[last ? last.crew : r.crew];
    gateLog({ q, ok: solved, tryNo: 1, together: false, by: "type", teacher: false, skipped: !solved && r.rows.length < r.of, credit: solved ? 1 : 0 },
      { name: (solved && last?.by) || (crew?.members.length === 1 ? crew.members[0] : "") || crew?.name || "", group: crew?.name ?? "" });
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // the word, spelled and said, after it is found or the rows run out
  useEffect(() => {
    if (phase !== "reveal" || !r) return;
    const w = r.target.word;
    void speak([w, w.split("").join(", "), w, plan.readAloud || solo ? r.target.explain : ""]);
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const press = useCallback((k: string) => {
    if (phaseRef.current !== "play" || paused) return;
    setIntro(null); // typing never waits for the scene (Apple: never lock out input)
    const g = gameRef.current.round;
    if (!g || g.done) return;
    if (k === "enter") { submit(); return; }
    if (k === "back") { setTyped((t) => t.slice(0, -1)); return; }
    if (/^[a-z]$/.test(k)) setTyped((t) => (t.length >= g.target.word.length ? t : t + k));
  }, [submit, paused]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Escape") { setPaused((x) => !x); return; }
      if (phaseRef.current === "play") {
        if (e.key === "Enter") { e.preventDefault(); press("enter"); }
        else if (e.key === "Backspace") { e.preventDefault(); press("back"); }
        else if (/^[a-zA-Z]$/.test(e.key)) press(e.key.toLowerCase());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press]);

  // keep the finished game
  useEffect(() => {
    if (phase !== "podium" || !p.onSave || saved) return;
    setSaved("saving");
    p.onSave(vaultSummary(gameRef.current), Math.round((Date.now() - startedAt.current) / 1000))
      .then(() => setSaved("saved"))
      .catch((e) => setSaved(e instanceof Error && e.message ? e.message : "it could not be saved"));
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const giveUp = () => {
    const g = gameRef.current;
    if (!g.round || g.round.done) return;
    const round = { ...g.round, done: "locked" as const };
    set({ ...g, round, played: [...g.played, { word: round.target.word, solved: false, tries: round.rows.length, slips: round.slips }] });
    setPhase("reveal");
  };

  // ---------------------------------------------------------------------------------------------- the grid
  // the grid fits the space between the top bar and the letters, whatever the word's length and tries
  const tile = r ? Math.floor(tall ? Math.min(880 / (r.of * 1.1), 980 / (n * 1.1), 150) : Math.min(560 / (r.of * 1.1), 900 / (n * 1.1), 100)) : 80;
  const grid = r && (
    <div className="sv-grid" style={{ ["--t" as string]: `calc(var(--u) * ${tile})`, ["--n" as string]: n }} role="grid" aria-label={`The word has ${n} letters. ${r.of} tries.`}>
      {Array.from({ length: r.of }, (_, row) => {
        const done = r.rows[row];
        const current = !done && row === r.rows.length && !r.done;
        const letters = done ? done.guess : current ? typed : "";
        return (
          <div key={row} role="row" className="sv-row" data-current={current ? "true" : undefined} data-win={done && r.done === "solved" && row === r.rows.length - 1 ? "true" : undefined} data-shake={current && shake ? shake % 2 : undefined}
            style={done ? tint(game.crews[done.crew].colour) : current && crew ? tint(crew.colour) : undefined}>
            {Array.from({ length: n }, (_, i) => {
              const ch = letters[i] ?? "";
              const m = done?.marks[i];
              const ghost = current && !ch && r.given.includes(i) ? r.target.word[i] : "";
              return (
                <div key={i} role="gridcell" className="sv-tile" data-mark={m} data-filled={ch ? "true" : undefined} data-ghost={ghost ? "true" : undefined}
                  style={{ animationDelay: m ? `${i * 110}ms` : undefined }} aria-label={ch ? `${ch.toUpperCase()}${m ? `, ${MARK_WORD[m]}` : ""}` : ghost ? `starts with ${ghost.toUpperCase()}` : "empty"}>
                  <span className="hb-d">{(ch || ghost).toUpperCase()}</span>
                  {m === "here" && <i className="sv-dot" aria-hidden="true" />}
                  {m === "near" && <i className="sv-ring" aria-hidden="true" />}
                </div>
              );
            })}
            {done && !solo && <span className="sv-by" aria-hidden="true">{done.by}{done.gems ? ` +${done.gems}` : ""}</span>}
          </div>
        );
      })}
    </div>
  );

  const keyboard = (
    <div className="sv-keys" aria-label="Letters">
      {KEYS.map((row, ri) => (
        <div key={row} className="sv-keyrow">
          {ri === 2 && <button type="button" className="sv-key sv-wide" onClick={() => press("back")} aria-label="Delete a letter">⌫</button>}
          {row.split("").map((k) => (
            <button key={k} type="button" className="sv-key hb-d" data-mark={keys[k]} onClick={() => press(k)} aria-label={`${k.toUpperCase()}${keys[k] ? `, ${MARK_WORD[keys[k]]}` : ""}`}>{k.toUpperCase()}</button>
          ))}
          {ri === 2 && <button type="button" className="sv-key sv-wide sv-try hb-d" onClick={() => press("enter")} disabled={!r || typed.length < n || !words} data-sv-try>TRY</button>}
        </div>
      ))}
    </div>
  );

  const picture = r?.target.picture ? pictureSrc(r.target.picture) : "";
  const legend = (
    <div className="sv-legend" aria-label="What the letters mean">
      <span><b className="sv-tile sv-mini" data-mark="here"><i className="sv-dot" /></b>right place</span>
      <span><b className="sv-tile sv-mini" data-mark="near"><i className="sv-ring" /></b>in the word, another place</span>
      <span><b className="sv-tile sv-mini" data-mark="out" />not in the word</span>
    </div>
  );

  return (
    <div className="hb-root sv-root" ref={rootRef} role="application" aria-label="Hushbreakers, Spell Vault" data-phase={phase}>
      <div className="sv-sky" aria-hidden="true">
        <div className="sv-door" data-open={phase === "reveal" && r?.done === "solved" ? "true" : undefined}>
          <i /><i /><i />
          {Array.from({ length: 12 }, (_, i) => <b key={i} style={{ transform: `rotate(${i * 30}deg) translateY(calc(var(--u) * -430))` }} />)}
        </div>
      </div>

      {phase === "ready" && (
        <div className="hb-center">
          <div className="hb-d hb-title">SPELL VAULT</div>
          <div className="hb-sub">{p.title} · {game.words.length} {game.words.length === 1 ? "word" : "words"} · {plan.name}</div>
          <div className="sv-how hb-glass">
            <p>The Hush has locked a word in the vault. Each row is one try: type a real English word with the right number of letters, spelled right.</p>
            {legend}
            <p className="sv-soft">A word we do not know is handed back and costs no try. There is no clock: take your time.</p>
            {(game.spare > 0 || game.review > 0) && (
              <p className="sv-soft" data-sv-sources>
                {game.words.length} {game.words.length === 1 ? "word" : "words"}: {[
                  game.words.length - game.spare - game.review > 0 ? `${game.words.length - game.spare - game.review} from ${plan.solo ? "your teacher's" : "this"} set` : "",
                  game.review > 0 ? `${game.review} coming back from ${game.review === 1 ? "an earlier unit" : "earlier units"}` : "",
                  game.spare > 0 ? `${game.spare} from the class's word list` : "",
                ].filter(Boolean).join(", ")}.
              </p>
            )}
          </div>
          {!plan.solo && p.players.length > 1 && (
            <div className="sv-style" role="radiogroup" aria-label="How to play">
              {(["team", "solo"] as const).map((st) => (
                <button key={st} type="button" role="radio" aria-checked={style === st} className="sv-pill" data-on={style === st ? "true" : undefined}
                  onClick={() => { setStyle(st); set(build(st, soloId)); }} data-sv-style={st}>
                  {st === "team" ? `Teams: ${p.crews} crews take turns` : "Solo: one child plays"}
                </button>
              ))}
            </div>
          )}
          {!plan.solo && style === "solo" && p.players.length > 1 && (
            <div className="sv-who" role="radiogroup" aria-label="Who plays">
              {p.players.map((k) => (
                <button key={k.id} type="button" role="radio" aria-checked={soloId === k.id} className="sv-pill sv-small" data-on={soloId === k.id ? "true" : undefined}
                  onClick={() => { setSoloId(k.id); set(build("solo", k.id)); }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "calc(var(--u) * 8)" }}>
                    <GameAvatar name={k.name} avatarUrl={k.avatarUrl} className="hb-face hb-face-xs" />
                    {k.name}
                  </span>
                </button>
              ))}
            </div>
          )}
          {!solo && (
            <div className="hb-roster">
              {game.crews.map((c) => (
                <div key={c.name} className="hb-glass" style={tint(c.colour)}>
                  <h3 className="hb-d">{c.name.toUpperCase()}</h3>
                  <div className="hb-crew-faces" aria-hidden="true">
                    {c.members.slice(0, 6).map((mName, idx) => (
                      <GameAvatar
                        key={`${mName}-${idx}`}
                        name={mName}
                        avatarUrl={lookupPlayerAvatar(p.players, { name: mName })}
                        colour={c.colour}
                        className="hb-face hb-face-sm"
                      />
                    ))}
                  </div>
                  <p>{c.members.join(" · ") || "Everyone"}</p>
                </div>
              ))}
            </div>
          )}
          {plan.band < VAULT.minBand ? (
            <p role="alert" className="sv-note">Spell Vault is for classes that read and write: every try is typed, and the youngest classes never type in a game. Choose another game for this class.</p>
          ) : wordsFailed ? (
            <>
              <p role="alert" className="sv-note">The word list could not be loaded, so tries cannot be checked. Check the internet and try again.</p>
              <button type="button" className="hb-d hb-cta" onClick={loadList}>TRY AGAIN</button>
            </>
          ) : (
            <button type="button" className="hb-d hb-cta" onClick={go} disabled={!words} autoFocus data-sv-start>{words ? "START" : "LOADING WORDS..."}</button>
          )}
          <button type="button" className="hb-ghost" style={{ marginTop: "calc(var(--u) * 18)" }} onClick={p.onClose}>Back</button>
        </div>
      )}

      {(phase === "play" || phase === "reveal") && r && (
        <div className="sv-stage">
          <header className="sv-top">
            {!solo ? (
              <div className="sv-crews" aria-label="Crews">
                {game.crews.map((c, i) => (
                  <div key={c.name} className="hb-glass hb-chip" style={{ ...tint(c.colour), borderColor: c.colour }} data-on={i === r.crew && !r.done ? "true" : "false"}>
                    <span className="hb-d">{c.name.toUpperCase()}</span><Gem colour={c.colour} /><span key={c.gems} className="hb-d sv-count">{c.gems.toLocaleString("en")}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="hb-glass hb-chip" style={tint(game.crews[0].colour)}>
                {game.crews[0].members[0] && <span className="hb-d">{game.crews[0].members[0].toUpperCase()}</span>}
                <Gem colour={game.crews[0].colour} /><span key={game.crews[0].gems} className="hb-d sv-count">{game.crews[0].gems.toLocaleString("en")}</span>
              </div>
            )}
            <div className="sv-tools">
              <button type="button" className="hb-tool" onClick={() => setPaused(true)}>Pause</button>
              <button type="button" className="hb-tool" onClick={() => setSound((s) => !s)}>{sound ? "Sound on" : "Sound off"}</button>
              {!plan.solo && <button type="button" className="hb-tool" onClick={() => void toggleFull(rootRef.current)}>Full screen</button>}
            </div>
          </header>

          <aside className="sv-side">
            <div className="hb-lab">Word {game.at + 1} of {game.words.length} · {n} letters · {r.of} tries</div>
            <div className="sv-clue hb-glass" data-shown={r.clue ? "true" : "false"}>
              {r.clue ? (
                <>
                  {picture && <img src={picture} alt="" className="sv-pic" />}
                  {r.target.clue && <p className="sv-clue-text">{r.target.clue}</p>}
                  {r.given.length > 0 && <p className="sv-soft">It starts with <b className="hb-d sv-start">{r.target.word[0].toUpperCase()}</b></p>}
                  {plan.readAloud && r.target.clue && <button type="button" className="hb-tool" onClick={() => void speak([r.target.clue])}>Hear the clue</button>}
                </>
              ) : (
                <>
                  <p className="sv-soft">The clue opens after {Math.ceil(r.of / 3)} {Math.ceil(r.of / 3) === 1 ? "try" : "tries"}.</p>
                  {!plan.solo && <button type="button" className="hb-tool" onClick={() => set(showClue(gameRef.current))}>Show the clue now</button>}
                </>
              )}
            </div>
            {!r.done && crew && (() => {
              const whoName = solo ? (crew.members[0] || "You") : speller(game);
              return (
                <div key={`${game.at}-${r.rows.length}`} className="sv-turn hb-glass" style={tint(crew.colour)} aria-live="polite">
                  <div style={{ display: "flex", alignItems: "center", gap: "calc(var(--u) * 14)" }}>
                    <GameAvatar
                      name={whoName}
                      avatarUrl={lookupPlayerAvatar(p.players, { name: whoName })}
                      colour={crew.colour}
                      className="hb-face hb-face-sm"
                    />
                    <div style={{ minWidth: 0 }}>
                      {solo ? <span className="hb-name">{crew.members[0] ? `${crew.members[0]}, your turn` : "Your turn"}</span> : <><small>{crew.name}</small><span className="hb-name" style={{ display: "block" }}>{whoName}</span><small>types the next word</small></>}
                    </div>
                  </div>
                </div>
              );
            })()}
            {legend}
          </aside>

          <main className="sv-main">
            <div className="sv-note-slot" aria-live="assertive">
              {note && (
                <div className="sv-note" role="alert">
                  {note.text}
                  {note.notWord && <button type="button" className="hb-tool" onClick={() => submit(true, note.notWord)}>It is a word: let it count</button>}
                </div>
              )}
            </div>
            {grid}
          </main>

          <footer className="sv-bottom">
            {keyboard}
            {!r.done && <button type="button" className="hb-ghost sv-giveup" onClick={giveUp}>{solo ? "Show me the word" : "Open the vault (show the word)"}</button>}
          </footer>
          {intro && phase === "play" && (
            <div className="sv-intro" onPointerDown={() => setIntro(null)} data-sv-intro>
              <Suspense fallback={null}><VaultPlayer scene={intro} onEnded={() => setIntro(null)} className="sv-scene" /></Suspense>
              <span className="sv-skip">Tap or type to start</span>
            </div>
          )}
        </div>
      )}

      {phase === "reveal" && r && (
        <div className="sv-reveal" role="dialog" aria-label={r.done === "solved" ? "The vault is open" : "The word"}>
          <div className="hb-glass sv-reveal-card">
            <Suspense fallback={<div className="hb-d sv-reveal-head">{r.target.word.toUpperCase()}</div>}>
              <VaultPlayer className="sv-scene"
                scene={{ kind: "open", props: { word: r.target.word, solved: r.done === "solved", gems: r.done === "solved" ? lastGems : 0, colour: game.crews[r.done === "solved" ? r.rows[r.rows.length - 1].crew : r.crew].colour,
                  line: r.done !== "solved" ? `${r.rows.length} ${r.rows.length === 1 ? "try" : "tries"}: this one stays for next time` : solo ? `Found in ${r.rows.length} ${r.rows.length === 1 ? "try" : "tries"}` : `${game.crews[r.rows[r.rows.length - 1].crew].name} · ${r.rows[r.rows.length - 1].by} spelled it in try ${r.rows.length}` } }} />
            </Suspense>
            <div style={{ display: "flex", alignItems: "center", gap: "calc(var(--u) * 12)" }}>
              <PipImage pose={r?.done === "solved" ? "celebrating" : "encouraging"} size={72} still cheer={r?.done === "solved"} />
              <div>
                <p className="sv-sr">{r.done === "solved" ? "The vault is open. " : "The word was "}{r.target.word}</p>
                {r.target.clue && <p className="sv-clue-text">{r.target.clue}</p>}
                {r.target.explain && <p className="sv-explain">{r.target.explain}</p>}
              </div>
            </div>
            <button type="button" className="hb-d hb-cta" onClick={() => { voice.current?.abort(); openWord(gameRef.current); }} autoFocus data-sv-next>
              {game.at + 1 >= game.words.length ? "FINISH" : "NEXT WORD"}
            </button>
          </div>
        </div>
      )}

      {phase === "podium" && (
        <div className="hb-center" style={{ justifyContent: "center" }}>
          <Suspense fallback={null}>
            <VaultPlayer className="sv-scene sv-finale" scene={{ kind: "finale", props: { words: game.played.map((x) => ({ word: x.word, solved: x.solved })), crews: standings(game).map((c) => ({ name: c.name, colour: c.colour, gems: c.gems })), solo } }} />
          </Suspense>
          <p className="sv-sr">{game.played.filter((x) => x.solved).length} of {game.played.length} words found. {standings(game).map((c) => `${c.name} ${c.gems} gems`).join(", ")}.</p>
          <div className="hb-keys" style={{ marginTop: "calc(var(--u) * 20)" }} role="status">
            {saved === "saving" ? "Saving the game..." : saved === "saved" ? (solo ? "Saved. Your teacher can see that you played." : "This game is saved for the class.") : saved ? `Not saved: ${saved}` : ""}
          </div>
          <button type="button" className="hb-d hb-cta" onClick={p.onClose}>DONE</button>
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
  );
}

async function toggleFull(el: HTMLElement | null) {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await el?.requestFullscreen?.();
  } catch { /* the browser said no: the game still fills the window */ }
}

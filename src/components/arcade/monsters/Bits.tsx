/**
 * The pieces of screen the monster modes share (Loudling Keep, Roar Ring): the class's album of Loudlings, the
 * button that opens it, the stars of the last screen, the shout meter. Styles: monsters.css, inside .hb-root.
 */
import { useEffect, useState } from "react";
import { LOUDLINGS, RARITY_NAME } from "@/lib/arcade/monsters/roster";
import type { Ear } from "@/lib/speakGames/listen";
import { tint } from "../HudBits";
import { usable } from "../QuestionPanel";

/** A Loudling's portrait (public/arcade/monsters/thumbs). */
export const thumb = (id: string) => `/arcade/monsters/thumbs/${id}.webp`;

/** Every Loudling: the ones the class has met in colour with their names, the rest as grey shapes to look forward to. */
export function Album({ have, onClose }: { have: Set<string>; onClose: () => void }) {
  return (
    <div className="kp-album" role="dialog" aria-label="Our Loudlings">
      <div className="hb-d kp-album-head">OUR LOUDLINGS <span>{have.size} of {LOUDLINGS.length}</span></div>
      <div className="kp-grid">
        {LOUDLINGS.map((m) => {
          const got = have.has(m.id);
          return (
            <div key={m.id} className="hb-glass kp-cell" data-got={got ? "true" : "false"} data-rarity={m.rarity} style={tint(m.colour)}>
              <img src={thumb(m.id)} alt={got ? m.name : "A Loudling the class has not met yet"} draggable={false} />
              <b className="hb-d">{got ? m.name : "???"}</b>
              <small>{RARITY_NAME[m.rarity]}{got ? ` · ${m.sound}` : ""}</small>
            </div>
          );
        })}
      </div>
      <button type="button" className="hb-d hb-cta" onClick={onClose} autoFocus>BACK</button>
    </div>
  );
}

/** The pill that opens the album: a few faces, how many are new this game, and the count. */
export function AlbumButton({ have, faces, fresh = 0, onOpen }: { have: Set<string>; faces: string[]; fresh?: number; onOpen: () => void }) {
  return (
    <button type="button" className="hb-glass kp-album-open" onClick={onOpen}>
      <span className="kp-faces">{faces.slice(0, 6).map((id) => <img key={id} src={thumb(id)} alt="" />)}</span>
      <span>{fresh > 0 ? <><b className="hb-d">{fresh} new</b> · </> : null}Our Loudlings: <b className="hb-d">{have.size} of {LOUDLINGS.length}</b></span>
    </button>
  );
}

/** One to three stars; the ones earned pop in one after another. */
export function Stars({ count }: { count: number }) {
  return (
    <div className="kp-stars" role="img" aria-label={`${count} of 3 stars`}>
      {[1, 2, 3].map((n) => (
        <svg key={n} viewBox="0 0 100 100" className="kp-star" data-on={n <= count ? "true" : "false"} style={{ animationDelay: `${0.5 + (n - 1) * 0.45}s` }} aria-hidden="true">
          <path d="M50 6 62.5 35.5 94 38.5 70 59.5 77.5 91 50 74 22.5 91 30 59.5 6 38.5 37.5 35.5Z" />
        </svg>
      ))}
    </div>
  );
}

/**
 * The shout at the end: while `on`, the class's own noise fills a meter (0..1) and `onFull` fires when it is full.
 * Without a microphone the meter stays at 0 and the teacher's key ends the shout. `onLevel` gets the loudness as
 * it is, for the world to answer.
 */
export function useShout(on: boolean, ear: Ear | null, onLevel: (level: number) => void, onFull: () => void): number {
  const [meter, setMeter] = useState(0);
  useEffect(() => {
    if (!on) return;
    setMeter(0);
    if (!usable(ear)) return;
    let m = 0;
    const id = setInterval(() => {
      const level = Math.min(1, ear.level() * 2.4);
      onLevel(level);
      m = Math.max(0, Math.min(1, m + (level > 0.3 ? 0.045 * (0.5 + level) : -0.012)));
      setMeter(m);
      if (m >= 1) { clearInterval(id); onFull(); }
    }, 80);
    return () => { clearInterval(id); onLevel(0); };
    // the callbacks are the screen's own stable ones
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, ear]);
  return meter;
}

export async function toggleFull(el: HTMLElement | null) {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await el?.requestFullscreen?.();
  } catch { /* the browser said no: the game still fills the window */ }
}

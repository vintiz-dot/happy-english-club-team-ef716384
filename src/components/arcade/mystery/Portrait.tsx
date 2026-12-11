/**
 * The Midnight Guest: one guest's portrait, drawn by the app (no pictures are downloaded, and no guest is a real
 * person). Seven things on it are the clues' whole world, so each must be readable from the back of a classroom
 * even when 128 portraits share the wall: a hat, glasses, a red scarf, a green or purple coat, an umbrella or a
 * lantern in the hand, a cat on the shoulder, and rain on them. Everything else (the face, the hair, the hat's
 * shape) is only there to make 128 different people.
 *
 * `mood` moves the face: the last four are nervous, a guest who is speaking opens their mouth, the one who fooled
 * the class smirks, the one who is caught gasps.
 */
import { memo } from "react";
import type { Suspect } from "@/lib/arcade/mystery/cast";

export type Mood = "calm" | "nervous" | "talk" | "smug" | "shock" | "happy" | "sad";

const SKIN = ["#f6d7bd", "#eec39a", "#d9a273", "#b97a4d", "#8a5a3a", "#f2cfc0"];
const SKIN_SHADE = ["#e2b999", "#d9a878", "#bf8656", "#9c6238", "#6f452a", "#dcb0a0"];
const HAIR = ["#1d1a22", "#3b2a20", "#6b4226", "#a5492a", "#d9a441", "#8d8f98", "#e9e6df"];
const HAT = ["#1c1b2a", "#4a2f24", "#23364f", "#5a2338"];
const BACK = ["#2a3550", "#3a2f4f", "#27433f", "#4a3030", "#33384a"];
const COAT = { green: ["#2f9d62", "#1f7446", "#57c98a"], purple: ["#8552c9", "#5e3597", "#b08af0"] };

function Hair({ style, colour, hat }: { style: number; colour: string; hat: boolean }) {
  // under a hat only the sides show
  if (hat) {
    return (
      <g fill={colour}>
        <path d="M29 52c-2 6-2 14 0 20l4-2c-1-6-1-12 0-17Z" />
        <path d="M71 52c2 6 2 14 0 20l-4-2c1-6 1-12 0-17Z" />
        {style % 2 === 0 && <path d="M28 60c-4 8-4 18-1 26l7-3c-2-7-2-15-1-22Z M72 60c4 8 4 18 1 26l-7-3c2-7 2-15 1-22Z" />}
      </g>
    );
  }
  switch (style) {
    case 0: return <path fill={colour} d="M28 56c-2-18 8-28 22-28s24 10 22 28c-3-9-8-14-22-14s-19 5-22 14Z" />;
    case 1: return <path fill={colour} d="M27 58c-3-20 8-31 23-31s26 11 23 31c2 10 2 20 0 28l-8-3c2-10 2-20-1-27-4-6-24-6-28 0-3 7-3 17-1 27l-8 3c-2-8-2-18 0-28Z" />;
    case 2: return (
      <g fill={colour}>
        <circle cx="34" cy="38" r="9" /><circle cx="46" cy="32" r="10" /><circle cx="58" cy="33" r="10" /><circle cx="68" cy="40" r="9" /><circle cx="29" cy="50" r="7" /><circle cx="72" cy="51" r="7" />
      </g>
    );
    case 3: return (
      <g fill={colour}>
        <circle cx="50" cy="22" r="9" />
        <path d="M28 56c-2-17 8-27 22-27s24 10 22 27c-4-8-9-12-22-12s-18 4-22 12Z" />
      </g>
    );
    case 4: return <path fill={colour} d="M28 54l2-16 6 7 3-12 7 9 5-13 5 13 7-9 2 12 7-7 1 16c-4-8-10-11-22-11s-19 3-23 11Z" />;
    default: return <path fill={colour} d="M29 50c2-6 5-9 9-10M71 50c-2-6-5-9-9-10" stroke={colour} strokeWidth="4" strokeLinecap="round" />;
  }
}

function Hat({ style, colour }: { style: number; colour: string }) {
  switch (style) {
    // a top hat
    case 0: return (
      <g>
        <rect x="34" y="6" width="32" height="30" rx="3" fill={colour} />
        <rect x="34" y="27" width="32" height="6" fill="#d9a441" />
        <ellipse cx="50" cy="37" rx="27" ry="6" fill={colour} />
      </g>
    );
    // a bowler
    case 1: return (
      <g>
        <path d="M31 36c0-16 8-24 19-24s19 8 19 24Z" fill={colour} />
        <ellipse cx="50" cy="37" rx="28" ry="5.5" fill={colour} />
        <path d="M32 33h36" stroke="#c9423a" strokeWidth="4" />
      </g>
    );
    // a wide sun hat
    case 2: return (
      <g>
        <ellipse cx="50" cy="37" rx="36" ry="7.5" fill={colour} />
        <path d="M33 37c0-13 7-20 17-20s17 7 17 20Z" fill={colour} />
        <path d="M33 34h34" stroke="#f1e3b8" strokeWidth="4" />
      </g>
    );
    // a tall pointed hat
    default: return (
      <g>
        <path d="M30 38 50 2l20 36Z" fill={colour} />
        <ellipse cx="50" cy="38" rx="26" ry="5.5" fill={colour} />
        <circle cx="50" cy="20" r="3.2" fill="#ffd166" />
      </g>
    );
  }
}

export interface PortraitProps {
  s: Suspect;
  mood?: Mood;
  /** the lamp names a small one "lamp" and a big one "lantern": the drawing is the same */
  dim?: boolean;
}

function PortraitBase({ s, mood = "calm", dim }: PortraitProps) {
  const { bits, look } = s;
  const skin = SKIN[look.skin % SKIN.length], shade = SKIN_SHADE[look.skin % SKIN.length];
  const hair = HAIR[look.hair % HAIR.length];
  const coat = bits.coat ? COAT.green : COAT.purple;
  const rx = [20, 21.5, 19][look.face % 3], ry = [24, 22.5, 25][look.face % 3];
  const browUp = mood === "nervous" || mood === "shock" || mood === "sad";
  const browY = 47 - (browUp ? 2.5 : 0);
  const eyeR = mood === "shock" ? 4.6 : 3.6;
  return (
    <svg className="mg-portrait" viewBox="0 0 100 130" data-mood={mood} aria-hidden="true">
      {/* the frame and the wall inside it */}
      <rect x="1.5" y="1.5" width="97" height="127" rx="7" fill="#7a5a22" />
      <rect x="4" y="4" width="92" height="122" rx="5" fill="#d8a94a" />
      <rect x="7.5" y="7.5" width="85" height="115" rx="3" fill={BACK[look.back % BACK.length]} />
      <rect x="7.5" y="7.5" width="85" height="115" rx="3" fill="url(#mg-vig)" />

      <g className="mg-body">
        {/* the coat: green or purple, nothing else */}
        <path d="M14 123c0-22 12-34 36-34s36 12 36 34Z" fill={coat[0]} />
        <path d="M50 92 38 123h24Z" fill={coat[1]} />
        <path d="M36 91 50 106 43 123M64 91 50 106l7 17" stroke={coat[2]} strokeWidth="3" fill="none" strokeLinejoin="round" />
        <circle cx="50" cy="112" r="2.2" fill={coat[2]} /><circle cx="50" cy="119" r="2.2" fill={coat[2]} />
        {/* neck */}
        <path d="M42 76h16v15c-5 5-11 5-16 0Z" fill={shade} />
        {/* a red scarf */}
        {bits.scarf && (
          <g>
            <path d="M33 86c10 9 24 9 34 0l2 8c-11 9-27 9-38 0Z" fill="#e0372f" />
            <path d="M58 92l9 3-2 22-10-3Z" fill="#e0372f" />
            <path d="M57 110l9 3M58 104l8 3" stroke="#ffd9c9" strokeWidth="2" />
            <path d="M35 90c9 6 21 6 30 0" stroke="#a81f1f" strokeWidth="1.5" fill="none" />
          </g>
        )}
        {/* ears, head */}
        <ellipse cx={50 - rx} cy="60" rx="4" ry="6" fill={shade} />
        <ellipse cx={50 + rx} cy="60" rx="4" ry="6" fill={shade} />
        <ellipse cx="50" cy="58" rx={rx} ry={ry} fill={skin} />
        <Hair style={look.hairStyle} colour={hair} hat={bits.hat} />
        {/* cheeks */}
        <ellipse cx={50 - rx * 0.55} cy="67" rx="4.5" ry="3" fill="#ff8f8f" opacity=".35" />
        <ellipse cx={50 + rx * 0.55} cy="67" rx="4.5" ry="3" fill="#ff8f8f" opacity=".35" />
        {/* brows */}
        <g stroke={look.hair % HAIR.length >= 5 ? "#6d6f78" : hair} strokeWidth="2.6" strokeLinecap="round" fill="none">
          {mood === "smug" ? (
            <><path d={`M37 ${browY - 1}l9 2`} /><path d={`M54 ${browY - 1}l9-3`} /></>
          ) : browUp ? (
            <><path d={`M37 ${browY + 1}l9-3`} /><path d={`M54 ${browY - 2}l9 3`} /></>
          ) : look.brow === 1 ? (
            <><path d={`M37 ${browY - 1}q5-3 9 0`} /><path d={`M54 ${browY - 1}q5-3 9 0`} /></>
          ) : (
            <><path d={`M37 ${browY}h9`} /><path d={`M54 ${browY}h9`} /></>
          )}
        </g>
        {/* eyes: the whites, and pupils that can slide */}
        <g className="mg-eyes">
          <ellipse cx="42" cy="56" rx={eyeR + 1.6} ry={eyeR + 1} fill="#fff" />
          <ellipse cx="58" cy="56" rx={eyeR + 1.6} ry={eyeR + 1} fill="#fff" />
          <g className="mg-pupils">
            <circle cx="42" cy="56" r={mood === "shock" ? 2.2 : 2.8} fill="#1a1622" />
            <circle cx="58" cy="56" r={mood === "shock" ? 2.2 : 2.8} fill="#1a1622" />
            <circle cx="43" cy="55" r="0.9" fill="#fff" /><circle cx="59" cy="55" r="0.9" fill="#fff" />
          </g>
          <g className="mg-lids" fill={skin}>
            <rect x="35" y="50" width="14" height="11" rx="5" /><rect x="51" y="50" width="14" height="11" rx="5" />
          </g>
        </g>
        {/* nose */}
        {look.nose === 0 ? <path d="M50 58v7h-3" stroke={shade} strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          : look.nose === 1 ? <ellipse cx="50" cy="64" rx="3" ry="2.2" fill={shade} />
          : <path d="M47 65q3 2.5 6 0" stroke={shade} strokeWidth="2.2" fill="none" strokeLinecap="round" />}
        {/* mouth */}
        <g className="mg-mouth">
          {mood === "talk" ? <ellipse className="mg-mouth-open" cx="50" cy="73" rx="5" ry="4" fill="#5a1f2a" />
            : mood === "shock" ? <ellipse cx="50" cy="74" rx="4" ry="5.5" fill="#5a1f2a" />
            : mood === "smug" ? <path d="M43 73q6 4 13-2" stroke="#5a1f2a" strokeWidth="2.4" fill="none" strokeLinecap="round" />
            : mood === "nervous" ? <path d="M43 74q2-2 3.5 0t3.5 0 3.5 0 3.500 0" stroke="#5a1f2a" strokeWidth="2.2" fill="none" strokeLinecap="round" />
            : mood === "sad" ? <path d="M43 76q7-5 14 0" stroke="#5a1f2a" strokeWidth="2.4" fill="none" strokeLinecap="round" />
            : mood === "happy" ? <path d="M42 71q8 9 16 0Z" fill="#5a1f2a" />
            : look.mouth === 0 ? <path d="M44 73q6 4 12 0" stroke="#5a1f2a" strokeWidth="2.4" fill="none" strokeLinecap="round" />
            : look.mouth === 1 ? <path d="M45 74h10" stroke="#5a1f2a" strokeWidth="2.4" strokeLinecap="round" />
            : look.mouth === 2 ? <path d="M44 73q6 2 12-1" stroke="#5a1f2a" strokeWidth="2.4" fill="none" strokeLinecap="round" />
            : <path d="M45 73q5 5 10 0" stroke="#5a1f2a" strokeWidth="2.4" fill="none" strokeLinecap="round" />}
        </g>
        {/* glasses: big, round, dark */}
        {bits.glasses && (
          <g stroke="#12101a" strokeWidth="3" fill="rgba(190,230,255,.28)">
            <circle cx="41" cy="56" r="8.2" /><circle cx="59" cy="56" r="8.2" />
            <path d="M49.200 56h1.600M32.800 55l-5-2M67.200 55l5-2" fill="none" />
          </g>
        )}
        {bits.hat && <Hat style={look.hatStyle} colour={HAT[look.hatStyle % HAT.length]} />}
        {/* a bead of sweat for the last four */}
        {mood === "nervous" && <path className="mg-sweat" d="M70 44c2.500 4 3 6 0 7.500-3-1.500-2.500-3.500 0-7.500Z" fill="#9fe3ff" />}
      </g>

      {/* in the hand: a lantern, or an umbrella */}
      {bits.item ? (
        <g className="mg-lantern" transform="translate(81 88) scale(1.18) translate(-84 -88)">
          <circle cx="84" cy="88" r="12" fill="#ffd166" opacity={dim ? 0.2 : 0.3} />
          <path d="M84 68v6" stroke="#2a2330" strokeWidth="2.5" />
          <path d="M79 73h10l2 4H77Z" fill="#2a2330" />
          <rect x="77.500" y="77" width="13" height="18" rx="2.500" fill="#ffe08a" stroke="#2a2330" strokeWidth="2.200" />
          <path d="M84 91c-3.500-2-2.500-6 0-9 2.500 3 3.500 7 0 9Z" fill="#ff8a2a" />
          <rect x="76" y="94.500" width="16" height="4" rx="1.500" fill="#2a2330" />
        </g>
      ) : (
        <g className="mg-umbrella" transform="translate(78 66) scale(0.9) translate(-84 -66)">
          <path d="M84 62v40q0 5-4.500 5" stroke="#2a2330" strokeWidth="2.600" fill="none" strokeLinecap="round" />
          <path d="M66 66c2-12 10-17 18-17s16 5 18 17q-4.500-4-9 0-4.500-4-9 0-4.500-4-9 0-4.500-4-9 0Z" fill="#2f7fe0" />
          <path d="M84 49v-4" stroke="#2a2330" strokeWidth="2.600" strokeLinecap="round" />
          <path d="M75 66c1-9 4-14 9-17M93 66c-1-9-4-14-9-17" stroke="#1d5cb0" strokeWidth="1.500" fill="none" />
        </g>
      )}

      {/* a cat on the shoulder */}
      {bits.cat && (
        <g className="mg-cat">
          <path d="M6 104c0-12 5-18 12-18s12 6 12 18Z" fill="#f08a2c" />
          <path d="M8 84l1-11 7 6ZM28 84l-1-11-7 6Z" fill="#f08a2c" />
          <circle cx="18" cy="86" r="10.500" fill="#f79a3e" />
          <path d="M10 76l1.500-4 3 3.500ZM26 76l-1.500-4-3 3.500Z" fill="#ffc9a3" />
          <ellipse cx="14" cy="85" rx="2.200" ry="2.800" fill="#1a1622" /><ellipse cx="22" cy="85" rx="2.200" ry="2.800" fill="#1a1622" />
          <path d="M16.500 89.500h3l-1.500 1.800ZM18 91.300q-2 2-4 .5M18 91.300q2 2 4 .5" fill="#7a2f2f" stroke="#7a2f2f" strokeWidth="1" strokeLinecap="round" />
          <path d="M8 88l-5-1M8 90.500l-5 1M28 88l5-1M28 90.500l5 1" stroke="#fff" strokeWidth="1" strokeLinecap="round" />
        </g>
      )}

      {/* rain on them: big drops, and a shine */}
      {bits.wet && (
        <g className="mg-wet" fill="#7fd8ff" stroke="#e9fbff" strokeWidth="0.900">
          <path d="M16 14c3.500 5 4.500 8 0 10-4.500-2-3.500-5 0-10Z" />
          <path d="M30 40c2.800 4 3.600 6.500 0 8-3.600-1.500-2.800-4 0-8Z" />
          <path d="M72 12c3.500 5 4.500 8 0 10-4.500-2-3.500-5 0-10Z" />
          <path d="M88 34c2.800 4 3.600 6.500 0 8-3.600-1.500-2.800-4 0-8Z" />
          <path d="M14 52c2.800 4 3.600 6.500 0 8-3.600-1.500-2.800-4 0-8Z" />
          <path d="M66 104c2.500 3.600 3.200 5.800 0 7.200-3.200-1.400-2.500-3.600 0-7.200Z" />
          <path d="M34 106c2.500 3.600 3.200 5.800 0 7.200-3.200-1.400-2.500-3.600 0-7.200Z" />
          <path d="M50 26c2 3 2.600 4.800 0 6-2.600-1.200-2-3 0-6Z" />
        </g>
      )}
    </svg>
  );
}

export const Portrait = memo(PortraitBase, (a, b) => a.s.id === b.s.id && a.mood === b.mood && a.dim === b.dim);

/** The shared gradient the portraits use: mounted once by the screen. */
export const PortraitDefs = () => (
  <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
    <defs>
      <radialGradient id="mg-vig" cx="50%" cy="42%" r="75%">
        <stop offset="0%" stopColor="#fff" stopOpacity=".16" />
        <stop offset="60%" stopColor="#000" stopOpacity="0" />
        <stop offset="100%" stopColor="#000" stopOpacity=".45" />
      </radialGradient>
    </defs>
  </svg>
);

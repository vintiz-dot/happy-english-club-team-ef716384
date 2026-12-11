/**
 * Case Files: the drawings. A case names a picture by its key (Evidence.art) and this file draws it, so no picture
 * is downloaded and none shows a real person or place. Every drawing shows exactly what its caption says and
 * nothing that would give the answer away by itself. Also the small icon of each kind of evidence card.
 *
 * A new case that needs a new picture adds one function here, one line to ART, and its key to ART_KEYS in
 * lib/arcade/casefiles/check.ts (which refuses a case whose picture is not in that list).
 */
import type { EvidenceKind } from "@/lib/arcade/casefiles/types";

const Rain = ({ n = 26 }: { n?: number }) => (
  <g stroke="#9fb6e8" strokeWidth="1.5" opacity=".45" strokeLinecap="round">
    {Array.from({ length: n }, (_, i) => { const x = (i * 97) % 480, y = (i * 53) % 300; return <path key={i} d={`M${x} ${y}l-6 18`} />; })}
  </g>
);

/** The library door: shut, whole, its lock unbroken. */
const Door = () => (
  <svg viewBox="0 0 480 300" role="img" aria-label="A wooden door with a brass lock. The door is not broken.">
    <rect width="480" height="300" fill="#2b2238" />
    <rect x="0" y="262" width="480" height="38" fill="#5a2f2a" />
    <rect x="150" y="18" width="180" height="246" rx="6" fill="#3a2414" />
    <rect x="160" y="28" width="160" height="236" rx="4" fill="#7a4a22" />
    <rect x="174" y="44" width="132" height="84" rx="4" fill="#8f5a2b" stroke="#5c3717" strokeWidth="3" />
    <rect x="174" y="146" width="132" height="102" rx="4" fill="#8f5a2b" stroke="#5c3717" strokeWidth="3" />
    <rect x="196" y="58" width="88" height="26" rx="4" fill="#d8a94a" />
    <text x="240" y="77" textAnchor="middle" fontSize="17" fontWeight="800" fill="#3a2710" fontFamily="sans-serif" letterSpacing="2">LIBRARY</text>
    <rect x="286" y="150" width="26" height="54" rx="6" fill="#d8a94a" stroke="#8a6420" strokeWidth="2" />
    <circle cx="299" cy="166" r="7" fill="#f3d58a" />
    <path d="M299 180a4 4 0 0 1 2 7.500V196h-4v-8.500A4 4 0 0 1 299 180Z" fill="#2a1c08" />
    <circle cx="392" cy="176" r="46" fill="rgba(255,255,255,.08)" stroke="#f3e6c4" strokeWidth="6" />
    <path d="M424 210l34 36" stroke="#f3e6c4" strokeWidth="10" strokeLinecap="round" />
    <path d="M374 176l12 12 24-26" fill="none" stroke="#7be0a0" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** The library carpet: one wet drop of black oil. */
const Carpet = () => (
  <svg viewBox="0 0 480 300" role="img" aria-label="A red carpet with a drop of black oil on it.">
    <rect width="480" height="300" fill="#7a2230" />
    <g fill="none" stroke="#d8a94a" strokeWidth="3" opacity=".55">
      <rect x="18" y="18" width="444" height="264" rx="6" />
      <rect x="34" y="34" width="412" height="232" rx="4" strokeDasharray="10 8" />
      {Array.from({ length: 6 }, (_, i) => <path key={i} d={`M${70 + i * 68} 60l22 22-22 22-22-22Z M${70 + i * 68} 196l22 22-22 22-22-22Z`} />)}
    </g>
    <ellipse cx="238" cy="156" rx="34" ry="22" fill="#0c0a10" />
    <ellipse cx="282" cy="176" rx="10" ry="7" fill="#0c0a10" />
    <ellipse cx="228" cy="148" rx="12" ry="5" fill="#fff" opacity=".35" />
    <circle cx="244" cy="158" r="74" fill="none" stroke="#f3e6c4" strokeWidth="7" />
    <path d="M296 212l48 52" stroke="#f3e6c4" strokeWidth="12" strokeLinecap="round" />
  </svg>
);

/** Seen from an upstairs window at night: a lantern in the greenhouse, and somebody in a wide hat watering plants. */
const Greenhouse = () => (
  <svg viewBox="0 0 480 300" role="img" aria-label="A greenhouse at night in the rain. Inside, a lantern is burning and a person in a wide hat is watering plants.">
    <rect width="480" height="300" fill="#131a36" />
    <rect y="236" width="480" height="64" fill="#16301f" />
    <circle cx="240" cy="170" r="130" fill="#ffcf7a" opacity=".12" />
    <path d="M120 236V120l120-62 120 62v116Z" fill="rgba(180,230,255,.16)" stroke="#cfe6ff" strokeWidth="4" strokeLinejoin="round" />
    <path d="M120 120h240M180 236V89M240 236V58M300 236V89M120 178h240" stroke="#cfe6ff" strokeWidth="2.500" opacity=".7" />
    <circle cx="270" cy="150" r="30" fill="#ffcf7a" opacity=".35" />
    <rect x="262" y="138" width="16" height="22" rx="3" fill="#fff3c4" stroke="#3a2710" strokeWidth="2" />
    <path d="M270 128v10" stroke="#3a2710" strokeWidth="2.500" />
    <g fill="#0d1020">
      <ellipse cx="204" cy="150" rx="30" ry="7" />
      <path d="M190 150c0-12 28-12 28 0Z" />
      <circle cx="204" cy="160" r="9" />
      <path d="M190 172h28l8 62h-44Z" />
      <path d="M216 186l26 8-2 8-26-6Z" />
      <path d="M240 190h16v14h-16ZM256 192l14-6v4l-14 8Z" />
    </g>
    <g fill="#2f9d62">
      <path d="M278 236c0-14 6-22 6-22s6 8 6 22ZM300 236c0-18 7-28 7-28s7 10 7 28ZM150 236c0-14 6-22 6-22s6 8 6 22ZM330 236c0-12 5-20 5-20s5 8 5 20Z" />
    </g>
    <circle cx="284" cy="212" r="5" fill="#ff8ac0" /><circle cx="307" cy="206" r="5" fill="#fff" /><circle cx="156" cy="212" r="5" fill="#ffd24a" />
    <Rain />
  </svg>
);

/** The hotel on two floors. The hall is downstairs; the library is upstairs at the end of the corridor. */
const Hotel = () => {
  const room = (x: number, y: number, w: number, h: number, name: string, fill = "#f7ecd0") => (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={fill} stroke="#3a2710" strokeWidth="3" />
      <text x={x + w / 2} y={y + h / 2 + 5} textAnchor="middle" fontSize="14" fontWeight="800" fill="#3a2710" fontFamily="sans-serif">{name}</text>
    </g>
  );
  return (
    <svg viewBox="0 0 480 300" role="img" aria-label="A plan of the hotel. Downstairs: the hall, the ballroom, the dining room and the kitchen. Upstairs: a long corridor, Room 7, Room 12, and the library at the far end.">
      <rect width="480" height="300" fill="#e9dbb4" />
      <text x="14" y="22" fontSize="13" fontWeight="800" fill="#7a5a20" fontFamily="sans-serif" letterSpacing="2">UPSTAIRS</text>
      {room(14, 30, 84, 62, "Stairs", "#e2d2a4")}
      {room(98, 30, 96, 62, "Room 7")}
      {room(194, 30, 96, 62, "Room 12")}
      {room(350, 30, 116, 102, "LIBRARY", "#ffd9a0")}
      <rect x="14" y="92" width="336" height="40" fill="#fff8e6" stroke="#3a2710" strokeWidth="3" />
      <text x="182" y="117" textAnchor="middle" fontSize="13" fontWeight="800" fill="#3a2710" fontFamily="sans-serif" letterSpacing="3">CORRIDOR</text>
      <rect x="290" y="30" width="60" height="62" fill="#f7ecd0" stroke="#3a2710" strokeWidth="3" />
      <path d="M350 104v18" stroke="#b3241b" strokeWidth="7" />
      <text x="14" y="160" fontSize="13" fontWeight="800" fill="#7a5a20" fontFamily="sans-serif" letterSpacing="2">DOWNSTAIRS</text>
      {room(14, 168, 84, 62, "Stairs", "#e2d2a4")}
      {room(98, 168, 110, 62, "HALL", "#ffd9a0")}
      {room(208, 168, 104, 62, "Ballroom")}
      {room(312, 168, 86, 62, "Dining")}
      {room(398, 168, 68, 62, "Kitchen")}
      <circle cx="122" cy="184" r="9" fill="#d8a94a" stroke="#3a2710" strokeWidth="2" /><path d="M122 184v-6M122 184h4" stroke="#3a2710" strokeWidth="2" />
      <rect x="14" y="230" width="452" height="14" fill="#8a6420" />
      <rect x="350" y="252" width="116" height="40" fill="rgba(47,157,98,.3)" stroke="#1f7446" strokeWidth="3" />
      <text x="408" y="277" textAnchor="middle" fontSize="13" fontWeight="800" fill="#14502f" fontFamily="sans-serif">Greenhouse</text>
      <text x="182" y="277" textAnchor="middle" fontSize="13" fontWeight="800" fill="#14502f" fontFamily="sans-serif" letterSpacing="3">GARDEN</text>
      <g stroke="#3a2710" strokeWidth="2">{Array.from({ length: 5 }, (_, i) => <path key={i} d={`M${26 + i * 15} 40v44M${26 + i * 15} 178v44`} />)}</g>
    </svg>
  );
};

/** The birthday table: an empty plate, crumbs, and little paw prints in pink cream. */
const Paws = () => {
  const paw = (x: number, y: number, r: number) => (
    <g transform={`translate(${x} ${y}) rotate(${r})`} fill="#ff8ac0">
      <ellipse cx="0" cy="4" rx="9" ry="8" /><circle cx="-9" cy="-7" r="4" /><circle cx="-3" cy="-11" r="4" /><circle cx="4" cy="-11" r="4" /><circle cx="10" cy="-6" r="4" />
    </g>
  );
  return (
    <svg viewBox="0 0 480 300" role="img" aria-label="A table with an empty plate, crumbs, and little pink paw prints going away.">
      <rect width="480" height="300" fill="#bfe3ff" />
      <path d="M0 170h480v130H0Z" fill="#f6d39a" />
      <path d="M30 120h420l30 80H0Z" fill="#fff" stroke="#e7b8c8" strokeWidth="4" />
      <ellipse cx="170" cy="150" rx="74" ry="20" fill="#e9eef7" stroke="#b8c2d8" strokeWidth="4" />
      <ellipse cx="170" cy="148" rx="46" ry="11" fill="#fff" />
      <g fill="#c98a4a"><circle cx="150" cy="146" r="4" /><circle cx="176" cy="152" r="3" /><circle cx="194" cy="144" r="4" /><circle cx="232" cy="160" r="3" /></g>
      <path d="M196 140c8-10 20-8 22 2-10 6-18 4-22-2Z" fill="#ff8ac0" />
      {paw(262, 150, 70)}{paw(304, 168, 78)}{paw(346, 150, 72)}{paw(388, 170, 80)}{paw(432, 154, 74)}
      <g fill="#ffd24a"><path d="M60 60l8 16h-16Z" /><path d="M110 40l8 16h-16Z" fill="#ff8ac0" /><path d="M370 44l8 16h-16Z" fill="#7be0a0" /><path d="M420 66l8 16h-16Z" /></g>
      <path d="M40 52c120 40 280 40 400 0" fill="none" stroke="#8a6420" strokeWidth="2" />
    </svg>
  );
};

/** Ned's bed: made, and empty. */
const Bed = () => (
  <svg viewBox="0 0 480 300" role="img" aria-label="A small bed. Nobody is in it.">
    <rect width="480" height="300" fill="#31406e" />
    <rect y="220" width="480" height="80" fill="#5a3a26" />
    <circle cx="400" cy="60" r="26" fill="#fff3c4" /><circle cx="390" cy="54" r="24" fill="#31406e" />
    <g fill="#fff" opacity=".8"><circle cx="60" cy="40" r="2.500" /><circle cx="140" cy="70" r="2" /><circle cx="300" cy="36" r="2.500" /><circle cx="230" cy="80" r="2" /></g>
    <rect x="70" y="120" width="24" height="130" rx="6" fill="#8f5a2b" />
    <rect x="386" y="160" width="24" height="90" rx="6" fill="#8f5a2b" />
    <rect x="82" y="176" width="316" height="56" rx="10" fill="#fff" stroke="#d6dcec" strokeWidth="4" />
    <rect x="96" y="156" width="92" height="36" rx="16" fill="#f1f4fb" stroke="#d6dcec" strokeWidth="4" />
    <path d="M200 176h198v40a10 10 0 0 1-10 10H200Z" fill="#4f7de0" />
    <path d="M200 176h198v12H200Z" fill="#7aa0f0" />
    <text x="300" y="150" textAnchor="middle" fontSize="54" fontWeight="900" fill="#fff3c4" fontFamily="sans-serif">?</text>
  </svg>
);

const ART: Record<string, () => JSX.Element> = { door: Door, carpet: Carpet, greenhouse: Greenhouse, hotel: Hotel, paws: Paws, bed: Bed };

export function Art({ id }: { id: string }) {
  const Draw = ART[id];
  return Draw ? <Draw /> : null;
}

/** The small picture on an evidence card: what kind of thing it is. */
export function KindIcon({ kind }: { kind: EvidenceKind }) {
  const common = { viewBox: "0 0 48 48", "aria-hidden": true } as const;
  switch (kind) {
    case "letter": return (
      <svg {...common}><rect x="5" y="11" width="38" height="27" rx="3" fill="#fbf1d6" stroke="#3a2710" strokeWidth="2.500" /><path d="M5 13l19 14 19-14" fill="none" stroke="#3a2710" strokeWidth="2.500" /><circle cx="24" cy="29" r="5" fill="#b3241b" /></svg>
    );
    case "log": return (
      <svg {...common}><rect x="9" y="7" width="30" height="36" rx="3" fill="#fbf1d6" stroke="#3a2710" strokeWidth="2.500" /><rect x="18" y="4" width="12" height="7" rx="2" fill="#8a6420" /><path d="M14 18h5M23 18h11M14 25h5M23 25h11M14 32h5M23 32h11" stroke="#3a2710" strokeWidth="2.500" strokeLinecap="round" /></svg>
    );
    case "bill": return (
      <svg {...common}><path d="M11 5h26v38l-4.500-3-4.500 3-4-3-4 3-4.500-3-4.500 3Z" fill="#fff" stroke="#3a2710" strokeWidth="2.500" strokeLinejoin="round" /><path d="M16 14h16M16 21h16M16 28h9" stroke="#3a2710" strokeWidth="2.500" strokeLinecap="round" /></svg>
    );
    case "photo": return (
      <svg {...common}><rect x="6" y="7" width="36" height="34" rx="2" fill="#fff" stroke="#3a2710" strokeWidth="2.500" /><rect x="10" y="11" width="28" height="20" fill="#31406e" /><circle cx="31" cy="17" r="3" fill="#fff3c4" /><path d="M10 31l9-10 7 7 4-4 8 7Z" fill="#2f9d62" /></svg>
    );
    case "map": return (
      <svg {...common}><path d="M5 11l12-4 14 4 12-4v30l-12 4-14-4-12 4Z" fill="#e9dbb4" stroke="#3a2710" strokeWidth="2.500" strokeLinejoin="round" /><path d="M17 7v30M31 11v30" stroke="#3a2710" strokeWidth="2" /><path d="M10 28l5-6 6 4 5-8" fill="none" stroke="#b3241b" strokeWidth="2.500" strokeDasharray="3 3" /></svg>
    );
    case "witness": return (
      <svg {...common}><path d="M7 9h34a3 3 0 0 1 3 3v18a3 3 0 0 1-3 3H24l-9 9v-9H7a3 3 0 0 1-3-3V12a3 3 0 0 1 3-3Z" fill="#fffaf0" stroke="#3a2710" strokeWidth="2.500" strokeLinejoin="round" /><path d="M12 18h24M12 25h16" stroke="#3a2710" strokeWidth="2.500" strokeLinecap="round" /></svg>
    );
    default: return (
      <svg {...common}><rect x="8" y="9" width="32" height="32" rx="2" fill="#ffe98a" stroke="#3a2710" strokeWidth="2.500" /><circle cx="24" cy="9" r="5" fill="#b3241b" /><path d="M14 21h20M14 28h20M14 35h12" stroke="#3a2710" strokeWidth="2.500" strokeLinecap="round" /></svg>
    );
  }
}


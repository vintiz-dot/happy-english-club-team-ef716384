/**
 * Clear inline SVG visual badges for 4th-grade ESL learners in The Midnight Guest and Case Files.
 * Zero emoji: every icon is crisp vector art matching the game's warm amber/parchment palette.
 */
import type { TraitId } from "@/lib/arcade/mystery/cast";

/** Compact trait illustration: positive (`value = true`) or negative (`value = false`). */
export function TraitIcon({ trait, value, size = 44 }: { trait: TraitId; value: boolean; size?: number }) {
  const accent = value ? "#ffcf7a" : "#9fb2d4";
  const bg = value ? "rgba(255, 207, 122, 0.18)" : "rgba(159, 178, 212, 0.14)";
  const ring = value ? "#d8a94a" : "rgba(159, 178, 212, 0.55)";

  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" style={{ display: "block", flex: "none" }}>
      <rect x="3" y="3" width="58" height="58" rx="14" fill={bg} stroke={ring} strokeWidth="2.5" />
      {trait === "hat" && (
        <g>
          <ellipse cx="32" cy="40" rx="22" ry="6" fill={accent} />
          <path d="M18 39 L22 18 Q32 14 42 18 L46 39 Z" fill={value ? "#c47d2a" : "#64748b"} stroke="#241a3c" strokeWidth="2" />
          <rect x="20" y="33" width="24" height="5" rx="2" fill={value ? "#ff5a4d" : "#94a3b8"} />
        </g>
      )}
      {trait === "glasses" && (
        <g fill="none" stroke={accent} strokeWidth="3.5" strokeLinecap="round">
          <circle cx="21" cy="34" r="9.5" fill={value ? "rgba(159, 227, 255, 0.28)" : "none"} />
          <circle cx="43" cy="34" r="9.5" fill={value ? "rgba(159, 227, 255, 0.28)" : "none"} />
          <path d="M30.5 34 Q32 31 33.5 34" />
          <path d="M11 33 L8 31 M53 33 L56 31" />
        </g>
      )}
      {trait === "scarf" && (
        <g>
          <path d="M14 26 Q32 34 50 26 L48 36 Q32 43 16 36 Z" fill={value ? "#e05a47" : "#64748b"} stroke="#241a3c" strokeWidth="2" />
          <path d="M35 35 L43 35 L45 52 L35 50 Z" fill={value ? "#ffcf7a" : "#94a3b8"} stroke="#241a3c" strokeWidth="2" />
          <line x1="22" y1="29" x2="21" y2="37" stroke="#fff3c4" strokeWidth="2.5" />
          <line x1="30" y1="31" x2="30" y2="39" stroke="#fff3c4" strokeWidth="2.5" />
        </g>
      )}
      {trait === "coat" && (
        <g>
          <path d="M22 14 L42 14 L50 26 L44 30 L43 52 L21 52 L20 30 L14 26 Z" fill={value ? "#3b8276" : "#64748b"} stroke="#241a3c" strokeWidth="2" />
          <path d="M26 14 L32 25 L38 14" fill="none" stroke={accent} strokeWidth="2.5" />
          <rect x="21" y="34" width="22" height="5" rx="2" fill={accent} />
          <circle cx="32" cy="44" r="2.2" fill={accent} />
        </g>
      )}
      {trait === "item" && value && (
        <g>
          {/* Glowing lamp / lantern */}
          <path d="M25 16 Q32 10 39 16" fill="none" stroke="#ffcf7a" strokeWidth="2.5" strokeLinecap="round" />
          <rect x="22" y="18" width="20" height="5" rx="2" fill="#d8a94a" />
          <rect x="21" y="23" width="22" height="23" rx="5" fill="#fff3b0" stroke="#d8a94a" strokeWidth="2.5" />
          <circle cx="32" cy="34" r="6" fill="#ff9f1c" />
          <rect x="20" y="46" width="24" height="5" rx="2" fill="#d8a94a" />
        </g>
      )}
      {trait === "item" && !value && (
        <g>
          {/* Umbrella */}
          <path d="M13 33 Q32 11 51 33 Z" fill="#5b7ec9" stroke="#d9e6ff" strokeWidth="2.2" />
          <line x1="32" y1="15" x2="32" y2="48" stroke="#ffcf7a" strokeWidth="3" strokeLinecap="round" />
          <path d="M32 48 Q32 54 38 54 Q42 54 42 50" fill="none" stroke="#ffcf7a" strokeWidth="3" strokeLinecap="round" />
        </g>
      )}
      {trait === "cat" && (
        <g>
          <path d="M21 26 L23 14 L30 21 L34 21 L41 14 L43 26 Q46 37 32 46 Q18 37 21 26 Z" fill={value ? "#f4a261" : "#64748b"} stroke="#241a3c" strokeWidth="2" />
          <circle cx="27" cy="30" r="2.5" fill="#241a3c" />
          <circle cx="37" cy="30" r="2.5" fill="#241a3c" />
          <path d="M29 36 Q32 39 35 36" fill="none" stroke="#241a3c" strokeWidth="2" strokeLinecap="round" />
          <path d="M44 42 Q53 38 51 28" fill="none" stroke={value ? "#f4a261" : "#64748b"} strokeWidth="3.5" strokeLinecap="round" />
        </g>
      )}
      {trait === "wet" && (
        <g>
          <path d="M23 16 Q15 28 23 34 Q31 28 23 16 Z" fill={value ? "#5eeaff" : "#94a3b8"} />
          <path d="M41 22 Q34 33 41 39 Q48 33 41 22 Z" fill={value ? "#5eeaff" : "#94a3b8"} />
          <ellipse cx="32" cy="48" rx="18" ry="5" fill={value ? "rgba(94, 234, 255, 0.55)" : "rgba(148, 163, 184, 0.35)"} />
        </g>
      )}
      {/* Red diagonal slash for negative traits (except item, where false = umbrella is its own concrete object) */}
      {!value && trait !== "item" && (
        <g>
          <line x1="12" y1="52" x2="52" y2="12" stroke="#ff5a4d" strokeWidth="5" strokeLinecap="round" />
          <line x1="12" y1="52" x2="52" y2="12" stroke="#fff3f0" strokeWidth="1.5" strokeLinecap="round" opacity="0.65" />
        </g>
      )}
    </svg>
  );
}

/** Short ESL-friendly label for a trait pill so 4th graders map the icon to simple English words. */
export function traitTag(trait: TraitId, value: boolean, band: number): string {
  switch (trait) {
    case "hat": return value ? "HAS HAT" : "NO HAT";
    case "glasses": return value ? "GLASSES" : "NO GLASSES";
    case "scarf": return value ? "SCARF" : "NO SCARF";
    case "coat": return value ? "LONG COAT" : "NO COAT";
    case "item": return value ? (band <= 1 ? "LAMP" : "LANTERN") : "UMBRELLA";
    case "cat": return value ? "WITH CAT" : "NO CAT";
    case "wet": return value ? "WET SHOES" : "DRY SHOES";
  }
}

export type StepKind = "question" | "clue" | "folder" | "chat" | "compare" | "safe" | "accuse";

/** Crisp icons for turn trackers and Case Files action cards. */
export function StepIcon({ kind, size = 26 }: { kind: StepKind; size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" style={{ display: "block", flex: "none" }}>
      {kind === "question" && (
        <g fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="16" cy="16" r="12" />
          <path d="M12.5 12.5 Q12.5 9.5 16 9.5 Q19.5 9.5 19.5 12.2 Q19.5 14.5 16 15.8 L16 18" />
          <circle cx="16" cy="22" r="1.2" fill="currentColor" />
        </g>
      )}
      {kind === "clue" && (
        <g fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="14" cy="14" r="8" />
          <line x1="20" y1="20" x2="27" y2="27" strokeWidth="3.2" />
        </g>
      )}
      {kind === "folder" && (
        <g fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 10 L12 10 L15 13 L28 13 L28 25 L4 25 Z" />
        </g>
      )}
      {kind === "chat" && (
        <g fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 7 L27 7 L27 21 L14 21 L8 26 L9 21 L5 21 Z" />
        </g>
      )}
      {kind === "compare" && (
        <g fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="6" width="10" height="14" rx="2" />
          <rect x="18" y="12" width="10" height="14" rx="2" />
          <path d="M14 13 L18 17" />
        </g>
      )}
      {kind === "safe" && (
        <g fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="16" cy="16" r="12" strokeWidth="2.4" />
          <path d="M10.5 16.5 L14.5 20.5 L22 12" />
        </g>
      )}
      {kind === "accuse" && (
        <g fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="16,4 19.6,11.6 28,12.6 21.8,18.4 23.4,26.8 16,22.7 8.6,26.8 10.2,18.4 4,12.6 12.4,11.6" />
        </g>
      )}
    </svg>
  );
}

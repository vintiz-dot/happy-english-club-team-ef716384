/**
 * Handcrafted student game avatars, custom paper-cut avatar studio, and multi-layer privacy resolver.
 *
 * Goals (owner, 21 Dec 2026):
 *   - Show a preset character avatar automatically for students who have no uploaded profile photo.
 *   - Let ALL students — including students who ALREADY uploaded a photo — build and wear their own
 *     custom handcrafted avatar without overwriting their uploaded photo.
 *   - Keep avatar choice open at the student level ('auto' | 'photo' | 'custom' | 'preset' | 'initials')
 *     with a student-level privacy switch ('hidePhotoOnClassScreen').
 *   - Let teachers toggle classroom big-screen display ('student_choice' | 'avatars_only' | 'photos_allowed' | 'initials_only')
 *     and mask individual students for a session, while ALWAYS honoring a student's 'hidePhotoOnClassScreen' opt-out.
 *   - On Home Missions, show ONLY the playing child — never any classmate.
 */
import { getSupabaseStorageUrl } from "@/lib/supabaseUrl";

const PRESET_DB_PATHS = [
  "/src/assets/avatars/avatar-003.png",
  "/src/assets/avatars/avatar-006.png",
  "/src/assets/avatars/avatar-007.png",
  "/src/assets/avatars/avatar-009.png",
  "/src/assets/avatars/avatar-018.png",
  "/src/assets/avatars/avatar-025.png",
  "/src/assets/avatars/avatar-050.png",
  "/src/assets/avatars/avatar-051.png",
  "/src/assets/avatars/avatar-054.png",
  "/src/assets/avatars/avatar-055.png",
] as const;

// Resolved by Vite in browser/production builds; safely skipped in Node esbuild SSR harnesses that omit a .png loader.
const VITE_PRESET_GLOB: Record<string, string> =
  typeof (import.meta as unknown as { glob?: unknown }).glob === "function"
    ? (import.meta as unknown as {
        glob: (p: string, o: { eager: true; import: "default" }) => Record<string, string>;
      }).glob("/src/assets/avatars/*.png", { eager: true, import: "default" })
    : {};

const PRESET_AVATAR_MAP: Record<string, string> = Object.fromEntries(
  PRESET_DB_PATHS.map((p) => [p, VITE_PRESET_GLOB[p] || p]),
);

const PRESET_AVATAR_LIST: string[] = PRESET_DB_PATHS.map((p) => PRESET_AVATAR_MAP[p]);

function resolveAvatarAssetUrl(dbUrl: string | null): string {
  if (!dbUrl) return "";
  const trimmed = dbUrl.trim();
  if (!trimmed) return "";
  return PRESET_AVATAR_MAP[trimmed] || getSupabaseStorageUrl(trimmed);
}

function resolveSeededPresetAvatarUrl(seed?: string): string {
  if (!seed) return PRESET_AVATAR_LIST[0];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) - hash) + seed.charCodeAt(i);
    hash = hash & hash;
  }
  return PRESET_AVATAR_LIST[Math.abs(hash) % PRESET_AVATAR_LIST.length];
}

export type StudentAvatarDisplayMode = "auto" | "photo" | "custom" | "preset" | "initials";

export type TeacherFacePolicy = "student_choice" | "avatars_only" | "photos_allowed" | "initials_only";

export type GameFaceContext = "class_board" | "home_mission" | "profile";

export interface CustomAvatarSpec {
  skin: number;
  hairStyle: number;
  hairColor: number;
  expression: number;
  outfit: number;
  accessory: number;
  backdrop: number;
}

export interface StudentGameProfile {
  studentId: string;
  customAvatar: CustomAvatarSpec | null;
  displayMode: StudentAvatarDisplayMode;
  hidePhotoOnClassScreen: boolean;
}

export interface ResolvedGameFace {
  kind: "photo" | "custom" | "preset" | "initials";
  src: string | null;
  initials: string;
  hasUploadedPhoto: boolean;
  hasCustomAvatar: boolean;
  privacyProtected: boolean;
}

export const AVATAR_PALETTES = {
  skins: [
    { label: "Porcelain", base: "#f8dcc6", shade: "#e3bda1", blush: "#f29c8b" },
    { label: "Peach", base: "#f2c8a2", shade: "#dba77c", blush: "#eb8f7e" },
    { label: "Honey", base: "#e3ad7d", shade: "#c88d5b", blush: "#db7d6c" },
    { label: "Warm Tan", base: "#c98d5c", shade: "#ab6f40", blush: "#c46c5e" },
    { label: "Chestnut", base: "#9f663e", shade: "#804c28", blush: "#a8534b" },
    { label: "Espresso", base: "#73462a", shade: "#57311a", blush: "#853f3a" },
  ],
  hairColors: [
    { label: "Ink Black", hex: "#1e1b22", hi: "#3c3744" },
    { label: "Dark Roast", hex: "#3d271d", hi: "#5e3e30" },
    { label: "Chestnut", hex: "#734226", hi: "#995a36" },
    { label: "Auburn", hex: "#a8442a", hi: "#cc5c3f" },
    { label: "Marigold", hex: "#d49a35", hi: "#ecc45c" },
    { label: "Hanoi Indigo", hex: "#23395d", hi: "#3b5c8f" },
    { label: "Jade Mint", hex: "#237a68", hi: "#3aa38d" },
  ],
  hairStyles: [
    "Short Spiky",
    "Classic Bob",
    "Twin Buns",
    "Curly Cloud",
    "Side Sweep",
    "High Ponytail",
    "Wavy Long",
    "Cropped Neat",
  ],
  expressions: [
    "Bright Smile",
    "Big Grin",
    "Cheerful Wink",
    "Determined",
    "Curious",
    "Cat Smile",
  ],
  outfits: [
    { label: "HEC Blazer", body: "#162642", collar: "#d9a441", trim: "#f7efe0" },
    { label: "Street Hoodie", body: "#d95b43", collar: "#f5ebd6", trim: "#f2c14e" },
    { label: "Jade Explorer", body: "#2a7f62", collar: "#e8c56b", trim: "#f7efe0" },
    { label: "Mustard Varsity", body: "#d99b26", collar: "#1e293b", trim: "#fffdf7" },
    { label: "Inventor Coat", body: "#f4ede0", collar: "#365f8a", trim: "#d95b43" },
    { label: "Story Cape", body: "#7a3e65", collar: "#f0b849", trim: "#fbf5e8" },
  ],
  accessories: [
    "None",
    "Round Glasses",
    "Star Shades",
    "Artist Beret",
    "Non La Hat",
    "Headphones",
    "Cat Headband",
    "Brass Crown",
  ],
  backdrops: [
    { label: "Warm Cream", bg: "#f6ead4", ring: "#d9a441", dot: "#e6d2ad" },
    { label: "Terracotta", bg: "#f4d4c4", ring: "#d95b43", dot: "#e6b6a1" },
    { label: "Lotus Jade", bg: "#d4ebe0", ring: "#2a7f62", dot: "#b2d9c7" },
    { label: "West Lake Sky", bg: "#d6e6f5", ring: "#336699", dot: "#b4cfe8" },
    { label: "Lantern Gold", bg: "#f9e7b8", ring: "#c9831d", dot: "#ebd08d" },
    { label: "Plum Paper", bg: "#ead9ec", ring: "#7a4485", dot: "#d4b8d9" },
    { label: "Sage Leaf", bg: "#e2ebd5", ring: "#587a38", dot: "#c7d6b2" },
    { label: "Coral Peach", bg: "#fae0d4", ring: "#c9593e", dot: "#ebc1ae" },
  ],
} as const;

export const DEFAULT_CUSTOM_AVATAR: CustomAvatarSpec = {
  skin: 1,
  hairStyle: 0,
  hairColor: 0,
  expression: 0,
  outfit: 0,
  accessory: 0,
  backdrop: 0,
};

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const clampIdx = (n: unknown, len: number, fallback = 0): number => {
  const v = typeof n === "number" && Number.isFinite(n) ? Math.floor(n) : fallback;
  return ((v % len) + len) % len;
};

export function normalizeCustomAvatar(raw: unknown, fallbackSeed?: string): CustomAvatarSpec | null {
  if (!raw || typeof raw !== "object") return fallbackSeed ? seedCustomAvatar(fallbackSeed) : null;
  const r = raw as Record<string, unknown>;
  return {
    skin: clampIdx(r.skin, AVATAR_PALETTES.skins.length, 1),
    hairStyle: clampIdx(r.hairStyle, AVATAR_PALETTES.hairStyles.length, 0),
    hairColor: clampIdx(r.hairColor, AVATAR_PALETTES.hairColors.length, 0),
    expression: clampIdx(r.expression, AVATAR_PALETTES.expressions.length, 0),
    outfit: clampIdx(r.outfit, AVATAR_PALETTES.outfits.length, 0),
    accessory: clampIdx(r.accessory, AVATAR_PALETTES.accessories.length, 0),
    backdrop: clampIdx(r.backdrop, AVATAR_PALETTES.backdrops.length, 0),
  };
}

/** Deterministic starter custom avatar for any student ID so the studio opens on a unique look. */
export function seedCustomAvatar(seed: string): CustomAvatarSpec {
  const h = hashSeed(seed || "hec-student");
  return {
    skin: h % AVATAR_PALETTES.skins.length,
    hairStyle: (h >>> 3) % AVATAR_PALETTES.hairStyles.length,
    hairColor: (h >>> 6) % AVATAR_PALETTES.hairColors.length,
    expression: (h >>> 9) % AVATAR_PALETTES.expressions.length,
    outfit: (h >>> 12) % AVATAR_PALETTES.outfits.length,
    accessory: (h >>> 15) % AVATAR_PALETTES.accessories.length,
    backdrop: (h >>> 18) % AVATAR_PALETTES.backdrops.length,
  };
}

export function studentInitials(name: string): string {
  const cleaned = (name || "").replace(/\([^)]*\)/g, " ").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const PRESET_VALUES = new Set<string>([...Object.keys(PRESET_AVATAR_MAP), ...Object.values(PRESET_AVATAR_MAP)]);

/** True when `avatarUrl` is a real uploaded student photo rather than a built-in preset or custom data URI. */
export function isUploadedPhotoUrl(avatarUrl: string | null | undefined): boolean {
  if (!avatarUrl) return false;
  const trimmed = avatarUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("data:image/svg+xml") || trimmed.startsWith("hec-avatar:")) return false;
  if (PRESET_VALUES.has(trimmed)) return false;
  if (/\/assets\/avatars\/avatar-\d+/i.test(trimmed)) return false;
  return true;
}

/** True when `avatarUrl` points to one of the school's built-in preset character avatars. */
export function isPresetAvatarUrl(avatarUrl: string | null | undefined): boolean {
  if (!avatarUrl) return false;
  const trimmed = avatarUrl.trim();
  return PRESET_VALUES.has(trimmed) || /\/assets\/avatars\/avatar-\d+/i.test(trimmed);
}

/** Renders a handcrafted paper-cut / inked storybook SVG portrait from `CustomAvatarSpec`. */
export function renderCustomAvatarSvg(input: CustomAvatarSpec): string {
  const s = normalizeCustomAvatar(input) ?? DEFAULT_CUSTOM_AVATAR;
  const skin = AVATAR_PALETTES.skins[s.skin];
  const hair = AVATAR_PALETTES.hairColors[s.hairColor];
  const outfit = AVATAR_PALETTES.outfits[s.outfit];
  const bg = AVATAR_PALETTES.backdrops[s.backdrop];
  const ink = "#1e1b18";

  const hairBack = (() => {
    switch (s.hairStyle) {
      case 1: // Classic Bob
        return `<path d="M24 54 C22 28 36 18 60 18 C84 18 98 28 96 54 L94 82 C88 86 82 85 79 80 L26 80 Z" fill="${hair.hex}" stroke="${ink}" stroke-width="2.6"/>`;
      case 2: // Twin Buns
        return `<circle cx="27" cy="30" r="12" fill="${hair.hex}" stroke="${ink}" stroke-width="2.6"/><circle cx="93" cy="30" r="12" fill="${hair.hex}" stroke="${ink}" stroke-width="2.6"/>`;
      case 3: // Curly Cloud
        return `<g fill="${hair.hex}" stroke="${ink}" stroke-width="2.5"><circle cx="30" cy="44" r="14"/><circle cx="42" cy="27" r="15"/><circle cx="60" cy="23" r="16"/><circle cx="78" cy="27" r="15"/><circle cx="90" cy="44" r="14"/><circle cx="28" cy="60" r="11"/><circle cx="92" cy="60" r="11"/></g>`;
      case 5: // High Ponytail
        return `<path d="M76 24 C95 18 106 34 99 56 C94 48 87 43 79 42 Z" fill="${hair.hex}" stroke="${ink}" stroke-width="2.6"/>`;
      case 6: // Wavy Long
        return `<path d="M24 50 C22 24 38 17 60 17 C82 17 98 24 96 50 C99 68 95 86 88 96 L32 96 C25 86 21 68 24 50 Z" fill="${hair.hex}" stroke="${ink}" stroke-width="2.6"/>`;
      default:
        return "";
    }
  })();

  const hairFront = (() => {
    switch (s.hairStyle) {
      case 0: // Short Spiky
        return `<path d="M28 50 L31 32 L40 38 L47 22 L57 33 L66 20 L74 34 L85 26 L89 40 L92 50 C84 39 73 36 60 36 C46 36 35 39 28 50 Z" fill="${hair.hex}" stroke="${ink}" stroke-width="2.6" stroke-linejoin="round"/>`;
      case 1: // Classic Bob bangs
        return `<path d="M27 48 C30 27 44 21 60 21 C76 21 90 27 93 48 C83 41 72 39 60 39 C48 39 37 41 27 48 Z" fill="${hair.hex}" stroke="${ink}" stroke-width="2.6"/>`;
      case 2: // Twin Buns fringe
        return `<path d="M29 49 C31 28 44 22 60 22 C76 22 89 28 91 49 C80 39 70 38 60 44 C50 38 40 39 29 49 Z" fill="${hair.hex}" stroke="${ink}" stroke-width="2.6"/>`;
      case 3: // Curly Cloud top highlight
        return `<path d="M33 43 C38 30 49 27 60 29 C71 27 82 30 87 43 C78 36 69 35 60 38 C51 35 42 36 33 43 Z" fill="${hair.hi}"/>`;
      case 4: // Side Sweep
        return `<path d="M27 52 C27 28 43 20 63 20 C80 20 92 29 92 49 C78 35 56 34 34 49 Z" fill="${hair.hex}" stroke="${ink}" stroke-width="2.6"/>`;
      case 5: // High Ponytail crown
        return `<path d="M29 49 C31 28 45 22 60 22 C75 22 89 28 91 49 C82 39 70 36 60 37 C48 36 38 39 29 49 Z" fill="${hair.hex}" stroke="${ink}" stroke-width="2.6"/>`;
      case 6: // Wavy Long parted bangs
        return `<path d="M27 50 C31 27 45 20 60 20 C75 20 89 27 93 50 C81 42 69 36 60 32 C51 36 39 42 27 50 Z" fill="${hair.hex}" stroke="${ink}" stroke-width="2.6"/>`;
      default: // Cropped Neat
        return `<path d="M30 48 C32 30 44 24 60 24 C76 24 88 30 90 48 C81 38 71 35 60 35 C49 35 39 38 30 48 Z" fill="${hair.hex}" stroke="${ink}" stroke-width="2.6"/>`;
    }
  })();

  const eyesAndMouth = (() => {
    switch (s.expression) {
      case 1: // Big Grin
        return `<circle cx="46" cy="57" r="3.6" fill="${ink}"/><circle cx="74" cy="57" r="3.6" fill="${ink}"/><circle cx="47.2" cy="55.7" r="1.2" fill="#fff"/><circle cx="75.2" cy="55.7" r="1.2" fill="#fff"/><path d="M46 69 Q60 81 74 69 Z" fill="#fff" stroke="${ink}" stroke-width="2.5" stroke-linejoin="round"/>`;
      case 2: // Cheerful Wink
        return `<circle cx="46" cy="57" r="3.6" fill="${ink}"/><circle cx="47.2" cy="55.7" r="1.2" fill="#fff"/><path d="M69 57 Q74 52 79 57" fill="none" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/><path d="M49 70 Q60 78 72 69" fill="none" stroke="${ink}" stroke-width="2.7" stroke-linecap="round"/>`;
      case 3: // Determined
        return `<path d="M40 50 L51 53 M80 50 L69 53" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/><circle cx="46" cy="58" r="3.5" fill="${ink}"/><circle cx="74" cy="58" r="3.5" fill="${ink}"/><path d="M50 71 Q60 68 71 70" fill="none" stroke="${ink}" stroke-width="2.7" stroke-linecap="round"/>`;
      case 4: // Curious
        return `<path d="M41 49 Q46 46 51 49 M69 51 Q74 49 79 51" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/><circle cx="46" cy="57" r="3.9" fill="${ink}"/><circle cx="74" cy="57" r="3.4" fill="${ink}"/><circle cx="47.3" cy="55.6" r="1.3" fill="#fff"/><circle cx="75.1" cy="55.8" r="1.1" fill="#fff"/><ellipse cx="60" cy="72" rx="4.5" ry="3.4" fill="${ink}"/>`;
      case 5: // Cat Smile
        return `<circle cx="46" cy="57" r="3.6" fill="${ink}"/><circle cx="74" cy="57" r="3.6" fill="${ink}"/><circle cx="47.2" cy="55.7" r="1.2" fill="#fff"/><circle cx="75.2" cy="55.7" r="1.2" fill="#fff"/><path d="M49 70 Q54.5 75 60 70 Q65.5 75 71 70" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;
      default: // Bright Smile
        return `<circle cx="46" cy="57" r="3.6" fill="${ink}"/><circle cx="74" cy="57" r="3.6" fill="${ink}"/><circle cx="47.2" cy="55.7" r="1.2" fill="#fff"/><circle cx="75.2" cy="55.7" r="1.2" fill="#fff"/><path d="M48 69 Q60 78 72 69" fill="none" stroke="${ink}" stroke-width="2.8" stroke-linecap="round"/>`;
    }
  })();

  const accessorySvg = (() => {
    switch (s.accessory) {
      case 1: // Round Glasses
        return `<g fill="none" stroke="${ink}" stroke-width="2.5"><circle cx="46" cy="57" r="9.5" fill="rgba(255,255,255,0.22)"/><circle cx="74" cy="57" r="9.5" fill="rgba(255,255,255,0.22)"/><path d="M55.5 57 H64.5"/></g>`;
      case 2: // Star Shades
        return `<g stroke="${ink}" stroke-width="2.3" fill="#e8a838"><rect x="35" y="51" width="21" height="12" rx="4"/><rect x="64" y="51" width="21" height="12" rx="4"/><path d="M56 56 H64"/></g>`;
      case 3: // Artist Beret
        return `<path d="M26 33 C25 18 52 12 78 17 C92 20 96 29 88 35 C71 31 45 31 26 33 Z" fill="#c94a38" stroke="${ink}" stroke-width="2.6"/><path d="M58 14 L61 9" stroke="${ink}" stroke-width="2.6" stroke-linecap="round"/>`;
      case 4: // Non La Hat (Vietnamese conical straw hat)
        return `<g stroke="${ink}" stroke-width="2.5" stroke-linejoin="round"><polygon points="60,8 16,37 104,37" fill="#ebd39b"/><line x1="60" y1="8" x2="38" y2="37" stroke="#c9a968" stroke-width="1.6"/><line x1="60" y1="8" x2="60" y2="37" stroke="#c9a968" stroke-width="1.6"/><line x1="60" y1="8" x2="82" y2="37" stroke="#c9a968" stroke-width="1.6"/></g>`;
      case 5: // Headphones
        return `<g stroke="${ink}" stroke-width="2.6"><path d="M26 56 C25 27 95 27 94 56" fill="none" stroke-width="4"/><rect x="20" y="49" width="9" height="18" rx="4.5" fill="#d95b43"/><rect x="91" y="49" width="9" height="18" rx="4.5" fill="#d95b43"/></g>`;
      case 6: // Cat Headband
        return `<g stroke="${ink}" stroke-width="2.5" stroke-linejoin="round"><polygon points="31,34 36,15 49,27" fill="#e87a64"/><polygon points="89,34 84,15 71,27" fill="#e87a64"/><polygon points="35,31 38,20 46,27" fill="#fbd5c8" stroke="none"/><polygon points="85,31 82,20 74,27" fill="#fbd5c8" stroke="none"/></g>`;
      case 7: // Brass Crown
        return `<polygon points="38,27 42,12 52,21 60,9 68,21 78,12 82,27" fill="#f0b849" stroke="${ink}" stroke-width="2.5" stroke-linejoin="round"/>`;
      default:
        return "";
    }
  })();

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">`,
    `<rect width="120" height="120" rx="60" fill="${bg.bg}"/>`,
    `<circle cx="24" cy="26" r="4" fill="${bg.dot}"/><circle cx="97" cy="29" r="3.5" fill="${bg.dot}"/><circle cx="20" cy="86" r="3" fill="${bg.dot}"/><circle cx="100" cy="82" r="4.5" fill="${bg.dot}"/>`,
    hairBack,
    // Shoulders & handcrafted outfit
    `<path d="M22 120 C24 93 39 85 60 85 C81 85 96 93 98 120 Z" fill="${outfit.body}" stroke="${ink}" stroke-width="2.8"/>`,
    `<path d="M46 86 L60 103 L74 86" fill="${outfit.trim}" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>`,
    `<path d="M43 86 L53 102 L44 106 L37 91 Z M77 86 L67 102 L76 106 L83 91 Z" fill="${outfit.collar}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round"/>`,
    // Neck & ears
    `<rect x="52" y="75" width="16" height="15" rx="6" fill="${skin.shade}" stroke="${ink}" stroke-width="2.4"/>`,
    `<circle cx="29" cy="59" r="6.5" fill="${skin.shade}" stroke="${ink}" stroke-width="2.5"/><circle cx="91" cy="59" r="6.5" fill="${skin.shade}" stroke="${ink}" stroke-width="2.5"/>`,
    // Head
    `<rect x="31" y="27" width="58" height="56" rx="26" fill="${skin.base}" stroke="${ink}" stroke-width="2.8"/>`,
    `<ellipse cx="40" cy="65" rx="5.2" ry="3.1" fill="${skin.blush}" opacity="0.55"/><ellipse cx="80" cy="65" rx="5.2" ry="3.1" fill="${skin.blush}" opacity="0.55"/>`,
    eyesAndMouth,
    hairFront,
    accessorySvg,
    `<circle cx="60" cy="60" r="57.5" fill="none" stroke="${bg.ring}" stroke-width="3.5"/>`,
    `</svg>`,
  ].join("");
}

export function renderCustomAvatarDataUri(spec: CustomAvatarSpec): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(renderCustomAvatarSvg(spec))}`;
}

export interface ResolveGameFaceInput {
  id: string;
  name: string;
  uploadedOrDbAvatarUrl?: string | null;
  profile?: Partial<StudentGameProfile> | null;
  context: GameFaceContext;
  teacherPolicy?: TeacherFacePolicy;
  sessionMaskedIds?: ReadonlySet<string>;
}

/**
 * Resolves what face/avatar to render for one student, enforcing student-level choice,
 * student-level classroom privacy, teacher classroom toggles, and preset fallback for students without uploads.
 */
export function resolveStudentGameFace(input: ResolveGameFaceInput): ResolvedGameFace {
  const initials = studentInitials(input.name);
  const rawUrl = input.uploadedOrDbAvatarUrl ?? null;
  const hasUploadedPhoto = isUploadedPhotoUrl(rawUrl);
  const customSpec = input.profile?.customAvatar ? normalizeCustomAvatar(input.profile.customAvatar) : null;
  const hasCustomAvatar = !!customSpec;
  const displayMode: StudentAvatarDisplayMode = input.profile?.displayMode ?? "auto";
  const hideOnClass = !!input.profile?.hidePhotoOnClassScreen;
  const teacherPolicy: TeacherFacePolicy = input.teacherPolicy ?? "student_choice";
  const maskedForSession = input.context === "class_board" && !!input.sessionMaskedIds?.has(input.id);

  // 1. Explicit initials-only modes (session mask, teacher initials policy, or student initials choice)
  if (
    maskedForSession ||
    (input.context === "class_board" && teacherPolicy === "initials_only") ||
    displayMode === "initials"
  ) {
    return {
      kind: "initials",
      src: null,
      initials,
      hasUploadedPhoto,
      hasCustomAvatar,
      privacyProtected: hideOnClass || maskedForSession || displayMode === "initials",
    };
  }

  const presetFallbackSrc = isPresetAvatarUrl(rawUrl)
    ? resolveAvatarAssetUrl(rawUrl)
    : resolveSeededPresetAvatarUrl(input.id || input.name);

  const customSrc = customSpec ? renderCustomAvatarDataUri(customSpec) : null;

  // Can this student's real uploaded photo be shown in this context?
  const photoAllowedHere =
    hasUploadedPhoto &&
    !(input.context === "class_board" && hideOnClass) &&
    !(input.context === "class_board" && teacherPolicy === "avatars_only");

  // 2. Teacher explicitly asked for "Avatars only" on the classroom screen
  if (input.context === "class_board" && teacherPolicy === "avatars_only") {
    if (customSrc && displayMode !== "preset") {
      return { kind: "custom", src: customSrc, initials, hasUploadedPhoto, hasCustomAvatar, privacyProtected: true };
    }
    return { kind: "preset", src: presetFallbackSrc, initials, hasUploadedPhoto, hasCustomAvatar, privacyProtected: true };
  }

  // 3. Teacher picked "Real photos (where allowed)" -> show uploaded photo if student has NOT opted out
  if (input.context === "class_board" && teacherPolicy === "photos_allowed") {
    if (photoAllowedHere && rawUrl) {
      return { kind: "photo", src: resolveAvatarAssetUrl(rawUrl), initials, hasUploadedPhoto, hasCustomAvatar, privacyProtected: false };
    }
    if (customSrc) {
      return { kind: "custom", src: customSrc, initials, hasUploadedPhoto, hasCustomAvatar, privacyProtected: hideOnClass };
    }
    return { kind: "preset", src: presetFallbackSrc, initials, hasUploadedPhoto, hasCustomAvatar, privacyProtected: hideOnClass };
  }

  // 4. Student-level open choice ('student_choice' on class board, or 'home_mission' / 'profile')
  if (displayMode === "custom" && customSrc) {
    return { kind: "custom", src: customSrc, initials, hasUploadedPhoto, hasCustomAvatar, privacyProtected: hideOnClass };
  }
  if (displayMode === "preset") {
    return { kind: "preset", src: presetFallbackSrc, initials, hasUploadedPhoto, hasCustomAvatar, privacyProtected: hideOnClass };
  }
  if (displayMode === "photo") {
    if (photoAllowedHere && rawUrl) {
      return { kind: "photo", src: resolveAvatarAssetUrl(rawUrl), initials, hasUploadedPhoto, hasCustomAvatar, privacyProtected: false };
    }
    // Student chose photo, or hid photo on class board -> fall back to custom avatar first, else preset
    if (customSrc) {
      return { kind: "custom", src: customSrc, initials, hasUploadedPhoto, hasCustomAvatar, privacyProtected: hideOnClass };
    }
    return { kind: "preset", src: presetFallbackSrc, initials, hasUploadedPhoto, hasCustomAvatar, privacyProtected: hideOnClass };
  }

  // 5. 'auto' default:
  //    - If student built a custom avatar and hid their class photo on the class board -> custom avatar
  //    - If real uploaded photo is present & allowed -> uploaded photo
  //    - Else if custom avatar exists -> custom avatar
  //    - Else (students with NO uploads!) -> seeded preset character avatar!
  if (photoAllowedHere && rawUrl) {
    return { kind: "photo", src: resolveAvatarAssetUrl(rawUrl), initials, hasUploadedPhoto, hasCustomAvatar, privacyProtected: false };
  }
  if (customSrc) {
    return { kind: "custom", src: customSrc, initials, hasUploadedPhoto, hasCustomAvatar, privacyProtected: hideOnClass };
  }
  return {
    kind: "preset",
    src: presetFallbackSrc,
    initials,
    hasUploadedPhoto,
    hasCustomAvatar,
    privacyProtected: hideOnClass,
  };
}

/**
 * Strictly constructs the single-child player list for Home Missions (`plan.solo`).
 * Never includes any classmate: only the active child and their resolved face.
 */
export function buildHomeMissionPlayers(child: {
  studentId: string;
  name: string;
  uploadedOrDbAvatarUrl?: string | null;
  profile?: Partial<StudentGameProfile> | null;
}): [{ id: string; name: string; avatarUrl: string | null }] {
  const face = resolveStudentGameFace({
    id: child.studentId,
    name: child.name || "You",
    uploadedOrDbAvatarUrl: child.uploadedOrDbAvatarUrl,
    profile: child.profile,
    context: "home_mission",
  });
  return [
    {
      id: child.studentId,
      name: (child.name || "").trim() || "You",
      avatarUrl: face.src,
    },
  ];
}

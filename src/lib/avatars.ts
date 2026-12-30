import { getSupabaseStorageUrl } from "./supabaseUrl";

const PRESET_AVATAR_PATHS = [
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

// Resolved to hashed asset URLs by Vite in dev/production builds; safely falls back to
// the canonical path in Node esbuild SSR test harnesses that omit a `.png` loader.
const VITE_AVATAR_GLOB: Record<string, string> =
  typeof (import.meta as unknown as { glob?: unknown }).glob === "function"
    ? (import.meta as unknown as {
        glob: (p: string, o: { eager: true; import: "default" }) => Record<string, string>;
      }).glob("/src/assets/avatars/*.png", { eager: true, import: "default" })
    : {};

// Map database URLs to actual imported images
export const avatarMap: Record<string, string> = Object.fromEntries(
  PRESET_AVATAR_PATHS.map((p) => [p, VITE_AVATAR_GLOB[p] || p]),
);

// Array of all avatar images for random selection
const avatarArray: string[] = PRESET_AVATAR_PATHS.map((p) => avatarMap[p]);

export function getAvatarUrl(dbUrl: string | null | undefined): string {
  if (!dbUrl) return "";
  const trimmed = dbUrl.trim();
  if (!trimmed) return "";
  if (avatarMap[trimmed]) return avatarMap[trimmed];
  return getSupabaseStorageUrl(trimmed);
}

// Get a random avatar URL based on a seed (like student ID)
export function getRandomAvatarUrl(seed?: string): string {
  if (!seed) {
    return avatarArray[Math.floor(Math.random() * avatarArray.length)];
  }
  
  // Use seed to get consistent random avatar for same student
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) - hash) + seed.charCodeAt(i);
    hash = hash & hash;
  }
  
  const index = Math.abs(hash) % avatarArray.length;
  return avatarArray[index];
}

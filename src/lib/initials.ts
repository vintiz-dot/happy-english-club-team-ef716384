/**
 * Initials for an avatar's fallback. Pure (imports nothing), so presentational components such as the fx kit's
 * AvatarGroup can use it without pulling in the auth and data layer that `useIdentity` needs (30 Dec 2026: importing
 * it from the hook put the Supabase client into every bundle that touched `@/components/fx`).
 */

/**
 * A word of address that comes before a name and is not part of it: Vietnamese (Cô, Thầy, Chị, Bà, Ông, Bác, Chú,
 * Dì, Cậu, Mợ) and English titles. Compared without case or a full stop. "Anh" and "Em" are left out on purpose:
 * both are also common names ("Anh Phạm" written given name first), and a wrong guess would drop a real name.
 */
const TITLE_WORDS = new Set([
  "cô", "thầy", "thày", "chị", "bà", "ông", "bác", "chú", "dì", "cậu", "mợ",
  "mr", "mrs", "ms", "miss", "mx", "dr", "teacher",
]);

/**
 * Two letters for an avatar. C1 (R4-ADMIN-HOME minor): a bracketed note ("(admin)") and anything that is not a
 * letter are left out, and a leading word of address is skipped when a name follows it, so "Cô Nguyễn Thị Lan
 * (admin)" gives "NL" (it gave "C(") and every "Thầy ..." no longer starts with T. Vietnamese letters keep their
 * marks (NFC). Presentation only.
 */
export function initialsOf(name: string): string {
  const words = (name || "")
    .normalize("NFC")
    .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{M}]/gu, ""))
    .filter(Boolean);
  if (words.length > 1 && TITLE_WORDS.has(words[0].toLocaleLowerCase("vi"))) words.shift();
  if (words.length === 0) return "?";
  const firstLetter = (w: string) => Array.from(w)[0] ?? "";
  if (words.length === 1) return Array.from(words[0]).slice(0, 2).join("").toLocaleUpperCase("vi");
  return (firstLetter(words[0]) + firstLetter(words[words.length - 1])).toLocaleUpperCase("vi");
}

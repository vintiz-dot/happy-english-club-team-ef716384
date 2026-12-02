/**
 * A person's name with its title kept on the same line as the next word (C10 ADM, R13-ADMIN Minor P12): "Thầy Hoàng
 * Minh Tuấn" becomes "Thầy Hoàng Minh Tuấn", so a narrow table column wraps it "Thầy Hoàng / Minh Tuấn", never
 * with "Thầy" alone on a line. Only a leading title is joined (Thầy, Cô, Mr, Ms, Mrs, Miss, Mx, Dr, Teacher, Anh, Chị,
 * Ông, Bà, with or without a full stop); any other name is returned as it is. Presentation only: the name's text is not
 * changed, one space becomes a no-break space.
 *
 * Pure: imports nothing, so the suites load it with Node's type stripping (scripts/pgtest/schedule-grid-c10adm.test.mjs).
 */

const TITLES = new Set(["thầy", "cô", "mr", "mrs", "ms", "miss", "mx", "dr", "teacher", "anh", "chị", "ông", "bà"]);

/** True when `word` is a title that goes before a name ("Thầy", "Ms."). */
export function isPersonTitle(word: string): boolean {
  return TITLES.has(String(word).normalize("NFC").toLowerCase().replace(/\.$/, ""));
}

/** The name with a leading title joined to the next word by a no-break space; the name as it is otherwise. */
export function keepTitleWithName(name: string | null | undefined): string {
  const text = String(name ?? "");
  const m = /^(\s*)(\S+) +(?=\S)/u.exec(text);
  if (!m || !isPersonTitle(m[2])) return text;
  return `${m[1]}${m[2]} ${text.slice(m[0].length)}`;
}

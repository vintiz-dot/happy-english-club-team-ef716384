/** The longest text the paid language tools read. Far above what the app's screens send; a longer one is a mistake or a loop. */
export const WORD_CHARS = 64, SENTENCE_CHARS = 500, DICTATION_CHARS = 4000;

/** A 400 when one of these is not text or is too long, else null. Missing ones are the function's own question. */
export function textRefused(fields: Record<string, [value: unknown, max: number]>, headers: Record<string, string>): Response | null {
  for (const [name, [value, max]] of Object.entries(fields)) {
    if (value === undefined || value === null) continue;
    const error = typeof value !== "string" ? `${name} must be text` : value.trim().length > max ? `${name} is too long (at most ${max} characters)` : null;
    if (error) return new Response(JSON.stringify({ error }), { status: 400, headers: { ...headers, "Content-Type": "application/json" } });
  }
  return null;
}

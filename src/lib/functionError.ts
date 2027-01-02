// The sentence an edge function refused with, for the screen to read.
//
// supabase-js reports any non-2xx answer as "Edge Function returned a
// non-2xx status code" and keeps the function's own JSON body on
// `error.context` (the Response). That sentence is the whole point of the
// refusal, so it must reach the person. When a 429 answer carries a wait
// time without naming it in the sentence, plain wait words are made from it.

export function waitWordsForSeconds(seconds: number): string {
  const s = Math.max(1, Math.ceil(seconds));
  if (s < 60) {
    return s === 1
      ? "Too many requests right now. Please wait 1 second and try again."
      : `Too many requests right now. Please wait ${s} seconds and try again.`;
  }
  const m = Math.ceil(s / 60);
  return m === 1
    ? "Too many requests right now. Please wait 1 minute and try again."
    : `Too many requests right now. Please wait ${m} minutes and try again.`;
}

function positiveSeconds(raw: unknown): number | null {
  const n = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw.trim()) : NaN;
  return Number.isFinite(n) && n > 0 ? Math.max(1, Math.ceil(n)) : null;
}

export async function functionWaitSeconds(error: unknown, parsedBody?: unknown): Promise<number | null> {
  const context = (error as { context?: unknown } | null)?.context as
    | {
        status?: unknown;
        headers?: { get?: (name: string) => string | null };
        json?: () => Promise<unknown>;
        clone?: () => { json?: () => Promise<unknown> };
      }
    | undefined;
  if (!context || context.status !== 429) return null;
  let body = parsedBody;
  if (body === undefined) {
    try {
      const source = typeof context.clone === "function" ? context.clone() : context;
      body = await source.json?.();
    } catch {
      body = null;
    }
  }
  const fromBody = positiveSeconds((body as { retryAfter?: unknown } | null)?.retryAfter);
  if (fromBody !== null) return fromBody;
  const header = typeof context.headers?.get === "function" ? context.headers.get("Retry-After") : null;
  return positiveSeconds(header);
}

const NAMES_WAIT_DURATION = /\b\d+\s*(second|seconds|minute|minutes)\b/i;

export async function functionErrorMessage(error: unknown, fallback = "The request failed"): Promise<string> {
  const generic = (error as { message?: string } | null)?.message || fallback;
  const context = (error as { context?: unknown } | null)?.context as
    | {
        status?: unknown;
        headers?: { get?: (name: string) => string | null };
        json?: () => Promise<unknown>;
        clone?: () => { json?: () => Promise<unknown> };
      }
    | undefined;
  if (!context) return generic;
  let body: { error?: unknown; message?: unknown; retryAfter?: unknown } | undefined;
  try {
    const source = typeof context.clone === "function" ? context.clone() : context;
    body = (await source.json?.()) as { error?: unknown; message?: unknown; retryAfter?: unknown } | undefined;
  } catch {
    body = undefined;
  }
  const sentence =
    body && typeof body.error === "string" && body.error.trim()
      ? body.error
      : body && typeof body.message === "string" && body.message.trim()
        ? body.message
        : null;
  if (context.status === 429 && (!sentence || !NAMES_WAIT_DURATION.test(sentence))) {
    const wait = await functionWaitSeconds(error, body ?? null);
    if (wait !== null) return waitWordsForSeconds(wait);
  }
  if (sentence) return sentence;
  return generic;
}

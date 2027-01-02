/**
 * In-memory request counters for Edge Functions.
 * Tracks calls per signed-in person and per internet address, including
 * shared-address checks where valid codes do not spend the wrong-try count.
 */

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

interface SharedAddressTryEntry {
  wrongCount: number;
  resetAt: number;
  inFlight: number;
  waiters: Array<() => void>;
}

const userLimits = new Map<string, RateLimitEntry>();
const ipLimits = new Map<string, RateLimitEntry>();
const sharedAddressTries = new Map<string, SharedAddressTryEntry>();

const MAX_QUEUED_PER_ADDRESS = 60;

function cleanupExpiredEntries() {
  const now = Date.now();
  for (const [key, entry] of userLimits.entries()) {
    if (entry.resetAt <= now) userLimits.delete(key);
  }
  for (const [key, entry] of ipLimits.entries()) {
    if (entry.resetAt <= now) ipLimits.delete(key);
  }
  for (const [key, entry] of sharedAddressTries.entries()) {
    if (entry.inFlight === 0 && entry.waiters.length === 0 && entry.resetAt > 0 && entry.resetAt <= now) {
      sharedAddressTries.delete(key);
    }
  }
}

export function checkRateLimit(
  identifier: string,
  maxCalls: number,
  windowMs: number,
  type: 'user' | 'ip' = 'user'
): { limited: boolean; remaining: number; resetAt: number } {
  cleanupExpiredEntries();

  const store = type === 'user' ? userLimits : ipLimits;
  const now = Date.now();
  const key = `${type}:${identifier}`;

  let entry = store.get(key);

  if (!entry || entry.resetAt <= now) {
    entry = {
      count: 0,
      resetAt: now + windowMs,
    };
    store.set(key, entry);
  }

  entry.count++;

  const limited = entry.count > maxCalls;
  const remaining = Math.max(0, maxCalls - entry.count);

  return {
    limited,
    remaining,
    resetAt: entry.resetAt,
  };
}

/**
 * Shared address at school: checks whether an address has already reached
 * `maxWrong` wrong tries in `windowMs` before touching the database, and
 * serializes excess concurrent tries from the same address so right codes
 * pass freely while wrong codes stop at `maxWrong`.
 */
export async function beginSharedAddressTry(
  identifier: string,
  maxWrong: number,
  windowMs: number,
): Promise<{ blocked: boolean; resetAt: number; finish: (wasWrong: boolean) => void }> {
  cleanupExpiredEntries();

  let entry = sharedAddressTries.get(identifier);
  if (!entry) {
    entry = { wrongCount: 0, resetAt: 0, inFlight: 0, waiters: [] };
    sharedAddressTries.set(identifier, entry);
  }

  const refresh = (now: number) => {
    if (entry!.wrongCount > 0 && entry!.resetAt <= now) {
      entry!.wrongCount = 0;
      entry!.resetAt = 0;
    }
  };

  for (;;) {
    const now = Date.now();
    refresh(now);
    if (entry.wrongCount >= maxWrong) {
      return { blocked: true, resetAt: entry.resetAt, finish: () => {} };
    }
    if (entry.wrongCount + entry.inFlight < maxWrong) {
      entry.inFlight += 1;
      break;
    }
    if (entry.waiters.length >= MAX_QUEUED_PER_ADDRESS) {
      const waitUntil = entry.resetAt > now ? entry.resetAt : now + 60_000;
      return { blocked: true, resetAt: waitUntil, finish: () => {} };
    }
    await new Promise<void>((resolve) => entry!.waiters.push(resolve));
  }

  let settled = false;
  return {
    blocked: false,
    resetAt: 0,
    finish(wasWrong: boolean) {
      if (settled) return;
      settled = true;
      const now = Date.now();
      refresh(now);
      entry!.inFlight = Math.max(0, entry!.inFlight - 1);
      if (wasWrong) {
        if (entry!.wrongCount === 0 || entry!.resetAt <= now) {
          entry!.resetAt = now + windowMs;
        }
        entry!.wrongCount += 1;
      }
      if (entry!.wrongCount >= maxWrong) {
        const all = entry!.waiters.splice(0);
        for (const wake of all) wake();
      } else {
        const next = entry!.waiters.shift();
        if (next) next();
      }
    },
  };
}

export function getClientIP(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || req.headers.get('x-real-ip')
    || 'unknown';
}

function waitWords(seconds: number): string {
  const s = Math.max(1, Math.ceil(seconds));
  if (s < 60) {
    return s === 1
      ? 'Too many requests right now. Please wait 1 second and try again.'
      : `Too many requests right now. Please wait ${s} seconds and try again.`;
  }
  const m = Math.ceil(s / 60);
  return m === 1
    ? 'Too many requests right now. Please wait 1 minute and try again.'
    : `Too many requests right now. Please wait ${m} minutes and try again.`;
}

export function rateLimitResponse(resetAt: number, corsHeaders: Record<string, string>) {
  const retryAfter = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));
  return new Response(
    JSON.stringify({
      error: waitWords(retryAfter),
      retryAfter,
    }),
    {
      status: 429,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json',
        'Retry-After': retryAfter.toString(),
        'X-RateLimit-Reset': new Date(resetAt).toISOString(),
      },
    }
  );
}

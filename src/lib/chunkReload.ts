/**
 * A tab left open across a deploy (Cloudflare builds main) still asks for the
 * old lazy chunk files, which are gone: opening another page then fails with
 * "Failed to fetch dynamically imported module". Until 23 Nov 2026 the error
 * boundary answered that by sending the browser to /dashboard (a full page
 * load, landing on Schedule) - and a full page load ended a lesson being
 * recorded (Mars, 23 Nov 2026: stopped as crash_recovered at 19:56).
 *
 * Now: a chunk that fails to load reloads THE SAME URL once (the new build has
 * the page), unless a lesson is being recorded - then the page says so and the
 * teacher decides (a reload resumes the recording, but costs a few seconds).
 * Pure helpers, tested by scripts/pgtest/chunk-reload.test.mjs.
 */

/** The texts browsers use for a lazy chunk that could not be fetched (Chrome, Safari, Firefox, Vite). */
const CHUNK_ERROR = /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|ChunkLoadError|Loading chunk [\w-]+ failed|Loading CSS chunk/i;

export function isChunkLoadError(e: unknown): boolean {
  if (!e) return false;
  const err = e as { name?: string; message?: string };
  return CHUNK_ERROR.test(`${err?.name ?? ""} ${err?.message ?? String(e)}`);
}

export const RELOAD_KEY = "hec-chunk-reload";
/** One automatic reload per URL in this window: a second failure soon after is shown, never looped. */
export const RELOAD_WINDOW_MS = 60_000;

type StoreLike = Pick<Storage, "getItem" | "setItem">;

/** Pure: may this URL be reloaded automatically now? */
export function mayReload(last: string | null, url: string, nowMs: number): boolean {
  if (!last) return true;
  try {
    const r = JSON.parse(last) as { url?: string; at?: number };
    return !(r.url === url && typeof r.at === "number" && nowMs - r.at < RELOAD_WINDOW_MS);
  } catch { return true; }
}

/** Is a lesson being recorded (or armed, or still saving) in this tab? Set by the recorder session. */
export function recorderBusy(): boolean {
  try { return !!(globalThis as { __hecRecorderBusy?: boolean }).__hecRecorderBusy; } catch { return false; }
}
export function setRecorderBusy(on: boolean) {
  try { (globalThis as { __hecRecorderBusy?: boolean }).__hecRecorderBusy = on; } catch { /* */ }
}

/**
 * Is a Lark mic import running in this tab? Set by the import queue (src/lib/larkImports, 2 Dec 2026: Jupiter's
 * import of 1 Dec stopped at 23:30 when the page reloaded 25 s after a deploy). A reload no longer loses it (the
 * queue picks it up again), but it costs the parts in flight and, where the browser cannot keep the files, asks
 * the teacher to choose them again: so an import counts here as a lesson being recorded does.
 */
export function larkImportBusy(): boolean {
  try { return !!(globalThis as { __hecLarkImportBusy?: boolean }).__hecLarkImportBusy; } catch { return false; }
}
export function setLarkImportBusy(on: boolean) {
  try { (globalThis as { __hecLarkImportBusy?: boolean }).__hecLarkImportBusy = on; } catch { /* */ }
}
/** Must the page not reload by itself now? A lesson being recorded, or a Lark import running. */
export function reloadBlocked(): boolean {
  return recorderBusy() || larkImportBusy();
}

/**
 * Reload the current URL once for a stale chunk. False when it must not
 * (already tried for this URL a moment ago, a lesson is being recorded, or a Lark import is running).
 */
export function reloadForNewVersion(
  store: StoreLike | null = safeSession(),
  nowMs = Date.now(),
  cause?: unknown,
): boolean {
  if (typeof window === "undefined" || reloadBlocked()) return false;
  const url = window.location.pathname + window.location.search + window.location.hash;
  if (!mayReload(store?.getItem(RELOAD_KEY) ?? null, url, nowMs)) return false;
  try { store?.setItem(RELOAD_KEY, JSON.stringify({ url, at: nowMs })); } catch { /* private window: reload anyway */ }
  // Mars, 9 Dec 2026: the service worker's cache held a web page under a script's address, so every reload got the
  // same bad copy and the page reloaded without end. Empty the app's own cache first (never the "hec-" feature
  // caches, such as the voice points model) and ask for the newest worker, then reload. At most 2 s.
  const done = () => window.location.reload();
  Promise.race([clearAppCaches(cause), new Promise((r) => setTimeout(r, 2000))]).then(done, done);
  return true;
}

/** Drop the service worker's app cache (not the "hec-" feature caches) and ask the browser for the newest worker. */
export async function clearAppCaches(cause?: unknown): Promise<void> {
  try {
    if (typeof caches !== "undefined") {
      const names = await caches.keys();
      await Promise.all(names.filter((n) => !n.startsWith("hec-")).map((n) => caches.delete(n)));
    }
  } catch { /* no cache access: reload anyway */ }
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    await reg?.update();
  } catch { /* no worker: nothing to update */ }
  try {
    if (typeof window !== "undefined" && typeof fetch === "function") {
      await fetch(window.location.href, { cache: "reload", credentials: "same-origin" });
      if (typeof document !== "undefined") {
        const urls = new Set<string>(
          Array.from(
            document.querySelectorAll<HTMLLinkElement | HTMLScriptElement>(
              'link[rel="modulepreload"][href], script[type="module"][src]',
            ),
          )
            .map((el) => ("href" in el ? el.href : el.src))
            .filter((u) => u && u.includes("/assets/")),
        );
        const msg = cause && typeof cause === "object" && "message" in cause ? String((cause as { message?: unknown }).message ?? "") : String(cause ?? "");
        for (const m of msg.matchAll(/https?:\/\/[^\s"'<>]+\/assets\/[\w.-]+\.(?:m?js|css)|\/assets\/[\w.-]+\.(?:m?js|css)/g)) {
          urls.add(m[0]);
        }
        await Promise.all(
          Array.from(urls).map((u) => fetch(u, { cache: "reload", mode: "cors", credentials: "same-origin" }).catch(() => {})),
        );
      }
    }
  } catch { /* offline: reload falls back cleanly */ }
}

function safeSession(): StoreLike | null {
  try { return typeof sessionStorage === "undefined" ? null : sessionStorage; } catch { return null; }
}

let hooked = false;
/** Vite's own signal for a preload (JS or CSS) that failed: reload once in place, as above. */
export function hookPreloadErrors() {
  if (hooked || typeof window === "undefined") return;
  hooked = true;
  window.addEventListener("vite:preloadError", (ev) => {
    if (reloadForNewVersion()) ev.preventDefault();
  });
}

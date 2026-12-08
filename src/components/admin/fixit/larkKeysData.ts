/** Admin > Fix it: the file service's answer to "can you get upload keys?" (/healthz?keys=1); null when unreachable. */
import type { KeysCheck } from "@/lib/ops/larkKeysCheck";

const WORKER = (import.meta.env.VITE_HEC_FILES_URL as string | undefined) ?? "https://hec-files.vintizfjes.workers.dev";

export async function readKeysCheck(base = WORKER): Promise<KeysCheck | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15_000);
  try {
    const r = await fetch(`${base}/healthz?keys=1`, { cache: "no-store", signal: ctl.signal });
    const j = (await r.json().catch(() => null)) as { keys?: { state?: unknown; reason?: unknown } } | null;
    const k = j?.keys;
    return k && typeof k.state === "string" ? { state: k.state as KeysCheck["state"], reason: typeof k.reason === "string" ? k.reason : undefined } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

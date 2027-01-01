// Main Edge Runtime router for self-hosted HEC Supabase stack on Oracle VM.
// Enforces verify_jwt per supabase/config.toml and dispatches to isolated user workers.

const JWT_SECRET = Deno.env.get("JWT_SECRET") ?? "";
const DISABLE_OUTBOUND = (Deno.env.get("HEC_DISABLE_OUTBOUND") ?? "1") !== "0";

// Outbound messaging / phone-alert / external notification functions blocked while staging:
const OUTBOUND_FUNCTIONS = new Set<string>([
  "zalo-bot",
  "zalo-reports",
  "parent-push",
]);

// Functions explicitly opted out of gateway JWT verification in supabase/config.toml:
const NO_JWT_FUNCTIONS = new Set<string>([
  "redeem-access-code",
  "parent-video-page",
  "reception-feed",
  "reception-music",
  "bank-inflow",
  "zalo-bot",
  "calendar-feed",
]);

const FN_NAME_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

let cachedCryptoKey: CryptoKey | null = null;
async function getVerifyKey(): Promise<CryptoKey> {
  if (cachedCryptoKey) return cachedCryptoKey;
  cachedCryptoKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(JWT_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  return cachedCryptoKey;
}

function b64UrlToBytes(s: string): Uint8Array {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const b64 = (s + pad).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function verifyJwt(authHeader: string | null): Promise<boolean> {
  if (!JWT_SECRET || !authHeader) return false;
  const m = /^Bearer\s+([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(authHeader.trim());
  if (!m) return false;
  const token = m[1];
  const [head, body, sig] = token.split(".");
  try {
    const key = await getVerifyKey();
    const ok = await crypto.subtle.verify(
      "HMAC",
      key,
      b64UrlToBytes(sig),
      new TextEncoder().encode(`${head}.${body}`),
    );
    if (!ok) return false;
    const payload = JSON.parse(new TextDecoder().decode(b64UrlToBytes(body)));
    if (typeof payload?.exp === "number" && payload.exp * 1000 <= Date.now()) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function extractFunctionName(pathname: string): string | null {
  const clean = pathname.replace(/^\/+/, "");
  const parts = clean.split("/");
  let candidate = parts[0] ?? "";
  if (parts[0] === "functions" && parts[1] === "v1") {
    candidate = parts[2] ?? "";
  }
  if (!candidate || candidate.startsWith("_") || !FN_NAME_RE.test(candidate)) {
    return null;
  }
  return candidate;
}

const jsonResp = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });

Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  if (url.pathname === "/_internal/health" || url.pathname === "/health") {
    return jsonResp({ ok: true, runtime: "hec-edge-runtime" }, 200);
  }

  const fnName = extractFunctionName(url.pathname);
  if (!fnName) {
    return jsonResp({ message: "Function not found" }, 404);
  }

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }

  if (DISABLE_OUTBOUND && OUTBOUND_FUNCTIONS.has(fnName)) {
    return jsonResp(
      { code: 503, message: `Outbound messaging function '${fnName}' is disabled while staging (HEC_DISABLE_OUTBOUND=1).` },
      503,
    );
  }

  if (!NO_JWT_FUNCTIONS.has(fnName)) {
    const valid = await verifyJwt(req.headers.get("Authorization"));
    if (!valid) {
      return jsonResp({ code: 401, message: "Invalid JWT" }, 401);
    }
  }

  const servicePath = `/home/deno/functions/${fnName}`;
  try {
    await Deno.stat(`${servicePath}/index.ts`);
  } catch {
    return jsonResp({ message: `Function ${fnName} not found` }, 404);
  }

  try {
    // @ts-ignore: EdgeRuntime global provided by supabase/edge-runtime
    const worker = await EdgeRuntime.userWorkers.create({
      servicePath,
      memoryLimitMb: 256,
      workerTimeoutMs: 5 * 60 * 1000,
      cpuTimeSoftLimitMs: 30_000,
      cpuTimeHardLimitMs: 60_000,
      noModuleCache: false,
      envVars: Object.entries(Deno.env.toObject()),
    });
    return await worker.fetch(req);
  } catch (e) {
    console.error(`[edge-main] ${fnName} error:`, e);
    return jsonResp({ message: "Function execution failed", detail: String((e as Error)?.message ?? e) }, 500);
  }
});

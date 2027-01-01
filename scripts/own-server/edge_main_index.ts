// Main Edge Runtime router for self-hosted HEC Supabase stack.
// - Enforces per-function verify_jwt from supabase/config.toml.
// - Strips JWT_SECRET and internal router settings from every worker.
// - Grants SUPABASE_DB_URL and each vendor/service key only to functions whose transitive code reads them.
// - Rewrites internal and retired-project Storage links in JSON answers to SUPABASE_PUBLIC_URL when configured.
// - Never returns raw error details to callers.

export const FN_NAME_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

// Generated from supabase/config.toml (verified in scripts/ownServerCallers.test.ts).
// Used only when config.toml is not mounted beside the functions folder at runtime.
export const CONFIG_TOML_NO_JWT_FUNCTIONS: readonly string[] = [
  "bank-inflow",
  "calendar-feed",
  "parent-video-page",
  "reception-feed",
  "reception-music",
  "redeem-access-code",
  "zalo-bot",
];

// Outbound messaging / phone-alert functions blocked while HEC_DISABLE_OUTBOUND != "0".
export const OUTBOUND_FUNCTIONS = new Set<string>([
  "zalo-bot",
  "zalo-reports",
  "parent-push",
]);

// Router-only and host-level secrets that must NEVER be handed to any user worker,
// even if a function's source text mentions their names.
export const NEVER_FORWARD_ENV = new Set<string>([
  "JWT_SECRET",
  "SUPABASE_JWT_SECRET",
  "HEC_DISABLE_OUTBOUND",
  "HEC_FUNCTIONS_CONFIG_TOML",
  "HEC_FUNCTIONS_DIR",
  "SUPABASE_INTERNAL_URL",
  "BWS_ACCESS_TOKEN",
]);

// Non-secret OS / Deno runtime variables safe to pass through when present in the container.
export const SAFE_RUNTIME_ENV = new Set<string>([
  "HOME",
  "PATH",
  "LANG",
  "LC_ALL",
  "TZ",
  "TMPDIR",
  "DENO_DIR",
  "NO_COLOR",
  "SSL_CERT_FILE",
  "DENO_CERT",
  "SB_REGION",
  "DENO_REGION",
]);

// Functions whose JSON responses carry Supabase Storage URLs (signed links, public media, or stored avatar/video links).
export const STORAGE_URL_RESPONSE_FUNCTIONS = new Set<string>([
  "cefr-defense",
  "game-tts",
  "lesson-report-file",
  "parent-video-page",
  "reception-drive-import",
  "reception-feed",
  "reception-music",
  "update-student-avatar",
]);

const LEGACY_STORAGE_ORIGINS = [
  "https://aswgmbefikhsnhogtryv.supabase.co",
  "https://yxdcngazogqmrffllbkl.supabase.co",
];

const LLM_ROUTER_ENV_NAMES = [
  "ANTHROPIC_API_KEY",
  "OPENAI_API_KEY",
  "GEMINI_API_KEY",
  "DEEPSEEK_API_KEY",
  "XAI_API_KEY",
  "OPENROUTER_API_KEY",
  "ANTHROPIC_API_BASE_URL",
  "OPENAI_API_BASE_URL",
  "GEMINI_API_BASE_URL",
  "DEEPSEEK_API_BASE_URL",
  "XAI_API_BASE_URL",
  "OPENROUTER_API_BASE_URL",
];

const STARS_SYNC_CORE_ENV_NAMES = ["STARPASSCODE", "starpasscode"];

const LLM_CONTROL_OVERRIDE_ENV_NAMES = [
  "CLAUDE_MODEL",
  "CLAUDE_CHEAP_MODEL",
  "CLAUDE_CHILD_MODEL",
  "CHAT_CLAUDE_MODEL",
  "ANALYSIS_CLAUDE_MODEL",
  "EXPLAIN_MODEL",
  "HIGHLIGHTS_MODEL",
  "GEMINI_MODEL",
  "VOICE_AWARD_MODEL",
  "CHILD_HIGHLIGHTS",
];

const AUDIT_EVAL_VENDOR_ENV_NAMES = ["azure_key", "OPENAI_API_KEY", "GEMINI_API_KEY"];

/**
 * Parses `supabase/config.toml` and returns the exact set of function names with `verify_jwt = false`.
 * Functions without an explicit `verify_jwt = false` line default to `verify_jwt = true` (closed).
 */
export function parseNoJwtFunctions(tomlText: string): Set<string> {
  const out = new Set<string>();
  let currentFn: string | null = null;
  for (const rawLine of String(tomlText ?? "").split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const header = /^\[([^\]]+)\]$/.exec(line);
    if (header) {
      const m = /^functions\.("?)([a-z0-9][a-z0-9-]{0,63})\1$/.exec(header[1].trim());
      currentFn = m ? m[2] : null;
      continue;
    }
    if (currentFn) {
      const kv = /^verify_jwt\s*=\s*(true|false)$/.exec(line);
      if (kv) {
        if (kv[1] === "false") out.add(currentFn);
        else out.delete(currentFn);
      }
    }
  }
  return out;
}

/** Asserts that `tomlText` yields the exact same `verify_jwt = false` set as `expected`. */
export function diffNoJwtFunctions(
  tomlText: string,
  expected: Iterable<string> = CONFIG_TOML_NO_JWT_FUNCTIONS,
): { onlyInToml: string[]; onlyInExpected: string[] } {
  const fromToml = parseNoJwtFunctions(tomlText);
  const expSet = new Set(expected);
  const onlyInToml = [...fromToml].filter((n) => !expSet.has(n)).sort();
  const onlyInExpected = [...expSet].filter((n) => !fromToml.has(n)).sort();
  return { onlyInToml, onlyInExpected };
}

export function extractFunctionName(pathname: string): string | null {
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

export function stripComments(source: string): string {
  // Preserve string literals while stripping // and /* */ comments so commented-out Deno.env.get calls never grant access.
  // The two halves of the string pattern must never match the same character: when they did, one file with a stray
  // quote kept this line busy for ever and froze every function on the server (1 Jan 2027).
  return source.replace(
    /(["'`])(?:\\[\s\S]|(?!\1)[^\\])*\1|\/\*[\s\S]*?\*\/|\/\/[^\r\n]*/g,
    (match, quote) => (quote ? match : " "),
  );
}

const RELATIVE_IMPORT_RE = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)["'](\.{1,2}\/[^"']+)["']/g;
const ENV_GET_RE = /(?:\bDeno\.env\.get|\benv\??\.get|\bgetEnv)\(\s*["'`]([A-Za-z_][A-Za-z0-9_]*)["'`]\s*\)/g;

function normalizePosixRel(relPath: string): string | null {
  const parts = relPath.replace(/\\/g, "/").split("/");
  const stack: string[] = [];
  for (const p of parts) {
    if (!p || p === ".") continue;
    if (p === "..") {
      if (stack.length === 0) return null; // escapes functionsRoot
      stack.pop();
    } else {
      stack.push(p);
    }
  }
  return stack.join("/");
}

function joinPosixRel(fromFileRel: string, spec: string): string | null {
  const slash = fromFileRel.lastIndexOf("/");
  const dir = slash >= 0 ? fromFileRel.slice(0, slash) : "";
  return normalizePosixRel(dir ? `${dir}/${spec}` : spec);
}

export interface FunctionsFs {
  readTextFile(relPath: string): Promise<string | null>;
  listDirFiles?(relDir: string): Promise<string[]>;
}

export interface FileScanSummary {
  imports: string[];
  envNames: string[];
}

/**
 * Walks a function's source files and every relative import (`./*`, `../_lib/*`) inside `functionsRoot`,
 * returning the exact set of environment variable names read by that function's code.
 * Pass `fileScanCache` to parse shared `_lib/*` modules only once across all functions.
 */
export async function collectFunctionReadEnvNames(
  fnName: string,
  fs: FunctionsFs,
  fileScanCache?: Map<string, FileScanSummary | null>,
): Promise<Set<string>> {
  if (!FN_NAME_RE.test(fnName)) return new Set();
  const seenFiles = new Set<string>();
  const queue: string[] = [];

  const enqueue = (rel: string | null) => {
    if (!rel || seenFiles.has(rel)) return;
    if (!/\.(?:m?[jt]sx?)$/.test(rel)) return;
    seenFiles.add(rel);
    queue.push(rel);
  };

  if (fs.listDirFiles) {
    for (const f of await fs.listDirFiles(fnName)) enqueue(normalizePosixRel(f));
  }
  enqueue(`${fnName}/index.ts`);

  const scanFile = async (rel: string): Promise<FileScanSummary | null> => {
    if (fileScanCache && fileScanCache.has(rel)) {
      return fileScanCache.get(rel) ?? null;
    }
    const raw = await fs.readTextFile(rel);
    if (raw === null) {
      fileScanCache?.set(rel, null);
      return null;
    }
    const uncommented = stripComments(raw);
    const imports: string[] = [];
    for (const m of uncommented.matchAll(RELATIVE_IMPORT_RE)) {
      const target = joinPosixRel(rel, m[1]);
      if (target) imports.push(target);
    }
    const envSet = new Set<string>();
    for (const m of uncommented.matchAll(ENV_GET_RE)) {
      const name = m[1];
      if (!NEVER_FORWARD_ENV.has(name)) envSet.add(name);
    }
    if (rel === "_lib/llm-router.ts") {
      for (const n of LLM_ROUTER_ENV_NAMES) envSet.add(n);
    } else if (rel === "_lib/stars-sync-core.ts") {
      for (const n of STARS_SYNC_CORE_ENV_NAMES) envSet.add(n);
    } else if (rel === "llm-control/index.ts") {
      for (const n of LLM_CONTROL_OVERRIDE_ENV_NAMES) envSet.add(n);
    } else if (rel === "audit-eval-proxy/vendors.ts") {
      for (const n of AUDIT_EVAL_VENDOR_ENV_NAMES) envSet.add(n);
    }
    const summary: FileScanSummary = { imports, envNames: [...envSet] };
    fileScanCache?.set(rel, summary);
    return summary;
  };

  const envNames = new Set<string>();

  while (queue.length > 0) {
    const rel = queue.shift()!;
    const summary = await scanFile(rel);
    if (!summary) continue;
    for (const imp of summary.imports) enqueue(imp);
    for (const name of summary.envNames) envNames.add(name);
  }

  for (const blocked of NEVER_FORWARD_ENV) envNames.delete(blocked);
  return envNames;
}

/**
 * Builds the `[key, value][]` list passed to `EdgeRuntime.userWorkers.create` for `fnName`.
 * - Never includes `JWT_SECRET` or any name in `NEVER_FORWARD_ENV`.
 * - Includes `SUPABASE_DB_URL` and each vendor key ONLY if `readEnvNames` contains it.
 */
export function filterWorkerEnvVars(
  hostEnv: Record<string, string | undefined>,
  readEnvNames: ReadonlySet<string>,
): [string, string][] {
  const out: [string, string][] = [];
  for (const [key, val] of Object.entries(hostEnv)) {
    if (typeof val !== "string") continue;
    if (NEVER_FORWARD_ENV.has(key)) continue;
    if (SAFE_RUNTIME_ENV.has(key) || readEnvNames.has(key)) {
      out.push([key, val]);
    }
  }
  return out;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Rewrites internal (`http://hec-supa-gateway:8000/storage/v1/...`) and retired-project
 * (`https://aswgmbefikhsnhogtryv.supabase.co/storage/v1/...`, `https://yxdcngazogqmrffllbkl.supabase.co/storage/v1/...`)
 * Storage URLs inside JSON text to `${publicSupabaseUrl}/storage/v1/...`.
 */
export function rewritePublicStorageUrls(
  jsonText: string,
  internalSupabaseUrl: string,
  publicSupabaseUrl: string,
): string {
  const pub = String(publicSupabaseUrl || "").trim().replace(/\/+$/, "");
  if (!pub) return jsonText;
  const intBase = String(internalSupabaseUrl || "").trim().replace(/\/+$/, "");
  const origins = new Set<string>(LEGACY_STORAGE_ORIGINS);
  if (intBase && intBase !== pub) origins.add(intBase);
  let out = jsonText;
  for (const origin of origins) {
    if (!origin || origin === pub) continue;
    const prefix = `${origin}/storage/v1/`;
    if (out.includes(prefix)) {
      out = out.replace(new RegExp(escapeRegExp(prefix), "g"), `${pub}/storage/v1/`);
    }
  }
  return out;
}

function b64UrlToBytes(s: string): Uint8Array {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const b64 = (s + pad).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function verifyHs256Jwt(
  authHeader: string | null,
  jwtSecret: string,
  nowMs = Date.now(),
): Promise<boolean> {
  if (!jwtSecret || !authHeader) return false;
  const m = /^Bearer\s+([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(authHeader.trim());
  if (!m) return false;
  const [headB64, bodyB64, sigB64] = m[1].split(".");
  try {
    const header = JSON.parse(new TextDecoder().decode(b64UrlToBytes(headB64)));
    if (header?.alg !== "HS256") return false;
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(jwtSecret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const ok = await crypto.subtle.verify(
      "HMAC",
      key,
      b64UrlToBytes(sigB64),
      new TextEncoder().encode(`${headB64}.${bodyB64}`),
    );
    if (!ok) return false;
    const payload = JSON.parse(new TextDecoder().decode(b64UrlToBytes(bodyB64)));
    if (typeof payload?.exp === "number" && payload.exp * 1000 <= nowMs) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

const jsonResp = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

const preflightResp = () =>
  new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
      "Access-Control-Allow-Headers":
        "authorization, x-client-info, apikey, content-type, x-region, x-schedule-runner-secret, x-calendar-token, x-bot-api-secret-token",
    },
  });

export interface UserWorker {
  fetch(req: Request): Promise<Response>;
}

export interface CreateWorkerOptions {
  servicePath: string;
  memoryLimitMb: number;
  workerTimeoutMs: number;
  cpuTimeSoftLimitMs: number;
  cpuTimeHardLimitMs: number;
  noModuleCache: boolean;
  envVars: [string, string][];
}

export interface EdgeRouterDeps {
  getEnvObj(): Record<string, string | undefined>;
  statEntry(fnName: string): Promise<boolean>;
  fs: FunctionsFs;
  readConfigToml?(): Promise<string | null>;
  createWorker(opts: CreateWorkerOptions): Promise<UserWorker>;
  now?(): number;
  logError?(msg: string): void;
}

/** Creates a testable request handler for the self-hosted Edge Runtime `_main` service. */
export function createEdgeRouter(deps: EdgeRouterDeps): (req: Request) => Promise<Response> {
  const envCache = new Map<string, Set<string>>();
  const fileScanCache = new Map<string, FileScanSummary | null>();
  let noJwtPromise: Promise<Set<string>> | null = null;

  const getNoJwtSet = (): Promise<Set<string>> => {
    if (!noJwtPromise) {
      noJwtPromise = (async () => {
        if (deps.readConfigToml) {
          const toml = await deps.readConfigToml();
          if (toml !== null) return parseNoJwtFunctions(toml);
        }
        return new Set(CONFIG_TOML_NO_JWT_FUNCTIONS);
      })();
    }
    return noJwtPromise;
  };

  const getAllowedEnvFor = async (fnName: string): Promise<Set<string>> => {
    const cached = envCache.get(fnName);
    if (cached) return cached;
    const computed = await collectFunctionReadEnvNames(fnName, deps.fs, fileScanCache);
    envCache.set(fnName, computed);
    return computed;
  };

  return async (req: Request): Promise<Response> => {
    const url = new URL(req.url);
    if (url.pathname === "/_internal/health" || url.pathname === "/health") {
      return jsonResp({ ok: true, runtime: "hec-edge-runtime" }, 200);
    }

    const fnName = extractFunctionName(url.pathname);
    if (!fnName) {
      return jsonResp({ message: "Function not found" }, 404);
    }

    const hostEnv = deps.getEnvObj();
    const disableOutbound = (hostEnv.HEC_DISABLE_OUTBOUND ?? "1") !== "0";
    const outboundBlocked = disableOutbound && OUTBOUND_FUNCTIONS.has(fnName);

    if (outboundBlocked && req.method !== "OPTIONS") {
      return jsonResp({ code: 503, message: "Outbound messaging is currently disabled" }, 503);
    }

    const noJwtSet = await getNoJwtSet();
    if (req.method !== "OPTIONS" && !noJwtSet.has(fnName)) {
      const jwtSecret = hostEnv.JWT_SECRET ?? "";
      const valid = await verifyHs256Jwt(req.headers.get("Authorization"), jwtSecret, deps.now ? deps.now() : Date.now());
      if (!valid) {
        return jsonResp({ code: 401, message: "Invalid JWT" }, 401);
      }
    }

    if (!(await deps.statEntry(fnName))) {
      return jsonResp({ message: "Function not found" }, 404);
    }

    const functionsDir = (hostEnv.HEC_FUNCTIONS_DIR || "/home/deno/functions").replace(/\/+$/, "");
    const servicePath = `${functionsDir}/${fnName}`;

    try {
      const readNames = await getAllowedEnvFor(fnName);
      const envVars = filterWorkerEnvVars(hostEnv, readNames);
      const worker = await deps.createWorker({
        servicePath,
        memoryLimitMb: 256,
        workerTimeoutMs: 5 * 60 * 1000,
        cpuTimeSoftLimitMs: 30_000,
        cpuTimeHardLimitMs: 60_000,
        noModuleCache: false,
        envVars,
      });
      if (outboundBlocked) {
        // Worker compiled and booted cleanly for deploy checks; never run handler code while outbound is disabled.
        return preflightResp();
      }
      // These answers are read and changed below, so the worker must not pack them (gzip, br).
      const reads = STORAGE_URL_RESPONSE_FUNCTIONS.has(fnName);
      if (reads && req.headers.has("accept-encoding")) {
        const plain = new Headers(req.headers);
        plain.delete("accept-encoding");
        const init: RequestInit & { duplex?: "half" } = { method: req.method, headers: plain, body: req.body, signal: req.signal };
        if (req.body) init.duplex = "half";
        const copy = new Request(req.url, init);
        // The runtime hands a worker only a request that carries its own mark.
        (globalThis as { EdgeRuntime?: { applySupabaseTag?: (from: Request, to: Request) => void } }).EdgeRuntime?.applySupabaseTag?.(req, copy);
        req = copy;
      }
      const resp = await worker.fetch(req);

      const publicUrl = (hostEnv.SUPABASE_PUBLIC_URL ?? "").trim();
      const internalUrl = (hostEnv.SUPABASE_URL ?? "").trim();
      if (
        publicUrl &&
        reads &&
        !resp.headers.get("content-encoding") &&
        (resp.headers.get("content-type") ?? "").toLowerCase().includes("application/json")
      ) {
        const text = await resp.text();
        const rewritten = rewritePublicStorageUrls(text, internalUrl, publicUrl);
        if (rewritten !== text) {
          const headers = new Headers(resp.headers);
          headers.delete("content-length");
          return new Response(rewritten, {
            status: resp.status,
            statusText: resp.statusText,
            headers,
          });
        }
        return new Response(text, {
          status: resp.status,
          statusText: resp.statusText,
          headers: resp.headers,
        });
      }

      return resp;
    } catch (e) {
      const errName = e instanceof Error ? e.name : "Error";
      (deps.logError ?? console.error)(`[edge-main] ${fnName} failed (${errName})`);
      return jsonResp({ message: "Function execution failed" }, 500);
    }
  };
}

// ---------------------------------------------------------------------------
// Production Deno entrypoint (skipped when imported by Node / Bun test suites)
// deno-lint-ignore no-explicit-any
const denoGlobal = (globalThis as any).Deno;
// deno-lint-ignore no-explicit-any
const edgeRuntimeGlobal = (globalThis as any).EdgeRuntime;

if (denoGlobal && typeof denoGlobal.serve === "function" && edgeRuntimeGlobal?.userWorkers) {
  const functionsRoot = (denoGlobal.env.get("HEC_FUNCTIONS_DIR") || "/home/deno/functions").replace(/\/+$/, "");
  const configTomlPath = denoGlobal.env.get("HEC_FUNCTIONS_CONFIG_TOML") || `${functionsRoot}/config.toml`;

  const fs: FunctionsFs = {
    async readTextFile(relPath: string): Promise<string | null> {
      try {
        return await denoGlobal.readTextFile(`${functionsRoot}/${relPath}`);
      } catch {
        return null;
      }
    },
    async listDirFiles(relDir: string): Promise<string[]> {
      const out: string[] = [];
      const walk = async (dirRel: string) => {
        try {
          for await (const entry of denoGlobal.readDir(`${functionsRoot}/${dirRel}`)) {
            const childRel = `${dirRel}/${entry.name}`;
            if (entry.isDirectory) await walk(childRel);
            else if (entry.isFile) out.push(childRel);
          }
        } catch {
          // ignore unreadable directories
        }
      };
      await walk(relDir);
      return out;
    },
  };

  const handler = createEdgeRouter({
    getEnvObj: () => denoGlobal.env.toObject(),
    async statEntry(fnName: string): Promise<boolean> {
      try {
        const st = await denoGlobal.stat(`${functionsRoot}/${fnName}/index.ts`);
        return Boolean(st?.isFile && st.size > 0);
      } catch {
        return false;
      }
    },
    fs,
    async readConfigToml(): Promise<string | null> {
      try {
        return await denoGlobal.readTextFile(configTomlPath);
      } catch (e) {
        if (e && (e as { name?: string }).name === "NotFound") return null;
        // Fail closed if config.toml exists on disk but could not be read.
        console.error("[edge-main] config.toml read error; failing closed to require JWT on all functions");
        return "";
      }
    },
    createWorker: (opts) => edgeRuntimeGlobal.userWorkers.create(opts),
  });

  denoGlobal.serve(handler);
}

/**
 * The pure parts of rebuild-kit (owner, 12 Dec 2026: "what does superbase let me store externally, what doesn't it
 * let me move from its records?").
 *
 * A database backup carries the tables, the accounts and the access rules. It does not carry what Supabase keeps
 * about the project outside the database: the sign-in settings and the wording of its emails, the NAMES of the saved
 * secret keys, the list of deployed functions, and which versions of its services run. Supabase lets all of that be
 * READ (its Management API), so the function rebuild-kit reads it once a night and keeps it in
 * public.ops_rebuild_kit, where the nightly backup picks it up.
 *
 * What it never keeps is a secret VALUE: Supabase does not give the saved keys back, and the few settings that are
 * themselves secrets (the email password, sign-in providers' secrets) are replaced here by "<set>", so the kit says
 * that one was set without saying what it is. docs/SECRET_KEYS.md lists where each value really lives.
 *
 * No Deno, no network: scripts/rebuildKit.test.ts runs these with bun.
 */

/** What a secret's value becomes: it was set, and that is all the kit says. */
export const SET = "<set>";

/** A setting whose name contains one of these holds a secret when it holds text. */
const SECRET_NAME = /secret|password|pass|key|token|private|credential|otp/i;
/** The email subjects and templates are wording, not secrets (two of their names contain "password"). */
const WORDING_NAME = /^mailer_(subjects|templates)_/i;
/**
 * Settings whose NAME matches SECRET_NAME but whose text is an ordinary setting. Exact names only, each read in
 * Supabase's reference for GET /v1/projects/{ref}/config/auth (12 Dec 2026):
 *   password_required_characters   which kinds of characters a password must have
 *   hook_custom_access_token_uri   where that hook lives (its secret is hook_custom_access_token_secrets)
 *   external_keycloak_url, external_keycloak_client_id   "keycloak" contains "key"
 * They are still refused by looksLikeSecret when their text looks like a key.
 */
export const SETTINGS_NOT_SECRETS: ReadonlySet<string> = new Set([
  "password_required_characters", "hook_custom_access_token_uri", "external_keycloak_url", "external_keycloak_client_id",
]);

/** Does a setting of this name hold a secret (when it holds text)? */
export function secretName(name: string): boolean {
  return SECRET_NAME.test(name) && !WORDING_NAME.test(name) && !SETTINGS_NOT_SECRETS.has(name.toLowerCase());
}

/**
 * The same settings with every secret value replaced by "<set>". Numbers, true/false and empty values stay as they
 * are, so the kit still shows what was never set (and that passwords need 8 characters). Works at any depth.
 */
export function redact(value: unknown, name = ""): unknown {
  const secret = name !== "" && secretName(name);
  if (Array.isArray(value)) return secret ? (value.length ? SET : value) : value.map((v) => redact(v));
  if (value && typeof value === "object") {
    if (secret) return Object.keys(value).length ? SET : value;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = redact(v, k);
    return out;
  }
  if (typeof value === "string") return secret && value !== "" ? SET : value;
  return value;
}

/** Text that is a key whatever the setting is called. The words name the kind; the value is never repeated. */
const RECOGNISED: [string, RegExp][] = [
  ["a sign-in token", /eyJ[A-Za-z0-9_-]{5,}\.eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}/],
  ["an API key (sk-)", /(^|[^A-Za-z0-9])sk-[A-Za-z0-9_-]{16,}/],
  ["a Supabase access token (sbp_)", /(^|[^A-Za-z0-9])sbp_[A-Za-z0-9]{16,}/],
  ["a Supabase secret key (sb_secret_)", /(^|[^A-Za-z0-9])sb_secret_[A-Za-z0-9_-]{8,}/],
  ["a webhook secret (whsec_)", /(^|[^A-Za-z0-9])whsec_[A-Za-z0-9+/=_-]{8,}/],
  ["a private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["a GitHub token", /(^|[^A-Za-z0-9])(ghp|gho|ghs|ghu|github_pat)_[A-Za-z0-9_]{16,}/],
  ["a Google API key", /(^|[^A-Za-z0-9])AIza[0-9A-Za-z_-]{30,}/],
  ["an AWS key", /(^|[^A-Z0-9])AKIA[0-9A-Z]{16}/],
];
/** 40 or more letters and digits in a row (hex, base64): what a key looks like. "/" is left out so an address is not one. */
const LONG_RUN = /[A-Za-z0-9+=_-]{40,}/;

/**
 * Belt and braces after redact(): the first text in the kit that still looks like a secret, as "where: what"
 * (names only, never the value), or null when nothing does. Two checks:
 *   - anywhere: a text with the shape of a known kind of key (a sign-in token "eyJ...", "sk-...", "sbp_...", ...);
 *   - under a name that says secret (SECRET_NAME, the email wording aside): any text other than "<set>" with 40 or
 *     more letters and digits in a row.
 * rebuild-kit stores nothing that night when this finds something.
 */
export function looksLikeSecret(value: unknown, path = "", name = ""): string | null {
  if (typeof value === "string") {
    if (value === SET || value === "") return null;
    for (const [what, re] of RECOGNISED) if (re.test(value)) return `${path || "the kit"}: looks like ${what}`;
    if (name !== "" && SECRET_NAME.test(name) && !WORDING_NAME.test(name) && LONG_RUN.test(value)) {
      return `${path || "the kit"}: looks like a key (a long run of letters and digits)`;
    }
    return null;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const hit = looksLikeSecret(value[i], `${path}[${i}]`, name);
      if (hit) return hit;
    }
    return null;
  }
  if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const hit = looksLikeSecret(v, path ? `${path}.${k}` : k, k);
      if (hit) return hit;
    }
  }
  return null;
}

// ------------------------------------------------------------------------------------------------- what is kept

/** The names of the saved secret keys, sorted. GET /v1/projects/{ref}/secrets answers [{name, value, updated_at}]:
 *  the value field (a fingerprint of the key) is never read. */
export function pickSecretNames(body: unknown): string[] | null {
  if (!Array.isArray(body)) return null;
  const names = new Set<string>();
  for (const s of body) {
    const n = (s as { name?: unknown } | null)?.name;
    if (typeof n === "string" && n.trim() !== "") names.add(n.trim().slice(0, 200));
  }
  return [...names].sort();
}

export interface KitFunction {
  slug: string;
  name: string | null;
  version: number | null;
  verify_jwt: boolean | null;
  status: string | null;
  updated_at: string | null;
}

const text = (v: unknown, max = 200): string | null => (typeof v === "string" && v !== "" ? v.slice(0, max) : null);

/** A time as Supabase gives it for a function (milliseconds since 1970) or as text, as ISO text; null otherwise. */
function when(v: unknown): string | null {
  if (typeof v === "number" && Number.isFinite(v) && v > 0) {
    const d = new Date(v < 1e11 ? v * 1000 : v);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  return text(v, 40);
}

/** The deployed functions, by slug. GET /v1/projects/{ref}/functions answers a list; only these six fields are kept. */
export function pickFunctions(body: unknown): KitFunction[] | null {
  if (!Array.isArray(body)) return null;
  const out: KitFunction[] = [];
  for (const f of body) {
    if (!f || typeof f !== "object") continue;
    const r = f as Record<string, unknown>;
    const slug = text(r.slug);
    if (!slug) continue;
    out.push({
      slug,
      name: text(r.name),
      version: typeof r.version === "number" && Number.isFinite(r.version) ? r.version : null,
      verify_jwt: typeof r.verify_jwt === "boolean" ? r.verify_jwt : null,
      status: text(r.status, 40),
      updated_at: when(r.updated_at),
    });
  }
  return out.sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
}

export interface KitProject {
  ref: string | null;
  name: string | null;
  region: string | null;
  created_at: string | null;
  database: { version: string | null; postgres_engine: string | null; release_channel: string | null };
}

/** GET /v1/projects/{ref}: where the project runs and which database build. Its state (running, restarting) is left
 *  out: it changes by the hour and the Control center shows it. */
export function pickProject(body: unknown): KitProject | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const r = body as Record<string, unknown>;
  const d = r.database && typeof r.database === "object" ? (r.database as Record<string, unknown>) : {};
  return {
    ref: text(r.ref, 40) ?? text(r.id, 40),
    name: text(r.name),
    region: text(r.region, 60),
    created_at: text(r.created_at, 40),
    database: { version: text(d.version, 40), postgres_engine: text(d.postgres_engine, 40), release_channel: text(d.release_channel, 40) },
  };
}

/** A version as a service reports it ("v2.199.0", "1.98.7", "14.1 (abc1234)"): short, with a digit; null otherwise. */
export function versionText(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t.length > 0 && t.length <= 40 && /\d/.test(t) && /^[\w .()+-]+$/.test(t) ? t : null;
}

/** The sign-in service's version from Supabase's GET /v1/projects/{ref}/health: the item named "auth", info.version. */
export function authVersionFromHealth(body: unknown): string | null {
  if (!Array.isArray(body)) return null;
  for (const s of body) {
    if ((s as { name?: unknown } | null)?.name !== "auth") continue;
    const info = (s as { info?: unknown }).info;
    return info && typeof info === "object" ? versionText((info as { version?: unknown }).version) : null;
  }
  return null;
}

/** The same from the project's own address, GET /auth/v1/health: {"version": "v2.199.0", "name": "GoTrue", ...}. */
export function authVersionFromService(body: unknown): string | null {
  return body && typeof body === "object" && !Array.isArray(body) ? versionText((body as { version?: unknown }).version) : null;
}

/**
 * The data service's (PostgREST's) version from the START of its own description, GET /rest/v1/:
 * {"swagger":"2.0","info":{"description":"...","title":"...","version":"14.1 (abc1234)"},"host":...
 * Only the first few thousand characters are read (the whole text lists every table), so this looks for "info" and
 * the "version" inside it. Null when it is not there: nothing depends on it, the data service keeps nothing in the
 * database and any current version serves the same tables.
 */
export function openApiVersion(prefix: string): string | null {
  const at = prefix.search(/"info"\s*:\s*\{/);
  if (at < 0) return null;
  const m = /"version"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(prefix.slice(at, at + 4000));
  return m ? versionText(m[1]) : null;
}

// ------------------------------------------------------------------------------------------------- putting it together

/** One read of Supabase: what it answered, or why there is nothing. A body is never kept for a failed read. */
export type Read = { ok: true; value: unknown } | { ok: false; status: number | null; why?: "no_key" | "no_answer" | "unreadable" };

export const PARTS = ["auth", "secrets", "functions", "health", "project", "postgrest", "storage"] as const;
export type Part = (typeof PARTS)[number];

/** Each part in the owner's words. */
export const PART_WORDS: Record<Part, string> = {
  auth: "sign-in settings",
  secrets: "names of the saved keys",
  functions: "list of server functions",
  health: "sign-in service version",
  project: "database version",
  postgrest: "data service settings",
  storage: "file service settings",
};

/** "sign-in settings: refused (403)": the part and the status code, never a key and never what Supabase wrote back. */
export function problemWords(part: Part, r: { status?: number | null; why?: string }): string {
  const what = PART_WORDS[part];
  if (r.why === "no_key") return `${what}: no Supabase key is set up`;
  if (r.why === "unreadable") return `${what}: the answer could not be read${r.status ? ` (${r.status})` : ""}`;
  if (r.status == null) return `${what}: no answer`;
  if (r.status === 401 || r.status === 403) return `${what}: refused (${r.status})`;
  if (r.status === 404) return `${what}: not found (404)`;
  if (r.status === 429) return `${what}: too many requests (429)`;
  if (r.status >= 500) return `${what}: Supabase had a problem (${r.status})`;
  return `${what}: not read (${r.status})`;
}

export interface KitInput {
  /** The seven reads of Supabase's Management API. */
  reads: Record<Part, Read>;
  /** From the project's own address, each null when it could not be read. */
  authHealth: unknown;
  restPrefix: string | null;
  storageVersion: string | null;
}

export interface Kit {
  v: 1;
  versions: { auth: string | null; rest: string | null; storage: string | null; postgres: string | null };
  project?: KitProject;
  auth?: Record<string, unknown>;
  secrets?: string[];
  functions?: KitFunction[];
  postgrest?: Record<string, unknown>;
  storage?: Record<string, unknown>;
}

const plainObject = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

/**
 * The kit from what was read. A part that could not be read is left out and named in problems; the others are kept
 * (a night with the sign-in settings refused still saves the function list). Nothing here changes from one night to
 * the next unless a setting, a key name, a function or a version did, so two nights can be compared.
 */
export function buildKit(input: KitInput): { kit: Kit; problems: string[] } {
  const problems: string[] = [];
  const got = <T>(part: Part, pick: (v: unknown) => T | null): T | undefined => {
    const r = input.reads[part];
    if (!r.ok) { problems.push(problemWords(part, "status" in r ? r : { status: null })); return undefined; }
    const v = pick(r.value);
    if (v == null) { problems.push(problemWords(part, { status: null, why: "unreadable" })); return undefined; }
    return v;
  };
  const auth = got("auth", (v) => { const o = plainObject(v); return o ? (redact(o) as Record<string, unknown>) : null; });
  const secrets = got("secrets", pickSecretNames);
  const functions = got("functions", pickFunctions);
  const project = got("project", pickProject);
  const postgrest = got("postgrest", (v) => { const o = plainObject(v); return o ? (redact(o) as Record<string, unknown>) : null; });
  const storage = got("storage", (v) => { const o = plainObject(v); return o ? (redact(o) as Record<string, unknown>) : null; });
  // The sign-in service's version: Supabase's health answer, else the service itself. Only a problem when neither says.
  const health = input.reads.health;
  const authVersion = (health.ok ? authVersionFromHealth(health.value) : null) ?? authVersionFromService(input.authHealth);
  if (!authVersion) problems.push(health.ok ? problemWords("health", { status: null, why: "unreadable" }) : problemWords("health", "status" in health ? health : { status: null }));
  const storageVersion = versionText(input.storageVersion);
  if (!storageVersion) problems.push("file service version: not read");
  const kit: Kit = {
    v: 1,
    versions: {
      auth: authVersion,
      rest: input.restPrefix ? openApiVersion(input.restPrefix) : null,
      storage: storageVersion,
      postgres: project?.database.version ?? null,
    },
  };
  if (project) kit.project = project;
  if (auth) kit.auth = auth;
  if (secrets) kit.secrets = secrets;
  if (functions) kit.functions = functions;
  if (postgrest) kit.postgrest = postgrest;
  if (storage) kit.storage = storage;
  return { kit, problems };
}

/** The database refuses a kit over this many bytes (ops_rebuild_kit_note, 400,000): stay well under it. */
export const KIT_MAX_BYTES = 350_000;
const LONG_TEXT = 20_000;

/**
 * A kit that fits. Only an email template with pictures pasted into it could make one too big; such a text (over
 * 20,000 characters) is then replaced by a note of its length, and said in problems. Null when it still does not fit.
 */
export function fitKit(kit: Kit, problems: string[], max = KIT_MAX_BYTES): { kit: Kit; problems: string[] } | null {
  const size = (k: Kit) => new TextEncoder().encode(JSON.stringify(k)).length;
  if (size(kit) <= max) return { kit, problems };
  let cut = 0;
  const trim = (v: unknown): unknown => {
    if (typeof v === "string" && v.length > LONG_TEXT) { cut++; return `<left out: ${v.length} characters>`; }
    if (Array.isArray(v)) return v.map(trim);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, trim(x)]));
    return v;
  };
  const smaller = trim(kit) as Kit;
  if (cut === 0 || size(smaller) > max) return null;
  return { kit: smaller, problems: [...problems, `${cut} long ${cut === 1 ? "text was" : "texts were"} left out to keep the copy small`] };
}

/** What the function answers and logs: counts and problems, never the kit itself. `kit` is null for a night that
 *  saved nothing. */
export function kitSummary(kit: Kit | null, problems: string[]) {
  return {
    auth_settings: kit?.auth ? Object.keys(kit.auth).length : 0,
    secrets: kit?.secrets?.length ?? 0,
    functions: kit?.functions?.length ?? 0,
    versions: kit?.versions ?? { auth: null, rest: null, storage: null, postgres: null },
    problems,
  };
}

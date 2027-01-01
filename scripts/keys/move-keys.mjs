// Copies the app's keys into Bitwarden Secrets Manager (owner, 1 Jan 2027: "move my keys there"). docs/KEY_VAULT.md
//
//   node scripts/keys/move-keys.mjs github   in Actions > move-keys: the repository's secrets, and the old Supabase
//                                            project's own keys (read with SUPABASE_ACCESS_TOKEN)
//   node scripts/keys/move-keys.mjs laptop   on Victor, started by move-keys.ps1: the keys kept in files there
//
// Only NAMES are printed, never a value: this repository and its Actions logs are public. Nothing is deleted at the
// old place, and a key already in Bitwarden with another value is left alone and reported.
// Needs BWS_ACCESS_TOKEN (machine account hec-mover) and the bws program (BWS_BIN, or bws on the PATH).
import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const REF = "aswgmbefikhsnhogtryv";
const SERVERS = ["https://vault.bitwarden.com", "https://vault.bitwarden.eu"];

/** The repository secrets, all of them for hec-deploy (what GitHub needs). */
export const GITHUB_KEYS = [
  "SUPABASE_ACCESS_TOKEN", "SUPABASE_DB_URL", "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_WORKERS_TOKEN", "GCP_SA_KEY",
  "BACKUP_AGE_KEY", "BACKUP_AGE_RECIPIENT", "GDRIVE_CLIENT_ID", "GDRIVE_CLIENT_SECRET", "GDRIVE_REFRESH_TOKEN",
  "GDRIVE_FOLDER_ID", "GDRIVE_SA_JSON", "GDRIVE_SHARED_DRIVE_ID",
];

/** Keys kept in files on the laptop, all for hec-app (what the app and the server need). */
export const LAPTOP_FILES = [
  { name: "HEC_FILES_SERVER_KEY", paths: [[".hec-files", "server-key.txt"]] },
  { name: "RECEPTION_TV_CONFIG", paths: [[".hec-reception", "config.json"]] },
  { name: "GOOGLE_CREDENTIALS", paths: [[".keys", "GOOGLE_CREDENTIALS.json"]] },
  { name: "CUSTOMIMAGE", paths: [[".keys", "customimage.json"]] },
];

/** A failure whose words are safe to print. */
export class SafeError extends Error {}

/** Runs bws. Its own error text can hold a command line, so a failure gives only what was being done. */
export function makeBws({ bin = process.env.BWS_BIN || "bws", server, run = execFile }) {
  return (doing, args) => new Promise((resolve, reject) => {
    run(bin, ["--server-url", server, "--color", "no", ...args],
      { maxBuffer: 32 * 1024 * 1024, windowsHide: true, timeout: 60_000 }, (err, stdout) => {
        if (err) return reject(new SafeError(`Bitwarden did not accept: ${doing}`));
        try { resolve(stdout.trim() ? JSON.parse(stdout) : null); }
        catch { reject(new SafeError(`Bitwarden's answer could not be read: ${doing}`)); }
      });
  });
}

/** The Bitwarden the account is on (US or EU) and its two projects. */
export async function connect({ bwsFor = (server) => makeBws({ server }) } = {}) {
  for (const server of SERVERS) {
    const bws = bwsFor(server);
    let projects;
    try { projects = await bws("the access token", ["project", "list"]); } catch { continue; }
    const id = {};
    for (const name of ["hec-app", "hec-deploy"]) {
      const found = (projects ?? []).filter((p) => p.name === name);
      if (found.length !== 1) throw new SafeError(`hec-mover can see ${found.length} projects called ${name}; it needs exactly 1. In Bitwarden, open Machine accounts > hec-mover > Projects.`);
      id[name] = found[0].id;
    }
    return { bws, id };
  }
  throw new SafeError("Bitwarden did not accept the access token. It may be cut off, expired or removed.");
}

/** Puts each {project, name, value} in Bitwarden, then reads everything back. Returns {name, project, state} only. */
export async function store({ bws, id }, keys, { note = "" } = {}) {
  const read = async () => {
    const out = new Map();
    for (const project of Object.keys(id)) {
      for (const s of (await bws(`reading ${project}`, ["secret", "list", id[project]])) ?? []) {
        const k = `${project}/${s.key}`;
        out.set(k, [...(out.get(k) ?? []), s.value]);
      }
    }
    return out;
  };
  const before = await read();
  const result = [];
  for (const { project, name, value } of keys) {
    const row = { project, name, state: "moved" };
    result.push(row);
    if (!value) { row.state = "not found"; continue; }
    const there = before.get(`${project}/${name}`);
    if (there) { row.state = there.every((v) => v === value) ? "already there" : "different value there, left alone"; continue; }
    try {
      // "--" so that a value starting with a dash is not read as an option
      await bws(`saving ${name}`, ["secret", "create", "--note", note, "--", name, value, id[project]]);
    } catch { row.state = "could not save"; }
  }
  const after = await read();
  for (const row of result) {
    if (row.state !== "moved") continue;
    const value = keys.find((k) => k.project === row.project && k.name === row.name).value;
    const there = after.get(`${row.project}/${row.name}`) ?? [];
    if (there.length !== 1 || there[0] !== value) row.state = "could not check";
  }
  return result;
}

/** The old Supabase project's own keys. Reads only. */
export async function supabaseKeys(token, { get = fetch, mask = () => {} } = {}) {
  const ask = async (path) => {
    try {
      const r = await get(`https://api.supabase.com/v1/projects/${REF}/${path}`, { headers: { Authorization: `Bearer ${token}` } });
      return r.ok ? await r.json() : null;
    } catch { return null; }
  };
  const [config, api] = token ? [await ask("postgrest"), await ask("api-keys?reveal=true")] : [null, null];
  const named = (n) => (Array.isArray(api) ? api : []).find((k) => k.name === n && k.api_key)?.api_key;
  const out = [
    { project: "hec-app", name: "SUPABASE_JWT_SECRET", value: config?.jwt_secret },
    { project: "hec-app", name: "SUPABASE_ANON_KEY", value: named("anon") },
    { project: "hec-app", name: "SUPABASE_SERVICE_ROLE_KEY", value: named("service_role") },
  ];
  for (const k of out) if (k.value) mask(k.value);
  return out;
}

export function laptopKeys({ home = homedir(), names = LAPTOP_FILES } = {}) {
  return names.map(({ name, paths }) => {
    const file = paths.map((p) => join(home, ...p)).find((p) => existsSync(p));
    let value;
    try { value = file && readFileSync(file, "utf8").replace(/^\uFEFF/, "").trim(); } catch { /* reported as not found */ }
    return { project: "hec-app", name, value };
  });
}

/** Actions hides a masked value in its log, line by line. */
function maskInActions(value) {
  for (const line of value.split(/\r?\n/)) if (line.trim().length > 3) console.log(`::add-mask::${line}`);
}

export const failed = (rows) => rows.filter((r) => /^(could not|different)/.test(r.state));

async function main() {
  const from = process.argv[2];
  if (from !== "github" && from !== "laptop") throw new SafeError("Say where the keys come from: github or laptop.");
  if (!process.env.BWS_ACCESS_TOKEN) throw new SafeError("BWS_ACCESS_TOKEN is missing.");
  const vault = await connect();
  const keys = from === "laptop" ? laptopKeys() : [
    ...GITHUB_KEYS.map((name) => ({ project: "hec-deploy", name, value: process.env[name] })),
    ...(await supabaseKeys(process.env.SUPABASE_ACCESS_TOKEN, { mask: maskInActions })),
  ];
  const rows = await store(vault, keys, { note: `Copied from ${from === "laptop" ? "the laptop" : "GitHub"}, ${new Date().toISOString().slice(0, 10)}` });
  for (const r of rows) console.log(`${r.name} (${r.project}): ${r.state}`);
  const bad = failed(rows);
  console.log(bad.length ? `\n${bad.length} need a look.` : "\nEvery key that was found is in Bitwarden.");
  if (bad.length) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e instanceof SafeError ? e.message : "Something went wrong. Nothing was deleted.");
    process.exitCode = 1;
  });
}

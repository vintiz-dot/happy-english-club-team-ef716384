// Client and bundle packer for /usr/local/sbin/hec-deploy-gate on the school's own server.
//
// - Never opens TCP port forwarding (-L); invokes only fixed hec-deploy-gate actions over pinned-host-key SSH
//   (or Cloudflare Access SSH tunnel when OWN_SERVER_CF_ACCESS_HOST is configured).
// - Fetches deploy credentials from Bitwarden Secrets Manager (bws v2.1.0, SHA-256 verified) when BWS_ACCESS_TOKEN
//   is present, with GitHub repository secret fallbacks, masking every secret line before use.
// - Packs changed edge functions (and their transitive _lib imports) or changed own-server infra files into a
//   deterministic POSIX USTAR .tar.gz archive in memory.
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, posix } from "node:path";
import { gzipSync } from "node:zlib";
import { filesOf, functionNames } from "./function-deploys.mjs";

const BWS_VERSION = "2.1.0";
const BWS_ZIP_NAME = `bws-x86_64-unknown-linux-gnu-${BWS_VERSION}.zip`;
const BWS_BASE_URL = `https://github.com/bitwarden/sdk-sm/releases/download/bws-v${BWS_VERSION}`;

export const INFRA_REPO_PATHS = {
  router: "scripts/own-server/edge_main_index.ts",
  nginx: "scripts/own-server/nginx.conf",
  setup: "scripts/own-server/setup_hec_supabase.py",
  configToml: "supabase/config.toml",
};

function writeOctal(buf, offset, length, value) {
  const oct = Math.max(0, Math.trunc(value)).toString(8).padStart(length - 1, "0");
  if (oct.length > length - 1) throw new Error(`TAR header numeric overflow (${value})`);
  buf.write(oct, offset, length - 1, "ascii");
  buf[offset + length - 1] = 0;
}

function splitTarPath(relPath) {
  const clean = relPath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!clean || clean.includes("..") || Buffer.byteLength(clean) > 255) {
    throw new Error(`Invalid archive path: ${relPath}`);
  }
  if (Buffer.byteLength(clean) <= 100) return { name: clean, prefix: "" };
  const idx = clean.lastIndexOf("/", 155);
  if (idx <= 0) throw new Error(`Archive path segment exceeds USTAR limit: ${clean}`);
  const prefix = clean.slice(0, idx);
  const name = clean.slice(idx + 1);
  if (Buffer.byteLength(prefix) > 155 || Buffer.byteLength(name) > 100) {
    throw new Error(`Archive path exceeds USTAR prefix/name limit: ${clean}`);
  }
  return { name, prefix };
}

/** Builds a deterministic POSIX USTAR .tar.gz Buffer from [{ path, data, mode? }]. */
export function buildTarGz(entries) {
  const chunks = [];
  const sorted = [...entries].sort((a, b) => a.path.localeCompare(b.path));
  for (const item of sorted) {
    const data = Buffer.isBuffer(item.data) ? item.data : Buffer.from(String(item.data), "utf8");
    const mode = item.mode ?? 0o644;
    const { name, prefix } = splitTarPath(item.path);
    const header = Buffer.alloc(512, 0);
    header.write(name, 0, Math.min(100, Buffer.byteLength(name)), "utf8");
    writeOctal(header, 100, 8, mode);
    writeOctal(header, 108, 8, 0);
    writeOctal(header, 116, 8, 0);
    writeOctal(header, 124, 12, data.length);
    writeOctal(header, 136, 12, 1735689600); // fixed mtime
    header.fill(0x20, 148, 156); // spaces while computing checksum
    header[156] = 0x30; // '0' regular file
    header.write("ustar\0", 257, 6, "ascii");
    header.write("00", 263, 2, "ascii");
    if (prefix) header.write(prefix, 345, Math.min(155, Buffer.byteLength(prefix)), "utf8");

    let sum = 0;
    for (let i = 0; i < 512; i++) sum += header[i];
    const chk = sum.toString(8).padStart(6, "0");
    header.write(chk, 148, 6, "ascii");
    header[154] = 0;
    header[155] = 0x20;

    chunks.push(header, data);
    const rem = data.length % 512;
    if (rem !== 0) chunks.push(Buffer.alloc(512 - rem, 0));
  }
  chunks.push(Buffer.alloc(1024, 0));
  return gzipSync(Buffer.concat(chunks), { level: 6 });
}

/** Detects which own-server infrastructure files changed between `base` and `target` commits. */
export function ownServerInfraChanges(repo, base, target) {
  if (!base || !target || /^0+$/.test(base)) {
    return { router: false, nginx: false, setup: false, configToml: false, deletedFunctions: [] };
  }
  const paths = Object.values(INFRA_REPO_PATHS);
  const out = execFileSync("git", ["diff", "--name-only", base, target, "--", ...paths, "supabase/functions"], {
    cwd: repo,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  })
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const changed = new Set(out);

  // Any function folder that had an index.ts at base and no longer exists in repo.
  let baseFnEntries = [];
  try {
    baseFnEntries = execFileSync("git", ["ls-tree", "-r", "--name-only", base, "--", "supabase/functions"], {
      cwd: repo,
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
    })
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
  } catch {
    baseFnEntries = [];
  }
  const currentSet = new Set(functionNames(repo));
  const deletedSet = new Set();
  for (const rel of baseFnEntries) {
    const m = /^supabase\/functions\/([a-z0-9][a-z0-9_-]{0,62})\/index\.ts$/.exec(rel);
    if (m && !currentSet.has(m[1]) && !existsSync(join(repo, "supabase", "functions", m[1]))) {
      deletedSet.add(m[1]);
    }
  }

  return {
    router: changed.has(INFRA_REPO_PATHS.router),
    nginx: changed.has(INFRA_REPO_PATHS.nginx),
    setup: changed.has(INFRA_REPO_PATHS.setup),
    configToml: changed.has(INFRA_REPO_PATHS.configToml),
    deletedFunctions: [...deletedSet].sort(),
  };
}

/** Packs ONLY the changed functions (and their relative _lib imports) + optional router/config.toml into one .tar.gz. */
export function packFunctionsArchive(
  repo,
  {
    functions = [],
    deletedFunctions = [],
    routerChanged = false,
    configChanged = false,
    commit = "",
    base = "",
  } = {},
) {
  const entries = [];
  const seenPaths = new Set();
  const addFile = (archiveRel, diskAbs, mode = 0o644) => {
    const norm = posix.normalize(archiveRel.replace(/\\/g, "/"));
    if (seenPaths.has(norm)) return;
    seenPaths.add(norm);
    entries.push({ path: norm, data: readFileSync(diskAbs), mode });
  };

  const validFns = [];
  for (const fn of functions) {
    if (!/^[a-z0-9][a-z0-9_-]{0,62}$/.test(fn)) {
      throw new Error(`Invalid edge function name: ${fn}`);
    }
    const entryAbs = join(repo, "supabase", "functions", fn, "index.ts");
    if (!existsSync(entryAbs) || readFileSync(entryAbs).length === 0) {
      throw new Error(`${fn} has no non-empty index.ts in supabase/functions`);
    }
    validFns.push(fn);
    for (const rel of filesOf(repo, fn)) {
      const sub = rel.replace(/^supabase\/functions\//, "");
      addFile(sub, join(repo, ...rel.split("/")));
    }
  }

  if (routerChanged) {
    addFile("_main/index.ts", join(repo, ...INFRA_REPO_PATHS.router.split("/")));
  }
  if (configChanged) {
    addFile("config.toml", join(repo, ...INFRA_REPO_PATHS.configToml.split("/")));
  }

  const manifest = {
    commit,
    base,
    functions: validFns,
    deleted_functions: deletedFunctions,
    router_changed: Boolean(routerChanged),
    config_changed: Boolean(configChanged),
  };
  entries.push({ path: "manifest.json", data: Buffer.from(JSON.stringify(manifest, null, 2) + "\n", "utf8"), mode: 0o644 });
  return buildTarGz(entries);
}

/** Packs ONLY the changed own-server infra files (setup_hec_supabase.py, nginx.conf, edge_main_index.ts) into one .tar.gz. */
export function packInfraArchive(repo, { setup = false, nginx = false, router = false, commit = "" } = {}) {
  const entries = [];
  if (setup) {
    entries.push({
      path: "setup_hec_supabase.py",
      data: readFileSync(join(repo, ...INFRA_REPO_PATHS.setup.split("/"))),
      mode: 0o755,
    });
  }
  if (nginx) {
    entries.push({
      path: "nginx.conf",
      data: readFileSync(join(repo, ...INFRA_REPO_PATHS.nginx.split("/"))),
      mode: 0o644,
    });
  }
  if (router) {
    entries.push({
      path: "edge_main_index.ts",
      data: readFileSync(join(repo, ...INFRA_REPO_PATHS.router.split("/"))),
      mode: 0o644,
    });
  }
  entries.push({
    path: "manifest.json",
    data: Buffer.from(JSON.stringify({ commit, setup, nginx, router }, null, 2) + "\n", "utf8"),
    mode: 0o644,
  });
  return buildTarGz(entries);
}

function maskValue(secretText) {
  if (!secretText || !process.env.GITHUB_ACTIONS) return;
  for (const line of String(secretText).split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed) console.log(`::add-mask::${trimmed}`);
  }
}

function fetchVaultSecrets(workDir, bwsToken) {
  if (!bwsToken) return new Map();
  const bwsDir = mkdtempSync(join(workDir, "bws-"));
  try {
    const zipPath = join(bwsDir, "bws.zip");
    const sumsPath = join(bwsDir, "sums.txt");
    execFileSync("curl", ["-fsSL", `${BWS_BASE_URL}/${BWS_ZIP_NAME}`, "-o", zipPath], { stdio: "pipe" });
    execFileSync("curl", ["-fsSL", `${BWS_BASE_URL}/bws-sha256-checksums-${BWS_VERSION}.txt`, "-o", sumsPath], { stdio: "pipe" });
    const sums = readFileSync(sumsPath, "utf8");
    const match = sums
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l.endsWith(BWS_ZIP_NAME));
    const expectedSha = match ? match.split(/\s+/)[0] : "";
    const actualSha = createHash("sha256").update(readFileSync(zipPath)).digest("hex");
    if (!expectedSha || expectedSha.toLowerCase() !== actualSha.toLowerCase()) {
      throw new Error("Bitwarden CLI download failed SHA-256 verification");
    }
    execFileSync("unzip", ["-q", zipPath, "-d", bwsDir], { stdio: "pipe" });
    const bwsBin = join(bwsDir, "bws");
    chmodSync(bwsBin, 0o700);
    const r = spawnSync(bwsBin, ["secret", "list", "--output", "json"], {
      encoding: "utf8",
      env: { ...process.env, BWS_ACCESS_TOKEN: bwsToken },
      maxBuffer: 8 * 1024 * 1024,
    });
    if (r.status !== 0) {
      throw new Error("Bitwarden project hec-deploy could not be read");
    }
    const parsed = JSON.parse(r.stdout || "[]");
    const out = new Map();
    for (const item of parsed) {
      if (item && typeof item.key === "string" && typeof item.value === "string" && item.value) {
        out.set(item.key, item.value);
      }
    }
    return out;
  } finally {
    rmSync(bwsDir, { recursive: true, force: true });
  }
}

function splitCommandLine(cmdLine) {
  const out = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  for (const m of String(cmdLine).matchAll(re)) {
    out.push(m[1] ?? m[2] ?? m[3]);
  }
  return out;
}

/**
 * Opens a deploy-gate client (`call(args, stdinBuffer)` and `close()`).
 * Uses `HEC_GATE_LOCAL_CMD` when set in tests (exercising `SSH_ORIGINAL_COMMAND` parsing in `hec-deploy-gate`),
 * otherwise connects over SSH with StrictHostKeyChecking=yes and no port forwarding.
 */
export function openGateClient(env = process.env) {
  const localCmd = String(env.HEC_GATE_LOCAL_CMD ?? "").trim();
  if (localCmd) {
    const parts = splitCommandLine(localCmd);
    if (!parts.length) throw new Error("HEC_GATE_LOCAL_CMD is empty");
    return {
      call(gateArgs, stdinBuf = null) {
        const sshOriginal = gateArgs.join(" ");
        const r = spawnSync(parts[0], parts.slice(1), {
          input: stdinBuf ?? "",
          encoding: "utf8",
          maxBuffer: 16 * 1024 * 1024,
          env: {
            ...env,
            HEC_GATE_TEST_MODE: "1",
            SSH_ORIGINAL_COMMAND: sshOriginal,
          },
        });
        return {
          status: r.status ?? 1,
          stdout: r.stdout ?? "",
          stderr: r.stderr || (r.error ? r.error.message : ""),
        };
      },
      close() {},
    };
  }

  const baseTmp = env.RUNNER_TEMP || tmpdir();
  const sshDir = mkdtempSync(join(baseTmp, "hec-gate-ssh-"));
  chmodSync(sshDir, 0o700);

  try {
    const vault = fetchVaultSecrets(sshDir, env.BWS_ACCESS_TOKEN || "");
    const pick = (key, fallback = "") => vault.get(key) || String(fallback || "");

    const sshHost = pick("OWN_SERVER_SSH_HOST", env.OWN_SERVER_SSH_HOST);
    const sshUser = pick("OWN_SERVER_SSH_USER", env.OWN_SERVER_SSH_USER || "hec-deploy");
    const sshKey = pick("OWN_SERVER_SSH_KEY", env.OWN_SERVER_SSH_KEY);
    const knownHosts = pick("OWN_SERVER_SSH_KNOWN_HOSTS", env.OWN_SERVER_SSH_KNOWN_HOSTS);
    const cfHost = pick("OWN_SERVER_CF_ACCESS_HOST", env.OWN_SERVER_CF_ACCESS_HOST);
    const cfId = pick("CF_ACCESS_CLIENT_ID", env.CF_ACCESS_CLIENT_ID);
    const cfSecret = pick("CF_ACCESS_CLIENT_SECRET", env.CF_ACCESS_CLIENT_SECRET);

    for (const s of [sshHost, sshKey, cfHost, cfId, cfSecret]) maskValue(s);

    if (!sshHost || !sshKey || !knownHosts) {
      throw new Error(
        "Missing own-server deploy credentials: add OWN_SERVER_SSH_HOST, OWN_SERVER_SSH_KEY and OWN_SERVER_SSH_KNOWN_HOSTS to Bitwarden project hec-deploy (or GitHub secrets).",
      );
    }

    const keyPath = join(sshDir, "id_deploy");
    const knownPath = join(sshDir, "known_hosts");
    writeFileSync(keyPath, sshKey.endsWith("\n") ? sshKey : `${sshKey}\n`, { mode: 0o600 });
    chmodSync(keyPath, 0o600);
    writeFileSync(knownPath, knownHosts.endsWith("\n") ? knownHosts : `${knownHosts}\n`, { mode: 0o600 });
    chmodSync(knownPath, 0o600);

    const sshBaseArgs = [
      "-o",
      "BatchMode=yes",
      "-o",
      "StrictHostKeyChecking=yes",
      "-o",
      "IdentitiesOnly=yes",
      "-o",
      `UserKnownHostsFile=${knownPath}`,
      "-o",
      "ConnectTimeout=20",
      "-o",
      "ServerAliveInterval=15",
      "-o",
      "ClearAllForwardings=yes",
      "-i",
      keyPath,
    ];

    let pathEnv = env.PATH || "";
    if (cfHost) {
      let cfBin = "cloudflared";
      if (spawnSync("cloudflared", ["--version"], { stdio: "ignore" }).status !== 0) {
        cfBin = join(sshDir, "cloudflared");
        execFileSync(
          "curl",
          ["-fsSL", "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64", "-o", cfBin],
          { stdio: "pipe" },
        );
        chmodSync(cfBin, 0o700);
        pathEnv = `${sshDir}:${pathEnv}`;
      }
      if (!/^[A-Za-z0-9.-]+$/.test(cfHost)) {
        throw new Error("Invalid OWN_SERVER_CF_ACCESS_HOST");
      }
      const cfPrefix = cfBin === "cloudflared" ? "cloudflared access ssh" : `${cfBin} access ssh`;
      let proxyCmd = `${cfPrefix} --hostname ${cfHost}`;
      if (cfId && cfSecret) {
        proxyCmd += ` --id ${cfId} --secret ${cfSecret}`;
      }
      sshBaseArgs.push("-o", `ProxyCommand=${proxyCmd}`);
    }

    const target = `${sshUser}@${sshHost}`;
    return {
      call(gateArgs, stdinBuf = null) {
        const remoteCmd = gateArgs.join(" ");
        const r = spawnSync("ssh", [...sshBaseArgs, target, remoteCmd], {
          input: stdinBuf ?? "",
          encoding: "utf8",
          maxBuffer: 16 * 1024 * 1024,
          env: { ...env, PATH: pathEnv },
        });
        return {
          status: r.status ?? 1,
          stdout: r.stdout ?? "",
          stderr: r.stderr || (r.error ? r.error.message : ""),
        };
      },
      close() {
        rmSync(sshDir, { recursive: true, force: true });
      },
    };
  } catch (e) {
    rmSync(sshDir, { recursive: true, force: true });
    throw e;
  }
}

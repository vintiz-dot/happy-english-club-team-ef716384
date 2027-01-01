// SSH client for /usr/local/sbin/hec-deploy-gate on the school's own server.
//
// - Never opens TCP port forwarding (-L) and never sends data on stdin (ssh -n).
// - Invokes only the fixed commit-based actions: ping, status, deploy <40-hex>, record-migration <file>.
// - Fetches deploy credentials from Bitwarden Secrets Manager when BWS_ACCESS_TOKEN is present,
//   verifying both bws and cloudflared against SHA-256 digests pinned in this file before execution.
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const BWS_VERSION = "2.1.0";
export const BWS_ZIP_NAME = `bws-x86_64-unknown-linux-gnu-${BWS_VERSION}.zip`;
export const BWS_DOWNLOAD_URL = `https://github.com/bitwarden/sdk-sm/releases/download/bws-v${BWS_VERSION}/${BWS_ZIP_NAME}`;
export const BWS_SHA256 = "ba8233c3a4aee5d43e3c73bbd04d99e9bc5aba13bbbfd06d89b073abe732b860";

export const CLOUDFLARED_VERSION = "2026.12.2";
export const CLOUDFLARED_DOWNLOAD_URL = `https://github.com/cloudflare/cloudflared/releases/download/${CLOUDFLARED_VERSION}/cloudflared-linux-amd64`;
export const CLOUDFLARED_SHA256 = "758796d8fdea3c095a6899865e50a7a80b99d12d63a6e0e881ac14dcb1da51c2";

const COMMIT_SHA_RE = /^[0-9a-f]{40}$/;
const MIGRATION_FILE_RE = /^[0-9]{14}_[A-Za-z0-9_.-]+\.sql$/;

export class GateNotConfiguredError extends Error {
  constructor(message) {
    super(message);
    this.name = "GateNotConfiguredError";
    this.code = "GATE_NOT_CONFIGURED";
  }
}

/** Verifies a downloaded file's SHA-256 against a hardcoded repository digest before extracting or chmod-ing it. */
export function verifyFileSha256(filePath, expectedSha256, label) {
  if (!/^[0-9a-f]{64}$/i.test(String(expectedSha256 || ""))) {
    throw new Error(`Invalid pinned SHA-256 digest for ${label}`);
  }
  const actualSha = createHash("sha256").update(readFileSync(filePath)).digest("hex");
  if (actualSha.toLowerCase() !== expectedSha256.toLowerCase()) {
    throw new Error(`${label} download failed SHA-256 verification (expected ${expectedSha256.slice(0, 12)}, got ${actualSha.slice(0, 12)})`);
  }
  return actualSha;
}

/** Validates outgoing hec-deploy-gate arguments on the client side before invoking SSH. */
export function validateClientGateArgs(gateArgs) {
  if (!Array.isArray(gateArgs) || gateArgs.length === 0) {
    throw new Error("No hec-deploy-gate action given");
  }
  const [action, ...rest] = gateArgs.map((x) => String(x ?? ""));
  if (action === "ping" || action === "status") {
    if (rest.length !== 0) throw new Error(`Action '${action}' takes no arguments`);
    return [action];
  }
  if (action === "deploy") {
    if (rest.length !== 1 || !COMMIT_SHA_RE.test(rest[0])) {
      throw new Error("Action 'deploy' requires a 40-character lowercase hex commit SHA");
    }
    return ["deploy", rest[0]];
  }
  if (action === "record-migration") {
    if (rest.length !== 1 || rest[0].includes("..") || !MIGRATION_FILE_RE.test(rest[0])) {
      throw new Error(`Invalid migration file name for record-migration: ${String(rest[0] || "").slice(0, 80)}`);
    }
    return ["record-migration", rest[0]];
  }
  throw new Error(`Disallowed hec-deploy-gate action: ${action.slice(0, 40)}`);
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
    execFileSync("curl", ["-fsSL", BWS_DOWNLOAD_URL, "-o", zipPath], { stdio: "pipe" });
    verifyFileSha256(zipPath, BWS_SHA256, `bws ${BWS_VERSION}`);
    execFileSync("unzip", ["-q", zipPath, "-d", bwsDir], { stdio: "pipe" });
    const bwsBin = join(bwsDir, "bws");
    chmodSync(bwsBin, 0o700);
    const r = spawnSync(bwsBin, ["secret", "list", "--output", "json"], {
      stdio: ["ignore", "pipe", "pipe"],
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
 * Opens a deploy-gate client (`call(args)` and `close()`).
 * Uses `HEC_GATE_LOCAL_CMD` when set in tests (exercising `SSH_ORIGINAL_COMMAND` parsing in `hec-deploy-gate`),
 * otherwise connects over SSH with `StrictHostKeyChecking=yes`, `-n` (zero stdin), and no port forwarding.
 */
export function openGateClient(env = process.env) {
  const localCmd = String(env.HEC_GATE_LOCAL_CMD ?? "").trim();
  if (localCmd) {
    const parts = splitCommandLine(localCmd);
    if (!parts.length) throw new Error("HEC_GATE_LOCAL_CMD is empty");
    return {
      call(gateArgs) {
        const cleanArgs = validateClientGateArgs(gateArgs);
        const sshOriginal = cleanArgs.join(" ");
        const r = spawnSync(parts[0], parts.slice(1), {
          stdio: ["ignore", "pipe", "pipe"],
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
    const pick = (key, fallback = "") => (vault.get(key) || String(fallback || "")).trim();

    const sshHost = pick("OWN_SERVER_SSH_HOST", env.OWN_SERVER_SSH_HOST);
    const sshUser = pick("OWN_SERVER_SSH_USER", env.OWN_SERVER_SSH_USER) || "hec-deploy";
    const sshKey = pick("OWN_SERVER_SSH_KEY", env.OWN_SERVER_SSH_KEY);
    const knownHosts = pick("OWN_SERVER_SSH_KNOWN_HOSTS", env.OWN_SERVER_SSH_KNOWN_HOSTS);
    const cfHost = pick("OWN_SERVER_CF_ACCESS_HOST", env.OWN_SERVER_CF_ACCESS_HOST);
    const cfId = pick("CF_ACCESS_CLIENT_ID", env.CF_ACCESS_CLIENT_ID);
    const cfSecret = pick("CF_ACCESS_CLIENT_SECRET", env.CF_ACCESS_CLIENT_SECRET);

    for (const s of [sshHost, sshKey, cfHost, cfId, cfSecret]) maskValue(s);

    if (!sshHost && !sshKey && !knownHosts) {
      throw new GateNotConfiguredError(
        "Own-server deploy credentials (OWN_SERVER_SSH_HOST, OWN_SERVER_SSH_KEY, OWN_SERVER_SSH_KNOWN_HOSTS) are not configured yet.",
      );
    }

    if (!sshHost || !sshKey || !knownHosts) {
      throw new Error(
        "Incomplete own-server deploy credentials: set OWN_SERVER_SSH_HOST, OWN_SERVER_SSH_KEY and OWN_SERVER_SSH_KNOWN_HOSTS in Bitwarden project hec-deploy (or GitHub secrets).",
      );
    }

    const keyPath = join(sshDir, "id_deploy");
    const knownPath = join(sshDir, "known_hosts");
    writeFileSync(keyPath, sshKey.endsWith("\n") ? sshKey : `${sshKey}\n`, { mode: 0o600 });
    chmodSync(keyPath, 0o600);
    writeFileSync(knownPath, knownHosts.endsWith("\n") ? knownHosts : `${knownHosts}\n`, { mode: 0o600 });
    chmodSync(knownPath, 0o600);

    const sshBaseArgs = [
      "-n",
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
        execFileSync("curl", ["-fsSL", CLOUDFLARED_DOWNLOAD_URL, "-o", cfBin], { stdio: "pipe" });
        verifyFileSha256(cfBin, CLOUDFLARED_SHA256, `cloudflared ${CLOUDFLARED_VERSION}`);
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
      call(gateArgs) {
        const cleanArgs = validateClientGateArgs(gateArgs);
        const remoteCmd = cleanArgs.join(" ");
        const r = spawnSync("ssh", [...sshBaseArgs, target, remoteCmd], {
          stdio: ["ignore", "pipe", "pipe"],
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

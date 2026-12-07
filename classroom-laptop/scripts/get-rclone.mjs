// Puts rclone (rclone.org, MIT licence) in build/rclone, which the installer ships as resources/rclone
// (lib/rclone.cjs runs it to send the Lark transmitters' files). A pinned version, its zip checked against the
// release's own SHA256SUMS before anything is unpacked; the build stops if it does not match.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const VERSION = process.env.RCLONE_VERSION || "v1.76.0";
const PLATFORM = process.env.RCLONE_PLATFORM || "windows-amd64";
const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, "..", "build", "rclone");
const name = `rclone-${VERSION}-${PLATFORM}`;
const base = `https://downloads.rclone.org/${VERSION}`;

const get = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
};

const sums = (await get(`${base}/SHA256SUMS`)).toString("utf8");
const line = sums.split("\n").find((l) => l.trim().endsWith(` ${name}.zip`) || l.trim().endsWith(`*${name}.zip`));
if (!line) throw new Error(`${name}.zip is not in SHA256SUMS`);
const want = line.trim().split(/\s+/)[0].toLowerCase();
const zip = await get(`${base}/${name}.zip`);
const got = createHash("sha256").update(zip).digest("hex");
if (got !== want) throw new Error(`rclone zip checksum differs: got ${got}, want ${want}`);

const tmp = mkdtempSync(join(tmpdir(), "hec-rclone-"));
writeFileSync(join(tmp, "rclone.zip"), zip);
// tar unpacks zip files on Windows 10+ and macOS (bsdtar); unzip elsewhere.
let r = spawnSync("tar", ["-xf", "rclone.zip"], { cwd: tmp, stdio: "inherit" });
if (r.status !== 0) r = spawnSync("unzip", ["-q", "rclone.zip"], { cwd: tmp, stdio: "inherit" });
if (r.status !== 0) throw new Error("could not unpack rclone");
const exe = PLATFORM.startsWith("windows") ? "rclone.exe" : "rclone";
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(tmp, name, exe), join(out, exe));
for (const f of readdirSync(join(tmp, name))) if (/^(README|LICENSE|COPYING)/i.test(f)) cpSync(join(tmp, name, f), join(out, f));
readFileSync(join(out, exe));
rmSync(tmp, { recursive: true, force: true });
console.log(`rclone ${VERSION} (${PLATFORM}) checked (sha256 ${got.slice(0, 12)}...) and put in ${out}`);

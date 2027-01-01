// Single switch deciding where merged updates go (.github/workflows/deploy.yml):
//   - HEC_DEPLOY_TARGET unset or "own-server" -> school's own server via hec-deploy-gate (default)
//   - HEC_DEPLOY_TARGET="supabase"            -> old hosted Supabase project (explicit rollback only)
//   - anything else                           -> refuses immediately so neither target runs (never both).
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const DEFAULT_SUPABASE_URL = "https://aswgmbefikhsnhogtryv.supabase.co";

export function resolveDeployTarget(env = process.env) {
  const raw = String(env?.HEC_DEPLOY_TARGET ?? "").trim();
  const normalized = raw.toLowerCase();
  if (raw === "" || normalized === "own-server") {
    const configuredUpstream = String(env?.SUPABASE_UPSTREAM_URL ?? "").trim().replace(/\/+$/, "");
    return {
      target: "own-server",
      upstreamUrl: configuredUpstream,
    };
  }
  if (normalized === "supabase") {
    return {
      target: "supabase",
      upstreamUrl: DEFAULT_SUPABASE_URL,
    };
  }
  throw new Error(
    `Unknown HEC_DEPLOY_TARGET "${raw.slice(0, 60)}": set repository variable HEC_DEPLOY_TARGET to "own-server" (or leave empty) or "supabase".`,
  );
}

const isMain = !!process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isMain) {
  try {
    const { target, upstreamUrl } = resolveDeployTarget(process.env);
    console.error(`Deploy target: ${target}.`);
    console.log(`target=${target}`);
    console.log(`upstream=${upstreamUrl}`);
  } catch (e) {
    const msg = (e instanceof Error ? e.message : String(e)).replace(/\r?\n/g, " ");
    console.log(`::error title=Unknown deploy target::${msg}`);
    process.exit(1);
  }
}

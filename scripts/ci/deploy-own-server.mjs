// Deploys changed own-server infrastructure files (setup_hec_supabase.py, nginx.conf, edge_main_index.ts)
// and changed edge functions as whole-or-nothing steps through hec-deploy-gate (.github/workflows/deploy.yml).
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openGateClient, ownServerInfraChanges, packFunctionsArchive, packInfraArchive } from "./own-server-gate.mjs";

function annotate(kind, title, msg) {
  console.log(`::${kind} title=${title}::${String(msg).replace(/\r?\n/g, " ")}`);
}

function readArg(argv, flag) {
  const idx = argv.indexOf(flag);
  return idx >= 0 ? String(argv[idx + 1] ?? "") : "";
}

export function runOwnServerDeploy({
  repo = process.cwd(),
  base = "",
  target = "",
  namesFile = "",
  env = process.env,
} = {}) {
  const fnNames =
    namesFile && existsSync(namesFile)
      ? readFileSync(namesFile, "utf8")
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

  const infra = ownServerInfraChanges(repo, base, target);
  const needInfraStep = infra.setup || infra.nginx || (infra.router && fnNames.length === 0 && !infra.configToml && infra.deletedFunctions.length === 0);
  const needFunctionsStep = fnNames.length > 0 || infra.deletedFunctions.length > 0 || infra.configToml || (infra.router && !needInfraStep);

  const summary = [];
  const finishSummary = () => {
    if (env.GITHUB_STEP_SUMMARY && summary.length) {
      try {
        appendFileSync(env.GITHUB_STEP_SUMMARY, `### Own-server deploy\n${summary.join("\n")}\n`);
      } catch {
        // log already carries full details
      }
    }
  };

  if (!needInfraStep && !needFunctionsStep) {
    console.log("Nothing changed for own-server functions or gateway configuration.");
    return 0;
  }

  let gate;
  try {
    gate = openGateClient(env);
  } catch (e) {
    annotate("error", "Missing own-server deploy credentials", e instanceof Error ? e.message : String(e));
    return 1;
  }

  try {
    if (needInfraStep) {
      const routerInInfra = infra.router && !needFunctionsStep;
      const archive = packInfraArchive(repo, {
        setup: infra.setup,
        nginx: infra.nginx,
        router: routerInInfra,
        commit: target,
      });
      const r = gate.call(["deploy-infra"], archive);
      if (r.stderr.trim()) console.error(r.stderr.trim());
      if (r.status !== 0) {
        const detail = (r.stderr || r.stdout || "Infra update failed").trim().slice(0, 360);
        annotate("error", "Own-server configuration update failed", detail);
        summary.push(`- Infra update: FAILED (${detail})`);
        finishSummary();
        return 1;
      }
      const line = r.stdout.trim();
      console.log(`Own-server configuration updated (${line}).`);
      summary.push(`- Configuration updated: ${line.replace(/^updated:/, "")}`);
    }

    if (needFunctionsStep) {
      let archive;
      try {
        archive = packFunctionsArchive(repo, {
          functions: fnNames,
          deletedFunctions: infra.deletedFunctions,
          routerChanged: infra.router,
          configChanged: infra.configToml,
          commit: target,
          base,
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        annotate("error", "Edge function bundle failed", msg);
        summary.push(`- Edge functions: FAILED (${msg})`);
        finishSummary();
        return 1;
      }

      const r = gate.call(["deploy-functions"], archive);
      if (r.stderr.trim()) console.error(r.stderr.trim());
      if (r.status !== 0) {
        const detail = (r.stderr || r.stdout || "Functions deploy failed").trim().slice(0, 360);
        const title = /last good version was put back/i.test(detail) ? "Edge function put back" : "Edge function does not start";
        annotate("error", title, detail);
        summary.push(`- Edge functions: FAILED (${detail})`);
        finishSummary();
        return 1;
      }
      console.log(`Own-server edge functions deployed and started (${r.stdout.trim()}).`);
      summary.push(`- Deployed and started: ${fnNames.length ? fnNames.join(" ") : "_main"}`);
    }

    finishSummary();
    return 0;
  } finally {
    gate.close();
  }
}

const isMain = !!process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isMain) {
  const code = runOwnServerDeploy({
    repo: process.cwd(),
    base: readArg(process.argv, "--base") || process.env.BASE || "",
    target: readArg(process.argv, "--target") || process.env.TARGET || "",
    namesFile: readArg(process.argv, "--names") || "names.txt",
    env: process.env,
  });
  process.exit(code);
}

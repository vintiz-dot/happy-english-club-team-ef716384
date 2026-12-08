#!/usr/bin/env bash
# Deploys the Supabase edge functions named in a file, one per line (.github/workflows/deploy.yml, 8 Dec 2026).
#
# Each one is deployed with the Supabase CLI (bundled by Supabase's API, verify_jwt from supabase/config.toml), then
# asked to start: an OPTIONS request, as a browser sends before a call, must answer below 500 and without BOOT_ERROR.
# One that does not start is deployed again from $BASE (the code of the last deploy that worked), so the school is not
# left with a function that cannot start. Every failure is an ::error:: line that Admin > Fix it shows; the script
# goes on with the others and exits 1 at the end if any failed.
#
#   SUPABASE_ACCESS_TOKEN=... SUPABASE_PROJECT_REF=... BASE=<commit> bash scripts/ci/deploy-functions.sh names.txt
# HEC_SUPABASE (a command) and HEC_FUNCTIONS_URL replace the CLI and the address in tests.
set -uo pipefail

list="${1:?usage: deploy-functions.sh <file of names>}"
ref="${SUPABASE_PROJECT_REF:?SUPABASE_PROJECT_REF is not set}"
url="${HEC_FUNCTIONS_URL:-https://$ref.supabase.co/functions/v1}"
cli="${HEC_SUPABASE:-supabase}"
wait_s="${HEC_BOOT_WAIT:-5}"
repo="$(pwd)"
boot_out="$(mktemp)"
done_list=() failed=()

error() { echo "::error title=$1::$2"; }

# 0 when the function answers an OPTIONS request below 500 without a boot error (three tries, a few seconds apart).
starts() {
  local n="$1" code="000"
  for _ in 1 2 3; do
    sleep "$wait_s"
    code=$(curl -sS -m 20 -o "$boot_out" -w '%{http_code}' -X OPTIONS \
      -H 'Origin: https://user.hanoienglish.com' -H 'Access-Control-Request-Method: POST' "$url/$n" 2>/dev/null) || code="000"
    if [ "$code" != "000" ] && [ "$code" -lt 500 ] && ! grep -qE 'BOOT_ERROR|WORKER_ERROR' "$boot_out"; then
      echo "$n starts (HTTP $code)."
      return 0
    fi
  done
  echo "$n does not start: HTTP $code $(head -c 300 "$boot_out" | tr -d '\r\n')"
  return 1
}

# --yes: Supabase CLI 3.x asks before deploying to a project and refuses when nothing can answer (first live run,
# 8 Dec 2026: "Confirmation required ... Re-run with --yes to confirm. Nothing was changed").
deploy() { "$cli" functions deploy "$1" --project-ref "$ref" --use-api --yes; }

# Deploys the function again from $BASE's code. 1 when there is nothing to put back.
put_back() {
  local n="$1" prev rc
  [ -n "${BASE:-}" ] || return 1
  prev="$(mktemp -d)"
  if ! git -C "$repo" worktree add --detach "$prev/code" "$BASE" >/dev/null 2>&1; then rm -rf "$prev"; return 1; fi
  if [ -s "$prev/code/supabase/functions/$n/index.ts" ]; then
    (cd "$prev/code" && deploy "$n"); rc=$?
  else
    rc=1
  fi
  git -C "$repo" worktree remove --force "$prev/code" >/dev/null 2>&1
  rm -rf "$prev"
  return "$rc"
}

while IFS= read -r n || [ -n "$n" ]; do
  n="${n//[$'\r\t ']/}"
  [ -n "$n" ] || continue
  if ! [[ "$n" =~ ^[a-z0-9][a-z0-9_-]{0,62}$ ]] || [ ! -s "supabase/functions/$n/index.ts" ]; then
    error "Edge function not deployed" "$n is not a function folder with code in supabase/functions."
    failed+=("$n"); continue
  fi
  echo "::group::Deploy $n"
  if ! deploy "$n"; then
    echo "::endgroup::"
    error "Edge function deploy failed" "$n: Supabase refused the deploy (the log above says why). The live version keeps running. Fix it on main, or press Re-run failed jobs if it was a hiccup."
    failed+=("$n"); continue
  fi
  echo "::endgroup::"
  if starts "$n"; then done_list+=("$n"); continue; fi
  if put_back "$n" && starts "$n"; then
    error "Edge function put back" "$n was deployed from main but did not start, so it was put back to the code of ${BASE:0:7}. Main's version needs a fix."
  else
    error "Edge function does not start" "$n was deployed from main and does not start, and it could not be put back. Open Supabase, Edge Functions, $n, Logs."
  fi
  failed+=("$n")
done < "$list"
rm -f "$boot_out"

{
  echo "### Edge functions"
  [ ${#done_list[@]} -gt 0 ] && echo "Deployed and started: ${done_list[*]}"
  [ ${#failed[@]} -gt 0 ] && echo "Not live: ${failed[*]}"
} >> "${GITHUB_STEP_SUMMARY:-/dev/null}"

echo "Deployed: ${done_list[*]:-none}. Failed: ${failed[*]:-none}."
[ ${#failed[@]} -eq 0 ]

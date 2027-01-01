#!/usr/bin/env bash
# The lesson server's updater (owner, 8 Dec 2026: an "Update the server" button in Admin > Fix it, so an update
# never again needs Victor). Run as root by hec-monitor-update.service when hec-monitor-update.path sees
# /var/lib/hec-monitor/update/request, which the lesson monitor writes only between lessons, after Fix it asked
# (self_update.py has the whole flow). It:
#
#   1. reads the ask's id from the request (nothing else is taken from that file);
#   2. asks GitHub for main's newest commit and downloads that commit's code (the repository is public; only
#      scripts/lesson-monitor and scripts/lesson-eval/common.py are kept, as push_to_vm.ps1 sends);
#   3. stops the lesson monitor (and lesson highlights, when it runs), keeps the old code as code.prev, and installs
#      the new code with that code's own `setup_oracle_vm.sh install` (packages, service file, this updater);
#      when the install fails, the old code goes back;
#   4. writes update/result.json (the ask's id, ok, a short note code, the versions) for the monitor to send to the
#      page, removes the request, and starts the services again.
#
# Notes in result.json: already (main's code was already here), download_failed, bad_download, install_failed.
# Nothing here is typed or pasted: the button is the only way in, and only main's code is ever installed.
set -euo pipefail

main() {
  local REPO=${HEC_UPDATE_REPO:-vintiz-dot/happy-english-club-team-ef716384}
  local BASE=${HEC_UPDATE_BASE:-/opt/hec-monitor}
  local DIR=${HEC_UPDATE_DIR:-/var/lib/hec-monitor/update}
  local USR=${HEC_UPDATE_USER:-hecmon}
  local SYSTEMCTL=${HEC_UPDATE_SYSTEMCTL:-systemctl}
  local API=${HEC_UPDATE_API:-https://api.github.com}
  local CODELOAD=${HEC_UPDATE_CODELOAD:-https://codeload.github.com}
  local PY=${HEC_UPDATE_PY:-$BASE/venv/bin/python}
  local HUNIT=${HEC_UPDATE_HUNIT:-/etc/systemd/system/hec-lesson-highlights.service}
  local TMPROOT=${HEC_UPDATE_TMP:-/var/tmp}
  local SETUP_REL=scripts/lesson-monitor/server/setup_oracle_vm.sh

  # The folder belongs to the monitor's user: never follow a link it may have put there.
  [ -d "$DIR" ] && [ ! -L "$DIR" ] || { echo "update: no folder $DIR"; return 0; }
  local req="$DIR/request"
  if [ ! -f "$req" ] || [ -L "$req" ]; then rm -f "$req"; echo "update: no request"; return 0; fi
  local rid
  rid=$(head -c 64 "$req" | tr -d '[:space:]')
  if ! [[ $rid =~ ^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$ ]]; then
    rm -f "$req"; echo "update: the request is not an id; ignored"; return 0
  fi

  local from="" to="" stopped=0 hl=0 work
  from=$(head -c 80 "$BASE/code/scripts/lesson-monitor/CODE_VERSION" 2>/dev/null | tr -d '\r\n' || true)
  work=$(mktemp -d "$TMPROOT/hec-update.XXXXXX")
  # shellcheck disable=SC2064  # $work is fixed now
  trap "rm -rf '$work'" EXIT

  finish() {  # $1 ok (true|false), $2 note: the result for the monitor, the request gone, the services back
    # Written and handed over in $work, which only root can enter, then moved into place: $DIR is the monitor's own.
    local out="$work/result.json"
    "$PY" -I -c 'import json, sys; json.dump({"request": sys.argv[1], "ok": sys.argv[2] == "true", "note": sys.argv[3],
      "from": sys.argv[4], "to": sys.argv[5]}, open(sys.argv[6], "w"))' "$rid" "$1" "$2" "$from" "$to" "$out" \
      || printf '{"request": "%s", "ok": %s, "note": "%s"}' "$rid" "$1" "$2" > "$out"
    chown "$USR:$USR" "$out" 2>/dev/null || true
    chmod 0600 "$out"
    mv -fT "$out" "$DIR/result.json"
    rm -f "$req"
    if [ $stopped = 1 ]; then
      "$SYSTEMCTL" start hec-lesson-monitor || echo "update: could not start hec-lesson-monitor"
      if [ $hl = 1 ]; then "$SYSTEMCTL" start hec-lesson-highlights || echo "update: could not start hec-lesson-highlights"; fi
    fi
    echo "update $rid: ok=$1 note=$2 from=[$from] to=[$to]"
  }

  echo "update $rid: asking GitHub for main's newest code"
  if ! curl -fsS --retry 2 --max-time 30 -H 'Accept: application/vnd.github+json' -o "$work/main.json" \
       "$API/repos/$REPO/commits/main"; then
    finish false download_failed; return 0
  fi
  local sha="" at=""
  read -r sha at < <("$PY" -I -c 'import json, sys; d = json.load(open(sys.argv[1]))
print(d.get("sha", ""), ((d.get("commit") or {}).get("committer") or {}).get("date", ""))' "$work/main.json" 2>/dev/null || true) || true
  if ! [[ ${sha:-} =~ ^[0-9a-f]{40}$ ]]; then finish false download_failed; return 0; fi
  [[ ${at:-} =~ ^[0-9T:+Z.-]{10,40}$ ]] || at=""
  to="$sha${at:+ $at}"
  if [ "${from%% *}" = "$sha" ]; then finish true already; return 0; fi

  if ! curl -fsSL --retry 2 --max-time 600 -o "$work/main.tar.gz" "$CODELOAD/$REPO/tar.gz/$sha"; then
    finish false download_failed; return 0
  fi
  mkdir "$work/src"
  if ! tar -xzf "$work/main.tar.gz" -C "$work/src" --strip-components=1 --no-same-owner --wildcards \
       '*/scripts/lesson-monitor' '*/scripts/lesson-eval/common.py' 2>"$work/tar.err"; then
    head -c 300 "$work/tar.err"; finish false bad_download; return 0
  fi
  local m=$work/src/scripts/lesson-monitor
  if [ ! -f "$m/nightly.py" ] || [ ! -f "$work/src/$SETUP_REL" ] || [ ! -f "$m/server/self_update.sh" ] \
     || [ ! -f "$work/src/scripts/lesson-eval/common.py" ]; then
    finish false bad_download; return 0
  fi
  # GitHub fills CODE_VERSION as git archive does (export-subst); if not, say the commit here.
  if ! grep -q "^$sha" "$m/CODE_VERSION" 2>/dev/null; then printf '%s\n' "$to" > "$m/CODE_VERSION"; fi
  if ! PYTHONPYCACHEPREFIX="$work/pyc" "$PY" -I -m compileall -q "$m" "$work/src/scripts/lesson-eval/common.py" >/dev/null; then
    finish false bad_download; return 0
  fi
  find "$work/src" -type f \( -name '*.sh' -o -name '*.service' -o -name '*.path' \) -exec sed -i 's/\r$//' {} +

  install -d -m 0755 "$BASE/incoming"
  tar -cf "$BASE/incoming/code.tar" -C "$work/src" scripts/lesson-monitor scripts/lesson-eval/common.py

  # The monitor waits for this updater (self_update.py, HOLD_S); if it stopped waiting, it has gone back to work and
  # already said the update did not happen: stop here rather than interrupt it.
  if [ ! -f "$req" ]; then echo "update $rid: the monitor stopped waiting; nothing installed"; rm -rf "$BASE/incoming"; return 0; fi
  echo "update $rid: stopping the lesson monitor to install $sha"
  if "$SYSTEMCTL" is-active --quiet hec-lesson-highlights; then hl=1; fi
  stopped=1
  "$SYSTEMCTL" stop hec-lesson-monitor || true
  if [ $hl = 1 ]; then "$SYSTEMCTL" stop hec-lesson-highlights || true; fi
  rm -rf "$BASE/code.prev"
  cp -a "$BASE/code" "$BASE/code.prev"
  if bash "$work/src/$SETUP_REL" install; then
    if [ $hl = 1 ] && [ -f "$HUNIT" ] && [ -f "$BASE/code/scripts/lesson-monitor/server/hec-lesson-highlights.service" ]; then
      install -m 0644 "$BASE/code/scripts/lesson-monitor/server/hec-lesson-highlights.service" "$HUNIT"
      "$SYSTEMCTL" daemon-reload || true
    fi
    finish true ""
  else
    echo "update $rid: the install failed; putting the old code back"
    rm -rf "$BASE/code"
    mv "$BASE/code.prev" "$BASE/code"
    rm -rf "$BASE/incoming"
    to=""
    finish false install_failed
  fi
}

main "$@"

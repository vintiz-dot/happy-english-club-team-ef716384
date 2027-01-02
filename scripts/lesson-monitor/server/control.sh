#!/usr/bin/env bash
# The lesson server's control helper (owner, 9 Dec 2026: "lets me control ... oracle vm from the admin page").
# Run as root by hec-monitor-control.service when hec-monitor-control.path sees /var/lib/hec-monitor/control/request,
# which the lesson monitor writes only between lessons, after a button in Admin > Control center was pressed
# (control.py has the whole flow). It:
#
#   1. reads the ask's id and ONE word from the request, and removes the request at once (so nothing can loop);
#      nothing else is ever taken from that file, and a word not in the list below is ignored;
#   2. does exactly that one thing:
#        restart_monitor  restart the lesson monitor (systemctl restart hec-lesson-monitor)
#        restart_backup   restart the backup copy: stop its sync, restart its database container, start the sync
#        fresh_copy       make the backup copy again from the start: stop its sync, forget the copy's state file,
#                         start the sync (it makes a whole new copy, and waits while a lesson is recording)
#        reboot           restart the whole server (systemctl reboot)
#        test_backup      test last night's backup (owner, 12 Dec 2026: "how can i test to see that i can run the
#                         site safely if superbase goes down or locks me out?"): start hec-backup-retest.service
#                         and answer at once. That unit (standby/db_backup.py --retest, installed by
#                         setup_standby.sh) restores the newest copy kept on this server into a throwaway database,
#                         compares it and runs the rebuild drill; it never connects to the main database, and its
#                         own result reaches Admin > Fix it later, through the lesson monitor (backup_hook.py)
#   3. writes control/result.json (the ask's id, ok, a short note code) for the monitor to send to the page. For a
#      restart or a reboot it is written first, and the monitor's next run sends it.
#
# Notes in result.json: restarted, rebooting, copying, testing, no_backup, no_test, restart_failed,
# backup_restart_failed, copy_failed, test_failed.
# Nothing here is typed or pasted, and nothing is downloaded: the buttons are the only way in.
set -uo pipefail

main() {
  local DIR=${HEC_CONTROL_DIR:-/var/lib/hec-monitor/control}
  local USR=${HEC_CONTROL_USER:-hecmon}
  local SYSTEMCTL=${HEC_CONTROL_SYSTEMCTL:-systemctl}
  local DOCKER=${HEC_CONTROL_DOCKER:-docker}
  local TMPROOT=${HEC_CONTROL_TMP:-/var/lib}  # the same disk as $DIR, so the move is one step; only root writes there
  local STANDBY=${HEC_CONTROL_STANDBY:-/var/lib/hec-standby}
  local CONTAINER=${HEC_CONTROL_CONTAINER:-hec-standby-db}
  local SYNC_UNIT=${HEC_CONTROL_SYNC_UNIT:-/etc/systemd/system/hec-standby-sync.service}
  local RETEST_UNIT=${HEC_CONTROL_RETEST_UNIT:-/etc/systemd/system/hec-backup-retest.service}
  local BACKUP_UNIT=${HEC_CONTROL_BACKUP_UNIT:-/etc/systemd/system/hec-db-backup.service}
  local GDRIVE_UNIT=${HEC_CONTROL_GDRIVE_UNIT:-/etc/systemd/system/hec-backup-gdrive.service}

  # The folder belongs to the monitor's user: never follow a link it may have put there.
  [ -d "$DIR" ] && [ ! -L "$DIR" ] || { echo "control: no folder $DIR"; return 0; }
  local req="$DIR/request"
  if [ ! -f "$req" ] || [ -L "$req" ]; then rm -f "$req"; echo "control: no request"; return 0; fi
  local line rid cmd
  line=$(head -c 120 "$req" | head -n 1 | tr -d '\r')
  rm -f "$req"
  rid=${line%% *}
  cmd=${line#* }
  cmd=${cmd%% *}
  if ! [[ $rid =~ ^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$ ]]; then
    echo "control: the request is not an id; ignored"; return 0
  fi
  case "$cmd" in
    restart_monitor|restart_backup|fresh_copy|reboot|test_backup|run_backup|sync_gdrive) ;;
    *) echo "control $rid: not a known command; ignored"; return 0 ;;
  esac

  finish() {  # $1 ok (true|false), $2 note (one of the fixed codes above): the result for the monitor
    # Written and handed over in a folder only root can enter, then moved into place: $DIR is the monitor's own.
    local tmp out
    tmp=$(mktemp -d "$TMPROOT/hec-control.XXXXXX") || { echo "control $rid: could not write the result"; return 0; }
    out="$tmp/result.json"
    printf '{"request": "%s", "ok": %s, "note": "%s", "command": "%s"}\n' "$rid" "$1" "$2" "$cmd" > "$out"
    chown "$USR:$USR" "$out" 2>/dev/null || true
    chmod 0600 "$out"
    mv -fT "$out" "$DIR/result.json"
    rm -rf "$tmp"
    echo "control $rid: $cmd ok=$1 note=$2"
  }

  case "$cmd" in
    restart_monitor)
      finish true restarted
      if ! "$SYSTEMCTL" restart hec-lesson-monitor; then finish false restart_failed; fi
      ;;
    restart_backup)
      if [ ! -f "$SYNC_UNIT" ]; then finish false no_backup; return 0; fi
      "$SYSTEMCTL" stop hec-standby-sync || true
      if "$DOCKER" restart "$CONTAINER" >/dev/null && "$SYSTEMCTL" start hec-standby-sync; then
        finish true restarted
      else
        "$SYSTEMCTL" start hec-standby-sync || true
        finish false backup_restart_failed
      fi
      ;;
    fresh_copy)
      if [ ! -f "$SYNC_UNIT" ]; then finish false no_backup; return 0; fi
      "$SYSTEMCTL" stop hec-standby-sync || true
      # Without its state file the sync starts with a whole new copy (standby_sync.py: need_copy when no copied_at).
      if [ -d "$STANDBY" ] && [ ! -L "$STANDBY" ]; then rm -f "$STANDBY/state.json"; fi
      if "$SYSTEMCTL" start hec-standby-sync; then finish true copying; else finish false copy_failed; fi
      ;;
    test_backup)
      # No unit file: the backup's set-up (standby/setup_standby.sh) has not put the test on this server yet. The
      # page says "press Update the server", which runs that set-up again.
      if [ ! -f "$RETEST_UNIT" ]; then finish false no_test; return 0; fi
      # --no-block: the test takes minutes (restore, compare, rebuild drill; the first one may also download three
      # container images). "testing" only says it has started; its result goes to Fix it through backup_hook.py.
      if "$SYSTEMCTL" start --no-block hec-backup-retest.service; then finish true testing; else finish false test_failed; fi
      ;;
    run_backup)
      if [ ! -f "$BACKUP_UNIT" ]; then finish false no_backup_unit; return 0; fi
      if "$SYSTEMCTL" start --no-block hec-db-backup.service; then finish true backing_up; else finish false backup_failed; fi
      ;;
    sync_gdrive)
      if [ ! -f "$GDRIVE_UNIT" ]; then finish false no_gdrive; return 0; fi
      if "$SYSTEMCTL" start --no-block hec-backup-gdrive.service; then finish true syncing_gdrive; else finish false gdrive_failed; fi
      ;;
    reboot)
      finish true rebooting
      sync
      if ! "$SYSTEMCTL" reboot; then finish false restart_failed; fi
      ;;
  esac
}

main "$@"

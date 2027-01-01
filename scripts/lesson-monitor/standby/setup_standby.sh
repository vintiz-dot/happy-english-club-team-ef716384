#!/usr/bin/env bash
# Backup database, step 1 (owner, 8 Dec 2026): the live copy of the main database on this server. Run as root by
# `setup_oracle_vm.sh install`, so the Admin > Fix it "Update the server" button installs and updates it; nothing
# here is typed by hand. It never makes the install fail: a problem is printed and the rest goes on.
#
#   install   Docker, the copy's Postgres (supabase/postgres, the build Supabase runs, at 127.0.0.1:54322 only),
#             the two passwords (made here, never shown), the service hec-standby-sync (standby_sync.py), and the
#             nightly database backup (hec-db-backup.timer, 03:23 Hanoi -> db_backup.py; 10 Dec 2026). The first
#             install of the timer makes one copy at once when this server has none from the last 20 hours.
#             With the timer: hec-backup-retest.service (12 Dec 2026), the test of last night's copy that Admin >
#             Control center's "Test last night's backup" starts through server/control.sh; it has no timer.
#   status    what runs, and the service's last lines
#
# The password for the main database is made here; only its SCRAM verifier goes out, through the lesson monitor
# (standby_hook.py -> ops_standby_set_secret), so the password itself never leaves this server.
set -uo pipefail

DATA=/var/lib/hec-standby
HAND=/var/lib/hec-monitor/standby       # the monitor's side: verifier (from here) and verifier.sent (from it)
VENV=/opt/hec-standby/venv
CODE=/opt/hec-monitor/code/scripts/lesson-monitor/standby
UNIT=/etc/systemd/system/hec-standby-sync.service
BUNIT=/etc/systemd/system/hec-db-backup.service
BTIMER=/etc/systemd/system/hec-db-backup.timer
RUNIT=/etc/systemd/system/hec-backup-retest.service   # the path server/control.sh looks for before it starts the test
GUNIT=/etc/systemd/system/hec-backup-gdrive.service   # on-demand encrypted Google Drive upload (17 Dec 2026)
BHAND=/var/lib/hec-monitor/backup       # the night's file and its result, for the lesson monitor (backup_hook.py)
IMAGE=${HEC_STANDBY_IMAGE:-supabase/postgres:17.6.1.054}
NAME=hec-standby-db
USR=hecmon

cmd_install() {
  [ "$(id -u)" = 0 ] || { echo "standby: run as root"; return 1; }
  echo "standby: packages"
  command -v docker >/dev/null || DEBIAN_FRONTEND=noninteractive apt-get install -y -qq docker.io >/dev/null || return 1
  command -v age >/dev/null || DEBIAN_FRONTEND=noninteractive apt-get install -y -qq age >/dev/null 2>&1 || echo "standby: age package not installed"
  command -v rclone >/dev/null || DEBIAN_FRONTEND=noninteractive apt-get install -y -qq rclone >/dev/null 2>&1 || echo "standby: rclone package not installed"
  systemctl enable --now docker >/dev/null 2>&1 || true

  install -d -m 0700 -o root -g root "$DATA" "$DATA/dump"
  # The copy's data folder belongs to the Postgres user inside the container once it has started: make it only when
  # it is missing, never chown it again (9 Dec 2026: a second install set it back to root and the copy stopped).
  [ -d "$DATA/pgdata" ] || install -d -m 0700 "$DATA/pgdata"
  id $USR >/dev/null 2>&1 && install -d -m 0750 -o $USR -g $USR "$HAND"
  install -d -m 0700 -o root -g root "$DATA/backups"
  id $USR >/dev/null 2>&1 && install -d -m 0750 -o $USR -g $USR "$BHAND"

  echo "standby: passwords"
  [ -s "$DATA/local-password" ] || (umask 077; head -c 32 /dev/urandom | base64 | tr -d '/+=\n' > "$DATA/local-password")
  if [ ! -s "$DATA/main-password" ]; then
    (umask 077; head -c 32 /dev/urandom | base64 | tr -d '/+=\n' > "$DATA/main-password")
    rm -f "$HAND/verifier.sent"   # a new password: the monitor must hand over its verifier again
  fi
  # The verifier for the main database (PostgreSQL's SCRAM-SHA-256 format), handed to the monitor's folder by a
  # rename, so a link someone put there is replaced, never followed.
  local tmp; tmp=$(mktemp "$DATA/.verifier.XXXXXX")
  python3 -I - "$DATA/main-password" > "$tmp" <<'PY' || { rm -f "$tmp"; return 1; }
import base64, hashlib, hmac, os, sys
pw = open(sys.argv[1]).read().strip().encode()
salt = os.urandom(16)
salted = hashlib.pbkdf2_hmac("sha256", pw, salt, 4096)
ck = hmac.new(salted, b"Client Key", "sha256").digest()
stored = hashlib.sha256(ck).digest()
server = hmac.new(salted, b"Server Key", "sha256").digest()
b = lambda x: base64.b64encode(x).decode()
print(f"SCRAM-SHA-256$4096:{b(salt)}${b(stored)}:{b(server)}", end="")
PY
  if [ -s "$HAND/verifier" ] && [ -f "$HAND/verifier.sent" ]; then
    rm -f "$tmp"   # handed over already: a new salt would only make the monitor send it again
  elif id $USR >/dev/null 2>&1; then
    chown $USR:$USR "$tmp"; chmod 0640 "$tmp"; mv -fT "$tmp" "$HAND/verifier"
  else
    rm -f "$tmp"
  fi

  echo "standby: the copy's database ($IMAGE)"
  docker image inspect "$IMAGE" >/dev/null 2>&1 || docker pull -q "$IMAGE" >/dev/null || return 1
  if ! docker container inspect $NAME >/dev/null 2>&1; then
    docker run -d --name $NAME --restart unless-stopped -p 127.0.0.1:54322:5432 \
      -v "$DATA/pgdata:/var/lib/postgresql/data" -e "POSTGRES_PASSWORD=$(cat "$DATA/local-password")" \
      --memory 4g --shm-size 256m "$IMAGE" >/dev/null || return 1
  else
    docker start $NAME >/dev/null 2>&1 || true
  fi

  echo "standby: Python"
  [ -x $VENV/bin/python ] || { install -d -m 0755 /opt/hec-standby && python3 -m venv $VENV; } || return 1
  $VENV/bin/python -m pip install -q --upgrade "psycopg[binary]>=3.2,<3.4" || return 1

  echo "standby: service"
  install -m 0644 "$CODE/hec-standby-sync.service" $UNIT
  systemctl daemon-reload
  systemctl enable hec-standby-sync >/dev/null 2>&1
  systemctl restart hec-standby-sync
  echo "standby: installed (the copy starts once the lesson monitor has handed over the password)"
  install_backup_timer || echo "standby: the nightly backup timer is NOT installed"
}

# The nightly database backup (10 Dec 2026): GitHub never ran its schedule, so this server's clock runs it.
install_backup_timer() {
  install -m 0644 "$CODE/hec-db-backup.service" $BUNIT || return 1
  install -m 0644 "$CODE/hec-db-backup.timer" $BTIMER || return 1
  # The test of last night's copy, by hand (owner, 12 Dec 2026: "how can i test to see that i can run the site
  # safely if superbase goes down or locks me out?"). No timer and nothing to enable: server/control.sh starts it
  # when "Test last night's backup" is pressed. It never stops the nightly backup's install: without it the button
  # answers that the server needs an update.
  install -m 0644 "$CODE/hec-backup-retest.service" $RUNIT || echo "standby: the backup test (hec-backup-retest) is NOT installed"
  local gunit="${GUNIT:-$(dirname "$RUNIT")/hec-backup-gdrive.service}"
  if [ -f "$CODE/hec-backup-gdrive.service" ]; then
    install -m 0644 "$CODE/hec-backup-gdrive.service" "$gunit" || echo "standby: the Google Drive sync unit (hec-backup-gdrive) is NOT installed"
  fi
  local sysd; sysd="$(dirname "$BUNIT")"
  for u in hec-db-backup-hourly.service hec-db-backup-hourly.timer hec-storage-backup.service hec-storage-backup.timer; do
    if [ -f "$CODE/$u" ]; then
      install -m 0644 "$CODE/$u" "$sysd/$u" || echo "standby: $u is NOT installed"
    fi
  done
  systemctl daemon-reload
  systemctl enable --now hec-db-backup.timer >/dev/null 2>&1 || return 1
  if grep -qsE '^HEC_BACKUP_SOURCE=(own-server|own_server|local|hec-supa-db)$' /etc/hec-supabase/backup.env \
     || grep -qsE '^(own-server|own_server|local|hec-supa-db)$' "$DATA/backup-source"; then
    systemctl enable --now hec-db-backup-hourly.timer hec-storage-backup.timer >/dev/null 2>&1 \
      && echo "standby: hourly encrypted R2 DB and Storage file backup timers enabled"
  fi
  # No copy here from the last 20 hours (the first install, or nights missed): make one now, in the background. It
  # waits by itself while a lesson is recording.
  if [ -z "$(find "$DATA/backups/daily" -maxdepth 1 -name '*.tar.gz' -mmin -1200 2>/dev/null | head -n 1)" ] \
     && ! systemctl is-active --quiet hec-db-backup.service; then
    systemctl start --no-block hec-db-backup.service && echo "standby: nightly backup installed; making the first copy now"
  else
    echo "standby: nightly backup installed (03:23 Hanoi)"
  fi
}

cmd_status() {
  docker ps --filter name=$NAME --format '{{.Names}} {{.Status}}' 2>/dev/null
  systemctl --no-pager status hec-standby-sync | head -5
  journalctl -u hec-standby-sync --no-pager -n 20
  systemctl --no-pager list-timers hec-db-backup.timer
  ls -l "$DATA/backups/daily" 2>/dev/null | tail -n 5
  journalctl -u hec-db-backup --no-pager -n 10
}

case "${1:-}" in
  install) cmd_install || { echo "standby: NOT installed (the lesson monitor is not affected)"; exit 0; } ;;
  status) cmd_status ;;
  *) echo "usage: setup_standby.sh install|status"; exit 2 ;;
esac

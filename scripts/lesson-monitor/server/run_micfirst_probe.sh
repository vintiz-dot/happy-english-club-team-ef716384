#!/bin/bash
# Run micfirst_probe.py on the lesson server (owner's OK, 10 Dec 2026): the lesson service is paused while it runs
# (both use the job account's sealed sign-in, and a refresh token works once; the same rule as split-lark in
# setup_oracle_vm.sh) and is started again whatever happens. The probe saves and uploads nothing; its numbers go to
# out.log beside this script's copy of the probe.
#
#   sudo systemd-run --unit=hec-micfirst --collect /bin/bash /opt/hec-probe/run_micfirst_probe.sh <recording id> ...
#
# Run it detached like that, so a dropped ssh session cannot leave the lesson service stopped.
set -u
D=${PROBE_DIR:-/opt/hec-probe}
BASE=/opt/hec-monitor
DATA=/var/lib/hec-monitor
MAX_S=${PROBE_MAX_S:-5400}   # the probe is stopped after this long, and the lesson service started again

[ "$(id -u)" = 0 ] || { echo "run with sudo"; exit 1; }
[ $# -ge 1 ] || { echo "usage: run_micfirst_probe.sh <recording id> ..."; exit 1; }
[ -f "$D/micfirst_probe.py" ] || { echo "no $D/micfirst_probe.py"; exit 1; }

was=0
systemctl is-active --quiet hec-lesson-monitor && was=1
back() {
  rm -rf "$DATA"/pilot/audio/probe-* 2>/dev/null
  [ $was = 1 ] && systemctl start hec-lesson-monitor
  echo "lesson service: $(systemctl is-active hec-lesson-monitor) at $(date -u +%FT%TZ)" >> "$D/out.log"
}
trap back EXIT
[ $was = 1 ] && systemctl stop hec-lesson-monitor
echo "started $(date -u +%FT%TZ), lessons: $#" >> "$D/out.log"
systemd-run --quiet --wait --collect --pipe --uid=hecmon --gid=hecmon \
  -p WorkingDirectory=$BASE/code -p EnvironmentFile=/etc/hec-monitor/env \
  -p "LoadCredentialEncrypted=seal-key:/etc/credstore.encrypted/seal-key" \
  -p RuntimeMaxSec="$MAX_S" -p MemoryMax=18G -p Nice=5 \
  -E HEC_EVAL_ROOT=$DATA -E HEC_PILOT_ROOT=$DATA/pilot -E HEC_SESSION_FILE=$DATA/session.bin \
  -E HF_HOME=$DATA/models/hf -E HF_HUB_OFFLINE=1 -E PYTHONUNBUFFERED=1 \
  $BASE/venv/bin/python "$D/micfirst_probe.py" "$@" >> "$D/out.log" 2>> "$D/err.log"
echo "probe exit $? at $(date -u +%FT%TZ)" >> "$D/out.log"

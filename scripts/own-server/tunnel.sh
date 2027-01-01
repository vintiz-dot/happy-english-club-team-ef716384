#!/usr/bin/env bash
# The named tunnel between Cloudflare and this server (root).
#   tunnel.sh make HOST   after `cloudflared tunnel login`: make the tunnel, point HOST at it, delete the login
#   tunnel.sh start|stop  open or close it
# `make` leaves it closed.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
CRED=/etc/hec-supabase/tunnel.json
CERT=/root/.cloudflared/cert.pem
UNIT=hec-supa-tunnel.service

door() {  # shut without the key
  [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8001/auth/v1/health)" = 403 ] \
    || { echo "port 8001 is not shut without the gate key: the tunnel stays closed"; exit 1; }
}

case "${1:-}" in
  make)
    host="${2:?the address, such as name.example.com}"
    [ -s "$CERT" ] || { echo "sign in first: cloudflared tunnel login"; exit 1; }
    trap 'rm -f "$CERT"' EXIT   # this login can change the whole domain: it never stays on the server
    systemctl disable --now "$UNIT" >/dev/null 2>&1 || true
    umask 077
    [ -s "$CRED" ] || cloudflared tunnel create --credentials-file "$CRED" hec-supa >/dev/null
    id="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["TunnelID"])' "$CRED")"
    cloudflared tunnel route dns "$id" "$host"   # refuses to replace an address that exists
    sed "s/ run hec-supa\$/ run $id/" "$HERE/$UNIT" > "/etc/systemd/system/$UNIT"
    chmod 0644 "/etc/systemd/system/$UNIT"
    systemctl daemon-reload
    echo "tunnel made and closed; the login is deleted"
    ;;
  start) door; systemctl enable --now "$UNIT"; sleep 5; systemctl is-active "$UNIT" ;;
  stop) systemctl disable --now "$UNIT"; echo "closed" ;;
  *) sed -n 2,6p "$0"; exit 2 ;;
esac

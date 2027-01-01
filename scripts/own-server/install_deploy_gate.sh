#!/usr/bin/env bash
# Installs the own-server deploy gate:
#   - unprivileged account `hec-deploy`
#   - /usr/local/sbin/hec-deploy-gate (root:root, 0755)
#   - /etc/sudoers.d/hec-deploy       (root:root, 0440, checked with visudo -cf)
#   - ~hec-deploy/.ssh/authorized_keys locked to /usr/local/sbin/hec-deploy-gate with forwarding disabled
#   - migrates /opt/hec-supabase/code (when still a plain folder) once into /opt/hec-supabase/releases/<commit>
#     with /opt/hec-supabase/code linked to releases/<commit> and /opt/hec-supabase/live-commit recorded.
#
# Usage (as root on the server):
#   sudo bash scripts/own-server/install_deploy_gate.sh [--pubkey-file FILE | --pubkey "ssh-ed25519 ..."]
#   bash scripts/own-server/install_deploy_gate.sh --root-dir /tmp/stage --pubkey "ssh-ed25519 AAAAC3Nza..."  (test mode)
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
GATE_SRC="$HERE/hec-deploy-gate"
SUDOERS_SRC="$HERE/hec-deploy.sudoers"
DEPLOY_USER="hec-deploy"
ROOT_DIR=""
PUBKEY=""
PUBKEY_FILE=""

while [ $# -gt 0 ]; do
  case "$1" in
    --pubkey)
      PUBKEY="${2:?--pubkey requires a public key value}"
      shift 2
      ;;
    --pubkey-file)
      PUBKEY_FILE="${2:?--pubkey-file requires a file path}"
      shift 2
      ;;
    --root-dir)
      ROOT_DIR="${2:?--root-dir requires a directory path}"
      shift 2
      ;;
    *)
      echo "Usage: install_deploy_gate.sh [--pubkey-file FILE | --pubkey 'ssh-ed25519 ...'] [--root-dir DIR]" >&2
      exit 2
      ;;
  esac
done

if [ -n "$PUBKEY_FILE" ]; then
  if [ ! -s "$PUBKEY_FILE" ]; then
    echo "Public key file not found or empty: $PUBKEY_FILE" >&2
    exit 1
  fi
  PUBKEY="$(tr -d '\r' < "$PUBKEY_FILE" | head -n 1)"
fi

if [ -z "$ROOT_DIR" ] && [ "$(id -u)" -ne 0 ]; then
  echo "Must run as root" >&2
  exit 1
fi

if [ ! -s "$GATE_SRC" ] || [ ! -s "$SUDOERS_SRC" ]; then
  echo "Missing hec-deploy-gate or hec-deploy.sudoers next to install_deploy_gate.sh" >&2
  exit 1
fi

PY_BIN="python3"
command -v "$PY_BIN" >/dev/null 2>&1 || PY_BIN="python"
"$PY_BIN" -m py_compile "$GATE_SRC"

SBIN_DIR="${ROOT_DIR}/usr/local/sbin"
SUDOERS_DIR="${ROOT_DIR}/etc/sudoers.d"
LOCK_DIR="${ROOT_DIR}/run/lock"
OPT_DIR="${ROOT_DIR}/opt/hec-supabase"
mkdir -p "$SBIN_DIR" "$SUDOERS_DIR" "$LOCK_DIR"

TMP_GATE="$(mktemp "$SBIN_DIR/.hec-deploy-gate.XXXXXX")"
tr -d '\r' < "$GATE_SRC" > "$TMP_GATE"
chmod 0755 "$TMP_GATE"
if [ -z "$ROOT_DIR" ]; then
  chown root:root "$TMP_GATE"
fi
mv -f "$TMP_GATE" "$SBIN_DIR/hec-deploy-gate"

TMP_SUDO="$(mktemp "$SUDOERS_DIR/.hec-deploy.XXXXXX")"
tr -d '\r' < "$SUDOERS_SRC" > "$TMP_SUDO"
chmod 0440 "$TMP_SUDO"
if [ -z "$ROOT_DIR" ]; then
  chown root:root "$TMP_SUDO"
fi

VISUDO_BIN=""
if command -v visudo >/dev/null 2>&1; then
  VISUDO_BIN="$(command -v visudo)"
elif [ -x /usr/sbin/visudo ]; then
  VISUDO_BIN="/usr/sbin/visudo"
fi

if [ -n "$VISUDO_BIN" ]; then
  if [ -z "$ROOT_DIR" ]; then
    VISUDO_OK=0
    "$VISUDO_BIN" -cf "$TMP_SUDO" >/dev/null || VISUDO_OK=$?
  else
    VISUDO_OK=0
    "$VISUDO_BIN" -cf - < "$TMP_SUDO" >/dev/null || VISUDO_OK=$?
  fi
  if [ "$VISUDO_OK" -ne 0 ]; then
    rm -f "$TMP_SUDO"
    echo "visudo rejected hec-deploy.sudoers" >&2
    exit 1
  fi
elif [ -z "$ROOT_DIR" ]; then
  rm -f "$TMP_SUDO"
  echo "visudo not found on host; refusing to install sudoers rule unchecked" >&2
  exit 1
fi
mv -f "$TMP_SUDO" "$SUDOERS_DIR/hec-deploy"

# Move /opt/hec-supabase/code (when still a real directory) once into /opt/hec-supabase/releases/<commit>
# and replace /opt/hec-supabase/code with a symlink. Files outside code (nginx.conf, bin, functions) stay in place.
if [ -d "$OPT_DIR/code" ] && [ ! -L "$OPT_DIR/code" ]; then
  CODE_SHA="$(git -C "$OPT_DIR/code" rev-parse HEAD 2>/dev/null | tr -d '\r\n' || true)"
  if ! printf '%s' "$CODE_SHA" | grep -qE '^[0-9a-f]{40}$'; then
    echo "Could not resolve 40-hex commit SHA from $OPT_DIR/code" >&2
    exit 1
  fi
  mkdir -p "$OPT_DIR/releases"
  chmod 0755 "$OPT_DIR" "$OPT_DIR/releases"
  if [ ! -e "$OPT_DIR/releases/$CODE_SHA" ]; then
    mv "$OPT_DIR/code" "$OPT_DIR/releases/$CODE_SHA"
  else
    rm -rf "$OPT_DIR/code"
  fi
  chmod 0755 "$OPT_DIR/releases/$CODE_SHA"
  (cd "$OPT_DIR" && ln -sfn "releases/$CODE_SHA" code)
  if [ ! -s "$OPT_DIR/live-commit" ]; then
    printf '%s\n' "$CODE_SHA" > "$OPT_DIR/live-commit"
    chmod 0644 "$OPT_DIR/live-commit"
  fi
fi

if [ -z "$ROOT_DIR" ]; then
  if ! id -u "$DEPLOY_USER" >/dev/null 2>&1; then
    useradd --system --create-home --home-dir "/home/$DEPLOY_USER" --shell /bin/sh "$DEPLOY_USER"
  fi
  passwd -l "$DEPLOY_USER" >/dev/null 2>&1 || true
  HOME_DIR="$(getent passwd "$DEPLOY_USER" | cut -d: -f6)"
else
  HOME_DIR="${ROOT_DIR}/home/$DEPLOY_USER"
  mkdir -p "$HOME_DIR"
fi

SSH_DIR="$HOME_DIR/.ssh"
mkdir -p "$SSH_DIR"
chmod 0700 "$SSH_DIR"

if [ -n "$PUBKEY" ]; then
  CLEAN_KEY="$(printf '%s' "$PUBKEY" | tr -d '\r\n')"
  if ! printf '%s\n' "$CLEAN_KEY" | grep -qE '^(ssh-ed25519|ecdsa-sha2-nistp(256|384|521)|sk-ssh-ed25519@openssh\.com|ssh-rsa) [A-Za-z0-9+/=]+'; then
    echo "Refusing invalid SSH public key format" >&2
    exit 1
  fi
  KEY_OPTS='command="/usr/local/sbin/hec-deploy-gate",no-port-forwarding,no-X11-forwarding,no-agent-forwarding,no-pty,no-user-rc'
  TMP_KEYS="$(mktemp "$SSH_DIR/.authorized_keys.XXXXXX")"
  printf '%s %s\n' "$KEY_OPTS" "$CLEAN_KEY" > "$TMP_KEYS"
  chmod 0600 "$TMP_KEYS"
  mv -f "$TMP_KEYS" "$SSH_DIR/authorized_keys"
fi

if [ -z "$ROOT_DIR" ]; then
  chown -R "$DEPLOY_USER:$DEPLOY_USER" "$SSH_DIR"
fi

echo "Installed hec-deploy-gate and sudoers rule cleanly."

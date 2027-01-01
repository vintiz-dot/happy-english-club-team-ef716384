#!/usr/bin/env python3
"""Fetch the server's keys from Bitwarden (project hec-app, machine account hec-server, read only).

    vault_sync.py --token       read the access token from stdin, try it, keep it, and fetch the keys
    vault_sync.py               fetch again

Writes /etc/hec-supabase/vault.env (root only), which setup_hec_supabase.py and the edge functions read. Prints names,
never a value. If Bitwarden does not answer, or an answer looks wrong, the file from last time stays as it is.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
import urllib.request
import zipfile
from pathlib import Path

import setup_hec_supabase as hec

VERSION = "2.1.0"
URL = (f"https://github.com/bitwarden/sdk-sm/releases/download/bws-v{VERSION}/"
       f"bws-aarch64-unknown-linux-gnu-{VERSION}.zip")
SHA256 = "18253757286e119d450133a87eb463bf8c1ce418ce24c834f4f250d60cba6f9e"
SERVERS = ("https://vault.bitwarden.com", "https://vault.bitwarden.eu")
NEEDED = ("SUPABASE_JWT_SECRET", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "HEC_FILES_SERVER_KEY")


class Stop(Exception):
    """A failure whose words are safe to print."""


def program() -> Path:
    bws = hec.OPT / "bin" / f"bws-{VERSION}"
    if bws.exists():
        return bws
    bws.parent.mkdir(parents=True, exist_ok=True)
    data = urllib.request.urlopen(URL, timeout=120).read()
    if hashlib.sha256(data).hexdigest() != SHA256:
        raise Stop("the download is not the file Bitwarden published")
    with tempfile.TemporaryDirectory() as td:
        (Path(td) / "b.zip").write_bytes(data)
        with zipfile.ZipFile(Path(td) / "b.zip") as z:
            raw = z.read("bws")
    bws.write_bytes(raw)
    bws.chmod(0o700)
    return bws


def ask(token: str, *args: str) -> list[dict]:
    for server in SERVERS:
        r = subprocess.run([str(program()), "--server-url", server, "--color", "no", *args], capture_output=True, timeout=60,
                           env={"PATH": "/usr/bin:/bin", "HOME": "/root", "BWS_ACCESS_TOKEN": token})
        if r.returncode == 0:
            return json.loads(r.stdout or b"[]")
    raise Stop("Bitwarden did not accept the access token, or did not answer")


def as_env(secrets: list[dict]) -> str:
    """NAME=value lines. A value on several lines (a Google file) is JSON, written on one line."""
    out: dict[str, str] = {}
    for s in secrets:
        name, value = str(s.get("key", "")), str(s.get("value", "")).strip()
        if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", name) or not value:
            raise Stop("a key in Bitwarden has a name or a value that cannot be used")
        if name in out and out[name] != value:
            raise Stop(f"{name} is in Bitwarden twice with different values")
        if "\n" in value or "\r" in value:
            try:
                value = json.dumps(json.loads(value), separators=(",", ":"))
            except ValueError:
                raise Stop(f"{name} has several lines and is not JSON") from None
        out[name] = value
    missing = [n for n in NEEDED if n not in out]
    if missing:
        raise Stop("missing in Bitwarden's hec-app: " + ", ".join(missing))
    return "".join(f"{k}={v}\n" for k, v in sorted(out.items()))


def main(argv: list[str]) -> int:
    kept = hec.ETC / "bws-token"
    try:
        token = sys.stdin.readline().strip() if "--token" in argv else kept.read_text(encoding="utf-8").strip()
        if not token:
            raise Stop("no access token was given")
        projects = [p for p in ask(token, "project", "list") if p.get("name") == "hec-app"]
        if len(projects) != 1:
            raise Stop("this access token cannot see the project hec-app")
        text = as_env(ask(token, "secret", "list", projects[0]["id"]))
    except FileNotFoundError:
        print("The server has no Bitwarden access token yet.")
        return 1
    except Stop as e:
        print(f"Stopped: {e}. Nothing was changed.")
        return 1
    except Exception as e:  # noqa: BLE001: its own words could hold a value
        print(f"Stopped ({type(e).__name__}). Nothing was changed.")
        return 1
    if "--token" in argv:
        hec.write_secret_file(kept, token + "\n")
    hec.write_secret_file(hec.VAULT_ENV, text)
    print("Keys on the server now: " + ", ".join(line.split("=", 1)[0] for line in text.splitlines()))
    return 0


if __name__ == "__main__":
    os.umask(0o077)
    sys.exit(main(sys.argv[1:]))

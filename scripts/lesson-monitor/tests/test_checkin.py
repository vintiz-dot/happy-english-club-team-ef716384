"""The lesson server's check-in for Admin > Fix it (checkin.py, 8 Dec 2026)."""
from __future__ import annotations

import pytest

import checkin

_real_vitals = checkin.vitals


@pytest.fixture(autouse=True)
def no_vitals(monkeypatch):
    """This machine's own figures (detail.vm, 9 Dec 2026) are left out unless a test asks for them."""
    monkeypatch.setattr(checkin, "vitals", lambda: {})


class FakeApi:
    def __init__(self, fail=None):
        self.calls, self.fail = [], fail

    def rpc(self, fn, args=None):
        if self.fail:
            raise self.fail
        self.calls.append((fn, args))
        return None


class Clock:
    def __init__(self):
        self.t = 1000.0

    def __call__(self):
        return self.t


def test_sends_the_state_the_version_and_when_this_run_began(monkeypatch):
    monkeypatch.setattr(checkin, "code_version", lambda root=None: "abc123 2026-12-08T01:00:00+00:00")
    monkeypatch.setattr(checkin, "code_hash", lambda root=None: None)
    api = FakeApi()
    c = checkin.Checkin(api, log=lambda m: None, clock=Clock())
    assert c.send("working", {"doing": "lesson", "recording": "r1"}) is True
    fn, args = api.calls[0]
    assert fn == "ops_server_checkin"
    assert args["p_server"] == "lesson-monitor" and args["p_state"] == "working"
    assert args["p_version"] == "abc123 2026-12-08T01:00:00+00:00"
    assert args["p_detail"] == {"doing": "lesson", "recording": "r1"}
    assert args["p_started_at"].startswith("20")


def test_the_same_state_at_most_once_a_minute_a_new_one_at_once():
    clock = Clock()
    api = FakeApi()
    c = checkin.Checkin(api, log=lambda m: None, clock=clock)
    assert c.send("idle") is True
    clock.t += 30
    assert c.send("idle") is False
    assert c.send("working", {"doing": "lark"}) is True
    clock.t += 61
    assert c.send("working", {"doing": "lark"}) is True
    assert [a["p_state"] for _, a in api.calls] == ["idle", "working", "working"]


def test_an_error_never_stops_the_work_and_is_said_once():
    said = []
    c = checkin.Checkin(FakeApi(fail=RuntimeError("no such function")), log=said.append, clock=Clock())
    assert c.send("idle") is False
    assert c.send("working") is False
    assert said == ["checkin: not sent error_runtimeerror (said once)"]
    c.api = FakeApi()
    assert c.send("idle") is True
    assert said[-1] == "checkin: sent again"


def test_code_version_from_the_archive_stamp(tmp_path):
    (tmp_path / "CODE_VERSION").write_text("0123abcd 2026-12-08T01:02:03+07:00\n")
    assert checkin.code_version(tmp_path) == "0123abcd 2026-12-08T01:02:03+07:00"


def test_code_version_from_a_checkout_when_the_stamp_is_not_filled_in(tmp_path):
    code = tmp_path / "scripts" / "lesson-monitor"
    code.mkdir(parents=True)
    (code / "CODE_VERSION").write_text("$Format:%H %cI$\n")
    git = tmp_path / ".git"
    (git / "refs" / "heads").mkdir(parents=True)
    (git / "HEAD").write_text("ref: refs/heads/main\n")
    (git / "refs" / "heads" / "main").write_text("f" * 40 + "\n")
    assert checkin.code_version(code) == "f" * 40
    (git / "refs" / "heads" / "main").unlink()
    (git / "packed-refs").write_text("# pack-refs\n" + "e" * 40 + " refs/heads/main\n")
    assert checkin.code_version(code) == "e" * 40
    (git / "HEAD").write_text("d" * 40 + "\n")
    assert checkin.code_version(code) == "d" * 40


def test_no_version_anywhere(tmp_path):
    assert checkin.code_version(tmp_path / "a" / "b" / "c" / "d" / "e") is None


def _tree(tmp_path, files):
    for rel, text in files.items():
        p = tmp_path / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(text.encode("utf-8"))
    return tmp_path / "scripts" / "lesson-monitor"


def test_code_hash_is_the_fingerprint_of_the_running_files_only(tmp_path):
    root = _tree(tmp_path, {
        "scripts/lesson-monitor/nightly.py": "print(1)\n",
        "scripts/lesson-monitor/server/setup.sh": "echo hi\n",
        "scripts/lesson-eval/common.py": "X = 1\n",
    })
    h = checkin.code_hash(root)
    assert h is not None and len(h) == 12 and all(c in "0123456789abcdef" for c in h)
    # What does not run changes nothing: tests, notes, caches, hidden folders, the version stamp.
    _tree(tmp_path, {
        "scripts/lesson-monitor/tests/test_x.py": "assert 1\n",
        "scripts/lesson-monitor/README.md": "notes\n",
        "scripts/lesson-monitor/__pycache__/nightly.cpython-312.pyc": "x",
        "scripts/lesson-monitor/.pytest_cache/v/cache/nodeids": "[]",
        "scripts/lesson-monitor/CODE_VERSION": "abc 2026-12-08T01:00:00+00:00\n",
    })
    assert checkin.code_hash(root) == h
    # A Windows copy of the same files is the same code.
    (root / "nightly.py").write_bytes(b"print(1)\r\n")
    assert checkin.code_hash(root) == h
    # Any change to the code changes it.
    (root / "nightly.py").write_bytes(b"print(2)\n")
    assert checkin.code_hash(root) != h


def test_code_hash_known_value(tmp_path):
    # The same lines scripts/code-hash.mjs hashes: "<path>\0<sha256>\n", sorted by path (scripts/codeHash.test.ts
    # checks the two agree on the real code).
    import hashlib
    root = _tree(tmp_path, {"scripts/lesson-monitor/a.py": "a\n", "scripts/lesson-eval/common.py": "c\n"})
    lines = "".join(f"{p}\0{hashlib.sha256(t).hexdigest()}\n" for p, t in [
        ("scripts/lesson-eval/common.py", b"c\n"), ("scripts/lesson-monitor/a.py", b"a\n")])
    assert checkin.code_hash(root) == hashlib.sha256(lines.encode()).hexdigest()[:12]


def test_code_hash_none_when_nothing_is_there(tmp_path):
    assert checkin.code_hash(tmp_path / "scripts" / "lesson-monitor") is None


def test_the_check_in_carries_the_fingerprint(monkeypatch):
    monkeypatch.setattr(checkin, "code_hash", lambda root=None: "0123456789ab")
    api = FakeApi()
    c = checkin.Checkin(api, log=lambda m: None, clock=Clock())
    c.send("working", {"doing": "lark"})
    c.send("idle")
    assert [a["p_detail"] for _, a in api.calls] == [{"doing": "lark", "code": "0123456789ab"}, {"code": "0123456789ab"}]


def test_no_fingerprint_no_key(monkeypatch):
    monkeypatch.setattr(checkin, "code_hash", lambda root=None: None)
    api = FakeApi()
    checkin.Checkin(api, log=lambda m: None, clock=Clock()).send("idle")
    assert api.calls[0][1]["p_detail"] == {}


# --- Admin > Control center (9 Dec 2026): this machine's figures and the control helper ----------------------------

def test_vitals_reads_this_machines_figures_small_and_rounded(tmp_path):
    proc = tmp_path / "proc"
    proc.mkdir()
    (proc / "loadavg").write_text("0.4267 0.30 0.25 1/300 4242\n")
    (proc / "meminfo").write_text("MemTotal:       24576000 kB\nMemFree:  1000 kB\nMemAvailable:   20480000 kB\n"
                                  "SwapTotal:       2097152 kB\nSwapFree:        1048576 kB\n")
    (proc / "uptime").write_text("86400.55 300000.00\n")
    v = _real_vitals(proc, str(tmp_path))
    assert v["load"] == 0.43 and v["cores"] >= 1
    assert v["mem_mb"] == 24000 and v["mem_free_mb"] == 20000 and v["swap_mb"] == 1024
    assert v["up_s"] == 86400
    assert v["disk_gb"] > 0 and 0 <= v["disk_free_gb"] <= v["disk_gb"]
    assert len(repr(v)) < 200  # the check-in's detail must stay a small object (2 KB, 20261208160000)


def test_vitals_leaves_out_what_it_cannot_read(tmp_path):
    v = _real_vitals(tmp_path / "nowhere", str(tmp_path / "nowhere"))
    assert set(v) <= {"cores"}


def test_the_check_in_carries_the_figures_and_the_helper_but_reads_them_at_most_every_two_minutes(monkeypatch):
    reads = []
    monkeypatch.setattr(checkin, "code_hash", lambda root=None: None)
    monkeypatch.setattr(checkin, "vitals", lambda: reads.append(1) or {"load": 0.5, "cores": 4})
    monkeypatch.setattr(checkin, "_control_ready", lambda: True)
    clock, api = Clock(), FakeApi()
    c = checkin.Checkin(api, log=lambda m: None, clock=clock)
    assert c.send("idle") is True
    assert api.calls[0][1]["p_detail"] == {"control": True, "vm": {"load": 0.5, "cores": 4}}
    clock.t += 61
    assert c.send("working", {"doing": "lesson"}) is True
    assert len(reads) == 1
    clock.t += checkin.VITALS_EVERY_S
    assert c.send("idle") is True
    assert len(reads) == 2


def test_no_helper_no_control_flag_and_a_failing_read_never_stops_the_check_in(monkeypatch):
    monkeypatch.setattr(checkin, "code_hash", lambda root=None: None)
    monkeypatch.setattr(checkin, "_control_ready", lambda: False)

    def broken():
        raise RuntimeError("no /proc")
    monkeypatch.setattr(checkin, "vitals", broken)
    api = FakeApi()
    assert checkin.Checkin(api, log=lambda m: None, clock=Clock()).send("idle") is True
    assert api.calls[0][1]["p_detail"] == {}

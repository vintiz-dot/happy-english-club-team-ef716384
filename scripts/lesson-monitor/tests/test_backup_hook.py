"""The lesson monitor sends the nightly backup this server made to Cloudflare and writes it down (backup_hook.py)."""
from __future__ import annotations

import hashlib
import json
import os

import backup_hook
import supa

DAY = "2026-12-11"
DATA = b"x" * 5000
SHA = hashlib.sha256(DATA).hexdigest()


class FakeApi:
    def __init__(self, store_fail=None, note_fail=None, test_fail=None, test_row=7):
        self.stored, self.notes, self.tests, self.order = [], [], [], []
        self.store_fail, self.note_fail = store_fail, note_fail
        self.test_fail, self.test_row = test_fail, test_row  # ops_backup_retest_note: its refusal, the row it answers

    def store_backup(self, key, data, sha):
        if self.store_fail:
            raise self.store_fail
        self.stored.append((key, len(data), sha))
        return {"stored": True}

    def rpc(self, fn, args=None):
        if fn == "ops_backup_retest_note":  # a by-hand test's result (12 Dec 2026)
            if self.test_fail:
                raise self.test_fail
            self.tests.append(args)
            self.order.append(fn)
            return self.test_row
        if self.note_fail:
            raise self.note_fail
        assert fn == "ops_backup_note"
        self.notes.append(args)
        self.order.append(fn)
        return 1


def hand(d, day=DAY, **info):
    d.mkdir(exist_ok=True)
    if info.get("ok", True) and "no_file" not in info:
        (d / f"{day}.tar.gz").write_bytes(DATA)
    info.pop("no_file", None)
    body = {"day": day, "ok": True, "bytes": len(DATA), "sha256": SHA, "monthly": False}
    body.update(info)
    (d / f"{day}.json").write_text(json.dumps(body))


def logs():
    out = []
    return out, out.append


def test_a_good_night_is_sent_then_written_down_then_cleared(tmp_path):
    d = tmp_path / "backup"
    hand(d)
    api = FakeApi()
    said, log = logs()
    backup_hook.look(api, log, d)
    assert api.stored == [(f"daily/{DAY}.tar.gz", len(DATA), SHA)]
    assert api.notes == [{"p_ok": True, "p_bytes": len(DATA), "p_key": f"daily/{DAY}.tar.gz", "p_error": None}]
    assert list(d.iterdir()) == []
    assert any("stored in Cloudflare" in s for s in said)


def test_the_first_of_the_month_also_goes_to_monthly(tmp_path):
    d = tmp_path / "backup"
    hand(d, day="2027-01-01", monthly=True)
    api = FakeApi()
    backup_hook.look(api, lambda m: None, d)
    assert [k for k, _, _ in api.stored] == ["daily/2027-01-01.tar.gz", "monthly/2027-01.tar.gz"]
    assert api.notes[0]["p_key"] == "daily/2027-01-01.tar.gz"


def test_a_failed_night_is_written_down_with_its_reason(tmp_path):
    d = tmp_path / "backup"
    hand(d, ok=False, error="Could not read the data: timeout (tried 3 times)")
    api = FakeApi()
    backup_hook.look(api, lambda m: None, d)
    assert api.stored == []
    assert api.notes == [{"p_ok": False, "p_bytes": None, "p_key": None,
                          "p_error": "Could not read the data: timeout (tried 3 times)"}]
    assert list(d.iterdir()) == []


def test_cloudflare_not_answering_keeps_it_for_the_next_look(tmp_path):
    d = tmp_path / "backup"
    hand(d)
    api = FakeApi(store_fail=supa.ApiError(503, "busy"))
    backup_hook.look(api, lambda m: None, d)
    assert api.notes == [] and (d / f"{DAY}.tar.gz").exists() and (d / f"{DAY}.json").exists()
    api.store_fail = None
    backup_hook.look(api, lambda m: None, d)
    assert len(api.stored) == 1 and api.notes[0]["p_ok"] is True
    assert list(d.iterdir()) == []


def test_after_twelve_hours_unsent_the_night_is_written_down_as_failed(tmp_path):
    d = tmp_path / "backup"
    hand(d)
    old = (d / f"{DAY}.json").stat().st_mtime
    api = FakeApi(store_fail=supa.ApiError(403, "Only the lesson server stores backups"))
    backup_hook.look(api, lambda m: None, d, now=lambda: old + backup_hook.GIVE_UP_S + 1)
    assert api.notes[0]["p_ok"] is False
    assert "Only the lesson server stores backups" in api.notes[0]["p_error"]
    assert "A copy stays on the server" in api.notes[0]["p_error"]
    assert list(d.iterdir()) == []


def test_sent_but_not_written_down_is_not_sent_again(tmp_path):
    d = tmp_path / "backup"
    hand(d)
    api = FakeApi(note_fail=supa.ApiError(503, "database restarting"))
    backup_hook.look(api, lambda m: None, d)
    assert len(api.stored) == 1 and (d / f"{DAY}.stored").exists() and not (d / f"{DAY}.tar.gz").exists()
    api.note_fail = None
    backup_hook.look(api, lambda m: None, d)
    assert len(api.stored) == 1, "not sent twice"
    assert api.notes[0]["p_ok"] is True
    assert list(d.iterdir()) == []


def test_a_damaged_file_is_never_sent(tmp_path):
    d = tmp_path / "backup"
    hand(d, sha256="0" * 64)
    api = FakeApi()
    backup_hook.look(api, lambda m: None, d)
    assert api.stored == []
    assert api.notes[0]["p_ok"] is False and "damaged" in api.notes[0]["p_error"]


def test_links_and_strange_names_are_left_alone(tmp_path):
    d = tmp_path / "backup"
    d.mkdir()
    secret = tmp_path / "secret.json"
    secret.write_text(json.dumps({"ok": False, "error": "x"}))
    os.symlink(secret, d / f"{DAY}.json")
    (d / "notes.json").write_text("{}")
    api = FakeApi()
    backup_hook.look(api, lambda m: None, d)
    assert api.notes == [] and api.stored == []
    assert secret.exists()


def test_no_folder_on_the_laptop_does_nothing(tmp_path):
    api = FakeApi()
    backup_hook.look(api, lambda m: None, tmp_path / "missing")
    assert api.notes == []


def test_errors_never_reach_the_lesson_work(tmp_path):
    d = tmp_path / "backup"
    hand(d, ok=False, error="x")
    said, log = logs()
    backup_hook.look(FakeApi(note_fail=RuntimeError("boom")), log, d)
    assert (d / f"{DAY}.json").exists(), "kept for the next look"


def test_store_backup_puts_the_file_to_the_worker_with_its_checksum(monkeypatch):
    calls = []

    def transport(method, url, headers, body, timeout=120):
        calls.append((method, url, headers, body, timeout))
        return 200, json.dumps({"stored": True, "size": len(body)}).encode()

    s = supa.Session("https://x.supabase.co", "pub", transport=transport)
    s._token, s._exp = "tok", 9e18
    monkeypatch.setenv("HEC_FILES_URL", "https://files.example")
    out = supa.Api(s).store_backup("daily/2026-12-11.tar.gz", DATA, SHA)
    assert out["stored"] is True
    method, url, headers, body, timeout = calls[0]
    assert method == "PUT" and url == f"https://files.example/v1/backup?key=daily/2026-12-11.tar.gz&sha256={SHA}"
    assert headers["Authorization"] == "Bearer tok" and headers["Content-Length"] == str(len(DATA))
    assert body == DATA and timeout == 600


# --- a test of last night's copy asked by hand (retest-<day>.json; owner, 12 Dec 2026) ---------------------------

RESTORE = {"ok": True, "tables": 295, "rows": 64741, "retest": True, "tested_at": "2026-12-12T02:10:00+00:00",
           "drill": {"ok": True, "took_s": 48, "steps": [{"k": "sign_in", "ok": True}]}}
NO_FUNCTION = "Could not find the function public.ops_backup_retest_note(p_restore) in the schema cache"


def hand_test(d, day=DAY, body=None):
    d.mkdir(exist_ok=True)
    f = d / f"retest-{day}.json"
    f.write_text(json.dumps({"day": day, "retest": True, "restore": RESTORE} if body is None else body))
    return f


def test_a_tests_result_is_written_down_and_cleared_and_nothing_is_sent(tmp_path):
    d = tmp_path / "backup"
    hand_test(d)
    api = FakeApi()
    said, log = logs()
    backup_hook.look(api, log, d)
    assert api.tests == [{"p_restore": RESTORE}]
    assert api.stored == [] and api.notes == [], "a test has no file to send and writes no new backup row"
    assert list(d.iterdir()) == []
    assert said == [f"backup: the test of {DAY}'s copy passed; written down for Fix it"]


def test_a_failed_tests_result_is_written_down_as_it_is(tmp_path):
    d = tmp_path / "backup"
    failed = {"ok": False, "problems": ["the documented restore stops at: ERROR"], "drill": {"ok": False, "steps": []}}
    hand_test(d, body={"day": DAY, "retest": True, "restore": failed})
    api = FakeApi()
    said, log = logs()
    backup_hook.look(api, log, d)
    assert api.tests == [{"p_restore": failed}] and list(d.iterdir()) == []
    assert said == [f"backup: the test of {DAY}'s copy FAILED; written down for Fix it"]


def test_a_database_without_the_function_yet_drops_the_result_and_says_so_once(tmp_path, monkeypatch):
    monkeypatch.setattr(backup_hook, "_SAID", set())
    d = tmp_path / "backup"
    # PostgREST's answer for a function that is not there: a 404 that names it. Either sign is enough (as _note).
    for day, refusal in (("2026-12-10", supa.ApiError(404, NO_FUNCTION)),
                         ("2026-12-11", supa.ApiError(404, "Not Found")),
                         ("2026-12-12", supa.ApiError(400, "function public.ops_backup_retest_note(jsonb) does not exist"))):
        hand_test(d, day)
        api = FakeApi(test_fail=refusal)
        said, log = logs()
        backup_hook.look(api, log, d)
        assert list(d.iterdir()) == [], day
        assert api.tests == [] and api.stored == [] and api.notes == []
        assert len(said) == (1 if day == "2026-12-10" else 0), "said once, not at every test"
        if said:
            assert "does not take a test's result yet" in said[0] and "(said once)" in said[0]


def test_a_database_not_answering_keeps_the_result_for_the_next_look(tmp_path, monkeypatch):
    monkeypatch.setattr(backup_hook, "_SAID", set())
    d = tmp_path / "backup"
    f = hand_test(d)
    api = FakeApi(test_fail=supa.ApiError(503, "database restarting"))
    said, log = logs()
    backup_hook.look(api, log, d)
    backup_hook.look(api, log, d)
    assert f.exists() and api.tests == []
    assert len(said) == 1 and "not written down yet (ApiError:503)" in said[0]
    api.test_fail = None
    backup_hook.look(api, log, d)
    assert api.tests == [{"p_restore": RESTORE}] and list(d.iterdir()) == []


def test_a_refusal_that_is_not_about_the_function_also_waits(tmp_path):
    d = tmp_path / "backup"
    f = hand_test(d)
    api = FakeApi(test_fail=supa.ApiError(403, "Only the lesson server writes down a backup"))
    backup_hook.look(api, lambda m: None, d)
    assert f.exists() and api.tests == []


def test_after_twelve_hours_an_unwritten_result_is_dropped_and_nothing_is_written(tmp_path):
    d = tmp_path / "backup"
    f = hand_test(d)
    old = f.stat().st_mtime
    api = FakeApi(test_fail=supa.ApiError(503, "database restarting"))
    said, log = logs()
    backup_hook.look(api, log, d, now=lambda: old + backup_hook.GIVE_UP_S - 60)
    assert f.exists(), "still inside the twelve hours"
    backup_hook.look(api, log, d, now=lambda: old + backup_hook.GIVE_UP_S + 1)
    assert list(d.iterdir()) == []
    assert api.tests == [] and api.notes == [] and api.stored == []
    assert any("could not be written down for 12 hours (ApiError:503); dropped" in s for s in said)


def test_what_is_not_a_tests_result_is_dropped_without_asking_the_database(tmp_path, monkeypatch):
    monkeypatch.setattr(backup_hook, "_SAID", set())
    d = tmp_path / "backup"
    d.mkdir()
    for i, junk in enumerate(["{not json", json.dumps([1, 2]), json.dumps("text"), json.dumps({"day": DAY, "retest": True}),
                              json.dumps({"day": DAY, "retest": True, "restore": "passed"}),
                              json.dumps({"day": DAY, "retest": True, "restore": [1]}), ""]):
        (d / f"retest-2026-12-{i + 1:02d}.json").write_text(junk)
    (d / "retest-2026-12-20.json").write_bytes(b"\xff\xfe not text")
    api = FakeApi()
    said, log = logs()
    backup_hook.look(api, log, d)
    assert api.tests == [] and api.notes == [] and api.stored == []
    assert list(d.iterdir()) == []
    assert len(said) == 8 and all("unreadable; dropped" in s for s in said)


def test_a_test_with_no_good_backup_to_go_on_is_dropped_and_said(tmp_path):
    d = tmp_path / "backup"
    hand_test(d)
    api = FakeApi(test_row=None)  # the function's answer when no good backup is written down yet
    said, log = logs()
    backup_hook.look(api, log, d)
    assert api.tests == [{"p_restore": RESTORE}] and list(d.iterdir()) == []
    assert said == [f"backup: the test of {DAY}'s copy passed, but the database had no good backup's row to put it on; dropped"]


def test_a_test_and_a_night_are_never_taken_for_each_other(tmp_path):
    d = tmp_path / "backup"
    hand(d, day="2026-12-10", restore={"ok": True, "tables": 295})  # a night's hand-over that carries its own test
    hand_test(d, day="2026-12-11")
    api = FakeApi()
    backup_hook.look(api, lambda m: None, d)
    # The night: sent to Cloudflare and written down with the 5-argument note. The test: its own function, no file.
    assert api.stored == [("daily/2026-12-10.tar.gz", len(DATA), SHA)]
    assert api.notes == [{"p_ok": True, "p_bytes": len(DATA), "p_key": "daily/2026-12-10.tar.gz", "p_error": None,
                          "p_restore": {"ok": True, "tables": 295}}]
    assert api.tests == [{"p_restore": RESTORE}]
    assert api.order == ["ops_backup_note", "ops_backup_retest_note"]
    assert list(d.iterdir()) == []
    # The two names never match each other's pattern, with or without a day in them.
    assert backup_hook._DAY.match("retest-2026-12-11.json") is None
    assert backup_hook._RETEST.match("2026-12-11.json") is None
    assert backup_hook._RETEST.match("retest-2026-12-11.json").group(1) == "2026-12-11"


def test_a_tests_result_under_a_nights_name_is_never_written_down_as_a_failed_night(tmp_path, monkeypatch):
    monkeypatch.setattr(backup_hook, "_SAID", set())
    d = tmp_path / "backup"
    d.mkdir()
    (d / f"{DAY}.json").write_text(json.dumps({"day": DAY, "retest": True, "restore": RESTORE}))  # no "ok" in it
    (d / f"{DAY}.tar.gz").write_bytes(DATA)  # a night's copy still waiting for its own hand-over
    api = FakeApi()
    said, log = logs()
    backup_hook.look(api, log, d)
    assert api.notes == [] and api.tests == [] and api.stored == [], "no failed night, nothing sent"
    assert [f.name for f in d.iterdir()] == [f"{DAY}.tar.gz"], "the night's copy is left for its own hand-over"
    assert len(said) == 1 and "test's result under a night's name" in said[0]
    # The night's real hand-over arrives: handled as any night.
    hand(d)
    backup_hook.look(api, log, d)
    assert api.notes[0]["p_ok"] is True and list(d.iterdir()) == []


def test_a_nights_hand_over_under_a_tests_name_sends_no_file_and_writes_no_night(tmp_path):
    d = tmp_path / "backup"
    night = {"day": DAY, "ok": True, "bytes": len(DATA), "sha256": SHA, "monthly": True, "restore": {"ok": True, "tables": 295}}
    hand_test(d, body=night)
    (d / f"retest-{DAY}.tar.gz").write_bytes(DATA)
    api = FakeApi()
    backup_hook.look(api, lambda m: None, d)
    assert api.stored == [] and api.notes == [], "never sent to Cloudflare, never a new backup row"
    assert api.tests == [{"p_restore": {"ok": True, "tables": 295}}]
    assert [f.name for f in d.iterdir()] == [f"retest-{DAY}.tar.gz"]


def test_a_nights_test_waits_until_that_night_is_written_down(tmp_path):
    d = tmp_path / "backup"
    hand(d)                # tonight's copy: made, not yet in Cloudflare
    f = hand_test(d)       # and a test of that same copy, asked right after
    api = FakeApi(store_fail=supa.ApiError(503, "busy"))
    backup_hook.look(api, lambda m: None, d)
    assert api.tests == [] and f.exists(), "not put on the night before's row"
    api.store_fail = None
    backup_hook.look(api, lambda m: None, d)
    assert api.order == ["ops_backup_note", "ops_backup_retest_note"]
    assert list(d.iterdir()) == []


def test_another_nights_waiting_hand_over_does_not_hold_a_test(tmp_path):
    d = tmp_path / "backup"
    hand(d, day="2026-12-10")
    hand_test(d, day="2026-12-11")
    api = FakeApi(store_fail=supa.ApiError(503, "busy"))
    backup_hook.look(api, lambda m: None, d)
    assert api.tests == [{"p_restore": RESTORE}]
    assert sorted(p.name for p in d.iterdir()) == ["2026-12-10.json", "2026-12-10.tar.gz"]


def test_a_night_that_cannot_be_written_down_holds_only_its_own_test(tmp_path, monkeypatch):
    monkeypatch.setattr(backup_hook, "_SAID", set())
    d = tmp_path / "backup"
    hand(d, day="2026-12-10", ok=False, error="x")  # its note is refused at every look, so its file stays
    own, other = hand_test(d, day="2026-12-10"), hand_test(d, day="2026-12-11")
    api = FakeApi(note_fail=RuntimeError("boom"))
    said, log = logs()
    backup_hook.look(api, log, d)
    backup_hook.look(api, log, d)
    assert api.tests == [{"p_restore": RESTORE}], "the other night's test is written down, once"
    assert own.exists() and not other.exists() and (d / "2026-12-10.json").exists()
    assert [s for s in said if "look failed" in s] == ["backup: look failed error_runtimeerror: (said once)"]


def test_test_links_and_near_names_are_left_alone(tmp_path):
    d = tmp_path / "backup"
    d.mkdir()
    secret = tmp_path / "secret.json"
    secret.write_text(json.dumps({"day": DAY, "retest": True, "restore": RESTORE}))
    os.symlink(secret, d / f"retest-{DAY}.json")
    near = ("retest-20261211.json", f"retest-{DAY}.json.tmp", f"xretest-{DAY}.json", f".hand.retest-{DAY}.json",
            "retest-.json", f"retest-{DAY}.tar.gz", f"retest-{DAY}-2.json")
    for name in near:
        (d / name).write_text(json.dumps({"day": DAY, "retest": True, "restore": RESTORE}))
    api = FakeApi()
    backup_hook.look(api, lambda m: None, d)
    assert api.tests == [] and api.notes == [] and api.stored == []
    assert secret.exists() and (d / f"retest-{DAY}.json").is_symlink()
    assert sorted(f.name for f in d.iterdir()) == sorted(near + (f"retest-{DAY}.json",))


def test_a_link_named_like_the_nights_hand_over_does_not_hold_its_test(tmp_path):
    d = tmp_path / "backup"
    hand_test(d)
    elsewhere = tmp_path / "elsewhere.json"
    elsewhere.write_text("{}")
    os.symlink(elsewhere, d / f"{DAY}.json")  # never handled as a night (a link), so it must not hold the test either
    api = FakeApi()
    backup_hook.look(api, lambda m: None, d)
    assert api.tests == [{"p_restore": RESTORE}] and api.notes == []
    assert not (d / f"retest-{DAY}.json").exists() and elsewhere.exists()


def test_a_tests_result_never_reaches_the_lesson_work_as_an_error(tmp_path):
    d = tmp_path / "backup"
    f = hand_test(d)
    for boom in (RuntimeError("boom"), ConnectionError("down"), TimeoutError("slow"), ValueError("not json")):
        backup_hook.look(FakeApi(test_fail=boom), lambda m: None, d)  # must not raise
        assert f.exists(), "kept for the next look"
    assert backup_hook.retest(FakeApi(test_fail=RuntimeError("boom")), lambda m: None, d, DAY) == "waiting"

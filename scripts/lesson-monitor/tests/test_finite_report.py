"""A NaN anywhere in a report used to make the database refuse the whole body (28 Nov 2026 pilot)."""
import json
import math

import numpy as np

import nightly


def test_nan_and_inf_become_none_and_are_named_without_child_ids():
    kid = "3d02c1d3-a592-4f41-b431-4b67cdb4b6fb"
    body = {"lines": [{"t": 1.0, "e": float("nan")}], "mics": {"children_s": {kid: float("inf")}, "ok": 2.5,
            "levels": [1.0, np.float64("nan"), -math.inf]}}
    bad = nightly.finite_numbers(body)
    assert body["lines"][0]["e"] is None and body["mics"]["children_s"][kid] is None
    assert body["mics"]["levels"] == [1.0, None, None] and body["mics"]["ok"] == 2.5
    assert "lines[].e" in bad and "mics.children_s.*" in bad and "mics.levels[]" in bad
    assert kid not in " ".join(bad)
    json.dumps(body, allow_nan=False)  # what the database accepts


def test_a_clean_body_is_untouched():
    body = {"a": [1, 2.0, {"b": None}], "c": "x"}
    assert nightly.finite_numbers(body) == [] and body == {"a": [1, 2.0, {"b": None}], "c": "x"}

def test_voice_groups_reach_the_database_without_nan(monkeypatch):
    """28 Nov pilot: the report was saved, then its groups were refused (HTTP 400) for the same NaN score."""
    sent = {}

    class Api:
        def rpc(self, name, params):
            sent[name] = json.loads(json.dumps(params, allow_nan=False))
            return {}

    monkeypatch.setattr(nightly.voiceprints, "save_pending", lambda *a, **k: None)
    monkeypatch.setattr(nightly.voiceprints, "add", lambda *a, **k: 0)
    res = {"groups": [{"key": "G1", "seconds": 1.1, "lines": [], "suggested": "kid-1", "score": float("nan"),
                       "vec": None}], "samples": {}, "shown_model": "ecapa"}
    nightly.finish_voice(Api(), {"recording_id": "rec-1", "session_date": "2026-11-28"}, res)
    assert sent["lesson_monitor_save_voice_groups"]["p_groups"][0]["score"] is None


class _FlakyApi:
    """lesson_monitor_save_voice_groups answers each status in `answers` in turn (None = saved)."""
    def __init__(self, answers, message="canceling statement due to statement timeout"):
        self.answers, self.message, self.calls = list(answers), message, []

    def rpc(self, name, params):
        from supa import ApiError
        self.calls.append(name)
        if name == "lesson_monitor_save_voice_groups" and self.answers:
            st = self.answers.pop(0)
            if st is not None:
                raise ApiError(st, self.message if st >= 500 else "This report's voice groups are already saved")
        return {}


def _res():
    return {"groups": [{"key": "G1", "seconds": 4.0, "lines": [0], "suggested": None, "score": None, "vec": [0.1, 0.2]}],
            "samples": {"kid-1": [([0.1, 0.2], 12.0)]}, "shown_model": "ecapa"}


def test_a_timed_out_save_is_tried_again(monkeypatch):
    """Sun Class 6 Dec: the statement timeout (HTTP 500) lost every group. Now: tried again, after short waits."""
    waits = []
    api = _FlakyApi([500, 500, None])
    assert nightly.save_voice_groups(api, "rec-1", [], sleep=waits.append) is True
    assert api.calls.count("lesson_monitor_save_voice_groups") == 3 and waits == list(nightly.SAVE_GROUPS_WAITS)


def test_already_saved_after_a_retry_means_the_first_try_landed():
    api = _FlakyApi([0, 400])
    assert nightly.save_voice_groups(api, "rec-1", [], sleep=lambda s: None) is True


def test_a_refusal_is_final_and_not_tried_again():
    api = _FlakyApi([400, None], message="A group's kind is voice, enrol, roll_call or reading")
    assert nightly.save_voice_groups(api, "rec-1", [], sleep=lambda s: None) is False
    assert api.calls.count("lesson_monitor_save_voice_groups") == 1


def test_a_failed_save_still_keeps_the_lessons_voice_samples(monkeypatch):
    """Before 8 Dec finish_voice returned on a failed save, before the sealed file and the tapped samples."""
    kept, added, taught = [], [], []
    monkeypatch.setattr(nightly, "SAVE_GROUPS_WAITS", (0, 0))
    monkeypatch.setattr(nightly.voiceprints, "save_pending", lambda rid, *a, **k: kept.append(rid))
    monkeypatch.setattr(nightly.voiceprints, "add", lambda sid, *a, **k: added.append(sid) or 1)
    monkeypatch.setattr(nightly, "auto_teach", lambda *a, **k: taught.append(1))
    monkeypatch.setattr(nightly.time, "sleep", lambda s: None)
    api = _FlakyApi([500, 500, 500])
    nightly.finish_voice(api, {"recording_id": "rec-1", "session_date": "2026-12-06"}, _res())
    assert api.calls.count("lesson_monitor_save_voice_groups") == 3
    assert kept == ["rec-1"] and added == ["kid-1"] and taught == []   # nothing named on groups that are not there


def test_a_saved_lesson_goes_on_to_name_its_readings(monkeypatch):
    taught = []
    monkeypatch.setattr(nightly.voiceprints, "save_pending", lambda *a, **k: None)
    monkeypatch.setattr(nightly.voiceprints, "add", lambda *a, **k: 0)
    monkeypatch.setattr(nightly, "auto_teach", lambda *a, **k: taught.append(1))
    nightly.finish_voice(_FlakyApi([None]), {"recording_id": "rec-1", "session_date": "2026-12-06"}, _res())
    assert taught == [1]

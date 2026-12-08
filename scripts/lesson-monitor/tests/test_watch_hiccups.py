"""--watch carries on after a slow database call (6-7 Dec 2026: four restarts from one timeout each)."""
from __future__ import annotations

import nightly
from supa import ApiError


def test_timeouts_and_busy_answers_are_tried_again():
    for st in (0, 408, 429, 500, 502, 503, 504):
        assert nightly._hiccup(ApiError(st, "canceling statement due to statement timeout")), st


def test_refusals_about_our_data_still_stop_the_run():
    for st in (400, 401, 403, 404, 409, 422):
        assert not nightly._hiccup(ApiError(st, "refused")), st
    assert not nightly._hiccup(ValueError("not an api error"))


def test_the_loop_catches_them_only_in_watch_mode():
    src = open(nightly.__file__, encoding="utf-8").read()
    assert "except supa.ApiError as e:" in src
    assert "if not (a.watch and _hiccup(e)):" in src
    assert nightly.HICCUPS_MAX >= 3

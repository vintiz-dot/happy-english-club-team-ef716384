"""A backup recording is uploaded to where the recorder's bucket lives now (R2, through the hec-files Worker),
not to Supabase Storage (30 Nov 2026: the backup import failed because it still wrote to Storage).
A FAKE transport stands in for the Worker: no network."""
from __future__ import annotations

import json

import pytest

import import_recording as ir
from supa import Api, ApiError, Session

URL = "https://proj.invalid"
WORKER = "https://files.invalid"


class Net:
    def __init__(self):
        self.log, self.stored, self.sign_status, self.put_status = [], {}, 200, 200

    def __call__(self, method, url, headers, body, timeout=120):
        self.log.append((method, url, dict(headers), body))
        if url == f"{WORKER}/v1/sign":
            if self.sign_status != 200:
                return self.sign_status, b'{"error":"not allowed"}'
            b = json.loads(body)
            return 200, json.dumps({"url": f"{WORKER}/f/{b['bucket']}/{b['path']}?o=w&n={b['size']}"}).encode()
        if url.startswith(f"{WORKER}/f/"):
            if self.put_status != 200:
                return self.put_status, b'{"error":"exists"}'
            self.stored[url] = body
            return 200, b"{}"
        raise AssertionError(url)  # never Supabase Storage


@pytest.fixture
def api(monkeypatch):
    monkeypatch.setenv("HEC_FILES_URL", WORKER)
    monkeypatch.setattr(Api, "sleep", staticmethod(lambda s: None))
    net = Net()
    s = Session(URL, "pk", net)
    s._token, s._refresh, s._exp = "person-token", "", float("inf")
    a = Api(s)
    a.net = net
    return a


def test_a_chunk_goes_to_the_worker_as_the_signed_in_person(api):
    assert ir.upload(api, "c/r/room/000000.flac", b"fLaC-bytes") == "stored"
    sign = [(h, b) for m, u, h, b in api.net.log if u == f"{WORKER}/v1/sign"][0]
    assert sign[0]["Authorization"] == "Bearer person-token"
    assert json.loads(sign[1]) == {"op": "write", "bucket": "class-recorder-audio", "path": "c/r/room/000000.flac",
                                   "size": 10, "type": "audio/flac"}
    put = [(h, b) for m, u, h, b in api.net.log if m == "PUT"][0]
    assert put[1] == b"fLaC-bytes" and put[0]["Content-Length"] == "10"
    assert not any("/storage/v1/" in u for _, u, _, _ in api.net.log)


def test_a_chunk_already_there_is_not_an_error(api):
    api.net.put_status = 409
    assert ir.upload(api, "c/r/room/000000.flac", b"x" * 50) == "already"


def test_a_refusal_is_reported_not_swallowed(api):
    api.net.sign_status = 403
    with pytest.raises(ApiError):
        ir.upload(api, "c/r/room/000000.flac", b"x" * 50)

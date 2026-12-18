"""Local ASGI integration tests. All model, storage and search I/O is fake."""
import asyncio
import json
from threading import Event
from unittest.mock import Mock

import pytest

pytest.importorskip("fastapi")
httpx = pytest.importorskip("httpx")

from civic_link import web_llm, webapp


pytestmark = pytest.mark.anyio
BASE = "http://127.0.0.1:8000"
STREAM = {"accept": "application/x-ndjson"}
TOKEN = "x" * 43
QUESTION = {"question": "주민등록등본 발급"}
DECISION = json.dumps({
    "checks": [], "action": "respond", "reason": "안내",
    "arguments": {"text": "신청 안내입니다.", "evidence_ids": ["1"]},
})


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture(autouse=True)
def local_model(monkeypatch):
    for key in ("CIVIC_CHAT_ENDPOINT", "CIVIC_CHAT_MODEL", "CIVIC_MAX_TOKENS", "CIVIC_CONTEXT_LENGTH"):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setattr(web_llm, "_open", lambda *a, **kw: pytest.fail("unexpected network call"))


@pytest.fixture
def app(tmp_path, monkeypatch):
    root = tmp_path / "dist"
    root.mkdir()
    (root / "index.html").write_text("Civic-Link", encoding="utf-8")
    monkeypatch.setattr(webapp, "SessionStore", Mock())
    monkeypatch.setattr(webapp, "Retrieval", Mock())
    retrieval = webapp.Retrieval.return_value
    retrieval.graph_path = tmp_path / "graph.json"
    retrieval.graph.observe.return_value = []
    retrieval.graph.followup_context.side_effect = lambda text, prior: prior[0] if prior else ''
    retrieval.graph.matched_service.return_value = None
    retrieval.graph.named_services.return_value = []
    retrieval.search.return_value = {
        "tool": "search", "status": "ok", "relations": [], "metadata": {"candidate_count": 8},
        "evidence": [{"id": "doc1", "title": "신청 안내", "text": "시험 자료", "source": "https://www.gov.kr/"}],
    }
    monkeypatch.setattr(web_llm._ChatClient, "available", lambda self: True)
    monkeypatch.setattr(web_llm._ChatClient, "complete", Mock(return_value=DECISION))
    return webapp.create_app(root, tmp_path / "corpus.sqlite", graph_dir=tmp_path, state_dir=tmp_path)


@pytest.fixture
async def client(app):
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=BASE) as session:
        yield session



@pytest.mark.parametrize("path", ["/", "/index.html"])
async def test_entrypoint_is_fresh_after_launcher_restart(client, path):
    page = await client.get(path)
    assert page.status_code == 200
    assert page.headers["cache-control"] == "no-store"


async def test_local_model_status(client):
    assert (await client.get("/api/status")).json() == {"connected": True, "local": True}


@pytest.mark.parametrize("stream", [False, True])
async def test_chat_uses_real_controller_with_fake_tools_and_masks_inputs(client, stream):
    payload = {"question": "등본 문의 010-0000-1234", "history": [
        {"role": "user", "content": "등본 발급 user@example.org"},
        {"role": "assistant", "content": "어떤 신청인가요?"},
    ]}
    headers = {"origin": BASE, "sec-fetch-site": "same-origin", **(STREAM if stream else {})}
    response = await client.post("/api/chat", json=payload, headers=headers)
    assert response.status_code == 200 and response.headers["cache-control"] == "no-store"
    if stream:
        assert response.headers["content-type"].startswith("application/x-ndjson")
        assert response.text.endswith("\n")
        *progress, result = [json.loads(line) for line in response.text.splitlines()]
        assert progress == [{"type": "progress", "stage": stage}
                            for stage in ("prepare", "search", "answer", "check")]
    else:
        result = response.json()
    assert result["type"] == "result" and result["status"] == "responded"
    assert result["answer"] == "신청 안내입니다."
    assert result["sources"] == [{"title": "신청 안내", "url": "https://www.gov.kr/"}]
    assert result["steps"] == [{"tool": "search", "count": 1, "candidates": 8}]
    prompt = web_llm._ChatClient.complete.call_args.args[0][1]["content"]
    query = webapp.Retrieval.return_value.search.call_args.args[0]["query"]
    assert "등본" in prompt and "등본" in query
    for private in ("010-0000-1234", "user@example.org", TOKEN):
        assert private not in prompt + query + response.text


async def test_clarification_resume_and_forget(client):
    ask = json.dumps({"checks": [], "action": "ask_user", "reason": "확인",
                      "arguments": {"question": "본인이 신청하시나요?"}})
    web_llm._ChatClient.complete.side_effect = [ask, DECISION]
    paused = (await client.post("/api/chat", json=QUESTION)).json()
    assert paused["status"] == "waiting_for_user" and paused["answer"] == "본인이 신청하시나요?"
    store = webapp.SessionStore.return_value
    session, state, question = store.put_waiting.call_args.args
    assert paused["sessionId"] == session and len(session) == 32
    store.pending_question.return_value = question
    store.claim.return_value = state
    resumed = await client.post("/api/chat", json={"sessionId": session, "question": "본인이에요"})
    assert resumed.json()["status"] == "responded"
    store.claim.assert_called_once_with(session)
    assert "본인이에요" in webapp.Retrieval.return_value.search.call_args.args[0]["query"]
    store.finish.assert_called_once_with(session)
    store.finish.reset_mock()
    assert (await client.post("/api/forget", json={"sessionId": session})).json() == {"ok": True}
    store.finish.assert_called_once_with(session)


@pytest.mark.parametrize("exc,code,status,phrase", [
    (webapp.ModelBusyError(TOKEN), "busy", 503, "요청이 많"),
    (webapp.ModelFormatError(TOKEN), "format", 502, "형식"),
    (webapp.ModelConnectionError(TOKEN), "connection", 503, "연결"),
    (webapp.ModelError(TOKEN), "reply", 502, "답변"),
    (webapp.SearchUnavailable(TOKEN), "search", 503, "자료"),
    (OSError(TOKEN), "search", 503, "자료"),
    (webapp.Cancelled(), "cancelled", 503, "멈췄"),
    (KeyError(TOKEN), "internal", 503, "잠시 후"),
])
async def test_errors_are_safe_and_consistent(client, monkeypatch, exc, code, status, phrase):
    monkeypatch.setattr(webapp.WebAgent, "chat", Mock(side_effect=exc))
    response = await client.post("/api/chat", json=QUESTION)
    assert response.status_code == status and TOKEN not in response.text
    error = response.json()
    assert error["type"] == "error" and error["code"] == code and phrase in error["detail"]
    streamed = await client.post("/api/chat", json=QUESTION, headers=STREAM)
    assert streamed.status_code == 200
    assert [json.loads(line) for line in streamed.text.splitlines()] == [
        {"type": "progress", "stage": "prepare"}, error,
    ]


@pytest.mark.parametrize("headers,code", [
    ({"origin": "https://example.org"}, 403), ({"origin": "null"}, 403),
    ({"origin": "http://127.0.0.1:8888"}, 403), ({"host": "localhost.example.org"}, 403),
    ({"sec-fetch-site": "cross-site"}, 403), ({"sec-fetch-site": "same-site"}, 403),
    ({"content-type": "text/plain"}, 415), ({"content-length": "999999"}, 413),
])
async def test_local_requests_only(client, headers, code):
    response = await client.post("/api/chat", json=QUESTION, headers=headers)
    assert response.status_code == code and TOKEN not in response.text


@pytest.mark.parametrize("route,body", [
    ("chat", {"question": " "}), ("chat", {"question": TOKEN * 50}),
    ("chat", {**QUESTION, "provider": "local"}), ("chat", {**QUESTION, "apiKey": TOKEN}),
    ("chat", {**QUESTION, "history": [{"role": "system", "content": TOKEN}]}),
    ("chat", {**QUESTION, "sessionId": TOKEN}), ("forget", {"sessionId": TOKEN}),
])
async def test_validation_never_reflects_input(client, route, body):
    response = await client.post("/api/" + route, json=body)
    assert response.status_code == 422 and TOKEN not in response.text
    assert isinstance(response.json()["detail"], str)
    webapp.Retrieval.return_value.validate.assert_not_called()
    webapp.SessionStore.return_value.finish.assert_not_called()


ROAD = {
    "consent": True, "origin": [126.978318, 37.566614],
    "offices": [[126.985476, 37.571873], [126.982416, 37.563337]],
}


@pytest.fixture
def road_server(monkeypatch):
    connection = Mock()
    monkeypatch.setattr(webapp, "HTTPSConnection", connection)
    response = connection.return_value.getresponse.return_value
    response.status = 200
    data = {
        "code": "Ok", "distances": [[0, 1111.1, 874], [1897.8, 0, 1000], [991, 1350, 0]],
        "sources": [{"distance": 0}, {"distance": 200}, {"distance": 10}],
        "destinations": [{"distance": 4}, {"distance": 14}, {"distance": 13}],
    }
    response.read.side_effect = lambda size: json.dumps(data).encode()[:size]
    return response, data


async def test_road_distance_rounds_origin_and_preserves_order(client, road_server):
    response = await client.post("/api/road-distance", json=ROAD)
    assert response.status_code == 200 and response.headers["cache-control"] == "no-store"
    assert response.json() == {"routes": [
        {"outbound": 1111.1, "inbound": 1897.8}, {"outbound": 874, "inbound": 991},
    ]}
    webapp.HTTPSConnection.assert_called_once_with("router.project-osrm.org", timeout=5)
    conn = webapp.HTTPSConnection.return_value
    args, kwargs = conn.request.call_args
    assert args == ("GET", "/table/v1/driving/126.978,37.567;126.98548,37.57187;126.98242,37.56334"
                    "?annotations=distance&generate_hints=false")
    assert kwargs["headers"]["User-Agent"].startswith("CivicLink")
    assert kwargs["headers"]["Cache-Control"] == "no-store"
    conn.close.assert_called_once()


async def test_road_distance_requires_consent_and_local_coordinates(client, road_server):
    for bad in ({"consent": False}, {"consent": 1}, {"consent": "true"}, {"origin": [37, 126]},
                {"origin": [126, 38.8]}, {"origin": ["126", 37]}, {"origin": [126, 37, 10]},
                {"offices": []}, {"offices": [[126, 37]] * 7}, {"offices": [[123, 37]]},
                {"host": "other.example"}):
        response = await client.post("/api/road-distance", json={**ROAD, **bad})
        assert response.status_code == 422 and "126.978" not in response.text
    missing = {k: v for k, v in ROAD.items() if k != "consent"}
    assert (await client.post("/api/road-distance", json=missing)).status_code == 422
    remote = await client.post("/api/road-distance", json=ROAD, headers={"origin": "https://other.example"})
    assert remote.status_code == 403
    webapp.HTTPSConnection.assert_not_called()


@pytest.mark.parametrize("field,index,key,value", [
    ("distances", 1, 0, None), ("distances", 0, 1, True), ("distances", 1, 0, -1),
    ("distances", 0, 1, float("inf")), ("distances", 0, 1, "123"),
    ("sources", 1, "distance", 201), ("destinations", 1, "distance", None),
])
async def test_road_distance_skips_only_unreliable_legs(client, road_server, field, index, key, value):
    _, data = road_server
    data[field][index][key] = value
    response = await client.post("/api/road-distance", json=ROAD)
    assert response.json() == {"routes": [None, {"outbound": 874, "inbound": 991}]}


async def test_road_distance_rejects_bad_origin_snap(client, road_server):
    _, data = road_server
    data["destinations"][0]["distance"] = 200.1
    assert (await client.post("/api/road-distance", json=ROAD)).json() == {"routes": [None, None]}


@pytest.mark.parametrize("failure", ["redirect", "timeout", "oversized", "matrix", "limit", "json"])
async def test_road_distance_no_redirect_retry_or_location_leak(client, road_server, failure, caplog):
    response, data = road_server
    if failure == "redirect":
        response.status = 302
    elif failure == "timeout":
        response.read.side_effect = TimeoutError("126.978,37.567")
    elif failure == "oversized":
        data["extra"] = "x" * 65536
    elif failure == "matrix":
        data["distances"][0].pop()
    elif failure == "limit":
        response.status = 429
    else:
        response.read.side_effect = lambda size: b"126.978,37.567"
    result = await client.post("/api/road-distance", json=ROAD)
    assert result.status_code == (429 if failure == "limit" else 503)
    assert "126.978" not in result.text + caplog.text
    webapp.HTTPSConnection.assert_called_once()
    webapp.HTTPSConnection.return_value.request.assert_called_once()
    webapp.HTTPSConnection.return_value.close.assert_called_once()


async def test_road_distance_throttles_across_tabs_without_caching(app, client, monkeypatch, road_server):
    monkeypatch.setattr(webapp, "monotonic", Mock(side_effect=[5, 5.99, 6]))
    assert (await client.post("/api/road-distance", json=ROAD)).status_code == 200
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=BASE) as other:
        assert (await other.post("/api/road-distance", json=ROAD)).status_code == 429
        assert (await other.post("/api/road-distance", json=ROAD)).status_code == 200
    assert webapp.HTTPSConnection.call_count == 2


async def _stream(app, question, packets, disconnect):
    # HTTPX buffers ASGI responses. Drive uvicorn's HTTP 2.3 interface to stop mid-stream.
    data = json.dumps({"question": question}).encode()
    headers = [(b"host", b"127.0.0.1:8000"), (b"accept", b"application/x-ndjson"),
               (b"content-type", b"application/json"), (b"content-length", str(len(data)).encode())]
    scope = {"type": "http", "asgi": {"version": "3.0", "spec_version": "2.3"}, "scheme": "http",
             "method": "POST", "path": "/api/chat", "query_string": b"", "headers": headers}
    sent = False

    async def receive():
        nonlocal sent
        if not sent:
            sent = True
            return {"type": "http.request", "body": data}
        await disconnect.wait()
        return {"type": "http.disconnect"}

    async def send(message):
        if message.get("body"):
            packets.put_nowait(json.loads(message["body"]))

    await app(scope, receive, send)


async def test_disconnect_keeps_exclusive_access_until_inference_stops(app, client, monkeypatch):
    release, cancelled, entered_second = Event(), Event(), Event()

    def chat(agent, question, session_id):
        if question == "first":
            agent.progress("search")
            if agent.cancel.wait(5):
                cancelled.set()
            release.wait(5)
            raise webapp.Cancelled()
        entered_second.set()
        return {"answer": "완료"}

    monkeypatch.setattr(webapp.WebAgent, "chat", chat)
    first, second = asyncio.Queue(), asyncio.Queue()
    stop = asyncio.Event()
    async with asyncio.timeout(5), asyncio.TaskGroup() as group:
        try:
            group.create_task(_stream(app, "first", first, stop))
            assert (await first.get())["stage"] == "prepare"
            assert (await first.get())["stage"] == "search"
            stop.set()
            assert await asyncio.to_thread(cancelled.wait, 2)
            group.create_task(_stream(app, "second", second, asyncio.Event()))
            assert (await second.get())["stage"] == "queued"
            assert not entered_second.is_set()
            release.set()
            assert (await second.get())["stage"] == "prepare"
            assert await second.get() == {"type": "result", "answer": "완료"}
        finally:
            stop.set()
            release.set()
    assert not app.state.jobs

"""Photo reading for the closet form. No network: the model server is a stub."""

from __future__ import annotations

import base64
import io
import json

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image

from outfitmatch.server.routes import wardrobe
from outfitmatch.stylist import vision


def picture(size: tuple[int, int] = (1600, 900), kind: str = "JPEG") -> bytes:
    """A plain picture. JPEGs carry a hidden camera name."""
    buffer = io.BytesIO()
    exif = Image.Exif()
    exif[271] = "SecretCamera"
    Image.new("RGB", size, "navy").save(buffer, kind, exif=exif)
    return buffer.getvalue()


@pytest.fixture
def asked(monkeypatch):
    """Turn photo reading on with a stub server. ``answer`` may be a string or an HTTP status."""
    calls: list[dict] = []
    state = {"answer": '{"category": "shoes", "formality": "formal", "color": "black"}'}

    def reply(request: httpx.Request) -> httpx.Response:
        calls.append(json.loads(request.content))
        answer = state["answer"]
        if isinstance(answer, int):
            return httpx.Response(answer, text="secret provider error")
        return httpx.Response(200, json={"choices": [{"message": {"content": answer}}]})

    monkeypatch.setenv("VISION_MODEL", "stub")
    monkeypatch.setenv("VISION_API_BASE", "https://models.example/v1/")
    monkeypatch.setattr(
        vision,
        "vision_client",
        lambda config: httpx.Client(
            base_url=config.api_base + "/", transport=httpx.MockTransport(reply)
        ),
    )
    monkeypatch.setattr(wardrobe, "_limit", vision.CallLimit(5, 50))
    state["calls"] = calls
    return state


@pytest.fixture
def client():
    app = FastAPI()
    app.include_router(wardrobe.router, prefix="/api/wardrobe")
    return TestClient(app)


def send(client: TestClient, body: bytes, kind: str = "image/webp"):
    return client.post("/api/wardrobe/tag", content=body, headers={"content-type": kind})


def test_off_unless_its_own_settings_are_present(client, monkeypatch) -> None:
    for name in ("VISION_MODEL", "VISION_API_BASE"):
        monkeypatch.delenv(name, raising=False)
    # A chat provider alone must not receive photos.
    monkeypatch.setenv("STYLIST_API_BASE", "https://chat.example/v1")
    monkeypatch.setenv("STYLIST_API_KEY", "chat")
    assert client.get("/api/wardrobe/tag").json() == {"available": False, "external": False}
    assert send(client, picture()).status_code == 503


@pytest.mark.parametrize(
    ("base", "external"), [("http://127.0.0.1:11434/v1", False), ("https://ai.example/v1", True)]
)
def test_status_says_whether_photos_leave_the_server(client, monkeypatch, base, external) -> None:
    monkeypatch.setenv("VISION_MODEL", "stub")
    monkeypatch.setenv("VISION_API_BASE", base)
    assert client.get("/api/wardrobe/tag").json() == {"available": True, "external": external}


def test_a_photo_becomes_tags_and_is_sent_small_without_hidden_data(client, asked) -> None:
    reply = send(client, picture(), "image/jpeg")
    assert reply.status_code == 200
    assert reply.json() == {"category": "shoes", "formality": "formal"}
    url = asked["calls"][0]["messages"][0]["content"][0]["image_url"]["url"]
    sent = base64.b64decode(url.split(",")[1])
    assert b"SecretCamera" not in sent
    with Image.open(io.BytesIO(sent)) as opened:
        assert opened.size == (768, 432)


def test_values_outside_the_vocabulary_are_dropped(client, asked) -> None:
    asked["answer"] = '{"category": "spacesuit", "formality": "casual"}'
    assert send(client, picture()).json() == {"category": None, "formality": "casual"}


@pytest.mark.parametrize("answer", ["I cannot help", '{"category": "spacesuit"}', 500])
def test_a_useless_answer_is_an_error_without_provider_details(client, asked, answer) -> None:
    asked["answer"] = answer
    reply = send(client, picture())
    assert reply.status_code == 502
    assert "secret" not in reply.text


def test_bad_uploads_never_reach_the_model(client, asked, monkeypatch) -> None:
    assert send(client, picture(), "application/json").status_code == 415
    assert send(client, b"").status_code == 422
    assert send(client, b"not a picture").status_code == 422
    assert send(client, picture((20, 20), "TIFF")).status_code == 422
    monkeypatch.setattr(vision, "MAX_PIXELS", 1000)
    assert send(client, picture()).status_code == 422
    monkeypatch.setattr(wardrobe, "MAX_PHOTO_BYTES", 100)
    assert send(client, picture()).status_code == 413
    assert asked["calls"] == []


def test_too_many_photos_are_refused_with_a_wait(client, asked, monkeypatch) -> None:
    monkeypatch.setattr(wardrobe, "_limit", vision.CallLimit(1, 50))
    assert send(client, picture()).status_code == 200
    refused = send(client, picture())
    assert refused.status_code == 429
    assert 0 < int(refused.headers["retry-after"]) <= 61
    assert len(asked["calls"]) == 1


def test_limit_frees_up_again_by_the_minute_and_the_day() -> None:
    limit = vision.CallLimit(per_minute=1, per_day=2)
    assert limit.take(0) == 0
    assert limit.take(30) == 31
    assert limit.take(60) == 0
    assert limit.take(200) > 86_000
    assert limit.take(86_400) == 0
    assert vision.CallLimit(0, 5).take(0) > 0

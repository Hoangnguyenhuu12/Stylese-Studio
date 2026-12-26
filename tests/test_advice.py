"""Written advice from a model on this computer. No network: the model server is a stub."""

from __future__ import annotations

import json
from typing import get_args

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from outfitmatch import vocab
from outfitmatch.server import schemas
from outfitmatch.server.routes import wardrobe
from outfitmatch.stylist import advice

SHIRT = {"name": "Áo sơ mi trắng", "category": "top", "formality": "formal", "warmth": "light"}
LOOK = {"kind": "look", "pieces": [SHIRT], "context": "office", "weather": "hot"}
BUY = {
    "kind": "buy",
    "piece": SHIRT,
    "verdict": "consider",
    "outfits": 12,
    "alike": ["Áo sơ mi kem"],
    "opens": ["wedding"],
}


@pytest.fixture
def model(monkeypatch):
    """Switch the local model on with a stub. ``lines`` is what it streams back."""
    state: dict = {
        "calls": [],
        "installed": ["stub:8b"],
        "lines": [{"message": {"content": "Hợp "}}, {"message": {"content": "lắm."}}],
        "status": 200,
    }

    def reply(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/api/tags":
            return httpx.Response(
                200, json={"models": [{"name": name} for name in state["installed"]]}
            )
        state["calls"].append(json.loads(request.content))
        return httpx.Response(state["status"], text="\n".join(map(json.dumps, state["lines"])))

    monkeypatch.setenv("LOCAL_AI_MODEL", "stub:8b")
    monkeypatch.delenv("LOCAL_AI_URL", raising=False)
    monkeypatch.setattr(
        advice,
        "local_client",
        lambda config: httpx.AsyncClient(base_url=config.url, transport=httpx.MockTransport(reply)),
    )
    return state


@pytest.fixture
def client():
    app = FastAPI()
    app.include_router(wardrobe.router, prefix="/api/wardrobe")
    return TestClient(app)


def test_words_match_the_vocabulary():
    assert set(get_args(schemas.WardrobeContext)) == set(vocab.WARDROBE_CONTEXT)
    assert set(get_args(schemas.Weather)) == set(vocab.WEATHER) == set(advice.WEATHERS_VI)
    assert set(advice.CONTEXTS_VI) == set(vocab.WARDROBE_CONTEXT)
    assert set(advice.CATEGORIES_VI) == set(vocab.ITEM_CATEGORY)


def test_off_by_default(client, monkeypatch):
    monkeypatch.delenv("LOCAL_AI_MODEL", raising=False)
    assert client.get("/api/wardrobe/advice").json() == {"available": False}
    assert client.post("/api/wardrobe/advice", json=LOOK).status_code == 503


@pytest.mark.parametrize("url", ["https://api.openai.com", "http://192.168.1.5:11434"])
def test_another_machine_is_never_used(client, model, monkeypatch, url):
    monkeypatch.setenv("LOCAL_AI_URL", url)
    assert client.get("/api/wardrobe/advice").json() == {"available": False}
    assert client.post("/api/wardrobe/advice", json=LOOK).status_code == 503
    assert model["calls"] == []


def test_a_model_that_is_not_installed_counts_as_off(client, model):
    model["installed"] = ["other:1b"]
    assert client.get("/api/wardrobe/advice").json() == {"available": False}


def test_streams_the_answer(client, model):
    assert client.get("/api/wardrobe/advice").json() == {"available": True}
    reply = client.post("/api/wardrobe/advice", json=LOOK)
    assert reply.headers["content-type"].startswith("text/event-stream")
    assert reply.text == (
        'event: text\ndata: "Hợp "\n\nevent: text\ndata: "lắm."\n\nevent: done\ndata: {}\n\n'
    )
    prompt = model["calls"][0]["messages"][1]["content"]
    assert "Áo sơ mi trắng (áo, trang trọng)" in prompt
    assert "Dịp: đi làm." in prompt and "Thời tiết: nóng." in prompt


def test_the_buying_verdict_is_given_to_the_model(client, model):
    client.post("/api/wardrobe/advice", json=BUY)
    prompt = model["calls"][0]["messages"][1]["content"]
    assert "cân nhắc thêm" in prompt and "Áo sơ mi kem" in prompt and "đám cưới" in prompt
    client.post("/api/wardrobe/advice", json={**BUY, "language": "en"})
    assert "think it over" in model["calls"][1]["messages"][1]["content"]


def piece(name: str, category: str, formality: str, warmth: str = "light") -> dict:
    return {"name": name, "category": category, "formality": formality, "warmth": warmth}


@pytest.mark.parametrize(
    ("pieces", "context", "weather", "problem"),
    [
        ([piece("Áo len", "top", "casual", "warm")], "cafe_hangout", "hot", "quá ấm"),
        ([piece("Áo len", "top", "casual", "warm")], "cafe_hangout", "cold", None),
        ([piece("Boots", "shoes", "casual", "warm")], "cafe_hangout", "hot", None),
        ([piece("Áo thun", "top", "casual")], "cafe_hangout", "cold", "quá mỏng"),
        ([SHIRT, piece("Giày chạy", "shoes", "athletic")], "office", None, "xuề xòa"),
        ([piece("Vest", "outerwear", "formal")], "workout", None, "quá trang trọng"),
        ([piece("Áo sơ mi", "top", "smart_casual")], "wedding", "mild", None),
        ([SHIRT, piece("Giày chạy", "shoes", "athletic")], None, None, "lệch nhau"),
        ([SHIRT, piece("Mũ", "accessory", "athletic")], "office", "hot", None),
    ],
)
def test_rules_find_the_problem(pieces, context, weather, problem):
    request = schemas.LookAdviceRequest.model_validate(
        {"kind": "look", "pieces": pieces, "context": context, "weather": weather}
    )
    found = "; ".join(advice.find_problems(request))
    assert problem in found if problem else found == ""
    assert (found or "không có vấn đề") in advice.build_messages(request)[1]["content"]


@pytest.mark.parametrize(
    ("lines", "status"),
    [([], 200), ([{"error": "out of memory"}], 200), ([], 500)],
)
def test_a_failed_answer_ends_with_an_error(client, model, lines, status):
    model.update(lines=lines, status=status)
    reply = client.post("/api/wardrobe/advice", json=LOOK).text
    assert reply == 'event: error\ndata: "The model stopped"\n\n'


@pytest.mark.parametrize(
    "body",
    [
        {**LOOK, "pieces": []},
        {**LOOK, "context": "moon"},
        {**LOOK, "pieces": [{**SHIRT, "name": "x" * 201}]},
        {**BUY, "verdict": "maybe"},
        {"kind": "other"},
    ],
)
def test_rejects_unknown_values(client, model, body):
    assert client.post("/api/wardrobe/advice", json=body).status_code == 422
    assert model["calls"] == []

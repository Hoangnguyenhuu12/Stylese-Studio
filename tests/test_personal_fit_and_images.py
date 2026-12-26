"""Gender, body shape, explanation and product-photo behaviour of the recommend path."""

from __future__ import annotations

from typing import get_args
from unittest.mock import patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from outfitmatch.kb.graph import Edge
from outfitmatch.kb.graph_store import OutfitGraph
from outfitmatch.kb.schema import ItemRecord
from outfitmatch.pipeline import RecommendRequest
from outfitmatch.quiz.schema import QuizAnswers
from outfitmatch.retrieval import search_outfits
from outfitmatch.server.schemas import Gender
from outfitmatch.stylist.service import StylistService
from outfitmatch.vocab import GENDER


def _item(item_id: str, category: str, gender: str, shapes: list[str] | None = None) -> ItemRecord:
    return ItemRecord(
        item_id=item_id,
        category=category,
        image_path=f"data/custom/catalog/images/{item_id}.webp",
        item_embedding=[0.1],
        gender=gender,
        formality="smart_casual",
        body_shapes_fit=shapes or [],
        store={
            "title_vi": f"Món {item_id}",
            "price_vnd": 200_000,
            "colors": ["đen"],
            "product_url": "https://example.com",
            "in_stock": True,
        },
    )


@pytest.fixture
def graph() -> OutfitGraph:
    items = [
        _item("top_u", "top", "unisex"),
        _item("bottom_m", "bottom", "men"),
        _item("bottom_w", "bottom", "women"),
        _item("dress_pear", "dress", "women", ["pear"]),
        _item("dress_apple", "dress", "women", ["apple"]),
        _item("dress_kid", "dress", "kid"),
    ]
    edges = [
        Edge("top_u", "bottom_m", "top", "bottom", 0.9),
        Edge("top_u", "bottom_w", "top", "bottom", 0.5),
    ]
    return OutfitGraph(items, edges)


def _ids(records) -> set[str]:
    return {item.item_id for record in records for item in record.items}


def test_gender_dto_matches_vocab():
    assert get_args(Gender) == GENDER


def test_gender_filters_seeds_and_partners(graph):
    men = _ids(search_outfits(RecommendRequest(occasion="office", gender="men"), graph=graph))
    women = _ids(search_outfits(RecommendRequest(occasion="office", gender="women"), graph=graph))
    assert men == {"top_u", "bottom_m"}
    assert women == {"top_u", "bottom_w", "dress_pear", "dress_apple"}


def test_kids_wear_needs_an_explicit_request(graph):
    default = _ids(search_outfits(RecommendRequest(occasion="office"), graph=graph))
    kid = _ids(search_outfits(RecommendRequest(occasion="office", gender="kid"), graph=graph))
    assert "dress_kid" not in default
    assert kid == {"dress_kid"}


def test_quiz_gender_is_the_fallback(graph):
    quiz = QuizAnswers([], [], [], "", gender="men")
    request = RecommendRequest(occasion="office", quiz_answers=quiz)
    assert _ids(search_outfits(request, graph=graph)) == {"top_u", "bottom_m"}


def test_chat_fastpath_uses_saved_gender(graph):
    service = StylistService(model=None, processor=None, graph=graph)
    events = service.chat_stream("Mình nên mặc gì khi đi làm?", quiz_answers={"gender": "men"})
    cards = next(event["data"] for event in events if event["type"] == "outfit_cards")
    assert {item["item_id"] for card in cards for item in card["items"]} == {"top_u", "bottom_m"}


def test_cards_describe_items_for_the_closet_check(graph):
    from outfitmatch.server.app import app

    service = StylistService(model=None, processor=None, graph=graph)
    events = service.chat_stream("Mình nên mặc gì khi đi làm?", quiz_answers={"gender": "men"})
    chat = next(event["data"] for event in events if event["type"] == "outfit_cards")
    with patch("outfitmatch.server.deps._graph", graph):
        body = {"occasion": "office", "gender": "men"}
        page = TestClient(app).post("/api/recommend", json=body).json()["outfits"]
    for cards in (chat, page):
        found = {item["item_id"]: item["wardrobe"] for card in cards for item in card["items"]}
        assert found["top_u"] == {
            "category": "top",
            "color_hex": "#1c1c1e",
            "formality": "smart_casual",
            "warmth": "light",
            "wearable_open": False,
            "short": False,
            "skirt": False,
            "sandal": False,
        }
        assert found["bottom_m"]["category"] == "bottom"


def test_chat_without_llm_says_so_instead_of_failing(graph):
    from outfitmatch.server.deps import _catalog_only_reply

    service = StylistService(None, None, graph, generate_fn=_catalog_only_reply)
    events = list(service.chat_stream("Áo dài nên đi với giày gì cho hợp?"))
    assert [event["type"] for event in events] == ["thinking", "token", "done"]
    assert "chưa được kết nối" in events[1]["data"]


def test_body_shape_drops_mismatches_and_ranks_matches_first(graph):
    request = RecommendRequest(occasion="office", gender="women", body_shape="pear")
    records = search_outfits(request, graph=graph)
    assert records[0].items[0].item_id == "dress_pear"
    assert "dress_apple" not in _ids(records)
    assert "top_u" in _ids(records)


def test_explanation_is_grounded_in_item_titles(graph):
    record = search_outfits(RecommendRequest(occasion="office", gender="men"), graph=graph)[0]
    assert "Món top_u phối cùng Món bottom_m" in record.stylist_explanation_vi
    assert "đi làm" in record.stylist_explanation_vi


def test_image_route_serves_known_items_only(graph, tmp_path):
    from outfitmatch.server.routes.images import router

    (tmp_path / "images").mkdir()
    (tmp_path / "images" / "top_u.webp").write_bytes(b"photo")
    (tmp_path / "secret.txt").write_text("x")
    graph.item("bottom_m").image_path = "../secret.txt"
    app = FastAPI()
    app.include_router(router, prefix="/api/images")
    with (
        patch("outfitmatch.server.deps._graph", graph),
        patch("scripts.data.scrape.base.CATALOG_DIR", tmp_path),
        TestClient(app) as client,
    ):
        photo = client.get("/api/images/top_u")
        assert photo.content == b"photo"
        assert photo.headers["content-type"] == "image/webp"
        assert client.get("/api/images/bottom_m").status_code == 404
        assert client.get("/api/images/unknown").status_code == 404

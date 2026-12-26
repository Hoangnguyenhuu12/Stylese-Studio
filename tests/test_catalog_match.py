"""Finding catalog items for a missing piece, on a made-up catalog."""

from __future__ import annotations

import time
from typing import get_args
from unittest.mock import patch

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from outfitmatch.catalog_match import PieceQuery, current_price, match_catalog
from outfitmatch.kb.catalog import load_catalog_items
from outfitmatch.kb.graph_store import OutfitGraph
from outfitmatch.server import schemas
from outfitmatch.vocab import CUT, FORMALITY, GENDER, ITEM_CATEGORY, WARMTH

# id, category, gender, formality, title, colors, price, sale price, in stock
ROWS = [
    ("white_m", "shoes", "men", "casual", "Giày sneaker", '["Trắng"]', 500_000, None, True),
    ("white_u", "shoes", "unisex", "casual", "Giày sneaker", '["Trắng"]', 450_000, None, True),
    ("white_w", "shoes", "women", "casual", "Giày sneaker", '["Trắng"]', 300_000, None, True),
    ("white_kid", "shoes", "kid", "casual", "Giày sneaker", '["Trắng"]', 200_000, None, True),
    ("white_gone", "shoes", "men", "casual", "Giày sneaker", '["Trắng"]', 100_000, None, False),
    ("white_sale", "shoes", "men", "casual", "Giày thấp", '["Đen","Kem"]', 900_000, 390_000, True),
    ("black_dress", "shoes", "men", "formal", "Giày tây oxford", '["Đen"]', 1_200_000, None, True),
    ("no_price", "shoes", "men", "casual", "Giày vải", '["Trắng"]', 0, None, True),
    ("shorts", "bottom", "men", "casual", "Quần short kaki", '["Be"]', 250_000, None, True),
    ("chinos", "bottom", "men", "smart_casual", "Quần kaki", '["Be"]', 350_000, None, True),
    ("shirt", "top", "men", "smart_casual", "Áo sơ mi", '["Trắng"]', 300_000, None, True),
    ("polo", "top", "men", "smart_casual", "Áo polo", '["Trắng"]', 200_000, None, True),
    ("skirt", "bottom", "women", "smart_casual", "Chân váy", '["Be"]', 200_000, None, True),
    ("sandal", "shoes", "women", "casual", "Sandal quai mảnh", '["Trắng"]', 90_000, None, True),
    ("briefs", "bottom", "women", "casual", "Quần Chip Nữ Combo 3", '["Be"]', 90_000, None, True),
    ("lounge", "bottom", "women", "casual", "Quần mặc nhà nữ", '["Be"]', 90_000, None, True),
    ("shirtdress", "top", "women", "casual", "Đầm sơ mi", '["Trắng"]', 90_000, None, True),
    ("bag", "bag", "women", "casual", "Túi tote", "[]", 150_000, None, True),
]  # fmt: skip


@pytest.fixture
def items(tmp_path):
    """The made-up catalog, read back through the real loader."""
    ids = [row[0] for row in ROWS]
    catalog = pd.DataFrame(
        {
            "item_id": ids,
            "category": [row[1] for row in ROWS],
            "gender": [row[2] for row in ROWS],
            "formality": [row[3] for row in ROWS],
            "title_vi": [row[4] for row in ROWS],
            "colors": [row[5] for row in ROWS],
            "image_path": [f"images/{item_id}.webp" for item_id in ids],
        }
    )
    links = pd.DataFrame(
        {
            "item_id": ids,
            "store_id": "yody_vn",
            "product_url": [
                "javascript:alert(1)" if item_id == "white_u" else f"https://example.com/{item_id}"
                for item_id in ids
            ],
            "price_vnd": [row[6] for row in ROWS],
            "sale_price_vnd": [row[7] for row in ROWS],
            "in_stock": [row[8] for row in ROWS],
            "available_sizes": '["S","M","L","XL"]',
            "sizes_in_stock": '["S","L"]',
        }
    )
    catalog.to_parquet(tmp_path / "catalog.parquet")
    links.to_parquet(tmp_path / "links.parquet")
    return load_catalog_items(
        tmp_path / "catalog.parquet", tmp_path / "links.parquet", in_stock_only=False
    )


WHITE_SHOES = {"category": "shoes", "color_hex": "#f7f7f5", "formality": "casual"}


def _ids(items, **query) -> list[str]:
    return [match.item.item_id for match in match_catalog(items, PieceQuery(**query)).matches]


def test_best_color_then_price_for_the_right_wearer(items):
    # The cream pair is close enough to white; items without a price come last among equals.
    assert _ids(items, **WHITE_SHOES, gender="men") == [
        "white_u", "white_m", "no_price", "white_sale",
    ]  # fmt: skip


def test_kids_shoes_only_when_asked_for(items):
    assert "white_kid" not in _ids(items, **WHITE_SHOES)
    assert _ids(items, **WHITE_SHOES, gender="kid") == ["white_kid"]


def test_budget_uses_the_sale_price_and_skips_unknown_prices(items):
    assert _ids(items, **WHITE_SHOES, gender="men", price_max=400_000) == ["white_sale"]


def test_current_price(items):
    prices = {item.item_id: current_price(item) for item in items}
    assert (prices["white_sale"], prices["white_m"], prices["no_price"]) == (390_000, 500_000, 0)


def test_other_colors_are_offered_but_not_passed_off_as_a_match(items):
    red = PieceQuery("shoes", color_hex="#c3272f", gender="men")
    result = match_catalog(items, red)
    assert result.matches and not result.color_matched
    assert match_catalog(items, PieceQuery("shoes", color_hex="#1c1c1e")).color_matched


def test_shorts_never_stand_in_for_trousers(items):
    beige = {"category": "bottom", "color_hex": "#d9c4a3"}
    assert _ids(items, **beige, short=False, skirt=False) == ["chinos"]
    assert _ids(items, **beige, short=True) == ["shorts"]


def test_skirts_and_sandals_never_stand_in_for_trousers_and_sneakers(items):
    beige = {"category": "bottom", "color_hex": "#d9c4a3", "gender": "women"}
    assert _ids(items, **beige, skirt=True) == ["skirt"]
    assert _ids(items, **beige, skirt=False) == []
    assert "sandal" in _ids(items, **WHITE_SHOES, gender="women")
    assert "sandal" not in _ids(items, **WHITE_SHOES, gender="women", sandal=False)


def test_a_shirt_to_wear_open_beats_a_cheaper_polo(items):
    white = {"category": "top", "color_hex": "#f7f7f5"}
    assert _ids(items, **white, wearable_open=True) == ["shirt", "polo"]
    assert _ids(items, **white, wearable_open=False) == ["polo", "shirt"]


@pytest.mark.parametrize(
    ("query", "reason"),
    [
        ({"category": "dress"}, "category"),
        ({"category": "bag", "gender": "men"}, "gender"),
        ({"category": "bottom", "short": True, "formality": "formal"}, "formality"),
        ({"category": "top", "short": True}, "kind"),
        ({"category": "shoes", "price_max": 1000}, "budget"),
    ],
)
def test_says_which_filter_left_nothing(items, query, reason):
    result = match_catalog(items, PieceQuery(**query))
    assert (result.matches, result.emptied_by) == ([], reason)


def test_the_wanted_cut_comes_first_and_unknown_cuts_before_other_ones(items):
    from dataclasses import replace

    chinos = next(item for item in items if item.item_id == "chinos")
    cuts = {"a": "Dáng ôm", "b": "", "c": "Form: Boxy"}
    cut_items = [
        replace(chinos, item_id=key, store={**chinos.store, "desc_vi": text})
        for key, text in cuts.items()
    ]
    beige = {"category": "bottom", "color_hex": "#d9c4a3"}
    assert _ids(cut_items, **beige) == ["a", "b", "c"]
    assert _ids(cut_items, **beige, cut="loose") == ["c", "b", "a"]


@pytest.fixture
def client(items):
    from outfitmatch.server.app import app

    with patch("outfitmatch.server.deps._graph", OutfitGraph(items, [])):
        yield TestClient(app)


def test_endpoint(client):
    body = {**WHITE_SHOES, "gender": "men", "price_max": 460_000, "limit": 1}
    data = client.post("/api/catalog/match", json=body).json()
    assert (data["total"], data["color_matched"], data["emptied_by"]) == (2, True, None)
    [shoes] = data["items"]
    assert shoes["item_id"] == "white_u"
    assert shoes["cut"] is None, "shoes have no cut"
    assert shoes["product_url"] == "", "only web links are passed on"
    assert shoes["wardrobe"] == {
        "category": "shoes", "color_hex": "#f7f7f5", "formality": "casual",
        "warmth": "light", "wearable_open": False, "short": False, "skirt": False, "sandal": False,
    }  # fmt: skip


def test_endpoint_marks_items_whose_photo_may_show_another_color(client):
    body = {**WHITE_SHOES, "gender": "men"}
    items = client.post("/api/catalog/match", json=body).json()["items"]
    assert [i["item_id"] for i in items if i["several_colors"]] == ["white_sale"]


def test_endpoint_suggests_a_size_that_is_in_stock(client):
    body = {"category": "top", "gender": "men", "height_cm": 172, "weight_kg": 70}
    sizes = {
        i["suggested_size"] for i in client.post("/api/catalog/match", json=body).json()["items"]
    }
    assert sizes == {"L"}


@pytest.mark.parametrize(
    "extra",
    [{"name": "Áo của tôi"}, {"kind": "Áo của tôi"}, {"photo": "data:"},
     {"color_hex": "red"}, {"category": "hat"}, {"price_max": -1},
     {"limit": 1000}, {"cut": "wide"}, {"warmth": "hot"}],
)  # fmt: skip
def test_endpoint_refuses_anything_else(client, extra):
    assert client.post("/api/catalog/match", json={"category": "top", **extra}).status_code == 422


def test_endpoint_without_a_catalog():
    from outfitmatch.server.app import app

    with patch("outfitmatch.server.deps._graph", None):
        response = TestClient(app).post("/api/catalog/match", json={"category": "top"})
    assert response.status_code == 503


def test_dto_values_match_vocab():
    assert get_args(schemas.ItemCategory) == ITEM_CATEGORY
    assert get_args(schemas.Formality) == FORMALITY
    assert get_args(schemas.Warmth) == WARMTH
    assert get_args(schemas.Gender) == GENDER
    assert get_args(schemas.Cut) == CUT


def test_fast_enough_for_the_whole_catalog(items):
    from dataclasses import replace

    shoes = next(item for item in items if item.item_id == "white_m")
    many = [
        replace(shoes, item_id=f"i{n}", store={**shoes.store, "title_vi": f"Giày sneaker mẫu {n}"})
        for n in range(5000)
    ]
    query = PieceQuery(**WHITE_SHOES)
    start = time.perf_counter()
    assert match_catalog(many, query).total == 5000
    first = time.perf_counter() - start
    assert first < 5


def test_items_with_no_size_left_come_after_those_that_can_be_bought(items):
    query = PieceQuery("shoes", color_hex="#f7f7f5", gender="men", price_max=600_000)
    before = [match.item.item_id for match in match_catalog(items, query).matches]
    first = next(item for item in items if item.item_id == before[0])
    first.store["sizes_in_stock"] = []
    after = [match.item.item_id for match in match_catalog(items, query).matches]
    assert after == [*before[1:], before[0]]
    # A bag has no sizes at all, which says nothing about stock.
    first.store["available_sizes"] = []
    assert [match.item.item_id for match in match_catalog(items, query).matches] == before


def test_wear_sized_by_age_is_not_offered_to_adults(items):
    polo = next(item for item in items if item.item_id == "polo")
    polo.store["available_sizes"] = polo.store["sizes_in_stock"] = ["4-5", "8-9"]
    found = match_catalog(items, PieceQuery("top", gender="men")).matches
    assert [match.item.item_id for match in found] == ["shirt"]


def test_kinds_are_never_mixed_up(items):
    from dataclasses import replace

    shoes = next(item for item in items if item.item_id == "white_m")
    names = {
        "loafer": "Giày Moca nam",
        "heel": "Giày cao gót mũi nhọn",
        "unclear": "Giày nữ đai khóa",
    }
    stock = [
        replace(shoes, item_id=key, store={**shoes.store, "title_vi": title})
        for key, title in names.items()
    ]
    assert _ids(stock, category="shoes", kind="loafers") == ["loafer"]
    assert _ids(stock, category="shoes", kind="heels") == ["heel"]
    assert sorted(_ids(stock, category="shoes")) == ["heel", "loafer", "unclear"]
    assert match_catalog(stock, PieceQuery("shoes", kind="boots")).emptied_by == "kind"


def test_a_sweater_is_found_even_when_filed_under_outerwear(items):
    from dataclasses import replace

    shirt = next(item for item in items if item.item_id == "shirt")

    def item(item_id: str, category: str, title: str):
        store = {**shirt.store, "title_vi": title}
        return replace(shirt, item_id=item_id, category=category, store=store)

    stock = [
        item("a_filed_apart", "outerwear", "Áo len cổ tròn"),
        item("b_sweater", "top", "Áo len cổ tròn"),
        item("jacket", "outerwear", "Áo khoác gió"),
        item("tee", "top", "Áo thun"),
    ]
    sweater = {"category": "top", "warmth": "warm", "kind": "knitwear"}
    assert _ids(stock, **sweater) == ["a_filed_apart", "b_sweater"], "neither is ranked down"
    assert match_catalog(stock, PieceQuery(**sweater)).matches[0].item is stock[0]
    assert sorted(_ids(stock, category="top")) == ["b_sweater", "tee"]
    assert _ids(stock, category="outerwear", kind="jacket") == ["jacket"]


def test_never_offers_underwear_loungewear_or_dresses_filed_as_tops(items):
    bottoms = match_catalog(items, PieceQuery("bottom", gender="women"), limit=24)
    assert [found.item.item_id for found in bottoms.matches] == ["skirt"]
    assert match_catalog(items, PieceQuery("top", gender="women")).emptied_by == "gender"


def test_camisoles_collected_as_unisex_are_not_offered_to_men(tmp_path):
    ids = ["cami", "tee"]
    pd.DataFrame(
        {"item_id": ids, "category": "top", "gender": "unisex", "formality": "casual",
         "title_vi": ["Áo hai dây lụa", "Áo thun trơn"], "image_path": ""}
    ).to_parquet(tmp_path / "catalog.parquet")  # fmt: skip
    pd.DataFrame(
        {"item_id": ids, "store_id": "yody_vn", "price_vnd": 200_000, "in_stock": True}
    ).to_parquet(tmp_path / "links.parquet")
    loaded = load_catalog_items(tmp_path / "catalog.parquet", tmp_path / "links.parquet")
    assert _ids(loaded, category="top", gender="men") == ["tee"]
    assert set(_ids(loaded, category="top", gender="women")) == {"cami", "tee"}

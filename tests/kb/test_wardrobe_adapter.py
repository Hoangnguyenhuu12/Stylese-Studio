"""Catalog items must read the same here as in the website's closet."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from outfitmatch.kb.schema import ItemRecord
from outfitmatch.kb.wardrobe_adapter import color_distance, describe, to_wardrobe
from outfitmatch.vocab import FORMALITY_SET, WARMTH

EXAMPLES = json.loads(
    (Path(__file__).parents[1] / "data/wardrobe_adapter_examples.json").read_text(encoding="utf-8")
)
UNKNOWN_COLOR = "#8c8c8c"  # what the website shows when no color is known


@pytest.mark.parametrize("example", EXAMPLES, ids=lambda e: f"{e['name']} {e['color']}")
def test_same_answers_as_the_website(example):
    colors = (example["color"],) if example["color"] else ()
    found = describe(example["category"], example["name"], colors)
    assert {
        "colorHex": found.colors[0] if found.colors else UNKNOWN_COLOR,
        "formality": found.formality,
        "warmth": found.warmth,
        "wearableOpen": found.wearable_open,
        "short": found.short,
        "kind": found.kind,
    } == {key: value for key, value in example.items() if key not in ("category", "name", "color")}


def _item(title: str, category: str = "top", **kwargs) -> ItemRecord:
    colors = kwargs.pop("colors", [])
    store = {"title_vi": title, "colors": colors}
    return ItemRecord("x", category, "", [], store, **kwargs)


def test_catalog_formality_wins_over_the_title():
    assert to_wardrobe(_item("Áo thun", formality="smart_casual")).formality == "smart_casual"


def test_season_corrects_only_the_opposite_end():
    def warmth(title: str, *season: str) -> str:
        return to_wardrobe(_item(title, season=list(season))).warmth

    assert warmth("Áo trơn", "winter") == "medium"
    assert warmth("Áo len", "summer") == "medium"
    assert warmth("Áo len", "winter") == "warm"
    assert warmth("Áo trơn", "winter", "summer") == "light"


def test_bags_are_accessories_and_every_color_is_kept():
    bag = to_wardrobe(_item("Túi tote", "bag", colors=["Đen", "lấp lánh", "Be", "đen"]))
    assert bag.category == "accessory"
    assert bag.colors == ("#1c1c1e", "#d9c4a3")
    assert to_wardrobe(_item("Túi tote", "bag")).colors == ()


def test_skirts_and_sandals_are_told_apart():
    def kind(category: str, title: str) -> tuple[bool, bool]:
        found = describe(category, title)
        return found.skirt, found.sandal

    assert kind("bottom", "Chân váy chữ A") == (True, False)
    assert kind("bottom", "Quần tây ống suông") == (False, False)
    assert kind("shoes", "Dép quai ngang") == (False, True)
    assert kind("shoes", "Giày sneaker") == (False, False)
    assert kind("dress", "Váy liền hoa") == (False, False)


def test_missing_text_still_gives_valid_values():
    for category in ("top", "bottom", "dress", "outerwear", "shoes", "bag", "accessory"):
        found = describe(category, "")
        assert found.warmth in WARMTH and found.formality in FORMALITY_SET


def test_color_distance():
    assert color_distance("#1c1c1e", "#1c1c1e") == 0
    assert color_distance("#000000", "#ffffff") == pytest.approx(1, abs=0.01)
    assert color_distance("#1c1c1e", "#1f2a48") == pytest.approx(0.126, abs=0.001)

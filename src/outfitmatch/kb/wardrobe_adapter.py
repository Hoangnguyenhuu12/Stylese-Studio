"""Describe a catalog item the way the personal closet describes clothes.

A port of the item reading in ``web/src/lib/wardrobe/attributes.ts``. The word lists live there
and are exported to ``wardrobe_rules.json``; ``tests/kb/test_wardrobe_adapter.py`` checks that
both sides give the same answers.
"""

from __future__ import annotations

import json
import math
import re
import unicodedata
from dataclasses import asdict, dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

from outfitmatch.kb.schema import ItemRecord
from outfitmatch.vocab import WARMTH

_RULES: dict[str, Any] = json.loads(
    Path(__file__).with_name("wardrobe_rules.json").read_text(encoding="utf-8")
)
#: Kinds a search never mixes up, such as blazers and sweaters.
SEARCH_KINDS = frozenset(kind for rows in _RULES["kinds"].values() for kind, _ in rows)
#: The closet keeps bags with the accessories.
_CLOSET_CATEGORY = {"bag": "accessory"}
_HEX = re.compile(r"#[0-9a-f]{6}(?![0-9a-f])", re.IGNORECASE)
#: Without accents "do" is both "đỏ" (red) and "đồ" (clothes), as in "do ngu".
_CLOTHES_DO = re.compile(r"\bdo (?=(?:ngu|bo|the|lam|boi|lot|tap|mac)\b)")


@dataclass(frozen=True, slots=True)
class WardrobeAttributes:
    """What the outfit matcher needs to know about one item. No photo, no brand."""

    category: str  # closet category: ITEM_CATEGORY without "bag"
    colors: tuple[str, ...]  # "#rrggbb", main color first; empty when no color is known
    formality: str  # FORMALITY
    warmth: str  # WARMTH
    wearable_open: bool  # a shirt that can be worn over another top
    short: bool  # shorts and other bottoms that end above the knee
    skirt: bool
    sandal: bool
    kind: str | None  # one of SEARCH_KINDS; None when the name does not say


# ---------- finding Vietnamese and English words ----------


@dataclass(frozen=True, slots=True)
class _Words:
    words: tuple[str, ...]
    plain: bool  # typed without accents


def _strip(text: str) -> str:
    decomposed = unicodedata.normalize("NFD", text)
    return re.sub("[\u0300-\u036f]", "", decomposed).replace("đ", "d")


def _read(text: str) -> _Words:
    lower = unicodedata.normalize("NFC", text).lower()
    return _Words(
        words=tuple(re.findall(r"[^\W_]+", lower)),
        plain=_strip(lower) == unicodedata.normalize("NFD", lower),
    )


def _index(text: _Words, term: str) -> int:
    """Where a phrase starts, matching whole words, or -1. "=" keeps the accents required."""
    exact = term.startswith("=")
    wanted = term.removeprefix("=").split(" ")
    options = [{word} if exact or not text.plain else {word, _strip(word)} for word in wanted]
    for start in range(len(text.words) - len(wanted) + 1):
        if all(text.words[start + i] in option for i, option in enumerate(options)):
            return start
    return -1


def _has(text: _Words, names: str) -> bool:
    return any(_index(text, term) >= 0 for term in names.split("|"))


# ---------- color ----------


def _mix(color: str, target: int, amount: float) -> str:
    channels = (int(color[i : i + 2], 16) for i in (1, 3, 5))
    mixed = (math.floor(value * (1 - amount) + target * amount + 0.5) for value in channels)
    return "#" + "".join(f"{value:02x}" for value in mixed)


def _find_color(text: _Words, table: list[list[str]]) -> str | None:
    best: tuple[int, int, str] | None = None
    for names, color in table:
        for name in names.split("|"):
            start, length = _index(text, name), len(name.split(" "))
            # The color named first is the main one; "xanh rêu" beats "xanh" at the same place.
            if start >= 0 and (best is None or (start, -length) < (best[0], -best[1])):
                best = (start, length, color)
    if best is None:
        return None
    start, length, color = best
    near = {
        *text.words[start + length : start + length + 1],
        *text.words[max(0, start - 1) : start],
    }

    def beside(words: list[str]) -> bool:
        return any(word in near or (text.plain and _strip(word) in near) for word in words)

    if beside(_RULES["darker"]):
        return _mix(color, 0, 0.35)
    if beside(_RULES["lighter"]):
        return _mix(color, 255, 0.5)
    return color


def _read_color(text: str) -> _Words:
    read = _read(text)
    if not read.plain:
        return read
    return _Words(tuple(_CLOTHES_DO.sub("", " ".join(read.words)).split(" ")), plain=True)


def color_to_hex(text: str) -> str | None:
    """The main color named in a text as "#rrggbb", or None when it names none."""
    written = _HEX.search(text)
    if written:
        return written.group().lower()
    words = _read_color(text)
    return _find_color(words, _RULES["colors"]) or _find_color(words, _RULES["fabricColors"])


def _item_colors(title: str, colors: tuple[str, ...]) -> tuple[str, ...]:
    """Every color the product comes in, else the one in its title."""
    denim = _has(_read(title), _RULES["fabricColors"][0][0])
    found: list[str] = []
    for color in colors:
        # On jeans, plain "blue" means denim blue.
        plain_blue = unicodedata.normalize("NFC", color.strip()).lower() in {"xanh", "blue"}
        value = _RULES["denim"] if denim and plain_blue else color_to_hex(color)
        if value:
            found.append(value)
    if not found:
        if denim and re.search(r"(^|\s)(xanh|blue)$", title.strip(), re.IGNORECASE):
            return (_RULES["denim"],)
        value = color_to_hex(title)
        found = [value] if value else []
    return tuple(dict.fromkeys(found))


# ---------- kind of garment ----------


def _guess_type(name: _Words, category: str) -> tuple[str, int]:
    """Formality and the position in WARMTH that the name suggests."""
    # "Áo dài" is formal; "áo dài tay" is any top with long sleeves.
    ao_dai = _has(name, "áo dài") and not _has(name, "áo dài tay")
    if ao_dai and category in {"dress", "top"}:
        return "formal", 0
    rule = next((rule for rule in _RULES[category] if not rule[0] or _has(name, rule[0])), None)
    formality, warmth = (rule[1], WARMTH.index(rule[2])) if rule else ("casual", 0)
    if category not in {"shoes", "accessory"}:
        warmth += _has(name, _RULES["thick"]) - _has(name, _RULES["thin"])
    return formality, max(0, min(len(WARMTH) - 1, warmth))


def _search_kind(name: _Words, category: str) -> str | None:
    rows = _RULES["kinds"].get(category, [])
    return next((kind for kind, names in rows if not names or _has(name, names)), None)


def _cut_pattern(plain: bool) -> re.Pattern[str]:
    """The word list as one pattern: leftmost wins, then the longest, as on the website."""
    terms = {
        _strip(term) if plain else term: cut
        for cut, names in _RULES["cuts"]
        for term in names.split("|")
    }
    ordered = sorted(terms, key=lambda term: (-len(term.split(" ")), term))
    groups = (f"(?P<{terms[term]}_{i}>{term})" for i, term in enumerate(ordered))
    return re.compile(rf"(?<!\S)(?:{'|'.join(groups)})(?!\S)")


_CUT_PATTERNS = {plain: _cut_pattern(plain) for plain in (False, True)}
#: Parts of a description that speak of something else: what the item is not, other clothes to
#: wear with it, the fabric that keeps its shape, the sleeves, or how to choose a size.
_NOT_ITS_CUT = re.compile(
    r"\b(?:không|chẳng|đừng|tránh)(?: quá| bị| gây| hề)? (?:ôm|rộng|bó|suông)[^.,;\n•▶]*"
    r"|\b(?:phối|mix|kết hợp|mặc|đi|diện) (?:cùng|với|kèm|chung)\b[^.\n•▶]*"
    r"|\b(?:tay|tay áo)(?: dài| ngắn| lửng)? (?:suông|ôm|rộng|loe|regular)\b"
    r"|\((?:form|phom|dáng) (?:rộng|ôm)[^)]*\)?"
)


def _find_cut(text: str) -> str | None:
    words = _read(text)
    found = _CUT_PATTERNS[words.plain].search(" ".join(words.words))
    return found.lastgroup.split("_")[0] if found and found.lastgroup else None


@lru_cache(maxsize=16384)
def read_cut(title: str, description: str = "") -> str | None:
    """How close a garment sits to the body (``CUT``), or None when the shop does not say."""
    return _find_cut(title) or _find_cut(
        _NOT_ITS_CUT.sub(" . ", unicodedata.normalize("NFC", description).lower())
    )


@lru_cache(maxsize=16384)
def describe(
    category: str,
    title: str,
    colors: tuple[str, ...] = (),
    seasons: tuple[str, ...] = (),
    formality: str | None = None,
) -> WardrobeAttributes:
    """Attributes from plain values. ``formality`` replaces the guess from the title."""
    closet_category = _CLOSET_CATEGORY.get(category, category)
    name = _read(title)
    guessed, warmth = _guess_type(name, closet_category)
    # The name says more than the season tag, which only rules out the opposite end.
    if closet_category not in {"shoes", "accessory"}:
        if set(seasons) == {"winter"}:
            warmth = max(warmth, 1)
        elif set(seasons) == {"summer"}:
            warmth = min(warmth, 1)
    opens = _has(name, _RULES["opens"]) or (_has(name, "shirt") and not _has(name, "t shirt"))
    return WardrobeAttributes(
        category=closet_category,
        colors=_item_colors(title, colors),
        formality=formality or guessed,
        warmth=WARMTH[warmth],
        wearable_open=closet_category == "top" and opens,
        short=closet_category == "bottom" and _has(name, _RULES["short"]),
        skirt=closet_category == "bottom" and _has(name, _RULES["skirt"]),
        sandal=closet_category == "shoes" and _has(name, _RULES["sandal"]),
        kind=_search_kind(name, closet_category),
    )


def to_wardrobe(item: ItemRecord) -> WardrobeAttributes:
    """Describe a catalog item. Its own formality tag wins over a guess from the title."""
    return describe(
        item.category,
        str(item.store.get("title_vi") or ""),
        tuple(str(color) for color in item.store.get("colors") or ()),
        tuple(item.season),
        item.formality,
    )


def wardrobe_dict(item: ItemRecord) -> dict[str, Any]:
    """The attributes sent to the website with an item, in the item's main color."""
    found = to_wardrobe(item)
    fields = asdict(found)
    colors = fields.pop("colors")
    del fields["kind"]  # only for searching
    return {**fields, "color_hex": colors[0] if colors else None}


def color_distance(a: str, b: str) -> float:
    """0 for the same color, 1 from black to white; same measure as ``colorDistance`` on the web."""
    one, two = _oklab(a), _oklab(b)
    return math.hypot(one[0] - two[0], 2 * (one[1] - two[1]), 2 * (one[2] - two[2]))


@lru_cache(maxsize=4096)
def _oklab(color: str) -> tuple[float, float, float]:
    channels = (int(color[i : i + 2], 16) / 255 for i in (1, 3, 5))
    r, g, b = (v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in channels)
    long = math.cbrt(0.4122 * r + 0.5363 * g + 0.0815 * b)
    medium = math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b)
    short = math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b)
    return (
        0.2105 * long + 0.7936 * medium - 0.0041 * short,
        1.978 * long - 2.4286 * medium + 0.4506 * short,
        0.0259 * long + 0.7828 * medium - 0.8087 * short,
    )

"""Find real, in-stock catalog items for a piece the personal closet is missing.

Rule-based: hard filters first, then the closest color. It never swaps in another kind of item;
when nothing is left it says which filter was the one too many.
"""

from __future__ import annotations

import math
import re
import unicodedata
from collections.abc import Iterable
from dataclasses import dataclass, field, replace

from outfitmatch.kb.schema import ItemRecord
from outfitmatch.kb.wardrobe_adapter import (
    WardrobeAttributes,
    color_distance,
    read_cut,
    to_wardrobe,
)
from outfitmatch.retrieval import allowed_genders
from outfitmatch.vocab import FORMALITY_RANK, FORMALITY_TOLERANCE, WARMTH

#: Within this a color passes for the one asked for: cream for beige, but not navy for black.
SAME_COLOR = 0.12
#: What one step of formality or warmth counts for against color distance.
_FORMALITY_STEP = 0.15
_WARMTH_STEP = 0.1
_OPEN_MISMATCH = 0.05
#: Another cut than the one asked for, and one the shop does not state.
_CUT_MISMATCH = 0.15
_CUT_UNKNOWN = 0.08
_WITH_CUT = frozenset({"top", "bottom", "dress", "outerwear"})
#: Shops file many sweaters under outerwear, so a search for a knitted top looks there too.
_ALSO_LOOK_IN = {("top", "knitwear"): "outerwear"}
#: A children's size given as an age range, such as 4-5.
_AGE_SIZE = re.compile(r"\d{1,2}\s*-\s*\d{1,2}")

#: Underwear and loungewear, which the catalog files with ordinary trousers and tops.
_NOT_FOR_OUTFITS = re.compile(r"\bquần (?:chip|lót|sịp)\b|\bmặc (?:nhà|lót)\b")
#: Titles of whole dresses; "váy" alone also means a skirt.
_DRESS_TITLE = re.compile(r"^(?:đầm|váy liền|váy đầm)\b")


@dataclass(frozen=True, slots=True)
class PieceQuery:
    """Attributes of the piece to look for; nothing about the user's closet."""

    category: str  # ITEM_CATEGORY
    color_hex: str | None = None
    formality: str | None = None
    warmth: str | None = None
    wearable_open: bool | None = None
    short: bool | None = None
    skirt: bool | None = None
    sandal: bool | None = None
    kind: str | None = None  # one of SEARCH_KINDS
    cut: str | None = None  # CUT; only ranks, since half the items do not state one
    gender: str | None = None
    price_max: int | None = None


@dataclass(frozen=True, slots=True)
class Match:
    """One catalog item that fits, with the color that comes closest."""

    item: ItemRecord
    wardrobe: WardrobeAttributes
    price_vnd: int
    color_hex: str | None


@dataclass(frozen=True, slots=True)
class MatchResult:
    """``color_matched`` is False when only other colors were left."""

    matches: list[Match] = field(default_factory=list)
    total: int = 0
    color_matched: bool = True
    emptied_by: str | None = None  # "category", "gender", "kind", "formality" or "budget"


def current_price(item: ItemRecord) -> int:
    """What the item costs now: the sale price when it is a real discount. 0 when unknown."""
    full = _amount(item.store.get("price_vnd"))
    sale = _amount(item.store.get("sale_price_vnd"))
    return sale if sale and (sale < full or not full) else full


def item_cut(item: ItemRecord) -> str | None:
    """The cut (``CUT``) the shop gives for a garment, None for shoes and bags."""
    if item.category not in _WITH_CUT:
        return None
    return read_cut(str(item.store.get("title_vi") or ""), str(item.store.get("desc_vi") or ""))


def _cut_mismatch(item: ItemRecord, wanted: str | None) -> float:
    if wanted is None:
        return 0.0
    found = item_cut(item)
    return _CUT_UNKNOWN if found is None else _CUT_MISMATCH * (found != wanted)


def _amount(value: object) -> int:
    if not isinstance(value, (int, float)) or not math.isfinite(value) or value <= 0:
        return 0
    return int(value)


def match_catalog(items: Iterable[ItemRecord], query: PieceQuery, limit: int = 12) -> MatchResult:
    """The best items for ``query``, best first, at most ``limit``."""
    genders = allowed_genders(query.gender)
    budget = query.price_max

    def right_formality(found: WardrobeAttributes) -> bool:
        if query.formality is None:
            return True
        gap = FORMALITY_RANK[found.formality] - FORMALITY_RANK[query.formality]
        return abs(gap) <= FORMALITY_TOLERANCE

    categories = {query.category, _ALSO_LOOK_IN.get((query.category, query.kind or ""))}
    left = [item for item in items if item.category in categories and item.store.get("in_stock")]
    left = [item for item in left if not _misfiled(item)]
    if not left:
        return MatchResult(emptied_by="category")
    left = [item for item in left if item.gender in genders]
    if query.gender != "kid":
        left = [item for item in left if not _sized_by_age(item)]
    if not left:
        return MatchResult(emptied_by="gender")
    described = [(item, _describe_as(item, query.category)) for item in left]
    described = [entry for entry in described if _same_kind(entry[1], query)]
    if not described:
        return MatchResult(emptied_by="kind")
    described = [entry for entry in described if right_formality(entry[1])]
    if not described:
        return MatchResult(emptied_by="formality")
    priced = [(item, found, current_price(item)) for item, found in described]
    if budget is not None:
        # An item without a price cannot be promised to fit a budget.
        priced = [entry for entry in priced if 0 < entry[2] <= budget]
        if not priced:
            return MatchResult(emptied_by="budget")

    ranked: list[tuple[float, float, Match]] = []
    for item, found, price in priced:
        color, distance = _closest_color(found.colors, query.color_hex)
        value = distance + _mismatch(found, query) + _cut_mismatch(item, query.cut)
        ranked.append((distance, value, Match(item, found, price, color)))
    near = [entry for entry in ranked if entry[0] <= SAME_COLOR]
    chosen = near or ranked
    # Nothing left to buy in any size goes last, then items without a price among equals; the id
    # keeps the order stable.
    chosen.sort(
        key=lambda e: (
            _no_size_left(e[2].item),
            e[1],
            e[2].price_vnd == 0,
            e[2].price_vnd,
            e[2].item.item_id,
        )
    )
    return MatchResult(
        matches=[entry[2] for entry in chosen[:limit]],
        total=len(chosen),
        color_matched=bool(near),
    )


def _describe_as(item: ItemRecord, category: str) -> WardrobeAttributes:
    """Read a sweater filed under outerwear as a top, so both are ranked alike."""
    return to_wardrobe(item if item.category == category else replace(item, category=category))


def _misfiled(item: ItemRecord) -> bool:
    """Its title says that it is no part of an outfit, or a dress filed as something else."""
    title = unicodedata.normalize("NFC", str(item.store.get("title_vi") or "")).strip().lower()
    if _NOT_FOR_OUTFITS.search(title):
        return True
    return item.category != "dress" and bool(_DRESS_TITLE.search(title))


def _sized_by_age(item: ItemRecord) -> bool:
    """Children's wear that the catalog files under an adult gender."""
    sizes = item.store.get("available_sizes") or item.store.get("sizes_in_stock") or []
    return bool(sizes) and all(_AGE_SIZE.fullmatch(str(size).strip()) for size in sizes)


def _no_size_left(item: ItemRecord) -> bool:
    """The shop lists sizes but none in stock, even though it calls the item available."""
    return bool(item.store.get("available_sizes")) and not item.store.get("sizes_in_stock")


def _same_kind(found: WardrobeAttributes, query: PieceQuery) -> bool:
    pairs = (
        (query.short, found.short),
        (query.skirt, found.skirt),
        (query.sandal, found.sandal),
        (query.kind, found.kind),
    )
    return all(wanted is None or wanted == actual for wanted, actual in pairs)


def _closest_color(colors: tuple[str, ...], wanted: str | None) -> tuple[str | None, float]:
    if wanted is None:
        return (colors[0] if colors else None), 0.0
    if not colors:
        return None, 1.0
    best = min(colors, key=lambda color: color_distance(color, wanted))
    return best, color_distance(best, wanted)


def _mismatch(found: WardrobeAttributes, query: PieceQuery) -> float:
    value = 0.0
    if query.formality is not None:
        gap = FORMALITY_RANK[found.formality] - FORMALITY_RANK[query.formality]
        value += abs(gap) * _FORMALITY_STEP
    if query.warmth is not None:
        value += abs(WARMTH.index(found.warmth) - WARMTH.index(query.warmth)) * _WARMTH_STEP
    if query.wearable_open is not None and found.wearable_open != query.wearable_open:
        value += _OPEN_MISMATCH
    return value

"""Score how well a vision model reads one clothing photo into closet tags.

The model answers with JSON; anything outside the controlled vocabulary counts as wrong and is
never repaired. Used to decide whether Qwen3-VL is good enough to fill in the closet form.
"""

from __future__ import annotations

import json
import math
import re
from collections import Counter
from collections.abc import Iterable, Mapping
from dataclasses import dataclass

from outfitmatch.vocab import FORMALITY, FORMALITY_RANK, ITEM_CATEGORY

#: Basic colors, for this evaluation only (the KB keeps free-form color names).
COLORS: tuple[str, ...] = (
    "black", "white", "grey", "navy", "blue", "green", "red", "pink", "purple", "yellow",
    "orange", "brown", "beige",
)  # fmt: skip
FIELDS: dict[str, tuple[str, ...]] = {
    "category": ITEM_CATEGORY,
    "formality": FORMALITY,
    "color": COLORS,
}
#: Share of photos to get right, from the roadmap (stage 4).
TARGETS: dict[str, float] = {"category": 0.90, "formality": 0.75}

#: What each value covers. The same words as the buttons used to label the photos by hand.
GUIDE = """\
category:
- top: T-shirt, shirt, polo, sweater
- bottom: any trousers, shorts or skirt
- dress: one-piece dress, ao dai
- outerwear: jacket, blazer, puffer
- shoes: sneakers, sandals, heels
- bag: handbag, backpack, wallet, pouch
- accessory: hat, belt, scarf, socks
formality:
- athletic: for the gym, running, football
- casual: T-shirt, jeans, slippers, hoodie
- smart_casual: shirt, polo, chinos, loafers; for the office or a date
- formal: suit, dress shoes, evening gown"""
PROMPT = (
    "The photo shows one clothing item or accessory. Describe that item only, not a person or "
    "the background. Reply with one JSON object and nothing else, with exactly these keys:\n"
    + "\n".join(f'"{name}": one of {", ".join(values)}' for name, values in FIELDS.items())
    + "\nUse the main color.\n"
    + GUIDE
)


def parse_tags(text: str) -> dict[str, str | None]:
    """Read the model's answer. A missing or unknown value becomes None."""
    answer = re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL)
    match = re.search(r"\{.*?\}", answer, flags=re.DOTALL)
    try:
        found = json.loads(match.group()) if match else {}
    except json.JSONDecodeError:
        found = {}
    return {
        name: found[name] if found.get(name) in values else None for name, values in FIELDS.items()
    }


def wilson_interval(right: int, total: int, z: float = 1.96) -> tuple[float, float]:
    """95% range for a share measured on few photos."""
    if not total:
        return 0.0, 1.0
    share = right / total
    middle = share + z * z / (2 * total)
    reach = z * math.sqrt(share * (1 - share) / total + z * z / (4 * total * total))
    return (middle - reach) / (1 + z * z / total), (middle + reach) / (1 + z * z / total)


@dataclass(frozen=True, slots=True)
class FieldScore:
    """Result for one field over all labelled photos."""

    total: int
    right: int
    unusable: int
    low: float
    high: float
    mistakes: list[tuple[str, int]]

    @property
    def accuracy(self) -> float:
        """Share of photos the model got right."""
        return self.right / self.total if self.total else 0.0


def score_tags(
    pairs: Iterable[tuple[Mapping[str, str], Mapping[str, str | None]]],
) -> dict[str, FieldScore]:
    """Compare ``(label, prediction)`` pairs. Photos without a label for a field are skipped.

    ``<field>_also`` in a label may list other right answers, separated by spaces: a grey-blue
    shirt is fairly called blue or grey.
    """
    rows = list(pairs)
    scores: dict[str, FieldScore] = {}
    for name in FIELDS:
        marked = [
            (
                label[name],
                got if got not in (label.get(f"{name}_also") or "").split() else label[name],
            )
            for label, tags in rows
            if label.get(name)
            for got in [tags.get(name)]
        ]
        right = sum(want == got for want, got in marked)
        wrong = Counter(f"{want} -> {got}" for want, got in marked if want != got)
        scores[name] = FieldScore(
            total=len(marked),
            right=right,
            unusable=sum(got is None for _, got in marked),
            low=wilson_interval(right, len(marked))[0],
            high=wilson_interval(right, len(marked))[1],
            mistakes=wrong.most_common(5),
        )
    return scores


def formality_within_one(
    pairs: Iterable[tuple[Mapping[str, str], Mapping[str, str | None]]],
) -> float:
    """Share of formality answers at most one step off, which the outfit matcher tolerates."""
    marked = [
        (label["formality"], tags.get("formality")) for label, tags in pairs if label["formality"]
    ]
    near = sum(
        got is not None and abs(FORMALITY_RANK[want] - FORMALITY_RANK[got]) <= 1
        for want, got in marked
    )
    return near / len(marked) if marked else 0.0

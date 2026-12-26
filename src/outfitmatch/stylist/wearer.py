"""Read from a chat message who the clothes are for.

The search tool has no gender argument, and the fine-tuned model was trained without one, so this
is done with word rules instead of by the model.
"""

from __future__ import annotations

import re
from collections.abc import Iterable

from outfitmatch.stylist.guardrails import strip_accents

# Longest first, so "bé gái" is not read as "gái". Matched word by word.
_TERMS: tuple[tuple[str, str | None], ...] = (
    ("việt nam", None),
    ("miền nam", None),
    ("phía nam", None),
    ("đông nam", None),
    ("tây nam", None),
    ("hà nam", None),
    ("quảng nam", None),
    ("nam định", None),
    ("nam bộ", None),
    ("nam phi", None),
    ("nữ tính", None),
    ("nam tính", None),
    ("bé trai", "kid"),
    ("bé gái", "kid"),
    ("trẻ em", "kid"),
    ("con gái", "women"),
    ("cô gái", "women"),
    ("bạn gái", "women"),
    ("chị gái", "women"),
    ("em gái", "women"),
    ("phụ nữ", "women"),
    ("nữ", "women"),
    ("vợ", "women"),
    ("con trai", "men"),
    ("chàng trai", "men"),
    ("bạn trai", "men"),
    ("anh trai", "men"),
    ("em trai", "men"),
    ("đàn ông", "men"),
    ("nam", "men"),
    ("chồng", "men"),
    ("kids", "kid"),
    ("girlfriend", "women"),
    ("wife", "women"),
    ("woman", "women"),
    ("women", "women"),
    ("womens", "women"),
    ("female", "women"),
    ("girl", "women"),
    ("lady", "women"),
    ("boyfriend", "men"),
    ("husband", "men"),
    ("man", "men"),
    ("men", "men"),
    ("mens", "men"),
    ("male", "men"),
    ("guy", "men"),
)
#: Without accents these mean something else too often: "vo" (shell, sock), "nu", "man" (salty).
_NEEDS_ACCENT = {"vợ"}
#: Unaccented "nam" is also "năm": year, or five.
_YEAR_BEFORE = {"cuoi", "dau", "moi", "tat", "hang", "ca", "giua", "nhieu", "may", "thu"}
_YEAR_AFTER = {"nay", "sau", "ngoai", "moi", "toi", "hoc", "nhat", "tram", "muoi", "bo", "cai"}
#: Words before a person who only comes along: "đi chơi với bạn trai".
_COMPANION = {"với", "cùng", "gặp", "rủ", "hẹn", "hò", "with", "meet", "meeting", "and"}
_NOT = {"không", "đừng", "chẳng", "ko", "not", "no", "khỏi", "tránh"}
_IS = {"là", "am", "im"}


def _mentions(text: str) -> list[tuple[str, bool]]:
    """Each gender named for the wearer, and whether it says who the wearer is ("mình là nữ")."""
    words = re.findall(r"[^\W_]+", re.sub(r"['\u2019]", "", text.lower()))
    plain = text.lower() == strip_accents(text)

    def fold(items: Iterable[str]) -> set[str]:
        return {strip_accents(item) for item in items} if plain else set(items)

    terms = [
        ((strip_accents(term) if plain else term).split(), gender)
        for term, gender in _TERMS
        if not (plain and term in _NEEDS_ACCENT)
    ]
    companion, negation, copula = fold(_COMPANION), fold(_NOT), fold(_IS)
    found: list[tuple[str, bool]] = []
    at = 0
    while at < len(words):
        match = next((entry for entry in terms if words[at : at + len(entry[0])] == entry[0]), None)
        if match is None:
            at += 1
            continue
        parts, gender = match
        before, end = words[max(0, at - 3) : at], at + len(parts)
        year = plain and parts == ["nam"]
        if year:
            previous = words[at - 1] if at else ""
            following = words[end] if end < len(words) else ""
            year = previous in _YEAR_BEFORE or previous.isdigit() or following in _YEAR_AFTER
        if gender and not year and not companion & set(before) and not negation & set(before):
            found.append((gender, bool(copula & set(before[-2:]))))
        at = end
    return found


def gender_in_text(text: str) -> str | None:
    """``men``, ``women`` or ``kid`` when the text says who will wear the clothes, else None."""
    mentions = _mentions(text)
    # "Sao toàn đồ nam, mình là nữ mà": who the person is counts more than other mentions.
    stated = {gender for gender, is_wearer in mentions if is_wearer}
    genders = stated or {gender for gender, _ in mentions}
    return genders.pop() if len(genders) == 1 else None


def wearer_gender(message: str, history: Iterable[dict[str, str]] | None = None) -> str | None:
    """The latest gender the user mentioned in this conversation, or None."""
    said = [turn.get("content", "") for turn in history or [] if turn.get("role") == "user"]
    return next(filter(None, map(gender_in_text, [message, *reversed(said)])), None)

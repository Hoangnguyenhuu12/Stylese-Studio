"""Who the clothes are for, read from chat messages."""

from __future__ import annotations

import pytest

from outfitmatch.stylist.wearer import gender_in_text, wearer_gender


@pytest.mark.parametrize(
    ("text", "gender"),
    [
        ("Mình là nữ, tìm cho mình bộ đồ đi làm lịch sự", "women"),
        ("minh la nu, tim do di lam", "women"),
        ("em là con gái ạ", "women"),
        ("Tìm đồ nam đi tiệc", "men"),
        ("do nam di lam", "men"),
        ("Sao toàn đồ nam vậy, mình là nữ mà", "women"),
        ("mình không phải nam, mình là nữ", "women"),
        ("Chọn đồ tặng bạn trai", "men"),
        ("đồ cho vợ đi đám cưới", "women"),
        ("váy cho bé gái", "kid"),
        ("I'm a woman looking for office wear", "women"),
        ("men's outfit for a date", "men"),
        # Someone who only comes along says nothing about the wearer.
        ("đi chơi với bạn trai mặc gì", None),
        ("hẹn hò với bạn gái mặc gì đẹp", None),
        ("dinner with my husband", None),
        # Look-alike words.
        ("phong cách nữ tính", None),
        ("du lịch miền Nam Việt Nam", None),
        ("tiệc cuối năm nay mặc gì", None),
        ("tiec cuoi nam nay mac gi", None),
        ("mua 5 nam truoc", None),
        ("đồ nam hay đồ nữ đều được", None),
        ("đi làm mặc gì", None),
        ("", None),
    ],
)
def test_reads_the_wearer(text, gender):
    assert gender_in_text(text) == gender


def test_the_latest_mention_counts_and_only_the_users_words():
    history = [
        {"role": "user", "content": "mình là nữ"},
        {"role": "assistant", "content": "Gợi ý đồ nam cho bạn"},
    ]
    assert wearer_gender("đổi sang phong cách Hàn", history) == "women"
    assert wearer_gender("giờ tìm đồ nam cho anh trai", history) == "men"
    assert wearer_gender("đi làm mặc gì", None) is None

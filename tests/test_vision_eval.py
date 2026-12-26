"""Vision tagging evaluation: reading answers, scoring, and one run against a fake server."""

from __future__ import annotations

import base64
import csv
import io
import json

import httpx
import pandas as pd
import pytest
from PIL import Image
from scripts.stylist import eval_vision_tagging as script

from outfitmatch.stylist.vision_eval import (
    formality_within_one,
    parse_tags,
    score_tags,
    wilson_interval,
)

GOOD = {"category": "top", "formality": "casual", "color": "navy"}


def test_parse_reads_json_in_a_fence_or_after_thinking():
    text = json.dumps(GOOD)
    assert parse_tags(f"```json\n{text}\n```") == GOOD
    assert parse_tags(f'<think>maybe {{"category": "bag"}}</think>{text}') == GOOD


@pytest.mark.parametrize("text", ["", "It is a shirt", '{"category": ', '{"category": ["top"]}'])
def test_parse_never_guesses(text):
    if text.startswith('{"category": ['):
        assert parse_tags(text)["category"] is None
    else:
        assert set(parse_tags(text).values()) == {None}


def test_unknown_values_count_as_wrong():
    tags = parse_tags('{"category": "shirt", "formality": "formal", "color": "navy"}')
    pairs = [(GOOD, tags), (GOOD, GOOD), ({**GOOD, "color": ""}, GOOD)]
    scores = score_tags(pairs)
    assert (scores["category"].right, scores["category"].unusable) == (2, 1)
    assert scores["category"].mistakes == [("top -> None", 1)]
    assert scores["color"].total == 2
    assert formality_within_one(pairs) == pytest.approx(2 / 3)


def test_wilson_interval_is_wide_for_few_photos():
    low, high = wilson_interval(90, 100)
    assert low == pytest.approx(0.826, abs=0.002) and high == pytest.approx(0.945, abs=0.002)
    assert wilson_interval(0, 0) == (0.0, 1.0)


@pytest.fixture
def project(tmp_path, monkeypatch):
    """Two made-up photos and a catalog that lists them."""
    monkeypatch.setattr(script, "ROOT", tmp_path)
    for name in ("a", "b"):
        Image.new("RGBA", (900, 600), (20, 30, 90, 128)).save(tmp_path / f"{name}.png")
    rows = [
        {"image_path": f"{name}.png", "category": kind, "formality": "casual", "title_vi": "Mẫu"}
        for name, kind in (("a", "top"), ("b", "bag"), ("missing", "shoes"))
    ]
    pd.DataFrame(rows).to_parquet(tmp_path / "catalog.parquet")
    return tmp_path


def test_sheet_then_run(project, monkeypatch):
    sheet = project / "eval" / "labels.csv"
    assert script.make_sheet(project / "catalog.parquet", sheet, 10, seed=1) == 2
    with pytest.raises(SystemExit, match="already exists"):
        script.make_sheet(project / "catalog.parquet", sheet, 10, seed=1)
    with pytest.raises(SystemExit, match="checked=yes"):
        script.run(sheet, "m", "http://test/v1", None)

    with sheet.open(newline="", encoding="utf-8-sig") as file:
        rows = list(csv.DictReader(file))
    with sheet.open("w", newline="", encoding="utf-8-sig") as file:
        writer = csv.DictWriter(file, rows[0].keys())
        writer.writeheader()
        writer.writerows({**row, "color": "navy", "checked": "yes"} for row in rows)

    asked = []

    def answer(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        url = body["messages"][0]["content"][0]["image_url"]["url"]
        asked.append(Image.open(io.BytesIO(base64.b64decode(url.split(",")[1]))).size)
        return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps(GOOD)}}]})

    real = httpx.Client
    fake = httpx.MockTransport(answer)
    monkeypatch.setattr(script.httpx, "Client", lambda **kw: real(transport=fake, **kw))
    report = script.run(sheet, "m:1", "http://test/v1", None)
    assert asked == [(768, 512)] * 2
    assert report["fields"]["category"]["accuracy"] == 0.5
    assert report["fields"]["color"]["accuracy"] == 1.0
    assert script.run(sheet, "m:1", "http://test/v1", None) == report
    assert len(asked) == 2, "answers already kept are not asked again"


def test_unknown_label_stops_the_run(tmp_path):
    sheet = tmp_path / "labels.csv"
    sheet.write_text("image,category,formality,color,checked\na.png,shirt,,,yes\n", "utf-8")
    with pytest.raises(SystemExit, match="shirt"):
        script.read_labels(sheet)


def test_an_in_between_color_accepts_either_name() -> None:
    label = {"category": "top", "formality": "casual", "color": "green", "color_also": "blue grey"}
    answers = [{"color": "grey"}, {"color": "green"}, {"color": "red"}, {"color": None}]
    score = score_tags([(label, answer) for answer in answers])["color"]
    assert (score.right, score.total, score.unusable) == (2, 4, 1)

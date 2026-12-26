#!/usr/bin/env python
"""Measure how well a vision model reads clothing photos, against labels checked by hand.

1. Make a sheet to label (values are suggestions from the catalog; a person must correct them
   and set ``checked`` to ``yes``):
     uv run python -m scripts.stylist.eval_vision_tagging sheet --count 100
2. Ask a model behind an OpenAI-compatible server (Ollama, vLLM; vLLM can also serve the LoRA):
     uv run python -m scripts.stylist.eval_vision_tagging run --model qwen3-vl:8b-instruct-q4_K_M

Photos are sent only to ``--base-url``, by default this computer. Stopping and starting again
continues where it left off.
"""

from __future__ import annotations

import argparse
import base64
import csv
import io
import json
import os
import statistics
import time
from pathlib import Path
from typing import Any

import httpx
from PIL import Image, ImageOps

from outfitmatch.stylist.vision_eval import (
    FIELDS,
    PROMPT,
    TARGETS,
    formality_within_one,
    parse_tags,
    score_tags,
)

ROOT = Path(__file__).resolve().parents[2]
CATALOG = ROOT / "data/custom/catalog/catalog_metadata.parquet"
FOLDER = ROOT / "data/eval/vision_tagging"
MAX_SIDE = 768


def make_sheet(catalog: Path, sheet: Path, count: int, seed: int) -> int:
    """Write a label sheet with the same number of photos per category."""
    import pandas as pd

    if sheet.exists():
        raise SystemExit(f"{sheet} already exists; it may hold labels made by hand.")
    items = pd.read_parquet(catalog)
    items = items[items["image_path"].map(lambda path: (ROOT / str(path)).is_file())]
    per_category = -(-count // max(1, items["category"].nunique()))
    picked = items.sample(frac=1, random_state=seed).groupby("category").head(per_category)
    sheet.parent.mkdir(parents=True, exist_ok=True)
    with sheet.open("w", newline="", encoding="utf-8-sig") as file:
        writer = csv.writer(file)
        writer.writerow(["image", *FIELDS, "checked", "note"])
        for row in picked.head(count).itertuples():
            writer.writerow([row.image_path, row.category, row.formality, "", "", row.title_vi])
    return min(count, len(picked))


def read_labels(sheet: Path) -> list[dict[str, str]]:
    """Rows a person has checked. An unknown value stops the run: it would skew the score."""
    with sheet.open(newline="", encoding="utf-8-sig") as file:
        rows = [row for row in csv.DictReader(file) if row["checked"].strip().lower() == "yes"]
    for row in rows:
        for name, values in FIELDS.items():
            row[name] = row[name].strip()
            if row[name] and row[name] not in values:
                raise SystemExit(f"{row['image']}: {name}={row[name]!r} is not in {values}")
    return rows


def encode_photo(path: Path) -> str:
    """Shrink and re-encode, which also drops hidden data such as the place it was taken."""
    with Image.open(path) as photo:
        picture = ImageOps.exif_transpose(photo).convert("RGBA")
    picture.thumbnail((MAX_SIDE, MAX_SIDE))
    ground = Image.new("RGB", picture.size, "white")
    ground.paste(picture, mask=picture.getchannel("A"))
    buffer = io.BytesIO()
    ground.save(buffer, "JPEG", quality=90)
    return "data:image/jpeg;base64," + base64.b64encode(buffer.getvalue()).decode()


def ask(client: httpx.Client, model: str, path: Path) -> str:
    """One photo, one answer."""
    content: list[dict[str, Any]] = [
        {"type": "image_url", "image_url": {"url": encode_photo(path)}},
        {"type": "text", "text": PROMPT},
    ]
    body = {
        "model": model,
        "messages": [{"role": "user", "content": content}],
        "temperature": 0,
        "max_tokens": 200,
    }
    reply = client.post("chat/completions", json=body)
    reply.raise_for_status()
    return reply.json()["choices"][0]["message"]["content"] or ""


def run(sheet: Path, model: str, base_url: str, limit: int | None) -> dict[str, Any]:
    """Ask about every labelled photo, then score. Answers are kept per model."""
    labels = read_labels(sheet)[:limit]
    if not labels:
        raise SystemExit(f"No row in {sheet} is marked checked=yes yet.")
    name = "".join(char if char.isalnum() else "_" for char in model)
    answers = sheet.parent / f"answers_{name}.jsonl"
    done: dict[str, dict[str, Any]] = {}
    if answers.exists():
        lines = answers.read_text(encoding="utf-8").splitlines()
        done = {row["image"]: row for row in map(json.loads, lines)}
    key = os.getenv("STYLIST_API_KEY", "none")
    with (
        httpx.Client(
            base_url=base_url.rstrip("/") + "/",
            timeout=600,
            headers={"Authorization": f"Bearer {key}"},
        ) as client,
        answers.open("a", encoding="utf-8") as file,
    ):
        for number, label in enumerate(labels, 1):
            image = label["image"]
            if image in done:
                continue
            start = time.perf_counter()
            text = ask(client, model, ROOT / image)
            seconds = round(time.perf_counter() - start, 2)
            done[image] = {"image": image, "seconds": seconds, "text": text}
            file.write(json.dumps(done[image], ensure_ascii=False) + "\n")
            file.flush()
            print(f"{number}/{len(labels)} {seconds}s", flush=True)
    pairs = [(label, parse_tags(done[label["image"]]["text"])) for label in labels]
    scores = score_tags(pairs)
    report = {
        "model": model,
        "photos": len(labels),
        "median_seconds": statistics.median(done[label["image"]]["seconds"] for label in labels),
        "formality_within_one": round(formality_within_one(pairs), 3),
        "fields": {
            field: {
                "accuracy": round(score.accuracy, 3),
                "range_95": [round(score.low, 3), round(score.high, 3)],
                "photos": score.total,
                "unusable": score.unusable,
                "target": TARGETS.get(field),
                "common_mistakes": score.mistakes,
            }
            for field, score in scores.items()
        },
    }
    (sheet.parent / f"report_{name}.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return report


def main() -> None:
    """Command line entry point."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sheet", type=Path, default=FOLDER / "labels.csv")
    steps = parser.add_subparsers(dest="step", required=True)
    sheet = steps.add_parser("sheet")
    sheet.add_argument("--catalog", type=Path, default=CATALOG)
    sheet.add_argument("--count", type=int, default=100)
    sheet.add_argument("--seed", type=int, default=7)
    ask_model = steps.add_parser("run")
    ask_model.add_argument("--model", required=True)
    ask_model.add_argument("--base-url", default="http://127.0.0.1:11434/v1")
    ask_model.add_argument("--limit", type=int)
    args = parser.parse_args()
    if args.step == "sheet":
        made = make_sheet(args.catalog, args.sheet, args.count, args.seed)
        print(f"{made} photos to check in {args.sheet}")
    else:
        report = run(args.sheet, args.model, args.base_url, args.limit)
        print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

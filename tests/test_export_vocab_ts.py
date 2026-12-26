"""The website's copy of the vocabulary must match vocab.py."""

from __future__ import annotations

from scripts.export_vocab_ts import NAMES, TARGET, render


def test_generated_file_is_up_to_date():
    assert TARGET.read_text(encoding="utf-8") == render(), (
        "vocab.py changed: run `uv run python -m scripts.export_vocab_ts`"
    )


def test_every_list_is_exported():
    assert [line.split()[2] for line in render().splitlines()[1:]] == list(NAMES)

#!/usr/bin/env python
"""Write the parts of ``vocab.py`` the website uses to ``web/src/lib/vocab.generated.ts``.

Run after changing ``vocab.py``; ``tests/test_export_vocab_ts.py`` fails when the file is old:
  uv run python -m scripts.export_vocab_ts
"""

from __future__ import annotations

from pathlib import Path

from outfitmatch import vocab

TARGET = Path(__file__).resolve().parents[1] / "web/src/lib/vocab.generated.ts"
NAMES = ("CUT", "FORMALITY", "OCCASION", "STYLE", "WARDROBE_CONTEXT", "WARMTH", "WEATHER")


def render() -> str:
    """The whole file as text."""
    lines = [
        "// Generated from src/outfitmatch/vocab.py by scripts/export_vocab_ts.py. Do not edit."
    ]
    for name in NAMES:
        values = ", ".join(f'"{value}"' for value in getattr(vocab, name))
        lines.append(f"export const {name} = [{values}] as const;")
    return "\n".join(lines) + "\n"


def main() -> None:
    """Command line entry point."""
    TARGET.write_text(render(), encoding="utf-8", newline="\n")
    print(f"Wrote {TARGET}")


if __name__ == "__main__":
    main()

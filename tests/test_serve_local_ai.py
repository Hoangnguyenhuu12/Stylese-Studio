"""The switch for the local AI must never lead to a paid service."""

from __future__ import annotations

from scripts import serve_local_ai

from outfitmatch.stylist.advice import resolve_local_ai
from outfitmatch.stylist.remote import resolve_remote_stylist_configs


def test_every_ai_feature_uses_this_computer_only(monkeypatch):
    for name in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "OPENAI_API_KEY", "STYLIST_API_KEY"):
        monkeypatch.setenv(name, "paid-key")
    monkeypatch.setenv("STYLIST_PROVIDER", "gemini")
    monkeypatch.setenv("STYLIST_API_BASE", "https://api.openai.com/v1")
    for name, value in serve_local_ai.local_environment("stub:8b").items():
        monkeypatch.setenv(name, value)

    [chat] = resolve_remote_stylist_configs()
    assert (chat.api_base, chat.model, chat.api_key) == (
        "http://127.0.0.1:11434/v1",
        "stub:8b",
        "",
    )
    advice = resolve_local_ai()
    assert advice is not None and advice.url == "http://127.0.0.1:11434"

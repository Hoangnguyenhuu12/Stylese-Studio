"""Read one clothing photo with a vision model, for the closet form.

Off until ``VISION_MODEL`` is set. It has its own settings and never borrows the chat model's: a
photo must not reach a provider that was only chosen for text. The photo is held in memory for one
request; it is not stored and not logged.
"""

from __future__ import annotations

import base64
import io
import os
import threading
import time
from collections import deque
from dataclasses import dataclass
from typing import Any
from urllib.parse import urlsplit

import httpx
from PIL import Image, ImageOps

from outfitmatch.stylist.vision_eval import PROMPT, parse_tags

#: Longest side sent to the model, in pixels.
MAX_SIDE = 768
#: Largest upload accepted. The website shrinks photos to well below this.
MAX_PHOTO_BYTES = 4 * 1024 * 1024
#: Largest picture opened. A small file can unpack into a huge one.
MAX_PIXELS = 40_000_000
PHOTO_FORMATS = ("JPEG", "PNG", "WEBP")


class UnreadablePhotoError(ValueError):
    """The upload is not a picture we can open."""


class VisionUnavailableError(RuntimeError):
    """The model did not give a usable answer."""


@dataclass(frozen=True, slots=True)
class VisionConfig:
    """Where photos are sent: any server that speaks the OpenAI chat format."""

    model: str
    api_base: str
    api_key: str = ""
    timeout_s: float = 60.0

    @property
    def on_this_server(self) -> bool:
        """True when the photo goes no further than the machine running this API."""
        return urlsplit(self.api_base).hostname in {"localhost", "127.0.0.1", "::1"}


def _number(name: str, default: float) -> float:
    try:
        return max(0.0, float(os.getenv(name, "")))
    except ValueError:
        return default


def resolve_vision_config() -> VisionConfig | None:
    """Settings from the environment, or None when photo reading is off."""
    model = os.getenv("VISION_MODEL", "").strip()
    base = os.getenv("VISION_API_BASE", "").strip().rstrip("/")
    if not model or not base:
        return None
    return VisionConfig(
        model=model,
        api_base=base,
        api_key=os.getenv("VISION_API_KEY", "").strip(),
        timeout_s=max(5.0, _number("VISION_TIMEOUT_S", 60.0)),
    )


class CallLimit:
    """At most ``per_minute`` and ``per_day`` calls, counted per server process."""

    def __init__(self, per_minute: int, per_day: int) -> None:
        self._limits = ((60.0, per_minute), (86_400.0, per_day))
        self._calls: deque[float] = deque()
        self._lock = threading.Lock()

    def take(self, now: float | None = None) -> int:
        """Count one call and return 0, or return how many seconds to wait."""
        now = time.monotonic() if now is None else now
        with self._lock:
            while self._calls and now - self._calls[0] >= 86_400.0:
                self._calls.popleft()
            for span, most in self._limits:
                if most <= 0:
                    return int(span)
                recent = [call for call in self._calls if now - call < span]
                if len(recent) >= most:
                    return max(1, int(span - (now - recent[-most])) + 1)
            self._calls.append(now)
        return 0


def limit_from_env() -> CallLimit:
    """``VISION_PER_MINUTE`` (10) and ``VISION_PER_DAY`` (300) cap what the photos can cost."""
    return CallLimit(int(_number("VISION_PER_MINUTE", 10)), int(_number("VISION_PER_DAY", 300)))


def encode_photo(photo: bytes) -> str:
    """Shrink and re-encode, which also drops hidden data such as the place it was taken."""
    try:
        with Image.open(io.BytesIO(photo), formats=PHOTO_FORMATS) as opened:
            if opened.width * opened.height > MAX_PIXELS:
                raise UnreadablePhotoError("The picture is too large")
            picture = ImageOps.exif_transpose(opened).convert("RGBA")
    except UnreadablePhotoError:
        raise
    except Exception as error:  # Pillow raises many kinds for damaged files.
        raise UnreadablePhotoError("The file is not a readable picture") from error
    picture.thumbnail((MAX_SIDE, MAX_SIDE))
    ground = Image.new("RGB", picture.size, "white")
    ground.paste(picture, mask=picture.getchannel("A"))
    buffer = io.BytesIO()
    ground.save(buffer, "JPEG", quality=90)
    return "data:image/jpeg;base64," + base64.b64encode(buffer.getvalue()).decode()


def ask_about_photo(client: httpx.Client, model: str, photo: bytes) -> str:
    """One photo, one raw answer."""
    content: list[dict[str, Any]] = [
        {"type": "image_url", "image_url": {"url": encode_photo(photo)}},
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


def vision_client(config: VisionConfig) -> httpx.Client:
    """A client for the configured server."""
    headers = {"Authorization": f"Bearer {config.api_key}"} if config.api_key else {}
    return httpx.Client(
        base_url=config.api_base.rstrip("/") + "/", timeout=config.timeout_s, headers=headers
    )


def tag_photo(config: VisionConfig, photo: bytes) -> dict[str, str | None]:
    """Closet tags for one photo. A value outside the controlled vocabulary comes back as None."""
    try:
        with vision_client(config) as client:
            text = ask_about_photo(client, config.model, photo)
    except UnreadablePhotoError:
        raise
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError) as error:
        raise VisionUnavailableError(type(error).__name__) from None
    tags = parse_tags(text)
    if not any(tags.values()):
        raise VisionUnavailableError("No usable value in the answer")
    return tags

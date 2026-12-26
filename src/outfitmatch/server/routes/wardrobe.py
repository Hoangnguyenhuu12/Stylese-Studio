"""/api/wardrobe — photo reading (``/tag``) and written advice (``/advice``) for the closet.

The website sends a photo only after the user agrees. Photos and closet items are not stored and
not logged.
"""

from __future__ import annotations

import json
import logging
from collections.abc import AsyncIterator
from contextlib import aclosing
from typing import Annotated

from fastapi import APIRouter, Body, HTTPException, Request
from fastapi.responses import StreamingResponse
from starlette.concurrency import run_in_threadpool

from outfitmatch.server.schemas import (
    AdviceRequest,
    AdviceStatusDTO,
    PhotoTagsDTO,
    PhotoTagStatusDTO,
)
from outfitmatch.stylist.advice import (
    LocalAiUnavailableError,
    is_ready,
    resolve_local_ai,
    stream_advice,
)
from outfitmatch.stylist.vision import (
    MAX_PHOTO_BYTES,
    CallLimit,
    UnreadablePhotoError,
    VisionUnavailableError,
    limit_from_env,
    resolve_vision_config,
    tag_photo,
)

logger = logging.getLogger(__name__)
router = APIRouter()
_limit: CallLimit | None = None


def _calls() -> CallLimit:
    global _limit
    if _limit is None:
        _limit = limit_from_env()
    return _limit


@router.get("/tag")
def tag_status() -> PhotoTagStatusDTO:
    """Whether photo reading is on, and whether photos leave this server for an outside service."""
    config = resolve_vision_config()
    return PhotoTagStatusDTO(
        available=config is not None, external=config is not None and not config.on_this_server
    )


@router.post("/tag")
async def tag(request: Request) -> PhotoTagsDTO:
    """Type and formality of the item in the photo. The body is the picture itself."""
    config = resolve_vision_config()
    if config is None:
        raise HTTPException(status_code=503, detail="Photo reading is off")
    if not request.headers.get("content-type", "").startswith("image/"):
        raise HTTPException(status_code=415, detail="Send one picture")
    photo = bytearray()
    async for part in request.stream():
        photo += part
        if len(photo) > MAX_PHOTO_BYTES:
            raise HTTPException(status_code=413, detail="The picture is too large")
    if not photo:
        raise HTTPException(status_code=422, detail="The picture is empty")
    wait = _calls().take()
    if wait:
        raise HTTPException(
            status_code=429, detail="Too many photos", headers={"Retry-After": str(wait)}
        )
    try:
        tags = await run_in_threadpool(tag_photo, config, bytes(photo))
    except UnreadablePhotoError:
        raise HTTPException(status_code=422, detail="The picture could not be read") from None
    except VisionUnavailableError as error:
        logger.warning("Photo reading failed: %s", error)
        raise HTTPException(status_code=502, detail="The model did not answer") from None
    return PhotoTagsDTO.model_validate(tags)


@router.get("/advice")
async def advice_status() -> AdviceStatusDTO:
    """Whether a model on this computer is switched on."""
    config = resolve_local_ai()
    return AdviceStatusDTO(available=config is not None and await is_ready(config))


@router.post("/advice")
async def advice(
    request: Annotated[AdviceRequest, Body(discriminator="kind")],
) -> StreamingResponse:
    """Stream a few sentences: ``text`` events, then ``done``, or ``error`` if the model stops."""
    config = resolve_local_ai()
    if config is None or not await is_ready(config):
        raise HTTPException(status_code=503, detail="The local model is off")

    async def events() -> AsyncIterator[str]:
        try:
            async with aclosing(stream_advice(config, request)) as parts:
                async for text in parts:
                    yield f"event: text\ndata: {json.dumps(text, ensure_ascii=False)}\n\n"
        except LocalAiUnavailableError as error:
            logger.warning("Local advice failed: %s", error)
            yield 'event: error\ndata: "The model stopped"\n\n'
            return
        yield "event: done\ndata: {}\n\n"

    return StreamingResponse(events(), media_type="text/event-stream")

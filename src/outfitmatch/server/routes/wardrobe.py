"""/api/wardrobe/tag — read one clothing photo for the closet form.

The website sends a photo only after the user agrees. It is not stored and not logged.
"""

from __future__ import annotations

import logging

from fastapi import APIRouter, HTTPException, Request
from starlette.concurrency import run_in_threadpool

from outfitmatch.server.schemas import PhotoTagsDTO, PhotoTagStatusDTO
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

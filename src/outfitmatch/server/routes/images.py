"""GET /api/images/{item_id} — serve a catalog product photo."""

from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

router = APIRouter()

# Windows has no registry entry for WebP, so do not rely on ``mimetypes`` guessing.
_MEDIA_TYPES = {
    ".webp": "image/webp",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
}


@router.get("/{item_id}")
def get_item_image(item_id: str) -> FileResponse:
    """Return the photo of a known catalog item, or 404 when it is not on disk."""
    from scripts.data.scrape.base import CATALOG_DIR

    from outfitmatch.server.deps import get_graph

    try:
        image_path = get_graph().item(item_id).image_path
    except KeyError:
        raise HTTPException(status_code=404, detail="Item not found") from None

    # Only the file name is trusted: the catalog may hold paths from another machine.
    name = Path(image_path.replace("\\", "/")).name
    path = CATALOG_DIR / "images" / name
    media_type = _MEDIA_TYPES.get(path.suffix.lower())
    if media_type is None or not path.is_file():
        raise HTTPException(status_code=404, detail="Image not available")
    return FileResponse(
        path, media_type=media_type, headers={"Cache-Control": "public, max-age=86400"}
    )

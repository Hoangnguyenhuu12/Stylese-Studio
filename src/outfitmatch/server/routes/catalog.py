"""POST /api/catalog/match — real items for a piece missing from the personal closet."""

from __future__ import annotations

from urllib.parse import urlsplit

from fastapi import APIRouter

from outfitmatch.server.schemas import (
    CatalogItemDTO,
    CatalogMatchRequestDTO,
    CatalogMatchResponseDTO,
    WardrobeAttributesDTO,
)

router = APIRouter()


def _web_link(url: object) -> str:
    """The link when it leads to a web page, else empty: the catalog is scraped."""
    text = str(url or "")
    try:
        parts = urlsplit(text)
    except ValueError:
        return ""
    return text if parts.scheme in {"http", "https"} and parts.netloc else ""


@router.post("/match")
def match(req: CatalogMatchRequestDTO) -> CatalogMatchResponseDTO:
    """Search by attributes only; the request has no room for photos, names or the closet."""
    from outfitmatch.catalog_match import PieceQuery, item_cut, match_catalog
    from outfitmatch.kb.wardrobe_adapter import wardrobe_dict
    from outfitmatch.quiz.sizing import suggest_size
    from outfitmatch.server.deps import get_graph

    query = PieceQuery(**req.model_dump(exclude={"height_cm", "weight_kg", "limit"}))
    result = match_catalog(get_graph()._items.values(), query, limit=req.limit)
    items = []
    for found in result.matches:
        store = found.item.store
        sizes = [str(size) for size in store.get("sizes_in_stock") or []]
        items.append(
            CatalogItemDTO(
                item_id=found.item.item_id,
                catalog_category=found.item.category,
                title_vi=store.get("title_vi") or "",
                price_vnd=found.price_vnd or None,
                store_name=store.get("store_name") or "",
                product_url=_web_link(store.get("product_url")),
                has_image=bool(found.item.image_path),
                gender=found.item.gender,
                sizes_in_stock=sizes,
                suggested_size=suggest_size(
                    found.item.category,
                    # Unisex cuts follow the wearer.
                    req.gender or found.item.gender,
                    req.height_cm,
                    req.weight_kg,
                    sizes,
                ),
                cut=item_cut(found.item),
                several_colors=len(found.wardrobe.colors) > 1,
                # The color that matched, not the main one.
                wardrobe=WardrobeAttributesDTO(
                    **{**wardrobe_dict(found.item), "color_hex": found.color_hex}
                ),
            )
        )
    return CatalogMatchResponseDTO(
        items=items,
        total=result.total,
        color_matched=result.color_matched,
        emptied_by=result.emptied_by,
    )

"""Pydantic schemas for FastAPI request/response validation."""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator

# These mirror vocab.py (checked by tests).
Gender = Literal["men", "women", "unisex", "kid"]
ItemCategory = Literal["top", "bottom", "dress", "outerwear", "shoes", "bag", "accessory"]
Formality = Literal["athletic", "casual", "smart_casual", "formal"]
Warmth = Literal["light", "medium", "warm"]
Cut = Literal["slim", "regular", "loose"]
Weather = Literal["hot", "mild", "cool", "cold", "rainy"]
WardrobeContext = Literal[
    "office",
    "interview",
    "school",
    "date",
    "cafe_hangout",
    "party",
    "wedding",
    "travel",
    "home_casual",
    "workout",
]
ItemName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class ChatRequest(BaseModel):
    """POST /api/chat — conversational stylist."""

    message: str = Field(min_length=1, max_length=2000, description="User message in Vietnamese")
    conversation_id: str | None = Field(None, description="Optional session ID")
    quiz_answers: dict | None = Field(None, description="Onboarding quiz answers")
    history: list[dict[str, str]] = Field(default_factory=list, max_length=20)
    closet_items: list[dict[str, str]] = Field(default_factory=list, max_length=40)


class WardrobeAttributesDTO(BaseModel):
    """A catalog item in the terms of the personal closet."""

    category: str
    color_hex: str | None
    formality: str
    warmth: str
    wearable_open: bool
    short: bool
    skirt: bool
    sandal: bool


class PhotoTagStatusDTO(BaseModel):
    """GET /api/wardrobe/tag."""

    available: bool
    external: bool = Field(description="Photos are passed on to a service outside this server")


class PhotoTagsDTO(BaseModel):
    """What the model read from one clothing photo. Null: it gave no usable value."""

    category: ItemCategory | None
    formality: Formality | None


class AdvicePieceDTO(BaseModel):
    """One closet item, without its photo."""

    name: ItemName
    category: ItemCategory
    formality: Formality
    warmth: Warmth


class LookAdviceRequest(BaseModel):
    """POST /api/wardrobe/advice: what works in an outfit and what to change."""

    kind: Literal["look"]
    language: Literal["vi", "en"] = "vi"
    pieces: list[AdvicePieceDTO] = Field(min_length=1, max_length=12)
    context: WardrobeContext | None = None
    weather: Weather | None = None


class BuyAdviceRequest(BaseModel):
    """POST /api/wardrobe/advice: the reasons behind a buying verdict the website worked out."""

    kind: Literal["buy"]
    language: Literal["vi", "en"] = "vi"
    piece: AdvicePieceDTO
    verdict: Literal["buy", "consider", "skip"]
    outfits: int = Field(ge=0, le=1_000_000)
    alike: list[ItemName] = Field(default_factory=list, max_length=5)
    opens: list[WardrobeContext] = Field(default_factory=list, max_length=10)


AdviceRequest = LookAdviceRequest | BuyAdviceRequest


class AdviceStatusDTO(BaseModel):
    """GET /api/wardrobe/advice."""

    available: bool


class ItemCardDTO(BaseModel):
    """One item within an outfit."""

    item_id: str
    category: str
    title_vi: str = ""
    price_vnd: int = 0
    store_name: str = ""
    product_url: str = ""
    image_path: str = ""
    wardrobe: WardrobeAttributesDTO | None = None


class OutfitCardDTO(BaseModel):
    """One complete outfit for the frontend."""

    outfit_id: str
    explanation_vi: str = ""
    price_total_vnd: int = 0
    price_tier: str = ""
    style: list[str] = []
    occasion: list[str] = []
    color_palette: list[str] = []
    items: list[ItemCardDTO] = []
    compatibility_score: float = 0.0


class QuizAnswersDTO(BaseModel):
    style: list[str] = Field(default_factory=list, max_length=2)
    occasions: list[str] = Field(default_factory=list, max_length=2)
    favorite_colors: list[str] = Field(default_factory=list, max_length=3)
    price_tier: str = ""
    height_cm: int | None = Field(default=None, ge=80, le=250)
    weight_kg: int | None = Field(default=None, ge=20, le=300)
    gender: Gender | None = None


class RecommendRequestDTO(BaseModel):
    """POST /api/recommend — structured request."""

    occasion: str
    gender: Gender | None = None
    style: str | None = None
    body_shape: str | None = None
    skin_tone: str | None = None
    price_max: int | None = None
    exclude_colors: list[str] = Field(default_factory=list)
    height_cm: int | None = None
    weight_kg: int | None = None
    quiz_answers: QuizAnswersDTO | None = None


class ItemBriefDTO(BaseModel):
    """Minimal item info for display."""

    item_id: str
    category: str
    title_vi: str = ""
    price_vnd: int = 0
    store_name: str = ""
    product_url: str = ""
    image_path: str = ""
    in_stock: bool = False
    sizes: list[str] = []


class ItemDetailDTO(BaseModel):
    """Full item detail including outfit_ids."""

    item_id: str
    category: str
    title_vi: str = ""
    price_vnd: int = 0
    store_name: str = ""
    product_url: str = ""
    image_path: str = ""
    in_stock: bool = False
    sizes: list[str] = []
    gender: str = "unisex"
    formality: str = "casual"
    body_shapes_fit: list[str] = []
    season: list[str] = []
    outfit_ids: list[str] = []


class CatalogMatchRequestDTO(BaseModel):
    """POST /api/catalog/match — attributes of one piece. Unknown fields are refused."""

    model_config = ConfigDict(extra="forbid")

    category: ItemCategory
    color_hex: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")
    formality: Formality | None = None
    warmth: Warmth | None = None
    wearable_open: bool | None = None
    short: bool | None = Field(default=None, description="Ends above the knee")
    skirt: bool | None = None
    sandal: bool | None = None
    kind: str | None = Field(default=None, description="blazer, knitwear, loafers, heels, ...")
    cut: Cut | None = Field(default=None, description="Ranks, never filters: many shops do not say")
    gender: Gender | None = None
    price_max: int | None = Field(default=None, gt=0)
    height_cm: int | None = Field(default=None, ge=80, le=250)
    weight_kg: int | None = Field(default=None, ge=20, le=300)
    limit: int = Field(default=12, ge=1, le=24)

    @field_validator("kind")
    @classmethod
    def _known_kind(cls, value: str | None) -> str | None:
        """Free text is refused, so an item's name cannot be sent by mistake."""
        from outfitmatch.kb.wardrobe_adapter import SEARCH_KINDS

        if value is not None and value not in SEARCH_KINDS:
            raise ValueError("unknown kind")
        return value


class CatalogItemDTO(BaseModel):
    """One real item to buy. ``price_vnd`` is the current price, None when unknown."""

    item_id: str
    catalog_category: str
    title_vi: str
    price_vnd: int | None
    store_name: str
    product_url: str
    has_image: bool
    gender: str
    sizes_in_stock: list[str]
    suggested_size: str | None
    cut: str | None = Field(description="slim, regular or loose; None when the shop does not say")
    several_colors: bool = Field(description="The photo may show another color than the match")
    wardrobe: WardrobeAttributesDTO


class CatalogMatchResponseDTO(BaseModel):
    """``emptied_by`` names the filter that left nothing: tell the user, do not substitute."""

    items: list[CatalogItemDTO]
    total: int
    color_matched: bool
    emptied_by: str | None = Field(description="category, gender, kind, formality or budget")

"""Pydantic schemas for FastAPI request/response validation."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

Gender = Literal["men", "women", "unisex", "kid"]  # mirrors vocab.GENDER (checked by tests)


class ChatRequest(BaseModel):
    """POST /api/chat — conversational stylist."""

    message: str = Field(min_length=1, max_length=2000, description="User message in Vietnamese")
    conversation_id: str | None = Field(None, description="Optional session ID")
    quiz_answers: dict | None = Field(None, description="Onboarding quiz answers")
    history: list[dict[str, str]] = Field(default_factory=list, max_length=20)
    closet_items: list[dict[str, str]] = Field(default_factory=list, max_length=40)


class ItemCardDTO(BaseModel):
    """One item within an outfit."""

    item_id: str
    category: str
    title_vi: str = ""
    price_vnd: int = 0
    store_name: str = ""
    product_url: str = ""
    image_path: str = ""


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

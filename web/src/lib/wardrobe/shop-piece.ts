/** Reads a shop item from a recommendation as a piece the closet rules understand. */
import type { ClosetCategory } from "../closet-db";
import { guessCategory, toPiece, UNKNOWN_COLOR } from "./attributes";
import { FORMALITIES, WARMTHS, type Piece } from "./types";

/** Older saved chats hold items without `wardrobe`; the title then has to do. */
export type ShopItem = {
  item_id: string; category: string; title_vi: string;
  wardrobe?: { color_hex: string | null; formality: string; warmth: string; wearable_open: boolean } | null;
};
const CATEGORIES: Record<string, ClosetCategory> = { top: "top", bottom: "bottom", dress: "dress", outerwear: "outerwear", shoes: "shoes", accessory: "accessory", bag: "accessory" };

/** Null when it is no kind of clothing the closet knows. */
export function shopPiece({ item_id, category, title_vi, wardrobe }: ShopItem): Piece | null {
  const known = (Object.hasOwn(CATEGORIES, category) ? CATEGORIES[category] : undefined) ?? guessCategory(title_vi);
  if (!known) return null;
  const piece = toPiece({
    id: `shop-${item_id}`, name: title_vi, category: known, color: "", createdAt: "", order: 0,
    colorHex: wardrobe?.color_hex ?? undefined,
    formality: FORMALITIES.find((value) => value === wardrobe?.formality),
    warmth: WARMTHS.find((value) => value === wardrobe?.warmth),
    wearableOpen: wardrobe?.wearable_open,
  });
  return category === "bag" ? { ...piece, kind: "bag" } : piece;
}

export const hasKnownColor = (piece: Piece) => piece.hex !== UNKNOWN_COLOR;

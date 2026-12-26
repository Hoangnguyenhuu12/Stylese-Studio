import { describe, expect, it } from "vitest";
import { hasKnownColor, shopPiece } from "./shop-piece";

const wardrobe = { color_hex: "#1f2a48", formality: "formal", warmth: "medium", wearable_open: false };

describe("shop items as closet pieces", () => {
  it("trusts the server over the title", () => {
    expect(shopPiece({ item_id: "a", category: "top", title_vi: "Áo thun trắng", wardrobe })).toMatchObject({ id: "shop-a", category: "top", hex: "#1f2a48", formality: 4, warmth: 2, open: false });
  });
  it("reads the title when an old chat has no attributes", () => {
    expect(shopPiece({ item_id: "a", category: "bottom", title_vi: "Quần short kaki be" })).toMatchObject({ category: "bottom", short: true, hex: "#d9c4a3" });
  });
  it("says when no color is known", () => {
    expect(hasKnownColor(shopPiece({ item_id: "a", category: "top", title_vi: "Áo kiểu", wardrobe: { ...wardrobe, color_hex: null } })!)).toBe(false);
    expect(hasKnownColor(shopPiece({ item_id: "a", category: "top", title_vi: "Áo kiểu", wardrobe })!)).toBe(true);
  });
  it("keeps bags as bags and skips what is no clothing", () => {
    expect(shopPiece({ item_id: "a", category: "bag", title_vi: "Mẫu 12" })).toMatchObject({ category: "accessory", kind: "bag" });
    expect(shopPiece({ item_id: "a", category: "gift", title_vi: "Mẫu 12" })).toBeNull();
    expect(shopPiece({ item_id: "a", category: "toString", title_vi: "Mẫu 12" })).toBeNull();
  });
});

import { expect, it } from "vitest";
import { PIN_KINDS, pinPiece } from "./pin-shop";
import { shopQuery } from "./shop-search";

const colors = { upper: "#f2f2f2", lower: "#2b2b2d" };

it("searches the upper color for tops and dresses, the lower one for the rest", () => {
  expect(PIN_KINDS.map((kind) => shopQuery(pinPiece(kind, colors, "office", "mild"), {}).color_hex)).toEqual(["#f2f2f2", "#2b2b2d", "#2b2b2d", "#f2f2f2"]);
});
it("keeps trousers, skirts and dresses apart", () => {
  const [, bottom, skirt, dress] = PIN_KINDS.map((kind) => shopQuery(pinPiece(kind, colors, "cafe_hangout", "hot"), {}));
  expect(bottom).toMatchObject({ category: "bottom", skirt: false, short: false });
  expect(skirt).toMatchObject({ category: "bottom", skirt: true });
  expect(dress.category).toBe("dress");
});
it("follows the occasion and the weather", () => {
  expect(shopQuery(pinPiece("top", colors, "wedding", "cold"), {})).toMatchObject({ formality: "formal", warmth: "warm" });
  expect(shopQuery(pinPiece("top", colors, "workout", "hot"), {})).toMatchObject({ formality: "athletic", warmth: "light" });
});

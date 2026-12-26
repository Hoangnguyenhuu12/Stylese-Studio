import { describe, expect, it } from "vitest";
import { toPiece } from "./attributes";
import { toneReader } from "./color";
import { combine } from "./combine";
import { buildLooks } from "./diversify";
import { coreKey } from "./slots";
import { readTaste, tasteReader } from "./taste";
import { TASTE_WEIGHTS, TIER_GAPS } from "./tuning";
import type { MatchRequest, Piece } from "./types";

type Item = Parameters<typeof toPiece>[0];
const item = (name: string, category: Item["category"]) => toPiece({ id: name, name, category, color: "", folderId: null, createdAt: "", updatedAt: "" } as unknown as Item);
const closet: Piece[] = [
  item("Áo thun trắng", "top"), item("Áo thun đỏ", "top"), item("Áo thun xanh lá", "top"), item("Áo sơ mi trắng", "top"), item("Áo hoodie xám", "top"),
  item("Quần jeans", "bottom"), item("Quần tây đen", "bottom"), item("Giày sneaker trắng", "shoes"),
];
const request: MatchRequest = { context: "cafe_hangout", weather: "mild" };
const saved = (favorite_colors: unknown, style: unknown = []) => JSON.stringify({ favorite_colors, style });

describe("reading the quiz answers", () => {
  it("keeps the colors and styles it understands", () => {
    const taste = readTaste(saved(["đen", "Đỏ", "lấp lánh"], ["korean", "minimalist"]))!;
    expect(taste.colors).toHaveLength(2);
    expect(taste.styles).toEqual(["minimalist"]);
  });
  it.each([null, "", "{broken", "[]", "3", saved([]), saved("đỏ", "casual"), saved([1, null], ["vintage"])])("finds nothing in %s", (value) => {
    expect(readTaste(value)).toBeNull();
  });
});

describe("taste in the matcher", () => {
  it("moves a favorite color up without adding or losing outfits", () => {
    const plain = combine(closet, request), red = combine(closet, { ...request, taste: readTaste(saved(["đỏ"])) });
    const keys = (list: typeof plain) => list.map(({ slots }) => coreKey(slots)).sort();
    expect(keys(red)).toEqual(keys(plain));
    const place = (list: typeof plain) => list.findIndex(({ slots }) => slots.top?.name === "Áo thun đỏ");
    expect(place(red)).toBeLessThan(place(plain));
  });
  it("changes nothing without a taste", () => {
    expect(combine(closet, { ...request, taste: null })).toEqual(combine(closet, request));
  });
  it("never outweighs the occasion", () => {
    const best = buildLooks(closet, { ...request, context: "interview", taste: readTaste(saved(["đỏ"], ["sporty", "streetwear"])) })[0];
    expect(best.slots.top?.name).toBe("Áo sơ mi trắng");
    expect(TASTE_WEIGHTS.color + TASTE_WEIGHTS.style).toBeLessThan(TIER_GAPS[0]);
  });
  it("tells close dark and light colors apart", () => {
    const likes = (color: string, name: string) => tasteReader(readTaste(saved([color]))!, toneReader())([item(name, "top")]) > 0;
    expect([likes("xanh navy", "Áo thun xanh navy"), likes("xanh navy", "Áo thun đen"), likes("đen", "Áo thun xanh navy"), likes("trắng", "Áo thun kem"), likes("đen", "Áo thun đen")]).toEqual([true, false, false, false, true]);
  });
  it("sees each style in the clothes", () => {
    const points = (style: string, ...names: string[]) => tasteReader(readTaste(saved([], [style]))!, toneReader())(names.map((name) => closet.find((piece) => piece.name === name)!));
    expect(points("minimalist", "Áo thun trắng", "Quần tây đen")).toBe(TASTE_WEIGHTS.style);
    expect(points("minimalist", "Áo thun đỏ")).toBe(0);
    expect(points("elegant", "Áo sơ mi trắng", "Quần tây đen")).toBe(TASTE_WEIGHTS.style);
    expect(points("streetwear", "Áo hoodie xám", "Quần jeans")).toBe(TASTE_WEIGHTS.style / 2);
  });
});

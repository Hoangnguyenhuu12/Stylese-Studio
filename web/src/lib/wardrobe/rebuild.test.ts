import { describe, expect, it } from "vitest";
import type { ClosetCategory } from "../closet-db";
import { toPiece } from "./attributes";
import { colorDistance, rebuildLooks } from "./rebuild";

const pieces = ([
  ["Áo thun trắng", "top", "#f4f4f2"], ["Áo thun đen", "top", "#1c1c1e"], ["Áo thun be", "top", "#d8c7a4"],
  ["Quần jean xanh", "bottom", "#4a6a8f"], ["Quần kaki be", "bottom", "#c2a878"], ["Quần jean đen", "bottom", "#202022"],
  ["Váy đỏ", "dress", "#a02430"], ["Giày sneaker trắng", "shoes", "#f0f0f0"],
] as [string, ClosetCategory, string][]).map(([name, category, colorHex], order) => toPiece({ id: `i${order}`, name, category, color: "", colorHex, createdAt: "", order }));
const day = { context: "cafe_hangout", weather: "mild" } as const;
const names = (list: ReturnType<typeof rebuildLooks>["looks"]) => list.map((slots) => slots.dress?.name ?? `${slots.top!.name} + ${slots.bottom!.name}`);

describe("rebuilding a picture from the closet", () => {
  it("measures color the way it is seen", () => {
    expect(colorDistance("#808080", "#808080")).toBe(0);
    expect(colorDistance("#000000", "#ffffff")).toBeCloseTo(1, 1);
    expect(colorDistance("#d8c7a4", "#c2a878")).toBeLessThan(colorDistance("#d8c7a4", "#4a6a8f"));
  });

  it("puts the closest colors first, each pair once", () => {
    const { looks, farUpper, farLower } = rebuildLooks(pieces, day, { upper: "#eeeeee", lower: "#446088" });
    expect(names(looks)[0]).toBe("Áo thun trắng + Quần jean xanh");
    expect(new Set(names(looks)).size).toBe(looks.length);
    expect([farUpper, farLower]).toEqual([false, false]);
    expect(names(rebuildLooks(pieces, day, { upper: "#a82030", lower: "#a02430" }).looks)[0]).toBe("Váy đỏ");
  });

  it("says when the closet has nothing near a color", () => {
    expect(rebuildLooks(pieces, day, { upper: "#1fae4b", lower: "#202022" })).toMatchObject({ farUpper: true, farLower: false });
    expect(rebuildLooks([], day, { upper: "#1fae4b", lower: "#202022" }).looks).toEqual([]);
  });

  it("leaves out items in the wash", () => {
    const washed = pieces.map((piece) => ({ ...piece, inWash: piece.name === "Áo thun trắng" }));
    expect(names(rebuildLooks(washed, day, { upper: "#eeeeee", lower: "#446088" }).looks).some((name) => name.startsWith("Áo thun trắng"))).toBe(false);
  });
});

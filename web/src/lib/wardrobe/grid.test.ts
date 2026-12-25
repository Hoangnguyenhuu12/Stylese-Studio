import { describe, expect, it } from "vitest";
import type { ClosetCategory } from "../closet-db";
import { toPiece } from "./attributes";
import { outfitGrid } from "./grid";
import { WEATHERS, type MatchRequest } from "./types";

const make = (rows: [string, ClosetCategory][]) => rows.map(([name, category], index) => toPiece({ id: `i${index}`, name, category, color: "", createdAt: "", order: index }));
const pieces = make([
  ["Áo sơ mi trắng", "top"], ["Áo thun đen", "top"], ["Áo thể thao đỏ", "top"], ["Quần tây đen", "bottom"], ["Quần jean xanh", "bottom"],
  ["Váy đỏ", "dress"], ["Blazer xám", "outerwear"], ["Giày da đen", "shoes"], ["Giày sneaker trắng", "shoes"],
]);
const office: MatchRequest = { context: "office", weather: "mild" };
const cellsOf = (grid: ReturnType<typeof outfitGrid>) => grid.rows.flatMap((row) => row.cells.filter((cell) => cell !== null));

describe("top and bottom grid", () => {
  it("puts each pair in its own row and column, without dresses", () => {
    for (const weather of WEATHERS) {
      const { rows, bottoms } = outfitGrid(pieces, { ...office, weather });
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        expect(row.cells).toHaveLength(bottoms.length);
        row.cells.forEach((cell, column) => { if (cell) expect(cell.slots).toMatchObject({ top: row.top, bottom: bottoms[column], dress: null }); });
        expect(row.count).toBe(row.cells.filter(Boolean).length);
        expect(row.strong).toBe(row.cells.filter((cell) => cell?.tier === 0).length);
      }
    }
  });

  it("puts the most useful top first and leaves unfit pairs empty", () => {
    const { rows, bottoms } = outfitGrid(pieces, office);
    expect(rows[0].top.name).toBe("Áo sơ mi trắng");
    expect(rows.map((row) => row.strong)).toEqual(rows.map((row) => row.strong).sort((a, b) => b - a));
    const sporty = rows.find((row) => row.top.name === "Áo thể thao đỏ");
    expect(sporty?.cells[bottoms.findIndex((piece) => piece.name === "Quần tây đen")] ?? null).toBeNull();
  });

  it("shows the two pieces alone unless layers are needed", () => {
    expect(cellsOf(outfitGrid(pieces, office)).every((cell) => !cell.slots.layer)).toBe(true);
    const jacket = pieces[6];
    expect(cellsOf(outfitGrid(pieces, { ...office, keep: [jacket.id] })).every((cell) => cell.slots.layer === jacket)).toBe(true);
    expect(cellsOf(outfitGrid(pieces, { ...office, layers: "one" })).every((cell) => cell.slots.layer && !cell.slots.over)).toBe(true);
  });

  it("follows chosen pieces and hidden outfits", () => {
    const only = outfitGrid(pieces, { ...office, keep: [pieces[1].id] });
    expect(only.rows.map((row) => row.top)).toEqual([pieces[1]]);
    const all = outfitGrid(pieces, office);
    const gone = all.rows[0].cells.find((cell) => cell !== null)!.key;
    const left = outfitGrid(pieces, office, new Set([gone]));
    expect(cellsOf(left).map((cell) => cell.key)).toHaveLength(cellsOf(all).length - 1);
    expect(outfitGrid([], office)).toEqual({ bottoms: [], rows: [] });
  });

  it("does not lose pairs in a large closet", () => {
    const many = make([
      ...Array.from({ length: 40 }, (_, index): [string, ClosetCategory] => [`Áo thun đen ${index}`, "top"]),
      ...Array.from({ length: 30 }, (_, index): [string, ClosetCategory] => [`Quần jean ${index}`, "bottom"]),
      ...Array.from({ length: 10 }, (_, index): [string, ClosetCategory] => [`Áo khoác ${index}`, "outerwear"]),
    ]);
    expect(cellsOf(outfitGrid(many, { context: "cafe_hangout", weather: "mild" }))).toHaveLength(1200);
  });
});

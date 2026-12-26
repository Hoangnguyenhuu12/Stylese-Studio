import { describe, expect, it } from "vitest";
import type { ClosetCategory } from "../closet-db";
import { toPiece } from "./attributes";
import { CANDIDATES, candidatePiece, pieceFromName, suggestPieces } from "./gaps";
import { slotPieces } from "./slots";
import { twins, verdictOf, worthReader } from "./worth";

let next = 0;
const make = (name: string, category: ClosetCategory) => toPiece({ id: `p${next++}`, name, category, color: "", createdAt: "", order: 0 });
const closet = [make("Áo thun trắng", "top"), make("Áo thun đen", "top"), make("Quần jean xanh", "bottom"), make("Giày sneaker trắng", "shoes")];

describe("what a new piece adds", () => {
  it("counts outfits with the piece and shows some of them", () => {
    const chinos = make("Quần kaki be", "bottom");
    const worth = worthReader(closet)(chinos);
    expect(worth.outfits).toBe(2);
    expect(worth.strong).toBeGreaterThan(0);
    expect(worth.looks.length).toBeGreaterThan(0);
    for (const look of worth.looks) expect(slotPieces(look)).toContainEqual(chinos);
  });

  it("notices an occasion that opens up", () => {
    const noShirt = [make("Áo thun trắng", "top"), make("Quần tây đen", "bottom"), make("Giày lười nâu", "shoes")];
    expect(worthReader(noShirt)(make("Áo sơ mi trắng", "top")).opens).toContain("office");
    expect(worthReader([...noShirt, make("Áo sơ mi xanh nhạt", "top")])(make("Áo sơ mi trắng", "top")).opens).not.toContain("office");
  });

  it("adds nothing for accessories or a piece that completes no outfit", () => {
    expect(worthReader(closet)(make("Túi be", "accessory")).strong).toBe(0);
    expect(worthReader([])(make("Áo thun trắng", "top"))).toMatchObject({ outfits: 0, strong: 0, looks: [] });
  });
});

describe("whether to buy", () => {
  const verdict = (name: string, category: ClosetCategory) => { const piece = make(name, category); return verdictOf(piece, worthReader(closet)(piece), twins(piece, closet).length); };
  it("weighs new outfits against look-alikes", () => {
    expect(verdict("Quần kaki be", "bottom")).toBe("buy");
    expect(verdict("Áo phông trắng", "top")).not.toBe("buy");
    expect(verdict("Túi be", "accessory")).toBe("consider");
  });
  it("sees no need for shoes that add nothing, or for a second one that suits nothing", () => {
    const none = { outfits: 3, strong: 0, looks: [], opens: [] };
    expect(verdictOf(make("Giày sneaker đen", "shoes"), none, 0)).toBe("skip");
    expect(verdictOf(make("Áo thun trắng", "top"), none, 1)).toBe("skip");
    expect(verdictOf(make("Áo thun trắng", "top"), none, 0)).toBe("consider");
    expect(verdictOf(make("Áo sơ mi trắng", "top"), { ...none, opens: ["office"] }, 0)).toBe("buy");
  });
});

describe("pieces that do the same job", () => {
  it("needs the same kind and a close color", () => {
    const names = (name: string, category: ClosetCategory) => twins(make(name, category), closet).map((piece) => piece.name);
    expect(names("Áo phông trắng", "top")).toEqual(["Áo thun trắng"]);
    expect(names("Áo sơ mi trắng", "top")).toEqual([]);
    expect(names("Áo thun đỏ", "top")).toEqual([]);
    expect(names("Quần jean xanh", "bottom")).toEqual(["Quần jean xanh"]);
  });
});

describe("suggestions", () => {
  it("ranks useful pieces and leaves out what is owned or turned down", async () => {
    const list = await suggestPieces(closet, new Set());
    expect(list.length).toBeGreaterThan(0);
    expect(list.map(({ candidate }) => candidate.id)).not.toContain("white-tee");
    expect((await suggestPieces(closet, new Set([`gap-${list[0].candidate.id}`]))).map(({ candidate }) => candidate.id)).not.toContain(list[0].candidate.id);
    expect(await suggestPieces([], new Set())).toEqual([]);
    expect(await suggestPieces(closet, new Set(), () => true)).toEqual([]);
  });

  it("names every candidate so that it is read as its own category and color", () => {
    for (const candidate of CANDIDATES) {
      expect(pieceFromName("x", candidate.vi)?.category).toBe(candidate.category);
      expect(pieceFromName("x", candidate.en)?.category).toBe(candidate.category);
      expect(candidatePiece(candidate).hex).not.toBe("#8c8c8c");
    }
    expect(pieceFromName("x", "quà sinh nhật")).toBeNull();
  });
});

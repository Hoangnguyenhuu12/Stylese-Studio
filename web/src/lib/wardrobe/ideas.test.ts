import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { ClosetCategory } from "../closet-db";
import { toPiece } from "./attributes";
import { buildLooks } from "./diversify";
import { findGap } from "./fit";
import { toIdeas } from "./ideas";
import { OCCASION_FORMALITY } from "./tuning";
import { CONTEXTS, FORMALITIES, WEATHERS, type MatchRequest, type Piece } from "./types";

const make = (rows: [string, ClosetCategory][]) => rows.map(([name, category], index) => toPiece({ id: `i${index}`, name, category, color: "", createdAt: "", order: index }));
/** A made-up closet, typed without accents: five black T-shirts, three trousers, two pairs of sneakers. */
const tees = make([
  ["Ao thun den mau 1", "top"], ["Ao thun den mau 2", "top"], ["Ao thun den mau 3", "top"], ["Ao thun den mau 4", "top"], ["Ao thun den mau 5", "top"],
  ["Quan ni xam", "bottom"], ["Quan short den", "bottom"], ["Quan ngan chay bo den", "bottom"], ["Giay sneaker trang", "shoes"], ["Giay sneaker den", "shoes"],
]);
const ideas = (pieces: Piece[], request: MatchRequest) => toIdeas(buildLooks(pieces, request), pieces, request);
const gap = (pieces: Piece[], request: MatchRequest) => findGap(buildLooks(pieces, request), pieces, request);
const cafe: MatchRequest = { context: "cafe_hangout", weather: "hot" };

describe("ideas", () => {
  it("shows look-alikes once and loses none of them", () => {
    const found = ideas(tees, cafe);
    expect(found.map((idea) => idea.looks.length)).toEqual([5, 5, 5]);
    expect(new Set(found.flatMap((idea) => idea.looks.map((look) => look.key))).size).toBe(buildLooks(tees, cafe).length);
    expect(new Set(found.map((idea) => idea.key)).size).toBe(3);
  });

  it("keeps another color, warmth or style apart", () => {
    for (const name of ["Áo thun trắng", "Áo hoodie đen", "Áo polo đen", "Áo thun navy"]) {
      const pair = make([["Áo thun đen", "top"], [name, "top"], ["Quần jean", "bottom"]]);
      expect(ideas(pair, { context: "school", weather: "mild" }).every((idea) => new Set(idea.looks.map((look) => look.slots.top)).size === 1), name).toBe(true);
    }
  });

  it("gives equally good shoes turns", () => {
    for (const context of CONTEXTS) for (const weather of WEATHERS) {
      const shoes = ideas(tees, { context, weather }).map((idea) => idea.looks[0].slots.shoes!.name);
      const white = shoes.filter((name) => name.includes("trang")).length;
      expect(Math.abs(shoes.length - 2 * white), `${context} ${weather}`).toBeLessThanOrEqual(1);
    }
  });

  it("leaves out shoes that do not suit, are in the wash, or were not chosen", () => {
    const formal = make([["Áo sơ mi trắng", "top"], ["Áo polo đen", "top"], ["Quần tây đen", "bottom"], ["Giày oxford đen", "shoes"], ["Giày chạy bộ đen", "shoes"]]);
    for (const idea of ideas(formal, { context: "office", weather: "mild" })) expect(idea.looks[0].slots.shoes).toBe(formal[3]);
    const washing = tees.map((piece) => piece.name.includes("trang") ? { ...piece, inWash: true } : piece);
    for (const idea of ideas(washing, cafe)) expect(idea.looks[0].slots.shoes!.name).toBe("Giay sneaker den");
    for (const idea of ideas(tees, { ...cafe, keep: [tees[9].id] })) expect(idea.looks[0].slots.shoes).toBe(tees[9]);
  });

  it("stays in place when outfits are hidden", () => {
    const all = ideas(tees, cafe);
    const gone = new Set([all[0].looks[0].key, ...all[1].looks.map((look) => look.key)]);
    const left = toIdeas(buildLooks(tees, cafe), tees, cafe, gone);
    expect(left.map((idea) => idea.key)).toEqual([all[0].key, all[2].key]);
    expect(left[0].looks).toEqual(all[0].looks.slice(1));
    expect(left[1]).toEqual(all[2]);
  });

  it("swaps only the look-alike piece inside an idea", () => {
    for (const { looks } of ideas(tees, cafe)) for (const { slots } of looks) {
      expect(slots.shoes).toBe(looks[0].slots.shoes);
      expect(slots.bottom).toBe(looks[0].slots.bottom);
    }
  });
});

describe("gaps in the closet", () => {
  it("uses the occasions of vocab.py", () => {
    const vocab = readFileSync(new URL("../../../../src/outfitmatch/vocab.py", import.meta.url), "utf8");
    const table = /^FORMALITY_OCCASIONS[^{]*\{([\s\S]*?)^\}/m.exec(vocab)![1];
    for (const context of CONTEXTS.filter((value) => value !== "workout")) {
      const steps = FORMALITIES.flatMap((formality, index) => new RegExp(`"${formality}": frozenset\\(\\{([^}]*)\\}`).exec(table)![1].includes(`"${context}"`) ? [index + 1] : []);
      expect([context, ...OCCASION_FORMALITY[context]]).toEqual([context, Math.min(...steps), Math.max(...steps)]);
    }
  });

  it("speaks up when T-shirts are all there is", () => {
    expect(gap(tees, { context: "wedding", weather: "hot" })).toEqual({ occasion: true, cold: false, needs: ["smartTop", "formalBottom", "smartShoes"] });
    expect(gap(tees, { context: "office", weather: "hot" })?.needs).toEqual(["smartTop", "smartBottom"]);
    expect(gap(tees, { context: "travel", weather: "cold" })).toEqual({ occasion: false, cold: true, needs: ["layer"] });
    for (const context of ["cafe_hangout", "school", "date", "home_casual", "travel", "workout"] as const) expect(gap(tees, { context, weather: "hot" }), context).toBeNull();
  });

  it("goes quiet once the suggested pieces are there", () => {
    const more = make([["Áo sơ mi trắng", "top"], ["Quần tây đen", "bottom"], ["Giày da đen", "shoes"], ["Áo khoác dạ", "outerwear"], ["Quần jean", "bottom"]]).map((piece) => ({ ...piece, id: `m${piece.id}` }));
    for (const context of CONTEXTS) for (const weather of ["hot", "mild"] as const) expect(gap([...tees, ...more], { context, weather }), context).toBeNull();
    expect(gap([...tees, ...more], { context: "travel", weather: "cold" })).toBeNull();
  });

  it("does not ask for clothes the closet already has", () => {
    const pieces = [...tees, ...make([["Áo sơ mi trắng", "top"], ["Quần kaki", "bottom"]]).map((piece) => ({ ...piece, id: `m${piece.id}` }))];
    expect(gap(pieces, { context: "office", weather: "hot", keep: [tees[0].id, tees[5].id] })).toEqual({ occasion: true, cold: false, needs: [] });
    expect(gap([], cafe)).toBeNull();
  });
});

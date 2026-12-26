import { describe, expect, it } from "vitest";
import { buildLooks } from "./diversify";
import { inSlot, restoreLook, shuffleLook, slotOptions, togglePiece } from "./edit";
import { assignSlots, coreKey, slotPieces } from "./slots";
import { CONTEXTS, WEATHERS, type Piece } from "./types";
import { localDate, recentWear } from "./wear";

const piece = (id: string, category: Piece["category"], part: Partial<Piece> = {}): Piece => ({ id, name: id, category, hex: "#888888", warmth: 1, formality: 2, open: false, short: false, hooded: false, patterned: false, takesBelt: false, rainShy: false, kind: "other", gold: false, inWash: false, ...part });
const tee = piece("tee", "top"), tee2 = piece("tee2", "top", { hex: "#111111" }), shirt = piece("shirt", "top", { open: true, formality: 3 }), knit = piece("knit", "top", { warmth: 3, formality: 3 });
const jeans = piece("jeans", "bottom", { warmth: 2 }), slacks = piece("slacks", "bottom", { formality: 4 }), washed = piece("washed", "bottom", { inWash: true });
const dress = piece("dress", "dress", { formality: 3 }), blazer = piece("blazer", "outerwear", { warmth: 2, formality: 3 }), coat = piece("coat", "outerwear", { warmth: 3, formality: 3 });
const sneakers = piece("sneakers", "shoes"), oxfords = piece("oxfords", "shoes", { formality: 4 }), watch = piece("watch", "accessory", { kind: "watch" }), bag = piece("bag", "accessory", { kind: "bag" });
const closet = [tee, tee2, shirt, knit, jeans, slacks, washed, dress, blazer, coat, sneakers, oxfords, watch, bag];
const start = assignSlots([tee, jeans, sneakers, watch]);
const ids = (pieces: Piece[]) => pieces.map(({ id }) => id);

describe("changing pieces", () => {
  it("replaces one piece and keeps the rest", () => {
    expect(ids(slotPieces(togglePiece(start, "top", tee2)))).toEqual(["tee2", "jeans", "sneakers", "watch"]);
    expect(togglePiece(start, "shoes", oxfords).shoes).toBe(oxfords);
    expect(togglePiece(start, "shoes", sneakers).shoes).toBeNull();
  });
  it("swaps between a dress and separates", () => {
    const dressed = togglePiece(start, "dress", dress);
    expect(ids(slotPieces(dressed))).toEqual(["dress", "sneakers", "watch"]);
    expect(ids(slotPieces(togglePiece(dressed, "top", tee)))).toEqual(["tee", "sneakers", "watch"]);
  });
  it("adds accessories and up to two layers, inner one first", () => {
    expect(ids(togglePiece(start, "extras", bag).extras)).toEqual(["watch", "bag"]);
    const two = togglePiece(togglePiece(start, "layer", coat), "layer", shirt);
    expect(ids(inSlot(two, "layer"))).toEqual(["shirt", "coat"]);
    expect(ids(inSlot(togglePiece(two, "layer", blazer), "layer"))).toEqual(["shirt", "blazer"]);
  });
  it("offers every fitting piece, items in the wash last", () => {
    const request = { context: "office", weather: "mild" } as const;
    expect(ids(slotOptions(start, "bottom", closet, request)).sort()).toEqual(["jeans", "slacks", "washed"]);
    expect(ids(slotOptions(start, "bottom", closet, request)).at(-1)).toBe("washed");
    expect(ids(slotOptions(start, "layer", closet, request)).sort()).toEqual(["blazer", "coat", "knit", "shirt"]);
    expect(ids(slotOptions(start, "shoes", closet, request))[0]).toBe("sneakers");
    expect(ids(slotOptions(start, "dress", closet, request))).toEqual(["dress"]);
  });
});

describe("shuffling", () => {
  const request = { context: "cafe_hangout", weather: "mild" } as const;
  it("goes through every outfit with the kept pieces once, then starts over", () => {
    const keep = ["jeans", "bag", "oxfords"];
    const total = buildLooks(closet, { ...request, keep }).length;
    const seen: string[] = [];
    let slots = start;
    for (let index = 0; index < total; index++) {
      const next = shuffleLook(slots, seen, closet, { ...request, keep }, new Set())!;
      expect(ids(slotPieces(next.slots))).toEqual(expect.arrayContaining(keep));
      if (index < total - 1) expect(seen).not.toContain(next.key);
      seen.push(next.key);
      slots = next.slots;
    }
    expect(total).toBeGreaterThan(3);
    expect(new Set(seen).size).toBeGreaterThanOrEqual(total - 1);
    expect(shuffleLook(slots, seen, closet, { ...request, keep }, new Set())).not.toBeNull();
  });
  it("skips hidden outfits and reports when nothing else fits", () => {
    const first = shuffleLook(start, [], closet, request, new Set())!;
    expect(shuffleLook(start, [], closet, request, new Set([first.key]))!.key).not.toBe(first.key);
    expect(shuffleLook(start, [], [tee, jeans, sneakers], request, new Set())).toBeNull();
  });
});

describe("stored outfits", () => {
  it("come back as the same outfit, for every suggestion", () => {
    let checked = 0;
    for (const context of CONTEXTS) for (const weather of WEATHERS) for (const look of buildLooks(closet, { context, weather })) {
      const { slots, missing } = restoreLook(ids(slotPieces(look.slots)), closet);
      expect(coreKey(slots)).toBe(look.key);
      expect(missing).toBe(0);
      checked++;
    }
    expect(checked).toBeGreaterThan(500);
  });
  it("count items that were deleted", () => {
    expect(restoreLook(["tee", "gone", "jeans"], closet)).toMatchObject({ missing: 1, slots: { top: tee, bottom: jeans } });
  });
});

describe("recent wear", () => {
  it("fades over a week and ignores today and the future", () => {
    const wears = [["2027-01-01", "today"], ["2026-12-31", "yesterday"], ["2026-12-25", "week"], ["2026-12-24", "old"], ["2027-01-02", "future"]].map(([date, id]) => ({ date, itemIds: [id] }));
    const worn = recentWear(wears, "2027-01-01");
    expect(Object.keys(worn).sort()).toEqual(["week", "yesterday"]);
    expect(worn.yesterday).toBe(1);
    expect(worn.week).toBeCloseTo(1 / 7);
  });
  it("moves yesterday's clothes down the list", () => {
    const request = { context: "cafe_hangout", weather: "hot" } as const;
    const first = buildLooks(closet, request)[0];
    const worn = recentWear([{ date: "2026-12-24", itemIds: ids(slotPieces(first.slots)) }], "2026-12-25");
    expect(buildLooks(closet, { ...request, worn })[0].key).not.toBe(first.key);
  });
  it("uses the local calendar day", () => {
    expect(localDate(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});

import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { GROUND, isNearBlack, isNearWhite, layFlat } from "./flat-lay";
import { assignSlots } from "./slots";
import type { Piece } from "./types";

type Pictured = Piece & { ratio: number };
const CATEGORY = { top: "top", outerwear: "layer", dress: "full", bottom: "bottom", shoes: "shoes", accessory: "extra" };
const KINDS = ["bracelet", "necklace", "watch", "glasses", "ring", "belt", "hat", "bag", "other"] as const;

/** The original layout function, run unchanged from the kept source. */
const lines = readFileSync(new URL("../../../../third_party/every-outfit-you-own/index.html", import.meta.url), "utf8").split(/\r?\n/);
const at = (start: string) => {
  const index = lines.findIndex((line) => line.startsWith(start));
  if (index < 0) throw new Error(`Not found in the original: ${start}`);
  return index;
};
const sandbox = createContext({ document: { getElementById: () => null, addEventListener() {} } });
runInContext([...lines.slice(at("const $=i=>"), at("function shuffle()")), "globalThis.api={S,lay};"].join("\n"), sandbox);
const original = sandbox.api as { S: { items: unknown[] }; lay: (ids: string[]) => string };
const theirs = (pieces: Pictured[]) => {
  original.S.items = pieces.map((piece) => ({ id: piece.id, name: piece.hooded ? "Hoodie" : "Piece", cat: CATEGORY[piece.category], kind: piece.kind, hex: piece.hex, warmth: piece.warmth, dress: piece.formality, open: piece.open, ar: piece.ratio, guess: true }));
  return [...original.lay(pieces.map(({ id }) => id)).matchAll(/style="([^"]*)".*?data-id="([^"]*)"/g)].map(([, style, id]) => `${id} ${style}`);
};
const ratioOf = (piece: Piece) => (piece as Pictured).ratio;
const ours = (pieces: Pictured[]) => layFlat(assignSlots(pieces), ratioOf).map(({ piece, x, y, width, height, rotate }) =>
  `${piece.id} left:${(x / 1.28).toFixed(2)}%;top:${(y / 1.76).toFixed(2)}%;width:${(width / 1.28).toFixed(2)}%;height:${(height / 1.76).toFixed(2)}%;${rotate ? `rotate:${rotate}deg` : ""}`);

let serial = 0;
const piece = (category: Piece["category"], ratio: number, part: Partial<Piece> = {}): Pictured => ({ id: `piece-${String(serial++).padStart(4, "0")}`, name: "", category, ratio, hex: "#808080", warmth: 1, formality: 2, open: false, short: false, hooded: false, patterned: false, takesBelt: false, rainShy: false, kind: "other", gold: false, inWash: false, ...part });

describe("layFlat", () => {
  it("puts every piece where the original does, in the same order", () => {
    let seed = 11;
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const between = (low: number, high: number) => low + random() * (high - low);
    const seen = new Set<string>();
    for (let round = 0; round < 1500; round++) {
      const pieces: Pictured[] = [];
      const dressed = random() < 0.25;
      if (dressed) pieces.push(piece("dress", between(0.35, 0.9)));
      else {
        if (random() < 0.95) pieces.push(piece("top", between(0.7, 1.3), { hooded: random() < 0.2 }));
        if (random() < 0.95) pieces.push(piece("bottom", between(0.35, 1.3)));
      }
      for (let index = Math.floor(random() * 3); index > 0; index--) pieces.push(random() < 0.4 ? piece("top", between(0.7, 1.3), { open: true }) : piece("outerwear", between(0.6, 1.2), { warmth: random() < 0.5 ? 2 : 3 }));
      if (random() < 0.8) pieces.push(piece("shoes", between(1, 2.6)));
      for (let index = Math.floor(random() * 11); index > 0; index--) pieces.push(piece("accessory", between(0.2, 3), { kind: KINDS[Math.floor(random() * KINDS.length)] }));
      expect(ours(pieces)).toEqual(theirs(pieces));
      const { layer, over } = assignSlots(pieces);
      seen.add(`${dressed ? "dress" : "separates"} ${over ? 2 : layer ? 1 : 0}`);
    }
    expect(seen.size).toBe(6);
  });

  it("keeps the clothes and shoes on the ground and the top over the bottom", () => {
    const pieces = [piece("top", 1.04), piece("bottom", 0.59), piece("shoes", 2), piece("outerwear", 1, { warmth: 2 })];
    const placed = layFlat(assignSlots(pieces), ratioOf);
    for (const { x, y, width, height } of placed) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(x + width).toBeLessThanOrEqual(GROUND.width);
      expect(y + height).toBeLessThanOrEqual(GROUND.height);
    }
    expect(placed.map(({ piece: { category } }) => category)).toEqual(["bottom", "outerwear", "top", "shoes"]);
  });

  it("knows which colors need help to stand out", () => {
    expect([isNearWhite("#f5f5f5"), isNearWhite("#f5f5a0"), isNearBlack("#111827"), isNearBlack("#26356b")]).toEqual([true, false, true, false]);
  });
});

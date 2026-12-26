/** Says when a closet has nothing that really suits the occasion or the cold, and what would help. */
import { outfitWarmth } from "./score";
import { canCover, slotPieces } from "./slots";
import { MIN_WARMTH, OCCASION_FORMALITY } from "./tuning";
import type { MatchRequest, Piece, Slots } from "./types";

export type Need = "smartTop" | "casualTop" | "formalBottom" | "smartBottom" | "casualBottom" | "sportBottom" | "smartShoes" | "layer" | "warmBottom";
export type Gap = { occasion: boolean; cold: boolean; needs: Need[] };

function check(slots: Slots, { context, weather }: MatchRequest) {
  const clothes = slotPieces({ ...slots, shoes: null, extras: [] });
  const [low, high] = OCCASION_FORMALITY[context];
  const formality = clothes.reduce((sum, piece) => sum + piece.formality, 0) / clothes.length;
  return {
    // Half a step of room: a shirt with suit trousers is fine at a wedding.
    occasion: formality >= low - 0.5 && formality <= high + 0.5,
    warm: context === "workout" || outfitWarmth(clothes) >= (MIN_WARMTH[weather] ?? 0),
  };
}

/** Null when at least one outfit suits both. `needs` is empty when the closet has the pieces but the filters or the wash rule them out. */
export function findGap(looks: { slots: Slots }[], pieces: Piece[], request: MatchRequest): Gap | null {
  if (!looks.length) return null;
  const checks = looks.map((look) => check(look.slots, request));
  if (checks.some(({ occasion, warm }) => occasion && warm)) return null;
  const occasion = !checks.some((entry) => entry.occasion), cold = !checks.some((entry) => entry.warm);
  const [low, high] = OCCASION_FORMALITY[request.context];
  const none = (category: Piece["category"], suits: (piece: Piece) => boolean) => !pieces.some((piece) => piece.category === category && suits(piece));
  const needs: Need[] = [];
  if (occasion) {
    const top = none("top", (piece) => piece.formality >= Math.min(low, 3)), bottom = none("bottom", (piece) => piece.formality >= low);
    if (low >= 3 && top) needs.push("smartTop");
    if (low >= 3 && bottom) needs.push(low === 4 ? "formalBottom" : "smartBottom");
    // Shoes may sit one step below the clothes.
    if (low >= 3 && none("shoes", (piece) => piece.formality >= low - 1)) needs.push("smartShoes");
    if (high <= 2 && none("top", (piece) => piece.formality <= 2)) needs.push("casualTop");
    if (high <= 2 && none("bottom", (piece) => piece.formality <= high)) needs.push(high === 1 ? "sportBottom" : "casualBottom");
  }
  if (cold) {
    if (!pieces.some((piece) => canCover(piece) && piece.warmth > 1)) needs.push("layer");
    if (none("bottom", (piece) => piece.warmth > 1)) needs.push("warmBottom");
  }
  // Each half may be covered by a different outfit, so report both.
  return { occasion: occasion || !cold, cold: cold || !occasion, needs };
}

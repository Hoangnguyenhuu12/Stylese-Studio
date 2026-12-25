// Based on "Every outfit you own", Copyright (c) 2026 Javier Recio, MIT. See THIRD_PARTY_NOTICES.md.
import { combine, type Combination, type CombineOptions } from "./combine";
import { coreKey, slotPieces } from "./slots";
import { REPEATS, TIER_GAPS } from "./tuning";
import type { Look, MatchRequest, Piece, Slots, Tier } from "./types";

/** Points off for sharing pieces with the last two outfits dealt. */
function repeatPenalty(slots: Slots, previous?: Slots, earlier?: Slots): number[] {
  const first = REPEATS.previous, second = REPEATS.earlier;
  return [
    slots.top === previous?.top ? first.top : 0,
    slots.dress && slots.dress === previous?.dress ? first.dress : 0,
    slots.bottom === previous?.bottom ? first.bottom : 0,
    slots.top === earlier?.top ? second.top : 0,
    slots.bottom === earlier?.bottom ? second.bottom : 0,
    slots.layer && slots.layer === previous?.layer ? first.layer : 0,
  ];
}

/** Reorder one tier so that neighbours differ, while better outfits still come first. */
function deal(entries: Combination[]): Combination[] {
  const left = [...entries];
  const dealt: Combination[] = [];
  while (left.length) {
    const previous = dealt.at(-1)?.slots, earlier = dealt.at(-2)?.slots;
    let bestIndex = 0, bestValue = -Infinity;
    for (let index = 0; index < left.length && index < REPEATS.window; index++) {
      let value = left[index].score;
      for (const part of repeatPenalty(left[index].slots, previous, earlier)) value -= part;
      if (value > bestValue) { bestValue = value; bestIndex = index; }
    }
    dealt.push(...left.splice(bestIndex, 1));
  }
  return dealt;
}

/** Every outfit for a request, in three tiers. The same input always gives the same list. */
export function buildLooks(pieces: Piece[], request: MatchRequest, options?: CombineOptions): Look[] {
  const kept = pieces.filter((piece) => request.keep?.includes(piece.id));
  // Two kept skirts, say, cannot both be worn: better no outfit than one that ignores a choice.
  const found = combine(pieces, request, options).filter(({ slots }) => {
    if (!kept.length) return true;
    const used = slotPieces(slots);
    return kept.every((piece) => used.includes(piece));
  });
  if (!found.length) return [];
  const best = found[0].score;
  const tiers: Combination[][] = [[], [], []];
  for (const entry of found) tiers[entry.score >= best - TIER_GAPS[0] ? 0 : entry.score >= best - TIER_GAPS[1] ? 1 : 2].push(entry);
  return tiers.flatMap((entries, tier) => deal(entries).map(({ slots, score }) => ({ key: coreKey(slots), slots, score, tier: tier as Tier })));
}

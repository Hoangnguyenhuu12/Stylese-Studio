// Based on "Every outfit you own", Copyright (c) 2026 Javier Recio, MIT. See THIRD_PARTY_NOTICES.md.
/** Every top against every bottom, to see which pieces go with a lot and which with little. */
import { combine, type Combination } from "./combine";
import { coreKey } from "./slots";
import { TIER_GAPS } from "./tuning";
import type { MatchRequest, Piece, Slots, Tier } from "./types";

export type GridCell = { key: string; slots: Slots; tier: Tier };
/** `cells` follows the order of `bottoms`; null where the matcher has no outfit for the pair. */
export type GridRow = { top: Piece; cells: (GridCell | null)[]; strong: number; count: number };
export type OutfitGrid = { bottoms: Piece[]; rows: GridRow[] };

const pairKey = ({ top, bottom }: Slots) => `${top!.id}|${bottom!.id}`;

/** The most useful tops and bottoms come first. */
export function outfitGrid(pieces: Piece[], request: MatchRequest, hidden: ReadonlySet<string> = new Set()): OutfitGrid {
  const find = (wanted: MatchRequest) => combine(pieces, wanted).filter(({ slots }) => slots.top && slots.bottom && !hidden.has(coreKey(slots)));
  // Without layers a cell is about the two pieces themselves. In the cold, or around a chosen jacket, layers are part of it.
  const plain = (request.layers ?? "any") === "any" && request.weather !== "cold" ? find({ ...request, layers: "none" }) : [];
  const found = plain.length ? plain : find(request);

  // `combine` sorts by score, so the first outfit of a pair is its best.
  const best = new Map<string, Combination>();
  for (const entry of found) if (!best.has(pairKey(entry.slots))) best.set(pairKey(entry.slots), entry);
  const entries = [...best.values()];
  const strongest = entries[0]?.score ?? 0;
  const tierOf = ({ score }: Combination): Tier => score >= strongest - TIER_GAPS[0] ? 0 : score >= strongest - TIER_GAPS[1] ? 1 : 2;

  /** Pieces of one slot: most strong matches first, then the higher total score. */
  const ranked = (slot: "top" | "bottom") => {
    const tally = new Map<Piece, { strong: number; count: number; score: number }>();
    for (const entry of entries) {
      const piece = entry.slots[slot]!;
      const sum = tally.get(piece) ?? { strong: 0, count: 0, score: 0 };
      tally.set(piece, { strong: sum.strong + (tierOf(entry) === 0 ? 1 : 0), count: sum.count + 1, score: sum.score + entry.score });
    }
    return [...tally].sort(([, a], [, b]) => b.strong - a.strong || b.count - a.count || b.score - a.score);
  };
  const bottoms = ranked("bottom").map(([piece]) => piece);
  return {
    bottoms,
    rows: ranked("top").map(([top, { strong, count }]) => ({
      top, strong, count,
      cells: bottoms.map((bottom) => {
        const entry = best.get(`${top.id}|${bottom.id}`);
        return entry ? { key: coreKey(entry.slots), slots: entry.slots, tier: tierOf(entry) } : null;
      }),
    })),
  };
}

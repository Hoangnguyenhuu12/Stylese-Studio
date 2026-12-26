/** Changing single pieces of an outfit by hand. The user's choice always stands; nothing is rejected. */
import { pickAccessories } from "./accessories";
import { toneReader } from "./color";
import { combine } from "./combine";
import { buildLooks } from "./diversify";
import { assignSlots, canCover, coreKey, slotPieces } from "./slots";
import { CONTEXT_TARGETS } from "./tuning";
import type { Look, MatchRequest, Piece, Slots } from "./types";

export type EditSlot = "top" | "bottom" | "dress" | "layer" | "shoes" | "extras";

/** Pieces that can go in a slot. */
function fits(piece: Piece, slot: EditSlot, slots: Slots) {
  if (slot === "layer") return canCover(piece) && piece !== slots.top;
  if (slot === "extras") return piece.category === "accessory";
  return piece.category === slot;
}

export function inSlot(slots: Slots, slot: EditSlot): Piece[] {
  if (slot === "extras") return slots.extras;
  if (slot === "layer") return [slots.layer, slots.over].filter((piece) => piece !== null);
  const piece = slots[slot];
  return piece ? [piece] : [];
}

/**
 * Put a piece in, or take it out if it is already there. A dress replaces the top and bottom and
 * the other way round. Accessories add up, and so do layers, up to two.
 */
export function togglePiece(slots: Slots, slot: EditSlot, piece: Piece): Slots {
  const current = inSlot(slots, slot);
  let next = slotPieces(slots);
  if (current.includes(piece)) next = next.filter((other) => other !== piece);
  else {
    const replaced = slot === "extras" ? [] : slot === "layer" ? current.slice(1) : current;
    const displaced = slot === "dress" ? [slots.top, slots.bottom] : slot === "top" || slot === "bottom" ? [slots.dress] : [];
    next = [...next.filter((other) => other !== piece && !replaced.includes(other) && !displaced.includes(other)), piece];
  }
  // Same rule as for saved outfits, so an outfit looks the same after it is loaded again.
  return assignSlots(next);
}

/** Choices for a slot: those that suit the rest of the outfit first, items in the wash last. */
export function slotOptions(slots: Slots, slot: EditSlot, pieces: Piece[], request: MatchRequest): Piece[] {
  const options = pieces.filter((piece) => fits(piece, slot, slots));
  const rank = new Map<string, number>();
  if (slot === "shoes") {
    const clothes = slotPieces({ ...slots, shoes: null, extras: [] });
    const formality = clothes.reduce((sum, piece) => sum + piece.formality, 0) / (clothes.length || 1);
    for (const piece of options) rank.set(piece.id, Math.abs(piece.formality - formality));
  } else if (slot !== "extras") {
    const rest = slotPieces({ ...slots, shoes: null, extras: [], ...(slot === "layer" ? { layer: null, over: null } : { [slot]: null }) }).filter((piece) => slot === "dress" ? canCover(piece) && piece !== slots.top : true);
    const keep = slot === "top" || slot === "bottom" ? rest.filter((piece) => piece.category !== "dress") : rest;
    for (const found of combine(pieces, { ...request, layers: "any", keep: keep.map((piece) => piece.id) })) {
      for (const piece of inSlot(found.slots, slot)) if (!rank.has(piece.id)) rank.set(piece.id, rank.size);
    }
  }
  const order = (piece: Piece) => (piece.inWash ? 1e6 : 0) + (rank.get(piece.id) ?? 1e5);
  return options.sort((a, b) => order(a) - order(b));
}

/**
 * The next outfit that contains every piece in `request.keep`, best ones first. `seen` holds the
 * keys already shown; once all have been, it starts over. Null when nothing else fits.
 */
export function shuffleLook(current: Slots, seen: string[], pieces: Piece[], request: MatchRequest, hidden: ReadonlySet<string>): Look | null {
  const others = buildLooks(pieces, request).filter((look) => look.key !== coreKey(current) && !hidden.has(look.key));
  return others.find((look) => !seen.includes(look.key)) ?? others[0] ?? null;
}

/** Another set of accessories for the same clothes. Null when the closet has no other set. */
export function restackExtras(slots: Slots, pieces: Piece[], { context, weather }: MatchRequest): Slots | null {
  const base = slots.dress ?? slots.top;
  if (!base) return null;
  const accessories = pieces.filter((piece) => piece.category === "accessory" && !piece.inWash);
  const name = (extras: Piece[]) => extras.map((piece) => piece.id).sort().join("|");
  const sets = new Map<string, Piece[]>();
  // Wearing none is one of the sets too, but "Take all off" does that.
  for (let turn = 0; turn < 60; turn++) {
    const extras = [...new Set(pickAccessories(base, slots.dress ? null : slots.bottom, accessories, { ...CONTEXT_TARGETS[context], workout: false, weather, tone: toneReader(), turn }))];
    if (extras.length) sets.set(name(extras), extras);
  }
  const names = [...sets.keys()].sort(), current = name(slots.extras);
  const next = names[(names.indexOf(current) + 1) % names.length];
  return next === undefined || next === current ? null : { ...slots, extras: sets.get(next)! };
}

/** Rebuild an outfit from stored ids. `missing` counts items no longer in the closet. */
export function restoreLook(itemIds: string[], pieces: Piece[]): { slots: Slots; missing: number } {
  const byId = new Map(pieces.map((piece) => [piece.id, piece]));
  const found = itemIds.map((id) => byId.get(id)).filter((piece) => piece !== undefined);
  return { slots: assignSlots(found), missing: itemIds.length - found.length };
}

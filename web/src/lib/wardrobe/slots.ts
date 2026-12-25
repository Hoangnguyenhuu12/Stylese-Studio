// Based on "Every outfit you own", Copyright (c) 2026 Javier Recio, MIT. See THIRD_PARTY_NOTICES.md.
import type { Piece, Slots } from "./types";

/** A closed top with some warmth, such as a sweater or hoodie. It can go over a lighter top. */
export const isPullover = (piece: Piece) => piece.category === "top" && !piece.open && piece.warmth > 1;

/** Can be worn over another top. */
export const canCover = (piece: Piece) => piece.category === "outerwear" || (piece.category === "top" && (piece.open || isPullover(piece)));

/** Order of layers, from the body outwards. */
export const layerRank = (piece: Piece) => (piece.category === "outerwear" ? (piece.warmth > 2 ? 3 : 2) : piece.open ? 1 : 0);

/** Put loose pieces in their places. A dress replaces the top and bottom; pieces with no place left are dropped. */
export function assignSlots(pieces: Piece[]): Slots {
  const slots: Slots = { top: null, layer: null, over: null, bottom: null, dress: null, shoes: null, extras: [] };
  const upper: Piece[] = [];
  const seen = new Set<string>();
  for (const piece of pieces) {
    if (seen.has(piece.id)) continue;
    seen.add(piece.id);
    if (piece.category === "accessory") slots.extras.push(piece);
    else if (piece.category === "top" || piece.category === "outerwear") upper.push(piece);
    else slots[piece.category] ??= piece;
  }
  if (slots.dress) slots.bottom = null;
  else {
    const tops = upper.filter((piece) => piece.category === "top");
    slots.top = tops.find((piece) => !canCover(piece)) ?? tops.find(isPullover) ?? tops[0] ?? null;
  }
  const layers = upper.filter((piece) => piece !== slots.top && canCover(piece)).sort((a, b) => layerRank(a) - layerRank(b));
  slots.layer = layers[0] ?? null;
  slots.over = layers[1] ?? null;
  return slots;
}

export function slotPieces(slots: Slots): Piece[] {
  return [slots.top, slots.layer, slots.over, slots.dress, slots.bottom, slots.shoes, ...slots.extras].filter((piece) => piece !== null);
}

/** Enough to go out in: a dress, or a top and a bottom. */
export function isWhole(slots: Slots): boolean {
  return Boolean(slots.dress || (slots.top && slots.bottom));
}

/** Names an outfit by its clothes. Shoes and accessories do not make it a different outfit. */
export function coreKey(slots: Slots): string {
  const key = [slots.top ?? slots.dress, slots.layer, slots.bottom].map((piece) => piece?.id ?? "").join("|");
  return slots.over ? `${key}|${slots.over.id}` : key;
}

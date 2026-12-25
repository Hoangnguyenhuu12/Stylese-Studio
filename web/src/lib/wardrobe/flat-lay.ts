// Based on "Every outfit you own", Copyright (c) 2026 Javier Recio, MIT. See THIRD_PARTY_NOTICES.md.
/** Where each piece of an outfit goes when they are laid out over each other, as on a bed. */
import type { AccessoryKind, Piece, Slots } from "./types";

/** The ground, in the units used below. */
export const GROUND = { width: 128, height: 176 };
/** Largest width and height of an accessory. */
const EXTRA_SIZE: Record<AccessoryKind, [width: number, height: number]> = {
  glasses: [25, 10], bracelet: [17, 17], ring: [11, 10], belt: [24, 24], hat: [24, 18], bag: [26, 32], watch: [10, 48], necklace: [18, 33], other: [20, 18],
};
const MAX_EXTRAS = 8;
/** Bottoms wider than this for their height are shorts or skirts. */
const SHORT_RATIO = 0.8;

export type Placed = { piece: Piece; x: number; y: number; width: number; height: number; rotate: number };

/** Places from back to front. `ratioOf` gives a picture's width divided by its height. */
export function layFlat(slots: Slots, ratioOf: (piece: Piece) => number): Placed[] {
  const { top, layer, over, bottom, dress, shoes } = slots;
  const placed: Placed[] = [];
  /** `center` is the middle of the piece, `y` its upper edge. It fits inside `maxWidth` and `maxHeight`. */
  const put = (piece: Piece, center: number, y: number, maxHeight: number, maxWidth: number, rotate = 0) => {
    const ratio = ratioOf(piece);
    const width = Math.min(maxWidth, maxHeight * ratio);
    placed.push({ piece, x: center - width / 2, y, width, height: width / ratio, rotate });
  };

  const middle = layer ? 74 : 64;
  const short = bottom !== null && ratioOf(bottom) > SHORT_RATIO;
  // Short bottoms leave room below, so everything moves down a little.
  const drop = short ? 12 : 0;
  const threeUp = over !== null && !dress;

  if (bottom) put(bottom, middle, (top || layer ? (short ? 66 : 62) : 30) + drop, 106, short ? 58 : 66);
  if (over) {
    if (dress) put(over, 30, 66, 62, 56, -4);
    else put(over, 27, 7 + drop, 60, 56, -5);
  }
  if (layer) {
    if (threeUp) put(layer, 64, 3 + drop, 62, 58);
    else put(layer, over ? 36 : 42, 5 + drop, over ? 60 : 72, over ? 60 : 78, -5);
  }
  if (dress) put(dress, layer ? 84 : 64, layer ? 11 : 6, 132, 84, layer ? 2 : 0);
  if (top) {
    if (threeUp) put(top, 101, 10 + drop, 54, 52, 3);
    else put(top, layer ? 82 : 64, (layer ? 11 : 6) + drop - (top.hooded ? 6 : 0), top.hooded ? 80 : 70, layer ? 74 : 80, layer ? 2 : 0);
  }
  if (shoes) put(shoes, short ? middle : bottom || dress ? 109 : 64, short ? 142 : 146, 24, short ? 38 : 36);

  const extras = slots.extras.slice(0, MAX_EXTRAS);
  const crowded = over !== null && dress !== null;
  const necklace = top || dress ? extras.find((piece) => piece.kind === "necklace") : undefined;
  const watch = extras.find((piece) => piece.kind === "watch");
  if (necklace) {
    if (threeUp) put(necklace, 101, 11 + drop, 26, 15);
    else put(necklace, layer ? 82 : 64, (layer ? 12 : 7) + drop, 33, 18);
  }
  if (watch) put(watch, 9, crowded ? 128 : 92, crowded ? 40 : 48, 10);
  // The others fill the left side from the top, then the right.
  let left = crowded ? 132 : 92, right = 88;
  const rest = extras.filter((piece) => piece !== necklace && piece !== watch).sort((a, b) => b.kind.localeCompare(a.kind));
  for (const [index, piece] of rest.entries()) {
    const gap = rest[index + 1]?.kind === piece.kind ? 1.5 : 6;
    const [width, maxHeight] = EXTRA_SIZE[piece.kind];
    const height = Math.min(maxHeight, width / ratioOf(piece));
    if (left + height < 172) { put(piece, watch ? 28 : 17, left, maxHeight, width); left += height + gap; }
    else { put(piece, 114, right, maxHeight, Math.min(width, 22)); right += height + gap; }
  }
  return placed;
}

/** True for a color so light that it needs a deeper ground to stand out. */
export const isNearWhite = (hex: string) => [1, 3, 5].every((at) => parseInt(hex.slice(at, at + 2), 16) > 212);
/** True for a color so dark that a dark outline would vanish on it. */
export const isNearBlack = (hex: string) => [1, 3, 5].every((at) => parseInt(hex.slice(at, at + 2), 16) < 70);

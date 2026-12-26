/** Turns the colors of an inspiration picture into pieces shops can be searched for. No AI; the picture stays on the device. */
import { pieceFromName } from "./gaps";
import type { Colors } from "./rebuild";
import { CONTEXT_TARGETS, WARMTH_TARGETS } from "./tuning";
import type { Piece, WardrobeContext, Weather } from "./types";

export const PIN_KINDS = ["top", "bottom", "skirt", "dress"] as const;
export type PinKind = (typeof PIN_KINDS)[number];
const NAMES: Record<PinKind, string> = { top: "Áo", bottom: "Quần dài", skirt: "Chân váy", dress: "Váy liền" };

/** `WARMTH_TARGETS` are for a whole outfit; this turns them into the share of one garment. */
const PIECES = 1.5;

/** The colors say nothing about the garment itself, so its warmth and formality follow the chosen occasion and weather. */
export function pinPiece(kind: PinKind, { upper, lower }: Colors, context: WardrobeContext, weather: Weather): Piece {
  const piece = pieceFromName(`pin-${kind}`, NAMES[kind])!;
  const whole = (value: number, most: number) => Math.min(most, Math.max(1, Math.round(value)));
  return { ...piece, hex: kind === "top" || kind === "dress" ? upper : lower, formality: whole(CONTEXT_TARGETS[context].formality, 4), warmth: whole(WARMTH_TARGETS[weather] / PIECES, 3) };
}

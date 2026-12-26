/** The quiz answers the matcher can use: favorite colors, and the styles it can recognise in clothes. */
import { colorName } from "../photo-details";
import type { STYLE } from "../vocab.generated";
import { colorToHex } from "./attributes";
import type { ToneReader } from "./color";
import { TASTE_WEIGHTS } from "./tuning";
import type { Piece } from "./types";

type Style = (typeof STYLE)[number];
/** Korean, vintage and feminine cannot be told from what a closet item records, so they are left out. */
export const READABLE_STYLES = ["minimalist", "elegant", "casual", "sporty", "streetwear"] as const satisfies readonly Style[];
export type ReadableStyle = (typeof READABLE_STYLES)[number];
/** Colors as "#rrggbb". */
export type Taste = { colors: string[]; styles: ReadableStyle[] };

const SHOWS: Record<ReadableStyle, (piece: Piece, tone: ToneReader) => boolean> = {
  // Black, white, gray and muted beige or navy: little spread between red, green and blue.
  minimalist: (piece, tone) => { const { saturation, lightness } = tone(piece); return saturation * (1 - Math.abs(2 * lightness - 1)) < 0.2; },
  elegant: (piece) => piece.formality >= 3,
  casual: (piece) => piece.formality === 2,
  sporty: (piece) => piece.formality === 1,
  streetwear: (piece) => piece.hooded,
};

/** Reads the saved quiz answers. Null when they hold nothing the matcher can use. */
export function readTaste(saved: string | null): Taste | null {
  let answers: { favorite_colors?: unknown; style?: unknown } | null = null;
  try { answers = JSON.parse(saved ?? "null"); } catch { /* Unreadable answers count as none. */ }
  const texts = (value: unknown) => Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];
  const colors = [...new Set(texts(answers?.favorite_colors).map(colorToHex).filter((hex) => hex !== undefined))].slice(0, 3);
  const chosen = texts(answers?.style);
  const styles = READABLE_STYLES.filter((style) => chosen.includes(style));
  return colors.length || styles.length ? { colors, styles } : null;
}

/** Points for clothes in the user's taste: one piece in a favorite color is enough, a style counts by its share. From 0 to `TASTE_WEIGHTS.color + TASTE_WEIGHTS.style`. */
export function tasteReader({ colors, styles }: Taste, tone: ToneReader): (clothes: Piece[]) => number {
  // By name, not by distance: black and navy are closer in value than two shades of white.
  const names = new Set(colors.map((hex) => colorName(hex, "en")));
  const known = new Map<Piece, { liked: boolean; styles: boolean[] }>();
  const read = (piece: Piece) => {
    let entry = known.get(piece);
    if (!entry) known.set(piece, (entry = { liked: names.has(colorName(piece.hex, "en")), styles: styles.map((style) => SHOWS[style](piece, tone)) }));
    return entry;
  };
  return (clothes) => {
    const marks = clothes.map(read);
    const share = (counts: (mark: (typeof marks)[number]) => boolean) => marks.filter(counts).length / marks.length;
    return (marks.some((mark) => mark.liked) ? TASTE_WEIGHTS.color : 0) + Math.max(0, ...styles.map((_, index) => share((mark) => mark.styles[index]))) * TASTE_WEIGHTS.style;
  };
}

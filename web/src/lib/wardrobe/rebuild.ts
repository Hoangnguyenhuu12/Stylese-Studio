/** Finds the closet outfits closest in color to a picture. Rule-based, no AI: the user can correct the two colors. */
import { combine } from "./combine";
import type { MatchRequest, Piece, Slots } from "./types";

/** Perceived lightness and color (OKLab). */
function lab(hex: string) {
  const [r, g, b] = [1, 3, 5].map((at) => { const value = parseInt(hex.slice(at, at + 2), 16) / 255; return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4; });
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0815 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
}

/** 0 for the same color, 1 from black to white. Hue counts double, so gray does not pass for beige. */
export function colorDistance(a: string, b: string) {
  const [one, two] = [lab(a), lab(b)];
  return Math.hypot(one[0] - two[0], 2 * (one[1] - two[1]), 2 * (one[2] - two[2]));
}

/** Beyond this a piece does not look like the color asked for. Black and navy are about 0.2 apart. */
const FAR = 0.2;
/** Pieces of each kind that are tried. */
const NEAREST = 12;
/** How much a point of matching score counts against color. Only settles near ties. */
const SCORE_SHARE = 0.03;

export type Colors = { upper: string; lower: string };
/** `farUpper` and `farLower` say that the closet has nothing near that color. */
export type Rebuilt = { looks: Slots[]; farUpper: boolean; farLower: boolean };

export function rebuildLooks(pieces: Piece[], request: MatchRequest, { upper, lower }: Colors, count = 4): Rebuilt {
  const usable = pieces.filter((piece) => !piece.inWash);
  const near = (category: Piece["category"], distance: (piece: Piece) => number) => usable.filter((piece) => piece.category === category).sort((a, b) => distance(a) - distance(b)).slice(0, NEAREST);
  const toUpper = (piece: Piece) => colorDistance(piece.hex, upper), toLower = (piece: Piece) => colorDistance(piece.hex, lower);
  const toBoth = (piece: Piece) => (toUpper(piece) + toLower(piece)) / 2;
  const tops = near("top", toUpper), bottoms = near("bottom", toLower), dresses = near("dress", toBoth);
  const others = usable.filter((piece) => piece.category !== "top" && piece.category !== "bottom" && piece.category !== "dress");

  const found = combine([...tops, ...bottoms, ...dresses, ...others], { layers: request.weather === "cold" ? "any" : "none", ...request });
  const best = found[0]?.score ?? 0;
  const distance = ({ top, layer, over, bottom, dress }: Slots) => dress ? toBoth(dress) : (Math.min(...[top, layer, over].filter((piece) => piece !== null).map(toUpper)) + toLower(bottom!)) / 2;
  const ranked = found.map(({ slots, score }) => ({ slots, value: distance(slots) + (best - score) * SCORE_SHARE })).sort((a, b) => a.value - b.value);
  // One outfit per pair, so layers do not fill the list with the same clothes.
  const seen = new Set<string>();
  const looks = ranked.filter(({ slots }) => { const key = slots.dress?.id ?? `${slots.top!.id}|${slots.bottom!.id}`; return !seen.has(key) && seen.add(key); }).slice(0, count).map(({ slots }) => slots);

  const far = (list: Piece[], to: (piece: Piece) => number) => list.every((piece) => to(piece) > FAR);
  return { looks, farUpper: far([...tops, ...dresses, ...others.filter((piece) => piece.category === "outerwear")], toUpper), farLower: far([...bottoms, ...dresses], toLower) };
}

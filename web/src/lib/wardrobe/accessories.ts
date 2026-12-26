// Based on "Every outfit you own", Copyright (c) 2026 Javier Recio, MIT. See THIRD_PARTY_NOTICES.md.
import type { ToneReader } from "./color";
import type { AccessoryKind, Piece, Weather } from "./types";

/** Small stable number from text, so choices vary between outfits but never between visits. */
export function hashText(text: string): number {
  let hash = 7;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash;
}

type Setting = { formality: number; workout?: boolean; weather: Weather; tone: ToneReader; /** Another number gives another set. */ turn?: number };

/** Pick accessories for a top and bottom, or for a dress (`bottom` null). */
export function pickAccessories(base: Piece, bottom: Piece | null, accessories: Piece[], { formality, workout, weather, tone, turn = 0 }: Setting): Piece[] {
  if (workout) return [];
  const seed = hashText(base.id + (bottom?.id ?? "")) + turn;
  const usable = weather === "cold" ? accessories.filter((piece) => piece.kind !== "necklace") : accessories;
  const ofKind = (kind: AccessoryKind, gold = false) => usable.filter((piece) => piece.kind === kind && piece.gold === gold);
  const take = (kind: AccessoryKind, count: number) => {
    const options = ofKind(kind);
    return Array.from({ length: Math.min(count, options.length) }, (_, index) => options[(seed + index) % options.length]);
  };

  const dark = tone(base).lightness < 0.4;
  const watches = ofKind("watch");
  const matching = watches.find((piece) => /black|đen/i.test(piece.name) === dark) ?? watches[0];
  const watch = matching ? [matching] : [];
  const goldNecklace = ofKind("necklace", true).slice(0, 1);
  const necklace = take("necklace", 1);
  const rings = (count: number) => take("ring", count);
  const bracelets = (count: number) => take("bracelet", count);

  const dressy = formality >= 3;
  const sets = dressy
    ? [
        [...watch, ...rings(2), ...bracelets(1)],
        [...necklace, ...rings(3), ...bracelets(1)],
        [...watch, ...rings(1)],
        [...watch, ...necklace, ...rings(1), ...bracelets(2)],
        goldNecklace.length ? goldNecklace : [...watch, ...bracelets(1)],
      ]
    : [
        [...watch, ...rings(1)],
        [...watch, ...rings(2), ...bracelets(2)],
        [],
        [...necklace, ...rings(2), ...bracelets(1)],
        goldNecklace.length ? goldNecklace : watch,
        [...watch, ...bracelets(2)],
        [...watch, ...rings(2)],
      ];
  return [
    ...sets[seed % sets.length],
    ...(bottom?.takesBelt && seed % 3 ? take("belt", 1) : []),
    ...(weather === "hot" && !dressy && seed % 2 ? take("glasses", 1) : []),
  ];
}

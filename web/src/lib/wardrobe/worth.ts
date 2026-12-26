// Based on "Every outfit you own", Copyright (c) 2026 Javier Recio, MIT. See THIRD_PARTY_NOTICES.md.
/** What a piece the user does not own yet would add to the closet. Rule-based estimates, no AI. */
import { combine, type Combination } from "./combine";
import { findGap } from "./fit";
import { coreKey, slotPieces } from "./slots";
import { TIER_GAPS } from "./tuning";
import type { MatchRequest, Piece, Slots, WardrobeContext } from "./types";

type Setting = Pick<MatchRequest, "context" | "weather">;
/** Everyday life in Vietnam: mostly hot, sometimes cool. */
const SETTINGS: Setting[] = [
  { context: "cafe_hangout", weather: "hot" }, { context: "cafe_hangout", weather: "mild" }, { context: "cafe_hangout", weather: "cool" },
  { context: "office", weather: "mild" }, { context: "date", weather: "mild" }, { context: "party", weather: "mild" },
];

/**
 * `outfits` counts every outfit with the piece on a mild everyday outing. `strong` counts those that
 * rank with the best in some setting; for shoes, the outfits they suit better than the pairs owned.
 * `opens` lists occasions that have a fitting outfit only with the piece.
 */
export type Worth = { outfits: number; strong: number; looks: Slots[]; opens: WardrobeContext[] };
const NOTHING: Worth = { outfits: 0, strong: 0, looks: [], opens: [] };

/** Remembers which occasions the closet covers, so several pieces can be compared quickly. */
export function worthReader(owned: Piece[]): (piece: Piece) => Worth {
  const covered = new Map<Setting, boolean>();
  const fits = (found: Combination[], pieces: Piece[], setting: Setting) => found.length > 0 && !findGap(found, pieces, setting);
  return (piece) => {
    if (piece.category === "accessory") return NOTHING;
    const pieces = [...owned.filter((other) => other.id !== piece.id), { ...piece, inWash: false }];
    const settings = [...SETTINGS,
      ...(piece.warmth > 1 ? [{ context: "cafe_hangout", weather: "cold" } as const] : []),
      ...(piece.formality === 4 ? [{ context: "wedding", weather: "mild" } as const] : []),
      ...(piece.formality === 1 ? [{ context: "workout", weather: "hot" } as const] : [])];
    const strong = new Map<string, Combination>();
    const opens = new Set<WardrobeContext>();
    let outfits = 0;
    for (const setting of settings) {
      const found = combine(pieces, setting);
      const mine = found.filter(({ slots }) => slotPieces(slots).some(({ id }) => id === piece.id));
      if (setting.context === "cafe_hangout" && setting.weather === "mild") outfits = mine.length;
      for (const entry of mine) {
        if (entry.score < found[0].score - TIER_GAPS[0]) continue;
        const key = coreKey(entry.slots);
        if (entry.score > (strong.get(key)?.score ?? -Infinity)) strong.set(key, entry);
      }
      const known = SETTINGS.find((other) => other.context === setting.context && other.weather === setting.weather) ?? setting;
      if (!covered.has(known)) covered.set(known, fits(combine(owned, setting), owned, setting));
      if (!covered.get(known) && fits(mine, pieces, setting)) opens.add(setting.context);
    }

    const ranked = [...strong.values()].sort((a, b) => b.score - a.score).map(({ slots }) => slots);
    const main = (slots: Slots) => [slots.top, slots.bottom, slots.dress].filter((other) => other && other.id !== piece.id);
    const looks: Slots[] = [];
    // Three looks that show different partners, then whatever is left.
    for (const slots of ranked) if (looks.length < 3 && !looks.some((look) => main(look).some((other) => main(slots).includes(other)))) looks.push(slots);
    for (const slots of ranked) if (looks.length < 3 && !looks.includes(slots)) looks.push(slots);
    return { outfits, strong: strong.size, looks, opens: [...opens] };
  };
}

export type Verdict = "buy" | "consider" | "skip";
/** Whether a piece is worth buying, given how many owned pieces do the same job. */
export function verdictOf(piece: Piece, { strong, opens }: Worth, alike: number): Verdict {
  if (opens.length && !alike) return "buy";
  if (piece.category === "accessory") return alike ? "skip" : "consider";
  // For shoes, no strong outfit means the pairs owned already do as well.
  if (!strong && (alike || piece.category === "shoes")) return "skip";
  return strong && !alike ? "buy" : "consider";
}

/** Kinds of clothes that do a different job even in the same color. */
const SORTS = [/\b(jeans?|denim|bò)\b/, /\b(váy|skirt)\b/, /\b(sơ mi|shirt|blouse|kiểu)\b/, /\b(polo)\b/, /\b(thun|phông|tee|t-shirt)\b/, /\b(len|sweater|knit)\b/, /\b(boots?|bốt)\b/, /\b(sandals?|dép)\b/, /\b(sneakers?|thể thao)\b/, /\b(giày tây|loafers?|giày lười|oxford|cao gót|heels?)\b/, /\b(blazer|vest|suit)\b/, /\b(hoodie|nỉ)\b/];
const words = (name: string) => ` ${name.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}-]+/gu, " ").trim()} `;
// \b does not know Vietnamese letters, so whole words are found by the spaces around them.
const SORT_TESTS = SORTS.map(({ source }) => new RegExp(source.replace(/^\\b/, " ").replace(/\\b$/, " ")));
const sortOf = (piece: Piece) => { const name = words(piece.name.replace(/t-shirt/i, "tee")); return SORT_TESTS.findIndex((test) => test.test(name)); };

const TWIN_COLOR = 62;
/** Pieces already owned that do the same job. */
export function twins(piece: Piece, owned: Piece[]): Piece[] {
  const channels = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const [color, sort] = [channels(piece.hex), sortOf(piece)];
  return owned.filter((other) => {
    if (other.id === piece.id || other.category !== piece.category) return false;
    const otherSort = sortOf(other);
    return (sort < 0 || otherSort < 0 || sort === otherSort)
      && Math.hypot(...channels(other.hex).map((value, index) => value - color[index])) < TWIN_COLOR
      && (other.formality === piece.formality || (other.formality > 2 && piece.formality > 2))
      && other.open === piece.open && other.short === piece.short && other.patterned === piece.patterned && Math.abs(other.warmth - piece.warmth) < 2
      && (piece.category !== "accessory" || other.kind === piece.kind);
  });
}

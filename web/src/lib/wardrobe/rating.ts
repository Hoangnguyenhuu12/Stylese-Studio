/**
 * Outfits for people to judge, and their answers as files. The answers become the reference
 * for the numbers in tuning.ts, so nothing here may depend on earlier answers.
 */
import { hashText } from "./accessories";
import { buildLooks } from "./diversify";
import { coreKey, slotPieces } from "./slots";
import { CONTEXTS, WEATHERS, type Look, type Piece, type Slots, type Tier, type WardrobeContext, type Weather } from "./types";

export type Situation = { context: WardrobeContext; weather: Weather };
/** One outfit to judge, with what the matcher thought of it. */
export type Sample = Situation & { slots: Slots; score: number; tier: Tier };
/** One answer. `slots` keeps every piece as the matcher saw it, so later edits to the closet do not matter. */
export type Rating = Sample & { id: string; rater: string; wear: boolean; createdAt: string };

export const SET_SIZE = 100;
/** Outfits in a row for one situation, so the rater is not switching all the time. */
const RUN = 2;
/** Outfits with the same clothes are the same question only for the same rater and situation. */
export const ratingId = (rater: string, { context, weather, slots }: Pick<Sample, "context" | "weather" | "slots">) => JSON.stringify([rater, context, weather, coreKey(slots)]);
export const cleanRater = (name: string) => name.normalize("NFC").trim().replace(/\s+/g, " ").slice(0, 40);

export function situations(context: WardrobeContext | "all", weather: Weather | "all"): Situation[] {
  const list = (context === "all" ? CONTEXTS : [context]).flatMap((c) => (weather === "all" ? WEATHERS : [weather]).map((w) => ({ context: c, weather: w })));
  return list.map((entry) => ({ entry, order: hashText(`${entry.context} ${entry.weather}`) })).sort((a, b) => a.order - b.order).map(({ entry }) => entry);
}

/** Every outfit for a situation, one queue per tier, in an order that only depends on the outfits. */
function queues(pieces: Piece[], situation: Situation): Look[][] {
  const order = new Map<Look, number>();
  const looks = buildLooks(pieces, situation);
  for (const look of looks) order.set(look, hashText(`${situation.context} ${situation.weather} ${look.key}`));
  return [0, 1, 2].map((tier) => looks.filter((look) => look.tier === tier).sort((a, b) => order.get(a)! - order.get(b)! || (a.key < b.key ? -1 : 1)));
}

/**
 * Pick outfits evenly over the situations and the three tiers, weak ones included: a matcher can
 * only learn what is wrong from outfits people refuse. The same closet always gives the same set,
 * so two people can judge it separately. Pauses between situations to keep the page responsive.
 */
export async function buildRatingSet(pieces: Piece[], list: Situation[], size = SET_SIZE, pause: (done: number) => Promise<void> = async () => {}): Promise<Sample[]> {
  // What is in the wash today says nothing about taste.
  const clean = pieces.map((piece) => ({ ...piece, inWash: false }));
  const open: { situation: Situation; tiers: Look[][]; next: number }[] = [];
  for (const [index, situation] of list.entries()) {
    open.push({ situation, tiers: queues(clean, situation), next: index % 3 });
    await pause(index + 1);
  }
  const chosen: Sample[] = [];
  const used = new Set<string>();
  while (chosen.length < size) {
    const before = chosen.length;
    for (const place of open) for (let turn = 0; turn < RUN && chosen.length < size; turn++) {
      const waiting = [0, 1, 2].map((step) => place.tiers[(place.next + step) % 3]).find((queue) => queue.length);
      if (!waiting) break;
      // Clothes not shown yet come first.
      const fresh = waiting.findIndex((look) => !used.has(look.key));
      const [{ key, slots, score, tier }] = waiting.splice(Math.max(0, fresh), 1);
      used.add(key);
      chosen.push({ ...place.situation, slots, score, tier });
      place.next = (tier + 1) % 3;
    }
    if (chosen.length === before) break;
  }
  return chosen;
}

// ---------- files ----------

const FORMAT = "stylese-ratings";

export function ratingsToJson(ratings: Rating[]): string {
  return JSON.stringify({ format: FORMAT, version: 1, exportedAt: new Date().toISOString(), ratings }, null, 1);
}

/** A cell for a spreadsheet. A leading quote keeps names such as "=1+1" from running as formulas. */
function cell(value: string | number): string {
  const text = typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** One line per answer, for Excel or Google Sheets. */
export function ratingsToCsv(ratings: Rating[]): string {
  const names = (pieces: (Piece | null)[]) => pieces.filter((piece) => piece !== null).map((piece) => piece.name).join("; ");
  const lines = ratings.map(({ createdAt, rater, context, weather, wear, tier, score, slots }) => [
    createdAt, rater, context, weather, wear ? "wear" : "not_wear", tier, Math.round(score * 1000) / 1000,
    names([slots.top]), names([slots.layer, slots.over]), names([slots.bottom]), names([slots.dress]), names([slots.shoes]), names(slots.extras),
  ]);
  const head = ["rated_at", "rater", "occasion", "weather", "answer", "tier", "score", "top", "layers", "bottom", "dress", "shoes", "accessories"];
  // The mark at the start makes Excel read Vietnamese letters correctly.
  return "\ufeff" + [head, ...lines].map((line) => line.map(cell).join(",")).join("\r\n") + "\r\n";
}

const isPiece = (value: unknown): value is Piece => {
  const piece = value as Piece | null;
  return Boolean(piece && typeof piece === "object" && typeof piece.id === "string" && typeof piece.name === "string" && typeof piece.category === "string" && /^#[0-9a-f]{6}$/.test(piece.hex) && Number.isFinite(piece.warmth) && Number.isFinite(piece.formality));
};

/** Check an answer read from a backup file. Null when it cannot be used. */
export function readRating(value: unknown): Rating | null {
  const entry = value as Rating | null;
  const slots = entry?.slots;
  if (!entry || !slots || typeof slots !== "object" || !Array.isArray(slots.extras)) return null;
  const rater = typeof entry.rater === "string" ? cleanRater(entry.rater) : "";
  const one = (piece: unknown) => (isPiece(piece) ? piece : null);
  const read: Slots = { top: one(slots.top), layer: one(slots.layer), over: one(slots.over), bottom: one(slots.bottom), dress: one(slots.dress), shoes: one(slots.shoes), extras: slots.extras.filter(isPiece) };
  const complete = slotPieces(read).length === [slots.top, slots.layer, slots.over, slots.bottom, slots.dress, slots.shoes].filter(Boolean).length + slots.extras.length;
  if (!rater || !complete || !slotPieces(read).length || typeof entry.wear !== "boolean" || !CONTEXTS.includes(entry.context) || !WEATHERS.includes(entry.weather) || ![0, 1, 2].includes(entry.tier) || !Number.isFinite(entry.score)) return null;
  const { context, weather, wear, score, tier } = entry;
  return { id: ratingId(rater, { context, weather, slots: read }), rater, context, weather, wear, score, tier, slots: read, createdAt: typeof entry.createdAt === "string" ? entry.createdAt : new Date().toISOString() };
}

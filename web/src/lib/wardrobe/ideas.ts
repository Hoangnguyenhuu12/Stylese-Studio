/** Turns the ranked outfits into the ideas people see: near-copies become one idea, and the shoes take turns. */
import { toneReader } from "./color";
import { shoeValue, type ScoreContext } from "./score";
import { slotPieces } from "./slots";
import { CONTEXT_TARGETS, FORMALITY_TOLERANCE, SAME_COLOR, SHOE_TURNS, VIETNAM_RULES, WARMTH_TARGETS } from "./tuning";
import type { Look, MatchRequest, Piece, Slots, Tier } from "./types";

/** `looks` differ only in clothes that look alike, such as five black T-shirts. The first one leads. */
export type Idea = { key: string; tier: Tier; looks: Look[] };

function colorDistance(a: string, b: string) {
  return Math.hypot(...[1, 3, 5].map((at) => parseInt(a.slice(at, at + 2), 16) - parseInt(b.slice(at, at + 2), 16)));
}

/** The matcher cannot tell these apart, and in an outfit they do the same job. */
export function lookAlike(a: Piece, b: Piece): boolean {
  return a.category === b.category && a.formality === b.formality && a.warmth === b.warmth && a.open === b.open && a.short === b.short
    && a.hooded === b.hooded && a.patterned === b.patterned && a.takesBelt === b.takesBelt && colorDistance(a.hex, b.hex) <= SAME_COLOR;
}

/** Shoes that suit the clothes about equally well as the best pair. */
function goodShoes(slots: Slots, shoes: Piece[], context: ScoreContext): Piece[] {
  const clothes = slotPieces({ ...slots, shoes: null, extras: [] }).map((piece) => piece.formality);
  const low = Math.min(...clothes), high = Math.max(...clothes);
  const base = (slots.dress ?? slots.top)!;
  const rated = shoes
    .filter((piece) => Math.max(high, piece.formality) - Math.min(low, piece.formality) <= Math.max(FORMALITY_TOLERANCE, high - low))
    .map((piece) => ({ piece, value: shoeValue(piece, base, slots.bottom, context) }))
    .sort((a, b) => b.value - a.value);
  return rated.filter(({ value }) => value >= rated[0].value - SHOE_TURNS).map(({ piece }) => piece);
}

/** Group outfits from `buildLooks`, keeping their order. Hiding one outfit leaves the other ideas, and their shoes, as they were. */
export function toIdeas(looks: Look[], pieces: Piece[], request: MatchRequest, hidden: ReadonlySet<string> = new Set()): Idea[] {
  const family = new Map<string, string>();
  const leaders: Piece[] = [];
  for (const piece of pieces) {
    const leader = leaders.find((other) => lookAlike(other, piece));
    if (!leader) leaders.push(piece);
    family.set(piece.id, (leader ?? piece).id);
  }
  const ideas = new Map<string, Idea>();
  for (const look of looks) {
    const { top, dress, layer, over, bottom } = look.slots;
    const key = [top ?? dress, layer, over, bottom].map((piece) => piece ? family.get(piece.id) : "").join("|");
    const idea = ideas.get(key);
    if (idea) idea.looks.push(look);
    else ideas.set(key, { key, tier: look.tier, looks: [look] });
  }

  const context: ScoreContext = { formality: CONTEXT_TARGETS[request.context].formality, warmth: WARMTH_TARGETS[request.weather], weather: request.weather, worn: request.worn ?? {}, tone: toneReader(), rules: VIETNAM_RULES };
  const shoes = pieces.filter((piece) => piece.category === "shoes" && !piece.inWash);
  const chosen = pieces.some((piece) => piece.category === "shoes" && request.keep?.includes(piece.id));
  const turns = new Map<Piece, number>();
  return [...ideas.values()].map((idea) => {
    const lead = idea.looks[0].slots;
    let pair = lead.shoes;
    if (pair && !chosen) {
      const count = (piece: Piece) => turns.get(piece) ?? 0;
      // The best pair first, then whichever has been shown least.
      pair = goodShoes(lead, shoes, context).reduce<Piece | null>((best, piece) => !best || count(piece) < count(best) ? piece : best, null) ?? pair;
      turns.set(pair, count(pair) + 1);
    }
    // Going through look-alikes changes that piece only, not the shoes and accessories.
    return { ...idea, looks: idea.looks.filter((look) => !hidden.has(look.key)).map((look) => ({ ...look, slots: { ...look.slots, shoes: pair, extras: lead.extras } })) };
  }).filter((idea) => idea.looks.length > 0);
}

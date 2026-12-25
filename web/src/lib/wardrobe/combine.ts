// Based on "Every outfit you own", Copyright (c) 2026 Javier Recio, MIT. See THIRD_PARTY_NOTICES.md.
import { hashText, pickAccessories } from "./accessories";
import { toneReader } from "./color";
import { layerPenalty, localPenalty, outfitWarmth, scoreClothes, type ScoreContext } from "./score";
import { assignSlots, canCover, isPullover, layerRank } from "./slots";
import { CONTEXT_TARGETS, FORMALITY_TOLERANCE, LIMITS, LOCAL_WEIGHTS, VIETNAM_RULES, WARMTH_TARGETS, WEIGHTS, type ContextTarget, type LocalRules } from "./tuning";
import type { LayerChoice, MatchRequest, Piece, Slots } from "./types";

export type CombineOptions = {
  /** Defaults to the rules for Vietnam. */
  rules?: LocalRules;
  /** Replaces the target of `request.context`. */
  target?: ContextTarget;
};
export type Combination = { slots: Slots; score: number; warmth: number };

type Pair = { base: Piece; bottom: Piece | null };
type Candidate = Pair & { layers: Piece[]; shoes: Piece | null; score: number; warmth: number };

function layersFit(count: number, choice: LayerChoice) {
  return choice === "any" || count === (choice === "none" ? 0 : choice === "one" ? 1 : 2);
}

/** Every outfit the pieces make for a request, best first, at most LIMITS.outfits. */
export function combine(pieces: Piece[], request: MatchRequest, options: CombineOptions = {}): Combination[] {
  const { weather, worn = {}, layers: layerChoice = "any" } = request;
  const rules = options.rules ?? VIETNAM_RULES;
  const target = options.target ?? CONTEXT_TARGETS[request.context];
  const { formality, workout = false } = target;
  const cold = weather === "cold";
  const tone = toneReader();
  const context: ScoreContext = { formality, warmth: WARMTH_TARGETS[weather], weather, worn, tone, rules };

  const byId = new Map(pieces.map((piece) => [piece.id, piece]));
  const kept = [...new Set(request.keep)].map((id) => byId.get(id)).filter((piece) => piece !== undefined);
  const isKept = new Set(kept);
  // Asking for a piece on purpose brings it out of the wash.
  const usable = [...pieces.filter((piece) => !piece.inWash), ...kept.filter((piece) => piece.inWash)];
  const of = (category: Piece["category"]) => usable.filter((piece) => piece.category === category);
  const keptOf = (category: Piece["category"]) => kept.filter((piece) => piece.category === category);
  const keptOrAll = (category: Piece["category"]) => { const own = keptOf(category); return own.length ? own.slice(0, 1) : of(category); };
  const keptSlots = assignSlots(kept);
  const keptUpper = kept.filter((piece) => piece.category === "top" || piece.category === "outerwear");
  const tops = of("top"), accessories = of("accessory"), allShoes = keptOrAll("shoes");

  let bottoms = keptOrAll("bottom");
  if (cold && !keptOf("bottom").length && bottoms.some((piece) => !piece.short)) bottoms = bottoms.filter((piece) => !piece.short);
  const noDress = keptOf("bottom").length > 0 || keptOf("top").some((piece) => !canCover(piece)) || (workout && !keptSlots.dress);
  const pairs: Pair[] = [
    ...(noDress ? [] : keptOrAll("dress")).map((base) => ({ base, bottom: null })),
    ...(keptSlots.dress ? [] : tops.flatMap((base) => bottoms.map((bottom) => ({ base, bottom })))),
  ];

  const outer = [
    ...(weather === "hot" ? keptOf("outerwear") : of("outerwear")),
    ...tops.filter((piece) => piece.open),
    ...(cold || weather === "cool" ? tops.filter(isPullover) : []),
  ];
  let stacks: Piece[][] = workout && !keptOf("outerwear").length ? [[]] : [[], ...outer.map((layer) => [layer])];
  if (cold && !workout) {
    const fit = ([a, b]: Piece[]) => Math.abs((a.formality + b.formality) / 2 - formality) - (a.warmth + b.warmth) * 0.3;
    const doubles = outer.flatMap((under) => outer.filter((over) => layerRank(under) < layerRank(over)).map((over) => [under, over]));
    const room = Math.max(LIMITS.minStacks, Math.min(LIMITS.maxStacks, Math.floor(LIMITS.twoLayerOutfits / (pairs.length || 1))));
    stacks.push(...doubles.sort((a, b) => fit(a) - fit(b)).slice(0, room));
  }
  // Before the limit below, so a large closet does not lose the outfits asked for. The original filters after it.
  stacks = stacks.filter((stack) => layersFit(stack.length, layerChoice));

  /** Highest minus lowest formality, leaving out what the user asked for. */
  const gapTooWide = (clothes: Piece[], shoes: Piece | null) => {
    let low = Infinity, high = -Infinity;
    for (const piece of shoes ? [...clothes, shoes] : clothes) {
      if (isKept.has(piece)) continue;
      low = Math.min(low, piece.formality);
      high = Math.max(high, piece.formality);
    }
    return high - low > FORMALITY_TOLERANCE;
  };

  /** Shoes for a pair, best first. Layers do not change the order. */
  const rankShoes = ({ base, bottom }: Pair): Piece[] => {
    const lead = bottom ?? base;
    const outfitId = base.id + (bottom?.id ?? "");
    return allShoes.map((shoes) => {
      let value = -Math.abs(shoes.formality - formality) * WEIGHTS.shoes.context
        - Math.abs(shoes.formality - Math.min(lead.formality, 2)) * WEIGHTS.shoes.outfit
        - Math.abs(tone(shoes).warm - tone(lead).warm) * WEIGHTS.shoes.undertone
        + (hashText(shoes.id + outfitId) % 100) / WEIGHTS.shoes.variety
        - (worn[shoes.id] || 0) * WEIGHTS.shoes.worn;
      if (weather === "rainy" && rules.rainy && shoes.rainShy) value -= LOCAL_WEIGHTS.rainShyShoeChoice;
      return { shoes, value };
    }).sort((a, b) => b.value - a.value).map((entry) => entry.shoes);
  };

  const found: Candidate[] = [];
  for (const pair of pairs) {
    const { base, bottom } = pair;
    const start = bottom ? [base, bottom] : [base];
    const shoeOrder = rankShoes(pair);
    for (const layers of stacks) {
      const [layer, over] = layers;
      if (layers.includes(base) || (layer && canCover(base) && (over || isPullover(layer)))) continue;
      const clothes = [...start, ...layers];
      if (keptUpper.some((piece) => !clothes.includes(piece))) continue;
      if (rules.formalityGap && gapTooWide(clothes, null)) continue;
      // No fitting pair of shoes is better shown as a gap than filled with a wrong one.
      const shoes = (rules.formalityGap ? shoeOrder.find((option) => !gapTooWide(clothes, option)) : shoeOrder[0]) ?? null;
      let score = scoreClothes(clothes, context);
      for (const part of layerPenalty(base, layer, over, context)) score -= part;
      score -= localPenalty(clothes, shoes, context);
      found.push({ base, bottom, layers, shoes, score, warmth: outfitWarmth(clothes) });
    }
  }

  const warm = cold ? found.filter((entry) => entry.warmth >= LIMITS.coldMinWarmth) : found;
  return (warm.length ? warm : found)
    .sort((a, b) => b.score - a.score)
    .slice(0, LIMITS.outfits)
    .map(({ base, bottom, layers, shoes, score, warmth }) => ({
      score,
      warmth,
      slots: {
        top: bottom ? base : null,
        layer: layers[0] ?? null,
        over: layers[1] ?? null,
        bottom,
        dress: bottom ? null : base,
        shoes,
        extras: keptSlots.extras.length ? keptSlots.extras : pickAccessories(base, bottom, accessories, { formality, workout, weather, tone }),
      },
    }));
}

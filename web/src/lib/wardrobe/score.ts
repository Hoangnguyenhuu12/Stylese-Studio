// Based on "Every outfit you own", Copyright (c) 2026 Javier Recio, MIT. See THIRD_PARTY_NOTICES.md.
import { hueDistance, strength, type ToneReader } from "./color";
import { LOCAL_WEIGHTS, WEIGHTS, type LocalRules } from "./tuning";
import type { Piece, Weather } from "./types";

export type ScoreContext = {
  formality: number;
  warmth: number;
  weather: Weather;
  worn: Record<string, number>;
  tone: ToneReader;
  rules: LocalRules;
};

/** Total warmth, halved. A dress counts twice because it covers both halves of the body. */
export function outfitWarmth(clothes: Piece[]): number {
  let sum = 0;
  for (const piece of clothes) sum += piece.warmth;
  return (sum + (clothes[0].category === "dress" ? clothes[0].warmth : 0)) / 2;
}

/** How well shoes go with a top and bottom, or with a dress (`bottom` null). Higher is better. */
export function shoeValue(shoes: Piece, base: Piece, bottom: Piece | null, { formality, weather, worn, tone, rules }: ScoreContext): number {
  const lead = bottom ?? base;
  const value = -Math.abs(shoes.formality - formality) * WEIGHTS.shoes.context
    - Math.abs(shoes.formality - Math.min(lead.formality, 2)) * WEIGHTS.shoes.outfit
    - Math.abs(tone(shoes).warm - tone(lead).warm) * WEIGHTS.shoes.undertone
    - (worn[shoes.id] || 0) * WEIGHTS.shoes.worn;
  return weather === "rainy" && rules.rainy && shoes.rainShy ? value - LOCAL_WEIGHTS.rainShyShoeChoice : value;
}

/** Score the clothes without shoes: `[top, bottom, ...layers]` or `[dress, ...layers]`. Higher is better. */
export function scoreClothes(clothes: Piece[], context: ScoreContext): number {
  const { formality: target, warmth: warmthTarget, worn, tone, rules } = context;
  let sum = 0, highest = -Infinity, lowest = Infinity, sportTop = false, sportBottom = false;
  for (const piece of clothes) {
    sum += piece.formality;
    highest = Math.max(highest, piece.formality);
    lowest = Math.min(lowest, piece.formality);
    if (piece.formality === 1) {
      if (piece.category === "top" && !piece.hooded) sportTop = true;
      if (piece.category === "bottom") sportBottom = true;
    }
  }
  const gap = sum / clothes.length - target;
  const warmth = outfitWarmth(clothes);
  const slack = warmthTarget >= 2 ? WEIGHTS.warmthSlack.cool : WEIGHTS.warmthSlack.other;
  const warmthMatters = warmthTarget >= 4 && warmth > warmthTarget ? 0 : 1;

  let score = -(gap > 0 ? gap * WEIGHTS.tooDressy : -gap * WEIGHTS.tooPlain)
    - Math.max(0, highest - lowest - 1) * WEIGHTS.formalitySpread
    - (sportTop && !sportBottom && target > 1 ? WEIGHTS.sportTopWithoutSportBottom : 0)
    - Math.max(0, Math.abs(warmth - warmthTarget) - slack) * WEIGHTS.warmthMiss * warmthMatters;

  if (clothes[0].category === "dress") {
    let repeats = 0;
    for (const piece of clothes) repeats += (worn[piece.id] || 0) * WEIGHTS.worn;
    return score + WEIGHTS.dress - repeats;
  }

  const top = tone(clothes[0]), bottom = tone(clothes[1]);
  const { lightness, hue } = WEIGHTS;
  const contrast = Math.abs(top.lightness - bottom.lightness);
  const share = rules.patterns && (clothes[0].patterned || clothes[1].patterned) ? LOCAL_WEIGHTS.patternColorShare : 1;
  score += (contrast < lightness.closeBelow ? lightness.close : contrast > lightness.apartAbove ? lightness.apart : lightness.between) * share;
  if (top.saturation > hue.colourfulAbove && bottom.saturation > hue.colourfulAbove) {
    const distance = hueDistance(top, bottom);
    score += (distance < hue.nearBelow ? hue.near : distance > hue.oppositeAbove ? hue.opposite : hue.clash) * share;
  }
  for (const piece of clothes) {
    score -= (worn[piece.id] || 0) * WEIGHTS.worn;
    if (warmthTarget <= 1 && piece.warmth > 1) score -= piece.warmth > 2 ? WEIGHTS.hotWarmPiece.warm : WEIGHTS.hotWarmPiece.medium;
    if (piece.hooded && target >= 3) score -= WEIGHTS.hoodWhenDressy;
    if (target === 1 && piece.formality > 1) score -= piece.category === "bottom" ? WEIGHTS.notSporty.bottom : WEIGHTS.notSporty.other;
    if (piece.category === "bottom" && piece.short) score += warmthTarget >= 2 ? WEIGHTS.shorts.cool : warmthTarget <= 1 && target <= 2 ? WEIGHTS.shorts.hotCasual : WEIGHTS.shorts.other;
  }
  return score;
}

/** Extra points off for `[layer, over]` on top of `base`. Subtract it from the score. */
export function layerPenalty(base: Piece, layer: Piece | undefined, over: Piece | undefined, context: ScoreContext): number[] {
  if (!layer) return [];
  const { weather, tone } = context;
  const tooThin = weather === "cold" ? base.warmth - layer.warmth > 1 : base.warmth > layer.warmth;
  const parts = [
    weather === "hot" ? WEIGHTS.layer.hot : weather === "mild" ? WEIGHTS.layer.mild : WEIGHTS.layer.other,
    layer.category === "top" && layer.open && layer.formality > 2 && base.open ? WEIGHTS.twoOpenShirts : 0,
    tooThin ? WEIGHTS.thinLayerOverWarmTop : 0,
  ];
  if (over) {
    const second = WEIGHTS.secondLayer;
    const alike = Math.abs(tone(layer).lightness - tone(over).lightness) < second.sameLightnessBelow;
    parts.push(-(second.base + (alike ? second.sameLightness : second.otherLightness) - (layer.warmth - over.warmth > 1 ? WEIGHTS.thinLayerOverWarmTop : 0)));
  }
  return parts;
}

/** True when a layer fights with a piece under it: two loud colors, or a strong color against an unrelated one. */
export function layerClashes(layer: Piece, under: Piece, tone: ToneReader): boolean {
  const { loudAbove, vividAbove, tintedAbove } = LOCAL_WEIGHTS.layerColor;
  const a = tone(layer), b = tone(under);
  const weak = Math.min(strength(a), strength(b)), strong = Math.max(strength(a), strength(b));
  if (weak > loudAbove) return true;
  const distance = hueDistance(a, b);
  return weak > tintedAbove && strong > vividAbove && distance >= WEIGHTS.hue.nearBelow && distance <= WEIGHTS.hue.oppositeAbove;
}

/** Stylese rules for patterns, layer colors, heat and rain. Zero when the rule is off or does not apply. */
export function localPenalty(clothes: Piece[], shoes: Piece | null, context: ScoreContext): number {
  const { weather, rules, tone } = context;
  let penalty = 0;
  if (rules.patterns) penalty += Math.max(0, clothes.filter((piece) => piece.patterned).length - 1) * LOCAL_WEIGHTS.extraPattern;
  if (rules.layerColor) {
    // `clothes` runs from the body outwards: a dress, or a top and a bottom, then the layers.
    for (let index = clothes[0].category === "dress" ? 1 : 2; index < clothes.length; index++) {
      if (clothes.slice(0, index).some((under) => layerClashes(clothes[index], under, tone))) penalty += LOCAL_WEIGHTS.layerColor.penalty;
    }
  }
  if (weather === "hot" && rules.hot) {
    penalty += (clothes.length - (clothes[0].category === "dress" ? 1 : 2)) * LOCAL_WEIGHTS.hotLayer;
    for (const piece of clothes) penalty += (piece.warmth - 1) * LOCAL_WEIGHTS.hotWarmthStep;
  }
  if (weather === "rainy" && rules.rainy) {
    if (shoes?.rainShy) penalty += LOCAL_WEIGHTS.rainShyShoes;
    const light = LOCAL_WEIGHTS.lightLongBottom;
    if (clothes.some((piece) => piece.category === "bottom" && !piece.short && tone(piece).lightness > light.lightnessAbove)) penalty += light.penalty;
  }
  return penalty;
}

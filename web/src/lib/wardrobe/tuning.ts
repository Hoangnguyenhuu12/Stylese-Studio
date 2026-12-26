// Based on "Every outfit you own", Copyright (c) 2026 Javier Recio, MIT. See THIRD_PARTY_NOTICES.md.
/** Every number the matcher uses. Change these against the group's rated outfits, not by feel. */
import type { WardrobeContext, Weather } from "./types";

export type ContextTarget = {
  /** Ideal average formality: 1 athletic, 2 casual, 3 smart casual, 4 formal. */
  formality: number;
  /** Sport: no layers, dresses or accessories unless kept. */
  workout?: boolean;
};

/** Targets sit inside the bands that FORMALITY_OCCASIONS in vocab.py allows for each occasion. */
export const CONTEXT_TARGETS: Record<WardrobeContext, ContextTarget> = {
  cafe_hangout: { formality: 2.2 },
  office: { formality: 3 },
  interview: { formality: 3.6 },
  school: { formality: 2.2 },
  date: { formality: 2.8 },
  party: { formality: 3.2 },
  wedding: { formality: 3.8 },
  home_casual: { formality: 1.7 },
  travel: { formality: 1.8 },
  workout: { formality: 1, workout: true },
};

/** How warm an outfit should be, on the scale of the summed warmth of its pieces. */
export const WARMTH_TARGETS: Record<Weather, number> = { hot: 1, mild: 1.5, cool: 2.5, cold: 4, rainy: 2 };

/** Weights of the original matcher. The golden tests depend on them. */
export const WEIGHTS = {
  tooDressy: 0.6,
  tooPlain: 1.6,
  formalitySpread: 0.9,
  sportTopWithoutSportBottom: 0.7,
  warmthMiss: 1.1,
  warmthSlack: { cool: 0.15, other: 0.5 },
  worn: 0.6,
  dress: 0.4,
  lightness: { closeBelow: 0.07, close: -0.5, apartAbove: 0.18, apart: 0.5, between: 0.1 },
  hue: { colourfulAbove: 0.16, nearBelow: 40, near: 0.3, oppositeAbove: 150, opposite: 0, clash: -0.5 },
  hotWarmPiece: { medium: 0.35, warm: 1.6 },
  hoodWhenDressy: 1,
  notSporty: { bottom: 2.5, other: 0.6 },
  shorts: { cool: -2, hotCasual: 0.3, other: -0.3 },
  layer: { hot: 0.9, mild: -0.1, other: -0.2 },
  twoOpenShirts: 0.8,
  thinLayerOverWarmTop: 1.4,
  secondLayer: { base: 0.25, sameLightnessBelow: 0.06, sameLightness: -0.2, otherLightness: 0.1 },
  shoes: { context: 0.7, outfit: 0.6, undertone: 0.25, variety: 160, worn: 0.1 },
} as const;

/** Outfits kept per request, and outfits considered for two layers. */
export const LIMITS = { outfits: 1500, twoLayerOutfits: 12000, minStacks: 4, maxStacks: 40, coldMinWarmth: 2.5 } as const;

/** How far below the best score each tier reaches. */
export const TIER_GAPS = [0.75, 1.7] as const;

/** Penalties for repeating a piece from the outfit just before, or the one before that. */
export const REPEATS = { previous: { top: 1.2, dress: 1.2, bottom: 0.7, layer: 0.3 }, earlier: { top: 0.6, bottom: 0.35 }, window: 90 } as const;

// ---------- Stylese rules, not part of the original ----------

/** Each rule can be switched off on its own, to measure what it adds. */
export type LocalRules = { formalityGap: boolean; hot: boolean; rainy: boolean; patterns: boolean; layerColor: boolean };
export const VIETNAM_RULES: LocalRules = { formalityGap: true, hot: true, rainy: true, patterns: true, layerColor: true };
export const NO_LOCAL_RULES: LocalRules = { formalityGap: false, hot: false, rainy: false, patterns: false, layerColor: false };

/**
 * Same meaning as FORMALITY_TOLERANCE in vocab.py: clothes and shoes in one outfit sit at most
 * this many steps apart. Piece.formality is FORMALITY_RANK + 1, so the steps are the same.
 * Accessories do not count, as in FORMALITY_RELEVANT_CATEGORIES.
 */
export const FORMALITY_TOLERANCE = 1;

export const LOCAL_WEIGHTS = {
  /** On top of WEIGHTS.layer.hot and WEIGHTS.hotWarmPiece. */
  hotLayer: 0.6,
  hotWarmthStep: 0.4,
  /** In choosing shoes: enough to prefer any sound pair of similar formality. */
  rainShyShoeChoice: 2,
  rainShyShoes: 0.5,
  /** For each patterned piece after the first. More than the first of TIER_GAPS, so two never rank with the best plain outfits. */
  extraPattern: 0.9,
  /** One color stands for a whole pattern, so matching by it counts for less. */
  patternColorShare: 0.5,
  /**
   * A layer against the clothes under it; the original only compares top and bottom. `strength` runs
   * from 0 for gray to 1 for pure color: denim and beige are under 0.3, orange and red over 0.6.
   */
  layerColor: { loudAbove: 0.45, vividAbove: 0.3, tintedAbove: 0.2, penalty: 0.5 },
  lightLongBottom: { lightnessAbove: 0.7, penalty: 0.5 },
} as const;

/** Together less than the first of TIER_GAPS, so taste alone never moves an outfit up a whole tier. */
export const TASTE_WEIGHTS = { color: 0.3, style: 0.2 } as const;

/**
 * Lowest and highest formality that suit an occasion, from FORMALITY_OCCASIONS in vocab.py.
 * Workout is not in vocab.py.
 */
export const OCCASION_FORMALITY: Record<WardrobeContext, readonly [low: number, high: number]> = {
  cafe_hangout: [2, 3], office: [3, 4], interview: [3, 4], school: [1, 3], date: [2, 4],
  party: [3, 4], wedding: [4, 4], home_casual: [1, 2], travel: [1, 2], workout: [1, 1],
};

/** Below this an outfit is too thin for the weather: a T-shirt with light trousers is 1, with a jacket and jeans 2.5. */
export const MIN_WARMTH: Partial<Record<Weather, number>> = { cool: 1.5, cold: 2.5 };

/** Two pieces of the same kind this close in red, green and blue look alike. Black to charcoal or navy is over 40. */
export const SAME_COLOR = 28;

/** Pairs of shoes this close in value take turns. One step of formality is 1.3, so an unfit pair never gets one. */
export const SHOE_TURNS = 0.4;

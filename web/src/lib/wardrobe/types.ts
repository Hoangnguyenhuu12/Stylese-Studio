/** Shared types of the outfit matcher. Enum values follow `src/outfitmatch/vocab.py`. */
import type { ClosetCategory } from "../closet-db";
import type { Taste } from "./taste";
import { CUT, FORMALITY, WARMTH, WEATHER, type WARDROBE_CONTEXT } from "../vocab.generated";

export const FORMALITIES = FORMALITY;
export type Formality = (typeof FORMALITIES)[number];
export const WARMTHS = WARMTH;
export type Warmth = (typeof WARMTHS)[number];
export const CUTS = CUT;
export type Cut = (typeof CUTS)[number];
export const WEATHERS = WEATHER;
export type Weather = (typeof WEATHERS)[number];
export type WardrobeContext = (typeof WARDROBE_CONTEXT)[number];
/** Every occasion, in the order the menus show them. */
export const CONTEXTS = ["cafe_hangout", "office", "interview", "school", "date", "party", "wedding", "home_casual", "travel", "workout"] as const satisfies readonly WardrobeContext[];

export type AccessoryKind = "bracelet" | "necklace" | "watch" | "glasses" | "ring" | "belt" | "hat" | "bag" | "other";

/** What the matcher knows about one closet item. Built by `toPiece`; no photo, no folder. */
export type Piece = {
  id: string;
  name: string;
  category: ClosetCategory;
  /** "#rrggbb", lower case. */
  hex: string;
  /** 1 light, 2 medium, 3 warm. */
  warmth: number;
  /** 1 athletic, 2 casual, 3 smart casual, 4 formal. */
  formality: number;
  /** A shirt that can be worn unbuttoned over another top. */
  open: boolean;
  /** Shorts and other bottoms that end above the knee. */
  short: boolean;
  hooded: boolean;
  /** Stripes, checks, flowers and the like. Clothes only. */
  patterned: boolean;
  /** Jeans or chinos, which may get a belt. */
  takesBelt: boolean;
  /** Suffers in the rain: canvas or suede shoes, sandals. */
  rainShy: boolean;
  kind: AccessoryKind;
  gold: boolean;
  inWash: boolean;
};

export type Slots = {
  top: Piece | null;
  /** Worn over the top. */
  layer: Piece | null;
  /** Worn over the layer. */
  over: Piece | null;
  bottom: Piece | null;
  dress: Piece | null;
  shoes: Piece | null;
  extras: Piece[];
};

/** 0 strongest, 1 worth a try, 2 long shot. Relative to the best outfit of the same request. */
export type Tier = 0 | 1 | 2;
export type Look = { key: string; slots: Slots; score: number; tier: Tier };
export type LayerChoice = "any" | "none" | "one" | "two";
export type MatchRequest = {
  context: WardrobeContext;
  weather: Weather;
  /** Every outfit must contain these items. */
  keep?: string[];
  layers?: LayerChoice;
  /** How recently or often each item was worn; higher makes it less likely. */
  worn?: Record<string, number>;
  /** From the quiz. Breaks near ties; the occasion and the weather still decide. */
  taste?: Taste | null;
};

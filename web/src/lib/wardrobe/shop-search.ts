/** Asks the server for real items like a piece the closet is missing (`POST /api/catalog/match`). */
import { API_URL } from "../api";
import { isClothing, isSandal, isSkirt, namesCut, searchKind, UNKNOWN_COLOR } from "./attributes";
import { FORMALITIES, WARMTHS, type Cut, type Formality, type Piece, type Warmth } from "./types";

export const SHOP_GENDERS = ["women", "men", "unisex", "kid"] as const;
export type ShopGender = (typeof SHOP_GENDERS)[number];
/** Price limits on offer, in dong. The first two are the tops of the quiz's price ranges. */
export const PRICE_LIMITS = [300_000, 800_000, 1_500_000] as const;
/** Who the clothes are for and how they should sit. A missing value means no limit. */
export type Shopper = { gender?: ShopGender; cut?: Cut; priceMax?: number; heightCm?: number; weightKg?: number };

const TIER_LIMITS: Record<string, number> = { budget: PRICE_LIMITS[0], mid: PRICE_LIMITS[1] };
export const FINDS_SHOWN = 6;
/** More than shown, so there is something to choose from when they are tried against the closet. The server allows 24. */
const FINDS_ASKED = 24;

/** Search settings from the saved quiz answers. Values the server would refuse are left out. */
export function readShopper(saved: string | null): Shopper {
  let answers: Record<string, unknown> = {};
  try { answers = Object(JSON.parse(saved ?? "null")); } catch { /* Unreadable answers count as none. */ }
  const whole = (value: unknown, low: number, high: number) => { const number = Math.round(Number(value)); return value && number >= low && number <= high ? number : undefined; };
  return {
    gender: SHOP_GENDERS.find((gender) => gender === answers.gender),
    priceMax: Object.hasOwn(TIER_LIMITS, String(answers.price_tier)) ? TIER_LIMITS[String(answers.price_tier)] : undefined,
    heightCm: whole(answers.height_cm, 80, 250),
    weightKg: whole(answers.weight_kg, 20, 300),
  };
}

/** The server cannot tell a belt from a scarf yet, so only bags can be searched among accessories. */
export const canSearch = (piece: Piece) => piece.category !== "accessory" || piece.kind === "bag";

export type ShopQuery = {
  category: string; color_hex?: string; formality: Formality; warmth?: Warmth; wearable_open?: boolean; short?: boolean; skirt?: boolean; sandal?: boolean; kind?: string; cut?: Cut;
  gender?: ShopGender; price_max?: number; height_cm?: number; weight_kg?: number; limit: number;
};

/** The cut to look for: the one chosen, else the one in the name of the piece. Shoes and bags have none. */
export const wantedCut = (piece: Piece, { cut }: Shopper): Cut | undefined => (isClothing(piece.category) ? cut ?? namesCut(piece.name) : undefined);

/** What is sent: how the piece looks and whom it is for. Never its name, a photo or the closet. */
export function shopQuery(piece: Piece, shopper: Shopper): ShopQuery {
  const { category } = piece;
  return {
    category: category === "accessory" ? "bag" : category,
    color_hex: piece.hex === UNKNOWN_COLOR ? undefined : piece.hex,
    formality: FORMALITIES[piece.formality - 1],
    warmth: category === "shoes" || category === "accessory" ? undefined : WARMTHS[piece.warmth - 1],
    wearable_open: category === "top" ? piece.open : undefined,
    short: category === "bottom" ? piece.short : undefined,
    skirt: category === "bottom" ? isSkirt(piece.name) : undefined,
    sandal: category === "shoes" ? isSandal(piece.name) : undefined,
    kind: searchKind(piece.name, category),
    cut: wantedCut(piece, shopper),
    gender: shopper.gender, price_max: shopper.priceMax, height_cm: shopper.heightCm, weight_kg: shopper.weightKg, limit: FINDS_ASKED,
  };
}

export type ShopFind = {
  item_id: string; catalog_category: string; title_vi: string; price_vnd: number | null; store_name: string; product_url: string; has_image: boolean;
  sizes_in_stock: string[]; suggested_size: string | null; several_colors?: boolean; /** Null when the shop does not say. */ cut?: Cut | null; wardrobe: { color_hex: string | null; formality: string; warmth: string; wearable_open: boolean };
};
export type ShopResult = { items: ShopFind[]; total: number; color_matched: boolean; emptied_by: "category" | "gender" | "kind" | "formality" | "budget" | null };
/** "no-data": the server runs without a product catalog. */
export type ShopError = "no-data" | "failed";

/** Rejects with a `ShopError` as the message. */
export async function searchShops(query: ShopQuery, signal?: AbortSignal): Promise<ShopResult> {
  const response = await fetch(`${API_URL}/api/catalog/match`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(query), signal });
  if (!response.ok) throw new Error((response.status === 503 ? "no-data" : "failed") satisfies ShopError);
  return response.json();
}

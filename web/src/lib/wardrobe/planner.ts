// Based on "Every outfit you own", Copyright (c) 2026 Javier Recio, MIT. See THIRD_PARTY_NOTICES.md.
/** Picks an outfit for each day of a trip or a week at home. Rule-based, no AI. */
import type { Plan, PlanDay } from "../closet-db";
import { combine, type Combination } from "./combine";
import { restoreLook } from "./edit";
import { findGap, type Need } from "./fit";
import { coreKey, isWhole, slotPieces } from "./slots";
import type { Piece, Slots, WardrobeContext } from "./types";

export const MAX_DAYS = 14;

/** Points per use of a piece on other days. A trip packs light, a week at home varies. */
const REUSE = {
  trip: { any: 0.35, base: 1.3, baseWithLaundry: 0.5, bottom: 0.35, layer: 0 },
  week: { any: -0.35, base: 1.3, baseWithLaundry: 0.5, bottom: 0.35, layer: 0.2 },
} as const;
const SAME_OUTFIT = 3;
const SWAP_REUSE = 0.4;

export type PlanSetup = Pick<Plan, "kind" | "weather" | "laundry"> & { worn?: Record<string, number>; hidden?: ReadonlySet<string> };

const baseOf = ({ dress, top }: Slots) => dress ?? top;
const idsOf = (slots: Slots) => slotPieces(slots).map((piece) => piece.id);

/** Every outfit for one kind of day, best first. */
function options(pieces: Piece[], context: WardrobeContext, { weather, worn, hidden }: PlanSetup): Combination[] {
  return combine(pieces, { context, weather, worn }).filter(({ slots }) => !hidden?.has(coreKey(slots)));
}

/** How often each piece is worn over the given days. */
function countUses(days: PlanDay[]): Map<string, number> {
  const uses = new Map<string, number>();
  for (const id of days.flatMap((day) => day.itemIds)) uses.set(id, (uses.get(id) ?? 0) + 1);
  return uses;
}

/** Leaves out outfits with a top or dress in `tops`, unless nothing else is left. */
function avoidTops(found: Combination[], tops: ReadonlySet<string | undefined>): Combination[] {
  const other = found.filter(({ slots }) => !tops.has(baseOf(slots)?.id));
  return other.length ? other : found;
}

/** One outfit per entry of `contexts`. A day the closet cannot dress gets no items. */
export function planDays(pieces: Piece[], contexts: WardrobeContext[], setup: PlanSetup): PlanDay[] {
  const cache = new Map<WardrobeContext, Combination[]>();
  const weights = REUSE[setup.kind];
  const days: PlanDay[] = [];
  const shown = new Set<string>();
  let yesterday: string | undefined;
  for (const context of contexts.slice(0, MAX_DAYS)) {
    if (!cache.has(context)) cache.set(context, options(pieces, context, setup));
    const uses = countUses(days);
    const count = (piece: Piece | null) => (piece && uses.get(piece.id)) || 0;
    let best: Slots | null = null, bestValue = -Infinity;
    for (const { slots, score } of avoidTops(cache.get(context)!, new Set([yesterday]))) {
      let value = score;
      // On a trip a new piece costs as much as a packed one gains; at home every repeat costs.
      for (const id of idsOf(slots)) value += uses.has(id) ? weights.any : setup.kind === "trip" ? -weights.any : 0;
      value -= count(baseOf(slots)) * (setup.laundry ? weights.baseWithLaundry : weights.base) + count(slots.bottom) * weights.bottom + count(slots.layer) * weights.layer;
      if (shown.has(coreKey(slots))) value -= SAME_OUTFIT;
      if (value > bestValue) { bestValue = value; best = slots; }
    }
    days.push({ context, itemIds: best ? idsOf(best) : [] });
    if (best) shown.add(coreKey(best));
    yesterday = best ? baseOf(best)?.id : undefined;
  }
  return days;
}

const keyOf = (day: PlanDay | undefined, pieces: Piece[]) => day && coreKey(restoreLook(day.itemIds, pieces).slots);
const topOf = (day: PlanDay | undefined, pieces: Piece[]) => day && baseOf(restoreLook(day.itemIds, pieces).slots)?.id;

/**
 * Another outfit for one day, not used elsewhere in the plan. `tried` holds the `coreKey`s this day
 * has already shown; once all have been, it starts over. Null when nothing else fits.
 */
export function swapDay(days: PlanDay[], index: number, tried: string[], pieces: Piece[], setup: PlanSetup): Slots | null {
  const taken = new Set(days.map((day) => keyOf(day, pieces)));
  const all = options(pieces, days[index].context, setup).filter(({ slots }) => !taken.has(coreKey(slots)));
  const fresh = all.filter(({ slots }) => !tried.includes(coreKey(slots)));
  const uses = countUses(days.filter((_, other) => other !== index));
  const sign = setup.kind === "trip" ? SWAP_REUSE : -SWAP_REUSE;
  const value = ({ slots, score }: Combination) => score + sign * idsOf(slots).filter((id) => uses.has(id)).length;
  const neighbours = new Set([topOf(days[index - 1], pieces), topOf(days[index + 1], pieces)].filter(Boolean));
  const choices = avoidTops(fresh.length ? fresh : all, neighbours);
  return choices.reduce<Combination | null>((best, next) => (!best || value(next) > value(best) ? next : best), null)?.slots ?? null;
}

/** "shoes" when the closet has no shoes at all. */
export type PlanNeed = Need | "shoes";
/** What the closet lacks for a plan. */
export function planNeeds(plan: Pick<Plan, "days" | "weather">, pieces: Piece[]): PlanNeed[] {
  const needs = new Set<PlanNeed>();
  for (const context of new Set(plan.days.map((day) => day.context))) {
    const request = { context, weather: plan.weather };
    for (const need of findGap(combine(pieces, request), pieces, request)?.needs ?? []) needs.add(need);
  }
  if (!pieces.some((piece) => piece.category === "shoes")) { needs.delete("smartShoes"); needs.add("shoes"); }
  return [...needs];
}

export type PlanIssue = { undressed: number; repeats: number };
/** Days without an outfit, and days that wear an outfit from an earlier day again. */
export function planIssues(days: PlanDay[], pieces: Piece[]): PlanIssue {
  const seen = new Set<string>();
  let undressed = 0, repeats = 0;
  for (const day of days) {
    const { slots } = restoreLook(day.itemIds, pieces);
    if (!isWhole(slots)) { undressed++; continue; }
    const key = coreKey(slots);
    if (seen.has(key)) repeats++;
    seen.add(key);
  }
  return { undressed, repeats };
}

/** Small things for the bag, with how many to take where that matters. */
export function essentials(days: number): { id: "underwear" | "socks" | "sleepwear" | "toiletries" | "charger"; count?: number }[] {
  return [{ id: "underwear", count: Math.min(days + 1, 8) }, { id: "socks", count: Math.min(days, 7) }, { id: "sleepwear" }, { id: "toiletries" }, { id: "charger" }];
}

/** The local date `offset` days after a "YYYY-MM-DD" date. */
export function addDays(date: string, offset: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10);
}
export const lastDay = (plan: Pick<Plan, "startDate" | "days">) => addDays(plan.startDate, plan.days.length - 1);

/** A first guess for each day: travel on a trip; at home, work on weekdays and going out at the weekend. */
export function guessContexts(kind: Plan["kind"], startDate: string, count: number): WardrobeContext[] {
  return Array.from({ length: count }, (_, index) => {
    if (kind === "trip") return "travel";
    const weekday = new Date(`${addDays(startDate, index)}T00:00:00Z`).getUTCDay();
    return weekday === 0 || weekday === 6 ? "cafe_hangout" : "office";
  });
}

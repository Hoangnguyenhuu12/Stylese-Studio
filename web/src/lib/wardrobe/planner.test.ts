import { describe, expect, it } from "vitest";
import type { ClosetCategory, Plan } from "../closet-db";
import { sampleDrafts } from "../sample-closet";
import { toPiece } from "./attributes";
import { restackExtras, restoreLook } from "./edit";
import { addDays, essentials, guessContexts, lastDay, planDays, planIssues, planNeeds, swapDay, type PlanSetup } from "./planner";
import { coreKey, isWhole } from "./slots";
import { CONTEXTS, WEATHERS, type WardrobeContext } from "./types";

const make = (rows: [string, ClosetCategory][]) => rows.map(([name, category], index) => toPiece({ id: `i${index}`, name, category, color: "", createdAt: "", order: index }));
const pieces = sampleDrafts("vi").map((draft, index) => toPiece({ ...draft, id: `i${index}`, createdAt: "", order: index }));
const trip: PlanSetup = { kind: "trip", weather: "hot", laundry: false };
const week: PlanSetup = { ...trip, kind: "week" };
const slotsOf = (ids: string[], from = pieces) => restoreLook(ids, from).slots;
const baseId = (ids: string[], from = pieces) => { const { top, dress } = slotsOf(ids, from); return (dress ?? top)?.id; };
const fill = (context: WardrobeContext, count: number) => Array.from({ length: count }, () => context);

describe("planning days", () => {
  it("dresses every day and never repeats a top two days running when there is another", () => {
    for (const kind of ["trip", "week"] as const) for (const weather of WEATHERS) for (const context of CONTEXTS) {
      const days = planDays(pieces, fill(context, 14), { kind, weather, laundry: true });
      expect(days).toHaveLength(14);
      const tops = days.map((day) => baseId(day.itemIds));
      const choice = new Set(tops).size > 1;
      days.forEach((day, index) => {
        expect(isWhole(slotsOf(day.itemIds))).toBe(true);
        if (index && choice) expect(tops[index]).not.toBe(tops[index - 1]);
      });
    }
  });

  it("packs fewer pieces for a trip than it uses in a week at home", () => {
    const count = (setup: PlanSetup) => new Set(planDays(pieces, fill("travel", 5), setup).flatMap((day) => day.itemIds)).size;
    expect(count(trip)).toBeLessThan(count(week));
  });

  it("stays within 14 days and copes with a closet that is too small", () => {
    expect(planDays(pieces, fill("travel", 30), trip)).toHaveLength(14);
    const small = make([["Áo thun trắng", "top"], ["Quần jean xanh", "bottom"]]);
    const days = planDays(small, fill("cafe_hangout", 3), week);
    expect(planIssues(days, small)).toEqual({ undressed: 0, repeats: 2 });
    expect(swapDay(days, 0, [], small, week)).toBeNull();
    const none = planDays(make([["Áo thun trắng", "top"]]), fill("office", 2), week);
    expect(planIssues(none, [])).toEqual({ undressed: 2, repeats: 0 });
  });

  it("leaves out hidden outfits and items in the wash", () => {
    const [first] = planDays(pieces, ["office"], week);
    const key = coreKey(slotsOf(first.itemIds));
    const [next] = planDays(pieces, ["office"], { ...week, hidden: new Set([key]) });
    expect(coreKey(slotsOf(next.itemIds))).not.toBe(key);
    const top = baseId(first.itemIds);
    const washed = pieces.map((piece) => piece.id === top ? { ...piece, inWash: true } : piece);
    expect(planDays(washed, fill("office", 5), week).flatMap((day) => day.itemIds)).not.toContain(top);
  });
});

describe("swapping a day", () => {
  it("gives a new outfit each time, then starts over", () => {
    const days = planDays(pieces, fill("cafe_hangout", 3), trip);
    const used = days.map((day) => coreKey(slotsOf(day.itemIds)));
    const tried: string[] = [];
    for (let turn = 0; turn < 5; turn++) {
      const key = coreKey(swapDay(days, 1, tried, pieces, trip)!);
      expect(used).not.toContain(key);
      expect(tried).not.toContain(key);
      tried.push(key);
    }
    const few = make([["Áo thun trắng", "top"], ["Áo thun đen", "top"], ["Quần jean xanh", "bottom"]]);
    const one = planDays(few, ["cafe_hangout"], week);
    const other = coreKey(swapDay(one, 0, [], few, week)!);
    expect(coreKey(swapDay(one, 0, [other], few, week)!)).toBe(other);
  });
});

describe("plan details", () => {
  const plan = (days: Plan["days"]) => ({ days, weather: "mild" as const });
  it("lists what the closet lacks", () => {
    const casual = make([["Áo thun trắng", "top"], ["Quần short đen", "bottom"]]);
    expect(planNeeds(plan([{ context: "office", itemIds: [] }]), casual)).toEqual(expect.arrayContaining(["smartTop", "smartBottom", "shoes"]));
    expect(planNeeds(plan([{ context: "office", itemIds: [] }]), pieces)).toEqual([]);
  });

  it("counts days across months and guesses occasions", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(lastDay({ startDate: "2026-02-27", days: [{ context: "travel", itemIds: [] }, { context: "travel", itemIds: [] }] })).toBe("2026-02-28");
    expect(guessContexts("trip", "2026-12-25", 2)).toEqual(["travel", "travel"]);
    // 2026-12-25 is a Friday.
    expect(guessContexts("week", "2026-12-25", 4)).toEqual(["office", "cafe_hangout", "cafe_hangout", "office"]);
    expect(essentials(3)[0]).toEqual({ id: "underwear", count: 4 });
    expect(essentials(14).map((entry) => entry.count)).toEqual([8, 7, undefined, undefined, undefined]);
  });
});

describe("changing accessories", () => {
  it("goes through other sets and leaves the clothes alone", () => {
    const start = slotsOf(planDays(pieces, ["office"], week)[0].itemIds);
    const next = restackExtras(start, pieces, { context: "office", weather: "mild" })!;
    expect(coreKey(next)).toBe(coreKey(start));
    expect(next.extras.length).toBeGreaterThan(0);
    expect(next.extras).not.toEqual(start.extras);
    expect(restackExtras(start, pieces.filter((piece) => piece.category !== "accessory"), { context: "office", weather: "mild" })).toBeNull();
  });
});

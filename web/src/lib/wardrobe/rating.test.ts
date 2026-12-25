import { describe, expect, it } from "vitest";
import { toPiece } from "./attributes";
import { buildRatingSet, cleanRater, ratingId, ratingsToCsv, ratingsToJson, readRating, SET_SIZE, situations, type Rating, type Sample } from "./rating";
import { slotPieces } from "./slots";
import { CONTEXTS, WEATHERS } from "./types";

const NAMES = ["Áo thun trắng|top", "Quần jean xanh|bottom", "Áo sơ mi xanh nhạt|top", "Quần tây đen|bottom", "Blazer xám|outerwear", "Giày da nâu|shoes", "Áo khoác gió đen|outerwear", "Túi be|accessory", "Đầm đỏ|dress", "Áo len kem|top"];
const closet = (size: number) => Array.from({ length: size }, (_, index) => {
  const [name, category] = NAMES[index % NAMES.length].split("|");
  return toPiece({ id: `i${index}`, name, category: category as "top", color: ["", "đen", "xanh rêu", "đỏ"][index % 4], createdAt: "", order: index });
});
const key = (sample: Sample) => ratingId("", sample);
const rate = (sample: Sample, rater = "Lan", wear = true): Rating => ({ ...sample, id: ratingId(rater, sample), rater, wear, createdAt: "2026-12-25T00:00:00.000Z" });

describe("buildRatingSet", () => {
  it("covers every situation and tier without repeating a question", async () => {
    const set = await buildRatingSet(closet(30), situations("all", "all"));
    expect(set).toHaveLength(SET_SIZE);
    expect(new Set(set.map(key)).size).toBe(SET_SIZE);
    expect(new Set(set.map(({ context, weather }) => `${context} ${weather}`)).size).toBe(CONTEXTS.length * WEATHERS.length);
    for (const tier of [0, 1, 2]) expect(set.filter((sample) => sample.tier === tier).length).toBeGreaterThan(20);
  });

  it("gives everyone the same list, whatever is in the wash", async () => {
    const pieces = closet(30), list = situations("all", "hot");
    const first = (await buildRatingSet(pieces, list)).map(key);
    expect((await buildRatingSet(pieces, list)).map(key)).toEqual(first);
    expect((await buildRatingSet(pieces.map((piece, index) => ({ ...piece, inWash: index % 2 === 0 })), list)).map(key)).toEqual(first);
  });

  it("stops when the closet has no more outfits", async () => {
    expect((await buildRatingSet(closet(2), situations("office", "mild"))).length).toBe(1);
    expect(await buildRatingSet([], situations("all", "all"))).toEqual([]);
  });
});

describe("files", () => {
  it("survives a round trip through JSON", async () => {
    const [sample] = await buildRatingSet(closet(30), situations("office", "cool"), 1);
    const rating = rate(sample, "Lan", false);
    const data = JSON.parse(ratingsToJson([rating]));
    expect(data).toMatchObject({ format: "stylese-ratings", version: 1 });
    expect(readRating(data.ratings[0])).toEqual(rating);
  });

  it("refuses damaged answers", async () => {
    const [sample] = await buildRatingSet(closet(30), situations("office", "cool"), 1);
    const good = rate(sample);
    const bad = [null, {}, { ...good, rater: " " }, { ...good, wear: "yes" }, { ...good, context: "moon" }, { ...good, score: null }, { ...good, slots: { ...good.slots, bottom: { id: 1 } } }, { ...good, slots: { extras: [] } }];
    expect(bad.map(readRating)).toEqual(bad.map(() => null));
  });

  it("writes a spreadsheet that Excel reads safely", async () => {
    const [sample] = await buildRatingSet(closet(30), situations("office", "cool"), 1);
    const first = slotPieces(sample.slots)[0];
    const renamed = { ...sample, slots: { ...sample.slots, top: { ...first, name: 'Áo "đẹp", mới' } } };
    const lines = ratingsToCsv([rate(renamed, "=1+1", false)]).split("\r\n");
    expect(lines[0].startsWith("\ufeffrated_at,rater,")).toBe(true);
    expect(lines[1]).toContain(",'=1+1,office,cool,not_wear,");
    expect(lines[1]).toContain('"Áo ""đẹp"", mới"');
  });

  it("tidies names", () => expect(cleanRater("  Minh   Anh ")).toBe("Minh Anh"));
});

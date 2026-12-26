import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import golden from "./__fixtures__/golden.json";
import { combine } from "./combine";
import { buildLooks } from "./diversify";
import { assignSlots, coreKey, isWhole, slotPieces } from "./slots";
import { CONTEXT_TARGETS, FORMALITY_TOLERANCE, LIMITS, NO_LOCAL_RULES } from "./tuning";
import { CONTEXTS, FORMALITIES, WEATHERS, type LayerChoice, type MatchRequest, type Piece, type Slots, type Weather } from "./types";

type GoldenCase = { closet: number; occ: string; wx: string; keep?: string[]; worn?: Record<string, number>; layers?: string; count: number; first: string | null; raw: string; wall?: string };
const closets = golden.closets as Piece[][];
const cases = golden.cases as unknown as GoldenCase[];
const occasions: Record<string, number> = golden.occasions;
const digest = (rows: string[]) => createHash("sha256").update(rows.join("\n")).digest("hex").slice(0, 16);
const row = ({ slots, score, tier }: { slots: Slots; score: number; tier?: number }) => `${slotPieces(slots).map((piece) => piece.id).join()} ${score.toFixed(6)} ${tier ?? ""}`;

let serial = 0;
function piece(patch: Partial<Piece> & Pick<Piece, "category">): Piece {
  return { id: `p${serial++}`, name: "", hex: "#808080", warmth: 1, formality: 2, open: false, short: false, hooded: false, patterned: false, takesBelt: false, rainShy: false, kind: "other", gold: false, inWash: false, ...patch };
}
function randomizer(seed: number) {
  return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
}
function randomCloset(seed: number, sizes: Partial<Record<Piece["category"], number>>, wash = 0.15): Piece[] {
  const random = randomizer(seed);
  const whole = (low: number, high: number) => low + Math.floor(random() * (high - low + 1));
  const kinds = ["watch", "ring", "bracelet", "necklace", "belt", "glasses", "bag"] as const;
  return (Object.keys(sizes) as Piece["category"][]).flatMap((category) => Array.from({ length: sizes[category] ?? 0 }, (_, index) => piece({
    id: `${seed}-${category}-${index}`, category, hex: `#${whole(0, 0xffffff).toString(16).padStart(6, "0")}`,
    warmth: whole(1, 3), formality: whole(1, 4), open: category === "top" && random() < 0.3, short: category === "bottom" && random() < 0.2,
    rainShy: category === "shoes" && random() < 0.4, kind: category === "accessory" ? kinds[whole(0, 6)] : "other", gold: random() < 0.2, inWash: random() < wash,
  })));
}

describe("same answers as the original matcher", () => {
  it.each(closets.map((_, index) => index))("closet %i", (closet) => {
    const own = cases.filter((entry) => entry.closet === closet);
    expect(own.length).toBeGreaterThan(35);
    for (const entry of own) {
      const request: MatchRequest = { context: "office", weather: entry.wx as Weather, keep: entry.keep, worn: entry.worn };
      const options = { rules: NO_LOCAL_RULES, target: { formality: occasions[entry.occ], workout: entry.occ === "gym" } };
      const raw = combine(closets[closet], request, options).map(row);
      const label = JSON.stringify([entry.occ, entry.wx, entry.keep, entry.worn, entry.layers]);
      expect([label, raw.length, raw[0] ?? null, digest(raw)]).toEqual([label, entry.count, entry.first, entry.raw]);
      // The original cuts to 1500 before it filters by layers; ours filters first, so nothing goes missing.
      if (!entry.wall || (entry.layers && entry.count === LIMITS.outfits)) continue;
      const wall = buildLooks(closets[closet], { ...request, layers: entry.layers as LayerChoice | undefined }, options).map(row);
      expect([label, digest(wall)]).toEqual([label, entry.wall]);
    }
  });
});

describe("vocabulary", () => {
  it("matches vocab.py", () => {
    const vocab = readFileSync(new URL("../../../../src/outfitmatch/vocab.py", import.meta.url), "utf8");
    const values = (name: string) => [...new RegExp(`^${name}: tuple\\[str, \\.\\.\\.\\] = \\(([^)]*)\\)`, "m").exec(vocab)![1].matchAll(/"(\w+)"/g)].map((match) => match[1]);
    expect(FORMALITIES).toEqual(values("FORMALITY")); // the order is the scale
    expect(CONTEXTS.filter((context) => context !== "workout").sort()).toEqual(values("OCCASION").sort());
    expect(vocab).toContain(`FORMALITY_TOLERANCE: int = ${FORMALITY_TOLERANCE}`);
  });
});

describe("outfits", () => {
  it("are always complete, clean and without repeats", () => {
    let total = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const random = randomizer(seed);
      const pieces = randomCloset(seed, { top: 5, bottom: 3, dress: 2, outerwear: 3, shoes: 3, accessory: 6 });
      for (const context of CONTEXTS) for (const weather of WEATHERS) {
        const keep = random() < 0.5 ? [pieces[Math.floor(random() * pieces.length)].id] : [];
        const looks = buildLooks(pieces, { context, weather, keep });
        expect(new Set(looks.map((look) => look.key)).size).toBe(looks.length);
        for (const { key, slots } of looks) {
          const used = slotPieces(slots), ids = used.map((entry) => entry.id);
          const valid = isWhole(slots) && !(slots.dress && (slots.top || slots.bottom)) && !(slots.over && !slots.layer)
            && new Set(ids).size === ids.length
            && used.every((entry) => !entry.inWash || keep.includes(entry.id))
            && keep.every((id) => ids.includes(id));
          const worn = used.filter((entry) => entry.category !== "accessory" && !keep.includes(entry.id)).map((entry) => entry.formality);
          if (!valid || Math.max(...worn) - Math.min(...worn) > FORMALITY_TOLERANCE) throw new Error(`Bad outfit ${ids.join()} (${context}, ${weather}, keep ${keep.join()})`);
          // Loose pieces find their way back to the same places.
          expect(coreKey(assignSlots(used))).toBe(key);
          total++;
        }
      }
    }
    expect(total).toBeGreaterThan(10_000);
  });

  it("come out the same every time, and leave the input alone", () => {
    const pieces = randomCloset(7, { top: 8, bottom: 5, dress: 2, outerwear: 4, shoes: 4, accessory: 8 });
    const before = structuredClone(pieces);
    const request: MatchRequest = { context: "office", weather: "cold" };
    expect(buildLooks(pieces, request)).toEqual(buildLooks(structuredClone(pieces), request));
    expect(pieces).toEqual(before);
  });

  it("are none for a closet without enough clothes", () => {
    const request: MatchRequest = { context: "office", weather: "mild" };
    expect(buildLooks([], request)).toEqual([]);
    expect(buildLooks([piece({ category: "top" }), piece({ category: "shoes" })], request)).toEqual([]);
  });

  it("follow the number of layers", () => {
    const pieces = [piece({ category: "top" }), piece({ category: "top", open: true }), piece({ category: "bottom" }), piece({ category: "outerwear", warmth: 2 }), piece({ category: "outerwear", warmth: 3 })];
    const depth = (layers: LayerChoice) => new Set(buildLooks(pieces, { context: "travel", weather: "cold", layers }).map(({ slots }) => Number(Boolean(slots.layer)) + Number(Boolean(slots.over))));
    expect([...depth("one")]).toEqual([1]);
    expect([...depth("two")]).toEqual([2]);
    expect([...depth("none")]).toEqual([0]);
  });

  it("are none when two kept pieces cannot be worn together", () => {
    const top = piece({ category: "top" }), first = piece({ category: "bottom" }), second = piece({ category: "bottom" });
    expect(buildLooks([top, first, second], { context: "school", weather: "mild", keep: [first.id, second.id] })).toEqual([]);
  });

  it("stay fast in a large closet", () => {
    const pieces = randomCloset(11, { top: 40, bottom: 20, dress: 3, outerwear: 8, shoes: 8, accessory: 20 }, 0);
    // Nearly equal formality keeps almost every combination in play: the slowest case.
    const similar = pieces.map((entry) => ({ ...entry, formality: 2 + (entry.formality % 2) }));
    buildLooks(similar, { context: "office", weather: "cold" });
    const times = WEATHERS.map((weather) => {
      const start = performance.now();
      buildLooks(similar, { context: "office", weather });
      return [weather, Math.round(performance.now() - start)] as const;
    });
    console.info("buildLooks ms:", Object.fromEntries(times));
    expect(Math.max(...times.map(([, ms]) => ms))).toBeLessThan(2000);
  });
});

describe("rules for Vietnam", () => {
  const top = piece({ category: "top", hex: "#ffffff" });
  const bottom = piece({ category: "bottom", hex: "#222222" });

  it("rejects clothes too far apart in formality unless one is kept", () => {
    const gymShorts = piece({ category: "bottom", formality: 1, short: true });
    const shirt = piece({ category: "top", formality: 3 });
    const request: MatchRequest = { context: "date", weather: "mild" };
    expect(buildLooks([shirt, gymShorts], request)).toEqual([]);
    expect(buildLooks([shirt, gymShorts], { ...request, keep: [gymShorts.id] })).toHaveLength(1);
    expect(buildLooks([shirt, gymShorts], request, { rules: NO_LOCAL_RULES })).toHaveLength(1);
  });

  it("leaves shoes out rather than adding a pair that does not fit", () => {
    const formal = piece({ category: "shoes", formality: 4 });
    expect(buildLooks([top, bottom, formal], { context: "school", weather: "mild" })[0].slots.shoes).toBeNull();
    expect(buildLooks([top, bottom, formal], { context: "school", weather: "mild", keep: [formal.id] })[0].slots.shoes).toBe(formal);
  });

  it("picks shoes that survive the rain, only when it rains", () => {
    const canvas = piece({ category: "shoes", hex: "#222222", rainShy: true });
    const leather = piece({ category: "shoes", hex: "#cc7733" });
    const shoes = (weather: Weather, rainy: boolean) => buildLooks([top, bottom, canvas, leather], { context: "school", weather }, { rules: { ...NO_LOCAL_RULES, rainy } })[0].slots.shoes;
    expect(shoes("rainy", true)).toBe(leather);
    expect(shoes("rainy", false)).toBe(canvas);
    expect(shoes("mild", true)).toBe(canvas);
  });

  it("takes points off light trousers in the rain", () => {
    const cream = piece({ category: "bottom", hex: "#f0ead8" });
    const score = (weather: Weather, rainy: boolean, entry: Piece) => combine([piece({ ...top, category: "top", hex: "#333333" }), entry], { context: "school", weather }, { rules: { ...NO_LOCAL_RULES, rainy } })[0].score;
    expect(score("rainy", true, cream)).toBeLessThan(score("rainy", false, cream));
    expect(score("rainy", true, { ...cream, short: true })).toBe(score("rainy", false, { ...cream, short: true }));
    expect(score("mild", true, cream)).toBe(score("mild", false, cream));
  });

  it("takes points off layers and warm clothes in the heat", () => {
    const open = piece({ category: "top", open: true }), knit = piece({ category: "top", warmth: 3 });
    const gap = (hot: boolean) => {
      const found = combine([top, bottom, open, knit], { context: "school", weather: "hot" }, { rules: { ...NO_LOCAL_RULES, hot } });
      const score = (base: Piece, layer: Piece | null) => found.find(({ slots }) => slots.top === base && slots.layer === layer)!.score;
      return { layer: score(top, null) - score(top, open), warm: score(top, null) - score(knit, null) };
    };
    expect(gap(true).layer).toBeGreaterThan(gap(false).layer);
    expect(gap(true).warm).toBeGreaterThan(gap(false).warm);
  });

  it("keeps two patterns out of the strongest group, and allows one", () => {
    const striped = { ...top, id: "striped", patterned: true }, floral = { ...bottom, id: "floral", patterned: true };
    const looks = buildLooks([top, bottom, striped, floral], { context: "school", weather: "mild" });
    const tier = (upper: Piece, lower: Piece) => looks.find(({ slots }) => slots.top === upper && slots.bottom === lower)!.tier;
    expect(tier(striped, floral)).toBeGreaterThan(0);
    expect(tier(striped, bottom)).toBe(0);
    const plain = buildLooks([top, bottom, striped, floral], { context: "school", weather: "mild" }, { rules: { ...NO_LOCAL_RULES, layerColor: true } });
    expect(new Set(plain.map(({ score }) => score)).size).toBe(1);
  });

  it("compares a layer's color with the clothes under it", () => {
    const layer = (hex: string) => piece({ category: "outerwear", hex, warmth: 2 });
    const cost = (jacket: Piece, upper: string, lower: string) => {
      const pieces = [piece({ category: "top", hex: upper }), piece({ category: "bottom", hex: lower }), jacket];
      const score = (layerColor: boolean) => combine(pieces, { context: "school", weather: "cool", layers: "one" }, { rules: { ...NO_LOCAL_RULES, layerColor } })[0].score;
      return score(false) - score(true);
    };
    const [orange, green, black, navy, denim, white, yellow, burgundy] = ["#e6762b", "#3b7d4a", "#1c1c1e", "#1f2a48", "#4d6c92", "#f7f7f5", "#efc53a", "#6d1f2e"];
    expect(cost(layer(orange), white, yellow)).toBeCloseTo(0.5);
    expect(cost(layer(green), white, burgundy)).toBeCloseTo(0.5);
    for (const quiet of [black, navy, white, denim]) expect(cost(layer(quiet), white, yellow === quiet ? black : denim)).toBe(0);
    expect(cost(layer(orange), white, denim)).toBe(0);
    expect(cost(layer(black), burgundy, yellow)).toBe(0);
  });

  it("has a target for every context", () => {
    expect(Object.keys(CONTEXT_TARGETS).sort()).toEqual([...CONTEXTS].sort());
  });
});

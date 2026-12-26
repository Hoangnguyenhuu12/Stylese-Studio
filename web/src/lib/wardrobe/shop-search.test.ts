import { afterEach, describe, expect, it, vi } from "vitest";
import { CANDIDATES, candidatePiece, pieceFromName } from "./gaps";
import { canSearch, readShopper, searchShops, shopQuery } from "./shop-search";

const named = (name: string) => pieceFromName("x", name)!;

describe("what is sent", () => {
  it("describes the piece without its name", () => {
    const query = shopQuery(candidatePiece(CANDIDATES.find(({ id }) => id === "white-sneakers")!), { gender: "men", priceMax: 800_000 });
    expect(JSON.parse(JSON.stringify(query))).toEqual({ category: "shoes", color_hex: "#f7f7f5", formality: "casual", sandal: false, kind: "sneakers", gender: "men", price_max: 800_000, limit: 24 });
  });
  it("only holds fields the server accepts, for every suggestion", () => {
    const known = ["category", "color_hex", "formality", "warmth", "wearable_open", "short", "skirt", "sandal", "kind", "cut", "gender", "price_max", "height_cm", "weight_kg", "limit"];
    for (const candidate of CANDIDATES) {
      const text = JSON.stringify(shopQuery(candidatePiece(candidate), {}));
      expect(Object.keys(JSON.parse(text)).filter((key) => !known.includes(key))).toEqual([]);
      expect(text).not.toContain(candidate.vi);
    }
  });
  it("tells skirts, shorts and sandals apart", () => {
    expect(shopQuery(named("Chân váy be"), {})).toMatchObject({ category: "bottom", skirt: true, short: false });
    expect(shopQuery(named("Quần short đen"), {})).toMatchObject({ skirt: false, short: true });
    expect(shopQuery(named("Sandal nâu"), {})).toMatchObject({ category: "shoes", sandal: true });
  });
  it("tells blazers from sweaters and loafers from heels", () => {
    const kind = (name: string) => shopQuery(named(name), {}).kind;
    expect(["Blazer xanh navy", "Áo khoác cardigan", "Áo khoác đen"].map(kind)).toEqual(["blazer", "knitwear", "jacket"]);
    expect(["Giày lười nâu", "Giày cao gót đen", "Giày Moca"].map(kind)).toEqual(["loafers", "heels", "loafers"]);
    expect([kind("Áo len đen"), kind("Áo polo len")]).toEqual(["knitwear", "knitwear"]);
    expect([kind("Giày trắng"), kind("Áo thun trắng")]).toEqual([undefined, undefined]);
  });
  it("asks for the chosen cut, else the one in the name, and never for shoes", () => {
    expect(shopQuery(named("Quần jean ống rộng"), {}).cut).toBe("loose");
    expect(shopQuery(named("Quần jean ống rộng"), { cut: "slim" }).cut).toBe("slim");
    expect([shopQuery(named("Quần jean"), {}).cut, shopQuery(named("Giày lười nâu"), { cut: "slim" }).cut]).toEqual([undefined, undefined]);
  });
  it("leaves out a color the name does not give", () => {
    expect(shopQuery(named("Quần tây"), {}).color_hex).toBeUndefined();
    expect(shopQuery(named("Quần tây xám"), {}).color_hex).toBe("#8e9094");
  });
  it("searches bags but no other accessories", () => {
    expect(shopQuery(named("Túi tote đen"), {}).category).toBe("bag");
    expect(["Túi tote đen", "Đồng hồ", "Thắt lưng nâu", "Áo thun"].map((name) => canSearch(named(name)))).toEqual([true, false, false, true]);
  });
});

describe("settings from the profile", () => {
  it("reads gender, price range and measurements", () => {
    expect(readShopper(JSON.stringify({ gender: "women", price_tier: "mid", height_cm: 160.4, weight_kg: "50" }))).toEqual({ gender: "women", priceMax: 800_000, heightCm: 160, weightKg: 50 });
  });
  it.each([[null], ["{"], ["5"], [JSON.stringify({ gender: "x", price_tier: "premium", height_cm: 5, weight_kg: null })], [JSON.stringify({ price_tier: "toString" })]])("ignores %s", (saved) => {
    expect(readShopper(saved)).toEqual({});
  });
});

describe("answers", () => {
  afterEach(() => vi.unstubAllGlobals());
  const reply = (status: number) => vi.stubGlobal("fetch", vi.fn(async () => new Response('{"items":[]}', { status })));
  it.each([[503, "no-data"], [502, "failed"], [422, "failed"]])("status %i means %s", async (status, message) => {
    reply(status);
    await expect(searchShops(shopQuery(named("Áo thun"), {}))).rejects.toThrow(message);
  });
  it("returns the result", async () => { reply(200); await expect(searchShops(shopQuery(named("Áo thun"), {}))).resolves.toEqual({ items: [] }); });
});

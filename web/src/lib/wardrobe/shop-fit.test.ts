import { describe, expect, it } from "vitest";
import { sampleDrafts } from "../sample-closet";
import { toPiece } from "./attributes";
import { needPiece, PLAN_NEEDS } from "./gaps";
import { fitFinds } from "./shop-fit";
import { canSearch, type ShopFind } from "./shop-search";
import type { ClosetCategory } from "../closet-db";
import type { Piece } from "./types";

const own = (name: string, category: ClosetCategory): Piece => toPiece({ id: name, name, category, color: "", createdAt: "", order: 0 });
const find = (item_id: string, title_vi: string, color_hex: string, more: Partial<ShopFind> = {}): ShopFind => ({ item_id, title_vi, catalog_category: "bottom", price_vnd: 300_000, store_name: "", product_url: "", has_image: false, sizes_in_stock: ["M"], suggested_size: null, wardrobe: { color_hex, formality: "casual", warmth: "medium", wearable_open: false }, ...more });
const closet = [own("Áo thun trắng", "top"), own("Áo thun đen", "top"), own("Quần jean xanh", "bottom"), own("Giày sneaker trắng", "shoes")];
const wanted = own("Quần kaki be", "bottom");
const ids = (fits: { find: ShopFind }[]) => fits.map((fit) => fit.find.item_id);

describe("shop items tried against the closet", () => {
  it("names the owned clothes an item goes with", async () => {
    const [fit] = await fitFinds([find("a", "Quần kaki", "#d9c4a3")], wanted, closet);
    expect(fit.strong).toBeGreaterThan(0);
    expect(fit.partners.map(({ name }) => name).sort()).toEqual(["Áo thun trắng", "Áo thun đen"].sort());
  });
  it("puts what is owned already after new pieces, and sold out sizes last", async () => {
    const jeans = own("Quần jean xanh", "bottom").hex;
    const fits = await fitFinds([find("sold", "Quần kaki", "#d9c4a3", { sizes_in_stock: [] }), find("same", "Quần jean", jeans), find("new", "Quần kaki", "#d9c4a3")], wanted, closet);
    expect(ids(fits)).toEqual(["new", "same", "sold"]);
    expect(fits[1].alike.map(({ name }) => name)).toEqual(["Quần jean xanh"]);
  });
  it("does not hold a likeness against items when a second one was asked for", async () => {
    const jeans = own("Quần jean xanh", "bottom");
    expect(ids(await fitFinds([find("same", "Quần jean", jeans.hex), find("other", "Quần ngủ", jeans.hex, { wardrobe: { color_hex: jeans.hex, formality: "athletic", warmth: "light", wearable_open: false } })], { ...jeans, id: "x" }, closet))[0]).toBe("same");
  });
  it("keeps the order of the search between equals", async () => {
    expect(ids(await fitFinds(["b", "a", "c"].map((id) => find(id, "Quần kaki", "#d9c4a3")), wanted, closet))).toEqual(["b", "a", "c"]);
  });
  it("tries a sweater filed under outerwear as the top that was asked for", async () => {
    const [fit] = await fitFinds([find("a", "Áo len", "#d9c4a3", { catalog_category: "outerwear" })], own("Áo len be", "top"), closet);
    expect(fit.partners.map(({ category }) => category)).toContain("bottom");
  });
  it("puts the wanted cut first, then items that do not say", async () => {
    const finds = [find("slim", "Quần kaki", "#d9c4a3", { cut: "slim" }), find("unknown", "Quần kaki", "#d9c4a3", { cut: null }), find("loose", "Quần kaki", "#d9c4a3", { cut: "loose" })];
    expect(ids(await fitFinds(finds, wanted, closet, () => false, "loose"))).toEqual(["loose", "unknown", "slim"]);
    expect(ids(await fitFinds(finds, wanted, closet))).toEqual(["slim", "unknown", "loose"]);
  });
  it("stops when the page has moved on", async () => {
    expect(await fitFinds([find("a", "Quần kaki", "#d9c4a3")], wanted, closet, () => true)).toEqual([]);
  });
});

it("turns every need into a piece shops can be searched for", () => {
  const pieces = sampleDrafts("vi").map((draft) => own(draft.name, draft.category));
  for (const need of PLAN_NEEDS) for (const women of [true, false]) expect(canSearch(needPiece(need, pieces, women))).toBe(true);
  expect(needPiece("smartShoes", pieces, true).name).toBe("Giày cao gót đen");
});

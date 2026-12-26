import { describe, expect, it } from "vitest";
import { explainLook } from "./explain";
import type { Piece, Slots } from "./types";

const piece = (name: string, category: Piece["category"], hex: string): Piece => ({ id: name, name, category, hex, warmth: 1, formality: 2, open: false, short: false, hooded: false, patterned: false, takesBelt: false, rainShy: false, kind: "other", gold: false, inWash: false });
const slots = (part: Partial<Slots>): Slots => ({ top: null, layer: null, over: null, bottom: null, dress: null, shoes: null, extras: [], ...part });
const shirt = piece("Áo sơ mi trắng", "top", "#ffffff");
const jeans = piece("Quần jean", "bottom", "#223355");

describe("explainLook", () => {
  it("names the clothes and compares their tone", () => {
    expect(explainLook(slots({ top: shirt, bottom: jeans }), "vi")).toEqual({ title: "Áo sơ mi trắng + quần jean", reason: "Trên sáng, dưới đậm nên tổng thể vững mắt." });
    expect(explainLook(slots({ top: jeans, bottom: shirt }), "en").reason).toContain("Darker on top");
  });
  it("points out the one patterned piece", () => {
    const striped = { ...shirt, name: "Áo kẻ", patterned: true };
    expect(explainLook(slots({ top: striped, bottom: jeans }), "vi").reason).toContain("Họa tiết của áo kẻ là điểm nhấn");
    expect(explainLook(slots({ top: striped, bottom: { ...jeans, patterned: true } }), "vi").reason).not.toContain("điểm nhấn");
  });
  it("covers dresses and one or two layers", () => {
    const dress = piece("Đầm đỏ", "dress", "#aa2233");
    const knit = piece("Áo len", "top", "#888888");
    const coat = piece("Măng tô", "outerwear", "#444444");
    expect(explainLook(slots({ dress, layer: coat }), "vi")).toMatchObject({ title: "Đầm đỏ + măng tô", reason: expect.stringContaining("Khoác măng tô bên ngoài.") });
    expect(explainLook(slots({ top: shirt, bottom: jeans, layer: knit, over: coat }), "vi").reason).toContain("Mặc áo len ở giữa, cởi măng tô khi ấm lên.");
  });
});

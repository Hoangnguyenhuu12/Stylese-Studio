import { describe, expect, it } from "vitest";
import { outfitPriceText, priceText } from "./price";

const items = (...prices: number[]) => prices.map((price_vnd) => ({ price_vnd }));

describe("prices", () => {
  it("says when the price of an item is unknown", () => {
    expect(priceText(299000, "vi")).toBe(`${(299000).toLocaleString()} VND`);
    expect(priceText(0, "vi")).toBe("Chưa rõ giá");
    expect(priceText(null, "en")).toBe("Price unknown");
  });

  it("never shows part of a total as the total", () => {
    expect(outfitPriceText(500000, items(200000, 300000), "vi")).toBe(priceText(500000, "vi"));
    expect(outfitPriceText(0, items(200000, 0, 0), "vi")).toBe(`Từ ${priceText(200000, "vi")} (2 món chưa rõ giá)`);
    expect(outfitPriceText(0, items(200000, 0), "en")).toBe(`From ${priceText(200000, "en")} (1 without a known price)`);
    expect(outfitPriceText(0, items(0, 0), "vi")).toBe("Chưa rõ giá");
  });
});

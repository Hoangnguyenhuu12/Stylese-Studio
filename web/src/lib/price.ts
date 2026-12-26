/** Prices from the shops. 0 means the price is unknown. */

type Language = "vi" | "en";

/** "299,000 VND", or that the price is unknown. */
export function priceText(vnd: number | null | undefined, language: Language): string {
  if (!vnd) return language === "vi" ? "Chưa rõ giá" : "Price unknown";
  return `${vnd.toLocaleString()} VND`;
}

/** The total of an outfit, or what is known of it when some items have no known price. */
export function outfitPriceText(total: number, items: { price_vnd: number }[], language: Language): string {
  const known = items.reduce((sum, item) => sum + (item.price_vnd || 0), 0);
  if (total || !known) return priceText(total, language);
  const unknown = items.filter((item) => !item.price_vnd).length;
  return language === "vi"
    ? `Từ ${priceText(known, language)} (${unknown} món chưa rõ giá)`
    : `From ${priceText(known, language)} (${unknown} without a known price)`;
}

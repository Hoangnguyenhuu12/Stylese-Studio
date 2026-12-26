"use client";
import { useEffect, useState } from "react";
import { FINDS_SHOWN, searchShops, shopQuery, type ShopError, type ShopFind, type Shopper, type ShopResult } from "@/lib/wardrobe/shop-search";
import type { Piece } from "@/lib/wardrobe/types";
import { ProductImage } from "../../components/product-image";
import type { Language } from "../outfits/labels";
import { PieceGlyph } from "../outfits/piece-glyph";

type Text = { vi: string; en: string };
const EMPTY: Record<NonNullable<ShopResult["emptied_by"]>, Text> = {
  category: { vi: "Các shop chưa còn món nào thuộc loại này.", en: "The shops have nothing of this type in stock." },
  gender: { vi: "Chưa có món loại này cho lựa chọn ở ô “Tìm cho”.", en: "There is nothing of this type for the choice under “Shop for”." },
  kind: { vi: "Chưa có đúng kiểu này. Stylese không thay bằng kiểu khác.", en: "This exact kind is not available. Stylese does not swap in another." },
  formality: { vi: "Các món còn lại quá trang trọng hoặc quá thoải mái so với món này.", en: "What is left is too dressy or too relaxed for this." },
  budget: { vi: "Không có món nào trong mức giá này. Thử tăng giá tối đa.", en: "Nothing fits this price. Try a higher limit." },
};
const FAILED: Record<ShopError, Text> = {
  "no-data": { vi: "Kho sản phẩm chưa được kết nối nên chưa tìm được món ở shop.", en: "The product catalog is not connected yet, so shops cannot be searched." },
  failed: { vi: "Chưa tìm được. Bạn thử lại sau nhé.", en: "The search did not work. Please try again." },
};

function Find({ find, piece, language }: { find: ShopFind; piece: Piece; language: Language }) {
  const vi = language === "vi";
  const price = find.price_vnd ? `${find.price_vnd.toLocaleString(vi ? "vi-VN" : "en-US")} ₫` : vi ? "Chưa rõ giá" : "Price unknown";
  return <li>
    {find.has_image ? <ProductImage itemId={find.item_id} category={find.catalog_category} title="" className="shop-photo" /> : <span className="look-tile shop-photo"><PieceGlyph piece={{ ...piece, hex: find.wardrobe.color_hex ?? piece.hex }} /></span>}
    <strong>{find.title_vi}</strong>
    <span className="shop-price">{price}</span>
    {find.has_image && find.several_colors && <span>{vi ? "Có nhiều màu, ảnh có thể là màu khác" : "Comes in several colors; the photo may show another"}</span>}
    {find.store_name && <span>{find.store_name}</span>}
    <span>{find.sizes_in_stock.length ? `${vi ? "Còn size" : "In stock"}: ${find.sizes_in_stock.join(", ")}` : vi ? "Chưa rõ size" : "Sizes unknown"}</span>
    {find.suggested_size && <span>{vi ? "Size gần với bạn nhất" : "Closest to your size"}: {find.suggested_size}</span>}
    {find.product_url && <a className="look-action" href={find.product_url} target="_blank" rel="noopener noreferrer" aria-label={`${vi ? "Xem ở shop" : "View in shop"}: ${find.title_vi}`}>{vi ? "Xem ở shop" : "View in shop"}</a>}
  </li>;
}

type Props = { id: string; piece: Piece; name: string; shopper: Shopper; language: Language };

/** Real items like `piece`. Searches when it appears and whenever the settings change. */
export function ShopFinds({ id, piece, name, shopper, language }: Props) {
  const vi = language === "vi";
  const query = JSON.stringify(shopQuery(piece, shopper));
  const [tries, setTries] = useState(0);
  const [answer, setAnswer] = useState<{ query: string; tries: number; result?: ShopResult; error?: ShopError } | null>(null);
  useEffect(() => {
    const control = new AbortController();
    searchShops(JSON.parse(query), control.signal).then(
      (result) => { if (!control.signal.aborted) setAnswer({ query, tries, result }); },
      (error) => { if (!control.signal.aborted) setAnswer({ query, tries, error: error instanceof Error && error.message === "no-data" ? "no-data" : "failed" }); },
    );
    return () => control.abort();
  }, [query, tries]);

  const current = answer?.query === query && answer.tries === tries ? answer : null;
  const result = current?.result;
  const status = !current ? (vi ? "Đang tìm…" : "Searching…")
    : current.error ? FAILED[current.error][language]
    : result?.emptied_by ? EMPTY[result.emptied_by][language]
    : result && [
      result.total > FINDS_SHOWN ? (vi ? `${result.items.length} món hợp nhất trong ${result.total} món tìm được.` : `The ${result.items.length} closest of ${result.total} items.`) : (vi ? `Tìm được ${result.total} món.` : `${result.total} ${result.total === 1 ? "item" : "items"} found.`),
      !result.color_matched && (vi ? "Không còn đúng màu này, đây là các màu khác." : "This color is not available, so these are other colors."),
    ].filter(Boolean).join(" ");
  return <section id={id} className="shop-finds" aria-label={`${vi ? "Món ở shop" : "In shops"}: ${name}`}>
    <p role="status">{status}</p>
    {current?.error === "failed" && <button type="button" className="look-action" onClick={() => setTries(tries + 1)}>{vi ? "Thử lại" : "Try again"}</button>}
    {result && result.items.length > 0 && <ul>{result.items.map((find) => <Find key={find.item_id} find={find} piece={piece} language={language} />)}</ul>}
  </section>;
}

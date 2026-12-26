"use client";
import { useEffect, useState } from "react";
import { FINDS_SHOWN, searchShops, shopQuery, wantedCut, type ShopError, type ShopFind, type Shopper, type ShopResult } from "@/lib/wardrobe/shop-search";
import { fitFinds, type Fit } from "@/lib/wardrobe/shop-fit";
import { isClothing } from "@/lib/wardrobe/attributes";
import type { Cut, Piece } from "@/lib/wardrobe/types";
import { ProductImage } from "../../components/product-image";
import { ClosetImage } from "../closet-image";
import { useClosetPieces } from "../closet-shell";
import { CONTEXT_LABELS, type Language } from "../outfits/labels";
import { PieceGlyph } from "../outfits/piece-glyph";

type Text = { vi: string; en: string };
export const CUT_LABELS: Record<Cut, Text> = { slim: { vi: "Ôm", en: "Slim" }, regular: { vi: "Vừa", en: "Regular" }, loose: { vi: "Rộng", en: "Loose" } };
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

/** Which owned clothes an item goes with, in words and small pictures. */
function FitNote({ fit: { opens, partners, alike }, piece, language }: { fit: Fit; piece: Piece; language: Language }) {
  const vi = language === "vi";
  const { photos } = useClosetPieces();
  const same = alike.length > 0 && <span>{vi ? "Gần giống món bạn đã có" : "Close to what you own"}: {alike[0].name}</span>;
  // Bags go with whatever is worn, so the rules have no partners for them.
  if (piece.category === "accessory" || (same && !partners.length)) return same || null;
  if (!partners.length) return <span>{piece.category === "shoes" ? (vi ? "Giày bạn đang có đã hợp hơn" : "The shoes you own already suit better") : vi ? "Chưa hợp lắm với đồ bạn đang có" : "Not a strong match for what you own"}</span>;
  return <div className="find-fit">
    {same}
    <span className="find-partners" aria-hidden="true">{partners.map((other) => <span key={other.id} className="look-tile"><ClosetImage {...photos.get(other.id)} alt="" fallback={<PieceGlyph piece={other} />} /></span>)}</span>
    <span>{vi ? "Mặc cùng" : "Wear with"}: {partners.map(({ name }) => name).join(", ")}</span>
    {opens.length > 0 && <span>{vi ? "Có đồ cho" : "Covers"}: {opens.map((context) => CONTEXT_LABELS[context][language].toLocaleLowerCase()).join(", ")}</span>}
  </div>;
}

function Find({ find, fit, piece, language }: { find: ShopFind; fit?: Fit; piece: Piece; language: Language }) {
  const vi = language === "vi";
  const price = find.price_vnd ? `${find.price_vnd.toLocaleString(vi ? "vi-VN" : "en-US")} ₫` : vi ? "Chưa rõ giá" : "Price unknown";
  return <li>
    {find.has_image ? <ProductImage itemId={find.item_id} category={find.catalog_category} title="" className="shop-photo" /> : <span className="look-tile shop-photo"><PieceGlyph piece={{ ...piece, hex: find.wardrobe.color_hex ?? piece.hex }} /></span>}
    <strong>{find.title_vi}</strong>
    <span className="shop-price">{price}</span>
    {fit && <FitNote fit={fit} piece={piece} language={language} />}
    {find.has_image && find.several_colors && <span>{vi ? "Có nhiều màu, ảnh có thể là màu khác" : "Comes in several colors; the photo may show another"}</span>}
    {find.store_name && <span>{find.store_name}</span>}
    <span>{find.sizes_in_stock.length ? `${vi ? "Còn size" : "In stock"}: ${find.sizes_in_stock.join(", ")}` : vi ? "Chưa rõ size" : "Sizes unknown"}</span>
    {isClothing(piece.category) && <span>{vi ? "Phom" : "Fit"}: {find.cut ? CUT_LABELS[find.cut][language].toLocaleLowerCase() : vi ? "shop không ghi" : "not stated"}</span>}
    {find.suggested_size && <span>{vi ? "Size gần với bạn nhất" : "Closest to your size"}: {find.suggested_size}</span>}
    {find.product_url && <a className="look-action" href={find.product_url} target="_blank" rel="noopener noreferrer" aria-label={`${vi ? "Xem ở shop" : "View in shop"}: ${find.title_vi}`}>{vi ? "Xem ở shop" : "View in shop"}</a>}
  </li>;
}

type Props = { id: string; piece: Piece; name: string; shopper: Shopper; language: Language };

/** Real items like `piece`, those that suit the closet best first. Searches when it appears and whenever the settings change. */
export function ShopFinds({ id, piece, name, shopper, language }: Props) {
  const vi = language === "vi";
  const { pieces } = useClosetPieces();
  const query = JSON.stringify(shopQuery(piece, shopper));
  const cut = wantedCut(piece, shopper);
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
  const [tried, setTried] = useState<{ result: ShopResult; pieces: Piece[]; fits: Fit[] } | null>(null);
  useEffect(() => {
    if (!result || !pieces.length) return;
    let stopped = false;
    void fitFinds(result.items, piece, pieces, () => stopped, cut).then((fits) => { if (!stopped) setTried({ result, pieces, fits }); });
    return () => { stopped = true; };
  }, [result, piece, pieces, cut]);
  const fits = result && tried?.result === result && tried.pieces === pieces ? tried.fits : null;
  const trying = Boolean(result?.items.length && pieces.length && !fits);
  const shown: { find: ShopFind; fit?: Fit }[] = fits ? fits.map((fit) => ({ find: fit.find, fit })) : (result?.items ?? []).map((find) => ({ find }));
  const status = trying ? (vi ? "Đang thử với tủ đồ của bạn…" : "Trying them with your closet…") : !current ? (vi ? "Đang tìm…" : "Searching…")
    : current.error ? FAILED[current.error][language]
    : result?.emptied_by ? EMPTY[result.emptied_by][language]
    : result && [
      result.total > FINDS_SHOWN ? (fits
        ? (vi ? `${FINDS_SHOWN} món hợp tủ đồ của bạn nhất, chọn từ ${fits.length} món gần kiểu này nhất.` : `The ${FINDS_SHOWN} that suit your closet best, out of the ${fits.length} closest items.`)
        : (vi ? `${FINDS_SHOWN} món gần nhất trong ${result.total} món tìm được.` : `The ${FINDS_SHOWN} closest of ${result.total} items.`)) : (vi ? `Tìm được ${result.total} món.` : `${result.total} ${result.total === 1 ? "item" : "items"} found.`),
      !result.color_matched && (vi ? "Không còn đúng màu này, đây là các màu khác." : "This color is not available, so these are other colors."),
    ].filter(Boolean).join(" ");
  return <section id={id} className="shop-finds" aria-label={`${vi ? "Món ở shop" : "In shops"}: ${name}`}>
    <p role="status">{status}</p>
    {current?.error === "failed" && <button type="button" className="look-action" onClick={() => setTries(tries + 1)}>{vi ? "Thử lại" : "Try again"}</button>}
    {!trying && shown.length > 0 && <ul>{shown.slice(0, FINDS_SHOWN).map(({ find, fit }) => <Find key={find.item_id} find={find} fit={fit} piece={piece} language={language} />)}</ul>}
  </section>;
}

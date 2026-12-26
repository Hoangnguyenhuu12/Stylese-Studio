"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { PIN_KINDS, pinPiece, type PinKind } from "@/lib/wardrobe/pin-shop";
import type { Colors } from "@/lib/wardrobe/rebuild";
import { readShopper } from "@/lib/wardrobe/shop-search";
import type { WardrobeContext, Weather } from "@/lib/wardrobe/types";
import { ShopFinds } from "../closet/shopping/shop-finds";
import { PieceGlyph } from "../closet/outfits/piece-glyph";
import { useSavedAnswers } from "../components/taste";

const LABELS: Record<PinKind, { vi: string; en: string }> = { top: { vi: "Áo màu này", en: "Top in this color" }, bottom: { vi: "Quần màu này", en: "Trousers in this color" }, skirt: { vi: "Chân váy màu này", en: "Skirt in this color" }, dress: { vi: "Váy liền màu này", en: "Dress in this color" } };

/** Shop items in the colors of a picture. Nothing is sent until one is asked for,
 * so the dialog starts this afresh when a color or a setting changes. */
export function PinShop({ colors, context, weather, language }: { colors: Colors; context: WardrobeContext; weather: Weather; language: "vi" | "en" }) {
  const vi = language === "vi";
  const saved = useSavedAnswers();
  const shopper = useMemo(() => readShopper(saved), [saved]);
  const [open, setOpen] = useState<PinKind | null>(null);
  const { upper, lower } = colors;
  const rows = useMemo(() => PIN_KINDS.filter((kind) => shopper.gender !== "men" || kind === "top" || kind === "bottom").map((kind) => ({ kind, piece: pinPiece(kind, { upper, lower }, context, weather) })), [upper, lower, context, weather, shopper.gender]);
  return <section className="pin-shop" aria-labelledby="pin-shop-heading">
    <h3 id="pin-shop-heading">{vi ? "Tìm món giống màu trong ảnh ở shop" : "Find these colors in shops"}</h3>
    <p>{vi ? "Stylese tìm theo màu, dịp và thời tiết bạn chọn, chưa nhận ra kiểu áo quần trong ảnh. Khi bạn bấm tìm, chỉ những thông tin này cùng giới tính, mức giá, chiều cao và cân nặng trong hồ sơ được gửi đi. Ảnh và tủ đồ ở lại trên máy." : "Stylese searches by the colors, occasion and weather you chose; it does not recognize the garments in the picture. When you search, only these and the gender, price range, height and weight in your profile are sent. The picture and your closet stay on this device."} <Link href="/profile">{vi ? "Sửa hồ sơ" : "Edit profile"}</Link></p>
    <ul className="shop-list">{rows.map(({ kind, piece }) => { const shown = open === kind, id = `finds-pin-${kind}`, label = LABELS[kind][language]; return <li key={kind}>
      <span className="look-tile"><PieceGlyph piece={piece} /></span>
      <div><strong>{label}</strong></div>
      <div className="look-actions"><button type="button" className="look-action is-main" aria-expanded={shown} aria-controls={shown ? id : undefined} aria-label={`${vi ? "Tìm ở shop" : "Find in shops"}: ${label}`} onClick={() => setOpen(shown ? null : kind)}>{shown ? (vi ? "Ẩn" : "Hide") : vi ? "Tìm ở shop" : "Find in shops"}</button></div>
      {shown && <ShopFinds id={id} piece={piece} name={label} shopper={shopper} language={language} />}
    </li>; })}</ul>
  </section>;
}

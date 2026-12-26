"use client";
import { useMemo } from "react";
import { categoryLabel, photoOf, type WishItem } from "@/lib/closet";
import { toPiece } from "@/lib/wardrobe/attributes";
import { ClosetImage } from "../closet-image";
import type { Language } from "../outfits/labels";
import { PieceGlyph } from "../outfits/piece-glyph";
import { PieceWorth } from "./piece-worth";

type Props = { wish: WishItem; language: Language; onBuy: () => void; onEdit: () => void; onRemove: () => void };

/** One thing the user might buy, tried against the closet. */
export function WishCard({ wish, language, onBuy, onEdit, onRemove }: Props) {
  const vi = language === "vi";
  const piece = useMemo(() => toPiece(wish), [wish]);

  return <article className="wish-card glass-panel">
    <div className="look-tile wish-photo"><ClosetImage {...photoOf(wish)} alt={wish.name} fallback={<PieceGlyph piece={piece} />} /></div>
    <div className="wish-text">
      <h3>{wish.name}</h3>
      <p>{categoryLabel(wish.category, language)}{wish.priceVnd !== undefined && ` · ${wish.priceVnd.toLocaleString(vi ? "vi-VN" : "en-US")} ₫`}{wish.url && <> · <a href={wish.url} target="_blank" rel="noopener noreferrer">{vi ? "Xem sản phẩm" : "See the product"}</a></>}</p>
      <PieceWorth piece={piece} language={language} />
      <div className="look-actions"><button type="button" className="look-action is-main" onClick={onBuy}>{vi ? "Tôi đã mua" : "I bought it"}</button><button type="button" className="look-action" onClick={onEdit}>{vi ? "Sửa" : "Edit"}</button><button type="button" className="look-action" onClick={onRemove}>{vi ? "Xóa" : "Delete"}</button></div>
    </div>
  </article>;
}

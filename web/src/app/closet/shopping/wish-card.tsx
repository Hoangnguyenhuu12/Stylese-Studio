"use client";
import { useMemo } from "react";
import { categoryLabel, photoOf, type WishItem } from "@/lib/closet";
import { toPiece } from "@/lib/wardrobe/attributes";
import { explainLook } from "@/lib/wardrobe/explain";
import { twins, worthReader, type Worth } from "@/lib/wardrobe/worth";
import type { Piece } from "@/lib/wardrobe/types";
import { ClosetImage } from "../closet-image";
import { useClosetPieces } from "../closet-shell";
import { CONTEXT_LABELS, type Language } from "../outfits/labels";
import { LookBoard } from "../outfits/look-board";
import { PieceGlyph } from "../outfits/piece-glyph";

/** In words, what a piece adds. The counts come from the matching rules, so they are estimates. */
function worthText(piece: Piece, { outfits, strong }: Worth, vi: boolean): string {
  if (piece.category === "accessory") return vi ? "Phụ kiện đi cùng những bộ bạn đã có, nên không tính thêm bộ mới." : "Accessories go with outfits you already have, so there is no count of new ones.";
  if (piece.category === "shoes") return strong ? (vi ? `Ước tính hợp hơn giày bạn đang có ở ${strong} bộ đẹp.` : `Estimated to suit ${strong} strong ${strong === 1 ? "outfit" : "outfits"} better than the shoes you own.`) : (vi ? "Giày bạn đang có đã hợp với các bộ trong tủ." : "The shoes you own already suit your outfits.");
  if (!outfits && !strong) return vi ? "Chưa ghép được thành bộ với đồ bạn đang có." : "It does not make a full outfit with what you own yet.";
  return vi ? `Ước tính thêm ${outfits} bộ mặc hằng ngày. ${strong ? `${strong} bộ thuộc nhóm hợp nhất, tính cả đi làm, hẹn hò và tiệc.` : "Chưa bộ nào thuộc nhóm hợp nhất."}` : `About ${outfits} new everyday ${outfits === 1 ? "outfit" : "outfits"}. ${strong ? `${strong} rank among your strongest, counting office, dates and parties.` : "None rank among your strongest."}`;
}

type Props = { wish: WishItem; language: Language; onBuy: () => void; onEdit: () => void; onRemove: () => void };

/** One thing the user might buy, tried against the closet. */
export function WishCard({ wish, language, onBuy, onEdit, onRemove }: Props) {
  const vi = language === "vi";
  const { pieces, photos } = useClosetPieces();
  const piece = useMemo(() => toPiece(wish), [wish]);
  const worth = useMemo(() => worthReader(pieces)(piece), [pieces, piece]);
  const alike = useMemo(() => twins(piece, pieces), [pieces, piece]);
  const tile = (other: Piece) => <span className="look-tile"><ClosetImage {...photos.get(other.id)} alt="" fallback={<PieceGlyph piece={other} />} /></span>;

  return <article className="wish-card glass-panel">
    <div className="look-tile wish-photo"><ClosetImage {...photoOf(wish)} alt={wish.name} fallback={<PieceGlyph piece={piece} />} /></div>
    <div className="wish-text">
      <h3>{wish.name}</h3>
      <p>{categoryLabel(wish.category, language)}{wish.priceVnd !== undefined && ` · ${wish.priceVnd.toLocaleString(vi ? "vi-VN" : "en-US")} ₫`}{wish.url && <> · <a href={wish.url} target="_blank" rel="noopener noreferrer">{vi ? "Xem sản phẩm" : "See the product"}</a></>}</p>
      <p className="wish-worth">{worthText(piece, worth, vi)}{worth.opens.length > 0 && ` ${vi ? "Giúp bạn có đồ hợp cho" : "It gives you something to wear for"}: ${worth.opens.map((context) => CONTEXT_LABELS[context][language].toLocaleLowerCase()).join(", ")}.`}</p>
      {alike.length > 0 ? <div><h4>{vi ? "Gần giống đồ bạn đã có" : "Close to what you own"}</h4>{worth.strong > 0 && <p className="wish-same">{vi ? "Nhiều bộ ở trên sẽ giống những bộ bạn mặc được với món này rồi." : "Many of those outfits would look like ones you can already wear with this."}</p>}<ul className="wish-alike">{alike.slice(0, 5).map((other) => <li key={other.id}>{tile(other)}<span>{other.name}</span></li>)}</ul></div>
        : <p>{vi ? "Trong tủ chưa có món nào thay được món này." : "Nothing you own does the same job."}</p>}
      {worth.looks.length > 0 && <div><h4>{vi ? "Bạn sẽ mặc cùng" : "What you would wear it with"}</h4><ul className="wish-looks">{worth.looks.map((slots) => { const { title } = explainLook(slots, language); return <li key={title}><LookBoard slots={slots} photos={photos} /><span>{title}</span></li>; })}</ul></div>}
      <div className="look-actions"><button type="button" className="look-action is-main" onClick={onBuy}>{vi ? "Tôi đã mua" : "I bought it"}</button><button type="button" className="look-action" onClick={onEdit}>{vi ? "Sửa" : "Edit"}</button><button type="button" className="look-action" onClick={onRemove}>{vi ? "Xóa" : "Delete"}</button></div>
    </div>
  </article>;
}

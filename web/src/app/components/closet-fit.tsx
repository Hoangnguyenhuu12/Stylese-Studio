"use client";
import Link from "next/link";
import { useId, useMemo, useState, type ReactNode } from "react";
import { colorName } from "@/lib/photo-details";
import { hasKnownColor, shopPiece, type ShopItem } from "@/lib/wardrobe/shop-piece";
import type { Piece } from "@/lib/wardrobe/types";
import { useClosetPieces } from "../closet/closet-shell";
import { PieceWorth } from "../closet/shopping/piece-worth";

type Language = "vi" | "en";

function Answer({ piece, language }: { piece: Piece; language: Language }) {
  const vi = language === "vi";
  const { status, pieces } = useClosetPieces();
  if (status === "loading") return <p role="status">{vi ? "Đang mở tủ đồ…" : "Opening your closet…"}</p>;
  if (status === "error") return <p role="alert">{vi ? "Trình duyệt không mở được tủ đồ. Hãy tải lại trang." : "This browser could not open your closet. Reload the page."}</p>;
  if (!pieces.length) return <p>{vi ? "Tủ đồ của bạn đang trống. Thêm vài món để xem món này phối được với gì." : "Your closet is empty. Add a few pieces to see what this goes with."} <Link href="/closet" className="inline-action">{vi ? "Đến tủ đồ" : "Go to your closet"}</Link></p>;
  return <>
    <PieceWorth piece={piece} language={language} />
    <p>{hasKnownColor(piece) ? (vi ? `Tính theo màu ${colorName(piece.hex, language)}, ngay trên máy bạn.` : `Worked out for ${colorName(piece.hex, language)}, on this device.`) : (vi ? "Shop chưa ghi rõ màu nên kết quả kém chính xác hơn. Tính ngay trên máy bạn." : "The shop does not state the color, so this is less exact. Worked out on this device.")}</p>
  </>;
}

/**
 * A recommended item with a button that tries it against the closet. `children` is the item itself;
 * the answer follows as a sibling, so in a grid it can take a full row.
 */
export function ClosetFit({ item, language, className, children }: { item: ShopItem; language: Language; className?: string; children: ReactNode }) {
  const vi = language === "vi";
  const id = useId();
  const [open, setOpen] = useState(false);
  const piece = useMemo(() => shopPiece(item), [item]);
  return <>
    <div className={className}>
      {children}
      {piece && <button type="button" className="look-action fit-button" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={`${vi ? "Hợp với tủ đồ của tôi?" : "Does it suit my closet?"} ${item.title_vi}`} onClick={() => setOpen(!open)}>{vi ? "Hợp với tủ đồ của tôi?" : "Does it suit my closet?"}</button>}
    </div>
    {open && piece && <section id={id} className="wish-text fit-answer" aria-label={`${vi ? "Với tủ đồ của bạn" : "With your closet"}: ${item.title_vi}`}><p className="fit-name">{item.title_vi}</p><Answer piece={piece} language={language} /></section>}
  </>;
}

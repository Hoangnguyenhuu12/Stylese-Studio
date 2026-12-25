"use client";
import { useState } from "react";
import type { PhotoRef } from "@/lib/closet";
import { explainLook } from "@/lib/wardrobe/explain";
import type { GridCell, OutfitGrid } from "@/lib/wardrobe/grid";
import type { Piece, Slots } from "@/lib/wardrobe/types";
import { ClosetImage } from "../closet-image";
import type { Label, Language } from "./labels";
import { LookBoard } from "./look-board";
import { PieceGlyph } from "./piece-glyph";

const TIER_NAMES: Label[] = [{ vi: "Hợp nhất", en: "Strong" }, { vi: "Đáng thử", en: "Worth a try" }, { vi: "Phá cách", en: "Long shot" }];
/** Rows shown at once; every cell draws two photos. */
const ROWS = 10;
type Props = { grid: OutfitGrid; photos: Map<string, PhotoRef>; language: Language; onOpen: (slots: Slots) => void };

/** Tops down the side, bottoms along the top, and how well each pair goes together. */
export function OutfitGridTable({ grid: { bottoms, rows }, photos, language, onOpen }: Props) {
  const vi = language === "vi";
  const [limit, setLimit] = useState(ROWS);
  const picture = (piece: Piece) => <span className="look-tile"><ClosetImage {...photos.get(piece.id)} alt="" fallback={<PieceGlyph piece={piece} />} /></span>;
  const cell = ({ slots, tier }: GridCell) => <button type="button" className="pair-cell" data-tier={tier} onClick={() => onOpen(slots)} aria-label={`${explainLook(slots, language).title}: ${TIER_NAMES[tier][language]}`}>
    <LookBoard slots={{ ...slots, layer: null, over: null, shoes: null, extras: [] }} photos={photos} />
    <span>{TIER_NAMES[tier][language]}</span>
  </button>;

  return <>
    <div className="pair-scroll" role="region" aria-label={vi ? "Bảng áo và quần" : "Tops and bottoms"} tabIndex={0}>
      <table className="pair-grid">
        <thead><tr><td />{bottoms.map((piece) => <th key={piece.id} scope="col">{picture(piece)}<span className="pair-name">{piece.name}</span></th>)}</tr></thead>
        <tbody>{rows.slice(0, limit).map(({ top, cells, strong, count }) => <tr key={top.id}>
          <th scope="row">{picture(top)}<span className="pair-name">{top.name}</span><span className="pair-count">{strong ? (vi ? `Hợp ${strong}/${count}` : `Strong ${strong}/${count}`) : (vi ? "Chưa có bộ thật hợp" : "No strong match")}</span></th>
          {cells.map((entry, column) => <td key={bottoms[column].id}>{entry ? cell(entry) : <span className="pair-none">{vi ? "Không gợi ý" : "Not suggested"}</span>}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
    {rows.length > limit && <button type="button" className="glass-button outfit-more" onClick={() => setLimit(limit + ROWS)}>{vi ? `Xem thêm (còn ${rows.length - limit} áo)` : `Show more (${rows.length - limit} tops left)`}</button>}
  </>;
}

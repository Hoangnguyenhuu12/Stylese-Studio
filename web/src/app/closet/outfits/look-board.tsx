import type { PhotoRef } from "@/lib/closet";
import { GROUND, isNearWhite, layFlat } from "@/lib/wardrobe/flat-lay";
import { slotPieces } from "@/lib/wardrobe/slots";
import type { Piece, Slots } from "@/lib/wardrobe/types";
import { ClosetImage } from "../closet-image";
import { glyphRatio, PieceGlyph } from "./piece-glyph";

type Photos = Map<string, PhotoRef>;

/** A photo that still has its background would hide the clothes under it. */
export const blocksLayers = (piece: Piece, photo?: PhotoRef) => piece.category !== "shoes" && piece.category !== "accessory" && Boolean(photo?.imageId && !photo.cutout);

/** One picture of a whole outfit: laid over each other, or side by side when a photo has a background. */
export function LookBoard({ slots, photos }: { slots: Slots; photos: Photos }) {
  const pieces = slotPieces(slots);
  const picture = (piece: Piece) => <ClosetImage {...photos.get(piece.id)} alt="" fallback={<PieceGlyph piece={piece} />} />;
  const label = pieces.map((piece) => piece.name).join(", ");

  if (pieces.some((piece) => blocksLayers(piece, photos.get(piece.id)))) {
    const tile = (piece: Piece) => <div key={piece.id} className="look-tile">{picture(piece)}</div>;
    const present = (list: (Piece | null)[]) => list.filter((piece) => piece !== null);
    const main = present(slots.dress ? [slots.dress] : [slots.top, slots.bottom]);
    const side = present([slots.over, slots.layer, slots.shoes, ...slots.extras]);
    return <div className="look-board" role="img" aria-label={label}><div className="look-main">{main.map(tile)}</div>{side.length > 0 && <div className="look-side">{side.map(tile)}</div>}</div>;
  }

  const ratioOf = (piece: Piece) => { const photo = photos.get(piece.id); return (photo?.imageId && photo.ratio) || glyphRatio(piece); };
  const light = [slots.top, slots.layer, slots.over, slots.dress, slots.bottom].some((piece) => piece && isNearWhite(piece.hex));
  const percent = (value: number, of: number) => `${(value / of) * 100}%`;
  return <div className={light ? "look-flat is-deep" : "look-flat"} role={pieces.length ? "img" : undefined} aria-label={label || undefined}><div className="flat-ground">
    {layFlat(slots, ratioOf).map(({ piece, x, y, width, height, rotate }) => <div key={piece.id} className="flat-piece" style={{ left: percent(x, GROUND.width), top: percent(y, GROUND.height), width: percent(width, GROUND.width), height: percent(height, GROUND.height), rotate: `${rotate}deg` }}>{picture(piece)}</div>)}
  </div></div>;
}

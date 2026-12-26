// Based on "Every outfit you own", Copyright (c) 2026 Javier Recio, MIT. See THIRD_PARTY_NOTICES.md.
import { isNearBlack } from "@/lib/wardrobe/flat-lay";
import type { Piece } from "@/lib/wardrobe/types";

type Shape = [width: number, height: number, path: string];
const SHAPES: Record<Piece["category"] | "longTop" | "skirt" | "shorts" | "watch" | "bag", Shape> = {
  top: [100, 100, "M34 6Q50 18 66 6L82 12L99 38L84 47L78 40V94H22V40L16 47L1 38L18 12Z"],
  longTop: [95, 100, "M34 6Q48 18 62 6L78 12L94 78L80 82L73 44V96H22V44L15 82L1 78L15 12Z"],
  bottom: [60, 100, "M12 2H48L59 98H35L30 34L25 98H1Z"],
  skirt: [150, 158, "M46 4H104L144 146Q75 162 6 146Z"],
  shorts: [80, 64, "M14 2H66L78 60H45L40 30L35 60H2Z"],
  dress: [64, 100, "M22 2Q32 16 42 2L50 6L52 26L45 42L62 96Q32 104 2 96L19 42L12 26L14 6Z"],
  outerwear: [95, 100, "M32 5L47 14L63 5L80 12L94 78L80 82L74 44V96H49V18H46V96H21V44L15 82L1 78L15 12Z"],
  shoes: [110, 50, "M4 10Q14 16 30 8Q40 24 62 28Q92 31 106 38V46H4Z"],
  accessory: [100, 100, "M50 8a42 42 0 1 0 .1 0ZM50 20a30 30 0 1 1-.1 0Z"],
  watch: [44, 200, "M14 2H30L32 82A20 20 0 0 1 32 118L29 192Q22 200 15 192L12 118A20 20 0 0 1 12 82ZM22 86A14 14 0 1 0 22.1 86Z"],
  bag: [120, 160, "M8 54H30V30Q30 4 60 4Q90 4 90 30V54H112L117 150Q60 160 3 150ZM38 54H82V30Q82 12 60 12Q38 12 38 30Z"],
};

function shapeOf(piece: Piece): Shape {
  if (piece.category === "bottom") {
    if (/váy|vay|skirt/i.test(piece.name.normalize("NFC"))) return SHAPES.skirt;
    if (piece.short) return SHAPES.shorts;
  }
  if (piece.category === "top" && (piece.warmth > 1 || (piece.open && !/ngắn tay|short.sleeve/i.test(piece.name.normalize("NFC"))))) return SHAPES.longTop;
  if (piece.kind === "watch" || piece.kind === "bag") return SHAPES[piece.kind];
  return SHAPES[piece.category];
}

/** Width of the drawing divided by its height. */
export function glyphRatio(piece: Piece) {
  const [width, height] = shapeOf(piece);
  return width / height;
}

/** A plain drawing in the item's color, for items without a photo. */
export function PieceGlyph({ piece }: { piece: Piece }) {
  const [width, height, path] = shapeOf(piece);
  return <svg className={isNearBlack(piece.hex) ? "piece-glyph is-dark" : "piece-glyph"} viewBox={`-2 -2 ${width + 4} ${height + 4}`} aria-hidden="true"><path d={path} fill={piece.hex} fillRule="evenodd" vectorEffect="non-scaling-stroke" /></svg>;
}

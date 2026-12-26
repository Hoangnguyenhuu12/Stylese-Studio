/** Tries shop items against the closet and puts those that go best with it first. Runs on the device, no AI. */
import { OPENS_VALUE } from "./gaps";
import { shopPiece } from "./shop-piece";
import type { ShopFind } from "./shop-search";
import type { Cut, Piece } from "./types";
import { twins, worthReader, type Worth } from "./worth";

type Use = Pick<Worth, "strong" | "opens"> & { partners: Piece[] };
/** `partners`: owned clothes it would be worn with, from its best outfits. `alike`: owned pieces that do the same job. */
export type Fit = Use & { find: ShopFind; alike: Piece[] };
const PARTNERS_SHOWN = 3;

const breathe = () => new Promise<void>((resolve) => setTimeout(resolve));
const soldOut = ({ find }: Fit) => find.sizes_in_stock.length === 0;

/**
 * `finds` come closest match first, which settles ties. `wanted` is the piece that was searched for:
 * shops file some sweaters under outerwear, and they are tried as what was asked for.
 * With a `cut`, items of that cut come before those that do not say, and other cuts after both.
 * The page gets a turn between items; `stopped` ends the work early.
 */
export async function fitFinds(finds: ShopFind[], wanted: Piece, owned: Piece[], stopped = () => false, cut?: Cut): Promise<Fit[]> {
  const read = worthReader(owned);
  // Shops sell many items that are the same to the rules, and each try takes a moment in a large closet.
  const known = new Map<string, Use>();
  const tryOn = (piece: Piece): Use => {
    const key = JSON.stringify({ ...piece, id: "", name: "" });
    const before = known.get(key);
    if (before) return before;
    const { strong, opens, looks } = read(piece);
    const worn = looks.flatMap(({ dress, top, bottom, layer, over }) => [bottom, dress, top, layer, over]);
    const partners = [...new Set(worn)].filter((other) => other !== null && other.id !== piece.id).slice(0, PARTNERS_SHOWN) as Piece[];
    known.set(key, { strong, opens, partners });
    return known.get(key)!;
  };
  const fits: Fit[] = [];
  for (const find of finds) {
    await breathe();
    if (stopped()) return [];
    const piece = shopPiece({ ...find, category: wanted.category === "accessory" ? find.catalog_category : wanted.category })!;
    fits.push({ ...tryOn(piece), find, alike: twins(piece, owned) });
  }
  const value = ({ strong, opens }: Fit) => strong + opens.length * OPENS_VALUE;
  // Asked for a second one of something owned, the look-alikes are the right answer and anything else is off the mark.
  const again = twins(wanted, owned).length > 0;
  const repeats = ({ alike }: Fit) => Number(again !== alike.length > 0);
  const offCut = ({ find }: Fit) => (!cut || find.cut === cut ? 0 : find.cut ? 2 : 1);
  return fits.sort((a, b) => Number(soldOut(a)) - Number(soldOut(b)) || repeats(a) - repeats(b) || offCut(a) - offCut(b) || value(b) - value(a));
}

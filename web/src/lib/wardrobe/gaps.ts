/** Tries common clothes against the closet and keeps those that would help most. Rule-based estimates, no AI. */
import type { ClosetCategory } from "../closet-db";
import { guessCategory, toPiece } from "./attributes";
import type { Piece } from "./types";
import { twins, worthReader, type Worth } from "./worth";

export type Candidate = { id: string; vi: string; en: string; category: ClosetCategory };
/** Plain pieces that are easy to find in any shop. Ids are stored with the shopping list, so never rename them. */
export const CANDIDATES: Candidate[] = [
  { id: "white-tee", vi: "Áo thun trắng", en: "White T-shirt", category: "top" },
  { id: "black-tee", vi: "Áo thun đen", en: "Black T-shirt", category: "top" },
  { id: "white-shirt", vi: "Áo sơ mi trắng", en: "White shirt", category: "top" },
  { id: "blue-shirt", vi: "Áo sơ mi xanh nhạt", en: "Light blue shirt", category: "top" },
  { id: "navy-polo", vi: "Áo polo xanh navy", en: "Navy polo", category: "top" },
  { id: "sport-top", vi: "Áo thể thao xám", en: "Gray sport top", category: "top" },
  { id: "blue-jeans", vi: "Quần jean xanh", en: "Blue jeans", category: "bottom" },
  { id: "black-trousers", vi: "Quần tây đen", en: "Black dress pants", category: "bottom" },
  { id: "beige-chinos", vi: "Quần kaki be", en: "Beige chinos", category: "bottom" },
  { id: "black-shorts", vi: "Quần short đen", en: "Black shorts", category: "bottom" },
  { id: "sport-shorts", vi: "Quần short thể thao đen", en: "Black sport shorts", category: "bottom" },
  { id: "navy-blazer", vi: "Blazer xanh navy", en: "Navy blazer", category: "outerwear" },
  { id: "black-jacket", vi: "Áo khoác đen", en: "Black jacket", category: "outerwear" },
  { id: "white-sneakers", vi: "Giày sneaker trắng", en: "White sneakers", category: "shoes" },
  { id: "brown-loafers", vi: "Giày lười nâu", en: "Brown loafers", category: "shoes" },
];

const asPiece = (id: string, name: string, category: ClosetCategory) => toPiece({ id, name, category, color: "", createdAt: "", order: 0 });
/** The same piece in either language: the Vietnamese name decides. */
export const candidatePiece = ({ id, vi, category }: Candidate): Piece => asPiece(`gap-${id}`, vi, category);
/** A piece from a name typed by hand, or null when the name does not say what it is. */
export function pieceFromName(id: string, name: string): Piece | null {
  const category = guessCategory(name);
  return category ? asPiece(id, name, category) : null;
}

export type Suggestion = { candidate: Candidate; piece: Piece; worth: Worth };
const PER_CATEGORY = 2;
/** What a newly covered occasion counts for, in strong outfits. */
const OPENS_VALUE = 6;

const breathe = () => new Promise<void>((resolve) => setTimeout(resolve));

/**
 * The most helpful pieces first. Leaves out what the user owns already and the ids in `skip`.
 * Each piece takes a moment in a large closet, so the page gets a turn between them; `stopped`
 * ends the work early.
 */
export async function suggestPieces(owned: Piece[], skip: ReadonlySet<string>, stopped = () => false, count = 5): Promise<Suggestion[]> {
  if (!owned.length) return [];
  const read = worthReader(owned);
  const value = ({ worth }: Suggestion) => worth.strong + worth.opens.length * OPENS_VALUE;
  const ranked: Suggestion[] = [];
  for (const candidate of CANDIDATES) {
    const piece = candidatePiece(candidate);
    if (skip.has(piece.id) || twins(piece, owned).length) continue;
    await breathe();
    if (stopped()) return [];
    ranked.push({ candidate, piece, worth: read(piece) });
  }
  ranked.sort((a, b) => value(b) - value(a));
  const taken = new Map<ClosetCategory, number>();
  return ranked.filter((entry) => value(entry) > 0).filter(({ candidate: { category } }) => { const used = taken.get(category) ?? 0; taken.set(category, used + 1); return used < PER_CATEGORY; }).slice(0, count);
}

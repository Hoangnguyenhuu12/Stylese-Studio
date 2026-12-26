"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { saveShopNote, type ShopNote } from "@/lib/closet";
import { needPiece, pieceFromName, PLAN_NEEDS, suggestPieces, type Suggestion } from "@/lib/wardrobe/gaps";
import { lastDay, planNeeds } from "@/lib/wardrobe/planner";
import { canSearch, PRICE_LIMITS, readShopper, SHOP_GENDERS, type ShopGender, type Shopper } from "@/lib/wardrobe/shop-search";
import { CUTS, type Piece } from "@/lib/wardrobe/types";
import { localDate } from "@/lib/wardrobe/wear";
import { worthReader, type Worth } from "@/lib/wardrobe/worth";
import { useSavedAnswers } from "../../components/taste";
import { useClosetPieces } from "../closet-shell";
import { NEEDS } from "../outfits/gap-note";
import { CONTEXT_LABELS, type Language } from "../outfits/labels";
import { PieceGlyph } from "../outfits/piece-glyph";
import { UndoBar } from "../undo-bar";
import { CUT_LABELS, ShopFinds } from "./shop-finds";

type Row = Pick<ShopNote, "id" | "name" | "manual"> & { piece?: Piece | null; why: string; /** Only to look at: it is not on the list. */ passing?: boolean };

const GENDERS: Record<ShopGender, { vi: string; en: string }> = { women: { vi: "Đồ nữ", en: "Women's" }, men: { vi: "Đồ nam", en: "Men's" }, unisex: { vi: "Unisex", en: "Unisex" }, kid: { vi: "Đồ trẻ em", en: "Kids'" } };

/** What plans and the closet itself are missing, and what the user wrote down. */
export function ShopList({ language }: { language: Language }) {
  const vi = language === "vi";
  const { pieces, plans, shop } = useClosetPieces();
  const [text, setText] = useState("");
  const [last, setLast] = useState<ShopNote | null>(null);
  const [failed, setFailed] = useState(false);
  const [found, setFound] = useState<{ pieces: Piece[]; list: Suggestion[] } | null>(null);
  /** The line whose shop items are open. */
  const [searched, setSearched] = useState<string | null>(null);
  const saved = useSavedAnswers();
  /** Changes for this visit only; the profile stays as it is. */
  const [changed, setChanged] = useState<Shopper>({});
  const shopper = useMemo(() => ({ ...readShopper(saved), ...changed }), [saved, changed]);
  const settled = useMemo(() => new Set(shop.filter((note) => note.state !== "open").map((note) => note.id)), [shop]);

  // A few more than shown, so turning one down brings up the next without a new search.
  useEffect(() => {
    let stopped = false;
    void suggestPieces(pieces, new Set(), () => stopped, 15).then((list) => { if (!stopped) setFound({ pieces, list }); });
    return () => { stopped = true; };
  }, [pieces]);
  const manual = useMemo(() => {
    const read = worthReader(pieces);
    return shop.filter((note) => note.manual && note.state === "open").map((note) => { const piece = pieceFromName(note.id, note.name); return { note, piece, worth: piece && read(piece) }; });
  }, [shop, pieces]);

  const adds = (piece: Piece, { strong, opens }: Worth) => [
    strong > 0 && (piece.category === "shoes" ? (vi ? `Hợp với khoảng ${strong} bộ đẹp` : `Suits about ${strong} strong outfits`) : (vi ? `Thêm khoảng ${strong} bộ đẹp` : `Adds about ${strong} strong outfits`)),
    opens.length > 0 && `${vi ? "có đồ cho" : "covers"} ${opens.map((context) => CONTEXT_LABELS[context][language].toLocaleLowerCase()).join(", ")}`,
  ].filter(Boolean).join(", ");
  const women = shopper.gender === "women";
  const example = (piece: Piece) => vi ? `Ví dụ: ${piece.name}` : "";
  /** What the outfit page said is missing, passed along in the link. */
  const asked = useSearchParams().get("need");
  const missing = useMemo(() => PLAN_NEEDS.filter((need) => asked?.split(",").includes(need)).map((need) => ({ need, piece: needPiece(need, pieces, women) })), [asked, pieces, women])
    .map(({ need, piece }): Row => ({ id: `need-now-${need}`, name: NEEDS[need][language], piece, why: example(piece), passing: true }));
  const today = localDate();
  const trips = useMemo(() => plans.filter((plan) => lastDay(plan) >= today).sort((a, b) => a.startDate.localeCompare(b.startDate)).map((plan) => ({ plan, needs: planNeeds(plan, pieces).map((need) => ({ need, piece: needPiece(need, pieces, women) })) })), [plans, pieces, today, women])
    .map(({ plan, needs }) => ({ plan, rows: needs.map(({ need, piece }): Row => ({ id: `need-${plan.id}-${need}`, name: NEEDS[need][language], piece, why: example(piece) })).filter((row) => !settled.has(row.id)) }))
    .filter(({ rows }) => rows.length);
  const helpful = (found?.list ?? []).filter(({ piece }) => !settled.has(piece.id)).slice(0, 5).map(({ candidate, piece, worth }): Row => ({ id: piece.id, name: candidate[language], piece, why: adds(piece, worth) }));
  const mine = manual.map(({ note, piece, worth }): Row => ({ id: note.id, name: note.name, manual: true, piece, why: piece && worth ? adds(piece, worth) : "" }));
  const got = shop.filter((note) => note.state === "got").slice(0, 20);

  function store(note: ShopNote, done?: () => void) { saveShopNote(note).then(() => { setFailed(false); done?.(); }, () => setFailed(true)); }
  const mark = ({ id, name, manual: byHand }: Row | ShopNote, state: ShopNote["state"]) => { const note: ShopNote = { id, name, manual: byHand, state, createdAt: new Date().toISOString() }; store(note, () => setLast(state === "open" ? null : note)); };
  function add(event: React.FormEvent) {
    event.preventDefault();
    if (text.trim()) store({ id: crypto.randomUUID(), name: text.trim(), state: "open", manual: true, createdAt: new Date().toISOString() }, () => setText(""));
  }
  const list = (rows: Row[]) => <ul className="shop-list">{rows.map((row) => <li key={row.id}>
    {row.piece && <span className="look-tile"><PieceGlyph piece={row.piece} /></span>}
    <div><strong>{row.name}</strong>{row.why && <span>{row.why}</span>}</div>
    <div className="look-actions">{row.piece && canSearch(row.piece) && <button type="button" className="look-action is-main" aria-expanded={searched === row.id} aria-controls={searched === row.id ? `finds-${row.id}` : undefined} aria-label={`${vi ? "Tìm ở shop" : "Find in shops"}: ${row.name}`} onClick={() => setSearched(searched === row.id ? null : row.id)}>{searched === row.id ? (vi ? "Ẩn" : "Hide") : vi ? "Tìm ở shop" : "Find in shops"}</button>}{!row.passing && <><button type="button" className="look-action" aria-label={`${vi ? "Đã mua" : "Bought"}: ${row.name}`} onClick={() => mark(row, "got")}>{vi ? "Đã mua" : "Bought"}</button><button type="button" className="look-action" aria-label={`${vi ? "Không cần" : "Not for me"}: ${row.name}`} onClick={() => mark(row, "no")}>{vi ? "Không cần" : "Not for me"}</button></>}</div>
    {searched === row.id && row.piece && <ShopFinds id={`finds-${row.id}`} piece={row.piece} name={row.name} shopper={shopper} language={language} />}
  </li>)}</ul>;
  const group = (key: string, title: string, note: string, body: ReactNode) => <div className="shop-group" key={key}><h3>{title}</h3>{note && <p>{note}</p>}{body}</div>;

  return <section className="shop" aria-labelledby="list-heading">
    <div className="section-heading"><div><h2 id="list-heading">{vi ? "Danh sách cần mua" : "Shopping list"}</h2></div></div>
    {failed && <p className="form-error" role="alert">{vi ? "Chưa lưu được trên thiết bị. Hãy thử lại." : "Could not save on this device. Try again."}</p>}
    <form className="shop-add" onSubmit={add}><label>{vi ? "Tự ghi thêm" : "Add your own"}<input className="form-input" value={text} onChange={(e) => setText(e.target.value)} maxLength={80} placeholder={vi ? "Ví dụ: Quần tây xám" : "e.g. Gray dress pants"} /></label><button type="submit" className="glass-button">{vi ? "Thêm" : "Add"}</button></form>
    {[...missing, ...mine, ...trips.flatMap(({ rows }) => rows), ...helpful].some(({ piece }) => piece && canSearch(piece)) && <div className="shop-settings">
      <label>{vi ? "Tìm cho" : "Shop for"}<select className="form-input" value={shopper.gender ?? ""} onChange={(e) => setChanged({ ...changed, gender: SHOP_GENDERS.find((gender) => gender === e.target.value) })}><option value="">{vi ? "Tất cả người lớn" : "All adults"}</option>{SHOP_GENDERS.map((gender) => <option key={gender} value={gender}>{GENDERS[gender][language]}</option>)}</select></label>
      <label>{vi ? "Phom dáng" : "Fit"}<select className="form-input" value={shopper.cut ?? ""} onChange={(e) => setChanged({ ...changed, cut: CUTS.find((cut) => cut === e.target.value) })}><option value="">{vi ? "Phom nào cũng được" : "Any fit"}</option>{CUTS.map((cut) => <option key={cut} value={cut}>{CUT_LABELS[cut][language]}</option>)}</select></label>
      <label>{vi ? "Giá tối đa" : "Price limit"}<select className="form-input" value={shopper.priceMax ?? ""} onChange={(e) => setChanged({ ...changed, priceMax: Number(e.target.value) || undefined })}><option value="">{vi ? "Không giới hạn" : "No limit"}</option>{PRICE_LIMITS.map((limit) => <option key={limit} value={limit}>{limit.toLocaleString(vi ? "vi-VN" : "en-US")} ₫</option>)}</select></label>
      <p>{vi ? "Khi bạn bấm Tìm ở shop, Stylese chỉ gửi kiểu, màu, phom, độ ấm và độ trang trọng của món cần tìm, ba lựa chọn này và chiều cao, cân nặng trong hồ sơ để gợi ý size. Việc thử với tủ đồ diễn ra trên máy bạn; tên món, ảnh và tủ đồ không được gửi đi." : "When you press Find in shops, Stylese sends only the kind, color, fit, warmth and formality of the piece, these three choices, and the height and weight in your profile to suggest a size. Trying the items with your closet happens on this device; item names, photos and your closet are not sent."}</p>
    </div>}
    {missing.length > 0 && group("missing", vi ? "Tủ đang thiếu" : "Missing from your closet", vi ? "Cho dịp hoặc thời tiết bạn vừa chọn ở phần phối đồ." : "For the occasion or weather you just chose.", list(missing))}
    {mine.length > 0 && group("mine", vi ? "Bạn đã ghi" : "You wrote down", "", list(mine))}
    {trips.map(({ plan, rows }) => group(plan.id, `${vi ? "Cho kế hoạch" : "For"} ${plan.name}`, "", list(rows)))}
    {pieces.length > 0 && group("helpful", vi ? "Đáng thêm nhất" : "What would help most",
      vi ? "Stylese thử vài món cơ bản với tủ của bạn. Số bộ là ước tính theo màu, độ ấm và độ trang trọng." : "Stylese tries common basics with your closet. Counts are estimates from color, warmth and formality.",
      found?.pieces !== pieces && !helpful.length ? <p role="status">{vi ? "Đang tính…" : "Working it out…"}</p> : helpful.length ? list(helpful) : <p>{vi ? "Tủ của bạn đã đủ các món cơ bản." : "Your closet already covers the basics."}</p>)}
    {pieces.length === 0 && <p className="storage-note">{vi ? "Thêm đồ vào tủ để Stylese gợi ý món nên mua." : "Add clothes to your closet to get suggestions."} <Link href="/closet" className="inline-action">{vi ? "Đến tủ đồ" : "Go to your closet"}</Link></p>}
    {got.length > 0 && group("got", vi ? "Đã mua" : "Bought", "", <ul className="shop-list">{got.map((note) => <li key={note.id}><div><strong className="is-got">{note.name}</strong></div><div className="look-actions"><button type="button" className="look-action" aria-label={`${vi ? "Chưa mua" : "Not bought"}: ${note.name}`} onClick={() => mark(note, "open")}>{vi ? "Chưa mua" : "Not bought"}</button></div></li>)}</ul>)}
    <UndoBar message={last ? `${last.state === "got" ? (vi ? "Đã mua" : "Bought") : (vi ? "Đã bỏ khỏi danh sách" : "Off your list")}: ${last.name}` : ""} language={language} onUndo={() => { if (last) mark(last, "open"); }} onDone={() => setLast(null)}>{last?.state === "got" && <Link href="/closet" className="look-action">{vi ? "Thêm vào tủ đồ" : "Add to closet"}</Link>}</UndoBar>
  </section>;
}

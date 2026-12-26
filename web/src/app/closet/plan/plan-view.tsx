"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { savePlan, type Plan } from "@/lib/closet";
import { restoreLook } from "@/lib/wardrobe/edit";
import { addDays, essentials, lastDay, planIssues, planNeeds, swapDay } from "@/lib/wardrobe/planner";
import { coreKey, isWhole, slotPieces } from "@/lib/wardrobe/slots";
import type { Piece, Slots } from "@/lib/wardrobe/types";
import { ClosetImage } from "../closet-image";
import { useClosetPieces } from "../closet-shell";
import { NEEDS } from "../outfits/gap-note";
import { CONTEXT_LABELS, WEATHER_LABELS, type Label, type Language } from "../outfits/labels";
import { LookCard } from "../outfits/look-card";
import { LookEditor } from "../outfits/look-editor";
import { PieceGlyph } from "../outfits/piece-glyph";

const ESSENTIALS: Record<ReturnType<typeof essentials>[number]["id"], Label> = {
  underwear: { vi: "Đồ lót", en: "Underwear" }, socks: { vi: "Tất", en: "Socks" }, sleepwear: { vi: "Đồ ngủ", en: "Sleepwear" }, toiletries: { vi: "Đồ vệ sinh cá nhân", en: "Toiletries" }, charger: { vi: "Sạc điện thoại", en: "Phone charger" },
};

/** The outfits of one plan day by day, and for a trip the packing list. */
export function PlanView({ plan, language, onRemove }: { plan: Plan; language: Language; onRemove: () => void }) {
  const vi = language === "vi";
  const { pieces, photos, hidden } = useClosetPieces();
  const [editing, setEditing] = useState<{ index: number; slots: Slots } | null>(null);
  /** Outfits each day has already shown, so "Another outfit" does not go back and forth. */
  const [tried, setTried] = useState<Record<number, string[]>>({});
  const [stuck, setStuck] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const { days, weather, kind, laundry } = plan;
  const looks = days.map((day) => restoreLook(day.itemIds, pieces));
  const issues = useMemo(() => planIssues(days, pieces), [days, pieces]);
  const needs = useMemo(() => planNeeds({ days, weather }, pieces), [days, weather, pieces]);

  const date = (value: string, options: Intl.DateTimeFormatOptions) => new Date(`${value}T00:00:00`).toLocaleDateString(vi ? "vi-VN" : "en-US", options);
  const store = (change: Partial<Plan>) => { savePlan({ ...plan, ...change }).then(() => setFailed(false), () => setFailed(true)); };
  const setDay = (index: number, slots: Slots) => { store({ days: days.map((day, other) => other === index ? { ...day, itemIds: slotPieces(slots).map((piece) => piece.id) } : day) }); setStuck(null); };
  function swap(index: number) {
    const shown = [...(tried[index] ?? []), coreKey(looks[index].slots)];
    const next = swapDay(days, index, shown, pieces, { kind, weather, laundry, hidden: new Set(hidden.map((look) => look.id)) });
    if (!next) { setStuck(index); return; }
    setTried({ ...tried, [index]: shown.includes(coreKey(next)) ? [] : shown });
    setDay(index, next);
  }

  const packing = new Map<Piece, number>();
  for (const { slots } of looks) for (const piece of slotPieces(slots)) packing.set(piece, (packing.get(piece) ?? 0) + 1);
  const small = essentials(days.length);
  const packed = new Set(plan.packed);
  const total = packing.size + small.length;
  const done = [...packing.keys()].filter((piece) => packed.has(piece.id)).length + small.filter(({ id }) => packed.has(id)).length;
  const togglePacked = (id: string) => store({ packed: packed.has(id) ? plan.packed.filter((other) => other !== id) : [...plan.packed, id] });

  return <section aria-labelledby="plan-heading">
    <div className="section-heading"><div><h2 id="plan-heading">{plan.name}</h2><p>{date(plan.startDate, { day: "numeric", month: "long" })} – {date(lastDay(plan), { day: "numeric", month: "long" })} · {vi ? `${days.length} ngày` : `${days.length} ${days.length === 1 ? "day" : "days"}`} · {WEATHER_LABELS[weather][language]}</p></div><button type="button" className="glass-button" onClick={onRemove}>{vi ? "Xóa kế hoạch" : "Delete plan"}</button></div>
    {failed && <p className="form-error" role="alert">{vi ? "Chưa lưu được trên thiết bị. Hãy thử lại." : "Could not save on this device. Try again."}</p>}
    {(issues.repeats > 0 || issues.undressed > 0 || needs.length > 0) && <div className="gap-note">
      {issues.undressed > 0 && <p><strong>{vi ? `${issues.undressed} ngày chưa có bộ nào.` : `${issues.undressed} ${issues.undressed === 1 ? "day has" : "days have"} no outfit.`}</strong></p>}
      {issues.repeats > 0 && <p><strong>{vi ? `Có ${issues.repeats} ngày mặc lại bộ đã dùng.` : `${issues.repeats} ${issues.repeats === 1 ? "day repeats" : "days repeat"} an earlier outfit.`}</strong></p>}
      {needs.length > 0 && <><p>{vi ? "Tủ đồ còn thiếu cho kế hoạch này:" : "Your closet is missing for this plan:"}</p><ul>{needs.map((need) => <li key={need}>{NEEDS[need][language]}</li>)}</ul><Link href="/closet/shopping" className="inline-action">{vi ? "Xem danh sách cần mua" : "See the shopping list"}</Link></>}
    </div>}
    <ol className="outfit-grid plan-grid">{days.map((day, index) => {
      const { slots, missing } = looks[index];
      const label = `${date(addDays(plan.startDate, index), { weekday: "long", day: "numeric", month: "numeric" })} · ${CONTEXT_LABELS[day.context][language]}`;
      const button = <><button type="button" className="look-swap" onClick={() => swap(index)} aria-label={`${vi ? "Bộ khác" : "Another outfit"}: ${label}`}>{vi ? "Bộ khác" : "Another outfit"}</button>{stuck === index && <p role="status">{vi ? "Không còn bộ nào khác cho ngày này." : "There is no other outfit for this day."}</p>}</>;
      return <li key={index}>{isWhole(slots) || missing > 0
        ? <LookCard slots={slots} missing={missing} pieces={pieces} photos={photos} language={language} tag={label} swap={button} setting={{ context: day.context, weather }} onEdit={() => setEditing({ index, slots })} />
        : <article className="outfit-card glass-panel"><div className="outfit-text plan-empty"><p className="outfit-tag">{label}</p><h3>{vi ? "Chưa có bộ nào hợp" : "No outfit fits"}</h3><p>{vi ? "Thêm đồ vào tủ hoặc bỏ đánh dấu giặt, rồi thử lại." : "Add clothes or take some out of the wash, then try again."}</p>{button}</div></article>}</li>;
    })}</ol>
    {kind === "trip" && <section className="packing" aria-labelledby="packing-heading">
      <div className="section-heading"><div><h2 id="packing-heading">{vi ? "Xếp vali" : "Packing list"}</h2><p role="status">{vi ? `Đã xếp ${done}/${total}` : `${done} of ${total} packed`}</p></div></div>
      <ul className="packing-list">
        {[...packing].map(([piece, count]) => <li key={piece.id}><label><input type="checkbox" checked={packed.has(piece.id)} onChange={() => togglePacked(piece.id)} /><span className="look-tile"><ClosetImage {...photos.get(piece.id)} alt="" fallback={<PieceGlyph piece={piece} />} /></span><span>{piece.name}<small>{vi ? `Mặc ${count} ngày` : `Worn ${count} ${count === 1 ? "day" : "days"}`}</small></span></label></li>)}
        {small.map(({ id, count }) => <li key={id}><label><input type="checkbox" checked={packed.has(id)} onChange={() => togglePacked(id)} /><span>{ESSENTIALS[id][language]}{count && <small>{count} {vi ? (id === "socks" ? "đôi" : "cái") : id === "socks" ? (count === 1 ? "pair" : "pairs") : ""}</small>}</span></label></li>)}
      </ul>
    </section>}
    {editing && <LookEditor initial={editing.slots} pieces={pieces} photos={photos} context={days[editing.index].context} weather={weather} language={language} action={(slots) => <button type="button" className="glass-primary plan-use" disabled={!isWhole(slots)} onClick={() => { setDay(editing.index, slots); setEditing(null); }}>{vi ? "Dùng cho ngày này" : "Use for this day"}</button>} onClose={() => setEditing(null)} />}
  </section>;
}

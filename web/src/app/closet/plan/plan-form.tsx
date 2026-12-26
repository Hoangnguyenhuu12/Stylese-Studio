"use client";
import { useState } from "react";
import { savePlan, type Plan } from "@/lib/closet";
import { addDays, guessContexts, MAX_DAYS, planDays } from "@/lib/wardrobe/planner";
import { readSchedule } from "@/lib/wardrobe/schedule";
import { CONTEXTS, WEATHERS, type WardrobeContext, type Weather } from "@/lib/wardrobe/types";
import { localDate, recentWear } from "@/lib/wardrobe/wear";
import { useClosetPieces } from "../closet-shell";
import { LabelSelect } from "../outfits/label-select";
import { CONTEXT_LABELS, WEATHER_LABELS, type Language } from "../outfits/labels";

type Props = { language: Language; onSaved: (id: string) => void; onCancel?: () => void };

/** Asks where, when and what for, then picks an outfit for each day. */
export function PlanForm({ language, onSaved, onCancel }: Props) {
  const vi = language === "vi";
  const { pieces, wears, hidden } = useClosetPieces();
  const [kind, setKind] = useState<Plan["kind"]>("trip");
  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState(() => localDate());
  const [count, setCount] = useState(5);
  const [weather, setWeather] = useState<Weather>("hot");
  const [laundry, setLaundry] = useState(false);
  /** Days the user set by hand; the others follow the guess. */
  const [chosen, setChosen] = useState<Record<number, WardrobeContext>>({});
  const [story, setStory] = useState("");
  const [heard, setHeard] = useState("");
  const [error, setError] = useState("");
  const start = /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? startDate : localDate();
  const contexts = guessContexts(kind, start, count).map((guess, index) => chosen[index] ?? guess);
  const dayLabel = (index: number) => new Date(`${addDays(start, index)}T00:00:00`).toLocaleDateString(vi ? "vi-VN" : "en-US", { weekday: "long", day: "numeric", month: "numeric" });

  function readStory() {
    const found = readSchedule(story, { kind, start, today: localDate(), count });
    const named = Object.keys(found.days).length;
    const parts = [
      named > 0 && (vi ? `việc cho ${named} ngày` : `${named} ${named === 1 ? "day" : "days"}`),
      found.count && found.count !== count && (vi ? `kế hoạch dài ${found.count} ngày` : `plan of ${found.count} ${found.count === 1 ? "day" : "days"}`),
      found.weather && `${vi ? "thời tiết" : "weather"}: ${WEATHER_LABELS[found.weather][language]}`,
    ].filter(Boolean);
    if (found.count) setCount(found.count);
    if (found.weather) setWeather(found.weather);
    setChosen({ ...chosen, ...found.days });
    setHeard(parts.length
      ? (vi ? `Đã điền ${parts.join(", ")}. Bạn xem lại các ô nhé.` : `Filled in: ${parts.join(", ")}. Please check the fields.`)
      : (vi ? "Chưa đọc ra ngày và việc nào. Thử viết như “thứ 2 đi làm, thứ 7 đi đám cưới”." : "No days found. Try something like “Monday office, Saturday wedding”."));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const worn = kind === "week" ? recentWear(wears, localDate()) : undefined;
    const days = planDays(pieces, contexts, { kind, weather, laundry, worn, hidden: new Set(hidden.map((look) => look.id)) });
    if (days.every((day) => !day.itemIds.length)) { setError(vi ? "Tủ đồ chưa ghép được bộ nào. Kiểm tra xem áo và quần có đang được đánh dấu giặt không nhé." : "Your closet cannot make an outfit. Check whether your tops and bottoms are marked as in the wash."); return; }
    const fallback = kind === "trip" ? (vi ? "Chuyến đi" : "Trip") : (vi ? "Tuần này mặc gì" : "My week");
    const plan: Plan = { id: crypto.randomUUID(), kind, name: name.trim() || fallback, startDate: start, weather, laundry, days, packed: [], createdAt: new Date().toISOString() };
    try { await savePlan(plan); onSaved(plan.id); }
    catch { setError(vi ? "Chưa lưu được trên thiết bị. Hãy thử lại." : "Could not save on this device. Try again."); }
  }

  return <form className="glass-panel closet-form plan-form" aria-labelledby="plan-form-heading" onSubmit={save}>
    <div className="form-heading"><h2 id="plan-form-heading">{vi ? "Kế hoạch mới" : "New plan"}</h2></div>
    <div className="view-switch" role="group" aria-label={vi ? "Loại kế hoạch" : "Kind of plan"}>
      <button type="button" aria-pressed={kind === "trip"} onClick={() => setKind("trip")}>{vi ? "Chuyến đi" : "A trip"}</button>
      <button type="button" aria-pressed={kind === "week"} onClick={() => setKind("week")}>{vi ? "Những ngày ở nhà" : "Days at home"}</button>
    </div>
    <p className="plan-hint">{kind === "trip" ? (vi ? "Dùng lại nhiều món để vali gọn nhẹ." : "Reuses pieces so you pack light.") : (vi ? "Đổi món thường xuyên và tránh đồ bạn vừa mặc mấy hôm nay." : "Varies the pieces and avoids what you wore in the last few days.")}</p>
    <div className="form-grid">
      <label>{kind === "trip" ? (vi ? "Đi đâu (tùy chọn)" : "Where to (optional)") : (vi ? "Tên (tùy chọn)" : "Name (optional)")}<input className="form-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder={kind === "trip" ? (vi ? "Ví dụ: Đà Lạt" : "e.g. Da Lat") : ""} /></label>
      <label>{vi ? "Ngày bắt đầu" : "First day"}<input className="form-input" type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} /></label>
      <label>{vi ? "Số ngày" : "Number of days"}<select className="form-input" value={count} onChange={(e) => setCount(Number(e.target.value))}>{Array.from({ length: MAX_DAYS }, (_, index) => <option key={index} value={index + 1}>{index + 1}</option>)}</select></label>
      <LabelSelect label={vi ? "Thời tiết" : "Weather"} value={weather} values={WEATHERS} labels={WEATHER_LABELS} language={language} onChange={setWeather} />
      <label className="check-label"><input type="checkbox" checked={laundry} onChange={(e) => setLaundry(e.target.checked)} />{vi ? "Giặt được đồ trong những ngày này" : "I can do laundry in between"}</label>
    </div>
    <div className="situation-box">
      <label htmlFor="plan-story">{vi ? "Kể lịch của bạn (tùy chọn)" : "Describe your days (optional)"}</label>
      <div><input id="plan-story" className="form-input" value={story} maxLength={400} onChange={(e) => setStory(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); if (story.trim()) readStory(); } }} placeholder={vi ? "Ví dụ: Thứ 2 đến thứ 6 đi làm, thứ 7 đi đám cưới" : "e.g. Monday to Friday office, Saturday wedding"} /><button type="button" className="glass-button" disabled={!story.trim()} onClick={readStory}>{vi ? "Điền giúp tôi" : "Fill in the days"}</button></div>
      <p role="status">{heard}</p>
    </div>
    <fieldset className="plan-days"><legend>{vi ? "Mỗi ngày bạn làm gì?" : "What is each day for?"}</legend>
      {contexts.map((context, index) => <LabelSelect key={index} label={dayLabel(index)} value={context} values={CONTEXTS} labels={CONTEXT_LABELS} language={language} onChange={(value) => setChosen({ ...chosen, [index]: value })} />)}
    </fieldset>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="closet-actions"><button type="submit" className="glass-primary">{vi ? "Lập kế hoạch" : "Make the plan"}</button>{onCancel && <button type="button" className="glass-button" onClick={onCancel}>{vi ? "Hủy" : "Cancel"}</button>}</div>
  </form>;
}

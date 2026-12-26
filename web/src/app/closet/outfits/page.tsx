"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { categoryLabel, photoOf, useClosetState } from "@/lib/closet";
import { toPiece } from "@/lib/wardrobe/attributes";
import { buildLooks } from "@/lib/wardrobe/diversify";
import { findGap } from "@/lib/wardrobe/fit";
import { outfitGrid } from "@/lib/wardrobe/grid";
import { toIdeas } from "@/lib/wardrobe/ideas";
import { restoreLook } from "@/lib/wardrobe/edit";
import { CONTEXTS, WEATHERS, type LayerChoice, type MatchRequest, type Slots, type WardrobeContext, type Weather } from "@/lib/wardrobe/types";
import type { Situation } from "@/lib/wardrobe/situation";
import { localDate, recentWear } from "@/lib/wardrobe/wear";
import { usePreferences } from "../../components/preferences";
import { TasteNote, useTaste } from "../../components/taste";
import { ClosetImage } from "../closet-image";
import { ClosetTabs } from "../closet-tabs";
import { GapNote } from "./gap-note";
import { IdeaCard } from "./idea-card";
import { LabelSelect } from "./label-select";
import { CONTEXT_LABELS, LAYER_LABELS, WEATHER_LABELS, type Label } from "./labels";
import { blocksLayers } from "./look-board";
import { LookCard } from "./look-card";
import { LookEditor } from "./look-editor";
import { OutfitGridTable } from "./outfit-grid";
import { PieceGlyph } from "./piece-glyph";
import { SituationBox } from "./situation-box";
import { UndoHide, type HiddenNow } from "./undo-hide";

const TIERS: { title: Label; note: Label }[] = [
  { title: { vi: "Hợp nhất", en: "Strongest" }, note: { vi: "Màu sắc, thời tiết và độ trang trọng ăn khớp nhất trong tủ của bạn.", en: "The best match of color, weather and formality in your closet." } },
  { title: { vi: "Đáng thử", en: "Worth a try" }, note: { vi: "Có một điểm hơi lệch, cách mặc sẽ quyết định.", en: "One thing is slightly off. How you wear it decides." } },
  { title: { vi: "Phá cách", en: "Long shots" }, note: { vi: "Các món chưa thật ăn nhập, để bạn tham khảo thêm.", en: "The pieces pull in different directions." } },
];
/** Instead of the tiers when nothing in the closet really suits the request. */
const CLOSEST: { title: Label; note: Label } = { title: { vi: "Gần nhất trong tủ", en: "Closest you have" }, note: { vi: "Nếu cần mặc ngay, đây là những bộ gần với dịp và thời tiết này nhất.", en: "If you need something now, these come closest to the occasion and weather." } };
const VIEWS = { ideas: { vi: "Gợi ý", en: "Ideas" }, grid: { vi: "Bảng áo × quần", en: "Top × bottom" }, saved: { vi: "Đã lưu", en: "Saved" }, worn: { vi: "Đã mặc", en: "Worn" }, hidden: { vi: "Đã ẩn", en: "Hidden" } };
type View = keyof typeof VIEWS;
const LAYERS: LayerChoice[] = ["any", "none", "one", "two"];
const PAGE_SIZE = 24;

export default function OutfitsPage() {
  const { status, items, looks: savedLooks, wears, hidden } = useClosetState();
  const { language } = usePreferences();
  const vi = language === "vi";
  const [context, setContext] = useState<WardrobeContext>("cafe_hangout");
  const [weather, setWeather] = useState<Weather>("hot");
  const [layers, setLayers] = useState<LayerChoice>("any");
  const [chosen, setChosen] = useState<string[]>([]);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [view, setView] = useState<View>("ideas");
  const [editing, setEditing] = useState<Slots | null>(null);
  const [justHidden, setJustHidden] = useState<HiddenNow | null>(null);
  const today = localDate();
  const taste = useTaste();

  const pieces = useMemo(() => items.map(toPiece), [items]);
  const photos = useMemo(() => new Map(items.map((item) => [item.id, photoOf(item)])), [items]);
  // Items can be deleted in another tab while they are chosen here.
  const keep = useMemo(() => chosen.filter((id) => photos.has(id)), [chosen, photos]);
  const request = useMemo<MatchRequest>(() => ({ context, weather, layers, keep, worn: recentWear(wears, today), taste }), [context, weather, layers, keep, wears, today, taste]);
  const allLooks = useMemo(() => buildLooks(pieces, request), [pieces, request]);
  const ideas = useMemo(() => toIdeas(allLooks, pieces, request, new Set(hidden.map((look) => look.id))), [allLooks, pieces, request, hidden]);
  const grid = useMemo(() => view === "grid" ? outfitGrid(pieces, request, new Set(hidden.map((look) => look.id))) : null, [view, pieces, request, hidden]);
  const visible = ideas.reduce((sum, idea) => sum + idea.looks.length, 0);
  const gap = useMemo(() => findGap(allLooks, pieces, request), [allLooks, pieces, request]);
  const alike = visible - ideas.length;
  const skipped = allLooks.length - visible;
  const washing = pieces.filter((piece) => piece.inWash).length;
  const uncut = pieces.filter((piece) => blocksLayers(piece, photos.get(piece.id))).length;
  const canDress = pieces.some((piece) => piece.category === "dress") || (pieces.some((piece) => piece.category === "top") && pieces.some((piece) => piece.category === "bottom"));

  function change<T>(set: (value: T) => void, value: T) { set(value); setLimit(PAGE_SIZE); }
  const toggle = (id: string) => change(setChosen, keep.includes(id) ? keep.filter((other) => other !== id) : [...keep, id]);
  function applySituation(situation: Situation) {
    if (situation.context) setContext(situation.context);
    if (situation.weather) setWeather(situation.weather);
    // Not mentioned means no wish: leftovers from the last sentence would narrow the results unseen.
    setLayers(situation.layers ?? "any");
    change(setChosen, situation.keep);
  }
  const card = { pieces, photos, language };
  const dayName = (date: string) => date === today ? (vi ? "Hôm nay" : "Today") : new Date(`${date}T00:00:00`).toLocaleDateString(vi ? "vi-VN" : "en-US", { weekday: "long", day: "numeric", month: "numeric", year: "numeric" });
  const history = (view !== "worn" ? (view === "saved" ? savedLooks : hidden).map((look) => ({ key: look.id, itemIds: look.itemIds, tag: "" })) : wears.map((wear) => ({ key: wear.date, itemIds: wear.itemIds, tag: dayName(wear.date) }))).map((entry) => ({ ...entry, ...restoreLook(entry.itemIds, pieces) }));

  const heading = <><div className="workspace-heading"><div><h1>{vi ? "Phối đồ từ tủ của bạn" : "Outfits from your closet"}</h1><p>{vi ? "Chọn dịp và thời tiết, Stylese ghép những món bạn đang có." : "Pick an occasion and the weather, and Stylese combines what you own."}</p></div></div><ClosetTabs language={language} /></>;
  if (status !== "ready") return <main className="site-shell"><div className="workspace closet-workspace">{heading}{status === "loading" ? <p className="storage-note" role="status">{vi ? "Đang mở tủ đồ…" : "Opening your closet…"}</p> : <p className="form-error" role="alert">{vi ? "Trình duyệt không mở được nơi lưu tủ đồ. Đồ của bạn chưa bị xóa. Hãy tải lại trang." : "This browser could not open the closet storage. Nothing was deleted. Reload the page."}</p>}</div></main>;
  if (!canDress) return <main className="site-shell"><div className="workspace closet-workspace">{heading}<div className="empty-closet glass-panel"><div className="empty-mark" aria-hidden="true" /><h2>{vi ? "Cần thêm vài món để phối" : "Add a few more pieces"}</h2><p>{vi ? "Thêm ít nhất một áo và một quần hoặc chân váy, hay một chiếc váy liền." : "Add at least one top and one bottom, or a dress."}</p><Link className="glass-button" href="/closet">{vi ? "Đến tủ đồ" : "Go to your closet"}</Link></div></div></main>;

  return <main className="site-shell"><div className="workspace closet-workspace">{heading}
    <div className="view-switch" role="group" aria-label={vi ? "Xem" : "Show"}>{(Object.keys(VIEWS) as View[]).filter((value) => value !== "hidden" || hidden.length > 0 || view === "hidden").map((value) => <button key={value} type="button" aria-pressed={view === value} onClick={() => { setView(value); setJustHidden(null); }}>{VIEWS[value][language]}{value === "saved" && savedLooks.length > 0 && ` (${savedLooks.length})`}</button>)}</div>
    {view !== "ideas" && view !== "grid" ? (history.length ? <ul className="outfit-grid">{history.map((entry) => <li key={entry.key}><LookCard {...card} slots={entry.slots} missing={entry.missing} tag={entry.tag} onEdit={() => setEditing(entry.slots)} /></li>)}</ul> : <div className="folder-empty glass-panel"><p>{view === "hidden" ? (vi ? "Không còn bộ nào bị ẩn." : "No outfits are hidden.") : view === "saved" ? (vi ? "Chưa lưu bộ nào. Bấm Lưu ở một bộ đồ, bộ đó sẽ nằm ở đây." : "Nothing saved yet. Choose Save on an outfit to keep it here.") : (vi ? "Chưa ghi ngày nào. Bấm Mặc hôm nay ở một bộ đồ để bắt đầu." : "Nothing recorded yet. Choose Wear today on an outfit to start.")}</p></div>) : <>
    <SituationBox pieces={pieces} language={language} onRead={applySituation} />
    <div className="closet-search outfit-filters">
      <LabelSelect label={vi ? "Dịp" : "Occasion"} value={context} values={CONTEXTS} labels={CONTEXT_LABELS} language={language} onChange={(value) => change(setContext, value)} />
      <LabelSelect label={vi ? "Thời tiết" : "Weather"} value={weather} values={WEATHERS} labels={WEATHER_LABELS} language={language} onChange={(value) => change(setWeather, value)} />
      <LabelSelect label={vi ? "Lớp khoác" : "Layers"} value={layers} values={LAYERS} labels={LAYER_LABELS} language={language} onChange={(value) => change(setLayers, value)} />
    </div>
    <div className="keep-row" role="group" aria-labelledby="keep-heading">
      <div className="keep-heading"><h2 id="keep-heading">{vi ? "Phối quanh món" : "Build around"}</h2>{keep.length > 0 && <button type="button" className="remove-item" onClick={() => change(setChosen, [])}>{vi ? "Bỏ chọn" : "Clear"}</button>}</div>
      <div className="keep-strip">{pieces.map((piece) => <button key={piece.id} type="button" className="keep-item" aria-pressed={keep.includes(piece.id)} onClick={() => toggle(piece.id)}><span className="look-tile"><ClosetImage {...photos.get(piece.id)} alt="" fallback={<PieceGlyph piece={piece} />} /></span><span>{piece.name || categoryLabel(piece.category, language)}</span></button>)}</div>
    </div>
    {grid ? <>
      <div className="outfit-summary"><p role="status"><strong>{vi ? `${grid.rows.length} áo × ${grid.bottoms.length} quần hoặc chân váy` : `${grid.rows.length} ${grid.rows.length === 1 ? "top" : "tops"} × ${grid.bottoms.length} ${grid.bottoms.length === 1 ? "bottom" : "bottoms"}`}</strong></p><p>{vi ? "Món dễ phối nhất nằm ở góc trên bên trái. Bấm một ô để xem cả bộ, đổi món hoặc lưu lại. Bảng này không có váy liền." : "The easiest pieces to match are at the top left. Select a pair to see the whole outfit, change it or save it. Dresses are not in this table."}</p></div>
      {grid.rows.length ? <OutfitGridTable grid={grid} photos={photos} language={language} onOpen={setEditing} /> : <div className="folder-empty glass-panel"><p>{vi ? "Chưa có cặp áo và quần nào hợp điều kiện này. Bỏ bớt món đã chọn hoặc đổi bộ lọc nhé." : "No top and bottom fit these filters. Clear a chosen piece or change the filters."}</p></div>}
    </> : <>
    <div className="outfit-summary"><p role="status"><strong>{vi ? `${ideas.length} bộ đồ` : `${ideas.length} ${ideas.length === 1 ? "outfit" : "outfits"}`}</strong>{alike > 0 && (vi ? ` · gộp ${alike} bộ gần giống` : ` · ${alike} near-identical grouped in`)}{washing > 0 && (vi ? ` · bỏ qua ${washing} món đang giặt` : ` · ${washing} in the wash left out`)}{skipped > 0 && (vi ? ` · ${skipped} bộ đã ẩn` : ` · ${skipped} hidden`)}</p><p>{vi ? "Ghép theo luật màu, thời tiết và độ trang trọng. Độ ấm và độ trang trọng được đoán từ tên món; nếu sai, bạn sửa ở từng món trong tủ." : "Matched by rules for color, weather and formality. Warmth and formality are guessed from item names; correct them on each item if needed."}</p><TasteNote taste={taste} language={language} />{uncut > 0 && <p>{vi ? `${uncut} ảnh quần áo chưa tách nền, nên bộ có món đó xếp theo ô thay vì chồng lớp. ` : `${uncut} clothing ${uncut === 1 ? "photo still has its" : "photos still have their"} background, so outfits with them are shown side by side. `}<Link href="/closet" className="inline-action">{vi ? "Sửa món để tách nền" : "Edit an item to remove it"}</Link></p>}</div>
    {visible === 0 && <div className="folder-empty glass-panel"><p>{skipped > 0 ? (vi ? "Mọi bộ hợp điều kiện này đều đã ẩn. Bạn xem lại ở mục Đã ẩn." : "You have hidden every outfit that fits. They are under Hidden.") : keep.length ? (vi ? "Những món đã chọn chưa ghép được thành bộ. Bỏ bớt một món hoặc đổi điều kiện nhé." : "These pieces do not make an outfit. Remove one or change the filters.") : (vi ? "Chưa có bộ nào hợp điều kiện này. Thử dịp, thời tiết hoặc lớp khoác khác nhé." : "No outfit fits these filters. Try another occasion, weather or layer choice.")}</p></div>}
    {gap && <GapNote gap={gap} context={context} weather={weather} language={language} />}
    {(gap ? [0] : [0, 1, 2]).map((tier) => {
      const { title, note } = gap ? CLOSEST : TIERS[tier];
      const shown = ideas.slice(0, limit).filter((idea) => gap || idea.tier === tier);
      return shown.length > 0 && <div className="outfit-tier" key={tier}><h2>{title[language]}</h2><p>{note[language]}</p><ul className="outfit-grid">{shown.map((idea) => <li key={idea.key}><IdeaCard {...card} setting={{ context, weather }} idea={idea} onEdit={setEditing} onHidden={setJustHidden} /></li>)}</ul></div>;
    })}
    {ideas.length > limit && <button type="button" className="glass-button outfit-more" onClick={() => setLimit(limit + PAGE_SIZE)}>{vi ? `Xem thêm (còn ${ideas.length - limit})` : `Show more (${ideas.length - limit} left)`}</button>}
    </>}
    </>}
    <UndoHide hidden={justHidden} language={language} onDone={() => setJustHidden(null)} />
    {editing && <LookEditor initial={editing} pieces={pieces} photos={photos} context={context} weather={weather} language={language} onClose={() => setEditing(null)} />}
    <p className="outfit-credit">{vi ? "Bộ ghép đồ dựa trên “Every outfit you own” của Javier Recio, Systemized Flow." : "The outfit matcher is based on “Every outfit you own” by Javier Recio, Systemized Flow."} <a href="/third-party-notices.txt">{vi ? "Giấy phép" : "License"}</a></p>
  </div></main>;
}

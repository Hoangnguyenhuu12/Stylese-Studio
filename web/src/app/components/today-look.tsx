"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { photoOf, useClosetState } from "@/lib/closet";
import { toPiece } from "@/lib/wardrobe/attributes";
import { buildLooks } from "@/lib/wardrobe/diversify";
import { findGap } from "@/lib/wardrobe/fit";
import { toIdeas } from "@/lib/wardrobe/ideas";
import { restoreLook } from "@/lib/wardrobe/edit";
import { isWhole } from "@/lib/wardrobe/slots";
import { CONTEXTS, WEATHERS, type MatchRequest, type Slots, type WardrobeContext, type Weather } from "@/lib/wardrobe/types";
import { localDate, recentWear } from "@/lib/wardrobe/wear";
import { GapNote } from "../closet/outfits/gap-note";
import { IdeaCard } from "../closet/outfits/idea-card";
import { LabelSelect } from "../closet/outfits/label-select";
import { CONTEXT_LABELS, WEATHER_LABELS, type Language } from "../closet/outfits/labels";
import { LookCard } from "../closet/outfits/look-card";
import { LookEditor } from "../closet/outfits/look-editor";
import { UndoHide, type HiddenNow } from "../closet/outfits/undo-hide";

/** "What to wear today": the outfit marked for today, or a suggestion from the closet. */
export function TodayLook({ language }: { language: Language }) {
  const vi = language === "vi";
  const { status, items, wears, hidden } = useClosetState();
  const [context, setContext] = useState<WardrobeContext>("cafe_hangout");
  const [weather, setWeather] = useState<Weather>("hot");
  const [turn, setTurn] = useState(0);
  const [editing, setEditing] = useState<Slots | null>(null);
  const [justHidden, setJustHidden] = useState<HiddenNow | null>(null);
  const today = localDate();
  const pieces = useMemo(() => items.map(toPiece), [items]);
  const photos = useMemo(() => new Map(items.map((item) => [item.id, photoOf(item)])), [items]);
  const { ideas, gap } = useMemo(() => {
    const ids = new Set(hidden.map((look) => look.id));
    const request: MatchRequest = { context, weather, worn: recentWear(wears, today) };
    const looks = buildLooks(pieces, request);
    const all = toIdeas(looks, pieces, request, ids);
    // The best group that still has outfits left.
    return { ideas: all.filter((idea) => idea.tier === all[0].tier), gap: findGap(looks, pieces, request) };
  }, [pieces, context, weather, wears, hidden, today]);
  if (status !== "ready") return null;

  const log = wears.find((wear) => wear.date === today);
  const worn = log && restoreLook(log.itemIds, pieces);
  const showWorn = worn && isWhole(worn.slots);
  const idea = showWorn ? undefined : ideas[turn % ideas.length];
  return <section className="recent-section today-section" aria-labelledby="today-heading">
    <div className="section-heading"><div><h2 id="today-heading">{vi ? "Hôm nay mặc gì" : "What to wear today"}</h2></div><Link href="/closet/outfits" className="inline-action">{vi ? "Xem mọi bộ đồ" : "See every outfit"} ↗</Link></div>
    <div className="today-body">
      <div className="today-side">{showWorn
        ? <p>{vi ? "Bạn đã chọn bộ này cho hôm nay. Vài ngày tới Stylese sẽ ưu tiên những món khác." : "You picked this for today. Stylese will favor other pieces for the next few days."}</p>
        : <>
          {items.length > 0 && <div className="closet-search outfit-filters">
            <LabelSelect label={vi ? "Dịp" : "Occasion"} value={context} values={CONTEXTS} labels={CONTEXT_LABELS} language={language} onChange={(value) => { setContext(value); setTurn(0); }} />
            <LabelSelect label={vi ? "Thời tiết" : "Weather"} value={weather} values={WEATHERS} labels={WEATHER_LABELS} language={language} onChange={(value) => { setWeather(value); setTurn(0); }} />
          </div>}
          {gap && <GapNote gap={gap} context={context} weather={weather} language={language} />}
          {ideas.length > 1 && <button type="button" className="glass-button" onClick={() => setTurn((turn + 1) % ideas.length)}>{vi ? "Gợi ý khác" : "Another idea"}</button>}
          {!idea && <p>{vi ? "Tủ đồ chưa ghép được bộ nào cho lựa chọn này. Thêm áo, quần hoặc váy liền nhé." : "Your closet does not make an outfit for this yet. Add tops, bottoms or a dress."} <Link href="/closet" className="inline-action">{vi ? "Đến tủ đồ" : "Go to your closet"} ↗</Link></p>}
        </>}</div>
      {showWorn && <LookCard slots={worn.slots} pieces={pieces} photos={photos} language={language} missing={worn.missing} onEdit={() => setEditing(worn.slots)} />}
      {idea && <IdeaCard key={idea.key} idea={idea} pieces={pieces} photos={photos} language={language} onEdit={setEditing} onHidden={setJustHidden} />}
    </div>
    <UndoHide hidden={justHidden} language={language} onDone={() => setJustHidden(null)} />
    {editing && <LookEditor initial={editing} pieces={pieces} photos={photos} context={context} weather={weather} language={language} onClose={() => setEditing(null)} />}
  </section>;
}

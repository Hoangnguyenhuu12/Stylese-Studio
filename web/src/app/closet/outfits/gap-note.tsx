import Link from "next/link";
import type { Gap } from "@/lib/wardrobe/fit";
import type { PlanNeed } from "@/lib/wardrobe/planner";
import type { WardrobeContext, Weather } from "@/lib/wardrobe/types";
import { CONTEXT_LABELS, WEATHER_LABELS, type Label, type Language } from "./labels";

export const NEEDS: Record<PlanNeed, Label> = {
  shoes: { vi: "Một đôi giày", en: "A pair of shoes" },
  smartTop: { vi: "Áo sơ mi, polo hoặc áo kiểu", en: "A shirt, polo or blouse" },
  casualTop: { vi: "Áo thun", en: "A T-shirt" },
  formalBottom: { vi: "Quần tây, hoặc một chiếc váy dự tiệc", en: "Dress pants, or an evening dress" },
  smartBottom: { vi: "Quần kaki, quần tây hoặc chân váy", en: "Chinos, dress pants or a skirt" },
  casualBottom: { vi: "Quần jean hoặc quần short", en: "Jeans or shorts" },
  sportBottom: { vi: "Quần thể thao", en: "Sport shorts or leggings" },
  smartShoes: { vi: "Giày da, giày lười hoặc cao gót", en: "Leather shoes, loafers or heels" },
  layer: { vi: "Áo khoác hoặc áo nỉ", en: "A jacket or sweatshirt" },
  warmBottom: { vi: "Quần dày hơn, như jean hoặc nỉ", en: "Warmer trousers, such as jeans" },
};

/** Says plainly that nothing in the closet really suits the request, and what would help. */
export function GapNote({ gap, context, weather, language }: { gap: Gap; context: WardrobeContext; weather: Weather; language: Language }) {
  const vi = language === "vi";
  const wants = [gap.occasion && CONTEXT_LABELS[context][language], gap.cold && WEATHER_LABELS[weather][language]].filter(Boolean).join(" · ");
  return <div className="gap-note" role="status">
    <p><strong>{vi ? "Chưa có bộ nào thật hợp" : "Nothing really fits yet"}: {wants}</strong></p>
    {gap.needs.length > 0 ? <>
      <p>{vi ? "Tủ đồ còn thiếu:" : "Your closet is missing:"}</p>
      <ul>{gap.needs.map((need) => <li key={need}>{NEEDS[need][language]}</li>)}</ul>
      <Link href={`/closet/shopping?need=${gap.needs.join(",")}`} className="inline-action">{vi ? "Xem món hợp ở shop" : "See items in shops"}</Link>{" · "}<Link href="/closet" className="inline-action">{vi ? "Thêm món vào tủ" : "Add an item"}</Link>
    </> : <p>{vi ? "Thử bỏ bớt món đã chọn, đổi lớp khoác, hoặc xem lại những món đang giặt." : "Try removing a chosen piece, changing the layers, or checking what is in the wash."}</p>}
  </div>;
}

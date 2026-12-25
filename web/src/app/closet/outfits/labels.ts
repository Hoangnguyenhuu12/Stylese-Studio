import type { LayerChoice, WardrobeContext, Weather } from "@/lib/wardrobe/types";

export type Language = "vi" | "en";
export type Label = Record<Language, string>;
export const CONTEXT_LABELS: Record<WardrobeContext, Label> = {
  cafe_hangout: { vi: "Cafe / dạo phố", en: "Cafe / hanging out" }, office: { vi: "Đi làm", en: "Office" }, interview: { vi: "Phỏng vấn", en: "Interview" }, school: { vi: "Đi học", en: "School" }, date: { vi: "Hẹn hò", en: "Date" },
  party: { vi: "Tiệc", en: "Party" }, wedding: { vi: "Đám cưới", en: "Wedding" }, home_casual: { vi: "Ở nhà / thường ngày", en: "Home / everyday" }, travel: { vi: "Du lịch", en: "Travel" }, workout: { vi: "Tập luyện", en: "Workout" },
};
export const WEATHER_LABELS: Record<Weather, Label> = { hot: { vi: "Nóng", en: "Hot" }, mild: { vi: "Dễ chịu", en: "Mild" }, cool: { vi: "Se lạnh", en: "Cool" }, cold: { vi: "Lạnh", en: "Cold" }, rainy: { vi: "Mưa", en: "Rainy" } };
export const LAYER_LABELS: Record<LayerChoice, Label> = { any: { vi: "Tùy ý", en: "Any" }, none: { vi: "Không khoác", en: "No layer" }, one: { vi: "Một lớp khoác", en: "One layer" }, two: { vi: "Hai lớp khoác", en: "Two layers" } };

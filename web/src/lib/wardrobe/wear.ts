import type { WearLog } from "../closet-db";

/** Days after which something worn counts as fresh again. */
const MEMORY_DAYS = 7;

/** Local calendar date as "YYYY-MM-DD". */
export function localDate(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;

/**
 * How much each item should rest, for `MatchRequest.worn`: 1 when worn yesterday, falling to 0
 * after a week. Today does not count, so marking an outfit does not reshuffle the page.
 */
export function recentWear(wears: WearLog[], today: string): Record<string, number> {
  const worn: Record<string, number> = {};
  for (const { date, itemIds } of wears) {
    const ago = dayNumber(today) - dayNumber(date);
    if (!(ago >= 1 && ago <= MEMORY_DAYS)) continue;
    for (const id of itemIds) worn[id] = Math.max(worn[id] ?? 0, (MEMORY_DAYS + 1 - ago) / MEMORY_DAYS);
  }
  return worn;
}

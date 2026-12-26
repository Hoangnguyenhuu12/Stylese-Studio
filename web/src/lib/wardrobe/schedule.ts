/** Reads "thứ 2 đến thứ 6 đi làm, thứ 7 đi đám cưới" into what each day of a plan is for. Runs on this device, without AI. */
import type { Plan } from "../closet-db";
import { indexOf, read, type Words } from "./attributes";
import { addDays, MAX_DAYS } from "./planner";
import { readSituation } from "./situation";
import type { WardrobeContext, Weather } from "./types";

/** `days` maps a day's place in the plan, from 0, to its occasion. `count` is the plan length the text needs, if it says. */
export type Schedule = { days: Record<number, WardrobeContext>; count?: number; weather?: Weather };
type Setup = { kind: Plan["kind"]; start: string; today: string; count: number };
/** Some days named at one place in the text. */
type Marker = { start: number; end: number; days: number[]; /** Named by weekday only, so it may also mean a week later. */ loose?: boolean };

const WEEKDAYS: string[] = [
  "chủ nhật|cn|sunday|sun", "thứ hai|thứ 2|t2|monday|mon", "thứ ba|thứ 3|t3|tuesday|tue", "thứ tư|thứ 4|t4|wednesday|wed",
  "thứ năm|thứ 5|t5|thursday|thu", "thứ sáu|thứ 6|t6|friday|fri", "thứ bảy|thứ 7|t7|saturday|sat",
];
const RELATIVE: [offset: number, terms: string][] = [[0, "hôm nay|today"], [1, "ngày mai|mai|tomorrow"], [2, "ngày kia|=mốt"]];
const TO = ["đến", "den", "tới", "toi", "to", "through", "until"];
/** Words that may stand between days that share an occasion, as in "thứ 2, thứ 4 và thứ 6 đi làm". */
const LINKS = new Set(["và", "va", "với", "voi", "cùng", "cung", "từ", "tu", "cả", "ca", "and", "from", "on"]);
const NEXT_WEEK = ["tuần sau", "tuần tới", "next week"];

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;
const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
const slice = ({ words, plain }: Words, from: number, to?: number): Words => ({ words: words.slice(from, to), plain });
/** Length of the first of `terms` that starts exactly at `at`, or 0. Accents may be missing only when the whole text has none. */
function termAt(text: Words, at: number, terms: string): number {
  return terms.split("|").reduce((best, term) => {
    const length = term.split(" ").length;
    // English "thu" and "sun" must not swallow the unaccented "thu 2".
    if (term === "thu" && /^\d|^(hai|ba|tu|nam|sau|bay)$/.test(text.words[at + 1] ?? "")) return best;
    return length > best && indexOf(slice(text, at, at + length), term) === 0 ? length : best;
  }, 0);
}

function findMarkers(text: Words, { kind, start, today, count }: Setup): Marker[] {
  const from = dayNumber(start);
  const markers: Marker[] = [];
  for (let at = 0; at < text.words.length;) {
    const word = text.words[at];
    let end = 0, days: number[] = [], loose = false;
    const weekday = WEEKDAYS.findIndex((terms) => termAt(text, at, terms));
    const relative = RELATIVE.find(([, terms]) => termAt(text, at, terms));
    const calendar = /^dm(\d+)m(\d+)$/.exec(word);
    const isDay = termAt(text, at, "ngày|day") > 0;
    if (weekday >= 0) {
      end = at + termAt(text, at, WEEKDAYS[weekday]);
      const next = NEXT_WEEK.find((terms) => termAt(text, end, terms));
      if (next) {
        end += 2;
        const monday = dayNumber(today) + 7 - ((weekdayOf(today) + 6) % 7);
        days = [monday + ((weekday + 6) % 7) - from];
      } else { days = [(weekday - weekdayOf(start) + 7) % 7]; loose = true; }
    } else if (termAt(text, at, "cuối tuần|weekend")) {
      end = at + termAt(text, at, "cuối tuần|weekend");
      days = [6, 0].map((day) => (day - weekdayOf(start) + 7) % 7);
    } else if (termAt(text, at, "ngày cuối|last day")) {
      end = at + 2; days = [count - 1];
    } else if (termAt(text, at, "ngày đầu|first day")) {
      end = at + 2; days = [0];
    } else if (relative) {
      end = at + termAt(text, at, relative[1]);
      days = [dayNumber(today) + relative[0] - from];
    } else if (calendar) {
      end = at + 1;
      days = Array.from({ length: MAX_DAYS }, (_, index) => index).filter((index) => addDays(start, index).slice(5) === `${calendar[2].padStart(2, "0")}-${calendar[1].padStart(2, "0")}`);
    } else if (isDay && /^\d{1,2}$/.test(text.words[at + 1] ?? "")) {
      const number = Number(text.words[at + 1]);
      end = at + 2;
      // On a trip "ngày 2" is its second day; at home it is a date.
      days = kind === "trip" && number <= MAX_DAYS ? [number - 1] : Array.from({ length: MAX_DAYS }, (_, index) => index).filter((index) => Number(addDays(start, index).slice(8)) === number);
    }
    if (!end) { at += 1; continue; }
    const last = markers.at(-1);
    const joined = last && last.end === at - 1 && TO.includes(text.words[at - 1]) && last.days.length === 1 && days.length === 1;
    if (joined) {
      const [first] = last.days;
      const until = days[0] < first ? days[0] + 7 : days[0];
      last.days = Array.from({ length: until - first + 1 }, (_, index) => first + index);
      last.end = end;
    } else markers.push({ start: at, end, days, loose });
    at = end;
  }
  return markers;
}

/** Days and occasions named in a text, for a plan that starts on `start`. Days outside the longest plan are left out. */
export function readSchedule(value: string, setup: Setup): Schedule {
  const days: Schedule["days"] = {};
  const stated = Number(/(?<!\d)(\d{1,2})\s*(?:ngày|days?\b|ngay\b)/iu.exec(value.normalize("NFC"))?.[1]);
  const count = stated >= 1 && stated <= MAX_DAYS ? stated : undefined;
  const text = value.normalize("NFC").replace(/(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?/g, (_, day, month) => ` dm${Number(day)}m${Number(month)} `).replace(/[-–→]/g, " đến ");
  // Whether accents may be missing is decided by what the user typed, not by the "đến" put in above.
  const { plain } = read(value);
  let waiting: number[] = [];
  let previous: number | undefined;
  const fromMonday = (day: number) => (weekdayOf(setup.start) + 6 + day) % 7;
  /** After "Monday to Friday", "Saturday" is the one that follows, even when the plan starts on a Saturday. */
  function inOrder({ days: named, loose }: Marker): number[] {
    const later = loose && previous !== undefined && named[0] < previous && fromMonday(named[0]) > fromMonday(previous) && named.at(-1)! + 7 < MAX_DAYS;
    const placed = later ? named.map((day) => day + 7) : named;
    previous = placed.at(-1) ?? previous;
    return placed;
  }
  function assign(part: Words) {
    const markers = findMarkers(part, { ...setup, count: count ?? setup.count });
    const contextOf = (words: Words) => readSituation(words.words.join(" ")).context;
    // "thứ 2 đi làm thứ 7 đi cưới": the occasion follows its day, so cut before each day that starts a new one.
    const cut = markers.findIndex((marker, index) => index > 0 && contextOf(slice(part, markers[index - 1].end, marker.start)) && contextOf(slice(part, marker.end)));
    if (cut > 0) { assign(slice(part, 0, markers[cut].start)); assign(slice(part, markers[cut].start)); return; }
    waiting.push(...markers.flatMap(inOrder));
    const context = contextOf(part);
    if (!context) {
      // Days with nothing else said wait for the next part. "Thứ 3 nghỉ" says something we cannot read, so it ends there.
      const rest = part.words.filter((word, at) => !LINKS.has(word) && !markers.some(({ start, end }) => at >= start && at < end));
      if (rest.length) waiting = [];
      return;
    }
    for (const day of waiting) if (Number.isInteger(day) && day >= 0 && day < MAX_DAYS) days[day] = context;
    waiting = [];
  }
  for (const clause of text.split(/[,;.\n]|\s(?:còn|rồi|sau đó|then)\s/iu)) assign({ words: read(clause).words, plain });
  const last = Math.max(-1, ...Object.keys(days).map(Number));
  const needed = Math.max(count ?? 0, last + 1 > setup.count ? last + 1 : 0);
  return { days, count: needed || undefined, weather: readSituation(value).weather };
}

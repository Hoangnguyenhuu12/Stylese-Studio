import { describe, expect, it } from "vitest";
import { readSchedule } from "./schedule";

// 2026-12-28 is a Monday.
const week = { kind: "week", start: "2026-12-28", today: "2026-12-27", count: 7 } as const;
const trip = { ...week, kind: "trip", count: 5 } as const;
const days = (text: string, setup: Parameters<typeof readSchedule>[1] = week) => readSchedule(text, setup).days;
const office = (...at: number[]) => Object.fromEntries(at.map((day) => [day, "office"]));

describe("readSchedule", () => {
  it.each([
    ["Thứ 2 đến thứ 6 đi làm, thứ 7 đi đám cưới, chủ nhật ở nhà", { ...office(0, 1, 2, 3, 4), 5: "wedding", 6: "home_casual" }],
    ["thu 2 den thu 6 di lam, thu 7 di dam cuoi, chu nhat o nha", { ...office(0, 1, 2, 3, 4), 5: "wedding", 6: "home_casual" }],
    ["T2-T4 đi làm; T5 phỏng vấn", { ...office(0, 1, 2), 3: "interview" }],
    ["thứ hai, thứ tư và thứ sáu đi làm", office(0, 2, 4)],
    ["đi làm thứ 2, đi tiệc thứ 7", { 0: "office", 5: "party" }],
    ["thứ 2 đi làm thứ 7 đi cafe", { 0: "office", 5: "cafe_hangout" }],
    ["ngày mai đi làm, cuối tuần du lịch", { 0: "office", 5: "travel", 6: "travel" }],
    ["Monday to Wednesday office, Saturday wedding", { ...office(0, 1, 2), 5: "wedding" }],
    ["ngày 31 tiệc tất niên", { 3: "party" }],
    ["2/1 đi đám cưới", { 5: "wedding" }],
    ["thứ 2 tuần sau phỏng vấn", { 0: "interview" }],
  ])("%s", (text, expected) => expect(days(text)).toEqual(expected));

  it("counts the days of a trip", () => {
    expect(readSchedule("Đi 4 ngày, ngày 1 đi biển, ngày 3 dự tiệc, ngày cuối đi cafe, trời nóng", trip)).toEqual({ days: { 0: "travel", 2: "party", 3: "cafe_hangout" }, count: 4, weather: "hot" });
  });

  it("makes the plan longer when a later day is named, never beyond two weeks", () => {
    expect(readSchedule("chủ nhật đi cưới", { ...week, count: 3 })).toMatchObject({ days: { 6: "wedding" }, count: 7 });
    expect(readSchedule("hôm nay đi làm", week)).toEqual({ days: {}, count: undefined, weather: undefined });
    expect(readSchedule("đi 40 ngày", trip).count).toBeUndefined();
  });

  it("goes past Sunday when the plan starts mid-week", () => {
    expect(days("thứ 6 đến thứ 2 đi làm", { ...week, start: "2026-12-31" })).toEqual(office(1, 2, 3, 4));
  });

  it("keeps days in the order they are told when the plan starts on a Saturday", () => {
    const saturday = { ...week, start: "2026-12-26", today: "2026-12-26" };
    expect(readSchedule("Thứ 2 đến thứ 6 đi làm, thứ 7 đi đám cưới", saturday)).toMatchObject({ days: { ...office(2, 3, 4, 5, 6), 7: "wedding" }, count: 8 });
    expect(days("thứ 7 đi tiệc, thứ 2 đi làm", saturday)).toEqual({ 0: "party", 2: "office" });
    expect(days("thứ 7 đi tiệc, thứ 2 đi làm")).toEqual({ 5: "party", 0: "office" });
  });

  it("does not guess days without an occasion or an occasion without a day", () => {
    expect(days("thứ 2 rảnh")).toEqual({});
    expect(days("đi làm")).toEqual({});
    expect(days("thứ 3 không đi làm")).toEqual({});
    expect(days("thứ 3 nghỉ, thứ 4 đi làm")).toEqual(office(2));
  });
});

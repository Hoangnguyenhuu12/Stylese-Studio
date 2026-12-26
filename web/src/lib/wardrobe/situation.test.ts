import { describe, expect, it } from "vitest";
import { toPiece } from "./attributes";
import { readSituation } from "./situation";

const read = (text: string) => { const { context, weather } = readSituation(text); return [context, weather]; };
const piece = (id: string, name: string) => toPiece({ id, name, category: "top", color: "", createdAt: "" } as never);

describe("readSituation", () => {
  it.each([
    ["Tối mai đi đám cưới, trời se lạnh", "wedding", "cool"],
    ["toi mai di dam cuoi, troi se lanh", "wedding", "cool"],
    ["ăn tiệc cưới bạn thân", "wedding", undefined],
    ["Sinh nhật bạn, trời nóng", "party", "hot"],
    ["mai phỏng vấn ở công ty mới", "interview", undefined],
    ["đi làm, trời mưa to", "office", "rainy"],
    ["Đi cafe với bạn gái, 18 độ", "cafe_hangout", "cool"],
    ["đi học 35 độ", "school", "hot"],
    ["chạy bộ buổi sáng, mát mẻ", "workout", "mild"],
    ["Du lịch Đà Lạt rét lắm", "travel", "cold"],
    ["Dinner date, chilly evening", "date", "cool"],
  ])("%s", (text, context, weather) => expect(read(text)).toEqual([context, weather]));

  it("does not mix up words that differ only in their accents", () => {
    expect(read("cuoi tuan di mua sam")).toEqual(["cafe_hangout", undefined]);
    expect(read("cuối tuần rửa mặt")).toEqual([undefined, undefined]);
    expect(read("áo hợp với tôi")).toEqual([undefined, undefined]);
  });

  it("ignores air conditioning and what is denied", () => {
    expect(read("đi làm ngồi máy lạnh")).toEqual(["office", undefined]);
    expect(read("trời không mưa, hơi lạnh")).toEqual([undefined, "cool"]);
    expect(read("không đi làm, ở nhà")).toEqual(["home_casual", undefined]);
  });

  it("lets rain win over the temperature", () => expect(read("mưa phùn 30 độ")[1]).toBe("rainy"));

  it("reads layers", () => {
    expect(readSituation("không cần áo khoác").layers).toBe("none");
    expect(readSituation("mặc thêm áo khoác").layers).toBe("one");
    expect(readSituation("đi chơi").layers).toBeUndefined();
  });

  it("finds closet items named in full, the longest name first", () => {
    const closet = [piece("a", "Áo sơ mi trắng"), piece("b", "sơ mi trắng"), piece("c", "Áo polo"), piece("d", "Đen")];
    expect(readSituation("đi làm với áo sơ mi trắng, giày đen", closet).keep).toEqual(["a"]);
  });

  it("says nothing when nothing is said", () => {
    expect(readSituation("")).toEqual({ context: undefined, weather: undefined, layers: undefined, keep: [] });
    expect(readSituation("mặc gì đẹp nhỉ")).toEqual({ context: undefined, weather: undefined, layers: undefined, keep: [] });
  });
});

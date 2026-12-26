import { describe, expect, it } from "vitest";
import { pinterestFrame, readPinterestLink } from "./pinterest";

describe("reading a Pinterest link", () => {
  it.each([
    ["https://www.pinterest.com/pin/1234567890/"],
    ["  https://vn.pinterest.com/pin/1234567890/?utm_source=x#y "],
    ["pinterest.co.uk/pin/1234567890"],
    ["https://www.pinterest.com/pin/ao-linen-trang--1234567890/"],
    ["https://www.pinterest.com/pin/1234567890/sent/?sender=1"],
  ])("finds the pin in %s", (text) => expect(readPinterestLink(text)).toEqual({ kind: "pin", url: "https://www.pinterest.com/pin/1234567890/" }));

  it("finds a board, also one with a Vietnamese name or an open section", () => {
    expect(readPinterestLink("https://vn.pinterest.com/someone/summer-looks/?x=1")).toEqual({ kind: "board", url: "https://www.pinterest.com/someone/summer-looks/" });
    expect(readPinterestLink("https://www.pinterest.com/someone/summer-looks/shoes/")).toEqual({ kind: "board", url: "https://www.pinterest.com/someone/summer-looks/" });
    expect(readPinterestLink("https://www.pinterest.com/someone/đồ-hè/")).toEqual({ kind: "board", url: "https://www.pinterest.com/someone/%C4%91%E1%BB%93-h%C3%A8/" });
  });

  it("says why a link cannot be shown", () => {
    expect(readPinterestLink("https://pin.it/abc123")).toBe("short");
    for (const text of ["https://www.pinterest.com/", "https://www.pinterest.com/someone/", "https://www.pinterest.com/someone/_saved/", "https://www.pinterest.com/search/pins/?q=ao", "https://www.pinterest.com/pin/abc/"]) expect(readPinterestLink(text)).toBe("unsupported");
    for (const text of ["", "áo sơ mi", "https://example.com/pin/123/", "https://pinterest.com.evil.example/pin/123/", "https://notpinterest.com/pin/123/", "javascript:alert(1)"]) expect(readPinterestLink(text)).toBe("other");
  });

  it("does not let a link add markup to the frame", () => {
    const link = readPinterestLink(`https://www.pinterest.com/some'one/a"onx=1&b<i>/`);
    if (typeof link === "string") throw new Error(link);
    const page = pinterestFrame(link);
    expect(page).not.toContain("some'one");
    expect(page).not.toContain('a"onx');
    expect(page).not.toContain("<i>");
  });
});

/**
 * Records what the original matcher answers, so tests can prove the TypeScript port gives the same.
 * It runs the original functions from third_party/, unchanged. Rerun only if that file changes:
 *   node scripts/matcher-golden.mjs
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

const root = new URL("../../", import.meta.url);
const source = readFileSync(new URL("third_party/every-outfit-you-own/index.html", root), "utf8").split(/\r?\n/);
const line = (start) => {
  const index = source.findIndex((text) => text.startsWith(start));
  if (index < 0) throw new Error(`Not found in the original: ${start}`);
  return index;
};
const code = [
  ...source.slice(line("const $=i=>"), line("function shuffle()")),
  ...source.slice(line("const TIERS="), line("let wallSig")),
  "const form=()=>FORM;",
  "globalThis.api={S,SAMPLE,combos,everyLook,kind,gold,hood,isShort,OCC,WX};",
].join("\n");
const sandbox = createContext({ document: { getElementById: () => null, addEventListener() {} }, FORM: null });
runInContext(code, sandbox);
const { S, SAMPLE, combos, everyLook, kind, gold, hood, isShort, OCC, WX } = sandbox.api;

function randomizer(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const NAMES = {
  top: ["Tee", "Oxford shirt", "Sweater", "Hoodie", "Tank"],
  bottom: ["Jeans", "Chino", "Shorts", "Skirt", "Trousers"],
  full: ["Dress"],
  layer: ["Jacket", "Coat", "Blazer"],
  shoes: ["Sneakers", "Loafers", "Boots"],
  extra: ["Black watch", "Brown watch", "Gold necklace", "Silver chain", "Signet ring", "Thin ring", "Leather belt", "Bracelet", "Gold cuff", "Shades", "Cap", "Tote", "Scarf"],
};
function randomCloset(seed, sizes) {
  const random = randomizer(seed);
  const whole = (low, high) => low + Math.floor(random() * (high - low + 1));
  return Object.entries(sizes).flatMap(([cat, count]) => Array.from({ length: count }, (_, n) => {
    const name = NAMES[cat][whole(0, NAMES[cat].length - 1)];
    return {
      id: `r${seed}-${cat}-${n}`, name, cat, color: "", hex: "#" + whole(0, 0xffffff).toString(16).padStart(6, "0"),
      warmth: whole(1, 3), dress: whole(1, 4), open: cat === "top" && random() < 0.3, wash: random() < 0.08,
      ar: name === "Shorts" ? 1 : 0.6, file: "img/x.webp",
    };
  }));
}

const CATEGORY = { full: "dress", layer: "outerwear", extra: "accessory" };
const toPiece = (item) => ({
  id: item.id, name: item.name, category: CATEGORY[item.cat] ?? item.cat, hex: item.hex, warmth: item.warmth, formality: item.dress,
  open: item.open, short: isShort(item), hooded: hood(item), takesBelt: /jean|chino/i.test(item.name), rainShy: false,
  kind: kind(item), gold: gold(item), inWash: item.wash,
});
const describe = (looks) => looks.map((look) => `${look.pieces.join()} ${look.s.toFixed(6)} ${look.tier ?? ""}`);
const digest = (rows) => createHash("sha256").update(rows.join("\n")).digest("hex").slice(0, 16);

const closets = [
  SAMPLE,
  randomCloset(1, { top: 5, bottom: 4, full: 2, layer: 3, shoes: 3, extra: 9 }),
  randomCloset(2, { top: 8, bottom: 5, full: 1, layer: 2, shoes: 4, extra: 12 }),
  randomCloset(3, { top: 6, bottom: 3, full: 3, layer: 4, shoes: 0, extra: 0 }),
  randomCloset(4, { top: 18, bottom: 12, full: 2, layer: 4, shoes: 4, extra: 10 }),
];
const cases = [];
function record(closet, occ, wx, { keep = [], worn = {}, layers = "any" } = {}) {
  S.items = closets[closet];
  S.keep = keep;
  S.hidden = {};
  const raw = describe(combos(occ, wx, worn, keep));
  // The wall takes no wear counts.
  S.lay = { any: "any", none: "no", two: "two" }[layers];
  sandbox.FORM = { occ, wx };
  const wall = Object.keys(worn).length ? null : describe(everyLook());
  cases.push({ closet, occ, wx, ...(keep.length && { keep }), ...(Object.keys(worn).length && { worn }), ...(layers !== "any" && { layers }), count: raw.length, first: raw[0] ?? null, raw: digest(raw), ...(wall && { wall: digest(wall) }) });
}
closets.forEach((items, closet) => {
  for (const occ of Object.keys(OCC)) for (const wx of Object.keys(WX)) record(closet, occ, wx);
  for (const wx of ["mild", "cold"]) {
    for (const cat of ["top", "bottom", "full", "layer", "shoes", "extra"]) {
      const own = items.filter((item) => item.cat === cat);
      if (own.length) record(closet, "work", wx, { keep: [own[own.length - 1].id] });
    }
    const washed = items.find((item) => item.wash);
    if (washed) record(closet, "everyday", wx, { keep: [washed.id] });
    record(closet, "date", wx, { keep: [items.find((item) => item.cat === "top").id, items.find((item) => item.cat === "layer").id] });
    record(closet, "everyday", wx, { worn: Object.fromEntries(items.filter((_, n) => n % 3 === 0).map((item, n) => [item.id, 1 + (n % 3)])) });
    record(closet, "everyday", wx, { layers: "none" });
    record(closet, "everyday", wx, { layers: "two" });
  }
});

const golden = {
  occasions: Object.fromEntries(Object.entries(OCC).map(([id, [, formality]]) => [id, formality])),
  closets: closets.map((items) => items.map(toPiece)),
  cases,
};
const target = new URL("../src/lib/wardrobe/__fixtures__/golden.json", import.meta.url);
writeFileSync(target, `{"occasions":${JSON.stringify(golden.occasions)},\n"closets":[\n${golden.closets.map((c) => JSON.stringify(c)).join(",\n")}\n],\n"cases":[\n${cases.map((c) => JSON.stringify(c)).join(",\n")}\n]}\n`);
console.log(`${cases.length} cases, largest ${Math.max(...cases.map((c) => c.count))} outfits`);

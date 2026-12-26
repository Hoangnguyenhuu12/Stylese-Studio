export type PinterestLink = { kind: "pin" | "board"; url: string };
export type LinkProblem = "short" | "unsupported" | "other";

const HOST = /^(?:[a-z]{2,3}\.)?pinterest\.(?:com|[a-z]{2}|com?\.[a-z]{2})$/;
/** First path parts that are pages of Pinterest itself, not people. */
const PAGES = new Set(["about", "business", "categories", "explore", "ideas", "login", "search", "settings", "shopping", "today", "topics", "videos"]);

/** Read a pasted link. The address is rebuilt, so only a pin number or a board path is kept. */
export function readPinterestLink(text: string): PinterestLink | LinkProblem {
  const value = text.trim();
  let link: URL;
  try { link = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`); } catch { return "other"; }
  if (link.hostname === "pin.it") return "short";
  if (!HOST.test(link.hostname)) return "other";
  const [first, second] = link.pathname.split("/").filter(Boolean);
  if (first === "pin") {
    const id = second?.match(/^(?:.*--)?(\d+)$/)?.[1];
    return id ? { kind: "pin", url: `https://www.pinterest.com/pin/${id}/` } : "unsupported";
  }
  // Tabs of a profile start with an underscore, such as /name/_saved/.
  if (!first || !second || first.startsWith("_") || second.startsWith("_") || PAGES.has(first)) return "unsupported";
  return { kind: "board", url: `https://www.pinterest.com/${first}/${second}/` };
}

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (mark) => `&#${mark.charCodeAt(0)};`);

/**
 * The page for a sandboxed frame. Pinterest's script runs in there and not in the app,
 * where it could read the closet kept in this browser. The frame reports its height,
 * or 0 when Pinterest showed nothing.
 */
export function pinterestFrame({ kind, url }: PinterestLink): string {
  const options = kind === "pin" ? 'data-pin-do="embedPin"' : 'data-pin-do="embedBoard" data-pin-scale-height="520" data-pin-scale-width="150"';
  return `<!doctype html><meta charset="utf-8"><base target="_blank"><style>body{margin:0}#box{display:flow-root;text-align:center}#box>a[data-pin-do]{visibility:hidden}</style>
<div id="box"><a ${options} href="${escapeHtml(url)}"></a></div>
<script>
const box = document.getElementById("box"), tell = (height) => parent.postMessage({ pinterestHeight: height }, "*");
// Pinterest's pins are 236, 345 or 600 pixels wide.
const pin = box.querySelector('[data-pin-do="embedPin"]');
if (pin && innerWidth >= 345) pin.dataset.pinWidth = innerWidth >= 600 ? "large" : "medium";
// Pinterest replaces the link, then fills in what it put there. Off screen, browsers put that off,
// so only a link that is still there counts as a failure.
const waiting = () => box.querySelector(":scope > a[data-pin-do]");
new ResizeObserver(() => { const height = Math.ceil(box.getBoundingClientRect().height); if (!waiting() && height) tell(height); }).observe(box);
setTimeout(() => { if (waiting()) tell(0); }, 20000);
</script>
<script async src="https://assets.pinterest.com/js/pinit.js" onerror="tell(0)"></script>`;
}

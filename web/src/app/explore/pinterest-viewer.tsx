"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { pinterestFrame, readPinterestLink, type LinkProblem, type PinterestLink } from "@/lib/pinterest";

const problems: Record<LinkProblem, { vi: string; en: string }> = {
  short: { vi: "Link rút gọn pin.it chưa xem được ở đây. Hãy mở link đó trong trình duyệt rồi sao chép địa chỉ đầy đủ.", en: "Short pin.it links do not work here. Open it in a browser, then copy the full address." },
  unsupported: { vi: "Hãy dán link của một ảnh hoặc một bảng Pinterest.", en: "Paste the link of a single pin or a board." },
  other: { vi: "Đây không phải link Pinterest.", en: "That is not a Pinterest link." },
};

/** Shows a pin or a board from a pasted link. For looking only: nothing is saved or read from it. */
export function PinterestViewer({ language }: { language: "vi" | "en" }) {
  const vi = language === "vi";
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<LinkProblem | null>(null);
  const [link, setLink] = useState<PinterestLink | null>(null);
  const [attempt, setAttempt] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  const show = (event: FormEvent) => {
    event.preventDefault();
    const read = readPinterestLink(text);
    if (typeof read === "string") { setProblem(read); setLink(null); input.current?.focus(); return; }
    setProblem(null); setLink(read); setAttempt((count) => count + 1);
  };
  const close = () => { setLink(null); setText(""); input.current?.focus(); };

  return <section className="pinterest-viewer" aria-labelledby="pinterest-heading">
    <h2 id="pinterest-heading">{vi ? "Xem từ Pinterest" : "View from Pinterest"}</h2>
    <form onSubmit={show} noValidate>
      <label htmlFor="pinterest-link">{vi ? "Link ảnh hoặc bảng Pinterest công khai" : "Link of a public pin or board"}</label>
      <div className="pinterest-row">
        <input ref={input} id="pinterest-link" className="form-input" type="url" inputMode="url" autoComplete="off" placeholder="https://www.pinterest.com/pin/…" value={text} aria-invalid={problem !== null} aria-describedby="pinterest-note pinterest-problem" onChange={(event) => { setText(event.target.value); setProblem(null); }} />
        <button type="submit" className="glass-button" disabled={!text.trim()}>{vi ? "Xem" : "Show"}</button>
      </div>
      <p id="pinterest-problem" className="form-error" role="status">{problem && problems[problem][language]}</p>
      <p id="pinterest-note" className="uploader-note">{vi ? "Chỉ để xem, không lưu lại. Khi bạn bấm Xem, trình duyệt sẽ tải nội dung từ Pinterest. Muốn phối đồ theo ảnh nào, hãy thêm ảnh đó vào bảng cảm hứng ở trên." : "For viewing only, nothing is saved. Pressing Show loads content from Pinterest. To match outfits to a picture, add it to your board above."}</p>
    </form>
    {link && <PinterestFrame key={attempt} link={link} vi={vi} onClose={close} />}
  </section>;
}

function PinterestFrame({ link, vi, onClose }: { link: PinterestLink; vi: boolean; onClose: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  /** Undefined while loading, 0 when Pinterest showed nothing. */
  const [height, setHeight] = useState<number>();
  useEffect(() => {
    const listen = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow) return;
      const value: unknown = event.data?.pinterestHeight;
      if (typeof value === "number" && value >= 0) setHeight(Math.min(value, 2000));
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, []);
  // Browsers hold back a frame that is off screen, and on a phone the result starts below the fold.
  useEffect(() => { panel.current?.scrollIntoView({ block: "nearest" }); }, [height]);
  const name = link.kind === "pin" ? (vi ? "Ảnh từ Pinterest" : "Pin from Pinterest") : (vi ? "Bảng từ Pinterest" : "Board from Pinterest");

  return <div ref={panel} className="pinterest-result">
    <p role="status">{height === undefined ? (vi ? "Đang tải từ Pinterest…" : "Loading from Pinterest…") : height === 0 ? (vi ? "Pinterest không hiện được nội dung này. Có thể link đã bị xóa, bảng ở chế độ bí mật, hoặc trình duyệt đang chặn Pinterest." : "Pinterest could not show this. It may be deleted or secret, or your browser may be blocking Pinterest.") : name}</p>
    {/* No allow-same-origin: the frame must not reach the closet stored in this browser. */}
    {height !== 0 && <iframe ref={frame} title={name} sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer" srcDoc={pinterestFrame(link)} style={{ height: height ?? 320 }} />}
    <div className="look-actions">
      <a className="look-action" href={link.url} target="_blank" rel="noopener noreferrer">{vi ? "Mở trên Pinterest" : "Open on Pinterest"}</a>
      <button type="button" className="look-action" onClick={onClose}>{vi ? "Đóng" : "Close"}</button>
    </div>
  </div>;
}

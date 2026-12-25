"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { photoOf, removeRatings, saveRating, useClosetState } from "@/lib/closet";
import { toPiece } from "@/lib/wardrobe/attributes";
import { buildRatingSet, cleanRater, ratingId, ratingsToCsv, ratingsToJson, SET_SIZE, situations, type Sample } from "@/lib/wardrobe/rating";
import { slotPieces } from "@/lib/wardrobe/slots";
import { CONTEXTS, WEATHERS, type WardrobeContext, type Weather } from "@/lib/wardrobe/types";
import { localDate } from "@/lib/wardrobe/wear";
import { usePreferences } from "../../components/preferences";
import { ClosetTabs } from "../closet-tabs";
import { LabelSelect } from "../outfits/label-select";
import { CONTEXT_LABELS, WEATHER_LABELS } from "../outfits/labels";
import { LookBoard } from "../outfits/look-board";

const ALL_CONTEXTS = ["all", ...CONTEXTS] as const, ALL_WEATHERS = ["all", ...WEATHERS] as const;
const CONTEXT_CHOICES = { all: { vi: "Tất cả các dịp", en: "All occasions" }, ...CONTEXT_LABELS };
const WEATHER_CHOICES = { all: { vi: "Mọi thời tiết", en: "All weather" }, ...WEATHER_LABELS };

/** `position` is the outfit on screen; the length of `set` means the end. `path` is what "Back" returns to. */
type Session = { rater: string; set: Sample[]; position: number; path: number[] };

function download(content: string, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export default function RatePage() {
  const { status, items, ratings } = useClosetState();
  const { language } = usePreferences();
  const vi = language === "vi";
  const [typedName, setTypedName] = useState<string>();
  const [context, setContext] = useState<WardrobeContext | "all">("all");
  const [weather, setWeather] = useState<Weather | "all">("all");
  const [preparing, setPreparing] = useState<string>();
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState("");
  const saving = useRef(false);
  const progress = useRef<HTMLDivElement>(null);
  const question = useRef<HTMLHeadingElement>(null);

  const pieces = useMemo(() => items.map(toPiece), [items]);
  const photos = useMemo(() => new Map(items.map((item) => [item.id, photoOf(item)])), [items]);
  const answers = useMemo(() => new Map(ratings.map((rating) => [rating.id, rating.wear])), [ratings]);
  const raters = useMemo(() => {
    const totals = new Map<string, { wear: number; total: number }>();
    for (const { rater, wear } of ratings) {
      const entry = totals.get(rater) ?? { wear: 0, total: 0 };
      totals.set(rater, { wear: entry.wear + Number(wear), total: entry.total + 1 });
    }
    return [...totals];
  }, [ratings]);
  const name = typedName ?? ratings.at(-1)?.rater ?? "";
  const canDress = pieces.some((piece) => piece.category === "dress") || (pieces.some((piece) => piece.category === "top") && pieces.some((piece) => piece.category === "bottom"));

  const answerOf = useCallback((rater: string, sample: Sample) => answers.get(ratingId(rater, sample)), [answers]);
  /** The first outfit from `from` on without an answer, or the end. `just` was answered a moment ago. */
  const nextOpen = useCallback(({ set, rater }: Session, from: number, just?: number) => {
    const found = set.findIndex((sample, index) => index >= from && index !== just && answerOf(rater, sample) === undefined);
    return found < 0 ? set.length : found;
  }, [answerOf]);

  async function begin(event: React.FormEvent) {
    event.preventDefault();
    const rater = cleanRater(name);
    if (!rater || preparing !== undefined) return;
    setError("");
    setPreparing("");
    try {
      const list = situations(context, weather);
      const set = await buildRatingSet(pieces, list, SET_SIZE, async (done) => {
        setPreparing(`${Math.round((done / list.length) * 100)}%`);
        await new Promise((resolve) => setTimeout(resolve));
      });
      if (set.length) {
        const fresh: Session = { rater, set, position: 0, path: [] };
        setSession({ ...fresh, position: nextOpen(fresh, 0) });
        requestAnimationFrame(() => {
          question.current?.focus({ preventScroll: true });
          // Picture and buttons fit on one screen from here.
          progress.current?.scrollIntoView({ block: "start" });
        });
      } else setError(vi ? "Tủ đồ chưa ghép được bộ nào cho lựa chọn này. Thử dịp hoặc thời tiết khác nhé." : "Your closet makes no outfit for this choice. Try another occasion or weather.");
    } catch { setError(vi ? "Chưa chuẩn bị được danh sách. Hãy thử lại." : "Could not prepare the list. Try again."); }
    setPreparing(undefined);
  }

  const sample = session?.set[session.position];
  const move = useCallback((from: Session, just?: number) => {
    setSession({ ...from, position: nextOpen(from, from.position + 1, just), path: [...from.path, from.position] });
  }, [nextOpen]);
  const answer = useCallback(async (wear: boolean) => {
    if (!session || !sample || saving.current) return;
    saving.current = true;
    setError("");
    try {
      await saveRating({ ...sample, id: ratingId(session.rater, sample), rater: session.rater, wear, createdAt: new Date().toISOString() });
      move(session, session.position);
    } catch { setError(vi ? "Chưa lưu được câu trả lời này. Hãy bấm lại." : "This answer was not saved. Choose it again."); }
    saving.current = false;
  }, [session, sample, move, vi]);
  const back = useCallback(() => {
    if (saving.current || !session?.path.length) return;
    setSession({ ...session, position: session.path.at(-1)!, path: session.path.slice(0, -1) });
  }, [session]);

  // Arrow keys judge outfits while one is on screen.
  useEffect(() => {
    if (!sample) return;
    const press = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || (event.target instanceof Element && event.target.closest("input,select,textarea,dialog"))) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "Backspace") return;
      event.preventDefault();
      if (event.key === "Backspace") back();
      else void answer(event.key === "ArrowRight");
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [sample, answer, back]);

  function save(kind: "json" | "csv") {
    const file = `stylese-ratings-${localDate()}.${kind}`;
    if (kind === "json") download(ratingsToJson(ratings), "application/json", file);
    else download(ratingsToCsv(ratings), "text/csv;charset=utf-8", file);
  }
  async function clear(rater: string, total: number) {
    if (!window.confirm(vi ? `Xóa ${total} lượt chấm của “${rater}”? Không khôi phục được, nên hãy xuất file trước nếu cần.` : `Delete ${total} ratings by “${rater}”? This cannot be undone, so export them first if you need them.`)) return;
    try { await removeRatings(rater); setError(""); } catch { setError(vi ? "Chưa xóa được. Hãy thử lại." : "Could not delete them. Try again."); }
  }

  const heading = <><div className="workspace-heading"><div><h1>{vi ? "Chấm bộ đồ" : "Rate outfits"}</h1><p>{vi ? "Xem từng bộ và cho biết bạn có mặc hay không. Kết quả dùng để chỉnh cách phối đồ sau này." : "Look at one outfit at a time and say if you would wear it. The answers will help tune the matcher later."}</p></div></div><ClosetTabs language={language} /></>;
  const problem = error && <p className="form-error" role="alert">{error}</p>;
  if (status !== "ready") return <main className="site-shell"><div className="workspace closet-workspace">{heading}{status === "loading" ? <p className="storage-note" role="status">{vi ? "Đang mở tủ đồ…" : "Opening your closet…"}</p> : <p className="form-error" role="alert">{vi ? "Trình duyệt không mở được nơi lưu tủ đồ. Đồ của bạn chưa bị xóa. Hãy tải lại trang." : "This browser could not open the closet storage. Nothing was deleted. Reload the page."}</p>}</div></main>;

  const results = ratings.length > 0 && <div className="rate-results"><h2>{vi ? "Kết quả" : "Results"}</h2>
    <ul>{raters.map(([rater, { wear, total }]) => <li key={rater}><span><strong>{rater}</strong> {vi ? `đã chấm ${total} bộ: ${wear} mặc, ${total - wear} không mặc` : `rated ${total}: ${wear} yes, ${total - wear} no`}</span><button type="button" className="remove-item" onClick={() => clear(rater, total)} aria-label={vi ? `Xóa lượt chấm của ${rater}` : `Delete ratings by ${rater}`}>{vi ? "Xóa" : "Delete"}</button></li>)}</ul>
    <div className="closet-actions"><button type="button" className="glass-button" onClick={() => save("json")}>{vi ? "Xuất JSON" : "Export JSON"}</button><button type="button" className="glass-button" onClick={() => save("csv")}>{vi ? "Xuất CSV" : "Export CSV"}</button></div>
    <p className="rate-note">{vi ? "JSON giữ đủ thông tin để chỉnh cách phối. CSV để mở bằng Excel hoặc Google Sheets. File có tên người chấm và tên món đồ, không có ảnh." : "JSON keeps everything needed for tuning. CSV opens in Excel or Google Sheets. The files contain rater and item names, but no photos."}</p>
  </div>;

  if (session) {
    const answered = session.set.filter((entry) => answerOf(session.rater, entry) !== undefined).length;
    const given = sample && answerOf(session.rater, sample);
    const left = session.set.length - answered;
    return <main className="site-shell"><div className="workspace closet-workspace">{heading}
      <div className="rate-progress" ref={progress}><p role="status">{session.rater} · {vi ? `đã chấm ${answered}/${session.set.length} bộ` : `${answered} of ${session.set.length} rated`}</p><progress max={session.set.length} value={answered} aria-label={vi ? "Tiến độ" : "Progress"} /></div>
      {sample ? <div className="rate-card glass-panel">
        <LookBoard slots={sample.slots} photos={photos} />
        <div className="rate-side">
          <p className="rate-situation" aria-live="polite">{CONTEXT_LABELS[sample.context][language]} · {vi ? "Trời" : "Weather:"} {WEATHER_LABELS[sample.weather][language].toLocaleLowerCase()}</p>
          <h2 ref={question} tabIndex={-1}>{vi ? "Bạn có mặc bộ này không?" : "Would you wear this?"}</h2>
          <ul>{slotPieces(sample.slots).map((piece) => <li key={piece.id}>{piece.name}</li>)}</ul>
          <div className="rate-answers"><button type="button" className="glass-button" aria-pressed={given === false} onClick={() => answer(false)}>{vi ? "Không mặc" : "No"} <span aria-hidden="true">←</span></button><button type="button" className="glass-button" aria-pressed={given === true} onClick={() => answer(true)}>{vi ? "Mặc" : "Yes"} <span aria-hidden="true">→</span></button></div>
          <div className="look-actions"><button type="button" className="look-action" disabled={!session.path.length} onClick={back}>{vi ? "Quay lại" : "Back"}</button><button type="button" className="look-action" onClick={() => move(session)}>{vi ? "Bỏ qua" : "Skip"}</button><button type="button" className="look-action" onClick={() => setSession(null)}>{vi ? "Dừng" : "Stop"}</button></div>
          {problem}
          <p className="rate-note">{vi ? "Mỗi câu trả lời được lưu ngay. Trên máy tính, bấm phím ← hoặc → để chấm, Backspace để quay lại." : "Each answer is saved right away. On a computer, press ← or → to answer and Backspace to go back."}</p>
        </div>
      </div> : <div className="folder-empty glass-panel" role="status"><p>{left ? (vi ? `Đã xem hết. Còn ${left} bộ bạn bỏ qua.` : `That was the last one. You skipped ${left}.`) : (vi ? `Xong cả ${session.set.length} bộ. Cảm ơn ${session.rater}!` : `All ${session.set.length} rated. Thank you, ${session.rater}!`)}</p><div className="closet-actions">{left > 0 && <button type="button" className="glass-primary" onClick={() => setSession({ ...session, position: nextOpen(session, 0) })}>{vi ? "Chấm các bộ bỏ qua" : "Rate the skipped ones"}</button>}{session.path.length > 0 && <button type="button" className="glass-button" onClick={back}>{vi ? "Quay lại bộ trước" : "Back to the last one"}</button>}<button type="button" className="glass-button" onClick={() => setSession(null)}>{vi ? "Người khác chấm" : "Another person"}</button></div></div>}
      {!sample && results}
    </div></main>;
  }

  return <main className="site-shell"><div className="workspace closet-workspace">{heading}
    {canDress ? <form className="glass-panel closet-form" onSubmit={begin} aria-label={vi ? "Bắt đầu chấm" : "Start rating"}>
      <div className="form-heading"><h2>{vi ? "Bắt đầu chấm" : "Start rating"}</h2><p>{vi ? `Stylese chọn tối đa ${SET_SIZE} bộ, có cả bộ hợp lẫn bộ chưa hợp. Hai người chấm trên cùng tủ đồ sẽ gặp cùng danh sách. Điểm của máy được giấu để bạn chấm khách quan.` : `Stylese picks up to ${SET_SIZE} outfits, good and weak ones alike. Two people rating the same closet get the same list. The matcher's own score stays hidden so it does not sway you.`}</p></div>
      <div className="form-grid">
        <label>{vi ? "Người chấm (tên hoặc biệt danh)" : "Rater (name or nickname)"}<input className="form-input" value={name} onChange={(event) => setTypedName(event.target.value)} maxLength={40} required autoComplete="off" /></label>
        <LabelSelect label={vi ? "Dịp" : "Occasion"} value={context} values={ALL_CONTEXTS} labels={CONTEXT_CHOICES} language={language} onChange={setContext} />
        <LabelSelect label={vi ? "Thời tiết" : "Weather"} value={weather} values={ALL_WEATHERS} labels={WEATHER_CHOICES} language={language} onChange={setWeather} />
      </div>
      {problem}
      <div className="closet-actions"><button className="glass-primary" type="submit" disabled={preparing !== undefined}>{preparing !== undefined ? `${vi ? "Đang chọn bộ đồ" : "Choosing outfits"} ${preparing}` : raters.some(([rater]) => rater === cleanRater(name)) ? (vi ? "Chấm tiếp" : "Continue") : (vi ? "Bắt đầu" : "Start")}</button></div>
    </form> : <div className="empty-closet glass-panel"><div className="empty-mark" aria-hidden="true" /><h2>{vi ? "Cần thêm vài món để chấm" : "Add a few more pieces"}</h2><p>{vi ? "Thêm ít nhất một áo và một quần hoặc chân váy, hay một chiếc váy liền. Khoảng 30 món thì kết quả đáng tin hơn." : "Add at least one top and one bottom, or a dress. Around 30 items give more useful results."}</p><Link className="glass-button" href="/closet">{vi ? "Đến tủ đồ" : "Go to your closet"}</Link></div>}
    {!canDress && problem}
    {results}
  </div></main>;
}

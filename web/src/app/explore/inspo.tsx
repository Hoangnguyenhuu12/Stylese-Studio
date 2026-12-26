"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { addPin, isStorageFull, removePin, restorePin, useClosetState, type RemovedPin } from "@/lib/closet";
import { isPhotoFile } from "@/lib/photo-details";
import { readPins, type NewPin } from "@/lib/pin-image";
import { samePicture } from "@/lib/pins";
import { ClosetImage } from "../closet/closet-image";
import { CutDialog, type FoundPin } from "./cut-dialog";
import { PinDialog } from "./pin-dialog";

const carriesFiles = (event: DragEvent) => Boolean(event.dataTransfer?.types.includes("Files"));

/** Pictures the user likes, kept on this device. A screenshot of a board is cut into its pictures. */
export function Inspo({ language }: { language: "vi" | "en" }) {
  const vi = language === "vi";
  const { status, pins } = useClosetState();
  const [message, setMessage] = useState<{ text: string; failed?: boolean }>({ text: "" });
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [found, setFound] = useState<{ pins: FoundPin[]; wholes: NewPin[] } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [removed, setRemoved] = useState<RemovedPin | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const opened = pins.findIndex((pin) => pin.id === openId);
  const blocked = busy || status !== "ready" || found !== null || opened >= 0;

  /** Store pictures; copies of saved ones are skipped unless the user picked them by hand. */
  const store = useCallback(async (list: NewPin[], unreadable = 0, picked = false) => {
    setBusy(true);
    const marks = picked ? [] : pins.map((pin) => pin.mark);
    let added = 0, copies = 0, problem = "";
    for (const pin of list) {
      if (marks.some((mark) => samePicture(mark, pin.mark))) { copies++; continue; }
      try { await addPin(pin.blob, pin.ratio, pin.mark); marks.push(pin.mark); added++; }
      catch (cause) { problem = isStorageFull(cause) ? (vi ? "Thiết bị đã hết chỗ lưu." : "This device is out of storage.") : (vi ? "Có ảnh chưa lưu được. Hãy thử lại." : "Some pictures could not be saved. Try again."); break; }
    }
    setMessage({ failed: Boolean(problem || unreadable), text: [
      added && (vi ? `Đã thêm ${added} ảnh.` : `Added ${added} ${added === 1 ? "picture" : "pictures"}.`),
      copies && (vi ? `Bỏ qua ${copies} ảnh đã có.` : `Skipped ${copies} already saved.`),
      unreadable && (vi ? `${unreadable} ảnh không đọc được. Hãy dùng ảnh JPEG hoặc PNG, tối đa 40 MB.` : `${unreadable} could not be read. Use a JPEG or PNG up to 40 MB.`),
      problem,
    ].filter(Boolean).join(" ") });
    setBusy(false);
  }, [pins, vi]);

  const add = useCallback(async (files: File[]) => {
    const photos = files.filter(isPhotoFile);
    if (!photos.length) { if (files.length) setMessage({ failed: true, text: vi ? "Tệp này không phải ảnh." : "That file is not a picture." }); return; }
    setBusy(true);
    const single: NewPin[] = [], wholes: NewPin[] = [], cuts: FoundPin[] = [];
    let unreadable = 0;
    for (const [index, file] of photos.entries()) {
      setMessage({ text: vi ? `Đang đọc ảnh ${index + 1}/${photos.length}…` : `Reading picture ${index + 1} of ${photos.length}…` });
      try {
        const { whole, pins: inside } = await readPins(file);
        if (!inside.length) { single.push(whole); continue; }
        wholes.push(whole);
        for (const pin of inside) {
          // Screenshots of one board overlap. A whole picture beats the same one cut off.
          const twin = cuts.findIndex((other) => samePicture(other.mark, pin.mark));
          const entry = { ...pin, saved: pins.some((other) => samePicture(other.mark, pin.mark)) };
          if (twin < 0) cuts.push(entry);
          else if (cuts[twin].cut && !pin.cut) cuts[twin] = entry;
        }
      } catch { unreadable++; }
    }
    await store(single, unreadable);
    if (cuts.length) setFound({ pins: cuts, wholes });
  }, [pins, store, vi]);

  // Pictures can be dropped or pasted anywhere on the page.
  useEffect(() => {
    const over = (event: DragEvent) => { if (carriesFiles(event)) { event.preventDefault(); setDragging(!blocked); } };
    const leave = (event: DragEvent) => { if (!event.relatedTarget) setDragging(false); };
    const drop = (event: DragEvent) => {
      setDragging(false);
      if (!carriesFiles(event)) return;
      event.preventDefault();
      if (!blocked) void add([...event.dataTransfer!.files]);
    };
    const paste = (event: ClipboardEvent) => {
      if (blocked || (event.target instanceof Element && event.target.closest("input,textarea"))) return;
      const files = [...(event.clipboardData?.files ?? [])];
      if (files.length) void add(files);
      else if (/^https?:/.test(event.clipboardData?.getData("text/plain") ?? "")) setMessage({ failed: true, text: vi ? "Bạn vừa dán một đường link. Để xem link Pinterest, hãy dán vào ô bên dưới. Để thêm vào bảng, hãy sao chép chính bức ảnh hoặc chụp màn hình rồi dán." : "That was a link. To view a Pinterest link, paste it in the box below. To add to your board, copy the picture itself or paste a screenshot." });
    };
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    window.addEventListener("paste", paste);
    return () => { window.removeEventListener("dragover", over); window.removeEventListener("dragleave", leave); window.removeEventListener("drop", drop); window.removeEventListener("paste", paste); };
  }, [add, blocked, vi]);

  const failed = () => setMessage({ failed: true, text: vi ? "Chưa thực hiện được trên thiết bị này. Hãy thử lại." : "That did not work on this device. Try again." });
  const remove = (id: string) => { removePin(id).then((entry) => { if (entry) setRemoved(entry); }, failed); };
  const undo = (entry: RemovedPin) => { restorePin(entry).then(() => { setRemoved(null); picker.current?.focus(); }, failed); };
  const label = (index: number) => vi ? `Ảnh cảm hứng ${index + 1}` : `Inspiration picture ${index + 1}`;

  return <><section className={dragging ? "uploader inspo is-dragging" : "uploader inspo"} aria-labelledby="inspo-heading">
    <h2 id="inspo-heading">{vi ? "Bảng cảm hứng của bạn" : "Your inspiration board"}</h2>
    <div className="uploader-drop">
      <p>{dragging ? (vi ? "Thả ảnh ra để thêm vào bảng" : "Drop to add to your board") : (vi ? "Thêm ảnh bộ đồ bạn thích, hoặc ảnh chụp màn hình bảng Pinterest để tự cắt thành từng ảnh. Kéo thả hay dán (Ctrl+V) đều được. Ảnh chỉ lưu trên thiết bị này." : "Add pictures of outfits you like, or a screenshot of your Pinterest board to cut it into separate pictures. You can also drop or paste (Ctrl+V). Pictures stay on this device.")}</p>
      <label className="glass-button uploader-pick">{vi ? "Chọn ảnh" : "Choose pictures"}<input ref={picker} type="file" accept="image/*" multiple disabled={blocked} onChange={(event) => { void add([...(event.target.files ?? [])]); event.target.value = ""; }} /></label>
    </div>
    <p className={message.failed ? "form-error" : "uploader-note"} role="status">{message.text}</p>
    {status === "error" && <p className="form-error" role="alert">{vi ? "Trình duyệt không mở được nơi lưu ảnh. Hãy tắt chế độ ẩn danh rồi thử lại." : "The browser could not open its storage. Leave private browsing and try again."}</p>}
    {pins.length > 0 && <ul className="pin-board">{pins.map((pin, index) => <li key={pin.id}>
      <button type="button" aria-haspopup="dialog" onClick={() => setOpenId(pin.id)} style={{ aspectRatio: pin.ratio }}>
        <ClosetImage imageId={pin.imageId} alt={label(index)} fallback="" />
        {pin.itemIds.length > 0 && <span className="pin-tag">{vi ? "Đã có bộ" : "Outfit linked"}</span>}
      </button>
    </li>)}</ul>}
    {removed && <div className="undo-hide" role="status"><div className="undo-bar" key={removed.pin.id}>
      <span>{vi ? "Đã xóa một ảnh cảm hứng" : "Inspiration picture deleted"}</span>
      <button type="button" className="look-action" autoFocus onClick={() => undo(removed)}>{vi ? "Hoàn tác" : "Undo"}</button>
      <button type="button" className="look-action" onClick={() => setRemoved(null)}>{vi ? "Đóng" : "Dismiss"}</button>
    </div></div>}
  </section>
  {found && <CutDialog {...found} language={language} onAdd={(list) => { void store(list, 0, true); }} onClose={() => setFound(null)} />}
  {opened >= 0 && <PinDialog key={openId} pin={pins[opened]} label={label(opened)} language={language} onRemove={() => remove(pins[opened].id)} onClose={() => setOpenId(null)} />}
  </>;
}

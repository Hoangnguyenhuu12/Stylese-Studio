"use client";
import { useRef, useState } from "react";
import { exportCloset, importCloset, isStorageFull } from "@/lib/closet";
import { BackupGuide, type BackupMode } from "./backup-guide";

function fileName() {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `stylese-closet-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

/** Save the closet to a file, or add the items from such a file. */
export function ClosetBackup({ itemCount, otherCount, language }: { itemCount: number; otherCount: number; language: "vi" | "en" }) {
  const vi = language === "vi";
  const fileRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<BackupMode | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; failed?: boolean } | null>(null);

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const url = URL.createObjectURL(await exportCloset());
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName();
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setMessage({ text: vi ? `Đã tạo file sao lưu với ${itemCount} món. File có cả ảnh của bạn, nên hãy cất ở nơi riêng tư.` : `Backup file created with ${itemCount} ${itemCount === 1 ? "item" : "items"}. It includes your photos, so keep it somewhere private.` });
    } catch {
      setMessage({ failed: true, text: vi ? "Chưa tạo được file sao lưu. Hãy thử lại." : "Could not create the backup file. Try again." });
    }
    setBusy(false);
  }

  async function restore(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = ""; // so the same file can be chosen again
    if (!file) return;
    setBusy(true);
    setMessage(null);
    try {
      const { added, existing, unreadable, photosLost, looks, wears, hidden, ratings, pins, wishes, plans, shop } = await importCloset(file);
      const parts = vi
        ? [`Đã thêm ${added} món.`, existing && `${existing} món đã có sẵn nên được giữ nguyên.`, unreadable && `${unreadable} món trong file bị hỏng nên bỏ qua.`, photosLost && `${photosLost} ảnh không đọc được.`, looks && `Thêm ${looks} bộ đã lưu.`, wears && `Thêm ${wears} ngày trong nhật ký mặc.`, hidden && `Thêm ${hidden} bộ đã ẩn.`, ratings && `Thêm ${ratings} lượt chấm.`, pins && `Thêm ${pins} ảnh cảm hứng.`, plans && `Thêm ${plans} kế hoạch.`, (wishes || shop) && `Thêm ${wishes + shop} món cần mua.`]
        : [`Added ${added}.`, existing && `${existing} already in your closet, left unchanged.`, unreadable && `${unreadable} damaged, skipped.`, photosLost && `${photosLost} photos could not be read.`, looks && `Saved outfits added: ${looks}.`, wears && `Days of wear log added: ${wears}.`, hidden && `Hidden outfits added: ${hidden}.`, ratings && `Ratings added: ${ratings}.`, pins && `Inspiration pictures added: ${pins}.`, plans && `Plans added: ${plans}.`, (wishes || shop) && `Things to buy added: ${wishes + shop}.`];
      setMessage({ text: parts.filter(Boolean).join(" ") });
    } catch (error) {
      setMessage({
        failed: true,
        text: isStorageFull(error)
          ? (vi ? "Thiết bị không đủ chỗ lưu. Chưa có món nào được thêm." : "This device is out of storage. Nothing was added.")
          : (vi ? "File này không phải bản sao lưu tủ đồ Stylese hoặc đã bị hỏng. Chưa có món nào được thêm. Hãy chọn file gốc, hoặc xuất lại từ thiết bị cũ." : "This is not a Stylese closet backup, or it is damaged. Nothing was added. Choose the original file, or export it again on the old device."),
      });
    }
    setBusy(false);
  }

  const status = <p className={message?.failed ? "form-error" : "backup-message"} role="status">{busy ? (vi ? "Đang xử lý…" : "Working…") : message?.text}</p>;
  const open = (next: BackupMode) => { setMessage(null); setMode(next); };

  return <section className="closet-backup" aria-labelledby="backup-heading">
    <div><h2 id="backup-heading">{vi ? "Sao lưu tủ đồ" : "Back up your closet"}</h2><p>{vi ? "Xóa dữ liệu trình duyệt sẽ làm mất tủ đồ. Xuất ra file để cất giữ hoặc chuyển sang thiết bị khác. Khi nhập, món đang có được giữ nguyên." : "Clearing browser data erases your closet. Export a file to keep or to move to another device. Importing leaves your current items unchanged."}</p></div>
    <div className="closet-actions">
      <button type="button" className="glass-button" aria-haspopup="dialog" disabled={busy || itemCount + otherCount === 0} onClick={() => open("export")}>{vi ? "Xuất tủ đồ" : "Export closet"}</button>
      <button type="button" className="glass-button" aria-haspopup="dialog" disabled={busy} onClick={() => open("import")}>{vi ? "Nhập tủ đồ" : "Import closet"}</button>
      <input ref={fileRef} type="file" accept=".json,application/json" hidden aria-label={vi ? "Chọn file sao lưu" : "Choose a backup file"} onChange={(e) => restore(e.target)} />
    </div>
    {mode ? <BackupGuide key={mode} mode={mode} itemCount={itemCount} fileName={fileName()} language={language} busy={busy} done={message !== null && !message.failed} status={status} onStart={() => mode === "export" ? save() : fileRef.current?.click()} onClose={() => setMode(null)} /> : status}
  </section>;
}

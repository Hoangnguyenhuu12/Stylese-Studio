"use client";
import { useEffect, useRef, type ReactNode } from "react";

export type BackupMode = "export" | "import";
type Section = { title: string; points: string[]; steps?: boolean };
type Guide = { title: string; intro: string; action: string; sections: Section[] };
type Props = { mode: BackupMode; itemCount: number; fileName: string; language: "vi" | "en"; busy: boolean; done: boolean; status: ReactNode; onStart: () => void; onClose: () => void };

function exportGuide(vi: boolean, itemCount: number, fileName: string): Guide {
  return vi ? {
    title: "Xuất tủ đồ", intro: "Tạo một file sao lưu để cất giữ hoặc chuyển sang thiết bị khác.", action: "Tạo file sao lưu",
    sections: [
      { title: "Bạn sẽ nhận được", points: [`Một file tên ${fileName}.`, `Trong file có ${itemCount} món kèm ảnh, các thư mục, bộ đã lưu, bộ đã ẩn, nhật ký mặc, lượt chấm, ảnh cảm hứng, kế hoạch và danh sách cần mua.`] },
      { title: "Các bước", steps: true, points: ["Bấm “Tạo file sao lưu”.", "Tìm file trong thư mục Tải xuống. Nếu trình duyệt hỏi, hãy chọn nơi lưu.", "Chép file sang USB hoặc nơi lưu trữ riêng của bạn."] },
      { title: "Lưu ý", points: ["File chứa ảnh của bạn và không có mật khẩu, nên đừng gửi hay đăng công khai.", "Đừng sửa nội dung file, vì có thể sẽ không nhập lại được.", "File không tự cập nhật. Hãy xuất lại sau khi thêm hoặc sửa đồ."] },
    ],
  } : {
    title: "Export closet", intro: "Make a backup file to keep or to move to another device.", action: "Create backup file",
    sections: [
      { title: "What you get", points: [`One file named ${fileName}.`, `It holds ${itemCount} ${itemCount === 1 ? "item" : "items"} with photos, plus your folders, saved outfits, hidden outfits, wear log, ratings, inspiration pictures, plans, and shopping list.`] },
      { title: "Steps", steps: true, points: ["Select “Create backup file”.", "Find the file in your Downloads folder. If the browser asks, choose where to save it.", "Copy it to a USB drive or your own private storage."] },
      { title: "Good to know", points: ["The file contains your photos and has no password, so don’t share or post it.", "Don’t edit the file, or it may not import again.", "The file doesn’t update itself. Export again after you add or change items."] },
    ],
  };
}

function importGuide(vi: boolean): Guide {
  return vi ? {
    title: "Nhập tủ đồ", intro: "Thêm đồ từ file sao lưu Stylese vào tủ đồ trên thiết bị này.", action: "Chọn file sao lưu",
    sections: [
      { title: "File cần đạt", points: ["Là file .json được tạo bằng nút “Xuất tủ đồ” của Stylese.", "Còn nguyên như lúc xuất. Bạn không cần sửa hay thêm gì trong file.", "Đã tải về đầy đủ, và thiết bị còn đủ chỗ cho ảnh."] },
      { title: "Các bước", steps: true, points: ["Chép file sao lưu sang thiết bị này.", "Bấm “Chọn file sao lưu” rồi chọn file.", "Chờ thông báo cho biết đã thêm bao nhiêu món."] },
      { title: "Khi nhập", points: ["Món chưa có sẽ được thêm. Món đang có được giữ nguyên, kể cả khi trong file khác đi.", "Thư mục trùng tên sẽ được gộp lại.", "Nếu file không hợp lệ, tủ đồ của bạn không thay đổi."] },
      { title: "Muốn thêm hoặc sửa đồ?", points: ["Ảnh, Excel hay file khác không nhập được ở đây. Để thêm đồ mới, dùng nút “Chọn nhiều ảnh” ở đầu trang.", "Để sửa một món, bấm “Sửa” trên thẻ của món đó."] },
    ],
  } : {
    title: "Import closet", intro: "Add items from a Stylese backup file to the closet on this device.", action: "Choose backup file",
    sections: [
      { title: "The file must be", points: ["A .json file made with Stylese’s “Export closet” button.", "Exactly as it was exported. You don’t need to edit or add anything.", "Fully downloaded, with enough free space on this device for the photos."] },
      { title: "Steps", steps: true, points: ["Copy the backup file to this device.", "Select “Choose backup file” and pick it.", "Wait for the message that says how many items were added."] },
      { title: "What importing does", points: ["Items you don’t have are added. Items you already have stay as they are, even if the file differs.", "Folders with the same name are merged.", "If the file isn’t valid, your closet doesn’t change."] },
      { title: "Adding or changing items?", points: ["Photos, spreadsheets, and other files can’t be imported here. To add new clothes, use “Choose photos” at the top of the page.", "To change an item, select “Edit” on its card."] },
    ],
  };
}

/** Explains exporting or importing before it happens, and shows the result. */
export function BackupGuide({ mode, itemCount, fileName, language, busy, done, status, onStart, onClose }: Props) {
  const vi = language === "vi";
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const guide = mode === "export" ? exportGuide(vi, itemCount, fileName) : importGuide(vi);

  return <dialog ref={dialog} className="look-editor backup-guide" aria-labelledby="guide-heading" onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
    <div className="guide-body">
      <h2 id="guide-heading">{guide.title}</h2>
      <p>{guide.intro}</p>
      {guide.sections.map(({ title, points, steps }) => {
        const List = steps ? "ol" : "ul";
        return <section key={title}><h3>{title}</h3><List>{points.map((point) => <li key={point}>{point}</li>)}</List></section>;
      })}
    </div>
    <div className="guide-footer">
      {status}
      <div className="closet-actions">
        <button type="button" className={done ? "glass-primary" : "glass-button"} onClick={() => dialog.current?.close()}>{done ? (vi ? "Xong" : "Done") : (vi ? "Đóng" : "Close")}</button>
        {!done && <button type="button" className="glass-primary" disabled={busy} onClick={onStart}>{guide.action}</button>}
      </div>
    </div>
  </dialog>;
}

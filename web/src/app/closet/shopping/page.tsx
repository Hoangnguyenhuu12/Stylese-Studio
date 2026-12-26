"use client";
import { Suspense, useState } from "react";
import { buyWish, removeWish, restoreWish, type RemovedItem } from "@/lib/closet";
import { usePreferences } from "../../components/preferences";
import { ClosetShell, useClosetPieces } from "../closet-shell";
import { ItemForm } from "../item-form";
import { UndoBar } from "../undo-bar";
import { ShopList } from "./shop-list";
import { WishCard } from "./wish-card";

export default function ShoppingPage() {
  const { language } = usePreferences();
  const vi = language === "vi";
  const { wishes, folders } = useClosetPieces();
  /** "new", the id of the wish being edited, or null. */
  const [form, setForm] = useState<string | null>(null);
  const [removed, setRemoved] = useState<RemovedItem | null>(null);
  const [bought, setBought] = useState("");
  const [failed, setFailed] = useState(false);
  const edited = wishes.find((wish) => wish.id === form);
  function run(change: Promise<unknown>, done?: () => void) { change.then(() => { setFailed(false); done?.(); }, () => setFailed(true)); }
  const close = () => setForm(null);

  return <ClosetShell title={{ vi: "Cần mua", en: "What to buy" }} intro={{ vi: "Thử một món với tủ đồ trước khi mua, và xem món nào thật sự đáng thêm.", en: "Try something against your closet before you buy, and see what is really worth adding." }}>
    {failed && <p className="form-error" role="alert">{vi ? "Chưa lưu được trên thiết bị. Hãy thử lại." : "Could not save on this device. Try again."}</p>}
    <section aria-labelledby="check-heading">
      <div className="section-heading"><div><h2 id="check-heading">{vi ? "Có nên mua món này?" : "Should you buy it?"}</h2><p>{vi ? "Thêm món bạn đang ngắm để xem nó đi được với gì trong tủ." : "Add something you have your eye on to see what it goes with."}</p></div>{form !== "new" && <button type="button" className="glass-primary" onClick={() => setForm("new")}>{vi ? "+ Thử một món" : "+ Check an item"}</button>}</div>
      {(form === "new" || edited) && <ItemForm key={form} wish item={edited} folders={folders} language={language} onSaved={close} onCancel={close} />}
      {wishes.length > 0
        ? <ul className="wish-list">{wishes.map((wish) => <li key={wish.id}><WishCard wish={wish} language={language} onEdit={() => setForm(wish.id)} onBuy={() => run(buyWish(wish.id), () => { setRemoved(null); setBought(wish.name); })} onRemove={() => run(removeWish(wish.id).then((gone) => { setBought(""); setRemoved(gone ?? null); }))} /></li>)}</ul>
        : form !== "new" && <div className="folder-empty glass-panel"><p>{vi ? "Chưa có món nào đang cân nhắc. Lần tới thấy món ưng ý, hãy thêm vào đây trước khi mua." : "Nothing here yet. Next time something catches your eye, add it here first."}</p></div>}
    </section>
    <Suspense><ShopList language={language} /></Suspense>
    <UndoBar message={removed ? `${vi ? "Đã xóa" : "Deleted"}: ${removed.item.name}` : bought ? `${bought} ${vi ? "đã vào tủ đồ của bạn." : "is now in your closet."}` : ""} language={language} onUndo={removed ? () => run(restoreWish(removed), () => setRemoved(null)) : undefined} onDone={() => { setRemoved(null); setBought(""); }} />
  </ClosetShell>;
}

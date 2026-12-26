"use client";
import Link from "next/link";
import { usePreferences } from "../../components/preferences";
import { ClosetTabs } from "../closet-tabs";
import type { Label } from "../outfits/labels";

type Step = { title: Label; points: Label[]; href: string; action: Label };
const STEPS: Step[] = [
  { title: { vi: "Thêm quần áo của bạn", en: "Add your clothes" }, href: "/closet", action: { vi: "Mở tủ đồ", en: "Open your closet" }, points: [
    { vi: "Trải từng món lên nền trơn, khác màu với món đồ, rồi chụp mỗi món một ảnh.", en: "Lay each piece flat on a plain ground in another color and take one photo per piece." },
    { vi: "Chọn nhiều ảnh cùng lúc. Stylese tách nền, đoán tên, loại và màu để bạn kiểm tra.", en: "Choose several photos at once. Stylese cuts out the background and guesses the name, type and color for you to check." },
    { vi: "Bắt đầu với mười món: năm áo, ba quần và hai đôi giày là đã có 15 cách phối.", en: "Start with ten: five tops, three bottoms and two pairs of shoes already make 15 combinations." } ] },
  { title: { vi: "Xem mặc được gì", en: "See what you can wear" }, href: "/closet/outfits", action: { vi: "Mở Phối đồ", en: "Open Outfits" }, points: [
    { vi: "Chọn dịp và thời tiết. Những bộ hợp nhất nằm ở đầu.", en: "Pick the occasion and the weather. The strongest outfits come first." },
    { vi: "Lưu bộ bạn thích, đánh dấu bộ mặc hôm nay, hoặc đổi từng món.", en: "Save the ones you like, mark what you wear today, or change single pieces." } ] },
  { title: { vi: "Mang cảm hứng vào tủ", en: "Bring in looks you like" }, href: "/explore", action: { vi: "Mở Khám phá", en: "Open Explore" }, points: [
    { vi: "Thêm ảnh bộ đồ bạn thích, hoặc ảnh chụp màn hình bảng Pinterest để cắt thành từng ảnh.", en: "Add pictures of outfits you like, or a screenshot of a Pinterest board to cut it into separate pictures." },
    { vi: "Bấm vào ảnh để xem bộ gần màu nhất từ đồ bạn đang có.", en: "Select a picture to see the closest outfits from your own closet." } ] },
  { title: { vi: "Chuẩn bị cho chuyến đi hoặc cả tuần", en: "Plan a trip or a week" }, href: "/closet/plan", action: { vi: "Mở Kế hoạch", en: "Open Plan" }, points: [
    { vi: "Nhập số ngày, thời tiết và mỗi ngày làm gì. Mỗi ngày sẽ có một bộ, và bạn đổi được từng ngày.", en: "Enter the days, the weather and what each day is for. Every day gets an outfit, and you can swap any of them." },
    { vi: "Với chuyến đi, bạn có thêm danh sách xếp vali để đánh dấu.", en: "A trip also gets a packing list to tick off." } ] },
  { title: { vi: "Kiểm tra trước khi mua", en: "Check before you buy" }, href: "/closet/shopping", action: { vi: "Mở Cần mua", en: "Open To buy" }, points: [
    { vi: "Thêm món bạn đang ngắm để xem nó đi với gì và có giống món nào bạn đã có.", en: "Add something you are looking at to see what it goes with and whether you own something similar." },
    { vi: "Danh sách cần mua cho biết món nào giúp tủ của bạn có thêm nhiều bộ đẹp nhất.", en: "The shopping list shows which pieces would add the most good outfits." } ] },
];
const FAQ: { q: Label; a: Label }[] = [
  { q: { vi: "Ai xem được ảnh của tôi?", en: "Who can see my photos?" }, a: { vi: "Chỉ người dùng trình duyệt này. Tủ đồ và ảnh lưu trên thiết bị, không tải lên máy chủ. Khi trò chuyện với stylist, chi tiết của món đồ chỉ được gửi nếu bạn bật chia sẻ tủ đồ.", en: "Only people using this browser. Your closet and photos stay on this device. When you chat with the stylist, item details are sent only if you turn on closet sharing." } },
  { q: { vi: "Đổi máy thì sao?", en: "What if I change devices?" }, a: { vi: "Xuất tủ đồ ra file ở cuối trang Món đồ, rồi nhập file đó trên máy mới. Cũng nên xuất định kỳ, vì xóa dữ liệu trình duyệt sẽ mất tủ đồ.", en: "Export your closet to a file at the bottom of the Items page and import it on the new device. Export now and then, since clearing browser data erases the closet." } },
  { q: { vi: "Vì sao một món không xuất hiện trong bộ nào?", en: "Why is a piece not in any outfit?" }, a: { vi: "Kiểm tra xem món đó có đang đánh dấu giặt không, rồi xem độ trang trọng và độ ấm trong phần Chi tiết để phối đồ.", en: "Check that it is not marked as in the wash, then look at its formality and warmth under Details for outfit matching." } },
  { q: { vi: "Ảnh không tách được nền?", en: "The background did not come off?" }, a: { vi: "Chụp lại trên nền trơn khác màu món đồ, ánh sáng đều và ít bóng. Ảnh đã tách nền sẵn cũng dùng được.", en: "Use a plain ground in another color with even light and few shadows. Pictures that are already cut out work too." } },
];

export default function GuidePage() {
  const { language } = usePreferences();
  const vi = language === "vi";
  return <main className="site-shell"><div className="workspace closet-workspace">
    <div className="workspace-heading"><div><h1>{vi ? "Cách dùng tủ đồ" : "How to use your closet"}</h1><p>{vi ? "Chụp quần áo một lần. Sau đó Stylese cho bạn biết nên mặc gì, mang gì và món nào đáng mua." : "Photograph your clothes once. After that, Stylese shows what to wear, what to pack and what is worth buying."}</p></div></div>
    <ClosetTabs language={language} />
    <ol className="guide-steps">{STEPS.map(({ title, points, href, action }, index) => <li key={href} className="glass-panel"><span className="how-number" aria-hidden="true">{index + 1}</span><div><h2>{title[language]}</h2><ul>{points.map((point) => <li key={point.en}>{point[language]}</li>)}</ul><Link href={href} className="glass-button">{action[language]}</Link></div></li>)}</ol>
    <section aria-labelledby="faq-heading"><div className="section-heading"><h2 id="faq-heading">{vi ? "Câu hỏi thường gặp" : "Good to know"}</h2></div>
      <dl className="guide-faq">{FAQ.map(({ q, a }) => <div key={q.en}><dt>{q[language]}</dt><dd>{a[language]}</dd></div>)}</dl></section>
  </div></main>;
}

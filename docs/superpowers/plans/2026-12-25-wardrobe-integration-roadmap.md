# Lộ trình tích hợp "Every outfit you own" vào Stylese Studio

**Ngày:** 2026-12-25 · **Trạng thái:** đang làm; xong PR 1.1–1.5, 2.1–2.7, 3.1, 3.2, 5.1–5.3, 6.1, 6.3 và phần không cần catalog của 3.6, 6.2
**Nguồn tham khảo:** <https://claude.ai/artifact/LGmaTky8hn8jgsDTmoPtsn> (tác giả hiển thị: @javierrrecio)
**Đọc kèm:** `Kien_truc_v3.1.md`, `docs/ARCHITECTURE.md`, `DESIGN.md`

> Phần mô tả sản phẩm tham khảo dựa trên việc đọc toàn bộ giao diện và phần lớn mã nguồn của trang,
> cộng với xem giao diện tab Looks. Chưa chạy thử các tính năng AI của nó, vì bản mẫu tắt AI.

---

## 0. Tóm tắt

Hai sản phẩm bù cho nhau:

| | Sản phẩm tham khảo | Stylese Studio |
|---|---|---|
| Trả lời câu hỏi | "Hôm nay mặc gì từ đồ **đã có**?" | "Nên **mua** bộ nào ở cửa hàng Việt Nam?" |
| Mạnh | Tủ đồ, ghép đồ, lịch mặc, xếp vali, kiểm tra trước khi mua | Catalog có giá và link, đồ thị phối đồ, quiz, gợi ý size, tiếng Việt |
| Thiếu | Không biết mua ở đâu, không có size, chỉ tiếng Anh, chỉ chạy trong Claude | Tủ đồ mới chỉ lưu và xếp thư mục, chưa ghép được bộ nào |

**Hướng tích hợp:** thêm một lớp **Tủ đồ thông minh** vào web, rồi nối nó với catalog.
Vòng lặp mà cả hai bên hiện chưa có là:

```text
Đồ đã có → ghép bộ → phát hiện món còn thiếu → món thật trong catalog (giá, size, link)
   ↑                                                              ↓
   └──────────── "Tôi đã mua" → vào tủ đồ ←── thử món đó với tủ đồ hiện tại
```

**Nên làm trước:** Giai đoạn 0 → 3. Đến hết Giai đoạn 3 là đã có vòng lặp trên, không cần khóa AI nào.

**Hướng mã nguồn:** dùng lại mã của sản phẩm tham khảo theo bảng §2.2. Tác giả đã cho phép theo MIT (§2.1).

**Còn cần chốt:** nhà cung cấp AI đọc ảnh (§4.4).

---

## 1. Sản phẩm tham khảo có gì

| Tab | Chức năng | Chạy bằng |
|---|---|---|
| **Looks** | Chọn dịp (7) và thời tiết (5) → xếp hạng mọi bộ ghép được, chia 3 nhóm: chắc chắn / đáng thử / khó hợp. Có dạng lưới và dạng bảng áo × quần, lọc số lớp áo, "ghép quanh một món", lưu, đánh dấu đã mặc, ẩn vĩnh viễn | Luật |
| | "Style me": mô tả tình huống → 3 bộ, kèm lý do, cách mặc và một món còn thiếu | AI, lỗi thì về luật |
| | "Honest take": nhận xét thẳng về một bộ | AI |
| **Build** | Bảng ghép tay; chạm để đổi món, "Keep" để giữ, "Shuffle" để trộn, tối đa 2 lớp áo, phụ kiện xếp chồng | Luật |
| **Closet** | Thêm nhiều ảnh cùng lúc, tự tách nền, giữ ảnh gốc, sửa thông tin, đánh dấu đang giặt, tìm kiếm, ghi chú gu | Luật |
| | Tự điền tên, loại, màu, độ ấm, độ trang trọng từ ảnh | AI |
| **Inspo** | Cắt ảnh chụp màn hình Pinterest thành từng look, nhận ra ảnh trùng, dán ảnh | Luật, AI hỗ trợ khi cắt không được |
| | "Recreate": dựng lại look bằng đồ trong tủ, liệt kê món thiếu | AI |
| **Check** | *Buying*: nên mua, cân nhắc hay bỏ qua; món này tạo thêm bao nhiêu bộ, trùng với món nào đã có | Luật tính số, AI kết luận |
| | *List*: gom món thiếu từ chuyến đi và look đã lưu, xếp theo mức hữu ích | Luật |
| | *My fit*: nhận xét ảnh soi gương, chỉ nói về quần áo | AI |
| **Plan** | Chuyến đi hoặc tuần ở nhà, 1–14 ngày: bộ cho từng ngày, danh sách xếp vali, đổi từng ngày | AI, lỗi thì về luật |
| **How to use** | Hướng dẫn 6 bước và hỏi đáp | – |

### Bộ ghép đồ chấm điểm theo gì

1. Độ trang trọng trung bình so với dịp; mặc xuề xòa hơn mức cần bị trừ nặng hơn mặc trang trọng hơn.
2. Các món chênh nhau quá nhiều về độ trang trọng thì bị trừ.
3. Tổng độ ấm so với thời tiết.
4. Màu: chênh lệch sáng/tối giữa áo và quần, khoảng cách sắc độ khi cả hai đều đậm màu.
5. Luật riêng: quần short khi lạnh, hoodie khi cần lịch sự, lớp trong ấm hơn lớp ngoài, giày hợp với quần.
6. Món đã dùng nhiều trong kế hoạch bị trừ; các bộ đứng cạnh nhau được xáo để không lặp áo.

### Ý tưởng thiết kế đáng học

- **AI chỉ là lớp thêm.** Tắt AI, sản phẩm vẫn ghép bộ, lên lịch và tính số được.
- **Tính trước, hỏi AI sau.** Số bộ mới và món trùng do luật tính, rồi mới đưa cho AI kết luận.
- **AI chỉ được chọn mã món có sẵn** (`p1`, `p2`…); mã lạ bị loại, bộ thiếu món bị bỏ.
  Cùng nguyên tắc với `validate_response()` của Stylese.
- **Mọi thao tác xóa có Hoàn tác**; mọi lệnh AI có nút Dừng.
- Nhận xét ảnh người dùng chỉ nói về quần áo, không nói về cơ thể.

### Điểm không nên bê nguyên

| Hạn chế | Hệ quả với Stylese |
|---|---|
| Nhận diện loại món bằng từ khóa tiếng Anh trong tên (`hood`, `belt`, `jeans`) | "Áo nỉ có mũ", "thắt lưng" sẽ không được nhận ra. Phải dùng trường `subtype` rõ ràng |
| "Mưa" chỉ là một mức độ ấm | Với Việt Nam cần tránh giày vải, màu sáng, vải lâu khô |
| Mỗi món chỉ có một màu đại diện | Đồ họa tiết, nhiều màu dễ bị chấm sai |
| Tách nền cần nền trơn, khác màu quần áo | Phải luôn giữ ảnh gốc làm phương án dự phòng |
| Không có giới tính, size, giá, dáng người | Đây là phần Stylese đã có, cần giữ |

---

## 2. Quyền sử dụng và kế hoạch dùng lại mã

**Hướng đã chọn (2026-12-25):** dùng lại mã của sản phẩm tham khảo ở những phần hợp với Stylese.

### 2.1 Quyền: đã có (qua chốt G0 ngày 2026-12-25)

Javier Recio đã trả lời bằng văn bản, đồng ý cho chép, sửa và phát hành theo MIT, kể cả thương mại.

| Phạm vi | |
|---|---|
| Được dùng | Mã, hình vẽ và câu lệnh AI của bản công khai ngày 2026-12-25 |
| Không gồm | Tên "Every outfit you own", các bản cập nhật sau này, dự án khác của tác giả |
| Phải giữ | "Copyright (c) 2026 Javier Recio" đi kèm giấy phép |
| Phải ghi trong README | Based on "Every outfit you own" by Javier Recio, Systemized Flow (systemizedflow.com) |

Bản mã được phép dùng đã lưu ở `third_party/every-outfit-you-own/` để đối chiếu. Nếu muốn lấy mã từ bản mới hơn,
cần hỏi lại. Ảnh chụp tin nhắn giữ ở nơi riêng của nhóm, không đưa lên repo công khai.

### 2.2 Bảng chuyển mã

Số dòng theo `index.html` tải ngày 2026-12-25 (977 dòng, SHA-256 bắt đầu `6c2b9d97`).
**Chuyển:** gần như giữ thuật toán, thêm kiểu TypeScript. **Sửa:** giữ khung, thay phần không hợp. **Viết mới:** không dùng lại.

| Hàm gốc (dòng) | Đích | Cách làm | Phải thay đổi |
|---|---|---|---|
| `cutOut` (620), `prep` (627) | `lib/image/{cutout,prepare}.ts` | Chuyển | Chạy trong Web Worker; bỏ phần tải ảnh lên Claude |
| `assign` (368) | `lib/wardrobe/slots.ts` | Sửa | Tên loại của Stylese; thêm `bag`; không đọc biến toàn cục `S` |
| `hsl` (414) | `lib/wardrobe/color.ts` | Chuyển | – |
| `score` (416) | `lib/wardrobe/score.ts` | Sửa | Trọng số ra file cấu hình; thêm luật mưa, nóng, họa tiết, gu trong quiz |
| `combos` (426) | `lib/wardrobe/combine.ts` | Sửa | Tách phần sinh tổ hợp khỏi phần chấm điểm; giữ giới hạn số lượng |
| `adorn` (422), `KINDS` (376) | `lib/wardrobe/accessories.ts` | Sửa | Dùng `subtype`, bỏ nhận diện bằng từ tiếng Anh |
| `everyLook` (470), `shuffle` (444) | `lib/wardrobe/diversify.ts` | Chuyển | Ngưỡng 3 nhóm chỉnh lại theo bộ chuẩn |
| `words` (439) | `lib/wardrobe/explain.ts` | Viết mới | Câu vi/en trong `translations.ts` |
| `lay` (382) | `components/flat-lay.tsx` | Sửa | Trả về vị trí để React vẽ, không ghép chuỗi HTML |
| `drawChart` (487) | `closet/components/matrix.tsx` | Sửa | Giữ cách xếp hàng, vẽ lại bằng React |
| `worth` (751), `twins` (748) | `lib/wardrobe/worth.ts` | Sửa | Không tráo biến toàn cục; thêm giá và size |
| `shopList` (849) | `lib/wardrobe/gaps.ts` | Sửa | Nối `/api/catalog/match` |
| `NOUN`, `like` (840–845) | – | Viết mới | Từ khóa tiếng Anh, thay bằng `subtype` |
| `localDays` (583) | `lib/wardrobe/planner.ts` | Chuyển | Nhận dịp của Stylese |
| `closetText` (538), `mapP` (543) | `stylist/wardrobe_prompts.py` | Sửa | Chuyển sang Python; kiểm tra mã ở máy chủ |
| Câu lệnh AI: `askStyle` (545), `honest` (571), `makePlan` (587), `tagAll` (645), `rebuild` (710), `judge` (781), `judgeFit` (811) | `stylist/wardrobe_prompts.py` | Sửa | Trả lời tiếng Việt, enum của `vocab.py`, thêm size và giá |
| `findPins` (659), `mark` (674), `apart` (675) | `lib/image/pinboard.ts` | Chuyển | Chạy trong Web Worker |
| Hình vẽ `GL` (333), `ART` (337), tủ đồ mẫu `SAMPLE` (354) | `lib/wardrobe/sample.ts` | Sửa | Đổi sang tủ đồ mẫu hợp khí hậu Việt Nam |
| Lưu trữ, gọi AI (`window.claude`), CSS, định tuyến | – | Viết mới | Gắn chặt với nền tảng Claude; Stylese có React, FastAPI và `DESIGN.md` riêng |

### 2.3 Cách chuyển an toàn

1. Mỗi nhóm hàm là một PR riêng, tách khỏi PR giao diện.
2. Trước khi sửa, ghi kết quả của hàm gốc trên tủ đồ mẫu làm dữ liệu so sánh; bản TypeScript phải khớp.
3. Sau khi khớp mới đổi trọng số và luật cho Việt Nam, trong một PR khác.
4. Đổi tên biến rút gọn, tách hàm dài, bỏ phụ thuộc vào `S`, để nhóm đọc và bảo trì được.

### 2.4 Ghi nguồn

- [x] `README.md` (mục Credits) và `THIRD_PARTY_NOTICES.md`.
- [x] Đầu mỗi file chuyển sang:
  `// Based on "Every outfit you own", Copyright (c) 2026 Javier Recio, MIT. See THIRD_PARTY_NOTICES.md.`
- [x] Bản web kèm giấy phép: `web/public/third-party-notices.txt`, có link ở cuối trang Phối đồ. Sửa `THIRD_PARTY_NOTICES.md` thì chép lại sang file này.
- Không dùng tên "Every outfit you own" để đặt tên tính năng hay quảng bá Stylese.

---

## 3. Ánh xạ sang Stylese

### 3.1 Tính năng

| Tính năng | Stylese hiện có | Việc cần làm | Giai đoạn |
|---|---|---|---|
| Tủ đồ nhiều ảnh, tách nền, sửa, đang giặt | `web/src/lib/closet.ts`, `/closet`: ảnh ≤ 1 MB, không sửa được, không tìm kiếm | Mở rộng | 1 |
| Ghép và xếp hạng bộ | `combinationCount` chỉ nhân số áo × số quần | Viết mới | 2 |
| Bảng ghép tay, lưu, đã mặc, ẩn | Chưa có | Viết mới | 2 |
| Món thiếu, danh sách mua | Chưa có | Viết mới, **nối catalog** | 3 |
| "Có nên mua?" | Có catalog, giá, size; chưa so với tủ đồ | Phần tính số ở 3, phần AI ở 4 | 3, 4 |
| Tự điền từ ảnh, Style me, Honest take | Chat chỉ nhận tủ đồ dạng chữ | Thêm AI đọc ảnh | 4 |
| Lịch tuần, xếp vali | Chưa có | Viết mới | 5 |
| Inspo, dựng lại look | `/explore` là 6 thẻ tĩnh | Mở rộng | 6 |
| My fit | Chưa có | Viết mới, cân nhắc kỹ quyền riêng tư | 6 |
| Đồng bộ nhiều thiết bị | Chưa có tài khoản | Tùy chọn | 7 |

### 3.2 Từ vựng

`vocab.py` vẫn là nguồn duy nhất. **Không đổi tên** giá trị cũ, chỉ thêm.

| Tham khảo | Stylese | Ghi chú |
|---|---|---|
| `top` / `bottom` / `shoes` | giữ nguyên | |
| `full` | `dress` | |
| `layer` | `outerwear` | Sơ mi mặc mở vẫn là `top`, thêm cờ `wearable_open` |
| `extra` | `accessory`, `bag` | `ClosetItem` hiện thiếu `bag`, cần thêm |
| Trang trọng 2 / 3 / 4 | `casual` / `smart_casual` / `formal` | |
| Trang trọng 1 "Lounge" | không tương đương | `athletic` là đồ thể thao, không phải đồ mặc nhà. Đồ mặc nhà: `casual` + `subtype` |
| Work | `office` | Stylese có thêm `interview` |
| Date | `date` | |
| Dinner | `date` hoặc `party` | Để người dùng chọn |
| Everyday, Errands | `cafe_hangout`, `home_casual` | |
| Flight | `travel` | |
| Workout | chưa có | Không thêm vào `OCCASION`, vì sẽ kéo theo KB, tool và dữ liệu huấn luyện |
| – | `wedding`, `school`, `interview` | Giữ, hợp với người dùng Việt |

Thêm vào `vocab.py`, tách khỏi `OCCASION` và `SEASON`:

```python
WEATHER = ("hot", "mild", "cool", "cold", "rainy")
WARMTH = ("light", "medium", "warm")
WARDROBE_CONTEXT = (*OCCASION, "workout")   # chỉ dùng cho tủ đồ cá nhân
ITEM_SUBTYPE = ("tshirt", "shirt", "polo", "knitwear", "hoodie", "jeans", "trousers",
                "shorts", "skirt", "blazer", "jacket", "coat", "sneakers", "loafers",
                "heels", "sandals", "boots", "belt", "watch", "necklace", "ring",
                "bracelet", "hat", "glasses", "scarf", "ao_dai", "loungewear", "other")
```

Danh sách `ITEM_SUBTYPE` là bản nháp; người phụ trách dữ liệu cần duyệt vì giá trị đã dùng thì không đổi tên được.

---

## 4. Kiến trúc đề xuất

```text
┌─ Trình duyệt ─────────────────────────────┐      ┌─ FastAPI ──────────────────────┐
│ IndexedDB: món đồ, ảnh, bộ đã lưu,        │      │ /api/recommend, /api/chat (có) │
│            nhật ký mặc, kế hoạch          │      │                                │
│ lib/wardrobe: chấm điểm, ghép bộ,         │ ───► │ /api/catalog/match   (GĐ 3)    │
│   món thiếu, lên lịch (hàm thuần TS)      │ thuộc│   → đồ thị + catalog + giá     │
│ lib/image: thu nhỏ, tách nền, lấy màu     │ tính │                                │
│                                           │ ───► │ /api/wardrobe/*      (GĐ 4)    │
│                                           │ ảnh, │   → AI, kiểm tra enum và mã món│
└───────────────────────────────────────────┘ khi  └────────────────────────────────┘
                                              đồng ý
```

### 4.1 Lưu ở trình duyệt, chuyển sang IndexedDB

`localStorage` chỉ chứa vài MB nên chỉ được vài ảnh. IndexedDB lưu được ảnh dạng nhị phân và nhiều hơn hẳn.
Tủ đồ vẫn riêng tư, chưa cần tài khoản. **Đổi lại:** xóa dữ liệu trình duyệt là mất tủ đồ,
nên Giai đoạn 1 phải có nút Xuất/Nhập dữ liệu.

### 4.2 Bộ ghép đồ chạy ở trình duyệt

- Đổi dịp hay thời tiết thấy kết quả ngay, tủ đồ không phải gửi đi, máy chủ tắt vẫn dùng được.
- Không dùng chung `HeuristicPairScorer`: nó tính cả độ gần về giá, và chỉ cho điểm màu cao khi trùng tên màu.
  Cách đó hợp với catalog, không hợp với tủ đồ cá nhân.
- **Không sửa** trọng số đồ thị KB trong lộ trình này, để giữ mốc FITB recall ≈ 0,98.
- Rủi ro lệch enum giữa Python và TypeScript: sinh `web/src/lib/vocab.generated.ts` từ `vocab.py`,
  và có test báo lỗi khi file sinh ra đã cũ.

### 4.3 Mô hình dữ liệu

```ts
type WardrobeItem = {
  id: string; name: string;
  category: "top" | "bottom" | "dress" | "outerwear" | "shoes" | "bag" | "accessory";
  subtype: ItemSubtype;
  colorName: string; colorHex: string;       // tên để hiển thị, hex để chấm điểm
  pattern: "solid" | "patterned";            // đồ họa tiết: giảm trọng số màu
  formality: Formality; warmth: Warmth;
  wearableOpen: boolean; inWash: boolean; needsReview: boolean;
  note: string; folderId?: string;
  imageId?: string; originalImageId?: string; useOriginal: boolean; aspectRatio: number;
  catalogItemId?: string;                    // có khi mua từ catalog
  createdAt: string; updatedAt: string;
};
type SavedLook = { id: string; title: string; itemIds: string[]; source: "matcher" | "manual" | "ai"; createdAt: string };
type WearLog   = { date: string; itemIds: string[]; context: WardrobeContext };  // mỗi ngày một bản ghi
type HiddenLook = { coreKey: string };       // áo | lớp ngoài | quần
type WishItem  = WardrobeItem & { priceVnd?: number; productUrl?: string; verdict?: Verdict };
type Plan = { id: string; kind: "trip" | "week"; name: string; startDate: string; weather: Weather;
              days: { label: string; note: string; itemIds: string[] }[];
              packed: Record<string, boolean>; essentials: string[]; missing: string[] };
```

**Chuyển dữ liệu cũ:** đọc `stylese-closet-v1` → ghi IndexedDB → đếm lại số món → đánh dấu đã chuyển.
Giữ bản cũ thêm một phiên bản. Món cũ nhận giá trị mặc định và `needsReview: true`.

### 4.4 AI đọc ảnh

`stylist/remote.py` hiện chỉ gửi chữ (`messages: list[dict[str, str]]`). Thêm `stylist/vision.py` riêng,
dùng lại cấu hình nhà cung cấp, để không làm hỏng luồng chat. Mọi kết quả phải là JSON, được kiểm tra
bằng Pydantic và `vocab.py`; giá trị lạ bị loại, không đoán thay.

### 4.5 Điều hướng

Giữ 5 mục trên thanh hiện tại, không thêm mục mới:

| Mục | Nội dung |
|---|---|
| Home | "Hôm nay mặc gì" thay cho khối tin tức chưa có nguồn |
| Closet | Tab con: **Món đồ** · **Phối đồ** · **Kế hoạch** · **Cần mua** |
| Stylese AI | Chat như cũ, thêm "nhận xét bộ này" |
| Explore | Phong cách + **bảng cảm hứng** |
| Profile | Quiz, giới tính, ghi chú gu, xuất/nhập dữ liệu |

Giao diện theo `DESIGN.md`: đơn sắc, có vi/en, sáng/tối, dùng được bằng bàn phím, tôn trọng giảm chuyển động.

---

## 5. Lộ trình

Độ lớn tương đối: **S** nhỏ · **M** vừa · **L** lớn. Mỗi mục là một PR.

```text
GĐ 0 Nền ─► GĐ 1 Tủ đồ ─► GĐ 2 Ghép bộ ─┬─► GĐ 3 Nối catalog ─► GĐ 4 AI ─► GĐ 6 Inspo, My fit
                                        └─► GĐ 5 Kế hoạch (làm song song được)
                                                                GĐ 7 Tài khoản (tùy chọn)
```

### Giai đoạn 0: Nền ổn định · S

- [x] Đưa thư mục vào git; chốt nhánh: làm thẳng trên `Main`.
- [ ] Đặt `HF_TOKEN` có quyền, tải catalog thật, chạy lại toàn bộ test và `eval_graph`; ghi số làm mốc.
- [x] **Chốt G0:** tác giả đồng ý bằng văn bản (§2.1); đã ghi nguồn (§2.4).
- [x] Tạo dữ liệu so sánh từ hàm gốc (§2.3): `web/scripts/matcher-golden.mjs`.
- [x] Thêm Vitest cho `web/` (`npm test`).
- [x] Đưa test, lint và build của `web/` vào CI. Test cần catalog thật được bỏ qua khi máy không có dữ liệu.
- [x] Thêm `WEATHER`, `WARMTH`, `WARDROBE_CONTEXT`, `scripts/export_vocab_ts.py`, test chống lệch.
- [ ] `ITEM_SUBTYPE`: chờ người phụ trách dữ liệu duyệt danh sách ở §3.2.

**Xong khi:** test Python xanh với dữ liệu thật, `/results` ra sản phẩm và ảnh thật, CI chạy cả hai phía.

### Giai đoạn 1: Tủ đồ dùng được hằng ngày · L

| PR | Nội dung | File chính |
|---|---|---|
| 1.1 ✅ | Lưu trữ IndexedDB và chuyển dữ liệu cũ | `web/src/lib/closet-db.ts`, `closet.ts` |
| 1.2 ✅ | Sửa món, tìm kiếm, lọc loại, đang giặt, hoàn tác khi xóa món | `closet/{page,item-form,closet-image,undo-remove}.tsx` |
| 1.3 ✅ | Xoay đúng chiều, thu nhỏ, tách nền trong Web Worker, giữ ảnh gốc, lấy màu từ ảnh | `web/src/lib/{image,cutout,cutout.worker}.ts`, `closet/item-form.tsx` |
| 1.4 ✅ | Thêm nhiều ảnh, kéo thả, trạng thái từng ảnh, xem lại trước khi lưu | `closet/photo-uploader.tsx`, `lib/photo-details.ts` |
| 1.5 ✅ | Xuất/nhập tủ đồ (bỏ phần báo dung lượng) | `closet/backup.tsx` |

`closet/page.tsx` đang dồn nhiều chức năng vào các dòng rất dài; tách component ở 1.2 trước khi thêm tính năng.
Phần "Include my closet" trong chat và khối tủ đồ ở Home phải chuyển sang kho mới cùng lúc.

**Xong khi:**
- Tủ đồ cũ chuyển đủ số món, đủ ảnh; chạy lại lần hai không nhân đôi.
- Thêm 50 ảnh chụp bằng điện thoại không lỗi bộ nhớ, giao diện không đứng.
- Ảnh không tách được nền vẫn dùng được ảnh gốc.
- Xuất rồi nhập ở trình duyệt khác cho tủ đồ giống hệt.

### Giai đoạn 2: Ghép bộ từ tủ đồ · L

| PR | Nội dung | File chính |
|---|---|---|
| 2.1 ✅ | Lõi: gán vị trí, kiểm tra bộ hợp lệ, sinh tổ hợp, chấm điểm, chia 3 nhóm | `lib/wardrobe/{slots,color,score,accessories,combine,tuning}.ts`, `attributes.ts` (tự đoán từ tên món) |
| 2.2 ✅ | Xáo để các bộ cạnh nhau không lặp; câu lý do vi/en | `lib/wardrobe/{diversify,explain}.ts` |
| 2.3 ✅ | Tab Phối đồ: dịp, thời tiết, ghép quanh một món, số lớp | `closet/outfits/page.tsx` |
| 2.4 ✅ | Ảnh ghép chồng lớp; bộ có ảnh quần áo chưa tách nền thì xếp theo ô | `lib/wardrobe/flat-lay.ts`, `closet/outfits/{look-board,piece-glyph}.tsx` |
| 2.5 ✅ | Đổi từng món, lớp khoác, giày, phụ kiện; giữ vài món rồi trộn phần còn lại | `lib/wardrobe/edit.ts`, `closet/outfits/look-editor.tsx` |
| 2.6 ✅ | Lưu, đã mặc hôm nay, ẩn bộ không thích, "Hôm nay mặc gì" ở Home | `lib/closet-db.ts`, `lib/wardrobe/wear.ts`, `closet/outfits/look-actions.tsx`, `components/today-look.tsx` |
| 2.7 ✅ | Dạng bảng áo × quần | `lib/wardrobe/grid.ts`, `closet/outfits/outfit-grid.tsx` |

**Luật chấm điểm** (xuất phát từ `score` và `combos` gốc, trọng số để trong một file cấu hình, chỉnh theo bộ chuẩn):

- *Loại hẳn:* không có đầm hoặc áo + quần; món đang giặt; khoảng trang trọng vượt `FORMALITY_TOLERANCE`
  (trừ khi người dùng tự ghép).
- *Cộng trừ:* hợp dịp, hợp thời tiết, tương phản sáng/tối, sắc độ, giày, số lần mặc gần đây, gu trong quiz.
- *Riêng cho Việt Nam:* trời nóng trừ lớp áo ngoài và đồ ấm; trời mưa trừ giày vải, sandal da và quần dài sáng màu.
- Dáng người chỉ dùng để cộng nhẹ và giải thích, không loại món người dùng đang sở hữu.

**Kiểm chứng:** hai người trong nhóm chấm độc lập khoảng 100 bộ (mặc / không mặc) ở trang `/closet/rate`, dùng làm bộ chuẩn.
So bộ luật với thứ tự ngẫu nhiên và với bản bỏ từng thành phần (màu, thời tiết, trang trọng).

**Công cụ chấm ✅:** `closet/rate/page.tsx`, `lib/wardrobe/rating.ts`. Chọn đều theo dịp, thời tiết và ba nhóm điểm; xuất JSON và CSV.

**Họa tiết và màu áo khoác ✅:** `score.ts`. Hai món họa tiết không còn vào nhóm "Hợp nhất"; áo khoác chỏi màu với đồ bên trong bị trừ điểm.
Họa tiết đoán từ tên món rồi tới ảnh (`lib/pattern.ts`, chạy trên máy, không dùng AI), sửa được trong form. Ảnh chụp người đang mặc còn đoán nhầm khá nhiều.

**Gu trong quiz ✅:** `lib/wardrobe/taste.ts`, điểm cộng nhỏ theo màu và phong cách yêu thích.

**Chưa làm:** chấm 100 bộ ở trên, nên trọng số trong `tuning.ts` mới là ước lượng.

**Xong khi:**
- Không có bộ sai cấu trúc trong test sinh ngẫu nhiên; cùng đầu vào cho cùng kết quả.
- 40 áo × 20 quần × 8 áo khoác trả kết quả dưới 200 ms trên laptop, có giới hạn số tổ hợp.
- Nhóm "chắc chắn" có tỷ lệ "hợp" cao hơn rõ so với thứ tự ngẫu nhiên trên bộ chuẩn.

### Giai đoạn 3: Nối tủ đồ với catalog · L · *điểm khác biệt chính*

| PR | Nội dung | File chính |
|---|---|---|
| 3.1 ✅ | Tính giá trị của một món: thêm bao nhiêu bộ tốt, trùng món nào, hợp dịp nào | `lib/wardrobe/worth.ts` |
| 3.2 ✅ | Tìm lỗ hổng: thử các món giả định, chọn món mở ra nhiều bộ tốt nhất | `lib/wardrobe/gaps.ts` |
| 3.3 ✅ đã thử catalog thật | `POST /api/catalog/match`: loại, kiểu, màu, trang trọng, giới tính, giá tối đa → món thật còn hàng | `catalog_match.py`, `server/routes/catalog.py`, `server/schemas.py` |
| 3.4 ✅ đã thử catalog thật | Quy đổi món catalog sang món tủ đồ: màu chữ → hex, mùa + loại → độ ấm, tên → kiểu | `kb/wardrobe_adapter.py` |
| 3.5 ✅ thử bằng catalog giả | Nút **"Hợp với tủ đồ của tôi?"** trên từng món ở `/results` và `/chat` | `components/closet-fit.tsx`, `results/page.tsx`, `chat/page.tsx` |
| 3.6 ✅ thử bằng catalog giả | Tab Cần mua. Đã có: thử món định mua, danh sách kèm lý do, giá và link tự nhập, "Tôi đã mua" chuyển vào tủ đồ. Nút "Tìm ở shop" gọi API 3.3 để hiện món, giá, size và link | `closet/shopping/page.tsx`, `closet/shopping/shop-finds.tsx`, `wardrobe/shop-search.ts` |

- Chỉ gửi **thuộc tính** món cần tìm lên máy chủ, không gửi ảnh, tên món hay toàn bộ tủ đồ.
- Dùng lại lọc giới tính trong `retrieval.py` và gợi ý size trong `quiz/sizing.py`.
- Catalog chỉ có 119 đôi giày và 130 túi trong đồ thị. Không tìm được thì nói rõ là không có,
  không thay bằng món sai loại.
- Hiển thị "ước tính" cạnh số bộ mới, vì số này đến từ luật.

**Xong khi:** với một tủ đồ mẫu thiếu giày, hệ thống chỉ ra giày, đưa món thật còn hàng đúng giới tính và ngân sách;
bấm "Tôi đã mua" thì số bộ tăng tương ứng. Có test từ đầu đến cuối cho luồng này.

### Giai đoạn 4: Lớp AI · M

| PR | Nội dung | Khi AI lỗi |
|---|---|---|
| 4.1 (máy chủ ✅) | `stylist/vision.py`, giới hạn dung lượng và số lần gọi, hộp xin đồng ý gửi ảnh | Tắt nút, nói lý do |
| 4.2 (máy chủ ✅, tạm dừng giao diện) | `POST /api/wardrobe/tag`: đọc ảnh, điền thông tin, người dùng duyệt lại | Nhập tay |
| 4.3 ✅ (không dùng AI) | Mô tả tình huống → chọn dịp, thời tiết rồi dùng bộ ghép ở GĐ 2. Đọc câu ngay trên máy, không gửi gì đi | Người dùng tự chọn |
| 4.4 ✅ (AI trên máy) | Nhận xét thẳng về một bộ, trả dần từng chữ qua SSE sẵn có | Dùng câu lý do theo luật |
| 4.5 ✅ (AI trên máy) | "Có nên mua?": luật kết luận mua / cân nhắc / bỏ qua từ số của 3.1, AI chỉ giải thích | Vẫn hiện số liệu |

- AI chỉ nhận mã tạm (`p1`…); máy chủ kiểm tra mã và cấu trúc bộ rồi mới trả về.
- Chỉ gửi ảnh khi người dùng bấm đồng ý; máy chủ không lưu ảnh, không ghi ảnh vào log.
- Tên món và ghi chú là **dữ liệu**, không phải mệnh lệnh; đặt trong khối riêng của câu lệnh và có test chèn lệnh.
- Bắt đầu bằng nhà cung cấp API. Qwen3-VL của nhóm đọc được ảnh nhưng LoRA hiện huấn luyện cho hội thoại,
  nên cần đo riêng trước khi dùng cho việc gắn nhãn.

**Đo ngày 2026-12-26 (98 ảnh, Qwen3-VL 8B gốc, chưa LoRA):** loại món 85,7% (91,8% khi gộp túi vào phụ kiện như trong tủ đồ), độ trang trọng 66,3%.
Chưa đạt, nên hộp xin đồng ý và nút đọc ảnh ở 4.1, 4.2 chờ mô hình tốt hơn. Chi tiết: `docs/feature.md`.

**Chốt ngày 2026-12-26:** AI chỉ chạy trên máy người dùng khi họ bật máy chủ, không dùng dịch vụ trả tiền.

**Xong khi:** trên khoảng 100 ảnh đã gắn nhãn tay, đúng loại món ≥ 90% và đúng độ trang trọng ≥ 75%
(mục tiêu đề xuất, chỉnh sau lần đo đầu); không có mã món lạ nào tới giao diện; tắt khóa AI mọi trang vẫn chạy.

### Giai đoạn 5: Kế hoạch tuần và xếp vali · M

| PR | Nội dung |
|---|---|
| 5.1 ✅ | Thuật toán chọn bộ cho 1–14 ngày. Chuyến đi: ít món nhất. Ở nhà: ít lặp nhất. Có tùy chọn giặt đồ |
| 5.2 ✅ | Tab Kế hoạch: tạo, đổi từng ngày, danh sách xếp vali có đánh dấu |
| 5.3 ✅ | Món còn thiếu chuyển sang tab Cần mua |
| 5.4 ✅ (không dùng AI) | Đọc mô tả lịch trình ngay trên máy; câu nào không đọc được thì người dùng chọn dịp cho từng ngày |

Thời tiết để người dùng chọn tay ở bản đầu. API dự báo để sau, vì phải gửi địa điểm ra ngoài.

**Xong khi:** không mặc cùng áo hai ngày liền nếu còn lựa chọn khác; tủ đồ quá nhỏ thì báo rõ, không treo.

### Giai đoạn 6: Cảm hứng và nhận xét ảnh mặc · L · làm sau cùng

- **6.1 ✅** Bảng cảm hứng ở `/explore`: thêm hoặc dán ảnh, nhận ra ảnh trùng.
- **6.2 một phần** Dựng lại look bằng đồ trong tủ (đã có, theo màu); món còn thiếu khi phối đồ đã nối sang catalog và xếp theo tủ đồ; ảnh trong Explore tìm được món ở shop theo hai màu trong ảnh, dịp và thời tiết, chưa nhận ra kiểu áo quần.
- **6.3 ✅** Cắt ảnh chụp màn hình Pinterest. Chỉ xử lý ảnh người dùng tự đưa vào, **không** tự lấy dữ liệu từ Pinterest.
  Dán link thì chỉ xem ảnh hoặc bảng qua khung nhúng của Pinterest, không lưu và chưa gợi ý đồ theo ảnh đó.
- **6.4** Nhận xét ảnh soi gương. Ảnh có người nên cần đồng ý riêng cho từng lần, không lưu mặc định,
  và cấm AI nhận xét cơ thể, khuôn mặt, cân nặng. Có bộ test cho các câu bị cấm.

### Giai đoạn 7: Tài khoản và đồng bộ · L · tùy chọn

Chỉ làm khi có người dùng thật cần nhiều thiết bị. Kéo theo đăng nhập, cơ sở dữ liệu, kho ảnh riêng tư,
xóa tài khoản và chính sách dữ liệu. `store.ts` ở 1.1 nên có giao diện đủ gọn để thay phần lưu trữ sau này.

---

## 6. Chia việc gợi ý

Theo vai trò trong README; nhóm tự điều chỉnh.

| Vai trò | GĐ 0–1 | GĐ 2–3 | GĐ 4–6 |
|---|---|---|---|
| Dữ liệu / KB | Catalog thật, duyệt `ITEM_SUBTYPE` | 3.3, 3.4, bộ chuẩn 100 bộ | Bộ ảnh gắn nhãn |
| Model / Stylist | Xuất vocab sang TS | Luật chấm điểm 2.1, 3.1, 3.2 | 4.1–4.5, 6.2, 6.4 |
| Retrieval / UI / API | 1.1–1.5 | 2.3–2.6, 3.5, 3.6 | GĐ 5, 6.1, 6.3 |

**Thiếu nguồn lực thì cắt theo thứ tự:** 7 → 6 → 2.7 → 5.4 → 4.4. Giữ lại 1, 2, 3 và 4.2.

Các tính năng này nằm ngoài phạm vi v3.1-lite. Nếu dự án còn phải chấm điểm theo `Kien_truc_v3.1.md` §8,
hoàn thành 4 ablation bắt buộc trước, vì tủ đồ không thay được phần đó.

---

## 7. Rủi ro

| Rủi ro | Mức | Cách xử lý |
|---|---|---|
| Dùng nhầm mã từ bản mới hơn hoặc thiếu ghi nguồn | Vừa | Chỉ lấy từ `third_party/`; dòng ghi nguồn ở đầu file (§2.4) |
| Mã gốc viết rất nén, khó bảo trì | Vừa | Chuyển từng nhóm hàm, so kết quả rồi mới chỉnh (§2.3) |
| Catalog thật chưa tải được | Cao | Chặn GĐ 3; xử lý ở GĐ 0 |
| Mất tủ đồ khi xóa dữ liệu trình duyệt | Cao | Xuất/nhập, xin lưu trữ bền (`navigator.storage.persist`), nhắc sao lưu |
| Ảnh riêng tư bị gửi đi ngoài ý muốn | Cao | Đồng ý rõ ràng, không lưu, không ghi log |
| Người dùng ngại nhập đồ | Cao | Tủ đồ mẫu để thử ngay, thêm nhiều ảnh một lượt, thêm từ catalog chỉ một chạm |
| Luật chấm màu sai với đồ họa tiết | Vừa | Trường `pattern`, cho sửa tay |
| Enum lệch giữa Python và TypeScript | Vừa | File sinh tự động và test |
| Catalog ít giày, túi | Vừa | Báo không có; ưu tiên bổ sung dữ liệu |
| Chi phí AI | Vừa | Gộp ảnh, giới hạn lượt, lưu kết quả đã đọc |

---

## 8. Đo thành công

| Chỉ số | Cách đo |
|---|---|
| Chất lượng ghép bộ | Tỷ lệ "hợp" trong 10 bộ đầu trên bộ chuẩn |
| Đọc ảnh đúng | So với nhãn tay theo từng trường |
| Vòng lặp mua sắm | Tỷ lệ món thiếu tìm được món thật đúng loại, đúng giá |
| Không làm hỏng KB | FITB recall@5, coverage, coherence giữ nguyên mốc |
| Dùng thử | 5–8 người thêm 10 món và chọn được một bộ mà không cần hướng dẫn |

## 9. Việc đầu tiên

1. Thêm khoảng 30 món đồ thật, hai người chấm 100 bộ ở `/closet/rate`, rồi chỉnh trọng số theo file JSON (GĐ 2).
2. Đặt `HF_TOKEN`, tải catalog, chạy lại test.
3. Mở PR từ vựng và Vitest (cuối GĐ 0), rồi PR 1.1.

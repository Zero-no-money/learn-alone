---
name: uet-study-compiler
description: >-
  Use when a VNU-UET Computer Science student asks to compile course PDF slides/textbooks
  into structured study lessons, visual diagrams, and UET-standard 10-point practice exams
  for the local UET CS Study Hub app (at C:\Users\Acer\.gemini\antigravity\scratch\uet-cs-study-hub),
  or to generate targeted weak-topic exams from data/weak-topics.json.
---

# UET CS Study Compiler

Biên soạn tài liệu học phần Khoa học Máy tính (Trường Đại học Công nghệ – ĐHQGHN / VNU-UET) thành gói học liệu chuẩn hóa theo chuẩn **"CÔ ĐỌNG TỐI ĐA — SCANNABLE"** cho ứng dụng **UET CS Study Hub** (`C:\Users\Acer\.gemini\antigravity\scratch\uet-cs-study-hub\content\courses\<courseId>\`).

Trước khi ghi file, luôn đọc nhanh 2 tài liệu tham chiếu đi kèm:
- [uet-cs-catalog.md](./references/uet-cs-catalog.md): danh mục mã học phần KHMT UET, giáo trình gốc và hình thức đề thi đặc trưng.
- [content-schema.md](./references/content-schema.md): cấu trúc JSON chính xác (bao gồm `kind: "svg"` inline) và các quy tắc kiểm định bắt buộc.

---

## Quy trình 5 bước bắt buộc

### Bước 1: Nhận diện môn UET, Lọc sắc bén & Kiểm kê toàn bộ PDF (Zero-Omission, Zero-Fluff)
1. Xác định mã học phần UET (vd: `INT2210`, `MAT1093`, `INT2214`...) và thư mục đích `content/courses/<courseId>/` (lowercase kebab-case).
2. Đọc **toàn bộ các trang PDF** sinh viên gửi (dùng `read_file` trên PDF; nếu dài thì đọc theo từng lô để không bỏ sót nội dung nào).
3. **Lọc kiến thức sắc bén (Phân biệt Trọng tâm thi cử vs Kiến thức nền):**
   - Giữ **100%** định nghĩa, định lý, điều kiện biên, công thức, thuật toán và dạng bài tập ra thi UET.
   - **Loại bỏ triệt để** các đoạn kể chuyện lan man, dẫn dắt rườm rà, nội dung lặp lại hoặc chi tiết ngoài trọng tâm từ tài liệu/nguồn tra cứu (chỉ giữ lại ý lõi phục vụ hiểu bản chất và giải bài).
4. Lập **Coverage Map**: liệt kê đầy đủ mọi chủ đề cốt lõi kèm dải số trang chính xác (`"tr. 12–15"`).
5. **Bảo toàn tiến độ khi cập nhật môn đã có:** Nếu `course.json` đã tồn tại, đọc các file cũ trước, **giữ nguyên `lesson.id`, `section.id`, `question.id` của phần cũ**, chỉ cập nhật nội dung để không mất tiến độ và Sổ lỗi sai trong `data/study_state.db`.

### Bước 2: Tra cứu & Đối chiếu nguồn học thuật chuẩn đại học
1. Dùng `search_web` kiểm chứng lại kiến thức cập nhật và đối chiếu với nguồn chuẩn đại học uy tín (MIT OCW, Stanford CS, UC Berkeley, giáo trình gốc trong `uet-cs-catalog.md`).
2. Đăng ký từng nguồn uy tín vào `course.json -> references[]` với `id` ổn định, tiêu đề, tác giả/tổ chức và URL kiểm chứng.

### Bước 3: Biên soạn Bài học chuẩn "CÔ ĐỌNG TỐI ĐA — SCANNABLE" (Cheat-sheet cao cấp)
Mọi bài học biên soạn mới hoặc viết lại **bắt buộc tuân thủ 4 nguyên tắc vàng** sau:

1. **Cấm viết đoạn văn dài (> 2 dòng):**
   - Không viết đoạn văn xuôi dài quá 2 dòng. Tách mọi ý giải thích thành gạch đầu dòng ngắn gọn, **in đậm từ khóa chính** ngay đầu mỗi ý.
   - Dùng mũi tên logic (`→`, `⇒`, `⇔`) thay cho câu văn giải thích rườm rà.

2. **Tách bạch Công thức và Chứng minh:**
   - Phần **Định nghĩa / Định lý** chỉ nêu: **Tên gọi** + **Công thức cốt lõi** (`$$...$$`) + **1 dòng giải thích trực giác** (bản chất hình học hoặc thực tế).
   - Toàn bộ phần **chứng minh dài dòng** (chứng minh phản chứng, quy nạp, biến đổi dài...) **KHÔNG** viết tràn vào nội dung chính mà **bắt buộc** gói gọn vào thẻ thu gọn HTML:
     ```html
     <details>
     <summary>Xem chứng minh chi tiết</summary>

     - Bước 1: ...
     - Bước 2: ...

     </details>
     ```
     *(Lưu ý: luôn để 1 dòng trống sau `</summary>` và trước `</details>` để Markdown và LaTeX bên trong render chuẩn xác.)*

3. **Cấu trúc cố định 3 phần cho mỗi mục nhỏ (`### ...`):**
   - 🎯 **Bản chất:** 1 câu ngắn gọn giải thích khái niệm/định lý này dùng để làm gì.
   - 📐 **Công thức / Thuật toán:** Khối toán học `$$...$$` hoặc quy trình giải từng bước (`Bước 1 → Bước 2 → Bước 3`).
   - ⚠️ **Bẫy hay gặp (Sổ lỗi sai):** 1–2 gạch đầu dòng chỉ đúng lỗi sinh viên UET hay mắc khi làm bài.

4. **Phân tách nguồn trong `blocks[]`:**
   - `"sourceType": "slide"`: bắt buộc có `slidePages` + `sourceFile`; trình bày chuẩn xác nội dung trọng tâm từ slide lớp.
   - `"sourceType": "university_reference"`: bắt buộc có `referenceIds` (khớp `course.references`); chỉ đưa **công cụ giải nhanh, bảng tóm tắt, ví dụ chạy tay siêu gọn hoặc đối chiếu chuẩn ĐH** — tránh lặp lại lý thuyết slide.

5. **Quy chuẩn Minh họa Trực quan (`diagrams[]`) — BẮT BUỘC SVG Dark-Mode đồng bộ (Brilliant.org × Linear):**
   - **Tuyệt đối KHÔNG dùng ảnh nền trắng (`#FFFFFF`)** đặt trên giao diện Dark Mode.
   - Ưu tiên dùng **`kind: "svg"` (Inline SVG)** với `panels[]` (chia 2 cột đối chiếu trực quan, vd: Hình A | Hình B) hoặc `svg` đơn, nền `transparent` hoặc `#0D0D10`.
   - **Bảng màu SVG bắt buộc:**
     - Hệ trục tọa độ & lưới: nét mảnh `1px`, màu `rgba(255, 255, 255, 0.15)` (hoặc `#ffffff` với `stroke-opacity="0.15"`).
     - Vector, đường cong, mặt phẳng, điểm nhấn: dùng Neon dịu mắt có độ tương phản cao trên nền tối: Cyan `#38BDF8`, Emerald `#34D399`, Amber `#FBBF24`, Violet `#A78BFA`, Rose `#FB7185` (cho phản ví dụ/cảnh báo).
     - Chữ chú thích: font `Inter, system-ui, sans-serif` (công thức dùng `JetBrains Mono, monospace`), màu `#E4E4E7` / `#A1A1AA`.
   - **Chống cắt chữ & lặp tiêu đề:**
     - **KHÔNG** đặt tiêu đề lặp lại bên trong SVG (đã có `title` ở thanh header thẻ minh họa).
     - Chừa lề an toàn tối thiểu `18px` quanh 4 cạnh `viewBox`, căn `text-anchor` chuẩn (`start` / `middle` / `end`) để **không bao giờ tràn khung hay cắt chữ**.
   - **Hiệu ứng vẽ nét:** Gắn `class="svg-draw"` cho các đường vector / đường cong chính và `class="svg-fade"` cho đầu mũi tên/nhãn để tự động chạy nét mượt khi sinh viên cuộn tới.
   - Với sơ đồ luồng/cây/đồ thị đơn giản có thể dùng `kind: "mermaid"` (đặt nhãn có ký tự đặc biệt trong dấu ngoặc kép `["..."]`). Nếu lưu file `.svg` trong `assets/`, vẫn phải tuân thủ 100% quy chuẩn nền tối trong suốt/Obsidian trên.

6. Mỗi mục có `examTips[]` ngắn gọn (1–2 dòng/mẹo) và **1–2 câu `activeRecall[]`** xoáy đúng bẫy thi UET.

### Bước 4: Biên soạn Đề luyện tập chuẩn UET (Thang điểm 10.0)
1. Đặt hình thức đề sát môn học tại UET (`durationMinutes`: 60/75/90/120, `examStyle`: `"open_book"` hoặc `"closed_book"`, `totalPoints`: `10.0`).
2. Phân tầng 3 mức độ: `foundation` (nền tảng) → `application` (vận dụng) → `advanced` (phân loại điểm 9–10).
3. Kết hợp hợp lý 3 kiểu câu hỏi: `"mcq"`, `"true_false_explain"`, và `"essay"`.
4. Mỗi câu bắt buộc có:
   - `solutionMarkdown`: lời giải mạch lạc từng bước chuẩn đại học (cô đọng, rõ từng bước ăn điểm).
   - `rubric[]`: tổng `rubric[].points == question.points`, và tổng `questions[].points == exam.totalPoints` (`10.0`).
   - `relatedLessonId` & `relatedSectionId` trỏ về đúng mục lý thuyết.
5. **Chế độ sinh đề ôn lỗi sai:** Khi sinh viên yêu cầu ôn điểm yếu, đọc `C:\Users\Acer\.gemini\antigravity\scratch\uet-cs-study-hub\data\weak-topics.json`, tạo đề mới tập trung **70–80% số điểm vào các `conceptTags` có lỗi tồn**.

### Bước 5: Kiểm định bắt buộc trước khi bàn giao
Chạy lệnh sau tại thư mục dự án:
```powershell
python scripts/validate_content.py
```
- Chỉ báo hoàn tất khi lệnh thoát mã `0` và in `[OK]` cho môn vừa biên soạn.
- Nhắc sinh viên bấm **"Làm mới"** trên Dashboard của UET CS Study Hub để xem ngay bài học và đề thi mới.

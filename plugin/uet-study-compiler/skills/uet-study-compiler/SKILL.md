---
name: uet-study-compiler
description: >-
  Use when a VNU-UET Computer Science student asks to compile course PDF slides/textbooks
  into structured study lessons, visual diagrams, and UET-standard 10-point practice exams
  for the local UET CS Study Hub app (at C:\Users\Acer\.gemini\antigravity\scratch\uet-cs-study-hub),
  or to generate targeted weak-topic exams from data/weak-topics.json.
---

# UET CS Study Compiler (Learn Alone)

Biên soạn tài liệu học phần Khoa học Máy tính (Trường Đại học Công nghệ – ĐHQGHN / VNU-UET) thành gói học liệu chuẩn hóa theo chuẩn **"CÔ ĐỌNG TỐI ĐA — SCANNABLE"** cho ứng dụng **Learn Alone** (`C:\Users\Acer\.gemini\antigravity\scratch\uet-cs-study-hub\content\courses\<courseId>\`, web tĩnh GitHub Pages: `https://zero-no-money.github.io/learn-alone/`).

Trước khi ghi file, luôn đọc nhanh 2 tài liệu tham chiếu đi kèm:
- [uet-cs-catalog.md](./references/uet-cs-catalog.md): danh mục mã học phần KHMT UET, giáo trình gốc và hình thức đề thi đặc trưng.
- [content-schema.md](./references/content-schema.md) & schema chuẩn hóa tại `content/schema/learn-alone.schema.json`: cấu trúc JSON chính xác (bao gồm `kind: "svg"` inline, `interactiveSpec`, `themeKey`, `isCombined`) và các quy tắc kiểm định bắt buộc.

---

## Quy trình 5 bước bắt buộc

### Bước 1: Nhận diện môn học theo tên tự nhiên, Lọc sắc bén & Kiểm kê tài liệu (Zero-Omission, Zero-Fluff)
1. **Nhận diện theo tên môn tự nhiên (KHÔNG yêu cầu mã môn):** Sinh viên sẽ gọi môn học bằng tên tự nhiên trong prompt (vd: *"Môn Đại Số"*, *"Môn Tư Duy Tính Toán"*, *"Môn Hệ Điều Hành"*). Tự tạo thư mục đích `content/courses/<slug>/` (lowercase kebab-case, vd: `dai-so`, `tu-duy-tinh-toan`) và điền `id` / `code` / `credits` nội bộ vào `course.json` (các trường kỹ thuật này chỉ dùng nội bộ cho schema, **không hiển thị** ra giao diện).
2. **Không viết lời dẫn hành chính thừa:** Đặt `title` ngắn gọn, rõ ràng theo đúng tên môn/chương; để trống `description`, `semester` và không viết lời mở đầu kiểu *"Biên soạn đầy đủ..."*, *"Học phần..."*, *"Nắm chắc..."* — tập trung 100% vào kiến thức cần học.
3. Đọc **toàn bộ các trang PDF** sinh viên gửi (dùng `read_file` trên PDF; nếu dài thì đọc theo từng lô để không bỏ sót nội dung nào).
3. **Lọc kiến thức sắc bén & Tự động phân loại + giải File Lý thuyết vs File Bài tập (Zero-Omission, Zero-Fluff):**
   - **Quy tắc bắt buộc tự động cho mọi chương về sau (không cần nhắc lại):**
     - **File slide / giáo trình lý thuyết:** Dùng để soạn `lessons/*.json` (Lý thuyết 4 khối, Minh họa trực quan `interactiveSpec`) và `exams/*.json` (Đề luyện).
     - **File chỉ chứa bài tập (phiếu bài tập / đề bài, kể cả khi chưa có lời giải sẵn):** Tuyệt đối **KHÔNG trộn** vào phần lý thuyết; phải tự động bóc tách toàn bộ câu hỏi, giải từng câu trong `content/courses/<courseId>/exercises.json`. Giữ nguyên mã bài, đề bài và liên kết bài học. Bài nhiều ý dùng `stem` và `subQuestions[]`, mỗi ý có `solution` riêng. Không cần tạo `hint`.
     - **Lời giải bài tập** dùng `{"steps":[{"stepTitle":"…","content":"…"}],"finalAnswer":"…"}` (hiển thị chung trong **1 khung duy nhất** trên web). Trình bày **súc tích, đủ ý, không lan man** (ưu tiên 2–4 bước gọn gàng): bỏ lời dẫn sáo rỗng và không lặp nguyên văn định nghĩa sách; giữ đủ lý do chọn phương pháp, điều kiện áp dụng và mọi phép biến đổi trung gian bằng KaTeX/mũi tên (`→`, `⇒`). Khi giải hệ ghi rõ phép biến đổi hàng, ẩn tự do, thế ngược; khi tích phân từng phần nêu lý do chọn $u,dv$. Các công thức `$$...$$` dài (>95 ký tự) bắt buộc ngắt dòng bằng `\begin{aligned}...\end{aligned}`. Mọi mục bài học (100%) phải có `diagrams[]` SVG `var(--svg-*)`, và mọi bài tập có hình gốc hoặc có thể minh họa hình học/đồ thị/vật lý/vector/xác suất bắt buộc thêm `diagram: { title, svg, caption }`.
     - **Giữ sạch ranh giới cập nhật & trạng thái trống:** Nếu không có file bài tập riêng đính kèm thì để trống kho bài tập của chương (**không tự tạo hoặc tự bịa `exercises.json`**); nếu sinh viên chỉ gửi file bài tập cho chương cũ đã có bài thì giữ nguyên `lessons/*.json` và `exams/*.json`, chỉ tạo/cập nhật `exercises.json`.
   - Giữ **100%** định nghĩa, định lý, điều kiện biên, công thức, thuật toán và dạng bài tập ra thi UET.
   - **Loại bỏ triệt để** các đoạn kể chuyện lan man, dẫn dắt rườm rà, nội dung lặp lại hoặc chi tiết ngoài trọng tâm.
   - **Không chèn số trang tài liệu / mã bài tập sách** (`tr. 10–14`, `Slide tr. 17`, `BT Mục 1 Câu 8`...) vào tiêu đề, nội dung bài học hay chú thích minh họa — biên soạn như một trang học tập độc lập, sạch sẽ (chỉ giữ trường `slidePages` làm metadata nội bộ của JSON theo schema).
4. **Bảo toàn tiến độ khi cập nhật môn đã có:** Nếu `course.json` đã tồn tại, đọc các file cũ trước, **giữ nguyên `lesson.id`, `section.id`, `question.id` của phần cũ** để không mất tiến độ và Sổ lỗi sai trong `data/study_state.db`.

### Bước 2: Tra cứu & Đối chiếu nguồn học thuật chuẩn đại học
1. Dùng `search_web` kiểm chứng lại kiến thức cập nhật và đối chiếu với nguồn chuẩn đại học uy tín (MIT OCW, Stanford CS, UC Berkeley, giáo trình gốc trong `uet-cs-catalog.md`).
2. Đăng ký từng nguồn uy tín vào `course.json -> references[]` với `id` ổn định, tiêu đề, tác giả/tổ chức và URL kiểm chứng.

### Bước 3: Biên soạn Bài học chuẩn "CÔ ĐỌNG TỐI ĐA — SCANNABLE" (Cheat-sheet cao cấp)
Mọi bài học biên soạn mới hoặc viết lại **bắt buộc tuân thủ 6 nguyên tắc vàng** sau:

1. **Cấm viết đoạn văn dài (> 2 dòng) & Cấm viết tắt kiến thức gây khó hiểu:**
   - Không viết đoạn văn xuôi dài quá 2 dòng. Tách mọi ý giải thích thành gạch đầu dòng ngắn gọn, **in đậm từ khóa chính** ngay đầu mỗi ý.
   - Dùng mũi tên logic (`→`, `⇒`, `⇔`) thay cho câu văn giải thích rườm rà.
   - **Tuyệt đối không dùng từ viết tắt chuyên môn khó hiểu** (như `GVR`, `VTR`, `ĐLTT`, `BT`, `tr.`...) — luôn viết rõ ràng đầy đủ: **giá trị riêng**, **vector riêng**, **độc lập tuyến tính**, **bài tập**...
   - **Quy chuẩn đặt tên bài học (`lesson.title` & `comparisonTable.title`):** Tên bài học phải đặt ngắn gọn, tự nhiên; **TUYỆT ĐỐI KHÔNG** gắn kèm số mục giáo trình trong ngoặc đơn ở cuối tên bài (ví dụ cấm ghi kiểu `(6.1 & 6.4)`, `(Mục 2.1)` hay `(2.1)`).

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
     *(Luôn để 1 dòng trống sau `</summary>` và trước `</details>` để Markdown và LaTeX bên trong render chuẩn xác.)*

3. **Cấu trúc cố định cho mỗi mục nhỏ (`### ...`) — BẮT BUỘC có Ví dụ đặc trưng & KHÔNG dùng emoji làm gạch đầu dòng:**
   - **Bản chất:** 1 câu ngắn gọn giải thích khái niệm/định lý này dùng để làm gì.
   - **Công thức cốt lõi / Thuật toán giải nhanh:** Khối toán học `$$...$$` hoặc quy trình giải từng bước đánh số (`1. ...`, `2. ...`, `3. ...`).
   - **Ví dụ đặc trưng `[Mức 1/2/3: ...]`:** 1 (hoặc vài) ví dụ số liệu cụ thể, giải ngắn gọn 2–3 bước ngay bên dưới để sinh viên hiểu ngay cách dùng công thức/định lý.
   - **Bẫy hay gặp:** 1–2 gạch đầu dòng chỉ đúng lỗi sinh viên hay mắc khi làm bài.

4. **An toàn cú pháp LaTeX trong JSON:**
   - Mọi lệnh LaTeX bắt đầu bằng `\t`, `\b`, `\f`, `\r`, `\n` (`\\times`, `\\to`, `\\text`, `\\theta`, `\\begin`, `\\mathbf`, `\\frac`, `\\right`, `\\mathbb`, `\\ne`) **bắt buộc phải thoát dấu gạch chéo kép (`\\\\`)** trong JSON để không bị biến thành ký tự điều khiển Tab/Backspace/FormFeed.

5. **Quy chuẩn Minh họa Trực quan (`diagrams[]`) — BẮT BUỘC SVG đồng bộ Sáng/Tối (`var(--svg-*)`):**
   - **Tuyệt đối KHÔNG dùng ảnh nền trắng (`#FFFFFF`)** hoặc hardcode mã màu chỉ hợp Dark Mode.
   - Ưu tiên dùng **`kind: "svg"` (Inline SVG)** với `panels[]` (chia 2 cột đối chiếu trực quan) hoặc `svg` đơn, nền trong suốt để thẻ `.svg-subcard` tự động đồng bộ nền Sáng/Tối (`#13151a` ở Dark Mode, `#f1f5f9` ở Light Mode).
   - **Bảng màu biến CSS SVG bắt buộc:**
     - Hệ trục tọa độ, lưới & nhãn: `var(--svg-grid)`, `var(--svg-axis)`, `var(--svg-axis-arrow)`, `var(--svg-origin)`, `var(--svg-text)`, `var(--svg-text-muted)`.
     - Vector, đường cong, mặt phẳng, điểm nhấn: `var(--svg-u)`, `var(--svg-au)`, `var(--svg-v)`, `var(--svg-av)`, `var(--svg-plane-fill-a)`, `var(--svg-plane-stroke)`.
     - Chữ chú thích: font `Inter, system-ui, sans-serif` (công thức dùng `JetBrains Mono, monospace`).
     - **BẮT BUỘC dùng chuẩn tương tác tách dữ liệu `panels[].interactiveSpec`** cho mọi môn/chương mới (`mode: "slider-states"` hoặc `"toggle-states"`, `label`, `defaultIndex`, và mảng `states[] >= 2` gồm `{ label, value, badge?, caption?, svg }`) để UI tự render thanh trượt & nút chọn nhanh mà không cần viết thêm JS riêng cho từng bài. (Các legacy preset `eigen-r2`, `dot-drag` vẫn giữ tương thích).
     - Tuyệt đối tuân thủ `content/schema/learn-alone.schema.json` (có thể gán `course.themeKey` trong `["indigo","cyan","emerald","amber","rose","violet"]` và `"isCombined": true` cho đề thi tổng hợp).
   - **Chống cắt chữ & lặp tiêu đề:**
     - **KHÔNG** đặt tiêu đề lặp lại bên trong SVG, **KHÔNG** ghi số trang tài liệu lên nhãn SVG.
     - Chừa lề an toàn tối thiểu `18px` quanh 4 cạnh `viewBox`, căn `text-anchor` chuẩn để **không bao giờ tràn khung hay cắt chữ**.
   - **Hiệu ứng vẽ nét:** Gắn `class="svg-draw"` cho các đường vector / đường cong chính và `class="svg-fade"` cho đầu mũi tên/nhãn.

6. Mỗi mục có `examTips[]` ngắn gọn (1–2 dòng/mẹo) và **1–2 câu `activeRecall[]`** kiểm tra hiểu bản chất.

7. **Bảng đối chiếu nhanh (`comparisonTable`) ở cuối mỗi bài học:**
   - Bắt buộc có 3 cột cố định: `["Khái niệm", "Điều kiện / Bản chất", "Dấu hiệu nhận biết & Cách tìm khi thi"]`.
   - Tổng hợp 4–5 cặp khái niệm dễ nhầm trong bài học để sinh viên ôn nhanh và tìm kiếm tức thời qua `Ctrl+K`.

8. **Tương tác Ví dụ đặc trưng (tùy chọn nâng cao trong `static/js/example_generators.js`):**
   - Với các ví dụ tính toán cốt lõi, bổ sung bộ sinh bài toán cùng dạng (`GENERATORS`) + `quickCheck` để hỗ trợ nút **`🔄 Đổi số luyện thêm`** và **`Kiểm tra nhanh đáp án`**.
   - Regex trong `matchExampleGenerator()` phải khoanh vùng chặt theo tiêu đề/ngữ cảnh môn, tuyệt đối không để mẫu của chương này lọt sang chương khác.

### Bước 4: Biên soạn Đề luyện tập chuẩn UET (Thang điểm 10.0)
1. Đặt hình thức đề sát môn học tại UET (`durationMinutes`: 60/75/90/120, `examStyle`: `"open_book"` hoặc `"closed_book"`, `totalPoints`: `10.0`).
2. Phân tầng 3 mức độ: `foundation` (nền tảng) → `application` (vận dụng) → `advanced` (phân loại điểm 9–10).
3. Kết hợp hợp lý 3 kiểu câu hỏi: `"mcq"`, `"true_false_explain"`, và `"essay"`.
4. Mỗi câu bắt buộc có:
   - `solutionMarkdown`: lời giải mạch lạc từng bước chuẩn đại học, không viết tắt khó hiểu.
   - `rubric[]`: tổng `rubric[].points == question.points`, và tổng `questions[].points == exam.totalPoints` (`10.0`).
   - `relatedLessonId` & `relatedSectionId` trỏ về đúng mục lý thuyết.
5. **Chế độ sinh đề ôn lỗi sai:** Khi sinh viên yêu cầu ôn điểm yếu, đọc `C:\Users\Acer\.gemini\antigravity\scratch\uet-cs-study-hub\data\weak-topics.json`, tạo đề mới tập trung **70–80% số điểm vào các `conceptTags` có lỗi tồn**.

### Bước 5: Kiểm định & Đồng bộ GitHub Pages trước khi bàn giao
Chạy tuần tự các lệnh sau tại thư mục dự án (`C:\Users\Acer\.gemini\antigravity\scratch\uet-cs-study-hub`):
```powershell
python scripts/build_static_manifest.py
python scripts/validate_content.py
python -m unittest discover -s tests
```
- Chỉ báo hoàn tất khi `build_static_manifest.py` cập nhật xong `content/manifest.json`, `validate_content.py` in `[OK]` cho toàn bộ các môn và bộ unit test đạt `OK`.
- Commit và đẩy lên nhánh `main` (`git push origin main`) để trang web tĩnh **Learn Alone** (`https://zero-no-money.github.io/learn-alone/`) tự động cập nhật bản mới nhất.

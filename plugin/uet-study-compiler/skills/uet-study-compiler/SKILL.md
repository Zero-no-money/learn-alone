---
name: uet-study-compiler
description: >-
  Use when a VNU-UET Computer Science student asks to compile course PDF slides/textbooks
  into structured study lessons, visual diagrams, and UET-standard 10-point practice exams
  for the local UET CS Study Hub app (at C:\Users\Acer\.gemini\antigravity\scratch\uet-cs-study-hub),
  or to generate targeted weak-topic exams from data/weak-topics.json.
---

# UET CS Study Compiler

Biên soạn tài liệu học phần Khoa học Máy tính (Trường Đại học Công nghệ – ĐHQGHN / VNU-UET) thành gói học liệu chuẩn hóa cho ứng dụng **UET CS Study Hub** (`C:\Users\Acer\.gemini\antigravity\scratch\uet-cs-study-hub\content\courses\<courseId>\`).

Trước khi ghi file, luôn đọc nhanh 2 tài liệu tham chiếu đi kèm:
- [uet-cs-catalog.md](./references/uet-cs-catalog.md): danh mục mã học phần KHMT UET, giáo trình gốc và hình thức đề thi đặc trưng.
- [content-schema.md](./references/content-schema.md): cấu trúc JSON chính xác và các quy tắc kiểm định bắt buộc.

---

## Quy trình 5 bước bắt buộc

### Bước 1: Nhận diện môn UET & Kiểm kê toàn bộ PDF (Zero-Omission Coverage First)
1. Xác định mã học phần UET (vd: `INT2210`, `INT2214`, `INT2211`...) và thư mục đích `content/courses/<courseId>/` (lowercase kebab-case, vd: `int2214-os`).
2. Đọc **toàn bộ các trang PDF** sinh viên gửi (dùng `read_file` trên file PDF; nếu PDF nhiều trang, đọc theo từng lô để không bỏ sót trang nào).
3. Lập **Coverage Map**: liệt kê đầy đủ mọi chủ đề, định nghĩa, định lý, điều kiện biên, thuật toán, ví dụ quan trọng kèm dải số trang chính xác (`"tr. 12–15"`).
4. **Bảo toàn tiến độ khi cập nhật môn đã có:** Nếu `course.json` đã tồn tại, đọc các file cũ trước, **giữ nguyên `lesson.id`, `section.id`, `question.id` của phần cũ**, chỉ bổ sung hoặc cập nhật nội dung mới để không làm mất tiến độ và Sổ lỗi sai trong `data/study_state.db`.

### Bước 2: Tra cứu & Đối chiếu nguồn học thuật chuẩn đại học
1. Dùng `search_web` kiểm chứng lại kiến thức cập nhật và đối chiếu với nguồn CS đại học uy tín cho đúng môn học (MIT OCW, Stanford CS, UC Berkeley, giáo trình gốc trong `uet-cs-catalog.md`, RFC / tài liệu chính thức).
2. Đăng ký từng nguồn uy tín đã đối chiếu vào `course.json -> references[]` với `id` ổn định (vd: `"ref-ostep"`, `"ref-mit6006"`), tiêu đề, tác giả/tổ chức và URL kiểm chứng.

### Bước 3: Biên soạn Bài học theo khối gắn nguồn (`blocks[]`) + Minh họa
1. Chia môn thành các bài học hợp lý (`lessons/<lessonId>.json`) theo thứ tự sư phạm và khai báo trong `course.json -> lessonOrder[]`.
2. Trong mỗi `section`, **tách rõ từng khối kiến thức trong `blocks[]`**:
   - Khối `"sourceType": "slide"`: **bắt buộc** có `slidePages` (vd: `"tr. 5–9"`) và `sourceFile`, phản ánh trung thực, đầy đủ toàn bộ ý cốt lõi và điều kiện biên từ tài liệu lớp.
   - Khối `"sourceType": "university_reference"`: **bắt buộc** có `referenceIds` (khớp với `course.references`), dùng để giảng trực giác dễ hiểu, bổ sung ví dụ chạy tay từng bước (dry-run), code mẫu chạy được, hoặc đối chiếu chuẩn đại học cập nhật.
3. Công thức toán viết bằng **LaTeX** (`$...$` nội dòng, `$$...$$` khối). Code có gắn ngôn ngữ rõ (` ```cpp `, ` ```sql `, ` ```python `...).
4. **Minh họa trực quan (`diagrams[]`):**
   - Dùng `kind: "mermaid"` cho cây, đồ thị, sơ đồ luồng, FSM, ER diagram, kiến trúc. Luôn đặt nhãn có ký tự đặc biệt trong dấu ngoặc kép `["..."]` để tránh lỗi cú pháp Mermaid.
   - Khi khái niệm cần hình minh họa trực quan hơn sơ đồ chữ (ví dụ bố cục bộ nhớ ảo, kiến trúc pipeline, đồ thị minh họa hình học), tạo ảnh bằng `image-generator` hoặc vẽ SVG sắc nét lưu vào `content/courses/<courseId>/assets/` và tham chiếu bằng `kind: "image"`, `assetPath: "<filename>"`.
5. Mỗi mục nên có `examTips[]` (các bẫy sinh viên UET hay vấp khi thi) và **1–2 câu `activeRecall[]`** kiểm tra hiểu bản chất.

### Bước 4: Biên soạn Đề luyện tập chuẩn UET (Thang điểm 10.0)
1. Đặt hình thức đề sát môn học tại UET (`durationMinutes`: 60/75/90/120, `examStyle`: `"open_book"` hoặc `"closed_book"`, `totalPoints`: `10.0`).
2. Phân tầng rõ 3 mức độ: `foundation` (nền tảng) → `application` (vận dụng) → `advanced` (phân loại điểm 9–10).
3. Kết hợp hợp lý 3 kiểu câu hỏi: `"mcq"`, `"true_false_explain"`, và `"essay"` (chứng minh, chạy tay thuật toán, vẽ bảng/ER, viết SQL/code + phân tích độ phức tạp).
4. Mỗi câu bắt buộc có:
   - `solutionMarkdown`: lời giải đầy đủ, trình bày mạch lạc từng bước chuẩn đại học (không bỏ tắt bước).
   - `rubric[]`: chia điểm chi tiết từng ý (`0.25`, `0.5`, `0.75`, `1.0`...) sao cho **tổng `rubric[].points == question.points`**, và **tổng `questions[].points == exam.totalPoints` (`10.0`)**.
   - `relatedLessonId` & `relatedSectionId` trỏ về đúng phần lý thuyết để sinh viên nhảy thẳng về ôn lại khi làm sai.
5. **Chế độ sinh đề ôn lỗi sai:** Khi sinh viên yêu cầu ôn điểm yếu, đọc `C:\Users\Acer\.gemini\antigravity\scratch\uet-cs-study-hub\data\weak-topics.json`, tạo file đề mới `exams/<examId>.json` tập trung **70–80% số điểm vào các `conceptTags` có lỗi tồn** và **20–30% câu liên kết**.

### Bước 5: Kiểm định bắt buộc trước khi bàn giao
Chạy lệnh sau tại thư mục dự án:
```powershell
python scripts/validate_content.py
```
- Chỉ báo hoàn tất khi lệnh thoát mã `0` và in `[OK]` cho môn vừa biên soạn.
- Nhắc sinh viên bấm **"↻ Làm mới học liệu"** trên Dashboard của UET CS Study Hub để xem ngay bài học và đề thi mới.

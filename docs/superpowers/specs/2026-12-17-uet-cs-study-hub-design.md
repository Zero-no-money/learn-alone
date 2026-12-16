# Thiết kế Hệ thống: UET CS Study Hub

**Ngày:** 2026-12-17  
**Đối tượng sử dụng:** Sinh viên ngành Khoa học Máy tính – Trường Đại học Công nghệ, ĐHQGHN (VNU-UET)  
**Trạng thái:** Đã duyệt

---

## 1. Mục tiêu & Lý do xây dựng (Intent & The Why)

Sinh viên ngành Khoa học Máy tính (KHMT) tại UET thường học từ các file PDF (slide bài giảng, giáo trình tiếng Anh hoặc song ngữ) có mật độ kiến thức dày đặc: công thức toán, chứng minh định lý, thuật toán, đoạn code và sơ đồ hệ thống. Khi tự học hoặc ôn thi, sinh viên gặp 4 vướng mắc chính:

1. Slide trên lớp cô đọng, khó hình dung bản chất nếu không đối chiếu thêm giáo trình/nguồn chuẩn đại học, nhưng tự tìm lại rất mất thời gian.
2. Nếu nhờ AI tóm tắt rời rạc trong khung chat thì dễ bị sót ý thi, thiếu dấu vết kiểm chứng (không biết ý đó nằm ở trang nào của slide hay do AI tự thêm), và khó xem lại có hệ thống theo từng môn.
3. Thiếu minh họa trực quan (sơ đồ cây/đồ thị, Gantt chart, ER diagram, chạy tay thuật toán từng bước) nên khó nhớ lâu.
4. Thiếu bộ đề luyện tập sát cấu trúc đề thi UET (phân tầng độ khó, đủ dạng bài, lời giải trình bày chuẩn đại học kèm thang điểm từng ý) và thiếu nơi theo dõi các lỗi hay sai để ôn tập trung.

Hệ thống **UET CS Study Hub** giải quyết trọn vẹn 4 bài toán này bằng cách kết hợp **khả năng đọc PDF, tra cứu học thuật và biên soạn chuyên sâu của Antigravity** với **một Web App học & luyện thi cục bộ chạy trên máy sinh viên**.

---

## 2. Mục tiêu, Phạm vi loại trừ & Phản mục tiêu

### Goals (Phải đạt được)
1. **Chắt lọc PDF không bỏ sót (Zero-Omission Coverage):** Mọi khái niệm, định nghĩa, định lý, điều kiện biên, thuật toán và dạng bài cốt lõi trong PDF tải lên đều được ánh xạ vào **Bản đồ độ phủ (Coverage Map)** ghi rõ số trang PDF gốc (`Slide tr. X–Y`).
2. **Chuẩn học thuật đại học & minh bạch nguồn:** Kết hợp tài liệu lớp với nguồn CS đại học uy tín, cập nhật (MIT OCW, Stanford CS, UC Berkeley, giáo trình chuẩn từng môn như Sedgewick/CLRS cho DSA, Silberschatz/OSTEP cho OS, Kurose–Ross cho Mạng máy tính, Elmasri/Ramakrishnan cho CSDL, CS:APP cho Kiến trúc máy tính, docs/RFC chính thức). Phân tách rõ từng khối kiến thức bằng nhãn **`[Trong slide lớp]`** (bắt buộc ghi số trang) và **`[Mở rộng chuẩn ĐH]`** (bắt buộc gắn nguồn tham khảo kiểm chứng được).
3. **Trình bày trực quan cho KHMT:**
   - Công thức toán hiển thị sắc nét bằng **KaTeX / LaTeX**.
   - Code highlight đa ngôn ngữ (C/C++, Java, Python, SQL, Shell, giả mã).
   - Sơ đồ kỹ thuật bằng **Mermaid / SVG** (cây, đồ thị, biểu đồ Gantt điều phối CPU, sơ đồ Paging/bộ nhớ, ER diagram, luồng gói tin...) kết hợp **hình ảnh minh họa** (tự sinh và lưu cục bộ khi cần trực quan hóa khái niệm khó).
   - **Ví dụ chạy tay từng bước (Step-by-step Dry-run)** cho thuật toán và bài toán tính toán.
4. **Học chủ động (Active Recall):** Cuối mỗi mục bài học có 1–2 câu hỏi kiểm tra hiểu bản chất (ẩn đáp án/gợi ý để sinh viên tự nghĩ trước), hỗ trợ đánh dấu *Đã hiểu* hoặc *Cần ôn lại*.
5. **Đề luyện tập & chấm điểm chuẩn UET (ĐHQGHN):**
   - Quản lý theo mã học phần thực tế KHMT UET (có sẵn danh mục gợi ý các môn cốt lõi như `INT1008`, `INT2204`, `INT2210`, `INT2211`, `INT2212`, `INT2213`, `INT2214`, `INT1050`, `MAT1041`, `MAT1093`, `MAT1101`, `INT3401`... và hỗ trợ thêm bất kỳ môn nào khác).
   - Đề thi phân tầng 3 mức độ: **Nền tảng → Vận dụng → Nâng cao / Phân loại (điểm 9–10)**.
   - Hỗ trợ đủ 3 loại câu hỏi chuẩn UET CS: **Trắc nghiệm (MCQ)**, **Đúng/Sai kèm giải thích**, và **Tự luận / Chứng minh / Mô phỏng thuật toán / Viết code**.
   - Chế độ **Thi thử bấm giờ** theo thời lượng thực tế UET (60 / 75 / 90 / 120 phút), gắn nhãn **Đề đóng** hoặc **Được dùng tài liệu giấy**.
   - **Lời giải chi tiết chuẩn đại học + Biểu điểm từng ý** (vd: `+0.25đ`, `+0.5đ`, `+1.0đ` theo từng bước lập luận) quy về **thang điểm 10.0** và **quy đổi điểm chữ VNU** (`A+` ≥ 9.0, `A` ≥ 8.5, `B+` ≥ 8.0, `B` ≥ 7.0, `C+` ≥ 6.5, `C` ≥ 5.5, `D+` ≥ 5.0, `D` ≥ 4.0, `F` < 4.0).
6. **Sổ lỗi sai & ôn đúng điểm yếu:** Tự động lưu các câu trả lời sai (trắc nghiệm) hoặc câu mất điểm/đánh dấu chưa chắc (tự luận & Active Recall), nhóm theo **Môn → Chương → Khái niệm**, và tự xuất tóm tắt điểm yếu để Antigravity sinh đề xoáy sâu đúng chỗ hổng.

### Non-Goals (Không làm ở phiên bản này)
* Không tích hợp gọi trực tiếp LLM API hay yêu cầu nhập API key trong Web App.
* Không xây dựng hệ thống tài khoản, đăng nhập nhiều người dùng, đồng bộ đám mây hay ứng dụng di động gốc.
* Không xây dựng máy chủ biên dịch/chạy code chấm test-case tự động (kiểu Online Judge / LeetCode).
* Không tự động tải hay cào tài liệu từ cổng đào tạo cần đăng nhập.

### Anti-Goals (Thất bại về trải nghiệm dù code chạy được)
* **Mất dấu nguồn / AI bịa kiến thức:** Bài học không chỉ rõ ý nào lấy từ trang nào của PDF và ý nào là kiến thức mở rộng có trích dẫn nguồn đại học.
* **Tóm tắt hời hợt:** Cắt mất điều kiện áp dụng định lý, trường hợp biên, phân tích độ phức tạp hoặc bỏ tắt bước trong lời giải tự luận.
* **Lỗi hiển thị kỹ thuật:** Công thức LaTeX hiện nguyên ký tự thô, sơ đồ Mermaid lỗi cú pháp không vẽ được, hoặc 1 file học liệu lỗi làm sập toàn bộ Web App.
* **Mất tiến độ khi cập nhật bài học:** Biên soạn bổ sung PDF mới cho một môn nhưng làm mất lịch sử làm bài hoặc Sổ lỗi sai cũ của sinh viên.

---

## 3. Các phương án đã cân nhắc (Approaches)

| Phương án | Mô tả | Đánh đổi |
| :--- | :--- | :--- |
| **PA1: Web App độc lập + Gemini API trực tiếp** | Kéo thả PDF trực tiếp trên web; app gọi Gemini API (bật Google Search) để đọc PDF, biên soạn bài và chấm tự luận. | Trải nghiệm 1 cửa sổ liền mạch, nhưng cần người dùng tạo API key và dễ đụng giới hạn Free Tier / yêu cầu thẻ thanh toán khi đọc PDF dày, bật tìm kiếm web và tạo ảnh minh họa. |
| **PA2: Antigravity Compiler Skill + Local Study Web App** *(Đã chọn)* | Dùng một plugin/skill chuyên dụng trong Antigravity để đọc PDF, tra cứu nguồn chuẩn ĐH, sinh ảnh/sơ đồ và xuất gói học liệu chuẩn hóa; Web App cục bộ đọc gói đó để học, thi bấm giờ, chấm theo biểu điểm và lưu Sổ lỗi sai. | Không cần API key ngoài hay thẻ thanh toán, tận dụng chất lượng biên soạn/tra cứu/tạo ảnh tốt nhất, Web App gọn nhẹ ít lỗi. Đánh đổi: khi nạp PDF mới hoặc sinh đề mới thì thao tác qua chat Antigravity thay vì kéo thả trực tiếp trên web. |
| **PA3: Web App 2 chế độ (Hybrid PA1 + PA2)** | Kết hợp cả upload dùng API key lẫn đọc gói học liệu từ Antigravity. | Linh hoạt nhưng làm tăng độ phức tạp không cần thiết cho phiên bản đầu tiên. |

**Lý do chốt Phương án 2:** Đơn giản, không vướng rào cản API key/quota, đảm bảo chất lượng học thuật cao nhất (đọc kỹ PDF, tra cứu nguồn chuẩn, sinh hình minh họa và lời giải chứng minh chuẩn UET) trong khi vẫn có giao diện Web App cục bộ mượt mà để học và luyện thi.

---

## 4. Ràng buộc hệ thống (Constraints)

* **Môi trường:** Máy cá nhân chạy Windows (hiện đã có sẵn **Python 3.12**, chưa cài Node.js); dự án đặt tại `C:\Users\Acer\.gemini\antigravity\scratch\uet-cs-study-hub`.
* **Khởi chạy đơn giản, không phải cài thêm runtime:** Chạy cục bộ chỉ bằng 1 lệnh (`python app.py` hoặc bấm đúp `start.bat`) — không yêu cầu cài Node.js, Docker hay công cụ biên dịch C++.
* **Tách biệt hoàn toàn dữ liệu học liệu và dữ liệu người học:**
  - `content/courses/<courseId>/` chứa học liệu do Antigravity biên soạn (Web App chỉ đọc).
  - `data/` chứa trạng thái học tập của sinh viên (`study_state.db` dùng `sqlite3` chuẩn của Python và `weak-topics.json` tự đồng bộ — Web App đọc/ghi).
  - Mọi liên kết giữa trạng thái người học và học liệu dùng **ID ổn định** (`courseId`, `lessonId`, `sectionId`, `questionId`, `conceptTag`) để khi Antigravity cập nhật hoặc thêm bài học mới vào cùng môn học, tiến độ và Sổ lỗi sai cũ không bị mất.
* **Chống lỗi dữ liệu:** Có bộ kiểm định cấu trúc (`python scripts/validate_content.py`) kiểm tra schema JSON, tính hợp lệ của ID, tham chiếu nguồn/trang, tham chiếu ảnh và tổng điểm rubric trước khi hoàn tất; nếu 1 file học liệu bị lỗi, Web App báo cảnh báo cục bộ cho file đó thay vì sập toàn trang.
* **Cập nhật tức thì:** Khi Antigravity ghi xong bài học/đề thi mới vào `content/courses/`, Web App đọc trực tiếp từ đĩa (không cần build lại hay khởi động lại server).

---

## 5. Kiến trúc & Luồng sử dụng chi tiết

Hệ thống gồm **2 thành phần** giao tiếp qua một **Hợp đồng dữ liệu (Data Contract)** chung:

```text
[PDF tài liệu lớp UET]
        │
        ▼ (Sinh viên gửi file / đường dẫn trong Antigravity)
┌────────────────────────────────────────────────────────┐
│ Thành phần A: Antigravity Plugin `uet-study-compiler`  │
│ 1. Đọc toàn bộ PDF & lập Coverage Map (số trang)       │
│ 2. Tra cứu nguồn ĐH uy tín (MIT, Stanford, giáo trình) │
│ 3. Biên soạn bài học theo từng block (slide / mở rộng) │
│ 4. Biên soạn đề thi UET + lời giải + biểu điểm thang 10│
│ 5. Chạy `validate_content.py` kiểm tra trước khi xong  │
└────────────────────────┬───────────────────────────────┘
                         │ Ghi file chuẩn hóa (JSON + assets)
                         ▼
         content/courses/<courseId>/
         ├── course.json          (Thông tin môn UET, nguồn tham khảo, Coverage Map)
         ├── lessons/*.json       (Bài học theo block nguồn, trích dẫn trang, Active Recall)
         ├── exams/*.json         (Đề thi UET, đáp án, lời giải chuẩn ĐH, rubric)
         └── assets/*             (Hình ảnh minh họa / SVG)
                         │
                         ▼ Web App đọc trực tiếp (read-only)
┌────────────────────────────────────────────────────────┐
│ Thành phần B: Local Web App `UET CS Study Hub`         │
│ • Dashboard môn học UET & tiến độ                      │
│ • Trình học bài (LaTeX, Code, Mermaid, Ảnh, lọc nguồn) │
│ • Phòng thi bấm giờ (chấm tự động MCQ + rubric tự luận)│
│ • Sổ lỗi sai & tự đồng bộ `data/weak-topics.json`      │
└────────────────────────┬───────────────────────────────┘
                         │ Ghi trạng thái cá nhân
                         ▼
               data/study_state.db (SQLite stdlib)
               data/weak-topics.json (Cho Antigravity đọc khi tạo đề ôn điểm yếu)
```

---

### 5.1. Thành phần A: Antigravity Plugin `uet-study-compiler`

* **Cơ chế cài đặt & tự phát hiện (Auto-Discovery):**
  - Bản nguồn đặt trong repo tại `plugin/uet-study-compiler/` (`plugin.json` + `skills/uet-study-compiler/SKILL.md` + tài liệu tham chiếu danh mục môn UET `references/uet-cs-catalog.md`).
  - Cài vào thư mục plugin toàn cục của Antigravity tại `%USERPROFILE%\.gemini\config\plugins\uet-study-compiler\` thông qua script đồng bộ `python scripts/install_plugin.py` (không sửa tay `config.json`, không cần CLI ngoài; Antigravity tự động phát hiện và bật sẵn plugin skill không yêu cầu thiết lập bí mật ngay từ lượt kế tiếp).
  - Trong trường hợp thư mục dự án là active workspace, có thể đồng bộ thêm bản sao tham chiếu để quản lý phiên bản nhất quán.
* **Quy trình 5 bước bắt buộc khi biên soạn:**
  1. **Nhận diện môn UET & Kiểm kê PDF (Coverage First):** Xác định mã học phần (vd: `INT2210`), tên môn, giáo trình gốc chuẩn tương ứng tại UET. Đọc toàn bộ các trang PDF, lập danh sách đầy đủ các mục/khái niệm kèm dải số trang (`pages: "12-15"`). Nếu bổ sung PDF mới cho môn đã có, giữ nguyên các ID cũ để bảo toàn tiến độ người học.
  2. **Tra cứu & Đối chiếu nguồn học thuật đại học:** Tìm kiếm và kiểm chứng kiến thức cập nhật từ nguồn uy tín (MIT OCW, Stanford CS, UC Berkeley, giáo trình kinh điển, docs/RFC chuẩn). Mọi nguồn mở rộng đều được đăng ký vào `course.json -> references[]` với ID rõ ràng.
  3. **Biên soạn Bài học theo từng khối kiến thức (`blocks[]`):**
     - Chia môn học thành lộ trình các **Chương / Bài học** theo thứ tự sư phạm.
     - Trong mỗi mục (`section`), nội dung được tách thành từng **khối (`blocks[]`)** gắn nhãn nguồn rạch ròi (`"slide"` kèm `slidePages` & `sourceFile`, hoặc `"university_reference"` kèm `referenceIds`) để người học bật/tắt phần mở rộng chính xác đến từng đoạn.
     - Bao gồm: giải thích trực giác, định nghĩa/định lý chuẩn LaTeX, **ví dụ chạy tay từng bước**, đoạn code minh họa, sơ đồ **Mermaid** hoặc **hình minh họa** (sinh bằng `image-generator` lưu vào `assets/` khi sơ đồ chữ chưa đủ trực quan), mẹo tránh bẫy đi thi UET, và 1–2 câu **Active Recall**.
  4. **Biên soạn Đề luyện tập chuẩn UET:**
     - Tạo đề thi đúng hình thức môn tại UET: thời lượng (60 / 75 / 90 / 120 phút), chế độ tài liệu (*Đề đóng* / *Được dùng tài liệu giấy*), tổng đúng **10.0 điểm**.
     - Phân bổ 3 tầng độ khó (`foundation`, `application`, `advanced`), phủ đủ dạng bài trong Coverage Map.
     - Đủ 3 kiểu câu hỏi: `"mcq"`, `"true_false_explain"`, `"essay"` (chứng minh, tính toán, mô phỏng thuật toán, viết code/SQL/giả mã), kèm `solutionMarkdown` chuẩn đại học và `rubric[]` chi tiết từng ý cộng lại đúng bằng `points` của câu.
     - **Chế độ sinh đề ôn lỗi sai:** Khi sinh viên yêu cầu *"tạo đề ôn lại các phần hay sai của môn X"*, skill đọc `data/weak-topics.json` để tập trung 70–80% câu hỏi vào đúng các `conceptTags` yếu và 20–30% câu liên kết.
  5. **Kiểm định chất lượng bắt buộc:** Chạy `python scripts/validate_content.py` để xác nhận 100% hợp lệ về schema, tham chiếu nguồn/trang, tổng điểm rubric/đề thi và đường dẫn ảnh trước khi báo hoàn tất.

---

### 5.2. Thành phần B: Local Web App (`UET CS Study Hub`)

#### Màn hình 1: Dashboard Môn học UET
* Hiển thị lưới các môn học theo mã học phần UET (vd: `INT2210`, `INT2214`, `INT2211`...), số tín chỉ, tên file PDF đã nạp, thanh tiến độ học bài, điểm thi thử cao nhất/gần nhất (thang 10 + điểm chữ VNU), và số mục đang tồn trong **Sổ lỗi sai**.
* Nút **"Làm mới học liệu"** để đọc lại ngay thư mục `content/courses/` mà không cần khởi động lại server.
* Khung hướng dẫn nhanh các câu lệnh mẫu để dán vào Antigravity khi muốn nạp PDF mới hoặc tạo đề ôn điểm yếu.

#### Màn hình 2: Không gian Học bài (Lesson Viewer)
* **Cột trái:** Danh sách bài học theo lộ trình + Tab **Bản đồ độ phủ PDF (Coverage Map)** đối chiếu từng mục trong slide gốc với mục bài học tương ứng.
* **Khung chính:**
  - **Bộ lọc nguồn kiến thức theo từng block:** Chuyển nhanh giữa *Đầy đủ (Slide + Mở rộng ĐH)* và *Ôn gấp trọng tâm (Chỉ giữ khối `[Trong slide lớp]`)* — hoạt động chính xác ngay cả trong các mục có cả kiến thức slide lẫn mở rộng.
  - Render đầy đủ Markdown chuẩn học thuật: **KaTeX** (công thức nội dòng & khối), **Code block** có highlight cú pháp + nút copy, **Mermaid diagram** (có khung fallback báo lỗi an toàn cho từng sơ đồ), và **Hình ảnh minh họa** phóng to được.
  - Khối **Ví dụ chạy tay / Lưu ý đi thi UET** đóng khung tách biệt.
  - Khối **Active Recall** cuối mỗi mục: hiện câu hỏi + ô ghi nhanh suy nghĩ → bấm **"Xem đáp án & giải thích"** → chọn **"Đã hiểu"** hoặc **"Cần ôn lại"** (nếu *Cần ôn lại* sẽ tự thêm vào Sổ lỗi sai gắn đúng `lessonId`, `sectionId`, `conceptTags`).
  - Cuối bài có mục **Nguồn tham khảo chuẩn đại học** (giáo trình, số trang slide, link kiểm chứng).

#### Màn hình 3: Phòng Thi thử & Luyện đề (Exam Room)
* **Danh sách đề của môn:** Hiển thị tên đề, thời lượng, quy chế (*Đề đóng* / *Đề mở tài liệu*), số câu, phân bổ độ khó và lịch sử các lần làm.
* **Chế độ làm bài (Exam Mode):**
  - Đồng hồ đếm ngược (có thể tạm dừng hoặc chọn *Luyện tập không bấm giờ*), bản đồ danh sách câu hỏi để nhảy nhanh & gắn cờ câu phân vân.
  - Ẩn hoàn toàn đáp án và lời giải trong lúc làm bài; tự lưu nháp bài làm phòng trường hợp tải lại trang.
  - Hỗ trợ chọn đáp án (MCQ) và ô trình bày bài làm / code / nháp (Đúng-Sai giải thích & Tự luận).
* **Chế độ Nộp bài & Chấm điểm chuẩn UET:**
  - MCQ được chấm tự động ngay lập tức.
  - Đúng/Sai giải thích & Tự luận hiển thị song song **Bài làm của bạn** và **Lời giải chuẩn đại học**, kèm **Bảng tích Biểu điểm từng ý (Rubric Checklist)**. Sinh viên tích những ý làm đúng → hệ thống tự tính tổng điểm **thang 10.0** và **điểm chữ quy đổi VNU (`A+` đến `F`)**.
  - Mọi câu sai (MCQ) hoặc mất điểm (Tự luận) tự đề xuất lưu vào **Sổ lỗi sai** kèm lý do sai (*Nhầm công thức*, *Thiếu trường hợp biên*, *Chưa nhớ định nghĩa*...).

#### Màn hình 4: Sổ Lỗi Sai & Ôn Điểm Yếu (Mistake Notebook)
* Tập hợp mọi câu hỏi/mục lý thuyết làm sai hoặc đánh dấu *Cần ôn lại*.
* Bộ lọc theo **Môn học**, **Khái niệm (`conceptTag`)**, **Nguồn** (Active Recall / Đề thi) và **Trạng thái** (`needs_review` → `reviewing` → `mastered`).
* Thẻ lỗi sai hiển thị câu hỏi/chủ đề, ghi chú lỗi, lời giải chuẩn (thu gọn mặc định để tự nhớ lại trước khi mở), và nút nhảy thẳng về đúng bài/mục lý thuyết liên quan.
* Nút **"Xuất & Copy yêu cầu ôn điểm yếu"**: đảm bảo `data/weak-topics.json` mới nhất và sao chép câu prompt sẵn để dán vào Antigravity sinh đề luyện tập xoáy đúng chỗ hổng.

---

## 6. Hợp đồng dữ liệu (Data Contract)

1. **`course.json`:**
   - `id`, `code` (vd `"INT2210"`), `title`, `credits`, `semester`, `description`
   - `sourcePdfs[]`: `{ filename, pagesCount, addedAt }`
   - `references[]`: `{ id, title, authorOrOrg, url, note }`
   - `coverageMap[]`: `{ pdfFile, pageRange, topic, lessonId, sectionId }`
   - `lessonOrder[]`: danh sách `lessonId` theo đúng thứ tự học
2. **`lessons/<lessonId>.json`:**
   - `id`, `courseId`, `title`, `summary`, `estimatedMinutes`, `objectives[]`
   - `sections[]`: `{ id, title, conceptTags[], blocks[], diagrams[], examTips[], activeRecall[] }`
     - **`blocks[]`**: `{ id, sourceType ("slide" | "university_reference"), slidePages?, sourceFile?, referenceIds?, markdown }`
       *(Quy tắc kiểm định: block `"slide"` bắt buộc có `slidePages`; block `"university_reference"` bắt buộc có ít nhất 1 `referenceIds` khớp trong `course.references`.)*
     - **`diagrams[]`**: `{ id, title, kind ("mermaid" | "image"), sourceType, code?, assetPath?, caption? }`
     - **`activeRecall[]`**: `{ id, question, hint, answerMarkdown, conceptTags[] }`
3. **`exams/<examId>.json`:**
   - `id`, `courseId`, `title`, `durationMinutes`, `examStyle` (`"closed_book"` | `"open_book"`), `totalPoints` (mặc định `10`), `description`
   - `questions[]`: `{ id, number, type ("mcq" | "true_false_explain" | "essay"), difficulty ("foundation" | "application" | "advanced"), points, conceptTags[], relatedLessonId, relatedSectionId, promptMarkdown, options?, correctOptionId?, solutionMarkdown, rubric[] }`
     - **`rubric[]`**: `{ id, criterion, points }` *(Quy tắc kiểm định: tổng điểm `rubric` của mỗi câu phải bằng `question.points`, và tổng `question.points` của đề phải bằng `exam.totalPoints`.)*
4. **Quy đổi điểm VNU (chuẩn ĐHQGHN):**
   * `9.0 – 10.0`: A+ (4.0) | `8.5 – 8.9`: A (3.7) | `8.0 – 8.4`: B+ (3.5) | `7.0 – 7.9`: B (3.0) | `6.5 – 6.9`: C+ (2.5) | `5.5 – 6.4`: C (2.0) | `5.0 – 5.4`: D+ (1.5) | `4.0 – 4.9`: D (1.0) | `< 4.0`: F (0.0).

---

## 7. Các quyết định kỹ thuật mặc định (Đề xuất của mình)

Những lựa chọn triển khai dưới đây là quyết định kỹ thuật của mình để tối ưu độ gọn, chạy được ngay trên máy bạn mà không phải cài thêm công cụ nặng (bạn có thể yêu cầu đổi nếu muốn):

* **Stack Web App:** **Python 3.12 (đã có sẵn trên máy) + thư viện chuẩn `http.server` / `sqlite3` (không cần cài Node.js hay biên dịch C++)** cho máy chủ cục bộ, phục vụ **giao diện web SPA hiện đại (HTML + CSS + ES Modules)** tích hợp **Marked + KaTeX + Mermaid + Highlight.js** — chỉ cần 1 tiến trình `python app.py` (hoặc bấm đúp `start.bat`) là chạy toàn bộ ứng dụng.
* **Độ mịn lọc nguồn kiến thức:** Tách nội dung bài học theo từng **block gắn nguồn (`blocks[]`)** trong mỗi mục để bộ lọc *Chỉ xem kiến thức slide lớp* hoạt động chuẩn xác kể cả trong các mục pha trộn giữa slide và mở rộng đại học.
* **Cài đặt Plugin biên soạn:** Đặt mã nguồn plugin trong `plugin/uet-study-compiler/` và tự động đồng bộ vào `%USERPROFILE%\.gemini\config\plugins\uet-study-compiler\` bằng `python scripts/install_plugin.py` để Antigravity tự nhận diện toàn cục ở mọi cuộc trò chuyện mà không phải cấu hình thủ công.
* **Dữ liệu mẫu bàn giao:** Đóng gói sẵn **1 môn học mẫu hoàn chỉnh** (`INT2210 - Cấu trúc dữ liệu và giải thuật`, gồm 2 bài học tiêu biểu có LaTeX, sơ đồ cây/thuật toán Mermaid, ví dụ chạy tay từng bước, Active Recall + 1 đề thi thử chuẩn UET thang 10.0 có biểu điểm) để bạn trải nghiệm ngay lập tức sau khi dựng xong, trước khi nạp PDF môn thật của bạn.
* **Danh mục chuẩn UET KHMT:** Tích hợp sẵn bảng tham chiếu mã học phần & giáo trình chuẩn các môn lõi KHMT UET trong plugin `uet-study-compiler` để tự nhận diện đúng chuẩn môn khi bạn gửi PDF.

---

## 8. Phần để lại cho bước lập kế hoạch & cài đặt (Left to the Builder)

* Chi tiết bảng màu, typography và bố cục responsive (yêu cầu chung: phong cách học thuật sáng sủa, dịu mắt khi học lâu, hỗ trợ Light/Dark mode, hiển thị rõ công thức toán và code).
* Thiết kế chi tiết schema các bảng SQLite trong `data/study_state.db`, các route JSON API nội bộ, cơ chế tự lưu nháp bài thi, và chiến lược phục vụ tài sản thư viện (KaTeX/Mermaid/Highlight.js — ưu tiên bản đóng gói/cache sạch để mở nhanh và ổn định).
* Bộ kiểm thử tự động (`unittest` của Python): test bộ kiểm định `validate_content.py`, logic tính điểm thang 10 + quy đổi điểm chữ VNU, CRUD tiến độ & Sổ lỗi sai trên SQLite, đồng bộ `weak-topics.json`, và kiểm tra API trả về hợp lệ.
* File chạy nhanh `start.bat` trên Windows và hướng dẫn sử dụng ngắn gọn trong `README.md`.

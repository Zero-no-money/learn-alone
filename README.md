# Learn Alone

Nền tảng tự học và luyện thi chuẩn đại học chạy **100% Static trên trình duyệt** (không cần server cục bộ hay API key ngoài), tối ưu cho GitHub Pages.

## Tính năng nổi bật
- **Học tiếp** mở lại bài và mục vừa xem. Mở **Các chương** trong mỗi môn để chọn bài học hoặc bài tập.
- **Luyện 5 câu** chọn tối đa 5 câu chưa làm trong chương đang học. Bấm **Đã làm xong** để lưu tiến độ. Nếu đã làm hết chương, bạn có thể ôn lại.
- **Từng bước** mở lần lượt từng phần lời giải. Dùng ← và → để chuyển bước, Esc để đóng hoặc bấm **Xem lời giải** để đọc toàn bộ.
- **Bố cục bài học 4 khối rõ ràng:** Cốt lõi & Công thức (KaTeX + nút Copy LaTeX), Thuật toán giải nhanh từng bước, Ví dụ đặc trưng tương tác (Active Recall ẩn/hiện gợi ý & lời giải + đổi số luyện thêm), Bẫy hay gặp (ghim trực tiếp vào Sổ lỗi sai).
- **Minh họa hình học SVG tương tác:** Đồng bộ chế độ Sáng/Tối, thanh trượt trị riêng $\lambda$ co giãn/đảo chiều vector $A\mathbf{u} = \lambda\mathbf{u}$ theo thời gian thực.
- **Tối ưu hóa ôn thi:**
  - Chế độ **Learn Only** giúp lướt nhanh công thức, thuật toán và bẫy hay gặp.
  - Chấm màu mức độ thành thạo 4 trạng thái (Chưa học → Cần ôn gấp → Tạm ổn → Thành thạo) cùng thanh tiến độ `%` trên Sidebar, lưu trực tiếp trên `localStorage`.
  - **Bảng đối chiếu nhanh** phân biệt khái niệm dễ nhầm cuối mỗi bài học.
  - **Phòng luyện đề thi** kèm **Pacing Timer (45p / 60p / 90p)**, đo thời gian trung bình trên từng câu, chấm điểm theo biểu điểm thang 10.0 & quy đổi điểm chữ, và **Sổ lỗi sai** lưu bền vững trên trình duyệt.

## Chạy cục bộ (Static)
Mở bằng bất kỳ static HTTP server nào tại thư mục gốc, ví dụ:
```powershell
python -m http.server 8000
```
Sau đó truy cập `http://127.0.0.1:8000/`.

Khi bổ sung bài học/đề thi mới trong `content/courses/`, chạy lệnh sau để cập nhật `content/manifest.json`:
```powershell
python scripts/build_static_manifest.py
```

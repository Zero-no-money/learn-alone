# UET CS Study Hub

Hệ thống hỗ trợ học tập và luyện thi dành riêng cho sinh viên ngành **Khoa học Máy tính — Trường Đại học Công nghệ, ĐHQGHN (VNU-UET)**, không cần API key ngoài.

## Tính năng chính
1. **Biên soạn tài liệu PDF không bỏ sót (`uet-study-compiler`):** Gửi file PDF môn học cho Antigravity để lập **Bản đồ độ phủ (Coverage Map)** gắn số trang slide, đối chiếu nguồn đại học uy tín (MIT OCW, Stanford, giáo trình gốc), vẽ sơ đồ Mermaid/SVG/ảnh minh họa và biên soạn đề thi chuẩn UET.
2. **Trình học bài học thuật:** Hiển thị sắc nét công thức **LaTeX (KaTeX)**, code highlight, sơ đồ Mermaid (có fallback an toàn), phóng to hình minh họa, nút lọc nhanh **Chỉ xem kiến thức trong slide lớp** vs **Đầy đủ (+ Mở rộng chuẩn ĐH)**, và câu hỏi **Active Recall** cuối mỗi mục.
3. **Phòng thi thử chuẩn UET:** Bấm giờ (60–120 phút), gắn nhãn *Đề đóng* / *Được dùng tài liệu giấy*, tự lưu nháp, tự động chấm trắc nghiệm và chấm tự luận/code theo **Biểu điểm chi tiết từng ý**, tự tính điểm **thang 10.0** & quy đổi **điểm chữ VNU (`A+`..`F`)**.
4. **Sổ lỗi sai & ôn đúng điểm yếu:** Tự động tổng hợp các lỗi sai theo môn/khái niệm và xuất `data/weak-topics.json` để Antigravity sinh đề xoáy sâu đúng lỗ hổng.

## Khởi chạy nhanh trên Windows
Bấm đúp vào file `start.bat`, hoặc chạy trong PowerShell:
```powershell
python app.py --open
```
Ứng dụng mặc định mở tại: `http://127.0.0.1:8765` (đã có sẵn môn mẫu **INT2210 — Cấu trúc dữ liệu và giải thuật** để dùng thử ngay).

## Cách nạp thêm môn học từ PDF bằng Antigravity
1. Đảm bảo plugin biên soạn đã được đồng bộ (chạy 1 lần):
   ```powershell
   python scripts/install_plugin.py
   ```
2. Trong cuộc trò chuyện Antigravity, gửi file PDF slide/giáo trình của bạn kèm yêu cầu:
   > Dùng skill `uet-study-compiler` biên soạn môn `INT2214 - Nguyên lý hệ điều hành` từ file PDF này vào `uet-cs-study-hub`.
3. Quay lại trình duyệt, bấm **↻ Làm mới học liệu** ở Dashboard để học ngay (không cần khởi động lại server).

## Kiểm định học liệu & Chạy test
```powershell
python scripts/validate_content.py
python -m unittest discover -s tests -v
```

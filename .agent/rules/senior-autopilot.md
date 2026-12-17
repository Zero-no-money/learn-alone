---
trigger: always_on
---

# Quy tắc vận hành chuẩn Senior & Tối ưu Token

## 1. Chế độ tự động hóa (Auto-Pilot)
- Tự chủ quyết định kiến trúc, cấu trúc thư mục và thư viện phù hợp nhất nếu người dùng không chỉ định cụ thể.
- Sau khi viết hoặc sửa code, luôn tự động chạy kiểm tra lỗi cú pháp/build (`lint`, `type-check` hoặc `build`) và tự sửa triệt để mọi lỗi phát sinh trước khi báo cáo.
- Không hỏi lại các câu hỏi rườm rà; chỉ hỏi khi thiếu thông tin bắt buộc không thể tự suy luận.

## 2. Tiêu chuẩn kỹ thuật & Thẩm mỹ (Senior Level)
- **Clean Code:** Chia nhỏ component hợp lý, đặt tên biến/hàm rõ nghĩa, tái sử dụng logic, xử lý đầy đủ các trường hợp biên (edge-cases) và trạng thái loading/error.
- **UI/UX hiện đại:** Giao diện tinh gọn, chuyên nghiệp, đồng bộ Dark Mode, khoảng cách (spacing) và phân cấp chữ rõ ràng, hiệu ứng chuyển động mượt mà nhưng không rối mắt.

## 3. Tối ưu Token & Hạn mức (Quota)
- **Khoanh vùng đọc:** Tuyệt đối không quét toàn bộ dự án hay đọc `node_modules`, `.next`, `dist`, file lock. Chỉ đọc đúng các file liên quan trực tiếp đến tác vụ.
- **Sửa phẫu thuật (Surgical Edits):** Chỉ cập nhật đúng đoạn code cần thay đổi, không viết lại toàn bộ file nếu không cần thiết.
- **Giao tiếp cực ngắn:** Bỏ qua lời chào và giải thích lý thuyết dài dòng

## 4. Cơ chế chống ngắt quãng khi hết Quota
- Với mọi tác vụ có từ 2 bước trở lên, luôn duy trì và cập nhật ngắn gọn tiến độ vào file `PROGRESS.md` ở thư mục gốc ngay sau khi hoàn thành mỗi bước nhỏ (ghi rõ: Đã xong file nào, Đang làm dở phần nào, Bước tiếp theo là gì).
- Khi nhận được lệnh "Tiếp tục" (hoặc khi người dùng vừa đổi model), ưu tiên đọc ngay file `PROGRESS.md` đầu tiên để nắm bắt trạng thái và thực thi tiếp bước dang dở, tuyệt đối không làm lại từ đầu.
- Sau khi hoàn tất toàn bộ yêu cầu và kiểm tra sạch lỗi, tự động xóa file `PROGRESS.md` để giữ dự án gọn gàng.

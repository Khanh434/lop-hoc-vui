# Changelog

## [1.0.0] - 2026-12-30

### Tính năng chính
- **Phòng Thi mạng LAN (Offline 100%):** Học sinh tham gia bằng trình duyệt điện thoại qua mã QR, hỗ trợ quy mô ~40 thiết bị đồng thời, khôi phục kết nối bằng `player_token` và chặn truy cập trang quản lý từ thiết bị ngoài.
- **Trình chiếu Màn hình chiếu (Stage) & Transcreen:** Tự động mở cửa sổ Stage toàn màn hình sang TV/máy chiếu khi bắt đầu phòng thi, hoặc chạy ở chế độ cửa sổ riêng để phát qua Transcreen / trình chiếu không dây.
- **Hệ thống Miniapp & Tạo trò chơi với AI:** Kiến trúc tách biệt Host Platform và Miniapp (`iframe`), cung cấp `MiniappSDK` (Networking, SQLite Sandbox, Storage, Điểm số, Thành tích, Lịch sử, Âm thanh) và luồng 4 bước tạo trò chơi với AI.
- **Trò chơi mặc định (`quiz-4-options`):** Trắc nghiệm 4 lựa chọn A–B–C–D, nhập câu hỏi từ Word (`.docx`) nhận diện đáp án in đậm/gạch chân, tự động khóa sớm và tự qua lượt.
- **Quản lý Lớp học, Vinh danh & Lịch sử:** Nhóm lớp theo niên khóa, QR tự điền tên vào thẳng, lưu trữ lớp không mất lịch sử, trang Vinh danh scrollytelling, xuất bảng điểm `.csv` và sao chép trực tiếp sang Excel.
- **Âm thanh tương tác offline:** Bộ tổng hợp Web Audio tích hợp sẵn trong `/sound-engine.js`.

<p align="center">
  <img src="logo/app-icon.svg" width="96" height="96" alt="Lớp Học Vui Logo" />
</p>

<h1 align="center">Lớp Học Vui</h1>

<p align="center">
  Nền tảng tổ chức trò chơi & trắc nghiệm tương tác trên mạng LAN cho lớp học (~40 học sinh), hoạt động hoàn toàn không cần Internet.
</p>

<p align="center">
  <a href="https://github.com/Khanh434/lop-hoc-vui/releases">Tải bản phát hành mới nhất</a> •
  <a href="docs/api-reference.md">Tài liệu API Miniapp</a> •
  <a href="CHANGELOG.md">Nhật ký thay đổi</a>
</p>

---

## Tính năng nổi bật

- **Hoạt động 100% nội bộ qua Wi-Fi lớp học (LAN):** Không tốn chi phí máy chủ đám mây, không phụ thuộc kết nối Internet. Học sinh quét mã QR trên trình duyệt điện thoại, không cần cài ứng dụng.
- **Tách biệt màn hình Giáo viên & Màn hình chiếu (Stage):** Tự động mở cửa sổ Stage lên TV/máy chiếu để tránh lộ đáp án, đồng thời hỗ trợ chế độ cửa sổ riêng cho các phần mềm trình chiếu không dây (như **Transcreen**).
- **Bảo mật lớp học:** Học sinh chỉ đăng ký tên khi giáo viên mở QR trong mục Lớp học; khi thi đấu chỉ được chọn tên có sẵn, bảo vệ bằng `player_token`, và chặn hoàn toàn quyền truy cập trang quản lý từ điện thoại.
- **Kho Trò Chơi mở rộng (Miniapps) & Tạo game với AI:** Mỗi trò chơi là một miniapp độc lập đóng gói `.zip`. Giáo viên có thể dùng luồng 4 bước tích hợp sẵn cùng [tài liệu API](docs/api-reference.md) để nhờ AI tạo thêm trò chơi mới.
- **Trò chơi mặc định (`quiz-4-options`):** Nhập câu hỏi trực tiếp từ file Word (`.docx`) với đáp án đúng **in đậm** hoặc **gạch chân**, tự động đếm ngược, tự khóa khi cả lớp nộp xong và tự chuyển câu.
- **Vinh danh & Lịch sử đầy đủ:** Tự động lưu điểm tích lũy, huy hiệu thành tích, xuất bảng điểm `.csv` hoặc sao chép dán thẳng vào Excel.

---

## Cài đặt & Kiểm chứng Minh bạch (Dành cho Giáo viên)

1. Truy cập trang **[Releases](https://github.com/Khanh434/lop-hoc-vui/releases)** và tải bộ cài đặt `Lớp Học Vui_1.0.0_x64-setup.exe` (hoặc bản chạy thẳng `lan-quiz-desktop.exe`).
2. *(Khuyên dùng)* Kiểm tra mã băm SHA-256 so với file `SHA256SUMS.txt` đi kèm trong bản phát hành bằng PowerShell:
   ```powershell
   Get-FileHash ".\Lớp Học Vui_1.0.0_x64-setup.exe" -Algorithm SHA256
   ```
3. Nếu Windows SmartScreen hiện cảnh báo do ứng dụng mã nguồn mở chưa mua chứng chỉ ký số thương mại, bấm **More info** → **Run anyway**.

---

## Cấu trúc Dự án (Monorepo)

```text
├── apps/
│   ├── desktop/        # Vỏ ứng dụng Windows (Tauri v2 + Rust) & script đóng gói
│   ├── server/         # Máy chủ LAN (Node.js 24, Express, Socket.IO, node:sqlite)
│   └── web/            # Giao diện Giáo viên, Màn hình chiếu (Stage) & Học sinh (React + Vite)
├── packages/
│   ├── shared/         # TypeScript types, shared.css, miniapp-sdk.js, sound-engine.js
│   └── minigames/      # Trò chơi mặc định (quiz-4-options)
├── docs/
│   └── api-reference.md
└── .github/workflows/  # CI/CD tự động build & xuất bản minh bạch trên GitHub Actions
```

---

## Dành cho Nhà phát triển

**Yêu cầu môi trường:** Node.js `>= 24` (sử dụng `node:sqlite` tích hợp sẵn), Rust toolchain (cho Tauri v2).

```powershell
# Cài đặt thư viện
npm install

# Chạy môi trường phát triển (Server + Web)
npm run dev:server
npm run dev:web

# Hoặc chạy ứng dụng Desktop Tauri (dev)
npm run tauri:dev

# Chạy kiểm thử tích hợp (bao gồm giả lập 40 học sinh Socket.IO)
npm test

# Đóng gói file .exe và bộ cài đặt Windows (NSIS)
npm run build:exe
npm run build:installer
```

---

## Tác giả & Giấy phép

- **Tác giả:** Lê Quốc Khánh, Phan Thanh Vàng, Đoàn Vinh Hiển
- **Giấy phép:** [MIT License](LICENSE)

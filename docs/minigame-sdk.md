# Minigame `iframe` SDK & AI Prompt Guide

Tài liệu này mô tả chuẩn giao tiếp giữa **Host** và các **Minigame** chạy trong `iframe`, giúp giáo viên hoặc công cụ AI tạo thêm minigame mới (ví dụ: *Chiếc nón kỳ diệu* / *Wheel of Fortune*) và tích hợp trực tiếp vào nền tảng.

## 1. Cấu trúc thư mục
Đặt minigame mới tại `packages/minigames/<game-id>/index.html` và đăng ký trong `/api/minigames`.
Minigame có thể nhúng `<link rel="stylesheet" href="/shared.css" />` để dùng chung CSS variables (`--brand-primary`, `--bg-stage`, `--opt-a`..`--opt-d`, `.lq-btn`, `.lq-card`...).

## 2. Giao thức `postMessage`

### Minigame → Host
1. **`MINIGAME_READY`** (bắt buộc gửi khi load xong):
   ```json
   { "type": "MINIGAME_READY", "payload": { "gameId": "my-game", "role": "player" } }
   ```
2. **`PLAYER_SUBMIT`** (khi học sinh gửi lựa chọn/hành động trong vòng chơi):
   ```json
   { "type": "PLAYER_SUBMIT", "payload": { "roundId": "...", "answer": 2 } }
   ```
3. **`SCORE_RESULT`** (tùy chọn cho game tự chấm điểm từ phía Teacher/Host):
   ```json
   {
     "type": "SCORE_RESULT",
     "payload": {
       "sessionId": "...",
       "roundId": "...",
       "results": [
         { "studentId": "...", "deltaPoints": 100, "isCorrect": true, "summary": "Quay trúng ô 100đ" }
       ]
     }
   }
   ```

### Host → Minigame
1. **`GAME_INIT`**: Gửi `sessionId`, `role` (`teacher` | `stage` | `player`), `selfStudentId`, `participants`.
2. **`ROUND_START`**: Gửi `roundId`, `roundIndex`, `serverNow`, `endsAt`, `durationSec`, `isResync`, `question`, `existingSubmission`.
3. **`ROUND_END`**: Gửi `roundId`, `reason` (`TIMEOUT` | `TEACHER_LOCK` | `VOIDED`), `correctIndex`, `roundResults`.
4. **`PARTICIPANTS_UPDATE`**: Cập nhật danh sách người chơi, số người đã nộp và số người đang online.

## 3. Mẫu Prompt cho AI tạo Minigame mới
> "Hãy tạo một file `index.html` độc lập cho minigame `<Tên game>` đặt trong `packages/minigames/<game-id>/index.html`. Sử dụng `<link rel="stylesheet" href="/shared.css" />`. Đọc query `?role=teacher|stage|player` để hiển thị giao diện phù hợp. Khi tải xong gửi `MINIGAME_READY` qua `window.parent.postMessage`. Lắng nghe `GAME_INIT`, `ROUND_START`, `ROUND_END` và gửi `PLAYER_SUBMIT` (hoặc `SCORE_RESULT` ở role `teacher`) theo chuẩn trong `docs/minigame-sdk.md`."

# Tài liệu Tham khảo API — Lớp Học Vui (v1.0.0)

Tài liệu này mô tả đầy đủ bộ API của nền tảng **Lớp Học Vui (LAN Quiz & Minigame Platform)** phiên bản `1.0.0`, bao gồm:
1. Cấu trúc đóng gói một **Miniapp** độc lập (`.zip` / `manifest.json`).
2. **Miniapp Client SDK** (`/miniapp-sdk.js`) dùng trong `iframe` (Networking, SQLite Sandbox, Storage, Điểm số, Thành tích, Lịch sử).
3. Giao thức **`postMessage` cấp thấp** giữa Host và `iframe`.
4. **HTTP REST API** của Local LAN Server.
5. **Socket.IO Real-Time Events**.

---

## 1. Cấu trúc & Đóng gói Miniapp

Mỗi minigame là một **miniapp độc lập** có thư mục riêng. Khi nén thành file `.zip` để import vào mục **Kho Minigame**, file `manifest.json` phải nằm ở thư mục gốc của file zip (hoặc nằm trong một thư mục con duy nhất ở cấp 1).

### 1.1 Cấu trúc thư mục chuẩn

```text
my-minigame/
├── manifest.json       # Bắt buộc: khai báo thông tin và các màn hình
├── cover.svg           # Tùy chọn: ảnh bìa hiển thị trong Kho Trò Chơi & Phòng Thi
├── settings.html       # Bắt buộc: giao diện thiết lập (ngân hàng câu hỏi, luật chơi...)
├── teacher.html        # Bắt buộc: giao diện điều khiển của giáo viên trong Phòng Thi
├── player.html         # Bắt buộc: giao diện học sinh trên điện thoại/tablet
└── stage.html          # Tùy chọn (nếu hasStage: true): giao diện trình chiếu TV/Máy chiếu
```

### 1.2 Schema `manifest.json`

```json
{
  "id": "wheel-of-fortune",
  "name": "Chiếc nón kỳ diệu",
  "version": "1.0.0",
  "description": "Minigame quay thưởng theo nhóm hoặc cá nhân.",
  "cover": "cover.svg",
  "hasStage": true,
  "entrypoints": {
    "settings": "settings.html",
    "teacher": "teacher.html",
    "player": "player.html",
    "stage": "stage.html"
  }
}
```

| Trường | Kiểu | Bắt buộc | Mô tả |
| :--- | :--- | :---: | :--- |
| `id` | `string` | Có | Mã định danh duy nhất, chỉ chứa `a-z`, `0-9` và dấu gạch ngang `-`. |
| `name` | `string` | Có | Tên hiển thị trong Kho Trò Chơi và Phòng Thi. |
| `version` | `string` | Không | Phiên bản miniapp (ví dụ `"1.0.0"`). |
| `description` | `string` | Không | Mô tả ngắn về cách chơi. |
| `cover` | `string` | Không | Đường dẫn tương đối tới ảnh minh họa (`.svg`, `.png`, `.jpg`) của thẻ trò chơi. Nếu bỏ trống, hệ thống dùng biểu tượng mặc định. |
| `hasStage` | `boolean` | Không | `true` nếu miniapp có màn hình trình chiếu riêng (`stage.html`). Nếu `false`, cửa sổ Màn hình chiếu sẽ hiển thị Bảng xếp hạng chung của Host. |
| `entrypoints` | `object` | Có | Đường dẫn tương đối tới các file HTML tương ứng (`settings`, `teacher`, `player`, `stage`). |

### 1.3 Nhúng CSS, Âm thanh & SDK dùng chung
Trong các file HTML của miniapp, nhúng trực tiếp từ root của Host Server:

```html
<link rel="stylesheet" href="/shared.css" />
<script src="/sound-engine.js"></script>
<script src="/miniapp-sdk.js"></script>
```

---

## 2. Miniapp Client SDK (`window.MiniappSDK`)

`MiniappSDK` là lớp bọc (wrapper) chuẩn giao tiếp qua `postMessage` với Host, giúp miniapp không cần tự xử lý kết nối Socket.IO hay gọi thủ công từng API.

### 2.1 Vòng đời & Ngữ cảnh (Context & Lifecycle)

#### `MiniappSDK.ready(gameId, role)`
Báo cho Host biết `iframe` đã tải xong và sẵn sàng nhận dữ liệu khởi tạo. **Bắt buộc gọi ở cuối script khởi chạy.**
- `gameId` (`string`): ID trùng với `manifest.json`.
- `role` (`'settings' | 'teacher' | 'player' | 'stage'`): Vai trò của màn hình hiện tại.

#### `MiniappSDK.onInit(callback)`
Đăng ký hàm nhận dữ liệu khởi tạo ngay khi Host gửi `MINIAPP_INIT`.
- `callback(ctx)`:
  ```typescript
  interface MiniappContext {
    gameId: string;
    role: 'teacher' | 'stage' | 'player' | 'settings';
    sessionId: string | null;       // null nếu đang mở ở role 'settings'
    selfStudentId: string | null;   // ID của học sinh (chỉ có ở role 'player')
    selfFullName: string | null;    // Tên học sinh (chỉ có ở role 'player')
    participants: SessionPlayerSnapshot[];
    serverBase: string;             // URL gốc của server (vd: "http://192.168.1.10:3001")
  }
  ```

#### `MiniappSDK.getContext()`
Trả về object `MiniappContext` hiện tại (hoặc `null` nếu chưa `MINIAPP_INIT`).

#### `MiniappSDK.onParticipants(callback)`
Lắng nghe mỗi khi có học sinh vào/ra phòng hoặc thay đổi điểm số/trạng thái.
- `callback({ participants, onlineCount })`:
  ```typescript
  interface SessionPlayerSnapshot {
    studentId: string;
    fullName: string;
    pointsBefore: number;
    sessionPoints: number;
    totalPoints: number;
    connectionStatus: 'ONLINE' | 'OFFLINE';
    statusLabel: string;
    lastSeenAt: string;
  }
  ```

---

### 2.2 Networking API (`MiniappSDK.net`)

Cho phép các màn hình của miniapp (`teacher`, `stage`, `player`) trao đổi sự kiện real-time qua mạng LAN thông qua Socket.IO của Host.

| Phương thức | Mô tả |
| :--- | :--- |
| `MiniappSDK.net.broadcast(event, data)` | Gửi sự kiện tới **tất cả** mọi người trong phiên (`teacher`, `stage`, và toàn bộ `player`). |
| `MiniappSDK.net.sendToTeacher(event, data)` | Gửi sự kiện từ `player` hoặc `stage` lên cho `teacher`. |
| `MiniappSDK.net.sendToStage(event, data)` | Gửi sự kiện tới màn hình `stage` (TV/Máy chiếu). |
| `MiniappSDK.net.sendToPlayer(studentId, event, data)` | Gửi sự kiện riêng tới một học sinh cụ thể theo `studentId`. |
| `MiniappSDK.net.on(event, handler)` | Lắng nghe một tên sự kiện `event`. Hàm nhận `(data, fromStudentId)`. Lưu ý: `fromStudentId` có giá trị khi tin nhắn được gửi từ một `player`. |

**Ví dụ:**
```javascript
// Teacher phát câu hỏi mới
MiniappSDK.net.broadcast('NEW_ROUND', { question: '2 + 2 = ?', duration: 15 });

// Player gửi đáp án về Teacher
MiniappSDK.net.sendToTeacher('SUBMIT_ANS', { choice: 1 });

// Teacher nhận đáp án từ Player
MiniappSDK.net.on('SUBMIT_ANS', (data, fromStudentId) => {
  console.log('Học sinh', fromStudentId, 'chọn:', data.choice);
});
```

---

### 2.3 Storage & SQLite Sandbox API

Mỗi miniapp (`gameId`) được cấp **một cơ sở dữ liệu SQLite riêng biệt** (`miniapp-data/<gameId>.db`), hoàn toàn cách ly với dữ liệu hệ thống và các miniapp khác.

#### Key-Value Storage (`MiniappSDK.storage`)
Phù hợp để lưu cấu hình đơn giản (độ khó, âm thanh, luật chơi...).
- `await MiniappSDK.storage.get(key)` → `Promise<any | null>`
- `await MiniappSDK.storage.set(key, value)` → `Promise<{ ok: true }>`

#### SQLite Sandbox (`MiniappSDK.sql`)
Phù hợp để lưu ngân hàng câu hỏi, bảng xếp hạng riêng, bộ đề...
- `await MiniappSDK.sql.exec(sql, params?)` → `Promise<{ changes: number, lastInsertRowid: number }>`
  Dùng cho `CREATE TABLE`, `INSERT`, `UPDATE`, `DELETE`.
- `await MiniappSDK.sql.query(sql, params?)` → `Promise<Array<Record<string, any>>>`
  Dùng cho `SELECT`.

**Ví dụ:**
```javascript
await MiniappSDK.sql.exec(`
  CREATE TABLE IF NOT EXISTS my_questions (
    id TEXT PRIMARY KEY,
    prompt TEXT NOT NULL
  )
`);
await MiniappSDK.sql.exec('INSERT INTO my_questions (id, prompt) VALUES (?, ?)', ['q1', 'Câu hỏi 1']);
const rows = await MiniappSDK.sql.query('SELECT * FROM my_questions');
```

---

### 2.4 Host Integration API (`MiniappSDK.host`)

Dùng để miniapp cập nhật điểm số, trao thành tích, ghi nhật ký lịch sử và cập nhật trạng thái học sinh lên App gốc.

| Phương thức | Tham số | Mô tả |
| :--- | :--- | :--- |
| `addPoints(studentId, deltaPoints, reason)` | `string`, `number`, `string` | Cộng (hoặc trừ nếu âm) điểm phiên và tổng điểm tích lũy cho học sinh. Tự động đồng bộ bảng điểm lên Teacher, Stage và Student. |
| `grantAchievement(studentId, title, badge)` | `string`, `string`, `string` | Trao huy hiệu thành tích (vd: `badge = '⚡'`, `title = 'Trả lời nhanh nhất'`). Hiển thị trong mục **Lớp học & Học sinh**. |
| `writeHistoryLog(title, payload)` | `string`, `object` | Ghi một dòng nhật ký tùy chọn vào lịch sử phiên chơi hiện tại. Nếu `payload` có thuộc tính `html` (chuỗi HTML), màn hình Lịch sử sẽ render phần HTML đó trong vùng cô lập (`iframe sandbox`). |
| `setPlayerStatus(studentId, statusLabel)` | `string`, `string` | Cập nhật nhãn trạng thái ngắn bên cạnh tên học sinh ở danh sách Phòng Thi (vd: `'Đã nộp'`, `'Đang quay'`, `'Đúng +100'`). |

### 2.5 Âm thanh tương tác (`MiniappSDK.sound`)

Hoạt động **100% offline** (tích hợp bộ tổng hợp âm thanh Web Audio trong `/sound-engine.js`):
- `MiniappSDK.sound.play(name)`: Phát hiệu ứng âm thanh chuẩn gồm `'click'`, `'select'`, `'tick'`, `'round-start'`, `'correct'`, `'wrong'`, `'victory'`.
- `MiniappSDK.sound.setMuted(isMuted)`: Tắt/bật âm thanh cục bộ.

---

## 3. Giao thức `postMessage` cấp thấp (Host ↔ Iframe)

Nếu không dùng `/miniapp-sdk.js`, miniapp có thể giao tiếp trực tiếp với `window.parent` bằng các bản tin JSON sau:

### 3.1 Miniapp → Host (`window.parent.postMessage`)
- **`MINIAPP_READY`**: `{ type: 'MINIAPP_READY', payload: { gameId, role } }`
- **`MINIAPP_NET_SEND`**: `{ type: 'MINIAPP_NET_SEND', payload: { target, targetStudentId?, event, data } }`
- **`MINIAPP_API_CALL`**: `{ type: 'MINIAPP_API_CALL', payload: { requestId, method, args } }`
  Các `method` hợp lệ: `'storage.get'`, `'storage.set'`, `'sql.exec'`, `'sql.query'`, `'host.addPoints'`, `'host.grantAchievement'`, `'host.writeHistoryLog'`, `'host.setPlayerStatus'`.

### 3.2 Host → Miniapp (`iframe.contentWindow.postMessage`)
- **`MINIAPP_INIT`**: `{ type: 'MINIAPP_INIT', payload: MiniappContext }`
- **`MINIAPP_PARTICIPANTS`**: `{ type: 'MINIAPP_PARTICIPANTS', payload: { participants, onlineCount } }`
- **`MINIAPP_NET_EVENT`**: `{ type: 'MINIAPP_NET_EVENT', payload: { event, data, fromStudentId? } }`
- **`MINIAPP_API_RESPONSE`**: `{ type: 'MINIAPP_API_RESPONSE', payload: { requestId, ok, data?, error? } }`

---

## 4. Local Server HTTP REST API

Mặc định server chạy tại `http://localhost:3001` (hoặc IP LAN của máy giáo viên).

### 4.1 Hệ thống, Mạng LAN & Cài đặt

| Method | Endpoint | Mô tả |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Kiểm tra server sống: `{ ok: true, time: number, lanEnabled: boolean }`. |
| `GET` | `/api/system/lan-status` | Kiểm tra trạng thái mở cổng mạng LAN: `{ enabled: boolean }`. |
| `POST` | `/api/system/lan-toggle` | Bật/tắt truy cập mạng LAN từ các thiết bị ngoài (`{ enabled: boolean }`). Máy giáo viên trên `127.0.0.1` vẫn hoạt động bình thường. |
| `GET` | `/api/network/info` | Query `?ip=...&path=/play`. Trả về danh sách card mạng LAN (`interfaces`), `selectedIp`, `port`, `joinUrl`, và `qrDataUrl` (Base64 PNG). |
| `GET` | `/api/settings` | Lấy cấu hình: `{ teacher_name, preferred_ip, server_port, default_countdown_sec, auto_off_delay_sec, reduced_motion, prefer_stage_fullscreen }`. |
| `POST` | `/api/settings` | Lưu cấu hình hệ thống (body JSON tương tự). |
| `GET` | `/api/system/firewall-check` | Kiểm tra rule Windows Firewall cho cổng hiện tại (`status: 'OK' | 'WARN'`, `message`, `commandHint`). |
| `GET` | `/api/docs/api-reference` | Tải về file `api-reference.md`. |

### 4.2 Lớp học & Học sinh (Classes & Roster)

| Method | Endpoint | Mô tả |
| :--- | :--- | :--- |
| `GET` | `/api/classes` | Lấy danh sách lớp kèm `student_count`. |
| `POST` | `/api/classes` | Tạo lớp mới: `{ name, school_year?, allow_self_enroll?, avatar_url? }`. |
| `PATCH` | `/api/classes/:id` | Cập nhật tên lớp, niên khóa, `allow_self_enroll`, hoặc `avatar_url`. |
| `DELETE` | `/api/classes/:id` | Lưu trữ (xóa mềm `is_deleted = 1`) lớp học, vẫn giữ nguyên dữ liệu lịch sử. |
| `GET` | `/api/classes/:id/students` | Lấy danh sách học sinh trong lớp kèm `player_token`, `total_points` và `achievements`. |
| `POST` | `/api/classes/:id/students` | Giáo viên thêm thủ công 1 học sinh: `{ full_name, student_code? }`. |
| `PATCH` | `/api/students/:id` | Sửa tên hoặc mã học sinh. |
| `DELETE` | `/api/students/:id` | Ẩn/xóa mềm học sinh khỏi lớp (`is_active = 0`). |

### 4.3 Đăng ký & Tham gia lớp (Public Endpoints cho Học sinh)

| Method | Endpoint | Mô tả |
| :--- | :--- | :--- |
| `GET` | `/api/public/class-enroll-info/:classId` | Lấy thông tin lớp để hiển thị trang đăng ký tên (chỉ dùng khi tạo/sửa lớp). |
| `POST` | `/api/public/enroll-class/:classId` | Học sinh tự đăng ký tên mới vào lớp `{ full_name }`. Trả về `{ studentId, fullName, playerToken, className }`. Bị từ chối (`403`) nếu `allow_self_enroll = 0`. |
| `GET` | `/api/public/join-info` | Lấy thông tin phòng chơi đang mở và danh sách tên có sẵn trong lớp (`roster`). **Không cho phép đăng ký tên mới.** |
| `POST` | `/api/public/claim-roster` | Học sinh chọn tên có sẵn `{ studentId, existingToken? }`. Trả về `{ studentId, fullName, playerToken }`. Trả về `409` nếu tên đang online ở thiết bị khác. |

### 4.4 Miniapps Registry, Import & Sandbox APIs

| Method | Endpoint | Mô tả |
| :--- | :--- | :--- |
| `GET` | `/api/miniapps` | Liệt kê tất cả miniapp (built-in + đã import). |
| `POST` | `/api/miniapps/import` | `multipart/form-data` (field `file` là `.zip`). Giải nén vào `data/minigames/<id>` và trả về `{ manifest }`. |
| `DELETE` | `/api/miniapps/:gameId` | Gỡ bỏ miniapp đã import. |
| `GET` | `/api/miniapp/:gameId/storage?key=...` | Đọc giá trị JSON từ `kv_store` của miniapp. |
| `POST` | `/api/miniapp/:gameId/storage` | Ghi `{ key, value }` vào `kv_store` của miniapp. |
| `POST` | `/api/miniapp/:gameId/sql/exec` | Thực thi `{ sql, params? }` trên SQLite riêng của miniapp. |
| `POST` | `/api/miniapp/:gameId/sql/query` | Truy vấn `{ sql, params? }` trên SQLite riêng của miniapp. |
| `POST` | `/api/miniapp/:gameId/docx-parse` | `multipart/form-data` (field `file` là `.docx`). Parse câu hỏi trắc nghiệm 4 lựa chọn (nhận diện đáp án đúng bằng **in đậm** hoặc **gạch chân**), trả về `{ candidates }`. |

### 4.5 Điều hành Phiên chơi & Xử lý Sự cố (Live Session)

| Method | Endpoint | Mô tả |
| :--- | :--- | :--- |
| `GET` | `/api/live/state` | Lấy trạng thái phiên chơi đang chạy (`LiveSessionState` hoặc `null`). |
| `POST` | `/api/sessions/start` | Mở phiên mới: `{ classId, gameId, title }`. |
| `POST` | `/api/sessions/end` | Kết thúc phiên chơi hiện tại. |
| `POST` | `/api/live/miniapp/points` | Cộng/trừ điểm từ miniapp: `{ studentId, deltaPoints, reason }`. |
| `POST` | `/api/live/miniapp/achievement` | Trao thành tích: `{ studentId, gameId, title, badge }`. |
| `POST` | `/api/live/miniapp/log` | Ghi log lịch sử: `{ gameId, title, payload }`. |
| `POST` | `/api/live/miniapp/status` | Cập nhật nhãn trạng thái: `{ studentId, statusLabel }`. |
| `POST` | `/api/live/incident/adjust-points` | Giáo viên cộng/trừ điểm thủ công (`MANUAL_OVERRIDE`): `{ studentId, deltaPoints, reason }`. |
| `POST` | `/api/live/incident/rebind` | Reset `player_token` và ngắt kết nối thiết bị cũ của `{ studentId }` để học sinh đăng nhập lại trên máy khác. |

### 4.6 Vinh danh, Lịch sử & Báo cáo (Honors, History & Reports)

| Method | Endpoint | Mô tả |
| :--- | :--- | :--- |
| `GET` | `/api/honors` | Lấy dữ liệu trang Vinh danh (`?classId=...&period=week\|month\|all&gameId=...`): `{ leaderboard, highlights, milestones }`. |
| `GET` | `/api/sessions/history` | Lấy danh sách tối đa 50 phiên chơi gần nhất (kèm `class_is_deleted`). |
| `GET` | `/api/sessions/:id/report` | Lấy báo cáo chi tiết của phiên: `{ session, players, overrides, miniappLogs }`. |

---

## 5. Socket.IO Real-Time Events

### 5.1 Kết nối & Xác thực (Handshake)
Client truyền `auth` khi khởi tạo kết nối Socket.IO:
```javascript
const socket = io('http://<LAN_IP>:3001', {
  auth: {
    role: 'player', // 'teacher' | 'stage' | 'player'
    playerToken: '...' // Bắt buộc nếu role là 'player'
  }
});
```

### 5.2 Sự kiện Server → Client

| Event | Payload | Mô tả |
| :--- | :--- | :--- |
| `session:state` | `LiveSessionState \| null` | Phát toàn bộ trạng thái phiên chơi khi bắt đầu, kết thúc hoặc mới kết nối. |
| `session:participants` | `{ participants, onlineCount }` | Phát danh sách học sinh cập nhật (online/offline, điểm, `statusLabel`). |
| `miniapp:net_event` | `{ event, data, fromStudentId? }` | Chuyển tiếp sự kiện networking của miniapp đang chạy. |
| `player:auth_ok` | `{ studentId, fullName }` | Xác nhận `playerToken` hợp lệ sau khi gửi `player:auth`. |
| `player:token_invalid` | `undefined` | Token không hợp lệ hoặc không thuộc lớp đang mở; client cần xóa token và chọn lại tên. |
| `player:kicked_rebind` | `{ reason }` | Giáo viên đã bấm Reset/Rebind kết nối, xóa tên học sinh hoặc tắt máy chủ LAN. |
| `system:lan_status` | `{ enabled }` | Thông báo trạng thái bật/tắt máy chủ LAN tới `role:teacher`. |
| `data:classes_changed` | `{ classId? }` | Tự động làm mới danh sách lớp/học sinh khi có thay đổi hoặc có học sinh tự điền tên qua QR. |
| `data:miniapps_changed` | `undefined` | Tự động làm mới Kho Trò Chơi khi nạp hoặc gỡ trò chơi. |
| `data:history_changed` | `undefined` | Tự động làm mới Lịch sử & Vinh danh khi kết thúc phiên chơi. |

### 5.3 Sự kiện Client → Server

| Event | Payload | Mô tả |
| :--- | :--- | :--- |
| `player:auth` | `{ playerToken }` | Xác thực lại `playerToken` sau khi kết nối socket. |
| `miniapp:net_send` | `{ target, targetStudentId?, event, data }` | Gửi tin nhắn miniapp qua server tới `'broadcast'`, `'teacher'`, `'stage'`, hoặc `'player'`. |

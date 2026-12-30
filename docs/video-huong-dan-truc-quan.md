# Kế hoạch video hướng dẫn trực quan — Lớp Học Vui

## Mục tiêu

Giúp giáo viên mới hiểu và thực hiện được một buổi chơi trắc nghiệm từ lúc chuẩn bị lớp đến khi xem kết quả. Video chính dự kiến 4–5 phút, tiếng Việt, quay màn hình ứng dụng thật với lời dẫn ngắn và nhãn chỉ dẫn trực quan. Học sinh chỉ cần một đoạn hướng dẫn ngắn trong cùng video để biết cách quét QR và tham gia.

## Người xem và thông điệp

- **Giáo viên:** chuẩn bị danh sách lớp, mở phòng, mời học sinh, điều khiển hoạt động và xem kết quả.
- **Học sinh:** vào `/play` bằng QR/link LAN, chọn tên trong danh sách và trả lời trên thiết bị.
- Thông điệp: **Tạo lớp → Mở phòng → Học sinh tham gia → Cùng chơi → Xem lại kết quả.**

## Luồng trải nghiệm hiện có

1. **Khởi động:** lần đầu giáo viên nhập tên ở màn chào mừng. Sau đó vào trang chủ, thanh bên có Trang chủ, Vinh danh, Phòng Thi, Lớp học, Kho Trò Chơi, Lịch sử và Cài đặt.
2. **Chuẩn bị lớp:** Lớp học → Thêm lớp mới → đặt tên/niên khóa → thêm học sinh thủ công hoặc bật cho phép tự đăng ký và đưa QR điền tên cho lớp.
3. **Mở phòng:** Phòng Thi → chọn lớp, trò chơi và tên buổi → Bắt đầu phòng thi. Bộ điều khiển mạng ở góc trên cho biết trạng thái LAN và mở QR tham gia phiên.
4. **Học sinh tham gia:** dùng điện thoại cùng mạng LAN, mở QR/link → chọn tên đã có trong danh sách. Nếu lớp cho phép, có thể đăng ký tên qua QR lớp trước; sau đó vào phòng chờ.
5. **Điều khiển buổi chơi:** giáo viên thao tác trong khung trò chơi. Với trò Trắc nghiệm 4 lựa chọn có thể chọn bộ câu hỏi, chạy câu hỏi theo thời gian và xem phần công bố đáp án. Bảng sĩ số hiển thị người tham gia; nút Xử lý mở thao tác hỗ trợ học sinh.
6. **Trình chiếu:** ưu tiên quay bản desktop phát hành. Nút Trình chiếu mở cửa sổ sân khấu toàn màn hình trên màn hình phụ; màn hình hiển thị hoạt động và bảng xếp hạng trực tiếp. Chỉ quay bản web như một hướng dẫn riêng nếu người xem mục tiêu thực sự dùng bản đó.
7. **Kết thúc và xem lại:** Kết thúc phòng; vào Lịch sử để mở báo cáo buổi chơi và xuất CSV. Trang Vinh danh tổng hợp điểm, thành tích và bộ lọc.

## Kịch bản video chính (4–5 phút)

| Thời gian | Cảnh và thao tác cần quay | Lời dẫn / chữ trên màn hình |
|---|---|---|
| 0:00–0:15 | Logo và trang chủ; chuyển nhanh qua các mục chính | “Lớp Học Vui giúp thầy cô tổ chức hoạt động tương tác trong lớp qua mạng nội bộ.” Nhãn: **Một buổi chơi, vài bước** |
| 0:15–0:35 | Nếu cần, nhập tên giáo viên; vào Lớp học | “Lần đầu sử dụng, nhập tên thầy cô để bắt đầu.” |
| 0:35–1:15 | Tạo lớp mẫu, nhập niên khóa; thêm vài học sinh. Lướt qua lựa chọn cho phép QR tự đăng ký | “Tạo lớp và chuẩn bị danh sách. Có thể nhập tên trực tiếp hoặc cho học sinh tự điền tên bằng QR của lớp.” Nhãn: **Chuẩn bị lớp** |
| 1:15–1:40 | Mở QR điền tên lớp, minh họa trang đăng ký bằng điện thoại (dữ liệu demo) | “Nếu dùng đăng ký QR, học sinh nhập họ tên trước khi vào phòng.” |
| 1:40–2:05 | Mở Phòng Thi; chọn lớp, Trắc nghiệm 4 lựa chọn, đổi tên buổi; bắt đầu | “Chọn lớp, trò chơi, đặt tên hoạt động rồi mở phòng.” Nhãn: **Mở phòng chơi** |
| 2:05–2:35 | Mở QR phiên; chuyển sang góc nhìn điện thoại, quét/đi tới `/play`, bấm tên học sinh; trở lại giáo viên thấy sĩ số cập nhật | “Cả lớp kết nối cùng mạng LAN, quét mã và chọn đúng tên. Giáo viên thấy người tham gia xuất hiện trực tiếp.” Nhãn: **Quét mã → Chọn tên** |
| 2:35–3:25 | Giáo viên chọn bộ câu hỏi và bắt đầu vòng; học sinh chọn phương án; quay trạng thái chờ/công bố đáp án; phóng nhẹ vào điểm | “Thầy cô điều khiển nhịp chơi; học sinh trả lời trên thiết bị của mình và theo dõi kết quả.” |
| 3:25–3:50 | Bấm Trình chiếu; quay màn hình sân khấu và bảng xếp hạng. Nếu không có màn hình phụ, dùng tab `/stage` trên trình duyệt | “Đưa nội dung và bảng xếp hạng lên màn hình chung để cả lớp cùng theo dõi.” |
| 3:50–4:15 | Mở sĩ số, minh họa nút Xử lý; đóng bảng; Kết thúc phòng | “Theo dõi kết nối, hỗ trợ khi cần, rồi kết thúc buổi chơi.” |
| 4:15–4:40 | Lịch sử mở báo cáo, xuất CSV; lướt Vinh danh | “Báo cáo được lưu để xem lại và xuất dữ liệu; thành tích lớp được tổng hợp ở mục Vinh danh.” |
| 4:40–4:50 | End card logo + ba bước cốt lõi | “Lớp học sẵn sàng? Mở Phòng Thi và bắt đầu hoạt động tiếp theo.” |

## Phiên bản ngắn và video nối tiếp

- **Teaser 30–45 giây:** chỉ nêu hành trình 5 bước với cảnh chọn lớp, quét QR, trả lời, bảng xếp hạng và báo cáo.
- **Hướng dẫn học sinh 45–60 giây:** vào link/QR → chọn đúng tên → chờ giáo viên mở trò chơi → trả lời → xem điểm; thêm cảnh “Đổi tên” nếu chọn nhầm.
- **Video thao tác nâng cao 2–3 phút:** quản lý danh sách/QR tự đăng ký, nạp trò chơi `.zip`, tạo trò chơi bằng AI, cài đặt và xuất báo cáo. Tách riêng để video chính tập trung vào việc tổ chức một buổi chơi.

## Cách thể hiện trực quan

- Quay màn hình ứng dụng desktop phát hành 16:9, 1080p; xen một khung điện thoại dọc khi học sinh quét QR và trả lời. Ghi lại số phiên bản/build trong metadata dự án video để có thể cập nhật khi giao diện đổi.
- Dùng một lớp và tên giả xuyên suốt (ví dụ lớp 5A, “An”, “Bình”); che hoặc tránh dữ liệu thật.
- Con trỏ có vòng sáng; phóng nhẹ vào nút đang thao tác; dùng nhãn đánh số cho từng bước và đường nối QR từ máy giáo viên sang điện thoại.
- Cắt cảnh chờ tải, gõ dài và vùng giao diện ít liên quan. Giữ mỗi thao tác đủ lâu để người xem đọc được.
- Chú thích điều kiện kết nối: điện thoại và máy giáo viên cần ở cùng mạng LAN. QR đăng ký lớp chỉ xuất hiện khi lớp cho phép tự đăng ký; trình chiếu desktop yêu cầu màn hình phụ. Trước cảnh trình chiếu, cho thấy TV/máy chiếu đã được nối và đặt làm màn hình mở rộng.
- Chỉ thu âm lời dẫn/âm thanh giao diện; không thêm nhạc nền trong bản hướng dẫn cơ bản để lời nói và thao tác rõ ràng.

## Chuẩn bị quay và hậu kỳ

1. Dựng môi trường demo với dữ liệu giả: một giáo viên, một lớp, 3–4 học sinh và bộ câu hỏi mẫu có đáp án.
2. Kiểm tra server LAN, QR phiên, QR đăng ký (nếu quay nhánh này), thiết bị học sinh và khả năng trình chiếu trước buổi quay.
3. Quay các cảnh theo thứ tự kịch bản; ưu tiên capture giao diện thật. Quay riêng màn hình giáo viên và điện thoại để dựng được khung song song.
4. Thu lời dẫn sau khi khóa hình; thêm phụ đề tiếng Việt, nhãn bước, phóng đại thao tác và chuyển cảnh gọn.
5. Rà bản dựng theo checklist: QR đọc được, trạng thái sĩ số thay đổi, học sinh thực sự vào được, câu trả lời/đáp án hiện đúng, trình chiếu hiển thị, báo cáo lịch sử có dữ liệu và thông tin demo không lộ dữ liệu cá nhân.

## Quyết định phạm vi web và desktop

- **Video chính lấy desktop làm chuẩn** vì đây là trải nghiệm chủ trì lớp và hỗ trợ trình chiếu hai màn hình rõ ràng nhất. Không trộn thao tác desktop và web trong cùng một lần walkthrough.
- Trong code hiện tại, desktop nhúng frontend từ `apps/web/dist`; server LAN của desktop cũng phục vụ frontend build từ cùng workspace. Vì vậy “web” không mặc nhiên là một giao diện cũ khác. Khác biệt thấy rõ trong kịch bản là khả năng trình chiếu: desktop mở cửa sổ sân khấu trên màn hình phụ, browser mở `/stage` ở tab mới.
- Nếu website đang được phát hành ngoài desktop có giao diện hoặc chức năng cũ hơn, hãy coi đó là một sản phẩm/phiên bản riêng: video chính vẫn hướng dẫn desktop; thêm clip web ngắn riêng sau khi kiểm tra đúng URL và build đang phát hành. Gắn nhãn nền tảng/phiên bản ở đầu clip và đường dẫn bản desktop ở end card. Không hướng người xem website theo các nút chưa có trên bản họ đang dùng.
- Chỉ quay một phiên bản UI trong mỗi video. Nếu về sau cần hỗ trợ hai nền tảng ngang nhau, duy trì một master video desktop và một phụ lục web tập trung vào điểm khác nhau (mở `/stage`, điều kiện mạng, cách chia sẻ link), thay vì dựng hai walkthrough dài trùng lặp.

## Điểm cần xác nhận trước khi quay

- Tên/mục tiêu trò chơi mẫu và nội dung câu hỏi phù hợp với độ tuổi người xem.
- Build desktop dùng quay là bản phát hành mong muốn; ghi phiên bản/build và kiểm tra luồng server LAN/QR trên chính build đó.
- TV/máy chiếu được nhận là màn hình phụ để quay cảnh trình chiếu. Nếu không có, dùng capture của một desktop demo đã kết nối màn hình phụ; không thay bằng tab web trong video chính.
- Quy trình vào học sinh minh họa bằng chọn tên từ roster ở `/play`; đăng ký QR lớp là nhánh tùy chọn.
- Giao diện trò chơi và báo cáo được quay với dữ liệu demo có sẵn, không dùng thông tin cá nhân thật.

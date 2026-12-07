# Báo cáo BE: Practice tự do và làm lại không giới hạn

**Ngày:** 07/12/2026 · **Đối tượng:** Dev Backend LearnAble  
**Phạm vi:** Chốt contract API để FE triển khai đúng flow Practice đã được chủ sản phẩm xác nhận.

## 1. Yêu cầu nghiệp vụ đã xác nhận

Flow mong muốn:

**Lecturer tạo và công bố đề Practice → Student tìm/chọn đề → Bắt đầu luyện tập bất cứ lúc nào → Nộp bài → Xem kết quả → Làm lại không giới hạn.**

- Không bắt buộc Lecturer tạo ca có giờ mở/đóng và gán từng sinh viên trước mỗi lần luyện.
- Một Student có thể có nhiều lượt làm trên cùng đề; mỗi lượt lưu bài làm và kết quả riêng.
- Làm lại tạo lượt mới, không xóa hoặc ghi đè lượt đã nộp.
- “Bất cứ lúc nào” là không phụ thuộc lịch mở/đóng ca; thời lượng của từng lượt vẫn cần chốt riêng.
- “Không giới hạn lượt” không có nghĩa được tạo đồng thời nhiều lượt đang làm hoặc bỏ giới hạn tài nguyên chạy code/TTS.

## 2. Nguồn kiểm tra và giới hạn kết luận

- FE đang cấu hình `VITE_PROXY_TARGET=https://api.learnable.site`.
- Swagger đọc trực tiếp lúc **14:01 ngày 07/12/2026, UTC+07**: <https://api.learnable.site/swagger/v1/swagger.json>.
- Giao diện Swagger: <https://api.learnable.site/swagger/index.html>.
- Có **16 path chứa practice**, bao gồm session, bài làm, chấm điểm và chạy code.
- Không đọc code BE cũ trên máy; không gọi thao tác ghi bằng tài khoản thật trong lần rà soát này.

**Lưu ý:** “Chưa thấy trong Swagger” nghĩa là chưa có contract công khai đủ để FE nối. Không khẳng định BE hoàn toàn chưa triển khai nội bộ. Riêng việc gọi start sau khi đã nộp có tạo lượt mới hay không cần BE xác nhận hoặc cung cấp test thực tế.

## 3. Contract hiện có

| Nhóm | API hiện tại | Nhận xét |
|---|---|---|
| Lecturer tạo/list session | `POST /api/v1/lecturer/practice-sessions`, `GET /api/v1/lecturer/practice-sessions` | Create nhận `examPaperId`, `name`, `opensAt`, `closesAt`, `durationMinutes` |
| Chi tiết session | `GET /api/v1/lecturer/practice-sessions/{id}` | Trả session và danh sách kết quả sinh viên |
| Gán sinh viên | `PUT /api/v1/lecturer/practice-sessions/{id}/students` | Request có `expectedRevision`, danh sách Student và accommodation |
| Chuyển trạng thái | `POST /api/v1/lecturer/practice-sessions/{id}/transition` | `action` là string; Swagger chưa mô tả đầy đủ quy tắc chuyển trạng thái |
| Student list | `GET /api/v1/me/practice-sessions` | Trả session; chưa có contract danh mục đề Practice công khai theo phạm vi Student được phép truy cập |
| Start/read bài làm | `POST` / `GET /api/v1/me/practice-sessions/{id}/attempt` | Trả một attempt; POST không có request body. Chưa mô tả rõ resume và retake |
| Lưu/nộp | `PUT .../{id}/answers`, `POST .../{id}/submit` | Định danh qua session; chưa chọn rõ attempt nào khi có nhiều lượt |
| Kết quả Student | `GET /api/v1/me/practice-sessions/{id}/result` | Một kết quả theo session; chưa có lịch sử hoặc chọn lượt |
| Chấm bài | `GET .../{id}/attempts/{attemptId}/grading`, `PUT .../{id}/attempts/{attemptId}/grading/{questionId}` dưới `/lecturer/practice-sessions` | Đã định danh theo attempt, có thể tái sử dụng nếu BE bảo đảm scope và quyền |
| Công bố/xuất kết quả | `POST .../{id}/results/release`, `GET .../{id}/results/export` dưới `/lecturer/practice-sessions` | Công bố ở cấp session; cần chốt cách áp dụng cho luyện tự do |
| Chạy/nộp code | `/api/v1/me/practice-sessions/{sessionId}/attempts/{attemptId}/questions/{questionId}/code-runs`, `.../code-submissions` | Đã có attemptId, không cần yêu cầu lại API này nếu dùng được cho flow mới |

`PracticeSessionResponseModel` vẫn có `opensAt`, `closesAt`, `durationMinutes`, `registered`, `releasedAt`. Chưa thấy các cấu hình rõ ràng về chế độ tự luyện, số lượt, quyền truy cập và cách trả kết quả từng lượt.

## 4. Những điểm BE cần xác nhận hoặc bổ sung

### P0 — Student xem và chọn đề được phép luyện

- Cần API danh mục đề/hoạt động Practice đã công bố mà Student được phép truy cập, không bắt buộc gán roster từng buổi.
- Cần filter theo môn, từ khóa, phân trang và trạng thái khả dụng.
- Trả tối thiểu: ID hoạt động luyện, tên, môn, phiên bản đề, số câu, tổng điểm, thời lượng nếu có, quyền bắt đầu/tiếp tục và trạng thái công bố.
- Scope vẫn phải theo trường/môn/quyền; không mặc định mọi Student được đọc đề của mọi trường.
- Không trả đáp án đúng, test case ẩn hoặc dữ liệu chấm nội bộ trong danh mục/start payload.

### P0 — Chế độ tự luyện không bắt buộc lịch và roster

- Bổ sung mode rõ ràng hoặc resource tương đương để BE phân biệt luyện tự do với session có lịch.
- Với mode tự luyện, không bắt buộc `opensAt`/`closesAt` hay Student phải có tên trong roster, nhưng vẫn kiểm tra quyền truy cập hoạt động.
- Lecturer có thể công bố/ngừng nhận lượt mới; cần chốt ảnh hưởng đến lượt đang làm.
- Nếu dùng lại `practice-sessions`, cần mô tả trong Swagger thay vì FE tự gửi ngày giả hoặc tự tạo session mới cho mỗi lần làm.

### P0 — Tạo lượt mới và tiếp tục lượt đang làm

BE cần trả lời trực tiếp:

1. Gọi `POST .../{id}/attempt` khi chưa làm: tạo lượt mới?
2. Khi có lượt đang làm: resume lượt đó hay tạo lượt khác?
3. Khi lượt trước đã Submitted: có tạo attempt mới không? Nếu có, vui lòng cập nhật mô tả và cung cấp response mẫu với `attemptId` mới.
4. Cách chống tạo trùng khi double-click, retry mạng hoặc mở nhiều tab?

Contract cần đáp ứng:

- Không giới hạn số lượt đã hoàn thành trên một hoạt động luyện.
- Khuyến nghị chỉ một lượt Active cho mỗi Student/hoạt động tại một thời điểm.
- Có cơ chế idempotency cho tạo lượt mới, để retry cùng thao tác không tạo hai attempt.
- Tách rõ “resume” và “start new attempt”; không cho thao tác làm lại vô tình ghi đè bài cũ.
- Lượt mới phải có `attemptId` riêng và câu trả lời ban đầu riêng, không kế thừa đáp án cũ ngoài chủ đích nghiệp vụ.

### P0 — Lưu/nộp/kết quả phải xác định đúng lượt

- API hiện tại `answers`, `submit`, `result` chỉ có session ID trên URL. Với nhiều lượt, cần thêm attempt ID qua path/body hoặc cơ chế tương đương được tài liệu hóa rõ ràng.
- Không được lưu nhầm sang lượt mới nếu request của tab cũ về trễ.
- BE kiểm tra Student sở hữu attempt, attempt còn Active, deadline nếu có, và phiên bản đề của lượt đó.
- Submit cần idempotent, không tạo thêm kết quả hoặc trừ điểm hai lần khi retry.

### P0 — Lịch sử và kết quả theo từng lượt

- Cần danh sách các lượt của Student trên hoạt động luyện: phân trang, số thứ tự lượt, thời điểm bắt đầu/nộp, trạng thái chấm, điểm và quyền review.
- Có API đọc lại từng attempt/result bằng attempt ID sau khi Student đã tạo lượt tiếp theo.
- Chốt chính sách tổng hợp tiến độ: điểm gần nhất, cao nhất hoặc cả hai; không FE tự chọn nếu nghiệp vụ chưa xác nhận.
- Nếu Lecturer xem/export kết quả, cần phân biệt từng lượt hoặc nêu rõ chỉ hiển thị lượt gần nhất/cao nhất; tránh báo cáo một dòng không xác định đại diện cho lượt nào.

### P1 — Chính sách chấm và hiện đáp án

- Trắc nghiệm: cần xác nhận chấm tự động và thời điểm Student được xem điểm/đáp án sau mỗi lần nộp.
- Code: tái sử dụng API đã có; cần trạng thái đang chấm, chấm xong hoặc lỗi xử lý cho từng lượt.
- Tự luận/PlantUML: nếu vẫn chờ Lecturer chấm thì trả trạng thái chờ chấm rõ ràng; không gán điểm 0 thay cho chưa chấm.
- Chốt luyện tự do có cần Lecturer release từng session hay được tự động công bố kết quả theo chính sách hoạt động.
- Quyền xem đáp án phải được BE thực thi; FE ẩn nút không thay cho việc server bảo vệ dữ liệu.

## 5. Gợi ý contract — không phải API đã tồn tại

**Các URL và field trong mục này chỉ là đề xuất để trao đổi. BE có thể mở rộng resource hiện tại nếu đáp ứng đủ hành vi.**

| Mục đích | Ví dụ contract đề xuất |
|---|---|
| Danh mục đề luyện | `GET /api/v1/me/practice-papers?SubjectId=...&Search=...&Page=1&PageSize=20` |
| Tạo lượt mới | `POST /api/v1/me/practice-papers/{practiceId}/attempts`, body `{ "operationId": "uuid" }` |
| Lịch sử lượt | `GET /api/v1/me/practice-papers/{practiceId}/attempts?Page=1&PageSize=20` |
| Đọc/tiếp tục một lượt | `GET /api/v1/me/practice-attempts/{attemptId}` |
| Lưu câu trả lời | `PUT /api/v1/me/practice-attempts/{attemptId}/answers` |
| Nộp bài | `POST /api/v1/me/practice-attempts/{attemptId}/submit` |
| Xem kết quả | `GET /api/v1/me/practice-attempts/{attemptId}/result` |

Các cấu hình có thể cân nhắc: `mode: SelfPaced`, `maxAttempts: null` nghĩa là không giới hạn, `durationMinutes: null` nếu không bấm giờ, và policy hiện điểm/đáp án. BE cần chốt tên field, nullability, enum và semantics trước khi FE nối.

Một attempt nên nhận diện được ít nhất: `attemptId`, `practiceId` hoặc `sessionId`, `attemptNumber`, `paperVersionId`, `status`, `startedAt`, `deadlineAt` nếu áp dụng, `submittedAt`, `gradingStatus` và trạng thái cho phép xem kết quả.

## 6. Bộ tình huống nghiệm thu đề nghị BE kiểm tra

| # | Tình huống | Kết quả mong muốn |
|---|---|---|
| 1 | Lecturer công bố một đề luyện; Student hợp lệ chưa được gán roster | Student thấy đề và bắt đầu được |
| 2 | Student bắt đầu ngoài giờ của một ca thi cụ thể | Bắt đầu được nếu hoạt động tự luyện đang công bố |
| 3 | Reload hoặc bấm tiếp tục khi đang làm | Resume đúng attempt, giữ câu trả lời đã lưu |
| 4 | Retry cùng request tạo lượt do mạng chậm | Chỉ tạo một attempt |
| 5 | Nộp lượt 1 rồi bấm Làm lại | Tạo lượt 2 có ID mới; lượt 1 và kết quả vẫn còn |
| 6 | Lặp lại nhiều lượt, vượt một giới hạn thử nghiệm nhỏ | Không bị giới hạn số lượt theo nghiệp vụ; vẫn áp dụng rate limit kỹ thuật hợp lý |
| 7 | Request lưu của lượt cũ đến sau khi đã mở lượt mới | Không sửa lượt mới hoặc sửa lượt cũ đã nộp |
| 8 | Mở lại kết quả lượt 1 sau khi hoàn thành lượt 2 | Trả đúng điểm và review lượt 1 |
| 9 | Student khác gọi attempt ID không thuộc mình | Bị từ chối, không lộ bài/đáp án |
| 10 | Lecturer sửa hoặc ngừng công bố đề sau khi có lượt làm | Lịch sử vẫn gắn đúng snapshot; chính sách với lượt Active được áp dụng rõ ràng |
| 11 | Đề có code/tự luận chưa chấm xong | Student thấy trạng thái chờ chấm; làm lại không ghi đè job/điểm lượt trước |
| 12 | Chính sách không cho xem đáp án | Response cũng không làm lộ đáp án/test case ẩn |

## 7. Ảnh hưởng FE và nội dung cần BE phản hồi

FE hiện triển khai mô hình session: Lecturer đặt giờ, gán Student, mở/đóng session và release kết quả; Student vào một attempt theo session. Do đó chưa thể đổi hoàn chỉnh sang tự luyện vô hạn chỉ bằng sửa nút hoặc bỏ kiểm tra thời gian ở FE.

Sau khi BE chốt contract, FE sẽ cập nhật:

1. Danh mục đề luyện theo môn và quyền truy cập.
2. Các nút Bắt đầu, Tiếp tục, Làm lại theo trạng thái server trả về.
3. Định danh attempt xuyên suốt lưu/nộp/chạy code/xem kết quả.
4. Lịch sử từng lượt và điểm gần nhất/cao nhất theo nghiệp vụ đã chốt.
5. Quản lý công bố đề và chính sách kết quả phía Lecturer.

**Nhờ BE phản hồi:** hiện server đã hỗ trợ nội bộ các hành vi nào, endpoint tái sử dụng được, behavior start sau khi Submitted, chính sách roster/thời gian, kết quả từng lượt, cùng Swagger/response mẫu và dữ liệu test. Nếu đã hỗ trợ, chỉ cần hoàn thiện tài liệu và chỉ rõ contract; không nhất thiết tạo thêm toàn bộ endpoint theo ví dụ trên.

**Báo cáo này không thay đổi BE hoặc FE và không phải xác nhận đã kiểm thử end-to-end.**

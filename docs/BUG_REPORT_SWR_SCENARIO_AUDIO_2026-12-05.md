# Báo cáo lỗi: Audio Scenario của đề SWR bị kẹt ở Queued

**Ngày ghi nhận:** 05/12/2026

**Mức độ:** Cao — không thể publish hoặc đóng gói đề SWR có Scenario.

**Môi trường:** Giao diện Lecturer tại `http://localhost:5173`, kết nối BE qua `https://api.learnable.site`.

**Bộ phận cần kiểm tra:** BE và TTS worker.

**Paper ID đã xác nhận:** `772d10a1-7d5a-4d60-93af-b7ac67122abf`.

## Hiện tượng

Tại bước **Build the exam paper**, đề nháp SWR302 đã có nội dung **Shared scenario**, nhưng trạng thái audio của Scenario luôn là **Queued**. Audio của 4 câu hỏi vừa import đã **Ready** nhờ Local Agent; riêng Scenario không chuyển sang **Generating** hoặc **Ready**. Vì vậy, người dùng chưa thể publish hoặc đóng gói đề có Scenario.

Thông tin trên dựa vào ảnh, phản ánh từ người dùng và response Network của phiên Lecturer đang đăng nhập. Chưa có log worker hoặc cấu hình TTS trên EC2; vì vậy chưa thể khẳng định nguyên nhân gốc.

**Response thực tế đã kiểm tra:** `GET /api/v1/exampapers/772d10a1-7d5a-4d60-93af-b7ac67122abf/scenario-audio` trả HTTP `200 OK`, `data.status: "Pending"`, `data.errorCode: null`, `data.audio: null`, `errors: null`. Header `Date` của một response là `Sat, 05 Dec 2026 16:22:54 GMT` (23:22:54 giờ Việt Nam). Một request Scenario sau đó trong cùng phiên Network vẫn trả `Pending` và `errorCode: null`. **Hiện chưa có mã lỗi BE; job đang kẹt ở Pending.**

![Scenario audio vẫn hiển thị Queued trong trang tạo đề SWR](evidence/swr-scenario-audio-queued.png)

## Cách tái hiện

1. Đăng nhập bằng tài khoản Lecturer sở hữu một đề SWR302 đang ở trạng thái Draft.
2. Nhập nội dung vào **Shared scenario** và lưu đề.
3. Mở bước **Build the exam paper**, xem trạng thái audio của **Shared scenario**.
4. Chờ một lúc rồi bấm **Check scenario audio**. Ghi nhận trạng thái có rời `Queued` hay không.
5. Thử publish hoặc đóng gói đề và lưu response nếu BE từ chối.

**Kỳ vọng:** BE worker nhận job, chuyển từ `Pending` sang `Processing`, tạo và lưu audio, rồi trả `Ready`. Sau đó đề có thể publish/đóng gói nếu đáp ứng các điều kiện khác.

**Thực tế người dùng báo:** Scenario vẫn `Queued` trong khi audio câu hỏi đã `Ready`; việc publish/đóng gói bị chặn.

## API và dữ liệu cần lấy để điều tra

Paper ID của trường hợp này là `772d10a1-7d5a-4d60-93af-b7ac67122abf`. Che access token trước khi gửi log hoặc ảnh Network.

| API | Dữ liệu cần ghi nhận |
| --- | --- |
| `GET /api/v1/exampapers/{paperId}/scenario-audio` | HTTP status, `data.status`, `data.errorCode`, `data.audio` có null không, thời điểm gọi. Gọi lại sau khi chờ. |
| `POST /api/v1/exampapers/{paperId}/scenario-audio/retry` | HTTP status và response khi trạng thái là `Failed` hoặc `Missing`. |
| API publish hoặc đóng gói đề | HTTP status, thông báo lỗi và trace/correlation ID nếu có. |

FE hiển thị `Queued` khi API trả `Pending`. FE tự gọi lại API mỗi 5 giây khi trạng thái là `Pending` hoặc `Processing`; nút **Check scenario audio** gọi lại ngay. Nút **Create scenario audio** chỉ yêu cầu tạo lại khi API báo `Failed`, `Missing` hoặc `Cancelled`. Gửi lại yêu cầu khi job đang `Pending` không làm worker xử lý job nhanh hơn.

## Những điểm BE cần kiểm tra

1. Xác nhận bản BE đang triển khai có `ScenarioAudioWorker` và migration cho bảng job/audio của Scenario.
2. Xác nhận TTS được bật và worker đang chạy. Kiểm tra job của `{paperId}` có được claim không, thời điểm lease/retry có cập nhật không.
3. Tìm log `Scenario audio worker unavailable` hoặc `Scenario audio generation failed`; kiểm tra `ErrorCode` và số lần thử của job.
4. Kiểm tra BE có gọi được dịch vụ TTS, tạo được audio và tải/lấy lại được tệp từ audio storage không.
5. Nếu job đã `Ready` nhưng vẫn không publish được, kiểm tra hash của nội dung Scenario hiện tại có khớp audio đã lưu và tệp audio còn tồn tại không.

## Hành vi theo mã BE hiện tại

- `ExamPaperScenarioAudioController` cung cấp `GET /exampapers/{id}/scenario-audio` và `POST /exampapers/{id}/scenario-audio/retry`.
- `ScenarioAudioWorker.RunOnceAsync` không nhận job khi TTS bị tắt. Khi TTS bật, worker nhận job, tạo audio, tải lên storage và hoàn tất job.
- `ExamPaperScenarioService.FreezeAsync` từ chối đề có Scenario nếu audio chưa `Ready`, không khớp nội dung hiện tại hoặc tệp không còn trong storage. Thông báo lỗi: `Scenario audio must be Ready and match the current scenario.`
- Local Agent đang xử lý audio câu hỏi theo luồng riêng, không xử lý audio Scenario.

## Điều kiện xác nhận đã sửa

- Với đề Draft bị ảnh hưởng, API Scenario chuyển từ `Pending`/`Processing` sang `Ready` và trả audio có thể phát.
- Lecturer publish/đóng gói được đề với nội dung Scenario không đổi.
- Nếu tạo audio thất bại, API trả `Failed` cùng mã lỗi rõ ràng để có thể thử lại; job không bị kẹt mãi ở `Pending` mà không rõ lý do.

**Cần BE bổ sung khi điều tra:** Log worker và bản ghi job tương ứng với paper ID ở trên. Ảnh trạng thái lỗi đã được đính kèm trong tài liệu này.

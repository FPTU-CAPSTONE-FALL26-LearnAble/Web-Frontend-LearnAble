# Báo cáo lỗi: Scenario audio được báo đã yêu cầu nhưng chưa thấy AI Local TTS nhận xử lý

- Ngày ghi nhận: 07/12/2026 (giờ Việt Nam).
- Môi trường BE: https://api.learnable.site/api/v1
- Môi trường FE: http://localhost:5173
- Màn hình: Lecturer → Build paper → Shared scenario.
- Thiết bị theo ảnh: LAPTOP_THANHTAI.
- Model theo ảnh: vieneu-v2-ngoc-huyen-20261206.

## 1. Hiện tượng

Người dùng bấm tạo lại audio cho Shared scenario. FE hiển thị “Scenario audio requested”, trạng thái Scenario là “Queued”, nhưng ứng dụng Local TTS vẫn hiển thị “Ready · waiting for jobs”, chưa quan sát thấy bắt đầu xử lý Scenario hoặc audio Scenario sẵn sàng.

Trong cùng quá trình thử, người dùng cho biết audio câu hỏi có thể tạo được khi chọn Vietnamese. Điều này chưa chứng minh luồng Scenario hoạt động.

## 2. Cách tái hiện

1. Đăng nhập Lecturer và mở đề Draft có nội dung Shared scenario.
2. Mở Local TTS Agent đã pair với server api.learnable.site.
3. Chọn ngôn ngữ Vietnamese cho Scenario; không nhập voice ID vì FE dùng mặc định BE.
4. Bấm Regenerate tại Shared scenario.
5. Quan sát thông báo thành công, trạng thái Scenario và trạng thái nhận job trên Agent.

## 3. Kết quả thực tế và mong đợi

**Thực tế:** FE báo đã gửi yêu cầu; Scenario vẫn Queued, Agent chưa thể hiện nhận job Scenario.

**Mong đợi:** BE tạo hoặc cập nhật job Scenario hợp lệ; Agent claim được job, tổng hợp audio, upload và complete; trạng thái Scenario chuyển sang Ready và có audio phát được. Nếu không thể tạo hoặc phân phối job, API cần trả lỗi cụ thể để FE hiển thị.

## 4. API FE đang dùng

### Tạo lại Scenario

POST /api/v1/exampapers/{paperId}/scenario-audio/retry

```json
{
  "language": "vi"
}
```

FE không gửi voiceId, để BE chọn giọng mặc định. Với lựa chọn English, payload dùng language = en.

### Theo dõi Scenario

GET /api/v1/exampapers/{paperId}/scenario-audio

FE theo dõi Pending/Processing và cập nhật định kỳ. Thông báo “Scenario audio requested” xác nhận request thành công ở FE, không xác nhận Agent đã claim hay hoàn tất job.

### Agent nhận và hoàn tất job

- POST /api/v1/tts-agents/jobs/claim
- POST /api/v1/tts-jobs/{jobId}/heartbeat
- POST /api/v1/tts-jobs/{jobId}/upload-url
- POST /api/v1/tts-jobs/{jobId}/complete
- POST /api/v1/tts-jobs/{jobId}/fail

Swagger server có các trường jobType, paperId, language, textSnapshot, sourceHash, sourceRevision trong TtsClaimDto. Đây là bằng chứng về contract, chưa phải bằng chứng job Scenario cụ thể đã đi hết luồng.

## 5. Bằng chứng log và giới hạn kết luận

Log đã đọc từ máy người dùng:
C:/Users/ADMIN/AppData/Local/LearnAbleTTS/logs/agent.log

| Thời điểm 07/12/2026 | Sự kiện | Ý nghĩa |
| --- | --- | --- |
| 14:28:53 | REQUEST_FAILED, stage=claim, HTTP 500 | Lỗi nhận job đã xảy ra trước đó; không khẳng định vẫn còn xảy ra ở lần thử mới. |
| 14:40:27 | CONNECTION_FAILED, stage=heartbeat, ConnectError | Lỗi kết nối tại thời điểm đó. |
| 14:53:51 | AUTH_REQUIRED, stage=heartbeat, HTTP 401 | Có lỗi xác thực tại thời điểm đó; cần đối chiếu trạng thái pair/token hiện tại. |
| 15:00:09 | JOB_COMPLETE | Agent đã xử lý thành công một job sau các lỗi cũ. |
| 15:08:06 | JOB_COMPLETE | Agent tiếp tục có job hoàn tất. |

Hai dòng JOB_COMPLETE cùng ghi jobId 394ec923-1343-4e33-8325-8e3b4cc4e8c7. Log này không kèm jobType hoặc paperId nên không thể kết luận đây là Scenario. Không dùng các lỗi 500 cũ làm nguyên nhân đã xác nhận của sự cố hiện tại.

Ảnh Agent cho thấy “Ready · waiting for jobs” và có thời điểm server contact gần đây. Heartbeat thành công không chứng minh API claim đã trả job Scenario.

## 6. Lỗi cấu hình ngôn ngữ đi kèm

Khi chọn English cho Scenario, người dùng từng nhận:

> No configured scenario voice matches language and voiceId.

Cần kiểm tra giọng mặc định cho en và vi. Chọn Vietnamese không dịch nội dung tiếng Anh sang tiếng Việt; nếu nội dung đầu vào là tiếng Anh, việc audio vẫn đọc tiếng Anh không tự nó chứng minh lỗi chọn ngôn ngữ.

Lỗi thiếu giọng English và hiện tượng Scenario Queued nhưng Agent không nhận cần được điều tra riêng.

## 7. Đề nghị dev BE kiểm tra

1. Dùng paperId của lần tái hiện để truy vết request retry, response và bản ghi job thực tế. Xác định jobId và jobType của Scenario.
2. Kiểm tra request retry có đưa Scenario vào hàng đợi mà Local TTS Agent đang claim hay vẫn đi vào worker/luồng cũ.
3. Kiểm tra điều kiện lọc claim: chủ sở hữu, tenant/university, trạng thái job, language/voice, model tương thích, source revision/hash và lease.
4. Đối chiếu phản hồi jobs/claim ngay sau lần retry: trả job, trả rỗng hay lỗi. Ghi rõ lý do job Scenario không đủ điều kiện được nhận.
5. Kiểm tra Agent phiên bản đang cài có xử lý payload Scenario mới, kể cả slideId null và các trường paperId/jobType, hay không.
6. Nếu job đã hoàn tất, kiểm tra audio đã được gắn lại vào Scenario đúng paper và source revision chưa; API trạng thái có trả Ready và audio tương ứng không.
7. Kiểm tra chọn giọng mặc định theo language khi FE không gửi voiceId.
8. Đề nghị thêm correlation/request ID, jobId, paperId, jobType vào log để truy vết xuyên suốt retry → claim → complete → Scenario Ready.

## 8. Thông tin cần thu thập khi tái hiện tiếp

- paperId, thời điểm bấm tạo lại và tài khoản/tenant thực hiện.
- HTTP status và response body của retry và GET scenario-audio.
- jobId Scenario được tạo và phản hồi claim tương ứng.
- Log BE/Agent cùng thời điểm, phiên bản Agent.

Hiện chưa có response thực tế của claim hoặc log server gắn với lần retry Scenario mới nhất. Nguyên nhân gốc chưa được xác nhận. Không đưa token, cookie hoặc thông tin đăng nhập vào report bổ sung.

## 9. Tiêu chí nghiệm thu

- Tạo Scenario với Vietnamese và giọng mặc định: Agent nhận đúng job, hoàn tất, Scenario Ready, phát được audio đúng nội dung.
- English: tạo thành công nếu có giọng được cấu hình; nếu chưa hỗ trợ, trả lỗi rõ ràng.
- Kiểm tra lại khi Scenario đang Pending, đã Ready và sau khi sửa nội dung để không gắn nhầm audio cũ.
- Việc nhận job Scenario không làm hỏng luồng audio câu hỏi và tài liệu.

Báo cáo chỉ ghi nhận và đề nghị kiểm tra; không thay đổi BE hoặc Agent.

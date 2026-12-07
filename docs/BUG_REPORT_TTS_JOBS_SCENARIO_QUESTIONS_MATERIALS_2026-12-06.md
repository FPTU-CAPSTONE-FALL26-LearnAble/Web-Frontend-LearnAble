# Báo cáo lỗi: Audio đã được yêu cầu nhưng Agent chưa nhận hoặc chưa xử lý

- Ngày ghi nhận: 06/12/2026, múi giờ Việt Nam (UTC+7).
- Phạm vi: audio bối cảnh chung (Scenario), câu hỏi và tài liệu upload.
- Mức ảnh hưởng đề xuất: Cao — làm gián đoạn chuẩn bị học liệu và đề thi có audio.
- Trạng thái: Cần điều tra BE và TTS Agent; có bằng chứng một job đã hoàn tất, chưa xác nhận toàn bộ luồng hoạt động ổn định.

## 1. Hiện tượng người dùng báo cáo

Giảng viên đã đăng ký và ghép nối thiết bị, sau đó bấm tạo/tạo lại audio cho Scenario, câu hỏi và tài liệu. Giao diện web có phản hồi yêu cầu tạo audio nhưng ứng dụng TTS có lúc vẫn hiển thị `IDLE`, không thấy bắt đầu xử lý hoặc không thấy audio mới xuất hiện.

Không được dùng riêng trạng thái `IDLE` để kết luận request đã thất bại: Agent có thể chưa có job tương thích, chưa tới lượt claim, đã xử lý xong, hoặc luồng đó thuộc worker khác.

## 2. Môi trường và thiết bị đã ghi nhận

| Thành phần | Giá trị |
|---|---|
| FE thử nghiệm | http://localhost:5173 |
| BE sử dụng | https://api.learnable.site/api/v1 |
| Ứng dụng | LearnAble TTS Agent 0.2.0 trên Windows |
| Thiết bị | LAPTOP_THANHTAI |
| Agent ID | 331ce565-a92a-4aa2-be1f-5b077c4e37ce |
| Model Agent báo cáo | vieneu-v2-ngoc-huyen-20261206 |
| GPU | NVIDIA GeForce RTX 3050 Ti Laptop GPU, khoảng 4 GB VRAM |
| PyTorch / CUDA | 2.8.0+cu128 / 12.8 |

Phản hồi danh sách thiết bị do người dùng cung cấp xác nhận model mới và heartbeat lúc `2026-12-06T06:48:21.534809+00:00` (13:48:21 giờ Việt Nam). Thiết bị hết hạn lúc `2026-12-06T14:38:41.079873+00:00` (21:38:41 giờ Việt Nam), `revokedAt: null` tại thời điểm phản hồi đó. Đây là ảnh chụp trạng thái tại thời điểm ghi nhận, không phải xác nhận phiên hiện tại luôn hợp lệ.

Thư mục model đang cấu hình chứa cả `manifest.json` và `manifest.sha256`. Chưa có bằng chứng lỗi do thiếu checksum.

## 3. Các luồng cần kiểm tra riêng

### A. Scenario của đề thi

1. Mở đề Draft có Shared scenario.
2. Bấm Create scenario audio hoặc retry khi giao diện cho phép.
3. Kiểm tra trạng thái và nội dung lỗi của API.

API liên quan:

- `GET /api/v1/exampapers/{paperId}/scenario-audio`
- `POST /api/v1/exampapers/{paperId}/scenario-audio/retry`

Theo mã BE đã kiểm tra, Scenario được xử lý bởi worker TTS trên BE. Local TTS Agent hiện không phải bên nhận job Scenario. Vì vậy không kỳ vọng Agent chuyển từ IDLE sang GENERATING khi chỉ tạo Scenario.

Kỳ vọng: worker BE nhận và xử lý job; trạng thái chuyển Pending → Processing → Ready, trả audio phát được. Khi không thể xử lý, API cần trả trạng thái/lý do đủ rõ để FE hiển thị.

Bằng chứng cũ: một lần kiểm tra trước đây API trả `status: Pending`, `errorCode: null`, `audio: null` cho paper `772d10a1-7d5a-4d60-93af-b7ac67122abf`. Không coi đây là trạng thái mới nhất. BE đã có commit `452a8d8` sửa scope của Scenario worker; cần kiểm tra job cụ thể sau triển khai.

Lưu ý: endpoint retry hiện không ép tạo lại Scenario đã Ready và còn file hợp lệ. Không nên hiển thị retry như chức năng force-regenerate nếu BE chưa hỗ trợ.

### B. Câu hỏi, gồm câu hỏi vừa import

1. Import câu hỏi hoặc mở một câu đã lưu.
2. Bấm tạo audio; nếu câu đã có audio, xác nhận Regenerate with Local TTS.
3. Kiểm tra request trả về job nào, trạng thái gì và Agent có claim job đó không.

API liên quan:

- `POST /api/v1/lecturer/questions/{questionId}/audio/generate`
- `GET /api/v1/question-audio-generation/questions/{questionId}`
- `GET /api/v1/lecturer/tts-options`
- `POST /api/v1/tts-agents/jobs/claim`

FE hiện gửi `force: true` khi người dùng xác nhận tạo lại audio; tạo audio còn thiếu dùng `force: false`. Request có `idempotencyKey` mới và `includeOptions: true`.

Trường hợp trước đã quan sát: Retry on server trả thông báo Nothing to queue khi audio đã Ready. Đây là hành vi bỏ qua audio đã có của luồng retry, chưa chứng minh Local TTS bị lỗi. FE đã tách hành động tạo lại qua Local TTS và vô hiệu retry server khi toàn bộ audio đã Ready.

Kỳ vọng: tạo lại phải sinh/đưa vào hàng đợi job phù hợp, Agent claim được và audio mới được gắn lại đúng câu hỏi/đáp án. Kiểm tra các segment Coding riêng nếu câu hỏi là Coding.

### C. Tài liệu upload

1. Upload tài liệu hợp lệ, chờ trích xuất nội dung trang/slide hoàn tất.
2. Mở Material Audio Studio, tạo audio cho một trang trước, rồi thử tạo cả tài liệu.
3. Theo dõi job/batch, phiên bản audio, Agent claim và kết quả upload.

API liên quan:

- `GET /api/v1/lecturer/materials/{materialId}/slides`
- `POST /api/v1/lecturer/materials/{materialId}/audio/generate`
- `POST /api/v1/lecturer/slides/{slideId}/audio/generate`
- `POST /api/v1/lecturer/slides/{slideId}/audio/regenerate`
- `GET /api/v1/lecturer/tts-batches/{batchId}`
- `GET /api/v1/lecturer/tts-jobs/{jobId}`
- `POST /api/v1/tts-agents/jobs/claim`

Kỳ vọng: trang có nội dung hợp lệ tạo được job, Agent xử lý đúng phiên bản model, upload thành công, có audio để nghe/duyệt. Upload tài liệu không tự chứng minh audio đã được tạo; cần kiểm tra trạng thái extraction và request generate.

Chưa thu thập được materialId, slideId, batchId và response cụ thể của lần lỗi người dùng báo cáo. Dev cần bổ sung để tái hiện chính xác.

## 4. Log thực tế trên máy

Nguồn: `%LOCALAPPDATA%\LearnAbleTTS\logs\agent.log`. Thời gian log dưới đây được ghi theo giờ cục bộ trên máy.

```text
2026-12-06 00:34:39 WARNING CONNECTION_FAILED
2026-12-06 13:37:10 WARNING AUTH_REQUIRED
2026-12-06 14:13:25 WARNING CONNECTION_FAILED
2026-12-06 14:13:27 WARNING CONNECTION_FAILED
2026-12-06 14:14:39 WARNING AUTH_REQUIRED
2026-12-06 14:20:41 INFO JOB_COMPLETE
  jobId: 5c9560a5-0a96-4519-a5a7-991bb9886d81
  durationSeconds: 230.813
  wavBytes: 990284
  audioSeconds: 20.63
```

Ý nghĩa và giới hạn:

- Có cảnh báo kết nối và xác thực tại các thời điểm cụ thể. Log hiện không chứa HTTP status/response chi tiết để xác định nguyên nhân gốc.
- Có ít nhất một job đã hoàn tất sau đó. Cần tra job ID trên BE để xác định thuộc câu hỏi hay tài liệu, và xác nhận audio đã hiển thị/phát được trên FE.
- Không kết luận Agent chưa từng nhận job hoặc toàn bộ hệ thống TTS ngừng hoạt động.
- `CONNECTION_FAILED`, `AUTH_REQUIRED` là mã sự kiện phía Agent; không tự coi chúng là mã lỗi API BE. `IDLE` là trạng thái chờ, không phải mã lỗi.

## 5. Giả thuyết cần xác minh, chưa phải kết luận

1. **Model job không khớp Agent:** Agent báo model mới. Mã cấu hình mặc định BE từng dùng `ngoc-huyen-kaggle-20261108`; chưa xác nhận cấu hình server thực tế. Cần lấy `/lecturer/tts-options` và model lưu trên từng job. Theo mã BE, Agent chỉ claim job tương thích model/capabilities.
2. **Xác thực/phiên thiết bị:** kiểm tra token thiết bị, agentId, chủ sở hữu và môi trường của request claim tại thời điểm AUTH_REQUIRED. Không nhầm token đăng nhập FE với token thiết bị.
3. **Kết nối tới BE/storage:** kiểm tra HTTP status, timeout và bước upload tương ứng CONNECTION_FAILED.
4. **Scenario worker chưa xử lý được:** kiểm tra worker đang hoạt động, cấu hình TTS, endpoint tổng hợp giọng nói, lease và lỗi job. Không chuyển trách nhiệm này sang Local Agent.
5. **FE chưa làm mới trạng thái/audio:** đối chiếu job đã complete với trạng thái câu hỏi/slide và playback URL; loại trừ dữ liệu cache hoặc chỉ thiếu việc tải lại giao diện.
6. **Tài liệu chưa trích xuất xong/nội dung rỗng:** kiểm tra từng slide trước khi sinh audio.

## 6. Dữ liệu cần dev thu thập

- HTTP status và response đã loại bỏ bí mật của các request generate/retry, options, claim và job/batch status.
- paperId/questionId/materialId/slideId, jobId/batchId, thời điểm bấm và tài khoản sở hữu; kiểm tra cùng môi trường server.
- ModelId, modelVersion, voice và language của job so với capabilities Agent.
- Trạng thái job, lần thử, lease, thời điểm claim/complete, lỗi upload và trạng thái gắn audio vào câu hỏi/slide.
- Log Scenario worker trên server và log Agent quanh cùng thời điểm.

Không đưa token, Authorization header, mật khẩu hoặc URL upload có chữ ký vào report/log chia sẻ.

## 7. Tiêu chí xác nhận đã khắc phục

- Scenario có nội dung trên đề Draft tạo được audio qua worker BE và nghe được trên FE.
- Câu hỏi mới import tạo được audio; câu đã Ready tạo lại được khi xác nhận force.
- Tài liệu đã trích xuất tạo được audio một trang và một batch; có thể preview/approve.
- Với mỗi luồng, đối chiếu được request → job → bên xử lý → lưu audio → FE phát audio.
- Khi thiếu model tương thích, mất kết nối hoặc hết hạn thiết bị, UI/log báo nguyên nhân rõ; không chỉ hiển thị IDLE hoặc thông báo chung đã yêu cầu.
- Đối chiếu riêng job `5c9560a5-0a96-4519-a5a7-991bb9886d81` đã complete, không tạo lại để kiểm tra nếu chưa cần thiết.

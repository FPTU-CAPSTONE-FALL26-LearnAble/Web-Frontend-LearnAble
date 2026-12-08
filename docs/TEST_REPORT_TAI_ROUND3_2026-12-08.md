# Báo cáo kiểm thử Round 3 — phần của Nguyễn Thanh Tài

**Ngày thực hiện:** 08/12/2026, múi giờ Asia/Saigon (UTC+07:00).

**Kết luận:** Chưa thể xác nhận toàn bộ 17 test case đạt. Các bước validation, tạo phòng/ghế, chặn trùng phòng, seal/handover và khóa sửa đề đã có bằng chứng API thật. Import đang từ chối toàn bộ workbook khi có dòng lỗi, khác expected import một phần trong tài liệu; tạo shared shift gặp lỗi server 500. Các bước phụ thuộc chưa hoàn thành.

## 1. Phạm vi và phương pháp

- Nguồn phân công: [Phân công test Report5.xlsx](https://docs.google.com/spreadsheets/d/1GOwmMrbhNGOj3vmizuheXogh1yfEvUoo/edit), sheet **Phân công test case**, hàng **18–34**: đúng 17 test case được giao cho Tài.
- Nguồn test case: [Report5_Test Report_LearnAble.xlsx](https://docs.google.com/spreadsheets/d/1OL4qawA4vnnYv-sqxZ85nCl0uOgrPUZY/edit), các sheet Feature 6, 7, 8, 13, 16 và 17.
- FE: `http://localhost:5173`, commit `96062e1`, nhánh `feat/exam-workflow-ui-fixes-20261207`.
- API được gọi qua Vite proxy `/api/v1`, đích cấu hình hiện tại **https://api.learnable.site**. Không chạy BE local.
- Đã xác minh đăng nhập tài khoản demo Lecturer, Examiner, Staff và Student bằng API thật. Không lưu mật khẩu hoặc access token vào báo cáo/bằng chứng.
- Dữ liệu mới mang tiền tố **QA_TAI_R3_0812_37184**. Không sửa điểm hoặc nội dung bài nộp có sẵn; không xóa dữ liệu.
- Thao tác nhập trên cửa sổ Codex gặp lỗi hình học/kích thước cửa sổ. Do đó, phần nghiệp vụ dưới đây được kiểm tra **ở mức API thật**, bổ sung bằng hồi quy FE có mock API. Chưa xác nhận đầy đủ thông báo, checkbox, màu sắc hoặc thao tác trên giao diện từng test case.
- Hai bảng tính nguồn giữ nguyên. Báo cáo này không thay thế các ô kết quả Round 3 trong bảng tính.

Các timestamp trong JSON dùng UTC. Ví dụ `2026-12-07T18:03:32Z` tương ứng **01:03:32 ngày 08/12/2026** tại Việt Nam.

## 2. Đối chiếu lịch sử có sẵn

| Vòng | Dữ liệu quan sát trong bản tải xuống | Cách sử dụng |
|---|---|---|
| Round 1 | 9 Passed, 2 Failed, 6 Pending trong 17 ca của Tài | Giữ nguyên. Một số ca ghi 06/12/2026 và HuyNG; một số ngày/người test để trống. Không bổ sung ngày suy đoán. |
| Round 2 | Cả 17 ca đều Pending | Chưa có kết quả/ngày thực hiện trong các dòng được đối chiếu. |
| Round 3 | Cả 17 ca đều Pending trong bản nguồn tải trước khi kiểm thử | Báo cáo riêng kết quả quan sát ngày 08/12/2026 ở phần dưới. |

## 3. Kết quả theo từng test case

**Đạt phần API** chỉ xác nhận hành vi nghiệp vụ đã quan sát qua API; không có nghĩa toàn bộ bước UI hoặc nguyên văn MSG trong tài liệu đã được kiểm thử.

| Test case | Vị trí nguồn | Kết quả mức đã kiểm tra | Quan sát và giới hạn |
|---|---|---|---|
| TC-F06-01 | Feature 6!A12:O12 | Một phần | Tạo câu Single thành công 201, đọc lại có đủ 4 options, đáp án B đúng. TTS tiếng Việt nhận 202 với 5 jobs Pending; chưa nghe và xác nhận audio nên chưa đạt toàn bộ ca. |
| TC-F06-02 | Feature 6!A13:O13 | Đạt phần API | POST Questions với content rỗng trả 400, lỗi `Content: 'Content' must not be empty.`. Chưa kiểm tra nguyên văn thông báo hiển thị dưới ô nhập. |
| TC-F06-04 | Feature 6!A14:O14 | Cần đối chiếu đặc tả | Tài liệu yêu cầu không được Save trước khi Checked audio. API hiện cho tạo Draft trước, nhưng PATCH activate khi thiếu audio bị chặn 409. Đây là khác biệt giữa lưu Draft và kích hoạt; chưa kết luận là lỗi sản phẩm. Chưa test tick bị xóa sau sửa option. |
| TC-F06-03 | Feature 6!A16:O16 | Không đạt expected của tài liệu | Validation 200, nhận đúng 10 dòng: 8 hợp lệ, 2 lỗi ở hàng 10–11. canImport=false; gọi import trả 422, không import một phần 8 dòng. Cần thống nhất expected partial import với hành vi all-or-nothing hiện hành. Xem R3-IMPORT-01. |
| TC-F07-01 | Feature 7!A12:O12 | Một phần | Đã lưu/đọc lại Draft gồm 10 câu, tổng 10 điểm; cấu hình shuffleQuestions/shuffleOptions = true. Bộ dữ liệu chọn từ một topic CSD201, chưa kiểm tra tổ hợp chính xác 5 câu mỗi topic của 2 topic như tài liệu. |
| TC-F07-06 | Feature 7!A13:O13 | Đạt hồi quy FE, chưa kiểm tra toàn ca | Suite autoPick 10/10 đạt, gồm thiếu câu, không chọn trùng và báo unfilled. Chưa thực hiện trên UI với ngân hàng đúng 12 câu/yêu cầu 20 câu và xác nhận không lưu Draft thiếu câu. |
| TC-F07-02 | Feature 7!A14:O14 | Một phần | Đề 10 câu có audio đã seal 200, tạo version Sealed; handover 200; sửa đề sau seal trả 409. Chưa tái hiện đầy đủ bước 2 câu thiếu audio → generate → nghe/Checked → seal. UI nút/MSG trong tài liệu cũng khác luồng hiện hành. |
| TC-F07-04 | Feature 7!A16:O16 | Bị chặn | Examiner đọc metadata gói đã handover bằng API sealed-exam-papers 200; không có questions trong response. Preview nội dung đề bằng API thường trả 404. Chưa gắn gói vào ca vì tạo shared shift trả 500. |
| TC-F07-05 | Feature 7!A17:O17 | Đạt phần API | Tạo ca trong phòng QA từ 08:00–10:00 thành công 201. Tạo ca cùng phòng 09:00–11:00 bị chặn 409 `Room has another overlapping shift.`. Ngày ca mẫu 09/12/2026; ngày thực hiện kiểm thử 08/12/2026. |
| TC-F07-03 | Feature 7!A19:O19 | Bị chặn | Có phòng QA và ghế A3 không khả dụng, nhưng chưa có shared schedule để thử gán sinh viên vào ghế đó. Không ghi Passed từ việc chỉ đổi isAvailable. |
| TC-F08-03 | Feature 8!A16:O16 | Bị chặn về dữ liệu bài nộp riêng | Đọc được grading assignment của Lecturer và 2 câu PlantUML chưa có điểm, nhưng đó là bài nộp có sẵn. Không thay điểm bài này để lấy kết quả test. Chưa tạo/nộp được bài thi QA riêng do lỗi tạo shared shift, nên chưa kiểm tra ghi điểm/comment và chuyển Graded. |
| TC-F13-01 | Feature 13!A12:O12 | Đạt phần API | Staff tạo phòng 201, tạo đủ 10 ghế A1–A5/B1–B5, vị trí 2 hàng × 5 cột. GET trả đúng 10 ghế, nhãn và tọa độ duy nhất. Chưa xác nhận vẽ seat map trên UI thật. |
| TC-F13-02 | Feature 13!A13:O13 | Một phần | Staff đổi A3 thành isAvailable=false thành công 200. Examiner đọc cùng phòng thấy A3 bị khóa và 9 ghế còn khả dụng. Chưa thử thao tác phân ghế trong shared schedule vì lỗi 500. |
| TC-F13-03 | Feature 13!A15:O15 | Đạt phần API | Staff tạo môn với subjectCode rỗng bị từ chối 400: `SubjectCode: 'Subject Code' must not be empty.`. Chưa xác minh nguyên văn MSG01 dưới field UI. |
| TC-WF02 | Feature 16!A13:O13 | Luồng chưa đạt | Đã tạo topic/câu hỏi, tạo đề, seal/handover; workbook trộn dòng đúng/sai không được import, preview/tạo shared shift lỗi 500. Chưa phân sinh viên/ghế, publish và kiểm tra My Exam Schedule. Không xác nhận end-to-end Passed. |
| TC-ST07 | Feature 17!A19:O19 | Bị chặn / cần đối chiếu cách chấm Coding | Chưa có bài Coding QA riêng để kiểm tra Ungraded → Graded. FE hiện có trường hợp Coding tự chấm chỉ đọc, không có điều khiển sửa điểm; không lấy kết quả suite essay hoặc bài cũ để suy ra ca Coding này đã đạt. |
| TC-ST13 | Feature 17!A23:O23 | Đạt phần API | Seal trả version status Sealed. PUT sửa đề sau seal bị chặn 409 `Use the immutable version endpoint for a sealed paper.`. Tên trạng thái hiện hành là Sealed, khác chữ Packaged trong tài liệu. |

Phân bố mức xác minh: **5 đạt phần API, 2 lỗi/luồng chưa đạt, 4 kiểm tra một phần, 4 bị chặn, 1 cần đối chiếu đặc tả và 1 chỉ đạt hồi quy FE**. Tổng 17 ca; không quy đổi các mục một phần/bị chặn thành Passed.

## 4. Các lỗi và điều kiện chặn đã xác minh

### R3-IMPORT-01 — Import toàn bộ bị từ chối khi có 2 dòng lỗi; khác expected import một phần

**Endpoint:** `POST /api/v1/subjects/aaaaaaaa-0000-0000-0000-000000000007/questions/import/validate`.

**Role:** Lecturer. Gửi file trong multipart field `File`, dùng mẫu tải trực tiếp từ endpoint template cùng môn CSD201.

| File / bước | Kết quả gửi đúng multipart |
|---|---|
| Mẫu Excel gốc từ server, 54.353 bytes | Validation 200; totalRows=0 do đây là mẫu trống |
| File 8 đúng + 2 thiếu Correct Options, 35.553 bytes | Validation 200; totalRows=10, validRows=8, invalidRows=2, canImport=false |
| Import cùng file và fingerprint từ validation | 422 `The workbook contains validation errors.`; không có response import thành công 8 dòng |

Response:

```json
{
  "success": false,
  "message": "The workbook contains validation errors.",
  "data": {
    "totalRows": 10,
    "validRows": 8,
    "invalidRows": 2,
    "canImport": false
  },
  "errors": [
    "Single needs exactly one correct option; Multiple needs at least two.",
    "Single needs exactly one correct option; Multiple needs at least two."
  ]
}
```

Response trên được rút gọn phần data; bản đầy đủ có trong live-api.json. Validator xác định chính xác hàng Excel 10–11, cột Correct Options, code CORRECT_COUNT. Vì vậy, **validation dòng đã hoạt động**. Phần chưa đáp ứng expected TC-F06-03 là import 8 dòng đúng trong cùng file chứa 2 dòng lỗi.

Cần chủ sản phẩm/BE xác nhận tiếp tục dùng all-or-nothing và sửa expected của tài liệu, hay bổ sung partial import. Không tự kết luận việc chặn workbook có lỗi là lỗi lập trình.

**Loại trừ lỗi công cụ kiểm thử:** Hai lần đầu gửi multipart bị sai do Buffer được serialize thành JSON. Chúng trả thông báo 16 KB và đã được đánh dấu `excludedFromProductFindings` trong log. Sau khi sửa cách gửi file của harness, cả đường qua Vite proxy và đường trực tiếp tới API đều validation 200. Không dùng hai lượt sai này để báo lỗi giới hạn upload của BE/FE.

### R3-BE-02 — Preview và tạo shared shift trả 500 với body rỗng

**Role:** Examiner, cùng trường với phòng và exam QA. Gói đề đã handover trước khi gọi.

- `POST /api/v1/exam-shifts`: 500 ở lần đầu và lần thử lại.
- `POST /api/v1/exam-shifts/preview`: 500.
- Response không có envelope hoặc thông báo lỗi đọc được. Gọi preview trực tiếp tới `https://api.learnable.site/api/v1/exam-shifts/preview` cũng trả 500, loại trừ việc chỉ lỗi ở Vite proxy.
- Sau lần tạo đầu tiên, GET examshifts và examschedules không tìm thấy shared shift/schedule của exam QA. Đã đọc kiểm tra trước khi thử lại để tránh tạo trùng.

Body dùng cho preview và create:

```json
{
  "examSubjectId": "fa25d336-0c21-484c-959d-8218b991becf",
  "name": "QA_TAI_R3_0812_37184 Shared shift",
  "startsAt": "2026-12-09T12:00:00+07:00",
  "endsAt": "2026-12-09T14:00:00+07:00",
  "entryOpensAt": "2026-12-09T12:00:00+07:00",
  "entryClosesAt": "2026-12-09T12:30:00+07:00",
  "roomIds": ["5f286218-105f-4ca8-9a0a-6b90d7791940"]
}
```

Phòng QA active, có 10 ghế/9 ghế khả dụng. Ca QA đã tạo trước đó trong cùng phòng là 08:00–10:00, không trùng 12:00–14:00. Thời gian nằm trong kỳ FA26. Đề có durationMinutes=60; từ entryClosesAt đến endsAt còn 90 phút.

Thử endpoint lịch cũ không vượt được giới hạn luồng: POST examschedules trả 409 với `SHARED_SHIFT_REQUIRED`. Không dùng endpoint cũ để bỏ qua lỗi shared lifecycle.

Đề nghị BE tra exception log ở thời điểm ghi trong live-api.json, dùng các ID trên để tái hiện. Chưa đọc/sửa code BE hoặc DB và chưa xác định nguyên nhân gốc của 500.

### R3-ENV-01 — Chưa hoàn tất tạo/nghe audio cho câu hỏi mới

- Câu QA tạo được ở Draft với 4 options.
- POST generate language=en trả 400: `No configured question voice matches the selected language and voiceId.` Đây là giới hạn cấu hình ngôn ngữ được quan sát, chưa đủ cơ sở gọi là lỗi code.
- POST generate language=vi trả **202 Audio generation queued**, có 5 jobs Pending.
- GET audio generation cuối lượt kiểm tra vẫn **0/5 Ready**, `workerEnabled=true`.
- GET danh sách agent của Lecturer trả các phiên đã revoked hoặc đã hết hạn tại thời điểm kiểm tra. Không có phiên hợp lệ để xác nhận xử lý TTS hoàn tất.
- PATCH activate bị chặn **409**: `Every option needs audio. Question needs audio. Audio is still being generated.`

Không suy ra workerEnabled=true đồng nghĩa audio đã được tạo. Cần có cấu hình voice phù hợp và agent hoạt động rồi mới chạy tiếp nghe, sửa và kiểm tra lại audio.

## 5. Hồi quy FE hỗ trợ việc đối chiếu

Chạy thực tế ngày 08/12/2026 trên 19 file test liên quan; loại trừ `output/**` để tránh chạy bản sao baseline. Tổng **284 tests: 283 Passed, 1 Failed**; 18 file đạt, 1 file lỗi.

Đây là Vitest/JSDOM, có mock API, không phải 284 lần chạy nghiệp vụ trên server thật.

Ca lỗi:

```text
src/features/lecturer/lecturerPages.test.tsx:104
Lecturer workspaces > shows file-specific icons and an indeterminate extraction state
Không tìm thấy nội dung: Text extraction queued
```

Ca này liên quan Function 18 / DEF-UT-01 đã nêu trong bảng phân công unit test. Lần chạy hiện tại vẫn lỗi; chưa sửa vì phạm vi là báo cáo kiểm thử.

Các suite đạt bao gồm autoPick, scheduleValidation, examPlan, seatMap, grading API, agentStatus, câu hỏi/import, ExaminerRoutes, shared shift/room detail, LecturerGradingRoute, ExamRoomsRoute, RoomSeatMap, sealedPapers, ScheduleCandidatesRoute và SeatingPlan.

## 6. Dữ liệu QA và bằng chứng

| Tài nguyên | ID / trạng thái quan sát |
|---|---|
| Topic QA | `10e5f644-62ee-4781-b318-0771e00de11d` |
| Câu hỏi QA | `9fed7ff3-3e4d-4cc4-99e0-9e78d6575507`, Draft, audio 0/5 Ready |
| Phòng QA | `5f286218-105f-4ca8-9a0a-6b90d7791940` |
| Ghế A3 bị khóa | `6b44fb75-de74-439d-a60e-7e5e2690931f` |
| Ca QA kiểm tra trùng phòng | `96e9d904-1f3c-49f7-9a2d-ef25b84fa2f0`, Planned, 09/12/2026 08:00–10:00 |
| Exam QA | `fa25d336-0c21-484c-959d-8218b991becf` |
| Paper QA | `198bfb3b-a149-408f-ab03-fb082bd3c6c1` |
| Sealed version QA | `07a51b45-c2ce-46a3-b4bb-a5fc1851cc01`, đã handover, Available |

Bằng chứng ở `output/qa-tai-round3-2026-12-08/`:

- `live-api.json`: 79 request/response có timestamp, trong đó 2 lượt multipart sai của harness được đánh dấu loại trừ khỏi kết luận sản phẩm. Không có Authorization header hoặc access token.
- `created-resources.json`: ID/dữ liệu QA đã tạo, phục vụ tra lại. Không phải bản sao lưu DB.
- `regression.json` và `regression.log`: kết quả Vitest chi tiết.
- `import-template.xlsx`: mẫu chính thức dùng tái hiện lỗi upload.
- `import-8-valid-2-invalid.xlsx`: workbook đầu vào test, giữ metadata của mẫu; không phải bảng kết quả được sửa.

Các file output là bằng chứng local, không được commit/push trong lượt kiểm thử này. Dữ liệu QA trên server được giữ lại để dev BE tra lỗi; không tự ý xóa hoặc đánh dấu những ca phụ thuộc là Passed.

## 7. Các bước còn lại để hoàn tất Round 3

1. BE xử lý lỗi shared shift; thống nhất all-or-nothing hay partial import và đối chiếu lại TC-F06-03. Sau đó chạy lại TC-WF02 từ đầu với dữ liệu QA riêng.
2. Có TTS agent hoạt động và voice đúng ngôn ngữ; nghe và xác nhận audio để hoàn tất TC-F06-01/TC-F07-02.
3. Tạo shared schedule thành công rồi kiểm tra gắn gói, gán ghế không khả dụng, phân sinh viên/invigilator, publish và lịch của Student.
4. Tạo bài nộp PlantUML/Coding QA riêng trước khi thử ghi điểm; đối chiếu yêu cầu chấm tay Coding với sản phẩm hiện hành.
5. Chạy phần UI thực tế cho các trường hợp đã đạt API để xác nhận thông báo, checkbox audio, seat map và các bước còn thiếu của từng test case.

Không sửa FE, BE, kết quả/ngày test lịch sử hoặc nội dung Google Sheets trong lượt này.

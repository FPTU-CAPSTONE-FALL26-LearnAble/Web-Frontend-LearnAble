# Điều tra: Examiner gắn đề A nhưng Desktop có lúc hiển thị nội dung đề B

- Ngày kiểm tra: 06/12/2026.
- Phạm vi: Web Examiner → shared shift / phòng thi → Desktop admission → attempt snapshot → màn làm bài.
- Mức độ đề xuất: Nghiêm trọng, vì có thể giao sai nội dung thi và ảnh hưởng tính đúng đắn của kết quả.
- Trạng thái: Đã xác nhận các khoảng trống kiểm tra phía client bằng source và mô phỏng; **chưa xác định nguyên nhân gốc của lần lỗi thật** do chưa có ID và response của lần đó.
- Chỉ điều tra; không sửa source Web/Desktop, không đọc code BE cũ trên máy, không tạo/mở ca hoặc thay đổi bài thi thật.

## 1. Hiện tượng người kiểm thử báo

Tạo ca dùng đề A; khảo thí vẫn thấy đề A và bấm mở đề cho ca đó, nhưng Desktop đôi khi nhận nội dung đề B. Lỗi không xảy ra thường xuyên.

Cần phân biệt ba thông tin: tên cấu hình thi (`examSubjectId`), gói bất biến đã gắn (`versionId`), và đề trong bài làm thực tế (`examPaperId`, `paperVersion`). Tên giống nhau hoặc khác nhau chưa chứng minh các ID có khớp hay không.

## 2. Kết luận chính

1. **Web chưa cho chỉ định một version cụ thể khi tạo ca.** Web gửi cấu hình thi; API gắn gói chỉ nhận `operationId`, BE tự chọn gói. Nếu một cấu hình có nhiều gói thì không thể coi tên trong dropdown là cam kết đã chọn đúng một gói A cụ thể.
2. **Màn Exam package có đọc gói được BE chọn.** Nó dùng `paper-selection.versionId` để tìm tên gói, không đơn giản lấy phần tử đầu tiên làm gói đã gắn. Nếu chính phần này hiển thị A nhưng Desktop thực sự nhận B, riêng việc dropdown không chọn version chưa giải thích đủ lỗi.
3. **Desktop chưa đối chiếu đề ở lần nhận đầu tiên với gói đã gắn cho ca.** Kiểm tra admission có ràng buộc ca, enrollment, attempt và deadline, nhưng không mang định danh gói đề đã chọn. Đã mô phỏng thành công việc đổi `examPaperId` hoặc `paperVersion` trong response mà vẫn được nhận.
4. **Tên kỳ thi và nội dung được lấy từ hai nguồn.** Tên đến từ lịch được chọn, nội dung đến từ attempt snapshot. Do đó tên A vẫn có thể nằm trên màn hình trong khi snapshot chứa nội dung B.
5. **Chưa đủ bằng chứng quy trách nhiệm hoàn toàn cho BE hoặc Desktop.** Nếu snapshot BE đã chứa B trong khi selection vẫn A, cần điều tra BE tạo/khôi phục attempt. Nếu snapshot BE đúng A nhưng UI hiện B thì cần điều tra runtime/bản build Desktop. Chưa có cặp dữ liệu thật để chốt nhánh này.

## 3. Môi trường và phạm vi bằng chứng

| Nguồn | Kết quả |
| --- | --- |
| Web checkout | `Web-Frontend-LearnAble`, HEAD `5ed8e06`; có thay đổi chưa commit, được giữ nguyên |
| Desktop checkout | `DesktopApplication-Frontend-Learnable`, HEAD `aaa71d8`; không chỉnh source |
| Web `.env` | API `/api/v1`, proxy `https://api.learnable.site` |
| Swagger đang dùng | Đọc trực tiếp `https://api.learnable.site/swagger/v1/swagger.json` thành công |
| Swagger EC2 | Đọc `http://54.79.78.167:8080/swagger/v1/swagger.json` thành công; các contract liên quan được kiểm tra có cùng cấu trúc nêu dưới đây |
| Swagger Render | Timeout sau 20 giây; không kết luận contract/runtime của Render |
| Desktop cấu hình dev trên máy | `.env.local` có `http://127.0.0.1:4000/api/v1` |
| Desktop output đã build trên máy | `out/main/index.js` có API root `https://api.learnable.site/api/v1` |

Cấu hình dev và output build có khác nhau, nhưng chưa xác minh file thực thi được dùng trong lần lỗi thật. Không dùng `.env.local` để kết luận lỗi do khác server. Cũng chưa xác minh main/renderer và các instance BE của lần lỗi đó có cùng môi trường dữ liệu hay không.

Không thu thập token, thông tin đăng nhập hay đáp án thi thật. Không có truy cập phiên đăng nhập của lần lỗi để đối chiếu dữ liệu live. Swagger xác nhận contract công bố, không chứng minh thuật toán, transaction hoặc dữ liệu trong server.

## 4. Luồng thực tế tìm được

### 4.1 Web tạo ca và gắn gói

`ScheduleDetailsRoute.tsx:92` nhóm gói đã bàn giao theo `examSubjectId`. Một cấu hình chỉ tạo một lựa chọn trong dropdown. Tên ưu tiên từ cấu hình thi; nếu thiếu mới lấy tên gói đầu tiên khớp cấu hình (`:95`, `:99`).

Tạo shared shift bằng cấu hình thi, tên ca, thời gian và phòng. Sau đó `ScheduleDetailsRoute.tsx:154` gọi `selectShiftPaper`.

Contract thực tế của yêu cầu gắn gói:

```http
POST /api/v1/exam-shifts/{shiftId}/paper-selection
If-Match: <shift ETag>
Content-Type: application/json

{ "operationId": "<UUID>" }
```

Không có `paperId` hoặc `versionId` trong request. Response có `selectionId`, `shiftId`, `versionId`, `operationId`, `selectedAt`, `releasedAt`, `consumedAt`.

Vì vậy, người chọn tên một cấu hình không đồng nghĩa API đã nhận yêu cầu chọn chính xác một version. Đây là điểm dễ hiểu nhầm khi một cấu hình có nhiều paper/version.

### 4.2 Examiner hiển thị và mở đề

`ShiftPackagePanel.tsx:49` đọc `GET /exam-shifts/{shiftId}/paper-selection`. Tại `:102`, tên gói được tìm bằng đúng `versionId` trong danh sách sealed papers.

Nút mở ở `:93` gọi:

```http
POST /api/v1/exam-shifts/{shiftId}/open
If-Match: <shift ETag>
```

Request mở không gửi nội dung hoặc ID đề A; BE phải mở đúng selection đã gắn cho shift. Việc FE hiện A khi bấm không tự chứng minh attempt của sinh viên đã được tạo từ A.

Query key selection có `shiftId`; query key phòng có `scheduleId`. Chưa tìm thấy lỗi đơn giản kiểu dùng một cache key chung cho mọi ca. Tuy nhiên selection không tự polling như trạng thái ca/phòng; nếu dữ liệu bị thay đổi từ phiên khác thì có khả năng FE còn giữ selection cũ cho tới lúc refetch. Đây là khả năng cần dữ liệu thời gian thực để kiểm tra, chưa phải nguyên nhân xác nhận.

### 4.3 Desktop tìm hoặc tạo attempt

`src/main/lockdown/admission-source.ts:97` ưu tiên đọc:

```http
GET /api/v1/me/exam-schedules/{scheduleId}/attempt
```

Chỉ khi server trả 404 mới gọi POST cùng route để tạo. Swagger cũng mô tả POST là bắt đầu attempt duy nhất hoặc trả attempt đã có.

Điều này phù hợp yêu cầu tiếp tục bài cũ, nhưng đặt ra trường hợp cần điều tra: nếu attempt đã tồn tại từ một gói khác, Desktop sẽ tiếp tục đọc attempt đó. Chưa có bằng chứng một gói đã được thay thế trái phép hoặc một attempt cũ được gắn sai trong dữ liệu thật.

Main kiểm tra snapshot đúng ca, rồi ràng buộc enrollment và attempt với entry status. Tuy nhiên hàm `identity` tại `:65–70` không giữ `examPaperId` và `paperVersion` trong identity admission. `Admission` trong `src/shared/contracts/lockdown.ts` cũng không chứa định danh gói đã chọn.

### 4.4 Desktop lấy câu hỏi và hiển thị

`src/renderer/api/attempt.ts:100` — `openAdmittedAttempt` đọc:

```http
GET /api/v1/exam-attempts/{attemptId}
```

Kiểm tra hiện tại gồm:

- `attemptId` khớp admission;
- `examScheduleId` khớp lịch được nhập phòng;
- `enrollmentId` khớp enrollment;
- deadline không lùi so với admission.

Không có bước đối chiếu với `paper-selection.versionId` của ca hoặc một manifest gói đã được server xác nhận.

Swagger snapshot có `examPaperId` và `paperVersion` dạng số, nhưng chưa có `versionId` UUID của sealed package trong contract được kiểm tra. Không so sánh trực tiếp `versionId` UUID với `paperVersion` số: phải resolve version ra `paperId` và `versionNumber`, hoặc bổ sung định danh thống nhất.

Tên hiển thị được truyền qua `runtime.ts:34` từ lịch đã chọn; `testDay.ts:28` lấy tên này từ `schedule.examName`. Câu hỏi thì được chuyển từ `snapshot.questions` trong `session/attemptSnapshot.ts`. Đây là lý do tên A không phải bằng chứng nội dung chắc chắn thuộc A.

### 4.5 Những bảo vệ đã có

- `getAttempt` dùng `cache: "no-store"`.
- Query snapshot có key chứa `candidateId` và `attemptId`.
- Không tìm thấy fallback tự chọn ngẫu nhiên một đề từ kho trong luồng Desktop đã đọc.
- `sameAttemptIdentity` có kiểm tra `examPaperId` và `paperVersion` khi phục hồi snapshot so với bản đã chấp nhận trước đó.

Bảo vệ phục hồi giúp tránh thay đề so với snapshot ban đầu, nhưng không chứng minh snapshot ban đầu khớp gói Examiner đã gắn. Nếu bản đầu tiên đã là B thì việc tiếp tục giữ B vẫn có thể vượt qua kiểm tra phục hồi.

## 5. Kiểm chứng bằng mô phỏng độc lập

Đọc source Desktop hiện có, transpile TypeScript trong bộ nhớ và thay tầng HTTP bằng response mô phỏng. Schema snapshot Zod thật vẫn được chạy. Không sửa file Desktop, không gọi server thật, không tạo bài làm thật.

Fixture đầu vào lấy từ provider contract đã có trong repo. Tình huống mô phỏng giữ ca, enrollment, attempt, deadline; thay định danh đề hoặc phiên bản và nội dung câu hỏi.

| Tình huống | Kết quả |
| --- | --- |
| Giữ đúng ca/attempt, đổi `examPaperId` thành một UUID B hợp lệ, nội dung câu hỏi thành B | `openAdmittedAttempt` chấp nhận; tên truyền vào vẫn là A, câu hỏi là B |
| Giữ đúng ca/attempt, tăng `paperVersion`, nội dung câu hỏi thành B | Vẫn chấp nhận |
| Đổi `examScheduleId` sang một ca khác | Bị từ chối; kiểm tra ca đang hoạt động |
| So snapshot A với snapshot đã đổi paper/version bằng `sameAttemptIdentity` | Trả false; kiểm tra phục hồi có nhận ra thay đổi so với bản A |

**Ý nghĩa:** đã chứng minh khoảng trống ràng buộc đề ở đầu vào Desktop. Không chứng minh BE đã sinh B ở ca thật, không chứng minh tần suất, và không tái hiện toàn bộ lifecycle thi thật.

## 6. Các nguyên nhân cần khoanh vùng

| Khả năng | Dấu hiệu xác nhận | Đánh giá hiện tại |
| --- | --- | --- |
| Chọn cấu hình A nhưng BE tự chọn một gói B khác cùng cấu hình | Selection ngay sau attach đã là B; dropdown vẫn có tên cấu hình A | Có cơ sở từ contract không chọn version; chưa có dữ liệu ca lỗi |
| Selection đúng A nhưng BE tạo snapshot từ nguồn khác | Version đã chọn resolve ra paper A, còn snapshot attempt chứa paper B | Ưu tiên điều tra nếu Exam package đúng A; chưa có response thật |
| Attempt cũ được trả lại | GET attempt đã trả B trước POST; lịch sử tạo attempt có trước selection/gói đang xem | Có cơ sở từ luồng resume; cần audit history |
| Selection/attempt phát sinh không nhất quán khi chạy đồng thời | Log cùng ca cho thấy khác version giữa attach/open/start hoặc hai request cạnh tranh | Phù hợp tính gián đoạn nhưng chưa được chứng minh |
| Cache hoặc hiển thị tên gây hiểu nhầm | Refetch selection cho version khác; hoặc cùng nội dung chỉ khác thứ tự do shuffle | Cần so ID và tập nội dung; không kết luận từ tên hoặc câu đầu tiên |
| Sai môi trường/bản build Desktop | Main/renderer và Web gọi khác host, dữ liệu hoặc version app khác nhau | Cấu hình dev và output có khác; chưa xác minh app của lần lỗi |

Các chi tiết triển khai BE cần kiểm tra nhưng chưa thể xác nhận từ Swagger: lookup theo `examSubjectId` thay vì selection cố định, dùng paper mới nhất/đầu tiên, random lại khi start, cache key thiếu shift/schedule/version, snapshot đọc nhầm object storage, hoặc transaction chọn/consume gói không nguyên tử.

## 7. Dữ liệu cần thu ở lần lỗi tiếp theo

Giữ nguyên ca và attempt để điều tra; không xóa/reset hoặc tạo lại đè lên bằng chứng. Cần cùng một môi trường và thời điểm:

| Bước | Dữ liệu |
| --- | --- |
| Cấu hình/phòng | `GET /examschedules/{scheduleId}`: `examScheduleId`, `examShiftId`, `examSubjectId` |
| Ca | `GET /exam-shifts/{shiftId}`: ID, danh sách schedule, trạng thái |
| Gói đã chọn | `GET /exam-shifts/{shiftId}/paper-selection`: `selectionId`, `versionId`, `operationId`, các mốc thời gian |
| Resolve version | `GET /sealed-exam-papers/{versionId}` bằng quyền Examiner: `paperId`, `versionNumber`, `examSubjectId` |
| Desktop tìm/tạo bài | Response GET/POST `/me/exam-schedules/{scheduleId}/attempt`, kèm thứ tự các request và attempt đã có hay vừa tạo |
| Snapshot thực tế | `GET /exam-attempts/{attemptId}`: `examPaperId`, `paperVersion`, lịch, enrollment, snapshotVersion, số câu và dấu vết nội dung |
| Runtime | API host thực tế ở main và renderer, bản app, thời gian build, correlation/request ID nếu server có |

Điều kiện đối chiếu chủ yếu:

```text
schedule.examShiftId == selection.shiftId
version.versionId == selection.versionId
version.examSubjectId == schedule.examSubjectId
snapshot.examScheduleId == schedule.examScheduleId
snapshot.examPaperId == version.paperId
snapshot.paperVersion == version.versionNumber
```

Không so nguyên chuỗi thứ tự câu/nhãn A-B-C-D khi có shuffle. Đối chiếu tập nội dung/cấu trúc chuẩn hóa hoặc fingerprint từ sealed snapshot. Nếu ID đều đúng nhưng nội dung khác, kiểm tra trực tiếp snapshot bất biến, đối tượng lưu trữ và hash của gói.

Không gửi token, cookie hay đáp án đúng vào log/báo cáo chia sẻ. Chỉ người có quyền phù hợp được đọc preview đầy đủ.

## 8. Hướng xử lý đề xuất sau khi xác định nhánh lỗi

### Backend — ràng buộc nguồn đề

- Khi mở ca và tạo attempt, dùng cùng selection/version bất biến đã gắn cho shift; không chọn lại đề theo cấu hình hoặc trạng thái mới nhất.
- Bảo đảm mọi schedule trong ca và attempt thuộc schedule đều được ràng buộc đúng selection; kiểm tra ownership của version và cấu hình.
- Với attempt đã tồn tại, kiểm tra nguồn gói khớp selection đã khóa; phát hiện lệch thì trả lỗi rõ ràng và giữ bài để điều tra, không âm thầm thay câu hỏi hoặc tạo attempt khác.
- Kiểm tra transaction/idempotency khi attach, consume, open và start đồng thời; các lần retry phải giữ một nguồn gói.
- Trả định danh gói thống nhất hoặc fingerprint an toàn trong contract Student để client đối chiếu, không lộ đáp án.
- Ghi audit ở attach/open/start/resume gồm shift, schedule, selection, version, paper và attempt để truy được lỗi gián đoạn.

### Desktop — chặn sai đề trước khi cho làm

- Khi có contract manifest phù hợp, main giữ định danh gói và đối chiếu snapshot ngay lần đầu; renderer đối chiếu với admission đã xác nhận.
- Không dùng tên kỳ thi làm căn cứ xác thực đề.
- Giữ nguyên cơ chế resume và kiểm tra phục hồi; không tự tạo attempt mới để né mismatch.
- Khi phát hiện sai đề, khóa thao tác bắt đầu làm, hiển thị hướng dẫn liên hệ giám thị và lưu dấu vết kỹ thuật tối thiểu.

### Web Examiner — làm rõ gói thực tế

- Làm rõ chọn cấu hình khác với chọn version; nếu nghiệp vụ cần chọn chính xác A thì cần BE hỗ trợ chỉ định version, không chỉ đổi nhãn ở FE.
- Hiển thị/đối chiếu version thực tế sau attach và trước open; kiểm tra selection thuộc đúng ca.
- Có thể bổ sung trạng thái đối chiếu gói với các attempt để cảnh báo giao sai đề. Chỉ làm sau khi thống nhất contract và quyền.

Chưa áp dụng các thay đổi trên trong đợt điều tra này.

## 9. Kiểm thử đã chạy

- Web: `exams.sealedPapers.test.ts` và `SharedShiftRoute.test.tsx`: **34/34 đạt**.
- Desktop: admission API, attempt API, main admission source và provider contract: **96/96 đạt** sau khi đặt API base `/api/v1` riêng trong tiến trình test; khôi phục biến môi trường sau chạy. Lần chạy đầu có ba assertion URL thất bại do `.env.local` dùng absolute base, không phải mismatch đề.
- Mô phỏng từ source thật trong bộ nhớ: chấp nhận paper B/phiên bản khác ở lần đọc đầu, từ chối ca khác như mục 5.
- Không chạy build/full suite vì không thay đổi implementation. Test đạt không chứng minh luồng server không giao sai đề.

## 10. Tiêu chí xác nhận sửa xong

1. Một cấu hình có nhiều paper/version: gói đã attach được giữ xuyên suốt open/start/resume, không bị thay bởi tên hiển thị hoặc gói mới nhất.
2. Tạo và mở nhiều ca cùng cấu hình đồng thời; nhiều sinh viên bắt đầu đồng thời; request timeout/retry không đổi nguồn đề.
3. GET attempt đã tồn tại và POST tạo mới đều trả nguồn version đúng selection đã khóa.
4. Thử chuyển ca/phòng và đăng nhập lại: không dùng nhầm snapshot của ca/attempt khác.
5. Cố ý trả snapshot khác paper/version: client phát hiện và không cho làm tiếp như một bài hợp lệ.
6. Shuffle chỉ thay thứ tự theo chính sách; tập nội dung và fingerprint vẫn thuộc đúng gói.
7. Đối chiếu bằng ID, version và nội dung chuẩn hóa; không chỉ kiểm tra tên đề trên màn hình.

**Tóm tắt gửi nhóm:** Có khoảng trống ràng buộc gói đề đầu cuối. Web để BE tự chọn version; Desktop xác minh ca/attempt nhưng chưa xác minh đề khớp version đã gắn cho ca. Đã mô phỏng được việc snapshot B được chấp nhận dưới tên A. Cần cặp selection/version và snapshot của ca lỗi thật để xác định BE đã cấp sai đề, trả attempt cũ hay runtime hiển thị sai. Chưa có cơ sở kết luận nguyên nhân gốc cụ thể.

# Đề nghị xác nhận/bổ sung chính sách điểm cho sinh viên vắng hoặc chưa làm bài

**Dự án:** LearnAble — thi chính thức (Official Exam)

**Ngày:** 08/12/2026 — Asia/Saigon

**Bên tiếp nhận:** Dev BE và người phụ trách nghiệp vụ

**Trạng thái:** Đề nghị xác nhận hợp đồng và nghiệp vụ; chưa kết luận server thiếu API.

## 1. Vấn đề cần giải quyết

Ở màn chấm tự động và báo cáo, cần phân biệt sinh viên vắng thi, đã điểm danh nhưng chưa bắt đầu, đang làm nhưng chưa nộp, và đã nộp nhưng bỏ trống câu trả lời.

Nếu trường áp dụng chính sách **vắng thi hoặc không bắt đầu bài thi được tính 0 sau khi ca thi kết thúc**, BE cần trả kết quả chính thức và lý do nhất quán. FE không nên tự đổi mọi giá trị điểm null thành 0, vì null có thể còn nghĩa là chưa chấm, chưa nộp hoặc đang chờ xử lý.

Mục tiêu là hiển thị rõ `0 — Absent` hoặc `0 — Not started` khi chính sách cho phép, đồng thời giữ nguyên dữ liệu tham gia thi để phân biệt với bài có làm nhưng đạt 0.

## 2. Những gì đã xác minh và giới hạn

### FE hiện tại

- `src/features/examiner/routes/GradeReleaseRoute.tsx`: hiển thị `autoScore`, `manualScore`, `totalScore` null thành dấu `—`. FE không tự tạo kết quả 0.
- `src/features/examiner/reports/reportAnalysis.ts`: phổ điểm chỉ lấy sinh viên có `scoreEligible=true`; không tự thêm sinh viên vắng/chưa làm vào nhóm 0.
- `src/features/examiner/reports/reportWorkbook.ts`: Excel nhận điểm và eligibility từ dữ liệu báo cáo, không tự gán điểm cho trường hợp chưa có kết quả.
- `src/api/grading.ts` đang tích hợp:
  - `GET /api/v1/examschedules/{scheduleId}/results`
  - `POST /api/v1/examschedules/{scheduleId}/results/auto-grade`
  - Response auto-grade có `graded`, `unchanged`, `finalizedExpired` và `revision`.

Trường `finalizedExpired` cho thấy hợp đồng đã có nội dung liên quan xử lý bài hết hạn; **không nên kết luận BE chưa có tự nộp/hết hạn chỉ từ câu hỏi này**.

### BE cần xác nhận trên server đang deploy

Bản source BE trong workspace có phân biệt Absent, NotStarted, NotCheckedIn và điều kiện score eligibility. Tuy nhiên, bản này không chứng minh hành vi của deployment hiện tại.

**Chưa chạy kiểm thử server riêng cho chính sách điểm vắng/chưa làm trong yêu cầu này.** Các phát biểu bên dưới là yêu cầu/proposal cần BE xác nhận, không phải lỗi API đã tái hiện. Không có thay đổi code BE hay DB trong lượt lập báo cáo.

## 3. Ma trận nghiệp vụ đề xuất

| Tình huống | Trước khi đủ điều kiện kết thúc | Sau khi kết thúc/finalize hợp lệ |
|---|---|---|
| Enrollment còn hiệu lực, sinh viên được xác nhận vắng và không có attempt | Chưa gán điểm chính thức chỉ vì người coi thi bấm vắng; bảo đảm còn có thể xử lý sửa điểm danh theo quyền | Nếu chính sách trường là zero: kết quả 0 với lý do Absent, giữ attendance Absent và không tạo giả một bài Submitted |
| Đã check-in nhưng chưa bắt đầu, không có attempt | Giữ NotStarted, chưa gán 0 | Nếu chính sách là zero: kết quả 0 với lý do NotStarted; không đổi trạng thái điểm danh thành Absent |
| Chưa check-in, chưa có attempt | Giữ NotCheckedIn; chưa suy đoán đã vắng khi ca vẫn còn hiệu lực | BE xác định vắng/không tham gia theo chính sách kết thúc ca; nếu chưa xác định được thì giữ trạng thái chưa xử lý, không âm thầm gán 0 |
| Có attempt đang làm và chưa tới deadline của chính attempt | Chưa có kết quả cuối; không gán 0 do chưa bấm Submit | Tiếp tục chờ deadline hoặc lệnh kết thúc hợp lệ |
| Có attempt Active đã hết deadline | Không dùng trực tiếp trạng thái chưa nộp để gán 0 toàn bài | Finalize/auto-submit bài một lần, chấm dữ liệu đã lưu; câu khách quan bỏ trống nhận 0 theo luật chấm, câu tự luận chờ chấm khi cần |
| Đã nộp bài nhưng bỏ trống tất cả câu khách quan | Chờ chấm | Điểm thực tế có thể là 0; lý do là kết quả bài nộp, không phải Absent hoặc NotStarted |
| Đã nộp bài có Essay/PlantUML chưa chấm | Giữ điểm chưa hoàn tất | Chỉ hoàn tất khi chấm tay và bước xác nhận chấm yêu cầu đã xong; không dùng chính sách zero để bỏ qua chấm tay |
| Enrollment/ca/attempt bị hủy, sinh viên được miễn thi hoặc kết quả bị invalidated | Giữ trạng thái tương ứng | Không mặc định áp dụng zero dành cho vắng/chưa bắt đầu. Chính sách cho từng trường hợp cần tách riêng |

**Điều kiện kết thúc cần BE định nghĩa rõ:** lịch đã qua giờ dự kiến không nhất thiết đồng nghĩa toàn bộ attempt đã hết quyền làm bài. Phải xét trạng thái ca/phòng, gia hạn thời gian hợp lệ, deadline của từng attempt và accommodation. Không chốt 0 khi sinh viên vẫn còn quyền bắt đầu/làm bài theo chính sách.

## 4. Hợp đồng dữ liệu FE cần

Ưu tiên mở rộng các endpoint kết quả/report hiện có thay vì tạo một API chỉ để FE gán điểm 0. Không yêu cầu một endpoint mới nếu BE đã cung cấp đủ thông tin.

Đề nghị BE chỉ rõ mapping cho các trường hợp có và không có attempt:

- Điểm cuối `totalScore`, điểm tối đa `maxScore`, điểm chuẩn hóa nếu có.
- `attendanceStatus`, `participationStatus`, `attemptId` nullable, `attemptStatus` nullable.
- Trạng thái xử lý kết quả: chưa xử lý, chờ chấm, hoàn tất theo chính sách hoặc hoàn tất từ bài nộp. Tên enum thực tế do BE xác nhận.
- Nguồn/lý do điểm để FE phân biệt điểm từ bài nộp với zero do vắng/chưa bắt đầu.
- `scoreEligible` và `passed` theo định nghĩa đã thống nhất; không suy ra eligibility chỉ từ việc totalScore có giá trị.
- Thời điểm finalize, policy được áp dụng và thông tin audit cần thiết.

Ví dụ **đề xuất minh họa**, không phải response hay trường mới đã tồn tại trong Swagger:

```json
{
  "attemptId": null,
  "attemptStatus": null,
  "attendanceStatus": "Absent",
  "participationStatus": "Absent",
  "totalScore": 0,
  "maxScore": 10,
  "scoreOrigin": "Policy",
  "scoreReason": "Absent",
  "finalizedAt": "2026-12-08T03:00:00Z"
}
```

Không cần tạo attempt giả chỉ để bảng kết quả có dòng điểm 0. Nếu điểm này được ghi trên enrollment/result record, cần API trả về để FE xem được bằng đúng enrollment mà không điều hướng sang review một attempt không tồn tại.

## 5. Chấm tự động, duyệt và công bố

1. BE xác nhận auto-grade hiện tại có finalize các attempt hết hạn và xử lý enrollment không có attempt hay chưa.
2. Nếu bổ sung policy zero, xác định thao tác kích hoạt: kết thúc ca/phòng, chạy auto-grade/finalize, hoặc một bước examiner được phân quyền. Không để FE tự chốt điểm theo đồng hồ trình duyệt.
3. Thao tác phải idempotent: bấm lại hoặc retry không tạo kết quả/audit trùng, không xóa điểm đã chấm, không tự nộp một attempt nhiều lần.
4. Dùng cơ chế revision/concurrency của kết quả hiện hành để tránh chốt 0 trong lúc điểm danh, nộp bài hoặc gia hạn đang thay đổi.
5. Trước khi công bố, các enrollment cần được phân loại rõ: đã chấm, zero theo policy, chờ manual/integrity, hủy/miễn hoặc chưa xử lý. Zero không được bỏ qua các blocker hợp lệ.
6. Khi sửa nhầm điểm danh hoặc có thay đổi được phép sau finalize, phải có thao tác và audit rõ; không để refresh/autograde tự thay đổi điểm đã công bố.

## 6. Thống kê và Excel phải thống nhất

BE cần chốt liệu zero theo policy có được tính vào:

- Số sinh viên có điểm hợp lệ (`eligibleScores`).
- Điểm trung bình và phổ điểm nhóm 0.
- Số Passed/Failed và mẫu số của tỷ lệ đạt.
- Điểm học vụ xuất Excel.

Có thể tách **kết quả của người tham gia thi** và **kết quả toàn bộ danh sách đăng ký có zero theo policy** nếu trường cần cả hai. Phải đặt tên/mẫu số rõ; không để biểu đồ loại sinh viên vắng nhưng Excel lại cộng họ vào cùng một chỉ tiêu mà không giải thích.

Attendance vẫn phải giữ số vắng/chưa làm riêng dù điểm chính thức là 0. Các endpoint gradebook, report overview/students, Excel và Student result phải dùng chung một chính sách.

## 7. Checklist nghiệm thu đề nghị BE/QA chạy

| STT | Tình huống | Kết quả cần xác nhận |
|---|---|---|
| 1 | Sinh viên vắng, không attempt, ca chưa kết thúc | Chưa tự tạo kết quả 0 cuối cùng |
| 2 | Vắng, không attempt, đủ điều kiện finalize, policy zero bật | Điểm 0 + lý do Absent; không có attempt giả |
| 3 | Đã check-in nhưng chưa bắt đầu, đủ điều kiện finalize | Điểm 0 theo policy + NotStarted; không đổi attendance thành Absent |
| 4 | Đang thi còn deadline hoặc được gia hạn | Không tự chốt 0 hoặc auto-submit sớm |
| 5 | Attempt hết deadline, mới trả lời một phần | Tự nộp đúng một lần; chấm phần đã lưu, không gán 0 toàn bài |
| 6 | Bài khách quan đã nộp toàn bộ để trống | Chấm 0 theo answer rules, vẫn nhận diện là đã nộp bài |
| 7 | Essay/PlantUML chưa chấm | Còn chờ manual; không chuyển Complete bằng policy zero |
| 8 | Bấm auto-grade/finalize lặp và retry | Không tạo trùng; điểm và revision nhất quán |
| 9 | Enrollment hủy/miễn hoặc integrity invalidated | Không áp dụng nhầm chính sách vắng/chưa làm |
| 10 | Policy zero không bật | Giữ hành vi/quy định đã thống nhất, không tự gán điểm ngoài policy |
| 11 | Sửa điểm danh đồng thời với finalize | Concurrency ngăn ghi đè sai; có kết quả/audit truy vết được |
| 12 | Gradebook, report, Excel và Student result | Cùng điểm, lý do, trạng thái công bố và định nghĩa mẫu số |

## 8. Đề nghị BE phản hồi

1. Deployment hiện tại đã hỗ trợ các nhánh nào trong ma trận? Gửi endpoint, request/response mẫu và quy tắc deadline/finalize tương ứng.
2. Chính sách trường đã quyết định vắng/chưa bắt đầu bằng 0 chưa? Có ngoại lệ miễn/hủy/thi lại không?
3. Nếu đã có, xác nhận trường dữ liệu FE cần sử dụng; chỉ bổ sung BE khi hợp đồng còn thiếu.
4. Nếu chưa có, triển khai theo policy được duyệt và gửi Swagger cùng dữ liệu QA cho FE kiểm thử.

Sau khi BE xác nhận, FE sẽ cập nhật nhãn điểm/lý do, review chỉ dành cho attempt có thật, thống kê và Excel. Phạm vi hiện tại chỉ tạo báo cáo; chưa sửa FE/BE theo policy chưa được xác nhận và chưa gửi tin nhắn cho dev BE.

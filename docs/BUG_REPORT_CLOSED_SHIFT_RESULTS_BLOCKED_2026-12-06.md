# Báo cáo lỗi: Ca thi đã Closed nhưng không thể duyệt và công bố điểm

- Ngày ghi nhận: 06/12/2026.
- Phạm vi: Examiner — Exam schedule và Grade review & release.
- Mức độ đề xuất: Cao — chặn công bố kết quả sau khi thi và chấm bài hoàn tất.
- Trạng thái: Cần Backend xác minh điều kiện công bố kết quả.

## 1. Ca thi gặp lỗi

| Thông tin | Giá trị |
| --- | --- |
| Tên hiển thị tại bảng điểm/phòng thi | CSD201_FE_0612 |
| Tên ca thi dùng chung | CSD201_0612_FE_TEST |
| Gói đề | CSD201_FE_0612 PAPER — Version 1 |
| Phòng | phong hoc 204 |
| Ngày thi | 06/12/2026 |
| Khung giờ hiển thị trên FE | 11:52–13:30 |
| Số phòng / sinh viên / giám thị | 1 / 1 / 1 |
| Trạng thái hiển thị của ca | Closed |

Lưu ý: Các tên trên thuộc những đối tượng khác nhau (phòng/lịch thi, ca dùng chung và gói đề), cần đối chiếu bằng `scheduleId` và `examShiftId` khi kiểm tra dữ liệu. Chưa thu thập các ID này trong báo cáo.

## 2. Bước tái hiện

1. Tạo và publish ca thi có một phòng; gắn gói đề và phân sinh viên, giám thị.
2. Sinh viên làm bài và nộp bài.
3. Lecturer check-out sinh viên, sau đó đóng phòng thi.
4. Theo mô tả của người kiểm thử, vì đây là phòng duy nhất nên hệ thống tự đóng ca; Examiner không chủ động đóng ca.
5. Kiểm tra trang chi tiết: hiển thị `Shift: Closed`. Danh sách lịch cũng hiển thị phòng/lịch tương ứng trong **Draft & history**, với nhãn `Closed`.
6. Examiner mở **Grade review & release** cho lịch thi này.
7. Kiểm tra nút **Approve & release results**.

## 3. Kết quả thực tế

- Nút **Approve & release results** bị vô hiệu hóa.
- Bảng điểm hiển thị:

| Chỉ số | Giá trị |
| --- | --- |
| Registered | 1 |
| Submitted | 1 |
| Need manual grading | 0 |
| Unreviewed | 1 |
| Integrity reviews | 0 |
| Invalidated | 0 |

- Kết quả sinh viên: `Submitted`, `Checked out`, integrity `Dismissed`, grading `Complete`, tổng điểm `3 / 8`.
- Cảnh báo FE hiển thị:

> The exam shift has not ended. Results can be released after the shift ends.

Thông báo này được FE ánh xạ từ mã chặn `SHIFT_NOT_ENDED` trong dữ liệu bảng điểm. Báo cáo dựa trên ảnh màn hình và logic FE; chưa có bản response JSON đầy đủ hoặc log xử lý phía server để đính kèm.

## 4. Kết quả mong đợi

Nếu nghiệp vụ cho phép công bố điểm sau khi ca đã đóng hợp lệ, trạng thái `Closed` do hệ thống tự đóng khi phòng cuối cùng kết thúc phải được ghi nhận trong kiểm tra công bố điểm.

Khi không còn điều kiện chặn khác, Examiner phải có thể duyệt bài và công bố kết quả. `Unreviewed: 1` được xử lý trong thao tác gộp **Approve & release results**, không phải lý do để khóa thao tác này.

Nếu nghiệp vụ bắt buộc phải chờ đúng giờ kết thúc đã lên lịch dù ca đã `Closed`, Backend cần xác nhận rõ quy tắc này để FE hiển thị đúng lý do và thời điểm có thể công bố.

## 5. API và luồng FE liên quan

Tiền tố: `/api/v1`.

| API | Vai trò |
| --- | --- |
| `GET /examschedules/{scheduleId}/results?Page=1&PageSize=100` | Đọc bảng điểm, `canRelease`, `blockingReasons`, `revision` |
| `GET /exam-attempts/{attemptId}/grading` | Đọc kết quả và revision của bài trước khi duyệt |
| `PUT /exam-attempts/{attemptId}/grading/review` | Xác nhận duyệt bài |
| `POST /examschedules/{scheduleId}/results/release` | Công bố kết quả sau khi duyệt và kiểm tra lại điều kiện |

Trường hợp được ghi nhận đang bị chặn ngay trên FE theo dữ liệu bảng điểm. Chưa có bằng chứng request `POST .../results/release` đã được gửi hoặc bị server từ chối trong lần này.

FE hiện giữ nguyên điều kiện từ API, hiển thị lý do chặn và tự tải lại bảng điểm mỗi 15 giây khi chưa công bố kết quả.

## 6. Đề nghị Backend kiểm tra

1. Đối chiếu đúng `scheduleId` của phòng và `examShiftId` của ca trong hai màn hình.
2. Kiểm tra trạng thái phòng và ca trong dữ liệu thực tế sau khi phòng cuối cùng đóng; xác minh việc tự chuyển ca sang `Closed` đã được lưu đầy đủ.
3. Kiểm tra điều kiện sinh `SHIFT_NOT_ENDED`: có chỉ so sánh giờ hiện tại với `endsAt = 13:30`, bỏ qua trạng thái đóng hợp lệ hay không.
4. Kiểm tra dữ liệu/cache bảng điểm có cập nhật sau khi tự đóng ca không.
5. Bảo đảm kiểm tra ở API đọc bảng điểm và API công bố kết quả sử dụng cùng quy tắc nghiệp vụ.

Các mục trên là hướng điều tra, chưa phải kết luận nguyên nhân gốc. Không đề xuất FE tự bỏ qua điều kiện chặn của Backend.

## 7. Tiêu chí xác nhận sau sửa

- Ca có một phòng: đóng phòng hợp lệ khiến ca tự đóng; bảng điểm phản ánh đúng khả năng công bố kết quả.
- Ca nhiều phòng: kiểm tra ca chỉ kết thúc khi đáp ứng đầy đủ quy tắc đóng các phòng.
- Ca đóng sớm và ca kết thúc đúng giờ đều tuân theo quy tắc công bố đã được xác nhận.
- Vẫn chặn công bố khi còn bài chưa chấm, xác nhận chấm chưa hoàn tất hoặc sự cố chưa xử lý.
- Khi chỉ còn bài chưa duyệt, thao tác gộp duyệt và công bố hoạt động; kết quả công bố được lưu và hiển thị chính xác sau tải lại.

## 8. Bằng chứng

Ảnh do người kiểm thử cung cấp trong cuộc trao đổi:

- `codex-clipboard-6afbd7c6-e3db-46ca-84fb-f2373eba6621.png`: chi tiết ca hiển thị `Shift: Closed`.
- `codex-clipboard-a946ea1a-a0af-49d1-b795-b0fc76a7c4ea.png`: bảng điểm hoàn tất nhưng cảnh báo ca chưa kết thúc, nút công bố bị khóa.
- `codex-clipboard-7d876a30-f494-4fc6-838f-ccdcc86c9a12.png`: lịch `CSD201_FE_0612` nằm trong **Draft & history** với nhãn `Closed`.

Các ảnh đang là tệp đính kèm trong cuộc trao đổi, chưa được sao chép vào repository; cần gửi kèm khi chuyển báo cáo cho Backend.

# Practice — terminal receipt chưa xác nhận đáp án cuối

## Kết luận sau khi đọc BE main a2a7f7d

Không cần sửa BE cho lỗi FE tự xóa bằng chứng đang xử lý. Đã fetch và đọc origin/main, không checkout hoặc sửa BE.

- PracticeService.InSession gọi FinalizeExpiredAsync trước action. Khi đã hết giờ, lượt hoàn tất bằng các đáp án được lưu; SubmitAsync trả StudentAttempt của lượt đã đóng thay vì áp dụng finalAnswers muộn.
- PracticeService.SelfPacedAttempts.InSelfAttempt gọi ExpireSelfAttempt trước action; SubmitSelfPacedAsync trả lại SelfAttemptView nếu status Submitted. Do đó HTTP thành công không có nghĩa tất cả finalAnswers trong request muộn đã được nhận.
- StudentAttempt trả danh sách đáp án thực tế, revision, operationId, thời điểm lưu và submissionReason; FE có đủ dữ liệu để so khớp và cảnh báo.
- Khi lượt còn hoạt động, ApplyAnswer kiểm tra question, payload, revision và replay operation trước hoàn tất. PracticeApiTests có bài kiểm tra tự kết thúc Deadline và từ chối save sau hết giờ.

Vì vậy bản sửa giữ bằng chứng và không tuyên bố thành công sai thuộc FE. Những đề nghị hợp đồng bên dưới là cải thiện tùy chọn/tình huống cần log thực tế, không phải yêu cầu sửa BE bắt buộc. Chỉ đọc mã/test, chưa chạy test BE hoặc tái hiện production; không khẳng định toàn bộ BE không có lỗi khác.

Phạm vi: đề nghị kiểm tra hợp đồng BE; chưa khẳng định đã tái hiện lỗi BE production. FE có test giả lập receipt thiếu đáp án, kể cả HTTP thành công. Không sửa BE.

Khi deadline kết thúc đồng thời với lưu/nộp, lượt có thể ở Submitted nhưng receipt không chứa đáp án cuối mà FE gửi. Submitted chỉ chứng minh lượt đã đóng, không chứng minh từng đáp án được áp dụng. FE hiện giữ bản nháp theo user/attempt trong tab để đối chiếu và không gửi ghi đè vào lượt đã đóng.

Đề nghị BE xác minh bằng log và test tích hợp: operationId, attemptId, revision của mỗi finalAnswer; deadline server; save/submit request; receipt/GET answers; trạng thái accepted/rejected của từng operation. Kiểm tra cả mất phản hồi sau commit, replay cùng operationId, hai tab xung đột và deadline tự kết thúc.

Hợp đồng mong muốn: receipt/query cho phép xác định operation nào đã nhận, bị từ chối hoặc chưa áp dụng, kèm lý do; retry idempotent không tạo lần nộp mới; kết quả và danh sách đáp án nhất quán. Nếu đáp án đến sau deadline bị từ chối đúng chính sách, cần trả rõ lý do thay vì FE suy đoán từ Submitted. Không tự gia hạn hoặc mở lại lượt để khắc phục.

Đây là việc xác minh và hoàn thiện hợp đồng; sửa lỗi xóa bằng chứng local thuộc FE và đã xử lý riêng. Lưu bằng chứng hiện vẫn là sessionStorage, không phải biên bản đã được BE chứng thực hoặc lưu qua mọi phiên trình duyệt.

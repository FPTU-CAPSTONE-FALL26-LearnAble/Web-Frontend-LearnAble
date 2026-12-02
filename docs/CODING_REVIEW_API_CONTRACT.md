# API xem bài Coding

Đã đối chiếu BE origin/main tại 56b9d19 và Swagger server ngày 01/12/2026. Chỉ sửa FE.

## API hiện có

| API | Công dụng |
|---|---|
| GET /api/v1/exam-attempts/{attemptId}/coding-review | Danh sách câu Coding, điểm đã ghi nhận và lần nộp dùng tính điểm |
| GET /api/v1/exam-attempts/{attemptId}/coding-review/questions/{questionId}/submissions?page=1&pageSize=20 | Lịch sử nộp và chạy thử, có phân trang |
| GET /api/v1/exam-attempts/{attemptId}/coding-review/questions/{questionId}/submissions/{submissionId} | Source code của lần nộp và thông tin có dùng tính điểm không |

- Chỉ Examiner được gọi; bài thi phải Submitted và thuộc phạm vi trường của tài khoản.
- questionId tương ứng attemptQuestionId trong màn chấm bài.
- Lần nộp dùng tính điểm là lần không phải chạy thử có sequence lớn nhất, kể cả khi đang xử lý.
- recordedScore là điểm đã ghi trong bài thi. gradedSubmission.score là điểm của lần nộp; hai giá trị có thể khác khi chưa chạy lại chấm tự động.
- FE tải code và lịch sử khi mở phần tương ứng; không tự gửi code chạy lại.

## Giới hạn còn lại

API chưa trả kết quả hoặc điểm từng testcase, input/output hay lỗi biên dịch chi tiết. FE không tự suy ra hoặc chia điểm giả.

Lecturer chưa được cấp quyền cho ba API trên; giữ luồng chấm tự luận hiện tại. Nếu cần Lecturer xem bài Coding, BE phải bổ sung quyền và kiểm tra phân công phù hợp.

Để xem từng testcase, BE cần bổ sung danh sách gồm thứ tự, kết quả chạy, điểm đạt/tối đa, input, expected output và actual output, gắn đúng submissionId.

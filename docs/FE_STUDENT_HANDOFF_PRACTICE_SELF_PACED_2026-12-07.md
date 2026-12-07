# Bàn giao FE Web Student: Practice tự do, làm lại không giới hạn

**Ngày:** 07/12/2026  
**Gửi:** Dev FE Web Student LearnAble  
**Trạng thái:** Đặc tả thay đổi cần làm; chưa triển khai flow mới. API mục tiêu cần BE xác nhận.

## 1. Nghiệp vụ mục tiêu

**Lecturer tạo và công bố đề Practice → Student tìm/chọn đề → Bắt đầu bất cứ lúc nào → Làm và nộp bài → Xem kết quả theo chính sách → Làm lại không giới hạn → Xem lịch sử từng lượt.**

- Không bắt Student chờ một ca luyện được mở hoặc phải được gán roster cho từng buổi.
- Quyền truy cập vẫn theo trường/môn/phạm vi BE cấp, không phải toàn bộ đề của mọi trường.
- Mỗi lượt có attempt ID, câu trả lời, trạng thái chấm và kết quả độc lập.
- Làm lại không ghi đè lượt trước. Không giới hạn số lượt hoàn thành khác với việc cho phép nhiều lượt Active đồng thời.
- Không phụ thuộc lịch mở/đóng ca không đồng nghĩa bỏ đồng hồ từng lượt; BE/sản phẩm cần chốt thời lượng và deadline.
- Tự luận/code có thể còn chờ chấm; không hứa mọi kết quả/đáp án được trả ngay sau khi nộp.

Đối chiếu báo cáo BE: [BE_REPORT_PRACTICE_SELF_PACED_UNLIMITED_ATTEMPTS_2026-12-07.md](./BE_REPORT_PRACTICE_SELF_PACED_UNLIMITED_ATTEMPTS_2026-12-07.md).

## 2. FE hiện tại khác gì flow mục tiêu?

| Phần | Hiện tại trong repo Web | Cần thay đổi |
|---|---|---|
| Danh sách Practice | Đọc `GET /me/practice-sessions`; phân loại mở/sắp mở/đã đóng | Danh mục hoạt động/đề tự luyện được phép truy cập; tìm theo môn/tên |
| Vào bài | Route `/practice/:sessionId` gọi POST start/resume ngay khi vào | Tách thao tác tạo lượt mới khỏi đọc/tiếp tục một lượt cụ thể |
| Đã nộp | Chuyển đến `/practice/:sessionId/result` | Xem kết quả bằng attempt ID, thêm Làm lại và Lịch sử |
| Cache | Attempt và result chủ yếu khóa theo session ID | Khóa theo Student + hoạt động + attempt, tránh lẫn lượt |
| Lưu/nộp | API định danh qua session ID | Adapter phải gửi đúng attempt theo contract BE mới |
| Progress | Một kết quả cho mỗi session đã release | Tổng hợp nhiều lượt theo chính sách được chốt, vẫn giữ lịch sử |

**Không thể chỉ thêm nút “Làm lại” rồi gọi start cũ:** Swagger hiện chưa xác nhận start sau Submitted tạo attempt mới. Xóa cache/localStorage cũng không reset lượt ở BE.

## 3. Màn hình và thao tác cần có

### A. Danh mục đề luyện

- Tên đề, mã/tên môn, số câu, tổng điểm và thời lượng nếu BE cung cấp.
- Search theo tên/mã, filter môn, phân trang; dropdown môn hỗ trợ tìm kiếm khi danh sách dài.
- Hiện khả năng truy cập và thao tác theo server; không suy diễn được làm từ trạng thái Published của Lecturer.
- Với mỗi đề: Bắt đầu, Tiếp tục nếu đang có lượt Active, Làm lại nếu đã có lượt hoàn thành và server cho phép, cùng Lịch sử.
- Loading, danh sách trống, không tìm thấy và lỗi có nút thử lại phải phân biệt rõ; không hiện “không có đề” trong khi đang tải.
- Bỏ cách trình bày Upcoming/Closed theo lịch session đối với mode SelfPaced. Nếu BE giữ cả hai mode, phân biệt rõ và giữ quy tắc cũ cho Scheduled.

### B. Bắt đầu và tiếp tục

- Bắt đầu/Làm lại là thao tác ghi được Student chủ động bấm; không tự tạo lượt mới khi render, reload hoặc prefetch.
- Trong lúc gửi request, khóa thao tác tạo trùng, hiện trạng thái đang mở bài.
- Mỗi lần Student chủ động tạo lượt mới dùng operation/idempotency key theo BE; retry cùng thao tác giữ cùng key.
- Sau khi BE trả attempt mới, điều hướng theo attempt ID thật. Không tự sinh attempt ID ở FE.
- Tiếp tục đọc đúng lượt Active. Reload hoặc back/forward không tạo thêm lượt.
- Khi server báo đang có lượt Active, cho tiếp tục lượt đó; không tự hủy hoặc thay thế bài đang làm.

### C. Màn làm bài

Tái sử dụng `AssessmentPlayer` và các thành phần đang có: điều hướng câu, đánh dấu xem lại, trạng thái lưu, hỗ trợ bàn phím, đọc nội dung, code/PlantUML theo khả năng đã triển khai.

- Mọi request lưu/nộp/chạy code gắn đúng attempt, không chỉ “session hiện tại”.
- Lấy câu hỏi và thời gian từ snapshot BE của lượt đó; không tải lại bản đề mới rồi ghép với đáp án cũ.
- Giữ autosave, báo lỗi lưu và gửi đáp án cuối khi Submit; không chuyển trang thành công nếu BE chưa xác nhận.
- Thời gian còn lại dựa trên `serverNow`/deadline thật. Chỉ hiện timer và auto-submit khi lượt có deadline; không tạo deadline giả cho mode không bấm giờ.
- Request từ tab cũ không được tác động lượt mới; FE cần khóa thao tác khi biết lượt đã nộp, BE vẫn là lớp kiểm tra cuối.
- State điều hướng, cờ đánh dấu và draft phải tách theo Student/attempt. Khi đổi lượt, reset state trong bộ nhớ hoặc remount player bằng attempt ID; không chỉ đổi tên khóa storage.
- Không gửi yêu cầu thi chính thức như check-in/giám thị/camera vào Practice nếu contract không yêu cầu.

### D. Kết quả và làm lại

- Route kết quả xác định một attempt cụ thể; mở lịch sử phải xem đúng lượt cũ sau khi Student làm nhiều lượt tiếp theo.
- Hiện số thứ tự lượt, thời điểm nộp, điểm/tổng điểm, điểm /10 nếu có, trạng thái chấm và nhận xét được phép xem.
- Phân biệt đang chấm/chờ Lecturer với 0 điểm, chưa công bố với lỗi tải, không đủ quyền với không có bài.
- Không render đáp án đúng, lời giải hoặc test case ẩn nếu server không cho phép. Không lấy dữ liệu authoring để bù vào kết quả Student.
- Nút Làm lại tạo lượt mới, không sửa bài đã nộp. Nếu đề bị ngừng công bố, vẫn áp dụng quyền xem lịch sử theo BE, không tự tạo lượt mới.
- Với code, tải source code theo đúng attempt đang review; không đọc source của lượt mới nhất để hiển thị cho lượt cũ.

### E. Lịch sử và tiến độ

- Danh sách lượt có phân trang, trạng thái, ngày làm, điểm và nút xem/tiếp tục phù hợp.
- Có thể hiển thị lần gần nhất/điểm cao nhất sau khi sản phẩm và BE chốt cách tính; không tự mặc định lấy điểm cao nhất làm điểm chính thức.
- Invalidate danh mục, lượt đang làm, lịch sử, kết quả và progress đúng scope sau start/submit/chấm xong.
- Kết quả chờ chấm có thể dùng polling giới hạn khi cần; không gọi vô hạn cho lượt đã kết thúc hoặc không được release.

## 4. File cần rà soát trong repo Web hiện tại

Các đường dẫn dưới đây tính từ `Web-Frontend-LearnAble/`. Dev Student có thể áp dụng sang repo riêng nếu cấu trúc khác.

| File/khu vực | Công việc |
|---|---|
| `src/api/studentPractice.ts` | Bổ sung danh mục, start-new, resume/read, history và result theo attempt; cập nhật Zod theo Swagger mới |
| `src/features/practice/api/usePracticeSessions.ts` | Tách query đọc khỏi mutation tạo lượt; thay cache key đang theo session; source-code review theo attempt |
| `src/features/practice/routes/PracticeListRoute.tsx` | Chuyển danh sách session có lịch sang catalog tự luyện; thêm search/filter và action theo trạng thái |
| `src/features/practice/routes/PracticeAttemptRoute.tsx` | Không POST tạo lượt chỉ vì vào URL; lấy attempt từ route, giữ autosave/submit và scope state |
| `src/features/practice/routes/PracticeResultRoute.tsx` | Đọc kết quả đúng lượt, thêm Làm lại/Lịch sử, xử lý chờ chấm và quyền xem đáp án |
| `src/features/practice/attempt/useAttemptAnswers.ts` | Kiểm tra đáp án đang chờ lưu, retry, revision và dữ liệu cuối khi nộp không lẫn lượt |
| `src/features/practice/attempt/useCodeRuns.ts` | Giữ đúng session/attempt/question IDs cho code job, submit và kết quả chạy |
| `src/features/practice/attempt/playerMapping.ts` | Giữ mapping câu hỏi/audio/code/diagram; không làm mất loại câu khi chuyển contract |
| `src/features/progress/api/usePracticeProgress.ts` | Hiện đang đọc một result mỗi session; cập nhật nguồn dữ liệu nhiều lượt và cách tính progress |
| `src/app/router.tsx` | Route catalog/detail/attempt/history/result; deep link và reload phải hoạt động |
| `src/shared/strings/` | Bổ sung nội dung Start, Continue, Try again, Attempt history và trạng thái theo cơ chế ngôn ngữ hiện có |
| Mocks và các test Practice | Chuyển fixture đơn-lượt sang nhiều lượt; tránh mock cho qua khi API thật chưa có |

**Lưu ý shared UI:** giữ thay đổi nghiệp vụ trong feature/adapter; không đưa API hoặc role logic vào `src/shared/`. Nếu sửa public props của player dùng chung Desktop, kiểm tra caller và quy trình sync trước.

## 5. Quy ước route/cache đề xuất

Đây là **đề xuất FE**, không phải contract BE đã được chốt:

```text
/practice                              Danh mục đề luyện
/practice/papers/:practiceId           Chi tiết đề và thao tác bắt đầu
/practice/papers/:practiceId/history   Lịch sử các lượt
/practice/attempts/:attemptId          Làm/tiếp tục một lượt
/practice/attempts/:attemptId/result   Kết quả một lượt
```

- Chốt route tĩnh `papers`/`attempts` khi chuyển từ `/practice/:sessionId` để tránh hiểu sai ID.
- Link cũ cần cách chuyển tương thích nếu BE vẫn trả session cũ; không redirect tùy tiện sang “lượt mới nhất” khi người dùng muốn xem lượt lịch sử.
- Cache có thể dùng `['practice', studentId, 'catalog', filters]`, `['practice', studentId, practiceId, 'attempts', page]`, `['practice', studentId, 'attempt', attemptId]`, `['practice', studentId, 'result', attemptId]`.
- Xóa hoặc tách cache khi logout/đổi tài khoản. Không dùng localStorage làm nguồn sự thật về quyền truy cập, số lượt hay kết quả.

## 6. Phụ thuộc BE: phải chốt trước khi bật production

| Cần chốt | FE cần biết để làm gì |
|---|---|
| Catalog và phạm vi truy cập | Student thấy đề nào, filter môn và phân trang ra sao |
| SelfPaced mode, roster và thời gian | Bỏ lịch chờ đúng nghiệp vụ, xử lý có/không deadline |
| Start-new/resume và idempotency | Làm lại tạo lượt riêng, không trùng lượt khi retry |
| Định danh attempt cho save/submit/result | Ngăn lẫn đáp án/kết quả giữa lượt cũ và mới |
| Lịch sử, latest/best và snapshot đề | Review đúng lượt, hiển thị progress chính xác |
| Chấm code/tự luận và policy hiện đáp án | Không báo điểm hoặc cho xem lời giải sớm |
| Policy ngừng công bố, bỏ dở, nhiều tab | Không tự hủy attempt hay làm mất bài đang làm |

Nếu BE xác nhận endpoint cũ đã đáp ứng, tái sử dụng qua adapter và bổ sung tài liệu. Không bắt BE phải dùng đúng URL ví dụ trong báo cáo.

## 7. Phân chia triển khai

**Có thể làm trước:** màn catalog/detail/history và loading/error/empty bằng fixture tách biệt; component hiển thị lượt; route mới và test nhiều lượt; kế hoạch cache và adapter typed theo contract nháp. Đánh dấu dữ liệu demo, không coi UI fixture là tính năng server đã hỗ trợ.

**Chờ contract BE:** nối API thật, tạo lượt mới, autosave/submit theo attempt, history thật, quyền xem đáp án, policy thời gian và progress. Giữ flow session cũ hoạt động cho đến khi flow mới đủ API và được test; không xóa gate FE để “làm được” khi BE vẫn từ chối.

**Ngoài phạm vi dev FE Student:** Lecturer công bố đề/chính sách hoạt động, backend lưu snapshot và nhiều attempt, sửa trạng thái BE hoặc migration dữ liệu. Cần phối hợp dev FE Lecturer và BE để demo end-to-end; không sửa BE trong task FE.

## 8. Checklist nghiệm thu FE Web Student

1. Student hợp lệ thấy đề đã công bố mà không cần Lecturer gán roster cho từng lần luyện.
2. Search/filter/phân trang hoạt động; không hiện empty trong lúc tải.
3. Start tạo một lượt, reload/tiếp tục giữ nguyên lượt; double-click/retry không tạo trùng.
4. Nộp lượt 1 rồi Làm lại tạo lượt 2 mới; đáp án, cờ đánh dấu và timer không mang sang ngoài chủ đích.
5. Lặp lại nhiều lượt không bị khóa bởi giới hạn số lần do FE tự đặt.
6. Lưu/nộp lỗi giữ dữ liệu và giải thích lỗi; không báo thành công giả.
7. Lịch sử xem được kết quả lượt 1 sau khi đã làm lượt 2; source code/feedback đúng lượt.
8. Đề có timer dùng deadline server; mode không timer không auto-submit vì deadline giả.
9. Code/tự luận chờ chấm không hiển thị thành 0 điểm; kết quả cập nhật theo chính sách BE.
10. Không lộ đáp án hoặc test case ẩn khi chưa được phép.
11. Đổi tài khoản không nhìn thấy cache, draft hoặc lịch sử của Student trước.
12. Tab cũ không ghi vào lượt mới; đề ngừng công bố và mất quyền có thông báo rõ ràng.
13. Dùng được bằng bàn phím/screen reader; label, focus, thông báo lưu và trạng thái không chỉ dựa vào màu; target tối thiểu 44×44px.
14. Responsive trên desktop/mobile; dùng token và primitive của dự án, kiểm tra regression Practice hiện có.

Test liên quan hiện có: `practiceRoutes.test.tsx`, `practiceCoding.test.tsx`, `practiceResultCoding.test.tsx` trong `src/features/practice/routes/`, các test API và progress. Bổ sung test hành vi nhiều lượt thật sự thay vì chỉ đổi mock route.

## 9. Bàn giao mong đợi

- Danh sách endpoint/response BE đã xác nhận và những điểm còn chờ.
- Các màn catalog, làm bài, kết quả, lịch sử và progress đã nối thật.
- Kịch bản demo: công bố một đề → Student làm/nộp hai lượt → mở lại kết quả lượt 1 → kiểm tra lịch sử và progress.
- Kết quả test/build và ghi rõ dữ liệu mô phỏng hay tài khoản/server thật.

**Tài liệu này chỉ là báo cáo bàn giao. Chưa thay đổi code FE Student và chưa xác nhận BE đã hỗ trợ flow mới.**

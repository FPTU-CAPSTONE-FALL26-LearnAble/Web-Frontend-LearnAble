# Báo cáo xác định API và bảng DB của các ca thi test

**Ngày:** 07/12/2026
**Mục đích:** Cung cấp thông tin để dev BE/người quản trị DB xác định đúng các ca thi test đang hiển thị trên Examiner.
**Phạm vi:** Chỉ đọc code và cung cấp truy vấn SELECT. Không thực hiện xóa, hủy, cập nhật dữ liệu hoặc migration.

## 1. Các dòng cần kiểm tra

Thông tin chép từ ảnh người dùng, chưa đối chiếu bản ghi thật trong DB:

| Tên hiển thị | Ngày giờ trên giao diện | Phòng | Trạng thái |
|---|---|---|---|
| `[LIVE JUDGE0 TEST] Coding Official` | 19/11/2026 · 01:47 | Cong tac sinh vien | Open |
| `CSD201_FE_FA26_2511` | 25/11/2026 · 13:35 | Cong tac sinh vien | Open |
| `CSD201_PE_FA26_TEST` | 26/11/2026 · 10:30 | Lab Beta 204 | Open |
| `CSD201-PE-TEST` | 26/11/2026 · 11:25 | room 304 | Open |
| `CSD201_TEST_FE04122` | 04/12/2026 · 14:40 | phong hoc 204 | Open |

Các ca có ngày trong quá khứ nhưng trạng thái vẫn Open. FE có thể tiếp tục hiển thị chúng trong nhóm phòng/ca còn mở; ngày đã qua không tự chứng minh DB đã đóng ca.

## 2. Nguồn xác minh

- Repo FE: `C:\Capstone2026\Web-Frontend-LearnAble`.
- Repo BE vừa cập nhật `main`: `C:\Capstone2026\Backend-LearnAble`, commit `42c34f8`.
- Đã đọc mapping entity/configuration và mapper lịch thi trong BE; không đọc thông tin kết nối hoặc thông tin đăng nhập DB.
- Chưa kết nối DB, chưa gọi API bằng tài khoản thật để lấy ID của năm dòng trên.
- Kết luận tên bảng/cột dựa trên code BE này. Người quản trị cần đối chiếu schema/migration thực tế trên môi trường muốn xử lý.

## 3. API FE sử dụng

Trang lịch thi Examiner lấy dữ liệu qua:

```http
GET /api/v1/examschedules?Page=1&PageSize=100
```

FE tải đủ các trang bằng `fetchAllPages`, không giới hạn ở 100 bản ghi đầu.

Khi mở chi tiết, FE sử dụng các ID trong response để điều hướng:

```text
/examiner/schedule/shared/{examShiftId}?room={examScheduleId}
```

Các API đọc liên quan:

```http
GET /api/v1/examschedules/{examScheduleId}
GET /api/v1/exam-shifts/{examShiftId}
GET /api/v1/exam-shifts/{examShiftId}/paper-selection
```

Nếu kiểm tra lịch phía Lecturer, nguồn đọc riêng là `GET /api/v1/me/exam-schedules`. Không nhầm API danh sách cá nhân này với danh sách lịch của Examiner.

## 4. Bảng và ý nghĩa dữ liệu

| Bảng DB | Khóa/field chính | Vai trò |
|---|---|---|
| `exam_schedule` | `exam_schedule_id`, `exam_shift_id`, `exam_subject_id`, `room_id`, `status` | Một lịch theo phòng; đây là bản ghi chính tương ứng mỗi dòng giao diện |
| `exam_shift` | `exam_shift_id`, `name`, `starts_at`, `ends_at`, `exam_room_id`, `status` | Ca thi và thời gian; một ca có thể liên kết nhiều lịch/phòng |
| `exam_subject` | `exam_subject_id`, `name` | Cấu hình exam; mapper hiện lấy `examName` từ `ExamSubject.Name` |
| `exam_room` | `exam_room_id`, `name` | Phòng thi |
| `exam_shift_paper_selection` | `selection_id`, `exam_shift_id`, `paper_version_id`, `selected_at`, `released_at`, `consumed_at` | Liên kết ca với phiên bản package đã chọn, gồm trạng thái release/consume |

Quan hệ chính:

```text
exam_subject ──< exam_schedule >── exam_shift
                      │                 │
                   exam_room     exam_shift_paper_selection
```

Mapping phòng hiện tại dùng `ExamSchedule.RoomId` nếu có; nếu không, lấy phòng cũ từ `ExamShift.ExamRoomId`. Vì vậy truy vấn cần dùng `COALESCE(s.room_id, sh.exam_room_id)`.

**Tên đang thấy trên giao diện là `exam_subject.name`, không nhất thiết trùng `exam_shift.name`.** Đừng tìm riêng `exam_shift.name` rồi kết luận không có dữ liệu.

## 5. SELECT xác định đúng lịch và ca

Truy vấn PostgreSQL dưới đây chỉ đọc dữ liệu. Dùng schema prefix tương ứng nếu DB không dùng search path mặc định.

```sql
SELECT
    s.exam_schedule_id,
    s.exam_shift_id,
    s.exam_subject_id,
    es.name AS exam_name,
    sh.name AS shift_name,
    COALESCE(s.room_id, sh.exam_room_id) AS effective_room_id,
    r.name AS room_name,
    sh.starts_at,
    sh.ends_at,
    sh.starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh' AS starts_at_vietnam,
    sh.ends_at AT TIME ZONE 'Asia/Ho_Chi_Minh' AS ends_at_vietnam,
    s.status AS schedule_status,
    sh.status AS shift_status,
    s.opened_at,
    s.closed_at
FROM exam_schedule s
JOIN exam_subject es
    ON es.exam_subject_id = s.exam_subject_id
JOIN exam_shift sh
    ON sh.exam_shift_id = s.exam_shift_id
LEFT JOIN exam_room r
    ON r.exam_room_id = COALESCE(s.room_id, sh.exam_room_id)
WHERE es.name IN (
    '[LIVE JUDGE0 TEST] Coding Official',
    'CSD201_FE_FA26_2511',
    'CSD201_PE_FA26_TEST',
    'CSD201-PE-TEST',
    'CSD201_TEST_FE04122'
)
ORDER BY sh.starts_at, r.name, s.exam_schedule_id;
```

Đối chiếu thêm ngày giờ, phòng và ID; tên có thể trùng giữa nhiều ca hoặc trường. Không dùng riêng tên làm tiêu chí cho thao tác ghi/xóa sau này.

Nếu tên trong DB có khoảng trắng hoặc đã đổi, lấy ID từ response API/nút mở chi tiết để kiểm tra trực tiếp. Không mở rộng điều kiện thành tìm gần đúng rồi xử lý hàng loạt mà chưa xác nhận từng ID.

## 6. Các dữ liệu phụ thuộc cần kiểm tra trước khi xử lý DB

| Bảng/nhóm | Liên kết cần rà |
|---|---|
| `exam_enrollment` | Danh sách sinh viên theo `exam_schedule_id` |
| `invigilator_assignment` | Giám thị được gán theo `exam_schedule_id` |
| `exam_attempt` | Bài làm liên kết qua enrollment; có snapshot đề và phiên bản package |
| Kết quả/chấm bài | Kết quả tổng, từng câu, phân công chấm và trạng thái công bố |
| Integrity/activity | Review, báo cáo sự cố, phiên hoạt động và log của attempt |
| Proctoring | Bản ghi giám sát, segment, metadata và file lưu trữ liên quan |
| Package selection | `exam_shift_paper_selection`, đặc biệt package đã consumed |
| Dữ liệu ca/phòng khác | Một `exam_shift` có thể có nhiều `exam_schedule`; cấu hình exam hoặc phòng có thể đang được dùng chung |

Đây là danh sách định hướng, không phải đầy đủ thứ tự xóa hoặc cam kết cascade. Một số quan hệ trong EF được cấu hình `DeleteBehavior.Restrict`; cần kiểm tra khóa ngoại/schema thực tế và nghiệp vụ trước khi chọn cách xử lý.

Có thể dùng SELECT sau để xem các khóa ngoại trỏ đến ba bảng chính trong PostgreSQL:

```sql
SELECT
    child_ns.nspname AS child_schema,
    child.relname AS child_table,
    c.conname AS constraint_name,
    parent_ns.nspname AS parent_schema,
    parent.relname AS parent_table,
    pg_get_constraintdef(c.oid) AS definition
FROM pg_constraint c
JOIN pg_class child ON child.oid = c.conrelid
JOIN pg_namespace child_ns ON child_ns.oid = child.relnamespace
JOIN pg_class parent ON parent.oid = c.confrelid
JOIN pg_namespace parent_ns ON parent_ns.oid = parent.relnamespace
WHERE c.contype = 'f'
  AND parent.relname IN ('exam_schedule', 'exam_shift', 'exam_subject')
ORDER BY parent_ns.nspname, parent.relname, child_ns.nspname, child.relname;
```

Truy vấn này chỉ cho khóa ngoại trực tiếp. Cần rà tiếp các bảng con như enrollment/attempt để thấy phụ thuộc sâu hơn, và đối chiếu file giám sát ngoài DB nếu có.

## 7. Nội dung đề nghị dev BE/người quản trị xác nhận

1. Đúng môi trường DB và đúng trường sở hữu các ca test.
2. ID chính xác của từng lịch/phòng và ca cha từ SELECT/API.
3. Có sinh viên đã nộp bài, kết quả, log hoặc recording cần giữ không.
4. Mục đích là kết thúc ca đang Open, hủy ca hay xóa dữ liệu test hoàn toàn. Đây là các thao tác nghiệp vụ khác nhau.
5. Nếu chỉ muốn ca không còn Open, kiểm tra flow đóng/kết thúc ca trước khi chọn xóa trực tiếp.
6. Nếu thực sự cần dọn dữ liệu test, dev BE chịu trách nhiệm xác nhận phạm vi và phương án xử lý phụ thuộc; báo cáo này không cung cấp hoặc thực thi lệnh DELETE.

## 8. File code đã đối chiếu

**FE**

- `src/features/examiner/routes/ExamScheduleDashboardRoute.tsx`
- `src/api/exams.ts`

**BE**

- `src/LearnAble.Repositories/Configurations/ExamScheduleConfiguration.cs`
- `src/LearnAble.Repositories/Configurations/ExamShiftConfiguration.cs`
- `src/LearnAble.Repositories/Configurations/ExamSubjectConfiguration.cs`
- `src/LearnAble.Repositories/Configurations/ExamRoomConfiguration.cs`
- `src/LearnAble.Repositories/Configurations/ExamShiftPaperSelectionConfiguration.cs`
- `src/LearnAble.Repositories/Configurations/ExamEnrollmentConfiguration.cs`
- `src/LearnAble.Repositories/Configurations/InvigilatorAssignmentConfiguration.cs`
- `src/LearnAble.Repositories/Entities/ExamAttempt.cs`
- `src/LearnAble.Services/Implementations/ExamSchedulingService.cs` — `MapSchedule`

**Kết luận:** bắt đầu xác định các dòng trong ảnh tại `exam_schedule`, join sang `exam_shift`, `exam_subject` và `exam_room` để đối chiếu. Chưa xác định ID thật và chưa thay đổi bất kỳ bản ghi nào.

# Rà soát API BE so với các chức năng FE — 05/12/2026

## 1. Nguồn và kết luận

- FE đang cấu hình `VITE_PROXY_TARGET=https://api.learnable.site`, API base `/api/v1`; không phải Render ở thời điểm audit.
- Swagger tải trực tiếp từ `https://api.learnable.site/swagger/v1/swagger.json`: **296 paths, 389 operations**.
- Swagger EC2 `http://54.79.78.167:8080/swagger/v1/swagger.json` cùng đợt **trùng byte-for-byte**. Render timeout, không dùng để kết luận API của Render.
- **Đã có API xóa đề thi và xóa tài liệu**, cả hai đã được nối vào FE. Không báo lại các mục này là BE thiếu.
- Có **2 nhóm thiếu contract gắn với UI đang tồn tại**: quên mật khẩu tự phục vụ và gán lại topic tài liệu. Chức năng Admin cấu hình giọng/tốc độ đọc đã được loại khỏi phạm vi sản phẩm theo xác nhận ngày 05/12/2026.
- Những giới hạn mở rộng, thao tác thiếu tích hợp FE và thiếu tài liệu Swagger được phân loại riêng bên dưới.

**Phương pháp:** đọc Swagger server, các adapter trong `src/api`, router, màn hình và workflow FE; không đọc code BE cũ trên máy. Phân tích tĩnh hỗ trợ so endpoint, sau đó kiểm tra thủ công các trường hợp động và placeholder.

**Giới hạn:** không gọi thao tác ghi/xóa trên dữ liệu thật. “Đã có API” nghĩa là được công bố trên Swagger, chưa chứng minh đầy đủ quyền role, trạng thái hợp lệ, transaction hoặc S3 cleanup. “Chưa có” nghĩa là chưa có contract công khai trong snapshot; có thể tồn tại route nội bộ chưa tài liệu hóa.

Tất cả đường dẫn bên dưới có tiền tố `/api/v1`.

## 2. Cancel có được tính thay Delete không?

**Theo yêu cầu rà soát này: có**, nếu mục tiêu là hủy/ngừng sử dụng bản ghi. Không yêu cầu BE bổ sung DELETE chỉ để đủ CRUD khi Cancel/Archive/Deactivate đã đáp ứng.

| Thao tác | Đủ cho nhu cầu nào | Không được suy luận |
|---|---|---|
| Delete | Xóa tài nguyên chỉ định | Chưa chắc hard-delete DB/S3 nếu Swagger không mô tả |
| Cancel | Hủy ca/lịch/đăng ký | Không có nghĩa bản ghi biến mất; lịch sử có thể vẫn còn |
| Archive / Deactivate | Ngừng dùng tài liệu/câu hỏi/tài khoản/danh mục | Không tự động xóa quan hệ, kết quả hoặc lịch sử |
| Withdraw version đã seal | Thu hồi việc bàn giao gói đề | Không mở khóa bản seal để sửa trực tiếp |
| Release package | Bỏ việc giữ gói đề cho ca nháp | Không xóa đề gốc/version |
| Close | Kết thúc ca/phòng/học kỳ | Không mặc định là Cancel; phải theo contract nghiệp vụ |

Nếu chỉ muốn dọn danh sách, có thể ẩn Cancelled/Archived mặc định và cho xem lịch sử bằng filter; không cần xóa vật lý. Không đổi nhãn Cancel thành Delete vì hai kết quả lưu trữ có thể khác nhau.

## 3. Ma trận xóa / hủy / ngừng dùng

| Đối tượng | API thật đang công bố | Đánh giá FE và kết luận |
|---|---|---|
| Đề thi — exam paper | `DELETE /exampapers/{id}`; `PATCH .../archive`; `POST .../versions` | FE có `deleteExamPaper`, Delete Draft, Archive Published. **Không thiếu API xóa đề.** Điều kiện Draft hiện là FE guard; cần BE xác nhận chính thức |
| Cấu hình exam — exam subject | `DELETE /examsubjects/{id}`; `PATCH .../archive` | Có endpoint xóa, nhưng chưa có adapter/UI xóa cấu hình độc lập. **Thiếu tích hợp FE**, không thiếu BE |
| Version đề đã seal | `POST /lecturer/exam-papers/{id}/versions/{versionId}/withdraw`; `.../draft`; `.../handover` | Có thu hồi/tạo Draft mới/bàn giao. Không có DELETE version riêng; không là blocker nếu Withdraw/Archive đáp ứng ngừng dùng |
| Gói đề gán cho ca | `POST /exam-shifts/{shiftId}/paper-selection/release` | FE vẫn gọi khi hủy ca. Nút riêng vừa bỏ theo yêu cầu; không phải thiếu API |
| Ca nhiều phòng — API mới | `POST /exam-shifts/{shiftId}/cancel`; `.../end-early`; `.../publish`; `.../open` | Có hủy, **đủ theo tiêu chí Cancel thay Delete**. Không có DELETE ở resource này |
| Ca theo phòng — API cũ | `DELETE /examshifts/{id}`; `PATCH .../cancel` | Đã có xóa/hủy. Không nhầm `/examshifts` với `/exam-shifts` |
| Lịch phòng thi | `DELETE /examschedules/{id}`; `PATCH .../cancel` | FE có cả hai; trạng thái quyết định nút được phép dùng |
| Enrollment sinh viên | `PATCH /examschedules/{id}/enrollments/{enrollmentId}/cancel` | FE đã dùng bỏ SV khỏi roster. Không thiếu DELETE nếu Cancel đáp ứng |
| Giảng viên coi thi | `PUT /examschedules/{id}/invigilators` | Có cập nhật danh sách; không nhất thiết cần DELETE từng người |
| Tài liệu học tập | `DELETE /LearningMaterials/{id}`; `PATCH .../archive`; `PATCH .../publish` | FE đã nối; Delete hiện chỉ bật Draft, Published có Archive. **Không thiếu API xóa tài liệu** |
| File tài liệu riêng | `GET/PUT /LearningMaterials/{id}/file` | Có lấy link/thay file; không có DELETE chỉ file. Chỉ cần thêm nếu nghiệp vụ yêu cầu giữ metadata nhưng bỏ file |
| Câu hỏi ngân hàng | `PATCH /Questions/{id}/archive`; `.../activate` | Có ngừng dùng/mở lại, không thiếu theo tiêu chí Archive thay Delete. Không có DELETE câu hỏi gốc |
| Lựa chọn đáp án | `DELETE /QuestionOptions/{id}` | Đã có |
| Audio câu hỏi/đáp án | `DELETE /Questions/{id}/audio`; `DELETE /QuestionOptions/{id}/audio` | Đã có. Swagger audio DELETE mô tả xóa S3/PostgreSQL, giữ tài nguyên cha |
| Ảnh câu hỏi | `DELETE /questions/{questionId}/images/{imageId}` | Đã có |
| Buổi luyện tập | `POST /lecturer/practice-sessions/{id}/transition` | FE dùng schedule/open/close; Swagger action là string, không enum. Chưa có DELETE hoặc contract Cancel rõ ràng; cần xác nhận, không đoán action cancel |
| Tài khoản | `PATCH /Users/{id}/deactivate`; `.../activate` | Đủ khóa/mở lại; không cần DELETE chỉ để ngừng dùng account |
| Hồ sơ Student/Lecturer | `DELETE /StudentProfiles/{id}`; `DELETE /LecturerProfiles/{id}` | Đã có. Xóa profile khác xóa account |
| Trường/khoa/ngành/môn/topic | `PATCH /Universities|Departments|Majors|Subjects|Topics/{id}/deactivate|activate` | Đủ ngừng dùng/mở lại. Không yêu cầu thêm DELETE nếu không cần xóa vật lý |
| Curriculum | `PATCH /Curriculums/{id}/archive`; `.../approve` | Archive đủ ngừng dùng. Không có restore/DELETE riêng; approve có nhận Archived không chưa được tài liệu hóa |
| Semester | `PATCH /Semesters/{id}/start`; `.../close` | Có kết thúc kỳ; chưa có Cancel Draft/DELETE/reopen riêng. Hủy kỳ tạo nhầm trước khi start cần chốt nghiệp vụ |
| Phòng và ghế | `DELETE /examrooms/{id}`; `DELETE /examrooms/{roomId}/seats/{seatId}` | Đã có; cần xác nhận điều kiện khi đang có lịch/thí sinh |
| Exam type | `DELETE /examtypes/{examTypeId}` | Đã có CRUD; FE chưa có route quản trị riêng |
| Thông báo do Admin quản lý | `DELETE /notifications/{id}`; `PATCH .../archive` | Đã có và FE đã nối |
| Inbox người nhận | `PATCH /me/notifications/{id}/read`; `.../read-all` | Chưa có xóa riêng theo người nhận. Chỉ là mở rộng nếu muốn dọn inbox; không xóa thông báo toàn hệ thống để thay |
| Hội thoại trợ lý | `DELETE /me/learning-assistant/conversations/{conversationId}` | Đã có, FE đã nối |
| Kỳ đăng ký coi thi cũ | `DELETE /invigilation-periods/{id}`; `POST .../cancel`; DELETE slots | API vẫn còn nhưng flow đã bỏ; không coi việc không hiện UI này là thiếu BE |
| Job TTS/Agent | `POST /lecturer/tts-jobs/{jobId}/cancel`; `DELETE /lecturer/tts-agents/{agentId}`; `DELETE /tts-agents/current` | Đã có hủy job/gỡ agent |

## 4. Thiếu contract gắn với UI đang có — cần ưu tiên

### G01 — Khôi phục mật khẩu tự phục vụ — P1

- Swagger không có forgot-password/reset token/OTP và bước xác nhận mật khẩu mới.
- `ForgotPasswordRoute` submit chỉ hiện unavailable; không gửi yêu cầu khôi phục.
- `POST /Users/{id}/reset-password` đã có, nhưng là thao tác Staff/Admin, không thay thế tự phục vụ khi chưa đăng nhập.
- Đề xuất contract khởi tạo + xác nhận, ví dụ `POST /auth/forgot-password`, `POST /auth/reset-password`. Đây là **URL đề xuất**, không phải endpoint thật.
- Có thể dùng Staff reset như phương án hỗ trợ tạm. Cần token expiry, giới hạn gửi và thông báo không làm lộ tài khoản.

### G02 — Đã loại khỏi phạm vi sản phẩm

- Ngày 05/12/2026, chủ sản phẩm xác nhận bỏ chức năng Admin cấu hình giọng và tốc độ đọc. FE đã gỡ trang, menu, liên kết, adapter và mock tương ứng.
- Không yêu cầu BE bổ sung API cho mục này và không tính vào danh sách API còn thiếu. TTS câu hỏi/tài liệu và tùy chọn đọc cá nhân của Student vẫn giữ nguyên.

### G03 — Gán/chuyển topic tài liệu đã tồn tại — P1

- LearningMaterialsRoute có nút Assign topic chưa nối.
- `UpdateLearningMaterialRequestModel` chỉ nhận `title`, `description`, `additionalProperties:false`; không có `topicId`.
- Không có endpoint move/assign-topic riêng trong Swagger.
- Cần thêm topicId vào update hoặc API chuyển riêng; kiểm tra cùng trường/quyền và ảnh hưởng index/TTS. Bulk cần contract rõ ràng.
- Không thể sửa chỉ bằng gửi thêm topicId vào PUT hiện tại.

P1 nghĩa là cần hoàn thiện trước khi nói UI tương ứng đã chạy thật, không có nghĩa chặn mọi demo tạo đề/lịch thi.

## 5. Giới hạn khác — phân biệt yêu cầu mở rộng và API chưa rõ

| ID | Khả năng | Bằng chứng và hướng xử lý |
|---|---|---|
| E01 | Chuyển topic câu hỏi sau khi tạo | PUT Questions không có topicId; CreateQuestionRoute khóa môn/topic khi Edit. Nếu cần chuyển thì phải bổ sung move/topicId và quy tắc tham chiếu; API sửa content đã có |
| E02 | Sửa tên/giờ/thời lượng buổi luyện tập | Create nhận các trường này, nhưng resource lecturer/practice-sessions/{id} chỉ GET; transition không nhận các trường sửa. Cần PUT/PATCH nếu nghiệp vụ cần chỉnh Draft/Scheduled |
| E03 | Hủy/lưu trữ buổi luyện tập | transition.action là string không enum/description. BE cần công bố action/state matrix; nếu runtime đã hỗ trợ cancel thì chỉ cần FE nối và bổ sung tài liệu |
| E04 | Khôi phục Curriculum Archived/Semester Closed | Không có restore/reopen riêng, update không có status. Chưa biết approve/start có áp được trạng thái này không. Chỉ yêu cầu bổ sung khi cần khôi phục |
| E05 | Đổi ghế từng SV | Có auto-assign + GET seating + CRUD ghế vật lý. Update enrollment chỉ nhận extraTimeMinutes/accommodationNotes. CRUD ghế không phải gán người vào ghế; thiếu contract assign/swap thủ công |
| E06 | Invigilator chốt/nộp thay riêng một bài khi máy hỏng | Có generic attempt submit, auto-grade, close phòng, end-early cả ca. Chưa có ngữ nghĩa force-submit/cancel từng attempt bởi invigilator. Phải xác minh quyền generic submit; không dùng end-early cả ca để xử lý một SV |
| E07 | Ảnh sinh viên trong roster/điểm danh | ExamEnrollmentResponseModel thiếu studentCode/avatar; ExamRoomStudentResponseModel có studentCode nhưng không có ảnh; UserResponseModel/PUT user không có avatar. FE có khung dự phòng. Cần contract upload/link ảnh và quyền truy cập nếu muốn ảnh thật |
| E08 | Reimport roster theo transaction | FE hiện validate, update/cancel/add từng người, rồi auto-assign. Allocation có thể thay thế một phần nhưng chưa xác minh ngữ nghĩa. Chưa thấy contract replace toàn roster một room atomically kèm revision; lỗi giữa chừng có thể lưu một phần |
| E09 | Lưu tài liệu nháp chưa đủ file/topic | Save material draft còn placeholder. POST LearningMaterials đã upload được tài liệu hoàn chỉnh. Contract chưa mô tả draft metadata-only thiếu file/topic. Chọn FE lưu cục bộ hoặc BE draft partial; không gọi là thiếu API upload |
| E10 | Import/export đề thi qua file | ExamPaperBank Import/Export còn placeholder. Import câu hỏi, preview đề, export báo cáo đã có nhưng khác import/export toàn paper workbook/package. Xuất tóm tắt có thể FE làm; round-trip giữ cấu trúc/snapshot cần contract riêng |
| E11 | Kết quả từng testcase khi chấm code | Coding-review/submission đã có; FE dùng tổng điểm. Swagger không khai báo response schema của các endpoint này nên chưa đủ bằng chứng server không trả testcase. Xin mẫu response/schema trước khi yêu cầu endpoint mới; không lộ testcase ẩn cho Student |
| E12 | Thống kê/tiến độ/filter audio ở server | FE có thể tổng hợp nhiều trang. Questions list chưa có audio-readiness filter. Đây là tối ưu hiệu năng hoặc độ chi tiết, không phải blocker flow chính |
| E13 | STT và mô tả ảnh học liệu | Có sửa tts-text, regenerate và realtime assistant. Không thấy REST STT/description riêng. Gõ sửa + TTS đã có; giọng nói có thể FE/local-agent/browser. Chỉ cần BE thêm nếu nghiệp vụ bắt buộc xử lý qua server |

## 6. BE đã có — FE chưa nối hoặc giới hạn UI

| Chức năng | API thật | Kết luận |
|---|---|---|
| Xóa cấu hình exam | DELETE /examsubjects/{id} | FE chưa có deleteExamSubject adapter/UI riêng; không báo BE thiếu |
| Google login/link | POST /auth/google/challenge, /auth/google, /auth/google/link/challenge, /auth/google/link | LoginRoute vẫn dùng showGoogleDemo. Cần nối FE và cấu hình origin/client; endpoint đã có |
| Logout phía server | POST /auth/logout | authStore.logout hiện chỉ xóa local token/user. Chưa gọi thu hồi refresh token server |
| Đổi mật khẩu đã đăng nhập | POST /auth/change-password | Chưa tìm thấy adapter/UI gọi trong FE. Khác quên mật khẩu G01 |
| Semester của Staff | GET/POST/PUT Semesters + start/close | Có adapter/màn Semester nhưng Staff router hiện thiếu route/menu riêng; quyền cần BE xác minh bằng token |
| CRUD Exam type | GET/POST/PUT/DELETE examtypes | FE chủ yếu dùng danh sách cho bộ chọn; chưa có màn quản trị riêng |
| Xóa đề/tài liệu | DELETE exampapers, LearningMaterials | Đã nối. Nút khóa ngoài Draft là guard FE; không tự bỏ guard chỉ vì endpoint tồn tại |
| TTS câu hỏi và tài liệu | lecturer/questions/.../audio/generate; lecturer/materials/.../audio/generate; slides generate/regenerate; jobs/batches; summary/retry | Đã có adapter/studio. Agent offline, worker tắt, storage lỗi, URL hết hạn là runtime/config, không chứng minh thiếu API |

## 7. Báo cáo cũ: những mục đã được bổ sung

| Mục từng báo thiếu | Trạng thái 05/12 |
|---|---|
| Activate user | PATCH /Users/{id}/activate đã có, FE đã nối |
| Staff/Admin reset password | POST /Users/{id}/reset-password đã có, FE đã nối; khác G01 |
| Đổi role | PATCH /Users/{id}/role đã có, FE đã nối |
| Chính sách thi theo trường | GET/PUT /Universities/{universityId}/default-exam-policy đã có |
| Môn của Curriculum | GET/PUT /Curriculums/{id}/subjects đã có |
| Sửa học vụ Student | PUT /StudentProfiles/{userId} đã có |
| Vắng mặt/hoàn tác | PUT absence, POST absence/undo đã có |
| Đóng phòng/kết thúc sớm | POST lecturer schedule close, POST shared shift end-early đã có; finalization cần runtime test |
| Heartbeat/giám sát/integrity/camera | Đã có monitoring, heartbeat, activities, reports/resolve và recording segments/playback |
| Seal/handover/withdraw/preview | Đã có, kèm audio/image version; lỗi bucket/409 không phải endpoint vắng |
| Upload PDF/PPTX + TTS | Đã có LearningMaterials multipart, slides, tts-text, generation, audio versions/approve/playback |

## 8. Chất lượng tài liệu Swagger và các điểm cần xác minh

1. Có **124 operations không có success-response schema** theo kiểm tra tĩnh, bao gồm binary download/health/command không cần body. **Không đồng nghĩa 124 API lỗi hoặc thiếu.** Ưu tiên bổ sung schema JSON cho coding review, grading và list/catalog.
2. Thiếu allowed-state matrix cho DELETE paper/material, cancel shift, approve curriculum và transition practice. Cần mô tả điều kiện, quan hệ giữ/xóa, side effects và 409/412.
3. Bearer auth không chứng minh giới hạn tenant/role. Cần test Staff trường A/B và quyền owner Lecturer/Examiner/Admin. FE lọc universityId không thay được kiểm soát BE.
4. If-Match có trong DELETE exampapers/examsubjects và các thao tác shared shift. Xung đột revision không phải API thiếu.
5. Realtime assistant mô tả “voice client bridge” authorize từng câu nhưng không công bố bridge contract chi tiết.
6. Không kết luận SSE/WebSocket thiếu chỉ từ OpenAPI: kênh đó có thể không xuất hiện trong Swagger. FE hiện có polling.
7. Endpoint DELETE tồn tại không bảo đảm xóa mọi trạng thái; không gọi xóa dữ liệu thật để kiểm tra trong đợt audit này.

## 9. Checklist kiểm thử với BE trên tenant demo

- Draft paper DELETE với If-Match mới/cũ; Published DELETE/Archive; xác nhận allowed states, 409/412 và cleanup snapshot.
- Draft material DELETE, Published/Archived xử lý thế nào; kiểm tra file, slide/audio, index có được xử lý đúng.
- Cancel ca Draft/Published: enrollment/giảng viên/package reservation được giải phóng, lịch sử đúng.
- Practice transition actions và state matrix; không tự gửi cancel nếu chưa chốt.
- Restore Curriculum Archived/Semester Closed nếu có yêu cầu nghiệp vụ.
- Staff trường A không thao tác được dữ liệu trường B dù tự đổi ID request.
- Google challenge/login/link, logout thu hồi refresh-token, reset password expiry/rate-limit.
- Reimport roster lỗi giữa chừng: có atomic replace không hay FE phải refresh/reconcile.
- TTS khi agent offline, cancel/retry, tạo lại, approve version và playback URL hết hạn.

## 10. Bằng chứng lưu kèm và phạm vi thay đổi

Thư mục: `C:/Capstone2026/outputs/api-audit-2026-12-05/`.

| File | Nội dung |
|---|---|
| active.json / ec2.json | Swagger server hiện tại và EC2 |
| audit-manifest.json | Thời điểm, server, số API, SHA-256; hai snapshot trùng nhau |
| server-api-inventory.csv | Toàn bộ **389 operations**, tags, lifecycle, response schema và adapter FE khớp tĩnh |
| operations.txt | Danh sách endpoint đọc nhanh |
| fe-endpoints.json / scan-fe.cjs | Kết quả/script phân tích đường dẫn FE |
| response-contract-gaps.json | Success responses chưa có schema để tiếp tục lọc thủ công |

Scanner không giải hết wrapper generic, URL động hoặc query suffix. Không có fe_static_matches trong CSV **không đồng nghĩa FE chưa nối**; các kết luận trong báo cáo đã kiểm tra thủ công các call site liên quan.

Chỉ thêm báo cáo và bằng chứng. Không sửa BE hoặc tính năng FE, không thực hiện xóa/hủy thật, không commit/push.

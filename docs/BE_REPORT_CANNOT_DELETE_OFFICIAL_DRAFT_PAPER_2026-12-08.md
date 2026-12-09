# Báo lỗi: Không xóa được đề thi nháp ở Lecturer

- **Dự án:** LearnAble
- **Ngày:** 08/12/2026 — Asia/Saigon
- **Bên tiếp nhận:** Dev BE; phối hợp FE sửa thông báo lỗi
- **Mức độ đề xuất:** Trung bình — không dọn được đề nháp, gây tồn đọng bản tạo thử hoặc tạo trùng
- **Trang:** `/lecturer/exam-papers`
- **API liên quan:** `DELETE /api/v1/exampapers/{id}`
- **Trạng thái:** Đã ghi nhận hiện tượng qua ảnh và đối chiếu source local. Chưa có HTTP status, response body hoặc log của request lỗi trên server.

## 1. Hiện tượng

Lecturer thấy các đề có trạng thái **Draft** và nút **Delete**. Sau thao tác xóa, giao diện báo:

```text
Paper could not be updated
api:server
```

Người dùng không xóa được đề nháp và không biết lý do bị từ chối. Ảnh có các đề SWR302 hiển thị 0 câu hỏi và nút **Seal package**; chưa có bằng chứng request lỗi tương ứng chính xác với đề nào trong ảnh.

## 2. Các bước tái hiện cần chạy trên server

1. Đăng nhập bằng Lecturer sở hữu đề.
2. Tạo hoặc chọn một đề Official có `status = Draft`, cấu hình `requiresSealing = true`, chưa seal và chưa được sử dụng.
3. Vào danh sách Exam Papers, bấm **Delete**, xác nhận **Delete draft**.
4. Ghi lại request DELETE trong Network: ID đề, HTTP status, response body và header `If-Match`.
5. Kiểm tra đề có còn trong danh sách sau khi tải lại hay không.

Chạy riêng hai trường hợp: đề chưa có câu hỏi và đề đã thêm câu hỏi nhưng chưa seal. Không sử dụng đề thi đang được vận hành để tái hiện.

## 3. Kết quả mong đợi

Lecturer được xóa đề Draft của mình khi đề chưa seal và chưa có ràng buộc sử dụng. Nếu bị chặn vì đã được sử dụng, revision thay đổi hoặc không đủ quyền, BE trả nguyên nhân cụ thể để FE hiển thị.

`requiresSealing = true` thể hiện đề phải trải qua bước seal trước khi sử dụng; cần phân biệt với việc đề **đã seal**. Đề nháp chưa seal không nên bị từ chối xóa chỉ vì cấu hình yêu cầu seal.

Đề nghị BE và người phụ trách nghiệp vụ xác nhận quy tắc này trước khi sửa điều kiện.

## 4. Bằng chứng từ source

### BE: điều kiện chặn nằm trước kiểm tra trạng thái Draft

File `Backend-LearnAble/src/LearnAble.Services/Implementations/ExamAuthoringService.Lifecycle.cs`, hàm `DeleteExamPaperAsync`, khoảng dòng 177–195:

```csharp
RequireLecturerAuthor();
var entity = await GetPaperAsync(id, true, cancellationToken);
EnsureRevision(expectedRevision, entity.RowVersion);
Require(!entity.ExamSubject.RequiresSealing,
    "Use the seal endpoint for official papers.", ExamError.Conflict);
Require(entity.Status == ExamPaperStatus.Draft,
    "Only Draft papers can be deleted. Archive published papers.", ExamError.Conflict);
```

Theo source này, đề có `RequiresSealing = true` bị chặn ngay cả khi là Draft. Nhánh đó dùng `ExamError.Conflict`; cần xác nhận HTTP status thực tế khi triển khai. Không coi đây là response đã thu được từ request của người dùng.

File `Backend-LearnAble/src/LearnAble.API/Controllers/ExamPapersController.cs`, khoảng dòng 48–54:

- Endpoint DELETE yêu cầu role Lecturer.
- Đọc `If-Match`, phân tích revision rồi gọi `DeleteExamPaperAsync`.
- Khi thành công, trả response có `success = true`, `data = null` và thông báo xóa thành công.

### FE: vẫn cho thao tác xóa và che mất thông báo server

- `src/features/examiner/routes/ExamBankRoute.tsx`, khoảng dòng 423: hiện Delete nếu chưa đánh dấu sealed, là Draft và đang trong vùng được phép chỉnh sửa của Lecturer. File được dùng chung cho danh sách đề của các vai trò; lỗi báo cáo ở đây thuộc màn Lecturer.
- `src/api/exams.ts`, khoảng dòng 375: gọi DELETE và gửi `If-Match` khi có ETag.
- `src/features/examiner/routes/ExamBankRoute.tsx`, khoảng dòng 238: lấy `error.message` để hiện toast.
- `src/api/client.ts`: `ApiFailure.message` mang mã kỹ thuật như `api:server`; thông báo đọc từ BE được lưu riêng ở `serverMessage`.

Vì vậy ảnh chỉ có `api:server` chưa đủ để phân biệt lỗi quy tắc, lỗi revision, lỗi quyền hay lỗi nội bộ server.

## 5. Nhận định và thông tin cần BE xác nhận

**Giả thuyết chính:** API DELETE đang áp dụng điều kiện “không yêu cầu seal” cho toàn bộ đề, nên chặn cả Official Draft chưa seal. Điều kiện này không khớp với khả năng xóa mà FE đang hiển thị.

**Chưa kết luận nguyên nhân của request live:** Cần kiểm tra thêm:

- Bản deploy có cùng điều kiện với source local không?
- ID đề, chủ sở hữu, Purpose, trạng thái và `RequiresSealing` thực tế.
- ETag gửi trong `If-Match` có hợp lệ và còn mới không?
- Đề có liên kết ca thi, package, hoạt động Practice, lượt làm hoặc tài nguyên liên quan không?
- HTTP status, response body, thời điểm request, request/trace ID nếu có và log exception tương ứng.

Không đưa token đăng nhập vào report hoặc log chia sẻ.

## 6. Đề nghị xử lý

### BE

1. Xác nhận và điều chỉnh điều kiện DELETE để cho phép xóa Official Draft chưa seal, chưa dùng, thay vì chặn chỉ theo `RequiresSealing`.
2. Giữ kiểm tra quyền Lecturer, quyền sở hữu/phạm vi trường và revision.
3. Kiểm tra các liên kết sử dụng thực tế trước khi xóa; trả thông báo cụ thể cho từng điều kiện chặn.
4. Giữ việc dọn snapshot/tài nguyên và tính toàn vẹn dữ liệu; kiểm tra rollback khi một bước xóa thất bại.
5. Nếu nghiệp vụ cố ý không cho xóa loại Draft này, cung cấp luồng xử lý thay thế rõ ràng để FE cập nhật; thông báo “Use the seal endpoint” hiện không hướng dẫn được thao tác xóa.

### FE

1. Hiển thị thông báo BE qua bộ xử lý lỗi hiện có, không dùng riêng `error.message`.
2. Dùng tiêu đề phù hợp thao tác: **Draft paper could not be deleted**.
3. Với lỗi revision, yêu cầu tải lại danh sách rồi thử lại. Khi xóa thất bại, giữ dialog và đề trong danh sách.
4. Đồng bộ điều kiện hiện/khóa nút Delete với hợp đồng BE đã xác nhận.

## 7. Tiêu chí nghiệm thu

| Trường hợp | Kết quả cần xác nhận |
|---|---|
| Official Draft, chưa seal, chưa dùng, 0 câu | Xóa thành công |
| Official Draft, đã có câu hỏi nhưng chưa seal/chưa dùng | Xóa thành công, dọn đúng snapshot và tài nguyên thuộc đề |
| Practice Draft chưa dùng | Không bị hồi quy luồng xóa |
| Đề đã seal, Published hoặc đang có liên kết sử dụng | Bị chặn với lý do rõ ràng |
| Lecturer không có quyền với đề | Không xóa được, không lộ dữ liệu ngoài quyền |
| `If-Match` thiếu, sai hoặc hết hạn | Trả lỗi concurrency theo hợp đồng, không xóa nhầm |
| Server từ chối hoặc lỗi nội bộ | FE hiện lý do/thông báo hữu ích thay cho `api:server` |
| Xóa thành công | Danh sách được tải lại và không còn đề vừa xóa |

## 8. Ảnh tham chiếu và giới hạn kiểm tra

Ảnh người dùng cung cấp: `codex-clipboard-5cc8d9b0-309d-490d-b463-7edd4156dfff.png`.

Report này không thực hiện DELETE lên dữ liệu thật, không thay đổi code BE/FE và không xác nhận bản sửa đã được deploy. Phần nguyên nhân dựa trên source được đọc tại thời điểm lập report, cần đối chiếu request live và log server.

## Cập nhật kiểm tra ngày 09/12/2026

- BE đã sửa điều kiện xóa tại commit `0f2d16cc` (`fix: allow lecturer delete draft exam`). Bản `main` kiểm tra là `b3027c22`; pipeline **CD - Docker Hub & SSH** báo thành công ngày 09/12/2026 lúc 16:20 giờ Việt Nam.
- Swagger đang chạy tại `https://api.learnable.site/swagger/v1/swagger.json` vẫn dùng `DELETE /api/v1/exampapers/{id}` cùng header `If-Match`. Không có endpoint xóa mới.
- Source hiện tại cho xóa Draft Official/Practice khi chưa dùng; kiểm tra chặn nếu có sealed version, ca thi, hoạt động Practice, lượt thi hoặc job audio bối cảnh đang Pending/Processing.
- FE đã giữ thông báo BE, giữ hộp xác nhận khi thất bại và yêu cầu tải revision mới trước khi thử lại với lỗi 412/428. Việc refresh không tự gửi lại DELETE.
- Đã kiểm tra hành vi FE bằng API giả lập. Chưa thực hiện DELETE lên dữ liệu thực trên server; không coi kết quả pipeline hoặc Swagger là bằng chứng một đề thực tế đã xóa thành công.

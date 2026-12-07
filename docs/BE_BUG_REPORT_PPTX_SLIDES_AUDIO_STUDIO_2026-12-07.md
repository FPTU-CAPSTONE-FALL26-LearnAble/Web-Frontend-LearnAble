# Báo cáo: PPTX upload xong nhưng Audio Studio không có slide để tạo audio

**Ngày:** 07/12/2026  
**Gửi:** Dev Backend LearnAble  
**Mức ảnh hưởng:** Chặn flow tạo audio cho tài liệu PPTX đang được báo lỗi. Chưa xác nhận ảnh hưởng mọi file PPTX.  
**Trạng thái:** Cần BE xác nhận phạm vi hỗ trợ và kiểm tra trích xuất; chưa kết luận nguyên nhân gốc.

## 1. Hiện tượng được báo

Lecturer tải tài liệu `.pptx`, sau đó chuyển sang **Material Audio Studio**. Màn hình không có danh sách slide, nội dung đọc hoặc audio để review. Các nút Generate all audio, Approve all audio và Publish material bị khóa.

Ảnh người dùng cung cấp hiển thị:

```text
Pages aren't available yet
This PDF has no pages ready to review. Replace the file from Learning Materials, then return here.
```

File người dùng xác nhận đã tải là **PPTX**, không phải PDF.

## 2. Dữ kiện và giới hạn xác minh

- FE đang cấu hình proxy tới `https://api.learnable.site`, API base `/api/v1`.
- Swagger server đã được đọc trực tiếp trong lần kiểm tra ngày 07/12/2026: <https://api.learnable.site/swagger/v1/swagger.json>.
- Endpoint có trong Swagger:

```http
GET /api/v1/lecturer/materials/{materialId}/slides
```

- Response thành công được khai báo là `TtsPageDtoIReadOnlyListApiResponse`.
- Trong code FE, đúng thông báo trên được render khi query lấy slide thất bại với `ApiFailure.serverMessage` khớp `No PDF pages found`.
- Đây là suy luận từ ảnh và điều kiện render FE, **chưa có Network response nguyên gốc của file người dùng**. Chưa biết HTTP status, material ID, tên file hoặc request/trace ID.
- Chưa có log xử lý phía server. Không đọc code BE cũ trên máy, không sửa BE và không tải lại/xóa tài liệu thật để thử.
- Swagger có endpoint dùng tên `slides`, nhưng bản thân tên này không đủ chứng minh parser server đã hỗ trợ PPTX. Cần BE xác nhận.

## 3. Phân biệt vấn đề FE và phần BE cần kiểm tra

### FE: thông báo gây hiểu nhầm — đã sửa

FE trước đó viết cứng `This PDF`, nên ngay cả lỗi trên PPTX cũng hiện thông báo PDF. Empty state còn khẳng định PDF là định dạng hỗ trợ duy nhất mà chưa kiểm chứng đủ từ server.

FE đã sửa:

- Nhận diện nhãn Slide/Page theo metadata/đuôi file và `unitKind` nếu có.
- Thông báo không có dữ liệu trích xuất theo đúng loại file, không gọi PPTX là PDF.
- Không tự khuyên thay/tải lại file khi chưa xác định nguyên nhân.
- Không khẳng định server chỉ hỗ trợ PDF dựa vào một lỗi trích xuất.

Kiểm tra FE: **6/6 test Audio Studio đạt**, gồm trường hợp PPTX lỗi lấy slide và PPTX có slide thì mở được nội dung narration; lint các file sửa đạt.

**Lưu ý:** test PPTX có slide dùng dữ liệu mô phỏng, không phải bằng chứng parser BE xử lý được PPTX thật.

### BE: chưa có dữ liệu slide cho file này — cần điều tra

Audio Studio đã có danh sách slide, chỉnh narration và thao tác tạo audio khi API trả slide. Việc sửa câu thông báo không tạo ra slide hoặc text còn thiếu ở server.

Phần xem trực tiếp tài liệu gốc trong FE hiện dành cho PDF. Việc chưa có trình xem bản PPTX gốc là giới hạn riêng; không giải thích được việc API slide không trả nội dung đọc.

## 4. Các bước tái hiện đề nghị

1. Đăng nhập Lecturer và vào Learning Materials.
2. Upload một file `.pptx` hợp lệ có ít nhất hai slide chứa text thông thường.
3. Ghi lại response upload/create material và `materialId` được trả về.
4. Mở `/lecturer/materials/{materialId}/audio`.
5. Kiểm tra hai request:

```http
GET /api/v1/LearningMaterials/{materialId}
GET /api/v1/lecturer/materials/{materialId}/slides
```

6. Đối chiếu metadata, trạng thái xử lý, danh sách slide và log trích xuất. Thử đối chứng bằng một file PDF chứa text.

Không dùng ID giả trong request thật. `materialId` trong báo cáo là placeholder do chưa được cung cấp.

## 5. Kết quả mong muốn

### Nếu sản phẩm hỗ trợ TTS cho PPTX

- File upload được lưu đúng metadata, content type và đối tượng lưu trữ.
- Pipeline PPTX trích xuất slide theo thứ tự, lấy nội dung text dùng cho narration.
- Khi xử lý xong, API slides trả slide ID ổn định, số thứ tự, text và trạng thái trích xuất theo contract.
- Có text hợp lệ thì Lecturer chỉnh narration, tạo audio, nghe/review, approve và publish theo flow hiện tại.
- Slide chỉ có hình ảnh hoặc không có text cần trạng thái rõ ràng; không báo file không có PDF pages. OCR/mô tả ảnh chỉ thực hiện nếu tính năng đó được hỗ trợ, không tự suy đoán nội dung.

### Nếu hiện BE chỉ hỗ trợ PDF

- Nhờ BE xác nhận rõ giới hạn; không đánh đồng “upload/lưu được PPTX” với “TTS trích xuất được PPTX”.
- API cần trả lỗi có ý nghĩa về định dạng chưa hỗ trợ, thay vì `No PDF pages found` cho file PPTX.
- Cập nhật Swagger hoặc capability contract để FE hướng dẫn người dùng đúng: có thể upload lưu trữ, nhưng cần chuyển sang PDF để dùng pipeline hiện có nếu đó là phương án được sản phẩm chấp thuận.
- FE sẽ điều chỉnh lựa chọn Audio Studio và hướng dẫn định dạng theo contract đã xác nhận; không tự báo hỗ trợ TTS PPTX khi server chưa có.

## 6. Nhờ BE kiểm tra

| Hạng mục | Câu hỏi cần xác nhận |
|---|---|
| Định dạng | Parser/TTS material hiện hỗ trợ PDF, PPTX hay cả hai? Có phân biệt `.ppt` cũ với `.pptx` không? |
| Metadata | `fileName`, `materialType`, content type và storage key của material có khớp file upload không? |
| Luồng xử lý | Upload PPTX có kích hoạt bước trích xuất đúng parser hay bị chuyển vào nhánh PDF? |
| Trạng thái | File đang chờ xử lý, đang xử lý, lỗi hay hoàn tất? FE lấy trạng thái đó qua API nào? |
| Danh sách slide | Có bản ghi slide/page ở DB không? Query có lấy đúng material/version/university/owner không? |
| Parser | Log lỗi giải nén OpenXML, đọc text/notes, file bị hỏng, bảo vệ bằng mật khẩu hoặc giới hạn kích thước là gì? |
| Lỗi hiển thị | Nhánh nào trả `No PDF pages found`? Thông báo có đang dùng chung cho định dạng chưa hỗ trợ hoặc trích xuất thất bại không? |
| TTS | Nếu có slide nhưng text rỗng, có trả extraction status để FE chặn generate và cho chỉnh text đúng cách không? |

Đây là các giả thuyết kiểm tra, **không phải nguyên nhân đã được xác nhận**.

## 7. Gợi ý contract lỗi/trạng thái

Không nhất thiết tạo endpoint mới nếu API hiện tại đáp ứng đủ. Đề nghị mô tả rõ các trường hợp:

- Định dạng không hỗ trợ trích xuất audio.
- Đang trích xuất, chưa có slide.
- Trích xuất thất bại, có thông báo lỗi cụ thể.
- Hoàn tất nhưng một số slide không có text.
- Material không tồn tại hoặc người gọi không có quyền.

Ví dụ mã lỗi có thể cân nhắc: `UNSUPPORTED_MATERIAL_FORMAT`, `EXTRACTION_PENDING`, `EXTRACTION_FAILED`. Đây chỉ là tên **đề xuất**, chưa phải mã đang có trên server. Nhờ BE chốt HTTP status và response schema để FE không phải suy luận bằng chuỗi thông báo tiếng Anh.

## 8. Thông tin cần bổ sung từ request lỗi thật

- Material ID, tên file, dung lượng, số slide và thời điểm upload.
- Response upload và response metadata material, gồm trạng thái/định dạng.
- HTTP status và toàn bộ response JSON của API slides.
- Request/trace ID và log extraction liên quan, nếu có.
- Một file PPTX tối giản tái hiện được để test; không đính kèm tài liệu nhạy cảm.

Không gửi access token, refresh token hoặc thông tin đăng nhập trong báo cáo/log chia sẻ.

## 9. Điều kiện nghiệm thu

1. PPTX chứa text thông thường: API trả slide/text hoặc trả rõ định dạng chưa hỗ trợ theo phạm vi sản phẩm được chốt.
2. Nếu có xử lý nền, FE phân biệt được đang chờ với lỗi; không buộc upload lại trong khi job còn chạy.
3. Không có thông báo gọi PPTX là PDF hoặc lỗi PDF chung che nguyên nhân thật.
4. Khi slide/text có sẵn: tạo audio, đọc tiến độ, nghe, approve và publish hoạt động theo quyền hiện có.
5. PDF tiếp tục hoạt động; PPTX rỗng/hỏng/chỉ có ảnh được phản hồi rõ ràng.

**Đề nghị phản hồi ngắn từ BE:** “Endpoint slides hiện có hỗ trợ PPTX không? Nếu có, vui lòng kiểm tra file lỗi và trả nguyên nhân trích xuất; nếu chưa, xác nhận giới hạn để FE cập nhật UI/hướng dẫn đúng.”

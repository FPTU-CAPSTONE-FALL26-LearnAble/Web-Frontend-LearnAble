import { localized } from "@/shared/strings/catalog";

export const recoveryCopy = localized({
  kept: "Unsaved answers are kept in this tab and can be restored after a reload. Retry saving before you finish.",
  unavailable: "This browser cannot keep an unsaved draft. Keep this page open until saving succeeds.",
  retry: "Retry saving answers",
  conflict: "An answer changed on the server while this tab had an unsaved draft. Choose which version to keep before submitting.",
  keepLocal: "Keep my answer on this device",
  useServer: "Use the server's saved answer",
  pendingSubmit: "A previous answer could not be confirmed. Retry saving, then submit again.",
}, {
  kept: "Các câu trả lời chưa lưu được giữ trong tab này và có thể khôi phục sau khi tải lại. Hãy thử lưu lại trước khi kết thúc.",
  unavailable: "Trình duyệt không thể giữ bản nháp chưa lưu. Hãy giữ trang này mở đến khi lưu thành công.",
  retry: "Thử lưu lại câu trả lời",
  conflict: "Câu trả lời trên máy chủ đã thay đổi khi tab này có bản nháp chưa lưu. Hãy chọn phiên bản cần giữ trước khi nộp bài.",
  keepLocal: "Giữ câu trả lời trên thiết bị này",
  useServer: "Dùng câu trả lời đã lưu trên máy chủ",
  pendingSubmit: "Chưa xác nhận được câu trả lời trước đó. Hãy thử lưu lại rồi nộp bài lại.",
});

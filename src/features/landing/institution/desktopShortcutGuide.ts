/** Default desktop controls, checked against exam-taking/shortcuts/playerControls.ts
 * at Desktop develop 434a861. The landing intentionally lists main exam controls only. */
export const desktopShortcutGroups = [
  {
    id: "exam", title: { en: "During an exam", vi: "Trong khi làm bài" },
    rows: [
      { id: "replay", keys: ["Ctrl", "5"], en: "Replay or read the question", vi: "Phát lại hoặc đọc câu hỏi", note: { en: "Outside a question, hear where you are and what comes next.", vi: "Ngoài màn câu hỏi, nghe vị trí hiện tại và bước tiếp theo." } },
      { id: "read-through", keys: ["Ctrl", "Shift", "5"], en: "Read the question and every option", vi: "Đọc câu hỏi và toàn bộ đáp án" },
      { id: "time", keys: ["Ctrl", "T"], en: "Hear the remaining time", vi: "Nghe thời gian còn lại" },
      { id: "option", keys: ["Ctrl", "1–4"], en: "Hear option A–D without selecting it", vi: "Nghe đáp án A–D mà không chọn", note: { en: "During read-through, jump to that option.", vi: "Khi đang đọc toàn câu, chuyển đến đáp án tương ứng." } },
      { id: "choose", keys: ["Ctrl", "Enter"], en: "Choose the option being read", vi: "Chọn đáp án đang được đọc", note: { en: "While an option is being read on a choice question.", vi: "Khi đang nghe một đáp án của câu trắc nghiệm." } },
      { id: "next", keys: ["Ctrl", "→"], en: "Next question (from a choice question)", vi: "Câu tiếp theo (khi đang ở câu trắc nghiệm)" },
      { id: "previous", keys: ["Ctrl", "←"], en: "Previous question (from a choice question)", vi: "Câu trước (khi đang ở câu trắc nghiệm)" },
      { id: "stop", keys: ["Esc"], en: "Stop the recording", vi: "Dừng phát âm thanh" },
      { id: "submit", keys: ["Ctrl", "Shift", "Enter"], en: "Open submission confirmation", vi: "Mở xác nhận nộp bài", note: { en: "Press again to confirm submission, or Esc to continue the attempt.", vi: "Nhấn lại để xác nhận nộp; nhấn Esc để tiếp tục làm bài." } },
      { id: "help", keys: ["F1"], en: "Show or hide keyboard and gesture help", vi: "Mở hoặc đóng hướng dẫn phím và cử chỉ" },
    ],
  },
] as const;

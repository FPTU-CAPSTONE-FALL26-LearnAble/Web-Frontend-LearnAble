import { localized } from "@/shared/strings/catalog";

/** The public Download page: anyone gets the LearnAble exam app, no account needed. */
const en = {
  title: "Download",
  eyebrow: "Exam app",
  heading: "Get the LearnAble exam app.",
  intro:
    "Students take their exams in the LearnAble app for Windows. Download it here; no account is needed to download. You sign in with your university account when you open it.",
  cardTitle: "LearnAble for Windows",
  loading: "Checking for the latest version…",
  version: "Version",
  platform: "Platform",
  size: "File size",
  released: "Released",
  file: "File",
  notGiven: "Not given",
  notes: "What's new",
  required: "This update is required before your next exam.",
  /** "{version}" is replaced with the version number. */
  download: "Download version {version}",
  none: "The exam app is not available yet. Check this page again later, or ask your university's LearnAble contact.",
  failed: "The download could not be loaded right now. Try again in a moment.",
  retry: "Try again",
  stepsTitle: "How to install",
  steps: [
    "Choose Download and save the file.",
    "If the file ends in .zip, extract it first. Then open the LearnAble file.",
    "If Windows asks whether to run it, choose More info, then Run anyway.",
    "Sign in with the account your university gave you.",
  ],
};

export const download = localized(en, {
  title: "Tải ứng dụng",
  eyebrow: "Ứng dụng thi",
  heading: "Tải ứng dụng thi LearnAble.",
  intro:
    "Sinh viên làm bài thi trong ứng dụng LearnAble cho Windows. Tải ứng dụng tại đây, không cần tài khoản. Khi mở ứng dụng, bạn đăng nhập bằng tài khoản trường cấp.",
  cardTitle: "LearnAble cho Windows",
  loading: "Đang kiểm tra phiên bản mới nhất…",
  version: "Phiên bản",
  platform: "Nền tảng",
  size: "Dung lượng",
  released: "Ngày phát hành",
  file: "Tệp",
  notGiven: "Không có thông tin",
  notes: "Điểm mới",
  required: "Bản cập nhật này bắt buộc trước kỳ thi tiếp theo.",
  download: "Tải phiên bản {version}",
  none: "Ứng dụng thi chưa sẵn sàng. Hãy quay lại trang này sau, hoặc hỏi người phụ trách LearnAble của trường bạn.",
  failed: "Hiện chưa tải được thông tin tải về. Hãy thử lại sau ít phút.",
  retry: "Thử lại",
  stepsTitle: "Cách cài đặt",
  steps: [
    "Chọn Tải và lưu tệp.",
    "Nếu tệp có đuôi .zip, hãy giải nén trước. Sau đó mở tệp LearnAble.",
    "Nếu Windows hỏi có chạy không, chọn More info, rồi Run anyway.",
    "Đăng nhập bằng tài khoản trường cấp cho bạn.",
  ],
});

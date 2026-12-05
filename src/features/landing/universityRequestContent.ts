import { localized } from "@/shared/strings/catalog";

/** FR-62: the "Register your university" form on the public home page. */
const en = {
  page: {
    title: "For universities",
    eyebrow: "For universities",
    heading: "Bring LearnAble to your university.",
    intro:
      "Send the form below. The LearnAble team checks the details, sets up your university and its first staff account, then emails you to get started. No account is needed.",
  },
  /** The short invitation on the home page. */
  homeTitle: "Is your university not on LearnAble yet?",
  homeBody:
    "Register your university and the LearnAble team will set it up with you.",
  homeLink: "Register your university",
  sectionTitle: "Register your university",
  sectionIntro:
    "Tell us about your university and the students you support. The LearnAble team will check the details and email you to set the platform up. No account is needed.",
  formTitle: "University registration request",
  formIntro:
    "Share your university details and a contact person so we can help you get started.",
  nextTitle: "What happens next?",
  nextSteps: [
    {
      title: "Share your needs",
      body: "Tell us about your university and the students you support.",
    },
    {
      title: "We review your request",
      body: "The LearnAble team checks the details and contacts you by email.",
    },
    {
      title: "Get ready together",
      body: "We help set up your university and its first staff account.",
    },
  ],
  privacyTitle: "A conversation starts here",
  privacyBody:
    "No account is needed. Your contact details are used to follow up on this registration request.",
  groupHints: {
    university: "Identify your institution and its official website.",
    contact: "Who should we contact about this request?",
    needs: "Help us understand how you plan to use LearnAble.",
  },
  requiredNote: "Fields marked required must be filled in.",
  required: "required",
  optional: "optional",
  groups: {
    university: "Your university",
    contact: "Contact person",
    needs: "What you need",
  },
  fields: {
    universityName: "University name",
    universityCode: "University code or short name",
    universityCodeHint:
      "For example FPTU. It identifies your university in LearnAble.",
    address: "Address",
    website: "Website",
    websiteHint: "For example https://university.edu.vn",
    contactName: "Full name",
    contactPosition: "Position or department",
    contactEmail: "Email",
    contactEmailHint: "The LearnAble team replies to this address.",
    contactPhone: "Phone number",
    contactPhoneHint:
      "A Vietnamese number with 10 digits, for example 0912345678.",
    expectedStudents: "Expected number of visually impaired students",
    subjects: "Subjects you plan to use LearnAble for",
    subjectsHint: "For example Programming Fundamentals, English 1.",
    notes: "Anything else we should know",
    notesHint: "Up to 1000 characters.",
    consent:
      "I agree that LearnAble may use these details to contact me about this request.",
  },
  errors: {
    universityName: "Enter your university's name.",
    universityNameLong: "The university name can be at most 250 characters.",
    universityCode: "Enter a code or short name for your university.",
    universityCodeFormat:
      "Use 2 to 20 letters, digits, dots, hyphens or underscores, without spaces.",
    address: "Enter your university's address.",
    website:
      "Enter a full web address that starts with http:// or https://, or leave it empty.",
    contactName: "Enter the contact person's full name.",
    contactNameLong: "The name can be at most 150 characters.",
    contactPosition: "Enter the contact person's position or department.",
    contactEmail: "Enter an email address in the form name@example.com.",
    contactPhone:
      "Enter a 10-digit Vietnamese phone number that starts with 0.",
    expectedStudents: "Enter a whole number greater than 0.",
    notes: "Keep the note to 1000 characters or fewer.",
    consent: "Tick the box to agree before sending the request.",
    summary: (count: number) =>
      count === 1
        ? "1 field needs your attention."
        : `${count} fields need your attention.`,
  },
  submit: "Send registration request",
  submitting: "Sending…",
  failTitle: "The request was not sent",
  tooMany:
    "Too many requests were sent from this connection. Wait an hour and try again, or email the LearnAble team.",
  failed:
    "LearnAble could not receive the request. Check your connection and try again.",
  successTitle: "Request sent",
  successBody: (email: string) =>
    `Thank you. The LearnAble team will review your request and reply to ${email}. You do not need to do anything else for now.`,
  successReference: "Request reference",
  another: "Send another request",
};

const vi = {
  page: {
    title: "Dành cho trường",
    eyebrow: "Dành cho trường",
    heading: "Đưa LearnAble về trường của bạn.",
    intro:
      "Gửi biểu mẫu bên dưới. Đội ngũ LearnAble sẽ kiểm tra thông tin, thiết lập trường và tài khoản nhân viên đầu tiên, rồi gửi email để bắt đầu. Không cần tài khoản.",
  },
  homeTitle: "Trường của bạn chưa dùng LearnAble?",
  homeBody: "Đăng ký cho trường, đội ngũ LearnAble sẽ cùng bạn thiết lập.",
  homeLink: "Đăng ký cho trường",
  sectionTitle: "Đăng ký sử dụng cho trường",
  sectionIntro:
    "Cho chúng tôi biết về trường và các sinh viên trường đang hỗ trợ. Đội ngũ LearnAble sẽ kiểm tra thông tin rồi gửi email để thiết lập hệ thống cho trường. Không cần tài khoản.",
  formTitle: "Yêu cầu đăng ký trường đại học",
  formIntro:
    "Chia sẻ thông tin trường và người liên hệ để chúng tôi hỗ trợ bạn bắt đầu.",
  nextTitle: "Các bước tiếp theo",
  nextSteps: [
    {
      title: "Chia sẻ nhu cầu",
      body: "Giới thiệu về trường và những sinh viên bạn hỗ trợ.",
    },
    {
      title: "Xem xét yêu cầu",
      body: "Đội ngũ LearnAble kiểm tra thông tin và liên hệ qua email.",
    },
    {
      title: "Cùng chuẩn bị",
      body: "Chúng tôi hỗ trợ thiết lập trường và tài khoản nhân viên đầu tiên.",
    },
  ],
  privacyTitle: "Bắt đầu cuộc trao đổi",
  privacyBody:
    "Không cần tài khoản. Thông tin liên hệ được dùng để trao đổi về yêu cầu đăng ký này.",
  groupHints: {
    university: "Thông tin nhận diện và website chính thức của trường.",
    contact: "Chúng tôi nên liên hệ với ai về yêu cầu này?",
    needs: "Giúp chúng tôi hiểu cách trường dự kiến sử dụng LearnAble.",
  },
  requiredNote: "Các ô có ghi bắt buộc phải được điền.",
  required: "bắt buộc",
  optional: "không bắt buộc",
  groups: {
    university: "Thông tin trường",
    contact: "Người liên hệ",
    needs: "Nhu cầu sử dụng",
  },
  fields: {
    universityName: "Tên trường",
    universityCode: "Mã trường hoặc tên viết tắt",
    universityCodeHint:
      "Ví dụ FPTU. Mã này dùng để nhận diện trường trong LearnAble.",
    address: "Địa chỉ",
    website: "Website",
    websiteHint: "Ví dụ https://truong.edu.vn",
    contactName: "Họ và tên",
    contactPosition: "Chức vụ hoặc phòng ban",
    contactEmail: "Email",
    contactEmailHint: "Đội ngũ LearnAble sẽ phản hồi qua địa chỉ này.",
    contactPhone: "Số điện thoại",
    contactPhoneHint: "Số Việt Nam gồm 10 chữ số, ví dụ 0912345678.",
    expectedStudents: "Số sinh viên khiếm thị dự kiến",
    subjects: "Các môn học dự kiến dùng LearnAble",
    subjectsHint: "Ví dụ Nhập môn lập trình, Tiếng Anh 1.",
    notes: "Ghi chú thêm",
    notesHint: "Tối đa 1000 ký tự.",
    consent:
      "Tôi đồng ý để LearnAble dùng các thông tin này để liên hệ với tôi về yêu cầu này.",
  },
  errors: {
    universityName: "Nhập tên trường.",
    universityNameLong: "Tên trường tối đa 250 ký tự.",
    universityCode: "Nhập mã trường hoặc tên viết tắt.",
    universityCodeFormat:
      "Dùng từ 2 đến 20 chữ cái, chữ số, dấu chấm, gạch ngang hoặc gạch dưới, không có khoảng trắng.",
    address: "Nhập địa chỉ của trường.",
    website:
      "Nhập địa chỉ web đầy đủ bắt đầu bằng http:// hoặc https://, hoặc để trống.",
    contactName: "Nhập họ và tên người liên hệ.",
    contactNameLong: "Họ tên tối đa 150 ký tự.",
    contactPosition: "Nhập chức vụ hoặc phòng ban của người liên hệ.",
    contactEmail: "Nhập email theo dạng ten@example.com.",
    contactPhone: "Nhập số điện thoại Việt Nam gồm 10 chữ số, bắt đầu bằng 0.",
    expectedStudents: "Nhập một số nguyên lớn hơn 0.",
    notes: "Ghi chú tối đa 1000 ký tự.",
    consent: "Đánh dấu ô đồng ý trước khi gửi yêu cầu.",
    summary: (count: number) => `Có ${count} ô cần sửa.`,
  },
  submit: "Gửi yêu cầu đăng ký",
  submitting: "Đang gửi…",
  failTitle: "Chưa gửi được yêu cầu",
  tooMany:
    "Kết nối này đã gửi quá nhiều yêu cầu. Hãy đợi một giờ rồi thử lại, hoặc gửi email cho đội ngũ LearnAble.",
  failed: "LearnAble chưa nhận được yêu cầu. Hãy kiểm tra kết nối rồi thử lại.",
  successTitle: "Đã gửi yêu cầu",
  successBody: (email: string) =>
    `Cảm ơn bạn. Đội ngũ LearnAble sẽ xem xét yêu cầu và phản hồi qua ${email}. Hiện tại bạn không cần làm gì thêm.`,
  successReference: "Mã yêu cầu",
  another: "Gửi yêu cầu khác",
};

export const universityRequest = localized(en, vi);

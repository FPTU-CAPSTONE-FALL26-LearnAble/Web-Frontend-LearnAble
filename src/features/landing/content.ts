import { localized } from "@/shared/strings/catalog";

/**
 * Copy for the public site, in English and Vietnamese (see the localized
 * exports at the end). It describes the barriers LearnAble is designed
 * around and how the product responds. It deliberately carries no figures:
 * the page states no number it cannot source.
 */

const enPublicPages = [
  { to: "/", label: "Home", end: true },
  { to: "/challenges", label: "The challenge" },
  { to: "/solution", label: "Our solution" },
  { to: "/how-it-works", label: "How it works" },
  { to: "/accessibility", label: "Accessibility" },
  { to: "/register-university", label: "For universities" },
  { to: "/download", label: "Download" },
] as const;


const enSite = {
  name: "LearnAble",
  tagline: "Accessible learning and assessment for visually impaired university students.",
  signIn: "Sign in",
  homeLabel: "LearnAble home",
  navLabel: "Site pages",
  next: "Next",
  titleSuffix: " — LearnAble",
  /** Said on arriving at a page, so the number names the key that opens it. */
  pageArrival: "Page {key}: {label}",
};

const enHome = {
  title: "Home",
  eyebrow: "For visually impaired university students",
  heading: "Study, practise and take exams on your own terms.",
  intro:
    "LearnAble is a university platform built for students who use screen readers, audio, large text or high contrast. Lecturers prepare accessible questions and materials; examiners plan exams with each student's needs in mind; students learn, practise and sit exams independently.",
  imageAlt:
    "A visually impaired university learner using LearnAble with headphones, a laptop and Braille materials",
  primary: "Sign in to LearnAble",
  exploreTitle: "Find out more",
  exploreIntro: "Each page covers one question. Read them in order, or go straight to the one you need.",
  explore: [
    {
      to: "/challenges",
      title: "The challenge",
      body: "The barriers visually impaired students still meet in course materials, practice and exams.",
    },
    {
      to: "/solution",
      title: "Our solution",
      body: "How LearnAble answers each of those barriers, one by one.",
    },
    {
      to: "/how-it-works",
      title: "How it works",
      body: "What students, lecturers, examiners and university staff each do in LearnAble.",
    },
    {
      to: "/accessibility",
      title: "Accessibility",
      body: "How the platform is built for keyboard, screen reader and low-vision use, and how to adjust it now.",
    },
  ],
  studentTitle: "Already a student here?",
  studentBody:
    "Sign in with the account your university gave you. Your text size and colour theme follow you to every page and to the LearnAble desktop app.",
};

const enChallenges = {
  title: "The challenge",
  eyebrow: "The challenge",
  heading: "Getting into university is only the first barrier.",
  intro:
    "A visually impaired student can be admitted, enrolled and welcome in class, and still be shut out by the tools the course runs on. These are the barriers LearnAble is designed around.",
  imageAlt: "A university classroom where a visually impaired student studies alongside classmates",
  items: [
    {
      title: "Course materials that cannot be read",
      what: "Slides are shared as pictures, readings as scanned PDFs, and diagrams with no description.",
      effect: "A screen reader finds nothing to read. The student waits for someone to convert the material, often after the class has moved on.",
    },
    {
      title: "Exams that depend on another person",
      what: "Without an accessible exam system, a helper reads each question aloud and writes down the student's answers.",
      effect: "The student loses privacy and independence, and the result can depend on how the helper reads and records.",
    },
    {
      title: "Practice that is out of reach",
      what: "Online quizzes rely on drag-and-drop, unlabelled buttons and layouts that only make sense by sight.",
      effect: "The student practises less before an exam than classmates do, and meets the exam format for the first time on exam day.",
    },
    {
      title: "Every tool works differently",
      what: "Each course and each office uses its own system, with its own layout and its own keys.",
      effect: "The student has to relearn how to move around every time, which costs time and attention that should go to the subject.",
    },
    {
      title: "Lecturers without the time or tools",
      what: "Making an audio version or an accessible copy of a question set is manual work, done for one student, often at the last minute.",
      effect: "Good intentions do not scale, and accessible versions arrive late or not at all.",
    },
    {
      title: "Accommodations arranged by hand",
      what: "Extra time, a separate room or a screen reader are agreed by email and tracked in spreadsheets.",
      effect: "One missed message on exam day can mean a student sits an exam without the support they were promised.",
    },
  ],
  whatLabel: "What happens",
  effectLabel: "What it means for the student",
  nextTitle: "See how LearnAble responds",
};

const enSolution = {
  title: "Our solution",
  eyebrow: "Our solution",
  heading: "One platform that answers each barrier.",
  intro:
    "LearnAble does not add a separate, special system next to the real one. It makes the university's own learning and exam process work with screen readers, audio, keyboard and large text, for every role involved.",
  barrierLabel: "The barrier",
  answerLabel: "What LearnAble does",
  items: [
    {
      barrier: "Course materials that cannot be read",
      answer:
        "Lecturers publish materials in one place and can attach audio generated from the text. Students open them with a screen reader or keyboard, at the text size and colours they chose.",
    },
    {
      barrier: "Exams that depend on another person",
      answer:
        "Students sit exams in the LearnAble desktop app. Questions can be read aloud, every answer is given from the keyboard, and work is saved as the student goes, so no helper has to read or write for them.",
    },
    {
      barrier: "Practice that is out of reach",
      answer:
        "Practice sessions use the same player as real exams: the same layout, the same keys, the same way of moving between questions. Every practice is also a rehearsal for exam day, and the Progress page shows how each one went.",
    },
    {
      barrier: "Every tool works differently",
      answer:
        "Practice, exams, results, schedules and notifications share one consistent interface. A student's text size and colour theme are saved to their account and follow them on the web and on the desktop app.",
    },
    {
      barrier: "Lecturers without the time or tools",
      answer:
        "Lecturers build a question bank once and reuse it for practice and exams. Audio is generated from the question text instead of being recorded by hand for each student.",
    },
    {
      barrier: "Accommodations arranged by hand",
      answer:
        "Examiners record each candidate's accommodations with the exam itself, plan rooms and schedules around them, and follow every room live on exam day.",
    },
  ],
  limitsTitle: "What LearnAble does not replace",
  limitsBody:
    "LearnAble supports a university's disability services, lecturers and exam staff; it does not replace them. People still decide which accommodations a student needs. The platform makes sure those decisions reach the classroom and the exam room.",
  nextTitle: "See who does what",
};

const enHowItWorks = {
  title: "How it works",
  eyebrow: "How it works",
  heading: "Every role works from the same information.",
  intro:
    "Each person sees a workspace built for their job. Behind it, preparation, exams and results stay connected, so nothing has to be copied from one system to another.",
  imageAlt: "A visually impaired student taking an accessible exam on a laptop with headphones",
  flowTitle: "From preparation to results",
  flow: [
    { title: "Prepare", body: "Lecturers write questions, prepare and seal exam papers, and publish materials with audio." },
    { title: "Plan", body: "Examiners plan schedules, rooms and candidate lists around each student's accommodations." },
    { title: "Take part", body: "Students practise, then sit their exams independently in the desktop app." },
    { title: "Review", body: "Results are graded and released, and students follow their progress over time." },
  ],
  rolesTitle: "What each role does",
  roles: [
    {
      title: "Students",
      items: [
        "Practise with the same player used in exams",
        "Sit exams with questions read aloud and keyboard answers",
        "See schedules, results and notifications in one place",
        "Keep their own text size and colour theme everywhere",
      ],
    },
    {
      title: "Lecturers",
      items: [
        "Build and reuse question banks for practice and exams",
        "Publish course materials with generated audio",
        "Prepare and seal exam papers",
        "Open practice sessions for their classes",
        "Grade answers that need a person to mark them",
      ],
    },
    {
      title: "Examiners",
      items: [
        "Receive sealed exam papers for each exam",
        "Plan schedules, rooms and candidate lists",
        "Record accommodations for each candidate",
        "Monitor rooms live and release results",
      ],
    },
    {
      title: "University staff",
      items: [
        "Manage accounts, departments, subjects and rooms",
        "Set the default exam policy",
        "Configure voice, shortcuts and gestures for the whole university",
      ],
    },
  ],
  nextTitle: "Read about accessibility",
};

const enAccessibility = {
  title: "Accessibility",
  eyebrow: "Accessibility",
  heading: "Built to be used without sight, and with low vision.",
  intro:
    "Accessibility is not a mode you switch on in LearnAble. These rules apply to every page, for every role.",
  principlesTitle: "What we design for",
  principles: [
    {
      title: "Keyboard first",
      body: "Every action can be done from the keyboard, in a logical order, with a focus outline you can always see.",
    },
    {
      title: "Screen readers",
      body: "Pages use real headings, labels and landmarks, and changes such as a saved answer are announced in words.",
    },
    {
      title: "Large text",
      body: "Text can be enlarged to twice its size without the layout breaking or content being cut off.",
    },
    {
      title: "Colour themes",
      body: "Four colour themes, including yellow on black and pure black on white, can be chosen from any page.",
    },
    {
      title: "Never colour alone",
      body: "A state such as passed, saved or flagged is always written in words or shown with an icon, not by colour only.",
    },
    {
      title: "Large targets",
      body: "Buttons and links are big enough to hit easily, and errors are explained in plain text next to the field.",
    },
  ],
  tryTitle: "Adjust this site now",
  tryBody:
    "Change the text size and colours here or from the Accessibility button at the top of every page. If you are not signed in, your choice is kept in this browser. Once you sign in as a student, it is saved to your account.",
  saveFailed: "Your choice is shown here but could not be saved to your account. Try again.",
  feedbackTitle: "Found a barrier?",
  feedbackBody:
    "If part of LearnAble does not work with your assistive technology, tell your university's LearnAble contact or your lecturer, so the project team can fix it.",
};

export const publicPages = localized(enPublicPages, [
  { to: "/", label: "Trang chủ", end: true },
  { to: "/challenges", label: "Thách thức" },
  { to: "/solution", label: "Giải pháp" },
  { to: "/how-it-works", label: "Cách hoạt động" },
  { to: "/accessibility", label: "Trợ năng" },
  { to: "/register-university", label: "Dành cho trường" },
  { to: "/download", label: "Tải ứng dụng" },
]);

export const site = localized(enSite, {
  name: "LearnAble",
  tagline: "Học tập và thi cử dễ tiếp cận cho sinh viên đại học khiếm thị.",
  signIn: "Đăng nhập",
  homeLabel: "Trang chủ LearnAble",
  navLabel: "Các trang",
  next: "Tiếp theo",
  titleSuffix: " — LearnAble",
  pageArrival: "Trang {key}: {label}",
});

/** The bottom key bar: one number per page, in menu order, and 0 to sign in. */
export const publicKeyActions = () => [
  ...publicPages.map((page, index) => ({ shortcut: String(index + 1), label: page.label, to: page.to })),
  { shortcut: "0", label: site.signIn, to: "/student/login" },
];

export const home = localized(enHome, {
  title: "Trang chủ",
  eyebrow: "Dành cho sinh viên đại học khiếm thị",
  heading: "Học, luyện tập và thi theo cách của riêng bạn.",
  intro:
    "LearnAble là nền tảng của trường đại học, được xây dựng cho sinh viên dùng trình đọc màn hình, âm thanh, chữ lớn hoặc màu tương phản cao. Giảng viên chuẩn bị câu hỏi và tài liệu dễ tiếp cận; cán bộ khảo thí lên kế hoạch thi theo nhu cầu của từng sinh viên; sinh viên tự học, tự luyện tập và tự làm bài thi.",
  imageAlt: "Một sinh viên khiếm thị dùng LearnAble với tai nghe, máy tính xách tay và tài liệu chữ nổi",
  primary: "Đăng nhập LearnAble",
  exploreTitle: "Tìm hiểu thêm",
  exploreIntro: "Mỗi trang trả lời một câu hỏi. Đọc lần lượt, hoặc đi thẳng tới trang bạn cần.",
  explore: [
    { to: "/challenges", title: "Thách thức", body: "Những rào cản sinh viên khiếm thị vẫn gặp trong tài liệu, luyện tập và thi cử." },
    { to: "/solution", title: "Giải pháp", body: "LearnAble giải quyết từng rào cản đó như thế nào." },
    { to: "/how-it-works", title: "Cách hoạt động", body: "Sinh viên, giảng viên, cán bộ khảo thí và nhân viên trường làm gì trong LearnAble." },
    { to: "/accessibility", title: "Trợ năng", body: "Nền tảng được xây dựng cho bàn phím, trình đọc màn hình và người nhìn kém như thế nào, và cách điều chỉnh ngay." },
  ],
  studentTitle: "Bạn đã là sinh viên ở đây?",
  studentBody:
    "Đăng nhập bằng tài khoản trường đã cấp. Cỡ chữ và màu giao diện của bạn được dùng trên mọi trang và trên ứng dụng LearnAble cho máy tính.",
});

export const challenges = localized(enChallenges, {
  title: "Thách thức",
  eyebrow: "Thách thức",
  heading: "Vào được đại học mới chỉ là rào cản đầu tiên.",
  intro:
    "Một sinh viên khiếm thị có thể trúng tuyển, nhập học và được chào đón trong lớp, nhưng vẫn bị gạt ra ngoài bởi chính các công cụ môn học đang dùng. Đây là những rào cản LearnAble được thiết kế để giải quyết.",
  imageAlt: "Một lớp học đại học, nơi sinh viên khiếm thị học cùng các bạn",
  items: [
    {
      title: "Tài liệu môn học không đọc được",
      what: "Slide được chia sẻ dưới dạng hình ảnh, bài đọc là PDF scan, sơ đồ không có mô tả.",
      effect: "Trình đọc màn hình không tìm thấy gì để đọc. Sinh viên phải chờ người khác chuyển đổi tài liệu, thường là khi lớp đã học sang bài khác.",
    },
    {
      title: "Bài thi phụ thuộc vào người khác",
      what: "Khi không có hệ thống thi dễ tiếp cận, một người hỗ trợ đọc to từng câu hỏi và ghi lại câu trả lời của sinh viên.",
      effect: "Sinh viên mất sự riêng tư và tự chủ, và kết quả có thể phụ thuộc vào cách người hỗ trợ đọc và ghi.",
    },
    {
      title: "Không tiếp cận được bài luyện tập",
      what: "Bài kiểm tra trực tuyến dùng kéo thả, nút không có nhãn và bố cục chỉ hiểu được bằng mắt.",
      effect: "Sinh viên luyện tập ít hơn các bạn trước kỳ thi, và lần đầu gặp dạng đề là vào ngày thi.",
    },
    {
      title: "Mỗi công cụ một kiểu",
      what: "Mỗi môn học và mỗi phòng ban dùng một hệ thống riêng, với bố cục và phím tắt riêng.",
      effect: "Sinh viên phải học lại cách di chuyển mỗi lần, tốn thời gian và sự chú ý đáng lẽ dành cho môn học.",
    },
    {
      title: "Giảng viên thiếu thời gian và công cụ",
      what: "Làm bản âm thanh hoặc bản dễ tiếp cận của một bộ câu hỏi là việc thủ công, làm riêng cho một sinh viên, thường vào phút chót.",
      effect: "Thiện chí không thể nhân rộng, và bản dễ tiếp cận đến muộn hoặc không bao giờ đến.",
    },
    {
      title: "Hỗ trợ đặc biệt sắp xếp thủ công",
      what: "Thêm giờ, phòng thi riêng hay trình đọc màn hình được thoả thuận qua email và theo dõi bằng bảng tính.",
      effect: "Chỉ một tin nhắn bị sót vào ngày thi cũng có thể khiến sinh viên làm bài mà không có hỗ trợ đã được hứa.",
    },
  ],
  whatLabel: "Chuyện gì xảy ra",
  effectLabel: "Điều đó có nghĩa gì với sinh viên",
  nextTitle: "Xem LearnAble giải quyết thế nào",
});

export const solution = localized(enSolution, {
  title: "Giải pháp",
  eyebrow: "Giải pháp",
  heading: "Một nền tảng giải quyết từng rào cản.",
  intro:
    "LearnAble không thêm một hệ thống riêng, đặc biệt bên cạnh hệ thống thật. Nó giúp chính quy trình học và thi của trường dùng được với trình đọc màn hình, âm thanh, bàn phím và chữ lớn, cho mọi vai trò liên quan.",
  barrierLabel: "Rào cản",
  answerLabel: "LearnAble làm gì",
  items: [
    {
      barrier: "Tài liệu môn học không đọc được",
      answer:
        "Giảng viên đăng tài liệu ở một nơi và có thể đính kèm âm thanh tạo từ văn bản. Sinh viên mở tài liệu bằng trình đọc màn hình hoặc bàn phím, với cỡ chữ và màu sắc đã chọn.",
    },
    {
      barrier: "Bài thi phụ thuộc vào người khác",
      answer:
        "Sinh viên làm bài thi trên ứng dụng LearnAble cho máy tính. Câu hỏi có thể được đọc to, mọi câu trả lời đều nhập từ bàn phím, và bài làm được lưu liên tục, nên không cần ai đọc hay viết thay.",
    },
    {
      barrier: "Không tiếp cận được bài luyện tập",
      answer:
        "Buổi luyện tập dùng cùng giao diện làm bài như khi thi thật: cùng bố cục, cùng phím, cùng cách chuyển câu. Mỗi lần luyện tập cũng là một lần tập dượt cho ngày thi, và trang Tiến độ cho thấy kết quả từng lần.",
    },
    {
      barrier: "Mỗi công cụ một kiểu",
      answer:
        "Luyện tập, thi, kết quả, lịch thi và thông báo dùng chung một giao diện nhất quán. Cỡ chữ và màu giao diện của sinh viên được lưu theo tài khoản, dùng cả trên web và ứng dụng máy tính.",
    },
    {
      barrier: "Giảng viên thiếu thời gian và công cụ",
      answer:
        "Giảng viên xây dựng ngân hàng câu hỏi một lần và dùng lại cho luyện tập và thi. Âm thanh được tạo từ nội dung câu hỏi thay vì phải ghi âm thủ công cho từng sinh viên.",
    },
    {
      barrier: "Hỗ trợ đặc biệt sắp xếp thủ công",
      answer:
        "Cán bộ khảo thí ghi lại hỗ trợ của từng thí sinh ngay trong kỳ thi, sắp xếp phòng và lịch thi theo đó, và theo dõi trực tiếp từng phòng vào ngày thi.",
    },
  ],
  limitsTitle: "Những gì LearnAble không thay thế",
  limitsBody:
    "LearnAble hỗ trợ bộ phận hỗ trợ người khuyết tật, giảng viên và cán bộ khảo thí của trường; không thay thế họ. Con người vẫn quyết định sinh viên cần hỗ trợ gì. Nền tảng đảm bảo các quyết định đó tới được lớp học và phòng thi.",
  nextTitle: "Xem ai làm gì",
});

export const howItWorks = localized(enHowItWorks, {
  title: "Cách hoạt động",
  eyebrow: "Cách hoạt động",
  heading: "Mọi vai trò làm việc trên cùng một nguồn thông tin.",
  intro:
    "Mỗi người thấy một không gian làm việc dành cho công việc của mình. Phía sau, việc chuẩn bị, thi cử và kết quả luôn liên kết với nhau, nên không phải chép từ hệ thống này sang hệ thống khác.",
  imageAlt: "Một sinh viên khiếm thị làm bài thi dễ tiếp cận trên máy tính xách tay với tai nghe",
  flowTitle: "Từ chuẩn bị đến kết quả",
  flow: [
    { title: "Chuẩn bị", body: "Giảng viên soạn câu hỏi, chuẩn bị và niêm phong đề thi, đăng tài liệu kèm âm thanh." },
    { title: "Lên kế hoạch", body: "Cán bộ khảo thí sắp xếp lịch thi, phòng thi và danh sách thí sinh theo hỗ trợ của từng sinh viên." },
    { title: "Tham gia", body: "Sinh viên luyện tập, rồi tự làm bài thi trên ứng dụng máy tính." },
    { title: "Xem lại", body: "Bài thi được chấm và công bố, sinh viên theo dõi tiến độ của mình theo thời gian." },
  ],
  rolesTitle: "Mỗi vai trò làm gì",
  roles: [
    {
      title: "Sinh viên",
      items: [
        "Luyện tập với cùng giao diện làm bài như khi thi",
        "Làm bài thi với câu hỏi được đọc to và trả lời bằng bàn phím",
        "Xem lịch thi, kết quả và thông báo ở một nơi",
        "Giữ cỡ chữ và màu giao diện riêng ở mọi nơi",
      ],
    },
    {
      title: "Giảng viên",
      items: [
        "Xây dựng và dùng lại ngân hàng câu hỏi cho luyện tập và thi",
        "Đăng tài liệu môn học kèm âm thanh tạo tự động",
        "Chuẩn bị và niêm phong đề thi",
        "Mở buổi luyện tập cho lớp của mình",
        "Chấm các câu trả lời cần người chấm",
      ],
    },
    {
      title: "Cán bộ khảo thí",
      items: [
        "Nhận đề thi đã niêm phong cho từng kỳ thi",
        "Sắp xếp lịch thi, phòng thi và danh sách thí sinh",
        "Ghi lại hỗ trợ cho từng thí sinh",
        "Theo dõi phòng thi trực tiếp và công bố kết quả",
      ],
    },
    {
      title: "Nhân viên trường",
      items: [
        "Quản lý tài khoản, khoa, môn học và phòng",
        "Đặt quy định thi mặc định",
        "Cấu hình giọng đọc, phím tắt và cử chỉ cho toàn trường",
      ],
    },
  ],
  nextTitle: "Đọc về trợ năng",
});

export const accessibility = localized(enAccessibility, {
  title: "Trợ năng",
  eyebrow: "Trợ năng",
  heading: "Dùng được khi không nhìn thấy, và khi nhìn kém.",
  intro: "Trợ năng không phải một chế độ phải bật trong LearnAble. Các nguyên tắc này áp dụng cho mọi trang, mọi vai trò.",
  principlesTitle: "Chúng tôi thiết kế cho điều gì",
  principles: [
    { title: "Bàn phím trước tiên", body: "Mọi thao tác đều làm được bằng bàn phím, theo thứ tự hợp lý, với viền chọn luôn nhìn thấy được." },
    { title: "Trình đọc màn hình", body: "Các trang dùng tiêu đề, nhãn và vùng điều hướng thật, và các thay đổi như câu trả lời đã lưu được thông báo bằng lời." },
    { title: "Chữ lớn", body: "Chữ có thể phóng to gấp đôi mà bố cục không vỡ và nội dung không bị cắt." },
    { title: "Màu giao diện", body: "Bốn màu giao diện, gồm vàng trên đen và đen tuyền trên trắng, chọn được từ mọi trang." },
    { title: "Không chỉ dựa vào màu", body: "Trạng thái như đạt, đã lưu hay đã đánh dấu luôn được viết bằng chữ hoặc có biểu tượng, không chỉ bằng màu." },
    { title: "Vùng bấm lớn", body: "Nút và liên kết đủ lớn để bấm dễ dàng, và lỗi được giải thích bằng chữ ngay cạnh ô nhập." },
  ],
  tryTitle: "Điều chỉnh trang này ngay",
  tryBody:
    "Đổi cỡ chữ và màu sắc tại đây hoặc từ nút Trợ năng ở đầu mỗi trang. Nếu bạn chưa đăng nhập, lựa chọn được giữ trên trình duyệt này. Khi đăng nhập với tư cách sinh viên, lựa chọn được lưu vào tài khoản.",
  saveFailed: "Lựa chọn của bạn đang hiển thị nhưng chưa lưu được vào tài khoản. Hãy thử lại.",
  feedbackTitle: "Gặp rào cản?",
  feedbackBody:
    "Nếu một phần của LearnAble không dùng được với công nghệ hỗ trợ của bạn, hãy báo cho đầu mối LearnAble của trường hoặc giảng viên, để nhóm dự án sửa.",
});

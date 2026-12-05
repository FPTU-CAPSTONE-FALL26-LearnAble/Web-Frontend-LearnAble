/** English copy of the Staff exam type workspace. */
export const examTypeStrings = {
  documentTitle: "Exam Types · LearnAble Staff",
  title: "Exam Types",
  description:
    "Exam types such as midterm, final or practical label every exam. Lecturers and examiners can choose only active types.",
  newButton: "New exam type",
  summaryLabel: "Exam type summary",
  total: "Total exam types",
  totalDetail: "Active and inactive",
  active: "Active",
  activeDetail: "Offered when exams are created",
  inactive: "Inactive",
  inactiveDetail: "Kept on existing exams, hidden from new ones",
  searchLabel: "Search exam types",
  searchPlaceholder: "Search by code or name",
  statusFilter: "Status",
  allStatuses: "All statuses",
  heading: "All exam types",
  noun: "exam types",
  tableLabel: "Exam types table",
  columns: {
    code: "Code",
    name: "Name",
    description: "Description",
    status: "Status",
    actions: "Actions",
  },
  noDescription: "No description",
  emptyTitle: "No exam types match your filters.",
  emptyHint: "Try another search, or create the first exam type.",
  edit: "Edit",
  enable: "Enable",
  disable: "Disable",
  delete: "Delete",
  rowAction: (action: string, code: string) => `${action} ${code}`,
  form: {
    createTitle: "New exam type",
    editTitle: "Edit exam type",
    createDescription:
      "Use a short, unique code such as MIDTERM. A new exam type is active unless you clear Active.",
    editDescription: (code: string) =>
      `Update ${code}. Exams that already use this type keep it.`,
    createSubmit: "Create exam type",
    editSubmit: "Save changes",
    code: "Code",
    name: "Name",
    descriptionField: "Description (optional)",
    activeField: "Active",
    activeHint: "Active exam types can be chosen for new exams.",
  },
  errors: {
    codeRequired: "Code is required.",
    codeFormat:
      "Code can use only letters, numbers, hyphens and underscores, up to 50 characters.",
    codeTaken: "Another exam type already uses this code.",
    nameRequired: "Name is required.",
    nameLength: "Name must be 200 characters or fewer.",
  },
  confirm: {
    enableTitle: "Enable exam type?",
    disableTitle: "Disable exam type?",
    enableDescription: (name: string) =>
      `${name} becomes available when lecturers and examiners create exams.`,
    disableDescription: (name: string) =>
      `${name} will no longer be offered for new exams. Existing exams keep it.`,
    deleteTitle: "Delete exam type?",
    deleteDescription: (name: string) =>
      `${name} will be removed. The server refuses this if any exam still uses it; disable it instead in that case.`,
    pendingSave: "Saving…",
    pendingDelete: "Deleting…",
  },
  actions: {
    create: "Create exam type",
    update: "Update exam type",
    toggle: "Change exam type status",
    remove: "Delete exam type",
  },
} as const;

export const staffNavigationStrings = {
  semesters: "Semesters",
  examTypes: "Exam Types",
} as const;

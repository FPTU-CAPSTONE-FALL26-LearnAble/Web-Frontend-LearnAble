import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { vi, expect, it } from "vitest";
import { AccountImportsRoute } from "./AccountImportsRoute";

const workbook = vi.hoisted(() => ({ splitAccountWorkbook: vi.fn(), createCombinedAccountTemplate: vi.fn(), withoutRows: vi.fn() }));
vi.mock("../accountImportWorkbook", async (original) => ({ ...(await original<typeof import("../accountImportWorkbook")>()), ...workbook }));
const api = vi.hoisted(() => ({ getAccountImportPhoto: vi.fn(), MAX_PHOTOS_ZIP_BYTES: 50 * 1024 * 1024, previewAccountImport: vi.fn(), getAccountImport: vi.fn(), commitAccountImport: vi.fn(), getAccountImportTemplate: vi.fn() }));
vi.mock("@/api/accountImports", () => ({ ...api, getAccountImportResult: vi.fn(), downloadAccountImportCredentials: vi.fn() }));

it("previews a Staff workbook and confirms only an error-free batch", async () => {
  const user = userEvent.setup();
  const batch = { batchId: "batch-1", role: "Student", status: "Preview", revision: "rev-1", totalRows: 1, errorRows: 0,
    expiresAt: "2026-11-22T00:00:00Z", credentialsAvailable: false, rows: [{ rowNumber: 2, status: "Preview", values: { UserCode: "SE123" }, errors: [] }] };
  api.previewAccountImport.mockResolvedValue(batch);
  api.getAccountImport.mockResolvedValue(batch);
  api.commitAccountImport.mockResolvedValue({ ...batch, status: "Queued" });
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AccountImportsRoute /></QueryClientProvider>);
  await user.upload(screen.getByLabelText("Completed Excel file"), new File(["xlsx"], "students.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  await user.click(screen.getByRole("button", { name: "Preview import" }));
  expect(await screen.findByText("SE123")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Create accounts" }));
  await waitFor(() => expect(api.commitAccountImport).toHaveBeenCalledWith(expect.objectContaining({ revision: "rev-1" }), expect.any(String)));
});

it("imports only Staff for the chosen university when an Admin uses it", async () => {
  const user = userEvent.setup();
  api.previewAccountImport.mockResolvedValue({ batchId: "batch-2", role: "Staff", status: "Preview", revision: "rev-2", totalRows: 0, errorRows: 0,
    expiresAt: "2026-11-22T00:00:00Z", credentialsAvailable: false, rows: [] });
  api.getAccountImport.mockResolvedValue({ batchId: "batch-2", role: "Staff", status: "Preview", revision: "rev-2", totalRows: 0, errorRows: 0,
    expiresAt: "2026-11-22T00:00:00Z", credentialsAvailable: false, rows: [] });
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <AccountImportsRoute roles={["Staff"]} title="Import staff accounts" universitySlot={({ value, onChange }) => (
      <label>University<select value={value} onChange={(event) => onChange(event.target.value)}><option value="">Select</option><option value="uni-hust">HUST</option></select></label>
    )} />
  </QueryClientProvider>);
  expect(screen.queryByLabelText("Account role")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Staff template" })).toBeDisabled();
  expect(screen.getByText(/Download the Staff template/)).toBeInTheDocument();
  await user.upload(screen.getByLabelText("Completed Excel file"), new File(["xlsx"], "staff.xlsx"));
  expect(screen.getByRole("button", { name: "Preview import" })).toBeDisabled();
  await user.selectOptions(screen.getByLabelText("University"), "uni-hust");
  await user.click(screen.getByRole("button", { name: "Staff template" }));
  await waitFor(() => expect(api.getAccountImportTemplate).toHaveBeenCalledWith("Staff", "uni-hust"));
  await user.click(screen.getByRole("button", { name: "Preview import" }));
  await waitFor(() => expect(api.previewAccountImport).toHaveBeenCalledWith("Staff", expect.any(File), "uni-hust", null));
});

it("previews every role from one workbook as separate batches", async () => {
  const user = userEvent.setup();
  const batch = (batchId: string, role: string, code: string) => ({ batchId, role, status: "Preview", revision: `rev-${batchId}`, totalRows: 1, errorRows: 0,
    expiresAt: "2026-11-22T00:00:00Z", credentialsAvailable: false, rows: [{ rowNumber: 2, status: "Preview", values: { UserCode: code }, errors: [] }] });
  const students = new File(["s"], "Students.xlsx");
  const lecturers = new File(["l"], "Lecturers.xlsx");
  const examiners = new File(["e"], "Examiners.xlsx");
  workbook.splitAccountWorkbook.mockResolvedValue([
    { role: "Student", sheet: "Students", rowCount: 1, file: students },
    { role: "Lecturer", sheet: "Lecturers", rowCount: 1, file: lecturers },
    { role: "Examiner", sheet: "Examiners", rowCount: 1, file: examiners },
  ]);
  api.previewAccountImport.mockReset().mockImplementation(async (role: string) => {
    if (role === "Lecturer") throw new Error("Use the exact template headers in row 1.");
    return role === "Student" ? batch("b-s", role, "SE123") : batch("b-e", role, "EX900");
  });
  api.getAccountImport.mockReset().mockImplementation(async (id: string) => (id === "b-s" ? batch("b-s", "Student", "SE123") : batch("b-e", "Examiner", "EX900")));
  api.commitAccountImport.mockReset().mockResolvedValue(batch("b-e", "Examiner", "EX900"));
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AccountImportsRoute /></QueryClientProvider>);
  await user.selectOptions(screen.getByLabelText("Account role"), "All roles (one workbook)");
  const file = new File(["xlsx"], "everyone.xlsx");
  await user.upload(screen.getByLabelText("Completed Excel file"), file);
  await user.click(screen.getByRole("button", { name: "Preview import" }));
  expect(await screen.findByText("SE123")).toBeInTheDocument();
  expect(await screen.findByText("EX900")).toBeInTheDocument();
  expect(workbook.splitAccountWorkbook).toHaveBeenCalledWith(file);
  expect(api.previewAccountImport.mock.calls).toEqual([["Student", students, undefined, null], ["Lecturer", lecturers, undefined, null], ["Examiner", examiners, undefined, null]]);
  expect(screen.getByRole("alert")).toHaveTextContent("Lecturers:");
  expect(screen.getByText("Students, Examiners checked. Review and confirm each role below.")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Create examiners accounts" }));
  await waitFor(() => expect(api.commitAccountImport).toHaveBeenCalledWith(expect.objectContaining({ batchId: "b-e" }), expect.any(String)));
  expect(api.commitAccountImport).toHaveBeenCalledTimes(1);
});

it("sends the photos ZIP with a Student import and shows each row's photo", async () => {
  const user = userEvent.setup();
  const batch = { batchId: "batch-p", role: "Student", status: "Preview", revision: "rev-p", totalRows: 2, errorRows: 0,
    expiresAt: "2026-11-22T00:00:00Z", credentialsAvailable: false, rows: [
      { rowNumber: 2, status: "Preview", values: { UserCode: "SE123" }, errors: [], photoStatus: "Ready" },
      { rowNumber: 3, status: "Preview", values: { UserCode: "SE124" }, errors: [], photoStatus: "Missing" },
    ] };
  api.previewAccountImport.mockResolvedValue(batch);
  api.getAccountImport.mockResolvedValue(batch);
  api.getAccountImportPhoto.mockResolvedValue({ url: "https://files.test/se123.png" });
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AccountImportsRoute /></QueryClientProvider>);
  const zip = new File(["zip"], "photos.zip", { type: "application/zip" });
  await user.upload(screen.getByLabelText("Completed Excel file"), new File(["xlsx"], "students.xlsx"));
  await user.upload(screen.getByLabelText("Student photos (.zip, optional)"), zip);
  await user.click(screen.getByRole("button", { name: "Preview import" }));
  await waitFor(() => expect(api.previewAccountImport).toHaveBeenCalledWith("Student", expect.any(File), undefined, zip));
  expect(await screen.findByText("No photo")).toBeInTheDocument();
  expect(screen.getByText(/1 with a photo/)).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "View photo of SE123" }));
  expect(await screen.findByRole("img", { name: "Portrait of SE123" })).toHaveAttribute("src", "https://files.test/se123.png");
  expect(api.getAccountImportPhoto).toHaveBeenCalledWith("batch-p", 2);
});

it("offers no photos field for roles that cannot have photos", async () => {
  const user = userEvent.setup();
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AccountImportsRoute /></QueryClientProvider>);
  await user.selectOptions(screen.getByLabelText("Account role"), "Lecturer");
  expect(screen.queryByLabelText("Student photos (.zip, optional)")).not.toBeInTheDocument();
});

const renderStaff = () =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AccountImportsRoute /></QueryClientProvider>);

it("skips the rows with errors by checking the other rows again as a new batch", async () => {
  const user = userEvent.setup();
  const original = new File(["xlsx"], "students.xlsx");
  const cleaned = new File(["clean"], "Students.xlsx");
  const withErrors = { batchId: "b-1", role: "Student", status: "Invalid", revision: "rev-1", totalRows: 2, errorRows: 1,
    expiresAt: "2026-11-22T00:00:00Z", credentialsAvailable: false, rows: [
      { rowNumber: 2, status: "Preview", values: { UserCode: "SE123" }, errors: [] },
      { rowNumber: 3, status: "Invalid", values: { UserCode: "SE124" }, errors: [{ field: "Email", code: "INVALID_EMAIL" }] },
    ] };
  const clean = { ...withErrors, batchId: "b-2", status: "Preview", revision: "rev-2", errorRows: 0, rows: [withErrors.rows[0]] };
  api.previewAccountImport.mockReset().mockResolvedValueOnce(withErrors).mockResolvedValueOnce(clean);
  api.getAccountImport.mockReset().mockImplementation(async (id: string) => (id === "b-1" ? withErrors : clean));
  workbook.withoutRows.mockReset().mockResolvedValue({ file: cleaned, photos: null, skippedCodes: ["SE124"] });
  renderStaff();
  await user.upload(screen.getByLabelText("Completed Excel file"), original);
  await user.click(screen.getByRole("button", { name: "Preview import" }));

  expect(await screen.findByText("1 of 2 rows have errors. You can import the other 1 now and fix these rows later.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Create accounts" })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Skip 1 row with errors" }));

  await waitFor(() => expect(workbook.withoutRows).toHaveBeenCalledWith(original, "Student", [3], null));
  expect(api.previewAccountImport).toHaveBeenLastCalledWith("Student", cleaned, undefined, null);
  expect(await screen.findByText(/Skipped 1 row with errors: 3\./)).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole("button", { name: "Create accounts" })).toBeEnabled());
});

it("downloads the all-roles template or the template of one role", async () => {
  const user = userEvent.setup();
  workbook.createCombinedAccountTemplate.mockReset().mockResolvedValue(new Blob(["x"]));
  api.getAccountImportTemplate.mockReset().mockResolvedValue({ blob: new Blob(["x"]), fileName: "lecturers.xlsx" });
  renderStaff();
  const group = screen.getByRole("group", { name: "Download a template" });
  expect(group).toHaveTextContent("All rolesStudent onlyLecturer onlyExaminer only");
  await user.click(screen.getByRole("button", { name: "All roles" }));
  await waitFor(() => expect(workbook.createCombinedAccountTemplate).toHaveBeenCalled());
  // The chosen upload role does not limit which template can be downloaded.
  await user.click(screen.getByRole("button", { name: "Lecturer only" }));
  await waitFor(() => expect(api.getAccountImportTemplate).toHaveBeenCalledWith("Lecturer", undefined));
});

it("has one photos field, which updates existing students when no Excel file is chosen", async () => {
  const user = userEvent.setup();
  renderStaff();
  expect(screen.getAllByLabelText(/photos/i, { selector: "input" })).toHaveLength(1);
  expect(screen.queryByRole("region", { name: "Photos for students who already have an account" })).not.toBeInTheDocument();
  await user.upload(screen.getByLabelText("Student photos (.zip, optional)"), new File(["zip"], "photos.zip", { type: "application/zip" }));
  expect(screen.getByRole("region", { name: "Photos for students who already have an account" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Check photos" })).toBeEnabled();
  // With an Excel file the same photos go with the new accounts instead.
  await user.upload(screen.getByLabelText("Completed Excel file"), new File(["xlsx"], "students.xlsx"));
  expect(screen.queryByRole("region", { name: "Photos for students who already have an account" })).not.toBeInTheDocument();
});

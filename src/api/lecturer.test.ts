import {
  createQuestion,
  generateLocalQuestionAudio,
  getMaterials,
  getQuestion,
  getQuestionAudioGeneration,
  getQuestions,
  getSemesters,
  getSubjects,
  getTopics,
  queryString,
  validateQuestionImport,
} from "./lecturer";
import { tokenStore } from "@/lib/auth/tokenStore";
const page = {
  pageNumber: 1,
  pageSize: 10,
  totalCount: 1,
  totalPages: 1,
  hasPreviousPage: false,
  hasNextPage: false,
};
const question = {
  examTypeId: "exam-type-final",
  examTypeCode: "FE",
  examTypeName: "Final Exam",
  questionId: "q1",
  topicId: "t1",
  createdBy: "lecturer",
  content: "Explain routing.",
  questionType: "Single",
  difficulty: "Easy",
  defaultScore: 1,
  status: "Active",
  createdAt: "2026-09-15",
};
const universityId = "university-1";
const response = (items: unknown[]) =>
  new Response(
    JSON.stringify({ success: true, data: { items, ...page }, errors: null }),
    { status: 200 },
  );
describe("Lecturer read API", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    tokenStore.clear();
  });
  it.each(["Official", "Practice"] as const)("sends and preserves %s question purpose", async (purpose) => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(response([{ ...question, purpose }]));
    const result = await getQuestions({ Purpose: purpose });
    expect(String(spy.mock.calls[0][0])).toContain(`Purpose=${purpose}`);
    expect(result.items[0].purpose).toBe(purpose);
  });
  it("creates a Practice question without changing its exam type", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ success: true, data: { ...question, purpose: "Practice" } })));
    await createQuestion({ examTypeId: "exam-type-final", topicId: "t1", purpose: "Practice", content: "Queue", questionType: "Essay", difficulty: "Easy", defaultScore: 1 });
    expect(JSON.parse(String(spy.mock.calls[0][1]?.body))).toMatchObject({ purpose: "Practice", examTypeId: "exam-type-final" });
  });
  it("encodes only documented non-empty filters", () => {
    expect(
      queryString({
        SearchTerm: "API & routing",
        TopicId: undefined,
        CreatedBy: "lecturer",
        PageNumber: 2,
      }),
    ).toBe("?SearchTerm=API+%26+routing&CreatedBy=lecturer&PageNumber=2");
  });
  it("reads Coding audio segments, including a segment with no queued job", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ success: true, data: {
      questionId: "q1", totalSegments: 3, ready: 1, workerEnabled: true,
      segments: [
        { questionId: "q1", optionId: null, generationStatus: "Ready", hasAudio: true, attemptCount: 1, segment: "Question" },
        { questionId: "q1", optionId: null, generationStatus: null, hasAudio: false, attemptCount: 0, segment: "CodingInput" },
        { questionId: "q1", optionId: null, generationStatus: "Pending", hasAudio: false, attemptCount: 0, segment: "CodingOutput" },
      ],
    }, errors: null })));
    const audio = await getQuestionAudioGeneration("q1");
    expect(audio.segments.map((segment) => segment.segment)).toEqual(["Question", "CodingInput", "CodingOutput"]);
    expect(audio.segments[1].generationStatus).toBeNull();
  });
  it("reads the Coding preview and sheet location from v5 import validation", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ success: true, data: {
      templateVersion: 5, fileSha256: "hash", subjectId: "subject", totalRows: 1, validRows: 0, invalidRows: 1,
      canImport: false, requiresWarningAcknowledgement: false, warningFingerprint: "fingerprint", warnings: [],
      errors: [{ rowNumber: 3, sheet: "CodingTestCases", column: "Weight", code: "INVALID_TEST_WEIGHT", message: "Invalid weight" }],
      rows: [{ rowNumber: 2, topic: "Arrays", topicId: "topic", examType: "Final", examTypeId: "exam", content: "Find a value", questionType: "Coding", difficulty: "Easy", defaultScore: 1, options: [], referenceAnswer: null, gradingCriteria: null, maxWords: null, answerFormat: null, coding: { languages: ["c-gcc-9.2"], publicTestCount: 1, hiddenTestCount: 1 } }],
    }, errors: null })));
    const result = await validateQuestionImport("subject", new File(["xlsx"], "coding.xlsx"));
    expect(result.rows[0].coding?.languages).toEqual(["c-gcc-9.2"]);
    expect(result.errors[0].sheet).toBe("CodingTestCases");
  });
  it("accepts the segment returned when Local TTS queues Coding audio", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ success: true, data: [
      { jobId: "job", questionId: "q1", optionId: null, status: "Pending", segment: "CodingInput" },
    ], errors: null })));
    expect((await generateLocalQuestionAudio("q1"))[0].segment).toBe("CodingInput");
    expect(JSON.parse(String(spy.mock.calls[0][1]?.body))).toMatchObject({ includeOptions: true, force: false, language: "en" });
  });
  it("sends an explicit language and optional trimmed voice to Local TTS", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ success: true, data: [], errors: null })));
    await generateLocalQuestionAudio("q1", { language: "vi", voiceId: " voice-one ", force: true });
    expect(JSON.parse(String(spy.mock.calls[0][1]?.body))).toMatchObject({ language: "vi", voiceId: "voice-one", force: true });
  });
  it("parses questions and uses the session without a write", async () => {
    tokenStore.set(
      {
        accessToken: "access",
        refreshToken: "refresh",
        accessTokenExpiresAt: "2099-01-01T00:00:00Z",
      },
      false,
    );
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(response([question]));
    expect(
      (await getQuestions({ CreatedBy: "lecturer", Status: "Active" })).items[0]
        .questionId,
    ).toBe("q1");
    expect(String(spy.mock.calls[0][0])).toMatch(
      /\/api\/v1\/Questions\?CreatedBy=lecturer&Status=Active$/,
    );
    expect(spy.mock.calls[0][1]?.headers).toMatchObject({
      Authorization: "Bearer access",
    });
    expect(spy.mock.calls[0][1]?.method).toBeUndefined();
    expect(spy.mock.calls[0][1]?.body).toBeUndefined();
  });
  it("sends the backend exam type when creating a question", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: question, errors: null })),
    );
    await createQuestion({
      examTypeId: "exam-type-final",
      topicId: "t1",
      content: "Explain routing.",
      questionType: "Single",
      difficulty: "Easy",
      defaultScore: 1,
    });
    expect(JSON.parse(String(spy.mock.calls[0][1]?.body))).toMatchObject({
      examTypeId: "exam-type-final",
      topicId: "t1",
      sourceType: "Manual",
    });
  });
  it("preserves missing accessibility information in materials", async () => {
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        response([
          {
            materialId: "m1",
            topicId: null,
            uploadedBy: "lecturer",
            title: "Lecture",
            materialType: "PDF",
            fileUrl: null,
            fileName: null,
            fileSizeBytes: null,
            ocrStatus: "Done",
            status: "Published",
            uploadedAt: "2026-09-15",
          },
        ]),
      );
    expect(
      (await getMaterials({ UploadedBy: "lecturer", OcrStatus: "Done" }))
        .items[0].isTtsReady,
    ).toBeUndefined();
    expect(spy.mock.calls[0][0]).toContain(
      "UploadedBy=lecturer&OcrStatus=Done",
    );
  });
  it("reads English subjects and exact topic fields", async () => {
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        response([
          {
            subjectId: "s1",
            universityId,
            subjectCode: "SWE201",
            subjectNameEn: "Software Engineering",
          },
        ]),
      )
      .mockResolvedValueOnce(
        response([{ topicId: "t1", subjectId: "s1", topicName: "Routing" }]),
      );
    expect((await getSubjects()).items[0].subjectNameEn).toBe(
      "Software Engineering",
    );
    expect((await getTopics({ SubjectId: "s1" })).items[0].topicName).toBe(
      "Routing",
    );
    expect(spy.mock.calls[1][0]).toContain("SubjectId=s1");
  });
  it("normalizes nullable Swagger fields and reads detail and semesters", async () => {
    const nullableQuestion = {
      ...question,
      content: null,
      questionType: null,
      difficulty: null,
      status: null,
      options: [
        { optionId: "o1", content: null, isCorrect: false, displayOrder: 1 },
      ],
    };
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: nullableQuestion })),
      )
      .mockResolvedValueOnce(
        response([
          {
            semesterId: "sem1",
            universityId,
            semesterCode: null,
            semesterName: null,
            academicYear: null,
            startDate: "2026-01-01",
            endDate: "2026-04-30",
            status: null,
          },
        ]),
      );
    const detail = await getQuestion("q1");
    expect(detail).toMatchObject({
      content: "Not available",
      questionType: "Not available",
      status: "Not available",
    });
    expect(detail.options[0].content).toBe("Not available");
    expect(String(spy.mock.calls[0][0])).toMatch(/\/api\/v1\/Questions\/q1$/);
    const semesters = await getSemesters();
    expect(semesters.items[0]).toMatchObject({
      semesterName: "Not available",
      academicYear: "Not available",
    });
    expect(spy.mock.calls[1][0]).toContain(
      "/api/v1/Semesters?PageNumber=1&PageSize=100&SortBy=-startDate",
    );
  });
  it("handles empty pages", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(response([]));
    expect((await getQuestions({})).items).toEqual([]);
  });
  it("accepts the Multiple question type exposed by the active backend", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      response([{ ...question, questionType: "Multiple" }]),
    );
    expect((await getQuestions({ QuestionType: "Multiple" })).items[0].questionType)
      .toBe("Multiple");
  });
  it("rejects success false without fixture fallback", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: false, data: null })),
    );
    await expect(getQuestions({})).rejects.toMatchObject({
      detail: { kind: "server" },
    });
  });
  it("rejects malformed fields", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      response([{ questionId: "bad" }]),
    );
    await expect(getQuestions({})).rejects.toMatchObject({
      detail: { kind: "parse" },
    });
  });
  it("preserves unauthorized and server failures", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 500 }));
    await expect(getQuestions({})).rejects.toMatchObject({
      detail: { kind: "unauthorized" },
    });
    await expect(getMaterials({})).rejects.toMatchObject({
      detail: { kind: "server", status: 500 },
    });
  });
  it("preserves not found failures", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(null, { status: 404 }),
    );
    await expect(getQuestion("missing")).rejects.toMatchObject({
      detail: { kind: "not_found" },
    });
  });
  it("reports network failures", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("offline"));
    await expect(getQuestions({})).rejects.toMatchObject({
      detail: { kind: "network" },
    });
  });
  it("preserves a failed response envelope's explanation", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({
      success: false,
      data: null,
      message: "Workbook validation failed",
      errors: ["Enter at least one question in Questions. Examples is not imported."],
    }), { status: 200 }));
    await expect(getQuestion("question")).rejects.toMatchObject({
      detail: { kind: "server", status: 200 },
      serverMessage: expect.stringContaining("Examples is not imported"),
    });
  });
});

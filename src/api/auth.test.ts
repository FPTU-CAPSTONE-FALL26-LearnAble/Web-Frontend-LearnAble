import { changePassword, confirmFace, getCurrentUser, login, matchFace } from "@/api/auth";
import { ApiFailure } from "@/api/client";

describe("auth API", () => {
  afterEach(() => vi.restoreAllMocks());

  it("parses the live login envelope and sends the documented body", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ success: true, message: "Signed in", data: { universityId: "university-1", isSuperAdmin: false, accessToken: "access", refreshToken: "refresh", accessTokenExpiresAt: "2026-09-14T08:00:00Z" }, errors: null }), { status: 200, headers: { "Content-Type": "application/json" } }));
    await expect(login({ identifier: "user@fpt.edu.vn", password: "secret" })).resolves.toMatchObject({ accessToken: "access", refreshToken: "refresh" });
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ identifier: "user@fpt.edu.vn", password: "secret" });
  });

  it("uses the web face sign-in addresses, not the exam app's", async () => {
    const answer = (data: object) => new Response(JSON.stringify({ success: true, message: "OK", data, errors: null }), { status: 200, headers: { "Content-Type": "application/json" } });
    const ticket = "A".repeat(64);
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(answer({ ticket, expiresAt: "2026-12-28T08:00:00Z", displayName: "Nguyen Van A", universityName: "FPT University", userCode: "" }))
      .mockResolvedValueOnce(answer({ universityId: "university-1", accessToken: "access", refreshToken: "refresh", accessTokenExpiresAt: "2026-12-28T08:00:00Z" }));
    const frames = [1, 2, 3].map((byte) => new Blob([new Uint8Array([byte])], { type: "image/jpeg" }));

    await expect(matchFace(frames)).resolves.toMatchObject({ ticket, userCode: "" });
    await expect(confirmFace(ticket)).resolves.toMatchObject({ accessToken: "access" });

    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/auth\/face\/web\/match$/);
    const sent = fetchMock.mock.calls[0][1]?.body as FormData;
    expect([...new Set(sent.keys())]).toEqual(["Frames"]);
    expect(sent.getAll("Frames")).toHaveLength(3);
    expect(String(fetchMock.mock.calls[1][0])).toMatch(/\/auth\/face\/web\/confirm$/);
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ ticket });
  });

  it("signs in a system administrator whose universityId is null", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          message: "Login successful",
          data: { mustChangePassword: false, role: "Admin", universityId: null, accessToken: "access", refreshToken: "refresh", accessTokenExpiresAt: "2026-12-09T15:27:23.6184183Z" },
          errors: null,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    await expect(login({ identifier: "ADMIN001", password: "secret" })).resolves.toMatchObject({ accessToken: "access", refreshToken: "refresh" });
  });

  it("maps a null universityId from the current-user endpoint to no university", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          message: "Current user",
          data: { universityId: null, university: null, userId: "admin-1", userCode: "ADMIN001", fullName: "System Admin", email: "admin@learnable.site", role: "Admin" },
          errors: null,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    const user = await getCurrentUser();
    expect(user).toMatchObject({ id: "admin-1", role: "Admin" });
    expect(user.universityId).toBeUndefined();
  });

  it("maps the tenant context returned by the current-user endpoint", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          message: "Current user",
          data: {
            universityId: "university-1",
            isSuperAdmin: false,
            userId: "lecturer-1",
            fullName: "Lecturer One",
            email: "lecturer@fpt.edu.vn",
            role: "Lecturer",
          },
          errors: null,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    await expect(getCurrentUser()).resolves.toEqual({
      id: "lecturer-1",
      universityId: "university-1",
      isSuperAdmin: false,
      fullName: "Lecturer One",
      email: "lecturer@fpt.edu.vn",
      role: "Lecturer",
    });
  });

  it("keeps the student code when the current-user endpoint returns one", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          message: "Current user",
          data: { userId: "student-1", userCode: "SE1234", fullName: "Student One", email: "student1@fpt.edu.vn", role: "Student" },
          errors: null,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    await expect(getCurrentUser()).resolves.toMatchObject({ id: "student-1", userCode: "SE1234" });
  });

  it("rejects success false and HTTP 401 as unauthorized", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(JSON.stringify({ success: false, message: "No", data: null, errors: [] }), { status: 200, headers: { "Content-Type": "application/json" } })).mockResolvedValueOnce(new Response(null, { status: 401 }));
    await expect(login({ identifier: "user", password: "wrong" })).rejects.toMatchObject({ detail: { kind: "unauthorized" } });
    await expect(getCurrentUser()).rejects.toMatchObject({ detail: { kind: "unauthorized" } });
  });

  it("maps network failures", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("offline"));
    await expect(login({ identifier: "user", password: "secret" })).rejects.toMatchObject({ detail: { kind: "network" } });
  });
  it("uses the local API proxy and preserves backend HTTP 500", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 500 }));
    await expect(login({ identifier: "LEC0001", password: "123" })).rejects.toMatchObject({ detail: { kind: "server", status: 500 } });
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/api\/v1\/auth\/login$/);
  });

  it("posts the current and new password in the body, never in the URL", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 200 }));
    await expect(changePassword({ currentPassword: "old-Secret-1", newPassword: "new-Secret-2" })).resolves.toBeUndefined();
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/auth\/change-password$/);
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ currentPassword: "old-Secret-1", newPassword: "new-Secret-2" });
  });

  it("treats a 200 envelope with success false as a refusal and keeps its message", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: false, message: "Current password is incorrect.", data: null, errors: null }), { status: 200 }),
    );
    const failure = await changePassword({ currentPassword: "a", newPassword: "b" }).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ApiFailure);
    expect((failure as ApiFailure).serverMessage).toBe("Current password is incorrect.");
  });

  it("carries the Backend's validation errors on a 400", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: false, message: "Validation failed", errors: ["Password must be at least 8 characters."] }), { status: 400 }),
    );
    await expect(changePassword({ currentPassword: "a", newPassword: "b" })).rejects.toMatchObject({
      serverMessage: "Validation failed: Password must be at least 8 characters.",
    });
  });
});

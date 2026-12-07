import { afterEach, expect, it, vi } from "vitest";
import { ApiFailure } from "./client";
import { getAccountUniversity, getOwnLecturerProfile } from "./accountProfile";

afterEach(() => vi.unstubAllGlobals());

it("reads the signed-in lecturer's profile from its user-keyed endpoint", async () => {
  const profile = {
    userId: "lecturer-1",
    userRole: "Lecturer",
    departmentId: null,
    academicRank: "Lecturer",
    officeRoom: null,
    hireDate: null,
    bio: null,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-12-05T00:00:00Z",
  };
  const fetcher = vi.fn<typeof fetch>(
    async () => new Response(JSON.stringify({ success: true, data: profile })),
  );
  vi.stubGlobal("fetch", fetcher);
  expect(await getOwnLecturerProfile("lecturer-1")).toMatchObject(profile);
  expect(String(fetcher.mock.calls[0][0])).toMatch(
    /\/LecturerProfiles\/lecturer-1$/,
  );
});

it("treats an absent academic record as missing rather than inventing a profile", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify({ message: "Not found" }), { status: 404 }),
    ),
  );
  expect(await getOwnLecturerProfile("lecturer-1")).toBeNull();
});

it("does not disguise server or envelope failures as a missing profile", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify({ message: "Unavailable" }), {
          status: 500,
        }),
    ),
  );
  await expect(getAccountUniversity("university-1")).rejects.toBeInstanceOf(
    ApiFailure,
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            success: false,
            data: null,
            message: "Unavailable",
          }),
        ),
    ),
  );
  await expect(getOwnLecturerProfile("lecturer-1")).rejects.toBeInstanceOf(
    ApiFailure,
  );
});

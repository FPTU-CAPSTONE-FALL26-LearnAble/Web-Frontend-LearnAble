import { describe, expect, it } from "vitest";
import {
  getRoleDestination,
  isPathAllowedForRole,
  normalizeSupportedRole,
} from "./roleRouting";

describe("staff role routing", () => {
  it("normalizes Staff and sends it to the staff workspace", () => {
    expect(normalizeSupportedRole(" Staff ")).toBe("staff");
    expect(getRoleDestination("Staff")).toBe("/staff/dashboard");
  });

  it("keeps staff inside staff routes", () => {
    expect(isPathAllowedForRole("staff", "/staff/exam-rooms")).toBe(true);
    expect(isPathAllowedForRole("staff", "/admin/users")).toBe(false);
    expect(getRoleDestination("Staff", "/staff/users")).toBe("/staff/users");
  });
});

describe("student role routing", () => {
  it("lets a student open Learn and a material inside it", () => {
    expect(isPathAllowedForRole("student", "/learn")).toBe(true);
    expect(isPathAllowedForRole("student", "/learn/7b000000-0000-4000-8000-000000000001")).toBe(true);
    expect(isPathAllowedForRole("lecturer", "/learn")).toBe(false);
    expect(isPathAllowedForRole("student", "/profile")).toBe(true);
  });
});

describe("change-password routing", () => {
  it("lets every role open its own change-password page and no other role's", () => {
    const pages = {
      student: "/profile/password",
      lecturer: "/lecturer/profile/password",
      examiner: "/examiner/profile/password",
      staff: "/staff/account/password",
      admin: "/admin/account/password",
    } as const;
    for (const [role, path] of Object.entries(pages)) {
      for (const [other, otherPath] of Object.entries(pages)) {
        expect(isPathAllowedForRole(role as keyof typeof pages, otherPath)).toBe(role === other);
      }
      expect(getRoleDestination(role, path)).toBe(path);
    }
  });
});

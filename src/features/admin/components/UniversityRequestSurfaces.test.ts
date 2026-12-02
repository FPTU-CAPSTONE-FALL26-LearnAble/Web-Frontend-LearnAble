import { readAdminNote, requestStatusText, writeAdminNote } from "./UniversityRequestSurfaces";

describe("admin note", () => {
  it("round-trips the outcome, the linked university and the sign-in flag, keeping other text", () => {
    const note = {
      outcome: "Completed" as const,
      outcomeText: "TDHTN activated with 1 Staff account.",
      universityId: "0b9e8d7c-6b5a-4f3e-8d2c-1b0a9f8e7d6c",
      universityCode: "TDHTN",
      signInDetailsSent: true,
      notes: "Called the contact on 2 Dec.",
    };
    const text = writeAdminNote(note);
    expect(text).toBe(
      [
        "Completed: TDHTN activated with 1 Staff account.",
        "University: 0b9e8d7c-6b5a-4f3e-8d2c-1b0a9f8e7d6c (TDHTN)",
        "Sign-in details sent: yes",
        "Called the contact on 2 Dec.",
      ].join("\n"),
    );
    expect(readAdminNote(text)).toEqual(note);
  });

  it("reads a note written by hand as plain notes, and writes nothing for an empty one", () => {
    expect(readAdminNote("Spoke to the rector.")).toMatchObject({ outcome: null, universityId: null, notes: "Spoke to the rector." });
    expect(writeAdminNote(readAdminNote(null))).toBeNull();
  });

  it("names the outcome of a closed request", () => {
    expect(requestStatusText({ status: "Closed", adminNote: "Rejected: Spam." })).toBe("Closed · Rejected");
    expect(requestStatusText({ status: "Closed", adminNote: null })).toBe("Closed");
    expect(requestStatusText({ status: "Contacted", adminNote: null })).toBe("Setting up");
  });
});

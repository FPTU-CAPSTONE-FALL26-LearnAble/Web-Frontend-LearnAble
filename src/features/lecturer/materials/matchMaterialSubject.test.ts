import { matchMaterialSubject } from "./matchMaterialSubject";

const subjects = [
  { subjectId: "csd", subjectCode: "CSD201", subjectNameEn: "Data Structures and Algorithms" },
  { subjectId: "hcm", subjectCode: "HCM202", subjectNameEn: "Ho Chi Minh Ideology" },
];
it("recognizes a subject code with filename separators", () => {
  expect(matchMaterialSubject("CSD201-Chapter-1.pdf", subjects)).toBe("csd");
  expect(matchMaterialSubject("CSD2010.pdf", subjects)).toBeUndefined();
});
it("recognizes a complete subject name and Vietnamese Ho Chi Minh filenames", () => {
  expect(matchMaterialSubject("Data_Structures_and_Algorithms.docx", subjects)).toBe("csd");
  expect(matchMaterialSubject("Tư-tưởng-Hồ-Chí-Minh-Tài-liệu-ôn-tập.pdf", subjects)).toBe("hcm");
});
it("does not guess unknown or ambiguous subjects", () => {
  expect(matchMaterialSubject("Lecture-1.pdf", subjects)).toBeUndefined();
  expect(matchMaterialSubject("CSD201 HCM202.pdf", subjects)).toBeUndefined();
  expect(matchMaterialSubject("Ho Chi Minh.pdf", [...subjects, { subjectId: "hcm2", subjectCode: "HCM203", subjectNameEn: "Ho Chi Minh Thought" }])).toBeUndefined();
});

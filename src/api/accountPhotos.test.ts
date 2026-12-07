import { photoPath } from "./accountPhotos";

it("keeps Student ID photos on the student route and every other role on the user route", () => {
  expect(photoPath({ userId: "stu 1", role: "Student" })).toBe("/students/stu%201/photo");
  expect(photoPath({ userId: "lec-1", role: "Lecturer" })).toBe("/users/lec-1/photo");
  expect(photoPath({ userId: "stf-1", role: "Staff" })).toBe("/users/stf-1/photo");
  expect(photoPath({ userId: "x-1" })).toBe("/users/x-1/photo");
});

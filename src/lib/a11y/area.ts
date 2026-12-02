/**
 * Pages built for visually impaired students: the public site, the student
 * sign-in, and every student page. Lecturers, examiners, staff and admins
 * work on sighted workspaces, so LearnAble plays no sounds and says nothing
 * aloud on their pages, nor on the staff sign-in and password recovery.
 */
export function isStudentFacingPath(pathname: string): boolean {
  return !/^\/(lecturer|examiner|staff|admin|demo|login|forgot-password)(\/|$)/.test(pathname);
}

/** Whether the page open now is one of them. */
export const onStudentFacingPage = (): boolean =>
  typeof location === "undefined" || isStudentFacingPath(location.pathname);

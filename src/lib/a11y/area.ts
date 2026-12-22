/**
 * Historical route classification also used by the locale host: public and
 * student pages can follow EN/VI. Audio eligibility is narrower at runtime:
 * institutional marketing stays silent, while student pages retain feedback.
 */
export function isStudentFacingPath(pathname: string): boolean {
  return !/^\/(lecturer|examiner|staff|admin|demo|login|forgot-password)(\/|$)/.test(pathname);
}

/** Whether the page open now is one of them. */
export const onStudentFacingPage = (): boolean =>
  typeof location === "undefined" || (isStudentFacingPath(location.pathname) && !isMarketingPath(location.pathname));

/** Institutional marketing stays silent without changing student preferences or localization. */
export function isMarketingPath(pathname: string): boolean {
  return ["/", "/challenges", "/solution", "/how-it-works", "/accessibility", "/register-university", "/download"].includes(pathname.replace(/\/$/, "") || "/");
}
